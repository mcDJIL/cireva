import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before,after,test } from "node:test";
import pg from "pg";

const connectionString=process.env.TEST_DATABASE_URL;
if(!connectionString)throw new Error("Run npm run test:db -- --admin-only");
const root=new pg.Client({connectionString});
const admin=randomUUID(),consumer=randomUUID(),partner=randomUUID(),brandUser=randomUUID();
// Reuse seeded catalog/point fixtures so global seed counts in other suites stay stable.
const product="40000000-0000-4000-8000-000000000001";
const brand="00000000-0000-4000-8000-0000000000a1",partnerOrg="00000000-0000-4000-8000-0000000000b1",point="30000000-0000-4000-8000-0000000000d1";
async function as(role,id,action){const db=new pg.Client({connectionString});await db.connect();try{await db.query(`set role ${role}`);await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role,sub:id})]);return await action(db);}finally{await db.end();}}
const user=(id,action)=>as("authenticated",id,action);
const run=(actor,sql,args)=>user(actor,async db=>(await db.query(sql,args)).rows[0].result);
const fails=(promise,pattern)=>assert.rejects(promise,error=>{assert.match(error.message,pattern);return true;});
let queueItems=[];
async function queuedClaim(){
  const claim=(await root.query("insert into public.claims(consumer_id,point_id,status) values($1,$2,'REVIEW_REQUIRED') returning id",[consumer,point])).rows[0].id;
  await root.query("insert into public.vision_results(claim_id,source,decision,candidates,reasons) values($1,'VISION_MODEL','REVIEW','[]','[\"low_confidence\"]')",[claim]);
  queueItems.push(claim);return claim;
}
async function approve(claim){await run(admin,"select public.review_claim($1,'APPROVE',$2,'admin verification') result",[claim,product]);}
before(async()=>{
  await root.connect();
  for(const id of [admin,consumer,partner,brandUser])await root.query("insert into auth.users(id,email) values($1,$2)",[id,`${id}@cireva.test`]);
  await root.query("insert into public.staff_roles(user_id,role) values($1,'ADMIN')",[admin]);
  await root.query("insert into public.memberships(user_id,org_id,role) values($1,$2,'PARTNER')",[partner,partnerOrg]);
  await root.query("insert into public.memberships(user_id,org_id,role) values($1,$2,'BRAND')",[brandUser,brand]);
});
after(async()=>{
  // Advance any remaining queue claim out of REVIEW_REQUIRED so other suites see a clean queue.
  for(const claim of queueItems){await root.query("update public.claims set status='AWAITING_CONFIRMATION' where id=$1 and status='REVIEW_REQUIRED'",[claim]);}
  await root.query("delete from public.staff_roles where user_id=$1",[admin]);
  await root.query("delete from public.memberships where user_id=any($1::uuid[])",[[partner,brandUser]]);
  await root.end();
});

test("admin claim monitor exposes latest vision result for current review queue",async()=>{
  const claim=await queuedClaim();
  const detail=await run(admin,"select public.list_admin_claims('REVIEW_REQUIRED',null,null,50,null,null) result");
  const row=detail.data.find((r)=>r.claim_id===claim);
  assert.ok(row,"queued claim visible to admin monitor");
  assert.equal(row.status,"REVIEW_REQUIRED");assert.equal(row.latest_decision,"REVIEW");assert.equal(row.vision_count,1);
  await approve(claim);
});

test("manual approval only advances to AWAITING_CONFIRMATION without points, QR or ledger",async()=>{
  const claim=await queuedClaim();
  const receipt=await run(admin,"select public.review_claim($1,'APPROVE',$2,'manual check passed') result",[claim,product]);
  assert.equal(receipt.status,"AWAITING_CONFIRMATION");
  assert.equal((await root.query("select status from public.claims where id=$1",[claim])).rows[0].status,"AWAITING_CONFIRMATION");
  assert.equal(Number((await root.query("select count(*) n from public.ledger_entries where claim_id=$1",[claim])).rows[0].n),0);
  assert.equal((await root.query("select * from public.dropoff_tokens where claim_id=$1",[claim])).rowCount,0);
});

test("admin read models are staff-only and list users, organizations and audit",async()=>{
  const claim=await queuedClaim();
  const users=await run(admin,"select public.list_admin_users(100,null,null) result");
  assert.ok(Array.isArray(users.data));assert.ok(users.data.some((u)=>u.user_id===consumer));
  const orgs=await run(admin,"select public.list_admin_organizations(100,null,null) result");
  assert.ok(orgs.data.some((o)=>o.org_id===brand));
  const audit=await run(admin,"select public.list_admin_audit(null,null,'organization',20,null,null) result");
  assert.ok(Array.isArray(audit.data));
  await fails(user(partner,db=>db.query("select public.list_admin_users(100,null,null)")),/FORBIDDEN/);
  await fails(user(consumer,db=>db.query("select public.list_admin_claims(null,null,null,20,null,null)")),/FORBIDDEN/);
  await fails(user(brandUser,db=>db.query("select public.list_admin_audit(null,null,null,20,null,null)")),/FORBIDDEN/);
  await approve(claim);
});

test("admin can deactivate an organization atomically with audit and idempotency, without touching ledger",async()=>{
  const key=randomUUID();
  const receipt=await run(admin,"select public.set_org_active($1,false,$2) result",[partnerOrg,key]);
  assert.equal(receipt.data.active,false);
  assert.equal((await root.query("select active from public.organizations where id=$1",[partnerOrg])).rows[0].active,false);
  const audit=(await root.query("select action,new_status from public.audit_events where entity_type='organization' and entity_id=$1 order by created_at desc limit 1",[partnerOrg])).rows[0];
  assert.equal(audit.action,"SET_ORG_ACTIVE");assert.equal(audit.new_status,"false");
  const replay=await run(admin,"select public.set_org_active($1,false,$2) result",[partnerOrg,key]);
  assert.deepEqual(replay.data,receipt.data);
  assert.equal((await run(admin,"select public.set_org_active($1,true,$2) result",[partnerOrg,key])).error,"IDEMPOTENCY_CONFLICT");
  assert.equal((await run(admin,"select public.set_org_active($1,false,$2) result",[partnerOrg,randomUUID()])).error,"INVALID_STATE");
  await fails(user(partner,db=>db.query("select public.set_org_active($1,false,$2)",[partnerOrg,randomUUID()])),/FORBIDDEN/);
  await run(admin,"select public.set_org_active($1,true,$2) result",[partnerOrg,randomUUID()]);
  assert.equal((await root.query("select active from public.organizations where id=$1",[partnerOrg])).rows[0].active,true);
});