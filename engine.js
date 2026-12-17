import {DEFAULT_MAP,MAPS,validMap} from './maps.js';

export const W=13,H=11,DIRS=[[0,-1],[1,0],[0,1],[-1,0]];
export const ESCAPE_LIMIT=2,ESCAPE_TAPS=6;
export class Game {
 constructor(random=Math.random){this.random=random;this.reset();}
 reset(mapId=this.mapId){
 this.mapId=validMap(mapId)?mapId:DEFAULT_MAP;
 this.time=0;this.left=180;this.state='ready';this.bombs=[];this.flames=[];this.items=[];this.events=[];this.winner=null;
 const rows=MAPS[this.mapId].rows;
 this.map=rows
   ? rows.map(row=>Array.from(row,tile=>tile==='#'?1:tile==='+'?2:0))
   : Array.from({length:H},(_,y)=>Array.from({length:W},(_,x)=>x===0||y===0||x===W-1||y===H-1||x%2===0&&y%2===0?1:2));
 this.players=[[1,1],[11,9],[11,1],[1,9]].map(([x,y],id)=>({id,character:id,x,y,px:x,py:y,alive:true,trapped:0,taps:0,escapes:0,capacity:1,range:2,speed:1,next:0,think:0,ghost:false}));
 for(const p of this.players)for(const [dx,dy] of [[0,0],...DIRS])if(this.map[p.y+dy]?.[p.x+dx]!==1)this.map[p.y+dy][p.x+dx]=0;
 if(!rows)for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++)if(this.map[y][x]===2&&this.random()<.18)this.map[y][x]=0;
 }
 start(mapId){this.reset(mapId);this.state='playing';}
 bombAt(x,y){return this.bombs.find(b=>b.x===x&&b.y===y);}
 walkable(x,y){return this.map[y]?.[x]===0&&!this.bombAt(x,y);}
 move(p,dx,dy){if(this.state!=='playing'||!p.alive||p.trapped||this.time<p.next||!this.walkable(p.x+dx,p.y+dy))return false;p.x+=dx;p.y+=dy;p.next=this.time+.19-(p.speed-1)*.022;this.collect(p);return true;}
 collect(p){const i=this.items.findIndex(i=>i.x===p.x&&i.y===p.y);if(i<0)return;const item=this.items.splice(i,1)[0];const key=['capacity','range','speed'][item.type];p[key]=Math.min(key==='range'?8:5,p[key]+1);this.events.push('item');}
 place(p){
   if(this.state!=='playing'||!p.alive)return false;
   if(p.trapped){
     if(p.escapes<ESCAPE_LIMIT&&++p.taps>=ESCAPE_TAPS){
       p.escapes++;p.trapped=0;p.ghost=this.time+.8;this.events.push('escape');
     }
     return false;
   }
   if(this.bombAt(p.x,p.y)||this.bombs.filter(b=>b.owner===p.id).length>=p.capacity)return false;
   this.bombs.push({x:p.x,y:p.y,owner:p.id,range:p.range,at:this.time+2});this.events.push('place');return true;
 }
 blast(b){const cells=[[b.x,b.y]];for(const [dx,dy] of DIRS)for(let n=1;n<=b.range;n++){const x=b.x+dx*n,y=b.y+dy*n,t=this.map[y]?.[x];if(t===undefined||t===1)break;cells.push([x,y]);if(t===2||this.bombAt(x,y))break;}return cells;}
 explode(b){if(!this.bombs.includes(b))return;const cells=this.blast(b);this.bombs.splice(this.bombs.indexOf(b),1);this.events.push('splash');for(const [x,y]of cells){this.flames.push({x,y,until:this.time+.62});const chain=this.bombAt(x,y);if(chain)this.explode(chain);if(this.map[y][x]===2){this.map[y][x]=0;if(this.random()<.55)this.items.push({x,y,type:Math.floor(this.random()*3),safe:this.time+.65});}else this.items=this.items.filter(i=>i.x!==x||i.y!==y||i.safe>this.time);}}
 danger(){const set=new Set(this.flames.map(f=>`${f.x},${f.y}`));for(const b of this.bombs)for(const [x,y]of this.blast(b))set.add(`${x},${y}`);return set;}
 escape(p,danger){const q=[{x:p.x,y:p.y,path:[]}],seen=new Set([`${p.x},${p.y}`]);while(q.length){const c=q.shift();if(c.path.length&&!danger.has(`${c.x},${c.y}`))return c.path[0];for(const [dx,dy]of DIRS){const x=c.x+dx,y=c.y+dy,k=`${x},${y}`;if(this.walkable(x,y)&&!seen.has(k)){seen.add(k);q.push({x,y,path:[...c.path,[dx,dy]]});}}}return null;}
 bot(p){if(!p.alive||p.trapped||this.time<p.think)return;p.think=this.time+.14;const danger=this.danger();if(danger.has(`${p.x},${p.y}`)){const d=this.escape(p,danger);if(d)this.move(p,...d);return;}
 const nearBlock=DIRS.some(([dx,dy])=>this.map[p.y+dy]?.[p.x+dx]===2),nearEnemy=this.players.some(o=>o!==p&&o.alive&&(o.x===p.x&&Math.abs(o.y-p.y)<=p.range||o.y===p.y&&Math.abs(o.x-p.x)<=p.range));
 if((nearBlock||nearEnemy)&&!this.bombAt(p.x,p.y)&&this.bombs.filter(b=>b.owner===p.id).length<p.capacity){const fake={x:p.x,y:p.y,range:p.range};const hazards=new Set([...danger,...this.blast(fake).map(([x,y])=>`${x},${y}`)]);if(this.escape(p,hazards)){this.place(p);const d=this.escape(p,this.danger());if(d)this.move(p,...d);return;}}
 const options=DIRS.filter(([dx,dy])=>this.walkable(p.x+dx,p.y+dy)&&!danger.has(`${p.x+dx},${p.y+dy}`));if(options.length){const target=this.items[0]||this.players.find(o=>o.id===0&&o.alive)||{x:6,y:5};options.sort((a,b)=>(Math.abs(p.x+a[0]-target.x)+Math.abs(p.y+a[1]-target.y))-(Math.abs(p.x+b[0]-target.x)+Math.abs(p.y+b[1]-target.y)));this.move(p,...options[this.random()<.7?0:Math.floor(this.random()*options.length)]);}}
 tick(dt){if(this.state!=='playing')return;this.time+=dt;this.left=Math.max(0,180-this.time);this.flames=this.flames.filter(f=>f.until>this.time);for(const b of [...this.bombs])if(b.at<=this.time)this.explode(b);
 for(const p of this.players){if(!p.alive)continue;if(p.trapped&&this.time>=p.trapped){p.alive=false;this.events.push('out');continue;}if(!p.trapped&&!(p.ghost>this.time)&&this.flames.some(f=>f.x===p.x&&f.y===p.y)){p.trapped=this.time+2;p.taps=0;this.events.push('trap');}if(this.humans ? !this.humans.has(p.id) : p.id)this.bot(p);}
 const alive=this.players.filter(p=>p.alive);if((!this.multiplayer&&!this.players[0].alive)||alive.length<=1||this.left===0){this.state='ended';this.winner=alive.length===1?alive[0].id:null;this.won=this.players[0].alive&&alive.length===1;}}
}
