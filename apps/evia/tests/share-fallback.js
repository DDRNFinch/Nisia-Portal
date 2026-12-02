/* A phone that says it can share files but then refuses (NotAllowedError, as some learners' phones do):
   Share the PDF must save the PDF instead, say so, and put the reason in the problem log. Run: node tests/share-fallback.js */
const http=require("http"),fs=require("fs"),path=require("path");const {chromium,devices}=require("playwright");
const root=path.join(__dirname,"..");
const TYPES={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".png":"image/png"};
(async()=>{
  const server=http.createServer((req,res)=>{const file=path.join(root,decodeURIComponent(req.url.split("?")[0]).replace(/\/$/,"/index.html"));
    if(!fs.existsSync(file)){res.writeHead(404);return res.end()}res.writeHead(200,{"Content-Type":TYPES[path.extname(file)]||"application/octet-stream"});fs.createReadStream(file).pipe(res)}).listen(0);
  const url="http://localhost:"+server.address().port+"/";const browser=await chromium.launch();let fails=0;
  const ok=(n,c,d)=>{if(!c)fails++;console.log((c?"✓ ":"✗ ")+n+(c||!d?"":" — "+d))};
  const ctx=await browser.newContext({...devices["Pixel 7"],acceptDownloads:true});const page=await ctx.newPage();
  await page.addInitScript(()=>{navigator.canShare=()=>true;navigator.share=async()=>{const e=new Error("Permission denied");e.name="NotAllowedError";throw e}});
  await page.goto(url+"manifest.json");
  await page.evaluate(()=>{localStorage.clear();sessionStorage.setItem("evia7-install-later","1");["evia7-theme-picked","evia7-shape-picked"].forEach(k=>localStorage.setItem(k,"1"));
    localStorage.setItem("evia7-onboarding",'{"stage":"done"}');localStorage.setItem("evia7-tips-seen",'["*"]');localStorage.setItem("evia7-home-tip",JSON.stringify({day:new Date().toDateString(),id:"x"}));
    localStorage.setItem("evia7-profile",JSON.stringify({name:"Sam Taylor",start:"2024-11-01",end:"2026-12-01",email:"sam@example.com",signature:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="}))});
  await page.goto(url);await page.waitForTimeout(4000);
  await page.evaluate(async()=>{const c=document.createElement("canvas");c.width=40;c.height=30;const blob=await new Promise(r=>c.toBlob(r,"image/jpeg"));
    const id=await window.eviaStoreEvidencePhoto(blob);const u=data().u;
    evidence.push({id:"t1",c:course,u:u[2][0],p:[],photoIds:[id],w:"Cut out the damaged brick and replaced it.",k:u[2][1].map(code),savedAt:new Date().toISOString()});persist();
    document.getElementById("modal-root").innerHTML="";window.eviaOpenSendToPortfolio(u[2][0])});
  await page.waitForSelector("#eport-pdf-only",{timeout:15000});
  ok("The phone says it can share, so the button is Share the PDF, with Or save it to this phone under it",await page.evaluate(()=>/Share the PDF/.test(document.getElementById("eport-pdf-only").textContent)&&!!document.getElementById("eport-pdf-save")));
  const dl=page.waitForEvent("download",{timeout:5000}).catch(()=>null);
  await page.click("#eport-pdf-only");const d=await dl;await page.waitForTimeout(400);
  ok("When the phone refuses to share, the PDF is saved instead",d&&/\.pdf$/.test(d.suggestedFilename()),d&&d.suggestedFilename());
  ok("The learner is told it's in their Downloads",await page.evaluate(()=>/saved to your Downloads/.test(document.body.innerText)));
  ok("The reason is in the problem log",await page.evaluate(()=>window.eviaErrors.list().some(e=>/Share failed: NotAllowedError .* · .* on Android/.test(e.message||e.m||JSON.stringify(e)))));
  const dl2=page.waitForEvent("download",{timeout:5000}).catch(()=>null);
  await page.click("#eport-pdf-save");const d2=await dl2;
  ok("Or save it to this phone saves the PDF",d2&&/\.pdf$/.test(d2.suggestedFilename()));
  await browser.close();server.close();process.exit(fails?1:0);
})();
