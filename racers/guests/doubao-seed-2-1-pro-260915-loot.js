function decide(s){
  const n=s.t+1,p=s.me,ES=s.enemies||[],RS=s.rocks||[],BS=s.balls||[],DS=s.drops||[];
  const TAU=Math.PI*2,clamp=(v,l,h)=>v<l?l:v>h?h:v,nm=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const ang=(x,y)=>Math.atan2(y,x),dst=(a,b,c,d)=>Math.hypot((a==null?x:a)-(c==null?x:c),(b==null?y:b)-(d==null?y:d));
  function mv(o,t,br){
    const w=clamp(p.omega+clamp(clamp(t,-1,1)*5.2-p.omega,-1.8,1.8),-5.2,5.2);
    const a=p.a+w/40,sp=((p.buffs.boost>n)||(p.item==="boost"&&o.use)?168:112)*(br?0.68:1);
    let x=p.x+(Math.cos(a)*sp+p.kickX)/40,y=p.y+(Math.sin(a)*sp+p.kickY)/40;
    x=clamp(x,24,1176);y=clamp(y,24,736);
    for(let k=0;k<RS.length;k++){const r=RS[k],tt=Math.max(0,Math.min(1,t?0.12:0.025));const rx=r.x+r.vx*tt,ry=r.y+r.vy*tt,dx=x-rx,dy=y-ry,d=Math.hypot(dx,dy),need=r.r+24;if(d<need){if(d<0.001){x=rx+need}else{x=rx+dx/d*need;y=ry+dy/d*need}}}
    return{x,y,a,w};
  }
  function steerTo(x,y,br){
    const e=nm(ang(x-p.x,y-p.y)-p.a);
    return clamp(e*2.15-p.omega*.28,-1,1);
  }
  function dangerAt(x,y,a,t){
    let score=0;
    if(x<35||x>1165||y<35||y>725)score+=40;
    for(let i=0;i<RS.length;i++){const r=RS[i],d=Math.hypot(x-r.x-r.vx*t,y-r.y-r.vy*t)-r.r;if(d<34)score+=(34-d)*2.5}
    const vx=Math.cos(a)*((p.buffs.boost>n)?168:112)/40,vy=Math.sin(a)*((p.buffs.boost>n)?168:112)/40;
    for(let i=0;i<ES.length;i++){const q=ES[i],d=Math.hypot(q.x-x,q.y-y);if(d<32)score+=(32-d)*3}
    for(let i=0;i<BS.length;i++){const b=BS[i];if(b.owner===p.id&&b.bounce===0)continue;
      for(let k=1;k<=10;k++){const tt=t+k*.025,bx=b.x+b.vx*tt,by=b.y+b.vy*tt,px=x+vx*k,py=y+vy*k,d=Math.hypot(bx-px,by-py);if(d<25){score+=(25-d)*1.8;break}}
    }
    return score;
  }
  function safeTurn(base,br){
    const cands=[[base,br],[1,br],[-1,br],[0,br],[1,true],[-1,true],[0,true]];
    let bt=0,bb=false,bs=1e9;
    for(let i=0;i<cands.length;i++){const z=mv(cands[i][0],0,cands[i][1]);let sc=dangerAt(z.x,z.y,z.a,.12)+Math.abs(cands[i][0]-base)*.25+(cands[i][1]?0.7:0);if(sc<bs){bs=sc;bt=cands[i][0];bb=cands[i][1]}}
    return{turn:clamp(bt,-1,1),brake:!!bb,risk:bs};
  }
  function ballThreat(){
    for(let i=0;i<BS.length;i++){const b=BS[i];if(b.owner===p.id&&b.bounce===0)continue;const rx=b.x-p.x,ry=b.y-p.y;
      let ux=b.vx-p.kickX,uy=b.vy-p.kickY,t=clamp(-(rx*ux+ry*uy)/(ux*ux+uy*uy+1e-6),0,.5);
      const d=Math.hypot(rx+ux*t,ry+uy*t);if(d<30)return true}
    return false;
  }
  let tx=0,ty=0,task="巡航",mode=0,best=1e18;
  for(let i=0;i<DS.length;i++){const d=DS[i],dd=Math.hypot(d.x-p.x,d.y-p.y);if(dd<best){best=dd;tx=d.x;ty=d.y;mode=1}}
  let rock=null,rb=1e18;
  if(p.slots>0||p.reload<8){
    for(let i=0;i<RS.length;i++){const r=RS[i];if(!r.big&&r.hp>0){const e=Math.abs(nm(ang(r.x-p.x,r.y-p.y)-p.a)),dd=Math.hypot(r.x-p.x,r.y-p.y);let v=dd+e*130;if(r.hp<=1)v-=70;if(v<rb){rb=v;rock=r}}
    }
  }
  let q=null,qd=1e18;
  for(let i=0;i<ES.length;i++){const e=ES[i],d=Math.hypot(e.x-p.x,e.y-p.y);if(d<qd){qd=d;q=e}}
  const dropHot=best<190;
  if(mode===1&&(best<260||!rock||best<rb*.7)){task="抢补给"}
  else if(rock&&(p.item||!q||qd>260||rock.hp===1)){tx=rock.x;ty=rock.y;task="碎石";mode=2;
    const e=Math.abs(nm(ang(rock.x-p.x,rock.y-p.y)-p.a));
    if(Math.hypot(rock.x-p.x,rock.y-p.y)<rock.r+95&&e>.18){const z=mv(steerTo(rock.x,rock.y),0,false);const tangent=nm(ang(rock.x-p.x,rock.y-p.y)+(p.x<rock.x?-1:1)*1.25);tx=p.x+Math.cos(tangent)*120;ty=p.y+Math.sin(tangent)*120}
  }else if(q){
    let evade=false;
    for(let i=0;i<BS.length;i++){const b=BS[i];if(b.owner===p.id&&b.bounce===0)continue;const rx=b.x-p.x,ry=b.y-p.y,ux=b.vx-p.kickX,uy=b.vy-p.kickY,t=clamp(-(rx*ux+ry*uy)/(ux*ux+uy*uy+1e-6),0,.45);if(Math.hypot(rx+ux*t,ry+uy*t)<34)evade=true}
    const aim=nm(ang(q.x-p.x,q.y-p.y)-q.a);
    if(qd<210&&(evade||Math.abs(aim)<.38)){
      const side=nm(ang(p.x-q.x,p.y-q.y)+1.25);
      tx=p.x+Math.cos(side)*130;ty=p.y+Math.sin(side)*130;task="闪避";mode=3;
    }else{
      const lead=Math.max(.12,qd/420),vx=q.kickX+(q.x-(q.px||q.x))*40,vy=q.kickY+(q.y-(q.py||q.y))*40;
      tx=q.x+vx*lead;ty=q.y+vy*lead;task="追击";mode=4;
      if(qd>430){tx=p.x*.75+tx*.25;ty=p.y*.75+ty*.25}
    }
  }else{tx=600;ty=380;task="巡航"}
  let turn=steerTo(tx,ty,task==="闪避");
  let brake=Math.hypot(tx-p.x,ty-p.y)<55||(mode===2&&rock&&Math.hypot(rock.x-p.x,rock.y-p.y)<rock.r+65);
  if(mode!==3&&(dangerAt(p.x,p.y,p.a,.1)>22||ballThreat())){const z=safeTurn(turn,brake);turn=z.turn;brake=z.brake;task=z.risk>20?"避障":task}else{const z=safeTurn(turn,brake);turn=z.turn;brake=z.brake}
  const fut=mv(turn,0,brake),fireReady=p.fireWait<=1&&(p.slots>0||p.reload===1);
  let fire=false,bank=null;
  function aimAngle(tx,ty,lead){
    const m=mv(turn,0,brake),gx=m.x+Math.cos(m.a)*23,gy=m.y+Math.sin(m.a)*23;
    let best=9,ba=0;
    for(let t=.04;t<2.4;t+=.04){const px=tx+lead[0]*t,py=ty+lead[1]*t,e=Math.abs(nm(ang(px-gx,py-gy)-m.a));if(e<best){best=e;ba=t}}
    return{err:best,time:ba};
  }
  if(q&&fireReady){
    const lead=[q.kickX,q.kickY],am=aimAngle(q.x,q.y,lead),shield=q.buffs&&q.buffs.shield>n+5;
    if(am.err<.075&&qd<620&&!shield)fire=true;
    if(!fire&&p.slots>0&&qd<520){
      for(let i=0;i<RS.length;i++){const r=RS[i];const ox=p.x+Math.cos(p.a)*23,oy=p.y+Math.sin(p.a)*23,out=shotReflectionAngle(r,{x:ox,y:oy},p.a);
        if(out!==null&&out!==undefined){const e=Math.abs(nm(ang(q.x-r.x,q.y-r.y)-out));
          if(e<.16&&Math.hypot(r.x-p.x,r.y-p.y)>r.r+45){fire=true;bank={rock:r.id,target:q.id};break}
        }
      }
    }
  }
  if(rock&&fireReady&&mode===2&&!fire){
    const m=mv(turn,0,brake),e=Math.abs(nm(ang(rock.x-m.x,rock.y-m.y)-m.a)),d=Math.hypot(rock.x-m.x,rock.y-m.y);
    if(e<.09&&d<330)fire=true;
  }
  if(p.item==="spread"&&q&&fireReady){
    const e=Math.abs(nm(ang(q.x-p.x,q.y-p.y)-p.a));
    if(e<.22&&qd<360)fire=true;
  }
  let use=false;
  const canUse=p.item&&n-p.pickedAt>=20&&!p.recallAt;
  if(canUse){
    if(p.item==="shield")use=ballThreat()||(q&&qd<95)||p.hp<35;
    else if(p.item==="boost")use=(mode===1&&best<360)||(q&&qd>320&&qd<650)||(mode===2&&rock&&rb>240);
    else if(p.item==="laser"){
      if(q){const e=Math.abs(nm(ang(q.x-p.x,q.y-p.y)-p.a));use=e<.12&&qd<620&&!(q.buffs&&q.buffs.shield>n+2)}
    }else if(p.item==="spread"){use=q&&qd<330&&Math.abs(nm(ang(q.x-p.x,q.y-p.y)-p.a))<.25&&fireReady;}
    else if(p.item==="rewind")use=n>=120&&(p.hp<32||(q&&qd<70&&!ballThreat()));
  }
  const ret={turn:clamp(turn,-1,1),fire:!!fire,brake:!!brake,use:!!use,task:task};
  if(bank&&fire)ret.bank=bank;
  return ret;
}
