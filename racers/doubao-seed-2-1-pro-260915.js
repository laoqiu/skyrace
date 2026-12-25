function decide(s){
'use strict';
const n=s.t+1,p=s.me,z=s.zone,W=s.walls||[],B=s.balls||[],E=s.enemies||[],D=s.drops||[];
const TAU=Math.PI*2,RAD=24;
const clamp=(v,l,h)=>v<l?l:v>h?h:v;
const ang=d=>Math.atan2(Math.sin(d),Math.cos(d));
const dst=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const shield=o=>!!(o.buffs&&o.buffs.shield>n);
const boosted=o=>!!(o.buffs&&o.buffs.boost>n);
let mx=0,my=0,task='巡航',fire=false,use=false,bank=null;
function insideRect(x,y,w,h,px,py,r){return px>x-r&&px<x+w+r&&py>y-r&&py<h+r;}
function blockedAt(x,y){
 if(!(x>23.99&&x<1176.01&&y>23.99&&y<736.01))return true;
 for(let i=0;i<W.length;i++){const q=W[i];if(insideRect(q.x,q.y,q.width,q.height,x,y,RAD))return true;}
 return false;
}
function norm(x,y){const l=Math.hypot(x,y)||1;return{x:x/l,y:y/l};}
function steer(des,ks){return clamp((ang(des-p.a)-p.omega*.11)*ks,-1,1);}
function segBlock(x1,y1,x2,y2){
 const L=Math.hypot(x2-x1,y2-y1);
 if(L<.01)return blockedAt(x2,y2);
 const st=Math.min(12,Math.max(1,Math.ceil(L/7)));
 for(let i=1;i<=st;i++){
  const t=i/st;
  if(blockedAt(x1+(x2-x1)*t,y1+(y2-y1)*t))return true;
 }
 return false;
}
const outside=z.closed||p.x<z.left||p.x>z.right||p.y<z.top||p.y>z.bottom;
const speed=(boosted(p)?168:112)*(outside?.5:1);
function add(vx,vy,w){
 const l=Math.hypot(vx,vy)||1;
 mx+=vx/l*w;my+=vy/l*w;
}
function toward(x,y,w,stop){
 const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);
 if(d<(stop||0)){add(-p.vx/(speed||1),-p.vy/(speed||1),w);return;}
 add(dx/(d||1),dy/(d||1),w);
}
function away(x,y,w){
 const dx=p.x-x,dy=p.y-y,d=Math.hypot(dx,dy)||1;
 add(dx/d,dy/d,w);
}
function wallPush(x,y){
 let vx=0,vy=0;
 if(x<82)vx+=82-x;
 if(x>1118)vx-=x-1118;
 if(y<82)vy+=82-y;
 if(y>678)vy-=y-678;
 for(let i=0;i<W.length;i++){
  const q=W[i],cx=clamp(x,q.x,q.x+q.width),cy=clamp(y,q.y,q.y+q.height);
  let dx=x-cx,dy=y-cy,d=Math.hypot(dx,dy);
  if(d<70){
   if(d<.01){d=.01;dx=q.x+q.width/2-x;dy=q.y+q.height/2-y;}
   const f=(70-d)*(q.type==='armor'?1.25:.9);
   vx+=dx/d*f;vy+=dy/d*f;
  }
 }
 return norm(vx,vy);
}
let target=null,best=1e18;
for(let i=0;i<E.length;i++){
 const q=E[i],d=dst(p,q);
 let sc=d+(shield(q)?230:0)+q.hp*.9;
 if(q.hp<34&&!shield(q))sc-=125;
 if(d<90)sc-=25;
 if(sc<best){best=sc;target=q;}
}
for(let i=0;i<B.length;i++){
 const b=B[i];
 if(b.owner===p.id&&b.bounce===0)continue;
 const rx=b.x-p.x,ry=b.y-p.y,u=b.vx-p.vx,v=b.vy-p.vy,den=u*u+v*v;
 const t=den>0?clamp(-(rx*u+ry*v)/den,0,.42):0;
 const cx=rx+u*t,cy=ry+v*t,d=Math.hypot(cx,cy);
 if(d<32){
  let ax=0,ay=0;
  if(Math.abs(u)>Math.abs(v))ay=cy>=0?-1:1;else ax=cx>=0?-1:1;
  if(d<11){const l=Math.hypot(rx,ry)||1;ax=-rx/l;ay=-ry/l;}
  add(ax,ay,6.2);task='闪避';
 }
}
for(let i=0;i<E.length;i++){
 const q=E[i],d=dst(p,q);
 if(d<62){
  const dx=p.x-q.x,dy=p.y-q.y;
  add(dx/(d||1),dy/(d||1),d<35?7.5:3.8);
  if(!shield(p)&&d<49)task='闪避';
 }
}
if(p.blockedTicks>0){
 const wv=wallPush(p.x,p.y);add(wv.x,wv,5.4);
 if(p.blockedTicks>1)add(-p.vx/(speed||1),-p.vy/(speed||1),2.6);
 task='避障';
}
function zoneGoal(){
 if(z.closed)return{x:600,y:380,w:.12};
 const m=62,x=clamp(p.x,z.left+m,z.right-m),y=clamp(p.y,z.top+m,z.bottom-m);
 let w=.18;
 if(outside)w=3.8;
 else if(p.x<z.left+108||p.x>z.right-108||p.y<z.top+84||p.y>z.bottom-84)w=.85;
 if(z.moving)w+=.55;
 return{x,y,w};
}
const zg=zoneGoal();
if(z.closed)away(600,380,.22);else toward(zg.x,zg.y,zg.w,18);
if(outside&&!z.closed)task='避障';
let drop=null,ds=1e18;
for(let i=0;i<D.length;i++){
 const d=D[i],dd=dst(p,d);
 let val=dd-(d.kind==='shield'?105:d.kind==='rewind'?58:d.kind==='laser'?48:d.kind==='boost'?36:28);
 if(p.item)val+=105;
 if(d.end-n>70&&val<ds){ds=val;drop=d;}
}
if(drop&&ds<280&&!z.closed){toward(drop.x,drop.y,1.38,24);task='抢补给';}
if(target){
 const d=dst(p,target),dx=target.x-p.x,dy=target.y-p.y;
 if(d>128){add(dx/(d||1),dy/(d||1),.56);if(task==='巡航')task='追击';}
 else if(d<76){add(-dx/(d||1),-dy/(d||1),.82);if(task==='巡航')task='拉开';}
 else{
  let sv=norm(-dy,dx);
  if(((p.id*31+n*7)%190)>95){sv.x=-sv.x;sv.y=-sv.y;}
  add(sv.x,sv.y,.86);if(task==='巡航')task='绕飞';
 }
}
const wv2=wallPush(p.x,p.y);
add(wv2.x,wv2,.58);
function lead(q){
 let bt=2,bs=1e18,bx=q.x,by=q.y;
 for(let t=2;t<=66;t++){
  const qx=q.x+q.vx*t/40,qy=q.y+q.vy*t/40,l=Math.hypot(qx-p.x,qy-p.y);
  const sc=Math.abs(l-10.5*t)+t*.16;
  if(sc<bs){bs=sc;bt=t;bx=qx;by=qy;}
 }
 return{x:bx,y:by,t:bt};
}
function wallAtRay(x,y,id){
 for(let i=0;i<W.length;i++){
  const q=W[i];
  if(q.id===id&&insideRect(q.x,q.y,q.width,q.height,x,y,7))return q;
 }
 return null;
}
let turn=0,aim=0,leadData=null,direct=false,chosen=null;
if(target){
 leadData=lead(target);
 aim=Math.atan2(leadData.y-p.y,leadData.x-p.x);
 direct=Math.hypot(leadData.x-p.x,leadData.y-p.y)>28&&!segBlock(p.x,p.y,leadData.x,leadData.y);
 if(!direct&&typeof shotReflectionAngle==='function'){
  for(let i=0;i<W.length&&!chosen;i++){
   const wl=W[i];
   const base=Math.atan2(wl.y+wl.height/2-p.y,wl.x+wl.width/2-p.x);
   for(let k=-3;k<=3&&!chosen;k++){
    const ia=base+k*.16,rf=shotReflectionAngle(wl,{x:p.x,y:p.y},ia);
    if(rf===null||rf===undefined)continue;
    const hx=p.x+Math.cos(ia)*190,hy=p.y+Math.sin(ia)*190;
    if(!wallAtRay(hx,hy,wl.id))continue;
    const tx=hx+Math.cos(rf)*280,ty=hy+Math.sin(rf)*280;
    if(segBlock(hx,hy,tx,ty))continue;
    if(Math.hypot(target.x-tx,target.y-ty)<88)chosen={wall:wl.id,angle:ia};
   }
  }
 }
 if(chosen){aim=chosen.angle;bank={wall:chosen.wall,target:target.id};}
 turn=steer(aim,2.35);
 const ammo=p.fireWait<=1&&(p.slots>0||p.reload===1);
 const err=Math.abs(ang(aim-p.a));
 if(ammo&&err<(chosen?.17:.23)&&leadData.t<61&&(direct||chosen)&&!shield(target))fire=true;
}
function future(c){
 let vx=p.vx,vy=p.vy;
 const l=Math.hypot(c.x,c.y)||1,cx=c.x/l*speed,cy=c.y/l*speed;
 let dx=cx-vx,dy=cy-vy,dl=Math.hypot(dx,dy)||1;
 const st=Math.min(1,speed/10/dl);
 vx+=dx*st;vy+=dy*st;
 const cap=Math.max(1,Math.hypot(vx,vy)/(speed||1));vx/=cap;vy/=cap;
 let x=p.x+vx/20,y=p.y+vy/20,pen=0;
 if(blockedAt(x,y)){
  x=p.x+vx/40;y=p.y+vy/40;
  if(blockedAt(x,y)){x=p.x;y=p.y;pen=50;}
 }
 return{x,y,pen};
}
if(target&&Math.hypot(mx,my)>0){
 const c=[{x:mx,y:my},{x:mx*.7,y:my*.7},{x:-mx*.25,y:-my*.25},{x:p.vx/(speed||1),y:p.vy/(speed||1)},{x:0,y:0}];
 let bs=-1e18,bc=c[0];
 for(let i=0;i<c.length;i++){
  const f=future(c[i]);
  let sc=dst(f,target)-f.pen*40;
  if(!z.closed&&f.x>=z.left&&f.x<=z.right&&f.y>=z.top&&f.y<=z.bottom)sc-=22;else sc+=58;
  for(let j=0;j<B.length;j++){
   const b=B[j];
   if(b.owner===p.id&&b.bounce===0)continue;
   const rx=b.x-f.x,ry=b.y-f.y,u=b.vx-p.vx,v=b.vy-p.vy,den=u*u+v*v;
   const t=den?clamp(-(rx*u+ry*v)/den,0,.42):0,d=Math.hypot(rx+u*t,ry+v*t);
   if(d<35)sc+=(35-d)*5.5;
  }
  if(sc>bs){bs=sc;bc=c[i];}
 }
 mx=bc.x;my=bc.y;
}
if(!(Number.isFinite(mx)&&Number.isFinite(my))){mx=0;my=0;}
const ml=Math.hypot(mx,my);
if(ml>1){mx=mx/ml;my=my/ml;}
if(p.item==='shield'&&n-p.pickedAt>=20){
 let danger=p.hp<48||(target&&dst(p,target)<108);
 for(let i=0;i<B.length;i++){
  const b=B[i];
  if(b.owner===p.id)continue;
  const rx=b.x-p.x,ry=b.y-p.y,u=b.vx-p.vx,v=b.vy-p.vy,den=u*u+v*v;
  const t=den?clamp(-(rx*u+ry*v)/den,0,.35):0;
  if(Math.hypot(rx+u*t,ry+v*t)<37)danger=true;
 }
 for(let i=0;i<E.length;i++)if(dst(p,E[i])<45)danger=true;
 if(danger)use=true;
}
if(p.item==='boost'&&n-p.pickedAt>=20&&(outside||(target&&dst(p,target)>170)||(drop&&dst(p,drop)<280)))use=true;
if(p.item==='spread'&&target&&n-p.pickedAt>=20&&p.fireWait<=1&&p.slots>0&&dst(p,target)<280&&Math.abs(ang(Math.atan2(target.y-p.y,target.x-p.x)-p.a))<.18)use=true;
if(p.item==='laser'&&target&&n-p.pickedAt>=20){
 const clear=!segBlock(p.x,p.y,target.x,target.y);
 const err=Math.abs(ang(Math.atan2(target.y-p.y,target.x-p.x)-p.a));
 if(clear&&err<.12&&dst(p,target)<540&&!shield(target))use=true;
}
if(p.item==='rewind'&&!p.recallAt&&n>=140&&n-p.pickedAt>=20&&s.back){
 const b=s.back;
 const safe=!blockedAt(b.x,b.y)&&(z.closed||(b.x>=z.left&&b.x<=z.right&&b.y>=z.top&&b.y<=z.bottom));
 if(safe&&(p.hp<36||(p.hp<58&&outside&&p.zoneTicks>10)))use=true;
}
if(use&&p.item==='laser')fire=false;
const ret={turn:clamp(turn,-1,1),move:{x:mx,y:my},fire:fire,use:use,task:task};
if(bank&&fire)ret.bank=bank;
return ret;
}
