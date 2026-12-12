import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { rateInput, fundingInput, ledgerQuery, auditQuery, appendRate, fundCampaign, getReport } from "../../apps/web/lib/brand/finance.ts";
import { brandMetricsQuery } from "../../apps/web/lib/brand/service.ts";
import { csvCell, reportCsv } from "../../apps/web/lib/brand/csv.ts";

test("finance DTOs reject caller authority, unsafe money and unsupported filters",()=>{
 const body={product_id:randomUUID(),expected_version:0,points_award:40,consumer_cost_rp:400,partner_fee_rp:300,processor_fee_rp:200,platform_fee_rp:100,effective_at:"2026-12-15T00:00:00Z"};
 assert.equal(rateInput.safeParse(body).success,true);
 for(const patch of [{expected_version:-1},{points_award:1.5},{consumer_cost_rp:2147483648},{version:9},{actor_id:randomUUID()},{effective_at:"yesterday"}])assert.equal(rateInput.safeParse({...body,...patch}).success,false);
 for(const value of [0,-1,1.1,2147483648])assert.equal(fundingInput.safeParse({amount_rp:value}).success,false);
 assert.equal(fundingInput.safeParse({amount_rp:100,real_payment:true}).success,false);
 for(const schema of [ledgerQuery,auditQuery])assert.equal(schema.safeParse({from:"2026-12-13",to:"2026-12-01"}).success,false);
 assert.equal(ledgerQuery.safeParse({from:"2026-12-01",to:"2026-12-13",event_type:"CONSUMER_COST_EARNED"}).success,true);
});
test("CSV quotes cells, escapes formula prefixes/control characters and keeps recovery off claim rows",()=>{
 for(const value of ["=SUM(A1:A2)","+cmd","-cmd","@cmd"," \t=1","\n=1","\ttext","\rtext","\uFEFF=1"])assert.ok(csvCell(value).startsWith('"\''),value);
 assert.equal(csvCell('A,"B"\nC'),'"A,""B""\nC"');assert.equal(csvCell(42),'"42"');assert.equal(csvCell(null),'""');
 const csv=reportCsv({claims:[{claim_id:randomUUID(),sku:"=danger",collection_point:'A,"B"',accepted_at:"2026-12-13T00:00:00Z",material_category:"PP",measured_weight_g:42,claim_status:"COLLECTED",points_award:40,consumer_cost_rp:400,partner_fee_rp:300,processor_reserved_rp:200,processor_earned_rp:0,platform_fee_rp:100,is_demo:true}],batches:[{batch_id:randomUUID(),cohort_complete:true,matching_cohort_units:1,received_weight_g:42,recovered_weight_g:30,residual_weight_g:12,is_demo:true}]});
 assert.ok(csv.includes('"\'=danger"'));const lines=csv.split("\r\n");assert.equal(lines.length,4);assert.ok(lines[1].endsWith(',"","","","","",""'));assert.ok(lines[2].startsWith('"BATCH"'));
});
test("report limits, scoped authorization and uncertain command failures never return partial success",async()=>{
 const id=randomUUID(),key=randomUUID(),input=brandMetricsQuery.parse({from:"2026-12-01",to:"2026-12-13"});
 for(const code of ["REPORT_TOO_LARGE","RATE_LIMITED","FORBIDDEN"])await assert.rejects(getReport({rpc:async()=>({data:{error:code},error:null})},input),error=>error.code===code);
 await assert.rejects(fundCampaign({rpc:async()=>({data:null,error:{message:"private SQL secret"}})},id,key,{amount_rp:100}),error=>error.code==="SERVICE_UNAVAILABLE"&&!error.message.includes("secret"));
 await assert.rejects(appendRate({rpc:async()=>({data:{error:"VERSION_CONFLICT"},error:null})},id,key,rateInput.parse({product_id:id,expected_version:1,points_award:40,consumer_cost_rp:400,partner_fee_rp:300,processor_fee_rp:200,platform_fee_rp:100,effective_at:"2026-12-15T00:00:00Z"})),error=>error.code==="VERSION_CONFLICT");
});
