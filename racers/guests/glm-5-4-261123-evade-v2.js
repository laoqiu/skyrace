function decide(s){
var n=s.t+1,p=s.me;if(!p)return{turn:0};
var CL=function(v,l,h){return v<l?l:v>h?h:v;};
var W=function(d){return Math.atan2(Math.sin(d),Math.cos(d));};
var z=s.zone||{left:0,right:1200,top:0,bottom:760,closed:false,nextAt:null,stage:0};
var balls=s.balls||[],rocks=s.rocks||[],drops=s.drops||[],en=s.enemies||[];
var bo=!!(p.buffs&&p.buffs.boost>n),spd=bo?168:112;
var zl=z.left,zr=z.right,zt=z.top,zb=z.bottom;
if(z.nextAt!=null&&z.nextAt!==undefined&&z.stage<6){var k=z.nextAt-n<200?CL(1-(z.nextAt-n)/200,0,1):0;zl+=100*k;zr-=100*k;zt+=63.4*k;zb-=63.4*k;}
var cx=(zl+zr)/2,cy=(zt+zb)/2;
if(typeof decide.px!=="number"){decide.px=p.x;decide.py=p.y;decide.st=0;}
var mv=Math.hypot(p.x-decide.px,p.y-decide.py);decide.px=p.x;decide.py=p.y;
decide.st=mv<0.8?decide.st+1:0;
var wall=Math.min(p.x-z.left,z.right-p.x,p.y-z.top,z.bottom-p.y);
if(!isFinite(wall))wall=0;
var out=!!z.closed||wall<=0;
var toC=Math.atan2(cy-p.y,cx-p.x),errC=W(toC-p.a);
if(!isFinite(errC))errC=0;
var ca=Math.cos(p.a),sa=Math.sin(p.a);
var esc=false;
if(!z.closed){
if(p.x-zl<55&&ca<-0.1)esc=true;
if(zr-p.x<55&&ca>0.1)esc=true;
if(p.y-zt<55&&sa<-0.1)esc=true;
if(zb-p.y<55&&sa>0.1)esc=true;
}
if(out||decide.st>25)esc=true;
if(esc){
var te=errC*2.5-p.omega*0.25;
if(Math.abs(errC)>0.5)te=errC>0?1:-1;
return{turn:CL(te,-1,1),brake:false,fire:false,use:false,task:"避障"};
}
// threats
var mvx=ca*spd/40,mvy=sa*spd/40,th=[];
var i,b,dx,dy;
for(i=0;i<balls.length;i++){b=balls[i];
if(b.owner===p.id&&b.bounce===0)continue;
dx=b.x-p.x;dy=b.y-p.y;
if(!isFinite(dx)||!isFinite(dy))continue;
if(Math.hypot(dx,dy)>340)continue;
var ux=b.vx/40-mvx,uy=b.vy/40-mvy,uu=ux*ux+uy*uy+1e-6;
var t=CL(-(dx*ux+dy*uy)/uu,0,30);
var md=Math.hypot(dx+ux*t,dy+uy*t);
if(md<55)th.push({x:b.x,y:b.y,vx:b.vx/40,vy:b.vy/40,rr:28});
}
var q=null,qd=1e9;
for(i=0;i<en.length;i++){var e=en[i],d0=Math.hypot(e.x-p.x,e.y-p.y);
if(d0<qd){qd=d0;q=e;}
var ae=Math.abs(W(Math.atan2(p.y-e.y,p.x-e.x)-e.a));
var ev=(e.buffs&&e.buffs.boost>n)?168:112;
if(d0<130||(d0<300&&ae<0.35&&(e.slots>0||e.reload<5))||(d0<50&&!(p.buffs&&p.buffs.shield>n)))
th.push({x:e.x,y:e.y,vx:Math.cos(e.a)*ev/40,vy:Math.sin(e.a)*ev/40,rr:42});
}
for(i=0;i<rocks.length;i++){var r0=rocks[i];
var dr=Math.hypot(r0.x-p.x,r0.y-p.y);
if(dr<r0.r+130)th.push({x:r0.x,y:r0.y,vx:r0.vx/40,vy:r0.vy/40,rr:r0.r+26});
}
function sim(turn,brake){
var x=p.x,y=p.y,a=p.a,om=p.omega,mn=200;
var v=spd*(brake?0.68:1);
for(var i2=1;i2<=14;i2++){
var w=om+CL(CL(turn,-1,1)*5.2-om,-1.8,1.8);
a+=w/40;om=w;
var o3=!!z.closed||x<z.left||x>z.right||y<z.top||y>z.bottom;
var vv=v*(o3?0.5:1)/40;
x=CL(x+Math.cos(a)*vv,24,1176);y=CL(y+Math.sin(a)*vv,24,736);
var w2=z.closed?0:Math.min(x-z.left,z.right-x,y-z.top,z.bottom-y)-24;
if(w2<mn)mn=w2;
for(var j=0;j<th.length;j++){var t2=th[j];
var dd=Math.hypot(t2.x+t2.vx*i2-x,t2.y+t2.vy*i2-y)-t2.rr;
if(dd<mn)mn=dd;
if(mn<-40)return mn;}
}
return mn;
}
var base=sim(0,false),bt=0,bb=false,best=base;
if(base<65){
var cands=[[-1,false],[1,false],[-1,true],[1,true],[-0.6,false],[0.6,false],[0,true]];
for(i=0;i<cands.length;i++){var c=cands[i];
var sc=sim(c[0],c[1])-(c[0]!==0?4:0)-(c[1]?3:0);
if(sc>best+0.5){best=sc;bt=c[0];bb=c[1];}}
}
var dodge=best<55;
var turn=dodge?bt:0,brake=dodge?bb:false,fire=false,use=false;
var task=dodge?"闪避":"追击";
if(q){
var evx2=Math.cos(q.a)*((q.buffs&&q.buffs.boost>n)?168:112)/40;
var evy2=Math.sin(q.a)*((q.buffs&&q.buffs.boost>n)?168:112)/40;
var tt=qd/420,ax=q.x,ay=q.y;
for(i=0;i<3;i++){ax=q.x+evx2*tt*40;ay=q.y+evy2*tt*40;tt=Math.hypot(ax-p.x,ay-p.y)/420;}
var aim=Math.atan2(ay-p.y,ax-p.x);
if(!dodge)turn=CL(W(aim-p.a)*3-p.omega*0.25,-1,1);
var w4=p.omega+CL(CL(turn,-1,1)*5.2-p.omega,-1.8,1.8);
var a1=p.a+w4/40,err=Math.abs(W(aim-a1));
var mx=p.x+Math.cos(a1)*23,my=p.y+Math.sin(a1)*23;
var Lx=ax-mx,Ly=ay-my,L2=Lx*Lx+Ly*Ly+1e-9;
var blocked=false;
for(i=0;i<rocks.length;i++){var rr=rocks[i];
var u=((rr.x-mx)*Lx+(rr.y-my)*Ly)/L2;
if(u>0.02&&u<0.98){var px2=mx+Lx*u,py2=my+Ly*u;
if(Math.hypot(rr.x-px2,rr.y-py2)<rr.r+8){blocked=true;break;}}
}
var ammo=p.fireWait<=1&&(p.slots>0||p.reload===1);
if(ammo&&!blocked&&!dodge){
if(err<0.10&&qd<520)fire=true;
if(err<0.16&&qd<220)fire=true;
}
if(p.item&&n-p.pickedAt>=20&&p.recallAt===0){
var it=p.item;
if(it==="shield"&&(best<35||out))use=true;
else if(it==="laser"&&err<0.06&&qd<800&&!blocked&&!dodge)use=true;
else if(it==="spread"&&err<0.12&&qd<260&&!blocked&&!dodge)use=true;
else if(it==="boost"&&qd>350&&th.length===0&&wall>140)use=true;
else if(it==="rewind"&&p.hp<30&&s.back&&n>=120&&
s.back.x>z.left+80&&s.back.x<z.right-80&&s.back.y>z.top+60&&s.back.y<z.bottom-60)use=true;
}
}
if(!dodge&&th.length===0&&(!q||qd>380)&&wall>110){
var g=null,gd=1e9;
for(i=0;i<drops.length;i++){var dd2=Math.hypot(drops[i].x-p.x,drops[i].y-p.y);
if(dd2<gd){gd=dd2;g=drops[i];}}
if(g&&gd<320){
turn=CL(W(Math.atan2(g.y-p.y,g.x-p.x)-p.a)*2.2-p.omega*0.25,-1,1);task="抢补给";
}else if(q&&qd>450){turn=CL(W(toC-p.a)*1.5-p.omega*0.2,-1,1);task="拉开";}
if((task==="抢补给"||task==="拉开")&&q&&p.fireWait<=1&&(p.slots>0||p.reload===1)){
for(i=0;i<rocks.length;i++){var r3=rocks[i];
if(r3.big||r3.hp===null)continue;
if(Math.hypot(r3.x-p.x,r3.y-p.y)<260&&Math.abs(W(Math.atan2(r3.y-p.y,r3.x-p.x)-p.a))<0.12){fire=true;if(task==="拉开")task="碎石";}}
}
}
if(!q&&th.length===0){turn=CL(W(toC-p.a)*1.2-p.omega*0.2,-1,1);task="巡航";}
if(!isFinite(turn))turn=0;
return{turn:CL(turn,-1,1),brake:!!brake,fire:!!fire,use:!!use,task:task};
}
