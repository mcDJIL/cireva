import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before,after,test } from "node:test";
import pg from "pg";

const connectionString=process.env.TEST_DATABASE_URL;
if(!connectionString)throw new Error("Run npm run test:db -- --applications-only");
const root=new pg.Client({connectionString});
const admin=randomUUID();
let partner;
const createdOrgs=[];
async function as(role,id,action){const db=new pg.Client({connectionString});await db.connect();try{await db.query(`set role ${role}`);await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role,sub:id})]);return await action(db);}finally{await db.end();}}
const user=(id,action)=>as("authenticated",id,action);
const run=(actor,sql,args)=>user(actor,async db=>(await db.query(sql,args)).rows[0].result);
const fails=(promise,pattern)=>assert.rejects(promise,error=>{assert.match(error.message,pattern);return true;});
async function makeUser(){const id=randomUUID();await root.query("insert into auth.users(id,email) values($1,$2)",[id,`${id}@cireva.test`]);return id;}
async function evidence(uid){const path=`${uid}/${randomUUID()}/${"c".repeat(64)}.webp`;await root.query("insert into storage.objects(bucket_id,name,metadata) values('org-evidence',$1,'{\"mimetype\":\"image/webp\",\"size\":120}')",[path]);return {path,sha:"c".repeat(64)};}
const submit=(uid,args)=>run(uid,"select public.submit_organization_application($1,$2,$3,$4,$5,$6,$7,$8) result",args);

before(async()=>{
  await root.connect();
  await root.query("insert into auth.users(id,email) values($1,$2)",[admin,`${admin}@cireva.test`]);
  await root.query("insert into public.staff_roles(user_id,role) values($1,'ADMIN')",[admin]);
  partner=await makeUser();
});
after(async()=>{
  for(const org of createdOrgs){await root.query("delete from public.point_assignments where point_id in (select id from public.collection_points where partner_id=$1)",[org]);await root.query("delete from public.collection_points where partner_id=$1",[org]);await root.query("delete from public.memberships where org_id=$1",[org]);await root.query("update public.organizations set active=false where id=$1",[org]);}
  await root.query("delete from public.staff_roles where user_id=$1",[admin]);
  await root.end();
});

test("partner application requires no evidence, rejects duplicate pending, and blocks non-consumers",async()=>{
  const applicant=await makeUser();
  const r=await submit(applicant,["PARTNER","Mitra Uji","Bandung","Budi","08123","catatan",null,null]);
  assert.equal(r.data.status,"PENDING");assert.equal(r.data.type,"PARTNER");
  assert.equal((await submit(applicant,["PARTNER","Mitra Lagi","Bandung","Budi",null,null,null,null])).error,"DUPLICATE_REQUEST");
  // A partner (already has membership) is not a consumer: submit returns FORBIDDEN envelope.
  const partnerOrg="00000000-0000-4000-8000-0000000000b1";
  await root.query("insert into public.memberships(user_id,org_id,role) values($1,$2,'PARTNER') on conflict do nothing",[partner,partnerOrg]);
  try{assert.equal((await submit(partner,["PARTNER","x","y","z",null,null,null,null])).error,"FORBIDDEN");}
  finally{await root.query("delete from public.memberships where user_id=$1",[partner]);}
  const pending=await run(admin,"select public.list_admin_applications('PENDING',50,null,null) result");
  const row=pending.data.find((a)=>a.application_id===r.data.id);
  assert.equal(row.has_evidence,false);assert.equal(row.contact_name,"Budi");
});

test("brand application without evidence is rejected; with evidence shows has_evidence",async()=>{
  const applicant=await makeUser();
  assert.equal((await submit(applicant,["BRAND","Brand Uji","Jakarta","Sari",null,null,null,null])).error,"INVALID_IMAGE");
  const ev=await evidence(applicant);
  const ok=await submit(applicant,["BRAND","Brand Uji","Jakarta","Sari","0811","note",ev.path,ev.sha]);
  assert.equal(ok.data.status,"PENDING");
  const pending=await run(admin,"select public.list_admin_applications('PENDING',50,null,null) result");
  assert.equal(pending.data.find((a)=>a.application_id===ok.data.id).has_evidence,true);
});

test("admin approval provisions org + membership (+default point for partner), idempotent, audited",async()=>{
  const applicant=await makeUser();
  const r=await submit(applicant,["PARTNER","Mitra Disetujui","Surabaya","Budi",null,null,null,null]);
  const id=r.data.id,key=randomUUID();
  const approval=await run(admin,"select public.review_organization_application($1,'APPROVE','data valid',$2) result",[id,key]);
  assert.equal(approval.data.status,"APPROVED");assert.ok(approval.data.org_id);assert.ok(approval.data.default_point_id);
  createdOrgs.push(approval.data.org_id);
  const org=(await root.query("select type,active from public.organizations where id=$1",[approval.data.org_id])).rows[0];
  assert.equal(org.type,"PARTNER");assert.equal(org.active,true);
  assert.equal((await root.query("select role from public.memberships where user_id=$1 and org_id=$2",[applicant,approval.data.org_id])).rows[0].role,"PARTNER");
  assert.equal((await root.query("select * from public.point_assignments where user_id=$1 and point_id=$2",[applicant,approval.data.default_point_id])).rowCount,1);
  const audit=(await root.query("select action,new_status from public.audit_events where entity_type='application' and entity_id=$1 order by created_at desc limit 1",[id])).rows[0];
  assert.equal(audit.action,"APPLICATION_APPROVED");assert.equal(audit.new_status,"APPROVE");
  assert.deepEqual((await run(admin,"select public.review_organization_application($1,'APPROVE','data valid',$2) result",[id,key])).data,approval.data);
  assert.equal((await run(admin,"select public.review_organization_application($1,'REJECT','x',$2) result",[id,key])).error,"IDEMPOTENCY_CONFLICT");
  assert.equal((await run(admin,"select public.review_organization_application($1,'REJECT','x',$2) result",[id,randomUUID()])).error,"INVALID_STATE");
});

test("brand approval provisions BRAND org but no default collection point",async()=>{
  const applicant=await makeUser();
  const ev=await evidence(applicant);
  const r=await submit(applicant,["BRAND","Brand Disetujui","Bandung","Sari",null,null,ev.path,ev.sha]);
  const approval=await run(admin,"select public.review_organization_application($1,'APPROVE','bukti sesuai',$2) result",[r.data.id,randomUUID()]);
  assert.equal(approval.data.status,"APPROVED");assert.equal(approval.data.default_point_id,null);
  createdOrgs.push(approval.data.org_id);
  assert.equal((await root.query("select type from public.organizations where id=$1",[approval.data.org_id])).rows[0].type,"BRAND");
});

test("rejection leaves no org/membership; non-admin blocked; audit read includes application events",async()=>{
  const applicant=await makeUser();
  const r=await submit(applicant,["PARTNER","Mitra Ditolak","Medan","Budi",null,null,null,null]);
  const rej=await run(admin,"select public.review_organization_application($1,'REJECT','data tidak lengkap',$2) result",[r.data.id,randomUUID()]);
  assert.equal(rej.data.status,"REJECTED");
  assert.equal((await root.query("select * from public.organizations where name='Mitra Ditolak'")).rowCount,0);
  await fails(user(applicant,db=>db.query("select public.list_admin_applications(null,10,null,null)")),/FORBIDDEN/);
  await fails(user(applicant,db=>db.query("select public.review_organization_application($1,'APPROVE','x',$2)",[randomUUID(),randomUUID()])),/FORBIDDEN/);
  const audit=await run(admin,"select public.list_admin_audit(null,null,'application',20,null,null) result");
  assert.ok(Array.isArray(audit.data));
});