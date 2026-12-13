import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before,after,test } from "node:test";
import pg from "pg";
import { generateDropoffToken } from "../../apps/web/lib/claims/qr.ts";

const connectionString=process.env.TEST_DATABASE_URL;
if(!connectionString)throw new Error("Run npm run test:db -- --partner-only");
const root=new pg.Client({connectionString});
const owner=randomUUID(),partner=randomUUID(),processor=randomUUID(),outsider=randomUUID();
const brand="00000000-0000-4000-8000-0000000000a1";
const partnerOrg="00000000-0000-4000-8000-0000000000b1",processorOrg="00000000-0000-4000-8000-0000000000c1",point="30000000-0000-4000-8000-0000000000d1";
const foreignOrg=randomUUID();
const fixtures=[];
async function as(role,id,action){const db=new pg.Client({connectionString});await db.connect();try{await db.query(`set role ${role}`);await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role,sub:id})]);return await action(db);}finally{await db.end();}}
const user=(id,action)=>as("authenticated",id,action);
const run=(actor,sql,args)=>user(actor,async db=>(await db.query(sql,args)).rows[0].result);
const fails=(promise,pattern)=>assert.rejects(promise,error=>{assert.match(error.message,pattern);return true;});
async function context({material="PP"}={}){
  const product=(await root.query("insert into public.products(brand_id,sku,name,form,material_category,eligible) values($1,$2,'Partner fixture','jar',$3,true) returning id",[brand,`PARTNER-${randomUUID()}`,material])).rows[0].id;
  const campaign=(await root.query("insert into public.campaigns(brand_id,name,status) values($1,'Partner fixture','ACTIVE') returning id",[brand])).rows[0].id;
  const rate=(await root.query("insert into public.campaign_rates(campaign_id,product_id,version,points_award,consumer_cost_rp,partner_fee_rp,processor_fee_rp,platform_fee_rp,effective_at) values($1,$2,1,40,400,300,200,100,now()-interval '1 day') returning *",[campaign,product])).rows[0];
  await root.query("insert into public.ledger_entries(campaign_id,event_type,amount_rp,direction,event_key) values($1,'DEMO_FUNDING',100000,'CREDIT',$2)",[campaign,`funding:${randomUUID()}`]);
  const ctx={product,campaign,rate,material};fixtures.push(ctx);return ctx;
}
async function collect(ctx,weight=42){
  const r=ctx.rate,snapshot={rate_id:r.id,rate_version:1,campaign_id:ctx.campaign,product_id:ctx.product,points_award:40,consumer_cost_rp:400,partner_fee_rp:300,processor_fee_rp:200,platform_fee_rp:100};
  const id=(await root.query("insert into public.claims(consumer_id,point_id,product_id,campaign_rate_id,rate_snapshot,status,expires_at) values($1,$2,$3,$4,$5,'READY_FOR_DROPOFF',clock_timestamp()+interval '24 hours') returning id",[owner,point,ctx.product,r.id,snapshot])).rows[0].id;
  const secret=generateDropoffToken();await root.query("insert into public.dropoff_tokens(claim_id,token_hash,expires_at) values($1,$2,clock_timestamp()+interval '30 minutes')",[id,secret.hash]);
  const accepted=await run(partner,"select public.accept_claim($1,$2,$3,$4,true,$5) result",[id,secret.hash,weight,ctx.material,randomUUID()]);
  assert.equal(accepted.data.status,"COLLECTED");return id;
}
const receipts=(actor,filters={})=>run(actor,"select public.list_partner_receipts($1,$2,$3,$4,$5,$6,$7) result",[filters.result??null,filters.unbatched??null,filters.from??null,filters.to??null,filters.limit??20,null,null]);
before(async()=>{
  await root.connect();
  for(const id of [owner,partner,processor,outsider])await root.query("insert into auth.users(id,email) values($1,$2)",[id,`${id}@cireva.test`]);
  await root.query("insert into public.organizations(id,type,name) values($1,'PARTNER','Unassigned partner org')",[foreignOrg]);
  await root.query("insert into public.memberships(user_id,org_id,role) values($1,$2,'PARTNER'),($3,$4,'PARTNER'),($5,$6,'PARTNER')",[partner,partnerOrg,processor,processorOrg,outsider,foreignOrg]);
  await root.query("insert into public.point_assignments(user_id,point_id) values($1,$2)",[partner,point]);
});
after(async()=>{
  await root.query("delete from public.point_assignments where user_id=any($1::uuid[])",[[partner,outsider]]);
  await root.query("delete from public.memberships where user_id=any($1::uuid[])",[[partner,processor,outsider]]);
  await root.query("delete from public.organizations where id=$1",[foreignOrg]);
  for(const ctx of fixtures){await root.query("update public.products set eligible=false where id=$1",[ctx.product]);await root.query("update public.campaigns set status='CLOSED' where id=$1",[ctx.campaign]);}
  await root.end();
});

test("partner receipts are scoped to point assignment and flag accepted-unbatched items",async()=>{
  const ctx=await context(),claim=await collect(ctx);
  const list=await receipts(partner);
  const row=list.data.find((item)=>item.claim_id===claim);
  assert.ok(row,"accepted receipt visible to assigned partner");
  assert.equal(row.result,"ACCEPTED");assert.equal(row.measured_weight_g,42);assert.equal(row.material_category,"PP");
  assert.equal(row.available_for_batch,true);assert.equal(row.batch_id,null);
  assert.equal(JSON.stringify(list.data).includes(owner),false,"no consumer identity leaks");
  const accepted=await receipts(partner,{result:"ACCEPTED"});assert.ok(accepted.data.every((item)=>item.result==="ACCEPTED"));
  const rejected=await receipts(partner,{result:"REJECTED"});assert.equal(rejected.data.some((item)=>item.claim_id===claim),false);
  const unbatched=await receipts(partner,{unbatched:true});assert.ok(unbatched.data.some((item)=>item.claim_id===claim));
  assert.equal((await receipts(outsider)).data.some((item)=>item.claim_id===claim),false,"unassigned membership sees no receipts");
  await fails(user(owner,db=>db.query("select public.list_partner_receipts(null,null,null,null,20,null,null)")),/FORBIDDEN/);
  await fails(user(partner,db=>db.query("select * from public.verifications")),/permission denied/);
});

test("processor options list active PARTNER organizations only",async()=>{
  const options=await run(partner,"select public.partner_processor_options() result",[]);
  const ids=options.data.map((item)=>item.id);
  assert.ok(ids.includes(partnerOrg));assert.ok(ids.includes(processorOrg));
  await root.query("update public.organizations set active=false where id=$1",[processorOrg]);
  try{
    const after=await run(partner,"select public.partner_processor_options() result",[]);
    assert.equal(after.data.some((item)=>item.id===processorOrg),false,"inactive org hidden");
  }finally{await root.query("update public.organizations set active=true where id=$1",[processorOrg]);}
  await fails(user(owner,db=>db.query("select public.partner_processor_options()")),/FORBIDDEN/);
});

test("batch detail is readable by collection and processing orgs, hidden from outsiders",async()=>{
  const ctx=await context(),claim=await collect(ctx);
  const created=await run(partner,"select public.create_batch($1,$2,$3) result",[[claim],processorOrg,randomUUID()]);
  assert.equal(created.data.status,"OPEN");const batchId=created.data.batch_id;
  const asPartner=await run(partner,"select public.get_partner_batch($1) result",[batchId]);
  const asProcessor=await run(processor,"select public.get_partner_batch($1) result",[batchId]);
  assert.equal(asPartner.data.batch_id,batchId);assert.equal(asProcessor.data.batch_id,batchId);
  assert.equal(asPartner.data.collected_weight_g,42);assert.equal(asPartner.data.items[0].claim_id,claim);
  assert.equal(JSON.stringify(asPartner.data).includes(owner),false);
  assert.equal((await run(outsider,"select public.get_partner_batch($1) result",[batchId])).error,"NOT_FOUND");
  const after=await receipts(partner,{unbatched:true});
  assert.equal(after.data.some((item)=>item.claim_id===claim),false,"batched item leaves the unbatched queue");
  const batched=await receipts(partner);
  assert.equal(batched.data.find((item)=>item.claim_id===claim).batch_id,batchId);
});