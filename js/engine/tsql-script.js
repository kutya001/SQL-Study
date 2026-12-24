/* ============================================================
   Учебный движок T-SQL. Часть 6: инструкции
   Разбор и выполнение всего, кроме самого SELECT: пакеты и GO, переменные, IF / WHILE / TRY, INSERT / UPDATE / DELETE / MERGE,
   CREATE / ALTER / DROP, процедуры, функции, триггеры, курсоры, транзакции, динамический SQL.
   Расширение (безопасность, резервные копии, DBCC…) — tsql-admin.js: T.addStatement, T.addDdl, T.addProc.
   ============================================================ */
(function (G) {
  'use strict';
  var T = G.TSQL, err = T.err, TY = T.TY, convert = T.convert, P = T.Parser.prototype, X = T._x, copy = T.copyObj;
  function low(s) { return String(s == null ? '' : s).toLowerCase(); }
  function up(s) { return String(s == null ? '' : s).toUpperCase(); }
  function hint(e, text) { e.hintText = text; return e; }

  /* ============================================================
     РАЗБОР
     ============================================================ */
  var START = {}; ('SELECT WITH DECLARE SET DROP USE INSERT UPDATE DELETE MERGE CREATE ALTER TRUNCATE EXEC EXECUTE GRANT REVOKE DENY BACKUP RESTORE BEGIN COMMIT ROLLBACK SAVE WHILE IF PRINT RAISERROR ' +
    'RETURN BREAK CONTINUE GOTO OPEN FETCH CLOSE DEALLOCATE WAITFOR DBCC KILL CHECKPOINT RECONFIGURE REVERT BULK SHUTDOWN').split(' ').forEach(function (k) { START[k] = 1; });
  var STMT = T._stmts = {}, DDL = T._ddl = {}, RUN = T._run = {};
  // T.addStatement('BACKUP', разбор, выполнение): разбор вызывается, когда инструкция начинается с этого слова
  T.addStatement = function (word, parse, run) { STMT[word] = parse; if (run) RUN[low(word)] = run; START[word] = 1; };
  // T.addDdl('LOGIN', { create: разбор, alter: разбор, drop: разбор }): второе слово после CREATE / ALTER / DROP
  T.addDdl = function (word, o) { DDL[word] = o; };
  T.addRun = function (type, fn) { RUN[type] = fn; };

  P.src2 = function (a, b) { var e = b === undefined ? this.i : b; return this.src.slice(this.toks[a].pos, this.toks[e].pos).trim(); };
  P.word = function () { var t = this.next(); if (t.type !== 'id' && t.type !== 'kw') throw this.fail(t); return up(t.value); };
  P.name = function () { var t = this.peek(); if (t.type === 'id') { this.i++; return t.value; } throw this.fail(); };
  P.words = function () { // слова подряд: acceptWords('NO', 'ACTION')
    for (var k = 0; k < arguments.length; k++) if (!this.isWord(arguments[k], k)) return false;
    this.i += arguments.length; return true;
  };
  P.atEnd = function () { return this.peek().type === 'eof' || this.isGo(); };
  // GO — это не команда T-SQL, а разделитель пакетов: отдельная строка
  P.isGo = function (k) {
    var t = this.peek(k), p = this.toks[this.i + (k || 0) - 1];
    return t.type === 'id' && !t.quoted && up(t.value) === 'GO' && (!p || p.line < t.line || (p.type === 'op' && p.value === ';'));
  };

  // Весь скрипт: пакеты [{ stmts, error, count }]. Ошибка в одном пакете не мешает разобрать остальные
  P.parseBatches = function () {
    var out = [];
    while (true) {
      while (this.isGo() || this.acceptOp(';')) if (this.isGo()) this.i++;
      if (this.peek().type === 'eof') break;
      var b = { stmts: [], error: null, count: 1, line: this.peek().line };
      this.batchStart = this.i;
      try { b.stmts = this.parseStatements(true); }
      catch (e) { b.error = e; while (!this.atEnd()) this.i++; }
      if (this.isGo()) { this.i++; if (this.peek().type === 'num' && this.peek().line === this.toks[this.i - 1].line) b.count = this.next().value; }
      out.push(b);
    }
    return out;
  };
  P.blockEnd = function () { return this.atEnd() || this.isKw('END'); };
  P.parseStatements = function (top) {
    var list = [], terminated = true;
    while (true) {
      while (this.acceptOp(';')) terminated = true;
      if (top ? this.atEnd() : this.blockEnd()) break;
      if (!terminated && this.isKw('WITH')) {
        throw hint(err(319, 'Неправильный синтаксис около ключевого слова "with". Если эта инструкция является обобщенным табличным выражением, предыдущая инструкция должна заканчиваться точкой с запятой.', this.peek().line),
          'Поставьте точку с запятой в конце предыдущей инструкции (перед WITH): ...; WITH cte AS (...)');
      }
      if (!terminated && this.isWord('THROW')) throw hint(err(102, 'Неправильный синтаксис около конструкции "THROW".', this.peek().line), 'Перед THROW предыдущая команда должна заканчиваться точкой с запятой. Например: ROLLBACK; THROW;');
      var st = this.parseStatement(top && !list.length);
      list.push(st); terminated = false;
      this.checkBoundary();
    }
    return list;
  };
  // Следующая инструкция без точки с запятой допустима, если она начинается с ключевого слова
  P.checkBoundary = function () {
    if (this.isOp(';') || this.blockEnd() || this.isKw('ELSE')) return;
    var t = this.peek();
    if ((t.type === 'kw' && START[t.value]) || (t.type === 'id' && !t.quoted && (STMT[up(t.value)] || this.isOp(':', 1)))) return;
    throw this.fail(t);
  };

  P.parseStatement = function (first) {
    var t = this.peek(), line = t.line, w = t.type === 'kw' || (t.type === 'id' && !t.quoted) ? up(t.value) : '';
    if (w && STMT[w] && !(t.type === 'id' && this.isOp(':', 1))) { var s0 = STMT[w].call(this, t); if (s0) { if (!s0.line) s0.line = line; return s0; } }
    if (t.type === 'id' && this.isOp(':', 1)) { this.i += 2; return { type: 'label', name: low(t.value), line: line }; }
    if (first && t.type === 'id') return this.parseExec(true);   // процедуру в начале пакета можно вызвать и без EXEC
    throw this.fail();
  };

  function selectStmt(t) {
    // WITH … перед INSERT / UPDATE / DELETE / MERGE
    if (this.isKw('WITH')) {
      var save = this.i, w = this.parseWith();
      if (this.isKw('INSERT') || this.isKw('UPDATE') || this.isKw('DELETE') || this.isKw('MERGE')) { var d = STMT[this.peek().value].call(this, this.peek()); d.with = w; d.line = t.line; return d; }
      this.i = save;
    }
    var st = { type: 'select', query: this.parseQuery(true), line: t.line };
    this.parseOption(st);
    return st;
  }
  P.parseWith = function () {
    this.expectKw('WITH'); var list = [];
    do {
      var nm = this.ident(), cols = this.isOp('(') ? this.parseNameList() : null;
      this.expectKw('AS'); this.expectOp('('); var q = this.parseQuery(false); this.expectOp(')');
      list.push({ name: nm.value, cols: cols, query: q, line: nm.line });
    } while (this.acceptOp(','));
    return list;
  };
  P.parseOption = function (st) {
    if (!this.acceptKw('OPTION')) return;
    this.expectOp('(');
    var depth = 1, from = this.i;
    if (this.acceptWord('MAXRECURSION')) { var n = this.next(); if (n.type !== 'num') throw this.fail(n); st.maxrecursion = n.value; }
    while (depth > 0) { var o = this.next(); if (o.type === 'eof') throw this.fail(o); if (o.type === 'op' && o.value === '(') depth++; if (o.type === 'op' && o.value === ')') depth--; if (o.type === 'id' && up(o.value) === 'MAXRECURSION') st.maxrecursion = this.next().value; }
    st.option = up(this.src2(from, this.i - 1));   // подсказки запросу: HASH JOIN, FORCE ORDER, RECOMPILE… — учитывает план
  };
  STMT.SELECT = STMT.WITH = selectStmt;
  // ( SELECT … ) UNION … в начале инструкции
  var baseStatement = P.parseStatement;
  P.parseStatement = function (first) { if (this.isOp('(')) return selectStmt.call(this, this.peek()); return baseStatement.call(this, first); };

  STMT.USE = function (t) { this.i++; return { type: 'use', name: this.name(), line: t.line }; };

  /* ---------- Переменные ---------- */
  P.parseTypeRef = function (isDeclare) {
    // пользовательский тип: dbo.PhoneNumber или табличный тип для параметра
    var t = this.peek(), a = this.i;
    if (t.type === 'id' && (this.isOp('.', 1) || !KNOWN_TYPES[up(t.value)])) { var n = this.parseObjectName(), u = { user: n, line: t.line }; if (this.isOp('(')) { this.skipParens(); u.sized = true; } return u; }
    var ty = this.parseDataType(isDeclare); ty = copy(ty); ty.decl = low(this.src2(a)).replace(/\s+/g, '');
    if (t.value && up(t.value) === 'SYSNAME') ty.decl = 'sysname';
    return ty;
  };
  var KNOWN_TYPES = {}; ('INT INTEGER BIGINT SMALLINT TINYINT BIT DECIMAL NUMERIC DEC MONEY SMALLMONEY FLOAT REAL VARCHAR CHAR TEXT NVARCHAR NCHAR NTEXT DATE DATETIME DATETIME2 SMALLDATETIME DATETIMEOFFSET TIME UNIQUEIDENTIFIER ' +
    'VARBINARY BINARY IMAGE XML SQL_VARIANT ROWVERSION TIMESTAMP SYSNAME HIERARCHYID GEOGRAPHY GEOMETRY CURSOR VECTOR JSON CHARACTER NATIONAL DOUBLE').split(' ').forEach(function (k) { KNOWN_TYPES[k] = 1; });
  STMT.DECLARE = function (t) {
    this.i++;
    // DECLARE c CURSOR … FOR SELECT …
    if (this.peek().type === 'id') {
      var cn = this.name(), opts = [];
      while (!this.isKw('CURSOR')) opts.push(this.word());
      return this.cursorBody({ type: 'cursor', name: cn, opts: opts, line: t.line });
    }
    var vars = [];
    do {
      var v = this.next(); if (v.type !== 'var') throw this.fail(v);
      this.acceptKw('AS'); if (this.acceptKw('CURSOR')) { vars.push({ name: v.value, cursor: true, line: v.line }); continue; }
      if (this.isKw('TABLE')) { this.i++; vars.push({ name: v.value, table: this.parseTableBody(v.value), line: v.line }); continue; }
      var dt = this.parseTypeRef(true), init = null;
      if (this.acceptOp('=')) init = this.parseExpr();
      vars.push({ name: v.value, dtype: dt, init: init, line: v.line });
    } while (this.acceptOp(','));
    return { type: 'declare', vars: vars, line: t.line };
  };
  // … CURSOR [LOCAL FAST_FORWARD …] FOR SELECT … [FOR UPDATE OF …]
  P.cursorBody = function (n) {
    this.expectKw('CURSOR');
    while (!this.isKw('FOR')) n.opts.push(this.word());
    this.i++; n.query = this.parseQuery(true); n.forUpdate = false;
    if (this.isKw('FOR')) { this.i++; if (this.acceptKw('READ')) this.word(); else { this.expectKw('UPDATE'); n.forUpdate = true; if (this.acceptKw('OF')) do { this.name(); } while (this.acceptOp(',')); } }
    return n;
  };
  // Имя курсора или переменная типа CURSOR
  P.cursorName = function () { this.acceptWord('GLOBAL'); var t = this.peek(); if (t.type === 'var') { this.i++; return t.value; } return this.name(); };
  var SETOPS = { '||=': 1, '=': 1, '+=': 1, '-=': 1, '*=': 1, '/=': 1, '%=': 1, '&=': 1, '|=': 1, '^=': 1 };
  var ONOFF = {}; ('NOCOUNT XACT_ABORT ANSI_NULLS QUOTED_IDENTIFIER ANSI_WARNINGS ANSI_PADDING ANSI_DEFAULTS ANSI_NULL_DFLT_ON ARITHABORT ARITHIGNORE CONCAT_NULL_YIELDS_NULL NUMERIC_ROUNDABORT IMPLICIT_TRANSACTIONS PARSEONLY NOEXEC FMTONLY SHOWPLAN_ALL SHOWPLAN_TEXT SHOWPLAN_XML CURSOR_CLOSE_ON_COMMIT REMOTE_PROC_TRANSACTIONS FORCEPLAN').split(' ').forEach(function (k) { ONOFF[k] = 1; });
  STMT.SET = function (st0) {
    this.i++;
    var t = this.next();
    if (t.type === 'var') {
      var op = this.next();
      if (op.type !== 'op' || !SETOPS[op.value]) throw this.fail(op);
      if (op.value === '=' && this.isKw('CURSOR')) return this.cursorBody({ type: 'cursor', name: t.value, opts: [], line: t.line });     // SET @c = CURSOR FOR SELECT …
      var ex = this.parseExpr();
      if (op.value !== '=') ex = { type: 'bin', op: T.intern(op.value.slice(0, -1)), left: { type: 'var', name: t.value, line: t.line }, right: { type: 'paren', expr: ex, line: t.line }, line: t.line };
      return { type: 'set', name: t.value, expr: ex, line: t.line };
    }
    var name = up(t.value);
    if (name === 'LANGUAGE') return { type: 'setopt', opt: name, value: String(this.next().value), line: t.line };
    if (name === 'DATEFIRST') { var n = this.next(); if (n.type !== 'num') throw this.fail(n); return { type: 'setopt', opt: name, value: n.value, line: t.line }; }
    if (name === 'DATEFORMAT') return { type: 'setopt', opt: name, value: low(this.next().value), line: t.line };
    if (name === 'TRANSACTION') {
      this.expectWord('ISOLATION'); this.expectWord('LEVEL');
      var lv = this.word(); if (lv === 'READ') lv += ' ' + this.word(); else if (lv === 'REPEATABLE') lv += ' ' + this.word();
      if (['READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SNAPSHOT', 'SERIALIZABLE'].indexOf(lv) < 0) throw this.fail(this.toks[this.i - 1]);
      return { type: 'setopt', opt: 'ISOLATION', value: lv, line: t.line };
    }
    if (name === 'IDENTITY_INSERT') { var on = this.parseObjectName(); return { type: 'setopt', opt: name, table: on, value: this.onOff(), line: t.line }; }
    if (name === 'STATISTICS') { var kinds = []; do { kinds.push(this.word()); } while (this.acceptOp(',')); return { type: 'setopt', opt: 'STATISTICS', kinds: kinds, value: this.onOff(), line: t.line }; }
    if (name === 'CONTEXT_INFO') return { type: 'setopt', opt: name, value: this.parsePrimary(), line: t.line };
    if (name === 'ROWCOUNT') return { type: 'setopt', opt: name, value: this.parsePrimary(), line: t.line };
    if (name === 'LOCK_TIMEOUT' || name === 'DEADLOCK_PRIORITY' || name === 'TEXTSIZE' || name === 'QUERY_GOVERNOR_COST_LIMIT') { if (this.isOp('-')) this.i++; return { type: 'setopt', opt: name, value: this.next().value, line: t.line }; }
    if (ONOFF[name]) { var more = []; while (this.acceptOp(',')) { if (!ONOFF[up(this.peek().value)]) throw this.fail(); more.push(this.word()); } return { type: 'setopt', opt: name, more: more, value: this.onOff(), line: t.line }; }   // SET NOCOUNT, XACT_ABORT ON
    throw this.fail(t);
  };
  P.onOff = function () { if (this.acceptKw('ON')) return true; if (this.acceptKw('OFF')) return false; throw this.fail(); };

  /* ---------- Ход выполнения ---------- */
  STMT.BEGIN = function (t) {
    if (this.isKw('TRAN', 1) || this.isKw('TRANSACTION', 1) || this.isKw('DISTRIBUTED', 1)) { this.i += this.isKw('DISTRIBUTED', 1) ? 3 : 2; var n = this.tranName(); if (this.isKw('WITH') && this.isWord('MARK', 1)) { this.i += 2; if (this.peek().type === 'str') this.i++; } return { type: 'begintran', name: n, line: t.line }; }
    this.i++;
    if (this.acceptWord('TRY')) {
      var body = this.parseStatements(); this.expectKw('END'); this.expectWord('TRY'); this.acceptOp(';');
      if (!(this.isKw('BEGIN') && this.isWord('CATCH', 1))) throw hint(this.fail(), 'Сразу после END TRY должен идти блок BEGIN CATCH … END CATCH.');
      this.i += 2; var c = this.parseStatements(); this.expectKw('END'); this.expectWord('CATCH');
      return { type: 'try', body: body, handler: c, line: t.line };
    }
    var list = this.parseStatements();
    if (!list.length) throw hint(this.fail(), 'Блок BEGIN … END не может быть пустым.');
    if (!this.acceptKw('END')) throw hint(this.fail(), 'Блок BEGIN не закрыт словом END.');
    return { type: 'block', body: list, line: t.line };
  };
  P.tranName = function () { var t = this.peek(); if ((t.type === 'id' && !this.isGo() && !STMT[up(t.value)]) || t.type === 'var') { this.i++; return t.type === 'var' ? { v: t.value } : t.value; } return null; };
  STMT.COMMIT = function (t) { this.i++; if (!this.acceptKw('TRAN') && !this.acceptKw('TRANSACTION')) this.acceptWord('WORK'); var n = this.tranName(); if (this.isKw('WITH')) { this.i++; this.skipParens(); } return { type: 'commit', name: n, line: t.line }; };
  STMT.ROLLBACK = function (t) { this.i++; if (!this.acceptKw('TRAN') && !this.acceptKw('TRANSACTION')) this.acceptWord('WORK'); return { type: 'rollback', name: this.tranName(), line: t.line }; };
  STMT.SAVE = function (t) { this.i++; if (!this.acceptKw('TRAN')) this.expectKw('TRANSACTION'); var n = this.tranName(); if (!n) throw this.fail(); return { type: 'savetran', name: n, line: t.line }; };
  P.skipParens = function () { this.expectOp('('); var d = 1; while (d > 0) { var t = this.next(); if (t.type === 'eof') throw this.fail(t); if (t.type === 'op' && t.value === '(') d++; if (t.type === 'op' && t.value === ')') d--; } };
  STMT.IF = function (t) {
    this.i++; var c = this.parseExpr(), th = this.parseStatement(), el = null;
    var save = this.i; while (this.acceptOp(';')) { }
    if (this.acceptKw('ELSE')) el = this.parseStatement(); else this.i = save;
    return { type: 'if', cond: c, then: th, els: el, line: t.line };
  };
  STMT.WHILE = function (t) { this.i++; var c = this.parseExpr(); return { type: 'while', cond: c, body: this.parseStatement(), line: t.line }; };
  STMT.BREAK = function () { this.i++; return { type: 'break' }; };
  STMT.CONTINUE = function () { this.i++; return { type: 'continue' }; };
  STMT.GOTO = function () { this.i++; return { type: 'goto', name: low(this.name()) }; };
  STMT.RETURN = function (t) {
    this.i++; var n = { type: 'return', expr: null, line: t.line }, p = this.peek();
    if (this.isOp(';') || this.blockEnd() || this.isKw('ELSE') || (p.type === 'kw' && START[p.value])) return n;
    n.expr = this.parseExpr(); return n;
  };
  STMT.PRINT = function (t) { this.i++; return { type: 'print', expr: this.parseExpr(), line: t.line }; };
  STMT.THROW = function (t) {
    this.i++; if (this.isOp(';') || this.blockEnd() || this.isKw('ELSE')) return { type: 'throw', line: t.line };
    var a = this.parseExpr(); this.expectOp(','); var b = this.parseExpr(); this.expectOp(','); return { type: 'throw', num: a, msg: b, state: this.parseExpr(), line: t.line };
  };
  STMT.RAISERROR = function (t) {
    this.i++; this.expectOp('('); var a = []; do { a.push(this.parseExpr()); } while (this.acceptOp(',')); this.expectOp(')');
    if (a.length < 3) throw hint(this.fail(this.toks[this.i - 1]), 'RAISERROR ждёт три части: текст, уровень серьёзности и состояние. Например: RAISERROR(N\'Нет такого клиента\', 16, 1);');
    if (this.acceptKw('WITH')) do { this.word(); } while (this.acceptOp(','));
    return { type: 'raiserror', args: a, line: t.line };
  };
  STMT.WAITFOR = function (t) { this.i++; var k = this.word(); if (k !== 'DELAY' && k !== 'TIME') throw this.fail(this.toks[this.i - 1]); return { type: 'waitfor', kind: k, expr: this.parseExpr(), line: t.line }; };

  /* ---------- Курсоры ---------- */
  STMT.OPEN = function (t) { this.i++; return { type: 'open', name: this.cursorName(), line: t.line }; };
  STMT.CLOSE = function (t) { this.i++; return { type: 'close', name: this.cursorName(), line: t.line }; };
  STMT.DEALLOCATE = function (t) { this.i++; return { type: 'deallocate', name: this.cursorName(), line: t.line }; };
  STMT.FETCH = function (t) {
    this.i++; var dir = 'NEXT', n = null;
    if (['NEXT', 'PRIOR', 'FIRST', 'LAST'].some(function (w) { return this.isWord(w); }, this)) dir = this.word();
    else if (this.isWord('ABSOLUTE') || this.isWord('RELATIVE')) { dir = this.word(); n = this.parseExpr(); }
    this.acceptKw('FROM'); var nm = this.cursorName(), into = [];
    if (this.acceptKw('INTO')) do { var v = this.next(); if (v.type !== 'var') throw this.fail(v); into.push(v.value); } while (this.acceptOp(','));
    return { type: 'fetch', dir: dir, n: n, name: nm, into: into, line: t.line };
  };

  /* ---------- EXEC ---------- */
  STMT.EXEC = STMT.EXECUTE = function (t) {
    if (this.isKw('AS', 1)) { // EXECUTE AS USER = 'x'
      this.i += 2; var w = this.word(), n = null; if (w !== 'CALLER' && w !== 'OWNER' && w !== 'SELF') { this.expectOp('='); n = this.parseExpr(); } if (this.isKw('WITH')) { this.i++; while (!this.isOp(';') && !this.blockEnd() && !(this.peek().type === 'kw' && START[this.peek().value])) this.i++; }
      return { type: 'execas', kind: w, name: n, line: t.line };
    }
    this.i++; return this.parseExec(false);
  };
  P.parseExec = function () {
    var t = this.peek(), n = { type: 'exec', args: [], line: t.line };
    if (this.isOp('(')) { this.i++; n.type = 'execstr'; n.expr = this.parseExpr(); this.expectOp(')'); if (this.acceptWord('AT')) n.at = this.name(); return n; }
    if (t.type === 'var' && this.isOp('=', 1)) { n.ret = t.value; this.i += 2; t = this.peek(); }
    if (t.type === 'var') { this.i++; n.nameVar = t.value; } else { var o = this.parseObjectName(); n.name = o.name; n.parts = o.parts; if (this.isOp(';') && this.peek(1).type === 'num') this.i += 2; }
    if (!(this.isOp(';') || this.blockEnd() || this.isKw('ELSE') || (this.peek().type === 'kw' && START[this.peek().value] && !this.isKw('NULL')))) do {
      var a = { name: null, line: this.peek().line };
      if (this.peek().type === 'var' && this.isOp('=', 1)) { a.name = this.next().value; this.i++; }
      if (this.acceptKw('DEFAULT')) a.def = true;
      else if (this.peek().type === 'id' && !this.isOp('(', 1)) { var id = this.name(); while (this.acceptOp('.')) id += '.' + this.name(); a.expr = { type: 'lit', value: id, ltype: TY.str(-1, true) }; }
      else if (this.peek().type === 'kw' && !this.isKw('NULL') && !this.isKw('CASE')) a.expr = { type: 'lit', value: this.next().value, ltype: TY.str(-1, true) };
      else {
        var from = this.i; a.expr = this.parsePrimaryArg();
        if (this.peek().type === 'op' && '+-*/%'.indexOf(this.peek().value) >= 0 && !this.isOp(',')) throw hint(this.fail(), 'В параметрах EXEC нельзя писать выражения. Посчитайте значение заранее: DECLARE @p … = …; EXEC Процедура @p;');
        if (a.expr.type === 'func') throw hint(err(102, 'Неправильный синтаксис около конструкции "' + this.toks[from].value + '".', a.line), 'Вызвать функцию прямо в параметрах EXEC нельзя. Сохраните её результат в переменную и передайте переменную.');
      }
      if (this.acceptWord('OUTPUT') || this.acceptWord('OUT')) a.out = true;
      n.args.push(a);
    } while (this.acceptOp(','));
    if (this.isKw('WITH') && (this.isWord('RECOMPILE', 1) || this.isWord('RESULT', 1))) { this.i += 2; if (this.acceptWord('SETS')) { if (this.isOp('(')) this.skipParens(); else this.word(); } }
    return n;
  };
  P.parsePrimaryArg = function () { if (this.isOp('-') || this.isOp('+')) { var o = this.next(); return { type: 'unary', op: o.value, expr: this.parsePrimary(), line: o.line }; } return this.parsePrimary(); };
  // схема.функция(…) в выражении
  P.parseUdf = function (parts, t) {
    this.expectOp('('); var a = [];
    if (!this.isOp(')')) do { a.push(this.acceptKw('DEFAULT') ? { type: 'default' } : this.parseExpr()); } while (this.acceptOp(','));
    this.expectOp(')'); return { type: 'udf', parts: parts, name: parts[parts.length - 1], args: a, line: t.line };
  };
  P.parseNextValue = function () { var t = this.next(); this.i += 2; var n = this.parseObjectName(), r = { type: 'nextval', parts: n.parts, name: n.name, line: t.line }; if (this.isKw('OVER')) { this.i++; r.over = this.parseOver(); } return r; };
  P.parseSystemTime = function () {
    this.i += 2; var t = this.peek();
    if (this.acceptKw('ALL')) return { kind: 'all' };
    if (this.acceptKw('AS')) { this.expectKw('OF'); return { kind: 'asof', a: this.parseAdd() }; }
    if (this.acceptKw('FROM')) { var a = this.parseAdd(); this.expectKw('TO'); return { kind: 'from', a: a, b: this.parseAdd() }; }
    if (this.acceptKw('BETWEEN')) { var c = this.parseAdd(); this.expectKw('AND'); return { kind: 'between', a: c, b: this.parseAdd() }; }
    if (this.acceptWord('CONTAINED')) { this.expectKw('IN'); this.expectOp('('); var d = this.parseExpr(); this.expectOp(','); var e = this.parseExpr(); this.expectOp(')'); return { kind: 'contained', a: d, b: e }; }
    throw this.fail(t);
  };

  /* ---------- INSERT / UPDATE / DELETE / MERGE ---------- */
  P.parseTop = function () { if (!this.acceptKw('TOP')) return null; var e; if (this.acceptOp('(')) { e = this.parseExpr(); this.expectOp(')'); } else e = this.parsePrimary(); return { expr: e, percent: this.acceptKw('PERCENT') }; };
  P.parseTarget = function () { var t = this.peek(); if (t.type === 'var') { this.i++; return { name: t.value, parts: [t.value], line: t.line }; } return this.parseObjectName(); };
  P.parseOutput = function () {
    if (!this.acceptWord('OUTPUT')) return null;
    var o = { items: [], into: null, line: this.peek().line };
    do { o.items.push(this.parseSelectItem()); } while (this.acceptOp(','));
    if (this.acceptKw('INTO')) { o.into = this.parseTarget(); if (this.isOp('(')) o.cols = this.parseNameList(); }
    return o;
  };
  P.parseRows = function () {
    var rows = [];
    do {
      var rt = this.peek(); if (!this.acceptOp('(')) throw hint(this.fail(), 'Значения одной строки берутся в скобки, строки разделяются запятыми: VALUES (1, N\'а\'), (2, N\'б\');');
      var row = []; do { row.push(this.isKw('DEFAULT') ? (this.i++, { type: 'default' }) : this.parseExpr()); } while (this.acceptOp(',')); this.expectOp(')');
      if (rows.length && row.length !== rows[0].length) throw err(10709, 'Число столбцов в каждой строке конструктора табличных значений должно быть одинаковым.', rt.line);
      rows.push(row);
    } while (this.acceptOp(','));
    return rows;
  };
  STMT.INSERT = function (t) {
    this.i++; var n = { type: 'insert', line: t.line, top: this.parseTop() };
    this.acceptKw('INTO'); n.target = this.parseTarget(); this.skipHints(); n.hints = this.hints;
    if (this.isOp('(') && !this.isKw('SELECT', 1) && !this.isOp('(', 1) && !this.isKw('WITH', 1)) n.cols = this.parseNameList();
    n.output = this.parseOutput();
    if (this.acceptKw('VALUES')) n.values = this.parseRows();
    else if (this.acceptKw('DEFAULT')) { this.expectKw('VALUES'); n.defaults = true; }
    else if (this.isKw('EXEC') || this.isKw('EXECUTE')) n.exec = STMT.EXEC.call(this, this.peek());
    else if (this.isKw('SELECT') || this.isKw('WITH') || this.isOp('(')) { n.query = this.parseQuery(true); this.parseOption(n); }
    else throw hint(this.fail(), 'После списка столбцов идёт VALUES (…) или SELECT …');
    return n;
  };
  P.parseSets = function () {
    var sets = [];
    do {
      var t = this.peek(), s = { line: t.line };
      if (t.type === 'var') { this.i++; s.v = t.value; var op = this.next(); if (op.type !== 'op' || !SETOPS[op.value]) throw this.fail(op); if (op.value === '=' && this.peek().type === 'id' && this.isOp('=', 1)) { s.col = this.name(); this.i++; } else if (op.value !== '=') s.vop = T.intern(op.value.slice(0, -1)); s.expr = this.parseExpr(); sets.push(s); continue; }
      var c = this.parseColRef(); s.col = c.parts[c.parts.length - 1]; if (c.parts.length > 1) s.qual = c.parts[c.parts.length - 2];
      if (this.isOp('(')) { this.i--; throw this.fail(); }
      var o = this.next(); if (o.type !== 'op' || !SETOPS[o.value]) throw this.fail(o);
      if (o.value !== '=') s.op = o.value.slice(0, -1);
      if (this.acceptKw('DEFAULT')) s.expr = { type: 'default' }; else s.expr = this.parseExpr();
      sets.push(s);
    } while (this.acceptOp(','));
    return sets;
  };
  P.parseFromWhere = function (n) {
    if (this.acceptKw('FROM')) { n.from = []; do { n.from.push(this.parseTableSource()); } while (this.acceptOp(',')); }
    if (this.acceptKw('WHERE')) { if (this.isKw('CURRENT')) { this.i++; this.expectKw('OF'); n.currentOf = this.name(); } else n.where = this.parseExpr(); }
    this.parseOption(n); return n;
  };
  STMT.UPDATE = function (t) {
    this.i++; if (this.isKw('STATISTICS') && STMT['UPDATE STATISTICS']) return STMT['UPDATE STATISTICS'].call(this, t);
    var n = { type: 'update', line: t.line, top: this.parseTop() };
    n.target = this.parseTarget(); this.skipHints(); n.hints = this.hints; this.expectKw('SET'); n.sets = this.parseSets(); n.output = this.parseOutput();
    return this.parseFromWhere(n);
  };
  STMT.DELETE = function (t) {
    this.i++; var n = { type: 'delete', line: t.line, top: this.parseTop() }; this.acceptKw('FROM');
    n.target = this.parseTarget(); this.skipHints(); n.hints = this.hints; n.output = this.parseOutput();
    return this.parseFromWhere(n);
  };
  STMT.TRUNCATE = function (t) { this.i++; if (!this.acceptKw('TABLE')) throw hint(this.fail(), 'Полная запись: TRUNCATE TABLE ИмяТаблицы;'); var n = { type: 'truncate', target: this.parseTarget(), line: t.line }; if (this.isKw('WITH')) { this.i++; n.partitions = this.parsePartitions ? this.parsePartitions() : (this.skipParens(), true); } return n; };
  STMT.MERGE = function (t) {
    this.i++; var n = { type: 'merge', line: t.line, top: this.parseTop(), clauses: [] };
    this.acceptKw('INTO'); n.target = this.parseTarget(); this.skipHints(); n.hints = this.hints; n.alias = this.parseAlias();
    if (!this.acceptWord('USING')) throw hint(this.fail(), 'Порядок частей: MERGE цель AS t USING источник AS s ON условие WHEN MATCHED THEN …');
    n.source = this.parseTableSource(); this.expectKw('ON'); n.on = this.parseExpr();
    while (this.acceptKw('WHEN')) {
      var c = { line: this.peek().line, kind: 'matched' };
      if (this.acceptKw('NOT')) { c.kind = 'nmt'; this.expectWord('MATCHED'); if (this.acceptKw('BY')) { if (this.acceptWord('SOURCE')) c.kind = 'nms'; else this.expectWord('TARGET'); } } else this.expectWord('MATCHED');
      if (this.acceptKw('AND')) c.cond = this.parseExpr();
      this.expectKw('THEN');
      if (this.acceptKw('UPDATE')) { this.expectKw('SET'); c.action = 'UPDATE'; c.sets = this.parseSets(); }
      else if (this.acceptKw('DELETE')) c.action = 'DELETE';
      else if (this.acceptKw('INSERT')) { c.action = 'INSERT'; if (this.isOp('(')) c.cols = this.parseNameList(); if (this.acceptKw('DEFAULT')) { this.expectKw('VALUES'); c.defaults = true; } else { this.expectKw('VALUES'); c.values = this.parseRows()[0]; } }
      else throw this.fail();
      if ((c.kind === 'nmt') !== (c.action === 'INSERT')) throw err(10711, 'Действие типа "' + c.action + '" не разрешено в предложении "WHEN ' + (c.kind === 'nmt' ? 'NOT MATCHED' : c.kind === 'nms' ? 'NOT MATCHED BY SOURCE' : 'MATCHED') + '" инструкции MERGE.', c.line);
      n.clauses.push(c);
    }
    if (!n.clauses.length) throw this.fail();
    n.output = this.parseOutput(); this.parseOption(n);
    if (!this.isOp(';') && !this.nested) throw hint(err(10713, 'Инструкция MERGE должна заканчиваться точкой с запятой (;).', this.peek().line), 'MERGE — единственная команда, после которой точка с запятой обязательна.');
    return n;
  };

  /* ---------- CREATE / ALTER / DROP ---------- */
  STMT.CREATE = function (t) {
    this.i++; var orAlter = false;
    if (this.acceptKw('OR')) { this.expectKw('ALTER'); orAlter = true; }
    return this.ddl(t, 'create', orAlter);
  };
  STMT.ALTER = function (t) { this.i++; return this.ddl(t, 'alter'); };
  STMT.DROP = function (t) { this.i++; return this.ddl(t, 'drop'); };
  P.ddl = function (t, act, orAlter) {
    var w0 = this.peek(), w = up(w0.value), n;
    if (w === 'PROC') w = 'PROCEDURE';
    if (w0.type !== 'kw' && w0.type !== 'id') throw this.fail(w0);
    // CREATE UNIQUE CLUSTERED INDEX …
    if (act === 'create' && /^(UNIQUE|CLUSTERED|NONCLUSTERED|INDEX|COLUMNSTORE)$/.test(w)) w = 'INDEX'; else this.i++;
    var d = DDL[w];
    if (!d || !d[act]) throw d ? this.fail(w0) : hint(this.fail(w0), 'После ' + up(act) + ' идёт вид объекта: TABLE, VIEW, PROCEDURE, FUNCTION, TRIGGER, INDEX, SCHEMA…');
    n = d[act].call(this, t, orAlter); if (!n.line) n.line = t.line; if (orAlter) n.orAlter = true;
    n.sqlText = this.src2(this.toks.indexOf(t)); return n;
  };
  P.ifExists = function () { if (this.isKw('IF') && this.isKw('EXISTS', 1)) { this.i += 2; return true; } return false; };
  function dropList(kind) { return function (t) { var ie = this.ifExists(), l = []; do { l.push(this.parseObjectName()); } while (this.acceptOp(',')); return { type: 'drop', kind: kind, names: l, ifExists: ie, line: t.line }; }; }

  // Определение столбца и ограничения
  P.parseConsBody = function (name, col) {
    var t = this.peek(), c = { name: name, line: t.line };
    if (this.acceptKw('PRIMARY')) { this.expectKw('KEY'); c.kind = 'PK'; c.clustered = this.acceptKw('NONCLUSTERED') ? false : (this.acceptKw('CLUSTERED'), true); }
    else if (this.acceptKw('UNIQUE')) { c.kind = 'UQ'; c.clustered = this.acceptKw('CLUSTERED') ? true : (this.acceptKw('NONCLUSTERED'), false); }
    else if (this.acceptKw('CHECK')) { this.words('NOT', 'FOR', 'REPLICATION'); var a = this.i; this.expectOp('('); c.kind = 'CK'; c.expr = this.parseExpr(); this.expectOp(')'); c.text = this.src2(a); return c; }
    else if (this.acceptKw('DEFAULT')) { c.kind = 'DF'; var b = this.i; c.expr = this.parseUnaryOrPrimary(); c.text = '(' + this.src2(b).replace(/^\((.*)\)$/, '$1') + ')'; if (!col) { this.expectKw('FOR'); c.col = this.name(); } if (this.words('WITH', 'VALUES')) c.withValues = true; return c; }
    else if (this.isKw('FOREIGN') || this.isKw('REFERENCES')) {
      c.kind = 'FK';
      if (this.acceptKw('FOREIGN')) { this.expectKw('KEY'); if (!col || this.isOp('(')) c.cols = this.parseNameList(); }
      this.expectKw('REFERENCES'); c.ref = this.parseObjectName(); if (this.isOp('(')) c.refCols = this.parseNameList();
      c.onDelete = c.onUpdate = 'NO ACTION';
      while (this.isKw('ON') && (this.isKw('DELETE', 1) || this.isKw('UPDATE', 1))) {
        this.i++; var w = this.next().value, act = this.words('NO', 'ACTION') ? 'NO ACTION' : this.acceptKw('CASCADE') ? 'CASCADE' : this.words('SET', 'NULL') ? 'SET NULL' : this.words('SET', 'DEFAULT') ? 'SET DEFAULT' : null;
        if (!act) throw this.fail(); c[w === 'DELETE' ? 'onDelete' : 'onUpdate'] = act;
      }
      this.words('NOT', 'FOR', 'REPLICATION'); return c;
    } else throw this.fail();
    if (!col || this.isOp('(')) c.cols = this.parseIndexCols().map(function (x) { return x.name; });
    if (this.isKw('WITH')) { this.i++; if (this.isOp('(')) c.opts = this.parseWithOptions(); else { this.word(); this.expectOp('='); this.next(); } }
    if (this.isKw('ON') && !this.isKw('DELETE', 1) && !this.isKw('UPDATE', 1)) { this.i++; c.on = this.name(); if (this.isOp('(')) c.onCols = this.parseNameList(); }
    return c;
  };
  // DEFAULT: константа, функция или выражение в скобках
  P.parseUnaryOrPrimary = function () { if (this.isOp('-') || this.isOp('+')) { var o = this.next(); return { type: 'unary', op: o.value, expr: this.parsePrimary(), line: o.line }; } return this.parsePrimary(); };
  P.parseIndexCols = function () { this.expectOp('('); var l = []; do { var n = this.name(), d = false; if (this.acceptKw('DESC')) d = true; else this.acceptKw('ASC'); l.push({ name: n, desc: d }); } while (this.acceptOp(',')); this.expectOp(')'); return l; };
  P.parseColDef = function () {
    var t = this.peek(), c = { name: this.name(), line: t.line, cons: [] };
    if (this.acceptKw('AS')) { var a = this.i; c.expr = this.parseExpr(); c.text = this.src2(a); if (c.text[0] !== '(') c.text = '(' + c.text + ')'; c.computed = true; if (this.acceptWord('PERSISTED')) c.persisted = true; if (this.words('NOT', 'NULL')) c.notNull = true; }
    else { if (this.isOp(',') || this.isOp(')')) throw hint(err(173, 'Определение для столбца "' + c.name + '" должно включать тип данных.', t.line), 'После имени столбца нужен тип: ' + c.name + ' int, ' + c.name + ' nvarchar(50)…'); c.dtype = this.parseTypeRef(true); }
    while (true) {
      if (this.words('NOT', 'NULL')) c.notNull = true;
      else if (this.acceptKw('NULL')) c.notNull = false;
      else if (this.acceptKw('IDENTITY')) { c.ident = { seed: 1, inc: 1 }; if (this.acceptOp('(')) { c.ident.seed = this.signedNum(); this.expectOp(','); c.ident.inc = this.signedNum(); this.expectOp(')'); } this.words('NOT', 'FOR', 'REPLICATION'); }
      else if (this.acceptKw('COLLATE')) c.collate = this.name();
      else if (this.acceptWord('SPARSE')) c.sparse = true;
      else if (this.acceptWord('ROWGUIDCOL')) c.rowguid = true;
      else if (this.acceptWord('MASKED')) { this.expectKw('WITH'); this.expectOp('('); this.expectKw('FUNCTION'); this.expectOp('='); c.mask = this.next().value; this.expectOp(')'); }
      else if (this.isWord('GENERATED')) { this.i++; this.expectWord('ALWAYS'); this.expectKw('AS'); this.expectWord('ROW'); c.gen = this.word() === 'START' ? 'start' : 'end'; if (this.acceptWord('HIDDEN')) c.hidden = true; }
      else if (this.isWord('ENCRYPTED')) { this.i++; this.expectKw('WITH'); var enc = this.i; this.skipParens(); c.encrypted = this.src2(enc); }
      else if (this.isKw('INDEX')) { this.i++; var ixn = this.name(), cl = this.acceptKw('CLUSTERED'); this.acceptKw('NONCLUSTERED'); c.cons.push({ kind: 'IX', name: ixn, cols: [{ name: c.name }], clustered: cl }); }
      else if (this.isKw('CONSTRAINT')) { this.i++; var nm = this.name(); c.cons.push(this.parseConsBody(nm, c)); }
      else if (this.isKw('PRIMARY') || this.isKw('UNIQUE') || this.isKw('CHECK') || this.isKw('DEFAULT') || this.isKw('REFERENCES') || this.isKw('FOREIGN')) c.cons.push(this.parseConsBody(null, c));
      else break;
    }
    return c;
  };
  P.signedNum = function () { var s = this.acceptOp('-') ? -1 : 1, t = this.next(); if (t.type !== 'num') throw this.fail(t); return s * t.value; };
  P.parseTableBody = function () {
    var b = { cols: [], cons: [] };
    this.expectOp('('); if (this.isOp(')')) throw hint(this.fail(), 'В скобках перечисляют столбцы: имя, тип и ограничения. Хотя бы один столбец обязателен.');
    do {
      if (this.isOp(')')) break;
      if (this.acceptKw('CONSTRAINT')) { var n = this.name(); b.cons.push(this.parseConsBody(n, null)); }
      else if (this.isKw('PRIMARY') || this.isKw('UNIQUE') || this.isKw('CHECK') || this.isKw('FOREIGN')) b.cons.push(this.parseConsBody(null, null));
      else if (this.isKw('INDEX')) { this.i++; var ix = { kind: 'IX', name: this.name(), include: [] }; ix.unique = this.acceptKw('UNIQUE'); ix.clustered = this.acceptKw('CLUSTERED'); this.acceptKw('NONCLUSTERED'); if (this.acceptWord('COLUMNSTORE')) ix.kindName = 'COLUMNSTORE'; ix.cols = this.isOp('(') ? this.parseIndexCols() : []; if (this.acceptWord('INCLUDE')) ix.include = this.parseNameList(); if (this.acceptKw('WHERE')) { var fa = this.i, fe = this.parseExpr(); ix.filter = { expr: fe, text: '(' + this.src2(fa) + ')' }; } b.cons.push(ix); }
      else if (this.isWord('PERIOD') && this.isKw('FOR', 1)) { this.i += 3; b.period = this.parseNameList(); }
      else b.cols.push(this.parseColDef());
    } while (this.acceptOp(','));
    this.expectOp(')');
    return b;
  };
  P.parseWithOptions = function () { // ( ИМЯ = значение, … ) — в объект; вложенные скобки — в текст
    var o = {}; this.expectOp('(');
    do { var k = this.word(); while (this.peek().type === 'id' || this.peek().type === 'kw') k += ' ' + this.word(); var v = true; if (this.acceptOp('=')) { var t = this.next(); if (t.type === 'op' && t.value === '-') { t = this.next(); v = -t.value; } else v = t.type === 'kw' || t.type === 'id' ? up(t.value) : t.value; if (this.isOp('.')) { v = [t.value]; while (this.acceptOp('.')) v.push(this.name()); } } if (this.isOp('(')) { var a = this.i; this.skipParens(); o[k + ' ()'] = this.toks.slice(a, this.i); } o[k] = v; } while (this.acceptOp(','));
    this.expectOp(')'); return o;
  };
  DDL.TABLE = {
    create: function (t) {
      var n = { type: 'createtable', name: this.parseObjectName(), line: t.line };
      if (this.acceptKw('AS')) { if (this.acceptWord('NODE')) n.graph = 'node'; else if (this.acceptWord('EDGE')) n.graph = 'edge'; }
      if (!this.isOp('(')) { if (n.graph !== 'edge') throw this.fail(); n.body = { cols: [], cons: [] }; } else n.body = this.parseTableBody();
      if (this.acceptKw('AS')) { if (this.acceptWord('NODE')) n.graph = 'node'; else { this.expectWord('EDGE'); n.graph = 'edge'; } }
      while (true) {
        if (this.acceptKw('ON')) { n.on = this.name(); if (this.isOp('(')) n.onCols = this.parseNameList(); }
        else if (this.acceptWord('TEXTIMAGE_ON') || this.acceptWord('FILESTREAM_ON')) this.name();
        else if (this.isKw('WITH')) { this.i++; n.opts = this.parseWithOptions(); }
        else break;
      }
      return n;
    },
    alter: function (t) {
      var n = { type: 'altertable', name: this.parseObjectName(), acts: [], line: t.line }, noc = false;
      if (this.isKw('WITH')) { this.i++; if (this.acceptKw('NOCHECK')) noc = true; else { this.expectKw('CHECK'); n.withCheck = true; } }
      if (this.acceptKw('ADD')) {
        do {
          if (this.acceptKw('CONSTRAINT')) { var cn = this.name(); n.acts.push({ a: 'addcons', c: this.parseConsBody(cn, null), nocheck: noc }); }
          else if (this.isKw('PRIMARY') || this.isKw('UNIQUE') || this.isKw('CHECK') || this.isKw('FOREIGN') || this.isKw('DEFAULT')) n.acts.push({ a: 'addcons', c: this.parseConsBody(null, null), nocheck: noc });
          else if (this.isWord('PERIOD')) { this.i += 3; n.acts.push({ a: 'period', cols: this.parseNameList() }); }
          else { if (this.isKw('COLUMN')) throw hint(this.fail(), 'В SQL Server после ADD слово COLUMN не пишут: ALTER TABLE Clients ADD Phone varchar(20) NULL;'); var cd = this.parseColDef(); if (this.words('WITH', 'VALUES')) cd.cons.forEach(function (c) { if (c.kind === 'DF') c.withValues = true; }); n.acts.push({ a: 'addcol', c: cd, nocheck: noc }); }
        } while (this.acceptOp(','));
        return n;
      }
      if (this.acceptKw('ALTER')) {
        this.expectKw('COLUMN'); var c = { a: 'altercol', name: this.name(), line: t.line };
        if (this.acceptKw('ADD')) { if (this.acceptWord('MASKED')) { this.expectKw('WITH'); this.expectOp('('); this.expectKw('FUNCTION'); this.expectOp('='); c.mask = this.next().value; this.expectOp(')'); } else { this.word(); c.noop = true; } }
        else if (this.acceptKw('DROP')) { if (this.word() === 'MASKED') c.unmask = true; else c.noop = true; }
        else { c.dtype = this.parseTypeRef(true); if (this.acceptKw('COLLATE')) c.collate = this.name(); if (this.words('NOT', 'NULL')) c.notNull = true; else { this.acceptKw('NULL'); c.notNull = false; } }
        n.acts.push(c); return n;
      }
      if (this.acceptKw('DROP')) {
        do {
          if (this.isWord('PERIOD')) { this.i += 3; n.acts.push({ a: 'dropperiod' }); continue; }
          var isCol = this.acceptKw('COLUMN'); if (!isCol) this.acceptKw('CONSTRAINT');
          var ie = this.ifExists();
          do { n.acts.push({ a: isCol ? 'dropcol' : 'dropcons', name: this.name(), ifExists: ie, line: t.line }); } while (this.isOp(',') && !this.isKw('COLUMN', 1) && !this.isKw('CONSTRAINT', 1) && this.acceptOp(','));
        } while (this.acceptOp(','));
        return n;
      }
      if (this.isKw('CHECK') || this.isKw('NOCHECK')) { var off = this.next().value === 'NOCHECK'; this.expectKw('CONSTRAINT'); if (this.acceptKw('ALL')) n.acts.push({ a: 'switch', all: true, off: off }); else do { n.acts.push({ a: 'switch', name: this.name(), off: off, line: t.line }); } while (this.acceptOp(',')); return n; }
      if (this.isWord('ENABLE') || this.isWord('DISABLE')) { var en = this.word() === 'ENABLE'; this.expectKw('TRIGGER'); if (this.acceptKw('ALL')) n.acts.push({ a: 'trig', all: true, on: en }); else do { n.acts.push({ a: 'trig', name: this.name(), on: en }); } while (this.acceptOp(',')); return n; }
      if (this.acceptKw('SET')) { n.acts.push({ a: 'set', opts: this.parseWithOptions() }); return n; }
      if (this.acceptWord('REBUILD')) { var ro = {}; if (this.words('PARTITION')) { this.expectOp('='); this.next(); } if (this.acceptKw('WITH')) ro = this.parseWithOptions(); n.acts.push({ a: 'rebuild', opts: ro }); return n; }
      if (this.acceptWord('SWITCH')) { var sw = { a: 'switchpart', line: t.line }; if (this.acceptWord('PARTITION')) sw.from = this.parseExpr(); this.expectKw('TO'); sw.to = this.parseObjectName(); if (this.acceptWord('PARTITION')) sw.toPart = this.parseExpr(); n.acts.push(sw); return n; }
      throw this.fail();
    },
    drop: dropList('table')
  };
  DDL.INDEX = {
    create: function (t) {
      var n = { type: 'createindex', line: t.line, include: [] };
      while (true) { if (this.acceptKw('UNIQUE')) n.unique = true; else if (this.acceptKw('CLUSTERED')) n.clustered = true; else if (this.acceptKw('NONCLUSTERED')) n.clustered = false; else if (this.acceptWord('COLUMNSTORE')) n.columnstore = true; else break; }
      this.expectKw('INDEX'); n.name = this.name(); this.expectKw('ON'); n.table = this.parseObjectName();
      n.cols = this.isOp('(') ? this.parseIndexCols() : []; if (!n.cols.length && !(n.columnstore && n.clustered)) throw this.fail();
      if (this.acceptWord('INCLUDE')) n.include = this.parseNameList();
      if (this.acceptKw('WHERE')) { var a = this.i, e = this.parseExpr(); n.filter = { expr: e, text: '(' + this.src2(a) + ')' }; }
      if (this.isKw('WITH')) { this.i++; n.opts = this.parseWithOptions(); }
      if (this.acceptKw('ON')) { n.on = this.name(); if (this.isOp('(')) n.onCols = this.parseNameList(); }
      return n;
    },
    alter: function (t) {
      var n = { type: 'alterindex', line: t.line }; if (this.acceptKw('ALL')) n.all = true; else n.name = this.name();
      this.expectKw('ON'); n.table = this.parseObjectName(); n.act = this.word();
      if (['REBUILD', 'REORGANIZE', 'DISABLE', 'SET', 'RESUME', 'PAUSE', 'ABORT'].indexOf(n.act) < 0) throw this.fail(this.toks[this.i - 1]);
      if (this.acceptWord('PARTITION')) { this.expectOp('='); n.part = this.next().value; }
      if (n.act === 'SET') n.opts = this.parseWithOptions(); else if (this.acceptKw('WITH')) n.opts = this.parseWithOptions();
      return n;
    },
    drop: function (t) {
      var ie = this.ifExists(), l = [];
      do { var o = this.parseObjectName(); if (this.acceptKw('ON')) l.push({ name: o.name, table: this.parseObjectName(), line: o.line }); else if (o.parts.length > 1) l.push({ name: o.name, table: { name: o.parts[o.parts.length - 2], parts: o.parts.slice(0, -1) }, line: o.line }); else throw hint(this.fail(), 'Индекс удаляют вместе с именем таблицы: DROP INDEX IX_Имя ON Таблица;'); } while (this.acceptOp(','));
      return { type: 'dropindex', list: l, ifExists: ie, line: t.line };
    }
  };
  // Объекты с телом: представление, процедура, функция, триггер — только первыми в пакете
  P.needFirst = function (t, what) {
    if (this.toks.indexOf(t) !== this.batchStart) throw hint(err(111, '"CREATE' + (this.isAlter ? '/ALTER' : '') + ' ' + what + '" должна быть первой инструкцией в пакете запросов.', t.line), 'Поставьте перед CREATE ' + what + ' отдельную строку GO — она начинает новый пакет.');
  };
  P.moduleText = function (t) { var e = this.toks[this.i - 1], end = this.toks[this.i].pos; return this.src.slice(t.pos, end).replace(/\s+$/, '').replace(/^ALTER\b/i, 'CREATE').replace(/^CREATE\s+OR\s+ALTER\b/i, 'CREATE'); };
  P.parseParams = function () {
    var l = [], par = this.acceptOp('(');
    if (par && this.acceptOp(')')) return l;
    if (this.peek().type !== 'var') { if (par) throw this.fail(); return l; }
    do {
      var v = this.next(); if (v.type !== 'var') throw this.fail(v); this.acceptKw('AS');
      var p = { name: v.value, line: v.line, dtype: this.parseTypeRef(true) };
      this.words('NOT', 'NULL') || this.acceptKw('NULL'); this.acceptKw('VARYING');
      if (this.acceptOp('=')) p.def = this.parseUnaryOrPrimary();
      while (this.acceptWord('OUTPUT') || this.acceptWord('OUT') || this.acceptWord('READONLY')) if (/^OUT/.test(up(this.toks[this.i - 1].value))) p.output = true; else p.readonly = true;
      l.push(p);
    } while (this.acceptOp(','));
    if (par) this.expectOp(')'); return l;
  };
  P.moduleOptions = function (n) { if (!this.acceptKw('WITH')) return; do { if (this.isKw('EXECUTE') || this.isKw('EXEC')) { this.i += 2; n.execAs = String(this.next().value); } else { var w = this.word(); if (w === 'SCHEMABINDING') n.schemabinding = true; else if (w === 'ENCRYPTION') n.encrypted = true; else if (w === 'RETURNS') { this.i += 4; this.word(); } else if (w === 'CALLED') { while (!this.isKw('AS') && !this.isOp(',')) this.i++; } } } while (this.acceptOp(',')); };
  DDL.VIEW = {
    create: function (t) { return view.call(this, t); }, alter: function (t) { return view.call(this, t, true); }, drop: dropList('view')
  };
  function view(t, alter) {
    this.isAlter = alter; this.needFirst(t, 'VIEW');
    var n = { type: 'module', kind: 'view', alter: !!alter, name: this.parseObjectName(), line: t.line }; if (this.isOp('(')) n.cols = this.parseNameList();
    this.moduleOptions(n); this.expectKw('AS'); n.query = this.parseQuery(true);
    if (this.isKw('WITH') && this.isKw('CHECK', 1)) { this.i += 2; this.expectKw('OPTION'); n.check = true; }
    this.acceptOp(';'); if (!this.atEnd()) throw this.fail(); n.text = this.moduleText(t); return n;
  }
  DDL.PROCEDURE = { create: function (t) { return proc.call(this, t); }, alter: function (t) { return proc.call(this, t, true); }, drop: dropList('proc') };
  function proc(t, alter) {
    this.isAlter = alter; this.needFirst(t, 'PROCEDURE');
    var n = { type: 'module', kind: 'proc', alter: !!alter, name: this.parseObjectName(), line: t.line };
    n.params = this.parseParams(); this.moduleOptions(n); this.words('FOR', 'REPLICATION');
    if (!this.acceptKw('AS')) throw hint(this.fail(), 'Порядок частей: CREATE PROCEDURE Имя @Параметр тип AS BEGIN … END');
    n.body = this.parseStatements(true); if (!n.body.length) throw this.fail(); n.text = this.moduleText(t); return n;
  }
  DDL.FUNCTION = { create: function (t) { return func.call(this, t); }, alter: function (t) { return func.call(this, t, true); }, drop: dropList('func') };
  function func(t, alter) {
    this.isAlter = alter; this.needFirst(t, 'FUNCTION');
    var n = { type: 'module', kind: 'func', alter: !!alter, name: this.parseObjectName(), line: t.line };
    if (!this.isOp('(')) throw hint(this.fail(), 'У функции скобки обязательны, даже если параметров нет: CREATE FUNCTION dbo.Имя() RETURNS int AS BEGIN … END');
    n.params = this.parseParams(); this.expectWord('RETURNS');
    if (this.acceptKw('TABLE')) { n.ftype = 'inline'; this.moduleOptions(n); this.acceptKw('AS'); this.expectKw('RETURN'); var p = this.acceptOp('('); n.query = this.parseQuery(true); if (p) this.expectOp(')'); }
    else {
      if (this.peek().type === 'var') { n.ftype = 'table'; n.retVar = this.next().value; this.expectKw('TABLE'); n.ret = this.parseTableBody(); } else { n.ftype = 'scalar'; n.returns = this.parseTypeRef(true); }
      this.moduleOptions(n); this.acceptKw('AS'); this.expectKw('BEGIN'); n.body = this.parseStatements(); this.expectKw('END');
      checkFunc(n.body);
      var last = n.body[n.body.length - 1]; if (!last || last.type !== 'return') throw hint(err(455, 'Последняя инструкция в функции должна быть инструкцией RETURN.', this.toks[this.i - 1].line), 'Функция обязана что-то вернуть: последней командой перед END напишите RETURN …');
    }
    checkRandom(n.body || n.query);
    while (this.acceptOp(';')) { } if (!this.atEnd()) throw this.fail(); n.text = this.moduleText(t); return n;
  }
  // В функции нельзя менять данные и пользоваться TRY, PRINT, EXEC и транзакциями
  function checkFunc(l) {
    l.forEach(function (s) {
      var bad = { insert: 'INSERT', update: 'UPDATE', 'delete': 'DELETE', merge: 'MERGE' }[s.type];
      if (bad && s.target.name[0] !== '@') throw hint(err(443, 'Недопустимое использование оператора "' + bad + '", оказывающего побочное действие, в функции.', s.line), 'Функция только считает и возвращает значение. Менять таблицы может процедура.');
      var w = { 'try': 'BEGIN TRY', print: 'PRINT', execstr: 'EXECUTE STRING', begintran: 'BEGIN TRANSACTION', raiserror: 'RAISERROR', 'throw': 'THROW', createtable: 'CREATE TABLE', truncate: 'TRUNCATE TABLE', waitfor: 'WAITFOR' }[s.type];
      if (w) throw hint(err(443, 'Недопустимое использование оператора "' + w + '", оказывающего побочное действие, в функции.', s.line), 'В функциях запрещены PRINT, TRY … CATCH, транзакции и динамический SQL. Это задача процедуры.');
      if (s.body && s.body.length) checkFunc(s.body); if (s.then) checkFunc([s.then]); if (s.els) checkFunc([s.els]); if (s.type === 'while') checkFunc([s.body]);
    });
  }
  // Каждый вызов даёт новое значение — в функциях такие запрещены (GETDATE можно)
  function checkRandom(x) {
    if (!x || typeof x !== 'object') return; if (Array.isArray(x)) { x.forEach(checkRandom); return; }
    if (x.type === 'func' && /^(RAND|NEWID|NEWSEQUENTIALID)$/.test(x.name)) throw hint(err(443, 'Недопустимое использование оператора "' + low(x.name) + '", оказывающего побочное действие, в функции.', x.line), 'Функция должна зависеть только от своих параметров и данных. Передайте случайное значение параметром: dbo.Имя(' + x.name + '()).');
    Object.keys(x).forEach(function (k) { if (k !== '_src' && x[k] && typeof x[k] === 'object') checkRandom(x[k]); });
  }
  DDL.TRIGGER = {
    create: function (t) { return trig.call(this, t); }, alter: function (t) { return trig.call(this, t, true); },
    drop: function (t) { var n = dropList('trigger').call(this, t); if (this.acceptKw('ON')) { n.ddl = this.acceptKw('ALL') ? 'server' : 'database'; this.word(); } return n; }
  };
  function trig(t, alter) {
    this.isAlter = alter; this.needFirst(t, 'TRIGGER');
    var n = { type: 'module', kind: 'trigger', alter: !!alter, name: this.parseObjectName(), line: t.line, events: [] }; this.expectKw('ON');
    if (this.acceptKw('DATABASE')) n.ddl = 'database'; else if (this.words('ALL', 'SERVER')) n.ddl = 'server'; else n.on = this.parseObjectName();
    this.moduleOptions(n);
    if (this.acceptWord('INSTEAD')) { this.expectKw('OF'); n.instead = true; } else if (!this.acceptWord('AFTER')) this.expectKw('FOR');
    do { n.events.push(this.word()); } while (this.acceptOp(',')); this.words('NOT', 'FOR', 'REPLICATION'); this.expectKw('AS');
    n.body = this.parseStatements(true); if (!n.body.length) throw this.fail(); n.text = this.moduleText(t); return n;
  }
  STMT.ENABLE = STMT.DISABLE = function (t) { var on = this.word() === 'ENABLE'; this.expectKw('TRIGGER'); var l = []; if (this.acceptKw('ALL')) l = null; else do { l.push(this.parseObjectName()); } while (this.acceptOp(',')); this.expectKw('ON'); var n = { type: 'switchtrigger', on: on, names: l, line: t.line }; if (this.acceptKw('DATABASE')) n.ddl = 'database'; else if (this.words('ALL', 'SERVER')) n.ddl = 'server'; else n.table = this.parseObjectName(); return n; };
  DDL.SCHEMA = {
    create: function (t) { this.isAlter = false; this.needFirst(t, 'SCHEMA'); var n = { type: 'createschema', line: t.line }; if (this.acceptWord('AUTHORIZATION')) { n.owner = this.name(); n.name = n.owner; } else { n.name = this.name(); if (this.acceptWord('AUTHORIZATION')) n.owner = this.name(); } return n; },
    alter: function (t) { var n = { type: 'alterschema', name: this.name(), line: t.line }; this.expectWord('TRANSFER'); if ((this.isWord('OBJECT') || this.isWord('TYPE')) && this.isOp(':', 1)) this.i += 3; n.object = this.parseObjectName(); return n; },
    drop: dropList('schema')
  };
  function seqOpts(n) {
    while (true) {
      if (this.acceptKw('AS')) n.dtype = this.parseTypeRef(true);
      else if (this.acceptWord('START')) { this.expectKw('WITH'); n.start = this.signedNum(); }
      else if (this.acceptWord('RESTART')) { n.restart = true; if (this.acceptKw('WITH')) n.start = this.signedNum(); }
      else if (this.acceptWord('INCREMENT')) { this.expectKw('BY'); n.inc = this.signedNum(); }
      else if (this.acceptWord('MINVALUE')) n.min = this.signedNum(); else if (this.acceptWord('MAXVALUE')) n.max = this.signedNum();
      else if (this.acceptWord('CYCLE')) n.cycle = true; else if (this.acceptWord('CACHE')) { if (this.peek().type === 'num') this.i++; }
      else if (this.acceptWord('NO')) { var w = this.word(); if (w === 'CYCLE') n.cycle = false; }
      else break;
    }
    return n;
  }
  DDL.SEQUENCE = {
    create: function (t) { return seqOpts.call(this, { type: 'createseq', name: this.parseObjectName(), line: t.line }); },
    alter: function (t) { return seqOpts.call(this, { type: 'alterseq', name: this.parseObjectName(), line: t.line }); }, drop: dropList('sequence')
  };
  DDL.SYNONYM = { create: function (t) { var n = { type: 'createsyn', name: this.parseObjectName(), line: t.line }; this.expectKw('FOR'); n.target = this.parseObjectName(); return n; }, drop: dropList('synonym') };
  DDL.TYPE = {
    create: function (t) { var n = { type: 'createtype', name: this.parseObjectName(), line: t.line }; if (this.acceptKw('FROM')) { n.dtype = this.parseTypeRef(true); if (this.words('NOT', 'NULL')) n.notNull = true; else this.acceptKw('NULL'); } else { this.expectKw('AS'); this.expectKw('TABLE'); n.table = this.parseTableBody(); if (this.isKw('WITH')) { this.i++; this.skipParens(); } } return n; },
    drop: dropList('type')
  };

  T.parseBatches = function (src) { return new T.Parser(src).parseBatches(); };
  // Все инструкции скрипта одним списком (первая ошибка разбора — исключение)
  T.parse = function (src) { var out = []; T.parseBatches(src).forEach(function (b) { if (b.error) throw b.error; out = out.concat(b.stmts); }); return out; };
})(typeof window !== 'undefined' ? window : globalThis);
