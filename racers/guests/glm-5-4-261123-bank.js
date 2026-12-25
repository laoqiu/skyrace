function decide(s){
const clamp=(v,l,h)=>v<l?l:v>h?h:v;
const wrap=d=>Math.atan2(Math.sin(d),Math.cos(d));
const p=s.me,n=s.t+1,z=s.zone;
if(!s.enemies.length)return{turn:0,move:{x:0,y:0},task:"悬停"};
let q=null,qd=1e9;
for(const e of s.enemies){const d=Math.hypot(e.x-p.x,e.y-p.y);if(d<qd){qd=d;q=e;}}
let tx=q.x,ty=q.y;
for(let i=0;i<3;i++){const d=Math.hypot(tx-p.x,ty-p.y),t=d/420;tx=q.x+q.vx*t;ty=q.y+q.vy*t;}
function hitT(x1,y1,x2,y2,w,pad){
const dx=x2-x1,dy=y2-y1;let t0=0,t1=1;
if(Math.abs(dx)<1e-9){if(x1<w.x-pad||x1>w.x+w.width+pad)return -1;}
else{let a=(w.x-pad-x1)/dx,b=(w.x+w.width+pad-x1)/dx;if(a>b){const c=a;a=b;b=c;}if(a>t0)t0=a;if(b<t1)t1=b;}
if(Math.abs(dy)<1e-9){if(y1<w.y-pad||y1>w.y+w.height+pad)return -1;}
else{let a=(w.y-pad-y1)/dy,b=(w.y+w.height+pad-y1)/dy;if(a>b){const c=a;a=b;b=c;}if(a>t0)t0=a;if(b<t1)t1=b;}
if(t0>t1||t1<0||t0>1)return -1;return Math.max(0,t0);}
function clear(x1,y1,x2,y2,skip){
for(const w of s.walls){if(w.id===skip)continue;if(hitT(x1,y1,x2,y2,w,4)>=0)return false;}return true;}
let aim=null,bank=null,refl=false;
if(clear(p.x,p.y,tx,ty,-1))aim=Math.atan2(ty-p.y,tx-p.x);
if(aim===null){
for(const w of s.walls){
const mir=[[2*w.x-tx,ty],[2*(w.x+w.width)-tx,ty],[tx,2*w.y-ty],[tx,2*(w.y+w.height)-ty]];
let done=false;
for(const m of mir){
const ang=Math.atan2(m[1]-p.y,m[0]-p.x);
const ra=shotReflectionAngle(w,{x:p.x,y:p.y},ang);
if(ra===null)continue;
const t=hitT(p.x,p.y,p.x+Math.cos(ang)*2400,p.y+Math.sin(ang)*2400,w,4);
if(t<0||t>1)continue;
const hx=p.x+Math.cos(ang)*2400*t,hy=p.y+Math.sin(ang)*2400*t;
if(!clear(p.x,p.y,hx,hy,w.id))continue;
if(!clear(hx,hy,tx,ty,w.id))continue;
if(Math.abs(wrap(Math.atan2(ty-hy,tx-hx)-ra))>0.09)continue;
aim=ang;bank={wall:w.id,target:q.id};refl=true;done=true;break;}
if(done)break;}
}
if(aim===null){
const bm=[[-tx,ty,0,0],[2400-tx,ty,1,0],[tx,-ty,2,0],[tx,1520-ty,3,0]];
for(const m of bm){
const ang=Math.atan2(m[1]-p.y,m[0]-p.x),c=Math.cos(ang),sn=Math.sin(ang);
let t=-1;
if(m[2]===0&&c<0)t=(4-p.x)/c;
if(m[2]===1&&c>0)t=(1196-p.x)/c;
if(m[2]===2&&sn<0)t=(4-p.y)/sn;
if(m[2]===3&&sn>0)t=(756-p.y)/sn;
if(t<=0)continue;
const hx=p.x+c*t,hy=p.y+sn*t;
if(hx<3||hx>1197||hy<3||hy>757)continue;
if(!clear(p.x,p.y,hx,hy,-1))continue;
if(!clear(hx,hy,tx,ty,-1))continue;
aim=ang;refl=true;break;}
}
let direct=true;
if(aim===null)aim=Math.atan2(ty-p.y,tx-p.x);else direct=!refl;
const err=wrap(aim-p.a);
// dodge
let avx=0,avy=0,threat=false;
for(const b of s.balls){
if(b.end<=n)continue;
if(b.owner===p.id&&b.bounce===0)continue;
const rx=b.x-p.x,ry=b.y-p.y,ux=b.vx-p.vx,uy=b.vy-p.vy;
const uu=ux*ux+uy*uy;if(uu<4)continue;
let t=clamp(-(rx*ux+ry*uy)/uu,0,0.5);
const cx=rx+ux*t,cy=ry+uy*t,d=Math.hypot(cx,cy);
if(d<48){
if(d<42&&t<0.4)threat=true;
const wgt=(48-d)/48/(t+0.08);
if(d>0.1){avx-=cx/d*wgt*60;avy-=cy/d*wgt*60;}
const sl=Math.sqrt(uu);avx+=(-uy/sl)*wgt*40;avy+=(ux/sl)*wgt*40;}
}
// zone
const cx=(z.left+z.right)/2,cy=(z.top+z.bottom)/2;
const inZone=!z.closed&&p.x>z.left+22&&p.x<z.right-22&&p.y>z.top+22&&p.y<z.bottom-22;
let mvx=0,mvy=0;
if(!inZone&&!z.closed){
mvx+=(cx-p.x)*0.06;mvy+=(cy-p.y)*0.06;
const L=120;mvx=clamp(mvx,-L,L);mvy=clamp(mvy,-L,L);
}else if(z.closed){mvx+=(600-p.x)*0.02;mvy+=(380-p.y)*0.02;}
// items
let chase=null,cd=520;
for(const d of s.drops){
if(d.end-n<50)continue;
if(d.x<z.left+15||d.x>z.right-15||d.y<z.top+15||d.y>z.bottom-15)continue;
const dd=Math.hypot(d.x-p.x,d.y-p.y);
if(dd<cd){cd=dd;chase=d;}}
if(chase&&inZone){mvx+=(chase.x-p.x)*0.05;mvy+=(chase.y-p.y)*0.05;}
// wall push-out
for(const w of s.walls){
const ex=w.x-26,ex2=w.x+w.width+26,ey=w.y-26,ey2=w.y+w.height+26;
if(p.x>ex-6&&p.x<ex2+6&&p.y>ey-6&&p.y<ey2+6){
const dl=p.x-ex,dr=ex2-p.x,dt=p.y-ey,db=ey2-p.y;
const m=Math.min(dl,dr,dt,db);
if(m===dl)mvx-=80;else if(m===dr)mvx+=80;else if(m===dt)mvy-=80;else mvy+=80;}}
// enemy separation
if(qd<90){mvx+=(p.x-q.x)/qd*90;mvy+=(p.y-q.y)/qd*90;}
// orbit / spacing
if(inZone){
const rx=(q.x-p.x)/qd,ry=(q.y-p.y)/qd;
const want=qd<260?-1:(qd>420?1:0);
mvx+=rx*want*55+mvy*0;
mvy+=ry*want*55;
mvx+=-ry*sideSign*45;mvy+=rx*sideSign*45;}
mvx+=avx;mvy+=avy;
if(p.blockedTicks>4){sideSign=-sideSign;mvx+=(Math.random?0:0);}
const L2=Math.hypot(mvx,mvy);
if(L2>110){mvx*=110/L2;mvy*=110/L2;}
// fire
const ammo=p.fireWait<=1&&(p.slots>0||p.reload===1);
const fire=ammo&&Math.abs(err)<0.06&&(direct||refl);
// items
let use=false;
if(p.item&&n-p.pickedAt>=20){
const it=p.item;
if(it==="shield"&&(threat||qd<70))use=true;
else if(it==="laser"&&Math.abs(err)<0.05&&clear(p.x,p.y,q.x,q.y,-1))use=true;
else if(it==="spread"&&qd<330&&Math.abs(err)<0.09)use=true;
else if(it==="boost"&&(!inZone||(chase&&cd>200)))use=true;
else if(it==="rewind"&&p.hp<22&&s.back&&n>=120)use=true;}
let task="追击";
if(threat)task="闪避";
else if(bank)task="反弹";
else if(chase&&inZone)task="抢补给";
else if(!inZone)task="避障";
else if(refl)task="反弹";
const turn=clamp(err*2.5-p.omega*0.15,-1,1);
const res={turn:turn,move:{x:mvx/110,y:mvy/110},fire:fire,use:use,task:task};
if(bank&&fire)res.bank=bank;
return res;
}
let sideSign=1;
