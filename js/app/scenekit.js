/* Анимации уроков: сборка кадров (глобальный объект SceneKit). Без интерфейса — работает и в браузере, и в Node
   (tools/validate-scenes.js). Сценарии — content/scenes/*.js, показ — js/app/scenes.js.

   Сценарий = список кадров. Кадр: { say: пояснение, hl: какой кусок запроса подсветить (текст или [начало, конец]), blocks: [блоки], links: [линии], ask: вопрос перед показом этого кадра }.
   Вопрос: { q, o: [верный ответ, неверные…], why } или { pick: 'что нажать' } — ученик сам отмечает строки, верные помечены в кадре s: 'ok'.
   У каждого элемента блока есть ключ. Элемент с тем же ключом в соседних кадрах плавно переезжает на новое место;
   from: 'блок/ключ' — новый элемент вылетает из другого (если он уже был на экране, from не нужен). Поэтому сценарий описывает только «что на экране», а не движение.
   Блоки:
     table  { id, name, cols, rows: [{ k, c: [ячейки], s, tag, hc: [номера ярких ячеек], g: номер цвета группы, from }], hot: [номера столбцов], note: подпись под таблицей }
     zones  { id, boxes: [{ k, t, sum, s, items: [{ k, t, s, from }] }] }
     tape   { id, name, items: [{ k, t, s, n: подпись под клеткой, from }] }
     axis   { id, name, min, max, ticks: [[x, подпись]], pts: [{ k, x, t, s }], spans: [{ k, a, b, t, s }] }
     big    { id, t, s, from }
   s: 'ok' — подходит, 'out' — отброшен, 'dim' — не участвует, 'hot' — в центре внимания. */
(function (G) {
  'use strict';
  var K = G.SceneKit = {}, T = G.TSQL, TY = T.TY;
  // Сценарии — в content/scenes/*.js. Общая маленькая база: все ответы на экране считает настоящий движок курса
  G.SCENES = { modules: {}, lessons: {}, db: {
    Clients: { cols: 'ClientID int, LastName text, City text, ClientType text, Email text, Phone text', rows: [
      [1, 'Асанов', 'Бишкек', 'Физлицо', 'asanov@mail.kg', '0555 11'], [2, 'Петрова', 'Ош', 'ИП', null, '0700 22'], [3, 'Токтоев', 'Бишкек', 'ИП', 'tok@bk.ru', null],
      [4, 'Ким', 'Нарын', 'Физлицо', null, null], [5, 'Исаева', 'Ош', 'Физлицо', 'isa@mail.kg', '0777 55'], [6, 'Орозов', 'Бишкек', 'Физлицо', 'oroz@bk.ru', '0550 66']] },
    Accounts: { cols: 'AccountID int, ClientID int, Currency text, Balance int', rows: [[101, 1, 'KGS', 5000], [102, 1, 'USD', 300], [103, 2, 'KGS', 12000], [104, 3, 'KGS', 800], [105, 5, 'USD', 700]] },
    Payments: { cols: 'PayID int, AccountID int, Category text, Amount int', rows: [[1, 101, 'Еда', 300], [2, 101, 'Такси', 150], [3, 103, 'Еда', 700], [4, 104, 'Связь', 200], [5, 103, 'Такси', 250], [6, 101, 'Еда', 500], [7, 104, 'Еда', 100]] },
    Staff: { cols: 'EmployeeID int, FullName text, Dept text, Salary int, Bonus int, ManagerID int', rows: [
      [1, 'Айгуль', 'Продажи', 90, 20, null], [2, 'Бакыт', 'Продажи', 60, null, 1], [3, 'Вера', 'ИТ', 80, 10, 1], [4, 'Данияр', 'ИТ', 60, null, 3], [5, 'Елена', 'Продажи', 50, 5, 2], [6, 'Жибек', 'ИТ', 40, 0, 3]] }
  } };
  function typeOf(s) {
    var m = /^(\w+)(?:\((\d+)(?:,(\d+))?\))?$/.exec(s);
    if (m[1] === 'int') return TY.int();
    if (m[1] === 'dec') return TY.dec(+m[2] || 18, +m[3] || 0);
    if (m[1] === 'date') return TY.date();
    if (m[1] === 'datetime') return TY.datetime();
    return TY.str(+m[2] || 50, true);
  }
  K.db = function (spec) {
    var db = { tables: {} };
    Object.keys(spec).forEach(function (n) {
      var cols = spec[n].cols.split(/,(?![^(]*\))/).map(function (c) { var p = c.trim().split(/\s+/); return { name: p[0], type: typeOf(p[1] || 'text') }; });
      db.tables[n.toLowerCase()] = { name: n, columns: cols, rows: spec[n].rows.map(function (r) { return r.map(function (v, i) { var k = cols[i].type.kind; return v !== null && typeof v === 'string' && (k === 'date' || k === 'datetime') ? T.parseDateStr(v, k) : v; }); }) };
    });
    var pks = {}, rel = []; Object.keys(spec).forEach(function (n) { if (spec[n].pk) pks[n] = spec[n].pk; Object.keys(spec[n].fk || {}).forEach(function (c) { rel.push([n + '.' + c, spec[n].fk[c]]); }); });
    db.name = 'Demo'; T.attachKeys(db, pks, rel);
    return db;
  };
  K.NOW = Date.UTC(2026, 10, 2, 10, 0, 0);   // «сейчас» в сценах — одно и то же для всех
  K.show = function (v) { return v === null || v === undefined ? 'NULL' : String(v); };

  // Контекст одного показа: p — выбранные параметры
  K.context = function (spec, p) {
    var X = { p: p }, db = K.db(spec);
    X.run = function (sql) {
      var r = T.execute(sql, db, {});
      if (r.error) return { err: r.error, cols: [], rows: [], text: 'Сообщение ' + r.error.number + ': ' + r.error.message };
      var rs = r.results[r.results.length - 1];
      return { cols: rs.columns.map(function (c) { return /Отсутствует имя/.test(c) ? '' : c; }), rows: rs.rows.map(function (x) { return x.map(K.show); }) };
    };
    /* Сцены, где данные меняются: W = X.work(); W.run('UPDATE …') — на своей копии базы, изменения копятся от вызова к вызову.
       W.run → { err, cols, rows, msgs: [сообщения], errs: [ошибки] }; W.table('Clients') → { cols, rows } — что сейчас в таблице;
       W.diff() → T.dbDiff с начала работы. Ключи таблиц сцены: { cols, rows, pk: 'ClientID', fk: { ClientID: 'Clients.ClientID' } }. */
    X.work = function (setup) {
      var base = T.cloneDb(db), W = { db: base }, start, S;
      if (setup) { var r0 = T.execute(setup, base, { write: true, now: K.NOW }); if (r0.error) throw new Error('подготовка сцены: ' + r0.error.message); }
      start = T.cloneDb(base); S = T.newSession(base, { write: true, now: K.NOW });
      W.run = function (sql) {
        var r = T.execute(sql, base, { session: S }), rs = r.results[r.results.length - 1];
        return { err: r.error, text: r.error ? 'Сообщение ' + r.error.number + ': ' + r.error.message : '', errs: r.errors, msgs: r.messages, cols: rs ? rs.columns.map(function (c) { return /Отсутствует имя/.test(c) ? '' : c; }) : [], rows: rs ? rs.rows.map(function (x) { return x.map(K.show); }) : [] };
      };
      W.table = function (name) { return W.run('SELECT * FROM ' + name); };
      W.diff = function () { return T.dbDiff(start, base); };
      return W;
    };
    X.val = function (expr) { var r = X.run('SELECT ' + expr); return r.err ? r.text : r.rows[0][0]; };
    X.col = function (sql) { return X.run(sql).rows.map(function (r) { return r[0]; }); };
    /* ---- блоки ---- */
    X.t = function (id, name, cols, rows, o) { var b = { type: 'table', id: id, name: name, cols: cols, rows: rows.map(function (r, i) { return Array.isArray(r) ? { k: String(i), c: r } : r; }) }; for (var k in o || {}) b[k] = o[k]; return b; };
    // исходная таблица; ключ строки — первый столбец
    X.src = function (name, show, o) {
      var key = db.tables[name.toLowerCase()].columns[0].name, all = show || db.tables[name.toLowerCase()].columns.map(function (c) { return c.name; });
      var r = X.run('SELECT ' + key + ', ' + all.join(', ') + ' FROM ' + name);
      return X.t(name, name, all.slice(), r.rows.map(function (x) { return { k: x[0], c: x.slice(1) }; }), o);
    };
    X.res = function (sql, o) {
      var r = X.run(sql); o = o || {};
      if (r.err) return { type: 'big', id: 'res', t: r.text, s: 'out' };
      return X.t('res', o.name || 'Результат', r.cols, r.rows.map(function (c, i) { return { k: o.key ? o.key(c, i) : String(i), c: c, from: o.from ? o.from(c, i) : null }; }), { result: true });
    };
    X.big = function (t, s, from, id) { return { type: 'big', id: id || 'big', t: t, s: s, from: from }; };
    X.tape = function (id, name, list, f) { return { type: 'tape', id: id, name: name, items: (typeof list === 'string' ? list.split('') : list).map(function (t, i) { var it = { k: String(i), t: t, n: String(i + 1) }; if (f) { var a = f(i, t); for (var k in a || {}) it[k] = a[k]; } return it; }) }; };
    X.zones = function (id, boxes) { return { type: 'zones', id: id, boxes: boxes }; };
    // таблица из запроса: первый столбец — ключ строки, на экран не выводится
    X.q = function (id, name, sql, o) {
      var r = X.run(sql); if (r.err) throw new Error(r.text + ' — ' + sql);
      return X.t(id, name, r.cols.slice(1), r.rows.map(function (x) { return { k: x[0], c: x.slice(1) }; }), o);
    };
    // копия таблицы: f(строка, номер) возвращает добавки к строке, null — убрать строку
    X.mark = function (b, f, o) {
      var c = {}; for (var k in b) c[k] = b[k]; for (k in o || {}) c[k] = o[k];
      c.rows = b.rows.map(function (r, i) { var a = f ? f(r, i) : {}; if (a === null) return null; var n = {}; for (var q in r) if (q !== 'from') n[q] = r[q]; for (q in a || {}) n[q] = a[q]; return n; }).filter(Boolean);
      return c;
    };
    // добавить столбец справа
    X.add = function (b, name, vals, o) { return X.mark(b, function (r, i) { return { c: r.c.concat([K.show(vals[i])]), hc: [r.c.length] }; }, Object.assign({ cols: b.cols.concat([name]) }, o || {})); };
    X.f = function (say, blocks, o) { var f = { say: say, blocks: [].concat(blocks) }; for (var k in o || {}) f[k] = o[k]; return f; };
    X.ask = function (q, options, why) { return { q: q, o: options, why: why }; };

    /* ---- «Кино» одной таблицы: FROM → WHERE → SELECT → DISTINCT → ORDER BY → TOP ----
       o: { t, show, where, parts: [части условия], select: [выражения], distinct, order, top, page: [пропустить, взять], say: { from, test, … }, ask: { where | order | top: вопрос } } */
    X.film = function (o) {
      var key = db.tables[o.t.toLowerCase()].columns[0].name, say = o.say || {}, ask = o.ask || {}, sel = o.select || o.show || ['*'], fr = [];
      var from = ' FROM ' + o.t, wh = o.where ? ' WHERE ' + o.where : '', ord = o.order ? ' ORDER BY ' + o.order : '';
      var sql = 'SELECT ' + (o.distinct ? 'DISTINCT ' : '') + (o.top ? o.top + ' ' : '') + sel.join(', ') + '\nFROM ' + o.t + (o.where ? '\nWHERE ' + o.where : '') + (o.order ? '\nORDER BY ' + o.order : '') + (o.page ? '\nOFFSET ' + o.page[0] + ' ROWS FETCH NEXT ' + o.page[1] + ' ROWS ONLY' : '');
      var b = X.src(o.t, o.show);
      fr.push(X.f(say.from || '**FROM** — берём все строки таблицы `' + o.t + '`.', b, { hl: 'FROM ' + o.t }));
      if (o.where) {
        var v = X.run('SELECT CASE WHEN ' + o.where + ' THEN 1 WHEN NOT (' + o.where + ') THEN 0 ELSE 2 END' + (o.parts || []).map(function (p) { return ', CASE WHEN ' + p + ' THEN 1 WHEN NOT (' + p + ') THEN 0 ELSE 2 END'; }).join('') + from).rows, SIGN = ['✕', '✓', '?'], WORD = ['✕ нет', '✓ да', '? неизвестно'];
        if (o.parts) {
          b = X.mark(b, function (r, i) { return { c: r.c.concat(o.parts.map(function (_, j) { return SIGN[+v[i][j + 1]]; })), hc: o.parts.map(function (_, j) { return r.c.length + j; }) }; }, { cols: b.cols.concat(o.parts) });
          fr.push(X.f(say.parts || 'Сначала сервер проверяет каждую часть условия отдельно.', b, { hl: 'WHERE ' + o.where }));
        }
        fr.push(X.f(say.test || '**WHERE** проверяет каждую строку. Остаются только те, где ответ «да».', X.mark(b, function (r, i) { return { s: +v[i][0] === 1 ? 'ok' : 'out', tag: WORD[+v[i][0]] }; }), { hl: 'WHERE ' + o.where, ask: ask.where || { pick: 'Нажмите на строки, которые пройдут условие' } }));
        b = X.mark(b, function (r, i) { return +v[i][0] === 1 ? { c: r.c.slice(0, r.c.length - (o.parts || []).length), hc: null } : null; }, o.parts ? { cols: b.cols.slice(0, b.cols.length - o.parts.length) } : {});
        fr.push(X.f(say.where || (b.rows.length ? 'Остальные строки отброшены. Осталось: ' + b.rows.length + '.' : 'Не осталось ни одной строки.'), b, { hl: 'WHERE ' + o.where }));
      }
      var order0 = X.run('SELECT ' + key + ', ' + sel.join(', ') + from + wh), pos = {};
      order0.rows.forEach(function (r) { pos[r[0]] = r.slice(1); });
      function proj(x) { return X.mark(x, function (r) { return { c: pos[r.k] }; }, { cols: order0.cols.slice(1) }); }
      var b0 = b, late = o.order && !o.distinct;   // сортировать удобнее, пока видны все столбцы
      if (o.select) {
        if (say.pre !== false) fr.push(X.f(say.pre || '**SELECT** выбирает столбцы.', X.mark(b, null, { hot: b.cols.map(function (c, i) { return sel.some(function (e) { return new RegExp('\\b' + c + '\\b').test(e); }) ? i : -1; }).filter(function (i) { return i >= 0; }) }), { hl: sel.join(', ') }));
        b = proj(b0); fr.push(X.f(say.select || 'Лишние столбцы убраны. В самой таблице ничего не изменилось.', b, { hl: sel.join(', ') }));
      }
      if (o.distinct) {
        var seen = {}, dup = {};
        b.rows.forEach(function (r) { var q = r.c.join('\u0001'); if (seen[q]) dup[r.k] = 1; else seen[q] = 1; });
        fr.push(X.f(say.dup || '**DISTINCT** ищет одинаковые строки. Повторы помечены.', X.mark(b, function (r) { return dup[r.k] ? { s: 'out', tag: 'повтор' } : { s: 'ok' }; }), { hl: 'DISTINCT', ask: ask.distinct }));
        b = X.mark(b, function (r) { return dup[r.k] ? null : {}; });
        fr.push(X.f(say.distinct || 'От каждой одинаковой группы осталась одна строка.', b, { hl: 'DISTINCT' }));
      }
      if (o.order) {
        var ks = o.distinct ? null : X.col('SELECT ' + key + (sel[0] === '*' ? '' : ', ' + sel.join(', ')) + from + wh + ord), by = {};
        if (ks) b.rows.forEach(function (r) { by[r.k] = r; });
        else { var want = X.run(sql).rows.map(function (r) { return r.join('\u0001'); }); b.rows.forEach(function (r) { by[want.indexOf(r.c.join('\u0001'))] = r; }); ks = want.map(function (_, i) { return i; }); }
        b = X.mark(b, null); b.rows = ks.map(function (k) { return by[k]; }).filter(Boolean);
        fr.push(X.f(say.order || '**ORDER BY** расставил строки по порядку.', b, { hl: 'ORDER BY ' + o.order, ask: ask.order }));
      }
      if (o.top || o.page) {
        var fin = X.run(sql).rows.length, sk = o.page ? o.page[0] : 0, hl = o.top || 'OFFSET ' + o.page[0] + ' ROWS FETCH NEXT ' + o.page[1] + ' ROWS ONLY';
        fr.push(X.f(say.cut || (o.page ? 'Пропускаем первые ' + sk + ', берём следующие ' + o.page[1] + '.' : 'Отрезаем всё, что ниже.'), X.mark(b, function (r, i) { return i >= sk && i < sk + fin ? { s: 'ok' } : { s: 'out', tag: i < sk ? 'пропуск' : 'отрезано' }; }), { hl: hl, ask: ask.top }));
        b = X.mark(b, function (r, i) { return i >= sk && i < sk + fin ? {} : null; });
        fr.push(X.f(say.top || 'В результате ' + fin + ' ' + (fin === 1 ? 'строка' : fin < 5 ? 'строки' : 'строк') + '.', b, { hl: hl }));
      }
      b = X.mark(b, null, { name: 'Результат', result: true });
      fr.push(X.f(say.end || 'Готово: это и есть результат запроса.', b));
      return { sql: sql + ';', frames: fr, final: o.t, sorted: !!o.order };
    };

    /* ---- Вычисляемый столбец: o: { t, show, where, expr, as, steps: [[пояснение, [столбцы]]], say, end } ---- */
    X.calc = function (o) {
      var show = o.show, b = X.src(o.t, show), sql = 'SELECT ' + show.join(', ') + ',\n  ' + o.expr + ' AS ' + o.as + '\nFROM ' + o.t + ';', fr = [X.f(o.from || 'Возьмём строки таблицы `' + o.t + '`.', b, { hl: 'FROM ' + o.t })];
      (o.steps || []).forEach(function (s) { fr.push(X.f(s[0], X.mark(b, null, { hot: s[1].map(function (c) { return show.indexOf(c); }) }), { hl: s[2] || o.expr, ask: s[3] })); });
      var r = X.run(sql), n = show.length;
      if (r.err) { fr.push(X.f(o.say || 'Сервер вернул ошибку.', [b, X.big(r.text, 'out')], { hl: o.expr })); return { sql: sql, frames: fr }; }
      b = X.add(b, o.as, r.rows.map(function (x) { return x[n]; }));
      fr.push(X.f(o.say || 'Выражение посчитано отдельно для каждой строки.', b, { hl: o.expr }));
      fr.push(X.f(o.end || 'Новый столбец есть только в результате. Таблица не изменилась.', X.mark(b, function () { return { hc: null }; }, { name: 'Результат', result: true })));
      return { sql: sql, frames: fr, final: o.t };
    };

    /* ---- Группировка: o: { t, show, by: [столбцы], agg: 'COUNT(*) AS N', aggSrc: столбец, where, having, order, say, ask } ---- */
    X.group = function (o) {
      var key = db.tables[o.t.toLowerCase()].columns[0].name, by = o.by.join(', '), say = o.say || {}, ask = o.ask || {};
      var sql = 'SELECT ' + by + ', ' + o.agg + '\nFROM ' + o.t + (o.where ? '\nWHERE ' + o.where : '') + '\nGROUP BY ' + by + (o.having ? '\nHAVING ' + o.having : '') + (o.order ? '\nORDER BY ' + o.order : '');
      var b = X.src(o.t, o.show), fr = [X.f(say.from || 'Берём строки таблицы `' + o.t + '`.', b, { hl: 'FROM ' + o.t })];
      if (o.where) {
        var ok = X.col('SELECT ' + key + ' FROM ' + o.t + ' WHERE ' + o.where);
        fr.push(X.f(say.where || '**WHERE** отбирает строки ещё до группировки.', X.mark(b, function (r) { return ok.indexOf(r.k) >= 0 ? { s: 'ok' } : { s: 'out' }; }), { hl: 'WHERE ' + o.where }));
        b = X.mark(b, function (r) { return ok.indexOf(r.k) >= 0 ? {} : null; });
      }
      var ix = o.by.map(function (c) { return b.cols.indexOf(c); }), ax = o.aggSrc ? b.cols.indexOf(o.aggSrc) : -1, names = [], gid = function (r) { return ix.map(function (i) { return r.c[i]; }).join(' · '); };
      b.rows.forEach(function (r) { if (names.indexOf(gid(r)) < 0) names.push(gid(r)); });
      fr.push(X.f(say.color || '**GROUP BY ' + by + '** — строки с одинаковым значением красим в один цвет.', X.mark(b, function (r) { return { g: names.indexOf(gid(r)) }; }, { hot: ix }), { hl: 'GROUP BY ' + by, ask: ask.groups }));
      var full = X.run('SELECT ' + by + ', ' + o.agg + ' FROM ' + o.t + (o.where ? ' WHERE ' + o.where : '') + ' GROUP BY ' + by), tot = {};
      full.rows.forEach(function (r) { tot[r.slice(0, ix.length).join(' · ')] = r.slice(ix.length).join(' · '); });
      var boxes = function (sum) { return X.zones('g', names.map(function (n, i) { return { k: n, t: n, g: i, sum: sum ? tot[n] : null, items: b.rows.filter(function (r) { return gid(r) === n; }).map(function (r) { return { k: 'r' + r.k, t: o.item ? o.item(r) : ax >= 0 ? r.c[ax] : r.c[b.cols.length > ix.length ? (ix.indexOf(0) < 0 ? 0 : 1) : 0], from: o.t + '/' + r.k }; }) }; })); };
      fr.push(X.f(say.boxes || 'Каждому значению — своя корзина.', boxes(false), { hl: 'GROUP BY ' + by }));
      fr.push(X.f(say.agg || 'Теперь в каждой корзине считаем `' + o.agg.replace(/ AS .*/, '') + '`.', boxes(true), { hl: o.agg }));
      var mk = function (rows, f) { return X.t('res', 'Результат', full.cols, rows.map(function (r) { var n = r.slice(0, ix.length).join(' · '); return Object.assign({ k: n, c: r, from: 'g/' + n, g: names.indexOf(n) }, f ? f(n) : {}); }), { result: true }); };
      fr.push(X.f(say.res || 'Одна корзина — одна строка результата.', mk(full.rows), { hl: 'SELECT ' + by + ', ' + o.agg }));
      if (o.having || o.order) {
        var last = X.run(sql).rows, keep = last.map(function (r) { return r.slice(0, ix.length).join(' · '); });
        if (o.having) fr.push(X.f(say.having || '**HAVING** проверяет уже готовые группы.', mk(full.rows, function (n) { return keep.indexOf(n) >= 0 ? { s: 'ok' } : { s: 'out' }; }), { hl: 'HAVING ' + o.having, ask: ask.having }));
        fr.push(X.f(say.end || 'Готовый результат.', mk(last), o.order ? { hl: 'ORDER BY ' + o.order } : {}));
      }
      return { sql: sql + ';', frames: fr, final: 'res', sorted: !!o.order };
    };

    /* ---- Соединение: o: { l, r, ls, rs: показываемые столбцы, on: [столбец слева, справа], kind, select, la, ra: псевдонимы, isnull, say, ask } ---- */
    X.join = function (o) {
      var la = o.la || o.l[0].toLowerCase(), ra = o.ra || o.r[0].toLowerCase(), kind = o.kind || 'INNER', kw = (kind === 'INNER' ? '' : kind + ' ') + 'JOIN', say = o.say || {}, ask = o.ask || {};
      var lk = db.tables[o.l.toLowerCase()].columns[0].name, rk = db.tables[o.r.toLowerCase()].columns[0].name, tail = '\nFROM ' + o.l + ' ' + la + '\n' + kw + ' ' + o.r + ' ' + ra + ' ON ' + ra + '.' + o.on[1] + ' = ' + la + '.' + o.on[0] + (o.isnull ? '\nWHERE ' + ra + '.' + rk + ' IS NULL' : '');
      var sql = 'SELECT ' + o.select.join(', ') + tail, L = X.src(o.l, o.ls), R = X.src(o.r, o.rs); if (o.l === o.r) { L.id = la; R.id = ra; L.name = o.l + ' ' + la; R.name = o.r + ' ' + ra; }
      var pairs = X.run('SELECT ' + la + '.' + lk + ', ' + ra + '.' + rk + tail.replace(/\nWHERE[\s\S]*/, '')).rows, links = [], hitL = {}, hitR = {};
      pairs.forEach(function (p) { if (p[0] !== 'NULL' && p[1] !== 'NULL') { links.push({ a: L.id + '/' + p[0], b: R.id + '/' + p[1] }); hitL[p[0]] = (hitL[p[0]] || 0) + 1; hitR[p[1]] = 1; } });
      var hl = kw + ' ' + o.r + ' ' + ra + ' ON ' + ra + '.' + o.on[1] + ' = ' + la + '.' + o.on[0];
      var fr = [X.f(say.from || 'Две таблицы. Их связывает столбец `' + o.on[1] + '`.', [X.mark(L, null, { hot: [L.cols.indexOf(o.on[0])] }), X.mark(R, null, { hot: [R.cols.indexOf(o.on[1])] })], { hl: 'FROM ' + o.l + ' ' + la })];
      fr.push(X.f(say.links || '**ON** ищет для каждой строки слева строки справа с таким же номером.', [X.mark(L, function (r) { return hitL[r.k] ? { s: 'ok', tag: hitL[r.k] > 1 ? 'пар: ' + hitL[r.k] : '' } : { tag: 'пары нет' }; }), X.mark(R, function (r) { return hitR[r.k] ? { s: 'ok' } : { tag: 'пары нет' }; })], { hl: hl, links: links, ask: ask.join }));
      var fin = X.run(sql), keys = X.run('SELECT ' + la + '.' + lk + ', ' + ra + '.' + rk + tail).rows, mk = function (rows, ks, f) { return X.t('res', 'Результат', fin.cols, rows.map(function (c, i) { return Object.assign({ k: ks[i].join('-'), c: c, from: (ks[i][0] !== 'NULL' ? L.id + '/' + ks[i][0] : R.id + '/' + ks[i][1]) }, f ? f(ks[i]) : {}); }), { result: true }); };
      if (o.isnull) {
        var all = X.run('SELECT ' + o.select.join(', ') + tail.replace(/\nWHERE[\s\S]*/, '')).rows;
        fr.push(X.f('`LEFT JOIN` сохранил всех слева. Где пары нет — справа `NULL`.', mk(all, pairs), { hl: hl }));
        fr.push(X.f('Оставляем только строки, где справа пусто.', mk(all, pairs, function (k) { return k[1] === 'NULL' ? { s: 'ok' } : { s: 'out' }; }), { hl: 'WHERE ' + ra + '.' + rk + ' IS NULL' }));
      } else fr.push(X.f(say.res || { INNER: 'В результат попали только пары.', LEFT: 'Все строки слева на месте. Без пары — `NULL` справа.', RIGHT: 'Все строки справа на месте. Без пары — `NULL` слева.', FULL: 'Все строки с обеих сторон. Чего не хватает — `NULL`.' }[kind], [mk(fin.rows, keys, function (k) { return k[0] === 'NULL' || k[1] === 'NULL' ? { s: 'hot' } : {}; })], { hl: hl }));
      fr.push(X.f(say.end || 'Готовый результат: строк — ' + fin.rows.length + '.', mk(fin.rows, keys)));
      return { sql: sql + ';', frames: fr, final: 'res' };
    };

    /* ---- Аналогии: предметы по одному разъезжаются по местам ----
       boxes: [[ключ, название, s]], первый — откуда; route(предмет) → [ключ места, пояснение, подсветка] */
    X.box = function (k, t, items, s, sum) { return { k: k, t: t, s: s, sum: sum, items: items }; };
    X.items = function (list) { return list.map(function (t, i) { return Array.isArray(t) ? { k: 'i' + i, t: t[0], v: t[1] } : { k: 'i' + i, t: t, v: t }; }); };
    X.walk = function (boxes, items, route, o) {
      var at = {}, fr = []; items.forEach(function (i) { at[i.k] = boxes[0][0]; });
      function snap(hot) { return X.zones('z', boxes.map(function (b) { return X.box(b[0], b[1], items.filter(function (i) { return at[i.k] === b[0]; }).map(function (i) { return { k: i.k, t: i.t, s: i.k === hot ? 'hot' : '' }; }), b[2]); })); }
      fr.push(X.f(o.start, snap(), { hl: o.hl0 }));
      items.forEach(function (i, n) { var r = route(i); at[i.k] = r[0]; fr.push(X.f(r[1], snap(i.k), { hl: r[2] || o.hl, ask: n === (o.askAt || 0) ? o.ask : null })); });
      fr.push(X.f(o.end, snap(), { hl: o.hlEnd }));
      return fr;
    };

    /* ---- Окно строка за строкой: o: { t, show, key, order, e: выражение, as, win(строки, i) → номера строк окна, say(строка, окно, значение, i),
       steps: какие строки показать, group: номер столбца-раздела, first, gsay, ghl, end, ask, askAt } ---- */
    X.win = function (o) {
      var ord = o.order ? '\nORDER BY ' + o.order : '', sql = 'SELECT ' + o.show.join(', ') + ',\n  ' + o.e + ' AS ' + o.as + '\nFROM ' + o.t + ord + ';';
      var rs = X.run('SELECT ' + o.key + ' AS k_, ' + o.show.join(', ') + ', ' + o.e + ' AS ' + o.as + ' FROM ' + o.t + ord), n = o.show.length, val = rs.rows.map(function (r) { return r[n + 1]; }), done = {}, names = [];
      var b = X.t('w', o.t, o.show, rs.rows.map(function (r) { return { k: r[0], c: r.slice(1, n + 1) }; })), wide = { cols: o.show.concat([o.as]) }, fr = [X.f(o.first, b, { hl: o.order ? 'ORDER BY ' + o.order : 'FROM ' + o.t })];
      function g(r) { if (o.group === undefined) return undefined; var q = r.c[o.group]; if (names.indexOf(q) < 0) names.push(q); return names.indexOf(q); }
      if (o.group !== undefined) fr.push(X.f(o.gsay, X.mark(b, function (r) { return { g: g(r) }; }, { hot: [o.group] }), { hl: o.ghl }));
      (o.steps || b.rows.map(function (_, i) { return i; })).forEach(function (i, q) {
        var w = o.win(b.rows, i); done[i] = 1;
        fr.push(X.f(o.say(b.rows[i], w, val[i], i), X.mark(b, function (r, j) { return { c: r.c.concat([done[j] ? val[j] : '…']), s: j === i ? 'hot' : w.indexOf(j) >= 0 ? 'ok' : 'dim', hc: j === i ? [n] : null, g: g(r) }; }, wide), { hl: o.e, ask: q === (o.askAt || 0) ? o.ask : null }));
      });
      fr.push(X.f(o.end, X.mark(b, function (r, j) { return { c: r.c.concat([val[j]]), g: g(r) }; }, { cols: wide.cols, name: 'Результат', result: true })));
      return { sql: sql, frames: fr, final: 'w', sorted: !!o.order };
    };

    /* ---- Операции над двумя списками: op, таблицы tA и tB со столбцом Name, say — четыре пояснения ---- */
    X.sets = function (op, tA, tB, say) {
      var a = X.col('SELECT Name FROM ' + tA), b = X.col('SELECT Name FROM ' + tB), sql = 'SELECT Name FROM ' + tA + '\n' + op + '\nSELECT Name FROM ' + tB + ';', want = X.col(sql), keep = [], drop = [], seen = {};
      function chips(l, p, other, hot) { return l.map(function (t, i) { return { k: p + i, t: t, s: hot && other.indexOf(t) >= 0 ? 'hot' : '' }; }); }
      function both(hot) { return X.zones('z', [X.box('a', tA, chips(a, 'a', b, hot)), X.box('b', tB, chips(b, 'b', a, hot))]); }
      chips(a, 'a', b).concat(chips(b, 'b', a)).forEach(function (x) { var n = want.filter(function (w) { return w === x.t; }).length; seen[x.t] = seen[x.t] || 0; if (seen[x.t] < n) { seen[x.t]++; keep.push(x); } else drop.push(x); });
      var n = keep.length, other = [a.length + b.length, a.length, n + 1, n + 2].filter(function (x, i, l) { return x !== n && l.indexOf(x) === i; }).slice(0, 2);
      return { sql: sql, final: 'res', frames: [X.f(say[0], both()), X.f(say[1], both(true)),
        X.f(say[2], X.zones('z', [X.box('r', 'Результат', keep, 'ok')].concat(drop.length ? [X.box('x', 'Не вошли', drop, 'out')] : [])), { hl: op, ask: X.ask('Сколько строк будет в результате?', [n].concat(other).map(String), say[2]) }),
        X.f(say[3], X.t('res', 'Результат', ['Name'], keep.map(function (x) { return { k: x.k, c: [x.t], from: 'z/' + x.k }; }), { result: true }))] };
    };
    return X;
  };

  // Описание переключателя: подпись и варианты — значения или пары [подпись, значение]
  K.pick = function (t, o) { return { t: t, o: o }; };
  K.markup = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>'); };
  // Значения параметров по умолчанию и список вариантов
  K.options = function (p) { return p.o.map(function (x) { return Array.isArray(x) ? x : [x, x]; }); };
  K.defaults = function (sc) { var d = {}; Object.keys(sc.params || {}).forEach(function (k) { d[k] = sc.params[k].def !== undefined ? sc.params[k].def : K.options(sc.params[k])[0][1]; }); return d; };
  K.build = function (sc, p) { return sc.build(K.context(Object.assign({}, G.SCENES.db, sc.db || {}), Object.assign(K.defaults(sc), p || {}))); };
})(typeof window !== 'undefined' ? window : globalThis);
