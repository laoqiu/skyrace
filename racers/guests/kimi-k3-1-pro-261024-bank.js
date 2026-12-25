function decide(s){"use strict";
const M=Math,C=(v,a,b)=>M.max(a,M.min(b,v)),W=a=>M.atan2(M.sin(a),M.cos(a)),H=M.hypot;
const p=s.me,n=s.t+1,E=s.enemies,R=s.rocks,B=s.balls;
const wrap=a=>W(a),turnFor=(a,w)=>C(W(a-p.a)*2.3-w*.16,-1,1);
const pos=(q,t)=>({x:q.x+q.vx*t/40,y:q.y+q.vy*t/40});
let target=null,score=1e9;
for(const q of E){const d=H(q.x-p.x,q.y-p.y),v=d-q.hp*1.8+(q.lock?35:0);if(v<score){score=v;target=q}}
let tx=target?target.x:600,ty=target?target.y:380,td=target?H(tx-p.x,ty-p.y):999;
let danger=0,dx=0,dy=0;
for(const b of B){if(b.owner===p.id&&b.bounce===0)continue;const rx=b.x-p.x,ry=b.y-p.y,ux=b.vx-M.cos(p.a)*112,uy=b.vy-M.sin(p.a)*112,u=ux*ux+uy*uy;if(u<1)continue;const t=C(-(rx*ux+ry*uy)/u,0,.65),ex=rx+ux*t,ey=ry+uy*t,d=H(ex,ey);if(d<48){const z=(48-d)*2.4+(b.spread?5:12);danger+=z;dx-=ex/(d+1)*z;dy-=ey/(d+1)*z}}
for(const q of E){const rx=q.x-p.x,ry=q.y-p.y,d=H(rx,ry),vx=M.cos(q.a)*(q.buffs&&q.buffs.boost>n?168:112)-M.cos(p.a)*112,vy=M.sin(q.a)*(q.buffs&&q.buffs.boost>n?168:112)-M.sin(p.a)*112,u=vx*vx+vy*vy,t=C(-(rx*vx+ry*vy)/(u+1e-6),0,.6),ex=rx+vx*t,ey=ry+vy*t,dd=H(ex,ey);if(dd<65){const z=(65-dd)*1.5;danger+=z;dx-=ex/(dd+1)*z;dy-=ey/(dd+1)*z}if(d<230&&M.abs(W(M.atan2(-ry,-rx)-q.a))<.2)danger+=18}
for(const r of R){const d=H(r.x-p.x,r.y-p.y)-r.r-24;if(d<75){const z=(75-d)*1.2;danger+=z;dx+=(p.x-r.x)/(d+r.r+25)*z;dy+=(p.y-r.y)/(d+r.r+25)*z}}
const edge=M.min(p.x-24,1176-p.x,p.y-24,736-p.y);if(edge<65){danger+=(65-edge)*.5;dx+=(600-p.x)*.05;dy+=(380-p.y)*.05}
let item=p.item,use=false,task="追击";
const shield=p.buffs&&p.buffs.shield>n,boost=p.buffs&&p.buffs.boost>n;
if(item&&n-p.pickedAt>=20&&!p.recallAt){if(item==="shield"&&(danger>12||p.hp<35))use=true;if(item==="boost"&&(td>260||danger>20))use=true;if(item==="rewind"&&s.back&&p.hp<45&&danger>8&&n>=120)use=true;if(item==="spread"&&target&&td<190)use=true;if(item==="laser"&&target&&td<650)use=true}
let drop=null,ds=1e9;if(!item||danger<8)for(const d of s.drops){const z=H(d.x-p.x,d.y-p.y)+(d.end-n<80?500:0);if(z<ds&&z<330){ds=z;drop=d}}
if(drop&&danger<25){tx=drop.x;ty=drop.y;task="抢补给"}
let desired=M.atan2(ty-p.y,tx-p.x),brake=false,fire=false,bank;
if(danger>10){desired=M.atan2(dy,dx);task="闪避";if(danger>35)brake=true}
else if(target){const vx=target.vx||0,vy=target.vy||0;let t=td/420;for(let i=0;i<3;i++)t=H(target.x+vx*t-p.x,target.y+vy*t-p.y)/420;const ax=target.x+vx*t,ay=target.y+vy*t;desired=M.atan2(ay-p.y,ax-p.x);
let clear=true;for(const r of R){const ax0=r.x-p.x,ay0=r.y-p.y,L=H(ax0,ay0),along=ax0*M.cos(desired)+ay0*M.sin(desired);if(along>0&&along<td&&H(ax0-M.cos(desired)*along,ay0-M.sin(desired)*along)<r.r+25)clear=false}
if(clear&&td<720&&M.abs(W(desired-p.a))<.09)fire=true;
if(!clear||td>430){let best=null,bs=1e9;
const mirrors=[{x:ax,y:-ay},{x:ax,y:1520-ay},{x:-ax,y:ay},{x:2400-ax,y:ay}];
for(const m of mirrors){const a=M.atan2(m.y-p.y,m.x-p.x),err=M.abs(W(a-p.a));let valid=true;for(const r of R){const rx=r.x-p.x,ry=r.y-p.y,al=rx*M.cos(a)+ry*M.sin(a);if(al>0&&al<td&&H(rx-M.cos(a)*al,ry-M.sin(a)*al)<r.r+8)valid=false}const z=err*300+H(m.x-p.x,m.y-p.y)*.04;if(valid&&z<bs){bs=z;best={a:a,err:err}}}
for(const r of R){if(r.big||r.hp<2)continue;const d=H(r.x-p.x,r.y-p.y);if(d>650)continue;const a=M.atan2(r.y-p.y,r.x-p.x),out=shotReflectionAngle(r,{x:p.x,y:p.y},a);if(out===null)continue;const ex=r.x+M.cos(out)*120,ey=r.y+M.sin(out)*120;let tt=H(ax-ex,ay-ey)/420;const gx=ax+vx*tt,gy=ay+vy*tt,err=M.abs(W(M.atan2(gy-r.y,gx-r.x)-out));if(err<.16){const z=err*500+d*.05;if(z<bs){bs=z;best={a:a,err:M.abs(W(a-p.a)),rock:r}}}}
if(best){desired=best.a;task="反弹";if(best.err<.055&&p.fireWait<=1&&(p.slots>0||p.reload===1)){fire=true;if(best.rock)bank={rock:best.rock.id,target:target.id}}}}
if(td<95){desired+=.8;brake=true;task="绕飞"}}
if(!target&&!drop){desired=M.atan2(380-p.y,600-p.x);task="巡航"}
const turn=turnFor(desired,p.omega);
if(fire&&!(p.fireWait<=1&&(p.slots>0||p.reload===1)))fire=false;
const o={turn:turn,fire:fire,task:task};if(brake)o.brake=true;if(use)o.use=true;if(bank)o.bank=bank;return o}
