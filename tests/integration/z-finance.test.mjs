import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before,after,afterEach,test } from "node:test";
import pg from "pg";
import { brandMetricsQuery } from "../../apps/web/lib/brand/service.ts";
import { listCampaigns,listRates,listLedger,listAudit,getReport,appendRate,fundCampaign,ledgerQuery,auditQuery,campaignListQuery } from "../../apps/web/lib/brand/finance.ts";
import { reportCsv } from "../../apps/web/lib/brand/csv.ts";
import { generateDropoffToken } from "../../apps/web/lib/claims/qr.ts";

const connectionString=process.env.TEST_DATABASE_URL;
if(!connectionString)throw new Error("Run npm run test:db -- --finance-only");
const root=new pg.Client({connectionString});
const owner=randomUUID(),partner=randomUUID(),processor=randomUUID(),outsider=randomUUID(),foreignOrg=randomUUID();
const brand="00000000-0000-4000-8000-0000000000a1",brandB="00000000-0000-4000-8000-0000000000a2";
const partnerOrg="00000000-0000-4000-8000-0000000000b1",processorOrg="00000000-0000-4000-8000-0000000000c1",point="30000000-0000-4000-8000-0000000000d1";
const brandUser=randomUUID(),brandOther=randomUUID();
const fixtures=[];
const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
const tomorrow=new Date(Date.parse(`${today}T00:00:00Z`)+86400000).toISOString().slice(0,10);
const period=[`${today}T00:00:00+07:00`,`${tomorrow}T00:00:00+07:00`];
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
async function collect(ctx,weight=42,at=period[0]){
  const r=ctx.rate,snapshot={rate_id:r.id,rate_version:1,campaign_id:ctx.campaign,product_id:ctx.product,points_award:40,consumer_cost_rp:400,partner_fee_rp:300,processor_fee_rp:r.processor_fee_rp,platform_fee_rp:100};
  const id=(await root.query("insert into public.claims(consumer_id,point_id,product_id,campaign_rate_id,rate_snapshot,status,expires_at,created_at) values($1,$2,$3,$4,$5,'READY_FOR_DROPOFF',clock_timestamp()+interval '24 hours',$6) returning id",[owner,point,ctx.product,r.id,snapshot,at])).rows[0].id;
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
before(async()=>{
  await root.connect();
  for(const id of [owner,partner,processor,outsider,brandUser,brandOther])await root.query("insert into auth.users(id,email) values($1,$2)",[id,`${id}@cireva.test`]);
  await root.query("insert into public.organizations(id,type,name) values($1,'PARTNER','Unassigned test processing partner')",[foreignOrg]);
  await root.query("insert into public.memberships(user_id,org_id,role) values($1,$2,'PARTNER'),($3,$4,'PARTNER'),($5,$6,'PARTNER')",[partner,partnerOrg,processor,processorOrg,outsider,foreignOrg]);
  await root.query("insert into public.memberships(user_id,org_id,role) values($1,$2,'BRAND'),($3,$4,'BRAND')",[brandUser,brand,brandOther,brandB]);
  // Isolated historical fixtures: preserve production append-only history and real accept RPC.
  await root.query(`create function public.test_finance_accept_time() returns trigger language plpgsql as $$begin
    if exists(select 1 from public.claims where id=new.claim_id and consumer_id='${owner}') then
      select created_at into new.verified_at from public.claims where id=new.claim_id;
    end if; return new; end;$$;
    create trigger test_finance_accept_time before insert on public.verifications for each row execute function public.test_finance_accept_time()`);
  await root.query("insert into public.point_assignments(user_id,point_id) values($1,$2)",[partner,point]);
});
afterEach(async()=>{await root.query("delete from private.claim_request_limits where actor_id=any($1::uuid[]) and operation in ('batch_command','batch_read','recovery_upload','brand_read','brand_command')",[[partner,processor,outsider,brandUser,brandOther]]);});
after(async()=>{
  await root.query("drop trigger test_finance_accept_time on public.verifications; drop function public.test_finance_accept_time()");
  await root.query("delete from public.point_assignments where user_id=$1",[partner]);
  await root.query("delete from public.memberships where user_id=any($1::uuid[])",[[partner,processor,outsider,brandUser,brandOther]]);
  await root.query("delete from public.organizations where id=$1",[foreignOrg]);
  for(const ctx of fixtures){await root.query("update public.products set eligible=false where id=$1",[ctx.product]);await root.query("update public.campaigns set status='CLOSED' where id=$1",[ctx.campaign]);}await root.end();
});

const stub=data=>({rpc:async()=>({data,error:null})});
const effective=()=>new Date(Date.now()+3600000).toISOString();
const rateBody=(ctx,patch={})=>({product_id:ctx.product,expected_version:1,points_award:50,consumer_cost_rp:500,partner_fee_rp:300,processor_fee_rp:200,platform_fee_rp:100,effective_at:effective(),...patch});
const append=(ctx,input=rateBody(ctx),key=randomUUID(),actor=brandUser)=>run(actor,"select public.append_campaign_rate($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) result",[ctx.campaign,input.product_id,input.expected_version,input.points_award,input.consumer_cost_rp,input.partner_fee_rp,input.processor_fee_rp,input.platform_fee_rp,input.effective_at,key]);
const fund=(ctx,amount=1000,key=randomUUID(),actor=brandUser)=>run(actor,"select public.fund_demo_campaign($1,$2,$3) result",[ctx.campaign,amount,key]);
const read=(kind,{campaign=null,event=null,entity=null,limit=100,before=null,id=null,actor=brandUser,from=period[0],to=period[1]}={})=>run(actor,"select public.list_brand_finance($1,$2,$3,$4,$5,$6,$7,$8,$9) result",[kind,from,to,campaign,event,entity,limit,before,id]);
const report=(product,from=period[0],to=period[1],actor=brandUser)=>run(actor,"select public.get_brand_report($1,$2,$3,null,null) result",[from,to,product]);
const budget=async ctx=>(await root.query("select funded_rp,committed_rp,version from public.campaigns where id=$1",[ctx.campaign])).rows[0];

test("append-only rate versions serialize optimistic updates and preserve confirmed snapshots",async()=>{
 const ctx=await context(),claim=await collect(ctx),input=rateBody(ctx),key=randomUUID();
 const results=await Promise.all([append(ctx,input,key),append(ctx,input,key)]);assert.deepEqual(results[0],results[1]);assert.equal(results[0].data.version,2);
 await appendRate(stub(results[0]),ctx.campaign,key,input);
 assert.equal((await append(ctx,{...input,points_award:99},key)).error,"IDEMPOTENCY_CONFLICT");
 assert.equal((await append(ctx,input)).error,"VERSION_CONFLICT");
 const rows=(await root.query("select * from public.campaign_rates where campaign_id=$1 order by version",[ctx.campaign])).rows;assert.equal(rows.length,2);assert.equal(rows[0].points_award,40);assert.equal(rows[0].ends_at.toISOString(),input.effective_at);
 const frozen=(await root.query("select rate_snapshot,campaign_rate_id from public.claims where id=$1",[claim])).rows[0];assert.equal(frozen.rate_snapshot.points_award,40);assert.equal(frozen.campaign_rate_id,ctx.rate.id);
 const next=rateBody(ctx,{expected_version:2,effective_at:new Date(Date.now()+7200000).toISOString()});
 const competing=await Promise.all([append(ctx,next),append(ctx,next)]);assert.equal(competing.filter(x=>x.data).length,1);assert.equal(competing.filter(x=>x.error==="VERSION_CONFLICT").length,1);
 const list=await listRates(stub(await read("rates",{campaign:ctx.campaign})),ctx.campaign,campaignListQuery.parse({}));assert.equal(list.items.length,3);
 await fails(root.query("update public.campaign_rates set points_award=999 where id=$1",[ctx.rate.id]),/RATE_IMMUTABLE/);
});

test("rate authorization, retroactive timestamps and invalid money cannot alter history",async()=>{
 const ctx=await context(),other=await context({brandId:brandB});
 assert.equal((await append(ctx,rateBody(ctx),randomUUID(),brandOther)).error,"NOT_FOUND");
 assert.equal((await append(ctx,rateBody(ctx,{product_id:other.product}))).error,"NOT_FOUND");
 assert.equal((await append(ctx,rateBody(ctx,{effective_at:new Date(Date.now()-1000).toISOString()}))).error,"VALIDATION_ERROR");
 assert.equal((await append(ctx,rateBody(ctx,{consumer_cost_rp:-1}))).error,"VALIDATION_ERROR");
 const second=(await root.query("insert into public.campaigns(brand_id,name,status) values($1,'Ambiguous rate fixture','ACTIVE') returning id",[brand])).rows[0].id;
 assert.equal((await append({...ctx,campaign:second},rateBody(ctx,{expected_version:0}))).error,"RATE_UNAVAILABLE");
 await root.query("update public.campaigns set status='CLOSED' where id=$1",[second]);
 // A future tariff may become retroactive while waiting on the product lock.
 await root.query("begin");await root.query("select pg_advisory_xact_lock(hashtextextended('brand_rate_product:'||$1::text,0))",[ctx.product]);
 const delayed=append(ctx,rateBody(ctx,{effective_at:new Date(Date.now()+400).toISOString()}));
 await new Promise(resolve=>setTimeout(resolve,600));await root.query("commit");
 assert.equal((await delayed).error,"VALIDATION_ERROR");
 await root.query("update public.campaigns set status='CLOSED' where id=$1",[ctx.campaign]);assert.equal((await append(ctx)).error,"INVALID_STATE");assert.equal((await fund(ctx)).error,"INVALID_STATE");
 assert.equal((await root.query("select count(*) n from public.campaign_rates where campaign_id=$1",[ctx.campaign])).rows[0].n,"1");
});

test("demo funding commits one ledger credit/audit/receipt, serializes budget increments and reconciles",async()=>{
 const ctx=await context(),key=randomUUID();const both=await Promise.all([fund(ctx,1000,key),fund(ctx,1000,key)]);assert.deepEqual(both[0],both[1]);assert.equal(both[0].data.funded_rp,101000);
 await fundCampaign(stub(both[0]),ctx.campaign,key,{amount_rp:1000});assert.equal((await fund(ctx,1001,key)).error,"IDEMPOTENCY_CONFLICT");
 await Promise.all([fund(ctx,2000),fund(ctx,3000)]);assert.equal(Number((await budget(ctx)).funded_rp),106000);
 assert.equal((await fund(ctx,0)).error,"VALIDATION_ERROR");assert.equal((await fund(ctx,-1)).error,"VALIDATION_ERROR");assert.equal((await fund(ctx,2147483648)).error,"VALIDATION_ERROR");
 assert.equal((await fund(ctx,1000,randomUUID(),brandOther)).error,"NOT_FOUND");
 const list=await listCampaigns(stub(await read("campaigns")),campaignListQuery.parse({limit:100}));const c=list.items.find(x=>x.campaign_id===ctx.campaign);assert.equal(c.funded_rp,c.ledger_funding_rp);assert.equal(c.available_rp,106000);assert.equal(c.committed_rp,0);
 const audit=(await read("audit",{campaign:ctx.campaign,entity:"campaign"})).data;assert.equal(audit.length,3);assert.ok(audit.every(x=>x.action==="CAMPAIGN_DEMO_FUNDED"));
});

test("late failure rolls back funding and rate closure together with audit and receipts",async()=>{
 const ctx=await context(),key=randomUUID(),input=rateBody(ctx);
 await root.query(`create function public.test_finance_fail() returns trigger language plpgsql as $$begin if new.key='${key}' then raise exception 'injected finance failure';end if;return new;end;$$;
 create trigger test_finance_fail after insert on public.idempotency_requests for each row execute function public.test_finance_fail()`);
 try {
  await fails(fund(ctx,1000,key),/injected finance failure/);assert.equal(Number((await budget(ctx)).funded_rp),100000);
  await fails(append(ctx,input,key),/injected finance failure/);
  assert.equal((await root.query("select ends_at from public.campaign_rates where id=$1",[ctx.rate.id])).rows[0].ends_at,null);
  assert.equal((await root.query("select count(*) n from public.campaign_rates where campaign_id=$1",[ctx.campaign])).rows[0].n,"1");
  assert.equal((await read("audit",{campaign:ctx.campaign})).data.length,0);
  assert.equal((await root.query("select count(*) n from public.idempotency_requests where key=$1",[key])).rows[0].n,"0");
 } finally {await root.query("drop trigger test_finance_fail on public.idempotency_requests;drop function public.test_finance_fail()");}
 assert.equal((await fund(ctx,1000,key)).data.funded_rp,101000);assert.equal((await append(ctx,input,key)).data.version,2);
});

test("ledger and audit are scoped, redacted and paginated across claim/batch/campaign events",async()=>{
 const ctx=await context(),claim=await collect(ctx),{b,e}=await received([claim]);await outcome(b,e);await fund(ctx);
 const raw=await read("ledger",{campaign:ctx.campaign}),input=ledgerQuery.parse({from:today,to:tomorrow,campaign_id:ctx.campaign,limit:100});
 const entries=await listLedger(stub(raw),input);assert.equal(entries.items.length,9);assert.equal(entries.items.filter(x=>x.event_type==="CONSUMER_POINTS_CREDIT").length,1);
 const privateValues=[owner,partner,processor,'beneficiary_user_id','idempotency_key','event_key','actor_id','token_hash'];for(const val of privateValues)assert.equal(JSON.stringify(entries).includes(val),false,val);
 const audits=await listAudit(stub(await read("audit",{campaign:ctx.campaign})),auditQuery.parse({from:today,to:tomorrow,campaign_id:ctx.campaign,limit:100}));
 assert.ok(audits.items.some(x=>x.entity_type==="claim"));assert.ok(audits.items.some(x=>x.entity_type==="batch"));assert.ok(audits.items.some(x=>x.entity_type==="campaign"));for(const val of privateValues)assert.equal(JSON.stringify(audits).includes(val),false,val);
 assert.equal((await read("ledger",{campaign:ctx.campaign,event:"PROCESSOR_FEE_EARNED"})).data.length,1);
 const first=(await read("ledger",{campaign:ctx.campaign,limit:1})).data;assert.equal(first.length,2);const second=(await read("ledger",{campaign:ctx.campaign,limit:1,before:first[0].created_at,id:first[0].id})).data;assert.notEqual(first[0].id,second[0].id);
 for(const kind of ["rates","ledger","audit"])assert.equal((await read(kind,{campaign:ctx.campaign,actor:brandOther})).error,"NOT_FOUND");
 await fails(user(brandUser,db=>db.query("select * from public.audit_events")),/permission denied/);
});

test("CSV cohort totals equal metrics and export recovery once with mixed batches excluded",async()=>{
 const ctx=await context(),a=await collect(ctx,21),d=await collect(ctx,21),{b,e}=await received([a,d]);await outcome(b,e);
 const input=brandMetricsQuery.parse({from:today,to:tomorrow,product_id:ctx.product}),data=await getReport(stub(await report(ctx.product)),input);
 const metrics=(await run(brandUser,"select public.get_brand_metrics($1,$2,$3) result",[...period,ctx.product])).data;
 assert.equal(data.claims.length,2);assert.equal(data.batches.length,1);assert.equal(data.claims.reduce((n,c)=>n+c.measured_weight_g,0),metrics.collected_weight_g);
 assert.equal(data.claims.reduce((n,c)=>n+c.consumer_cost_rp+c.partner_fee_rp+c.processor_reserved_rp+c.processor_earned_rp+c.platform_fee_rp,0),metrics.program_cost_rp);
 assert.equal(data.batches.reduce((n,b)=>n+(b.recovered_weight_g??0),0),metrics.recovered_weight_g);assert.equal(data.batches[0].recovered_weight_g,30);
 const csv=reportCsv(data);assert.equal(csv.split('\r\n').length,5);assert.ok(csv.startsWith('\uFEFF"record_type"'));assert.equal(csv.includes(owner),false);
 assert.equal((await report(ctx.product,...period,brandOther)).data.claims.length,0);
 const other=await context(),one=await collect(ctx,21),two=await collect(other,21),mixed=await received([one,two]);await outcome(mixed.b,mixed.e);
 const subset=(await report(other.product)).data;assert.equal(subset.batches[0].cohort_complete,false);assert.equal(subset.batches[0].recovered_weight_g,null);
 const empty=(await report(randomUUID())).data;assert.deepEqual(empty.claims,[]);assert.deepEqual(empty.batches,[]);
});

test("membership revocation, wrong roles, direct writes and persistent quotas cannot bypass commands/reports",async()=>{
 const ctx=await context(),key=randomUUID();await fund(ctx,1000,key);
 await root.query("delete from public.memberships where user_id=$1",[brandUser]);await fails(fund(ctx,1000,key),/FORBIDDEN/);await fails(report(ctx.product),/FORBIDDEN/);
 await root.query("insert into public.memberships(user_id,org_id,role) values($1,$2,'BRAND')",[brandUser,brand]);
 await fails(fund(ctx,1000,randomUUID(),owner),/FORBIDDEN/);await fails(as("anon",null,db=>db.query("select public.fund_demo_campaign($1,1000,$2)",[ctx.campaign,key])),/permission denied/);
 await fails(user(brandUser,db=>db.query("update public.campaigns set funded_rp=999999 where id=$1",[ctx.campaign])),/permission denied/);
 await root.query("insert into private.claim_request_limits(actor_id,operation,window_start,attempts) values($1,'brand_command',clock_timestamp(),30) on conflict(actor_id,operation) do update set attempts=30,window_start=clock_timestamp()",[brandUser]);
 assert.equal((await fund(ctx)).error,"RATE_LIMITED");assert.equal((await append(ctx)).error,"RATE_LIMITED");
 await root.query("insert into private.claim_request_limits(actor_id,operation,window_start,attempts) values($1,'brand_read',clock_timestamp(),60) on conflict(actor_id,operation) do update set attempts=60,window_start=clock_timestamp()",[brandUser]);
 assert.equal((await report(ctx.product)).error,"RATE_LIMITED");assert.equal((await read("ledger")).error,"RATE_LIMITED");
});
