import {test} from 'node:test';import assert from 'node:assert/strict';import {DIRS,Game,H,W} from '../engine.js';
import {MAPS} from '../maps.js';
function arena(){const g=new Game(()=>.99);g.start();for(let y=1;y<10;y++)for(let x=1;x<12;x++)g.map[y][x]=0;return g;}
test('walls and bombs block movement; owner can leave bomb',()=>{const g=arena(),p=g.players[0];assert.equal(g.move(p,-1,0),false);assert.equal(g.place(p),true);assert.equal(g.place(p),false);assert.equal(g.move(p,1,0),true);g.time=1;assert.equal(g.move(p,-1,0),false);});
test('blast stops at crate and wall',()=>{const g=arena();g.map[1][3]=2;g.map[2][1]=1;const cells=g.blast({x:1,y:1,range:5});assert(cells.some(([x,y])=>x===3&&y===1));assert(!cells.some(([x,y])=>x===4&&y===1));assert(!cells.some(([x,y])=>x===1&&y===2));});
test('chain reaction destroys crate',()=>{const g=arena();g.map[1][4]=2;g.bombs=[{x:1,y:1,range:2,at:0,owner:0},{x:3,y:1,range:2,at:10,owner:1}];g.explode(g.bombs[0]);assert.equal(g.bombs.length,0);assert.equal(g.map[1][4],0);assert(g.flames.some(f=>f.x===3&&f.y===3));});
test('six taps escape trap with immunity',()=>{const g=arena(),p=g.players[0];g.flames=[{x:1,y:1,until:1}];g.tick(.01);assert(p.trapped>0);for(let n=0;n<6;n++)g.place(p);assert.equal(p.trapped,0);g.tick(.01);assert.equal(p.trapped,0);assert(p.ghost>g.time);});
test('expired trap ends human match',()=>{const g=arena();g.players[0].trapped=.1;g.tick(.2);assert.equal(g.players[0].alive,false);assert.equal(g.state,'ended');assert.equal(g.won,false);});
test('item caps upgrades',()=>{const g=arena(),p=g.players[0];p.range=8;g.items=[{x:1,y:1,type:1}];g.collect(p);assert.equal(p.range,8);assert.equal(g.items.length,0);});
test('bot escapes bomb footprint',()=>{const g=arena(),p=g.players[1];p.x=5;p.y=5;g.place(p);assert(g.escape(p,g.danger()));g.bot(p);assert.notDeepEqual([p.x,p.y],[5,5]);});
test('full matches end with valid positions',()=>{for(let run=0;run<4;run++){const g=new Game(()=>.4);g.start();for(let n=0;n<6000&&g.state==='playing';n++){g.tick(.04);for(const p of g.players)if(p.alive)assert.equal(g.map[p.y][p.x],0);}assert.equal(g.state,'ended');}});

test('balloon stays intact before two seconds and bursts at two seconds',()=>{
 const g=arena();g.humans=new Set([0,1,2,3]);g.place(g.players[0]);
 assert.equal(g.bombs[0].at,2);
 g.tick(1.999);assert.equal(g.bombs.length,1);assert.equal(g.flames.length,0);
 g.tick(.001);assert.equal(g.bombs.length,0);assert(g.flames.length>0);
});

test('each player can escape twice per match, and the next match resets the limit',()=>{
 const g=arena(),p=g.players[0],other=g.players[1];
 g.multiplayer=true;g.humans=new Set(g.players.map(player=>player.id));
 for(let capture=1;capture<=3;capture++){
   g.flames=[{x:p.x,y:p.y,until:g.time+.6}];g.tick(.01);
   assert(p.trapped>0);
   for(let tap=0;tap<5;tap++)g.place(p);
   assert(p.trapped>0);
   g.place(p);
   if(capture<=2){
     assert.equal(p.trapped,0);assert.equal(p.escapes,capture);
     g.tick(.9);
   }else{
     assert(p.trapped>0);assert.equal(p.escapes,2);assert.equal(p.taps,0);
     g.tick(2);assert.equal(p.alive,false);
   }
 }
 other.trapped=g.time+2;
 for(let tap=0;tap<6;tap++)g.place(other);
 assert.equal(other.escapes,1);assert.equal(other.trapped,0);
 g.start();
 assert(g.players.every(player=>player.escapes===0));
});

test('all maps have connected lanes, distinct walls and two open exits at each spawn',()=>{
 const g=new Game(()=>.99),layouts=new Set();
 for(const id of Object.keys(MAPS)){
   g.start(id);assert.equal(g.mapId,id);assert.equal(g.map.length,H);
   assert(g.map.every(row=>row.length===W));
   assert(g.map.every((row,y)=>row.every((tile,x)=>tile===1||x>0&&x<W-1&&y>0&&y<H-1)));
   const fixed=g.map.map(row=>row.map(tile=>tile===1));
   layouts.add(JSON.stringify(fixed));
   const cells=[[g.players[0].x,g.players[0].y]],seen=new Set([cells[0].join(',')]);
   for(const [x,y] of cells){
     for(const [dx,dy] of DIRS){
       const cell=[x+dx,y+dy],key=cell.join(',');
       if(!fixed[cell[1]]?.[cell[0]]&&!seen.has(key)){cells.push(cell);seen.add(key);}
     }
   }
   assert.equal(seen.size,fixed.flat().filter(wall=>!wall).length,id);
   for(const p of g.players){
     assert.equal(g.map[p.y][p.x],0,id);
     assert.equal(DIRS.filter(([dx,dy])=>g.map[p.y+dy]?.[p.x+dx]===0).length,2,id);
   }
 }
 assert.equal(layouts.size,4);
});
