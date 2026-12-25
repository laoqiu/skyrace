// Keep the browser and the referee on the same engine, without parsing source text.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const assets = path.join(__dirname, 'public');
const scripts = ['engine.js', 'draw.js', 'strategy.js', 'audio.js', 'web/flight-globals.js'];

fs.mkdirSync(assets, { recursive: true });
fs.copyFileSync(path.join(root, 'RULES.md'), path.join(assets, 'RULES.md'));
const bundle = scripts.map((file) => fs.readFileSync(path.join(root, file), 'utf8'));
fs.writeFileSync(path.join(assets, 'flight.js'), bundle.join('\n;\n'));
