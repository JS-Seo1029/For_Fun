import { randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { Game, H, W, MAX_PENDING_COMMANDS, validDifficulty, validDirection } from './engine.js';
import { DEFAULT_MAP, validMap } from './maps.js';

const code = () => randomBytes(3).toString('hex').toUpperCase();
const snapshot = game => Object.fromEntries(['time','left','state','mapId','difficulty','map','players','bombs','flames','items','winner','events'].map(k => [k,game[k]]));
const characters = [0,1,2,3];
const freeCharacters = room => characters.filter(id=>!room.members.some(member=>member.character===id));

function assignCharacters(room) {
  const available=freeCharacters(room);
  for(const player of room.game.players){
    const member=room.members.find(m=>m.id===player.id);
    if(member){player.character=member.character;continue;}
    const preferred=available.indexOf(player.id);
    player.character=available.splice(Math.max(0,preferred),1)[0];
  }
}

function applyCommands(room,member) {
  const game=room.game,player=game.players[member.id];
  while(member.commands.has(member.ack+1)){
    const command=member.commands.get(member.ack+1);
    const movement=command.kind==='move';
    const matched=movement&&player.x===command.from[0]&&player.y===command.from[1];
    if(matched&&player.alive&&!player.trapped&&game.time<player.next)break;
    member.commands.delete(++member.ack);
    if(matched)game.move(player,...command.dir);
    else if(!movement)game.place(player,command.dir??undefined);
  }
}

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
    const data = JSON.stringify({code:room.code,host:room.host,phase:room.phase,mapId:room.mapId,round:room.round,members:room.members.map(m=>({id:m.id,character:m.character,ack:m.ack})),game:snapshot(room.game)});
    for (const m of room.members) {
      if (m.stream && !m.stream.destroyed && !m.stream.writableNeedDrain && m.stream.writableLength<4096) m.stream.write(`data: ${data}\n\n`);
    }
    room.game.events=[];
  }
  function remove(room,member) {
    member.stream?.end();
    room.members=room.members.filter(m=>m!==member);
    room.game.humans=new Set(room.members.map(m=>m.id));
    if (!room.members.length) rooms.delete(room.code);
    else {
      room.host=room.members.some(m=>m.id===room.host)?room.host:room.members[0].id;
      if(room.phase==='lobby')assignCharacters(room);
      send(room);
    }
  }
  let previous=performance.now(),broadcast=0;
  const timer=setInterval(()=>{
    const now=performance.now(),dt=Math.min((now-previous)/1000,.05);previous=now;
    for (const room of rooms.values()) {
      for (const m of [...room.members]) {
        if (Date.now()-m.seen>15_000) {remove(room,m);continue;}
        if(room.phase!=='playing')continue;
        if(m.commands.size)applyCommands(room,m);
        if(Date.now()-m.seen<1200&&m.dir)room.game.move(room.game.players[m.id],...m.dir);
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
      res.socket?.setNoDelay(true);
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
        if(body.mapId!==undefined&&!validMap(body.mapId)){reply(400,{error:'맵을 다시 선택해 주세요.'});return true;}
        if(body.difficulty!==undefined&&!validDifficulty(body.difficulty)){reply(400,{error:'봇 난이도를 다시 선택해 주세요.'});return true;}
        if(rooms.size>=100){reply(503,{error:'지금은 방이 가득 찼어요.'});return true;}
        let id;do{id=code();}while(rooms.has(id));
        room={code:id,host:0,phase:'lobby',mapId:body.mapId??DEFAULT_MAP,round:0,members:[],game:new Game()};
        room.game.reset(room.mapId);
        if(body.difficulty!==undefined)room.game.difficulty=body.difficulty;
        room.game.multiplayer=true;rooms.set(id,room);
      } else room=rooms.get(String(body.code||'').trim().toUpperCase());
      if(!room){reply(404,{error:'방 코드를 확인해 주세요.'});return true;}
      if(room.phase!=='lobby'){reply(409,{error:'진행 중인 방이에요. 다음 경기에 입장해 주세요.'});return true;}
      if(room.members.length>=4){reply(409,{error:'4명이 모두 입장했어요.'});return true;}
      const id=characters.find(id=>!room.members.some(m=>m.id===id));
      const available=freeCharacters(room);
      const preferred=body.character??id;
      const member={id,character:available.includes(preferred)?preferred:available[0],token:randomBytes(24).toString('hex'),seen:Date.now(),dir:null,ack:0,commands:new Map(),actions:0,window:Date.now()};
      room.members.push(member);assignCharacters(room);room.game.humans=new Set(room.members.map(m=>m.id));
      reply(200,{token:member.token,id,code:room.code});send(room);return true;
    }
    const found=find(body.token);
    if(!found){reply(401,{error:'방 연결이 만료됐어요.'});return true;}
    const {room,member}=found;member.seen=Date.now();
    if(Date.now()-member.window>1000){member.actions=0;member.window=Date.now();}
    if(++member.actions>80){reply(429,{error:'입력이 너무 빨라요.'});return true;}
    switch(url.pathname) {
      case '/api/input':
        if(Array.isArray(body.commands)){
          if(room.phase!=='playing'||body.round!==room.round)break;
          if(body.commands.length>MAX_PENDING_COMMANDS||body.commands.some(command=>
            !command||!Number.isSafeInteger(command.id)||command.id<1||
            !(command.kind==='move'&&validDirection(command.dir)&&Array.isArray(command.from)&&command.from.length===2&&
                command.from.every(Number.isInteger)&&command.from[0]>=0&&command.from[0]<W&&command.from[1]>=0&&command.from[1]<H||
              command.kind==='place'&&(command.dir===null||validDirection(command.dir))))){
            reply(400,{error:'잘못된 조작 입력'});return true;
          }
          member.dir=null;
          for(const command of body.commands){
            if(command.id<=member.ack||command.id>member.ack+MAX_PENDING_COMMANDS||member.commands.has(command.id))continue;
            member.commands.set(command.id,command);
          }
          break;
        }
        if(Number.isSafeInteger(body.seq)){if(body.seq<=(member.seq||0))break;member.seq=body.seq;}
        if(body.dir===null)member.dir=null;
        else if(validDirection(body.dir))member.dir=body.dir;
        if(body.place===true&&room.phase==='playing')room.game.place(room.game.players[member.id],member.dir??undefined);
        break;
      case '/api/character':
        if(room.phase==='playing'){reply(409,{error:'캐릭터는 경기 전후에 변경할 수 있어요.'});return true;}
        if(!Number.isInteger(body.character)||body.character<0||body.character>3){reply(400,{error:'캐릭터를 다시 선택해 주세요.'});return true;}
        if(room.members.some(m=>m!==member&&m.character===body.character)){reply(409,{error:'다른 플레이어가 선택한 캐릭터예요.'});return true;}
        member.character=body.character;
        if(room.phase==='lobby')assignCharacters(room);
        send(room);break;
      case '/api/map':
        if(member.id!==room.host){reply(403,{error:'방장만 맵을 고를 수 있어요.'});return true;}
        if(room.phase==='playing'){reply(409,{error:'맵은 경기 전후에 변경할 수 있어요.'});return true;}
        if(!validMap(body.mapId)){reply(400,{error:'맵을 다시 선택해 주세요.'});return true;}
        room.mapId=body.mapId;
        if(room.phase==='lobby'){
          room.game.reset(room.mapId);
          assignCharacters(room);
        }
        send(room);break;
      case '/api/difficulty':
        if(member.id!==room.host){reply(403,{error:'방장만 봇 난이도를 고를 수 있어요.'});return true;}
        if(room.phase==='playing'){reply(409,{error:'봇 난이도는 경기 전후에 변경할 수 있어요.'});return true;}
        if(!validDifficulty(body.difficulty)){reply(400,{error:'봇 난이도를 다시 선택해 주세요.'});return true;}
        room.game.difficulty=body.difficulty;send(room);break;
      case '/api/start':
        if(member.id!==room.host){reply(403,{error:'방장만 시작할 수 있어요.'});return true;}
        if(room.phase==='playing'){reply(409,{error:'아직 경기가 진행 중이에요.'});return true;}
        room.game.start(room.mapId);room.game.multiplayer=true;room.game.humans=new Set(room.members.map(m=>m.id));
        room.phase='playing';room.round++;
        for(const m of room.members){m.dir=null;m.ack=0;m.commands.clear();}
        assignCharacters(room);break;
      case '/api/leave':remove(room,member);reply(200,{ok:true});return true;
      default:reply(404,{error:'알 수 없는 요청'});return true;
    }
    reply(200,{ok:true});return true;
  }
  return {api,close(){clearInterval(timer);for(const room of rooms.values())for(const m of room.members)m.stream?.end();rooms.clear();}};
}
