let last=[],focus,side=1,escape=0,mine=-1,until=0
function decide(s){
let p=s.me,X=p.x,Y=p.y,A=p.a,W=p.omega,n=s.t+1,E=s.enemies,R=s.rocks,I=p.item,S=p.buffs.shield||0,H=S>n,B=p.buffs.boost>n,L=I=="laser",P=I=="spread",M=p.slots||+(p.reload<=1),F=M&&p.fireWait<2,
{cos:c,sin:h,abs:b,min:m,max:g,hypot:d,atan2:a}=Math,u=x=>m(1,g(-1,x)),w=x=>a(h(x),c(x)),D=q=>d(q.x-X,q.y-Y),T=q=>a(q.y-Y,q.x-X),K=q=>b(w(T(q)-A)),z=1e6,G=A,Q,V,task="追击",danger=0
for(let q of E){
let r=D(q),o=last[q.id],f=b(w(T(q)+Math.PI-q.a)),t=g(1,(r-23)/10.5),j=q.a+u(q.omega*t/95)*.65,v=m(4.2,o?d(q.x-o.x,q.y-o.y):2.8),k=L?1:m(t,21),x=q.x-X+c(j)*v*k,y=q.y-Y+h(j)*v*k
if(!L){
k=m(26,g(1,(d(x,y)-25)/10.5))
x=m(1176,g(24,q.x+c(j)*v*k))-X;y=m(736,g(24,q.y+h(j)*v*k))-Y
}
last[q.id]={x:q.x,y:q.y}
q.f=f;q.r=r;q.v=v;q.t=t;q.j=a(y,x)
let l=r+K(q)*35+q.hp*.55+(q.buffs.shield>n+t?350:0)-(focus==q.id?60:0)-f*25
if(l<z)z=l,Q=q,G=q.j
if(f<.5&&r<170&&(q.slots||q.reload<9||q.item=="spread"))danger++
}
if(!Q)return{turn:0}
focus=Q.id
let r=Q.r,run=!H&&n<2650&&(r<68||r<190&&!L&&!P&&(!M&&p.reload>10||danger&&Q.f<.45&&r>110)||E.length>2&&r<260&&M<2&&n<1800)
if(!H&&n<2580&&r<78&&!P&&!L)escape=n+19
if(run||escape>n&&!H){
let x=0,y=0
for(let q of E){let t=1/(q.r*q.r+1);x+=(X-q.x)*t;y+=(Y-q.y)*t}
G=a(y,x);task="拉开"
let best=-1e9
for(let i=-4;i<=4;i++){
let j=G+i*.39,k=m(1176,g(24,X+c(j)*152)),l=m(736,g(24,Y+h(j)*152)),score=d(k-X,l-Y)*.65-b(w(j-A))*25-b(i)*11
for(let q of E)score-=g(0,245-d(k-q.x,l-q.y))
score+=m(k-24,l-24,1176-k,736-l,76)*.65
if(score>best)best=score,side=j
}
G=side
}else if(!H&&(!I||I=="boost"||I=="rewind")&&r>150){
z=m(r-30,410)
for(let q of [...s.drops,...R])if(!q.big&&(!q.hp||(M>=q.hp||q.id==mine&&n<until)&&r>218&&D(q)>q.r+26)){
let l=D(q)+K(q)*35+(q.hp?75:0)
if(l<z)z=l,V=q,G=T(q)+(q.hp>1?.58*q.r/D(q):0),task=q.hp?"碎石":"抢补给"
}}
if(V&&V.hp&&V.id!=mine){mine=V.id;until=n+51}
if(!V||!V.hp)mine=-1
if(H&&r<110&&S>n+7)G=T(Q)+w(Q.j-T(Q))*1.5
for(let q of R)if(q!=V&&D(q)<q.r+85&&r>100){
let l=w(G-T(q)),k=Math.asin(m(.99,(q.r+29)/D(q)))
if(b(l)<k)G=T(q)+(l<0?-k:k),task="避障"
}
if(!H&&task=="追击"&&r<237&&r>93&&Q.f<.68&&(Q.slots||Q.reload<12)&&(!F||r>145)&&!L){
let j=w(A-T(Q)),k=j<0?-1:1
if(b(j)<.14)k=w(Q.a-T(Q)-Math.PI)>0?1:-1
G=T(Q)+k*1.22;task="绕飞"
}
let near=E.filter(q=>q.r<132),rocks=R.filter(q=>D(q)<q.r+120),shots=[],risk=0
for(let q of s.balls){
if(shots.length>=9)break
if(D(q)>222)continue
let x=q.x,y=q.y,v=q.vx/40,j=q.vy/40,o=q.owner!=p.id||q.bounce,l=[],ok=false
for(let i=1;i<=15&&s.t+i<q.end;i++){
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
let best=1e9,turn=0,brake=false,e=w(G-A),aim=u((e-W*.022)*7)
for(let Z of [2,-1,1,0])for(let l of [false,true]){
let f=Z==2?aim:Z,x=X,y=Y,j=A,t=W,v=(B?4.2:2.8)*(l?.68:1),cost=(l?.15:0)+(Z==2?0:.12),U=0
for(let i=1;i<=15;i++){
t+=1.8*u(((Z==2&&i>1?u((w(G-j)-t*.022)*7):f)*5.2-t)/1.8)
j+=t/40
x=m(1176,g(24,x+v*c(j)));y=m(736,g(24,y+v*h(j)))
for(let q of rocks){
let k=x-q.x,o=y-q.y,C=d(k,o)||1
if(C<q.r+24)x+=k*((q.r+24)/C-1),y+=o*((q.r+24)/C-1)
}
if(S>s.t+i)continue
for(let q of near){
let k=d(x-q.x-c(q.a)*q.v*i,y-q.y-h(q.a)*q.v*i)
if(q.f<.65&&q.r>55&&(q.slots||q.reload<8)&&q.fireWait<i&&b(i-q.r/10.5+2)<2){
let l=b((x-q.x)*h(q.a)-(y-q.y)*c(q.a))
U=g(U,g(0,25-l)*.09)
}
U=g(U,(g(0,36-k)*3+(k<25?300:0))/(1+i*.12))
}
for(let q of shots)if(q[i]){
let k=d(x-q[i][0],y-q[i][1])
U=g(U,(g(0,26-k)+(k<21?26:0))/(1+i*.09))
}
}
cost+=U+b(w(G-j))*.64-((x-X)*c(G)+(y-Y)*h(G))*.022
if(cost<best)best=cost,turn=f,brake=l,risk=U
}
let j=A+(W+1.8*u((5.2*turn-W)/1.8))/40,fire=false,use=I=="boost"||I=="shield"&&(risk>4||r<57||danger&&r<104)||I=="rewind"&&run&&s.back&&E.every(q=>d(q.x-s.back.x,q.y-s.back.y)>140)
for(let q of E){
if(q.buffs.shield>n+q.t)continue
let k=b(w(j-q.j))*q.r
if(k<(q.r<92?19:q.r<165?15:11)&&q.r<(L?1100:M==1?215:M==2?310:420)&&R.every(o=>D(o)>q.r||b(w(T(o)-j))>1.1||b(h(T(o)-j))*D(o)>o.r+4)){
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