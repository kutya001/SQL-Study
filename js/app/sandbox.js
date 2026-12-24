/* Песочница: свободные запросы к личной копии базы (глобальный объект Sandbox и страница #/sandbox).

   Здесь один долгий сеанс, как окно запроса в SSMS (T.newSession на копии базы): временные таблицы, SET и открытая
   транзакция живут от запуска к запуску, можно создать свою базу. Уроки и задачи этих изменений не видят.
   Изменения живут до кнопки «Вернуть исходные данные» и переживают закрытие страницы: в памяти браузера
   хранится не сама база, а журнал удачных скриптов, которые что-то изменили. При следующем открытии
   он проигрывается заново — с теми же датами, что и в первый раз.
     localStorage['sqlkurs.sandbox.<логин>.<база>'] = { v: 1, items: [{ at, now, db, sql, err }] }
       at — когда выполнен (порядок между базами), now — «сейчас» для GETDATE(), db — из какой базы запущен,
       err — часть пакетов была с ошибкой.
   Объём — до 200 КБ на базу. Если скрипт из журнала больше не выполняется, эта база начинается с исходных данных
   и песочница говорит об этом. В прогресс ученика журнал не входит. */
(function (G) {
  'use strict';
  var U = G.U, h = U.h, I = G.Icon, A = G.App, T = G.TSQL, P = G.Packs, PF = G.PackFormat, Grid = G.Grid, C = G.COURSE, SB = G.Sandbox = {};
  var MAX = 200 * 1024, KEY = 'sqlkurs.sandbox.', SYSTEM = { master: 1, model: 1, msdb: 1, tempdb: 1 };
  var W = null;   // мир песочницы: { uid, src: { имя: исходная база }, S: сеанс, loose, failed, full }

  /* ================= Журнал ================= */
  function key(packId) { return KEY + A.user.id + '.' + packId; }
  function read(packId) {
    try { var j = JSON.parse(localStorage.getItem(key(packId)) || 'null'); return j && Array.isArray(j.items) ? j.items : []; } catch (e) { return []; }
  }
  function append(packId, list) {
    var items = read(packId).concat(list), text = JSON.stringify({ v: 1, items: items });
    if (text.length > MAX) return false;
    try { localStorage.setItem(key(packId), text); return true; } catch (e) { return false; }
  }
  function names(sql) { return (G.Checker.stripCode(sql).match(/#\w+/g) || []).map(function (x) { return x.toLowerCase(); }); }

  /* ================= Копии баз ================= */
  function low(p) { return p.dbName.toLowerCase(); }
  function today(p) { return p && p.today != null ? p.today : T.localNow(); }
  function fresh() {
    var w = { uid: A.user.id, src: {}, S: null, loose: [], failed: null, full: false }, dbs = {}, first = P.get('bank') || P.all()[0];
    P.all().forEach(function (p) { w.src[low(p)] = dbs[low(p)] = PF.getDb(p); });
    // остальные базы движок скопирует сам, когда их начнут менять
    w.S = T.newSession(T.cloneDb(w.src[low(first)]), { write: true, dbs: dbs });
    return w;
  }
  function exec(w, sql, dbName, now) { var db = w.S.dbs[String(dbName).toLowerCase()]; if (db) w.S.db = db; return T.execute(sql, w.S.db, { session: w.S, write: true, now: now }); }
  function world() {
    if (W && W.uid === A.user.id && P.all().every(function (p) { return W.src[low(p)] === PF.getDb(p); })) return W;
    var w, list, failed = null, again = true;
    while (again) {
      again = false; w = fresh(); list = [];
      P.all().forEach(function (p) { read(p.id).forEach(function (x) { list.push({ p: p, x: x }); }); });
      list.sort(function (a, b) { return a.x.at - b.x.at; });
      for (var i = 0; i < list.length && !again; i++) {
        var it = list[i], r = exec(w, it.x.sql, it.x.db || it.p.dbName, it.x.now);
        if (!r.error || it.x.err) continue;
        // эта база начинается с исходных данных, остальные повторяем без неё; скрипты показываем, чтобы их можно было забрать
        var own = read(it.p.id);
        failed = { pack: it.p, n: own.map(function (x) { return x.at; }).indexOf(it.x.at) + 1, all: own.length, error: r.error, text: own.map(function (x) { return '-- ' + U.fmtDate(new Date(x.at).toISOString()) + '\n' + x.sql.trim(); }).join('\nGO\n\n') };
        try { localStorage.removeItem(key(it.p.id)); } catch (e) { return (W = fresh()); }
        again = true;
      }
    }
    w.failed = failed;
    // новое подключение: незавершённая транзакция прошлого раза отменяется, временные таблицы и SET не переносятся
    if (w.S.tran.count) T.execute('ROLLBACK;', w.S.db, { session: w.S, write: true });
    w.S = T.newSession(w.S.home, { write: true, dbs: w.S.dbs });
    return (W = w);
  }
  // Базы, созданные учеником (CREATE DATABASE): для страницы они такие же, как учебные, только без описания
  function ownPacks() {
    var w = world();
    return Object.keys(w.S.dbs).filter(function (k) { return !w.src[k] && !SYSTEM[k]; }).map(function (k) {
      return { id: 'own.' + k, dbName: w.S.dbs[k].name, title: 'создана вами', own: true, icon: 'database', tables: [], relations: [], pks: {}, layout: {}, examples: [], today: null };
    });
  }
  SB.db = function (pack) { return world().S.dbs[low(pack)] || null; };
  SB.tran = function () { return world().S.tran.count; };
  // Описание базы песочницы (таблицы, столбцы, связи) — для панели схемы, подсказок редактора и схемы связей
  SB.view = function (pack) { return A.packView(pack, SB.db(pack) || { name: pack.dbName, tables: {} }, { liveOpts: { dbs: world().S.dbs, now: pack.today != null ? pack.today : undefined } }); };
  // Чем база песочницы отличается от исходной
  SB.diff = function (pack) {
    var was = world().src[low(pack)], db = SB.db(pack);
    if (!db) return [{ kind: 'database', name: pack.dbName, state: 'dropped' }];
    return !was || was === db ? [] : T.dbDiff(was, db);
  };
  // Вернуть исходные данные базы. Созданные базы пропадают, когда возвращают ту базу, из которой их создали
  SB.reset = function (pack) { try { localStorage.removeItem(key(pack.id)); } catch (e) { } W = null; };
  SB.forget = function () { W = null; };   // забыть копии: соберутся заново из журнала

  SB.run = function (sql, pack) {
    var w = world(), S = w.S, now = today(pack), before = {}, was = S.tran.count, k, start = SB.db(pack);
    for (k in S.dbs) before[k] = T.cloneDb(S.dbs[k]);
    if (start) S.db = start;
    var res = A.runSQL(sql, { sandbox: true, pack: pack.id, db: S.db, xo: { session: S, write: true, now: now } }), changed = res.changed || (was && !S.tran.count);
    if (changed) {
      res.diff = [];
      Object.keys(S.dbs).forEach(function (n) {
        if (SYSTEM[n]) return;
        if (!before[n]) { res.diff.push({ kind: 'database', name: S.dbs[n].name, state: 'new' }); before[n] = { name: S.dbs[n].name, tables: {} }; }
        T.dbDiff(before[n], S.dbs[n]).forEach(function (d) { if (S.dbs[n] !== S.db) d.name = S.dbs[n].name + '.' + d.name; res.diff.push(d); });
      });
      Object.keys(before).forEach(function (n) { if (!S.dbs[n] && !SYSTEM[n]) res.diff.push({ kind: 'database', name: before[n].name, state: 'dropped' }); });
      res.changed = true;
      var made = res.diff.filter(function (d) { return d.kind === 'table' && d.state === 'new'; }).length;
      if (made) { A.user.stats.ownTables = (A.user.stats.ownTables || 0) + made; A.checkAchievements(); A.save(); }
    }
    // --- журнал: скрипт что-то изменил или идёт внутри открытой транзакции. Хранится у той учебной базы, где закончился запуск
    var tmp = names(sql), item = { at: Date.now(), now: now, db: pack.dbName, sql: sql }; if (res.errors.length) item.err = 1;
    if (changed || was || S.tran.count) {
      var home = P.all().filter(function (p) { return S.db === S.dbs[low(p)]; })[0] || (!pack.own && pack) || P.get('bank');
      // скрипт берёт данные из #таблицы, созданной раньше, — её создание тоже нужно повторить
      var need = [], left = [];
      w.loose.forEach(function (x) { (x.tmp.some(function (n) { return tmp.indexOf(n) >= 0; }) ? need : left).push(x); });
      w.loose = left;
      if (!w.full && !append(home.id, need.map(function (x) { return x.item; }).concat([item]))) {
        w.full = true;
        U.toast('Журнал песочницы заполнен: новые изменения проживут до закрытия страницы. Чтобы начать заново, верните исходные данные.', 'warn', 8000);
      }
    } else if (tmp.length && !item.err) { w.loose.push({ tmp: tmp, item: item }); if (w.loose.length > 30) w.loose.shift(); }
    return res;
  };

  /* ================= Страница ================= */
  A.route(/^#\/sandbox(?:\/([\w-]+))?$/, function (view, pid) {
    var u = A.user;
    var packs = A.activePacks().slice();
    if (pid && A.pack(pid) && packs.indexOf(A.pack(pid)) < 0) packs.push(A.pack(pid));
    var cur = pid && A.pack(pid) ? A.pack(pid) : (A.pack(u.settings.sandboxDb) && packs.indexOf(A.pack(u.settings.sandboxDb)) >= 0 ? A.pack(u.settings.sandboxDb) : packs[0]), seen = cur;
    var page = h('div.page.wide'); view.appendChild(page);
    var dbSel = h('select.inp.db-sel', { title: 'Текущая база данных (как в SSMS). Можно переключать командой USE ИмяБазы;' }), own = [];
    function drawDbs() { own = ownPacks(); U.clear(dbSel); P.all().filter(function (p) { return packs.indexOf(p) >= 0; }).concat(own).forEach(function (p) { dbSel.appendChild(h('option', { value: p.id }, p.dbName + ' — ' + p.title)); }); dbSel.value = cur.id; }
    page.appendChild(h('div.card-head', h('h1', 'Песочница'), h('div.sb-tools', h('label.inline.db-pick', { 'data-guide': 'db-pick' }, I('database', 18), dbSel), U.info('Как пользоваться песочницей', function () {
      return h('div', h('p', 'Свободные запросы к учебной базе. F5 / Ctrl+Enter — выполнить; выделите часть текста, чтобы выполнить только её.'),
        h('p', 'База здесь — ваша личная копия. Создавайте таблицы, меняйте и удаляйте строки: на уроки и задачи это не влияет. Изменения сохраняются в этом браузере, пока вы не нажмёте «Вернуть исходные данные».'),
        h('p', 'Запуски связаны между собой, как в одном окне SSMS: ', h('code', '#таблицы'), ' и открытая транзакция живут, пока открыта страница курса.'),
        P.all().length > 1 ? h('p', 'К таблице другой базы обращайтесь по полному имени ', h('code', 'ИмяБазы.dbo.Таблица'), ' (базы: ' + P.all().map(function (p) { return p.dbName; }).join(', ') + ') или переключайтесь командой ', h('code', 'USE ИмяБазы;'), '.') : null);
    }))));
    var state = h('div.sb-state', { 'data-guide': 'sandbox-state' }); page.appendChild(state);
    var lay = h('div.sandbox'); page.appendChild(lay);
    var main = h('div.sb-main'), res = h('div.task-res', { 'data-guide': 'result' }), pvArea = h('div.tw-preview');
    var ed, side;
    lay.appendChild(main);
    // полоска над редактором: копия базы, сколько изменено, «Вернуть исходные данные»
    function drawState() {
      U.clear(state);
      var w = world(), d = SB.diff(cur), n = G.DbDiff.count(d);
      if (w.failed) {
        var f = w.failed, note = U.note('warn', 'alert', h('b', 'Прошлые изменения повторить не удалось'), h('div.small', 'Скрипт ' + f.n + ' из ' + f.all + ' остановился с ошибкой ' + f.error.number + ': ' + f.error.message + ' База ' + f.pack.dbName + ' начата с исходных данных.'),
          h('div.row-btns.small-gap', h('button.btn.small', { type: 'button', onclick: function () {
            var p = h('pre.code'); p.innerHTML = G.highlightSQL(f.text);
            U.modal('Мои прошлые скрипты', p, [{ text: 'Скопировать', onclick: function () { U.copy(f.text).then(function (ok) { U.toast(ok ? 'Скопировано' : 'Скопировать не удалось', ok ? 'ok' : 'warn'); }); return false; } }, { text: 'Закрыть', primary: true }]);
          } }, I('list', 16), 'Мои скрипты'), h('button.btn.small.ghost', { type: 'button', onclick: function () { w.failed = null; drawState(); } }, 'Понятно')));
        state.appendChild(note);
      }
      if (SB.tran()) state.appendChild(U.note('warn.sb-tran', 'clock', h('b', 'Открыта транзакция'), h('div.small', 'Изменения пока не закреплены. Выполните ', h('code', 'COMMIT;'), ', чтобы сохранить их, или ', h('code', 'ROLLBACK;'), ', чтобы отменить. После закрытия страницы сервер отменит их сам.')));
      state.appendChild(h('div.sb-copy' + (n ? '.on' : ''), I('copy', 16), h('span', n ? h('b', 'Ваша копия изменена') : 'Ваша личная копия базы: меняйте что угодно', n ? h('span.muted.small', ' · изменений: ' + n) : null),
        n ? h('div.row-btns', h('button.btn.small', { type: 'button', title: 'Чем ваша копия отличается от исходной базы', onclick: function () { var m = U.modal('Чем ваша копия отличается от исходной', G.DbDiff.view(SB.diff(cur))); m.el.classList.add('solid', 'wide'); } }, I('eye', 16), h('span.bl', 'Что изменено')),
          h('button.btn.small', { type: 'button', title: 'Отменить все изменения и вернуть учебную базу ' + cur.dbName, 'data-guide': 'sandbox-reset', onclick: reset }, I('undo', 16), h('span', 'Вернуть ', h('span.d-only', 'исходные '), 'данные'))) : null));
    }
    function reset() {
      U.confirm('Вернуть исходные данные?', 'База ' + U.esc(cur.dbName) + ' станет такой, какой была в начале. Созданные таблицы и все изменения пропадут, текст запроса в редакторе останется.', 'Вернуть').then(function (ok) {
        if (!ok) return;
        SB.reset(cur); refresh(); U.clear(res); U.toast('Исходные данные возвращены', 'ok');
      });
    }
    function refresh() { drawDbs(); seen = SB.view(cur); drawState(); drawSide(); ed.setSchema(seen.tables); }
    function drawSide() {
      var ns = h('div.tw-side.sb-side', { 'data-guide': 'schema-panel' }, G.SchemaPanel.create(seen, { onPick: function (name) { ed.insert(name); ed.focus(); }, onPreview: function (name) { A.showPreviewIn(pvArea, seen, name); } }).el);
      if (side) lay.replaceChild(ns, side); else lay.appendChild(ns); side = ns;
      U.clear(pvArea);
    }
    var sel = h('select.inp', { title: 'Готовые примеры запросов к этой базе', 'data-guide': 'examples' }), examples = [];
    function drawExamples() {
      U.clear(sel); examples = cur.examples.concat((C.sandbox || []).filter(function (x) { return (x.pack || 'bank') === cur.id; }));
      sel.appendChild(h('option', { value: '' }, examples.length ? 'Вставить пример…' : 'Примеров нет'));
      examples.forEach(function (p, i) { sel.appendChild(h('option', { value: i }, p.title)); });
    }
    sel.addEventListener('change', function () { if (sel.value !== '') { ed.setValue(examples[+sel.value].sql); save(); sel.value = ''; } });
    function setCur(p) {
      cur = p; if (!p.own) { u.settings.sandboxDb = p.id; A.save(); }
      refresh(); drawExamples();
      if (!p.own) history.replaceState(null, '', '#/sandbox/' + p.id);
    }
    dbSel.addEventListener('change', function () { var v = dbSel.value; setCur(A.pack(v) || own.filter(function (p) { return p.id === v; })[0] || cur); });
    var save = U.debounce(function () { u.sandbox = ed.getValue(); A.save(); }, 800);
    ed = G.Editor.create(main, { value: u.sandbox, minLines: 10, maxLines: 30, schema: cur.tables, onRun: function (s) { run(s.sql); }, onChange: save });
    ed.el.setAttribute('data-guide', 'editor');
    // для экскурсии «Таблица результата»: если редактор пуст — подставить простой запрос; затем выполнить
    A.sandboxDemo = function () {
      if (!document.body.contains(lay)) return false;
      if (!ed.getValue().trim() || !G.Live.ok(ed.getValue())) ed.setValue(seen.tables.length ? 'SELECT TOP (20) *\nFROM ' + seen.tables[seen.tables.length - 1].name + ';' : 'SELECT 1 AS n;');
      run(ed.getValue());
      return true;
    };
    main.appendChild(h('div.task-btns', h('button.btn.primary', { onclick: function () { ed.run(); }, title: 'Выполнить (F5 или Ctrl+Enter). Если выделить часть текста — выполнится только она', 'data-guide': 'run' }, I('play', 16), 'Выполнить'), h('button.btn', { onclick: function () { run(ed.getValue(), true); }, title: 'Выполнить по шагам: FROM → WHERE → GROUP BY → …', 'data-guide': 'trace' }, I('list', 18), 'Пошагово'),
      h('button.btn.ghost.aux.m-only', { title: 'Схема базы: таблицы и столбцы', 'data-guide': 'schema-btn', onclick: function () { A.schemaSheet(seen, function (text) { ed.insert(text); }); } }, I('schema', 18), h('span.bl', 'Схема')), sel));
    main.appendChild(pvArea);
    main.appendChild(res);
    refresh(); drawExamples();
    u.settings.sandboxDb = cur.id;
    function run(sql, trace) {
      if (!String(sql).trim()) { U.toast('Редактор пуст', 'warn'); return; }
      var r = SB.run(sql, cur), S = world().S, now = cur.today != null ? cur.today : undefined;
      var lost = names(sql).some(function (n) { return !new RegExp('\\bINTO\\s+' + n + '\\b', 'i').test(sql); });   // таблица из прошлого запуска: показ в движении её не увидит
      Grid.renderRun(res, r, { trace: true, showTrace: trace, live: lost ? null : { sql: sql, pack: cur.id, db: SB.db(cur), xo: { dbs: S.dbs, now: now } } });
      // USE переключает базу, как в SSMS; база могла и появиться (CREATE DATABASE), и пропасть
      var np = P.all().concat(ownPacks()).filter(function (p) { return S.dbs[low(p)] === S.db; })[0];
      if (np && np.id !== cur.id) { if (!np.own && packs.indexOf(np) < 0) packs.push(np); setCur(np); U.toast('Текущая база: <b>' + U.esc(np.dbName) + '</b>', 'ok', 1800); }
      else if (r.changed || r.openTran || U.qs('.sb-tran', state) || SB.tran()) refresh();
    }
  });
})(window);
