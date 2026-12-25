const fs = require('node:fs');
const read = (file) => fs.readFileSync(file, 'utf8');
const page = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + read('style.css') + '</style>')
  .replace(/<script src="([a-z]+\.js)"><\/script>/g, (_, file) => '<script>' + read(file) + '</script>');
fs.writeFileSync('SkyRace.html', page);
