/* Собрано tools/build-pwa.js — не правьте вручную.
   Хранит копию файлов курса для работы без интернета. Прогресс учеников (localStorage, IndexedDB) не трогает. */
var PREFIX = 'sqlkurs-files-', CACHE = PREFIX + 'ca655793c54e';
var FILES = [
  "index.html",
  "manifest.webmanifest",
  "css/app.css",
  "js/app/app.js",
  "js/app/bg.js",
  "js/app/checker.js",
  "js/app/datagrid.js",
  "js/app/editor.js",
  "js/app/erd.js",
  "js/app/gamecore.js",
  "js/app/games.js",
  "js/app/grid.js",
  "js/app/guide.js",
  "js/app/icons.js",
  "js/app/live.js",
  "js/app/packpages.js",
  "js/app/pages.js",
  "js/app/pwa.js",
  "js/app/registry.js",
  "js/app/scenekit.js",
  "js/app/scenes.js",
  "js/app/schemapanel.js",
  "js/app/storage.js",
  "js/app/study.js",
  "js/app/team.js",
  "js/app/util.js",
  "js/app/version.js",
  "js/app/widgets.js",
  "js/engine/bankdb.js",
  "js/engine/packs.js",
  "js/engine/tsql-core.js",
  "js/engine/tsql-exec.js",
  "js/engine/tsql-funcs.js",
  "js/engine/tsql-parser.js",
  "content/changelog.js",
  "content/cheatsheet.js",
  "content/course.js",
  "content/exam.js",
  "content/games.js",
  "content/guide.js",
  "content/modules/m01-vvedenie.js",
  "content/modules/m02-sortirovka.js",
  "content/modules/m03-where.js",
  "content/modules/m04-null.js",
  "content/modules/m05-tipy-stroki.js",
  "content/modules/m06-daty.js",
  "content/modules/m07-case.js",
  "content/modules/m08-gruppirovka.js",
  "content/modules/m09-join.js",
  "content/modules/m10-podzaprosy.js",
  "content/modules/m11-mnozhestva.js",
  "content/modules/m12-cte-temp.js",
  "content/modules/m13-okna.js",
  "content/modules/m14-otchety.js",
  "content/modules/m15-baza-pivot.js",
  "content/scenes/lessons-1.js",
  "content/scenes/lessons-2.js",
  "content/scenes/lessons-3.js",
  "content/scenes/modules.js",
  "content/scenes/packs.js",
  "content/trainer.js",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "schemas/index.js"
];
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
  var key = r.mode === 'navigate' && (u.pathname.slice(-1) === '/' || /\/index\.html$/.test(u.pathname)) ? 'index.html' : r;
  e.respondWith(caches.open(CACHE).then(function (c) { return c.match(key, { ignoreSearch: true }); }).then(function (hit) { return hit || fetch(r); }));
});
