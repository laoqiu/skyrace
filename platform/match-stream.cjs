'use strict';
const { createGzip, constants } = require('node:zlib');

// Opt-in only. One request carries the progress and the original result, even on slow links.
async function streamMatch(req, res, run) {
  const gzip = /(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding'] || '');
  let out;
  function write(event) {
    if (res.destroyed) return;
    if (!out) {
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('X-Accel-Buffering', 'no');
      if (gzip) {
        res.setHeader('Content-Encoding', 'gzip');
        out = createGzip({ flush: constants.Z_SYNC_FLUSH });
        out.on('error', () => res.destroy());
        res.once('close', () => out.destroy());
        out.pipe(res);
      } else out = res;
    }
    out.write(JSON.stringify(event) + '\n');
  }
  try {
    const result = await run(write);
    write({ phase: 'replay' });
    write({ result });
  } catch (e) {
    if (!out) throw e; // Validation failures still use HTTP error status codes.
    if (!e.status) console.error('Match failed', e.message);
    write({ error: e.status ? e.message : '比赛服务暂时不可用' });
  } finally {
    out?.end();
  }
}
module.exports = { streamMatch };
