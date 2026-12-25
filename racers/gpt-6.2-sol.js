"use strict";
function decide(s){
const p=s.me,z=s.zone,E=s.enemies,W=s.walls,n=s.t+1,H=Math.hypot,C=(v,l,h)=>Math.max(l,Math.min(h,v)),A=(a)=>Math.atan2(Math.sin(a),Math.cos(a));
const ready=p.item&&n-p.pickedAt>=20&&!p.recallAt,sh=p.buffs.shield>n;
const out=(x,y)=>z.closed||x<z.left||x>z.right||y<z.top||y>z.bottom;
function ray(x,y,u,v,L,r){
let d=L,k=0,w=null;
for(const b of W){
let a=-1e9,f=1e9,c=a,g=f,l=b.x-r,h=b.y-r;
if(Math.abs(u)>1e-8){a=(l-x)/u;f=(l+b.width+2*r-x)/u;if(a>f)[a,f]=[f,a]}else if(x<=l||x>=l+b.width+2*r)continue;
if(Math.abs(v)>1e-8){c=(h-y)/v;g=(h+b.height+2*r-y)/v;if(c>g)[c,g]=[g,c]}else if(y<=h||y>=h+b.height+2*r)continue;
const t=Math.max(a,c,0);
if(t<d&&Math.min(f,g)>t+1e-8){d=t;k=Math.abs(a-c)<1e-7?3:a>c?1:2;w=b}
}
return {d,k,w}
}
let q=null,qs=1e9,gx=600,gy=380,g=1e9;
for(const e of E){
const d=H(e.x-p.x,e.y-p.y),j=d+e.hp*.75+((e.buffs.shield||0)>n+8?90:0);
if(j<qs){qs=j;q=e}
}
const pad=z.moving?50:26,l=Math.min(600,z.left+pad),r=Math.max(600,z.right-pad),t=Math.min(380,z.top+pad),b=Math.max(380,z.bottom-pad);
gx=C(p.x,l,r);gy=C(p.y,t,b);
let urgent=!z.closed&&H(gx-p.x,gy-p.y)>3,loot=false;
if(!urgent&&q){
const x=q.x-p.x,y=q.y-p.y,d=H(x,y)||1,f=C((d-(E.length>1?265:190))/135,-1,1),j=(Math.floor(s.t/97)%2?.73:-.73);
gx=C(p.x+145*(x*f-y*j)/d,l,r);gy=C(p.y+145*(y*f+x*j)/d,t,b);
}
if(z.closed&&q){gx=(p.x+q.x)/2;gy=(p.y+q.y)/2}
for(const a of s.drops){
const d=H(a.x-p.x,a.y-p.y),j=d+(a.kind==="shield"?-55:a.kind==="laser"?-30:0);
if(j>=g||d> (urgent?105:390)||n+d*.45>=a.end||out(a.x,a.y))continue;
if(E.some(e=>H(e.x-a.x,e.y-a.y)+35<d))continue;
g=j;gx=a.x;gy=a.y;loot=true
}
let dx=gx-p.x,dy=gy-p.y,D=H(dx,dy);
if(D>10&&ray(p.x,p.y,dx/D,dy/D,D,24).w){
let best=1e9;
for(const w of W)for(let i=0;i<4;i++){
const x=w.x+(i&1?w.width+28:-28),y=w.y+(i&2?w.height+28:-28),u=x-p.x,v=y-p.y,d=H(u,v);
if(x<24||x>1176||y<24||y>736||d<5||ray(p.x,p.y,u/d,v/d,d,24).w)continue;
const j=d+H(x-gx,y-gy);
if(j<best){best=j;dx=u;dy=v}
}
}
const speed=(p.buffs.boost>n?168:112)*(out(p.x,p.y)?.5:1);
const balls=[];
for(const a of s.balls){
if(a.end<=n||H(a.x-p.x,a.y-p.y)>290)continue;
const d=H(a.vx,a.vy)||420,u=a.vx/d,v=a.vy/d,h=ray(a.x,a.y,u,v,d*.48,4);
if(a.owner!==p.id||a.bounce||h.w)balls.push([a,h.d/d,h.k]);
}
function step(x,y,u,v,m,j){
const a=m*speed-u,b=j*speed-v,f=Math.min(1,speed/10/(H(a,b)||1));
u+=a*f;v+=b*f;
const k=Math.max(1,H(u,v)/speed);
let X=C(x+u/k/40,24,1176),Y=C(y+v/k/40,24,736);
for(const w of W){
const l=w.x-24,r=w.x+w.width+24,t=w.y-24,b=w.y+w.height+24;
if(y>t+1e-7&&y<b-1e-7){if(x<=l+1e-7&&X>l)X=l;if(x>=r-1e-7&&X<r)X=r}
if(X>l+1e-7&&X<r-1e-7){if(y<=t+1e-7&&Y>t)Y=t;if(y>=b-1e-7&&Y<b)Y=b}
}
return [X,Y,(X-x)*40,(Y-y)*40]
}
let mx=0,my=0,risk=0,best=-1e9;
const ang=Math.atan2(dy,dx),len=H(dx,dy)||1;
for(let i=0;i<=12;i++){
const a=ang+i*Math.PI/6,m=i===12?0:Math.cos(a),j=i===12?0:Math.sin(a);
let x=p.x,y=p.y,u=p.vx,v=p.vy,pen=0,hit=0;
for(let k=1;k<=18;k++){
[x,y,u,v]=step(x,y,u,v,m,j);
if(k%3!==1)continue;
const T=k/40;
for(const [b,h,f] of balls){
if(b.end<=s.t+k)continue;
const R=Math.max(0,T-h),d=H(b.x+b.vx*(T-(f&1?2*R:0))-x,b.y+b.vy*(T-(f&2?2*R:0))-y);
pen+=Math.max(0,34-d)*.95;if(k<=10&&d<24)hit+=b.damage
}
for(const e of E){
const X=e.x+e.vx*T-x,Y=e.y+e.vy*T-y,d=H(X,Y);
pen+=Math.max(0,53-d)*2;
if(k<=10&&d<30)hit+=100;
if(d<245&&e.slots&&Math.abs(A(Math.atan2(-Y,-X)-e.a))<.19)pen+=2.5
}
if(out(x,y))pen+=z.closed?0:2
}
const score=((x-p.x)*dx+(y-p.y)*dy)/len*(urgent?1.6:1)-pen*(sh?.16:1)-H(m,j)*Math.max(0,10-len);
if(score>best){best=score;mx=m;my=j;risk=hit}
}
const [x,y]=step(p.x,p.y,p.vx,p.vy,mx,my);
let aim=p.a,target=0,range=0,wall=null;
if(q){
let X=q.x+q.vx/40,Y=q.y+q.vy/40;
for(let i=0;i<3;i++){
const f=C((H(X-x,Y-y)-23)/420,0,1.5);
X=C(q.x+q.vx*f,24,1176);Y=C(q.y+q.vy*f,24,736)
}
aim=Math.atan2(Y-y,X-x);range=H(X-x,Y-y);
const h=ray(x,y,Math.cos(aim),Math.sin(aim),range,4);
target=h.w?0:1;
if(h.w&&h.w.type==="panel"&&h.d>34&&h.d<230&&(urgent||p.blockedTicks>4||p.slots>=2)){wall=h.w;target=2}
if(h.w&&target===0&&range<460){
const w=h.w;
for(let i=0;i<4&&!target;i++){
const f=i<2?w.x+(i?w.width+4:-4):w.y+(i===3?w.height+4:-4);
const a=Math.atan2(i<2?Y-y:2*f-Y-y,i<2?2*f-X-x:X-x),u=Math.cos(a),v=Math.sin(a),h=ray(x,y,u,v,570,4);
if(h.w!==w||w.hp===1||h.d<48||h.k!==(i<2?1:2))continue;
const U=i<2?-u:u,V=i<2?v:-v,L=(X-x-u*h.d)*U+(Y-y-v*h.d)*V;
if(L>25&&h.d+L<570&&!ray(x+u*h.d+U*.001,y+v*h.d+V*.001,U,V,L,4).w){aim=a;target=3;range=h.d+L}
}
}
}
const err=A(aim-p.a),turn=C(err*8-p.omega*.15,-1,1),a=p.a+(p.omega+C(turn*5.2-p.omega,-1.8,1.8))/40;
const u=Math.cos(a),v=Math.sin(a),d=q?H(q.x-x,q.y-y):999;
let fire=!!target&&p.fireWait<=1&&(p.slots>0||p.reload===1)&&Math.abs(A(aim-a))<Math.min(.28,(target===3?9:15)/Math.max(30,range-23));
const h=ray(x,y,u,v,Math.max(43,range-12),4);
if(target===1&&(h.w||q.buffs.shield>n+range/10.5)||target===2&&(h.w!==wall||h.d<34)||target===3&&(!h.w||h.d<43))fire=false;
let use=false;
if(ready)switch(p.item){
case "shield":use=!sh&&(risk>0||d<40||z.closed&&p.hp<=2||out(x,y)&&p.hp<=2);break;
case "boost":use=!sh&&(urgent||loot&&g>50||risk>0||d<145);break;
case "laser":{
let X=x,Y=y,U=u,V=v,L=1680;
for(let i=0;i<4&&L>0;i++){
const B=U>0?(1200-X)/U:U<0?-X/U:1e9,F=V>0?(760-Y)/V:V<0?-Y/V:1e9,h=ray(X,Y,U,V,Math.min(L,B,F),0);
let e0=null,J=h.d;
for(const e of s.planes){
if(e.death||!i&&e.id===p.id)continue;
const R=e.x+e.vx/40-X,S=e.y+e.vy/40-Y,K=R*U+S*V,M=R*V-S*U;
if(Math.abs(M)>=20||K<0)continue;
const j=K-Math.sqrt(400-M*M);
if(j<J){J=j;e0=e}
}
if(e0){use=e0.id!==p.id&&!(e0.buffs.shield>n)&&(!sh||!risk);break}
if(h.w&&h.w.hp!==null&&h.w.hp<=2)break;
const k=h.w?h.k:B<F?1:2;
X+=U*h.d;Y+=V*h.d;L-=h.d;
if(k&1)U=-U;if(k&2)V=-V;X+=U*.001;Y+=V*.001
}
break}
case "spread":use=(!sh||!risk)&&d<155&&target===1&&Math.abs(A(aim-a))<.24;break;
case "rewind":use=!!s.back&&!sh&&n>=120&&(urgent||risk>0)&&!out(s.back.x,s.back.y)&&E.every(e=>H(e.x-s.back.x,e.y-s.back.y)>85)&&H(s.back.x-x,s.back.y-y)>105
}
return {turn,move:{x:mx,y:my},fire:!!fire,use:!!use}
}
