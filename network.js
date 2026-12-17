import {MAX_PENDING_COMMANDS} from './engine.js';

const MAX_PREDICTED_STEPS=5;

export class Network {
  constructor(onState,onError){
    this.onState=onState;this.onError=onError;this.id=0;this.token=null;this.source=null;
    this.round=null;this.phase=null;this.pending=[];this.commandId=0;this.ack=0;
  }
  async request(path,body={}) {
    const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:this.token,...body}),signal:AbortSignal.timeout(5000)});
    const data=await res.json();if(!res.ok)throw Error(data.error||'서버 연결을 확인해 주세요.');return data;
  }
  async join(code,character,mapId,difficulty){
    const data=await this.request(code?'join':'create',{code,character,mapId,difficulty});this.token=data.token;this.id=data.id;this.code=data.code;
    const source=new EventSource('/api/events?token='+encodeURIComponent(this.token));
    this.source=source;
    source.onmessage=e=>{
      if(this.source!==source)return;
      const state=JSON.parse(e.data);
      this.sync(state);this.onState(state);
    };
    source.onerror=()=>{if(this.source===source)this.onError('연결을 다시 시도 중이에요…');};
    this.timer=setInterval(()=>this.flush(),240);return data;
  }
  sync(state){
    if(this.round!==state.round||this.phase!==state.phase){
      this.round=state.round;this.phase=state.phase;this.pending=[];this.commandId=0;this.ack=0;
    }
    const ack=state.members.find(member=>member.id===this.id)?.ack??0;
    if(ack>this.ack){
      this.ack=ack;this.pending=this.pending.filter(command=>command.id>ack);
    }
  }
  predictedPlayer(game,player){
    if(!player.alive||player.trapped||!this.pending.length)return player;
    let {x,y,facing}=player;
    for(const command of this.pending){
      if(command.kind!=='move'||command.from[0]!==x||command.from[1]!==y)continue;
      const [dx,dy]=command.dir;
      if(game.walkable(x+dx,y+dy)){x+=dx;y+=dy;facing=command.dir;}
    }
    return {...player,x,y,facing};
  }
  move(from,dir){
    if(this.pending.filter(command=>command.kind==='move').length>=MAX_PREDICTED_STEPS)return false;
    return this.queue('move',dir,[from.x,from.y]);
  }
  place(dir){return this.queue('place',dir);}
  queue(kind,dir,from){
    if(!this.token||this.phase!=='playing'||this.pending.length>=MAX_PENDING_COMMANDS)return false;
    const command={id:++this.commandId,kind,dir};
    if(from)command.from=from;
    this.pending.push(command);this.flush();return true;
  }
  flush(){
    if(!this.token)return;
    const token=this.token,round=this.round;
    this.request('input',{round,commands:this.pending}).catch(error=>{
      if(this.token===token&&this.round===round)this.onError(error.message);
    });
  }
  async leave(){const token=this.token;this.dispose();if(token)await this.request('leave',{token}).catch(()=>{});}
  dispose(){
    clearInterval(this.timer);this.source?.close();this.source=null;this.token=null;this.id=0;
    this.round=null;this.phase=null;this.pending=[];this.commandId=0;this.ack=0;
  }
}
