'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { generate } = require('./generate.cjs');
const { main, admin } = require('./skyrace.cjs');
const { openStore } = require('../platform/storage.cjs');
const { createApp } = require('../platform/server.cjs');
const { setup } = require('../platform/rules.cjs');
const model = require('../racers/models.json')[0];
test('admin requires an explicit trusted origin before sending any key', () => {
  assert.throws(() => admin({}), /设置管理站点/);
  assert.throws(() => admin({ url: 'http://example.org' }), /HTTPS/);
  assert.throws(() => admin({ url: 'https://example.org/api' }), /管理站点/);
  assert.equal(typeof admin({ url: 'https://example.org' }), 'function');
});

function directory(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skyrace-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const first = 'function decide(s){return {turn:.11}}\n';
const second = 'function decide(s){return {turn:.22}}\n';
test('model output is sandboxed, prior strategy preserved on failure and included on iteration', async (t) => {
  const out = path.join(directory(t), '飞行 策略.js');
  let attempts = 0;
  await generate(model, out, { retries: 1 }, {}, async (id, prompt) => {
    assert.equal(id, model.id);
    assert.match(prompt, /唯一入口/);
    return attempts++ ? '```javascript\n' + first + '```' : 'function decide(s){return null}';
  });
  assert.equal(attempts, 2);
  assert.equal(fs.readFileSync(out, 'utf8'), first);
  await assert.rejects(
    generate(model, out, { retries: 0 }, {}, async () => second),
    /输出已存在/,
  );
  await assert.rejects(
    generate(model, out, { retries: 0, force: true }, {}, async () => 'process.exit(1)'),
  );
  assert.equal(fs.readFileSync(out, 'utf8'), first);
  const feedback = path.join(path.dirname(out), '战报.txt');
  fs.writeFileSync(feedback, '首次撞机 12.2 秒');
  await generate(model, out, { force: true, retries: 0, feedback }, {}, async (id, prompt) => {
    assert.ok(prompt.includes(first));
    assert.ok(prompt.includes('首次撞机 12.2 秒'));
    assert.ok(prompt.includes('12,000'));
    return second;
  });
  assert.equal(fs.readFileSync(out, 'utf8'), second);
});
test('old bots leave the active list and matchmaking, preserving players and replay data', async (t) => {
  const file = path.join(directory(t), 'db');
  const old = openStore(file, [{ name: '旧战机', code: first }]);
  const human = old.login('fixture:1', '访客');
  const retired = old.bots()[0].id;
  const cfg = setup([old.player(human), old.player(retired)]);
  old.settle(human, 'fixture', cfg, { winner: 1, length: 3, stats: [], inputs: [] }, Date.now());
  const record = old.replay(1);
  old.db.close();
  const store = openStore(file);
  try {
    assert.equal(store.activeBot(retired), undefined);
    assert.ok(!store.roster().some((p) => p.id === retired));
    assert.equal(store.player(human).losses, 1);
    assert.deepEqual(store.replay(1), record);
    assert.equal(store.revision(retired, 1).code, first);
    assert.deepEqual(
      store.bots().map((p) => p.name),
      require('../platform/seeds.cjs').map((s) => s.name),
    );
  } finally {
    store.db.close();
  }
});
test('CLI export and update through HTTP, version conflict, demo invalidation, no points', async (t) => {
  const dir = directory(t),
    store = openStore(':memory:');
  const config = { url: 'http://127.0.0.1:18799', BOT_API_KEY: randomUUID() };
  const server = createApp({ store, origin: config.url, env: config });
  await new Promise((resolve) => server.listen(18799, '127.0.0.1', resolve));
  try {
    const demo = async () =>
      (
        await fetch(config.url + '/api/demo', {
          method: 'POST',
          headers: { origin: config.url, 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).json();
    const bot = store.bots()[0],
      out = path.join(dir, 'current.js');
    const a = await demo();
    assert(a.demo);
    assert.equal((await demo()).when, a.when);
    await main(['export', bot.id, out], config);
    assert.equal(fs.readFileSync(out, 'utf8'), bot.code);
    fs.writeFileSync(out, first);
    await main(['update', bot.id, out], config);
    await assert.rejects(main(['update', bot.id, out, '--revision', '1'], config), /版本不一致/);
    await main(['update', bot.id, out], config);
    const b = await demo();
    const idx = b.cfg.team.findIndex((x) => x.key === bot.id);
    assert.equal(b.cfg.team[idx].revision, 2);
    assert.equal(b.inputs[0].commands[idx].turn, 0.11);
    assert.equal(store.latest().length, 0);
    assert.ok(store.bots().every((b) => b.wins + b.draws + b.losses === 0));
  } finally {
    server.close();
    store.db.close();
  }
});

test('model slots use the same revision flow with or without a generation endpoint', async (t) => {
  const dir = directory(t);
  const models = require('../racers/models.json');
  const added = models.filter((m) => ['gemini', 'qwen3.7-plus'].includes(m.id));
  assert.deepEqual(added.map((m) => m.name).sort(), ['Gemini', 'Qwen3.7-Plus']);
  assert(!models.some((m) => m.id === 'qwen3-32b-20250429'));
  for (const m of added) {
    const output = path.join(dir, m.id + '.js');
    await assert.rejects(main([m.id, output], {}), /尚未配置生成接口/);
    assert(!fs.existsSync(output));
  }
  const file = path.join(dir, 'roster.db');
  const old = openStore(file, [
    { name: 'Qwen3', modelId: 'qwen3-32b-20250429', provider: '通义千问', code: null },
  ]);
  const retired = old.bots()[0].id;
  old.db.close();
  const store = openStore(file);
  try {
    assert.equal(store.activeBot(retired), undefined);
    for (const m of added) {
      const row = store.bots().find((b) => b.name === m.name);
      if (m.pending) {
        assert.equal(row.revision, 0);
        assert.equal(row.code, null);
        assert(!store.roster().some((p) => p.id === row.id));
        store.save(row.id, 0, { name: m.name, provider: m.provider, code: first });
        assert.equal(store.player(row.id).revision, 1);
        assert(store.roster().some((p) => p.id === row.id));
        assert.equal(store.revision(row.id, 1).code, first);
        continue;
      }
      assert.equal(row.revision, 1);
      assert(store.roster().some((p) => p.id === row.id));
      assert.equal(
        row.code,
        require('../strategy.js').normalize(
          fs.readFileSync(path.resolve(__dirname, '../racers', m.id + '.js'), 'utf8'),
        ),
      );
    }
  } finally {
    store.db.close();
  }
});
