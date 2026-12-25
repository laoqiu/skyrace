function decide(s){
const n=s.t+1,p=s.me,E=s.enemies,R=s.rocks,B=s.balls,D=s.drops,H=M;
function ang(x,y){return Math.atan2(y,x)}
function nm(a){return Math.atan2(Math.sin(a),Math.cos(a))}
function cl(v,l,h){return Math.max(l,Math.min(h,v))}
function dist(x,y,o){return Math.hypot(o.x-x,o.y-y)}
function boosted(){return !!(p.buffs.boost&&p.buffs.boost>n)}
function shielded(){return !!(p.buffs.shield&&p.buffs.shield>n)}
function steer(e,w){return cl(e*2.2-w*.42,-1,1)}
function sim(t,br){
let w=p.omega,a=p.a,x=p.x,y=p.y,sp=(boosted()?168:112)*(br?.68:1);
for(let i=0;i<20;i++){
w=cl(w+cl(t*5.2-w,-1.8,1.8),-5.2,5.2);a+=w/40;
x=cl(x+(Math.cos(a)*sp+p.kickX)/40,24,1176);
y=cl(y+(Math.sin(a)*sp+p.kickY)/40,24,736);
for(const r of R){let d=Math.hypot(x-r.x,y-r.y),q=r.r+24;if(d<q){if(d<.001)d=.001;x=r.x+(x-r.x)/d*q;y=r.y+(y-r.y)/d*q}}
}
return{x,y,a}
}
function baseVel(q,boost){const v=(boost?168:112);return{x:Math.cos(q.a)*v+q.kickX,y:Math.sin(q.a)*v+q.kickY}}
function vel(q){
const o=H.get(q.id);let vx,vy;
if(o){vx=(q.x-o.x)*40;vy=(q.y-o.y)*40;let l=Math.hypot(vx,vy);if(l>220){vx*=220/l;vy*=220/l}}
else{let v=baseVel(q,false);vx=v.x;vy=v.y}
return{x:vx,y:vy}
}
function lead(q,m){
const ox=m.x+Math.cos(m.a)*23,oy=m.y+Math.sin(m.a)*23,v=vel(q);let be=9,bt=.3;
for(let t=.05;t<1.15;t+=.05){
const zx=q.x+v.x*t,zy=q.y+v.y*t,d=Math.hypot(zx-ox,zy-oy),e=Math.abs(nm(ang(zx-ox,zy-oy)-m.a));
let sc=e+Math.abs(t-d/420)*1.5;
if(sc<be){be=sc;bt=t}
}return{e:be,t:bt}
}
function clearL(x1,y1,x2,y2){
for(let i=1;i<7;i++){let x=x1+(x2-x1)*i/7,y=y1+(y2-y1)*i/7;for(const r of R)if(Math.hypot(x-r.x,y-r.y)<r.r+12)return false}return true
}
function bank(q,m){
const ox=m.x+Math.cos(m.a)*23,oy=m.y+Math.sin(m.a)*23,v=vel(q);let best=null;
for(const r of R){
if(r.big||r.hp<2)continue;
for(let tt=.08;tt<1.05;tt+=.1){
const tx=q.x+v.x*tt,ty=q.y+v.y*tt,rx=2*r.x-tx,ry=2*r.y-ty,a1=ang(rx-ox,ry-oy),e=Math.abs(nm(a1-m.a));
const l1=Math.hypot(r.x-ox,r.y-oy),l2=Math.hypot(tx-r.x,ty-r.y);
if(e<.12&&Math.abs(tt-(l1+l2)/420)<.14&&clearL(ox,oy,r.x,r.y)){
let sc=e+Math.abs(tt-(l1+l2)/420)+l1*.001;
if(!best||sc<best.s)best={a:nm(a1-m.a),s:sc,r:r.id}
}
}
}
for(const W of[{x:4},{x:1196},{y:4},{y:756}]){
for(let tt=.08;tt<1.15;tt+=.1){
const tx=q.x+v.x*tt,ty=q.y+v.y*tt,hx=W.x!==undefined?W.x:ox,hy=W.y!==undefined?W.y:oy,fx=2*hx-tx,fy=2*hy-ty,a1=ang(fx-ox,fy-oy),e=Math.abs(nm(a1-m.a));
const l1=Math.hypot(hx-ox,hy-oy),l2=Math.hypot(tx-hx,ty-hy);
if(e<.12&&Math.abs(tt-(l1+l2)/420)<.15&&clearL(ox,oy,hx,hy)){
let sc=e+Math.abs(tt-(l1+l2)/420)+l1*.0012;
if(!best||sc<best.s)best={a:nm(a1-m.a),s:sc,r:null}
}
}
}
return best
}
let target=null,ts=1e9;
for(const e of E){let d=dist(p.x,p.y,e)-(shielded()?80:0)-e.hp*.25;if(d<ts){ts=d;target=e}}
const cand=[[-1,false],[1,false],[-.7,true],[.7,true],[0,false]];
let dodge=0,danger=99,brake=false;
for(const b of B){
if(!b.bounce&&b.owner===p.id)continue;
const me=baseVel(p,boosted()),ux=b.vx-me.x,uy=b.vy-me.y,rx=b.x-p.x,ry=b.y-p.y,uu=ux*ux+uy*uy;
let tm=uu>0?cl(-(rx*ux+ry*uy)/uu,0,.65):0,cd=Math.hypot(rx+ux*tm,ry+uy*tm);
if(cd<31&&tm<.6){
let bd=-1;
for(const c of cand){const z=sim(c[0],c[1]);let md=99;for(let j=1;j<15;j++){let t=j/40;md=Math.min(md,Math.hypot(b.x+b.vx*t-z.x,b.y+b.vy*t-z.y))}if(md>bd){bd=md;dodge=c[0];brake=c[1]}}
danger=cd;break
}
}
if(!shielded())for(const e of E){const vp=vel(e),me=baseVel(p,boosted()),ux=vp.x-me.x,uy=vp.y-me.y,rx=e.x-p.x,ry=e.y-p.y,uu=ux*ux+uy*uy;let tm=uu?cl(-(rx*ux+ry*uy)/uu,0,.5):0,d=Math.hypot(rx+ux*tm,ry+uy*tm);if(d<30){dodge=e.y>p.y?1:-1;brake=true;danger=Math.min(danger,d)}}
let av=0;
for(const r of R){let d=dist(p.x,p.y,r)-r.r-26;if(d<28){let e=nm(ang(r.x-p.x,r.y-p.y)-p.a);if(Math.cos(e)<.5)av=Math.sin(e)>0?1:-1}}
let drop=null,dd=1e9;
for(const z of D){if(p.item&&p.item!=="laser"&&p.item!=="spread")continue;let d=dist(p.x,p.y,z);if(d<dd){dd=d;drop=z}}
let turn=0,fire=false,use=false,task="巡航",bk=null;
if(danger<40){turn=dodge;task="闪避"}
else if(drop&&dd<170){turn=steer(nm(ang(drop.x-p.x,drop.y-p.y)-p.a),p.omega);task="抢补给";if(dd<55)brake=true}
else if(av){turn=av;task="避障"}
else if(target){
const m=sim(0,false),A=lead(target,m),Z=bank(target,m),d=dist(p.x,p.y,target);
let ea=A.e;
if(Z&&Z.s<A.e-.03&&d>120){ea=Z.a;task="反弹";if(Math.abs(ea)<.07){fire=true;if(Z.r!==null)bk={rock:Z.r,target:target.id}}}
else{task="追击";if(A.e<.075&&d<700)fire=true}
turn=steer(ea,p.omega);
if(d<90&&!shielded()){brake=true;task="拉开"}
}
if(p.fireWait>1||(p.slots<=0&&p.reload!==1))fire=false;
if(p.item&&n-p.pickedAt>=20&&p.recallAt===0){
if(p.item==="shield"&&(danger<55||target&&dist(p.x,p.y,target)<75))use=true;
if(p.item==="boost"&&(!target||dist(p.x,p.y,target)>170))use=true;
if(p.item==="laser"&&target){const m=sim(0,false);if(Math.abs(lead(target,m).e)<.045)use=true}
if(p.item==="spread"&&target&&dist(p.x,p.y,target)<270){const m=sim(0,false);if(Math.abs(lead(target,m).e)<.18)use=true}
if(p.item==="rewind"&&p.hp<48&&n>=120&&s.back)use=true;
}
for(const q of s.planes)H.set(q.id,{x:q.x,y:q.y});
const o={turn:cl(turn,-1,1),fire:fire,brake:brake,use:use,task:task};
if(bk)o.bank=bk;
return o
}
var M=new Map();
