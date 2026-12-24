/* ============================================================
   Учебный движок T-SQL. Часть 14: «Два сеанса» — блокировки и уровни изоляции
   T.locksLab(db, { a: [инструкции], b: [инструкции], isolationA, isolationB, order: ['a', 'b', …], setup, rcsi, allowSnapshot }) → [шаги]
     Шаг: { n, who: 'a'|'b', sql, status: 'ok'|'wait'|'resumed'|'error', result: { columns, rows, kinds } | null, count, messages, error,
            locks: [{ who, mode, type: 'TABLE'|'KEY'|'RID'|'RANGE', object, key, state: 'held'|'wait'|'passed' }], waitsFor, note, anomaly, isolation, tran: { a, b } }
     У списка шагов есть ещё db — база после всех шагов, waiting — кто так и остался ждать, anomalies — что случилось.
   Как это устроено. Оба сеанса работают с одной базой cur, где видны и незафиксированные строки. Каждая инструкция сначала
   планируется (tsql-plan.js): план говорит, какие строки она прочитает — просмотром или поиском. По ним собираются блокировки,
   сверяются с блокировками другого сеанса, и только потом инструкция выполняется. Не хватает блокировки — сеанс ждёт.
   Откат — по списку изменённых строк; версии (RCSI, SNAPSHOT) — это копии списков строк.
   Точность — строка (ключ или адрес в куче) и таблица. Страниц, намерений на страницах и блокировок некластеризованных индексов нет.
   ============================================================ */
(function (G) {
  'use strict';
  var T = G.TSQL, err = T.err, X = T._x;
  var READ = { select: 1, insert: 1, update: 1, 'delete': 1, merge: 1 }, DDL = { truncate: 1, altertable: 1, createindex: 1, dropindex: 1, alterindex: 1, drop: 1 };
  function low(s) { return String(s == null ? '' : s).toLowerCase(); }
  function other(w) { return w === 'a' ? 'b' : 'a'; }
  // Совместимость: строка — что уже держат, значения — что можно дать другому (таблица из документации SQL Server)
  var OK = { IS: ['IS', 'S', 'U', 'IX', 'SIX'], S: ['IS', 'S', 'U'], U: ['IS', 'S'], IX: ['IS', 'IX'], SIX: ['IS'], X: [], 'RangeS-S': ['S', 'U', 'IS', 'RangeS-S'] };
  // Sch-S (план и чтение без блокировок строк) мешает только изменению схемы, Sch-M — всему
  function fits(have, want) { return have !== 'Sch-M' && (want === 'Sch-S' || (want !== 'Sch-M' && OK[have].indexOf(want) >= 0)); }
  T.lockFits = fits;
  var RANK = { 'Sch-S': 0, IS: 1, S: 2, 'RangeS-S': 3, U: 4, IX: 5, SIX: 6, X: 7, 'Sch-M': 8 };
  function stronger(a, b) { if (!a) return b; if ((a === 'S' && b === 'IX') || (a === 'IX' && b === 'S')) return 'SIX'; return RANK[a] >= RANK[b] ? a : b; }
  var LEVELS = ['READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE', 'SNAPSHOT'];
  T.isolationLevels = LEVELS;
  T.lockModes = { S: 'общая, для чтения', X: 'монопольная, для изменения', U: 'обновления: прочитать, чтобы потом изменить', IS: 'намерение читать строки таблицы', IX: 'намерение менять строки таблицы', SIX: 'общая на таблицу и намерение менять строки', 'Sch-S': 'стабильность схемы', 'Sch-M': 'изменение схемы', 'RangeS-S': 'диапазон ключей и сами строки', 'RangeI-N': 'вставка в диапазон ключей' };

  T.locksLab = function (db0, o) {
    var cur = T.cloneDb(db0), steps = [], n = 0, WHO = { a: 'A', b: 'B' }, rids = new WeakMap(), ridNo = 0, writer = new WeakMap(), anomalies = [];
    if (o.setup) { var su = T.execute(o.setup, cur, { write: true, now: o.now }); if (su.error) throw su.error; }
    // без o.rcsi — как настроена база: ALTER DATABASE … SET READ_COMMITTED_SNAPSHOT ON (в том числе в setup)
    var rcsi = o.rcsi === undefined ? !!(T.objs(cur).props || {})['o:READ_COMMITTED_SNAPSHOT'] : !!o.rcsi, ses = { a: make('a', o.a, o.isolationA), b: make('b', o.b, o.isolationB) };

    function make(w, list, iso) {
      var S = T.newSession(cur, { now: o.now, write: true }); S.settings.xactAbort = false; S.snapOk = true;
      iso = String(iso || 'READ COMMITTED').toUpperCase(); if (LEVELS.indexOf(iso) < 0) throw err(102, 'Неизвестный уровень изоляции: ' + iso + '.');
      return { w: w, S: S, iso: iso, count: 0, undo: [], locks: new Map(), ranges: [], snap: null, reads: {}, last: new Map(), queue: (list || []).slice(), rest: [], wait: null, missed: 0, skip: false };
    }

    /* ---------------- Строки, ключи, изменения ---------------- */
    function pkOf(t) { return (t.keys || []).filter(function (k) { return k.kind === 'PK'; })[0] || T.tableIndexes(t).filter(function (x) { return x.unique && !x.filter; })[0] || null; }
    function keyOf(t, r) { // чем в SQL Server опознаётся строка: ключ индекса или адрес в куче
      var k = pkOf(t); if (k) return { type: 'KEY', text: '(' + k.cols.map(function (c) { var i = T.colIndex(t, c.name || c); return T.display(r[i], t.columns[i].type); }).join(', ') + ')' };
      if (!rids.has(r)) rids.set(r, ridNo++); return { type: 'RID', text: '1:' + (300 + Math.floor(rids.get(r) / 50)) + ':' + rids.get(r) % 50 };
    }
    function changesOf(before, db, type) { // что изменила инструкция: [{ key: таблица, before, after, at }]
      var out = [];
      Object.keys(db.tables).forEach(function (k) {
        var x = before[k], y = db.tables[k]; if (x === y) return; if (!x) { out.push({ key: k, made: y }); return; }
        if (x.rows === y.rows) { if (x !== y) out.push({ key: k, was: x, now: y }); return; }
        if (x.columns !== y.columns && x.columns.length !== y.columns.length) { out.push({ key: k, was: x, now: y }); return; }
        if (type === 'update' && x.rows.length === y.rows.length) { x.rows.forEach(function (r, i) { if (r !== y.rows[i]) out.push({ key: k, before: r, after: y.rows[i], at: i, t: y }); }); return; }
        var sx = new Set(x.rows), sy = new Set(y.rows), gone = [], come = []; x.rows.forEach(function (r, i) { if (!sy.has(r)) gone.push({ r: r, i: i }); }); y.rows.forEach(function (r) { if (!sx.has(r)) come.push(r); });
        var map = {}; if (pkOf(y)) gone.forEach(function (g) { map[keyOf(y, g.r).text] = g; });
        come.forEach(function (r) { var g = pkOf(y) ? map[keyOf(y, r).text] : null; if (g) { g.used = true; out.push({ key: k, before: g.r, after: r, at: g.i, t: y }); } else out.push({ key: k, before: null, after: r, t: y }); });
        gone.forEach(function (g) { if (!g.used) out.push({ key: k, before: g.r, after: null, at: g.i, t: y }); });
      });
      Object.keys(before).forEach(function (k) { if (!db.tables[k]) out.push({ key: k, gone: before[k] }); }); return out;
    }
    // Применить изменения к другому списку строк (back — отменить)
    function apply(db, list, back) {
      var by = {}; (back ? list.slice().reverse() : list).forEach(function (c) {
        if (c.made) { if (back) delete db.tables[c.key]; else db.tables[c.key] = c.made; return; } if (c.gone) { if (back) db.tables[c.key] = c.gone; else delete db.tables[c.key]; return; }
        if (c.was) { db.tables[c.key] = back ? c.was : c.now; return; }
        var from = back ? c.after : c.before, to = back ? c.before : c.after, t = db.tables[c.key]; if (!t) return; var rows = by[c.key] === t ? t.rows : t.rows.slice();
        if (from) { var i = rows.indexOf(from); if (i < 0) return; if (to) rows[i] = to; else rows.splice(i, 1); } else if (to) { if (back && c.at !== undefined) rows.splice(Math.min(c.at, rows.length), 0, to); else rows.push(to); }
        if (by[c.key] !== t) by[c.key] = db.tables[c.key] = T.withProps(t, { rows: rows, _maps: {} }); else t._maps = {};
      });
    }
    // База глазами сеанса w: зафиксированные строки и свои изменения
    function committed(w) { var v = T.cloneDb(cur); apply(v, ses[other(w)].undo, true); return v; }

    /* ---------------- Выполнение одной инструкции движком ---------------- */
    function run(s, st, db) {
      var S = s.S, before = {}, out = { results: [], messages: [], log: [] }, e = null; Object.keys(db.tables).forEach(function (k) { before[k] = db.tables[k]; });
      S.db = S.home = db; S.dbs[low(db.name)] = db; S.own = {}; S.write = true; S.out = out; S.errors = []; S.pending = []; S.trigStack = []; S.tryDepth = 0; S.nest = 0; S.deadline = Date.now() + 5000; S.settings.stats = null;
      S.tran = { count: s.count, base: s.count ? T.snapAll(S) : null, saves: {}, doomed: false };
      try { T.runStep(st, S); } catch (x) { e = X.wrapErr(x); }
      e = e || S.errors[0] || null; return { out: out, error: e, changes: e ? [] : changesOf(before, db, st.type) };
    }
    function planOf(s, st, db) { var S = s.S; S.db = S.home = db; S.dbs[low(db.name)] = db; var p = T.planStatement(st, S, { noMissing: true }); if (p.error) throw p.error; return p.root; }

    /* ---------------- Какие блокировки нужны ---------------- */
    function hintsOf(L, st) { return (L && L.hints || []).concat(st.hints || []); }
    function levelFor(s, h) {
      function has(w) { return h.indexOf(w) >= 0; }
      if (has('NOLOCK') || has('READUNCOMMITTED')) return 'READ UNCOMMITTED'; if (has('HOLDLOCK') || has('SERIALIZABLE')) return 'SERIALIZABLE'; if (has('REPEATABLEREAD')) return 'REPEATABLE READ'; if (has('READCOMMITTED') || has('READCOMMITTEDLOCK')) return 'READ COMMITTED'; return s.iso;
    }
    // Прочитанные строки каждой таблицы: [{ key, t, rows, out: Set, scan, seek, target, hints }]
    function touches(root, st) {
      var l = []; T.planFind(root, function () { return true; }).forEach(function (x) {
        if (x.touch && x.leaf && x.leaf.ob.kind === 'base') { var L = x.leaf, t = L.t, keep = x.touch.out ? new Set(x.touch.out.map(function (i) { return t.rows[i]; })) : new Set(x.touch.rows); l.push({ key: L.ob.key, t: t, rows: x.touch.rows, out: keep, scan: !!x.touch.scan, seek: x.touch.seek, param: x.touch.param, L: L, hints: hintsOf(L, st.type === 'select' ? {} : st) }); }
        if (x.fk) l.push({ key: x.fk.key, t: x.fk.t, fk: x.fk, rows: x.fk.up ? [] : x.fk.t.rows, out: new Set(), hints: [] });
      }); return l;
    }
    // Запросы блокировок до выполнения: чтение. view — где искали строки
    function readNeeds(s, st, dbs, target) {
      var need = [], info = { tables: {}, touched: [], ranges: [] }, met = {};
      dbs.forEach(function (db, no) {
        touches(planOf(s, st, db), st).forEach(function (x) {
          var mine = target && x.key === target, lv = levelFor(s, x.hints), h = x.hints, vers = !mine && !x.fk && (lv === 'SNAPSHOT' || (rcsi && lv === 'READ COMMITTED' && h.indexOf('READCOMMITTEDLOCK') < 0));
          info.tables[x.key] = x.t; if (!no) info.touched.push(x); function has(w) { return h.indexOf(w) >= 0; }
          if (has('TABLOCKX')) { need.push(tab(x, 'X', true)); return; } if (has('TABLOCK') && !mine) { need.push(tab(x, 'S', lv === 'REPEATABLE READ' || lv === 'SERIALIZABLE')); return; }
          var upd = has('UPDLOCK') || has('XLOCK'), mode = mine || has('UPDLOCK') ? 'U' : 'S'; if (has('XLOCK')) mode = 'X';
          if ((vers || (lv === 'READ UNCOMMITTED' && !mine)) && !upd) { need.push(tab(x, 'Sch-S', false)); return; }
          var ser = lv === 'SERIALIZABLE' && !x.fk, hold = ser || upd || lv === 'REPEATABLE READ' && !x.fk;
          need.push(tab(x, mode === 'S' ? 'IS' : 'IX', hold || mine));
          x.rows.forEach(function (r) { var q = x.out.has(r); need.push(rowLock(x, r, ser && mode === 'S' ? 'RangeS-S' : mode, ser || (hold && q))); });
          if (ser && !no) { var fn = x.scan || x.param || !x.seek ? null : x.seek.map(function (c) { return c.fn(); }); info.ranges.push({ key: x.key, object: x.t.name, text: fn ? x.seek.map(function (c) { return T.exprSay(c.ast); }).join(' AND ') : 'все строки', test: function (row) { return !fn || fn.every(function (f) { return f({ row: row, parent: { row: [], parent: null } }) === true; }); } }); }
        });
      });
      need = need.filter(function (q) { var k = q.id + q.mode + (q.hold ? '+' : ''); if (met[k]) return false; met[k] = 1; return true; });
      return { need: need, info: info };
    }
    function tab(x, mode, hold) { return { id: 'T|' + x.key, type: 'TABLE', object: x.t.name, key: '', mode: mode, hold: hold }; }
    function rowLock(x, r, mode, hold) { var k = keyOf(x.t, r); return { id: 'K|' + x.key + '|' + k.text, type: k.type, object: x.t.name, key: k.text, mode: mode, hold: hold, row: r, tkey: x.key }; }
    function writeNeeds(changes, db) {
      var need = []; changes.forEach(function (c) {
        var t = c.t || c.now || c.made || c.gone, x = { key: c.key, t: t }; if (!c.before && !c.after) { need.push(tab(x, 'Sch-M', true)); return; }
        need.push(tab(x, 'IX', true)); if (c.before) need.push(rowLock(x, c.before, 'X', true)); if (c.after) { var q = rowLock(x, c.after, 'X', true); q.insert = !c.before; q.fresh = c.after; need.push(q); }
      }); return need;
    }
    // Первое, что мешает: { need, held: { mode, … }, range }
    function clash(s, need) {
      var he = ses[other(s.w)], i, q, h, tb, byTable = {};
      for (i = 0; i < need.length; i++) {
        q = need[i]; h = he.locks.get(q.id); if (h && !fits(h.mode, q.mode)) return { need: q, held: h };
        if (q.type !== 'TABLE') { tb = byTable[q.tkey] === undefined ? byTable[q.tkey] = he.locks.get('T|' + q.tkey) || null : byTable[q.tkey]; if (tb && (tb.mode === 'X' || tb.mode === 'Sch-M' || (tb.mode === 'S' && q.mode !== 'S'))) return { need: q, held: tb }; }
        if (q.fresh) for (var j = 0; j < he.ranges.length; j++) { var g = he.ranges[j]; if (g.key === q.tkey && g.test(q.fresh)) return { need: { type: 'RANGE', object: q.object, key: q.key, mode: q.insert ? 'RangeI-N' : 'X', id: q.id }, held: { mode: 'RangeS-S', type: 'RANGE', object: g.object, key: g.text } }; }
      } return null;
    }
    function grant(s, need) {
      var passed = [], cnt = {}; need.forEach(function (q) {
        if (q.hold) { var h = s.locks.get(q.id), m = stronger(h && h.mode, q.mode); s.locks.set(q.id, { id: q.id, type: q.type, object: q.object, key: q.key, mode: m, tkey: q.tkey }); if (q.type !== 'TABLE') cnt[q.tkey] = (cnt[q.tkey] || 0) + 1; }
        else if (!s.locks.has(q.id)) passed.push(q);
      });
      // укрупнение: больше 5000 блокировок строк — одна на всю таблицу
      Object.keys(cnt).forEach(function (k) {
        if (cnt[k] < 5000) return; var hard = false; s.locks.forEach(function (l, id) { if (l.tkey === k) { if (l.mode === 'X' || l.mode === 'U') hard = true; s.locks.delete(id); } });
        var t = cur.tables[k]; s.locks.set('T|' + k, { id: 'T|' + k, type: 'TABLE', object: t.name, key: '', mode: hard ? 'X' : 'S' }); s.escalated = t.name;
      }); return passed;
    }
    function release(s) { s.locks = new Map(); s.ranges = []; s.undo = []; s.snap = null; s.count = 0; s.reads = {}; s.saves = {}; }

    /* ---------------- Шаги ---------------- */
    function lockList(passed) {
      var l = []; ['a', 'b'].forEach(function (w) { var s = ses[w]; s.locks.forEach(function (x) { l.push({ who: w, mode: x.mode, type: x.type, object: x.object, key: x.key, state: 'held' }); }); s.ranges.forEach(function (g) { l.push({ who: w, mode: 'RangeS-S', type: 'RANGE', object: g.object, key: g.text, state: 'held' }); }); if (s.wait) { var q = s.wait.hit.need; l.push({ who: w, mode: q.mode, type: q.type, object: q.object, key: q.key, state: 'wait' }); } });
      (passed || []).forEach(function (q) { l.push({ who: q.who, mode: q.mode, type: q.type, object: q.object, key: q.key, state: 'passed' }); }); return l;
    }
    function step(s, text, status, x) {
      x = x || {}; var r = x.run, res = r && r.out.results.length ? r.out.results[r.out.results.length - 1] : null;
      var q = { n: ++n, who: s.w, sql: text, status: status, result: res ? { columns: res.columns, rows: res.rows, kinds: res.kinds, types: res.types } : null, count: r ? s.S.rowcount : null, messages: r ? r.out.messages.slice() : [], error: x.error || null, locks: lockList(x.passed), waitsFor: x.hit ? { who: other(s.w), mode: x.hit.held.mode, want: x.hit.need.mode, type: x.hit.need.type, object: x.hit.need.object, key: x.hit.need.key } : null, note: (x.note || []).filter(Boolean).join(' '), anomaly: x.anomaly || null, isolation: s.iso, tran: { a: ses.a.count, b: ses.b.count } };
      if (q.anomaly) anomalies.push({ n: q.n, who: s.w, kind: q.anomaly }); steps.push(q); return q;
    }
    function place(q) { return q.type === 'TABLE' ? 'таблицу ' + q.object : q.type === 'RANGE' ? 'диапазон ключей ' + q.object + ' (' + q.key + ')' : 'строку ' + q.object + ' ' + q.key; }
    function waitNote(s, hit) { return 'Ждёт. Нужна блокировка ' + hit.need.mode + ' — ' + T.lockModes[hit.need.mode] + ' — на ' + place(hit.need.type === 'RANGE' ? hit.held : hit.need) + ', но сеанс ' + WHO[other(s.w)] + ' держит здесь ' + hit.held.mode + ' (' + T.lockModes[hit.held.mode] + ') до конца своей транзакции.'; }

    // Одна попытка выполнить инструкцию. false — сеанс ждёт
    function attempt(s, item) {
      var st = item.st, he = ses[other(s.w)], again = s.wait ? 'resumed' : 'ok', note = [], anomaly = null, S = s.S, x, hit; if (s.wait) note.push('Дождался: блокировка снята.');
      function done(status, y) { s.wait = null; y = y || {}; y.note = note; y.anomaly = anomaly; step(s, item.sql, status, y); return true; }
      function fail(e, y) { if (s.count && S.settings.xactAbort) { undo(s); note.push('XACT_ABORT ON: после ошибки отменена вся транзакция.'); } done('error', Object.assign({ error: e }, y || {})); return true; }
      switch (st.type) {
        case 'begintran': s.count++; if (s.count === 1) note.push('Транзакция началась: монопольные блокировки теперь держатся до COMMIT или ROLLBACK.'); done('ok'); return true;
        case 'commit':
          if (!s.count) return fail(err(3902, 'Запрос COMMIT TRANSACTION не имеет соответствующей инструкции BEGIN TRANSACTION.'));
          if (--s.count) { note.push('Вложенный COMMIT только уменьшает счётчик транзакций.'); done('ok'); return true; }
          note.push(s.undo.length ? 'Изменения зафиксированы, блокировки сняты.' : 'Транзакция завершена, блокировки сняты.'); release(s); done('ok'); wake(he); return true;
        case 'savetran': if (!s.count) return fail(err(628, 'Не удалось выполнить SAVE TRANSACTION, так как нет активной транзакции.')); (s.saves = s.saves || {})[low(st.name)] = s.undo.length; note.push('Точка сохранения: к ней можно откатиться, не теряя всю транзакцию.'); done('ok'); return true;
        case 'rollback': {
          if (s.count && st.name && s.saves && s.saves[low(st.name)] !== undefined) { apply(cur, s.undo.splice(s.saves[low(st.name)]), true); note.push('Откат до точки сохранения: транзакция открыта, блокировки остаются.'); done('ok'); return true; }
          if (!s.count) return fail(err(3903, 'Запрос ROLLBACK TRANSACTION не имеет соответствующей инструкции BEGIN TRANSACTION.'));
          var had = s.undo.length, read = he.dirty && he.dirty.some(function (r) { return s.undo.some(function (c) { return c.after === r || c.before === r; }); }); undo(s); note.push(had ? 'Изменения отменены, блокировки сняты.' : 'Транзакция отменена.'); if (read) { note.push('Сеанс ' + WHO[he.w] + ' уже прочитал отменённые значения: он видел данные, которых в базе никогда не было.'); anomaly = 'dirty'; } done('ok'); wake(he); return true;
        }
        case 'setopt':
          if (st.opt === 'ISOLATION') { if (st.value === 'SNAPSHOT' && s.count) note.push('Перейти на SNAPSHOT внутри начатой транзакции нельзя: уровень задают до BEGIN TRANSACTION.'); s.iso = st.value; note.push('Уровень изоляции сеанса: ' + st.value + '.'); S.settings.isolation = st.value; done('ok'); return true; }
          x = run(s, st, cur); if (x.error) return fail(x.error); done('ok', { run: x }); return true;
      }
      if (s.iso === 'SNAPSHOT' && o.allowSnapshot === false && READ[st.type]) return fail(err(3952, 'Транзакция с изоляцией моментального снимка завершилась неуспешно при обращении к базе данных "' + cur.name + '", так как моментальная изоляция в этой базе данных не разрешена. Используйте инструкцию ALTER DATABASE, чтобы разрешить моментальную изоляцию.'));
      try {
        if (st.type === 'select' && !(st.query.body.into)) return reading();
        return writing();
      } catch (e) { if (!(e instanceof T.SqlError)) throw e; return fail(e); }

      function blocked(h) { hit = h; var first = !s.wait; s.wait = { item: item, hit: h }; if (S.settings.lock_timeout >= 0 && S.settings.lock_timeout !== undefined) { s.wait = null; note.push('Блокировка не освободилась за ' + S.settings.lock_timeout + ' мс (SET LOCK_TIMEOUT).'); return fail(err(1222, 'Превышено время ожидания запроса на блокировку.')); } if (he.wait) return deadlock(s, he, first); if (first) step(s, item.sql, 'wait', { hit: h, note: [waitNote(s, h)] }); return false; }

      function reading() {
        var versions = s.iso === 'SNAPSHOT' || (rcsi && s.iso === 'READ COMMITTED'), view = cur, dbs = [cur];
        if (s.iso === 'SNAPSHOT') { if (!s.snap) s.snap = committed(s.w); view = s.snap; dbs = [view]; } else if (rcsi && s.iso === 'READ COMMITTED') { view = committed(s.w); dbs = [view]; } else if (he.undo.length) dbs = [cur, committed(s.w)];
        var rn = readNeeds(s, st, dbs, null), past = false;
        if (hintsAll(st).indexOf('READPAST') >= 0) { // пропустить чужие заблокированные строки
          var free = pastView(rn); if (free) { past = true; view = free; rn = readNeeds(s, st, [view], null); }
        }
        var c = clash(s, rn.need); if (c) return blocked(c);
        x = run(s, st, view); if (x.error) return fail(x.error, { run: x }); var passed = grant(s, rn.need); if (s.count) s.ranges = s.ranges.concat(rn.info.ranges);
        observe(rn.info, view); var keep = s.count > 0; if (!keep) { var was = Array.from(s.locks.values()); s.locks = new Map(); s.ranges = []; if (s.iso === 'SNAPSHOT') s.snap = null; passed = passed.concat(was); }
        if (versions && !past) note.push(s.iso === 'SNAPSHOT' ? 'Читает снимок базы на начало транзакции: чужие изменения не видны, блокировок строк нет.' : 'READ_COMMITTED_SNAPSHOT: читает последнюю зафиксированную версию строк и никого не ждёт.');
        else if (s.iso === 'READ UNCOMMITTED' && !anomaly) note.push('Читает без блокировок строк.'); else if (keep && (s.iso === 'REPEATABLE READ' || s.iso === 'SERIALIZABLE')) note.push(s.iso === 'REPEATABLE READ' ? 'Блокировки S на прочитанные строки останутся до конца транзакции: изменить их другой сеанс не сможет.' : 'Заблокированы и прочитанные строки, и промежутки между ними: вставить подходящую строку другой сеанс не сможет.'); else if (passed.length && !anomaly && s.iso === 'READ COMMITTED' && !rcsi) note.push('Блокировки S взяты на время чтения и сразу сняты.');
        if (s.escalated) { note.push('Блокировок строк больше 5000 — сервер заменил их одной на всю таблицу ' + s.escalated + '.'); s.escalated = null; }
        passed.forEach(function (q) { q.who = s.w; }); done(again, { run: x, passed: passed }); if (!keep) wake(he); return true;
      }
      // READPAST: база без строк, которые занял другой сеанс; null — занятых строк нет
      function pastView(rn) {
        var skipped = new Set(), v; rn.need.forEach(function (q) { if (q.type === 'TABLE') return; var h = he.locks.get(q.id); if (h && !fits(h.mode, q.mode)) skipped.add(q.id); }); if (!skipped.size) return null;
        v = T.cloneDb(cur); Object.keys(rn.info.tables).forEach(function (k) { var t = v.tables[k]; v.tables[k] = T.withProps(t, { rows: t.rows.filter(function (r) { return !skipped.has('K|' + k + '|' + keyOf(t, r).text); }), _maps: {} }); });
        note.push('READPAST: заблокированные строки пропущены (' + skipped.size + ').'); return v;
      }
      function hintsAll(st2) { var l = [].concat(st2.hints || []); (function f(n) { if (!n || typeof n !== 'object') return; if (n.type === 'table' && n.hints) l = l.concat(n.hints); for (var k in n) if (n[k] && typeof n[k] === 'object') f(n[k]); })(st2); return l; }

      // Аномалии чтения: сравниваем с тем, что этот же запрос видел раньше в этой транзакции
      function observe(info, view) {
        var dirty = [], seen = {}, hidden = view === cur ? he.undo.filter(function (c) { return c.before && !c.after; }) : [];
        info.touched.forEach(function (t) { t.out.forEach(function (r) { var k = t.key + '|' + keyOf(t.t, r).text; seen[k] = r; s.last.set(k, r); if (view === cur && he.undo.some(function (c) { return c.after === r; })) dirty.push(r); }); });
        hidden.forEach(function (c) { if (info.tables[c.key]) dirty.push(c.before); });
        if (dirty.length) { s.dirty = (s.dirty || []).concat(dirty); anomaly = 'dirty'; note.push('Грязное чтение: сеанс ' + WHO[he.w] + ' ещё не зафиксировал эти изменения и может их отменить.'); }
        if (!s.count) return; var id = low(item.sql).replace(/\s+/g, ' '), old = s.reads[id]; s.reads[id] = seen; if (!old) return;
        var changed = Object.keys(old).filter(function (k) { return seen[k] !== old[k]; }), added = Object.keys(seen).filter(function (k) { return !old[k]; });
        if (dirty.length) return; if (changed.length) { anomaly = 'nonrepeatable'; note.push('Неповторяемое чтение: тот же запрос в той же транзакции вернул другие значения — строку ' + (seen[changed[0]] ? 'изменил' : 'удалил или изменил') + ' сеанс ' + WHO[he.w] + '.'); }
        else if (added.length) { anomaly = 'phantom'; note.push('Фантомное чтение: в той же транзакции тот же запрос нашёл новые строки (' + added.length + '), которых в первый раз не было.'); }
      }

      function writing() {
        var snapMode = s.iso === 'SNAPSHOT' && READ[st.type], target = READ[st.type] && st.type !== 'select' ? targetKey(st) : null, need = [], info = null, free = null, past = READ[st.type] && !snapMode && hintsAll(st).indexOf('READPAST') >= 0;
        if (snapMode && !s.snap) s.snap = committed(s.w);
        if (past) free = pastView(readNeeds(s, st, he.undo.length ? [cur, committed(s.w)] : [cur], target));   // удалённую, но не зафиксированную строку тоже пропускаем
        if (READ[st.type]) { var rn = readNeeds(s, st, snapMode ? [s.snap] : free ? [free] : he.undo.length ? [cur, committed(s.w)] : [cur], target); need = snapMode ? rn.need.filter(function (q) { return q.type !== 'TABLE' && target && q.tkey === target ? false : q.type === 'TABLE'; }) : rn.need; info = rn.info; var c = clash(s, need); if (c) return blocked(c); }
        if (DDL[st.type]) { var dk = ddlKeys(st), dn = dk.map(function (k) { return tab({ key: k, t: cur.tables[k] }, 'Sch-M', true); }), c0 = clash(s, dn); if (c0) return blocked(c0); need = dn; }
        // пробный запуск на копии: какие строки изменятся
        var base = snapMode ? s.snap : free || cur, probe = T.cloneDb(base), vars = copyVars(S.vars), id0 = S.identity; x = run(s, st, probe); if (READ[st.type] && x.error && (x.error.number === 2627 || x.error.number === 2601 || x.error.number === 547) && he.undo.length) { // ключ занят строкой, которая ещё не зафиксирована
          var alt = run(s, st, committed(s.w)); if (!alt.error) { var wk = he.undo.filter(function (z) { return z.after || z.before; })[0]; S.vars = vars; return blocked({ need: rowLock({ key: wk.key, t: wk.t }, wk.after || wk.before, 'S', false), held: { mode: 'X' } }); }
        }
        if (x.error) { S.vars = vars; return fail(x.error, { run: x }); }
        var wn = writeNeeds(x.changes, base);
        if (snapMode) { // строку уже изменил другой сеанс?
          var bad = x.changes.filter(function (z) { return z.before && cur.tables[z.key] && cur.tables[z.key].rows.indexOf(z.before) < 0; })[0];
          var c2 = clash(s, wn); if (c2) { S.vars = vars; return blocked(c2); }
          if (bad) { S.vars = vars; var e = err(3960, 'Транзакция изоляции моментального снимка прервана из-за конфликта обновлений. Изоляцию моментального снимка нельзя использовать для прямого или косвенного доступа к таблице "' + T.fullName(cur.tables[bad.key]) + '" в базе данных "' + cur.name + '" для обновления, удаления или вставки строки, которая была изменена или удалена другой транзакцией. Повторите транзакцию или измените уровень изоляции для инструкции обновления или удаления.'); var inT = s.count; undo(s); s.skip = inT > 0; note.push('Конфликт версий: строку ' + keyOf(bad.t, bad.before).text + ' после начала нашей транзакции изменил и зафиксировал сеанс ' + WHO[he.w] + '. Транзакция отменена — её нужно повторить целиком.'); anomaly = 'conflict'; done('error', { error: e }); wake(he); return true; }
          apply(s.snap, x.changes); apply(cur, x.changes);
        } else { var c3 = clash(s, wn); if (c3) { S.vars = vars; S.identity = id0; return blocked(c3); } if (free) apply(cur, x.changes); else T.restoreSnap({ db: cur, tables: probe.tables, objs: probe.objs }); }
        lost(x.changes); x.changes.forEach(function (z) { if (z.after) writer.set(z.after, s.w); }); s.undo = s.undo.concat(x.changes);
        var passed = grant(s, need.concat(wn)), n2 = x.changes.filter(function (z) { return z.before || z.after; }).length; if (s.count && info) s.ranges = s.ranges.concat(info.ranges.filter(function (g) { return g.key !== target; }));
        x.changes.forEach(function (z) { if (z.after) s.last.set(z.key + '|' + keyOf(z.t, z.after).text, z.after); });
        if (s.count) { if (n2) note.push('Изменено строк: ' + n2 + '. Монопольные блокировки (X) держатся до конца транзакции.'); } else { passed = passed.concat(Array.from(s.locks.values())); s.locks = new Map(); s.ranges = []; s.undo = []; if (s.iso === 'SNAPSHOT') s.snap = null; if (n2) note.push('Транзакция из одной команды: изменения сразу зафиксированы, блокировки сняты.'); }
        if (s.escalated) { note.push('Блокировок строк больше 5000 — сервер заменил их одной монопольной на всю таблицу ' + s.escalated + '.'); s.escalated = null; }
        passed.forEach(function (q) { q.who = s.w; }); done(again, { run: x, passed: passed }); if (!s.count) wake(he); return true;
      }
      // Потерянное обновление: пишем значение, посчитанное по старой версии строки
      function lost(changes) {
        if (st.type !== 'update' || !(st.sets || []).some(function (q) { return hasVar(q.expr); })) return;
        var hitL = changes.filter(function (z) { var k = z.before && z.key + '|' + keyOf(z.t, z.before).text, r = k && s.last.get(k); return r && r !== z.before && writer.get(z.before) === he.w; })[0];
        if (hitL) { anomaly = 'lost'; note.push('Потерянное обновление: значение посчитано по старой версии строки, и изменение сеанса ' + WHO[he.w] + ' затёрто. Помогут SET Столбец = Столбец + …, подсказка UPDLOCK при чтении или уровень REPEATABLE READ.'); }
      }
    }
    function hasVar(n) { if (!n || typeof n !== 'object') return false; if (n.type === 'var') return true; for (var k in n) if (n[k] && typeof n[k] === 'object' && hasVar(n[k])) return true; return false; }
    function copyVars(v) { var r = {}; Object.keys(v).forEach(function (k) { r[k] = T.copyObj(v[k]); }); return r; }
    function targetKey(st) { try { var root = T.findSource({ type: 'table', name: st.target.name, parts: st.target.parts }, ses.a.S); return root.key; } catch (e) { var hit = null; (st.from || []).forEach(function f(n) { if (n.type === 'join') { f(n.left); f(n.right); } else if (n.type === 'table' && low(n.alias) === low(st.target.name)) hit = T.tableKey(n.parts.length > 1 ? n.parts[n.parts.length - 2] : 'dbo', n.name); }); return hit; } }
    function ddlKeys(st) { var l = st.names || [st.type === 'truncate' ? st.target : st.table || st.name]; if (st.list) l = st.list.map(function (x) { return x.table; }); return l.filter(Boolean).map(function (x) { return x.parts ? T.tableKey(x.parts.length > 1 ? x.parts[x.parts.length - 2] : 'dbo', x.name) : low(x); }).filter(function (k) { return cur.tables[k]; }); }
    function undo(s) { apply(cur, s.undo, true); release(s); }

    function deadlock(s, he, first) {
      function weight(x) { var p = x.S.settings.deadlock_priority; return ({ LOW: -5, NORMAL: 0, HIGH: 5 }[String(p).toUpperCase()] || Number(p) || 0) * 100000 + x.undo.length; }
      if (first) step(s, s.wait.item.sql, 'wait', { hit: s.wait.hit, note: [waitNote(s, s.wait.hit), 'Но сеанс ' + WHO[he.w] + ' сам ждёт сеанс ' + WHO[s.w] + ' — это взаимоблокировка.'] });
      var v = weight(s) <= weight(he) ? s : he, w = v === s ? he : s, item = v.wait.item, e = err(1205, 'Транзакция (идентификатор процесса ' + (v.w === 'a' ? 52 : 53) + ') вызвала взаимоблокировку ресурсов блокировка с другим процессом и стала жертвой взаимоблокировки. Запустите транзакцию повторно.', null, 13);
      var inT = v.count > 0; v.wait = null; undo(v); v.skip = inT; v.rest = []; step(v, item.sql, 'error', { error: e, anomaly: 'deadlock', note: ['Взаимоблокировка: сеансы ждали друг друга. Сервер выбрал жертвой сеанс ' + WHO[v.w] + ': его транзакция отменена целиком, остальные инструкции до COMMIT не выполняются. Программа должна поймать ошибку 1205 и повторить транзакцию.'] });
      if (v === s) { wake(w); return true; }
      var done = attempt(s, s.wait.item); carryOn(v); return done;   // другой сеанс свободен — наша инструкция выполняется
    }
    // Снялись блокировки — пробуем продолжить ожидавшего
    function wake(s) { if (!s.wait) return; if (attempt(s, s.wait.item)) carryOn(s); }
    function carryOn(s) { while (!s.wait) { if (s.rest.length) { var i = s.rest.shift(); go(s, i); continue; } if (s.missed > 0 && s.queue.length) { s.missed--; turn(s); continue; } return; } }
    function go(s, item) {
      if (s.skip) { if (item.st && (item.st.type === 'commit' || item.st.type === 'rollback')) s.skip = false; return; }
      if (item.error) { step(s, item.sql, 'error', { error: item.error }); return; } attempt(s, item);
    }
    function turn(s) {
      if (s.wait) { s.missed++; return; } var sql = s.queue.shift(); if (sql === undefined) return; var list = [];
      T.parseBatches(String(sql)).forEach(function (b) { if (b.error) list.push({ sql: String(sql), error: b.error }); else b.stmts.forEach(function (st) { list.push({ sql: st.src.slice(st.p0, st.p1).replace(/[\s;]+$/, ''), st: st }); }); });
      s.rest = s.rest.concat(list); carryOn(s);
    }
    var order = o.order || null; if (!order) { order = []; for (var i = 0; i < Math.max(ses.a.queue.length, ses.b.queue.length); i++) { if (i < ses.a.queue.length) order.push('a'); if (i < ses.b.queue.length) order.push('b'); } }
    order.forEach(function (w) { turn(ses[low(w)]); });
    // то, что не попало в order, — в конце по очереди
    for (var guard = 0; guard < 200 && ((ses.a.queue.length && !ses.a.wait) || (ses.b.queue.length && !ses.b.wait)); guard++) { if (!ses.a.wait) turn(ses.a); if (!ses.b.wait) turn(ses.b); }
    steps.waiting = ['a', 'b'].filter(function (w) { return ses[w].wait; }); steps.anomalies = anomalies; steps.open = ['a', 'b'].filter(function (w) { return ses[w].count; });
    steps.db = committed('a'); apply(steps.db, ses.a.undo, true); return steps;
  };

  /* ================= Готовые сценарии для уроков и виджета twoSessions ================= */
  // accounts — таблица счетов учебной базы; текст инструкций можно менять
  var U1 = 'UPDATE Accounts SET Balance = Balance - 100 WHERE AccountID = 1001', RD = 'SELECT AccountID, Balance FROM Accounts WHERE AccountID = 1001', KG = 'SELECT COUNT(*) AS Cnt FROM Accounts WHERE ClientID = 2';
  T.locksScenarios = {
    dirty: { title: 'Грязное чтение', text: 'A меняет остаток, но ещё не зафиксировал. Что увидит B?', a: ['BEGIN TRAN', 'UPDATE Accounts SET Balance = 0 WHERE AccountID = 1001', 'ROLLBACK'], b: [RD, RD], order: ['a', 'a', 'b', 'a', 'b'], vary: 'b', levels: ['READ UNCOMMITTED', 'READ COMMITTED', 'SNAPSHOT'], rcsi: true },
    nonrepeatable: { title: 'Неповторяемое чтение', text: 'A дважды читает один счёт, а B между чтениями меняет его.', a: ['BEGIN TRAN', RD, RD, 'COMMIT'], b: ['UPDATE Accounts SET Balance = 500 WHERE AccountID = 1001'], order: ['a', 'a', 'b', 'a', 'a'], vary: 'a', levels: ['READ COMMITTED', 'REPEATABLE READ', 'SNAPSHOT'], rcsi: true },
    phantom: { title: 'Фантомы', text: 'A дважды считает счета клиента, а B между чтениями открывает новый.', a: ['BEGIN TRAN', KG, KG, 'COMMIT'], b: ['INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance) VALUES (9001, \'1280000000009001\', 2, \'KGS\', N\'Текущий\', \'2026-11-01\', 0)'], order: ['a', 'a', 'b', 'a', 'a'], vary: 'a', levels: ['READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE', 'SNAPSHOT'], rcsi: true },
    lost: { title: 'Потерянное обновление', text: 'Оба кассира читают остаток, считают новый в программе и записывают.', a: ['BEGIN TRAN', 'DECLARE @s decimal(18, 2); SELECT @s = Balance FROM Accounts WHERE AccountID = 1001', 'UPDATE Accounts SET Balance = @s - 100 WHERE AccountID = 1001', 'COMMIT'], b: ['BEGIN TRAN', 'DECLARE @s decimal(18, 2); SELECT @s = Balance FROM Accounts WHERE AccountID = 1001', 'UPDATE Accounts SET Balance = @s - 200 WHERE AccountID = 1001', 'COMMIT', RD], order: ['a', 'a', 'b', 'b', 'a', 'a', 'b', 'b', 'b'], vary: 'ab', levels: ['READ COMMITTED', 'REPEATABLE READ', 'SNAPSHOT'], rcsi: true },
    updlock: { title: 'UPDLOCK вместо потери', text: 'Тот же сценарий, но читают с подсказкой UPDLOCK: второй ждёт первого.', a: ['BEGIN TRAN', 'DECLARE @s decimal(18, 2); SELECT @s = Balance FROM Accounts WITH (UPDLOCK) WHERE AccountID = 1001', 'UPDATE Accounts SET Balance = @s - 100 WHERE AccountID = 1001', 'COMMIT'], b: ['BEGIN TRAN', 'DECLARE @s decimal(18, 2); SELECT @s = Balance FROM Accounts WITH (UPDLOCK) WHERE AccountID = 1001', 'UPDATE Accounts SET Balance = @s - 200 WHERE AccountID = 1001', 'COMMIT', RD], order: ['a', 'a', 'b', 'b', 'a', 'a', 'b', 'b', 'b'], vary: '', levels: ['READ COMMITTED'] },
    deadlock: { title: 'Взаимоблокировка', text: 'A переводит с 1001 на 1002, B — с 1002 на 1001. Каждый занял свою строку и ждёт чужую.', a: ['BEGIN TRAN', U1, 'UPDATE Accounts SET Balance = Balance + 100 WHERE AccountID = 1002', 'COMMIT'], b: ['BEGIN TRAN', 'UPDATE Accounts SET Balance = Balance - 50 WHERE AccountID = 1002', 'UPDATE Accounts SET Balance = Balance + 50 WHERE AccountID = 1001', 'COMMIT'], order: ['a', 'a', 'b', 'b', 'a', 'b', 'a', 'b'], vary: '', levels: ['READ COMMITTED'] },
    scan: { title: 'Без индекса ждут все', text: 'A изменил один счёт. B ищет другой счёт — по столбцу без индекса.', a: ['BEGIN TRAN', U1, 'COMMIT'], b: ['SELECT AccountID, Balance FROM Accounts WHERE AccountID = 1005', 'SELECT AccountID, Balance FROM Accounts WHERE AccountNumber = \'1280759564660209\''], order: ['a', 'a', 'b', 'b', 'a'], vary: 'b', levels: ['READ COMMITTED', 'READ UNCOMMITTED'], rcsi: true }
  };
})(typeof window !== 'undefined' ? window : globalThis);
