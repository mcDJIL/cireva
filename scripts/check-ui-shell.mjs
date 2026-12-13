// Focused T03 checks against a running LOCAL dev server. No business/auth fixture data.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const base="http://127.0.0.1:3000";
const artifacts=path.join(root,".cache/t03");mkdirSync(artifacts,{recursive:true});
const fixture=path.join(root,"apps/web/app/t03-shell-check");
if(existsSync(fixture))throw new Error("Refusing to overwrite an existing shell check route");
const browserCache=process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA,"ms-playwright") : "";
const chromium=process.env.CIREVA_CHROMIUM || (existsSync(browserCache) ? readdirSync(browserCache).filter(x=>/^chromium-\d+$/.test(x)).sort().reverse().map(x=>path.join(browserCache,x,"chrome-win64/chrome.exe")).find(existsSync) : undefined);
if(!chromium)throw new Error("Set CIREVA_CHROMIUM to a local Chromium executable");
if(typeof WebSocket!=="function")throw new Error("This optional browser check requires Node 22+");
const profile=mkdtempSync(path.join(artifacts,"chrome-"));
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let browser, socket;
mkdirSync(fixture);
writeFileSync(path.join(fixture,"page.tsx"),`
import { DashboardShell } from "@/components/shell/dashboard-shell";
import { Card } from "@/components/ui/card";
import { TextField, SelectField } from "@/components/ui/form-field";
import { MetricCard, DataTable } from "@/components/ui/states";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/status-chip";
export default function ShellCheck(){return <DashboardShell workspace="brand" viewer={{displayName:"Pratinjau komponen dengan nama sangat panjang",roles:["BRAND"]}}>
<div className="ui-stack"><h1>Pemeriksaan komponen · tanpa data bisnis</h1>
<Card><TextField id="check-input" name="check-input" label="Label panjang untuk pemeriksaan responsif" hint="Petunjuk komponen" error="Contoh keadaan validasi komponen" />
<SelectField id="check-select" label="Pilih keadaan"><option>Belum dipilih</option></SelectField></Card>
<div className="ui-actions"><Button loading loadingLabel="Memproses">Kirim</Button><Button disabled>Nonaktif</Button><StatusChip status="READY_FOR_DROPOFF"/><StatusChip kind="batch" status="PARTIALLY_RECOVERED"/></div>
<MetricCard label="Keadaan kosong" scope="Pratinjau, tanpa angka" state="empty" message="Belum ada catatan untuk ditampilkan."/>
<MetricCard label="Keadaan pemuatan" scope="Pratinjau komponen" state="loading"/>
<MetricCard label="Keadaan galat" scope="Pratinjau komponen" state="error" message="Data tidak dapat dimuat."/>
<DataTable caption="Tabel kosong untuk pemeriksaan"><thead><tr><th>Kolom dengan judul panjang</th><th>Keterangan</th></tr></thead><tbody><tr><td colSpan={2}>Belum ada catatan.</td></tr></tbody></DataTable>
</div></DashboardShell>}
`,{flag:"wx"});
try {
 assert.equal((await fetch(base)).status,200);
 assert.equal((await fetch(base+"/t03-shell-check")).status,200);
 browser=spawn(chromium,["--headless","--disable-gpu","--no-first-run","--disable-background-networking","--remote-debugging-address=127.0.0.1","--remote-debugging-port=0",`--user-data-dir=${profile}`,"about:blank"],{windowsHide:true,stdio:"ignore"});
 const portFile=path.join(profile,"DevToolsActivePort");
 for(let i=0;i<100&&!existsSync(portFile);i++)await sleep(100);
 assert.ok(existsSync(portFile),"Chromium did not start");
 const port=readFileSync(portFile,"utf8").split("\n")[0];
 const target=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:"PUT"})).json();
 socket=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener("open",resolve,{once:true});socket.addEventListener("error",reject,{once:true});});
 let sequence=0;const calls=new Map();
 socket.addEventListener("message",event=>{const value=JSON.parse(event.data);if(value.id&&calls.has(value.id)){const {resolve,reject}=calls.get(value.id);calls.delete(value.id);value.error?reject(new Error(value.error.message)):resolve(value.result);}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;calls.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const result=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});assert.ok(!result.exceptionDetails,"Browser evaluation failed");return result.result.value;};
 const until=async expression=>{for(let i=0;i<100;i++){if(await evaluate(expression))return;await sleep(100);}throw new Error(`Browser condition timed out: ${expression}`);};
 await send("Page.enable");await send("Runtime.enable");
 await send("Page.bringToFront");
 const viewport=width=>send("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:false});
 const navigate=async route=>{await send("Page.navigate",{url:base+route});await until("document.readyState==='complete' && !!document.querySelector('#main-content')");await evaluate("document.fonts.ready.then(()=>true)");await sleep(300);};
 const screenshot=async name=>{const result=await send("Page.captureScreenshot",{format:"png"});writeFileSync(path.join(artifacts,name+".png"),Buffer.from(result.data,"base64"));};
 const keyboard=async(key,code,modifiers=0)=>{const windowsVirtualKeyCode=key==="Tab"?9:key==="Escape"?27:0;await send("Input.dispatchKeyEvent",{type:"keyDown",key,code,modifiers,windowsVirtualKeyCode});await send("Input.dispatchKeyEvent",{type:"keyUp",key,code,modifiers,windowsVirtualKeyCode});};
 for(const width of [360,440,768,1280]) {
  await viewport(width);
  for(const route of ["/","/login","/register","/cara-kerja","/fitur","/bisnis","/kalkulator","/t03-shell-check"]) {
   await navigate(route);
   const state=await evaluate(`({overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth,main:document.querySelectorAll('main').length,h1:document.querySelectorAll('h1').length,broken:[...document.images].filter(i=>i.getClientRects().length&&(!i.complete||i.naturalWidth===0)).length})`);
   assert.deepEqual(state,{overflow:false,main:1,h1:1,broken:0},`${route} at ${width}`);
   if(route==="/t03-shell-check") {
    const sidebar=await evaluate("document.querySelector('.dashboard-sidebar').getBoundingClientRect().width");assert.equal(sidebar,width>=1024?288:0);
    assert.equal(await evaluate("document.querySelector('#check-input').getAttribute('aria-describedby')"),"check-input-hint check-input-error");
    assert.equal(await evaluate("document.querySelector('#check-input').getAttribute('aria-invalid')"),"true");
   }
   if((width===360||width===1280)&&route!=="/login")await screenshot(`${route==='/'?'public':'dashboard'}-${width}`);
  }
  console.log(`[check:ui] no overflow/landmark/asset failures at ${width}px`);
 }
 await viewport(360);await navigate("/t03-shell-check");
 await evaluate("document.querySelector('.mobile-nav-trigger').click()");await until("!!document.querySelector('dialog[open]')");
 const initialFocus=await evaluate("document.activeElement.outerHTML");
 for(let i=0;i<8;i++){await keyboard("Tab","Tab");assert.equal(await evaluate("document.querySelector('dialog[open]').contains(document.activeElement)"),true);if(i===0)assert.notEqual(await evaluate("document.activeElement.outerHTML"),initialFocus);}
 await keyboard("Tab","Tab",1);assert.equal(await evaluate("document.querySelector('dialog[open]').contains(document.activeElement)"),true);
 const images=await evaluate("[...document.querySelectorAll('dialog[open] img')].map(i=>({width:i.width,height:i.height,loaded:i.complete&&i.naturalWidth>0}))");
 assert.deepEqual(images,[{width:15,height:15,loaded:true},{width:18,height:18,loaded:true}]);
 await screenshot("drawer-360");await keyboard("Escape","Escape");await until("!document.querySelector('dialog[open]')");
 assert.equal(await evaluate("document.activeElement.classList.contains('mobile-nav-trigger')"),true);
 await evaluate("document.querySelector('.mobile-nav-trigger').click()");await until("!!document.querySelector('dialog[open]')");await viewport(1280);await until("!document.querySelector('dialog[open]') && document.body.style.overflow!== 'hidden'");
 await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
 assert.equal(await evaluate("getComputedStyle(document.querySelector('.ui-spinner')).animationName"),"none");
  for(const route of ["/app","/app/scan","/app/history","/brand","/partner","/processor","/admin"]) {const r=await fetch(base+route,{redirect:"manual"});assert.equal(r.status,307);assert.ok(r.headers.get("location").startsWith("/login"));}
 const api=await fetch(base+"/api/v1/brand/metrics?from=2026-12-01&to=2026-12-13");assert.equal(api.status,401);assert.match(api.headers.get("cache-control"),/no-store/);
 console.log("[check:ui] drawer keyboard/focus/Escape/resize, reduced motion, icon geometry and anonymous guards pass");
} finally {
 socket?.close();
 if(browser){browser.kill();await new Promise(resolve=>{if(browser.exitCode!==null)return resolve();browser.once("exit",resolve);setTimeout(resolve,5000);});}
 unlinkSync(path.join(fixture,"page.tsx"));rmdirSync(fixture);
 // Delete only this process's verified profile below the workspace artifact directory.
 if(path.dirname(profile)===artifacts&&path.basename(profile).startsWith("chrome-")) {try{rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});}catch{console.log("[check:ui] local browser profile retained under .cache/t03");}}
}
