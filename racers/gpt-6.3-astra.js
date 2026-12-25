let strike=0,wait=0,lock=-1,orbit=1,last=[],focus,side=1,escape=0,mine=-1,until=0
function decide(s){
let p=s.me,X=p.x,Y=p.y,A=p.a,W=p.omega,n=s.t+1,E=s.enemies,R=s.rocks,I=p.item,S=p.buffs.shield||0,H=S>n,B=p.buffs.boost>n,L=I=="laser",P=I=="spread",M=p.slots||+(p.reload<=1),F=M&&p.fireWait<2,
{cos:c,sin:h,abs:b,min:m,max:g,hypot:d,atan2:a}=Math,u=x=>m(1,g(-1,x)),w=x=>a(h(x),c(x)),D=q=>d(q.x-X,q.y-Y),T=q=>a(q.y-Y,q.x-X),K=q=>b(w(T(q)-A)),z=1e6,G=A,Q,V,task="追击",danger=0
for(let q of E){
let r=D(q),o=last[q.id],f=b(w(T(q)+Math.PI-q.a)),t=g(1,(r-23)/10.5),j=q.a+u(q.omega*t/68)*.97,v=m(4.2,o?d(q.x-o.x,q.y-o.y):2.8),k=L?1:m(t,21),x=q.x-X+c(j)*v*k,y=q.y-Y+h(j)*v*k
if(!L){
k=m(26,g(1,(d(x,y)-25)/10.5))
if(k>10&&b(q.omega)>3.8)v*=m(1,11/k)
x=m(1176,g(24,q.x+c(j)*v*k))-X;y=m(736,g(24,q.y+h(j)*v*k))-Y
}
last[q.id]={x:q.x,y:q.y}
q.f=f;q.r=r;q.v=v;q.t=t;q.j=a(y,x)
let l=r+K(q)*19+q.hp*.55+(q.buffs.shield>n+t?350:0)-(focus==q.id?36:0)-f*25
if(l<z)z=l,Q=q,G=q.j
if(f<.5&&r<170&&(q.slots||q.reload<9||q.item=="spread"))danger++
}
if(!Q)return{turn:0}
focus=Q.id
let zone=s.zone,shrink=zone.closed?0:m(100,g(0,n%1200-1080)*.5)
let left=m(545,zone.left+shrink),top=left*19/30
let edge=(x,y)=>m(x-left,1200-left-x,y-top,760-top-y)
let gap=1e6,threat=1e6,pack=E.length>1
for(let q of E){
q.dx=q.v*c(q.a);q.dy=q.v*h(q.a)
q.hot=q.slots>0||q.reload<16||q.item=="spread"||q.item=="laser"
q.cover=false
for(let o of R){
let x=o.x-X,y=o.y-Y,t=(x*(q.x-X)+y*(q.y-Y))/(q.r||1)
if(t>0&&t<q.r&&x*x+y*y-t*t<o.r*o.r)q.cover=true
}
q.attack=!q.cover&&q.hot&&q.f<1.18||q.buffs.shield>n
if(q.attack)threat=m(threat,q.r)
gap=m(gap,q.r)
}
let ready=n-p.pickedAt>=20,armor=I=="shield"&&ready
let crowd=E.filter(q=>q.r<270&&!q.cover).length
let score=-1e8,prey
for(let q of E){
if(q.cover||q.buffs.shield>n+q.t||q.r>(L?940:430))continue
let facing=q.f,opens=!q.hot||q.fireWait>4||facing>1.35
let value=285-q.r+facing*27-K(q)*39+(opens?79:0)+(q.hp<=16*M?53:0)+(lock==q.id?35:0)
if(value>score)prey=q,score=value
}
if(prey){
let window=prey.f>1.19||!prey.hot||prey.fireWait>4||M==3&&prey.r>230
let duel=!pack&&prey.r<284
let snap=K(prey)<.55&&prey.r<215
if(H||armor||L&&ready||P&&prey.r<139||M&&n>=wait&&(snap||crowd<=1&&(duel||window&&score>34&&threat>170)||prey.r<121&&M>1)){
if(strike<=n||lock!=prey.id){
strike=n+m(39,Math.ceil(K(prey)*8)+13)
wait=strike+(pack?35:10)
lock=prey.id
}
}
}
let target=E.find(q=>q.id==lock)
let attack=target&&strike>n&&(M||P||L||H||armor)&&!target.cover&&!(target.buffs.shield>n+target.t)
if(attack)Q=target,G=Q.j,focus=Q.id
let r=Q.r,run=!H&&!armor&&(gap<73||threat<(pack?273:199)||pack&&gap<208||gap<195&&M==0)
if(run)escape=n+10
let hold=pack&&!armor&&!H&&!L&&gap<420
if(run||!H&&escape>n||hold||edge(X,Y)<35){
let best=-1e9,reach=zone.stage>=5?90:170
for(let i=0;i<20;i++){
let j=i*.314159,k=X+c(j)*reach,l=Y+h(j)*reach,score=-b(w(j-A))*27-b(w(j-side))*17
score-=g(0,64-edge(k,l))*1.8
score-=g(0,90-m(k,l,1200-k,760-l))*.94
for(let q of E){
let distance=d(k-q.x-21*q.dx,l-q.y-21*q.dy)
let ideal=(pack?348:236)+(q.attack?58:0)-(H||armor?196:0)
score-=g(0,ideal-distance)*(q.attack?1.6:.81)
if(q.attack&&q.r<350){
score+=b(h(j-T(q)))*g(0,298-q.r)*1.18
score-=g(0,118-d(X+c(j)*61-q.x,Y+h(j)*61-q.y))
}
}
for(let q of R){
let dx=q.x-X,dy=q.y-Y,t=m(reach,g(0,c(j)*dx+h(j)*dy))
score-=g(0,q.r+34-d(dx-t*c(j),dy-t*h(j)))*1.65
if(D(q)<270&&threat<330){
let ax=Q.x-k,ay=Q.y-l,len=d(ax,ay)||1,dist=((q.x-k)*ax+(q.y-l)*ay)/len
if(dist>0&&dist<len&&b((q.x-k)*ay-(q.y-l)*ax)<(q.r+7)*len)score+=100
}
}
if(!pack&&M&&Q.f>1)score+=c(j-Q.j)*94
if(score>best)best=score,G=j
}
side=G;task="拉开"
}
if((!run||threat>200)&&!H&&(!I||I=="boost"||I=="rewind")&&gap>174){
z=m(gap-38,440)
for(let q of [...s.drops,...R])if(!q.big&&edge(q.x,q.y)>25&&(!q.hp||(M>=q.hp||q.id==mine&&n<until)&&gap>223&&D(q)>q.r+26)){
let l=D(q)+K(q)*26+(q.hp?67:-48)
for(let e of E)if(d(e.x-q.x,e.y-q.y)<172)l+=180
if(l<z)z=l,V=q,G=T(q)+(q.hp>1?.65*q.r/D(q):0),task=q.hp?"碎石":"抢补给"
}}
if(!V&&!run&&(!pack||H||armor||L)&&edge(X,Y)>18&&(!Q.attack||r>248||L||H||armor||M>1&&r<134))G=Q.j,task="追击"
if(!V&&pack&&gap>416&&task=="追击"&&!L&&!armor&&!H){
G=T(Q)+(w(A-T(Q))>0?1:-1)*1.28
if(edge(X+130*c(G),Y+130*h(G))<40)G=T(Q)
task="绕飞"
}
if(attack&&(!V||V.hp&&r<218||L||H||armor)){
G=Q.j;V=null;task="追击"
}
if(V&&V.hp&&V.id!=mine){mine=V.id;until=n+51}
if(!V||!V.hp)mine=-1
if(H&&r<110&&S>n+7)G=T(Q)+w(Q.j-T(Q))*1.5
for(let q of R)if(q!=V&&D(q)<q.r+85&&r>100){
let l=w(G-T(q)),k=Math.asin(m(.99,(q.r+29)/D(q)))
if(b(l)<k)G=T(q)+(l<0?-k:k),task="避障"
}
if(!attack&&!H&&task=="追击"&&r<237&&r>93&&Q.f<.68&&(Q.slots||Q.reload<12)&&(!F||r>145)&&!L){
let j=w(A-T(Q)),k=j<0?-1:1
if(b(j)<.14)k=w(Q.a-T(Q)-Math.PI)>0?1:-1
G=T(Q)+k*1.22;task="绕飞"
}
if(!H&&!armor&&!attack&&threat<193&&gap>56&&task=="拉开"){
let hunter=E.find(q=>q.r==threat)
let k=w(G-T(hunter))<0?-1:1
if(b(w(A-T(hunter)))>2.85)k=orbit
else orbit=k
let j=T(hunter)+k*(1.94+.53*h(n*.15))
if(edge(X+87*c(j),Y+87*h(j))>20&&R.every(q=>d(q.x-X-55*c(j),q.y-Y-55*h(j))>q.r+26))G=j
}
let near=E.filter(q=>q.r<238),rocks=R.filter(q=>D(q)<q.r+120),shots=[],risk=0
for(let q of s.balls){
if(shots.length>=9)break
if(D(q)>302)continue
let x=q.x,y=q.y,v=q.vx/40,j=q.vy/40,o=q.owner!=p.id||q.bounce,l=[],ok=false
for(let i=1;i<=19&&s.t+i<q.end;i++){
x+=v;y+=j
if(x<4||x>1196)v=-v,x=m(1196,g(4,x)),o=true
if(y<4||y>756)j=-j,y=m(756,g(4,y)),o=true
for(let e of rocks){
let f=x-e.x-i*e.vx/40,k=y-e.y-i*e.vy/40,t=f*f+k*k
if(t<(e.r+4)**2&&f*v+k*j<0){
let C=f*v+k*j,J=v*v+j*j||1,Z=m(1,(C+Math.sqrt(C*C+J*((e.r+4)**2-t)))/J)
f-=v*Z;k-=j*Z
C=2*(f*v+k*j)/(f*f+k*k||1)
v-=C*f;j-=C*k;x-=Z*C*f;y-=Z*C*k;o=true;break
}}
if(o&&d(x-X,y-Y)<25+i*4.3)l[i]=[x,y],ok=true
}
if(ok)shots.push(l)
}
let best=1e9,turn=0,brake=false,e=w(G-A),aim=u((e-W*.019)*7.6)
let horizon=shots.length?19:near.length?15:9
let emergency=shots.length||gap<95
for(let Z of (emergency?[2,-1,1,0,-.54,.54]:[2,-1,1,0]))for(let l of [false,true]){
let f=Z==2?aim:Z,x=X,y=Y,j=A,t=W,v=(B?4.2:2.8)*(l?.68:1),cost=(l?.25:0)+(Z==2?0:.17),U=0,C=0,J=0,pen=[],lost=0
for(let i=1;i<=horizon;i++){
t+=1.8*u(((Z==2&&i>1?u((w(G-j)-t*.019)*7.6):f)*5.2-t)/1.8)
j+=t/40
let speed=zone.closed||x<zone.left||x>zone.right||y<zone.top||y>zone.bottom?v*.5:v
x=m(1176,g(24,x+speed*c(j)));y=m(736,g(24,y+speed*h(j)))
for(let q of rocks){
let k=x-q.x-q.vx*i/40,o=y-q.y-q.vy*i/40,rr=q.r+24
if(k*k+o*o<rr*rr){
let scale=rr/(d(k,o)||1)-1
x+=k*scale;y+=o*scale
}
}
if(S>s.t+i)continue
for(let q of near){
let dx=x-q.x-i*q.dx,dy=y-q.y-i*q.dy,k=dx*dx+dy*dy
if(k<55*55)C=g(C,(g(0,42-Math.sqrt(k))*2+(k<625?450:0))/(1+i*.1))
if(q.attack&&q.f<.69&&q.fireWait<i&&b(i-q.r/10.5+2)<2){
let line=b((x-q.x)*h(q.a)-(y-q.y)*c(q.a))
J=g(J,g(0,29-line)*.122)
}
}
for(let b=0;b<shots.length;b++){
let q=shots[b][i]
if(!q)continue
let dx=q[0]-x,dy=q[1]-y,k=dx*dx+dy*dy
if(k<1156){
let dist=Math.sqrt(k)
pen[b]=g(pen[b]||0,((dist<21?68:0)+g(0,24-dist)*1.8+(34-dist)*.18)/(1+i*.055))
}
}
}
for(let q of pen)if(q)U+=q
let progress=(x-X)*c(G)+(y-Y)*h(G)
if(attack){
let align=b(w(A+(W+1.8*u((5.2*f-W)/1.8))/40-Q.j))
cost+=m(1,align)*2.35
if(F&&align*r<13)cost-=1.55
if(!H&&l&&r<192)cost-=.47
}
cost+=C+U+J+b(w(G-j))*.78-progress*.032
cost+=g(0,24-edge(x,y))*.036+g(0,55-m(x,y,1200-x,760-y))*.03
if(cost<best)best=cost,turn=f,brake=l,risk=g(U,C)
}
let j=A+(W+1.8*u((5.2*turn-W)/1.8))/40,fire=false,use=I=="boost"||I=="shield"&&(risk>5||gap<66||threat<115||r<100&&K(Q)<.6)||I=="rewind"&&(run||risk>6)&&s.back&&E.every(q=>d(q.x-s.back.x,q.y-s.back.y)>140)
for(let q of E){
if(q.buffs.shield>n+q.t)continue
let k=b(w(j-q.j))*q.r
if(k<(q.r<92?19:q.r<165?16:14)&&q.r<(L?1100:M==1?231:M==2?313:445)&&R.every(o=>D(o)>q.r||b(w(T(o)-j))>1.1||b(h(T(o)-j))*D(o)>o.r+4)){
fire=true
if(L&&!(q.buffs.shield>n)||P&&q.r<98)use=true
}}
if(P&&r<85&&b(w(j-Q.j))<.29&&!(Q.buffs.shield>n+Q.t)&&R.every(o=>D(o)>r||K(o)>1.4))use=true
if(V&&V.hp&&(V.hp==1||b(h(j-T(V)))*D(V)>V.r*.39)&&b(w(j-T(V)))<1&&b(h(j-T(V)))*D(V)<V.r+2)fire=true
if(!H&&(X<55&&c(j)<-.55||X>1145&&c(j)>.55||Y<55&&h(j)<-.55||Y>705&&h(j)>.55)&&r>58)fire=false
let bank=null
if(!fire&&F&&M>=2&&r<390){
let x=X+c(j)*25,y=Y+h(j)*25,o,t=500
for(let q of R){
let l=(q.x-x)*c(j)+(q.y-y)*h(j),k=(q.x-x)*h(j)-(q.y-y)*c(j)
if(l>0&&b(k)<q.r+4){
l-=Math.sqrt((q.r+4)**2-k*k)
if(l<t)t=l,o=q
}}
if(o&&t>0){
let k=shotReflectionAngle(o,{x,y},j)
if(k!==null){
x+=c(j)*t;y+=h(j)*t
for(let q of E){
let l=q.x-x,f=q.y-y,v=m(18,(t+d(l,f))/10.5)
l+=c(q.a)*q.v*v;f+=h(q.a)*q.v*v
if(l*c(k)+f*h(k)>0&&b(l*h(k)-f*c(k))<15&&d(l,f)+t<390&&!(q.buffs.shield>n+v)){
fire=true;bank={rock:o.id,target:q.id};task="反弹";break
}}
}}
}
return{turn,brake,bank,fire:!!(fire&&F),use:!!(use&&!H),task:risk>1?"闪避":task}
}
