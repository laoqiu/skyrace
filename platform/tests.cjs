'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { REFILL, quota, setup, simulate, matchOpponents } = require('./rules.cjs');
const { examples } = require('../strategy.js');
const { openStore } = require('./storage.cjs');
const { auth } = require('./auth.cjs');
const { createApp } = require('./server.cjs');
const { randomUUID } = require('node:crypto');
function database(t) {
  const store = openStore(':memory:');
  t.after(() => store.db.close());
  return store;
}
test('visitor defaults persist without replacing saved pilots or OAuth display names', async (t) => {
  const store = database(t);
  const id = store.login('github:visitor', '飞羽');
  const first = store.player(id);
  assert.match(first.name, /^游客-\d{4}$/);
  assert.equal(first.nick, '飞羽');
  store.login('github:visitor', null);
  assert.equal(store.player(id).name, first.name);
  assert.equal(store.player(id).nick, first.nick);
  const data = new Map();
  global.localStorage = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
  t.after(() => {
    delete global.localStorage;
  });
  const guest = await import('../web/src/guest.js');
  const draft = guest.guestDoc().current;
  assert.equal(draft.code, examples[0].code);
  assert.match(draft.name, /^游客-\d{4}$/);
  assert.equal(guest.guestName(), draft.name);
  assert.match(guest.guestId(), /^[A-F0-9]{12}$/);
  assert.equal(guest.guestId(), guest.guestId());
  assert.equal(guest.guestDraft(), null);
  guest.saveGuest({ ...draft, name: '掠海' });
  assert.equal(guest.guestDoc().current.name, '掠海');
});

test('opening roster has unique AI guests, immutable profiles and no admin slots or sessions', (t) => {
  const store = database(t);
  const { profiles, register } = require('./seed-ranked.cjs');
  const list = profiles();
  const official = store.bots().map((b) => b.id);
  const ids = register(store, list);
  assert.deepEqual(register(store, list), ids);
  assert.equal(new Set(ids).size, 12);
  const players = ids.map(store.player);
  assert.equal(new Set(players.map((p) => p.nick)).size, 12);
  assert(players.every((p) => p.name === p.nick));
  assert(players.every((p) => /^游客-\d{4}$/.test(p.nick) && p.simulated && !p.bot && p.revision === 1));
  assert.equal(store.get('SELECT COUNT(*) n FROM sessions').n, 0);
  assert.deepEqual(
    store.bots().map((b) => b.id),
    official,
  );
  assert.throws(() => register(store, [{ ...list[0], code: 'changed' }]), /不同/);
  const updated = { ...list[0], code: examples[0].code };
  store.save(ids[0], 1, { ...updated, name: players[0].name });
  assert.deepEqual(register(store, [updated]), [ids[0]]);
  assert.deepEqual(register(store, list), ids);
  assert.equal(store.player(ids[0]).revision, 2);
  assert.throws(() => register(store, [{ ...updated, provider: '其他' }]), /不同/);
});

test('simulated pilot revisions keep scores and old replay labels use visitor numbers', async (t) => {
  const store = database(t);
  const { profiles, register } = require('./seed-ranked.cjs');
  const ids = register(store, profiles());
  const cfg = setup(ids.slice(0, 6).map((id) => store.player(id)));
  cfg.team[0].name = '旧战机';
  store.settle(ids[0], 'fixture', cfg, { inputs: [], stats: [], winner: 0, length: 0 }, Date.now());
  const snapshot = store.get('SELECT summary FROM matches WHERE round=1').summary;
  const before = ids.map((id) => store.player(id));
  for (const id of ids.slice(0, 3)) {
    const p = store.player(id);
    store.save(id, 1, { name: p.name, provider: p.provider, code: examples[0].code });
  }
  assert.equal(ids.filter((id) => store.player(id).revision === 2).length, 3);
  for (const p of before) assert.deepEqual({ ...store.player(p.id), revision: 1 }, { ...p });
  assert.equal(store.replay(1).cfg.team[0].name, before[0].nick);
  assert.equal(store.latest()[0].cfg.team[0].name, before[0].nick);
  assert.equal(store.get('SELECT summary FROM matches WHERE round=1').summary, snapshot);
});

test('opening checks preserve ranked fault eliminations but reject divergent replay results', () => {
  const { verify } = require('./seed-ranked.cjs');
  const cfg = setup([
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ]);
  const result = {
    inputs: [{ commands: [{ fault: '策略异常或超时' }, { turn: 0 }] }],
    length: 1,
    winner: 1,
  };
  assert.deepEqual(verify(cfg, result), ['A']);
  assert.throws(() => verify(cfg, { ...result, winner: 0 }), /回放校验失败/);
});

test('v10 shrinks proportionally and punishes exposure without changing v9 results', () => {
  const Sky = require('../engine.js');
  const zone = Sky.zoneAt(35 * Sky.FPS);
  assert.equal(zone.left, 100);
  assert.equal(zone.right, 1100);
  assert.equal(zone.top / Sky.H, zone.left / Sky.W);
  assert.equal(Sky.zoneAt(1200).left, 0);
  assert.equal(Sky.zoneAt(1300).left, 50);
  assert.equal(Sky.zoneAt(2400).left, 100);
  assert.equal(Sky.outside({ x: 100, y: 380 }, zone), false);
  assert(Sky.outside({ x: 600, y: 380 }, Sky.zoneAt(185 * Sky.FPS)));
  const create = (ruleset) => {
    const g = Sky.create({ ...setup([{ id: 'a' }, { id: 'b' }]), ruleset, obstacles: 0 });
    const [a, b] = g.state.planes;
    Object.assign(a, { x: 24, y: 24, a: Math.PI });
    Object.assign(b, { x: 1176, y: 736, a: 0 });
    return g;
  };
  const step = (g) => g.tick({ commands: [{ turn: 0 }, { turn: 0 }] });
  const game = create(10);
  const [a, b] = game.state.planes;
  const legacy = create(9);
  for (let i = 0; i < 2800; i++) {
    step(game);
    step(legacy);
  }
  assert.equal(legacy.state.done, true);
  assert.equal(legacy.state.winner, -1);
  assert.equal(legacy.frame().zone, null);
  assert.equal(game.state.done, false);
  assert(a.hp < 100 && a.hp === b.hp);
  while (!game.state.done && game.state.t < 5000) step(game);
  assert.equal(game.state.winner, -1);
  assert.equal(game.state.events.filter((e) => e.type === 'kill' && e.what === '圈外损伤').length, 2);
  const flight = create(10);
  flight.state.t = 1400;
  const p = flight.state.planes[0];
  Object.assign(p, { x: 40, y: 200, a: 0, zoneTicks: 19 });
  p.buffs.shield = 1402;
  step(flight);
  assert(Math.abs(p.x - 41.4) < 1e-8);
  assert.equal(p.hp, 100);
  step(flight);
  assert.equal(p.hp, 99);
  p.x = 600;
  step(flight);
  assert(Math.abs(p.x - 602.8) < 1e-8);
  p.x = 40;
  p.buffs.boost = 1450;
  flight.tick({ commands: [{ turn: 0, brake: true }, { turn: 0 }] });
  assert(Math.abs(p.x - (40 + (168 * 0.5 * 0.68) / 40)) < 1e-8);
});
test('validated strategies see the upcoming zone and current exposure counter', async () => {
  await simulate([
    `function decide(s){
    if (s.zone.stage !== 0 || s.zone.nextAt !== 1200 || s.zone.right !== 1200 ||
        s.zone.bottom !== 760 || s.zone.closed || s.me.zoneTicks !== 0) throw Error();
    return { turn: 0 };
  }`,
  ]);
});
test('3-hour recovery, carry remainder, stop at cap', () => {
  const p = { anchor: 0, tickets: 8 };
  assert.equal(quota(p, REFILL - 1).left, 8);
  assert.equal(quota(p, REFILL).left, 9);
  assert.equal(quota(p, REFILL + 7300).next, REFILL * 2);
  const full = quota(p, REFILL * 24 + 3);
  assert.deepEqual(full, { left: 30, cap: 30, anchor: REFILL * 24 + 3, next: null });
  assert.equal(quota({ tickets: 29, anchor: full.anchor }, REFILL * 25).left, 29);
});
test('immutable snapshots, model pilots, active and passive points, idempotent results', (t) => {
  const s = database(t);
  assert.equal(s.roster().length, require('./seeds.cjs').filter((s) => s.code).length);
  assert(s.roster().length >= 5);
  const id = s.login('github:100', 'test');
  const other = s.login('github:101', 'test');
  const me = s.player(id),
    pool = s.roster(),
    cfg = setup([me, ...matchOpponents(me, pool)]);
  assert.equal(cfg.team[1].key, other);
  const result = { inputs: [], stats: [], winner: 1, length: 8 };
  const a = s.settle(id, 'test', cfg, result, me.anchor + 7);
  assert.equal(s.settle(id, 'test', cfg, result, me.anchor + 8).round, a.round);
  assert.equal(s.player(id).tickets, 7);
  assert.equal(s.player(other).tickets, 8);
  assert.equal(s.player(other).wins, 1);
  assert.equal(s.player(id).losses, 1);
  s.settle(id, 'draw', cfg, { ...result, winner: -1 }, me.anchor + 9);
  assert(cfg.team.every((p) => s.player(p.key).draws === 1));
  const old = s.revision(id, 1);
  s.save(id, 1, { name: '星星', provider: '自研', code: examples[3].code });
  assert.equal(s.replay(a.round).cfg.team[0].name, old.name);
  assert.equal(s.login('github:100', 'new name'), id);
  assert.equal(s.player(id).losses, 1);
  assert.throws(() => s.save(id, 1, old), /刷新/);
  s.save(id, 2, old);
  assert.equal(s.revision(id, 3).code, old.code);
  assert.equal(s.player(id).name, old.name);
});
test('QuickJS rejects malformed calls and interrupts a looping strategy', async () => {
  for (const code of [
    'function decide(s){return {turn:"x"}}',
    'function decide(s){while(true){}}',
    'function decide(s){return process.env}',
  ]) {
    await assert.rejects(simulate([code]));
  }
});
test('OAuth sessions validate state, PKCE and both provider profile shapes using mocked HTTP', async (t) => {
  const s = database(t);
  const origin = 'https://sky.example';
  for (const key of ['google', 'github']) {
    const prefix = key.toUpperCase();
    const a = auth(
      s,
      origin,
      { [prefix + '_CLIENT_ID']: 'test', [prefix + '_CLIENT_SECRET']: 'test' },
      false,
    );
    let location,
      headers = {};
    const res = {
      appendHeader(_, v) {
        const [k, value] = v.split(';')[0].split('=');
        headers[k] = value;
        assert.match(v, /HttpOnly/);
        assert.match(v, /Secure/);
      },
      writeHead(_, args) {
        location = args.Location;
      },
      end() {},
    };
    await a.redirect({}, res, key, null, false);
    const url = new URL(location);
    assert.equal(url.searchParams.get('scope'), key === 'google' ? 'openid email profile' : null);
    assert.equal(url.searchParams.get('redirect_uri'), origin + '/auth/' + key + '/callback');
    assert(!url.searchParams.has('client_secret'));
    const state = url.searchParams.get('state');
    const callback = new URL(origin + '/auth/' + key + '/callback?code=test&state=' + state);
    const req = { headers: { cookie: 'login=' + headers.login } };
    await assert.rejects(a.redirect({ headers: {} }, res, key, callback, true));
    const fetchMock = t.mock.method(global, 'fetch', async (_url, opts) => {
      if (opts.body) {
        assert(opts.body.get('code_verifier'));
        return Response.json({ access_token: 'fake' });
      }
      return Response.json(
        key === 'google'
          ? { sub: 'a', name: '测试甲', picture: 'x', email: 'member@example.com', email_verified: true }
          : { id: 20, login: '测试乙', avatar_url: 'x' },
      );
    });
    await a.redirect(req, res, key, callback, true);
    assert.equal(location, '/create');
    const id = a.session({ headers: { cookie: 'session=' + headers.session } });
    assert.equal(s.player(id).nick, key === 'google' ? '测试甲' : '测试乙');
    await assert.rejects(a.redirect(req, res, key, callback, true));
    const active = { headers: { cookie: 'session=' + headers.session } };
    assert.equal(a.accountHint(active), key === 'google' ? 'm***@example.com' : '');
    assert.equal(a.accountHint({ headers: {} }), '');
    assert.equal(
      s.roster().find((p) => p.id === id).publicEmail,
      key === 'google' ? 'm***@e***.com' : null,
    );
    assert(!JSON.stringify(s.roster()).includes('example.com'));
    assert(!JSON.stringify(s.player(id)).includes('example.com'));
    assert(!JSON.stringify(s.all('SELECT * FROM session_hints')).includes('member@example.com'));
    a.signOut(active, res);
    assert.equal(s.get('SELECT count(*) AS n FROM session_hints').n, 0);
    fetchMock.mock.restore();
  }
});
test('anonymous private endpoints blocked, errors and concurrent requests do not double spend', async (t) => {
  const s = database(t),
    origin = 'http://127.0.0.1:18792';
  let failed = true;
  const server = createApp({
    store: s,
    origin,
    local: true,
    env: {},
    runMatch: async () => {
      if (failed) throw Object.assign(Error('超时'), { status: 400 });
      await new Promise((resolve) => setTimeout(resolve, 70));
      return { winner: 0, inputs: [], length: 10, stats: [] };
    },
  });
  await new Promise((resolve) => server.listen(18792, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  let cookie = '';
  const post = (api, data = {}, source = origin) =>
    fetch(origin + '/api/' + api, {
      method: 'POST',
      headers: { origin: source, 'Content-Type': 'application/json', cookie },
      body: JSON.stringify(data),
    });
  assert.equal((await post('mine')).status, 401);
  assert.equal((await post('local', {}, 'http://bad.example')).status, 403);
  cookie = (await post('local')).headers.get('set-cookie').split(';')[0];
  assert.equal((await post('rank', { nonce: randomUUID(), revision: 1 })).status, 400);
  failed = false;
  const results = await Promise.all(
    [1, 2].map(() => post('rank', { nonce: randomUUID(), revision: 1 })),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await (await post('state')).json()).me.quota.left, 7);
});

test('guest trials never create a player or change rank, claim requires an authenticated save', async (t) => {
  const store = database(t),
    origin = 'http://127.0.0.1:18795';
  const server = createApp({ store, origin, local: true, env: {} });
  await new Promise((resolve) => server.listen(18795, '127.0.0.1', resolve));
  t.after(() => server.close());
  let cookie = '';
  const post = (route, data = {}) =>
    fetch(origin + '/api/' + route, {
      method: 'POST',
      headers: { origin, cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  const before = store.roster();
  const draft = { name: '远航', provider: '自研', code: examples[1].code, revision: 1 };
  for (const route of ['mine', 'rank', 'save']) assert.equal((await post(route, draft)).status, 401);
  assert.equal((await post('test', draft)).status, 200);
  const opponents = [before[0].id];
  assert.equal((await post('free', { opponents })).status, 400);
  assert.equal((await post('free', { opponents, draft: { ...draft, code: '' } })).status, 400);
  const result = await (await post('free', { draft, opponents, guestName: '游客-8712' })).json();
  assert(result.friendly);
  assert.equal(result.cfg.team[0].key, 'guest');
  assert.equal(result.cfg.team[0].name, draft.name);
  assert.equal(result.cfg.team[0].nick, '游客-8712');
  assert.equal(result.cfg.ruleset, 11);
  assert.equal(result.cfg.map, 'station');
  assert.equal(JSON.stringify(result).includes('function plan'), false);
  assert.deepEqual(store.roster(), before);
  assert.equal(store.recentPage().total, 0);
  cookie = (await post('local')).headers.get('set-cookie').split(';')[0];
  const start = (await (await post('state')).json()).me;
  assert.equal((await post('save', draft)).status, 200);
  const { current, versions } = await (await post('mine')).json();
  assert.equal(current.name, draft.name);
  assert.equal(versions.length, 2);
  const me = (await (await post('state')).json()).me;
  assert.equal(me.quota.left, start.quota.left);
  assert.equal(me.wins + me.losses + me.draws, 0);
  assert.equal(store.roster().length, before.length + 1);
});
test('recent match pagination keeps a stable anchor while other matches finish', (t) => {
  const store = database(t);
  assert.deepEqual(store.recentPage().list, []);
  const id = store.login('test:page', 'tester');
  const cfg = setup([
    store.player(id),
    ...store
      .roster()
      .filter((p) => p.bot)
      .slice(0, 5),
  ]);
  function add(n) {
    store.settle(
      id,
      String(n),
      cfg,
      { inputs: [], winner: 1, stats: [], length: 1 },
      Date.now() + n * REFILL,
    );
  }
  for (let i = 1; i <= 24; i++) add(i);
  const first = store.recentPage();
  add(25);
  const second = store.recentPage(2, first.anchor);
  const last = store.recentPage(3, first.anchor);
  assert.equal(first.pages, 3);
  assert.equal(last.list.length, 4);
  assert.equal(store.recentPage().list[0].round, 25);
  assert.deepEqual(
    [...first.list, ...second.list, ...last.list].map((r) => r.round),
    Array.from({ length: 24 }, (_, i) => 24 - i),
  );
  for (const page of [-1, 0, 1.1, '2', 4]) assert.throws(() => store.recentPage(page));
});

test('raw win rate before wins, including draws and rates that round to the same display', (t) => {
  const store = database(t);
  for (const [name, w, d, l] of [
    ['A', 1, 0, 0],
    ['B', 18, 2, 10],
    ['C', 3, 2, 0],
    ['D', 1000, 0, 1001],
    ['E', 2, 1, 1],
  ]) {
    const id = store.login('test:' + name, name);
    store.run('UPDATE players SET wins=?,draws=?,losses=? WHERE id=?', w, d, l, id);
  }
  assert.deepEqual(
    store
      .roster()
      .filter((p) => !p.bot)
      .map((p) => p.nick),
    ['A', 'B', 'C', 'E', 'D'],
  );
});
test('laser has one shared budget and can reflect from walls, corners, and intact asteroids', () => {
  const { traceLaser } = require('../engine.js');
  const fire = (a, targets = [], rocks = []) => {
    const p = { x: 200, y: 250, hp: 100, a };
    return traceLaser(p, [p, ...targets], rocks);
  };
  const far = { x: 1050, y: 250, hp: 100 };
  assert.equal(fire(0, [far]).target, far);
  const bank = { x: 900, y: 500, hp: 100 };
  const banked = fire(Math.atan2(250, 1300), [bank]);
  assert.equal(banked.target, bank);
  assert.equal(banked.bounces, 1);
  const rock = { x: 420, y: 250, big: false, r: 32, hp: 3 };
  const returning = fire(0, [], [rock]);
  assert.equal(returning.target.x, 200);
  assert.equal(returning.bounces, 1);
  assert.equal(rock.hp, 3);
  const broken = fire(0, [], [{ ...rock, hp: 2 }]);
  assert.equal(broken.target, undefined);
  assert.equal(broken.bounces, 0);
  const corner = fire(Math.atan2(-250, -200));
  assert.equal(corner.target.x, 200);
  assert.equal(corner.bounces, 1);
  const long = fire(1.27);
  let length = 0;
  for (let i = 2; i < long.points.length; i += 2)
    length += Math.hypot(long.points[i] - long.points[i - 2], long.points[i + 1] - long.points[i - 1]);
  assert(long.bounces >= 2);
  assert(Math.abs(length - 1680) < 1e-6);
});
test('camera eases during pause, slows playback only in transition, and can reverse mid-zoom', async () => {
  const { flightCamera } = await import('../web/src/camera.js');
  const frame = { planes: [{ x: 370, y: 340, hp: 100 }] };
  const cam = flightCamera();
  assert.equal(cam.view(0, frame, 0).zoom, 1);
  const middle = cam.view(280, frame, 0);
  assert(Math.abs(middle.zoom - 1.325) < 1e-6);
  assert.equal(cam.speed(280), 0.4);
  assert.deepEqual(cam.view(280, frame, -1), middle);
  assert.equal(cam.view(840, frame, -1).zoom, 1);
  assert.equal(cam.speed(840), 1);
  assert.equal(flightCamera(true).view(0, frame, 0).zoom, 1.65);
});

async function botServer(t, store, env, runMatch) {
  const origin = 'http://127.0.0.1:18796';
  const server = createApp({ store, origin, env, runMatch });
  await new Promise((resolve) => server.listen(18796, '127.0.0.1', resolve));
  t.after(() => server.close());
  return (path = '', data, auth = env.BOT_API_KEY, headers = {}) => {
    return fetch(origin + '/api/admin/bots' + path, {
      method: data === undefined ? 'GET' : 'PUT',
      headers: {
        Connection: 'close',
        ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
        'Content-Type': 'application/json; charset=utf-8',
        ...headers,
      },
      body: JSON.stringify(data),
    });
  };
}

test('bot management fails closed without a key', async (t) => {
  const store = database(t);
  const call = await botServer(t, store, {});
  assert.equal((await call('', undefined, randomUUID())).status, 503);
});

test('bot API protects code, validates updates, keeps scores and immutable replays, survives restart', async (t) => {
  const fs = require('node:fs'),
    os = require('node:os'),
    path = require('node:path');
  const { loadBotConfig } = require('./bot-config.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skyrace-bots-'));
  const file = path.join(dir, 'test.db'),
    config = path.join(dir, 'bots.json');
  const initial = { name: require('./seeds.cjs')[0].name, code: examples[2].code, provider: '自研' };
  fs.writeFileSync(config, JSON.stringify({ bots: [initial] }));
  const seeds = await loadBotConfig(config);
  const store = openStore(file, seeds);
  let closed = false;
  t.after(() => {
    if (!closed) store.db.close();
    for (const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, name));
    fs.rmdirSync(dir);
  });
  const secret = randomUUID();
  const call = await botServer(t, store, { BOT_API_KEY: secret });
  const user = store.login('github:bot-test', '本人');
  const human = store.player(user);
  const cfg = setup([human, ...store.roster().filter((p) => p.bot)]);
  store.settle(user, 'fixture', cfg, { winner: 1, length: 80, stats: [], inputs: [] }, Date.now());
  const replay = store.replay(1);
  assert.equal((await call('', undefined, '')).status, 401);
  assert.equal((await call('?key=' + secret, undefined, '')).status, 401);
  assert.equal((await call('', undefined, randomUUID())).status, 401);
  assert.equal((await call('/' + user + '/strategy', initial)).status, 400);
  assert.equal((await call('/' + user + '/strategy', { code: initial.code })).status, 404);
  const list = await call();
  assert.equal(list.status, 200);
  assert.equal(list.headers.get('cache-control'), 'no-store');
  const { bots } = await list.json();
  assert.equal(bots.length, seeds.length);
  assert(!bots.some((b) => b.id === user));
  for (const bot of bots) {
    if (bot.revision) assert.match(bot.code, /function\s+decide\s*\(/);
    else assert.equal(bot.code, null);
    assert(!bot.identity && !bot.tickets);
  }
  const bot = bots.find((b) => b.name === initial.name);
  assert.equal(bot.code, initial.code);
  const endpoint = '/' + bot.id + '/strategy';
  const body = { code: 'function decide(s){return {turn:0.25,fire:true}}', revision: bot.revision };
  assert.equal((await call(endpoint, body, '')).status, 401);
  assert.equal((await call(endpoint, body, randomUUID())).status, 401);
  assert.equal((await call(endpoint, body, secret, { 'Content-Type': 'text/plain' })).status, 415);
  for (const code of ['', 'a'.repeat(12001), 'function decide(s){return {turn:"bad"}}']) {
    assert.equal((await call(endpoint, { code })).status, 400);
  }
  assert.deepEqual(
    store.bots().map((b) => ({ ...b })),
    bots,
  );
  const success = await call(endpoint, body);
  assert.equal(success.status, 200);
  assert.deepEqual(await success.json(), { id: bot.id, name: bot.name, revision: 2, changed: true });
  assert.equal((await call(endpoint, body)).status, 409);
  assert.equal((await (await call(endpoint, { code: body.code })).json()).changed, false);
  assert.equal(store.revision(bot.id, 1).code, initial.code);
  assert.equal(store.revision(bot.id, 2).code, body.code);
  assert.deepEqual({ ...store.player(user) }, { ...human, tickets: human.tickets - 1, losses: 1 });
  assert.deepEqual(store.replay(1), replay);
  assert.deepEqual(
    store
      .bots()
      .filter((b) => b.id !== bot.id)
      .map((b) => ({ ...b })),
    bots.filter((b) => b.id !== bot.id),
  );
  const roster = store.roster();
  assert(!JSON.stringify(roster).includes('function decide'));
  store.db.close();
  closed = true;
  const reopened = openStore(file, seeds);
  try {
    assert.deepEqual(reopened.roster(), roster);
    assert.equal(reopened.revision(bot.id, 2).code, body.code);
    assert.deepEqual(reopened.replay(1), replay);
    const game = await simulate(
      [body.code, examples[3].code],
      setup([reopened.player(bot.id), reopened.player(user)]),
    );
    assert.equal(game.inputs[0].commands[0].turn, 0.25);
  } finally {
    reopened.db.close();
  }
});

test('concurrent writes cannot replace a newer bot revision during validation', async (t) => {
  const store = database(t);
  const bot = store.bots()[0];
  const newer = { ...bot, code: examples[5].code };
  const call = await botServer(t, store, { BOT_API_KEY: randomUUID() }, async () =>
    store.save(bot.id, bot.revision, newer),
  );
  const result = await call('/' + bot.id + '/strategy', { code: examples[1].code });
  assert.equal(result.status, 409);
  assert.equal(store.revision(bot.id, 2).code, newer.code);
});

test('new slot stays hidden until first validated publish, supports 12000 Unicode code points', async (t) => {
  const store = openStore(':memory:', [
    { name: '待发布', modelId: 'pending', provider: '自研', code: null },
  ]);
  t.after(() => store.db.close());
  const call = await botServer(t, store, { BOT_API_KEY: randomUUID() });
  const bot = store.bots()[0];
  assert.equal(bot.revision, 0);
  assert.equal(store.roster().length, 0);
  const path = '/' + bot.id + '/strategy';
  const base = 'function decide(s){return {turn:0}}//';
  const code = base + '🚀'.repeat(12000 - base.length);
  assert.equal((await call(path, { code: code + '飞', revision: 0 })).status, 400);
  assert.equal(store.roster().length, 0);
  assert.equal((await call(path, { code, revision: 0 })).status, 200);
  assert.equal(store.roster()[0].revision, 1);
  assert.equal(store.bots()[0].code, code);
  assert.equal((await call(path, { code, revision: 0 })).status, 409);
});

test('browser paths include only the public application pages', () => {
  const { isPage } = require('./routes.mjs');
  const id = randomUUID();
  for (const pathname of [
    '/',
    '/create',
    '/leaders',
    '/trial',
    '/free',
    '/free/' + id,
    '/player/' + id,
    '/replay/1',
    '/review/24',
    '/archive/32',
    '/review/24/',
  ]) {
    assert(isPage(pathname), pathname);
  }
  for (const pathname of [
    '/unknown',
    '//create',
    '/player',
    '/leaders/1',
    '/review/abc',
    '/free/x/y',
    '/api/state',
    '/auth/google',
    '/assets/missing.js',
    '/privacy.html',
    '/health',
    '/replay/1/foo',
  ]) {
    assert.equal(isPage(pathname), false, pathname);
  }
});

test('pilot label fades as one unit, keeps its side near a threshold and resets on seek', () => {
  const Sky = require('../engine.js');
  const media = { matches: false };
  const labels = [],
    stack = [];
  const ctx = new Proxy(
    {
      globalAlpha: 1,
      save() {
        stack.push(this.globalAlpha);
      },
      restore() {
        this.globalAlpha = stack.pop();
      },
      measureText() {
        return { width: 60 };
      },
      fillText(name, x, y) {
        if (name === 'Pilot') labels.push({ y, alpha: this.globalAlpha });
      },
    },
    { get: (o, k) => o[k] ?? (() => {}) },
  );
  const document = { getElementById: () => ({ getContext: () => ctx }) };
  const source = require('node:fs').readFileSync(require.resolve('../draw.js'), 'utf8');
  const art = require('node:vm').runInNewContext(
    source + '\ncreateArt(document.getElementById("air"))',
    {
      Sky,
      document,
      matchMedia: () => media,
    },
  );
  const team = [{ name: 'Pilot', color: '#ffff00' }];
  const p = { id: 0, x: 600, y: 200, a: 0, hp: 100, slots: 3, buffs: {} };
  const frames = [{ planes: [p], balls: [], drops: [], rocks: [] }];
  function draw(y, now) {
    p.y = y;
    labels.length = 0;
    const fading = art.draw(frames, 0, team, -1, false, 0, undefined, now);
    assert.equal(labels.length, 1);
    assert.equal(ctx.globalAlpha, 1);
    return { above: labels[0].y < y, alpha: labels[0].alpha, fading };
  }
  assert.deepEqual(draw(80, 0), { above: true, alpha: 1, fading: false });
  assert.equal(draw(74, 10).fading, true);
  assert.deepEqual(draw(74, 45), { above: true, alpha: 0.5, fading: true });
  assert.deepEqual(draw(74, 125), { above: false, alpha: 0.5, fading: true });
  assert.deepEqual(draw(74, 170), { above: false, alpha: 1, fading: false });
  assert.equal(draw(76, 200).fading, false);
  assert.equal(draw(90, 230).fading, true);
  art.resetLabels();
  assert.deepEqual(draw(90, 250), { above: true, alpha: 1, fading: false });
  media.matches = true;
  assert.deepEqual(draw(74, 260), { above: false, alpha: 1, fading: false });
});
test('hashed files negotiate compression, page entries revalidate and sidecars stay private', async (t) => {
  const fs = require('node:fs'),
    path = require('node:path'),
    z = require('node:zlib');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'sky-web-'));
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  fs.mkdirSync(path.join(dir, 'assets'));
  fs.writeFileSync(path.join(dir, 'index.html'), 'shell');
  for (const view of ['watch', 'review', 'replay']) {
    fs.writeFileSync(path.join(dir, view + '.html'), view);
  }
  const name = 'assets/index-AbX_10-x.js',
    body = 'console.log("OK")';
  for (const [suffix, data] of [
    ['', body],
    ['.gz', z.gzipSync(body)],
    ['.br', z.brotliCompressSync(body)],
  ]) {
    fs.writeFileSync(path.join(dir, name + suffix), data);
  }
  const serve = require('./static.cjs').staticFiles(dir);
  const server = require('node:http').createServer((req, res) => {
    try {
      serve(req, res, req.url);
    } catch (e) {
      res.writeHead(e.status || 500);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const get = (file, headers = {}, method = 'GET') =>
    fetch('http://127.0.0.1:' + server.address().port + '/' + file, { headers, method });
  for (const [accept, expected] of [
    ['gzip, br', 'br'],
    ['br;q=0, gzip', 'gzip'],
    ['identity', null],
  ]) {
    const r = await get(name, { 'Accept-Encoding': accept });
    assert.equal(r.headers.get('content-encoding'), expected);
    assert.equal(r.headers.get('vary'), 'Accept-Encoding');
    assert.equal(r.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    assert.equal(await r.text(), body);
  }
  for (const [route, view] of [
    ['', 'watch'],
    ['review/2', 'review'],
    ['replay/3', 'replay'],
    ['archive/4', 'replay'],
  ]) {
    const response = await get(route);
    assert.equal(response.headers.get('cache-control'), 'no-cache');
    assert.equal(await response.text(), view);
    assert.equal((await get(view + '.html')).status, 404);
  }
  const page = await get('leaders');
  assert.equal(page.headers.get('cache-control'), 'no-cache');
  assert.equal(await page.text(), 'shell');
  assert.equal((await get('create', { 'If-None-Match': page.headers.get('etag') })).status, 304);
  assert.equal((await get(name + '.br')).status, 404);
  assert.equal(
    (await get(name, {}, 'HEAD')).headers.get('content-type'),
    'text/javascript; charset=utf-8',
  );
});
test('streamed matches report progress without disclosing strategies or changing free scores', async (t) => {
  const store = database(t);
  const origin = 'http://127.0.0.1:18798';
  let fail = false;
  const runMatch = async (sources, cfg, notify) => {
    if (!cfg) return;
    notify({ phase: 'battle', seconds: 9 });
    if (fail) throw new (require('./rules.cjs').RequestError)('模拟出错');
    return { length: 10, winner: 0, inputs: [] };
  };
  const server = createApp({ store, origin, env: {}, runMatch });
  await new Promise((r) => server.listen(18798, '127.0.0.1', r));
  t.after(() => server.close());
  const run = async () => {
    const response = await fetch(origin + '/api/free', {
      method: 'POST',
      headers: { origin, Accept: 'application/x-ndjson', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        draft: { name: '追风', provider: '自研', code: examples[0].code },
        opponents: [store.roster()[0].id],
      }),
    });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-accel-buffering'), 'no');
    const body = await response.text();
    assert(!body.includes('function decide'));
    return body.trim().split('\n').map(JSON.parse);
  };
  const lines = await run();
  assert.deepEqual(lines.slice(0, 3), [
    { phase: 'battle', count: 2 },
    { phase: 'battle', seconds: 9 },
    { phase: 'replay' },
  ]);
  assert(lines[3].result.friendly);
  fail = true;
  assert.equal((await run()).at(-1).error, '模拟出错');
  assert.equal(store.recentPage().total, 0);
});
