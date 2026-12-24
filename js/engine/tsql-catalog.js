/* ============================================================
   Учебный движок T-SQL. Часть 5: каталог объектов базы
   Таблица: { name, schema, id, columns, rows, keys, fks, checks, indexes, ident, trigs }
     columns[i]: { name, type, decl, desc, notNull, ident: {seed, inc}, def: {name, text, expr}, comp: {text, expr, persisted}, mask, hidden }
     keys:    [{ name, kind: 'PK'|'UQ', cols: ['ClientID'], clustered }]
     fks:     [{ name, cols, ref: {schema, table}, refCols, onDelete, onUpdate, disabled, untrusted }]
     checks:  [{ name, text, expr, disabled }]
     indexes: [{ name, cols: [{ name, desc }], include: [], unique, clustered, kind, filter: {text, expr}, disabled }]
     ident:   { last } — общий счётчик: ROLLBACK его не возвращает, как и в SQL Server
   db.objs — каталог остального:
     schemas  { имя: {name, id, owner} }
     mods     { 'dbo.имя': {kind: 'view'|'proc'|'func'|'trigger', schema, name, text, ast, …} }
     seqs, syns, types — последовательности, синонимы, пользовательские типы
     props    { recovery, compat, … } ; sec — безопасность, admin — прочее (js/engine/tsql-admin.js)
   Записи не меняются на месте: изменение — это новая запись под тем же ключом (T.setTable, T.putObj).
   Поэтому снимок базы (T.snapshot) — это копия списков, а не данных: на нём держатся ROLLBACK и откат неудачной команды.
   ============================================================ */
(function (G) {
  'use strict';
  var T = G.TSQL, err = T.err, TY = T.TY;
  var BASE_DATE = Date.UTC(2026, 0, 12, 9, 0, 0);

  function copy(o) { var r = {}; for (var k in o) r[k] = o[k]; return r; }
  function low(s) { return String(s == null ? '' : s).toLowerCase(); }
  T.copyObj = copy;

  /* ---------------- Каталог базы ---------------- */
  T.objs = function (db) {
    if (!db.objs) db.objs = { schemas: { dbo: { name: 'dbo', id: 1, owner: 'dbo' } }, mods: {}, seqs: {}, syns: {}, types: {}, props: {}, sec: {}, admin: {}, nextId: 901578250 };
    return db.objs;
  };
  function copyObjs(o) { if (!o) return null; var r = {}; for (var k in o) r[k] = o[k] && typeof o[k] === 'object' ? copy(o[k]) : o[k]; return r; }
  T.newId = function (db) { var o = T.objs(db); o.nextId += 16000057; return o.nextId; };
  // Ключ таблицы в db.tables: dbo — просто имя, другие схемы — «схема.имя»
  T.tableKey = function (schema, name) { var s = low(schema || 'dbo'); return (s === 'dbo' ? '' : s + '.') + low(name); };
  T.objKey = function (schema, name) { return low(schema || 'dbo') + '.' + low(name); };
  T.tableSchema = function (t) { return t.schema || 'dbo'; };
  T.fullName = function (t) { return (t.schema || 'dbo') + '.' + t.name; };

  // Быстрая копия базы для работы «с изменениями»: строки общие, пока их не меняют
  T.cloneDb = function (db) {
    T.objs(db);
    var r = { name: db.name, tables: {}, objs: copyObjs(db.objs), rowver: db.rowver };
    Object.keys(db.tables).forEach(function (k) { var t = copy(db.tables[k]); if (t.ident) t.ident = { last: t.ident.last }; r.tables[k] = t; });
    Object.keys(r.objs.seqs).forEach(function (k) { r.objs.seqs[k] = copy(r.objs.seqs[k]); r.objs.seqs[k].cur = copy(r.objs.seqs[k].cur); });
    return r;
  };
  T.snapshot = function (db) { return { db: db, tables: copy(db.tables), objs: copyObjs(db.objs) }; };
  T.restoreSnap = function (s) { s.db.tables = copy(s.tables); s.db.objs = copyObjs(s.objs); };

  // Первичные ключи и связи учебной базы становятся настоящими ограничениями
  T.attachKeys = function (db, pks, relations) {
    if (db._keyed) return db; db._keyed = true;
    Object.keys(pks || {}).forEach(function (n) {
      var t = db.tables[low(n)]; if (!t || !pks[n]) return;
      var c = t.columns.filter(function (x) { return low(x.name) === low(pks[n]); })[0];
      if (c) { t.keys = [{ name: 'PK_' + t.name, kind: 'PK', cols: [c.name], clustered: true }]; c.pk = true; }
    });
    (relations || []).forEach(function (r) {
      var a = String(r[0]).split('.'), b = String(r[1]).split('.'), t = db.tables[low(a[0])], p = db.tables[low(b[0])];
      if (!t || !p || !(p.keys || []).some(function (k) { return k.cols.length === 1 && low(k.cols[0]) === low(b[1]); })) return;
      var name = 'FK_' + t.name + '_' + p.name; t.fks = t.fks || [];
      if (t.fks.some(function (f) { return f.name === name; })) name += '_' + a[1];
      t.fks.push({ name: name, cols: [a[1]], ref: { schema: 'dbo', table: p.name }, refCols: [b[1]], onDelete: 'NO ACTION', onUpdate: 'NO ACTION' });
    });
    return db;
  };

  /* ---------------- Столбцы ---------------- */
  T.colIndex = function (t, name) { var l = low(name); for (var i = 0; i < t.columns.length; i++) if (low(t.columns[i].name) === l) return i; return -1; };
  // «Может быть пустым»: у созданных таблиц — как объявлено, у исходных учебных — по данным
  T.isNullable = function (t, i) {
    var c = t.columns[i];
    if (c.notNull !== undefined) return !c.notNull;
    var m = t._nul || (t._nul = {});
    if (m[i] === undefined) m[i] = !t.rows.length || t.rows.some(function (r) { return r[i] === null; });
    return m[i];
  };
  // Перед первым изменением учебной таблицы её правила фиксируются: дальше они не зависят от данных
  T.fixMeta = function (t) {
    if (t.columns.every(function (c) { return c.notNull !== undefined; })) return t;
    var r = copy(t); r.columns = t.columns.map(function (c, i) { if (c.notNull !== undefined) return c; var x = copy(c); x.notNull = !T.isNullable(t, i); return x; });
    return r;
  };
  // Имя типа, как его объявили: char(3), money …
  T.declaredType = function (c) {
    var t = c.type, name = c.decl ? low(c.decl).replace(/\s*\(.*$/, '').trim() : t.kind === 'decimal' ? 'decimal' : T.typeName(t);
    name = { integer: 'int', dec: 'decimal' }[name] || name;
    var isDec = t.kind === 'decimal', isInt = t.kind === 'int', wide = t.kind === 'str' && t.n;
    var prec = isDec ? t.p : isInt ? { tinyint: 3, smallint: 5, int: 10, bigint: 19 }[t.sub || 'int'] : name === 'real' ? 24 : t.kind === 'float' ? 53 : null;
    var bytes = t.kind === 'str' || t.kind === 'bin' ? (t.len < 0 ? -1 : t.len * (wide ? 2 : 1)) : isInt ? { tinyint: 1, smallint: 2, int: 4, bigint: 8 }[t.sub || 'int'] : isDec ? (t.p < 10 ? 5 : t.p < 20 ? 9 : t.p < 29 ? 13 : 17) : name === 'real' ? 4 : t.kind === 'date' ? 3 : t.kind === 'time' ? 5 : t.kind === 'bit' ? 1 : t.kind === 'guid' ? 16 : 8;
    return {
      name: name, len: t.kind === 'str' || t.kind === 'bin' ? t.len : null, prec: prec, scale: isDec ? t.s : isInt ? 0 : null, bytes: bytes,
      sysPrec: prec || { date: 10, datetime: 23, time: 16, bit: 1 }[t.kind] || 0, sysScale: isDec ? t.s : t.kind === 'datetime' ? (/2$/.test(name) ? 7 : 3) : t.kind === 'time' ? t.s : 0
    };
  };
  // Полная запись типа: nvarchar(50), decimal(18,2)
  T.declText = function (c) {
    if (c.decl && /\(/.test(c.decl)) return low(c.decl).replace(/\s+/g, '');
    var d = T.declaredType(c), t = c.type;
    if (/^(text|ntext|image|xml|sql_variant|rowversion|timestamp)$/.test(d.name)) return d.name;
    if (t.kind === 'str' || t.kind === 'bin') return d.name + '(' + (t.len < 0 ? 'max' : t.len) + ')';
    if (t.kind === 'decimal' && !/money/.test(d.name)) return d.name + '(' + t.p + ',' + t.s + ')';
    return d.name;
  };

  /* ---------------- Номера объектов ---------------- */
  T.tableId = function (db, key) {
    var t = db.tables[key]; if (t.id) return t.id;
    var ids = db._ids || (db._ids = {}), names = Object.keys(db.tables);
    if (!ids[key]) ids[key] = 245575913 + names.indexOf(key) * 16000057;
    return ids[key];
  };
  function hash(s) { var h = 0x811c9dc5, g = 5381; for (var i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0; g = (Math.imul(g, 33) + s.charCodeAt(i)) >>> 0; } return ('0000000' + h.toString(16)).slice(-8).toUpperCase() + ('0000000' + g.toString(16)).slice(-8).toUpperCase(); }
  T.autoName = function (prefix, table, cols) {
    var h = hash(prefix + table + (cols || []).join());
    return prefix === 'PK' || prefix === 'UQ' ? prefix + '__' + table.slice(0, 9) + '__' + h : prefix + '__' + table.slice(0, 9) + '__' + (cols && cols[0] ? cols[0].slice(0, 5) + '__' : '') + h.slice(0, 8);
  };
  function idOf(name) { return 581577110 + parseInt(hash(low(name)).slice(0, 7), 16) % 1500000000; }
  T.nameId = idOf;

  /* ---------------- Уникальные ключи: таблица значений ----------------
     Строится один раз на набор строк; при вставке дополняется, а не пересчитывается. */
  T.keyText = function (t, idx, row) { var s = ''; for (var i = 0; i < idx.length; i++) s += T.keyOf(row[idx[i]], T.ckind(t.columns[idx[i]].type)) + '\u0001'; return s; };
  T.keyMap = function (t, cols) {
    var name = low(cols.join('|')), all = t._maps || (t._maps = {}), m = all[name];
    if (m && m.rows === t.rows) return m.map;
    var idx = cols.map(function (c) { return T.colIndex(t, c); }), map = new Map();
    t.rows.forEach(function (r, i) { var k = T.keyText(t, idx, r); if (!map.has(k)) map.set(k, i); });
    all[name] = { rows: t.rows, map: map };
    return map;
  };

  /* ---------------- Что изменилось в базе ---------------- */
  T.dbDiff = function (a, b) {
    var out = [], K = {};
    Object.keys(a.tables).concat(Object.keys(b.tables)).forEach(function (k) { K[k] = 1; });
    Object.keys(K).forEach(function (k) {
      var x = a.tables[k], y = b.tables[k], full = T.fullName(y || x).replace(/^dbo\./, '');
      if (x === y || (x && y && x.rows === y.rows && x.columns === y.columns && x.keys === y.keys && x.fks === y.fks && x.checks === y.checks && x.indexes === y.indexes && x.compression === y.compression && x.temporal === y.temporal)) return;
      var cols = (y || x).columns.map(function (c) { return c.name; }), types = (y || x).columns.map(function (c) { return c.type; });
      function show(r, t) { return r.map(function (v, i) { return T.display(v, t.columns[i].type); }); }
      if (!y) { out.push({ kind: 'table', name: full, state: 'dropped', columns: cols, added: [], deleted: x.rows.map(function (r) { return show(r, x); }), updated: [], schema: [] }); return; }
      if (!x) { out.push({ kind: 'table', name: full, state: 'new', columns: cols, types: types.map(T.typeFull), added: y.rows.map(function (r) { return show(r, y); }), deleted: [], updated: [], schema: y.columns.map(function (c, i) { return '+ ' + T.colText(y, i); }).concat(consText(y).map(function (s) { return '+ ' + s; })) }); return; }
      var d = { kind: 'table', name: full, state: 'changed', columns: cols, types: types.map(T.typeFull), added: [], deleted: [], updated: [], schema: [] };
      var tx = {}, ty = {};
      x.columns.forEach(function (c, i) { tx[c.name] = T.colText(x, i); }); y.columns.forEach(function (c, i) { ty[c.name] = T.colText(y, i); });
      Object.keys(ty).forEach(function (n) { if (!tx[n]) d.schema.push('+ столбец ' + ty[n]); else if (tx[n] !== ty[n]) d.schema.push('~ столбец ' + tx[n] + ' → ' + ty[n]); });
      Object.keys(tx).forEach(function (n) { if (!ty[n]) d.schema.push('− столбец ' + tx[n]); });
      var cx = consText(x), cy = consText(y);
      cy.forEach(function (s) { if (cx.indexOf(s) < 0) d.schema.push('+ ' + s); }); cx.forEach(function (s) { if (cy.indexOf(s) < 0) d.schema.push('− ' + s); });
      if (x.rows !== y.rows) {
        // строки, которых не касались, — это те же самые массивы; остальные сопоставляются по первичному ключу
        var inY = new Set(y.rows), inX = new Set(x.rows), gone = x.rows.filter(function (r) { return !inY.has(r); }), come = y.rows.filter(function (r) { return !inX.has(r); });
        var pk = (y.keys || []).filter(function (q) { return q.kind === 'PK'; })[0], keyOf = pk && pk.cols.every(function (c) { return T.colIndex(x, c) >= 0; }) ? pk.cols : null;
        var same = x.columns.length === y.columns.length && x.columns.every(function (c, i) { return c.name === y.columns[i].name; });
        // состав столбцов мог поменяться: старые строки приводятся к новым столбцам, сравниваются общие
        var pos = y.columns.map(function (c) { return T.colIndex(x, c.name); }), common = pos.map(function (p, i) { return i; }).filter(function (i) { return pos[i] >= 0; });
        var fit = same ? function (r) { return r; } : function (r) { return pos.map(function (p) { return p < 0 ? null : r[p]; }); };
        var map = new Map(), text = function (r) { return common.map(function (i) { return T.keyOf(r[i], T.ckind(y.columns[i].type)); }).join('\u0001'); };
        var kIdx = keyOf && keyOf.map(function (c) { return T.colIndex(y, c); });
        gone.forEach(function (r) { r = fit(r); var q = keyOf ? T.keyText(y, kIdx, r) : text(r); if (!map.has(q)) map.set(q, []); map.get(q).push(r); });
        come.forEach(function (r) {
          var l = map.get(keyOf ? T.keyText(y, kIdx, r) : text(r));
          if (l && l.length) { var o = l.shift(), was = show(o, y), now = show(r, y); if (text(o) !== text(r) || was.join('\u0001') !== now.join('\u0001')) d.updated.push({ before: was, after: now }); }   // правка регистра и пробелов — тоже изменение
          else d.added.push(show(r, y));
        });
        map.forEach(function (l) { l.forEach(function (r) { d.deleted.push(show(r, y)); }); });
      }
      if (d.schema.length || d.added.length || d.deleted.length || d.updated.length) out.push(d);
    });
    var A = T.objs(a), B = T.objs(b);
    function list(m1, m2, kindOf, nameOf) {
      Object.keys(m2).forEach(function (k) { if (!m1[k]) out.push({ kind: kindOf(m2[k]), name: nameOf(m2[k], k), state: 'new' }); else if (m1[k] !== m2[k] && (m2[k].text !== m1[k].text || m2[k].text === undefined || String(m2[k].names) !== String(m1[k].names) || m2[k].indexes !== m1[k].indexes)) out.push({ kind: kindOf(m2[k]), name: nameOf(m2[k], k), state: 'changed' }); });
      Object.keys(m1).forEach(function (k) { if (!m2[k]) out.push({ kind: kindOf(m1[k]), name: nameOf(m1[k], k), state: 'dropped' }); });
    }
    function nm(o) { return ((o.schema && o.schema !== 'dbo') ? o.schema + '.' : '') + o.name; }
    list(A.schemas, B.schemas, function () { return 'schema'; }, nm); list(A.mods, B.mods, function (o) { return o.kind; }, nm);
    list(A.syns, B.syns, function () { return 'synonym'; }, nm); list(A.types, B.types, function () { return 'type'; }, nm);
    Object.keys(B.seqs).forEach(function (k) { if (!A.seqs[k]) out.push({ kind: 'sequence', name: nm(B.seqs[k]), state: 'new' }); }); Object.keys(A.seqs).forEach(function (k) { if (!B.seqs[k]) out.push({ kind: 'sequence', name: nm(A.seqs[k]), state: 'dropped' }); });
    (T.diffHooks || []).forEach(function (f) { f(A, B, out, a, b); });
    return out;
  };
  // Описание столбца и ограничений словами SQL — для «Что изменилось» и sp_help
  T.colText = function (t, i) {
    var c = t.columns[i];
    if (c.comp) return c.name + ' AS ' + c.comp.text + (c.comp.persisted ? ' PERSISTED' : '');
    return c.name + ' ' + T.declText(c) + (c.ident ? ' IDENTITY(' + c.ident.seed + ',' + c.ident.inc + ')' : '') + (c.sparse ? ' SPARSE' : '') + (T.isNullable(t, i) ? ' NULL' : ' NOT NULL') + (c.def ? ' DEFAULT ' + c.def.text : '');
  };
  function consText(t) {
    var o = [];
    (t.keys || []).forEach(function (k) { o.push((k.kind === 'PK' ? 'PRIMARY KEY' : 'UNIQUE') + ' (' + k.cols.join(', ') + ')'); });
    (t.fks || []).forEach(function (f) { o.push('FOREIGN KEY (' + f.cols.join(', ') + ') → ' + f.ref.table + ' (' + f.refCols.join(', ') + ')' + (f.onDelete !== 'NO ACTION' ? ' ON DELETE ' + f.onDelete : '') + (f.onUpdate !== 'NO ACTION' ? ' ON UPDATE ' + f.onUpdate : '') + (f.disabled ? ' (отключено)' : '')); });
    (t.checks || []).forEach(function (c) { o.push('CHECK ' + c.text + (c.disabled ? ' (отключено)' : '')); });
    (t.indexes || []).forEach(function (x) { o.push((x.unique ? 'уникальный ' : '') + 'индекс ' + x.name + ' (' + x.cols.map(function (c) { return c.name + (c.desc ? ' DESC' : ''); }).join(', ') + ')' + (x.include && x.include.length ? ' INCLUDE (' + x.include.join(', ') + ')' : '') + (x.filter ? ' WHERE ' + x.filter.text : '') + (x.disabled ? ' (отключён)' : '')); });
    if (t.compression && t.compression !== 'NONE') o.push('сжатие ' + t.compression);
    if (t.temporal) o.push('ведётся история (SYSTEM_VERSIONING)');
    return o;
  }
  T.consText = consText;

  /* ---------------- Служебные представления ----------------
     T.SYSVIEWS[схема][имя] = { cols: [['name', тип?], …], rows: function (db, session) { return [[…]]; } }
     Тип по умолчанию — nvarchar(128). Новые представления добавляет T.sysView(схема, имя, столбцы, строки). */
  var S = TY.str(128, true), MAXS = TY.str(-1, true), I = TY.int(), B = TY.bit(), D = TY.datetime();
  var TYPES = { i: I, b: B, d: D, m: MAXS, t: TY.int('tinyint'), s: TY.int('smallint'), g: TY.int('bigint'), c2: TY.str(2), v3: TY.str(3), v: { kind: 'variant' }, v10: TY.str(10), f: TY.float() };
  T.SYSVIEWS = { information_schema: {}, sys: {} };
  // столбцы: 'name, object_id i, is_nullable b' — имя и буква типа (без буквы — nvarchar(128); буквы — в TYPES)
  T.viewColumns = function (text) { return text.split(/\s*,\s*/).map(function (c) { var p = c.trim().split(' '); if (p[1] && !TYPES[p[1]]) throw new Error('T.sysView: неизвестный тип ' + c); return { name: p[0], type: p[1] ? TYPES[p[1]] : S }; }); };
  // схема может быть с базой: T.sysView('msdb.dbo', 'backupset', …)
  T.sysView = function (schema, name, cols, rows) { (T.SYSVIEWS[low(schema)] = T.SYSVIEWS[low(schema)] || {})[low(name)] = { name: name, cols: T.viewColumns(cols), rows: rows }; };
  function tables(db) { return Object.keys(db.tables).map(function (k) { return { k: k, t: db.tables[k], id: T.tableId(db, k), schema: T.tableSchema(db.tables[k]) }; }); }
  function mods(db, kind) { var o = T.objs(db).mods; return Object.keys(o).map(function (k) { return o[k]; }).filter(function (m) { return !kind || m.kind === kind; }); }
  function sid(db, s) { var x = T.objs(db).schemas[low(s || 'dbo')]; return x ? x.id : 1; }
  T.sysTables = tables; T.sysMods = mods; T.schemaId = sid;
  function made(o) { return o.created || BASE_DATE; }
  function changed(o) { return o.modified || made(o); }
  var MODTYPE = { view: ['V ', 'VIEW'], proc: ['P ', 'SQL_STORED_PROCEDURE'], trigger: ['TR', 'SQL_TRIGGER'] };
  function modType(m) { return m.kind === 'func' ? (m.ftype === 'inline' ? ['IF', 'SQL_INLINE_TABLE_VALUED_FUNCTION'] : m.ftype === 'table' ? ['TF', 'SQL_TABLE_VALUED_FUNCTION'] : ['FN', 'SQL_SCALAR_FUNCTION']) : MODTYPE[m.kind]; }
  T.modType = modType;
  // Все ограничения таблицы с номерами
  function constraints(db) {
    var out = [];
    tables(db).forEach(function (x) {
      (x.t.keys || []).forEach(function (k) { out.push({ x: x, k: k, type: k.kind, desc: k.kind === 'PK' ? 'PRIMARY_KEY_CONSTRAINT' : 'UNIQUE_CONSTRAINT', name: k.name, id: idOf(k.name) }); });
      (x.t.fks || []).forEach(function (k) { out.push({ x: x, k: k, type: 'F ', desc: 'FOREIGN_KEY_CONSTRAINT', name: k.name, id: idOf(k.name) }); });
      (x.t.checks || []).forEach(function (k) { out.push({ x: x, k: k, type: 'C ', desc: 'CHECK_CONSTRAINT', name: k.name, id: idOf(k.name) }); });
      x.t.columns.forEach(function (c, i) { if (c.def) out.push({ x: x, k: c.def, type: 'D ', desc: 'DEFAULT_CONSTRAINT', name: c.def.name, id: idOf(c.def.name), col: i }); });
    });
    return out;
  }
  T.sysConstraints = constraints;
  // Индексы таблицы так, как их нумерует SQL Server: 0 — куча, 1 — кластеризованный, 2… — остальные
  T.tableIndexes = function (t) {
    var l = (t.keys || []).map(function (k) { return { name: k.name, unique: true, pk: k.kind === 'PK', uq: k.kind === 'UQ', fill: k.fill, clustered: !!k.clustered, cols: k.cols.map(function (c) { return { name: c, desc: false }; }), include: [], src: k }; })
      .concat((t.indexes || []).map(function (x) { return { name: x.name, unique: !!x.unique, clustered: !!x.clustered, cols: x.cols, include: x.include || [], filter: x.filter, disabled: x.disabled, kind: x.kind, fill: x.fill, src: x }; }));
    var cl = l.filter(function (x) { return x.clustered; })[0], n = 2, out = [];
    if (cl) { cl.id = 1; out.push(cl); } else out.push({ name: null, id: 0, heap: true, unique: false, cols: [], include: [] });
    l.forEach(function (x) { if (x !== cl) { x.id = n++; out.push(x); } });
    return out;
  };
  // Сжатие таблицы действует на кучу или кластеризованный индекс, у остальных индексов оно своё (ALTER INDEX … REBUILD WITH (DATA_COMPRESSION = PAGE))
  T.compressionOf = function (t, x, part) { var s = x.src || {}; return part && s.partComp && s.partComp[part] || s.compression || (x.heap || x.clustered) && t.compression || 'NONE'; };
  function yes(b) { return b ? 'YES' : 'NO'; }
  var V = T.sysView;

  V('INFORMATION_SCHEMA', 'TABLES', 'TABLE_CATALOG, TABLE_SCHEMA, TABLE_NAME, TABLE_TYPE v10', function (db) {
    return tables(db).map(function (x) { return [db.name || 'master', x.schema, x.t.name, 'BASE TABLE']; }).concat(mods(db, 'view').map(function (m) { return [db.name, m.schema, m.name, 'VIEW']; }));
  });
  V('INFORMATION_SCHEMA', 'COLUMNS', 'TABLE_CATALOG, TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, ORDINAL_POSITION i, COLUMN_DEFAULT m, IS_NULLABLE v3, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH i, NUMERIC_PRECISION t, NUMERIC_SCALE i', function (db, session) {
    var out = [];
    tables(db).forEach(function (x) { x.t.columns.forEach(function (c, i) { var d = T.declaredType(c); out.push([db.name || 'master', x.schema, x.t.name, c.name, i + 1, c.def ? T.storedText(c.def) : null, yes(T.isNullable(x.t, i)), d.name, d.len, d.prec, d.scale]); }); });
    mods(db, 'view').forEach(function (m) { T.viewCols(m, db, session).forEach(function (c, i) { var d = T.declaredType(c); out.push([db.name, m.schema, m.name, c.name, i + 1, null, 'YES', d.name, d.len, d.prec, d.scale]); }); });
    return out;
  });
  V('INFORMATION_SCHEMA', 'VIEWS', 'TABLE_CATALOG, TABLE_SCHEMA, TABLE_NAME, VIEW_DEFINITION m, CHECK_OPTION, IS_UPDATABLE', function (db) { return mods(db, 'view').map(function (m) { return [db.name, m.schema, m.name, m.text, m.check ? 'CASCADE' : 'NONE', 'NO']; }); });
  V('INFORMATION_SCHEMA', 'ROUTINES', 'SPECIFIC_CATALOG, SPECIFIC_SCHEMA, SPECIFIC_NAME, ROUTINE_SCHEMA, ROUTINE_NAME, ROUTINE_TYPE, DATA_TYPE, ROUTINE_DEFINITION m, CREATED d, LAST_ALTERED d', function (db) {
    return mods(db).filter(function (m) { return m.kind === 'proc' || m.kind === 'func'; }).map(function (m) { return [db.name, m.schema, m.name, m.schema, m.name, m.kind === 'proc' ? 'PROCEDURE' : 'FUNCTION', m.kind === 'proc' ? null : m.ftype === 'scalar' ? T.declaredType({ type: m.returns, decl: m.returnsDecl }).name : 'TABLE', m.text, made(m), changed(m)]; });
  });
  V('INFORMATION_SCHEMA', 'SCHEMATA', 'CATALOG_NAME, SCHEMA_NAME, SCHEMA_OWNER', function (db) { var s = T.objs(db).schemas; return Object.keys(s).map(function (k) { return [db.name, s[k].name, s[k].owner]; }).concat([[db.name, 'guest', 'guest'], [db.name, 'INFORMATION_SCHEMA', 'INFORMATION_SCHEMA'], [db.name, 'sys', 'sys']]); });
  V('INFORMATION_SCHEMA', 'PARAMETERS', 'SPECIFIC_CATALOG, SPECIFIC_SCHEMA, SPECIFIC_NAME, ORDINAL_POSITION i, PARAMETER_MODE v10, IS_RESULT v10, AS_LOCATOR v10, PARAMETER_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH i, NUMERIC_PRECISION t, NUMERIC_SCALE i', function (db) {
    var o = []; mods(db).forEach(function (m) {
      if (m.kind !== 'proc' && m.kind !== 'func') return; var put = function (i, mode, res, name, d) { o.push([db.name, m.schema, m.name, i, mode, res, 'NO', name, d.name, d.len, d.prec, d.scale]); };
      if (m.kind === 'func' && m.ftype === 'scalar') put(0, 'OUT', 'YES', '', T.declaredType({ type: m.returns, decl: m.returnsDecl }));
      (m.params || []).forEach(function (p, i) { put(i + 1, p.output ? 'INOUT' : 'IN', 'NO', p.name, p.ttype ? { name: 'table type', len: null, prec: null, scale: null } : T.declaredType({ type: p.type, decl: p.decl })); });
    }); return o;
  });
  V('INFORMATION_SCHEMA', 'TABLE_CONSTRAINTS', 'CONSTRAINT_CATALOG, CONSTRAINT_SCHEMA, CONSTRAINT_NAME, TABLE_CATALOG, TABLE_SCHEMA, TABLE_NAME, CONSTRAINT_TYPE', function (db) {
    return constraints(db).filter(function (c) { return c.type !== 'D '; }).map(function (c) { return [db.name, c.x.schema, c.name, db.name, c.x.schema, c.x.t.name, { PK: 'PRIMARY KEY', UQ: 'UNIQUE', 'F ': 'FOREIGN KEY', 'C ': 'CHECK' }[c.type]]; });
  });
  V('INFORMATION_SCHEMA', 'KEY_COLUMN_USAGE', 'CONSTRAINT_NAME, TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, ORDINAL_POSITION i', function (db) {
    var o = []; constraints(db).forEach(function (c) { if (c.k.cols) c.k.cols.forEach(function (n, i) { o.push([c.name, c.x.schema, c.x.t.name, n, i + 1]); }); }); return o;
  });
  V('INFORMATION_SCHEMA', 'REFERENTIAL_CONSTRAINTS', 'CONSTRAINT_SCHEMA, CONSTRAINT_NAME, UNIQUE_CONSTRAINT_NAME, MATCH_OPTION, UPDATE_RULE, DELETE_RULE', function (db) {
    return constraints(db).filter(function (c) { return c.type === 'F '; }).map(function (c) { var p = db.tables[T.tableKey(c.k.ref.schema, c.k.ref.table)], k = p && (p.keys || []).filter(function (q) { return low(q.cols.join()) === low(c.k.refCols.join()); })[0]; return [c.x.schema, c.name, k ? k.name : null, 'SIMPLE', c.k.onUpdate, c.k.onDelete]; });
  });
  V('INFORMATION_SCHEMA', 'CHECK_CONSTRAINTS', 'CONSTRAINT_SCHEMA, CONSTRAINT_NAME, CHECK_CLAUSE m', function (db) { return constraints(db).filter(function (c) { return c.type === 'C '; }).map(function (c) { return [c.x.schema, c.name, T.storedText(c.k)]; }); });

  V('sys', 'tables', 'name, object_id i, schema_id i, type c2, type_desc, create_date d, modify_date d, temporal_type i, temporal_type_desc, history_table_id i, is_memory_optimized b, principal_id i, parent_object_id i, is_ms_shipped b, max_column_id_used i, uses_ansi_nulls b, is_replicated b, lock_escalation t, lock_escalation_desc, is_filetable b, durability t, durability_desc, is_external b, is_node b, is_edge b', function (db) {
    return tables(db).map(function (x) { var tt = x.t.temporal ? 2 : x.t.historyOf ? 1 : 0; return [x.t.name, x.id, sid(db, x.schema), 'U ', 'USER_TABLE', made(x.t), changed(x.t), tt, ['NON_TEMPORAL_TABLE', 'HISTORY_TABLE', 'SYSTEM_VERSIONED_TEMPORAL_TABLE'][tt], x.t.temporal && x.t.temporal.history && db.tables[x.t.temporal.history] ? T.tableId(db, x.t.temporal.history) : null, x.t.memory ? 1 : 0, null, 0, 0, x.t.columns.length, 1, 0, { TABLE: 0, DISABLE: 1, AUTO: 2 }[x.t.lockEsc || 'TABLE'], x.t.lockEsc || 'TABLE', 0, 0, 'SCHEMA_AND_DATA', 0, 0, 0]; });
  });
  V('sys', 'columns', 'object_id i, name, column_id i, max_length s, precision t, scale t, is_nullable b, system_type_id t, user_type_id i, is_identity b, is_computed b, default_object_id i, is_hidden b, is_masked b, is_sparse b', function (db, session) {
    var o = [];
    function put(id, c, i, nul) { var d = T.declaredType(c), ty = TYPE_ID[d.name] || 0; o.push([id, c.name, i + 1, d.bytes, d.sysPrec, d.sysScale, nul ? 1 : 0, ty, d.name === 'sysname' ? 256 : ty, c.ident ? 1 : 0, c.comp ? 1 : 0, c.def ? idOf(c.def.name) : 0, c.hidden ? 1 : 0, c.mask ? 1 : 0, c.sparse ? 1 : 0]); }
    tables(db).forEach(function (x) { x.t.columns.forEach(function (c, i) { put(x.id, c, i, T.isNullable(x.t, i)); }); });
    mods(db, 'view').forEach(function (m) { T.viewCols(m, db, session).forEach(function (c, i) { put(m.id, c, i, true); }); });
    return o;
  });
  var TYPE_ID = { image: 34, text: 35, uniqueidentifier: 36, date: 40, time: 41, datetime2: 42, datetimeoffset: 43, tinyint: 48, smallint: 52, int: 56, smalldatetime: 58, real: 59, money: 60, datetime: 61, float: 62, sql_variant: 98, ntext: 99, bit: 104, decimal: 106, numeric: 108, smallmoney: 122, bigint: 127, varbinary: 165, varchar: 167, binary: 173, char: 175, timestamp: 189, nvarchar: 231, nchar: 239, xml: 241 };
  T.TYPE_ID = TYPE_ID;
  // байт, точность, масштаб системных типов — как их показывает sys.types
  var TYPE_SIZE = {
    image: [16, 0, 0], text: [16, 0, 0], uniqueidentifier: [16, 0, 0], date: [3, 10, 0], time: [5, 16, 7], datetime2: [8, 27, 7], datetimeoffset: [10, 34, 7], tinyint: [1, 3, 0], smallint: [2, 5, 0], int: [4, 10, 0], smalldatetime: [4, 16, 0],
    real: [4, 24, 0], money: [8, 19, 4], datetime: [8, 23, 3], float: [8, 53, 0], sql_variant: [8016, 0, 0], ntext: [16, 0, 0], bit: [1, 1, 0], decimal: [17, 38, 38], numeric: [17, 38, 38], smallmoney: [4, 10, 4], bigint: [8, 19, 0], timestamp: [8, 0, 0], xml: [-1, 0, 0]
  };
  // Номера пользовательских типов: 257, 258… → { t: тип, id }
  function userTypes(db) { var ty = T.objs(db).types; return Object.keys(ty).map(function (k, i) { return { t: ty[k], id: 257 + i }; }); }
  function userTypeId(db, name, sys) { var u = userTypes(db).filter(function (x) { return low(x.t.name) === low(name); })[0]; return u ? u.id : sys; }
  V('sys', 'types', 'name, system_type_id t, user_type_id i, schema_id i, principal_id i, max_length s, precision t, scale t, collation_name, is_nullable b, is_user_defined b, is_assembly_type b, default_object_id i, rule_object_id i, is_table_type b', function (db) {
    return Object.keys(TYPE_ID).map(function (k) { var z = TYPE_SIZE[k] || [8000, 0, 0]; return [k, TYPE_ID[k], TYPE_ID[k], 4, null, z[0], z[1], z[2], /char|text/.test(k) ? T.DEFCOLL : null, k === 'timestamp' ? 0 : 1, 0, 0, 0, 0, 0]; })
      .concat([['sysname', 231, 256, 4, null, 256, 0, 0, T.DEFCOLL, 0, 0, 0, 0, 0, 0]], userTypes(db).map(function (u) {
        var y = u.t, d = y.table ? null : T.declaredType({ type: y.type, decl: y.decl });
        return [y.name, d ? TYPE_ID[d.name] || 0 : 243, u.id, sid(db, y.schema), null, d ? d.bytes : -1, d ? d.sysPrec : 0, d ? d.sysScale : 0, d && y.type.kind === 'str' ? T.DEFCOLL : null, y.notNull || y.table ? 0 : 1, 1, 0, 0, 0, y.table ? 1 : 0];
      }));
  });
  V('sys', 'schemas', 'name, schema_id i, principal_id i', function (db) { var s = T.objs(db).schemas; return Object.keys(s).map(function (k) { return [s[k].name, s[k].id, T.principalId ? T.principalId(db, s[k].owner || 'dbo') : 1]; }).concat([['guest', 2, 2], ['INFORMATION_SCHEMA', 3, 3], ['sys', 4, 4]]); });
  V('sys', 'objects', 'name, object_id i, schema_id i, parent_object_id i, type c2, type_desc, create_date d, modify_date d, is_ms_shipped b', function (db) {
    var o = [];
    tables(db).forEach(function (x) { o.push([x.t.name, x.id, sid(db, x.schema), 0, 'U ', 'USER_TABLE', made(x.t), changed(x.t), 0]); });
    constraints(db).forEach(function (c) { o.push([c.name, c.id, sid(db, c.x.schema), c.x.id, c.type, c.desc, made(c.x.t), made(c.x.t), 0]); });
    mods(db).forEach(function (m) { var t = modType(m); o.push([m.name, m.id, sid(db, m.schema), m.parentId || 0, t[0], t[1], made(m), changed(m), 0]); });
    var sq = T.objs(db).seqs, sy = T.objs(db).syns;
    Object.keys(sq).forEach(function (k) { o.push([sq[k].name, sq[k].id, sid(db, sq[k].schema), 0, 'SO', 'SEQUENCE_OBJECT', made(sq[k]), changed(sq[k]), 0]); });
    Object.keys(sy).forEach(function (k) { o.push([sy[k].name, sy[k].id, sid(db, sy[k].schema), 0, 'SN', 'SYNONYM', made(sy[k]), changed(sy[k]), 0]); });
    return o;
  });
  T.SYSVIEWS.sys.all_objects = T.SYSVIEWS.sys.objects; T.SYSVIEWS.sys.all_columns = T.SYSVIEWS.sys.columns;
  V('sys', 'views', 'name, object_id i, schema_id i, type c2, type_desc, create_date d, modify_date d, with_check_option b', function (db) { return mods(db, 'view').map(function (m) { return [m.name, m.id, sid(db, m.schema), 'V ', 'VIEW', made(m), changed(m), m.check ? 1 : 0]; }); });
  V('sys', 'procedures', 'name, object_id i, schema_id i, type c2, type_desc, create_date d, modify_date d', function (db) { return mods(db, 'proc').map(function (m) { return [m.name, m.id, sid(db, m.schema), 'P ', 'SQL_STORED_PROCEDURE', made(m), changed(m)]; }); });
  // Можно ли подставить скалярную функцию прямо в запрос (2019+): нет циклов, таблиц-переменных, вызовов от даты и случайных чисел
  function inlineable(m) { return m.kind === 'func' && (m.ftype === 'inline' || (m.ftype === 'scalar' && !/\bWHILE\b|\bTABLE\b|\bGETDATE\s*\(|\bSYSDATETIME\s*\(|\bCURRENT_TIMESTAMP\b|@@ROWCOUNT|\bEXEC(UTE)?\b/i.test(String(m.text).replace(/--.*|'(?:[^']|'')*'/g, '')))) ? 1 : 0; }
  V('sys', 'sql_modules', 'object_id i, definition m, uses_ansi_nulls b, uses_quoted_identifier b, is_schema_bound b, uses_database_collation b, is_recompiled b, null_on_null_input b, execute_as_principal_id i, uses_native_compilation b, inline_type b, is_inlineable b', function (db) { return mods(db).map(function (m) { var q = inlineable(m); return [m.id, m.encrypted ? null : m.text, 1, 1, m.schemabinding ? 1 : 0, 0, 0, 0, null, 0, q, q]; }); });
  V('sys', 'parameters', 'object_id i, name, parameter_id i, system_type_id t, max_length s, precision t, scale t, is_output b, has_default_value b, user_type_id i, is_readonly b, is_nullable b', function (db) {
    var o = []; mods(db).forEach(function (m) { (m.params || []).forEach(function (p, i) { var d = T.declaredType({ type: p.type, decl: p.decl }); o.push([m.id, p.name, i + 1, p.ttype ? 243 : TYPE_ID[d.name] || 0, p.ttype ? -1 : d.bytes, p.ttype ? 0 : d.sysPrec, p.ttype ? 0 : d.sysScale, p.output ? 1 : 0, p.def ? 1 : 0, p.ttype ? userTypeId(db, p.ttype.name, 243) : p.alias ? userTypeId(db, p.alias, TYPE_ID[d.name]) : d.name === 'sysname' ? 256 : TYPE_ID[d.name] || 0, p.readonly ? 1 : 0, 1]); }); }); return o;
  });
  V('sys', 'triggers', 'name, object_id i, parent_class t, parent_class_desc, parent_id i, type c2, type_desc, create_date d, modify_date d, is_disabled b, is_instead_of_trigger b', function (db) {
    return mods(db, 'trigger').filter(function (m) { return m.ddl !== 'server'; }).map(function (m) { return [m.name, m.id, m.ddl ? 0 : 1, m.ddl ? 'DATABASE' : 'OBJECT_OR_COLUMN', m.parentId || 0, 'TR', 'SQL_TRIGGER', made(m), changed(m), m.disabled ? 1 : 0, m.instead ? 1 : 0]; });
  });
  V('sys', 'key_constraints', 'name, object_id i, schema_id i, parent_object_id i, type c2, type_desc, unique_index_id i, is_system_named b', function (db) {
    return constraints(db).filter(function (c) { return c.type === 'PK' || c.type === 'UQ'; }).map(function (c) { var ix = T.tableIndexes(c.x.t).filter(function (i) { return i.name === c.name; })[0]; return [c.name, c.id, sid(db, c.x.schema), c.x.id, c.type, c.desc, ix ? ix.id : null, /^(PK|UQ)__/.test(c.name) ? 1 : 0]; });
  });
  V('sys', 'check_constraints', 'name, object_id i, schema_id i, parent_object_id i, type c2, type_desc, is_disabled b, is_not_trusted b, definition m', function (db) { return constraints(db).filter(function (c) { return c.type === 'C '; }).map(function (c) { return [c.name, c.id, sid(db, c.x.schema), c.x.id, 'C ', c.desc, c.k.disabled ? 1 : 0, c.k.untrusted ? 1 : 0, T.storedText(c.k)]; }); });
  V('sys', 'default_constraints', 'name, object_id i, schema_id i, parent_object_id i, type c2, type_desc, parent_column_id i, definition m', function (db) { return constraints(db).filter(function (c) { return c.type === 'D '; }).map(function (c) { return [c.name, c.id, sid(db, c.x.schema), c.x.id, 'D ', c.desc, c.col + 1, T.storedText(c.k)]; }); });
  V('sys', 'foreign_keys', 'name, object_id i, schema_id i, parent_object_id i, referenced_object_id i, type c2, type_desc, is_disabled b, is_not_trusted b, delete_referential_action t, delete_referential_action_desc, update_referential_action t, update_referential_action_desc', function (db) {
    var A = { 'NO ACTION': 0, CASCADE: 1, 'SET NULL': 2, 'SET DEFAULT': 3 };
    return constraints(db).filter(function (c) { return c.type === 'F '; }).map(function (c) { var rk = T.tableKey(c.k.ref.schema, c.k.ref.table); return [c.name, c.id, sid(db, c.x.schema), c.x.id, db.tables[rk] ? T.tableId(db, rk) : null, 'F ', c.desc, c.k.disabled ? 1 : 0, c.k.untrusted ? 1 : 0, A[c.k.onDelete], c.k.onDelete.replace(' ', '_'), A[c.k.onUpdate], c.k.onUpdate.replace(' ', '_')]; });
  });
  V('sys', 'foreign_key_columns', 'constraint_object_id i, constraint_column_id i, parent_object_id i, parent_column_id i, referenced_object_id i, referenced_column_id i', function (db) {
    var o = []; constraints(db).forEach(function (c) { if (c.type !== 'F ') return; var rk = T.tableKey(c.k.ref.schema, c.k.ref.table), rt = db.tables[rk]; c.k.cols.forEach(function (n, i) { o.push([c.id, i + 1, c.x.id, T.colIndex(c.x.t, n) + 1, rt ? T.tableId(db, rk) : null, rt ? T.colIndex(rt, c.k.refCols[i]) + 1 : null]); }); }); return o;
  });
  V('sys', 'identity_columns', 'object_id i, name, column_id i, seed_value g, increment_value g, last_value g', function (db) { var o = []; tables(db).forEach(function (x) { x.t.columns.forEach(function (c, i) { if (c.ident) o.push([x.id, c.name, i + 1, c.ident.seed, c.ident.inc, x.t.ident ? x.t.ident.last : null]); }); }); return o; });
  V('sys', 'computed_columns', 'object_id i, name, column_id i, definition m, is_persisted b', function (db) { var o = []; tables(db).forEach(function (x) { x.t.columns.forEach(function (c, i) { if (c.comp) o.push([x.id, c.name, i + 1, T.storedText(c.comp), c.comp.persisted ? 1 : 0]); }); }); return o; });
  V('sys', 'indexes', 'object_id i, name, index_id i, type t, type_desc, is_unique b, is_primary_key b, is_unique_constraint b, fill_factor t, is_disabled b, has_filter b, filter_definition m, data_space_id i, ignore_dup_key b, is_padded b, is_hypothetical b, allow_row_locks b, allow_page_locks b', function (db) {
    var o = []; tables(db).forEach(function (x) { T.tableIndexes(x.t).forEach(function (i) { var cs = /COLUMNSTORE/.test(i.kind || ''), ty = i.heap ? 0 : cs ? (i.clustered ? 5 : 6) : i.clustered ? 1 : 2; o.push([x.id, i.name, i.id, ty, ['HEAP', 'CLUSTERED', 'NONCLUSTERED', 'XML', 'SPATIAL', 'CLUSTERED COLUMNSTORE', 'NONCLUSTERED COLUMNSTORE'][ty], i.unique ? 1 : 0, i.pk ? 1 : 0, i.uq ? 1 : 0, i.fill || 0, i.disabled ? 1 : 0, i.filter ? 1 : 0, i.filter ? T.storedText(i.filter, true) : null, T.spaceOf ? T.spaceOf(db, x.t, i) : 1, i.src && i.src.ignoreDup ? 1 : 0, 0, 0, 1, 1]); }); });
    mods(db, 'view').forEach(function (m) { (m.indexes || []).forEach(function (i, n) { o.push([m.id, i.name, n + 1, i.clustered ? 1 : 2, i.clustered ? 'CLUSTERED' : 'NONCLUSTERED', i.unique ? 1 : 0, 0, 0, 0, 0, 0, null, 1, 0, 0, 0, 1, 1]); }); }); return o;
  });
  V('sys', 'index_columns', 'object_id i, index_id i, index_column_id i, column_id i, key_ordinal t, is_descending_key b, is_included_column b', function (db) {
    var o = []; tables(db).forEach(function (x) { T.tableIndexes(x.t).forEach(function (i) { var n = 0; i.cols.forEach(function (c, j) { o.push([x.id, i.id, ++n, T.colIndex(x.t, c.name) + 1, j + 1, c.desc ? 1 : 0, 0]); }); i.include.forEach(function (c) { o.push([x.id, i.id, ++n, T.colIndex(x.t, c) + 1, 0, 0, 1]); }); }); }); return o;
  });
  V('sys', 'partitions', 'partition_id g, object_id i, index_id i, partition_number i, hobt_id g, rows g, data_compression t, data_compression_desc', function (db) {
    var o = [], n = 72057594043000000; tables(db).forEach(function (x) { T.tableIndexes(x.t).forEach(function (i) {
      var parts = x.t.partition && T.partitionCounts ? T.partitionCounts(db, x.t) : [x.t.rows.length];
      parts.forEach(function (c, p) { n += 65536; var z = T.compressionOf(x.t, i, p + 1); o.push([n, x.id, i.id, p + 1, n, c, { ROW: 1, PAGE: 2, COLUMNSTORE: 3, COLUMNSTORE_ARCHIVE: 4 }[z] || 0, z]); }); }); }); return o;
  });
  V('sys', 'sequences', 'name, object_id i, schema_id i, start_value g, increment g, minimum_value g, maximum_value g, is_cycling b, current_value g, type c2, type_desc, create_date d, modify_date d, is_cached b, cache_size i, system_type_id t, user_type_id i, precision t, scale t, is_exhausted b, last_used_value g', function (db) {
    var s = T.objs(db).seqs; return Object.keys(s).map(function (k) {
      var q = s[k], d = T.declaredType({ type: q.type }), id = TYPE_ID[d.name] || 0;
      return [q.name, q.id, sid(db, q.schema), q.start, q.inc, q.min, q.max, q.cycle ? 1 : 0, q.cur.v == null ? q.start : q.cur.v, 'SO', 'SEQUENCE_OBJECT', made(q), changed(q), 1, null, id, id, d.sysPrec, d.sysScale, !q.cycle && q.cur.v !== null && (q.inc > 0 ? q.cur.v + q.inc > q.max : q.cur.v + q.inc < q.min) ? 1 : 0, q.cur.v];
    });
  });
  V('sys', 'time_zone_info', 'name, current_utc_offset, is_currently_dst b', function (db, S) { return T.timeZones(S.nowUtc).map(function (z) { return [z.name, z.offset, z.dst]; }); });
  V('sys', 'synonyms', 'name, object_id i, schema_id i, base_object_name', function (db) { var s = T.objs(db).syns; return Object.keys(s).map(function (k) { return [s[k].name, s[k].id, sid(db, s[k].schema), s[k].target.map(function (p) { return '[' + p + ']'; }).join('.')]; }); });
  V('sys', 'sql_expression_dependencies', 'referencing_id i, referenced_schema_name, referenced_entity_name, referencing_minor_id i, referencing_class t, referencing_class_desc, is_schema_bound_reference b, referenced_class t, referenced_class_desc, referenced_server_name, referenced_database_name, referenced_id i, referenced_minor_id i, is_caller_dependent b, is_ambiguous b', function (db) {
    var o = [], names = tables(db).map(function (x) { return [x.schema, x.t.name, x.id]; }).concat(mods(db).map(function (m) { return [m.schema, m.name, m.id]; }));
    mods(db).forEach(function (m) { var body = low(String(m.text).replace(/--[^\n]*|\/\*[\s\S]*?\*\/|'[^']*'/g, ' ')); names.forEach(function (n) { if (low(n[1]) !== low(m.name) && new RegExp('(^|[^a-z0-9_@#а-яё])' + low(n[1]).replace(/[^a-z0-9_а-яё]/g, '\\$&') + '($|[^a-z0-9_а-яё])').test(body)) o.push([m.id, n[0], n[1], 0, 1, 'OBJECT_OR_COLUMN', m.schemabinding ? 1 : 0, 1, 'OBJECT_OR_COLUMN', null, null, n[2], 0, 0, 0]); }); }); return o;
  });
})(typeof window !== 'undefined' ? window : globalThis);
