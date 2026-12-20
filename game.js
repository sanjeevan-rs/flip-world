(()=>{
'use strict';
const $=id=>document.getElementById(id),canvas=$('game'),ctx=canvas.getContext('2d');
const W=900,H=520,MAX=120,GRAVITY=.52;
let level=1,world=0,running=false,paused=false,won=false,coins=[],platforms=[],player={},portal={},camera=0,keys={},touch={left:false,right:false},last=0,raf=0,soundOn=true,landTheme='grass';
let completed=Number(localStorage.getItem('flipWorldCompleted')||0),unlocked=Math.max(1,Math.min(120,completed+1));
let walletCoins=Number(localStorage.getItem('flipWorldCoins')||0),walletDiamonds=Number(localStorage.getItem('flipWorldDiamonds')||0);
let claimedMilestones=JSON.parse(localStorage.getItem('flipWorldClaimedRewards')||'[]');
let coinLedger=JSON.parse(localStorage.getItem('flipWorldCoinLedger')||'{}');
let coinLayouts=JSON.parse(localStorage.getItem('flipWorldCoinLayouts')||'{}');
const rankNames=['BRONZE','SILVER','GOLD','PLATINUM','DIAMOND'];
const rankOf=n=>Math.min(4,Math.floor((n-1)/24));
const rankColor=['#d5a16d','#c6d0e5','#ffd36b','#a9d8ed','#b9a6ff'];
const rand=(n)=>Math.abs(Math.sin(n*127.1+level*311.7)*43758.5453)%1;
function resize(){const dpr=Math.min(devicePixelRatio||1,2);canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);draw()}
function makeLevel(n){
 landTheme=n<=40?'mud':n<=80?'grass':'tile';
 const difficulty=Math.floor((n-1)/10),count=5+Math.min(5,difficulty),gap=Math.max(112,148-difficulty*4),baseY=405;
 platforms=[{x:0,y:baseY,w:190,h:22,world:2,moving:false},{x:0,y:0,w:0,h:0,world:2}];
 for(let i=1;i<=count;i++){
  const x=145+i*gap,variation=(rand(i)-.5)*Math.min(95,35+difficulty*8);
  const y=Math.max(220,Math.min(420,baseY- i*10+variation));
  const w=Math.max(104,148-difficulty*4);
  const moving=n%5===0&&i%2===0;
  platforms.push({x,y,w,h:17,world:(i+n)%2,moving,origin:x,range:25+Math.min(45,difficulty*5),speed:.7+rand(i+9)*.5,phase:rand(i+17)*6.28,gone:false});
 }
 const endX=platforms[platforms.length-1].x+gap+20;
 platforms.push({x:endX,y:baseY-30,w:190,h:22,world:2,moving:false});
 portal={x:endX+125,y:baseY-93};
 let layout=coinLayouts[String(n)];
 if(!Array.isArray(layout)){
  const silverCount=Math.floor(Math.random()*4),goldCount=Math.floor(Math.random()*3);
  layout=Array.from({length:silverCount},()=> 'silver').concat(Array.from({length:goldCount},()=> 'gold'));
  if(layout.length===0)layout=['silver'];
  for(let i=layout.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[layout[i],layout[j]]=[layout[j],layout[i]];}
  coinLayouts[String(n)]=layout;localStorage.setItem('flipWorldCoinLayouts',JSON.stringify(coinLayouts));
 }
 const coinPlatforms=Array.from({length:layout.length},(_,i)=>platforms[Math.min(platforms.length-2,1+Math.floor((i+1)*(platforms.length-3)/(layout.length+1)))]);
 const alreadyCollected=coinLedger[String(n)]||[];
 coins=coinPlatforms.map((p,i)=>({x:p.x+p.w*.5,y:p.y-28,got:alreadyCollected.includes(i),kind:layout[i],world:p.world===2?i%2:p.world,index:i}));
 $('coinCount').textContent=String(coins.filter(c=>c.got).length);$('coinTotal').textContent=String(coins.length);
 player={x:55,y:baseY-43,vx:0,vy:0,w:27,h:36,onGround:false,flipFlash:0};
 camera=0;world=0;won=false;
 $('coinCount').textContent=String(coins.filter(c=>c.got).length);$('levelNumber').textContent=String(n).padStart(2,'0');
 $('rankBadge').textContent=rankNames[rankOf(n)];$('rankBadge').style.borderColor=rankColor[rankOf(n)];$('rankBadge').style.color=rankColor[rankOf(n)];
 $('progressFill').style.width=(completed/120*100)+'%';$('progressText').textContent=completed+' / 120';
 updateWorldLabel();
}
function active(p){return p.world===2||p.world===world}
function updateWorldLabel(){const el=$('worldIndicator');el.innerHTML=world===0?'<i class="sun-dot"></i> SUN WORLD':'<i class="moon-dot"></i> MOON WORLD';}
function start(){makeLevel(level);running=true;paused=false;$('overlay').classList.add('hidden');$('levelPicker').classList.add('hidden');$('pauseBtn').textContent='Ⅱ PAUSE';last=performance.now();if(!raf)raf=requestAnimationFrame(loop)}
function showOverlay(title,eyebrow,body,button){$('overlayTitle').textContent=title;$('overlayEyebrow').textContent=eyebrow;$('overlayText').textContent=body;$('mainAction').innerHTML=button+' <span>→</span>';$('overlay').classList.remove('hidden')}
function mainAction(){if(won){level=Math.min(MAX,level+1);start()}else if(!running){start()}else if(paused){paused=false;$('overlay').classList.add('hidden');$('pauseBtn').textContent='Ⅱ PAUSE';last=performance.now()}}
function setPause(){if(!running||won)return;paused=!paused;$('pauseBtn').textContent=paused?'▶ RESUME':'Ⅱ PAUSE';if(paused)showOverlay('PAUSED','TAKE A BREATHER','Your progress in this level is safe.','RESUME');else{$('overlay').classList.add('hidden');last=performance.now()}}
function jump(){if(running&&!paused&&player.onGround){player.vy=-13.2;player.onGround=false}}
function flip(){if(!running||paused)return;world=1-world;player.flipFlash=15;updateWorldLabel();if(soundOn)beep(540,.06)}
function beep(freq,duration){try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;const a=new A(),o=a.createOscillator(),g=a.createGain();o.frequency.value=freq;g.gain.value=.035;o.connect(g);g.connect(a.destination);o.start();g.gain.exponentialRampToValueAtTime(.001,a.currentTime+duration);o.stop(a.currentTime+duration);o.onended=()=>a.close()}catch(e){}}
function update(dt){
 const step=Math.min(dt/16.67,2),left=keys.ArrowLeft||keys.a||touch.left,right=keys.ArrowRight||keys.d||touch.right;
 player.vx=left?-4.3:right?4.3:player.vx*.78;
 player.x+=player.vx*step;player.x=Math.max(0,Math.min(player.x,platforms[platforms.length-1].x+220));
 for(const p of platforms){if(p.moving&&!p.gone)p.x=p.origin+Math.sin(performance.now()/650*p.speed+p.phase)*p.range}
 const oldBottom=player.y+player.h;player.vy=Math.min(13,player.vy+GRAVITY*step);player.y+=player.vy*step;player.onGround=false;
 for(const p of platforms){if(!p.gone&&active(p)&&player.vy>=0&&oldBottom<=p.y+5&&player.y+player.h>=p.y&&player.x+player.w>p.x&&player.x<p.x+p.w){player.y=p.y-player.h;player.vy=0;player.onGround=true}}
 if(player.y>H+90){makeLevel(level);return}
 for(const c of coins){if(!c.got&&c.world===world&&Math.hypot(player.x+player.w/2-c.x,player.y+player.h/2-c.y)<27){c.got=true;const list=coinLedger[String(level)]||[];if(!list.includes(c.index)){list.push(c.index);coinLedger[String(level)]=list;localStorage.setItem('flipWorldCoinLedger',JSON.stringify(coinLedger));walletCoins+=(c.kind==='silver'?5:10);localStorage.setItem('flipWorldCoins',String(walletCoins));updateWallet();window.FlipCloud?.saveGame?.();}const got=coins.filter(x=>x.got).length;$('coinCount').textContent=got;if(soundOn)beep(780,.08)}}
 const got=coins.every(c=>c.got);
 if(got&&Math.abs((player.x+player.w/2)-portal.x)<30&&Math.abs((player.y+player.h/2)-portal.y)<55){win()}
 camera=Math.max(0,Math.min(player.x-270,platforms[platforms.length-1].x+250-W));
 if(player.flipFlash>0)player.flipFlash-=step;
}
function win(){if(won)return;won=true;running=false;completed=Math.max(completed,level);localStorage.setItem('flipWorldCompleted',String(completed));unlocked=Math.min(MAX,completed+1);window.FlipCloud?.saveGame?.();$('progressFill').style.width=(completed/120*100)+'%';$('progressText').textContent=completed+' / 120';$('levelPicker').classList.add('hidden');renderRewards();showOverlay(level===120?'WORLD MASTER!':'LEVEL COMPLETE!', 'PORTAL REACHED',level===120?'You completed all 120 levels. Amazing work!':'All coins collected. Ready for the next challenge?',level===120?'PLAY AGAIN':'NEXT LEVEL');if(soundOn)beep(900,.2)}
function loop(now){if(!raf)return;const dt=now-last;last=now;if(running&&!paused)update(dt);draw();raf=requestAnimationFrame(loop)}
function draw(){
 const sun=world===0;
 const palette=landTheme==='grass'?(sun?['#a8d77a','#4e9a65']:['#455d7c','#1c3150']):landTheme==='mud'?(sun?['#b58a59','#6f4938']:['#4b3c51','#211d35']):(sun?['#85c4df','#397ba0']:['#4a4c7e','#20223f']);
 const bg=ctx.createLinearGradient(0,0,0,H);bg.addColorStop(0,palette[0]);bg.addColorStop(1,palette[1]);ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 ctx.save();for(let i=0;i<65;i++){const x=((i*137-camera*.18)%W+W)%W,y=(i*71)%300;ctx.globalAlpha=.18+(i%4)*.08;ctx.fillStyle=sun?'#ffe4a2':'#d6d2ff';ctx.fillRect(x,y,2,2)}ctx.globalAlpha=1;
 ctx.fillStyle=sun?'#ffd36b':'#aaa0ff';ctx.globalAlpha=.12;ctx.beginPath();ctx.arc(sun?760:130,90,55,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
 ctx.translate(-camera,0);
 if(landTheme==='grass'){
   ctx.fillStyle=sun?'#3f8e50':'#263d59';ctx.fillRect(camera,H-42,W,42);
   for(let x=camera-20;x<camera+W+30;x+=26){ctx.strokeStyle=sun?'#a7df78':'#6f8eb2';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,H-42);ctx.lineTo(x-5,H-51);ctx.moveTo(x,H-42);ctx.lineTo(x+5,H-50);ctx.stroke()}
 }else if(landTheme==='mud'){
   ctx.fillStyle=sun?'#6b4937':'#342d43';ctx.fillRect(camera,H-42,W,42);
   for(let x=camera+12;x<camera+W;x+=70){ctx.fillStyle=sun?'#a67b50':'#62506c';ctx.beginPath();ctx.ellipse(x,H-23,18,5,0,0,Math.PI*2);ctx.fill()}
 }else{
   ctx.fillStyle=sun?'#477f9d':'#34375f';ctx.fillRect(camera,H-42,W,42);
   for(let x=camera;x<camera+W;x+=34){ctx.strokeStyle='#d9f0ff55';ctx.lineWidth=1;ctx.strokeRect(x,H-42,34,21);ctx.strokeRect(x+17,H-21,34,21)}
 }
 for(const p of platforms){
   if(p.gone||!active(p))continue;
   const base=p.world===2?(sun?'#9db5c9':'#7680a8'):landTheme==='grass'?(sun?'#4c9b51':'#536f9a'):landTheme==='mud'?(sun?'#8c5c3b':'#66516f'):(sun?'#4385a7':'#66649d');
   ctx.fillStyle=base;ctx.shadowColor=p.world===2?'#c8d8ff':sun?'#ffe08a':'#c6baff';ctx.shadowBlur=10;roundRect(p.x,p.y,p.w,p.h,landTheme==='tile'?3:7);ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle=p.world===2?'#d8e5ff':'#ffffff55';ctx.lineWidth=1.5;ctx.stroke();
   if(landTheme==='grass'){ctx.fillStyle='#9bd66b';ctx.fillRect(p.x+3,p.y,p.w-6,4);for(let gx=p.x+10;gx<p.x+p.w-5;gx+=18){ctx.strokeStyle='#c5ef8a';ctx.beginPath();ctx.moveTo(gx,p.y+2);ctx.lineTo(gx-3,p.y-4);ctx.stroke()}}
   else if(landTheme==='mud'){ctx.fillStyle='#c19a6d';ctx.fillRect(p.x+6,p.y+3,p.w-12,3);ctx.fillStyle='#573c31';ctx.fillRect(p.x+10,p.y+p.h-4,p.w-20,3)}
   else{ctx.strokeStyle='#d7efff99';ctx.lineWidth=1;for(let tx=p.x+20;tx<p.x+p.w;tx+=28){ctx.beginPath();ctx.moveTo(tx,p.y+2);ctx.lineTo(tx,p.y+p.h-2);ctx.stroke()}ctx.beginPath();ctx.moveTo(p.x+2,p.y+8);ctx.lineTo(p.x+p.w-2,p.y+8);ctx.stroke()}
   if(p.moving){ctx.strokeStyle='#fff8';ctx.setLineDash([4,5]);ctx.strokeRect(p.x-5,p.y-5,p.w+10,p.h+10);ctx.setLineDash([])}
 }
 for(const c of coins){if(c.got||c.world!==world)continue;ctx.save();ctx.translate(c.x,c.y);ctx.shadowColor=c.kind==='gold'?'#ffd36b':'#e2eaff';ctx.shadowBlur=16;ctx.fillStyle=c.kind==='gold'?'#ffc94f':'#dce5f5';ctx.beginPath();ctx.arc(0,0,12,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle=c.kind==='gold'?'#fff0ad':'#fff';ctx.lineWidth=2;ctx.stroke();ctx.restore()}
 const all=coins.every(c=>c.got);ctx.save();ctx.translate(portal.x,portal.y);ctx.strokeStyle=all?'#80f2d0':'#697594';ctx.lineWidth=5;ctx.shadowColor=all?'#80f2d0':'#697594';ctx.shadowBlur=all?24:5;ctx.beginPath();ctx.ellipse(0,0,20,34,0,0,Math.PI*2);ctx.stroke();ctx.fillStyle=all?'#80f2d022':'#69759418';ctx.fill();ctx.restore();
 ctx.save();ctx.translate(player.x+player.w/2,player.y+player.h/2);if(player.flipFlash>0){ctx.strokeStyle='#fff';ctx.globalAlpha=player.flipFlash/15;ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,29,0,Math.PI*2);ctx.stroke()}ctx.shadowColor=sun?'#ffd36b':'#b7aaff';ctx.shadowBlur=18;ctx.fillStyle='#ffffff';roundRect(-player.w/2,-player.h/2,player.w,player.h,9);ctx.fill();ctx.strokeStyle='#9fe8ff';ctx.lineWidth=2;ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle='#26314d';ctx.fillRect(-7,-6,4,4);ctx.fillRect(4,-6,4,4);ctx.fillStyle=sun?'#ffc85b':'#a99aff';ctx.fillRect(-6,7,12,3);ctx.restore();
 ctx.restore();
 ctx.fillStyle='#ffffff70';ctx.font='11px DM Mono,monospace';ctx.fillText('FLIP WORLD  •  '+rankNames[rankOf(level)],W-180,H-16);
}
function roundRect(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r)}
function picker(){const grid=$('levelGrid');grid.innerHTML='';for(let i=1;i<=MAX;i++){const b=document.createElement('button');b.className='level-tile'+(i>unlocked?' locked':'')+(i===level?' current':'');b.textContent=String(i).padStart(2,'0');b.disabled=i>unlocked;b.addEventListener('click',()=>{level=i;start()});grid.appendChild(b)}$('levelPicker').classList.remove('hidden');$('overlay').classList.add('hidden')}
function bindHold(id,prop){const b=$(id);const on=e=>{e.preventDefault();touch[prop]=true};const off=e=>{e.preventDefault();touch[prop]=false};b.addEventListener('pointerdown',on);['pointerup','pointerleave','pointercancel'].forEach(t=>b.addEventListener(t,off))}
$('mainAction').addEventListener('click',mainAction);$('levelsAction').addEventListener('click',picker);$('closeLevels').addEventListener('click',()=>$('levelPicker').classList.add('hidden'));
$('flipBtn').addEventListener('click',flip);$('mobileFlipBtn').addEventListener('click',flip);$('pauseBtn').addEventListener('click',setPause);$('restartBtn').addEventListener('click',()=>{start()});
$('soundBtn').addEventListener('click',()=>{soundOn=!soundOn;$('soundBtn').textContent=soundOn?'♫':'♪';$('soundBtn').style.opacity=soundOn?'1':'.5'});
$('jumpBtn').addEventListener('pointerdown',e=>{e.preventDefault();jump()});bindHold('leftBtn','left');bindHold('rightBtn','right');
window.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight',' ','Shift','ArrowUp'].includes(e.key))e.preventDefault();keys[e.key]=true;if(e.key===' '||e.key==='ArrowUp')jump();if(e.key==='Shift'||e.key==='f'||e.key==='F')flip();if(e.key==='Escape')setPause()});
window.addEventListener('keyup',e=>{keys[e.key]=false});
window.addEventListener('blur',()=>{keys={};touch={left:false,right:false}});
window.addEventListener('resize',resize);

let chosenLand='';
let chosenStart=1;
let chosenCharacter=localStorage.getItem('flipWorldEquippedCharacter')||'Alwin';
const screens=['loginScreen','homeScreen','charactersScreen','adventureScreen','rewardsScreen'];
function showFront(id){screens.forEach(s=>$(s).classList.toggle('hidden',s!==id));if(id==='rewardsScreen')renderRewards();}
$('adventureOpen').addEventListener('click',()=>showFront('adventureScreen'));
$('charactersOpen').addEventListener('click',()=>{refreshHeroes();showFront('charactersScreen');});
$('rewardsOpen').addEventListener('click',()=>showFront('rewardsScreen'));
document.querySelectorAll('[data-back]').forEach(b=>b.addEventListener('click',()=>showFront(b.dataset.back)));
function ownedHeroes(){try{return JSON.parse(localStorage.getItem('flipWorldOwnedCharacters')||'["Alwin"]')}catch{return ['Alwin']}}
function refreshHeroes(){
 const owned=ownedHeroes();
 document.querySelectorAll('.hero-card').forEach(card=>{
  const name=card.dataset.character,btn=card.querySelector('[data-select]'),isOwned=owned.includes(name);
  card.classList.toggle('locked',!isOwned);card.classList.toggle('selected',name===chosenCharacter);
  if(btn){btn.disabled=false;btn.textContent=isOwned?(name===chosenCharacter?'SELECTED':'SELECT'):name==='Brave'?'UNLOCK · 550 COINS':'UNLOCK · 1200 COINS / 50 DIAMONDS';}
 });
}
document.querySelectorAll('[data-select]').forEach(b=>b.addEventListener('click',()=>{
 const name=b.dataset.select,owned=ownedHeroes();
 if(!owned.includes(name)){
  let paid=false;
  if(name==='Brave'&&walletCoins>=550){walletCoins-=550;paid=true;}
  if(name==='Crono'&&walletCoins>=1200){walletCoins-=1200;paid=true;}
  else if(name==='Crono'&&walletDiamonds>=50){walletDiamonds-=50;paid=true;}
  if(!paid){messageCharacter(name==='Brave'?'You need 550 coins to unlock Brave.':'You need 1200 coins or 50 diamonds to unlock Crono.');return;}
  owned.push(name);localStorage.setItem('flipWorldOwnedCharacters',JSON.stringify(owned));
  localStorage.setItem('flipWorldCoins',String(walletCoins));localStorage.setItem('flipWorldDiamonds',String(walletDiamonds));updateWallet();
 }
 chosenCharacter=name;localStorage.setItem('flipWorldEquippedCharacter',name);refreshHeroes();window.FlipCloud?.saveGame?.();
}));
function messageCharacter(text){const notice=$('claimNotice');if(notice){notice.textContent=text;showFront('charactersScreen');}else window.alert(text);}

document.querySelectorAll('[data-land]').forEach(b=>b.addEventListener('click',()=>{chosenLand=b.dataset.land;chosenStart=Number(b.dataset.start||1);document.querySelectorAll('[data-land]').forEach(x=>x.classList.toggle('active',x===b));const landUnlocked=chosenStart===1||completed>=chosenStart-1; $('landChoice').textContent=landUnlocked?chosenLand+' selected. Levels '+String(chosenStart).padStart(2,'0')+'–'+String(chosenStart+39).padStart(2,'0')+'.':chosenLand+' is locked. Complete the previous land first.';$('enterGame').disabled=!landUnlocked;}));
$('enterGame').addEventListener('click',()=>{if(!chosenLand)return;level=chosenStart;showFront('homeScreen');$('homeScreen').classList.add('hidden');showOverlay('FLIP WORLD','WELCOME TO '+chosenLand.toUpperCase(),'Selected hero: '+chosenCharacter+'. Collect all coins and reach the portal.','START GAME');});
$('gameBackBtn').addEventListener('click',()=>{running=false;paused=false;won=false;keys={};touch={left:false,right:false};$('levelPicker').classList.add('hidden');$('overlay').classList.add('hidden');showFront('adventureScreen');});


function updateWallet(){if($('walletCoins'))$('walletCoins').textContent=String(walletCoins);if($('walletDiamonds'))$('walletDiamonds').textContent=String(walletDiamonds);}
function renderRewards(){const list=$('rewardList');if(!list)return;const earned=Math.floor(completed/5);const available=[];for(let m=5;m<=earned*5;m+=5)if(!claimedMilestones.includes(m))available.push(m);$('rewardDot').classList.toggle('hidden',available.length===0);list.innerHTML='';if(earned===0){list.innerHTML='<div class="reward-empty">Complete 5 levels to unlock your first mystery reward.</div>';return;}for(let m=5;m<=earned*5;m+=5){const claimed=claimedMilestones.includes(m);const row=document.createElement('div');row.className='reward-row';row.innerHTML='<span class="reward-icon">'+(claimed?'🎁':'🎁')+'</span><div class="reward-info"><b>LEVEL '+m+' MILESTONE</b><small>'+(claimed?'REWARD CLAIMED':'MYSTERY REWARD READY')+'</small></div><button '+(claimed?'disabled':'')+' data-claim="'+m+'">'+(claimed?'CLAIMED':'CLAIM')+'</button>';list.appendChild(row);}list.querySelectorAll('[data-claim]').forEach(b=>b.addEventListener('click',()=>{const milestone=Number(b.dataset.claim);if(claimedMilestones.includes(milestone))return;const prize=Math.random()<.5?'coins':'diamond';if(prize==='coins'){walletCoins+=5;localStorage.setItem('flipWorldCoins',String(walletCoins));}else{walletDiamonds+=1;localStorage.setItem('flipWorldDiamonds',String(walletDiamonds));}claimedMilestones.push(milestone);localStorage.setItem('flipWorldClaimedRewards',JSON.stringify(claimedMilestones));updateWallet();renderRewards();window.FlipCloud?.saveGame?.();const msg=prize==='coins'?'+5 COINS ADDED!':'+1 PINK DIAMOND ADDED!';$('claimNotice').textContent=msg;}));}
const introWait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function playOpening(){
 const returningFromGoogle=sessionStorage.getItem('flipWorldSkipIntroAfterGoogle')==='1';
 if(returningFromGoogle){
  sessionStorage.removeItem('flipWorldSkipIntroAfterGoogle');
  $('logoIntro').classList.add('hidden');$('titleIntro').classList.add('hidden');
  $('loginScreen').classList.add('hidden');$('homeScreen').classList.add('hidden');
  window.flipWorldOpeningDone=true;
  if(window.FlipAuthUI?.refresh)window.FlipAuthUI.refresh();else showFront('loginScreen');
  return;
 }
 $('logoIntro').classList.remove('hidden');$('titleIntro').classList.add('hidden');
 $('loginScreen').classList.add('hidden');$('homeScreen').classList.add('hidden');
 await introWait(2000);$('logoIntro').classList.add('hidden');$('titleIntro').classList.remove('hidden');
 await introWait(3000);$('titleIntro').classList.add('hidden');window.flipWorldOpeningDone=true;
 if(window.FlipAuthUI?.refresh)window.FlipAuthUI.refresh();else showFront('loginScreen');
}

window.addEventListener('flipworld:profile',event=>{const p=event.detail?.profile;if(!p)return;completed=Math.max(completed,Number(p.completedLevels)||0);walletCoins=Math.max(walletCoins,Number(p.walletCoins)||0);walletDiamonds=Math.max(walletDiamonds,Number(p.walletDiamonds)||0);claimedMilestones=[...new Set([...claimedMilestones,...(Array.isArray(p.claimedMilestones)?p.claimedMilestones:[])])];localStorage.setItem('flipWorldCompleted',String(completed));localStorage.setItem('flipWorldCoins',String(walletCoins));localStorage.setItem('flipWorldDiamonds',String(walletDiamonds));localStorage.setItem('flipWorldClaimedRewards',JSON.stringify(claimedMilestones));localStorage.setItem('flipWorldOwnedCharacters',JSON.stringify(p.ownedCharacters||['Alwin']));localStorage.setItem('flipWorldEquippedCharacter',p.equippedCharacter||'Alwin');chosenCharacter=p.equippedCharacter||'Alwin';refreshHeroes();unlocked=Math.max(1,Math.min(MAX,completed+1));$('progressFill').style.width=(completed/120*100)+'%';$('progressText').textContent=completed+' / 120';updateWallet();renderRewards();window.FlipCloud?.saveGame?.();});
makeLevel(1);resize();updateWallet();renderRewards();
playOpening();$('progressFill').style.width=(completed/120*100)+'%';$('progressText').textContent=completed+' / 120';
})();
