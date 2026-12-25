let stallFrames=0, evadeFrames=0, evadeSide=1;

function decide(s){
"use strict";
const n=s.t+1,p=s.me,z=s.zone,W=s.walls||[],E=s.enemies||[],B=s.balls||[],D=s.drops||[];
const TAU=Math.PI*2;
function cl(v,l,h){return Math.max(l,Math.min(h,v));}
function norm(a){return Math.atan2(Math.sin(a),Math.cos(a));}
function dist(x,y,u,v){return Math.hypot(x-u,y-v);}
function dot(ax,ay,bx,by){return ax*bx+ay*by;}
function shielded(e,step){return !!(e.buffs&&e.buffs.shield>step);}
const boosted=!!(p.buffs&&p.buffs.boost>n),haveShield=shielded(p,n);
const outside=z.closed||p.x<z.left||p.x>z.right||p.y<z.top||p.y>z.bottom;
const spd=(boosted?168:112)*(outside?.5:1);
function sim(t,m){
 let om=p.omega+cl(cl(t,-1,1)*5.2-p.omega,-1.8,1.8),a=p.a+om/40;
 let l=Math.hypot(m.x,m.y)||1,v=spd/l,dx=m.x*v-p.vx,dy=m.y*v-p.vy,h=Math.hypot(dx,dy);
 let st=h>1e-9?Math.min(1,spd/10/h):1,vx=p.vx+dx*st,vy=p.vy+dy*st;
 let c=Math.max(1,Math.hypot(vx,vy)/spd);vx/=c;vy/=c;
 let x=p.x+vx/40,y=p.y+vy/40;
 x=cl(x,24,1176);y=cl(y,24,736);
 for(let i=0;i<W.length;i++){const w=W[i],L=w.x-24,R=w.x+w.width+24,T=w.y-24,Q=w.y+w.height+24;
  if(x>L&&x<R&&y>T&&y<Q){
   const ax=Math.min(x-L,R-x),ay=Math.min(y-T,Q-y);
   if(ax<ay)x=x<(L+R)/2?L:R;else y=y<(T+Q)/2?T:Q;
  }
 }
 return{x:x,y:y,a:a,vx:vx,vy:vy};
}
const dirs=[[0,0],[0,-1],[0,1],[-1,0],[1,0],[-.707,-.707],[.707,-.707],[-.707,.707],[.707,.707],[-.35,-1],[.35,-1],[-.35,1],[.35,1],[-1,-.35],[1,-.35],[-1,.35],[1,.35]];
let best={x:0,y:0},bs=-1e18;
for(let i=0;i<dirs.length;i++){
 const m={x:dirs[i][0],y:dirs[i][1]},q=sim(0,m);let sc=0;
 for(let j=0;j<B.length;j++){const b=B[j];
  if(b.owner===p.id&&!b.bounce)continue;
  let rx=b.x-q.x,ry=b.y-q.y,u=b.vx-q.vx,v=b.vy-q.vy,den=u*u+v*v;
  let tt=den>1e-6?cl(-dot(rx,ry,u,v)/den,0,.6):0,d=Math.hypot(rx+u*tt,ry+v*tt);
  if(d<36)sc-=(36-d)*7;
 }
 for(let j=0;j<E.length;j++){const e=E[j],d=dist(q.x,q.y,e.x,e.y);
  if(d<32)sc-=shielded(e,n)?220:420;
  if(d>95&&d<260)sc+=10;
 }
 let edge=Math.min(q.x-24,1176-q.x,q.y-24,736-q.y);
 if(edge<42)sc-=(42-edge)*3;
 for(let k=0;k<W.length;k++){const w=W[k],cx=cl(q.x,w.x-24,w.x+w.width+24),cy=cl(q.y,w.y-24,w.y+w.height+24),d=dist(q.x,q.y,cx,cy);
  if(d<34)sc-=(34-d)*2.2;
 }
 let cz=z.closed?dist(q.x,q.y,600,380):dist(q.x,q.y,cl(q.x,z.left,z.right),cl(q.y,z.top,z.bottom));
 sc-=cz*.16;
 if(!z.closed&&q.x>=z.left&&q.x<=z.right&&q.y>=z.top&&q.y<=z.bottom)sc+=28;
 if(q.x<z.left+46||q.x>z.right-46||q.y<z.top+46||q.y>z.bottom-46)sc-=18;
 for(let j=0;j<D.length;j++){const d=dist(q.x,q.y,D[j].x,D[j].y);
  if(d<230)sc+=(230-d)*.18;
 }

if(i===0){const speed=Math.hypot(p.vx,p.vy);
 if(speed<8)stallFrames++;else stallFrames=0;
 if(evadeFrames>0)evadeFrames--;
 else if(stallFrames>=28){
   let nd=null,ndd=1e18;
   for(let j=0;j<E.length;j++){const d=dist(p.x,p.y,E[j].x,E[j].y);if(d<ndd){ndd=d;nd=E[j];}}
   evadeSide=nd?((nd.y-p.y>=0)?1:-1):1;
   evadeFrames=18;stallFrames=0;
 }
}
if(evadeFrames>0){
 const ex=evadeSide*m.y,ey=-evadeSide*m.x;
 sc+=(ex+ey)*10;
}

 if(sc>bs){bs=sc;best=m;}
}
let target=null,ts=-1e18;
for(let i=0;i<E.length;i++){const e=E[i],d=dist(p.x,p.y,e.x,e.y),v=Math.hypot(e.vx,e.vy);
 let sc=900-d*.8-v*.1;
 if(shielded(e,n))sc-=360;
 if(d>480)sc-=180;
 if(e.hp<35)sc+=80;
 if(sc>ts){ts=sc;target=e;}
}
let drop=null,dd=1e18;
for(let i=0;i<D.length;i++){const d=dist(p.x,p.y,D[i].x,D[i].y);
 if((!p.item||d<150)&&d<dd){dd=d;drop=D[i];}
}
if(drop&&(!target||p.hp<48||dd<dist(p.x,p.y,target.x,target.y)*.65)){
 best.x+=(drop.x-p.x)/Math.max(1,dd);best.y+=(drop.y-p.y)/Math.max(1,dd);
}
if(p.blockedTicks>2){
 const awayX=600-p.x,awayY=380-p.y;best.x+=awayX/300;best.y+=awayY/300;
}
const bl=Math.hypot(best.x,best.y);if(bl>1){best.x/=bl;best.y/=bl;}
const fu=sim(0,best),aa=fu.a,muzzle={x:fu.x+Math.cos(aa)*23,y:fu.y+Math.sin(aa)*23};
function lead(e,t){return{x:e.x+e.vx*t,y:e.y+e.vy*t};}
function blockedPoint(x,y){
 if(x<4||x>1196||y<4||y>756)return true;
 for(let i=0;i<W.length;i++){const w=W[i];
  if(x>w.x-4&&x<w.x+w.width+4&&y>w.y-4&&y<w.y+w.height+4)return true;
 }
 return false;
}
function clearPath(a,b){
 const d=dist(a.x,a.y,b.x,b.y),steps=Math.ceil(d/12);
 for(let i=1;i<steps;i++){const x=a.x+(b.x-a.x)*i/steps,y=a.y+(b.y-a.y)*i/steps;
  if(blockedPoint(x,y))return false;
 }
 return true;
}
let fire=false,bank=null,aimErr=9,mode="";
if(target){
 for(let t=.04;t<1.45;t+=.035){const q=lead(target,t),d=dist(muzzle.x,muzzle.y,q.x,q.y);
  if(d>420*t+20)continue;
  const need=Math.atan2(q.y-muzzle.y,q.x-muzzle.x),err=Math.abs(norm(need-aa));
  if(err<.06&&clearPath(muzzle,q)){fire=true;aimErr=err;mode="direct";break;}
 }
 if(!fire){
  let bw=0,bh=null,be=.09,ba=0,bt=0,bx=0,by=0;
  for(let k=0;k<W.length;k++){const w=W[k];
   if(w.type!=="armor")continue;
   const pts=[[w.x,w.y+w.height*.5,0],[w.x+w.width,w.y+w.height*.5,0],[w.x+w.width*.5,w.y,1],[w.x+w.width*.5,w.y+w.height,1]];
   for(let j=0;j<4;j++){const hx=pts[j][0],hy=pts[j][1],inc=Math.atan2(hy-muzzle.y,hx-muzzle.x);
    if(Math.abs(norm(inc-aa))>.11)continue;
    const re=shotReflectionAngle(w,muzzle,inc);
    if(re===null||re===undefined)continue;
    for(let t=.06;t<1.25;t+=.06){const q=lead(target,t),d1=dist(muzzle.x,muzzle.y,hx,hy),d2=dist(hx,hy,q.x,q.y);
     if(Math.abs(d1+d2-420*t)>34)continue;
     const need=Math.atan2(q.y-hy,q.x-hx),err=Math.max(Math.abs(norm(inc-aa)),Math.abs(norm(need-re))*.9);
     if(err<be){const fr={x:hx+Math.cos(re)*10,y:hy+Math.sin(re)*10},hp={x:hx,y:hy};
      if(clearPath(muzzle,hp)&&clearPath(fr,q)){be=err;bh=w;ba=inc;bt=t;bx=hx;by=hy;}
     }
    }
   }
  }
  if(bh){fire=true;bank={id:bh.id,a:ba,x:bx,y:by};aimErr=be;mode="bank";bw=bh.id;}
 }
}
if(p.fireWait>1||(p.slots<=0&&p.reload!==1))fire=false;
let turn=0;
if(target){
 let want;
 if(mode==="bank")want=bank.a;
 else{const t=cl(dist(fu.x,fu.y,target.x,target.y)/420,.05,1.1),q=lead(target,t);want=Math.atan2(q.y-fu.y,q.x-fu.x);}
 turn=cl(norm(want-aa)*2.4-p.omega*.62,-1,1);
}
let use=false,task="巡航";
if(p.item==="shield"&&n-p.pickedAt>=20&&(p.hp<58||bs<-120||(target&&dist(p.x,p.y,target.x,target.y)<55)))use=true;
if(p.item==="boost"&&n-p.pickedAt>=20&&!boosted&&(drop||!target||dist(p.x,p.y,target.x,target.y)>260||outside))use=true;
if(p.item==="spread"&&n-p.pickedAt>=20&&target&&dist(p.x,p.y,target.x,target.y)<250&&aimErr<.22)use=true;
if(p.item==="laser"&&n-p.pickedAt>=20&&target&&dist(p.x,p.y,target.x,target.y)<560&&Math.abs(norm(Math.atan2(target.y-p.y,target.x-p.x)-p.a))<.09)use=true;
if(p.item==="rewind"&&n>=120&&n-p.pickedAt>=20&&s.back&&p.hp<35&&!haveShield)use=true;
if(mode==="bank")task="反弹";else if(drop)task="抢补给";else if(bs<-100)task="闪避";else if(p.blockedTicks>2)task="避障";else if(target&&dist(p.x,p.y,target.x,target.y)>330)task="拉开";else if(target)task="追击";else task="巡航";
const ret={turn:turn,move:{x:cl(best.x,-1,1),y:cl(best.y,-1,1)},fire:fire,use:use,task:task};
if(fire&&bank)ret.bank={wall:bank.id,target:target.id};
return ret;
}
