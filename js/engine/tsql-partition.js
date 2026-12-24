/* ============================================================
   Учебный движок T-SQL. Часть 12: секционирование
   CREATE / ALTER / DROP PARTITION FUNCTION и PARTITION SCHEME, таблицы и индексы ON схема(столбец), $PARTITION.функция(значение),
   TRUNCATE … WITH (PARTITIONS (…)), ALTER TABLE … SWITCH PARTITION, служебные представления.
   Каталог: db.objs.pfuncs  { имя: { name, id, type, decl, right, values: [границы по возрастанию] } }
            db.objs.pschemes { имя: { name, id, func: ключ функции, fgs: [файловые группы], next: группа NEXT USED или null } }
   У таблицы: t.partition = { scheme, col }. Строки лежат одним списком, номер секции считается по значению столбца.
     T.partitionInfo(db, t) → null | { scheme, func, col, idx, count, of(row), ofValue(v), range(p) }
     T.partitionCounts(db, t) → [строк в секции 1, 2, …]
   ============================================================ */
(function (G) {
  'use strict';
  var T = G.TSQL, err = T.err, X = T._x, RUN = T._run, P = T.Parser.prototype, copy = T.copyObj, withProps = T.withProps;
  function low(s) { return String(s == null ? '' : s).toLowerCase(); }
  function same(a, b) { return low(a) === low(b); }
  function hint(e, text) { e.hintText = text; return e; }
  function cat(db) { var O = T.objs(db); if (!O.pfuncs) O.pfuncs = {}; if (!O.pschemes) O.pschemes = {}; return O; }
  function show(v, f) { return v === null ? 'NULL' : T.display(v, f.type); }
  function quoted(v, f) { return v === null ? 'NULL' : /^(str|date|datetime|time|guid)$/.test(f.type.kind) ? '\'' + show(v, f) + '\'' : show(v, f); }

  /* ---------------- Номер секции ---------------- */
  // RANGE LEFT: граница принадлежит секции слева, RANGE RIGHT — секции справа. NULL — всегда в самой левой
  function partOf(f, v) {
    if (v === null || v === undefined) return 1;
    var n = 1; f.values.forEach(function (b) { var c = b === null ? 1 : T.cmpVal(v, b, f.type.kind); if (f.right ? c >= 0 : c > 0) n++; });
    return n;
  }
  function cmp(f, a, b) { return a === null ? (b === null ? 0 : -1) : b === null ? 1 : T.cmpVal(a, b, f.type.kind); }
  T.partitionInfo = function (db, t) {
    if (!t.partition || !db) return null;
    var O = cat(db), s = O.pschemes[low(t.partition.scheme)], f = s && O.pfuncs[s.func], i = T.colIndex(t, t.partition.col); if (!f || i < 0) return null;
    return {
      scheme: s, func: f, col: t.columns[i].name, idx: i, count: f.values.length + 1, of: function (row) { return partOf(f, row[i]); }, ofValue: function (v) { return partOf(f, v); },
      // границы секции словами: «от … (включительно) до …»
      range: function (p) { return { from: p > 1 ? f.values[p - 2] : undefined, to: p <= f.values.length ? f.values[p - 1] : undefined, text: rangeText(f, p) }; }
    };
  };
  function rangeText(f, p) {
    var a = p > 1 ? quoted(f.values[p - 2], f) : '', b = p <= f.values.length ? quoted(f.values[p - 1], f) : '';
    if (!a && !b) return 'все значения';
    return (a ? (f.right ? '>= ' : '> ') + a : '') + (a && b ? ' и ' : '') + (b ? (f.right ? '< ' : '<= ') + b : '');
  }
  T.partitionCounts = function (db, t) {
    var p = T.partitionInfo(db, t), n = []; if (!p) return [t.rows.length];
    for (var i = 0; i < p.count; i++) n.push(0);
    t.rows.forEach(function (r) { n[p.of(r) - 1]++; }); return n;
  };

  /* ---------------- Разбор ---------------- */
  P.parsePartitions = function () { // ( PARTITIONS ( 1, 3 TO 5 ) )
    var l = []; this.expectOp('('); this.expectWord('PARTITIONS'); this.expectOp('(');
    do { var a = this.parseAdd(), b = null; if (this.acceptKw('TO')) b = this.parseAdd(); l.push({ a: a, b: b }); } while (this.acceptOp(','));
    this.expectOp(')'); this.expectOp(')'); return l;
  };
  function kind() { var w = this.word(); if (w !== 'FUNCTION' && w !== 'SCHEME') throw hint(this.fail(this.toks[this.i - 1]), 'После PARTITION идёт FUNCTION (границы секций) или SCHEME (где секции хранятся).'); return w; }
  T.addDdl('PARTITION', {
    create: function (t) {
      if (kind.call(this) === 'FUNCTION') {
        var n = { type: 'createpf', name: this.name(), values: [], line: t.line }; this.expectOp('('); n.dtype = this.parseTypeRef(true);
        if (this.isOp(',')) throw err(7703, 'Не удается создать функцию секционирования RANGE с несколькими типами параметров.', t.line);
        this.expectOp(')'); this.expectKw('AS'); this.expectWord('RANGE');
        if (this.acceptKw('RIGHT')) n.right = true; else this.acceptKw('LEFT');
        this.expectKw('FOR'); this.expectKw('VALUES'); this.expectOp('(');
        if (!this.isOp(')')) do { n.values.push(this.parseExpr()); } while (this.acceptOp(','));
        this.expectOp(')'); return n;
      }
      var s = { type: 'createps', name: this.name(), fgs: [], line: t.line }; this.expectKw('AS'); this.expectWord('PARTITION'); s.func = this.name();
      if (this.acceptKw('ALL')) s.all = true;
      this.expectKw('TO'); this.expectOp('('); do { s.fgs.push(this.next().value); } while (this.acceptOp(',')); this.expectOp(')'); return s;
    },
    alter: function (t) {
      if (kind.call(this) === 'FUNCTION') {
        var n = { type: 'alterpf', name: this.name(), line: t.line }; this.expectOp('('); this.expectOp(')');
        if (this.acceptWord('SPLIT')) n.split = true; else if (!this.acceptKw('MERGE')) throw hint(this.fail(), 'Функцию секционирования меняют двумя способами: SPLIT RANGE (граница) — добавить границу, MERGE RANGE (граница) — убрать.');
        this.expectWord('RANGE'); this.expectOp('('); n.value = this.parseExpr(); this.expectOp(')'); return n;
      }
      var s = { type: 'alterps', name: this.name(), line: t.line }; this.expectWord('NEXT'); this.expectWord('USED');
      var p = this.peek(); if (p.type === 'id' || (p.type === 'kw' && p.value === 'PRIMARY')) s.fg = this.next().value; return s;
    },
    drop: function (t) { return { type: 'droppart', kind: kind.call(this), name: this.name(), line: t.line }; }
  });

  /* ---------------- Функция и схема ---------------- */
  function dbw(S) { var w = { kind: 'db', db: S.db }; T.needWrite(S, w); return w.db; }
  function funcOf(O, name, line) { var f = O.pfuncs[low(name)]; if (!f) throw hint(err(208, 'Недопустимое имя объекта "' + name + '".', line), 'Функции секционирования с таким именем нет. Есть: ' + (Object.keys(O.pfuncs).map(function (k) { return O.pfuncs[k].name; }).join(', ') || 'ни одной') + '.'); return f; }
  function boundary(S, e, f, i, line) {
    var r = T.evalIn(S, e); if (r.value === null) return null;
    if (!T.implicitOk(r.type, f.type)) throw err(7705, 'Не удалось неявно преобразовать тип значений диапазона, указанный по порядковому номеру ' + i + ', в тип параметра функции секционирования.', line);
    return T.convert(r.value, r.type, f.type, { settings: S.settings });
  }
  RUN.createpf = function (st, S) {
    return T.atomic(S, function () {
      var db = dbw(S), O = cat(db), ty = T.resolveType(st.dtype, S, st.line);
      if (O.pfuncs[low(st.name)]) throw err(2714, 'В базе данных уже существует объект с именем "' + st.name + '".', st.line);
      if (ty.table || ty.alias || /^(text|ntext|image|xml|timestamp|rowversion)/.test(ty.decl || '') || (ty.type.kind === 'str' && ty.type.len < 0)) throw err(7704, 'Тип "' + (ty.decl || ty.alias || 'table') + '" недопустим для этой операции.', st.line);
      var f = { name: st.name, id: 65536 + Object.keys(O.pfuncs).length, type: ty.type, decl: ty.decl, right: !!st.right, created: S.now, modified: S.now }, v = st.values.map(function (e, i) { return boundary(S, e, f, i + 1, st.line); });
      var s = v.slice().sort(function (a, b) { return cmp(f, a, b); });
      s.forEach(function (x, i) { if (i && cmp(f, x, s[i - 1]) === 0) { var q = v.indexOf(s[i - 1]); throw err(7708, 'Повторяющиеся значения границ диапазона недопустимы в списке граничных значений функции секционирования. Граничные значения секций с порядковыми номерами ' + (q + 1) + ' и ' + (v.indexOf(x, q + 1) + 1 || i + 1) + ' равны.', st.line); } });
      if (s.some(function (x, i) { return x !== v[i]; })) T.say(S, 'Внимание! Список значений диапазона для функции секционирования "' + st.name + '" не отсортирован по значению. Границы упорядочены по возрастанию.');
      f.values = s; O.pfuncs[low(st.name)] = f;
    });
  };
  function fgName(x) { return same(x, 'primary') ? 'PRIMARY' : x; }
  RUN.createps = function (st, S) {
    return T.atomic(S, function () {
      var db = dbw(S), O = cat(db), f = funcOf(O, st.func, st.line), n = f.values.length + 1, g = st.fgs.map(fgName), next = null;
      if (O.pschemes[low(st.name)]) throw err(2714, 'В базе данных уже существует объект с именем "' + st.name + '".', st.line);
      var known = T.SYSVIEWS.sys.filegroups ? made(db) : null; if (known) g.forEach(function (x) { if (!known.some(function (y) { return same(y.name, x); })) throw hint(err(1921, 'Указана недопустимая файловая группа "' + x + '".', st.line), 'Группу создают заранее: ALTER DATABASE ' + db.name + ' ADD FILEGROUP ' + x + '; Проще всего хранить всё в [PRIMARY].'); });
      if (st.all) { if (g.length > 1) throw err(7723, 'При создании схемы секционирования с параметром ALL можно указать только одну файловую группу.', st.line); next = g[0]; while (g.length < n) g.push(g[0]); }
      if (g.length < n) throw hint(err(7707, 'Связанная функция секционирования "' + f.name + '" создаёт больше секций, чем файловых групп указано в схеме "' + st.name + '".', st.line), 'Секций ' + n + ' (границ ' + f.values.length + ' плюс одна), а файловых групп ' + g.length + '. Проще всего: AS PARTITION ' + f.name + ' ALL TO ([PRIMARY]).');
      if (g.length > n) next = g[n];
      O.pschemes[low(st.name)] = { name: st.name, id: 65601 + Object.keys(O.pschemes).length, func: low(f.name), fgs: g.slice(0, n), next: next, created: S.now };
      if (next) T.say(S, 'Схема секционирования "' + st.name + '" успешно создана. "' + next + '" помечена как следующая используемая файловая группа в схеме секционирования "' + st.name + '".');
    });
  };
  RUN.alterpf = function (st, S) {
    return T.atomic(S, function () {
      var db = dbw(S), O = cat(db), f = funcOf(O, st.name, st.line), v = boundary(S, st.value, f, 1, st.line), at = -1, nf = copy(f), use = Object.keys(O.pschemes).filter(function (k) { return O.pschemes[k].func === low(f.name); });
      f.values.forEach(function (b, i) { if (cmp(f, b, v) === 0) at = i; }); nf.modified = S.now;
      if (st.split) {
        if (at >= 0) throw err(7721, 'Повторяющиеся значения границ диапазона недопустимы в списке граничных значений функции секционирования. Добавляемое граничное значение уже есть в списке под номером ' + (at + 1) + '.', st.line);
        use.forEach(function (k) { if (!O.pschemes[k].next) throw hint(err(7710, 'Схема секционирования "' + O.pschemes[k].name + '" не имеет следующей используемой файловой группы (NEXT USED). Схема секционирования не изменена.', st.line), 'Перед SPLIT укажите, где разместить новую секцию: ALTER PARTITION SCHEME ' + O.pschemes[k].name + ' NEXT USED [PRIMARY];'); });
        nf.values = f.values.concat([v]).sort(function (a, b) { return cmp(f, a, b); }); at = nf.values.indexOf(v);
        use.forEach(function (k) { var s = copy(O.pschemes[k]); s.fgs = s.fgs.slice(); s.fgs.splice(f.right ? at + 1 : at, 0, s.next); s.next = null; O.pschemes[k] = s; });
      } else {
        if (at < 0) throw hint(err(7715, 'Указанное значение диапазона секций не найдено.', st.line), 'Границы функции ' + f.name + ': ' + f.values.map(function (b) { return quoted(b, f); }).join(', ') + '.');
        nf.values = f.values.filter(function (b, i) { return i !== at; });
        use.forEach(function (k) { var s = copy(O.pschemes[k]), g = f.right ? at + 1 : at, fg = s.fgs[g]; s.fgs = s.fgs.filter(function (x, i) { return i !== g; }); if (!s.next) s.next = fg; O.pschemes[k] = s; });
      }
      O.pfuncs[low(f.name)] = nf;
    });
  };
  RUN.alterps = function (st, S) {
    return T.atomic(S, function () {
      var O = cat(dbw(S)), s = O.pschemes[low(st.name)]; if (!s) throw err(208, 'Недопустимое имя объекта "' + st.name + '".', st.line);
      if (!st.fg && !s.next) { T.say(S, 'Внимание! Схема секционирования "' + s.name + '" не имеет следующей используемой файловой группы. Схема секционирования не изменена.'); return; }
      s = copy(s); s.next = st.fg ? fgName(st.fg) : null; O.pschemes[low(st.name)] = s;
    });
  };
  RUN.droppart = function (st, S) {
    return T.atomic(S, function () {
      var db = dbw(S), O = cat(db), k = low(st.name), fn = st.kind === 'FUNCTION';
      if (!(fn ? O.pfuncs : O.pschemes)[k]) throw err(15151, 'Не удалось удалить ' + (fn ? 'функцию' : 'схему') + ' секционирования "' + st.name + '", так как она не существует или отсутствует разрешение.', st.line);
      if (fn) { var by = Object.keys(O.pschemes).filter(function (x) { return O.pschemes[x].func === k; }); if (by.length) throw hint(err(7706, 'Функция секционирования "' + st.name + '" используется одной или несколькими схемами секционирования.', st.line), 'Сначала удалите схему ' + O.pschemes[by[0]].name + '.'); delete O.pfuncs[k]; return; }
      var t = Object.keys(db.tables).filter(function (x) { return db.tables[x].partition && same(db.tables[x].partition.scheme, k); })[0];
      if (t) throw hint(err(7717, 'Схема секционирования "' + st.name + '" в настоящее время используется для секционирования одной или нескольких таблиц.', st.line), 'На схеме лежит таблица ' + db.tables[t].name + '.');
      delete O.pschemes[k];
    });
  };

  /* ---------------- Таблицы и индексы на схеме ---------------- */
  function findOb(S, nm, line) { return T.findSource({ name: nm.name, parts: nm.parts, line: line, noperm: true }, S); }
  function place(S, ob, on, col, line) {
    var t = ob.table, O = cat(ob.db), s = O.pschemes[low(on)], f, i = T.colIndex(t, col), c = t.columns[i];
    if (!s) throw hint(err(1921, 'Указана недопустимая схема секционирования "' + on + '".', line), 'Порядок такой: CREATE PARTITION FUNCTION → CREATE PARTITION SCHEME → CREATE TABLE … ON схема(столбец).');
    f = O.pfuncs[s.func]; if (!c) throw err(1911, 'Имя столбца "' + col + '" не существует в целевой таблице или представлении.', line);
    if (c.comp && !c.comp.persisted) throw err(7724, 'Вычисляемый столбец нельзя использовать как ключ секционирования, если он не сохраняется (PERSISTED). Столбец "' + col + '" в таблице "' + t.name + '" не сохраняется.', line);
    var a = T.declaredType(c), b = T.declaredType({ type: f.type, decl: f.decl });
    if (a.name !== b.name || a.len !== b.len) throw hint(err(7726, 'Столбец секционирования "' + col + '" имеет тип данных ' + T.declText(c) + ', который отличается от типа данных параметра функции секционирования "' + f.name + '" ' + T.declText({ type: f.type, decl: f.decl }) + '.', line), 'Тип столбца и тип в скобках у CREATE PARTITION FUNCTION должны совпадать полностью.');
    T.setTable(S, ob, withProps(t, { partition: { scheme: s.name, col: c.name } }));
  }
  // Уникальный индекс секционированной таблицы обязан включать столбец секционирования — иначе уникальность не проверить внутри одной секции
  function aligned(ob, line) {
    var t = ob.table, col = t.partition && t.partition.col; if (!col) return;
    T.tableIndexes(t).forEach(function (x) {
      if (!x.unique || (x.src && x.src.on) || x.cols.some(function (c) { return same(c.name, col); })) return;
      throw hint(err(1908, 'Столбец "' + col + '" является столбцом секционирования индекса "' + x.name + '". Столбцы секционирования для уникального индекса должны быть подмножеством ключа индекса.', line), 'Добавьте ' + col + ' в ключ: PRIMARY KEY (' + x.cols.map(function (c) { return c.name; }).join(', ') + ', ' + col + ').');
    });
  }
  function consOf(st) { var l = st.body.cons.slice(); st.body.cols.forEach(function (c) { l = l.concat((c.cons || []).map(function (x) { return x.cols ? x : withProps(x, { cols: [c.name] }); })); }); return l; }
  // PRIMARY KEY … ON схема(столбец) или ON [PRIMARY]
  function placeKeys(S, ob, cons, line) {
    cons.forEach(function (c) {
      if (!c.on || (c.kind !== 'PK' && c.kind !== 'UQ')) return;
      var t = ob.table, hit = null, keys = (t.keys || []).map(function (k) { if (hit || k.kind !== c.kind || low(k.cols.join()) !== low(c.cols.join())) return k; hit = k; return k.clustered && c.onCols ? k : withProps(k, { on: c.on }); }); if (!hit) return;
      T.setTable(S, ob, withProps(t, { keys: keys })); if (hit.clustered && c.onCols) place(S, ob, c.on, c.onCols[0], line);
    });
  }
  function wrap(type, after) { var base = RUN[type]; RUN[type] = function (st, S) { return after(st, S, base) ? T.atomic(S, function () { var r = base(st, S), ob = findOb(S, type === 'createindex' ? st.table : st.name, st.line); if (ob.kind === 'base') after(st, S, null, ob); return r; }) : base(st, S); }; }
  wrap('createtable', function (st, S, first, ob) {
    if (first) return st.name.name[0] !== '#' && st.body && (st.onCols || consOf(st).some(function (c) { return c.on; }));
    if (st.onCols) { var t = ob.table; T.setTable(S, ob, withProps(t, { partition: undefined })); place(S, ob, st.on, st.onCols[0], st.line); }
    placeKeys(S, ob, consOf(st), st.line); aligned(ob, st.line);
  });
  wrap('altertable', function (st, S, first, ob) {
    if (first) return st.acts.some(function (a) { return a.a === 'addcons' && (a.c.kind === 'PK' || a.c.kind === 'UQ'); });
    placeKeys(S, ob, st.acts.map(function (a) { return a.c; }).filter(Boolean), st.line); aligned(ob, st.line);
  });
  wrap('createindex', function (st, S, first, ob) {
    if (first) return !T.findMod(S, st.table.parts, 'view', st.line);
    if (st.clustered && st.onCols) { T.setTable(S, ob, withProps(ob.table, { indexes: ob.table.indexes.map(function (x) { return same(x.name, st.name) ? withProps(x, { on: undefined }) : x; }) })); place(S, ob, st.on, st.onCols[0], st.line); }
    else if (st.clustered && st.on) T.setTable(S, ob, withProps(ob.table, { partition: undefined }));
    aligned(ob, st.line);
  });

  /* ---------------- $PARTITION.функция(значение) ---------------- */
  var udf = T.callUdf;
  T.callUdf = function (n, C) {
    var k = n.parts.length - 2; if (k < 0 || String(n.parts[k]).toUpperCase() !== '$PARTITION') return udf(n, C);
    var S = C.session, db = k ? T.sysDb(S, n.parts[0]) : S.db, f = funcOf(cat(db), n.name, n.line), a;
    if (n.args.length !== 1) throw err(174, 'Функции секционирования "' + f.name + '" требуется 1 аргумент.', n.line);
    a = X.val(n.args[0], C);
    return { type: T.TY.int(), fn: function (ctx) { var v = a.fn(ctx); return partOf(f, v === null ? null : T.convert(v, a.type, f.type, { settings: S.settings })); } };
  };

  /* ---------------- TRUNCATE … WITH (PARTITIONS (…)) и SWITCH ---------------- */
  function number(S, e, line) { var r = T.evalIn(S, e); if (r.type.kind !== 'int') throw err(4957, 'Не удалось выполнить инструкцию, так как выражение, определяющее номер секции, не является целым числом.', line); return r.value; }
  T.truncatePartitions = function (S, ob, st) {
    var p = ob.db ? T.partitionInfo(ob.db, ob.table) : null, hit = {};
    if (!p) throw err(7729, 'Не удается указать номер секции в инструкции TRUNCATE TABLE, так как таблица "' + ob.table.name + '" не секционирована.', st.line);
    st.partitions.forEach(function (x) {
      var a = number(S, x.a, st.line), b = x.b ? number(S, x.b, st.line) : a; if (a > b) throw err(7728, 'Недопустимый диапазон секций: ' + a + ' TO ' + b + '. Нижняя граница не должна быть больше верхней.', st.line);
      [a, b].forEach(function (n) { if (n < 1 || n > p.count) throw err(7722, 'Недопустимый номер секции ' + n + ', указанный для таблицы "' + ob.table.name + '"; номер секции может находиться в диапазоне от 1 до ' + p.count + '.', st.line); });
      for (; a <= b; a++) hit[a] = 1;
    });
    return ob.table.rows.filter(function (r) { return !hit[p.of(r)]; });
  };
  T.keepsBatch([1908, 1921, 4904, 4905, 4911, 4913, 4942, 4943, 4944, 4947, 4950, 4955, 4957, 4973, 4982, 4985, 7704, 7705, 7706, 7707, 7708, 7710, 7715, 7717, 7721, 7722, 7723, 7724, 7726, 7728, 7729]);
  var SWF = 'Сбой выполнения инструкции ALTER TABLE SWITCH. ';
  T.switchPartition = function (S, ob, a, line) {
    var to = findOb(S, a.to, line); if (to.kind !== 'base') throw err(4949, SWF + 'Объект "' + a.to.name + '" не является определяемой пользователем таблицей.', line);
    T.needWrite(S, to); to.table = T.fixMeta(to.db.tables[to.key]);
    var s = ob.table, t = to.table, ps = T.partitionInfo(ob.db, s), pt = T.partitionInfo(to.db, t), from = a.from ? number(S, a.from, line) : null, dest = a.toPart ? number(S, a.toPart, line) : null;
    if (ob.db !== to.db) throw err(4948, SWF + 'Исходная таблица "' + s.name + '" находится в базе данных "' + ob.db.name + '", а целевая таблица "' + t.name + '" — в базе данных "' + to.db.name + '".', line);
    if (ob.key === to.key && (!ps || from === dest)) throw err(4955, SWF + 'Исходная таблица "' + s.name + '" и целевая таблица "' + t.name + '" совпадают.', line);
    [[ps, from, s], [pt, dest, t]].forEach(function (x) {
      if (x[0] && x[1] === null) throw hint(err(4911, 'Нельзя указать секционированную таблицу без номера секции в инструкции ALTER TABLE SWITCH. Таблица "' + x[2].name + '" секционирована.', line), 'Допишите PARTITION и номер. Номер секции по значению: SELECT $PARTITION.' + x[0].func.name + '(…).');
      if (!x[0] && x[1] !== null && x[1] !== 1) throw err(4950, SWF + 'Секция с номером ' + x[1] + ' не существует в таблице "' + x[2].name + '".', line);
      if (x[0] && (x[1] < 1 || x[1] > x[0].count)) throw err(4950, SWF + 'Секция с номером ' + x[1] + ' не существует в таблице "' + x[2].name + '".', line);
    });
    // одинаковое устройство: столбцы, типы, NULL, индексы
    if (s.columns.length !== t.columns.length) throw err(4943, SWF + 'Таблица "' + s.name + '" содержит столбцов: ' + s.columns.length + ', а таблица "' + t.name + '" — ' + t.columns.length + '.', line);
    s.columns.forEach(function (c, i) {
      var d = t.columns[i];
      if (!same(c.name, d.name)) throw err(4942, SWF + 'Столбец "' + c.name + '" с порядковым номером ' + (i + 1) + ' в таблице "' + s.name + '" имеет не то же имя, что столбец "' + d.name + '" с тем же порядковым номером в таблице "' + t.name + '".', line);
      if (T.declText(c) !== T.declText(d)) throw err(4944, SWF + 'Столбец "' + c.name + '" имеет тип данных ' + T.declText(c) + ' в исходной таблице "' + s.name + '", который отличается от его типа ' + T.declText(d) + ' в целевой таблице "' + t.name + '".', line);
      if (T.isNullable(s, i) !== T.isNullable(t, i)) throw err(4985, SWF + 'Столбец "' + c.name + '" имеет разные атрибуты допустимости значений NULL в таблицах "' + s.name + '" и "' + t.name + '".', line);
    });
    var is = T.tableIndexes(s), it = T.tableIndexes(t);
    function sig(x) { return (x.clustered ? 'c' : 'n') + (x.unique ? 'u' : '') + low(x.cols.map(function (c) { return c.name + (c.desc ? '-' : ''); }).join()) + '/' + low((x.include || []).slice().sort().join()) + (x.filter ? low(x.filter.text) : ''); }
    if (is[0].clustered && !it[0].clustered) throw err(4913, SWF + 'Таблица "' + s.name + '" имеет кластеризованный индекс "' + is[0].name + '", а у таблицы "' + t.name + '" кластеризованного индекса нет.', line);
    it.forEach(function (x) { if (!x.heap && !is.some(function (y) { return !y.heap && sig(y) === sig(x); })) throw hint(err(4947, SWF + 'В исходной таблице "' + s.name + '" нет индекса, идентичного индексу "' + x.name + '" в целевой таблице "' + t.name + '".', line), 'Таблицы должны быть устроены одинаково: тот же ключ (' + x.cols.map(function (c) { return c.name; }).join(', ') + '), те же индексы, те же типы столбцов.'); });
    var move = ps ? s.rows.filter(function (r) { return ps.of(r) === from; }) : s.rows, busy = pt ? t.rows.some(function (r) { return pt.of(r) === dest; }) : t.rows.length > 0;
    if (busy) throw pt ? err(4904, SWF + 'Указанная секция ' + dest + ' целевой таблицы "' + t.name + '" должна быть пустой.', line) : err(4905, SWF + 'Целевая таблица "' + t.name + '" должна быть пустой.', line);
    if (pt) {
      if (ps) { var ra = ps.range(from), rb = pt.range(dest); if (ra.text !== rb.text) throw err(4973, SWF + 'Диапазон, определённый секцией ' + from + ' в таблице "' + s.name + '", не является подмножеством диапазона, определённого секцией ' + dest + ' в таблице "' + t.name + '".', line); }
      else if (!proves(S, s, pt, dest)) throw hint(err(4982, SWF + 'Проверочные ограничения исходной таблицы "' + s.name + '" допускают значения, которые не разрешены диапазоном, определённым секцией ' + dest + ' целевой таблицы "' + t.name + '".', line),
        'Сервер переключает секцию без чтения строк, поэтому диапазон должен гарантировать CHECK: ALTER TABLE ' + s.name + ' WITH CHECK ADD CHECK (' + (T.isNullable(s, pt.idx) ? pt.col + ' IS NOT NULL AND ' : '') + pt.range(dest).text.split(' и ').map(function (x) { return pt.col + ' ' + x; }).join(' AND ') + ');');
    }
    if (ob.key === to.key) { return; }
    T.setTable(S, ob, withProps(s, { rows: ps ? s.rows.filter(function (r) { return ps.of(r) !== from; }) : [] }));
    T.setTable(S, to, withProps(t, { rows: t.rows.concat(move) }));
  };
  // Доказывает ли CHECK таблицы, что все её строки попадут в секцию: пробуем значения вокруг всех границ
  function proves(S, t, pt, dest) {
    var i = T.colIndex(t, pt.col), f = pt.func, k = f.type.kind, ck = (t.checks || []).filter(function (c) { return !c.disabled && !c.untrusted && T.usesCol(c.text, pt.col); });
    if (!f.values.length) return true;
    var fns = []; ck.forEach(function (c) { X.flattenAnd(c.expr, []).forEach(function (e) { fns.push(X.cond(e, T.tableCtx(S, t)).fn); }); });
    function passes(v) { var r = t.columns.map(function () { return null; }); r[i] = v; return fns.every(function (fn) { try { return fn({ row: r, parent: null }) !== false; } catch (e) { return true; } }); }
    var probe = []; f.values.forEach(function (b) { if (b === null) return; probe.push(b); if (typeof b === 'number') { var d = k === 'date' ? 86400000 : k === 'datetime' || k === 'time' ? 1 : k === 'int' ? 1 : Math.pow(10, -(f.type.s || 6)); probe.push(b - d, b + d, b - 1e6 * d, b + 1e6 * d); } else probe.push(b + ' ', b + 'я', ''); });
    if (T.isNullable(t, i)) probe.push(null);
    return probe.every(function (v) { return partOf(f, v) === dest && v !== null || !passes(v) || (v === null && dest === 1); });
  }

  /* ---------------- Служебные представления ---------------- */
  var V = T.sysView;
  function funcs(db) { var m = cat(db).pfuncs; return Object.keys(m).map(function (k) { return m[k]; }); }
  function schemes(db) { var m = cat(db).pschemes; return Object.keys(m).map(function (k) { return m[k]; }); }
  // Файловые группы базы ведёт tsql-admin.js (props.fgs); без него подходит любое имя из схемы секционирования
  function made(db) { return (T.objs(db).props || {}).fgs || [{ id: 1, name: 'PRIMARY', def: true }]; }
  function groups(db) {
    var g = made(db).slice(), top = Math.max.apply(null, g.map(function (x) { return x.id; }));
    schemes(db).forEach(function (s) { s.fgs.concat(s.next || []).forEach(function (x) { if (!g.some(function (y) { return same(x, y.name); })) g.push({ id: ++top, name: x }); }); }); return g;
  }
  function groupId(db, name) { var g = groups(db).filter(function (x) { return same(x.name, name); })[0]; return g ? g.id : 1; }
  // Где лежит индекс: номер схемы секционирования или файловой группы
  T.spaceOf = function (db, t, ix) {
    var on = ix.src && ix.src.on, s = cat(db).pschemes, own = on ? s[low(on)] : t.partition ? s[low(t.partition.scheme)] : null;
    return own ? own.id : groupId(db, on || t.filegroup || 'PRIMARY');
  };
  // Файловая группа каждой секции индекса
  T.partitionSpaces = function (db, t, ix) {
    var on = ix.src && ix.src.on, s = cat(db).pschemes[low(on || (t.partition && t.partition.scheme) || '')];
    return s ? s.fgs.map(function (g) { return groupId(db, g); }) : [groupId(db, on || t.filegroup || 'PRIMARY')];
  };
  V('sys', 'partition_functions', 'name, function_id i, type c2, type_desc, fanout i, boundary_value_on_right b, is_system b, create_date d, modify_date d', function (db) { return funcs(db).map(function (f) { return [f.name, f.id, 'R ', 'RANGE', f.values.length + 1, f.right ? 1 : 0, 0, f.created, f.modified]; }); });
  V('sys', 'partition_range_values', 'function_id i, boundary_id i, parameter_id i, value', function (db) { var o = []; funcs(db).forEach(function (f) { f.values.forEach(function (v, i) { o.push([f.id, i + 1, 1, v === null ? null : show(v, f)]); }); }); return o; });
  V('sys', 'partition_parameters', 'function_id i, parameter_id i, system_type_id t, max_length s, precision t, scale t', function (db) { return funcs(db).map(function (f) { var d = T.declaredType({ type: f.type, decl: f.decl }); return [f.id, 1, T.TYPE_ID[d.name] || 0, d.bytes, d.sysPrec, d.sysScale]; }); });
  V('sys', 'partition_schemes', 'name, data_space_id i, type c2, type_desc, is_default b, is_system b, function_id i', function (db) { var O = cat(db); return schemes(db).map(function (s) { return [s.name, s.id, 'PS', 'PARTITION_SCHEME', 0, 0, O.pfuncs[s.func] ? O.pfuncs[s.func].id : null]; }); });
  V('sys', 'destination_data_spaces', 'partition_scheme_id i, destination_id i, data_space_id i', function (db) { var o = []; schemes(db).forEach(function (s) { s.fgs.forEach(function (g, i) { o.push([s.id, i + 1, groupId(db, g)]); }); if (s.next) o.push([s.id, s.fgs.length + 1, groupId(db, s.next)]); }); return o; });
  V('sys', 'data_spaces', 'name, data_space_id i, type c2, type_desc, is_default b, is_system b', function (db) { return groups(db).map(function (g) { return [g.name, g.id, 'FG', 'ROWS_FILEGROUP', g.def ? 1 : 0, 0]; }).concat(schemes(db).map(function (s) { return [s.name, s.id, 'PS', 'PARTITION_SCHEME', 0, 0]; })); });
  (T.diffHooks = T.diffHooks || []).push(function (A, B, out) {
    [['pfuncs', 'partfunc'], ['pschemes', 'partscheme']].forEach(function (x) {
      var a = A[x[0]] || {}, b = B[x[0]] || {};
      Object.keys(b).forEach(function (k) { if (a[k] !== b[k]) out.push({ kind: x[1], name: b[k].name, state: a[k] ? 'changed' : 'new' }); }); Object.keys(a).forEach(function (k) { if (!b[k]) out.push({ kind: x[1], name: a[k].name, state: 'dropped' }); });
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
