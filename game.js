(()=>{
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d'),W=900,H=520;
const $=id=>document.getElementById(id);
const MAX=100,rankNames=['BRONZE','SILVER','GOLD','PLATINUM','DIAMOND'];
const rankOf=n=>Math.min(4,Math.floor(n/20));
const names=['First Steps','A Different Way','Split Decision','High Ground','The Crossing','Vanishing Point','Moon Bridge','Step by Step','The Long Leap','Hidden Route','Tick Tock','Moving Lines','Twin Paths','The Switchback','Orbit','Mirror Maze','Star Sequence','Between Worlds','Final Passage','The Last Flip'];
const palettes={sun:{sky1:'#ffe7a5',sky2:'#f4b45e',platform:'#fff0c4',edge:'#e5a84e',accent:'#fff8d9'},moon:{sky1:'#242a65',sky2:'#151a3b',platform:'#aaa1ff',edge:'#6557bd',accent:'#e4ddff'}};
let level=0,world='sun',running=false,paused=false,won=false,stars=[],collected=0,toastTimer=0,frameNo=0;
let best=Math.max(1,Number(localStorage.getItem('flipBest100')||localStorage.getItem('flipBest')||1));
const player={x:55,y:420,w:25,h:32,vx:0,vy:0,onGround:false};
const keys={left:false,right:false};
let layout={base:[],sun:[],moon:[],hazards:[]};
function makeLevel(n){
 const tier=rankOf(n),difficulty=(n%20)/19,base=[{x:0,y:478,w:900,h:42,both:true},{x:770,y:395,w:130,h:18,both:true}],sun=[],moon=[],hazards=[];
 const milestoneMove=(n+1)%5===0;const count=6+tier+Math.floor(difficulty*3),step= Math.max(73,Math.min(105,112-tier*6-difficulty*8));
 let previousY=405;
 for(let i=0;i<count;i++){
  const x=105+i*step, y=Math.max(175,Math.min(420,previousY+((i*17+n*7)%3-1)*(24+tier*5)));
  previousY=y;
  const width=Math.max(48,92-tier*8-Math.floor(difficulty*8));
  const p={x,y,w:width,h:15,kind:(milestoneMove&&i%3===1)?'moving':((tier>=2&&i%4===2)?'fragile':(tier>=3&&i%5===3?'moving':'normal')),phase:(i*1.7+n)%6,originX:x,range:(milestoneMove||tier>=3)?22+tier*7:0};
  (i%2===0?sun:moon).push(p);
 }
 if(tier>=1){sun.push({x:Math.max(180,360-(n%5)*12),y:285-(n%3)*12,w:70,h:14,kind:'normal'});moon.push({x:480+(n%4)*10,y:315-(n%4)*10,w:70,h:14,kind:'normal'});}
 if(milestoneMove){sun.push({x:300+(n%3)*35,y:235,w:88,h:15,kind:'moving',phase:n+1,originX:300+(n%3)*35,range:34+tier*5});moon.push({x:545-(n%3)*25,y:270,w:82,h:15,kind:'moving',phase:n+2,originX:545-(n%3)*25,range:30+tier*5});}\n if(tier>=2){for(let i=0;i<2+tier;i++)hazards.push({x:235+i*145,y:455-(i%2)*40,r:10,phase:i+n});}
 return{base,sun,moon,hazards};
}
function activePlatforms(){return [...layout.base,...layout[world]]}
function updateHud(){
 $('starCount').textContent=collected;$('worldLabel').textContent=world.toUpperCase();
 $('worldLabel').style.color=world==='sun'?'#ffd36b':'#b8aaff';
 $('levelNum').textContent=level+1;
 $('levelName').textContent=String(level+1).padStart(3,'0')+' — '+names[level%20];
 const badge=document.querySelector('.hero-badge small');if(badge)badge.innerHTML=rankNames[rankOf(level)]+'<br>LEVEL '+(level+1)+' / 100';
 const stats=document.querySelector('.stats span:last-child');if(stats)stats.innerHTML='LEVEL <b>'+(level+1)+'</b>/100';
}
function reset(){
 player.x=55;player.y=420;player.vx=player.vy=0;player.onGround=false;collected=0;
 const all=[...layout.sun,...layout.moon].filter(p=>p.x>100&&p.x<750);
 stars=[];
 for(let i=0;i<3;i++){const p=all[(i*2+level)%all.length]||{x:180+i*180,y:350};stars.push({x:p.x+p.w/2,y:p.y-27,got:false,world:layout.sun.includes(p)?'sun':'moon',phase:i});}
 won=false;updateHud();
}
function loadLevel(n){
 level=Math.max(0,Math.min(MAX-1,n));layout=makeLevel(level);world='sun';reset();running=true;paused=false;
 $('overlay').classList.add('hidden');$('mainAction').onclick=mainAction;$('levelsAction').onclick=levelSelect;
 showToast(rankNames[rankOf(level)]+' challenge · Level '+(level+1));
}
function showToast(t){$('toast').textContent=t;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1900)}
function flip(){
 if(!running||paused||won)return;world=world==='sun'?'moon':'sun';updateHud();
 const ps=activePlatforms();if(!ps.some(p=>player.x+player.w>p.x&&player.x<p.x+p.w&&player.y+player.h<=p.y+8&&player.y+player.h>=p.y-14))player.vy=Math.max(player.vy,1);
 showToast(world==='sun'?'☼ SUN WORLD':'☾ MOON WORLD');
}
function jump(){if(running&&!paused&&player.onGround){player.vy=-12.5;player.onGround=false}}
function update(){
 if(!running||paused||won)return;frameNo++;
 for(const p of [...layout.sun,...layout.moon])if(p.kind==='moving')p.x=p.originX+Math.sin(frameNo/45+p.phase)*p.range;
 player.vx=keys.left?-4.2:keys.right?4.2:0;player.x=Math.max(0,Math.min(W-player.w,player.x+player.vx));
 player.vy+=.55;const oldY=player.y;player.y+=player.vy;player.onGround=false;
 for(const p of activePlatforms()){
  if(player.x+player.w>p.x&&player.x<p.x+p.w&&oldY+player.h<=p.y+6&&player.y+player.h>=p.y&&player.vy>=0){
   player.y=p.y-player.h;player.vy=0;player.onGround=true;
   if(p.kind==='fragile'){p.stand=(p.stand||0)+1;if(p.stand>75){p.gone=true;player.onGround=false}}
  }
 }
 for(const s of stars){if(!s.got&&s.world===world&&Math.hypot(player.x+player.w/2-s.x,player.y+player.h/2-s.y)<25){s.got=true;collected++;$('starCount').textContent=collected;showToast('🪙 Coin collected!')}}
 if(player.y>H+35){player.x=55;player.y=420;player.vy=0;showToast('Try a different route!')}
 if(collected===3&&player.x+player.w>770&&player.y+player.h>365&&player.y<430)winLevel();
}
function winLevel(){
 won=true;running=false;best=Math.max(best,level+2);localStorage.setItem('flipBest100',best);
 $('modalIcon').textContent='✦';$('modalEyebrow').textContent=rankNames[rankOf(level)]+' RANK · LEVEL COMPLETE';
 $('modalTitle').textContent=level===99?'DIAMOND MASTER!':'LEVEL CLEARED!';
 $('modalText').textContent=level===99?'You conquered all 100 levels. You are the Flip World Diamond Master!':'Three coins collected. The next level adds a new twist — keep going!';
 $('mainAction').textContent=level===99?'PLAY AGAIN':'NEXT LEVEL';$('levelsAction').textContent='LEVEL SELECT';
 $('mainAction').onclick=mainAction;$('levelsAction').onclick=levelSelect;$('overlay').classList.remove('hidden');
}
function draw(){
 const p=palettes[world],g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,p.sky1);g.addColorStop(1,p.sky2);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 ctx.globalAlpha=.2;for(let i=0;i<38;i++){ctx.fillStyle=p.accent;ctx.beginPath();ctx.arc((i*137+level*19)%W,(i*71)%H,(i%3)+1,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;
 ctx.fillStyle=world==='sun'?'#fff5cf':'#e4e0ff';ctx.beginPath();ctx.arc(790,82,35,0,Math.PI*2);ctx.fill();
 for(const pl of activePlatforms()){
  if(pl.gone)continue;ctx.globalAlpha=pl.kind==='fragile'?.75:1;ctx.fillStyle=pl.kind==='moving'?'#8de0d0':p.platform;roundRect(pl.x,pl.y,pl.w,pl.h,7);ctx.fill();ctx.fillStyle=p.edge;roundRect(pl.x,pl.y+pl.h-4,pl.w,4,3);ctx.fill();ctx.globalAlpha=1;
 }
 ctx.save();ctx.translate(806,365);ctx.strokeStyle=collected===3?'#fff2a8':'#8790ad';ctx.lineWidth=7;ctx.beginPath();ctx.ellipse(0,18,28,42,0,0,Math.PI*2);ctx.stroke();ctx.strokeStyle=collected===3?'#fff9d1':'#697493';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,18,17,31,0,0,Math.PI*2);ctx.stroke();ctx.restore();
 for(const s of stars){if(s.got)continue;drawCoin(s.x,s.y+Math.sin(Date.now()/350+s.phase)*5,s.phase%2===0?'silver':'gold',s.world===world)}
 ctx.fillStyle=world==='sun'?'#3e3151':'#f0edff';ctx.shadowColor=world==='sun'?'#fff1b5':'#a99aff';ctx.shadowBlur=18;roundRect(player.x,player.y,player.w,player.h,8);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle=world==='sun'?'#fff1b5':'#57518c';ctx.fillRect(player.x+6,player.y+9,4,4);ctx.fillRect(player.x+16,player.y+9,4,4);
 ctx.fillStyle='#ffffffaa';ctx.font='12px monospace';ctx.fillText('START',18,460);ctx.fillText(collected===3?'PORTAL OPEN':'PORTAL LOCKED',740,445);
}
function roundRect(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r)}
function drawCoin(x,y,type,active){const gold=type==='gold';ctx.save();ctx.globalAlpha=active?1:.38;ctx.shadowColor=gold?'#ffd45a':'#dce7f5';ctx.shadowBlur=active?14:2;ctx.fillStyle=gold?'#e9ad35':'#aebdce';ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);ctx.fill();ctx.lineWidth=2;ctx.strokeStyle=gold?'#fff0a0':'#eef5ff';ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle=gold?'#fff0a0':'#f4f8ff';ctx.font='bold 10px Manrope, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(gold?'G':'S',x,y+0.5);ctx.restore()}
function frame(){update();draw();requestAnimationFrame(frame)}
function showMenu(title,text,action='START ADVENTURE'){running=false;$('modalIcon').textContent='✦';$('modalEyebrow').textContent='A REALITY-SWITCHING PUZZLE';$('modalTitle').textContent=title;$('modalText').textContent=text;$('mainAction').textContent=action;$('mainAction').onclick=mainAction;$('levelsAction').textContent='LEVEL SELECT';$('levelsAction').onclick=levelSelect;$('overlay').classList.remove('hidden')}
function levelSelect(){
 const old=document.getElementById('levelGrid');if(old)old.remove();
 $('modalIcon').textContent='▦';$('modalEyebrow').textContent='FIVE RANKS · 100 CHALLENGES';$('modalTitle').textContent='CHOOSE A LEVEL';$('modalText').textContent='Unlocked through level '+Math.min(best,100)+'. Complete levels to unlock the next one.';
 const grid=document.createElement('div');grid.id='levelGrid';grid.style.cssText='display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:5px;margin:0 auto 14px;max-width:390px;max-height:190px;overflow:auto;padding:4px';
 for(let i=0;i<MAX;i++){let b=document.createElement('button');b.textContent=i+1;b.disabled=i>=best;b.title=rankNames[rankOf(i)]+' · Level '+(i+1);b.style.cssText='padding:7px 1px;border-radius:7px;border:1px solid #ffffff25;background:'+(i<best?['#8b633d','#8b8e9b','#b98b36','#8a80bd','#3d9db0'][rankOf(i)]:'#171c30')+';color:'+(i<best?'#fff':'#65708f')+';font-size:10px;cursor:pointer';b.onclick=()=>{grid.remove();loadLevel(i)};grid.appendChild(b)}
 document.querySelector('.modal').insertBefore(grid,document.querySelector('.modal-actions'));
 $('mainAction').textContent='CONTINUE';$('mainAction').onclick=()=>{grid.remove();loadLevel(Math.min(best-1,99))};
 $('levelsAction').textContent='CLOSE';$('levelsAction').onclick=()=>{$('overlay').classList.add('hidden');running=true};
 $('overlay').classList.remove('hidden');
}
function mainAction(){const t=$('mainAction').textContent;if(t==='NEXT LEVEL')loadLevel(Math.min(level+1,99));else if(t==='PLAY AGAIN')loadLevel(0);else loadLevel(level)}
$('levelsAction').onclick=levelSelect;$('openLevels').onclick=levelSelect;$('flipBtn').onclick=flip;$('jumpBtn').onclick=jump;
$('pauseBtn').onclick=()=>{if(!running&&!paused)return;paused=!paused;if(paused)showMenu('PAUSED','Take a breath. Your level progress is safe.','RESUME');else{$('overlay').classList.add('hidden');running=true}};
$('soundBtn').onclick=()=>{showToast('Sound effects are not enabled yet')};
function bindHold(id,key){let el=$(id);el.addEventListener('pointerdown',e=>{e.preventDefault();keys[key]=true});['pointerup','pointerleave','pointercancel'].forEach(ev=>el.addEventListener(ev,()=>keys[key]=false))}
bindHold('leftBtn','left');bindHold('rightBtn','right');
window.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight',' ','ArrowUp','a','d','A','D'].includes(e.key))e.preventDefault();if(e.key==='ArrowLeft'||e.key==='a'||e.key==='A')keys.left=true;if(e.key==='ArrowRight'||e.key==='d'||e.key==='D')keys.right=true;if(e.key===' '||e.key==='ArrowUp')jump();if(e.key.toLowerCase()==='f')flip()});
window.addEventListener('keyup',e=>{if(e.key==='ArrowLeft'||e.key==='a'||e.key==='A')keys.left=false;if(e.key==='ArrowRight'||e.key==='d'||e.key==='D')keys.right=false});
loadLevel(0);showMenu('FLIP WORLD','Collect three silver and gold coins, switch between Sun and Moon worlds, and reach the portal. There are 100 levels across five ranks.');$('mainAction').textContent='START ADVENTURE';$('mainAction').onclick=mainAction;frame();
})();