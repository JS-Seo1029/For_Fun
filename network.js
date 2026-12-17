export class Network {
  constructor(onState,onError){this.onState=onState;this.onError=onError;this.id=0;this.token=null;this.source=null;this.dir=null;this.seq=0;}
  async request(path,body={}) {
    const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:this.token,...body}),signal:AbortSignal.timeout(5000)});
    const data=await res.json();if(!res.ok)throw Error(data.error||'서버 연결을 확인해 주세요.');return data;
  }
  async join(code,character,mapId,difficulty){
    const data=await this.request(code?'join':'create',{code,character,mapId,difficulty});this.token=data.token;this.id=data.id;this.code=data.code;
    this.source=new EventSource('/api/events?token='+encodeURIComponent(this.token));
    this.source.onmessage=e=>{this.onState(JSON.parse(e.data));};
    this.source.onerror=()=>{this.onError('연결을 다시 시도 중이에요…');};
    this.timer=setInterval(()=>this.input(this.dir),400);return data;
  }
  input(dir,place=false){if(!this.token)return;this.dir=dir;this.request('input',{dir,fallback:this.fallback||null,place,seq:++this.seq}).catch(e=>this.onError(e.message));}
  async leave(){const token=this.token;this.dispose();if(token)await this.request('leave',{token}).catch(()=>{});}
  dispose(){clearInterval(this.timer);this.source?.close();this.source=null;this.token=null;this.dir=null;this.id=0;}
}
