function decide(s) {
  const p = s.me;
  const n = s.t + 1;
  const W = 1200, H = 760;
  const B = 24;
  const MAX_HP = 100;

  const clamp = (v, l, h) => Math.max(l, Math.min(h, v));
  const norm = d => Math.atan2(Math.sin(d), Math.cos(d));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  let enemies = s.enemies;
  if (!enemies.length) return { turn: 0, move: { x: 0, y: 0 }, fire: false, use: false };

  const me = p;
  const zone = s.zone;
  const out = zone.closed || me.x < zone.left || me.x > zone.right || me.y < zone.top || me.y > zone.bottom;
  let boostActive = me.buffs && me.buffs.boost > n;
  let shieldActive = me.buffs && me.buffs.shield > n;

  const speed = (boostActive ? 168 : 112) * (out ? 0.5 : 1);
  const turnLimit = 5.2;

  let target = null;
  let minDist = Infinity;
  for (let e of enemies) {
    let d = dist(me, e);
    if (d < minDist) {
      minDist = d;
      target = e;
    }
  }

  let desiredA = me.a;
  if (target) {
    desiredA = Math.atan2(target.y - me.y, target.x - me.x);
  }

  let desiredTurn = clamp(norm(desiredA - me.a) * 4, -1, 1);
  let turn = clamp(desiredTurn - me.omega * 0.1, -1, 1);

  let moveX = 0, moveY = 0;
  let fire = false;
  let use = false;

  if (target) {
    const dx = target.x - me.x;
    const dy = target.y - me.y;
    const d = Math.hypot(dx, dy);
    const relAim = norm(Math.atan2(dy, dx) - me.a);

    const canFire = me.fireWait <= 1 && (me.slots > 0 || me.reload === 1);
    if (canFire && Math.abs(relAim) < 0.1 && d < 500) {
      fire = true;
    }

    let threat = false;
    for (let b of s.balls) {
      if (b.owner === me.id) continue;
      const rx = b.x - me.x;
      const ry = b.y - me.y;
      const rvx = b.vx - me.vx;
      const rvy = b.vy - me.vy;
      const dd = rvx * rvx + rvy * rvy;
      if (dd > 0) {
        const t = clamp(-(rx * rvx + ry * rvy) / dd, 0, 0.5);
        const px = rx + rvx * t;
        const py = ry + rvy * t;
        if (Math.hypot(px, py) < 40) {
          threat = true;
          break;
        }
      }
    }

    if (threat) {
      let bestMove = { x: 0, y: 0 };
      let bestScore = -Infinity;
      const candidates = [
        { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
        { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 },
        { x: 0, y: 0 }
      ];
      for (let mv of candidates) {
        let safe = 0;
        for (let b of s.balls) {
          if (b.owner === me.id) continue;
          const rx = b.x - me.x;
          const ry = b.y - me.y;
          const rvx = b.vx - me.vx - mv.x * speed;
          const rvy = b.vy - me.vy - mv.y * speed;
          const dd = rvx * rvx + rvy * rvy;
          if (dd > 0) {
            const t = clamp(-(rx * rvx + ry * rvy) / dd, 0, 0.4);
            const px = rx + rvx * t;
            const py = ry + rvy * t;
            const mind = Math.hypot(px, py);
            if (mind > 50) safe += 10;
            else if (mind < 25) safe -= 50;
            else safe -= 10;
          }
        }
        if (safe > bestScore) {
          bestScore = safe;
          bestMove = mv;
        }
      }
      moveX = bestMove.x;
      moveY = bestMove.y;
      if (moveX || moveY) {
        const len = Math.hypot(moveX, moveY);
        moveX /= len;
        moveY /= len;
      }
      if (canFire && Math.abs(relAim) < 0.08) fire = false;
    } else {
      if (d < 80 && canFire && Math.abs(relAim) < 0.2) {
        fire = true;
      } else if (d < 150 && canFire && Math.abs(relAim) < 0.15) {
        fire = true;
      }
      if (d > 250) {
        const factor = 0.6;
        moveX = Math.cos(me.a) * factor;
        moveY = Math.sin(me.a) * factor;
      } else if (d < 80) {
        const angleAway = norm(Math.atan2(me.y - target.y, me.x - target.x));
        moveX = Math.cos(angleAway) * 0.7;
        moveY = Math.sin(angleAway) * 0.7;
      }
    }

    const margin = 35;
    if (me.x < zone.left + margin) moveX = Math.max(moveX, 0.7);
    if (me.x > zone.right - margin) moveX = Math.min(moveX, -0.7);
    if (me.y < zone.top + margin) moveY = Math.max(moveY, 0.7);
    if (me.y > zone.bottom - margin) moveY = Math.min(moveY, -0.7);

    if (out) {
      const cx = (zone.left + zone.right) / 2, cy = (zone.top + zone.bottom) / 2;
      const angToCenter = Math.atan2(cy - me.y, cx - me.x);
      moveX = Math.cos(angToCenter);
      moveY = Math.sin(angToCenter);
      desiredA = angToCenter;
      desiredTurn = clamp(norm(desiredA - me.a) * 4, -1, 1);
      turn = clamp(desiredTurn - me.omega * 0.1, -1, 1);
      fire = false;
    }

    if (me.item && n - me.pickedAt >= 20) {
      if (me.item === 'shield' && (threat || shieldActive && me.buffs.shield < n + 5)) {
        use = true;
      } else if (me.item === 'boost' && d > 200 && !boostActive) {
        use = true;
      } else if (me.item === 'spread' && canFire && Math.abs(relAim) < 0.1 && d < 300) {
        use = true;
      } else if (me.item === 'rewind' && me.hp < 50 && n >= 120) {
        use = true;
      } else if (me.item === 'laser' && d < 400 && Math.abs(relAim) < 0.05 && canFire) {
        use = true;
      }
    }
  } else {
    const cx = (zone.left + zone.right) / 2, cy = (zone.top + zone.bottom) / 2;
    const angToCenter = Math.atan2(cy - me.y, cx - me.x);
    desiredA = angToCenter;
    desiredTurn = clamp(norm(desiredA - me.a) * 4, -1, 1);
    turn = clamp(desiredTurn - me.omega * 0.1, -1, 1);
    moveX = Math.cos(angToCenter) * 0.5;
    moveY = Math.sin(angToCenter) * 0.5;
  }

  const mv = { x: moveX || 0, y: moveY || 0 };
  if (mv.x || mv.y) {
    const len = Math.hypot(mv.x, mv.y);
    if (len > 1) {
      mv.x /= len;
      mv.y /= len;
    }
  }

  return {
    turn: clamp(turn, -1, 1),
    move: mv,
    fire: !!fire,
    use: !!use
  };
}
