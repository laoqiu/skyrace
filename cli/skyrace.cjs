#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { max } = require('../strategy.js');
const models = require('../racers/models.json');
const { generate, validate } = require('./generate.cjs');
const help = `SKYRACE · 战机策略工具
  skyrace list [--json]                            查看线上内置战机
  skyrace models                                   查看模型 ID、名称和厂商
  skyrace <modelid> <out.js> [--from old.js]        生成或改进策略，默认不发布
  skyrace generate <modelid> <out.js>               同上，可用 --force 覆盖
  skyrace check <file.js>                          本地沙箱校验
  skyrace update <id> <file.js> [--revision n]     校验并更新线上战机
  skyrace export <id> <out.js>                     导出线上源码
使用 --feedback <战报.txt> 提供复盘信息。生成时可用 --retries 0 至 2 指定同模型校验修复次数，默认 0。--force 将已有文件作为旧版。
配置文件 ~/.skyrace/config.json，支持 BOT_API_KEY 和 ARK_API_KEY 环境变量。`;

function readConfig() {
  const file = path.join(os.homedir(), '.skyrace', 'config.json');
  let data = {};
  if (fs.existsSync(file)) {
    try {
      data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    } catch {
      throw Error('配置文件格式错误：' + file);
    }
  }
  return {
    ...data,
    BOT_API_KEY: process.env.BOT_API_KEY || data.BOT_API_KEY,
    ARK_API_KEY: process.env.ARK_API_KEY || data.ARK_API_KEY,
  };
}
function admin(config) {
  if (!config.url) throw Error('请在 ~/.skyrace/config.json 中设置管理站点 url');
  const url = new URL(config.url);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash)
    throw Error('管理站点只能填写协议、主机名和可选端口');
  if (
    url.protocol !== 'https:' &&
    !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))
  )
    throw Error('只允许 HTTPS 或本机地址');
  return async (endpoint = '', body) => {
    if (!config.BOT_API_KEY) throw Error('请配置 BOT_API_KEY');
    const res = await fetch(url.origin + '/api/admin/bots' + endpoint, {
      method: body ? 'PUT' : 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
      headers: { Authorization: 'Bearer ' + config.BOT_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json) throw Error('SKYRACE HTTP ' + res.status + ' ' + (json?.error || '响应无效'));
    return json;
  };
}
async function main(argv, config = readConfig()) {
  const { values: o, positionals: args } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      json: { type: 'boolean' },
      force: { type: 'boolean' },
      revision: { type: 'string' },
      from: { type: 'string' },
      feedback: { type: 'string' },
      retries: { type: 'string' },
    },
  });
  if (!args.length || o.help || args[0] === 'help') return console.log(help);
  if (args[0] === 'generate') args.shift();
  const [cmd, id, file] = args;
  const usage = (n, flags = []) => {
    if (args.length !== n || Object.keys(o).some((k) => !flags.includes(k))) throw Error(help);
  };
  if (cmd === 'models') {
    usage(1, ['json']);
    const list = models.map(({ id, name, provider }) => ({ id, name, provider }));
    return console.log(
      o.json ? JSON.stringify(list) : list.map((m) => [m.id, m.name, m.provider].join('\t')).join('\n'),
    );
  }
  if (cmd === 'check') {
    usage(2);
    const code = await validate(fs.readFileSync(id, 'utf8'));
    return console.log('校验通过 · ' + [...code].length + ' / ' + max);
  }
  if (['list', 'export', 'update'].includes(cmd)) {
    usage(cmd === 'list' ? 1 : 3, cmd === 'list' ? ['json'] : cmd === 'update' ? ['revision'] : []);
    const request = admin(config);
    const { bots } = await request();
    if (cmd === 'list') {
      if (o.json) return console.log(JSON.stringify(bots));
      console.log('ID                                    版本    胜/平/负   战机');
      for (const b of bots)
        console.log(
          b.id +
            '  ' +
            (b.revision ? 'v' + b.revision : '待发布').padEnd(8) +
            [b.wins, b.draws, b.losses].join('/').padEnd(10) +
            b.name,
        );
      return;
    }
    const bot = bots.find((b) => b.id === id);
    if (!bot) throw Error('未找到内置战机，请先用 skyrace list 查询 ID');
    if (cmd === 'export') {
      if (!bot.revision) throw Error('这架战机尚未发布策略');
      fs.writeFileSync(file, bot.code, { flag: 'wx', mode: 0o600 });
      return console.log(bot.name + ' v' + bot.revision + ' → ' + file);
    }
    const revision = Number(o.revision ?? bot.revision);
    if (revision !== bot.revision) throw Error('战机版本不一致，当前为 v' + bot.revision);
    const code = await validate(fs.readFileSync(file, 'utf8'));
    const saved = await request('/' + encodeURIComponent(id) + '/strategy', { revision, code });
    return console.log(saved.name + ' v' + saved.revision + (saved.changed ? ' 已发布' : ' 源码未变化'));
  }
  usage(2, ['force', 'from', 'feedback', 'retries']);
  const model = models.find((m) => m.id === cmd);
  if (!model) throw Error('未知模型，请运行 skyrace models');
  const retries = Number(o.retries ?? 0);
  if (!Number.isInteger(retries) || retries < 0 || retries > 2) throw Error('--retries 仅支持 0 至 2');
  const n = await generate(model, id, { ...o, retries }, config);
  console.log(model.name + ' · ' + n + ' / ' + max + ' · 校验通过，未发布 → ' + id);
}
if (require.main === module) {
  require('node:http').setGlobalProxyFromEnv?.();
  main(process.argv.slice(2)).catch((e) => {
    console.error('skyrace: ' + e.message + (e.cause?.code ? ' (' + e.cause.code + ')' : ''));
    process.exitCode = 1;
  });
}
module.exports = { main, admin, readConfig };
