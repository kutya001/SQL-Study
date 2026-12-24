// Все проверки курса подряд: npm run check
//   node tools/check.js            всё
//   node tools/check.js test- live  только проверки, в имени которых есть эти слова
// Проверка — любой файл tools/validate-*.js и tools/test-*.js; новый подхватывается сам.
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const only = process.argv.slice(2), first = ['validate-course.js', 'validate-docs.js', 'validate-packs.js'];
const list = fs.readdirSync(__dirname).filter(f => /^(validate|test)-.*\.js$/.test(f)).sort((a, b) => (first.includes(b) - first.includes(a)) || (a < b ? -1 : 1))
  .map(f => [f]).concat([['build-index.js', '--check'], ['build-pwa.js', '--check']]).filter(x => !only.length || only.some(o => x[0].includes(o)));
let bad = [];
list.forEach(x => { const t = Date.now(), r = spawnSync(process.execPath, [path.join(__dirname, x[0]), ...x.slice(1)], { stdio: 'inherit' }); if (r.status) bad.push(x[0]); console.log('— ' + x[0] + ': ' + (r.status ? 'ОШИБКИ' : 'в порядке') + ', ' + ((Date.now() - t) / 1000).toFixed(1) + ' с\n'); });
console.log(bad.length ? 'НЕ ПРОШЛИ: ' + bad.join(', ') : 'Все проверки прошли: ' + list.length);
process.exit(bad.length ? 1 : 0);
