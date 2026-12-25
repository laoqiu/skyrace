'use strict';

const { timingSafeEqual } = require('node:crypto');
const { check, validateProfile } = require('./rules.cjs');

// This API is for server-side clients. Player sessions never grant access.
function botApi({ key, store, readJSON, withJob, runMatch }) {
  const secret = Buffer.from(key?.trim() || '');
  return async function handle(req, res, url) {
    check(secret.length, '未启用内置战机接口', 503);
    const bearer = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization || '');
    const provided = Buffer.from(bearer?.[1] || '');
    if (provided.length !== secret.length || !timingSafeEqual(provided, secret)) {
      res.setHeader('WWW-Authenticate', 'Bearer realm="SKYRACE"');
      check(false, '管理密钥缺失或不正确', 401);
    }
    if (url.pathname === '/api/admin/bots') {
      check(req.method === 'GET', '请使用 GET', 405);
      return { bots: store.bots() };
    }
    const match = /^\/api\/admin\/bots\/([^/]+)\/strategy$/.exec(url.pathname);
    check(match, '没有此接口', 404);
    check(req.method === 'PUT', '请使用 PUT', 405);
    check(
      req.headers['content-type']?.split(';')[0].trim().toLowerCase() === 'application/json',
      '请使用 application/json',
      415,
    );
    const input = await readJSON(req);
    check(
      !Array.isArray(input) && Object.keys(input).every((k) => k === 'code' || k === 'revision'),
      '只接受 code 和可选的 revision',
    );
    const bot = store.activeBot(match[1]);
    check(bot, '内置战机不存在', 404);
    if (input.revision !== undefined) {
      check(Number.isSafeInteger(input.revision) && input.revision >= 0, 'revision 必须为非负整数');
      check(input.revision === bot.revision, '策略已更新，请重新查询版本', 409);
    }
    const profile = validateProfile({ name: bot.name, provider: bot.provider, code: input.code });
    return withJob(bot.id, async () => {
      await runMatch([profile.code]);
      // Save against the version read before the asynchronous sandbox check.
      const revision = store.save(bot.id, bot.revision, profile);
      return { id: bot.id, name: bot.name, revision, changed: revision !== bot.revision };
    });
  };
}
module.exports = { botApi };
