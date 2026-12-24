/* ============================================================
   Учебный движок T-SQL. Часть 8: изменение строк
   INSERT, UPDATE, DELETE, MERGE, TRUNCATE, OUTPUT, триггеры на таблицах, каскады внешних ключей, таблицы с историей.
   Любое изменение проходит через apply(): NOT NULL, CHECK, ключи, внешние ключи, каскады, история.
   ============================================================ */
(function (G) {
  'use strict';
  var T = G.TSQL, err = T.err, TY = T.TY, convert = T.convert, X = T._x, RUN = T._run, copy = T.copyObj;
  var Scope = X.Scope, mkCol = X.mkCol, val = X.val, cond = X.cond, Env = X.Env, evalIn = T.evalIn, needWrite = T.needWrite;
  var RID = '\u0000rid', SRID = '\u0000srid', ROOT = { row: [], parent: null }, DEFAULT = { def: true };
  var FOREVER = Date.UTC(9999, 11, 31, 23, 59, 59, 999);
  function low(s) { return String(s == null ? '' : s).toLowerCase(); }
  function hint(e, text) { e.hintText = text; return e; }
  function same(a, b) { return low(a) === low(b); }
  function names(list) { return list.map(function (c) { return c.name; }); }
  function withProps(t, o) { var r = copy(t); for (var k in o) r[k] = o[k]; return r; }
  T.withProps = withProps;

  function setTable(S, ob, t) { if (ob.kind === 'var') { ob.tvar.table = t; } else if (ob.kind === 'temp') S.temps[ob.key] = t; else if (ob.db && ob.kind !== 'virtual') ob.db.tables[ob.key] = t; ob.table = t; }
  T.setTable = setTable;
  function tcols(t, alias) { return t.columns.map(function (c) { return X.tabCol(c.name, c.type, alias === undefined ? t.name : alias); }); }
  // Контекст, в котором видны только столбцы одной таблицы
  function rowCtx(S, cols, clause) { return { scope: new Scope(cols, null), mode: 'row', session: S, env: new Env(null, S), clause: clause || 'CHECK', allowWin: false }; }
  T.tableCtx = function (S, t, clause) { return rowCtx(S, tcols(t), clause); };
  function shownName(ob, t) { return ob && ob.db ? T.fullName(t) : t.name; }
  function keyShow(t, idx, r) { return '(' + idx.map(function (i) { return r[i] === null ? '<NULL>' : T.display(r[i], t.columns[i].type); }).join(', ') + ')'; }
  T.keyShow = keyShow;
  function idxOf(t, cols) { return cols.map(function (n) { return T.colIndex(t, n); }); }

  /* ================= Правила ================= */
  // Значение для столбца: преобразование типа и проверка длины
  function store(S, v, from, t, i, ob, line) {
    var c = t.columns[i], to = c.type;
    if (v === null || v === undefined || from.kind === 'null') return null;
    if (from.kind !== to.kind && !T.implicitOk(from, to)) throw hint(err(206, 'Конфликт типов операндов: ' + T.typeName(from) + ' несовместим с ' + T.declaredType(c).name, line), 'Столбец ' + c.name + ' имеет тип ' + T.declText(c) + '. Приведите значение: CAST(… AS ' + T.declText(c) + ').');
    if (to.kind === 'str' && to.len >= 0) {
      var s = from.kind === 'str' ? (from.n && !to.n ? T.toVarchar(v) : v) : convert(v, from, TY.str(from.kind === 'int' || from.kind === 'decimal' || from.kind === 'float' ? to.len : -1, to.n), { settings: S.settings });
      if (s.length <= to.len) return to.nm ? convert(s, TY.str(-1, to.n), to, {}) : s;       // char(n) дополняется пробелами
      if (s.replace(/ +$/, '').length <= to.len || S.settings.ansi_warnings === false) return s.slice(0, to.len);     // SET ANSI_WARNINGS OFF — обрезается молча
      throw hint(err(2628, 'Символьные или двоичные данные могут быть усечены в таблице "' + (ob && ob.db ? ob.db.name + '.' : '') + shownName(ob, t) + '", столбце "' + c.name + '". Усеченное значение: "' + s.slice(0, to.len) + '".', line), 'В столбец ' + c.name + ' помещается не больше ' + to.len + ' символов, а в значении их ' + s.length + '.');
    }
    if (to.kind === 'binary' && from.kind === 'binary' && to.len >= 0 && v.length > to.len) throw hint(err(2628, 'Символьные или двоичные данные могут быть усечены в таблице "' + (ob && ob.db ? ob.db.name + '.' : '') + shownName(ob, t) + '", столбце "' + c.name + '". Усеченное значение: "".', line), 'В столбец ' + c.name + ' помещается не больше ' + to.len + ' байт, а в значении их ' + v.length + '.');
    try { return convert(v, from, to, { settings: S.settings }); }
    catch (e) { if (e.number === 529) throw err(257, 'Неявное преобразование типа данных ' + T.typeName(from) + ' в ' + T.declaredType(c).name + ' не разрешено. Для выполнения этого запроса используйте функцию CONVERT.', line); throw e; }
  }
  function defaultOf(S, t, i) { var c = t.columns[i]; if (!c.def) return null; var r = X.evalStandalone(c.def.expr, S, 'DEFAULT'); return r.value === null ? null : store(S, r.value, r.type, t, i, null, null); }
  T.storeValue = store; T.defaultOf = defaultOf;
  function calcComputed(S, t, rows) {
    var idx = []; t.columns.forEach(function (c, i) { if (c.comp) idx.push(i); });
    if (!idx.length || !rows.length) return;
    var C = rowCtx(S, tcols(t), 'COMPUTED'), fns = idx.map(function (i) { return val(t.columns[i].comp.expr, C).fn; });
    rows.forEach(function (r) { var ctx = { row: r, parent: null }; idx.forEach(function (i, k) { r[i] = fns[k](ctx); }); });
  }
  T.calcComputed = calcComputed;
  function notNulls(S, ob, t, rows, verb, line) {
    t.columns.forEach(function (c, i) {
      if (c.comp || T.isNullable(t, i)) return;
      for (var k = 0; k < rows.length; k++) if (rows[k][i] === null || rows[k][i] === undefined) throw hint(err(515, 'Не удалось вставить значение NULL в столбец "' + c.name + '", таблица "' + (ob && ob.db ? ob.db.name + '.' : '') + shownName(ob, t) + '"; в столбце запрещены значения NULL. Ошибка в ' + verb + '.', line),
        'Столбец ' + c.name + ' обязателен (NOT NULL). ' + (verb === 'INSERT' ? 'Укажите для него значение в INSERT.' : 'Проверьте выражение в SET: оно дало NULL.'));
    });
  }
  function conflict(verb, kind, name, ob, t, cols, line) {
    return err(547, 'Конфликт инструкции ' + verb + ' с ограничением ' + kind + ' "' + name + '". Конфликт произошел в базе данных "' + (ob.db ? ob.db.name : 'tempdb') + '", таблица "' + shownName(ob, t) + '"' + (cols && cols.length === 1 ? ', column \'' + cols[0] + '\'' : '') + '.', line);
  }
  function usesCol(text, col) { return new RegExp('(^|[^\\wа-яё])\\[?' + col.replace(/[^\wа-яё]/gi, '\\$&') + '($|[^\\wа-яё])', 'i').test(text); }
  T.usesCol = usesCol;
  function checkRows(S, ob, t, rows, verb, line) {
    (t.checks || []).forEach(function (c) {
      if (c.disabled || !rows.length) return;
      var fn = cond(c.expr, rowCtx(S, tcols(t))).fn;
      for (var k = 0; k < rows.length; k++) if (fn({ row: rows[k], parent: null }) === false) throw hint(conflict(verb, 'CHECK', c.name, ob, t, names(t.columns).filter(function (n) { return usesCol(c.text, n); }), line), 'Правило таблицы: ' + c.text + '. Значение его нарушает.');
    });
  }
  T.checkRows = checkRows;
  function uniques(t) {
    return (t.keys || []).map(function (k) { return { name: k.name, kind: k.kind, cols: k.cols }; })
      .concat((t.indexes || []).filter(function (x) { return x.unique && !x.disabled; }).map(function (x) { return { name: x.name, kind: 'IX', cols: names(x.cols), filter: x.filter }; }));
  }
  function dupErr(ob, t, u, r, line) {
    var w = shownName(ob, t), key = keyShow(t, idxOf(t, u.cols), r);
    if (u.kind === 'IX') return err(2601, 'Не удается вставить повторяющуюся строку ключа в объект "' + w + '" с уникальным индексом "' + u.name + '". Повторяющееся значение ключа: ' + key + '.', line);
    return hint(err(2627, 'Нарушение ограничения ' + (u.kind === 'PK' ? 'PRIMARY KEY' : 'UNIQUE KEY') + ' "' + u.name + '". Не удается вставить повторяющийся ключ в объект "' + w + '". Повторяющееся значение ключа: ' + key + '.', line), 'Строка с таким значением ' + u.cols.join(', ') + ' уже есть, а значения здесь не повторяются.');
  }
  // Повторы в новом наборе строк. Для простой вставки готовая карта ключей дополняется, а не строится заново
  function checkUnique(S, ob, t, newRows, ins, upd, del, line) {
    uniques(t).forEach(function (q) {
      var idx = idxOf(t, q.cols), seen, f = q.filter ? cond(q.filter.expr, rowCtx(S, tcols(t))).fn : null;
      if (!upd && !del && !f) {
        var map = T.keyMap(t, q.cols), add = new Map(), n = t.rows.length;
        ins.forEach(function (r) { var k = T.keyText(t, idx, r); if (map.has(k) || add.has(k)) throw dupErr(ob, t, q, r, line); add.set(k, n++); });
        return;
      }
      if (!ins.length && !f) { var moved = false; if (upd) upd.forEach(function (r, i) { if (!moved && T.keyText(t, idx, r) !== T.keyText(t, idx, t.rows[i])) moved = true; }); if (!moved) return; }
      seen = new Set();
      newRows.forEach(function (r) { if (f && f({ row: r, parent: null }) !== true) return; var k = T.keyText(t, idx, r); if (seen.has(k)) throw dupErr(ob, t, q, r, line); seen.add(k); });
    });
  }
  // Есть ли строка, на которую ссылается новая?
  function fkChild(S, ob, t, rows, verb, line) {
    (t.fks || []).forEach(function (f) {
      if (f.disabled) return;
      var rk = T.tableKey(f.ref.schema, f.ref.table), self = rk === ob.key, rt = self ? t : ob.db.tables[rk]; if (!rt) return;
      var idx = idxOf(t, f.cols), ridx = idxOf(rt, f.refCols), map = T.keyMap(rt, f.refCols);
      rows.forEach(function (r) {
        if (idx.some(function (i) { return r[i] === null; })) return;
        var k = ''; idx.forEach(function (i, j) { k += T.keyOf(r[i], T.ckind(rt.columns[ridx[j]].type)) + '\u0001'; });
        if (!map.has(k)) throw hint(conflict(verb, self ? 'FOREIGN KEY SAME TABLE' : 'FOREIGN KEY', f.name, ob, rt, f.refCols, line), 'В таблице ' + rt.name + ' нет строки, у которой ' + f.refCols.join(', ') + ' = ' + idx.map(function (i) { return T.display(r[i], t.columns[i].type); }).join(', ') + '. Сначала добавьте её или укажите существующее значение.');
      });
    });
  }
  T.fkChild = fkChild;
  // Ссылается ли кто-то на удалённую или изменённую строку? Если да — действие внешнего ключа
  function fkParent(S, ob, t, nt, gone, upd, verb, line) {
    Object.keys(ob.db.tables).forEach(function (ck) {
      (ob.db.tables[ck].fks || []).forEach(function (f) {
        if (f.disabled || T.tableKey(f.ref.schema, f.ref.table) !== ob.key) return;
        var ridx = idxOf(t, f.refCols), lost = new Map(), left = T.keyMap(nt, f.refCols);
        gone.forEach(function (r) { var k = T.keyText(t, ridx, r); if (!left.has(k)) lost.set(k, null); });
        if (upd) upd.forEach(function (r, i) { var k = T.keyText(t, ridx, t.rows[i]); if (!left.has(k)) lost.set(k, r); });
        if (!lost.size) return;
        var ct = ob.db.tables[ck], cidx = idxOf(ct, f.cols), dl = new Set(), ch = new Map(), hit = false;
        ct.rows.forEach(function (r, i) {
          if (cidx.some(function (c) { return r[c] === null; })) return;
          var k = ''; cidx.forEach(function (c, j) { k += T.keyOf(r[c], T.ckind(t.columns[ridx[j]].type)) + '\u0001'; });
          if (!lost.has(k)) return;
          var by = lost.get(k), act = by ? f.onUpdate : f.onDelete;
          if (act === 'NO ACTION') hit = true;
          else if (act === 'CASCADE' && !by) dl.add(i);
          else { var nr = r.slice(); cidx.forEach(function (c, j) { nr[c] = act === 'CASCADE' ? by[ridx[j]] : act === 'SET DEFAULT' ? defaultOf(S, ct, c) : null; }); ch.set(i, nr); }
        });
        if (hit) throw hint(conflict(verb === 'MERGE' ? 'MERGE' : gone.length ? 'DELETE' : 'UPDATE', ck === ob.key ? 'SAME TABLE REFERENCE' : 'REFERENCE', f.name, ob, ct, f.cols, line), 'На эту строку ссылаются строки таблицы ' + ct.name + '. Сначала удалите или перенаправьте их.');
        if (!dl.size && !ch.size) return;
        var cob = { kind: 'base', db: ob.db, key: ck, table: ct, schema: T.tableSchema(ct), name: ct.name }, od = [], ou = [], nu = [];
        dl.forEach(function (i) { od.push(ct.rows[i]); }); ch.forEach(function (r, i) { ou.push(ct.rows[i]); nu.push(r); });
        apply(S, cob, { del: dl.size ? dl : null, upd: ch.size ? ch : null }, dl.size ? 'DELETE' : 'UPDATE', line);
        if (dl.size) S.pending.push({ ob: cob, ev: 'DELETE', ins: [], del: od });
        if (ch.size) S.pending.push({ ob: cob, ev: 'UPDATE', ins: nu, del: ou });
      });
    });
  }

  /* ---------- Таблицы с историей: прежняя версия строки уходит в таблицу истории ---------- */
  // Свои часы: каждое изменение — на секунду позже прошлого, иначе версии одного скрипта сольются
  function clock(S) { S.tclock = S.tclock ? S.tclock + 1000 : S.nowUtc - 60000; return S.tclock; }
  T.temporalClock = clock; T.FOREVER = FOREVER;
  T.temporalRows = function (node, ob, env) {
    var S = env.session, t = ob.table, a = node.asof, tm = t.temporal;
    if (!tm) throw err(13544, 'Предложение FOR SYSTEM_TIME может использоваться только с таблицами с системным управлением версиями. "' + T.fullName(t) + '" не является такой таблицей.', node.line);
    var h = ob.db.tables[tm.history], si = T.colIndex(t, tm.start), ei = T.colIndex(t, tm.end);
    function v(e) { return e ? T.toType(S, evalIn(S, e), TY.datetime()) : null; }
    var x = v(a.a), y = v(a.b);
    return t.rows.concat(h ? h.rows : []).filter(function (r) {
      var s = r[si], e = r[ei]; if (s === e) return false;
      switch (a.kind) { case 'all': return true; case 'asof': return s <= x && e > x; case 'from': return s < y && e > x; case 'between': return s <= y && e > x; default: return s >= x && e <= y; }
    });
  };

  /* ---------- Запись изменений ---------- */
  // ch: { ins: [строки], upd: Map(номер строки → новая строка), del: Set(номеров) }
  function apply(S, ob, ch, verb, line) {
    var t = ob.table, ins = ch.ins || [], upd = ch.upd || null, del = ch.del || null, touched = ins.slice(), rows, now = null, gone = [];
    if (upd) upd.forEach(function (r) { touched.push(r); });
    if (del) del.forEach(function (i) { gone.push(t.rows[i]); });
    var vdb = ob.db || S.db;   // счётчик версий — один на базу: он не начинается заново в новом сеансе и не откатывается
    t.columns.forEach(function (c, i) { if (c.rowver) touched.forEach(function (r) { vdb.rowver = (vdb.rowver || 2000) + 1; r[i] = T.rowversion(vdb.rowver); }); });
    if (t.period) { now = clock(S); var si = T.colIndex(t, t.period[0]), ei = T.colIndex(t, t.period[1]); touched.forEach(function (r) { r[si] = now; r[ei] = FOREVER; }); }
    calcComputed(S, t, touched); notNulls(S, ob, t, touched, verb, line); checkRows(S, ob, t, touched, verb, line);
    if (!upd && !del) rows = t.rows.concat(ins);
    else {
      rows = [];
      for (var i = 0; i < t.rows.length; i++) if (!del || !del.has(i)) rows.push(upd && upd.get(i) || t.rows[i]);
      if (ins.length) rows = rows.concat(ins);
    }
    if (!t._maps) t._maps = {};
    checkUnique(S, ob, t, rows, ins, upd, del, line);
    if (!upd && !del) uniques(t).forEach(function (q) { // ключи дополнены — карта теперь относится к новому набору строк
      if (q.filter) return; var map = T.keyMap(t, q.cols), idx = idxOf(t, q.cols), n = t.rows.length; ins.forEach(function (r) { map.set(T.keyText(t, idx, r), n++); }); t._maps[low(q.cols.join('|'))] = { rows: rows, map: map };
    });
    if (t.temporal && (upd || del)) {
      var h = ob.db.tables[t.temporal.history], e2 = T.colIndex(t, t.temporal.end), old = gone.slice(); if (upd) upd.forEach(function (r, k) { old.push(t.rows[k]); });
      if (h) ob.db.tables[t.temporal.history] = withProps(h, { rows: h.rows.concat(old.map(function (r) { r = r.slice(); r[e2] = now; return r; })) });
    }
    var nt = withProps(t, { rows: rows }); setTable(S, ob, nt);
    if (ob.kind !== 'base') return;
    if (T.blockRows) T.blockRows(S, ob, t, ch, line);   // SECURITY POLICY … BLOCK PREDICATE
    if (touched.length && nt.fks) fkChild(S, ob, nt, touched, verb, line);
    if (gone.length || upd) fkParent(S, ob, t, nt, gone, upd, verb, line);
  }
  T.applyRows = apply;

  /* ================= Триггеры ================= */
  function trigKey(ob) { var o = ob.view || ob.table; return low(ob.schema || o.schema || 'dbo') + '.' + low(o.name); }
  T.trigKey = trigKey;
  function triggersOf(ob, ev, instead) {
    if (!ob.db) return []; var key = trigKey(ob);
    return inOrder(T.sysMods(ob.db, 'trigger').filter(function (m) { return !m.ddl && !m.disabled && m.onKey === key && !!m.instead === !!instead && m.events.indexOf(ev) >= 0; }), ev);
  }
  // sp_settriggerorder: First — раньше всех, Last — последним
  function inOrder(list, ev) { function w(m) { var o = m.order && m.order[ev]; return o === 'First' ? 0 : o === 'Last' ? 2 : 1; } return list.some(function (m) { return m.order; }) ? list.map(function (m, i) { return { m: m, i: i }; }).sort(function (a, b) { return w(a.m) - w(b.m) || a.i - b.i; }).map(function (x) { return x.m; }) : list; }
  T.triggerOrder = inOrder;
  T.triggersOf = triggersOf;
  // Команда из самого триггера INSTEAD OF к той же таблице выполняется так, будто этого триггера нет
  function insteadOf(S, ob, ev) { return triggersOf(ob, ev, true).filter(function (m) { return S.trigStack.indexOf(m.id) < 0; }); }
  function pseudo(t, rows) { return { name: 'x', columns: t.columns.map(function (c) { return { name: c.name, type: c.type, decl: c.decl }; }), rows: rows }; }
  function fire(S, m, ob, ins, del, cols) {
    if (S.trigStack.indexOf(m.id) >= 0) return;   // сам себя триггер по умолчанию не запускает
    var own = !S.tran.count, tran;
    if (own) { T.beginTran(S); S.tran.base = S.stmtSnap; }
    tran = S.tran; S.trigStack.push(m.id);
    try {
      T.withFrame(S, { proc: m.name, module: m, db: ob.db, pseudo: { inserted: pseudo(ob.table, ins), deleted: pseudo(ob.table, del) }, cols: cols || null, trigger: true }, {}, function () { S.settings.xactAbort = true; S.rowcount = Math.max(ins.length, del.length); T.runBlock(m.body, S); });
      if (S.tran === tran && tran.doomed) throw err(3616, 'Во время выполнения триггера возникла ошибка. Выполнение пакета прервано, а пользовательская транзакция, если она существует, откатывается.');
    } catch (e0) { throw T.trigFail(S, e0, own, tran); } finally { S.trigStack.pop(); }
    if (S.tran !== tran || !S.tran.count) {
      var e = err(3609, 'Транзакция завершилась в триггере. Выполнение пакета прервано.'); e.batch = true; e.tranGone = true;
      throw hint(e, 'Триггер ' + m.name + ' отменил изменение командой ROLLBACK.');
    }
    if (own) T.endTran(S);
  }
  // Ошибка вышла из триггера: в нём действует XACT_ABORT ON, поэтому пакет прерывается, а транзакцию можно только откатить
  T.trigFail = function (S, e, own, tran) {
    if (e.soft || e.tranGone) { if (own && S.tran === tran) T.endTran(S); return e; }
    if (S.tran !== tran || !S.tran.count) e.tranGone = !own; else if (own) T.endTran(S); else { S.tran.doomed = true; e.doom = true; }
    e.batch = true; return e;
  };
  function runTriggers(S, ob, list, cols) {
    list.concat(S.pending.splice(0)).forEach(function (x) { var o = x.ob || ob; triggersOf(o, x.ev).forEach(function (m) { fire(S, m, o, x.ins, x.del, x.ob ? null : cols); }); });
  }
  // Обёртка команды, меняющей строки: всё или ничего
  function dml(fn) {
    return function (st, S) {
      if (S.settings.implicit && !S.tran.count) T.beginTran(S);
      var pend = S.pending, prev = S.stmtSnap, snap = T.snapAll(S); S.pending = []; S.stmtSnap = snap;
      try { return fn(st, S); } catch (e) { if (!e.tranGone) T.restoreAll(S, snap); throw e; } finally { S.pending = pend; S.stmtSnap = prev; }
    };
  }

  /* ================= Цель изменения: таблица, псевдоним, CTE или представление ================= */
  function tablesIn(n, out) { if (n.type === 'join') { tablesIn(n.left, out); tablesIn(n.right, out); } else out.push(n); return out; }
  function swap(n, a, b) { if (n === a) return b; if (n.type !== 'join') return n; var r = copy(n); r.left = swap(n.left, a, b); r.right = swap(n.right, a, b); return r; }
  function hasAgg(n) {
    if (!n || typeof n !== 'object') return false; if (Array.isArray(n)) return n.some(hasAgg);
    if (n.type === 'subq' || n.type === 'exists' || n.type === 'query') return false; if (n.type === 'func' && T.AGG[n.name] && !n.over) return true;
    for (var k in n) if (k !== 'line' && n[k] && typeof n[k] === 'object' && hasAgg(n[k])) return true; return false;
  }
  // Запрос, «сквозь» который видны строки таблицы: в список выбора добавляется номер строки. → { query, map, ob, withs }
  function through(q, S, withs, name, want, line) {
    var core = q.body;
    if (core.type !== 'core' || core.groupBy || core.distinct || !core.from || core.items.some(function (i) { return i.expr && hasAgg(i.expr); })) throw hint(err(4406, 'Не удалось обновить или вставить представление или функцию "' + name + '", так как они содержат производное или постоянное поле.', line), 'Менять через представление или CTE можно, только если каждая его строка — это одна строка таблицы: без GROUP BY, DISTINCT, UNION и агрегатов.');
    var nodes = []; core.from.forEach(function (f) { tablesIn(f, nodes); });
    var pick = nodes[0], other = {};
    if (nodes.length > 1 && S.dmlEv === 'DELETE') throw manyBase(name, line);
    if (nodes.length > 1 && want) core.items.forEach(function (i) { // в соединении — та таблица, чей столбец меняют
      if (!i.expr || i.expr.type !== 'col' || i.expr.parts.length < 2 || !same(i.alias || i.expr.parts[i.expr.parts.length - 1], want)) return;
      var a = i.expr.parts[i.expr.parts.length - 2], f = nodes.filter(function (n) { return same(n.alias || n.name, a); })[0]; if (f) pick = f;
    });
    var r = mark(pick, S, withs, want, line), alias = pick.alias || pick.name, map = {}, c2 = copy(core), q2 = copy(q);
    core.items.forEach(function (i) {
      if (i.type === 'star') { if (!i.qualifier || same(i.qualifier, alias)) Object.keys(r.map).forEach(function (k) { map[k] = r.map[k]; }); return; }
      if (!i.expr || i.expr.type !== 'col') return;
      var p = i.expr.parts, n = low(p[p.length - 1]); if ((p.length < 2 || same(p[p.length - 2], alias)) && r.map[n]) map[low(i.alias || n)] = r.map[n]; else other[low(i.alias || n)] = 1;
    });
    c2.from = core.from.map(function (f) { return swap(f, pick, r.node); });
    c2.items = core.items.concat([{ type: 'item', expr: { type: 'col', parts: [alias, RID] }, alias: RID }]);
    q2.body = c2; return { query: q2, map: map, other: other, ob: r.ob, withs: r.withs };
  }
  function manyBase(name, line) { return hint(err(4405, 'Представление или функция "' + name + '" не являются обновляемыми, так как изменение повлияет на несколько базовых таблиц.', line), 'За одну команду через представление меняется только одна таблица.'); }
  T.queryThrough = function (q, S, name, line) { return through(q, S, null, name, null, line); };
  // Узел FROM, у строк которого появится номер. → { node, ob, map: имя → имя столбца таблицы, withs }
  function mark(node, S, withs, want, line) {
    var n2 = copy(node), m = {}, d;
    if (node.type === 'derived') { d = through(node.query, S, withs, node.alias, want, line); n2.query = d.query; if (node.cols) n2.cols = node.cols.concat(RID); return { node: n2, ob: d.ob, map: d.map, other: d.other, withs: d.withs }; }
    if (node.type !== 'table') throw err(4418, 'Не удалось обновить "' + (node.alias || node.name) + '": это не таблица.', line);
    var ci = -1; if (withs && node.parts.length === 1) withs.forEach(function (w, i) { if (same(w.name, node.name)) ci = i; });
    if (ci >= 0) {
      var w = withs[ci], ws = withs.slice(), w2 = copy(w); d = through(w.query, S, withs.slice(0, ci), w.name, want, line);
      w2.query = d.query; if (w.cols) w2.cols = w.cols.concat(RID); (d.withs || []).forEach(function (a, i) { ws[i] = a; }); ws[ci] = w2;
      return { node: node, ob: d.ob, map: d.map, other: d.other, withs: ws };
    }
    n2.noperm = true; var ob = T.findSource(n2, S);
    if (ob.kind === 'sys') throw err(259, 'Нерегламентированные обновления системных каталогов запрещены.', line);
    if (ob.kind === 'pseudo') throw err(286, 'Логические таблицы INSERTED и DELETED не могут быть обновлены.', line);
    if (ob.view) {
      if (insteadOf(S, ob, S.dmlEv).length) { var vt = virtual(ob, S); n2.mark = RID; vt.table.columns.forEach(function (c) { m[low(c.name)] = c.name; }); return { node: n2, ob: vt, map: m, withs: withs }; }
      d = through(ob.view.query, S, null, ob.view.name, want, line); d.ob.via = ob.view;
      return { node: { type: 'derived', query: d.query, alias: node.alias || node.name, line: node.line, cols: ob.view.cols ? ob.view.cols.concat(RID) : null }, ob: d.ob, map: d.map, other: d.other, withs: withs };
    }
    ob.table.columns.forEach(function (c) { m[low(c.name)] = c.name; }); n2.mark = RID;
    return { node: n2, ob: ob, map: m, withs: withs };
  }
  // Представление с триггером INSTEAD OF: строки меняет сам триггер
  function virtual(ob, S) {
    var p = T.compileView(ob.view, ob.db, S, {});
    return { kind: 'virtual', db: ob.db, view: ob.view, schema: ob.view.schema, name: ob.view.name, table: { name: ob.view.name, columns: p.cols.map(function (c) { return { name: c.name, type: c.type, notNull: false }; }), rows: p.run(ROOT) } };
  }
  // Подготовить таблицу к правке: права, копия, зафиксированные правила столбцов
  function ready(S, ob, perm, line) {
    if (ob.kind === 'virtual') { needWrite(S, { kind: 'db', db: ob.db }); return; }
    if (ob.kind === 'var' && ob.tvar && ob.tvar.readonly) throw hint(err(10700, 'Возвращающий табличное значение параметр "' + ob.tvar.name + '" имеет атрибут READONLY и не может быть изменен.', line), 'Табличный параметр можно только читать. Нужно менять строки — скопируйте их в #таблицу или в свою табличную переменную.');
    if (ob.kind !== 'base') return; T.snapshotCheck(S, ob.db, line);
    var hist = ob.table && ob.table.historyOf && { INSERT: [13559, 'Не удалось вставить строки в таблицу'], DELETE: [13560, 'Не удалось удалить строки из таблицы'], UPDATE: [13561, 'Не удалось обновить строки в таблице'] }[perm];
    if (hist) throw hint(err(hist[0], hist[1] + ' журнала темпоральных данных "' + T.fullName(ob.table) + '".', line), 'Историю ведёт сам сервер. Чтобы поправить её вручную, сначала отключите ведение истории: ALTER TABLE … SET (SYSTEM_VERSIONING = OFF).');
    if (T.checkPerm) T.checkPerm(S, perm, ob.via ? { kind: 'view', db: ob.db, schema: ob.via.schema, name: ob.via.name } : ob, line);
    needWrite(S, ob); ob.table = ob.db.tables[ob.key]; var f = T.fixMeta(ob.table); if (f !== ob.table) setTable(S, ob, f);
  }
  function envOf(S, withs, st) { var env = new Env(null, S); (withs || []).forEach(function (c) { X.defineCte(c, env, null, st); }); return env; }

  // Строки, которые затронет UPDATE или DELETE
  function targetNode(st) { // → { node: изменяемая таблица, from: список источников вместе с ней }
    var name = st.target.name, from = st.from ? st.from.slice() : null, node = null;
    if (from) {
      var l = []; from.forEach(function (f) { tablesIn(f, l); });
      if (st.target.parts.length === 1) node = l.filter(function (n) { return n.alias && same(n.alias, name); })[0];
      var byName = l.filter(function (n) { return n.type === 'table' && same(n.name, name); });
      if (!node && byName.length) node = byName.filter(function (n) { return !n.alias; })[0] || (byName.length === 1 ? byName[0] : null);
    }
    if (!node) { node = { type: 'table', name: name, parts: st.target.parts, alias: null, line: st.target.line || st.line }; from = [node].concat(from || []); }
    return { node: node, from: from };
  }
  function targetPlan(st, S, ev, want) {
    S.dmlEv = ev;
    var tn = targetNode(st), node = tn.node, from = tn.from;
    var m = mark(node, S, st.with, want, st.line); ready(S, m.ob, ev, st.line);
    from = from.map(function (f) { return swap(f, node, m.node); });
    var env = envOf(S, m.withs, st), src = X.compileFromList(from, env, null), scope = new Scope(src.cols, null), C = { scope: scope, env: env, session: S, mode: 'row', clause: 'WHERE', allowWin: false };
    var ri = names(src.cols).indexOf(RID), where = st.where, cur = null, at = null;
    if (where) { cond(where, C); where = X.applyPushdown(src, where, scope, null, env); }
    if (st.currentOf) {
      cur = T.cursorOf(S, st.currentOf, st.line); at = cur.refs ? m.ob.table.rows.indexOf(cur.refs[cur.pos]) : -1;
      if (at < 0) throw err(16934, 'Оптимистичная проверка параллелизма закончилась неуспешно. Строка была изменена вне этого курсора.', st.line);
    }
    var fn = where ? cond(where, C).fn : null, out = [], seen = new Set(), ctx = { row: null, parent: null };
    src.run(ROOT).forEach(function (r) {
      var id = r[ri]; X.tick(S); ctx.row = r;
      if (id === null || seen.has(id) || (cur && id !== at) || (fn && fn(ctx) !== true)) return;
      seen.add(id); out.push(r);
    });
    if (st.top) { var tv = evalIn(S, st.top.expr).value; out = out.slice(0, st.top.percent ? Math.ceil(out.length * tv / 100) : tv); }
    out = T.limitRows(S, out);
    return { ob: m.ob, map: m.map, other: m.other, rows: out, ri: ri, C: C, src: src, alias: node.alias || node.name, cur: cur };
  }

  // Проверить имена столбцов команды, не выполняя её (T.bindCheck): всё, что нельзя проверить заранее, пропускается
  T.bindDml = function (st, S) {
    var env = envOf(S, st.with, st), none = { scope: new Scope([], null), mode: 'row', session: S, env: env, clause: 'VALUES', allowWin: false };
    function table(node) { // настоящая таблица, если менять будут прямо её
      if (node.type !== 'table' || (node.parts.length === 1 && (st.with || []).some(function (w) { return same(w.name, node.name); }))) return null;
      var o = T.findSource(withProps(node, { noperm: true }), S); return o.kind === 'base' || o.kind === 'temp' || o.kind === 'var' ? o.table : null;
    }
    function has(t, n, line) { if (!t || !n || T.colIndex(t, n) >= 0) return; var e = err(207, 'Недопустимое имя столбца "' + n + '".', line); e.suggest = X.suggest(n, names(t.columns)); throw e; }
    function sets(l, t, C) { l.forEach(function (s) { has(t, s.col, s.line); if (s.expr.type !== 'default') val(s.expr, X.sub(C, { clause: 'SET' })); }); }
    function values(l, C) { l.forEach(function (e) { if (e.type !== 'default' && (e.type !== 'col' || C !== none)) val(e, C); }); }
    if (st.type === 'insert') {
      var it = table({ type: 'table', name: st.target.name, parts: st.target.parts, line: st.target.line || st.line });
      (st.cols || []).forEach(function (n) { has(it, n, st.line); }); (st.values || []).forEach(function (r) { values(r, none); });
      if (st.query) X.compileQuery(st.query, env, null, { stmt: st }); return;
    }
    if (st.type === 'merge') {
      var mn = { type: 'table', name: st.target.name, parts: st.target.parts, alias: st.alias, line: st.target.line }, mt = table(mn);
      var mp = X.compileSource({ type: 'join', kind: 'FULL', left: mn, right: st.source, on: st.on, line: st.line }, env, null), mc = X.sub(none, { scope: new Scope(mp.cols, null), clause: 'MERGE' });
      st.clauses.forEach(function (c) { if (c.cond) cond(c.cond, mc); if (c.sets) sets(c.sets, mt, mc); (c.cols || []).forEach(function (n) { has(mt, n, c.line); }); if (c.values) values(c.values, mc); }); return;
    }
    var tn = targetNode(st), tt = table(tn.node), src = X.compileFromList(tn.from, env, null), C = X.sub(none, { scope: new Scope(src.cols, null), clause: 'WHERE' });
    if (st.where) cond(st.where, C); if (st.sets) sets(st.sets, tt, C);
  };

  /* ================= OUTPUT ================= */
  function output(S, o, ob, srcCols, list) { // list: [{ ins, del, src, act }]
    if (!o) return;
    if (!o.into && ['INSERT', 'UPDATE', 'DELETE'].some(function (e) { return triggersOf(ob, e).length; })) throw hint(err(334, 'Целевая таблица "' + ob.table.name + '" инструкции DML не может иметь включенные триггеры, если инструкция содержит предложение OUTPUT без предложения INTO.', o.line), 'Направьте OUTPUT в табличную переменную: OUTPUT inserted.* INTO @t.');
    var t = ob.table, blank = t.columns.map(function () { return null; }), extra = srcCols || [], cols = tcols(t, 'inserted').concat(tcols(t, 'deleted'), extra, [mkCol('$action', TY.str(10, true), '')]), items = [], C;
    if (T.maskCols) T.maskCols(S, ob, cols); C = rowCtx(S, cols, 'OUTPUT');
    o.items.forEach(function (it) {
      if (it.type === 'star') { cols.forEach(function (c, i) { if (it.qualifier && c.alias === low(it.qualifier) && c.lname.charCodeAt(0) !== 0) items.push({ name: c.name, type: c.type, fn: function (x) { return x.row[i]; } }); }); return; }
      var one = it.expr.type === 'col' && it.expr.parts.length === 1 ? it.expr.parts[0] : null;
      if (one && one !== '$action' && !extra.some(function (c) { return same(c.name, one); })) throw hint(err(207, 'Недопустимое имя столбца "' + one + '".', it.line), 'В OUTPUT укажите, какое значение нужно: inserted.' + one + ' — новое, deleted.' + one + ' — старое.');
      var v = val(it.expr, C); items.push({ name: it.alias || (it.expr.type === 'col' ? it.expr.parts[it.expr.parts.length - 1] : ''), type: v.type.kind === 'null' ? TY.int() : v.type, fn: v.fn });
    });
    var rows = list.map(function (x) { var ctx = { row: (x.ins || blank).concat(x.del || blank, x.src || extra.map(function () { return null; }), [x.act]), parent: null }; return items.map(function (i) { return i.fn(ctx); }); });
    if (T.maskOut) rows = T.maskOut(items, rows);
    if (!o.into) { T.putResult(S, items, rows); return; }
    var tob = T.findSource({ name: o.into.name, parts: o.into.parts, line: o.line, noperm: true }, S); ready(S, tob, 'INSERT', o.line);
    apply(S, tob, { ins: buildRows(S, tob, o.cols, rows, items.map(function (i) { return i.type; }), o.line, true) }, 'INSERT', o.line);
  }

  /* ================= INSERT ================= */
  // Полные строки таблицы из значений для выбранных столбцов
  function buildRows(S, ob, cols, rows, types, line, isSelect) {
    var t = ob.table, idc = -1, on = S.settings.identityInsert === ob.kind + ':' + ob.key, idx, seen = {}, rest = [];
    t.columns.forEach(function (c, i) { if (c.ident) idc = i; });
    if (cols) idx = cols.map(function (n) {
      var i = T.colIndex(t, n), c = t.columns[i];
      if (i < 0) { var e = err(207, 'Недопустимое имя столбца "' + n + '".', line); e.suggest = X.suggest(n, names(t.columns)); throw e; }
      if (seen[i]) throw err(264, 'Имя столбца "' + n + '" указано более одного раза в предложении SET или списке столбцов инструкции INSERT.', line);
      seen[i] = 1;
      if (c.comp) throw err(271, 'Столбец "' + n + '" не может быть изменен, так как он является вычисляемым столбцом или результатом оператора UNION.', line);
      if (c.rowver) throw err(273, 'Не удалось вставить явное значение в столбец с типом timestamp.', line);
      if (c.gen) throw err(13536, 'Не удалось вставить явное значение в столбец GENERATED ALWAYS в таблице "' + T.fullName(t) + '".', line);
      return i;
    });
    else { idx = []; t.columns.forEach(function (c, i) { if (!c.comp && !c.rowver && !c.gen && !c.ident) idx.push(i); }); }
    if (types.length !== idx.length) {
      var more = idx.length > types.length, text = 'Столбцов: ' + idx.length + ' (' + idx.map(function (i) { return t.columns[i].name; }).join(', ') + '), значений: ' + types.length + '.';
      if (!cols && types.length === idx.length + 1 && idc >= 0) throw hint(err(8101, 'Явное значение для столбца идентификаторов в таблице "' + t.name + '" может быть указано только тогда, когда используется список столбцов, а параметр IDENTITY_INSERT имеет значение ON.', line), on ? 'Свой номер можно вставить только вместе со списком столбцов: INSERT INTO ' + t.name + ' (' + names(t.columns).join(', ') + ') VALUES (…);' : 'Номер в столбце ' + t.columns[idc].name + ' сервер ставит сам: уберите его значение.');
      if (!cols) throw hint(err(213, 'Имя столбца или число предоставленных значений не соответствует определению таблицы.', line), text + ' Надёжнее перечислить столбцы: INSERT INTO ' + t.name + ' (…) VALUES (…);');
      throw hint(isSelect ? err(more ? 120 : 121, 'Список выбора для инструкции INSERT содержит ' + (more ? 'меньше' : 'больше') + ' элементов, чем список вставки. Число значений SELECT должно соответствовать числу столбцов INSERT.', line)
        : err(more ? 109 : 110, 'Инструкция INSERT содержит столбцов ' + (more ? 'больше' : 'меньше') + ', чем указано значений в предложении VALUES. Число значений предложения VALUES должно соответствовать числу столбцов, указанных в инструкции INSERT.', line), text);
    }
    var hasId = idx.indexOf(idc) >= 0;
    if (hasId && !on) throw hint(err(544, 'Невозможно вставить явное значение для столбца идентификаторов в таблице "' + t.name + '", если параметр IDENTITY_INSERT имеет значение OFF.', line), 'Номер в столбце ' + t.columns[idc].name + ' сервер ставит сам (IDENTITY). Уберите этот столбец из INSERT.');
    if (!hasId && on && idc >= 0) throw err(545, 'Явное значение должно быть указано для столбца идентификаторов в таблице "' + t.name + '", когда параметр IDENTITY_INSERT имеет значение ON.', line);
    t.columns.forEach(function (c, i) { if (idx.indexOf(i) < 0 && !c.comp) rest.push(i); });
    return rows.map(function (r) {
      X.tick(S); var o = t.columns.map(function () { return null; }), k;
      for (k = 0; k < idx.length; k++) o[idx[k]] = r[k] === DEFAULT ? defaultOf(S, t, idx[k]) : store(S, r[k], types[k], t, idx[k], ob, line);
      rest.forEach(function (i) {
        var c = t.columns[i], d = t.ident;
        if (c.ident) { d.last = d.last === null || d.last === undefined ? c.ident.seed : d.last + c.ident.inc; o[i] = S.identity = S.frame.identity = store(S, d.last, TY.int('bigint'), t, i, ob, line); }
        else if (c.def) o[i] = defaultOf(S, t, i);
      });
      if (hasId) { var v = o[idc], inc = t.columns[idc].ident.inc; if (t.ident.last === null || (inc > 0 ? v > t.ident.last : v < t.ident.last)) t.ident.last = v; S.identity = S.frame.identity = v; }
      return o;
    });
  }
  T.insertRows = function (S, ob, cols, rows, types, line) { ready(S, ob, 'INSERT', line); var b = buildRows(S, ob, cols, rows, types, line, true); apply(S, ob, { ins: b }, 'INSERT', line); return b; };

  // INSERT … SELECT … FROM (UPDATE | DELETE | MERGE … OUTPUT …) AS x: сначала выполняется вложенная команда, строки её OUTPUT — источник
  function nestedDml(S, q) {
    var f = q.body.type === 'core' && q.body.from; if (!f || !f.some(function (x) { return x.type === 'dmlsrc'; })) return q;
    var n = f[0], q2 = copy(q), out = S.out, cap = { results: [], messages: [], log: [] }; if (f.length > 1) return q;
    S.out = cap; try { RUN[n.st.type](n.st, S); } finally { S.out = out; }
    var r = cap.results[cap.results.length - 1]; if (n.cols && n.cols.length !== r.cols.length) throw err(n.cols.length < r.cols.length ? 8158 : 8159, 'В "' + n.alias + '" ' + (n.cols.length < r.cols.length ? 'больше' : 'меньше') + ' столбцов, чем указано в списке столбцов.', n.line);
    q2.body = withProps(q.body, { from: [{ type: 'rowset', alias: n.alias, cols: n.cols, line: n.line, data: { cols: r.cols, rows: r.raw } }] }); return q2;
  }
  // Уникальный индекс с IGNORE_DUP_KEY = ON: повторы не вставляются, вместо ошибки — предупреждение
  function skipDups(S, ob, rows) {
    var t = ob.table, l = (t.keys || []).map(function (k) { return { x: k, cols: k.cols }; }).concat((t.indexes || []).filter(function (x) { return x.unique && !x.disabled; }).map(function (x) { return { x: x, cols: names(x.cols) }; })).filter(function (q) { return q.x.ignoreDup; });
    if (!l.length || !rows.length) return rows; calcComputed(S, t, rows); var n = rows.length;
    l.forEach(function (q) {
      var idx = idxOf(t, q.cols), f = q.x.filter ? cond(q.x.filter.expr, rowCtx(S, tcols(t))).fn : null, ok = function (r) { return !f || f({ row: r, parent: null }) === true; }, seen = new Set();
      t.rows.forEach(function (r) { if (ok(r)) seen.add(T.keyText(t, idx, r)); });
      rows = rows.filter(function (r) { if (!ok(r)) return true; var k = T.keyText(t, idx, r); if (seen.has(k)) return false; seen.add(k); return true; });
    });
    if (rows.length < n) T.say(S, 'Повторяющийся ключ был пропущен.'); return rows;
  }

  RUN.insert = dml(function (st, S) {
    var node = { type: 'table', name: st.target.name, parts: st.target.parts, line: st.target.line || st.line, noperm: true }, line = st.line, cols = st.cols, map = null, chk = null, built = [], ob, p;
    S.dmlEv = 'INSERT';
    var isCte = st.with && node.parts.length === 1 && st.with.some(function (w) { return same(w.name, node.name); });
    ob = isCte ? null : T.findSource(node, S);
    if (ob && ob.kind === 'sys') throw err(259, 'Нерегламентированные обновления системных каталогов запрещены.', line);
    if (ob && ob.view && insteadOf(S, ob, 'INSERT').length) ob = virtual(ob, S);
    else if (isCte || (ob && ob.view)) {
      if (ob && !cols) cols = names(T.viewCols(ob.view, ob.db, S)); if (ob && ob.view.check) chk = ob.view;
      var m = mark(node, S, st.with, cols && cols[0], line); ob = m.ob; map = m.map;
    }
    ready(S, ob, 'INSERT', line);
    if (map && cols) cols = cols.map(function (n) { if (!map[low(n)] && m.other && m.other[low(n)]) throw manyBase(st.target.name, line); if (!map[low(n)]) throw err(4406, 'Не удалось обновить или вставить представление или функцию "' + st.target.name + '", так как они содержат производное или постоянное поле.', line); return map[low(n)]; });
    var env = envOf(S, st.with, st);
    if (st.defaults) built = buildRows(S, ob, [], [[]], [], line);
    else if (st.values) {
      var C = { scope: new Scope([], null), mode: 'row', session: S, env: env, clause: 'VALUES', allowWin: false };
      st.values.forEach(function (r) { // у каждой строки VALUES свои типы
        var cs = r.map(function (e) {
          if (e.type === 'default') return { type: TY.nul(), fn: function () { return DEFAULT; } };
          if (e.type === 'col') throw hint(err(128, 'Имя "' + e.parts.join('.') + '" не разрешено в данном контексте. Допустимыми выражениями являются константы, константные выражения и (в некоторых контекстах) переменные. Имена столбцов не разрешены.', line), 'Текст в VALUES пишут в апострофах: N\'' + e.parts.join('.') + '\'.');
          return val(e, C);
        });
        built = built.concat(buildRows(S, ob, cols, [cs.map(function (c) { return c.fn(ROOT); })], cs.map(function (c) { return c.type; }), line));
      });
    } else if (st.exec) {
      if (S.insExec) throw hint(err(8164, 'Инструкция INSERT EXEC не может быть вложенной.', line), 'Процедура, которую вызывает INSERT … EXEC, сама делает INSERT … EXEC. Перепишите внутреннюю на табличную функцию или OUTPUT-параметр.');
      var out = S.out, cap = { results: [], messages: out.messages, log: [] }; S.out = cap; S.tryDepth++; S.insExec = true;
      try { T.runStep(st.exec, S); } finally { S.out = out; S.tryDepth--; S.insExec = false; }
      if (ob.kind === 'base') ob.table = ob.db.tables[ob.key];
      cap.results.forEach(function (x) { built = built.concat(buildRows(S, ob, cols, x.raw, x.cols.map(function (c) { return c.type; }), line, true)); });
    } else {
      p = X.compileQuery(nestedDml(S, st.query), env, null, { stmt: st }); var rows = p.run({ row: [], parent: null }), pc = p.cols; if (T.maskOut) rows = T.maskOut(pc, rows);
      if (st.query.forJson || st.query.forXml) { var fx = T.formatFor(st.query, pc, rows, S); rows = fx.rows; pc = fx.cols; }
      if (st.top) rows = rows.slice(0, evalIn(S, st.top.expr).value); rows = T.limitRows(S, rows);
      built = buildRows(S, ob, cols, rows, pc.map(function (c) { return c.nul ? TY.nul() : c.type; }), line, true);
    }
    var inst = insteadOf(S, ob, 'INSERT');
    if (inst.length) { calcComputed(S, ob.table, built); inst.forEach(function (x) { fire(S, x, ob, built, []); }); T.rowsMsg(S, built.length); return; }
    built = skipDups(S, ob, built);
    apply(S, ob, { ins: built }, 'INSERT', line);
    if (chk) viewCheck(S, chk, ob, built, line);
    output(S, st.output, ob, null, built.map(function (r) { return { ins: r, act: 'INSERT' }; }));
    done(S, 'INSERT', ob, built.length, [{ ev: 'INSERT', ins: built, del: [] }]);
  });
  function done(S, verb, ob, n, list, cols) { if (T.onChange) T.onChange(S, verb, ob, n); runTriggers(S, ob, list, cols); T.rowsMsg(S, n); }   // сначала сообщения триггера, потом число строк самой команды
  // WITH CHECK OPTION: изменённая строка должна остаться видна через представление
  function viewCheck(S, m, ob, rows, line) {
    var q = through(m.query, S, null, m.name, null, line).query, p = X.compileQuery(q, new Env(null, S), null, {}), ids = new Set(p.run(ROOT).map(function (r) { return r[r.length - 1]; }));
    rows.forEach(function (r) { if (!ids.has(ob.table.rows.indexOf(r))) throw hint(err(550, 'Попытка вставки или обновления завершилась неудачей, так как целевое представление либо указывает параметр WITH CHECK OPTION, либо относится к представлению, в котором указан параметр WITH CHECK OPTION, и одна или несколько строк, полученных в результате операции, не определены ограничением CHECK OPTION.', line), 'Строка не проходит условие WHERE представления ' + m.name + ', а WITH CHECK OPTION это запрещает.'); });
  }

  /* ================= UPDATE и DELETE ================= */
  function compileSets(S, sets, p) {
    var t = p.ob.table, seen = {};
    return sets.map(function (s) {
      var o = { v: s.v ? low(s.v) : null, i: -1 }, c;
      if (s.v && !S.vars[o.v]) throw err(137, 'Необходимо объявить скалярную переменную "' + s.v + '".', s.line);
      if (s.col) {
        if (s.qual && !same(s.qual, p.alias) && !same(s.qual, t.name)) throw hint(err(4104, 'Не удалось привязать составной идентификатор "' + s.qual + '.' + s.col + '".', s.line), 'За один UPDATE меняется одна таблица — та, что указана сразу после UPDATE.');
        o.i = p.map[low(s.col)] ? T.colIndex(t, p.map[low(s.col)]) : -1; c = t.columns[o.i];
        if (o.i < 0 && p.other && !s.qual && names(p.src.cols).some(function (n) { return same(n, s.col); })) { // столбец есть, но не из изменяемой таблицы
          if (p.other[low(s.col)]) throw manyBase(p.alias, s.line);
          throw hint(err(4406, 'Не удалось обновить или вставить представление или функцию "' + p.alias + '", так как они содержат производное или постоянное поле.', s.line), 'Столбец ' + s.col + ' вычисляется в запросе. Меняйте столбцы, из которых он собран.');
        }
        if (o.i < 0) { var e = err(207, 'Недопустимое имя столбца "' + s.col + '".', s.line); e.suggest = X.suggest(s.col, names(t.columns)); throw e; }
        if (seen[o.i]) throw err(264, 'Имя столбца "' + s.col + '" указано более одного раза в предложении SET или списке столбцов инструкции INSERT. Столбцу нельзя присвоить более одного значения в одном предложении.', s.line);
        seen[o.i] = 1; if (T.checkColPerm) T.checkColPerm(S, 'UPDATE', p.ob, c.name, s.line);
        if (c.ident) throw err(8102, 'Невозможно обновить столбец идентификаторов "' + c.name + '".', s.line);
        if (c.comp) throw err(271, 'Столбец "' + c.name + '" не может быть изменен, так как он является вычисляемым столбцом или результатом оператора UNION.', s.line);
        if (c.rowver) throw err(272, 'Не удалось обновить столбец с типом timestamp.', s.line);
        if (c.gen) throw err(13537, 'Не удалось обновить столбцы GENERATED ALWAYS в таблице "' + T.fullName(t) + '".', s.line);
      }
      if (s.expr.type === 'default') { o.def = true; return o; }
      var ex = s.expr, op = s.op || s.vop;
      if (op) ex = { type: 'bin', op: op, left: s.v ? { type: 'var', name: s.v, line: s.line } : { type: 'col', parts: [p.alias, s.col], line: s.line }, right: { type: 'paren', expr: ex, line: s.line }, line: s.line };
      if (hasAgg(ex)) throw hint(err(157, 'Агрегат не может находиться в списке SET инструкции UPDATE.', s.line), 'Итог посчитайте в подзапросе: SET ' + (s.col || s.v) + ' = (SELECT SUM(…) FROM … WHERE …).');
      o.c = val(ex, X.sub(p.C, { clause: 'SET' })); return o;
    });
  }
  function setRow(S, sets, ctx, old, p, line) {
    var t = p.ob.table, r = old.slice();
    sets.forEach(function (s) {
      var v = s.def ? defaultOf(S, t, s.i) : s.c.fn(ctx);
      if (s.v) { var x = S.vars[s.v]; x.value = v === null ? null : convert(v, s.c.type.kind === 'null' ? x.type : s.c.type, x.type, { settings: S.settings }); }
      if (s.i >= 0) r[s.i] = s.def ? v : store(S, v, s.c.type, t, s.i, p.ob, line);
    });
    return r;
  }
  RUN.update = dml(function (st, S) {
    var first = st.sets.filter(function (s) { return s.col; })[0], p = targetPlan(st, S, 'UPDATE', first && first.col), sets = compileSets(S, st.sets, p), t = p.ob.table, upd = new Map(), ctx = { row: null, parent: null };
    var list = p.rows.map(function (row) { ctx.row = row; var i = row[p.ri], nr = setRow(S, sets, ctx, t.rows[i], p, st.line); upd.set(i, nr); return { ins: nr, del: t.rows[i], src: row, act: 'UPDATE' }; });
    var ins = list.map(function (x) { return x.ins; }), del = list.map(function (x) { return x.del; }), cols = sets.filter(function (s) { return s.i >= 0; }).map(function (s) { return low(t.columns[s.i].name); });
    var inst = insteadOf(S, p.ob, 'UPDATE');
    if (inst.length) { inst.forEach(function (m) { fire(S, m, p.ob, ins, del, cols); }); T.rowsMsg(S, list.length); return; }
    if (list.length && cols.length) apply(S, p.ob, { upd: upd }, 'UPDATE', st.line);
    if (p.ob.via && p.ob.via.check) viewCheck(S, p.ob.via, p.ob, ins, st.line);
    if (p.cur && ins.length) p.cur.refs[p.cur.pos] = ins[0];
    output(S, st.output, p.ob, p.src.cols, list); done(S, 'UPDATE', p.ob, list.length, [{ ev: 'UPDATE', ins: ins, del: del }], cols);
  });
  RUN['delete'] = dml(function (st, S) {
    var p = targetPlan(st, S, 'DELETE'), t = p.ob.table, del = new Set(), list = p.rows.map(function (row) { del.add(row[p.ri]); return { del: t.rows[row[p.ri]], src: row, act: 'DELETE' }; }), old = list.map(function (x) { return x.del; });
    var inst = insteadOf(S, p.ob, 'DELETE');
    if (inst.length) { inst.forEach(function (m) { fire(S, m, p.ob, [], old); }); T.rowsMsg(S, list.length); return; }
    if (list.length) apply(S, p.ob, { del: del }, 'DELETE', st.line);
    output(S, st.output, p.ob, p.src.cols, list); done(S, 'DELETE', p.ob, list.length, [{ ev: 'DELETE', ins: [], del: old }]);
  });
  RUN.truncate = function (st, S) {
    return T.atomic(S, function () {
      var ob = T.findSource({ name: st.target.name, parts: st.target.parts, line: st.line, noperm: true }, S), t;
      if (!ob.table || ob.kind === 'pseudo') throw err(4708, 'Не удалось усечь объект "' + st.target.name + '", так как он не является таблицей.', st.line);
      ready(S, ob, 'ALTER', st.line);
      if (ob.kind === 'base') Object.keys(ob.db.tables).forEach(function (k) {
        (ob.db.tables[k].fks || []).forEach(function (f) { if (k !== ob.key && T.tableKey(f.ref.schema, f.ref.table) === ob.key) throw hint(err(4712, 'Не удается усечь таблицу "' + st.target.name + '", так как на нее ссылается ограничение FOREIGN KEY.', st.line), 'На таблицу ссылается ' + ob.db.tables[k].name + ' (' + f.name + '). TRUNCATE не проверяет ссылки, поэтому запрещён. Используйте DELETE.'); });
      });
      if (ob.table.temporal || ob.table.historyOf) throw err(13545, 'Не удалось усечь таблицу "' + T.fullName(ob.table) + '", так как это таблица с управлением версиями системы.', st.line);
      t = withProps(ob.table, { rows: st.partitions && T.truncatePartitions ? T.truncatePartitions(S, ob, st) : [] }); if (t.ident && !st.partitions) t.ident = { last: null };
      setTable(S, ob, t); S.rowcount = 0;
    });
  };

  /* ================= MERGE ================= */
  RUN.merge = dml(function (st, S) {
    S.dmlEv = 'UPDATE';
    var node = { type: 'table', name: st.target.name, parts: st.target.parts, alias: st.alias, line: st.target.line }, m = mark(node, S, st.with, null, st.line), line = st.line;
    ready(S, m.ob, st.clauses[0].action, line); if (T.checkPerm && m.ob.kind === 'base') st.clauses.forEach(function (c) { T.checkPerm(S, c.action, m.ob, c.line); });
    if (st.source.type === 'join') throw hint(err(102, 'Соединение таблиц в USING нужно взять в подзапрос: USING (SELECT …) AS s', line), 'Оформите источник подзапросом с псевдонимом.');
    var env = envOf(S, m.withs, st), plan = X.compileSource({ type: 'join', kind: 'FULL', left: m.node, right: withProps(st.source, { mark: SRID }), on: st.on, line: line }, env, null);
    var ri = names(plan.cols).indexOf(RID), si = names(plan.cols).indexOf(SRID), t = m.ob.table;
    var C = { scope: new Scope(plan.cols, null), env: env, session: S, mode: 'row', clause: 'MERGE', allowWin: false }, p = { ob: m.ob, map: m.map, alias: st.alias || node.name, C: C };
    var cl = st.clauses.map(function (c) {
      return {
        kind: c.kind, action: c.action, line: c.line, cond: c.cond ? cond(c.cond, C).fn : null, sets: c.sets ? compileSets(S, c.sets, p) : null,
        vals: c.values ? c.values.map(function (e) { return e.type === 'default' ? { type: TY.nul(), fn: function () { return DEFAULT; } } : val(e, C); }) : [], cols: c.cols ? c.cols.map(function (n) { return m.map[low(n)] || n; }) : c.defaults ? [] : null
      };
    });
    var upd = new Map(), del = new Set(), ins = [], list = [], hit = new Set(), ctx = { row: null, parent: null };
    plan.run(ROOT).forEach(function (row) {
      ctx.row = row; X.tick(S); if (S.settings.rowlimit && list.length >= S.settings.rowlimit) return;
      var tr = row[ri], kind = tr === null ? 'nmt' : row[si] === null ? 'nms' : 'matched', c = cl.filter(function (x) { return x.kind === kind && (!x.cond || x.cond(ctx) === true); })[0];
      if (!c) return;
      if (kind === 'matched') { if (hit.has(tr)) throw hint(err(8672, 'Инструкция MERGE пыталась обновить или удалить одну и ту же строку более одного раза. Это происходит, если целевая строка соответствует более чем одной исходной строке. Уточните предложение ON или используйте предложение GROUP BY для группировки исходных строк.', line), 'В источнике несколько строк с одним ключом. Уберите повторы до MERGE.'); hit.add(tr); }
      if (c.action === 'UPDATE') { var nr = setRow(S, c.sets, ctx, t.rows[tr], p, c.line); upd.set(tr, nr); list.push({ ins: nr, del: t.rows[tr], src: row, act: 'UPDATE' }); }
      else if (c.action === 'DELETE') { del.add(tr); list.push({ del: t.rows[tr], src: row, act: 'DELETE' }); }
      else { var b = buildRows(S, m.ob, c.cols, [c.vals.map(function (v) { return v.fn(ctx); })], c.vals.map(function (v) { return v.type; }), c.line)[0]; ins.push(b); list.push({ ins: b, src: row, act: 'INSERT' }); }
    });
    if (list.length) apply(S, m.ob, { ins: ins, upd: upd.size ? upd : null, del: del.size ? del : null }, 'MERGE', line);
    output(S, st.output, m.ob, plan.cols, list);
    function take(a, k) { return list.filter(function (x) { return x.act === a && x[k]; }).map(function (x) { return x[k]; }); }
    done(S, 'MERGE', m.ob, list.length, ['INSERT', 'UPDATE', 'DELETE'].filter(function (a) { return cl.some(function (c) { return c.action === a; }); }).map(function (a) { return { ev: a, ins: take(a, 'ins'), del: take(a, 'del') }; }));
  });
})(typeof window !== 'undefined' ? window : globalThis);
