/* Evia Learn: short video lessons, opened from the Watch card on the Learn tab (tabs.js).
   A full-screen feed, one lesson to a screen: swipe up and down (arrow keys and buttons on a computer), tap to pause,
   like, save, captions and sound, with Browse, Saved and History beside it. Watching is only watching: it never logs
   learning hours, coins, evidence or a KSB.
   Who sees what is decided by Evia Portal (services/supabase/learn-videos.sql): lessons shared with everyone need no
   sign-in; a college's own need its learner's. Videos play from links that run out after two hours.
   What the learner watched, liked and saved is kept here, in "evia7-watch": a list with one record per lesson, so it goes
   to their other devices with the rest of Evia's data (nisia.js). Connected, it's also sent to Evia Portal.
   "evia7-offline-watch-…" keys belong to this device and aren't backed up (NOT_BACKED_UP in nisia.js).
   window.eviaWatch: open(id), card(), mount(), refresh() */
(function(){
  const URL_="https://ffgfigkeeeauzkifopei.supabase.co",KEY_="sb_publishable_w_R4Kqq3UqNKQuv6erQzAQ_bXBkw8Bc";
  const MINE="evia7-watch",FEED="evia7-offline-watch-feed",SENT="evia7-offline-watch-sent",PREFS="evia7-offline-watch-prefs";
  const LINK_SECS=7200,FRESH=10*60000,NEAR=2;
  const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const read=(k,f)=>{try{const v=JSON.parse(localStorage.getItem(k)||"null");return v==null?f:v}catch(_){return f}};
  const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(_){}};
  const reduced=()=>window.eviaAccessibility?window.eviaAccessibility.reducedMotion():matchMedia("(prefers-reduced-motion: reduce)").matches;
  const saver=()=>!!(navigator.connection&&navigator.connection.saveData);
  const count=k=>{try{if(window.eviaUsage)window.eviaUsage.hit(k)}catch(_){}};
  const mmss=n=>{n=Math.max(0,Math.round(n||0));return Math.floor(n/60)+":"+String(n%60).padStart(2,"0")};
  const live=()=>{try{const e=window.eviaNisia&&window.eviaNisia.joined();return !!(e&&e.live)}catch(_){return false}};
  const myCourse=()=>typeof course==="string"?course:"";
  const I=d=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+d+'</svg>';
  const ICON={
    play:I('<path class="f" d="M8 5.5v13l10.5-6.5z"/>'),back:I('<path d="M15 5l-7 7 7 7"/>'),up:I('<path d="M6 14.5l6-6 6 6"/>'),down:I('<path d="M6 9.5l6 6 6-6"/>'),
    like:I('<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>'),
    save:I('<path d="M6.5 4h11v16l-5.5-4-5.5 4z"/>'),cc:I('<rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="M10.5 10.5a2 2 0 1 0 0 3M17 10.5a2 2 0 1 0 0 3"/>'),
    on:I('<path d="M4 9.5v5h3.500L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>'),
    off:I('<path d="M4 9.5v5h3.500L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
    again:I('<path d="M5 12a7 7 0 1 0 2.2-5.1"/><path d="M7.5 3v4h4"/>')
  };
  const SUBJECT={course:"Your trade",maths:"Maths",english:"English",edi:"EDI and safeguarding"};

  /* ---------- What this learner has watched, liked and saved ---------- */
  const mine=()=>{const l=read(MINE,[]);return Array.isArray(l)?l.filter(x=>x&&x.id):[]};
  const rec=id=>mine().find(x=>x.id===id)||{id,starts:0,secs:0,far:0,done:null,liked:false,saved:false,first:null,at:null};
  function change(id,fn){
    const l=mine(),i=l.findIndex(x=>x.id===id),r=i<0?rec(id):l[i];fn(r);r.at=new Date().toISOString();r.first=r.first||r.at;
    if(i<0)l.push(r);write(MINE,l);later();return r;
  }
  /* Connected learners' watching goes to Evia Portal shortly after it changes, and again next time if there was no signal. The
     totals are sent, not additions, so nothing is counted twice. */
  let sendT=null,sending=false;
  const later=()=>{clearTimeout(sendT);sendT=setTimeout(send,8000)};
  async function send(){
    if(sending||!live()||!navigator.onLine)return;
    const sent=read(SENT,{})||{},due=mine().filter(r=>r.at&&sent[r.id]!==r.at).slice(0,200);if(!due.length)return;
    sending=true;
    try{await window.eviaNisia.call("evia_watch_sync",{p_items:due});const now=read(SENT,{})||{};due.forEach(r=>{now[r.id]=r.at});write(SENT,now)}
    catch(_){/* next time */}finally{sending=false}
  }

  /* ---------- The lessons ---------- */
  let feed=read(FEED,[]),fetched=0,loading=null;if(!Array.isArray(feed))feed=[];
  const post=async(path,body,token)=>{
    const c=new AbortController(),t=setTimeout(()=>c.abort(),20000);
    try{const r=await fetch(URL_+path,{method:"POST",signal:c.signal,headers:Object.assign({"Content-Type":"application/json",apikey:KEY_},token?{Authorization:"Bearer "+token}:{}),body:JSON.stringify(body)});
      if(!r.ok)throw new Error("HTTP "+r.status);return await r.json()}finally{clearTimeout(t)}
  };
  const token=()=>{if(!live())return "";try{const a=JSON.parse(localStorage.getItem("evia7-nisia-auth")||"null");return a&&a.access_token&&a.expires_at*1000>Date.now()+30000?a.access_token:""}catch(_){return ""}};
  function refresh(force){
    if(loading)return loading;
    if(!navigator.onLine||(!force&&Date.now()-fetched<FRESH))return Promise.resolve(feed);
    return loading=(async()=>{
      let list=null;
      /* Connected: asked as the learner, which also renews an old sign-in. If that fails, the shared lessons still come. */
      if(live())try{list=await window.eviaNisia.call("evia_watch_feed",{})}catch(_){}
      if(!Array.isArray(list))list=await post("/rest/v1/rpc/evia_watch_feed",{});
      if(Array.isArray(list)){feed=list.filter(l=>l&&l.id&&l.video);fetched=Date.now();write(FEED,feed)}
      return feed;
    })().finally(()=>{loading=null});
  }
  /* Links for files, a few lessons at a time, kept until shortly before they run out. */
  const links={};
  const good=p=>links[p]&&links[p].until>Date.now()?links[p].url:"";
  async function sign(paths){
    const want=[...new Set(paths.filter(p=>p&&!good(p)))];if(!want.length)return;
    const ask=t=>post("/storage/v1/object/sign/lessons",{expiresIn:LINK_SECS,paths:want},t);
    let out;const t=token();try{out=await ask(t)}catch(e){if(!t)throw e;out=await ask("")}
    (Array.isArray(out)?out:[]).forEach(o=>{const u=o&&(o.signedURL||o.signedUrl);if(u&&o.path)links[o.path]={url:/^https?:/.test(u)?u:URL_+"/storage/v1"+u,until:Date.now()+(LINK_SECS-600)*1000}});
  }
  const forMe=l=>l.subject!=="course"||!(l.courses||[]).length||l.courses.includes(myCourse());
  /* For you: this course and the shared subjects, not yet finished first, newest first. */
  const forYou=()=>{const m=Object.fromEntries(mine().map(r=>[r.id,r]));return feed.filter(forMe).map((l,i)=>[m[l.id]&&m[l.id].done?1:0,i,l]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(x=>x[2])};
  const byIds=list=>list.map(r=>feed.find(l=>l.id===r.id)).filter(Boolean);
  const recent=f=>mine().filter(f).sort((a,b)=>String(b.at).localeCompare(String(a.at)));

  /* ---------- The card on the Learn tab ----------
     Only there once there are lessons to watch. */
  function cardHtml(){
    const l=forYou();if(!l.length)return "";
    const done=new Set(mine().filter(r=>r.starts).map(r=>r.id)),n=l.filter(x=>!done.has(x.id)).length;
    return '<button type="button" class="tg-next wf-card" id="wf-open"><span class="tg-next-copy"><small>Watch</small><strong>Short video lessons</strong><span>'+
      (n?n+" new to watch":l.length+(l.length===1?" lesson":" lessons")+", watch again any time")+'</span></span><span class="tg-play" aria-hidden="true">'+ICON.play+'</span></button>';
  }
  const card=()=>'<div id="wf-card">'+cardHtml()+'</div>';
  function paintCard(){const c=document.getElementById("wf-card");if(!c)return;c.innerHTML=cardHtml();const b=document.getElementById("wf-open");if(b)b.onclick=()=>window.eviaWatch.open()}
  function mount(){paintCard();refresh().then(paintCard).catch(()=>{});send()}

  /* ---------- The feed ---------- */
  let root=null,list=[],at=-1,view="feed",opener=null,io=null,vids=[],muted=true,captions=true,wantPlay=true,filt={q:"",subject:"",standard:""};
  const $=q=>root&&root.querySelector(q);
  const slides=()=>root?[...root.querySelectorAll(".wf-slide")]:[];
  const lessonStandards=l=>[...new Set((l.ksbs||[]).map(k=>k.name+" · "+k.standard+" v"+k.version))];

  function open(id){
    if(root)return;
    opener=document.activeElement;const p=read(PREFS,{})||{};captions=p.captions!==false;muted=true;wantPlay=!reduced()&&!saver();
    root=document.createElement("div");
    /* "tm" is Evia's full-screen page: nisia.js and profile.js already leave the screen alone while one is open. */
    root.className="tm wf";root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");root.setAttribute("aria-label","Watch: short video lessons");
    root.innerHTML='<header class="wf-top"><button type="button" class="wf-x" aria-label="Close">'+ICON.back+'</button><nav class="wf-tabs" aria-label="Watch">'+
      [["feed","For you"],["browse","Browse"],["saved","Saved"],["history","History"]].map(([k,t])=>'<button type="button" data-view="'+k+'">'+t+'</button>').join("")+'</nav></header>'+
      '<div class="wf-body"></div><p class="wf-live" role="status"></p>';
    document.body.appendChild(root);
    /* Three players, used in turn. Phones only allow sound on a player the learner has tapped for, so the same ones are kept. */
    vids=[0,1,2].map(()=>{const v=document.createElement("video");v.className="wf-video";v.playsInline=true;v.setAttribute("playsinline","");v.muted=true;v.preload="metadata";v.disableRemotePlayback=true;v.tabIndex=-1;wire(v);return v});
    $(".wf-x").onclick=close;root.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>show(b.dataset.view));
    document.addEventListener("keydown",keys);document.addEventListener("visibilitychange",hidden);window.addEventListener("online",online);
    show("feed",id);$(".wf-x").focus({preventScroll:true});
    refresh().then(()=>{if(root&&view==="feed"&&!list.length)show("feed",id)}).catch(()=>{if(root&&!feed.length)show("feed")});
  }
  function close(){
    if(!root)return;stop();document.removeEventListener("keydown",keys);document.removeEventListener("visibilitychange",hidden);window.removeEventListener("online",online);
    vids.forEach(v=>{v.removeAttribute("src");v.load()});vids=[];root.remove();root=null;list=[];at=-1;send();paintCard();
    const o=opener&&opener.isConnected?opener:document.getElementById("wf-open");if(o)try{o.focus({preventScroll:true})}catch(_){}
  }
  const online=()=>{refresh(true).then(()=>{if(root&&(!list.length||slides()[at]&&slides()[at].classList.contains("bad")))show(view,list[at]&&list[at].id)}).catch(()=>{})};
  function hidden(){if(document.hidden)stop();else if(root&&wantPlay&&at>=0&&$(".wf-feed"))start()}

  /* Each view. "from": a list opened from Browse, Saved or History plays as its own feed. */
  function show(v,id,from){
    stop();view=v;if(io){io.disconnect();io=null}at=-1;
    root.querySelectorAll("[data-view]").forEach(b=>{if(b.dataset.view===v)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")});
    root.classList.toggle("light",!(v==="feed"||from));
    if(v==="feed"||from)return feedView(from||forYou(),id);
    list=[];if(v==="browse")return browse();
    const l=byIds(recent(v==="saved"?r=>r.saved:r=>r.starts>0));
    grid(l,v==="saved"?"Tap Save on a lesson to keep it here.":"Lessons you watch show up here.",v==="saved"?"Saved lessons":"Watched lessons");
  }
  function empty(title,text,again){
    $(".wf-body").innerHTML='<div class="wf-empty"><strong>'+esc(title)+'</strong><p>'+esc(text)+'</p>'+(again?'<button type="button" class="wf-btn">Try again</button>':"")+'</div>';
    const b=$(".wf-empty .wf-btn");if(b)b.onclick=()=>{b.disabled=true;refresh(true).then(()=>root&&show(view)).catch(()=>{b.disabled=false})};
  }
  function feedView(l,id){
    list=l;
    if(!l.length)return navigator.onLine?(loading?empty("Loading lessons…",""):empty("No lessons yet","New video lessons will show here.",true)):empty("You’re offline","Video lessons need signal. The rest of Learn works without it.",true);
    $(".wf-body").innerHTML='<div class="wf-feed" tabindex="-1">'+l.map(slide).join("")+'</div><div class="wf-steps"><button type="button" data-step="-1" aria-label="Previous lesson">'+ICON.up+'</button><button type="button" data-step="1" aria-label="Next lesson">'+ICON.down+'</button></div>';
    root.querySelectorAll("[data-step]").forEach(b=>b.onclick=()=>go(at+Number(b.dataset.step)));
    slides().forEach((s,i)=>bind(s,l[i]));
    const f=$(".wf-feed"),first=Math.max(0,l.findIndex(x=>x.id===id));
    if(first)f.scrollTop=first*f.clientHeight;
    io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting&&e.intersectionRatio>=.6)settle(slides().indexOf(e.target))}),{root:f,threshold:[.6]});
    slides().forEach(s=>io.observe(s));settle(first);
  }
  function slide(l,i){
    const r=rec(l.id),st=lessonStandards(l),more=l.description||l.transcript||(l.ksbs||[]).length;
    return '<section class="wf-slide" data-i="'+i+'" aria-label="'+esc(l.title)+'"><div class="wf-stage"><img class="wf-poster" alt="" hidden><span class="wf-hold"></span>'+
      '<button type="button" class="wf-tap" aria-label="Play">'+'<span class="wf-big" aria-hidden="true">'+ICON.play+'</span></button>'+
      '<p class="wf-cap" aria-hidden="true" hidden></p><p class="wf-bad" hidden></p>'+
      '<div class="wf-side"><button type="button" data-a="like" aria-pressed="'+!!r.liked+'">'+ICON.like+'<span>Like</span></button><button type="button" data-a="save" aria-pressed="'+!!r.saved+'">'+ICON.save+'<span>Save</span></button>'+
        (l.captions?'<button type="button" data-a="cc" aria-pressed="'+captions+'">'+ICON.cc+'<span>Captions</span></button>':"")+'<button type="button" data-a="sound">'+ICON.off+'<span>Sound</span></button></div>'+
      '<div class="wf-info"><span class="wf-tags"><b>'+esc(l.subject==="course"?l.topic||SUBJECT.course:SUBJECT[l.subject]||"Lesson")+'</b>'+(l.college?'<b>'+esc(l.college)+'</b>':"")+'</span><h2>'+esc(l.title)+'</h2>'+
        (st.length?'<p class="wf-std">'+esc(st[0])+(st.length>1?" and "+(st.length-1)+" more":"")+'</p>':"")+
        (more?'<button type="button" class="wf-more" aria-expanded="false">About this lesson</button><div class="wf-about" hidden>'+(l.description?'<p>'+esc(l.description)+'</p>':"")+
          ((l.ksbs||[]).length?'<p><b>Helps with</b></p><ul>'+l.ksbs.map(k=>'<li><b>'+esc(k.code)+'</b> '+esc(k.title)+'</li>').join("")+'</ul>':"")+(l.transcript?'<p><b>Transcript</b></p><p class="wf-script">'+esc(l.transcript)+'</p>':"")+'</div>':"")+
        '<div class="wf-time"><input type="range" min="0" max="1000" value="0" step="1" aria-label="Position in the video"><span>'+mmss(0)+' / '+mmss(l.secs)+'</span></div></div></div></section>';
  }
  function bind(s,l){
    const q=x=>s.querySelector(x);
    q(".wf-tap").onclick=()=>{const v=player(s);if(!v||s.classList.contains("bad"))return retry(s);if(v.paused){wantPlay=true;if(v.ended)v.currentTime=0;start()}else{wantPlay=false;v.pause()}};
    s.querySelectorAll("[data-a]").forEach(b=>b.onclick=()=>act(b.dataset.a,l,b));
    const m=q(".wf-more");if(m)m.onclick=()=>{const a=q(".wf-about"),on=a.hidden;a.hidden=!on;m.setAttribute("aria-expanded",String(on));m.textContent=on?"Hide":"About this lesson";s.classList.toggle("reading",on)};
    const r=q("input");r.oninput=()=>{const v=player(s);if(v&&v.duration){v._last=null;v.currentTime=r.value/1000*v.duration;clock(s,v)}};
  }
  function act(a,l,b){
    if(a==="like"||a==="save"){const k=a==="like"?"liked":"saved",r=change(l.id,x=>{x[k]=!x[k]});b.setAttribute("aria-pressed",String(r[k]));if(r[k])count("watch."+a);say(a==="save"?(r.saved?"Saved":"Removed from Saved"):(r.liked?"Liked":"Like removed"));return}
    if(a==="cc"){captions=!captions;write(PREFS,{captions});root.querySelectorAll('[data-a="cc"]').forEach(x=>x.setAttribute("aria-pressed",String(captions)));const s=slides()[at];if(s)caption(s,player(s));return}
    if(a==="sound")sound(!muted?false:true);
  }
  const say=t=>{const e=$(".wf-live");if(!e)return;e.textContent=t;e.classList.add("on");clearTimeout(say.t);say.t=setTimeout(()=>e.classList.remove("on"),1500)};
  function sound(on){
    muted=!on;const now=slides()[at]&&player(slides()[at]);
    vids.forEach(v=>{v.muted=muted;/* In the same tap, so the phone lets every player make sound later. */if(on&&v!==now&&v.getAttribute("src")){const p=v.play();v.pause();if(p)p.catch(()=>{})}});
    if(on&&now&&now.paused){wantPlay=true;start()}paintSound();
  }
  function paintSound(){if(root)root.querySelectorAll('[data-a="sound"]').forEach(b=>{b.innerHTML=(muted?ICON.off:ICON.on)+'<span>'+(muted?"Sound off":"Sound on")+'</span>';b.setAttribute("aria-label",muted?"Turn sound on":"Turn sound off")})}

  /* ---------- Players ---------- */
  const player=s=>s?s.querySelector("video"):null;
  function go(i){const f=$(".wf-feed");if(!f||i<0||i>=list.length)return;f.scrollTo({top:i*f.clientHeight,behavior:reduced()?"auto":"smooth"})}
  /* A lesson has come to rest on the screen: it gets a player, and so does the one after it, ready to go. */
  async function settle(i){
    if(i<0||i===at||!root)return;stop();at=i;
    slides().forEach((s,k)=>{s.inert=k!==i});
    const st=root.querySelectorAll("[data-step]");if(st.length){st[0].disabled=i===0;st[1].disabled=i===list.length-1}
    paintSound();
    const near=list.slice(Math.max(0,i-1),i+NEAR+1),paths=[].concat(...near.map(l=>[l.video,l.thumb,l.captions]));
    try{await sign(paths)}catch(_){}
    if(!root||at!==i)return;
    slides().forEach((s,k)=>{const u=Math.abs(k-i)<=NEAR&&good(list[k].thumb),p=s.querySelector(".wf-poster");if(u&&!p.getAttribute("src")){p.src=u;p.hidden=false}});
    /* Next one too, unless the phone is saving data. */
    const want=[i].concat(saver()?[]:[i+1,i-1]).filter(k=>k>=0&&k<list.length),keep=new Set(want.map(k=>player(slides()[k])).filter(Boolean)),free=vids.filter(v=>!keep.has(v));
    want.forEach(k=>{const s=slides()[k];if(!player(s)&&free.length)give(s,list[k],free.shift())});
    if(good(list[i].video)){slides()[i].classList.remove("bad");if(wantPlay)start()}else bad(slides()[i]);
    words(list[i]).then(()=>{if(root&&at===i)caption(slides()[i],player(slides()[i]))});
  }
  function give(s,l,v){
    v.pause();v._l=l;v._last=null;v._counted=false;v._more=0;v.classList.remove("ready");s.querySelector(".wf-hold").replaceWith(v);
    const u=good(l.video);if(u){v.src=u;v.muted=muted;v.load()}else v.removeAttribute("src");
    /* Every slide that lost its player keeps a place for the next one. */
    slides().forEach(x=>{if(!player(x)&&!x.querySelector(".wf-hold")){const h=document.createElement("span");h.className="wf-hold";x.querySelector(".wf-poster").after(h)}});
  }
  function start(){
    const s=slides()[at],v=player(s);if(!v||!v.getAttribute("src")||document.hidden)return;
    v.muted=muted;const p=v.play();
    /* Phones can refuse sound without a tap: play silently rather than not at all. */
    if(p)p.catch(e=>{if(!root||player(slides()[at])!==v||e.name!=="NotAllowedError")return;if(!v.muted){muted=true;v.muted=true;paintSound();v.play().catch(()=>paused(s,true))}else paused(s,true)});
  }
  function stop(){vids.forEach(v=>{if(!v.paused)v.pause();flush(v)})}
  const paused=(s,on)=>{if(!s)return;s.classList.toggle("paused",on);const v=player(s);s.querySelector(".wf-tap").setAttribute("aria-label",on?(v&&v.ended?"Watch again":"Play"):"Pause");s.querySelector(".wf-big").innerHTML=v&&v.ended?ICON.again:ICON.play};
  function bad(s){if(!s)return;s.classList.add("bad");const b=s.querySelector(".wf-bad");b.hidden=false;b.textContent=navigator.onLine?"This video won’t load. Tap to try again.":"You’re offline. This video will load when you have signal."}
  function retry(s){
    const i=Number(s.dataset.i),l=list[i];delete links[l.video];s.classList.remove("bad");s.querySelector(".wf-bad").hidden=true;wantPlay=true;
    sign([l.video,l.captions]).catch(()=>{}).then(()=>{if(!root||at!==i)return;let v=player(s);if(!good(l.video))return bad(s);if(v){v.src=good(l.video);v.load()}else{v=vids.find(x=>!x.isConnected)||vids[0];give(s,l,v)}start()});
  }
  /* What was really watched: time that played on screen (skipping ahead doesn't count), and how far through. */
  function flush(v){
    if(!v._l||!v._more)return;const secs=v._more,far=v.duration?Math.min(100,Math.round(v._far/v.duration*100)):0;v._more=0;
    change(v._l.id,r=>{const was=r.done;r.secs=Math.round((r.secs+secs)*10)/10;r.far=Math.max(r.far,far);if(r.far>=90&&!was){r.done=new Date().toISOString();count("watch.finished")}});
  }
  function wire(v){
    const s=()=>v.closest(".wf-slide");
    v.addEventListener("loadeddata",()=>v.classList.add("ready"));
    v.addEventListener("play",()=>{const x=s();if(!x||x!==slides()[at])return v.pause();paused(x,false);if(!v._counted){v._counted=true;v._far=0;change(v._l.id,r=>{r.starts++});count("watch.started")}});
    v.addEventListener("pause",()=>{paused(s(),true);flush(v)});
    v.addEventListener("ended",()=>{v._far=v.duration;v._more=v._more||.01;flush(v);paused(s(),true)});
    v.addEventListener("seeking",()=>{v._last=null});
    v.addEventListener("timeupdate",()=>{const t=v.currentTime;if(v._last!=null&&t>v._last&&t-v._last<1.5){v._more+=t-v._last;v._far=Math.max(v._far||0,t)}v._last=t;if(v._more>10)flush(v);const x=s();if(x){clock(x,v);caption(x,v)}});
    v.addEventListener("loadedmetadata",()=>{const x=s();if(x)clock(x,v)});
    v.addEventListener("error",()=>{const x=s();if(x&&v.getAttribute("src")){if(x===slides()[at])bad(x);else x.classList.add("bad")}});
  }
  function clock(s,v){const d=v.duration||0,r=s.querySelector("input"),p=d?v.currentTime/d:0;if(!r.matches(":active"))r.value=Math.round(p*1000);r.style.setProperty("--p",(p*100)+"%");r.setAttribute("aria-valuetext",mmss(v.currentTime)+" of "+mmss(d));r.nextElementSibling.textContent=mmss(v.currentTime)+" / "+mmss(d)}

  /* ---------- Captions (WebVTT), drawn by Evia so they're clear of the title and follow the learner's text size ---------- */
  const cues={};
  const secsOf=t=>t.trim().split(":").reduce((n,x)=>n*60+parseFloat(x),0);
  function parse(vtt){
    return String(vtt).replace(/\r/g,"").split(/\n{2,}/).map(b=>{const l=b.split("\n"),k=l.findIndex(x=>x.includes("-->"));if(k<0)return null;const [a,z]=l[k].split("-->");
      return {a:secsOf(a),z:secsOf(z.trim().split(/\s+/)[0]),t:l.slice(k+1).join("\n").replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").trim()}}).filter(c=>c&&c.t&&c.z>c.a);
  }
  async function words(l){if(!l.captions||cues[l.id])return;const u=good(l.captions);if(!u)return;try{const r=await fetch(u);if(r.ok)cues[l.id]=parse(await r.text())}catch(_){}}
  function caption(s,v){const e=s.querySelector(".wf-cap"),c=captions&&v&&v._l&&(cues[v._l.id]||[]).find(x=>v.currentTime>=x.a&&v.currentTime<x.z);e.hidden=!c;if(c&&e.textContent!==c.t)e.textContent=c.t}

  /* ---------- Browse, Saved and History ---------- */
  function tiles(l){
    return '<div class="wf-grid">'+l.map((x,i)=>{const r=rec(x.id);return '<button type="button" class="wf-tile" data-t="'+i+'"><span class="wf-thumb"><img alt="" data-p="'+esc(x.thumb||"")+'" hidden>'+ICON.play+'<em>'+mmss(x.secs)+'</em>'+
      (r.far?'<i style="width:'+(r.done?100:r.far)+'%"></i>':"")+'</span><strong>'+esc(x.title)+'</strong><small>'+esc(x.subject==="course"?x.topic||SUBJECT.course:SUBJECT[x.subject])+(r.done?" · Watched":"")+'</small></button>'}).join("")+'</div>';
  }
  function wireTiles(l){
    root.querySelectorAll("[data-t]").forEach(b=>b.onclick=()=>show(view,l[Number(b.dataset.t)].id,l));
    const pics=l.slice(0,60).map(x=>x.thumb).filter(Boolean);
    if(pics.length)sign(pics).then(()=>{if(root)root.querySelectorAll("img[data-p]").forEach(i=>{const u=good(i.dataset.p);if(u){i.src=u;i.hidden=false}})}).catch(()=>{});
  }
  function grid(l,none,title){
    if(!l.length)return empty(title,none);
    $(".wf-body").innerHTML='<div class="wf-list"><h2>'+esc(title)+'</h2>'+tiles(l)+'</div>';wireTiles(l);
  }
  function browse(){
    const subj=["course","maths","english","edi"].filter(s=>feed.some(l=>l.subject===s)),stds=[...new Set([].concat(...feed.map(lessonStandards)))].sort();
    $(".wf-body").innerHTML='<div class="wf-list"><label class="wf-find"><span>Find a lesson</span><input type="search" placeholder="Try mortar or safety" value="'+esc(filt.q)+'"></label>'+
      '<div class="wf-chips" role="group" aria-label="Subject">'+[["","All"]].concat(subj.map(s=>[s,s==="course"?"Trade":SUBJECT[s]])).map(([k,t])=>'<button type="button" data-s="'+k+'" aria-pressed="'+(filt.subject===k)+'">'+esc(t)+'</button>').join("")+'</div>'+
      (stds.length?'<label class="wf-find"><span>Apprenticeship standard</span><select><option value="">Any standard</option>'+stds.map(s=>'<option'+(filt.standard===s?" selected":"")+'>'+esc(s)+'</option>').join("")+'</select></label>':"")+'<div class="wf-found" aria-live="polite"></div></div>';
    const paint=()=>{
      const q=filt.q.trim().toLowerCase(),l=feed.filter(x=>(!filt.subject||x.subject===filt.subject)&&(!filt.standard||lessonStandards(x).includes(filt.standard))&&
        (!q||[x.title,x.description,x.topic,SUBJECT[x.subject]].concat((x.ksbs||[]).map(k=>k.code+" "+k.title)).join(" ").toLowerCase().includes(q)));
      /* In topics, this learner's course first. */
      const groups=[];l.slice().sort((a,b)=>forMe(b)-forMe(a)).forEach(x=>{const n=x.subject==="course"?x.topic||SUBJECT.course:SUBJECT[x.subject];let g=groups.find(y=>y[0]===n);if(!g)groups.push(g=[n,[]]);g[1].push(x)});
      const flat=[].concat(...groups.map(g=>g[1]));let k=0;
      $(".wf-found").innerHTML=l.length?groups.map(g=>'<h2>'+esc(g[0])+'</h2>'+tiles(g[1]).replace(/data-t="\d+"/g,()=>'data-t="'+(k++)+'"')).join(""):'<div class="wf-empty"><strong>Nothing found</strong><p>Try another word or subject.</p></div>';wireTiles(flat);
    };
    $(".wf-find input").oninput=e=>{filt.q=e.target.value;paint()};
    root.querySelectorAll("[data-s]").forEach(b=>b.onclick=()=>{filt.subject=b.dataset.s;root.querySelectorAll("[data-s]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));paint()});
    const sel=$(".wf-find select");if(sel)sel.onchange=()=>{filt.standard=sel.selectedIndex?sel.value:"";paint()};
    paint();
  }

  /* ---------- Keyboard ---------- */
  function keys(e){
    if(!root)return;
    if(e.key==="Escape"){e.preventDefault();return close()}
    if(e.key==="Tab"){
      const f=[...root.querySelectorAll("button,input,select")].filter(x=>!x.disabled&&!x.closest("[inert]")&&x.offsetParent);if(!f.length)return;
      const a=document.activeElement,i=f.indexOf(a);if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&(i<0||i===f.length-1)){e.preventDefault();f[0].focus()}return;
    }
    if(!$(".wf-feed")||e.ctrlKey||e.metaKey||e.altKey)return;
    const s=slides()[at],v=player(s),range=e.target.matches&&e.target.matches("input");
    if(e.key==="ArrowDown"||e.key==="PageDown"){e.preventDefault();go(at+1)}
    else if(e.key==="ArrowUp"||e.key==="PageUp"){e.preventDefault();go(at-1)}
    else if((e.key==="ArrowRight"||e.key==="ArrowLeft")&&v&&v.duration){e.preventDefault();v.currentTime=Math.max(0,Math.min(v.duration-.1,v.currentTime+(e.key==="ArrowRight"?5:-5)))}
    else if(e.key===" "&&(range||!e.target.closest||!e.target.closest("button"))){e.preventDefault();s.querySelector(".wf-tap").click()}
    else if(e.key.toLowerCase()==="m")sound(muted);
    else if(e.key.toLowerCase()==="c"){const b=s.querySelector('[data-a="cc"]');if(b)b.click()}
  }

  window.eviaWatch={open,card,mount,refresh};
  window.addEventListener("online",()=>setTimeout(send,6000));setTimeout(send,12000);
})();
