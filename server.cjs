'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http');
const { Worker } = require('node:worker_threads');
const { randomUUID } = require('node:crypto');
const Sky = require('./engine.js');
const root = __dirname,
  Strategy = require('./strategy.js');
const staticFiles = {
  '/': 'index.html',
  '/station.js': 'station.js',
  '/engine.js': 'engine.js',
  '/audio.js': 'audio.js',
  '/app.js': 'app.js',
  '/draw.js': 'draw.js',
  '/style.css': 'style.css',
  '/league.js': 'league.js',
  '/strategy.js': 'strategy.js',
  '/RULES.md': 'RULES.md',
};
function fail(message) {
  throw Object.assign(new Error(message), { public: true });
}
function ensure(test, message) {
  if (!test) fail(message);
}
function write(file, data) {
  const tmp = file + '.' + randomUUID() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
  fs.renameSync(tmp, file);
}
function read(file, fallback) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
}
function validate(sources) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(root, 'arena-worker.cjs'), {
      workerData: { type: 'test', sources },
      env: {},
    });
    const timer = setTimeout(() => finish('策略试跑超时'), 6500);
    function finish(error) {
      clearTimeout(timer);
      worker.terminate();
      if (error) reject(Object.assign(Error(error), { public: true }));
      else resolve();
    }
    worker.once('message', (m) => finish(m.ok ? null : m.error || '试跑失败'));
    worker.once('error', () => finish('试跑服务异常'));
  });
}
function sourceOf(source) {
  ensure(typeof source === 'string' && source.trim(), '请填写策略代码');
  const code = Strategy.normalize(source);
  ensure(Strategy.size(code) <= Strategy.max, '策略超过 12,000 字符');
  try {
    new (require('node:vm').Script)(code, { filename: 'strategy.js' });
  } catch (err) {
    const line = String(err.stack).match(/strategy[.]js:([0-9]+)/)?.[1];
    fail('语法错误' + (line ? '，第 ' + line + ' 行' : '') + ' · ' + err.message.slice(0, 140));
  }
  return code;
}
function identity(text, max, field) {
  ensure(typeof text === 'string', '请填写' + field);
  const value = text.trim().normalize('NFC');
  ensure(
    Array.from(value).length <= max && /^[\p{L}\p{N}][\p{L}\p{N} ._+·-]*$/u.test(value),
    field + '需为 1–' + max + ' 个字符，支持文字、数字、空格、点、横线和下划线',
  );
  return value;
}
function rankBoard(db) {
  const rows = db.fighters
    .filter((f) => f.games > 0)
    .sort((a, b) => b.wins - a.wins)
    .slice(0, 10);
  return rows.map((f) => ({
    key: f.key,
    name: f.name + '-v' + f.v,
    provider: f.provider,
    wins: f.wins,
    rank: 1 + rows.findIndex((r) => r.wins === f.wins),
    ended: f.losses >= 3,
  }));
}
function settle(database, keys, winner) {
  const out = [];
  database.queue = database.queue.filter((k) => !keys.includes(k));
  keys.forEach((key, index) => {
    const f = database.fighters.find((p) => p.key === key);
    f.games = (f.games || 0) + 1;
    if (index === winner) f.wins = (f.wins || 0) + 1;
    else if (winner >= 0) f.losses = (f.losses || 0) + 1;
    if (f.losses >= 3) out.push(key);
    else database.queue.push(key);
  });
  return { out };
}
function createServer({
  clock = Date.now,
  dir = path.join(process.env.LOCALAPPDATA || require('node:os').homedir(), 'SkyClash', 'players-v1'),
} = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const file = (fn) => path.join(dir, fn + '.json');
  const database = read(file('league'), { fighters: [], matches: [] });
  const all = () => database.fighters;
  const fighters = () => {
    const latest = new Map();
    for (const f of all()) latest.set(f.name, Math.max(latest.get(f.name) || 0, f.v));
    return all().map(({ code, boardMs, byRank, rank, rankSince, survival, ...f }) => ({
      ...f,
      latest: latest.get(f.name),
    }));
  };
  const persist = () => write(file('league'), database);
  const capacity = 6,
    interval = 180000,
    lossLimit = 3;
  database.round ??= 0;
  database.queue ??= database.fighters.map((p) => p.key);
  database.nextAt ??= clock() + interval;
  let contest = null;
  const find = (key) => database.fighters.find((f) => f.key === key);
  function schedule() {
    const queue = database.queue.filter((k) => !contest?.keys.includes(k));
    const next = database.round + (contest ? 2 : 1);
    const top = rankBoard(database);
    const describe = (key, index) => {
      const f = find(key);
      return {
        key,
        name: f.name + '-v' + f.v,
        provider: f.provider,
        v: f.v,
        losses: f.losses || 0,
        wins: f.wins || 0,
        games: f.games || 0,
        position: index + 1,
        round: next + Math.floor(index / capacity),
      };
    };
    return {
      top,
      time: clock(),
      nextAt: database.nextAt,
      next,
      capacity,
      lossLimit,
      interval,
      current: contest ? { round: contest.round, team: contest.cfg.team } : null,
      queue: queue.map(describe),
      out: database.fighters.filter((f) => f.losses >= lossLimit).map((f) => describe(f.key, -1)),
    };
  }
  function watch(res, round) {
    ensure(contest && contest.round === round, '本场已结束，可查看对局记录');
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' });
    const stream = contest;
    for (const line of stream.frames) res.write(line);
    stream.clients.add(res);
    res.once('close', () => stream.clients.delete(res));
  }
  function runRound() {
    if (contest || clock() < database.nextAt) return;
    database.nextAt += interval * (1 + Math.floor((clock() - database.nextAt) / interval));
    persist();
    if (database.queue.length < capacity) return;
    // Leave the first six on disk until settlement, so restart can never strand a participant.
    const keys = database.queue.slice(0, capacity),
      round = database.round + 1;
    const sources = keys.map((k) => find(k).code);
    const team = keys.map((key, i) => {
      const row = find(key),
        v = row.v;
      return { key, v, name: row.name + '-v' + v, provider: row.provider, color: Sky.pilots[i].color };
    });
    const cfg = {
      ruleset: Sky.rules.version,
      competition: true,
      round,
      team,
      seed: Math.floor(Math.random() * 2147483647),
      rotation: (round - 1) % capacity,
      map: 'station',
      loot: true,
      human: false,
      bank: false,
    };
    const w = new Worker(path.join(root, 'arena-worker.cjs'), { workerData: { cfg, sources }, env: {} });
    const stream = (contest = { keys, round, cfg, frames: [], clients: new Set(), worker: w });
    const timer = setTimeout(() => end({ error: '比赛超时，保留原排位' }), 110000);
    function end(message) {
      if (contest !== stream) return;
      contest = null;
      clearTimeout(timer);
      w.terminate();
      for (const res of stream.clients) res.end(JSON.stringify(message) + '\n');
    }
    stream.cancel = () => end({ error: '服务已停止，本场不计入战绩' });
    w.on('error', () => end({ error: '比赛异常，保留原排位' }));
    w.on('exit', () => end({ error: '比赛进程中断，本场不计入战绩' }));
    w.on('message', (m) => {
      if (contest !== stream) return;
      if (m.error) return end(m);
      if (!m.end) {
        const line = JSON.stringify(m.init ? { ...m, cfg } : m) + '\n';
        stream.frames.push(line);
        for (const res of stream.clients) if (!res.destroyed) res.write(line);
        return;
      }
      const previous = structuredClone(database);
      const id = randomUUID(),
        record = {
          id,
          round,
          when: new Date(clock()).toLocaleString('zh-CN', { hour12: false }),
          cfg,
          winner: m.winner,
          length: m.length,
          stats: m.stats,
        };
      try {
        const result = settle(database, keys, m.winner);
        record.out = result.out;
        database.round = round;
        for (const key of result.out) find(key).until = clock();
        write(file(id), { ...record, inputs: m.inputs });
        database.matches.unshift(record);
        persist();
        end({ saved: id });
      } catch {
        Object.assign(database, previous);
        end({ error: '结算失败，本场不计入战绩' });
      }
    });
  }
  const settings = () => ({
    fighters: fighters(),
    matches: database.matches.map(({ board, ...record }) => record),
    schedule: schedule(),
  });
  let testing = 0;
  async function submit(data, save) {
    const code = sourceOf(data.code);
    let name, provider;
    if (save) {
      name = identity(data.name, 24, '战机名');
      provider = identity(data.provider, 32, '厂商');
      ensure(!/-v[0-9]+$/i.test(name), '版本号自动追加，请移除名称末尾的 -v 数字');
    }
    ensure(testing < 4, '当前试跑较多，请稍后再试');
    testing++;
    try {
      await validate([code]);
    } finally {
      testing--;
    }
    if (!save) return { ok: true, size: Strategy.size(code) };
    // Every version is a separate entrant. Never mutate an earlier version's record.
    const family = all().filter((f) => f.name.toLowerCase() === name.toLowerCase());
    const v = family.length + 1;
    if (data.key) {
      const parent = find(data.key);
      ensure(
        parent && parent.name === name && parent.provider === provider,
        '请保留原战机名和厂商，改名请新建',
      );
      ensure(data.base === family.length, '已有更新版本，请刷新机库后再提交');
      const canonical = (source) => source.replace(/\s+/g, '');
      ensure(
        !family.some((old) => canonical(old.code) === canonical(code)),
        '该战机已有相同策略，请修改代码后再提交新版',
      );
    } else ensure(!family.length, '该战机名已存在，请在我的战机中选择「继续优化」或更换名称');
    const row = {
      key: randomUUID(),
      name,
      provider,
      v,
      code,
      when: new Date(clock()).toISOString(),
      since: clock(),
      until: 0,
      losses: 0,
      games: 0,
      wins: 0,
    };
    database.fighters.push(row);
    database.queue.push(row.key);
    try {
      persist();
    } catch (e) {
      database.fighters.pop();
      database.queue.pop();
      throw e;
    }
    return { key: row.key, v };
  }
  const server = http.createServer(async (req, res) => {
    const json = (data, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    };
    try {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
      );
      const host = '127.0.0.1:' + req.socket.localPort;
      ensure(req.headers.host === host, '请使用本机地址');
      if (req.method === 'GET' && Object.hasOwn(staticFiles, req.url)) {
        const filename = staticFiles[req.url],
          mime = { html: 'text/html', css: 'text/css', js: 'text/javascript', md: 'text/plain' }[
            filename.split('.').pop()
          ];
        res.setHeader('Content-Type', mime + '; charset=utf-8');
        res.end(fs.readFileSync(path.join(root, filename)));
        return;
      }
      if (req.method === 'GET' && req.url === '/health')
        return json({ service: 'sky-league', version: 1 });
      ensure(
        req.method === 'POST' &&
          req.headers.origin === 'http://' + host &&
          req.headers['content-type'] === 'application/json',
        '请求来源无效',
      );
      let payload = '';
      req.setEncoding('utf8');
      for await (const part of req) {
        payload += part;
        ensure(payload.length <= 90000, '请求过大');
      }
      const data = JSON.parse(payload);
      switch (req.url) {
        case '/api/state':
          return json(settings());
        case '/api/test':
          return json(await submit(data, false));
        case '/api/submit':
          return json(await submit(data, true));
        case '/api/code': {
          const v = find(data.key);
          ensure(v && v.v === data.v, '版本不存在');
          return json({ v: v.v, code: v.code, when: v.when });
        }
        case '/api/schedule':
          return json(schedule());
        case '/api/watch':
          return watch(res, data.round);
        case '/api/replay': {
          const record = database.matches.find((x) => x.id === data.id);
          ensure(record, '没有该场记录');
          const { board, ...replay } = read(file(record.id));
          replay.cfg.ruleset ??= 5;
          return json(replay);
        }
        default:
          return json({ error: '没有此接口' }, 404);
      }
    } catch (e) {
      if (!res.headersSent)
        json({ error: e.public ? e.message : '无法完成请求，请检查本机服务或接口返回' }, 400);
      else res.end();
    }
  });
  const timer = setInterval(() => {
    try {
      runRound();
    } catch (e) {
      console.error('排赛失败', e.message);
    }
  }, 500);
  timer.unref();
  server.on('close', () => {
    clearInterval(timer);
    contest?.cancel();
  });
  server.on('listening', () => {
    if (!fs.existsSync(file('league'))) persist();
    runRound();
  });
  server.checkSchedule = runRound;
  return server;
}
module.exports = { createServer, sourceOf, validate, settle, rankBoard };
if (require.main === module) {
  const port = Number(process.env.SKY_PORT || 8787),
    url = 'http://127.0.0.1:' + port + '/';
  const server = createServer();
  const open = () => {
    if (process.argv.includes('--open'))
      require('node:child_process')
        .spawn('explorer.exe', [url], { windowsHide: true, detached: true, stdio: 'ignore' })
        .unref();
  };
  server.on('error', async (err) => {
    if (err.code === 'EADDRINUSE') {
      try {
        if (
          (await (await fetch(url + 'health', { redirect: 'error' })).json()).service === 'sky-league'
        ) {
          open();
          return;
        }
      } catch {}
    }
    console.error('无法启动，请检查端口 ' + port);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    console.log('SKYCLASH  ' + url + '  Ctrl+C 停止服务');
    open();
  });
}
