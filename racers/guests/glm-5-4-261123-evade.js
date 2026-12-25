function decide(s){
const n=s.t+1,p=s.me;
const clamp=(v,l,h)=>v<l?l:v>h?h:v;
const wrap=d=>Math.atan2(Math.sin(d),Math.cos(d));
if(!s.enemies.length){
let turn=0;
for(const r of s.rocks){const d=Math.hypot(r.x-p.x,r.y-p.y);if(d<r.r+120){const ang=Math.atan2(p.y-r.y,p.x-r.x);turn=clamp(wrap(ang-p.a)*2-p.omega*0.2,-1,1);break;}}
return{turn:clamp(turn,-1,1),task:"巡航"};}
const boosted=(p.buffs&&p.buffs.boost>n);
const spd=boosted?168:112;
const mvx=Math.cos(p.a)*spd/40,mvy=Math.sin(p.a)*spd/40;
const th=[];
for(const b of s.balls){
const dx=b.x-p.x,dy=b.y-p.y,d=Math.hypot(dx,dy);
if(d>340)continue;
const ux=b.vx/40-mvx,uy=b.vy/40-mvy,uu=ux*ux+uy*uy+1e-9;
const t=clamp(-(dx*ux+dy*uy)/uu,0,30);
const cx=dx+ux*t,cy=dy+uy*t,md=Math.hypot(cx,cy);
if(md<60)th.push({x:b.x,y:b.y,vx:b.vx/40,vy:b.vy/40,rr:30,ball:true});
}
let q=null,qd=1e9;
for(const e of s.enemies){const d=Math.hypot(e.x-p.x,e.y-p.y);if(d<qd){qd=d;q=e;}}
for(const e of s.enemies){
const d=Math.hypot(e.x-p.x,e.y-p.y);
const aimErr=Math.abs(wrap(Math.atan2(p.y-e.y,p.x-e.x)-e.a));
if(d<170||(d<300&&aimErr<0.25)){
th.push({x:e.x,y:e.y,vx:Math.cos(e.a)*112/40,vy:Math.sin(e.a)*112/40,rr:42,plane:true});
}
}
for(const r of s.rocks){
const d=Math.hypot(r.x-p.x,r.y-p.y);
if(d<r.r+160)th.push({x:r.x,y:r.y,vx:r.vx/40,vy:r.vy/40,rr:r.r+26,rock:true});
}
function sim(turn,brake){
let x=p.x,y=p.y,a=p.a,om=p.omega,md=1e9;
const v=spd*(brake?0.68:1);
for(let i=1;i<=20;i++){
const w=om+clamp(clamp(turn,-1,1)*5.2-om,-1.8,1.8);
a+=w/40;om=w;
x+=Math.cos(a)*v/40;y+=Math.sin(a)*v/40;
x=clamp(x,24,1176);y=clamp(y,24,736);
const wall=Math.min(x-24,1176-x,y-24,736-y);
if(wall<40)md=Math.min(md,wall+40);
for(let j=0;j<th.length;j++){const t=th[j];
const d=Math.hypot(t.x+t.vx*i-x,t.y+t.vy*i-y)-t.rr;
if(d<md)md=d;
if(md<-30)return md;}
}
return md;
}
const base=sim(0,false);
let bt=0,bb=false,best=base;
if(base<70){
const cands=[[-1,false],[1,false],[-1,true],[1,true],[-0.6,false],[0.6,false],[0,true]];
for(const c of cands){const sc=sim(c[0],c[1])-(c[0]!==0?4:0)-(c[1]?3:0);
if(sc>best+0.5){best=sc;bt=c[0];bb=c[1];}}
}
const dodge=best<70;
let turn=dodge?bt:0,brake=dodge?bb:false,fire=false,use=false,task=dodge?"闪避":"追击";
let aim=p.a;
if(q){
let dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);
const evx=Math.cos(q.a)*112,evy=Math.sin(q.a)*112;
let t=d/420,ax=q.x,ay=q.y;
for(let i=0;i<3;i++){ax=q.x+evx*t;ay=q.y+evy*t;t=Math.hypot(ax-p.x,ay-p.y)/420;}
aim=Math.atan2(ay-p.y,ax-p.x);
if(!dodge){turn=clamp(wrap(aim-p.a)*3-p.omega*0.25,-1,1);}
const w=p.omega+clamp(clamp(turn,-1,1)*5.2-p.omega,-1.8,1.8);
const a1=p.a+w/40;
const err=Math.abs(wrap(aim-a1));
let blocked=false;
const mx=p.x+Math.cos(a1)*23,my=p.y+Math.sin(a1)*23;
const L=Math.hypot(ax-mx,ay-my);
for(const r of s.rocks){
const u=((r.x-mx)*(ax-mx)+(r.y-my)*(ay-my))/(L*L+1e-9);
if(u>0.02&&u<0.98){const cx=mx+(ax-mx)*u,cy=my+(ay-my)*u;
if(Math.hypot(r.x-cx,r.y-cy)<r.r+8){blocked=true;break;}}
}
const ammo=p.fireWait<=1&&(p.slots>0||p.reload===1);
if(ammo&&!blocked&&err<0.10&&d<500)fire=true;
if(ammo&&!blocked&&err<0.16&&d<200)fire=true;
if(p.item&&n-p.pickedAt>=20&&p.recallAt===0){
const it=p.item;
if(it==="shield"&&(best<55||((p.buffs&&p.buffs.shield<=n)&&th.some(t=>t.ball)&&best<80)))use=true;
else if(it==="laser"&&err<0.06&&d<800&&!blocked&&qd>60)use=true;
else if(it==="spread"&&err<0.12&&d<260&&!blocked)use=true;
else if(it==="boost"&&qd>380&&th.length===0)use=true;
else if(it==="rewind"&&p.hp<28&&best<60&&s.back&&n>=120)use=true;
}
if(use&&p.item==="laser")task="反击";
if(fire&&dodge)task="闪避";
}
if(!dodge&&qd>500&&th.length===0)task="拉开";
return{turn:clamp(turn,-1,1),brake:brake,fire:fire,use:use,task:task};
}
