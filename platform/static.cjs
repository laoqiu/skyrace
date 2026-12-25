'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { isPage } = require('./routes.mjs');
const { check } = require('./rules.cjs');

const mime = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.md': 'text/plain',
  '.svg': 'image/svg+xml',
};
const hashed = /^assets\/[\w.-]+-[\w-]{8}\.(js|css)$/;

// Prefer Brotli at equal quality. An explicit q=0 overrides the wildcard.
function encoding(header, variants) {
  const weights = new Map();
  for (const item of header.toLowerCase().split(',')) {
    const [name, q = 1] = item.trim().split(/\s*;\s*q\s*=\s*/);
    weights.set(name, Number(q));
  }
  let best = null,
    quality = 0;
  for (const name of Object.keys(variants)) {
    const q =
      weights.get(name) ??
      (name === 'identity' ? (weights.get('*') === 0 ? 0 : 0.001) : (weights.get('*') ?? 0));
    if (q > quality && q <= 1) {
      quality = q;
      best = name;
    }
  }
  return best;
}

// The web bundle is part of the image. Read only known public types, once on startup.
function staticFiles(root = path.join(__dirname, '..', 'web', 'dist')) {
  const files = new Map();
  for (const name of fs.existsSync(root) ? fs.readdirSync(root, { recursive: true }) : []) {
    const type = mime[path.extname(name)];
    if (!type) continue;
    const file = path.join(root, name);
    if (!fs.statSync(file).isFile()) continue;
    const variants = {};
    if (fs.existsSync(file + '.br')) variants.br = fs.readFileSync(file + '.br');
    if (fs.existsSync(file + '.gz')) variants.gzip = fs.readFileSync(file + '.gz');
    variants.identity = fs.readFileSync(file);
    const hash = createHash('sha256').update(variants.identity).digest('base64url');
    files.set(name.split(path.sep).join('/'), { type, variants, etag: 'W/"' + hash + '"' });
  }
  return (req, res, pathname) => {
    let name = pathname.slice(1);
    check(!/^(watch|review|replay)\.html$/.test(name), '没有该页面', 404);
    if (isPage(pathname)) {
      const shell =
        pathname === '/'
          ? 'watch.html'
          : pathname.startsWith('/review/')
            ? 'review.html'
            : /^\/(archive|replay)\//.test(pathname)
              ? 'replay.html'
              : 'index.html';
      name = files.has(shell) ? shell : 'index.html';
    }
    const entry = files.get(name);
    check(entry, '没有该页面', 404);
    const { type, variants, etag } = entry;
    const selected = encoding(req.headers['accept-encoding'] || '', variants);
    res.setHeader('Vary', 'Accept-Encoding');
    check(selected, '不支持的压缩格式', 406);
    res.setHeader(
      'Cache-Control',
      hashed.test(name) ? 'public, max-age=31536000, immutable' : 'no-cache',
    );
    res.setHeader('ETag', etag);
    const tags = req.headers['if-none-match']?.split(',') || [];
    if (tags.some((t) => t.trim() === '*' || t.trim().replace(/^W\//, '') === etag.slice(2))) {
      res.writeHead(304);
      return res.end();
    }
    if (selected !== 'identity') res.setHeader('Content-Encoding', selected);
    res.setHeader('Content-Type', type + '; charset=utf-8');
    res.setHeader('Content-Length', variants[selected].length);
    res.end(req.method === 'HEAD' ? undefined : variants[selected]);
  };
}
module.exports = { staticFiles };
