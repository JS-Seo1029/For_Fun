import { randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { Game } from './engine.js';

const code = () => randomBytes(3).toString('hex').toUpperCase();
const snapshot = game => Object.fromEntries(['time','left','state','map','players','bombs','flames','items','winner','events'].map(k => [k,game[k]]));

export function multiplayer() {
  const rooms = new Map();
  const find = token => {
    for (const room of rooms.values()) {
      const member = room.members.find(m => m.token === token);
      if (member) return {room,member};
    }
    return null;
  };
  function send(room) {
    const data = JSON.stringify({code:room.code,host:room.host,phase:room.phase,members:room.members.map(m=>({id:m.id,character:m.character})),game:snapshot(room.game)});
    for (const m of room.members) {
      if (m.stream && !m.stream.destroyed && m.stream.writableLength < 128_000) m.stream.write(`data: ${data}\n\n`);
    }
    room.game.events=[];
  }
  function remove(room,member) {
    member.stream?.end();
    room.members=room.members.filter(m=>m!==member);
    room.game.humans=new Set(room.members.map(m=>m.id));
    if (!room.members.length) rooms.delete(room.code);
    else {room.host=room.members.some(m=>m.id===room.host)?room.host:room.members[0].id;send(room);}
  }
  let previous=performance.now(),broadcast=0;
  const timer=setInterval(()=>{
    const now=performance.now(),dt=Math.min((now-previous)/1000,.05);previous=now;
    for (const room of rooms.values()) {
      for (const m of [...room.members]) {
        if (Date.now()-m.seen>15_000) {remove(room,m);continue;}
        if (room.phase==='playing' && Date.now()-m.seen<1200 && m.dir) {const p=room.game.players[m.id];if(!room.game.move(p,...m.dir)&&m.fallback)room.game.move(p,...m.fallback);}
      }
      if (room.phase==='playing') {
        room.game.tick(dt);
        if (room.game.state==='ended') room.phase='ended';
      }
    }
    broadcast+=dt;
    if (broadcast>=.05) {broadcast=0;for(const room of rooms.values())send(room);}
  },1000/60);
  timer.unref();
  async function api(req,res,url) {
    if (!url.pathname.startsWith('/api/')) return false;
    const reply=(status,data)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data));
    if (req.method==='GET'&&url.pathname==='/api/events') {
      const found=find(url.searchParams.get('token'));
      if(!found){reply(401,{error:'방 연결이 만료됐어요. 다시 입장해 주세요.'});return true;}
      const {room,member}=found;member.stream?.end();member.seen=Date.now();
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'});
      res.write(': connected\n\n');member.stream=res;
      req.on('close',()=>{if(member.stream===res)member.stream=null;});send(room);return true;
    }
    if(req.method!=='POST'){reply(405,{error:'지원하지 않는 요청'});return true;}
    // Browser clients must send same-origin JSON; never enable cross-origin access.
    if(req.headers['sec-fetch-site']==='cross-site'||!req.headers['content-type']?.startsWith('application/json')){reply(403,{error:'허용되지 않는 요청'});return true;}
    let body;
    try {let raw='';for await (const chunk of req){raw+=chunk;if(raw.length>2048)throw Error();}body=JSON.parse(raw);if(!body||typeof body!=='object')throw Error();}
    catch {reply(400,{error:'잘못된 요청'});return true;}
    if(url.pathname==='/api/create'||url.pathname==='/api/join') {
      if(body.character!==undefined&&(!Number.isInteger(body.character)||body.character<0||body.character>3)){reply(400,{error:'캐릭터를 다시 선택해 주세요.'});return true;}
      let room;
      if(url.pathname==='/api/create') {
        if(rooms.size>=100){reply(503,{error:'지금은 방이 가득 찼어요.'});return true;}
        let id;do{id=code();}while(rooms.has(id));
        room={code:id,host:0,phase:'lobby',members:[],game:new Game()};room.game.multiplayer=true;rooms.set(id,room);
      } else room=rooms.get(String(body.code||'').trim().toUpperCase());
      if(!room){reply(404,{error:'방 코드를 확인해 주세요.'});return true;}
      if(room.phase!=='lobby'){reply(409,{error:'진행 중인 방이에요. 다음 경기에 입장해 주세요.'});return true;}
      if(room.members.length>=4){reply(409,{error:'4명이 모두 입장했어요.'});return true;}
      const id=[0,1,2,3].find(id=>!room.members.some(m=>m.id===id));
      const member={id,character:body.character??id,token:randomBytes(24).toString('hex'),seen:Date.now(),dir:null,actions:0,window:Date.now()};
      room.members.push(member);room.game.players[id].character=member.character;room.game.humans=new Set(room.members.map(m=>m.id));
      reply(200,{token:member.token,id,code:room.code});send(room);return true;
    }
    const found=find(body.token);
    if(!found){reply(401,{error:'방 연결이 만료됐어요.'});return true;}
    const {room,member}=found;member.seen=Date.now();
    if(Date.now()-member.window>1000){member.actions=0;member.window=Date.now();}
    if(++member.actions>80){reply(429,{error:'입력이 너무 빨라요.'});return true;}
    switch(url.pathname) {
      case '/api/input':
        if(Number.isSafeInteger(body.seq)){if(body.seq<=(member.seq||0))break;member.seq=body.seq;}
        if(body.dir===null)member.dir=null;
        else if(Array.isArray(body.dir)&&body.dir.length===2&&[[0,1],[0,-1],[1,0],[-1,0]].some(d=>d[0]===body.dir[0]&&d[1]===body.dir[1]))member.dir=body.dir;
        member.fallback=Array.isArray(body.fallback)&&body.fallback.length===2&&[[0,1],[0,-1],[1,0],[-1,0]].some(d=>d[0]===body.fallback[0]&&d[1]===body.fallback[1])?body.fallback:null;
        if(body.place===true&&room.phase==='playing')room.game.place(room.game.players[member.id]);
        break;
      case '/api/character':
        if(room.phase==='playing'){reply(409,{error:'캐릭터는 경기 전후에 변경할 수 있어요.'});return true;}
        if(!Number.isInteger(body.character)||body.character<0||body.character>3){reply(400,{error:'캐릭터를 다시 선택해 주세요.'});return true;}
        member.character=body.character;room.game.players[member.id].character=body.character;send(room);break;
      case '/api/start':
        if(member.id!==room.host){reply(403,{error:'방장만 시작할 수 있어요.'});return true;}
        if(room.phase==='playing'){reply(409,{error:'아직 경기가 진행 중이에요.'});return true;}
        room.game.start();room.game.multiplayer=true;room.game.humans=new Set(room.members.map(m=>m.id));
        room.phase='playing';for(const m of room.members){m.dir=null;room.game.players[m.id].character=m.character;}break;
      case '/api/leave':remove(room,member);reply(200,{ok:true});return true;
      default:reply(404,{error:'알 수 없는 요청'});return true;
    }
    reply(200,{ok:true});return true;
  }
  return {api,close(){clearInterval(timer);for(const room of rooms.values())for(const m of room.members)m.stream?.end();rooms.clear();}};
}
