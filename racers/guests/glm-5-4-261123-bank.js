const CL=(v,l,h)=>v<l?l:v>h?h:v,WA=d=>Math.atan2(Math.sin(d),Math.cos(d));
const mem={};
function decide(s){
 const p=s.me,n=s.t+1;
 if(!s.enemies||!s.enemies.length)return{turn:0,task:"巡航"};
 function vel(id,x,y){const m=mem[id];let vx=0,vy=0;if(m&&s.t>m.t&&s.t-m.t<5){vx=(x-m.x)/(s.t-m.t)*40;vy=(y-m.y)/(s.t-m.t)*40;}mem[id]={x:x,y:y,t:s.t};return[vx,vy];}
 const[pvx,pvy]=vel(p.id,p.x,p.y);
 let q=null,qd=1e9;
 for(const e of s.enemies){const d=Math.hypot(e.x-p.x,e.y-p.y)*(e.hp<35?0.6:1);if(d<qd){qd=d;q=e;}}
 const[evx,evy]=vel(q.id,q.x,q.y);
 const dist=Math.hypot(q.x-p.x,q.y-p.y);
 function blocked(x0,y0,x1,y1,skip){for(const r of s.rocks){if(r===skip)continue;const ax=x1-x0,ay=y1-y0,L=ax*ax+ay*ay;if(L<1)continue;let t=((r.x-x0)*ax+(r.y-y0)*ay)/L;t=CL(t,0,1);const cx=x0+ax*t-r.x,cy=y0+ay*t-r.y;if(cx*cx+cy*cy<(r.r+4)*(r.r+4))return r;}return null;}
 function aimA(){let t=0,tx=q.x,ty=q.y;for(let i=0;i<5;i++){tx=q.x+evx*t;ty=q.y+evy*t;t=Math.hypot(tx-p.x,ty-p.y)/420;}return Math.atan2(ty-p.y,tx-p.x);}
 const th=[];
 for(const b of s.balls){const rx=b.x-p.x,ry=b.y-p.y,ux=b.vx-pvx,uy=b.vy-pvy,U=ux*ux+uy*uy;if(U<1)continue;const t=CL(-(rx*ux+ry*uy)/U,0,0.6);const d=Math.hypot(rx+ux*t,ry+uy*t);if(d<46&&Math.hypot(rx,ry)<420)th.push({d:d,t:t,b:b});}
 th.sort((A,B)=>A.t-B.t);
 const danger=th.length&&th[0].d<34&&th[0].t<0.5;
 const a0=p.a+p.omega/80,ox=p.x+Math.cos(a0)*23,oy=p.y+Math.sin(a0)*23;
 const dirA=aimA();
 const blk=blocked(ox,oy,q.x+evx*dist/420,q.y+evy*dist/420);
 let desA=dirA,mode="追击",rf=null;
 if(blk){
  const ra=Math.atan2(blk.y-oy,blk.x-ox),dr=Math.hypot(blk.x-ox,blk.y-oy);
  if(dr<620){
   for(let k=-10;k<=10;k++){
    const ang=ra+k*0.05;
    const out=shotReflectionAngle(blk,{x:ox,y:oy},ang);
    if(out===null)continue;
    const cx=Math.cos(ang),sy=Math.sin(ang),tx=blk.x-ox,ty=blk.y-oy,pr=tx*cx+ty*sy,pe=tx*tx+ty*ty-pr*pr,rr=(blk.r+4)*(blk.r+4);
    if(pe>rr||pr<0)continue;
    const tt=pr-Math.sqrt(rr-pe),hx=ox+cx*tt,hy=oy+sy*tt;
    const ex=q.x-hx,ey=q.y-hy;
    if(Math.hypot(ex,ey)>1680)continue;
    const cr=Math.cos(out),sr=Math.sin(out);
    if(ex*cr+ey*sr<0||Math.abs(ex*sr-ey*cr)>18)continue;
    if(blocked(ox,oy,hx,hy,blk)||blocked(hx,hy,q.x,q.y,blk))continue;
    rf={ang:ang,rock:blk};break;
   }
  }
  if(rf){desA=rf.ang;mode="反弹";}
  else{
   const W=[[2400-q.x,q.y,1196,1],[-q.x,q.y,4,1],[q.x,1512-q.y,756,0],[q.x,-q.y,4,0]];
   for(const w of W){
    const ang=Math.atan2(w[1]-oy,w[0]-ox),c=Math.cos(ang),si=Math.sin(ang);
    let tw,wx,wy;
    if(w[3]){if(Math.abs(c)<1e-4)continue;tw=(w[2]-ox)/c;wx=w[2];wy=oy+si*tw;}
    else{if(Math.abs(si)<1e-4)continue;tw=(w[2]-oy)/si;wy=w[2];wx=ox+c*tw;}
    if(tw<=0||tw>1500)continue;
    if(wx<10||wx>1190||wy<10||wy>750)continue;
    if(blocked(ox,oy,wx,wy)||blocked(wx,wy,q.x,q.y))continue;
    desA=ang;mode="反弹";break;
   }
   if(mode!=="反弹"){const o=WA(dirA-ra)>0?1:-1;desA=ra+o*1.1;mode="绕飞";}
  }
 }
 if(mode==="追击"&&!th.length){
  let dp=null,dd=1e9;
  for(const d of s.drops){if(d.end-n<40)continue;const L=Math.hypot(d.x-p.x,d.y-p.y);if(L<dd){dd=L;dp=d;}}
  if(dp&&dd<450&&(p.item===""||dd<160)){desA=Math.atan2(dp.y-p.y,dp.x-p.x);mode="抢补给";}
 }
 if(mode==="追击"&&dist>520&&p.slots>=2){
  let rr=null,rd=1e9;
  for(const r of s.rocks){if(r.big||r.hp<1)continue;const L=Math.hypot(r.x-p.x,r.y-p.y);if(L<rd&&L<420){rd=L;rr=r;}}
  if(rr){desA=Math.atan2(rr.y-p.y,rr.x-p.x);mode="碎石";}
 }
 let use=false;
 const it=p.item,ea=Math.abs(WA(desA-p.a));
 if(it&&n-p.pickedAt>=20){
  if(it==="shield"&&(danger||dist<80))use=true;
  else if(it==="laser"&&mode==="追击"&&ea<0.06&&dist<1500&&!blocked(p.x,p.y,q.x,q.y))use=true;
  else if(it==="spread"&&ea<0.2&&dist<300)use=true;
  else if(it==="boost"&&!th.length&&dist>350)use=true;
  else if(it==="rewind"&&p.hp<30&&s.back)use=true;
 }
 let turn=CL(WA(desA-p.a)*2.5-p.omega*0.15,-1,1),brake=false;
 const nearRock=s.rocks.some(r=>Math.hypot(r.x-p.x,r.y-p.y)<r.r+150);
 const nearWall=p.x<90||p.x>1110||p.y<90||p.y>670;
 if(th.length||nearRock||nearWall){
  let best=-1e9,bt=turn,bb=false;
  const spd=p.buffs&&p.buffs.boost>n?168:112;
  for(const br of[false,true])for(const tu of[-1,-0.55,-0.25,0,0.25,0.55,1]){
   let x=p.x,y=p.y,a=p.a,w=p.omega,mind=1e9;
   const v=spd*(br?0.68:1);
   for(let i=1;i<=18;i++){
    w+=CL(CL(tu,-1,1)*5.2-w,-1.8,1.8);a+=w/40;
    x+=Math.cos(a)*v/40;y+=Math.sin(a)*v/40;
    const ti=i/40;
    for(const T of th){const d=Math.hypot(T.b.x+T.b.vx*ti-x,T.b.y+T.b.vy*ti-y)-21;if(d<mind)mind=d;}
    for(const r of s.rocks){const d=Math.hypot(r.x-x,r.y-y)-r.r-24;if(d<mind)mind=d;}
    for(const e of s.enemies){const d=Math.hypot(e.x+(e===q?evx:0)*ti-x,e.y+(e===q?evy:0)*ti-y)-24;if(d<mind)mind=d;}
    const wd=Math.min(x-24,1176-x,y-24,736-y);
    if(wd<mind)mind=wd;
    if(mind<-30)break;
   }
   const sc=Math.min(mind,60)-Math.abs(WA(a-desA))*6+(br?-3:0);
   if(sc>best){best=sc;bt=tu;bb=br;}
  }
  turn=bt;brake=bb;
 }
 let fire=false;
 if(p.fireWait<=1&&(p.slots>0||p.reload===1)){
  const eh=Math.abs(WA(desA-(p.a+p.omega/40)));
  if(eh<0.1){
   if(mode==="反弹")fire=true;
   else if(mode==="碎石")fire=true;
   else if(mode==="追击"&&!blk&&dist<900)fire=true;
  }
 }
 const res={turn:turn,brake:brake,fire:fire,use:use,task:danger?"闪避":mode};
 if(fire&&rf&&mode==="反弹")res.bank={rock:rf.rock.id,target:q.id};
 return res;
}
