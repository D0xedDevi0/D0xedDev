/* ============================================================
   YUCKY DUCKS — CINEMATIC FRONT LOADER  "THE STEW IS BREWING"
   Official house grammar: bold uniform outlines on solids,
   no outline on steam/light, gradient-faked gold, precious
   thing made slimy. Interactive: move = parallax, tap = SPLAT.
   ============================================================ */
(function(){
"use strict";
var pl=document.getElementById('preloader');
if(!pl)return;
var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var GOLD='#FFC93F',HI='#FFE066',AMBER='#B87A00',OUT='#2E1F00',CYAN='#19C2FF',MAG='#FF2E7E',PAPER='#F4EDDC';
var done=false, raf=0, n=0, entered=false;

function reveal(){
 if(entered)return; entered=true;
 try{sessionStorage.setItem('yd-pl','1')}catch(e){}
 if(window.__ydRevealHero)window.__ydRevealHero();
}
function finish(fast){
 if(done)return; done=true;
 pl.classList.add('pl-exit');
 var bars=pl.querySelectorAll('.pl-bar-cine');
 bars.forEach(function(b){b.style.transform='scaleY(0)'});
 var flash=pl.querySelector('.pl-flash'); if(flash)flash.classList.add('go');
 setTimeout(function(){
  pl.classList.add('gone');
  setTimeout(function(){ if(pl.parentNode)pl.parentNode.removeChild(pl); cancelAnimationFrame(raf); unlockScroll(); reveal(); }, fast?120:620);
 }, fast?60:520);
}
/* returning visitor / reduced motion: skip the show */
var skipSession=false; try{skipSession=!!sessionStorage.getItem('yd-pl')}catch(e){}
if(skipSession){ if(pl.parentNode)pl.parentNode.removeChild(pl); document.documentElement.style.overflow='';document.body.style.overflow=''; reveal(); return; }

/* lock page scroll while the show plays (kills scrollbar) */
var _htmlOv=document.documentElement.style.overflow,_bodyOv=document.body.style.overflow;
document.documentElement.style.overflow='hidden';document.body.style.overflow='hidden';
function unlockScroll(){document.documentElement.style.overflow=_htmlOv;document.body.style.overflow=_bodyOv;if(window.__lenis&&window.__lenis.start)window.__lenis.start();}
/* ---------- canvas particle engine ---------- */
var cv=pl.querySelector('.pl-fx'), ctx=cv.getContext('2d');
var W=0,H=0,DPR=Math.min(window.devicePixelRatio||1,2);
var pot=pl.querySelector('.pl-pot'), stage=pl.querySelector('.pl-stage');
function size(){
 var r=stage.getBoundingClientRect(); W=r.width; H=r.height;
 cv.width=W*DPR; cv.height=H*DPR; cv.style.width=W+'px'; cv.style.height=H+'px';
 ctx.setTransform(DPR,0,0,DPR,0,0);
}
size(); window.addEventListener('resize',size);
function potBox(){ var r=pot.getBoundingClientRect(), s=stage.getBoundingClientRect();
 return {x:r.left-s.left, y:r.top-s.top, w:r.width, h:r.height, cx:r.left-s.left+r.width/2, rim:r.top-s.top+r.height*0.30}; }

var drops=[],steams=[],bubbles=[],splats=[],motes=[],ducksPop=[];
function rnd(a,b){return a+Math.random()*(b-a)}
function spawnDrop(x,y,pow){
 drops.push({x:x,y:y,vx:rnd(-1,1)*pow,vy:rnd(-3.4,-1.6)*pow,g:0.16,r:rnd(3,7),life:1,rot:rnd(0,6.28),tear:Math.random()<0.4});
}
function spawnSteam(x,y){
 steams.push({x:x,y:y,vy:rnd(-0.5,-0.9),amp:rnd(8,22),ph:rnd(0,6.28),w:rnd(10,22),life:1,drift:rnd(-0.2,0.2)});
}
function spawnBubble(pb){
 bubbles.push({x:pb.cx+rnd(-pb.w*0.28,pb.w*0.28),y:pb.rim+rnd(-4,6),r:rnd(2,5),max:rnd(9,20),grow:rnd(0.25,0.6),life:1});
}
function splat(x,y){
 splats.push({x:x,y:y,r:rnd(16,30),life:1,seed:Math.random()*6.28,blobs:[]});
 var s=splats[splats.length-1];
 for(var i=0;i<7;i++){var a=rnd(0,6.28),d=rnd(10,34);s.blobs.push({dx:Math.cos(a)*d,dy:Math.sin(a)*d,r:rnd(4,11)});}
 for(var j=0;j<12;j++)spawnDrop(x,y,rnd(1.4,3));
 // a duck pops out quacking
 ducksPop.push({x:x,y:y,vy:-3.2,life:1,rot:rnd(-0.3,0.3),img:DUCKS[(Math.random()*DUCKS.length)|0],quack:1});
 n=Math.min(100,n+2); // messy taps brew faster
}
var DUCKS=['sticker-duck-1.png'];
var duckImgs={};
DUCKS.forEach(function(f){var im=new Image();im.src='/yuckyducks/assets/'+f;duckImgs[f]=im;});
for(var i=0;i<26;i++)motes.push({x:Math.random(),y:Math.random(),r:rnd(1,2.6),s:rnd(0.02,0.08),ph:rnd(0,6.28)});

function drawDrop(d){
 ctx.save();ctx.translate(d.x,d.y);ctx.rotate(d.rot);ctx.globalAlpha=Math.max(0,d.life);
 ctx.fillStyle=GOLD;ctx.strokeStyle=OUT;ctx.lineWidth=2;
 ctx.beginPath();
 if(d.tear){ctx.moveTo(0,-d.r*1.7);ctx.quadraticCurveTo(d.r,0,0,d.r);ctx.quadraticCurveTo(-d.r,0,0,-d.r*1.7);}
 else ctx.arc(0,0,d.r,0,6.283);
 ctx.fill();ctx.stroke();
 ctx.fillStyle=HI;ctx.globalAlpha=Math.max(0,d.life)*0.8;ctx.beginPath();ctx.arc(-d.r*0.3,-d.r*0.3,d.r*0.32,0,6.283);ctx.fill();
 ctx.restore();
}
function drawSteam(s){
 ctx.save();ctx.globalAlpha=Math.max(0,s.life)*0.5;ctx.strokeStyle='#FFFFFF';ctx.lineCap='round';
 ctx.shadowColor='rgba(255,255,255,0.5)';ctx.shadowBlur=14;ctx.lineWidth=s.w*(0.4+s.life*0.6);
 ctx.beginPath();var x=s.x,y=s.y;ctx.moveTo(x,y);
 for(var k=1;k<=3;k++){var yy=y-k*12;var xx=x+Math.sin(s.ph+k*0.9)*s.amp*(k/3);ctx.lineTo(xx,yy);}
 ctx.stroke();ctx.restore();
}
function drawBubble(b){
 ctx.save();ctx.globalAlpha=Math.max(0,b.life);ctx.fillStyle=HI;ctx.strokeStyle=OUT;ctx.lineWidth=2;
 ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,6.283);ctx.fill();ctx.stroke();ctx.restore();
}
function drawSplat(s){
 if(s.life<=0)return;
 ctx.save();ctx.globalAlpha=Math.max(0,s.life);ctx.translate(s.x,s.y);
 ctx.fillStyle=GOLD;ctx.strokeStyle=OUT;ctx.lineWidth=2.5;
 ctx.beginPath();ctx.arc(0,0,Math.max(0.1,s.r*(1.2-s.life*0.2)),0,6.283);ctx.fill();ctx.stroke();
 s.blobs.forEach(function(b){ctx.beginPath();ctx.arc(b.dx*(1.3-s.life*0.3),b.dy*(1.3-s.life*0.3),Math.max(0.1,b.r*s.life),0,6.283);ctx.fill();ctx.stroke();});
 ctx.fillStyle=HI;ctx.globalAlpha=Math.max(0,s.life)*0.7;ctx.beginPath();ctx.arc(-s.r*0.25,-s.r*0.25,Math.max(0.1,s.r*0.3),0,6.283);ctx.fill();
 ctx.restore();
}
function drawDuckPop(d){
 var im=duckImgs[d.img];if(!im||!im.complete)return;
 ctx.save();ctx.globalAlpha=Math.max(0,d.life);ctx.translate(d.x,d.y);ctx.rotate(d.rot);
 var w=54;ctx.drawImage(im,-w/2,-w/2,w,w);
 if(d.quack>0){ctx.globalAlpha=Math.max(0,d.life)*d.quack;ctx.fillStyle=PAPER;ctx.strokeStyle=OUT;ctx.lineWidth=3;
  ctx.font='700 22px Bellfast, cursive';ctx.textAlign='center';ctx.strokeText('QUACK!',0,-w*0.7);ctx.fillText('QUACK!',0,-w*0.7);}
 ctx.restore();
}

var t0=performance.now(), lastSteam=0, lastDrop=0, lastBub=0;
function frame(now){
 raf=requestAnimationFrame(frame);
 var dt=Math.min(40,now-(frame._l||now)); frame._l=now;
 ctx.clearRect(0,0,W,H);
 var pb=potBox();
 // ambient motes
 motes.forEach(function(m){m.y-=m.s*dt*0.06;if(m.y<-0.02){m.y=1.02;m.x=Math.random();}
  ctx.save();ctx.globalAlpha=0.25+0.2*Math.sin(now*0.001+m.ph);ctx.fillStyle=GOLD;
  ctx.beginPath();ctx.arc(m.x*W,m.y*H,m.r,0,6.283);ctx.fill();ctx.restore();});
 if(!reduced){
  if(now-lastSteam>260){spawnSteam(pb.cx+rnd(-pb.w*0.22,pb.w*0.22),pb.rim);lastSteam=now;}
  if(now-lastDrop>340){spawnDrop(pb.cx+rnd(-pb.w*0.3,pb.w*0.3),pb.rim,rnd(0.8,1.5));lastDrop=now;}
  if(now-lastBub>520){spawnBubble(pb);lastBub=now;}
 }
 steams=steams.filter(function(s){s.y+=s.vy*dt*0.06;s.x+=s.drift*dt*0.06;s.ph+=0.02;s.life-=0.006*dt*0.06;drawSteam(s);return s.life>0;});
 bubbles=bubbles.filter(function(b){b.r+=b.grow*dt*0.06;b.y-=0.12*dt*0.06;
  if(b.r>=b.max){for(var k=0;k<5;k++)spawnDrop(b.x,b.y,rnd(0.8,1.6));return false;}
  drawBubble(b);return true;});
 drops=drops.filter(function(d){d.vy+=d.g*dt*0.06;d.x+=d.vx*dt*0.06;d.y+=d.vy*dt*0.06;d.rot+=0.05;d.life-=0.008*dt*0.06;drawDrop(d);return d.life>0&&d.y<H+30;});
 splats=splats.filter(function(s){s.life-=0.012*dt*0.06;if(s.life<=0)return false;drawSplat(s);return true;});
 ducksPop=ducksPop.filter(function(d){d.vy+=0.12*dt*0.06;d.y+=d.vy*dt*0.06;d.quack-=0.02;d.life-=0.012*dt*0.06;drawDuckPop(d);return d.life>0;});
}
raf=requestAnimationFrame(frame);

/* ---------- progress + meter + status ---------- */
var pct=pl.querySelector('.pl-pct'), fill=pl.querySelector('.pl-meter-fill'), status=pl.querySelector('.pl-status');
var LINES=['BREWING THE STEW','SUMMONING THE FLOCK','COUNTING THE DUCKS','STIRRING THE POT','SEASONING THE MUD','ALMOST YUCKY','THE WADDLE APPROACHES'];
var li=0;
function setPct(v){ if(pct){pct.textContent=String(Math.round(v)).padStart(3,'0')+'%';pct.classList.remove('tick');void pct.offsetWidth;pct.classList.add('tick');}
 if(fill)fill.style.height=v+'%'; }
var iv=setInterval(function(){
 n=Math.min(100,n+rnd(3,11));
 setPct(n);
 if(status&&Math.random()<0.5){li=(li+1)%LINES.length;status.textContent=LINES[li];status.classList.remove('swap');void status.offsetWidth;status.classList.add('swap');}
 if(n>=100){clearInterval(iv);if(status)status.textContent='STAY YUCKY';setTimeout(function(){finish(false)},420);}
},reduced?120:230);
setTimeout(function(){clearInterval(iv);n=100;setPct(100);finish(true);},6500); // safety

/* ---------- interactivity ---------- */
var px=0,py=0;
function onMove(e){
 var r=stage.getBoundingClientRect();
 var cx=(e.clientX-r.left)/r.width-0.5, cy=(e.clientY-r.top)/r.height-0.5;
 px=cx;py=cy;
 if(reduced)return;
 stage.style.transform='translate('+(cx*-14)+'px,'+(cy*-10)+'px)';
 pot.style.transform='translate(-50%,-50%) rotate('+(cx*4)+'deg) scale('+(1+Math.abs(cy)*0.03)+')';
 var bloom=pl.querySelector('.pl-bloom'); if(bloom)bloom.style.transform='translate('+(cx*30)+'px,'+(cy*24)+'px)';
}
stage.addEventListener('pointermove',onMove);
stage.addEventListener('pointerdown',function(e){
 var r=stage.getBoundingClientRect();
 splat(e.clientX-r.left,e.clientY-r.top);
 pl.classList.remove('pl-shake');void pl.offsetWidth;pl.classList.add('pl-shake');
});
var skipBtn=pl.querySelector('.pl-skip');
if(skipBtn)skipBtn.addEventListener('click',function(e){e.stopPropagation();clearInterval(iv);n=100;setPct(100);finish(true);});
window.addEventListener('keydown',function(e){if(e.key==='Escape'||e.key==='Enter'){clearInterval(iv);finish(true);}});
})();
