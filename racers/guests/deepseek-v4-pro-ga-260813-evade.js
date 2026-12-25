function decide(s) {
  const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
  const wrap=d=>Math.atan2(Math.sin(d),Math.cos(d));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const n=s.t+1;
  const p=s.me;
  const z=s.zone;
  const inZone=(x,y)=>!z.closed&&x>=z.left&&x<=z.right&&y>=z.top&&y<=z.bottom;
  const outNow=z.closed||p.x<z.left||p.x>z.right||p.y<z.top||p.y>z.bottom;
  const boosted=(p.buffs&&p.buffs.boost&&p.buffs.boost>n)||(p.item==="boost"&&n-p.pickedAt>=20&&n>=120);
  const speed=(boosted?168:112)*(outNow?0.5:1);
  const wallDist=24;
  const EPS=1e-6;
  const hasShield=(p.buffs&&p.buffs.shield&&p.buffs.shield>n)||(p.item==="shield"&&n-p.pickedAt>=20&&n>=120);

  const enemies=s.enemies;
  let target=null;
  let minD=Infinity;
  for(const e of enemies){
    const d=dist(p,e);
    if(d<minD){minD=d;target=e;}
  }

  function futurePos(plane, steps){
    if(steps<=0)return {x:plane.x,y:plane.y,a:plane.a};
    let a=plane.a, w=plane.omega, x=plane.x, y=plane.y, vx=plane.vx, vy=plane.vy;
    for(let i=0;i<steps;i++){
      w+=clamp(clamp(0,-1,1)*5.2-w,-1.8,1.8);
      a+=w/40;
      const sp=112*(boosted?1.5:1)*((z.closed||x<z.left||x>z.right||y<z.top||y>z.bottom)?0.5:1);
      vx=Math.cos(a)*sp;vy=Math.sin(a)*sp;
      x+=vx/40;y+=vy/40;
    }
    return {x,y,a};
  }

  function checkThreats(mx,my){
    let minSep=Infinity;
    for(const e of enemies){
      const ex=e.x+e.vx*0.5, ey=e.y+e.vy*0.5;
      const d=Math.hypot(mx-ex,my-ey);
      if(d<minSep)minSep=d;
      if(d<24)return 0;
    }
    for(const b of s.balls){
      if(b.owner!==p.id){
        const bx=b.x+b.vx*0.5, by=b.y+b.vy*0.5;
        const d=Math.hypot(mx-bx,my-by);
        if(d<minSep)minSep=d;
        if(d<26)return 0;
      }
    }
    return minSep;
  }

  function constrainPos(x,y){
    x=clamp(x,24,1176);
    y=clamp(y,24,736);
    for(const w of s.walls){
      const l=w.x-wallDist,r=w.x+w.width+wallDist,t=w.y-wallDist,b=w.y+w.height+wallDist;
      if(x>l&&x<r&&y>t&&y<b){
        const dl=x-l,dr=r-x,dt=y-t,db=b-y;
        const m=Math.min(dl,dr,dt,db);
        if(m===dl)x=l;else if(m===dr)x=r;else if(m===dt)y=t;else y=b;
      }
    }
    return {x,y};
  }

  function fireAim(){
    if(!target)return {fire:false,turn:0};
    const gx=p.x+Math.cos(p.a)*23, gy=p.y+Math.sin(p.a)*23;
    const tvx=target.vx,tvy=target.vy;
    const rdx=target.x-gx, rdy=target.y-gy;
    const a=420*420-(tvx*tvx+tvy*tvy);
    const b=2*(rdx*tvx+rdy*tvy);
    const c=rdx*rdx+rdy*rdy;
    let t=0;
    if(Math.abs(a)<EPS){
      if(Math.abs(b)>EPS)t=-c/b;
    }else{
      const disc=b*b-4*a*c;
      if(disc>=0){
        const s1=(-b-Math.sqrt(disc))/(2*a), s2=(-b+Math.sqrt(disc))/(2*a);
        if(s1>0&&s2>0)t=Math.min(s1,s2);else if(s1>0)t=s1;else t=s2;
      }
    }
    if(t>0&&t<=0.4){
      const px=target.x+tvx*t, py=target.y+tvy*t;
      const aim=Math.atan2(py-gy,px-gx);
      const err=wrap(aim-p.a);
      return {fire:Math.abs(err)<0.1, turn:clamp(err*2.5-p.omega*0.1,-1,1), aim:err};
    }
    return {fire:false,turn:0,aim:0};
  }

  const ballThreats=s.balls.filter(b=>b.owner!==p.id);
  let danger=0, dangerDir=null;
  for(const b of ballThreats){
    const r={x:b.x-p.x,y:b.y-p.y};
    const u={x:b.vx-p.vx,y:b.vy-p.vy};
    const dot=r.x*u.x+r.y*u.y;
    const usq=u.x*u.x+u.y*u.y;
    let t=0;
    if(usq>EPS)t=clamp(-dot/usq,0,0.5);
    const dx=r.x+u.x*t, dy=r.y+u.y*t;
    const d=Math.hypot(dx,dy);
    if(d<60){
      danger=Math.max(danger,60-d);
      dangerDir={x:dx/(d+EPS),y:dy/(d+EPS)};
    }
  }
  let proxThreat=0, proxDir=null;
  for(const e of enemies){
    const d=dist(p,e);
    if(d<150){
      const inv=150-d;
      if(inv>proxThreat){
        proxThreat=inv;
        const dx=e.x-p.x,dy=e.y-p.y;
        const L=Math.hypot(dx,dy)+EPS;
        proxDir={x:dx/L,y:dy/L};
      }
    }
  }

  let mx=0,my=0,turn=0,fire=false,use=false,task="巡航",bank=null;
  const aim=fireAim();
  if(aim.fire){
    fire=true;
    const dir=aim.aim;
    mx=Math.cos(p.a+dir*0.5)*0.6;
    my=Math.sin(p.a+dir*0.5)*0.6;
    turn=aim.turn;
    task="追击";
  }else if(danger>15||proxThreat>80){
    let bestMove={x:0,y:0},bestSep=-1;
    const candidates=[
      {x:-1,y:0},{x:1,y:0},{x:0,y:-1},{x:0,y:1},
      {x:-1,y:-1},{x:-1,y:1},{x:1,y:-1},{x:1,y:1},
      {x:0,y:0}
    ];
    for(const c of candidates){
      const nx=p.x+c.x*8,ny=p.y+c.y*8;
      const cp=constrainPos(nx,ny);
      const sep=checkThreats(cp.x,cp.y);
      if(sep>bestSep){
        bestSep=sep;bestMove=c;
      }
    }
    mx=bestMove.x;my=bestMove.y;
    turn=0;
    task="闪避";
    if(aim.aim&&Math.abs(aim.aim)<0.3){
      fire=true;mx=Math.cos(p.a+aim.aim*0.4)*0.5;my=Math.sin(p.a+aim.aim*0.4)*0.5;
      task="闪避反击";
    }
  }else if(target){
    const d=dist(p,target);
    const fa=fireAim();
    if(fa.fire&&d<350){
      fire=true;turn=fa.turn;
      mx=Math.cos(p.a+fa.aim*0.5)*0.5;
      my=Math.sin(p.a+fa.aim*0.5)*0.5;
      task="追击";
    }else{
      const dx=target.x-p.x,dy=target.y-p.y;
      const L=Math.hypot(dx,dy)+EPS;
      const dirA=Math.atan2(dy,dx);
      const err=wrap(dirA-p.a);
      if(d>200){
        mx=Math.cos(p.a)*0.8;my=Math.sin(p.a)*0.8;
        turn=clamp(err*2-p.omega*0.12,-1,1);
        task="追击";
      }else{
        mx=Math.cos(p.a+err)*0.6;my=Math.sin(p.a+err)*0.6;
        turn=clamp(err*2.5-p.omega*0.15,-1,1);
        task="追击";
      }
      if(Math.abs(err)<0.15&&d<320){
        fire=true;
        const vx=target.vx-p.vx,vy=target.vy-p.vy;
        const rel=Math.hypot(dx+vx*0.3,dy+vy*0.3);
        if(rel>60)fire=true;
      }
    }
  }else{
    const cx=(z.left+z.right)/2,cy=(z.top+z.bottom)/2;
    const dx=cx-p.x,dy=cy-p.y;
    const L=Math.hypot(dx,dy)+EPS;
    mx=Math.cos(p.a)*0.6;my=Math.sin(p.a)*0.6;
    turn=clamp(wrap(Math.atan2(dy,dx)-p.a)*1.5-p.omega*0.1,-1,1);
    if(L<80){mx=0;my=0;turn=0;task="巡航";}
  }

  for(const d of s.drops){
    const dd=dist(p,d);
    if(dd<150){
      const dx=d.x-p.x,dy=d.y-p.y,L=Math.hypot(dx,dy)+EPS;
      if(dd>40){
        mx=dx/L;my=dy/L;
        turn=clamp(wrap(Math.atan2(dy,dx)-p.a)*1.5-p.omega*0.1,-1,1);
        task="抢补给";
      }else{
        mx=dx/L;my=dy/L;turn=0;task="抢补给";
      }
      break;
    }
  }

  for(const w of s.walls){
    const l=w.x-wallDist,r=w.x+w.width+wallDist,t=w.y-wallDist,b=w.y+w.height+wallDist;
    if(p.x>l&&p.x<r&&p.y>t&&p.y<b){
      mx*=-0.5;my*=-0.5;task="避障";
      break;
    }
    if(p.x<l+10&&p.x>l-10&&p.y>t&&p.y<b){
      mx=-1;my=0;task="避障";
    }
    if(p.x>r-10&&p.x<r+10&&p.y>t&&p.y<b){
      mx=1;my=0;task="避障";
    }
    if(p.y<t+10&&p.y>t-10&&p.x>l&&p.x<r){
      mx=0;my=-1;task="避障";
    }
    if(p.y>b-10&&p.y<b+10&&p.x>l&&p.x<r){
      mx=0;my=1;task="避障";
    }
  }

  if(outNow){
    const cx=(z.left+z.right)/2,cy=(z.top+z.bottom)/2;
    const dx=cx-p.x,dy=cy-p.y,L=Math.hypot(dx,dy)+EPS;
    const escape=80;
    if(z.closed||L>escape){
      mx=dx/L;my=dy/L;
      turn=clamp(wrap(Math.atan2(dy,dx)-p.a)*2-p.omega*0.12,-1,1);
      if(p.blockedTicks>3){
        const perp=Math.atan2(-dx,dy);
        mx=Math.cos(perp);my=Math.sin(perp);
        turn=clamp(wrap(perp-p.a)*1.5-p.omega*0.1,-1,1);
      }
      task="抢补给";
    }else if(L>30){
      mx=dx/L;my=dy/L;turn=0;task="巡航";
    }
  }

  if(p.item==="shield"&&danger>10&&!hasShield)use=true;
  if(p.item==="boost"&&outNow&&!boosted&&n-p.pickedAt>=20)use=true;
  if(p.item==="rewind"&&!hasShield&&danger>30&&n>=120)use=true;

  let finalMx=mx,finalMy=my;
  const len=Math.hypot(mx,my);
  if(len>1){finalMx/=len;finalMy/=len;}
  if(len<0.05){finalMx=0;finalMy=0;}
  const cp=constrainPos(p.x+finalMx*2,p.y+finalMy*2);
  finalMx=(cp.x-p.x)/2;finalMy=(cp.y-p.y)/2;
  const L2=Math.hypot(finalMx,finalMy);
  if(L2>1){finalMx/=L2;finalMy/=L2;}

  return {
    turn:clamp(turn,-1,1),
    move:{x:finalMx,y:finalMy},
    fire:fire,
    use:use,
    task:task,
    bank:bank
  };
}
