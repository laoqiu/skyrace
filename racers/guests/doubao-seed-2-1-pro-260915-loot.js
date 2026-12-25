function decide(s){
 const n=s.t+1,p=s.me,z=s.zone,E=s.enemies||[],W=s.walls||[],B=s.balls||[],D=s.drops||[];
 const TAU=Math.PI*2,cl=(v,l,h)=>Math.max(l,Math.min(h,v));
 function an(x){return Math.atan2(Math.sin(x),Math.cos(x));}
 function av(x,y){return Math.atan2(y,x);}
 function ds(x,y,a,b){return Math.hypot(x-a,y-b);}
 function sh(q){return !!(q&&q.buffs&&q.buffs.shield>n);}
 function bo(q){return !!(q&&q.buffs&&q.buffs.boost>n);}
 function inside(x,y){return !z.closed&&x>=z.left&&x<=z.right&&y>=z.top&&y<=z.bottom;}
 function bad(x,y){
  if(x<25||x>1175||y<25||y>735)return true;
  for(let i=0;i<W.length;i++){const w=W[i];if(x>w.x-24&&x<w.x+w.width+24&&y>w.y-24&&y<w.y+w.height+24)return true;}
  return false;
 }
 function segBlock(x1,y1,x2,y2,o){
  for(let i=0;i<W.length;i++){const w=W[i],L=w.x-o,R=w.x+w.width+o,T=w.y-o,Q=w.y+w.height+o;
   let t0=0,t1=1,nx=0,ny=0;
   if(Math.abs(x2-x1)<1e-9){if(x1<=L||x1>=R)continue;}
   else{let a=(L-x1)/(x2-x1),b=(R-x1)/(x2-x1);if(a>b){const c=a;a=b;b=c;}t0=Math.max(t0,a);t1=Math.min(t1,b);}
   if(Math.abs(y2-y1)<1e-9){if(y1<=T||y1>=Q)continue;}
   else{let a=(T-y1)/(y2-y1),b=(Q-y1)/(y2-y1);if(a>b){const c=a;a=b;b=c;}t0=Math.max(t0,a);t1=Math.min(t1,b);}
   if(t1>=t0&&t1>0&&t0<1)return w;
  }
  return null;
 }
 const sp0=bo(p)?168:112, outNow=!inside(p.x,p.y), sp=sp0*(outNow?.5:1);
 function ret(vx,vy,tu,fire,use,label,bank){
  let dx=vx-p.vx,dy=vy-p.vy,l=Math.hypot(dx,dy);
  if(l>1e-6){const st=Math.min(1,sp/10/l);vx=p.vx+dx*st;vy=p.vy+dy*st;l=Math.hypot(vx,vy);if(l>sp){vx*=sp/l;vy*=sp/l;}}
  else {vx=0;vy=0;}
  if(!isFinite(vx)||!isFinite(vy)){vx=0;vy=0;}
  const o={turn:cl(isFinite(tu)?tu:-p.omega*.3,-1,1),move:{x:vx,y:vy}};
  if(fire)o.fire=true;if(use)o.use=true;if(label)o.task=label;if(bank)o.bank=bank;
  return o;
 }
 if(!E.length){
  let tx=600,ty=380;
  if(!z.closed){tx=cl(p.x,z.left+60,z.right-60);ty=cl(p.y,z.top+60,z.bottom-60);if(ds(p.x,p.y,tx,ty)<20){tx=600;ty=380;}}
  const a=av(tx-p.y?tx-p.x:1,tx-p.y?ty-p.y:0);
  return ret(Math.cos(av(ty-p.y,tx-p.x))*sp,Math.sin(av(ty-p.y,tx-p.x))*sp,0,p.item==="shield"&&p.hp<55,"巡航");
 }
 let q=E[0],bs=1e9;
 for(let i=0;i<E.length;i++){const e=E[i],d=ds(p.x,p.y,e.x,e.y),th=Math.abs(an(av(e.y-p.y,e.x-p.x)-p.a));
  const v=d*(sh(e)?2:1)-th*35+(e.hp<30?-80:0)+(bo(e)?80:0);
  if(v<bs){bs=v;q=e;}
 }
 let gx=600,gy=380,mode="巡航";
 if(!z.closed){gx=cl(p.x,z.left+55,z.right-55);gy=cl(p.y,z.top+55,z.bottom-55);if(ds(p.x,p.y,gx,gy)>12)mode="绕飞";else{gx=(z.left+z.right)/2;gy=(z.top+z.bottom)/2;}}
 let drop=null,db=1e18;
 for(let i=0;i<D.length;i++){const d=D[i],dis=ds(p.x,p.y,d.x,d.y);let v=dis+(p.item?260:0);
  if(d.end-n<120)v-=180;
  for(let j=0;j<E.length;j++){const ed=ds(E[j].x,E[j].y,d.x,d.y);if(ed<dis-15)v+=110;}
  if(v<db){db=v;drop=d;}
 }
 const qd=ds(p.x,p.y,q.x,q.y);
 if(drop&&(!p.item||db<qd*.65||drop.end-n<160)){gx=drop.x;gy=drop.y;mode="抢补给";}
 else if(mode!=="绕飞"){
  const range=bo(p)?215:150,ba=av(q.y-p.y,q.x-p.x)+(q.id%2?1:-1)*(p.hp<48?1.08:.78);
  if(qd>range){gx=q.x-Math.cos(ba)*range;gy=q.y-Math.sin(ba)*range;}
  else {gx=p.x+Math.cos(ba)*range*.62;gy=p.y+Math.sin(ba)*range*.62;}
  mode="追击";
 }
 if(!z.closed&&!inside(gx,gy)){gx=cl(gx,z.left+34,z.right-34);gy=cl(gy,z.top+34,z.bottom-34);mode="绕飞";}
 if(z.closed){gx=600;gy=380;}
 gx=cl(gx,34,1166);gy=cl(gy,34,726);
 let mx=gx-p.x,my=gy-p.y,ml=Math.hypot(mx,my);if(ml>1){mx/=ml;my/=ml;}
 let threat=0,bump=0;
 for(let i=0;i<B.length;i++){const b=B[i];if(b.end<=n||(b.owner===p.id&&b.bounce<1))continue;
  const rx=b.x-p.x,ry=b.y-p.y,u=b.vx-p.vx,v=b.vy-p.vy,uu=u*u+v*v,tm=cl(-(rx*u+ry*v)/(uu+1e-6),0,.65);
  const cd=Math.hypot(rx+u*tm,ry+v*tm);
  if(cd<39&&tm<.62){const h=(1-tm/.65)*(1-cd/39);threat=Math.max(threat,h);
   let side=rx*v-ry*u;if(Math.abs(side)<150)side=b.id%2?1:-1;
   const aa=av(b.vy,b.vx)+(side>0?Math.PI/2:-Math.PI/2);
   mx+=Math.cos(aa)*h*1.9;my+=Math.sin(aa)*h*1.9;
   if(cd<26){mx-=u/420;my-=v/420;}
  }
 }
 for(let i=0;i<E.length;i++){const e=E[i],d=ds(p.x,p.y,e.x,e.y);if(d<70){const f=(70-d)/70,aa=av(p.y-e.y,p.x-e.x);
  mx+=Math.cos(aa)*f*2.3;my+=Math.sin(aa)*f*2.3;bump=Math.max(bump,f);
  if(!sh(p)&&d<36){const side=Math.sin(av(e.y-p.y,e.x-p.x)-p.a)>0?1:-1;mx+=Math.cos(aa+side*1.25)*f;my+=Math.sin(aa+side*1.25)*f;}
 }}
 function clearTo(x,y){if(bad(x,y))return false;for(let i=1;i<=8;i++){const xx=p.x+(x-p.x)*i/8,yy=p.y+(y-p.y)*i/8;if(bad(xx,yy))return false;}return true;}
 if(!clearTo(p.x+mx*sp*2.2/40,p.y+my*sp*2.2/40)||p.blockedTicks>0){
  let bd=1e18,bx=mx,by=my,base=av(my,mx);
  for(let k=0;k<24;k++){const a=k*TAU/24,tx=p.x+Math.cos(a)*88,ty=p.y+Math.sin(a)*88;if(!clearTo(tx,ty))continue;
   let v=-ds(tx,ty,gx,gy)+Math.cos(a-base)*30;
   if(p.blockedTicks>1)v+=p.blockedTicks*8;
   if(v<bd){bd=v;bx=Math.cos(a);by=Math.sin(a);}
  }
  if(bd<1e17){mx=bx;my=by;if(p.blockedTicks>0)mode="避障";}
 }
 ml=Math.hypot(mx,my);if(ml>1){mx/=ml;my/=ml;}
 const t0=cl(-p.omega*.13,-1,1),wa=p.a+(p.omega+cl(cl(t0,-1,1)*5.2-p.omega,-1.8,1.8))/40,mox=p.x+Math.cos(wa)*23,moy=p.y+Math.sin(wa)*23;
 function lead(vx,vy){const rx=q.x-mox,ry=q.y-moy,A=vx*vx+vy*vy-420*420,B=2*(rx*vx+ry*vy),C=rx*rx+ry*ry;let tt=cl(qd/420,.02,3);
  if(Math.abs(A)<1e-6){if(Math.abs(B)>1e-6)tt=cl(-C/B,.02,3);}
  else{const d=B*B-4*A*C;if(d>=0){const a=(-B-Math.sqrt(d))/(2*A),b=(-B+Math.sqrt(d))/(2*A),c=[a,b].filter(x=>x>.015&&x<3.2);if(c.length)tt=Math.min(c[0],c[c.length-1]);}}
  return av(ry+vy*tt,rx+vx*tt);
 }
 const can=p.fireWait<=1&&(p.slots>0||p.reload===1);
 let aim=lead(q.vx,q.vy),err=Math.abs(an(aim-wa)),awall=null;
 const pw=segBlock(mox,moy,mox+Math.cos(wa)*Math.min(560,qd+80),moy+Math.sin(wa)*Math.min(560,qd+80),4);
 if(pw)err=9;
 if(can&&typeof shotReflectionAngle==="function"&&qd<430){
  for(let i=0;i<W.length;i++){const w=W[i],cw={x:w.x,y:w.y,width:w.width,height:w.height,hp:w.hp,type:w.type};
   for(let k=-4;k<=4;k++){const at=av(w.y+w.height/2-p.y,w.x+w.width/2-p.x)+k*.14,ra=shotReflectionAngle(cw,{x:p.x,y:p.y},at);
    if(ra===null||ra===undefined)continue;const e=Math.abs(an(at-wa));if(e>.3)continue;
    const ox=p.x+Math.cos(at)*24,oy=p.y+Math.sin(at)*24;
    for(let t=1;t<42;t++){const x=ox+Math.cos(ra)*10.5*t,y=oy+Math.sin(ra)*10.5*t;
     if(x<0||x>1200||y<0||y>760)break;
     if(ds(x,y,q.x,q.y)<31&&e<err){err=e;aim=at;awall=w;break;}
    }
   }
  }
 }
 const fire=can&&!sh(q)&&err<.155&&qd<570;
 let bank=awall&&fire?{wall:awall.id,target:q.id}:null;
 let use=false,it=p.item||"";
 if(it&&n-p.pickedAt>=20&&!p.recallAt){
  if(it==="shield"&&(threat>.32||bump>.22||qd<100||p.hp<36||(z.closed&&p.hp<60)))use=true;
  if(it==="boost"&&(mode==="抢补给"||qd>260||outNow||p.hp<48))use=true;
  if(it==="laser"&&qd<520){const la=lead(q.vx*.55,q.vy*.55);if(Math.abs(an(la-wa))<.12&&!segBlock(p.x,p.y,q.x,q.y,6))use=true;}
  if(it==="spread"&&qd<250&&Math.abs(an(lead(q.vx,q.vy)-wa))<.3)use=true;
  if(it==="rewind"&&n>=120&&s.back&&(p.hp<30||(threat>.65&&qd<190)||p.blockedTicks>12)){const b=s.back;if(!bad(b.x,b.y)&&ds(b.x,b.y,q.x,q.y)>38)use=true;}
 }
 let tu;
 if(threat>.22)tu=cl(an(av(my,mx)-p.a)*1.15-p.omega*.08,-1,1);
 else tu=cl(an(aim-p.a)*2.5-p.omega*.18,-1,1);
 const label=mode==="抢补给"?"抢补给":threat>.25?"闪避":awall?"反弹":fire?"追击":mode==="绕飞"?"绕飞":"巡航";
 return ret(mx*sp,my*sp,tu,fire,use,label,bank);
}
