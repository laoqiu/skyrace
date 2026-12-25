// Compress once at build time. The runtime can serve these bytes without recompressing each request.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const root = path.join(__dirname, 'dist');
for (const name of fs.readdirSync(root, { recursive: true })) {
  if (!/\.(css|js|html|svg|md)$/.test(name)) continue;
  const file = path.join(root, name);
  const bytes = fs.readFileSync(file);
  if (bytes.length < 512) continue;
  const brotli = zlib.brotliCompressSync(bytes, {
    params: {
      [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
      [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
    },
  });
  fs.writeFileSync(file + '.br', brotli);
  fs.writeFileSync(file + '.gz', zlib.gzipSync(bytes, { level: 9 }));
}
