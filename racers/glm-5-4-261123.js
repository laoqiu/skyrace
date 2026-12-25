function decide(s){
const n=s.t+1,p=s.me,C=Math.cos,S=Math.sin,H=Math.hypot,AT=Math.atan2;
const cl=(v,l,h)=>v<l?l:v>h?h:v;
const W=d=>AT(S(d),C(d));
const v0=(p.buffs&&p.buffs.boost>n)?168:112;
const sh=p.buffs&&p.buffs.shield>n;
// ---- target selection ----
let tg=null,ts=1e9,ed=1e9;
for(const e of s.enemies){
  const d=H(e.x-p.x,e.y-p.y);
  const sc=d+(e.buffs&&e.buffs.shield>n?200:0)+e.hp*1.5;
  if(sc<ts){ts=sc;tg=e;ed=d;}
}
// ---- drops ----
let dp=null,dd=1e9;
for(const d of s.drops){
  const t=H(d.x-p.x,d.y-p.y);
  if(t<dd&&d.end>n+60){dd=t;dp=d;}
}
// ---- small rock for supply ----
let rk=null,rd=1e9;
if(!dp&&s.drops.length<2){
  for(const r of s.rocks){
    if(r.big)continue;
    const t=H(r.x-p.x,r.y-p.y);
    if(t<rd){rd=t;rk=r;}
  }
}
// ---- aim point ----
let tx=600,ty=380,task="巡航";
if(dp&&(ed>180||!tg)){tx=dp.x;ty=dp.y;task="抢补给";}
else if(tg){
  const ev=(tg.buffs&&tg.buffs.boost>n)?168:112;
  const ex=C(tg.a)*ev,ey=S(tg.a)*ev;
  let t=ed/420;tx=tg.x;ty=tg.y;
  for(let i=0;i<3;i++){tx=tg.x+ex*t;ty=tg.y+ey*t;t=H(tx-p.x,ty-p.y)/420;}
  task="追击";
}else if(rk&&rd<520){tx=rk.x+rk.vx*rd/420;ty=rk.y+rk.vy*rd/420;task="碎石";}
const err=W(AT(tx-p.x,ty-p.y)-p.a);
let turn=cl(err*4-p.omega*0.2,-1,1),brake=false;
// ---- ammo ----
const ammo=p.fireWait<=1&&(p.slots>0||p.reload===1);
function blocked(){
  const mx=p.x+C(p.a)*23,my=p.y+S(p.a)*23;
  const dx=tx-mx,dy=ty-my,L=H(dx,dy)||1;
  for(const r of s.rocks){
    if(r===rk)continue;
    const t=cl(((r.x-mx)*dx+(r.y-my)*dy)/(L*L),0,1);
    if(H(mx+dx*t-r.x,my+dy*t-r.y)<r.r+10&&t*L<L-40)return true;
  }
  return false;
}
let fire=false;
if(ammo){
  if(task==="碎石"){if(Math.abs(err)<0.1&&!blocked())fire=true;}
  else if(tg&&Math.abs(err)<0.14&&ed<560&&!blocked())fire=true;
}
// ---- dodge simulation ----
function sim(tn,br){
  let x=p.x,y=p.y,a=p.a,w=p.omega,md=1e9;
  const bl=s.balls.map(b=>[b.x,b.y,b.vx/40,b.vy/40,b.owner]);
  for(let i=1;i<=16;i++){
    w+=cl(cl(tn,-1,1)*5.2-w,-1.8,1.8);
    a+=w/40;
    const v=v0*(br?0.68:1);
    x+=(C(a)*v+(i===1?p.kickX:0))/40;
    y+=(S(a)*v+(i===1?p.kickY:0))/40;
    x=cl(x,24,1176);y=cl(y,24,736);
    for(const r of s.rocks){
      if(H(x-r.x,y-r.y)<r.r+26)md=Math.min(md,0);
    }
    if(x<70||x>1130||y<70||y>690)md=Math.min(md,8);
    for(const b of bl){
      if(b[4]===p.id)continue;
      const bx=b[0]+b[2]*i,by=b[1]+b[3]*i;
      const d=H(bx-x,by-y)-21;
      if(d<md)md=d;
    }
    for(const e of s.enemies){
      const d=H(e.x-x,e.y-y)-(sh?0:26);
      if(d<md)md=d;
    }
  }
  return md;
}
const base=sim(turn,brake);
let best=base,bt=turn,bb=brake;
if(base<75){
  for(const c of [[-1,0],[1,0],[0,1],[-1,1],[1,1]]){
    const sc=sim(c[0],!!c[1]);
    if(sc>best+3){best=sc;bt=c[0];bb=!!c[1];}
  }
  turn=bt;brake=bb;task="闪避";
}
// ---- item usage ----
let use=false;
const it=p.item;
if(it&&n-p.pickedAt>=20&&!p.recallAt){
  const eA=tg?ed:1e9;
  if(it==="shield"&&(base<120||eA<130))use=true;
  else if(it==="laser"&&tg&&Math.abs(err)<0.06&&eA<1000)use=true;
  else if(it==="spread"&&tg&&eA<280&&Math.abs(err)<0.3)use=true;
  else if(it==="boost"&&(dd>300||(tg&&eA>350)))use=true;
  else if(it==="rewind"&&p.hp<35&&eA<220&&n>=120&&s.back)use=true;
}
return {turn:cl(turn,-1,1),brake,fire,use,task};
}
