"use strict";
let mem;
function decide(s){
 const p=s.me,n=s.t+1,E=s.enemies,W=s.walls,Z=s.zone;
 const {abs,min,max,hypot:H,atan2:A,sin:S,cos:C,PI}=Math;
 const cl=(v,l,h)=>max(l,min(h,v)),wrap=a=>A(S(a),C(a));
 const dist=(a,b)=>H(a.x-b.x,a.y-b.y);
 if(!mem||!s.t||mem.t>=s.t)mem={side:p.id%2?1:-1,id:-1,stuck:0,ax:p.x,ay:p.y,since:n,escape:0};
 const m=mem;m.t=s.t;
 const outside=(x,y)=>Z.closed||x<Z.left||x>Z.right||y<Z.top||y>Z.bottom;
 const out=outside(p.x,p.y),shield=p.buffs.shield||0,boost=p.buffs.boost||0;
 const ready=p.item&&n-p.pickedAt>=20&&!p.recallAt;
 const ammo=p.fireWait<=1&&(p.slots>0||p.reload===1);
 const near=W.filter(w=>p.x>w.x-105&&p.x<w.x+w.width+105&&p.y>w.y-105&&p.y<w.y+w.height+105);
 function ray(x,y,dx,dy,r,skip){
  let best=1,hit=null,nx=0,ny=0;
  for(let w of W){
   if(w===skip)continue;
   let l=w.x-r-x,h=w.x+w.width+r-x,u=w.y-r-y,b=w.y+w.height+r-y;
   if(max(0,dx)<=l||min(0,dx)>=h||max(0,dy)<=u||min(0,dy)>=b)continue;
   let a=-1e8,c=1e8,d=-1e8,e=1e8;
   if(abs(dx)>1e-8){a=l/dx;c=h/dx;if(a>c){let k=a;a=c;c=k}}
   if(abs(dy)>1e-8){d=u/dy;e=b/dy;if(d>e){let k=d;d=e;e=k}}
   let t=max(0,a,d);
   if(t<best&&t<min(c,e)-1e-7){
    best=t;hit=w;nx=a>=d-1e-7;ny=d>=a-1e-7;
   }
  }
  return hit?{w:hit,t:best,nx,ny}:null;
 }
 function clip(x,y,X,Y){
  X=cl(X,24,1176);Y=cl(Y,24,736);
  for(let w of near){
   let l=w.x-24,r=w.x+w.width+24;
   if(y>w.y-23.999999&&y<w.y+w.height+23.999999){
    if(x<=l+1e-6&&X>l)X=l;
    if(x>=r-1e-6&&X<r)X=r;
   }
  }
  for(let w of near){
   let u=w.y-24,b=w.y+w.height+24;
   if(X>w.x-23.999999&&X<w.x+w.width+23.999999){
    if(y<=u+1e-6&&Y>u)Y=u;
    if(y>=b-1e-6&&Y<b)Y=b;
   }
  }
  return [X,Y];
 }
 let q=null,best=-1e9,closest=1e6,threat=0,hidden=false;
 for(let e of E){
  let d=dist(p,e),v=ray(p.x,p.y,e.x-p.x,e.y-p.y,4);
  let face=abs(wrap(A(p.y-e.y,p.x-e.x)-e.a));
  let danger=!v&&face<.25&&(e.slots||e.reload<8||e.item==="laser");
  let score=310-d*.66-(v?135:0)-e.hp*.55+(e.id===m.id?28:0)
   +(danger?45:0)-(e.buffs.shield>n+d/11?180:0)+(e.hp<=16?50:0);
  if(score>best){best=score;q=e;hidden=!!v}
  closest=min(closest,d);
  if(danger&&d<320)threat++;
 }
 if(q)m.id=q.id;
 let bullets=[],urgent=0;
 for(let b of s.balls){
  if(b.end<=n||abs(b.x-p.x)>280||abs(b.y-p.y)>280)continue;
  let x=b.x,y=b.y,vx=b.vx/40,vy=b.vy/40,live=b.owner!==p.id||b.bounce>0;
  let count=min(18,b.end-n),k=0;
  for(let j=0;j<3&&k<count;j++){
   let len=count-k,h=ray(x,y,vx*len,vy*len,4);
   let tx=vx>0?(1196-x)/vx:vx<0?(4-x)/vx:1e6;
   let ty=vy>0?(756-y)/vy:vy<0?(4-y)/vy:1e6;
   let t=min(h?h.t*len:1e6,tx,ty),steps=min(len,max(1,Math.ceil(t)));
   for(let i=1;i<=steps;i++){
    x+=vx;y+=vy;k++;
    if(i===steps&&t<=steps){
     let rem=steps-max(0,t);
     if(h&&h.t*len<=min(tx,ty)){
      if(h.w.hp===1){k=count;break}
      if(h.nx){vx=-vx;x+=2*vx*rem}
      if(h.ny){vy=-vy;y+=2*vy*rem}
     }else{
      if(tx<=ty){vx=-vx;x=cl(x,4,1196)}
      if(ty<=tx){vy=-vy;y=cl(y,4,756)}
     }
     live=true;
    }
    if(!live)continue;
    let dx=x-p.x,dy=y-p.y;
    if(dx*dx+dy*dy<(32+4.3*k)**2){
     bullets.push([k,x,y,b.damage]);
     if(k<=10&&H(dx-p.vx*k/40,dy-p.vy*k/40)<25)urgent=max(urgent,11-k);
    }
   }
  }
  if(bullets.length>105)break;
 }
 let use=false,active=shield>n;
 if(ready&&p.item==="shield"&&!active&&(urgent>=4||closest<58||threat&&closest<145||out&&p.zoneTicks>15||Z.closed)){
  use=true;active=true;
 }
 if(ready&&p.item==="boost"&&!active&&boost<=n&&(out||closest<350||s.drops.length||Z.moving))use=true;
 if(ready&&p.item==="rewind"&&n>=120&&s.back&&!active){
  let safe=true;
  for(let e of E)if(H(s.back.x-e.x-e.vx*.15,s.back.y-e.y-e.vy*.15)<78)safe=false;
  for(let b of s.balls)if(H(s.back.x-b.x-b.vx*.15,s.back.y-b.y-b.vy*.15)<36)safe=false;
  if(safe&&(!outside(s.back.x,s.back.y)||Z.closed)&&(out&&!Z.closed||closest<65||urgent>0&&urgent<6||threat>=2)){
   use=true;m.back=s.back;
  }
 }
 let fast=use?p.item==="boost":boost>n;
 let speed=(fast?168:112)*(out?.5:1);
 let margin=min(85,max(8,(Z.right-Z.left)*.22));
 let soon=Z.moving?1:Z.nextAt==null?0:cl((n+180-Z.nextAt)/180,0,1);
 let L=min(600,Z.left+margin+soon*65),R=1200-L;
 let T=min(380,Z.top+margin*.75+soon*40),B=760-T;
 let gx=cl(p.x,L,R),gy=cl(p.y,T,B);
 let need=!Z.closed&&H(gx-p.x,gy-p.y)>3;
 let goal={x:gx,y:gy},task="巡航",drop=null,value=0;
 if(!out&&!need||Z.closed){
  for(let d of s.drops){
   let a=dist(p,d);
   if(d.end<=n+max(0,a-35)*40/speed||outside(d.x,d.y)&&!Z.closed)continue;
   let rival=1e6;
   for(let e of E)rival=min(rival,dist(e,d)*(e.buffs.boost>n?.68:1));
   let rank={shield:430,laser:380,boost:285,spread:260,rewind:190};
   let v=rank[d.kind]-a*.72-max(0,a-rival+15)*1.5-(p.item?rank[p.item]*.72:0);
   if(ray(p.x,p.y,d.x-p.x,d.y-p.y,24))v-=60;
   if(v>value){value=v;drop=d}
  }
  if(drop){goal=drop;task="抢补给"}
  else if(q){
   let d=dist(p,q),a=A(p.y-q.y,p.x-q.x);
   let range=active&&(shield>n+12||use)&&!(q.buffs.shield>n)?0:
    E.length>2?315:p.slots===0?260:175;
   if(q.buffs.shield>n)range=330;
   let tang=range===0?0:m.side*(d<380?105:42);
   goal={x:q.x+C(a)*range-S(a)*tang,y:q.y+S(a)*range+C(a)*tang};
   if(E.length>2&&d>390&&!Z.closed){
    goal.x=p.x+(600-p.x)*.2-S(a)*65*m.side;
    goal.y=p.y+(380-p.y)*.2+C(a)*65*m.side;
   }
   if(hidden&&E.length===1&&p.slots>=2)goal={x:q.x,y:q.y};
   task=d<range-25?"拉开":d>range+85?"追击":"绕飞";
  }
  if(!Z.closed)goal={x:cl(goal.x,L,R),y:cl(goal.y,T,B)};
 }else task="避障";
 let obstacle=ray(p.x,p.y,goal.x-p.x,goal.y-p.y,23.99);
 let travel=obstacle||need||drop||hidden&&p.slots>=2;
 if(!travel||H(p.x-m.ax,p.y-m.ay)>9){
  m.ax=p.x;m.ay=p.y;m.since=n;
 }
 m.stuck=p.blocked&&H(p.vx,p.vy)<25?m.stuck+1:0;
 if(m.stuck>7||n-m.since>21&&!urgent){
  m.side=-m.side;m.avoid=m.way;m.way=null;m.stuck=0;
  m.escape=n+28;m.since=n;
 }
 let escape=m.escape>n&&travel;
 if(obstacle){
  let w=obstacle.w,low=1e9,way=null;
  for(let x of [w.x-29,w.x+w.width+29])for(let y of [w.y-29,w.y+w.height+29]){
   if(x<24||x>1176||y<24||y>736)continue;
   let d=H(x-p.x,y-p.y);
   if(d<12)continue;
   let cost=d+H(x-goal.x,y-goal.y);
   let h=ray(p.x,p.y,x-p.x,y-p.y,23.9);
   if(h)cost+=h.w===w?420:520;
   if(ray(x,y,goal.x-x,goal.y-y,23.9))cost+=65;
   if(m.way&&m.way.x===x&&m.way.y===y)cost-=38;
   if(escape&&m.avoid&&m.avoid.x===x&&m.avoid.y===y)cost+=240;
   if(cost<low){low=cost;way={x,y}}
  }
  if(way){goal=way;m.way=way}
 }else m.way=null;
 let dir=A(goal.y-p.y,goal.x-p.x),move={x:0,y:0},top=-1e12,px=p.x,py=p.y;
 let horizon=bullets.length?18:12,D=dist(p,goal);
 let paths=Array.from({length:19},()=>[]);
 for(let b of bullets)paths[b[0]].push(b);
 let enemies=E.filter(e=>dist(p,e)<350);
 for(let i=0;i<15;i++){
  let a=dir+i*PI/6,u=cl(D*40/(speed*horizon),.18,1);
  let ux=i===12?0:i===13?p.vx/speed:i===14?C(dir)*u:C(a);
  let uy=i===12?0:i===13?p.vy/speed:i===14?S(dir)*u:S(a);
  let x=p.x,y=p.y,vx=p.vx,vy=p.vy,score=0,fx=x,fy=y,hit=0,md=D;
  let protection=use&&p.item==="shield"?n+40:shield;
  for(let k=1;k<=horizon;k++){
   let v=(fast&&(use||boost>=n+k)?168:112)*(outside(x,y)?.5:1);
   let dx=ux*v-vx,dy=uy*v-vy,f=min(1,v*.1/(H(dx,dy)||1));
   vx+=dx*f;vy+=dy*f;
   let cap=max(1,H(vx,vy)/v);
   vx/=cap;vy/=cap;
   let X=x+vx/40,Y=y+vy/40;
   if(near.length||X<24||X>1176||Y<24||Y>736){
    let pos=clip(x,y,X,Y);
    if(abs(pos[0]-X)+abs(pos[1]-Y)>.001)score-=1.4;
    X=pos[0];Y=pos[1];vx=(X-x)*40;vy=(Y-y)*40;
   }
   x=X;y=Y;
   if(k===1){fx=x;fy=y}
   if(obstacle&&D<80)md=min(md,H(x-goal.x,y-goal.y));
   let safe=protection>=n+k;
   if(!safe){
    for(let b of paths[k]){
     let d=(x-b[1])**2+(y-b[2])**2;
     if(d<441){score-=(22-k)*b[3]*2;hit++}
     else if(d<1089)score-=(1089-d)*.025*(20-k)/10;
    }
   }
   if(k%3===0||k===1){
    for(let e of enemies){
     let dx=x-e.x-e.vx*k/40,dy=y-e.y-e.vy*k/40,d=H(dx,dy);
     if(!safe){
      if(d<26)score-=4000;
      else if(d<55)score-=(55-d)*3;
      if(d<240&&(e.slots||e.reload<=k||e.item==="laser")){
       let angle=abs(wrap(A(dy,dx)-e.a-e.omega*min(k,3)/40));
       if(angle<.24)score-=(.24-angle)*(240-d)*.23;
      }
     }else if(!(e.buffs.shield>=n+k)&&d<38)score+=(38-d)*3;
    }
    if(!Z.closed){
     let r=max(0,L-x,x-R)+max(0,T-y,y-B);
     score-=r*(out?.35:.12);
     if(outside(x,y)&&!safe)score-=12+p.zoneTicks*.4;
    }
   }
  }
  let end=H(x-goal.x,y-goal.y),moved=H(x-p.x,y-p.y);
  if(obstacle&&md<12)end=md+.12*(end-md);
  score+=(D-end)*(need?2.5:1.15)+min(12,moved)*.38;
  if(m.move)score+=(ux*m.move.x+uy*m.move.y)*3;
  if(p.blockedTicks>=2&&moved<5)score-=80;
  if(escape)score+=min(20,moved)*2.8;
  if(score>top){top=score;move={x:ux,y:uy};px=fx;py=fy;m.hit=hit}
 }
 m.move=move;
 if(urgent||m.hit)task="闪避";
 else if(escape)task="避障";
 else if(!move.x&&!move.y)task="悬停";
 if(p.recallAt===n&&m.back){px=m.back.x;py=m.back.y}
 let aim=p.a,fire=false,bank=null,wall=null,laser=false,range=0;
 if(q){
  let dx=q.x-px,dy=q.y-py,d=H(dx,dy);
  let t=max(0,(d-23)/420);
  for(let i=0;i<3;i++)t=max(0,(H(dx+q.vx*t,dy+q.vy*t)-23)/420);
  let tx=cl(q.x+q.vx*(t+.025),24,1176),ty=cl(q.y+q.vy*(t+.025),24,736);
  let block=ray(q.x,q.y,tx-q.x,ty-q.y,23.98);
  if(block){tx=q.x+(tx-q.x)*block.t;ty=q.y+(ty-q.y)*block.t}
  let lx=q.x+q.vx/40,ly=q.y+q.vy/40;
  laser=!!(ready&&p.item==="laser"&&!active&&!(q.buffs.shield>n)&&!ray(px,py,lx-px,ly-py,0));
  if(laser){tx=lx;ty=ly}
  aim=A(ty-py,tx-px);range=H(tx-px,ty-py);
  let h=ray(px,py,tx-px,ty-py,4);
  if(h&&!laser){
   let bestPath=700;
   for(let w of W){
    if(w.hp===1)continue;
    for(let j=0;j<4;j++){
     let vert=j<2,f=j===0?w.x-4:j===1?w.x+w.width+4:j===2?w.y-4:w.y+w.height+4;
     let u=vert?px:py,v=vert?tx:ty;
     if((u-f)*(v-f)<=0||abs(u-f)<27)continue;
     let mx=vert?2*f-tx:tx,my=vert?ty:2*f-ty;
     let k=(f-u)/(2*f-v-u),x=px+(mx-px)*k,y=py+(my-py)*k;
     if(vert?(y<w.y-2||y>w.y+w.height+2):(x<w.x-2||x>w.x+w.width+2))continue;
     let len=H(mx-px,my-py);
     if(len>=bestPath||len>range+250)continue;
     if(ray(px,py,x-px,y-py,4,w)||ray(x,y,tx-x,ty-y,4,w))continue;
     if(abs(wrap(A(ty-y,tx-x)-A(py-y,px-x)))<.13)continue;
     bestPath=len;aim=A(my-py,mx-px);bank={wall:w.id,target:q.id};
    }
   }
   if(bank)range=bestPath;
   else if(h.w.type==="panel"&&range*h.t<340){
    wall=h.w;range*=h.t;task="破墙";
   }
  }
  if(obstacle&&obstacle.w.type==="panel"&&!laser&&!bank&&(need||p.blockedTicks>2||d>350)){
   let w=obstacle.w,x=cl(px,w.x+2,w.x+w.width-2),y=cl(py,w.y+2,w.y+w.height-2);
   if(H(x-px,y-py)>31||w.hp===1||active){
    wall=w;aim=A(y-py,x-px);range=H(x-px,y-py);task="破墙";
   }
  }
 }
 let err=wrap(aim-p.a),w=p.omega;
 let wanted=cl(err*40,-5.2,5.2);
 if(abs(err)<.28){
  let sign=err<0?-1:1,r=abs(err)*40;
  wanted=sign*(r<=1.8?r:r<=5.4?(r+1.8)/2:(r+5.4)/3);
 }
 let turn=cl(wanted/5.2,-1,1);
 let angle=p.a+(w+cl(turn*5.2-w,-1.8,1.8))/40;
 if(p.recallAt===n&&m.back)angle=m.back.a;
 if(q){
  let diff=abs(wrap(aim-angle)),aligned=diff<min(.5,Math.asin(min(.98,17/max(21,range))));
  let cx=C(angle),cy=S(angle),h=ray(px,py,cx*(range+20),cy*(range+20),4);
  let clear=!h||h.t*(range+20)>range-12;
  let bounce=bank&&h&&h.w.id===bank.wall;
  let panel=wall&&h&&h.w===wall;
  let risk=h&&h.t*(range+20)<57&&h.w.hp!==1&&!active&&(h.nx?abs(cy)<.48:abs(cx)<.48);
  if(laser&&diff<Math.asin(min(.98,20/max(22,range))))use=true;
  if(ready&&p.item==="spread"&&!active&&range<195&&aligned&&clear&&!bank&&!wall&&!(q.buffs.shield>n+range/11))use=true;
  fire=!!(ammo&&aligned&&!risk&&(panel||bounce||clear&&!wall&&!bank)&&
   (panel||!(q.buffs.shield>n+max(0,(range-23)/10.5)))&&
   (panel||range<540||p.slots===3)&&(!laser||range<130));
  if(fire&&bounce)task="反弹";else bank=null;
 }
 let result={turn,move,fire,use:!!use,task};
 if(bank&&fire)result.bank=bank;
 return result;
}
