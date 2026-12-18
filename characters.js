// Original Bubble Bay characters, drawn at sprite scale from the approved concepts.
// Rendering stays independent from the authoritative game state.
export const CHARACTERS = [
  {name:'민트',description:'고글을 쓴 수달 탐험가',color:'#50c6b0'},
  {name:'살구',description:'새싹 우비를 입은 오리',color:'#f4ae57'},
  {name:'로즈',description:'꽃을 가꾸는 아홀로틀',color:'#ed92ae'},
  {name:'라벤더',description:'달빛 안경의 펭귄',color:'#9b8acb'},
];

export function drawCharacter(ctx,id,x,y,{phase=0,moving=false,dx=0,dy=1,reduced=false,scale=1,alpha=1}={}) {
  const c=CHARACTERS[id],back=dy<0&&Math.abs(dy)>Math.abs(dx);
  const stride=moving&&!reduced?Math.sin(phase):0;
  const bounce=moving&&!reduced?Math.abs(stride)*2.4:0;
  const ellipse=(x,y,rx,ry,fill,stroke)=>{ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.3;ctx.stroke();}};
  const round=(x,y,w,h,r,fill)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();};
  const line=(points,color,width=1.5)=>{ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();};
  const leaf=(x,y,angle=0)=>{ctx.save();ctx.translate(x,y);ctx.rotate(angle);ellipse(0,-3.5,3,6,'#78a34e');line([[0,0],[0,-6]],'#b9d47d',1);ctx.restore();};
  const star=(x,y,r,color)=>{ctx.beginPath();for(let n=0;n<10;n++){const a=n*Math.PI/5-Math.PI/2,q=n%2?r*.45:r;ctx.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q);}ctx.closePath();ctx.fillStyle=color;ctx.fill();};
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.globalAlpha*=alpha;
  ellipse(0,22,19-bounce*.4,5,'#365e4826');
  // Feet stay anchored near the tile center while the upper body hops over them.
  for(const side of [-1,1]) {
    const sy=side*stride*4;
    round(side*9-6,13+sy,12,12,5,['#257f78','#a96542','#ce698c','#605286'][id]);
    round(side*9-6,21+sy,12,3,1.5,['#edcb70','#e7a276','#ffd5d9','#b8addf'][id]);
    if(id===0)round(side*9-5,16+sy,10,2,1,'#d5eee0');
  }
  ctx.save();ctx.translate(0,-bounce);ctx.rotate(moving&&!reduced?stride*.045:0);
  if(dx<-.1)ctx.scale(-1,1);
  // Character-specific outlines make the four silhouettes legible at 60px.
  if(id===0){ellipse(-15,12,10,6,'#5b9480');ellipse(0,4,16,19,'#408f80');}
  if(id===1){ellipse(0,3,18,20,'#f2c77a');ellipse(15,14,6,4,'#f6d58c');}
  if(id===2){ellipse(17,12,7,11,'#e67f9e');ellipse(0,4,15,19,'#e590a7');}
  if(id===3){ellipse(0,2,17,21,'#7971ad');ellipse(0,7,12,14,'#fff5df');}
  for(const side of [-1,1]) {
    ctx.save();ctx.translate(side*17,6);ctx.rotate(side*(-.3+stride*.28));
    ellipse(0,0,5,10,id===0?'#5da58b':id===1?'#ffe4a5':id===2?'#ed94ae':'#8675b4');ctx.restore();
  }
  if(id===1){ctx.beginPath();ctx.moveTo(-18,-4);ctx.lineTo(18,-4);ctx.lineTo(21,12);ctx.quadraticCurveTo(0,21,-21,12);ctx.closePath();ctx.fillStyle='#f8b759';ctx.fill();line([[-16,11],[0,16],[16,11]],'#ffe4a6',2);}
  if(id===2){round(-10,2,20,17,5,'#fff1d5');line([[-8,0],[0,4],[8,0]],'#fff6e4',2);ellipse(0,10,3,3,'#f3a0b7');leaf(2,6,.6);}
  if(id===0){round(-15,9,30,4,2,'#b79555');round(3,8,12,10,3,'#e7a54a');round(7,10,4,3,1,'#fff0bb');}
  if(id===3){ctx.beginPath();ctx.moveTo(-18,-8);ctx.lineTo(18,-8);ctx.lineTo(21,10);ctx.lineTo(-11,15);ctx.closePath();ctx.fillStyle='#aa96d2';ctx.fill();line([[-12,2],[12,8]],'#d9c5ec',2);star(9,7,5,'#f4d47c');}
  // Head, face and signature accessories.
  if(id===2)for(const side of [-1,1])for(let n=0;n<3;n++) {
    ctx.save();ctx.translate(side*19,-20+n*6);ctx.rotate(side*(n-1)*.4);ellipse(side*3,0,7,3.5,'#e980a1');ellipse(side*5,0,3,1.5,'#f6bdcf');ctx.restore();
  }
  if(id===0){ellipse(-16,-18,7,8,'#56b7a5');ellipse(16,-18,7,8,'#56b7a5');}
  ellipse(0,-13,21,21,c.color);
  ellipse(-5,-23,12,7,['#85decb','#ffd28b','#ffbad0','#b8a5df'][id]);
  if(!back){
    ellipse(0,-9,id===2?17:16,13,id===2?'#f9b4c6':'#fff0d3');
    if(id===0){ellipse(-11,-7,7,6,'#fff7df');ellipse(11,-7,7,6,'#fff7df');ellipse(0,-11,3,2,'#4b6552');line([[-13,-6],[-19,-8]],'#648674',1);line([[13,-6],[19,-8]],'#648674',1);}
    if(id===3)for(const side of [-1,1]){ellipse(side*9,-12,9,10,'#c2eef066','#7fa5ca');ellipse(side*9-2,-16,2,4,'#ffffffaa');}
    const eyeY=id===0?-14:-12;
    for(const side of [-1,1]){ellipse(side*7,eyeY,2,3,'#3b4e49');ellipse(side*10,-5,3,1.5,'#efaaa3aa');}
    if(id===1||id===3){ellipse(0,-4,id===1?6:4,3,'#efad43');line([[-3,-4],[3,-4]],'#cc883d',1);}
    else{line([[-3,-3],[0,-1],[3,-3]],'#ac7474',1.2);}
  }else{
    line([[-13,-8],[0,-4],[13,-8]],['#3a9e8d','#d69d4a','#dd7e9c','#8070af'][id],1.5);
    round(-8,0,16,15,5,id===2?'#ffe9cf':'#557d89');round(-5,3,10,9,3,'#b2eced');
  }
  if(id===0){
    leaf(-3,-34,-.8);leaf(3,-34,.6);
    line([[-19,-22],[19,-22]],'#d6ac51',4);
    for(const side of [-1,1]){round(side*10-9,-29,18,11,4,'#efc664');round(side*10-6,-27,12,7,3,'#9adce3');line([[side*10-4,-26],[side*10+1,-22]],'#f3ffff',1.5);}
  }
  if(id===1){
    ctx.beginPath();ctx.moveTo(-21,-20);ctx.quadraticCurveTo(-17,-40,1,-36);ctx.quadraticCurveTo(17,-35,21,-20);ctx.closePath();ctx.fillStyle='#edaa53';ctx.fill();
    ellipse(0,-20,26,5,'#ffca75');ellipse(-7,-30,8,3,'#ffe0a0');leaf(1,-36,.35);
  }
  if(id===2){
    leaf(-11,-32,-.9);leaf(-6,-33,.4);
    for(let n=0;n<5;n++){const a=n*Math.PI*2/5;ellipse(-10+Math.cos(a)*4,-30+Math.sin(a)*4,4,4,'#e8759c');}ellipse(-10,-30,3,3,'#ffcfba');
  }
  if(id===3){ellipse(0,-34,6,6,'#f5de9a');ellipse(3,-36,5,5,'#9b8acb');star(-10,-25,2,'#f5de9a');}
  ctx.restore();ctx.restore();
}

export class MovementTrack {
  constructor(x,y){
    this.x=x;this.y=y;this.targetX=x;this.targetY=y;this.points=[];
    this.dx=0;this.dy=1;this.phase=0;this.dust=0;this.foot=.28;this.idle=0;
  }
  snap(x,y){
    this.x=x;this.y=y;this.targetX=x;this.targetY=y;this.points.length=0;
    this.phase=0;this.dust=0;this.foot=.28;this.idle=0;
  }
  aim(x,y){
    const distance=Math.abs(x-this.targetX)+Math.abs(y-this.targetY);
    if(!distance)return;
    if(distance!==1||this.points.length>=2){this.snap(x,y);return;}
    this.points.push({x,y});this.targetX=x;this.targetY=y;
  }
  advance(budget){
    let traveled=0;
    while(budget>0&&this.points.length){
      const {x,y}=this.points[0],dx=x-this.x,dy=y-this.y;
      const distance=Math.abs(dx)+Math.abs(dy),step=Math.min(budget,distance);
      if(distance){this.dx=Math.sign(dx);this.dy=Math.sign(dy);}
      this.x+=this.dx*step;this.y+=this.dy*step;
      traveled+=step;budget-=step;
      if(step===distance){this.x=x;this.y=y;this.points.shift();}
    }
    return traveled;
  }
}

export class WalkEffects {
  constructor(){this.particles=[];}
  emit(x,y,dx,dy,color,phase,local){
    const side=Math.sin(phase)>=0?1:-1;
    this.particles.push({x:x-dx*21+dy*side*17,y:y+22-dy*24-dx*side*7,dx,dy,side,age:0,lifetime:local?.44:.36,color,local});
    if(this.particles.length>48)this.particles.shift();
  }
  draw(ctx,dt){
    this.particles=this.particles.filter(p=>(p.age+=dt)<p.lifetime);
    ctx.save();ctx.lineCap='round';
    for(const p of this.particles){
      const fade=1-(p.age/p.lifetime)**2,tail=6+36*p.age;
      const x=p.x-p.dx*tail,y=p.y-p.dy*tail;
      ctx.globalAlpha=fade*(p.local?1:.72);
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(
        x-p.dx*10+p.dy*p.side*7,y-p.dy*10-p.dx*p.side*7,x-p.dx*23,y-p.dy*23);
      ctx.strokeStyle='#18566d';ctx.lineWidth=6;ctx.stroke();
      ctx.strokeStyle=p.local?'#54d9ed':p.color;ctx.lineWidth=3.5;
      ctx.stroke();
      ctx.strokeStyle='#efffff';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(x+p.dy*5,y-p.dx*5);ctx.lineTo(x-p.dx*14+p.dy*5,y-p.dy*14-p.dx*5);ctx.stroke();
      for(let i=0;i<3;i++){
        const spread=p.side*(7+i*5+16*p.age),back=2+i*6;
        ctx.fillStyle=i===0?'#efffff':i===1?'#63e5f5':p.color;
        ctx.beginPath();
        ctx.ellipse(x-p.dx*back+p.dy*spread,y-p.dy*back-p.dx*spread-i,4-i*.65,2.5-i*.3,0,0,Math.PI*2);
        ctx.fill();ctx.strokeStyle='#18566d';ctx.lineWidth=1.2;ctx.stroke();
      }
    }
    ctx.restore();
  }
  clear(){this.particles=[];}
}
