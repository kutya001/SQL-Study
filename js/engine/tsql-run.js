/* ============================================================
   Учебный движок T-SQL. Часть 7: сеанс и ход выполнения
   Сеанс (T.newSession): db — текущая база, dbs — все базы, home — база, которую можно менять, vars — переменные пакета или процедуры,
     temps — #таблицы, write — разрешены ли изменения, tran — открытая транзакция, frame — текущая процедура или функция,
     curErr — ошибка блока CATCH, out — куда складываются результаты и сообщения.
   Здесь: снимки и откат, поиск объектов, блоки IF / WHILE / TRY, переменные, SELECT, транзакции, курсоры, T.execute.
   Изменение строк — tsql-dml.js, создание объектов и вызов процедур — tsql-ddl.js.
   ============================================================ */
(function (G) {
  'use strict';
  var T = G.TSQL, err = T.err, TY = T.TY, convert = T.convert, X = T._x, RUN = T._run, copy = T.copyObj;
  var Scope = X.Scope, val = X.val, cond = X.cond, Env = X.Env;
  var ROOT = { row: [], parent: null };
  function low(s) { return String(s == null ? '' : s).toLowerCase(); }
  function up(s) { return String(s == null ? '' : s).toUpperCase(); }
  function hint(e, text) { e.hintText = text; return e; }
  function same(a, b) { return low(a) === low(b); }

  /* ================= Сеанс ================= */
  var newSession = T.newSession;
  function noTran() { return { count: 0, base: null, saves: {}, doomed: false }; }
  T.newSession = function (db, opts) {
    var s = newSession(db, opts);
    if (db && db.name) s.dbs[low(db.name)] = db;   // копия базы важнее одноимённого оригинала из списка
    s.tran = noTran(); s.frame = { proc: null }; s.nest = 0; s.tryDepth = 0; s.curErr = null; s.lastErr = 0; s.cursors = {}; s.fetchStatus = 0;
    s.identity = null; s.own = {}; s.trigStack = []; s.context = {}; s.pending = []; s.errors = [];
    s.out = { results: [], messages: [], log: [] };
    return s;
  };
  // Базы, которые сеанс уже может менять: своя и те, что скопированы при первом изменении
  function owned(S) {
    var l = [];
    Object.keys(S.dbs).forEach(function (k) { var d = S.dbs[k]; if ((S.own[k] || d === S.home) && l.indexOf(d) < 0) l.push(d); });
    if (S.home && l.indexOf(S.home) < 0) l.push(S.home);
    return l;
  }
  // Можно ли менять объект; чужая база при первой правке копируется, чтобы не задеть общие данные
  function needWrite(S, ob) {
    if (ob.kind !== 'base' && ob.kind !== 'db') return ob;
    var db = ob.db, k = low(db.name);
    if (!S.write) {
      var e = err(3906, 'Не удалось обновить базу данных "' + (db.name || '') + '", так как она доступна только для чтения.');
      e.forbidden = true;
      throw hint(e, 'Здесь нужен запрос, который читает данные (SELECT). Менять таблицы можно в песочнице и в заданиях на изменение данных: там всё происходит на копии базы.');
    }
    if (db.readonly) throw hint(err(3906, 'Не удалось обновить базу данных "' + db.name + '", так как она доступна только для чтения.'), 'Запись в эту базу закрыта: SET READ_ONLY, моментальный снимок или RESTORE … WITH STANDBY. Вернуть запись: ALTER DATABASE ' + db.name + ' SET READ_WRITE;');
    if (db !== S.home && !S.own[k] && S.dbs[k] === db) {
      var c = T.cloneDb(db); S.dbs[k] = c; S.own[k] = true; if (S.db === db) S.db = c; ob.db = c; if (ob.key && c.tables[ob.key]) ob.table = c.tables[ob.key];
      if (S.tran.count) { S.tran.base.push(T.snapshot(c)); Object.keys(S.tran.saves).forEach(function (n) { S.tran.saves[n].push(T.snapshot(c)); }); }
    }
    if (S.tran.doomed) throw err(3930, 'Текущая транзакция не может быть зафиксирована и не поддерживает операции, вносящие записи в журнал. Выполните откат транзакции.');
    S.changed = true; return ob;
  }
  T.needWrite = needWrite;
  function snapAll(S) { var l = owned(S).map(T.snapshot); l.temps = copy(S.temps); l.names = copy(S.dbs); if (T.snapServer) l.server = T.snapServer(S); return l; }
  function restoreAll(S, l) {
    l.forEach(T.restoreSnap); S.temps = copy(l.temps); if (T.restoreServer) T.restoreServer(S, l.server);   // логины, задания…
    // CREATE DATABASE внутри отменённой команды
    Object.keys(S.dbs).forEach(function (k) { if (!l.names[k]) delete S.dbs[k]; });
  }
  // Команда выполняется целиком или никак
  function atomic(S, fn) { var s = snapAll(S); try { return fn(); } catch (e) { if (!e.tranGone) restoreAll(S, s); throw e; } }
  T.atomic = atomic;

  /* ================= Вывод ================= */
  function say(S, text) { S.out.messages.push(text); S.out.log.push({ msg: text }); }
  function rowsMsg(S, n) { S.rowcount = n; if (!S.settings.nocount) say(S, '(затронуто строк: ' + n + ')'); }
  // cols: [{ name, type }], rows — исходные значения
  function put(S, cols, rows, ordered) {
    var types = cols.map(function (c) { return c.type; });
    S.out.results.push({
      columns: cols.map(function (c) { return c.name || X.NONAME; }), types: types.map(T.typeFull), kinds: types.map(function (t) { return t.kind; }),
      rows: rows.map(function (r) { return r.map(function (v, j) { return T.display(v, types[j]); }); }), raw: rows, ordered: !!ordered, cols: cols
    });
    S.out.log.push({ result: S.out.results.length - 1 });
  }
  T.say = say; T.putResult = put; T.rowsMsg = rowsMsg;

  /* ================= Поиск объектов ================= */
  T.sysDb = function (S, name) { return S.dbs[low(name)] || (S.db && same(S.db.name, name) ? S.db : null); };
  function dbOf(parts, S, line) {
    if (parts.length < 3 || !parts[parts.length - 3]) return S.db;
    if (parts.length > 3 && !(T.linkedServer && T.linkedServer(S, parts, line))) throw hint(err(7202, 'Не удалось найти сервер "' + parts[0] + '" в sys.servers. Проверьте, указано ли верное имя сервера.', line), 'Имя из четырёх частей — это таблица на другом (связанном) сервере. В учебном курсе сервер один.');
    var n = parts[parts.length - 3], d = T.sysDb(S, n);
    if (!d) throw hint(err(208, 'Недопустимое имя объекта "' + parts.join('.') + '".', line), 'Базы данных «' + n + '» нет. Доступные базы: ' + X.dbNames(S).join(', ') + '. Подключить другие учебные базы можно в разделе «Базы».');
    return d;
  }
  T.defaultSchema = function (S) { return S.user && S.user.schema || 'dbo'; };
  function schemaOf(parts, S) { return parts.length > 1 ? parts[parts.length - 2] || 'dbo' : T.defaultSchema(S); }
  // Процедура, функция, триггер или представление по имени: { m, db } или null
  function findMod(S, parts, kind, line) {
    var db = dbOf(parts, S, line), O = T.objs(db), n = parts[parts.length - 1], k = T.objKey(schemaOf(parts, S), n), o = O.mods[k] || (parts.length === 1 ? O.mods['dbo.' + low(n)] : null);
    if (!o && O.syns[k]) return findMod(S, O.syns[k].target, kind, line);
    return o && (!kind || o.kind === kind) ? { m: o, db: db } : null;
  }
  T.findMod = findMod;
  // Что стоит за именем во FROM: { kind: 'var'|'temp'|'pseudo'|'sys'|'base'|'view', table | view | sys, db, key, schema, name }
  T.findSource = function (node, S) {
    var parts = node.parts, name = node.name, l = low(name), line = node.line, ob;
    if (l[0] === '@') {
      var v = S.vars[l]; if (!v || !v.table) throw err(1087, 'Необходимо объявить табличную переменную "' + name + '".', line);
      return { kind: 'var', table: v.table, tvar: v, key: l };
    }
    if (l[0] === '#') {
      if (S.temps[l]) return { kind: 'temp', table: S.temps[l], key: l };
      var te = err(208, 'Недопустимое имя объекта "' + name + '".', line); te.suggest = X.suggest(name, Object.keys(S.temps).map(function (k) { return S.temps[k].name; }));
      throw hint(te, 'Временная таблица существует только в пределах одного запуска. Запустите целиком скрипт, где есть и SELECT ... INTO ' + name + ', и чтение из неё.');
    }
    if (parts.length === 1 && S.pseudo && S.pseudo[l]) return { kind: 'pseudo', table: S.pseudo[l] };
    var schema = schemaOf(parts, S), sl = low(schema), dbn = parts.length >= 3 ? low(parts[parts.length - 3]) : '', SV = T.SYSVIEWS;
    if (!dbn && S.db) dbn = low(S.db.name);
    if (parts.length >= 2 || SV[dbn + '.' + sl]) {
      var own = SV[dbn + '.' + sl], group = own && own[l] ? own : parts.length >= 2 ? SV[sl] : null;
      if (group && group[l]) {
        var sd = group === own ? S.db : dbOf(parts, S, line);
        if (T.checkPerm) T.checkPerm(S, 'VIEW', { kind: 'sys', schema: schema, name: name, db: sd }, line);
        return { kind: 'sys', sys: group[l], db: sd };
      }
      if (group && !own) throw hint(err(208, 'Недопустимое имя объекта "' + parts.join('.') + '".', line), 'В учебном движке есть, например: ' + Object.keys(group).slice(0, 14).map(function (k) { return schema + '.' + group[k].name; }).join(', ') + '. Полный список — в справочнике.');
    }
    var db = dbOf(parts, S, line), key = T.tableKey(schema, name), tb = db.tables[key];
    if (!tb && parts.length === 1 && sl !== 'dbo') { key = l; tb = db.tables[key]; }
    if (tb) { ob = { kind: 'base', table: tb, db: db, key: key, schema: T.tableSchema(tb), name: tb.name }; if (T.checkPerm && !node.noperm) T.checkPerm(S, 'SELECT', ob, line); return ob; }
    var O = T.objs(db), ok = T.objKey(schema, name), m = O.mods[ok] || (parts.length === 1 ? O.mods['dbo.' + l] : null);
    if (m && m.kind === 'view') { ob = { kind: 'view', view: m, db: db, schema: m.schema, name: m.name }; if (T.checkPerm && !node.noperm) T.checkPerm(S, 'SELECT', ob, line); return ob; }
    if (O.syns[ok]) { var n2 = copy(node); n2.parts = O.syns[ok].target; n2.name = n2.parts[n2.parts.length - 1]; return T.findSource(n2, S); }
    var e = err(208, 'Недопустимое имя объекта "' + parts.join('.') + '".', line);
    if (m) throw hint(e, '«' + m.name + '» — это ' + { proc: 'процедура, её вызывают командой EXEC ' + m.name, func: 'функция, после имени нужны скобки: ' + m.schema + '.' + m.name + '(…)', trigger: 'триггер, он срабатывает сам' }[m.kind] + '.');
    e.suggest = X.suggest(name, Object.keys(db.tables).map(function (k) { return db.tables[k].name; }).concat(T.sysMods(db, 'view').map(function (x) { return x.name; }), Object.keys(S.temps).map(function (k) { return S.temps[k].name; })));
    var inSchema = Object.keys(db.tables).map(function (k) { return db.tables[k]; }).filter(function (t) { return low(t.name) === l && low(T.tableSchema(t)) !== sl; }).map(function (t) { return T.tableSchema(t) + '.' + t.name; });
    if (inSchema.length) e.hintText = 'Таблица с таким именем лежит в другой схеме. Укажите схему: ' + inSchema.join(' или ') + '.';
    var other = Object.keys(S.dbs).filter(function (k) { return S.dbs[k] !== db && S.dbs[k].tables[l]; }).map(function (k) { return S.dbs[k].name; });
    if (other.length) e.hintText = 'Таблица ' + name + ' есть в базе ' + other.join(', ') + ', а сейчас выбрана база ' + (db.name || '') + '. Переключите базу (USE ' + other[0] + ';) или укажите полное имя: ' + other[0] + '.dbo.' + name + '.';
    if (parts.length === 1 && (l === 'tables' || l === 'columns')) e.hintText = 'Служебный список пишут вместе с именем схемы: INFORMATION_SCHEMA.' + up(l) + '.';
    throw e;
  };

  /* ================= Кадр: тело процедуры, функции, триггера, динамический SQL ================= */
  function withFrame(S, frame, vars, fn) {
    if (S.nest >= 32) throw hint(err(217, 'Превышен максимальный уровень вложенности хранимых процедур, функций, триггеров или представлений (32).'), 'Процедура или триггер вызывает сам себя без остановки. Проверьте условие выхода.');
    var o = { frame: S.frame, vars: S.vars, settings: S.settings, pseudo: S.pseudo, cols: S.trigCols, db: S.db }, temps = Object.keys(S.temps), lvl = S.nest + 1;
    S.frame = frame; S.vars = vars; S.settings = copy(S.settings); S.pseudo = frame.pseudo || null; S.trigCols = frame.cols || null; S.nest++;
    if (frame.db) S.db = frame.db;
    try { return fn(); }
    finally {
      // #таблица, созданная внутри, исчезает вместе с процедурой
      Object.keys(S.temps).forEach(function (k) { if (temps.indexOf(k) < 0 && k.slice(0, 2) !== '##') delete S.temps[k]; });
      // а если внутри создали #таблицу с тем же именем, что и снаружи, — снова видна внешняя
      Object.keys(frame.shadow || {}).forEach(function (k) { if (!S.temps[k] || S.temps[k].lvl === lvl) S.temps[k] = frame.shadow[k]; });
      S.frame = o.frame; S.vars = o.vars; S.settings = o.settings; S.pseudo = o.pseudo; S.trigCols = o.cols; S.nest--;
      S.db = frame.db ? (T.sysDb(S, o.db.name) || o.db) : S.db;
    }
  }
  T.withFrame = withFrame;
  // Новая #таблица. Имя занято, только если такая уже создана на этом же уровне: процедура может создать свою, внешняя на время скрывается
  T.tempFree = function (S, name, line) { var t = S.temps[low(name)]; if (t && (name.slice(0, 2) === '##' || (t.lvl || 0) === S.nest)) throw hint(err(2714, 'В базе данных уже существует объект с именем "' + name + '".', line), 'Временная таблица живёт до конца сеанса. Удалите старую: DROP TABLE IF EXISTS ' + name + ';'); };
  T.putTemp = function (S, key, t) {
    if (S.nest) t.lvl = S.nest; var old = S.temps[key];
    if (old) { S.frame.shadow = S.frame.shadow || {}; if (!S.frame.shadow[key]) S.frame.shadow[key] = old; }
    S.temps[key] = t;
  };
  T.dropTemp = function (S, key) { var sh = S.frame.shadow, own = S.temps[key].lvl === S.nest; delete S.temps[key]; if (own && sh && sh[key]) { S.temps[key] = sh[key]; delete sh[key]; } };
  // Встроенный тип, пользовательский тип или табличный тип: { type, decl } | { table }
  function resolveType(dt, S, line) {
    if (!dt.user) return { type: dt, decl: dt.decl };
    var p = dt.user.parts, y = T.objs(dbOf(p, S, line)).types[T.objKey(p.length > 1 ? p[p.length - 2] : 'dbo', p[p.length - 1])];
    if (!y) throw hint(err(2715, 'Не удалось найти тип данных ' + p.join('.') + '.', line || dt.line), 'Такого типа нет. Частые типы: int, decimal(18,2), nvarchar(50), date, datetime2, bit.');
    if (dt.sized) throw err(2716, 'Нельзя указать ширину столбца для типа данных ' + p.join('.') + '.', line || dt.line);
    return y.table ? { table: y } : { type: y.type, decl: y.decl, alias: y.name, notNull: y.notNull };
  }
  function evalIn(S, expr) { return X.evalStandalone(expr, S); }
  function toType(S, r, type) {
    var f = r.type.kind;      // xml, varbinary и другие особые типы сами в чужой тип не превращаются (ошибки 206 и 257)
    if (f !== type.kind && f !== 'null' && (T.xkinds[f] || T.xkinds[type.kind]) && !T.implicitOk(r.type, type)) throw err(206, 'Конфликт типов операндов: ' + T.typeName(r.type) + ' несовместим с ' + T.typeName(type));
    return r.value === null ? null : convert(r.value, r.type.kind === 'null' ? type : r.type, type, { settings: S.settings });
  }
  T.resolveType = resolveType; T.evalIn = evalIn; T.toType = toType;

  /* ================= Блоки ================= */
  // Ошибки, после которых прерывается только команда, а пакет идёт дальше (без TRY и XACT_ABORT)
  var CONT = {};
  [547, 2627, 2601, 515, 8134, 2628, 8152, 544, 545, 8102, 271, 550, 512, 8115, 220, 232, 234, 1505, 2714, 3701, 3726, 3728, 4712, 2812, 201, 203, 8144, 8145, 8146, 8178, 15225, 4902, 4924, 5074, 229, 230, 262, 15151, 334, 266, 8672, 911,
    1761, 1767, 1769, 1776, 1778, 1779, 1785, 3728, 1913, 1902, 4901, 3902, 3903, 916, 5011, 15410, 15404, 15023, 15025].forEach(function (n) { CONT[n] = 1; });
  T.keepsBatch = function (list) { list.forEach(function (n) { CONT[n] = 1; }); };   // другие файлы движка добавляют сюда свои номера
  var DOOM = { 244: 1, 248: 1, 8169: 1, 235: 1, 245: 1, 241: 1, 242: 1, 8114: 1, 1205: 1, 3930: 1 };          // после них транзакцию можно только откатить
  var UNCATCH = { 207: 1, 208: 1, 4104: 1, 209: 1 };                          // имя не найдено: CATCH того же блока не срабатывает
  var CONTROL = { block: 1, 'if': 1, 'while': 1, 'try': 1, label: 1 };
  var KEEP = { block: 1, 'if': 1, 'while': 1, 'try': 1, print: 1, declare: 1, raiserror: 1, 'throw': 1, label: 1 };   // не сбрасывают @@ERROR
  function note(S, e, line) { e = X.wrapErr(e); if (!e.line) e.line = line || null; if (!e.proc && S.frame.proc) e.proc = S.frame.proc; return e; }
  function report(S, e) { if (e.reported) return; e.reported = true; S.errors.push(e); S.out.log.push({ error: e }); }
  T.reportError = function (S, e, line) { report(S, note(S, e, line)); };
  function step(st, S) {
    X.tick(S);
    if (S.settings.noexec && !(st.type === 'setopt' && st.opt === 'NOEXEC')) return null;     // SET NOEXEC ON: команды проверяются, но не выполняются
    if (!CONTROL[st.type]) S.warned = null;
    try {
      var r = RUN[st.type]; if (!r) throw err(102, 'Команда «' + up(st.type) + '» в учебном движке не выполняется.', st.line);
      var sig = S.watch ? S.watch(st, S, r) : r(st, S);   // S.watch — план запроса, SET STATISTICS и SHOWPLAN (tsql-plan.js)
      if (!KEEP[st.type]) S.lastErr = 0;
      return sig;
    } catch (e0) {
      var e = note(S, e0, st.line);
      if (S.settings.xactAbort && !e.soft) e.doom = true;   // параметр мог быть включён внутри процедуры, а ловить ошибку будут снаружи
      if (CONTROL[st.type]) throw e;
      S.lastErr = e.number; if (e.depth === undefined) e.depth = S.nest;
      if (S.tryDepth || e.batch || !(CONT[e.number] || e.soft) || (S.settings.xactAbort && !e.soft)) throw e;
      report(S, e); S.rowcount = 0; return null;
    }
  }
  function block(list, S) {
    for (var i = 0; i < list.length; i++) {
      var sig = step(list[i], S);
      while (sig && sig.goto) {
        var k = -1; for (var j = 0; j < list.length; j++) if (list[j].type === 'label' && list[j].name === sig.goto) k = j;
        if (k < 0) return sig;
        i = k; sig = null;
        if (Date.now() > S.deadline) throw T.stopErr('Скрипт с GOTO выполнялся слишком долго и был остановлен учебным движком.');
      }
      if (sig) return sig;
    }
    return null;
  }
  T.runBlock = block; T.runStep = step;
  RUN.block = function (st, S) { return block(st.body, S); };
  RUN.label = function () { return null; };
  RUN['goto'] = function (st) { return { goto: st.name }; };
  RUN['break'] = function () { return { brk: true }; };
  RUN['continue'] = function () { return { cont: true }; };
  function test(S, n) { return cond(n, { scope: new Scope([], null), mode: 'row', session: S, env: new Env(null, S), clause: 'IF', allowWin: false }).fn(ROOT) === true; }
  RUN['if'] = function (st, S) { return test(S, st.cond) ? step(st.then, S) : st.els ? step(st.els, S) : null; };
  RUN['while'] = function (st, S) {
    var n = 0;
    while (test(S, st.cond)) {
      if (++n % 100 === 0 && Date.now() > S.deadline) throw hint(T.stopErr('Цикл WHILE выполнялся слишком долго и был остановлен учебным движком (повторов: ' + n + ').', st.line), 'Скорее всего, условие цикла никогда не становится ложным. Проверьте, что внутри цикла меняется переменная из условия, например SET @i += 1;');
      var sig = step(st.body, S);
      if (!sig || sig.cont) continue;
      if (sig.brk) break;
      return sig;
    }
    return null;
  };
  RUN['try'] = function (st, S) {
    var td = S.tryDepth, nest = S.nest, sig;
    S.tryDepth++;
    try { sig = block(st.body, S); S.tryDepth = td; return sig; }
    catch (e) {
      S.tryDepth = td;
      if (e.stop || e.internal || (UNCATCH[e.number] && e.depth === nest)) throw e;
      if (S.tran.count && (S.settings.xactAbort || DOOM[e.number] || e.doom)) S.tran.doomed = true;
      var prev = S.curErr; S.curErr = e;
      try { return block(st.handler, S); } finally { S.curErr = prev; }
    }
  };
  RUN['return'] = function (st, S) { return { ret: true, value: st.expr ? evalIn(S, st.expr) : null }; };
  RUN.print = function (st, S) { var r = evalIn(S, st.expr); say(S, r.value === null ? '' : String(convert(r.value, r.type, TY.str(-1, true), { settings: S.settings })).slice(0, 8000)); S.rowcount = 0; };
  RUN.waitfor = function (st, S) {
    var v = String(evalIn(S, st.expr).value), m = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:\.(\d{1,3}))?)?$/.exec(v);
    if (!m) throw err(148, 'Неверный синтаксис временного интервала "' + v + '" в WAITFOR.', st.line);
    var ms = ((+m[1] * 60 + +m[2]) * 60 + +(m[3] || 0)) * 1000 + +((m[4] || '0') + '00').slice(0, 3);
    if (st.kind === 'TIME') { var day = Math.floor(S.now / 86400000) * 86400000; ms = day + ms - S.now; if (ms < 0) ms += 86400000; }
    S.now += ms; S.nowUtc += ms; if (S.tclock) S.tclock += ms;   // учебные часы просто переводятся вперёд, ждать не нужно
  };

  /* ---------- Ошибки, которые вызывает сам скрипт ---------- */
  RUN['throw'] = function (st, S) {
    var x;
    if (!st.num) {
      if (!S.curErr) throw hint(err(10704, 'Чтобы повторно вызвать ошибку, инструкция THROW должна использоваться внутри блока CATCH. Вставьте инструкцию THROW в блок CATCH или добавьте параметры в инструкцию THROW.', st.line), 'THROW без параметров повторяет пойманную ошибку, поэтому работает только в BEGIN CATCH. Свою ошибку вызывают так: THROW 50001, N\'Текст\', 1;');
      var o = S.curErr; x = err(o.number, o.message, o.line, o.level); x.state = o.state; x.proc = o.proc; x.hintText = o.hintText; x.suggest = o.suggest; x.user = o.user; x.depth = -1;
    } else {
      var n = toType(S, evalIn(S, st.num), TY.int()), m = toType(S, evalIn(S, st.msg), TY.str(2048, true)), s = toType(S, evalIn(S, st.state), TY.int());
      if (n < 50000) throw hint(err(35100, 'Номер ошибки ' + n + ' в инструкции THROW выходит за пределы допустимого диапазона. Укажите номер ошибки в допустимом диапазоне от 50000 до 2147483647.', st.line), 'Свои ошибки нумеруют с 50000: меньшие номера заняты самим SQL Server.');
      x = err(n, m === null ? m : m.replace(/%%/g, '%'), st.line); x.state = s; x.user = true;   // «%» в тексте THROW удваивают
    }
    x.batch = true; throw x;   // THROW прерывает весь пакет, если ошибку никто не поймал
  };
  // %s %d %i %u %x %o %%; флаги «-», «0», «+», «#», ширина и точность — числом или звёздочкой из списка аргументов
  function format(text, args) {
    var i = 0, arg = function () { return i < args.length ? args[i++] : null; };
    return String(text).replace(/%([-+0 #]*)(\*|\d+)?(?:\.(\*|\d+))?(?:h|l|I64)?([sdiuxXo%])/g, function (m, f, w, p, k) {
      if (k === '%') return '%';
      if (w === '*') w = arg(); if (p === '*') p = arg();
      var v = arg(), left = f.indexOf('-') >= 0, zero = f.indexOf('0') >= 0 && !left && k !== 's', n;
      if (v === null) v = '(null)';
      else if (k === 's') v = p == null ? String(v) : String(v).slice(0, p);
      else { n = Math.trunc(Number(v)); if (k !== 'd' && k !== 'i' && n < 0) n += 4294967296; v = k === 'o' ? n.toString(8) : k === 'x' || k === 'X' ? (f.indexOf('#') >= 0 ? '0x' : '') + n.toString(16) : (f.indexOf('+') >= 0 && n >= 0 ? '+' : '') + n; if (k === 'X') v = v.toUpperCase(); }
      while (v.length < (+w || 0)) v = left ? v + ' ' : (zero ? '0' : ' ') + v;
      return v;
    });
  }
  T.formatMsg = format;
  RUN.raiserror = function (st, S) {
    var a = st.args.map(function (x) { return evalIn(S, x); }), sev = a[1].value, num = 50000, text = a[0].value;
    var args = a.slice(3).map(function (x) { return x.value === null ? null : x.type.kind === 'str' ? x.value : convert(x.value, x.type, TY.str(-1)); });
    if (a[0].type.kind === 'int') {
      num = text; text = S.userMessages && S.userMessages[num];
      if (!text) throw err(18054, 'Ошибка ' + num + ', степень серьезности ' + sev + ', состояние ' + a[2].value + ' вызвана, но сообщение с этим номером не найдено в sys.messages.', st.line);
    }
    text = format(text, args);
    if (sev <= 10) { say(S, text); return; }
    var e = err(num, text, st.line, Math.min(25, sev)); e.state = a[2].value; e.user = true; e.soft = true; throw e;   // RAISERROR пакет не прерывает
  };

  /* ================= Переменные и настройки ================= */
  RUN.declare = function (st, S) {
    st.vars.forEach(function (v) {
      var ln = low(v.name), old = S.vars[ln];
      if (old && old.st !== st) throw err(134, 'Имя переменной "' + v.name + '" уже объявлено. Имена переменных должны быть уникальными в пределах пакета запросов.', v.line);
      if (v.cursor) { S.vars[ln] = { name: v.name, isCur: true, cur: null, type: TY.nul(), value: null, st: st }; return; }
      var ty = v.table ? { table: { table: v.table } } : resolveType(v.dtype, S, v.line);
      if (ty.table) { S.vars[ln] = { name: v.name, table: T.makeTable(S, null, v.name, ty.table.table, v.line), st: st }; return; }
      S.vars[ln] = { type: ty.type, value: v.init ? toType(S, evalIn(S, v.init), ty.type) : old ? old.value : null, name: v.name, st: st };
    });
  };
  RUN.set = function (st, S) {
    var v = S.vars[low(st.name)];
    if (!v || v.table) throw err(137, 'Необходимо объявить скалярную переменную "' + st.name + '".', st.line);
    if (v.isCur) { v.cur = curGet(S, st.expr.type === 'var' ? st.expr.name : st.expr.type === 'col' ? st.expr.parts[0] : '', st.line); return; }     // SET @c = Курсор
    v.value = toType(S, evalIn(S, st.expr), v.type);
  };
  RUN.setopt = function (st, S) {
    var s = S.settings, v = st.value;
    (st.more || []).forEach(function (o) { RUN.setopt({ opt: o, value: v, line: st.line }, S); });
    switch (st.opt) {
      case 'LANGUAGE':
        if (/^(russian|русский)$/i.test(v)) { s.language = 'russian'; s.datefirst = 1; s.dateformat = 'dmy'; say(S, 'Параметр языка изменен на Русский.'); }
        else if (/^(us_english|english)$/i.test(v)) { s.language = 'us_english'; s.datefirst = 7; s.dateformat = 'mdy'; say(S, 'Changed language setting to us_english.'); }
        else throw err(2737, '"' + v + '" не является официальным названием языка. В учебном движке доступны: Russian, us_english.', st.line);
        break;
      case 'DATEFIRST': if (v < 1 || v > 7) throw err(1005, 'Значение DATEFIRST должно быть от 1 до 7.', st.line); s.datefirst = v; break;
      case 'DATEFORMAT': if (['mdy', 'dmy', 'ymd', 'ydm', 'myd', 'dym'].indexOf(v) < 0) throw err(1005, 'Недопустимый параметр DATEFORMAT.', st.line); s.dateformat = v; break;
      case 'NOCOUNT': s.nocount = v; break;
      case 'XACT_ABORT': s.xactAbort = v; break;
      case 'IMPLICIT_TRANSACTIONS': s.implicit = v; break;
      case 'ISOLATION': s.isolation = v; break;
      case 'ROWCOUNT': { // не больше стольких строк в каждой следующей команде; 0 — без ограничения
        var rc = toType(S, evalIn(S, v), TY.int('bigint')); if (rc === null || rc < 0) throw err(1003, 'Недопустимое значение SET ROWCOUNT.', st.line); s.rowlimit = rc; break;
      }
      case 'CONTEXT_INFO': { // 128 байт, которые видит весь сеанс, в том числе триггеры
        var ci = evalIn(S, v); if (ci.value === null) throw err(8176, 'Значение NULL для SET CONTEXT_INFO недопустимо.', st.line);
        S.contextInfo = toType(S, ci, T.TY.binary(128, true)); break;
      }
      case 'STATISTICS': s.stats = copy(s.stats || {}); st.kinds.forEach(function (k) { s.stats[k] = v; }); break;
      case 'IDENTITY_INSERT':
        var ob = T.findSource(st.table, S), key = ob.kind + ':' + ob.key;
        if (!ob.table || !ob.table.columns.some(function (c) { return c.ident; })) throw err(8106, 'Таблица "' + st.table.name + '" не имеет свойства идентификатора. Невозможно выполнить операцию SET.', st.line);
        if (v && s.identityInsert && s.identityInsert !== key) throw err(8107, 'Параметр IDENTITY_INSERT уже включен для другой таблицы. Невозможно выполнить операцию SET для таблицы "' + st.table.name + '".', st.line);
        if (v) s.identityInsert = key; else if (s.identityInsert === key) s.identityInsert = null;
        break;
      default: s[low(st.opt)] = v;
    }
  };
  T.limitRows = function (S, rows) { var n = S.settings.rowlimit; return n && rows.length > n ? rows.slice(0, n) : rows; };
  // Уровень SNAPSHOT должен быть разрешён в базе
  T.snapshotCheck = function (S, db, line) {
    if (S.settings.isolation !== 'SNAPSHOT' || S.snapOk || !db || /^(master|msdb|tempdb)$/i.test(db.name) || (T.objs(db).props || {})['o:ALLOW_SNAPSHOT_ISOLATION']) return;
    throw hint(err(3952, 'Транзакция с изоляцией моментального снимка завершилась неуспешно при обращении к базе данных "' + db.name + '", так как моментальная изоляция в этой базе данных не разрешена. Используйте инструкцию ALTER DATABASE, чтобы разрешить моментальную изоляцию.', line), 'Разрешите её один раз: ALTER DATABASE ' + db.name + ' SET ALLOW_SNAPSHOT_ISOLATION ON;');
  };
  RUN.use = function (st, S) {
    var d = T.sysDb(S, st.name);
    if (!d) throw hint(err(911, 'База данных "' + st.name + '" не существует. Проверьте правильность имени.', st.line), 'Доступные базы: ' + X.dbNames(S).join(', ') + '. Другие учебные базы подключаются в разделе «Базы».');
    if (T.checkPerm) T.checkPerm(S, 'CONNECT', { kind: 'db', db: d, name: d.name }, st.line);
    S.db = d; S.useDb = d.name; if (T.onUse) T.onUse(S);
  };

  /* ================= SELECT ================= */
  RUN.select = function (st, S) {
    var isTrace = S.traceSt === st, plan = X.compileQuery(st.query, new Env(null, S), null, { stmt: st, traceTop: isTrace }), trace = isTrace ? [] : null;
    var rows = plan.run({ row: [], parent: null }, trace);
    if (trace) S.trace = trace;
    rows = T.limitRows(S, rows); S.rowcount = rows.length;
    if (T.onQuery) T.onQuery(S, st, rows.length);
    if (plan.assigns && plan.assigns.length) { S.rowcount = plan.assigned || 0; return; }
    if (T.maskOut) rows = T.maskOut(plan.cols, rows);
    if (plan.into) return selectInto(S, st, plan, rows);
    var cols = plan.cols;
    if (st.query.forJson || st.query.forXml) { var fx = T.formatFor(st.query, cols, rows, S); cols = fx.cols; rows = fx.rows; }
    put(S, cols, rows, !!st.query.orderBy); rowsMsg(S, rows.length);
  };
  function selectInto(S, st, plan, rows) {
    var nm = plan.into, l = low(nm.name), seen = {}, ob;
    if (l[0] === '#') { T.tempFree(S, nm.name, st.line); ob = { kind: 'temp', key: l }; }
    else { if (T.checkPerm) T.checkPerm(S, 'CREATE TABLE', { kind: 'db', db: S.db }, st.line); ob = T.newObject(S, nm, st.line); }
    var cols = plan.cols.map(function (c, ci) {
      if (!c.name) throw err(1038, 'Имя объекта или столбца пропущено или пусто. Для инструкций SELECT INTO убедитесь, что у каждого столбца есть имя (столбец ' + (ci + 1) + ').', st.line);
      if (seen[low(c.name)]) throw err(2705, 'Имена столбцов в каждой таблице должны быть уникальными. Имя столбца "' + c.name + '" в таблице "' + nm.name + '" указано более одного раза.', st.line);
      seen[low(c.name)] = 1; var nc = { name: c.name, type: c.type, decl: c.type.decl }; if (c.type.coll) nc.collate = c.type.coll;
      if (c.ident) { nc.ident = { seed: c.ident.seed, inc: c.ident.inc }; nc.notNull = true; rows.forEach(function (r, i) { r[ci] = c.ident.seed + i * c.ident.inc; }); }     // IDENTITY(int, 1, 1)
      return nc;
    });
    var own = cols.filter(function (c) { return c.ident; })[0], last = own && rows.length ? own.ident.seed + (rows.length - 1) * own.ident.inc : null;
    if (cols.filter(function (c) { return c.ident; }).length > 1) throw err(8108, 'Не удалось добавить столбец идентификаторов с помощью инструкции SELECT INTO в таблицу "' + nm.name + '", в которой уже есть столбец "' + own.name + '", наследующий свойство идентификатора.', st.line);
    var t = { name: nm.name, schema: ob.schema, columns: cols, rows: rows };
    if (ob.kind === 'base') {
      t.id = T.newId(ob.db); t.created = t.modified = S.now;
      // свойства столбцов единственной таблицы-источника переходят в новую: NOT NULL и IDENTITY (а ключи и индексы — нет)
      var core = st.query.body, f = core && core.from && core.from.length === 1 && core.from[0], src = null;
      if (f && f.type === 'table') try { src = T.findSource(f, S).table; } catch (e) { }
      cols.forEach(function (c) { if (c.ident) return; var i = src ? T.colIndex(src, c.name) : -1; c.notNull = i >= 0 && !T.isNullable(src, i); if (i >= 0) { c.type = src.columns[i].type; c.decl = src.columns[i].decl; if (src.columns[i].ident && !own) { c.ident = src.columns[i].ident; t.ident = { last: src.ident.last }; } } });
    }
    if (own) t.ident = { last: last };
    if (ob.kind === 'temp') T.putTemp(S, l, t); else T.setTable(S, ob, t); rowsMsg(S, rows.length);
  }

  /* ================= Транзакции ================= */
  function begin(S) { if (!S.tran.count) { S.tran = noTran(); S.tran.count = 1; S.tran.base = snapAll(S); } else S.tran.count++; }
  T.beginTran = begin; T.endTran = function (S, back) { if (back) restoreAll(S, S.tran.base); S.tran = noTran(); }; T.snapAll = snapAll; T.restoreAll = restoreAll;
  function tname(S, n) { return n && n.v ? String(S.vars[low(n.v)] ? S.vars[low(n.v)].value : '') : n; }
  RUN.begintran = function (st, S) { begin(S); if (S.tran.count === 1) S.tran.name = tname(S, st.name); };
  RUN.commit = function (st, S) {
    if (!S.tran.count) throw hint(err(3902, 'Запрос COMMIT TRANSACTION не имеет соответствующей инструкции BEGIN TRANSACTION.', st.line), 'Открытой транзакции нет: её уже завершили или не начинали. Проверьте @@TRANCOUNT.');
    if (S.tran.doomed) throw err(3930, 'Текущая транзакция не может быть зафиксирована и не поддерживает операции, вносящие записи в журнал. Выполните откат транзакции.', st.line);
    if (--S.tran.count === 0) S.tran = noTran();
  };
  RUN.rollback = function (st, S) {
    if (!S.tran.count) throw hint(err(3903, 'Запрос ROLLBACK TRANSACTION не имеет соответствующей инструкции BEGIN TRANSACTION.', st.line), 'Откатывать нечего: открытой транзакции нет.');
    var n = tname(S, st.name);
    if (n && !same(n, S.tran.name)) {
      var sv = S.tran.saves[low(n)]; if (!sv) throw err(6401, 'Не удается выполнить откат ' + n + '. Не найдена транзакция или точка сохранения с таким именем.', st.line);
      restoreAll(S, sv); return;
    }
    T.endTran(S, true);
  };
  RUN.savetran = function (st, S) { if (!S.tran.count) throw err(628, 'Не удалось выполнить SAVE TRANSACTION, так как нет активной транзакции.', st.line); S.tran.saves[low(tname(S, st.name))] = snapAll(S); };

  /* ================= Курсоры ================= */
  // Курсор по имени или из переменной: DECLARE @c CURSOR
  function curGet(S, name, line) {
    if (name[0] !== '@') { var g = S.cursors[low(name)]; if (!g) throw err(16916, 'Курсор с именем "' + name + '" не существует.', line); return g; }
    var v = S.vars[low(name)]; if (!v || !v.isCur) throw err(137, 'Необходимо объявить скалярную переменную "' + name + '".', line);
    if (!v.cur) throw hint(err(16950, 'Переменной "' + name + '" в данный момент не назначен курсор.', line), 'Сначала присвойте курсор: SET ' + name + ' = CURSOR FOR SELECT …;'); return v.cur;
  }
  function cursorOf(S, name, line) {
    var c = curGet(S, name, line);
    if (!c.open) throw hint(err(16917, 'Курсор не открыт.', line), 'Порядок работы: DECLARE → OPEN → FETCH … → CLOSE → DEALLOCATE.');
    return c;
  }
  T.cursorOf = cursorOf;
  RUN.cursor = function (st, S) {
    var k = low(st.name), cv = k[0] === '@' ? S.vars[k] : null;
    if (k[0] === '@') { if (!cv || !cv.isCur) throw err(137, 'Необходимо объявить скалярную переменную "' + st.name + '".', st.line); cv.cur = { name: st.name, query: st.query, opts: st.opts, open: false, pos: -1, vars: S.vars }; return; }
    if (S.cursors[k]) throw hint(err(16915, 'Курсор с именем "' + st.name + '" уже существует.', st.line), 'Прошлый курсор не освобождён: в конце нужны CLOSE ' + st.name + '; DEALLOCATE ' + st.name + ';');
    S.cursors[k] = { name: st.name, query: st.query, opts: st.opts, open: false, pos: -1, vars: S.vars };
  };
  RUN.open = function (st, S) {
    var c = curGet(S, st.name, st.line);
    if (c.open) throw err(16905, 'Курсор уже открыт.', st.line);
    var q = c.query, th = null, sv = S.vars;
    // если строка курсора — это строка таблицы, запоминаем её для WHERE CURRENT OF
    if (!q.with) try { S.dmlEv = 'UPDATE'; th = T.queryThrough(q, S, st.name, st.line); } catch (e) { th = null; }
    if (th && th.ob.kind === 'virtual') th = null;
    S.vars = c.vars;
    try { var p = X.compileQuery(th ? th.query : q, new Env(null, S), null, { stmt: st }); c.rows = p.run({ row: [], parent: null }); } finally { S.vars = sv; }
    c.cols = p.cols; c.refs = null;
    if (th) { c.refs = c.rows.map(function (r) { return th.ob.table.rows[r[r.length - 1]]; }); c.rows = c.rows.map(function (r) { return r.slice(0, -1); }); c.cols = c.cols.slice(0, -1); }
    c.open = true; c.pos = -1;
  };
  RUN.fetch = function (st, S) {
    var c = cursorOf(S, st.name, st.line), n = c.rows.length, k = st.n ? evalIn(S, st.n).value : 0;
    if (st.dir !== 'NEXT' && !c.opts.some(function (o) { return /^(SCROLL|STATIC|KEYSET|DYNAMIC)$/.test(o); })) throw hint(err(16911, 'fetch: Тип выборки ' + low(st.dir) + ' не может использоваться с курсорами только вперед.', st.line), 'Чтобы ходить не только вперёд, объявите курсор со словом SCROLL.');
    c.pos = { NEXT: Math.min(n, c.pos + 1), PRIOR: Math.max(-1, c.pos - 1), FIRST: 0, LAST: n - 1, ABSOLUTE: k > 0 ? k - 1 : n + k, RELATIVE: c.pos + k }[st.dir];
    var r = c.rows[c.pos]; S.fetchStatus = r ? 0 : -1; S.rowcount = r ? 1 : 0;
    if (!st.into.length) { put(S, c.cols, r ? [r] : []); return; }
    if (st.into.length !== c.cols.length) throw err(16924, 'Cursorfetch: число переменных, объявленных в списке INTO (' + st.into.length + '), должно совпадать с числом выбранных столбцов (' + c.cols.length + ').', st.line);
    st.into.forEach(function (v, i) {
      var x = S.vars[low(v)]; if (!x) throw err(137, 'Необходимо объявить скалярную переменную "' + v + '".', st.line);
      if (r) x.value = r[i] === null ? null : convert(r[i], c.cols[i].type, x.type, { settings: S.settings });
    });
  };
  RUN.close = function (st, S) { cursorOf(S, st.name, st.line).open = false; };
  RUN.deallocate = function (st, S) { curGet(S, st.name, st.line); if (st.name[0] === '@') S.vars[low(st.name)].cur = null; else delete S.cursors[low(st.name)]; };

  /* ================= Имена столбцов проверяются до выполнения ================= */
  // Сервер сначала компилирует весь пакет: столбца нет у таблицы, которая уже существует, — ошибка 207, и не выполняется ни одна команда.
  // Поэтому после ALTER TABLE … ADD нужен GO. Таблицы, которых ещё нет или которые создаются в этом же пакете, проверяются позже, при выполнении.
  var NAMES = { 207: 1, 209: 1, 4104: 1 }, HOOKS = ['checkPerm', 'onRead', 'guardCols', 'maskRows'];
  // o: { vars — параметры процедуры, pseudo — inserted и deleted в триггере }
  T.bindCheck = function (S, stmts, o) {
    o = o || {};
    var made = {}, was = { vars: S.vars, db: S.db, pseudo: S.pseudo, cols: S.trigCols, changed: S.changed, ev: S.dmlEv }, hooks = HOOKS.map(function (h) { return T[h]; }), stop = false;
    (function find(l) { l.forEach(function (st) {
      if (!st) return; if (st.type === 'createtable') made[low(st.name.name)] = 1;
      if (st.type === 'select' && st.query.body.into) made[low(st.query.body.into.name)] = 1;
      find([].concat(st.type === 'module' ? [] : st.body || [], st.handler || [], st.then || [], st.els || []));
    }); })(stmts);
    // все ли таблицы команды существуют сейчас
    function ready(n, ctes) {
      if (!n || typeof n !== 'object') return true;
      if (Array.isArray(n)) return n.every(function (x) { return ready(x, ctes); });
      if (n.type === 'dmlsrc') return false;
      if (n.with) { ctes = copy(ctes); n.with.forEach(function (w) { ctes[low(w.name)] = 1; }); }
      if ((n.type === 'table' || n === (n.target || {})) && n.parts && !(n.parts.length === 1 && ctes[low(n.name)])) return known(n);
      return Object.keys(n).every(function (k) { return k === '_src' || k === 'src' || !n[k] || typeof n[k] !== 'object' || ready(n[k], ctes); });
    }
    function known(n) { if (made[low(n.name)]) return false; try { var x = copy(n); x.noperm = true; T.findSource(x, S); return true; } catch (e) { return false; } }
    function expr(n) { if (n && ready(n, {})) val(n, { scope: new Scope([], null), mode: 'row', session: S, env: new Env(null, S), clause: 'SET', allowWin: false }); }
    function test(n) { if (n && ready(n, {})) cond(n, { scope: new Scope([], null), mode: 'row', session: S, env: new Env(null, S), clause: 'IF', allowWin: false }); }
    function quiet(fn) { try { fn(); } catch (e) { if (NAMES[e.number]) { if (!e.line) e.line = null; e.depth = S.nest; throw e; } } }     // остальное решится при выполнении
    function each(l) { l.forEach(function (st) { if (!stop && st) one(st); }); }
    function one(st) {
      switch (st.type) {
        case 'block': each(st.body); break;
        case 'try': each(st.body); each(st.handler); break;
        case 'if': quiet(function () { test(st.cond); }); each([st.then, st.els]); break;
        case 'while': quiet(function () { test(st.cond); }); each([st.body]); break;
        case 'use': if (T.sysDb(S, st.name)) S.db = T.sysDb(S, st.name); else stop = true; break;
        case 'declare': st.vars.forEach(function (v) {
          if (v.cursor) { S.vars[low(v.name)] = { name: v.name, isCur: true, type: TY.nul(), value: null }; return; }
          quiet(function () { var ty = v.table ? { table: { table: v.table } } : resolveType(v.dtype, S, v.line); S.vars[low(v.name)] = ty.table ? { name: v.name, table: T.makeTable(S, null, v.name, ty.table.table, v.line) } : { type: ty.type, value: null, name: v.name }; });
          quiet(function () { expr(v.init); });
        }); break;
        case 'set': if (S.vars[low(st.name)] && S.vars[low(st.name)].isCur) break; quiet(function () { expr(st.expr); }); break;
        case 'print': case 'return': quiet(function () { expr(st.expr); }); break;
        case 'select': case 'cursor': quiet(function () { if (ready(st.query, {})) X.compileQuery(st.query, new Env(null, S), null, { stmt: st }); }); break;
        case 'insert': case 'update': case 'delete': case 'merge':
          quiet(function () { var ctes = {}; (st.with || []).forEach(function (w) { ctes[low(w.name)] = 1; }); if (aliasOf(st) || ctes[low(st.target.name)] || known(st.target)) if (ready([st.with, st.query, st.values, st.from, st.where, st.source, st.on, st.sets, st.clauses], ctes)) T.bindDml(st, S); });
      }
    }
    // UPDATE a SET … FROM Accounts a: цель — псевдоним
    function aliasOf(st) { return (st.from || []).some(function f(n) { return n.type === 'join' ? f(n.left) || f(n.right) : !!n.alias && same(n.alias, st.target.name); }); }
    S.vars = copy(o.vars || {}); if (o.pseudo) { S.pseudo = o.pseudo; S.trigCols = []; } HOOKS.forEach(function (h) { T[h] = null; });
    try { each(stmts); }
    finally { HOOKS.forEach(function (h, i) { T[h] = hooks[i]; }); S.vars = was.vars; S.db = was.db; S.pseudo = was.pseudo; S.trigCols = was.cols; S.changed = was.changed; S.dmlEv = was.ev; }
  };

  /* ================= Скрипт целиком ================= */
  T.execute = function (sql, db, opts) {
    opts = opts || {};
    var t0 = Date.now(), S = opts.session || T.newSession(db, opts), batches;
    var res = { results: [], messages: [], log: [], error: null, errors: [], trace: null, timeMs: 0, changed: false };
    if (opts.write !== undefined) S.write = !!opts.write;
    if (!S.home) S.home = db || S.db;
    if (opts.now != null && opts.session) { S.now = opts.now; S.nowUtc = opts.now - 6 * 3600000; }
    S.deadline = Date.now() + (opts.timeoutMs || 8000); S.ticks = 0; S.out = res; S.errors = res.errors; S.trace = null; S.changed = false;
    S.tryDepth = 0; S.nest = 0; S.trigStack = []; S.pending = []; S.useDb = null; S.viewDepth = 0;
    function finish() { res.error = res.errors[0] || null; res.timeMs = Date.now() - t0; res.session = S; return res; }
    try { batches = T.parseBatches(sql); } catch (e) { report(S, note(S, e)); return finish(); }
    if (!batches.length) { say(S, 'Нет инструкций для выполнения.'); return finish(); }
    S.traceSt = null;
    if (opts.trace) { var sel = []; batches.forEach(function (b) { b.stmts.forEach(function (s) { if (s.type === 'select') sel.push(s); }); }); S.traceSt = sel[opts.traceAt || 0] || null; }
    batches.forEach(function (b) {
      if (b.error) { report(S, note(S, b.error)); return; }
      for (var n = 0; n < Math.min(b.count, 1000); n++) {
        S.vars = {}; S.frame = { proc: null }; S.curErr = null;
        // SET PARSEONLY действует уже при разборе: пакет только проверяется на синтаксис
        b.stmts.forEach(function (q) { if (q.type === 'setopt' && q.opt === 'PARSEONLY') S.settings.parseonly = q.value; }); if (S.settings.parseonly) continue;
        try { T.bindCheck(S, b.stmts); } catch (e1) { report(S, note(S, e1)); return; }
        try { block(b.stmts, S); }
        catch (e) {
          e = note(S, e); S.tryDepth = 0; S.nest = 0; S.pseudo = null; S.trigStack = []; report(S, e);
          if (S.tran.count && !e.tranGone && (S.settings.xactAbort || DOOM[e.number] || e.doom)) S.tran.doomed = 'quiet';
        }
        if (S.tran.doomed) {
          var quiet = S.tran.doomed === 'quiet'; T.endTran(S, true);
          if (!quiet) report(S, note(S, err(3998, 'В конце пакета обнаружена нефиксируемая транзакция. Транзакция откатывается.')));
        }
      }
    });
    // разовый запуск: незавершённая транзакция отменяется, как при закрытии окна запроса
    if (S.tran.count && !opts.session) { T.endTran(S, true); res.openTran = true; say(S, 'Транзакция осталась открытой: BEGIN TRANSACTION есть, а COMMIT нет. Изменения не сохранены.'); }
    res.trace = S.trace; res.changed = S.changed; if (S.useDb) res.useDb = S.useDb;
    if (!res.errors.length && !res.results.length && !res.messages.length) say(S, 'Команды выполнены успешно.');
    return finish();
  };
})(typeof window !== 'undefined' ? window : globalThis);
