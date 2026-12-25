function decide(s){
"use strict";
const n=s.t+1,p=s.me,z=s.zone,W=1200,H=760,TAU=6.283185307179586;
const clamp=(v,l,h)=>v<l?l:v>h?h:v,norm=a=>Math.atan2(Math.sin(a),Math.cos(a));
const len=Math.hypot,out=z.closed||p.x<z.left||p.x>z.right||p.y<z.top||p.y>z.bottom;
const boost=!!(p.buffs&&p.buffs.boost>n),shield=!!(p.buffs&&p.buffs.shield>n);
const sp=(boost?168:112)*(out?.5:1),es=s.enemies;
function wallHit(x,y,w,pad){return x>=w.x-pad&&x<=w.x+w.width+pad&&y>=w.y-pad&&y<=w.y+w.height+pad;}
function blocked(x,y){
 if(x<24||x>1176||y<24||y>736)return 1;
 for(let i=0;i<s.walls.length;i++)if(wallHit(x,y,s.walls[i],24))return 1;
 return 0;
}
function stepMove(dx,dy){
 let x=p.x,y=p.y,nx=clamp(x+dx,24,1176),ny=clamp(y+dy,24,736);
 if(!blocked(nx,y))x=nx;
 if(!blocked(x,ny))y=ny;
 return {x,y};
}
let tgt=null,bs=1e9;
for(let i=0;i<es.length;i++){
 const q=es[i],d=len(q.x-p.x,q.y-p.y),sh=q.buffs&&q.buffs.shield>n;
 let v=d+(sh?260:0)-q.hp*1.2;
 if(q.fireWait>2)v-=20;
 if(v<bs){bs=v;tgt=q;}
}
let mx=0,my=0;
function add(ux,uy,k){mx+=ux*k;my+=uy*k;}
if(z.closed){add(600-p.x,380-p.y,.006);}
else{
 const m=42;
 if(p.x<z.left+m)add(1,0,(z.left+m-p.x)*.08);
 if(p.x>z.right-m)add(-1,0,(p.x-z.right+m)*.08);
 if(p.y<z.top+m)add(0,1,(z.top+m-p.y)*.08);
 if(p.y>z.bottom-m)add(-0,1,-(p.y-z.bottom+m)*.08);
 if(z.moving||z.nextAt&&z.nextAt-n<90){
  const cx=clamp(p.x,z.left+120,z.right-120),cy=clamp(p.y,z.top+92,z.bottom-92);
  add(cx-p.x,cy-p.y,.018);
 }
}
for(let i=0;i<s.walls.length;i++){
 const w=s.walls[i],l=w.x-24,r=w.x+w.width+24,t=w.y-24,b=w.y+w.height+24;
 if(p.x>l-55&&p.x<r+55&&p.y>t-55&&p.y<b+55){
  const dl=Math.abs(p.x-l),dr=Math.abs(p.x-r),dt=Math.abs(p.y-t),db=Math.abs(p.y-b),m=Math.min(dl,dr,dt,db);
  if(m<50){
   if(m===dl)add(-1,0,(50-m)*2.2);else if(m===dr)add(1,0,(50-m)*2.2);
   if(m===dt)add(0,-1,(50-m)*2.2);else if(m===db)add(0,1,(50-m)*2.2);
  }
 }
}
if(p.blockedTicks>1){
 const pr=[[1,0],[-1,0],[0,1],[0,-1],[.75,.75],[-.75,.75],[.75,-.75],[-.75,-.75]];
 for(let i=0;i<8;i++){
  const q=stepMove(pr[i][0]*sp/40,pr[i][1]*sp/40);
  if(len(q.x-p.x,q.y-p.y)>.22){add(pr[i][0],pr[i][1],sp);break;}
 }
}
function danger(vx,vy){
 let r=0,px=p.x+vx/40,py=p.y+vy/40;
 if(blocked(px,py))r-=260;
 if(!z.closed&&(px<z.left-30||px>z.right+30||py<z.top-30||py>z.bottom+30))r-=80;
 for(let i=0;i<s.balls.length;i++){
  const b=s.balls[i],own=b.owner===p.id;
  if(own&&!b.bounce)continue;
  const rx=b.x-p.x,ry=b.y-p.y,ux=b.vx-vx,uy=b.vy-vy,uu=ux*ux+uy*uy;
  let tt=uu?clamp(-(rx*ux+ry*uy)/uu,0,.7):0,cx=rx+ux*tt,cy=ry+uy*tt,cd=len(cx,cy);
  if(cd<38)r-=(38-cd)*9;
  if(tt<.68&&len(b.x+b.vx*.68-px,b.y+b.vy*.68-py)<40)r-=80;
 }
 for(let i=0;i<es.length;i++){
  const q=es[i],qx=q.x+q.vx/40,qy=q.y+q.vy/40,d=len(qx-px,qy-py);
  if(d<58)r-=(58-d)*3.5;
  const ea=norm(Math.atan2(qy-py,qx-px)-q.a),qd=len(qx-p.x,qy-p.y);
  if(Math.abs(ea)<.22&&qd<290)r-=70;
  if(Math.abs(ea)<.4&&qd<180)r-=25;
 }
 return r;
}
const cand=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[.72,.72],[-.72,.72],[.72,-.72],[-.72,-.72]];
let bv=danger(0,0),bx=0,by=0;
for(let i=0;i<9;i++){
 let vx=mx+cand[i][0]*sp,vy=my+cand[i][1]*sp,l2=len(vx,vy);
 if(l2>sp){vx*=sp/l2;vy*=sp/l2;}
 const sc=danger(vx,vy);
 if(sc>bv){bv=sc;bx=vx;by=vy;}
}
mx=bx;my=by;
let drop=null,ds=-1e9;
for(let i=0;i<s.drops.length;i++){
 const d=s.drops[i],dd=len(d.x-p.x,d.y-p.y);
 let v=720-dd+(d.kind==="shield"?260:0)+(d.kind==="rewind"?180:0)+(d.kind==="laser"?90:0);
 if(p.item)v-=330;
 if(d.end-n<100)v-=220;
 if(tgt&&len(d.x-tgt.x,d.y-tgt.y)<120)v+=180;
 if(v>ds){ds=v;drop=d;}
}
if(tgt){
 const dx=tgt.x-p.x,dy=tgt.y-p.y,d=len(dx,dy),aa=Math.atan2(dy,dx),re=norm(aa-p.a);
 let side=-Math.sin(re),fwd=clamp((d-190)/140,-.8,.8);
 if(Math.abs(re)<.35)side*=.35;
 if(d<105)fwd=-.85;
 add(Math.cos(aa),Math.sin(aa),sp*.48*fwd);
 add(-Math.sin(aa),Math.cos(aa),sp*.72*side);
}
if(drop&&ds>0&&(!tgt||len(tgt.x-p.x,tgt.y-p.y)>115||p.hp<62)){
 const aa=Math.atan2(drop.y-p.y,drop.x-p.x);add(Math.cos(aa),Math.sin(aa),sp*.9);
}
let ml=len(mx,my);
if(ml>sp){mx*=sp/ml;my*=sp/ml;}
if(ml<2)mx=my=0;
const pred=stepMove(mx/40,my/40);
if(len(pred.x-p.x,pred.y-p.y)<.03&&ml>0){
 const aa=Math.atan2(my,mx);mx=Math.cos(aa)*sp*.3;my=Math.sin(aa)*sp*.3;
}
let fire=false,des=p.a;
if(tgt){
 let be=9,ba=p.a;
 for(let k=0;k<18;k++){
  const tt=.05+k*.055,qx=tgt.x+tgt.vx*tt,qy=tgt.y+tgt.vy*tt;
  for(let j=-1;j<=1;j++){
   const aa=Math.atan2(qy-p.y,qx-p.x)+j*TAU,e=Math.abs(norm(aa-p.a));
   if(e<be){be=e;ba=aa;}
  }
 }
 des=ba;
 const d=len(tgt.x-p.x,tgt.y-p.y),ts=tgt.buffs&&tgt.buffs.shield>n;
 const can=p.fireWait<=1&&(p.slots>0||p.reload===1);
 if(can&&!ts&&be<.14&&d<540)fire=true;
 if(can&&!ts&&be<.22&&d<210&&bv<-100)fire=true;
}
let use=false;
if(p.item&&n-p.pickedAt>=20&&!p.recallAt){
 if(p.item==="shield"){
  const cd=tgt?len(tgt.x-p.x,tgt.y-p.y):999;
  if(bv<-180||cd<105||out&&p.hp<72||p.hp<28)use=true;
 }else if(p.item==="boost"&&!boost){
  if(out||drop&&ds>260||tgt&&len(tgt.x-p.x,tgt.y-p.y)>260)use=true;
 }else if(p.item==="laser"&&tgt){
  const e=Math.abs(norm(Math.atan2(tgt.y-p.y,tgt.x-p.x)-p.a));
  if(e<.11&&len(tgt.x-p.x,tgt.y-p.y)<610&&(tgt.hp<42||p.hp<58))use=true;
 }else if(p.item==="spread"&&tgt){
  const e=Math.abs(norm(Math.atan2(tgt.y-p.y,tgt.x-p.x)-p.a));
  if(e<.25&&len(tgt.x-p.x,tgt.y-p.y)<265)use=true;
 }else if(p.item==="rewind"&&n>=120){
  const b=s.back;
  if(b&&!blocked(b.x,b.y)&&(p.hp<40||out&&p.zoneTicks>13||bv<-250)){
   const ok=z.closed||(b.x>=z.left-80&&b.x<=z.right+80&&b.y>=z.top-80&&b.y<=z.bottom+80);
   if(ok)use=true;
  }
 }
}
if(use&&p.item==="shield"&&tgt)des=Math.atan2(tgt.y-p.y,tgt.x-p.x);
if(!tgt)des=Math.atan2(380-p.y,600-p.x);
let turn=clamp(norm(des-p.a)*2.55-p.omega*.28,-1,1);
return {turn:turn,move:{x:mx,y:my},fire:!!fire,use:!!use};
}
