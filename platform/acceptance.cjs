'use strict';
// Isolated, repeatable HTTP acceptance run. No access to the live data path.
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const { openStore } = require('./storage.cjs'),
  { createApp } = require('./server.cjs');
const { examples } = require('../strategy.js'),
  Sky = require('../engine.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sky-accept-'));
const store = openStore(path.join(dir, 'sky.db'));
const origin = 'http://127.0.0.1:18791';
const server = createApp({ store, origin, env: {} });
function account(nick) {
  const id = store.login('fixture:' + nick, nick);
  const session = randomUUID();
  store.run(
    'INSERT INTO sessions VALUES(?,?,?)',
    createHash('sha256').update(session).digest('base64url'),
    id,
    Date.now() + 3600000,
  );
  return {
    id,
    async post(api, data = {}, status = 200) {
      const r = await fetch(origin + '/api/' + api, {
        method: 'POST',
        headers: { origin, 'Content-Type': 'application/json', Cookie: 'session=' + session },
        body: JSON.stringify(data),
      });
      const body = await r.json();
      assert.equal(r.status, status, body.error);
      return body;
    },
  };
}
async function main() {
  await new Promise((resolve) => server.listen(18791, '127.0.0.1', resolve));
  console.log('Acceptance DB', dir);
  try {
    const count = require('./seeds.cjs').filter((s) => s.code).length;
    assert.equal(store.roster().length, count);
    const users = ['云舟', '林澈', '若岚'].map(account);
    const seedInputs = require('./seeds.cjs').filter((s) => s.code);
    for (const s of seedInputs) await users[0].post('test', { ...s, provider: '自研' });
    for (const [i, user] of users.entries()) {
      const form = {
        name: ['掠影', '彗尾', '巡星'][i],
        provider: ['自研', 'OpenAI', '火山引擎'][i],
        code: examples[i + 1].code,
        revision: 1,
      };
      await user.post('save', form);
      const result = await user.post('mine');
      assert.equal(result.current.name, form.name);
      assert.equal(result.versions.length, 2);
      assert.equal((await user.post('mine', { revision: 1 })).current.code, examples[0].code);
    }
    const test = await users[0].post('free', {
      revision: 2,
      opponents: store
        .roster()
        .filter((p) => p.bot)
        .map((p) => p.id),
    });
    assert.equal(test.cfg.team.length, count + 1);
    assert.equal(store.latest().length, 0);
    let replayed = 0;
    const counters = Object.fromEntries(store.roster().map((p) => [p.id, [0, 0, 0]]));
    for (let i = 1; i <= 8; i++)
      for (const u of users) {
        const payload = { revision: 2, nonce: randomUUID() };
        const m = await u.post('rank', payload);
        assert.equal(m.round, (i - 1) * 3 + users.indexOf(u) + 1);
        assert.equal((await u.post('rank', payload)).round, m.round);
        const r = await u.post('replay', { round: m.round });
        const g = Sky.create(r.cfg);
        for (const input of r.inputs) g.tick(input);
        assert.equal(g.state.winner, r.winner);
        assert.equal(g.state.t, r.length);
        assert(g.state.done);
        assert(!g.state.events.some((e) => e.type === 'fault'), 'strategy fault');
        assert.equal(new Set(r.cfg.team.map((p) => p.key)).size, 6);
        assert.equal(r.cfg.team[0].key, u.id);
        r.cfg.team.forEach((p, j) => counters[p.key][r.winner < 0 ? 1 : r.winner === j ? 0 : 2]++);
        replayed++;
        const s = await u.post('state');
        assert.equal(s.me.quota.left, 8 - i);
        assert(!JSON.stringify(s.players).includes('"code"'));
        console.log('round', m.round, 'tickets', s.me.quota.left, 'seconds', r.length / 40);
      }
    for (const u of users) await u.post('rank', { revision: 2, nonce: randomUUID() }, 409);
    for (const p of store.roster()) assert.deepEqual([p.wins, p.draws, p.losses], counters[p.id]);
    assert.deepEqual(
      store.latest().map((r) => r.round),
      [24, 23, 22, 21, 20, 19, 18, 17, 16, 15],
    );
    console.table(
      store.roster().map(({ name, wins, draws, losses }) => ({ name, wins, draws, losses })),
    );
    assert.equal(store.get('SELECT count(*) n FROM seats').n, 144);
    store.run('DELETE FROM sessions');
    console.log(
      'PASS',
      replayed,
      `ranked replays, 144 seat results, ${count} seeds, 3 accounts, ${count + 1}-plane free match.`,
    );
  } finally {
    server.close();
    store.db.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
