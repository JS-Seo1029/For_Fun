import {DEFAULT_MAP,MAPS,terrainAt,validMap} from './maps.js';

export const W=13,H=11,DIRS=[[0,-1],[1,0],[0,1],[-1,0]];
export const ESCAPE_LIMIT=2,ESCAPE_TAPS=6;
export const DEFAULT_TRAP_DURATION=2;
const PRESET_ITEMS={C:0,R:1,S:2};
export const MOUNTS={
 turtle:{name:'거북이',pace:1.4},
 tiger:{name:'호랑이',pace:.73},
 tank:{name:'물풍선 탱크',pace:1},
};
export const moveInterval=p=>(.19-(p.speed-1)*.022)*(MOUNTS[p.mount]?.pace??1);
const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);

export class Game {
 constructor(random=Math.random){this.random=random;this.reset();}
 reset(mapId=this.mapId){
 this.mapId=validMap(mapId)?mapId:DEFAULT_MAP;
 this.time=0;this.left=180;this.state='ready';this.bombs=[];this.flames=[];this.items=[];this.events=[];this.winner=null;
 const {rows,tankOnly}=MAPS[this.mapId];
 this.map=Array.from({length:H},(_,y)=>Array.from({length:W},(_,x)=>{
   if(x===0||y===0||x===W-1||y===H-1||x%2===0&&y%2===0)return 1;
   const marker=rows?.[y][x];
   if(!rows||marker==='+')return 2;
   if(Object.hasOwn(PRESET_ITEMS,marker))this.items.push({x,y,type:PRESET_ITEMS[marker],safe:0});
   return 0;
 }));
 this.players=[[1,1],[11,9],[11,1],[1,9]].map(([x,y],id)=>({id,character:id,x,y,px:x,py:y,alive:true,trapped:0,taps:0,escapes:0,eliminatedBy:null,capacity:1,range:2,speed:1,next:0,think:0,ghost:false,mount:null,facing:[0,y===1?1:-1]}));
 for(const p of this.players)for(const [dx,dy] of [[0,0],...DIRS])if(this.map[p.y+dy]?.[p.x+dx]!==1)this.map[p.y+dy][p.x+dx]=0;
 if(!rows)for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++)if(this.map[y][x]===2&&this.random()<.18)this.map[y][x]=0;
 const crates=this.map.flatMap((row,y)=>row.flatMap((tile,x)=>tile===2?[{x,y}]:[]));
 this.mountCrates=[];
 for(const p of this.players){
   crates.sort((a,b)=>distance(p,a)-distance(p,b));
   const crate=crates.shift();
   if(crate)this.mountCrates.push({...crate,type:tankOnly?'tank':p.id%2?'tiger':'turtle'});
 }
 }
 start(mapId){this.reset(mapId);this.state='playing';}
 bombAt(x,y,grounded=false){return this.bombs.find(b=>b.x===x&&b.y===y&&(!grounded||!(b.flight?.landsAt>this.time)));}
 walkable(x,y){return this.map[y]?.[x]===0&&!this.bombAt(x,y,true);}
 move(p,dx,dy){
   if(this.state!=='playing'||!p.alive||p.trapped)return false;
   if(p.facing[0]!==dx||p.facing[1]!==dy)p.facing=[dx,dy];
   if(this.time<p.next||!this.walkable(p.x+dx,p.y+dy))return false;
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
     const index=this.mountCrates.findIndex(crate=>crate.x===x&&crate.y===y);
     if(index>=0){
       const [crate]=this.mountCrates.splice(index,1);
       this.items.push({...crate,safe:this.time+duration+.03});
     }else if(this.random()<.55)this.items.push({x,y,type:Math.floor(this.random()*3),safe:this.time+duration+.03});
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
 escape(p,danger){const q=[{x:p.x,y:p.y,path:[]}],seen=new Set([`${p.x},${p.y}`]);while(q.length){const c=q.shift();if(c.path.length&&!danger.has(`${c.x},${c.y}`))return c.path[0];for(const [dx,dy]of DIRS){const x=c.x+dx,y=c.y+dy,k=`${x},${y}`;if(this.walkable(x,y)&&!seen.has(k)){seen.add(k);q.push({x,y,path:[...c.path,[dx,dy]]});}}}return null;}
 bot(p){if(!p.alive||p.trapped||this.time<p.think)return;p.think=this.time+.14;const danger=this.danger();if(danger.has(`${p.x},${p.y}`)){const d=this.escape(p,danger);if(d)this.move(p,...d);return;}
 const nearBlock=DIRS.some(([dx,dy])=>this.map[p.y+dy]?.[p.x+dx]===2),nearEnemy=this.players.some(o=>o!==p&&o.alive&&(o.x===p.x&&Math.abs(o.y-p.y)<=p.range||o.y===p.y&&Math.abs(o.x-p.x)<=p.range));
 if((nearBlock||nearEnemy)&&this.bombs.filter(b=>b.owner===p.id).length<p.capacity){
   const directions=p.mount==='tank'?[p.facing,...DIRS.filter(d=>d[0]!==p.facing[0]||d[1]!==p.facing[1])]:[p.facing];
   for(const aim of directions){
     const planned=this.plannedBomb(p,aim);
     if(!planned)continue;
     const hazards=new Set([...danger,...this.blast(planned).map(([x,y])=>`${x},${y}`)]);
     const here=`${p.x},${p.y}`;
     if(hazards.has(here)&&!this.escape(p,hazards))continue;
     if(this.place(p,aim)){
       if(hazards.has(here)){const d=this.escape(p,this.danger());if(d)this.move(p,...d);}
       return;
     }
   }
 }
 const options=DIRS.filter(([dx,dy])=>this.walkable(p.x+dx,p.y+dy)&&!danger.has(`${p.x+dx},${p.y+dy}`));if(options.length){const target=this.players.find(o=>o.alive&&o.trapped)||(!p.mount&&this.items.find(i=>Object.hasOwn(MOUNTS,i.type)))||this.items.find(i=>!Object.hasOwn(MOUNTS,i.type))||this.players.find(o=>o.id===0&&o.alive)||{x:6,y:5};options.sort((a,b)=>(Math.abs(p.x+a[0]-target.x)+Math.abs(p.y+a[1]-target.y))-(Math.abs(p.x+b[0]-target.x)+Math.abs(p.y+b[1]-target.y)));this.move(p,...options[this.random()<.7?0:Math.floor(this.random()*options.length)]);}}
 applyTerrain(previous){
   const interval=MAPS[this.mapId].interval;
   if(!interval)return;
   const cycle=Math.floor(this.time/interval);
   if(Math.floor(previous/interval)===cycle)return;
   const effect=terrainAt(this.mapId,cycle*interval);
   this.events.push(effect.terrain);
   if(effect.terrain==='current'){
     const [dx,dy]=effect.direction;
     for(const p of this.players){
       if(!p.alive||p.trapped||!this.walkable(p.x+dx,p.y+dy))continue;
       p.x+=dx;p.y+=dy;this.collect(p);
     }
     return;
   }
   for(let x=1;x<W-1;x++){
     const y=effect.row;
     if(this.map[y][x]!==0)continue;
     this.flames.push({x,y,until:this.time+.62});
     const bomb=this.bombAt(x,y,true);if(bomb)this.explode(bomb);
   }
 }
 tick(dt){
 if(this.state!=='playing')return;
 const previous=this.time;this.time+=dt;this.left=Math.max(0,180-this.time);
 this.flames=this.flames.filter(f=>f.until>this.time);
 for(const b of [...this.bombs]){
   const landed=b.flight&&previous<b.flight.landsAt&&this.time>=b.flight.landsAt;
   if(b.at<=this.time||landed&&this.flames.some(f=>f.x===b.x&&f.y===b.y))this.explode(b);
 }
 this.applyTerrain(previous);
 for(const p of this.players){
   if(!p.alive)continue;
   if(p.trapped&&this.time>=p.trapped){p.alive=false;this.events.push('out');continue;}
   if(!p.trapped&&!(p.ghost>this.time)&&this.flames.some(f=>f.x===p.x&&f.y===p.y)){
     if(p.mount){p.mount=null;this.protect(p);this.events.push('dismount');continue;}
     p.trapped=this.time+DEFAULT_TRAP_DURATION;p.taps=0;this.events.push('trap');
   }
 }
 for(const p of this.players)if(this.humans ? !this.humans.has(p.id) : p.id)this.bot(p);
 for(const target of this.players){
   if(!target.alive||!target.trapped)continue;
   const attacker=this.players.find(p=>p.alive&&!p.trapped&&distance(p,target)===0);
   if(!attacker)continue;
   target.alive=false;target.trapped=0;target.eliminatedBy=attacker.id;
   this.events.push('pop');
 }
 const alive=this.players.filter(p=>p.alive);if((!this.multiplayer&&!this.players[0].alive)||alive.length<=1||this.left===0){this.state='ended';this.winner=alive.length===1?alive[0].id:null;this.won=this.players[0].alive&&alive.length===1;}}
}
