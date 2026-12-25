function decide(s) {
  const n = s.t + 1, me = s.me, enemies = s.enemies, balls = s.balls, rocks = s.rocks, drops = s.drops;
  const clamp = (v, l, h) => Math.max(l, Math.min(h, v));
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const TURN_RATE = 5.2, MAX_CHANGE = 1.8;
  const zone = s.zone;

  function isInZone(x, y) {
    return !zone.closed && x >= zone.left && x <= zone.right && y >= zone.top && y <= zone.bottom;
  }
  function zoneDistance(x, y) {
    if (isInZone(x, y)) return 0;
    if (zone.closed) return 800;
    let dx = 0, dy = 0;
    if (x < zone.left) dx = zone.left - x;
    else if (x > zone.right) dx = x - zone.right;
    if (y < zone.top) dy = zone.top - y;
    else if (y > zone.bottom) dy = y - zone.bottom;
    return Math.hypot(dx, dy);
  }
  function predictMe(action, steps) {
    let w = me.omega + clamp(clamp(action.turn, -1, 1) * TURN_RATE - me.omega, -MAX_CHANGE, MAX_CHANGE);
    let a = wrap(me.a + w / 40);
    let boosted = false;
    if (action.use && me.item === "boost" && n - me.pickedAt >= 20) boosted = true;
    else if (me.buffs && me.buffs.boost > n) boosted = true;
    const outNow = !isInZone(me.x, me.y);
    const v = (boosted ? 168 : 112) * (action.brake ? 0.68 : 1) * (outNow ? 0.5 : 1);
    let x = me.x, y = me.y;
    for (let i = 0; i < steps; i++) {
      x += (Math.cos(a) * v + me.kickX) / 40;
      y += (Math.sin(a) * v + me.kickY) / 40;
      a = wrap(a + w / 40);
    }
    x = clamp(x, 24, 1176); y = clamp(y, 24, 736);
    for (const r of rocks) {
      if (!r || typeof r.x !== 'number') continue;
      const d = Math.hypot(x - r.x, y - r.y);
      if (d < r.r + 24) {
        if (d < 1e-6) { x += r.r + 24; }
        else { const f = (r.r + 24) / d; x = r.x + (x - r.x) * f; y = r.y + (y - r.y) * f; }
      }
    }
    return { x, y, a, w };
  }
  function predictEnemy(p, steps) {
    if (!p) return { x: 0, y: 0, a: 0 };
    let w = p.omega + clamp(clamp(0, -1, 1) * TURN_RATE - p.omega, -MAX_CHANGE, MAX_CHANGE);
    let a = wrap(p.a + w / 40);
    const boosted = (p.buffs && p.buffs.boost > n);
    const v = (boosted ? 168 : 112);
    let x = p.x, y = p.y;
    for (let i = 0; i < steps; i++) {
      x += (Math.cos(a) * v + p.kickX) / 40;
      y += (Math.sin(a) * v + p.kickY) / 40;
      a = wrap(a + w / 40);
    }
    return { x, y, a };
  }
  function threatOfBall(b, px, py, pvx, pvy, steps) {
    let bx = b.x, by = b.y, bvx = b.vx, bvy = b.vy, minD = 1e9;
    for (let i = 0; i < steps; i++) {
      const rx = bx - px, ry = by - py, rvx = bvx - pvx, rvy = bvy - pvy;
      const vdot = rvx * rvx + rvy * rvy;
      let t = 0;
      if (vdot > 1e-6) t = clamp(-(rx * rvx + ry * rvy) / vdot, 0, steps / 40);
      const d = Math.hypot(rx + rvx * t, ry + rvy * t);
      if (d < minD) minD = d;
      bx += bvx / 40; by += bvy / 40;
    }
    return minD;
  }
  function minBallDist(x, y, steps) {
    let min = 1e9;
    for (const b of balls) {
      if (!b || b.owner === me.id) continue;
      const d = threatOfBall(b, x, y, 0, 0, steps);
      if (d < min) min = d;
    }
    return min;
  }
  function wouldFireAtMe(e) {
    if (!e) return false;
    const dx = me.x - e.x, dy = me.y - e.y;
    const err = Math.abs(wrap(Math.atan2(dy, dx) - e.a));
    const d = Math.hypot(dx, dy);
    return err < 0.35 && d < 520 && e.fireWait <= 1 && (e.slots > 0 || e.reload === 1);
  }

  let action = { turn: 0, fire: false, brake: false, use: false, task: "巡航" };

  const wallMargin = 55;
  const nearWall = me.x < wallMargin || me.x > 1200 - wallMargin || me.y < wallMargin || me.y > 760 - wallMargin;
  const inZoneNow = isInZone(me.x, me.y);
  if (nearWall) {
    const cx = (zone.left + zone.right) / 2, cy = (zone.top + zone.bottom) / 2;
    const errWall = wrap(Math.atan2(cy - me.y, cx - me.x) - me.a);
    if (Math.abs(errWall) > 0.25) {
      action.turn = clamp(errWall * 2.2, -1, 1);
      action.brake = false;
      action.fire = false;
      action.use = false;
      action.task = "避障";
      return action;
    }
    if (!inZoneNow) {
      action.turn = clamp(errWall * 1.5, -1, 1);
      action.brake = false;
      action.fire = false;
      action.task = "巡航";
      return action;
    }
  }

  if (!enemies.length) {
    if (!inZoneNow) {
      const cx = (zone.left + zone.right) / 2, cy = (zone.top + zone.bottom) / 2;
      const err = wrap(Math.atan2(cy - me.y, cx - me.x) - me.a);
      action.turn = clamp(err * 1.5, -1, 1);
      action.task = "巡航";
    }
    return action;
  }

  let closestE = null, cd = 1e9;
  for (const e of enemies) {
    if (!e) continue;
    const d = dist(me, e);
    if (d < cd) { cd = d; closestE = e; }
  }
  if (!closestE) return action;
  const aimEnemy = closestE;
  const dxE = aimEnemy.x - me.x, dyE = aimEnemy.y - me.y;
  const errAim = wrap(Math.atan2(dyE, dxE) - me.a);
  const distE = cd;

  let threatLevel = 0;
  for (const b of balls) {
    if (!b || b.owner === me.id) continue;
    const rx = b.x - me.x, ry = b.y - me.y;
    const vdot = b.vx * b.vx + b.vy * b.vy;
    let t = 0;
    if (vdot > 1e-6) t = clamp(-(rx * b.vx + ry * b.vy) / vdot, 0, 0.7);
    const d = Math.hypot(rx + b.vx * t, ry + b.vy * t);
    if (d < 42) threatLevel += 4;
    else if (d < 85) threatLevel += 2;
    else if (d < 130) threatLevel += 0.8;
  }
  const enemyFiring = wouldFireAtMe(aimEnemy);

  const candidates = [
    { turn: -1, brake: false }, { turn: -0.6, brake: false }, { turn: -0.3, brake: false },
    { turn: 0, brake: false }, { turn: 0.3, brake: false }, { turn: 0.6, brake: false }, { turn: 1, brake: false },
    { turn: -0.6, brake: true }, { turn: 0, brake: true }, { turn: 0.6, brake: true },
    { turn: -0.3, brake: true }, { turn: 0.3, brake: true }
  ];
  let bestScore = -1e9, bestCand = { turn: 0, brake: false };
  for (const c of candidates) {
    const pred = predictMe(c, 18);
    let dE = 1e9;
    for (const e of enemies) {
      if (!e) continue;
      const ep = predictEnemy(e, 18);
      const d = Math.hypot(pred.x - ep.x, pred.y - ep.y);
      if (d < dE) dE = d;
    }
    const ballD = minBallDist(pred.x, pred.y, 18);
    const zoneD = zoneDistance(pred.x, pred.y);
    let score = dE * 1.8 + ballD * 0.7 - zoneD * 2.5;
    if (c.brake) score += 4;
    if (c.turn !== 0) score += Math.abs(c.turn) * 0.3;
    if (score > bestScore) { bestScore = score; bestCand = c; }
  }
  action.turn = bestCand.turn;
  action.brake = bestCand.brake;

  const canFire = me.fireWait <= 1 && (me.slots > 0 || me.reload === 1);
  if (threatLevel > 2.0 || enemyFiring || distE < 150) {
    action.fire = false;
    action.task = "闪避";
    if (enemyFiring && Math.abs(errAim) < 0.45) action.brake = true;
    if (distE < 120 && threatLevel > 1.5) action.brake = true;
  } else {
    if (canFire && Math.abs(errAim) < 0.18 && distE < 580) {
      action.fire = true;
      action.task = "追击";
    } else if (canFire && Math.abs(errAim) < 0.08 && distE < 680) {
      action.fire = true;
      action.task = "追击";
    } else {
      action.task = "追击";
    }
  }

  const useItem = me.item;
  if (useItem) {
    const usable = n - me.pickedAt >= 20;
    if (usable) {
      if (useItem === "shield" && (threatLevel > 2.5 || distE < 150)) {
        action.use = true;
      } else if (useItem === "boost" && (distE > 280 && threatLevel < 1.5)) {
        action.use = true;
      } else if (useItem === "rewind" && n >= 120 && threatLevel > 2.8) {
        action.use = true;
        action.task = "闪避";
      } else if (useItem === "laser" && Math.abs(errAim) < 0.22 && distE < 620) {
        action.use = true;
        action.fire = false;
      } else if (useItem === "spread" && Math.abs(errAim) < 0.28 && distE < 480) {
        action.use = true;
        action.fire = false;
      }
    }
  }

  if (action.fire && canFire && Math.abs(errAim) > 0.25) action.fire = false;

  let minRockDist = 1e9, nearRock = null;
  for (const r of rocks) {
    if (!r) continue;
    const d = dist(me, r) - r.r;
    if (d < minRockDist) { minRockDist = d; nearRock = r; }
  }
  if (minRockDist < 40 && !action.use && threatLevel < 1.5) {
    action.brake = true;
    action.task = "避障";
    if (nearRock) {
      const escape = wrap(Math.atan2(me.y - nearRock.y, me.x - nearRock.x) - me.a);
      action.turn = clamp(escape * 1.2, -1, 1);
    }
  }

  if (!inZoneNow) {
    const cx = (zone.left + zone.right) / 2, cy = (zone.top + zone.bottom) / 2;
    const errIn = wrap(Math.atan2(cy - me.y, cx - me.x) - me.a);
    action.turn = clamp(errIn * 1.8, -1, 1);
    action.brake = false;
    action.fire = false;
    action.task = "巡航";
    if (zoneDistance(me.x, me.y) > 140 && me.item === "boost" && n - me.pickedAt >= 40) {
      action.use = true;
    }
  }

  let targetDrop = null, dropD = 1e9;
  for (const d of drops) {
    if (!d) continue;
    const dd = dist(me, d);
    if (dd < dropD) { dropD = dd; targetDrop = d; }
  }
  if (targetDrop && dropD < 220 && threatLevel < 2 && distE > 180 && inZoneNow) {
    const dropErr = wrap(Math.atan2(targetDrop.y - me.y, targetDrop.x - me.x) - me.a);
    action.turn = clamp(dropErr * 1.4, -1, 1);
    action.brake = false;
    action.fire = false;
    action.task = "抢补给";
  }

  if (threatLevel < 1 && distE > 260 && !nearWall && inZoneNow && me.slots > 0) {
    if (nearRock && minRockDist < 90) {
      const rockErr = wrap(Math.atan2(nearRock.y - me.y, nearRock.x - me.x) - me.a);
      action.turn = clamp(rockErr * 1.1, -1, 1);
      action.brake = false;
      action.task = "绕飞";
    }
  }

  if (action.turn === undefined || isNaN(action.turn)) action.turn = 0;
  if (action.fire !== true && action.fire !== false) action.fire = false;
  if (action.brake !== true && action.brake !== false) action.brake = false;
  if (action.use !== true && action.use !== false) action.use = false;
  return action;
}
