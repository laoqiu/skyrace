function decide(s){
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const wrap=d=>Math.atan2(Math.sin(d),Math.cos(d));
const p=s.me,n=s.t+1;
const foes=s.enemies||[],walls=s.walls||[],balls=s.balls||[];
let mx=0,my=0,fire=false,use=false;
// ---- 选敌：近距离优先，血少加权 ----
let q=null,bd=1e9;
for(const e of foes){
const d=Math.hypot(e.x-p.x,e.y-p.y);
const sc=d+(e.hp<30?-60:0);
if(sc<bd){bd=sc;q=e;}
}
const qd=q?Math.hypot(q.x-p.x,q.y-p.y):1e9;
// ---- 来弹威胁评估 ----
let thr=0,tx=0,ty=0;
for(const b of balls){
if(b.owner===p.id&&!(b.bounce>0))continue;
const rx=b.x-p.x,ry=b.y-p.y,ux=b.vx-p.vx,uy=b.vy-p.vy;
const uu=ux*ux+uy*uy;if(uu<1)continue;
const t=clamp(-(rx*ux+ry*uy)/uu,0,0.7);
const cx=rx+ux*t,cy=ry+uy*t,d=Math.hypot(cx,cy);
if(d<38){
const w=(38-d)/38*(1.1-t*1.1);
if(w>0){
thr+=w;
const L=Math.hypot(ux,uy)||1;
// 横向闪避 + 远离最近点
tx+=-uy/L*w;ty+=ux/L*w;
if(d>0.5){tx-=cx/d*w;ty-=cy/d*w;}
// 顺弹向拉开一点
tx+=ux/L*w*0.5;ty+=uy/L*w*0.5;
}
}
}
// ---- 撞机与对手瞄准规避 ----
let cd=1e9;
const sh=p.buffs&&p.buffs.shield&&p.buffs.shield>n;
for(const e of foes){
const dx=e.x-p.x,dy=e.y-p.y,d=Math.hypot(dx,dy);
if(d<cd)cd=d;
if(d<100){
const esh=e.buffs&&e.buffs.shield&&e.buffs.shield>n;
if((!sh)||esh){
const w=(100-d)/100*1.4;
if(d>1){tx+=dx/d*w;ty+=dy/d*w;}
if(d<70)thr+=0.4;
}
}
// 对手机头对准我且可能开火 -> 提前横移
if(d>60&&d<460){
const aimErr=Math.abs(wrap(Math.atan2(p.y-e.y,p.x-e.x)-e.a));
if(aimErr<0.3&&(e.slots>0||e.reload===1)){
const px=-dy/(d||1),py=dx/(d||1);
const sgn=(p.id+e.id)%2?1:-1;
const w=1-d/500;
tx+=px*sgn*w;ty+=py*sgn*w;thr+=0.4;
}
}
}
// ---- 墙体排斥与破墙推进 ----
let wallAhead=false;
if(q&&qd<400){
const dx=(q.x-p.x)/qd,dy=(q.y-p.y)/qd;
for(let i=30;i<qd;i+=24){
const x=p.x+dx*i,y=p.y+dy*i;
for(const w of walls){
if(x>w.x-8&&x<w.x+w.width+8&&y>w.y-8&&y<w.y+w.height+8){
if(w.type==="armor"){wallAhead="armor";}else if(wallAhead!==true){wallAhead=true;}
}
}
if(wallAhead==="armor")break;
}
}
for(const w of walls){
const m=30,l=w.x-m,r=w.x+w.width+m,t2=w.y-m,b2=w.y+w.height+m;
if(p.x>l&&p.x<r&&p.y>t2&&p.y<b2){
const pl=p.x-l,pr=r-p.x,pt=p.y-t2,pb=b2-p.y;
const mn=Math.min(pl,pr,pt,pb);
if(mn===pl)tx-=1.6;else if(mn===pr)tx+=1.6;
else if(mn===pt)ty-=1.6;else ty+=1.6;
}
}
// ---- 边界与安全区 ----
const z=s.zone;
if(p.x<56)tx+=1;if(p.x>1144)tx-=1;if(p.y<56)ty+=1;if(p.y>704)ty-=1;
let outRisk=0;
if(z.closed){outRisk=1.6;}
else{
const mn=Math.min(p.x-z.left,z.right-p.x,p.y-z.top,z.bottom-p.y);
if(mn<60){outRisk=mn<10?2.2:1.1;
const cx=(z.left+z.right)/2,cy=(z.top+z.bottom)/2;
const dx=cx-p.x,dy=cy-p.y,L=Math.hypot(dx,dy)||1;
tx+=dx/L*outRisk;ty+=dy/L*outRisk;
}
}
if(p.zoneTicks>12){outRisk=2.4;
const cx=(z.left+z.right)/2,cy=(z.top+z.bottom)/2;
const dx=cx-p.x,dy=cy-p.y,L=Math.hypot(dx,dy)||1;
tx+=dx/L;ty+=dy/L;
}
// ---- 道具拾取 ----
let grab=null,gd=1e9;
if(!p.item){
for(const d of s.drops||[]){
const L=Math.hypot(d.x-p.x,d.y-p.y);
if(L>560||L>gd)continue;
let contested=false;
for(const e of foes){if(Math.hypot(d.x-e.x,d.y-e.y)<L*0.7)contested=true;}
const sc=L+(contested?220:0)+(d.kind==="shield"?-40:0);
if(sc<gd){gd=sc;grab=d;}
}
}
if(grab){
const dx=grab.x-p.x,dy=grab.y-p.y,L=Math.hypot(dx,dy)||1;
const w=1/Math.max(0.6,L/300);
tx+=dx/L*w;ty+=dy/L*w;
}
// ---- 追击/拉开距离 ----
if(q){
const dx=(q.x-p.x)/(qd||1),dy=(q.y-p.y)/(qd||1);
let want;
if(sh)want=qd>90?1:0.4;
else if(qd>340)want=1;
else if(qd<150)want=-0.75;
else want=0.1;
mx=dx*want;my=dy*want;
}
mx+=tx*(0.65+thr*0.5);my+=ty*(0.65+thr*0.5);
const mlen=Math.hypot(mx,my);
if(mlen>1){mx/=mlen;my/=mlen;}
// ---- 贴墙/卡死脱困 ----
if(p.blockedTicks>4){
const sgn=((s.t>>4)%2)?1:-1;
mx=-Math.sin(p.a)*sgn+ (p.x<600?0.4:-0.4);
my=Math.cos(p.a)*sgn*0.6;
}
// ---- 瞄准与开火 ----
let turn=0,err=0,los=true;
if(q){
let t=qd/420;
for(let i=0;i<3;i++){
const fx=q.x+q.vx*t-p.x,fy=q.y+q.vy*t-p.y;
t=Math.hypot(fx,fy)/420;
}
const ta=Math.atan2(q.y+q.vy*t-p.y,q.x+q.vx*t-p.x);
const w0=p.omega+clamp(clamp(wrap(ta-p.a)*3,-1,1)*5.2-p.omega,-1.8,1.8);
err=wrap(ta-(p.a+w0/40));
turn=clamp(clamp(err*3-p.omega*0.1,-1,1),-1,1);
// 视线检查
if(qd<640){
for(let i=1;i<7;i++){
const x=p.x+(q.x-p.x)*i/7,y=p.y+(q.y-p.y)*i/7;
for(const wl of walls){
if(x>wl.x-6&&x<wl.x+wl.width+6&&y>wl.y-6&&y<wl.y+wl.height+6){
los=false;break;
}
}
if(!los)break;
}
}
const ammo=p.fireWait<=1&&(p.slots>0||p.reload===1);
if(los&&Math.abs(err)<0.11&&qd<640&&ammo)fire=true;
else if(!los&&Math.abs(err)<0.13&&ammo&&wallAhead===true&&qd<360&&p.slots>=2)fire=true;
// ---- 道具使用 ----
if(p.item&&n-p.pickedAt>=20){
if(p.item==="shield"&&(thr>0.8||cd<46||(p.hp<40&&cd<220)))use=true;
else if(p.item==="laser"&&los&&Math.abs(err)<0.06&&qd<640)use=true;
else if(p.item==="spread"&&Math.abs(err)<0.16&&qd<180&&los)use=true;
else if(p.item==="boost"&&(qd>420||outRisk>1)&&thr<0.3)use=true;
else if(p.item==="rewind"&&p.hp<28&&n>=120&&s.back){
const bk=s.back;
let ok=!z.closed|| (bk.x>z.left&&bk.x<z.right&&bk.y>z.top&&bk.y<z.bottom);
if(ok)use=true;
}
}
}
return {turn:turn,move:{x:mx,y:my},fire:!!fire,use:!!use};
}
