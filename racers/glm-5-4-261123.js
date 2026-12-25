function decide(s){
const p=s.me,n=s.t+1,z=s.zone;
const wrap=d=>Math.atan2(Math.sin(d),Math.cos(d));
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const cx=(z.left+z.right)/2,cy=(z.top+z.bottom)/2;
const E=s.enemies||[];
if(!E.length)return{turn:0,move:{x:0,y:0},task:"悬停"};
// pick target: nearest, prefer low hp
let q=null,best=1e9;
for(const e of E){const d=Math.hypot(e.x-p.x,e.y-p.y)+e.hp*0.5+(e.buffs&&e.buffs.shield>n?150:0);if(d<best){best=d;q=e;}}
const dx=q.x-p.x,dy=q.y-p.y,dist=Math.hypot(dx,dy)||1;
const zoneOut=z.closed||p.x<z.left||p.x>z.right||p.y<z.top||p.y>z.bottom;
const edge=Math.min(p.x-z.left,z.right-p.x,p.y-z.top,z.bottom-p.y);
// aim with lead
let t=dist/420,ax=q.x,ay=q.y;
for(let i=0;i<2;i++){ax=q.x+q.vx*t;ay=q.y+q.vy*t;t=Math.hypot(ax-p.x,ay-p.y)/420;}
const aimA=Math.atan2(ay-p.y,ax-p.x);
const err0=wrap(aimA-p.a);
let turn=clamp(err0*2.5-p.omega*0.15,-1,1);
const w=p.omega+clamp(turn*5.2-p.omega,-1.8,1.8);
const aP=p.a+w/40;
const err1=wrap(aimA-aP);
// line of sight check (walls expanded by 4)
let los=true;
{const steps=Math.floor(dist/20);const mx=p.x+Math.cos(aP)*23,my=p.y+Math.sin(aP)*23;
for(let i=1;i<=steps&&los;i++){const px=mx+dx/dist*i*20,py=my+dy/dist*i*20;
for(const wl of s.walls){if(px>wl.x-4&&px<wl.x+wl.width+4&&py>wl.y-4&&py<wl.y+wl.height+4){los=false;break;}}}}
const canFire=p.fireWait<=1&&(p.slots>0||p.reload===1)&&Math.abs(err1)<0.11&&los&&dist<520;
// muzzle not blocked
let fire=canFire;
if(fire){const mx=p.x+Math.cos(aP)*20,my=p.y+Math.sin(aP)*20;
for(const wl of s.walls){if(mx>wl.x-8&&mx<wl.x+wl.width+8&&my>wl.y-8&&my<wl.y+wl.height+8){fire=false;break;}}}
// dodge balls
let mvx=0,mvy=0,threat=0;
for(const b of s.balls){if(b.owner===p.id&&b.bounce===0)continue;
const rx=b.x-p.x,ry=b.y-p.y;const d2=rx*rx+ry*ry;if(d2>36000)continue;
const ux=(b.vx||0)-p.vx,uy=(b.vy||0)-p.vy;const uu=ux*ux+uy*uy;
const tt=clamp(-(rx*ux+ry*uy)/(uu+1e-6),0,0.5);
const px=rx+ux*tt,py=ry+uy*tt;const md=Math.hypot(px,py);
if(md<55){const wgt=(55-md)/55;if(tt<0.45)threat+=wgt;
// push perpendicular to ball velocity
const bl=Math.hypot(b.vx||1,b.vy||0)||1;
const sgn=(rx*(-(b.vy||0))+ry*(b.vx||0))>=0?1:-1;
mvx+=(-(b.vy||0)/bl)*wgt*2.2*sgn;mvy+=(b.vx||0)/bl*wgt*2.2*sgn;
if(tt<0.15){mvx-=rx/Math.hypot(rx,ry)*wgt;mvy-=ry/Math.hypot(rx,ry)*wgt;}}}
// avoid enemy body
for(const e of E){const rx=p.x-e.x,ry=p.y-e.y,d=Math.hypot(rx,ry);
if(d<70&&d>0){const w2=(70-d)/70*2.5;mvx+=rx/d*w2;mvy+=ry/d*w2;}}
// zone pull
if(z.closed){/*stay center anyway*/}
else if(zoneOut||edge<45){const w3=zoneOut?4:1.5;mvx+=(cx-p.x)*0.02*w3;mvy+=(cy-p.y)*0.02*w3;}
else if(z.moving&&edge<90){mvx+=(cx-p.x)*0.012;mvy+=(cy-p.y)*0.012;}
// walls repulsion (machine radius 24, buffer)
for(const wl of s.walls){const L=wl.x-34,R=wl.x+wl.width+34,T=wl.y-34,B=wl.y+wl.height+34;
if(p.x>L&&p.x<R&&p.y>T&&p.y<B){
const dl=p.x-L,dr=R-p.x,dt=p.y-T,db=B-p.y;
const m=Math.min(dl,dr,dt,db);
if(m===dl)mvx-=2.5;else if(m===dr)mvx+=2.5;else if(m===dt)mvy-=2.5;else mvy+=2.5;}}
// bounds
if(p.x<55)mvx+=2;if(p.x>1145)mvx-=2;if(p.y<55)mvy+=2;if(p.y>705)mvy-=2;
// stuck: force toward center
if(p.blockedTicks>3){mvx+=(cx-p.x)*0.05+Math.cos(n/20)*2;mvy+=(cy-p.y)*0.05+Math.sin(n/20)*2;}
// orbit target
const want=210;const radial=(dist-want)/dist;
const strafe=((p.id+Math.floor(n/90))%2?1:-1);
if(threat<1.2){mvx+=dx/dist*clamp(radial*1.6,-1,1);mvy+=dy/dist*clamp(radial*1.6,-1,1);
mvx+=-dy/dist*0.7*strafe;mvy+=dx/dist*0.7*strafe;}
const ml=Math.hypot(mvx,mvy);
let move;
if(ml>0.01)move={x:mvx/ml,y:mvy/ml};else move={x:0,y:0};
// items
let use=false;
const it=p.item;
if(it&&n-p.pickedAt>=20){
if(it==="shield"){use=p.hp<45||threat>0.8||dist<50;}
else if(it==="laser"){use=los&&Math.abs(err1)<0.06&&dist<650&&!(q.buffs&&q.buffs.shield>n+5);}
else if(it==="spread"){use=dist<170&&Math.abs(err1)<0.35&&los;}
else if(it==="boost"){use=dist>380||(z.moving&&edge<120);}
else if(it==="rewind"){use=p.hp<28&&n>=120&&!!s.back&&s.back.x>z.left&&s.back.x<z.right&&s.back.y>z.top&&s.back.y<z.bottom;}}
let task="追击";
if(threat>0.8)task="闪避";else if(zoneOut||edge<45)task="避障";else if(p.blockedTicks>3)task="避障";
else if(dist<170)task="拉开";else if(dist>want+120)task="追击";else task="绕飞";
// grab nearby drop if safe and not threatened
if(threat<0.5&&!zoneOut&&edge>60){
let dq=null,bd=180;
for(const dp of s.drops){const d=Math.hypot(dp.x-p.x,dp.y-p.y);
if(d<bd&&dp.x>z.left+20&&dp.x<z.right-20&&dp.y>z.top+20&&dp.y<z.bottom-20){bd=d;dq=dp;}}
if(dq){const d=Math.max(bd,1);move.x=(move.x||0)+(dq.x-p.x)/d*1.6;move.y=(move.y||0)+(dq.y-p.y)/d*1.6;
const l2=Math.hypot(move.x,move.y);move.x/=l2;move.y/=l2;task="抢补给";}}
return{turn:turn,move:move,fire:fire,use:use,task:task};
}
