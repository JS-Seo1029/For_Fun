import {test} from 'node:test';import assert from 'node:assert/strict';import {DIRS,Game,H,W,moveInterval} from '../engine.js';
import {MAPS,terrainAt} from '../maps.js';
function arena(mapId){const g=new Game(()=>.99);g.start(mapId);for(let y=1;y<10;y++)for(let x=1;x<12;x++)g.map[y][x]=0;return g;}
function revealCrates(g){
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++)if(g.map[y][x]===2){
   const bomb={x,y,range:0,at:g.time,owner:0};
   g.bombs.push(bomb);g.explode(bomb);
 }
 return g.items;
}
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

test('all maps share walls and open spawns and hide their contents before crates break',()=>{
 const g=new Game(()=>.99),crateLayouts=new Set();
 const fixedWalls=g.map.map(row=>row.map(tile=>tile===1));
 for(const id of Object.keys(MAPS)){
   g.start(id);assert.equal(g.mapId,id);assert.equal(g.map.length,H);
   assert(g.map.every(row=>row.length===W));
   assert(g.map.every((row,y)=>row.every((tile,x)=>tile===1||x>0&&x<W-1&&y>0&&y<H-1)));
   const fixed=g.map.map(row=>row.map(tile=>tile===1));
   assert.deepEqual(fixed,fixedWalls,id);
   crateLayouts.add(JSON.stringify(g.map.map(row=>row.map(tile=>tile===2))));
   assert.equal(g.items.length,0,id);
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
 assert.equal(crateLayouts.size,4);
});

test('the same map rerolls crate positions and contents on each start',()=>{
 let seed=1709;
 const g=new Game(()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;});
 g.start('pond');const first=g.map.map(row=>[...row]);
 const drops=new Map(revealCrates(g).map(({x,y,type})=>[`${x},${y}`,type]));
 g.start('pond');
 assert.notDeepEqual(g.map,first);assert.deepEqual(g.items,[]);
 const changed=revealCrates(g).some(({x,y,type})=>first[y][x]===2&&drops.get(`${x},${y}`)!==type);
 assert(changed);
});

test('only stepping onto the same tile pops a trapped opponent',()=>{
 const g=arena(),[victim,attacker]=g.players;
 g.humans=new Set(g.players.map(p=>p.id));
 attacker.x=2;attacker.y=2;
 g.flames=[{x:victim.x,y:victim.y,until:.62}];g.tick(.01);
 assert(victim.alive&&victim.trapped);
 attacker.trapped=1;
 assert.equal(g.move(attacker,0,-1),false);
 attacker.x=2;attacker.y=1;g.tick(.01);
 assert(victim.alive);
 attacker.trapped=0;attacker.x=3;attacker.y=1;
 assert(g.move(attacker,-1,0));g.tick(.01);
 assert(victim.alive&&victim.trapped);
 g.tick(.65);assert(g.move(attacker,-1,0));g.tick(.01);
 assert.equal(victim.alive,false);
 assert.equal(victim.eliminatedBy,attacker.id);
 assert.equal(victim.trapped,0);
 assert.equal(g.events.filter(event=>event==='pop').length,1);
 assert.equal(g.state,'ended');
});

test('adjacent players hit by the same blast cannot pop one another',()=>{
 const g=arena(),[a,b]=g.players;
 g.humans=new Set(g.players.map(p=>p.id));
 b.x=2;b.y=1;
 g.place(a);g.tick(2);
 assert(a.alive&&a.trapped);
 assert(b.alive&&b.trapped);
 assert(!g.events.includes('pop'));
});

test('the pond gives a one-second warning, shifts grounded balloons without resetting fuses, and rotates',()=>{
 const g=arena('pond');g.humans=new Set(g.players.map(p=>p.id));
 const [p,,blocked,trapped]=g.players;
 assert.equal(terrainAt(g.mapId,3.99).warning,false);
 g.time=4;trapped.trapped=7;
 assert.deepEqual(terrainAt(g.mapId,g.time).direction,[1,0]);
 assert(terrainAt(g.mapId,g.time).warning);
 assert(g.place(p));
 const [balloon]=g.bombs;
 const following={x:2,y:1,at:6,range:2,owner:2};
 const againstWall={x:11,y:2,at:6,range:2,owner:3};
 g.bombs.push(following,againstWall);
 g.tick(.9);assert.equal(p.x,1);assert.equal(balloon.x,1);
 g.tick(.1);assert.equal(p.x,2);assert.equal(blocked.x,11);assert.equal(trapped.x,1);
 assert.equal(balloon.x,2);assert.equal(balloon.at,6);assert.equal(following.x,3);assert.equal(againstWall.x,11);
 g.tick(.1);assert.equal(p.x,2);
 assert.deepEqual(terrainAt(g.mapId,9).direction,[0,1]);
 g.time=9.9;g.bombs=[];p.x=3;g.tick(.1);assert.equal(p.y,2);
});

test('moonlit rain floods the warned row and chains a grounded balloon',()=>{
 const g=arena('moonhouse');g.humans=new Set(g.players.map(p=>p.id));
 const [p,,other]=g.players;p.x=1;p.y=3;
 g.time=3.5;
 assert.equal(terrainAt(g.mapId,g.time).row,3);assert(terrainAt(g.mapId,g.time).warning);
 assert(g.place(p));g.tick(1.5);
 assert.equal(g.bombs.length,0);assert(g.events.includes('rain'));assert(g.events.includes('splash'));
 assert.equal(p.trapped-g.time,2);assert.equal(other.trapped,0);
 assert.equal(terrainAt(g.mapId,8).row,7);
 g.start('garden');assert.equal(terrainAt(g.mapId,8),null);
});

test('mounts change movement and absorb exactly one hit without spending an escape',()=>{
 const g=arena(),[p,tiger]=g.players;
 g.humans=new Set(g.players.map(player=>player.id));
 const base=moveInterval(p);
 g.items=[{x:p.x,y:p.y,type:'turtle'}];g.collect(p);
 g.items.push({x:tiger.x,y:tiger.y,type:'tiger'});g.collect(tiger);
 assert(moveInterval(p)>base);assert(moveInterval(tiger)<base);
 g.map[1][2]=2;
 assert(!g.move(p,1,0));assert.deepEqual(p.facing,[0,1]);
 assert(g.move(p,0,1));assert.deepEqual(p.facing,[0,1]);
 assert(g.move(tiger,-1,0));assert.deepEqual(tiger.facing,[-1,0]);
 g.flames=[{x:p.x,y:p.y,until:.62}];g.tick(.01);
 assert.equal(p.mount,null);assert.equal(p.trapped,0);assert.equal(p.escapes,0);
 g.tick(.5);assert.equal(p.trapped,0);
 g.tick(.31);g.flames=[{x:p.x,y:p.y,until:2}];g.tick(.01);
 assert(p.trapped);assert.equal(moveInterval(p),base);
 assert.equal(tiger.mount,'tiger');
});

test('hidden crates drop the map mount and tank balloons start their fuse on landing',()=>{
 const g=new Game(()=>.99);g.start('pond');
 assert.equal(g.items.length,0);assert.deepEqual(revealCrates(g).map(i=>i.type).sort(),['tiger','tiger','turtle','turtle']);
 g.start('pinwheel');const [p]=g.players;g.humans=new Set(g.players.map(player=>player.id));
 assert.deepEqual(revealCrates(g).map(i=>i.type),['tank','tank','tank','tank']);
 p.x=g.items[0].x;p.y=g.items[0].y;g.collect(p);assert.equal(p.mount,'tank');
 g.flames=[];
 p.x=1;p.y=1;g.map[1][3]=0;g.map[1][4]=0;g.map[1][5]=2;
 assert.equal(g.place(p,[-1,0]),false);
 assert(g.place(p,[1,0]));const shot=g.bombs[0];
 assert.equal(shot.x,4);assert.equal(shot.y,1);assert(shot.flight.landsAt>g.time);
 assert.equal(g.bombAt(4,1,true),undefined);assert.equal(g.place(p,[1,0]),false);
 g.tick(shot.flight.landsAt);assert.equal(g.bombAt(4,1,true),shot);
 g.tick(1.99);assert(g.bombs.includes(shot));
 g.tick(.02);assert(!g.bombs.includes(shot));
 assert.equal(g.map[1][5],0);
 g.start('garden');assert(g.players.every(player=>player.mount===null));
});

test('entering a tile on the exact water expiration tick does not trap the player',()=>{
 const g=arena(),[p]=g.players;
 g.humans=new Set(g.players.map(player=>player.id));
 g.time=.5;g.flames=[{x:2,y:1,until:.625}];
 assert(g.move(p,1,0));g.tick(.125);
 assert.equal(p.trapped,0);assert.deepEqual(g.flames,[]);assert.equal(p.x,2);
});

test('bots route around obstacles to finish a rival and can perform an escape',()=>{
 const g=arena(),[rival,bot]=g.players;
 g.humans=new Set([0,2,3]);
 rival.x=5;rival.y=3;rival.trapped=2;
 bot.x=3;bot.y=3;g.map[3][4]=2;
 g.bot(bot);assert.deepEqual([bot.x,bot.y],[3,2]);
 for(let i=0;i<24;i++)g.tick(.05);
 assert.equal(rival.eliminatedBy,bot.id);
 g.start();g.humans=new Set([0,2,3]);const recovering=g.players[1];
 g.flames=[{x:recovering.x,y:recovering.y,until:.62}];
 for(let i=0;i<35;i++)g.tick(.05);
 assert.equal(recovering.escapes,1);assert.equal(recovering.trapped,0);
});

test('bot difficulty changes the escape decision and timing without changing base stats',()=>{
 for(const [difficulty,escapes] of [['easy',0],['normal',0],['hard',1]]){
   const g=arena();g.difficulty=difficulty;g.humans=new Set([0,2,3]);
   const bot=g.players[1];
   assert.equal(bot.speed,1);assert.equal(bot.capacity,1);
   g.flames=[{x:bot.x,y:bot.y,until:.62}];
   for(let n=0;n<24;n++)g.tick(.05);
   assert.equal(bot.escapes,escapes,difficulty);
   g.start('pond');assert.equal(g.difficulty,difficulty);
 }
});

test('tank balloons cross the full lane and stop just before an obstacle',()=>{
 const g=arena(),[p]=g.players;
 p.mount='tank';
 assert.equal(g.place(p,[0,0]),false);
 assert(g.place(p,[1,0]));
 assert.equal(g.bombs[0].x,W-2);
 g.bombs=[{x:9,y:p.y,owner:1,range:2,at:2}];
 assert(g.place(p,[1,0]));
 assert.equal(g.bombs[1].x,8);
});
