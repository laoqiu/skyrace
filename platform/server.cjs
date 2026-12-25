'use strict';
const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { openStore } = require('./storage.cjs');
const { auth } = require('./auth.cjs');
const { botApi } = require('./bot-api.cjs');
const { loadBotConfig } = require('./bot-config.cjs');
const {
  quota,
  setup,
  simulate,
  check,
  matchOpponents,
  validateProfile,
  PLAYER_LIMIT,
} = require('./rules.cjs');

const { isPage } = require('./routes.mjs');
const root = path.resolve(__dirname, '..', 'web', 'dist');
const mime = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.md': 'text/plain',
  '.svg': 'image/svg+xml',
};
function staticFile(res, pathname, head) {
  const name = isPage(pathname) ? 'index.html' : pathname.slice(1);
  check(/^[\w./-]+$/.test(name) && !name.includes('..') && !name.startsWith('/'), '没有该页面', 404);
  const file = path.join(root, name),
    type = mime[path.extname(name)];
  check(type && fs.statSync(file, { throwIfNoEntry: false })?.isFile(), '没有该页面', 404);
  res.setHeader('Content-Type', type + '; charset=utf-8');
  if (head) return res.end();
  fs.createReadStream(file)
    .on('error', () => res.destroy())
    .pipe(res);
}
async function readJSON(req) {
  let text = '';
  req.setEncoding('utf8');
  for await (const part of req) {
    text += part;
    check(text.length <= 90000, '请求过大', 413);
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    check(false, '请求格式错误');
  }
  check(data && typeof data === 'object', '请求格式错误');
  return data;
}
// Only the loopback edition offers read-only access to old local files.
function archive(dir) {
  const file = path.join(dir, 'league.json');
  const list = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).matches : [];
  return {
    list: list.map(({ round, length, when, cfg, winner }) => ({ round, length, when, cfg, winner })),
    read(round) {
      const entry = list.find((r) => r.round === round);
      check(entry && /^[a-f0-9-]+$/.test(entry.id), '旧对局不存在', 404);
      const replay = JSON.parse(fs.readFileSync(path.join(dir, entry.id + '.json'), 'utf8'));
      replay.cfg.ruleset ??= 5;
      replay.legacy = true;
      return replay;
    },
  };
}

function createApp({ store, origin, local = false, env = process.env, runMatch = simulate, legacyDir }) {
  const identity = auth(store, origin, env, local);
  const active = new Set(),
    old = local && legacyDir ? archive(legacyDir) : null;
  const maxJobs = Math.max(1, Math.min(8, os.availableParallelism() - 1));
  async function withJob(jobKey, fn) {
    check(!active.has(jobKey), '你的上一个请求仍在处理中', 409);
    check(active.size < maxJobs, '比赛计算繁忙，请稍后再试', 503);
    active.add(jobKey);
    try {
      return await fn();
    } finally {
      active.delete(jobKey);
    }
  }
  const handleBotApi = botApi({ key: env.BOT_API_KEY, store, readJSON, withJob, runMatch });
  async function play(id, input, mode) {
    const ranked = mode === 'rank';
    const draft = !ranked && input.draft ? validateProfile(input.draft) : null;
    check(id || draft, '游客试赛需要提供战机策略');
    const me = id
      ? store.player(id)
      : {
          id: 'guest',
          nick: /^游客-\d{4}$/.test(input.guestName) ? input.guestName : '游客',
          revision: 0,
          bot: 0,
        };
    if (ranked) {
      check(typeof input.nonce === 'string' && /^[a-f0-9-]{36}$/.test(input.nonce), '缺少排位请求编号');
      const saved = store.recorded(id, input.nonce);
      if (saved) return saved;
      check(quota(me, Date.now()).left > 0, '排位机会已用完', 409);
    }
    if (id) check(me.revision === input.revision, '战机已更改，请刷新后重试', 409);
    const pool = store.roster().filter((p) => p.id !== id);
    let rivals;
    if (ranked) rivals = matchOpponents(me, pool);
    else {
      const ids = input.opponents;
      check(
        Array.isArray(ids) &&
          ids.length > 0 &&
          ids.length < PLAYER_LIMIT &&
          new Set(ids).size === ids.length,
        '请选择 1–15 名不同对手',
      );
      rivals = ids.map((key) => pool.find((p) => p.id === key));
      check(rivals.every(Boolean), '对手不存在');
    }
    if (draft) await runMatch([draft.code]);
    const cfg = setup([draft ? { ...me, ...draft } : me, ...rivals]);
    const source = (p) => store.revision(p.id, p.revision).code;
    const sources = [draft ? draft.code : source(me), ...rivals.map(source)];
    const result = await runMatch(sources, cfg);
    if (!ranked) return { ...result, cfg, friendly: true, when: Date.now() };
    return store.settle(id, input.nonce, cfg, result, Date.now());
  }
  // Before the first ranked result, show a genuine exhibition match.
  // All viewers share one simulation, invalidated by the next strategy change.
  let exhibition;
  function demo() {
    const team = store.roster().filter((p) => p.bot);
    const key = team
      .map((p) => p.id + '@' + p.revision)
      .sort()
      .join(',');
    if (exhibition?.key === key) return exhibition.game;
    const cfg = setup(team);
    const game = withJob('demo', async () => {
      const sources = team.map((p) => store.revision(p.id, p.revision).code);
      const result = await runMatch(sources, cfg);
      return { ...result, cfg, demo: true, when: Date.now() };
    });
    exhibition = { key, game };
    game.catch(() => {
      if (exhibition?.game === game) exhibition = undefined;
    });
    return game;
  }
  async function api(req, res, route, data) {
    if (route === 'demo') return demo();
    const id = identity.session(req);
    if (route === 'state') {
      const me = id ? store.player(id) : null;
      return {
        me: me && { ...me, quota: quota(me, Date.now()), accountHint: identity.accountHint(req) },
        now: Date.now(),
        local,
        providers: identity.providers,
        players: store.roster(),
        recent: store.latest(),
        archive: old?.list || [],
      };
    }
    if (route === 'recent') return store.recentPage(data.page, data.anchor);
    if (route === 'replay') return store.replay(Number(data.round));
    if (route === 'archive' && old) return old.read(Number(data.round));
    if (route === 'history')
      return store.history(String(data.id), Number(data.before) || Number.MAX_SAFE_INTEGER);
    if (route === 'local') {
      identity.localLogin(req, res);
      return { ok: true };
    }
    if (route === 'logout') {
      identity.signOut(req, res);
      return { ok: true };
    }
    const guestAllowed = route === 'test' || route === 'free';
    check(id || guestAllowed, '请先登录', 401);
    // Only trust the single address overwritten by our loopback reverse proxy.
    const client = env.TRUST_PROXY === '1' ? req.headers['x-real-ip'] : null;
    const jobKey = id || 'guest:' + (client || req.socket.remoteAddress);
    if (route === 'mine') {
      const versions = store.all(
        'SELECT revision,name,provider,saved FROM revisions WHERE player=? ORDER BY revision DESC',
        id,
      );
      const current = store.revision(id, Number(data.revision) || versions[0].revision);
      check(current, '历史策略不存在', 404);
      return { current, versions };
    }
    check(['test', 'save', 'rank', 'free'].includes(route), '没有此接口', 404);
    return withJob(jobKey, async () => {
      if (route === 'free' || route === 'rank') return await play(id, data, route);
      const profile = validateProfile(data);
      await runMatch([profile.code]);
      if (route === 'test') return { ok: true };
      return { revision: store.save(id, data.revision, profile) };
    });
  }
  return http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://avatars.githubusercontent.com https://*.googleusercontent.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    );
    function json(obj, status = 200) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(obj));
    }
    try {
      if (req.url === '/health') return json({ service: 'sky-league', version: 2 });
      check(req.headers.host === new URL(origin).host, '请使用已配置的站点地址', 403);
      const url = new URL(req.url, origin);
      if (url.pathname.startsWith('/api/admin/')) return json(await handleBotApi(req, res, url));
      const login = url.pathname.match(/^\/auth\/(github|google)(\/callback)?$/);
      if (req.method === 'GET' && login)
        return await identity.redirect(req, res, login[1], url, !!login[2]);
      if (req.method === 'GET' || req.method === 'HEAD')
        return staticFile(res, url.pathname, req.method === 'HEAD');
      check(
        req.method === 'POST' &&
          url.pathname.startsWith('/api/') &&
          req.headers.origin === origin &&
          req.headers['content-type'] === 'application/json',
        '请求来源无效',
        403,
      );
      json(await api(req, res, url.pathname.slice(5), await readJSON(req)));
    } catch (error) {
      if (!error.status) console.error('Request failed', error.message);
      if (!res.headersSent)
        json({ error: error.status ? error.message : '服务暂时不可用' }, error.status || 500);
    }
  });
}
module.exports = { createApp };
async function start() {
  const env = process.env,
    host = env.HOST_BIND || '127.0.0.1',
    port = Number(env.PORT || 8787);
  const origin = new URL(env.PUBLIC_URL || 'http://127.0.0.1:' + port).origin;
  const local =
    host === '127.0.0.1' &&
    new URL(origin).hostname === '127.0.0.1' &&
    env.NODE_ENV !== 'production' &&
    env.LOCAL_PLAY !== '0';
  const base = path.join(env.LOCALAPPDATA || os.homedir(), 'SkyClash');
  const dir = env.DATA_DIR || path.join(base, 'league-v2');
  fs.mkdirSync(dir, { recursive: true });
  const seeds = await loadBotConfig(env.BOT_CONFIG_FILE);
  const store = openStore(path.join(dir, 'sky.db'), seeds);
  const server = createApp({ store, origin, local, legacyDir: path.join(base, 'players-v1') });
  function launch() {
    if (process.argv.includes('--open') && process.platform === 'win32') {
      require('node:child_process')
        .spawn('explorer.exe', [origin + '/'], { windowsHide: true, detached: true, stdio: 'ignore' })
        .unref();
    }
  }
  server.on('error', async (err) => {
    if (err.code === 'EADDRINUSE' && local) {
      try {
        const info = await (await fetch(origin + '/health', { redirect: 'error' })).json();
        if (info.service === 'sky-league' && info.version === 2) {
          launch();
          return;
        }
      } catch {}
    }
    console.error('启动失败', err.message);
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    console.log('SKYRACE ' + origin);
    launch();
  });
}
if (require.main === module) {
  start().catch((error) => {
    console.error('启动失败', error instanceof SyntaxError ? '配置文件格式错误' : error.message);
    process.exitCode = 1;
  });
}
