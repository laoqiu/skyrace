// Pure simulation. Every frame depends only on the seed, strategies and recorded controls.
(function (root) {
  'use strict';
  const Station = typeof module !== 'undefined' ? require('./station.js') : root.SkyStation;
  const W = 1200,
    H = 760,
    FPS = 40,
    legacyLimit = 70 * FPS,
    TAU = Math.PI * 2;
  // The web spectator consumes recorded controls only. Local training still has pilots and steering.
  const replayOnly = typeof __SKYRACE_REPLAY_ONLY__ !== 'undefined' && __SKYRACE_REPLAY_ONLY__;
  const pilots = replayOnly
    ? undefined
    : [
        ['赤隼', '#ff5147', 76, 65, 32],
        ['极光', '#2889ff', 55, 88, 70],
        ['蜂鸟', '#ffbb22', 84, 40, 90],
        ['幻影', '#ac68ff', 42, 75, 56],
        ['青锋', '#16c78b', 62, 55, 48],
        ['蔷薇', '#ff62ab', 34, 90, 78],
        ['冰川', '#23cbe6', 48, 48, 55],
        ['余烬', '#ff822e', 75, 56, 49],
      ].map(([name, color, attack, evade, loot]) => ({ name, color, attack, evade, loot }));
  const skills = {
    laser: '脉冲激光',
    shield: '无敌护盾',
    rewind: '时空回溯',
    boost: '涡轮加速',
    spread: '散弹',
  };
  const clamp = (v, l, h) => Math.max(l, Math.min(h, v)),
    dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const delta = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  function random(seed) {
    let x = seed >>> 0;
    return () => {
      x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
      return x / 4294967296;
    };
  }
  const MAX_RATE = 5.2,
    RATE_STEP = 1.8,
    LOCK_TICKS = 16,
    RESET_TICKS = 24;
  const rules = Object.freeze({
    version: 11,
    dropInterval: 4 * FPS,
    zoneInterval: 30 * FPS,
    zoneDuration: 5 * FPS,
    zoneStages: 6,
    zoneSpeed: 0.5,
    zoneDamageTicks: FPS / 2,
    laserRange: 420 * 4,
    clearance: 24,
    hitDistance: 21,
    collisionDistance: 24,
    capacity: 3,
    fireGap: 6,
    reloadTicks: FPS,
    aiHold: 20,
    rewindDelay: 6,
    echoFade: 26,
    pelletDamage: 10,
    pelletLife: 56,
    FPS,
    maxRate: MAX_RATE,
    rateStep: RATE_STEP,
    lockTicks: LOCK_TICKS,
    resetTicks: RESET_TICKS,
    impactDegrees: [15, 32],
    rockInterval: 4 * FPS,
  });
  const reloadLabel = (p) => (Math.ceil((p.reload * 10) / FPS) / 10).toFixed(1) + 's';
  function surface(q, x, y) {
    const dx = x - q.x,
      dy = y - q.y,
      d = Math.hypot(dx, dy);
    return { face: d ? { x: dx / d, y: dy / d } : { x: 1, y: 0 }, gap: d - q.r };
  }
  function reflect(n, x, y) {
    const dot = x * n.x + y * n.y;
    return { x: x - 2 * dot * n.x, y: y - 2 * dot * n.y };
  }
  // Local contact geometry shared by the shot decision, laser and physics.
  function reflectionAngle(rock, point, incoming) {
    if (typeof incoming === 'object') {
      const origin = incoming;
      if (origin.x === point.x && origin.y === point.y)
        throw new RangeError('Shot origin must differ from impact');
      incoming = Math.atan2(point.y - origin.y, point.x - origin.x);
    }
    if (point.x === rock.x && point.y === rock.y) throw new RangeError('Contact cannot be the center');
    const n = surface(rock, point.x, point.y).face;
    const v = reflect(n, Math.cos(incoming), Math.sin(incoming));
    return Math.atan2(v.y, v.x);
  }
  // Earliest entry on the finite segment. dx,dy may describe one step or a unit ray.
  function clipRock(q, x, y, dx, dy, length, margin) {
    const rx = x - q.x,
      ry = y - q.y,
      R = q.r + margin;
    const a = dx * dx + dy * dy,
      b = rx * dx + ry * dy;
    if (b >= 0 || !a) return null;
    const det = b * b - a * (rx * rx + ry * ry - R * R);
    if (det <= 0) return null;
    const enter = Math.max(0, (-b - Math.sqrt(det)) / a);
    if (enter > length) return null;
    return { enter, face: surface(q, x + dx * enter, y + dy * enter).face };
  }
  // Slab intersection against a wall expanded by the projectile's margin.
  // At an exact corner the shot reverses both components.
  function clipWall(q, x, y, dx, dy, length, margin) {
    const left = q.x - margin,
      right = q.x + q.width + margin,
      top = q.y - margin,
      bottom = q.y + q.height + margin;
    if (Math.abs(dx) < 1e-12) dx = 0;
    if (Math.abs(dy) < 1e-12) dy = 0;
    if ((!dx && (x <= left || x >= right)) || (!dy && (y <= top || y >= bottom))) return null;
    const tx = dx ? ((dx > 0 ? left : right) - x) / dx : -Infinity;
    const ty = dy ? ((dy > 0 ? top : bottom) - y) / dy : -Infinity;
    const endX = dx ? ((dx > 0 ? right : left) - x) / dx : Infinity;
    const endY = dy ? ((dy > 0 ? bottom : top) - y) / dy : Infinity;
    const enter = Math.max(tx, ty);
    if (enter > length || Math.min(endX, endY) <= Math.max(0, enter) + 1e-9) return null;
    const corner = Math.abs(tx - ty) < 1e-9;
    const face = corner
      ? { x: -dx / Math.hypot(dx, dy), y: -dy / Math.hypot(dx, dy) }
      : tx > ty
        ? { x: -Math.sign(dx), y: 0 }
        : { x: 0, y: -Math.sign(dy) };
    return { enter: Math.max(0, enter), face, corner };
  }
  function wallHit(walls, x, y, dx, dy, length, margin) {
    let first = null;
    for (const q of walls) {
      if (q.hp === 0) continue;
      const hit = clipWall(q, x, y, dx, dy, length, margin);
      if (!hit) continue;
      if (first && Math.abs(hit.enter - first.enter) < 1e-8) {
        if (first.face.x !== hit.face.x || first.face.y !== hit.face.y) {
          first.face = { x: -dx / Math.hypot(dx, dy), y: -dy / Math.hypot(dx, dy) };
          first.corner = true;
        }
      } else if (!first || hit.enter < first.enter) first = { ...hit, q };
    }
    return first;
  }
  function moveStation(p, m, speed, walls) {
    const x = p.x,
      y = p.y;
    let vx = Math.cos(p.a) * speed,
      vy = Math.sin(p.a) * speed;
    if (m.move) {
      const scale = speed / Math.max(1, Math.hypot(m.move.x, m.move.y));
      const dx = m.move.x * scale - p.vx,
        dy = m.move.y * scale - p.vy;
      const step = Math.min(1, speed / 10 / Math.hypot(dx, dy));
      vx = p.vx + dx * step;
      vy = p.vy + dy * step;
      const limit = Math.max(1, Math.hypot(vx, vy) / speed);
      vx /= limit;
      vy /= limit;
    }
    const pad = rules.clearance;
    p.x = clamp(x + vx / FPS, pad, W - pad);
    p.y = clamp(y + vy / FPS, pad, H - pad);
    // Sweep one axis at a time. Tangential movement along joined walls stays free.
    for (const q of walls) {
      if (y <= q.y - pad || y >= q.y + q.height + pad) continue;
      if (x <= q.x - pad) p.x = Math.min(p.x, q.x - pad);
      if (x >= q.x + q.width + pad) p.x = Math.max(p.x, q.x + q.width + pad);
    }
    for (const q of walls) {
      if (p.x <= q.x - pad || p.x >= q.x + q.width + pad) continue;
      if (y <= q.y - pad) p.y = Math.min(p.y, q.y - pad);
      if (y >= q.y + q.height + pad) p.y = Math.max(p.y, q.y + q.height + pad);
    }
    snapPosition(p);
    p.vx = snap((p.x - x) * FPS);
    p.vy = snap((p.y - y) * FPS);
    p.blocked = Math.abs(p.vx - vx) > 1e-5 || Math.abs(p.vy - vy) > 1e-5;
    p.blockedTicks = p.blocked ? p.blockedTicks + 1 : 0;
  }
  function refreshDrop(state, rng) {
    const { zone, planes, drops, t, walls } = state;
    const w = zone.right - zone.left - 72,
      h = zone.bottom - zone.top - 72;
    if (drops.length >= 4 || w <= 0 || h <= 0) return;
    for (let tries = 0; tries < 80; tries++) {
      const spot = {
        x: Math.round(zone.left + 36 + w * rng()),
        y: Math.round(zone.top + 36 + h * rng()),
      };
      if (
        walls.some(
          (q) =>
            spot.x > q.x - 36 &&
            spot.x < q.x + q.width + 36 &&
            spot.y > q.y - 36 &&
            spot.y < q.y + q.height + 36,
        ) ||
        planes.some((p) => p.hp && dist(spot, p) < 90) ||
        drops.some((d) => dist(spot, d) < 100)
      )
        continue;
      const keys = Object.keys(skills);
      drops.push({ ...spot, kind: keys[Math.floor(rng() * keys.length)], end: t + 16 * FPS });
      return;
    }
  }

  function shotReflectionAngle(q, origin, angle, weapon = 'bullet') {
    const laser = weapon === 'laser';
    if (q.hp === 1 || q.hp === 0 || (laser && q.hp === 2)) return null;
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const hit = (q.width ? clipWall : clipRock)(q, origin.x, origin.y, dx, dy, Infinity, laser ? 0 : 4);
    if (!hit) return null;
    const v = reflect(hit.face, dx, dy);
    return Math.atan2(v.y, v.x);
  }
  // Trace against a single tick's geometry. All shooters see the same pre-damage scene.
  // A beam has one travel budget, even when it reflects several times.
  function traceLaser(shooter, planes, rocks, walls = []) {
    let { x, y, a } = shooter,
      ux = Math.cos(a),
      uy = Math.sin(a);
    let remaining = rules.laserRange,
      bounces = 0;
    const points = [x, y],
      contacts = [],
      strength = new Map();
    const eps = 1e-7;
    while (remaining > eps) {
      const wallX = ux > 0 ? (W - x) / ux : ux < 0 ? -x / ux : Infinity;
      const wallY = uy > 0 ? (H - y) / uy : uy < 0 ? -y / uy : Infinity;
      let distance = Math.min(wallX, wallY, remaining),
        stone,
        normal,
        target;
      for (const q of rocks) {
        const hit = clipRock(q, x, y, ux, uy, distance, 0);
        if (!hit || hit.enter < eps) continue;
        distance = hit.enter;
        stone = q;
        normal = hit.face;
      }
      const contact = wallHit(walls, x, y, ux, uy, distance, 0);
      if (contact) {
        distance = contact.enter;
        stone = contact.q;
        normal = contact.face;
      }
      for (const p of planes) {
        if (!p.hp || (p === shooter && !bounces)) continue;
        const dx = p.x - x,
          dy = p.y - y,
          along = dx * ux + dy * uy;
        const disc = 22 ** 2 - (dx * uy - dy * ux) ** 2;
        if (along <= 0 || disc < 0) continue;
        const entry = Math.max(0, along - Math.sqrt(disc));
        if (entry <= distance) {
          distance = entry;
          target = p;
        }
      }
      x = clamp(x + ux * distance, 0, W);
      y = clamp(y + uy * distance, 0, H);
      points.push(x, y);
      remaining -= distance;
      if (target) return { points, contacts, target, bounces };
      if (stone) {
        contacts.push({ obstacle: stone, x, y });
        if (stone.width ? stone.hp !== null : !stone.big) {
          const hp = (strength.get(stone) ?? stone.hp) - 2;
          if (hp <= 0) break;
          strength.set(stone, hp);
        }
        const out = reflect(normal, ux, uy);
        ux = out.x;
        uy = out.y;
      } else {
        if (remaining <= eps) break;
        if (wallX <= distance + eps) ux = -ux;
        if (wallY <= distance + eps) uy = -uy;
      }
      bounces++;
    }
    return { points, contacts, bounces };
  }
  // Tiny runtime differences in sin/cos can grow during repeated curved contacts.
  // Snap persistent coordinates, not velocities or hit radii, below rendering precision.
  const snap = (value) => Math.round(value * 1e7) / 1e7;
  function snapPosition(p) {
    p.x = snap(p.x);
    p.y = snap(p.y);
  }
  // Equal fractional insets preserve the aspect ratio and give each side equal swept area.
  function zoneAt(t) {
    const { zoneInterval, zoneDuration, zoneStages } = rules;
    const stage = Math.min(Math.floor(t / zoneInterval), zoneStages);
    const age = t - stage * zoneInterval;
    const moving = stage > 0 && age < zoneDuration;
    const fraction = (stage - (moving ? 1 - age / zoneDuration : 0)) / zoneStages;
    const left = (W * fraction) / 2;
    const top = (H * fraction) / 2;
    return {
      left,
      top,
      right: W - left,
      bottom: H - top,
      stage,
      moving,
      nextAt: stage < zoneStages ? (stage + 1) * zoneInterval : null,
      closed: fraction >= 1,
    };
  }
  function outside(p, zone) {
    return (
      zone && (zone.closed || p.x < zone.left || p.x > zone.right || p.y < zone.top || p.y > zone.bottom)
    );
  }
  function create(cfg) {
    const station = (cfg.ruleset ?? rules.version) >= 11;
    const layout = station ? Station.generate(cfg.seed, random, cfg.complexity) : null;
    const starts = station ? Station.spawnPoints(cfg.team.length, cfg.rotation) : null;
    const shrinking = (cfg.ruleset ?? rules.version) >= 10;
    const modern = (cfg.ruleset ?? rules.version) >= 9;
    const legacy = cfg.ruleset === 5;
    const hardLimits = (cfg.ruleset ?? rules.version) >= 8;
    // Leave a navigable gap between the full motion envelopes, even at closest approach.
    const passage = hardLimits ? 64 : 44;
    const shieldProtects = (cfg.ruleset ?? rules.version) >= 7;
    let guardContacts = new Set();
    const MAX_RATE = legacy ? 3.55 : rules.maxRate,
      RATE_STEP = legacy ? 0.9 : rules.rateStep;
    const acceleration = (rate, command) =>
      rate + clamp(clamp(command, -1, 1) * MAX_RATE - rate, -RATE_STEP, RATE_STEP);
    function stopAngle(rate) {
      let sum = 0;
      for (let w = Math.abs(rate) - RATE_STEP; w > 0; w -= RATE_STEP) sum += w;
      return (Math.sign(rate) * sum) / FPS;
    }
    // The first four ticks shed angular momentum. The last twelve have a trapezoidal rate profile.
    const weights = [1, 2, 3, 4, 4, 4, 4, 4, 3, 2, 1, 0];
    function impactRate(p) {
      if (p.lock > weights.length) return acceleration(p.omega, 0);
      return p.impulse * weights[weights.length - p.lock];
    }

    const rng = random(cfg.seed),
      offset = rng() * TAU;
    const impactRng = random(cfg.seed ^ 0x8b29a3),
      lootRng = random(cfg.seed ^ 0xf3921d);
    const planes = cfg.team.map((pilot, i) => {
      const a = offset + (TAU * ((i + (cfg.rotation || 0)) % cfg.team.length)) / cfg.team.length;
      return {
        id: i,
        x: 600 + 490 * Math.cos(a),
        y: 380 + 295 * Math.sin(a),
        a: a + Math.PI + 0.55,
        ...(station ? { ...starts[i], vx: 0, vy: 0, blocked: false, blockedTicks: 0, panels: 0 } : {}),
        hp: 100,
        fireWait: 0,
        reload: 0,
        omega: 0,
        lock: 0,
        impulse: 0,
        kickX: 0,
        kickY: 0,
        impact: 0,
        crash: 0,
        kills: 0,
        rocks: 0,
        shots: 0,
        hits: 0,
        bankShots: 0,
        bankHits: 0,
        path: 0,
        items: 0,
        item: '',
        pickedAt: -FPS,
        ...(shrinking ? { zoneTicks: 0 } : {}),
        recallAt: 0,
        volleys: 0,
        pelletHits: 0,
        buffs: {},
        task: '巡航',
        slots: rules.capacity,
        flash: 0,
        death: 0,
      };
    });
    if (shrinking) planes.forEach(snapPosition);
    const history = planes.map(() => []),
      brains = planes.map(() => ({}));
    const state = {
      t: 0,
      zone: shrinking ? zoneAt(0) : null,
      planes,
      rocks: [],
      ...(station ? { walls: layout.walls, level: layout.level, complexity: layout.complexity } : {}),
      drops: [],
      balls: [],
      events: [],
      done: false,
      winner: -1,
      uid: 0,
    };
    const log = (type, who = -1, what = '', target = -1) =>
      state.events.push({ t: state.t, type, who, what, target });
    let rockId = 0,
      useHeld = false;
    function moveRock(q, t) {
      q.x = q.bx + Math.sin(q.phase + t * 0.009) * q.travel;
      q.y = q.by + Math.cos(q.phase + t * 0.009) * q.travel * 0.82;
      if (shrinking) snapPosition(q);
    }
    function spawn(big) {
      const r = big
        ? (modern ? 51 : 46) + Math.floor(rng() * (modern ? 14 : 13))
        : (modern ? 27 : 24) + Math.floor(rng() * (modern ? 12 : 11));
      const phase = rng() * TAU,
        angle = (rng() * TAU) / (big ? 12 : 6);
      for (let trial = 0; trial < 600; trial++) {
        const travel = trial < 120 ? 18 + rng() * 13 : 8 + rng() * 8;
        const margin = passage + r + travel;
        const bx = margin + rng() * (W - 2 * margin),
          by = margin + rng() * (H - 2 * margin);
        if (
          state.rocks.some(
            (q) => Math.hypot(q.bx - bx, q.by - by) < r + travel + q.r + q.travel + passage,
          )
        )
          continue;
        if (
          planes.some((p) => p.hp && Math.hypot(bx - p.x, by - p.y) < r + travel + (state.t ? 92 : 48))
        )
          continue;
        if (state.drops.some((d) => Math.hypot(bx - d.x, by - d.y) < r + travel + 35)) continue;
        const q = {
          id: ++rockId,
          bx,
          by,
          phase,
          travel,
          big,
          r,
          angle,
          max: big ? null : 3,
          hp: big ? null : 3,
          flash: 0,
          born: state.t,
        };
        moveRock(q, state.t);
        if (state.balls.some((b) => dist(b, q) < q.r + 26)) continue;
        state.rocks.push(q);
        return q;
      }
    }
    const bigCount = Math.floor(cfg.obstacles / 3);
    if (!station) for (let i = 0; i < cfg.obstacles; i++) spawn(i < bigCount);
    // Reuse static geometry between hits, without mutating an earlier replay frame.
    let wallFrame;
    if (station && cfg.loot) refreshDrop(state, lootRng);
    function frame() {
      const { t, planes, balls, rocks, drops, winner, done } = state;
      return {
        t,
        zone: state.zone,
        planes: planes.map((p) => ({ ...p, buffs: { ...p.buffs } })),
        balls: balls.map((b) => ({ ...b })),
        ...(station ? { walls: (wallFrame ??= state.walls.map((q) => ({ ...q }))) } : {}),
        rocks: rocks.map((q) => ({ ...q })),
        drops: drops.slice(),
        winner,
        done,
      };
    }
    log('start');
    // Tactical choices persist across control frames. Changing target must repay the turn cost.
    // A fire-only decision at the already commanded nose angle. No changes to the controls.
    function bankWindow(p, live, next, speed) {
      const ux = Math.cos(next),
        uy = Math.sin(next);
      const x = p.x + (speed * ux + p.kickX) / FPS + 23 * ux,
        y = p.y + (speed * uy + p.kickY) / FPS + 23 * uy;
      let nearest = 235,
        rock,
        contact;
      for (const q of state.rocks) {
        const along = (q.x - x) * ux + (q.y - y) * uy;
        if (
          along < 0 ||
          along > nearest + q.r + 12 ||
          Math.abs((q.y - y) * ux - (q.x - x) * uy) > q.r + 12
        )
          continue;
        // Estimate the asteroid's translation during the short approach, without advancing the game.
        let steps = 0,
          hit;
        const center = { x: q.x, y: q.y, r: q.r };
        for (let j = 0; j < 4; j++) {
          hit = clipRock(center, x, y, ux, uy, nearest, 4);
          if (!hit) break;
          const k = Math.floor((hit.enter * FPS) / 420);
          if (k === steps) break;
          steps = k;
          center.x = q.bx + Math.sin(q.phase + (state.t + steps) * 0.009) * q.travel;
          center.y = q.by + Math.cos(q.phase + (state.t + steps) * 0.009) * q.travel * 0.82;
        }
        if (hit && hit.enter < nearest) {
          nearest = hit.enter;
          rock = q;
          contact = hit.face;
        }
      }
      if (!rock || rock.hp === 1 || nearest < 16) return null;
      const rx = x + ux * nearest,
        ry = y + uy * nearest;
      const out = reflect(contact, ux, uy);
      if (out.x * ux + out.y * uy < -0.91) return null;
      let best = null,
        quality = Infinity;
      for (const q of live)
        if (q !== p) {
          // A direct interception on the way in is not a bank shot.
          const approach = (q.x - x) * ux + (q.y - y) * uy;
          if (approach >= 0 && approach < nearest && Math.abs((q.x - x) * uy - (q.y - y) * ux) < 21)
            return null;
          let distance = dist(q, { x: rx, y: ry }),
            dx,
            dy;
          if (nearest + distance > 620) continue;
          for (let j = 0; j < 3; j++) {
            const eta = (nearest + distance) / 420;
            const heading = q.a + q.omega * Math.min(0.14, eta * 0.5);
            const travel = eta * (q.buffs.boost ? 168 : 112);
            dx = q.x + Math.cos(heading) * travel - rx;
            dy = q.y + Math.sin(heading) * travel - ry;
            distance = dx * out.x + dy * out.y;
            if (distance < 0) break;
          }
          const error = Math.abs(dx * out.y - dy * out.x);
          if (
            distance < 32 ||
            nearest + distance > 450 ||
            error > 18 ||
            q.buffs.shield > state.t + ((nearest + distance) / 420) * FPS
          )
            continue;
          const score = error + distance * 0.025;
          if (score >= quality) continue;
          if (state.rocks.some((o) => o !== rock && clipRock(o, rx, ry, out.x, out.y, distance, 4)))
            continue;
          quality = score;
          best = { rock: rock.id, target: q.id };
        }
      return best;
    }
    function steer(p, live) {
      const t = state.t,
        mem = brains[p.id],
        policy = cfg.team[p.id],
        risk = policy.attack / 100;
      const speed = p.buffs.boost > t ? 168 : 112;
      const brake = stopAngle(p.omega),
        rest = p.a + brake;
      const bearing = (q) => Math.atan2(q.y - p.y, q.x - p.x);
      const cost = (q) => dist(p, q) + ((Math.abs(delta(bearing(q) - rest)) * speed) / MAX_RATE) * 1.8;
      let goal = live.find((q) => q.id === mem.enemy);
      if (!goal || t >= mem.rethink) {
        let best = Infinity;
        for (const q of live)
          if (q !== p) {
            const score = cost(q) + q.hp * risk - (q.id === mem.enemy ? 75 : 0);
            if (score < best) {
              best = score;
              goal = q;
            }
          }
        if (!goal) return {};
        mem.enemy = goal.id;
        mem.rethink = t + 5;
        mem.drop = null;
        mem.mine = null;
        const range = dist(p, goal);
        if (!p.item && policy.loot > 0) {
          let bonus = policy.loot * 4.7;
          for (const d of state.drops) {
            const score = cost(d);
            if (score < bonus && (range > 130 || score < 85)) {
              mem.drop = d;
              bonus = score;
            }
          }
          // Collect a drop first. Consider breaking a small rock only when the fight allows it.
          if (!mem.drop && cfg.loot && range > 280 && p.slots) {
            let best = policy.loot * 3.7;
            for (const q of state.rocks)
              if (!q.big) {
                const score = cost(q) - q.r - (3 - q.hp) * 36;
                if (score < best) {
                  best = score;
                  mem.mine = q;
                }
              }
          }
        }
      }
      const d = dist(p, goal),
        lead = Math.min(1.15, d / 420),
        enemySpeed = goal.buffs.boost > t ? 168 : 112;
      const target = Math.atan2(
        goal.y - p.y + Math.sin(goal.a) * lead * enemySpeed,
        goal.x - p.x + Math.cos(goal.a) * lead * enemySpeed,
      );
      const gap = 180 - 80 * risk;
      if (d < gap && !mem.orbit && !(t < mem.resetUntil)) {
        mem.orbit = true;
        mem.exitAt = t + Math.round(FPS * (1.7 - risk * 0.85));
      }
      if (d > gap + 58) mem.orbit = false;
      if (mem.orbit && t >= mem.exitAt) {
        // A stable circle can hold two noses off target indefinitely. Extend before re-engaging.
        mem.orbit = false;
        mem.extendUntil = t + 40;
        mem.resetUntil = t + 76;
        const outward = bearing(goal) + Math.PI;
        mem.extendHeading = outward + (p.id % 2 ? 1 : -1) * 0.38;
      }
      let desired = target,
        task = '追击';
      if (t < mem.extendUntil) {
        desired = mem.extendHeading;
        task = '拉开';
      } else if (mem.orbit) {
        desired = bearing(goal) + (p.id % 2 ? 1 : -1) * 1.25;
        task = '绕飞';
      }
      if (!p.item && mem.drop && state.drops.includes(mem.drop)) {
        desired = bearing(mem.drop);
        task = '抢补给';
      } else if (!p.item && mem.mine && mem.mine.hp > 0) {
        desired = bearing(mem.mine);
        task = '碎石';
      }
      // Test closing speed in the plane's own moving frame. No ricochet prediction.
      let danger = null,
        soon = 0.16 + policy.evade * 0.0024;
      const vx = Math.cos(rest) * speed,
        vy = Math.sin(rest) * speed;
      for (const b of state.balls) {
        if (b.owner === p.id && !b.bounce) continue;
        const ux = b.vx - vx,
          uy = b.vy - vy,
          dx = p.x - b.x,
          dy = p.y - b.y;
        const eta = (ux * dx + uy * dy) / (ux * ux + uy * uy);
        if (eta <= 0 || eta >= soon || Math.hypot(dx - ux * eta, dy - uy * eta) > 25) continue;
        soon = eta;
        danger = b;
      }
      if (danger && mem.dodging !== danger.id) {
        const dir = Math.atan2(danger.vy, danger.vx);
        mem.dodge = dir + (Math.sin(rest - dir) >= 0 ? 1 : -1) * 1.57;
        mem.dodging = danger.id;
        mem.dodgeUntil = t + 8;
      }
      if (t < mem.dodgeUntil) {
        desired = mem.dodge;
        task = '闪避';
      }
      // Escape earlier when boosted or turning away from the intended course.
      // Yield on a closing course before the turn radius makes separation impossible.
      for (const q of live)
        if (q !== p && Math.abs(p.x - q.x) < 155 && Math.abs(p.y - q.y) < 155) {
          const otherSpeed = q.buffs.boost > t ? 168 : 112;
          const rx = q.x - p.x,
            ry = q.y - p.y,
            ux = vx - otherSpeed * Math.cos(q.a),
            uy = vy - otherSpeed * Math.sin(q.a);
          const eta = (rx * ux + ry * uy) / (ux * ux + uy * uy + 1);
          if (eta > 0 && eta < 0.38 && Math.hypot(rx - ux * eta, ry - uy * eta) < 40) {
            if (!(t < mem.yieldUntil)) {
              const side = delta(bearing(q) - rest);
              mem.yieldHeading = rest + (Math.abs(side) < 0.15 || side < 0 ? 1 : -1) * 1.18;
            }
            mem.yieldUntil = t + 7;
            break;
          }
        }
      if (t < mem.yieldUntil) {
        desired = mem.yieldHeading;
        task = '错开';
      }
      const radius = speed / MAX_RATE,
        look = radius * 1.7 + speed * (0.12 + Math.abs(p.omega) / 36);
      const fx = p.x + Math.cos(rest) * look,
        fy = p.y + Math.sin(rest) * look;
      if (fx < 32 || fy < 32 || fx > W - 32 || fy > H - 32) mem.returnUntil = t + 9;
      if (t < mem.returnUntil) {
        desired = Math.atan2(380 - p.y, 600 - p.x);
        task = '回航';
      }
      let obstacle = null,
        nearest = Infinity;
      for (const q of state.rocks) {
        const gap = dist(p, q) - q.r;
        if (gap > look + 18 || gap >= nearest) continue;
        const diff = delta(bearing(q) - rest);
        if (Math.abs(diff) > 1.35 || Math.abs(Math.sin(diff)) * (gap + q.r) > q.r + 28) continue;
        obstacle = q;
        nearest = gap;
      }
      if (obstacle) {
        if (mem.avoid !== obstacle || t >= mem.avoidUntil) {
          const diff = delta(bearing(obstacle) - rest);
          mem.side =
            Math.abs(diff) < 0.09 && Math.abs(p.omega) > 0.4 ? Math.sign(p.omega) : diff > 0 ? -1 : 1;
          mem.avoid = obstacle;
        }
        mem.avoidUntil = t + 8;
      }
      if (t < mem.avoidUntil && mem.avoid.hp !== 0) {
        desired = bearing(mem.avoid) + mem.side * 1.54;
        task = '避障';
      }
      if (modern) {
        const rock = state.rocks.find((q) => dist(q, p) < q.r + 78);
        if (mem.nearRock !== rock) {
          mem.nearRock = rock;
          mem.nearSince = t;
        }
        if (rock && t - mem.nearSince >= 52 && task !== '回航' && task !== '闪避' && task !== '错开') {
          desired = bearing(rock) + Math.PI;
          task = '拉开';
        }
      }
      p.task = task;
      // Brake before crossing the intended bearing. Fire from the actual next nose angle.
      const err = delta(desired - rest);
      const turn = clamp(err * 2.8, -1, 1);
      const next = p.a + acceleration(p.omega, turn) / FPS;
      const aimed = Math.abs(delta(target - next)) < 0.115 + risk * 0.18;
      let use = false;
      // Picking an item and committing an item are separate decisions.
      if (p.item && t - p.pickedAt >= rules.aiHold && !p.recallAt) {
        const facing = Math.abs(delta(bearing(goal) - next));
        const clear = !state.rocks.some((q) =>
          clipRock(q, p.x, p.y, Math.cos(next), Math.sin(next), d, 0),
        );
        switch (p.item) {
          case 'laser':
            use =
              clear &&
              d < (modern ? rules.laserRange : 300) &&
              facing < Math.atan2(21, d) &&
              !goal.buffs.shield;
            break;
          case 'spread':
            use = clear && d < 225 && Math.abs(delta(target - next)) < 0.35 && !goal.buffs.shield;
            break;
          case 'shield':
            use = !p.buffs.shield && (!!danger || d < 92 || task === '错开');
            break;
          case 'boost':
            use =
              !p.buffs.boost &&
              ((task === '追击' && d > 290 && facing < 0.48) || task === '拉开' || task === '闪避');
            break;
          case 'rewind': {
            const back = history[p.id][rules.rewindDelay];
            use =
              t >= 3 * FPS &&
              back &&
              dist(back, p) > 68 &&
              (!!danger || d < 110 || task === '错开') &&
              live.every((q) => q === p || dist(back, q) > 60) &&
              state.rocks.every((q) => dist(back, q) > q.r + 24);
            break;
          }
        }
      }
      const breakRock =
        mem.mine?.hp > 0 &&
        Math.abs(delta(bearing(mem.mine) - next)) < Math.atan2(0.85 * mem.mine.r, dist(p, mem.mine));
      const regular =
        breakRock ||
        (aimed && d < 380 + risk * 340) ||
        (risk > 0.6 && p.slots === rules.capacity && t % 51 === p.id);
      const bank =
        cfg.bank !== false &&
        !regular &&
        p.slots &&
        !p.fireWait &&
        !(use && p.item === 'boost') &&
        p.recallAt !== t
          ? bankWindow(p, live, next, speed)
          : null;
      return { turn, use, fire: regular || !!bank, bank };
    }
    function tick(input = {}) {
      if (state.done) return;
      const t = ++state.t,
        fx = [],
        live = planes.filter((p) => p.hp > 0);
      const zone = shrinking ? zoneAt(t) : null;
      if (zone && zone.stage !== state.zone.stage) log('shrink', -1, zone.stage);
      if (zone?.closed && !state.zone.closed) log('closed');
      state.zone = zone;
      const effect = (type, p, owner = -1) => fx.push({ type, x: p.x, y: p.y, owner, t });
      for (const q of state.rocks) {
        if (q.flash) q.flash--;
        moveRock(q, t);
      }
      state.drops = state.drops.filter((d) => d.end > t);
      if (station) {
        if (cfg.loot && t % rules.dropInterval === 0) refreshDrop(state, lootRng);
      } else if (t % rules.rockInterval === 0 && state.rocks.length < cfg.obstacles) spawn(false);
      function hurt(p, n, killer, cause) {
        if (!p.hp) return;
        if (p.buffs.shield) {
          effect('guard', p, p.id);
          return;
        }
        p.hp = Math.max(0, p.hp - n);
        p.flash = 6;
        if (!p.hp) {
          p.death = t;
          if (killer >= 0 && killer !== p.id) planes[killer].kills++;
          log('kill', killer, cause, p.id);
          effect('boom', p, p.id);
        }
      }
      function impact(p, nx, ny, damage) {
        if (p.crash || !p.hp) return;
        const side = delta(Math.atan2(ny, nx) - p.a);
        const sign =
          Math.abs(side) > Math.PI - 0.08 ? (impactRng() < 0.5 ? -1 : 1) : Math.sign(side) || 1;
        p.impact = sign * (15 + Math.floor(impactRng() * 18));
        p.impulse = (((p.impact * Math.PI) / 180 - stopAngle(p.omega)) * FPS) / 32;
        p.lock = LOCK_TICKS;
        p.crash = RESET_TICKS;
        p.task = '失控';
        p.kickX = nx * 257;
        p.kickY = ny * 257;
        brains[p.id] = {};
        effect('bump', p, p.id);
        fx[fx.length - 1].cause = damage === 8 ? '陨石' : damage ? '战机' : '边界';
        if (damage) hurt(p, damage, -1, '撞击');
      }
      function chip(q, n, owner, x, y) {
        if (q.width) {
          wallFrame = null;
          q.hitAt = t;
          if (q.hp === null) return;
          q.hp = Math.max(0, q.hp - n);
          if (q.hp) {
            // Snap the projectile centre onto the panel edge. Earlier frames share
            // the old array, so append without mutating their damage history.
            const impact = {
              x: clamp(Math.round(x - q.x), 0, q.width),
              y: clamp(Math.round(y - q.y), 0, q.height),
            };
            q.impacts = [...(q.impacts || []), impact];
          } else {
            effect('shatter', { x: q.x + q.width / 2, y: q.y + q.height / 2 }, owner);
            planes[owner].panels++;
            log('panel', owner, q.id);
          }
          return;
        }
        q.flash = 5;
        if (q.big) return;
        q.hp = Math.max(0, q.hp - n);
        if (q.hp === 0) {
          effect('shatter', q, owner);
          planes[owner].rocks++;
          let kind = '';
          if (cfg.loot) {
            const keys = Object.keys(skills);
            kind = keys[Math.floor(lootRng() * keys.length)];
            state.drops.push({ x: q.x, y: q.y, kind, end: t + 16 * FPS });
          }
          log('rock', owner, kind);
        }
      }
      // v8 projects the proposed position onto free space. No changes to speed, turn or HP.
      function constrain(p, rewinding = false) {
        if (!hardLimits) return legacyContact(p, rewinding);
        const pad = modern ? rules.clearance : 30;
        p.x = clamp(p.x, pad, W - pad);
        p.y = clamp(p.y, pad, H - pad);
        for (const q of state.rocks) {
          if (Math.abs(p.x - q.x) > q.r + pad || Math.abs(p.y - q.y) > q.r + pad) continue;
          const { face, gap } = surface(q, p.x, p.y);
          if (gap < pad) {
            p.x = q.x + face.x * (q.r + pad);
            p.y = q.y + face.y * (q.r + pad);
          }
        }
      }
      // Recorded inputs in v5–7 omit commands on stunned ticks. Keep their exact geometry.
      function legacyContact(p, rewinding) {
        const x = clamp(p.x, 20, W - 20),
          y = clamp(p.y, 20, H - 20);
        if (x !== p.x || y !== p.y) {
          const a = Math.atan2(y - p.y, x - p.x);
          p.x = x;
          p.y = y;
          if (!rewinding) impact(p, Math.cos(a), Math.sin(a), 0);
        }
        for (const q of state.rocks) {
          if (Math.abs(p.x - q.x) > q.r + 21 || Math.abs(p.y - q.y) > q.r + 21) continue;
          const { face, gap } = surface(q, p.x, p.y);
          if (gap >= 16) continue;
          p.x += face.x * (16.01 - gap);
          p.y += face.y * (16.01 - gap);
          if (!rewinding) impact(p, face.x, face.y, 8);
        }
      }
      for (const p of live) {
        const a = history[p.id];
        a.push({ x: p.x, y: p.y, a: p.a, omega: p.omega });
        if (a.length > FPS * 3) a.shift();
        for (const k in p.buffs) if (p.buffs[k] <= t) delete p.buffs[k];
        // Every missing round is loaded sequentially, even during a burst or loss of control.
        if (p.fireWait) p.fireWait--;
        if (p.reload && --p.reload === 0) {
          p.slots++;
          if (p.slots < rules.capacity) p.reload = rules.reloadTicks;
        }
        if (p.flash) p.flash--;
        if (p.crash) p.crash--;
      }
      const controls = { ...input, use: !!input.use && !useHeld };
      useHeld = !!input.use;
      const moves = live.map((p) => {
        if (p.lock) return {};
        if (!replayOnly && !cfg.competition) return cfg.human && p.id === 0 ? controls : steer(p, live);
        // All entrants supply decisions from the same pre-step snapshot.
        const cmd = input.commands?.[p.id];
        if (!cmd) throw Error('缺少参赛策略指令');
        if (cmd.fault) {
          p.hp = 0;
          p.death = t;
          p.task = '判负';
          log('fault', p.id, cmd.fault);
          effect('boom', p, p.id);
          return {};
        }
        p.task = cmd.task;
        return { ...cmd, use: cmd.use && t - p.pickedAt >= rules.aiHold };
      });
      const beams = [];
      for (let i = 0; i < live.length; i++) {
        const p = live[i],
          m = moves[i],
          manual = cfg.human && p.id === 0;
        if (!p.hp) continue;
        if (manual) p.task = '手动';
        const jumping = p.recallAt === t;
        let spread = false;
        if (m.use && p.item && !p.recallAt && (p.item !== 'rewind' || t >= FPS * 3)) {
          const k = p.item;
          p.item = '';
          p.buffs = {};
          log('use', p.id, k);
          if (k === 'laser') beams.push(p);
          else if (k === 'spread') spread = true;
          else if (k === 'rewind') {
            // Mark the exact sample that will be three seconds old on the transfer tick.
            p.recallAt = t + rules.rewindDelay;
            const target = history[p.id][rules.rewindDelay];
            fx.push({ type: 'echo', owner: p.id, t, x: target.x, y: target.y, a: target.a });
          } else {
            p.buffs[k] = t + FPS * (k === 'boost' ? 3 : 1);
            effect(k, p, p.id);
          }
        }
        if (jumping) {
          const from = { x: p.x, y: p.y, a: p.a };
          Object.assign(p, history[p.id][0]);
          p.recallAt = 0;
          p.lock = 0;
          p.kickX = p.kickY = 0;
          brains[p.id] = {};
          if (station) {
            p.vx = p.vy = p.blockedTicks = 0;
            p.blocked = false;
          }
          constrain(p, true);
          if (shrinking) snapPosition(p);
          fx.push({ type: 'rewind', t, owner: p.id, ...from, tx: p.x, ty: p.y });
        } else {
          if (p.lock) {
            p.task = '失控';
            p.omega = impactRate(p);
            p.lock--;
          } else p.omega = acceleration(p.omega, m.turn || 0);
          p.a += p.omega / FPS;
          const speed =
            (p.buffs.boost ? 168 : 112) *
            ((manual || cfg.competition) && (!station || !m.move) && m.brake ? 0.68 : 1) *
            (outside(p, zone) ? rules.zoneSpeed : 1);
          const x = p.x,
            y = p.y;
          if (station) moveStation(p, m, speed, state.walls);
          else {
            p.x += (Math.cos(p.a) * speed + p.kickX) / FPS;
            p.y += (Math.sin(p.a) * speed + p.kickY) / FPS;
            p.kickX *= 0.92;
            p.kickY *= 0.92;
            constrain(p);
            if (shrinking) snapPosition(p);
          }
          p.path += Math.hypot(p.x - x, p.y - y);
        }
        if (!p.hp) continue;
        if (spread) {
          p.volleys++;
          const baseX = p.x + Math.cos(p.a) * 23,
            baseY = p.y + Math.sin(p.a) * 23;
          for (let j = -2; j <= 2; j++) {
            const a = p.a + (j * Math.PI) / 16;
            state.balls.push({
              x: baseX,
              y: baseY,
              vx: Math.cos(a) * 420,
              vy: Math.sin(a) * 420,
              owner: p.id,
              id: ++state.uid,
              spread: true,
              bounce: 0,
              end: t + rules.pelletLife,
              damage: rules.pelletDamage,
            });
          }
          effect('spread', { x: baseX, y: baseY }, p.id);
        }
        // Pick up in spawn order, including multiple overlapping drops on one tick.
        for (let j = 0; !p.recallAt && j < state.drops.length;) {
          const item = state.drops[j];
          if (dist(p, item) >= 38) {
            j++;
            continue;
          }
          const previous = p.item;
          p.item = item.kind;
          p.pickedAt = t;
          p.items++;
          state.drops.splice(j, 1);
          state.events.push({ t, type: 'loot', who: p.id, what: item.kind, previous, target: -1 });
          effect('loot', p, p.id);
        }
        if (m.fire && !p.fireWait && p.slots && !p.lock) {
          p.shots++;
          p.slots--;
          p.fireWait = rules.fireGap;
          if (!p.reload) p.reload = rules.reloadTicks;
          const ux = Math.cos(p.a),
            uy = Math.sin(p.a);
          const b = {
            x: p.x + ux * 23,
            y: p.y + uy * 23,
            vx: ux * 420,
            vy: uy * 420,
            owner: p.id,
            id: ++state.uid,
            bounce: 0,
            end: t + 4 * FPS,
            damage: 16,
          };
          if (
            m.bank &&
            !manual &&
            (!cfg.competition ||
              ((station
                ? state.walls.some((w) => w.id === m.bank.wall)
                : state.rocks.some((r) => r.id === m.bank.rock)) &&
                live.some((q) => q.id === m.bank.target && q !== p)))
          ) {
            b.plan = m.bank;
            p.bankShots++;
            log('bank', p.id, b.id, m.bank.target);
          }
          state.balls.push(b);
          effect('shot', b, p.id);
        }
      }
      // Collect contacts before removing anyone, including multi-plane pileups.
      if (!legacy) {
        const crashed = new Set();
        for (const p of live)
          for (const q of live) {
            if (!p.hp || !q.hp || p.id >= q.id || dist(p, q) >= rules.collisionDistance) continue;
            crashed.add(p);
            crashed.add(q);
          }
        const guarded = new Set();
        for (const p of crashed) {
          if (shieldProtects && p.buffs.shield > t) {
            guarded.add(p.id);
            if (!guardContacts.has(p.id)) {
              effect('guard', p, p.id);
              log('guard', p.id, '撞机');
            }
            continue;
          }
          p.hp = 0;
          p.death = t;
          p.task = '撞机';
          log('kill', -1, '撞机', p.id);
          effect('boom', p, p.id);
        }
        guardContacts = guarded;
      } else
        for (const p of live)
          for (const q of live)
            if (p.hp && q.hp && q.id > p.id && dist(p, q) < 32) {
              const a = Math.atan2(q.y - p.y, q.x - p.x),
                nx = Math.cos(a),
                ny = Math.sin(a);
              const separation = (32.01 - dist(p, q)) / 2;
              p.x -= nx * separation;
              p.y -= ny * separation;
              q.x += nx * separation;
              q.y += ny * separation;
              impact(p, -nx, -ny, 6);
              impact(q, nx, ny, 6);
              constrain(p);
              constrain(q);
            }
      if (modern && beams.length) {
        const paths = beams.map((p) => traceLaser(p, live, state.rocks, state.walls));
        for (const [i, { points, contacts, target, bounces }] of paths.entries()) {
          const p = beams[i];
          fx.push({
            type: 'laser',
            x: p.x,
            y: p.y,
            points,
            tx: points.at(-2),
            ty: points.at(-1),
            owner: p.id,
            t,
          });
          for (const { obstacle, x, y } of contacts)
            if (obstacle.hp !== 0) chip(obstacle, 2, p.id, x, y);
          if (target?.hp) {
            if (bounces && !target.buffs.shield) log('laserBank', p.id, bounces, target.id);
            effect('hit', target, p.id);
            hurt(target, 35, p.id, bounces ? '反射激光' : '激光');
          }
        }
      } else if (beams.length) {
        const cast = beams.map((p) => {
          const ux = Math.cos(p.a),
            uy = Math.sin(p.a);
          let range = 300,
            victim;
          for (const q of state.rocks) {
            const hit = clipRock(q, p.x, p.y, ux, uy, range, 0);
            if (hit && hit.enter < range) {
              range = hit.enter;
              victim = q;
            }
          }
          for (const q of live) {
            if (q === p || !q.hp) continue;
            const dx = q.x - p.x,
              dy = q.y - p.y,
              proj = dx * ux + dy * uy;
            const disc = 22 ** 2 - (dx * uy - dy * ux) ** 2;
            if (proj <= 0 || disc < 0) continue;
            const hit = proj - Math.sqrt(disc);
            if (hit < range) {
              range = Math.max(0, hit);
              victim = q;
            }
          }
          fx.push({
            type: 'laser',
            x: p.x,
            y: p.y,
            tx: p.x + range * ux,
            ty: p.y + range * uy,
            owner: p.id,
            t,
          });
          return { p, victim };
        });
        for (const { p, victim } of cast)
          if (victim?.r && victim.hp !== 0) chip(victim, 2, p.id);
          else if (victim?.hp) {
            effect('hit', victim, p.id);
            hurt(victim, 35, p.id, '激光');
          }
      }
      state.balls = state.balls.filter((b) => {
        if (t >= b.end) return false;
        let ricochet = false;
        const dx = b.vx / FPS,
          dy = b.vy / FPS;
        b.x += dx;
        b.y += dy;
        if (b.x < 4 || b.x > W - 4) {
          b.vx *= -1;
          b.x = clamp(b.x, 4, W - 4);
          ricochet = true;
        }
        if (b.y < 4 || b.y > H - 4) {
          b.vy *= -1;
          b.y = clamp(b.y, 4, H - 4);
          ricochet = true;
        }
        if (station) {
          const x = b.x - dx,
            y = b.y - dy;
          const hit = wallHit(state.walls, x, y, dx, dy, 1, 4);
          if (hit) {
            chip(hit.q, 1, b.owner, x + dx * hit.enter, y + dy * hit.enter);
            if (hit.q.hp === 0) return false;
            if (!b.bounce && b.plan) b.correctWall = b.plan.wall === hit.q.id;
            const v = reflect(hit.face, b.vx, b.vy);
            b.vx = v.x;
            b.vy = v.y;
            // A muzzle 23 units ahead can already overlap the 4-unit margin.
            const q = hit.q,
              n = hit.face;
            let hx = x + dx * hit.enter,
              hy = y + dy * hit.enter;
            if (!hit.enter) {
              if (n.x) hx = n.x < 0 ? q.x - 4 : q.x + q.width + 4;
              if (n.y) hy = n.y < 0 ? q.y - 4 : q.y + q.height + 4;
            }
            b.x = hx + ((1 - hit.enter) * v.x) / FPS;
            b.y = hy + ((1 - hit.enter) * v.y) / FPS;
            ricochet = true;
          }
        } else
          for (const q of state.rocks) {
            if (q.hp === 0 || Math.abs(b.x - q.x) > q.r + 17 || Math.abs(b.y - q.y) > q.r + 17) continue;
            const hit = clipRock(q, b.x - dx, b.y - dy, dx, dy, 1, 4);
            if (!hit) continue;
            chip(q, 1, b.owner);
            if (q.hp === 0) return false;
            if (!b.bounce && b.plan) b.correctRock = b.plan.rock === q.id;
            const n = hit.face,
              v = reflect(n, b.vx, b.vy);
            b.x -= dx * (1 - hit.enter);
            b.y -= dy * (1 - hit.enter);
            const push = Math.max(0, q.r + 4 - (b.x - q.x) * n.x - (b.y - q.y) * n.y) + 0.01;
            b.x += push * n.x + ((1 - hit.enter) * v.x) / FPS;
            b.y += push * n.y + ((1 - hit.enter) * v.y) / FPS;
            b.vx = v.x;
            b.vy = v.y;
            ricochet = true;
            break;
          }
        if (ricochet) {
          b.bounce++;
          effect('ping', b, b.owner);
        }
        for (const p of live)
          if (p.hp && (b.owner !== p.id || b.bounce) && dist(b, p) < rules.hitDistance) {
            if (b.owner !== p.id && !p.buffs.shield) {
              if (b.spread) planes[b.owner].pelletHits++;
              else planes[b.owner].hits++;
              if ((b.correctRock || b.correctWall) && b.bounce === 1 && b.plan.target === p.id) {
                planes[b.owner].bankHits++;
                log('bankHit', b.owner, b.id, p.id);
              }
            }
            effect('hit', b, b.owner);
            hurt(
              p,
              b.damage,
              b.owner,
              b.spread ? (b.bounce ? '散弹反弹' : '散弹') : b.bounce ? '反弹' : '直击',
            );
            return false;
          }
        return true;
      });
      if (station && !wallFrame) state.walls = state.walls.filter((q) => q.hp !== 0);
      state.rocks = state.rocks.filter((q) => q.hp !== 0);
      // Check exposure after movement, including rewind and obstacle corrections.
      // Resolve the whole step before selecting a survivor, even on simultaneous eliminations.
      if (zone) {
        for (const p of live) {
          if (!p.hp || !outside(p, zone) || p.buffs.shield) continue;
          if (++p.zoneTicks === rules.zoneDamageTicks) {
            p.zoneTicks = 0;
            hurt(p, 1, -1, '圈外损伤');
          }
        }
      }
      const left = planes.filter((p) => p.hp);
      if (left.length < 2 || (!shrinking && t >= legacyLimit)) {
        state.done = true;
        state.winner = left.length === 1 ? left[0].id : -1;
        log('end', state.winner);
      }
      return { ...frame(), fx };
    }
    return { state, tick, frame };
  }
  const api = {
    W,
    H,
    FPS,
    zoneAt,
    outside,
    reloadLabel,
    generateStation: (seed, level) => Station.generate(seed, random, level),
    create,
    ...(replayOnly ? {} : { pilots }),
    skills,
    clamp,
    random,
    dist,
    rules,
    reflectionAngle,
    shotReflectionAngle,
  };
  if (typeof module !== 'undefined')
    module.exports = replayOnly
      ? api
      : {
          ...api,
          traceLaser,
          reflectionSource: [surface, reflect, clipRock, clipWall, shotReflectionAngle].join('\n'),
        };
  else root.Sky = api;
})(globalThis);
