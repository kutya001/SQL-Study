/* ============================================================
   Учебный движок T-SQL. Часть 9: объекты базы
   CREATE / ALTER / DROP: таблицы, ограничения, индексы, представления, процедуры, функции, триггеры, схемы, типы, последовательности;
   вызов процедур и функций, динамический SQL, функции о сеансе и объектах (OBJECT_ID, SCOPE_IDENTITY, ERROR_MESSAGE…).
   ============================================================ */
(function (G) {
  'use strict';
  var T = G.TSQL, err = T.err, TY = T.TY, convert = T.convert, X = T._x, RUN = T._run, copy = T.copyObj, withProps = T.withProps;
  var mkCol = X.mkCol, val = X.val, cond = X.cond, Env = X.Env, evalIn = T.evalIn, needWrite = T.needWrite, atomic = T.atomic, setTable = T.setTable;
  var ROOT = { row: [], parent: null };
  function low(s) { return String(s == null ? '' : s).toLowerCase(); }
  function up(s) { return String(s == null ? '' : s).toUpperCase(); }
  function hint(e, text) { e.hintText = text; return e; }
  function same(a, b) { return low(a) === low(b); }
  function has(list, n) { return list.some(function (x) { return same(x.name || x, n); }); }
  function schemaOf(parts, S) { return parts.length > 1 ? parts[parts.length - 2] || 'dbo' : T.defaultSchema(S); }
  function dbFor(S, parts, line) {
    var n = parts.length > 2 ? parts[parts.length - 3] : '', d = n ? T.sysDb(S, n) : S.db;
    if (!d) throw err(911, 'База данных "' + n + '" не существует. Проверьте правильность имени.', line);
    return d;
  }
  function perm(S, p, ob, line) { if (T.checkPerm) T.checkPerm(S, p, ob, line); }

  /* ================= Новый объект ================= */
  function exists(db, schema, name) {
    var O = T.objs(db), k = T.objKey(schema, name);
    return !!(db.tables[T.tableKey(schema, name)] || O.mods[k] || O.seqs[k] || O.syns[k] || T.sysConstraints(db).some(function (c) { return same(c.name, name) && same(c.x.schema, schema); }));
  }
  // Место для объекта: база, схема; имя должно быть свободно
  T.newObject = function (S, nm, line, noCheck) {
    var schema = schemaOf(nm.parts, S), ob = { kind: 'db', db: dbFor(S, nm.parts, line) }, bad = 'Указанное имя схемы "' + schema + '" не существует, либо у вас нет разрешения на его использование.';
    needWrite(S, ob);
    var so = T.objs(ob.db).schemas[low(schema)];
    if (!so) throw hint(err(2760, bad, line), 'Сначала создайте схему: CREATE SCHEMA ' + schema + ';');
    if (!(noCheck && exists(ob.db, so.name, nm.name))) perm(S, 'ALTER', { kind: 'schema', db: ob.db, name: so.name }, line);   // CREATE — это ещё и право менять схему
    if (!noCheck && exists(ob.db, so.name, nm.name)) throw hint(err(2714, 'В базе данных уже существует объект с именем "' + nm.name + '".', line), 'Имя занято. Выберите другое или сначала удалите старый объект: DROP … IF EXISTS ' + nm.name + ';');
    return { kind: 'base', db: ob.db, schema: so.name, key: T.tableKey(so.name, nm.name), okey: T.objKey(so.name, nm.name), name: nm.name };
  };
  var newObject = T.newObject;

  /* ================= Таблица и ограничения ================= */
  // Правила сравнения столбца: COLLATE или правила базы (у #таблицы — сервера). Если они не обычные, их имя лежит в type.coll
  function collated(S, type, name, line, temp) {
    if (name && type.kind !== 'str') throw err(447, 'Тип выражения ' + T.typeName(type) + ' недопустим для предложения COLLATE.', line);
    if (type.kind !== 'str') return type; var n = name && !/^(database|catalog)_default$/i.test(name) ? T.collation(name, line).name : temp && !name ? T.DEFCOLL : T.dbColl(S); return T.withColl(type, { n: n });
  }
  // Наименьшая длина строки: столбцы постоянной длины и 7 байт служебных (у каждых восьми столбцов — ещё один)
  function rowFits(t, name, line) {
    var fix = 0, bits = 0, n = t.columns.length, over = 6 + Math.ceil(n / 8);
    t.columns.forEach(function (c) { if (!c.type || c.sparse || (c.comp && !c.comp.persisted)) return; var k = c.type.kind, d = T.declaredType(c); if (k === 'bit') bits++; else if (k === 'str' ? /^n?char$/.test(d.name) : k === 'binary' ? c.type.fix : !T.xkinds[k] || k === 'dto') fix += d.bytes > 0 ? d.bytes : 0; });
    fix += Math.ceil(bits / 8) + over;
    if (fix > 8060) throw hint(err(1701, 'Не удалось создать или изменить таблицу "' + name + '", поскольку минимальный размер строки составил бы ' + fix + ', включая ' + over + ' байт дополнительных данных. Это значение превышает максимально допустимый размер строки таблицы, равный 8060 байт.', line), 'Строка целиком лежит на странице в 8 КБ. Вместо char(n) возьмите varchar(n): он занимает столько места, сколько букв в значении.');
  }
  function makeColumn(S, cd, tname) {
    if (cd.computed && cd.persisted && /\b(GETDATE|GETUTCDATE|SYSDATETIME|SYSUTCDATETIME|SYSDATETIMEOFFSET|NEWID|RAND)\s*\(|\bCURRENT_TIMESTAMP\b/i.test(String(cd.text).replace(/'(?:[^']|'')*'/g, "''"))) throw hint(err(4936, 'Вычисляемый столбец "' + cd.name + '" в таблице "' + tname + '" не может быть материализован, так как он не является детерминированным.', cd.line), 'Формула каждый раз даёт новый ответ, хранить его нет смысла. Уберите PERSISTED.');
    if (cd.computed) return { name: cd.name, type: null, comp: { expr: cd.expr, text: cd.text, persisted: !!cd.persisted }, notNull: !!cd.notNull };
    var ty = T.resolveType(cd.dtype, S, cd.line);
    if (ty.table) throw err(2715, 'Столбец "' + cd.name + '": табличный тип нельзя использовать для столбца.', cd.line);
    var c = { name: cd.name, type: collated(S, ty.type, cd.collate, cd.line, tname[0] === '#'), decl: ty.decl, notNull: cd.notNull === undefined ? !!ty.notNull : cd.notNull };
    if (cd.ident) {
      if (!(ty.type.kind === 'int' || (ty.type.kind === 'decimal' && ty.type.s === 0))) throw err(2749, 'Столбец идентификаторов "' + cd.name + '" должен иметь тип данных int, bigint, smallint, tinyint, decimal или numeric с масштабом 0 и не может быть зашифрован или допускать значения NULL.', cd.line);
      if (cd.notNull === false) throw err(8147, 'Не удалось создать атрибут IDENTITY для столбца "' + cd.name + '" таблицы "' + tname + '", который может принимать значение NULL.', cd.line);
      c.ident = { seed: cd.ident.seed, inc: cd.ident.inc }; c.notNull = true;
    }
    if (cd.sparse && (cd.notNull || cd.ident || cd.gen || /^(rowversion|timestamp|text|ntext|image)/.test(ty.decl || ''))) throw hint(err(1731, 'Не удалось создать разреженный столбец "' + cd.name + '" в таблице "' + tname + '": указан недопустимый параметр или тип данных. Разреженный столбец должен допускать значения NULL.', cd.line), 'Уберите NOT NULL или слово SPARSE: разреженные столбцы придуманы как раз для пустых значений.');
    if (cd.mask) c.mask = cd.mask; if (cd.sparse) c.sparse = true; if (cd.hidden) c.hidden = true; if (cd.collate || c.type.coll) c.collate = c.type.coll || T.DEFCOLL; if (cd.encrypted) c.encrypted = cd.encrypted;
    if (cd.gen) { c.gen = cd.gen; c.notNull = true; }
    if (/^(rowversion|timestamp)/.test(ty.decl || '')) { c.rowver = true; c.notNull = true; }
    return c;
  }
  function typeComputed(S, t) {
    t.columns.forEach(function (c) {
      if (!c.comp) return;
      var cols = t.columns.filter(function (x) { return x.type && !x.comp; }).map(function (x) { return X.tabCol(x.name, x.type, t.name); });
      var cv = val(c.comp.expr, { scope: new X.Scope(cols, null), mode: 'row', session: S, env: new Env(null, S), clause: 'COMPUTED', allowWin: false }); c.type = cv.cl ? T.withColl(cv.type, cv.cl) : cv.type; if (c.type.kind === 'null') c.type = TY.int();
    });
  }
  // ob — где создаётся ({ kind, db, key, schema }) или null для табличной переменной и типа
  T.makeTable = function (S, ob, name, body, line) {
    var t = { name: name, schema: ob ? ob.schema : undefined, columns: [], rows: [] }, seen = {}, cons = body.cons.slice();
    if (!body.cols.length) throw err(1701, 'Таблица должна содержать хотя бы один столбец.', line);
    body.cols.forEach(function (cd) {
      if (seen[low(cd.name)]) throw err(2705, 'Имена столбцов в каждой таблице должны быть уникальными. Имя столбца "' + cd.name + '" в таблице "' + name + '" указано более одного раза.', cd.line);
      seen[low(cd.name)] = 1; t.columns.push(makeColumn(S, cd, name)); cons = cons.concat(columnCons(cd));
    });
    if (t.columns.filter(function (c) { return c.ident; }).length > 1) throw err(2744, 'Для таблицы "' + name + '" указано несколько столбцов идентификаторов. Для таблицы допускается только один столбец идентификаторов.', line);
    if (t.columns.some(function (c) { return c.ident; })) t.ident = { last: null };
    typeComputed(S, t); rowFits(t, name, line);
    // сначала ключи, потом внешние ключи: таблица может ссылаться сама на себя
    cons.sort(function (a, b) { return (a.kind === 'FK') - (b.kind === 'FK'); });
    var holder = ob ? { kind: ob.kind, db: ob.db, key: ob.key, schema: ob.schema, table: t } : { kind: 'var', table: t };
    cons.forEach(function (c) {
      if (c.kind === 'PK') { var cd = body.cols.filter(function (x) { return has(c.cols, x.name) && x.notNull === false; })[0]; if (cd) throw err(8111, 'Не удается определить ограничение PRIMARY KEY на столбце, допускающем значения NULL, в таблице "' + name + '".', c.line); }
      holder.table = addCons(S, holder, holder.table, c, {});
    });
    t = holder.table; if (body.period) t.period = body.period.slice();
    return t;
  };
  // Ограничения, записанные прямо у столбца
  function columnCons(cd) { return cd.cons.map(function (c) { c = copy(c); if (c.kind === 'DF') c.col = cd.name; else if (c.kind === 'CK') c.forCol = cd.name; else if (!c.cols) c.cols = [cd.name]; return c; }); }
  function consNames(t) { return (t.keys || []).concat(t.fks || [], t.checks || [], t.columns.filter(function (c) { return c.def; }).map(function (c) { return c.def; })); }
  function columnIn(n) { // имя столбца внутри выражения DEFAULT
    if (!n || typeof n !== 'object') return null; if (n.type === 'col') return n.parts.join('.');
    for (var k in n) { if (k === 'line') continue; var r = Array.isArray(n[k]) ? n[k].map(columnIn).filter(Boolean)[0] : columnIn(n[k]); if (r) return r; } return null;
  }
  function hasSub(n) { // есть ли внутри выражения подзапрос
    if (!n || typeof n !== 'object') return false; if (n.type === 'subq' || n.type === 'exists' || n.sub && typeof n.sub === 'object') return true;
    for (var k in n) if (k !== 'line' && (Array.isArray(n[k]) ? n[k].some(hasSub) : hasSub(n[k]))) return true; return false;
  }
  function uniqueCheck(S, t, cols, name, where, line, filter) {
    var idx = cols.map(function (n) { return T.colIndex(t, n); }), seen = new Set(), f = filter ? cond(filter.expr, T.tableCtx(S, t)).fn : null;
    t.rows.forEach(function (r) {
      if (f && f({ row: r, parent: null }) !== true) return; var k = T.keyText(t, idx, r);
      if (seen.has(k)) throw hint(err(1505, 'Выполнение инструкции CREATE UNIQUE INDEX прервано, так как найден повторяющийся ключ для имени объекта "' + where + '" и имени индекса "' + name + '". Повторяющееся значение ключа: ' + T.keyShow(t, idx, r) + '.', line), 'В таблице уже есть повторы. Найдите их: SELECT ' + cols.join(', ') + ', COUNT(*) FROM ' + t.name + ' GROUP BY ' + cols.join(', ') + ' HAVING COUNT(*) > 1;');
      seen.add(k);
    });
  }
  // Добавить ограничение. o: { nocheck, alter }. Возвращает новую запись таблицы
  function addCons(S, ob, t, c, o) {
    var line = c.line, nt = copy(t), base = ob.kind === 'base', where = base ? T.fullName(t) : t.name, k, i;
    function col(n, num) {
      var q = T.colIndex(t, n); if (q >= 0) return q;
      var e = err(num || 1911, 'Имя столбца "' + n + '" не существует в целевой таблице или представлении.', line); e.suggest = X.suggest(n, t.columns.map(function (x) { return x.name; })); throw e;
    }
    if (c.name && c.kind !== 'IX' && (has(consNames(t), c.name) || (base && exists(ob.db, ob.schema, c.name)))) throw err(2714, 'В базе данных уже существует объект с именем "' + c.name + '".', line);
    switch (c.kind) {
      case 'DF':
        i = col(c.col); k = copy(t.columns[i]);
        if (k.def) throw err(1781, 'Для столбца уже существует ограничение DEFAULT.', line);
        if (k.ident) throw err(1754, 'Значения по умолчанию нельзя создать для столбцов, имеющих атрибут IDENTITY. Таблица "' + t.name + '", столбец "' + k.name + '".', line);
        if (columnIn(c.expr)) throw err(128, 'Имя "' + columnIn(c.expr) + '" не разрешено в данном контексте. Допустимыми выражениями являются константы, константные выражения и (в некоторых контекстах) переменные. Имена столбцов не разрешены.', line);
        k.def = { name: c.name || T.autoName('DF', t.name, [k.name]), text: c.text, expr: c.expr }; nt.columns = t.columns.slice(); nt.columns[i] = k; return nt;
      case 'CK':
        if (hasSub(c.expr)) throw hint(err(1046, 'Вложенные запросы в данном контексте не разрешены. Допустимы только скалярные выражения.', line), 'CHECK видит только свою строку. Правило, которому нужны другие таблицы, пишут внешним ключом, триггером или в процедуре.');
        cond(c.expr, T.tableCtx(S, t)); k = { name: c.name || T.autoName('CK', t.name, [c.forCol || '']), text: c.text, expr: c.expr, untrusted: !!o.nocheck };
        if (!o.nocheck) T.checkRows(S, ob, withProps(t, { checks: [k] }), t.rows, 'ALTER TABLE', line);
        nt.checks = (t.checks || []).concat(k); return nt;
      case 'PK': case 'UQ':
        var cl = T.tableIndexes(t).some(function (x) { return x.clustered; });
        k = { name: c.name || T.autoName(c.kind, t.name, c.cols), kind: c.kind, ignoreDup: !!c.opts && c.opts.IGNORE_DUP_KEY === 'ON', cols: c.cols.map(function (n) { return t.columns[col(n)].name; }), clustered: !!c.clustered && !cl };
        if (c.kind === 'PK') {
          if ((t.keys || []).some(function (x) { return x.kind === 'PK'; })) throw err(1779, 'Таблица "' + t.name + '" уже имеет определенный для нее первичный ключ.', line);
          nt.columns = t.columns.map(function (x, q) {
            if (!has(k.cols, x.name)) return x;
            if (o.alter && T.isNullable(t, q)) throw hint(err(8111, 'Не удается определить ограничение PRIMARY KEY на столбце, допускающем значения NULL, в таблице "' + t.name + '".', line), 'Сначала запретите пустые значения: ALTER TABLE ' + t.name + ' ALTER COLUMN ' + x.name + ' ' + T.declText(x) + ' NOT NULL;');
            return withProps(x, { notNull: true });
          });
        }
        uniqueCheck(S, t, k.cols, k.name, where, line); nt.keys = (t.keys || []).concat(k); return nt;
      case 'IX':
        k = { name: c.name, cols: c.cols.map(function (x) { return { name: t.columns[col(x.name)].name, desc: !!x.desc }; }), include: (c.include || []).map(function (n) { return t.columns[col(n)].name; }), unique: !!c.unique, clustered: !!c.clustered, filter: c.filter, kind: c.kindName };
        nt.indexes = (t.indexes || []).concat(k); return nt;
      case 'FK': return base ? addFk(S, ob, t, nt, c, o, col) : nt;   // у временных таблиц внешние ключи не действуют — как в SQL Server
    }
    throw err(102, 'Неизвестное ограничение.', line);
  }
  function addFk(S, ob, t, nt, c, o, col) {
    var line = c.line, name = c.name || T.autoName('FK', t.name, c.cols), p = c.ref.parts, rs = p.length > 1 ? p[p.length - 2] || 'dbo' : ob.schema || 'dbo', self = T.tableKey(rs, c.ref.name) === ob.key, rt = self ? t : ob.db.tables[T.tableKey(rs, c.ref.name)];
    if (!rt) throw hint(err(1767, 'Внешний ключ "' + name + '" ссылается на недопустимую таблицу "' + p.join('.') + '".', line), 'Таблица, на которую ссылаются, должна существовать до создания внешнего ключа.');
    var pk = (rt.keys || []).filter(function (x) { return x.kind === 'PK'; })[0], rc = c.refCols || (pk ? pk.cols : null), cols = c.cols.map(function (n) { return t.columns[col(n, 1769)].name; });
    var keys = (rt.keys || []).map(function (x) { return x.cols; }).concat((rt.indexes || []).filter(function (x) { return x.unique && !x.filter; }).map(function (x) { return x.cols; }));
    if (!rc || !keys.some(function (q) { return q.length === rc.length && q.every(function (n) { return has(rc, n.name || n); }); })) throw hint(err(1776, 'В таблице "' + p.join('.') + '", на которую ссылается внешний ключ "' + name + '", отсутствуют первичные или потенциальные ключи, соответствующие списку ссылочных столбцов.', line), 'Ссылаться можно только на столбец с PRIMARY KEY или UNIQUE.');
    if (rc.length !== cols.length) throw err(8139, 'Число ссылающихся столбцов внешнего ключа не соответствует числу ссылочных столбцов, таблица "' + t.name + '".', line);
    cols.forEach(function (n, i) {
      var a = t.columns[T.colIndex(t, n)], b = rt.columns[T.colIndex(rt, rc[i])];
      if (T.declaredType(a).name !== T.declaredType(b).name) throw hint(err(1778, 'Тип данных столбца "' + p.join('.') + '.' + b.name + '" не совпадает с типом данных ссылающегося столбца "' + t.name + '.' + a.name + '" во внешнем ключе "' + name + '".', line), 'Типы должны совпадать: ' + b.name + ' — ' + T.declText(b) + ', а ' + a.name + ' — ' + T.declText(a) + '.');
      if (a.type.kind === 'str' && a.type.coll !== b.type.coll) throw err(1757, 'Столбец "' + p.join('.') + '.' + b.name + '" имеет не ту же сортировку, что и ссылающийся столбец "' + t.name + '.' + a.name + '" во внешнем ключе "' + name + '".', line);
    });
    if (self && (c.onDelete !== 'NO ACTION' || c.onUpdate !== 'NO ACTION')) throw hint(err(1785, 'Введение ограничения внешнего ключа (FOREIGN KEY) "' + name + '" для таблицы "' + t.name + '" может привести к появлению циклов или множественных каскадных путей. Укажите ON DELETE NO ACTION или ON UPDATE NO ACTION либо измените другие ограничения внешнего ключа (FOREIGN KEY).', line), 'Каскад на саму себя SQL Server не разрешает. Удаляйте подчинённые строки процедурой или рекурсивным CTE.');
    var fk = { name: name, cols: cols, ref: { schema: T.tableSchema(rt), table: rt.name }, refCols: rc.map(function (n) { return rt.columns[T.colIndex(rt, n)].name; }), onDelete: c.onDelete, onUpdate: c.onUpdate, untrusted: !!o.nocheck };
    cols.forEach(function (n) {
      if ((c.onDelete === 'SET NULL' || c.onUpdate === 'SET NULL') && !T.isNullable(t, T.colIndex(t, n))) throw hint(err(1761, 'Не удалось создать внешний ключ "' + name + '" со ссылочным действием SET NULL, так как один или несколько ссылающихся столбцов не допускают значений NULL.', line), 'Столбец ' + n + ' объявлен NOT NULL: записать в него NULL при удалении нельзя. Разрешите NULL или выберите другое действие.');
    });
    if (!self) twoPaths(ob, t, fk, rt, line);
    if (!o.nocheck && t.rows.length) T.fkChild(S, { kind: 'base', db: ob.db, key: ob.key }, withProps(t, { fks: [fk] }), t.rows, 'ALTER TABLE', line);
    nt.fks = (t.fks || []).concat(fk); return nt;
  }

  // До каждой таблицы каскад может дойти только одним путём, иначе SQL Server не создаёт ключ
  function twoPaths(ob, t, fk, rt, line) {
    ['onDelete', 'onUpdate'].forEach(function (act) {
      if (!fk[act] || fk[act] === 'NO ACTION') return;
      var edges = [], add = function (x, key, f) { if (f[act] && f[act] !== 'NO ACTION') edges.push({ from: T.tableKey(f.ref.schema || 'dbo', f.ref.table), to: key, go: f[act] === 'CASCADE' }); };
      Object.keys(ob.db.tables).forEach(function (k) { var x = k === ob.key ? t : ob.db.tables[k]; (x.fks || []).forEach(function (f) { add(x, k, f); }); });
      if (!ob.db.tables[ob.key]) (t.fks || []).forEach(function (f) { add(t, ob.key, f); });
      add(t, ob.key, fk);
      Object.keys(ob.db.tables).concat(ob.key).forEach(function (start) {
        var seen = {}; seen[start] = 1;
        (function walk(at) { edges.forEach(function (e) {
          if (e.from !== at) return;
          if (seen[e.to]) throw hint(err(1785, 'Введение ограничения внешнего ключа (FOREIGN KEY) "' + fk.name + '" для таблицы "' + t.name + '" может привести к появлению циклов или множественных каскадных путей. Укажите ON DELETE NO ACTION или ON UPDATE NO ACTION либо измените другие ограничения внешнего ключа (FOREIGN KEY).', line), 'Каскад дошёл бы до одной таблицы двумя путями. Оставьте один путь, а у остальных ключей — NO ACTION.');
          seen[e.to] = 1; if (e.go) walk(e.to);
        }); })(start);
      });
    });
  }

  RUN.createtable = function (st, S) {
    if (st.graph) throw hint(err(102, 'Графовые таблицы (AS NODE / AS EDGE) в учебном движке не выполняются.', st.line), 'Синтаксис описан в справочнике, а попробовать можно на настоящем SQL Server.');
    return atomic(S, function () {
      var n = st.name, o = st.opts || {}, l = low(n.name);
      if (l[0] === '#') { T.tempFree(S, n.name, st.line); var tt = T.makeTable(S, { kind: 'temp', key: l }, n.name, st.body, st.line); T.putTemp(S, l, tt); return; }
      perm(S, 'CREATE TABLE', { kind: 'db', db: S.db }, st.line);
      var ob = newObject(S, n, st.line), t = T.makeTable(S, ob, n.name, st.body, st.line);
      t.id = T.newId(ob.db); t.created = t.modified = S.now;
      if (st.onCols) t.partition = { scheme: st.on, col: st.onCols[0] }; else if (st.on) { groupOk(ob.db, st.on, st.line); t.filegroup = st.on; }
      if (o.MEMORY_OPTIMIZED === 'ON') t.memory = true; if (o.DATA_COMPRESSION) t.compression = o.DATA_COMPRESSION;
      setTable(S, ob, t); if (o.SYSTEM_VERSIONING === 'ON') versioning(S, ob, true, o, st.line);
      ddlEvent(S, 'CREATE_TABLE', st, ob);
    });
  };
  // Таблица с историей (temporal)
  function versioning(S, ob, on, opts, line) {
    var t = copy(ob.table), hk, ht = opts['SYSTEM_VERSIONING ()'], hn = null;
    if (!on) {
      if (!t.temporal) throw err(13591, 'Управление версиями системы не включено для таблицы "' + T.fullName(t) + '".', line);
      hk = t.temporal.history; delete t.temporal; setTable(S, ob, t); if (ob.db.tables[hk]) ob.db.tables[hk] = withProps(ob.db.tables[hk], { historyOf: undefined }); return;
    }
    if (!t.period) throw hint(err(13510, 'Нельзя включить SYSTEM_VERSIONING в значение ON, если период SYSTEM_TIME не определен.', line), 'Таблице нужны два столбца периода и PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo).');
    if (!(t.keys || []).some(function (k) { return k.kind === 'PK'; })) throw err(13553, 'У таблицы "' + T.fullName(t) + '" с управлением версиями должен быть первичный ключ.', line);
    if (ht) for (var i = 0; i < ht.length; i++) if (up(ht[i].value) === 'HISTORY_TABLE') { hn = [ht[i + 2].value]; if (ht[i + 3] && ht[i + 3].value === '.') hn.push(ht[i + 4].value); }
    if (hn && hn.length < 2) throw hint(err(13539, 'Имя таблицы журнала должно состоять из двух частей: схема и таблица.', line), 'Например: HISTORY_TABLE = dbo.' + hn[0] + '.');
    var name = hn ? hn[1] : 'MSSQL_TemporalHistoryFor_' + (t.id || T.tableId(ob.db, ob.key)), sc = hn ? hn[0] : T.tableSchema(t); hk = T.tableKey(sc, name);
    ob.db.tables[hk] = ob.db.tables[hk] ? withProps(ob.db.tables[hk], { historyOf: ob.key }) : { name: name, schema: sc, id: T.newId(ob.db), created: S.now, historyOf: ob.key, rows: [], columns: t.columns.map(function (c) { return { name: c.name, type: c.type, decl: c.decl, notNull: !!c.notNull }; }) };
    t.temporal = { start: t.period[0], end: t.period[1], history: hk }; setTable(S, ob, t);
  }

  /* ================= ALTER TABLE ================= */
  function tableOb(S, o, line, num) {
    var ob = null; try { ob = T.findSource({ name: o.name, parts: o.parts, line: line, noperm: true }, S); } catch (e) { if (e.number !== 208) throw e; }
    if (!ob || !ob.table || ob.kind === 'sys') throw err(num, 'Не удалось найти объект "' + o.parts.join('.') + '", так как он не существует, либо отсутствуют разрешения.', line);
    if (ob.kind === 'base') { perm(S, 'ALTER', ob, line); needWrite(S, ob); ob.table = ob.db.tables[ob.key]; }
    return ob;
  }
  // CREATE TABLE … ON группа: такая файловая группа или схема секционирования должна быть в базе
  function groupOk(db, name, line) {
    var g = (T.objs(db).props || {}).fgs, l = low(name); if (l === 'primary' || l === 'default' || (T.objs(db).pschemes || {})[l] || (g || []).some(function (x) { return same(x.name, name); })) return;
    throw hint(err(1921, 'Указана недопустимая файловая группа "' + name + '".', line), 'Группу создают заранее: ALTER DATABASE ' + db.name + ' ADD FILEGROUP ' + name + ';');
  }
  RUN.altertable = function (st, S) {
    return atomic(S, function () {
      var ob = tableOb(S, st.name, st.line, 4902), t = copy(T.fixMeta(ob.table)); t.modified = S.now; ob.schema = T.tableSchema(t); setTable(S, ob, t);
      st.acts.forEach(function (a) { ALTER[a.a](S, ob, a, st.line, st); });
      if (ob.kind === 'base') ddlEvent(S, 'ALTER_TABLE', st, ob);
    });
  };
  // Что мешает удалить или изменить столбец
  function deps(S, ob, col, line, act) {
    var t = ob.table, l = [];
    (t.keys || []).concat(t.fks || []).forEach(function (k) { if (has(k.cols, col)) l.push(k.name); }); (t.checks || []).forEach(function (k) { if (T.usesCol(k.text, col)) l.push(k.name); });
    (t.indexes || []).forEach(function (k) { if (has(k.cols, col) || has(k.include || [], col)) l.push(k.name); });
    t.columns.forEach(function (c) { if (c.comp && T.usesCol(c.comp.text, col)) l.push(c.name); if (c.def && same(c.name, col)) l.push(c.def.name); });
    if (ob.kind === 'base') T.sysMods(ob.db).forEach(function (m) { if (m.schemabinding && T.usesCol(m.text, t.name) && T.usesCol(m.text, col)) l.push(m.name); });
    if (l.length) throw hint(err(5074, 'Объект "' + l[0] + '" зависит от столбца "' + col + '". Сбой выполнения ALTER TABLE ' + act + ' "' + col + '", так как с этим столбцом связан один или несколько объектов.', line), 'Сначала удалите то, что держится на столбце: ' + l.join(', ') + '.');
  }
  // Столбцы таблицы с историей сервер меняет и в таблице истории: f(история) → новые столбцы и строки
  function inHistory(ob, f) {
    var h = ob.table.temporal && ob.db.tables[ob.table.temporal.history]; if (!h) return;
    var x = f(h); x._maps = {}; ob.db.tables[ob.table.temporal.history] = withProps(h, x);
  }
  var ALTER = {
    addcol: function (S, ob, a, line) {
      var t = ob.table, cd = a.c, df = cd.cons.filter(function (x) { return x.kind === 'DF'; })[0], c = makeColumn(S, cd, t.name), n = copy(t), ci = t.columns.length;
      if (T.colIndex(t, cd.name) >= 0) throw err(2705, 'Имена столбцов в каждой таблице должны быть уникальными. Имя столбца "' + cd.name + '" в таблице "' + t.name + '" указано более одного раза.', cd.line);
      if (c.ident && t.ident) throw err(2744, 'Для таблицы "' + t.name + '" указано несколько столбцов идентификаторов. Для таблицы допускается только один столбец идентификаторов.', line);
      if (c.notNull && !df && !c.ident && !c.comp && !c.gen && !c.rowver && t.rows.length) throw hint(err(4901, 'Инструкция ALTER TABLE позволяет добавлять только столбцы, которые могут содержать значения NULL, или имеют определение DEFAULT, или являются столбцами идентификаторов или отметки времени. Столбец "' + c.name + '" нельзя добавить в непустую таблицу "' + t.name + '", так как он не удовлетворяет этим условиям.', line), 'В таблице уже есть строки, и им нужно какое-то значение. Добавьте DEFAULT или разрешите NULL.');
      n.columns = t.columns.concat(c); n.rows = t.rows.map(function (r) { return r.concat(null); }); n._maps = {}; typeComputed(S, n); rowFits(n, t.name, line);
      if (c.ident) { n.ident = { last: null }; n.rows.forEach(function (r) { r[ci] = n.ident.last = n.ident.last === null ? c.ident.seed : n.ident.last + c.ident.inc; }); }
      if (c.rowver) n.rows.forEach(function (r) { ob.db.rowver = (ob.db.rowver || 2000) + 1; r[ci] = T.rowversion(ob.db.rowver); });
      setTable(S, ob, n);
      if (df) { df = copy(df); df.col = cd.name; setTable(S, ob, addCons(S, ob, ob.table, df, {})); if (c.notNull || df.withValues) ob.table.rows.forEach(function (r) { r[ci] = T.defaultOf(S, ob.table, ci); }); }
      if (c.comp) T.calcComputed(S, ob.table, ob.table.rows);
      inHistory(ob, function (h) { var v = df && (c.notNull || df.withValues) ? T.defaultOf(S, ob.table, ci) : null; return { columns: h.columns.concat({ name: c.name, type: c.type, decl: c.decl, notNull: !!c.notNull }), rows: h.rows.map(function (r) { return r.concat(v); }) }; });
      columnCons(cd).forEach(function (x) { if (x.kind !== 'DF') setTable(S, ob, addCons(S, ob, ob.table, x, { nocheck: a.nocheck, alter: true })); });
    },
    addcons: function (S, ob, a) { setTable(S, ob, addCons(S, ob, ob.table, a.c, { nocheck: a.nocheck, alter: true })); },
    dropcol: function (S, ob, a, line) {
      var t = ob.table, i = T.colIndex(t, a.name), n = copy(t);
      if (i < 0) { if (a.ifExists) return; throw err(4924, 'Не удалось выполнить ALTER TABLE DROP COLUMN, так как столбец "' + a.name + '" не существует в таблице "' + t.name + '".', line); }
      deps(S, ob, t.columns[i].name, line, 'DROP COLUMN');
      if (t.columns.length === 1) throw err(4923, 'Не удалось выполнить ALTER TABLE DROP COLUMN, так как "' + a.name + '" — единственный столбец данных в таблице "' + t.name + '".', line);
      n.columns = t.columns.filter(function (c, k) { return k !== i; }); n.rows = t.rows.map(function (r) { r = r.slice(); r.splice(i, 1); return r; }); n._maps = {}; if (t.columns[i].ident) n.ident = undefined; setTable(S, ob, n);
      inHistory(ob, function (h) { return { columns: h.columns.filter(function (c, k) { return k !== i; }), rows: h.rows.map(function (r) { r = r.slice(); r.splice(i, 1); return r; }) }; });
    },
    altercol: function (S, ob, a, line) {
      var t = ob.table, i = T.colIndex(t, a.name), n = copy(t), old = t.columns[i], c;
      if (i < 0) throw err(4924, 'Не удалось выполнить ALTER TABLE ALTER COLUMN, так как столбец "' + a.name + '" не существует в таблице "' + t.name + '".', line);
      c = copy(old); n.columns = t.columns.slice(); n.columns[i] = c;
      if (a.mask) c.mask = a.mask; else if (a.unmask) c.mask = undefined;
      else if (!a.noop) {
        if (old.comp) throw err(4928, 'Не удалось изменить столбец "' + a.name + '", так как он имеет значение "COMPUTED".', line);
        var ty = T.resolveType(a.dtype, S, line), nw = { type: collated(S, ty.type, a.collate, line, ob.kind === 'temp'), decl: ty.decl }, sameColl = nw.type.coll === old.type.coll;
        var wider = T.declaredType(nw).name === T.declaredType(old).name && sameColl && ty.type.kind === 'str' && (ty.type.len < 0 || (old.type.len >= 0 && ty.type.len >= old.type.len));   // увеличить длину строки можно всегда
        if (!wider && (T.declText(nw) !== T.declText(old) || !sameColl)) deps(S, ob, old.name, line, 'ALTER COLUMN');
        c.type = nw.type; c.decl = ty.decl; c.notNull = !!a.notNull; if (c.type.kind === 'str' && (a.collate || c.type.coll)) c.collate = c.type.coll || T.DEFCOLL; else c.collate = undefined;
        var pk = (t.keys || []).filter(function (k) { return k.kind === 'PK' && has(k.cols, old.name); })[0];
        if (pk && !a.notNull) throw err(5074, 'Объект "' + pk.name + '" зависит от столбца "' + old.name + '". Сбой выполнения ALTER TABLE ALTER COLUMN "' + old.name + '", так как с этим столбцом связан один или несколько объектов.', line);
        n.rows = t.rows.map(function (r) {
          if (r[i] === null) { if (c.notNull) throw hint(err(515, 'Не удалось вставить значение NULL в столбец "' + c.name + '", таблица "' + T.fullName(t) + '"; в столбце запрещены значения NULL. Ошибка в UPDATE.', line), 'В столбце есть пустые значения. Сначала заполните их: UPDATE ' + t.name + ' SET ' + c.name + ' = … WHERE ' + c.name + ' IS NULL;'); return r; }
          var q = r.slice(); q[i] = T.storeValue(S, r[i], old.type, n, i, ob, line); return q;
        });
        n._maps = {};
      }
      setTable(S, ob, n);
      if (!a.mask && !a.unmask && !a.noop) inHistory(ob, function (h) { return { columns: h.columns.map(function (x, k) { return k === i ? { name: x.name, type: c.type, decl: c.decl, notNull: !!c.notNull } : x; }), rows: h.rows.map(function (r) { if (r[i] === null) return r; r = r.slice(); r[i] = T.storeValue(S, r[i], old.type, n, i, ob, line); return r; }) }; });
    },
    dropcons: function (S, ob, a, line) {
      var t = ob.table, n = copy(t), hit = false;
      ['keys', 'fks', 'checks'].forEach(function (k) {
        var x = (t[k] || []).filter(function (q) { return same(q.name, a.name); })[0]; if (!x) return; hit = true;
        if (k === 'keys' && ob.db) Object.keys(ob.db.tables).forEach(function (ck) { (ob.db.tables[ck].fks || []).forEach(function (f) { if (T.tableKey(f.ref.schema, f.ref.table) === ob.key && low(f.refCols.join()) === low(x.cols.join())) throw hint(err(3725, 'На ограничение "' + a.name + '" ссылается таблица "' + ob.db.tables[ck].name + '", ограничение внешнего ключа "' + f.name + '".', line), 'Сначала удалите внешний ключ ' + f.name + '.'); }); });
        n[k] = t[k].filter(function (q) { return q !== x; });
      });
      n.columns = t.columns.map(function (c) { if (!c.def || !same(c.def.name, a.name)) return c; hit = true; return withProps(c, { def: undefined }); });
      if (!hit) { if (a.ifExists) return; var e = err(3728, '"' + a.name + '" не является ограничением.', line); throw T.colIndex(t, a.name) >= 0 ? hint(e, 'Чтобы удалить столбец, напишите слово COLUMN: ALTER TABLE ' + t.name + ' DROP COLUMN ' + a.name + ';') : e; }
      setTable(S, ob, n);
    },
    'switch': function (S, ob, a, line, st) {
      var t = ob.table, n = copy(t), hit = a.all;
      ['fks', 'checks'].forEach(function (k) {
        if (t[k]) n[k] = t[k].map(function (x) {
          if (!a.all && !same(x.name, a.name)) return x; hit = true; x = copy(x); x.disabled = a.off; if (a.off) { x.untrusted = true; return x; }
          if (st.withCheck) { var one = {}; one[k] = [x]; one = withProps(t, one); if (k === 'fks') T.fkChild(S, ob, one, t.rows, 'ALTER TABLE', line); else T.checkRows(S, ob, one, t.rows, 'ALTER TABLE', line); x.untrusted = false; } return x;
        });
      });
      if (!hit) throw err(4917, 'Ограничение "' + a.name + '" не существует.', line); setTable(S, ob, n);
    },
    trig: function (S, ob, a, line) { switchTrig(ob, a.all ? null : [a.name], a.on, line); },
    period: function (S, ob, a) {
      var t = withProps(ob.table, { period: a.cols }), si = T.colIndex(t, a.cols[0]), ei = T.colIndex(t, a.cols[1]);
      t.rows = t.rows.map(function (r) { r = r.slice(); if (r[si] === null) r[si] = T.temporalClock(S); r[ei] = T.FOREVER; return r; }); setTable(S, ob, t);
    },
    dropperiod: function (S, ob) { setTable(S, ob, withProps(ob.table, { period: undefined })); },
    set: function (S, ob, a, line) { if (a.opts.LOCK_ESCALATION) { if (!/^(TABLE|AUTO|DISABLE)$/.test(a.opts.LOCK_ESCALATION)) throw err(102, 'Неправильный синтаксис около конструкции "' + a.opts.LOCK_ESCALATION + '".', line); setTable(S, ob, withProps(ob.table, { lockEsc: a.opts.LOCK_ESCALATION })); } if (a.opts.SYSTEM_VERSIONING) versioning(S, ob, a.opts.SYSTEM_VERSIONING === 'ON', a.opts, line); },
    rebuild: function (S, ob, a) { if (a.opts.DATA_COMPRESSION) setTable(S, ob, withProps(ob.table, { compression: a.opts.DATA_COMPRESSION, keys: (ob.table.keys || []).map(function (k) { return k.clustered ? withProps(k, { compression: undefined, partComp: undefined }) : k; }), indexes: (ob.table.indexes || []).map(function (x) { return x.clustered ? withProps(x, { compression: undefined, partComp: undefined }) : x; }) })); if (T.onRebuild) T.onRebuild(S, ob); },
    switchpart: function (S, ob, a, line) { if (!T.switchPartition) throw err(102, 'ALTER TABLE … SWITCH в учебном движке не выполняется.', line); T.switchPartition(S, ob, a, line); }
  };

  /* ================= Индексы ================= */
  RUN.createindex = function (st, S) {
    return atomic(S, function () {
      var v = T.findMod(S, st.table.parts, 'view', st.line), o = st.opts || {};
      if (o.IGNORE_DUP_KEY === 'ON' && !st.unique) throw hint(err(1916, 'Параметры CREATE INDEX nonunique и ignore_dup_key являются взаимоисключающими.', st.line), 'Пропускать повторы может только уникальный индекс: CREATE UNIQUE INDEX … WITH (IGNORE_DUP_KEY = ON).');
      if (v) {
        if (!v.m.schemabinding) throw hint(err(1939, 'Невозможно создать индекс для представления "' + v.m.name + '", так как это представление не привязано к схеме.', st.line), 'Для индексированного представления нужно WITH SCHEMABINDING.');
        var have = v.m.indexes || [], core = v.m.query.body, vc = T.compileView(v.m, v.db, S, {});
        if (!have.length && !(st.unique && st.clustered)) throw hint(err(1940, 'Не удалось создать индекс для представления "' + v.m.name + '". Оно не имеет уникального кластеризованного индекса.', st.line), 'Первый индекс представления — CREATE UNIQUE CLUSTERED INDEX.');
        if (core.groupBy && !/COUNT_BIG\s*\(\s*\*\s*\)/i.test(v.m.text)) throw hint(err(10138, 'Не удалось создать индекс для представления "' + v.m.name + '", так как его список выбора не включает нужное использование COUNT_BIG. Добавьте COUNT_BIG(*) в список выбора.', st.line), 'С GROUP BY в индексированном представлении нужен столбец COUNT_BIG(*).');
        st.cols.forEach(function (c) { if (!has(vc.cols, c.name)) throw err(1911, 'Имя столбца "' + c.name + '" не существует в целевой таблице или представлении.', st.line); });
        if (st.unique) uniqueCheck(S, { name: v.m.name, columns: vc.cols, rows: vc.run() }, st.cols.map(function (c) { return c.name; }), st.name, v.m.schema + '.' + v.m.name, st.line);
        var w = { kind: 'db', db: v.db }; needWrite(S, w); T.objs(w.db).mods[T.objKey(v.m.schema, v.m.name)] = withProps(v.m, { indexes: have.concat({ name: st.name, unique: !!st.unique, clustered: !!st.clustered }) }); return;
      }
      var ob = tableOb(S, st.table, st.line, 1088), t = T.fixMeta(ob.table), all = T.tableIndexes(t), old = all.filter(function (x) { return x.name && same(x.name, st.name); })[0], n = copy(t);
      if (old && o.DROP_EXISTING !== 'ON') throw err(1913, 'Операция не удалась, так как для таблицы "' + t.name + '" уже существует индекс или статистика с именем "' + st.name + '".', st.line);
      if (st.clustered && all.some(function (x) { return x.clustered && x !== old; })) throw hint(err(1902, 'Невозможно создать больше одного кластеризованного индекса на таблице "' + t.name + '". Удалите существующий кластеризованный индекс "' + all[0].name + '" перед созданием нового.', st.line), 'Кластеризованный индекс — это сама таблица в определённом порядке, поэтому он один. Обычно его занимает первичный ключ.');
      if (old) n.indexes = (t.indexes || []).filter(function (x) { return !same(x.name, st.name); });
      n = addCons(S, { kind: 'temp', table: n }, n, { kind: 'IX', name: st.name, cols: st.cols, include: st.include, unique: st.unique, clustered: st.clustered, filter: st.filter, line: st.line, kindName: st.columnstore ? 'COLUMNSTORE' : undefined }, {});
      var ix = n.indexes[n.indexes.length - 1]; ix.created = S.now; if (o.IGNORE_DUP_KEY === 'ON') ix.ignoreDup = true; if (o.FILLFACTOR) ix.fill = o.FILLFACTOR; if (st.on) { if (!st.onCols && ob.kind === 'base') groupOk(ob.db, st.on, st.line); ix.on = st.on; } if (o.DATA_COMPRESSION) ix.compression = o.DATA_COMPRESSION;
      if (st.filter) cond(st.filter.expr, T.tableCtx(S, t)); if (st.unique) uniqueCheck(S, t, st.cols.map(function (c) { return c.name; }), st.name, ob.db ? T.fullName(t) : t.name, st.line, st.filter);
      setTable(S, ob, n); if (ob.kind === 'base') ddlEvent(S, 'CREATE_INDEX', st, ob);
    });
  };
  RUN.dropindex = function (st, S) {
    return atomic(S, function () {
      st.list.forEach(function (d) {
        var ob, t, v = T.findMod(S, d.table.parts, 'view', st.line);
        if (v) { // индекс представления; вместе с кластеризованным удаляются и остальные
          var vi = v.m.indexes || [], hit = vi.filter(function (x) { return same(x.name, d.name); })[0], w = { kind: 'db', db: v.db };
          if (!hit) { if (st.ifExists) return; throw err(3701, 'Не удалось удалить индекс "' + v.m.name + '.' + d.name + '", так как он не существует или отсутствует разрешение.', st.line); }
          perm(S, 'ALTER', { kind: 'view', db: v.db, schema: v.m.schema, name: v.m.name }, st.line); needWrite(S, w);
          T.objs(w.db).mods[T.objKey(v.m.schema, v.m.name)] = withProps(v.m, { indexes: hit.clustered ? [] : vi.filter(function (x) { return x !== hit; }) }); return;
        }
        try { ob = tableOb(S, d.table, st.line, 1088); } catch (e) { if (st.ifExists && e.number === 1088) return; throw e; } t = ob.table;
        if (has(t.keys || [], d.name)) throw hint(err(3723, 'Явное выполнение инструкции DROP INDEX не разрешено для индекса "' + t.name + '.' + d.name + '". Он используется для ограничения PRIMARY KEY или UNIQUE KEY.', st.line), 'Такой индекс удаляется вместе с ограничением: ALTER TABLE ' + t.name + ' DROP CONSTRAINT ' + d.name + ';');
        if (!has(t.indexes || [], d.name)) { if (st.ifExists) return; throw err(3701, 'Не удалось удалить индекс "' + t.name + '.' + d.name + '", так как он не существует или отсутствует разрешение.', st.line); }
        setTable(S, ob, withProps(t, { indexes: t.indexes.filter(function (x) { return !same(x.name, d.name); }) })); if (ob.kind === 'base') ddlEvent(S, 'DROP_INDEX', st, ob);
      });
    });
  };
  RUN.alterindex = function (st, S) {
    return atomic(S, function () {
      var ob = tableOb(S, st.table, st.line, 1088), t = ob.table, hit = st.all || has(t.keys || [], st.name), o = st.opts || {};
      var list = (t.indexes || []).map(function (x) {
        if (!st.all && !same(x.name, st.name)) return x; hit = true; x = copy(x);
        if (st.act === 'DISABLE') x.disabled = true; if (o.IGNORE_DUP_KEY && x.unique) x.ignoreDup = o.IGNORE_DUP_KEY === 'ON';
        if (st.act === 'REBUILD') { if (x.disabled && x.unique) uniqueCheck(S, t, x.cols.map(function (c) { return c.name; }), x.name, T.fullName(t), st.line, x.filter); x.disabled = false; if (o.FILLFACTOR) x.fill = o.FILLFACTOR; if (o.DATA_COMPRESSION) squeeze(x); }
        return x;
      }), n = { indexes: list };
      // кластеризованный ключ — это сама таблица; REBUILD PARTITION = 2 сжимает одну секцию
      function squeeze(x) { if (st.part === undefined || up(st.part) === 'ALL') { x.compression = o.DATA_COMPRESSION; x.partComp = undefined; } else { x.partComp = copy(x.partComp || {}); x.partComp[st.part] = o.DATA_COMPRESSION; } }
      if (st.act === 'REBUILD' && (o.DATA_COMPRESSION || o.FILLFACTOR)) n.keys = (t.keys || []).map(function (k) { if (!st.all && !same(k.name, st.name)) return k; k = copy(k); if (o.DATA_COMPRESSION) squeeze(k); if (o.FILLFACTOR) k.fill = o.FILLFACTOR; return k; });
      if (!hit) throw err(2727, 'Не удалось найти индекс "' + st.name + '".', st.line);
      setTable(S, ob, withProps(t, n)); if (T.onIndex) T.onIndex(S, ob, st);
    });
  };

  /* ================= Представления, процедуры, функции, триггеры ================= */
  T.compileView = function (m, db, S, node) {
    if (S.viewDepth > 31) throw err(217, 'Превышен максимальный уровень вложенности представлений (32).', node.line);
    var od = S.db, os = S.inModule, p; S.db = db; S.viewDepth = (S.viewDepth || 0) + 1; S.inModule = m;
    try { p = X.compileQuery(m.query, new Env(null, S), null, { inner: true }); }
    catch (e) { if (e.number !== 208 && e.number !== 207) throw e; throw hint(err(4413, 'Не удалось использовать представление или функцию "' + m.name + '" из-за ошибок привязки. ' + e.message, node.line), 'Таблица или столбец, на которые опирается представление, изменились или удалены.'); }
    finally { S.db = od; S.viewDepth--; S.inModule = os; }
    // имена столбцов сервер запомнил при создании: столбец, добавленный в таблицу позже, SELECT * не покажет до sp_refreshview
    if (m.names && p.cols.length < m.names.length) throw hint(err(4502, 'Представление или функция "' + m.name + '" содержит больше имен столбцов, чем определено столбцов.', node.line), 'В таблице стало меньше столбцов, чем было при создании. Пересоздайте представление.');
    var nm = m.names || X.namesFor(p.cols, m.cols, m.name, node.line), n = nm.length;
    return { cols: nm.map(function (x, i) { return { name: x, type: p.cols[i].type, cl: p.cols[i].cl }; }), run: function (ctx) { var r = p.run(ctx || ROOT); return p.cols.length > n ? r.map(function (x) { return x.slice(0, n); }) : r; } };
  };
  T.viewCols = function (m, db, S) { try { return T.compileView(m, db, S || T.newSession(db, {}), {}).cols; } catch (e) { return []; } };
  var KW = { view: 'VIEW', proc: 'PROCEDURE', func: 'FUNCTION', trigger: 'TRIGGER' };
  RUN.module = function (st, S) {
    return atomic(S, function () {
      if (T.checkPerm && !((st.alter || st.orAlter) && T.findMod(S, st.name.parts, null, st.line))) perm(S, 'CREATE ' + KW[st.kind], { kind: 'db', db: S.db }, st.line);
      var n = st.name.name, ob = newObject(S, st.name, st.line, true), O = T.objs(ob.db), old = O.mods[ob.okey], p;
      if (old && (st.alter || st.orAlter)) perm(S, 'ALTER', { kind: old.kind, db: ob.db, schema: old.schema, name: old.name }, st.line);
      if (st.alter && !old) throw err(208, 'Недопустимое имя объекта "' + n + '".', st.line);
      if (!st.alter && !(st.orAlter && old) && exists(ob.db, ob.schema, n)) throw hint(err(2714, 'В базе данных уже существует объект с именем "' + n + '".', st.line), 'Чтобы заменить объект, начните с CREATE OR ALTER.');
      if (old && old.kind !== st.kind) throw err(2010, 'Не удалось выполнить изменение "' + n + '", так как это несовместимый тип объекта.', st.line);
      var m = {
        kind: st.kind, schema: ob.schema, name: n, id: old ? old.id : T.newId(ob.db), text: st.text, created: old ? old.created : S.now, modified: S.now, schemabinding: st.schemabinding, encrypted: st.encrypted, execAs: st.execAs,
        query: st.query, cols: st.cols, check: st.check, body: st.body, ftype: st.ftype, retVar: st.retVar, ret: st.ret, owner: S.user ? S.user.name : 'dbo'
      };
      if (st.params) m.params = st.params.map(function (q) {
        var ty = T.resolveType(q.dtype, S, q.line); if (ty.table && !q.readonly) throw err(352, 'Возвращающий табличное значение параметр "' + q.name + '" должен быть объявлен с параметром READONLY.', q.line);
        return { name: q.name, type: ty.type, decl: ty.decl, alias: ty.alias, ttype: ty.table || null, def: q.def, output: q.output, readonly: q.readonly };
      });
      if (st.returns) { var rt = T.resolveType(st.returns, S, st.line); m.returns = rt.type; m.returnsDecl = rt.decl; }
      if (st.kind === 'view') {
        (function walk(q) { if (!q || typeof q !== 'object') return; if (q.type === 'table' && /^[#@]/.test(q.name)) throw hint(err(4508, 'Представления или функции не допускаются для временных таблиц. Имена таблиц, начинающиеся с символа "#", обозначают временные таблицы.', st.line), 'Представление живёт в базе постоянно, а временная таблица исчезнет вместе с сеансом.'); for (var k in q) if (q[k] && typeof q[k] === 'object') walk(q[k]); })(st.query);
        p = X.compileQuery(st.query, new Env(null, S), null, { inner: true });
        p.cols.forEach(function (c, i) { if (!c.name && !st.cols) throw hint(err(4511, 'Не удалось выполнить создание представления или функции, так как не указано имя столбца ' + (i + 1) + '.', st.line), 'Дайте вычисляемому столбцу имя через AS.'); });
        try { m.names = st.cols ? undefined : X.namesFor(p.cols, null, n, st.line).slice(); if (st.cols) X.namesFor(p.cols, st.cols, n, st.line); }
        catch (e) { if (e.number !== 8156) throw e; throw hint(err(4506, 'Имена столбцов в каждом представлении или функции должны быть уникальными. ' + e.message.replace(/^(Столбец "[^"]*") указан несколько раз.*$/, '$1') + ' в представлении или функции "' + n + '" указан более одного раза.', st.line), 'Дайте повторяющимся столбцам разные имена через AS или уберите лишний.'); }
        if (st.schemabinding) checkBinding(st);
      }
      if (st.ftype === 'inline') inlinePlan(S, m, ob.db, {});
      if (st.kind === 'trigger') bindTrigger(S, st, m, ob);
      if (m.body) bindBody(S, m, ob.db);
      O.mods[ob.okey] = m; ddlEvent(S, (old ? 'ALTER_' : 'CREATE_') + KW[st.kind], st, ob);
    });
  };
  // Столбца нет у таблицы, которая уже существует, — ошибка сразу при создании. Самой таблицы может ещё не быть: её имя проверится при вызове
  function bindBody(S, m, db) {
    var vars = {}, ps = null, on = null;
    (m.params || []).forEach(function (p) { try { vars[low(p.name)] = p.ttype ? { name: p.name, table: T.makeTable(S, null, p.name, p.ttype.table) } : { name: p.name, type: p.type, value: null }; } catch (e) { } });
    if (m.ftype === 'table') try { vars[low(m.retVar)] = { name: m.retVar, table: T.makeTable(S, null, m.retVar, m.ret) }; } catch (e) { }
    if (m.kind === 'trigger') { ps = {}; if (!m.ddl) { var sp = m.onKey.split('.'); try { on = T.findSource({ name: sp[1], parts: sp, noperm: true }, S); } catch (e) { } var cols = !on ? [] : on.table ? on.table.columns : T.viewCols(on.view, on.db, S); ps = { inserted: { name: 'x', columns: cols, rows: [] }, deleted: { name: 'x', columns: cols, rows: [] } }; } }
    var od = S.db; S.db = db; try { T.bindCheck(S, m.body, { vars: vars, pseudo: ps }); } finally { S.db = od; }
  }
  function checkBinding(st) {
    (function walk(n) {
      if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach(walk); return; }
      if (n.type === 'table' && n.parts.length < 2) throw hint(err(4512, 'Не удалось привязать к схеме представление "' + st.name.name + '", так как имя "' + n.name + '" недопустимо для привязки к схеме. Имена должны состоять из двух частей, а объект не может ссылаться сам на себя.', st.line), 'С SCHEMABINDING пишите имена со схемой: dbo.' + n.name + '.');
      if (n.type === 'star') throw err(1054, 'Синтаксис "*" не разрешен в объектах, привязанных к схеме.', st.line);
      for (var k in n) if (n[k] && typeof n[k] === 'object') walk(n[k]);
    })(st.query);
  }
  function bindTrigger(S, st, m, ob) {
    m.events = st.events; m.instead = !!st.instead; m.ddl = st.ddl; if (st.ddl) return;
    var bad = err(8197, 'Объект "' + st.on.parts.join('.') + '" не существует или недопустим для этой операции.', st.line), to = null;
    try { to = T.findSource({ name: st.on.name, parts: st.on.parts, line: st.line, noperm: true }, S); } catch (e) { throw bad; }
    if (to.kind !== 'base' && to.kind !== 'view') throw bad;
    if (to.view && !st.instead) throw hint(bad, 'Для представления возможен только триггер INSTEAD OF.');
    if (st.events.some(function (e) { return ['INSERT', 'UPDATE', 'DELETE'].indexOf(e) < 0; })) throw err(1098, 'Указанные типы событий недопустимы для указанного целевого объекта.', st.line);
    m.onKey = T.trigKey(to); m.parentId = to.table ? T.tableId(to.db, to.key) : to.view.id;
    if (m.instead && T.sysMods(ob.db, 'trigger').some(function (x) { return x.instead && x.onKey === m.onKey && x.id !== m.id && x.events.some(function (e) { return st.events.indexOf(e) >= 0; }); })) throw err(2111, 'Не удалось создать триггер "' + m.name + '" для "' + to.name + '", так как для этого объекта уже существует триггер INSTEAD OF.', st.line);
  }
  function switchTrig(ob, names, on, line) {
    var O = T.objs(ob.db), key = ob.table || ob.view ? T.trigKey(ob) : null, hit = false;
    Object.keys(O.mods).forEach(function (k) { var m = O.mods[k]; if (m.kind === 'trigger' && (key ? m.onKey === key : m.ddl) && (!names || has(names, m.name))) { hit = true; O.mods[k] = withProps(m, { disabled: !on }); } });
    if (!hit && names) throw err(1088, 'Не удалось найти объект "' + (names[0].name || names[0]) + '", так как он не существует, либо отсутствуют разрешения.', line);
  }
  RUN.switchtrigger = function (st, S) {
    return atomic(S, function () {
      var ob = st.ddl ? { kind: 'db', db: S.db } : T.findSource({ name: st.table.name, parts: st.table.parts, line: st.line, noperm: true }, S), w = { kind: 'db', db: ob.db }; needWrite(S, w); ob.db = w.db; switchTrig(ob, st.names, st.on, st.line);
    });
  };

  /* ---------- Параметры и вызов ---------- */
  function bindParams(S, m, args, line, isFunc) {
    var vars = {}, full = isFunc ? m.schema + '.' + m.name : m.name, named = false;
    if (!isFunc && !m.params.length && args.length) throw hint(err(8146, 'Процедура ' + m.name + ' не имеет параметров, но для нее указаны аргументы.', line), 'Вызовите её без значений: EXEC ' + m.name + ';');
    if (args.filter(function (a) { return !a.name; }).length > m.params.length) throw err(8144, 'Для процедуры или функции ' + full + ' указано слишком много аргументов.', line);
    args.forEach(function (a) {
      if (a.name) { named = true; if (!has(m.params, a.name)) throw hint(err(8145, a.name + ' не является параметром процедуры ' + m.name + '.', line), m.params.length ? 'Параметры процедуры: ' + m.params.map(function (p) { return p.name; }).join(', ') + '.' : 'У этой процедуры нет параметров.'); }
      else if (named) throw err(119, 'Необходимо передать параметр как "@имя = значение". После использования формы "@имя = значение" все последующие параметры должны передаваться в этой форме.', line);
    });
    m.params.forEach(function (p, i) {
      var a = argFor(args, p, i), v = { name: p.name, type: p.type, value: null };
      if (p.ttype) {
        v.table = a && a.table ? a.table : T.makeTable(S, null, p.name, p.ttype.table, line); v.readonly = true;
        if (v.table.columns.length !== p.ttype.table.cols.length) throw err(206, 'Конфликт типов операндов: table несовместим с ' + p.ttype.name, line);
      } else if (!a || a.def) {
        if (!p.def && m.sql) throw hint(err(8178, 'Параметризованный запрос "' + m.sql + '" ожидает параметр "' + p.name + '", который не был указан.', line), 'После списка параметров передайте значения: EXEC sp_executesql @sql, N\'' + p.name + ' …\', ' + p.name + ' = …;');
        if (!p.def) throw hint(err(isFunc ? 313 : 201, isFunc ? 'Для процедуры или функции ' + full + ' предоставлено недостаточно аргументов.' : 'Процедура или функция "' + m.name + '" ожидает параметр "' + p.name + '", который не был указан.', line), 'Передайте значение' + (isFunc ? '' : ': EXEC ' + m.name + ' ' + p.name + ' = …') + ' или задайте значение по умолчанию при создании.');
        v.value = T.toType(S, evalIn(S, p.def), p.type);
      } else if (isFunc) v.value = T.toType(S, a, p.type);
      else try { v.value = T.toType(S, a, p.type); }
      catch (e) { // значение не превращается в тип параметра: у вызова процедуры для этого своя ошибка
        if ([220, 235, 241, 242, 244, 245, 248, 8114, 8115, 8169].indexOf(e.number) < 0) throw e;
        throw hint(err(8114, 'Ошибка при преобразовании типа данных ' + T.typeName(a.type) + ' к ' + T.typeName(p.type) + '.', line), 'Параметр ' + p.name + ' имеет тип ' + T.typeFull(p.type) + ', а значение ' + (a.type.kind === 'str' ? '«' + a.value + '» ' : '') + 'в него не превращается.');
      }
      vars[low(p.name)] = v;
    });
    return vars;
  }
  function argFor(args, p, i) { return args.filter(function (x, j) { return x.name ? same(x.name, p.name) : j === i; })[0]; }
  function giveBack(params, args, vars) { params.forEach(function (p, i) { var a = argFor(args, p, i); if (a && a.out && p.output && a.back) a.back(vars[low(p.name)]); }); }
  T.callProc = function (S, m, db, args, line) {
    var vars = bindParams(S, m, args, line), before = S.tran.count, sig = null;
    T.withFrame(S, { proc: m.name, module: m, db: db }, vars, function () { sig = T.runBlock(m.body, S); });
    giveBack(m.params, args, vars);
    if (S.tran.count !== before && !(S.tryDepth && S.curErr)) {
      var e = err(266, 'Счетчик транзакций после выполнения EXECUTE показывает несовпадение числа инструкций BEGIN и COMMIT. Предыдущее число = ' + before + ', текущее число = ' + S.tran.count + '.', line);
      if (S.tryDepth) throw e; T.reportError(S, e, line);
    }
    return sig && sig.value && sig.value.value !== null ? T.toType(S, sig.value, TY.int()) : 0;
  };
  function evalArgs(S, st) {
    return st.args.map(function (a) {
      var o = { name: a.name, def: a.def, out: a.out }, v = null; if (a.def) return o;
      if (a.expr.type === 'var') {
        v = S.vars[low(a.expr.name)]; if (!v) throw err(137, 'Необходимо объявить скалярную переменную "' + a.expr.name + '".', a.line);
        if (v.table) { o.table = v.table; return o; }
        o.back = function (x) { v.value = x.value === null ? null : convert(x.value, x.type, v.type, { settings: S.settings }); };
      } else if (a.out) throw err(179, 'Нельзя использовать параметр OUTPUT при передаче константы хранимой процедуре.', a.line);
      var r = evalIn(S, a.expr); o.value = r.value; o.type = r.type; return o;
    });
  }
  // Системные процедуры. T.addProc('sp_имя', function (S, args, line) { … return код; }); args.get('@имя', номер) — значение или undefined
  T.SYSPROCS = {};
  T.addProc = function (name, fn) { T.SYSPROCS[low(name)] = fn; };
  RUN.exec = function (st, S) {
    var parts = st.parts, code, f, args;
    if (st.nameVar) { var nv = S.vars[low(st.nameVar)]; if (!nv) throw err(137, 'Необходимо объявить скалярную переменную "' + st.nameVar + '".', st.line); if (nv.value !== null && !/^\s*(\[[^\]]+\]|[\wа-яё@#$]+)?(\s*\.\s*(\[[^\]]+\]|[\wа-яё@#$]+)?){0,3}\s*$/i.test(nv.value)) throw hint(err(203, 'Имя "' + nv.value + '" не является допустимым идентификатором.', st.line), 'Без скобок EXEC @переменная вызывает процедуру с таким именем. Текст запроса берут в скобки: EXEC (' + st.nameVar + ');');
      parts = String(nv.value).split('.').map(function (x) { return x.trim().replace(/^\[|\]$/g, ''); }); }
    var name = parts[parts.length - 1], sys = T.SYSPROCS[low(name)], rv = st.ret ? S.vars[low(st.ret)] : null;
    if (st.ret && !rv) throw err(137, 'Необходимо объявить скалярную переменную "' + st.ret + '".', st.line);
    f = sys ? null : T.findMod(S, parts, 'proc', st.line); args = evalArgs(S, st);
    if (sys) {
      args.get = function (n, i) { var a = args.filter(function (x) { return x.name && same(x.name, n); })[0] || (args[i] && !args[i].name ? args[i] : null); return a ? (a.value === undefined ? null : a.value) : undefined; };
      code = sys(S, args, st.line, st) || 0;
    } else if (f) { perm(S, 'EXECUTE', { kind: 'proc', db: f.db, schema: f.m.schema, name: f.m.name }, st.line); code = T.callProc(S, f.m, f.db, args, st.line); }
    else {
      var e = err(2812, 'Не удалось найти хранимую процедуру "' + parts.join('.') + '".', st.line), fn = T.findMod(S, parts, 'func', st.line); e.suggest = X.suggest(name, T.sysMods(S.db, 'proc').map(function (m) { return m.name; }).concat(Object.keys(T.SYSPROCS)));
      throw hint(e, fn ? '«' + name + '» — функция. Её вызывают внутри запроса: SELECT ' + fn.m.schema + '.' + fn.m.name + '(…);' : 'Процедуры с таким именем нет.' + (e.suggest.length ? ' Может быть, вы имели в виду: ' + e.suggest.join(', ') + '?' : ''));
    }
    if (rv) rv.value = convert(code, TY.int(), rv.type, {});
  };
  // Динамический SQL — отдельный пакет: переменные снаружи не видны
  T.runText = function (S, sql, vars) {
    var bs = T.parseBatches(String(sql));
    T.withFrame(S, { proc: S.frame.proc, module: S.frame.module, dynamic: true }, vars || {}, function () { bs.forEach(function (b) { if (b.error) { b.error.depth = S.nest; throw b.error; } T.bindCheck(S, b.stmts, { vars: S.vars }); T.runBlock(b.stmts, S); }); });
  };
  RUN.execstr = function (st, S) {
    if (st.at) throw err(7202, 'Не удалось найти сервер "' + st.at + '" в sys.servers. Проверьте, указано ли верное имя сервера.', st.line);
    var r = evalIn(S, st.expr); if (r.value !== null) T.runText(S, r.value);
  };
  T.addProc('sp_executesql', function (S, args, line) {
    var sql = args.get('@stmt', 0), defs = args.get('@params', 1), t0 = (args.filter(function (a) { return a.name && same(a.name, '@stmt'); })[0] || args[0] || {}).type, vars, list, rest;
    if (sql === undefined) throw err(201, 'Процедура или функция "sp_executesql" ожидает параметр "@statement", который не был указан.', line);
    if (t0 && t0.kind !== 'null' && !(t0.kind === 'str' && t0.n)) throw hint(err(214, 'Процедура требует параметр "@statement" типа "ntext/nchar/nvarchar".', line), 'Текст запроса должен быть nvarchar: поставьте N перед кавычкой — N\'SELECT …\'.');
    if (!defs) { T.runText(S, sql); return 0; }
    list = new T.Parser(String(defs)).parseParams().map(function (p) { var ty = T.resolveType(p.dtype, S, line); return { name: p.name, type: ty.type, ttype: ty.table || null, output: p.output }; });
    rest = args.filter(function (a, i) { return a.name ? !/^@(stmt|params)$/i.test(a.name) : i > 1; }); vars = bindParams(S, { name: 'sp_executesql', params: list, sql: '(' + defs + ')' + sql }, rest, line);
    T.runText(S, sql, vars); giveBack(list, rest, vars); return 0;
  });

  /* ---------- Функции пользователя ---------- */
  function argError(m, n, line) {
    if (n === m.params.length) return;
    throw err(n > m.params.length ? 8144 : 313, 'Для процедуры или функции ' + m.schema + '.' + m.name + (n > m.params.length ? ' указано слишком много аргументов.' : ' предоставлено недостаточно аргументов.'), line);
  }
  function valueKey(vars) { return Object.keys(vars).map(function (k) { return T.keyOf(vars[k].value, 'x'); }).join('\u0001'); }
  // Тело функции: любая ошибка внутри прерывает вызвавший запрос
  function runBody(S, m, db, vars) { var sig = null; T.withFrame(S, { proc: m.name, module: m, db: db }, vars, function () { S.settings.nocount = true; S.tryDepth++; try { sig = T.runBlock(m.body, S); } finally { S.tryDepth--; } }); return sig; }
  T.callUdf = function (n, C) {
    var S = C.session, full = n.parts.join('.'), f = T.findMod(S, n.parts, 'func', n.line);
    if (!f || f.m.ftype !== 'scalar') throw hint(err(4121, 'Не удается найти либо столбец "' + n.parts[0] + '", либо определяемую пользователем функцию или статистическую функцию "' + full + '", либо имя неоднозначно.', n.line), f ? 'Эта функция возвращает таблицу. Она пишется во FROM: SELECT * FROM ' + full + '(…);' : 'Функции ' + full + ' нет в текущей базе. Свою функцию вызывают вместе со схемой: dbo.ИмяФункции(…).');
    var m = f.m, args = n.args.map(function (a) { return a.type === 'default' ? null : val(a, C); }), cache = new Map();
    perm(S, 'EXECUTE', { kind: 'func', db: f.db, schema: m.schema, name: m.name }, n.line); argError(m, args.length, n.line);
    return {
      type: m.returns, fn: function (ctx) { // одинаковые аргументы в пределах команды считаются один раз
        var vars = bindParams(S, m, args.map(function (a) { return a ? { value: a.fn(ctx), type: a.type } : { def: true }; }), n.line, true), key = valueKey(vars);
        if (cache.has(key)) return cache.get(key);
        var sig = runBody(S, m, f.db, vars), out = sig && sig.value ? T.toType(S, sig.value, m.returns) : null; cache.set(key, out); return out;
      }
    };
  };
  function inlinePlan(S, m, db, vars) {
    var v = {}, ov = S.vars, od = S.db, om = S.inModule; m.params.forEach(function (p) { var k = low(p.name); v[k] = vars[k] || (p.ttype ? { name: p.name, table: T.makeTable(S, null, p.name, p.ttype.table) } : { name: p.name, type: p.type, value: null }); });
    S.vars = v; S.db = db; S.inModule = m; try { var p = X.compileQuery(m.query, new Env(null, S), null, { inner: true }); X.namesFor(p.cols, null, m.name); return p; } finally { S.vars = ov; S.db = od; S.inModule = om; }
  }
  T.SYSTVF = {};   // 'sys.dm_имя': { cols: 'name, id i, …' (как в T.sysView), rows: function (значения, db, S) }
  T.userTvf = function (node, args, alias, S) {
    var parts = node.parts || [node.name], sf = T.SYSTVF[low(parts.join('.'))] || T.SYSTVF[low(node.name)] || (parts.length === 1 && /^fn_/i.test(node.name) ? T.SYSTVF['sys.' + low(node.name)] : null);   // fn_my_permissions можно вызывать без sys
    if (sf) { if (!sf.c) sf.c = T.viewColumns(sf.cols); return { cols: sf.c.map(function (c, i) { return mkCol(node.cols ? node.cols[i] : c.name, c.type, alias); }), run: function (ctx) { return sf.rows(args.map(function (a) { return a ? a.fn(ctx) : null; }), S.db, S); } }; }
    var f = T.findMod(S, parts, 'func', node.line), m = f && f.m;
    if (!f) { var e = err(208, 'Недопустимое имя объекта "' + parts.join('.') + '".', node.line); e.suggest = X.suggest(node.name, T.sysMods(S.db, 'func').map(function (x) { return x.name; })); throw e; }
    if (m.ftype === 'scalar') throw hint(err(208, 'Недопустимое имя объекта "' + parts.join('.') + '".', node.line), 'Функция возвращает одно значение, а не таблицу. Её место — в списке SELECT или в WHERE.');
    perm(S, 'SELECT', { kind: 'func', db: f.db, schema: m.schema, name: m.name }, node.line); argError(m, args.length, node.line);
    var cols = m.ftype === 'inline' ? inlinePlan(S, m, f.db, {}).cols : T.makeTable(S, null, m.retVar, m.ret).columns, cache = new Map();
    return {
      cols: cols.map(function (c, i) { return mkCol(node.cols ? node.cols[i] : c.name, c.type, alias); }), run: function (ctx) {
        var vars = bindParams(S, m, args.map(function (a) { return a ? { value: a.fn(ctx), type: a.type } : { def: true }; }), node.line, true), key = valueKey(vars), r = cache.get(key), rk = low(m.retVar);
        if (r) return r;
        if (m.ftype === 'inline') r = inlinePlan(S, m, f.db, vars).run(ROOT); else { vars[rk] = { name: m.retVar, table: T.makeTable(S, null, m.retVar, m.ret) }; runBody(S, m, f.db, vars); r = vars[rk].table.rows; }
        cache.set(key, r); return r;
      }
    };
  };

  /* ================= Последовательности, синонимы, типы, схемы ================= */
  function seqOf(S, parts, line) { var db = dbFor(S, parts, line), q = T.objs(db).seqs[T.objKey(schemaOf(parts, S), parts[parts.length - 1])]; if (!q) throw err(208, 'Недопустимое имя объекта "' + parts.join('.') + '".', line); return q; }
  T.nextValue = function (n, C) {
    var S = C.session, q = seqOf(S, n.parts, n.line); needWrite(S, { kind: 'db', db: S.db }); q = seqOf(S, n.parts, n.line);
    return {
      type: q.type, fn: function () {
        var c = q.cur, v = c.v === null ? q.start : c.v + q.inc;
        if (v > q.max || v < q.min) { if (!q.cycle) throw hint(err(11728, 'Объект последовательности "' + q.name + '" достиг минимального или максимального значения. Перезапустите объект последовательности, чтобы разрешить создание новых значений.', n.line), 'Перезапуск: ALTER SEQUENCE ' + q.name + ' RESTART;'); v = q.inc > 0 ? q.min : q.max; }
        c.v = v; return v;
      }
    };
  };
  RUN.createseq = function (st, S) {
    return atomic(S, function () {
      var ob = newObject(S, st.name, st.line), ty = st.dtype ? T.resolveType(st.dtype, S, st.line).type : TY.int('bigint'), inc = st.inc === undefined ? 1 : st.inc;
      var lim = { tinyint: [0, 255], smallint: [-32768, 32767], int: [-2147483648, 2147483647] }[ty.sub || (ty.kind === 'int' ? 'int' : '')] || [-9223372036854775808, 9223372036854775807], min = st.min === undefined ? lim[0] : st.min, max = st.max === undefined ? lim[1] : st.max;
      if (!inc) throw err(11700, 'Шаг приращения для объекта последовательности "' + st.name.name + '" не может быть равен нулю.', st.line);
      T.objs(ob.db).seqs[ob.okey] = { name: st.name.name, schema: ob.schema, id: T.newId(ob.db), type: ty, start: st.start === undefined ? (inc > 0 ? min : max) : st.start, inc: inc, min: min, max: max, cycle: !!st.cycle, cur: { v: null }, created: S.now };
    });
  };
  RUN.alterseq = function (st, S) {
    return atomic(S, function () {
      needWrite(S, { kind: 'db', db: S.db }); var q = copy(seqOf(S, st.name.parts, st.line)); q.cur = { v: q.cur.v };
      ['inc', 'min', 'max', 'cycle'].forEach(function (f) { if (st[f] !== undefined) q[f] = st[f]; }); if (st.restart) { if (st.start !== undefined) q.start = st.start; q.cur.v = null; } T.objs(S.db).seqs[T.objKey(q.schema, q.name)] = q;
    });
  };
  RUN.createsyn = function (st, S) { return atomic(S, function () { var ob = newObject(S, st.name, st.line); T.objs(ob.db).syns[ob.okey] = { name: st.name.name, schema: ob.schema, id: T.newId(ob.db), target: st.target.parts, created: S.now }; }); };
  RUN.createtype = function (st, S) {
    return atomic(S, function () {
      var ob = { kind: 'db', db: S.db }, p = st.name.parts, sc = schemaOf(p, S), k = T.objKey(sc, st.name.name); needWrite(S, ob); var Y = T.objs(ob.db).types;
      if (Y[k]) throw err(219, 'Тип "' + p.join('.') + '" уже существует, либо отсутствуют разрешения для его создания.', st.line);
      if (st.table) { T.makeTable(S, null, st.name.name, st.table, st.line); Y[k] = { name: st.name.name, schema: sc, table: st.table }; } else { var ty = T.resolveType(st.dtype, S, st.line); Y[k] = { name: st.name.name, schema: sc, type: ty.type, decl: ty.decl, notNull: st.notNull }; }
    });
  };
  RUN.createschema = function (st, S) {
    return atomic(S, function () {
      var ob = { kind: 'db', db: S.db }, id = 4; perm(S, 'CREATE SCHEMA', ob, st.line); needWrite(S, ob); var C = T.objs(ob.db).schemas; if (C[low(st.name)] || /^(sys|information_schema|guest)$/i.test(st.name)) throw err(2714, 'В базе данных уже существует объект с именем "' + st.name + '".', st.line);
      Object.keys(C).forEach(function (k) { id = Math.max(id, C[k].id); }); C[low(st.name)] = { name: st.name, id: id + 1, owner: st.owner || (S.user ? S.user.name : 'dbo') };
    });
  };
  // Таблицу переименовали или перенесли в другую схему: поправить ссылки на неё
  function relink(db, oldKey, schema, name) {
    var t = db.tables[oldKey], nk = T.tableKey(schema, name), out = {}, O = T.objs(db), was = low(T.tableSchema(t)) + '.' + low(t.name); t = withProps(t, { id: T.tableId(db, oldKey), schema: schema, name: name });
    Object.keys(db.tables).forEach(function (k) {
      var x = k === oldKey ? t : db.tables[k];
      if ((x.fks || []).some(function (f) { return T.tableKey(f.ref.schema, f.ref.table) === oldKey; })) x = withProps(x, { fks: x.fks.map(function (f) { return T.tableKey(f.ref.schema, f.ref.table) === oldKey ? withProps(f, { ref: { schema: schema, table: name } }) : f; }) });
      out[k === oldKey ? nk : k] = x;
    });
    db.tables = out; Object.keys(O.mods).forEach(function (k) { if (O.mods[k].onKey === was) O.mods[k] = withProps(O.mods[k], { onKey: low(schema) + '.' + low(name) }); });
  }
  RUN.alterschema = function (st, S) {
    return atomic(S, function () {
      var w = { kind: 'db', db: S.db }, p = st.object.parts, n = st.object.name, sc = schemaOf(p, S); needWrite(S, w); var O = T.objs(w.db), to = O.schemas[low(st.name)], k = T.objKey(sc, n);
      if (!to) throw err(15151, 'Не удалось изменить объект схема "' + st.name + '", так как он не существует или отсутствует разрешение.', st.line);
      if (exists(w.db, to.name, n)) throw err(15530, 'Объект с именем "' + n + '" уже существует.', st.line);
      if (w.db.tables[T.tableKey(sc, n)]) relink(w.db, T.tableKey(sc, n), to.name, n);
      else if (O.mods[k]) { O.mods[T.objKey(to.name, n)] = withProps(O.mods[k], { schema: to.name }); delete O.mods[k]; }
      else throw err(15151, 'Не удалось найти объект "' + p.join('.') + '", так как он не существует или отсутствует разрешение.', st.line);
    });
  };

  /* ================= DROP ================= */
  var KIND = { table: 'таблицу', view: 'представление', proc: 'процедуру', func: 'функцию', trigger: 'триггер', schema: 'схему', sequence: 'последовательность', synonym: 'синоним', type: 'тип' };
  RUN.drop = function (st, S) {
    return atomic(S, function () {
      st.names.forEach(function (o) {
        var n = o.name, l = low(n), parts = o.parts, sc = schemaOf(parts, S), w, O, k = T.objKey(sc, n), store = { sequence: 'seqs', synonym: 'syns', type: 'types' }[st.kind];
        function miss() { if (!st.ifExists) throw hint(err(st.kind === 'schema' || st.kind === 'type' ? 15151 : 3701, 'Не удалось удалить ' + KIND[st.kind] + ' "' + parts.join('.') + '": объект не существует или отсутствует разрешение.', st.line), 'Чтобы не было ошибки, если объекта нет: DROP … IF EXISTS ' + n + ';'); }
        if (l[0] === '#') { if (!S.temps[l]) return miss(); T.dropTemp(S, l); return; }
        w = { kind: 'db', db: dbFor(S, parts, st.line) }; O = T.objs(w.db);
        function rw(ob) { if (ob) perm(S, 'ALTER', ob, st.line); needWrite(S, w); O = T.objs(w.db); }
        if (st.kind === 'table') return dropTable(S, st, w, sc, n, rw, miss);
        if (st.kind === 'schema') {
          if (!O.schemas[l]) return miss(); if (l === 'dbo') throw err(15150, 'Невозможно удалить схему "dbo".', st.line); rw();
          var used = T.sysTables(w.db).filter(function (x) { return same(x.schema, n); }).map(function (x) { return x.t.name; }).concat(T.sysMods(w.db).filter(function (m) { return same(m.schema, n); }).map(function (m) { return m.name; }));
          if (used.length) throw hint(err(3729, 'Не удалось выполнить DROP SCHEMA для "' + n + '", так как на него ссылается объект "' + used[0] + '".', st.line), 'Схема должна быть пустой: удалите объекты или перенесите их (ALTER SCHEMA … TRANSFER).');
          delete O.schemas[l]; return;
        }
        if (store) { if (!O[store][k]) return miss(); rw(); delete O[store][k]; return; }
        var m = O.mods[k]; if (!m || m.kind !== st.kind) return miss();
        rw({ kind: m.kind, db: w.db, schema: m.schema, name: m.name }); bound(w.db, n, st.line, m); delete O.mods[k];
        Object.keys(O.mods).forEach(function (q) { if (O.mods[q].onKey === k) delete O.mods[q]; }); ddlEvent(S, 'DROP_' + KW[m.kind], st, { db: w.db, name: n, schema: sc });
      });
    });
  };
  function dropTable(S, st, w, sc, n, rw, miss) {
    var key = T.tableKey(sc, n), t = w.db.tables[key], O = T.objs(w.db), m = O.mods[T.objKey(sc, n)];
    if (!t) { if (m) throw err(3705, 'Невозможно использовать DROP TABLE для "' + n + '", так как это другой объект. Используйте DROP ' + KW[m.kind] + '.', st.line); return miss(); }
    rw({ kind: 'base', db: w.db, schema: sc, name: t.name, table: t });
    Object.keys(w.db.tables).forEach(function (ck) {
      if (ck === key) return;
      (w.db.tables[ck].fks || []).forEach(function (f) { if (T.tableKey(f.ref.schema, f.ref.table) === key) throw hint(err(3726, 'Не удалось удалить объект "' + n + '", так как на него ссылается ограничение FOREIGN KEY.', st.line), 'На таблицу ссылается ' + w.db.tables[ck].name + ' (' + f.name + '). Сначала удалите её или этот внешний ключ.'); });
    });
    if (t.temporal) throw hint(err(13552, 'Операция удаления таблицы завершилась сбоем для таблицы "' + T.fullName(t) + '", так как она не поддерживается для таблиц с управлением версиями системы.', st.line), 'Сначала отключите историю: ALTER TABLE ' + n + ' SET (SYSTEM_VERSIONING = OFF);');
    bound(w.db, n, st.line); delete w.db.tables[key]; O = T.objs(w.db);
    Object.keys(O.mods).forEach(function (q) { if (O.mods[q].onKey === low(sc) + '.' + low(n)) delete O.mods[q]; }); ddlEvent(S, 'DROP_TABLE', st, { db: w.db, name: n, schema: sc });
  }
  function bound(db, name, line, self) {
    T.sysMods(db).forEach(function (m) { if (m !== self && m.schemabinding && T.usesCol(m.text, name)) throw hint(err(3729, 'Не удалось выполнить DROP для "' + name + '", так как на него ссылается объект "' + m.name + '".', line), m.name + ' создан с SCHEMABINDING и держит этот объект.'); });
  }

  /* ================= Триггеры на события базы (DDL) ================= */
  var GROUPS = { DDL_DATABASE_LEVEL_EVENTS: /./, DDL_TABLE_EVENTS: /_TABLE$/, DDL_VIEW_EVENTS: /_VIEW$/, DDL_PROCEDURE_EVENTS: /_PROCEDURE$/, DDL_FUNCTION_EVENTS: /_FUNCTION$/, DDL_INDEX_EVENTS: /_INDEX$/, DDL_TABLE_VIEW_EVENTS: /_(TABLE|VIEW|INDEX)$/, DDL_TRIGGER_EVENTS: /_TRIGGER$/,
    DDL_SERVER_LEVEL_EVENTS: /./, DDL_EVENTS: /./, DDL_LOGIN_EVENTS: /_LOGIN$/, DDL_DATABASE_EVENTS: /^(CREATE|ALTER|DROP)_DATABASE$/, DDL_USER_EVENTS: /_USER$/, DDL_ROLE_EVENTS: /_ROLE$/, DDL_GDR_DATABASE_EVENTS: /^(GRANT|DENY|REVOKE)_DATABASE$/ };
  function tag(t, v) { return '<' + t + '>' + String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</' + t + '>'; }
  function ddlEvent(S, ev, st, ob) {
    if (!ob.db) return; var list = T.triggerOrder(T.sysMods(ob.db, 'trigger'), ev).map(function (m) { return { m: m, db: ob.db }; });
    Object.keys(S.dbs).forEach(function (k) { var d = S.dbs[k]; if (d !== ob.db && d.objs) T.sysMods(d, 'trigger').forEach(function (m) { if (m.ddl === 'server') list.push({ m: m, db: d }); }); });   // ON ALL SERVER
    list.forEach(function (x) {
      var m = x.m;
      if (!m.ddl || m.disabled || S.trigStack.indexOf(m.id) >= 0 || !m.events.some(function (e) { return e === ev || (GROUPS[e] && GROUPS[e].test(ev)); })) return;
      var own = !S.tran.count, tran, xml = '<EVENT_INSTANCE>' + tag('EventType', ev) + tag('PostTime', T.fmtDateTime(S.now).replace(' ', 'T')) + tag('SPID', 57) + tag('LoginName', loginName(S)) + tag('UserName', S.user ? S.user.name : 'dbo') + tag('DatabaseName', ob.db.name) + tag('SchemaName', ob.schema) + tag('ObjectName', ob.name || (ob.table && ob.table.name)) + tag('ObjectType', ev.replace(/^[A-Z]+_/, '')) + '<TSQLCommand>' + tag('CommandText', st.sqlText || st.text || '') + '</TSQLCommand></EVENT_INSTANCE>';
      if (own) T.beginTran(S); tran = S.tran; S.trigStack.push(m.id);
      try { T.withFrame(S, { proc: m.name, module: m, db: x.db, event: xml }, {}, function () { S.settings.xactAbort = true; T.runBlock(m.body, S); }); } catch (e0) { throw T.trigFail(S, e0, own, tran); } finally { S.trigStack.pop(); }
      if (S.tran === tran && S.tran.count) { if (own) T.endTran(S); return; }
      // ROLLBACK в триггере отменяет и саму команду: atomic() вернёт состояние до неё
      var e = err(3609, 'Транзакция завершилась в триггере. Выполнение пакета прервано.', st.line); e.batch = true; e.tranGone = !own; throw hint(e, 'Триггер базы ' + m.name + ' запретил эту команду.');
    });
  }
  T.ddlEvent = ddlEvent;

  // Заново прочитать столбцы представления: нужно после ALTER TABLE, если внутри SELECT *
  T.addProc('sp_refreshview', function (S, args, line) {
    var o = String(args.get('@viewname', 0)), v = T.findMod(S, new T.Parser(o).parseObjectName().parts, 'view', line);
    if (!v) throw err(15165, 'Не удалось найти объект "' + o + '", либо у вас нет на него разрешений.', line);
    return atomic(S, function () { var w = { kind: 'db', db: v.db }, m = withProps(v.m, { names: undefined }); needWrite(S, w); if (!m.cols) m.names = T.compileView(m, w.db, S, { line: line }).cols.map(function (c) { return c.name; }); T.objs(w.db).mods[T.objKey(m.schema, m.name)] = m; return 0; });
  });

  /* ================= Порядок триггеров и события, на которые они созданы ================= */
  T.keepsBatch([15125, 15130, 15133, 15165, 15600]);
  T.addProc('sp_settriggerorder', function (S, args, line) {
    var n = String(args.get('@triggername', 0)), o = low(args.get('@order', 1)), ev = up(args.get('@stmttype', 2)), ns = up(args.get('@namespace', 3) || ''), f = null, at = { first: 'First', last: 'Last', none: 'None' }[o];
    f = T.findMod(S, new T.Parser(n).parseObjectName().parts, 'trigger', line);
    if (!f || !!f.m.ddl !== !!ns) throw hint(err(15165, 'Не удалось найти объект "' + n + '", либо у вас нет на него разрешений.', line), ns ? 'Триггера базы с таким именем нет.' : 'Триггера с таким именем нет. Для триггера ON DATABASE добавьте @namespace = \'DATABASE\'.');
    if (!at) throw hint(err(15600, 'Указан недопустимый параметр или значение параметра для процедуры "sys.sp_settriggerorder".', line), '@order — First, Last или None.');
    if (f.m.instead) throw err(15133, 'Триггер INSTEAD OF "' + n + '" нельзя связать с порядком.', line);
    if (!triggerEvents(f.m).some(function (e) { return e.ev === ev; })) throw hint(err(15125, 'Триггер "' + n + '" не является триггером для "' + ev + '".', line), 'События этого триггера: ' + f.m.events.join(', ') + '.');
    if (at !== 'None') T.sysMods(f.db, 'trigger').forEach(function (m) { if (m !== f.m && m.id !== f.m.id && (f.m.ddl ? m.ddl : m.onKey === f.m.onKey) && m.order && m.order[ev] === at) throw hint(err(15130, 'Уже существует триггер "' + at + '" для "' + ev + '".', line), 'Это ' + m.name + '. Сначала снимите с него отметку: @order = \'None\'.'); });
    return atomic(S, function () {
      var w = { kind: 'db', db: f.db }, k = T.objKey(f.m.schema, f.m.name), ord = copy(f.m.order || {}); needWrite(S, w); if (at === 'None') delete ord[ev]; else ord[ev] = at;
      T.objs(w.db).mods[k] = withProps(f.m, { order: Object.keys(ord).length ? ord : undefined }); return 0;
    });
  });
  var EVID = { INSERT: 1, UPDATE: 2, DELETE: 3 }, EVGROUP = { DDL_DATABASE_LEVEL_EVENTS: 10016, DDL_TABLE_VIEW_EVENTS: 10017, DDL_TABLE_EVENTS: 10018, DDL_VIEW_EVENTS: 10019, DDL_INDEX_EVENTS: 10020, DDL_FUNCTION_EVENTS: 10023, DDL_PROCEDURE_EVENTS: 10024, DDL_TRIGGER_EVENTS: 10025 };
  [['TABLE', 21], ['INDEX', 24], ['SYNONYM', 34], ['VIEW', 41], ['PROCEDURE', 51], ['FUNCTION', 61], ['TRIGGER', 71], ['TYPE', 91], ['USER', 131], ['ROLE', 134], ['SCHEMA', 141]].forEach(function (x) { ['CREATE', 'ALTER', 'DROP'].forEach(function (a, i) { if (!(a === 'ALTER' && /^(SYNONYM|TYPE)$/.test(x[0]))) EVID[a + '_' + x[0]] = x[1] + i; }); });
  // События триггера; группа (DDL_TABLE_EVENTS) раскрывается в отдельные события
  function triggerEvents(m) { return [].concat.apply([], m.events.map(function (e) { return GROUPS[e] ? Object.keys(EVID).filter(function (k) { return EVID[k] > 3 && GROUPS[e].test(k); }).map(function (k) { return { ev: k, group: e }; }) : [{ ev: e, group: null }]; })); }
  T.triggerEvents = triggerEvents;
  function eventRows(db) { return [].concat.apply([], T.sysMods(db, 'trigger').map(function (m) { return triggerEvents(m).map(function (e) { var o = m.order && m.order[e.ev]; return { id: m.id, no: EVID[e.ev] || 0, ev: e.ev, first: o === 'First' ? 1 : 0, last: o === 'Last' ? 1 : 0, g: e.group ? EVGROUP[e.group] || null : null, gn: e.group }; }); })); }
  T.sysView('sys', 'trigger_events', 'object_id i, type i, type_desc, is_first b, is_last b, event_group_type i, event_group_type_desc, is_trigger_event b', function (db) { return eventRows(db).map(function (e) { return [e.id, e.no, e.ev, e.first, e.last, e.g, e.gn, 1]; }); });
  T.sysView('sys', 'events', 'object_id i, type i, type_desc, is_trigger_event b, event_group_type i, event_group_type_desc', function (db) { return eventRows(db).map(function (e) { return [e.id, e.no, e.ev, 1, e.g, e.gn]; }); });

  /* ================= Описания объектов: расширенные свойства ================= */
  // Хранилище: objs.xprops['имя|уровень0|…'] = { name, value, l: [[вид, имя], …] }
  var XLEVEL = { 0: ['SCHEMA', 'USER'], 1: ['TABLE', 'VIEW', 'PROCEDURE', 'FUNCTION', 'SEQUENCE', 'SYNONYM', 'TYPE'], 2: ['COLUMN', 'CONSTRAINT', 'INDEX', 'PARAMETER', 'TRIGGER'] };
  function xpArgs(S, a, from, line) { // → [[вид, имя], …]; объект должен существовать
    var l = [], i, ty, n, bad, x = null, o;
    for (i = 0; i < 3; i++) { ty = up(a.get('@level' + i + 'type', from + i * 2) || ''); n = a.get('@level' + i + 'name', from + 1 + i * 2); if (!ty && n == null) break; l.push([ty, String(n)]); }
    bad = err(15135, 'Недопустимый объект. Расширенные свойства не разрешены для "' + (l.length ? l.map(function (q) { return q[1]; }).join('.') : 'object specified') + '", либо объект не существует.', line);
    if (l.some(function (q, k) { return XLEVEL[k].indexOf(q[0]) < 0; })) throw hint(err(15600, 'Указан недопустимый параметр или значение параметра для процедуры "sys.sp_addextendedproperty".', line), 'Порядок: SCHEMA → TABLE, VIEW, PROCEDURE, FUNCTION… → COLUMN, CONSTRAINT, INDEX, PARAMETER, TRIGGER.');
    if (l[0] && !T.objs(S.db).schemas[low(l[0][1])]) throw hint(bad, 'Схемы ' + l[0][1] + ' нет.');
    if (l[1]) { o = xpId(S.db, l.slice(0, 2)); if (!o) throw hint(bad, 'Объекта ' + l[0][1] + '.' + l[1][1] + ' нет.'); if (l[2] && !xpId(S.db, l)) throw hint(bad, 'У ' + l[1][1] + ' нет объекта ' + l[2][1] + '.'); }
    return l;
  }
  // { cls, desc, major, minor } — чем объект обозначен в sys.extended_properties
  function xpId(db, l) {
    if (!l.length) return { cls: 0, desc: 'DATABASE', major: 0, minor: 0 }; var s = T.objs(db).schemas[low(l[0][1])]; if (!s) return null; if (l.length === 1) return { cls: 3, desc: 'SCHEMA', major: s.id, minor: 0 };
    var key = T.tableKey(s.name, l[1][1]), t = db.tables[key], ob = t ? { id: T.tableId(db, key) } : null, x, i;
    if (!ob) { x = T.SYSVIEWS.sys.objects.rows(db).filter(function (o) { return same(o[0], l[1][1]) && o[2] === s.id; })[0]; if (!x) return null; ob = { id: x[1] }; }
    if (l.length === 2) return { cls: 1, desc: 'OBJECT_OR_COLUMN', major: ob.id, minor: 0 };
    if (l[2][0] === 'COLUMN') { if (t) i = T.colIndex(t, l[2][1]); else { x = T.findMod({ db: db, dbs: {} }, [s.name, l[1][1]], 'view'); i = x ? T.viewCols(x.m, db).map(function (c) { return low(c.name); }).indexOf(low(l[2][1])) : -1; } return i < 0 ? null : { cls: 1, desc: 'OBJECT_OR_COLUMN', major: ob.id, minor: i + 1 }; }
    if (l[2][0] === 'INDEX') { x = t && T.tableIndexes(t).filter(function (q) { return q.name && same(q.name, l[2][1]); })[0]; return x ? { cls: 7, desc: 'INDEX', major: ob.id, minor: x.id } : null; }
    if (l[2][0] === 'PARAMETER') { x = T.sysMods(db).filter(function (m) { return m.id === ob.id; })[0]; i = x && x.params ? x.params.map(function (p) { return low(p.name); }).indexOf(low(l[2][1])) : -1; return i < 0 ? null : { cls: 2, desc: 'PARAMETER', major: ob.id, minor: i + 1 }; }
    x = T.SYSVIEWS.sys.objects.rows(db).filter(function (o) { return same(o[0], l[2][1]) && o[3] === ob.id; })[0]; return x ? { cls: 1, desc: 'OBJECT_OR_COLUMN', major: x[1], minor: 0 } : null;
  }
  function xpList(db) { var o = T.objs(db).xprops || {}; return Object.keys(o).map(function (k) { return o[k]; }).map(function (p) { return { p: p, id: xpId(db, p.l) }; }).filter(function (x) { return x.id; }); }
  T.keepsBatch([15135, 15233, 15217, 15600, 15664]);
  ['add', 'update', 'drop'].forEach(function (act) {
    T.addProc('sp_' + act + 'extendedproperty', function (S, args, line) {
      var name = String(args.get('@name', 0)), l = xpArgs(S, args, act === 'drop' ? 1 : 2, line), k = low(name) + '|' + l.map(function (q) { return low(q.join('=')); }).join('|'), where = l.length ? l.map(function (q) { return q[1]; }).join('.') : 'object specified';
      return atomic(S, function () {
        var w = { kind: 'db', db: S.db }; needWrite(S, w); var O = T.objs(w.db), was = (O.xprops || {})[k], n = copy(O.xprops || {}), v = args.filter(function (a, i) { return a.name ? same(a.name, '@value') : i === 1; })[0];
        if (act === 'add' && was) throw hint(err(15233, 'Не удалось добавить свойство. Свойство "' + name + '" уже существует для "' + where + '".', line), 'Изменить описание: EXEC sp_updateextendedproperty … с теми же параметрами.');
        if (act !== 'add' && !was) throw err(15217, 'Не удалось обновить или удалить свойство. Свойство "' + name + '" не существует для "' + where + '".', line);
        if (act === 'drop') delete n[k]; else n[k] = { name: was ? was.name : name, value: v && v.value !== null && v.value !== undefined ? convert(v.value, v.type, TY.variant(), {}) : null, l: l };
        O.xprops = n; return 0;
      });
    });
  });
  T.sysView('sys', 'extended_properties', 'class t, class_desc, major_id i, minor_id i, name, value v', function (db) { return xpList(db).map(function (x) { return [x.id.cls, x.id.desc, x.id.major, x.id.minor, x.p.name, x.p.value]; }); });
  T.SYSTVF['sys.fn_listextendedproperty'] = { cols: 'objtype, objname, name, value v', rows: function (a, db) {
    // NULL и default — «любой»: имя на последнем указанном уровне можно не называть
    var lv = [[a[1], a[2]], [a[3], a[4]], [a[5], a[6]]].filter(function (x) { return x[0]; });
    return xpList(db).filter(function (x) { return (a[0] == null || same(a[0], x.p.name)) && x.p.l.length === lv.length && lv.every(function (q, i) { return same(q[0], x.p.l[i][0]) && (q[1] == null || same(q[1], x.p.l[i][1])); }); }).map(function (x) { var q = x.p.l[x.p.l.length - 1]; return [q ? q[0] : null, q ? q[1] : null, x.p.name, x.p.value]; });
  } };
  (T.diffHooks = T.diffHooks || []).push(function (A, B, out) {
    var a = A.xprops || {}, b = B.xprops || {}, show = function (p) { return p.name + (p.l.length ? ' — ' + p.l.map(function (q) { return q[1]; }).join('.') : ''); };
    Object.keys(b).forEach(function (k) { if (a[k] !== b[k]) out.push({ kind: 'property', name: show(b[k]), state: a[k] ? 'changed' : 'new' }); }); Object.keys(a).forEach(function (k) { if (!b[k]) out.push({ kind: 'property', name: show(a[k]), state: 'dropped' }); });
  });

  /* ================= Правила сравнения и повреждённые страницы ================= */
  T.SYSTVF['sys.fn_helpcollations'] = { cols: 'name, description', rows: function () {
    var o = [], SQL = [['SQL_Latin1_General_CP1_CI_AS', 'Latin1-General, case-insensitive, accent-sensitive, kanatype-insensitive, width-insensitive for Unicode Data, SQL Server Sort Order 52 on Code Page 1252 for non-Unicode Data'], ['SQL_Latin1_General_CP1_CS_AS', 'Latin1-General, case-sensitive, accent-sensitive, kanatype-insensitive, width-insensitive for Unicode Data, SQL Server Sort Order 51 on Code Page 1252 for non-Unicode Data'], ['SQL_Latin1_General_CP1251_CI_AS', 'Latin1-General, case-insensitive, accent-sensitive, kanatype-insensitive, width-insensitive for Unicode Data, SQL Server Sort Order 106 on Code Page 1251 for non-Unicode Data'], ['SQL_Latin1_General_CP1251_CS_AS', 'Latin1-General, case-sensitive, accent-sensitive, kanatype-insensitive, width-insensitive for Unicode Data, SQL Server Sort Order 105 on Code Page 1251 for non-Unicode Data']];
    [['Cyrillic_General', 'Cyrillic-General'], ['Cyrillic_General_100', 'Cyrillic-General-100'], ['Kazakh_100', 'Kazakh-100'], ['Latin1_General', 'Latin1-General'], ['Latin1_General_100', 'Latin1-General-100'], ['Tatar_100', 'Tatar-100'], ['Ukrainian', 'Ukrainian'], ['Ukrainian_100', 'Ukrainian-100']].forEach(function (f) {
      var add = function (s, d) { o.push([f[0] + s, f[1] + ', ' + d]); }; add('_BIN', 'binary sort'); add('_BIN2', 'binary code point comparison sort');
      ['CI', 'CS'].forEach(function (c) { ['AI', 'AS'].forEach(function (a) { ['', '_WS', '_KS', '_KS_WS'].forEach(function (k) { ['', '_SC'].concat(/100$/.test(f[0]) ? ['_SC_UTF8'] : []).forEach(function (u) {
        if (u && !/100$/.test(f[0])) return; add('_' + c + '_' + a + k + u, [c === 'CI' ? 'case-insensitive' : 'case-sensitive', a === 'AI' ? 'accent-insensitive' : 'accent-sensitive', /KS/.test(k) ? 'kanatype-sensitive' : 'kanatype-insensitive', /WS/.test(k) ? 'width-sensitive' : 'width-insensitive'].concat(u ? ['supplementary characters'] : [], /UTF8/.test(u) ? ['UTF8'] : []).join(', ')); }); }); }); });
    }); return o.concat(SQL).sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
  } };
  T.sysView('msdb.dbo', 'suspect_pages', 'database_id i, file_id i, page_id g, event_type i, error_count i, last_update_date d', function () { return []; });   // страницы в учебных базах не портятся

  /* ================= Кто на кого ссылается ================= */
  // Таблицы и столбцы в теле модуля: [{ schema, name, id, cols: [{ i, name, upd }], upd, sel, star }]
  function refsOf(db, m, S) {
    var tabs = [], cols = [], res = [];
    (function walk(n, set) {
      if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach(function (x) { walk(x, set); }); return; }
      if (n.type === 'table' && n.parts) tabs.push({ parts: n.parts, alias: n.alias }); if (n.target && n.target.parts) tabs.push({ parts: n.target.parts, alias: n.alias, upd: true });
      if (n.type === 'udf' || n.type === 'tvf' && n.parts || n.type === 'exec' && n.parts) tabs.push({ parts: n.parts, call: true }); if (n.type === 'star') cols.push({ star: true, q: n.qualifier }); if (n.type === 'col') cols.push({ n: n.parts[n.parts.length - 1], q: n.parts.length > 1 ? n.parts[n.parts.length - 2] : null, upd: set });
      if (n.type === 'insert' && n.cols) n.cols.forEach(function (c) { cols.push({ n: c, q: n.target.name, upd: true }); });
      if (n.sets) n.sets.forEach(function (s) { if (s.col) cols.push({ n: s.col, q: s.qual || n.target && n.target.name, upd: true }); });
      Object.keys(n).forEach(function (k) { if (k !== '_src' && k !== 'src' && k !== 'target') walk(n[k], set); });
    })([m.query, m.body], false);
    var alias = {}; tabs.forEach(function (t) { if (t.alias) alias[low(t.alias)] = 1; });
    tabs.forEach(function (t) {
      var n = t.parts[t.parts.length - 1], sc = t.parts.length > 1 ? t.parts[t.parts.length - 2] : null; if (/^[#@]/.test(n) || !sc && (alias[low(n)] || /^(inserted|deleted)$/i.test(n))) return;
      var tb = t.call ? null : db.tables[T.tableKey(sc || 'dbo', n)], o = tb ? null : T.objs(db).mods[T.objKey(sc || 'dbo', n)], r = res.filter(function (x) { return same(x.name, n) && low(x.schema || 'dbo') === low(sc || 'dbo'); })[0];
      if (!r) res.push(r = { schema: sc, name: tb ? tb.name : o ? o.name : n, id: tb ? T.tableId(db, T.tableKey(sc || 'dbo', n)) : o ? o.id : null, t: tb ? tb.columns : S && o && o.kind === 'view' ? T.viewCols(o, db, S) : null, al: [], cols: {}, upd: false, sel: false }); r.al.push(low(t.alias || n)); r.al.push(low(n)); if (t.upd) r.upd = true; else r.sel = true;
    });
    res.forEach(function (r) { if (!r.t) return; cols.forEach(function (c) { if (c.q && r.al.indexOf(low(c.q)) < 0) return; if (c.star) { r.star = true; r.t.forEach(function (x, i) { r.cols[i] = r.cols[i] || {}; r.cols[i].sel = true; }); return; } var i = T.colIndex({ columns: r.t }, c.n); if (i < 0) return; r.cols[i] = r.cols[i] || {}; r.cols[i][c.upd ? 'upd' : 'sel'] = true; }); });
    return res;
  }
  T.SYSTVF['sys.dm_sql_referenced_entities'] = { cols: 'referencing_minor_id i, referenced_server_name, referenced_database_name, referenced_schema_name, referenced_entity_name, referenced_minor_name, referenced_id i, referenced_minor_id i, referenced_class t, referenced_class_desc, is_caller_dependent b, is_ambiguous b, is_selected b, is_updated b, is_select_all b, is_all_columns_found b', rows: function (a, db, S) {
    var p = parseName(a[0]), f = p && T.findMod(S, p.length > 1 ? p : ['dbo'].concat(p)), o = []; if (!f || up(a[1]) !== 'OBJECT') return o;
    refsOf(f.db, f.m, S).forEach(function (r) {
      var row = function (i, name, x) { return [0, null, null, r.schema, r.name, name, r.id, i, 1, 'OBJECT_OR_COLUMN', 0, 0, x.sel ? 1 : 0, x.upd ? 1 : 0, !i && r.star ? 1 : 0, r.t ? 1 : 0]; };
      o.push(row(0, null, r)); if (r.t) Object.keys(r.cols).map(Number).sort(function (x, y) { return x - y; }).forEach(function (i) { o.push(row(i + 1, r.t[i].name, r.cols[i])); });
    }); return o;
  } };
  T.SYSTVF['sys.dm_sql_referencing_entities'] = { cols: 'referencing_schema_name, referencing_entity_name, referencing_id i, referencing_class t, referencing_class_desc, is_caller_dependent b', rows: function (a, db, S) {
    var p = parseName(a[0]); if (!p || up(a[1]) !== 'OBJECT') return []; var n = p[p.length - 1], sc = p.length > 1 ? p[p.length - 2] : 'dbo';
    return T.sysMods(db).filter(function (m) { return !same(m.name, n) && refsOf(db, m).some(function (r) { return same(r.name, n) && same(r.schema || 'dbo', sc); }); }).map(function (m) { return [m.schema, m.name, m.id, 1, 'OBJECT_OR_COLUMN', 0]; });
  } };

  /* ================= sp_rename ================= */
  T.addProc('sp_rename', function (S, args, line) {
    var o = String(args.get('@objname', 0)), nn = String(args.get('@newname', 1)), ty = up(args.get('@objtype', 2) || ''), parts = new T.Parser(o).parseObjectName().parts;
    return atomic(S, function () {
      var w = { kind: 'db', db: S.db }; needWrite(S, w); var db = w.db, O = T.objs(db);
      if (ty === 'COLUMN' || ty === 'INDEX') {
        var cn = parts.pop(), ob = null; try { ob = T.findSource({ name: parts[parts.length - 1], parts: parts, line: line, noperm: true }, S); } catch (e) { }
        var t = ob && ob.table, list = t && (ty === 'INDEX' ? t.indexes || [] : t.columns), bad = 'Ошибка: новое имя "' + nn + '" уже используется в качестве имени ' + ty + ' и приведет к недопустимому дублированию.';
        if (!t || !has(list, cn)) throw err(15248, 'Либо параметр @objname содержит неоднозначное значение, либо заявленный @objtype (' + ty + ') неверен.', line);
        if (has(list, nn) && !same(cn, nn)) throw err(15335, bad, line);
        var ren = function (l) { return (l || []).map(function (x) { return same(x.name || x, cn) ? (x.name ? withProps(x, { name: nn }) : nn) : x; }); }, n = copy(T.fixMeta(t));
        if (ty === 'INDEX') n.indexes = ren(t.indexes);
        else {
          n.columns = ren(n.columns); n.keys = (t.keys || []).map(function (k) { return withProps(k, { cols: ren(k.cols) }); }); n.fks = (t.fks || []).map(function (k) { return withProps(k, { cols: ren(k.cols) }); });
          n.indexes = (t.indexes || []).map(function (x) { return withProps(x, { cols: ren(x.cols), include: ren(x.include) }); }); n._maps = {};
        }
        setTable(S, ob, n);
        if (ty === 'COLUMN') Object.keys(db.tables).forEach(function (k) { var x = db.tables[k]; if ((x.fks || []).some(function (f) { return T.tableKey(f.ref.schema, f.ref.table) === ob.key; })) db.tables[k] = withProps(x, { fks: x.fks.map(function (f) { return T.tableKey(f.ref.schema, f.ref.table) === ob.key ? withProps(f, { refCols: ren(f.refCols) }) : f; }) }); });
      } else {
        var sc = schemaOf(parts, S), on = parts[parts.length - 1], key = T.tableKey(sc, on), k0 = T.objKey(sc, on), hit = false;
        if (exists(db, sc, nn)) throw err(15335, 'Ошибка: новое имя "' + nn + '" уже используется в качестве имени object и приведет к недопустимому дублированию.', line);
        if (db.tables[key]) { relink(db, key, T.tableSchema(db.tables[key]), nn); hit = true; }
        else if (O.mods[k0]) { O.mods[T.objKey(sc, nn)] = withProps(O.mods[k0], { name: nn }); delete O.mods[k0]; hit = true; }
        else Object.keys(db.tables).forEach(function (k) { // имя ограничения
          var x = db.tables[k], y = copy(x), h = false; ['keys', 'fks', 'checks'].forEach(function (f) { if (has(x[f] || [], on)) { h = true; y[f] = x[f].map(function (c) { return same(c.name, on) ? withProps(c, { name: nn }) : c; }); } }); if (h) { db.tables[k] = y; hit = true; }
        });
        if (!hit) throw err(15225, 'Элемент с именем "' + o + '" не найден в текущей базе данных "' + db.name + '", учитывая, что в качестве @itemtype было передано "' + (ty || '(null)') + '".', line);
      }
      T.say(S, 'Внимание! Изменение любой части имени объекта может нарушить работу сценариев и хранимых процедур.'); return 0;
    });
  });

  /* ================= @@переменные ================= */
  var V = T.SYSVARS = {}, I = function () { return TY.int(); }, NS = function () { return TY.str(128, true); }, NM = function () { return TY.str(4000, true); }, DEC = function () { return TY.dec(38, 0); };
  T.addSysvar = function (name, type, fn) { V[name] = function (S) { return { type: type(), fn: function () { return fn(S); } }; }; };
  function loginName(S) { return T.loginName ? T.loginName(S) : 'STUDENT-PC\\student'; }
  function hex8(n) { return '0x' + ('000000000000000' + n.toString(16).toUpperCase()).slice(-16); }
  T.addSysvar('@@ERROR', I, function (S) { return S.lastErr || 0; }); T.addSysvar('@@TRANCOUNT', I, function (S) { return S.tran.count; }); T.addSysvar('@@IDENTITY', DEC, function (S) { return S.identity; });
  T.addSysvar('@@FETCH_STATUS', I, function (S) { return S.fetchStatus; }); T.addSysvar('@@NESTLEVEL', I, function (S) { return S.nest; }); T.addSysvar('@@PROCID', I, function (S) { return S.frame.module ? S.frame.module.id : 0; });
  T.addSysvar('@@CURSOR_ROWS', I, function (S) { var n = 0; Object.keys(S.cursors).forEach(function (k) { if (S.cursors[k].open) n = S.cursors[k].rows.length; }); return n; });
  T.addSysvar('@@SERVICENAME', NS, function () { return 'MSSQLSERVER'; }); T.addSysvar('@@MAX_CONNECTIONS', I, function () { return 32767; }); T.addSysvar('@@LOCK_TIMEOUT', I, function (S) { return S.settings.lock_timeout === undefined ? -1 : S.settings.lock_timeout; });
  T.addSysvar('@@DBTS', function () { return TY.str(18); }, function (S) { return hex8(S.db.rowver || 2000); }); T.addSysvar('@@LANGID', I, function (S) { return S.settings.language === 'russian' ? 21 : 0; });
  T.addSysvar('@@OPTIONS', I, function (S) { return 5496 + (S.settings.nocount ? 512 : 0) + (S.settings.xactAbort ? 16384 : 0); });

  /* ================= Функции о сеансе, ошибке и объектах ================= */
  // T.sessionFn('ИМЯ,ИМЯ2', от, до, тип, function (S, значения, аргументы, узел) { … })
  T.sessionFn = function (names, min, max, type, f) {
    names.split(',').forEach(function (n) { T.FN[n] = { min: min, max: max, compile: function (a, node, C) { return { type: type(a), fn: function (ctx) { return f(C.session, a.map(function (x) { return x.fn(ctx); }), a, node); } }; } }; });
  };
  var F = T.sessionFn;
  F('MIN_ACTIVE_ROWVERSION', 0, 0, function () { return TY.binary(8); }, function (S) { return T.rowversion((S.db.rowver || 2000) + 1); });   // незавершённых чужих транзакций нет — сразу за @@DBTS
  [['ERROR_NUMBER', I, function (e) { return e.number; }], ['ERROR_MESSAGE', NM, function (e) { return e.message; }], ['ERROR_SEVERITY', I, function (e) { return e.level || 16; }], ['ERROR_STATE', I, function (e) { return e.state || 1; }], ['ERROR_LINE', I, function (e) { return e.line || 1; }], ['ERROR_PROCEDURE', NS, function (e) { return e.proc || null; }]]
    .forEach(function (x) { F(x[0], 0, 0, x[1], function (S) { return S.curErr ? x[2](S.curErr) : null; }); });
  F('XACT_STATE', 0, 0, I, function (S) { return !S.tran.count ? 0 : S.tran.doomed ? -1 : 1; });
  F('SCOPE_IDENTITY', 0, 0, DEC, function (S) { return S.frame.identity === undefined ? null : S.frame.identity; });
  F('ROWCOUNT_BIG', 0, 0, function () { return TY.int('bigint'); }, function (S) { return S.rowcount; });
  F('FORMATMESSAGE', 1, 21, NM, function (S, a, c) { return a[0] === null ? null : T.formatMsg(a[0], a.slice(1).map(function (v, i) { return v === null ? null : c[i + 1].type.kind === 'str' ? v : convert(v, c[i + 1].type, TY.str(-1)); })); });
  F('EVENTDATA', 0, 0, function () { return T.TY.xml ? T.TY.xml() : TY.str(-1, true); }, function (S) { return S.frame.event || null; });
  F('TRIGGER_NESTLEVEL', 0, 3, I, function (S) { return S.trigStack.length; });
  F('HOST_NAME', 0, 0, NS, function () { return 'STUDENT-PC'; }); F('APP_NAME,PROGRAM_NAME', 0, 0, NS, function () { return 'SELECT с нуля'; });
  F('USER_NAME', 0, 1, NS, function (S) { return S.user ? S.user.name : 'dbo'; }); F('SUSER_SNAME,SUSER_NAME,ORIGINAL_LOGIN', 0, 1, NS, loginName);
  F('SESSION_CONTEXT', 1, 1, NM, function (S, a) { var v = S.context[low(a[0])]; return v === undefined ? null : v; }); T.addProc('sp_set_session_context', function (S, a, line) {
    var k = low(a.get('@key', 0)), ro = S.contextRo || (S.contextRo = {});      // @read_only = 1: до конца сеанса значение больше не меняется
    if (ro[k]) throw hint(err(15664, 'Не удается задать ключ "' + a.get('@key', 0) + '" в контексте сеанса. Ключ был задан как read_only для этого сеанса.', line), 'Такое значение нельзя подменить, поэтому на него опираются политики безопасности строк.');
    S.context[k] = a.get('@value', 1); if (+a.get('@read_only', 2)) ro[k] = 1;
  });
  F('CURSOR_STATUS', 2, 2, I, function (S, a) { var c = S.cursors[low(a[1])]; return !c ? -3 : c.open ? 1 : -1; });

  function parseName(s) { return s === null ? null : String(s).replace(/[\[\]"]/g, '').split('.'); }
  function tabOf(S, p) { // таблица по имени строкой: { t, id }
    if (!p) return null; var n = p[p.length - 1], db = p.length > 2 && p[p.length - 3] ? T.sysDb(S, p[p.length - 3]) : S.db, k;
    if (n[0] === '#') return S.temps[low(n)] ? { t: S.temps[low(n)], id: -1 - T.nameId(n) % 1000000000 } : null;
    k = db && T.tableKey(p.length > 1 ? p[p.length - 2] || 'dbo' : T.defaultSchema(S), n); return db && db.tables[k] ? { t: db.tables[k], id: T.tableId(db, k) } : null;
  }
  T.tableByName = function (S, name) { return tabOf(S, parseName(name)); };
  function objects(S, db) { return T.SYSVIEWS.sys.objects.rows(db || S.db, S); }
  function byId(S, id) { return id === null ? null : objects(S).filter(function (o) { return o[1] === id; })[0] || null; }
  function schemaName(S, id) { var r = T.SYSVIEWS.sys.schemas.rows(S.db).filter(function (x) { return x[1] === id; })[0]; return r ? r[0] : null; }
  function tableById(S, id) { return T.sysTables(S.db).filter(function (x) { return x.id === id; })[0]; }
  F('OBJECT_ID', 1, 2, I, function (S, a) {
    var p = parseName(a[0]), ty = a.length > 1 && a[1] !== null ? up(a[1]).trim() : null; if (!p) return null;
    var x = tabOf(S, p); if (x) return !ty || ty === 'U' ? x.id : null;
    var db = p.length > 2 && p[p.length - 3] ? T.sysDb(S, p[p.length - 3]) : S.db, sid = db && T.schemaId(db, p.length > 1 ? p[p.length - 2] || 'dbo' : 'dbo');
    var r = db && objects(S, db).filter(function (o) { return same(o[0], p[p.length - 1]) && o[2] === sid && (!ty || o[4].trim() === ty); })[0]; return r ? r[1] : null;
  });
  F('OBJECT_NAME', 1, 2, NS, function (S, a) { var r = byId(S, a[0]); return r ? r[0] : null; }); F('OBJECT_SCHEMA_NAME', 1, 2, NS, function (S, a) { var r = byId(S, a[0]); return r ? schemaName(S, r[2]) : null; });
  F('SCHEMA_NAME', 0, 1, NS, function (S, a) { return a.length ? schemaName(S, a[0]) : T.defaultSchema(S); });
  F('SCHEMA_ID', 0, 1, I, function (S, a) { var r = T.SYSVIEWS.sys.schemas.rows(S.db).filter(function (x) { return same(x[0], a.length ? a[0] : T.defaultSchema(S)); })[0]; return r ? r[1] : null; });
  var SYSDB = { master: 1, tempdb: 2, model: 3, msdb: 4 };
  T.dbId = function (S, name) { if (SYSDB[low(name)]) return SYSDB[low(name)]; var k = Object.keys(S.dbs).filter(function (x) { return !SYSDB[x]; }), i = k.indexOf(low(name)); return i < 0 ? null : 5 + i; };
  F('DB_ID', 0, 1, I, function (S, a) { return T.dbId(S, a.length ? a[0] : S.db.name); });
  F('DB_NAME', 0, 1, NS, function (S, a) {
    if (!a.length) return S.db && S.db.name || 'master'; var n = Object.keys(S.dbs).filter(function (k) { return T.dbId(S, k) === a[0]; })[0];
    return n ? S.dbs[n].name : Object.keys(SYSDB).filter(function (k) { return SYSDB[k] === a[0]; })[0] || null;
  });
  F('OBJECT_DEFINITION', 1, 1, function () { return TY.str(-1, true); }, function (S, a) {
    var m = T.sysMods(S.db).filter(function (x) { return x.id === a[0]; })[0]; if (m) return m.encrypted ? null : m.text;
    var c = T.sysConstraints(S.db).filter(function (x) { return x.id === a[0] && x.k.text; })[0]; return c ? T.storedText(c.k) : null;
  });
  F('COL_LENGTH', 2, 2, function () { return TY.int('smallint'); }, function (S, a) { var x = tabOf(S, parseName(a[0])), i = x ? T.colIndex(x.t, a[1]) : -1; return i < 0 ? null : T.declaredType(x.t.columns[i]).bytes; });
  F('COL_NAME', 2, 2, NS, function (S, a) { var x = tableById(S, a[0]), c = x && x.t.columns[a[1] - 1]; return c ? c.name : null; });
  F('COLUMNPROPERTY', 3, 3, I, function (S, a) {
    var x = tableById(S, a[0]), i = x ? T.colIndex(x.t, a[1]) : -1, c = i >= 0 && x.t.columns[i], d = c && T.declaredType(c); if (!c) return null;
    var r = { isidentity: c.ident ? 1 : 0, iscomputed: c.comp ? 1 : 0, allowsnull: T.isNullable(x.t, i) ? 1 : 0, columnid: i + 1, precision: d.sysPrec, scale: d.sysScale }[low(a[2])]; return r === undefined ? null : r;
  });
  F('OBJECTPROPERTY,OBJECTPROPERTYEX', 2, 2, I, function (S, a) {
    var r = byId(S, a[0]), x = tableById(S, a[0]), p = low(a[1]), by = { istable: 'U', isusertable: 'U', isview: 'V', isprocedure: 'P', istrigger: 'TR', isscalarfunction: 'FN', isinlinefunction: 'IF', isprimarykey: 'PK', isforeignkey: 'F', ischeckcnst: 'C' }; if (!r) return null;
    if (by[p]) return r[4].trim() === by[p] ? 1 : 0; if (!x) return null; var ix = T.tableIndexes(x.t);
    var q = { tablehasprimarykey: (x.t.keys || []).some(function (k) { return k.kind === 'PK'; }), tablehasidentity: !!x.t.ident, tablehasforeignkey: !!(x.t.fks || []).length, tablehasclustindex: ix[0].id === 1, tablehasindex: ix.length > 1 || ix[0].id === 1 }[p]; return q === undefined ? null : q ? 1 : 0;
  });
  function identOf(S, n) { var x = tabOf(S, parseName(n)), c = x && x.t.columns.filter(function (q) { return q.ident; })[0]; return c ? { c: c.ident, last: x.t.ident.last } : null; }
  F('IDENT_CURRENT', 1, 1, DEC, function (S, a) { var x = identOf(S, a[0]); return x ? (x.last === null ? x.c.seed : x.last) : null; }); F('IDENT_SEED', 1, 1, DEC, function (S, a) { var x = identOf(S, a[0]); return x ? x.c.seed : null; }); F('IDENT_INCR', 1, 1, DEC, function (S, a) { var x = identOf(S, a[0]); return x ? x.c.inc : null; });
  F('TYPE_NAME', 1, 1, NS, function (S, a) { return Object.keys(T.TYPE_ID).filter(function (k) { return T.TYPE_ID[k] === a[0]; })[0] || null; }); F('TYPE_ID', 1, 1, I, function (S, a) { return T.TYPE_ID[low(a[0])] || null; });
  // NEWSEQUENTIALID: каждое следующее значение больше предыдущего; разрешена только в DEFAULT
  var seqGuid = { n: 0, tail: null };
  T.FN.NEWSEQUENTIALID = {
    min: 0, max: 0, compile: function (a, n, C) {
      if (C.clause !== 'DEFAULT') throw hint(err(302, 'Встроенную функцию newsequentialid() можно использовать только в выражении DEFAULT для столбца типа "uniqueidentifier" в инструкции CREATE TABLE или ALTER TABLE. Ее нельзя сочетать с другими операторами для создания сложного скалярного выражения.', n.line), 'Для одного значения возьмите NEWID().');
      return { type: TY.guid(), fn: function () {
        if (!seqGuid.tail) { seqGuid.tail = '-5C1E-EF11-9A3B-00155D0A1B2C'; seqGuid.n = 0x4A2F0000 + Math.floor(Math.random() * 65536); }
        var h = ('0000000' + (++seqGuid.n >>> 0).toString(16).toUpperCase()).slice(-8); return h.slice(6) + h.slice(4, 6) + h.slice(2, 4) + h.slice(0, 2) + seqGuid.tail;     // первыми меняются первые две цифры
      } };
    }
  };
  F('CONTEXT_INFO', 0, 0, function () { return TY.binary(128); }, function (S) { return S.contextInfo === undefined ? null : S.contextInfo; });
  // UPDATE(столбец) внутри триггера: был ли столбец в SET
  T.triggerUpdated = function (n, C) {
    var S = C.session, a = n.args[0]; if (!S.pseudo) throw err(2106, 'Функция UPDATE() может использоваться только в триггере.', n.line);
    if (!a || a.type !== 'col') throw hint(err(102, 'Неправильный синтаксис около конструкции "UPDATE".', n.line), 'В скобках — имя столбца: IF UPDATE(Balance) …');
    return S.trigCols ? S.trigCols.indexOf(low(a.parts[a.parts.length - 1])) >= 0 : S.pseudo.inserted.rows.length > 0;
  };
})(typeof window !== 'undefined' ? window : globalThis);
