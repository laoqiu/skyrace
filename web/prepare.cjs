const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const assets = path.join(__dirname, 'public');
// Remove the previous generated script from existing checkouts before Vite copies public/.
fs.rmSync(path.join(assets, 'flight.js'), { force: true });

fs.mkdirSync(assets, { recursive: true });
fs.copyFileSync(path.join(root, 'RULES.md'), path.join(assets, 'RULES.md'));
