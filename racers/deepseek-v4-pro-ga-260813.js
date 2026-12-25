function decide(s){
const z=s.zone,p=s.me,n=s.t+1;
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const wrap=(d)=>Math.atan2(Math.sin(d),Math.cos(d));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const len=(v)=>Math.hypot(v.x,v.y);
const norm=(v)=>{const l=len(v)||1;return{x:v.x/l,y:v.y/l};};
const dot=(a,b)=>a.x*b.x+a.y*b.y;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const add=(a,b)=>({x:a.x+b.x,y:a.y+b.y});
const mul=(a,m)=>({x:a.x*m,y:a.y*m});
const inZone=(x,y)=>!z.closed&&x>=z.left&&x<=z.right&&y>=z.top&&y<=z.bottom;
const wallDist=(x,y)=>{let d=Infinity;for(const w of s.walls){const cx=clamp(x,w.x,w.x+w.width),cy=clamp(y,w.y,w.y+w.height);d=Math.min(d,Math.hypot(x-cx,y-cy));}return d;};
const nearWall=(x,y,m=30)=>{for(const w of s.walls){if(x>w.x-m&&x<w.x+w.width+m&&y>w.y-m&&y<w.y+w.height+m)return true;}return false;};
const predict=(turn,move,brake,use)=>{
const boosted=p.buffs.boost>n||(use&&p.item==="boost"&&n-p.pickedAt>=20&&!p.recallAt);
const w=p.omega+clamp(clamp(turn,-1,1)*5.2-p.omega,-1.8,1.8);
const a=p.a+w/40;
const out=z.closed||p.x<z.left||p.x>z.right||p.y<z.top||p.y>z.bottom;
const speed=(boosted?168:112)*(out?0.5:1);
let vx,vy;
if(move){
const v=speed/Math.max(1,Math.hypot(move.x,move.y));
const dx=move.x*v-p.vx,dy=move.y*v-p.vy;
const step=Math.min(1,speed/10/Math.hypot(dx,dy));
vx=p.vx+dx*step;vy=p.vy+dy*step;
const cap=Math.max(1,Math.hypot(vx,vy)/speed);
vx/=cap;vy/=cap;
}else{
vx=Math.cos(a)*speed*(brake?0.68:1);
vy=Math.sin(a)*speed*(brake?0.68:1);
}
let x=p.x+vx/40,y=p.y+vy/40;
x=clamp(x,24,1176);y=clamp(y,24,736);
for(const w of s.walls){
const x1=w.x-24,x2=w.x+w.width+24,y1=w.y-24,y2=w.y+w.height+24;
if(x>x1&&x<x2&&y>y1&&y<y2){
const dxl=x-x1,dxr=x2-x,dyt=y-y1,dyb=y2-y;
const m=Math.min(dxl,dxr,dyt,dyb);
if(m===dxl)x=x1;else if(m===dxr)x=x2;else if(m===dyt)y=y1;else y=y2;
}
}
return{x,y,a,w,vx,vy,boosted,speed};
};
const shootable=(e)=>{
const aim=Math.atan2(e.y-p.y,e.x-p.x);
const diff=wrap(aim-p.a);
return Math.abs(diff)<0.12&&p.fireWait<=1&&(p.slots>0||p.reload===1);
};
let threatD=Infinity,threatX=0,threatY=0;
for(const b of s.balls){
if(b.owner===p.id)continue;
const R=sub(b,p),U=sub({x:b.vx,y:b.vy},{x:p.vx,y:p.vy});
const t=clamp(-dot(R,U)/(dot(U,U)+1e-6),0,0.5);
const d=len(add(R,mul(U,t)));
if(d<threatD){threatD=d;threatX=b.x+b.vx*t;threatY=b.y+b.vy*t;}
}
let target=null,tScore=Infinity;
for(const e of s.enemies){
const d=dist(p,e),aimDiff=Math.abs(wrap(Math.atan2(e.y-p.y,e.x-p.x)-p.a));
const score=d*0.7+aimDiff*55+(e.hp<30?-35:0);
if(score<tScore){tScore=score;target=e;}
}
let turn=0,fire=false,use=false,brake=false;
let move={x:0,y:0};
const canUse=n-p.pickedAt>=20&&!p.recallAt;
if(p.item==="shield"&&canUse&&(threatD<70||(target&&dist(p,target)<90&&shootable(target))))use=true;
if(p.item==="boost"&&canUse&&(threatD<45||!inZone(p.x,p.y)||(target&&dist(p,target)>250)))use=true;
if(p.item==="laser"&&canUse&&target&&dist(p,target)<480){
const diff=wrap(Math.atan2(target.y-p.y,target.x-p.x)-p.a);
if(Math.abs(diff)<0.08){use=true;fire=false;}
}
if(p.item==="rewind"&&canUse&&(p.hp<35||threatD<45))use=true;
if(p.item==="spread"&&canUse&&target&&dist(p,target)<320&&shootable(target))use=true;
const zcx=(z.left+z.right)/2,zcy=(z.top+z.bottom)/2;
if(z.closed||(!inZone(p.x,p.y)&&z.stage===6)){
const dir=Math.atan2(zcy-p.y,zcx-p.x);
const diff=wrap(dir-p.a);
turn=clamp(diff*2-p.omega*0.12,-1,1);
move=norm({x:zcx-p.x,y:zcy-p.y});
}else if(target){
const d=dist(p,target),aim=Math.atan2(target.y-p.y,target.x-p.x);
const diff=wrap(aim-p.a);
if(Math.abs(diff)<0.12&&p.fireWait<=1&&(p.slots>0||p.reload===1)){
const pred=predict(diff*2-p.omega*0.12,{x:0,y:0},false,use);
const px=pred.x+Math.cos(pred.a)*23,py=pred.y+Math.sin(pred.a)*23;
if(wallDist(px,py)>10)fire=true;
}
if(d>120){
const ahead=(()=>{for(let i=1;i<=8;i++){const px=p.x+Math.cos(p.a)*i*12,py=p.y+Math.sin(p.a)*i*12;if(nearWall(px,py,4))return i*12;}return 100;})();
if(ahead<60&&Math.abs(diff)<0.5){turn=clamp(diff*0.4+p.omega*0.1+0.7,-1,1);move=norm({x:Math.sin(p.a),y:-Math.cos(p.a)});}
else{turn=clamp(diff*2-p.omega*0.12,-1,1);move=norm(sub(target,{x:p.x,y:p.y}));}
}else if(d<50){
if(Math.abs(diff)>Math.PI/2){turn=clamp(wrap(p.a+2.4),-1,1);move={x:-Math.cos(p.a),y:-Math.sin(p.a)};}
else{turn=clamp(diff*2-p.omega*0.12,-1,1);move=norm(sub(p,target));}
}else{
turn=clamp(diff*2-p.omega*0.12,-1,1);
move=Math.abs(diff)<0.6?norm(sub(p,target)):norm({x:Math.sin(p.a),y:-Math.cos(p.a)});
}
}
const dropBest=(()=>{let b=null,bd=Infinity;for(const d of s.drops){const dd=dist(p,d);if(dd<bd){bd=dd;b=d;}}return b;})();
if(dropBest&&p.hp<100&&!target){
const dd=dist(p,dropBest),diff=wrap(Math.atan2(dropBest.y-p.y,dropBest.x-p.x)-p.a);
if(dd>120){turn=clamp(diff*2-p.omega*0.12,-1,1);move=norm(sub(dropBest,{x:p.x,y:p.y}));}
}
if(p.blockedTicks>2){
const wd=wallDist(p.x,p.y);
if(wd<20){turn=clamp(p.omega*0.2+Math.sin(s.t*0.1)*0.8,-1,1);move=norm({x:Math.cos(p.a+2.5),y:Math.sin(p.a+2.5)});}
}
if(threatD<80&&threatX!==0){
const dir=Math.atan2(p.y-threatY,p.x-threatX);
const diff=wrap(dir-p.a);
turn=clamp(diff*3-p.omega*0.2,-1,1);
move=norm({x:Math.sin(p.a),y:-Math.cos(p.a)});
if(threatD<30)move=mul(move,1.2);
}
const wn=wallDist(p.x+move.x/40,p.y+move.y/40);
if(wn<12&&!fire){
const alt=norm({x:Math.sin(p.a),y:-Math.cos(p.a)});
const wa=wallDist(p.x+alt.x/40,p.y+alt.y/40);
if(wa>wn)move=alt;
}
if(!move.x&&!move.y)move={x:Math.sin(p.a),y:-Math.cos(p.a)};
return{turn:clamp(turn,-1,1),fire:!!fire,move:norm(move),use:!!use};
}
