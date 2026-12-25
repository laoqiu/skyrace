function decide(s){
 "use strict";
 const C=Math.cos,S=Math.sin,H=Math.hypot,A=Math.atan2;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const wrap=a=>A(S(a),C(a));
 const p=s.me,n=s.t+1,z=s.zone;
 const boost=p.buffs&&p.buffs.boost>n;
 const speed=(boost?168:112)*((z.closed||p.x<z.left||p.x>z.right||p.y<z.top||p.y>z.bottom)?.5:1);
 const inRect=(x,y,w,pad)=>x>w.x-pad&&x<w.x+w.width+pad&&y>w.y-pad&&y<w.y+w.height+pad;
 const blocked=(x,y)=>x<24||x>1176||y<24||y>736||s.walls.some(w=>inRect(x,y,w,24));
 const lineHit=(x,y,tx,ty,pad)=>{
  const dx=tx-x,dy=ty-y;
  for(const w of s.walls){
   let a=0,b=1;
   const l=w.x-pad,r=w.x+w.width+pad,t=w.y-pad,bot=w.y+w.height+pad;
   const ds=[-dx,dx,-dy,dy],qs=[x-l,r-x,y-t,bot-y];
   let ok=true;
   for(let i=0;i<4;i++){
    if(Math.abs(ds[i])<1e-9){if(qs[i]<0){ok=false;break;}}
    else{const v=qs[i]/ds[i];if(ds[i]<0){if(v>b){ok=false;break;}if(v>a)a=v;}else{if(v<a){ok=false;break;}if(v<b)b=v;}}
   }
   if(ok&&b>=0&&a<=1)return true;
  }
  return false;
 };
 let target=null,best=1e9;
 for(const e of s.enemies){
  const d=H(e.x-p.x,e.y-p.y);
  const score=d+(e.hp<p.hp?-35:0)+(e.item? -8:0);
  if(score<best){best=score;target=e;}
 }
 let danger=0,ax=0,ay=0,ram=null,ramD=1e9;
 const threats=[];
 for(const b of s.balls){
  const rx=b.x-p.x,ry=b.y-p.y,ux=b.vx-p.vx,uy=b.vy-p.vy;
  const uu=ux*ux+uy*uy;
  const t=uu>1?clamp(-(rx*ux+ry*uy)/uu,0,.65):0;
  const cx=rx+ux*t,cy=ry+uy*t,d=H(cx,cy);
  const near=H(rx,ry);
  if(d<62&&near<230){
   const weight=(62-d)/62*(b.spread?1:1.25)/(t+.12);
   const len=H(rx,ry)||1;
   ax-=rx/len*weight;ay-=ry/len*weight;
   danger=Math.max(danger,weight);
   threats.push({b,d,t});
  }
 }
 for(const e of s.enemies){
  const rx=e.x-p.x,ry=e.y-p.y,ux=e.vx-p.vx,uy=e.vy-p.vy;
  const uu=ux*ux+uy*uy,t=uu>1?clamp(-(rx*ux+ry*uy)/uu,0,.55):0;
  const d=H(rx+ux*t,ry+uy*t),now=H(rx,ry);
  if(d<ramD){ramD=d;ram=e;}
  if(d<52&&now<150){
   const w=(52-d)/20+1,len=now||1;
   ax-=rx/len*w;ay-=ry/len*w;
   danger=Math.max(danger,w*.7);
  }
  const aim=Math.abs(wrap(A(p.y-e.y,p.x-e.x)-e.a));
  if(now<175&&aim<.3&&(e.slots>0||e.reload<12)){
   const len=now||1,w=(175-now)/100+.3;
   ax+=-ry/len*w;ay+=rx/len*w;
   danger=Math.max(danger,w*.45);
  }
 }
 let mx=0,my=0,task="绕飞";
 if(target){
  const dx=target.x-p.x,dy=target.y-p.y,d=H(dx,dy)||1;
  const side=((p.id+target.id)&1)?1:-1;
  const desired=d>245?1:d<125?-1:0;
  mx=dx/d*desired+(-dy/d)*side*.85;
  my=dy/d*desired+(dx/d)*side*.85;
 }
 if(danger>.08){
  const l=H(ax,ay);
  if(l>.01){mx=ax/l*1.8+mx*.25;my=ay/l*1.8+my*.25;task="闪避";}
  else{mx=0;my=0;}
 }
 let urgent=null,ud=1e9;
 if(!p.item){
  for(const d of s.drops){
   const dist=H(d.x-p.x,d.y-p.y);
   if(dist<ud&&dist<310&&d.end>n+dist/2.8+8){ud=dist;urgent=d;}
  }
 }
 if(urgent&&danger<1.25){
  const dx=urgent.x-p.x,dy=urgent.y-p.y,l=H(dx,dy)||1;
  mx=dx/l*1.5;my=dy/l*1.5;task="抢补给";
 }
 const cx=(z.left+z.right)/2,cy=(z.top+z.bottom)/2;
 const margin=Math.min(p.x-z.left,z.right-p.x,p.y-z.top,z.bottom-p.y);
 if(!z.closed&&(margin<72||z.moving&&margin<125)){
  const dx=cx-p.x,dy=cy-p.y,l=H(dx,dy)||1,w=margin<0?3:1.5;
  mx+=dx/l*w;my+=dy/l*w;
  if(margin<0)task="拉开";
 }
 if(z.closed){const dx=600-p.x,dy=380-p.y,l=H(dx,dy)||1;mx+=dx/l*.3;my+=dy/l*.3;}
 let ml=H(mx,my);
 if(ml>1){mx/=ml;my/=ml;}
 const candidates=[[mx,my],[0,0],[-mx,-my],[-my,mx],[my,-mx],[1,0],[-1,0],[0,1],[0,-1]];
 let choice=candidates[0],score=-1e9;
 for(const c of candidates){
  const l=H(c[0],c[1]),v=speed/Math.max(1,l);
  const dvx=c[0]*v-p.vx,dvy=c[1]*v-p.vy;
  const step=Math.min(1,speed/10/(H(dvx,dvy)||1));
  let vx=p.vx+dvx*step,vy=p.vy+dvy*step;
  const cap=Math.max(1,H(vx,vy)/speed);vx/=cap;vy/=cap;
  let x=p.x,y=p.y,sc=-Math.abs(l-ml)*.08,minD=1e9;
  for(let k=1;k<=12;k++){
   let nx=x+vx/40,ny=y+vy/40;
   nx=clamp(nx,24,1176);ny=clamp(ny,24,736);
   for(const w of s.walls){
    if(inRect(nx,y,w,24))nx=x;
    if(inRect(nx,ny,w,24))ny=y;
   }
   x=nx;y=ny;
   for(const b of s.balls){
    if(n>=b.end)continue;
    const bx=b.x+b.vx*k/40,by=b.y+b.vy*k/40;
    const d=H(bx-x,by-y);
    if(d<minD)minD=d;
    if(d<30)sc-=(30-d)*2.5;
   }
   for(const e of s.enemies){
    const ex=e.x+e.vx*k/40,ey=e.y+e.vy*k/40,d=H(ex-x,ey-y);
    if(d<minD)minD=d;
    if(d<30)sc-=(30-d)*4;
   }
   if(!z.closed&&(x<z.left||x>z.right||y<z.top||y>z.bottom))sc-=2;
  }
  sc+=Math.min(minD,90)*.025;
  const travel=H(x-p.x,y-p.y);
  sc+=travel*.12;
  if(blocked(x,y))sc-=100;
  if(sc>score){score=sc;choice=c;}
 }
 mx=choice[0];my=choice[1];
 let aim=p.a,fire=false,use=false;
 if(target){
  const rx=target.x-p.x,ry=target.y-p.y;
  let t=H(rx,ry)/420;
  for(let i=0;i<3;i++)t=H(rx+target.vx*t,ry+target.vy*t)/420;
  const tx=target.x+target.vx*t,ty=target.y+target.vy*t;
  const w=p.omega+clamp(clamp(0,-1,1)*5.2-p.omega,-1.8,1.8);
  const gx=p.x+p.vx/40+C(p.a+w/40)*23,gy=p.y+p.vy/40+S(p.a+w/40)*23;
  aim=A(ty-gy,tx-gx);
  const err=Math.abs(wrap(aim-p.a));
  const clear=!lineHit(gx,gy,tx,ty,4);
  const ready=p.fireWait<=1&&(p.slots>0||p.reload===1);
  fire=ready&&clear&&err<(H(rx,ry)<100?.16:.075);
  if(target.hp<=16&&err<.14&&clear)fire=ready;
  if(p.item==="laser"&&n-p.pickedAt>=20&&err<.055&&clear)use=true;
  if(p.item==="spread"&&n-p.pickedAt>=20&&H(rx,ry)<190&&err<.28&&clear)use=true;
 }
 if(p.item==="shield"&&n-p.pickedAt>=20&&(danger>.8||p.hp<35||ramD<38))use=true;
 if(p.item==="boost"&&n-p.pickedAt>=20&&(margin<35||urgent&&ud>130||target&&H(target.x-p.x,target.y-p.y)>380))use=true;
 if(p.item==="rewind"&&n>=120&&n-p.pickedAt>=20&&s.back&&(p.hp<28||danger>1.5)&&!blocked(s.back.x,s.back.y)){
  let safe=true;
  for(const e of s.enemies)if(H(e.x-s.back.x,e.y-s.back.y)<55)safe=false;
  if(safe)use=true;
 }
 const err=wrap(aim-p.a);
 let turn=clamp(err*3.2-p.omega*.22,-1,1);
 if(!target)turn=clamp(-p.omega*.3,-1,1);
 if(!fire&&danger>1.2&&target&&H(target.x-p.x,target.y-p.y)<120)turn=clamp(err*2-p.omega*.18,-1,1);
 return {turn:turn,move:{x:mx,y:my},fire:fire,use:use,task:task};
}
