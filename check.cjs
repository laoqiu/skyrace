// node check.cjs — offline regression and six-pilot match survey.
const assert = require('node:assert/strict');
const { create, pilots, dist, FPS, reflectionAngle, rules } = require('./engine.js');
const config = {
  ruleset: 10,
  team: pilots.slice(0, 6),
  loot: true,
  obstacles: 8,
  rotation: 0,
  seed: 42,
};
const close = (v, expected) => assert.ok(Math.abs(v - expected) < 1e-7, v + ' != ' + expected);
const angleDiff = (x, y) => Math.atan2(Math.sin(x - y), Math.cos(x - y));
// Ship-to-ship contacts resolve simultaneously, regardless of previous impact locks.
for (const [xs, dead] of [
  [[0, 24], 0],
  [[0, 23], 2],
  [[0, 20, 42], 3],
  [[0, 20, 60], 2],
]) {
  const g = create({ ...config, competition: true, obstacles: 0, team: pilots.slice(0, xs.length) });
  g.state.planes.forEach((p, i) => Object.assign(p, { x: 400 + xs[i], y: 300, a: 0, crash: 8 }));
  const f = g.tick({ commands: xs.map(() => ({ turn: 0 })) });
  assert.equal(f.fx.filter((e) => e.type === 'boom').length, dead);
  assert.equal(f.planes.filter((p) => p.death === 1).length, dead);
  assert.equal(f.winner, dead === 2 && xs.length === 3 ? 2 : -1);
  assert.ok(f.planes.every((p) => !p.kills));
}
// Guard window covers activation through tick +39. Replays keep their original collision law.
for (const [ruleset, shields, expected] of [
  [6, [8, 8], [0, 0]],
  [7, [8, 0], [100, 0]],
  [7, [0, 8], [0, 100]],
  [7, [8, 8], [100, 100]],
  [7, [1, 0], [0, 0]],
  [7, [2, 0], [100, 0]],
  [7, [0, 8, 0], [0, 100, 0]],
]) {
  const g = create({
    ...config,
    competition: true,
    ruleset,
    obstacles: 0,
    team: pilots.slice(0, shields.length),
  });
  g.state.planes.forEach((p, i) =>
    Object.assign(p, { x: 400 + 20 * i, y: 300, a: 0, buffs: { shield: shields[i] } }),
  );
  const f = g.tick({ commands: shields.map(() => ({ turn: 0 })) });
  assert.deepEqual(
    f.planes.map((p) => p.hp),
    expected,
  );
  const alive = expected.filter(Boolean).length;
  assert.equal(f.winner, alive === 1 ? expected.indexOf(100) : -1);
  assert.equal(f.done, alive <= 1);
  assert.equal(g.state.events.filter((e) => e.type === 'guard').length, alive);
  assert.ok(f.planes.every((p) => !p.kills));
}
{
  const g = create({ ...config, competition: true, obstacles: 0, team: pilots.slice(0, 2) });
  g.state.planes.forEach((p, i) => Object.assign(p, { x: 400 + 20 * i, y: 300, a: 0, item: 'shield' }));
  const step = () =>
    g.tick({
      commands: [
        { turn: 0, use: true },
        { turn: 0, use: true },
      ],
    });
  for (let i = 0; i < 40; i++) assert.equal(step().done, false);
  assert.equal(g.state.events.filter((e) => e.type === 'guard').length, 2);
  const f = step();
  assert.equal(f.done, true);
  assert.equal(f.winner, -1);
}
function testArena(ruleset = 10) {
  const game = create({ ...config, ruleset, obstacles: 0, human: true, team: pilots.slice(0, 2) });
  const [p, q] = game.state.planes;
  Object.assign(p, { x: 140, y: 380, a: 0, fireWait: 0 });
  Object.assign(q, { x: 960, y: 310, a: 0, fireWait: 1000 });
  return { game, p, q };
}
function rockAt(big) {
  const q = create(config).state.rocks[big ? 0 : 3];
  Object.assign(q, { bx: 300, by: 380, x: 300, y: 380, travel: 0 });
  return q;
}
{
  const { game, p } = testArena();
  for (let j = 0; j < 4; j++) game.tick({ turn: 1 });
  close(p.omega, 5.2);
  const a = p.a;
  for (let j = 0; j < 4; j++) game.tick();
  close(p.omega, 0);
  close(p.a - a, (3.4 + 1.6) / 40);
  for (let j = 0; j < 4; j++) game.tick({ turn: -1 });
  close(p.omega, -5.2);
  for (let j = 0; j < 8; j++) game.tick({ turn: 1 });
  close(p.omega, 5.2);
}
// A head-on approach stops at the hull. Tangential movement and steering remain available.
for (const [x, y, a] of [
  [24, 380, Math.PI],
  [1176, 380, 0],
  [600, 24, -Math.PI / 2],
  [600, 736, Math.PI / 2],
  [24, 24, -Math.PI * 0.75],
]) {
  const { game, p } = testArena();
  Object.assign(p, { x, y, a });
  for (let i = 0; i < 24; i++) game.tick();
  close(p.x, x);
  close(p.y, y);
  close(p.a, a);
  assert.equal(p.lock + p.crash + p.kickX + p.kickY, 0);
  assert.equal(p.hp, 100);
  game.tick({ turn: 1, fire: true });
  assert.equal(p.shots, 1);
  close(p.omega, 1.8);
}
for (const big of [true, false]) {
  const { game, p } = testArena(),
    rock = rockAt(big);
  game.state.rocks.push(rock);
  const edge = 300 - rock.r - 24;
  Object.assign(p, { x: edge, y: 380, a: 0 });
  for (let i = 0; i < 12; i++) game.tick();
  close(p.x, edge);
  close(p.y, 380);
  rock.travel = 12;
  rock.phase = Math.PI;
  for (let i = 0; i < 18; i++) {
    const f = game.tick();
    assert.ok(dist(p, rock) >= rock.r + 24 - 1e-7);
    assert.ok(!f.fx.some((e) => e.type === 'bump'));
    assert.equal(p.lock + p.crash + p.kickX + p.kickY, 0);
    assert.equal(p.hp, 100);
  }
  game.tick({ turn: 1, fire: true });
  assert.equal(p.shots, 1);
  close(p.omega, 1.8);
}
{
  const { game, p } = testArena();
  Object.assign(p, { x: 24, y: 380, a: Math.PI * 0.75 });
  game.tick();
  close(p.x, 24);
  close(p.y, 380 + 112 / 40 / Math.sqrt(2));
}
for (const sign of [-1, 1]) {
  const { game, p } = testArena(7);
  Object.assign(p, { x: 20.1, a: Math.PI, omega: sign * 5.2, item: 'shield' });
  game.tick({ turn: sign });
  const start = p.a,
    expected = p.impact;
  assert.equal(p.lock, rules.lockTicks);
  for (let i = 0; i < rules.lockTicks; i++) {
    const before = p.a,
      w = p.omega;
    game.tick({ turn: sign, fire: true, use: true });
    assert.ok(Math.abs(p.a - before) <= rules.maxRate / FPS + 1e-9);
    assert.ok(Math.abs(p.omega - w) <= rules.rateStep + 1e-9);
    assert.ok(Math.abs(p.a - start) < Math.PI / 4);
  }
  close(p.a - start, (expected * Math.PI) / 180);
  close(p.omega, 0);
  assert.equal(p.shots, 0);
  assert.equal(p.item, 'shield');
  assert.equal(p.lock, 0);
  game.tick({ fire: true, use: true });
  assert.equal(p.shots, 1);
  assert.equal(p.item, 'shield');
  game.tick();
  game.tick({ use: true });
  assert.equal(p.item, '');
}
for (const big of [true, false]) {
  const original = rockAt(big);
  assert.equal(original.big, big);
  for (let k = 0; k < 72; k++) {
    const a = (k * Math.PI) / 36,
      n = { x: Math.cos(a), y: Math.sin(a) };
    const { game, p } = testArena(),
      q = { ...original };
    game.state.rocks.push(q);
    const center = { x: q.x + n.x * (q.r + 4), y: q.y + n.y * (q.r + 4) };
    const dir = Math.atan2(-n.y, -n.x) + 0.3;
    const origin = { x: center.x - 25 * Math.cos(dir), y: center.y - 25 * Math.sin(dir) };
    const expected = reflectionAngle(q, center, origin);
    close(angleDiff(expected, require('./engine.js').shotReflectionAngle(q, origin, dir)), 0);
    assert.equal(require('./engine.js').shotReflectionAngle(q, origin, dir + Math.PI), null);
    close(angleDiff(expected, reflectionAngle(q, center, dir)), 0);
    close(angleDiff(expected, Math.atan2(n.y, n.x) - 0.3), 0);
    const ball = {
      x: origin.x,
      y: origin.y,
      vx: 420 * Math.cos(dir),
      vy: 420 * Math.sin(dir),
      owner: p.id,
      id: 1,
      end: 160,
      damage: 16,
      bounce: 0,
    };
    game.state.balls = [ball];
    for (let j = 0; j < 3; j++) game.tick();
    assert.equal(ball.bounce, 1);
    close(angleDiff(Math.atan2(ball.vy, ball.vx), expected), 0);
    close(Math.hypot(ball.vx, ball.vy), 420);
    assert.equal(q.hp, big ? null : 2);
  }
  const { game, p, q } = testArena(),
    rock = rockAt(big);
  game.state.rocks.push(rock);
  p.item = 'laser';
  q.x = 416;
  q.y = 380;
  game.tick({ use: true });
  assert.equal(q.hp, 100);
  assert.equal(rock.hp, big ? null : 1);
  for (let j = 0; j < 13; j++) game.tick({ fire: j === 0 });
  assert.equal(game.state.rocks.length, big ? 1 : 0);
  assert.equal(game.state.drops.length, big ? 0 : 1);
  if (!big) {
    assert.equal(p.slots, 2);
    assert.equal(p.reload, FPS - 12);
    close(game.state.drops[0].x, rock.x);
    close(game.state.drops[0].y, rock.y);
  }
}
{
  const { game, p, q } = testArena();
  p.item = 'laser';
  q.x = 335;
  q.y = 380;
  const f = game.tick({ use: true });
  assert.equal(q.hp, 65);
  assert.equal(p.item, '');
  assert.equal(p.slots, 3);
  assert.ok(f.fx.some((e) => e.type === 'laser' && e.owner === p.id));
  assert.ok(f.fx.some((e) => e.type === 'hit' && e.owner === p.id));
}
// Projectile effects retain the shooter's identity when another aircraft is hit.
for (const spread of [false, true]) {
  const { game, p, q } = testArena();
  Object.assign(q, { x: 189, y: 380 });
  if (spread) p.item = 'spread';
  const f = game.tick({ use: spread, fire: !spread });
  const hits = f.fx.filter((e) => e.type === 'hit');
  assert.ok(hits.length && hits.every((e) => e.owner === p.id));
}
{
  const { game, p } = testArena();
  p.item = 'boost';
  game.tick({ use: true });
  close(p.x, 144.2);
  for (let i = 0; i < 119; i++) game.tick();
  assert.ok(p.buffs.boost);
  game.tick();
  assert.ok(!p.buffs.boost);
  p.item = 'rewind';
  p.hp = 33;
  const f = game.tick({ use: true });
  const echo = f.fx.find((e) => e.type === 'echo');
  assert.ok(echo);
  close(echo.x, 173.6);
  for (let i = 0; i < rules.rewindDelay - 1; i++) game.tick();
  const arrived = game.tick({ fire: true });
  assert.ok(arrived.fx.find((e) => e.type === 'rewind'));
  close(p.x, echo.x);
  close(p.y, echo.y);
  assert.equal(p.hp, 33);
  assert.equal(p.shots, 1);
}
{
  const { game, p } = testArena();
  p.item = 'shield';
  game.tick({ use: true });
  for (let i = 0; i < 39; i++) game.tick();
  assert.ok(p.buffs.shield);
  game.tick();
  assert.ok(!p.buffs.shield);
}
{
  const a = create({ ...config, human: true }),
    b = create({ ...config, human: true });
  while (!a.state.done) {
    const cmd = { turn: Math.sin(a.state.t / 20), use: true, fire: true };
    a.tick(cmd);
    b.tick(cmd);
  }
  assert.deepEqual(a.state, b.state);
  const next = create({ ...config, rotation: 1 });
  assert.deepEqual(next.frame().rocks, create(config).frame().rocks);
}
{
  const g = create({ ...config, loot: false });
  g.state.rocks.pop();
  for (let j = 0; j < 160; j++) g.tick();
  assert.ok(g.state.rocks.some((q) => !q.big && q.born === 160));
  while (!g.state.done) g.tick();
  assert.ok(!g.state.events.some((e) => e.type === 'loot' || e.type === 'use'));
}
// Holding E before pickup must never spend the new item, even after a lockout.
for (const kind of Object.keys(require('./engine.js').skills)) {
  const { game, p } = testArena();
  game.state.drops.push({ x: p.x, y: p.y, kind, end: 640 });
  for (let j = 0; j < 125; j++) game.tick({ use: true });
  assert.equal(p.item, kind);
  assert.equal(game.state.events.filter((e) => e.type === 'use').length, 0);
  game.tick();
  const f = game.tick({ use: true, fire: true });
  assert.equal(p.item, '');
  assert.equal(p.shots, 1);
  assert.equal(p.slots, 2);
  assert.equal(p.reload, FPS);
  assert.equal(game.state.events.filter((e) => e.type === 'use').length, 1);
  assert.equal(f.balls.filter((b) => b.owner === 0 && !b.spread).length, 1);
  if (kind === 'spread') {
    const pellets = f.balls.filter((b) => b.spread);
    assert.equal(pellets.length, 5);
    pellets.forEach((b, i) => {
      close(Math.atan2(b.vy, b.vx), ((i - 2) * Math.PI) / 16);
      assert.equal(b.damage, 10);
    });
  }
}
{
  const { game, p } = testArena();
  p.item = 'spread';
  p.reload = 10;
  p.slots = 0;
  for (let i = 0; i < 3; i++)
    game.state.balls.push({
      x: 80,
      y: 150 + i * 60,
      vx: 420,
      vy: 0,
      owner: 0,
      bounce: 0,
      end: 150,
      id: 51 + i,
      damage: 16,
    });
  const f = game.tick({ use: true, fire: true });
  assert.equal(f.balls.length, 8);
  assert.equal(p.slots, 0);
  assert.equal(p.reload, 9);
  assert.equal(p.shots, 0);
  for (let j = 0; j < rules.pelletLife; j++) game.tick();
  assert.ok(!game.state.balls.some((b) => b.spread));
}
// Holding fire cannot restart the first reload or prevent a shot as the next round arrives.
{
  const { game, p } = testArena(),
    fired = [];
  for (let i = 1; i <= 81; i++) {
    const f = game.tick({ fire: true });
    if (f.fx.some((e) => e.type === 'shot' && e.owner === p.id)) fired.push(i);
    if (i === 13) {
      assert.equal(p.slots, 0);
      assert.equal(p.reload, 28);
    }
    if (i === 41) assert.equal(f.balls.filter((b) => b.owner === p.id).length, 4);
  }
  assert.deepEqual(fired, [1, 7, 13, 41, 81]);
}
{
  const { game, p } = testArena();
  for (let i = 1; i <= 121; i++) {
    game.tick({ fire: i <= 13 });
    if (i >= 13) assert.equal(p.slots, Math.floor((i - 1) / FPS));
    if (i === 41 || i === 81) assert.equal(p.reload, FPS);
  }
  assert.equal(p.reload, 0);
  assert.equal(p.slots, 3);
}
{
  const { game, p } = testArena();
  const put = (kind) => game.state.drops.push({ kind, x: p.x, y: p.y, end: 640 });
  put('laser');
  game.tick();
  put('boost');
  put('spread');
  game.tick();
  assert.equal(p.item, 'spread');
  assert.equal(p.items, 3);
  assert.equal(p.pickedAt, 2);
  assert.equal(game.state.drops.length, 0);
  game.tick({ use: true });
  assert.equal(p.volleys, 1);
  assert.equal(p.item, '');
  put('shield');
  game.tick();
  game.tick({ use: true });
  put('boost');
  game.tick();
  assert.ok(p.buffs.shield);
  game.tick({ use: true });
  assert.ok(p.buffs.boost);
  assert.ok(!p.buffs.shield);
  put('laser');
  game.tick();
  put('laser');
  game.tick();
  game.tick({ use: true });
  game.tick();
  game.tick({ use: true });
  assert.deepEqual(
    game.state.events.filter((e) => e.type === 'use').map((e) => e.what),
    ['spread', 'shield', 'boost', 'laser'],
  );
}
const count = 200;
let attempts = 0,
  success = 0;
let total = 0,
  peak = 0,
  past70 = 0,
  draws = 0,
  shattered = 0,
  minGap = Infinity,
  reflections = 0,
  respawns = 0;
const used = new Set();
for (let seed = 1; seed <= count; seed++) {
  const g = create({ ...config, seed });
  const permanent = g.state.rocks.filter((q) => q.big).map((q) => q.id);
  assert.equal(g.state.rocks.length, 8);
  assert.equal(permanent.length, 2);
  assert.equal(g.state.drops.length, 0);
  let prev = g.frame();
  while (!g.state.done) {
    const f = g.tick();
    assert.ok(f.t <= 250 * FPS && f.rocks.length <= 8);
    for (const id of permanent) assert.ok(f.rocks.some((q) => q.id === id && q.hp === null));
    for (const q of f.rocks)
      if (q.born === f.t || f.t === 1) {
        if (q.born) {
          assert.equal(q.born % rules.rockInterval, 0);
          assert.equal(q.big, false);
          respawns++;
        }
        assert.ok(!q.big ? q.r >= 27 && q.r <= 38 && q.hp === 3 : q.r >= 51 && q.r <= 64);
        for (const r of f.rocks)
          if (q !== r) {
            const gap = Math.hypot(q.bx - r.bx, q.by - r.by) - q.travel - r.travel - q.r - r.r;
            minGap = Math.min(minGap, gap);
            assert.ok(gap >= 64);
          }
      }
    for (const p of f.planes) {
      const before = prev.planes[p.id];
      assert.ok(p.slots >= 0 && p.slots <= rules.capacity);
      assert.equal(p.reload === 0, p.slots === rules.capacity);
      if (!before.hp) continue;
      const spent = p.shots - before.shots;
      assert.ok(spent === 0 || (spent === 1 && before.fireWait <= 1));
      assert.equal(p.slots, before.slots + Number(before.reload === 1) - spent);
      assert.equal(
        p.reload,
        p.slots === rules.capacity ? 0 : before.reload > 1 ? before.reload - 1 : FPS,
      );
      assert.equal(p.fireWait, spent ? rules.fireGap : Math.max(0, before.fireWait - 1));
      if (!f.fx.some((e) => e.type === 'rewind' && e.owner === p.id)) {
        const step = Math.abs(p.a - before.a);
        assert.ok(step <= rules.maxRate / FPS + 1e-9);
        peak = Math.max(step, peak);
        assert.ok(Math.abs(p.omega - before.omega) <= rules.rateStep + 1e-9);
      }
      assert.equal(p.lock, 0);
      assert.equal(p.crash, 0);
      assert.ok(p.x >= 24 && p.x <= 1176 && p.y >= 24 && p.y <= 736);
      for (const q of f.rocks) assert.ok(dist(p, q) >= q.r + 24 - 1e-7);
    }
    for (const b of f.balls) {
      assert.ok(b.end > f.t);
      reflections = Math.max(reflections, b.bounce);
    }
    prev = f;
  }
  const { state } = g;
  for (const p of state.planes) {
    attempts += p.bankShots;
    success += p.bankHits;
  }
  for (const hit of state.events.filter((e) => e.type === 'bankHit')) {
    assert.ok(
      state.events.some(
        (e) =>
          e.type === 'bank' &&
          e.what === hit.what &&
          e.target === hit.target &&
          e.t <= hit.t &&
          e.who === hit.who,
      ),
    );
  }
  total += state.t;
  past70 += +(state.t > 70 * FPS);
  draws += +(state.winner < 0);
  for (const e of state.events) {
    assert.notEqual(e.type, 'zone');
    assert.notEqual(e.what, '风暴');
    if (e.type === 'use') {
      used.add(e.what);
      const pickup = state.events
        .filter((v) => v.type === 'loot' && v.who === e.who && v.t < e.t)
        .at(-1);
      assert.equal(pickup.what, e.what);
      assert.ok(e.t - pickup.t >= rules.aiHold);
    }
    if (e.type === 'rock') {
      shattered++;
      assert.ok(e.what);
    }
  }
}
assert.ok(respawns > 0 && reflections > 1 && used.size === 5);
console.log({
  count,
  meanSeconds: total / count / FPS,
  draws,
  past70,
  peakStepDeg: (peak * 180) / Math.PI,
  shattered,
  respawns,
  minGap,
  reflections,
  used,
});
console.log({ attempts, success });
assert.ok(success > 0 && success <= attempts);
const plain = create({ ...config, bank: false });
while (!plain.state.done) plain.tick();
assert.ok(plain.state.planes.every((p) => p.bankShots === 0));
console.log('OK');
