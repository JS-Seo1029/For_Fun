import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {multiplayer} from '../multiplayer.js';
import {Game} from '../engine.js';

test('room lifecycle, auth, shared state, input, capacity and host migration',{timeout:10000},async t=>{
 const multi=multiplayer();
 const server=http.createServer((req,res)=>multi.api(req,res,new URL(req.url,'http://localhost')));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>{multi.close();server.closeAllConnections();server.close();});
 const base='http://127.0.0.1:'+server.address().port;
 async function post(path,body={}){const res=await fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:res.status,...await res.json()};}
 async function stream(token){const ac=new AbortController();const res=await fetch(base+'/api/events?token='+token,{signal:ac.signal});const reader=res.body.getReader();let pending='';return {close:()=>ac.abort(),async next(match=()=>true){for(;;){let i;while((i=pending.indexOf('\n\n'))>=0){const event=pending.slice(0,i);pending=pending.slice(i+2);if(event.startsWith('data: ')){const state=JSON.parse(event.slice(6));if(match(state))return state;}}const result=await reader.read();if(result.done)throw Error('stream ended');pending+=new TextDecoder().decode(result.value);}}};}
 assert.equal((await post('join',{code:'BADBAD'})).status,404);
 assert.equal((await post('create',{mapId:'unknown'})).status,400);
 const a=await post('create',{character:3,mapId:'pinwheel'}),b=await post('join',{code:a.code,character:3});assert.equal(a.id,0);assert.equal(b.id,1);
 const sa=await stream(a.token),sb=await stream(b.token);t.after(()=>{sa.close();sb.close();});
 const lobby=await sa.next();assert.equal(lobby.members.length,2);assert.equal(lobby.game.players[0].character,3);assert.equal(lobby.game.players[1].character,0);
 assert.equal(lobby.game.mapId,'pinwheel');
 assert.equal((await post('character',{token:b.token,character:3})).status,409);
 assert.equal((await post('character',{token:a.token,character:99})).status,400);
 assert.equal((await post('character',{token:b.token,character:2})).status,200);
 assert.equal((await post('character',{token:a.token,character:1})).status,200);
 assert.equal((await sb.next(s=>s.game.players[0].character===1)).game.players[0].character,1);
 assert.equal((await post('start',{token:b.token})).status,403);
 assert.equal((await post('map',{token:b.token,mapId:'pond'})).status,403);
 assert.equal((await post('map',{token:a.token,mapId:'unknown'})).status,400);
 assert.equal((await post('map',{token:a.token,mapId:'pond'})).status,200);
 const preview=await sb.next(s=>s.game.mapId==='pond');
 assert.equal(preview.mapId,'pond');assert.notDeepEqual(preview.game.map,lobby.game.map);
 const c=await post('join',{code:a.code}),d=await post('join',{code:a.code});assert.equal((await post('join',{code:a.code})).status,409);
 assert.equal((await post('input',{token:'invalid'})).status,401);
 await post('start',{token:a.token});
 const playing=await sa.next(s=>s.phase==='playing');assert.equal(playing.game.players.length,4);assert.equal(playing.game.players[0].character,1);assert.equal(playing.game.players[1].character,2);
 assert.equal(new Set(playing.game.players.map(p=>p.character)).size,4);
 assert.equal(playing.game.mapId,'pond');assert(playing.game.players.every(p=>p.escapes===0));
 assert.equal((await post('map',{token:a.token,mapId:'moonhouse'})).status,409);
 assert.equal((await post('character',{token:a.token,character:0})).status,409);
 assert.equal((await post('join',{code:a.code})).status,409);
 await post('input',{token:b.token,dir:[-1,0],place:true,seq:1});
 const moved=await sb.next(s=>s.game.players[1].x===10);assert(moved.game.bombs.some(x=>x.owner===1));
 const shared=await sa.next(s=>s.game.players[1].x===10);assert.equal(shared.game.players[1].y,9);
 await post('input',{token:b.token,dir:null,seq:2});
 await post('leave',{token:a.token});
 const migrated=await sb.next(s=>s.host===1);assert.equal(migrated.members.length,3);
 await post('leave',{token:b.token});await post('leave',{token:c.token});await post('leave',{token:d.token});
 assert.equal((await post('join',{code:a.code})).status,404);
});

test('multiplayer continues after player zero loses; connected humans do not become bots',()=>{
 const g=new Game(()=>.99);g.start();g.multiplayer=true;g.humans=new Set([0,1,2,3]);g.players[0].alive=false;
 const positions=g.players.map(p=>[p.x,p.y]);g.tick(.2);assert.equal(g.state,'playing');assert.deepEqual(g.players.map(p=>[p.x,p.y]),positions);
 g.players[1].alive=false;g.players[2].alive=false;g.tick(.1);assert.equal(g.state,'ended');assert.equal(g.winner,3);
});
