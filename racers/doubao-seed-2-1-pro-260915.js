function decide(s){
"use strict";
const n=s.t+1,p=s.me,es=s.enemies,rs=s.rocks,bs=s.balls,W=1200,H=760;
function cl(v,l,h){return v<l?l:v>h?h:v;}
function ad(x){return Math.atan2(Math.sin(x),Math.cos(x));}
function sh(q,t){return !!(q.buffs&&q.buffs.shield>t);}
function bo(q,t){return !!(q.buffs&&q.buffs.boost>t);}
function vel(q){const v=bo(q,n)?168:112;return{x:Math.cos(q.a)*v+(q.kickX||0),y:Math.sin(q.a)*v+(q.kickY||0)};}
function move(q,t,br,use){
 const shield=sh(p,n)||(use&&p.item==="shield"),boost=bo(p,n)||(use&&p.item==="boost");
 let om=q.omega+cl(cl(t,-1,1)*5.2-q.omega,-1.8,1.8),a=q.a+om/40,x=q.x,y=q.y;
 if(p.recallAt!==n){const v=(boost?168:112)*(br?.68:1);x+=(Math.cos(a)*v+(q.kickX||0))/40;y+=(Math.sin(a)*v+(q.kickY||0))/40;}
 x=cl(x,24,W-24);y=cl(y,24,H-24);
 for(let i=0;i<rs.length;i++){const r=rs[i],dx=x-r.x,dy=y-r.y,d=Math.hypot(dx,dy)||.01,m=r.r+24;if(d<m){x=r.x+dx/d*m;y=r.y+dy/d*m;}}
 return{x,y,a,om,shield,boost};
}
function cpa(px,py,vx,vy,ux,uy,max){
 const rx=ux-px,ry=uy-py,vv=vx*vx+vy*vy,tt=vv>1e-9?cl(-(rx*vx+ry*vy)/vv,0,max):0;
 return Math.hypot(rx+vx*tt,ry+vy*tt);
}
let T=null,tv=1e18;
for(let i=0;i<es.length;i++){const e=es[i],d=Math.hypot(e.x-p.x,e.y-p.y),ang=Math.abs(ad(Math.atan2(e.y-p.y,e.x-p.x)-p.a));
 let sc=d+ang*70;if(sh(e,n))sc+=260;if(e.hp<55)sc-=70;if(e.hp<30)sc-=80;
 if(sc<tv){tv=sc;T=e;}}
let threat=0,ux=0,uy=0;
const pv=vel(p);
for(let i=0;i<bs.length;i++){const w=bs[i];
 if(w.owner===p.id&&!w.bounce)continue;
 let wx=w.x,wy=w.y;
 if(w.owner!==p.id&&!w.bounce){wx+=w.vx*.04;wy+=w.vy*.04;}
 const d0=Math.hypot(wx-p.x,wy-p.y);if(d0>260)continue;
 const c=cpa(p.x,p.y,w.vx-pv.x,w.vy-pv.y,wx,wy,.75);
 if(c<24){const level=(24-c)*3+d0*.015;if(level>threat){threat=level;ux=wx-p.x;uy=wy-p.y;}}
}
let cr=0,cx=0,cy=0;
for(let i=0;i<es.length;i++){const e=es[i],v=vel(e),c=cpa(p.x,p.y,v.x-pv.x,v.y-pv.y,e.x,e.y,.85);
 if(c<31){const z=(31-c)*3.2;if(z>cr){cr=z;cx=e.x-p.x;cy=e.y-p.y;}}}
let rr=0,rx=0,ry=0;
for(let i=0;i<rs.length;i++){const r=rs[i],d=Math.hypot(p.x-r.x,p.y-r.y)-(r.r+24);
 if(d<46){const z=(46-d)*1.25;if(z>rr){rr=z;rx=p.x-r.x;ry=p.y-r.y;}}}
const edge=28-Math.min(p.x,p.y,W-p.x,H-p.y);
let avoid=0,sa=0;
if(threat>0){avoid=1;sa=Math.atan2(uy,ux)+(ux*pv.y-uy*pv.x>=0?-.95:.95);}
if(cr>threat*.7){avoid=1;const aa=Math.atan2(cy,cx)+(cx*pv.y-cy*pv.x>=0?-1.05:1.05);if(cr>threat){sa=aa;}else sa=ad(sa+aa)*.5;}
if(rr>8&&rr>threat*.35){avoid=1;const aa=Math.atan2(ry,rx);sa=threat?ad(sa+aa)*.5:aa;}
if(edge>0){avoid=1;let ea;
 if(p.x<40)ea=0;else if(p.x>W-40)ea=Math.PI;else if(p.y<40)ea=Math.PI/2;else ea=-Math.PI/2;
 sa=threat||cr?ad(sa+ea)*.5:ea;rr+=edge;}
const danger=threat>12||cr>22||rr>20;
let use=false;
function canUse(k){return p.item===k&&n-p.pickedAt>=20&&p.recallAt===0;}
if(canUse("shield")&&(threat>10||cr>18||(T&&Math.hypot(T.x-p.x,T.y-p.y)<105)))use=true;
if(canUse("rewind")&&n>=120&&s.back&&(p.hp<24||(p.hp<45&&threat>20)))use=true;
let drop=null,dd=1e9;
for(let i=0;i<s.drops.length;i++){const z=s.drops[i];if(z.end<=n)continue;const d=Math.hypot(z.x-p.x,z.y-p.y);
 if((!p.item||d<70)&&d<dd&&d<330){dd=d;drop=z;}}
let turn=0,brake=false,task=T?"追击":"巡航";
if(avoid){
 turn=cl(ad(sa-p.a)*2.25-p.omega*.22,-1,1);
 brake=(threat>22||cr>25)&&Math.abs(ad(sa-p.a))>.65;
 task=rr>20?"避障":(cr>0?"闪避":"闪避");
}else if(T){
 const v=vel(T),dist=Math.hypot(T.x-p.x,T.y-p.y),tm=cl(dist/420,0,1.2);
 const gx=T.x+v.x*tm,gy=T.y+v.y*tm,b=Math.atan2(gy-p.y,gx-p.x);
 let desired=b;
 if(!sh(T,n)&&dist>120&&dist<520){const side=((p.id-T.id+3)%3-1)||1;desired=b+side*.22;}
 if(dist<95)desired=b+(.55+(p.id%2)*.25);
 turn=cl(ad(desired-p.a)*2.1-p.omega*.18,-1,1);
 brake=dist<105&&Math.abs(ad(b-p.a))>.45;
 task=dist<130?"绕飞":"追击";
}else if(drop){
 const a=Math.atan2(drop.y-p.y,drop.x-p.x);turn=cl(ad(a-p.a)*2.2-p.omega*.15,-1,1);task="抢补给";
}else{
 let wa=0.004;
 if(p.x<120)wa=0;else if(p.x>W-120)wa=Math.PI;else if(p.y<100)wa=Math.PI/2;else if(p.y>H-100)wa=-Math.PI/2;
 turn=cl(ad(wa-p.a)*1.4-p.omega*.25,-1,1);task="巡航";
}
if(drop&&!avoid&&dd<300&&(!p.item||dd<90)){
 const a=Math.atan2(drop.y-p.y,drop.x-p.x);turn=cl(ad(a-p.a)*2.3-p.omega*.15,-1,1);
 if(dd<80)brake=true;task="抢补给";
}
const cur=move(p,turn,brake,use);
if(canUse("boost")&&!danger&&p.recallAt===0&&(!drop||dd>220)&&(!T||Math.hypot(T.x-p.x,T.y-p.y)>160))use=true;
let fire=false,bank=null;
function lead(e,c){
 const v=vel(e),ox=c.x+Math.cos(c.a)*23,oy=c.y+Math.sin(c.a)*23;let gx=e.x,gy=e.y,t=.3;
 for(let k=0;k<3;k++){
  const dx=gx-ox,dy=gy-oy,A=v.x*v.x+v.y*v.y-176400,B=2*(dx*v.x+dy*v.y),C=dx*dx+dy*dy,D=B*B-4*A*C;
  if(D<0)return null;let rt=(-B-Math.sqrt(D))/(2*A);if(!(rt>=0))rt=(-B+Math.sqrt(D))/(2*A);
  if(!(rt>=0&&rt<3.8))return null;t=rt;gx=e.x+v.x*rt;gy=e.y+v.y*rt;
 }
 return{x:gx,y:gy,t,err:ad(Math.atan2(gy-oy,gx-ox)-c.a),ox,oy};
}
if(T){const L=lead(T,cur),d=Math.hypot(T.x-cur.x,T.y-cur.y),can=p.fireWait<=1&&(p.slots>0||p.reload===1);
 if(L&&can&&Math.abs(L.err)<.075&&d<820&&!sh(T,n+cl(L.t*40,0,120))){
  let blocked=false,safe=true;
  for(let i=0;i<rs.length;i++){const r=rs[i],od=Math.hypot(L.ox-r.x,L.oy-r.y);
   if(od<r.r+42)blocked=true;
   if(od<560&&typeof shotReflectionAngle==="function"){let an=null;try{an=shotReflectionAngle(r,{x:L.ox,y:L.oy},cur.a);}catch(e){}
    if(an!==null){const st=Math.max(0,L.t*40-4),sx=L.ox+Math.cos(an)*10.5*st,sy=L.oy+Math.sin(an)*10.5*st;if(Math.hypot(sx-cur.x,sy-cur.y)<80)safe=false;}}
  }
  if(safe)fire=!blocked;
  if(blocked&&safe){let bk=null,bv=1e9;
   for(let i=0;i<rs.length;i++){const r=rs[i];if(r.hp===1)continue;let an=null;try{an=shotReflectionAngle(r,{x:L.ox,y:L.oy},cur.a);}catch(e){}
    if(an===null)continue;
    for(let j=0;j<es.length;j++){const e=es[j];if(sh(e,n+28))continue;const wt=cl(Math.hypot(e.x-L.ox,e.y-L.oy)/420,0,2),v=vel(e),ex=e.x+v.x*wt,ey=e.y+v.y*wt;
     const er=Math.abs(ad(Math.atan2(ey-r.y,ex-r.x)-an));if(er<.22){const val=er+Math.hypot(e.x-cur.x,e.y-cur.y)*.002;if(val<bv){bv=val;bk={rock:r.id,target:e.id};}}
   }}
   if(bk){bank=bk;fire=true;}
  }
 }
}
if(canUse("laser")&&T&&!use){const d=Math.hypot(T.x-cur.x,T.y-cur.y),e=Math.abs(ad(Math.atan2(T.y-cur.y,T.x-cur.x)-cur.a));if(e<.08&&d<560&&!sh(T,n))use=true;}
if(canUse("spread")&&T&&!use){const d=Math.hypot(T.x-cur.x,T.y-cur.y);if(d<265&&Math.abs(ad(Math.atan2(T.y-cur.y,T.x-cur.x)-cur.a))<.21&&!sh(T,n))use=true;}
if(use&&(p.item==="shield"||p.item==="boost"||p.item==="rewind")){const c2=move(p,turn,brake,true);if(Math.hypot(c2.x-cur.x,c2.y-cur.y)>0){/* no-op */}}
if(fire){task=bank?"反弹":"追击";}else if(task==="追击"&&T&&Math.hypot(T.x-cur.x,T.y-cur.y)<150)task="绕飞";
const R={turn:cl(turn,-1,1),fire:fire,brake:!!brake,use:use,task:task};
if(bank)R.bank=bank;
return R;}
