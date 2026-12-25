var MEM={};
function decide(s){
"use strict";
var clamp=function(v,l,h){return v<l?l:v>h?h:v;};
var na=function(d){return Math.atan2(Math.sin(d),Math.cos(d));};
var n=s.t+1,p=s.me;
if(!p||p.hp<=0)return{turn:0};
var i,q,m;
for(i=0;i<s.planes.length;i++){q=s.planes[i];if(q.hp<=0)continue;
m=MEM[q.id];var vx=0,vy=0;
if(m&&m.t===s.t-1){vx=(q.x-m.x)*40;vy=(q.y-m.y)*40;}
MEM[q.id]={x:q.x,y:q.y,t:s.t,vx:vx,vy:vy};}
function est(o){var v=MEM[o.id];if(v&&Math.abs(v.vx)+Math.abs(v.vy)>2)return v;
var sp=(o.buffs&&o.buffs.boost>n)?168:112;
return{vx:Math.cos(o.a)*sp,vy:Math.sin(o.a)*sp};}
function dst(x,y){return Math.hypot(x-p.x,y-p.y);}
var en=s.enemies.slice().sort(function(A,B){return dst(A.x,A.y)-dst(B.x,B.y);});
var e=en[0],ed=e?dst(e.x,e.y):1e9;
var drops=s.drops.filter(function(d){return d.end>n+30;}).sort(function(A,B){return dst(A.x,A.y)-dst(B.x,B.y);});
var smalls=s.rocks.filter(function(r){return !r.big;}).sort(function(A,B){return dst(A.x,A.y)-dst(B.x,B.y);});
var drop0=drops[0],rock0=smalls[0];
var ammo=p.fireWait<=1&&(p.slots>0||p.reload===1);
var ready=!!p.item&&n-p.pickedAt>=20;
var turn=0,fire=false,use=false,brake=false,task="巡航";
var tx=600,ty=380,rockT=null;
/* ---- target selection (item hunter) ---- */
if(e&&ed<240){tx=e.x;ty=e.y;task="追击";}
else if(!p.item&&drop0){tx=drop0.x;ty=drop0.y;task="抢补给";}
else if(!p.item&&rock0){rockT=rock0;tx=rock0.x;ty=rock0.y;task="碎石";}
else if(drop0&&dst(drop0.x,drop0.y)<260&&p.item!=="shield"&&p.item!=="laser"){tx=drop0.x;ty=drop0.y;task="抢补给";}
else if(e&&ed>520&&rock0&&(p.item==="boost"||p.item==="rewind"||p.item==="spread")){rockT=rock0;tx=rock0.x;ty=rock0.y;task="碎石";}
else if(e){tx=e.x;ty=e.y;task="追击";}
else if(rock0){rockT=rock0;tx=rock0.x;ty=rock0.y;task="碎石";}
else if(drop0){tx=drop0.x;ty=drop0.y;task="抢补给";}
/* ---- threat detection ---- */
var mv=est(p),threat=null,bt=9;
for(i=0;i<s.balls.length;i++){var b=s.balls[i];
var dx=b.x-p.x,dy=b.y-p.y;if(dx*dx+dy*dy>90000)continue;
var ux=b.vx-mv.vx,uy=b.vy-mv.vy,uu=ux*ux+uy*uy;if(uu<1)continue;
var tc=clamp(-(dx*ux+dy*uy)/uu,0,1.1);
var cx=dx+ux*tc,cy=dy+uy*tc,dm=Math.hypot(cx,cy);
if(dm<34&&tc<0.7&&tc<bt){bt=tc;threat={cx:cx,cy:cy,tc:tc};}}
/* enemy aiming head-on early dodge */
var preWarn=false;
if(e&&ed<260){var ea=na(Math.atan2(p.y-e.y,p.x-e.x)-e.a);
if(Math.abs(ea)<0.18&&(e.slots>0||e.reload<=2))preWarn=true;}
/* ---- line of sight ---- */
function blockedBig(ax,ay){var ddx=ax-p.x,ddy=ay-p.y,L=Math.hypot(ddx,ddy);
if(L<1)return false;var ux2=ddx/L,uy2=ddy/L;
for(var j=0;j<s.rocks.length;j++){var r=s.rocks[j];if(!r.big)continue;
var px2=r.x-p.x,py2=r.y-p.y,t2=px2*ux2+py2*uy2;
if(t2<0||t2>L)continue;var off=Math.abs(px2*uy2-py2*ux2);
if(off<r.r+12)return true;}return false;}
/* ---- fire control ---- */
var aimErr=9;
if(rockT){var rd=dst(rockT.x,rock0?rockT.y:rockT.y);
var tt=rd/420,ax=rockT.x+(rockT.vx||0)*tt,ay=rockT.y+(rockT.vy||0)*tt;
aimErr=na(Math.atan2(ay-p.y,ax-p.x)-p.a);
if(ammo&&rd<380&&Math.abs(aimErr)<0.12)fire=true;}
else if(e&&ammo&&ed<620){var ev=est(e),t3=ed/420,ax2=e.x,ay2=e.y;
for(i=0;i<3;i++){ax2=e.x+ev.vx*t3;ay2=e.y+ev.vy*t3;t3=Math.hypot(ax2-p.x,ay2-p.y)/420;}
aimErr=na(Math.atan2(ay2-p.y,ax2-p.x)-p.a);
if(Math.abs(aimErr)<0.1&&!blockedBig(ax2,ay2))fire=true;}
/* ---- item usage ---- */
if(ready&&p.item){
if(p.item==="laser"&&e){var le=na(Math.atan2(e.y-p.y,e.x-p.x)-p.a);
if(Math.abs(le)<0.055&&ed<760&&!blockedBig(e.x,e.y))use=true;}
else if(p.item==="spread"&&e&&ed<330&&Math.abs(aimErr)<0.22)use=true;
else if(p.item==="shield"&&(threat||(e&&ed<130)))use=true;
else if(p.item==="boost"&&dst(tx,ty)>350)use=true;
else if(p.item==="rewind"&&p.hp<40&&s.back&&n>=120)use=true;}
/* ---- steering vector field ---- */
var dvx=tx-p.x,dvy=ty-p.y,dl=Math.hypot(dvx,dvy);
if(dl>1){dvx/=dl;dvy/=dl;}
if(p.x<80)dvx+=1.5;if(p.x>1120)dvx-=1.5;
if(p.y<80)dvy+=1.5;if(p.y>680)dvy-=1.5;
for(i=0;i<s.rocks.length;i++){var rk=s.rocks[i];
var ddx2=p.x-rk.x,ddy2=p.y-rk.y,dd=Math.hypot(ddx2,ddy2)||1;
var lim=rk.r+72;
if(dd<lim){var f=(lim-dd)*4/dd;dvx+=ddx2*f;dvy+=ddy2*f;
if(dd<rk.r+50&&task!=="碎石")task="避障";}}
if(threat||preWarn){
if(threat){dvx=-threat.cx;dvy=-threat.cy;}
else{var side=(na(Math.atan2(e.y-p.y,e.x-p.x)-p.a)>0)?-1:1;
var pa=p.a+side*1.35;dvx=Math.cos(pa);dvy=Math.sin(pa);}
task="闪避";
if(threat&&threat.tc<0.18&&Math.abs(na(Math.atan2(dvy,dvx)-p.a))>1.3)brake=true;
fire=fire&&(!threat||threat.tc>0.3);}
var des=Math.atan2(dvy,dvx);
var err=na(des-p.a);
turn=clamp(err*3-p.omega*0.2,-1,1);
return{turn:turn,fire:fire,brake:brake,use:use,task:task};
}
