// Shared by the editor and the referee. Normalize newlines before counting Unicode code points.
const Strategy=(()=>{
 const max=12000;
 const normalize=source=>source.replace(/\r\n?/g,'\n');
 const size=source=>Array.from(normalize(source)).length;
 function chase(s){
  const p=s.me;
  const distance=q=>Math.hypot(q.x-p.x,q.y-p.y);
  const target=s.enemies.sort((a,b)=>distance(a)-distance(b))[0];
  if(!target)return {turn:0,move:{x:0,y:0}};
  // 机头预瞄，推进器独立选择移动方向。
  const d=distance(target), lead=Math.min(.65,d/420);
  const aim=Math.atan2(target.y+target.vy*lead-p.y,target.x+target.vx*lead-p.x);
  const error=Math.atan2(Math.sin(aim-p.a),Math.cos(aim-p.a));
  const z=s.zone;
  const retreat=p.x<z.left+50||p.x>z.right-50||p.y<z.top+50||p.y>z.bottom-50;
  const item=!p.item&&s.drops.find(q=>distance(q)<190);
  const goal=retreat?{x:600,y:380}:item||target;
  let angle=Math.atan2(goal.y-p.y,goal.x-p.x);
  if(!retreat&&!item&&d<175)angle+=Math.PI*.65;
  let task=item?'抢补给':'追击';
  // 预计会受阻时，沿墙移动一小段再重新选路。
  const x=p.x+Math.cos(angle)*40,y=p.y+Math.sin(angle)*40;
  const obstacle=s.walls.find(w=>x>w.x-24&&x<w.x+w.width+24&&y>w.y-24&&y<w.y+w.height+24);
  if(obstacle){
    angle=obstacle.width>obstacle.height?(p.x<obstacle.x+obstacle.width/2?Math.PI:0):
      (p.y<obstacle.y+obstacle.height/2?-Math.PI/2:Math.PI/2);
    task="避障";
  }
  return {
    turn:error*3-p.omega*.12,
    move:{x:Math.cos(angle),y:Math.sin(angle)},
    fire:Math.abs(error)<.13 && !s.walls.some(w=>w.hp===null && shotReflectionAngle(w,p,p.a)!==null &&
        Math.hypot(w.x+w.width/2-p.x,w.y+w.height/2-p.y)<d),
    use:!!p.item && d<230, task
  };
 }
 function orbit(s){
  const p=s.me;
  const distance=q=>Math.hypot(q.x-p.x,q.y-p.y);
  const q=s.enemies.sort((a,b)=>distance(a)-distance(b))[0];
  if (!q) return {turn:0};
  const risk=s.balls.some(b=>(b.owner!==p.id||b.bounce>0)&&distance(b)<85);
  const near=distance(q)<120;
  const angle=Math.atan2(q.y-p.y,q.x-p.x)-p.a;
  const error=Math.atan2(Math.sin(angle),Math.cos(angle));
  return {
    turn:risk ? -1 : (error+(near?1:0))*2.5,
    fire:Math.abs(error)<0.24,
    use:p.item==="shield" ? risk : near,
    task:risk?"闪避":near?"绕飞":"追击"
  };
 }
 function guard(s){
  const p=s.me;
  const norm=a=>Math.atan2(Math.sin(a),Math.cos(a));
  let aim,score=Infinity;
  for (const q of s.enemies) {
    const a=norm(Math.atan2(q.y-p.y,q.x-p.x)-p.a);
    const cost=Math.abs(a)*150+Math.hypot(q.x-p.x,q.y-p.y);
    if(cost<score){aim=a;score=cost}
  }
  if(aim===undefined)return {turn:0};
  const risk=s.balls.some(b=>{
    if(b.owner===p.id&&!b.bounce)return false;
    const dx=p.x-b.x,dy=p.y-b.y;
    const t=(dx*b.vx+dy*b.vy)/(420*420);
    return t>0&&t<0.32&&Math.hypot(dx-b.vx*t,dy-b.vy*t)<34;
  });
  return {turn:risk?1:aim*2,brake:risk,fire:Math.abs(aim)<.16,
    use:p.item==="shield"||p.item==="rewind"?risk:Math.abs(aim)<.18,
    task:risk?"闪避":"追击"};
 }
 function mine(s){
  const p=s.me,dist=q=>Math.hypot(p.x-q.x,p.y-q.y);
  const nearest=list=>list.sort((a,b)=>dist(a)-dist(b))[0];
  const enemy=nearest(s.enemies);
  if (!enemy)return {turn:0};
  const drop=nearest(s.drops);
  const stone=nearest(s.rocks.filter(q=>!q.big));
  let q=enemy,task="追击";
  if(!p.item&&dist(enemy)>170){
    if(drop&&dist(drop)<300){q=drop;task="抢补给"}
    else if(stone&&dist(stone)<260){q=stone;task="碎石"}
  }
  const d=Math.atan2(q.y-p.y,q.x-p.x)-p.a;
  const a=Math.atan2(Math.sin(d),Math.cos(d));
  return {turn:a*3,brake:q===stone,fire:q!==drop&&Math.abs(a)<.21,
    use:!!p.item&&dist(enemy)<220,task};
 }
 function ricochet(s){
  const p=s.me;
  const q=s.enemies.sort((a,b)=>a.hp-b.hp)[0];
  if(!q)return {turn:0};
  const da=Math.atan2(q.y-p.y,q.x-p.x)-p.a;
  const aim=Math.atan2(Math.sin(da),Math.cos(da));
  const m={turn:aim*2.5,fire:Math.abs(aim)<.17,use:!!p.item&&Math.abs(aim)<.1,task:"追击"};
  const origin={x:p.x+26*Math.cos(p.a),y:p.y+26*Math.sin(p.a)};
  for (const r of s.rocks) {
    const angle=shotReflectionAngle(r,origin,p.a);
    if(angle===null)continue;
    const diff=angle-Math.atan2(q.y-r.y,q.x-r.x);
    if(Math.abs(Math.sin(diff))<.23&&Math.cos(diff)>0){
      m.fire=true;m.bank={rock:r.id,target:q.id};m.task="反弹";break;
    }
  }
  return m;
 }
 function rush(s){
  const p=s.me;
  const score=q=>Math.hypot(q.x-p.x,q.y-p.y)+q.hp*3;
  const q=s.enemies.sort((a,b)=>score(a)-score(b))[0];
  if(!q)return {turn:0};
  const d=Math.atan2(q.y-p.y,q.x-p.x)-p.a;
  const err=Math.atan2(Math.sin(d),Math.cos(d));
  return {turn:err*4,fire:Math.abs(err)<.3,
    use:p.item==="boost"||Math.abs(err)<.18,task:"追击"};
 }
 function patrol(s){
  const p=s.me;
  let q=s.enemies[0];
  if(!q)return {turn:0};
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const diff=o=>wrap(Math.atan2(o.y-p.y,o.x-p.x)-p.a);
  const edge=p.x<95||p.x>1105||p.y<95||p.y>665;
  const rock=s.rocks.find(o=>Math.hypot(o.x-p.x,o.y-p.y)<o.r+85&&Math.abs(diff(o))<1);
  const aim=diff(q);
  let turn=aim*2;
  if(edge)turn=diff({x:600,y:380})*3;
  if(rock)turn=diff(rock)>0?-1:1;
  return {turn,brake:edge||!!rock,fire:Math.abs(aim)<.14,
    use:p.item==="shield"?!!rock:Math.abs(aim)<.2,task:edge||rock?"避障":"巡航"};
 }
 const example=f=>f.toString().replace(/^function \w+/,'function plan')+'\n\n'+decide.toString();
 function decide(s){
  const p=s.me, m=plan(s);
  // 对高速交会提前转向。按相对速度估算碰撞时间，近距离时持续向外脱离。
  const speed=q=>q.buffs.boost>s.t+1?168:112;
  const h=p.a+p.omega*.045, vx=Math.cos(h)*speed(p), vy=Math.sin(h)*speed(p);
  let min=Infinity, hazard, collision=false;
  for(const q of [...s.enemies,...s.rocks]){
    const x=q.x-p.x,y=q.y-p.y,d=Math.hypot(x,y);
    const dx=vx-(q.r?q.vx:Math.cos(q.a)*speed(q));
    const dy=vy-(q.r?q.vy:Math.sin(q.a)*speed(q));
    const t=Math.max(0,Math.min(.46,(x*dx+y*dy)/(dx*dx+dy*dy+1)));
    const gap=Math.hypot(x-t*dx,y-t*dy)-(q.r||0);
    if(!q.r && t<=.24 && gap<32)collision=true;
    if(gap>(q.r?34:61)&&d>(q.r?q.r+40:89))continue;
    const score=gap+t*95;
    if(score<min){min=score;hazard=q}
  }
  if(s.t<decide.until && (!hazard||min>64)){
    const back=decide.heading-h;
    m.turn=3*Math.atan2(Math.sin(back),Math.cos(back));
    m.brake=false;m.task="拉开";
  }else if(hazard){
    const a=Math.atan2(hazard.y-p.y,hazard.x-p.x);
    const diff=a-h;
    const side=Math.sin(diff)>.08?-1:1;
    const goal=diff+side*(hazard.r?1.55:1.9);
    m.turn=3*Math.atan2(Math.sin(goal),Math.cos(goal));
    m.brake=Math.cos(diff)>.2;
    if(!hazard.r){
      decide.until=s.t+26;
      decide.heading=a+side*2.55;
    }
    m.task=hazard.r?"避障":"拉开";
    if(p.item==="boost")m.use=false;
  }
  // 近距离交会保留护盾，命中危险或撞机前才开盾，继续转向脱离
  if(p.item==="shield")m.use=collision;
  // 比较当前指令和四种转向，在未来 0.5 秒内选择更安全的航迹
  const threats=s.balls.filter(b=>(b.owner!==p.id||b.bounce)&&Math.hypot(p.x-b.x,p.y-b.y)<305);
  if(threats.length && (min>65||!hazard)){
    function clearance(turn,brake){
      let {x,y,a,omega}=p, gap=45;
      for(let i=1;i<=20;i++){
        omega+=Math.max(-1.8,Math.min(1.8,Math.max(-1,Math.min(1,turn))*5.2-omega));
        a+=omega/40;
        const d=speed(p)*(brake?.68:1)/40;
        x+=d*Math.cos(a);y+=d*Math.sin(a);
        for(const b of threats){
          if(b.end<=s.t+i)continue;
          const r=Math.hypot(x-b.x-b.vx*i/40,y-b.y-b.vy*i/40);
          gap=Math.min(gap,r);
        }
      }
      return gap;
    }
    let best=clearance(m.turn,m.brake);
    if(best<21){
      if(p.item==="shield")m.use=true;
      for(const k of [-1,1]){
        for(const brake of [false,true]){
          const gap=clearance(k,brake);
          if(gap>best+1.5){
            m.turn=k;m.brake=brake;m.task="闪避";best=gap;
          }
        }
      }
    }
  }
  // 持续沿同一陨石绕飞时，先切向外侧离开，再重新追击。
  const rock=s.rocks.find(q=>Math.hypot(q.x-p.x,q.y-p.y)<q.r+78);
  if(rock?.id!==decide.rock){
    decide.rock=rock?.id;
    decide.since=s.t;
  }
  if(rock && s.t-decide.since>=52 && !collision && m.task!=="闪避"){
    const away=Math.atan2(p.y-rock.y,p.x-rock.x)-h;
    m.turn=3*Math.atan2(Math.sin(away),Math.cos(away));
    m.brake=false;
    m.task="拉开";
  }
  // 提前预留刹车转弯半径。沿边飞行时只修正向外的航向，避免频繁掉头。
  const margin=30+speed(p)*.35;
  const nx=p.x<margin?1:p.x>1200-margin?-1:0;
  const ny=p.y<margin?1:p.y>760-margin?-1:0;
  if((nx||ny)&&nx*vx+ny*vy<0 && !collision && m.task!=="闪避"){
    const inward=Math.atan2(ny,nx)-h;
    m.turn=Math.sin(inward)<0?-1:1;
    m.brake=true;
    m.task="避障";
    decide.until=0;
    if(p.item==="boost")m.use=false;
  }
  return m;
 }
 // Bake the original, readable starter into the web build before function names are minified.
 const examples=typeof __SKYRACE_STARTER__!=='undefined' ? [{code:__SKYRACE_STARTER__}] : [
  ['猎隼','预判航向，抢先开火',chase],['流萤','近身绕飞，交错突袭',orbit],
  ['风铃','预警来弹，刹车转向',guard],['拾荒者','击碎陨石，争夺道具',mine],
  ['回声','借石反射，寻找侧击',ricochet],['赤焰','集中火力，追击残血',rush],
  ['海燕','避让陨石，远离边界',patrol]
 ].map(([name,desc,fn])=>({name,desc,code:fn===chase?fn.toString().replace("function chase","function decide"):example(fn)}));
 return {max,normalize,size,examples};
})();
if(typeof module!=='undefined')module.exports=Strategy;
