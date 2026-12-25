function decide(s){
const n=s.t+1, me=s.me, enemies=s.enemies, balls=s.balls, rocks=s.rocks, drops=s.drops;
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const TURN_RATE=5.2, MAX_CHANGE=1.8;

function predictMe(action,steps){
let w=me.omega+clamp(clamp(action.turn,-1,1)*TURN_RATE-me.omega,-MAX_CHANGE,MAX_CHANGE);
let a=me.a+w/40;
let boosted=false;
if(action.use){
if(me.item==="boost"&&n-me.pickedAt>=20)boosted=true;
}else if(me.buffs&&me.buffs.boost>n)boosted=true;
const v=(boosted?168:112)*(action.brake?0.68:1);
let x=me.x,y=me.y;
for(let i=0;i<steps;i++){
x+=(Math.cos(a)*v+me.kickX)/40;
y+=(Math.sin(a)*v+me.kickY)/40;
a+=w/40;
}
return {x,y,a,w};
}

function predictEnemy(p,steps){
if(!p)return {x:0,y:0,a:0};
let w=p.omega+clamp(clamp(0,-1,1)*TURN_RATE-p.omega,-MAX_CHANGE,MAX_CHANGE);
let a=wrap(p.a+w/40);
const boosted=(p.buffs&&p.buffs.boost>n);
const v=(boosted?168:112);
let x=p.x,y=p.y;
for(let i=0;i<steps;i++){
x+=(Math.cos(a)*v+p.kickX)/40;
y+=(Math.sin(a)*v+p.kickY)/40;
a+=w/40;
}
return {x,y,a};
}

function minDistanceToEnemies(px,py,steps){
let min=Infinity;
for(const e of enemies){
const ep=predictEnemy(e,steps);
const d=Math.hypot(px-ep.x,py-ep.y);
if(d<min)min=d;
}
return min;
}

function threatOfBall(b,px,py,pvx,pvy,steps){
let bx=b.x,by=b.y,bvx=b.vx,bvy=b.vy;
let minD=Infinity;
for(let i=0;i<steps;i++){
const rx=bx-px,ry=by-py;
const rvx=bvx-pvx,rvy=bvy-pvy;
const rdot=rx*rvx+ry*rvy;
const vdot=rvx*rvx+rvy*rvy;
let t=0;
if(vdot>0)t=clamp(-rdot/vdot,0,steps/40);
const dx=rx+rvx*t,dy=ry+rvy*t;
const d=Math.hypot(dx,dy);
if(d<minD)minD=d;
bx+=bvx/40;by+=bvy/40;
}
return minD;
}

function wouldFireAtMe(e,px,py){
if(!e)return false;
const dx=px-e.x,dy=py-e.y;
const err=wrap(Math.atan2(dy,dx)-e.a);
const distTo=Math.hypot(dx,dy);
return Math.abs(err)<0.3 && distTo<500 && e.fireWait<=1 && (e.slots>0||e.reload===1);
}

function coneHitRisk(px,py,steps){
let min=Infinity;
for(const b of balls){
if(b.owner===me.id)continue;
const d=threatOfBall(b,px,py,0,0,steps);
if(d<min)min=d;
}
return min;
}

let action={turn:0,fire:false,brake:false,use:false,task:"巡航"};
if(!enemies.length)return action;

let closestE=null,cd=Infinity;
for(const e of enemies){
const d=dist(me,e);
if(d<cd){cd=d;closestE=e;}
}
if(!closestE)return action;
const aimEnemy=closestE;

let threatLevel=0;
for(const b of balls){
if(b.owner===me.id)continue;
const rx=b.x-me.x,ry=b.y-me.y;
const rvx=b.vx,rvy=b.vy;
const vdot=rvx*rvx+rvy*rvy;
let t=0;
if(vdot>0)t=clamp(-(rx*rvx+ry*rvy)/vdot,0,0.6);
const dx=rx+rvx*t,dy=ry+rvy*t;
const d=Math.hypot(dx,dy);
if(d<45)threatLevel+=3;
else if(d<90)threatLevel+=1.5;
}

function simulateAction(candidate,steps){
const pred=predictMe(candidate,steps);
const dToEnemies=minDistanceToEnemies(pred.x,pred.y,steps);
const ballD=coneHitRisk(pred.x,pred.y,steps);
let score=dToEnemies*1.2+ballD*0.8;
if(candidate.brake)score+=5;
if(candidate.turn!==0)score+=Math.abs(candidate.turn)*0.5;
return score;
}

let bestAction={turn:0,brake:false};
let bestScore=-Infinity;
const candidates=[
{turn:-1,brake:false},{turn:-0.6,brake:false},{turn:-0.3,brake:false},
{turn:0,brake:false},{turn:0.3,brake:false},{turn:0.6,brake:false},{turn:1,brake:false},
{turn:-0.6,brake:true},{turn:0,brake:true},{turn:0.6,brake:true},
{turn:-0.3,brake:true},{turn:0.3,brake:true}
];
for(const c of candidates){
const score=simulateAction(c,20);
if(score>bestScore){bestScore=score;bestAction=c;}
}
action.turn=bestAction.turn;
action.brake=bestAction.brake;

const dx=aimEnemy.x-me.x,dy=aimEnemy.y-me.y;
const err=wrap(Math.atan2(dy,dx)-me.a);
const canFire=me.fireWait<=1&&(me.slots>0||me.reload===1);
const distanceToEnemy=Math.hypot(dx,dy);
const enemyFiring=wouldFireAtMe(aimEnemy,me.x,me.y);

if(threatLevel>2.5||enemyFiring||distanceToEnemy<140){
action.fire=false;
if(threatLevel>1)action.task="闪避";
if(enemyFiring&&Math.abs(err)<0.4)action.brake=true;
if(distanceToEnemy<110)action.brake=true;
}else{
if(canFire&&Math.abs(err)<0.15&&distanceToEnemy<560){
action.fire=true;
action.task="追击";
}else if(canFire&&Math.abs(err)<0.05&&distanceToEnemy<650){
action.fire=true;
action.task="追击";
}else{
action.task="追击";
}
}

const useItem=me.item;
if(useItem){
const usable=n-me.pickedAt>=20;
if(usable){
if(useItem==="shield"&&(threatLevel>2||distanceToEnemy<140)){
action.use=true;
}else if(useItem==="boost"&&(distanceToEnemy>300&&threatLevel<1.5)){
action.use=true;
}else if(useItem==="rewind"&&n>=120&&threatLevel>2.5){
action.use=true;
}else if(useItem==="laser"&&Math.abs(err)<0.2&&distanceToEnemy<600){
action.use=true;
action.fire=false;
}else if(useItem==="spread"&&Math.abs(err)<0.25&&distanceToEnemy<450){
action.use=true;
action.fire=false;
}
}
}
if(action.use&&useItem==="rewind"){
action.task="回溯";
}

if(action.fire&&canFire){
const aimErr=wrap(Math.atan2(aimEnemy.y-me.y,aimEnemy.x-me.x)-me.a);
if(Math.abs(aimErr)>0.25)action.fire=false;
}

let minRockDist=Infinity;
for(const r of rocks){
const d=dist(me,r)-r.r;
if(d<minRockDist)minRockDist=d;
}
if(minRockDist<35&&!action.use){
action.brake=true;
action.task="避障";
}

let targetDrop=null,dropD=Infinity;
for(const d of drops){
const dd=dist(me,d);
if(dd<dropD){dropD=dd;targetDrop=d;}
}
if(targetDrop&&dropD<200&&threatLevel<2&&distanceToEnemy>180){
const dropErr=wrap(Math.atan2(targetDrop.y-me.y,targetDrop.x-me.x)-me.a);
action.turn=clamp(dropErr*1.5,-1,1);
action.brake=false;
action.fire=false;
action.task="抢补给";
}

if(threatLevel<1&&distanceToEnemy>250&&me.slots>0){
let nearRock=null, minRD=Infinity;
for(const r of rocks){
const d=dist(me,r)-r.r;
if(d<minRD){minRD=d;nearRock=r;}
}
if(nearRock&&minRD<80){
const rockErr=wrap(Math.atan2(nearRock.y-me.y,nearRock.x-me.x)-me.a);
action.turn=clamp(rockErr*1.2,-1,1);
action.brake=false;
action.task="绕飞";
}
}

if(action.turn===undefined||isNaN(action.turn))action.turn=0;
if(action.fire!==true&&action.fire!==false)action.fire=false;
if(action.brake!==true&&action.brake!==false)action.brake=false;
if(action.use!==true&&action.use!==false)action.use=false;
return action;
}
