function decide(s) {
  "use strict";
  const C=(v,a,b)=>Math.max(a,Math.min(b,v)), W=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const p=s.me,n=s.t+1,es=s.enemies;
  let mem=decide.m;
  if(!mem||mem.t>s.t){mem=decide.m={t:0,old:[],side:1,flip:0};}
  mem.t=s.t;
  const old=mem.old;
  for(const e of es){
    let o=old[e.id];
    if(!o){o=old[e.id]={x:e.x,y:e.y,vx:0,vy:0};continue;}
    if(s.t-o.t>0){o.vx=(e.x-o.x)*40/(s.t-o.t);o.vy=(e.y-o.y)*40/(s.t-o.t);}
    o.x=e.x;o.y=e.y;o.t=s.t;
  }
  if(s.t-mem.flip>35){mem.side=-mem.side;mem.flip=s.t;}
  const vx=Math.cos(p.a)*112,vy=Math.sin(p.a)*112;
  let danger=0,best=null,bd=1e9;
  for(const b of s.balls){
    if(b.owner===p.id&&b.bounce===0)continue;
    const rx=b.x-p.x,ry=b.y-p.y,ux=b.vx-vx,uy=b.vy-vy;
    const tt=C(-(rx*ux+ry*uy)/(ux*ux+uy*uy+1e-6),0,.65);
    const dx=rx+ux*tt,dy=ry+uy*tt,d=Math.hypot(dx,dy);
    if(d<bd){bd=d;best=b;}
    if(tt<.5&&d<55)danger=Math.max(danger,(55-d)/55+(0.5-tt));
  }
  let target=null,td=1e9;
  for(const e of es){const d=Math.hypot(e.x-p.x,e.y-p.y);if(d<td){td=d;target=e;}}
  if(target&&td<65)danger=Math.max(danger,(65-td)/20);
  for(const r of s.rocks){
    const d=Math.hypot(r.x-p.x,r.y-p.y)-r.r-24;
    if(d<75)danger=Math.max(danger,(75-d)/35);
  }
  let aim=target?Math.atan2(target.y-p.y,target.x-p.x):p.a;
  if(target){
    const o=old[target.id],evx=o?o.vx:0,evy=o?o.vy:0;
    let t=td/420;
    for(let i=0;i<2;i++)t=Math.hypot(target.x+evx*t-p.x,target.y+evy*t-p.y)/420;
    aim=Math.atan2(target.y+evy*t-p.y,target.x+evx*t-p.x);
  }
  let desired=aim,brake=false,task="追击";
  if(danger>.12){
    task="闪避";
    let ax=0,ay=0;
    if(best){
      const sp=Math.hypot(best.vx,best.vy)||1;
      ax=-best.vy/sp*mem.side;ay=best.vx/sp*mem.side;
      const rx=best.x-p.x,ry=best.y-p.y;
      if(rx*ax+ry*ay<0){ax=-ax;ay=-ay;}
    }else if(target){ax=p.x-target.x;ay=p.y-target.y;}
    for(const r of s.rocks){
      const dx=p.x-r.x,dy=p.y-r.y,d=Math.hypot(dx,dy)||1;
      if(d<r.r+115){ax+=dx/d*160;ay+=dy/d*160;}
    }
    if(p.x<100)ax+=180;if(p.x>1100)ax-=180;
    if(p.y<100)ay+=180;if(p.y>660)ay-=180;
    if(ax||ay)desired=Math.atan2(ay,ax);
    brake=bd<28||td<42;
  }else if(target){
    const facing=Math.abs(W(Math.atan2(p.y-target.y,p.x-target.x)-target.a));
    if(td<145&&facing<.55){
      desired=aim+mem.side*1.15;brake=td<85;task="闪避";
    }else if(td<75){desired=aim+Math.PI*.7;brake=true;task="拉开";}
    else if(td>360){task="追击";}else{desired=aim+mem.side*.28;task="绕飞";}
  }else{
    desired=Math.atan2(380-p.y,600-p.x);task="巡航";
  }
  if(p.x<55||p.x>1145||p.y<55||p.y>705){
    desired=Math.atan2(380-p.y,600-p.x);brake=true;task="避障";
  }
  for(const r of s.rocks){
    const dx=r.x-p.x,dy=r.y-p.y,d=Math.hypot(dx,dy);
    if(d<r.r+105&&dx*Math.cos(p.a)+dy*Math.sin(p.a)>0){
      desired=Math.atan2(dy,dx)+mem.side*1.35;brake=d<r.r+65;task="避障";
    }
  }
  const err=W(desired-p.a);
  const turn=C(err*2.4-p.omega*.2,-1,1);
  let fire=false;
  if(target&&p.fireWait<=1&&(p.slots>0||p.reload===1)){
    const pe=W(aim-p.a-p.omega/40);
    fire=Math.abs(pe)<(td<100?.16:.075)&&td<620&&danger<1.1;
    if(p.item==="spread"&&td<190)fire=Math.abs(pe)<.35;
  }
  let use=false;
  if(p.item&&n-p.pickedAt>=20){
    if(p.item==="shield")use=danger>.45||p.hp<35;
    else if(p.item==="boost")use=!!target&&(danger>.4||td>430);
    else if(p.item==="spread")use=!!target&&td<210&&Math.abs(W(aim-p.a))<.3;
    else if(p.item==="laser")use=!!target&&td<700&&Math.abs(W(aim-p.a))<.055;
    else if(p.item==="rewind")use=p.hp<28&&danger>.5&&n>=120&&!!s.back;
  }
  return {turn:turn,fire:fire,brake:brake,use:use,task:task};
}
