import {DEFAULT_MAP,MAPS,terrainAt,validMap} from './maps.js';

export const W=13,H=11,DIRS=[[0,-1],[1,0],[0,1],[-1,0]];
export const validDirection=dir=>Array.isArray(dir)&&dir.length===2&&DIRS.some(([x,y])=>dir[0]===x&&dir[1]===y);
export const MAX_PENDING_COMMANDS=16;
export const ESCAPE_LIMIT=2,ESCAPE_TAPS=6;
export const DEFAULT_TRAP_DURATION=2;
export const DEFAULT_DIFFICULTY='normal';
export const BOT_DIFFICULTIES={
 easy:{name:'쉬움',decisionDelay:.36,escapeInterval:0,escapeReaction:0,finishesRivals:false,anticipates:false},
 normal:{name:'보통',decisionDelay:.09,escapeInterval:.19,escapeReaction:.34,finishesRivals:true,anticipates:false},
 hard:{name:'어려움',decisionDelay:.05,escapeInterval:.14,escapeReaction:.22,finishesRivals:true,anticipates:true},
};
export const validDifficulty=id=>typeof id==='string'&&Object.hasOwn(BOT_DIFFICULTIES,id);
export const MOUNTS={
 turtle:{name:'거북이',pace:1.4},
 tiger:{name:'호랑이',pace:.73},
 tank:{name:'물풍선 탱크',pace:1},
};
export const moveInterval=p=>(.19-(p.speed-1)*.022)*(MOUNTS[p.mount]?.pace??1);
const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const cellKey=(x,y)=>`${x},${y}`;
export const waterActive=(flame,time)=>flame.until>time;

function shuffle(values,random){
 for(let i=values.length-1;i>0;i--){
   const j=Math.floor(random()*(i+1));
   [values[i],values[j]]=[values[j],values[i]];
 }
 return values;
}

export class Game {
 #crateLoot=new Map();
 constructor(random=Math.random){this.random=random;this.difficulty=DEFAULT_DIFFICULTY;this.reset();}
 reset(mapId=this.mapId){
 this.mapId=validMap(mapId)?mapId:DEFAULT_MAP;
 this.time=0;this.left=180;this.state='ready';this.bombs=[];this.flames=[];this.items=[];this.events=[];this.winner=null;
 const {crateCount,tankOnly,openSideLanes}=MAPS[this.mapId];
 this.map=Array.from({length:H},(_,y)=>Array.from({length:W},(_,x)=>
   x===0||y===0||x===W-1||y===H-1||x%2===0&&y%2===0?1:0));
 this.players=[[1,1],[11,9],[11,1],[1,9]].map(([x,y],id)=>({id,character:id,x,y,px:x,py:y,alive:true,trapped:0,taps:0,escapes:0,eliminatedBy:null,capacity:1,range:2,speed:1,next:0,think:0,ghost:false,mount:null,facing:[0,y===1?1:-1]}));
 const candidates=this.map.flatMap((row,y)=>row.flatMap((tile,x)=>{
   const cell={x,y};
   if(tile!==0||openSideLanes&&(x===1||x===W-2)||this.players.some(p=>distance(p,cell)<=1))return [];
   return [cell];
 }));
 const crates=shuffle(candidates,this.random).slice(0,crateCount);
 this.#crateLoot.clear();
 for(const {x,y} of crates){
   this.map[y][x]=2;
   if(this.random()<.55)this.#crateLoot.set(cellKey(x,y),Math.floor(this.random()*3));
 }
 const mounts=tankOnly?['tank','tank','tank','tank']:shuffle(['turtle','turtle','tiger','tiger'],this.random);
 const remaining=[...crates];
 for(const p of this.players){
   const nearest=Math.min(...remaining.map(crate=>distance(p,crate)));
   const index=remaining.findIndex(crate=>distance(p,crate)<=nearest+2);
   const [crate]=remaining.splice(index,1);
   if(crate)this.#crateLoot.set(cellKey(crate.x,crate.y),mounts[p.id]);
 }
 }
 start(mapId){this.reset(mapId);this.state='playing';}
 bombAt(x,y,grounded=false){return this.bombs.find(b=>b.x===x&&b.y===y&&(!grounded||!(b.flight?.landsAt>this.time)));}
 walkable(x,y){return this.map[y]?.[x]===0&&!this.bombAt(x,y,true);}
 move(p,dx,dy){
   if(this.state!=='playing'||!p.alive||p.trapped)return false;
   if(p.mount==='tank'&&(p.facing[0]!==dx||p.facing[1]!==dy))p.facing=[dx,dy];
   if(this.time<p.next||!this.walkable(p.x+dx,p.y+dy))return false;
   if(p.facing[0]!==dx||p.facing[1]!==dy)p.facing=[dx,dy];
   p.x+=dx;p.y+=dy;this.collect(p);p.next=this.time+moveInterval(p);return true;
 }
 collect(p){
   const i=this.items.findIndex(item=>item.x===p.x&&item.y===p.y&&(!p.mount||!Object.hasOwn(MOUNTS,item.type)));
   if(i<0)return;
   const item=this.items.splice(i,1)[0];
   if(Object.hasOwn(MOUNTS,item.type)){p.mount=item.type;this.events.push('mount');return;}
   const key=['capacity','range','speed'][item.type];
   p[key]=Math.min(key==='range'?8:5,p[key]+1);this.events.push('item');
 }
 protect(p){
   p.ghost=this.time+.8;
   for(const f of this.flames)if(f.x===p.x&&f.y===p.y)p.ghost=Math.max(p.ghost,f.until);
 }
 plannedBomb(p,aim=p.facing){
   let {x,y}=p,flight;
   if(p.mount==='tank'){
     const [dx,dy]=aim;
     if(!DIRS.some(([ax,ay])=>ax===dx&&ay===dy))return null;
     while(this.map[y+dy]?.[x+dx]===0&&!this.bombAt(x+dx,y+dy)){
       x+=dx;y+=dy;
     }
     if(x===p.x&&y===p.y)return null;
     flight={x:p.x,y:p.y,from:this.time,landsAt:this.time+.08*distance(p,{x,y})};
   }else if(this.bombAt(x,y))return null;
   const bomb={x,y,owner:p.id,range:p.range,at:(flight?.landsAt??this.time)+2};
   if(flight)bomb.flight=flight;
   return bomb;
 }
 place(p,aim){
   if(this.state!=='playing'||!p.alive)return false;
   if(p.trapped){
     if(p.escapes<ESCAPE_LIMIT&&++p.taps>=ESCAPE_TAPS){
       p.escapes++;p.trapped=0;this.protect(p);
       this.events.push('escape');
     }
     return false;
   }
   if(this.bombs.filter(b=>b.owner===p.id).length>=p.capacity)return false;
   const bomb=this.plannedBomb(p,aim);
   if(!bomb)return false;
   if(p.mount==='tank'&&aim)p.facing=aim;
   this.bombs.push(bomb);this.events.push(bomb.flight?'launch':'place');return true;
 }
 blast(b){const cells=[[b.x,b.y]];for(const [dx,dy] of DIRS)for(let n=1;n<=b.range;n++){const x=b.x+dx*n,y=b.y+dy*n,t=this.map[y]?.[x];if(t===undefined||t===1)break;cells.push([x,y]);if(t===2||this.bombAt(x,y,true))break;}return cells;}
 explode(b){if(!this.bombs.includes(b))return;const cells=this.blast(b);this.bombs.splice(this.bombs.indexOf(b),1);this.events.push('splash');
 const duration=.62;
 for(const [x,y]of cells){
   this.flames.push({x,y,until:this.time+duration});
   const chain=this.bombAt(x,y,true);if(chain)this.explode(chain);
   if(this.map[y][x]===2){
     this.map[y][x]=0;
     const key=cellKey(x,y),type=this.#crateLoot.get(key);
     if(this.#crateLoot.delete(key))this.items.push({x,y,type,safe:this.time+duration+.03});
   }
   else this.items=this.items.filter(i=>i.x!==x||i.y!==y||i.safe>this.time);
 }
 }
 danger(){
   const set=new Set(this.flames.map(f=>`${f.x},${f.y}`));
   for(const b of this.bombs)for(const [x,y]of this.blast(b))set.add(`${x},${y}`);
   const effect=terrainAt(this.mapId,this.time);
   if(effect?.terrain==='rain'&&effect.warning)for(let x=1;x<W-1;x++)set.add(`${x},${effect.row}`);
   return set;
 }
 route(p,danger,goal,crossDanger=false){
   const queue=[{x:p.x,y:p.y,first:null}],seen=new Set([cellKey(p.x,p.y)]);
   const burning=crossDanger?new Set(this.flames.map(f=>cellKey(f.x,f.y))):null;
   for(const c of queue){
     if(c.first&&goal(c))return c.first;
     for(const dir of DIRS){
       const [dx,dy]=dir,x=c.x+dx,y=c.y+dy,key=cellKey(x,y);
       if(!this.walkable(x,y)||seen.has(key)||(burning??danger).has(key))continue;
       seen.add(key);queue.push({x,y,first:c.first??dir});
     }
   }
   return null;
 }
 escape(p,danger){return this.route(p,danger,c=>!danger.has(cellKey(c.x,c.y)),true);}
 bot(p){
   if(!p.alive||this.time<p.think)return;
   const rules=BOT_DIFFICULTIES[this.difficulty];
   if(p.trapped){
     if(!rules.escapeInterval||p.escapes>=ESCAPE_LIMIT)return;
     p.think=this.time+rules.escapeInterval;
     this.place(p);
     return;
   }
   if(this.time<p.next)return;
   p.think=this.time+rules.decisionDelay;
   const danger=this.danger(),here=cellKey(p.x,p.y);
   if(danger.has(here)){
     const dir=this.escape(p,danger);
     if(dir)this.move(p,...dir);
     return;
   }
   const rivals=this.players.filter(other=>other!==p&&other.alive);
   const trapped=rules.finishesRivals?rivals.filter(other=>other.trapped):[];
   const finishing=trapped.length?this.route(p,danger,c=>trapped.some(other=>distance(c,other)===0)):null;
   if(finishing){this.move(p,...finishing);return;}
   let shot=null;
   if(this.bombs.filter(b=>b.owner===p.id).length<p.capacity){
     const directions=p.mount==='tank'?DIRS:[p.facing];
     for(const aim of directions){
       const planned=this.plannedBomb(p,aim);
       if(!planned)continue;
       const cells=this.blast(planned);
       const blast=new Set(cells.map(([x,y])=>cellKey(x,y)));
       const score=cells.filter(([x,y])=>this.map[y][x]===2).length
         +rivals.reduce((total,other)=>{
           if(other.trapped)return total;
           if(blast.has(cellKey(other.x,other.y)))return total+3;
           const [dx,dy]=other.facing,x=other.x+dx,y=other.y+dy;
           return total+(rules.anticipates&&this.walkable(x,y)&&blast.has(cellKey(x,y))?2:0);
         },0);
       if(score<=(shot?.score??0))continue;
       const away=blast.has(here)?this.escape(p,new Set([...danger,...blast])):null;
       if(!blast.has(here)||away)shot={aim,away,score};
     }
   }
   const wanted=this.items.filter(i=>!p.mount||!Object.hasOwn(MOUNTS,i.type));
   const supplies=wanted.length?this.route(p,danger,c=>wanted.some(i=>distance(c,i)===0)):null;
   if(shot&&(shot.score>=(rules.anticipates?2:3)||!supplies)&&this.place(p,shot.aim)){
     if(shot.away)this.move(p,...shot.away);
     return;
   }
   const direction=supplies
     ??this.route(p,danger,c=>rivals.some(other=>distance(c,other)===0))
     ??this.route(p,danger,c=>DIRS.some(([dx,dy])=>this.map[c.y+dy]?.[c.x+dx]===2));
   if(direction)this.move(p,...direction);
 }
 applyTerrain(previous){
   const interval=MAPS[this.mapId].interval;
   if(!interval)return;
   const cycle=Math.floor(this.time/interval);
   if(Math.floor(previous/interval)===cycle)return;
   const effect=terrainAt(this.mapId,cycle*interval);
   this.events.push(effect.terrain);
   if(effect.terrain==='current'){
     const [dx,dy]=effect.direction;
     const grounds=this.bombs.filter(b=>!(b.flight?.landsAt>this.time));
     grounds.sort((a,b)=>(b.x-a.x)*dx+(b.y-a.y)*dy);
     const shifted=new Map();
     for(const bomb of grounds){
       const x=bomb.x+dx,y=bomb.y+dy;
       if(this.map[y]?.[x]!==0||this.bombAt(x,y))continue;
       shifted.set(cellKey(bomb.x,bomb.y),bomb);
       bomb.x=x;bomb.y=y;
     }
     for(const p of this.players){
       const x=p.x+dx,y=p.y+dy;
       if(!p.alive||p.trapped||this.map[y]?.[x]!==0)continue;
       const bomb=this.bombAt(x,y,true);
       if(bomb&&bomb!==shifted.get(cellKey(p.x,p.y)))continue;
       p.x=x;p.y=y;p.facing=effect.direction;this.collect(p);
     }
     for(const bomb of shifted.values())if(this.flames.some(f=>f.x===bomb.x&&f.y===bomb.y))this.explode(bomb);
     return;
   }
   for(let x=1;x<W-1;x++){
     const y=effect.row;
     if(this.map[y][x]!==0)continue;
     this.flames.push({x,y,until:this.time+.62});
     const bomb=this.bombAt(x,y,true);if(bomb)this.explode(bomb);
   }
 }
 hit(p){
   if(!p.alive||p.trapped||p.ghost>this.time||!this.flames.some(f=>f.x===p.x&&f.y===p.y&&waterActive(f,this.time)))return;
   if(p.mount){p.mount=null;this.protect(p);this.events.push('dismount');return;}
   p.trapped=this.time+DEFAULT_TRAP_DURATION;p.taps=0;
   p.think=this.time+BOT_DIFFICULTIES[this.difficulty].escapeReaction;
   this.events.push('trap');
 }
 tick(dt){
 if(this.state!=='playing')return;
 const previous=this.time;this.time+=dt;this.left=Math.max(0,180-this.time);
 this.flames=this.flames.filter(f=>waterActive(f,this.time));
 for(const b of [...this.bombs]){
   const landed=b.flight&&previous<b.flight.landsAt&&this.time>=b.flight.landsAt;
   if(b.at<=this.time||landed&&this.flames.some(f=>f.x===b.x&&f.y===b.y))this.explode(b);
 }
 this.applyTerrain(previous);
 for(const p of this.players){
   if(!p.alive)continue;
   if(p.trapped&&this.time>=p.trapped){p.alive=false;this.events.push('out');continue;}
   this.hit(p);
 }
 for(const p of this.players)if(this.humans ? !this.humans.has(p.id) : p.id)this.bot(p);
 for(const p of this.players)this.hit(p);
 for(const target of this.players){
   if(!target.alive||!target.trapped)continue;
   const attacker=this.players.find(p=>p.alive&&!p.trapped&&distance(p,target)===0);
   if(!attacker)continue;
   target.alive=false;target.trapped=0;target.eliminatedBy=attacker.id;
   this.events.push('pop');
 }
 const alive=this.players.filter(p=>p.alive);if((!this.multiplayer&&!this.players[0].alive)||alive.length<=1||this.left===0){this.state='ended';this.winner=alive.length===1?alive[0].id:null;this.won=this.players[0].alive&&alive.length===1;}}
}
