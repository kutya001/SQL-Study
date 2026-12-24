// Собрать sw.js — работу без интернета и обновление установленного приложения.
//   node tools/build-pwa.js           пересобрать
//   node tools/build-pwa.js --check   только проверить, что sw.js соответствует файлам курса
// Та же версия дописывается к адресам файлов в index.html (?v=…): браузер не смешает новые файлы со старыми из своего кэша.
// Версия — отпечаток содержимого всех файлов курса: изменился любой файл — у учеников появится «Вышло обновление».
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(__dirname, '..');
globalThis.window = globalThis;
// Номер версии берётся из первой записи content/changelog.js и переносится в package.json
require(path.join(root, 'content/changelog.js'));
const LOG = globalThis.CHANGELOG, num = v => v.split('.').reduce((s, x) => s * 1000 + +x, 0), pkgFile = path.join(root, 'package.json'), pkg = fs.readFileSync(pkgFile, 'utf8');
LOG.forEach((r, i) => {
  const bad = !/^\d+\.\d+\.\d+$/.test(r.v) ? 'номер вида 1.2.3' : !/^\d{4}-\d\d-\d\d$/.test(r.date) ? 'дата вида 2026-12-31' : !r.title || !(r.items || []).length ? 'нужны название и список изменений' : LOG[i + 1] && num(r.v) <= num(LOG[i + 1].v) ? 'номер должен быть больше предыдущего' : '';
  if (bad) { console.log('ОШИБКА: content/changelog.js, версия ' + r.v + ' — ' + bad); process.exit(1); }
});
const pkgNew = pkg.replace(/("version": ")[^"]*/, '$1' + LOG[0].v);
const files = ['index.html', 'manifest.webmanifest'];
const walk = (dir, ok) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1).forEach(e => {
  const p = dir + '/' + e.name; if (e.isDirectory()) walk(p, ok); else if (ok.test(e.name)) files.push(p);
});
// Список файлов загрузчика — js/files.js, тот же, что в браузере
require(path.join(root, 'content/course.js')); require(path.join(root, 'js/engine/files.js')); require(path.join(root, 'js/files.js'));
const need = globalThis.COURSE_FILES.all(globalThis.COURSE);
walk('css', /\.css$/); walk('js', /\.js$/); walk('content', /\.js$/); walk('icons', /\.png$/);
files.push('schemas/index.js');
const hash = crypto.createHash('sha256');
files.forEach(f => { let b = fs.readFileSync(path.join(root, f)); if (!/\.png$/.test(f)) b = Buffer.from(b.toString('utf8').replace(/\r\n/g, '\n').replace(f === 'index.html' ? /\?v=[0-9a-f]+/g : /$^/, '')); hash.update(f + '\0').update(b); });
// всё, что перечислено в загрузчике index.html, должно попасть в список
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const gone = need.filter(f => f[0] !== '?' && !files.includes(f));
if (gone.length) { console.log('ОШИБКА: файлы из js/files.js и content/course.js не найдены: ' + gone.join(', ')); process.exit(1); }
const idle = files.filter(f => /^(js|content)\//.test(f) && !['content/course.js', 'js/files.js', 'js/engine/files.js'].includes(f) && !need.includes(f) && !need.includes('?' + f));
if (idle.length) console.log('внимание: файлы есть, но не подключены (moduleFiles, docFiles в content/course.js или js/files.js): ' + idle.join(', '));
const lost = [...html.matchAll(/['"]\??((?:js|css|content|schemas|icons)\/[\w./-]+\.\w+)(?:\?v=[0-9a-f]+)?['"]/g)].map(m => m[1]).filter(f => !files.includes(f));
if (lost.length) { console.log('ОШИБКА: файлы из index.html не попали в sw.js: ' + lost.join(', ')); process.exit(1); }
const ver = hash.digest('hex').slice(0, 12), page = html.replace(/\?v=[0-9a-f]+/g, '?v=' + ver);
const out = `/* Собрано tools/build-pwa.js — не правьте вручную.
   Хранит копию файлов курса для работы без интернета. Прогресс учеников (localStorage, IndexedDB) не трогает. */
var PREFIX = 'sqlkurs-files-', CACHE = PREFIX + '${ver}';
var FILES = ${JSON.stringify(files, null, 1).replace(/\n\s*/g, '\n  ').replace(/\n {2}\]$/, '\n]')};
// Новая версия скачивается целиком и мимо кэша браузера; не скачался хотя бы один файл — остаётся прежняя версия
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }));
});
// Удаляем только свои прежние копии: на том же адресе могут жить другие приложения со своими кэшами
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return k.indexOf(PREFIX) === 0 && k !== CACHE ? caches.delete(k) : null; })); }));
});
self.addEventListener('message', function (e) { if (e.data === 'activate') self.skipWaiting(); });
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  var key = r.mode === 'navigate' && (u.pathname.slice(-1) === '/' || /\\/index\\.html$/.test(u.pathname)) ? 'index.html' : r;
  e.respondWith(caches.open(CACHE).then(function (c) { return c.match(key, { ignoreSearch: true }); }).then(function (hit) { return hit || fetch(r); }));
});
`;
const target = path.join(root, 'sw.js'), old = fs.existsSync(target) ? fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n') : '';
if (process.argv.includes('--check')) {
  if (pkg !== pkgNew) { console.log('ОШИБКА: версия в package.json не ' + LOG[0].v + ' — выполните node tools/build-pwa.js'); process.exit(1); }
  if (old !== out || page !== html) { console.log('ОШИБКА: sw.js устарел — выполните node tools/build-pwa.js'); process.exit(1); }
  console.log('sw.js актуален: файлов ' + files.length + ', версия курса ' + LOG[0].v);
} else { if (pkg !== pkgNew) fs.writeFileSync(pkgFile, pkgNew); fs.writeFileSync(target, out); if (page !== html) fs.writeFileSync(path.join(root, 'index.html'), page); console.log((old === out ? 'sw.js не изменился' : 'sw.js пересобран') + ': файлов ' + files.length + ', версия курса ' + LOG[0].v); }
