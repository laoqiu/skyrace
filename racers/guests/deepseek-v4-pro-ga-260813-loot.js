function decide(s) {
  const clamp = (v, l, h) => v < l ? l : v > h ? h : v;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const me = s.me, enemies = s.enemies, balls = s.balls, walls = s.walls, drops = s.drops, zone = s.zone;
  const n = s.t + 1;

  const boosted = me.buffs && me.buffs.boost && me.buffs.boost > n;
  const shieldActive = me.buffs && me.buffs.shield && me.buffs.shield > n;
  const fireReady = me.fireWait <= 1 && (me.slots > 0 || me.reload === 1);
  const outOfZone = zone.closed || me.x < zone.left || me.x > zone.right || me.y < zone.top || me.y > zone.bottom;

  function predictMove(turn, useBoost, moveX, moveY) {
    const w = me.omega + clamp(clamp(turn, -1, 1) * 5.2 - me.omega, -1.8, 1.8);
    const a = me.a + w / 40;
    const boost = useBoost || boosted;
    const speed = (boost ? 168 : 112) * (outOfZone ? 0.5 : 1);
    let vx, vy;
    if (moveX !== undefined && moveY !== undefined) {
      const v = speed / Math.max(1, Math.hypot(moveX, moveY));
      const dx = moveX * v - me.vx, dy = moveY * v - me.vy;
      const step = Math.min(1, speed / 10 / Math.hypot(dx, dy));
      vx = me.vx + dx * step;
      vy = me.vy + dy * step;
      const cap = Math.max(1, Math.hypot(vx, vy) / speed);
      vx /= cap;
      vy /= cap;
    } else {
      vx = Math.cos(a) * speed;
      vy = Math.sin(a) * speed;
    }
    const x = me.x + vx / 40, y = me.y + vy / 40;
    return { x, y, a, w, vx, vy };
  }

  let bestTarget = null, bestScore = Infinity;
  for (const e of enemies) {
    const d = dist(me, e);
    const angleTo = Math.abs(wrap(Math.atan2(e.y - me.y, e.x - me.x) - me.a));
    const score = d - Math.abs(angleTo) * 120 - (e.hp < 40 ? 300 : 0);
    if (score < bestScore) {
      bestScore = score;
      bestTarget = e;
    }
  }
  const q = bestTarget || (enemies.length ? enemies[0] : null);

  let desiredX = 0, desiredY = 0;
  let task = "巡航";
  let use = false;

  // 道具目标
  const nearestDrop = drops.reduce((a, b) => !a || dist(me, b) < dist(me, a) ? b : a, null);
  const nearDrop = nearestDrop && dist(me, nearestDrop) < 250;
  const haveItem = me.item && me.item !== "";
  const itemUsable = haveItem && (n - me.pickedAt >= 20) && !me.recallAt;

  // 威胁评估
  const threats = [];
  for (const b of balls) {
    if (b.owner === me.id && !b.bounce) continue;
    const dx = b.x - me.x, dy = b.y - me.y;
    const ux = b.vx - me.vx, uy = b.vy - me.vy;
    const rr = dx * dx + dy * dy;
    const uu = ux * ux + uy * uy;
    if (uu < 1e-6) {
      if (rr < 45 * 45) threats.push({ b, t: 0, d: Math.sqrt(rr) });
      continue;
    }
    const t = clamp(-(dx * ux + dy * uy) / uu, 0, 0.7);
    const cx = dx + ux * t, cy = dy + uy * t;
    const d = Math.hypot(cx, cy);
    if (d < 38) threats.push({ b, t, d });
  }
  threats.sort((x, y) => x.t - y.t);
  const dangerBall = threats[0];

  // 主动使用道具
  if (itemUsable) {
    if (me.item === "shield" && q && dist(me, q) < 100 && !shieldActive) {
      use = true;
    } else if (me.item === "boost" && q && dist(me, q) > 260 && !boosted) {
      use = true;
    } else if (me.item === "laser" && q && dist(me, q) < 340) {
      use = true;
    } else if (me.item === "rewind" && me.hp < 45) {
      use = true;
    }
  }

  // 移动决策
  if (outOfZone || (zone.moving && zone.nextAt && zone.nextAt - n < 180)) {
    const cx = (zone.left + zone.right) / 2, cy = (zone.top + zone.bottom) / 2;
    desiredX = cx - me.x;
    desiredY = cy - me.y;
    task = "绕飞";
  } else if (dangerBall) {
    const b = dangerBall.b;
    const rx = me.x - b.x, ry = me.y - b.y;
    const rl = Math.max(1, Math.hypot(rx, ry));
    let ex = rx / rl, ey = ry / rl;
    const perpX = -b.vy, perpY = b.vx;
    const pl = Math.max(1, Math.hypot(perpX, perpY));
    ex = (ex + perpX / pl) / 2;
    ey = (ey + perpY / pl) / 2;
    desiredX = ex;
    desiredY = ey;
    task = "闪避";
  } else if (q) {
    const d = dist(me, q);
    if (q.hp < 40 && me.hp > 45 && d > 90 && !nearDrop) {
      desiredX = q.x - me.x;
      desiredY = q.y - me.y;
      task = "追击";
    } else if (nearDrop && d > 180) {
      desiredX = nearestDrop.x - me.x;
      desiredY = nearestDrop.y - me.y;
      task = "抢补给";
    } else if (d < 160) {
      desiredX = -(q.x - me.x);
      desiredY = -(q.y - me.y);
      task = "拉开";
    } else {
      desiredX = q.x - me.x;
      desiredY = q.y - me.y;
      task = "追击";
    }
  } else if (nearDrop) {
    desiredX = nearestDrop.x - me.x;
    desiredY = nearestDrop.y - me.y;
    task = "抢补给";
  }

  // 避障
  const wallAvoid = [];
  for (const w of walls) {
    const cx = clamp(me.x, w.x - 24, w.x + w.width + 24);
    const cy = clamp(me.y, w.y - 24, w.y + w.height + 24);
    const d = Math.hypot(me.x - cx, me.y - cy);
    if (d < 65) wallAvoid.push({ d, w, cx, cy });
  }
  if (wallAvoid.length) {
    wallAvoid.sort((a, b) => a.d - b.d);
    const wa = wallAvoid[0];
    const rx = me.x - wa.cx, ry = me.y - wa.cy;
    const rl = Math.max(1, Math.hypot(rx, ry));
    desiredX += rx / rl * 0.9;
    desiredY += ry / rl * 0.9;
    if (task !== "闪避" && task !== "绕飞") task = "避障";
  }

  // 边界避让
  const margin = 30;
  if (me.x < margin) desiredX += 1;
  if (me.x > 1200 - margin) desiredX -= 1;
  if (me.y < margin) desiredY += 1;
  if (me.y > 760 - margin) desiredY -= 1;

  const dl = Math.hypot(desiredX, desiredY);
  if (dl > 1) {
    desiredX /= dl;
    desiredY /= dl;
  } else {
    desiredX = 0;
    desiredY = 0;
  }

  const pred = predictMove(0, use && me.item === "boost", desiredX, desiredY);

  let turn = 0;
  let fire = false;

  if (q) {
    const aim = wrap(Math.atan2(q.y - pred.y, q.x - pred.x) - pred.a);
    turn = clamp(aim * 2 - pred.w * 0.12, -1, 1);
    const aimError = Math.abs(aim);
    fire = fireReady && aimError < 0.18 && dist(me, q) > 28;

    if (fire) {
      const bsx = pred.x + Math.cos(pred.a) * 23;
      const bsy = pred.y + Math.sin(pred.a) * 23;
      const btAim = Math.abs(wrap(Math.atan2(q.y - bsy, q.x - bsx) - pred.a));
      if (btAim > 0.35) fire = false;
    }
  }

  // 避免近距用激光
  if (use && me.item === "laser" && q && dist(me, q) < 50) use = false;

  // 收舵
  if (Math.abs(turn) > 0.02 && Math.abs(pred.w) > 3 && !fire) {
    turn *= 0.5;
  }

  return {
    turn,
    fire: !!fire,
    move: { x: desiredX, y: desiredY },
    use,
    task
  };
}
