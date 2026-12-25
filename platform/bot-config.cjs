'use strict';

const fs = require('node:fs');
const defaults = require('./seeds.cjs');
const { check, simulate, validateProfile } = require('./rules.cjs');

// The admin list response doubles as a portable starting configuration.
// Names identify slots only at bootstrap. Runtime updates always use the database ID.
async function loadBotConfig(file) {
  if (!file) return defaults;
  const config = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  check(Array.isArray(config?.bots), 'BOT_CONFIG_FILE 需要包含 bots 数组');
  const slots = new Map(defaults.map((p) => [p.name, p]));
  const seen = new Set();
  for (const entry of config.bots) {
    if (entry?.revision === 0 && entry.code === null && slots.has(entry.name)) continue;
    const profile = validateProfile({
      name: entry?.name,
      provider: entry?.provider ?? 'SKYRACE',
      code: entry?.code,
    });
    check(slots.has(profile.name) && !seen.has(profile.name), '内置战机名称不存在或重复');
    seen.add(profile.name);
    await simulate([profile.code]);
    slots.set(profile.name, { ...slots.get(profile.name), ...profile });
  }
  return [...slots.values()];
}
module.exports = { loadBotConfig };
