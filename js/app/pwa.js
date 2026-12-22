/* Установка курса как приложения (PWA) и работа без интернета (глобальный объект PWA).
   Работает только с сайта (https) и с localhost: из папки (file://) браузеры установку не разрешают, там курс и так без интернета.

   Service worker (sw.js, собирается командой node tools/build-pwa.js) хранит копию ФАЙЛОВ курса. К прогрессу он не прикасается:
   прогресс лежит в localStorage и IndexedDB, обновление курса их не меняет.
   Новая версия скачивается целиком в фоне и включается по кнопке «Обновить» (или сама — на странице входа, пока никто не вошёл). */
(function (G) {
  'use strict';
  var U = G.U, h = U.h, I = G.Icon, A = G.App;
  var PWA = G.PWA = { event: null, waiting: null };
  var web = /^https?:$/.test(location.protocol), ua = navigator.userAgent || '';
  var ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  PWA.installed = function () {
    try { return ['standalone', 'minimal-ui', 'window-controls-overlay'].some(function (m) { return window.matchMedia('(display-mode: ' + m + ')').matches; }) || navigator.standalone === true; } catch (e) { return false; }
  };

  if (web) {
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); PWA.event = e; redraw(); });
    window.addEventListener('appinstalled', function () { PWA.event = null; redraw(); U.toast('Курс установлен. Открывайте его значком, как обычное приложение', 'ok', 5000); });
    // манифест подключается отсюда: при открытии из папки браузер показал бы ошибку доступа к файлу
    document.head.appendChild(h('link', { rel: 'manifest', href: 'manifest.webmanifest' }));
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', function () {
        var w = reg.installing; if (!w) return;
        w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
      });
      // приложение могут не закрывать неделями — проверяем обновление при возвращении к нему, не чаще раза в час
      var last = Date.now();
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && Date.now() - last > 3600000) { last = Date.now(); reg.update().catch(function () { }); } });
    }).catch(function (e) { PWA.error = e && e.message; });
  }

  /* ---------------- обновление ---------------- */
  var going = false;
  function apply() {
    if (going || !PWA.waiting) return; going = true;
    if (A.user && !G.Store.paused) A.save();
    navigator.serviceWorker.addEventListener('controllerchange', function () { location.reload(); });
    PWA.waiting.postMessage('activate');
  }
  PWA.update = apply;
  function offer(w) {
    PWA.waiting = w;
    var typed = U.qsa('#view input').some(function (i) { return i.type !== 'checkbox' && i.value; });
    if (!A.user && !typed && !U.qs('.modal-ov')) { apply(); return; }
    if (U.qs('.pwa-new')) return;
    var bar = h('div.pwa-new', { role: 'status' }, I('refresh', 18), h('span', 'Вышло обновление курса. Прогресс сохранится.'),
      h('button.btn.small.primary', { onclick: apply }, 'Обновить'), h('button.icon-btn', { title: 'Позже: обновление включится при следующем запуске', 'aria-label': 'Позже', onclick: function () { bar.remove(); } }, I('x', 16)));
    document.body.appendChild(bar);
  }

  /* ---------------- установка ---------------- */
  PWA.install = function () {
    var e = PWA.event;
    if (!e) { how(); return; }
    PWA.event = null;
    e.prompt();
    if (e.userChoice) e.userChoice.then(redraw);
  };
  function how() {
    var steps = ios
      ? ['Откройте этот сайт в Safari.', 'Нажмите «Поделиться» — квадрат со стрелкой вверх.', 'Выберите «На экран „Домой“» и нажмите «Добавить».']
      : /Android/.test(ua) ? ['Откройте меню браузера — три точки.', 'Выберите «Установить приложение» или «Добавить на главный экран».', 'Подтвердите установку.']
        : ['Откройте сайт в Chrome или Edge.', 'Нажмите значок установки справа в адресной строке или меню браузера → «Установить».', 'Подтвердите установку.'];
    U.modal('Как установить курс', h('div', h('ol', steps.map(function (s) { return h('li', s); })), ios ? iosNote() : h('p.muted.small', 'Если такого пункта нет, браузер или политика организации не разрешают установку. Курс продолжит работать на сайте.')));
  }
  // На iPhone и iPad у установленного приложения своё хранилище — прогресс из Safari сам не перейдёт
  function iosNote() {
    return U.note('warn', 'alert', h('b', 'Сначала сохраните копию прогресса'), h('div.small', 'На iPhone и iPad приложение хранит данные отдельно от Safari. Скачайте копию здесь, а в приложении войдите под тем же именем и нажмите Профиль → «Загрузить из файла».'),
      A.user ? h('div.row-btns.small-gap', h('button.btn.small', { onclick: function () { A.backupFile(); } }, I('download', 16), 'Скачать копию')) : null);
  }
  function body() {
    if (!web) return [h('p.muted', 'Курс открыт из папки и уже работает без интернета. Установить значком на рабочий стол или телефон можно с сайта:'), h('p', h('a', { href: 'https://kutya001.github.io/SQL-Study/', target: '_blank', rel: 'noopener' }, 'kutya001.github.io/SQL-Study')), h('p.muted.small', 'У сайта своё хранилище. Прогресс переносится файлом: «Скачать копию» здесь, «Загрузить из файла» там.')];
    if (PWA.installed()) return [h('p', I('check-circle', 18), ' Курс открыт как приложение. Он запускается и без интернета, обновляется сам.')];
    return [h('p.muted', 'Значок на рабочем столе или на экране телефона, отдельное окно, работа без интернета.' + (ios ? '' : ' Прогресс остаётся на месте: приложение использует то же хранилище, что и этот браузер.')),
      ios ? iosNote() : null, h('div.row-btns', h('button.btn.primary', { onclick: PWA.install }, I('download', 18), PWA.event ? 'Установить' : 'Как установить'))];
  }
  PWA.profileCard = function () { return h('div.card.pad.pwa-card', { 'data-guide': 'prof-app' }, h('h3', 'Приложение'), h('div.pwa-body', body())); };
  // На главной — один раз и только если браузер готов установить
  PWA.homeCard = function () {
    var hid; try { hid = localStorage.getItem('sqlkurs.pwaHide'); } catch (e) { }
    if (!PWA.event || hid || PWA.installed()) return null;
    var box = h('div.guide-offer.pwa-offer', h('div.go-ic', I('download', 22)), h('div.go-t', h('b', 'Установить курс как приложение?'), h('div.muted.small', 'Значок на экране, работа без интернета. Прогресс останется на месте.')),
      h('div.row-btns', h('button.btn.primary.small', { onclick: function () { PWA.install(); box.remove(); } }, 'Установить'), h('button.btn.ghost.small', { onclick: function () { try { localStorage.setItem('sqlkurs.pwaHide', '1'); } catch (e) { } box.remove(); } }, 'Не сейчас')));
    return box;
  };
  function redraw() {
    U.qsa('.pwa-body').forEach(function (b) { U.clear(b); body().forEach(function (x) { if (x) b.appendChild(x); }); });
    if (!PWA.event) U.qsa('.pwa-offer').forEach(function (b) { b.remove(); });
  }
})(window);
