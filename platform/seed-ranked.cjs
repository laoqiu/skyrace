'use strict';
// Explicit maintenance command. Never started by the HTTP server or exposed as a route.
const fs = require('node:fs');
const path = require('node:path');
const { randomInt } = require('node:crypto');
const { openStore } = require('./storage.cjs');
const { loadBotConfig } = require('./bot-config.cjs');
const { validateProfile, simulate, matchOpponents, setup, check } = require('./rules.cjs');
const models = require('../racers/models.json');
const styles = require('../racers/styles.json');
const guests = require('../racers/guests.json');
const Sky = require('../engine.js');
const roundsPerPilot = 8;

function profiles() {
  const list = [];
  for (const [id, names] of Object.entries(guests)) {
    const model = models.find((m) => m.id === id && m.source === 'ark');
    check(model, '方舟选手不存在 ' + id);
    for (const style of styles) {
      const key = id + '-' + style.id;
      const code = fs.readFileSync(path.resolve(__dirname, '../racers/guests', key + '.js'), 'utf8');
      const profile = validateProfile({ name: names[style.id], provider: model.provider, code });
      list.push({ identity: 'sim:v1:' + key, ...profile });
    }
  }
  check(new Set(list.map((p) => p.code)).size === list.length, '策略重复');
  check(new Set(list.map((p) => p.name)).size === list.length, '战机名重复');
  return list;
}

function register(store, list) {
  const occupied = new Set(store.roster().flatMap((p) => [p.nick, p.name]));
  const available = Array.from({ length: 9000 }, (_, i) => '游客-' + (i + 1000)).filter(
    (nick) => !occupied.has(nick),
  );
  return list.map((profile) => {
    const old = store.get('SELECT id FROM players WHERE identity=?', profile.identity);
    if (old) {
      const saved = store.revision(old.id, 1);
      check(
        saved.code === profile.code && saved.provider === profile.provider,
        '已登记的模拟战机与初始配置不同 ' + profile.name,
      );
      return old.id;
    }
    check(available.length, '游客名称已用尽');
    const [nick] = available.splice(randomInt(available.length), 1);
    return store.login(profile.identity, nick, '', { ...profile, name: nick });
  });
}

// Only upgrade a known, untouched v1 model output. Later revisions belong to the operator.
async function upgradeGuests(store) {
  const revisions = [
    'glm-5-4-261123-evade',
    'deepseek-v4-pro-ga-260813-evade',
    'deepseek-v4-pro-ga-260813-bank',
  ];
  const pending = [];
  for (const slot of revisions) {
    const p = store.get(
      'SELECT id, nick, revision, provider FROM players WHERE identity=? AND bot=0',
      'sim:v1:' + slot,
    );
    if (!p || p.revision !== 1) continue;
    const read = (suffix) =>
      validateProfile({
        name: p.nick,
        provider: p.provider,
        code: fs.readFileSync(
          path.resolve(__dirname, '../racers/guests', slot + suffix + '.js'),
          'utf8',
        ),
      });
    check(store.revision(p.id, 1).code === read('').code, '模拟战机的原策略不匹配');
    const next = read('-v2');
    await simulate([next.code]);
    pending.push({ p, next });
  }
  for (const { p, next } of pending) store.save(p.id, 1, next);
  return pending.map(({ p }) => p.nick);
}

function verify(cfg, result) {
  const game = Sky.create(cfg);
  for (const input of result.inputs) game.tick(input);
  check(
    game.state.done && game.state.t === result.length && game.state.winner === result.winner,
    '回放校验失败',
  );
  // A strategy fault is an elimination under the ranked rules, never a reason to reroll.
  return game.state.events
    .filter((event) => event.type === 'fault')
    .map((event) => cfg.team[event.who].name);
}

// Each initiator has eight stable nonces. Interrupted runs resume from the first missing result.
// Only this cohort and active official bots can occupy seats in these opening matches.
async function populate(store, { count = roundsPerPilot, log = console.log } = {}) {
  const list = profiles();
  for (const p of list) await simulate([p.code]);
  const ids = register(store, list);
  await upgradeGuests(store);
  let added = 0;
  for (let i = 1; i <= count; i++) {
    const nonce = 'opening:v1:' + i;
    for (const id of ids) {
      if (store.recorded(id, nonce)) continue;
      const me = store.player(id);
      const pool = store.roster().filter((p) => p.bot || ids.includes(p.id));
      const team = [me, ...matchOpponents(me, pool)];
      const cfg = setup(team);
      const sources = team.map((p) => store.revision(p.id, p.revision).code);
      const result = await simulate(sources, cfg);
      const faults = verify(cfg, result);
      const saved = store.settle(id, nonce, cfg, result, Date.now());
      if (faults.length) log('策略异常出局', saved.round, faults.join('、'));
      added++;
      log(i + '/' + count, me.name, '#' + saved.round, saved.cfg.team[saved.winner]?.name || '平局');
    }
  }
  return { pilots: ids.length, added };
}

async function main() {
  const { DATA_DIR, BOT_CONFIG_FILE } = process.env;
  check(DATA_DIR, '请显式指定 DATA_DIR，使用与服务相同的数据目录');
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const store = openStore(path.join(DATA_DIR, 'sky.db'), await loadBotConfig(BOT_CONFIG_FILE));
  try {
    if (process.argv.includes('--upgrade-only')) {
      console.log('Updated', await upgradeGuests(store));
    } else console.log(await populate(store));
  } finally {
    store.db.close();
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = { populate, profiles, register, verify, upgradeGuests };
