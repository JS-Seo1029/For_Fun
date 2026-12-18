import {BOT_DIFFICULTIES,DEFAULT_DIFFICULTY,Game,W,H,ESCAPE_LIMIT,ESCAPE_TAPS,MOUNTS,moveInterval,waterActive} from './engine.js';
import {Network} from './network.js';
import {CHARACTERS,drawCharacter,MovementTrack,WalkEffects} from './characters.js';
import {DEFAULT_MAP,MAPS,terrainAt} from './maps.js';
const canvas=document.querySelector('#game'),ctx=canvas.getContext('2d'),g=new Game(),S=60,colors=['#42cdb0','#f2a864','#ed87a9','#8c9fea'];
const board=document.createElement('canvas');
board.width=canvas.width;board.height=canvas.height;
const boardCtx=board.getContext('2d');let paintedBoard='';
const $=s=>document.querySelector(s);let keys=new Set(),paused=false,sound=false,audio,last=0,renderDt=.016;
let room=null,positions=new Map(),tapDirection=null,nextLocalStep=0;
const names=CHARACTERS.map(c=>c.name);
function setText(node,value){if(node.textContent!==value)node.textContent=value;}
const effects=new WalkEffects(),motionQuery=matchMedia('(prefers-reduced-motion: reduce)');
let portraitId=-1;
function portrait(id){if(portraitId===id)return;portraitId=id;const avatar=$('.avatar');avatar.replaceChildren();avatar.style.background='transparent';const icon=document.createElement('canvas');icon.width=112;icon.height=128;icon.style.cssText='width:56px;height:64px;margin:-8px -4px;';icon.setAttribute('aria-label',CHARACTERS[id].description);avatar.append(icon);drawCharacter(icon.getContext('2d'),id,56,74,{scale:1.7});}
portrait(0);
const net=new Network(receive,message=>$('#room-status').textContent=message);
const me=()=>g.players[net.token?net.id:0];
const skin=p=>p.character??p.id;
let selected=0,choosing=false;
let soloMap=DEFAULT_MAP,choosingMap=false,soloDifficulty=DEFAULT_DIFFICULTY,choosingDifficulty=false;
try{const saved=Number(localStorage.getItem('bubble-character'));if(Number.isInteger(saved)&&saved>=0&&saved<4)selected=saved;}catch{}
function remember(){try{localStorage.setItem('bubble-character',String(selected));}catch{}}
function applySolo(){const order=[selected,...[0,1,2,3].filter(id=>id!==selected)];g.players.forEach((p,i)=>p.character=order[i]);}
function choiceUI(){
 const locked=g.state==='playing';
 const members=room?.members??[];
 const myChoice=members.find(m=>m.id===net.id)?.character??skin(me());
 const occupied=new Set(members.filter(m=>m.id!==net.id).map(m=>m.character));
 for(const b of document.querySelectorAll('.character-option')){
   const id=Number(b.dataset.character),taken=occupied.has(id);
   b.disabled=locked||choosing||taken;
   b.setAttribute('aria-pressed',String(id===myChoice));
   b.querySelector('small').textContent=taken?'다른 플레이어가 선택함':CHARACTERS[id].description;
 }
 const c=CHARACTERS[myChoice];$('#choice-hint').textContent=c.name+(locked?' · 경기 중에는 변경할 수 없어요.':' · 경기 시작 전에 골라주세요.');
 $('.profile h2').textContent=c.name;$('.profile p').textContent=c.description;portrait(myChoice);
 $('.arena-bottom>span:first-child').innerHTML='● YOU <b>'+c.name+(net.token?' · P'+(me().id+1):'')+'</b>';
}
for(let id=0;id<4;id++){
 const b=document.createElement('button');b.type='button';b.className='character-option';b.dataset.character=id;b.setAttribute('aria-pressed','false');
 const icon=document.createElement('canvas');icon.width=96;icon.height=116;drawCharacter(icon.getContext('2d'),id,48,70,{scale:1.5});icon.setAttribute('aria-hidden','true');b.append(icon);
 const label=document.createElement('span');label.innerHTML='<b>'+CHARACTERS[id].name+'</b><small>'+CHARACTERS[id].description+'</small>';b.append(label);
 b.onclick=async()=>{if(g.state==='playing'||choosing)return;choosing=true;choiceUI();try{if(net.token)await net.request('character',{character:id});selected=id;remember();if(!net.token)applySolo();}catch(e){$('#room-status').textContent=e.message;}finally{choosing=false;choiceUI();}};
 $('#character-options').append(b);
}
applySolo();choiceUI();
const mapSelect=$('#map-select');
const difficultySelect=$('#difficulty-select');
for(const [id,difficulty] of Object.entries(BOT_DIFFICULTIES))difficultySelect.add(new Option(difficulty.name,id));
for(const [id,map] of Object.entries(MAPS)){
 mapSelect.add(new Option(map.name,id));
 const name=document.createElement('dt'),description=document.createElement('dd');
 name.textContent=map.name;description.textContent=map.feature;
 $('#all-map-features').append(name,description);
}
function mapUI(){
 const active=MAPS[g.mapId];
 $('.canvas-wrap').style.backgroundColor=active.palette[7];
 $('#arena-map').textContent=active.label;
 if(choosingMap)return;
 mapSelect.value=room?.mapId??soloMap;
 mapSelect.disabled=g.state==='playing'||!!net.token&&room?.host!==net.id;
 const feature=MAPS[mapSelect.value].feature;
 const mapFeature=$('#map-feature');
 if(mapFeature.textContent!==feature)mapFeature.textContent=feature;
}
function difficultyUI(){
 if(choosingDifficulty)return;
 difficultySelect.value=net.token?g.difficulty:soloDifficulty;
 difficultySelect.disabled=g.state==='playing'||!!net.token&&room?.host!==net.id;
}
difficultySelect.onchange=async()=>{
 const id=difficultySelect.value;
 if(!net.token){soloDifficulty=id;g.difficulty=id;return;}
 choosingDifficulty=true;difficultySelect.disabled=true;
 try{await net.request('difficulty',{difficulty:id});}
 catch(e){$('#room-status').textContent=e.message;}
 finally{choosingDifficulty=false;difficultyUI();}
};
mapSelect.onchange=async()=>{
 const id=mapSelect.value;
 if(net.token){
   choosingMap=true;mapSelect.disabled=true;
   try{await net.request('map',{mapId:id});}
   catch(e){$('#room-status').textContent=e.message;}
   finally{choosingMap=false;}
 }else{
   soloMap=id;
   if(g.state==='ready'){g.reset(soloMap);applySolo();positions.clear();effects.clear();}
 }
 mapUI();
};
mapUI();difficultyUI();
function tone(type){if(!sound)return;try{audio??=new AudioContext();audio.resume();const o=audio.createOscillator(),v=audio.createGain();o.connect(v);v.connect(audio.destination);o.frequency.setValueAtTime(type==='pop'?540:type==='splash'?160:type==='item'?780:360,audio.currentTime);o.frequency.exponentialRampToValueAtTime(80,audio.currentTime+.15);v.gain.setValueAtTime(.045,audio.currentTime);v.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.18);o.start();o.stop(audio.currentTime+.19);}catch{}}
let shuffleBuffer,lastShuffle=-Infinity;
function shuffle(now){
 if(!sound)return;
 try{
   if(now-lastShuffle<92)return;
   lastShuffle=now;audio??=new AudioContext();
   if(audio.state==='suspended')audio.resume();
   if(!shuffleBuffer){
     shuffleBuffer=audio.createBuffer(1,Math.ceil(audio.sampleRate*.085),audio.sampleRate);
     const samples=shuffleBuffer.getChannelData(0);
     for(let pulse=0;pulse<3;pulse++){
       const offset=Math.floor(audio.sampleRate*pulse*.025),length=Math.floor(audio.sampleRate*.033);
       for(let i=0;i<length&&offset+i<samples.length;i++){
         const t=i/length,envelope=Math.min(1,t*12)*(1-t)**2;
         samples[offset+i]+=(Math.random()*2-1)*envelope*(1-pulse*.17);
       }
     }
   }
   const src=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
   const at=audio.currentTime;
   src.buffer=shuffleBuffer;filter.type='bandpass';filter.Q.value=.75;
   filter.frequency.setValueAtTime(2700,at);filter.frequency.exponentialRampToValueAtTime(1150,at+.085);
   gain.gain.value=.054;
   src.connect(filter);filter.connect(gain);gain.connect(audio.destination);src.start();
 }catch{}
}
function round(x,y,w,h,r,fill,stroke,surface=ctx){surface.beginPath();surface.roundRect(x,y,w,h,r);surface.fillStyle=fill;surface.fill();if(stroke){surface.strokeStyle=stroke;surface.lineWidth=2;surface.stroke();}}
function circle(x,y,r,c,surface=ctx){surface.beginPath();surface.arc(x,y,r,0,Math.PI*2);surface.fillStyle=c;surface.fill();}
function drawMount(type,x,y,scale=1,dir=[1,0]){
 ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
 const [dx,dy]=dir;
 if(type==='tank'){
   ctx.rotate(Math.atan2(dy,dx));
   round(-24,-17,47,11,5,'#284747');round(-24,6,47,11,5,'#284747');
   round(-20,-12,36,24,8,'#457e84','#315e65');
   round(3,-4,24,8,4,'#85d7d6','#315e65');
   round(-11,-10,22,20,6,'#a9e1c9','#315e65');circle(-5,-3,3,'#f9e5a6');
 }else if(dy){
   const turtle=type==='turtle',front=dy>0;
   const coat=turtle?'#66b290':'#e7a263',head=turtle?'#8ed1a5':'#f3b476';
   for(const footX of [-11,11])for(const footY of [-11,11])circle(footX,footY,5,coat);
   const headY=front?14:-17;
   if(!front){
     circle(0,headY,9,head);
     if(!turtle){circle(-7,headY-6,4,'#bc764d');circle(7,headY-6,4,'#bc764d');}
   }
   round(-13,-14,26,29,10,turtle?'#419478':coat,turtle?'#265f54':'#9d5a3b');
   if(turtle)round(-8,-9,16,19,6,'#9acc96','#397f69');
   else for(const stripe of [-8,0,8])round(-12,stripe,6,3,1,'#61453b');
   if(front){
     if(!turtle){circle(-8,headY-6,4,'#bc764d');circle(8,headY-6,4,'#bc764d');}
     circle(0,headY,9,head);circle(-3.5,headY-2,1.4,'#243f36');circle(3.5,headY-2,1.4,'#243f36');
     if(!turtle)round(-5,headY+1,10,5,2,'#fff1d4');
   }else round(-2,11,4,turtle?7:11,2,coat);
 }else if(type==='turtle'){
   if(dx<0)ctx.scale(-1,1);
   for(const dx of [-14,10])for(const dy of [-9,10])circle(dx,dy,6,'#66b290');
   round(-24,-4,9,8,4,'#66b290');circle(20,-1,9,'#8ed1a5');circle(24,-3,1.7,'#243f36');
   round(-20,-14,35,28,12,'#419478','#265f54');round(-15,-11,25,19,8,'#72bb8d','#397f69');
   round(-9,-8,13,13,5,'#9acc96','#397f69');
 }else{
   if(dx<0)ctx.scale(-1,1);
   round(-24,0,13,6,3,'#c47743');round(-18,-10,34,24,8,'#e7a263','#9d5a3b');
   round(-16,10,11,7,3,'#f0bd86');round(7,10,11,7,3,'#f0bd86');
   circle(12,-13,5,'#bc764d');circle(25,-12,5,'#bc764d');circle(19,-5,12,'#f3b476');
   round(14,-4,16,8,4,'#fff1d4');circle(25,-4,2,'#693d37');circle(21,-9,1.7,'#54382e');
   round(-12,-10,4,10,2,'#61453b');round(-4,-11,4,12,2,'#61453b');
 }
 ctx.restore();
}
function drawTerrain(effect){
 if(!effect||!effect.warning&&!effect.active)return;
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
   if(g.map[y][x]!==0)continue;
   const X=x*S,Y=y*S;
   if(effect.terrain==='rain'){
     if(y===effect.row)round(X+4,Y+4,52,52,8,effect.active?'#a9b6ec8c':'#d1a1f387','#735bb6');
   }else if((x+y)%2===1){
     const [dx,dy]=effect.direction;
     ctx.save();ctx.translate(X+30,Y+30);ctx.rotate(Math.atan2(dy,dx));
     ctx.strokeStyle=effect.active?'#218eab':'#468fa0a8';ctx.lineWidth=4;
     ctx.beginPath();ctx.moveTo(-14,0);ctx.lineTo(13,0);ctx.moveTo(4,-8);ctx.lineTo(13,0);ctx.lineTo(4,8);ctx.stroke();
     ctx.restore();
   }
 }
}
function drawBoard(){
 const key=g.mapId+g.map.map(row=>row.join('')).join('');
 if(key===paintedBoard)return;
 paintedBoard=key;
 const tile=(x,y,w,h,r,fill,stroke)=>round(x,y,w,h,r,fill,stroke,boardCtx);
 const [floor,lightFloor,grass,wallShadow,wall,wallTop,wallDetail]=MAPS[g.mapId].palette;
 boardCtx.clearRect(0,0,board.width,board.height);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const X=x*S,Y=y*S,t=g.map[y][x];
   tile(X+1,Y+1,58,58,5,(x+y)%2?lightFloor:floor);
   if(t===0){
     boardCtx.fillStyle=grass;boardCtx.fillRect(X+13,Y+44,3,5);boardCtx.fillRect(X+17,Y+42,3,7);
     if((x*7+y*3)%13===0){circle(X+42,Y+17,3,'#fffbed',boardCtx);circle(X+42,Y+17,1,'#e9bc65',boardCtx);}
   }else if(t===1){
     tile(X+3,Y+9,54,48,10,wallShadow);tile(X+3,Y+3,54,47,10,wall);tile(X+8,Y+5,44,17,7,wallTop);
     boardCtx.fillStyle=wallDetail;boardCtx.fillRect(X+29,Y+27,2,15);
   }else{
     tile(X+5,Y+9,50,47,7,'#b4814c');tile(X+5,Y+4,50,45,6,'#e0b876','#bc955b');tile(X+11,Y+10,38,31,3,'#eaca8c','#cda463');
     boardCtx.strokeStyle='#c29a61';boardCtx.lineWidth=4;boardCtx.beginPath();
     boardCtx.moveTo(X+12,Y+12);boardCtx.lineTo(X+48,Y+40);boardCtx.moveTo(X+48,Y+12);boardCtx.lineTo(X+12,Y+40);boardCtx.stroke();
   }
 }
}
function draw(){
 drawBoard();ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(board,0,0);
 if(g.state==='playing')drawTerrain(terrainAt(g.mapId,g.time));
 for(const i of g.items){
   const x=i.x*S+30,y=i.y*S+30;
   if(Object.hasOwn(MOUNTS,i.type)){round(x-23,y-19,46,38,10,'#fffbea','#529382');drawMount(i.type,x,y,.72);continue;}
   round(x-18,y-18,36,36,10,['#e7faff','#ffeaf1','#fff1c5'][i.type],'#ffffff');ctx.fillStyle=['#49accd','#e58aa5','#dbab32'][i.type];ctx.font='bold 28px sans-serif';ctx.textAlign='center';ctx.fillText(['●','✦','ϟ'][i.type],x,y+10);
 }
 for(const b of g.bombs){
   const flying=b.flight?.landsAt>g.time;
   if(flying){
     const flight=b.flight,t=(g.time-flight.from)/(flight.landsAt-flight.from);
     const x=(flight.x+(b.x-flight.x)*t)*S+30,y=(flight.y+(b.y-flight.y)*t)*S+30;
     circle(x,y,7,'#1a657c3b');circle(x,y-Math.sin(t*Math.PI)*25,13,'#35b9dc');circle(x-4,y-Math.sin(t*Math.PI)*25-4,3,'#caf9ff');
     continue;
   }
   const x=b.x*S+30,y=b.y*S+33,r=19+Math.sin((g.time-b.at)*10)*1.6;ctx.fillStyle='#305b5425';ctx.beginPath();ctx.ellipse(x,y+19,21,7,0,0,7);ctx.fill();const grad=ctx.createRadialGradient(x-7,y-9,1,x,y,r);grad.addColorStop(0,'#bcf4ff');grad.addColorStop(.4,'#65d8f0');grad.addColorStop(1,b.at-g.time<.7?'#408edb':'#24aaca');circle(x,y,r,grad);circle(x-7,y-9,5,'#ffffffaa');round(x-4,y-25,8,7,3,'#268cb0');
 }
 for(const f of g.flames){
   if(!waterActive(f,g.time))continue;
   const x=f.x*S,y=f.y*S;
   round(x+2,y+12,56,36,15,'#58c9eddb');round(x+12,y+2,36,56,15,'#72e4f4eb');
   circle(x+20,y+21,5,'#d3fcff');circle(x+43,y+38,3,'white');
 }
 const active=g.state==='playing'&&!paused;
 const animDt=active?renderDt:0,reduced=motionQuery.matches;
 if(reduced)effects.clear();
 effects.draw(ctx,animDt);
 const player=me(),displayPlayers=g.players.map(p=>p===player&&net.token?net.predictedPlayer(g,p):p);
 for(const p of displayPlayers.sort((a,b)=>a.y-b.y)){
   if(!p.alive){
     if(p.eliminatedBy!=null&&!reduced){
       const v=positions.get(p.id)??{x:p.x,y:p.y};
       v.popAt??=last;positions.set(p.id,v);
       const progress=(last-v.popAt)/350;
       if(progress<1){
         ctx.globalAlpha=1-progress;
         ctx.strokeStyle='#a6edfa';ctx.lineWidth=4;ctx.beginPath();
         ctx.arc(v.x*S+30,v.y*S+24,18+24*progress,0,Math.PI*2);ctx.stroke();
         ctx.globalAlpha=1;
       }
     }
     continue;
   }
   const v=positions.get(p.id)??new MovementTrack(p.x,p.y);
   if(p.trapped||!active&&!paused)v.snap(p.x,p.y);
   else if(active)v.aim(p.x,p.y);
   const traveled=v.advance(animDt/moveInterval(p)*(v.points.length>1?1.18:1)),moving=traveled>.0001;
   const local=p.id===player.id;
   if(moving){
     v.idle=0;v.phase+=traveled*Math.PI*2;v.dust+=traveled;v.foot+=traveled;
     if(v.foot>=.62){if(local&&!p.mount)shuffle(last);v.foot%=.62;}
     const spacing=local ? .25 : .42;
     if(v.dust>=spacing){if(!reduced)effects.emit(v.x*S+30,v.y*S+30,v.dx,v.dy,CHARACTERS[skin(p)].color,v.phase,local);v.dust%=spacing;}
   }else if(active&&(v.idle+=animDt)>.12){v.phase=0;v.dust=0;v.foot=.28;}
   positions.set(p.id,v);
   const x=v.x*S+30,y=v.y*S+30;
   if(p.mount)drawMount(p.mount,x,y+9,.86,p.facing);
   const [faceX,faceY]=p.mount?p.facing:[v.dx,v.dy];
   drawCharacter(ctx,skin(p),x,y-(p.mount?10:0),{phase:v.phase,moving:moving&&!p.mount,dx:faceX,dy:faceY,reduced,scale:p.mount ? .83 : 1,alpha:p.ghost>g.time?.6:1});
   if(net.token){ctx.fillStyle=p.id===me().id?'#217b64':'#5b6a67';ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.fillText('P'+(p.id+1),x,y-50);}
   if(p.id===me().id){ctx.fillStyle='#247d6a';ctx.beginPath();ctx.moveTo(x-5,y-47);ctx.lineTo(x+5,y-47);ctx.lineTo(x,y-41);ctx.fill();}
   if(p.trapped){
     circle(x,y-6,32,'#99e9fa77');ctx.strokeStyle='#e1ffff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y-6,32,0,7);ctx.stroke();
     ctx.fillStyle='#215b73';ctx.font='bold 12px sans-serif';ctx.textAlign='center';
     const hint=p.id!==me().id?'갇힘!':p.escapes>=ESCAPE_LIMIT?'탈출 횟수 소진':`SPACE ${p.taps}/${ESCAPE_TAPS}`;
     ctx.fillText(hint,x,y-44);
   }
 }

}
function ui(){
 const p=me();
 setText($('#timer'),`${String(Math.floor(Math.ceil(g.left)/60)).padStart(2,'0')}:${String(Math.ceil(g.left%60)%60).padStart(2,'0')}`);
 setText($('#alive'),g.players.filter(p=>p.alive).length+' PLAYERS');
 for(const [id,val] of [['capacity',p.capacity],['range',p.range],['speed',p.speed]]){
   const stat=$('#'+id),value=String(val);
   if(stat.dataset.value!==value){
     stat.dataset.value=value;
     stat.innerHTML=value.padStart(2,'0')+' <small>/ '+(id==='range'?'08':'05')+'</small>';
   }
 }
 const effect=g.state==='playing'?terrainAt(g.mapId,g.time):null;
 const terrainStatus=$('#terrain-status');
 terrainStatus.hidden=!effect;
 if(effect){
   const [dx,dy]=effect.direction,target=dx===1?'오른쪽':dx===-1?'왼쪽':dy===1?'아래':'위';
   const name=effect.terrain==='current'?`${target}으로 흐르는 물살`:`달빛 소나기 · ${effect.row}번째 줄`;
   const status=`${name} · ${effect.active?'발동 중':Math.ceil(effect.remaining)+'초 후'}`;
   if(terrainStatus.textContent!==status)terrainStatus.textContent=status;
   terrainStatus.classList.toggle('warning',effect.warning||effect.active);
 }
 const mountStatus=$('#mount-status');
 const mount=p.mount&&p.alive?`${MOUNTS[p.mount].name} 탑승 · 피격 1회 보호${p.mount==='tank'?' · 방향 입력 후 SPACE로 발사':''}`:'탑승 중인 탈것 없음';
 if(mountStatus.textContent!==mount)mountStatus.textContent=mount;
 const remaining=ESCAPE_LIMIT-p.escapes;
 const escapes=p.eliminatedBy!=null
   ?`${names[skin(g.players[p.eliminatedBy])]}에게 물방울이 터져 탈락했어요.`
   :`남은 탈출 횟수 ${remaining}회`;
 if($('#escape-status').textContent!==escapes)$('#escape-status').textContent=escapes;
 const touch=$('.mobile-controls .primary');
 const touchLabel=p.alive&&p.trapped&&remaining>0?'탈출 ↗':p.mount==='tank'?'발사 ●':'물풍선 ●';
 if(touch.textContent!==touchLabel)touch.textContent=touchLabel;
}
const pauseActions=$('#pause-actions');
const restartDialog=$('#restart-dialog');
function readySolo(){
 paused=false;clearKeys();positions.clear();effects.clear();
 g.multiplayer=false;g.humans=undefined;g.difficulty=soloDifficulty;g.reset(soloMap);applySolo();choiceUI();mapUI();difficultyUI();
 $('#overlay').hidden=false;$('#overlay-title').textContent='준비됐나요?';
 $('#overlay-copy').textContent='맵을 고르고 새 경기를 시작하세요.';
 $('#pause').textContent='일시정지 Ⅱ';$('#start').disabled=false;$('#start').textContent='게임 시작 ↗';
 pauseActions.hidden=true;ui();
}
function start(){if(choosingMap||choosing||choosingDifficulty)return;if(net.token){net.request('start').catch(e=>$('#room-status').textContent=e.message);return;}g.difficulty=soloDifficulty;g.start(soloMap);applySolo();choiceUI();mapUI();difficultyUI();positions.clear();effects.clear();paused=false;clearKeys();$('#pause').textContent='일시정지 Ⅱ';$('#overlay').hidden=true;pauseActions.hidden=true;canvas.focus();ui();}
function pause(){
 if(net.token||g.state!=='playing')return;
 paused=!paused;clearKeys();$('#pause').textContent=paused?'계속하기 ▷':'일시정지 Ⅱ';
 $('#overlay').hidden=!paused;pauseActions.hidden=!paused;
 if(paused){
   $('#overlay-title').textContent='잠깐 쉬어가요';$('#overlay-copy').textContent='이어서 하기, 맵 변경, 경기 종료 중에서 골라주세요.';
   $('#start').textContent='계속하기 ▷';
 }else canvas.focus();
}
function confirmSoloExit(action){
 if(!paused||net.token)return;
 const changeMap=action==='change',confirmButton=$('#confirm-match-exit');
 $('#restart-description').textContent=changeMap?'진행 중인 싱글 경기가 종료되고 맵 선택으로 돌아갑니다.':'진행 중인 싱글 경기가 종료되고 준비 화면으로 돌아갑니다.';
 confirmButton.textContent=changeMap?'경기 종료하고 맵 선택':'경기 그만하기';
 confirmButton.value=action;
 restartDialog.returnValue='cancel';restartDialog.showModal();
}
$('#pause-new-map').onclick=()=>confirmSoloExit('change');
$('#pause-quit').onclick=()=>confirmSoloExit('quit');
restartDialog.addEventListener('close',()=>{
 const action=restartDialog.returnValue;
 if(!paused||net.token||(action!=='change'&&action!=='quit'))return;
 readySolo();
 (action==='change'?mapSelect:$('#start')).focus();
});
$('#start').onclick=()=>{if(paused)pause();else start();};$('#restart').onclick=start;$('#pause').onclick=pause;$('#sound').onclick=()=>{sound=!sound;$('#sound').textContent='사운드 '+(sound?'ON':'OFF');$('#sound').setAttribute('aria-pressed',sound);if(sound)tone('item');};
const directions={ArrowUp:[0,-1],w:[0,-1],ArrowDown:[0,1],s:[0,1],ArrowLeft:[-1,0],a:[-1,0],ArrowRight:[1,0],d:[1,0]};
function direction(){return directions[[...keys].at(-1)]??null;}
function clearKeys(){keys.clear();tapDirection=null;}
function releaseKey(key){
 keys.delete(key);
}
function down(key,repeat=false){
 if(repeat)return;
 if(key==='p'){pause();return;}
 if(paused||g.state!=='playing')return;
 if(Object.hasOwn(directions,key)){
   keys.delete(key);keys.add(key);
   if(net.token){tapDirection=directions[key];moveOnline(performance.now());}
 }
 if(key===' '){
   if(net.token){moveOnline(performance.now());net.place(direction());}
   else g.place(me(),direction()??undefined);
 }
}
const keyName=e=>e.key.length===1?e.key.toLowerCase():e.key;
window.addEventListener('keydown',e=>{
 if(restartDialog.open||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;
 if(e.target.tagName==='BUTTON'&&(e.key===' '||e.key==='Enter'))return;
 const key=keyName(e);
 if(Object.hasOwn(directions,key)||key===' ')e.preventDefault();
 down(key,e.repeat);
});
window.addEventListener('keyup',e=>releaseKey(keyName(e)));
function loseFocus(){clearKeys();if(g.state==='playing'&&!paused&&!net.token)pause();}
window.addEventListener('blur',loseFocus);
document.addEventListener('visibilitychange',()=>{if(document.hidden)loseFocus();});
for(const b of document.querySelectorAll('[data-key]')){
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);down(b.dataset.key);};
 b.onpointerup=()=>releaseKey(b.dataset.key);
 b.onpointercancel=b.onlostpointercapture=()=>{if(keys.has(b.dataset.key)){releaseKey(b.dataset.key);tapDirection=null;}};
}
function moveOnline(now){
 const p=me();
 if(!p.alive||p.trapped){tapDirection=null;return;}
 const dir=tapDirection??direction();
 if(!dir||now<nextLocalStep)return;
 const predicted=net.predictedPlayer(g,p);
 if(!g.walkable(predicted.x+dir[0],predicted.y+dir[1])){tapDirection=null;return;}
 if(net.move(predicted,dir)){
   tapDirection=null;
   const lateness=now-nextLocalStep;
   nextLocalStep=now+moveInterval(p)*1000-(lateness<=24?lateness:0);
 }
}
function result(){
 const winner=net.token?g.winner:(g.won?0:null),won=winner===me().id;
 $('#overlay').hidden=false;$('#overlay-title').textContent=won?'정원의 챔피언!':'다시 한 번, 팡!';
 $('#overlay-copy').textContent=winner!==null?names[skin(g.players[winner])]+'의 승리! 다음 한 판에 도전하세요.':g.left===0?'시간 종료! 무승부예요.':me().eliminatedBy!=null?'상대가 물방울을 터뜨렸어요. 다시 도전해요!':'물방울에서 탈출하지 못했어요. 다시 도전해요!';
 $('#start').innerHTML=net.token?'다음 경기 시작 ↻':'다시 도전 ↻';
 $('#start').disabled=!!net.token&&room?.host!==net.id;choiceUI();mapUI();difficultyUI();
}
function receive(data){
 const previous=room,previousGame=previous?.game;
 const {game}=data;room=data;Object.assign(g,game);paused=false;
 const changedRound=!previous||previous.round!==data.round||previous.phase!==data.phase||previousGame.mapId!==game.mapId;
 const changedHost=previous?.host!==data.host;
 const changedMembers=!previous||previous.members.length!==data.members.length||data.members.some((m,i)=>
   m.id!==previous.members[i].id||m.character!==previous.members[i].character);
 setText($('#room-status'),`방 ${data.code} · ${data.members.length}/4명 · `+(data.phase==='lobby'?'방장이 시작하면 빈자리는 봇이 채워요.':data.phase==='ended'?'경기 종료 · 방장이 다음 경기를 시작할 수 있어요.':me().alive?'대결 중!':'탈락했어요. 남은 경기를 관전 중이에요.'));
 if(changedRound||changedMembers){
   setText($('.online'),'● ROOM '+data.code);
   setText($('.intro-note small'),`플레이어 ${data.members.length}명 · 봇 ${4-data.members.length}명 · 3분 서바이벌`);
   choiceUI();
 }
 if(changedRound||changedHost||previous.mapId!==data.mapId||previousGame.difficulty!==game.difficulty){
   $('#restart').disabled=data.phase==='playing'||data.host!==net.id;
   mapUI();difficultyUI();
 }
 if(changedRound){
   pauseActions.hidden=true;positions.clear();effects.clear();clearKeys();nextLocalStep=0;
   if(game.state==='playing')canvas.focus();
 }
 if(data.phase==='lobby'&&(changedRound||changedMembers||changedHost)){
   $('#overlay').hidden=false;$('#overlay-title').textContent='방 '+data.code;
   $('#overlay-copy').textContent=`${data.members.length}명 입장 · 빈자리는 봇이 함께해요. 방 코드를 친구에게 알려주세요.`;
   $('#start').textContent=data.host===net.id?'경기 시작 ↗':'방장의 시작을 기다리는 중';$('#start').disabled=data.host!==net.id;
 }else if(data.phase==='playing'&&changedRound){$('#overlay').hidden=true;$('#start').disabled=false;}
 else if(data.phase==='ended'&&(changedRound||changedHost))result();
 for(const e of g.events||[])tone(e);ui();
}
async function enter(code){
 $('#create-room').disabled=true;$('#join-form button').disabled=true;
 try{await net.join(code,selected,soloMap,soloDifficulty);mapUI();difficultyUI();$('#leave-room').hidden=false;$('#join-form').hidden=true;$('#create-room').hidden=true;$('#pause').disabled=true;$('#restart').textContent='다음 경기 ↻';clearKeys();positions.clear();effects.clear();}
 catch(e){$('#room-status').textContent=e.message;}
 finally{$('#create-room').disabled=false;$('#join-form button').disabled=false;}
}
$('#create-room').onclick=()=>enter();$('#join-form').onsubmit=e=>{e.preventDefault();enter($('#room-code').value);};
$('#leave-room').onclick=async()=>{
 await net.leave();room=null;
 $('#room-status').textContent='방 코드를 공유하고 최대 4명이 함께해요.';$('.online').textContent='● SOLO ARCADE';$('.intro-note small').textContent='나와 봇 3명 · 3분 서바이벌';
 $('#leave-room').hidden=true;$('#join-form').hidden=false;$('#create-room').hidden=false;$('#pause').disabled=false;$('#pause').textContent='일시정지 Ⅱ';$('#restart').textContent='새 게임 ↻';$('#restart').disabled=false;
 readySolo();
};
function frame(now){
 const elapsed=(now-last)/1000;last=now;renderDt=Math.min(elapsed,.1);
 if(g.state==='playing'&&!paused){
   if(net.token)moveOnline(now);
   else{
     const p=me();
     for(const key of [...keys].reverse()){const d=directions[key];if(d&&g.move(p,...d))break;}
     g.tick(Math.min(elapsed,.04));for(const e of g.events)tone(e);g.events=[];ui();if(g.state==='ended')result();
   }
 }
 draw();requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
