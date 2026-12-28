const fs = require('node:fs');
const engine = require('./engine');
const bank = engine.validate(require('./bank.json'));
const source = fs.readFileSync('page.html', 'utf8');
const blocks = {
  BANK: JSON.stringify(bank).replaceAll('<', '\\u003c'),
  CORE: fs.readFileSync('learning-core.js', 'utf8'),
  ENGINE: fs.readFileSync('engine.js', 'utf8'),
  UI: fs.readFileSync('ui.js', 'utf8'),
};
for (const key of Object.keys(blocks))
  require('node:assert').ok(source.includes('{{' + key + '}}'), key);
const html = source.replace(/\{\{(\w+)\}\}/g, (_, name) => blocks[name]);
if (process.argv.includes('--check'))
  require('node:assert').ok(
    html === fs.readFileSync('index.html', 'utf8'),
    'Rebuild with node build.js',
  );
else fs.writeFileSync('index.html', html);
