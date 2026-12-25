'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { generate } = require('./generate.cjs');
const { readConfig } = require('./skyrace.cjs');
const models = require('../racers/models.json');
const styles = require('../racers/styles.json');
const guests = require('../racers/guests.json');

async function run(model, config) {
  for (const style of styles) {
    const file = path.resolve(__dirname, '../racers/guests', model.id + '-' + style.id + '.js');
    if (fs.existsSync(file)) continue;
    try {
      const playstyle = style.brief + ' 建议 4000–7500 个字符，保持每步计算轻量，务必覆盖完整对局。';
      const size = await generate(model, file, { playstyle, retries: 2 }, config);
      console.log(model.name, style.name, size);
    } catch (e) {
      console.error(model.name, style.name, e.message);
      process.exitCode = 1;
    }
  }
}
async function main() {
  require('node:http').setGlobalProxyFromEnv?.();
  const config = readConfig();
  await Promise.all(
    models
      .filter((m) => guests[m.id] && m.source === 'ark' && m.active !== false)
      .map((m) => run(m, config)),
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
