import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { brandMetricsQuery, brandBatchesQuery, getBrandMetrics, getBrandBatch } from "../../apps/web/lib/brand/service.ts";
import { readBrandQuery } from "../../apps/web/lib/brand/http.ts";

test("brand periods use exclusive WIB midnight, bound work and reject invented scope",()=>{
  const parsed=brandMetricsQuery.parse({from:"2026-12-01",to:"2026-12-13"});
  assert.equal(parsed.from,"2026-12-01T00:00:00+07:00");assert.equal(new Date(parsed.to).toISOString(),"2026-12-12T17:00:00.000Z");
  assert.equal(brandMetricsQuery.safeParse({from:"2024-01-01",to:"2025-01-01"}).success,true);
  for(const patch of [{to:"2026-12-01"},{to:"2028-01-01"},{brand_id:randomUUID()},{consumer_id:randomUUID()},{from:"2026-02-30"},{status:"SCANNED"}])
    assert.equal(brandMetricsQuery.safeParse({from:"2026-12-01",to:"2026-12-13",...patch}).success,false);
  assert.equal(brandBatchesQuery.safeParse({from:"2026-12-01",to:"2026-12-13",limit:101}).success,false);
});
test("duplicate query values and malformed cursors never silently choose another scope",()=>{
  for(const suffix of ["&from=2026-12-02","&brand_id="+randomUUID(),"&cursor=not-json"]){
    const request=new Request("https://cireva.test/api/v1/brand/batches?from=2026-12-01&to=2026-12-13"+suffix);
    assert.throws(()=>readBrandQuery(request,brandBatchesQuery),error=>error.code==="VALIDATION_ERROR");
  }
});
test("authorization/quota failures and unexpected DTOs cannot fabricate metrics or leak database details",async()=>{
  const input=brandMetricsQuery.parse({from:"2026-12-01",to:"2026-12-13"});
  for(const code of ["RATE_LIMITED","FORBIDDEN","VALIDATION_ERROR"])
    await assert.rejects(getBrandMetrics({rpc:async()=>({data:{error:code},error:null})},input),error=>error.code===code);
  await assert.rejects(getBrandBatch({rpc:async()=>({error:{message:"SQL private_path secret"},data:null})},randomUUID()),error=>error.code==="SERVICE_UNAVAILABLE"&&!error.message.includes("secret"));
  await assert.rejects(getBrandMetrics({rpc:async()=>({error:null,data:{data:{collected_units:999}}})},input),error=>error.code==="SERVICE_UNAVAILABLE");
});
