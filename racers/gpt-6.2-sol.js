"use strict";
const C=Math.cos,S=Math.sin,A=Math.atan2,H=Math.hypot,P=Math.PI;
const clip=(x,l,h)=>Math.max(l,Math.min(h,x)),wrap=x=>A(S(x),C(x));
let side=1,mark;
function steer(a,w,h){
 let d=wrap(h-a),b=w-Math.sign(w)*1.8;
 return clip((d*29-(w*b>0?b*.8:0))/5.2,-1,1);
}
function ray(x,y,u,v,cx,cy,r){
 let dx=cx-x,dy=cy-y,m=dx*u+dy*v,z=r*r-(dx*v-dy*u)**2;
 if(z<=0)return Infinity;
 let t=m-Math.sqrt(z);
 return t>1e-5?t:Infinity;
}
function decide(s){
 const p=s.me,n=s.t+1,E=s.enemies,R=s.rocks;
 const held=p.item,ready=held&&n-p.pickedAt>=20&&!p.recallAt,sh=(p.buffs.shield||0)-n;
 const V=p.buffs.boost>n?168:112;
 function track(q,k){
  let t=k/40,v=(q.buffs.boost>s.t+k?168:112)*(q.crash?.73:.97);
  let a=q.a+q.omega*.097*(1-Math.exp(-t/.17));
  return {x:clip(q.x+(C(a)*v+q.kickX*.57)*t,24,1176),y:clip(q.y+(S(a)*v+q.kickY*.57)*t,24,736)};
 }
 let q=null,g=null,rank=-Infinity,danger=0;
 for(const e of E){
  let dx=e.x-p.x,dy=e.y-p.y,d=H(dx,dy),a=A(dy,dx),f=Math.abs(wrap(a-p.a));
  let val=-d*.10-f*9+(100-e.hp)*.25-(e.buffs.shield>n+d/10.5?65:0);
  if(val>rank){rank=val;q=e}
  if(d<225&&e.slots)
   danger=Math.max(danger,clip(1-Math.abs(wrap(a+P-e.a))/(.09+33/Math.max(30,d)),0,1)*(1-d/250));
 }
 let heading=p.a,task="巡航",dest=null,work=null,bank=null;
 if(q){
  let d=H(q.x-p.x,q.y-p.y);g=track(q,Math.max(2,d/10.5-2));
  heading=A(g.y-p.y,g.x-p.x);task="追击";
 }
 let prize=0;
 for(const r of s.drops){
  let d=H(r.x-p.x,r.y-p.y),score=220-d-(held?75:0);
  if(d/2<r.end-n&&score>prize){dest=r;prize=score}
 }
 if(dest){heading=A(dest.y-p.y,dest.x-p.x);task="抢补给"}
 else if(rank< -38){
  let z=Infinity;
  for(const r of R)if(!r.big){
   let d=H(r.x-p.x,r.y-p.y),a=A(r.y-p.y,r.x-p.x),v=d+60*r.hp+45*Math.abs(wrap(a-p.a));
   if(d<275&&v<z){work=r;z=v;heading=a;task="碎石"}
  }
 }
 const N=16,balls=[];
 for(const b of s.balls){
  if(H(b.x-p.x,b.y-p.y)>225)continue;
  let x=b.x,y=b.y,u=b.vx/40,v=b.vy/40,own=b.owner===p.id&&!b.bounce,pts=[];
  for(let i=1;i<=N&&s.t+i<b.end;i++){
   let xx=x+u,yy=y+v;
   if(xx<4||xx>1196){xx=clip(xx,4,1196);u=-u;own=false}
   if(yy<4||yy>756){yy=clip(yy,4,756);v=-v;own=false}
   x=xx;y=yy;pts[i]=!own?[x,y]:null;
  }
  balls.push(pts);if(balls.length>=24)break;
 }
 const near=E.filter(e=>H(e.x-p.x,e.y-p.y)<180);
 const frames=Array.from({length:N+1},(_,i)=>near.map(e=>track(e,i)));
 let best=-1e9,out,avoid,threat;
 for(const turn of [steer(p.a,p.omega,heading),-1,1,0,-.52,.52]){
  for(const brake of [false,true]){
   let x=p.x,y=p.y,a=p.a,w=p.omega,cost=0,risk=0,first;
   for(let i=1;i<=N;i++){
    let t=i<=7?turn:steer(a,w,danger>.24?heading+Math.sign(turn||side)*.49:heading);
    w+=clip(t*5.2-w,-1.8,1.8);a+=w/40;
    x+=(C(a)*V*(brake?.68:1)+p.kickX*.85**(i-1))/40;
    y+=(S(a)*V*(brake?.68:1)+p.kickY*.85**(i-1))/40;
    if(i===1)first={x,y,a};
    let margin=Math.min(x-24,1176-x,y-24,736-y);
    for(const r of R)margin=Math.min(margin,H(x-r.x-r.vx*i/40,y-r.y-r.vy*i/40)-r.r-24);
    cost+=Math.max(0,12-margin)*.17;
    for(let j=0;j<near.length;j++){
     let e=near[j],f=frames[i][j],d=H(x-f.x,y-f.y);
     if(sh<i||e.buffs.shield>=n+i-1)risk+=Math.max(0,37-d)*(d<24?6:1.2);
     else if(d<24)cost-=8;
    }
    if(sh<i)for(const b of balls){
     let f=b[i];if(f)risk+=Math.max(0,29-H(x-f[0],y-f[1]))*1.7
    }
   }
   let goal=work||dest||g,progress=goal?H(p.x-goal.x,p.y-goal.y)-H(x-goal.x,y-goal.y):0;
   let score=progress*.19-11*Math.abs(wrap(a-heading))-cost-risk-(brake?2:0)
    +danger*(11*Math.abs(turn)+3*turn*side);
   if(score>best){best=score;out={turn,brake,first};avoid=risk>5;threat=risk>12}
  }
 }
 let {turn,brake,first}=out;
 if(Math.abs(turn)>.65)side=Math.sign(turn);
 if(avoid)task="闪避";
 let use=false;
 if(ready&&held==="shield"&&sh<8&&(threat||danger>.44||near.some(e=>H(e.x-first.x,e.y-first.y)<36)))use=true;
 if(ready&&held==="rewind"&&n>=120&&s.back&&sh<=6&&(threat||danger>.48)){
  use=E.every(e=>H(e.x-s.back.x,e.y-s.back.y)>90);
  if(use)mark=s.back;
 }
 if(ready&&held==="boost"&&sh<=0&&!avoid&&dest&&H(dest.x-p.x,dest.y-p.y)>100)use=true;
 if(p.recallAt===n&&mark)first=mark;
 let {x,y,a}=first;
 function trace(angle,laser){
  let u=C(angle),v=S(angle),xx=x+(laser?0:23*C(a)),yy=y+(laser?0:23*S(a)),range=laser?1680:500,done=0;
  let firstRock=null;
  for(let j=0;j<(laser?4:2);j++){
   let wx=((u>0?1200:0)-xx)/u,wy=((v>0?760:0)-yy)/v;
   let t=Math.min(wx,wy,range),hit=null,stone=null;
   for(const e of s.planes){
    if(e.death||(!j&&e.id===p.id))continue;
    let lead=(done+Math.max(0,(e.x-xx)*u+(e.y-yy)*v))/10.5;
    let f=e.id===p.id?{x,y}:track(e,laser?1:1+lead);
    let h=ray(xx,yy,u,v,f.x,f.y,laser?21:17);
    if(h<t){t=h;hit=e}
   }
   for(const r of R){
    let k=laser?1:1+(done+H(r.x-xx,r.y-yy)-r.r)/10.5;
    let rx=r.x+r.vx*k/40,ry=r.y+r.vy*k/40,rad=r.r+(laser?0:4);
    let h=ray(xx,yy,u,v,rx,ry,rad);
    if(h<t){t=h;stone={r,rx,ry,rad};hit=null}
   }
   if(hit)return {hit,firstRock,steps:laser?1:(done+t)/10.5};
   if(t>=range)break;
   xx+=u*t;yy+=v*t;range-=t;done+=t;
   if(stone){
    let {r,rx,ry,rad}=stone;
    if(!j)firstRock=r;
    if(!r.big&&r.hp<=(laser?2:1))return {firstRock};
    let nx=(xx-rx)/rad,ny=(yy-ry)/rad,m=2*(u*nx+v*ny);
    u-=m*nx;v-=m*ny;
   }else{
    if(wx<=wy)u=-u;
    if(wy<=wx)v=-v;
   }
  }
  return {firstRock};
 }
 const good=f=>f.hit&&f.hit.id!==p.id&&!(f.hit.buffs.shield>n+f.steps-1);
 let fire=false;
 if(p.fireWait<=1&&(p.slots||p.reload===1)){
  let f=trace(a,false);
  fire=!!(good(f)||(!f.hit&&work&&f.firstRock===work&&(work.hp===1||p.slots>=2||!q)));
  if(fire&&good(f)&&f.firstRock){bank={rock:f.firstRock.id,target:f.hit.id};task="反弹"}
 }
 if(ready&&held==="laser"&&sh<5){let f=trace(a,true);use=!!(good(f)||(!f.hit&&work&&work.hp<=2&&f.firstRock===work))}
 if(ready&&held==="spread"&&sh<5&&q&&H(q.x-p.x,q.y-p.y)<220){
  let hits=0;
  for(let i=-2;i<=2;i++)if(good(trace(a+i*P/16,false)))hits++;
  use=hits>=2||(hits===1&&q.hp<=10);
 }
 return bank?{turn,brake,fire,use,task,bank}:{turn,brake,fire,use,task};
}
