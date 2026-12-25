// A seeded layout is part of the replay format. Coordinates are in arena units.
(function (root) {
  'use strict';
  const width = 1200,
    height = 760,
    half = 10,
    pad = 24;
  const seats = [
    [72, 72],
    [1128, 688],
    [1128, 72],
    [72, 688],
    [600, 72],
    [600, 688],
    [72, 380],
    [1128, 380],
    [336, 72],
    [864, 688],
    [864, 72],
    [336, 688],
    [72, 226],
    [1128, 534],
    [1128, 226],
    [72, 534],
  ];
  function spawnPoints(count, rotation = 0) {
    if (count < 1 || count > seats.length) throw new RangeError('Invalid seat count');
    const slots = count === 3 ? [seats[0], seats[2], seats[5]] : seats;
    return Array.from({ length: count }, (_, i) => {
      const [x, y] = slots[(i + (count === 2 ? 0 : rotation)) % count];
      return { x, y, a: Math.atan2(380 - y, 600 - x) };
    });
  }

  // A path occupies distinct lattice points. Its opposite uses the same footprint
  // under 180 degree rotation. No walls may touch other paths or cut across the core.
  const paths = [[], [], [], []];
  function extend(nodes, mask, axis) {
    const p = nodes.at(-1),
      x = p % 7,
      y = Math.floor(p / 7);
    if (nodes.length > 1) paths[nodes.length - 1].push({ nodes, mask });
    if (nodes.length === 4) return;
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      if (Math.abs(dx) === axis || x + dx < 0 || x + dx > 6 || y + dy < 0 || y + dy > 3) continue;
      if (x === 3 && dy && y + (dy > 0 ? 1 : 0) === 2) continue;
      const next = p + dx + 7 * dy,
        bits = (1 << next) | (1 << (27 - next));
      if (!(mask & bits)) extend([...nodes, next], mask | bits, Math.abs(dx));
    }
  }
  for (let i = 0; i < 14; i++) extend([i], (1 << i) | (1 << (27 - i)), -2);

  // Split free space at every padded wall edge. Each rectangle becomes accessible
  // as soon as a centred, expanding zone touches it. A path that never decreases
  // this threshold in the outward direction remains open throughout contraction.
  function connected(walls) {
    function cuts(k, size, limit) {
      const points = new Set([pad, limit / 2, limit - pad]);
      for (const q of walls) {
        points.add(q[k] - pad);
        points.add(q[k] + q[size] + pad);
      }
      return [...points].sort((a, b) => a - b);
    }
    const xs = cuts('x', 'width', width),
      ys = cuts('y', 'height', height);
    const cols = xs.length - 1,
      rows = ys.length - 1;
    const cost = new Int32Array(cols * rows).fill(-1);
    let free = 0;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        if (
          walls.some(
            (q) =>
              xs[i] < q.x + q.width + pad &&
              xs[i + 1] > q.x - pad &&
              ys[j] < q.y + q.height + pad &&
              ys[j + 1] > q.y - pad,
          )
        )
          continue;
        cost[j * cols + i] = Math.max(
          19 * Math.max(xs[i] - 600, 600 - xs[i + 1]),
          30 * Math.max(ys[j] - 380, 380 - ys[j + 1]),
        );
        free++;
      }
    const start = cost.indexOf(0);
    if (start < 0) return false;
    const queue = [start],
      seen = new Set(queue);
    for (const id of queue) {
      const col = id % cols;
      for (const n of [id - cols, id + cols, col ? id - 1 : id, col + 1 < cols ? id + 1 : id]) {
        if (cost[n] >= cost[id] && !seen.has(n)) {
          queue.push(n);
          seen.add(n);
        }
      }
    }
    return free === queue.length;
  }

  // 1 point per segment, 1 per bend and 1 extra for a double bend.
  // Each list describes half the station, longest runs fitted first.
  const budgets = { open: [2, 1, 1], balanced: [3, 2, 1, 1], dense: [3, 2, 2, 1] };
  function generate(seed, random, level) {
    const rng = random(seed ^ 0x329ad18f),
      pick = (a) => a[Math.floor(rng() * a.length)];
    // Mix nearby seeds independently of the placement stream.
    const roll = random(Math.imul(seed ^ 0x34f149, 0x85ebca6b))();
    level ??= roll < 0.25 ? 'open' : roll < 0.75 ? 'balanced' : 'dense';
    const recipe = budgets[level];
    if (!Array.isArray(recipe)) throw new RangeError('Unknown station layout');
    const offset = () => Math.floor(rng() * 21) - 10;
    for (let attempt = 0; attempt < 128; attempt++) {
      const selected = [];
      let used = 0;
      for (const length of recipe) {
        const candidates = paths[length].filter((p) => !(p.mask & used));
        if (!candidates.length) break;
        const chosen = pick(candidates);
        used |= chosen.mask;
        selected.push(chosen.nodes);
      }
      if (selected.length !== recipe.length) continue;
      const a = 150 + offset(),
        b = 300 + offset(),
        c = 450 + offset(),
        d = 152 + offset(),
        e = 304 + offset();
      const xs = [a, b, c, 600, width - c, width - b, width - a],
        ys = [d, e, height - e, height - d];
      const walls = [];
      function pair(x, y, w, h, soft) {
        const material = { type: soft ? 'panel' : 'armor', hp: soft ? 3 : null, width: w, height: h };
        walls.push({ id: walls.length + 1, x, y, ...material });
        walls.push({ id: walls.length + 1, x: width - x - w, y: height - y - h, ...material });
      }
      for (const path of selected) {
        const softIndex = path.length === 2 ? -1 : 1 + Math.floor(rng() * (path.length - 1));
        for (let i = 1; i < path.length; i++) {
          const start = path[i - 1],
            end = path[i];
          const x = xs[start % 7],
            y = ys[Math.floor(start / 7)],
            dx = xs[end % 7] - x,
            dy = ys[Math.floor(end / 7)] - y;
          // The preceding segment owns the square at a shared elbow.
          const left = x + (i > 1 ? Math.sign(dx) * 20 : 0),
            top = y + (i > 1 ? Math.sign(dy) * 20 : 0);
          pair(
            Math.min(left, x + dx) - half,
            Math.min(top, y + dy) - half,
            Math.abs(x + dx - left) + 20,
            Math.abs(y + dy - top) + 20,
            i === softIndex,
          );
        }
      }
      if (connected(walls)) {
        const complexity = 2 * recipe.reduce((s, n) => s + 2 * n - 1 + (n === 3 ? 1 : 0), 0);
        return { level, complexity, walls };
      }
    }
    // Seed 0 is covered for each budget by the map regression suite.
    if (seed !== 0) return generate(0, random, level);
    throw Error('No connected layout');
  }
  const api = { generate, connected, spawnPoints };
  if (typeof module !== 'undefined') module.exports = api;
  else root.SkyStation = api;
})(globalThis);
