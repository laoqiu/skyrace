'use strict';
const { randomInt } = require('node:crypto');
const { Worker } = require('node:worker_threads');
const { normalize, size, max } = require('../strategy.js');
const Sky = require('../engine.js');

const REFILL = 3 * 60 * 60 * 1000,
  CAP = 30,
  START = 8;
const PLAYER_LIMIT = 16,
  RANKED_SIZE = 6;
class RequestError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
function check(condition, message, status) {
  if (!condition) throw new RequestError(message, status);
}
function validateProfile(input) {
  const text = (value, limit, label) => {
    check(typeof value === 'string', '请填写' + label);
    const name = value.trim().normalize('NFC');
    check(
      [...name].length <= limit && /^[\p{L}\p{N}][\p{L}\p{N} ._+·-]*$/u.test(name),
      label + '须为 1–' + limit + ' 个字符，以文字或数字开头',
    );
    return name;
  };
  check(
    typeof input.code === 'string' && input.code.trim() && size(input.code) <= max,
    `策略需要 1 至 ${max.toLocaleString('en-US')} 个字符`,
  );
  return {
    name: text(input.name, 24, '战机名称'),
    provider: text(input.provider, 32, '厂商'),
    code: normalize(input.code),
  };
}
// Keep partial progress while spending. Time spent at the cap creates no credit.
function quota(player, now) {
  const elapsed = Math.max(0, now - player.anchor);
  const added = Math.floor(elapsed / REFILL);
  const left = Math.min(CAP, player.tickets + added);
  const anchor = left === CAP ? now : player.anchor + added * REFILL;
  return { left, cap: CAP, anchor, next: left === CAP ? null : anchor + REFILL };
}
function matchOpponents(me, others) {
  const distance = (p) => Math.abs(p.wins - me.wins);
  const maxGap = me.wins === 0 ? 2 : Math.max(3, Math.ceil(me.wins * 0.25));
  const near = me.wins === 0 ? 0 : Math.max(1, Math.floor(me.wins * 0.1));
  // Prefer people in the same bracket. Rotate passive seats among comparable opponents.
  const priority = (p) => (p.bot ? 2 : distance(p) <= near ? 0 : 1);
  const pool = others
    .filter((p) => p.id !== me.id && (p.bot || distance(p) <= maxGap))
    .map((p) => ({ ...p, lot: randomInt(1e9) }));
  pool.sort(
    (a, b) =>
      priority(a) - priority(b) ||
      distance(a) - distance(b) ||
      a.lastPicked - b.lastPicked ||
      a.lot - b.lot,
  );
  check(pool.length >= RANKED_SIZE - 1, '当前参赛选手不足', 503);
  return pool.slice(0, RANKED_SIZE - 1);
}
function setup(players) {
  const colors = [
    '#ff783f',
    '#56b4ff',
    '#3ae69b',
    '#ea78ff',
    '#ffd447',
    '#ff5271',
    '#63efe7',
    '#ad9aff',
    '#ffac65',
    '#38e1ff',
    '#bdda48',
    '#ff96aa',
    '#e3e5ed',
    '#859cff',
    '#ffa8ed',
    '#86cc96',
  ];
  const team = players.map(({ id, name, provider, nick, bot, revision, simulated }, i) => ({
    key: id,
    name,
    provider,
    nick,
    ...(simulated ? { simulated: true } : {}),
    bot,
    revision,
    color: colors[i],
  }));
  return {
    team,
    competition: true,
    seed: randomInt(1, 2147483647),
    rotation: team.length === 2 ? 0 : randomInt(team.length),
    map: 'station',
    loot: true,
    ruleset: Sky.rules.version,
    bank: false,
    human: false,
  };
}
// A separate QuickJS context per strategy. No player code runs on the HTTP event loop.
function simulate(sources, cfg, onProgress) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(require.resolve('../arena-worker.cjs'), {
      workerData: { type: cfg ? 'play' : 'test', cfg, sources, fast: true, progress: !!onProgress },
      env: {},
      resourceLimits: { maxOldGenerationSizeMb: 192 },
    });
    const timer = setTimeout(() => finish(null, '计算超时，未扣除机会'), cfg ? 60000 : 7500);
    let ended = false;
    function finish(value, error) {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      worker.terminate();
      if (error) reject(new RequestError(error));
      else resolve(value);
    }
    worker.on('message', (r) => {
      if (!ended && r.seconds) onProgress?.({ phase: 'battle', seconds: r.seconds });
      if (r.error || r.end || r.ok) finish(r, r.error);
    });
    worker.once('error', () => finish(null, '策略执行失败'));
    worker.once('exit', () => finish(null, '计算中断，未扣除机会'));
  });
}
module.exports = {
  REFILL,
  CAP,
  START,
  PLAYER_LIMIT,
  RequestError,
  check,
  validateProfile,
  quota,
  matchOpponents,
  setup,
  simulate,
};
