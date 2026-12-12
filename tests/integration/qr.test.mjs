import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, after, test } from "node:test";
import pg from "pg";
import { generateDropoffToken } from "../../apps/web/lib/claims/qr.ts";

const connectionString=process.env.TEST_DATABASE_URL;
if (!connectionString) throw new Error("Run npm run test:db -- --qr-only");
const root=new pg.Client({ connectionString });
const owner=randomUUID(),other=randomUUID(),partner=randomUUID(),wrongPoint=randomUUID(),reviewer=randomUUID();
const point="30000000-0000-4000-8000-0000000000d1",secondPoint="30000000-0000-4000-8000-0000000000d2";
const partnerOrg="00000000-0000-4000-8000-0000000000b1",brand="00000000-0000-4000-8000-0000000000a1";
const seededProduct="40000000-0000-4000-8000-000000000001";
let product,campaign,rate;

async function as(role,id,action) {
  const db=new pg.Client({ connectionString }); await db.connect();
  try {
    await db.query(`set role ${role}`);
    await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({ role,sub:id })]);
    return await action(db);
  } finally { await db.end(); }
}
const user=(id,action)=>as("authenticated",id,action);
const fails=(promise,pattern)=>assert.rejects(promise,error=>{assert.match(error.message,pattern);return true;});
const rpc=(id,sql,args)=>user(id,async db=>(await db.query(sql,args)).rows[0].result);
const confirm=(id,hash,sku=seededProduct,actor=owner)=>rpc(actor,"select public.confirm_claim($1,$2,$3) result",[id,sku,hash]);
const reissue=(id,hash,actor=owner)=>rpc(actor,"select public.reissue_dropoff_token($1,$2) result",[id,hash]);
const lookup=(hash,actor=partner)=>rpc(actor,"select public.lookup_dropoff($1) result",[hash]);

async function awaiting(sku=seededProduct) {
  // Synthetic prerequisites only. T08 upload and T09 recognition are separate checks.
  const claim=(await root.query("insert into public.claims(consumer_id,point_id) values($1,$2) returning id",[owner,point])).rows[0].id;
  await root.query("insert into public.vision_results(claim_id,source,decision,candidates,reasons) values($1,'VISION_MODEL','SUGGEST',$2,'[]')",[claim,JSON.stringify([{product_id:sku}])]);
  await root.query("update public.claims set status='AWAITING_CONFIRMATION' where id=$1",[claim]);
  return claim;
}

before(async()=>{
  await root.connect();
  for(const id of [owner,other,partner,wrongPoint,reviewer]) await root.query("insert into auth.users(id,email) values($1,$2)",[id,`${id}@cireva.test`]);
  for(const id of [partner,wrongPoint]) await root.query("insert into public.memberships(user_id,org_id,role) values($1,$2,'PARTNER')",[id,partnerOrg]);
  await root.query("insert into public.point_assignments(user_id,point_id) values($1,$2),($3,$4)",[partner,point,wrongPoint,secondPoint]);
  await root.query("insert into public.staff_roles(user_id,role) values($1,'REVIEWER')",[reviewer]);
  product=(await root.query("insert into public.products(brand_id,sku,name,form,material_category,eligible) values($1,$2,'QR synthetic jar','jar','PP',true) returning id",[brand,`QR-${randomUUID()}`])).rows[0].id;
  campaign=(await root.query("insert into public.campaigns(brand_id,name,status) values($1,'QR synthetic campaign','ACTIVE') returning id",[brand])).rows[0].id;
  rate=(await root.query("insert into public.campaign_rates(campaign_id,product_id,version,points_award,consumer_cost_rp,partner_fee_rp,processor_fee_rp,platform_fee_rp,effective_at) values($1,$2,1,40,400,300,200,100,now()-interval '1 day') returning *",[campaign,product])).rows[0];
});
after(async()=>{
  await root.query("delete from public.point_assignments where user_id=any($1::uuid[])",[[partner,wrongPoint]]);
  await root.query("delete from public.memberships where user_id=any($1::uuid[])",[[partner,wrongPoint]]);
  await root.query("delete from public.staff_roles where user_id=$1",[reviewer]);
  await root.query("update public.products set eligible=false where id=$1",[product]);
  await root.query("update public.campaigns set status='CLOSED' where id=$1",[campaign]);
  await root.end();
});

test("confirmation snapshots exact DB rate; pending only; secrets/tokens table never readable",async()=>{
  const id=await awaiting(product),secret=generateDropoffToken();
  const result=await confirm(id,secret.hash,product);
  assert.equal(result.data.status,"READY_FOR_DROPOFF");assert.equal(result.data.pending_points,40);
  assert.equal(JSON.stringify(result).includes(secret.token),false);assert.equal(JSON.stringify(result).includes(secret.hash),false);
  const row=(await root.query("select * from public.claims where id=$1",[id])).rows[0];
  assert.deepEqual(row.rate_snapshot,{rate_id:rate.id,rate_version:1,campaign_id:campaign,product_id:product,points_award:40,consumer_cost_rp:400,partner_fee_rp:300,processor_fee_rp:200,platform_fee_rp:100});
  const ttl=(await root.query("select extract(epoch from (t.expires_at-t.created_at))::int qr,extract(epoch from(c.expires_at-t.created_at))::int claim from public.dropoff_tokens t join public.claims c on c.id=t.claim_id where c.id=$1",[id])).rows[0];
  assert.deepEqual(ttl,{qr:1800,claim:86400});
  assert.equal((await root.query("select count(*)::int n from public.ledger_entries where claim_id=$1",[id])).rows[0].n,0);
  assert.equal(Number((await root.query("select committed_rp from public.campaigns where id=$1",[campaign])).rows[0].committed_rp),0);
  for(const [role,actor] of [["anon",null],["authenticated",owner],["authenticated",partner],["authenticated",reviewer],["service_role",null]]) await fails(as(role,actor,db=>db.query("select * from public.dropoff_tokens")),/permission denied/);
  await fails(root.query("update public.claims set rate_snapshot=rate_snapshot||'{\"points_award\":999}' where id=$1",[id]),/CLAIM_SNAPSHOT_IMMUTABLE/);
  await fails(root.query("update public.claims set expires_at=expires_at+interval '1 day' where id=$1",[id]),/CLAIM_SNAPSHOT_IMMUTABLE/);
  await fails(root.query("update public.dropoff_tokens set expires_at=expires_at+interval '1 hour' where claim_id=$1",[id]),/TOKEN_IMMUTABLE/);
});

test("wrong owner/reviewer/candidate/state and unavailable rates cannot issue tokens",async()=>{
  const id=await awaiting(),secret=generateDropoffToken();
  assert.equal((await confirm(id,secret.hash,seededProduct,other)).error,"NOT_FOUND");
  await fails(confirm(id,secret.hash,seededProduct,reviewer),/FORBIDDEN/);
  assert.equal((await confirm(id,secret.hash,product)).error,"INVALID_CANDIDATE");
  await root.query("update public.campaigns set status='PAUSED' where id=$1",[campaign]);
  try {const noRate=await awaiting(product);assert.equal((await confirm(noRate,generateDropoffToken().hash,product)).error,"RATE_UNAVAILABLE");}
  finally {await root.query("update public.campaigns set status='ACTIVE' where id=$1",[campaign]);}
  await root.query("update public.products set eligible=false where id=$1",[seededProduct]);
  try {assert.equal((await confirm(id,secret.hash)).error,"INVALID_CANDIDATE");}
  finally {await root.query("update public.products set eligible=true where id=$1",[seededProduct]);}
  const row=(await root.query("select status,rate_snapshot from public.claims where id=$1",[id])).rows[0];
  assert.deepEqual(row,{status:"AWAITING_CONFIRMATION",rate_snapshot:null});
  assert.equal((await reissue(id,generateDropoffToken().hash)).error,"INVALID_STATE");
});

test("reissue keeps original rate/deadline after a new tariff and revokes earlier QR",async()=>{
  const id=await awaiting(product),old=generateDropoffToken(),fresh=generateDropoffToken();
  const initial=await confirm(id,old.hash,product);
  await root.query("update public.campaign_rates set ends_at=clock_timestamp() where id=$1",[rate.id]);
  await root.query("insert into public.campaign_rates(campaign_id,product_id,version,points_award,consumer_cost_rp,partner_fee_rp,processor_fee_rp,platform_fee_rp,effective_at) select campaign_id,product_id,2,80,800,300,200,100,ends_at from public.campaign_rates where id=$1",[rate.id]);
  const renewed=await reissue(id,fresh.hash);
  assert.equal(renewed.data.pending_points,40);assert.equal(renewed.data.claim_expires_at,initial.data.claim_expires_at);
  assert.equal((await lookup(old.hash)).error,"TOKEN_REVOKED");
  const preview=await lookup(fresh.hash);
  assert.equal(preview.data.pending_points,40);assert.equal(preview.data.claim_id,id);
  assert.equal(preview.data.consumer_id,undefined);assert.equal(preview.data.rate_snapshot,undefined);assert.equal(preview.data.token_hash,undefined);
  assert.equal((await lookup(fresh.hash,wrongPoint)).error,"NOT_FOUND");
  await root.query("delete from public.point_assignments where user_id=$1 and point_id=$2",[partner,point]);
  try {assert.equal((await lookup(fresh.hash)).error,"NOT_FOUND");}
  finally {await root.query("insert into public.point_assignments(user_id,point_id) values($1,$2)",[partner,point]);}
  await fails(lookup(fresh.hash,owner),/FORBIDDEN/);
});

test("QR expiry differs from claim expiry; reissue clamps lifetime and used tokens cannot revive",async()=>{
  const source=await awaiting(),initial=generateDropoffToken();await confirm(source,initial.hash);
  async function timedClaim(expiredClaim) {
    const id=(await root.query("insert into public.claims(consumer_id,point_id,product_id,campaign_rate_id,rate_snapshot,status,expires_at,created_at) select consumer_id,point_id,product_id,campaign_rate_id,rate_snapshot,'READY_FOR_DROPOFF',clock_timestamp()+$2::interval,clock_timestamp()-interval '25 hours' from public.claims where id=$1 returning id",[source,expiredClaim?"-1 second":"10 minutes"])).rows[0].id;
    const secret=generateDropoffToken();
    await root.query("insert into public.dropoff_tokens(claim_id,token_hash,created_at,expires_at) values($1,$2,clock_timestamp()-interval '40 minutes',clock_timestamp()-interval '10 minutes')",[id,secret.hash]);
    return {id,secret};
  }
  const valid=await timedClaim(false);
  assert.equal((await lookup(valid.secret.hash)).error,"TOKEN_EXPIRED");
  const fresh=generateDropoffToken(),renewed=await reissue(valid.id,fresh.hash);
  assert.equal(renewed.data.token_expires_at,renewed.data.claim_expires_at);
  assert.equal((await lookup(valid.secret.hash)).error,"TOKEN_REVOKED");
  await root.query("update public.dropoff_tokens set used_at=clock_timestamp() where token_hash=$1",[fresh.hash]);
  assert.equal((await lookup(fresh.hash)).error,"TOKEN_USED");
  assert.equal((await reissue(valid.id,generateDropoffToken().hash)).error,"TOKEN_USED");
  const expired=await timedClaim(true);
  assert.equal((await reissue(expired.id,generateDropoffToken().hash)).error,"CLAIM_EXPIRED");
  assert.equal((await lookup(expired.secret.hash)).error,"CLAIM_EXPIRED");
});

test("concurrent confirm/reissue leaves one active token; hash collision rolls back snapshot writes",async()=>{
  const id=await awaiting(),secrets=[generateDropoffToken(),generateDropoffToken()];
  const issued=await Promise.all(secrets.map(secret=>confirm(id,secret.hash)));
  assert.equal(issued.filter(item=>item.data).length,1);assert.equal(issued.filter(item=>item.error==="INVALID_STATE").length,1);
  const active=(await root.query("select token_hash from public.dropoff_tokens where claim_id=$1 and used_at is null and revoked_at is null",[id])).rows[0].token_hash;
  const duplicate=await awaiting();
  assert.equal((await confirm(duplicate,active)).error,"DUPLICATE_REQUEST");
  const unchanged=(await root.query("select status,rate_snapshot from public.claims where id=$1",[duplicate])).rows[0];
  assert.deepEqual(unchanged,{status:"AWAITING_CONFIRMATION",rate_snapshot:null});
  const replacements=[generateDropoffToken(),generateDropoffToken()];
  const results=await Promise.all(replacements.map(secret=>reissue(id,secret.hash)));
  assert.equal(results.filter(item=>item.data).length,2);
  assert.equal((await root.query("select count(*)::int n from public.dropoff_tokens where claim_id=$1 and used_at is null and revoked_at is null",[id])).rows[0].n,1);
  assert.equal((await lookup(active)).error,"TOKEN_REVOKED");
});

test("failed lookup attempts commit their quota even through direct RPC; mutations are bounded",async()=>{
  await root.query("insert into private.claim_request_limits(actor_id,operation,window_start,attempts) values($1,'partner_lookup',now(),59) on conflict(actor_id,operation) do update set window_start=now(),attempts=59",[partner]);
  assert.equal((await lookup(generateDropoffToken().hash)).error,"NOT_FOUND");
  assert.equal((await lookup(generateDropoffToken().hash)).error,"RATE_LIMITED");
  assert.equal((await root.query("select attempts from private.claim_request_limits where actor_id=$1 and operation='partner_lookup'",[partner])).rows[0].attempts,61);
  await root.query("insert into private.claim_request_limits(actor_id,operation,window_start,attempts) values($1,'claim_confirm',now(),10) on conflict(actor_id,operation) do update set window_start=now(),attempts=10",[owner]);
  assert.equal((await confirm(randomUUID(),generateDropoffToken().hash)).error,"RATE_LIMITED");
});
