function decide(s){
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const wrap=d=>Math.atan2(Math.sin(d),Math.cos(d));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const W=1200,H=760,B=24;
const me=s.me;
if(!me||me.hp<=0)return{turn:0};
const n=s.t+1;
const enemies=s.enemies||[];
const rocks=s.rocks||[];
const balls=s.balls||[];
const drops=s.drops||[];
const zone=s.zone;
const meHasShield=me.buffs&&me.buffs.shield>n;
const meHasBoost=me.buffs&&me.buffs.boost>n;
function predictMove(plane,turn,brake,useBoost){
const w=plane.omega+clamp(clamp(turn,-1,1)*5.2-plane.omega,-1.8,1.8);
const a=plane.a+w/40;
const baseSpeed=(useBoost&&!plane.recallAt)?168:((plane.buffs&&plane.buffs.boost>n)?168:112);
const v=baseSpeed*(brake?0.68:1);
const out=zone.closed||plane.x<zone.left||plane.x>zone.right||plane.y<zone.top||plane.y>zone.bottom;
const vFinal=out?v*0.5:v;
return{x:plane.x+(Math.cos(a)*vFinal+(plane.kickX||0))/40,y:plane.y+(Math.sin(a)*vFinal+(plane.kickY||0))/40,a,w,v:vFinal};
}
function applyBoundsAndRocks(p){
p.x=clamp(p.x,B,W-B);
p.y=clamp(p.y,B,H-B);
for(const r of rocks){
const dx=p.x-r.x,dy=p.y-r.y;
const d=Math.hypot(dx,dy)||1e-6;
const minD=r.r+B;
if(d<minD){
p.x=r.x+dx/d*minD;
p.y=r.y+dy/d*minD;
}
}
}
function canUse(item){
return item&&n-me.pickedAt>=20&&!me.recallAt&&(item!=='rewind'||n>=120);
}
function insideZone(x,y){
if(!zone||zone.closed)return false;
return x>=zone.left&&x<=zone.right&&y>=zone.top&&y<=zone.bottom;
}
function zoneDanger(px,py){
if(!zone||zone.closed)return 1;
const margin=30;
const dx=clamp(px,zone.left,zone.right)-px;
const dy=clamp(py,zone.top,zone.bottom)-py;
const d=Math.hypot(dx,dy);
if(d<margin)return(margin-d)/margin;
return 0;
}
function pathScore(turns,brakes,steps){
let p={x:me.x,y:me.y,a:me.a,omega:me.omega,buffs:me.buffs,kickX:me.kickX,kickY:me.kickY};
let score=0;
for(let i=0;i<steps;i++){
const pred=predictMove(p,turns[i%turns.length],brakes[i%brakes.length],canUse('boost'));
p={x:pred.x,y:pred.y,a:pred.a,omega:pred.w,buffs:canUse('boost')?{boost:Infinity}:p.buffs,kickX:me.kickX,kickY:me.kickY};
applyBoundsAndRocks(p);
if(!insideZone(p.x,p.y))score-=2;
score-=zoneDanger(p.x,p.y)*0.5;
for(const r of rocks){
const d=Math.hypot(p.x-r.x,p.y-r.y);
if(d<r.r+B+15)score-=3;
}
}
return score;
}
function findBestEvasive(){
let best={score:-Infinity,turn:0,brake:false};
for(const t of[-1,-0.7,-0.3,0,0.3,0.7,1]){
for(const br of[false,true]){
let p={x:me.x,y:me.y,a:me.a,omega:me.omega,buffs:me.buffs,kickX:me.kickX,kickY:me.kickY};
let minDist=Infinity;
let boundScore=0;
for(let i=1;i<=18;i++){
const pred=predictMove(p,t,br,canUse('boost'));
p={x:pred.x,y:pred.y,a:pred.a,omega:pred.w,buffs:canUse('boost')?{boost:Infinity}:p.buffs,kickX:me.kickX,kickY:me.kickY};
applyBoundsAndRocks(p);
for(const b of balls){
if(b.owner===me.id)continue;
const bt=i/40;
const bx=b.x+b.vx*bt,by=b.y+b.vy*bt;
const d=Math.hypot(p.x-bx,p.y-by);
minDist=Math.min(minDist,d);
}
for(const e of enemies){
const d=Math.hypot(p.x-e.x,p.y-e.y);
minDist=Math.min(minDist,d);
}
if(!insideZone(p.x,p.y))boundScore-=1;
}
const score=minDist+boundScore;
if(score>best.score)best={score,turn:t,brake:br};
}
}
return best;
}
function findThreats(){
const threats=[];
for(const b of balls){
if(b.owner===me.id)continue;
const dx=b.x-me.x,dy=b.y-me.y;
const rvx=b.vx,rvVy=b.vy;
const d2=dx*dx+dy*dy;
const v2=rvx*rvx+rvVy*rvVy;
if(v2>1e-6){
const t=clamp(-(dx*rvx+dy*rvVy)/v2,0,0.8);
const px=dx+rvx*t,py=dy+rvVy*t;
const minD=Math.hypot(px,py);
if(minD<50)threats.push({ball:b,dist:minD,t});
}else if(d2<2500)threats.push({ball:b,dist:Math.sqrt(d2),t:0});
}
return threats.sort((a,b)=>a.dist-b.dist);
}
const threats=findThreats();
let bestTurn=0,bestBrake=false,use=false,fire=false,bank=null,task='巡航';
if(threats.length>0){
const ev=findBestEvasive();
bestTurn=ev.turn;
bestBrake=ev.brake;
if(threats[0].dist<30)task='闪避';
}
let target=null;
let minDist=Infinity;
for(const e of enemies){
const d=dist(me,e);
if(d<minDist){
minDist=d;
target=e;
}
}
if(!target){
const inZone=insideZone(me.x,me.y);
if(!inZone){
const cx=(zone.left+zone.right)/2,cy=(zone.top+zone.bottom)/2;
const err=wrap(Math.atan2(cy-me.y,cx-me.x)-me.a);
bestTurn=clamp(err*2-me.omega*0.12,-1,1);
bestBrake=false;
task='巡航';
}else{
const dodging=enemies.length>0;
if(dodging){
const farthest=enemies.reduce((a,b)=>dist(me,a)>dist(me,b)?a:b);
const err=wrap(Math.atan2(me.y-farthest.y,me.x-farthest.x)-me.a);
bestTurn=clamp(err*2-me.omega*0.12,-1,1);
bestBrake=false;
task='拉开';
}else{
bestTurn=0;
bestBrake=false;
task='巡航';
}
}
}else{
const mePred=predictMove(me,bestTurn,bestBrake,canUse('boost'));
const gunOrigin={x:mePred.x+Math.cos(mePred.a)*23,y:mePred.y+Math.sin(mePred.a)*23};
const targetSpeed=112;
const tGuess=clamp(minDist/420,0,0.8);
const aimX=target.x+Math.cos(target.a)*targetSpeed*tGuess;
const aimY=target.y+Math.sin(target.a)*targetSpeed*tGuess;
const aimAngle=Math.atan2(aimY-gunOrigin.y,aimX-gunOrigin.x);
const angleErr=wrap(aimAngle-mePred.a);
const canFireNow=me.fireWait<=1&&(me.slots>0||me.reload===1);
const inArc=Math.abs(angleErr)<0.15;
const blockedRocks=rocks.some(r=>{
const refl=shotReflectionAngle(r,gunOrigin,mePred.a);
return refl!==null&&Math.abs(wrap(refl-mePred.a))<0.2&&dist(gunOrigin,target)>dist(gunOrigin,r);
});
if(canFireNow&&inArc&&!blockedRocks&&minDist>35&&minDist<600){
fire=true;
task='追击';
}
for(const r of rocks){
const refl=shotReflectionAngle(r,gunOrigin,mePred.a);
if(refl!==null){
const afterRock={x:gunOrigin.x+Math.cos(refl)*Math.min(400,dist(gunOrigin,target)),y:gunOrigin.y+Math.sin(refl)*Math.min(400,dist(gunOrigin,target))};
const rockDist=Math.hypot(r.x-me.x,r.y-me.y);
if(rockDist<350&&Math.abs(wrap(Math.atan2(target.y-gunOrigin.y,target.x-gunOrigin.x)-refl))<0.25&&canFireNow){
fire=true;
bank={rock:r.id,target:target.id};
task='反弹';
break;
}
}
}
const errToTarget=wrap(Math.atan2(target.y-me.y,target.x-me.x)-me.a);
if(!fire&&!threats.length){
bestTurn=clamp(errToTarget*2-me.omega*0.15,-1,1);
bestBrake=minDist<80;
}
if(canUse(me.item)){
if(me.item==='shield'&&(threats.length>0||minDist<130)){
use=true;task='闪避';
}else if(me.item==='boost'&&minDist>120&&threats.length===0){
use=true;task='拉开';
}else if(me.item==='laser'&&minDist<600&&Math.abs(errToTarget)<0.3){
use=true;task='追击';
}else if(me.item==='spread'&&minDist<450&&Math.abs(errToTarget)<0.35){
use=true;task='追击';
}else if(me.item==='rewind'&&(me.hp<50||threats.length>1)&&n>=120){
use=true;task='闪避';
}
}
}
for(const d of drops){
const dd=dist(me,d);
if(dd<150){
const err=wrap(Math.atan2(d.y-me.y,d.x-me.x)-me.a);
bestTurn=clamp(err*2-me.omega*0.15,-1,1);
bestBrake=dd<40;
task='抢补给';
if(me.item===''&&dd<38)use=false;
break;
}
}
for(const r of rocks){
const d=dist(me,r);
if(d<r.r+B+20){
const err=wrap(Math.atan2(me.y-r.y,me.x-r.x)-me.a);
bestTurn=clamp(err*2-me.omega*0.15,-1,1);
bestBrake=false;
task='避障';
break;
}
}
const inZoneNow=insideZone(me.x,me.y);
if(!inZoneNow&&!threats.length){
const cx=(zone.left+zone.right)/2,cy=(zone.top+zone.bottom)/2;
const err=wrap(Math.atan2(cy-me.y,cx-me.x)-me.a);
bestTurn=clamp(err*2-me.omega*0.12,-1,1);
bestBrake=false;
task='巡航';
}
bestTurn=clamp(bestTurn,-1,1);
return{turn:bestTurn,fire:fire||false,brake:bestBrake||false,use,task,bank:bank||null};
}
