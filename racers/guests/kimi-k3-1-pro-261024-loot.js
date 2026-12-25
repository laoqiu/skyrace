function decide(s) {
  'use strict';
  const me=s.me,n=s.t+1;
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const norm=(x,y)=>{const d=Math.hypot(x,y)||1;return{x:x/d,y:y/d};};
  const angle=(x,y)=>Math.atan2(y,x);
  if(!globalThis.__skyMem||globalThis.__skyMem.reset>s.t)globalThis.__skyMem={reset:s.t,last:{},side:1,rewind:null};
  const M=globalThis.__skyMem,mem=M.last;
  const aimAt=(turn,brake)=>{
    const w=me.omega+clamp(clamp(turn,-1,1)*5.2-me.omega,-1.8,1.8);
    const a=me.a+w/40,boost=!!(me.buffs&&me.buffs.boost>n);
    const v=(boost?168:112)*(brake?0.68:1);
    return{x:clamp(me.x+(Math.cos(a)*v+me.kickX)/40,24,1176),y:clamp(me.y+(Math.sin(a)*v+me.kickY)/40,24,736),a:a};
  };
  const turnTo=a=>clamp(wrap(a-me.a)*2.2-me.omega*.16,-1,1);
  const lead=(q,from)=>{
    const old=mem[q.id],dt=old?Math.max(1,s.t-old.t):1;
    let vx=old?(q.x-old.x)*40/dt:Math.cos(q.a)*112,vy=old?(q.y-old.y)*40/dt:Math.sin(q.a)*112;
    vx=clamp(vx,-190,190);vy=clamp(vy,-190,190);
    let t=dist(q,from)/420;
    for(let i=0;i<3;i++)t=Math.hypot(q.x+vx*t-from.x,q.y+vy*t-from.y)/420;
    return{x:q.x+vx*t,y:q.y+vy*t,t:t};
  };
  for(const q of s.enemies)mem[q.id]={x:q.x,y:q.y,t:s.t,a:q.a};
  if(s.t%37===0)M.side=-M.side;
  let target=null,best=1e9;
  for(const q of s.enemies){const d=dist(me,q),score=d+q.hp*1.5-(q.item?35:0);if(score<best){best=score;target=q;}}
  let danger=0,threat=null,td=1e9;
  for(const b of s.balls){
    if(b.owner===me.id&&b.bounce===0)continue;
    const rx=b.x-me.x,ry=b.y-me.y,ux=b.vx-Math.cos(me.a)*112,uy=b.vy-Math.sin(me.a)*112;
    const uu=ux*ux+uy*uy,t=uu?clamp(-(rx*ux+ry*uy)/uu,0,.65):0;
    const dx=rx+ux*t,dy=ry+uy*t,d=Math.hypot(dx,dy),now=Math.hypot(rx,ry);
    if(d<38&&now<230){const score=d+now*.08;if(score<td){td=score;threat=b;}danger=Math.max(danger,(38-d)/38+(.65-t));}
  }
  for(const q of s.enemies){
    const d=dist(me,q),err=Math.abs(wrap(angle(me.x-q.x,me.y-q.y)-q.a));
    if(d<190&&err<.32&&(q.slots>0||q.item==='spread'||q.item==='laser'))danger=Math.max(danger,(190-d)/150+.35);
    if(d<48)danger=3;
  }
  let drop=null,dropScore=1e9;
  for(const d of s.drops){const ds=dist(me,d)+(d.end-n<80?150:0);if(ds<dropScore){dropScore=ds;drop=d;}}
  let rock=null,rockScore=1e9;
  for(const r of s.rocks){
    if(r.big)continue;
    const d=dist(me,r),a=angle(r.x-me.x,r.y-me.y),err=Math.abs(wrap(a-me.a));
    let score=d+err*95+r.hp*18;
    if(drop&&dist(drop,r)<90)score+=100;
    if(target&&dist(target,r)<70)score+=90;
    if(score<rockScore){rockScore=score;rock=r;}
  }
  let itemUse=false;
  const boost=!!(me.buffs&&me.buffs.boost>n);
  if(me.item&&n-me.pickedAt>=20&&!me.recallAt){
    if(me.item==='shield')itemUse=!!(danger>.48||(target&&dist(me,target)<115)||(drop&&dist(me,drop)<70));
    if(me.item==='boost')itemUse=!!(!boost&&(danger>.7||(drop&&dist(me,drop)>150)||(target&&dist(me,target)>260)));
    if(me.item==='spread')itemUse=!!(target&&dist(me,target)<230&&Math.abs(wrap(angle(target.x-me.x,target.y-me.y)-me.a))<.34);
    if(me.item==='laser')itemUse=!!(target&&dist(me,target)<620&&Math.abs(wrap(angle(target.x-me.x,target.y-me.y)-me.a))<.075);
    if(me.item==='rewind'&&n>=120&&s.back&&(me.hp<38||danger>1.15)){
      let safe=true;for(const q of s.enemies)if(Math.hypot(q.x-s.back.x,q.y-s.back.y)<100)safe=false;
      itemUse=safe;M.rewind=itemUse?{x:s.back.x,y:s.back.y}:M.rewind;
    }
  }
  let mode='fight',gx=600,gy=380;
  if(drop&&(!target||dropScore<330||me.item==='')){
    mode='drop';gx=drop.x;gy=drop.y;
  }else if(me.item===''&&rock&&(!target||dist(me,target)>150||rockScore<230)){
    mode='mine';gx=rock.x;gy=rock.y;
  }else if(target){
    gx=target.x;gy=target.y;
    if(me.hp<35&&target.hp>me.hp+20&&dist(me,target)<250){gx=me.x-(target.x-me.x);gy=me.y-(target.y-me.y);mode='run';}
  }else mode='cruise';
  let desired=angle(gx-me.x,gy-me.y);
  if(mode==='fight'&&target){
    const d=dist(me,target);
    if(d<105)desired=angle(me.x-target.x,me.y-target.y)+M.side*.45;
    else if(d<240&&me.hp<target.hp)desired+=M.side*.7;
  }
  let avoidX=0,avoidY=0;
  for(const r of s.rocks){
    const dx=me.x-r.x,dy=me.y-r.y,d=Math.hypot(dx,dy),range=r.r+95;
    if(d<range){const u=norm(dx,dy),f=(range-d)/range*2.8;avoidX+=u.x*f;avoidY+=u.y*f;}
  }
  if(me.x<105)avoidX+=(105-me.x)/55;if(me.x>1095)avoidX-=(me.x-1095)/55;
  if(me.y<105)avoidY+=(105-me.y)/55;if(me.y>655)avoidY-=(me.y-655)/55;
  for(const q of s.enemies){const d=dist(me,q);if(d<70){const u=norm(me.x-q.x,me.y-q.y);avoidX+=u.x*(70-d)/25;avoidY+=u.y*(70-d)/25;}}
  if(threat){
    const bv=angle(threat.vx,threat.vy),side=wrap(angle(me.x-threat.x,me.y-threat.y)-bv)>0?1:-1;
    desired=bv+side*Math.PI/2;
  }else if(Math.hypot(avoidX,avoidY)>.12)desired=angle(Math.cos(desired)+avoidX,Math.sin(desired)+avoidY);
  let turn=turnTo(desired),brake=false;
  if(mode==='mine'&&rock&&dist(me,rock)<rock.r+75)brake=true;
  if(mode==='fight'&&target&&dist(me,target)<95)brake=true;
  if(Math.abs(wrap(desired-me.a))>2.25)brake=true;
  const pred=aimAt(turn,brake),muzzle={x:pred.x+Math.cos(pred.a)*23,y:pred.y+Math.sin(pred.a)*23};
  let fire=false,bank;
  const can=me.fireWait<=1&&(me.slots>0||me.reload===1);
  if(can&&target){
    const leadTarget=lead(target,muzzle),want=angle(leadTarget.x-muzzle.x,leadTarget.y-muzzle.y),err=Math.abs(wrap(want-pred.a));
    let blocked=false;
    for(const r of s.rocks){const d=dist(muzzle,r);if(d<r.r+30&&Math.abs(wrap(angle(r.x-muzzle.x,r.y-muzzle.y)-pred.a))<.18)blocked=true;}
    if(err<.105&&!blocked&&dist(me,target)<650)fire=true;
    if(!fire&&err<.32&&dist(me,target)<150)fire=true;
  }
  if(can&&mode==='mine'&&rock){
    const want=angle(rock.x-muzzle.x,rock.y-muzzle.y),err=Math.abs(wrap(want-pred.a));
    if(err<.09&&dist(me,rock)<520){
      fire=true;
      if(target&&rock.hp>1){
        const out=shotReflectionAngle(rock,muzzle,pred.a);
        if(out!==null&&Math.abs(wrap(angle(target.x-rock.x,target.y-rock.y)-out))<.13)bank={rock:rock.id,target:target.id};
      }
    }
  }
  if(me.item==='laser'&&target){
    const want=angle(target.x-me.x,target.y-me.y);turn=turnTo(want);
    itemUse=n-me.pickedAt>=20&&Math.abs(wrap(want-me.a))<.09;
  }
  if(me.item==='spread'&&target&&dist(me,target)<230)turn=turnTo(angle(target.x-me.x,target.y-me.y));
  if(danger>1.4&&me.item==='shield'&&n-me.pickedAt>=20)itemUse=true;
  const tasks={fight:'追击',drop:'抢补给',mine:'碎石',run:'拉开',cruise:'巡航'};
  let task=tasks[mode];if(threat)task='闪避';else if(Math.hypot(avoidX,avoidY)>.8)task='避障';
  const out={turn:turn,fire:fire,brake:brake,use:itemUse,task:task};
  if(bank&&fire)out.bank=bank;
  return out;
}
