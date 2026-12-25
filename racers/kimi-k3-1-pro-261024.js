function decide(s) {
  "use strict";
  const p=s.me,n=s.t+1,es=s.enemies,cl=(v,a,b)=>Math.max(a,Math.min(b,v)),wr=a=>Math.atan2(Math.sin(a),Math.cos(a)),hyp=Math.hypot;
  const vel=q=>{const a=s.planes[q.id];if(!a||a._t!==s.t){q._t=s.t;q._x=q.x;q._y=q.y;q._vx=0;q._vy=0;return{x:0,y:0}}return{x:q._vx||0,y:q._vy||0}};
  // Per-plane velocity is estimated from the public path-independent snapshot memory.
  if(!decide.m||decide.m.t>=s.t)decide.m={t:-1,ps:{},last:-1,side:1,item:""};
  const M=decide.m;
  if(M.t!==s.t){M.t=s.t;for(const q of s.planes){const o=M.ps[q.id];if(o&&s.t-o.t<8){q._vx=(q.x-o.x)/(s.t-o.t)*40;q._vy=(q.y-o.y)/(s.t-o.t)*40}else{q._vx=0;q._vy=0}M.ps[q.id]={x:q.x,y:q.y,t:s.t}}}
  const pv={x:p._vx||Math.cos(p.a)*112,y:p._vy||Math.sin(p.a)*112};
  const boost=(p.buffs&&p.buffs.boost>n)||(p.item==="boost"&&n-p.pickedAt>=20&&!p.recallAt);
  const shield=(p.buffs&&p.buffs.shield>n)||(p.item==="shield"&&n-p.pickedAt>=20&&!p.recallAt);
  let target=null,score=1e9;
  for(const q of es){const d=hyp(q.x-p.x,q.y-p.y),v=(q.hp||100)*2+d*.18-Math.abs(wr(Math.atan2(q.y-p.y,q.x-p.x)-p.a))*35;if(v<score){score=v;target=q}}
  let aim=p.a,fire=false,task="巡航",bank;
  if(target){
    const q=target,dx=q.x-p.x,dy=q.y-p.y,d=hyp(dx,dy),vx=q._vx||0,vy=q._vy||0;
    let tt=d/420;for(let i=0;i<3;i++)tt=cl((hyp(dx+vx*tt,dy+vy*tt))/420,0,2);
    aim=Math.atan2(dy+vy*tt,dx+vx*tt);
    const err=wr(aim-p.a),aligned=Math.abs(wr(aim-(p.a+p.omega/40)));
    fire=p.fireWait<=1&&(p.slots>0||p.reload===1)&&aligned<(d<180?.16:.075)&&d<650;
    task=d>260?"追击":"绕飞";
    // Prefer a deliberately marked single-rock bank only when its reflected bearing is useful.
    if(!fire&&d>170&&p.fireWait<=1&&(p.slots>0||p.reload===1)){
      const gx=p.x+Math.cos(p.a)*23,gy=p.y+Math.sin(p.a)*23;
      for(const r of s.rocks){if(hyp(r.x-p.x,r.y-p.y)>330)continue;const z=shotReflectionAngle(r,{x:gx,y:gy},p.a);if(z!==null&&Math.abs(wr(z-Math.atan2(q.y-gy,q.x-gx)))<.055){fire=true;bank={rock:r.id,target:q.id};task="反弹";break}}
    }
  }
  // Threat score for candidate controls, using short deterministic simulations.
  const threats=[];
  for(const b of s.balls){const dx=b.x-p.x,dy=b.y-p.y,d=hyp(dx,dy);if(d>260)continue;const ux=b.vx-pv.x,uy=b.vy-pv.y,uu=ux*ux+uy*uy,t=uu?cl(-(dx*ux+dy*uy)/uu,0,.65):0;if(hyp(dx+ux*t,dy+uy*t)<55)threats.push(b)}
  for(const q of es){const d=hyp(q.x-p.x,q.y-p.y);if(d<150)threats.push(q);const ae=Math.abs(wr(Math.atan2(p.y-q.y,p.x-q.x)-q.a));if(d<230&&ae<.22&&(q.slots>0||q.reload<8))threats.push({x:q.x,y:q.y,vx:Math.cos(q.a)*420,vy:Math.sin(q.a)*420,virtual:true})}
  let danger=threats.length>0;
  for(const r of s.rocks){const d=hyp(r.x-p.x,r.y-p.y)-r.r;if(d<105&&Math.cos(p.a)*(r.x-p.x)+Math.sin(p.a)*(r.y-p.y)>0){danger=true;break}}
  if(p.x<75||p.x>1125||p.y<75||p.y>685)danger=true;
  let turn=cl(wr(aim-p.a)*2.2-p.omega*.16,-1,1),brake=false;
  if(danger){
    let best=-1e30,bt=0,bb=false;
    for(const c of [-1,-.55,0,.55,1])for(const br of [false,true]){
      let x=p.x,y=p.y,a=p.a,o=p.omega,sc=0;
      for(let k=1;k<=18;k++){
        const w=o+cl(c*5.2-o,-1.8,1.8);o=w;a+=w/40;const v=(boost?168:112)*(br?.68:1);x+=Math.cos(a)*v/40;y+=Math.sin(a)*v/40;
        let md=1e4;
        for(const b of threats){if(b.virtual)continue;const qx=b.x+(b.vx||0)*k/40,qy=b.y+(b.vy||0)*k/40;md=Math.min(md,hyp(qx-x,qy-y))}
        if(md<25)sc-=1500*(19-k);else if(md<48)sc-=(48-md)*8;
        for(const q of es){const d=hyp(q.x-x,q.y-y);if(d<32)sc-=900;else if(d<65)sc-=(65-d)*2}
        for(const r of s.rocks){const d=hyp(r.x-x,r.y-y)-r.r-24;if(d<0)sc-=2500;else if(d<25)sc-=(25-d)*5}
        if(x<28||x>1172||y<28||y>732)sc-=1800;
        if(k===18){sc+=Math.min(md,100)*2;sc-=Math.abs(c)*.3;if(br)sc-=1}
      }
      if(sc>best){best=sc;bt=c;bb=br}
    }
    turn=bt;brake=bb;task="闪避";if(best<-2000)fire=false;
  }else{
    // Boundary and rock tangential steering when no immediate projectile threat exists.
    let ax=0,ay=0;
    if(p.x<100)ax+=(100-p.x)*2;if(p.x>1100)ax-=(p.x-1100)*2;if(p.y<100)ay+=(100-p.y)*2;if(p.y>660)ay-=(p.y-660)*2;
    for(const r of s.rocks){const dx=p.x-r.x,dy=p.y-r.y,d=hyp(dx,dy),rr=r.r+85;if(d<rr){ax+=dx/(d||1)*(rr-d)*4;ay+=dy/(d||1)*(rr-d)*4}}
    if(ax||ay){const away=Math.atan2(ay,ax),side=wr(away-p.a)>=0?1:-1;turn=cl(wr(away+side*.7-p.a)*2-p.omega*.15,-1,1);task="避障"}
  }
  // Collect a nearby drop, or break a small rock when no urgent evasion is needed.
  let drop=null,dd=230;
  if(!danger)for(const d of s.drops){const z=hyp(d.x-p.x,d.y-p.y);if(z<dd&&d.end>n+20){dd=z;drop=d}}
  if(drop){const a=Math.atan2(drop.y-p.y,drop.x-p.x);turn=cl(wr(a-p.a)*2.2-p.omega*.16,-1,1);task="抢补给";brake=dd<45}
  else if(!danger&&!target&&s.rocks.length){let r=null,rd=400;for(const q of s.rocks)if(!q.big){const d=hyp(q.x-p.x,q.y-p.y);if(d<rd){rd=d;r=q}}if(r){turn=cl(wr(Math.atan2(r.y-p.y,r.x-p.x)-p.a)*2-p.omega*.15,-1,1);fire=Math.abs(wr(Math.atan2(r.y-p.y,r.x-p.x)-p.a))<.08;task="碎石"}}
  let use=false;
  const ready=p.item&&n-p.pickedAt>=20&&!p.recallAt;
  if(ready){
    if(p.item==="shield"&&(danger||p.hp<45||target&&hyp(target.x-p.x,target.y-p.y)<80))use=true;
    if(p.item==="boost"&&target&&hyp(target.x-p.x,target.y-p.y)>260&&!danger)use=true;
    if(p.item==="spread"&&target&&hyp(target.x-p.x,target.y-p.y)<190&&Math.abs(wr(Math.atan2(target.y-p.y,target.x-p.x)-p.a))<.35)use=true;
    if(p.item==="laser"&&target&&Math.abs(wr(aim-p.a))<.045&&hyp(target.x-p.x,target.y-p.y)<700)use=true;
    if(p.item==="rewind"&&n>=120&&s.back&&p.hp<35&&danger)use=true;
    if(use)task=p.item==="boost"?"拉开":task;
  }
  const out={turn:cl(turn,-1,1),fire:fire,brake:brake,use:use,task:task};
  if(bank&&fire)out.bank=bank;
  return out;
}
