/* Evia Learn's video feed (learn-feed.js), against a stand-in for Evia Portal: no internet needed.
   Run: node tests/learn-feed.js   (SHOT=/some/folder/name also saves pictures) */
const http=require("http"),fs=require("fs"),path=require("path");
let playwright;try{playwright=require("playwright")}catch(_){playwright=require(require("child_process").execSync("npm root -g").toString().trim()+"/playwright")}
const {chromium,devices}=playwright,root=path.join(__dirname,".."),shot=process.env.SHOT;
const TYPES={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2",".jpg":"image/jpeg"};
const id=n=>"30000000-0000-0000-0000-00000000000"+n;
const K=(code,title,standard="ST0095",name="Bricklayer",version="1.2")=>({code,title,standard,name,version});
const L=(n,clip,o)=>Object.assign({id:id(n),title:"Lesson "+n,description:"",subject:"course",courses:["bricklayer"],topic:"Mixing mortar",secs:6,at:"2026-12-0"+n,college:null,transcript:null,video:id(n)+"/video.mp4",thumb:id(n)+"/thumb.jpg",captions:null,ksbs:[],clip},o);
const SHARED=[L(1,"a",{title:"Mortar ratios in 30 seconds",description:"What 1:4 really means, and how to get it right every time.",captions:id(1)+"/captions.vtt",transcript:"One part cement to four parts sand.",ksbs:[K("K20","Mortar ratios and mixing"),K("S14","Mix mortar to a specification")]}),
  L(2,"b",{title:"Gauge every part the same"}),L(3,"c",{title:"What good mortar looks like <b>"}),L(4,"b",{title:"Area of a wall",subject:"maths",courses:[],topic:null}),L(5,"a",{title:"Hanging a door",courses:["site"],topic:"Doors",ksbs:[K("K9","Hanging doors","ST0264","Carpentry and joinery","1.4")]})];
const OWN=L(6,"c",{title:"Our workshop induction",college:"Test College"});
let fails=0;const ok=(n,c,d)=>{if(!c)fails++;console.log((c?"✓ ":"✗ ")+n+(c||d===undefined?"":" — "+JSON.stringify(d)))};
const wait=ms=>new Promise(r=>setTimeout(r,ms));

(async()=>{
  const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]).replace(/\/$/,"/index.html"));if(!f.startsWith(root)||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{"Content-Type":TYPES[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r)}).listen(0);
  const url="http://localhost:"+server.address().port+"/",browser=await chromium.launch({args:["--autoplay-policy=document-user-activation-required"]});
  const errors=[];
  async function open(o={}){
    const ctx=await browser.newContext(Object.assign({serviceWorkers:"block"},o.device||devices["Pixel 7"],o.ctx||{})),page=await ctx.newPage(),st={feed:o.feed||SHARED,sent:[],asked:[],signed:[],down:false,badVideo:false};
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("https://ffgfigkeeeauzkifopei.supabase.co/**",async route=>{
      const r=route.request(),u=new URL(r.url()),cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*"};
      if(r.method()==="OPTIONS")return route.fulfill({status:204,headers:cors});
      if(st.down)return route.abort();
      const json=b=>route.fulfill({status:200,headers:cors,contentType:"application/json",body:JSON.stringify(b)});
      if(u.pathname.endsWith("/rpc/evia_watch_feed")){st.asked.push(r.headers().authorization||"");return json(st.feed.map(({clip,...x})=>x))}
      if(u.pathname.endsWith("/object/sign/lessons")){const p=r.postDataJSON().paths;st.signed.push(...p);return json(p.map(x=>({path:x,signedURL:"/object/sign/lessons/"+x+"?token=t",error:null})))}
      const m=u.pathname.match(/sign\/lessons\/([^/]+)\/(.+)$/);
      if(m){const l=st.feed.find(x=>x.id===m[1]);if(m[2]==="captions.vtt")return route.fulfill({status:200,headers:cors,contentType:"text/vtt",body:"WEBVTT\n\n00:00.000 --> 00:05.900\nOne part cement\nto four parts sand &amp; no more\n"});
        if(st.badVideo&&/video/.test(m[2]))return route.fulfill({status:400,headers:cors,body:"{}"});
        const jpg=/jpg$/.test(m[2]),b=fs.readFileSync(path.join(__dirname,"clips",l.clip+(jpg?".jpg":".webm"))),rg=/bytes=(\d+)-(\d*)/.exec(r.headers().range||"");
        if(jpg||!rg)return route.fulfill({status:200,headers:cors,contentType:jpg?"image/jpeg":"video/webm",body:b});
        const a=+rg[1],z=rg[2]?+rg[2]:b.length-1;return route.fulfill({status:206,headers:Object.assign({"Content-Range":"bytes "+a+"-"+z+"/"+b.length,"Accept-Ranges":"bytes"},cors),contentType:"video/webm",body:b.subarray(a,z+1)})}
      return json({});
    });
    await page.goto(url+"manifest.json");
    await page.evaluate(()=>{localStorage.clear();sessionStorage.setItem("evia7-install-later","1");["evia7-theme-picked","evia7-shape-picked"].forEach(k=>localStorage.setItem(k,"1"));localStorage.setItem("evia7-onboarding",'{"stage":"done"}');localStorage.setItem("evia7-tips-seen",'["*"]');localStorage.setItem("evia7-home-tip",JSON.stringify({day:new Date().toDateString(),id:"x"}));localStorage.setItem("evia7-course","bricklayer");
      localStorage.setItem("evia7-profile",JSON.stringify({name:"Sam Taylor",start:"2024-11-01",end:"2027-12-01",email:"s@example.com",signature:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="}))});
    await page.goto(url);await page.waitForTimeout(3500);
    await page.evaluate(()=>{document.getElementById("app").classList.remove("welcome-app-hidden");const w=document.getElementById("welcome-screen");if(w)w.remove()});
    if(o.before)await page.evaluate(o.before);
    await page.evaluate(()=>nav("teach"));await page.waitForTimeout(700);return {ctx,page,st};
  }
  const pic=async(p,n)=>{if(shot)await p.screenshot({path:shot+"-"+n+".png"})};
  const state=p=>p.evaluate(()=>{const s=[...document.querySelectorAll(".wf-slide")].filter(x=>!x.inert),v=document.querySelectorAll(".wf video"),a=s[0]&&s[0].querySelector("video");return {n:s.length,title:s[0]&&s[0].querySelector("h2").textContent,playing:!!a&&!a.paused,muted:a&&a.muted,t:a&&a.currentTime,others:[...v].filter(x=>x!==a&&!x.paused).length,players:v.length,cap:s[0]&&!s[0].querySelector(".wf-cap").hidden&&s[0].querySelector(".wf-cap").textContent}});
  const mine=p=>p.evaluate(()=>JSON.parse(localStorage.getItem("evia7-watch")||"[]"));

  /* ---- Not connected to a college ---- */
  let {ctx,page,st}=await open();
  let r=await page.evaluate(()=>({card:document.getElementById("wf-open")&&document.getElementById("wf-open").textContent,order:[...document.querySelectorAll("#screen .tg-player,#wf-open,#screen .tg-grid,#screen .tt-games")].map(x=>x.id||x.classList[0]),nav:document.querySelectorAll(".bottom-nav [data-nav]").length}));
  ok("The Watch card is on Learn, under the player card, with everything else still there and no new tab",/4 new to watch/.test(r.card)&&r.order.join().startsWith("tg-player,wf-open,tg-grid")&&r.nav===4,r);
  ok("Not connected: lessons are asked for with no sign-in",st.asked.length>0&&st.asked.every(x=>!x),st.asked);await pic(page,"learn");
  await page.click("#wf-open");await page.waitForTimeout(1600);let s=await state(page);
  ok("Opens on the first lesson, playing silently, with captions",s.title==="Mortar ratios in 30 seconds"&&s.playing&&s.muted&&/four parts sand & no more/.test(s.cap),s);
  ok("The standard shows, and only this course's and shared-subject lessons are in For you",await page.evaluate(()=>/Bricklayer · ST0095 v1.2/.test(document.querySelector(".wf-std").textContent)&&document.querySelectorAll(".wf-slide").length===4));await pic(page,"feed");
  await page.click('.wf-slide:not([inert]) [data-a="sound"]');await page.waitForTimeout(300);s=await state(page);ok("Sound turns on with a tap, only for the lesson on screen",!s.muted&&s.playing&&!s.others,s);
  await page.click('.wf-slide:not([inert]) .wf-tap',{position:{x:120,y:300}});await page.waitForTimeout(250);s=await state(page);ok("A tap pauses",!s.playing);
  await page.click('.wf-slide:not([inert]) .wf-tap',{position:{x:120,y:300}});await page.waitForTimeout(250);s=await state(page);ok("Another plays",s.playing);
  await page.click('.wf-slide:not([inert]) [data-a="like"]');await page.click('.wf-slide:not([inert]) [data-a="save"]');
  await page.click(".wf-slide:not([inert]) .wf-more");await page.waitForTimeout(250);
  ok("About shows the description, KSBs and transcript",await page.evaluate(()=>{const t=document.querySelector(".wf-about");return !t.hidden&&/What 1:4/.test(t.textContent)&&/K20/.test(t.textContent)&&/One part cement/.test(t.textContent)}));await pic(page,"about");
  await page.click(".wf-slide:not([inert]) .wf-more");
  await page.evaluate(()=>{const f=document.querySelector(".wf-feed");f.scrollTo(0,f.clientHeight)});await page.waitForTimeout(1300);s=await state(page);
  ok("Swiping up plays the next lesson, sound still on, and stops the last",s.title==="Gauge every part the same"&&s.playing&&!s.muted&&!s.others&&s.players===3,s);
  for(let i=2;i<4;i++){await page.evaluate(i=>{const f=document.querySelector(".wf-feed");f.scrollTo(0,i*f.clientHeight)},i);await page.waitForTimeout(1100)}
  s=await state(page);ok("On to the last lesson: still three players, one playing",s.title==="Area of a wall"&&s.players<=3&&s.playing&&!s.others,s);
  await page.evaluate(()=>{const f=document.querySelector(".wf-feed");f.scrollTo(0,2*f.clientHeight)});await page.waitForTimeout(1100);s=await state(page);
  ok("And back again; a title with code in it is shown as text",s.title==="What good mortar looks like <b>"&&s.playing,s);
  await page.waitForTimeout(6200);let m=await mine(page);const three=m.find(x=>x.id===id(3));
  ok("Watching to the end is remembered as finished; a glance isn't",three&&three.done&&three.far===100&&!m.find(x=>x.id===id(4)).done,m);
  ok("Time watched is real time",three.secs>4.5&&three.secs<8.5,three);await pic(page,"end");
  await page.click('[data-view="saved"]');await page.waitForTimeout(500);ok("Saved has the saved lesson",await page.evaluate(()=>[...document.querySelectorAll(".wf-tile strong")].map(x=>x.textContent).join()==="Mortar ratios in 30 seconds"));
  ok("Nothing plays behind it",await page.evaluate(()=>!document.querySelector(".wf video")));
  await page.click(".wf-tile");await page.waitForTimeout(900);s=await state(page);ok("Opening it plays it, still liked and saved",s.playing&&await page.evaluate(()=>[...document.querySelectorAll('[data-a="like"],[data-a="save"]')].every(b=>b.getAttribute("aria-pressed")==="true")),s);
  await page.click('[data-view="history"]');await page.waitForTimeout(400);ok("History has every lesson watched, latest first",await page.evaluate(()=>{const t=[...document.querySelectorAll(".wf-tile strong")].map(x=>x.textContent);return t.length===4&&t[0]==="Mortar ratios in 30 seconds"}));
  await page.click('[data-view="browse"]');await page.waitForTimeout(600);await pic(page,"browse");
  ok("Browse has every lesson, by topic, this course first",await page.evaluate(()=>document.querySelectorAll(".wf-tile").length===5&&document.querySelector(".wf-found h2").textContent==="Mixing mortar"));
  await page.selectOption(".wf-find select",{label:"Carpentry and joinery · ST0264 v1.4"});ok("Choosing a standard shows its lessons",await page.evaluate(()=>[...document.querySelectorAll(".wf-tile strong")].map(x=>x.textContent).join()==="Hanging a door"));
  await page.selectOption(".wf-find select",{index:0});await page.fill(".wf-find input","k20");ok("Searching finds a KSB",await page.evaluate(()=>document.querySelectorAll(".wf-tile").length===1));
  await page.fill(".wf-find input","");await page.click('[data-s="maths"]');await page.click(".wf-tile");await page.waitForTimeout(700);s=await state(page);ok("A lesson opened from Browse plays",s.title==="Area of a wall"&&s.playing,s);
  await page.keyboard.press("Escape");await page.waitForTimeout(300);ok("Escape closes it, back to the card",await page.evaluate(()=>!document.querySelector(".wf")&&document.activeElement.id==="wf-open"));
  ok("No learning hours, coins, lessons or evidence come from watching",await page.evaluate(()=>!hours.length&&!evidence.length&&!eviaData.list("lessonResults").length&&(eviaRewards.balance()||0)===0));
  st.badVideo=true;await page.evaluate(()=>eviaWatch.open());await page.waitForTimeout(1500);ok("A video that won't load says so",await page.evaluate(()=>/won’t load/.test(document.querySelector(".wf-slide:not([inert]) .wf-bad").textContent)));
  st.badVideo=false;await page.click(".wf-slide:not([inert]) .wf-tap",{position:{x:80,y:200}});await page.waitForTimeout(1200);s=await state(page);ok("Tapping tries again and it plays",s.playing,s);await ctx.close();

  /* ---- No lessons, and no signal ---- */
  ({ctx,page,st}=await open({feed:[]}));ok("With no lessons there's no card",await page.evaluate(()=>!document.getElementById("wf-open")));
  await ctx.setOffline(true);await page.evaluate(()=>eviaWatch.open());await page.waitForTimeout(400);ok("Offline says so, and closes",await page.evaluate(()=>/offline/i.test(document.querySelector(".wf-empty").textContent)));
  await page.click(".wf-x");ok("The close button works offline",await page.evaluate(()=>!document.querySelector(".wf")));await ctx.close();

  /* ---- Reduced motion ---- */
  ({ctx,page,st}=await open({ctx:{reducedMotion:"reduce"}}));await page.click("#wf-open");await page.waitForTimeout(1200);s=await state(page);ok("With reduced motion, nothing plays until asked",!s.playing&&s.title,s);
  await page.click(".wf-slide:not([inert]) .wf-tap",{position:{x:120,y:300}});await page.waitForTimeout(400);s=await state(page);ok("Then it plays",s.playing);await ctx.close();

  /* ---- A computer ---- */
  ({ctx,page,st}=await open({device:{viewport:{width:1280,height:800}}}));await page.click("#wf-open");await page.waitForTimeout(1200);
  r=await page.evaluate(()=>{const b=document.querySelector(".wf-stage").getBoundingClientRect();return {w:b.width,h:b.height,mid:Math.abs(b.left+b.width/2-innerWidth/2)}});ok("On a computer the video is upright in the middle",r.w<500&&r.h===800&&r.mid<8,r);await pic(page,"computer");
  await page.keyboard.press("ArrowDown");await page.waitForTimeout(1500);s=await state(page);ok("The down arrow goes to the next lesson",s.title==="Gauge every part the same"&&s.playing,s);
  await page.click('[data-step="-1"]');await page.waitForTimeout(1500);s=await state(page);ok("So does the button, back",s.title==="Mortar ratios in 30 seconds",s);await ctx.close();

  /* ---- Connected to a college ---- */
  ({ctx,page,st}=await open({feed:SHARED,before:()=>{window.__sent=[];window.__fail=true;const real=window.eviaNisia;window.eviaNisia=Object.assign({},real,{joined:()=>({college:"Test College",live:true}),call:async(fn,a)=>{if(fn==="evia_watch_sync"){if(window.__fail)throw new Error("no signal");window.__sent.push(a.p_items);return a.p_items.length}if(fn==="evia_watch_feed")return window.__feed;return null}})}}));
  await page.evaluate(f=>{window.__feed=f;return eviaWatch.refresh(true)},[OWN,...SHARED].map(({clip,...x})=>x));st.feed=[OWN,...SHARED];await page.evaluate(()=>nav("teach"));await page.waitForTimeout(400);
  await page.click("#wf-open");await page.waitForTimeout(1300);ok("Connected: the college's own lesson is there, with its name",await page.evaluate(()=>/Our workshop induction/.test(document.querySelector(".wf-slide:not([inert]) h2").textContent)&&/Test College/.test(document.querySelector(".wf-tags").textContent)));
  await page.click('.wf-slide:not([inert]) [data-a="save"]');await page.click(".wf-x");await page.waitForTimeout(300);
  ok("With no signal, what was watched waits",await page.evaluate(()=>__sent.length===0));
  await page.evaluate(()=>{window.__fail=false;nav("teach")});await page.waitForTimeout(500);r=await page.evaluate(()=>window.__sent);ok("Then goes to Evia Portal, once",r.length===1&&r[0][0].id===id(6)&&r[0][0].saved===true&&r[0][0].starts===1,r);
  await page.evaluate(()=>nav("teach"));await page.waitForTimeout(400);ok("And isn't sent again",await page.evaluate(()=>__sent.length===1));await ctx.close();
  ok("No errors in the page",!errors.length,errors);
  await browser.close();server.close();console.log(fails?fails+" failed":"All passed");process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
