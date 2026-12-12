import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before,after,test } from "node:test";
import pg from "pg";
import { generateDropoffToken } from "../../apps/web/lib/claims/qr.ts";

const connectionString=process.env.TEST_DATABASE_URL;
if(!connectionString)throw new Error("Run npm run test:db -- --verification-only");
const root=new pg.Client({connectionString});
const owner=randomUUID(),partner=randomUUID(),second=randomUUID(),wrong=randomUUID(),brandUser=randomUUID(),otherBrand=randomUUID();
const point="30000000-0000-4000-8000-0000000000d1",otherPoint="30000000-0000-4000-8000-0000000000d2";
const partnerOrg="00000000-0000-4000-8000-0000000000b1",brand="00000000-0000-4000-8000-0000000000a1",brandB="00000000-0000-4000-8000-0000000000a2";
const fixtures=[];
async function as(role,id,action){
  const db=new pg.Client({connectionString});await db.connect();
  try{await db.query(`set role ${role}`);await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role,sub:id})]);return await action(db);}finally{await db.end();}
}
const user=(id,action)=>as("authenticated",id,action);
const fails=(promise,pattern)=>assert.rejects(promise,error=>{assert.match(error.message,pattern);return true;});
async function context(funded=5000,amounts=[400,300,200,100]){
  const product=(await root.query("insert into public.products(brand_id,sku,name,form,material_category,eligible) values($1,$2,'Transaction fixture jar','jar','PP',true) returning id",[brand,`TX-${randomUUID()}`])).rows[0].id;
  const campaign=(await root.query("insert into public.campaigns(brand_id,name,status) values($1,'Transaction fixture','ACTIVE') returning id",[brand])).rows[0].id;
  const rate=(await root.query("insert into public.campaign_rates(campaign_id,product_id,version,points_award,consumer_cost_rp,partner_fee_rp,processor_fee_rp,platform_fee_rp,effective_at) values($1,$2,1,40,$3,$4,$5,$6,now()-interval '1 day') returning *",[campaign,product,...amounts])).rows[0];
  if(funded)await fund(campaign,funded);
  const ctx={product,campaign,rate};fixtures.push(ctx);return ctx;
}
async function fund(campaign,amount){await root.query("insert into public.ledger_entries(campaign_id,event_type,amount_rp,direction,event_key) values($1,'DEMO_FUNDING',$2,'CREDIT',$3)",[campaign,amount,`funding:${randomUUID()}`]);}
async function ready(ctx,{claimTtl="24 hours",tokenTtl="30 minutes"}={}){
  // Synthetic confirmed prerequisites isolate T12 from upload/model transport.
  const r=ctx.rate,snapshot={rate_id:r.id,rate_version:r.version,campaign_id:ctx.campaign,product_id:ctx.product,points_award:r.points_award,consumer_cost_rp:r.consumer_cost_rp,partner_fee_rp:r.partner_fee_rp,processor_fee_rp:r.processor_fee_rp,platform_fee_rp:r.platform_fee_rp};
  const id=(await root.query("insert into public.claims(consumer_id,point_id,product_id,campaign_rate_id,rate_snapshot,status,expires_at) values($1,$2,$3,$4,$5,'READY_FOR_DROPOFF',clock_timestamp()+$6::interval) returning id",[owner,point,ctx.product,r.id,snapshot,claimTtl])).rows[0].id;
  const secret=generateDropoffToken();
  await root.query("insert into public.dropoff_tokens(claim_id,token_hash,created_at,expires_at) values($1,$2,clock_timestamp()-interval '1 hour',clock_timestamp()+$3::interval)",[id,secret.hash,tokenTtl]);
  return{id,secret,ctx};
}
async function accept(item,{actor=partner,key=randomUUID(),weight=42,material="PP",checked=true,hash=item.secret.hash}={}){
  return user(actor,async db=>(await db.query("select public.accept_claim($1,$2,$3,$4,$5,$6) result",[item.id,hash,weight,material,checked,key])).rows[0].result);
}
async function reject(item,{actor=partner,key=randomUUID(),reason="Container still contains product"}={}){
  return user(actor,async db=>(await db.query("select public.reject_claim($1,$2,$3,$4) result",[item.id,item.secret.hash,reason,key])).rows[0].result);
}
async function state(item){
  const c=(await root.query("select status from public.claims where id=$1",[item.id])).rows[0].status;
  const used=(await root.query("select used_at from public.dropoff_tokens where token_hash=$1",[item.secret.hash])).rows[0].used_at;
  const n=async(table,column)=>Number((await root.query(`select count(*) n from public.${table} where ${column}=$1`,[item.id])).rows[0].n);
  return{status:c,used:used!==null,verifications:await n("verifications","claim_id"),ledger:await n("ledger_entries","claim_id"),audit:await n("audit_events","entity_id")};
}
before(async()=>{
  await root.connect();
  for(const id of [owner,partner,second,wrong,brandUser,otherBrand])await root.query("insert into auth.users(id,email) values($1,$2)",[id,`${id}@cireva.test`]);
  for(const id of [partner,second,wrong])await root.query("insert into public.memberships(user_id,org_id,role) values($1,$2,'PARTNER')",[id,partnerOrg]);
  await root.query("insert into public.memberships(user_id,org_id,role) values($1,$2,'BRAND'),($3,$4,'BRAND')",[brandUser,brand,otherBrand,brandB]);
  await root.query("insert into public.point_assignments(user_id,point_id) values($1,$2),($3,$2),($4,$5)",[partner,point,second,wrong,otherPoint]);
});
after(async()=>{
  await root.query("delete from public.point_assignments where user_id=any($1::uuid[])",[[partner,second,wrong]]);
  await root.query("delete from public.memberships where user_id=any($1::uuid[])",[[partner,second,wrong,brandUser,otherBrand]]);
  for(const fixture of fixtures){await root.query("update public.products set eligible=false where id=$1",[fixture.product]);await root.query("update public.campaigns set status='CLOSED' where id=$1",[fixture.campaign]);}
  await root.end();
});

test("acceptance atomically creates one verification, five exact ledger entries, budget, audit and private receipt",async()=>{
  const ctx=await context(),item=await ready(ctx),key=randomUUID();
  const response=await accept(item,{key});
  assert.equal(response.data.points_awarded,40);assert.equal(response.data.program_commitment_rp,1000);
  assert.deepEqual(await state(item),{status:"COLLECTED",used:true,verifications:1,ledger:5,audit:1});
  const rows=(await root.query("select event_type,amount_points,amount_rp,direction from public.ledger_entries where claim_id=$1 order by event_type::text",[item.id])).rows;
  assert.deepEqual(rows.map(row=>[row.event_type,row.amount_points,Number(row.amount_rp),row.direction]),[
    ["CONSUMER_COST_EARNED",0,400,"CREDIT"],["CONSUMER_POINTS_CREDIT",40,0,"CREDIT"],["PARTNER_FEE_EARNED",0,300,"CREDIT"],["PLATFORM_FEE_EARNED",0,100,"CREDIT"],["PROCESSOR_FEE_RESERVED",0,200,"CREDIT"]]);
  assert.equal(Number((await root.query("select committed_rp from public.campaigns where id=$1",[ctx.campaign])).rows[0].committed_rp),1000);
  const saved=(await root.query("select * from public.idempotency_requests where actor_id=$1 and key=$2",[partner,key])).rows[0];
  assert.deepEqual(saved.response,response.data);assert.match(saved.request_hash,/^[0-9a-f]{64}$/);
  for(const secret of [item.secret.token,item.secret.hash,owner])assert.equal(JSON.stringify(saved.response).includes(secret),false);
  assert.equal((await user(owner,db=>db.query("select * from public.ledger_entries where claim_id=$1",[item.id]))).rowCount,2);
  assert.equal((await user(partner,db=>db.query("select * from public.ledger_entries where claim_id=$1",[item.id]))).rowCount,1);
  const brandRows=await user(brandUser,db=>db.query("select * from public.ledger_entries where campaign_id=$1",[ctx.campaign]));
  assert.ok(brandRows.rows.every(row=>row.beneficiary_user_id===null));
  assert.equal((await user(otherBrand,db=>db.query("select * from public.ledger_entries where campaign_id=$1",[ctx.campaign]))).rowCount,0);
  const balance=(await user(brandUser,db=>db.query("select * from public.campaign_funding_reconciliation where campaign_id=$1",[ctx.campaign]))).rows[0];
  assert.equal(balance.is_reconciled,true);assert.equal(Number(balance.available_rp),4000);
  for(const table of ["verifications","audit_events","idempotency_requests"]){
    await fails(user(partner,db=>db.query(`select * from public.${table}`)),/permission denied/);
    await fails(root.query(`delete from public.${table}`),/TRANSACTION_HISTORY_APPEND_ONLY/);
  }
  await fails(user(brandUser,db=>db.query("update public.campaigns set committed_rp=0 where id=$1",[ctx.campaign])),/permission denied/);
  await fails(user(owner,db=>db.query("insert into public.ledger_entries(event_type,event_key) values('CONSUMER_POINTS_CREDIT','forged')")),/permission denied/);
});

test("rejection consumes QR and persists audit/idempotency but never credit or commitment",async()=>{
  const item=await ready(await context()),key=randomUUID();
  const first=await reject(item,{key});
  assert.equal(first.data.status,"REJECTED");assert.deepEqual(await reject(item,{key}),first);
  assert.deepEqual(await state(item),{status:"REJECTED",used:true,verifications:1,ledger:0,audit:1});
  assert.equal(Number((await root.query("select committed_rp from public.campaigns where id=$1",[item.ctx.campaign])).rows[0].committed_rp),0);
  assert.equal((await reject(item,{key,reason:"different reason"})).error,"IDEMPOTENCY_CONFLICT");
  assert.equal((await accept(item)).error,"TOKEN_USED");
});

test("scope, physical inputs, material, eligibility, expiry and revoked-token denials leave no partial economics",async()=>{
  const ctx=await context(),item=await ready(ctx);
  assert.equal((await accept(item,{actor:wrong})).error,"NOT_FOUND");
  await fails(accept(item,{actor:owner}),/FORBIDDEN/);
  await fails(as("anon",null,db=>db.query("select public.reject_claim($1,$2,'x',$3)",[item.id,item.secret.hash,randomUUID()])),/permission denied/);
  assert.equal((await accept(item,{weight:0})).error,"VALIDATION_ERROR");
  assert.equal((await accept(item,{checked:false})).error,"VALIDATION_ERROR");
  assert.equal((await accept(item,{material:"GLASS"})).error,"MATERIAL_MISMATCH");
  assert.equal((await accept(item,{hash:generateDropoffToken().hash})).error,"NOT_FOUND");
  await root.query("update public.products set eligible=false where id=$1",[ctx.product]);
  assert.equal((await accept(item)).error,"INVALID_CANDIDATE");
  await root.query("update public.products set eligible=true where id=$1",[ctx.product]);
  await root.query("update public.campaigns set status='PAUSED' where id=$1",[ctx.campaign]);
  assert.equal((await accept(item)).error,"RATE_UNAVAILABLE");
  await root.query("update public.campaigns set status='ACTIVE' where id=$1",[ctx.campaign]);
  const expiredToken=await ready(ctx,{tokenTtl:"-1 second"}),expiredClaim=await ready(ctx,{claimTtl:"-1 second"});
  assert.equal((await accept(expiredToken)).error,"TOKEN_EXPIRED");assert.equal((await accept(expiredClaim)).error,"CLAIM_EXPIRED");
  await root.query("update public.dropoff_tokens set revoked_at=clock_timestamp() where token_hash=$1",[item.secret.hash]);
  assert.equal((await accept(item)).error,"TOKEN_REVOKED");
  for(const row of [item,expiredToken,expiredClaim])assert.deepEqual(await state(row),{status:"READY_FOR_DROPOFF",used:false,verifications:0,ledger:0,audit:0});
});

test("same-key concurrent calls replay exactly once; changed payload/claim conflicts",async()=>{
  const ctx=await context(),item=await ready(ctx),key=randomUUID();
  const responses=await Promise.all([accept(item,{key}),accept(item,{key})]);
  assert.deepEqual(responses[0],responses[1]);assert.equal(responses[0].data.status,"COLLECTED");
  assert.equal((await accept(item,{key,weight:43})).error,"IDEMPOTENCY_CONFLICT");
  const other=await ready(ctx);assert.equal((await accept(other,{key})).error,"IDEMPOTENCY_CONFLICT");
  assert.deepEqual(await state(item),{status:"COLLECTED",used:true,verifications:1,ledger:5,audit:1});
  assert.equal((await state(other)).used,false);
});

test("different actors/keys and accept-vs-reject races can finalize a claim only once",async()=>{
  const ctx=await context(),item=await ready(ctx);
  const results=await Promise.all([accept(item),accept(item,{actor:second})]);
  assert.equal(results.filter(row=>row.data).length,1);assert.equal(results.filter(row=>row.error==="TOKEN_USED").length,1);
  assert.deepEqual(await state(item),{status:"COLLECTED",used:true,verifications:1,ledger:5,audit:1});
  const race=await ready(ctx);const mixed=await Promise.all([accept(race),reject(race,{actor:second})]);
  assert.equal(mixed.filter(row=>row.data).length,1);
  const actual=await state(race);assert.equal(actual.verifications,1);assert.equal(actual.audit,1);assert.equal(actual.used,true);
  assert.equal(actual.ledger,actual.status==="COLLECTED"?5:0);
});

test("shared campaign budget serializes two claims; loser rolls back and can retry same key after funding",async()=>{
  const ctx=await context(1000),items=[await ready(ctx),await ready(ctx)],keys=[randomUUID(),randomUUID()];
  const results=await Promise.all([accept(items[0],{key:keys[0]}),accept(items[1],{actor:second,key:keys[1]})]);
  assert.equal(results.filter(row=>row.data).length,1);assert.equal(results.filter(row=>row.error==="BUDGET_INSUFFICIENT").length,1);
  const loser=results.findIndex(row=>row.error),actor=loser===0?partner:second;
  assert.deepEqual(await state(items[loser]),{status:"READY_FOR_DROPOFF",used:false,verifications:0,ledger:0,audit:0});
  assert.equal((await root.query("select * from public.idempotency_requests where actor_id=$1 and key=$2",[actor,keys[loser]])).rowCount,0);
  await fund(ctx.campaign,1000);
  assert.equal((await accept(items[loser],{actor,key:keys[loser]})).data.status,"COLLECTED");
  assert.equal(Number((await root.query("select committed_rp from public.campaigns where id=$1",[ctx.campaign])).rows[0].committed_rp),2000);
});

test("failure after the idempotency insert rolls back QR, status, verification, ledger, budget, audit and receipt",async()=>{
  const item=await ready(await context()),key="essential-failure-0001";
  await root.query("create function private.test_fail_receipt() returns trigger language plpgsql as $$ begin if new.key='essential-failure-0001' then raise exception 'ESSENTIAL_INJECTED_FAILURE'; end if; return new; end; $$");
  await root.query("create trigger test_fail_receipt after insert on public.idempotency_requests for each row execute function private.test_fail_receipt()");
  try{await fails(accept(item,{key}),/ESSENTIAL_INJECTED_FAILURE/);}finally{
    await root.query("drop trigger test_fail_receipt on public.idempotency_requests");await root.query("drop function private.test_fail_receipt()");
  }
  assert.deepEqual(await state(item),{status:"READY_FOR_DROPOFF",used:false,verifications:0,ledger:0,audit:0});
  assert.equal(Number((await root.query("select committed_rp from public.campaigns where id=$1",[item.ctx.campaign])).rows[0].committed_rp),0);
  assert.equal((await root.query("select * from public.idempotency_requests where key=$1",[key])).rowCount,0);
  assert.equal((await accept(item,{key})).data.status,"COLLECTED");
});

test("receipt replay rechecks assignment; reissue and acceptance cannot race into double credit",async()=>{
  const ctx=await context(),item=await ready(ctx),key=randomUUID(),first=await accept(item,{key});
  await root.query("delete from public.point_assignments where user_id=$1 and point_id=$2",[partner,point]);
  try{assert.equal((await accept(item,{key})).error,"NOT_FOUND");}finally{await root.query("insert into public.point_assignments(user_id,point_id) values($1,$2)",[partner,point]);}
  assert.deepEqual(await accept(item,{key}),first);
  const race=await ready(ctx),replacement=generateDropoffToken();
  const [accepted,renewed]=await Promise.all([accept(race),user(owner,async db=>(await db.query("select public.reissue_dropoff_token($1,$2) result",[race.id,replacement.hash])).rows[0].result)]);
  if(renewed.data){assert.equal(accepted.error,"TOKEN_REVOKED");assert.equal((await accept({...race,secret:replacement})).data.status,"COLLECTED");}
  else{assert.equal(accepted.data.status,"COLLECTED");assert.equal(renewed.error,"INVALID_STATE");}
  const actual=await state(race);assert.equal(actual.verifications,1);assert.equal(actual.ledger,5);assert.equal(actual.audit,1);
});

test("commitment sums use bigint arithmetic while points remain independent of measured weight",async()=>{
  const ctx=await context(4_000_000_000,[1_000_000_000,1_000_000_000,1_000_000_000,1_000_000_000]),item=await ready(ctx);
  const receipt=(await accept(item,{weight:1})).data;
  assert.equal(receipt.program_commitment_rp,4_000_000_000);assert.equal(receipt.points_awarded,40);
  assert.equal(Number((await root.query("select committed_rp from public.campaigns where id=$1",[ctx.campaign])).rows[0].committed_rp),4_000_000_000);
});
