'use strict';
const { DatabaseSync } = require('node:sqlite');
const { randomInt, randomUUID } = require('node:crypto');
const { gzipSync, gunzipSync } = require('node:zlib');
const { examples } = require('../strategy.js');
const { check, quota, START } = require('./rules.cjs');

const fields =
  "id,name,nick,avatar,provider,bot,wins,draws,losses,lastPicked,revision,identity LIKE 'sim:%' AS simulated";
function readSummary(json) {
  const record = JSON.parse(json);
  // Keep the stored snapshot and input stream immutable. Only change the display label.
  for (const p of record.cfg.team) if (p.simulated) p.name = p.nick;
  return record;
}
function openStore(file, seeds = require('./seeds.cjs')) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS players(
  id TEXT PRIMARY KEY, identity TEXT UNIQUE NOT NULL,nick TEXT NOT NULL,avatar TEXT NOT NULL,
  name TEXT NOT NULL,provider TEXT NOT NULL,bot INTEGER NOT NULL,revision INTEGER NOT NULL,
  wins INTEGER DEFAULT 0,draws INTEGER DEFAULT 0,losses INTEGER DEFAULT 0,
  lastPicked INTEGER DEFAULT 0,tickets INTEGER NOT NULL,anchor INTEGER NOT NULL
 );
 CREATE TABLE IF NOT EXISTS revisions(player TEXT REFERENCES players(id), revision INTEGER,
  saved INTEGER,name TEXT,provider TEXT,code TEXT,PRIMARY KEY(player,revision));
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,player TEXT REFERENCES players(id),expires INTEGER);
 CREATE TABLE IF NOT EXISTS public_contacts(
  player TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE, masked TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS session_hints(
  hash TEXT PRIMARY KEY REFERENCES sessions(hash) ON DELETE CASCADE,hint TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS matches(
  round INTEGER PRIMARY KEY,initiator TEXT REFERENCES players(id),nonce TEXT,summary TEXT,inputs BLOB,
  UNIQUE(initiator,nonce));
 CREATE TABLE IF NOT EXISTS seats(player TEXT REFERENCES players(id),round INTEGER REFERENCES matches(round),PRIMARY KEY(player,round));
 CREATE TABLE IF NOT EXISTS oauth(hash TEXT PRIMARY KEY,provider TEXT,verifier TEXT,expires INTEGER);`);
  db.exec("UPDATE players SET name=nick WHERE identity LIKE 'sim:v1:%' AND name<>nick");
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const value = fn();
      db.exec('COMMIT');
      return value;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  function player(id) {
    return get('SELECT ' + fields + ',tickets,anchor FROM players WHERE id=?', id);
  }
  function revision(id, n) {
    return get(
      'SELECT revision,saved,code,name,provider FROM revisions WHERE player=? AND revision=?',
      id,
      n,
    );
  }
  function insertRevision(id, n, form, now) {
    run('INSERT INTO revisions VALUES(?,?,?,?,?,?)', id, n, now, form.name, form.provider, form.code);
  }
  // Simulated guests have no OAuth identity, never get a login session and are not admin bots.
  function login(identity, nick, avatar = '', seed = null) {
    return transaction(() => {
      const row = get('SELECT id FROM players WHERE identity=?', identity);
      if (row) {
        if (!seed)
          run('UPDATE players SET nick=COALESCE(?,nick),avatar=? WHERE id=?', nick, avatar, row.id);
        return row.id;
      }
      const id = randomUUID(),
        now = Date.now();
      const form = {
        name: seed?.name || '游客-' + randomInt(1000, 10000),
        provider: seed ? seed.provider || 'SKYRACE' : '自研',
        code: seed ? seed.code : examples[0].code,
      };
      run(
        'INSERT INTO players(id,identity,nick,avatar,name,provider,bot,revision,tickets,anchor) VALUES(?,?,?,?,?,?,?,?,?,?)',
        id,
        identity,
        nick || form.name,
        avatar,
        form.name,
        form.provider,
        Number(!!seed && !identity.startsWith('sim:')),
        form.code ? 1 : 0,
        START,
        now,
      );
      if (form.code) insertRevision(id, 1, form, now);
      return id;
    });
  }
  // A seed is a first-run default, not a migration. Never reset a managed revision on boot.
  // A connection-local roster retires old seeds without deleting match seats or replays.
  db.exec('CREATE TEMP TABLE active_bots(id TEXT PRIMARY KEY)');
  for (const seed of seeds) {
    const identity = seed.modelId ? 'model:' + seed.modelId : 'seed:' + seed.name;
    const id = login(identity, '官方陪练', '', seed);
    run('INSERT INTO active_bots VALUES(?)', id);
    if (seed.code && player(id).revision === 0) save(id, 0, seed);
  }
  function activeBot(id) {
    return get(
      'SELECT id, name, provider, revision FROM players WHERE id=? AND bot=1 AND id IN (SELECT id FROM active_bots)',
      id,
    );
  }

  function bots() {
    return all(`
      SELECT p.id, p.name, p.provider, p.revision, p.wins, p.draws, p.losses, r.saved, r.code
      FROM players p LEFT JOIN revisions r ON r.player=p.id AND r.revision=p.revision
      WHERE p.bot=1 AND p.id IN (SELECT id FROM active_bots) ORDER BY p.rowid
    `);
  }
  function save(id, base, form) {
    return transaction(() => {
      const current = player(id);
      check(current.revision === base, '资料已更新，请刷新后再编辑', 409);
      const prev = revision(id, base);
      if (prev && prev.name === form.name && prev.provider === form.provider && prev.code === form.code)
        return base;
      insertRevision(id, base + 1, form, Date.now());
      run(
        'UPDATE players SET name=?,provider=?,revision=revision+1 WHERE id=?',
        form.name,
        form.provider,
        id,
      );
      return base + 1;
    });
  }
  function roster() {
    return all(
      'SELECT ' +
        fields +
        ", CASE WHEN identity LIKE 'sim:v1:%' THEN substr(identity,8) END AS simulatedSlot" +
        ', (SELECT masked FROM public_contacts WHERE player=players.id) AS publicEmail FROM players WHERE bot=0 OR (revision>0 AND id IN (SELECT id FROM active_bots)) ORDER BY 1.0*wins/MAX(1,wins+draws+losses) DESC,wins DESC,id',
    );
  }
  const latest = () =>
    all('SELECT summary FROM matches ORDER BY round DESC LIMIT 10').map((r) => readSummary(r.summary));
  // Freeze the first page's newest round so incoming matches don't shift later pages.
  function recentPage(page = 1, anchor = Number.MAX_SAFE_INTEGER) {
    check(Number.isSafeInteger(page) && page > 0, '页码无效');
    check(Number.isSafeInteger(anchor) && anchor >= 0, '场次无效');
    const size = 10;
    const { newest, total } = get(
      'SELECT COALESCE(MAX(round),0) AS newest, COUNT(*) AS total FROM matches WHERE round<=?',
      anchor,
    );
    const pages = Math.max(1, Math.ceil(total / size));
    check(page <= pages, '页码超出范围');
    const list = all(
      'SELECT summary FROM matches WHERE round<=? ORDER BY round DESC LIMIT ? OFFSET ?',
      newest,
      size,
      (page - 1) * size,
    ).map((r) => readSummary(r.summary));
    return { list, anchor: newest, page, pages, total };
  }
  function history(id, before) {
    return all(
      'SELECT m.summary FROM seats s JOIN matches m ON m.round=s.round WHERE s.player=? AND s.round<? ORDER BY s.round DESC LIMIT 30',
      id,
      before,
    ).map((r) => readSummary(r.summary));
  }
  function recorded(id, nonce) {
    const row = get('SELECT summary FROM matches WHERE initiator=? AND nonce=?', id, nonce);
    return row && readSummary(row.summary);
  }
  // In v9, tiny differences in browser/server trig could grow along curved obstacles.
  // Supply periodic reference positions without changing historical inputs or results.
  const historicPositions = new Map();
  function replay(n) {
    const row = get('SELECT summary,inputs FROM matches WHERE round=?', n);
    check(row, '对局不存在', 404);
    const record = { ...readSummary(row.summary), inputs: JSON.parse(gunzipSync(row.inputs)) };
    if (record.cfg.ruleset === 9) {
      if (!historicPositions.has(n)) {
        const game = require('../engine.js').create(record.cfg);
        const anchors = {};
        for (const step of record.inputs) {
          const frame = game.tick(step);
          if (frame.t % 16 === 0) anchors[frame.t] = frame.planes.map((p) => [p.x, p.y]);
        }
        if (historicPositions.size >= 32)
          historicPositions.delete(historicPositions.keys().next().value);
        historicPositions.set(n, anchors);
      }
      record.positions = historicPositions.get(n);
    }
    return record;
  }
  function settle(id, nonce, cfg, result, now) {
    const packed = gzipSync(JSON.stringify(result.inputs), { level: 1 });
    return transaction(() => {
      const duplicate = recorded(id, nonce);
      if (duplicate) return duplicate;
      const balance = quota(player(id), now);
      check(balance.left > 0, '暂无排位机会', 409);
      run('UPDATE players SET tickets=?,anchor=? WHERE id=?', balance.left - 1, balance.anchor, id);
      const { winner, length, stats } = result;
      const round = run(
        'INSERT INTO matches(initiator,nonce,inputs) VALUES(?,?,?)',
        id,
        nonce,
        packed,
      ).lastInsertRowid;
      const summary = { round, cfg: { ...cfg, round }, winner, length, stats, when: now };
      run('UPDATE matches SET summary=? WHERE round=?', JSON.stringify(summary), round);
      cfg.team.forEach(({ key }, i) => {
        run('INSERT INTO seats VALUES(?,?)', key, round);
        run(
          `UPDATE players SET wins=wins+?,draws=draws+?,losses=losses+?,
         lastPicked=CASE WHEN id=? THEN lastPicked ELSE ? END WHERE id=?`,
          +(winner === i),
          +(winner < 0),
          +(winner >= 0 && winner !== i),
          id,
          now,
          key,
        );
      });
      return summary;
    });
  }
  return {
    db,
    get,
    run,
    all,
    player,
    login,
    save,
    roster,
    bots,
    activeBot,
    latest,
    recentPage,
    history,
    revision,
    settle,
    recorded,
    replay,
  };
}
module.exports = { openStore };
