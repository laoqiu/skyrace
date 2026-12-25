'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Sky = require('./engine.js');
const { connected, spawnPoints } = require('./station.js');
const stop = { turn: 0, move: { x: 0, y: 0 } };
const tick = (game, cmd = stop) => game.tick({ commands: [cmd, stop] });
const duel = (seed = 42, loot = true) =>
  Sky.create({ team: Sky.pilots.slice(0, 2), seed, loot, competition: true });
const inside = (p, w, pad) =>
  p.x > w.x - pad && p.x < w.x + w.width + pad && p.y > w.y - pad && p.y < w.y + w.height + pad;

test('seeded station budgets, half-turn symmetry, clearance and contraction after wall removal', () => {
  const levels = new Set();
  const positions = spawnPoints(16);
  for (const level of ['open', 'balanced', 'dense']) {
    const counts = { open: [10, 8, 4], balanced: [22, 14, 4], dense: [26, 16, 2] };
    for (let seed = 0; seed < 25; seed++) {
      const map = Sky.generateStation(seed, level);
      const { walls, complexity } = map;
      assert.deepEqual(map, Sky.generateStation(seed, level));
      const single = walls.filter(
        (w) =>
          !walls.some(
            (q) =>
              w !== q &&
              q.x <= w.x + w.width &&
              q.y <= w.y + w.height &&
              w.x <= q.x + q.width &&
              w.y <= q.y + q.height,
          ),
      );
      assert.deepEqual([complexity, walls.length, single.length], counts[level]);
      for (const w of walls) {
        assert.equal(Math.min(w.width, w.height), 20);
        assert(!positions.some((p) => inside(p, w, 40)));
        assert(
          walls.some(
            (q) =>
              q.x === 1200 - w.x - w.width &&
              q.y === 760 - w.y - w.height &&
              q.hp === w.hp &&
              q.width === w.width &&
              q.height === w.height,
          ),
        );
      }
      const panels = walls.filter((w) => w.hp);
      for (let mask = 0; mask < 1 << panels.length; mask++)
        assert(connected(walls.filter((w) => !w.hp || (mask >> panels.indexOf(w)) & 1)));
      levels.add(Sky.generateStation(seed).level);
    }
  }
  assert.equal(levels.size, 3);
  assert(!connected([{ x: 400, y: 20, width: 20, height: 720 }]));
});

test('fixed diagonal duel seats and stable multiplayer seat sets', () => {
  for (let i = 2; i <= 16; i++) {
    const coords = (rot) =>
      spawnPoints(i, rot)
        .map((p) => [p.x, p.y].join(','))
        .sort();
    assert.equal(new Set(coords(0)).size, i);
    assert.deepEqual(coords(i - 1), coords(0));
  }
  for (const seed of [5, 230, 8888]) {
    const g = duel(seed);
    assert.deepEqual(
      g.state.planes.map((p) => [p.x, p.y]),
      [
        [72, 72],
        [1128, 688],
      ],
    );
    assert.deepEqual(g.state.rocks, []);
  }
});

test('pickups spawn independently of destruction, expire, and stay off ships and walls', () => {
  const g = duel();
  const first = g.state.drops[0];
  assert.equal(first.end, 640);
  for (let n = 1; n <= 800; n++) {
    const f = tick(g);
    assert.equal(f.drops.length, Math.min(4, 1 + Math.floor(n / 160)));
    for (const d of f.drops) {
      assert(d.end > n);
      assert(!f.walls.some((w) => inside(d, w, 36)));
      assert(!f.planes.some((p) => Sky.dist(d, p) < 90));
    }
  }
  assert(!g.state.drops.includes(first));
});

test('hover, lateral thrust, slide and escape at a stationary wall without rotating the nose', () => {
  const g = duel(),
    p = g.state.planes[0];
  Object.assign(p, { x: 470, y: 320, a: Math.PI / 2 });
  g.state.walls = [{ x: 500, y: 220, width: 20, height: 220, hp: null }];
  for (let i = 0; i < 10; i++) tick(g, { turn: 0, move: { x: 1, y: 0 } });
  assert.equal(p.x, 476);
  assert(p.blockedTicks > 0);
  tick(g);
  assert(!p.blocked);
  assert.equal(p.blockedTicks, 0);
  for (let i = 0; i < 20; i++) tick(g, { turn: 0, move: { x: 1, y: 1 } });
  assert.equal(p.x, 476);
  assert(p.y > 320);
  assert.equal(p.a, Math.PI / 2);
  tick(g, { turn: 0, move: { x: -1, y: 0 } });
  assert(p.x < 476);
  for (let i = 0; i < 20; i++) tick(g);
  const x = p.x,
    y = p.y;
  tick(g, { ...stop, turn: 1 });
  assert(p.a > Math.PI / 2);
  assert.equal(p.x, x);
  assert.equal(p.y, y);
});

test('first wall wins, armor reflects and third hit opens a passage without spawning loot', () => {
  const g = duel(2, false),
    p = g.state.planes[0];
  const panel = { x: 500, y: 200, width: 20, height: 220, type: 'panel', hp: 3, id: 2 };
  g.state.walls = [{ ...panel, x: 700, id: 1, type: 'armor', hp: null }, panel];
  const initial = g.frame();
  for (let i = 0; i < 3; i++) {
    g.state.balls = [
      { id: i, x: 490, y: 310, vx: 420, vy: 0, owner: 0, bounce: 0, end: 50, damage: 16 },
    ];
    const f = tick(g);
    if (i < 2) assert.equal(f.balls[0].vx, -420);
    else assert.equal(f.balls.length, 0);
  }
  assert.equal(initial.walls[1].hp, 3);
  assert.equal(g.state.walls.length, 1);
  assert.equal(p.panels, 1);
  assert.equal(g.state.drops.length, 0);
  Object.assign(p, { x: 470, y: 300, a: 0 });
  for (let i = 0; i < 35; i++) tick(g, { turn: 0, move: { x: 1, y: 0 } });
  assert(p.x > 544);
  const armor = g.state.walls[0];
  assert.equal(Sky.shotReflectionAngle(armor, p, 0), Math.PI);
  assert.equal(Sky.shotReflectionAngle({ ...armor, hp: 2 }, p, 0, 'laser'), null);
  const beam = Sky.traceLaser(p, [p], [], [armor]);
  assert.equal(beam.target, p);
  assert.equal(beam.bounces, 1);
  assert.equal(beam.points[2], 700);
});

test('bullet and spread impacts start at opposite panel edges without changing past frames', () => {
  const g = duel(3, false);
  g.state.walls = [{ x: 500, y: 220, width: 20, height: 160, type: 'panel', hp: 3, id: 1 }];
  const intact = g.frame();
  const shot = { x: 490, y: 270, vx: 420, vy: 0, owner: 0, bounce: 0, end: 40, damage: 16 };
  g.state.balls = [{ ...shot }];
  const first = tick(g);
  g.state.balls = [{ ...shot, x: 530, y: 340, vx: -420, spread: true }];
  const second = tick(g);
  assert.equal(intact.walls[0].impacts, undefined);
  assert.deepEqual(first.walls[0].impacts, [{ x: 0, y: 50 }]);
  assert.deepEqual(second.walls[0].impacts, [
    { x: 0, y: 50 },
    { x: 20, y: 120 },
  ]);
  assert.equal(second.walls[0].hp, 1);
});

test('reflected laser keeps the panel contact, not the previous bounce or final beam point', () => {
  const g = duel(5, false);
  Object.assign(g.state.planes[0], { x: 300, y: 100, a: -Math.PI / 4, item: 'laser' });
  g.state.walls = [{ x: 500, y: 190, width: 180, height: 20, hp: 3, type: 'panel', id: 1 }];
  const frame = tick(g, { ...stop, use: true });
  assert.equal(frame.walls[0].hp, 1);
  assert.deepEqual(frame.walls[0].impacts, [{ x: 90, y: 0 }]);
});

test('station strategy API exposes walls, validates movement and accepts bank markers', async () => {
  const { simulate } = require('./platform/rules.cjs');
  await simulate([
    'function decide(s){if(!s.walls.length||s.rocks.length||s.me.vx!==0||s.me.blocked)throw Error();return {turn:1,move:{x:0,y:0},task:"悬停",bank:{wall:s.walls[0].id,target:1}}}',
  ]);
  await assert.rejects(simulate(['function decide(s){return {turn:0,move:{x:NaN,y:0}}}']), /move/);
});
