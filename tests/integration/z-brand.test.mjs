import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before,after,afterEach,test } from "node:test";
import pg from "pg";
import { brandMetricsQuery, brandBatchesQuery, getBrandMetrics, listBrandBatches, getBrandBatch } from "../../apps/web/lib/brand/service.ts";
import { generateDropoffToken } from "../../apps/web/lib/claims/qr.ts";

const connectionString=process.env.TEST_DATABASE_URL;
if(!connectionString)throw new Error("Run npm run test:db -- --brand-only");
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
  await root.query(`create function public.test_brand_accept_time() returns trigger language plpgsql as $$begin
    if exists(select 1 from public.claims where id=new.claim_id and consumer_id='${owner}') then
      select created_at into new.verified_at from public.claims where id=new.claim_id;
    end if; return new; end;$$;
    create trigger test_brand_accept_time before insert on public.verifications for each row execute function public.test_brand_accept_time()`);
  await root.query("insert into public.point_assignments(user_id,point_id) values($1,$2)",[partner,point]);
});
afterEach(async()=>{await root.query("delete from private.claim_request_limits where actor_id=any($1::uuid[]) and operation in ('batch_command','batch_read','recovery_upload','brand_read')",[[partner,processor,outsider,brandUser,brandOther]]);});
after(async()=>{
  await root.query("drop trigger test_brand_accept_time on public.verifications; drop function public.test_brand_accept_time()");
  await root.query("delete from public.point_assignments where user_id=$1",[partner]);
  await root.query("delete from public.memberships where user_id=any($1::uuid[])",[[partner,processor,outsider,brandUser,brandOther]]);
  await root.query("delete from public.organizations where id=$1",[foreignOrg]);
  for(const ctx of fixtures){await root.query("update public.products set eligible=false where id=$1",[ctx.product]);await root.query("update public.campaigns set status='CLOSED' where id=$1",[ctx.campaign]);}await root.end();
});

const metrics=async(product,from=period[0],to=period[1],actor=brandUser,material=null,atPoint=null)=>run(actor,"select public.get_brand_metrics($1,$2,$3,$4,$5) result",[from,to,product,material,atPoint]);
const listing=async(product,{from=period[0],to=period[1],limit=20,before=null,id=null,status=null,actor=brandUser}={})=>run(actor,"select public.list_brand_batches($1,$2,$3,null,null,$4,$5,$6,$7) result",[from,to,product,status,limit,before,id]);
const batchDetail=(id,actor=brandUser)=>run(actor,"select public.get_brand_batch($1) result",[id]);
const stub=(data)=>({rpc:async()=>({data,error:null})});

test("empty metrics, role denial and cross-brand batch isolation preserve private data",async()=>{
  const none=(await metrics(randomUUID())).data;
  assert.equal(none.collected_units,0);assert.equal(none.program_cost_rp,0);assert.equal(none.recovery_rate,null);assert.equal(none.recovery_rate_reason,"NO_COLLECTIONS");
  assert.equal(none.return_rate,null);assert.equal(none.return_rate_reason,"DISTRIBUTION_DATA_UNAVAILABLE");
  assert.deepEqual(none.collection_series,[]);assert.deepEqual(none.outcome_period.series,[]);
  for(const actor of [owner,partner,processor])await fails(metrics(null,...period,actor),/FORBIDDEN/);
  await fails(as("anon",null,db=>db.query("select public.get_brand_metrics($1,$2)",period)),/permission denied/);
  const a=await context(),b=await context({brandId:brandB}),ca=await collect(a),cb=await collect(b);
  const ba=(await create([ca])).data.batch_id,bb=(await create([cb])).data.batch_id;
  assert.equal((await metrics(a.product,...period,brandOther)).data.collected_units,0);
  assert.equal((await metrics(b.product)).data.collected_units,0);
  assert.equal((await batchDetail(bb)).error,"NOT_FOUND");assert.equal((await batchDetail(ba,brandOther)).error,"NOT_FOUND");
  assert.equal((await listing(b.product)).data.length,0);
  for(const table of ["claims","verifications","batch_items","recovery_events"]) {
    const rows=await user(brandUser,db=>db.query(`select * from public.${table}`).catch(error=>({denied:error.message})));
    assert.ok(rows.denied?.includes("permission denied") || rows.rows.length===0);
  }
});

test("real 42g/30g settlement reports Rp942, safe detail, actual series and immutable history after archive",async()=>{
  const ctx=await context(),claim=await collect(ctx),{b,e}=await received([claim]);
  const key=randomUUID();await outcome(b,e,30,12,null,key);await outcome(b,e,30,12,null,key);
  const raw=await metrics(ctx.product),data=await getBrandMetrics(stub(raw),brandMetricsQuery.parse({from:today,to:tomorrow,product_id:ctx.product}));
  assert.equal(data.collected_units,1);assert.equal(data.collected_weight_g,42);assert.equal(data.recovered_weight_g,30);assert.equal(data.recovery_rate,30/42);
  assert.equal(data.recovery_rate_reason,null);assert.equal(data.program_cost_rp,942);assert.equal(data.partner_compensation_rp,300);
  assert.equal(data.processor_reserved_rp,0);assert.equal(data.processor_earned_rp,142);assert.equal(data.participating_partner_count,1);
  assert.deepEqual(data.collection_series,[{date:today,collected_units:1,collected_weight_g:42}]);assert.equal(data.outcome_period.recovered_weight_g,30);
  const detail=await getBrandBatch(stub(await batchDetail(b)),b);assert.equal(detail.items.length,1);assert.equal(detail.events.length,2);
  const json=JSON.stringify(detail);for(const secret of [owner,partner,processor,'private_path','evidence_id','"reason":','token_hash','consumer_id'])assert.equal(json.includes(secret),false,secret);
  assert.equal(detail.items[0].measured_weight_g,42);assert.equal(detail.receipt_difference_g,0);
  await root.query("update public.products set eligible=false where id=$1",[ctx.product]);await root.query("update public.campaigns set status='CLOSED' where id=$1",[ctx.campaign]);
  assert.equal((await metrics(ctx.product)).data.collected_units,1);
});

test("multi-item recovery counts batch mass once; mixed date/product cohorts never allocate batch grams to a subset",async()=>{
  const ctx=await context(),one=await collect(ctx,21,"2001-01-01T00:00:00+07:00"),two=await collect(ctx,21,"2001-01-02T00:00:00+07:00");
  const {b,e}=await received([one,two]);await outcome(b,e);
  const all=(await metrics(ctx.product,"2001-01-01T00:00:00+07:00","2001-01-03T00:00:00+07:00")).data;
  assert.equal(all.collected_units,2);assert.equal(all.collected_weight_g,42);assert.equal(all.recovered_weight_g,30);assert.equal(all.program_cost_rp,1884);
  assert.equal(all.outcome_period.recovered_weight_g,0);assert.equal(all.recovery_rate,30/42);
  const mixed=(await metrics(ctx.product,"2001-01-01T00:00:00+07:00","2001-01-02T00:00:00+07:00")).data;
  assert.equal(mixed.collected_units,1);assert.equal(mixed.recovered_weight_g,0);assert.equal(mixed.recovery_rate,null);assert.equal(mixed.recovery_rate_reason,"COHORT_MISMATCH");assert.equal(mixed.mixed_cohort_batches,1);
  const current=(await metrics(ctx.product)).data;assert.equal(current.collected_units,0);assert.equal(current.outcome_period.recovered_weight_g,30);assert.equal(current.outcome_period.batch_count,1);
  const a=await context(),d=await context(),ca=await collect(a,21),cd=await collect(d,21),batch=await received([ca,cd]);await outcome(batch.b,batch.e);
  const subset=(await metrics(a.product)).data;assert.equal(subset.recovered_weight_g,0);assert.equal(subset.outcome_period.recovered_weight_g,0);assert.equal(subset.outcome_period.excluded_mixed_filter_batches,1);
  const list=(await listing(a.product)).data;assert.equal(list.length,1);assert.equal(list[0].matching_cohort_units,1);assert.equal(list[0].item_count,2);assert.equal(list[0].cohort_complete,false);assert.equal(list[0].recovered_weight_g,30);
});

test("pending, zero recovery and discrepant receipts produce honest coverage and rates",async()=>{
  const pending=await context();await collect(pending);
  const p=(await metrics(pending.product)).data;assert.equal(p.recovery_rate_reason,"INCOMPLETE_COVERAGE");assert.equal(p.processor_reserved_rp,200);assert.equal(p.program_cost_rp,1000);
  const zero=await context(),c=await collect(zero),batch=await received([c]);await outcome(batch.b,batch.e,0,42);
  const z=(await metrics(zero.product)).data;assert.equal(z.recovery_rate,0);assert.equal(z.program_cost_rp,800);
  const discrepancy=await context(),cd=await collect(discrepancy),b=await inTransit([cd]),e=await evidence(b);await receive(b,e,40,"Scale difference");await outcome(b,e,40,0);
  const d=(await metrics(discrepancy.product)).data;assert.equal(d.recovered_weight_g,40);assert.equal(d.receipt_discrepancy_batches,1);assert.equal(d.recovery_rate,null);assert.equal(d.recovery_rate_reason,"MASS_DISCREPANCY");
  const scanned=(await root.query("insert into public.claims(consumer_id,point_id,product_id) values($1,$2,$3) returning id",[owner,point,pending.product])).rows[0].id;
  assert.ok(scanned);assert.equal((await metrics(pending.product)).data.collected_units,1);
});

test("WIB half-open filters, strict DTOs, keyset pagination and status filters remain consistent",async()=>{
  const ctx=await context(),from="2001-01-01T00:00:00+07:00",to="2001-01-02T00:00:00+07:00";
  for(const at of ["2000-12-31T16:59:59Z","2000-12-31T17:00:00Z","2001-01-01T16:59:59Z","2001-01-01T17:00:00Z"])await create([await collect(ctx,42,at)]);
  const data=(await metrics(ctx.product,from,to)).data;assert.equal(data.collected_units,2);assert.deepEqual(data.collection_series,[{date:"2001-01-01",collected_units:2,collected_weight_g:84}]);
  assert.equal((await metrics(ctx.product,from,to,brandUser,"GLASS")).data.collected_units,0);assert.equal((await metrics(ctx.product,from,to,brandUser,null,randomUUID())).data.collected_units,0);
  const raw=await listing(ctx.product,{from,to,limit:1}),input=brandBatchesQuery.parse({from:"2001-01-01",to:"2001-01-02",product_id:ctx.product,limit:1});
  const first=await listBrandBatches(stub(raw),input);assert.equal(first.items.length,1);assert.ok(first.next_cursor);
  const cursor=brandBatchesQuery.parse({from:"2001-01-01",to:"2001-01-02",cursor:first.next_cursor}).cursor;
  const second=(await listing(ctx.product,{from,to,limit:1,before:cursor.created_at,id:cursor.id})).data;assert.equal(second.length,1);assert.notEqual(first.items[0].batch_id,second[0].batch_id);
  assert.equal((await listing(ctx.product,{from,to,status:"RECOVERED"})).data.length,0);
  for(const query of [{from:"2001-01-02",to:"2001-01-01"},{from:"2001-01-01",to:"2003-01-01"},{from:"2001-02-30",to:"2001-03-02"},{from:today,to:tomorrow,brand_id:brandB}])assert.equal(brandMetricsQuery.safeParse(query).success,false);
  assert.equal((await metrics(ctx.product,to,from)).error,"VALIDATION_ERROR");assert.equal((await metrics(ctx.product,"2001-01-01T00:00:00Z",to)).error,"VALIDATION_ERROR");
});

test("brand quotas and live membership/organization revocation protect every RPC",async()=>{
  const ctx=await context(),id=(await create([await collect(ctx)])).data.batch_id;
  await root.query("delete from public.memberships where user_id=$1",[brandUser]);
  await fails(metrics(ctx.product),/FORBIDDEN/);await fails(listing(ctx.product),/FORBIDDEN/);await fails(batchDetail(id),/FORBIDDEN/);
  await root.query("insert into public.memberships(user_id,org_id,role) values($1,$2,'BRAND')",[brandUser,brand]);
  await root.query("update public.organizations set active=false where id=$1",[brand]);await fails(batchDetail(id),/FORBIDDEN/);await root.query("update public.organizations set active=true where id=$1",[brand]);
  await root.query("insert into private.claim_request_limits(actor_id,operation,window_start,attempts) values($1,'brand_read',clock_timestamp(),60) on conflict(actor_id,operation) do update set attempts=60,window_start=clock_timestamp()",[brandUser]);
  assert.equal((await batchDetail(id)).error,"RATE_LIMITED");assert.equal((await metrics(ctx.product)).error,"RATE_LIMITED");assert.equal((await listing(ctx.product)).error,"RATE_LIMITED");
});
