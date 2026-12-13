import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before,after,afterEach,test } from "node:test";
import pg from "pg";
import { generateDropoffToken } from "../../apps/web/lib/claims/qr.ts";

const connectionString=process.env.TEST_DATABASE_URL;
if(!connectionString)throw new Error("Run npm run test:db -- --batch-only");
const root=new pg.Client({connectionString});
const owner=randomUUID(),partner=randomUUID(),processor=randomUUID(),outsider=randomUUID(),foreignOrg=randomUUID();
const brand="00000000-0000-4000-8000-0000000000a1",brandB="00000000-0000-4000-8000-0000000000a2";
const partnerOrg="00000000-0000-4000-8000-0000000000b1",processorOrg="00000000-0000-4000-8000-0000000000c1",point="30000000-0000-4000-8000-0000000000d1";
const fixtures=[];
async function as(role,id,action){const db=new pg.Client({connectionString});await db.connect();try{await db.query(`set role ${role}`);await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role,sub:id})]);return await action(db);}finally{await db.end();}}
const user=(id,action)=>as("authenticated",id,action);
const run=(actor,sql,args)=>user(actor,async db=>(await db.query(sql,args)).rows[0].result);
const fails=(promise,pattern)=>assert.rejects(promise,error=>{assert.match(error.message,pattern);return true;});
async function context({brandId=brand,material="PP",reserve=200}={}){
  const product=(await root.query("insert into public.products(brand_id,sku,name,form,material_category,eligible) values($1,$2,'Settlement fixture','jar',$3,true) returning id",[brandId,`BATCH-${randomUUID()}`,material])).rows[0].id;
  const campaign=(await root.query("insert into public.campaigns(brand_id,name,status) values($1,'Settlement fixture','ACTIVE') returning id",[brandId])).rows[0].id;
  const rate=(await root.query("insert into public.campaign_rates(campaign_id,product_id,version,points_award,consumer_cost_rp,partner_fee_rp,processor_fee_rp,platform_fee_rp,effective_at) values($1,$2,1,40,400,300,$3,100,now()-interval '1 day') returning *",[campaign,product,reserve])).rows[0];
  await root.query("insert into public.ledger_entries(campaign_id,event_type,amount_rp,direction,event_key) values($1,'DEMO_FUNDING',100000,'CREDIT',$2)",[campaign,`funding:${randomUUID()}`]);
  const ctx={product,campaign,rate,material};fixtures.push(ctx);return ctx;
}
async function collect(ctx,weight=42){
  const r=ctx.rate,snapshot={rate_id:r.id,rate_version:1,campaign_id:ctx.campaign,product_id:ctx.product,points_award:40,consumer_cost_rp:400,partner_fee_rp:300,processor_fee_rp:r.processor_fee_rp,platform_fee_rp:100};
  const id=(await root.query("insert into public.claims(consumer_id,point_id,product_id,campaign_rate_id,rate_snapshot,status,expires_at) values($1,$2,$3,$4,$5,'READY_FOR_DROPOFF',clock_timestamp()+interval '24 hours') returning id",[owner,point,ctx.product,r.id,snapshot])).rows[0].id;
  const secret=generateDropoffToken();await root.query("insert into public.dropoff_tokens(claim_id,token_hash,expires_at) values($1,$2,clock_timestamp()+interval '30 minutes')",[id,secret.hash]);
  const accepted=await run(partner,"select public.accept_claim($1,$2,$3,$4,true,$5) result",[id,secret.hash,weight,ctx.material,randomUUID()]);
  assert.equal(accepted.data.status,"COLLECTED");return id;
}
const create=(ids,key=randomUUID(),target=processorOrg,actor=partner)=>run(actor,"select public.create_batch($1,$2,$3) result",[ids,target,key]);
const dispatch=(id,key=randomUUID())=>run(partner,"select public.dispatch_batch($1,$2) result",[id,key]);
async function evidence(id,actor=processor){
  // Only Storage metadata is emulated; HTTP decoding/normalizing is checked separately.
  const path=`${id}/${randomUUID()}/${"a".repeat(64)}.webp`;
  await root.query("insert into storage.objects(bucket_id,name,metadata) values('recovery-evidence',$1,'{\"mimetype\":\"image/webp\",\"size\":120}')",[path]);
  const registered=await run(actor,"select public.register_recovery_evidence($1,$2) result",[id,path]);
  assert.ok(registered.data,JSON.stringify(registered));return registered.data.id;
}
const receive=(id,e,grams=42,reason=null,key=randomUUID(),actor=processor)=>run(actor,"select public.receive_batch($1,$2,$3,$4,$5) result",[id,grams,e,reason,key]);
const outcome=(id,e,r=30,residual=12,reason=null,key=randomUUID(),actor=processor)=>run(actor,"select public.record_outcome($1,$2,$3,$4,$5,$6) result",[id,r,residual,e,reason,key]);
async function inTransit(ids){const b=await create(ids);assert.equal(b.data.status,"OPEN");assert.equal((await dispatch(b.data.batch_id)).data.status,"IN_TRANSIT");return b.data.batch_id;}
async function received(ids,grams=42){const b=await inTransit(ids),e=await evidence(b);assert.equal((await receive(b,e,grams)).data.status,"RECEIVED");return{b,e};}
const commitment=async ctx=>Number((await root.query("select committed_rp from public.campaigns where id=$1",[ctx.campaign])).rows[0].committed_rp);
before(async()=>{
  await root.connect();
  for(const id of [owner,partner,processor,outsider])await root.query("insert into auth.users(id,email) values($1,$2)",[id,`${id}@cireva.test`]);
  await root.query("insert into public.organizations(id,type,name) values($1,'PARTNER','Unassigned test processing partner')",[foreignOrg]);
  await root.query("insert into public.memberships(user_id,org_id,role) values($1,$2,'PARTNER'),($3,$4,'PARTNER'),($5,$6,'PARTNER')",[partner,partnerOrg,processor,processorOrg,outsider,foreignOrg]);
  await root.query("insert into public.point_assignments(user_id,point_id) values($1,$2)",[partner,point]);
});
afterEach(async()=>{await root.query("delete from private.claim_request_limits where actor_id=any($1::uuid[]) and operation in ('batch_command','batch_read','recovery_upload')",[[partner,processor,outsider]]);});
after(async()=>{
  await root.query("delete from public.point_assignments where user_id=$1",[partner]);
  await root.query("delete from public.memberships where user_id=any($1::uuid[])",[[partner,processor,outsider]]);
  await root.query("delete from public.organizations where id=$1",[foreignOrg]);
  for(const ctx of fixtures){await root.query("update public.products set eligible=false where id=$1",[ctx.product]);await root.query("update public.campaigns set status='CLOSED' where id=$1",[ctx.campaign]);}await root.end();
});

test("42g received / 30g recovered atomically earns Rp142, releases Rp58 and preserves 40 consumer points",async()=>{
  const ctx=await context(),claim=await collect(ctx),{b,e}=await received([claim]);
  const result=await outcome(b,e);assert.equal(result.data.status,"PARTIALLY_RECOVERED");
  assert.equal(result.data.processor_earned_rp,142);assert.equal(result.data.processor_unearned_released_rp,58);assert.equal(await commitment(ctx),942);
  assert.equal((await root.query("select status from public.claims where id=$1",[claim])).rows[0].status,"PROCESSING_COMPLETED");
  const entries=(await root.query("select event_type,direction,amount_rp,reversal_of,beneficiary_org_id from public.ledger_entries where claim_id=$1",[claim])).rows;
  assert.equal(entries.length,7);const release=entries.find(row=>row.event_type==="PROCESSOR_RESERVE_RELEASE"),earned=entries.find(row=>row.event_type==="PROCESSOR_FEE_EARNED");
  assert.equal(Number(release.amount_rp),200);assert.equal(release.direction,"DEBIT");assert.ok(release.reversal_of);assert.equal(earned.beneficiary_org_id,processorOrg);
  assert.equal(Number((await root.query("select sum(amount_points) n from public.ledger_entries where claim_id=$1",[claim])).rows[0].n),40);
  const detail=(await run(processor,"select public.get_batch($1) result",[b])).data;
  assert.equal(detail.collected_weight_g,42);assert.equal(detail.events.filter(row=>row.event_type==="OUTCOME")[0].recovered_weight_g,30);
  assert.equal(JSON.stringify(detail).includes(owner),false);
  assert.equal((await run(outsider,"select public.get_batch($1) result",[b])).error,"NOT_FOUND");
  assert.equal((await run(outsider,"select public.list_batches('PROCESSING',20,null,null) result",[])).data.length,0);
  for(const table of ["batches","batch_items","recovery_events"])await fails(user(processor,db=>db.query(`select * from public.${table}`)),/permission denied/);
  await fails(root.query("delete from public.recovery_events where batch_id=$1",[b]),/TRANSACTION_HISTORY_APPEND_ONLY/);
});

test("creation enforces brand/material, unique item membership and current partner point control",async()=>{
  const a=await collect(await context()),otherBrandClaim=await collect(await context({brandId:brandB})),otherMaterial=await collect(await context({material:"GLASS"}));
  assert.equal((await create([a,otherBrandClaim])).error,"BATCH_CONFLICT");assert.equal((await create([a,otherMaterial])).error,"BATCH_CONFLICT");
  assert.equal((await create([a,a])).error,"VALIDATION_ERROR");assert.equal((await create([a],randomUUID(),brand)).error,"NOT_FOUND");
  const results=await Promise.all([create([a]),create([a])]);assert.equal(results.filter(row=>row.data).length,1);assert.equal(results.filter(row=>row.error==="BATCH_CONFLICT").length,1);
  const b=results.find(row=>row.data).data.batch_id;
  await root.query("delete from public.point_assignments where user_id=$1",[partner]);
  try{assert.equal((await dispatch(b)).error,"NOT_FOUND");}finally{await root.query("insert into public.point_assignments(user_id,point_id) values($1,$2)",[partner,point]);}
  assert.equal((await root.query("select count(*)::int n from public.batch_items where claim_id=$1",[a])).rows[0].n,1);
});

test("receipt discrepancies and outcome mass/gap constraints are enforced before writes",async()=>{
  const ctx=await context(),claim=await collect(ctx),b=await inTransit([claim]),e=await evidence(b);
  assert.equal((await outcome(b,e)).error,"INVALID_STATE");assert.equal((await receive(b,e,41)).error,"MASS_CONSTRAINT");
  assert.equal((await receive(b,e,-1)).error,"MASS_CONSTRAINT");assert.equal((await receive(b,randomUUID(),42)).error,"NOT_FOUND");
  assert.equal((await receive(b,e,41,"Receipt weighed one gram less")).data.status,"RECEIVED");
  assert.equal((await outcome(b,e,30,12)).error,"MASS_CONSTRAINT");assert.equal((await outcome(b,e,10,10)).error,"MASS_CONSTRAINT");
  assert.equal(await commitment(ctx),1000);
  assert.equal((await outcome(b,e,41,0)).data.status,"RECOVERED");
  assert.equal((await root.query("select status from public.claims where id=$1",[claim])).rows[0].status,"PROCESSING_COMPLETED");
  assert.equal(await commitment(ctx),1000);
});

test("zero/full outcomes and per-claim floor rounding preserve distinct batch/item meaning",async()=>{
  for(const recovered of [0,42]){
    const ctx=await context(),claim=await collect(ctx),{b,e}=await received([claim]);
    const result=await outcome(b,e,recovered,42-recovered);const status=recovered?"RECOVERED":"NOT_RECOVERED";
    assert.equal(result.data.status,status);assert.equal((await root.query("select status from public.claims where id=$1",[claim])).rows[0].status,status);
    assert.equal(await commitment(ctx),recovered?1000:800);
  }
  const ctx=await context({reserve:1}),claims=[await collect(ctx,1),await collect(ctx,1),await collect(ctx,1)],{b,e}=await received(claims,3);
  const result=await outcome(b,e,1,2);assert.equal(result.data.processor_earned_rp,0);assert.equal(result.data.processor_unearned_released_rp,3);
  assert.equal(await commitment(ctx),2400);
  assert.equal(Number((await root.query("select count(*) n from public.recovery_events where batch_id=$1 and event_type='OUTCOME'",[b])).rows[0].n),1);
  assert.equal(Number((await root.query("select sum(amount_points) n from public.ledger_entries where claim_id=any($1::uuid[])",[claims])).rows[0].n),120);
});

test("same-key and competing outcomes settle once and receipt replay rechecks processor scope",async()=>{
  const ctx=await context(),claim=await collect(ctx),{b,e}=await received([claim]),key=randomUUID();
  const results=await Promise.all([outcome(b,e,30,12,null,key),outcome(b,e,30,12,null,key)]);assert.deepEqual(results[0],results[1]);
  assert.equal((await outcome(b,e,31,11,null,key)).error,"IDEMPOTENCY_CONFLICT");assert.equal((await outcome(b,e)).error,"INVALID_STATE");
  assert.equal(Number((await root.query("select count(*) n from public.ledger_entries where claim_id=$1",[claim])).rows[0].n),7);
  await root.query("delete from public.memberships where user_id=$1",[processor]);
  try{await fails(outcome(b,e,30,12,null,key),/FORBIDDEN/);}finally{await root.query("insert into public.memberships(user_id,org_id,role) values($1,$2,'PARTNER')",[processor,processorOrg]);}
  assert.deepEqual(await outcome(b,e,30,12,null,key),results[0]);
  const other=await collect(ctx),prepared=await received([other]);
  const competing=await Promise.all([outcome(prepared.b,prepared.e),outcome(prepared.b,prepared.e)]);
  assert.equal(competing.filter(row=>row.data).length,1);assert.equal(competing.filter(row=>row.error==="INVALID_STATE").length,1);
});

test("late settlement failure and invalid committed balance leave reserve, lifecycle, evidence and receipt unchanged",async()=>{
  const ctx=await context(),claim=await collect(ctx),{b,e}=await received([claim]),key="essential-batch-failure-01";
  await root.query("create function private.test_batch_failure() returns trigger language plpgsql as $$ begin if new.key='essential-batch-failure-01' then raise exception 'ESSENTIAL_BATCH_FAILURE'; end if;return new;end;$$");
  await root.query("create trigger test_batch_failure after insert on public.idempotency_requests for each row execute function private.test_batch_failure()");
  try{await fails(outcome(b,e,30,12,null,key),/ESSENTIAL_BATCH_FAILURE/);}finally{await root.query("drop trigger test_batch_failure on public.idempotency_requests");await root.query("drop function private.test_batch_failure()");}
  assert.equal(await commitment(ctx),1000);assert.equal((await root.query("select status from public.batches where id=$1",[b])).rows[0].status,"RECEIVED");
  assert.equal((await root.query("select status from public.claims where id=$1",[claim])).rows[0].status,"RECEIVED_BY_PROCESSOR");
  assert.equal((await root.query("select * from public.recovery_events where batch_id=$1 and event_type='OUTCOME'",[b])).rowCount,0);
  assert.equal((await root.query("select * from public.idempotency_requests where key=$1",[key])).rowCount,0);
  assert.equal((await root.query("select * from public.ledger_entries where claim_id=$1",[claim])).rowCount,5);
  await root.query("update public.campaigns set committed_rp=10 where id=$1",[ctx.campaign]);
  assert.equal((await outcome(b,e)).error,"INVALID_STATE");await root.query("update public.campaigns set committed_rp=1000 where id=$1",[ctx.campaign]);
  assert.equal((await outcome(b,e,30,12,null,key)).data.processor_earned_rp,142);
});

test("evidence is private, batch-bound and processor-scoped; direct writes and invalid quota bypass fail",async()=>{
  const ctx=await context(),b=await inTransit([await collect(ctx)]),e=await evidence(b),other=await inTransit([await collect(ctx)]);
  assert.equal((await receive(other,e)).error,"NOT_FOUND");assert.equal((await receive(b,e,42,null,randomUUID(),outsider)).error,"NOT_FOUND");
  const path=(await root.query("select private_path from public.recovery_evidence where id=$1",[e])).rows[0].private_path;
  assert.equal((await user(processor,db=>db.query("select * from storage.objects where bucket_id='recovery-evidence' and name=$1",[path]))).rowCount,1);
  for(const actor of [outsider,partner,owner])assert.equal((await user(actor,db=>db.query("select * from storage.objects where name=$1",[path]))).rowCount,0);
  await fails(user(processor,db=>db.query("insert into storage.objects(bucket_id,name) values('recovery-evidence','forged')")),/row-level security/);
  const missing=`${b}/${randomUUID()}/${"b".repeat(64)}.webp`;
  assert.equal((await run(processor,"select public.register_recovery_evidence($1,$2) result",[b,missing])).error,"INVALID_IMAGE");
  await root.query("insert into private.claim_request_limits(actor_id,operation,window_start,attempts) values($1,'batch_command',now(),30) on conflict(actor_id,operation) do update set attempts=30,window_start=now()",[processor]);
  assert.equal((await receive(b,e)).error,"RATE_LIMITED");
});
