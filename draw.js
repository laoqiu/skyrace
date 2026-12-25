function createArt(air, Sky = globalThis.Sky) {
  const { W, H, FPS, random, clamp } = Sky,
    pi = Math.PI,
    tau = pi * 2;
  const ctx = air.getContext('2d'),
    rng = random(872);
  const stars = Array.from({ length: 250 }, () => [rng() * W, rng() * H, rng() * 1.1, rng() * 0.42]);
  const hues = {
    laser: '#ff565c',
    shield: '#44c8ff',
    rewind: '#b689ff',
    boost: '#ffc242',
    spread: '#30e7bb',
  };
  let c = ctx;
  const circle = (x, y, r, col, l = 0) => {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    if (l) {
      c.lineWidth = l;
      c.strokeStyle = col;
      c.stroke();
    } else {
      c.fillStyle = col;
      c.fill();
    }
  };
  function path(points, color, width = 0) {
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    if (width) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    } else {
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
  }
  function rect(x, y, w, h, r, col) {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function glow(color, size = 12) {
    c.shadowColor = color;
    c.shadowBlur = size;
  }
  // Hand-cut silhouettes in local wall coordinates. Filled polygons keep the
  // rim wide, the bends angular and the tips sharp, even at spectator scale.
  // prettier-ignore
  const fracture = {
    rim: [-7,0, -4,4, -1,4, 2,10, 10,8, 8,13, 18,10, 23,14, 36,10,
          24,12, 19,8, 12,10, 15,5, 5,6, 4,2, 7,0],
    spur: [2,5, -6,9, -6,8, -19,16, -8,11, -9,13, 4,8],
    fork: [17,9, 24,5, 29,6, 44,2, 30,8, 25,7, 20,10],
    split: [10,10, 4,15, -2,15, -6,19, -1,16, 5,17, 13,10],
    end: [0,-6, 4,-3, 8,-4, 14,3, 24,0, 21,4, 44,1,
          18,7, 20,3, 12,7, 7,1, 4,3, 0,7],
    endFork: [12,4, 25,9, 30,7, 45,13, 30,9, 25,12, 12,7],
  };

  function crack(q, length) {
    c.save();
    c.beginPath();
    c.rect(0, 0, length, 20);
    c.clip();
    const severe = q.hp === 1;
    const marks = q.impacts.map(({ x, y }) => (q.width > q.height ? [x, y] : [y, 20 - x]));
    for (const [i, [u, v]] of marks.entries()) {
      const end = u === 0 || u === length;
      const repeat = i && Math.hypot(u - marks[0][0], v - marks[0][1]) < 14;
      const gen = random(q.id * 7919 + u * 503 + v * 61 + i * 97);
      const direction = (u < length / 2 ? 1 : -1) * (repeat && Math.min(u, length - u) > 50 ? -1 : 1);
      const inward = v < 10 ? 1 : -1;
      const pieces = end ? [fracture.end] : [fracture.rim, fracture.spur];
      if (severe) {
        if (end) pieces.push(fracture.endFork);
        else pieces.push(i ? fracture.split : fracture.fork);
      }
      c.save();
      c.translate(u, v);
      c.scale(
        direction * (0.84 + gen() * 0.28),
        inward * (end ? Math.max(v, 20 - v) / 20 : 0.87 + gen() * 0.13),
      );
      // Paint the chipped lip before the dark cuts so forks join seamlessly.
      c.translate(0, 0.85);
      for (const points of pieces) path(points, '#dcdee8');
      c.translate(0, -0.85);
      for (const points of pieces) path(points, '#08090d');
      c.restore();
    }
    c.restore();
  }
  function wall(q, t, mini = false) {
    const soft = q.hp !== null,
      lit = t - q.hitAt < 5;
    const horizontal = q.width > q.height;
    const length = Math.max(q.width, q.height);
    c.save();
    c.translate(q.x + (horizontal ? 0 : q.width), q.y);
    if (!horizontal) c.rotate(Math.PI / 2);
    c.fillStyle = mini ? (soft ? '#aaaab6' : '#65656f') : lit ? '#f9f9fc' : '#a4a4af';
    c.fillRect(0, 0, length, 20);
    if (!mini) {
      c.fillStyle = soft ? '#33343d' : '#83838e';
      c.fillRect(0, 2, length, 16);
      if (soft) {
        c.fillStyle = lit ? '#fff' : '#c4c4cf';
        for (let x = 2; x <= length - 15; x += 12) {
          path([x, 18, x + 9, 2, x + 15, 2, x + 6, 18], c.fillStyle);
        }
        if (q.impacts?.length) crack(q, length);
      } else {
        c.fillStyle = lit ? '#eeeef2' : '#4a4b55';
        const count = Math.floor(length / 18);
        for (let j = 0; j < count; j++) c.fillRect(((j + 0.5) * length) / count - 2, 8, 4, 4);
      }
    }
    c.restore();
  }
  // 外部空间暂时下架。保留陨石纹理、破损和旋转绘制，供旧回放及后续地图扩展复用。
  function rock(q, t) {
    c.save();
    c.translate(q.x, q.y);
    c.rotate(q.phase + t * 0.0007);
    const r = q.r,
      g = c.createLinearGradient(-r, -r, r, r);
    g.addColorStop(0, '#b7b7bb');
    g.addColorStop(0.35, '#74747c');
    g.addColorStop(0.74, '#474850');
    g.addColorStop(1, '#25262b');
    const gen = random(q.id * 7919 + 543);
    const out = Array.from({ length: 18 }, (_, i) => {
      let a = (i * tau) / 18;
      let d = (0.92 + gen() * 0.09) * r;
      return [Math.cos(a) * d, Math.sin(a) * d];
    });
    path(out.flat(), q.flash ? '#ffe0b1' : g);
    path([...out.flat(), ...out[0]], '#a4a4ad', 1.5);
    for (let i = 0; i < 18; i++) {
      const [x, y] = out[i],
        [u, v] = out[(i + 1) % 18],
        k = 0.6 + gen() * 0.3;
      path([x, y, u, v, (x + u) * 0.5 * k, (y + v) * 0.5 * k], gen() > 0.5 ? '#ffffff21' : '#00000025');
    }
    for (const [u, v, s] of [
      [-0.27, -0.21, 0.31],
      [0.38, 0.21, 0.19],
      [-0.27, 0.47, 0.13],
      [0.3, -0.48, 0.1],
      [0.06, 0.16, 0.07],
    ]) {
      circle(r * u, r * v + 2, r * s, '#ffffff40');
      circle(r * u, r * v, r * s, '#212229bb');
      circle(r * u + 1, r * v + 1, r * s * 0.78, '#45444c');
    }
    for (let i = 0; i < q.max - q.hp; i++) {
      c.rotate(2.4);
      path([r, 0, r * 0.66, -3, r * 0.52, 4, r * 0.28, 1], '#17171b', 2.5);
    }
    c.restore();
    if (q.big) return;
    const step = 9;
    for (let i = 0; i < q.max; i++)
      rect(
        q.x - (q.max * step) / 2 + i * step,
        q.y + q.r + 4,
        7,
        3,
        1,
        i < q.hp ? (q.hp === 1 ? '#ff9457' : '#c4c4c9') : '#494951',
      );
  }
  function pickup(k, x, y, t, s = 1, color = hues[k]) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.lineJoin = 'round';
    c.rotate(pi / 4);
    glow(color, 10 + 4 * Math.sin(t / 8));
    rect(-15, -15, 30, 30, 6, color);
    glow(color, 0);
    rect(-13, -13, 26, 26, 5, '#15151c');
    rect(-13, -13, 26, 26, 5, color + '40');
    c.rotate(-pi / 4);
    if (k === 'spread') {
      for (const a of [-0.61, 0, 0.61]) {
        c.save();
        c.translate(0, 7);
        c.rotate(a);
        path([0, -4, 0, -11], '#ffffff', 2);
        circle(0, -14, 2.5, '#ffffff');
        c.restore();
      }
    }
    if (k === 'boost') path([2, -11, -8, 2, -1, 2, -3, 11, 8, -3, 1, -3], '#ffffff');
    if (k === 'shield')
      path([0, -9, 8, -6, 7, 3, 4, 7, 0, 10, -4, 7, -7, 3, -8, -6, 0, -9], '#ffffff', 2.5);
    if (k === 'laser') {
      path([-8, 8, 5, -5], color, 5);
      path([-8, 8, 5, -5], 'white', 2);
      path([5, -12, 7, -7, 12, -5, 7, -3, 5, 2, 3, -3, -2, -5, 3, -7], 'white');
    }
    if (k === 'rewind') {
      c.beginPath();
      c.arc(0, 0, 8, pi * 1.14, pi * 2.85);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 2.5;
      c.stroke();
      path([-9, -9, -9, -1, -1, -3], '#ffffff');
      path([0, -5, 0, 1, 4, 4], 'white', 1.8);
    }
    c.restore();
  }
  const bodyScale = 0.76;
  const hull = [
    29, 0, 18, -5, 9, -6, -6, -23, -13, -24, -9, -9, -15, -9, -21, -13, -24, -12, -19, -5, -21, 0, -19,
    5, -24, 12, -21, 13, -15, 9, -9, 9, -13, 24, -6, 23, 9, 6, 18, 5, 29, 0,
  ];
  function jet(p, col, t, selected) {
    const { x, y, a } = p;
    c.save();
    c.translate(x, y);
    c.scale(bodyScale, bodyScale);
    if (selected) {
      c.setLineDash([8, 6]);
      circle(0, 0, 34, col, 1.6);
      c.setLineDash([]);
    }
    if (p.buffs.shield) {
      glow(col);
      circle(0, 0, 35, col + '35');
      circle(0, 0, 35, col, 3.5);
      circle(0, 0, 35, '#fff9', 1.2);
      glow(col, 0);
    }
    c.rotate(a);
    c.lineJoin = 'round';
    const moving = p.vx !== undefined;
    const forward = moving ? p.vx * Math.cos(a) + p.vy * Math.sin(a) : 112;
    const side = moving ? p.vy * Math.cos(a) - p.vx * Math.sin(a) : 0;
    const heat = (p.buffs.boost ? 2.4 : 1) * clamp(forward / 112, 0, 1);
    if (Math.abs(side) > 5) {
      const k = -Math.sign(side);
      path([-11, 15 * k, -7, (17 + Math.abs(side) * 0.08) * k, -4, 14 * k], col);
    }
    if (forward < -5)
      for (const k of [-1, 1]) path([5, 6 * k, 9 - forward * 0.08, 8 * k, 2, 10 * k], col);
    for (const j of [-5, 5]) {
      glow(col);
      path([-16, j - 3, -22 - (8 + Math.sin(t * 2) * 4) * heat, j, -16, j + 3], col);
      glow(col, 0);
      path([-16, j - 2, heat ? -26 : -22, j, -16, j + 2], '#fffbdc');
    }
    path(hull, '#0a0b10', 5);
    path(hull, '#ffffffe0', 2.4);
    path(hull, p.flash ? 'white' : col);
    for (const k of [-1, 1]) {
      path([4, 7 * k, -10, 13 * k, -9, 10 * k, -16, 7 * k, -17, 5 * k, 10, 4 * k], '#0004');
      path([-6, 16 * k, -11, 17 * k, -12, 21 * k, -4, 20 * k], '#fffe');
      path([13, k * 4, -7, k * 5, -14, k * 3, -6, k * 2], '#fff8');
      path([-8, 5 * k, -19, 5 * k, -19, 8 * k, -10, 8 * k], '#272933');
    }
    path([16, 0, 10, -3, 2, -3, -2, 0, 2, 3, 10, 3], '#141927');
    path([13, 0, 9, -2, 5, -2, 7, 0], '#ccf4ff');
    c.restore();
  }
  // A screen-upright halo follows the nose. At the edge swing to the nearest clear side.
  function stunAnchor(p, occupied) {
    let best,
      score = Infinity;
    for (const offset of [0, 0.66, -0.66, 1.25, -1.25, 1.9, -1.9, pi]) {
      const a = p.a + offset;
      const x = p.x + 34 * Math.cos(a),
        y = p.y + 34 * Math.sin(a);
      if (x < 26 || x > W - 26 || y < 21 || y > H - 21) continue;
      let cost = Math.abs(offset);
      if (x < 219 && y < 77) cost += 4;
      for (const [u, v] of occupied)
        if ((u !== p.x || v !== p.y) && Math.abs(x - u) < 42 && Math.abs(y - v) < 34) cost += 3;
      if (cost < score) {
        best = { x, y, lock: p.lock };
        score = cost;
      }
      if (!cost) break;
    }
    return best || { x: clamp(p.x, 26, W - 26), y: clamp(p.y - 40, 21, H - 21), lock: p.lock };
  }
  function stun({ x, y, lock }) {
    const phase = ((Sky.rules.lockTicks - lock) * tau) / 28;
    c.save();
    c.translate(x, y);
    c.scale(0.65, 0.65);
    c.rotate(-0.19);
    c.lineJoin = 'round';
    c.globalAlpha = Math.min(1, 0.42 + lock * 0.25);
    c.beginPath();
    c.ellipse(0, 0, 15.7, 6.7, 0, 0, tau);
    c.lineWidth = 3.6;
    c.strokeStyle = '#130d07db';
    c.stroke();
    c.lineWidth = 1.5;
    c.strokeStyle = '#ffc04e';
    c.stroke();
    for (let i = 0; i < 3; i++) {
      const a = phase + (i * tau) / 3,
        star = [];
      c.save();
      c.translate(15.7 * Math.cos(a), 6.7 * Math.sin(a));
      c.rotate(0.19 + 0.18 * Math.sin(a * 2));
      const r = 6.5 + 0.85 * Math.sin(a);
      for (let j = 0; j <= 10; j++) {
        const angle = (j * pi) / 5 - pi / 2,
          k = j % 2 ? r * 0.48 : r;
        star.push(k * Math.cos(angle), k * Math.sin(angle));
      }
      path(star, '#251703', 2.6);
      glow('#ffae27', 4);
      path(star, '#ffdb58');
      glow('#ffae27', 0);
      circle(-0.6, -0.9, 1.7, '#fff6bc');
      c.restore();
    }
    c.restore();
  }
  // Keep just one visible label per aircraft. Fade in screen time, independent of replay speed.
  const labelStates = new Map(),
    offsets = [-69, 33, -99, 61];
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const fadeOutMs = 70,
    fadeInMs = 90;
  let previousFrames, previousTick;
  function resetLabels() {
    labelStates.clear();
  }
  function label(p, pilot, t, positions, now) {
    c.font = 'bold 14px Consolas, Microsoft YaHei, sans-serif';
    const width = Math.max(64, Math.min(170, Math.ceil(c.measureText(pilot.name).width) + 16));
    const x = clamp(p.x, width / 2 + 5, W - width / 2 - 5);
    const state = labelStates.get(p.id);
    const fits = (offset, gap = 0) => {
      const y = p.y + offset;
      return (
        y > 6 + gap &&
        y < H - 40 - gap &&
        !(y < 69 + gap && x < 225 + gap) &&
        !positions.some(
          ([u, v, h, w = 50]) =>
            Math.abs(x - u) < (width + w) / 2 + gap && Math.abs(y + 13 - v) < h + gap,
        )
      );
    };
    // Only return to a preferred slot once it is clearly free, not at the first pixel of clearance.
    const current = state?.target;
    const keep = state && fits(current);
    const target = offsets.find((d) => fits(d, keep && d !== current ? 6 : 0)) ?? (p.y > 90 ? -69 : 33);
    positions.push([x, p.y + target + 13, 26, width]);

    const pose = state ?? { offset: target, target, alpha: 1, time: now };
    const elapsed = Math.max(0, now - pose.time);
    pose.time = now;
    if (now === null) {
      pose.offset = target;
      pose.alpha = 1;
    } else if (pose.offset !== target) {
      // Change sides only at zero opacity. A reversal resumes from the current opacity.
      const remaining = pose.alpha * fadeOutMs - (pose.target === pose.offset ? 0 : elapsed);
      if (remaining <= 0) {
        pose.offset = target;
        pose.alpha = Math.min(1, -remaining / fadeInMs);
      } else pose.alpha = remaining / fadeOutMs;
    } else pose.alpha = Math.min(1, pose.alpha + elapsed / fadeInMs);
    pose.target = target;
    labelStates.set(p.id, pose);
    const y = p.y + pose.offset;
    c.save();
    c.globalAlpha = pose.alpha * pose.alpha * (3 - 2 * pose.alpha);
    const color = pilot.color;
    rect(x - width / 2, y, width, 40, 5, '#09090de0');
    c.textAlign = 'center';
    c.fillStyle = color;
    c.font = 'bold 14px Consolas, Microsoft YaHei, sans-serif';
    c.fillText(pilot.name, x, y + 15, width - 8);
    rect(x - 27, y + 20, 54, 3.6, 2, '#4a4850');
    rect(x - 27, y + 20, 0.54 * p.hp, 3.6, 2, color);
    if (p.item)
      pickup(p.item, x + (x + width / 2 + 22 > W ? -1 : 1) * (width / 2 + 10), y + 13, t, 0.54, color);
    if (p.buffs.boost || p.buffs.shield) {
      let k = p.buffs.shield ? 'shield' : 'boost';
      c.fillStyle = color;
      c.font = 'bold 13px Consolas';
      c.fillText(((p.buffs[k] - t) / FPS).toFixed(1), x - width / 2 - 14, y + 14);
    }
    for (let i = 0; i < Sky.rules.capacity; i++)
      circle(x - 20 + i * 8, y + 33, 2.8, i < p.slots ? color : '#46454e');
    c.fillStyle = '#eeeeef';
    c.font = 'bold 12px Consolas';
    c.fillText(p.reload ? Sky.reloadLabel(p) : '—', x + 13, y + 37);
    c.restore();
    return pose.alpha < 1 || pose.offset !== target;
  }
  // Echoes are read from frame history so pause, seeking and slow motion are identical.
  function ghost(p, alpha, phase, col) {
    c.save();
    c.globalAlpha = alpha;
    c.translate(p.x, p.y);
    c.rotate(p.a);
    c.scale(bodyScale, bodyScale);
    glow(col, 12);
    c.lineJoin = 'round';
    path(hull, col + '80');
    path(hull, col, 2.6);
    path(hull, '#fff9', 1);
    path([-17, 0, 20, 0], '#fffc', 1.4);
    path([8, -4, 0, -3, -3, 0, 0, 3, 8, 4, 13, 0], '#fffc');
    c.setLineDash([12, 7]);
    c.lineDashOffset = -phase * 25;
    circle(0, 0, 31 + phase * 7, col, 2);
    c.restore();
  }
  function recall(e, age, frames, col) {
    if (e.type === 'echo') {
      if (age < Sky.rules.rewindDelay && frames[e.t + age].planes[e.owner].hp)
        ghost(e, 0.45 + (0.45 * age) / Sky.rules.rewindDelay, 1 - age / Sky.rules.rewindDelay, col);
      return;
    }
    if (age >= Sky.rules.echoFade) return;
    const fade = 1 - age / Sky.rules.echoFade;
    const first = e.t - 3 * FPS,
      trail = [];
    for (let i = first; i < e.t; i++) trail.push(frames[i].planes[e.owner]);
    c.save();
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const pulse = (1 - Math.min(1, age / 16)) * (trail.length - 1);
    // Follow sampled turns, never draw across an earlier teleport.
    c.beginPath();
    for (let i = 0; i < trail.length; i++) {
      const p = trail[i];
      if (!i || trail[i - 1].recallAt === first + i || Sky.dist(p, trail[i - 1]) > 20)
        c.moveTo(p.x, p.y);
      else c.lineTo(p.x, p.y);
    }
    c.globalAlpha = fade;
    glow(col, 12);
    c.strokeStyle = col + 'b0';
    c.lineWidth = 7;
    c.stroke();
    c.strokeStyle = '#fffc';
    c.lineWidth = 1.8;
    c.stroke();
    for (let i = 0; i < trail.length; i += 4) {
      const p = trail[i],
        energy = Math.max(0, 1 - Math.abs(i - pulse) / 21);
      circle(p.x, p.y, 1.5 + energy * 3, energy > 0.1 ? '#fff' : col);
    }
    circle(e.tx, e.ty, 24 + (1 - fade) * 22, col, 2);
    c.restore();
    ghost(e, fade ** 1.4, 1 - fade, col);
  }
  function effect(e, age, col) {
    if (e.type === 'echo' || e.type === 'rewind') return;
    const { x, y, type } = e,
      life = type === 'boom' || type === 'shatter' ? 27 : type === 'shot' || type === 'spread' ? 4 : 13;
    if (age >= life) return;
    c.save();
    c.globalAlpha = 1 - age / life;
    if (type === 'laser') {
      const line = e.points || [x, y, e.tx, e.ty];
      glow(col, 16);
      path(line, col, 8);
      path(line, '#fff', 2.6);
      for (let i = 2; i < line.length - 2; i += 2)
        circle(line[i], line[i + 1], 5 + age * 0.5, '#fff', 2);
      circle(e.tx, e.ty, 11 + age, col, 4);
      circle(e.tx, e.ty, 11 + age, '#fffc', 1.5);
    } else if (['shield', 'boost', 'loot', 'guard'].includes(type)) {
      circle(x, y, 20 + age * 2, col, 3);
    } else {
      const big = life === 27;
      const tint = type === 'shatter' ? '#b8bcc7' : big || type === 'bump' ? '#ff9955' : col;
      glow(tint, 12);
      circle(x, y, (big ? 28 : 8) * (1 - age / life), big || type === 'bump' ? '#ffe3b9' : '#fff');
      if (big) circle(x, y, age * 2.8 + 5, tint, 3);
      const gen = random(e.t * 100 + Math.round(x));
      for (let j = 0; j < (big ? 28 : 8); j++) {
        const a = gen() * tau,
          dx = Math.cos(a),
          dy = Math.sin(a),
          r = (age + 1) * (0.5 + gen() * 3);
        path(
          [x + r * dx, y + r * dy, x + (r + 8) * dx, y + (r + 8) * dy],
          j % 3 ? tint : '#fff',
          big ? 3 : 1.5,
        );
      }
    }
    c.restore();
  }
  function drawZone(zone, mini = false) {
    if (!zone?.stage) return;
    const { left, top, right, bottom, moving, closed } = zone;
    c.save();
    c.fillStyle = mini ? 'rgba(231,86,40,.075)' : 'rgba(218,60,25,.055)';
    c.fillRect(0, 0, W, top);
    c.fillRect(0, bottom, W, H - bottom);
    c.fillRect(0, top, left, bottom - top);
    c.fillRect(right, top, W - right, bottom - top);
    if (!closed) {
      c.strokeStyle = moving ? '#ffab68' : '#fb814abf';
      c.lineWidth = mini ? 4 : 2;
      c.lineCap = 'butt';
      c.setLineDash(mini ? [40, 20] : [28, 14]);
      c.strokeRect(left, top, right - left, bottom - top);
    }
    c.restore();
  }
  function draw(frames, t, team, focus, follow, shake, camera, now = performance.now()) {
    if (frames !== previousFrames || t < previousTick || t - previousTick > 6) resetLabels();
    previousFrames = frames;
    previousTick = t;
    if (reducedMotion?.matches) now = null;
    c = ctx;
    const f = frames[t],
      p = f.planes[focus];
    const zoom = camera?.zoom ?? (follow && p?.hp ? 1.65 : 1);
    const left = camera?.left ?? (zoom > 1 ? clamp(p.x - W / zoom / 2, 0, W - W / zoom) : 0);
    const top = camera?.top ?? (zoom > 1 ? clamp(p.y - H / zoom / 2, 0, H - H / zoom) : 0);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#040405';
    c.fillRect(0, 0, W, H);
    c.scale(zoom, zoom);
    c.translate(-left + shake * Math.sin(t * 3), -top + shake * Math.cos(t * 5));
    c.lineCap = 'round';
    for (const [x, y, r, a] of stars) circle(x, y, r, 'rgba(230,230,255,' + a + ')');
    c.strokeStyle = '#797a82';
    c.lineWidth = 4;
    c.strokeRect(3, 3, W - 6, H - 6);
    for (const x of [0, W])
      for (const y of [0, H])
        path(
          [
            x + (x ? -30 : 30),
            y ? H - 4 : 4,
            x ? W - 4 : 4,
            y ? H - 4 : 4,
            x ? W - 4 : 4,
            y + (y ? -30 : 30),
          ],
          '#c4c4c9',
          5,
        );
    drawZone(f.zone);
    for (const q of f.walls || []) wall(q, t);
    for (const q of f.rocks) rock(q, t);
    for (const d of f.drops) pickup(d.kind, d.x, d.y, t);
    for (let j = Math.max(0, t - Sky.rules.echoFade); j <= t; j++) {
      for (const e of frames[j].fx || [])
        if (e.type === 'echo' || e.type === 'rewind') recall(e, t - j, frames, team[e.owner].color);
    }
    const live = f.planes.filter((p) => p.hp);
    for (const p of live) {
      const col = team[p.id].color;
      for (let j = 1; j <= 25 && j <= t; j++) {
        const a = frames[t - j + 1].planes[p.id],
          b = frames[t - j].planes[p.id];
        if (Sky.dist(a, b) > 20 || b.recallAt === t - j + 1) break;
        c.globalAlpha = (1 - j / 26) * 0.65;
        path([a.x, a.y, b.x, b.y], col, (1 - j / 26) * 7);
      }
      c.globalAlpha = 1;
      jet(p, col, t, focus === p.id);
    }
    for (const b of f.balls) {
      const col = team[b.owner].color;
      // One tapered, translucent flame, oriented with the current velocity.
      c.save();
      c.translate(b.x, b.y);
      c.rotate(Math.atan2(b.vy, b.vx));
      if (b.spread) c.scale(0.85, 0.85);
      const tail = c.createLinearGradient(0, 0, -32, 0);
      tail.addColorStop(0, col);
      tail.addColorStop(0.38, col + '99');
      tail.addColorStop(1, col + '00');
      path([0, -4.1, -32, 0, 0, 4.1], tail);
      path([0, -1.9, -15, 0, 0, 1.9], '#fff9');
      glow(col, 9);
      circle(0, 0, 4.7, col);
      circle(0, 0, 3.1, '#fff');
      c.restore();
    }
    for (let j = Math.max(t - 26, 0); j <= t; j++)
      for (const e of frames[j].fx || []) effect(e, t - j, team[e.owner]?.color);
    const boxes = live.map((p) => [p.x, p.y, 39]),
      halos = [];
    for (const p of live)
      if (p.lock) {
        const h = stunAnchor(p, boxes);
        halos.push(h);
        boxes.push([h.x, h.y - 5, 25, 33]);
      }
    let fading = false;
    for (const p of live) if (label(p, team[p.id], t, boxes, now)) fading = true;
    for (const h of halos) stun(h);
    return fading;
  }
  function trace(canvas, frames, t, team, focus = -1) {
    c = canvas.getContext('2d');
    c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    c.clearRect(0, 0, W, H);
    for (let j = 0; j < 1200; j += 120) path([j, 0, j, H], '#19191d', 2);
    for (let j = 0; j < 760; j += 120) path([0, j, W, j], '#19191d', 2);
    drawZone(frames[t].zone, true);
    for (const q of frames[t].walls || []) wall(q, t, true);
    for (const q of frames[t].rocks) circle(q.x, q.y, q.r, q.big ? '#65656f' : '#43434a');
    for (const p of frames[t].planes) {
      const col = team[p.id].color;
      c.globalAlpha = focus < 0 || focus === p.id ? 1 : 0.25;
      c.beginPath();
      for (let j = 0; j <= t; j += 2) {
        const r = frames[j].planes[p.id];
        if (j > 1 && Sky.dist(r, frames[j - 2].planes[p.id]) > 18) c.moveTo(r.x, r.y);
        else c.lineTo(r.x, r.y);
        if (!r.hp) break;
      }
      c.strokeStyle = col;
      c.lineWidth = focus === p.id ? 8 : 5;
      c.stroke();
      if (p.hp) circle(p.x, p.y, 13, col);
      else {
        path([p.x - 12, p.y - 12, p.x + 12, p.y + 12], col, 6);
        path([p.x - 12, p.y + 12, p.x + 12, p.y - 12], col, 6);
      }
    }
    c.globalAlpha = 1;
    c = ctx;
  }
  return { draw, trace, hues, resetLabels };
}
if (typeof module !== 'undefined') module.exports = createArt;
