/* YUCKY DUCKS 2027 — MUD LAB interactions */
(function(){
"use strict";
var D=window.YD||{};
window.__perf={lcp:0,cls:0};try{new PerformanceObserver(function(l){var e=l.getEntries();window.__perf.lcp=e[e.length-1].startTime}).observe({type:'largest-contentful-paint',buffered:true});new PerformanceObserver(function(l){l.getEntries().forEach(function(e){if(!e.hadRecentInput)window.__perf.cls+=e.value})}).observe({type:'layout-shift',buffered:true})}catch(e){}
var reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.remove('no-js');
if(reduced)document.documentElement.classList.add('no-motion');
var $=function(s,c){return (c||document).querySelector(s)};
var $$=function(s,c){return Array.prototype.slice.call((c||document).querySelectorAll(s))};
var fmt=function(n,d){return Number(n).toLocaleString('en-US',{minimumFractionDigits:d||0,maximumFractionDigits:d||0})};

/* ---------- renderers ---------- */
function perkHTML(p){
 if(p.cta)return '<article class="perk rv perk-cta"><div class="tag" style="color:var(--yellow)">JOIN THE FLOCK</div><h3>'+p.title+'</h3><p>'+p.desc+'</p><a class="btn btn-magenta btn-sm" href="'+p.cta+'" target="_blank" rel="noopener">'+p.ctaLabel+'</a></article>';
 return '<article class="perk rv'+(p.big?' big':'')+'"><img src="'+p.img+'" alt="" loading="lazy" width="200" height="200"><div class="tag">'+(p.big?'HOLDER PERK · FLAGSHIP':'HOLDER PERK')+'</div><h3>'+p.title+'</h3><p>'+p.desc+'</p></article>';
}
function tileHTML(n,cls){
 return '<a class="'+(cls||'tile')+' rv" href="'+D.collection.opensea+'" target="_blank" rel="noopener" aria-label="Yucky Duck #'+n.id+' on OpenSea"><img src="'+n.img+'" alt="Yucky Duck NFT #'+n.id+'" loading="lazy" width="520" height="520"><span class="tid">#'+n.id+'</span><span class="os">OPENSEA ↗</span></a>';
}
function productHTML(p){
 return '<a class="product rv" href="'+p.url+'" target="_blank" rel="noopener"><div class="ph"><img src="'+p.img+'" alt="'+p.name+'" loading="lazy" width="600" height="600"></div><div class="info"><h3>'+p.name+'</h3><span class="price">$'+fmt(p.price,2)+'</span><span class="buy">Buy on yuckyducks.com ↗</span></div></a>';
}
function memberHTML(m){
 var x=m.x?'<a class="x-link" href="'+m.x+'" target="_blank" rel="noopener" aria-label="'+m.name+' on X"><img src="/yuckyducks/assets/icon-x.png" alt="X"></a>':'';
 return '<article class="member rv"><div class="ph"><img src="'+m.img+'" alt="'+m.name+', '+m.role+'" loading="lazy" width="600" height="600"></div><div class="info"><div><h3>'+m.name+'</h3><div class="role">'+m.role+'</div></div>'+x+'</div></article>';
}
function render(){
 var b=$('#bento'); if(b&&D.perks)b.innerHTML=D.perks.map(perkHTML).join('');
 var t=$('#teaser'); if(t&&D.nfts)t.innerHTML=D.nfts.slice(0,8).map(function(n){return tileHTML(n,'')}).join('');
 var g=$('#gallery'); if(g&&D.nfts)g.innerHTML=D.nfts.map(function(n){return tileHTML(n)}).join('');
 var sg=$('#shop-grid'); if(sg&&D.products)sg.innerHTML=D.products.map(productHTML).join('');
 var st=$('#shop-teaser'); if(st&&D.products)st.innerHTML=[D.products[0],D.products[7],D.products[3],D.products[5]].map(productHTML).join('');
 var tg=$('#team-grid'); if(tg&&D.team)tg.innerHTML=D.team.map(memberHTML).join('');
 var fr=$('#friends-row'); if(fr&&D.friends)fr.innerHTML=D.friends.map(function(f){return '<span class="friend-chip rv"><b>'+f.name+'</b></span>'}).join('');
 var fg=$('#friend-grid'); if(fg&&D.friends)fg.innerHTML=D.friends.map(function(f){return '<article class="friend-card rv"><h3>'+f.name+'</h3><p>'+f.desc+'</p></article>'}).join('');
 var lp=$('#loop'); if(lp&&D.loop)lp.innerHTML=D.loop.map(function(s){return '<div class="loop-step rv"><div class="n">'+s.n+'</div><div><h3>'+s.title+'</h3><p>'+s.desc+'</p></div></div>'}).join('');
 $$('[data-x-followers]').forEach(function(e){e.textContent=fmt(D.x.followers)});
 $$('[data-supply]').forEach(function(e){e.textContent=fmt(D.collection.supply)});
 $$('[data-listed]').forEach(function(e){e.textContent=fmt(D.collection.listed)});
 $$('[data-floor]').forEach(function(e){e.textContent=D.collection.floorEth+'Ξ'});
 $$('[data-pot-snap]').forEach(function(e){e.textContent=fmt(D.pot.eth,4)});
 $$('[data-contract]').forEach(function(e){e.textContent=D.collection.contract});
 $$('[data-pot-addr]').forEach(function(e){e.textContent=D.pot.address});
 var mq=$('#mq-track'); if(mq){mq.innerHTML+=mq.innerHTML;}
}

/* ---------- live pot ---------- */
function rpc(method,params,url,ms){
 var ctl=new AbortController(); var to=setTimeout(function(){ctl.abort()},ms||5000);
 return fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:method,params:params}),signal:ctl.signal}).then(function(r){clearTimeout(to);return r.json()}).then(function(j){if(j.error)throw new Error(j.error.message);return j.result});
}
function setPot(eth,block,live){
 $$('.pot-big').forEach(function(e){e.innerHTML=fmt(eth,4)+' <small>ETH</small>'});
 $$('[data-pot-snap]').forEach(function(e){e.textContent=fmt(eth,4)});
 $$('.pot-usd').forEach(function(e){e.textContent='≈ $'+fmt(eth*1478.5,0)+' · implied ETH $1,478.50 (OpenSea floor conversion, snapshot)'});
 $$('.pot-block').forEach(function(e){e.textContent=live?('LIVE · block '+fmt(block)):('SNAPSHOT · '+D.snapshot+' · block '+fmt(D.pot.block))});
 $$('.live-dot').forEach(function(e){e.classList.toggle('snap',!live)});
 $$('.pot-status').forEach(function(e){e.textContent=live?'LIVE FROM ETHEREUM':'SNAPSHOT'});
}
function fetchPot(){
 if(!D.rpc||!D.pot)return;
 var urls=D.rpc.slice();
 function tryNext(){
  if(!urls.length){setPot(D.pot.eth,D.pot.block,false);return}
  var u=urls.shift();
  Promise.all([rpc('eth_getBalance',[D.pot.address,'latest'],u),rpc('eth_blockNumber',[],u)]).then(function(r){
   var eth=parseInt(r[0],16)/1e18; var block=parseInt(r[1],16);
   if(isFinite(eth)&&eth>=0)setPot(eth,block,true); else tryNext();
  }).catch(tryNext);
 }
 tryNext();
}

/* ---------- mud canvas ---------- */
function mudCanvas(){
 var cv=$('#mud-canvas'); if(!cv)return;
 var ctx=cv.getContext('2d'); var W,H,cells=[],cols,rows,CS=52;
 var hues=['#19C2FF','#FF2E7E','#FFC93F','#B8E62E','#2038C8'];
 var sprites={};
 function makeSprite(color){
  var s=document.createElement('canvas');s.width=28;s.height=28;var c=s.getContext('2d');
  c.strokeStyle=color;c.lineWidth=2.4;c.lineCap='round';
  c.beginPath();c.moveTo(14,20);c.lineTo(7,7);c.moveTo(14,20);c.lineTo(14,5);c.moveTo(14,20);c.lineTo(21,7);c.stroke();
  return s;
 }
 hues.forEach(function(h){sprites[h]=makeSprite(h)});
 var pixel=document.createElement('canvas');pixel.width=10;pixel.height=10;
 var pc=pixel.getContext('2d');pc.fillStyle='#F4EDDC';pc.fillRect(0,0,10,10);
 function build(){
  W=cv.width=window.innerWidth;H=cv.height=window.innerHeight;
  cols=Math.ceil(W/CS);rows=Math.ceil(H/CS);cells=[];
  for(var y=0;y<rows;y++)for(var x=0;x<cols;x++){
   var r=Math.random();
   cells.push({x:x*CS+CS/2,y:y*CS+CS/2,type:r<0.13?'foot':'none',hue:hues[(Math.random()*hues.length)|0],a:0.06+Math.random()*0.09,tw:Math.random()*6.28,ts:0.3+Math.random()*0.8});
  }
 }
 var ripples=[]; var last=0; var running=!reduced;
 function draw(t){
  ctx.clearRect(0,0,W,H);
  var i,c,boost,d,age;
  for(i=0;i<cells.length;i++){
   c=cells[i]; if(c.type==='none')continue;
   boost=0;
   for(var j=0;j<ripples.length;j++){
    var rp=ripples[j];age=(t-rp.t)/1000;d=Math.hypot(c.x-rp.x,c.y-rp.y);
    var ring=age*420; var w=90;
    if(Math.abs(d-ring)<w){boost=Math.max(boost,(1-Math.abs(d-ring)/w)*(1-age/1.6))}
   }
   var a=c.a+(running?Math.sin(t/1000*c.ts+c.tw)*0.03:0)+boost*0.55;
   if(a<=0.01)continue;
   ctx.globalAlpha=Math.min(a,0.85);
   if(c.type==='foot')ctx.drawImage(sprites[c.hue],c.x-14,c.y-14);
  }
  ctx.globalAlpha=1;
  ripples=ripples.filter(function(rp){return (t-rp.t)<1700});
 }
 function loop(t){
  if(t-last>33){draw(t);last=t}
  if(running||ripples.length)requestAnimationFrame(loop);
 }
 build(); draw(0);
 if(running)requestAnimationFrame(loop);
 window.addEventListener('resize',function(){build();draw(performance.now())});
 window.addEventListener('pointerdown',function(e){
  if(reduced)return;
  ripples.push({x:e.clientX,y:e.clientY,t:performance.now()});
  if(ripples.length>6)ripples.shift();
  requestAnimationFrame(loop);
 },{passive:true});
}

/* ---------- scramble ---------- */
function scramble(el){
 var final=el.dataset.text||el.textContent; el.dataset.text=final;
 if(reduced){el.textContent=final;return}
 var chars='YUCKSD0123456789#*'; var frame=0; var total=final.length;
 var iv=setInterval(function(){
  frame++;
  var out='';
  for(var i=0;i<total;i++){
   if(final[i]===' '){out+=' ';continue}
   out+= i < frame/2 ? final[i] : chars[(Math.random()*chars.length)|0];
  }
  el.textContent=out;
  if(frame/2>=total){clearInterval(iv);el.textContent=final}
 },34);
}

/* ---------- motion ---------- */
function motion(){
 if(reduced||!window.gsap){$$('.rv').forEach(function(e){e.style.opacity=1;e.style.transform='none'});return}
 gsap.registerPlugin(ScrollTrigger);
 if(window.Lenis){
  var lenis=new Lenis({duration:1.1,smoothWheel:true});
  lenis.on('scroll',ScrollTrigger.update);
  gsap.ticker.add(function(t){lenis.raf(t*1000)});
  gsap.ticker.lagSmoothing(0);
 }
 $$('.rv').forEach(function(el,i){
  gsap.to(el,{opacity:1,y:0,duration:.8,ease:'power3.out',scrollTrigger:{trigger:el,start:'top 88%',once:true},delay:(i%6)*0.05});
 });
  $$('.hero-stickers img').forEach(function(el,i){
  gsap.to(el,{y:(i%2?-30:30),rotation:(i%2?-6:6),duration:3+i,ease:'sine.inOut',yoyo:true,repeat:-1});
  gsap.to(el,{yPercent:-18,ease:'none',scrollTrigger:{trigger:'.hero',start:'top top',end:'bottom top',scrub:true}});
 });
 var heroArt=$('.hero-bg-art');
 if(heroArt)gsap.to(heroArt,{yPercent:12,ease:'none',scrollTrigger:{trigger:'.hero',start:'top top',end:'bottom top',scrub:true}});
 $$('.eyebrow').forEach(function(el){
  ScrollTrigger.create({trigger:el,start:'top 90%',once:true,onEnter:function(){scramble(el)}});
 });
 $$('.btn').forEach(function(btn){
  btn.addEventListener('mousemove',function(e){
   var r=btn.getBoundingClientRect();
   gsap.to(btn,{x:(e.clientX-r.left-r.width/2)*.18,y:(e.clientY-r.top-r.height/2)*.3,duration:.3});
  });
  btn.addEventListener('mouseleave',function(){gsap.to(btn,{x:0,y:0,duration:.4,ease:'elastic.out(1,.5)'})});
 });
 life();
}

/* ---------- preloader ---------- */
function preloader(){
 var pl=$('#preloader'); if(!pl)return;
 var skip=reduced||sessionStorage.getItem('yd-pl');
 if(skip){pl.classList.add('done');pl.remove();return}
 var pct=$('.pl-pct',pl),bar=$('.pl-bar i',pl),duck=$('.pl-duck',pl),n=0;
 var iv=setInterval(function(){
  n=Math.min(100,n+Math.ceil(Math.random()*14));
  if(pct)pct.textContent=String(n).padStart(3,'0')+'%';
  if(bar)bar.style.transform='scaleX('+(n/100)+')';
  if(duck)duck.style.left='calc('+n+'% - 23px)';
  if(n>=100){clearInterval(iv);setTimeout(function(){pl.classList.add('done');sessionStorage.setItem('yd-pl','1');setTimeout(function(){pl.remove()},700)},260)}
 },90);
 setTimeout(function(){clearInterval(iv);pl.classList.add('done');sessionStorage.setItem('yd-pl','1');setTimeout(function(){pl.remove()},700)},2600);
}

/* ---------- nav ---------- */
function nav(){
 var n=$('.nav'); if(!n)return;
 var mm=$('.mobile-menu');
 var lastY=window.scrollY;
 var onScroll=function(){
  var y=window.scrollY;
  n.classList.toggle('scrolled',y>30);
  n.classList.toggle('nav-dock',y>70);
  var mmOpen=mm&&mm.classList.contains('open');
  if(y>lastY&&y>260&&!mmOpen)n.classList.add('nav-hide'); else n.classList.remove('nav-hide');
  lastY=y;
  var sp=$('.scroll-progress i');
  if(sp){var h=document.documentElement.scrollHeight-window.innerHeight;sp.style.transform='scaleX('+(h>0?Math.min(y/h,1):0)+')'}
 };
 window.addEventListener('scroll',onScroll,{passive:true}); onScroll();
 var path=location.pathname.split('/').pop()||'';
 if(path===''||path==='yuckyducks')path='index.html';
 $$('.nav-links a, .mobile-menu a').forEach(function(a){
  var href=(a.getAttribute('href')||'').split('/').pop().split('#')[0];
  if(href===path)a.classList.add('active');
 });
 var b=$('.burger');
 if(b&&mm){
  b.addEventListener('click',function(){
   var open=mm.classList.toggle('open');b.classList.toggle('open',open);
   b.setAttribute('aria-expanded',open);document.body.style.overflow=open?'hidden':'';
  });
  $$('a',mm).forEach(function(a){a.addEventListener('click',function(){mm.classList.remove('open');b.classList.remove('open');document.body.style.overflow=''})});
 }
}

/* ---------- litepaper toc ---------- */
function toc(){
 var links=$$('.lp-toc a'); if(!links.length)return;
 var map={}; links.forEach(function(a){map[a.getAttribute('href').slice(1)]=a});
 var obs=new IntersectionObserver(function(es){
  es.forEach(function(e){if(e.isIntersecting){links.forEach(function(a){a.classList.remove('on')});var a=map[e.target.id];if(a)a.classList.add('on')}});
 },{rootMargin:'-20% 0px -70% 0px'});
 $$('.lp-sec').forEach(function(s){obs.observe(s)});
}


/* ---------- bring it to life ---------- */
function splitLetters(el){
 if(el.dataset.split)return $$('.lt',el);
 var txt=el.textContent; el.dataset.split='1'; el.setAttribute('aria-label',txt);
 var html='';
 for(var i=0;i<txt.length;i++){var ch=txt[i];
  var safe=ch===' '?'&nbsp;':ch.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  html+='<span class="lt" aria-hidden="true" style="--i:'+i+'">'+safe+'</span>';}
 el.innerHTML=html; return $$('.lt',el);
}
function idleLife(lts){
 if(reduced)return;
 lts.forEach(function(l,i){if(i%3!==0)return;var dir=(i%2?1:-1);
  gsap.to(l,{rotation:dir*1.7,duration:2.4+Math.random()*1.8,ease:'sine.inOut',yoyo:true,repeat:-1,delay:Math.random()*2});});
}
function countUp(sel,target){
 if(!target||reduced||!window.gsap)return;
 $$(sel).forEach(function(el){var o={v:0};
  ScrollTrigger.create({trigger:el,start:'top 92%',once:true,onEnter:function(){
   gsap.to(o,{v:target,duration:1.6,ease:'power2.out',onUpdate:function(){el.textContent=fmt(Math.round(o.v))}});}});});
}
function tilt(sel){
 if(reduced||!window.gsap)return;
 $$(sel).forEach(function(card){
  card.addEventListener('mousemove',function(e){var r=card.getBoundingClientRect();
   var px=(e.clientX-r.left)/r.width-.5,py=(e.clientY-r.top)/r.height-.5;
   gsap.to(card,{rotationY:px*7,rotationX:-py*7,transformPerspective:800,duration:.4,ease:'power2.out',overwrite:'auto'});});
  card.addEventListener('mouseleave',function(){gsap.to(card,{rotationX:0,rotationY:0,duration:.6,ease:'elastic.out(1,.5)',overwrite:'auto'});});});
}
function life(){
 var heroSpans=$$('.hero-title .l1,.hero-title .l2,.hero-title .l3,.hero-title .l4');
 heroSpans.forEach(splitLetters);
 if(reduced||!window.gsap)return;
 heroSpans.forEach(function(sp,si){var lts=$$('.lt',sp);
  gsap.fromTo(lts,{opacity:0,yPercent:70,rotation:function(i){return (i%2?9:-9)},scale:.6,clipPath:'inset(0 0 100% 0)'},
   {opacity:1,yPercent:0,rotation:0,scale:1,clipPath:'inset(0 0 0% 0)',duration:.75,ease:'back.out(2.4)',stagger:.035,delay:.55+si*.14,onComplete:function(){idleLife(lts)}});});
 $$('.lt').forEach(function(l){var dir=(parseInt(l.style.getPropertyValue('--i'),10)%2?1:-1);
  l.addEventListener('mouseenter',function(){gsap.to(l,{scale:1.22,rotation:dir*9,yPercent:-14,duration:.16,ease:'power2.out',overwrite:'auto'});});
  l.addEventListener('mouseleave',function(){gsap.to(l,{scale:1,rotation:0,yPercent:0,duration:.55,ease:'elastic.out(1,.45)',overwrite:'auto'});});});
 countUp('[data-supply]',D.collection&&D.collection.supply);
 countUp('[data-x-followers]',D.x&&D.x.followers);
 countUp('[data-listed]',D.collection&&D.collection.listed);
 tilt('.perk');tilt('.tile');tilt('.product');tilt('.member');tilt('.friend-card');
}

/* ---------- boot ---------- */
render();
nav();
preloader();
mudCanvas();
fetchPot();
toc();
if(document.readyState==='complete')motion();
else window.addEventListener('load',motion);
})();
