function decide(s) {
  const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
  const wrap=(d)=>Math.atan2(Math.sin(d),Math.cos(d));
  const dist=(x1,y1,x2,y2)=>Math.hypot(x2-x1,y2-y1);
  const n=s.t+1;
  const me=s.me, enemies=s.enemies, rocks=s.rocks, balls=s.balls, drops=s.drops;
  const p=me;
  
  if(!p || p.hp<=0) return {turn:0};
  
  const boosted=(p.buffs&&p.buffs.boost&&p.buffs.boost>n);
  const shieldActive=(p.buffs&&p.buffs.shield&&p.buffs.shield>n);
  const speed=boosted?168:112;
  
  const predictTurn=(turn)=>{
    const w=p.omega+clamp(clamp(turn,-1,1)*5.2-p.omega,-1.8,1.8);
    const a=p.a+w/40;
    return {a, w};
  };
  
  const predictMove=(turn, brake)=>{
    const pred=predictTurn(turn);
    const v=speed*(brake?0.68:1);
    let x=p.x+(Math.cos(pred.a)*v+p.kickX)/40;
    let y=p.y+(Math.sin(pred.a)*v+p.kickY)/40;
    x=clamp(x,24,1176);
    y=clamp(y,24,736);
    for(const r of rocks){
      const d=dist(x,y,r.x,r.y);
      if(d<r.r+24){
        if(d===0){
          x=r.x+r.r+24;
          y=r.y;
        }else{
          const ratio=(r.r+24)/d;
          x=r.x+(x-r.x)*ratio;
          y=r.y+(y-r.y)*ratio;
        }
      }
    }
    return {x,y,a:pred.a,w:pred.w};
  };
  
  let canUse=p.item&&p.item!==""&&(n-p.pickedAt>=20)&&p.recallAt===0;
  if(canUse&&p.item==="rewind"&&n<120) canUse=false;
  
  const nearestEnemy=()=>{
    let best=null,bd=Infinity;
    for(const e of enemies){
      if(e.hp<=0) continue;
      const d=dist(p.x,p.y,e.x,e.y);
      if(d<bd){bd=d;best=e;}
    }
    return best;
  };
  
  const nearestRock=()=>{
    let best=null,bd=Infinity;
    for(const r of rocks){
      if(r.big) continue;
      const d=dist(p.x,p.y,r.x,r.y);
      if(d<bd){bd=d;best=r;}
    }
    return best;
  };
  
  const nearestDrop=()=>{
    let best=null,bd=Infinity;
    for(const d of drops){
      const dd=dist(p.x,p.y,d.x,d.y);
      if(dd<bd){bd=dd;best=d;}
    }
    return best;
  };
  
  const canFire=(p.fireWait<=1&&(p.slots>0||p.reload===1));
  
  const aimAt=(target, tOffset=0)=>{
    const tx=target.x+(target.vx||0)*tOffset;
    const ty=target.y+(target.vy||0)*tOffset;
    const dx=tx-p.x, dy=ty-p.y;
    const d=Math.hypot(dx,dy);
    if(d===0) return p.a;
    return Math.atan2(dy,dx);
  };
  
  const predictShot=(target)=>{
    const tx=target.x, ty=target.y;
    const tvx=target.vx||0, tvy=target.vy||0;
    const sx=p.x+Math.cos(p.a)*23;
    const sy=p.y+Math.sin(p.a)*23;
    const dx=tx-sx, dy=ty-sy;
    const a=tvx*tvx+tvy*tvy-420*420;
    const b=2*(dx*tvx+dy*tvy);
    const c=dx*dx+dy*dy;
    let t=-1;
    if(Math.abs(a)<1e-6){
      if(Math.abs(b)>1e-6) t=-c/b;
    }else{
      const disc=b*b-4*a*c;
      if(disc>=0){
        const sq=Math.sqrt(disc);
        const t1=(-b-sq)/(2*a);
        const t2=(-b+sq)/(2*a);
        if(t1>=0)t=t1;
        else if(t2>=0)t=t2;
      }
    }
    if(t<0) return null;
    return {x:tx+tvx*t,y:ty+tvy*t,t};
  };
  
  const isAimedAt=(target)=>{
    const pred=predictShot(target);
    if(!pred) return false;
    const err=dist(pred.x,pred.y,target.x,target.y);
    return err<32;
  };
  
  const checkBallThreat=(turn, brake)=>{
    const pred=predictMove(turn,brake);
    const px=pred.x, py=pred.y;
    const pvx=Math.cos(pred.a)*speed*(brake?0.68:1);
    const pvy=Math.sin(pred.a)*speed*(brake?0.68:1);
    let minD=Infinity;
    for(const b of balls){
      if(b.owner===p.id&&!b.bounce) continue;
      const rx=b.x-px, ry=b.y-py;
      const vx=(b.vx||0)-pvx, vy=(b.vy||0)-pvy;
      const vv=vx*vx+vy*vy;
      if(vv<1e-6) continue;
      const t=clamp(-(rx*vx+ry*vy)/vv,0,0.6);
      const cx=rx+vx*t, cy=ry+vy*t;
      const d=Math.hypot(cx,cy);
      if(d<minD) minD=d;
    }
    return minD;
  };
  
  const checkCollision=(turn, brake)=>{
    const pred=predictMove(turn,brake);
    for(const e of enemies){
      if(e.hp<=0) continue;
      if(dist(pred.x,pred.y,e.x,e.y)<26) return true;
    }
    return false;
  };
  
  const checkShotBlocked=()=>{
    const sx=p.x+Math.cos(p.a)*23;
    const sy=p.y+Math.sin(p.a)*23;
    for(const r of rocks){
      const dx=r.x-sx, dy=r.y-sy;
      const len=Math.hypot(dx,dy);
      if(len===0) continue;
      const ang=Math.atan2(dy,dx);
      const diff=wrap(ang-p.a);
      if(Math.abs(diff)<0.45){
        const proj=dx*Math.cos(p.a)+dy*Math.sin(p.a);
        if(proj>0&&proj<260){
          const perp=Math.abs(dx*Math.sin(-p.a)+dy*Math.cos(p.a));
          if(perp<r.r+6) return true;
        }
      }
    }
    return false;
  };
  
  const findSafeTurn=()=>{
    let best=0,bestD=-Infinity;
    for(let t=-1;t<=1.01;t+=0.25){
      for(let b=0;b<=1;b++){
        const d=checkBallThreat(t,b?true:false);
        const coll=checkCollision(t,b?true:false);
        const score=d-(coll?60:0);
        if(score>bestD){
          bestD=score;
          best=t;
        }
      }
    }
    return {turn:best,bestD};
  };
  
  const isDangerous=()=>{
    if(shieldActive) return false;
    const threat=checkBallThreat(0,false);
    if(threat<65) return true;
    for(const e of enemies){
      if(e.hp<=0) continue;
      const d=dist(p.x,p.y,e.x,e.y);
      if(d<220&&isAimedAt(e)) return true;
    }
    return false;
  };
  
  const nearRock=nearestRock();
  const nearDrop=nearestDrop();
  const target=nearestEnemy();
  
  if(!target){
    if(nearDrop){
      const ta=Math.atan2(nearDrop.y-p.y,nearDrop.x-p.x);
      const err=wrap(ta-p.a);
      return {turn:clamp(err*2-p.omega*0.1,-1,1),fire:false,use:canUse&&(p.item==="boost"),task:"抢补给"};
    }
    return {turn:0.2,task:"巡航"};
  }
  
  let action={turn:0,fire:false,task:"追击"};
  const enemyDist=dist(p.x,p.y,target.x,target.y);
  
  if(canUse){
    if(p.item==="rewind"&&isDangerous()){
      action.use=true;
      action.task="闪避";
    }else if(p.item==="shield"&&isDangerous()){
      action.use=true;
      action.task="闪避";
    }else if(p.item==="boost"&&enemyDist>400){
      action.use=true;
      action.task="追击";
    }else if(p.item==="laser"&&enemyDist<350&&Math.abs(wrap(aimAt(target)-p.a))<0.1){
      action.use=true;
      action.task="追击";
    }else if(p.item==="spread"&&enemyDist<400&&Math.abs(wrap(aimAt(target)-p.a))<0.15){
      action.use=true;
      action.task="追击";
    }
  }
  
  const threat=checkBallThreat(0,false);
  const collisionRisk=checkCollision(0,false);
  
  if((threat<70||collisionRisk)&&!shieldActive){
    const safe=findSafeTurn();
    action.turn=safe.turn;
    action.task="闪避";
    if(safe.bestD<30){
      if(canUse&&(p.item==="shield"||p.item==="rewind")){
        action.use=true;
        action.task="闪避";
      }else{
        action.turn*=0.5;
        action.brake=true;
        action.task="拉开";
      }
    }
    return action;
  }
  
  if((p.item==="laser"||p.item==="spread")&&enemyDist<300&&!isDangerous()){
    const ta=aimAt(target);
    const err=wrap(ta-p.a);
    action.turn=clamp(err*2-p.omega*0.12,-1,1);
    action.task="追击";
    if(Math.abs(err)<0.05&&canUse){
      action.use=true;
      action.task="追击";
    }
    if(canFire&&Math.abs(err)<0.1) action.fire=true;
    return action;
  }
  
  if(nearRock&&nearRock.hp>0&&!nearRock.big){
    const rd=dist(p.x,p.y,nearRock.x,nearRock.y);
    if(rd<400&&!isDangerous()){
      const leadX=nearRock.x+nearRock.vx*0.5;
      const leadY=nearRock.y+nearRock.vy*0.5;
      const ta=Math.atan2(leadY-p.y,leadX-p.x);
      const err=wrap(ta-p.a);
      action.turn=clamp(err*2-p.omega*0.12,-1,1);
      action.task="碎石";
      if(rd<300&&canFire&&Math.abs(err)<0.08&&!checkShotBlocked()){
        action.fire=true;
      }
      if(nearDrop&&dist(p.x,p.y,nearDrop.x,nearDrop.y)<rd){
        const dta=Math.atan2(nearDrop.y-p.y,nearDrop.x-p.x);
        const derr=wrap(dta-p.a);
        action.turn=clamp(derr*2-p.omega*0.1,-1,1);
        action.task="抢补给";
      }
      return action;
    }
  }
  
  if(nearDrop&&dist(p.x,p.y,nearDrop.x,nearDrop.y)<350){
    const ta=Math.atan2(nearDrop.y-p.y,nearDrop.x-p.x);
    const err=wrap(ta-p.a);
    action.turn=clamp(err*2-p.omega*0.1,-1,1);
    action.task="抢补给";
    if(canUse&&p.item==="boost"){
      action.use=true;
    }
    return action;
  }
  
  const ta=aimAt(target);
  const err=wrap(ta-p.a);
  action.turn=clamp(err*2-p.omega*0.12,-1,1);
  action.task="追击";
  
  if(enemyDist<500&&canFire&&!checkShotBlocked()){
    const aimErr=Math.abs(wrap(aimAt(target)-p.a));
    if(aimErr<0.1){
      action.fire=true;
    }
  }
  
  if(enemyDist<100&&!canFire){
    action.turn=clamp(action.turn*0.5,-0.5,0.5);
    action.task="绕飞";
  }
  
  if(enemyDist>700&&!p.item&&nearRock&&nearRock.hp>0&&!nearRock.big){
    const rd=dist(p.x,p.y,nearRock.x,nearRock.y);
    if(rd<300){
      const ta2=Math.atan2(nearRock.y-p.y,nearRock.x-p.x);
      const err2=wrap(ta2-p.a);
      action.turn=clamp(err2*2-p.omega*0.1,-1,1);
      action.task="碎石";
      if(canFire&&Math.abs(err2)<0.1&&rd<250&&!checkShotBlocked()){
        action.fire=true;
      }
    }
  }
  
  return action;
}
