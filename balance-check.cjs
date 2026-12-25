// Deterministic experiments with repository examples only. Never load player code or the league database.
'use strict';
const Sky = require('./engine.js'),
  Strategy = require('./strategy.js');
const assert = require('node:assert/strict');
const make = Strategy.examples.map((e) => Function('shotReflectionAngle', e.code + '\nreturn decide'));
const pilot = (i) => make[i](Sky.shotReflectionAngle);
const team = Sky.pilots.slice(0, 6);
const mean = (a) => a.reduce((sum, v) => sum + v, 0) / a.length;
const median = (a) => {
  const b = [...a].sort((x, y) => x - y);
  return (b[(b.length - 1) >> 1] + b[b.length >> 1]) / 2;
};
function duel(distance, mode, ruleset) {
  let hits = 0;
  for (let i = 0; i < 60; i++) {
    const g = Sky.create({ competition: true, seed: 11, team: team.slice(0, 2), obstacles: 0, ruleset });
    const [p, q] = g.state.planes;
    const angle = Math.PI + (i - 29.5) * 0.035;
    Object.assign(p, { x: 340, y: 380, a: Math.asin((Math.sin(angle) * 112) / 420) });
    Object.assign(q, { x: 340 + distance, y: 380, a: angle });
    const decide = pilot(0);
    // Fire one leading shot on tick 1. Isolate the incoming projectile by masking the attacker.
    for (let t = 0; t < 40 && !g.state.done; t++) {
      const cmd =
        mode && t ? decide({ me: q, t, rocks: [], balls: g.state.balls, enemies: [] }) : { turn: 0 };
      g.tick({ commands: [{ turn: 0, fire: t === 0 }, cmd] });
      if (!g.state.balls.length) break;
    }
    hits += p.hits;
  }
  return hits;
}
const table = [140, 160, 180, 200, 220, 260, 320].map((distance) => ({
  distance,
  straight: duel(distance, false, Sky.rules.version),
  evade: duel(distance, true, Sky.rules.version),
}));
console.table(table);
assert.equal(table[3].straight, 60);
assert.ok(table[3].evade < table[3].straight / 2);
const sample = Number(process.argv[2] || 60);
for (const ruleset of [6, Sky.rules.version]) {
  let crashDraws = 0,
    otherDraws = 0,
    guards = 0;
  let shots = 0,
    hits = 0,
    crashed = 0,
    draws = 0,
    timeouts = 0;
  const seconds = [];
  for (let i = 0; i < sample; i++) {
    const seed = [1962643762, 2035714984, 1007219042][i] ?? 491 * i;
    const cfg = { competition: true, team, seed, rotation: i % 3, obstacles: 8, loot: true, ruleset };
    const g = Sky.create(cfg),
      bots = [0, 1, 3, 5, 2, 1].map(pilot);
    while (!g.state.done) {
      const { planes, balls, drops, t, rocks } = g.state;
      const map = rocks.map(({ id, x, y, r, hp, big, phase, travel }) => ({
        id,
        x,
        y,
        r,
        hp,
        big,
        vx: Math.cos(phase + t * 0.009) * travel * 0.36,
        vy: -Math.sin(phase + t * 0.009) * travel * 0.36 * 0.82,
      }));
      const commands = planes.map((p) =>
        p.hp && !p.lock
          ? bots[p.id]({
              t,
              me: p,
              planes,
              enemies: planes.filter((q) => q.hp && q !== p),
              balls,
              drops: [...drops],
              rocks: map,
            })
          : null,
      );
      g.tick({ commands });
    }
    seconds.push(g.state.t / Sky.FPS);
    guards += g.state.events.filter((e) => e.type === 'guard').length;
    if (g.state.winner < 0) {
      draws++;
      if (g.state.planes.some((p) => p.hp)) timeouts++;
      else if (g.state.events.some((e) => e.t === g.state.t && e.type === 'kill' && e.what === '撞机'))
        crashDraws++;
      else otherDraws++;
    }
    crashed += g.state.events.filter((e) => e.what === '撞机').length;
    for (const p of g.state.planes) {
      shots += p.shots;
      hits += p.hits;
    }
  }
  console.log({
    ruleset,
    crashDraws,
    otherDraws,
    guards,
    sample,
    firstThree: seconds.slice(0, 3),
    mean: mean(seconds),
    median: median(seconds),
    draws,
    timeouts,
    crashed,
    shots,
    hits,
    accuracy: hits / shots,
  });
}
