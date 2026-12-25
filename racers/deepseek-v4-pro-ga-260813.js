function decide(s){
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const norm=d=>Math.atan2(Math.sin(d),Math.cos(d));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const n=s.t+1;
const me=s.me,enemies=s.enemies,balls=s.balls,rocks=s.rocks,drops=s.drops;
const W=1200,H=760,bound=24;
let turn=0,fire=false,brake=false,use=false,task="巡航",bank=null;

const pred=(turn,brake,steps)=>{
 let a=me.a,omega=me.omega,x=me.x,y=me.y,v,boosted=me.buffs&&me.buffs.boost>n;
 for(let i=0;i<steps;i++){
  const w=omega+clamp(clamp(turn,-1,1)*5.2-omega,-1.8,1.8);
  a+=w/40;omega=w;
  v=(boosted?168:112)*(brake?0.68:1);
  x=clamp(x+Math.cos(a)*v/40,24,1176);
  y=clamp(y+Math.sin(a)*v/40,24,736);
  for(const r of rocks){
   const dx=x-r.x,dy=y-r.y,d=Math.hypot(dx,dy),min=r.r+24;
   if(d<min){if(d<1e-6){x=r.x+min;y=r.y;}else{x=r.x+dx/d*min;y=r.y+dy/d*min;}}
   x=clamp(x,24,1176);y=clamp(y,24,736);
  }
 }
 return {x,y,a,omega};
};

let target=null,minD=1e9;
for(const e of enemies){
 const d=dist(me,e);
 if(d<minD){minD=d;target=e;}
}
if(target){
 const dx=target.x-me.x,dy=target.y-me.y;
 const aim=Math.atan2(dy,dx);
 const err=norm(aim-me.a);
 const dp=target.omega||0;
 turn=clamp(err*3+Math.sin(err*10)*0.15-dp*0.2+me.omega*0.1,-1,1);
 fire=Math.abs(err)<0.14&&me.fireWait<=1&&(me.slots>0||me.reload===1);
 task="追击";
}else{
 if(enemies.length===0){task="巡航";turn=0;}
}

if(me.item==="shield"&&enemies.some(e=>dist(me,e)<100))use=true;
if(me.item==="rewind"&&me.hp<40&&n>=120)use=true;
if(me.item==="boost"&&enemies.length>0&&target){
 const f=pred(turn,false,12);
 const d=dist(f,target);
 if(d>70)use=true;
}
if(me.item==="laser"&&target&&dist(me,target)<220){
 const dx=target.x-me.x,dy=target.y-me.y;
 const aim=Math.atan2(dy,dx);
 if(Math.abs(norm(aim-me.a))<0.1)use=true;
}

let minBallD=1e9;
for(const b of balls){
 const d=dist(me,b);
 if(d<minBallD)minBallD=d;
}
if(minBallD<60){
 const away=Math.atan2(me.y-(target?target.y:0),me.x-(target?target.x:0));
 const err=norm(away-me.a);
 turn=clamp(err*2-me.omega*0.18,-1,1);
 if(minBallD<45)brake=true;
 task="闪避";
}

for(const r of rocks){
 const d=dist(me,r);
 if(d<r.r+45){
  const away=Math.atan2(me.y-r.y,me.x-r.x);
  const err=norm(away-me.a);
  turn=clamp(err*2-me.omega*0.15,-1,1);
  if(d<r.r+30)brake=true;
  task="避障";
 }
}

if(minBallD<55&&target){
 const aimToT=Math.atan2(target.y-me.y,target.x-me.x);
 if(Math.abs(norm(aimToT-me.a))<0.5&&me.fireWait<=1&&(me.slots>0||me.reload===1)){
  const pre=pred(turn,false,3);
  const dx=target.x-pre.x,dy=target.y-pre.y;
  const shot=Math.atan2(dy,dx);
  if(Math.abs(norm(shot-pre.a))<0.3)fire=true;
 }
}

if(target&&me.slots>0&&rocks.length>0){
 for(const r of rocks){
  const sx=me.x+Math.cos(me.a)*23,sy=me.y+Math.sin(me.a)*23;
  const ang=shotReflectionAngle(r,{x:sx,y:sy},me.a);
  if(ang!==null){
   const tdx=target.x-r.x,tdy=target.y-r.y;
   const targetAngle=Math.atan2(tdy,tdx);
   if(Math.abs(norm(targetAngle-ang))<0.2){
    bank={rock:r.id,target:target.id};
    fire=true;
    task="反弹";
    break;
   }
  }
 }
}

if(drops.length>0&&!me.item){
 let nearest=null,nd=1e9;
 for(const d of drops){
  const ddd=dist(me,d);
  if(ddd<nd){nd=ddd;nearest=d;}
 }
 if(nearest&&nd<200){
  const aim=Math.atan2(nearest.y-me.y,nearest.x-me.x);
  const err=norm(aim-me.a);
  turn=clamp(err*2-me.omega*0.15,-1,1);
  task="抢补给";
  if(nd<60)brake=false;
 }
}

if(target&&me.item==="spread"){
 const dx=target.x-me.x,dy=target.y-me.y;
 const aim=Math.atan2(dy,dx);
 if(Math.abs(norm(aim-me.a))<0.2&&dist(me,target)<260)use=true;
}

if(me.hp<30&&enemies.length>1){
 const nearestEnemy=enemies.reduce((a,b)=>dist(me,a)<dist(me,b)?a:b);
 const dx=nearestEnemy.x-me.x,dy=nearestEnemy.y-me.y;
 const away=norm(Math.atan2(-dy,-dx)-me.a);
 turn=clamp(away*2-me.omega*0.18,-1,1);
 task="拉开";
}

if(target&&me.hp<target.hp&&dist(me,target)<80){
 const away=norm(Math.atan2(me.y-target.y,me.x-target.x)-me.a);
 turn=clamp(away*3-me.omega*0.2,-1,1);
 if(dist(me,target)<40)brake=true;
 task="拉开";
}

if(enemies.length===0)task="巡航";
if(s.me.death)return {turn:0,task:"巡航"};

return {turn,fire,brake,use,task,bank};
}
