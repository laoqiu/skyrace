function decide(s){
const n=s.t+1,p=s.me,E=s.enemies;if(!E.length)return{turn:0,task:"巡航"};
const PI=Math.PI,cl=(v,l,h)=>v<l?l:v>h?h:v,ad=d=>Math.atan2(Math.sin(d),Math.cos(d));
function shield(q){return!!(q.buffs&&q.buffs.shield>n)}
let useNow=false;
function speed(){return((p.buffs&&p.buffs.boost>n)||(useNow&&p.item==="boost"))?168:112}
function sim(t,b){
const sp=speed(),w=cl(p.omega+cl(cl(t,-1,1)*5.2-p.omega,-1.8,1.8),-5.2,5.2),a=p.a+w/40,v=sp*(b?.68:1);
return{x:cl(p.x+(Math.cos(a)*v+p.kickX)/40,24,1176),y:cl(p.y+(Math.sin(a)*v+p.kickY)/40,24,736),a,w,sp}}
function risk(t,b){
const f=sim(t,b),vx=Math.cos(f.a)*f.sp,vy=Math.sin(f.a)*f.sp;let z=0;
for(const q of E){
let rx=q.x-f.x,ry=q.y-f.y;
const ux=Math.cos(q.a)*88-vx,uy=Math.sin(q.a)*88-vy,uu=ux*ux+uy*uy+1e-6,tm=cl(-(rx*ux+ry*uy)/uu,0,.65),d=Math.hypot(rx+ux*tm,ry+uy*tm);
if(d<36)z+=(36-d)*4;
}
for(const o of s.balls){
if(o.owner===p.id&&!o.bounce)continue;
const rx=o.x-f.x,ry=o.y-f.y,ux=o.vx-vx,uy=o.vy-vy,uu=ux*ux+uy*uy+1e-6,tm=cl(-(rx*ux+ry*uy)/uu,0,.6),d=Math.hypot(rx+ux*tm,ry+uy*tm);
if(d<27)z+=(27-d)*5;
}
for(const R of s.rocks){const d=Math.hypot(R.x-f.x,R.y-f.y)-R.r-27;if(d<0)z-=d*2}
if(f.x<36||f.x>1164||f.y<36||f.y>724)z+=18;
return z}
let tgt=E[0],bs=1e9;
for(const q of E){const d=Math.hypot(q.x-p.x,q.y-p.y)+(shield(q)?240:0)-Math.min(40,q.hp);if(d<bs){bs=d;tgt=q}}
const q=tgt;
let D=Math.hypot(q.x-p.x,q.y-p.y),qa=Math.atan2(q.y-p.y,q.x-p.x),qv=92;
let lead=Math.atan2(q.y-p.y+Math.sin(q.a)*qv*D/420,q.x-p.x+Math.cos(q.a)*qv*D/420);
let turn=cl(ad(lead-p.a)*1.55-p.omega*.38,-1,1),brake=false;
const C=[[turn,0],[1,0],[-1,0],[.75,1],[-.75,1],[0,1],[.55,0],[-.55,0]];
let best=risk(turn,0),bi=0;
for(let i=1;i<C.length;i++){const z=risk(C[i][0],C[i][1]);if(z<best-.4){best=z;bi=i}}
if(bi){turn=C[bi][0];brake=!!C[bi][1]}
let task=best>12?"闪避":"追击";
if(D<72){turn=cl(ad(qa+PI*.68-p.a)+Math.sin(n*.31)*.45,-1,1);brake=true;if(p.item==="shield"&&n-p.pickedAt>=20)useNow=true;task="拉开"}
const f=sim(turn,brake),mx=f.x+Math.cos(f.a)*23,my=f.y+Math.sin(f.a)*23,fd=Math.hypot(q.x-mx,q.y-my);
const fa=Math.atan2(q.y-my+Math.sin(q.a)*qv*fd/420,q.x-mx+Math.cos(q.a)*qv*fd/420),err=Math.abs(ad(fa-f.a));
const can=p.fireWait<=1&&(p.slots>0||p.reload===1);
let blocked=false;
for(const R of s.rocks){const dx=R.x-mx,dy=R.y-my,pr=dx*Math.cos(f.a)+dy*Math.sin(f.a),sd=Math.abs(-dx*Math.sin(f.a)+dy*Math.cos(f.a));if(pr>0&&pr<fd&&sd<R.r+8){blocked=true;break}}
let fire=can&&!shield(q)&&!blocked&&((err<.075&&fd<430)||(err<.16&&fd<230));
const it=p.item;
if(!useNow&&it&&n-p.pickedAt>=20){
if(it==="shield")useNow=best>10||D<78;
else if(it==="boost")useNow=D>190||p.x<70||p.x>1130||p.y<70||p.y>690;
else if(it==="spread")useNow=can&&fd<210&&err<.18;
else if(it==="laser")useNow=fd<360&&err<.06;
else if(it==="rewind"&&n>=126)useNow=p.hp<42||best>28;
}
let drop=null,dd=1e9;
for(const d of s.drops){const z=Math.hypot(d.x-p.x,d.y-p.y);if(z<dd&&(!p.item||z<150)){dd=z;drop=d}}
if(drop&&dd<280&&best<24){
const dt=cl(ad(Math.atan2(drop.y-p.y,drop.x-p.x)-p.a)*1.6-p.omega*.35,-1,1);
if(risk(dt,0)<=best+4){turn=dt;task="抢补给";if(err>.12)fire=false}
}
if(!fire&&p.slots>1&&best<10){
for(const R of s.rocks)if(!R.big&&R.hp<3){
const d=Math.hypot(R.x-p.x,R.y-p.y);
if(d<205){const ra=Math.atan2(R.y-p.y,R.x-p.x),rt=cl(ad(ra-p.a)*1.8-p.omega*.35,-1,1),ff=sim(rt,0);if(can&&Math.abs(ad(ra-ff.a))<.1&&d<190){turn=rt;fire=true;task="碎石"}break}
}}
return{turn:cl(turn,-1,1),fire:!!fire,brake:!!brake,use:!!useNow,task};
}
