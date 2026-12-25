function decide(s) {
  "use strict";
  const p=s.me,n=s.t+1,TAU=Math.PI*2;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const len=(x,y)=>Math.hypot(x,y);
  const norm=(x,y)=>{let l=len(x,y);return l>1e-6?{x:x/l,y:y/l}:{x:0,y:0}};
  const turnTo=(a,k=1)=>{let d=wrap(a-p.a);return clamp(d*3.1-p.omega*.16,-1,1)*k};
  const shield=p.buffs&&p.buffs.shield>n;
  const boost=p.buffs&&p.buffs.boost>n;
  const z=s.zone;
  const outside=z.closed||p.x<z.left+12||p.x>z.right-12||p.y<z.top+12||p.y>z.bottom-12;
  const center={x:(z.left+z.right)/2,y:(z.top+z.bottom)/2};
  if(z.closed){center.x=600;center.y=380}
  let target=null,best=1e9;
  for(const e of s.enemies){
    let d=len(e.x-p.x,e.y-p.y);
    let score=d+(e.hp-p.hp)*1.3;
    if(e.item)score-=18;
    if(e.buffs&&e.buffs.shield>n)score+=180;
    if(e.zoneTicks>12)score-=45;
    if(score<best){best=score;target=e}
  }
  let danger=0,dodgeX=0,dodgeY=0;
  for(const b of s.balls){
    if(b.owner===p.id&&b.bounce===0)continue;
    let rx=p.x-b.x,ry=p.y-b.y,ux=p.vx-b.vx,uy=p.vy-b.vy;
    let vv=ux*ux+uy*uy;
    if(vv<1)continue;
    let t=clamp(-(rx*ux+ry*uy)/vv,0,.42);
    let cx=rx+ux*t,cy=ry+uy*t,dd=len(cx,cy);
    if(dd<43&&t<.36){
      let w=(43-dd)/43*(.42-t)*9;
      danger+=w;
      let side=norm(-uy,ux);
      if(side.x*cx+side.y*cy<0){side.x=-side.x;side.y=-side.y}
      dodgeX+=side.x*w;dodgeY+=side.y*w;
    }
  }
  let collision=null;
  for(const e of s.enemies){
    let rx=e.x-p.x,ry=e.y-p.y,ux=e.vx-p.vx,uy=e.vy-p.vy;
    let vv=ux*ux+uy*uy,t=vv?clamp(-(rx*ux+ry*uy)/vv,0,.4):0;
    let dd=len(rx+ux*t,ry+uy*t);
    if(dd<48&&len(rx,ry)<115){
      collision=e;
      let w=(48-dd)/48+1;
      danger+=w*1.5;
      let q=norm(-ry,rx);
      dodgeX+=q.x*w;dodgeY+=q.y*w;
    }
  }
  let aim=target?Math.atan2(target.y-p.y,target.x-p.x):p.a;
  let fire=false,bank=null,task="巡航";
  if(target){
    let rx=target.x-p.x,ry=target.y-p.y,d=len(rx,ry);
    let tvx=target.vx,tvy=target.vy,t=clamp(d/420,0,1.1);
    for(let i=0;i<3;i++){
      let px=rx+tvx*t,py=ry+tvy*t;
      t=clamp(len(px,py)/420,0,1.1);
    }
    let ax=rx+tvx*t,ay=ry+tvy*t;
    aim=Math.atan2(ay,ax);
    let err=Math.abs(wrap(aim-p.a));
    let muzzle={x:p.x+Math.cos(p.a)*23,y:p.y+Math.sin(p.a)*23};
    let blocked=false;
    for(const w of s.walls){
      let minx=Math.min(muzzle.x,muzzle.x+Math.cos(aim)*d),maxx=Math.max(muzzle.x,muzzle.x+Math.cos(aim)*d);
      let miny=Math.min(muzzle.y,muzzle.y+Math.sin(aim)*d),maxy=Math.max(muzzle.y,muzzle.y+Math.sin(aim)*d);
      if(maxx>w.x-5&&minx<w.x+w.width+5&&maxy>w.y-5&&miny<w.y+w.height+5){
        let steps=Math.ceil(d/18);
        for(let i=1;i<steps;i++){
          let x=muzzle.x+Math.cos(aim)*d*i/steps,y=muzzle.y+Math.sin(aim)*d*i/steps;
          if(x>w.x-5&&x<w.x+w.width+5&&y>w.y-5&&y<w.y+w.height+5){blocked=true;break}
        }
      }
      if(blocked)break;
    }
    let ready=p.fireWait<=1&&(p.slots>0||p.reload===1);
    fire=ready&&err<(d<180?.18:.075)&&!blocked&&d<650;
    if(target.buffs&&target.buffs.shield>n)fire=false;
    task=d<150?"绕飞":"追击";
    if(d<95&&p.hp<target.hp+15)task="拉开";
  }
  let mx=0,my=0;
  if(target){
    let dx=target.x-p.x,dy=target.y-p.y,d=len(dx,dy),u=norm(dx,dy);
    let side=(p.id%2?1:-1);
    if(target.id%2)side=-side;
    let orbit={x:-u.y*side,y:u.x*side};
    if(d>250){mx=u.x*.85+orbit.x*.35;my=u.y*.85+orbit.y*.35}
    else if(d<105){mx=-u.x*.85+orbit.x*.65;my=-u.y*.85+orbit.y*.65}
    else{mx=orbit.x;my=orbit.y}
    if(target.buffs&&target.buffs.shield>n){mx=-u.x+orbit.x*.4;my=-u.y+orbit.y*.4;task="拉开"}
  }else{
    let u=norm(center.x-p.x,center.y-p.y);mx=u.x;my=u.y;
  }
  let drop=null,ds=1e9;
  if(!p.item||p.item==="boost"&&boost){
    for(const d of s.drops){
      let dist=len(d.x-p.x,d.y-p.y);
      let inZone=!z.closed&&d.x>z.left&&d.x<z.right&&d.y>z.top&&d.y<z.bottom;
      if(inZone&&dist<ds&&dist<300){drop=d;ds=dist}
    }
  }
  if(drop&&danger<1.2&&(!target||ds<len(target.x-p.x,target.y-p.y)*.75)){
    let u=norm(drop.x-p.x,drop.y-p.y);mx=u.x;my=u.y;task="抢补给";
  }
  if(danger>0){
    let q=norm(dodgeX,dodgeY);
    let scale=clamp(danger*.7,0,1.5);
    mx=mx*(1-clamp(danger*.3,0,.75))+q.x*scale;
    my=my*(1-clamp(danger*.3,0,.75))+q.y*scale;
    task="闪避";
  }
  let margin=z.moving?48:30;
  if(!z.closed){
    if(p.x<z.left+margin)mx+=(z.left+margin-p.x)/35;
    if(p.x>z.right-margin)mx-=(p.x-z.right+margin)/35;
    if(p.y<z.top+margin)my+=(z.top+margin-p.y)/35;
    if(p.y>z.bottom-margin)my-=(p.y-z.bottom+margin)/35;
    if(outside){
      let u=norm(center.x-p.x,center.y-p.y);mx=u.x*2;my=u.y*2;task="拉开";
    }else if(z.moving||z.nextAt!==null&&z.nextAt-n<100){
      let nx=clamp(p.x,z.left+70,z.right-70),ny=clamp(p.y,z.top+70,z.bottom-70);
      let u=norm(nx-p.x,ny-p.y);
      if(len(nx-p.x,ny-p.y)>25){mx+=u.x*.7;my+=u.y*.7}
    }
  }else{
    let u=norm(600-p.x,380-p.y);mx+=u.x*.4;my+=u.y*.4;
  }
  for(const w of s.walls){
    let l=w.x-29,r=w.x+w.width+29,t=w.y-29,b=w.y+w.height+29;
    if(p.x>l&&p.x<r&&p.y>t&&p.y<b){
      let dl=p.x-l,dr=r-p.x,dt=p.y-t,db=b-p.y,m=Math.min(dl,dr,dt,db);
      if(m===dl)mx-=2;else if(m===dr)mx+=2;else if(m===dt)my-=2;else my+=2;
      task="避障";
    }else{
      let nx=clamp(p.x,l,r),ny=clamp(p.y,t,b),dx=p.x-nx,dy=p.y-ny,d=len(dx,dy);
      if(d<58){
        let u=norm(dx,dy),future=p.x+mx*24,futureY=p.y+my*24;
        let toward=(nx-p.x)*mx+(ny-p.y)*my;
        if(toward>0||d<30){mx+=u.x*(58-d)/22;my+=u.y*(58-d)/22}
        if(d<34&&toward>0){mx-= (nx-p.x)/20;my-=(ny-p.y)/20}
      }
    }
  }
  if(p.x<48)mx+=1.8;if(p.x>1152)mx-=1.8;
  if(p.y<48)my+=1.8;if(p.y>712)my-=1.8;
  if(p.blockedTicks>3){
    let u=norm(center.x-p.x,center.y-p.y);
    mx=u.x+(-u.y)*.8;my=u.y+u.x*.8;task="避障";
  }
  let use=false;
  if(p.item&&n-p.pickedAt>=20&&!p.recallAt){
    if(p.item==="shield")use=danger>.25||outside||p.hp<45&&target&&len(target.x-p.x,target.y-p.y)<230;
    else if(p.item==="boost")use=outside||drop&&ds>100||target&&len(target.x-p.x,target.y-p.y)>300;
    else if(p.item==="spread")use=!!target&&Math.abs(wrap(aim-p.a))<.3&&len(target.x-p.x,target.y-p.y)<190;
    else if(p.item==="laser")use=!!target&&Math.abs(wrap(aim-p.a))<.055&&!(target.buffs&&target.buffs.shield>n);
    else if(p.item==="rewind")use=n>=120&&(p.hp<38||outside&&p.zoneTicks>12||danger>1.4)&&!!s.back;
  }
  if(collision&&!shield&&p.item==="shield"&&n-p.pickedAt>=20)use=true;
  if(use&&p.item==="laser")fire=false;
  let ml=len(mx,my);
  if(ml<.08){mx=0;my=0}else{mx/=Math.max(1,ml);my/=Math.max(1,ml)}
  let out={turn:turnTo(aim),move:{x:mx,y:my},fire:fire,use:use,task:task};
  return out;
}
