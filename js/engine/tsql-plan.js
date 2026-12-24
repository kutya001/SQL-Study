/* ============================================================
   Учебный движок T-SQL. Часть 13: план запроса и логические чтения
   T.plan(sql, db, opts) → { stmts: [{ sql, kind, root, totalCost, missingIndex, missingImpact, tables, error }], error }
     Скрипт выполняется на копии базы инструкция за инструкцией: перед каждой строится её план. База не меняется.
     Узел плана: { op, logical, object, alias, index, seek, predicate, detail, output, rows, estRows, rowsRead, execs, cost, pct, reads, scans,
                   partitions, maintains, warnings: [{ code, text }], children }
   Как это устроено. Оптимизатор перебирает способы прочитать каждую таблицу и соединить их, оценивает стоимость по статистике (гистограмма
   столбца) и размерам индексов в страницах и берёт самый дешёвый — теми же формулами, что известны про SQL Server, но без параллелизма и
   пакетного режима. Оценки (estRows, cost) — по статистике, фактические строки и чтения — подсчётом по настоящим строкам таблиц.
   Способ («alt»): { cost, start — сколько стоит первая строка, order: [{ u, desc }], make() — построить узлы }.
   Набор строк («P»): { g: номера столбцов, est, alts, get() → фактические строки, leaf — если это одна таблица }.
   ============================================================ */
(function (G) {
  'use strict';
  var T = G.TSQL, err = T.err, X = T._x, RUN = T._run, PP = T.Parser.prototype, copy = T.copyObj;
  var Scope = X.Scope, val = X.val, cond = X.cond, Env = X.Env, strip = X.stripParen, ROOT = { row: [], parent: null };
  var PAGE = 8096, RND = 0.003125, SEQ = 0.000740741, CPU1 = 0.0001581, CPUR = 0.0000011;
  function low(s) { return String(s == null ? '' : s).toLowerCase(); }
  function same(a, b) { return low(a) === low(b); }
  function sum(l, f) { return l.reduce(function (s, x) { return s + f(x); }, 0); }
  function range(a, b) { var r = []; for (; a < b; a++) r.push(a); return r; }
  function uniq(l) { return l.filter(function (x, i) { return l.indexOf(x) === i; }); }
  function flat(l) { return [].concat.apply([], l); }

  /* ============================================================
     1. РАЗМЕРЫ: сколько страниц занимает таблица и индекс
     ============================================================ */
  // Посчитанное один раз хранится рядом с набором строк: изменились строки — это уже другой массив
  var MEMO = new WeakMap();
  function once(t, key, fn) { var m = MEMO.get(t.rows); if (!m) MEMO.set(t.rows, m = {}); return key in m ? m[key] : (m[key] = fn()); }
  // Столбец в строке: постоянная длина (fix) или средняя (avg) у varchar, nvarchar, varbinary
  function colBytes(t, i) {
    var c = t.columns[i], d = T.declaredType(c), k = c.type.kind;
    if (k === 'bit') return { bit: 1 };
    if ((k !== 'str' && d.name !== 'varbinary' && d.bytes > 0) || /^(n?char|binary)$/.test(d.name)) return { fix: d.bytes };
    return once(t, 'b' + i + d.name, function () { var s = 0; t.rows.forEach(function (r) { if (r[i] !== null && r[i] !== undefined) s += String(r[i]).length; }); return { avg: t.rows.length ? s / t.rows.length * (k === 'str' && !c.type.n ? 1 : d.name === 'varbinary' ? 0.5 : 2) : 10 }; });
  }
  function rowBytes(t, cols, head) {
    var fix = 0, bits = 0, nv = 0, v = 0;
    cols.forEach(function (i) { var b = colBytes(t, i); if (b.bit) bits++; else if (b.fix) fix += b.fix; else { nv++; v += b.avg; } });
    return Math.round(head + fix + Math.ceil(bits / 8) + 2 + Math.ceil(cols.length / 8) + (nv ? 2 + 2 * nv + v : 0));
  }
  function keyIdx(t, x) { return x.cols.map(function (c) { return T.colIndex(t, c.name); }); }
  function isCs(x) { return /COLUMNSTORE/.test(x.kind || ''); }
  function clusteredOf(t) { return indexesOf(t).filter(function (x) { return x.clustered && !x.disabled; })[0] || null; }
  // Столбцы, которые есть на листовых страницах индекса: у кластеризованного — все, у остальных — ключ, INCLUDE и ключ кластеризованного
  function ixCols(t, x) {
    if (x.heap || x.clustered) return range(0, t.columns.length);
    var c = clusteredOf(t);
    return uniq(keyIdx(t, x).concat((x.include || []).map(function (n) { return T.colIndex(t, n); }), c && !isCs(c) ? keyIdx(t, c) : []));
  }
  function filterRows(S, t, x) { return once(t, 'f' + x.filter.text, function () { var fn = cond(x.filter.expr, T.tableCtx(S, t)).fn; return t.rows.filter(function (r) { return fn({ row: r, parent: null }) === true; }).length; }); }
  function tree(rows, perPage, fan) { var pages = rows ? Math.ceil(rows / perPage) : 0, lv = [pages], n = pages; while (n > 1) { n = Math.ceil(n / fan); lv.unshift(n); } return { rows: rows, pages: pages, depth: pages ? lv.length : 0, levels: lv }; }
  // { rowBytes, perPage, fan, rows, pages, depth, levels: [корень, …, листья], parts: [то же по секциям], cs: [страниц на столбец] }
  function sizeOf(S, db, t, x) {
    var key = 's' + JSON.stringify([x.heap, x.clustered, x.cols, x.include, x.filter && x.filter.text, x.fill, x.kind, T.compressionOf(t, x), t.partition, (clusteredOf(t) || {}).cols, t.columns.length]);
    return once(t, key, function () {
      var cols = ixCols(t, x), rows = x.filter ? filterRows(S, t, x) : t.rows.length, z = { PAGE: 0.5, ROW: 0.75 }[T.compressionOf(t, x)] || 1, info = T.partitionInfo && db ? T.partitionInfo(db, t) : null;
      if (isCs(x)) {
        var list = x.cols.length ? keyIdx(t, x) : range(0, t.columns.length), per = {};
        list.forEach(function (i) { var st = statOf(t, i), b = colBytes(t, i), bytes = rows * Math.ceil(Math.log(st.distinct + 2) / Math.LN2) / 8 + (b.avg ? st.distinct * b.avg : 0); per[i] = rows ? Math.max(1, Math.ceil(bytes / PAGE)) : 0; });
        var total = sum(list, function (i) { return per[i]; }); return { cs: per, rowBytes: 0, perPage: rows, rows: rows, pages: total, depth: 0, levels: [total] };
      }
      var rb = Math.max(9, Math.round((rowBytes(t, cols, x.heap || x.clustered ? 4 : 1) + (!x.clustered && !x.heap && !clusteredOf(t) ? 8 : 0)) * z)), pp = Math.max(1, Math.floor(PAGE * (x.fill || 100) / 100 / (rb + 2)));
      var kb = x.heap ? 0 : rowBytes(t, x.unique || x.clustered ? keyIdx(t, x) : cols.filter(function (i) { return (x.include || []).every(function (n) { return T.colIndex(t, n) !== i; }); }), 7), fan = Math.max(2, Math.floor(PAGE / (kb + 2))), r;
      if (info && !(x.src && x.src.on)) { var cnt = T.partitionCounts(db, t), parts = cnt.map(function (n) { return tree(x.filter ? Math.round(n * rows / (t.rows.length || 1)) : n, pp, fan); }); r = { rows: rows, pages: sum(parts, function (p) { return p.pages; }), depth: Math.max.apply(null, parts.map(function (p) { return p.depth; })), parts: parts }; r.levels = [r.pages]; }
      else r = tree(rows, pp, fan);
      r.rowBytes = rb; r.perPage = pp; r.fan = fan; if (x.heap) { r.depth = 0; r.levels = [r.pages]; } return r;
    });
  }
  // Для sys.dm_db_index_physical_stats, sp_spaceused и схем уроков
  T.indexSize = function (db, t, ix, S) { return sizeOf(S || T.newSession(db, {}), db, t, ix || T.tableIndexes(t)[0]); };
  // Индексы таблицы; в HYPO — «индекс, которого нет»: по нему проверяется совет о недостающем индексе
  var HYPO = null;
  function indexesOf(t) { var l = T.tableIndexes(t); return HYPO && HYPO.rows === t.rows && HYPO.name === t.name ? l.concat(HYPO.ix) : l; }

  /* ============================================================
     2. СТАТИСТИКА: гистограмма столбца, не больше 200 шагов
     ============================================================ */
  function kindOf(t, i) { return t.columns[i].type.kind; }
  function statOf(t, i) {
    return once(t, 'h' + i, function () {
      var k = kindOf(t, i), m = new Map(), nulls = 0, l = [], n = t.rows.length;
      t.rows.forEach(function (r) { var v = r[i]; if (v === null || v === undefined) { nulls++; return; } var q = T.keyOf(v, k), e = m.get(q); if (e) e.n++; else m.set(q, { v: v, n: 1 }); });
      m.forEach(function (e) { l.push(e); }); l.sort(function (a, b) { return T.cmpVal(a.v, b.v, k); });
      var per = l.length <= 200 ? 0 : (n - nulls) / 199, steps = [], rg = 0, d = 0;
      l.forEach(function (e, q) { if (!per || !q || rg + e.n >= per || q === l.length - 1) { steps.push({ hi: e.v, eq: e.n, range: rg, dist: d }); rg = 0; d = 0; } else { rg += e.n; d++; } });
      return { n: n, nulls: nulls, distinct: l.length, steps: steps, kind: k };
    });
  }
  T.columnStats = statOf;
  function estEq(st, v) {
    if (v === null) return 0;
    for (var i = 0; i < st.steps.length; i++) { var s = st.steps[i], c = T.cmpVal(v, s.hi, st.kind); if (c === 0) return s.eq; if (c < 0) return s.dist ? s.range / s.dist : 0; }
    return 0;
  }
  // Сколько строк «меньше v» (inc — вместе с равными)
  function estLess(st, v, inc) {
    var r = 0, prev = null;
    for (var i = 0; i < st.steps.length; i++) {
      var s = st.steps[i], c = T.cmpVal(v, s.hi, st.kind);
      if (c > 0) { r += s.range + s.eq; prev = s.hi; continue; }
      if (c === 0) return r + s.range + (inc ? s.eq : 0);
      var part = typeof v === 'number' && typeof prev === 'number' && s.hi > prev ? (v - prev) / (s.hi - prev) : prev === null ? 0 : 0.5;
      return r + s.range * Math.max(0, Math.min(1, part));
    }
    return r;
  }
  // Несколько условий сразу: самое сильное — целиком, следующие — всё слабее (как оценивает SQL Server с 2014 года)
  function combine(l) { return l.slice().sort(function (a, b) { return a - b; }).slice(0, 4).reduce(function (s, x, i) { return s * Math.pow(x, 1 / Math.pow(2, i)); }, 1); }

  /* ============================================================
     3. ТЕКСТ УСЛОВИЙ
     ============================================================ */
  function say(n, full) {
    function s(x) { return say(x, full); }
    if (!n) return '';
    switch (n.type) {
      case 'lit': return n.value === null ? 'NULL' : typeof n.value === 'string' ? (n.ltype && n.ltype.n ? 'N' : '') + '\'' + n.value.replace(/'/g, '\'\'') + '\'' : String(n.value);
      case 'col': return full && n.full ? n.full : n.solo ? n.parts[n.parts.length - 1] : n.parts.join('.');
      case 'var': case 'sysvar': return n.name;
      case 'paren': return '(' + s(n.expr) + ')';
      case 'unary': return n.op + s(n.expr);
      case 'bin': return s(n.left) + ' ' + n.op + ' ' + s(n.right);
      case 'cmp': return s(n.left) + (full ? n.op : ' ' + n.op + ' ') + s(n.right);
      case 'and': return s(n.left) + ' AND ' + s(n.right);
      case 'or': return s(n.left) + ' OR ' + s(n.right);
      case 'not': return 'NOT ' + s(n.expr);
      case 'isnull': return s(n.expr) + (n.not ? ' IS NOT NULL' : ' IS NULL');
      case 'between': return s(n.expr) + (n.not ? ' NOT' : '') + ' BETWEEN ' + s(n.lo) + ' AND ' + s(n.hi);
      case 'in': return s(n.expr) + (n.not ? ' NOT' : '') + ' IN (' + (n.list ? n.list.map(s).join(', ') : 'подзапрос') + ')';
      case 'like': return s(n.expr) + (n.not ? ' NOT' : '') + ' LIKE ' + s(n.pattern);
      case 'case': return 'CASE' + (n.operand ? ' ' + s(n.operand) : '') + n.whens.map(function (w) { return ' WHEN ' + s(w.when) + ' THEN ' + s(w.then); }).join('') + (n.els ? ' ELSE ' + s(n.els) : '') + ' END';
      case 'func': return n.name + '(' + (n.datepart ? n.datepart + (n.args.length ? ', ' : '') : '') + (n.distinct ? 'DISTINCT ' : '') + (n.star ? '*' : (n.args || []).map(s).join(', ')) + ')' + (n.over ? ' OVER (…)' : '');
      case 'cast': return (n.fname || 'CAST') + '(' + (/CONVERT/.test(n.fname || '') ? T.typeFull(n.dtype) + ', ' + s(n.expr) : s(n.expr) + ' AS ' + T.typeFull(n.dtype)) + ')';
      case 'udf': return n.parts.join('.') + '(' + n.args.map(s).join(', ') + ')';
      case 'subq': return '(подзапрос)';
      case 'exists': return 'EXISTS (подзапрос)';
      case 'quant': return s(n.left) + ' ' + n.op + ' ' + n.quant + ' (подзапрос)';
      default: return T.exprText(n);
    }
  }
  function say1(n) { return say(n); }
  function both(l, full) { return l.map(function (a) { return a.type === 'or' && l.length > 1 ? '(' + say(a, full) + ')' : say(a, full); }).join(' AND '); }
  T.exprSay = say;

  /* ============================================================
     4. УСЛОВИЯ: что можно искать по индексу (SARG), а что нет и почему
     ============================================================ */
  function walk(n, f, inSub) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(function (x) { walk(x, f, inSub); }); return; }
    if (f(n, inSub) === false) return;
    if (n.type === 'query') inSub = true;
    for (var k in n) { var v = n[k]; if (v && typeof v === 'object' && k !== 'ltype' && k !== 'dtype') walk(v, f, inSub); }
  }
  function some(n, test) { var r = false; walk(n, function (x) { if (r) return false; if (test(x)) r = true; }); return r; }
  function hasSub(n) { return some(n, function (x) { return x.type === 'query'; }); }
  function mapCols(n, f) {
    if (!n || typeof n !== 'object') return n; if (Array.isArray(n)) return n.map(function (x) { return mapCols(x, f); });
    if (n.type === 'col') return f(n) || n;
    var r = {}; for (var k in n) r[k] = n[k] && typeof n[k] === 'object' && k !== 'ltype' && k !== 'dtype' ? mapCols(n[k], f) : n[k]; return r;
  }
  function fam(t) { var k = t.kind; return k === 'int' || k === 'decimal' || k === 'float' || k === 'bit' ? 'num' : k === 'date' || k === 'datetime' ? 'dt' : k; }
  var FLIP = { '=': '=', '<': '>', '>': '<', '<=': '>=', '>=': '<=', '<>': '<>' };
  function lit(v) { return typeof v === 'string' ? '\'' + v + '\'' : String(v); }
  // Совет: как переписать условие с функцией над столбцом
  function rewriteTip(fn, col, other) {
    var v = other && other.type === 'lit' ? other.value : null, n = fn.name || fn.fname;
    if (n === 'YEAR' && typeof v === 'number') return 'Перепишите диапазоном: ' + col + ' >= \'' + v + '-01-01\' AND ' + col + ' < \'' + (v + 1) + '-01-01\'.';
    if (n === 'YEAR' || n === 'MONTH' || n === 'DAY' || n === 'DATEPART' || n === 'DATENAME' || n === 'FORMAT' || n === 'DATETRUNC' || n === 'EOMONTH') return 'Перепишите диапазоном дат: ' + col + ' >= начало AND ' + col + ' < начало следующего периода.';
    if (n === 'LEFT' || n === 'SUBSTRING') return 'Начало строки ищут шаблоном: ' + col + ' LIKE ' + (typeof v === 'string' ? '\'' + v + '%\'' : '\'текст%\'') + '.';
    if (n === 'UPPER' || n === 'LOWER') return 'Регистр при сравнении и так не важен (сортировка с признаком CI) — функцию можно просто убрать.';
    if (n === 'ISNULL' || n === 'COALESCE') return 'Напишите условие на сам столбец: ' + col + ' = … OR ' + col + ' IS NULL.';
    if (n === 'DATEDIFF' || n === 'DATEADD') return 'Перенесите вычисление на другую сторону: ' + col + ' >= DATEADD(…).';
    return 'Оставьте столбец в условии один, а вычисление перенесите на другую сторону.';
  }
  // Можно ли по условию искать в индексе. L — таблица (leaf), ast — условие, в котором столбцы таблицы уже с псевдонимом L.
  // → { col, type: 'eq'|'range', vals: [ast], lo, hi, loInc, hiInc, nul, param, known, note } или { no: true, warn }
  function sarg(ast, L, E) {
    ast = strip(ast);
    var t = L.t, warn = null, C = L.C;
    function mine(n) { var r = false; walk(n, function (x) { if (x.type === 'col' && x.base !== undefined) r = true; }); return r; }
    function colOf(n) { n = strip(n); return n.type === 'col' && n.base !== undefined ? n.base : -1; }
    function name(i) { return t.columns[i].name; }
    function bad(n, other) { // столбец спрятан внутри выражения
      n = strip(n); var inner = null; walk(n, function (x) { if (x.type === 'col' && x.base !== undefined && !inner) inner = x; });
      var c = name(inner.base), f = null; walk(n, function (x) { if (!f && (x.type === 'func' || x.type === 'cast' || x.type === 'udf') && mine(x)) f = x; });
      if (f) return { code: 'func', text: 'Функция над столбцом: ' + say(n) + '. Индекс упорядочен по самому столбцу ' + c + ', а не по результату функции, поэтому функцию придётся вычислить для каждой строки. ' + rewriteTip(f, c, strip(other || {})) };
      return { code: 'calc', text: 'Вычисление над столбцом: ' + say(n) + '. Искать в индексе можно только по значению самого столбца ' + c + '. Перенесите вычисление на другую сторону условия.' };
    }
    // значение можно сравнивать со столбцом без переделки столбца?
    function fits(i, v) {
      var ct = t.columns[i].type, vt = val(v, C).type, a = fam(ct), b = fam(vt);
      if (b === 'null' || a === b) { if (a === 'str' && !ct.n && vt.n) return { note: { code: 'convert', text: 'Неявное преобразование: столбец ' + name(i) + ' — ' + T.declText(t.columns[i]) + ', а значение ' + say(v) + ' — nvarchar. Поиск по индексу возможен только потому, что сортировка базы — Windows (Cyrillic_General_CI_AS); с сортировками SQL_… сервер просмотрел бы весь индекс. Пишите значение без N или объявляйте переменную тем же типом.' } }; return {}; }
      if (b === 'str' || (a === 'str' ? 0 : a === 'num' ? 0 : 1)) return {};   // переводится значение, а не столбец
      return { warn: { code: 'convert', text: 'Неявное преобразование: столбец ' + name(i) + ' имеет тип ' + T.declText(t.columns[i]) + ', а сравнивается с типом ' + T.typeName(vt) + '. Старший тип — ' + T.typeName(vt) + ', поэтому сервер переводит каждое значение столбца: CONVERT_IMPLICIT(' + T.typeName(vt) + ', ' + name(i) + '), и поиск по индексу невозможен. ' + (a === 'str' ? 'Возьмите значение в апострофы.' : 'Приведите значение к типу столбца.') } };
    }
    function outerIn(n) { return some(n, function (x) { return x.type === 'col' && x.base === undefined; }); }
    function done(i, o, list) {
      var r = { col: i, vals: null, known: true, param: false }, k; for (k in o) r[k] = o[k];
      list.forEach(function (v) { if (outerIn(v)) r.param = true; if (some(v, function (x) { return x.type === 'var' && !(E.sniff || (E.S.frame && E.S.frame.proc)); })) r.known = false; });
      for (k = 0; k < list.length; k++) { var f = fits(i, list[k]); if (f.warn) return { no: true, warn: f.warn, col: i }; if (f.note) r.note = f.note; if (some(list[k], function (x) { return x.type === 'func' && (x.name === 'NEWID' || x.name === 'RAND'); })) return { no: true }; }
      return r;
    }
    // CAST(datetime AS date) = … сервер умеет превращать в диапазон
    function dayCol(n) { n = strip(n); if (n.type === 'cast' && n.dtype.kind === 'date' && !n.style) { var i = colOf(n.expr); if (i >= 0 && t.columns[i].type.kind === 'datetime') return i; } return -1; }
    if (!mine(ast)) return { no: true };
    switch (ast.type) {
      case 'cmp': {
        var a = strip(ast.left), b = strip(ast.right), op = ast.op;
        if (mine(b) && !mine(a)) { var q = a; a = b; b = q; op = FLIP[op]; }
        if (mine(b)) return { no: true, warn: colOf(a) >= 0 && colOf(b) >= 0 ? null : bad(colOf(a) >= 0 ? b : a) };
        var i = colOf(a), day = i < 0 ? dayCol(a) : -1;
        if (i < 0 && day < 0) return { no: true, warn: bad(a, b) };
        if (op === '<>') return { no: true };
        if (day >= 0) { var dn = { note: { code: 'day', text: 'CAST(' + name(day) + ' AS date) — исключение из правила о функциях: SQL Server сам превращает такое условие в диапазон за сутки.' }, day: true }; return done(day, op === '=' ? merge(dn, { type: 'range', lo: b, loInc: true, hi: b, hiInc: true }) : merge(dn, /^>/.test(op) ? { type: 'range', lo: b, loInc: op === '>=' } : { type: 'range', hi: b, hiInc: op === '<=' }), [b]); }
        if (op === '=') return done(i, { type: 'eq', vals: [b] }, [b]);
        return done(i, /^>/.test(op) ? { type: 'range', lo: b, loInc: op === '>=' } : { type: 'range', hi: b, hiInc: op === '<=' }, [b]);
      }
      case 'between': {
        if (mine(ast.lo) || mine(ast.hi)) return { no: true };
        var bi = colOf(ast.expr), bd = bi < 0 ? dayCol(ast.expr) : -1; if (bi < 0 && bd < 0) return { no: true, warn: bad(ast.expr, null) }; if (ast.not) return { no: true };
        return done(bi >= 0 ? bi : bd, { type: 'range', lo: ast.lo, loInc: true, hi: ast.hi, hiInc: true, day: bd >= 0 }, [ast.lo, ast.hi]);
      }
      case 'in': {
        if (!ast.list) return { no: true };
        var ii = colOf(ast.expr); if (ii < 0) return { no: true, warn: bad(ast.expr, null) }; if (ast.not || ast.list.some(mine)) return { no: true };
        return done(ii, { type: 'eq', vals: ast.list }, ast.list);
      }
      case 'isnull': { var ni = colOf(ast.expr); if (ni < 0) return { no: true, warn: bad(ast.expr, null) }; return ast.not ? { col: ni, type: 'range', notnull: true, known: true } : { col: ni, type: 'eq', nul: true, vals: [], known: true }; }
      case 'like': {
        var li = colOf(ast.expr); if (li < 0) return { no: true, warn: bad(ast.expr, null) }; if (ast.not || mine(ast.pattern)) return { no: true };
        if (outerIn(ast.pattern)) return { no: true };
        if (fam(t.columns[li].type) !== 'str') return { no: true, warn: { code: 'convert', text: 'LIKE работает с текстом, а ' + name(li) + ' — ' + T.declText(t.columns[li]) + ': каждое значение столбца переводится в строку, и поиск по индексу невозможен.' } };
        var pv = E.value(ast.pattern), px = pv === null ? '' : String(pv).split(/[%_[]/)[0]; if (ast.escape) px = px.split(String(E.value(ast.escape)))[0];
        if (!px) return { no: true, warn: { code: 'like', text: 'Шаблон ' + (ast.pattern.type === 'lit' ? '\'' + pv + '\'' : 'в ' + say(ast.pattern)) + ' начинается со знака подстановки. Индекс упорядочен по началу строки, поэтому сервер проверяет все строки. Поиск по индексу возможен для шаблона вида \'текст%\'; для слов внутри текста есть полнотекстовый индекс.' } };
        return { col: li, type: 'range', like: px, known: ast.pattern.type === 'lit', exact: px === pv };
      }
      case 'or': {
        var parts = []; (function f(n) { n = strip(n); if (n.type === 'or') { f(n.left); f(n.right); } else parts.push(n); })(ast);
        var rs = parts.map(function (p) { return sarg(p, L, E); }), c0 = rs[0].col;
        if (rs.every(function (r) { return !r.no && r.type === 'eq' && r.col === c0 && !r.param && !r.nul; })) return done(c0, { type: 'eq', vals: flat(rs.map(function (r) { return r.vals; })) }, flat(rs.map(function (r) { return r.vals; })));
        warn = rs.map(function (r) { return r.warn; }).filter(Boolean)[0]; var cs = uniq(rs.map(function (r) { return r.col; }).filter(function (x) { return x !== undefined; }).map(name));
        return { no: true, warn: warn || { code: 'or', text: 'OR по разным условиям' + (cs.length > 1 ? ' (' + cs.join(', ') + ')' : '') + ': один поиск по индексу не найдёт строки сразу для обеих частей, поэтому проверяются все строки. Если индексы есть для каждой части, запрос делят на два: SELECT … UNION ALL SELECT …' } };
      }
    }
    if (ast.type === 'not') return { no: true };
    return { no: true, warn: some(ast, function (x) { return x.type === 'func' || x.type === 'udf'; }) ? bad(ast, null) : null };
  }
  function merge(a, b) { var r = copy(a); for (var k in b) r[k] = b[k]; return r; }

  /* ---------------- Доля строк, которые пройдут условие (по статистике) ---------------- */
  function selOf(c, L, E) {
    var t = L.t, n = t.rows.length || 1, g = c.sarg, a = strip(c.ast), st;
    function num(v, i) { var x = E.value(v), ct = t.columns[i].type, vt = val(v, L.C).type; if (x === null) return null; if (fam(vt) === 'num' && fam(ct) === 'num') return Number(x); try { return T.convert(x, vt, ct, { settings: E.S.settings }); } catch (e) { return undefined; } }
    if (g && !g.no) {
      st = statOf(t, g.col); var avg = st.distinct ? (n - st.nulls) / st.distinct : 0;
      if (g.nul) return st.nulls / n; if (g.notnull) return (n - st.nulls) / n;
      if (g.type === 'eq') return Math.min(1, sum(g.vals, function (v) { var x = g.known && !g.param ? num(v, g.col) : undefined; return x === undefined ? avg : estEq(st, x); }) / n);
      if (g.like) return g.known ? Math.max(0, estLess(st, g.like + '\uffff', true) - estLess(st, g.like, false)) / n : 0.09;
      if (!g.known || g.param) return g.lo && g.hi ? 0.164317 : 0.3;
      var lo = g.lo ? num(g.lo, g.col) : null, hi = g.hi ? num(g.hi, g.col) : null, D = 86400000; if (lo === undefined || hi === undefined || (g.lo && lo === null) || (g.hi && hi === null)) return 0;
      if (g.day) { if (lo !== null) lo = Math.floor(lo / D) * D + (g.loInc ? 0 : D); if (hi !== null) hi = Math.floor(hi / D) * D + (g.hiInc ? D : 0); }
      return Math.max(0, (hi === null ? n - st.nulls : estLess(st, hi, g.day ? false : g.hiInc)) - (lo === null ? 0 : estLess(st, lo, g.day ? false : !g.loInc))) / n;
    }
    function one(x) { return selOf({ ast: x, sarg: sarg(x, L, E) }, L, E); }
    switch (a.type) {
      case 'and': return combine(X.flattenAnd(a, []).map(one));
      case 'or': return 1 - (1 - one(a.left)) * (1 - one(a.right));
      case 'not': return Math.max(0, 1 - one(a.expr));
      case 'cmp': if (a.op === '<>') return 1 - one(merge(a, { op: '=' })); return a.op === '=' ? 0.1 : 0.3;
      case 'in': return a.not ? 1 - one(merge(a, { not: false })) : Math.min(0.5, 0.1 * (a.list || [1]).length);
      case 'like': return a.not ? 1 - one(merge(a, { not: false })) : 0.09;
      case 'between': return a.not ? 1 - one(merge(a, { not: false })) : 0.09;
      case 'isnull': return a.not ? 0.9 : 0.1;
    }
    return 0.3;
  }

  /* ============================================================
     5. УЗЛЫ ПЛАНА
     ============================================================ */
  function mk(op, o) {
    var n = { op: op, logical: '', object: '', alias: '', index: '', seek: '', predicate: '', detail: '', output: [], rows: 0, estRows: 0, rowsRead: null, execs: 1, cost: 0, pct: 0, reads: 0, scans: 0, warnings: [], children: [] };
    for (var k in o) if (o[k] !== undefined) n[k] = o[k];
    n.warnings = (n.warnings || []).filter(Boolean); return n;
  }
  function each(n, f) { f(n); n.children.forEach(function (c) { each(c, f); }); }
  // Узел выполняется k раз
  function times(n, k, est) { each(n, function (x) { x.rows *= k; if (x.rowsRead !== null) x.rowsRead *= k; x.reads *= k; x.scans *= k; x.execs *= k; x.cost *= est; }); return n; }
  // TOP: сверху нужно только k строк — потоковые операторы останавливаются раньше
  // per — оператор выполняется для каждой внешней строки: число запусков не меняется
  function goal(n, k, ke, per) {
    if (k >= n.rows && ke >= n.estRows) return;
    var f = n.rows ? Math.min(1, k / n.rows) : 1, fe = n.estRows ? Math.min(1, ke / n.estRows) : 1, ch = n.children, was = n.rows;
    function sub(c, a, b) { if (c) goal(c, Math.ceil(c.rows * (a === undefined ? f : a)), Math.max(1, c.estRows * (b === undefined ? fe : b)), per); }
    n.rows = Math.min(n.rows, k); n.estRows = Math.min(n.estRows, ke);
    if (n.blocking) return;                                       // сортировка и хеш-агрегат сначала читают всё
    n.cost = n.leaf && !/Lookup/.test(n.op) ? Math.max(Math.min(n.cost, RND + CPU1), n.cost * fe) : n.cost * fe;
    if (/Seek|Scan|Lookup/.test(n.op) && !ch.length) {
      if (per) { n.rowsRead = Math.max(k, Math.ceil((n.rowsRead || was) * f)); n.reads = /Lookup/.test(n.op) ? Math.ceil(n.reads * f) : Math.max(n.execs * (n.depth || 1), Math.ceil(n.reads * f)); if (/Lookup/.test(n.op)) n.execs = Math.ceil(n.execs * f); return; }
      var rr = n.rowsRead === null ? was : n.rowsRead, got = n.at && k > 0 ? n.at(k, n.backward) : Math.ceil(rr * f), g = rr ? got / rr : 1, floor = n.depth ? n.depth - 1 : 0;
      if (n.touch && n.at && k > 0) { var tq = n.at.touch(got, n.backward); n.touch = { rows: tq.rows, out: tq.out, scan: n.touch.scan, seek: n.touch.seek }; }
      n.rowsRead = got; n.reads = n.op.indexOf('Lookup') >= 0 ? Math.ceil(n.reads * f) : k ? Math.min(n.reads, floor + Math.max(1, Math.ceil((n.reads - floor) * g))) : 0; if (n.execs > 1) { n.execs = Math.max(1, Math.ceil(n.execs * f)); n.scans = Math.ceil(n.scans * f); }
      return;
    }
    if (n.op === 'Concatenation') { var left = k, le = ke; ch.forEach(function (c) { var r = c.rows; goal(c, Math.min(c.rows, left), Math.max(0, Math.min(c.estRows, le)), per); left -= Math.min(r, left); le = Math.max(0, le - c.estRows); }); return; }
    if (n.op === 'Hash Match') { sub(ch[1]); return; }            // первый вход хеш-соединения читается целиком
    ch.forEach(function (c, i) { if (i && n.op === 'Nested Loops') shrink(c, f, fe); else sub(c); });
  }
  function shrink(n, f, fe) { each(n, function (x) { x.rows = Math.ceil(x.rows * f); if (x.rowsRead !== null) x.rowsRead = Math.ceil(x.rowsRead * f); x.reads = Math.ceil(x.reads * f); if (x.execs > 1) { x.execs = Math.ceil(x.execs * f); x.scans = Math.ceil(x.scans * f); } x.cost *= fe; }); }

  /* ---------------- Порядок строк ---------------- */
  // Подходит ли порядок have под нужный want: 1 — да, −1 — да, если читать с конца, 0 — нет. Столбцы, равные константе, не мешают
  function ordered(have, want, P) {
    function rep(u) { return P.eqv && P.eqv[u] || u; }
    var c = P.consts || {}, seen = {}, h = have.filter(function (x) { return !c[rep(x.u)]; }), dir = 0, i = 0;
    want = want.filter(function (x) { var r = rep(x.u); if (c[r] || seen[r]) return false; seen[r] = 1; return true; });
    for (; i < want.length; i++) { if (!h[i] || rep(h[i].u) !== rep(want[i].u)) return 0; var d = !h[i].desc === !want[i].desc ? 1 : -1; if (dir && dir !== d) return 0; dir = d; }
    return dir || 1;
  }
  // Порядок по набору столбцов в любой последовательности (группировка, соединение слиянием)
  function grouped(have, set, P) {
    function rep(u) { return P.eqv && P.eqv[u] || u; }
    var c = P.consts || {}, need = uniq(set.map(rep)).filter(function (u) { return !c[u]; }), h = have.filter(function (x) { return !c[rep(x.u)]; }).slice(0, need.length);
    return h.length === need.length && h.every(function (x) { return need.indexOf(rep(x.u)) >= 0; }) ? h : null;
  }
  // Оставить лучшие способы: самый дешёвый и самые дешёвые среди дающих свой порядок
  function prune(alts) {
    var out = [], seen = {};
    alts.slice().sort(function (a, b) { return a.cost - b.cost; }).forEach(function (a) { var k = a.order.map(function (o) { return o.u + (o.desc ? '-' : ''); }).join(); if (!seen[k] && (!out.length || a.order.length || a.start < out[0].start * 0.5)) { seen[k] = 1; out.push(a); } });
    return out.slice(0, 8);
  }
  function best(alts) { return alts.reduce(function (a, b) { return b.cost < a.cost ? b : a; }); }

  /* ---------------- Фактические строки ---------------- */
  // o[i] — номер внешней строки, для которой получена строка i (подзапрос выполняется для каждой внешней строки); up — внешний набор
  function Rel(rows, o, up) { this.rows = rows; this.o = o || null; this.up = up || null; }
  Rel.prototype.ctx = function (i) { return this.o ? { row: this.up.rows[this.o[i]], parent: this.up.ctx(this.o[i]) } : ROOT; };
  function lazy(fn) { var v, ok = false; return function () { if (!ok) { v = fn(); ok = true; } return v; }; }
  function big() { throw T.stopErr('Слишком большой промежуточный результат: план показать нельзя.'); }

  /* ============================================================
     6. ОДНА ТАБЛИЦА: просмотр или поиск
     ============================================================ */
  var SYS = { heap: 'Table Scan', cl: 'Clustered Index Scan', ix: 'Index Scan' };
  // Окружение планировщика: S — сеанс, env — окружение движка (для CTE), ctes — тексты CTE, option — подсказки OPTION
  function Planner(S, env, up) { this.S = S; this.env = env; this.up = up || null; this.ctes = {}; this.root = up ? up.root : this; if (!up) { this.no = 0; this.option = ''; this.leaves = []; } this.sniff = up ? up.sniff : false; }
  Planner.prototype.value = function (ast) { try { return T.evalIn(this.S, ast).value; } catch (e) { return null; } };
  Planner.prototype.cte = function (l) { for (var e = this; e; e = e.up) if (e.ctes[l]) return e.ctes[l]; return null; };
  Planner.prototype.fresh = function () { var p = new Planner(this.S, new Env(null, this.S), null); p.root = this.root; p.sniff = this.sniff; return p; };
  function ctx(E, scope, clause) { return { scope: scope, mode: 'row', session: E.S, env: E.env, clause: clause || 'WHERE', allowWin: false }; }

  // Таблица во FROM — сама по себе или внутри простого представления, CTE, подзапроса «выбрать столбцы и строки одной таблицы»
  function simple(node, E, depth) {
    var S = E.S; if (depth > 12) return null;
    if (node.type === 'derived') return through(node.query, E, node.cols, depth);
    if (node.type !== 'table' || node.asof) return null;
    var c = node.parts.length === 1 ? E.cte(low(node.name)) : null;
    if (c) { if (c.rec) return null; var r0 = through(c.query, c.E, c.cols, depth); if (r0) r0.via = r0.via || node.name; return r0; }
    var ob = T.findSource(node, S); if (ob.sys) return null;
    if (ob.view) { if (ob.db !== S.db) return null; var r1 = through(ob.view.query, E.fresh(), ob.view.cols, depth); if (r1) r1.via = ob.view.name; return r1; }
    var t = ob.table, al = node.alias || node.name;
    return { ob: ob, t: t, alias: al, hints: node.hints || null, cols: t.columns.map(function (x, i) { return { name: x.name, i: i, hidden: x.hidden }; }), conj: [] };
  }
  function through(q, E, names, depth) {
    var core = q.body; if (q.with || q.orderBy || q.offset || q.forJson || q.forXml || core.type !== 'core' || core.distinct || core.top || core.groupBy || core.having || core.into || !core.from || core.from.length !== 1) return null;
    if (!core.items.every(function (it) { return it.type === 'star' || (it.expr && strip(it.expr).type === 'col'); }) || (core.where && hasSub(core.where))) return null;
    var b = simple(core.from[0], E, depth + 1); if (!b) return null;
    function find(parts) { var l = low(parts[parts.length - 1]); return b.cols.filter(function (c) { return low(c.name) === l; })[0]; }
    var cols = [], ok = true;
    core.items.forEach(function (it) { if (it.type === 'star') { cols = cols.concat(b.cols.filter(function (c) { return !c.hidden; })); return; } var c = find(strip(it.expr).parts); if (!c) { ok = false; return; } cols.push({ name: it.alias || c.name, i: c.i }); });
    if (!ok) return null;
    var conj = core.where ? X.flattenAnd(core.where, []).map(function (a) { return mapCols(a, function (n) { var c = find(n.parts); if (!c) ok = false; return c ? { type: 'col', parts: [b.alias, b.t.columns[c.i].name], line: n.line } : n; }); }) : [];
    if (!ok) return null;
    b.cols = names ? cols.map(function (c, i) { return { name: names[i], i: c.i }; }) : cols; b.conj = b.conj.concat(conj); return b;
  }

  function fullName(L, i) { var t = L.t, ob = L.ob, p = ob.kind === 'base' ? '[' + ob.db.name + '].[' + T.tableSchema(t) + '].[' + t.name + ']' : t.name && t.name[0] === '#' ? '[tempdb].[dbo].[' + t.name + ']' : t.name; return p + '.[' + t.columns[i].name + ']' + (same(L.alias, t.name) ? '' : ' as [' + L.alias + '].[' + t.columns[i].name + ']'); }
  // Подготовить таблицу: область видимости, разобранные условия. need — номера нужных столбцов
  function leafInit(L, E, ps, conj, need, block, lo) {
    var t = L.t; L.E = E; L.name = t.name; L.block = block; L.lo = lo;
    L.scope = new Scope(t.columns.map(function (c) { return X.mkCol(c.name, c.type, L.alias); }), ps); L.C = ctx(E, L.scope); L.uids = {};
    L.cols.forEach(function (c, k) { if (L.uids[c.i] === undefined) L.uids[c.i] = block + ':' + (lo + k); });
    L.uid = function (i) { return L.uids[i] || block + '.' + lo + ':' + i; };
    L.bind = function (ast) { return mapCols(ast, function (n) { var r = X.tryResolve(L.scope, n.parts); if (!r || r.depth) return n; return { type: 'col', parts: [L.alias, t.columns[r.idx].name], base: r.idx, full: fullName(L, r.idx), solo: L.solo, line: n.line }; }); };
    L.cs = L.conj.concat(conj).map(function (a) { return leafConj(L, E, a); }); pairRanges(L, E);
    L.out = need.slice(); L.need = need.slice(); L.cs.forEach(function (c) { L.need = L.need.concat(c.cols); }); L.need = uniq(L.need);
    L.db = L.ob.kind === 'base' ? L.ob.db : null; E.root.leaves.push(L); return L;
  }
  // col >= a AND col < b — один диапазон, а не два независимых условия
  function pairRanges(L, E) {
    L.cs.forEach(function (a) { var g = a.sarg; if (!g || g.no || g.type !== 'range' || !g.lo || g.hi || !g.known || g.param || g.paired) return; var b = L.cs.filter(function (c) { var h = c.sarg; return h && !h.no && h.type === 'range' && h.hi && !h.lo && h.col === g.col && h.known && !h.param && !h.paired && !!h.day === !!g.day; })[0]; if (!b) return; a.sel = selOf({ ast: a.ast, sarg: merge(g, { hi: b.sarg.hi, hiInc: b.sarg.hiInc }) }, L, E); b.sel = 1; g.paired = b.sarg.paired = true; });
  }
  function leafConj(L, E, ast) {
    ast = L.bind(ast); var c = { ast: ast, cols: [] }; walk(ast, function (n) { if (n.type === 'col' && n.base !== undefined) c.cols.push(n.base); else if (n.type === 'col') c.outer = true; });
    c.cols = uniq(c.cols); c.sarg = sarg(ast, L, E); c.sel = Math.min(1, Math.max(0, selOf(c, L, E)));
    c.fn = lazy(function () { return cond(ast, L.C).fn; });
    c.flags = lazy(function () { var f = c.fn(), x = { row: null, parent: ROOT }, r = new Uint8Array(L.t.rows.length); L.t.rows.forEach(function (row, i) { x.row = row; if (f(x) === true) r[i] = 1; }); return r; });
    return c;
  }
  function passing(L, cs) { var n = L.t.rows.length, r = [], fl = cs.map(function (c) { return c.flags(); }), k = fl.length; for (var i = 0; i < n; i++) { var ok = true; for (var j = 0; j < k; j++) if (!fl[j][i]) { ok = false; break; } if (ok) r.push(i); } return r; }
  function hintIx(L) { // WITH (INDEX(имя))
    var h = L.hints, r = []; if (!h) return null; for (var i = 0; i < h.length; i++) if (h[i] === 'INDEX') for (i++; i < h.length && h[i] !== ')'; i++) if (h[i] !== '(' && h[i] !== '=' && h[i] !== ',') r.push(h[i]); return r.length ? r : null;
  }
  function hinted(L, w) { return !!L.hints && L.hints.indexOf(w) >= 0; }
  // Индексы, которыми запрос вправе пользоваться
  function usable(L, E) {
    if (L.usable) return L.usable; var t = L.t, h = hintIx(L);
    return L.usable = indexesOf(t).filter(function (x) {
      if (x.disabled) return false;
      if (h && !h.some(function (n) { return same(n, x.name) || String(n) === String(x.id); })) return false;
      if (!x.filter) return true;
      if (implied(L, E, x)) return true;
      if (L.cs.some(function (c) { return c.sarg && !c.sarg.no && !c.sarg.known && c.cols.some(function (i) { return T.usesCol(x.filter.text, t.columns[i].name); }); })) L.notes = (L.notes || []).concat({ code: 'filtered', text: 'Фильтрованный индекс ' + x.name + ' (WHERE ' + x.filter.text + ') не использован: в условии стоит переменная, и сервер не может заранее гарантировать, что её значение подходит под фильтр. Помогает OPTION (RECOMPILE) или константа в запросе.' });
      return false;
    });
  }
  // Следует ли из условий запроса фильтр индекса
  function implied(L, E, x) {
    var t = L.t, C = T.tableCtx(E.S, t), row = t.columns.map(function () { return null; }), known = {}; row.forEach(function (v, i) { row[i] = undefined; });
    L.cs.forEach(function (c) { var g = c.sarg; if (g && !g.no && g.known && !g.param && g.type === 'eq' && g.vals.length === 1) { known[g.col] = 1; try { row[g.col] = T.convert(E.value(g.vals[0]), val(g.vals[0], L.C).type, t.columns[g.col].type, {}); } catch (e) { row[g.col] = null; } } });
    return X.flattenAnd(x.filter.expr, []).every(function (f) {
      f = L.bind(strip(f)); var cols = []; walk(f, function (n) { if (n.type === 'col') cols.push(n.base); });
      if (L.cs.some(function (c) { return low(say(strip(c.ast))) === low(say(f)); })) return true;
      if (f.type === 'isnull' && f.not && L.cs.some(function (c) { return c.sarg && !c.sarg.no && !c.sarg.nul && c.sarg.col === cols[0]; })) return true;
      return cols.length && cols.every(function (i) { return known[i]; }) ? cond(f, L.C).fn({ row: row, parent: ROOT }) === true : false;
    });
  }
  // Какие секции понадобятся (условия на столбец секционирования)
  function partsOf(L, cs, x) {
    var p = L.db && T.partitionInfo ? T.partitionInfo(L.db, L.t) : null, set; if (!p || (x.src && x.src.on)) return null; set = range(1, p.count + 1); L.parts = p.count;
    cs.forEach(function (c) {
      var g = c.sarg; if (!g || g.no || g.col !== p.idx || g.param || g.notnull || g.like) return;
      function num(v) { try { return p.ofValue(T.convert(L.E.value(v), val(v, L.C).type, L.t.columns[g.col].type, {})); } catch (e) { return null; } }
      if (g.nul) { set = set.filter(function (n) { return n === 1; }); return; }
      if (g.type === 'eq') { var l = g.vals.map(num); if (l.indexOf(null) < 0) set = set.filter(function (n) { return l.indexOf(n) >= 0; }); return; }
      var a = g.lo ? num(g.lo) : null, b = g.hi ? num(g.hi) : null;
      if (g.hi && !g.hiInc && p.func.right && b !== null) { var hv = T.convert(L.E.value(g.hi), val(g.hi, L.C).type, L.t.columns[g.col].type, {}); if (p.func.values.some(function (v) { return v !== null && T.cmpVal(v, hv, p.func.type.kind) === 0; })) b--; }
      set = set.filter(function (n) { return (a === null || n >= a) && (b === null || n <= b); });
    });
    return { list: set, info: p };
  }
  // Условия, которые индекс с фильтром уже гарантирует: проверять их и хранить их столбцы в индексе не нужно
  function csOf(L, x) { if (!x.filter) return L.cs; var fs = X.flattenAnd(x.filter.expr, []).map(function (f) { return low(say(L.bind(strip(f)))); }); return L.cs.filter(function (c) { return fs.indexOf(low(say(strip(c.ast)))) < 0; }); }
  function covering(L, x) { var l = ixCols(L.t, x); return L.out.concat(flat(csOf(L, x).map(function (c) { return c.cols; }))).every(function (i) { return l.indexOf(i) >= 0; }); }
  function warningsOf(L, cs) { return cs.map(function (c) { return c.sarg && c.sarg.warn; }).concat(cs.map(function (c) { return c.sarg && c.sarg.note; }), L.notes || []).filter(Boolean); }
  function keyOrder(L, x) {
    var t = L.t, o = x.cols.map(function (c) { return { u: L.uid(T.colIndex(t, c.name)), desc: !!c.desc }; }), c = clusteredOf(t);
    if (!x.clustered && !x.unique && c && !isCs(c)) c.cols.forEach(function (k) { var u = L.uid(T.colIndex(t, k.name)); if (!o.some(function (q) { return q.u === u; })) o.push({ u: u, desc: !!k.desc }); });
    return o;
  }
  function outNames(L) { return L.need.map(function (i) { return L.t.columns[i].name; }); }
  function baseNode(L, x, o) {
    o.object = L.t.name; o.alias = same(L.alias, L.t.name) ? '' : L.alias; o.index = x.heap ? '' : x.name; o.via = L.via; o.leaf = L; o.ix = x;
    if (L.t.memory) o.reads = 0;
    return o;
  }
  // Подобрать условия под ключ индекса: равенства подряд, затем один диапазон
  function match(L, x, cs) {
    var used = [], eqs = 0, seeks = 1; if (x.heap || isCs(x)) return null;
    keyIdx(L.t, x).every(function (k) {
      var eq = cs.filter(function (c) { return c.sarg && !c.sarg.no && c.sarg.type === 'eq' && c.sarg.col === k && used.indexOf(c) < 0; }).sort(function (a, b) { return a.sel - b.sel; })[0];
      if (eq) { used.push(eq); eqs++; seeks *= Math.max(1, eq.sarg.vals.length); return true; }
      cs.forEach(function (c) { if (c.sarg && !c.sarg.no && c.sarg.type === 'range' && c.sarg.col === k) used.push(c); }); return false;
    });
    return used.length ? { used: used, eqs: eqs, seeks: seeks, unique: x.unique && eqs === x.cols.length } : null;
  }
  function distinctPages(n, pages) { return pages <= 1 ? Math.min(1, n) : pages * (1 - Math.pow(1 - 1 / pages, n)); }
  function lookupCost(n, sz) { return distinctPages(n, sz.pages) * RND + n * CPU1 + n * 0.00000418; }
  function lookupNode(L, x0, sz0, o) {
    return mk(x0.heap ? 'RID Lookup' : 'Key Lookup', baseNode(L, x0, merge({ logical: x0.heap ? 'RID Lookup' : 'Key Lookup', seek: x0.heap ? 'RID строки из индекса' : x0.cols.map(function (c) { return c.name; }).join(', ') + ' из индекса', output: outNames(L), rowsRead: o.execs, reads: o.execs * (x0.heap ? 1 : Math.max(1, sz0.depth)), scans: 0 }, o)));
  }

  // Способы прочитать таблицу, когда все условия известны заранее (константы и переменные)
  function leafAlts(L, E) {
    if (L.alts) return L.alts;
    var t = L.t, S = E.S, cs = L.cs, n = t.rows.length, ixs = usable(L, E), base = indexesOf(t).filter(function (x) { return (x.heap || x.clustered) && !x.disabled; })[0] || indexesOf(t)[0], zb = sizeOf(S, L.db, t, base), alts = [], est = n * combine(cs.map(function (c) { return c.sel; }));
    if (!ixs.length) ixs = indexesOf(t).filter(function (x) { return !x.disabled && !x.filter; });
    L.est = Math.max(n ? 1 : 0, est); L.base = base;
    function inIx(x, c) { var l = ixCols(t, x); return c.cols.every(function (i) { return l.indexOf(i) >= 0; }); }
    function filterFlags(x) { return function () { var f = cond(x.filter.expr, T.tableCtx(S, t)).fn; return t.rows.map(function (r) { return f({ row: r, parent: null }) === true ? 1 : 0; }); }; }
    function scan(x) {
      var cs = csOf(L, x), z = sizeOf(S, L.db, t, x), cs1 = isCs(x), pt = partsOf(L, cs, x), pages = z.pages, rr = z.rows, cov = x.heap || x.clustered || covering(L, x), cand = cs.filter(function (c) { return cov || inIx(x, c); });
      if (cs1 && x.cols.length) { var have = keyIdx(t, x); if (!L.need.every(function (i) { return have.indexOf(i) >= 0; })) return; }
      if (cs1) pages = sum(L.need.length ? L.need : [0], function (i) { return z.cs[i] || 0; });
      if (!cov && !cand.length) return;
      if (pt && z.parts) { pages = sum(pt.list, function (p) { return z.parts[p - 1].pages; }); rr = sum(pt.list, function (p) { return z.parts[p - 1].rows; }); }
      var io = RND + Math.max(0, pages - 1) * SEQ, cpu = cs1 ? CPU1 + rr * CPUR * 0.1 : CPU1 + rr * CPUR, estI = Math.max(1, z.rows * combine(cand.map(function (c) { return c.sel; }))), extra = cov ? 0 : lookupCost(estI, zb);
      var rest = cs.filter(function (c) { return cand.indexOf(c) < 0; });
      alts.push({
        cost: io + cpu + extra, start: Math.min(io + cpu + extra, RND + CPU1), order: cs1 || x.heap || (pt && pt.list.length > 1) ? [] : keyOrder(L, x), scan: true, make: function () {
          var pass = passing(L, cand.concat(x.filter ? [{ flags: filterFlags(x) }] : []));
          var o = baseNode(L, x, { logical: x.heap ? 'Table Scan' : cs1 ? 'Columnstore Index Scan' : x.clustered ? 'Clustered Index Scan' : 'Index Scan', predicate: both(cand.map(function (c) { return c.ast; })), pred: cand, output: cov ? outNames(L) : [], rows: pass.length, estRows: estI, rowsRead: rr, cost: io + cpu, lob: cs1, scans: 1, warnings: warningsOf(L, cand), depth: z.depth,
            reads: !pages ? 0 : pt && z.parts ? sum(pt.list, function (p) { return z.parts[p - 1].pages + Math.max(0, z.parts[p - 1].depth - 1); }) : pages + Math.max(0, z.depth - 1), touch: { rows: pt ? t.rows.filter(function (r) { return pt.list.indexOf(pt.info.of(r)) >= 0; }) : t.rows, out: pass, scan: true } });
          if (pt) { o.partitions = { list: pt.list, count: pt.list.length, total: pt.info.count, col: pt.info.col }; if (pt.list.length !== 1) o.scans = pt.list.length; }
          if (!x.heap && !cs1) o.at = position(L, x, pass, null);
          var nd = mk(L.t.memory ? 'Table Scan' : cs1 ? 'Columnstore Index Scan' : SYS[x.heap ? 'heap' : x.clustered ? 'cl' : 'ix'], o); if (L.ob.kind === 'pseudo') nd.op = nd.logical = same(L.t.pname || L.alias, 'deleted') ? 'Deleted Scan' : 'Inserted Scan';
          if (cov) return nd;
          return withLookup(nd, pass, rest, extra);
        }
      });
    }
    function withLookup(nd, pass, rest, extra) { // найденные в индексе строки дочитываются из таблицы
      var fin = rest.length ? passing(L, rest).filter(function (i) { return this.has(i); }, new Set(pass)).length : pass.length, estF = Math.max(1, nd.estRows * combine(rest.map(function (c) { return c.sel; })));
      var lk = lookupNode(L, base, zb, { execs: pass.length, rows: fin, estRows: estF, cost: extra - nd.estRows * 0.00000418, predicate: both(rest.map(function (c) { return c.ast; })), pred: rest, warnings: warningsOf(L, rest).concat(pass.length > 20 && pass.length * Math.max(1, zb.depth) > zb.pages ? [{ code: 'lookup', text: 'По индексу ' + nd.index + ' найдено строк: ' + pass.length + ', и за остальными столбцами сервер ходил в таблицу столько же раз (' + pass.length * Math.max(1, zb.depth) + ' чтений — больше, чем во всей таблице: ' + zb.pages + '). Добавьте недостающие столбцы в INCLUDE.' }] : []) });
      return mk('Nested Loops', { logical: 'Inner Join', rows: fin, estRows: estF, cost: nd.estRows * 0.00000418, detail: 'для каждой строки индекса — одно обращение к таблице', children: [nd, lk], lookup: true });
    }
    function seek(x) {
      var cs = csOf(L, x), m = match(L, x, cs), z = sizeOf(S, L.db, t, x); if (!m) return;
      var cov = x.clustered || covering(L, x), res = cs.filter(function (c) { return m.used.indexOf(c) < 0; }), ri = res.filter(function (c) { return cov || inIx(x, c); }), rl = res.filter(function (c) { return ri.indexOf(c) < 0; }), pt = partsOf(L, cs, x), np = pt ? Math.max(1, pt.list.length) : 1;
      var es = Math.max(m.unique ? 0.0001 : 1, z.rows * combine(m.used.map(function (c) { return c.sel; }))); if (m.unique) es = Math.min(es, m.seeks); es = Math.max(1, es);
      var lp = Math.max(1, Math.ceil(es / z.perPage)), io = RND * np + (Math.max(lp, Math.min(z.pages, m.seeks + lp - 1)) - 1) * SEQ, cpu = m.seeks * np * CPU1 + es * CPUR, ei = Math.max(1, es * combine(ri.map(function (c) { return c.sel; }))), extra = cov ? 0 : lookupCost(ei, zb);
      alts.push({
        cost: io + cpu + extra, start: Math.min(io + cpu + extra, RND + CPU1), order: np > 1 ? [] : keyOrder(L, x), seek: true, make: function () {
          var fc = x.filter ? [{ flags: filterFlags(x) }] : [], hit = passing(L, m.used.concat(fc)), pass = ri.length ? passing(L, m.used.concat(fc, ri)) : hit, reads = 0, one = m.used.filter(function (c) { return c.sarg.vals && c.sarg.vals.length > 1; });
          function rd(k) { return z.depth ? z.depth + Math.max(0, Math.ceil(k / z.perPage) - 1) : 0; }
          if (one.length === 1) { var ci = one[0].sarg.col, kd = kindOf(t, ci), cnt = {}; hit.forEach(function (i) { var q = T.keyOf(t.rows[i][ci], kd); cnt[q] = (cnt[q] || 0) + 1; }); var ks = Object.keys(cnt); reads = sum(ks, function (q) { return rd(cnt[q]); }) + Math.max(0, m.seeks - ks.length) * z.depth; }
          else reads = pt && z.parts ? sum(pt.list, function (p) { var c = hit.filter(function (i) { return pt.info.of(t.rows[i]) === p; }).length; return z.parts[p - 1].depth + Math.max(0, Math.ceil(c / z.perPage) - 1); }) : m.seeks * z.depth + Math.max(0, Math.ceil(hit.length / z.perPage) - 1);
          var o = baseNode(L, x, { logical: x.clustered ? 'Clustered Index Seek' : 'Index Seek', seek: both(m.used.map(function (c) { return c.ast; })), seekAst: m.used.map(function (c) { return c.ast; }), predicate: both(ri.map(function (c) { return c.ast; })), pred: ri, output: cov ? outNames(L) : [], rows: pass.length, estRows: ei, rowsRead: hit.length, cost: io + cpu, scans: m.unique && m.seeks === 1 ? 0 : m.seeks * np, reads: reads, warnings: warningsOf(L, m.used.concat(ri)), depth: z.depth, touch: { rows: hit.map(function (i) { return t.rows[i]; }), out: pass, seek: m.used } });
          if (pt) o.partitions = { list: pt.list, count: pt.list.length, total: pt.info.count, col: pt.info.col };
          o.at = position(L, x, pass, hit); var nd = mk(x.clustered ? 'Clustered Index Seek' : 'Index Seek', o);
          return cov ? nd : withLookup(nd, pass, rl, extra);
        }
      });
    }
    ixs.forEach(function (x) { if (!hinted(L, 'FORCESEEK')) scan(x); if (!hinted(L, 'FORCESCAN')) seek(x); });
    if (!alts.length) scan(base);
    return L.alts = prune(alts);
  }
  // Сколько строк прочитано в порядке индекса, пока нашлось k подходящих (для TOP)
  function position(L, x, pass, hit) {
    function order(back) {
      var t = L.t, ks = keyIdx(t, x), ds = x.cols, l = (hit || range(0, t.rows.length)).slice().sort(function (a, b) { for (var q = 0; q < ks.length; q++) { var u = t.rows[a][ks[q]], v = t.rows[b][ks[q]], c = u === null ? (v === null ? 0 : -1) : v === null ? 1 : T.cmpVal(u, v, kindOf(t, ks[q])); if (c) return ds[q].desc ? -c : c; } return a - b; }); return back ? l.reverse() : l;
    }
    function at(k, back) {
      var ok = new Set(pass), l = order(back), n = 0;
      for (var i = 0; i < l.length; i++) if (ok.has(l[i]) && ++n === k) return i + 1; return l.length;
    }
    // какие строки успели прочитать: их и заблокирует инструкция с TOP
    at.touch = function (count, back) { var ok = new Set(pass), l = order(back).slice(0, count); return { rows: l.map(function (i) { return L.t.rows[i]; }), out: l.filter(function (i) { return ok.has(i); }) }; };
    return at;
  }

  // Поиск в таблице по значению из другой таблицы: внутренний вход Nested Loops.
  // eqs: [{ base: столбец таблицы, lfn(строка, ctx) → значение, kind, text, l: ast }], nOut — оценка числа внешних строк
  function paramSeeks(L, E, eqs, nOut, o) {
    var t = L.t, S = E.S, n = t.rows.length, base = indexesOf(t).filter(function (x) { return (x.heap || x.clustered) && !x.disabled; })[0] || indexesOf(t)[0], zb = sizeOf(S, L.db, t, base), out = [], semi = o && o.semi;
    function build(x, spool) {
      if (x.heap || isCs(x)) return;
      var used = [], cu = [], ks = keyIdx(t, x), cov, stop = false;
      ks.every(function (k) {
        var e = eqs.filter(function (q) { return q.base === k && used.indexOf(q) < 0; })[0], c = L.cs.filter(function (q) { return q.sarg && !q.sarg.no && !q.sarg.param && q.sarg.type === 'eq' && q.sarg.vals.length <= 1 && q.sarg.col === k; })[0];
        if (e) { used.push(e); return true; } if (c) { cu.push(c); return true; }
        L.cs.forEach(function (q) { if (q.sarg && !q.sarg.no && !q.sarg.param && q.sarg.type === 'range' && q.sarg.col === k) { cu.push(q); stop = true; } }); return false;
      });
      if (!used.length) return;
      var allEq = !stop && used.length + cu.length === ks.length, uniqueHit = x.unique && allEq, z = spool ? null : sizeOf(S, L.db, t, x), ic = ixCols(t, x);
      cov = spool || x.clustered || covering(L, x);
      var res = csOf(L, x).filter(function (c) { return cu.indexOf(c) < 0; }), ri = res.filter(function (c) { return cov || c.cols.every(function (i) { return ic.indexOf(i) >= 0; }); }), rl = res.filter(function (c) { return ri.indexOf(c) < 0; });
      var per = n * combine(cu.map(function (c) { return c.sel; }).concat(used.map(function (q) { var st = statOf(t, q.base); return st.distinct ? 1 / st.distinct : 1; }))); if (uniqueHit) per = Math.min(1, per);
      var pi = per * combine(ri.map(function (c) { return c.sel; })), pf = pi * combine(rl.map(function (c) { return c.sel; })); if (semi) { pi = Math.min(1, pi); pf = Math.min(1, pf); }
      var depth = z ? z.depth : 2, pages = z ? z.pages : Math.max(1, zb.pages), touched = nOut * Math.max(1, per / (z ? z.perPage : 100)), io = distinctPages(touched, pages) * RND, cpu = nOut * CPU1 * 0.55 + nOut * per * CPUR, extra = cov ? 0 : lookupCost(nOut * pi, zb), sp = 0;
      if (spool) { sp = n * 0.0000059 + 0.01 + Math.ceil(n / 100) * SEQ * 2; io = 0; cpu = nOut * CPU1; }
      out.push({
        ix: x, cov: cov, per: pf, cost: io + cpu + extra + sp + (spool ? best(leafAlts(L, E)).cost : 0), unique: uniqueHit, order: keyOrder(L, x), spool: spool,
        make: function (rel) { // rel — внешние строки; считаем совпадения и чтения для каждой
          var seekSet = passing(L, cu), okI = null, okF = null, map = new Map(), fI = ri.map(function (c) { return c.flags(); }), fL = rl.map(function (c) { return c.flags(); });
          seekSet.forEach(function (i) { var r = t.rows[i], k = '', q; for (q = 0; q < used.length; q++) { if (r[used[q].base] === null) return; k += T.keyOf(r[used[q].base], used[q].kind) + '\u0001'; } var a = map.get(k); if (!a) map.set(k, a = { n: 0, i: 0, f: 0, first: 0, rows: [] }); a.n++; okI = fI.every(function (f) { return f[i]; }); okF = okI && fL.every(function (f) { return f[i]; }); if (okI) a.i++; if (okF) { a.f++; if (!a.first) a.first = a.n; } a.rows.push(i); });
          var ex = rel.rows.length, rd = 0, rr = 0, rI = 0, rF = 0, touch = new Set(), pp = z ? z.perPage : 100, nulls = 0;
          rel.rows.forEach(function (r, j) {
            var k = '', q, v, c = { row: r, parent: rel.ctx(j) }; for (q = 0; q < used.length; q++) { v = used[q].lfn(c); if (v === null) { nulls++; return; } k += T.keyOf(v, used[q].kind) + '\u0001'; }
            var a = map.get(k), m = a ? (semi && a.f ? a.first : a.n) : 0; rd += depth + Math.max(0, Math.ceil(m / pp) - 1); rr += m; if (!a) return; a.rows.forEach(function (i) { touch.add(i); }); rI += semi ? Math.min(1, a.i) : a.i; rF += semi ? Math.min(1, a.f) : a.f;
          });
          var estS = Math.max(1, nOut * per * (semi ? 1 : 1) * combine(ri.map(function (c) { return c.sel; })));
          var node = mk(spool ? 'Index Spool' : x.clustered ? 'Clustered Index Seek' : 'Index Seek', baseNode(L, x, {
            logical: spool ? 'Eager Spool' : x.clustered ? 'Clustered Index Seek' : 'Index Seek', seek: used.map(function (q) { return say(q.r) + ' = ' + say(q.l); }).concat(cu.map(function (c) { return say(c.ast); })).join(' AND '), seekAst: used.map(function (q) { return { type: 'cmp', op: '=', left: q.r, right: q.l }; }).concat(cu.map(function (c) { return c.ast; })), predicate: both(ri.map(function (c) { return c.ast; })), pred: ri, output: cov ? outNames(L) : [],
            rows: rI, estRows: Math.max(1, nOut * pi) || estS, rowsRead: rr, execs: ex, scans: uniqueHit ? 0 : ex, reads: rd, cost: io + cpu + sp, depth: depth, warnings: warningsOf(L, cu.concat(ri)), touch: { rows: Array.from(touch).map(function (i) { return t.rows[i]; }), seek: cu, param: true }
          }));
          if (spool) {
            node.work = { scans: ex, reads: rd + 2 * n }; node.reads = 0; node.scans = 0; node.index = ''; var src = best(leafAlts(L, E)).make(); src.reads = src.reads; node.children = [src]; node.touch = null; node.rowsRead = null;
            node.warnings.push({ code: 'spool', text: 'Подходящего индекса нет, и сервер строит временный индекс по ' + used.map(function (q) { return t.columns[q.base].name; }).join(', ') + ' в tempdb на время одного запроса (Eager Spool). Постоянный индекс снимет эту работу.' });
          }
          var lk = cov ? null : lookupNode(L, base, zb, { execs: rI, rows: rF, estRows: Math.max(1, nOut * pf), cost: extra, predicate: both(rl.map(function (c) { return c.ast; })), pred: rl, warnings: warningsOf(L, rl) });
          return { seek: node, lookup: lk, rows: rF };
        }
      });
    }
    usable(L, E).forEach(function (x) { build(x, false); });
    if (o && o.spool && eqs.length && n > 50) build({ name: 'spool', cols: uniq(eqs.map(function (q) { return q.base; })).map(function (i) { return { name: t.columns[i].name }; }), include: [], unique: false }, true);
    return out;
  }

  /* ============================================================
     7. СОЕДИНЕНИЯ
     ============================================================ */
  // Разобрать условия соединения: равенства «столбец слева = столбец справа» и остальное.
  // sideOf(ast): 1 — только левые столбцы, 2 — только правые, 0 — константа, 3 и больше — смешанное
  function joinConds(asts, sideOf, L, R, E, res) {
    var o = { eqs: [], res: [], warnings: [] };
    asts.forEach(function (a0) {
      var a = strip(a0);
      if (a.type === 'cmp' && a.op === '=') {
        var x = strip(a.left), y = strip(a.right), sx = sideOf(x), sy = sideOf(y); if (sx === 2 && sy === 1) { var q = x; x = y; y = q; sx = 1; sy = 2; }
        if (sx === 1 && sy === 2) {
          var lc = val(x, ctx(E, L.scope, 'ON')), rc = val(y, ctx(E, R.scope, 'ON')), fl = fam(lc.type), fr = fam(rc.type), kind = fl === 'num' ? 'int' : fl === 'dt' ? 'datetime' : fl;
          if (fl === fr) {
            var e = { l: x, r: y, lfn: lc.fn, rfn: rc.fn, kind: kind, lg: L.at ? L.at(x) : null, rg: R.at ? R.at(y) : null, lb: L.leaf ? leafCol(L, x) : -1, base: R.leaf ? leafCol(R, y) : -1, text: say(x) + ' = ' + say(y) };
            [[L, x], [R, y]].forEach(function (s) { if (s[1].type !== 'col' && some(s[1], function (n) { return n.type === 'col'; })) o.warnings.push({ code: 'func', text: 'Вычисление над столбцом в условии соединения: ' + say(s[1]) + '. Поиск по индексу для такого столбца невозможен.' }); });
            o.eqs.push(e); return;
          }
          o.warnings.push({ code: 'convert', text: 'Соединение по столбцам разных типов: ' + say(x) + ' (' + T.typeName(lc.type) + ') и ' + say(y) + ' (' + T.typeName(rc.type) + '). Сервер переводит один из столбцов в другой тип построчно и не может искать по его индексу.' });
        }
      }
      o.res.push(a0);
    });
    o.resFn = res; return o;
  }
  function leafCol(P, ast) { var g = P.at ? P.at(ast) : null; return g === null || !P.leaf || g.slice === undefined ? -1 : P.leaf.byUid(g); }
  function keyText(e, side) { return e.map(function (x) { return say(side ? x.r : x.l); }).join(', '); }

  // type: inner, left, right, full, semi, anti, cross
  function joinP(L, R, type, J, E, o) {
    o = o || {};
    var eq = J.eqs, alts = [], hint = o.hint, nested = o.nested, S = E.S;
    function ndv(P, u) { return P.ndv ? P.ndv(u) : Math.max(1, P.est / 3); }
    var sel = eq.length ? combine(eq.map(function (e) { var a = ndv(L, e.lg), b = ndv(R, e.rg); return 1 / Math.max(1, Math.max(a, b)); })) : 1; sel *= Math.pow(0.3, J.res.length ? 1 : 0);
    var inner = Math.max(L.est && R.est ? 1 : 0, L.est * R.est * sel), est = inner;
    if (type === 'left') est = Math.max(L.est, inner); else if (type === 'right') est = Math.max(R.est, inner); else if (type === 'full') est = Math.max(L.est, inner) + Math.max(0, R.est - inner);
    else if (type === 'semi' || type === 'anti') { var fr = eq.length ? Math.min(1, ndv(R, eq[0].rg) / Math.max(1, ndv(L, eq[0].lg))) : 0.5; if (J.res.length) fr *= 0.5; est = Math.max(1, type === 'semi' ? L.est * fr : L.est * (1 - fr)); }
    var get = lazy(function () { return joinRows(L.get(), R.get(), type, J, nested); });
    var P = { est: est, get: get, up: L.up || R.up };
    P.act = function () { return get().rows.length; };
    var NAME = { inner: 'Inner Join', cross: 'Inner Join', left: 'Left Outer Join', right: 'Right Outer Join', full: 'Full Outer Join', semi: 'Left Semi Join', anti: 'Left Anti Semi Join' }, SWAP = { inner: 'Inner Join', left: 'Right Outer Join', right: 'Left Outer Join', full: 'Full Outer Join', semi: 'Right Semi Join', anti: 'Right Anti Semi Join' };
    function resText(all) { return both(all ? eq.map(function (e) { return { type: 'cmp', op: '=', left: e.l, right: e.r }; }).concat(J.res) : J.res); }
    var W = J.warnings.slice(); if (type === 'cross' || (!eq.length && !J.res.length && type === 'inner')) { if (L.est * R.est > 1000 && o.comma) W.push({ code: 'nojoin', text: 'Нет условия соединения: каждая строка одной таблицы соединяется с каждой строкой другой. Если это не задумано, допишите ON или условие в WHERE.' }); }
    // --- хеш-соединение
    if (eq.length && (!hint || hint === 'HASH')) {
      var la = best(L.alts), ra = best(R.alts), swap = R.est < L.est || (R.est === L.est && type === 'right'), c = 0.0177 + Math.min(L.est, R.est) * 0.0000155 + Math.max(L.est, R.est) * 0.0000057 + est * 0.000001;
      alts.push({ cost: la.cost + ra.cost + c, start: swap ? ra.cost : la.cost, order: [], make: function () {
        var a = la.make(), b = ra.make(); return mk('Hash Match', { logical: swap ? SWAP[type] : NAME[type], rows: P.act(), estRows: est, cost: c, arg: 'HASH:(' + keyText(eq, swap) + ')=(' + keyText(eq, !swap) + ')', detail: 'хеш-таблица по ' + keyText(eq, swap) + ', проверка по ' + keyText(eq, !swap), predicate: resText(), warnings: W, children: swap ? [b, a] : [a, b] });
      } });
    }
    // --- соединение слиянием: оба входа отсортированы по ключу
    if (eq.length && type !== 'cross' && (!hint || hint === 'MERGE')) {
      var lu = eq.map(function (e) { return e.lg; }), ru = eq.map(function (e) { return e.rg; });
      if (lu.every(Boolean) && ru.every(Boolean)) {
        var many = !isUnique(L, lu) && !isUnique(R, ru), cm = 0.0056 + (L.est + R.est) * 0.0000033 + (many ? 0.02 + Math.min(L.est, R.est) * 0.00002 : 0);
        var sorted = function (Q, us, alt, want) { var h = want ? null : grouped(alt.order, us, Q); return h || (want && ordered(alt.order, want, Q) === 1) ? alt : null; };
        L.alts.forEach(function (a) {
          var h = grouped(a.order, lu, L), sa = a; if (!h) { if (hint !== 'MERGE' || a !== best(L.alts)) return; h = lu.map(function (u) { return { u: u, desc: false }; }); sa = sortAlt(a, L, h, 'Sort'); }
          var want = h.filter(function (x) { return lu.indexOf(rep(L, x.u)) >= 0 || lu.indexOf(x.u) >= 0; }).map(function (x) { var i = lu.indexOf(x.u); if (i < 0) i = lu.indexOf(rep(L, x.u)); return { u: ru[i], desc: x.desc }; });
          var rb = R.alts.map(function (r) { return sorted(R, ru, r, want) || (hint === 'MERGE' || R.est < 2000 ? sortAlt(r, R, want, 'Sort') : null); }).filter(Boolean); if (!rb.length) return;
          var r = best(rb); alts.push({ cost: sa.cost + r.cost + cm, start: 0, order: sa.order, nb: sa.nb, make: function () { return mk('Merge Join', { logical: NAME[type], rows: P.act(), estRows: est, cost: cm, arg: 'MERGE:(' + keyText(eq, false) + ')=(' + keyText(eq, true) + ')', detail: 'оба входа отсортированы по ключу: ' + eq.map(function (e) { return e.text; }).join(', ') + (many ? '; повторы есть с обеих сторон (Many to Many)' : ''), predicate: resText(), warnings: W, children: [sa.make(), r.make()] }); } });
        });
      }
    }
    // --- вложенные циклы: поиск по индексу для каждой строки внешнего входа
    function loops(A, B, flip) {
      if (hint && hint !== 'LOOP') return;
      var ty = flip ? (type === 'right' ? 'left' : type) : type, semi = ty === 'semi' || ty === 'anti'; if (ty === 'right' || ty === 'full' || (flip && (ty === 'semi' || ty === 'anti' || type === 'left'))) return;
      var es = eq.map(function (e) { return flip ? { base: e.lb, lfn: e.rfn, kind: e.kind, l: e.r, r: e.l } : { base: e.base, lfn: e.lfn, kind: e.kind, l: e.l, r: e.r }; }).filter(function (e) { return e.base >= 0; });
      A.alts.forEach(function (a) {
        if (B.leaf && es.length && !B.leaf.tagged) paramSeeks(B.leaf, E, es, A.est, { semi: semi && !J.res.length }).forEach(function (p) {
          var c = A.est * Math.max(1, p.per) * 0.00000418; alts.push({ cost: a.cost + p.cost + c, start: a.start, order: a.order, nb: a.nb, make: function () {
            var x = a.make(), y = p.make(A.get()), rows = P.act(), lg = semi || ty === 'left' ? NAME[ty] : 'Inner Join', dt = 'для каждой строки верхнего входа — поиск по ' + es.map(function (e) { return say(e.l); }).join(', '), outer = 'OUTER REFERENCES:(' + es.map(function (e) { return say(e.l); }).join(', ') + ')';
            if (!y.lookup) return mk('Nested Loops', { logical: lg, rows: rows, estRows: est, cost: c, arg: outer, detail: dt, predicate: resText(), warnings: W, children: [x, y.seek] });
            return mk('Nested Loops', { logical: lg, rows: rows, estRows: est, cost: c / 2, detail: 'для каждой строки индекса — одно обращение к таблице', predicate: resText(), warnings: W, lookup: true, children: [mk('Nested Loops', { logical: lg, rows: ty === 'left' ? Math.max(rows, y.seek.rows) : y.seek.rows, estRows: Math.max(est, y.seek.estRows), cost: c / 2, arg: outer, detail: dt, children: [x, y.seek] }), y.lookup] });
          } });
        });
      });
      // внутренний вход перечитывается целиком: маленькая таблица или условие без равенства
      var ia = best(B.alts), a1 = best(A.alts), re = Math.max(0, A.est - 1) * (CPU1 + (B.leaf ? B.leaf.t.rows.length : B.est) * CPUR), cj = A.est * B.est * 0.00000418;
      if (!B.tagged) alts.push({ cost: a1.cost + ia.cost + re + cj, start: a1.start, order: a1.order, nb: a1.nb, make: function () {
        var x = a1.make(), y = ia.make(), k = A.act(), first = y.cost; if (k !== 1) times(y, k, 1); each(y, function (q) { q.estRows *= Math.max(1, A.est); }); y.cost = first === y.cost ? y.cost + re : y.cost; return mk('Nested Loops', { logical: semi || ty === 'left' ? NAME[ty] : 'Inner Join', rows: P.act(), estRows: est, cost: cj, detail: k === 1 ? 'внутренний вход читается один раз' : 'внутренний вход читается заново для каждой строки верхнего', predicate: resText(true), warnings: W, children: [x, y] });
      } });
    }
    loops(L, R, false); if (type === 'inner' || type === 'cross' || type === 'right') loops(R, L, true);
    if (!alts.length) { if (hint) return joinP(L, R, type, J, E, merge(o, { hint: null })); throw err(8622, 'Обработчик запросов не смог создать план запроса.'); }
    P.alts = prune(alts);
    // свойства результата
    if (type === 'semi' || type === 'anti') { inherit(P, L); return P; }
    P.g = L.g.concat(R.g); P.cols = L.cols.concat(R.cols); P.scope = new Scope(P.cols, o.ps); P.at = o.at; P.consts = merge(L.consts || {}, R.consts || {}); P.eqv = merge(L.eqv || {}, R.eqv || {});
    if (type === 'inner') eq.forEach(function (e) { if (e.lg && e.rg) { var r = rep(P, e.lg), q = rep(P, e.rg); if (r === q) return; Object.keys(P.eqv).forEach(function (k) { if (P.eqv[k] === q) P.eqv[k] = r; }); P.eqv[q] = r; P.eqv[e.rg] = r; if (P.consts[q]) P.consts[r] = 1; } });
    P.uniq = []; if (eq.length) { var ur = isUnique(R, eq.map(function (e) { return e.rg; })), ul = isUnique(L, eq.map(function (e) { return e.lg; })); if (ur) P.uniq = P.uniq.concat(L.uniq || []); if (ul) P.uniq = P.uniq.concat(R.uniq || []); }
    P.ndv = function (u) { return Math.min(P.est, has(L, u) ? ndv(L, u) : ndv(R, u)); }; P.has = function (u) { return has(L, u) || has(R, u); };
    return P;
  }
  function has(P, u) { return P.has ? P.has(u) : false; }
  function rep(P, u) { return P.eqv && P.eqv[u] || u; }
  function isUnique(P, us) { return (P.uniq || []).some(function (k) { return k.every(function (u) { return us.indexOf(u) >= 0; }); }); }
  function inherit(P, L) { ['g', 'cols', 'scope', 'at', 'consts', 'eqv', 'uniq', 'ndv', 'has'].forEach(function (k) { P[k] = L[k]; }); }

  // Настоящее соединение строк
  function joinRows(l, r, type, J, nested) {
    var eq = J.eqs, map = null, all = null, out = [], tags = l.o || (r.o && !nested) ? [] : null, up = l.o ? l.up : r.up, bothT = l.o && r.o && !nested, res = J.resFn ? J.resFn() : null, hitR = type === 'right' || type === 'full' ? new Uint8Array(r.rows.length) : null, nl = l.rows[0] ? l.rows[0].length : J.nl || 0, nr = r.rows[0] ? r.rows[0].length : J.nr || 0, work = 0;
    function push(row, i, j) { out.push(row); if (tags) tags.push(l.o ? l.o[i] : r.o[j]); }
    if (eq.length) { map = new Map(); r.rows.forEach(function (x, j) { var c = { row: x, parent: r.ctx(j) }, k = bothT ? r.o[j] + '\u0001' : ''; for (var q = 0; q < eq.length; q++) { var v = eq[q].rfn(c); if (v === null) return; k += T.keyOf(v, eq[q].kind) + '\u0001'; } var a = map.get(k); if (a) a.push(j); else map.set(k, [j]); }); }
    else all = range(0, r.rows.length);
    l.rows.forEach(function (x, i) {
      var c = { row: x, parent: l.ctx(i) }, k = bothT ? l.o[i] + '\u0001' : '', list = all, hit = false;
      if (map) { for (var q = 0; q < eq.length; q++) { var v = eq[q].lfn(c); if (v === null) { k = null; break; } k += T.keyOf(v, eq[q].kind) + '\u0001'; } list = k === null ? [] : map.get(k) || []; }
      if ((work += list.length) > 3000000 || out.length > 1500000) big();
      for (var j = 0; j < list.length; j++) {
        var y = r.rows[list[j]]; if (bothT && !map && l.o[i] !== r.o[list[j]]) continue;
        if (res && res(x, y, c) !== true) continue;
        hit = true; if (hitR) hitR[list[j]] = 1; if (type === 'semi' || type === 'anti') break; push(x.concat(y), i, list[j]);
      }
      if (type === 'semi' ? hit : type === 'anti' ? !hit : !hit && (type === 'left' || type === 'full')) push(type === 'semi' || type === 'anti' ? x : x.concat(new Array(nr).fill(null)), i, -1);
    });
    if (hitR) r.rows.forEach(function (y, j) { if (!hitR[j]) push(new Array(nl).fill(null).concat(y), -1, j); });
    return new Rel(out, tags, tags ? up : null);
  }

  /* ---------------- Сортировка ---------------- */
  function sortCost(n) { n = Math.max(1, n); return 0.0112613 + 0.0001 + n * Math.log(n + 1) / Math.LN2 * 0.0000044; }
  function sortText(P, order) { return order.map(function (x) { return (P.label ? P.label(x.u) : x.u) + (x.desc ? ' DESC' : ''); }).join(', '); }
  function sortAlt(a, P, order, logical, o) {
    var k = P.runs || 1, c = k * sortCost(P.est / k); o = o || {};
    return { cost: a.cost + c, start: a.cost + c, order: order, nb: true, make: function () { var ch = a.make(), rows = o.act ? o.act() : P.act(); return mk('Sort', { logical: logical || 'Sort', rows: rows, estRows: o.est || P.est, cost: c, detail: sortText(P, order), blocking: true, execs: ch.execs > 1 && P.runs ? P.runsAct() : 1, warnings: o.warnings, children: [ch] }); } };
  }

  /* ============================================================
     8. БЛОК SELECT
     ============================================================ */
  function conjInfo(ast, scope) {
    var r = { ast: ast, g: [], outer: false, sub: false };
    walk(ast, function (n, inSub) { if (n.type === 'query') r.sub = true; if (n.type !== 'col' || inSub) return; var q = X.tryResolve(scope, n.parts); if (!q) return; if (q.depth) r.outer = true; else r.g.push(q.idx); });
    r.g = uniq(r.g); return r;
  }
  // Отбрасывает ли условие строки, где столбцы этой таблицы пустые (тогда LEFT JOIN превращается в INNER)
  function rejects(c, lo, hi) {
    var a = strip(c.ast); if (c.sub || !c.g.some(function (g) { return g >= lo && g < hi; })) return false;
    if (some(a, function (n) { return n.type === 'case' || n.type === 'or' || n.type === 'not' || (n.type === 'func' && /^(ISNULL|COALESCE|IIF|CONCAT|CONCAT_WS|NULLIF|CHOOSE)$/.test(n.name)); })) return false;
    if (a.type === 'isnull') return !!a.not; return a.type === 'cmp' || a.type === 'between' || a.type === 'like' || (a.type === 'in' && !!a.list);
  }

  // FROM и WHERE. o: { need: [ast…], star, tag — внешний набор строк, если блок выполняется для каждой его строки, split — вернуть условия с внешними столбцами }
  function fromWhere(core, E, ps, o) {
    var S = E.S, block = 'b' + (++E.root.no), full = X.compileFromList(core.from, E.env, ps), scope = new Scope(full.cols, ps), needG = {}, corr = [], after = [], F = { block: block, scope: scope, full: full };
    function uid(g) { return block + ':' + g; }
    function at(ast) { ast = strip(ast); if (ast.type !== 'col') return null; var r = X.tryResolve(scope, ast.parts); return r && !r.depth ? uid(r.idx) : null; }
    F.at = at; F.uidOf = function (ast) { return at(ast) || block + '~' + T.exprKey(strip(ast)); };
    // дерево FROM с номерами столбцов
    function build(n, lo, sc) {
      if (n.type === 'join') { var L = build(n.left, lo, sc), ap = /APPLY/.test(n.kind), R = build(n.right, L.hi, ap ? new Scope(full.cols.slice(lo, L.hi), sc) : sc); return { join: true, kind: n.kind, on: n.on, hint: n.hint, L: L, R: R, lo: lo, hi: R.hi, sc: sc }; }
      return { unit: n, lo: lo, hi: lo + X.compileSource(n, E.env, sc).cols.length, sc: sc };
    }
    var tr = null, conj = core.where ? X.flattenAnd(core.where, []).map(function (a) { return conjInfo(a, scope); }) : [];
    core.from.forEach(function (n) { var b = build(n, tr ? tr.hi : 0, ps); tr = tr ? { join: true, kind: 'CROSS', comma: true, L: tr, R: b, lo: 0, hi: b.hi } : b; });
    (function fix(t) { // LEFT JOIN + WHERE по правой таблице = INNER JOIN
      if (!t.join) return; var l = conj.some(function (c) { return rejects(c, t.L.lo, t.L.hi); }), r = conj.some(function (c) { return rejects(c, t.R.lo, t.R.hi); });
      if (t.kind === 'LEFT' && r) { t.kind = 'INNER'; t.was = 'LEFT'; } else if (t.kind === 'RIGHT' && l) { t.kind = 'INNER'; t.was = 'RIGHT'; } else if (t.kind === 'FULL' && (l || r)) t.kind = l && r ? 'INNER' : l ? 'LEFT' : 'RIGHT';
      if (t.was) F.turned = { code: 'outer', text: t.was + ' JOIN выполнен как INNER JOIN: условие в WHERE на необязательную таблицу отбрасывает строки без пары. Если они нужны, перенесите условие в ON.' };
      fix(t.L); fix(t.R);
    })(tr);
    // какие столбцы вообще нужны
    function want(ast, subOnly) { walk(ast, function (n, inSub) { if (n.type !== 'col' || (inSub ? n.parts.length < 2 : subOnly)) return; var r = X.tryResolve(scope, n.parts); if (r && !r.depth) needG[r.idx] = (needG[r.idx] || 0) + 1; }); }
    // столбцы из условий считаются отдельно: условие, проверенное при чтении таблицы, выше по плану не нужно
    function wantConj(ast) { if (ast) X.flattenAnd(ast, []).forEach(function (a) { conjInfo(a, scope).g.forEach(function (g) { needG[g] = (needG[g] || 0) + 1; }); want(a, true); }); }
    (o.need || []).forEach(function (a) { want(a); }); wantConj(core.where); (function ons(t) { if (t.join) { wantConj(t.on); ons(t.L); ons(t.R); } })(tr);
    (o.stars || []).forEach(function (s) { full.cols.forEach(function (c, i) { if (!c.nostar && (!s.qualifier || c.alias === low(s.qualifier))) needG[i] = (needG[i] || 0) + 1; }); });

    function props(P, lo, hi) { P.g = range(lo, hi); P.cols = full.cols.slice(lo, hi); P.scope = new Scope(P.cols, ps); P.at = at; P.has = function (u) { var p = String(u).split(':'); return p[0] === block && +p[1] >= lo && +p[1] < hi; }; P.label = label; return P; }
    function label(u) { var p = String(u).split(':'), i = +p[1]; return p[0] === block && full.cols[i] ? (full.cols[i].adisp && many ? full.cols[i].adisp + '.' : '') + full.cols[i].name : String(u).split('~').pop(); }
    var many = tr.join;
    // одна таблица
    function leafP(L, t, cs) {
      var own = {}; cs.forEach(function (c) { c.g.forEach(function (g) { own[g] = (own[g] || 0) + 1; }); });
      var need = range(t.lo, t.hi).filter(function (g) { return (needG[g] || 0) > (own[g] || 0); }).map(function (g) { return L.cols[g - t.lo].i; }), asts = cs.map(function (c) { return mapCols(c.ast, function (n) { var r = X.tryResolve(scope, n.parts); if (!r || r.depth || r.idx < t.lo || r.idx >= t.hi) return n; return { type: 'col', parts: [L.alias, L.t.columns[L.cols[r.idx - t.lo].i].name], line: n.line }; }); });
      L.solo = !many; leafInit(L, E, ps, asts, need, block, t.lo); L.byUid = function (u) { var g = +String(u).split(':')[1] - t.lo; return L.cols[g] ? L.cols[g].i : -1; };
      var par = o.tag ? L.cs.filter(function (c) { return c.outer; }) : [], same1 = L.cols.length === L.t.columns.length && L.cols.every(function (c, i) { return c.i === i; });
      function visible(r) { return same1 ? r : L.cols.map(function (c) { return r[c.i]; }); }
      var P = props({ leaf: L, consts: {}, eqv: {}, uniq: [] }, t.lo, t.hi);
      if (par.length) return tagged(L, P, par, visible);
      P.alts = leafAlts(L, E); P.est = L.est; P.get = lazy(function () { return new Rel(passing(L, L.cs).map(function (i) { return visible(L.t.rows[i]); })); }); P.act = function () { return P.get().rows.length; };
      P.ndv = function (u) { var i = L.byUid(u); return i < 0 ? P.est : Math.max(1, Math.min(P.est, statOf(L.t, i).distinct)); };
      L.cs.forEach(function (c) { var g = c.sarg; if (g && !g.no && g.type === 'eq' && (g.nul || g.vals.length === 1)) P.consts[L.uid(g.col)] = 1; });
      indexesOf(L.t).forEach(function (x) { if (x.unique && !x.filter && !x.disabled) P.uniq.push(keyIdx(L.t, x).map(L.uid)); });
      return P;
    }
    // таблица внутри подзапроса, который выполняется для каждой внешней строки
    function tagged(L, P, par, visible) {
      var out = o.tag, eqs = [], res = []; L.cs = L.cs.filter(function (c) { return par.indexOf(c) < 0; });
      par.forEach(function (c) {
        var a = strip(c.ast), x, y; if (a.type === 'cmp' && a.op === '=') { x = strip(a.left); y = strip(a.right); if (x.base === undefined) { var q = x; x = y; y = q; } if (x.type === 'col' && x.base !== undefined && !some(y, function (n) { return n.base !== undefined; })) { var vc = val(y, ctx(E, ps)), f = fam(vc.type); if (f === fam(L.t.columns[x.base].type)) { eqs.push({ base: x.base, lfn: vc.fn, kind: f === 'num' ? 'int' : f === 'dt' ? 'datetime' : f, l: y, r: x }); return; } } }
        res.push(c);
      });
      var n = out.est, get = lazy(function () {
        var rel = out.get(), ok = passing(L, L.cs), rows = [], tags = [], map = null, work = 0, fr = res.map(function (c) { return c.fn(); });
        if (eqs.length) { map = new Map(); ok.forEach(function (i) { var k = ''; for (var q = 0; q < eqs.length; q++) { var v = L.t.rows[i][eqs[q].base]; if (v === null) return; k += T.keyOf(v, eqs[q].kind) + '\u0001'; } var a = map.get(k); if (a) a.push(i); else map.set(k, [i]); }); }
        rel.rows.forEach(function (r, j) { var c = { row: r, parent: rel.ctx(j) }, k = '', list = ok; if (map) { for (var q = 0; q < eqs.length; q++) { var v = eqs[q].lfn(c); if (v === null) return; k += T.keyOf(v, eqs[q].kind) + '\u0001'; } list = map.get(k) || []; } if ((work += list.length) > 4000000) big(); list.forEach(function (i) { if (fr.every(function (f) { return f({ row: L.t.rows[i], parent: c }) === true; })) { rows.push(visible(L.t.rows[i])); tags.push(j); } }); });
        return new Rel(rows, tags, rel);
      });
      var sr = Math.pow(0.3, res.length), all = leafAlts(L, E), scan = best(all), nS = L.est, alts = [];
      P.est = Math.max(1, n * nS * sr * combine(eqs.map(function (e) { return 1 / Math.max(1, statOf(L.t, e.base).distinct); }))); P.get = get; P.act = function () { return get().rows.length; }; P.tagged = L.tagged = true; P.up = out; P.runs = n; P.runsAct = function () { return out.act(); };
      paramSeeks(L, E, eqs, n, { spool: true }).forEach(function (p) {
        alts.push({ cost: p.cost, start: 0, order: p.order, make: function () { var y = p.make(out.get()), rw = both(res.map(function (c) { return c.ast; })), nd = y.lookup ? mk('Nested Loops', { logical: 'Inner Join', rows: y.rows, estRows: P.est, cost: 0, detail: 'для каждой строки индекса — одно обращение к таблице', lookup: true, children: [y.seek, y.lookup] }) : y.seek; if (rw) { if (y.lookup) { y.lookup.predicate = [y.lookup.predicate, rw].filter(Boolean).join(' AND '); y.lookup.rows = P.act(); } else { nd.predicate = [nd.predicate, rw].filter(Boolean).join(' AND '); } nd.rows = P.act(); } return nd; } });
      });
      alts.push({ cost: scan.cost * Math.max(1, n) * 0.9, start: 0, order: scan.order, make: function () { var k = out.act(), nd = times(scan.make(), k, Math.max(1, n) * 0.9); nd.predicate = [nd.predicate, both(par.map(function (c) { return c.ast; }))].filter(Boolean).join(' AND '); nd.rows = P.act(); return nd; } });
      P.alts = prune(alts); P.ndv = function (u) { var i = L.byUid(u); return i < 0 ? P.est : Math.max(1, Math.min(P.est, statOf(L.t, i).distinct)); };
      eqs.forEach(function (e) { P.consts[L.uid(e.base)] = 1; }); return P;
    }
    // всё, что не таблица: подзапрос, CTE, представление, VALUES, функция…
    function unitP(t, cs) {
      var n = t.unit, L = simple(n, E, 0); if (L) return leafP(L, t, cs);
      var P = props({ consts: {}, eqv: {}, uniq: [] }, t.lo, t.hi), tag = o.tag && correlated(n, E, t.sc) ? o.tag : null, src = lazy(function () { return X.compileSource(n, E.env, t.sc); }), rest = cs, B = null;
      P.get = lazy(function () { if (!tag) return new Rel(src().run(ROOT)); var rel = tag.get(), rows = [], tags = []; rel.rows.forEach(function (r, j) { src().run({ row: r, parent: rel.ctx(j) }).forEach(function (x) { rows.push(x); tags.push(j); }); }); return new Rel(rows, tags, rel); });
      P.act = function () { return P.get().rows.length; }; if (tag) { P.tagged = true; P.up = tag; P.runs = tag.est; P.runsAct = function () { return tag.act(); }; }
      var Q = inner(n, E);
      if (Q) {
        // условия внешнего запроса сервер проталкивает внутрь
        var got = push(Q, cs, t); rest = got.rest; B = planQuery(got.q, Q.E, t.sc, { tag: tag, db: Q.db }); P.est = B.est; P.alts = B.alts.map(function (a) { return { cost: a.cost, start: a.start, order: a.order.map(function (x) { var i = B.uids.indexOf(x.u); return i < 0 ? null : { u: uid(t.lo + i), desc: x.desc }; }), make: a.make }; });
        P.alts.forEach(function (a) { var i = a.order.indexOf(null); if (i >= 0) a.order = a.order.slice(0, i); }); P.alts = prune(P.alts);
        if (got.pushed.length) { var qn = got.q, sc = t.sc, en = Q.E; P.get = lazy(function () { return runTagged(qn, en, sc, tag, Q.db); }); }
        P.uniq = (B.uniq || []).map(function (k) { return k.map(function (u) { return B.uids.indexOf(u); }); }).filter(function (k) { return k.every(function (i) { return i >= 0; }); }).map(function (k) { return k.map(function (i) { return uid(t.lo + i); }); });
      } else other(n, E, P, tag, t.sc);
      P.ndv = function (u) { return P.uniq.some(function (k) { return k.length === 1 && k[0] === u; }) ? P.est : Math.max(1, Math.min(P.est, Math.ceil(P.est / 3))); };
      return rest.length ? filterP(P, rest.map(function (c) { return c.ast; })) : P;
    }
    // Filter — условие, которое нельзя проверить раньше
    function filterP(P, asts, sel) {
      var fn = lazy(function () { var f = asts.map(function (a) { return cond(a, ctx(E, P.scope)).fn; }), r = P.get(), rows = [], tags = r.o ? [] : null; r.rows.forEach(function (x, i) { var c = { row: x, parent: r.ctx(i) }; if (f.every(function (q) { return q(c) === true; })) { rows.push(x); if (tags) tags.push(r.o[i]); } }); return new Rel(rows, tags, r.up); });
      var s = sel || combine(asts.map(function (a) { a = strip(a); return a.type === 'cmp' && a.op === '=' ? 0.1 : a.type === 'isnull' && !a.not ? 0.1 : 0.3; })), Q = { est: Math.max(1, P.est * s), get: fn, act: function () { return fn().rows.length; }, up: P.up, runs: P.runs, runsAct: P.runsAct, tagged: P.tagged, label: P.label }, c = P.est * 0.00000048;
      inherit(Q, P); Q.alts = P.alts.map(function (a) { return { cost: a.cost + c, start: a.start, order: a.order, make: function () { return mk('Filter', { logical: 'Filter', rows: Q.act(), estRows: Q.est, cost: c, predicate: both(asts), children: [a.make()] }); } }; }); return Q;
    }
    F.filterP = filterP;
    function mask(P) { var s = {}; P.g.forEach(function (g) { s[g] = 1; }); return s; }
    function condsFor(L, R, asts) {
      var a = mask(L), b = mask(R), J = joinConds(asts, function (x) { var i = conjInfo(x, scope); return i.sub || i.outer ? 8 : i.g.length ? (i.g.every(function (g) { return a[g]; }) ? 1 : i.g.every(function (g) { return b[g]; }) ? 2 : 3) : 0; }, L, R, E);
      J.nl = L.cols.length; J.nr = R.cols.length;
      if (J.res.length) J.resFn = lazy(function () { var C = ctx(E, new Scope(L.cols.concat(R.cols), ps), 'ON'), f = J.res.map(function (x) { return cond(x, C).fn; }); return function (x, y, c) { var q = { row: x.concat(y), parent: c.parent }; return f.every(function (k) { return k(q) === true; }); }; });
      return J;
    }
    var optHint = /HASH JOIN/.test(E.root.option) ? 'HASH' : /MERGE JOIN/.test(E.root.option) ? 'MERGE' : /LOOP JOIN/.test(E.root.option) ? 'LOOP' : null, force = /FORCE ORDER/.test(E.root.option);
    // Соединить группу таблиц INNER JOIN: порядок выбирает оптимизатор
    function planTree(t, cs) {
      if (t.join && t.kind !== 'INNER' && t.kind !== 'CROSS') {
        var inL = [], inR = [], up = [], on = t.on ? X.flattenAnd(t.on, []).map(function (a) { return conjInfo(a, scope); }) : [], keepL = t.kind !== 'RIGHT' && t.kind !== 'FULL', keepR = t.kind === 'RIGHT', jo = [];
        function inside(c, x) { return c.g.length && !c.sub && c.g.every(function (g) { return g >= x.lo && g < x.hi; }); }
        cs.forEach(function (c) { if (keepL && inside(c, t.L)) inL.push(c); else if ((keepR || t.kind === 'CROSSAPPLY') && inside(c, t.R)) inR.push(c); else up.push(c); });
        if (/APPLY/.test(t.kind)) { var ap = applyP(t, planTree(t.L, inL), inR); return up.length ? filterP(ap, up.map(function (c) { return c.ast; })) : ap; }
        on.forEach(function (c) { if (t.kind === 'LEFT' && inside(c, t.R)) inR.push(c); else if (t.kind === 'RIGHT' && inside(c, t.L)) inL.push(c); else jo.push(c); });
        var A = planTree(t.L, inL), B = planTree(t.R, inR), Pj = joinP(A, B, low(t.kind), condsFor(A, B, jo.map(function (c) { return c.ast; })), E, { hint: t.hint || optHint, ps: ps, at: at }); Pj.label = label;
        return up.length ? filterP(Pj, up.map(function (c) { return c.ast; })) : Pj;
      }
      var us = [], list = cs.slice(), hints = null, comma = false;
      (function fl(x) { if (x.join && (x.kind === 'INNER' || x.kind === 'CROSS')) { fl(x.L); fl(x.R); if (x.on) X.flattenAnd(x.on, []).forEach(function (a) { list.push(conjInfo(a, scope)); }); if (x.hint) hints = x.hint; if (x.comma) comma = true; } else us.push(x); })(t);
      us.forEach(function (u) { u.cs = []; }); var multi = [];
      list.forEach(function (c) { var hit = us.filter(function (u) { return c.g.some(function (g) { return g >= u.lo && g < u.hi; }); }); if (hit.length === 1 && !c.sub) hit[0].cs.push(c); else if (hit.length > 1 && !c.sub) multi.push(c); else after.push(c); });
      var Ps = us.map(function (u) { return u.join ? planTree(u, u.cs) : unitP(u, u.cs); }); if (Ps.length === 1) return Ps[0];
      // многостороннее соединение: от каждой таблицы жадно добавляем ту, что даёт меньше строк
      function connect(A, B, left) {
        var have = mask(A); B.g.forEach(function (g) { have[g] = 1; }); var use = left.filter(function (c) { return c.g.every(function (g) { return have[g]; }); }), linked = use.length > 0;
        var P = joinP(A, B, use.length ? 'inner' : 'cross', condsFor(A, B, use.map(function (c) { return c.ast; })), E, { hint: hints || optHint, ps: ps, at: at, comma: comma }); P.label = label; return { P: P, use: use, linked: linked };
      }
      function run(i0) {
        var cur = Ps[i0], rest = range(0, Ps.length).filter(function (i) { return i !== i0; }), left = multi.slice();
        while (rest.length) {
          var pick = null; (hints || force ? rest.slice(0, 1) : rest).forEach(function (i) { var r = connect(cur, Ps[i], left); if (!pick || (r.linked && !pick.r.linked) || (r.linked === pick.r.linked && (r.P.est < pick.r.P.est * 0.999 || (Math.abs(r.P.est - pick.r.P.est) <= pick.r.P.est * 0.001 && best(r.P.alts).cost < best(pick.r.P.alts).cost)))) pick = { i: i, r: r }; });
          cur = pick.r.P; rest = rest.filter(function (i) { return i !== pick.i; }); left = left.filter(function (c) { return pick.r.use.indexOf(c) < 0; });
        }
        return cur;
      }
      var res = hints || force || Ps.length === 2 ? [run(0)] : range(0, Math.min(Ps.length, 7)).map(run);
      return res.reduce(function (a, b) { return best(b.alts).cost < best(a.alts).cost * 0.999 ? b : a; });
    }
    // CROSS / OUTER APPLY: правая часть выполняется для каждой строки слева
    function applyP(t, A, cs) {
      var n = t.R.unit, outer = t.kind === 'OUTERAPPLY', isUnit = !!n, corrd = !isUnit || correlated(n, E, t.R.sc);
      var tv = isUnit ? n : null, sub = { type: 'core', items: [{ type: 'star' }], from: [tv || { type: 'join' }], where: null }, up = { get: A.get, act: A.act, est: A.est };
      if (!isUnit) throw err(50004, 'План для такого APPLY не строится.');
      if (!corrd) { var B0 = unitP(t.R, cs); var j0 = joinP(A, B0, outer ? 'left' : 'cross', condsFor(A, B0, []), E, { ps: ps, at: at }); j0.label = label; return j0; }
      var lsc = t.R.sc, Q = inner(n, E), R = { alts: null }, P = props({ consts: A.consts, eqv: A.eqv, uniq: [] }, t.lo, t.hi), src = lazy(function () { return X.compileSource(n, E.env, lsc); });
      var rel = lazy(function () { var a = A.get(), rows = [], tags = []; a.rows.forEach(function (r, j) { src().run({ row: r, parent: a.ctx(j) }).forEach(function (x) { rows.push(x); tags.push(j); }); }); return new Rel(rows, tags, a); });
      if (Q) { var asLeaf = null, Bq = planQuery(Q.q, Q.E, lsc, { tag: up, db: Q.db, names: Q.names }); R.alts = Bq.alts; R.est = Bq.est; } else { R.act = function () { return rel().rows.length; }; R.runs = A.est; R.runsAct = A.act; other(n, E, R, up, lsc); }
      P.get = lazy(function () { var a = A.get(), r = rel(), out = [], tags = a.o ? [] : null, w = t.R.hi - t.R.lo, by = []; r.o.forEach(function (j, i) { (by[j] = by[j] || []).push(i); }); a.rows.forEach(function (x, j) { var l = by[j]; if (l) l.forEach(function (i) { out.push(x.concat(r.rows[i])); if (tags) tags.push(a.o[j]); }); else if (outer) { out.push(x.concat(new Array(w).fill(null))); if (tags) tags.push(a.o[j]); } }); return new Rel(out, tags, a.up); });
      P.act = function () { return P.get().rows.length; }; P.est = outer ? Math.max(A.est, R.est) : R.est; P.ndv = function (u) { return Math.max(1, Math.min(P.est, has(A, u) ? A.ndv(u) : P.est)); }; P.up = A.up;
      var b = best(R.alts), c = P.est * 0.00000418; P.alts = A.alts.map(function (a) { return { cost: a.cost + b.cost + c, start: a.start, order: a.order, make: function () { return mk('Nested Loops', { logical: outer ? 'Left Outer Join' : 'Inner Join', rows: P.act(), estRows: P.est, cost: c, detail: 'правая часть APPLY выполняется для каждой строки слева', children: [a.make(), b.make()] }); } }; });
      return cs.length ? filterP(P, cs.map(function (c) { return c.ast; })) : P;
    }
    if (o.split) conj = conj.filter(function (c) { if (c.outer && !c.sub) { corr.push(c.ast); return false; } return true; });
    var P = planTree(tr, conj);
    // условия с подзапросами: EXISTS и IN — полусоединения, остальное — Filter
    after.forEach(function (c) {
      if (c.sub) { P = semiOr(P, c, E, F); return; }
      if (!c.outer && !some(c.ast, function (n) { return n.type === 'var'; })) { try { if (cond(c.ast, ctx(E, scope)).fn(ROOT) !== true) F.never = true; else return; } catch (e) { } }
      P = filterP(P, [c.ast], 0.5); P.alts.forEach(function (a) { var m = a.make; a.make = function () { var n = m(); n.detail = 'условие не зависит от таблиц: проверяется один раз, до чтения'; return n; }; });
    });
    F.P = P; F.corr = corr; if (F.turned) P.turned = F.turned; return F;
  }
  function correlated(n, E, sc) { if (!sc) return false; try { X.compileSource(n, E.env, null); return false; } catch (e) { return true; } }
  // Запрос внутри узла FROM: { q, E, names, db }
  function inner(n, E) {
    var S = E.S;
    if (n.type === 'derived') return { q: n.query, E: E, names: n.cols };
    if (n.type === 'table') {
      if (n.asof) return null;
      var c = n.parts.length === 1 ? E.cte(low(n.name)) : null; if (c) return c.rec ? null : { q: c.query, E: c.E, names: c.cols, cte: n.name };
      var ob = T.findSource(n, S); if (ob.view) return { q: ob.view.query, E: E.fresh(), names: ob.view.cols, db: ob.db, view: ob.view.name };
    }
    return null;
  }
  // Протолкнуть условия внешнего запроса внутрь: в WHERE простого запроса или по столбцам группировки
  function push(Q, cs, t) {
    var q = Q.q, core = q.body, o = { q: q, rest: cs, pushed: [] };
    if (!cs.length || q.forJson || q.forXml || core.type !== 'core' || !core.from || core.top || q.offset || core.having && !core.groupBy) return o;
    var grouped1 = core.groupBy, win = core.items.some(function (it) { return it.expr && some(it.expr, function (n) { return !!n.over; }); }), agg = core.items.some(function (it) { return it.expr && isAgg(it.expr); });
    if ((agg && !grouped1) || win || (grouped1 && !grouped1.every(function (x) { return x.expr; })) || core.items.some(function (it) { return it.type === 'star'; })) return o;
    var map = core.items.map(function (it) { return it.expr; }), rest = [], add = [];
    cs.forEach(function (c) {
      var ok = !c.sub && !c.outer && c.g.every(function (g) { var e = map[g - t.lo]; return e && !hasSub(e) && !isAgg(e) && (!grouped1 || grouped1.some(function (x) { return T.exprKey(strip(x.expr)) === T.exprKey(strip(e)); })); });
      if (!ok) { rest.push(c); return; } var it = 0, order = []; walk(c.ast, function (n) { if (n.type === 'col') order.push(n); });
      add.push(mapCols(c.ast, function (n) { var i = c.byName && c.byName(n); if (i === undefined) i = names(n); return i >= 0 ? { type: 'paren', expr: map[i], line: n.line } : n; }));
      function names(n) { var l = low(n.parts[n.parts.length - 1]), list = Q.names ? Q.names.map(low) : core.items.map(function (x) { return low(x.alias || (x.expr && strip(x.expr).type === 'col' ? strip(x.expr).parts.slice(-1)[0] : '')); }); return list.indexOf(l); }
    });
    if (!add.length) return o;
    var w = core.where; add.forEach(function (a) { w = w ? { type: 'and', left: w, right: a } : a; });
    o.q = merge(q, { body: merge(core, { where: w }) }); o.rest = rest; o.pushed = add; return o;
  }
  function runTagged(q, E, sc, tag, db) {
    var S = E.S, od = S.db; if (db) S.db = db;
    try {
      var p = X.compileQuery(q.forDoc ? merge(q, { orderBy: null }) : q, E.env, sc, { inner: true }); if (!tag) return new Rel(p.run(ROOT));
      var rel = tag.get(), rows = [], tags = []; rel.rows.forEach(function (r, j) { p.run({ row: r, parent: rel.ctx(j) }).forEach(function (x) { rows.push(x); tags.push(j); }); }); return new Rel(rows, tags, rel);
    } finally { S.db = od; }
  }
  // Источники, у которых нет своего запроса внутри
  function other(n, E, P, tag, sc) {
    var S = E.S, k = tag ? tag.est : 1;
    function leaf(op, est, o) { P.est = Math.max(1, est * k); P.alts = [{ cost: o.cost || CPU1, start: 0, order: [], make: function () { var ch = o.children ? o.children() : [], nd = mk(op, merge({ logical: op, rows: P.act(), estRows: P.est, cost: o.cost || CPU1, execs: tag ? P.runsAct() : 1 }, merge(o, { children: ch, cost: o.cost || CPU1 }))); return nd; } }]; }
    if (n.type === 'values') return leaf('Constant Scan', n.rows.length, { detail: 'строк в списке VALUES: ' + n.rows.length });
    if (n.type === 'pivot' || n.type === 'unpivot') {
      var core = { type: 'core', items: [{ type: 'star' }], from: [n.source], where: null }, B = planQuery({ type: 'query', body: core }, E, sc, { tag: tag }), a = best(B.alts), piv = n.type === 'pivot', c = piv ? sortCost(B.est) : B.est * 0.000001;
      P.est = piv ? Math.max(1, Math.sqrt(B.est)) : B.est * n.list.length;
      P.alts = [{ cost: a.cost + c, start: a.cost + c, order: [], make: function () { var s = a.make(); return piv ? mk('Stream Aggregate', { logical: 'Aggregate', rows: P.act(), estRows: P.est, cost: 0, detail: 'PIVOT: ' + n.agg + '(' + say(n.arg) + ') по значениям ' + n.list.map(function (x) { return x.name; }).join(', '), children: [mk('Sort', { logical: 'Sort', rows: s.rows, estRows: B.est, cost: c, detail: 'столбцы группировки', blocking: true, children: [s] })] }) : mk('Nested Loops', { logical: 'Left Outer Join', rows: P.act(), estRows: P.est, cost: c, detail: 'UNPIVOT: каждая строка превращается в ' + n.list.length, children: [s, mk('Constant Scan', { logical: 'Constant Scan', rows: s.rows * n.list.length, estRows: P.est, execs: s.rows, cost: CPU1 })] }); } }]; return;
    }
    if (n.type === 'tvf') {
      var f = n.parts && T.findMod(S, n.parts, 'func', n.line), m = f && f.m;
      if (m && m.ftype === 'inline') { // встроенная функция раскрывается, как представление с параметрами
        var ov = S.vars, od = S.db, v = {}, first = tag ? tag.get().rows[0] : [], cx = tag ? { row: first || [], parent: tag.get().rows.length ? tag.get().ctx(0) : ROOT } : ROOT;
        m.params.forEach(function (p, i) { var x = null; try { var vc = n.args[i] ? val(n.args[i], ctx(E, sc || new Scope([], null), 'FROM')) : null; x = vc ? T.convert(vc.fn(cx), vc.type, p.type, {}) : null; } catch (e) { } v[low(p.name)] = { name: p.name, type: p.type, value: x }; });
        var E2 = E.fresh(), res; E2.sniff = true; S.vars = v; S.db = f.db; try { res = planQuery(m.query, E2, null, {}); var ba = best(res.alts), node = ba.make(); } finally { S.vars = ov; S.db = od; }
        P.est = Math.max(1, res.est * k); P.alts = [{ cost: ba.cost * k, start: 0, order: [], make: function () { var r = P.act(), t2 = tag ? P.runsAct() : 1; if (t2 !== 1) times(node, t2, k); node.rows = r; return node; } }]; return;
      }
      return leaf('Table-valued function', n.name === 'GENERATE_SERIES' ? 100 : n.name === 'STRING_SPLIT' ? 50 : 100, { object: n.name, warnings: m ? [{ code: 'mstvf', text: 'Функция ' + n.name + ' сама собирает таблицу в переменной. Оптимизатор не видит, что внутри, и считает, что строк будет 100. Встроенная функция (RETURNS TABLE AS RETURN) такой проблемы не имеет.' }] : [] });
    }
    if (n.type === 'table') {
      var ct = n.parts.length === 1 ? E.cte(low(n.name)) : null;
      if (ct && ct.rec) return recursive(ct, E, P, tag);
      if (n.asof) { // таблица с историей: текущие строки и журнал
        var ob0 = T.findSource(n, S), h = ob0.db.tables[ob0.table.temporal ? ob0.table.temporal.history : ''], two = [ob0.table, h].filter(Boolean), z2 = two.map(function (x) { return T.indexSize(ob0.db, x, null, S); });
        P.est = sum(two, function (x) { return x.rows.length; }) || 1; var c2 = sum(z2, function (z) { return RND + z.pages * SEQ + z.rows * CPUR; });
        P.alts = [{ cost: c2, start: 0, order: [], make: function () { return mk('Concatenation', { logical: 'Concatenation', rows: P.act(), estRows: P.est, cost: 0, detail: 'FOR SYSTEM_TIME: текущая таблица и таблица истории', children: two.map(function (x, i) { return mk(i || !clusteredOf(x) ? 'Table Scan' : 'Clustered Index Scan', { logical: 'Scan', object: x.name, index: !i && clusteredOf(x) ? clusteredOf(x).name : '', rows: x.rows.length, estRows: x.rows.length || 1, rowsRead: x.rows.length, reads: z2[i].pages, scans: 1, cost: RND + z2[i].pages * SEQ }); }) }); } }]; return;
      }
      return leaf('System View', 20, { object: n.parts.join('.'), detail: 'служебное представление: читает системные таблицы' });
    }
    leaf('Table-valued function', 100, { object: n.name || n.type });
  }
  // Рекурсивное CTE: якорь, затем шаг за шагом рекурсивная часть
  function recursive(ct, E, P, tag) {
    var mem = [], q = ct.query.body, E2 = ct.E; (function f(n) { if (n.type === 'setop' && /^UNION/.test(n.op)) { f(n.left); f(n.right); } else mem.push(n); })(q);
    function refers(n) { return some(n, function (x) { return x.type === 'table' && x.parts.length === 1 && same(x.name, ct.name); }); }
    var an = mem.filter(function (n) { return !refers(n); }), re = mem.filter(refers), pa = an.map(function (n) { return planQuery({ type: 'query', body: n }, E2, null, {}); }), cost = sum(pa, function (p) { return best(p.alts).cost; });
    ct.busy = true; var pr; try { pr = re.map(function (n) { return planQuery({ type: 'query', body: n }, E2, null, {}); }); } finally { ct.busy = false; }
    cost += sum(pr, function (p) { return best(p.alts).cost; }); P.est = Math.max(1, sum(pa, function (p) { return p.est; }) * 3); var cs = P.est * 0.00001 + 0.004;
    P.alts = [{ cost: cost + cs, start: 0, order: [], make: function () {
      var ch = pa.concat(pr).map(function (p) { return best(p.alts).make(); }), n = P.act();
      return mk('Index Spool', { logical: 'Lazy Spool', rows: n, estRows: P.est, cost: cs, detail: 'строки, найденные на прошлом шаге рекурсии ' + ct.name, work: { scans: 2, reads: 6 * n + 1 }, children: [mk('Concatenation', { logical: 'Concatenation', rows: n, estRows: P.est, cost: 0, detail: 'якорь и рекурсивная часть', children: ch })] });
    } }];
  }
  // Ссылка рекурсивного CTE на само себя: строки прошлого шага
  function spoolLeaf(ct, E, P) { P.alts = [{ cost: 0.0001, start: 0, order: [], make: function () { return mk('Table Spool', { logical: 'Lazy Spool', rows: P.act(), estRows: P.est, cost: 0.0001, detail: 'строки прошлого шага ' + ct.name }); } }]; P.est = 10; }
  var recursive0 = recursive; recursive = function (ct, E, P, tag) { return ct.busy ? spoolLeaf(ct, E, P) : recursive0(ct, E, P, tag); };

  /* ---------------- Подзапросы в WHERE ---------------- */
  // Полусоединение для EXISTS, IN и их отрицаний; прочие подзапросы — Nested Loops и Filter
  function semiOr(P, c, E, F) {
    var a = strip(c.ast), not = false; while (a.type === 'not') { not = !not; a = strip(a.expr); }
    var q = a.type === 'exists' ? a.sub : a.type === 'in' && a.sub ? a.sub : null; if (a.type === 'in' && a.not) not = !not;
    var ok = q && !q.with && !q.forJson && !q.forXml && q.body.type === 'core' && q.body.from && !q.body.groupBy && !q.body.having && !q.offset && !q.body.top && !q.body.items.some(function (it) { return it.expr && isAgg(it.expr); });
    if (ok) try {
      var core = q.body, item = a.type === 'in' ? core.items[0] : null; if (item && !item.expr) throw 0;
      var sc = P.scope, S0 = fromWhere(core, E, sc, { need: item ? [item.expr] : [], split: true, semi: true }), R = S0.P, asts = S0.corr.concat(S0.link || []);
      if (R.tagged) throw 0;
      var isc = R.scope; isc = new Scope(R.cols, sc); R = merge(R, { scope: isc });
      function side(x) { var r = 0; walk(x, function (n) { if (n.type !== 'col') return; var k = X.tryResolve(isc, n.parts); if (!k) { r |= 8; return; } r |= k.depth === 0 ? 2 : k.depth === 1 ? 1 : 8; }); return r; }
      var warn = [];
      if (item && not && core.from.length && nullable(item.expr, R)) warn.push({ code: 'notin', text: 'NOT IN по столбцу ' + say(item.expr) + ', который допускает NULL: одна пустая строка в подзапросе — и результат пуст. К тому же серверу нужна дополнительная проверка на NULL. Надёжнее NOT EXISTS.' });
      var L2 = merge(P, { at: function (x) { x = strip(x); if (x.type !== 'col') return null; var k = X.tryResolve(sc, x.parts); return k && !k.depth ? F.block + ':' + P.g[k.idx] : null; } });
      var J = joinConds(asts, side, L2, R, E);
      if (item) { var lc = val(a.expr, ctx(E, sc)), rc = val(item.expr, ctx(E, isc)); if (fam(lc.type) !== fam(rc.type)) throw 0; var f = fam(lc.type); J.eqs.unshift({ l: a.expr, r: item.expr, lfn: lc.fn, rfn: rc.fn, kind: f === 'num' ? 'int' : f === 'dt' ? 'datetime' : f, lg: L2.at(a.expr), rg: S0.at(item.expr), lb: -1, base: R.leaf ? leafCol(R, item.expr) : -1, text: say(a.expr) + ' = ' + say(item.expr) }); }
      if (J.res.length) J.resFn = lazy(function () { var fs = J.res.map(function (x) { return cond(x, ctx(E, isc)).fn; }); return function (x, y, cx) { var k = { row: y, parent: cx }; return fs.every(function (z) { return z(k) === true; }); }; });
      J.warnings = J.warnings.concat(warn); var ps2 = joinP(P, R, not ? 'anti' : 'semi', J, E, { nested: true }); ps2.label = P.label;
      if (item && not) { var g0 = ps2.get, fn = lazy(function () { var f2 = cond(c.ast, ctx(E, sc)).fn, r = P.get(); var rows = [], tags = r.o ? [] : null; r.rows.forEach(function (x, i) { if (f2({ row: x, parent: r.ctx(i) }) === true) { rows.push(x); if (tags) tags.push(r.o[i]); } }); return new Rel(rows, tags, r.up); }); ps2.get = fn; ps2.act = function () { return fn().rows.length; }; ps2.alts.forEach(function (al) { var m = al.make; al.make = function () { var n = m(); n.rows = fn().rows.length; return n; }; }); }
      return ps2;
    } catch (e) { if (e !== 0 && e instanceof T.SqlError === false && !(e && e.number)) throw e; if (e && e.stop) throw e; }
    P = subqueries(P, [c.ast], E, F); return F.filterP(P, [c.ast]);
  }
  function nullable(ast, R) { ast = strip(ast); var L = R.leaf; if (!L || ast.type !== 'col') return false; var i = -1; L.t.columns.forEach(function (c, k) { if (same(c.name, ast.parts[ast.parts.length - 1])) i = k; }); return i >= 0 && T.isNullable(L.t, i); }
  // Подзапросы внутри выражений: каждый — свой план под Nested Loops
  function subqueries(P, asts, E, F) {
    var list = []; asts.forEach(function (a) { walk(a, function (n) { if (n.type === 'query') { list.push(n); return false; } }); });
    list.forEach(function (q) {
      var cor = false; try { X.compileQuery(q, E.env, null, { inner: true }); } catch (e) { cor = true; }
      var up = { get: P.get, act: P.act, est: P.est }, B; try { B = planQuery(q, E, cor ? P.scope : null, cor ? { tag: up } : {}); } catch (e) { if (e && e.stop) throw e; return; }
      var b = best(B.alts), c = P.est * 0.00000418, Q = merge(P, {});
      Q.alts = P.alts.map(function (a) { return { cost: a.cost + b.cost + c, start: a.start + (cor ? 0 : b.cost), order: a.order, make: function () { return mk('Nested Loops', { logical: cor ? 'Left Outer Join' : 'Inner Join', rows: P.act(), estRows: P.est, cost: c, detail: cor ? 'подзапрос выполняется для каждой строки' : 'подзапрос не зависит от строк и выполняется один раз', children: [a.make(), b.make()] }); } }; });
      P = Q;
    });
    return P;
  }
  function isAgg(n) { var r = false; walk(n, function (x) { if (x.type === 'query') return false; if (x.type === 'func' && T.AGG[x.name] && !x.over) r = true; }); return r; }

  /* ============================================================
     9. ЗАПРОС ЦЕЛИКОМ: группировка, окна, DISTINCT, ORDER BY, TOP, UNION
     ============================================================ */
  // → { est, alts, uids: [по столбцам результата], uniq, act() }. o: { tag, db, noItems }
  function planQuery(q, E, ps, o) {
    var S = E.S, od = S.db; o = o || {}; if (o.db) S.db = o.db;
    try {
      if (q.with) { var E2 = new Planner(S, new Env(E.env, S), E); addCtes(q.with, E2, ps, o.st); E = E2; q = merge(q, { with: null }); }
      if (q.forJson || q.forXml) return planDoc(q, E, ps, o);
      if (q.body.type === 'core') return planCore(q.body, q, E, ps, o);
      return planSet(q, E, ps, o);
    } finally { S.db = od; }
  }
  // FOR JSON и FOR XML: все строки запроса складываются в один документ. В подзапросе и с TYPE это делает оператор UDX.
  // У внешнего SELECT без TYPE документ собирается при отправке клиенту, вне плана: узел показываем для наглядности (outside), в SHOWPLAN его нет
  function planDoc(q, E, ps, o) {
    var f = q.forJson || q.forXml, what = f.json ? 'FOR JSON' : 'FOR XML', out = !!(o.st && o.st.type === 'select' && !f.type), core = q.body.type === 'core', srt = q.orderBy && !q.offset && !(core && q.body.top);
    var B = planQuery(merge(q, { forJson: null, forXml: null, forDoc: !!srt }), E, ps, o), act = lazy(function () { return runTagged(q, E, ps, o.tag, null).rows.length; }), est = o.tag ? o.tag.est : 1;
    var r = over(B, out ? what : 'UDX', { logical: what, est: est, act: act, cost: out ? 0 : B.est * 0.000001, blocking: true, order: [], outside: out || undefined, execs: o.tag ? o.tag.act : null, detail: 'строки собираются в один документ: ' + what + ' ' + f.mode + (f.type ? ', TYPE' : '') });
    r.uids = [what]; r.uniq = []; r.consts = {}; r.eqv = {}; r.label = function (u) { return u; }; return r;
  }
  function addCtes(list, E, ps, st) {
    list.forEach(function (c) {
      X.defineCte(c, E.env, ps, st); var l = low(c.name), rec = some(c.query, function (n) { return n.type === 'table' && n.parts.length === 1 && low(n.name) === l; });
      E.ctes[l] = { name: c.name, query: c.query, cols: c.cols, E: E, rec: rec };
    });
  }
  function count(P, est, act) { return { est: Math.max(1, est), act: act }; }
  // Обёртка над всеми способами: добавить оператор сверху
  function over(cur, op, o) {
    var r = merge(cur, { est: o.est === undefined ? cur.est : Math.max(1, o.est), act: o.act || cur.act });
    r.alts = cur.alts.map(function (a) { return { cost: a.cost + (o.cost || 0), start: o.blocking ? a.cost + (o.cost || 0) : a.start, order: o.order || a.order, nb: a.nb, make: function () { return mk(op, { logical: o.logical || op, rows: r.act(), estRows: r.est, cost: o.cost || 0, detail: o.detail, predicate: o.predicate, warnings: o.warnings, blocking: o.blocking, outside: o.outside, execs: o.execs ? o.execs() : undefined, work: o.work ? o.work() : undefined, children: [a.make()] }); } }; });
    return r;
  }

  function planCore(core, q, E, ps, o) {
    var S = E.S, items = core.items.map(function (it, i) { return it.type === 'assign' ? { type: 'item', expr: it.expr, alias: '_' + i, line: it.line } : it; }), exprs = items.filter(function (it) { return it.expr; }).map(function (it) { return it.expr; });
    var order = q.orderBy || null, hidden = order ? order.map(function (x) { return x.expr; }) : [], groupItems = core.groupBy || null, keys = [], tag = o.tag, sets = null;
    if (groupItems) groupItems.forEach(function (g) { if (g.expr) keys.push(g.expr); else { sets = g.rollup ? 'ROLLUP' : g.cube ? 'CUBE' : 'GROUPING SETS'; (g.rollup || g.cube || flat(g.sets)).forEach(function (e) { if (!keys.some(function (k) { return T.exprKey(k) === T.exprKey(e); })) keys.push(e); }); } });
    // фактические числа строк после каждого этапа — из пошагового выполнения самим движком
    var sq = merge(q, { with: null, body: merge(core, { items: items, into: null }) });
    var stages = lazy(function () {
      if (tag || some(sq, function (n) { return n.type === 'nextval'; })) return null;
      try { var tr = [], p = X.compileQuery(sq, E.env, ps, { traceTop: true }); p.run(ROOT, tr); var r = {}; tr.forEach(function (s) { r[s.stage] = s.total; }); return r; } catch (e) { if (e.stop) return null; throw e; }
    });
    function stage(name, fb) { return lazy(function () { var s = stages(); return s && s[name] !== undefined ? s[name] : fb(); }); }
    var final = lazy(function () { return runTagged(sq, E, ps, tag, null).rows.length; });

    var F, P, W = [];
    if (!core.from) { // SELECT без FROM
      P = { est: 1, act: function () { return tag ? tag.act() : 1; }, g: [], cols: [], scope: new Scope([], ps), get: function () { return new Rel([[]]); }, consts: {}, eqv: {}, uniq: [], alts: [{ cost: 0.0000012, start: 0, order: [], make: function () { return mk('Constant Scan', { logical: 'Constant Scan', rows: tag ? tag.act() : 1, estRows: 1, execs: tag ? tag.act() : 1, cost: 0.0000012, detail: 'одна строка без чтения таблиц' }); } }] };
      F = { at: function () { return null; }, uidOf: function (a) { return 'c~' + T.exprKey(a); }, filterP: null, block: 'c' };
      if (core.where) { P = over(P, 'Filter', { predicate: say(core.where), act: final }); }
    } else {
      F = fromWhere(core, E, ps, { need: (o.noItems ? [] : exprs).concat(hidden, keys, core.having ? [core.having] : []), stars: o.noItems ? [] : items.filter(function (it) { return it.type === 'star'; }), tag: tag }); P = F.P;
    }
    var cur = { est: P.est, act: P.act, alts: P.alts, consts: P.consts, eqv: P.eqv, uniq: P.uniq, label: P.label, runs: P.runs, runsAct: P.runsAct };
    if (F.never) { cur.alts = [{ cost: 0.0000012, start: 0, order: [], make: function () { return mk('Constant Scan', { logical: 'Constant Scan', rows: 0, estRows: 1, cost: 0.0000012, detail: 'условие никогда не истинно — таблицы не читаются' }); } }]; cur.est = 1; cur.act = function () { return 0; }; }
    function uid(ast) { ast = strip(ast); return F.uidOf(ast); }
    function lab(u) { var s = names[u]; return s || (P.label ? P.label(u) : u); }
    var names = {}, all = exprs.concat(hidden, core.having ? [core.having] : []), agg = !!groupItems || !!core.having || all.some(isAgg);
    exprs.concat(keys, hidden).forEach(function (e) { var u = uid(e); if (u.indexOf('~') >= 0) names[u] = say(e); }); cur.label = lab;

    if (agg) {
      var ku = keys.map(uid), aggs = []; all.forEach(function (e) { walk(e, function (n) { if (n.type === 'query') return false; if (n.type === 'func' && T.AGG[n.name] && !n.over && !aggs.some(function (x) { return T.exprKey(x) === T.exprKey(n); })) aggs.push(n); }); });
      var txt = aggs.map(function (n) { return say(n); }).join(', '), dist = aggs.filter(function (n) { return n.distinct && n.args.length; }), runs = cur.runs || 1, ra = cur.runsAct || function () { return 1; };
      var groups = keys.length ? Math.max(1, Math.min(cur.est, keyNdv(keys) * (tag ? runs : 1))) : runs, actG = stage('GROUP BY', function () { return keys.length ? final() : ra(); }), base = cur, best1 = base.alts, out = [];
      // MIN и MAX по первому столбцу индекса: достаточно одной строки
      var only = aggs.length === 1 && !keys.length && /^(MIN|MAX)$/.test(aggs[0].name) && strip(aggs[0].args[0]).type === 'col' ? uid(aggs[0].args[0]) : null;
      if (only && !tag) best1.forEach(function (a) { var d = ordered(a.order, [{ u: only, desc: aggs[0].name === 'MAX' }], base); if (!d || !a.order.length) return; var cc = a.start + (a.cost - a.start) * Math.min(1, 1 / base.est) + 0.0000002; out.push({ cost: cc, start: cc, order: [], make: function () { var ch = a.make(); if (d < 0) back(ch); goal(ch, Math.min(1, ch.rows), 1); return mk('Stream Aggregate', { logical: 'Aggregate', rows: actG(), estRows: 1, cost: 0.0000011, detail: txt, blocking: true, children: [mk('Top', { logical: 'Top', rows: Math.min(1, ch.rows), estRows: 1, cost: 0.0000001, arg: 'TOP EXPRESSION:(1)', detail: 'TOP (1): индекс уже упорядочен, нужна только крайняя строка', children: [ch] })] }); } }); });
      if (dist.length) { // COUNT(DISTINCT x): сначала убрать повторы
        var du = ku.concat(dist.map(function (n) { return uid(n.args[0]); })), de = Math.min(base.est, keyNdv(keys.concat(dist.map(function (n) { return n.args[0]; }))) * (tag ? runs : 1)); dist.forEach(function (n) { names[uid(n.args[0])] = say(n.args[0]); });
        var onlyD = aggs.length === dist.length, dn = onlyD ? function () { return Math.max(actG(), distinctCount(keys.concat(dist.map(function (n) { return n.args[0]; })))); } : base.act;
        var d0 = onlyD ? distinctAlts(base, du, de, dn) : null; if (d0) { base = merge(base, { est: de, act: dn, alts: d0 }); }
      }
      base.alts.forEach(function (a) {
        var ca = base.est * 0.0000006 + 0.0000005, h = !keys.length || grouped(a.order, ku, base);
        function sa(src, cost0, ord) { out.push({ cost: src.cost + ca, start: keys.length ? src.start : src.cost + ca, order: ord, nb: src.nb, make: function () { return mk('Stream Aggregate', { logical: 'Aggregate', rows: actG(), estRows: groups, cost: ca, arg: (keys.length ? 'GROUP BY:(' + keys.map(function (k) { return say(k); }).join(', ') + ')' : '') + (keys.length && txt ? ' ' : '') + (txt ? 'DEFINE:(' + txt + ')' : ''), detail: (keys.length ? 'группы: ' + keys.map(say1).join(', ') : 'одна группа — вся таблица') + (txt ? '; ' + txt : '') + (sets ? '; ' + sets + ' — итоги добавляются тем же проходом' : ''), blocking: !keys.length, children: [src.make()] }); } }); }
        if (h) sa(a, 0, keys.length ? a.order.slice(0, ku.length) : []);
        else { var so = ku.map(function (u) { return { u: u, desc: false }; }), od1 = wantOrder(); if (od1 && od1.length <= so.length && od1.every(function (x) { return ku.indexOf(x.u) >= 0; })) so = od1.concat(so.filter(function (x) { return !od1.some(function (y) { return y.u === x.u; }); })); sa(sortAlt(a, base, so, 'Sort'), 0, so); }
      });
      if (keys.length && !sets && !dist.length && !/ORDER GROUP/.test(E.root.option)) { var ba = best(base.alts), ch = 0.0177 + base.est * 0.0000085 + groups * 0.000004; out.push({ cost: ba.cost + ch, start: ba.cost + ch, order: [], hash: true, make: function () { return mk('Hash Match', { logical: 'Aggregate', rows: actG(), estRows: groups, cost: ch, arg: 'HASH:(' + keys.map(function (k) { return say(k); }).join(', ') + ')' + (txt ? ' DEFINE:(' + txt + ')' : ''), detail: 'группы: ' + keys.map(say1).join(', ') + (txt ? '; ' + txt : ''), blocking: true, children: [ba.make()] }); } }); if (/HASH GROUP/.test(E.root.option)) out = out.filter(function (a) { return a.hash; }); }
      cur = { est: groups, act: actG, alts: prune(out), consts: base.consts, eqv: base.eqv, uniq: sets ? [] : [ku], label: lab, runs: cur.runs, runsAct: cur.runsAct };
      var ungrouped = P, asFirst = lazy(function () { var r = ungrouped.get(), seen = new Set(), rows = [], fn = keys.map(function (k) { return val(k, ctx(E, ungrouped.scope)); }), tg = r.o ? [] : null; r.rows.forEach(function (x, i) { var c = { row: x, parent: r.ctx(i) }, k = (r.o ? r.o[i] + '|' : '') + fn.map(function (f) { return T.keyOf(f.fn(c), f.type.kind); }).join('\u0001'); if (!seen.has(k)) { seen.add(k); rows.push(x); if (tg) tg.push(r.o[i]); } }); return new Rel(rows, tg, r.up); });
      P = merge(P, { get: asFirst, est: groups, act: actG });
      if (core.having) { cur = withSub(cur, [core.having]); cur = over(cur, 'Filter', { predicate: say(core.having), est: groups * 0.3, act: stage('HAVING', final), cost: groups * 0.00000048 }); }
    }
    function keyNdv(ks) { var l = ks.map(function (k) { var u = F.at(k), n = 1; if (u) return P.ndv ? P.ndv(u) : P.est; k = strip(k); if (k.type === 'lit') return 1; walk(k, function (x) { if (x.type === 'col') { var y = F.at(x); if (y && P.ndv) n = Math.max(n, P.ndv(y)); } }); return Math.max(1, Math.ceil(Math.sqrt(n))); }).sort(function (a, b) { return b - a; }); return Math.max(1, l.reduce(function (s, x, i) { return s * Math.pow(x, 1 / Math.pow(2, i)); }, 1)); }
    function distinctCount(es) { var r = P0().get(), fn = es.map(function (k) { return val(k, ctx(E, P0().scope)); }), s = new Set(); r.rows.forEach(function (x, i) { var c = { row: x, parent: r.ctx(i) }; s.add((r.o ? r.o[i] + '|' : '') + fn.map(function (f) { return T.keyOf(f.fn(c), f.type.kind); }).join('\u0001')); }); return s.size; }
    function P0() { return F.P; }
    function withSub(c, asts) { if (!asts.some(hasSub)) return c; var r = subqueries(merge(P, { alts: c.alts, est: c.est, act: c.act }), asts, E, F); return merge(c, { alts: r.alts }); }
    function wantOrder() {
      if (!order) return null;
      return order.map(function (x) {
        var e = strip(x.expr), it = null;
        if (e.type === 'lit' && typeof e.value === 'number') it = items[e.value - 1]; else if (e.type === 'col' && e.parts.length === 1) it = items.filter(function (i) { return i.expr && same(i.alias, e.parts[0]); })[0];
        if (it && it.expr) e = strip(it.expr); var u = uid(e); if (u.indexOf('~') >= 0 && !names[u]) names[u] = say(e); return { u: u, desc: !!x.desc };
      });
    }
    function distinctAlts(c, us, est, act) {
      var r = []; c.alts.forEach(function (a) { if (grouped(a.order, us, c)) { var cs = c.est * 0.0000006; r.push({ cost: a.cost + cs, start: a.start, order: a.order, make: function () { return mk('Stream Aggregate', { logical: 'Aggregate', rows: act(), estRows: est, cost: cs, detail: 'повторы убираются по порядку: ' + us.map(lab).join(', '), children: [a.make()] }); } }); } });
      var b = best(c.alts), w = wantOrder(), so = us.map(function (u) { return { u: u, desc: false }; }), ch = 0.0177 + c.est * 0.0000085; if (w && w.every(function (x) { return us.indexOf(x.u) >= 0; })) so = w.concat(so.filter(function (x) { return !w.some(function (y) { return y.u === x.u; }); }));
      r.push(sortAlt(b, c, so, 'Distinct Sort', { act: act, est: est })); r.push({ cost: b.cost + ch, start: b.cost + ch, order: [], make: function () { return mk('Hash Match', { logical: 'Aggregate', rows: act(), estRows: est, cost: ch, detail: 'повторы убираются через хеш-таблицу: ' + us.map(lab).join(', '), blocking: true, children: [b.make()] }); } });
      return prune(r);
    }

    // --- оконные функции
    var wins = []; exprs.concat(hidden).forEach(function (e) { walk(e, function (n) { if (n.type === 'query') return false; if (n.over) wins.push(n); }); });
    if (wins.length) {
      var specs = {}; wins.forEach(function (n) { var k = JSON.stringify([(n.over.partition || []).map(T.exprKey), (n.over.order || []).map(function (x) { return [T.exprKey(strip(x.expr)), x.desc]; })]); (specs[k] = specs[k] || []).push(n); });
      Object.keys(specs).forEach(function (k) {
        var l = specs[k], w = l[0].over, pu = (w.partition || []).map(function (e) { var u = uid(e); if (u.indexOf('~') >= 0) names[u] = say(e); return u; }), ou = (w.order || []).map(function (x) { var u = uid(x.expr); if (u.indexOf('~') >= 0) names[u] = say(x.expr); return { u: u, desc: !!x.desc }; });
        var need = pu.map(function (u) { return { u: u, desc: false }; }).concat(ou), rank = l.every(function (n) { return /^(ROW_NUMBER|RANK|DENSE_RANK|NTILE)$/.test(n.name); }), text = l.map(function (n) { return say(n).replace(' OVER (…)', ''); }).join(', ');
        cur = merge(cur, { alts: prune(cur.alts.map(function (a) { if (!need.length || ordered(a.order, need, cur)) return a; var h = grouped(a.order.slice(0, pu.length), pu, cur); if (pu.length && h && ordered(a.order.slice(h.length), ou, cur) === 1) return a; return sortAlt(a, cur, need, 'Sort'); })) });
        var c = cur.est * 0.0000005, seg = 'секции: ' + (pu.length ? pu.map(lab).join(', ') : 'вся таблица');
        cur = over(cur, 'Segment', { cost: cur.est * 0.00000002, detail: seg });
        if (rank) cur = over(cur, 'Sequence Project', { logical: 'Compute Scalar', cost: cur.est * 0.00000008, detail: text });
        else { var act0 = cur.act, sized = l.some(function (n) { return !n.over.frame && (n.over.order || []).length && T.AGG[n.name]; }); cur = over(cur, 'Window Spool', { cost: c * (sized ? 6 : 2), detail: 'строки рамки окна', work: sized ? function () { return { scans: act0(), reads: act0() * 5 }; } : null, warnings: sized ? [{ code: 'range', text: 'ORDER BY в OVER без указания рамки означает RANGE: строки рамки складываются во временную таблицу на диске. ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW считается в памяти и быстрее.' }] : [] }); cur = over(cur, 'Stream Aggregate', { logical: 'Aggregate', cost: c, detail: text }); }
      });
    }
    // --- выражения в списке SELECT и подзапросы в нём
    if (exprs.some(hasSub)) cur = withSub(cur, exprs);
    var comp = exprs.filter(function (e) { e = strip(e); return e.type !== 'col' && e.type !== 'lit' && e.type !== 'subq' && !(e.type === 'func' && (e.over || (T.AGG[e.name] && e.name !== 'AVG'))) && e.type !== 'var'; }), udfs = [];
    all.concat(core.where ? [core.where] : []).forEach(function (e) { walk(e, function (n) { if (n.type === 'udf' && !/^\$/.test(n.parts[0])) udfs.push(n); }); });
    if (comp.length || udfs.length) cur = over(cur, 'Compute Scalar', { cost: cur.est * 0.0000001, detail: comp.map(say1).join('; '), warnings: udfs.length ? [{ code: 'udf', text: 'Скалярная функция ' + udfs[0].parts.join('.') + ' вызывается отдельно для каждой строки, а её работа в чтениях запроса не видна. На больших таблицах это главная причина медленных запросов: замените её выражением или табличной функцией.' }] : [] });
    // --- DISTINCT
    var outU = []; items.forEach(function (it) { if (it.expr) { outU.push(uid(it.expr)); return; } if (F.full) F.full.cols.forEach(function (c, i) { if (!c.nostar && (!it.qualifier || c.alias === low(it.qualifier))) outU.push(F.block + ':' + i); }); });
    if (core.distinct) {
      if (!(cur.uniq || []).some(function (k) { return k.length && k.every(function (u) { return outU.indexOf(u) >= 0; }); })) {
        var dE = Math.min(cur.est, keyNdv(exprs.length === items.length ? exprs : [])); if (exprs.length !== items.length) dE = cur.est; var dA = stage('DISTINCT', final);
        cur = merge(cur, { alts: distinctAlts(cur, uniq(outU), Math.max(1, dE), dA), est: Math.max(1, dE), act: dA });
      } else W.push({ code: 'distinct', text: 'DISTINCT здесь лишний: в списке SELECT есть уникальный ключ, повторов быть не может, и сервер не выполняет эту операцию.' });
    }
    // --- ORDER BY, TOP, OFFSET
    var topN = null, want = wantOrder(), nTop = core.top ? E.value(core.top.expr) : null, off = q.offset ? E.value(q.offset) || 0 : 0, fetch = q.fetch ? E.value(q.fetch) : null, runs2 = cur.runs || 1;
    if (core.top && nTop !== null) topN = core.top.percent ? Math.ceil(cur.est * Math.min(100, nTop) / 100) : Number(nTop); else if (q.offset) topN = fetch === null ? null : off + fetch;
    if (topN !== null) topN = Math.max(0, topN);
    var topA = core.top ? stage('TOP', final) : q.offset ? stage('OFFSET / FETCH', final) : null, topE = topN === null ? cur.est : Math.max(1, Math.min(cur.est, (q.offset && fetch !== null ? fetch : topN) * (tag ? runs2 : 1)));
    if (want) cur = merge(cur, { alts: cur.alts.map(function (a) {
      var d = ordered(a.order, want, cur); if (d > 0) return a; if (d < 0 && !a.nb) return { cost: a.cost, start: a.start, order: want, make: function () { return back(a.make()); } };
      var tns = topN !== null && core.top && !core.top.ties && !core.top.percent, so = sortAlt(a, cur, want, tns || (q.offset && topN !== null) ? 'Top N Sort' : 'Sort', tns ? { act: topA, est: topE } : {}); so.tn = tns; return so;
    }) });
    if (topN !== null || q.offset) {
      var before = cur, lim = topN === null ? Infinity : topN;
      cur = merge(cur, { est: topE, act: topA, alts: cur.alts.map(function (a) {
        if (a.tn) return a; var f = lim === Infinity ? 1 : Math.min(1, lim * (tag ? runs2 : 1) / Math.max(1, before.est)), cc = a.start + (a.cost - a.start) * f + 0.0000001 * topE;
        return { cost: cc, start: cc, order: a.order, make: function () { var ch = a.make(), k = core.top ? topA() : Math.min(ch.rows, topA() + off); goal(ch, k, lim === Infinity ? ch.estRows : Math.max(1, Math.min(ch.estRows, lim * (tag ? runs2 : 1))), !!tag); return mk('Top', { logical: 'Top', rows: topA(), estRows: topE, cost: 0.0000001 * topE, arg: core.top ? 'TOP EXPRESSION:(' + say(core.top.expr) + ')' : 'OFFSET EXPRESSION:(' + off + ')' + (fetch === null ? '' : ', TOP EXPRESSION:(' + fetch + ')'), detail: core.top ? 'TOP (' + say(core.top.expr) + ')' + (core.top.percent ? ' PERCENT' : '') + (core.top.ties ? ' WITH TIES' : '') : 'OFFSET ' + off + (fetch === null ? '' : ' FETCH ' + fetch), warnings: core.top && !order && !tag ? [{ code: 'top', text: 'TOP без ORDER BY возвращает первые попавшиеся строки: какие именно — зависит от выбранного плана.' }] : [], children: [ch] }); } };
      }) });
    }
    if (F.turned) W.push(F.turned); if (W.length) { var al = cur.alts; cur = merge(cur, { alts: al.map(function (a) { return merge(a, { make: function () { var n = a.make(); n.warnings = n.warnings.concat(W); return n; } }); }) }); }
    cur.uids = outU; return cur;
  }
  function back(n) { n.backward = true; if (n.children.length && n.op !== 'Sort') back(n.children[0]); if (n.op === 'Merge Join' && n.children[1]) back(n.children[1]); return n; }

  // UNION, INTERSECT, EXCEPT
  function planSet(q, E, ps, o) {
    var whole = lazy(function () { return runTagged(merge(q, { with: null }), E, ps, o.tag, null).rows.length; }), order = q.orderBy;
    function one(n) { return n.type === 'core' ? planCore(n, { type: 'query', body: n }, E, ps, o) : n.type === 'parenq' ? planQuery(n.query, E, ps, o) : set(n); }
    function actual(n) { return lazy(function () { return runTagged({ type: 'query', body: n }, E, ps, o.tag, null).rows.length; }); }
    function set(n) {
      if (n.op === 'UNION' || n.op === 'UNION ALL') {
        var l = []; (function f(x) { if (x.type === 'setop' && (x.op === 'UNION ALL' || (x.op === 'UNION' && n.op === 'UNION'))) { f(x.left); f(x.right); } else l.push(x); })(n);
        var ps1 = l.map(one), est = sum(ps1, function (p) { return p.est; }), bs = ps1.map(function (p) { return best(p.alts); }), nm = columnsOf(l[0]), rows = lazy(function () { return sum(ps1, function (p) { return p.act(); }); });
        var cur = { est: est, act: rows, consts: {}, eqv: {}, uniq: [], uids: nm.map(function (x, i) { return 'u' + i + '~' + x; }), label: function (u) { return String(u).split('~').pop(); }, alts: [{ cost: sum(bs, function (b) { return b.cost; }) + est * 0.0000001, start: 0, order: [], make: function () { return mk('Concatenation', { logical: 'Concatenation', rows: rows(), estRows: est, cost: est * 0.0000001, detail: 'результаты читаются один за другим', children: bs.map(function (b) { return b.make(); }) }); } }] };
        if (n.op === 'UNION ALL') return cur;
        var b = cur.alts[0], act = actual(n), de = Math.max(1, est * 0.8), so = cur.uids.map(function (u) { return { u: u, desc: false }; }), ch = 0.0177 + est * 0.0000085, up = [{ code: 'union', text: 'UNION убирает повторы — это отдельная работа. Если повторов быть не может, UNION ALL быстрее.' }];
        var sr = sortAlt(b, cur, so, 'Distinct Sort', { act: act, est: de, warnings: up });
        return merge(cur, { est: de, act: act, uniq: [cur.uids], alts: prune([sr, { cost: b.cost + ch, start: b.cost + ch, order: [], make: function () { return mk('Hash Match', { logical: 'Union', rows: act(), estRows: de, cost: ch, detail: 'повторы убираются через хеш-таблицу', blocking: true, warnings: up, children: [b.make()] }); } }]) });
      }
      var A = one(n.left), B = one(n.right), ba = best(A.alts), bb = best(B.alts), e2 = Math.max(1, A.est / 2), a2 = actual(n), c2 = 0.0177 + A.est * 0.00001 + B.est * 0.000006;
      return { est: e2, act: a2, consts: {}, eqv: {}, uniq: [A.uids], uids: A.uids, label: A.label, alts: [{ cost: ba.cost + bb.cost + c2, start: ba.cost, order: [], make: function () { return mk('Hash Match', { logical: n.op === 'INTERSECT' ? 'Left Semi Join' : 'Left Anti Semi Join', rows: a2(), estRows: e2, cost: c2, detail: n.op + ': повторы убираются, строки сравниваются целиком', blocking: true, children: [ba.make(), bb.make()] }); } }] };
    }
    function columnsOf(n) { try { return X.compileQuery({ type: 'query', body: n }, E.env, ps, { inner: true }).cols.map(function (c, i) { return c.name || String(i + 1); }); } catch (e) { return ['1']; } }
    var cur = set(q.body);
    if (order) {
      var nm2 = cur.uids.map(function (u) { return low(cur.label(u)); }), want = order.map(function (x) { var e = strip(x.expr), i = e.type === 'lit' ? e.value - 1 : nm2.indexOf(low(e.type === 'col' ? e.parts[e.parts.length - 1] : '')); return { u: cur.uids[i] || 'x', desc: !!x.desc }; });
      cur = merge(cur, { alts: cur.alts.map(function (a) { return ordered(a.order, want, cur) === 1 ? a : sortAlt(a, cur, want, 'Sort'); }) });
      if (q.offset) cur = over(cur, 'Top', { act: whole, est: q.fetch ? E.value(q.fetch) || 1 : cur.est, detail: 'OFFSET ' + say(q.offset) + (q.fetch ? ' FETCH ' + say(q.fetch) : '') });
    }
    return cur;
  }

  /* ============================================================
     10. INSERT, UPDATE, DELETE, MERGE
     ============================================================ */
  function targetNode(st) {
    var l = [], name = st.target.name, node = null; (st.from || []).forEach(function f(n) { if (n.type === 'join') { f(n.left); f(n.right); } else l.push(n); });
    if (st.target.parts.length === 1) node = l.filter(function (n) { return n.alias && same(n.alias, name); })[0];
    if (!node) { var by = l.filter(function (n) { return n.type === 'table' && same(n.name, name); }); node = by.filter(function (n) { return !n.alias; })[0] || (by.length === 1 ? by[0] : null); }
    if (node) return { node: node, from: st.from };
    node = { type: 'table', name: name, parts: st.target.parts, alias: null, line: st.line, hints: st.hints, noperm: true }; return { node: node, from: [node].concat(st.from || []) };
  }
  // Таблица, строки которой меняются: сама, через псевдоним, CTE или представление
  function baseOf(node, E, d) {
    if (d > 12) return null; if (node.type === 'derived') return first(node.query, E);
    if (node.type !== 'table') return null; var c = node.parts.length === 1 ? E.cte(low(node.name)) : null; if (c) return first(c.query, c.E);
    var ob = T.findSource(merge(node, { noperm: true }), E.S); if (ob.view) return first(ob.view.query, E.fresh()); return ob.table ? ob : null;
    function first(q, E1) { var b = q.body; while (b && b.type === 'setop') b = b.left; if (!b || !b.from) return null; var n = b.from[0]; while (n.type === 'join') n = n.left; return baseOf(n, E1, (d || 0) + 1); }
  }
  // Какие некластеризованные индексы придётся обновить
  function touchedIx(t, cols) { return indexesOf(t).filter(function (x) { return !x.heap && !x.clustered && !x.disabled && (!cols || (isCs(x) && !x.cols.length) || x.cols.map(function (c) { return c.name; }).concat(x.include || [], x.filter ? cols.filter(function (n) { return T.usesCol(x.filter.text, n); }) : []).some(function (n) { return cols.some(function (m) { return same(m, n); }); })); }); }
  function changeNode(verb, ob, S, src, n, est, cols, detail) {
    var t = ob.table, ix = clusteredOf(t), z = sizeOf(S, ob.kind === 'base' ? ob.db : null, t, ix || indexesOf(t)[0]), nc = touchedIx(t, cols), rd = n * (ix ? Math.max(1, z.depth, verb === 'Insert' ? tree(z.rows + n, z.perPage || 1, z.fan || 100).depth : 0) : 1), cost = 0.01 + est * 0.000001 + distinctPages(est, Math.max(1, z.pages)) * RND * 0.3;
    nc.forEach(function (x) { var q = sizeOf(S, ob.db, t, x), k = verb === 'Update' && x.cols.some(function (c) { return cols && cols.some(function (m) { return same(m, c.name); }); }) ? 2 : 1; rd += n * k * Math.max(1, q.depth); cost += est * k * 0.000001 + distinctPages(est * k, Math.max(1, q.pages)) * RND * 0.5 + 0.01 * k; });
    return mk((ix ? 'Clustered Index ' : 'Table ') + verb, { logical: verb, object: t.name, index: ix ? ix.name : '', rows: n, estRows: Math.max(1, est), cost: cost, reads: t.memory ? 0 : rd, scans: 0, detail: detail, maintains: nc.map(function (x) { return x.name; }), change: true, target: ob, children: src ? [src] : [],
      warnings: nc.length > 4 ? [{ code: 'manyix', text: 'Вместе с таблицей обновляется некластеризованных индексов: ' + nc.length + '. Каждый лишний индекс замедляет каждое изменение.' }] : [] });
  }
  // Проверка внешних ключей: Nested Loops (Left Semi Join) + Assert
  function fkChecks(root, ob, S, kind, n, est, cols, rel) {
    if (ob.kind !== 'base' || !n && !est) return root; var t = ob.table, db = ob.db, checks = [];
    if (kind !== 'delete') (t.fks || []).forEach(function (f) { if (f.disabled || (cols && !f.cols.some(function (c) { return cols.some(function (m) { return same(m, c); }); }))) return; var p = db.tables[T.tableKey(f.ref.schema, f.ref.table)]; if (p) checks.push({ t: p, cols: f.refCols, f: f, own: f.cols, up: true, db: db, key: T.tableKey(f.ref.schema, f.ref.table) }); });
    if (kind !== 'insert') Object.keys(db.tables).forEach(function (k) { (db.tables[k].fks || []).forEach(function (f) { if (f.disabled || T.tableKey(f.ref.schema, f.ref.table) !== ob.key || (cols && !f.refCols.some(function (c) { return cols.some(function (m) { return same(m, c); }); }))) return; checks.push({ t: db.tables[k], cols: f.cols, f: f, own: f.refCols, db: db, key: k }); }); });
    var act = checks.filter(function (c) { return c.up || (kind === 'delete' ? c.f.onDelete : c.f.onUpdate) === 'NO ACTION'; }), casc = checks.filter(function (c) { return act.indexOf(c) < 0; });
    function link(c) { return c.cols.map(function (n, i) { return c.t.name + '.' + n + ' = ' + t.name + '.' + c.own[i]; }).join(' AND '); }
    act.forEach(function (c) {
      var ix = indexesOf(c.t).filter(function (x) { return !x.disabled && !x.heap && !x.filter && x.cols.length >= c.cols.length && c.cols.every(function (n, i) { return same(x.cols[i].name, n); }); })[0], base = ix || indexesOf(c.t)[0], z = sizeOf(S, db, c.t, base), seek = !!ix;
      var node = mk(seek ? (ix.clustered ? 'Clustered Index Seek' : 'Index Seek') : base.heap ? 'Table Scan' : 'Clustered Index Scan', { logical: seek ? 'Seek' : 'Scan', object: c.t.name, index: base.name || '', seek: seek ? link(c) : '', predicate: seek ? '' : link(c), rows: c.up ? n : 0, estRows: Math.max(1, est), execs: n, reads: n * (seek ? Math.max(1, z.depth) : z.pages + Math.max(0, z.depth - 1)), scans: seek && ix.unique ? 0 : n, rowsRead: seek ? (c.up ? n : 0) : n * c.t.rows.length, cost: seek ? CPU1 + RND + est * CPU1 * 0.5 : RND + z.pages * SEQ + Math.max(1, est) * c.t.rows.length * CPUR, fk: c, detail: 'проверка внешнего ключа ' + c.f.name,
        warnings: seek ? [] : [{ code: 'fkscan', text: 'У таблицы ' + c.t.name + ' нет индекса по столбцу внешнего ключа ' + c.cols.join(', ') + '. Чтобы проверить, что на удаляемую строку никто не ссылается, сервер каждый раз просматривает всю таблицу. Для ссылающихся столбцов почти всегда нужен индекс.' }] });
      root = mk('Nested Loops', { logical: 'Left Semi Join', rows: n, estRows: Math.max(1, est), cost: Math.max(1, est) * 0.00000418, detail: 'проверка ' + c.f.name, children: [root, node] });
    });
    if (act.length) root = mk('Assert', { logical: 'Assert', rows: n, estRows: Math.max(1, est), cost: est * 0.0000002, detail: 'если проверка внешнего ключа не прошла — ошибка 547', children: [root] });
    if (casc.length) root.warnings.push({ code: 'cascade', text: 'Каскад: вместе с этой таблицей меняются строки в ' + uniq(casc.map(function (c) { return c.t.name; })).join(', ') + '.' });
    return root;
  }
  function planChange(st, S, E) {
    var ob, src, a, n, est, tn, core, B, cols, t;
    if (st.type === 'insert') {
      ob = baseOf({ type: 'table', name: st.target.name, parts: st.target.parts, line: st.line }, E, 0); if (!ob) throw err(208, 'Недопустимое имя объекта "' + st.target.name + '".', st.line); t = ob.table;
      if (st.query) { B = planQuery(st.query, E, null, { st: st }); a = best(B.alts); src = a.make(); n = src.rows; est = B.est; if (st.top) { n = Math.min(n, E.value(st.top.expr)); goal(src, n, n); src = mk('Top', { logical: 'Top', rows: n, estRows: n, children: [src] }); } }
      else if (st.exec) { src = mk('Parameter Table Scan', { logical: 'Parameter Table Scan', rows: 1, estRows: 1000, detail: 'строки, которые вернёт процедура', cost: 0.001 }); n = 1; est = 1000; }
      else { n = est = st.values ? st.values.length : 1; src = mk('Constant Scan', { logical: 'Constant Scan', rows: n, estRows: n, cost: 0.0000001 * n, detail: 'строк в VALUES: ' + n }); }
      if (t.columns.some(function (c) { return c.ident || c.def || c.comp; })) src = mk('Compute Scalar', { logical: 'Compute Scalar', rows: n, estRows: est, cost: est * 0.0000001, detail: t.columns.filter(function (c) { return c.ident || c.def || c.comp; }).map(function (c) { return c.name + (c.ident ? ' — следующий номер IDENTITY' : c.def ? ' — значение по умолчанию' : ' — вычисляемый столбец'); }).slice(0, 4).join('; '), children: [src] });
      return fkChecks(changeNode('Insert', ob, S, src, n, est, null, ''), ob, S, 'insert', n, est, null);
    }
    if (st.type === 'merge') {
      var tnode = { type: 'table', name: st.target.name, parts: st.target.parts, alias: st.alias, line: st.line, noperm: true }, kinds = st.clauses.map(function (c) { return c.kind; }), jk = kinds.indexOf('nmt') >= 0 ? (kinds.indexOf('nms') >= 0 ? 'FULL' : 'RIGHT') : kinds.indexOf('nms') >= 0 ? 'LEFT' : 'INNER';
      ob = baseOf(tnode, E, 0); core = { type: 'core', items: [{ type: 'star' }], from: [{ type: 'join', kind: jk, left: tnode, right: st.source, on: st.on, line: st.line }], where: null }; B = planCore(core, { type: 'query', body: core }, E, null, {}); src = best(B.alts).make();
      n = mergeRows(st, S, E, tnode); return fkChecks(changeNode('Merge', ob, S, mk('Compute Scalar', { logical: 'Compute Scalar', rows: src.rows, estRows: src.estRows, cost: src.estRows * 0.0000001, detail: 'что делать с каждой строкой: ' + st.clauses.map(function (c) { return { matched: 'есть пара', nmt: 'нет в цели', nms: 'нет в источнике' }[c.kind] + ' → ' + c.action; }).join('; '), children: [src] }), n, B.est, null, ''), ob, S, 'insert', n, B.est, null);
    }
    tn = targetNode(st); ob = baseOf(tn.node, E, 0); if (!ob) throw err(208, 'Недопустимое имя объекта "' + st.target.name + '".', st.line); t = ob.table;
    var al = tn.node.alias || tn.node.name, need = [], c0 = clusteredOf(t), L0 = simple(tn.node, E, 0);
    // какие столбцы читает запрос: ключ строки и всё, что стоит в SET
    if (L0) (c0 && !isCs(c0) ? c0.cols.map(function (c) { return c.name; }) : []).forEach(function (nm) { var c = L0.cols.filter(function (x) { return same(t.columns[x.i].name, nm); })[0]; if (c) need.push({ type: 'item', expr: { type: 'col', parts: [al, c.name] }, alias: 'k' + need.length }); });
    (st.sets || []).forEach(function (s, i) { if (s.expr.type !== 'default') need.push({ type: 'item', expr: s.op && s.col ? { type: 'bin', op: s.op, left: { type: 'col', parts: [al, s.col] }, right: s.expr } : s.expr, alias: 's' + i }); });
    if (!need.length) need.push({ type: 'item', expr: { type: 'lit', value: 1, ltype: T.TY.int() }, alias: 'one' });
    core = { type: 'core', items: need, from: tn.from, where: st.where, top: st.top ? { expr: st.top.expr, percent: st.top.percent } : null, line: st.line }; B = planCore(core, { type: 'query', body: core }, E, null, {}); src = best(B.alts).make();
    cols = st.sets ? st.sets.filter(function (s) { return s.col; }).map(function (s) { return s.col; }) : null; if (cols && L0) cols = cols.map(function (c) { var x = L0.cols.filter(function (q) { return same(q.name, c); })[0]; return x ? t.columns[x.i].name : c; });
    src.warnings = src.warnings.filter(function (w) { return w.code !== 'top'; }); n = src.rows; est = B.est;
    if (tn.from.length > 1 || (tn.from[0] && tn.from[0].type === 'join')) { var da = affected(st, S, E); if (da !== null && da < n) { src = mk('Stream Aggregate', { logical: 'Aggregate', rows: da, estRows: est, cost: est * 0.0000006, detail: 'одна строка таблицы меняется один раз, даже если пар несколько (ANY)', warnings: st.type === 'update' ? [{ code: 'any', text: 'Одной строке таблицы нашлось несколько строк источника: будет записано значение какой-то одной из них — какой именно, SQL Server не обещает.' }] : [], children: [src] }); n = da; } }
    // Halloween: меняем столбец индекса, по которому ищем
    var hit = null; if (cols) each(src, function (x) { if (x.index && x.ix && x.object === t.name && x.ix.cols && x.ix.cols.some(function (c) { return cols.some(function (m) { return same(m, c.name); }); })) hit = x; });
    if (hit) src = mk('Table Spool', { logical: 'Eager Spool', rows: n, estRows: est, cost: 0.01 + est * 0.00001, detail: 'сначала запомнить все найденные строки, потом менять: иначе изменённая строка попалась бы в ' + hit.index + ' ещё раз', work: { scans: 1, reads: 2 * n + 1 }, blocking: true, children: [src] });
    if (st.type === 'update') return fkChecks(changeNode('Update', ob, S, src, n, est, cols, st.sets.filter(function (s) { return s.col; }).map(function (s) { return s.col + ' = ' + (s.op ? s.col + ' ' + s.op + ' ' : '') + (s.expr.type === 'default' ? 'DEFAULT' : say(s.expr)); }).join(', ')), ob, S, 'update', n, est, cols);
    return fkChecks(changeNode('Delete', ob, S, src, n, est, null, ''), ob, S, 'delete', n, est, null);
  }
  // Сколько строк на самом деле изменит команда: пробный запуск на копии (IDENTITY и триггеры при этом не трогаются)
  function affected(st, S, E) {
    try { var tn = targetNode(st), al = tn.node.alias || tn.node.name, m = merge(tn.node, { mark: '\u0000pl' }); function sw(n) { if (n === tn.node) return m; return n.type === 'join' ? merge(n, { left: sw(n.left), right: sw(n.right) }) : n; }
      var src = X.compileFromList(tn.from.map(sw), E.env, null), sc = new Scope(src.cols, null), f = st.where ? cond(st.where, ctx(E, sc)).fn : null, i = src.cols.map(function (c) { return c.name; }).indexOf('\u0000pl'), s = new Set(); src.run(ROOT).forEach(function (r) { if (r[i] !== null && (!f || f({ row: r, parent: null }) === true)) s.add(r[i]); }); return s.size;
    } catch (e) { return null; }
  }
  function mergeRows(st, S, E, tnode) {
    try { var j = { type: 'join', kind: 'FULL', left: merge(tnode, { mark: '\u0000a' }), right: st.source.type === 'table' || st.source.type === 'derived' || st.source.type === 'values' ? merge(st.source, { mark: '\u0000b' }) : st.source, on: st.on, line: st.line }, p = X.compileSource(j, E.env, null), nm = p.cols.map(function (c) { return c.name; }), a = nm.indexOf('\u0000a'), b = nm.indexOf('\u0000b'), C = ctx(E, new Scope(p.cols, null), 'MERGE'), cl = st.clauses.map(function (c) { return { kind: c.kind, fn: c.cond ? cond(c.cond, C).fn : null }; }), n = 0;
      p.run(ROOT).forEach(function (r) { var k = r[a] === null ? 'nmt' : r[b] === null ? 'nms' : 'matched'; if (cl.some(function (c) { return c.kind === k && (!c.fn || c.fn({ row: r, parent: null }) === true); })) n++; }); return n;
    } catch (e) { return 1; }
  }

  /* ============================================================
     11. ПЛАН ИНСТРУКЦИИ
     ============================================================ */
  var KIND = { select: 'SELECT', insert: 'INSERT', update: 'UPDATE', 'delete': 'DELETE', merge: 'MERGE' };
  function planner(st, S) { var E = new Planner(S, new Env(null, S), null); E.option = st.option || ''; E.sniff = /RECOMPILE/.test(E.option); if (st.with) addCtes(st.with, E, null, st); return E; }
  function build(st, S) {
    var E = planner(st, S), root;
    if (st.type !== 'select') { root = planChange(st, S, E); root.leaves = E.leaves; return root; }
    var B = planQuery(st.query, E, null, { st: st }); root = best(B.alts).make(); if (st.query.body.into) root = mk('Table Insert', { logical: 'Insert', object: st.query.body.into.name, rows: root.rows, estRows: root.estRows, cost: 0.01 + root.estRows * 0.000001, detail: 'SELECT INTO создаёт новую таблицу', children: [root] });
    root.leaves = E.leaves; return root;
  }
  function costOf(st, S) { var E = planner(st, S); if (st.type === 'select') return best(planQuery(st.query, E, null, { st: st }).alts).cost; var c = 0; each(planChange(st, S, E), function (n) { c += n.cost; }); return c; }
  function q2(n) { return '[' + n + ']'; }
  // Какой индекс помог бы: пробуем добавить и сравниваем стоимость плана
  function missing(st, S, root, total) {
    var tries = [], bestI = null, seen = {};
    root.leaves.forEach(function (L) {
      if (L.ob.kind !== 'base' || L.t.rows.length < 100 || L.t.memory || L.hints && hintIx(L)) return; var t = L.t, z = sizeOf(S, L.db, t, indexesOf(t)[0]); if (z.pages < 2) return;
      var eq = [], rg = [], jo = []; (L.cs || []).forEach(function (c) { var g = c.sarg; if (!g || g.no || g.notnull) return; (g.type === 'eq' ? eq : rg).push(g.col); });
      (L.joins || []).forEach(function (i) { jo.push(i); }); eq = uniq(eq); rg = uniq(rg).filter(function (i) { return eq.indexOf(i) < 0; });
      function add(keys) { keys = uniq(keys); if (!keys.length) return; var k = t.name + keys.join(); if (seen[k]) return; seen[k] = 1; tries.push({ L: L, keys: keys, inc: L.need.filter(function (i) { return keys.indexOf(i) < 0; }) }); }
      if (eq.length || rg.length) add(eq.concat(rg.slice(0, 1))); jo.forEach(function (i) { add([i].concat(eq).concat(rg.slice(0, 1))); });
    });
    tries.slice(0, 8).forEach(function (y) {
      var t = y.L.t, cl = clusteredOf(t), ck = cl && !isCs(cl) ? keyIdx(t, cl) : [], inc = y.inc.filter(function (i) { return ck.indexOf(i) < 0; });
      if (T.tableIndexes(t).some(function (x) { return !x.disabled && !x.filter && !isCs(x) && keyIdx(t, x).slice(0, y.keys.length).join() === y.keys.join() && (x.clustered || inc.every(function (i) { return ixCols(t, x).indexOf(i) >= 0; })); })) return;
      HYPO = { rows: t.rows, name: t.name, ix: { id: 99, name: 'IX_hypo', cols: y.keys.map(function (i) { return { name: t.columns[i].name }; }), include: inc.map(function (i) { return t.columns[i].name; }), unique: false, clustered: false } };
      try { var c = costOf(st, S); if (!bestI || c < bestI.c) bestI = { c: c, y: y, inc: inc }; } catch (e) { } finally { HYPO = null; }
    });
    if (!bestI) return null; var gain = Math.round(100 * (1 - bestI.c / total)); if (gain < (T.planFind(root, 'Index Spool').some(function (n) { return n.leaf === bestI.y.L; }) ? 3 : 25) || total < 0.0045) return null;
    var tb = bestI.y.L.t, kn = bestI.y.keys.map(function (i) { return tb.columns[i].name; }), inn = bestI.inc.map(function (i) { return tb.columns[i].name; });
    return { text: 'CREATE NONCLUSTERED INDEX ' + q2('IX_' + tb.name + '_' + kn.join('_')) + '\nON ' + q2(T.tableSchema(tb)) + '.' + q2(tb.name) + ' (' + kn.map(q2).join(', ') + ')' + (inn.length ? '\nINCLUDE (' + inn.map(q2).join(', ') + ')' : '') + ';', gain: gain, table: tb.name, keys: kn, include: inn };
  }
  function textOf(st) { return st.src ? st.src.slice(st.p0, st.p1).replace(/[\s;]+$/, '') : ''; }
  // Столбцы, по которым таблица соединяется, — кандидаты в индекс
  function linkCols(st, leaves) {
    walk(st, function (n) { if (n.type !== 'cmp' || n.op !== '=') return; var a = strip(n.left), b = strip(n.right); if (a.type !== 'col' || b.type !== 'col') return; [a, b].forEach(function (c) { leaves.forEach(function (L) { var i = T.colIndex(L.t, c.parts[c.parts.length - 1]); if (i < 0 || (c.parts.length > 1 && !same(c.parts[c.parts.length - 2], L.alias))) return; if (c.parts.length < 2 && leaves.filter(function (q) { return T.colIndex(q.t, c.parts[0]) >= 0; }).length > 1) return; L.joins = uniq((L.joins || []).concat(i)); }); }); });
  }
  function planStmt(st, S, o) {
    var r = { sql: textOf(st), kind: KIND[st.type], line: st.line, root: null, totalCost: 0, missingIndex: null, missingImpact: 0, tables: [], error: null }, dl = S.deadline, tk = S.ticks; S.deadline = Date.now() + 6000;
    var perm = T.checkPerm; T.checkPerm = null;
    try {
      var root = build(st, S), total = 0; each(root, function (n) { total += n.cost; }); r.totalCost = Math.round(total * 1e7) / 1e7;
      if (!o || !o.noMissing) { linkCols(st, root.leaves); var m = missing(st, S, root, total); if (m) { r.missingIndex = m.text; r.missingImpact = m.gain; r.missing = m; } }
      r.tables = readsOf(root); finish(root, total); r.root = root;
    } catch (e) { if (!(e instanceof T.SqlError)) { if (T.planDebug) throw e; if (typeof console !== 'undefined' && console.warn) console.warn('План: ' + (e && e.stack || e)); } r.error = e instanceof T.SqlError ? e : err(50099, 'Для этой инструкции план построить не удалось.'); }
    finally { S.deadline = dl; S.ticks = tk; HYPO = null; T.checkPerm = perm; } return r;
  }
  T.planStatement = planStmt;   // план одной разобранной инструкции в сеансе S — для лаборатории блокировок
  function finish(n, total) {
    n.estRows = n.estRows < 1 ? 1 : Math.round(n.estRows * 100) / 100; n.pct = total ? Math.round(100 * n.cost / total) : 0; n.cost = Math.round(n.cost * 1e7) / 1e7; n.rows = Math.round(n.rows);
    var est = n.estRows, act = n.rows; if (n.leaf && !n.leaf.t.memory && /Seek|Scan/.test(n.op) && Math.max(est, act) >= 100 && (est / Math.max(1, act) >= 10 || act / est >= 10)) n.warnings.push({ code: 'estimate', text: 'Оценка сильно разошлась с фактом: ожидалось строк ' + Math.round(est) + ', на деле ' + act + '. Из-за такой ошибки оптимизатор может выбрать неудачный план. Частые причины: переменная вместо значения, функция над столбцом, устаревшая статистика.' });
    var seen = {}; n.warnings = n.warnings.filter(function (w) { if (seen[w.text]) return false; seen[w.text] = 1; return true; });
    n.children.forEach(function (c) { finish(c, total); }); n.subtree = Math.round((n.cost + sum(n.children, function (c) { return c.subtree; })) * 1e7) / 1e7; return n;
  }
  // Чтения по таблицам — как в SET STATISTICS IO
  function readsOf(root) {
    var l = [], by = {}; function add(name, s, r, lob) { var x = by[name]; if (!x) l.push(x = by[name] = { name: name, scans: 0, reads: 0, lob: 0 }); x.scans += s; if (lob) x.lob += r; else x.reads += r; }
    each(root, function (n) { if (n.work) add('Worktable', n.work.scans, n.work.reads); }); each(root, function (n) { if (n.object && (n.leaf ? !n.leaf.t.memory && n.leaf.ob.kind !== 'pseudo' : n.change || n.fk || /Scan$/.test(n.op) && n.op !== 'Constant Scan')) add(n.object, n.scans, n.reads, n.lob); });
    return l.map(function (x) { x.scans = Math.round(x.scans); x.reads = Math.round(x.reads); return x; });
  }

  // Место инструкции в тексте скрипта
  var ps0 = PP.parseStatement;
  PP.parseStatement = function (first) { var t = this.peek(), st = ps0.call(this, first); if (st && st.type && st.p0 === undefined) { st.src = this.src; st.p0 = t.pos; st.p1 = this.toks[this.i].pos; } return st; };

  // opts: { dbs, now, setup — скрипт, который выполняется до запроса (создать индекс, добавить строки), max — не больше стольких планов }
  T.plan = function (sql, db, opts) {
    opts = opts || {}; var c = T.cloneDb(db), S = T.newSession(c, { dbs: opts.dbs, now: opts.now }), out = [];
    if (opts.setup) { var su = T.execute(opts.setup, c, { write: true, dbs: opts.dbs, now: opts.now }); if (su.error) return { stmts: [], error: su.error }; }
    if (opts.settings) S.settings = copy(opts.settings); if (opts.temps) S.temps = copy(opts.temps); if (opts.user) S.user = opts.user; S.home = c;
    S.settings.stats = null; ['showplan_text', 'showplan_all', 'showplan_xml'].forEach(function (k) { S.settings[k] = false; });
    S.planner = function (st) { if (out.length < (opts.max || 40)) out.push(planStmt(st, S, opts)); }; S.watch = watch;
    var r = T.execute(sql, c, { write: true, session: S, timeoutMs: opts.timeoutMs }); return { stmts: out, error: r.error };
  };
  // План одной строкой: Nested Loops(Index Seek[IX_a], Key Lookup[PK_T]) — удобно сравнивать
  T.planLine = function (n) { return n ? n.op + (n.op === 'UDX' || n.op === 'Sort' && n.logical !== 'Sort' ? '{' + n.logical + '}' : /Join|Aggregate|Union/.test(n.logical) && /^(Hash Match|Nested Loops|Merge Join)$/.test(n.op) && n.logical !== 'Inner Join' ? '{' + n.logical + '}' : '') + (n.index ? '[' + n.index + ']' : n.object ? '[' + n.object + ']' : '') + (n.children.length ? '(' + n.children.map(T.planLine).join(', ') + ')' : '') : ''; };
  T.planFind = function (n, op) { var r = []; if (n) each(n, function (x) { if (typeof op === 'function' ? op(x) : x.op === op) r.push(x); }); return r; };

  // Каждый результат выполнения умеет построить свой план: res.plan() — по состоянию базы до запуска
  var exec0 = T.execute;
  T.execute = function (sql, db, opts) {
    var s = opts && opts.session, d = s && s.db || db, snap = d && d.tables && !(s && s.planner) ? T.cloneDb(d) : null, tm = s ? copy(s.temps) : null, st = s ? copy(s.settings) : null, res = exec0(sql, db, opts);
    if (snap) { var memo1 = null; res.canWrite = !!(opts && opts.write); res.plan = function (setup) { function go() { return T.plan(sql, snap, { setup: setup, dbs: opts && opts.dbs, now: opts && opts.now, temps: tm, settings: st, user: s && s.user }); } return setup ? go() : memo1 || (memo1 = go()); }; }
    return res;
  };

  /* ============================================================
     12. SET STATISTICS IO, TIME, PROFILE; SET SHOWPLAN_TEXT / ALL / XML
     ============================================================ */
  T.keepsBatch([1067]);
  var pb0 = PP.parseBatches;
  PP.parseBatches = function () { var l = pb0.call(this); l.forEach(function (b) { if (b.stmts.length > 1 && b.stmts.some(function (s) { return s.type === 'setopt' && /^SHOWPLAN_/.test(s.opt); })) { b.error = err(1067, 'Инструкции SET SHOWPLAN должны быть единственными инструкциями в пакете.', b.line); b.error.hintText = 'Поставьте после SET SHOWPLAN_… ON и перед SET SHOWPLAN_… OFF отдельную строку GO.'; } }); return l; };
  function showKind(s) { return s.showplan_text ? 'text' : s.showplan_all ? 'all' : s.showplan_xml ? 'xml' : null; }
  var set0 = RUN.setopt;
  RUN.setopt = function (st, S) { var r = set0(st, S), s = S.settings; if (!S.watch && ((s.stats && Object.keys(s.stats).some(function (k) { return s.stats[k]; })) || showKind(s))) S.watch = watch; return r; };
  var CONTROL = { block: 1, 'if': 1, 'while': 1, 'try': 1, label: 1, 'goto': 1, 'return': 1, exec: 1, execstr: 1, setopt: 1 };
  function watch(st, S, run) {
    var kind = showKind(S.settings), p = null, s = S.settings.stats || {}, sig;
    if (kind && st.type !== 'setopt') return show(st, S, run, kind);
    if (KIND[st.type]) { if (S.planner) S.planner(st); else if (s.IO || s.TIME || s.PROFILE || s.XML) p = planStmt(st, S, { noMissing: true }); }
    if (p && s.TIME) T.say(S, 'Время синтаксического анализа и компиляции SQL Server:\n время ЦП = 0 мс, истекшее время = 1 мс.');
    sig = run(st, S);
    if (p && p.root) {
      if (s.IO) ioText(p).forEach(function (t) { T.say(S, t); });
      if (s.PROFILE) planTable(p, S, true); if (s.XML) xmlOut(p, S);
      if (s.TIME) { var t = timeOf(p); T.say(S, 'Время работы SQL Server:\n Время ЦП = ' + t.cpu + ' мс, затраченное время = ' + t.all + ' мс.'); }
    }
    return sig;
  }
  Object.defineProperty(T, 'planTime', { value: timeOf });
  // Время выводится из объёма работы, а не измеряется: у всех учеников числа одинаковы
  function timeOf(p) { var rows = 0, rd = 0; each(p.root, function (n) { rows += (n.rowsRead || n.rows) * (/Sort|Hash/.test(n.op) ? 2 : 1); rd += n.reads; }); var cpu = Math.round((rows * 0.0012 + rd * 0.004) / 1) || 0; return { cpu: cpu, all: cpu + Math.round(rd * 0.01) + 1 }; }
  function ioText(p) {
    return p.tables.map(function (t) { return 'Таблица "' + t.name + '". Число просмотров ' + t.scans + ', логических операций чтения ' + t.reads + ', физических операций чтения 0, операций чтения, выполненных с упреждением 0, логических операций чтения больших объектов ' + t.lob + ', физических операций чтения больших объектов 0, операций чтения больших объектов, выполненных с упреждением 0.'; });
  }
  T.ioText = ioText;
  function show(st, S, run, kind) {
    if (st.type === 'if') { T.putResult(S, [{ name: 'StmtText', type: T.TY.str(4000, true) }], [['IF ' + say(st.cond)]]); T.runStep(st.then, S); if (st.els) T.runStep(st.els, S); return null; }
    if (st.type === 'while') { T.putResult(S, [{ name: 'StmtText', type: T.TY.str(4000, true) }], [['WHILE ' + say(st.cond)]]); T.runStep(st.body, S); return null; }
    if (CONTROL[st.type] || st.type === 'use') return run(st, S);
    if (st.type === 'declare') run(st, S);
    var p = KIND[st.type] ? planStmt(st, S, { noMissing: true }) : null; if (p && p.error) throw p.error;
    if (kind === 'xml') { if (p) xmlOut(p, S); return null; }
    if (kind === 'all') { planTable(p || { sql: textOf(st), root: null, kind: st.type.toUpperCase() }, S, false); return null; }
    T.putResult(S, [{ name: 'StmtText', type: T.TY.str(4000, true) }], [[textOf(st)]]); if (p) T.putResult(S, [{ name: 'StmtText', type: T.TY.str(4000, true) }], lines(p.root).map(function (x) { return [x.text]; })); return null;
  }
  // Строки плана в виде дерева: |--Clustered Index Seek(OBJECT:([Bank].[dbo].[Clients].[PK_Clients]), SEEK:(…))
  function objText(n) { var ob = n.leaf ? n.leaf.ob : n.target, t = n.leaf ? n.leaf.t : n.target ? n.target.table : n.fk ? n.fk.t : null, d = ob ? ob.db : n.fk ? n.fk.db : null; return n.object ? 'OBJECT:(' + (d ? q2(d.name) + '.' + q2(T.tableSchema(t)) + '.' : '') + q2(n.object) + (n.index ? '.' + q2(n.index) : '') + (n.alias ? ' AS ' + q2(n.alias) : '') + ')' : ''; }
  function argText(n) {
    var a = [], full = function (l) { return both(l, true); }, o = objText(n); if (o) a.push(o);
    if (n.seekAst) a.push('SEEK:(' + full(n.seekAst) + ')' + (n.backward ? ' ORDERED BACKWARD' : ' ORDERED FORWARD')); else if (n.seek) a.push('SEEK:(' + n.seek + ')');
    if (n.pred && n.pred.length) a.push('WHERE:(' + full(n.pred.map(function (c) { return c.ast; })) + ')'); else if (n.predicate) a.push('WHERE:(' + n.predicate + ')');
    if (n.arg) a.push(n.arg); if (/Lookup/.test(n.op)) a.push('LOOKUP ORDERED FORWARD'); if (n.partitions) a.push('PARTITIONS:(' + n.partitions.list.join(', ') + ')');
    if (n.op === 'Sort') a.push((n.logical === 'Distinct Sort' ? 'DISTINCT ' : '') + 'ORDER BY:(' + n.detail.split(', ').map(function (x) { return / DESC$/.test(x) ? x : x + ' ASC'; }).join(', ') + ')'); else if (n.op === 'Compute Scalar' && n.detail) a.push('DEFINE:(' + n.detail + ')');
    if (n.maintains && n.maintains.length) a.push('INDEXES:(' + n.maintains.join(', ') + ')'); return a.join(', ');
  }
  function inside(n) { while (n.outside && n.children.length) n = n.children[0]; return n; }
  function lines(root) { root = inside(root); var l = [], id = 1; (function f(n, pre, last, par) { var me = ++id, lg = n.logical && n.logical !== n.op && !/^(Seek|Scan|Insert|Update|Delete|Merge|Compute Scalar|Aggregate)$/.test(n.logical) ? '(' + n.logical + ', ' : '(', arg = argText(n); l.push({ text: pre + '|--' + n.op + (lg + arg + ')').replace(', )', ')').replace(/^\(\)$/, ''), n: n, id: me, par: par, arg: arg }); n.children.forEach(function (c, i) { f(c, pre + (last ? '     ' : '|    '), i === n.children.length - 1, me); }); })(root, '  ', true, 1); return l; }
  T.planText = function (root) { return lines(root).map(function (x) { return x.text; }).join('\n'); };
  function planTable(p, S, actual) {
    var N = T.TY.str(4000, true), I = T.TY.int(), R = T.TY.float(), cols = (actual ? [['Rows', T.TY.int('bigint')], ['Executes', T.TY.int('bigint')]] : []).concat([['StmtText', N], ['StmtId', I], ['NodeId', I], ['Parent', I], ['PhysicalOp', N], ['LogicalOp', N], ['Argument', N], ['EstimateRows', R], ['EstimatedCost', R], ['TotalSubtreeCost', R], ['OutputList', N], ['Warnings', N], ['Type', N]]).map(function (c) { return { name: c[0], type: c[1] }; });
    var rows = [(actual ? [p.root.rows, 1] : []).concat([p.sql, 1, 1, 0, null, null, '1', p.root ? inside(p.root).estRows : null, null, p.totalCost || null, null, null, p.kind])]; if (p.root) lines(p.root).forEach(function (x) { var n = x.n; rows.push((actual ? [n.rows, n.execs] : []).concat([x.text, 1, x.id, x.par, n.op, n.logical || n.op, x.arg || null, n.estRows, n.cost, n.subtree, n.output.join(', ') || null, n.warnings.map(function (w) { return w.text; }).join(' ') || null, 'PLAN_ROW'])); });
    T.putResult(S, cols, rows);
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function xmlOut(p, S) { var id = 0; function f(n) { return '<RelOp NodeId="' + (id++) + '" PhysicalOp="' + esc(n.op) + '" LogicalOp="' + esc(n.logical || n.op) + '" EstimateRows="' + n.estRows + '" EstimatedTotalSubtreeCost="' + n.subtree + '">' + (n.object ? '<Object Table="' + esc(q2(n.object)) + '"' + (n.index ? ' Index="' + esc(q2(n.index)) + '"' : '') + '/>' : '') + (n.seek ? '<SeekPredicates>' + esc(n.seek) + '</SeekPredicates>' : '') + (n.predicate ? '<Predicate>' + esc(n.predicate) + '</Predicate>' : '') + n.children.map(f).join('') + '</RelOp>'; } T.putResult(S, [{ name: 'Microsoft SQL Server 2005 XML Showplan', type: T.TY.str(-1, true) }], [['<ShowPlanXML xmlns="http://schemas.microsoft.com/sqlserver/2004/07/showplan"><StmtSimple StatementText="' + esc(p.sql) + '" StatementSubTreeCost="' + p.totalCost + '"><QueryPlan>' + f(inside(p.root)) + '</QueryPlan></StmtSimple></ShowPlanXML>']]); }

  /* ============================================================
     13. ПОЯСНЕНИЯ К ОПЕРАТОРАМ
     ============================================================ */
  function H(title, text, tip) { return { title: title, text: text, tip: tip }; }
  T.planHelp = {
    'Clustered Index Seek': H('Поиск в кластеризованном индексе', 'Сервер спускается по дереву индекса от корня к листу и сразу попадает на нужные строки. В листьях кластеризованного индекса лежат сами строки таблицы, поэтому больше никуда ходить не нужно.', 'Самый дешёвый способ найти строку по ключу: чтений столько, сколько уровней в дереве.'),
    'Index Seek': H('Поиск в некластеризованном индексе', 'Сервер находит нужные значения в отдельном упорядоченном списке — индексе. Если в индексе есть все столбцы запроса, таблица вообще не читается.', 'Смотрите на соседний Key Lookup: если он есть, индекс не покрывает запрос.'),
    'Clustered Index Scan': H('Просмотр кластеризованного индекса', 'Сервер читает всю таблицу, страницу за страницей, и проверяет условие для каждой строки.', 'Для отчёта по всей таблице это нормально. Если нужны несколько строк — не хватает индекса или условие мешает его использовать.'),
    'Index Scan': H('Просмотр индекса', 'Сервер читает индекс целиком. Индекс уже таблицы, поэтому это дешевле полного просмотра, но поиска здесь нет.', 'Проверьте, не стоит ли над столбцом функция и не начинается ли шаблон LIKE со знака %.'),
    'Table Scan': H('Просмотр таблицы (кучи)', 'У таблицы нет кластеризованного индекса: строки лежат как попало, и чтобы найти хотя бы одну, приходится прочитать все страницы.', 'Почти каждой постоянной таблице нужен кластеризованный индекс — обычно это первичный ключ.'),
    'Columnstore Index Scan': H('Просмотр колоночного индекса', 'Данные хранятся по столбцам и сильно сжаты: читаются только те столбцы, которые нужны запросу.', 'Хорош для сумм и группировок по миллионам строк, плох для поиска одной строки.'),
    'Key Lookup': H('Поиск строки по ключу', 'В некластеризованном индексе не хватило столбцов. За каждой найденной строкой сервер отдельно ходит в таблицу по ключу.', 'Для десятка строк это быстро, для тысяч — дороже полного просмотра. Лекарство — добавить столбцы в INCLUDE.'),
    'RID Lookup': H('Поиск строки по адресу', 'То же, что Key Lookup, но таблица — куча: строка ищется по её адресу (файл, страница, место на странице).', 'Лекарство то же: INCLUDE. А самой таблице, скорее всего, нужен кластеризованный индекс.'),
    'Nested Loops': H('Вложенные циклы', 'Для каждой строки верхнего входа выполняется нижний вход. Как ВПР: берём строку и ищем ей пару.', 'Идеально, когда сверху мало строк, а снизу есть поиск по индексу. Если нижний вход — просмотр таблицы, работа умножается на число строк сверху.'),
    'Hash Match': H('Хеш-таблица', 'Меньший вход целиком раскладывается в памяти по «ящикам», затем большой вход читается один раз и сверяется с ящиками. Так соединяют большие неупорядоченные наборы и считают группы.', 'Требует памяти и ничего не отдаёт, пока не прочитан первый вход. Появился вместо Nested Loops — возможно, не хватает индекса по столбцу соединения.'),
    'Merge Join': H('Соединение слиянием', 'Оба входа уже упорядочены по столбцу соединения, и сервер идёт по ним одновременно, как по двум алфавитным спискам.', 'Самое экономное соединение больших наборов, если порядок даёт индекс. Если перед ним стоит Sort — платим за сортировку.'),
    'Sort': H('Сортировка', 'Собирает все строки в памяти и сортирует. Нужна для ORDER BY, DISTINCT, окон и групп, если строки не пришли уже в нужном порядке.', 'Индекс с тем же порядком столбцов убирает сортировку совсем. Top N Sort держит в памяти только N лучших строк.'),
    'Stream Aggregate': H('Потоковая агрегация', 'Строки приходят упорядоченными по столбцам группировки: пока значение не сменилось, это одна группа. Памяти почти не нужно.', 'Без GROUP BY считает один итог по всем строкам.'),
    'Top': H('Первые строки', 'Пропускает заданное число строк и останавливает всё, что ниже: чтение прекращается, как только строк хватило.', 'Вместе с индексом в нужном порядке даёт мгновенный ответ даже на огромной таблице.'),
    'Filter': H('Фильтр', 'Проверяет условие, которое нельзя было проверить при чтении таблицы: HAVING, условие на оконную функцию, IS NULL после LEFT JOIN.', 'Чем выше в плане фильтр, тем больше лишней работы сделано до него.'),
    'UDX': H('Сборка документа', 'Принимает все строки подзапроса и складывает их в один документ: FOR JSON — в текст JSON, FOR XML — в XML. На выходе одна строка с одним столбцом.', 'Элементы идут в том порядке, в каком пришли строки, поэтому нужен ORDER BY. В зависимом подзапросе документ собирается заново для каждой внешней строки.'),
    'FOR JSON': H('Результат в виде JSON', 'Все строки запроса складываются в один документ JSON. Сервер делает это, когда отправляет ответ, поэтому в настоящем плане и в SHOWPLAN этого шага нет — здесь он показан для наглядности.', 'Время тратится на чтение строк ниже по плану — ускоряйте его. Длинный документ сервер присылает по частям, в нескольких строках: программа должна их склеить.'),
    'FOR XML': H('Результат в виде XML', 'Все строки запроса складываются в один документ XML. Без TYPE сервер делает это, когда отправляет ответ, поэтому в настоящем плане и в SHOWPLAN этого шага нет — здесь он показан для наглядности.', 'С TYPE и в подзапросе документ собирает оператор плана UDX. Без TYPE длинный документ приходит по частям, в нескольких строках.'),
    'Compute Scalar': H('Вычисление', 'Считает выражения: формулы, CASE, преобразования типов.', 'Обычно почти ничего не стоит. Исключение — вызов своей скалярной функции для каждой строки.'),
    'Segment': H('Деление на секции', 'Отмечает, где в упорядоченном потоке начинается новая секция окна (PARTITION BY).', 'Работает только по отсортированным строкам, поэтому перед ним часто стоит Sort.'),
    'Sequence Project': H('Нумерация в окне', 'Считает ROW_NUMBER, RANK, DENSE_RANK и NTILE, проходя строки секции по порядку.', 'Индекс по столбцам PARTITION BY и ORDER BY из OVER убирает сортировку перед ним.'),
    'Window Spool': H('Рамка окна', 'Держит строки, которые видит оконная функция: для нарастающего итога, LAG, среднего по соседним строкам.', 'Пишите рамку ROWS явно: с RANGE (так по умолчанию) она хранится на диске.'),
    'Concatenation': H('Объединение потоков', 'Отдаёт строки первого входа, потом второго и так далее. Так выполняется UNION ALL.', 'Повторов не ищет — поэтому UNION ALL быстрее UNION.'),
    'Constant Scan': H('Готовые строки', 'Строки, которые не нужно читать из таблицы: SELECT без FROM, список VALUES.', 'Если Constant Scan стоит вместо таблицы, сервер понял, что условие никогда не выполнится, и не стал её читать.'),
    'Table Spool': H('Временная копия строк', 'Складывает строки во временную таблицу в tempdb, чтобы не получать их заново или чтобы не менять то, что ещё читается.', 'В UPDATE защищает от повторной обработки строки, которая «переехала» внутри индекса.'),
    'Index Spool': H('Временный индекс', 'Сервер на лету строит индекс в tempdb, потому что постоянного нет, а искать нужно много раз.', 'Прямая подсказка: создайте такой индекс сами.'),
    'Table-valued function': H('Табличная функция', 'Строки возвращает функция. Что происходит внутри, оптимизатор не видит.', 'Встроенная функция (RETURNS TABLE AS RETURN) раскрывается в план запроса и работает лучше.'),
    'System View': H('Служебное представление', 'Читает системные таблицы базы: список таблиц, столбцов, индексов.', 'На скорость ваших запросов не влияет.'),
    'Assert': H('Проверка', 'Проверяет ограничения: внешние ключи, CHECK, «подзапрос вернул не больше одной строки». Если условие нарушено, команда прерывается с ошибкой.', 'Проверки не бесплатны: у внешнего ключа должен быть индекс.'),
    'Clustered Index Insert': H('Вставка в кластеризованный индекс', 'Записывает новые строки в таблицу на место, которое определяет ключ, и заодно в некластеризованные индексы.', 'Каждый индекс таблицы — это ещё одна запись на каждую строку.'),
    'Clustered Index Update': H('Изменение строк', 'Меняет значения прямо в строках таблицы. Некластеризованные индексы обновляются, только если в них есть изменённые столбцы.', 'Чтобы не менять лишнего, условие WHERE должно находить строки поиском, а не просмотром.'),
    'Clustered Index Delete': H('Удаление строк', 'Удаляет строки из таблицы и из всех её индексов.', 'Перед удалением сервер проверяет таблицы, которые ссылаются на эту: без индекса по внешнему ключу это полный просмотр.'),
    'Clustered Index Merge': H('Слияние (MERGE)', 'За один проход вставляет, меняет и удаляет строки — для каждой действие выбрано заранее.', 'Источник не должен содержать повторов по ключу.'),
    'Table Insert': H('Вставка в кучу', 'Дописывает строки туда, где есть свободное место: порядка у кучи нет.', 'Так работает SELECT INTO и загрузка во временную таблицу.'),
    'Table Update': H('Изменение строк кучи', 'Меняет строки таблицы без кластеризованного индекса. Если строка выросла и не помещается на странице, она переезжает, а на старом месте остаётся ссылка.', 'Много таких ссылок замедляют чтение — помогает ALTER TABLE … REBUILD.'),
    'Table Delete': H('Удаление строк кучи', 'Удаляет строки таблицы без кластеризованного индекса.', 'Опустевшие страницы кучи могут остаться занятыми до перестройки.'),
    'Table Merge': H('Слияние (MERGE) в куче', 'Вставляет, меняет и удаляет строки таблицы без кластеризованного индекса.', 'Для MERGE почти всегда нужен уникальный ключ цели.'),
    'Inserted Scan': H('Новые строки', 'Чтение таблицы inserted внутри триггера.', 'В ней все строки одной команды, а не одна.'),
    'Deleted Scan': H('Старые строки', 'Чтение таблицы deleted внутри триггера.', 'В ней все строки одной команды, а не одна.'),
    'Parameter Table Scan': H('Результат процедуры', 'Строки, которые вернула процедура в INSERT … EXEC.', 'Сколько их будет, оптимизатор заранее не знает.')
  };
  T.planLogical = { 'Inner Join': 'внутреннее соединение', 'Left Outer Join': 'левое внешнее соединение', 'Right Outer Join': 'правое внешнее соединение', 'Full Outer Join': 'полное внешнее соединение', 'Left Semi Join': 'полусоединение: есть ли пара (EXISTS, IN)', 'Right Semi Join': 'полусоединение: есть ли пара (EXISTS, IN)', 'Left Anti Semi Join': 'антисоединение: пары быть не должно (NOT EXISTS)', 'Right Anti Semi Join': 'антисоединение: пары быть не должно (NOT EXISTS)', Aggregate: 'агрегация', 'Top N Sort': 'только первые N строк', 'Distinct Sort': 'с удалением повторов', 'Eager Spool': 'сначала все строки сразу', 'Lazy Spool': 'строки по мере надобности', Union: 'объединение без повторов' };
})(typeof window !== 'undefined' ? window : globalThis);
