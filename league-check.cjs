'use strict';
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { createServer, validate, sourceOf, settle, rankBoard } = require('./server.cjs'),
  Sky = require('./engine.js'),
  Strategy = require('./strategy.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sky-players-test-'));
const doc = fs.readFileSync(path.join(__dirname, 'RULES.md'), 'utf8');
const snippet = doc.split('```js\n')[1].split('\n```')[0];
async function main() {
  let now = Date.now();
  const server = createServer({ dir, clock: () => now });
  await new Promise((r) => server.listen(process.argv.includes('--demo') ? 8791 : 0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  if (process.argv.includes('--demo')) {
    console.log('isolated UI test', origin);
    if (process.argv.includes('--fast'))
      setInterval(() => {
        now += 180000;
        server.checkSchedule();
      }, 18000);
    return;
  }
  const send = (key, data = {}, o = origin) =>
    fetch(origin + '/api/' + key, {
      method: 'POST',
      headers: { origin: o, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  const post = async (key, data) => {
    const res = await send(key, data);
    const s = await res.text();
    assert.ok(res.ok, s);
    return JSON.parse(s);
  };
  try {
    assert.ok(!(await send('state', {}, 'http://other')).ok);
    assert.ok(!(await fetch(origin + '/server.cjs')).ok);
    assert.equal((await send('config', {})).status, 404);
    assert.equal((await send('generate', {})).status, 404);
    const minimal = 'function decide(s){return {turn:0}}//';
    const oneLine = minimal + '航'.repeat(12000 - minimal.length);
    assert.equal(Strategy.size('a\r\n飞🚀'), 4);
    assert.equal((await post('test', { code: oneLine })).size, 12000);
    assert.equal((await post('test', { code: minimal + '\n'.repeat(340) })).size, minimal.length + 340);
    assert.equal((await send('test', { code: oneLine + 'x' })).status, 400);
    await validate([sourceOf(snippet)]);
    for (const s of Strategy.examples) await validate([s.code]);
    for (const [code, match] of [
      ['function decide(){return {turn:0}}', /入口/],
      ['async function decide(s){return {turn:0}}', /入口/],
      ['function decide(s){return {turn:NaN}}', /turn/],
      ['function decide(s){return {turn:0,fire:1}}', /fire/],
      ['function decide(s){return {turn:0,shoot:true}}', /未知字段/],
      ['function decide(s){return process.env}', /异常/],
      ['function decide(s){while(true){}}', /超时/],
      ['function decide(s){return {turn:0,bank:{rock:1}}}', /bank/],
    ])
      await assert.rejects(() => validate([code]), match);
    await validate([
      'function decide(s){const a=shotReflectionAngle({x:300,y:180,r:30,hp:3},{x:400,y:180},Math.PI); if(Math.abs(a)>0.00001||!Number.isFinite(s.rocks[0].vx))throw Error();return {turn:a,fire:true,bank:{rock:s.rocks[0].id,target:s.enemies[0].id}}}',
    ]);
    const input = { name: 'astra-6.3', provider: '自研', code: Strategy.examples[0].code };
    for (const entry of [
      { ...input, provider: '' },
      { ...input, name: '<button>' },
      { ...input, code: oneLine + '1' },
    ])
      assert.ok(!(await send('submit', entry)).ok);
    const a = await post('submit', input),
      b = await post('submit', { ...input, name: '飞行员', provider: '星际部' });
    assert.ok(!(await send('submit', input)).ok);
    const next = await post('submit', {
      ...input,
      key: a.key,
      base: 1,
      code: input.code.replace('angle*3', 'angle*3.1'),
    });
    assert.equal(next.v, 2);
    assert.equal((await post('code', a)).code, input.code);
    assert.notEqual(next.key, a.key);
    assert.equal((await post('state')).fighters.length, 3);
    assert.equal((await send('match', {})).status, 404);
    assert.equal((await send('trial', {})).status, 404);
    const make = (i) => post('submit', { ...input, name: '测试飞行员' + i });
    for (let i = 4; i <= 5; i++) await make(i);
    now += 180000;
    server.checkSchedule();
    const ladder = {
      fighters: Array.from({ length: 11 }, (_, i) => ({
        key: 't' + i,
        games: 1,
        wins: 20 - i,
        losses: 0,
        survival: 100,
        since: 0,
      })),
    };
    const second = ladder.fighters[1];
    assert.equal(rankBoard(ladder).length, 10);
    second.losses = 3;
    second.wins = 20;
    assert.deepEqual(
      rankBoard(ladder)
        .slice(0, 3)
        .map((x) => x.rank),
      [1, 1, 3],
    );
    assert.ok(rankBoard(ladder)[1].ended);
    const idle = await post('schedule');
    assert.ok(!idle.current);
    assert.equal(idle.next, 1);
    assert.equal(idle.nextAt - now, 180000);
    await make(6);
    await make(7);
    const q = await post('schedule');
    assert.equal(q.queue[6].round, 2);
    assert.equal(q.queue[5].round, 1);
    assert.equal(q.queue[0].name, 'astra-6.3-v1');
    assert.equal(q.queue[2].name, 'astra-6.3-v2');
    now += 180000;
    const start = performance.now();
    server.checkSchedule();
    const running = await post('schedule');
    assert.equal(running.current.round, 1);
    assert.equal(running.current.team.length, 6);
    assert.equal(running.queue[0].position, 1);
    assert.equal(running.queue[0].round, 2);
    const res = await send('watch', { round: 1 });
    assert.ok(res.ok);
    let remainder = '',
      frames = 0,
      last,
      record,
      events = [];
    for await (const block of res.body) {
      const rows = (remainder + Buffer.from(block).toString()).split('\n');
      remainder = rows.pop();
      for (const line of rows) {
        const msg = JSON.parse(line);
        assert.ok(!msg.error, msg.error);
        if (msg.saved) {
          record = msg.saved;
          continue;
        }
        if (msg.init) {
          assert.equal(msg.cfg.team[0].name, 'astra-6.3-v1');
          assert.equal(msg.cfg.team[0].provider, '自研');
        }
        assert.equal(msg.frame.t, frames++);
        last = msg.frame;
        events.push(...msg.events);
      }
    }
    assert.ok(last.done && record);
    assert.ok(performance.now() - start >= last.t * 25 - 50);
    assert.ok(last.t > 10 && !events.some((e) => e.type === 'fault'));
    const r = await post('replay', { id: record }),
      g = Sky.create(r.cfg);
    for (const input of r.inputs) g.tick(input);
    assert.deepEqual(g.state.events, events);
    assert.equal(g.state.winner, last.winner);
    assert.deepEqual(g.state.planes, last.planes);
    assert.equal((await post('state')).matches.length, 1);
    now += 12000;
    const done = await post('schedule');
    assert.equal(done.top.length, 6);
    assert.ok(!done.hall && done.top.every((f) => !('boardMs' in f)));
    assert.equal(done.next, 2);
    assert.equal(done.current, null);
    assert.equal(done.queue[0].name, '测试飞行员7-v1');
    assert.equal(done.queue.length, 7);
    const v3 = await post('submit', {
      ...input,
      key: a.key,
      base: 2,
      code: input.code.replace('angle*3', 'angle*2.5'),
    });
    const advanced = await post('schedule');
    assert.equal(advanced.queue.at(-1).key, v3.key);
    assert.equal(advanced.queue.at(-1).name, 'astra-6.3-v3');
    assert.equal(advanced.queue.at(-1).games, 0);
    assert.ok(!advanced.top.find((x) => x.key === v3.key));
    for (const entrant of [a, next]) {
      assert.equal(advanced.queue.find((x) => x.key === entrant.key).games, 1);
      assert.ok(advanced.top.find((x) => x.key === entrant.key));
    }
    assert.ok(!(await send('submit', { ...input, key: a.key, base: 3 })).ok);
    const keys = [1, 2, 3, 4, 5, 6],
      unit = { fighters: keys.map((key) => ({ key })), queue: keys.slice() };
    for (const win of [0, 1, -1, 2, 0]) settle(unit, keys, win);
    assert.deepEqual(unit.queue, [1]);
    assert.equal(unit.fighters[0].wins, 2);
    assert.equal(unit.fighters[0].losses, 2);
    assert.equal(unit.fighters[2].losses, 3);
    console.log(
      'PASS · 12000/12001, Unicode, multi/single line, interface, rules example, isolation, v1/v2, live & replay',
      last.t,
      'ticks',
    );
  } finally {
    server.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
