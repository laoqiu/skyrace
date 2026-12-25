function decide(s) {
  const clamp = (v, l, h) => Math.max(l, Math.min(h, v));
  const wrap = (d) => Math.atan2(Math.sin(d), Math.cos(d));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const W = 1200, H = 760, B = 24;

  const me = s.me;
  if (!me || me.hp <= 0) return { turn: 0 };
  const n = s.t + 1;
  const enemies = s.enemies || [];
  const rocks = s.rocks || [];
  const balls = s.balls || [];
  const drops = s.drops || [];
  const meHasShield = me.buffs && me.buffs.shield > n;
  const meHasBoost = me.buffs && me.buffs.boost > n;

  function predictMove(plane, turn, brake, useBoost) {
    const w = plane.omega + clamp(clamp(turn, -1, 1) * 5.2 - plane.omega, -1.8, 1.8);
    const a = plane.a + w / 40;
    const baseSpeed = (useBoost || (plane.buffs && plane.buffs.boost > n)) ? 168 : 112;
    const v = baseSpeed * (brake ? 0.68 : 1);
    return {
      x: plane.x + (Math.cos(a) * v + plane.kickX) / 40,
      y: plane.y + (Math.sin(a) * v + plane.kickY) / 40,
      a, w, v
    };
  }

  function applyBoundsAndRocks(p) {
    p.x = clamp(p.x, 24, W - 24);
    p.y = clamp(p.y, 24, H - 24);
    for (const r of rocks) {
      const dx = p.x - r.x, dy = p.y - r.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const minD = r.r + 24;
      if (d < minD) {
        p.x = r.x + dx / d * minD;
        p.y = r.y + dy / d * minD;
      }
    }
  }

  function simulatePath(plane, turnSeq, brakeSeq, useBoost) {
    const points = [];
    let p = { x: plane.x, y: plane.y, a: plane.a, omega: plane.omega };
    const steps = turnSeq.length;
    for (let i = 0; i < steps; i++) {
      const step = predictMove({ ...p, buffs: useBoost ? { boost: Infinity } : plane.buffs }, turnSeq[i], brakeSeq[i], useBoost);
      p = { x: step.x, y: step.y, a: step.a, omega: step.w };
      applyBoundsAndRocks(p);
      points.push({ x: p.x, y: p.y, a: p.a });
    }
    return points;
  }

  function fireArc(origin, angle, target, weapon) {
    const dx = target.x - origin.x, dy = target.y - origin.y;
    const distToTarget = Math.hypot(dx, dy);
    const dir = Math.atan2(dy, dx);
    const angleDiff = wrap(dir - angle);
    const r = weapon === 'laser' ? 22 : 21;
    const tolerance = Math.atan2(r, distToTarget);
    return Math.abs(angleDiff) < tolerance;
  }

  function shotBlocked(origin, angle, target, weapon) {
    for (const r of rocks) {
      if (shotReflectionAngle(r, origin, angle, weapon) !== null) {
        const refl = shotReflectionAngle(r, origin, angle, weapon);
        const dx = target.x - origin.x, dy = target.y - origin.y;
        const d = Math.hypot(dx, dy);
        const toTarget = Math.atan2(dy, dx);
        const diffToTarget = wrap(toTarget - angle);
        const diffToRefl = wrap(refl - angle);
        if (Math.abs(diffToTarget) < 0.3 || Math.abs(diffToRefl) < 0.3) continue;
        return true;
      }
    }
    return false;
  }

  function findThreats() {
    const threats = [];
    for (const b of balls) {
      if (b.owner === me.id) continue;
      const dx = b.x - me.x, dy = b.y - me.y;
      const vx = b.vx, vy = b.vy;
      const relVx = vx, relVy = vy;
      const d2 = dx * dx + dy * dy;
      const v2 = relVx * relVx + relVy * relVy;
      if (v2 > 1e-6) {
        const t = clamp(-(dx * relVx + dy * relVy) / v2, 0, 0.7);
        const px = dx + relVx * t, py = dy + relVy * t;
        const minDist = Math.hypot(px, py);
        if (minDist < 40) threats.push({ ball: b, dist: minDist, t });
      } else if (d2 < 40 * 40) {
        threats.push({ ball: b, dist: Math.sqrt(d2), t: 0 });
      }
    }
    return threats.sort((a, b) => a.dist - b.dist);
  }

  const threats = findThreats();

  function evaluateAction(turn, brake, steps = 20) {
    const useBoost = me.item === 'boost' && n - me.pickedAt >= 20 && !me.recallAt && n >= 120;
    const points = simulatePath(me, Array(steps).fill(turn), Array(steps).fill(brake), useBoost);
    let minDist = Infinity;
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      for (const b of balls) {
        if (b.owner === me.id) continue;
        const t = i / 40;
        const bx = b.x + b.vx * t, by = b.y + b.vy * t;
        const d = Math.hypot(p.x - bx, p.y - by);
        minDist = Math.min(minDist, d);
      }
      for (const e of enemies) {
        const ex = e.x, ey = e.y;
        const d = Math.hypot(p.x - ex, p.y - ey);
        minDist = Math.min(minDist, d);
      }
    }
    return minDist;
  }

  let bestTurn = 0, bestBrake = false, bestScore = -Infinity;
  const turnOptions = [-1, -0.5, 0, 0.5, 1];
  const brakeOptions = [false, true];
  for (const t of turnOptions) {
    for (const br of brakeOptions) {
      const score = evaluateAction(t, br, 16);
      if (score > bestScore) {
        bestScore = score;
        bestTurn = t;
        bestBrake = br;
      }
    }
  }

  if (threats.length > 0 && threats[0].dist < 30) {
    bestBrake = true;
    bestTurn = clamp(-Math.sign(me.omega) * 1 || 0.5, -1, 1);
  }

  let target = null;
  let minDist = Infinity;
  for (const e of enemies) {
    const d = dist(me, e);
    if (d < minDist) {
      minDist = d;
      target = e;
    }
  }

  let fire = false;
  let bank = null;
  let use = false;
  let task = '巡航';

  if (target) {
    const mePred = predictMove(me, bestTurn, bestBrake, me.item === 'boost' && n - me.pickedAt >= 20 && !me.recallAt && n >= 120);
    const gunOrigin = { x: mePred.x + Math.cos(mePred.a) * 23, y: mePred.y + Math.sin(mePred.a) * 23 };
    const targetSpeed = 112;
    const tGuess = clamp(minDist / 420, 0, 1);
    const aimX = target.x + Math.cos(target.a) * targetSpeed * tGuess;
    const aimY = target.y + Math.sin(target.a) * targetSpeed * tGuess;
    const aimAngle = Math.atan2(aimY - gunOrigin.y, aimX - gunOrigin.x);
    const angleErr = wrap(aimAngle - mePred.a);
    const canFire = me.fireWait <= 1 && (me.slots > 0 || me.reload === 1);
    const inArc = Math.abs(angleErr) < 0.12;
    const tooClose = minDist < 55 && Math.abs(wrap(Math.atan2(target.y - me.y, target.x - me.x) - me.a)) < 0.5;
    const blocked = shotBlocked(gunOrigin, mePred.a, target, 'normal');

    if (canFire && inArc && !blocked && !meHasShield && minDist > 40 && minDist < 560) {
      fire = true;
      task = '追击';
    }

    for (const r of rocks) {
      const refl = shotReflectionAngle(r, gunOrigin, mePred.a);
      if (refl !== null) {
        const reflTarget = { x: target.x, y: target.y };
        const reflAngle = refl;
        const dx = reflTarget.x - gunOrigin.x, dy = reflTarget.y - gunOrigin.y;
        const distToTarget = Math.hypot(dx, dy);
        if (distToTarget < 700) {
          const toTarget = Math.atan2(dy, dx);
          const reflDiff = wrap(toTarget - reflAngle);
          if (Math.abs(reflDiff) < 0.25 && canFire && !blocked) {
            fire = true;
            bank = { rock: r.id, target: target.id };
            task = '反弹';
            break;
          }
        }
      }
    }
  }

  if (me.item && n - me.pickedAt >= 20 && !me.recallAt) {
    if (me.item === 'shield' && (threats.length > 0 || (target && minDist < 120))) {
      use = true;
      task = '闪避';
    }
    if (me.item === 'boost' && target) {
      use = true;
      task = target && minDist > 150 ? '拉开' : '追击';
    }
    if (me.item === 'laser' && target) {
      const mePred = predictMove(me, bestTurn, bestBrake, meHasBoost);
      if (fireArc(mePred, mePred.a, target, 'laser') && minDist < 560) {
        use = true;
        task = '追击';
      }
    }
    if (me.item === 'spread' && target && minDist < 420) {
      use = true;
      task = '追击';
    }
    if (me.item === 'rewind' && (threats.length > 0 || me.hp < 50) && n >= 120) {
      use = true;
      task = '闪避';
    }
  }

  for (const d of drops) {
    const dd = dist(me, d);
    if (dd < 120 && me.item === '') {
      const err = wrap(Math.atan2(d.y - me.y, d.x - me.x) - me.a);
      bestTurn = clamp(err * 2 - me.omega * 0.15, -1, 1);
      bestBrake = dd < 45;
      task = '抢补给';
      break;
    }
  }

  for (const r of rocks) {
    const d = dist(me, r);
    if (d < r.r + 34) {
      const err = wrap(Math.atan2(me.y - r.y, me.x - r.x) - me.a);
      bestTurn = clamp(err * 2 - me.omega * 0.15, -1, 1);
      bestBrake = false;
      task = '避障';
      break;
    }
  }

  bestTurn = clamp(bestTurn, -1, 1);
  return {
    turn: bestTurn,
    fire: fire || false,
    brake: bestBrake || false,
    use: use,
    task: task,
    ...(bank ? { bank } : {})
  };
}
