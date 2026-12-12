import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { generateDropoffToken } from "../../apps/web/lib/claims/qr.ts";
import { acceptClaimSchema, rejectClaimSchema, idempotencyKeySchema, acceptClaim, rejectClaim } from "../../apps/web/lib/claims/verification.ts";

const secret=generateDropoffToken(),id=randomUUID(),key=randomUUID();
const input={ token:secret.token, measured_weight_g:42,material_confirmed:"MIXED",physical_checked:true };
test("verification accepts only positive integer grams, explicit physical checklist and server-authorized fields",()=>{
  assert.equal(acceptClaimSchema.safeParse(input).success,true);
  for(const patch of [{measured_weight_g:0},{measured_weight_g:-1},{measured_weight_g:1.5},{measured_weight_g:2147483648},{physical_checked:false},{material_confirmed:"WOOD"},{points_awarded:999},{user_id:randomUUID()}]) assert.equal(acceptClaimSchema.safeParse({...input,...patch}).success,false);
  assert.equal(rejectClaimSchema.safeParse({token:secret.token,reason:"  Empty-container checklist failed  "}).data.reason,"Empty-container checklist failed");
  assert.equal(rejectClaimSchema.safeParse({token:secret.token,reason:" "}).success,false);
  assert.equal(rejectClaimSchema.safeParse({...input,reason:"no"}).success,false);
  for(const value of [null,"short","a".repeat(129),"invalid key with spaces"]) assert.equal(idempotencyKeySchema.safeParse(value).success,false);
  assert.equal(idempotencyKeySchema.safeParse(key).success,true);
});
test("accept/reject send only hashed tokens to one RPC and return sanitized authoritative receipts",async()=>{
  const accepted={claim_id:id,status:"COLLECTED",verification_id:randomUUID(),measured_weight_g:42,points_awarded:40,consumer_cost_rp:400,partner_fee_rp:300,processor_reserved_rp:200,platform_fee_rp:100,program_commitment_rp:1000,is_demo:true};
  const rejected={claim_id:id,status:"REJECTED",verification_id:randomUUID(),is_demo:true};
  let calls=0;
  const db={rpc:async(name,args)=>{
    calls++; assert.equal(args.p_token_hash,secret.hash);assert.equal(args.p_idempotency_key,key);
    assert.equal(JSON.stringify(args).includes(secret.token),false);assert.equal(args.points_awarded,undefined);
    return {data:{data:name==="accept_claim"?accepted:rejected},error:null};
  }};
  assert.deepEqual(await acceptClaim(db,id,key,input),accepted);
  assert.deepEqual(await rejectClaim(db,id,key,{token:secret.token,reason:"physical mismatch"}),rejected);
  assert.equal(calls,2);
});
test("budget/idempotency denials and uncertain DB failures cannot produce a fabricated success",async()=>{
  for(const code of ["BUDGET_INSUFFICIENT","IDEMPOTENCY_CONFLICT","TOKEN_USED","MATERIAL_MISMATCH"]){
    await assert.rejects(acceptClaim({rpc:async()=>({data:{error:code},error:null})},id,key,input),error=>error.code===code);
  }
  await assert.rejects(acceptClaim({rpc:async()=>({data:null,error:{message:"internal database failure with sensitive details"}})},id,key,input),error=>error.code==="SERVICE_UNAVAILABLE"&&!error.message.includes("details"));
});
