function decide(s){"use strict";
const M=Math,C=(v,a,b)=>M.max(a,M.min(b,v)),H=M.hypot,W=d=>M.atan2(M.sin(d),M.cos(d)),n=s.t+1,p=s.me;
if(!s.t||!decide.m||decide.m.id!==p.id)decide.m={id:p.id,side:1,last:0,stuck:0,ox:p.x,oy:p.y,rew:null};
const m=decide.m;if(s.t-m.last>3){m.side=1;m.stuck=0;m.rew=null}m.last=s.t;
if(H(p.x-m.ox,p.y-m.oy)<.7)m.stuck++;else m.stuck=0;m.ox=p.x;m.oy=p.y;
if(p.recallAt&&m.rew===null)m.rew=s.back?{x:s.back.x,y:s.back.y}:null;if(!p.recallAt)m.rew=null;
const z=s.zone,inside=(x,y)=>!z.closed&&x>=z.left&&x<=z.right&&y>=z.top&&y<=z.bottom;
const boost=p.buffs&&p.buffs.boost>n,shield=p.buffs&&p.buffs.shield>n;
const walls=s.walls||[],en=s.enemies||[],balls=s.balls||[],drops=s.drops||[];
function ray(x,y,dx,dy,w,pad){let lo=0,hi=1e9,a=w.x-pad,b=w.x+w.width+pad,c=w.y-pad,d=w.y+w.height+pad;
if(M.abs(dx)<1e-8){if(x<=a||x>=b)return null}else{let u=(a-x)/dx,v=(b-x)/dx;if(u>v){let q=u;u=v;v=q}lo=M.max(lo,u);hi=M.min(hi,v)}
if(M.abs(dy)<1e-8){if(y<=c||y>=d)return null}else{let u=(c-y)/dy,v=(d-y)/dy;if(u>v){let q=u;u=v;v=q}lo=M.max(lo,u);hi=M.min(hi,v)}
return hi>=lo&&hi>=0?M.max(0,lo):null}
function clear(x,y,q,r){let dx=q.x-x,dy=q.y-y,L=H(dx,dy);if(L<1)return true;dx/=L;dy/=L;for(let w of walls){let t=ray(x,y,dx,dy,w,5);if(t!==null&&t<L-8)return false}return true}
function safe(x,y,pad){if(x<24+pad||x>1176-pad||y<24+pad||y>736-pad)return false;for(let w of walls)if(x>w.x-24-pad&&x<w.x+w.width+24+pad&&y>w.y-24-pad&&y<w.y+w.height+24+pad)return false;return true}
let target=null,score=1e9;for(let q of en){let d=H(q.x-p.x,q.y-p.y),v=d+(q.hp<p.hp?-35:0)+(q.item?-12:0)-q.hp*.35;if(v<score){score=v;target=q}}
let use=false,goal=null,task="巡航";
if(p.item==="shield"&&n-p.pickedAt>=20){let danger=p.hp<42||p.flash>0;for(let b of balls)if(b.owner!==p.id&&H(b.x-p.x,b.y-p.y)<100)danger=true;if(danger||target&&H(target.x-p.x,target.y-p.y)<85)use=true}
if(p.item==="boost"&&n-p.pickedAt>=20){let d=target?H(target.x-p.x,target.y-p.y):999;if(!inside(p.x,p.y)||drops.length||d>170&&d<650||p.hp<45)use=true}
if(p.item==="rewind"&&n-p.pickedAt>=20&&n>=120&&s.back&&(p.hp<48||!inside(p.x,p.y))&&inside(s.back.x,s.back.y)&&safe(s.back.x,s.back.y,2))use=true;
let spread=false;if(p.item==="spread"&&n-p.pickedAt>=20&&target){let d=H(target.x-p.x,target.y-p.y);if(d<260&&clear(p.x,p.y,target,5))use=spread=true}
let laser=false;if(p.item==="laser"&&n-p.pickedAt>=20&&target){let d=H(target.x-p.x,target.y-p.y);if(d<620&&clear(p.x,p.y,target,2))use=laser=true}
let bestDrop=null,ds=1e9;for(let d of drops){let dist=H(d.x-p.x,d.y-p.y),v=dist+(d.end-n<70?300:0)+(!inside(d.x,d.y)?500:0);let near=999;for(let q of en)near=M.min(near,H(q.x-d.x,q.y-d.y));v+=M.max(0,100-near)*.35;if(v<ds){ds=v;bestDrop=d}}
if(bestDrop&&(p.item===""||ds<230||p.item==="rewind"&&p.hp>65)){goal=bestDrop;task="抢补给"}
let danger=null,dscore=0;
for(let b of balls){if(b.owner===p.id&&!b.bounce)continue;let rx=b.x-p.x,ry=b.y-p.y,ux=b.vx-p.vx,uy=b.vy-p.vy,uu=ux*ux+uy*uy;if(uu<1)continue;let t=C(-(rx*ux+ry*uy)/uu,0,.55),dx=rx+ux*t,dy=ry+uy*t,d=H(dx,dy),now=H(rx,ry);if(d<48&&now<260){let v=(48-d)*2+(260-now)*.08;if(v>dscore){dscore=v;danger={x:dx,y:dy,b:b}}}}
for(let q of en){let d=H(q.x-p.x,q.y-p.y);if(d<100&&d<24+45){let v=100-d;if(v>dscore){dscore=v;danger={x:q.x-p.x,y:q.y-p.y,q:q}}}}
if(danger){goal=null;task="闪避";let b=danger.b,dx,dy;if(b){let sp=H(b.vx,b.vy)||1;dx=-b.vy/sp*m.side;dy=b.vx/sp*m.side;if((p.x-p.vx*.04-b.x)*dx+(p.y-p.vy*.04-b.y)*dy<0){dx=-dx;dy=-dy}}else{dx=-danger.x;dy=-danger.y;let L=H(dx,dy)||1;dx/=L;dy/=L}goal={x:p.x+dx*150,y:p.y+dy*150}}
let zx=(z.left+z.right)/2,zy=(z.top+z.bottom)/2;
if(z.closed){if(!goal){goal={x:600,y:380};task="拉开"}}else{let margin=42,dx=0,dy=0;if(p.x<z.left+margin)dx=1;if(p.x>z.right-margin)dx=-1;if(p.y<z.top+margin)dy=1;if(p.y>z.bottom-margin)dy=-1;if(dx||dy){goal={x:C(p.x+dx*180,z.left+35,z.right-35),y:C(p.y+dy*180,z.top+35,z.bottom-35)};task="避障"}else if(z.moving||z.nextAt!==null&&z.nextAt-n<45){let cx=C(p.x,z.left+55,z.right-55),cy=C(p.y,z.top+55,z.bottom-55);if(H(cx-p.x,cy-p.y)>20&&!bestDrop){goal={x:cx,y:cy};task="绕飞"}}}
if(!goal&&target){let dx=target.x-p.x,dy=target.y-p.y,d=H(dx,dy)||1,ux=dx/d,uy=dy/d,desired=d>300?1:d<145?-1:0,side=m.side;
let cover=null,cs=1e9;for(let w of walls){let cx=w.x+w.width/2,cy=w.y+w.height/2,dd=H(cx-p.x,cy-p.y);if(dd<cs&&dd<230&&H(cx-target.x,cy-target.y)<d+80){cs=dd;cover={x:cx,y:cy}}}
if(p.hp<35&&!shield&&cover&&d<280){goal=cover;task="避障"}else{goal={x:p.x+ux*desired*180-uy*side*(desired?65:150),y:p.y+uy*desired*180+ux*side*(desired?65:150)};task=desired<0?"拉开":desired>0?"追击":"绕飞"}}
if(!goal){goal={x:zx,y:zy};task="巡航"}
let gx=goal.x-p.x,gy=goal.y-p.y,gl=H(gx,gy)||1;gx/=gl;gy/=gl;
function blocked(x,y){return !safe(x,y,3)}
if(blocked(p.x+gx*35,p.y+gy*35)||p.blockedTicks>3||m.stuck>5){let base=M.atan2(gy,gx),found=false;for(let k=1;k<=12;k++){let off=(k%2?1:-1)*M.ceil(k/2)*M.PI/12*m.side,a=base+off,nx=M.cos(a),ny=M.sin(a);if(!blocked(p.x+nx*42,p.y+ny*42)){gx=nx;gy=ny;found=true;break}}if(!found){gx=-gx;gy=-gy}if(p.blockedTicks>8||m.stuck>12)m.side=-m.side;task="避障"}
let mx=gx-p.vx/240,my=gy-p.vy/240;
if(p.x<55)mx+= (55-p.x)/35;if(p.x>1145)mx-=(p.x-1145)/35;if(p.y<55)my+=(55-p.y)/35;if(p.y>705)my-=(p.y-705)/35;
for(let w of walls){let nx=C(p.x,w.x-30,w.x+w.width+30),ny=C(p.y,w.y-30,w.y+w.height+30),dx=p.x-nx,dy=p.y-ny,d=H(dx,dy);if(d<55&&d>0){mx+=dx/d*(55-d)/30;my+=dy/d*(55-d)/30}}
if(m.rew&&p.recallAt&&p.recallAt-n<3&&!safe(m.rew.x,m.rew.y,0)){mx=-mx;my=-my}
let aim=p.a,fire=false;
if(target){let rx=target.x-p.x,ry=target.y-p.y,vx=target.vx-p.vx,vy=target.vy-p.vy,A=vx*vx+vy*vy-420*420,B=2*(rx*vx+ry*vy),D=rx*rx+ry*ry,t=H(rx,ry)/420;
if(M.abs(A)>1e-5){let disc=B*B-4*A*D;if(disc>=0){let r=M.sqrt(disc),t1=(-B-r)/(2*A),t2=(-B+r)/(2*A);if(t1>0&&t2>0)t=M.min(t1,t2);else if(t1>0)t=t1;else if(t2>0)t=t2}}
t=C(t,0,1.4);aim=M.atan2(ry+target.vy*t,rx+target.vx*t);let err=W(aim-p.a),d=H(rx,ry),ok=clear(p.x,p.y,{x:target.x+target.vx*t,y:target.y+target.vy*t},4);
fire=ok&&d<720&&M.abs(W(aim-(p.a+p.omega/40)))<(spread?.34:laser?.075:.065)&&p.fireWait<=1&&(p.slots>0||p.reload===1);
if(laser)fire=M.abs(err)<.07&&ok;if(spread)fire=M.abs(err)<.32&&ok}
let turn=C(W(aim-p.a)*2.4-p.omega*.18,-1,1);
return {turn:turn,move:{x:mx,y:my},fire:fire,use:use,task:task}}
