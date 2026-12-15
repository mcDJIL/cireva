import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { availableWorkspaces, workspaceNavigation, isRouteActive, PUBLIC_NAV } from "../../apps/web/lib/ui/navigation.ts";
import { CLAIM_LABELS, BATCH_LABELS } from "../../apps/web/lib/ui/status.ts";
import { DEMO_RATE, estimateImpact } from "../../apps/web/lib/public/estimate.ts";
import { summarizeClaims } from "../../apps/web/lib/admin/service.ts";

test("navigation exposes only provisioned workspaces and implemented routes, with segment-aware matching",()=>{
  assert.deepEqual(availableWorkspaces(["CONSUMER"]),["consumer"]);
  assert.deepEqual(availableWorkspaces(["BRAND","ADMIN"]),["brand","admin"]);
  assert.deepEqual(availableWorkspaces(["ADMIN"]),["admin"]);
  assert.deepEqual(availableWorkspaces(["PARTNER"]),["partner"]);
  assert.equal(workspaceNavigation("admin").length,8);
  assert.deepEqual(workspaceNavigation("admin").map((item)=>item.href),["/admin","/admin/reviews","/admin/applications","/admin/claims","/admin/users","/admin/organizations","/admin/audit","/admin/profile"]);
  assert.deepEqual(workspaceNavigation("partner").map((item)=>item.href),["/partner","/partner/verify","/partner/batches","/partner/processing","/partner/history","/partner/insentif","/partner/profile"]);
  assert.deepEqual(workspaceNavigation("brand").map((item)=>item.href),["/brand","/brand/circulation","/brand/ledger"]);
  assert.deepEqual(workspaceNavigation("consumer").map((item)=>item.href),["/app","/app/scan","/app/rewards","/app/history","/app/profile"]);
  assert.equal(isRouteActive("/brand/circulation/abc","/brand/circulation"),true);
  assert.equal(isRouteActive("/brandish","/brand"),false);
  assert.equal(isRouteActive("/app/scan","/app",true),false);
  assert.equal(isRouteActive("/login","/"),false);
});
test("public navigation covers every implemented public route",()=>{
  assert.deepEqual(PUBLIC_NAV.map((item)=>item.href),["/","/fitur","/cara-kerja","/bisnis","/kalkulator","/kemitraan"]);
});
test("impact estimator applies material, condition and floor-per-bottle point rules",()=>{
  assert.deepEqual(estimateImpact({bottles:15,material:"pet",condition:"clean"}),{unitGrams:42,totalGrams:630,points:600,rupiah:15000});
  assert.equal(estimateImpact({bottles:1,material:"glass",condition:"clean"}).unitGrams,110);
  assert.equal(estimateImpact({bottles:1,material:"glass",condition:"clean"}).points,Math.floor(110/DEMO_RATE.gramsPerBottle)*DEMO_RATE.pointsPerBottle);
  assert.equal(estimateImpact({bottles:100,material:"pet",condition:"damaged"}).points,3400);
  assert.equal(DEMO_RATE.pointsPerBottle*DEMO_RATE.rupiahPerPoint,1000);
});
test("admin claim summary counts review, ready and collected states from real rows",()=>{
  const row=(patch)=>({claim_id:"00000000-0000-4000-8000-000000000000",status:"SCANNED",created_at:"2026-12-14T00:00:00+00:00",updated_at:"2026-12-14T00:00:00+00:00",expires_at:null,has_product:false,sku:null,product_name:null,brand_name:null,point_name:null,vision_count:0,latest_decision:null,verified:false,verification_result:"",in_batch:false,...patch});
  assert.deepEqual(summarizeClaims([row({status:"REVIEW_REQUIRED"}),row({status:"READY_FOR_DROPOFF"}),row({status:"COLLECTED"}),row({status:"RECOVERED"}),row({status:"SCANNED"})]),{total:5,awaitingReview:1,ready:1,collected:2});
});
test("status copy keeps pending points, physical acceptance and partial batch outcomes distinct",()=>{
 assert.match(CLAIM_LABELS.READY_FOR_DROPOFF.label,/poin tertunda/);
 assert.match(CLAIM_LABELS.COLLECTED.label,/poin final/);
 assert.match(CLAIM_LABELS.PROCESSING_COMPLETED.label,/sebagian \/ ada selisih/);
 assert.equal(CLAIM_LABELS.PROCESSING_COMPLETED.tone,"neutral");
 assert.equal(BATCH_LABELS.PARTIALLY_RECOVERED.label,"Pulih sebagian");
});
test("shared text/control color pairs meet essential contrast targets",()=>{
 const css=readFileSync(new URL("../../apps/web/app/globals.css",import.meta.url),"utf8");
 const color=name=>css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`))[1];
 const light=hex=>{const c=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722;};
 const ratio=(a,b)=>(Math.max(light(a),light(b))+.05)/(Math.min(light(a),light(b))+.05);
 for(const [fg,bg] of [["brand","surface"],["muted","bg"],["on-dark","nav-active"],["muted-on-dark","brand-deep"],["warning","warning-bg"],["danger","danger-bg"]])assert.ok(ratio(color(fg),color(bg))>=4.5,`${fg}/${bg}`);
 assert.ok(ratio(color("field-border"),color("surface"))>=3);
});
