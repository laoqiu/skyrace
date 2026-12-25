function decide(s){
const p=s.me,n=s.t+1;
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const wrap=d=>Math.atan2(Math.sin(d),Math.cos(d));
const inRect=(x,y,w,m)=>x>w.x-m&&x<w.x+w.width+m&&y>w.y-m&&y<w.y+w.height+m;
// avoid walls: push away from expanded rects
function wallPush(x,y){
let px=0,py=0;
for(const w of s.walls){
const m=24+14;
if(inRect(x,y,w,m)){
const dl=x-(w.x-m),dr=(w.x+w.width+m)-x,dt=y-(w.y-m),db=(w.y+w.height+m)-y;
const mn=Math.min(dl,dr,dt,db);
if(mn===dl)px-=1;else if(mn===dr)px+=1;else if(mn===dt)py-=1;else py+=1;
}}
// borders
if(x<60)px+=1;if(x>1140)px-=1;if(y<60)py+=1;if(y>700)py-=1;
return[px,py];
}
// threat: incoming balls
let evx=0,evy=0,danger=0;
for(const b of s.balls){
const rx=b.x-p.x,ry=b.y-p.y,ux=b.vx-p.vx,uy=b.vy-p.vy;
const uu=ux*ux+uy*uy;if(uu<1)continue;
const t=clamp(-(rx*ux+ry*uy)/uu,0,0.6);
const cx=rx+ux*t,cy=ry+uy*t,d=Math.hypot(cx,cy);
if(d<30&&t<0.45){danger+= (30-d)*(0.5-t);
evx-=cx/(d+1);evy-=cy/(d+1);}
}
// zone
const z=s.zone;let zx=0,zy=0;
if(z&&!z.closed){
const mx=(z.left+z.right)/2,my=(z.top+z.bottom)/2;
if(p.x<z.left+50)zx=(z.left+70-p.x)/50;if(p.x>z.right-50)zx=(z.right-70-p.x)/50;
if(p.y<z.top+40)zy=(z.top+55-p.y)/40;if(p.y>z.bottom-40)zy=(z.bottom-55-p.y)/40;
}else{zx=(600-p.x)/300;zy=(380-p.y)/200;}
const outNow=z&&(z.closed||p.x<z.left||p.x>z.right||p.y<z.top||p.y>z.bottom);
if(outNow){zx=clamp(((z.left+z.right)/2-p.x)/60,-3,3);zy=clamp(((z.top+z.bottom)/2-p.y)/60,-3,3);}
// nearest enemy & aim
let q=null,qd=1e9;
for(const e of s.enemies){const d=Math.hypot(e.x-p.x,e.y-p.y);if(d<qd){qd=d;q=e;}}
let fire=false,bank=null;
let aim=p.a;
if(q){
const dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);
let t=d/420;const est=(e)=>{let tt=t;for(let i=0;i<4;i++){const ax=e.x+e.vx*tt/40-p.x,ay=e.y+e.vy*tt/40-p.y;tt=Math.hypot(ax,ay)/420;}return tt;};
t=est(q);
const tx=q.x+q.vx*t/40-p.x,ty=q.y+q.vy*t/40-p.y;
aim=Math.atan2(ty,tx);
const err=Math.abs(wrap(aim-p.a));
// check wall block on line
let blk=false;
for(const w of s.walls){
for(let f=0.2;f<1;f+=0.2){const bx=p.x+(tx-p.x)*f/d*f,by=p.y+(ty-p.y)*f/d*f;
if(inRect(bx,by,w,4)){blk=true;break;}}
if(blk)break;}
fire=!blk&&err<0.10&&d<520&&p.hp>0&&(p.fireWait<=1&&(p.slots>0||p.reload===1))&&(!q.buffs||!(q.buffs.shield>n));
}
// turn
const terr=q?wrap(aim-p.a):0;
const turn=clamp(terr*2.2-p.omega*0.12,-1,1);
// items: hunt drops
let itemT=null,itd=1e9;
for(const it of s.drops){
if(it.end&&it.end<n+30)continue;
const d=Math.hypot(it.x-p.x,it.y-p.y)+ (p.item?200:0);
if(d<itd){itd=d;itemT=it;}
}
let mvx=0,mvy=0,task="巡航";
const wantItem=itemT&&(p.hp>35||itd<150);
if(danger>4){mvx=evx*4;mvy=evy*4;task="闪避";}
else if(wantItem&&(!q||qd>200||p.item==="")){
mvx=(itemT.x-p.x)/80;mvy=(itemT.y-p.y)/80;task="抢补给";
}else if(q){
if(qd>320){mvx=(q.x-p.x)/qd*1.2;mvy=(q.y-p.y)/qd*1.2;task="追击";}
else if(qd<120){mvx=-(q.x-p.x)/qd;mvy=-(q.y-p.y)/qd;task="拉开";}
else{ // strafe orbit
const nx=(q.x-p.x)/qd,ny=(q.y-p.y)/qd;
const side=((n>>5)%2?1:-1);
mvx=-ny*side*0.9-nx*0.1;mvy=nx*side*0.9-ny*0.1;task="绕飞";
}
}else{mvx=0;mvy=0;}
// enemies collision avoidance
for(const e of s.enemies){const d=Math.hypot(e.x-p.x,e.y-p.y);
if(d<70&&d>0){mvx-=(e.x-p.x)/d*1.5;mvy-=(e.y-p.y)/d*1.5;}}
// zone pull
mvx+=clamp(zx,-2,2);mvy+=clamp(zy,-2,2);
// wall push at predicted pos
const pvx=p.vx/40*15,pvy=p.vy/40*15;
const[wx,wy]=wallPush(p.x+pvx,p.y+pvy);
mvx+=wx*2.2;mvy+=wy*2.2;
// stuck escape
if(p.blockedTicks>3){mvx+=wy||wx?0:Math.cos(p.a+Math.PI/2);mvy+=wx||wy?0:Math.sin(p.a+Math.PI/2);}
// item use logic
let use=false;
if(p.item&&n-p.pickedAt>=20){
if(p.item==="shield"&&(p.hp<45||(q&&qd<110)||danger>6||outNow))use=true;
if(p.item==="boost"&&((q&&qd>350&&task==="追击")||outNow||wantItem&&itd>250))use=true;
if(p.item==="spread"&&q&&qd<180&&Math.abs(wrap(Math.atan2(q.y-p.y,q.x-p.x)-p.a))<0.25)use=true;
if(p.item==="laser"&&q&&qd<450&&Math.abs(wrap(Math.atan2(q.y-p.y,q.x-p.x)-p.a))<0.06)use=true;
if(p.item==="rewind"&&p.hp<30)use=true;
}
const L=Math.hypot(mvx,mvy)||1;
const sc=L>1?1/L:1;
return{turn,move:{x:mvx*sc,y:mvy*sc},fire,use,task};
}
