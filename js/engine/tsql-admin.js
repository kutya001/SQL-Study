/* ============================================================
   Учебный движок T-SQL. Часть 10: команды администратора
   Безопасность, базы и настройки сервера, резервные копии, обслуживание и наблюдение, SQL Server Agent, связанные серверы, BULK INSERT.

   Где что хранится:
     S.server — состояние сервера (создаётся при первом обращении, начальное всегда одинаковое):
       t        то, что откатывает ROLLBACK: logins, roles, members, perms, jobs, steps, scheds, … — карты «имя → запись»
       disk     виртуальный диск: копии баз и файлы CSV;  backups, restores — журнал копий (msdb)
       journal  состояния баз по времени — для BACKUP LOG и STOPAT;  config — sp_configure;  sessions — чужие сеансы
     T.objs(db).sec — безопасность базы одной картой: 'p:имя' пользователь или роль, 'm:роль|участник', 'g:кому|класс|что|столбец|право',
       'x:схема.имя' политика строк, 'c:' сертификат, 'k:' симметричный ключ, 'a:' асимметричный, 'mk' мастер-ключ, 'dek', 's:' аудит базы
     T.objs(db).props — параметры базы (recovery, compat, файлы…), T.objs(db).admin — счётчики изменений, статистика, фрагментация
     S.actx — от чьего имени работает сеанс (EXECUTE AS); null — администратор сервера: ему можно всё
   Записи не меняются на месте: изменение — новая запись под тем же ключом (на этом держится откат).
   Номера, SID и время вычисляются, а не выбираются случайно: одинаковые действия дают одинаковый результат.
   ============================================================ */
(function (G) {
  'use strict';
  var T = G.TSQL, err = T.err, TY = T.TY, convert = T.convert, X = T._x, RUN = T._run, STMT = T._stmts, P = T.Parser.prototype, copy = T.copyObj, withProps = T.withProps;
  var ROOT = { row: [], parent: null }, SRV = 'SQL-KURS', ME = 'STUDENT-PC\\student', SPID = 57;
  var DATA = 'C:\\SQL\\Data\\', BACKUPS = 'C:\\SQL\\Backup\\', LOGDIR = 'C:\\SQL\\Log\\', STARTED = Date.UTC(2026, 0, 12, 8, 30, 0), MADE = Date.UTC(2026, 0, 12, 9, 0, 0);
  function low(s) { return String(s == null ? '' : s).toLowerCase(); }
  function up(s) { return String(s == null ? '' : s).toUpperCase(); }
  function same(a, b) { return low(a) === low(b); }
  function keys(o) { return Object.keys(o || {}); }
  function vals(o) { return keys(o).map(function (k) { return o[k]; }); }
  function first(l, f) { for (var i = 0; i < l.length; i++) if (f(l[i], i)) return l[i]; return null; }
  function has(l, n) { return l.some(function (x) { return same(x.name || x, n); }); }
  function pad(s, n, c) { s = String(s); while (s.length < n) s = (c || '0') + s; return s; }
  // Ошибка, после которой пакет идёт дальше (как у большинства команд администратора)
  T.keepsBatch([3906]);   // база только для чтения: остальные команды пакета выполняются
  function E(num, msg, line, hintText) { var e = err(num, msg, line); e.soft = true; if (hintText) e.hintText = hintText; return e; }
  function say(S, text) { T.say(S, text); }
  function note(S, text) { T.say(S, 'Учебный сервер: ' + text); }

  /* ================= Вычисляемые «случайные» значения ================= */
  function hash(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); h = Math.imul(h ^ h >>> 16, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); return (h ^ h >>> 16) >>> 0; }
  function hexOf(seed, bytes) { var r = '', i = 0; while (r.length < bytes * 2) r += pad(hash(seed + '#' + i++).toString(16), 8); return r.slice(0, bytes * 2).toUpperCase(); }
  function guid(seed) { var h = hexOf(low(seed), 16); return h.slice(0, 8) + '-' + h.slice(8, 12) + '-4' + h.slice(13, 16) + '-A' + h.slice(17, 20) + '-' + h.slice(20, 32); }
  // Двоичные столбцы (sid, handle): тип varbinary есть, только если загружен tsql-json.js, иначе — текст 0x…
  var BIN = TY.binary && T.bytes ? function (h) { return h === null ? null : T.bytes.unhex(h); } : function (h) { return h === null ? null : '0x' + h; };
  var BINT = function (n) { return TY.binary && T.bytes ? TY.binary(n || 85) : TY.str(172, true); };
  function binHex(v) { return v === null || v === undefined ? null : TY.binary && T.bytes && !/^0x/i.test(v) ? up(T.bytes.hex(v)) : up(String(v).replace(/^0x/i, '')); }
  // Представление, у которого часть столбцов двоичная: bins — их имена
  function view(schema, name, cols, rows, bins) {
    T.sysView(schema, name, cols, rows);
    if (bins) T.SYSVIEWS[low(schema)][low(name)].cols.forEach(function (c) { if (bins.split(' ').indexOf(c.name) >= 0) c.type = BINT(85); });
  }
  function V(name, cols, rows, bins) { view('sys', name, cols, rows, bins); }
  function yes(b) { return b ? 1 : 0; }

  /* ================= Состояние сервера ================= */
  function srv(S) { return S.server || (S.server = newServer()); }
  T.serverOf = srv;
  var TRANS = ['logins', 'roles', 'members', 'perms', 'jobs', 'scheds', 'opers', 'alerts', 'linked', 'llogins', 'audits', 'aspecs', 'creds', 'xe', 'ags', 'endpoints', 'mail', 'devices', 'cfgs', 'pools', 'groups', 'keys'];
  function newServer() {
    var t = {}; TRANS.forEach(function (k) { t[k] = {}; });
    function login(name, id, type, o) { t.logins[low(name)] = withProps({ name: name, id: id, type: type, sid: id === 1 ? '01' : loginSid(name, type), created: type === 'S' ? Date.UTC(2003, 3, 8, 9, 10, 35) : MADE, modified: MADE, db: 'master', lang: 'Русский', policy: true, expire: false, sys: true }, o || {}); }
    login('sa', 1, 'S', { disabled: true });
    [[ME, 259], ['NT SERVICE\\SQLWriter', 260], ['NT SERVICE\\Winmgmt', 261], ['NT SERVICE\\MSSQLSERVER', 262], ['NT AUTHORITY\\SYSTEM', 263], ['NT SERVICE\\SQLSERVERAGENT', 264], ['NT SERVICE\\SQLTELEMETRY', 265]].forEach(function (x) { login(x[0], x[1], 'U'); });
    ['sa', ME, 'NT SERVICE\\SQLWriter', 'NT SERVICE\\Winmgmt', 'NT SERVICE\\MSSQLSERVER', 'NT SERVICE\\SQLSERVERAGENT'].forEach(function (n) { t.members['sysadmin|' + low(n)] = { role: 'sysadmin', member: n }; });
    var c = {}; CONFIG.forEach(function (x) { c[x[1]] = { v: x[2], run: x[2] }; });
    return { t: t, config: c, disk: {}, backups: [], restores: [], mediaNo: 0, setNo: 0, restoring: {}, flags: {}, journal: {}, log: {}, hist: [], histNo: 0, errlog: [], checks: {}, activity: {}, sessions: null, mail: [], cleared: {}, detached: {}, gone: {} };
  }
  // ROLLBACK и неудачная команда возвращают логины, задания и т. п.; копии на диске и журнал ошибок остаются
  T.snapServer = function (S) { if (!S.server) return null; var r = {}; TRANS.forEach(function (k) { r[k] = copy(S.server.t[k]); }); return r; };
  T.restoreServer = function (S, l) { if (!S.server) return; if (!l) { S.server.t = newServer().t; return; } var t = {}; TRANS.forEach(function (k) { t[k] = copy(l[k]); }); S.server.t = t; };
  // Состояние сервера можно передать в новый сеанс: T.execute(sql, db, { server: res.session.server })
  // Вместе с ним переходят часы (назад они не идут) и журнал запросов: статистика, Query Store, недостающие индексы
  T.newSession = (function (base) {
    return function (db, opts) {
      var s = base(db, opts), v = opts && opts.server; if (!v) return s; s.server = v; if (v.qlog) { s.qlog = v.qlog.slice(); s.qno = v.qno; }
      if (v.clock > s.now) { s.nowUtc += v.clock - s.now; s.now = v.clock; } return s;
    };
  })(T.newSession);
  function errlog(S, text, proc) { srv(S).errlog.push([S.now, proc || 'spid' + SPID, text]); }

  /* ---------- Можно ли менять ---------- */
  // Команда уровня сервера: нужен режим с изменениями
  function wr(S) { if (!S.write) T.needWrite(S, { kind: 'db', db: S.db }); S.changed = true; srv(S); }
  // База, готовая к изменению (чужая база сначала копируется); READ_ONLY не мешает командам о самой базе
  function wdb(S, db) {
    var w = { kind: 'db', db: db }, ro = db.readonly; db.readonly = false;
    try { T.needWrite(S, w); } finally { db.readonly = ro; } w.db.readonly = ro; return w.db;
  }
  function curDb(S) { var w = { kind: 'db', db: S.db }; T.needWrite(S, w); return w.db; }
  function noTran(S, what, num, line) { if (S.tran.count) throw E(num || 226, num === 3021 ? 'Невозможно выполнить операцию резервного копирования или восстановления в транзакции.' : num === 574 ? 'Инструкция ' + what + ' не может использоваться внутри пользовательской транзакции.' : 'Инструкция ' + what + ' не разрешена в транзакции, состоящей из нескольких инструкций.', line, 'Завершите транзакцию (COMMIT или ROLLBACK) и повторите: эту команду нельзя откатить, поэтому в транзакции она запрещена.'); }

  /* ================= Разбор: общее ================= */
  // Остаток инструкции: до «;», GO или следующей команды
  var STOP = {}; 'SELECT DECLARE INSERT UPDATE DELETE MERGE CREATE ALTER DROP TRUNCATE EXEC EXECUTE GRANT REVOKE DENY BACKUP RESTORE BEGIN COMMIT ROLLBACK SAVE WHILE IF PRINT RAISERROR RETURN USE DBCC KILL RECONFIGURE REVERT BULK WAITFOR ELSE END'.split(' ').forEach(function (k) { STOP[k] = 1; });
  function rest(p) {
    var a = p.i, d = 0, t;
    while ((t = p.peek()).type !== 'eof' && !p.isGo()) {
      if (t.type === 'op') { if (t.value === '(') d++; else if (t.value === ')') { if (!d) break; d--; } else if (t.value === ';' && !d) break; }
      else if (!d && t.type === 'kw' && STOP[t.value]) break;
      p.i++;
    }
    return p.toks.slice(a, p.i);
  }
  // Значение параметра: { v, text, type, unit } — число с единицей (100MB, 10 %), слово, строка, @переменная
  var UNITS = { KB: 1, MB: 1, GB: 1, TB: 1, SECONDS: 1, SECOND: 1, MINUTES: 1, HOURS: 1, DAYS: 1, MS: 1, MINUTE: 1, HOUR: 1, DAY: 1 };
  function value(p) {
    var neg = p.acceptOp('-'), t = p.next(), r = { v: t.value, text: t.raw || t.value, type: t.type, line: t.line };
    if (t.type === 'eof' || t.type === 'op') throw p.fail(t);
    if (t.type === 'num') { if (neg) r.v = -t.value; var u = p.peek(); if (u.type === 'id' && UNITS[up(u.value)]) { r.unit = up(u.value); p.i++; } else if (p.acceptOp('%')) r.unit = '%'; }
    return r;
  }
  // ИМЯ [= значение] [(вложенные параметры)], … — список и карта
  function options(p, paren) {
    var o = { list: [], get: function (k) { return first(o.list, function (x) { return x.k === k; }); }, val: function (k, d) { var x = o.get(k); return x ? (x.v ? x.v.v : true) : d; }, on: function (k, d) { var x = o.get(k); return x ? (x.v ? up(x.v.v) === 'ON' : true) : d; } };
    if (paren) { p.expectOp('('); if (p.acceptOp(')')) return o; }
    do {
      if (paren && p.isOp(')')) break;
      var x = { k: p.word(), line: p.peek().line };
      if (p.acceptOp('=')) { if (p.isOp('(')) x.sub = options(p, true); else x.v = value(p); }
      if (p.isOp('(')) { var a = p.i; p.skipParens(); x.toks = p.toks.slice(a + 1, p.i - 1); }
      o.list.push(x);
    } while (p.acceptOp(','));
    if (paren) p.expectOp(')');
    return o;
  }
  T.parseOptions = options;
  // Имя пользователя, роли или логина: PUBLIC — ключевое слово
  function princ(p) { var t = p.peek(); if (t.type === 'id' || (t.type === 'kw' && t.value === 'PUBLIC')) { p.i++; return t.type === 'kw' ? 'public' : t.value; } throw p.fail(t); }
  function names(p) { var l = []; do { l.push(princ(p)); } while (p.acceptOp(',')); return l; }
  function ev(S, x) { // значение параметра во время выполнения: @переменная → её значение
    if (!x) return x; if (x.type !== 'var') return x.v;
    var v = S.vars[low(x.v)]; if (!v) throw err(137, 'Необходимо объявить скалярную переменную "' + x.v + '".', x.line); return v.value;
  }
  // T.addDdl с выполнением: ddl('LOGIN', { create: разбор, … }, { create: выполнение, … }). Команда выполняется целиком или никак
  function ddl(word, parse, run) {
    var o = {};
    keys(parse).forEach(function (act) {
      o[act] = function (t) { var n = parse[act].call(this, t) || {}; if (!n.type) n.type = low(act + word); if (!n.line) n.line = t.line; return n; };
      if (run && run[act]) RUN[low(act + word)] = function (st, S) { return T.atomic(S, function () { return run[act](st, S); }); };
    });
    T.addDdl(word, o);
  }
  function run(type, fn) { RUN[type] = function (st, S) { return T.atomic(S, function () { return fn(st, S); }); }; }
  function event(S, ev, st, db, name) { T.ddlEvent(S, ev, { line: st.line, sqlText: String(st.sqlText || '').replace(/(PASSWORD\s*=\s*)(N?'(?:[^']|'')*'|0x[0-9A-F]+)/gi, "$1N'******'") }, { db: db || S.db, name: name, schema: null }); }

  /* ============================================================
     1. БЕЗОПАСНОСТЬ
     ============================================================ */
  function sec(db) { return T.objs(db).sec; }
  // n — сколько раз такое имя входа уже удаляли: у нового имени SQL Server новый SID, поэтому прежний пользователь базы остаётся «потерянным»
  function loginSid(name, type, n) { return type === 'S' ? hexOf('sid:' + low(name) + (n ? '#' + n : ''), 16) : '010500000000000515000000' + hexOf('dom:' + low(String(name).split('\\')[0]), 12) + hexOf('usr:' + low(name), 4); }
  // Повторно созданное имя входа SQL Server получает новый SID — поэтому после пересоздания пользователь базы «теряется» (WITH SID = 0x… сохраняет прежний)
  function newSid(S, name, type, given, line) {
    var s = srv(S), k = low(name); if (given) { if (!/^[0-9a-f]{32}$/i.test(given)) throw E(15419, 'Предоставленный параметр sid должен иметь тип binary(16).', line); if (vals(s.t.logins).some(function (l) { return low(l.sid) === low(given); })) throw E(15433, 'Предоставленный параметр sid уже используется.', line); return up(given); }
    return loginSid(name, type, s.gone[k]);
  }
  var SROLES = { 'public': 2, sysadmin: 3, securityadmin: 4, serveradmin: 5, setupadmin: 6, processadmin: 7, diskadmin: 8, dbcreator: 9, bulkadmin: 10 };
  ['ServerStateReader', 'ServerStateManager', 'DefinitionReader', 'DatabaseConnector', 'DatabaseManager', 'LoginManager', 'SecurityDefinitionReader', 'PerformanceDefinitionReader', 'ServerSecurityStateReader', 'ServerPerformanceStateReader'].forEach(function (n, i) { SROLES['##MS_' + n + '##'] = 11 + i; });
  var DROLES = { 'public': 0, db_owner: 16384, db_accessadmin: 16385, db_securityadmin: 16386, db_ddladmin: 16387, db_backupoperator: 16389, db_datareader: 16390, db_datawriter: 16391, db_denydatareader: 16392, db_denydatawriter: 16393 };
  // Права встроенных ролей базы и сервера
  var DDLADMIN = ['ALTER ANY SCHEMA', 'CREATE TABLE', 'CREATE VIEW', 'CREATE PROCEDURE', 'CREATE FUNCTION', 'CREATE SCHEMA', 'CREATE SYNONYM', 'CREATE TYPE', 'CREATE DEFAULT', 'CREATE RULE', 'REFERENCES', 'ALTER ANY DATABASE DDL TRIGGER', 'ALTER ANY FULLTEXT CATALOG', 'ALTER ANY DATASPACE', 'CHECKPOINT'];
  var DGIVE = { db_owner: ['CONTROL'], db_datareader: ['SELECT'], db_datawriter: ['INSERT', 'UPDATE', 'DELETE'], db_ddladmin: DDLADMIN, db_securityadmin: ['ALTER ANY ROLE', 'ALTER ANY APPLICATION ROLE', 'CREATE SCHEMA', 'VIEW DEFINITION'], db_accessadmin: ['ALTER ANY USER', 'CREATE SCHEMA', 'CONNECT'], db_backupoperator: ['BACKUP DATABASE', 'BACKUP LOG', 'CHECKPOINT'] };
  var DDENY = { db_denydatareader: ['SELECT'], db_denydatawriter: ['INSERT', 'UPDATE', 'DELETE'] };
  var SGIVE = {
    'public': ['VIEW ANY DATABASE', 'CONNECT SQL'], securityadmin: ['ALTER ANY LOGIN'], serveradmin: ['ALTER SETTINGS', 'SHUTDOWN', 'VIEW SERVER STATE', 'ALTER SERVER STATE', 'ALTER RESOURCES', 'ALTER ANY ENDPOINT', 'CREATE ENDPOINT'], setupadmin: ['ALTER ANY LINKED SERVER'],
    processadmin: ['ALTER ANY CONNECTION', 'VIEW SERVER STATE', 'ALTER SERVER STATE'], diskadmin: ['ALTER RESOURCES'], dbcreator: ['CREATE ANY DATABASE', 'ALTER ANY DATABASE'], bulkadmin: ['ADMINISTER BULK OPERATIONS'],
    '##ms_serverstatereader##': ['VIEW SERVER STATE'], '##ms_serverstatemanager##': ['VIEW SERVER STATE', 'ALTER SERVER STATE'], '##ms_definitionreader##': ['VIEW ANY DEFINITION', 'VIEW ANY DATABASE'], '##ms_databaseconnector##': ['CONNECT ANY DATABASE'], '##ms_databasemanager##': ['CREATE ANY DATABASE'], '##ms_loginmanager##': ['ALTER ANY LOGIN', 'CREATE LOGIN'],
    '##ms_serverperformancestatereader##': ['VIEW SERVER STATE'], '##ms_serversecuritystatereader##': ['VIEW SERVER STATE'], '##ms_securitydefinitionreader##': ['VIEW ANY DEFINITION'], '##ms_performancedefinitionreader##': ['VIEW ANY DEFINITION']
  };
  // Права: имя → код в sys.database_permissions. O — на объект, S — на схему, D — на базу
  var CODES = { SELECT: 'SL', INSERT: 'IN', UPDATE: 'UP', DELETE: 'DL', EXECUTE: 'EX', REFERENCES: 'RF', ALTER: 'AL', CONTROL: 'CL', 'TAKE OWNERSHIP': 'TO', 'VIEW DEFINITION': 'VW', 'VIEW CHANGE TRACKING': 'VWCT', UNMASK: 'UMSK', IMPERSONATE: 'IM', CONNECT: 'CO', RECEIVE: 'RC', 'CREATE SEQUENCE': 'CRSO' };
  var DBCODES = {
    'ALTER ANY APPLICATION ROLE': 'ALAR', 'ALTER ANY ASSEMBLY': 'ALAS', 'ALTER ANY ASYMMETRIC KEY': 'ALAK', 'ALTER ANY CERTIFICATE': 'ALCF', 'ALTER ANY DATABASE AUDIT': 'ALDA', 'ALTER ANY DATABASE DDL TRIGGER': 'ALTG', 'ALTER ANY DATABASE EVENT NOTIFICATION': 'ALED', 'ALTER ANY DATABASE EVENT SESSION': 'AADS', 'ALTER ANY DATABASE SCOPED CONFIGURATION': 'ALDC', 'ALTER ANY DATASPACE': 'ALDS',
    'ALTER ANY FULLTEXT CATALOG': 'ALFT', 'ALTER ANY MASK': 'AAMK', 'ALTER ANY ROLE': 'ALRL', 'ALTER ANY SCHEMA': 'ALSM', 'ALTER ANY SECURITY POLICY': 'ALSP', 'ALTER ANY SYMMETRIC KEY': 'ALSK', 'ALTER ANY USER': 'ALUS', AUTHENTICATE: 'AUTH', 'BACKUP DATABASE': 'BADB', 'BACKUP LOG': 'BALO', CHECKPOINT: 'CP', 'CREATE CERTIFICATE': 'CRCF', 'CREATE DATABASE': 'CRDB', 'CREATE DEFAULT': 'CRDF', 'CREATE FUNCTION': 'CRFN',
    'CREATE FULLTEXT CATALOG': 'CRFT', 'CREATE PROCEDURE': 'CRPR', 'CREATE ROLE': 'CRRL', 'CREATE RULE': 'CRRU', 'CREATE SCHEMA': 'CRSM', 'CREATE SYMMETRIC KEY': 'CRSK', 'CREATE SYNONYM': 'CRSN', 'CREATE TABLE': 'CRTB', 'CREATE TYPE': 'CRTY', 'CREATE VIEW': 'CRVW', 'CREATE XML SCHEMA COLLECTION': 'CRXS', 'CREATE USER': 'CUSR', SHOWPLAN: 'SPLN', 'SUBSCRIBE QUERY NOTIFICATIONS': 'SUQN', 'VIEW DATABASE STATE': 'VWDS',
    'VIEW DATABASE PERFORMANCE STATE': 'VDP', 'VIEW DATABASE SECURITY STATE': 'VDS', 'VIEW ANY COLUMN ENCRYPTION KEY DEFINITION': 'VWCK', 'VIEW ANY COLUMN MASTER KEY DEFINITION': 'VWCM', 'CONNECT REPLICATION': 'CORP', 'EXECUTE ANY EXTERNAL SCRIPT': 'EAES'
  };
  var SRVCODES = {
    'CONTROL SERVER': 'CL', 'CONNECT SQL': 'COSQ', 'VIEW SERVER STATE': 'VWSS', 'VIEW SERVER PERFORMANCE STATE': 'VSPS', 'VIEW SERVER SECURITY STATE': 'VSSS', 'VIEW ANY DEFINITION': 'VWAD', 'VIEW ANY DATABASE': 'VWDB', 'ALTER ANY LOGIN': 'ALLG', 'CREATE LOGIN': 'CRLG', 'ALTER ANY DATABASE': 'ALDB', 'CREATE ANY DATABASE': 'CRDB', 'ALTER ANY CONNECTION': 'ALCO', 'ALTER SETTINGS': 'ALST', 'ALTER SERVER STATE': 'ALSS',
    'ALTER ANY SERVER ROLE': 'ALSR', 'CREATE SERVER ROLE': 'CRSR', 'ALTER ANY LINKED SERVER': 'ALLS', 'ALTER ANY CREDENTIAL': 'ALCD', 'ALTER ANY ENDPOINT': 'ALHE', 'CREATE ENDPOINT': 'CRHE', 'ALTER ANY SERVER AUDIT': 'ALAA', 'ALTER ANY EVENT SESSION': 'AAES', 'ALTER ANY AVAILABILITY GROUP': 'ALAG', 'CREATE AVAILABILITY GROUP': 'CRAC', 'ALTER RESOURCES': 'ALRS', 'ALTER TRACE': 'ALTR', 'ADMINISTER BULK OPERATIONS': 'ADBO',
    'CONNECT ANY DATABASE': 'CADB', 'IMPERSONATE ANY LOGIN': 'IAL', 'SELECT ALL USER SECURABLES': 'SUS', SHUTDOWN: 'SHDN', 'AUTHENTICATE SERVER': 'AUTH', 'EXTERNAL ACCESS ASSEMBLY': 'XA', 'UNSAFE ASSEMBLY': 'XU'
  };
  var OBJP = { table: ['SELECT', 'UPDATE', 'REFERENCES', 'INSERT', 'DELETE', 'VIEW CHANGE TRACKING', 'VIEW DEFINITION', 'ALTER', 'TAKE OWNERSHIP', 'CONTROL', 'UNMASK'], proc: ['EXECUTE', 'VIEW DEFINITION', 'ALTER', 'TAKE OWNERSHIP', 'CONTROL'], func: ['EXECUTE', 'REFERENCES', 'VIEW DEFINITION', 'ALTER', 'TAKE OWNERSHIP', 'CONTROL'], seq: ['UPDATE', 'REFERENCES', 'VIEW DEFINITION', 'ALTER', 'TAKE OWNERSHIP', 'CONTROL'] };
  OBJP.view = OBJP.table; OBJP.syn = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'EXECUTE', 'VIEW DEFINITION', 'TAKE OWNERSHIP', 'CONTROL'];
  var SCHP = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'EXECUTE', 'REFERENCES', 'VIEW DEFINITION', 'VIEW CHANGE TRACKING', 'ALTER', 'TAKE OWNERSHIP', 'CONTROL', 'CREATE SEQUENCE', 'UNMASK'];
  var DBP = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'EXECUTE', 'REFERENCES', 'VIEW DEFINITION', 'ALTER', 'TAKE OWNERSHIP', 'CONTROL', 'CONNECT', 'UNMASK'].concat(keys(DBCODES));

  /* ---------- Кто работает ---------- */
  function sysDbName(n) { return /^(master|tempdb|msdb|model)$/i.test(n || ''); }
  function dbOwner(db) { return T.objs(db).props.owner || (sysDbName(db.name) ? 'sa' : ME); }
  // Пользователь или роль базы: { name, id, type, login, schema, … }
  T.principalId = function (db, name) { var p = principal(db, name); return p ? p.id : 1; };   // для sys.schemas
  function principal(db, name) {
    var l = low(name), p = sec(db)['p:' + l]; if (p) return p;
    if (l === 'dbo') return { name: 'dbo', id: 1, type: 'S', login: dbOwner(db), schema: 'dbo', fixed: true };
    if (l === 'guest') return { name: 'guest', id: 2, type: 'S', schema: 'guest', fixed: true, login: null };
    if (l === 'information_schema') return { name: 'INFORMATION_SCHEMA', id: 3, type: 'S', schema: null, fixed: true };
    if (l === 'sys') return { name: 'sys', id: 4, type: 'S', schema: null, fixed: true };
    var r = first(keys(DROLES), function (k) { return k === l; }); return r ? { name: r, id: DROLES[r], type: 'R', fixed: true, owner: 'dbo' } : null;
  }
  function principals(db) { var s = sec(db), l = ['public', 'dbo', 'guest', 'INFORMATION_SCHEMA', 'sys'].map(function (n) { return principal(db, n); }); keys(s).forEach(function (k) { if (k.slice(0, 2) === 'p:') l.push(s[k]); }); return l.concat(keys(DROLES).slice(1).map(function (n) { return principal(db, n); })); }
  function nextPid(db) { var m = 4; principals(db).forEach(function (p) { if (p.id < 16384 && p.id > m) m = p.id; }); return m + 1; }
  function members(db) { var s = sec(db), l = []; keys(s).forEach(function (k) { if (k.slice(0, 2) === 'm:') l.push(s[k]); }); return l; }
  function closure(list, name) { // все роли, в которые входит участник, — прямо и через другие роли
    var r = {}, q = [low(name)]; r[q[0]] = 1; r['public'] = 1;
    while (q.length) { var n = q.shift(); list.forEach(function (m) { if (same(m.member, n) && !r[low(m.role)]) { r[low(m.role)] = 1; q.push(low(m.role)); } }); }
    return r;
  }
  function rolesOf(db, user) { var r = closure(members(db), user); if (same(user, 'dbo')) r.db_owner = 1; return r; }
  function srvRoles(S, login) { return login ? closure(vals(srv(S).t.members), login) : { 'public': 1 }; }
  function isSys(S, login) { return !!srvRoles(S, login).sysadmin; }
  function userOf(S, db, login) { var l = srv(S).t.logins[low(login)]; return first(principals(db), function (p) { return p.type !== 'R' && p.type !== 'A' && !p.fixed && p.login && (l ? p.sid === l.sid : same(p.login, login)); }); }
  // От чьего имени идёт работа в базе: { sys, user, login }; user нет — доступа к базе нет
  var SYS = { sys: true, user: 'dbo', login: ME };
  function token(S, db) {
    var c = S.actx; if (!c) return SYS; db = db || S.db;
    if (c.kind === 'LOGIN') {
      if (isSys(S, c.login)) return { sys: true, user: 'dbo', login: c.login };
      if (!db || same(dbOwner(db), c.login)) return { user: 'dbo', login: c.login };
      var u = userOf(S, db, c.login); if (u) return connectable(S, db, u.name, c.login);
      return { user: guestOk(db) || srvCan(S, c.login, ['CONNECT ANY DATABASE']) ? 'guest' : null, login: c.login };
    }
    if (db && low(db.name) !== c.db) return { user: guestOk(db) ? 'guest' : null, login: c.login, name: c.login || c.user };
    return { user: c.user, login: c.login, app: c.app };
  }
  function guestOk(db) { return sysDbName(db.name) || (sec(db)['g:guest|D|||CONNECT'] || {}).state === 'G'; }
  function connectable(S, db, user, login) { return { user: judge(db, rolesOf(db, user), [['D', '', 'CONNECT']]) === 'G' ? user : null, login: login }; }
  // S.user читают USER_NAME, схема по умолчанию и владелец новых объектов (tsql-ddl.js)
  function syncUser(S) {
    if (!S.actx) { S.user = null; return; }
    var t = token(S, S.db), p = t.user ? principal(S.db, t.user) : null; S.user = { name: t.user || 'guest', schema: p && p.schema || 'dbo', login: t.login };
  }
  T.onUse = (function (old) { return function (S) { if (old) old(S); if (S.actx) syncUser(S); }; })(T.onUse);
  T.loginName = function (S) { var c = S.actx; if (!c) return ME; return token(S, S.db).login || 'S-1-9-3-' + hash('nologin:' + low(c.user)); };

  /* ---------- Проверка права ----------
     t: { cls: 'O', id: 'dbo.clients', schema } | { cls: 'S', id: 'dbo' } | { cls: 'D', id: '' } | { cls: 'P', id: имя пользователя или роли } | { cls: 'X', id } (сертификаты и ключи) */
  function wants(perm, t) { // записи, любая из которых даёт это право: [[класс, что, право]]
    var w = [[t.cls, t.id, perm]], sc = t.cls === 'O' ? low(t.schema) : t.cls === 'S' ? t.id : null; if (perm !== 'CONTROL' && t.cls !== 'D') w.push([t.cls, t.id, 'CONTROL']);
    if (sc !== null) {
      if (t.cls === 'O') { w.push(['S', sc, perm]); if (perm !== 'CONTROL') w.push(['S', sc, 'CONTROL']); }
      if (perm === 'ALTER') w.push(['D', '', 'ALTER ANY SCHEMA'], ['D', '', 'ALTER']); else if (/^(SELECT|INSERT|UPDATE|DELETE|EXECUTE|REFERENCES|VIEW DEFINITION|UNMASK)$/.test(perm)) w.push(['D', '', perm]);
    } else if (t.cls === 'P') w.push(['D', '', t.role ? 'ALTER ANY ROLE' : 'ALTER ANY USER'], ['D', '', 'ALTER']);
    else if (t.cls === 'X') w.push(['D', '', 'ALTER']);
    else {
      if (/^(CREATE|ALTER) /.test(perm)) w.push(['D', '', 'ALTER']);
      var any = { 'CREATE SCHEMA': 'ALTER ANY SCHEMA', 'CREATE ROLE': 'ALTER ANY ROLE', 'CREATE USER': 'ALTER ANY USER', 'CREATE CERTIFICATE': 'ALTER ANY CERTIFICATE', 'CREATE SYMMETRIC KEY': 'ALTER ANY SYMMETRIC KEY' }[perm]; if (any) w.push(['D', '', any]);
      if (/^VIEW DATABASE (PERFORMANCE|SECURITY) STATE$/.test(perm)) w.push(['D', '', 'VIEW DATABASE STATE']);
    }
    w.push(['D', '', 'CONTROL']); return w;
  }
  // 'D' — запрещено, 'G' — разрешено, null — ничего не сказано. Запрет сильнее разрешения
  function judge(db, roles, w) {
    var s = sec(db), res = null, k, g, i, r;
    for (k in s) {
      if (k.charCodeAt(0) !== 103 || k[1] !== ':') continue; g = s[k]; if (!roles[low(g.who)] || g.col) continue;
      for (i = 0; i < w.length; i++) if (w[i][0] === g.cls && w[i][1] === g.id && w[i][2] === g.perm) { if (g.state === 'D') return 'D'; res = 'G'; }
    }
    for (r in roles) {
      if (DDENY[r] && w.some(function (x) { return x[0] === 'D' && DDENY[r].indexOf(x[2]) >= 0; })) return 'D';
      if (DGIVE[r] && w.some(function (x) { return x[0] === 'D' && DGIVE[r].indexOf(x[2]) >= 0; })) res = 'G';
    }
    return res;
  }
  function srvJudge(S, login, list) {
    var roles = srvRoles(S, login), t = srv(S).t.perms, res = null, k, r;
    for (k in t) if (roles[low(t[k].who)] && list.indexOf(t[k].perm) >= 0) { if (t[k].state === 'D') return 'D'; res = 'G'; }
    for (r in roles) if (SGIVE[r] && SGIVE[r].some(function (p) { return list.indexOf(p) >= 0; })) res = 'G';
    return res;
  }
  // EXECUTE AS USER и роль приложения действуют только в базе: права сервера при этом теряются, даже если у пользователя есть имя входа
  function srvCan(S, login, list) { return !!login && !(S.actx && S.actx.kind === 'USER') && (isSys(S, login) || srvJudge(S, login, list.concat('CONTROL SERVER')) === 'G'); }
  var FROMSRV = { ALTER: 'ALTER ANY DATABASE', 'VIEW DEFINITION': 'VIEW ANY DEFINITION', SELECT: 'SELECT ALL USER SECURABLES', CONNECT: 'CONNECT ANY DATABASE', 'VIEW DATABASE STATE': 'VIEW SERVER STATE', 'CREATE DATABASE': 'CREATE ANY DATABASE', 'BACKUP DATABASE': 'CONTROL SERVER', 'ALTER ANY DATABASE AUDIT': 'ALTER ANY SERVER AUDIT' };
  function schemaRec(db, name) { return T.objs(db).schemas[low(name || 'dbo')]; }
  // Кому принадлежит объект: явный владелец (ALTER AUTHORIZATION) или владелец схемы
  function ownerOf(db, t) {
    if (t.cls === 'O') { var o = T.objs(db), x = db.tables[T.tableKey.apply(null, splitKey(t.id))] || o.mods[t.id]; if (x && x.principal) return x.principal; return (schemaRec(db, t.schema) || {}).owner || 'dbo'; }
    if (t.cls === 'S') return (schemaRec(db, t.id) || {}).owner || 'dbo';
    if (t.cls === 'P') return (principal(db, t.id) || {}).owner || null;
    return null;
  }
  function splitKey(id) { var i = id.indexOf('.'); return [id.slice(0, i), id.slice(i + 1)]; }
  function can(S, db, tok, perm, t) {
    if (tok.sys || same(tok.user, 'dbo')) return true; if (!tok.user) return false;
    var roles = rolesOf(db, tok.user), own = ownerOf(db, t), j;
    if (own && roles[low(own)]) return true;
    j = judge(db, roles, wants(perm, t)); if (j) return j === 'G';
    return srvCan(S, tok.login, FROMSRV[perm] ? [FROMSRV[perm]] : []);
  }
  // Права на столбцы: { all: право на всю таблицу, cols: { столбец: 'G' | 'D' } }
  function colRights(S, db, tok, perm, t) {
    var r = { all: can(S, db, tok, perm, t), cols: {}, any: false }, roles, s, k, g; if (tok.sys || same(tok.user, 'dbo') || !tok.user) return r;
    roles = rolesOf(db, tok.user); s = sec(db);
    for (k in s) if (k[0] === 'g' && s[k].col && s[k].cls === t.cls && s[k].id === t.id && s[k].perm === perm && roles[low(s[k].who)]) { g = s[k]; if (r.cols[g.col] !== 'D') r.cols[g.col] = g.state === 'D' ? 'D' : 'G'; if (g.state !== 'D') r.any = true; }
    return r;
  }
  function colOk(r, c) { var x = r.cols[low(c)]; return x ? x === 'G' : r.all; }
  function objT(ob) { var o = ob.view || ob.table || ob, sc = ob.schema || o.schema || 'dbo'; return { cls: 'O', id: T.objKey(sc, ob.name || o.name), schema: sc }; }
  // Цепочка владения: внутри процедуры, представления или триггера таблицы того же владельца доступны без проверки. Для динамического SQL — нет
  function chained(S, db, t) {
    var f = S.frame, m = S.inModule || (f && f.module && !f.dynamic ? f.module : null); if (!m) return false;
    var mdb = S.inModule ? S.db : f.db || S.db; if (!same(mdb.name, db.name)) return false;
    return same(ownerOf(mdb, { cls: 'O', id: T.objKey(m.schema, m.name), schema: m.schema }), ownerOf(db, t));
  }
  function denied(perm, name, db, schema, line) { return lvl(E(229, 'Запрещено разрешение "' + perm + '" на объект "' + name + '" базы данных "' + db.name + '", схемы "' + schema + '".', line, 'У пользователя нет права ' + perm + ' на ' + name + '. Право выдаёт администратор: GRANT ' + perm + ' ON ' + schema + '.' + name + ' TO …; а если есть DENY, он сильнее любого GRANT. Вернуться к своему имени: REVERT;'), 14); }
  function deniedCol(perm, col, name, db, schema, line) { return lvl(E(230, 'Запрещено разрешение "' + perm + '" на столбец "' + col + '" объекта "' + name + '" базы данных "' + db.name + '", схемы "' + schema + '".', line, 'К таблице доступ есть, а к столбцу ' + col + ' — нет. Перечислите в SELECT только разрешённые столбцы (SELECT * берёт все).'), 14); }
  function lvl(e, n) { e.level = n; return e; }
  function noAccess(S, db, line) { var c = S.actx || {}; return lvl(E(916, 'Участник-сервер "' + (c.login || c.user || ME) + '" не может получить доступ к базе данных "' + db.name + '" в текущем контексте безопасности.', line, c.kind === 'USER' ? 'EXECUTE AS USER действует только в одной базе. Чтобы проверить доступ к другой базе, используйте EXECUTE AS LOGIN.' : 'У этого имени входа нет пользователя в базе ' + db.name + '. Создайте его: USE ' + db.name + '; CREATE USER … FOR LOGIN …;'), 14); }
  T.checkPerm = function (S, perm, ob, line) {
    var db = ob.db || S.db, tok, t, r;
    if (ob.kind !== 'sys') dbOpen(S, db, line);
    if (!S.actx || S.rls) return;
    if (ob.kind === 'sys') return sysPerm(S, ob, line);
    tok = token(S, db); if (tok.sys) return; if (!tok.user) throw noAccess(S, db, line);
    if (same(tok.user, 'dbo') || perm === 'CONNECT') return;
    if (ob.kind === 'db') { if (perm !== 'CREATE TRIGGER' && !can(S, db, tok, perm, { cls: 'D', id: '' })) throw noDbPerm(perm, db, line); return; }
    if (ob.kind === 'schema') { if (!can(S, db, tok, perm, { cls: 'S', id: low(ob.name) })) throw E(2760, 'Указанное имя схемы "' + ob.name + '" не существует, либо у вас нет разрешения на его использование.', line, 'Кроме права CREATE нужно право ALTER на схему: GRANT ALTER ON SCHEMA::' + ob.name + ' TO …;'); return; }
    t = objT(ob); if (/^(SELECT|INSERT|UPDATE|DELETE|EXECUTE)$/.test(perm) && chained(S, db, t)) return;
    r = perm === 'SELECT' || perm === 'UPDATE' ? colRights(S, db, tok, perm, t) : { all: can(S, db, tok, perm, t) }; if (r.all || r.any) return;
    if (perm === 'ALTER') { var e = E(1088, 'Не удалось найти объект "' + (ob.name || (ob.table || {}).name) + '", так как он не существует, либо отсутствуют разрешения.', line, 'Для этой команды нужно право ALTER на объект или роль db_ddladmin.'); e.noAlter = true; throw e; }
    throw denied(perm, ob.name || (ob.view || ob.table).name, db, t.schema, line);
  };
  function noDbPerm(perm, db, line) { return lvl(E(262, 'Разрешение ' + perm + ' запрещено в базе данных "' + db.name + '".', line, 'Право выдаёт администратор: GRANT ' + perm + ' TO …; или подходящая роль (db_ddladmin, db_backupoperator…).'), 14); }
  function sysPerm(S, ob, line) {
    var tok = token(S, ob.db), n = low(ob.name); if (tok.sys) return; if (!tok.user) throw noAccess(S, ob.db, line);
    if (low(ob.schema) !== 'sys') { if (same(ob.db.name, 'msdb') && !same(tok.user, 'dbo') && !can(S, ob.db, tok, 'SELECT', { cls: 'O', id: 'dbo.' + n, schema: 'dbo' })) throw denied('SELECT', ob.name, ob.db, ob.schema, line); return; }
    if (n.slice(0, 3) !== 'dm_' || /^dm_exec_(sessions|requests)$/.test(n)) return;
    if (srvCan(S, tok.login, ['VIEW SERVER STATE'])) return;
    if (/^dm_(db_|sql_)/.test(n) && (same(tok.user, 'dbo') || can(S, ob.db, tok, 'VIEW DATABASE STATE', { cls: 'D', id: '' }))) return;
    if (/^dm_(db_|sql_)/.test(n)) throw noDbPerm('VIEW DATABASE STATE', ob.db, line);
    throw lvl(E(300, 'Запрещено разрешение VIEW SERVER STATE на объект "server" базы данных "master".', line, 'Динамические представления сервера видны тем, у кого есть право: GRANT VIEW SERVER STATE TO имя_входа; (выполняют в базе master).'), 14);
  }
  // UPDATE отдельных столбцов (tsql-dml.js)
  T.checkColPerm = function (S, perm, ob, col, line) {
    if (!S.actx || S.rls || ob.kind !== 'base' || ob.via) return; var tok = token(S, ob.db), t = objT(ob); if (tok.sys || same(tok.user, 'dbo') || chained(S, ob.db, t)) return;
    if (!colOk(colRights(S, ob.db, tok, perm, t), col)) throw deniedCol(perm, col, ob.table.name, ob.db, t.schema, line);
  };
  // Команда администратора от чужого имени: право на сервере или в базе, иначе ошибка
  function needSrv(S, perm, line, e) { var tok = token(S, S.db); if (tok.sys || srvCan(S, tok.login, [].concat(perm))) return; throw e || lvl(E(15247, 'У пользователя нет разрешения на выполнение этого действия.', line, 'Нужно право сервера ' + [].concat(perm)[0] + '. Вернуться к своему имени: REVERT;'), 16); }
  function needDb(S, db, perm, line, e, t) { var tok = token(S, db); if (!tok.sys && !(tok.user && can(S, db, tok, perm, t || { cls: 'D', id: '' }))) throw e || E(15247, 'У пользователя нет разрешения на выполнение этого действия.', line, 'В базе ' + db.name + ' нужно право ' + perm + '. Вернуться к своему имени: REVERT;'); }
  function notFound(what, name, line, h) { return E(15151, 'Не удалось найти ' + what + ' "' + name + '", так как он не существует, либо отсутствует разрешение.', line, h); }

  /* ---------- EXECUTE AS и REVERT ---------- */
  function pushCtx(S, c) { c.prev = S.actx || null; S.actx = c; S.actxDepth = (S.actxDepth || 0) + 1; syncUser(S); }
  function userCtx(S, db, name) { var p = principal(db, name); return { kind: 'USER', user: p.name, login: p.login && p.sid ? (srv(S).t.logins[low(p.login)] || {}).name || null : p.name === 'dbo' ? dbOwner(db) : null, db: low(db.name) }; }
  RUN.execas = function (st, S) {
    var n, p, a, t = srv(S).t;
    if (st.kind === 'CALLER' || st.kind === 'OWNER' || st.kind === 'SELF') { pushCtx(S, S.actx ? copy(S.actx) : { kind: 'LOGIN', login: ME }); return; }
    n = String(T.evalIn(S, st.name).value);
    if (st.kind === 'LOGIN') {
      p = t.logins[low(n)]; if (!p || p.type === 'C') throw E(15406, 'Невозможно выполнить от имени участника-сервера, так как участник "' + n + '" не существует, этот тип участника не может быть олицетворен или отсутствует разрешение.', st.line, 'Проверьте имя: SELECT name FROM sys.server_principals;');
      if (S.actx && !srvCan(S, token(S, S.db).login, ['IMPERSONATE ANY LOGIN']) && !(t.perms[low(token(S, S.db).login) + '|L|' + low(n) + '|IMPERSONATE'] || {}).who) throw E(15406, 'Невозможно выполнить от имени участника-сервера, так как участник "' + n + '" не существует, этот тип участника не может быть олицетворен или отсутствует разрешение.', st.line);
      pushCtx(S, { kind: 'LOGIN', login: p.name });
      if (!token(S, S.db).user && !token(S, S.db).sys) { a = noAccess(S, S.db, st.line); S.actx = S.actx.prev; syncUser(S); throw a; } return;
    }
    if (st.kind !== 'USER') throw err(102, 'Неправильный синтаксис около конструкции "' + st.kind + '".', st.line);
    p = principal(S.db, n);
    if (!p || p.type === 'R' || p.type === 'A' || /^(sys|information_schema|guest)$/i.test(n) || (S.actx && !can(S, S.db, token(S, S.db), 'IMPERSONATE', { cls: 'P', id: low(n) })))
      throw E(15517, 'Невозможно выполнить от имени участника базы данных, так как участник "' + n + '" не существует, этот тип участника не может быть олицетворен или отсутствует разрешение.', st.line, p && p.type === 'R' ? '«' + n + '» — роль. Проверять права можно только от имени пользователя.' : 'Такого пользователя в базе ' + S.db.name + ' нет. Проверьте базу (USE) и имя: SELECT name FROM sys.database_principals;');
    pushCtx(S, userCtx(S, S.db, n));
  };
  T.addStatement('REVERT', function (t) { this.i++; if (this.isKw('WITH')) { this.i++; rest(this); } return { type: 'revert', line: t.line }; }, function (st, S) {
    if (S.actx && S.actx.base) return;            // в процедуре с EXECUTE AS вернуться «выше» неё нельзя
    if (S.actx && S.actx.app) throw E(15422, 'Роль приложения можно отключить только процедурой sp_unsetapprole.', st.line);
    if (S.actx) S.actx = S.actx.prev; syncUser(S);
  });
  // Процедура с WITH EXECUTE AS работает от имени владельца, создателя или указанного пользователя; всё, что она переключила, после неё возвращается
  T.withFrame = (function (base) {
    return function (S, frame, vars, fn) {
      var m = frame.module, as = m && !frame.dynamic && m.execAs, keep = S.actx, moved = frame.db && S.actx && frame.db !== S.db;
      if (!S.actx && !as) return base(S, frame, vars, function () { try { return fn(); } finally { if (S.actx) { S.actx = null; syncUser(S); } } });
      try {
        return base(S, frame, vars, function () {
          if (as && up(as) !== 'CALLER') {
            var db = frame.db || S.db, who = up(as) === 'OWNER' ? ownerOf(db, { cls: 'O', id: T.objKey(m.schema, m.name), schema: m.schema }) : up(as) === 'SELF' ? m.owner || 'dbo' : as;
            if (!principal(db, who)) throw E(15517, 'Невозможно выполнить от имени участника базы данных, так как участник "' + who + '" не существует, этот тип участника не может быть олицетворен или отсутствует разрешение.', null);
            var c = userCtx(S, db, who); c.prev = keep; c.base = true; S.actx = c;
          } else if (S.actx) { var b = copy(S.actx); b.base = true; b.prev = S.actx; S.actx = b; }
          syncUser(S); return fn();
        });
      } finally { S.actx = keep; if (keep || as || moved) syncUser(S); }
    };
  })(T.withFrame);

  /* ---------- Имена входа ---------- */
  function newLoginId(S) { var m = 265, t = srv(S).t; vals(t.logins).concat(vals(t.roles)).forEach(function (l) { if (l.id > m) m = l.id; }); return m + 1; }
  function findLogin(S, name) { return srv(S).t.logins[low(name)] || null; }
  function anyServerPrincipal(S, name) { var l = low(name), r = first(keys(SROLES), function (k) { return low(k) === l; }); return findLogin(S, name) || srv(S).t.roles[l] || (r ? { name: r, id: SROLES[r], type: 'R', fixed: true } : null); }
  function weak(name, pw) {
    var p = String(pw), k = /[a-zа-яё]/.test(p) + /[A-ZА-ЯЁ]/.test(p) + /[0-9]/.test(p) + /[^0-9a-zа-яё]/i.test(p);
    if (p.length < 8) return E(15116, 'Проверка пароля завершилась с ошибкой. Пароль не соответствует требованиям политики операционной системы: он слишком короткий.', null, 'Нужно не меньше 8 символов.');
    if (k < 3 || (name.length > 2 && low(p).indexOf(low(name)) >= 0)) return E(15118, 'Проверка пароля завершилась с ошибкой. Пароль не соответствует требованиям политики операционной системы: он недостаточно сложный.', null, 'Нужны три вида символов из четырёх: строчные и прописные буквы, цифры, знаки; имя входа в пароле не допускается.');
    return null;
  }
  function loginOpts(p) { // PASSWORD = '…' [HASHED] [MUST_CHANGE], CHECK_POLICY = ON, …
    var o = {};
    do {
      var k = p.word(); p.expectOp('=');
      if (k === 'PASSWORD') { var t = p.next(); if (t.type !== 'str' && t.type !== 'bin' && t.type !== 'num' && t.type !== 'id') throw p.fail(t); o.PASSWORD = String(t.value); if (t.type === 'num' || t.type === 'bin') o.hashed = true, p.peek().type === 'id' && /^x/i.test(p.peek().value) && p.i++; while (p.isWord('HASHED') || p.isWord('MUST_CHANGE') || p.isWord('UNLOCK')) o[low(p.word())] = true; }
      else if (k === 'SID') { var sd = p.next(); if (sd.type !== 'bin') throw p.fail(sd); o.SID = sd.value || ' '; }
      else o[k] = value(p).text;
      if (k === 'PASSWORD' && p.isWord('OLD_PASSWORD')) { p.i++; p.expectOp('='); p.next(); }
    } while (p.acceptOp(','));
    return o;
  }
  function applyLogin(S, l, o, line, isNew) {
    var pol = o.CHECK_POLICY ? same(o.CHECK_POLICY, 'ON') : l.policy, exp = o.CHECK_EXPIRATION ? same(o.CHECK_EXPIRATION, 'ON') : isNew ? false : l.expire, e;
    if (exp && !pol) throw E(15122, 'Параметр CHECK_EXPIRATION не может использоваться, если параметр CHECK_POLICY имеет значение OFF.', line);
    if (o.must_change && !(exp && pol)) throw E(15128, 'Параметры CHECK_POLICY и CHECK_EXPIRATION не могут иметь значение OFF, если параметр MUST_CHANGE имеет значение ON.', line, 'Добавьте CHECK_EXPIRATION = ON, CHECK_POLICY = ON.');
    if (o.PASSWORD !== undefined && !o.hashed && pol) { e = weak(o.NAME || l.name, o.PASSWORD); if (e) { e.line = line; throw e; } }
    if (o.DEFAULT_DATABASE && !T.sysDb(S, o.DEFAULT_DATABASE)) throw E(15010, 'База данных "' + o.DEFAULT_DATABASE + '" не существует. Укажите допустимое имя базы данных. Список доступных баз данных см. в представлении sys.databases.', line);
    if (o.PASSWORD !== undefined) { l.pwd = hash('pw:' + o.PASSWORD); l.pwdHash = T.pwdHash && !o.hashed ? T.pwdHash(o.PASSWORD, T.bytes.unhex(hexOf('salt:' + (o.NAME || l.name) + ':' + l.pwd, 4))) : null; l.pwdSet = S.now; l.mustChange = !!o.must_change; }
    l.policy = pol; l.expire = exp; if (o.DEFAULT_DATABASE) l.db = T.sysDb(S, o.DEFAULT_DATABASE).name; if (o.DEFAULT_LANGUAGE) l.lang = o.DEFAULT_LANGUAGE; if (o.CREDENTIAL) l.cred = o.CREDENTIAL;
    l.modified = S.now; return l;
  }
  ddl('LOGIN', {
    create: function () {
      var n = { name: this.name() };
      if (this.acceptKw('FROM')) { n.from = this.word(); if (n.from !== 'WINDOWS') { if (n.from === 'ASYMMETRIC') this.expectKw('KEY'); n.src = this.name(); } }
      if (this.acceptKw('WITH')) n.opts = loginOpts(this);
      if (!n.from && !(n.opts && n.opts.PASSWORD !== undefined)) { var e = this.fail(); e.hintText = 'Имени входа SQL Server нужен пароль: CREATE LOGIN ' + n.name + ' WITH PASSWORD = N\'…\'; для учётной записи Windows: CREATE LOGIN [ДОМЕН\\имя] FROM WINDOWS;'; throw e; }
      return n;
    },
    alter: function () { var n = { name: this.name() }; if (this.isWord('ENABLE') || this.isWord('DISABLE')) n.enable = this.word() === 'ENABLE'; else if (this.acceptKw('WITH')) n.opts = loginOpts(this); else { this.word(); this.word(); this.name(); } return n; },
    drop: function () { return { ifExists: this.ifExists(), name: this.name() }; }
  }, {
    create: function (st, S) {
      wr(S); needSrv(S, ['ALTER ANY LOGIN', 'CREATE LOGIN'], st.line); var t = srv(S).t, o = st.opts || {}, type = st.from === 'WINDOWS' ? 'U' : st.from === 'CERTIFICATE' ? 'C' : st.from ? 'K' : 'S', l;
      if (anyServerPrincipal(S, st.name)) throw E(15025, 'Участник-сервер "' + st.name + '" уже существует.', st.line, 'Такое имя входа уже есть. Изменить его: ALTER LOGIN ' + st.name + ' WITH …;');
      if (type === 'U' && !/^[^\\]+\\[^\\]+$/.test(st.name)) throw E(15407, '"' + st.name + '" не является допустимым именем Windows. Укажите полное имя: <домен\\имя_пользователя>.', st.line, 'Например: CREATE LOGIN [BANK\\ivanov] FROM WINDOWS;');
      if (type === 'S' && /\\/.test(st.name)) throw E(15006, '"' + st.name + '" не является допустимым именем, так как оно содержит недопустимые символы.', st.line);
      l = { name: st.name, id: newLoginId(S), type: type, sid: newSid(S, st.name, type, o.SID, st.line), created: S.now, modified: S.now, db: 'master', lang: 'Русский', policy: type === 'S', expire: false, src: st.src };
      if (type === 'U' && /(группа|group|отдел|admins|users)$/i.test(st.name)) l.type = 'G';
      t.logins[low(st.name)] = applyLogin(S, l, o, st.line, true); event(S, 'CREATE_LOGIN', st, null, st.name);
    },
    alter: function (st, S) {
      wr(S); needSrv(S, 'ALTER ANY LOGIN', st.line); var t = srv(S).t, l = findLogin(S, st.name), o = st.opts || {}; if (!l) throw E(15151, 'Не удалось изменить имя входа "' + st.name + '", так как оно не существует, либо отсутствует разрешение.', st.line);
      l = copy(l); if (st.enable !== undefined) { l.disabled = !st.enable; l.modified = S.now; } if (st.opts) applyLogin(S, l, o, st.line);
      if (o.NAME && !same(o.NAME, st.name)) { if (anyServerPrincipal(S, o.NAME)) throw E(15025, 'Участник-сервер "' + o.NAME + '" уже существует.', st.line); keys(t.members).forEach(function (k) { if (same(t.members[k].member, st.name)) { var m = t.members[k]; delete t.members[k]; t.members[low(m.role + '|' + o.NAME)] = { role: m.role, member: o.NAME }; } }); keys(t.perms).forEach(function (k) { if (same(t.perms[k].who, st.name)) t.perms[k] = withProps(t.perms[k], { who: o.NAME }); }); delete t.logins[low(st.name)]; l.name = o.NAME; }
      t.logins[low(l.name)] = l; event(S, 'ALTER_LOGIN', st, null, l.name);
    },
    drop: function (st, S) {
      wr(S); var t = srv(S).t, l = findLogin(S, st.name), n = low(st.name); if (!l) { if (st.ifExists) return; throw E(15151, 'Не удалось удалить имя входа "' + st.name + '", так как оно не существует, либо отсутствует разрешение.', st.line); }
      needSrv(S, 'ALTER ANY LOGIN', st.line);
      if (l.id === 1) throw E(15150, 'Невозможно удалить имя входа "sa".', st.line); if (same(l.name, ME)) throw E(15434, 'Невозможно удалить имя входа "' + st.name + '", так как этот пользователь в данный момент подключен к серверу.', st.line);
      keys(S.dbs).forEach(function (k) { if (S.dbs[k].objs && same(dbOwner(S.dbs[k]), st.name)) throw E(15174, 'Имя входа "' + st.name + '" является владельцем одной или нескольких баз данных. Измените владельца следующих баз данных до удаления имени входа: ' + S.dbs[k].name, st.line, 'ALTER AUTHORIZATION ON DATABASE::' + S.dbs[k].name + ' TO sa;'); });
      if (vals(t.jobs).some(function (j) { return same(j.owner, st.name); })) throw E(15170, 'Это имя входа является владельцем одного или нескольких заданий. Удалите или переназначьте эти задания до удаления имени входа.', st.line);
      delete t.logins[n]; srv(S).gone[n] = (srv(S).gone[n] || 0) + 1; keys(t.members).forEach(function (k) { if (same(t.members[k].member, n)) delete t.members[k]; }); keys(t.perms).forEach(function (k) { if (same(t.perms[k].who, n)) delete t.perms[k]; });
      var orphans = keys(S.dbs).filter(function (k) { return S.dbs[k].objs && principals(S.dbs[k]).some(function (p) { return !p.fixed && p.sid === l.sid && p.type !== 'R'; }); }).map(function (k) { return S.dbs[k].name; });
      if (orphans.length) say(S, 'Предупреждение: в базах данных остались пользователи, сопоставленные этому имени входа (' + orphans.join(', ') + '). Без имени входа они не смогут подключиться.');
      event(S, 'DROP_LOGIN', st, null, st.name);
    }
  });

  /* ---------- Пользователи базы ---------- */
  function putGrant(db, who, cls, id, col, perm, state, by, extra) { sec(db)['g:' + low(who) + '|' + cls + '|' + id + '|' + (col || '') + '|' + perm] = withProps({ who: who, cls: cls, id: id, col: col || null, perm: perm, state: state, by: by || 'dbo' }, extra || {}); }
  function eachGrant(db, f) { var s = sec(db); keys(s).forEach(function (k) { if (k.slice(0, 2) === 'g:') f(s[k], k, s); }); }
  function userGone(db, name, to) { // удаление или переименование: участие в ролях и права
    var s = sec(db);
    keys(s).forEach(function (k) {
      var x = s[k];
      if (k.slice(0, 2) === 'm:' && (same(x.member, name) || same(x.role, name))) { delete s[k]; if (to) { x = withProps(x, same(x.member, name) ? { member: to } : { role: to }); s['m:' + low(x.role) + '|' + low(x.member)] = x; } }
      if (k.slice(0, 2) === 'g:' && (same(x.who, name) || (x.cls === 'P' && x.id === low(name)))) { delete s[k]; if (to) putGrant(db, same(x.who, name) ? to : x.who, x.cls, x.cls === 'P' && x.id === low(name) ? low(to) : x.id, x.col, x.perm, x.state, x.by); }
    });
    if (to) keys(T.objs(db).schemas).forEach(function (k) { var c = T.objs(db).schemas[k]; if (same(c.owner, name)) T.objs(db).schemas[k] = withProps(c, { owner: to }); });
  }
  function ownedBy(db, name) { // что принадлежит пользователю — удалить его нельзя
    var c = first(vals(T.objs(db).schemas), function (x) { return same(x.owner, name); }); if (c) return ['схемой', c.name];
    var r = first(principals(db), function (x) { return x.type === 'R' && !x.fixed && same(x.owner, name); }); if (r) return ['ролью', r.name];
    var m = first(vals(T.objs(db).mods).concat(vals(db.tables)), function (x) { return same(x.principal, name); }); return m ? ['объектом', m.name] : null;
  }
  ddl('USER', {
    create: function () {
      var n = { name: this.name() }, k;
      if (this.acceptWord('WITHOUT')) { this.expectWord('LOGIN'); n.no = true; }
      else if (this.isKw('FOR') || this.isKw('FROM')) { this.i++; k = this.word(); if (k === 'ASYMMETRIC') this.expectKw('KEY'); n.kind = k; if (k === 'EXTERNAL') this.word(); else n.login = this.name(); }
      if (this.acceptKw('WITH')) n.opts = loginOpts(this); return n;
    },
    alter: function () { var n = { name: this.name() }; this.expectKw('WITH'); n.opts = loginOpts(this); return n; },
    drop: function () { return { ifExists: this.ifExists(), name: this.name() }; }
  }, {
    create: function (st, S) {
      var db = curDb(S), o = st.opts || {}, p = { name: st.name, id: nextPid(db), type: 'S', schema: o.DEFAULT_SCHEMA || 'dbo', created: S.now, modified: S.now }, l, ln;
      needDb(S, db, 'CREATE USER', st.line);
      if (principal(db, st.name)) throw E(15023, 'Пользователь, группа или роль "' + st.name + '" уже существует в текущей базе данных.', st.line, 'В базе ' + db.name + ' такое имя занято. Сменить имя входа у пользователя: ALTER USER ' + st.name + ' WITH LOGIN = …;');
      if (st.no) p.sid = hexOf('nologin:' + low(db.name + '.' + st.name), 28);
      else if (o.PASSWORD !== undefined) { if (!T.objs(db).props.containment) throw E(33233, 'Пользователя с паролем можно создать только в автономной базе данных.', st.line, 'Создайте имя входа (CREATE LOGIN) и пользователя FOR LOGIN или сделайте базу автономной: ALTER DATABASE ' + db.name + ' SET CONTAINMENT = PARTIAL;'); var e = weak(st.name, o.PASSWORD); if (e) throw e; p.auth = 2; p.sid = hexOf('contained:' + low(st.name), 16); }
      else if (st.kind === 'CERTIFICATE' || st.kind === 'ASYMMETRIC') { if (!sec(db)[(st.kind === 'CERTIFICATE' ? 'c:' : 'a:') + low(st.login)]) throw notFound(st.kind === 'CERTIFICATE' ? 'сертификат' : 'асимметричный ключ', st.login, st.line); p.type = st.kind === 'CERTIFICATE' ? 'C' : 'K'; p.sid = hexOf('cert:' + low(st.login), 28); }
      else {
        ln = st.login || st.name; l = findLogin(S, ln);
        if (!l) throw E(15007, '"' + ln + '" не является допустимым именем входа, или отсутствуют разрешения.', st.line, 'Сначала создайте имя входа: CREATE LOGIN ' + ln + ' WITH PASSWORD = N\'…\'; или пользователя без имени входа: CREATE USER ' + st.name + ' WITHOUT LOGIN;');
        if (userOf(S, db, l.name)) throw E(15063, 'Имя входа уже имеет учетную запись под другим именем пользователя.', st.line, 'В этой базе имя входа ' + l.name + ' уже связано с пользователем ' + userOf(S, db, l.name).name + '.');
        p.login = l.name; p.sid = l.sid; p.type = l.type;
      }
      sec(db)['p:' + low(st.name)] = p; putGrant(db, p.name, 'D', '', null, 'CONNECT', 'G'); event(S, 'CREATE_USER', st, db, st.name);
    },
    alter: function (st, S) {
      var db = curDb(S), p = principal(db, st.name), o = st.opts, l; if (!p || p.type === 'R' || (p.fixed && p.name !== 'guest')) throw E(15151, 'Не удалось изменить пользователь "' + st.name + '", так как он не существует, либо отсутствует разрешение.', st.line);
      needDb(S, db, 'ALTER ANY USER', st.line); p = withProps(p, { modified: S.now }); if (o.DEFAULT_SCHEMA) p.schema = o.DEFAULT_SCHEMA;
      if (o.LOGIN) { l = findLogin(S, o.LOGIN); if (!l) throw E(15007, '"' + o.LOGIN + '" не является допустимым именем входа, или отсутствуют разрешения.', st.line); var busy = userOf(S, db, l.name); if (busy && !same(busy.name, st.name)) throw E(15063, 'Имя входа уже имеет учетную запись под другим именем пользователя.', st.line, 'В этой базе имя входа ' + l.name + ' уже связано с пользователем ' + busy.name + '.'); p.login = l.name; p.sid = l.sid; p.type = l.type; }
      if (o.NAME && !same(o.NAME, st.name)) { if (principal(db, o.NAME)) throw E(15023, 'Пользователь, группа или роль "' + o.NAME + '" уже существует в текущей базе данных.', st.line); delete sec(db)['p:' + low(st.name)]; p.name = o.NAME; userGone(db, st.name, o.NAME); }
      sec(db)['p:' + low(p.name)] = p; event(S, 'ALTER_USER', st, db, p.name);
    },
    drop: function (st, S) {
      var db = curDb(S), p = principal(db, st.name), w; if (!p || p.type === 'R') { if (st.ifExists) return; throw E(15151, 'Не удалось удалить пользователь "' + st.name + '", так как он не существует, либо отсутствует разрешение.', st.line); }
      needDb(S, db, 'ALTER ANY USER', st.line);
      if (p.fixed) throw E(15150, 'Невозможно удалить пользователь "' + p.name + '".', st.line); w = ownedBy(db, p.name);
      if (w) throw E(15138, 'Участник базы данных владеет ' + w[0] + ' в базе данных и не может быть удален.', st.line, 'Он владеет ' + w[0] + ' ' + w[1] + '. Сначала передайте её другому: ALTER AUTHORIZATION ON ' + (w[0] === 'схемой' ? 'SCHEMA' : w[0] === 'ролью' ? 'ROLE' : 'OBJECT') + '::' + w[1] + ' TO dbo;');
      delete sec(db)['p:' + low(p.name)]; userGone(db, p.name); event(S, 'DROP_USER', st, db, p.name);
    }
  });

  /* ---------- Роли ---------- */
  function memberAct(p, n) { if (p.acceptKw('ADD')) { p.expectWord('MEMBER'); n.add = princ(p); } else if (p.acceptKw('DROP')) { p.expectWord('MEMBER'); n.del = princ(p); } else { p.expectKw('WITH'); p.expectWord('NAME'); p.expectOp('='); n.to = p.name(); } return n; }
  function addMember(S, db, role, member, line) {
    var r = principal(db, role), m = principal(db, member);
    if (!r || r.type !== 'R') throw E(15151, 'Не удалось изменить роль "' + role + '", так как она не существует, либо отсутствует разрешение.', line, 'Роли базы: SELECT name FROM sys.database_principals WHERE type = \'R\';');
    needDb(S, db, r.fixed ? 'CONTROL' : 'ALTER', line, E(15151, 'Не удалось изменить роль "' + role + '", так как она не существует, либо отсутствует разрешение.', line), r.fixed ? null : { cls: 'P', id: low(role), role: true });
    if (!m || m.name === 'public') throw E(15151, 'Не удалось добавить участник "' + member + '", так как он не существует, либо отсутствует разрешение.', line, 'В роль добавляют пользователя базы, а не имя входа. Сначала: CREATE USER ' + member + ' FOR LOGIN …;');
    if (r.name === 'public') throw E(15081, 'Нельзя изменить состав роли public.', line, 'В public и так входят все.');
    if (m.name === 'dbo') throw E(15405, 'Невозможно использовать специальный участник "dbo".', line); if (rolesOf(db, r.name)[low(m.name)] && m.type === 'R') throw E(15413, 'Невозможно сделать роль участником самой себя.', line);
    sec(db)['m:' + low(r.name) + '|' + low(m.name)] = { role: r.name, member: m.name };
  }
  function delMember(S, db, role, member, line) {
    var r = principal(db, role), k = 'm:' + low(role) + '|' + low(member); if (!r || r.type !== 'R') throw E(15151, 'Не удалось изменить роль "' + role + '", так как она не существует, либо отсутствует разрешение.', line);
    needDb(S, db, r.fixed ? 'CONTROL' : 'ALTER', line, null, r.fixed ? null : { cls: 'P', id: low(role), role: true });
    if (!principal(db, member)) throw E(15151, 'Не удалось удалить участник "' + member + '", так как он не существует, либо отсутствует разрешение.', line); delete sec(db)[k];
  }
  ddl('ROLE', {
    create: function () { var n = { name: this.name() }; if (this.acceptWord('AUTHORIZATION')) n.owner = this.name(); return n; },
    alter: function () { return memberAct(this, { name: this.name() }); }, drop: function () { return { ifExists: this.ifExists(), name: this.name() }; }
  }, {
    create: function (st, S) {
      var db = curDb(S); needDb(S, db, 'CREATE ROLE', st.line); if (principal(db, st.name)) throw E(15023, 'Пользователь, группа или роль "' + st.name + '" уже существует в текущей базе данных.', st.line);
      if (st.owner && !principal(db, st.owner)) throw notFound('пользователь', st.owner, st.line);
      sec(db)['p:' + low(st.name)] = { name: st.name, id: nextPid(db), type: 'R', owner: st.owner || (S.user ? S.user.name : 'dbo'), created: S.now, modified: S.now }; event(S, 'CREATE_ROLE', st, db, st.name);
    },
    alter: function (st, S) {
      var db = curDb(S), p; if (st.add) addMember(S, db, st.name, st.add, st.line); else if (st.del) delMember(S, db, st.name, st.del, st.line);
      else { p = principal(db, st.name); if (!p || p.type !== 'R' || p.fixed) throw E(15151, 'Не удалось изменить роль "' + st.name + '", так как она не существует, либо отсутствует разрешение.', st.line); if (principal(db, st.to)) throw E(15023, 'Пользователь, группа или роль "' + st.to + '" уже существует в текущей базе данных.', st.line); delete sec(db)['p:' + low(st.name)]; userGone(db, st.name, st.to); sec(db)['p:' + low(st.to)] = withProps(p, { name: st.to, modified: S.now }); }
      event(S, st.add ? 'ADD_ROLE_MEMBER' : st.del ? 'DROP_ROLE_MEMBER' : 'ALTER_ROLE', st, db, st.name);
    },
    drop: function (st, S) {
      var db = curDb(S), p = principal(db, st.name); if (!p || p.type !== 'R') { if (st.ifExists) return; throw E(15151, 'Не удалось удалить роль "' + st.name + '", так как она не существует, либо отсутствует разрешение.', st.line); }
      if (p.fixed) throw E(15150, 'Невозможно удалить роль "' + p.name + '".', st.line); needDb(S, db, 'ALTER ANY ROLE', st.line);
      if (members(db).some(function (m) { return same(m.role, p.name); })) throw E(15144, 'Роль содержит участников. Перед удалением роль должна быть пустой.', st.line, 'Сначала исключите участников: ALTER ROLE ' + p.name + ' DROP MEMBER …;');
      var w = ownedBy(db, p.name); if (w) throw E(15138, 'Участник базы данных владеет ' + w[0] + ' в базе данных и не может быть удален.', st.line);
      delete sec(db)['p:' + low(p.name)]; userGone(db, p.name); event(S, 'DROP_ROLE', st, db, p.name);
    }
  });
  // Роль приложения: включается паролем, права сеанса — только её
  ddl('APPLICATION', {
    create: function () { this.expectWord('ROLE'); var n = { name: this.name() }; this.expectKw('WITH'); n.opts = loginOpts(this); return n; }, alter: function () { this.expectWord('ROLE'); var n = { name: this.name() }; this.expectKw('WITH'); n.opts = loginOpts(this); return n; }, drop: function () { this.expectWord('ROLE'); return { name: this.name() }; }
  }, {
    create: function (st, S) { var db = curDb(S); needDb(S, db, 'ALTER ANY APPLICATION ROLE', st.line); if (principal(db, st.name)) throw E(15023, 'Пользователь, группа или роль "' + st.name + '" уже существует в текущей базе данных.', st.line); if (st.opts.PASSWORD === undefined) throw err(102, 'Для роли приложения нужен пароль: WITH PASSWORD = N\'…\'.', st.line); sec(db)['p:' + low(st.name)] = { name: st.name, id: nextPid(db), type: 'A', schema: st.opts.DEFAULT_SCHEMA || 'dbo', pwd: hash('pw:' + st.opts.PASSWORD), created: S.now, modified: S.now }; },
    alter: function (st, S) { var db = curDb(S), p = principal(db, st.name), o = {}; if (!p || p.type !== 'A') throw notFound('роль приложения', st.name, st.line); if (st.opts.PASSWORD !== undefined) o.pwd = hash('pw:' + st.opts.PASSWORD); if (st.opts.DEFAULT_SCHEMA) o.schema = st.opts.DEFAULT_SCHEMA; sec(db)['p:' + low(st.name)] = withProps(p, o); },
    drop: function (st, S) { var db = curDb(S), p = principal(db, st.name); if (!p || p.type !== 'A') throw notFound('роль приложения', st.name, st.line); delete sec(db)['p:' + low(st.name)]; userGone(db, st.name); }
  });
  T.addProc('sp_setapprole', function (S, a, line) {
    var p = principal(S.db, a.get('@rolename', 0)); if (!p || p.type !== 'A' || p.pwd !== hash('pw:' + a.get('@password', 1))) throw E(15161, 'Не удалось установить роль приложения "' + a.get('@rolename', 0) + '", так как она не существует, либо указан неверный пароль.', line, 'Проверьте имя роли и пароль из CREATE APPLICATION ROLE.');
    pushCtx(S, { kind: 'USER', user: p.name, login: T.loginName(S), db: low(S.db.name), app: true });
  });
  T.addProc('sp_unsetapprole', function (S) { if (S.actx && S.actx.app) S.actx = S.actx.prev; syncUser(S); });

  function srvMember(S, role, member, add, line) {
    var t = srv(S).t, r = anyServerPrincipal(S, role), m = anyServerPrincipal(S, member), k = low(role + '|' + member);
    if (!r || r.type !== 'R') throw E(15151, 'Не удалось изменить роль сервера "' + role + '", так как она не существует, либо отсутствует разрешение.', line);
    if (!m) throw E(15151, 'Не удалось ' + (add ? 'добавить' : 'удалить') + ' участник "' + member + '", так как он не существует, либо отсутствует разрешение.', line, 'В роль сервера добавляют имя входа (login), а не пользователя базы.');
    if (r.name === 'public') throw E(15081, 'Нельзя изменить состав роли public.', line); if (r.name === 'sysadmin' && !add && m.id === 1) throw E(15405, 'Невозможно использовать специальный участник "sa".', line);
    needSrv(S, 'ALTER ANY SERVER ROLE', line, E(15151, 'Не удалось изменить роль сервера "' + role + '", так как она не существует, либо отсутствует разрешение.', line)); if (S.actx && r.name === 'sysadmin' && !token(S, S.db).sys) throw E(15247, 'У пользователя нет разрешения на выполнение этого действия.', line);
    if (add) t.members[k] = { role: r.name, member: m.name }; else delete t.members[k];
  }
  // CREATE SERVER ROLE / AUDIT / AUDIT SPECIFICATION, ALTER SERVER CONFIGURATION
  var SERVERDDL = {};
  function serverParse(act) { return function (t) { var w = this.word(), h; if (w === 'AUDIT' && this.acceptWord('SPECIFICATION')) w = 'SPEC'; h = SERVERDDL[w]; if (!h || !h[act]) throw this.fail(this.toks[this.i - 1]); var n = h[act].call(this, t); n.type = 'server' + low(w) + act; return n; }; }
  T.addDdl('SERVER', { create: serverParse('create'), alter: serverParse('alter'), drop: serverParse('drop') });
  SERVERDDL.ROLE = { create: function () { var n = { name: this.name() }; if (this.acceptWord('AUTHORIZATION')) n.owner = this.name(); return n; }, alter: function () { return memberAct(this, { name: this.name() }); }, drop: function () { return { name: this.name() }; } };
  run('serverrolecreate', function (st, S) { wr(S); needSrv(S, 'CREATE SERVER ROLE', st.line); if (anyServerPrincipal(S, st.name)) throw E(15025, 'Участник-сервер "' + st.name + '" уже существует.', st.line); srv(S).t.roles[low(st.name)] = { name: st.name, id: newLoginId(S), type: 'R', owner: st.owner || 'sa', created: S.now, modified: S.now }; });
  run('serverrolealter', function (st, S) { wr(S); var t = srv(S).t, r; if (st.to) { r = t.roles[low(st.name)]; if (!r) throw notFound('роль сервера', st.name, st.line); delete t.roles[low(st.name)]; t.roles[low(st.to)] = withProps(r, { name: st.to }); keys(t.members).forEach(function (k) { var m = t.members[k]; if (same(m.role, st.name)) { delete t.members[k]; t.members[low(st.to + '|' + m.member)] = { role: st.to, member: m.member }; } }); return; } srvMember(S, st.name, st.add || st.del, !!st.add, st.line); });
  run('serverroledrop', function (st, S) {
    wr(S); needSrv(S, 'ALTER ANY SERVER ROLE', st.line); var t = srv(S).t; if (!t.roles[low(st.name)]) throw E(15151, 'Не удалось удалить роль сервера "' + st.name + '", так как она не существует, либо отсутствует разрешение.', st.line);
    if (vals(t.members).some(function (m) { return same(m.role, st.name); })) throw E(15144, 'Роль содержит участников. Перед удалением роль должна быть пустой.', st.line); delete t.roles[low(st.name)]; keys(t.perms).forEach(function (k) { if (same(t.perms[k].who, st.name)) delete t.perms[k]; });
  });

  /* ---------- GRANT, DENY, REVOKE ---------- */
  var CLASSES = { OBJECT: 'O', SCHEMA: 'S', DATABASE: 'D', USER: 'P', ROLE: 'P', 'APPLICATION ROLE': 'P', TYPE: 'T', LOGIN: 'L', 'SERVER ROLE': 'L', SERVER: 'Z', CERTIFICATE: 'X', 'SYMMETRIC KEY': 'X', 'ASYMMETRIC KEY': 'X', ENDPOINT: 'E', 'AVAILABILITY GROUP': 'E', 'FULLTEXT CATALOG': 'X', 'DATABASE SCOPED CREDENTIAL': 'X', 'XML SCHEMA COLLECTION': 'T', ASSEMBLY: 'X' };
  function parseGrant(verb) {
    return function (t) {
      this.i++; var n = { type: 'grant', verb: verb, perms: [], line: t.line }, w, k, a;
      if (verb === 'REVOKE' && this.words('GRANT', 'OPTION', 'FOR')) n.optionOnly = true;
      do {
        w = this.word(); while (!this.isOp(',') && !this.isKw('ON') && !this.isKw('TO') && !this.isKw('FROM') && !this.isOp('(')) w += ' ' + this.word();
        if (w === 'EXEC') w = 'EXECUTE'; if (/^CREATE PROC$/.test(w)) w = 'CREATE PROCEDURE'; if (w === 'ALL PRIVILEGES') w = 'ALL';
        n.perms.push({ perm: w, cols: this.isOp('(') ? this.parseNameList() : null });
      } while (this.acceptOp(','));
      if (this.acceptKw('ON')) {
        // класс::имя
        k = 0; while (!(this.isOp(':', k) && this.isOp(':', k + 1)) && k < 4 && (this.peek(k).type === 'id' || this.peek(k).type === 'kw')) k++;
        if (this.isOp(':', k) && this.isOp(':', k + 1)) { a = []; while (k-- > 0) a.push(this.word()); this.i += 2; n.cls = CLASSES[a.join(' ')]; n.clsName = a.join(' '); if (!n.cls) throw this.fail(this.toks[this.i - 3]); } else n.cls = 'O';
        n.on = n.cls === 'Z' ? null : this.peek().type === 'kw' && this.isKw('PUBLIC') ? { name: princ(this), parts: ['public'] } : this.parseObjectName();
        if (this.isOp('(')) n.cols = this.parseNameList();
      }
      if (!this.acceptKw('TO') && !(verb === 'REVOKE' && this.acceptKw('FROM'))) { var e = this.fail(); e.hintText = verb === 'REVOKE' ? 'Порядок частей: REVOKE право ON объект FROM пользователь;' : 'Порядок частей: ' + verb + ' право ON объект TO пользователь;'; throw e; }
      n.to = names(this);
      if (this.isKw('WITH') && this.isKw('GRANT', 1)) { this.i += 2; this.expectKw('OPTION'); n.option = true; }
      if (this.acceptKw('CASCADE')) n.cascade = true; if (this.acceptKw('AS')) n.as = this.name();
      return n;
    };
  }
  T.addStatement('GRANT', parseGrant('GRANT')); T.addStatement('DENY', parseGrant('DENY')); T.addStatement('REVOKE', parseGrant('REVOKE'));
  // Объект по имени из GRANT: { kind, schema, name, t }
  function securable(S, db, parts, line) {
    var sc = parts.length > 1 ? parts[parts.length - 2] || 'dbo' : T.defaultSchema(S), n = parts[parts.length - 1], O = T.objs(db), k = T.objKey(sc, n), tb = db.tables[T.tableKey(sc, n)], m = O.mods[k], r = tb ? { kind: 'table', x: tb } : m ? { kind: m.kind === 'func' && m.ftype !== 'scalar' ? 'view' : m.kind, x: m } : O.seqs[k] ? { kind: 'seq', x: O.seqs[k] } : O.syns[k] ? { kind: 'syn', x: O.syns[k] } : null;
    if (r) { r.schema = r.x.schema || 'dbo'; r.name = r.x.name; r.t = { cls: 'O', id: k, schema: r.schema, on: (low(r.schema) === 'dbo' ? '' : r.schema + '.') + r.name }; return r; }
    if (T.SYSVIEWS[low(sc)] && T.SYSVIEWS[low(sc)][low(n)] || T.SYSPROCS[low(n)]) return { kind: T.SYSPROCS[low(n)] ? 'proc' : 'view', schema: T.SYSPROCS[low(n)] && parts.length < 2 ? 'dbo' : sc, name: n, t: { cls: 'O', id: k, schema: sc }, sys: true };
    return null;
  }
  RUN.grant = function (st, S) { return T.atomic(S, function () { return grant(st, S); }); };
  function grant(st, S) {
    var srvLevel = !st.on && st.cls !== 'O' && (st.cls === 'Z' || st.perms.some(function (p) { return SRVCODES[p.perm] && !DBCODES[p.perm]; })), db, t, sb = null, list = [], by;
    if (srvLevel || st.cls === 'L' || st.cls === 'E') return grantServer(st, S);
    db = curDb(S);
    if (st.cls === 'O') {
      sb = securable(S, db, st.on.parts, st.line); if (!sb) throw notFound('объект', st.on.name, st.line, 'Такого объекта в базе ' + db.name + ' нет. Если это схема, напишите ON SCHEMA::' + st.on.name + ', если база — ON DATABASE::' + st.on.name + '.'); t = sb.t;
    } else if (st.cls === 'S') { if (!schemaRec(db, st.on.name) && !/^(sys|information_schema|guest)$/i.test(st.on.name)) throw E(15151, 'Не удалось найти схема "' + st.on.name + '", так как она не существует, либо отсутствует разрешение.', st.line); t = { cls: 'S', id: low(st.on.name) }; }
    else if (st.cls === 'P') { var pr = principal(db, st.on.name); if (!pr) throw notFound('пользователь', st.on.name, st.line); t = { cls: 'P', id: low(pr.name), role: pr.type === 'R' }; }
    else if (st.cls === 'X' || st.cls === 'T') t = { cls: 'X', id: low(st.on.name) };
    else { if (st.on && !same(st.on.name, db.name)) throw E(4610, 'Предоставлять или отменять разрешения можно только на объекты текущей базы данных.', st.line, 'Переключитесь: USE ' + st.on.name + ';'); t = { cls: 'D', id: '' }; }
    // какие права
    st.perms.forEach(function (p) {
      var ok = t.cls === 'O' ? (OBJP[sb.kind] || OBJP.table) : t.cls === 'S' ? SCHP : t.cls === 'D' ? DBP : ['IMPERSONATE', 'ALTER', 'CONTROL', 'VIEW DEFINITION', 'TAKE OWNERSHIP', 'REFERENCES', 'EXECUTE'], cols = p.cols || st.cols;
      if (p.perm === 'ALL') { (t.cls === 'O' ? { proc: ['EXECUTE'], func: ['EXECUTE', 'REFERENCES'] }[sb.kind] || ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'REFERENCES'] : ['CREATE DATABASE', 'CREATE DEFAULT', 'CREATE FUNCTION', 'CREATE PROCEDURE', 'CREATE RULE', 'CREATE TABLE', 'CREATE VIEW', 'BACKUP DATABASE', 'BACKUP LOG']).forEach(function (x) { list.push([x, null]); }); say(S, 'Разрешение ALL устарело и сохранено только для совместимости. Оно НЕ включает в себя все разрешения для сущности.'); return; }
      if (!CODES[p.perm] && !DBCODES[p.perm] && !SRVCODES[p.perm]) throw err(102, 'Неправильный синтаксис около конструкции "' + p.perm + '".', st.line);
      if (ok.indexOf(p.perm) < 0) throw E(t.cls === 'O' ? 4606 : 102, t.cls === 'O' ? 'Предоставленное или отмененное право ' + p.perm + ' несовместимо с объектом.' : 'Неправильный синтаксис около конструкции "' + p.perm + '".', st.line, t.cls === 'O' ? 'Для ' + sb.name + ' подходят права: ' + ok.join(', ') + '.' + (sb.kind === 'proc' ? ' Процедуру вызывают — ей нужно EXECUTE.' : '') : null);
      if (cols) { if (!/^(SELECT|UPDATE|REFERENCES|UNMASK)$/.test(p.perm)) throw E(1020, 'Вложенные сущности (столбцы или методы) нельзя указывать для разрешений ' + p.perm + '.', st.line, 'Права на отдельные столбцы бывают только у SELECT, UPDATE и REFERENCES.'); cols.forEach(function (c) { var cl = sb.kind === 'table' ? sb.x.columns : T.viewCols(sb.x, db, S); if (!has(cl, c)) throw E(207, 'Недопустимое имя столбца "' + c + '".', st.line); list.push([p.perm, first(cl, function (z) { return same(z.name, c); }).name]); }); } else list.push([p.perm, null]);
    });
    by = S.user ? S.user.name : 'dbo';
    list.forEach(function (x) { var tok = token(S, db); if (!tok.sys && !(canGrant(S, db, tok, x[0], t))) throw notFound({ O: 'объект', S: 'схема', D: 'база данных' }[t.cls] || 'объект', st.on ? st.on.name : db.name, st.line, 'Раздавать право может тот, у кого есть CONTROL на объект или само право WITH GRANT OPTION.'); });
    st.to.forEach(function (who) {
      var p = principal(db, who); if (!p) throw notFound('пользователь', who, st.line, findLogin(S, who) ? '«' + who + '» — имя входа, а в базе ' + db.name + ' нужен пользователь: CREATE USER ' + who + ' FOR LOGIN ' + who + ';' : 'Такого пользователя или роли в базе ' + db.name + ' нет: SELECT name FROM sys.database_principals;');
      if (p.type === 'R' && p.fixed && p.name !== 'public') throw E(4617, 'Невозможно предоставить, запретить или отменить разрешения для специальных ролей.', st.line, 'Права встроенных ролей (' + p.name + ') постоянные. Создайте свою роль: CREATE ROLE …;');
      if (/^(dbo|sys|information_schema)$/i.test(p.name) || (S.user && same(p.name, S.user.name))) throw E(4624, 'Невозможно предоставить, запретить или отменить разрешения для sa, dbo, владельца сущности, information_schema, sys или для самого себя.', st.line, 'dbo и так может всё.');
      if (st.cls === 'O' && same(ownerOf(db, t), p.name)) throw E(4624, 'Невозможно предоставить, запретить или отменить разрешения для sa, dbo, владельца сущности, information_schema, sys или для самого себя.', st.line);
      list.forEach(function (x) { setPerm(st, db, p.name, t, x[0], x[1], by); });
    });
    event(S, st.verb + '_DATABASE', st, db, st.on ? st.on.name : db.name);
  }
  function canGrant(S, db, tok, perm, t) {
    if (same(tok.user, 'dbo')) return true; if (!tok.user) return false; var roles = rolesOf(db, tok.user); if (roles.db_owner || roles.db_securityadmin || can(S, db, tok, 'CONTROL', t)) return true;
    var ok = false; eachGrant(db, function (g) { if (g.state === 'W' && roles[low(g.who)] && g.cls === t.cls && g.id === t.id && g.perm === perm) ok = true; }); return ok;
  }
  function setPerm(st, db, who, t, perm, col, by) {
    var s = sec(db), k = 'g:' + low(who) + '|' + t.cls + '|' + t.id + '|' + (col ? low(col) : '') + '|' + perm, old = s[k];
    if (st.verb === 'GRANT') { putKey(st.option ? 'W' : old && old.state === 'W' ? 'W' : 'G'); return; }
    if (old && old.state === 'W' && !st.cascade) throw E(4611, 'Чтобы отменить или запретить привилегии, которые можно предоставлять, укажите параметр CASCADE.', st.line, 'Право выдано WITH GRANT OPTION, и ' + who + ' мог передать его дальше. CASCADE отзовёт его и у тех, кому он его дал.');
    if (st.optionOnly) { if (old && old.state === 'W') putKey('G'); cascade(who); return; }
    if (st.verb === 'DENY') putKey('D'); else delete s[k]; if (st.cascade) cascade(who);
    // отзыв права на таблицу снимает и права на её столбцы
    if (!col && t.cls === 'O') keys(s).forEach(function (q) { var g = s[q]; if (q[0] === 'g' && g.col && same(g.who, who) && g.id === t.id && g.perm === perm && g.cls === 'O') delete s[q]; });
    function putKey(state) { s[k] = { who: who, cls: t.cls, id: t.id, col: col ? low(col) : null, colName: col, perm: perm, state: state, by: by, role: t.role, on: t.on }; }
    function cascade(from) { eachGrant(db, function (g, q) { if (g.cls === t.cls && g.id === t.id && g.perm === perm && same(g.by, from) && !same(g.who, from)) { delete s[q]; cascade(g.who); } }); }
  }
  function grantServer(st, S) {
    wr(S); var t = srv(S).t; if (!same(S.db.name, 'master')) throw E(4621, 'Разрешения на уровне сервера могут предоставляться только в том случае, если текущей базой данных является master.', st.line, 'Сначала: USE master;');
    needSrv(S, ['CONTROL SERVER'], st.line);
    st.to.forEach(function (who) {
      var p = anyServerPrincipal(S, who); if (!p) throw notFound('имя входа', who, st.line, 'Права сервера дают имени входа (login), а не пользователю базы.'); if (p.fixed && p.name !== 'public') throw E(4617, 'Невозможно предоставить, запретить или отменить разрешения для специальных ролей.', st.line); if (p.id === 1) throw E(4624, 'Невозможно предоставить, запретить или отменить разрешения для sa, dbo, владельца сущности, information_schema, sys или для самого себя.', st.line);
      st.perms.forEach(function (x) {
        var cls = st.cls === 'L' || st.cls === 'E' ? st.cls : 'Z', id = st.on && cls !== 'Z' ? low(st.on.name) : '', k = low(who) + '|' + cls + '|' + id + '|' + x.perm; if (cls === 'L' && !anyServerPrincipal(S, st.on.name)) throw notFound('имя входа', st.on.name, st.line);
        if (cls === 'Z' && !SRVCODES[x.perm]) throw err(102, 'Неправильный синтаксис около конструкции "' + x.perm + '".', st.line);
        if (st.verb === 'REVOKE') delete t.perms[k]; else t.perms[k] = { who: p.name, cls: cls, id: id, perm: x.perm, state: st.verb === 'DENY' ? 'D' : st.option ? 'W' : 'G', by: 'sa' };
      });
    });
  }
  // ALTER AUTHORIZATION ON [класс::]имя TO кому
  T.addDdl('AUTHORIZATION', { alter: function (t) {
    var n = { type: 'alterauth', line: t.line, cls: 'OBJECT' }; this.expectKw('ON'); if (this.isOp(':', 1) && this.isOp(':', 2)) { n.cls = this.word(); this.i += 2; } n.on = this.parseObjectName(); this.expectKw('TO'); if (this.words('SCHEMA', 'OWNER')) n.to = null; else n.to = princ(this); return n;
  } });
  run('alterauth', function (st, S) {
    var db = curDb(S), n = st.on.name, O = T.objs(db), sb, w;
    if (st.cls === 'DATABASE') { db = T.sysDb(S, n); if (!db) throw notFound('база данных', n, st.line); if (!findLogin(S, st.to)) throw notFound('имя входа', st.to, st.line); needSrv(S, 'CONTROL SERVER', st.line); w = wdb(S, db); T.objs(w).props.owner = findLogin(S, st.to).name; return; }
    if (st.to !== null && !principal(db, st.to)) throw notFound('пользователь', st.to, st.line); needDb(S, db, 'CONTROL', st.line);
    if (st.cls === 'SCHEMA') { if (!schemaRec(db, n)) throw notFound('схема', n, st.line); O.schemas[low(n)] = withProps(schemaRec(db, n), { owner: principal(db, st.to).name }); return; }
    if (st.cls === 'ROLE') { w = principal(db, n); if (!w || w.fixed) throw notFound('роль', n, st.line); sec(db)['p:' + low(n)] = withProps(w, { owner: principal(db, st.to).name }); return; }
    sb = securable(S, db, st.on.parts, st.line); if (!sb || sb.sys) throw notFound('объект', n, st.line); w = withProps(sb.x, { principal: st.to === null ? undefined : principal(db, st.to).name });
    if (sb.kind === 'table') db.tables[T.tableKey(sb.schema, sb.name)] = w; else if (O.mods[sb.t.id]) O.mods[sb.t.id] = w;
    eachGrant(db, function (g, k, s) { if (g.cls === 'O' && g.id === sb.t.id) delete s[k]; });   // смена владельца снимает явные права
  });
  // Удалённый объект уносит свои права; если на него ссылается политика строк — удалить нельзя
  RUN.drop = (function (base) {
    return function (st, S) {
      if (S.actx) try { return go(); } catch (e) { if (e.noAlter) throw E(3701, 'Не удалось удалить объект "' + (st.names[0] || {}).name + '", так как он не существует или отсутствует разрешение.', st.line, 'Нужно право ALTER на схему объекта или роль db_ddladmin.'); throw e; }
      return go();
      function go() {
        var list = st.names.map(function (o) { return T.objKey(o.parts.length > 1 ? o.parts[o.parts.length - 2] || 'dbo' : T.defaultSchema(S), o.name); }), db = S.db;
        if ((st.kind === 'table' || st.kind === 'func') && db.objs) policies(db).forEach(function (p) { p.preds.forEach(function (q) { list.forEach(function (k) { if (q.table === k || T.objKey(q.fn[0], q.fn[1]) === k) throw E(3729, 'Не удалось выполнить DROP ' + (st.kind === 'table' ? 'TABLE' : 'FUNCTION') + ' для "' + st.names[list.indexOf(k)].name + '", так как на него ссылается объект "' + p.name + '".', st.line, 'Сначала удалите политику безопасности: DROP SECURITY POLICY ' + p.name + ';'); }); }); });
        var r = base(st, S); if (st.kind !== 'schema' && S.db.objs) eachGrant(S.db, function (g, k, s) { if (g.cls === 'O' && list.indexOf(g.id) >= 0 && !securable(S, S.db, splitKey(g.id))) delete s[k]; }); return r;
      }
    };
  })(RUN.drop);
  RUN.altertable = (function (base) { return function (st, S) { try { return base(st, S); } catch (e) { if (e.noAlter) throw E(4902, 'Не удалось найти объект "' + st.name.name + '", так как он не существует, либо отсутствуют разрешения.', st.line, e.hintText); throw e; } }; })(RUN.altertable);
  // Проверка имён из EXECUTE AS и AUTHORIZATION в момент создания
  RUN.module = (function (base) {
    return function (st, S) {
      if (st.execAs && !/^(CALLER|OWNER|SELF)$/i.test(st.execAs) && !(principal(S.db, st.execAs) && principal(S.db, st.execAs).type !== 'R')) throw E(15151, 'Не удалось найти пользователь "' + st.execAs + '", так как он не существует, либо отсутствует разрешение.', st.line, 'В WITH EXECUTE AS указывают существующего пользователя базы или OWNER.');
      if (st.execAs === 'SELF') st = withProps(st, { execAs: 'SELF' }); return base(st, S);
    };
  })(RUN.module);
  // Триггер ON ALL SERVER хранится и выполняется в master, из какой бы базы его ни создали
  ['module', 'drop', 'switchtrigger'].forEach(function (k) {
    RUN[k] = (function (base) { return function (st, S) {
      if (st.ddl !== 'server') return base(st, S); var od = S.db; wr(S); needSrv(S, 'CONTROL SERVER', st.line); S.db = T.sysDb(S, 'master');
      try { return base(st, S); } finally { S.db = T.sysDb(S, od.name) || od; }
    }; })(RUN[k]);
  });
  RUN.createschema = (function (base) { return function (st, S) { if (st.owner && !principal(S.db, st.owner)) throw notFound('пользователь', st.owner, st.line, 'Владелец схемы должен быть пользователем или ролью этой базы.'); if (st.owner) st = withProps(st, { owner: principal(S.db, st.owner).name }); return base(st, S); }; })(RUN.createschema);

  /* ---------- Функции о правах ---------- */
  var F = T.sessionFn, INT = function () { return TY.int(); }, NAME = function () { return TY.str(128, true); }, TEXT = function () { return TY.str(4000, true); };
  function pid(db, name) { var p = principal(db, name); return p ? p.id : null; }
  function byPid(db, id) { return first(principals(db), function (p) { return p.id === id; }); }
  F('USER_NAME', 0, 1, NAME, function (S, a) { if (!a.length || a[0] === null) return a.length ? null : S.user ? S.user.name : 'dbo'; var p = byPid(S.db, a[0]); return p ? p.name : null; });
  F('USER_ID,DATABASE_PRINCIPAL_ID', 0, 1, INT, function (S, a) { return pid(S.db, a.length ? a[0] : S.user ? S.user.name : 'dbo'); });
  F('SUSER_SNAME', 0, 1, NAME, function (S, a) { if (!a.length) return T.loginName(S); var h = binHex(a[0]), l = h && first(vals(srv(S).t.logins), function (x) { return x.sid === h; }); return l ? l.name : null; });
  F('SUSER_NAME', 0, 1, NAME, function (S, a) { if (!a.length) return T.loginName(S); var l = first(vals(srv(S).t.logins).concat(vals(srv(S).t.roles)), function (x) { return x.id === a[0]; }); return l ? l.name : first(keys(SROLES), function (k) { return SROLES[k] === a[0]; }) || null; });
  F('SUSER_ID', 0, 1, INT, function (S, a) { var l = anyServerPrincipal(S, a.length ? a[0] : T.loginName(S)); return l ? l.id : null; });
  F('SUSER_SID', 0, 2, function () { return BINT(85); }, function (S, a) { var l = findLogin(S, a.length ? a[0] : T.loginName(S)); return l ? BIN(l.sid) : null; });
  F('ORIGINAL_LOGIN', 0, 0, NAME, function () { return ME; });
  F('IS_MEMBER', 1, 1, INT, function (S, a) { var t = token(S, S.db), r = principal(S.db, a[0]); if (!r || r.type !== 'R') return null; return r.name === 'public' || t.sys && r.name === 'db_owner' || !t.sys && t.user && rolesOf(S.db, t.user)[low(a[0])] ? 1 : 0; });
  F('IS_ROLEMEMBER', 1, 2, INT, function (S, a) { var t = token(S, S.db), who = a.length > 1 ? a[1] : t.user, r = principal(S.db, a[0]); if (!r || r.type !== 'R' || !principal(S.db, who)) return null; return rolesOf(S.db, who)[low(a[0])] ? 1 : 0; });
  F('IS_SRVROLEMEMBER', 1, 2, INT, function (S, a) { var who = a.length > 1 ? a[1] : token(S, S.db).login, r = anyServerPrincipal(S, a[0]); if (!r || r.type !== 'R') return null; if (!who || !findLogin(S, who)) return a.length > 1 ? null : 0; return srvRoles(S, who)[low(a[0])] ? 1 : 0; });
  F('HAS_DBACCESS', 1, 1, INT, function (S, a) { var d = T.sysDb(S, a[0]); return !d ? null : token(S, d).user ? 1 : 0; });
  // Что проверяют HAS_PERMS_BY_NAME и sys.fn_my_permissions: имя + класс → { db, t, list, cols }
  function target(S, name, cls) {
    var c = up(cls), d = S.db, parts = name === null ? [] : new T.Parser(String(name)).parseObjectName().parts, s;
    if (cls === null && name === null || c === 'SERVER') return { server: true, list: keys(SRVCODES) };
    if (c === 'DATABASE') { if (parts.length) d = T.sysDb(S, parts[0]); return d ? { db: d, t: { cls: 'D', id: '' }, list: DBP } : null; }
    if (c === 'OBJECT') { s = parts.length && securable(S, parts.length > 2 ? T.sysDb(S, parts[parts.length - 3]) : d, parts); return s ? { db: parts.length > 2 ? T.sysDb(S, parts[parts.length - 3]) : d, t: s.t, list: OBJP[s.kind] || OBJP.table, sb: s } : null; }
    if (c === 'SCHEMA') return parts.length && schemaRec(d, parts[0]) ? { db: d, t: { cls: 'S', id: low(parts[0]) }, list: SCHP } : null;
    if (c === 'USER' || c === 'ROLE') return parts.length && principal(d, parts[0]) ? { db: d, t: { cls: 'P', id: low(parts[0]), role: c === 'ROLE' }, list: ['IMPERSONATE', 'ALTER', 'CONTROL', 'VIEW DEFINITION', 'TAKE OWNERSHIP'] } : null;
    if (c === 'LOGIN') return parts.length && findLogin(S, parts[0]) ? { server: true, list: ['IMPERSONATE', 'ALTER', 'CONTROL', 'VIEW DEFINITION'], login: parts[0] } : null;
    return null;
  }
  function holds(S, x, perm, col) {
    if (x.server) { var l = token(S, S.db); return l.sys || srvCan(S, l.login, x.login ? ['ALTER ANY LOGIN'] : [perm]); }
    var tok = token(S, x.db); if (tok.sys || same(tok.user, 'dbo')) return true; if (!tok.user) return false; if (perm === 'CONNECT' && x.t.cls === 'D') return true;
    if (x.t.cls === 'O' && /^(SELECT|UPDATE|REFERENCES)$/.test(perm)) { var r = colRights(S, x.db, tok, perm, x.t); return col ? colOk(r, col) : r.all || r.any; }
    return can(S, x.db, tok, perm, x.t);
  }
  F('HAS_PERMS_BY_NAME', 3, 5, INT, function (S, a) {
    var x = target(S, a[0], a[1]), p = up(a[2]); if (p === 'EXEC') p = 'EXECUTE'; if (!x) return a[0] === null ? null : 0; if (p === 'ANY') return x.list.some(function (q) { return holds(S, x, q); }) ? 1 : 0;
    if (x.list.indexOf(p) < 0) return null; return holds(S, x, p, a.length > 3 && a[3] !== null ? a[3] : null) ? 1 : 0;
  });
  T.SYSTVF['sys.fn_my_permissions'] = { cols: 'entity_name, subentity_name, permission_name', rows: function (a, db, S) {
    var x = target(S, a[0], a[1]), o = []; if (!x) return o; var nm = x.server ? 'server' : x.t.cls === 'D' ? 'database' : String(a[0]);
    x.list.forEach(function (p) { if (!holds(S, x, p)) return; o.push([nm, '', p]); if (x.sb && x.sb.kind === 'table' && /^(SELECT|UPDATE|REFERENCES)$/.test(p)) x.sb.x.columns.forEach(function (c) { if (holds(S, x, p, c.name)) o.push([nm, c.name, p]); }); }); return o;
  } };
  T.SYSTVF['sys.fn_builtin_permissions'] = { cols: 'class_desc, permission_name, type, covering_permission_name, parent_class_desc, parent_covering_permission_name', rows: function (a) {
    var o = [], want = a[0] === null ? '' : up(a[0]);
    function put(c, l, codes, par) { if (!want || want === 'DEFAULT' || want === c) l.forEach(function (p) { o.push([c, p, codes[p] || CODES[p] || DBCODES[p] || '', p === 'CONTROL' || p === 'CONTROL SERVER' ? '' : c === 'SERVER' ? 'CONTROL SERVER' : 'CONTROL', par, par ? par === 'SERVER' ? 'CONTROL SERVER' : 'CONTROL' : '']); }); }
    put('DATABASE', DBP, {}, 'SERVER'); put('OBJECT', OBJP.table.concat('EXECUTE'), {}, 'SCHEMA'); put('SCHEMA', SCHP, {}, 'DATABASE'); put('USER', ['IMPERSONATE', 'ALTER', 'CONTROL', 'VIEW DEFINITION'], {}, 'DATABASE'); put('SERVER', keys(SRVCODES), SRVCODES, ''); return o;
  } };
  F('LOGINPROPERTY', 2, 2, TEXT, function (S, a) {
    var l = findLogin(S, a[0]), p = low(a[1]); if (!l) return null; if (l.type !== 'S' && !/^default/.test(p)) return null;
    return { isexpired: '0', islocked: '0', ismustchange: l.mustChange ? '1' : '0', badpasswordcount: '0', passwordlastsettime: T.fmtDateTime(l.pwdSet || l.created), defaultdatabase: l.db, defaultlanguage: l.lang, daysuntilexpiration: l.expire ? '42' : null, historylength: '0', passwordhashalgorithm: '2' }[p];
  });

  /* ---------- Служебные представления безопасности ---------- */
  var PTYPE = { S: 'SQL_', U: 'WINDOWS_', G: 'WINDOWS_', R: '', A: 'APPLICATION_ROLE', C: 'CERTIFICATE_MAPPED_', K: 'ASYMMETRIC_KEY_MAPPED_' };
  function ltype(l) { return l.type === 'R' ? 'SERVER_ROLE' : l.type === 'G' ? 'WINDOWS_GROUP' : PTYPE[l.type] + 'LOGIN'; }
  function utype(p) { return p.type === 'R' ? 'DATABASE_ROLE' : p.type === 'A' ? 'APPLICATION_ROLE' : p.type === 'G' ? 'WINDOWS_GROUP' : PTYPE[p.type] + 'USER'; }
  function serverList(S) { return vals(srv(S).t.logins).concat(keys(SROLES).map(function (n) { return { name: n, id: SROLES[n], type: 'R', fixed: n !== 'public', sid: pad(SROLES[n].toString(16), 2), created: Date.UTC(2009, 3, 13, 12, 59, 6) }; }), vals(srv(S).t.roles)).sort(function (a, b) { return a.id - b.id; }); }
  V('server_principals', 'name, principal_id i, sid, type c2, type_desc, is_disabled b, create_date d, modify_date d, default_database_name, default_language_name, credential_id i, owning_principal_id i, is_fixed_role b', function (db, S) {
    return serverList(S).filter(function (l) { return !S.actx || holds(S, { server: true, list: [] }, 'VIEW ANY DEFINITION') || l.fixed || l.id < 11 || same(l.name, T.loginName(S)); }).map(function (l) { return [l.name, l.id, BIN(l.sid || hexOf('srole:' + l.name, 4)), l.type, ltype(l), yes(l.disabled), l.created, l.modified || l.created, l.type === 'R' ? null : l.db, l.type === 'R' ? null : l.lang, null, l.type === 'R' ? 1 : null, yes(l.fixed)]; });
  }, 'sid');
  V('sql_logins', 'name, principal_id i, sid, type c2, type_desc, is_disabled b, create_date d, modify_date d, default_database_name, default_language_name, is_policy_checked b, is_expiration_checked b, password_hash', function (db, S) {
    return serverList(S).filter(function (l) { return l.type === 'S'; }).map(function (l) { return [l.name, l.id, BIN(l.sid), 'S', 'SQL_LOGIN', yes(l.disabled), l.created, l.modified, l.db, l.lang, yes(l.policy), yes(l.expire), S.actx && !token(S, db).sys ? null : l.pwdHash || BIN('0200' + hexOf('hash:' + l.name + ':' + (l.pwd || 0), 24))]; });
  }, 'sid password_hash');
  T.SYSVIEWS.sys.login_token = { name: 'login_token', cols: T.viewColumns('principal_id i, name, type, usage'), rows: function (db, S) { var o = [], r = srvRoles(S, token(S, db).login || ME); serverList(S).forEach(function (l) { if (r[low(l.name)]) o.push([l.id, l.name, ltype(l).replace('_', ' '), 'GRANT OR DENY']); }); return o; } };
  T.SYSVIEWS.sys.user_token = { name: 'user_token', cols: T.viewColumns('principal_id i, name, type, usage'), rows: function (db, S) { var t = token(S, db), r = t.user ? rolesOf(db, t.user) : {}; return principals(db).filter(function (p) { return r[low(p.name)]; }).map(function (p) { return [p.id, p.name, p.type === 'R' ? 'ROLE' : 'SQL USER', 'GRANT OR DENY']; }); } };
  V('server_role_members', 'role_principal_id i, member_principal_id i', function (db, S) { return vals(srv(S).t.members).map(function (m) { return [anyServerPrincipal(S, m.role).id, (anyServerPrincipal(S, m.member) || {}).id]; }); });
  V('server_permissions', 'class t, class_desc, major_id i, minor_id i, grantee_principal_id i, grantor_principal_id i, type v10, permission_name, state c2, state_desc', function (db, S) {
    var t = srv(S).t, o = [], ST = { G: 'GRANT', D: 'DENY', W: 'GRANT_WITH_GRANT_OPTION' };
    o.push([100, 'SERVER', 0, 0, 2, 1, 'VWDB', 'VIEW ANY DATABASE', 'G', 'GRANT']); vals(t.logins).forEach(function (l) { if (!t.perms[low(l.name) + '|Z||CONNECT SQL']) o.push([100, 'SERVER', 0, 0, l.id, 1, 'COSQ', 'CONNECT SQL', 'G', 'GRANT']); });
    vals(t.perms).forEach(function (g) { var w = anyServerPrincipal(S, g.who), m = g.cls === 'L' ? anyServerPrincipal(S, g.id) : null; o.push([g.cls === 'L' ? 101 : g.cls === 'E' ? 105 : 100, g.cls === 'L' ? 'SERVER_PRINCIPAL' : g.cls === 'E' ? 'ENDPOINT' : 'SERVER', m ? m.id : 0, 0, w ? w.id : null, 1, SRVCODES[g.perm] || CODES[g.perm] || '', g.perm, g.state, ST[g.state]]); }); return o;
  });
  V('database_principals', 'name, principal_id i, type c2, type_desc, default_schema_name, create_date d, modify_date d, owning_principal_id i, sid, is_fixed_role b, authentication_type i, authentication_type_desc', function (db, S) {
    return principals(db).filter(function (p) { return !S.actx || p.fixed || same(p.name, S.user && S.user.name) || (token(S, db).user && can(S, db, token(S, db), 'VIEW DEFINITION', { cls: 'P', id: low(p.name) })); }).map(function (p) {
      var a = p.type === 'R' || p.type === 'A' ? 0 : p.auth === 2 ? 2 : p.name === 'dbo' ? 1 : p.type === 'U' || p.type === 'G' ? 3 : p.login ? 1 : 0;
      return [p.name, p.id, p.type, utype(p), p.type === 'R' ? null : p.schema || null, p.created || Date.UTC(2003, 3, 8, 9, 10, 42), p.modified || p.created || Date.UTC(2009, 3, 13, 12, 59, 11), p.type === 'R' ? pid(db, p.owner || 'dbo') : null, BIN(p.name === 'dbo' ? (findLogin(S, dbOwner(db)) || { sid: '01' }).sid : p.sid || (p.name === 'guest' ? '00' : null)), yes(p.type === 'R' && p.fixed && p.name !== 'public'), a, ['NONE', 'INSTANCE', 'DATABASE', 'WINDOWS'][a]];
    });
  }, 'sid');
  V('database_role_members', 'role_principal_id i, member_principal_id i', function (db) { return [[16384, 1]].concat(members(db).map(function (m) { return [pid(db, m.role), pid(db, m.member)]; })); });
  function objectIdOf(db, id) { var k = splitKey(id), key = T.tableKey(k[0], k[1]), o = T.objs(db); return db.tables[key] ? T.tableId(db, key) : o.mods[id] ? o.mods[id].id : o.seqs[id] ? o.seqs[id].id : o.syns[id] ? o.syns[id].id : T.nameId(k[1]); }
  V('database_permissions', 'class t, class_desc, major_id i, minor_id i, grantee_principal_id i, grantor_principal_id i, type v10, permission_name, state c2, state_desc', function (db) {
    var o = [[0, 'DATABASE', 0, 0, 1, 1, 'CO', 'CONNECT', 'G', 'GRANT']], ST = { G: 'GRANT', D: 'DENY', W: 'GRANT_WITH_GRANT_OPTION' };
    eachGrant(db, function (g) {
      var c = { O: [1, 'OBJECT_OR_COLUMN'], S: [3, 'SCHEMA'], D: [0, 'DATABASE'], P: [4, 'DATABASE_PRINCIPAL'], X: [25, 'CERTIFICATE'] }[g.cls], tb = g.cls === 'O' && db.tables[T.tableKey.apply(null, splitKey(g.id))];
      o.push([c[0], c[1], g.cls === 'O' ? objectIdOf(db, g.id) : g.cls === 'S' ? T.schemaId(db, g.id) : g.cls === 'P' ? pid(db, g.id) : 0, g.col && tb ? T.colIndex(tb, g.col) + 1 : 0, pid(db, g.who), pid(db, g.by) || 1, CODES[g.perm] || DBCODES[g.perm] || '', g.perm, g.state, ST[g.state]]);
    }); return o;
  });
  V('server_triggers', 'name, object_id i, parent_class t, parent_class_desc, parent_id i, type c2, type_desc, create_date d, modify_date d, is_ms_shipped b, is_disabled b, is_instead_of_trigger b', function (db, S) { var o = []; keys(S.dbs).forEach(function (k) { var d = S.dbs[k]; if (d.objs) T.sysMods(d, 'trigger').forEach(function (m) { if (m.ddl === 'server') o.push([m.name, m.id, 100, 'SERVER', 0, 'TR', 'SQL_TRIGGER', m.created, m.modified || m.created, 0, yes(m.disabled), 0]); }); }); return o; });
  V('masked_columns', 'object_id i, name, column_id i, is_masked b, masking_function', function (db) { var o = []; T.sysTables(db).forEach(function (x) { x.t.columns.forEach(function (c, i) { if (c.mask) o.push([x.id, c.name, i + 1, 1, c.mask]); }); }); return o; });
  // Каталог показывает только то, к чему есть хоть какое-то право
  function visible(S, db) {
    var tok = token(S, db), memo = {}; if (tok.sys || same(tok.user, 'dbo')) return null;
    return function (schema, name) {
      var k = T.objKey(schema, name); if (memo[k] !== undefined) return memo[k]; var t = { cls: 'O', id: k, schema: schema }, ok = false;
      if (tok.user) { ok = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'EXECUTE', 'REFERENCES', 'ALTER', 'CONTROL', 'VIEW DEFINITION'].some(function (p) { return can(S, db, tok, p, t); }); if (!ok) { var r = rolesOf(db, tok.user); eachGrant(db, function (g) { if (g.cls === 'O' && g.id === k && g.state !== 'D' && r[low(g.who)]) ok = true; }); } }
      return (memo[k] = ok);
    };
  }
  function filterView(schema, name, f) { var v = T.SYSVIEWS[schema][name], base = v.rows; v.rows = function (db, S) { var rows = base(db, S); if (!S || !S.actx) return rows; var see = visible(S, db); return see ? f(rows, see, db, S) : rows; }; }
  ['tables', 'views', 'procedures', 'objects'].forEach(function (n) { filterView('sys', n, function (rows, see, db) { var sc = {}; vals(T.objs(db).schemas).forEach(function (s) { sc[s.id] = s.name; }); var par = {}; if (n === 'objects') rows.forEach(function (r) { par[r[1]] = r; }); return rows.filter(function (r) { var p = n === 'objects' && r[3] && par[r[3]] || r; return see(sc[p[2]] || 'dbo', p[0]); }); }); });
  ['tables', 'columns', 'views'].forEach(function (n) { filterView('information_schema', n, function (rows, see) { return rows.filter(function (r) { return see(r[1], r[2]); }); }); });
  ['columns', 'indexes', 'sql_modules'].forEach(function (n) { filterView('sys', n, function (rows, see, db, S) { var ids = {}; T.SYSVIEWS.sys.objects.rows(db, S).forEach(function (r) { ids[r[1]] = r; }); return rows.filter(function (r) { return ids[r[0]]; }).map(function (r) { if (n !== 'sql_modules') return r; var o = ids[r[0]], m = first(T.sysMods(db), function (x) { return x.id === o[1]; }); if (can(S, db, token(S, db), 'VIEW DEFINITION', { cls: 'O', id: T.objKey(m.schema, m.name), schema: m.schema })) return r; r = r.slice(); r[1] = null; return r; }); }); });
  T.SYSVIEWS.sys.all_objects = T.SYSVIEWS.sys.objects; T.SYSVIEWS.sys.all_columns = T.SYSVIEWS.sys.columns;

  /* ---------- Старые процедуры безопасности ---------- */
  function proc(names, fn) { names.split(',').forEach(function (n) { T.addProc(n, fn); }); }
  // Таблица результата процедуры: 'имя тип, …'; «~» в имени — пробел
  function out(S, cols, rows) { var c = T.viewColumns(cols); c.forEach(function (x) { x.name = x.name.replace(/~/g, ' '); }); T.putResult(S, c, rows); S.rowcount = rows.length; }
  function arg(a, n, i, d) { var v = a.get(n, i); return v === undefined || v === null ? d : v; }
  function inTx(S, f) { return T.atomic(S, f); }
  proc('sp_addrolemember', function (S, a, line) { return inTx(S, function () { addMember(S, curDb(S), arg(a, '@rolename', 0), arg(a, '@membername', 1), line); }); });
  proc('sp_droprolemember', function (S, a, line) { return inTx(S, function () { delMember(S, curDb(S), arg(a, '@rolename', 0), arg(a, '@membername', 1), line); }); });
  proc('sp_addsrvrolemember', function (S, a, line) { return inTx(S, function () { wr(S); srvMember(S, arg(a, '@rolename', 1), arg(a, '@loginame', 0), true, line); }); });
  proc('sp_dropsrvrolemember', function (S, a, line) { return inTx(S, function () { wr(S); srvMember(S, arg(a, '@rolename', 1), arg(a, '@loginame', 0), false, line); }); });
  proc('sp_addlogin', function (S, a, line) { RUN.createlogin({ name: arg(a, '@loginame', 0), opts: { PASSWORD: arg(a, '@passwd', 1, ''), CHECK_POLICY: 'OFF', DEFAULT_DATABASE: arg(a, '@defdb', 2) }, line: line }, S); });
  proc('sp_droplogin', function (S, a, line) { RUN.droplogin({ name: arg(a, '@loginame', 0), line: line }, S); });
  proc('sp_password', function (S, a, line) { RUN.alterlogin({ name: arg(a, '@loginame', 2, T.loginName(S)), opts: { PASSWORD: arg(a, '@new', 1, ''), CHECK_POLICY: 'OFF' }, line: line }, S); });
  proc('sp_grantlogin', function (S, a, line) { RUN.createlogin({ name: arg(a, '@loginame', 0), from: 'WINDOWS', line: line }, S); });
  proc('sp_adduser,sp_grantdbaccess', function (S, a, line) { RUN.createuser({ name: arg(a, '@name_in_db', 1, arg(a, '@loginame', 0)), login: arg(a, '@loginame', 0), line: line }, S); });
  proc('sp_dropuser,sp_revokedbaccess', function (S, a, line) { RUN.dropuser({ name: arg(a, '@name_in_db', 0), line: line }, S); });
  proc('sp_addrole', function (S, a, line) { RUN.createrole({ name: arg(a, '@rolename', 0), owner: arg(a, '@ownername', 1), line: line }, S); });
  proc('sp_droprole', function (S, a, line) { RUN.droprole({ name: arg(a, '@rolename', 0), line: line }, S); });
  proc('sp_changedbowner', function (S, a, line) { RUN.alterauth({ cls: 'DATABASE', on: { name: S.db.name }, to: arg(a, '@loginame', 0), line: line }, S); });
  proc('sp_change_users_login', function (S, a, line) {
    var act = low(arg(a, '@Action', 0)), db = S.db, l = principals(db).filter(function (p) { return p.type === 'S' && !p.fixed && p.login && !first(vals(srv(S).t.logins), function (x) { return x.sid === p.sid; }); });
    if (act === 'report') { out(S, 'UserName, UserSID', l.map(function (p) { return [p.name, '0x' + p.sid]; })); return; }
    RUN.alteruser({ name: arg(a, '@UserNamePattern', 1), opts: { LOGIN: act === 'auto_fix' ? arg(a, '@UserNamePattern', 1) : arg(a, '@LoginName', 2) }, line: line }, S);
  });
  proc('sp_helpuser', function (S, a, line) {
    var n = arg(a, '@name_in_db', 0), db = S.db, p = n && principal(db, n); if (n && !p) throw E(15198, 'Указанное имя (' + n + ') не является пользователем, ролью или псевдонимом имени входа.', line);
    if (p && p.type === 'R') { out(S, 'Role_name, Role_id i, Users_in_role, Userid i', members(db).filter(function (m) { return same(m.role, p.name); }).map(function (m) { return [p.name, p.id, m.member, pid(db, m.member)]; })); return; }
    var o = []; principals(db).forEach(function (u) { if (u.type === 'R' || u.type === 'A' || (p && u !== p && !same(u.name, p.name))) return; var r = members(db).filter(function (m) { return same(m.member, u.name); }).map(function (m) { return m.role; }); if (u.name === 'dbo') r = ['db_owner']; (r.length ? r : ['public']).forEach(function (x) { o.push([u.name, x, u.login || null, u.login && findLogin(S, u.login) ? findLogin(S, u.login).db : null, u.schema, u.id, u.sid ? '0x' + u.sid : null]); }); });
    out(S, 'UserName, RoleName, LoginName, DefDBName, DefSchemaName, UserID i, SID', o);
  });
  proc('sp_helprole', function (S, a, line) { var n = arg(a, '@rolename', 0), l = principals(S.db).filter(function (p) { return p.type === 'R' && (!n || same(p.name, n)); }); if (n && !l.length) throw E(15409, '"' + n + '" не является ролью.', line); out(S, 'RoleName, RoleId i, IsAppRole i', l.map(function (p) { return [p.name, p.id, 0]; })); });
  proc('sp_helprolemember', function (S, a) { var n = arg(a, '@rolename', 0), l = [{ role: 'db_owner', member: 'dbo' }].concat(members(S.db)); out(S, 'DbRole, MemberName, MemberSID', l.filter(function (m) { return !n || same(m.role, n); }).map(function (m) { return [m.role, m.member, '0x' + (principal(S.db, m.member).sid || '01')]; })); });
  proc('sp_helplogins', function (S, a, line) {
    var n = arg(a, '@LoginNamePattern', 0), l = vals(srv(S).t.logins).filter(function (x) { return !n || same(x.name, n); }), o = []; if (n && !l.length) throw E(15007, '"' + n + '" не является допустимым именем входа, или отсутствуют разрешения.', line);
    out(S, 'LoginName, SID, DefDBName, DefLangName, AUser, ARemote', l.map(function (x) { return [x.name, '0x' + x.sid, x.db, x.lang, userDbs(S, x).length ? 'yes' : 'NO', 'no']; }));
    l.forEach(function (x) { userDbs(S, x).forEach(function (u) { o.push([x.name, u.db.name, u.name, 'User']); members(u.db).forEach(function (m) { if (same(m.member, u.name)) o.push([x.name, u.db.name, m.role, 'MemberOf']); }); }); }); out(S, 'LoginName, DBName, UserName, UserOrAlias', o);
  });
  function userDbs(S, l) { var o = []; keys(S.dbs).forEach(function (k) { var d = S.dbs[k]; if (!d.objs) return; if (same(dbOwner(d), l.name)) o.push({ db: d, name: 'dbo' }); principals(d).forEach(function (p) { if (!p.fixed && p.sid === l.sid && p.type !== 'R') o.push({ db: d, name: p.name }); }); }); return o; }
  proc('sp_helpsrvrolemember', function (S, a, line) { var n = arg(a, '@srvrolename', 0); if (n && !(anyServerPrincipal(S, n) || {}).id) throw E(15412, '"' + n + '" не является известной предопределенной ролью.', line); out(S, 'ServerRole, MemberName, MemberSID', vals(srv(S).t.members).filter(function (m) { return !n || same(m.role, n); }).map(function (m) { return [m.role, m.member, '0x' + (anyServerPrincipal(S, m.member).sid || '')]; })); });
  proc('sp_helpsrvrole', function (S) { out(S, 'ServerRole, Description', [['sysadmin', 'System Administrators'], ['securityadmin', 'Security Administrators'], ['serveradmin', 'Server Administrators'], ['setupadmin', 'Setup Administrators'], ['processadmin', 'Process Administrators'], ['diskadmin', 'Disk Administrators'], ['dbcreator', 'Database Creators'], ['bulkadmin', 'Bulk Insert Administrators']]); });
  proc('sp_helpdbfixedrole', function (S) { out(S, 'DbFixedRole, Description', [['db_owner', 'DB Owners'], ['db_accessadmin', 'DB Access Administrators'], ['db_securityadmin', 'DB Security Administrators'], ['db_ddladmin', 'DB DDL Administrators'], ['db_backupoperator', 'DB Backup Operator'], ['db_datareader', 'DB Data Reader'], ['db_datawriter', 'DB Data Writer'], ['db_denydatareader', 'DB Deny Data Reader'], ['db_denydatawriter', 'DB Deny Data Writer']]); });
  proc('sp_helprotect', function (S, a) {
    var n = arg(a, '@name', 0), who = arg(a, '@username', 1), o = [];
    eachGrant(S.db, function (g) { var k = g.cls === 'O' ? splitKey(g.id) : null, sb = k && securable(S, S.db, k); if ((n && !(sb && same(sb.name, String(n).split('.').pop()))) || (who && !same(g.who, who)) || (g.cls !== 'O' && g.cls !== 'D')) return; o.push([sb ? sb.schema : '.', sb ? sb.name : '.', g.who, g.by, { G: 'Grant', D: 'Deny', W: 'Grant_WGO' }[g.state], g.perm.replace(/(\w)(\w*)/g, function (m, x, y) { return x + low(y); }), g.colName || (sb && sb.kind === 'table' ? '(All+New)' : '.')]); });
    out(S, 'Owner, Object, Grantee, Grantor, ProtectType, Action, Column', o);
  });

  /* ---------- Безопасность строк: SECURITY POLICY ---------- */
  function policies(db) { var s = sec(db), l = [], k; for (k in s) if (k[0] === 'x' && k[1] === ':') l.push(s[k]); return l; }
  function parsePred(p) {
    var a = { act: p.word() }; if (['ADD', 'ALTER', 'DROP'].indexOf(a.act) < 0) throw p.fail(p.toks[p.i - 1]);
    a.kind = p.acceptWord('BLOCK') ? 'BLOCK' : (p.acceptWord('FILTER'), 'FILTER'); p.expectWord('PREDICATE');
    if (a.act !== 'DROP') { var f = p.parseObjectName(); a.fn = f.parts; p.expectOp('('); a.args = []; var s = p.i; if (!p.isOp(')')) do { a.args.push(p.parseExpr()); } while (p.acceptOp(',')); a.text = f.parts.map(function (x) { return '[' + x + ']'; }).join('.') + '(' + p.src2(s) + ')'; p.expectOp(')'); }
    p.expectKw('ON'); a.table = p.parseObjectName(); if (p.isWord('AFTER') || p.isWord('BEFORE')) a.op = p.word() + ' ' + p.word(); return a;
  }
  function parsePolicy(p) { var n = { name: p.parseObjectName(), acts: [] }; while (p.isKw('ADD') || p.isKw('ALTER') || p.isKw('DROP')) { n.acts.push(parsePred(p)); p.acceptOp(','); } if (p.acceptKw('WITH')) n.opts = options(p, true); p.words('NOT', 'FOR', 'REPLICATION'); return n; }
  ddl('SECURITY', {
    create: function () { this.expectWord('POLICY'); return parsePolicy(this); }, alter: function () { this.expectWord('POLICY'); return parsePolicy(this); }, drop: function () { this.expectWord('POLICY'); return { ifExists: this.ifExists(), name: this.parseObjectName() }; }
  }, {
    create: function (st, S) { policy(st, S, true); }, alter: function (st, S) { policy(st, S, false); },
    drop: function (st, S) { var db = curDb(S), sc = st.name.parts.length > 1 ? st.name.parts[0] : 'dbo', k = 'x:' + T.objKey(sc, st.name.name); if (!sec(db)[k]) { if (st.ifExists) return; throw E(3701, 'Не удалось удалить политику безопасности "' + st.name.name + '", так как она не существует или отсутствует разрешение.', st.line); } delete sec(db)[k]; }
  });
  function policy(st, S, create) {
    var db = curDb(S), parts = st.name.parts, sc = parts.length > 1 ? parts[parts.length - 2] : 'dbo', k = 'x:' + T.objKey(sc, st.name.name), old = sec(db)[k], p, on;
    needDb(S, db, 'ALTER ANY SECURITY POLICY', st.line); if (!schemaRec(db, sc)) throw E(2760, 'Указанное имя схемы "' + sc + '" не существует, либо у вас нет разрешения на его использование.', st.line);
    if (create && old) throw E(2714, 'В базе данных уже существует объект с именем "' + st.name.name + '".', st.line); if (!create && !old) throw notFound('объект', st.name.name, st.line);
    if (create && !st.acts.length) throw err(102, 'Политике нужен хотя бы один предикат: ADD FILTER PREDICATE схема.функция(столбец) ON схема.таблица.', st.line);
    p = create ? { name: st.name.name, schema: sc, id: T.newId(db), preds: [], on: true, binding: true, created: S.now } : copy(old); p.modified = S.now; p.preds = p.preds.slice();
    st.acts.forEach(function (a) {
      var ts = securable(S, db, a.table.parts, st.line), f, same1; if (!ts || ts.kind !== 'table') throw E(33268, 'Не удалось найти объект "' + a.table.parts.join('.') + '", так как он не существует, либо отсутствуют разрешения.', st.line);
      same1 = function (q) { return q.table === ts.t.id && q.kind === a.kind && (q.op || '') === (a.op || ''); };
      if (a.act === 'DROP') { if (!p.preds.some(same1)) throw E(33261, 'Политика безопасности "' + p.name + '" не содержит предиката для таблицы "' + a.table.name + '".', st.line); p.preds = p.preds.filter(function (q) { return !same1(q); }); return; }
      f = T.findMod(S, a.fn, 'func', st.line); if (!f || a.fn.length < 2) throw E(33268, 'Не удалось найти объект "' + a.fn.join('.') + '", так как он не существует, либо отсутствуют разрешения.', st.line, 'Предикат — это встроенная табличная функция: CREATE FUNCTION схема.имя (@x …) RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS ok WHERE …; Имя пишут вместе со схемой.');
      if (f.m.ftype !== 'inline') throw E(33513, 'Не удалось привязать предикат безопасности к объекту "' + a.table.name + '", так как функция предиката не является встроенной функцией с табличным значением.', st.line, 'Функция должна возвращать TABLE одним запросом RETURN SELECT …');
      if (!f.m.schemabinding) throw E(4513, 'Не удалось привязать к схеме политику безопасности "' + p.name + '". Объект "' + a.fn.join('.') + '" не привязан к схеме.', st.line, 'Добавьте в функцию WITH SCHEMABINDING.');
      var q = { kind: a.kind, op: a.op || null, fn: a.fn, args: a.args, text: '(' + a.text + ')', table: ts.t.id, id: 1 };
      a.args.forEach(function (e) { X.val(e, T.tableCtx(S, ts.x)); }); if (a.args.length !== f.m.params.length) throw E(a.args.length > f.m.params.length ? 8144 : 313, 'Для процедуры или функции ' + a.fn.join('.') + (a.args.length > f.m.params.length ? ' указано слишком много аргументов.' : ' предоставлено недостаточно аргументов.'), st.line);
      if (a.act === 'ALTER') { if (!p.preds.some(same1)) throw E(33261, 'Политика безопасности "' + p.name + '" не содержит предиката для таблицы "' + a.table.name + '".', st.line); p.preds = p.preds.map(function (x) { return same1(x) ? withProps(q, { id: x.id }) : x; }); return; }
      if (p.preds.some(same1)) throw E(33262, 'Предикат для той же операции уже определен для таблицы "' + a.table.name + '" в политике безопасности "' + p.name + '".', st.line);
      q.id = p.preds.reduce(function (m, x) { return Math.max(m, x.id); }, 0) + 1; p.preds.push(q);
    });
    if (st.opts && st.opts.get('STATE')) p.on = st.opts.on('STATE'); if (st.opts && st.opts.get('SCHEMABINDING')) p.binding = st.opts.on('SCHEMABINDING');
    if (p.on) { on = first(policies(db), function (x) { return x !== old && x.on && x.preds.some(function (q) { return p.preds.some(function (z) { return z.table === q.table; }); }); }); if (on) throw E(33264, 'Не удалось включить политику безопасности "' + p.name + '": на таблицу "' + splitKey(p.preds[0].table)[1] + '" уже ссылается включенная политика "' + on.name + '".', st.line); }
    sec(db)[k] = p;
  }
  // Предикат как функция «строка → видно?». Выполняется от имени читающего, но права на саму функцию ему не нужны
  function rowTest(S, ob, t, q) {
    var od = S.db; S.db = ob.db; S.rls = (S.rls || 0) + 1;
    try { var C = T.tableCtx(S, t), a = q.args.map(function (e) { return X.val(e, C); }), f = T.userTvf({ type: 'tvf', parts: q.fn, name: q.fn[q.fn.length - 1] }, a, 'p', S); } finally { S.db = od; S.rls--; }
    return function (r) { var o2 = S.db; S.db = ob.db; S.rls++; try { return f.run({ row: r, parent: null }).length > 0; } finally { S.db = o2; S.rls--; } };
  }
  function predsFor(S, ob, t, kind) { var l = [], id = T.objKey(t.schema, t.name); policies(ob.db).forEach(function (p) { if (p.on) p.preds.forEach(function (q) { if (q.table === id && q.kind === kind) l.push(q); }); }); return l; }
  T.maskRows = function (S, ob, rows) {
    if (ob.kind !== 'base' || S.rls || !ob.db.objs) return rows; var l = predsFor(S, ob, ob.table, 'FILTER'); if (!l.length) return rows;
    var tests = l.map(function (q) { return rowTest(S, ob, ob.table, q); }), r = [], ids = [];
    rows.forEach(function (x, i) { if (tests.every(function (f) { return f(x); })) { r.push(x); ids.push(i); } }); r.ids = ids; return r;
  };
  T.blockRows = function (S, ob, t, ch, line) {
    if (S.rls) return; var l = predsFor(S, ob, t, 'BLOCK'); if (!l.length) return; var nw = [], old = [], gone = [];
    if (ch.upd) ch.upd.forEach(function (r, i) { nw.push(r); old.push(t.rows[i]); }); if (ch.del) ch.del.forEach(function (i) { gone.push(t.rows[i]); });
    l.forEach(function (q) {
      var f = null; function chk(op, rows) { if (q.op && q.op !== op) return; rows.forEach(function (r) { f = f || rowTest(S, ob, t, q); if (!f(r)) throw E(33504, 'Попытка выполнить операцию завершилась неудачей, так как целевой объект "' + ob.db.name + '.' + T.fullName(t) + '" имеет предикат блокировки, который конфликтует с этой операцией. Если операция выполняется над представлением, предикат блокировки может применяться к базовой таблице. Измените операцию так, чтобы она касалась только строк, разрешенных предикатом блокировки.', line, 'Политика безопасности не даёт записать строку, которую вам не положено видеть.'); }); }
      chk('AFTER INSERT', ch.ins || []); chk('AFTER UPDATE', nw); chk('BEFORE UPDATE', old); chk('BEFORE DELETE', gone);
    });
  };
  V('security_policies', 'name, object_id i, principal_id i, schema_id i, parent_object_id i, type c2, type_desc, create_date d, modify_date d, is_ms_shipped b, is_enabled b, is_not_for_replication b, is_schema_bound b', function (db) { return policies(db).map(function (p) { return [p.name, p.id, null, T.schemaId(db, p.schema), 0, 'SP', 'SECURITY_POLICY', p.created, p.modified, 0, yes(p.on), 0, yes(p.binding)]; }); });
  V('security_predicates', 'object_id i, security_predicate_id i, target_object_id i, predicate_definition m, predicate_type i, predicate_type_desc, operation i, operation_desc', function (db) { var o = [], OP = { 'AFTER INSERT': 1, 'AFTER UPDATE': 2, 'BEFORE UPDATE': 3, 'BEFORE DELETE': 4 }; policies(db).forEach(function (p) { p.preds.forEach(function (q) { o.push([p.id, q.id, objectIdOf(db, q.table), q.text, q.kind === 'BLOCK' ? 1 : 0, q.kind, q.op ? OP[q.op] : null, q.op]); }); }); return o; });

  /* ---------- Маскирование данных ----------
     Маска — свойство типа столбца (type.mask): она проходит через подзапросы, CTE и представления и применяется к готовому результату.
     Поэтому WHERE и JOIN работают с настоящими значениями — как в SQL Server */
  T.guardCols = function (S, ob, node, cols) {
    if (!S.actx || S.rls || ob.kind !== 'base') return; var t = ob.table, tok = token(S, ob.db), x, r, chain; if (tok.sys || same(tok.user, 'dbo')) return; x = objT(ob); chain = chained(S, ob.db, x);
    if (!chain) { // право читать столбцы
      r = colRights(S, ob.db, tok, 'SELECT', x);
      cols.forEach(function (c) { if (!colOk(r, c.name)) c.guard = function (line) { throw r.any || r.all ? deniedCol('SELECT', c.name, t.name, ob.db, x.schema, line) : denied('SELECT', t.name, ob.db, x.schema, line); }; });
    }
    if (t.columns.some(function (c) { return c.mask; })) {
      r = colRights(S, ob.db, tok, 'UNMASK', x);
      t.columns.forEach(function (c, i) { if (c.mask && !colOk(r, c.name)) { cols[i].type = copy(cols[i].type); cols[i].type.mask = maskOf(c.mask); } });
    }
  };
  function maskOf(text) { // 'partial(2,"XXX",1)' → { fn: 'partial', a: [2, 'XXX', 1] }
    var m = /^\s*(\w+)\s*\((.*)\)\s*$/.exec(text), a = []; if (!m) return { fn: 'default', a: a };
    m[2].replace(/\s*"((?:[^"]|"")*)"\s*|([^,]+)/g, function (z, q, w) { a.push(q !== undefined ? q.replace(/""/g, '"') : w.trim()); return ''; }); return { fn: low(m[1]), a: a };
  }
  function masked(v, t, m) {
    if (v === null || v === undefined) return v; var k = t.kind, s, p, q, n;
    if (m.fn === 'partial' && k === 'str') { s = String(v); p = +m.a[0] || 0; q = +m.a[2] || 0; s = s.length <= p + q ? m.a[1] : s.slice(0, p) + m.a[1] + (q ? s.slice(-q) : ''); return t.len > 0 ? s.slice(0, t.len) : s; }
    if (m.fn === 'email' && k === 'str') { s = String(v).slice(0, 1) + 'XXX@XXXX.com'; return t.len > 0 ? s.slice(0, t.len) : s; }
    if (m.fn === 'random' && T.isNum(t)) { p = +m.a[0]; q = +m.a[1]; n = p + hash('mask:' + v) % (Math.floor(q - p) + 1); return k === 'bit' ? n ? 1 : 0 : Math.min(q, n); }
    if (m.fn === 'datetime' && (k === 'date' || k === 'datetime')) { p = { Y: [0, 4, '2000'], M: [5, 7, '01'], D: [8, 10, '01'], h: [11, 13, '00'], m: [14, 16, '00'], s: [17, 19, '00'] }[m.a[0]]; s = new Date(v).toISOString(); return p ? Date.parse(s.slice(0, p[0]) + p[2] + s.slice(p[1])) : Date.UTC(2000, 0, 1); }
    if (k === 'str') return 'xxxx'.slice(0, t.len > 0 ? Math.min(4, t.len) : 4); if (T.isNum(t)) return 0;
    if (k === 'date' || k === 'datetime') return Date.UTC(1900, 0, 1); if (k === 'time') return 0; if (k === 'binary') return '\u0000'; if (k === 'guid') return '00000000-0000-0000-0000-000000000000'; return v;
  }
  // inserted и deleted в OUTPUT
  T.maskCols = function (S, ob, cols) {
    if (!S.actx || S.rls || ob.kind !== 'base' || !ob.table.columns.some(function (c) { return c.mask; })) return; var tok = token(S, ob.db), r; if (tok.sys || same(tok.user, 'dbo')) return;
    r = colRights(S, ob.db, tok, 'UNMASK', objT(ob)); ob.table.columns.forEach(function (c) { if (c.mask && !colOk(r, c.name)) cols.forEach(function (x) { if (/^(inserted|deleted)$/.test(x.alias) && same(x.name, c.name)) { x.type = copy(x.type); x.type.mask = maskOf(c.mask); } }); });
  };
  T.maskType = function (t) { if (t.mask) return t; t = copy(t); t.mask = { fn: 'default', a: [] }; return t; };
  T.maskValue = function (c) { var f = c.fn, t = c.type; return { type: withProps(t, { mask: undefined }), fn: function (ctx) { return masked(f(ctx), t, t.mask); } }; };
  T.maskOut = function (cols, rows) {
    var ix = []; cols.forEach(function (c, i) { if (c.type && c.type.mask) ix.push(i); }); if (!ix.length) return rows;
    return rows.map(function (r) { r = r.slice(); ix.forEach(function (i) { r[i] = masked(r[i], cols[i].type, cols[i].type.mask); }); return r; });
  };
  // UNION, CASE, ISNULL строят общий тип — маска не должна при этом потеряться
  T.strongerType = (function (base) { return function (a, b) { var r = base(a, b); if ((a.mask || b.mask) && !r.mask) { r = copy(r); r.mask = a.mask || b.mask; } return r; }; })(T.strongerType);

  /* ---------- Ключи, сертификаты, TDE ---------- */
  function keyList(db, pre) { var s = sec(db), l = []; keys(s).forEach(function (k) { if (k.slice(0, 2) === pre + ':') l.push(s[k]); }); return l; }
  function nextKeyId(db, pre, from) { return keyList(db, pre).reduce(function (m, x) { return Math.max(m, x.id); }, from - 1) + 1; }
  // ENCRYPTION / DECRYPTION BY …: { by, name, h }
  function byWhat(p, next) {
    if (!next) p.expectKw('BY'); var w = p.word(), r = { by: w };
    if (w === 'PASSWORD') { p.expectOp('='); r.h = hash('pw:' + p.next().value); return r; }
    if (w === 'SERVER') { w = p.word(); r.by = 'SERVER ' + w; } if (/SYMMETRIC$/.test(w)) p.expectKw('KEY'); r.name = p.name(); return r;
  }
  function privateKey(p) { p.expectOp('('); var o = {}; do { var k = p.word(); if (k === 'FILE') { p.expectOp('='); o.file = p.next().value; } else if (k === 'ENCRYPTION') o.enc = byWhat(p); else if (k === 'DECRYPTION') o.dec = byWhat(p); else throw p.fail(p.toks[p.i - 1]); } while (p.acceptOp(',')); p.expectOp(')'); return o; }
  ddl('MASTER', {
    create: function () { this.expectKw('KEY'); if (this.acceptWord('ENCRYPTION')) return { enc: byWhat(this) }; return {}; }, alter: function () { this.expectKw('KEY'); rest(this); return {}; }, drop: function () { this.expectKw('KEY'); return {}; }
  }, {
    create: function (st, S) { var db = curDb(S); needDb(S, db, 'CONTROL', st.line); if (sec(db).mk) throw E(15578, 'В базе данных уже есть главный ключ. Перед выполнением этой инструкции удалите его.', st.line); if (!st.enc) throw E(33161, 'Главные ключи базы данных без пароля в этой версии SQL Server не поддерживаются.', st.line, 'CREATE MASTER KEY ENCRYPTION BY PASSWORD = N\'…\';'); sec(db).mk = { created: S.now, h: st.enc.h }; },
    alter: function (st, S) { var db = curDb(S); if (!sec(db).mk) throw E(15151, 'Не удалось найти симметричный ключ "главный ключ", так как он не существует, либо отсутствует разрешение.', st.line); sec(db).mk = withProps(sec(db).mk, { modified: S.now }); },
    drop: function (st, S) { var db = curDb(S), c; if (!sec(db).mk) throw E(15151, 'Не удалось удалить симметричный ключ "главный ключ", так как он не существует, либо отсутствует разрешение.', st.line); c = first(keyList(db, 'c'), function (x) { return x.prot === 'MASTER'; }); if (c) throw E(15580, 'Невозможно удалить главный ключ, так как им зашифрован сертификат "' + c.name + '".', st.line); delete sec(db).mk; }
  });
  ddl('SERVICE', { alter: function () { this.expectWord('MASTER'); this.expectKw('KEY'); rest(this); return {}; } }, { alter: function (st, S) { wr(S); note(S, 'главный ключ службы перевыпущен (только запись, файлов нет).'); } });
  ddl('CERTIFICATE', {
    create: function () {
      var n = { name: this.name() }; if (this.acceptWord('AUTHORIZATION')) n.owner = this.name();
      if (this.acceptKw('FROM')) { this.acceptWord('EXECUTABLE'); this.expectKw('FILE'); this.expectOp('='); n.file = this.next().value; if (this.acceptKw('WITH')) { this.expectWord('PRIVATE'); this.expectKw('KEY'); n.pk = privateKey(this); } return n; }
      if (this.acceptWord('ENCRYPTION')) n.enc = byWhat(this); this.expectKw('WITH'); n.opts = options(this); if (!n.opts.get('SUBJECT')) throw this.fail(); return n;
    },
    alter: function () { var n = { name: this.name() }; rest(this); return n; }, drop: function () { return { ifExists: this.ifExists(), name: this.name() }; }
  }, {
    create: function (st, S) {
      var db = curDb(S), o = st.opts, c, f; needDb(S, db, 'CREATE CERTIFICATE', st.line); if (sec(db)['c:' + low(st.name)]) throw E(15232, 'Сертификат с именем "' + st.name + '" уже существует или уже добавлен в базу данных.', st.line);
      if (st.file) { f = srv(S).disk[low(st.file)]; if (!f || !f.cert) throw E(15208, 'Файл сертификата, ассемблера или закрытого ключа недействителен или не существует; либо у вас нет разрешения на доступ к нему.', st.line, 'Файл сертификата создаёт команда BACKUP CERTIFICATE … TO FILE = …'); if (st.pk && f.pkFile && !same(f.pkFile, st.pk.file)) throw E(15208, 'Файл сертификата, ассемблера или закрытого ключа недействителен или не существует; либо у вас нет разрешения на доступ к нему.', st.line); if (st.pk && st.pk.dec && f.pkHash !== st.pk.dec.h) throw E(15465, 'Неверный пароль закрытого ключа.', st.line); c = withProps(f.cert, { name: st.name, prot: st.pk ? 'MASTER' : 'NO', id: nextKeyId(db, 'c', 256) }); }
      else c = { name: st.name, id: nextKeyId(db, 'c', 256), subject: o.val('SUBJECT'), start: o.get('START_DATE') ? T.parseDateStr(String(o.val('START_DATE')), 'date', S.settings) : S.now, expiry: o.get('EXPIRY_DATE') ? T.parseDateStr(String(o.val('EXPIRY_DATE')), 'date', S.settings) : S.now + 365 * 86400000, prot: st.enc ? 'PASSWORD' : 'MASTER', h: st.enc && st.enc.h, seed: low(db.name + '.' + st.name) };
      if (c.prot === 'MASTER' && !sec(db).mk) throw E(15581, 'Перед выполнением этой операции создайте главный ключ в базе данных или откройте главный ключ в сеансе.', st.line, 'Закрытый ключ сертификата защищает главный ключ базы. Сначала: CREATE MASTER KEY ENCRYPTION BY PASSWORD = N\'…\';');
      sec(db)['c:' + low(st.name)] = c;
    },
    alter: function (st, S) { if (!sec(curDb(S))['c:' + low(st.name)]) throw notFound('сертификат', st.name, st.line); },
    drop: function (st, S) { var db = curDb(S), k = 'c:' + low(st.name), u; if (!sec(db)[k]) { if (st.ifExists) return; throw E(15151, 'Не удалось удалить сертификат "' + st.name + '", так как он не существует, либо отсутствует разрешение.', st.line); } u = first(keyList(db, 'k'), function (x) { return x.enc.some(function (e) { return e.by === 'CERTIFICATE' && same(e.name, st.name); }); }) || first(vals(S.dbs), function (d) { return d.objs && d.objs.sec.dek && same(d.objs.sec.dek.cert, st.name) && same(db.name, 'master'); }); if (u) throw E(15352, 'Невозможно удалить сертификат, так как он используется для защиты одного или нескольких ключей.', st.line, 'Сначала удалите ключи, которые он защищает: SELECT name FROM sys.symmetric_keys;'); delete sec(db)[k]; }
  });
  ddl('SYMMETRIC', {
    create: function () { this.expectKw('KEY'); var n = { name: this.name(), enc: [], alg: 'AES_256' }; if (this.acceptWord('AUTHORIZATION')) n.owner = this.name(); this.expectKw('WITH'); do { if (this.acceptWord('ENCRYPTION')) { n.enc.push(byWhat(this)); while (this.isOp(',') && (this.isWord('CERTIFICATE', 1) || this.isWord('PASSWORD', 1))) { this.i++; n.enc.push(byWhat(this, true)); } } else { var k = this.word(); this.expectOp('='); var v = this.next(); if (k === 'ALGORITHM') n.alg = up(v.value); else if (k === 'KEY_SOURCE') n.src = v.value; } } while (this.acceptOp(',') || this.isWord('ENCRYPTION')); if (!n.enc.length) throw this.fail(); return n; },
    alter: function () { this.expectKw('KEY'); var n = { name: this.name() }; rest(this); return n; }, drop: function () { this.expectKw('KEY'); return { name: this.name() }; }
  }, {
    create: function (st, S) {
      var db = curDb(S); needDb(S, db, 'CREATE SYMMETRIC KEY', st.line); if (sec(db)['k:' + low(st.name)]) throw E(15282, 'Ключ с именем "' + st.name + '" или определенным пользователем уникальным идентификатором уже существует, либо отсутствуют разрешения на его создание.', st.line);
      if (!/^(AES_(128|192|256)|DES|TRIPLE_DES|TRIPLE_DES_3KEY|RC2|RC4|RC4_128|DESX)$/.test(st.alg)) throw err(102, 'Неправильный синтаксис около конструкции "' + st.alg + '".', st.line); if (!/^AES/.test(st.alg)) throw E(33128, 'Шифрование не выполнено. Ключ использует устаревший алгоритм "' + st.alg + '", который больше не поддерживается на этом уровне совместимости базы данных.', st.line, 'Используйте AES_256.');
      st.enc.forEach(function (e) { if (e.by === 'CERTIFICATE' && !sec(db)['c:' + low(e.name)]) throw notFound('сертификат', e.name, st.line); });
      sec(db)['k:' + low(st.name)] = { name: st.name, id: nextKeyId(db, 'k', 256), alg: st.alg, enc: st.enc, guid: guid('symkey:' + db.name + '.' + st.name + (st.src || '')), created: S.now };
    },
    alter: function (st, S) { if (!sec(curDb(S))['k:' + low(st.name)]) throw notFound('симметричный ключ', st.name, st.line); },
    drop: function (st, S) { var db = curDb(S), k = 'k:' + low(st.name); if (!sec(db)[k]) throw E(15151, 'Не удалось удалить симметричный ключ "' + st.name + '", так как он не существует, либо отсутствует разрешение.', st.line); delete sec(db)[k]; }
  });
  ddl('ASYMMETRIC', { create: function () { this.expectKw('KEY'); var n = { name: this.name() }; rest(this); return n; }, drop: function () { this.expectKw('KEY'); return { name: this.name() }; } }, {
    create: function (st, S) { var db = curDb(S); if (sec(db)['a:' + low(st.name)]) throw E(15282, 'Ключ с именем "' + st.name + '" уже существует.', st.line); sec(db)['a:' + low(st.name)] = { name: st.name, id: nextKeyId(db, 'a', 256), created: S.now }; },
    drop: function (st, S) { var db = curDb(S); if (!sec(db)['a:' + low(st.name)]) throw notFound('асимметричный ключ', st.name, st.line); delete sec(db)['a:' + low(st.name)]; }
  });
  // OPEN / CLOSE SYMMETRIC KEY, OPEN / CLOSE MASTER KEY — остальное делают курсоры
  STMT.OPEN = (function (base) { return function (t) {
    if (this.isWord('SYMMETRIC', 1)) { this.i += 2; this.expectKw('KEY'); var n = { type: 'openkey', name: this.name(), line: t.line }; this.expectWord('DECRYPTION'); n.dec = byWhat(this); if (this.isKw('WITH')) { this.i++; this.expectWord('PASSWORD'); this.expectOp('='); this.next(); } return n; }
    if (this.isWord('MASTER', 1)) { this.i += 2; this.expectKw('KEY'); this.expectWord('DECRYPTION'); return { type: 'openmaster', dec: byWhat(this), line: t.line }; } return base.call(this, t);
  }; })(STMT.OPEN);
  STMT.CLOSE = (function (base) { return function (t) {
    if (this.isWord('SYMMETRIC', 1)) { this.i += 2; this.expectKw('KEY'); return { type: 'closekey', name: this.name(), line: t.line }; } if (this.isKw('ALL', 1)) { this.i += 2; this.expectWord('SYMMETRIC'); this.word(); return { type: 'closekey', all: true, line: t.line }; }
    if (this.isWord('MASTER', 1)) { this.i += 2; this.expectKw('KEY'); return { type: 'closemaster', line: t.line }; } return base.call(this, t);
  }; })(STMT.CLOSE);
  RUN.openkey = function (st, S) {
    var k = sec(S.db)['k:' + low(st.name)], d = st.dec, e; if (!k) throw notFound('симметричный ключ', st.name, st.line); if (S.actx) needDb(S, S.db, 'VIEW DEFINITION', st.line, notFound('симметричный ключ', st.name, st.line), { cls: 'X', id: low(st.name) });
    e = first(k.enc, function (x) { return x.by === d.by && (d.by === 'PASSWORD' ? true : same(x.name, d.name)); }); if (!e) throw E(15313, 'Ключ не зашифрован с помощью указанного дешифратора.', st.line, 'Ключ защищён так: ' + k.enc.map(function (x) { return x.by + ' ' + (x.name || ''); }).join(', ') + '.'); if (d.by === 'PASSWORD' && e.h !== d.h) throw E(15313, 'Ключ не зашифрован с помощью указанного дешифратора.', st.line, 'Пароль неверный.');
    (S.openKeys = S.openKeys || {})[k.guid] = k;
  };
  RUN.closekey = function (st, S) { S.openKeys = S.openKeys || {}; if (st.all) { S.openKeys = {}; return; } var k = sec(S.db)['k:' + low(st.name)]; if (!k || !S.openKeys[k.guid]) throw E(15315, 'Ключ "' + st.name + '" не открыт. Откройте ключ перед его использованием.', st.line); delete S.openKeys[k.guid]; };
  RUN.openmaster = function (st, S) { var m = sec(S.db).mk; if (!m) throw E(15151, 'Не удалось найти симметричный ключ "главный ключ", так как он не существует, либо отсутствует разрешение.', st.line); if (st.dec.h !== m.h) throw E(15313, 'Ключ не зашифрован с помощью указанного дешифратора.', st.line); };
  RUN.closemaster = function () { };
  function cipher(hex, seed) { var r = '', i, k = hexOf('stream:' + seed, hex.length / 2 || 1); for (i = 0; i < hex.length; i += 2) r += pad((parseInt(hex.substr(i, 2), 16) ^ parseInt(k.substr(i, 2), 16)).toString(16), 2); return up(r); }
  function toHex(v, t) { if (TY.binary && T.bytes) return up(T.bytes.hex(T.bytes.of(v, t))); var r = '', s = String(v), i; for (i = 0; i < s.length; i++) r += pad(s.charCodeAt(i).toString(16), 4); return up(r); }
  function fromHex(h) { if (TY.binary && T.bytes) return T.bytes.unhex(h); var r = '', i; for (i = 0; i < h.length; i += 4) r += String.fromCharCode(parseInt(h.substr(i, 4), 16)); return r; }
  var PLAIN = function () { return TY.binary && T.bytes ? TY.binary(8000) : TY.str(4000, true); }, CIPH = function () { return TY.binary && T.bytes ? TY.binary(8000) : TY.str(4000, true); };
  F('KEY_GUID', 1, 1, NAME, function (S, a) { var k = sec(S.db)['k:' + low(a[0])]; return k ? k.guid : null; }); F('KEY_ID', 1, 1, INT, function (S, a) { var k = sec(S.db)['k:' + low(a[0])]; return k ? k.id : null; });
  F('CERT_ID', 1, 1, INT, function (S, a) { var k = sec(S.db)['c:' + low(a[0])]; return k ? k.id : null; });
  F('ENCRYPTBYKEY', 2, 4, CIPH, function (S, a, c) { var k = a[0] && (S.openKeys || {})[up(a[0])]; if (!k || a[1] === null) return null; var h = toHex(a[1], c[1].type), iv = hexOf('iv:' + h + k.guid, 8); return BIN(k.guid.replace(/-/g, '') + '02000000' + iv + cipher(h, k.guid + iv)); });
  F('DECRYPTBYKEY', 1, 3, PLAIN, function (S, a) { var h = binHex(a[0]), k; if (!h) return null; k = vals(S.openKeys).filter(function (x) { return h.indexOf(x.guid.replace(/-/g, '')) === 0; })[0]; if (!k) return null; return fromHex(cipher(h.slice(56), k.guid + h.slice(40, 56))); });
  F('ENCRYPTBYCERT', 2, 2, CIPH, function (S, a, c) { var k = first(keyList(S.db, 'c'), function (x) { return x.id === a[0]; }); if (!k || a[1] === null) return null; return BIN(hexOf('ec:' + k.seed, 8) + cipher(toHex(a[1], c[1].type), k.seed)); });
  F('DECRYPTBYCERT', 2, 3, PLAIN, function (S, a) { var k = first(keyList(S.db, 'c'), function (x) { return x.id === a[0]; }), h = binHex(a[1]); if (!k || !h || h.slice(0, 16) !== hexOf('ec:' + k.seed, 8) || k.prot === 'NO' || (k.prot === 'PASSWORD' && hash('pw:' + a[2]) !== k.h)) return null; return fromHex(cipher(h.slice(16), k.seed)); });
  if (!T.FN.ENCRYPTBYPASSPHRASE) {
    F('ENCRYPTBYPASSPHRASE', 2, 4, CIPH, function (S, a, c) { if (a[0] === null || a[1] === null) return null; var h = toHex(a[1], c[1].type), ck = hexOf('ck:' + h, 4), iv = hexOf('iv:' + h, 8); return BIN('02000000' + iv + cipher(ck + h, 'phrase:' + a[0] + iv)); });
    F('DECRYPTBYPASSPHRASE', 2, 4, PLAIN, function (S, a) { var h = binHex(a[1]), p; if (a[0] === null || !h) return null; p = cipher(h.slice(24), 'phrase:' + a[0] + h.slice(8, 24)); return hexOf('ck:' + p.slice(8), 4) === p.slice(0, 8) ? fromHex(p.slice(8)) : null; });
  }
  V('certificates', 'name, certificate_id i, principal_id i, pvt_key_encryption_type c2, pvt_key_encryption_type_desc, is_active_for_begin_dialog b, issuer_name, cert_serial_number, subject, expiry_date d, start_date d, thumbprint, pvt_key_last_backup_date d, key_length i', function (db) { return keyList(db, 'c').map(function (c) { return [c.name, c.id, 1, { MASTER: 'MK', PASSWORD: 'PW', NO: 'NA' }[c.prot], { MASTER: 'ENCRYPTED_BY_MASTER_KEY', PASSWORD: 'ENCRYPTED_BY_PASSWORD', NO: 'NO_PRIVATE_KEY' }[c.prot], 1, c.subject, low(hexOf('serial:' + c.seed, 16)), c.subject, c.expiry, c.start, BIN(hexOf('thumb:' + c.seed, 20)), c.backed || null, 3072]; }); }, 'thumbprint');
  V('symmetric_keys', 'name, principal_id i, symmetric_key_id i, key_length i, key_algorithm c2, algorithm_desc, create_date d, modify_date d, key_guid', function (db) { var o = []; if (sec(db).mk) o.push(['##MS_DatabaseMasterKey##', 1, 101, 256, 'A3', 'AES_256', sec(db).mk.created, sec(db).mk.modified || sec(db).mk.created, guid('mk:' + db.name)]); if (same(db.name, 'master')) o.push(['##MS_ServiceMasterKey##', 1, 102, 256, 'A3', 'AES_256', MADE, MADE, guid('smk')]); return o.concat(keyList(db, 'k').map(function (k) { return [k.name, 1, k.id, +k.alg.slice(4) || 256, { AES_128: 'A1', AES_192: 'A2', AES_256: 'A3' }[k.alg], k.alg, k.created, k.created, k.guid]; })); });
  V('asymmetric_keys', 'name, principal_id i, asymmetric_key_id i, algorithm_desc, key_length i', function (db) { return keyList(db, 'a').map(function (k) { return [k.name, 1, k.id, 'RSA_2048', 2048]; }); });
  V('openkeys', 'database_id i, database_name, key_id i, key_name, key_guid, opened_date d, status t', function (db, S) { return vals(S.openKeys).map(function (k) { return [T.dbId(S, db.name), db.name, k.id, k.name, k.guid, S.now, 1]; }); });
  V('dm_database_encryption_keys', 'database_id i, encryption_state i, create_date d, regenerate_date d, modify_date d, set_date d, opened_date d, key_algorithm, key_length i, encryptor_thumbprint, encryptor_type, percent_complete f, encryption_state_desc', function (db, S) {
    var o = []; dbList(S).forEach(function (x) { var d = x.db.objs && x.db.objs.sec.dek; if (d) o.push([x.id, T.objs(x.db).props.encrypted ? 3 : 1, d.created, d.created, d.created, T.objs(x.db).props.encrypted || null, d.created, 'AES', +d.alg.slice(4), BIN(hexOf('thumb:' + d.seed, 20)), 'CERTIFICATE', 0, T.objs(x.db).props.encrypted ? 'ENCRYPTED' : 'UNENCRYPTED']); });
    if (o.some(function (r) { return r[1] === 3; })) o.unshift([2, 3, STARTED, STARTED, STARTED, STARTED, STARTED, 'AES', 256, BIN('00'), 'ASYMMETRIC KEY', 0, 'ENCRYPTED']); return o;
  }, 'encryptor_thumbprint');

  /* ---------- Аудит ---------- */
  SERVERDDL.AUDIT = {
    create: function () { var n = { name: this.name() }; this.expectKw('TO'); if (this.acceptKw('FILE')) { n.to = 'FILE'; n.file = options(this, true); } else n.to = this.word(); if (this.acceptKw('WITH')) n.opts = options(this, true); if (this.acceptKw('WHERE')) { var a = this.i; this.parseExpr(); n.where = this.src2(a); } return n; },
    alter: function () { var n = { name: this.name() }; if (this.acceptKw('TO')) { n.to = this.word(); if (this.isOp('(')) n.file = options(this, true); } if (this.acceptKw('WITH')) n.opts = options(this, true); if (this.acceptWord('MODIFY')) { this.expectWord('NAME'); this.expectOp('='); n.to2 = this.name(); } return n; },
    drop: function () { return { name: this.name() }; }
  };
  function onlyMaster(S, line) { if (!same(S.db.name, 'master')) throw E(33074, 'Невозможно выполнить эту операцию из пользовательской базы данных. Она должна выполняться в базе данных master.', line, 'Сначала: USE master;'); }
  function auditFlag(S) { srv(S).auditing = vals(srv(S).t.audits).some(function (a) { return a.on; }); }
  run('serverauditcreate', function (st, S) { wr(S); onlyMaster(S, st.line); needSrv(S, 'ALTER ANY SERVER AUDIT', st.line); var t = srv(S).t.audits; if (t[low(st.name)]) throw E(15530, 'Объект аудит с именем "' + st.name + '" уже существует.', st.line); var o = st.opts; t[low(st.name)] = { name: st.name, id: 65536 + keys(t).length, to: st.to, path: st.file ? String(st.file.val('FILEPATH', LOGDIR)) : null, maxsize: st.file ? st.file.val('MAXSIZE', 0) : 0, delay: o ? o.val('QUEUE_DELAY', 1000) : 1000, fail: o ? up(o.val('ON_FAILURE', 'CONTINUE')) : 'CONTINUE', on: false, where: st.where || null, guid: guid('audit:' + st.name), created: S.now, modified: S.now }; });
  run('serverauditalter', function (st, S) { wr(S); onlyMaster(S, st.line); var t = srv(S).t.audits, a = t[low(st.name)], o = st.opts; if (!a) throw E(33073, 'Не удалось найти аудит "' + st.name + '", или отсутствуют необходимые разрешения.', st.line); a = withProps(a, { modified: S.now }); if (o && o.get('STATE')) a.on = o.on('STATE'); else if (a.on) throw E(33071, 'Эту команду можно выполнить, только если аудит отключен. Отключите аудит и повторите команду.', st.line, 'ALTER SERVER AUDIT ' + a.name + ' WITH (STATE = OFF);'); if (o && o.get('ON_FAILURE')) a.fail = up(o.val('ON_FAILURE')); if (o && o.get('QUEUE_DELAY')) a.delay = o.val('QUEUE_DELAY'); if (st.to2) { delete t[low(st.name)]; a.name = st.to2; } t[low(a.name)] = a; auditFlag(S); });
  run('serverauditdrop', function (st, S) { wr(S); onlyMaster(S, st.line); var t = srv(S).t.audits, a = t[low(st.name)]; if (!a) throw E(33073, 'Не удалось найти аудит "' + st.name + '", или отсутствуют необходимые разрешения.', st.line); if (a.on) throw E(33071, 'Эту команду можно выполнить, только если аудит отключен. Отключите аудит и повторите команду.', st.line, 'ALTER SERVER AUDIT ' + a.name + ' WITH (STATE = OFF);'); delete t[low(st.name)]; });
  function parseSpec(p, create) { // FOR SERVER AUDIT a ADD (SELECT, UPDATE ON dbo.T BY public), ADD (ГРУППА) WITH (STATE = ON)
    var n = { name: p.name(), adds: [], dels: [] }; if (p.acceptKw('FOR')) { p.expectWord('SERVER'); p.expectWord('AUDIT'); n.audit = p.name(); } else if (create) throw p.fail();
    while (p.isKw('ADD') || p.isKw('DROP')) {
      var del = p.next().value === 'DROP', x = { acts: [], by: [] }; p.expectOp('('); do { x.acts.push(p.word()); } while (p.acceptOp(','));
      if (p.acceptKw('ON')) { if (p.isOp(':', 1)) { x.cls = p.word(); p.i += 2; } x.on = p.parseObjectName(); p.expectKw('BY'); x.by = names(p); } p.expectOp(')'); (del ? n.dels : n.adds).push(x); p.acceptOp(',');
    }
    if (p.acceptKw('WITH')) n.opts = options(p, true); return n;
  }
  SERVERDDL.SPEC = { create: function () { return parseSpec(this, true); }, alter: function () { return parseSpec(this); }, drop: function () { return { name: this.name() }; } };
  function specChange(S, st, box, key, create, dbName) {
    var old = box[key], x; if (create && old) throw E(15530, 'Объект спецификация аудита с именем "' + st.name + '" уже существует.', st.line); if (!create && !old) throw notFound('спецификация аудита', st.name, st.line);
    if (st.audit && !srv(S).t.audits[low(st.audit)]) throw E(33073, 'Не удалось найти аудит "' + st.audit + '", или отсутствуют необходимые разрешения.', st.line, 'Сначала создайте аудит сервера в базе master: CREATE SERVER AUDIT ' + st.audit + ' TO FILE (FILEPATH = N\'C:\\Audit\\\');');
    if (!create && old.on && (st.adds.length || st.dels.length)) throw E(33071, 'Эту команду можно выполнить, только если спецификация аудита отключена.', st.line);
    x = create ? { name: st.name, id: 65536 + keys(box).filter(function (k) { return dbName ? k.slice(0, 2) === 's:' : true; }).length, audit: st.audit, items: [], created: S.now, on: false } : copy(old); x.modified = S.now; if (st.audit) x.audit = st.audit; x.items = x.items.slice();
    st.adds.forEach(function (a) { a.acts.forEach(function (w) { x.items.push({ act: w, on: a.on ? T.objKey(a.cls === 'SCHEMA' || a.cls === 'DATABASE' ? '' : a.on.parts.length > 1 ? a.on.parts[a.on.parts.length - 2] : 'dbo', a.on.name) : null, cls: a.cls || (a.on ? 'OBJECT' : null), name: a.on ? a.on.name : null, by: a.by }); }); });
    st.dels.forEach(function (a) { x.items = x.items.filter(function (i) { return a.acts.indexOf(i.act) < 0; }); }); if (st.opts && st.opts.get('STATE')) x.on = st.opts.on('STATE'); box[key] = x; auditFlag(S);
  }
  run('serverspeccreate', function (st, S) { wr(S); onlyMaster(S, st.line); specChange(S, st, srv(S).t.aspecs, low(st.name), true); }); run('serverspecalter', function (st, S) { wr(S); onlyMaster(S, st.line); specChange(S, st, srv(S).t.aspecs, low(st.name)); });
  run('serverspecdrop', function (st, S) { wr(S); if (!srv(S).t.aspecs[low(st.name)]) throw notFound('спецификация аудита', st.name, st.line); delete srv(S).t.aspecs[low(st.name)]; });
  // Запись события: действие, группа событий, объект
  function audit(S, act, db, ob, ok) {
    var s = S.server, st = S.stNow, who = S.user ? S.user.name : 'dbo', t = ob ? objT(ob) : null, hit = null, roles = null;
    function check(x) { if (!x.on || hit) return; var a = s.t.audits[low(x.audit)]; if (!a || !a.on) return; if (x.items.some(function (i) {
      if (AGROUP[i.act]) return AGROUP[i.act].indexOf(act) >= 0; if (i.act !== act || !t) return false; if (i.cls === 'OBJECT' ? i.on !== t.id : i.cls === 'SCHEMA' ? !same(i.name, t.schema) : false) return false;
      roles = roles || rolesOf(db, who); return i.by.some(function (b) { return roles[low(b)]; }); })) hit = a; }
    keyList(db, 's').forEach(check); vals(s.t.aspecs).forEach(check); if (!hit) return;
    s.auditLog = s.auditLog || []; s.auditLog.push([S.nowUtc, s.auditLog.length + 1, { SELECT: 'SL', INSERT: 'IN', UPDATE: 'UP', DELETE: 'DL', EXECUTE: 'EX', CREATE: 'CR', ALTER: 'AL', DROP: 'DR', BACKUP: 'BA', RESTORE: 'RS', GRANT: 'G', DENY: 'D', REVOKE: 'R' }[act] || act, ok ? 1 : 0, SPID, ME, T.loginName(S), who, SRV, db.name, t ? t.schema : null, ob ? ob.name || (ob.table || ob.view || {}).name : null, st ? stText(st).slice(0, 4000) : null, hit.path || '']);
  }
  var AGROUP = { SCHEMA_OBJECT_ACCESS_GROUP: ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'EXECUTE'], DATABASE_OBJECT_ACCESS_GROUP: ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'EXECUTE'], SCHEMA_OBJECT_CHANGE_GROUP: ['CREATE', 'ALTER', 'DROP'], DATABASE_OBJECT_CHANGE_GROUP: ['CREATE', 'ALTER', 'DROP'], DATABASE_CHANGE_GROUP: ['CREATE', 'ALTER', 'DROP'], BACKUP_RESTORE_GROUP: ['BACKUP', 'RESTORE'], DATABASE_PERMISSION_CHANGE_GROUP: ['GRANT', 'DENY', 'REVOKE'], SCHEMA_OBJECT_PERMISSION_CHANGE_GROUP: ['GRANT', 'DENY', 'REVOKE'], FAILED_LOGIN_GROUP: [], SUCCESSFUL_LOGIN_GROUP: [] };
  T.checkPerm = (function (base) {
    return function (S, perm, ob, line) {
      if (!(S.server && S.server.auditing) || ob.kind === 'sys' || !/^(SELECT|INSERT|UPDATE|DELETE|EXECUTE)$/.test(perm)) return base(S, perm, ob, line);
      try { base(S, perm, ob, line); } catch (e) { audit(S, perm, ob.db || S.db, ob, false); throw e; } audit(S, perm, ob.db || S.db, ob, true);
    };
  })(T.checkPerm);
  T.ddlEvent = (function (base) { return function (S, ev, st, ob) { if (S.server && S.server.auditing && ob.db) audit(S, ev.split('_')[0], ob.db, { name: ob.name || (ob.table || {}).name, schema: ob.schema || 'dbo' }, true); return base(S, ev, st, ob); }; })(T.ddlEvent);
  T.SYSTVF['sys.fn_get_audit_file'] = { cols: 'event_time d, sequence_number i, action_id v10, succeeded b, session_id s, session_server_principal_name, server_principal_name, database_principal_name, server_instance_name, database_name, schema_name, object_name, statement m, file_name m', rows: function (a, db, S) { var p = low(a[0]).replace(/\*.*$/, ''); return (srv(S).auditLog || []).filter(function (r) { return low(r[13]).indexOf(p) === 0 || p.indexOf(low(r[13])) === 0 && r[13]; }).map(function (r) { r = r.slice(); r[13] = r[13].replace(/\\?$/, '\\') + 'audit_0_1.sqlaudit'; return r; }); } };
  V('server_audits', 'audit_id i, name, audit_guid, create_date d, modify_date d, principal_id i, type c2, type_desc, on_failure t, on_failure_desc, is_state_enabled t, queue_delay i, predicate m', function (db, S) { return vals(srv(S).t.audits).map(function (a) { return [a.id, a.name, a.guid, a.created, a.modified, 1, { FILE: 'FL', APPLICATION_LOG: 'AL', SECURITY_LOG: 'SL' }[a.to] || 'FL', a.to.replace('_', ' '), { CONTINUE: 0, SHUTDOWN: 1, FAIL_OPERATION: 2 }[a.fail], a.fail, yes(a.on), a.delay, a.where]; }); });
  V('server_file_audits', 'audit_id i, name, type_desc, on_failure_desc, is_state_enabled t, max_file_size g, log_file_path, log_file_name', function (db, S) { return vals(srv(S).t.audits).filter(function (a) { return a.to === 'FILE'; }).map(function (a) { return [a.id, a.name, 'FILE', a.fail, yes(a.on), a.maxsize || 0, a.path, a.name + '_' + a.guid + '.sqlaudit']; }); });
  V('dm_server_audit_status', 'audit_id i, name, status s, status_desc, status_time d, audit_file_path m', function (db, S) { return vals(srv(S).t.audits).map(function (a) { return [a.id, a.name, a.on ? 1 : 0, a.on ? 'STARTED' : 'STOPPED', a.modified, a.path]; }); });
  V('database_audit_specifications', 'database_specification_id i, name, create_date d, modify_date d, audit_guid, is_state_enabled t', function (db, S) { return keyList(db, 's').map(function (x) { return [x.id, x.name, x.created, x.modified, (srv(S).t.audits[low(x.audit)] || {}).guid || null, yes(x.on)]; }); });
  V('server_audit_specifications', 'server_specification_id i, name, create_date d, modify_date d, audit_guid, is_state_enabled t', function (db, S) { return vals(srv(S).t.aspecs).map(function (x) { return [x.id, x.name, x.created, x.modified, (srv(S).t.audits[low(x.audit)] || {}).guid || null, yes(x.on)]; }); });
  V('database_audit_specification_details', 'database_specification_id i, audit_action_name, class_desc, major_id i, audited_principal_id i, audited_result, is_group b', function (db) { var o = []; keyList(db, 's').forEach(function (x) { x.items.forEach(function (i) { (i.by.length ? i.by : ['public']).forEach(function (b) { o.push([x.id, i.act, i.cls === 'OBJECT' ? 'OBJECT_OR_COLUMN' : i.cls || 'DATABASE', i.cls === 'OBJECT' ? objectIdOf(db, i.on) : 0, pid(db, b), 'SUCCESS AND FAILURE', yes(!i.on)]); }); }); }); return o; });
  V('server_audit_specification_details', 'server_specification_id i, audit_action_name, is_group b', function (db, S) { var o = []; vals(srv(S).t.aspecs).forEach(function (x) { x.items.forEach(function (i) { o.push([x.id, i.act, 1]); }); }); return o; });

  /* ============================================================
     2. БАЗЫ ДАННЫХ И НАСТРОЙКИ СЕРВЕРА
     ============================================================ */
  var COLL = 'Cyrillic_General_CI_AS', SYSMADE = { master: Date.UTC(2003, 3, 8, 9, 13, 36, 390), model: Date.UTC(2003, 3, 8, 9, 13, 36, 390), msdb: Date.UTC(2022, 9, 8, 6, 31, 57, 550), tempdb: STARTED };
  function props(db) { return T.objs(db).props; }
  function prop(db, k, d) { var v = props(db)[k]; return v === undefined ? d : v; }
  function recovery(db) { return prop(db, 'recovery', /^(master|msdb|tempdb)$/i.test(db.name) ? 'SIMPLE' : 'FULL'); }
  // Системные базы появляются при первом обращении: USE master, msdb.dbo.sysjobs…
  T.sysDb = (function (base) {
    return function (S, name) {
      var d = base(S, name), n = low(name); if (d || !sysDbName(n)) return d;
      d = { name: n, tables: {} }; T.objs(d).props = { recovery: n === 'model' ? 'FULL' : 'SIMPLE', created: SYSMADE[n], owner: 'sa' }; S.dbs[n] = d; S.own[n] = true; return d;
    };
  })(T.sysDb);
  // Номера баз: master 1, tempdb 2, model 3, msdb 4, остальные с 5; удалённые номера занимают новые базы
  var SYSID = { master: 1, tempdb: 2, model: 3, msdb: 4 };
  function dbIds(S) {
    var m = S.dbIds = S.dbIds || {}, used = {}, n = 5; keys(m).forEach(function (k) { if (!S.dbs[k] && !(S.home && low(S.home.name) === k)) delete m[k]; else used[m[k]] = 1; });
    keys(S.dbs).forEach(function (k) { if (SYSID[k] || m[k]) return; while (used[n]) n++; m[k] = n; used[n] = 1; }); return m;
  }
  T.dbId = function (S, name) { var l = low(name); return SYSID[l] || (S.dbs[l] || (S.db && low(S.db.name) === l) ? dbIds(S)[l] : null) || null; };
  F('DB_NAME', 0, 1, NAME, function (S, a) { if (!a.length) return S.db && S.db.name || 'master'; var x = first(dbList(S), function (d) { return d.id === a[0]; }); return x ? x.name : null; });
  function dbList(S) { return keys(SYSID).concat(keys(S.dbs).filter(function (k) { return !SYSID[k]; })).map(function (k) { var d = T.sysDb(S, k); return { name: d.name, id: T.dbId(S, k), db: d }; }).sort(function (a, b) { return a.id - b.id; }); }
  // База закрыта: восстанавливается или отключена
  function dbOpen(S, db, line) {
    var p = db && db.objs && db.objs.props; if (!p || !p.state) return;
    if (p.state === 'RESTORING') throw lvl(E(927, 'База данных "' + db.name + '" не может быть открыта. Она находится в процессе восстановления.', line, 'Восстановите следующие копии (WITH NORECOVERY) или закончите: RESTORE DATABASE ' + db.name + ' WITH RECOVERY;'), 14);
    if (p.state === 'OFFLINE') throw lvl(E(942, 'База данных "' + db.name + '" не может быть открыта, так как она находится в автономном режиме (OFFLINE).', line, 'Включить: ALTER DATABASE ' + db.name + ' SET ONLINE;'), 14);
  }
  function dbByName(S, name, line) { var d = T.sysDb(S, name); if (!d) throw E(911, 'База данных "' + name + '" не существует. Убедитесь, что имя указано правильно.', line, 'Список баз: SELECT name FROM sys.databases;'); return d; }

  /* ---------- Размеры ---------- */
  // Страницы таблицы: по объявленным типам и настоящей длине текста
  function tablePages(t) {
    var c = t._pg; if (c && c.rows === t.rows) return c;
    var bytes = 9 + Math.ceil(t.columns.length / 8), n = Math.min(60, t.rows.length), w = t.columns.map(function (x, i) {
      var d = T.declaredType(x), s = 0, k; if (x.type.kind !== 'str' || /^n?char$/.test(d.name)) return d.bytes < 0 ? 200 : d.bytes;
      for (k = 0; k < n; k++) { var v = t.rows[Math.floor(k * t.rows.length / n)][i]; if (v !== null && v !== undefined) s += String(v).length; } return 2 + Math.round((n ? s / n : 0) * (x.type.n ? 2 : 1));
    });
    w.forEach(function (b) { bytes += b; }); var per = Math.max(1, Math.floor(8096 / (bytes + 2))), data = Math.ceil(t.rows.length / per), idx = 0;
    T.tableIndexes(t).forEach(function (x) { if (x.id > 1) idx += Math.max(t.rows.length ? 2 : 0, Math.ceil(t.rows.length * (12 + x.cols.concat(x.include || []).reduce(function (m, q) { var i = T.colIndex(t, q.name || q); return m + (i < 0 ? 4 : w[i]); }, 0)) / 8060)); });
    return (t._pg = { rows: t.rows, bytes: bytes, width: w, data: data, index: idx + (data ? 1 + Math.ceil(data / 400) : 0) });
  }
  function dbPages(db) { return vals(db.tables).reduce(function (m, t) { var p = tablePages(t); return m + p.data + p.index + 2; }, sysDbName(db.name) ? 380 : 328); }
  // Файлы базы: размер и рост в мегабайтах (−1 — без ограничения)
  function files(db) {
    if (props(db).files) return props(db).files; var n = db.name, sysn = { master: ['master', 'mastlog'], msdb: ['MSDBData', 'MSDBLog'], model: ['modeldev', 'modellog'], tempdb: ['tempdev', 'templog'] }[low(n)], a = sysn ? sysn[0] : n, b = sysn ? sysn[1] : n + '_log', mb = dbPages(db) / 128;
    return [{ id: 1, type: 'ROWS', name: a, path: DATA + (sysn ? { modeldev: 'model', tempdev: 'tempdb' }[a] || a : n) + '.mdf', fg: 1, size: Math.max(8, Math.ceil(mb / 8) * 8), max: -1, growth: 64 }, { id: 2, type: 'LOG', name: b, path: DATA + b + '.ldf', fg: 0, size: 8, max: 2097152, growth: 64 }];
  }
  function groups(db) { return props(db).fgs || [{ id: 1, name: 'PRIMARY', def: true }]; }
  function dbMb(db) { return files(db).reduce(function (m, f) { return m + f.size; }, 0); }
  function money2(x) { return (Math.round(x * 100) / 100).toFixed(2); }

  /* ---------- CREATE DATABASE ---------- */
  function mb(v) { if (!v) return undefined; if (v.type === 'id' || v.type === 'kw') return -1; return v.unit === '%' ? { pct: v.v } : v.v * ({ KB: 1 / 1024, GB: 1024, TB: 1048576 }[v.unit] || 1); }
  function fileSpec(p) { var o = options(p, true), f = {}, x; if (!o.get('NAME') && !o.get('FILENAME')) throw p.fail(p.toks[p.i - 1]); if (o.get('FILENAME')) f.path = String(o.val('FILENAME')); f.name = o.get('NAME') ? String(o.get('NAME').v.text) : f.path.replace(/^.*\\|\.\w+$/g, ''); if (o.get('NEWNAME')) f.newname = String(o.get('NEWNAME').v.text); ['SIZE', 'MAXSIZE', 'FILEGROWTH'].forEach(function (k) { x = o.get(k); if (x) f[{ SIZE: 'size', MAXSIZE: 'max', FILEGROWTH: 'growth' }[k]] = mb(x.v); }); return f; }
  function fileSpecs(p) { var l = []; do { l.push(fileSpec(p)); } while (p.isOp(',') && p.isOp('(', 1) && p.acceptOp(',')); return l; }
  function setOptions(p) { // SET параметр [= значение | ON | OFF | слово] [(…)], … [WITH ROLLBACK IMMEDIATE | NO_WAIT | …]
    var l = []; do {
      var x = { k: p.word(), line: p.peek().line }; if (p.acceptOp('=')) { x.v = value(p); if (p.isOp('(')) x.sub = options(p, true); } else if (p.isOp('(')) x.sub = options(p, true); else if (p.isKw('ON') || p.isKw('OFF') || /^(RECOVERY|PAGE_VERIFY|PARAMETERIZATION|CURSOR_DEFAULT|QUERY_STORE|HADR|TARGET_RECOVERY_TIME)$/.test(x.k)) { if (p.isOp('(')) x.sub = options(p, true); else x.v = value(p); }
      if (x.k === 'HADR' || (x.k === 'QUERY_STORE' && p.isKw('ALL'))) rest(p); l.push(x);
    } while (p.acceptOp(','));
    var w = null; if (p.isKw('WITH')) { p.i++; w = p.word(); if (w === 'ROLLBACK') { w += ' ' + p.word(); if (w === 'ROLLBACK AFTER') { value(p); } } } return { list: l, term: w };
  }
  var DATABASE = {
    create: function (t) {
      if (this.isWord('AUDIT') && this.isWord('SPECIFICATION', 1)) { this.i += 2; return withProps(parseSpec(this, true), { type: 'dbspec', act: 'create' }); }
      if (this.isWord('ENCRYPTION') && this.isKw('KEY', 1)) { this.i += 2; this.expectKw('WITH'); this.expectWord('ALGORITHM'); this.expectOp('='); var al = this.word(); this.expectWord('ENCRYPTION'); return { type: 'dbkey', act: 'create', alg: al, enc: byWhat(this) }; }
      if (this.isWord('SCOPED') && this.isWord('CREDENTIAL', 1)) { this.i += 2; return withProps(credential(this), { type: 'dbcred', act: 'create' }); }
      var n = { type: 'createdatabase', name: this.name(), files: [], logs: [], fgs: [], line: t.line }, g = 'PRIMARY';
      if (this.acceptWord('CONTAINMENT')) { this.expectOp('='); n.containment = this.word(); }
      if (this.acceptKw('ON')) {
        this.acceptKw('PRIMARY'); if (this.isOp('(')) fileSpecs(this).forEach(function (f) { f.group = 'PRIMARY'; n.files.push(f); });
        while (this.isOp(',') || this.isWord('FILEGROUP')) { this.acceptOp(','); this.expectWord('FILEGROUP'); g = this.name(); var fg = { name: g }; if (this.acceptWord('CONTAINS') || this.acceptKw('CONTAINS')) fg.kind = this.word(); if (this.acceptKw('DEFAULT')) fg.def = true; n.fgs.push(fg); if (this.isOp('(')) fileSpecs(this).forEach(function (f) { f.group = g; n.files.push(f); }); }
      }
      if (this.isWord('LOG')) { this.i++; this.expectKw('ON'); n.logs = fileSpecs(this); }
      if (this.acceptKw('COLLATE')) n.collate = this.name();
      if (this.acceptKw('AS')) { var w = this.word(); this.expectKw('OF'); n[w === 'SNAPSHOT' ? 'snapshot' : 'copy'] = this.name(); }
      else if (this.acceptKw('FOR')) { n.attach = this.word(); if (this.isKw('WITH')) rest(this); }
      if (this.acceptKw('WITH')) n.opts = setOptions(this); return n;
    },
    alter: function (t) {
      if (this.isWord('AUDIT') && this.isWord('SPECIFICATION', 1)) { this.i += 2; return withProps(parseSpec(this), { type: 'dbspec', act: 'alter' }); }
      if (this.isWord('ENCRYPTION') && this.isKw('KEY', 1)) { this.i += 2; rest(this); return { type: 'dbkey', act: 'alter' }; }
      if (this.isWord('SCOPED')) { this.i++; if (this.acceptWord('CREDENTIAL')) return withProps(credential(this), { type: 'dbcred', act: 'alter' }); this.expectWord('CONFIGURATION'); if (this.acceptKw('FOR')) this.word(); var sc = { type: 'dbscoped', line: t.line }; if (this.acceptWord('CLEAR')) { sc.clear = this.word(); rest(this); return sc; } this.expectKw('SET'); sc.k = this.word(); this.expectOp('='); sc.v = value(this); return sc; }
      var n = { type: 'alterdatabase', name: this.isKw('CURRENT') ? (this.i++, null) : this.name(), line: t.line };
      if (this.acceptKw('SET')) n.set = setOptions(this);
      else if (this.acceptKw('COLLATE')) n.collate = this.name();
      else if (this.acceptWord('MODIFY')) {
        if (this.acceptWord('NAME')) { this.expectOp('='); n.rename = this.name(); } else if (this.acceptKw('FILE')) n.modFile = fileSpec(this);
        else { this.expectWord('FILEGROUP'); n.modFg = this.name(); if (this.acceptWord('NAME')) { this.expectOp('='); n.fgName = this.name(); } else n.fgAct = this.word(); }
      } else if (this.acceptKw('ADD')) { if (this.acceptWord('FILEGROUP')) { n.addFg = this.name(); if (this.acceptWord('CONTAINS') || this.acceptKw('CONTAINS')) n.fgKind = this.word(); } else { if (this.acceptWord('LOG')) n.log = true; this.expectKw('FILE'); n.addFiles = fileSpecs(this); if (this.acceptKw('TO')) { this.expectWord('FILEGROUP'); n.toFg = this.name(); } } }
      else if (this.isWord('REMOVE')) { this.i++; if (this.acceptWord('FILEGROUP')) n.delFg = this.name(); else { this.expectKw('FILE'); n.delFile = this.name(); } }
      else throw this.fail(); return n;
    },
    drop: function (t) {
      if (this.isWord('AUDIT') && this.isWord('SPECIFICATION', 1)) { this.i += 2; return { type: 'dbspec', act: 'drop', name: this.name() }; }
      if (this.isWord('ENCRYPTION') && this.isKw('KEY', 1)) { this.i += 2; return { type: 'dbkey', act: 'drop' }; }
      if (this.isWord('SCOPED') && this.isWord('CREDENTIAL', 1)) { this.i += 2; return { type: 'dbcred', act: 'drop', name: this.name() }; }
      return { type: 'dropdatabase', ifExists: this.ifExists(), names: names(this), line: t.line };
    }
  };
  T.addDdl('DATABASE', DATABASE);
  function dirOk(path) { return /^([CDE]:\\|\\\\[^\\]+\\[^\\]+\\)/i.test(path); }
  function filePlace(S, path, line, self) { // путь должен существовать и быть свободным
    if (!dirOk(path)) throw E(5133, 'Поиск каталога для файла "' + path + '" завершился ошибкой операционной системы 3(Системе не удается найти указанный путь.).', line, 'На учебном сервере есть диски C:, D: и E:, папки на них считаются существующими.');
    dbList(S).forEach(function (x) { files(x.db).forEach(function (f) { if (same(f.path, path) && f !== self) throw E(5170, 'Не удалось создать файл "' + path + '", так как он уже существует. Измените путь или имя файла и повторите операцию.', line, 'Файл занят базой ' + x.name + '.'); }); });
  }
  function twoErrors(S, e, num, text) { if (S.tryDepth) throw e; T.reportError(S, e, e.line); throw E(num, text, e.line); }
  function newFile(db, f, id, type, fg) { return { id: id, type: type, name: f.name, path: f.path || DATA + f.name + (type === 'LOG' ? '.ldf' : id === 1 ? '.mdf' : '.ndf'), fg: fg, size: f.size === undefined ? 8 : f.size, max: f.max === undefined ? (type === 'LOG' ? 2097152 : -1) : f.max, growth: f.growth === undefined ? 64 : f.growth }; }
  // Место для новой базы в сеансе; если так называлась основная база задания, её объект используется снова
  function placeDb(S, d) {
    var k = low(d.name); if (S.home && low(S.home.name) === k && !S.dbs[k]) { S.home.tables = d.tables; S.home.objs = d.objs; S.home.name = d.name; S.home.readonly = false; d = S.home; }
    S.dbs[k] = d; S.own[k] = true; return d;
  }
  RUN.createdatabase = function (st, S) {
    noTran(S, 'CREATE DATABASE', 226, st.line);
    return T.atomic(S, function () {
      var d, l, g = [{ id: 1, name: 'PRIMARY', def: true }], src, o, n = st.name; wr(S);
      if (S.actx && !srvCan(S, token(S, S.db).login, ['CREATE ANY DATABASE', 'ALTER ANY DATABASE'])) throw noDbPerm('CREATE DATABASE', T.sysDb(S, 'master'), st.line);
      if (T.sysDb(S, n)) throw E(1801, 'База данных "' + n + '" уже существует. Выберите другое имя базы данных.', st.line, 'Проверка перед созданием: IF DB_ID(N\'' + n + '\') IS NULL CREATE DATABASE ' + n + ';');
      if (st.snapshot) {
        src = dbByName(S, st.snapshot, st.line); d = T.cloneDb(src); d.name = n; o = T.objs(d).props; o.snapOf = src.name; o.created = S.now; o.owner = T.loginName(S);
        st.files.forEach(function (f) { if (!files(src).some(function (x) { return same(x.name, f.name); })) throw E(5127, 'При создании моментального снимка базы данных необходимо указать все файлы. Отсутствует файл "' + files(src)[0].name + '".', st.line); if (!f.path) throw err(102, 'Для каждого файла снимка нужен FILENAME.', st.line); });
        o.files = files(src).filter(function (f) { return f.type === 'ROWS'; }).map(function (f) { var x = first(st.files, function (y) { return same(y.name, f.name); }); if (!x) throw E(5127, 'При создании моментального снимка базы данных необходимо указать все файлы. Отсутствует файл "' + f.name + '".', st.line); return withProps(f, { path: x.path }); });
        d = placeDb(S, d); d.readonly = true; return;
      }
      if (st.attach && (l = srv(S).detached[low((st.files[0] || {}).path)])) { placeDb(S, { name: n, tables: l.tables, objs: l.objs, readonly: l.readonly }); delete srv(S).detached[low(st.files[0].path)]; return; }
      if (st.attach) throw E(5120, 'Не удалось открыть физический файл "' + ((st.files[0] || {}).path || '') + '". Ошибка операционной системы 2: "2(Не удается найти указанный файл.)".', st.line, 'Присоединить можно файлы базы, которую перед этим отсоединили: EXEC sp_detach_db. Базу из копии восстанавливает RESTORE DATABASE.');
      src = S.dbs.model; d = src && keys(src.tables).length ? T.cloneDb(src) : { name: n, tables: {} }; d.name = n; o = T.objs(d).props = { recovery: src ? recovery(src) : 'FULL', compat: 160, created: S.now, owner: T.loginName(S), query_store: true };
      if (st.collate) o.collation = st.collate; if (st.containment === 'PARTIAL') o.containment = 1;
      try {
        st.fgs.forEach(function (f) { g.push({ id: g.length + 1, name: f.name, kind: f.kind, def: !!f.def }); if (f.def) g[0] = withProps(g[0], { def: false }); }); if (st.fgs.length) o.fgs = g;
        if (st.files.length || st.logs.length) {
          l = []; (st.files.length ? st.files : [{ name: n, group: 'PRIMARY' }]).forEach(function (f, i) { l.push(newFile(d, f, i ? i + 2 : 1, 'ROWS', first(g, function (x) { return same(x.name, f.group); }).id)); });
          (st.logs.length ? st.logs : [{ name: n + '_log' }]).forEach(function (f, i) { l.push(newFile(d, f, i ? l.length + 1 : 2, 'LOG', 0)); });
          l.forEach(function (f, i) { l.forEach(function (x, j) { if (j < i && same(x.name, f.name)) throw E(1828, 'Логическое имя файла "' + f.name + '" уже используется. Выберите другое имя.', st.line); }); });
        } else l = files(d);
        l.forEach(function (f) { filePlace(S, f.path, st.line); }); o.files = l;
      } catch (e) { if (e.number === 5170 || e.number === 5133) twoErrors(S, e, 1802, 'Сбой инструкции CREATE DATABASE. Не удалось создать некоторые из перечисленных имен файлов. Проверьте связанные ошибки.'); throw e; }
      placeDb(S, d); if (st.opts) st.opts.list.forEach(function (x) { setOpt(S, d, x, st.line); }); errlog(S, 'Starting up database \'' + n + '\'.'); event(S, 'CREATE_DATABASE', st, null, n);
    });
  };
  // Кто ещё работает с базой (учебные сеансы)
  function others(S, name) { return sessions(S).filter(function (x) { return x.user && same(x.db, name); }); }
  function clearOthers(S, db, term, line) {
    var l = others(S, db.name); if (!l.length) return;
    if (!/^ROLLBACK/.test(term || '')) throw E(5070, 'Состояние базы данных не может быть изменено, пока другие пользователи используют базу данных "' + db.name + '".', line, 'С базой работают сеансы ' + l.map(function (x) { return x.id; }).join(', ') + ' (EXEC sp_who2). Отключить их: … WITH ROLLBACK IMMEDIATE; На настоящем сервере команда без этого ждала бы, пока все отключатся.');
    l.forEach(function (x) { killSession(S, x.id); }); say(S, 'Неуточненные транзакции откатываются. Предполагаемое завершение отката: 0 %.'); say(S, 'Неуточненные транзакции откатываются. Предполагаемое завершение отката: 100 %.');
  }
  RUN.dropdatabase = function (st, S) {
    noTran(S, 'DROP DATABASE', 226, st.line); wr(S);
    st.names.forEach(function (n) {
      var d = T.sysDb(S, n), k = low(n); if (!d) { if (st.ifExists) return; throw E(3701, 'Не удалось удалить базу данных "' + n + '", так как она не существует или отсутствует разрешение.', st.line, 'DROP DATABASE IF EXISTS ' + n + '; не даёт ошибку, если базы нет.'); }
      if (SYSID[k]) throw E(3708, 'Невозможно удалить базу данных "' + d.name + '", так как это системная база данных.', st.line, 'Базы master, model, msdb и tempdb нужны самому серверу.');
      if (S.actx && !srvCan(S, token(S, S.db).login, ['ALTER ANY DATABASE']) && !same(dbOwner(d), token(S, S.db).login)) throw E(3701, 'Не удалось удалить базу данных "' + n + '", так как она не существует или отсутствует разрешение.', st.line);
      if (d === S.db || others(S, d.name).length) throw E(3702, 'Невозможно удалить базу данных "' + d.name + '", так как она в данный момент используется.', st.line, d === S.db ? 'Вы сами работаете в этой базе. Сначала: USE master;' : 'С ней работают другие сеансы. Отключить их: ALTER DATABASE ' + d.name + ' SET SINGLE_USER WITH ROLLBACK IMMEDIATE;');
      var sn = first(dbList(S), function (x) { return same(prop(x.db, 'snapOf'), d.name); }); if (sn) throw E(3709, 'Невозможно удалить базу данных, пока на нее ссылается моментальный снимок базы данных "' + sn.name + '". Сначала удалите эту базу данных.', st.line);
      if (first(vals(srv(S).t.ags), function (g) { return has(g.dbs, d.name); })) throw E(3752, 'База данных "' + d.name + '" в данный момент присоединена к группе доступности. Перед удалением базы данных ее необходимо удалить из группы доступности.', st.line);
      event(S, 'DROP_DATABASE', st, null, d.name); delete S.dbs[k]; delete srv(S).journal[k]; if (d === S.home) { d.tables = {}; d.objs = null; T.objs(d); }
    });
  };

  /* ---------- ALTER DATABASE ---------- */
  var ONOFF = { AUTO_CLOSE: 0, AUTO_SHRINK: 0, AUTO_CREATE_STATISTICS: 1, AUTO_UPDATE_STATISTICS: 1, AUTO_UPDATE_STATISTICS_ASYNC: 0, ALLOW_SNAPSHOT_ISOLATION: 0, READ_COMMITTED_SNAPSHOT: 0, TRUSTWORTHY: 0, DB_CHAINING: 0, ANSI_NULL_DEFAULT: 0, ANSI_NULLS: 0, ANSI_PADDING: 0, ANSI_WARNINGS: 0, ARITHABORT: 0, CONCAT_NULL_YIELDS_NULL: 0, NUMERIC_ROUNDABORT: 0, QUOTED_IDENTIFIER: 0, RECURSIVE_TRIGGERS: 0, CURSOR_CLOSE_ON_COMMIT: 0, DATE_CORRELATION_OPTIMIZATION: 0, NESTED_TRIGGERS: 1, ACCELERATED_DATABASE_RECOVERY: 0, MIXED_PAGE_ALLOCATION: 0, HONOR_BROKER_PRIORITY: 0, TEMPORAL_HISTORY_RETENTION: 1, MEMORY_OPTIMIZED_ELEVATE_TO_SNAPSHOT: 0, SUPPLEMENTAL_LOGGING: 0 };
  function opt(db, k) { return prop(db, 'o:' + k, ONOFF[k]) ? 1 : 0; }
  function setOpt(S, db, x, line, term) {
    var p = props(db), v = x.v ? up(x.v.text) : null, on = v === 'ON';
    function need(l) { if (l.indexOf(v) < 0) throw err(102, 'Неправильный синтаксис около конструкции "' + (x.v ? x.v.text : x.k) + '".', line); return v; }
    if (ONOFF[x.k] !== undefined) { need(['ON', 'OFF']); if (x.k === 'READ_COMMITTED_SNAPSHOT') clearOthers(S, db, term, line); if (sysDbName(db.name) && /SNAPSHOT/.test(x.k) && /master|tempdb/i.test(db.name)) throw E(5058, 'Параметр "' + x.k + '" нельзя установить в базе данных "' + db.name + '".', line); p['o:' + x.k] = on; return; }
    switch (x.k) {
      case 'RECOVERY': need(['FULL', 'SIMPLE', 'BULK_LOGGED']); if (same(db.name, 'tempdb')) throw E(5058, 'Параметр "RECOVERY" нельзя установить в базе данных "tempdb".', line); if (v !== recovery(db)) { errlog(S, 'Setting database option RECOVERY to ' + v + ' for database \'' + db.name + '\'.'); if (v === 'SIMPLE') chainBreak(S, db); } p.recovery = v; return;
      case 'READ_ONLY': case 'READ_WRITE': clearOthers(S, db, term, line); if (p.snapOf) throw E(5093, 'Операцию нельзя выполнить над моментальным снимком базы данных.', line); p.readonly = db.readonly = x.k === 'READ_ONLY'; return;
      case 'SINGLE_USER': case 'RESTRICTED_USER': clearOthers(S, db, term, line); p.access = x.k; return;
      case 'MULTI_USER': p.access = 'MULTI_USER'; return;
      case 'OFFLINE': if (sysDbName(db.name)) throw E(5058, 'Параметр "OFFLINE" нельзя установить в базе данных "' + db.name + '".', line); clearOthers(S, db, term, line); if (S.db === db) S.db = T.sysDb(S, 'master'); p.state = 'OFFLINE'; return;
      case 'ONLINE': if (p.state === 'RESTORING') throw E(927, 'База данных "' + db.name + '" не может быть открыта. Она находится в процессе восстановления.', line); p.state = undefined; return;
      case 'EMERGENCY': p.state = 'EMERGENCY'; return;
      case 'COMPATIBILITY_LEVEL': if ([100, 110, 120, 130, 140, 150, 160].indexOf(x.v && x.v.v) < 0) throw E(15048, 'Допустимые значения уровня совместимости базы данных: 100, 110, 120, 130, 140, 150 или 160.', line, '160 — SQL Server 2022, 150 — 2019, 140 — 2017, 130 — 2016.'); p.compat = x.v.v; return;
      case 'PAGE_VERIFY': p.page_verify = need(['CHECKSUM', 'TORN_PAGE_DETECTION', 'NONE']); return;
      case 'PARAMETERIZATION': p.forced = need(['SIMPLE', 'FORCED']) === 'FORCED'; return;
      case 'CURSOR_DEFAULT': p.cursor_local = need(['LOCAL', 'GLOBAL']) === 'LOCAL'; return;
      case 'DELAYED_DURABILITY': p.durability = need(['DISABLED', 'ALLOWED', 'FORCED']); return;
      case 'TARGET_RECOVERY_TIME': p.target = x.v.v * (/^MINUTE/.test(x.v.unit || '') ? 60 : 1); return;
      case 'CONTAINMENT': need(['NONE', 'PARTIAL']); if (v === 'PARTIAL' && !srv(S).config['contained database authentication'].run) throw E(12824, 'Для создания автономной базы данных значение параметра sp_configure "contained database authentication" должно быть равно 1. Возможно, понадобится использовать RECONFIGURE, чтобы установить значение value_in_use.', line, 'EXEC sp_configure \'contained database authentication\', 1; RECONFIGURE;'); p.containment = v === 'PARTIAL' ? 1 : undefined; return;
      case 'ENABLE_BROKER': case 'NEW_BROKER': p.broker = true; return; case 'DISABLE_BROKER': p.broker = false; return;
      case 'CHANGE_TRACKING': p.change_tracking = v === null || on; return;
      case 'AUTOMATIC_TUNING': if (x.sub && x.sub.get('FORCE_LAST_GOOD_PLAN')) p.force_last_good = x.sub.on('FORCE_LAST_GOOD_PLAN'); return;
      case 'HADR': note(S, 'параметр HADR записан только в настройках: второго сервера нет.'); return;
      case 'ENCRYPTION':
        if (sysDbName(db.name)) throw E(33102, 'Невозможно зашифровать системную базу данных. Операции шифрования нельзя выполнять для баз данных "master", "model", "tempdb", "msdb" и "resource".', line); need(['ON', 'OFF']);
        if (!sec(db).dek) throw E(33106, 'Невозможно изменить состояние шифрования базы данных, так как не задан ключ шифрования базы данных.', line, 'Порядок для TDE: в master — главный ключ и сертификат, в базе — CREATE DATABASE ENCRYPTION KEY …, затем SET ENCRYPTION ON.');
        if (on && p.encrypted) throw E(33107, 'Невозможно включить шифрование базы данных, так как оно уже включено.', line); if (!on && !p.encrypted) throw E(33108, 'Невозможно отключить шифрование базы данных, так как оно уже отключено.', line); p.encrypted = on ? S.now : undefined; return;
      case 'QUERY_STORE':
        if (v === 'CLEAR' || (x.v && x.v.v === 'CLEAR')) { srv(S).cleared['qs:' + low(db.name)] = qseq(S); return; } if (/^(master|tempdb)$/i.test(db.name)) throw E(12438, 'Невозможно выполнить действие, так как хранилище запросов нельзя включить в системной базе данных ' + db.name + '.', line); if (v) p.query_store = on; if (v === 'OFF') return;
        if (x.sub) x.sub.list.forEach(function (y) { p['qs:' + y.k] = y.v ? (typeof y.v.v === 'string' ? up(y.v.v) : y.v.v) : y.sub ? (y.sub.list[0].v || {}).v : true; }); if (p['qs:OPERATION_MODE'] && !v) p.query_store = true; return;
    }
    throw err(102, 'Неправильный синтаксис около конструкции "' + x.k + '".', line);
  }
  RUN.alterdatabase = function (st, S) { T.atomic(S, function () { alterDb(st, S); if (st.name !== undefined && S.server) event(S, 'ALTER_DATABASE', st, null, st.name || S.db.name); }); };
  function alterDb(st, S) {
    noTran(S, 'ALTER DATABASE', 226, st.line); wr(S);
    var d = st.name === null ? S.db : T.sysDb(S, st.name), db, p, l, f, g, old, k;
    if (!d || (S.actx && !srvCan(S, token(S, S.db).login, ['ALTER ANY DATABASE']) && !(token(S, d).user && can(S, d, token(S, d), 'ALTER', { cls: 'D', id: '' })))) throw lvl(E(5011, 'У пользователя нет разрешения на изменение базы данных "' + st.name + '", база данных не существует, либо ее состояние не позволяет выполнить проверку доступа.', st.line, d ? null : 'Базы ' + st.name + ' нет: SELECT name FROM sys.databases;'), 14);
    if (prop(d, 'state') === 'RESTORING') throw E(5052, 'Инструкция ALTER DATABASE не разрешена, пока база данных находится в состоянии RESTORING.', st.line);
    db = wdb(S, d); p = props(db);
    if (st.set) { try { st.set.list.forEach(function (x) { setOpt(S, db, x, st.line, st.set.term); if (/^(OFFLINE|ONLINE|EMERGENCY|SINGLE_USER|RESTRICTED_USER|MULTI_USER|READ_ONLY|READ_WRITE)$/.test(x.k)) { errlog(S, 'Setting database option ' + x.k + ' to ON for database \'' + db.name + '\'.'); if (x.k === 'ONLINE') errlog(S, 'Starting up database \'' + db.name + '\'.'); } }); } catch (e) { if (e.number === 102 || e.number === 15048) throw e; twoErrors(S, e, 5069, 'Сбой инструкции ALTER DATABASE.'); } return; }
    if (st.collate) { if (!/_(CI|CS|BIN|BIN2)(_|$)/i.test(st.collate)) throw E(448, 'Недопустимые параметры сортировки "' + st.collate + '".', st.line, 'Например: Cyrillic_General_CI_AS.'); p.collation = st.collate; return; }
    if (st.rename) {
      if (SYSID[low(db.name)]) throw E(5008, 'Эта инструкция ALTER DATABASE не поддерживается. Исправьте синтаксис и выполните инструкцию еще раз.', st.line); if (T.sysDb(S, st.rename) && !same(st.rename, db.name)) throw E(1801, 'База данных "' + st.rename + '" уже существует. Выберите другое имя базы данных.', st.line);
      clearOthers(S, db, null, st.line); old = low(db.name); dbIds(S); p.files = files(db); l = keys(S.dbs).map(function (q) { return [q === old ? low(st.rename) : q, S.dbs[q]]; }); keys(S.dbs).forEach(function (q) { delete S.dbs[q]; }); l.forEach(function (x) { S.dbs[x[0]] = x[1]; });
      S.dbIds[low(st.rename)] = S.dbIds[old]; if (low(st.rename) !== old) delete S.dbIds[old]; S.own[low(st.rename)] = true; ['journal', 'log', 'checks'].forEach(function (b) { var s = srv(S)[b]; if (s[old]) { s[low(st.rename)] = s[old]; if (low(st.rename) !== old) delete s[old]; } }); db.name = st.rename; say(S, 'Задано имя базы данных "' + st.rename + '".'); return;
    }
    l = files(db).slice(); g = groups(db).slice();
    if (st.addFiles) {
      var fg = st.log ? 0 : (st.toFg ? first(g, function (x) { return same(x.name, st.toFg); }) : first(g, function (x) { return x.def; }) || g[0]); if (st.toFg && !fg) throw E(1921, 'Недопустимая файловая группа "' + st.toFg + '" указана.', st.line, 'Сначала: ALTER DATABASE ' + db.name + ' ADD FILEGROUP ' + st.toFg + ';');
      st.addFiles.forEach(function (x) { if (l.some(function (y) { return same(y.name, x.name); })) throw E(1828, 'Логическое имя файла "' + x.name + '" уже используется. Выберите другое имя.', st.line); k = l.reduce(function (m, y) { return Math.max(m, y.id); }, 0) + 1; f = newFile(db, x, k, st.log ? 'LOG' : 'ROWS', fg ? fg.id : 0); filePlace(S, f.path, st.line); l.push(f); }); p.files = l; return;
    }
    function fileAt(n) { for (var i = 0; i < l.length; i++) if (same(l[i].name, n)) return i; return -1; }
    if (st.modFile) {
      k = fileAt(st.modFile.name); if (k < 0) throw E(5041, 'Ошибка инструкции MODIFY FILE. Файл "' + st.modFile.name + '" не существует.', st.line, 'Логические имена файлов: SELECT name, physical_name FROM ' + db.name + '.sys.database_files;'); f = copy(l[k]);
      if (st.modFile.size !== undefined) { if (st.modFile.size <= f.size) throw E(5039, 'Ошибка инструкции MODIFY FILE. Указанный размер меньше текущего или равен ему.', st.line, 'Сейчас файл занимает ' + f.size + ' МБ. Уменьшает файл команда DBCC SHRINKFILE.'); f.size = st.modFile.size; }
      if (st.modFile.max !== undefined) f.max = st.modFile.max; if (st.modFile.growth !== undefined) f.growth = st.modFile.growth; if (st.modFile.newname) { f.name = st.modFile.newname; say(S, 'Имя файла "' + st.modFile.newname + '" было задано.'); }
      if (st.modFile.path) { filePlace(S, st.modFile.path, st.line, l[k]); f.path = st.modFile.path; say(S, 'Файл "' + f.name + '" изменен в системном каталоге. Новый путь будет использоваться при следующем запуске базы данных.'); } l[k] = f; p.files = l; return;
    }
    if (st.delFile) { k = fileAt(st.delFile); if (k < 0) throw E(5009, 'Один или несколько файлов, перечисленных в инструкции, не найдены или не могут быть инициализированы.', st.line); f = l[k]; if (f.id === 1 || f.id === 2) throw E(5020, 'Невозможно удалить первичный файл данных или журнала из базы данных.', st.line); if (f.type === 'ROWS' && vals(db.tables).some(function (t) { return same(t.filegroup, (first(g, function (x) { return x.id === f.fg; }) || {}).name) && t.rows.length; }) && l.filter(function (x) { return x.fg === f.fg; }).length < 2) throw E(5042, 'Файл "' + f.name + '" нельзя удалить, так как он не пустой.', st.line, 'Сначала освободите его: DBCC SHRINKFILE (' + f.name + ', EMPTYFILE);'); l.splice(k, 1); p.files = l; say(S, 'Файл "' + f.name + '" был удален.'); return; }
    if (st.addFg) { if (has(g, st.addFg)) throw E(5035, 'Файловая группа "' + st.addFg + '" уже существует в этой базе данных. Укажите другое имя или удалите конфликтующую файловую группу, если она пустая.', st.line); g.push({ id: g.reduce(function (m, x) { return Math.max(m, x.id); }, 0) + 1, name: st.addFg, kind: st.fgKind }); p.fgs = g; return; }
    var gi = -1, gn = st.delFg || st.modFg; g.forEach(function (x, i) { if (same(x.name, gn)) gi = i; }); if (gi < 0) throw E(5043, 'Не удалось найти файловую группу "' + gn + '" в ' + db.name + '.', st.line);
    if (st.delFg) { if (l.some(function (x) { return x.fg === g[gi].id; })) throw E(5042, 'Файловую группу "' + g[gi].name + '" нельзя удалить, так как она не пустая.', st.line, 'Сначала удалите её файлы: ALTER DATABASE … REMOVE FILE …;'); g.splice(gi, 1); say(S, 'Файловая группа "' + gn + '" была удалена.'); }
    else if (st.fgName) g[gi] = withProps(g[gi], { name: st.fgName });
    else if (st.fgAct === 'DEFAULT') { if (!l.some(function (x) { return x.fg === g[gi].id; })) throw E(5050, 'Невозможно изменить свойства пустой файловой группы "' + gn + '". Файловая группа должна содержать хотя бы один файл.', st.line); g = g.map(function (x, i) { return withProps(x, { def: i === gi }); }); say(S, 'Свойство файловой группы "DEFAULT" задано.'); } else g[gi] = withProps(g[gi], /ONLY$/.test(st.fgAct) ? { ro: true } : /WRITE$/.test(st.fgAct) ? { ro: false } : { all: st.fgAct === 'AUTOGROW_ALL_FILES' });
    p.fgs = g;
  }
  run('dbscoped', function (st, S) { var db = curDb(S), l = ['MAXDOP', 'LEGACY_CARDINALITY_ESTIMATION', 'PARAMETER_SNIFFING', 'QUERY_OPTIMIZER_HOTFIXES', 'IDENTITY_CACHE', 'OPTIMIZE_FOR_AD_HOC_WORKLOADS', 'XTP_PROCEDURE_EXECUTION_STATISTICS', 'ROW_MODE_MEMORY_GRANT_FEEDBACK', 'BATCH_MODE_ON_ROWSTORE', 'DEFERRED_COMPILATION_TV', 'ACCELERATED_PLAN_FORCING', 'LAST_QUERY_PLAN_STATS', 'TSQL_SCALAR_UDF_INLINING', 'VERBOSE_TRUNCATION_WARNINGS', 'LIGHTWEIGHT_QUERY_PROFILING', 'PAUSED_RESUMABLE_INDEX_ABORT_DURATION_MINUTES']; needDb(S, db, 'ALTER ANY DATABASE SCOPED CONFIGURATION', st.line); if (st.clear) { srv(S).cleared.cache = qseq(S); return; } if (l.indexOf(st.k) < 0) throw err(102, 'Неправильный синтаксис около конструкции "' + st.k + '".', st.line); props(db)['sc:' + st.k] = st.v.type === 'num' ? st.v.v : up(st.v.text); });
  V('database_scoped_configurations', 'configuration_id i, name, value, value_for_secondary, is_value_default b', function (db) { return [['MAXDOP', '0'], ['LEGACY_CARDINALITY_ESTIMATION', '0'], ['PARAMETER_SNIFFING', '1'], ['QUERY_OPTIMIZER_HOTFIXES', '0'], ['IDENTITY_CACHE', '1'], ['OPTIMIZE_FOR_AD_HOC_WORKLOADS', '0'], ['BATCH_MODE_ON_ROWSTORE', '1'], ['ACCELERATED_PLAN_FORCING', '1'], ['LAST_QUERY_PLAN_STATS', '0'], ['TSQL_SCALAR_UDF_INLINING', '1'], ['VERBOSE_TRUNCATION_WARNINGS', '1'], ['LIGHTWEIGHT_QUERY_PROFILING', '1']].map(function (x, i) { var v = props(db)['sc:' + x[0]], s = v === undefined ? x[1] : v === 'ON' ? '1' : v === 'OFF' ? '0' : String(v); return [i + 1, x[0], s, null, yes(s === x[1])]; }); });
  // Спецификация аудита, ключ шифрования базы (TDE), учётные данные
  run('dbspec', function (st, S) { var db = curDb(S), k = 's:' + low(st.name), x; needDb(S, db, 'ALTER ANY DATABASE AUDIT', st.line); if (st.act === 'drop') { x = sec(db)[k]; if (!x) throw notFound('спецификация аудита', st.name, st.line); if (x.on) throw E(33071, 'Эту команду можно выполнить, только если спецификация аудита отключена.', st.line, 'ALTER DATABASE AUDIT SPECIFICATION ' + x.name + ' WITH (STATE = OFF);'); delete sec(db)[k]; return; } specChange(S, st, sec(db), k, st.act === 'create', db.name); });
  run('dbkey', function (st, S) {
    var db = curDb(S), c, s = sec(db); if (st.act === 'drop') { if (!s.dek) throw E(33104, 'Для этой базы данных ключ шифрования базы данных не существует.', st.line); if (prop(db, 'encrypted')) throw E(33105, 'Невозможно удалить ключ шифрования базы данных, так как он в данный момент используется. Перед удалением ключа шифрования базы данных необходимо отключить шифрование базы данных.', st.line); delete s.dek; return; }
    if (st.act === 'alter') { if (!s.dek) throw E(33104, 'Для этой базы данных ключ шифрования базы данных не существует.', st.line); return; }
    if (sysDbName(db.name)) throw E(33102, 'Невозможно зашифровать системную базу данных. Операции шифрования нельзя выполнять для баз данных "master", "model", "tempdb", "msdb" и "resource".', st.line, 'Переключитесь на свою базу: USE …;'); if (s.dek) throw E(33103, 'Для этой базы данных ключ шифрования базы данных уже существует.', st.line);
    c = sec(T.sysDb(S, 'master'))['c:' + low(st.enc.name)]; if (!c) throw notFound('сертификат', st.enc.name, st.line, 'Сертификат для TDE создают в базе master.'); if (c.prot !== 'MASTER') throw E(33101, 'Невозможно использовать сертификат "' + c.name + '", так как его закрытый ключ отсутствует или не защищен главным ключом базы данных.', st.line);
    s.dek = { alg: st.alg, cert: c.name, seed: c.seed, created: S.now }; if (!c.backed) say(S, 'Предупреждение: сертификат, используемый для шифрования ключа шифрования базы данных, не был сохранен в резервной копии. Необходимо немедленно создать резервную копию сертификата и связанного с ним закрытого ключа. Если сертификат станет недоступен или понадобится восстановить базу данных на другом сервере, без резервных копий сертификата и закрытого ключа открыть базу данных будет невозможно.');
  });
  function credential(p) { var n = { name: p.name() }; p.expectKw('WITH'); do { var k = p.word(); p.expectOp('='); var v = p.next().value; if (k === 'IDENTITY') n.identity = String(v); } while (p.acceptOp(',')); if (p.acceptKw('FOR')) rest(p); return n; }
  run('dbcred', function (st, S) { var db = curDb(S), k = 'r:' + low(st.name); if (st.act === 'drop') { if (!sec(db)[k]) throw notFound('учетные данные', st.name, st.line); delete sec(db)[k]; return; } if (st.act === 'create' && sec(db)[k]) throw E(15530, 'Учетные данные с именем "' + st.name + '" уже существуют.', st.line); sec(db)[k] = { name: st.name, identity: st.identity, created: S.now, id: 65536 + keyList(db, 'r').length }; });
  ddl('CREDENTIAL', { create: function () { return credential(this); }, alter: function () { return credential(this); }, drop: function () { return { name: this.name() }; } }, {
    create: function (st, S) { wr(S); var t = srv(S).t.creds; if (t[low(st.name)]) throw E(15530, 'Учетные данные с именем "' + st.name + '" уже существуют.', st.line); t[low(st.name)] = { name: st.name, id: 65536 + keys(t).length, identity: st.identity, created: S.now }; },
    alter: function (st, S) { wr(S); var t = srv(S).t.creds; if (!t[low(st.name)]) throw notFound('учетные данные', st.name, st.line); t[low(st.name)] = withProps(t[low(st.name)], { identity: st.identity, modified: S.now }); }, drop: function (st, S) { wr(S); var t = srv(S).t.creds; if (!t[low(st.name)]) throw notFound('учетные данные', st.name, st.line); delete t[low(st.name)]; }
  });
  V('credentials', 'credential_id i, name, credential_identity, create_date d, modify_date d', function (db, S) { return vals(srv(S).t.creds).map(function (c) { return [c.id, c.name, c.identity, c.created, c.modified || c.created]; }); });
  V('database_scoped_credentials', 'credential_id i, name, credential_identity, create_date d', function (db) { return keyList(db, 'r').map(function (c) { return [c.id, c.name, c.identity, c.created]; }); });

  /* ---------- Представления о базах ---------- */
  var RMODEL = { FULL: 1, BULK_LOGGED: 2, SIMPLE: 3 }, STATE = { ONLINE: 0, RESTORING: 1, RECOVERING: 2, RECOVERY_PENDING: 3, SUSPECT: 4, EMERGENCY: 5, OFFLINE: 6 }, ACCESS = { MULTI_USER: 0, SINGLE_USER: 1, RESTRICTED_USER: 2 };
  function logWait(S, db) { var j = S.server && S.server.journal[low(db.name)]; return S.tran.count && S.db === db && S.changed ? [4, 'ACTIVE_TRANSACTION'] : recovery(db) !== 'SIMPLE' && j && j.full && dirty(S, db, j) ? [2, 'LOG_BACKUP'] : [0, 'NOTHING']; }
  V('databases', 'name, database_id i, source_database_id i, owner_sid, create_date d, compatibility_level t, collation_name, user_access t, user_access_desc, is_read_only b, is_auto_close_on b, is_auto_shrink_on b, state t, state_desc, is_in_standby b, is_cleanly_shutdown b, snapshot_isolation_state t, snapshot_isolation_state_desc, is_read_committed_snapshot_on b, recovery_model t, recovery_model_desc, page_verify_option t, page_verify_option_desc, is_auto_create_stats_on b, is_auto_update_stats_on b, is_auto_update_stats_async_on b, is_ansi_nulls_on b, is_quoted_identifier_on b, is_recursive_triggers_on b, is_fulltext_enabled b, is_trustworthy_on b, is_db_chaining_on b, is_parameterization_forced b, is_master_key_encrypted_by_server b, is_query_store_on b, is_published b, is_distributor b, is_broker_enabled b, log_reuse_wait t, log_reuse_wait_desc, is_cdc_enabled b, is_encrypted b, replica_id, containment t, containment_desc, target_recovery_time_in_seconds i, delayed_durability i, delayed_durability_desc, is_accelerated_database_recovery_on b, physical_database_name', function (x, S) {
    return dbList(S).map(function (d) {
      var db = d.db, r = recovery(db), st = prop(db, 'state', 'ONLINE'), a = prop(db, 'access', 'MULTI_USER'), w = logWait(S, db), si = opt(db, 'ALLOW_SNAPSHOT_ISOLATION') || /^(master|msdb)$/i.test(db.name) ? 1 : 0, pv = prop(db, 'page_verify', 'CHECKSUM'), src = prop(db, 'snapOf'), ag = S.server && first(vals(S.server.t.ags), function (g) { return has(g.dbs, db.name); }), dur = prop(db, 'durability', 'DISABLED');
      return [db.name, d.id, src ? T.dbId(S, src) : null, BIN((findLogin(S, dbOwner(db)) || { sid: '01' }).sid), prop(db, 'created', MADE), prop(db, 'compat', 160), prop(db, 'collation', COLL), ACCESS[a], a, yes(db.readonly || prop(db, 'readonly') || prop(db, 'standby')), opt(db, 'AUTO_CLOSE'), opt(db, 'AUTO_SHRINK'), STATE[st], st, yes(prop(db, 'standby')), 0, si, si ? 'ON' : 'OFF', opt(db, 'READ_COMMITTED_SNAPSHOT'), RMODEL[r], r, { NONE: 0, TORN_PAGE_DETECTION: 1, CHECKSUM: 2 }[pv], pv, opt(db, 'AUTO_CREATE_STATISTICS'), opt(db, 'AUTO_UPDATE_STATISTICS'), opt(db, 'AUTO_UPDATE_STATISTICS_ASYNC'), opt(db, 'ANSI_NULLS'), opt(db, 'QUOTED_IDENTIFIER'), opt(db, 'RECURSIVE_TRIGGERS'), 1, opt(db, 'TRUSTWORTHY') || yes(same(db.name, 'msdb')), opt(db, 'DB_CHAINING'), yes(prop(db, 'forced')), yes(db.objs.sec.mk),
        yes(prop(db, 'query_store')), yes(prop(db, 'published')), yes(prop(db, 'distributor')), yes(prop(db, 'broker', !sysDbName(db.name) || /msdb|tempdb/i.test(db.name))), w[0], w[1], yes(prop(db, 'cdc')), yes(prop(db, 'encrypted')), ag ? ag.replicas[0].id : null, prop(db, 'containment', 0), prop(db, 'containment') ? 'PARTIAL' : 'NONE', prop(db, 'target', 60), { DISABLED: 0, ALLOWED: 1, FORCED: 2 }[dur], dur, opt(db, 'ACCELERATED_DATABASE_RECOVERY'), db.name];
    });
  }, 'owner_sid');
  function fileRow(f, db) { return [f.id, guid('file:' + db.name + f.name), f.type === 'LOG' ? 1 : 0, f.type, f.fg, f.name, f.path, 0, 'ONLINE', Math.round(f.size * 128), f.max < 0 ? -1 : Math.round(f.max * 128), f.growth && f.growth.pct ? f.growth.pct : Math.round(f.growth * 128), yes((first(groups(db), function (g) { return g.id === f.fg; }) || {}).ro), yes(f.growth && f.growth.pct)]; }
  var FCOLS = 'file_id i, file_guid, type t, type_desc, data_space_id i, name, physical_name m, state t, state_desc, size i, max_size i, growth i, is_read_only b, is_percent_growth b';
  V('database_files', FCOLS, function (db) { return files(db).map(function (f) { return fileRow(f, db); }); });
  V('master_files', 'database_id i, ' + FCOLS, function (x, S) { var o = []; dbList(S).forEach(function (d) { files(d.db).forEach(function (f) { o.push([d.id].concat(fileRow(f, d.db))); }); }); return o; });
  V('filegroups', 'name, data_space_id i, type c2, type_desc, is_default b, is_system b, is_read_only b, is_autogrow_all_files b', function (db) { return groups(db).map(function (g) { return [g.name, g.id, g.kind === 'FILESTREAM' ? 'FD' : g.kind ? 'FX' : 'FG', g.kind === 'FILESTREAM' ? 'FILESTREAM_DATA_FILEGROUP' : g.kind ? 'MEMORY_OPTIMIZED_DATA_FILEGROUP' : 'ROWS_FILEGROUP', yes(g.def), 0, yes(g.ro), yes(g.all)]; }); });
  if (!T.SYSVIEWS.sys.data_spaces) V('data_spaces', 'name, data_space_id i, type c2, type_desc, is_default b, is_system b', function (db) { return groups(db).map(function (g) { return [g.name, g.id, 'FG', 'ROWS_FILEGROUP', yes(g.def), 0]; }); });
  view('sys', 'sysdatabases', 'name, dbid s, crdate d, cmptlevel t, filename m', function (x, S) { return dbList(S).map(function (d) { return [d.name, d.id, prop(d.db, 'created', MADE), prop(d.db, 'compat', 160), files(d.db)[0].path]; }); }); T.SYSVIEWS['master.dbo'] = { sysdatabases: T.SYSVIEWS.sys.sysdatabases };
  view('master.dbo', 'spt_values', 'name, number i, type c2, low i, high i, status i', function () { var o = [], i; for (i = 0; i < 2048; i++) o.push([null, i, 'P', Math.floor(i / 8) + 1, 1 << i % 8, 0]); return o; });
  F('DATABASEPROPERTYEX', 2, 2, NAME, function (S, a) {
    var d = T.sysDb(S, a[0]), db = d, p = low(a[1]); if (!d) return null; var st = prop(db, 'state', 'ONLINE'), chk = S.server && S.server.checks[low(db.name)];
    var v = { recovery: recovery(db), status: st, useraccess: prop(db, 'access', 'MULTI_USER'), updateability: db.readonly || prop(db, 'standby') ? 'READ_ONLY' : 'READ_WRITE', collation: prop(db, 'collation', COLL), version: 957, isautoclose: opt(db, 'AUTO_CLOSE'), isautoshrink: opt(db, 'AUTO_SHRINK'), isautocreatestatistics: opt(db, 'AUTO_CREATE_STATISTICS'), isautoupdatestatistics: opt(db, 'AUTO_UPDATE_STATISTICS'), isinstandby: yes(prop(db, 'standby')), ispublished: yes(prop(db, 'published')), isfulltextenabled: 1, comparisonstyle: 196609, lcid: 1049, lastgoodcheckdbtime: chk ? T.fmtDateTime(chk) : '1900-01-01 00:00:00.000', edition: null, sqlsortorder: 0, isquotedidentifiersenabled: opt(db, 'QUOTED_IDENTIFIER'), isansinullsenabled: opt(db, 'ANSI_NULLS'), isrecursivetriggersenabled: opt(db, 'RECURSIVE_TRIGGERS'), istornpagedetectionenabled: 0 }[p];
    return v === undefined || v === null ? null : String(v);
  });
  F('ORIGINAL_DB_NAME', 0, 0, NAME, function (S) { return S.home && S.home.name || S.db.name; }); delete T.NOFN.CONNECTIONPROPERTY;
  F('CONNECTIONPROPERTY', 1, 1, NAME, function (S, a) { return { net_transport: 'Shared memory', protocol_type: 'TSQL', auth_scheme: 'NTLM', local_net_address: null, local_tcp_port: null, client_net_address: '<local machine>', physical_net_transport: 'Shared memory' }[low(a[0])] || null; });
  F('DATABASEPROPERTY', 2, 2, INT, function (S, a) { var d = T.sysDb(S, a[0]), p = low(a[1]); if (!d) return null; return { isreadonly: yes(d.readonly), issingleuser: yes(prop(d, 'access') === 'SINGLE_USER'), isoffline: yes(prop(d, 'state') === 'OFFLINE'), isinload: yes(prop(d, 'state') === 'RESTORING'), istruncLog: yes(recovery(d) === 'SIMPLE'), version: 957 }[p]; });
  F('FILE_ID,FILE_IDEX', 1, 1, INT, function (S, a) { var f = first(files(S.db), function (x) { return same(x.name, a[0]); }); return f ? f.id : null; }); F('FILE_NAME', 1, 1, NAME, function (S, a) { var f = first(files(S.db), function (x) { return x.id === a[0]; }); return f ? f.name : null; });
  F('FILEGROUP_NAME', 1, 1, NAME, function (S, a) { var f = first(groups(S.db), function (x) { return x.id === a[0]; }); return f ? f.name : null; }); F('FILEGROUP_ID', 1, 1, INT, function (S, a) { var f = first(groups(S.db), function (x) { return same(x.name, a[0]); }); return f ? f.id : null; });
  F('FILEPROPERTY', 2, 2, INT, function (S, a) { var f = first(files(S.db), function (x) { return same(x.name, a[0]); }), p = low(a[1]); if (!f) return null; return { spaceused: f.type === 'LOG' ? Math.ceil(logUsed(S, S.db) / 8192) : Math.min(f.size * 128, dbPages(S.db)), isreadonly: 0, isprimaryfile: yes(f.id === 1), islogfile: yes(f.type === 'LOG') }[p]; });

  /* ---------- sp_configure ---------- */
  // [номер, имя, по умолчанию, минимум, максимум, меняется без перезапуска, дополнительный]
  var CONFIG = [
    [101, 'recovery interval (min)', 0, 0, 32767, 1, 1], [103, 'user connections', 0, 0, 32767, 0, 1], [106, 'locks', 0, 5000, 2147483647, 0, 1], [107, 'open objects', 0, 0, 2147483647, 0, 1], [109, 'fill factor (%)', 0, 0, 100, 0, 1], [115, 'nested triggers', 1, 0, 1, 1, 0], [117, 'remote access', 1, 0, 1, 0, 0], [124, 'default language', 21, 0, 9999, 1, 0], [400, 'cross db ownership chaining', 0, 0, 1, 1, 0], [503, 'max worker threads', 0, 128, 65535, 1, 1],
    [505, 'network packet size (B)', 4096, 512, 32767, 1, 1], [518, 'show advanced options', 0, 0, 1, 1, 0], [542, 'remote proc trans', 0, 0, 1, 1, 0], [544, 'c2 audit mode', 0, 0, 1, 0, 1], [1126, 'default full-text language', 1049, 0, 2147483647, 1, 1], [1127, 'two digit year cutoff', 2049, 1753, 9999, 1, 1], [1505, 'index create memory (KB)', 0, 704, 2147483647, 1, 1], [1517, 'priority boost', 0, 0, 1, 0, 1], [1519, 'remote login timeout (s)', 10, 0, 2147483647, 1, 0], [1520, 'remote query timeout (s)', 600, 0, 2147483647, 1, 0],
    [1531, 'cursor threshold', -1, -1, 2147483647, 1, 1], [1532, 'set working set size', 0, 0, 1, 0, 1], [1534, 'user options', 0, 0, 32767, 1, 0], [1535, 'affinity mask', 0, -2147483648, 2147483647, 1, 1], [1536, 'max text repl size (B)', 65536, -1, 2147483647, 1, 0], [1537, 'media retention', 0, 0, 365, 1, 1], [1538, 'cost threshold for parallelism', 5, 0, 32767, 1, 1], [1539, 'max degree of parallelism', 0, 0, 32767, 1, 1], [1540, 'min memory per query (KB)', 1024, 512, 2147483647, 1, 1], [1541, 'query wait (s)', -1, -1, 2147483647, 1, 1],
    [1543, 'min server memory (MB)', 0, 0, 2147483647, 1, 1], [1544, 'max server memory (MB)', 2147483647, 128, 2147483647, 1, 1], [1545, 'query governor cost limit', 0, 0, 2147483647, 1, 1], [1546, 'lightweight pooling', 0, 0, 1, 0, 1], [1547, 'scan for startup procs', 0, 0, 1, 0, 1], [1550, 'affinity I/O mask', 0, -2147483648, 2147483647, 0, 1], [1555, 'transform noise words', 0, 0, 1, 1, 1], [1556, 'precompute rank', 0, 0, 1, 1, 1], [1557, 'PH timeout (s)', 60, 1, 3600, 1, 1], [1562, 'clr enabled', 0, 0, 1, 1, 0],
    [1563, 'max full-text crawl range', 4, 0, 256, 1, 1], [1568, 'default trace enabled', 1, 0, 1, 1, 1], [1569, 'blocked process threshold (s)', 0, 0, 86400, 1, 1], [1570, 'in-doubt xact resolution', 0, 0, 2, 1, 1], [1576, 'remote admin connections', 0, 0, 1, 1, 0], [1577, 'common criteria compliance enabled', 0, 0, 1, 0, 1], [1578, 'EKM provider enabled', 0, 0, 1, 1, 1], [1579, 'backup compression default', 0, 0, 1, 1, 0], [1580, 'filestream access level', 0, 0, 2, 1, 0], [1581, 'optimize for ad hoc workloads', 0, 0, 1, 1, 1], [1582, 'access check cache bucket count', 0, 0, 65536, 1, 1], [1583, 'access check cache quota', 0, 0, 2147483647, 1, 1],
    [1584, 'backup checksum default', 0, 0, 1, 1, 0], [1585, 'automatic soft-NUMA disabled', 0, 0, 1, 0, 1], [1586, 'external scripts enabled', 0, 0, 1, 1, 0], [1587, 'clr strict security', 1, 0, 1, 1, 1], [1589, 'tempdb metadata memory-optimized', 0, 0, 1, 0, 1], [1591, 'ADR cleaner retry timeout (min)', 15, 0, 32767, 1, 1], [16384, 'Agent XPs', 1, 0, 1, 1, 1], [16386, 'Database Mail XPs', 0, 0, 1, 1, 1], [16387, 'SMO and DMO XPs', 1, 0, 1, 1, 1], [16388, 'Ole Automation Procedures', 0, 0, 1, 1, 1], [16390, 'xp_cmdshell', 0, 0, 1, 1, 1], [16391, 'Ad Hoc Distributed Queries', 0, 0, 1, 1, 1], [16393, 'contained database authentication', 0, 0, 1, 1, 0], [16394, 'hadoop connectivity', 0, 0, 7, 1, 0], [16397, 'allow polybase export', 0, 0, 1, 1, 0]
  ].sort(function (a, b) { return low(a[1]) < low(b[1]) ? -1 : 1; });
  function config(S, n) { return srv(S).config[n].run; }
  proc('sp_configure', function (S, a, line) {
    var n = arg(a, '@configname', 0), v = a.get('@configvalue', 1), c = srv(S).config, adv = c['show advanced options'].run, l, x, old;
    function row(q) { return [q[1], q[3], q[4], c[q[1]].v, c[q[1]].run]; } var COLS = 'name, minimum i, maximum i, config_value i, run_value i';
    if (!n) { out(S, COLS, CONFIG.filter(function (q) { return adv || !q[6]; }).map(row)); return 0; }
    l = CONFIG.filter(function (q) { return same(q[1], n); }); if (!l.length) l = CONFIG.filter(function (q) { return low(q[1]).indexOf(low(n)) === 0 && (adv || !q[6]); }); if (l.length > 1) throw E(15124, 'Параметр конфигурации "' + n + '" не является уникальным.', line);
    if (!l.length || (l[0][6] && !adv)) throw E(15123, 'Параметр конфигурации "' + n + '" не существует, или он может быть дополнительным параметром.', line, l.length ? 'Это дополнительный параметр. Сначала включите их показ: EXEC sp_configure \'show advanced options\', 1; RECONFIGURE;' : 'Список параметров: EXEC sp_configure; или SELECT name FROM sys.configurations;');
    x = l[0]; if (v === undefined || v === null) { out(S, COLS, [row(x)]); return 0; } v = Number(v); wr(S); needSrv(S, 'ALTER SETTINGS', line);
    if (isNaN(v) || ((v < x[3] || v > x[4]) && !(v === 0 && x[2] === 0))) throw E(15129, '"' + v + '" не является допустимым значением параметра конфигурации "' + x[1] + '".', line, 'Допустимо от ' + x[3] + ' до ' + x[4] + '.');
    old = c[x[1]].v; c[x[1]] = { v: v, run: c[x[1]].run }; say(S, 'Параметр конфигурации "' + x[1] + '" изменен с ' + old + ' на ' + v + '. Выполните инструкцию RECONFIGURE для установки.'); return 0;
  });
  T.addStatement('RECONFIGURE', function (t) { this.i++; var n = { type: 'reconfigure', line: t.line }; if (this.isKw('WITH')) { this.i++; this.expectWord('OVERRIDE'); n.over = true; } return n; }, function (st, S) {
    noTran(S, 'CONFIG', 574, st.line); wr(S); needSrv(S, 'ALTER SETTINGS', st.line, E(5812, 'У вас нет разрешения на выполнение инструкции RECONFIGURE.', st.line)); var c = srv(S).config, wait = [];
    if (c['min server memory (MB)'].v > c['max server memory (MB)'].v) throw E(5831, 'Минимальное значение памяти сервера (' + c['min server memory (MB)'].v + ') должно быть меньше или равно максимальному значению (' + c['max server memory (MB)'].v + ').', st.line);
    if (!st.over && c['recovery interval (min)'].v > 60) throw E(5807, 'Значения интервала восстановления выше 60 минут использовать не рекомендуется. Чтобы принудительно установить эту конфигурацию, используйте инструкцию RECONFIGURE WITH OVERRIDE.', st.line);
    CONFIG.forEach(function (x) { var y = c[x[1]]; if (y.v === y.run) return; if (x[5]) { c[x[1]] = { v: y.v, run: y.v }; errlog(S, 'Configuration option \'' + x[1] + '\' changed from ' + y.run + ' to ' + y.v + '. Run the RECONFIGURE statement to install.'); } else wait.push(x[1]); });
    if (wait.length) note(S, 'параметр «' + wait.join('», «') + '» вступит в силу только после перезапуска службы SQL Server (run_value пока прежний).');
  });
  V('configurations', 'configuration_id i, name, value i, minimum i, maximum i, value_in_use i, description m, is_dynamic b, is_advanced b', function (db, S) { var c = srv(S).config; return CONFIG.slice().sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return [x[0], x[1], c[x[1]].v, x[3], x[4], c[x[1]].run, x[1], x[5], x[6]]; }); });
  function offXp(S, name, line) { if (config(S, name)) return; throw E(15281, 'SQL Server заблокировал доступ к компоненту "' + name + '", поскольку он отключен в результате настройки конфигурации безопасности сервера. Системный администратор может разрешить использование "' + name + '" при помощи процедуры sp_configure.', line, 'EXEC sp_configure \'show advanced options\', 1; RECONFIGURE; EXEC sp_configure \'' + name + '\', 1; RECONFIGURE;'); }

  /* ---------- Сведения о сервере ---------- */
  var SPROP = { productversion: '16.0.4165.4', productmajorversion: '16', productminorversion: '0', productbuild: '4165', productlevel: 'RTM', productupdatelevel: 'CU16', edition: 'Developer Edition (64-bit)', editionid: -2117995310, engineedition: 3, servername: SRV, machinename: SRV, computernamephysicalnetbios: SRV, instancename: null, instancedefaultdatapath: DATA, instancedefaultlogpath: DATA, instancedefaultbackuppath: BACKUPS, errorlogfilename: LOGDIR + 'ERRORLOG', collation: COLL, collationid: 53269, lcid: 1049, isclustered: 0, ishadrenabled: 0, hadrmanagerstatus: 2, isintegratedsecurityonly: 0, isfulltextinstalled: 1, issingleuser: 0, islocaldb: 0, isxtpsupported: 1, ispolybaseinstalled: 0, isadvancedanalyticsinstalled: 0, istempdbmetadatamemoryoptimized: 0, processid: 4242, numlicenses: null, licensetype: 'DISABLED', sqlcharsetname: 'cp1251', sqlsortordername: 'nocase_cyr', buildclrversion: 'v4.0.30319', comparisonstyle: 196609, resourceversion: '16.00.4165' };
  T.FN.SERVERPROPERTY = { min: 1, max: 1, compile: function (a, node, C) { // тип результата зависит от свойства
    var lit = node.args[0].type === 'lit' ? SPROP[low(node.args[0].value)] : '', num = typeof lit === 'number';
    return { type: num ? TY.int() : TY.str(128, true), fn: function (ctx) { var k = a[0].fn(ctx), v = k === null ? null : SPROP[low(k)]; if (low(k) === 'ishadrenabled') v = srv(C.session).hadr ? 1 : 0; return v === undefined || v === null ? null : num ? v : String(v); } };
  } };
  T.addSysvar('@@SERVERNAME', NAME, function () { return SRV; }); T.addSysvar('@@SPID', function () { return TY.int('smallint'); }, function () { return SPID; });
  T.addSysvar('@@CONNECTIONS', INT, function () { return 128; }); T.addSysvar('@@CPU_BUSY', INT, function () { return 3120; }); T.addSysvar('@@IDLE', INT, function () { return 914200; }); T.addSysvar('@@IO_BUSY', INT, function () { return 870; });
  T.addSysvar('@@TOTAL_READ', INT, function () { return 18240; }); T.addSysvar('@@TOTAL_WRITE', INT, function () { return 5120; }); T.addSysvar('@@TOTAL_ERRORS', INT, function () { return 0; }); T.addSysvar('@@TIMETICKS', INT, function () { return 31250; }); T.addSysvar('@@PACK_RECEIVED', INT, function () { return 640; }); T.addSysvar('@@PACK_SENT', INT, function () { return 720; });
  function up_ms(S) { return Math.max(1, S.now - STARTED); }
  V('dm_os_sys_info', 'cpu_ticks g, ms_ticks g, cpu_count i, hyperthread_ratio i, physical_memory_kb g, virtual_memory_kb g, committed_kb g, committed_target_kb g, visible_target_kb g, max_workers_count i, scheduler_count i, sqlserver_start_time_ms_ticks g, sqlserver_start_time d, affinity_type i, affinity_type_desc, virtual_machine_type i, virtual_machine_type_desc, sql_memory_model i, sql_memory_model_desc, socket_count i, cores_per_socket i, numa_node_count i', function (db, S) { var t = Math.min(12582912, config(S, 'max server memory (MB)') * 1024); return [[up_ms(S) * 2400, up_ms(S) + 60000, 8, 8, 16777216, 137438953344, 1843200, t, t, 576, 8, 60000, STARTED, 2, 'AUTO', 1, 'HYPERVISOR', 1, 'CONVENTIONAL', 1, 8, 1]]; });
  V('dm_server_services', 'servicename m, startup_type i, startup_type_desc, status i, status_desc, process_id i, last_startup_time d, service_account, filename m, is_clustered c2, cluster_nodename, instant_file_initialization_enabled c2', function () { return [['SQL Server (MSSQLSERVER)', 2, 'Automatic', 4, 'Running', 4242, STARTED, 'NT Service\\MSSQLSERVER', '"C:\\SQL\\Binn\\sqlservr.exe" -sMSSQLSERVER', 'N', null, 'Y'], ['SQL Server Agent (MSSQLSERVER)', 2, 'Automatic', 4, 'Running', 4310, STARTED + 4000, 'NT Service\\SQLSERVERAGENT', '"C:\\SQL\\Binn\\SQLAGENT.EXE" -i MSSQLSERVER', 'N', null, 'N']]; });
  V('dm_os_host_info', 'host_platform, host_distribution, host_release, host_service_pack_level, host_sku i, os_language_version i', function () { return [['Windows', 'Windows Server 2022 Standard', '10.0', '', 7, 1049]]; });
  V('dm_os_sys_memory', 'total_physical_memory_kb g, available_physical_memory_kb g, total_page_file_kb g, available_page_file_kb g, system_memory_state_desc', function () { return [[16777216, 9437184, 19398656, 11534336, 'Available physical memory is high']]; });
  V('dm_os_process_memory', 'physical_memory_in_use_kb g, locked_page_allocations_kb g, page_fault_count g, memory_utilization_percentage i, process_physical_memory_low b, process_virtual_memory_low b', function () { return [[1896448, 0, 512340, 100, 0, 0]]; });
  T.SYSTVF['sys.dm_os_volume_stats'] = { cols: 'database_id i, file_id i, volume_mount_point, volume_id, logical_volume_name, file_system_type, total_bytes g, available_bytes g', rows: function (a, db, S) { var d = first(dbList(S), function (x) { return x.id === a[0]; }), f = d && first(files(d.db), function (x) { return x.id === a[1]; }); if (!f) return []; var L = up(f.path[0]); return [[d.id, f.id, L + ':\\', guid('vol' + L), { C: 'System', D: 'Data', E: 'Backup' }[L] || 'Data', 'NTFS', 536870912000, { C: 128849018880, D: 322122547200, E: 408021893120 }[L] || 1e11]]; } };
  proc('xp_fixeddrives', function (S) { out(S, 'drive, MB~free i', [['C', 122880], ['D', 307200], ['E', 389120]]); });
  proc('xp_msver', function (S) { out(S, 'Index i, Name, Internal_Value i, Character_Value', [[1, 'ProductName', null, 'Microsoft SQL Server'], [2, 'ProductVersion', 1048576, '16.0.4165.4'], [3, 'Language', 1049, 'русский'], [15, 'WindowsVersion', 1310720, '10.0 (20348)'], [16, 'ProcessorCount', 8, '8'], [19, 'PhysicalMemory', 16384, '16384 (17179869184)']]); });

  /* ---------- sp_help и другие справки ---------- */
  function kb(pages) { return pages * 8 + ' KB'; }
  proc('sp_databases', function (S) { out(S, 'DATABASE_NAME, DATABASE_SIZE i, REMARKS', dbList(S).map(function (d) { return [d.name, dbMb(d.db) * 1024, null]; })); });
  proc('sp_helpdb', function (S, a, line) {
    var n = arg(a, '@dbname', 0), l = dbList(S).filter(function (d) { return !n || same(d.name, n); }); if (!l.length) throw E(15010, 'База данных "' + n + '" не существует. Укажите допустимое имя базы данных. Список доступных баз данных см. в представлении sys.databases.', line);
    out(S, 'name, db_size, owner, dbid s, created, status m, compatibility_level t', l.map(function (d) { var db = d.db, c = new Date(prop(db, 'created', MADE)); return [d.name, pad(money2(dbMb(db)), 10, ' ') + ' MB', dbOwner(db), d.id, ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][c.getUTCMonth()] + ' ' + pad(c.getUTCDate(), 2, ' ') + ' ' + c.getUTCFullYear(), 'Status=' + prop(db, 'state', 'ONLINE') + ', Updateability=' + (db.readonly ? 'READ_ONLY' : 'READ_WRITE') + ', UserAccess=' + prop(db, 'access', 'MULTI_USER') + ', Recovery=' + recovery(db) + ', Version=957, Collation=' + prop(db, 'collation', COLL) + ', SQLSortOrder=0' + (opt(db, 'AUTO_CREATE_STATISTICS') ? ', IsAutoCreateStatistics' : '') + (opt(db, 'AUTO_UPDATE_STATISTICS') ? ', IsAutoUpdateStatistics' : '') + ', IsFullTextEnabled', prop(db, 'compat', 160)]; }));
    if (n) helpFiles(S, l[0].db);
  });
  function helpFiles(S, db, n) { out(S, 'name, fileid s, filename m, filegroup, size, maxsize, growth, usage', files(db).filter(function (f) { return !n || same(f.name, n); }).map(function (f) { return [f.name, f.id, f.path, f.type === 'LOG' ? null : (first(groups(db), function (g) { return g.id === f.fg; }) || {}).name, f.size * 1024 + ' KB', f.max < 0 ? 'Unlimited' : f.max * 1024 + ' KB', f.growth && f.growth.pct ? f.growth.pct + '%' : f.growth * 1024 + ' KB', f.type === 'LOG' ? 'log only' : 'data only']; })); }
  proc('sp_helpfile', function (S, a) { helpFiles(S, S.db, arg(a, '@filename', 0)); });
  proc('sp_helpfilegroup', function (S) { out(S, 'groupname, groupid s, filecount i', groups(S.db).map(function (g) { return [g.name, g.id, files(S.db).filter(function (f) { return f.fg === g.id; }).length]; })); });
  proc('sp_renamedb', function (S, a, line) { RUN.alterdatabase({ name: arg(a, '@dbname', 0), rename: arg(a, '@newname', 1), line: line }, S); });
  proc('sp_detach_db', function (S, a, line) { var d = dbByName(S, arg(a, '@dbname', 0), line), l = { tables: d.tables, objs: d.objs, readonly: d.readonly }, f = files(d); RUN.dropdatabase({ names: [d.name], line: line }, S); f.forEach(function (x) { srv(S).detached[low(x.path)] = l; }); });
  proc('sp_dbcmptlevel', function (S, a, line) { RUN.alterdatabase({ name: arg(a, '@dbname', 0, S.db.name), set: { list: [{ k: 'COMPATIBILITY_LEVEL', v: { v: +arg(a, '@new_cmptlevel', 1), text: arg(a, '@new_cmptlevel', 1) } }] }, line: line }, S); });
  // Объект по имени строкой
  function objBy(S, name, line, num) {
    var p = new T.Parser(String(name)).parseObjectName().parts, db = p.length > 2 && p[p.length - 3] ? T.sysDb(S, p[p.length - 3]) : S.db, s; if (p.length > 2 && db !== S.db) throw E(15250, 'Компонент имени базы данных в квалификаторе объекта должен быть именем текущей базы данных.', line, 'Переключитесь в нужную базу: USE …;');
    s = p[p.length - 1][0] === '#' ? (S.temps[low(p[p.length - 1])] ? { kind: 'table', x: S.temps[low(p[p.length - 1])], schema: 'dbo', name: S.temps[low(p[p.length - 1])].name, temp: true } : null) : securable(S, db, p); if (s && s.sys) s = null;
    if (!s) throw E(num || 15009, 'Объект "' + name + '" не существует в базе данных "' + db.name + '" или недопустим для этой операции.', line, 'Имя вместе со схемой берут в апострофы: EXEC sp_help \'dbo.Clients\'; Список объектов: SELECT name FROM sys.objects;'); s.db = db; return s;
  }
  function idxDesc(x) { return (x.clustered ? 'clustered' : 'nonclustered') + (x.disabled ? ', disabled' : '') + (x.unique ? ', unique' : '') + (x.pk ? ', primary key' : x.uq ? ', unique key' : '') + ' located on ' + (x.src && x.src.on || 'PRIMARY'); }
  function idxKeys(x) { return x.cols.map(function (c) { return c.name + (c.desc ? '(-)' : ''); }).join(', '); }
  function helpIndex(S, t) { var l = T.tableIndexes(t).filter(function (x) { return x.name; }).sort(function (a, b) { return low(a.name) < low(b.name) ? -1 : 1; }); if (!l.length) { say(S, 'У объекта "' + t.name + '" нет индексов, либо у вас нет разрешений.'); return; } out(S, 'index_name, index_description m, index_keys m', l.map(function (x) { return [x.name, idxDesc(x), idxKeys(x)]; })); }
  function helpCons(S, db, t) {
    var o = [];
    (t.checks || []).forEach(function (c) { o.push(['CHECK on table', c.name, '(n/a)', '(n/a)', c.disabled ? 'Disabled' : 'Enabled', 'Is_For_Replication', c.text]); });
    t.columns.forEach(function (c) { if (c.def) o.push(['DEFAULT on column ' + c.name, c.def.name, '(n/a)', '(n/a)', '(n/a)', '(n/a)', c.def.text]); });
    (t.fks || []).forEach(function (f) { o.push(['FOREIGN KEY', f.name, low(f.onDelete).replace(/^./, up).replace(' a', ' A'), low(f.onUpdate).replace(/^./, up).replace(' a', ' A'), f.disabled ? 'Disabled' : 'Enabled', 'Is_For_Replication', f.cols.join(', ')]); o.push([' ', ' ', ' ', ' ', ' ', ' ', 'REFERENCES ' + db.name + '.' + f.ref.schema + '.' + f.ref.table + ' (' + f.refCols.join(', ') + ')']); });
    (t.keys || []).forEach(function (k) { o.push([(k.kind === 'PK' ? 'PRIMARY KEY' : 'UNIQUE') + (k.clustered ? ' (clustered)' : ' (non-clustered)'), k.name, '(n/a)', '(n/a)', '(n/a)', '(n/a)', k.cols.join(', ')]); });
    if (o.length) out(S, 'constraint_type, constraint_name, delete_action, update_action, status_enabled, status_for_replication, constraint_keys m', o); else say(S, 'Нет ограничений, определенных для объекта "' + t.name + '", либо у вас нет разрешений.');
    var refs = []; vals(db.tables).forEach(function (x) { (x.fks || []).forEach(function (f) { if (T.tableKey(f.ref.schema, f.ref.table) === T.tableKey(t.schema, t.name)) refs.push([db.name + '.' + T.tableSchema(x) + '.' + x.name + ': ' + f.name]); }); });
    if (refs.length) out(S, 'Table~is~referenced~by~foreign~key m', refs); else say(S, 'Нет внешних ключей, ссылающихся на таблицу "' + t.name + '", либо у вас нет разрешений.');
  }
  var KINDN = { table: 'user table', view: 'view', proc: 'stored procedure', func: 'scalar function', trigger: 'trigger', seq: 'sequence object', syn: 'synonym' };
  proc('sp_help', function (S, a, line) {
    var n = arg(a, '@objname', 0), s, t, db, idc; if (!n) { out(S, 'Name, Owner, Object_type', T.SYSVIEWS.sys.objects.rows(S.db, S).map(function (r) { return [r[0], 'dbo', { U: 'user table', V: 'view', P: 'stored procedure', TR: 'trigger', PK: 'primary key cns', UQ: 'unique key cns', F: 'foreign key cns', C: 'check cns', D: 'default (maybe cns)', FN: 'scalar function', IF: 'inline function', TF: 'table function', SO: 'sequence object', SN: 'synonym' }[r[4].trim()] || low(r[5])]; })); return; }
    s = objBy(S, n, line); db = s.db; t = s.x; out(S, 'Name, Owner, Type, Created_datetime d', [[s.name, ownerOf(db, s.t || { cls: 'S', id: 'dbo' }), KINDN[s.x.kind || s.kind] || KINDN[s.kind], t.created || MADE]]);
    if (s.x.params) { if (s.x.params.length) out(S, 'Parameter_name, Type, Length i, Prec i, Scale i, Param_order i, Collation', s.x.params.map(function (p, i) { var d = T.declaredType({ type: p.type || TY.int(), decl: p.decl }); return [p.name, p.ttype ? p.ttype.name : d.name, d.bytes, d.sysPrec || d.len, d.sysScale, i + 1, d.len !== null ? COLL : null]; })); return; }
    if (s.kind !== 'table' && !s.x.query) return; var cols = s.kind === 'table' ? t.columns : T.viewCols(t, db, S);
    out(S, 'Column_name, Type, Computed, Length i, Prec, Scale, Nullable, TrimTrailingBlanks, FixedLenNullInSource, Collation', cols.map(function (c, i) { var d = T.declaredType(c), st = c.type.kind === 'str'; return [c.name, d.name, c.comp ? 'yes' : 'no', d.bytes, d.prec === null || st ? '     ' : String(d.sysPrec), d.scale === null ? '     ' : String(d.sysScale), s.kind === 'table' && !T.isNullable(t, i) ? 'no' : 'yes', st ? 'no' : '(n/a)', st ? 'no' : '(n/a)', st ? COLL : null]; }));
    if (s.kind !== 'table') return; idc = first(t.columns, function (c) { return c.ident; }); out(S, 'Identity, Seed i, Increment i, Not~For~Replication i', [idc ? [idc.name, idc.ident.seed, idc.ident.inc, 0] : ['Не определен столбец идентификатора.', null, null, null]]); out(S, 'RowGuidCol', [['Не определен столбец rowguidcol.']]); out(S, 'Data_located_on_filegroup', [[t.filegroup || (t.partition && t.partition.scheme) || 'PRIMARY']]); helpIndex(S, t); helpCons(S, db, t);
  });
  proc('sp_helptext', function (S, a, line) {
    var n = arg(a, '@objname', 0), s = objBy(S, n, line), txt = s.x.text; if (s.kind === 'table' || !txt) throw E(15197, 'Для объекта "' + n + '" нет текста.', line, 'Текст есть у представлений, процедур, функций и триггеров. Устройство таблицы показывает sp_help.');
    if (s.x.encrypted) { say(S, 'Текст объекта "' + n + '" зашифрован.'); return; } if (S.actx) { var tok = token(S, s.db); if (!tok.sys && !can(S, s.db, tok, 'VIEW DEFINITION', s.t)) throw E(15197, 'Для объекта "' + n + '" нет текста.', line, 'Нужно право VIEW DEFINITION.'); }
    out(S, 'Text m', String(txt).split(/\r?\n/).map(function (x) { return [x]; }));
  });
  proc('sp_helpindex', function (S, a, line) { var s = objBy(S, arg(a, '@objname', 0), line); if (s.kind !== 'table') { say(S, 'У объекта "' + arg(a, '@objname', 0) + '" нет индексов, либо у вас нет разрешений.'); return; } helpIndex(S, s.x); });
  proc('sp_helpconstraint', function (S, a, line) { var s = objBy(S, arg(a, '@objname', 0), line); if (s.kind !== 'table') throw E(15009, 'Объект "' + arg(a, '@objname', 0) + '" не является таблицей.', line); out(S, 'Object~Name', [[s.schema + '.' + s.name]]); helpCons(S, s.db, s.x); });
  proc('sp_helptrigger', function (S, a, line) { var s = objBy(S, arg(a, '@tabname', 0), line), k = low(s.schema + '.' + s.name); out(S, 'trigger_name, trigger_owner, isupdate i, isdelete i, isinsert i, isafter i, isinsteadof i, trigger_schema', T.sysMods(s.db, 'trigger').filter(function (m) { return m.onKey === k; }).map(function (m) { function e(x) { return yes(m.events.indexOf(x) >= 0); } return [m.name, 'dbo', e('UPDATE'), e('DELETE'), e('INSERT'), yes(!m.instead), yes(m.instead), m.schema]; })); });
  proc('sp_columns', function (S, a) {
    var n = low(arg(a, '@table_name', 0)), db = S.db, o = [], re = T.likeToRegex ? T.likeToRegex(String(n)) : null, OD = { int: 4, bigint: -5, smallint: 5, tinyint: -6, bit: -7, decimal: 3, numeric: 2, money: 3, float: 6, real: 7, date: -9, datetime: 93, datetime2: -9, time: -9, varchar: 12, nvarchar: -9, char: 1, nchar: -8, uniqueidentifier: -11 };
    T.sysTables(db).forEach(function (x) { if (low(x.t.name) !== n && !(re && re.test(low(x.t.name)))) return; x.t.columns.forEach(function (c, i) { var d = T.declaredType(c), nul = T.isNullable(x.t, i); if (arg(a, '@column_name', 3) && !same(arg(a, '@column_name', 3), c.name)) return; o.push([db.name, x.schema, x.t.name, c.name, OD[d.name] || 12, d.name + (c.ident ? ' identity' : ''), d.len !== null ? d.len : d.sysPrec || 0, d.bytes, d.scale, d.prec === null ? null : 10, yes(nul), null, c.def ? c.def.text : null, OD[d.name] || 12, null, d.len !== null ? d.bytes : null, i + 1, nul ? 'YES' : 'NO', T.TYPE_ID[d.name] || 0]); }); });
    out(S, 'TABLE_QUALIFIER, TABLE_OWNER, TABLE_NAME, COLUMN_NAME, DATA_TYPE s, TYPE_NAME, PRECISION i, LENGTH i, SCALE s, RADIX s, NULLABLE s, REMARKS, COLUMN_DEF m, SQL_DATA_TYPE s, SQL_DATETIME_SUB s, CHAR_OCTET_LENGTH i, ORDINAL_POSITION i, IS_NULLABLE, SS_DATA_TYPE t', o);
  });
  proc('sp_tables', function (S, a) { var n = arg(a, '@table_name', 0), ty = arg(a, '@table_type', 3), re = n && T.likeToRegex(low(n)); out(S, 'TABLE_QUALIFIER, TABLE_OWNER, TABLE_NAME, TABLE_TYPE, REMARKS', T.sysTables(S.db).map(function (x) { return [S.db.name, x.schema, x.t.name, 'TABLE', null]; }).concat(T.sysMods(S.db, 'view').map(function (m) { return [S.db.name, m.schema, m.name, 'VIEW', null]; })).filter(function (r) { return (!re || re.test(low(r[2]))) && (!ty || low(ty).indexOf("'" + low(r[3]) + "'") >= 0); })); });
  proc('sp_stored_procedures', function (S) { out(S, 'PROCEDURE_QUALIFIER, PROCEDURE_OWNER, PROCEDURE_NAME, NUM_INPUT_PARAMS i, NUM_OUTPUT_PARAMS i, NUM_RESULT_SETS i, REMARKS, PROCEDURE_TYPE s', T.sysMods(S.db).filter(function (m) { return m.kind === 'proc' || m.kind === 'func'; }).map(function (m) { return [S.db.name, m.schema, m.name + (m.kind === 'proc' ? ';1' : ';0'), -1, -1, -1, null, 2]; })); });
  proc('sp_pkeys', function (S, a, line) { var s = objBy(S, (arg(a, '@table_owner', 1) ? arg(a, '@table_owner', 1) + '.' : '') + arg(a, '@table_name', 0), line), k = first(s.x.keys || [], function (x) { return x.kind === 'PK'; }); out(S, 'TABLE_QUALIFIER, TABLE_OWNER, TABLE_NAME, COLUMN_NAME, KEY_SEQ s, PK_NAME', k ? k.cols.map(function (c, i) { return [s.db.name, s.schema, s.name, c, i + 1, k.name]; }) : []); });
  proc('sp_fkeys', function (S, a, line) { var pt = arg(a, '@pktable_name', 0), ft = arg(a, '@fktable_name', 3), o = []; T.sysTables(S.db).forEach(function (x) { (x.t.fks || []).forEach(function (f) { if ((!pt || same(f.ref.table, pt)) && (!ft || same(x.t.name, ft))) f.cols.forEach(function (c, i) { o.push([S.db.name, f.ref.schema, f.ref.table, f.refCols[i], S.db.name, x.schema, x.t.name, c, i + 1, f.name]); }); }); }); if (!pt && !ft) throw E(15252, 'Необходимо указать имя таблицы первичного или внешнего ключа.', line); out(S, 'PKTABLE_QUALIFIER, PKTABLE_OWNER, PKTABLE_NAME, PKCOLUMN_NAME, FKTABLE_QUALIFIER, FKTABLE_OWNER, FKTABLE_NAME, FKCOLUMN_NAME, KEY_SEQ s, FK_NAME', o); });
  proc('sp_depends', function (S, a, line) {
    var s = objBy(S, arg(a, '@objname', 0), line), ids = {}, dep = T.SYSVIEWS.sys.sql_expression_dependencies.rows(s.db, S), me = s.x.id, on, by; T.sysMods(s.db).forEach(function (m) { ids[m.id] = m; });
    on = dep.filter(function (d) { return d[0] === me; }).map(function (d) { var r = securable(S, s.db, [d[1], d[2]]); var t = r && r.kind === 'table' ? r.x : null, cs = t && s.x.text ? t.columns.filter(function (c) { return new RegExp('(^|[^\\wа-яё])' + c.name.replace(/[^\wа-яё]/gi, '\\$&') + '(?![\\wа-яё])', 'i').test(s.x.text); }) : []; return (cs.length ? cs : [{ name: null }]).map(function (c) { return [d[1] + '.' + d[2], r ? KINDN[r.x.kind || r.kind] : null, 'no', 'yes', c.name]; }); }).reduce(function (m, x) { return m.concat(x); }, []); by = dep.filter(function (d) { return same(d[2], s.name) && same(d[1], s.schema); }).map(function (d) { return [ids[d[0]].schema + '.' + ids[d[0]].name, KINDN[ids[d[0]].kind]]; });
    if (!on.length && !by.length) { say(S, 'Объект не ссылается ни на один объект, и ни один объект не ссылается на него.'); return; } if (on.length) { say(S, 'В текущей базе данных указанный объект ссылается на следующее:'); out(S, 'name, type, updated, selected, column', on); } if (by.length) { say(S, 'В текущей базе данных на указанный объект ссылаются следующие объекты:'); out(S, 'name, type', by); }
  });
  proc('sp_spaceused', function (S, a, line) {
    var n = arg(a, '@objname', 0), db = S.db, s, p, d = 0, ix = 0, un = 0, size; if (n) { s = objBy(S, n, line); if (s.kind !== 'table') throw E(15234, 'Объекты этого типа не занимают места.', line); p = tablePages(s.x); size = p.data + p.index; out(S, 'name, rows, reserved, data, index_size, unused', [[s.name, String(s.x.rows.length), size ? kb(Math.ceil((size + 1) / 8) * 8 + 1) : '0 KB', kb(p.data), kb(p.index), size ? kb(Math.ceil((size + 1) / 8) * 8 + 1 - size) : '0 KB']]); return; }
    vals(db.tables).forEach(function (t) { var q = tablePages(t), z = q.data + q.index; d += q.data; ix += q.index; if (z) un += Math.ceil((z + 1) / 8) * 8 + 1 - z; }); d += 200; ix += 120; var f = files(db), all = d + ix + un; out(S, 'database_name, database_size, unallocated~space', [[db.name, money2(dbMb(db)) + ' MB', money2(Math.max(0, f[0].size - all / 128)) + ' MB']]); out(S, 'reserved, data, index_size, unused', [[kb(all), kb(d), kb(ix), kb(un)]]);
  });
  V('dm_db_partition_stats', 'partition_id g, object_id i, index_id i, partition_number i, in_row_data_page_count g, in_row_used_page_count g, in_row_reserved_page_count g, used_page_count g, reserved_page_count g, row_count g', function (db) { var o = [], n = 72057594043000000; T.sysTables(db).forEach(function (x) { var p = tablePages(x.t); T.tableIndexes(x.t).forEach(function (i) { n += 65536; var c = i.id < 2 ? p.data : pagesOf(x.t, i), u = c ? c + 2 : 0; o.push([n, x.id, i.id, 1, c, u, c ? Math.ceil(u / 8) * 8 + 1 : 0, u, c ? Math.ceil(u / 8) * 8 + 1 : 0, x.t.rows.length]); }); }); return o; });
  if (!T.SYSVIEWS.sys.allocation_units) V('allocation_units', 'allocation_unit_id g, type t, type_desc, container_id g, data_space_id i, total_pages g, used_pages g, data_pages g', function (db) { var o = [], n = 72057594043000000; T.sysTables(db).forEach(function (x) { var p = tablePages(x.t); T.tableIndexes(x.t).forEach(function (i) { var all = i.id < 2 ? p.data : pagesOf(x.t, i), cnt = x.t.partition && T.partitionCounts ? T.partitionCounts(db, x.t) : [x.t.rows.length], fg = T.partitionSpaces ? T.partitionSpaces(db, x.t, i) : [];
    cnt.forEach(function (r, k) { n += 65536; var c = !r ? 0 : Math.max(1, Math.round(all * r / x.t.rows.length)), u = c ? c + 2 : 0; o.push([n + 1000, 1, 'IN_ROW_DATA', n, fg[k] || 1, c ? Math.ceil(u / 8) * 8 + 1 : 0, u, c]); }); }); }); return o; });   // по строке на секцию, как в sys.partitions
  function pagesOf(t, i) { if (!t.rows.length) return 0; if (i.id < 2) return tablePages(t).data; var w = tablePages(t).width; return Math.max(1, Math.ceil(t.rows.length * (12 + i.cols.concat(i.include || []).reduce(function (m, q) { var k = T.colIndex(t, q.name || q); return m + (k < 0 ? 4 : w[k]); }, 0)) / 8060)); }
  proc('sp_recompile', function (S, a, line) { objBy(S, arg(a, '@objname', 0), line); say(S, 'Объект "' + arg(a, '@objname', 0) + '" успешно помечен для повторной компиляции.'); });
  proc('sp_refreshsqlmodule', function (S, a, line) { objBy(S, arg(a, '@viewname', 0, arg(a, '@name', 0)), line); });
  proc('sp_estimate_data_compression_savings', function (S, a, line) { var s = objBy(S, (arg(a, '@schema_name', 0) || 'dbo') + '.' + arg(a, '@object_name', 1), line), k = { NONE: 1, ROW: 0.74, PAGE: 0.46 }[up(arg(a, '@data_compression', 4, 'PAGE'))] || 0.2; out(S, 'object_name, schema_name, index_id i, partition_number i, size_with_current_compression_setting(KB) g, size_with_requested_compression_setting(KB) g', T.tableIndexes(s.x).map(function (i) { var c = pagesOf(s.x, i) * 8; return [s.name, s.schema, i.id, 1, c, Math.round(c * k)]; })); });
  // sp_MSforeachtable и sp_MSforeachdb: «?» заменяется именем
  function each(S, a, list) { var cmd = String(arg(a, '@command1', 0, '')), ch = arg(a, '@replacechar', 1, '?'); list.forEach(function (n) { T.runText(S, cmd.split(ch).join(n)); }); }
  proc('sp_MSforeachtable', function (S, a) { each(S, a, T.sysTables(S.db).map(function (x) { return '[' + x.schema + '].[' + x.t.name + ']'; })); });
  proc('sp_MSforeachdb', function (S, a) { var cur = S.db; each(S, a, dbList(S).filter(function (d) { return prop(d.db, 'state', 'ONLINE') === 'ONLINE'; }).map(function (d) { return d.name; })); S.db = T.sysDb(S, cur.name) || cur; });

  /* ============================================================
     3. РЕЗЕРВНЫЕ КОПИИ И ВОССТАНОВЛЕНИЕ
     Копия хранит настоящее состояние базы. Журнал транзакций — это список состояний базы по времени: состояние запоминается,
     когда учебные часы сдвигаются (WAITFOR DELAY, BACKUP, новый запуск), поэтому STOPAT возвращает базу на любой из этих моментов.
     ============================================================ */
  var LSN0 = 37000000040000040, STEP = 800000;     // номера LSN: 17 цифр, кратны восьми — точно помещаются в число
  function jr(S, db) { var j = srv(S).journal, k = low(db.name); return j[k] || (j[k] = { lsn: LSN0 + (T.dbId(S, db.name) || 5) * 100 * STEP, states: [], on: false, full: false, last: null, family: guid('family:' + k + prop(db, 'created', MADE)) }); }
  // Зафиксированное состояние базы: незавершённая транзакция в копию не попадает
  function committed(S, db) { var b = S.tran.count && S.tran.base && first(S.tran.base, function (x) { return x.db === db; }); return b ? { name: db.name, tables: b.tables, objs: b.objs } : db; }
  function sameMap(a, b) { var ka = keys(a), kb = keys(b); return ka.length === kb.length && ka.every(function (k) { return a[k] === b[k]; }); }
  function sameState(a, b) { return !!b && sameMap(a.tables, b.tables) && keys(a.objs).every(function (k) { var x = a.objs[k], y = b.objs[k]; return x === y || k === 'admin' || (x && y && typeof x === 'object' && sameMap(x, y)); }); }
  function capture(S) {
    if (!S.server) return; var J = S.server.journal;
    keys(J).forEach(function (k) { var j = J[k], db = S.dbs[k], c; if (!j.on || !db || !db.objs || db.objs.props.state) return; c = committed(S, db); if (sameState(c, j.last)) return; j.lsn += STEP; j.states.push({ t: S.now, lsn: j.lsn, st: T.cloneDb(c) }); j.last = T.snapshot(c); });
  }
  function dirty(S, db, j) { return j.states.length > 0 || !sameState(committed(S, db), j.last); }
  function advance(S, ms) { capture(S); S.now += ms; S.nowUtc += ms; if (S.tclock) S.tclock += ms; }
  function chainBreak(S, db) { var j = jr(S, db); j.on = false; j.full = false; j.states = []; j.last = null; srv(S).log[low(db.name)] = 0; }
  RUN.waitfor = (function (base) { return function (st, S) { var t = S.now; capture(S); base(st, S); runDue(S, t); }; })(RUN.waitfor);
  T.execute = (function (base) {
    return function (sql, db, opts) {
      var S = opts && opts.session, res, v; if (S) { capture(S); if (S.server && opts.now != null && opts.now < S.server.clock) opts = withProps(opts, { now: S.server.clock }); }
      res = base(sql, db, opts); v = res.session && res.session.server; if (v) { v.clock = res.session.now; v.qlog = res.session.qlog; v.qno = res.session.qno; } return res;
    };
  })(T.execute);
  T.addStatement('CHECKPOINT', function (t) { this.i++; if (this.peek().type === 'num') this.i++; return { type: 'checkpoint', line: t.line }; }, function (st, S) { wr(S); if (recovery(S.db) === 'SIMPLE') srv(S).log[low(S.db.name)] = 0; });
  function logUsed(S, db) { return 460000 + (srv(S).log[low(db.name)] || 0); }

  /* ---------- Разбор ---------- */
  function devices(p) { var l = []; do { var t = p.peek(), d; if (t.type === 'kw' || (t.type === 'id' && !t.quoted && /^(DISK|URL|TAPE)$/i.test(t.value) && p.isOp('=', 1))) { d = { kind: p.word() }; p.expectOp('='); d.path = value(p); } else if (t.type === 'var') d = { logical: value(p) }; else d = { logical: { v: p.name(), type: 'id' } }; l.push(d); } while (p.acceptOp(',')); return l; }
  function brOptions(p) { // WITH без скобок: слова, значения, MOVE 'a' TO 'b'
    var o = { list: [], move: [], get: function (k) { return first(o.list, function (x) { return x.k === k; }); } }; if (!p.acceptKw('WITH')) return o;
    do { var x = { k: p.word(), line: p.peek().line }; if (x.k === 'MOVE') { var a = value(p); p.expectKw('TO'); o.move.push([a, value(p)]); continue; } if (p.acceptOp('=')) x.v = value(p); else if (p.isOp('(')) x.sub = encOptions(p); if (p.isWord('AFTER')) { p.i++; value(p); } o.list.push(x); } while (p.acceptOp(','));
    return o;
  }
  function encOptions(p) { var o = {}; p.expectOp('('); do { var k = p.word(); if (k === 'ALGORITHM') { p.expectOp('='); o.alg = p.word(); } else if (k === 'SERVER') { o.kind = p.word(); if (o.kind === 'ASYMMETRIC') p.expectKw('KEY'); p.expectOp('='); o.name = p.name(); } else throw p.fail(p.toks[p.i - 1]); } while (p.acceptOp(',')); p.expectOp(')'); return o; }
  function dbName(p) { var t = p.peek(); if (t.type === 'var') return value(p); return { v: p.name(), type: 'id', line: t.line }; }
  T.addStatement('BACKUP', function (t) {
    this.i++; var w = this.word(), n = { type: 'backup', line: t.line };
    if (w === 'CERTIFICATE') { n = { type: 'backupcert', name: this.name(), line: t.line }; this.expectKw('TO'); this.expectKw('FILE'); this.expectOp('='); n.file = this.next().value; if (this.acceptKw('WITH')) { this.expectWord('PRIVATE'); this.expectKw('KEY'); n.pk = privateKey(this); } return n; }
    if (w === 'MASTER' || w === 'SERVICE' || w === 'SYMMETRIC') { if (w === 'SERVICE') this.expectWord('MASTER'); this.expectKw('KEY'); if (w === 'SYMMETRIC') this.name(); this.expectKw('TO'); this.expectKw('FILE'); this.expectOp('='); n = { type: 'backupkey', what: w, file: this.next().value, line: t.line }; rest(this); return n; }
    if (w === 'TRAN' || w === 'TRANSACTION') w = 'LOG'; if (w !== 'DATABASE' && w !== 'LOG') throw this.fail(this.toks[this.i - 1]);
    n.what = w; n.db = dbName(this); while (!this.isKw('TO')) { if (this.isWord('READ_WRITE_FILEGROUPS')) this.i++; else { var k = this.word(); if (k !== 'FILE' && k !== 'FILEGROUP') throw this.fail(this.toks[this.i - 1]); this.expectOp('='); (n.part = n.part || []).push([k, this.next().value]); } if (!this.acceptOp(',')) break; }
    this.expectKw('TO'); n.to = devices(this); while (this.isWord('MIRROR')) { this.i++; this.expectKw('TO'); devices(this); } n.opts = brOptions(this); return n;
  });
  T.addStatement('RESTORE', function (t) {
    this.i++; var w = this.word(), n = { type: 'restore', what: w, line: t.line }; if (w === 'TRAN' || w === 'TRANSACTION') n.what = w = 'LOG';
    if (/^(MASTER|SERVICE|SYMMETRIC)$/.test(w)) { rest(this); return { type: 'restorekey', what: w, line: t.line }; }
    if (['DATABASE', 'LOG', 'HEADERONLY', 'FILELISTONLY', 'VERIFYONLY', 'LABELONLY', 'REWINDONLY'].indexOf(w) < 0) throw this.fail(this.toks[this.i - 1]);
    if (w === 'DATABASE' || w === 'LOG') { n.db = dbName(this); while (this.isKw('FILE') || this.isWord('FILEGROUP') || this.isWord('READ_WRITE_FILEGROUPS') || this.isWord('PAGE')) { this.word(); if (this.acceptOp('=')) this.next(); if (!this.acceptOp(',')) break; } }
    if (this.acceptKw('FROM')) { if (this.isWord('DATABASE_SNAPSHOT')) { this.i++; this.expectOp('='); n.snap = value(this); } else n.from = devices(this); } else if (!n.db) throw this.fail();
    n.opts = brOptions(this); return n;
  });

  /* ---------- BACKUP ---------- */
  function onDisk(path) { return /^[a-z]:|^\\\\|^https?:/i.test(path) ? path : BACKUPS + path; }
  function pathsOf(S, devs, line) { return devs.map(function (d) { var v, t = srv(S).t.devices; if (d.path) return onDisk(String(ev(S, d.path))); v = ev(S, d.logical); if (!t[low(v)]) throw E(3206, 'Устройство резервного копирования "' + v + '" не существует. Чтобы просмотреть существующие устройства резервного копирования, используйте представление каталога sys.backup_devices. Чтобы создать новое, используйте sp_addumpdevice.', line, 'Обычно пишут путь к файлу: TO DISK = N\'C:\\Backup\\Bank.bak\';'); return t[low(v)].path; }); }
  // Две ошибки подряд, как в SSMS: причина и «… прервано». В TRY … CATCH попадает причина
  function broken(S, what, line, fn) { try { return fn(); } catch (e) { if (e.internal || !(e instanceof T.SqlError)) throw e; if (!e.line) e.line = line; if (S.tryDepth) throw e; T.reportError(S, e, line); throw E(3013, what + ' прервано с ошибкой.', line, 'Причина — в предыдущем сообщении.'); } }
  function pct(S, o) { var x = o.get('STATS'), n = x ? (x.v ? ev(S, x.v) : 10) : 0, i; if (n > 0) for (i = n; i <= 100; i += n) say(S, i + ' процентов обработано.'); }
  function took(S, what, pages) { var ms = 20 + Math.round(pages * 0.09); say(S, what + ' успешно обработал ' + pages + ' страниц за ' + (ms / 1000).toFixed(3) + ' секунд (' + (pages * 8 / 1024 / (ms / 1000)).toFixed(3) + ' МБ/сек).'); }
  RUN.backup = function (st, S) {
    var what = 'BACKUP ' + st.what; return broken(S, what, st.line, function () {
      noTran(S, what, 3021, st.line); var o = st.opts, name = String(ev(S, st.db)), db = dbByName(S, name, st.line), log = st.what === 'LOG', diff = !!o.get('DIFFERENTIAL'), copyOnly = !!o.get('COPY_ONLY'), j, paths, media, set, pages, s, prev, enc = o.get('ENCRYPTION'), tail = o.get('NORECOVERY') || o.get('STANDBY');
      wr(S); s = srv(S); dbOpen(S, db, st.line); needDb(S, db, what, st.line, noDbPerm(what, db, st.line));
      if (same(name, 'tempdb')) throw E(3147, 'Операции резервного копирования и восстановления не разрешены для базы данных tempdb.', st.line, 'tempdb создаётся заново при каждом запуске сервера.'); if (prop(db, 'snapOf')) throw E(3002, 'Невозможно выполнить BACKUP или RESTORE для моментального снимка базы данных.', st.line);
      db = wdb(S, db);
      j = jr(S, db); capture(S);
      if (log && same(name, 'master')) throw E(4212, 'Невозможно создать резервную копию журнала базы данных master. Используйте вместо этого BACKUP DATABASE.', st.line); if (diff && same(name, 'master')) throw E(3024, 'Для базы данных master можно выполнять только полное резервное копирование. Используйте BACKUP DATABASE для резервного копирования всей базы данных master.', st.line);
      if (log && recovery(db) === 'SIMPLE') throw E(4208, 'Инструкция BACKUP LOG не разрешена, если используется модель восстановления SIMPLE. Используйте BACKUP DATABASE или измените модель восстановления с помощью ALTER DATABASE.', st.line, 'В модели SIMPLE журнал очищается сам и копировать нечего. Включить полную: ALTER DATABASE ' + db.name + ' SET RECOVERY FULL; затем сделайте полную копию базы.');
      if (log && !j.full) throw E(4214, 'Выполнить BACKUP LOG нельзя, так как не существует текущей резервной копии базы данных.', st.line, 'Цепочка журналов начинается с полной копии: BACKUP DATABASE ' + db.name + ' TO DISK = …;'); if (diff && !j.diffBase) throw E(3035, 'Невозможно выполнить разностное резервное копирование базы данных "' + db.name + '", так как текущая резервная копия базы данных не существует. Выполните полное резервное копирование базы данных, повторно вызвав BACKUP DATABASE без параметра WITH DIFFERENTIAL.', st.line);
      if (enc && !sec(T.sysDb(S, 'master'))['c:' + low((enc.sub || {}).name)]) throw notFound('сертификат', (enc.sub || {}).name, st.line, 'Сертификат для шифрования копии создают в базе master.');
      if (tail) { if (db === S.db) throw E(3102, what + ' не может обработать базу данных "' + db.name + '", так как она используется этим сеансом. При выполнении этой операции рекомендуется использовать базу данных master.', st.line, 'Сначала: USE master;'); if (others(S, db.name).length) throw E(3101, 'Не удалось получить монопольный доступ, так как база данных используется.', st.line); }
      paths = pathsOf(S, st.to, st.line); paths.forEach(function (p) { if (!dirOk(p) && !/^https?:/i.test(p)) throw E(3201, 'Не удается открыть устройство резервного копирования "' + p + '". Ошибка операционной системы 3(Системе не удается найти указанный путь.).', st.line, 'На учебном сервере есть диски C:, D: и E:.'); var f = s.disk[low(p)]; if (f && !f.media && !(o.get('FORMAT') || o.get('INIT'))) throw E(3242, 'Файл на устройстве "' + p + '" не является допустимым резервным набором данных в формате Microsoft Tape Format.', st.line, 'Там лежит другой файл. Возьмите другое имя.'); });
      prev = s.disk[low(paths[0])]; media = prev && prev.media;
      if (media && media.paths.length !== paths.length && !o.get('FORMAT')) throw E(3231, 'Носитель, загруженный на "' + paths[0] + '", отформатирован для поддержки ' + media.paths.length + ' семейств носителей, но в соответствии со спецификацией устройства резервного копирования ожидается ' + paths.length + '.', st.line);
      if (media && (o.get('INIT') || o.get('FORMAT')) && !o.get('SKIP') && !o.get('FORMAT')) media.sets.forEach(function (x) { if (x.expires && x.expires > S.now) throw E(4030, 'Срок действия носителя на устройстве "' + paths[0] + '" истекает ' + T.fmtDateTime(x.expires) + ', перезапись невозможна.', st.line, 'Копию защитили RETAINDAYS или EXPIREDATE. Обойти: WITH INIT, SKIP.'); });
      if (!media || o.get('FORMAT')) { media = { id: ++s.mediaNo, guid: guid('media:' + s.mediaNo), paths: paths, sets: [], name: o.get('MEDIANAME') ? ev(S, o.get('MEDIANAME').v) : null, desc: o.get('MEDIADESCRIPTION') ? ev(S, o.get('MEDIADESCRIPTION').v) : null, date: S.now }; paths.forEach(function (p) { s.disk[low(p)] = { path: p, media: media }; }); }
      else if (o.get('INIT')) media.sets = [];
      var full = dbPages(db); pages = log ? Math.max(2, Math.ceil((logUsed(S, db) - 440000) / 8192)) : diff ? diffPages(db, j) : full; var start = S.now, dur = Math.max(1, Math.ceil(pages * 0.09 / 1000)) * 1000, ckpt = j.lsn; pct(S, o);
      j.lsn += STEP / 4; set = { id: ++s.setNo, type: log ? 'L' : diff ? 'I' : 'D', db: db.name, name: o.get('NAME') ? ev(S, o.get('NAME').v) : null, desc: o.get('DESCRIPTION') ? ev(S, o.get('DESCRIPTION').v) : null, position: media.sets.length + 1, media: media, start: start, finish: start + dur, first: log ? j.logStart : ckpt, last: j.lsn, ckpt: log ? j.ckpt || ckpt : ckpt, dbLsn: log || diff ? j.dbLsn || 0 : copyOnly ? j.dbLsn || 0 : 0, base: diff ? j.diffBase : null, copyOnly: copyOnly, compressed: o.get('COMPRESSION') ? true : o.get('NO_COMPRESSION') ? false : !!config(S, 'backup compression default'), checksum: !!o.get('CHECKSUM') || (!o.get('NO_CHECKSUM') && !!config(S, 'backup checksum default')), pages: pages, size: (pages + 330) * 8192, recovery: recovery(db), files: files(db), groups: groups(db), family: j.family, created: prop(db, 'created', MADE), compat: prop(db, 'compat', 160), enc: enc ? enc.sub : null, tde: prop(db, 'encrypted') ? sec(db).dek.cert : null, user: T.loginName(S), readonly: yes(db.readonly), prevEnd: j.logTime || start };
      if (o.get('RETAINDAYS')) set.expires = S.now + ev(S, o.get('RETAINDAYS').v) * 86400000; if (o.get('EXPIREDATE')) set.expires = T.parseDateStr(String(ev(S, o.get('EXPIREDATE').v)), 'datetime', S.settings);
      if (log) { set.states = j.states.slice(); set.end = T.cloneDb(committed(S, db)); } else set.state = T.cloneDb(committed(S, db));
      media.sets.push(set); s.backups.push(set); if (!copyOnly) { if (log) { j.states = []; j.logStart = set.last; j.logTime = start; s.log[low(db.name)] = 0; } else if (!diff) { j.dbLsn = set.first; j.diffBase = set.first; j.diffTables = copy(db.tables); if (!j.full) { j.logStart = set.first; j.logTime = start; } j.full = true; } if (!log) j.ckpt = ckpt; }
      else if (!diff && !log && !j.full) { j.full = true; j.logStart = set.first; j.logTime = start; j.ckpt = ckpt; }
      if (recovery(db) === 'SIMPLE') { j.full = false; j.states = []; } j.on = recovery(db) !== 'SIMPLE'; j.last = T.snapshot(committed(S, db));
      if (!log) say(S, 'Обработано ' + pages + ' страниц для базы данных "' + db.name + '", файл "' + set.files[0].name + '" для файла ' + set.position + '.'); say(S, 'Обработано ' + (log ? pages : 2) + ' страниц для базы данных "' + db.name + '", файл "' + first(set.files, function (f) { return f.type === 'LOG'; }).name + '" для файла ' + set.position + '.');
      took(S, what + (diff ? ' WITH DIFFERENTIAL' : ''), log ? pages : pages + 2); errlog(S, (log ? 'Log was backed up' : diff ? 'Database differential changes were backed up' : 'Database backed up') + '. Database: ' + db.name + ', creation date(time): ' + T.fmtDateTime(set.created) + ', first LSN: ' + lsnText(set.first) + ', last LSN: ' + lsnText(set.last) + ', number of dump devices: ' + paths.length + ', device information: (FILE=' + set.position + ', TYPE=DISK: {\'' + paths.join('\', \'') + '\'}).', 'Backup');
      if (s.auditing) audit(S, 'BACKUP', db, { name: db.name, schema: '' }, true); j.lsn += STEP / 4;
      if (tail) { j.states = []; restoring(S, db, { lsn: set.last, base: j.diffBase, time: S.now, family: j.family }); if (o.get('STANDBY')) standby(S, db); }
      S.now += dur; S.nowUtc += dur;
    });
  };
  function diffPages(db, j) { var n = 48, old = j.diffTables || {}; keys(db.tables).forEach(function (k) { if (db.tables[k] !== old[k]) n += Math.max(8, tablePages(db.tables[k]).data); }); return n; }
  function lsnText(n) { var s = String(n); return s.slice(0, 2) + ':' + +s.slice(2, 12) + ':' + +s.slice(12); }
  RUN.backupcert = function (st, S) {
    wr(S); var db = curDb(S), k = 'c:' + low(st.name), c = sec(db)[k], d = srv(S).disk; if (!c) throw notFound('сертификат', st.name, st.line); if (d[low(st.file)]) throw E(15240, 'Невозможно выполнить запись в файл "' + st.file + '". Убедитесь, что у вас есть разрешение на запись, что путь к файлу допустим и что файл не существует.', st.line);
    if (st.pk && !st.pk.enc) throw E(15317, 'Для закрытого ключа нужен пароль: ENCRYPTION BY PASSWORD.', st.line); d[low(st.file)] = { path: st.file, cert: c, pkFile: st.pk ? st.pk.file : null, pkHash: st.pk ? st.pk.enc.h : null }; if (st.pk) d[low(st.pk.file)] = { path: st.pk.file, key: true }; sec(db)[k] = withProps(c, { backed: S.now });
  };
  RUN.backupkey = function (st, S) { wr(S); if (st.what === 'MASTER' && !sec(S.db).mk) throw E(15151, 'Не удалось найти симметричный ключ "главный ключ", так как он не существует, либо отсутствует разрешение.', st.line); srv(S).disk[low(st.file)] = { path: st.file, key: true }; };
  RUN.restorekey = function (st, S) { wr(S); note(S, 'ключ восстановлен из файла (только запись).'); };

  /* ---------- RESTORE ---------- */
  function readMedia(S, devs, line) {
    var p = pathsOf(S, devs, line), f; p.forEach(function (x) { f = srv(S).disk[low(x)]; if (!f) throw E(3201, 'Не удается открыть устройство резервного копирования "' + x + '". Ошибка операционной системы 2(Не удается найти указанный файл.).', line, 'Такого файла нет. Копии, сделанные в этом сеансе: ' + (srv(S).backups.map(function (b) { return b.media.paths[0]; }).filter(function (y, i, l) { return l.indexOf(y) === i; }).join(', ') || 'нет ни одной') + '. Копии живут до конца сеанса.'); if (!f.media) throw E(3241, 'Семейство носителей на устройстве "' + x + '" сформировано неправильно. SQL Server не может обработать это семейство носителей.', line, 'Это не файл резервной копии, или он повреждён.'); });
    if (f.media.paths.length !== p.length) throw E(3132, 'Набор носителей содержит семейств носителей: ' + f.media.paths.length + ', а предоставлено только ' + p.length + '. Необходимо предоставить все элементы.', line, 'Копия разложена по файлам: ' + f.media.paths.join(', ') + '. Укажите все.'); return f.media;
  }
  function pickSet(S, media, o, line) { var x = o.get('FILE'), n = x ? ev(S, x.v) : 1, set = media.sets[n - 1]; if (!set) throw E(4038, 'Не удалось найти файл с идентификатором ' + n + ' на устройстве "' + media.paths[0] + '".', line, 'В файле копий: ' + media.sets.length + '. Список: RESTORE HEADERONLY FROM DISK = N\'' + media.paths[0] + '\';'); return set; }
  function restoring(S, db, r) { var p = props(db); p.state = 'RESTORING'; p.access = 'MULTI_USER'; srv(S).restoring = srv(S).restoring || {}; srv(S).restoring[low(db.name)] = r; }
  function standby(S, db) { var p = props(db); p.state = undefined; p.standby = true; db.readonly = true; }
  function online(S, db) { // база восстановлена: журнал начинается заново
    var k = low(db.name), r = (srv(S).restoring || {})[k], p = props(db), j = srv(S).journal[k], max = j ? j.lsn : 0; p.state = undefined; p.standby = undefined; db.readonly = !!p.readonly; delete srv(S).journal[k]; j = jr(S, db); j.family = r.family; j.lsn = Math.max(max, r.lsn) + STEP; j.diffBase = r.base; j.dbLsn = r.base; j.logStart = r.lsn; j.logTime = S.now; j.ckpt = r.lsn; j.full = recovery(db) !== 'SIMPLE'; j.on = j.full; j.last = T.snapshot(db); j.diffTables = r.tables || {}; delete srv(S).restoring[k]; errlog(S, 'Recovery is complete. Database: ' + db.name + '.');
  }
  function fill(db, state, keep) { // содержимое копии — в базу; имя и файлы свои
    var c = T.cloneDb(state); db.tables = c.tables; db.objs = c.objs; keys(keep).forEach(function (k) { props(db)[k] = keep[k]; }); db._ids = undefined;
  }
  RUN.restore = function (st, S) {
    if (st.what !== 'DATABASE' && st.what !== 'LOG') return broken(S, 'RESTORE ' + st.what, st.line, function () { lookMedia(st, S); });
    var what = 'RESTORE ' + st.what; return broken(S, what, st.line, function () {
      noTran(S, what, 3021, st.line); wr(S); var o = st.opts, name = String(ev(S, st.db)), k = low(name), db = T.sysDb(S, name), s = srv(S), r = (s.restoring || {})[k], log = st.what === 'LOG', set, media, nor = !!o.get('NORECOVERY'), sb = o.get('STANDBY'), stop = null, fl, keep, late = false, msgs, exists = !!db;
      if (S.actx) { var tk = token(S, S.db).login; if (!srvCan(S, tk, ['CREATE ANY DATABASE', 'ALTER ANY DATABASE']) && !(db && same(dbOwner(db), tk))) throw lvl(E(3110, 'Пользователь не имеет разрешения на выполнение инструкции RESTORE для базы данных "' + name + '".', st.line, 'Нужна роль сервера dbcreator или sysadmin.'), 14); }
      if (k === 'tempdb') throw E(3147, 'Операции резервного копирования и восстановления не разрешены для базы данных tempdb.', st.line); if (k === 'master') throw E(3108, 'Чтобы восстановить базу данных master, сервер должен работать в однопользовательском режиме.', st.line, 'Службу запускают с ключом -m. На учебном сервере этого не сделать.');
      capture(S);
      if (db && first(vals(s.t.ags), function (g) { return has(g.dbs, name); })) throw E(3104, 'Инструкция RESTORE не может обработать базу данных "' + name + '", так как она настроена для зеркального отображения базы данных или присоединена к группе доступности.', st.line, 'Сначала: ALTER AVAILABILITY GROUP … REMOVE DATABASE ' + name + ';');
      if (db === S.db && db) throw E(3102, what + ' не может обработать базу данных "' + db.name + '", так как она используется этим сеансом. При выполнении этой операции рекомендуется использовать базу данных master.', st.line, 'Вы сами работаете в этой базе. Перед RESTORE напишите: USE master;');
      if (db && others(S, name).length) throw E(3101, 'Не удалось получить монопольный доступ, так как база данных используется.', st.line, 'С базой работают другие сеансы: ' + others(S, name).map(function (x) { return x.id; }).join(', ') + '. Отключите их: ALTER DATABASE ' + db.name + ' SET SINGLE_USER WITH ROLLBACK IMMEDIATE; а после восстановления верните SET MULTI_USER.');
      if (st.snap) { // возврат к моментальному снимку
        var sn = T.sysDb(S, ev(S, st.snap)); if (!sn || !same(prop(sn, 'snapOf'), name)) throw E(911, 'База данных "' + ev(S, st.snap) + '" не существует. Убедитесь, что имя указано правильно.', st.line); if (!db) throw E(3118, 'База данных "' + name + '" не существует. Инструкция RESTORE может создать базу данных только при восстановлении полной резервной копии или резервной копии первичного файла.', st.line); db = wdb(S, db); fill(db, sn, { files: files(db), snapOf: undefined, created: prop(db, 'created', MADE), owner: dbOwner(db), recovery: recovery(db) }); db.readonly = false; chainBreak(S, db); S.now += 1000; S.nowUtc += 1000; return;
      }
      if (!st.from) { // RESTORE DATABASE x WITH RECOVERY
        if (!db) throw E(3118, 'База данных "' + name + '" не существует. Инструкция RESTORE может создать базу данных только при восстановлении полной резервной копии или резервной копии первичного файла.', st.line); if (!r) throw E(3153, 'База данных уже полностью восстановлена.', st.line); if (sb) standby(S, db); else if (!nor) online(S, db); took(S, 'RESTORE DATABASE', 0); return;
      }
      media = readMedia(S, st.from, st.line); set = pickSet(S, media, o, st.line);
      [set.tde, set.enc && set.enc.name].forEach(function (c) { if (c && !sec(T.sysDb(S, 'master'))['c:' + low(c)]) throw E(33111, 'Не удалось найти серверный сертификат с отпечатком "0x' + hexOf('thumb:' + low('master.' + c), 20) + '".', st.line, 'Копия зашифрована. Без сертификата ' + c + ' её не восстановить — поэтому сертификат тоже копируют (BACKUP CERTIFICATE).'); });
      if (o.get('CHECKSUM') && !set.checksum) throw E(3187, 'Параметр RESTORE WITH CHECKSUM не может быть указан, так как резервный набор данных не содержит сведений о контрольных суммах.', st.line, 'Делайте копии WITH CHECKSUM.');
      if (o.get('STOPAT')) { var sv = o.get('STOPAT').v, raw = ev(S, sv); stop = typeof raw === 'number' ? raw : T.parseDateStr(String(raw), 'datetime', S.settings); } ['STOPATMARK', 'STOPBEFOREMARK'].forEach(function (m) { var x = o.get(m), q; if (!x) return; q = /^lsn:(\d+)$/i.exec(String(ev(S, x.v))); if (!q) throw E(4338, 'Остановка по имени транзакции на учебном сервере не поддерживается: укажите STOPAT или \'lsn:…\'.', st.line); stop = { lsn: +q[1], before: m === 'STOPBEFOREMARK' }; });
      if (set.type === 'D') {
        if (log) throw E(3135, 'Резервный набор данных в файле "' + media.paths[0] + '" создан с помощью BACKUP DATABASE и не может использоваться для этой операции восстановления.', st.line, 'Полную копию восстанавливает RESTORE DATABASE.');
        if (db && !r && !o.get('REPLACE')) {
          if (!same(set.db, db.name) || set.family !== jr(S, db).family) throw E(3154, 'Резервный набор данных содержит резервную копию базы данных, отличной от существующей базы данных "' + name + '".', st.line, 'Копия сделана с базы ' + set.db + '. Если её действительно нужно записать поверх ' + name + ', добавьте REPLACE.');
          if (recovery(db) !== 'SIMPLE' && jr(S, db).full && !stop) throw E(3159, 'Не создана резервная копия заключительного фрагмента журнала для базы данных "' + name + '". Если журнал содержит данные, которые не следует терять, создайте резервную копию с помощью инструкции BACKUP LOG WITH NORECOVERY. Чтобы просто перезаписать содержимое журнала, используйте в инструкции RESTORE предложение WITH REPLACE или WITH STOPAT.', st.line, 'Изменения после последней копии пропадут. Сохраните их (BACKUP LOG ' + name + ' TO DISK = … WITH NORECOVERY) или согласитесь потерять: WITH REPLACE.');
        }
        if (stop && !stop.lsn && stop < set.start) throw E(4338, 'Предложение STOPAT указывает точку, которая слишком рано, чтобы можно было восстановить этот резервный набор данных. Выберите другую точку остановки или используйте инструкцию RESTORE DATABASE WITH RECOVERY для восстановления в текущей точке.', st.line, 'Нужный момент раньше этой полной копии. Возьмите более старую копию.');
        fl = place(S, set, o, name, db, st.line); keep = { files: fl, snapOf: undefined, state: undefined, standby: undefined, created: db ? prop(db, 'created', MADE) : S.now, owner: db ? dbOwner(db) : T.loginName(S), access: o.get('RESTRICTED_USER') ? 'RESTRICTED_USER' : 'MULTI_USER' };
        if (db) db = wdb(S, db); else db = placeDb(S, { name: name, tables: {}, objs: null }); db.readonly = false; fill(db, set.state, keep); r = { lsn: set.last, base: set.first, time: set.finish, family: set.family, tables: copy(db.tables) };
      } else {
        if (!db) throw E(3118, 'База данных "' + name + '" не существует. Инструкция RESTORE может создать базу данных только при восстановлении полной резервной копии или резервной копии первичного файла.', st.line, 'Сначала восстановите полную копию WITH NORECOVERY.');
        if (!r) throw E(3117, 'Невозможно восстановить резервную копию журналов или разностную резервную копию, так как нет файлов, готовых к накату.', st.line, 'База уже открыта. Полную копию восстанавливают WITH NORECOVERY — тогда к ней можно добавлять разностную копию и журналы, а RECOVERY пишут в последней команде.');
        if (set.family !== r.family) throw E(3154, 'Резервный набор данных содержит резервную копию базы данных, отличной от существующей базы данных "' + name + '".', st.line); db = wdb(S, db);
        if (set.type === 'I') {
          if (log) throw E(3135, 'Резервный набор данных в файле "' + media.paths[0] + '" создан с помощью BACKUP DATABASE WITH DIFFERENTIAL и не может использоваться для этой операции восстановления.', st.line);
          if (set.base !== r.base || set.last < r.lsn) throw E(3136, 'Эту разностную резервную копию невозможно восстановить, так как база данных не была восстановлена до корректного предыдущего состояния.', st.line, 'Разностная копия опирается на конкретную полную копию. Восстановите ту полную, после которой она сделана.');
          fill(db, set.state, { files: files(db), created: prop(db, 'created'), owner: dbOwner(db), access: 'MULTI_USER', state: 'RESTORING' }); r = withProps(r, { lsn: set.last, time: set.finish });
        } else {
          if (!log) throw E(3135, 'Резервный набор данных в файле "' + media.paths[0] + '" создан с помощью BACKUP LOG и не может использоваться для этой операции восстановления.', st.line, 'Копию журнала восстанавливает RESTORE LOG.');
          if (set.first > r.lsn) throw E(4305, 'Журнал в этом резервном наборе данных начинается с номера LSN ' + set.first + ', что слишком поздно для применения к базе данных. Можно восстановить более раннюю резервную копию журналов, содержащую номер LSN ' + r.lsn + '.', st.line, 'Пропущена копия журнала. Журналы восстанавливают подряд, без пропусков, начиная с первого после полной (или разностной) копии.');
          if (set.last <= r.lsn) throw E(4326, 'Журнал в этом резервном наборе данных заканчивается номером LSN ' + set.last + ', что слишком рано для применения к базе данных. Можно восстановить более позднюю резервную копию журналов, содержащую номер LSN ' + r.lsn + '.', st.line, 'Эти изменения уже есть в восстановленной копии. Возьмите следующий журнал.');
          var pick = set.end, to = set.last, at = set.start;
          if (stop) {
            if (!stop.lsn && stop < r.time - 1000 && stop < set.prevEnd) throw E(4335, 'Указанное время STOPAT слишком раннее. Для всей базы данных или ее части уже выполнен накат за пределы этой точки.', st.line);
            if (stop.lsn ? stop.lsn > set.last : stop > set.start) late = true;
            else { pick = null; to = r.lsn; at = stop; set.states.forEach(function (x) { if (x.lsn > r.lsn && (stop.lsn ? (stop.before ? x.lsn < stop.lsn : x.lsn <= stop.lsn) : x.t <= stop)) { pick = x.st; to = x.lsn; msgs = x.t === stop && x === set.states[set.states.length - 1]; } }); }
          }
          if (pick) fill(db, pick, { files: files(db), created: prop(db, 'created'), owner: dbOwner(db), access: 'MULTI_USER', state: 'RESTORING' }); r = withProps(r, { lsn: Math.max(to, r.lsn + 8), time: at });
        }
      }
      restoring(S, db, r); pct(S, o); var pages = set.pages, dur = Math.max(1, Math.ceil(pages * 0.09 / 1000)) * 1000;
      s.restores.push({ id: s.restores.length + 1, date: S.now, db: name, user: T.loginName(S), set: set.id, type: set.type, replace: !!o.get('REPLACE'), recovery: !nor && !sb && !late, stop: stop && !stop.lsn ? stop : null, devices: media.paths.length });
      if (set.type !== 'L') say(S, 'Обработано ' + pages + ' страниц для базы данных "' + name + '", файл "' + set.files[0].name + '" для файла ' + set.position + '.'); say(S, 'Обработано ' + (set.type === 'L' ? pages : 2) + ' страниц для базы данных "' + name + '", файл "' + first(set.files, function (f) { return f.type === 'LOG'; }).name + '" для файла ' + set.position + '.');
      if (late) say(S, 'Этот резервный набор данных содержит записи, внесенные в журнал до указанного момента времени. База данных оставлена в состоянии восстановления, чтобы можно было выполнить накат дополнительных данных.');
      if (msgs) note(S, 'момент STOPAT совпал с моментом последних изменений, поэтому они вошли в базу. Учебные часы стоят, пока команды идут подряд: запомните время, сдвиньте часы (WAITFOR DELAY \'00:01\') и только потом делайте то, что нужно отменить.');
      took(S, what, set.type === 'L' ? pages : pages + 2); errlog(S, (log ? 'Log' : 'Database') + ' was restored: Database: ' + name + ', device information: (FILE=' + set.position + ', TYPE=DISK: {\'' + media.paths.join('\', \'') + '\'}).', 'Backup');
      if (s.auditing) audit(S, 'RESTORE', db, { name: name, schema: '' }, true); S.now += dur; S.nowUtc += dur;
      if (sb) standby(S, db); else if (!nor && !late) online(S, db); if (!exists && T.onUse) T.onUse(S);
    });
  };
  // Куда лягут файлы: MOVE или прежние места; занятые другой базой файлы — ошибка 1834
  function place(S, set, o, name, db, line) {
    var used = {}, bad = []; dbList(S).forEach(function (d) { if (d.db !== db) files(d.db).forEach(function (f) { used[low(f.path)] = d.name; }); });
    o.move.forEach(function (m) { var a = ev(S, m[0]); if (!set.files.some(function (f) { return same(f.name, a); })) throw E(3234, 'Логический файл "' + a + '" не является частью базы данных "' + name + '". Для получения списка логических имен файлов используйте инструкцию RESTORE FILELISTONLY.', line, 'Логические имена в копии: ' + set.files.map(function (f) { return f.name; }).join(', ') + '.'); });
    var l = set.files.map(function (f) { var m = first(o.move, function (x) { return same(ev(S, x[0]), f.name); }), own = db && first(files(db), function (x) { return same(x.name, f.name); }), p = m ? String(ev(S, m[1])) : own ? own.path : f.path; if (!dirOk(p)) throw E(5133, 'Поиск каталога для файла "' + p + '" завершился ошибкой операционной системы 3(Системе не удается найти указанный путь.).', line); if (used[low(p)]) bad.push([f.name, p, used[low(p)]]); return withProps(f, { path: p }); });
    if (bad.length) {
      var e = E(1834, 'Файл "' + bad[0][1] + '" не может быть перезаписан. Он используется базой данных "' + bad[0][2] + '".', line, 'Базу восстанавливают под новым именем, а её файлы заняты. Укажите новые места: WITH MOVE N\'' + set.files.map(function (f) { return f.name + '\' TO N\'' + DATA + name + (f.type === 'LOG' ? '_log.ldf' : f.id === 1 ? '.mdf' : '_' + f.id + '.ndf'); }).join('\', MOVE N\'') + '\';'); if (S.tryDepth) throw e;
      bad.forEach(function (b, i) { T.reportError(S, i ? E(1834, 'Файл "' + b[1] + '" не может быть перезаписан. Он используется базой данных "' + b[2] + '".', line) : e, line); T.reportError(S, E(3156, 'Файл "' + b[0] + '" не может быть восстановлен в "' + b[1] + '". Используйте WITH MOVE, чтобы указать допустимое расположение файла.', line), line); }); throw E(3119, 'При планировании инструкции RESTORE обнаружены проблемы. Подробные сведения см. в предыдущих сообщениях.', line);
    } return l;
  }
  var BTYPE = { D: [1, 'Database'], I: [5, 'Database Differential'], L: [2, 'Transaction Log'] };
  function lookMedia(st, S) {
    var m = readMedia(S, st.from, st.line), o = st.opts, set;
    if (st.what === 'VERIFYONLY') { set = pickSet(S, m, o, st.line); if (o.get('CHECKSUM') && !set.checksum) throw E(3187, 'Параметр RESTORE WITH CHECKSUM не может быть указан, так как резервный набор данных не содержит сведений о контрольных суммах.', st.line, 'Делайте копии WITH CHECKSUM.'); pct(S, o); say(S, 'Резервный набор данных в файле ' + set.position + ' допустим.'); return; }
    if (st.what === 'REWINDONLY') return;
    if (st.what === 'LABELONLY') { out(S, 'MediaName, MediaSetId, FamilyCount i, FamilySequenceNumber i, MediaFamilyId, MediaSequenceNumber i, MediaLabelPresent t, MediaDescription, SoftwareName, SoftwareVendorId i, MediaDate d, Mirror_Count i, IsCompressed b', [[m.name, m.guid, m.paths.length, 1, guid('family:' + m.id + '#1'), 1, 0, m.desc, 'Microsoft SQL Server', 4608, m.date, 1, yes(m.sets.some(function (x) { return x.compressed; }))]]); return; }
    if (st.what === 'FILELISTONLY') { set = pickSet(S, m, o, st.line); out(S, 'LogicalName, PhysicalName m, Type c2, FileGroupName, Size g, MaxSize g, FileId g, CreateLSN g, DropLSN g, UniqueId, ReadOnlyLSN g, ReadWriteLSN g, BackupSizeInBytes g, SourceBlockSize i, FileGroupId i, LogGroupGUID, DifferentialBaseLSN g, DifferentialBaseGUID, IsReadOnly b, IsPresent b, TDEThumbprint, SnapshotUrl', set.files.map(function (f) { return [f.name, f.path, f.type === 'LOG' ? 'L' : 'D', f.type === 'LOG' ? null : (first(set.groups, function (g) { return g.id === f.fg; }) || {}).name, f.size * 1048576, f.max < 0 ? 35184372080640 : f.max * 1048576, f.id, 0, 0, guid('file:' + set.db + f.name), 0, 0, f.type === 'LOG' ? 0 : set.pages * 8192, 4096, f.fg, null, set.base || 0, null, 0, 1, set.tde ? '0x' + hexOf('thumb:' + set.tde, 20) : null, null]; })); return; }
    out(S, 'BackupName, BackupDescription, BackupType s, ExpirationDate d, Compressed b, Position s, DeviceType t, UserName, ServerName, DatabaseName, DatabaseVersion i, DatabaseCreationDate d, BackupSize g, FirstLSN g, LastLSN g, CheckpointLSN g, DatabaseBackupLSN g, BackupStartDate d, BackupFinishDate d, SortOrder s, CodePage s, UnicodeLocaleId i, UnicodeComparisonStyle i, CompatibilityLevel t, SoftwareVendorId i, SoftwareVersionMajor i, SoftwareVersionMinor i, SoftwareVersionBuild i, MachineName, Flags i, BindingID, RecoveryForkID, Collation, FamilyGUID, HasBulkLoggedData b, IsSnapshot b, IsReadOnly b, IsSingleUser b, HasBackupChecksums b, IsDamaged b, BeginsLogChain b, HasIncompleteMetaData b, IsForceOffline b, IsCopyOnly b, FirstRecoveryForkID, ForkPointLSN g, RecoveryModel, DifferentialBaseLSN g, DifferentialBaseGUID, BackupTypeDescription, BackupSetGUID, CompressedBackupSize g, Containment t, KeyAlgorithm, EncryptorThumbprint, EncryptorType',
      m.sets.map(function (b) { return [b.name, b.desc, BTYPE[b.type][0], b.expires || null, yes(b.compressed), b.position, 2, b.user, SRV, b.db, 957, b.created, b.size, b.first, b.last, b.ckpt, b.dbLsn, b.start, b.finish, 0, 0, 1049, 196609, b.compat, 4608, 16, 0, 4165, SRV, 512 + (b.checksum ? 16 : 0), guid('bind:' + b.family), b.family, COLL, b.family, 0, 0, b.readonly, 0, yes(b.checksum), 0, yes(b.type === 'L' && !first(srv(S).backups, function (x) { return x.type === 'L' && x.id < b.id && x.family === b.family; })), 0, 0, yes(b.copyOnly), b.family, null, b.recovery, b.base, b.base ? guid('set:' + b.base) : null, BTYPE[b.type][1], guid('set:' + b.id), csize(b), 0, b.enc ? low(b.enc.alg) : null, b.enc ? '0x' + hexOf('thumb:' + b.enc.name, 20) : null, b.enc ? 'CERTIFICATE' : null]; }));
  }
  function csize(b) { return b.compressed ? Math.round(b.size * 0.27 / 512) * 512 : b.size; }
  proc('sp_addumpdevice', function (S, a, line) { wr(S); var n = arg(a, '@logicalname', 1), t = srv(S).t.devices; if (low(arg(a, '@devtype', 0)) !== 'disk') throw E(15600, 'Для процедуры "sys.sp_addumpdevice" указан недопустимый параметр.', line); if (t[low(n)]) throw E(15026, 'Логическое устройство "' + n + '" уже существует.', line); t[low(n)] = { name: n, path: arg(a, '@physicalname', 2) }; });
  proc('sp_dropdevice', function (S, a, line) { wr(S); var n = arg(a, '@logicalname', 0), t = srv(S).t.devices; if (!t[low(n)]) throw E(15012, 'Устройство "' + n + '" не существует. Используйте sys.backup_devices для просмотра доступных устройств.', line); delete t[low(n)]; });
  V('backup_devices', 'name, type t, type_desc, physical_name m', function (db, S) { return vals(srv(S).t.devices).map(function (d) { return [d.name, 2, 'DISK', d.path]; }); });

  /* ---------- msdb: журнал копий ---------- */
  function M(name, cols, rows) { view('msdb.dbo', name, cols, rows); }
  M('backupset', 'backup_set_id i, backup_set_uuid, media_set_id i, first_family_number t, position i, expiration_date d, name, description, user_name, software_major_version t, software_minor_version t, software_build_version s, first_lsn g, last_lsn g, checkpoint_lsn g, database_backup_lsn g, database_creation_date d, backup_start_date d, backup_finish_date d, type c2, compatibility_level t, database_version i, backup_size g, database_name, server_name, machine_name, recovery_model, has_bulk_logged_data b, is_snapshot b, is_readonly b, is_single_user b, has_backup_checksums b, is_damaged b, begins_log_chain b, is_copy_only b, differential_base_lsn g, family_guid, compressed_backup_size g, key_algorithm, encryptor_type', function (db, S) {
    return srv(S).backups.map(function (b) { return [b.id, guid('set:' + b.id), b.media.id, 1, b.position, b.expires || null, b.name, b.desc, b.user, 16, 0, 4165, b.first, b.last, b.ckpt, b.dbLsn, b.created, b.start, b.finish, b.type, b.compat, 957, b.size, b.db, SRV, SRV, b.recovery, 0, 0, b.readonly, 0, yes(b.checksum), 0, 0, yes(b.copyOnly), b.base, b.family, csize(b), b.enc ? low(b.enc.alg) : null, b.enc ? 'CERTIFICATE' : null]; });
  });
  function medias(S) { var l = []; srv(S).backups.forEach(function (b) { if (l.indexOf(b.media) < 0) l.push(b.media); }); return l; }
  M('backupmediafamily', 'media_set_id i, family_sequence_number t, media_family_id, media_count i, logical_device_name, physical_device_name m, device_type t, physical_block_size i, mirror t', function (db, S) { var o = []; medias(S).forEach(function (m) { m.paths.forEach(function (p, i) { o.push([m.id, i + 1, guid('family:' + m.id + '#' + (i + 1)), 1, (first(vals(srv(S).t.devices), function (d) { return same(d.path, p); }) || {}).name || null, p, 2, 512, 0]); }); }); return o; });
  M('backupmediaset', 'media_set_id i, media_uuid, media_family_count t, name, description, software_name, is_password_protected b, is_compressed b, is_encrypted b', function (db, S) { return medias(S).map(function (m) { return [m.id, m.guid, m.paths.length, m.name, m.desc, 'Microsoft SQL Server', 0, yes(m.sets.some(function (x) { return x.compressed; })), yes(m.sets.some(function (x) { return x.enc; }))]; }); });
  M('backupfile', 'backup_set_id i, file_number i, filegroup_name, page_size i, backed_up_page_count i, file_type c2, file_size g, logical_name, physical_name m, state_desc, backup_size g, is_present b', function (db, S) { var o = []; srv(S).backups.forEach(function (b) { b.files.forEach(function (f) { o.push([b.id, f.id, f.type === 'LOG' ? null : (first(b.groups, function (g) { return g.id === f.fg; }) || {}).name, 8192, f.type === 'LOG' ? 0 : b.pages, f.type === 'LOG' ? 'L' : 'D', f.size * 1048576, f.name, f.path, 'ONLINE', f.type === 'LOG' ? 0 : b.pages * 8192, 1]); }); }); return o; });
  M('restorehistory', 'restore_history_id i, restore_date d, destination_database_name, user_name, backup_set_id i, restore_type c2, replace b, recovery b, restart b, stop_at d, device_count t, stop_at_mark_name, stop_before b', function (db, S) { return srv(S).restores.map(function (r) { return [r.id, r.date, r.db, r.user, r.set, r.type, yes(r.replace), yes(r.recovery), 0, r.stop, r.devices, null, null]; }); });
  proc('sp_delete_backuphistory', function (S, a) { wr(S); var d = arg(a, '@oldest_date', 0), s = srv(S); d = typeof d === 'number' ? d : T.parseDateStr(String(d), 'datetime', S.settings); s.backups = s.backups.filter(function (b) { return b.finish >= d; }); });
  proc('sp_delete_database_backuphistory', function (S, a) { wr(S); var n = arg(a, '@database_name', 0), s = srv(S); s.backups = s.backups.filter(function (b) { return !same(b.db, n); }); });

  /* ============================================================
     4. ОБСЛУЖИВАНИЕ И НАБЛЮДЕНИЕ
     ============================================================ */
  /* ---------- Что выполнялось: журнал запросов сеанса (S.qlog) ----------
     Сами запросы записываются мгновенно; чтения, планы и статистика считаются, когда кто-то открывает представление */
  P.parseStatement = (function (base) { return function (first0) { var a = this.i, st = base.call(this, first0); if (st && typeof st === 'object' && !st._src) st._src = [this.src, this.toks[a].pos, this.toks[this.i].pos]; return st; }; })(P.parseStatement);
  function stText(st) { return st._src ? st._src[0].slice(st._src[1], st._src[2]).replace(/^\s+|\s+$/g, '') : ''; }
  function qseq(S) { return S.qno || 0; }
  function logQuery(S, st, kind, extra) {
    var l = S.qlog || (S.qlog = []); if (l.length > 600) l.splice(0, 200); S.qno = (S.qno || 0) + 1;
    l.push(withProps({ no: S.qno, st: st, kind: kind, db: S.db, dbn: S.db ? S.db.name : '', rows: S.rowcount || 0, reads: S.reads || [], t: S.now, qs: !!(S.db && S.db.objs && S.db.objs.props.query_store), mod: S.frame && S.frame.module ? S.frame.module.id : 0, dyn: !!(S.frame && S.frame.dynamic) }, extra || {}));
  }
  ['select', 'insert', 'update', 'delete', 'merge'].forEach(function (k) {
    RUN[k] = (function (base) { return function (st, S) { var rd = S.reads, now = S.stNow, r; S.reads = []; S.stNow = st; try { r = base(st, S); logQuery(S, st, k); return r; } finally { S.reads = rd; S.stNow = now; } }; })(RUN[k]);
  });
  RUN.exec = (function (base) { return function (st, S) { var now = S.stNow, r, f; S.stNow = st; try { r = base(st, S); f = st.parts && !T.SYSPROCS[low(st.parts[st.parts.length - 1])] && T.findMod(S, st.parts, 'proc'); if (f) logQuery(S, st, 'exec', { proc: f.m, pdb: f.db.name }); return r; } finally { S.stNow = now; } }; })(RUN.exec);
  T.guardCols = (function (base) { return function (S, ob, node, cols) { if (S.reads && ob.kind === 'base') S.reads.push({ db: ob.db, key: ob.key, node: node }); base(S, ob, node, cols); }; })(T.guardCols);

  /* ---------- Счётчики изменений, фрагментация ---------- */
  function adm(db) { return T.objs(db).admin; }
  function modCount(db, key) { var m = adm(db)['mods:' + key]; return m ? m.n : 0; }
  T.blockRows = (function (base) { return function (S, ob, t, ch, line) {
    base(S, ob, t, ch, line); var a = adm(ob.db), k = 'mods:' + ob.key, o = a[k] || { n: 0, ins: 0, upd: 0, del: 0 }, i = (ch.ins || []).length, u = ch.upd ? ch.upd.size : 0, d = ch.del ? ch.del.size : 0;
    // сколько раз менялось значение каждого столбца: индекс без этого столбца UPDATE не трогает
    var cs = o.cols || {}; if (u) { cs = {}; Object.keys(o.cols || {}).forEach(function (c) { cs[c] = o.cols[c]; }); ch.upd.forEach(function (r, j) { var was = t.rows[j]; if (!was) return; t.columns.forEach(function (c, z) { if (r[z] !== was[z]) { var q = low(c.name); cs[q] = (cs[q] || 0) + 1; } }); }); }
    a[k] = { n: o.n + i + u + d, ins: o.ins + i, upd: o.upd + u, del: o.del + d, cols: cs };
    logGrow(S, ob.db, (i + u * 2 + d) * (tablePages(t).bytes + 90) + 400, line);
  }; })(T.blockRows);
  // Записи в журнал транзакций. Пока нет полной копии (или модель SIMPLE), место освобождает контрольная точка; иначе — только BACKUP LOG.
  // Файл журнала растёт сам, а когда упрётся в MAXSIZE или рост отключён — ошибка 9002
  function logGrow(S, db, bytes, line) {
    var g = srv(S).log, q = low(db.name), l, j = S.server.journal[q], used, k; g[q] = (g[q] || 0) + bytes; if (recovery(db) === 'SIMPLE' || !j || !j.full) g[q] = Math.min(g[q], 90000);
    l = files(db); used = logUsed(S, db) / 1048576; if (used <= logSize(l)) return; l = l.slice();
    l.forEach(function (f, i) { if (f.type !== 'LOG') return; while (used > logSize(l)) { var step = f.growth && f.growth.pct !== undefined ? Math.max(1, Math.ceil(f.size * f.growth.pct / 100)) : f.growth, max = f.max < 0 ? 2097152 : f.max; if (!step || f.size >= max) return; l[i] = f = withProps(f, { size: Math.min(max, f.size + step) }); } });
    if (used > logSize(l)) { g[q] -= bytes; k = S.tran.count > 1 ? 'ACTIVE_TRANSACTION' : 'LOG_BACKUP'; throw E(9002, 'Журнал транзакций для базы данных "' + db.name + '" заполнен из-за "' + k + '".', line, 'Причину показывает столбец log_reuse_wait_desc в sys.databases. ' + (k === 'LOG_BACKUP' ? 'Место освободит копия журнала: BACKUP LOG ' + db.name + ' TO DISK = …;' : 'Завершите открытую транзакцию.')); }
    props(db).files = l;
  }
  function logSize(l) { return l.reduce(function (m, f) { return m + (f.type === 'LOG' ? f.size : 0); }, 0); }
  function ixKey(key, x) { return 'ix:' + key + '|' + low(x.name || 'heap'); }
  // Изменения, которые дошли до этого индекса: вставки, удаления и UPDATE его столбцов (в некластеризованном лежит и ключ кластеризованного)
  function ixMods(db, key, t, x) {
    var m = adm(db)['mods:' + key], cl, u = 0; if (!m) return 0; if (x.id < 2) return m.n; cl = T.tableIndexes(t)[0];
    x.cols.map(function (c) { return c.name; }).concat(x.include || [], cl.clustered ? cl.cols.map(function (c) { return c.name; }) : []).forEach(function (c) { u = Math.max(u, (m.cols || {})[low(c)] || 0); }); return m.ins + m.del + u;
  }
  // Доля страниц «не на своём месте», %: у учебных таблиц есть начальная, дальше растёт с изменениями
  function fragOf(db, key, t, x) {
    var p = pagesOf(t, x), r = adm(db)[ixKey(key, x)], own = !t.created && !(x.src && x.src.created), h = hash('frag:' + key + '|' + (x.name || '')), base = r ? r.base : own ? (x.id > 1 ? 12 + h % 55 : h % 48) : 0, m = Math.max(0, ixMods(db, key, t, x) - (r ? r.at : 0)), rows = Math.max(1, t.rows.length);
    if (p < 2) return 0; var k = x.id > 1 ? 0.9 : t.ident ? 0.2 : 0.6; return Math.round((base + (96 - base) * (1 - Math.exp(-k * m / rows))) * 100) / 100;
  }
  function defrag(S, db, key, t, x, mode) { var f = fragOf(db, key, t, x); adm(db)[ixKey(key, x)] = { base: mode === 'REBUILD' ? 0 : mode === 'SHRINK' ? Math.min(99, 88 + hash(key) % 11) : f < 5 ? f : Math.round((1.5 + hash(key + x.name) % 25 / 10) * 100) / 100, at: ixMods(db, key, t, x) }; }
  T.onIndex = (function (old) { return function (S, ob, st) {
    if (old) old(S, ob, st); if (ob.kind !== 'base' || !/^RE(BUILD|ORGANIZE)$/.test(st.act)) return; var t = ob.table;
    T.tableIndexes(t).forEach(function (x) { if (!st.all && !same(x.name, st.name)) return; defrag(S, ob.db, ob.key, t, x, st.act); if (st.act === 'REBUILD' && x.name) statDone(S, ob.db, ob.key, t, x.name, 100); }); S.now += 1000; S.nowUtc += 1000;
  }; })(T.onIndex);
  T.onRebuild = (function (old) { return function (S, ob) { if (old) old(S, ob); if (ob.kind === 'base') T.tableIndexes(ob.table).forEach(function (x) { if (x.id < 2) defrag(S, ob.db, ob.key, ob.table, x, 'REBUILD'); }); }; })(T.onRebuild);
  // Новый индекс не фрагментирован, и его статистика свежая
  RUN.createindex = (function (base) { return function (st, S) {
    base(st, S); var ob = null; try { ob = T.findSource({ name: st.table.name, parts: st.table.parts, noperm: true }, S); } catch (e) { return; } if (ob.kind !== 'base') return;
    var x = first(T.tableIndexes(ob.table), function (q) { return same(q.name, st.name); }); if (x) adm(ob.db)[ixKey(ob.key, x)] = { base: 0, at: ixMods(ob.db, ob.key, ob.table, x) }; statDone(S, ob.db, ob.key, ob.table, st.name, 100);
  }; })(RUN.createindex);
  function inDbs(S, id) { return id === null || id === 0 ? dbList(S).filter(function (d) { return prop(d.db, 'state', 'ONLINE') === 'ONLINE'; }) : dbList(S).filter(function (d) { return d.id === id; }); }
  T.SYSTVF['sys.dm_db_index_physical_stats'] = { cols: 'database_id s, object_id i, index_id i, partition_number i, index_type_desc, alloc_unit_type_desc, index_depth t, index_level t, avg_fragmentation_in_percent f, fragment_count g, avg_fragment_size_in_pages f, page_count g, avg_page_space_used_in_percent f, record_count g, ghost_record_count g, min_record_size_in_bytes i, max_record_size_in_bytes i, avg_record_size_in_bytes f, forwarded_record_count g', rows: function (a, cur, S) {
    var o = [], mode = up(a[4] === null || a[4] === undefined ? 'LIMITED' : a[4]), full = mode === 'SAMPLED' || mode === 'DETAILED';
    inDbs(S, a[0]).forEach(function (d) { T.sysTables(d.db).forEach(function (x) {
      if (a[1] && x.id !== a[1]) return;
      T.tableIndexes(x.t).forEach(function (i) { if ((a[2] !== null && a[2] !== undefined && a[2] >= 0 && i.id !== a[2]) || i.disabled) return; var p = pagesOf(x.t, i), f = fragOf(d.db, x.k, x.t, i), fr = p ? Math.max(1, Math.round(p * f / 100)) : 0, w = tablePages(x.t).bytes; o.push([d.id, x.id, i.id, 1, i.heap ? 'HEAP' : /COLUMNSTORE/.test(i.kind || '') ? (i.clustered ? 'CLUSTERED COLUMNSTORE' : 'NONCLUSTERED COLUMNSTORE') : (i.clustered ? 'CLUSTERED' : 'NONCLUSTERED') + ' INDEX', 'IN_ROW_DATA', i.heap ? 1 : p > 1 ? p > 400 ? 3 : 2 : p ? 1 : 0, 0, f, fr, fr ? Math.round(p / fr * 100) / 100 : 0, p, full ? Math.round((i.fill || 98) * (1 - f / 300) * 100) / 100 : null, full ? x.t.rows.length : null, full ? 0 : null, full ? Math.round(w * 0.7) : null, full ? Math.round(w * 1.4) : null, full ? w : null, full && i.heap ? Math.floor(((adm(d.db)['mods:' + x.k] || {}).upd || 0) / 4) : null]); });
    }); }); return o;
  } };

  /* ---------- Статистика ---------- */
  // Последнее обновление: { time, at — счётчик изменений, rows, pct }
  function statInfo(db, key, t, name) { var r = adm(db)['su:' + key + '|' + low(name)], m = adm(db)['mods:' + key]; return r || (t.created ? { time: null, at: 0, rows: 0, pct: 100 } : { time: MADE, at: 0, rows: t.rows.length - (m ? m.ins - m.del : 0), pct: 100 }); }
  function statDone(S, db, key, t, name, pctn) { adm(db)['su:' + key + '|' + low(name)] = { time: S.now, at: modCount(db, key), rows: t.rows.length, pct: pctn || 100 }; }
  // Статистики таблицы: индексы, созданные вручную и автоматические (по столбцам из WHERE)
  function statList(S, db, key, t, id) {
    var l = [], a = adm(db), n = 2, pre = 'st:' + key + '|', used = {};
    T.tableIndexes(t).forEach(function (x) { if (x.name) { l.push({ name: x.name, id: x.id, cols: x.cols.map(function (c) { return c.name; }), index: true, filter: x.filter }); n = Math.max(n, x.id + 1); used[low(x.cols[0] && x.cols[0].name)] = 1; } });
    keys(a).forEach(function (k) { if (k.indexOf(pre) === 0 && a[k]) { l.push({ name: a[k].name, id: n++, cols: a[k].cols, user: true, filter: a[k].filter, noauto: a[k].noauto }); used[low(a[k].cols[0])] = 1; } });
    if (opt(db, 'AUTO_CREATE_STATISTICS')) usedCols(S, db, key, t).forEach(function (c) { if (used[low(c)]) return; used[low(c)] = 1; l.push({ name: '_WA_Sys_' + pad((T.colIndex(t, c) + 1).toString(16).toUpperCase(), 8) + '_' + pad((id >>> 0).toString(16).toUpperCase(), 8), id: n++, cols: [c], auto: true }); });
    return l;
  }
  function usedCols(S, db, key, t) { var o = []; (S.qlog || []).forEach(function (q) { q.reads.forEach(function (r) { if (r.key !== key || low(r.db.name) !== low(db.name)) return; var p = needs(q, r, t); p.eq.concat(p.neq).forEach(function (c) { if (o.indexOf(c) < 0) o.push(c); }); }); }); return o; }
  function eachStat(S, db, f) { T.sysTables(db).forEach(function (x) { statList(S, db, x.k, x.t, x.id).forEach(function (s) { f(x, s, statInfo(db, x.k, x.t, s.name)); }); }); }
  V('stats', 'object_id i, name, stats_id i, auto_created b, user_created b, no_recompute b, has_filter b, filter_definition m, is_temporary b, is_incremental b', function (db, S) { var o = []; eachStat(S, db, function (x, s) { o.push([x.id, s.name, s.id, yes(s.auto), yes(s.user), yes(s.noauto), yes(s.filter), s.filter ? s.filter.text : null, 0, 0]); }); return o; });
  V('stats_columns', 'object_id i, stats_id i, stats_column_id i, column_id i', function (db, S) { var o = []; eachStat(S, db, function (x, s) { s.cols.forEach(function (c, i) { o.push([x.id, s.id, i + 1, T.colIndex(x.t, c) + 1]); }); }); return o; });
  function statById(S, db, oid, sid) { var r = null; T.sysTables(db).forEach(function (x) { if (x.id === oid) statList(S, db, x.k, x.t, x.id).forEach(function (s) { if (s.id === sid) r = { x: x, s: s, i: statInfo(db, x.k, x.t, s.name) }; }); }); return r; }
  F('STATS_DATE', 2, 2, function () { return TY.datetime(); }, function (S, a) { var r = statById(S, S.db, a[0], a[1]); return r ? r.i.time : null; });
  T.SYSTVF['sys.dm_db_stats_properties'] = { cols: 'object_id i, stats_id i, last_updated d, rows g, rows_sampled g, steps i, unfiltered_rows g, modification_counter g, persisted_sample_percent f', rows: function (a, db, S) { var r = statById(S, db, a[0], a[1]); if (!r || r.i.time === null) return []; return [[r.x.id, r.s.id, r.i.time, r.i.rows, Math.round(r.i.rows * r.i.pct / 100), histogram(r.x.t, r.s.cols[0]).length, r.i.rows, modCount(db, r.x.k) - r.i.at, 0]]; } };
  T.SYSTVF['sys.dm_db_stats_histogram'] = { cols: 'object_id i, stats_id i, step_number i, range_high_key m, range_rows f, equal_rows f, distinct_range_rows g, average_range_rows f', rows: function (a, db, S) { var r = statById(S, db, a[0], a[1]); if (!r) return []; return histogram(r.x.t, r.s.cols[0]).map(function (h, i) { return [r.x.id, r.s.id, i + 1, h[0], h[1], h[2], h[3], h[4]]; }); } };
  // Гистограмма первого столбца: не больше 200 шагов, границы — настоящие значения
  function histogram(t, col) {
    var i = T.colIndex(t, col), k = t.columns[i].type.kind, m = new Map(), l; t.rows.forEach(function (r) { var q = r[i] === null ? '\u0000null' : T.keyOf(r[i], k), e = m.get(q); if (e) e.n++; else m.set(q, { v: r[i], n: 1 }); });
    l = Array.from(m.values()).sort(function (a, b) { return a.v === null ? -1 : b.v === null ? 1 : T.cmpVal(a.v, b.v, T.isNum(t.columns[i].type) ? 'num' : k); }); var step = Math.max(1, Math.ceil(l.length / 190)), out0 = [], rr = 0, dr = 0;
    l.forEach(function (e, j) { if (j === 0 || j === l.length - 1 || j % step === 0) { out0.push([e.v === null ? null : T.display(e.v, t.columns[i].type), rr, e.n, dr, dr ? Math.round(rr / dr * 1000) / 1000 : 1]); rr = dr = 0; } else { rr += e.n; dr++; } }); return out0;
  }
  ddl('STATISTICS', {
    create: function () { var n = { name: this.name() }; this.expectKw('ON'); n.table = this.parseObjectName(); n.cols = this.parseNameList(); if (this.acceptKw('WHERE')) { var a = this.i, e = this.parseExpr(); n.filter = { expr: e, text: '(' + this.src2(a) + ')' }; } if (this.acceptKw('WITH')) n.opts = statOpts(this); return n; },
    drop: function () { var l = []; do { l.push(this.parseObjectName()); } while (this.acceptOp(',')); return { list: l }; }
  }, {
    create: function (st, S) {
      var o = objBy(S, st.table.parts.join('.'), st.line, 1088), db = curDb(S), k = T.tableKey(o.schema, o.name), t = o.x, id = T.tableId(db, k); if (o.kind !== 'table') throw E(1929, 'Невозможно создать статистику для объекта "' + st.table.name + '".', st.line); st.cols.forEach(function (c) { if (T.colIndex(t, c) < 0) throw E(1911, 'Имя столбца "' + c + '" не существует в целевой таблице или представлении.', st.line); });
      if (statList(S, db, k, t, id).some(function (s) { return same(s.name, st.name); })) throw E(1927, 'Статистика с именем "' + st.name + '" для таблицы "' + t.name + '" уже существует.', st.line); adm(db)['st:' + k + '|' + low(st.name)] = { name: st.name, cols: st.cols.map(function (c) { return t.columns[T.colIndex(t, c)].name; }), filter: st.filter, noauto: st.opts && st.opts.noauto }; statDone(S, db, k, t, st.name, st.opts && st.opts.pct || 100);
    },
    drop: function (st, S) { st.list.forEach(function (x) { if (x.parts.length < 2) throw err(102, 'Полная запись: DROP STATISTICS Таблица.Статистика;', st.line); var db = curDb(S), tp = x.parts.slice(0, -1), o = objBy(S, tp.join('.'), st.line, 3701), k = 'st:' + T.tableKey(o.schema, o.name) + '|' + low(x.name); if (!adm(db)[k]) throw E(3701, 'Не удалось удалить статистику "' + x.parts.join('.') + '", так как она не существует или отсутствует разрешение.', st.line, 'Статистику индекса удаляют вместе с индексом (DROP INDEX).'); delete adm(db)[k]; }); }
  });
  function statOpts(p) { var o = { pct: 100 }; do { var k = p.word(); if (k === 'SAMPLE') { var v = p.next(); o.pct = v.value; if (p.word() === 'ROWS') o.pct = null; } else if (k === 'NORECOMPUTE') o.noauto = true; else if (p.acceptOp('=')) p.next(); } while (p.acceptOp(',')); return o; }
  STMT['UPDATE STATISTICS'] = function (t) { this.i++; var n = { type: 'updatestats', table: this.parseObjectName(), line: t.line, names: null }; if (this.isOp('(')) n.names = this.parseNameList(); else if (this.peek().type === 'id' && !this.isGo()) n.names = [this.name()]; if (this.acceptKw('WITH')) n.opts = statOpts(this); return n; };
  run('updatestats', function (st, S) {
    var db = curDb(S), o = objBy(S, st.table.parts.join('.'), st.line, 2706), k = T.tableKey(o.schema, o.name), l = o.kind === 'table' ? statList(S, db, k, o.x, T.tableId(db, k)) : []; if (S.actx) needDb(S, db, 'ALTER', st.line, E(1088, 'Не удалось найти объект "' + st.table.name + '", так как он не существует, либо отсутствуют разрешения.', st.line), o.t);
    (st.names || [null]).forEach(function (n) { var hit = l.filter(function (s) { return n === null || same(s.name, n); }); if (n && !hit.length) throw E(2767, 'Не удалось найти статистику "' + n + '" в системных каталогах.', st.line, 'Статистики таблицы: SELECT name FROM sys.stats WHERE object_id = OBJECT_ID(N\'' + st.table.parts.join('.') + '\');'); hit.forEach(function (s) { statDone(S, db, k, o.x, s.name, st.opts && st.opts.pct || 100); }); });
  });
  proc('sp_updatestats', function (S) {
    return inTx(S, function () { var db = curDb(S); T.sysTables(db).forEach(function (x) { say(S, 'Обновление [' + x.schema + '].[' + x.t.name + ']'); var u = 0, q = 0; statList(S, db, x.k, x.t, x.id).forEach(function (s) { var i = statInfo(db, x.k, x.t, s.name); if (modCount(db, x.k) > i.at || (i.time === null && x.t.rows.length)) { statDone(S, db, x.k, x.t, s.name, 100); say(S, '    [' + s.name + '] обновлено...'); u++; } else { say(S, '    [' + s.name + '], обновление не требуется...'); q++; } }); say(S, '    Обновлено индексов (статистик): ' + u + ', не требовали обновления: ' + q + '.'); }); say(S, 'Статистика по всем таблицам обновлена.'); });
  });
  proc('sp_helpstats', function (S, a, line) { var o = objBy(S, arg(a, '@objname', 0), line), k = T.tableKey(o.schema, o.name), all = same(arg(a, '@results', 1, 'STATS'), 'ALL'), l = statList(S, S.db, k, o.x, T.tableId(S.db, k)).filter(function (s) { return all || !s.index; }); if (!l.length) { say(S, 'У этого объекта нет статистики.'); return; } out(S, 'statistics_name, statistics_keys m', l.map(function (s) { return [s.name, s.cols.join(', ')]; })); });

  /* ---------- Какие столбцы нужны запросу ---------- */
  function flatAnd(n, l) { if (!n) return l; if (n.type === 'paren') return flatAnd(n.expr, l); if (n.type === 'and') { flatAnd(n.left, l); flatAnd(n.right, l); } else l.push(n); return l; }
  function strip(n) { while (n && n.type === 'paren') n = n.expr; return n; }
  function walk(n, f) { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach(function (x) { walk(x, f); }); return; } if (f(n) === false) return; for (var k in n) if (k !== '_src' && k !== 'ltype' && k !== 'dtype' && n[k] && typeof n[k] === 'object') walk(n[k], f); }
  // Для таблицы запроса: столбцы с «=», с диапазоном и все остальные упомянутые
  function needs(q, r, t) {
    if (r.need) return r.need; var res = { eq: [], neq: [], all: [], star: false }, node = r.node, core = null, conds = [], alias = low(node.alias || node.name), st = q.st;
    function add(l, c) { c = t.columns[T.colIndex(t, c)].name; if (l.indexOf(c) < 0) l.push(c); }
    function mine(n) { n = strip(n); if (!n || n.type !== 'col') return null; var p = n.parts, c = p[p.length - 1]; if (p.length > 1 && low(p[p.length - 2]) !== alias) return null; return T.colIndex(t, c) >= 0 ? c : null; }
    walk(st, function (n) { if (core) return false; if (n.from && Array.isArray(n.from)) { var hit = false; n.from.forEach(function (f) { walk(f, function (y) { if (y === node || (y.type === 'table' && y.name === node.name && y.line === node.line && low(y.alias) === low(node.alias))) hit = true; if (y.type === 'derived') return false; }); }); if (hit) core = n; } });
    if (!core && (st.type === 'update' || st.type === 'delete')) core = st; if (!core) { r.need = res; return res; }
    flatAnd(core.where, conds); (core.from || []).forEach(function (f) { walk(f, function (y) { if (y.type === 'join' && y.on) flatAnd(y.on, conds); if (y.type === 'derived') return false; }); });
    conds.forEach(function (c) {
      var a, b; if (c.type === 'cmp') { a = mine(c.left); b = mine(c.right); if (a && b) return; if (!a && !b) return; add(c.op === '=' ? res.eq : c.op === '<>' ? res.all : res.neq, a || b); }
      else if (c.type === 'in' && !c.not && (a = mine(c.expr))) add(res.eq, a); else if (c.type === 'between' && !c.not && (a = mine(c.expr))) add(res.neq, a); else if (c.type === 'like' && !c.not && (a = mine(c.expr)) && strip(c.pattern).type === 'lit' && !/^[%_[]/.test(strip(c.pattern).value)) add(res.neq, a);
    });
    walk([core.items, core.where, core.groupBy, core.having, core.from, st.query && st.query.orderBy, core.sets], function (n) { if (n.type === 'star') { if (!n.qualifier || low(n.qualifier) === alias) res.star = true; } else if (n.type === 'col') { var c = mine(n); if (c) add(res.all, c); } });
    r.need = res; return res;
  }
  // Как читали таблицу: поиск по индексу, просмотр индекса, просмотр таблицы. → { ix, how, pages, lookup }
  function access(q, r) {
    if (r.acc) return r.acc; var t = r.db.tables[r.key], best = null; if (!t) return null; var n = needs(q, r, t), l = T.tableIndexes(t).filter(function (x) { return !x.disabled; }), base = l[0], full = Math.max(1, pagesOf(t, base));
    l.forEach(function (x) { if (!x.cols.length || x.filter) return; var c = x.cols[0].name, eq = n.eq.indexOf(c) >= 0, rg = n.neq.indexOf(c) >= 0; if (!eq && !rg) return; var cover = x.clustered || (!n.star && n.all.every(function (z) { return has(x.cols, z) || (x.include || []).some(function (y) { return same(y, z); }) || (base.clustered && has(base.cols, z)); })), sel = eq ? x.unique && x.cols.length === 1 ? 1 : Math.max(1, t.rows.length / distinct(t, c)) : t.rows.length * 0.3, cost = 2 + Math.ceil(pagesOf(t, x) * sel / Math.max(1, t.rows.length)) + (cover ? 0 : Math.ceil(sel) * 2); if (cost < full + 1 && (!best || cost < best.pages)) best = { ix: x.id, how: 'seek', pages: cost, lookup: cover ? null : base.id }; });
    if (!best && !n.star && n.all.length) l.forEach(function (x) { if (x.id > 1 && !x.filter && n.all.every(function (z) { return has(x.cols, z) || (x.include || []).some(function (y) { return same(y, z); }) || (base.clustered && has(base.cols, z)); })) { var p = pagesOf(t, x); if (p < full && (!best || p < best.pages)) best = { ix: x.id, how: 'scan', pages: p + 1 }; } });
    r.acc = best || { ix: base.id, how: 'scan', pages: full + 1 }; r.full = full; return r.acc;
  }
  function distinct(t, c) { var d = t._dist && t._dist.rows === t.rows ? t._dist : (t._dist = { rows: t.rows }), k = low(c); if (!d[k]) { var i = T.colIndex(t, c), s = new Set(); t.rows.forEach(function (r) { s.add(r[i]); }); d[k] = Math.max(1, s.size); } return d[k]; }
  function cost(q) { if (q.c) return q.c; var rd = 0; q.reads.forEach(function (r) { var a = access(q, r); if (a) rd += a.pages; }); if (q.kind !== 'select' && q.kind !== 'exec') rd += q.rows * 3; q.c = { reads: rd, cpu: 90 + rd * 11 + q.rows * 2, writes: q.kind === 'select' ? 0 : q.rows, dur: 120 + rd * 14 + q.rows * 3 }; return q.c; }
  V('dm_db_index_usage_stats', 'database_id s, object_id i, index_id i, user_seeks g, user_scans g, user_lookups g, user_updates g, last_user_seek d, last_user_scan d, last_user_lookup d, last_user_update d, system_seeks g, system_scans g, system_lookups g, system_updates g', function (cur, S) {
    var m = {}, o = []; function rec(db, key, ix) { var id = T.dbId(S, db.name), k = id + '|' + key + '|' + ix, t = db.tables[key]; if (!t) return null; return m[k] || (m[k] = [id, T.tableId(db, key), ix, 0, 0, 0, 0, null, null, null, null, 0, 0, 0, 0]); }
    (S.qlog || []).forEach(function (q) {
      q.reads.forEach(function (r) { if (q.kind !== 'select' && r.node.mark === undefined && q.kind !== 'insert' && !q.st.from) { /* цель UPDATE и DELETE тоже читается */ } var a = access(q, r), x = a && rec(r.db, r.key, a.ix); if (!x) return; if (a.how === 'seek') { x[3]++; x[7] = q.t; } else { x[4]++; x[8] = q.t; } if (a.lookup !== null && a.lookup !== undefined) { var y = rec(r.db, r.key, a.lookup); y[5]++; y[9] = q.t; } });
      if (q.kind !== 'select' && q.kind !== 'exec' && q.st.target && q.rows) { var p = q.st.target.parts, key = T.tableKey(p.length > 1 ? p[p.length - 2] || 'dbo' : 'dbo', p[p.length - 1]), t = q.db.tables[key]; if (t) T.tableIndexes(t).forEach(function (x) { var z = rec(q.db, key, x.id); z[6]++; z[10] = q.t; }); }
    }); keys(m).forEach(function (k) { o.push(m[k]); }); return o;
  });
  function missing(S) { // недостающие индексы: условие есть, подходящего индекса нет
    var m = {}, l = [];
    (S.qlog || []).forEach(function (q) { if (q.kind === 'insert' && !q.reads.length) return; q.reads.forEach(function (r) {
      var t = r.db.tables[r.key], a = t && access(q, r), n; if (!a || a.how === 'seek' || t.rows.length < 100) return; n = r.need; if (!n.eq.length && !n.neq.length) return; if (T.tableIndexes(t).some(function (x) { return x.id > 0 && x.cols[0] && (n.eq[0] ? n.eq : n.neq).indexOf(x.cols[0].name) >= 0; })) return;
      function ord(z) { return z.slice().sort(function (x, y) { return T.colIndex(t, x) - T.colIndex(t, y); }).map(function (c) { return '[' + c + ']'; }).join(', ') || null; }
      var inc = (n.star ? t.columns.map(function (c) { return c.name; }) : n.all).filter(function (c) { return n.eq.indexOf(c) < 0 && n.neq.indexOf(c) < 0; }), k = r.db.name + '|' + r.key + '|' + ord(n.eq) + '|' + ord(n.neq) + '|' + ord(inc); if (!m[k]) { m[k] = { db: r.db, key: r.key, t: t, eq: ord(n.eq), neq: ord(n.neq), inc: ord(inc), n: 0, reads: 0, seq: l.length + 1, full: r.full }; l.push(m[k]); } m[k].n++; m[k].reads += a.pages; m[k].last = q.t;
    }); }); return l;
  }
  V('dm_db_missing_index_details', 'index_handle i, database_id s, object_id i, equality_columns m, inequality_columns m, included_columns m, statement m', function (db, S) { return missing(S).map(function (x) { return [x.seq * 2, T.dbId(S, x.db.name), T.tableId(x.db, x.key), x.eq, x.neq, x.inc, '[' + x.db.name + '].[' + T.tableSchema(x.t) + '].[' + x.t.name + ']']; }); });
  V('dm_db_missing_index_groups', 'index_group_handle i, index_handle i', function (db, S) { return missing(S).map(function (x) { return [x.seq * 2 - 1, x.seq * 2]; }); });
  V('dm_db_missing_index_group_stats', 'group_handle i, unique_compiles g, user_seeks g, user_scans g, last_user_seek d, avg_total_user_cost f, avg_user_impact f, system_seeks g, system_scans g', function (db, S) { return missing(S).map(function (x) { return [x.seq * 2 - 1, 1, x.n, 0, x.last, Math.round((0.0033 + x.reads / x.n * 0.00078) * 10000) / 10000, Math.round((100 - 100 / Math.max(1.4, x.full / 3)) * 100) / 100, 0, 0]; }); });
  T.SYSTVF['sys.dm_db_missing_index_columns'] = { cols: 'column_id i, column_name, column_usage', rows: function (a, db, S) { var x = first(missing(S), function (y) { return y.seq * 2 === a[0]; }), o = []; if (x) [['eq', 'EQUALITY'], ['neq', 'INEQUALITY'], ['inc', 'INCLUDE']].forEach(function (z) { if (x[z[0]]) x[z[0]].split(', ').forEach(function (c) { c = c.slice(1, -1); o.push([T.colIndex(x.t, c) + 1, c, z[1]]); }); }); return o; } };

  /* ---------- Другие сеансы: учебная картина блокировок ----------
     58 изменил строку и не закрыл транзакцию, 61 ждёт эту строку, 63 ждёт таблицу, 65 ничем не занят. KILL 58 освобождает остальных */
  function sessions(S) {
    var s = srv(S), d, t, pk, n, q; if (s.sessions) return s.sessions;
    d = S.dbs.shop || first(vals(S.dbs), function (x) { return !sysDbName(x.name) && x !== S.home; }) || S.home || S.db; t = first(vals(d.tables), function (x) { return same(x.name, 'Orders'); }) || vals(d.tables).sort(function (a, b) { return b.rows.length - a.rows.length; })[0] || { name: 'T', columns: [{ name: 'id' }], rows: [[1]] };
    pk = (first(t.keys || [], function (k) { return k.kind === 'PK'; }) || { cols: [t.columns[0].name] }).cols[0]; n = t.rows.length ? t.rows[0][T.colIndex(t, pk)] : 1; q = 'dbo.' + t.name; var col = (first(t.columns, function (c) { return /^status$/i.test(c.name); }) || t.columns[t.columns.length - 1]).name, T0 = Date.UTC(2026, 0, 12, 11, 40, 0), u = 'STUDENT-PC\\';
    function m(k) { return S.now - k * 60000; }
    s.sessions = [
      { id: 58, user: true, login: u + 'kassa', host: 'KASSA-03', prog: 'Касса магазина', db: d.name, status: 'sleeping', cmd: 'AWAITING COMMAND', tran: 1, start: m(14), req: m(12), login_time: m(95), cpu: 31, reads: 420, writes: 6, sql: 'BEGIN TRANSACTION;\r\nUPDATE ' + q + ' SET ' + col + ' = N\'Отменён\' WHERE ' + pk + ' = ' + n + ';', key: n, holds: [['OBJECT', 'IX'], ['PAGE', 'IX'], ['KEY', 'X']] },
      { id: 61, user: true, login: u + 'otchet', host: 'PC-ANALYST', prog: 'Отчёт по заказам', db: d.name, status: 'suspended', cmd: 'SELECT', tran: 0, start: m(9), req: m(9), login_time: m(40), cpu: 78, reads: 1530, writes: 0, wait: 'LCK_M_S', blk: 58, sql: 'SELECT ' + col + ', COUNT(*) AS n FROM ' + q + ' GROUP BY ' + col + ';', key: n, holds: [['OBJECT', 'IS'], ['PAGE', 'IS']], waits: ['KEY', 'S'] },
      { id: 63, user: true, login: 'NT SERVICE\\SQLSERVERAGENT', host: SRV, prog: 'SQLAgent - TSQL JobStep (Job 0x5E1D : Step 1)', db: d.name, status: 'suspended', cmd: 'ALTER INDEX', tran: 1, start: m(6), req: m(6), login_time: m(6), cpu: 12, reads: 64, writes: 0, wait: 'LCK_M_SCH_M', blk: 61, sql: 'ALTER INDEX ALL ON ' + q + ' REBUILD;', holds: [], waits: ['OBJECT', 'Sch-M'], after: 58 },
      { id: 65, user: true, login: u + 'sklad', host: 'SKLAD-01', prog: 'Microsoft SQL Server Management Studio - Query', db: 'master', status: 'sleeping', cmd: 'AWAITING COMMAND', tran: 0, start: m(52), req: m(51), login_time: m(180), cpu: 15, reads: 88, writes: 0, sql: 'SELECT @@VERSION;', holds: [] }
    ]; s.sessions.forEach(function (x) { x.table = { db: d, t: t }; }); s.t0 = T0; return s.sessions;
  }
  function done61(x) { return withProps(x, { status: 'sleeping', cmd: 'AWAITING COMMAND', wait: null, blk: 0, waits: null, holds: [], tran: 0 }); }
  function killSession(S, id) { // после отключения ждавшие продолжают работу — если их не держит кто-то ещё
    var s = srv(S), l = sessions(S).filter(function (x) { return x.id !== id; }), again = true, alive;
    while (again) { again = false; alive = {}; l.forEach(function (x) { if (x.holds.length) alive[x.id] = 1; }); l = l.map(function (x) { if (!x.blk || alive[x.blk]) return x; again = true; return x.after && alive[x.after] ? withProps(x, { blk: x.after }) : done61(x); }); }
    s.sessions = l; errlog(S, 'Process ID ' + id + ' was killed by hostname STUDENT-PC, host process ID 4242.');
  }
  T.addStatement('KILL', function (t) { this.i++; var n = { type: 'kill', line: t.line }, x = this.next(); if (x.type === 'num') n.id = x.value; else if (x.type === 'str') n.uow = x.value; else if (x.type === 'id' && /^(QUERY|STATS)$/i.test(x.value)) { rest(this); n.other = true; } else throw this.fail(x); if (this.acceptKw('WITH')) { this.expectWord('STATUSONLY'); n.only = true; } return n; }, function (st, S) {
    wr(S); needSrv(S, 'ALTER ANY CONNECTION', st.line, E(6102, 'Пользователь не имеет разрешения на использование инструкции KILL.', st.line)); if (st.other || st.uow) return;
    var x = first(sessions(S), function (y) { return y.id === st.id; }); if (st.id === SPID) throw E(6104, 'Нельзя использовать KILL для завершения собственного процесса.', st.line, SPID + ' — это вы сами (@@SPID).'); if (st.id < 1 || st.id > 32767) throw E(6101, 'Недопустимый идентификатор сеанса ' + st.id + '.', st.line); if (sysSessions(S).some(function (y) { return y.id === st.id; })) throw E(6107, 'Можно завершать только пользовательские процессы.', st.line, 'Сеансы с номерами до 50 — это сам сервер.'); if (!x) throw E(6106, 'Идентификатор процесса ' + st.id + ' не является идентификатором активного процесса.', st.line, 'Кто подключён: EXEC sp_who2; или SELECT session_id FROM sys.dm_exec_sessions;');
    if (st.only) { say(S, 'SPID ' + st.id + ': откат транзакции выполняется. Предполагаемое завершение отката: 0%. Предполагаемое оставшееся время: 0 секунд.'); return; } killSession(S, st.id);
  });
  function sysSessions() { return [[1, 'LOG WRITER'], [2, 'RECOVERY WRITER'], [3, 'LAZY WRITER'], [5, 'LOCK MONITOR'], [9, 'SIGNAL HANDLER'], [12, 'CHECKPOINT'], [24, 'TASK MANAGER']].map(function (x) { return { id: x[0], login: 'sa', cmd: x[1], db: 'master', status: 'background', start: STARTED, req: STARTED, login_time: STARTED, cpu: 120 + x[0] * 7, reads: 0, writes: 0, tran: 0, holds: [] }; }); }
  function self(S) { return { id: SPID, user: true, me: true, login: T.loginName(S), host: 'STUDENT-PC', prog: 'SELECT с нуля', db: S.db.name, status: 'running', cmd: 'SELECT', tran: S.tran.count, start: S.now, req: S.now, login_time: STARTED + 1800000, cpu: 15 + (S.qlog || []).length, reads: 640, writes: 0, sql: S.stNow ? stText(S.stNow) : 'SELECT 1;', holds: [] }; }
  function everyone(S, all) { var l = [self(S)].concat(sessions(S)); if (S.actx && !token(S, S.db).sys && !srvCan(S, token(S, S.db).login, ['VIEW SERVER STATE'])) return [l[0]]; return (all ? sysSessions(S) : []).concat(l).sort(function (a, b) { return a.id - b.id; }); }
  function handle(kind, v) { return '02000000' + hexOf(kind + ':' + v, 20) + pad('', 24); }
  function sHandle(x) { return handle('sql', x.sql || ''); }
  V('dm_exec_sessions', 'session_id s, login_time d, host_name, program_name, host_process_id i, client_interface_name, security_id, login_name, nt_domain, nt_user_name, status, cpu_time i, memory_usage i, total_scheduled_time i, total_elapsed_time i, endpoint_id i, last_request_start_time d, last_request_end_time d, reads g, writes g, logical_reads g, is_user_process b, text_size i, language, date_format v3, date_first s, quoted_identifier b, arithabort b, ansi_nulls b, transaction_isolation_level s, lock_timeout i, deadlock_priority i, row_count g, prev_error i, original_login_name, group_id i, database_id s, authenticating_database_id i, open_transaction_count i', function (db, S) {
    var ISO = { 'READ UNCOMMITTED': 1, 'READ COMMITTED': 2, 'REPEATABLE READ': 3, SERIALIZABLE: 4, SNAPSHOT: 5 };
    return everyone(S, true).map(function (x) { var w = x.user && /^(.+)\\(.+)$/.exec(x.login), st = x.me ? S.settings : {}; return [x.id, x.login_time, x.user ? x.host : null, x.user ? x.prog : null, x.user ? 3000 + x.id * 13 : null, x.user ? '.Net SqlClient Data Provider' : null, BIN(loginSid(x.login, 'U')), x.login, w ? w[1] : null, w ? w[2] : null, x.status === 'suspended' ? 'running' : x.status, x.cpu, 4, x.cpu + 9, x.cpu * 3, x.user ? 4 : 0, x.req, x.status === 'sleeping' ? x.req + 400 : x.req, x.me ? 12 : Math.floor(x.reads / 40), x.writes, x.reads, yes(x.user), 2147483647, st.language === 'us_english' || !st.language ? 'us_english' : 'русский', st.dateformat || 'dmy', st.datefirst || 1, 1, 1, 1, ISO[st.isolation] || 2, st.lock_timeout === undefined ? -1 : st.lock_timeout, 0, x.me ? S.rowcount : 1, 0, x.me ? ME : x.login, 2, T.dbId(S, x.db), 1, x.tran]; });
  }, 'security_id');
  function waitMs(S, x) { return x.wait ? S.now - x.req : 0; }
  function waitRes(S, x) { if (!x.waits) return ''; var o = x.table, id = T.dbId(S, o.db.name); return x.waits[0] === 'KEY' ? 'KEY: ' + id + ':72057594043629568 (' + low(hexOf('key:' + x.key, 6)) + ')' : 'OBJECT: ' + id + ':' + tid(o) + ':0 '; }
  function tid(o) { var k = first(keys(o.db.tables), function (z) { return same(o.db.tables[z].name, o.t.name); }); return k ? T.tableId(o.db, k) : 0; }
  V('dm_exec_requests', 'session_id s, request_id i, start_time d, status, command, sql_handle, statement_start_offset i, statement_end_offset i, plan_handle, database_id s, user_id i, connection_id, blocking_session_id s, wait_type, wait_time i, last_wait_type, wait_resource, open_transaction_count i, transaction_id g, percent_complete f, estimated_completion_time g, cpu_time i, total_elapsed_time i, scheduler_id i, reads g, writes g, logical_reads g, transaction_isolation_level s, row_count g, granted_query_memory i, dop i', function (db, S) { return everyone(S, true).filter(function (x) { return x.status !== 'sleeping'; }).map(function (x) { return [x.id, 0, x.req, x.status, x.cmd, x.user ? BIN(sHandle(x)) : null, 0, -1, x.user ? BIN(handle('plan', x.sql)) : null, T.dbId(S, x.db), 1, x.user ? guid('conn:' + x.id) : null, x.blk || 0, x.wait || null, waitMs(S, x), x.wait || 'MISCELLANEOUS', waitRes(S, x), x.tran, x.user ? 260000 + x.id : 0, 0, 0, x.cpu, x.me ? 3 : S.now - x.req, x.id % 8, 0, x.writes, x.reads, 2, 1, 0, 1]; }); }, 'sql_handle plan_handle');
  V('dm_exec_connections', 'session_id i, most_recent_session_id i, connect_time d, net_transport, protocol_type, endpoint_id i, encrypt_option, auth_scheme, num_reads i, num_writes i, client_net_address, client_tcp_port i, local_net_address, local_tcp_port i, connection_id, most_recent_sql_handle', function (db, S) { return everyone(S).map(function (x) { var loc = x.me || x.host === SRV; return [x.id, x.id, x.login_time, loc ? 'Shared memory' : 'TCP', 'TSQL', 4, 'TRUE', 'NTLM', 14, 22, loc ? '<local machine>' : '192.168.10.' + x.id, loc ? null : 49152 + x.id, loc ? null : '192.168.10.5', loc ? null : 1433, guid('conn:' + x.id), BIN(sHandle(x))]; }); }, 'most_recent_sql_handle');
  V('dm_os_waiting_tasks', 'session_id s, exec_context_id i, wait_duration_ms g, wait_type, blocking_session_id s, resource_description m', function (db, S) { return everyone(S).filter(function (x) { return x.wait; }).map(function (x) { var o = x.table, k = x.waits[0] === 'KEY'; return [x.id, 0, waitMs(S, x), x.wait, x.blk, k ? 'keylock hobtid=72057594043629568 dbid=' + T.dbId(S, o.db.name) + ' id=lock1f4 mode=X associatedObjectId=72057594043629568' : 'objectlock lockPartition=0 objid=' + tid(o) + ' subresource=FULL dbid=' + T.dbId(S, o.db.name) + ' id=lock2a8 mode=IX associatedObjectId=' + tid(o)]; }); });
  // Блокировки открытой транзакции самого ученика: таблицы, которые она изменила
  function myLocks(S) {
    var o = [], id; if (!S.tran.count || !S.tran.base) return o;
    S.tran.base.forEach(function (b) { id = T.dbId(S, b.db.name); keys(b.db.tables).forEach(function (k) { var t = b.db.tables[k], old = b.tables[k]; if (t === old) return; var tb = T.tableId(b.db, k), n = 0; if (!old || old.modified !== t.modified || old.indexes !== t.indexes || old.keys !== t.keys) { o.push([id, 'OBJECT', '', tb, 'Sch-M']); return; } if (old.rows === t.rows) return; o.push([id, 'OBJECT', '', tb, 'IX']); o.push([id, 'PAGE', '1:' + (200 + hash(k) % 800), 72057594043000000 + tb % 1000000, 'IX']); var was = new Set(old.rows), ch = t.rows.filter(function (r) { return !was.has(r); }), now = new Set(t.rows), gone = old.rows.length + ch.length > t.rows.length ? old.rows.filter(function (r) { return !now.has(r); }) : []; if (ch.length + gone.length > 5000) { o[o.length - 2][4] = 'X'; o.pop(); return; } var pk = first(t.keys || [], function (q) { return q.kind === 'PK'; }), ix = pk && pk.cols.map(function (c) { return T.colIndex(t, c.name || c); }), seen = {}; (ix ? ch.concat(gone) : ch.length > gone.length ? ch : gone).slice(0, 200).forEach(function (r) { var v = ix ? ix.map(function (q) { return r[q]; }).join('|') : 'n' + n++; if (seen[v]) return; seen[v] = 1; o.push([id, ix ? 'KEY' : 'RID', ix ? '(' + low(hexOf('key:' + k + v, 6)) + ')' : '1:' + (200 + hash(k) % 800) + ':' + (n - 1), 72057594043000000 + tb % 1000000, 'X']); }); }); }); return o;
  }
  V('dm_tran_locks', 'resource_type, resource_subtype, resource_database_id i, resource_description, resource_associated_entity_id g, resource_lock_partition i, request_mode, request_type, request_status, request_reference_count s, request_session_id i, request_exec_context_id i, request_request_id i, request_owner_type, request_owner_id g', function (db, S) {
    var o = []; function put(x, type, d, desc, ent, mode, st) { o.push([type, '', d, desc, ent, 0, mode, 'LOCK', st, 1, x, 0, 0, type === 'DATABASE' ? 'SHARED_TRANSACTION_WORKSPACE' : 'TRANSACTION', 260000 + x]); }
    everyone(S).forEach(function (x) {
      var d = T.dbId(S, x.db), b = x.table, t = b && tid(b); if (!/^(master|tempdb)$/i.test(x.db)) put(x.id, 'DATABASE', d, '', 0, 'S', 'GRANT'); if (x.me) { myLocks(S).forEach(function (l) { put(x.id, l[1], l[0], l[2], l[3], l[4], 'GRANT'); }); return; }
      function one(r, mode, st) { put(x.id, r, T.dbId(S, b.db.name), r === 'PAGE' ? '1:312' : r === 'KEY' ? '(' + low(hexOf('key:' + x.key, 6)) + ')' : '', r === 'OBJECT' ? t : 72057594043629568, mode, st); } x.holds.forEach(function (h) { one(h[0], h[1], 'GRANT'); }); if (x.waits) one(x.waits[0], x.waits[1], 'WAIT');
    }); return o;
  });
  V('dm_tran_session_transactions', 'session_id i, transaction_id g, is_user_transaction b, is_local b, open_transaction_count i', function (db, S) { return everyone(S).filter(function (x) { return x.tran; }).map(function (x) { return [x.id, 260000 + x.id, 1, 1, x.tran]; }); });
  V('dm_tran_active_transactions', 'transaction_id g, name, transaction_begin_time d, transaction_type i, transaction_state i', function (db, S) { return everyone(S).filter(function (x) { return x.tran; }).map(function (x) { return [260000 + x.id, x.cmd === 'ALTER INDEX' ? 'ALTER INDEX' : x.me && S.tran.name || 'user_transaction', x.start, 1, 2]; }); });
  V('dm_tran_database_transactions', 'transaction_id g, database_id i, database_transaction_begin_time d, database_transaction_type i, database_transaction_state i, database_transaction_log_record_count g, database_transaction_log_bytes_used g', function (db, S) { return everyone(S).filter(function (x) { return x.tran; }).map(function (x) { var n = x.me ? myLocks(S).length : x.writes; return [260000 + x.id, T.dbId(S, x.db), x.start, 1, 4, n, n * 140]; }); });
  view('sys', 'sysprocesses', 'spid s, kpid s, blocked s, waittype, waittime g, lastwaittype, waitresource, dbid s, uid s, cpu i, physical_io g, memusage i, login_time d, last_batch d, open_tran s, status, hostname, program_name, cmd, loginame, sql_handle', function (db, S) { return everyone(S, true).map(function (x) { return [x.id, 0, x.blk || 0, null, waitMs(S, x), x.wait || 'MISCELLANEOUS', waitRes(S, x), T.dbId(S, x.db), 1, x.cpu, 0, 4, x.login_time, x.req, x.tran, x.status, x.host || '', x.prog || '', x.cmd, x.login, BIN(sHandle(x))]; }); }); T.SYSVIEWS['master.dbo'].sysprocesses = T.SYSVIEWS.sys.sysprocesses;
  proc('sp_who', function (S, a, line) { var n = arg(a, '@loginame', 0), l = everyone(S, true); if (n && same(n, 'active')) l = l.filter(function (x) { return x.cmd !== 'AWAITING COMMAND'; }); else if (n && /^\d+$/.test(n)) l = l.filter(function (x) { return x.id === +n; }); else if (n) { l = l.filter(function (x) { return same(x.login, n); }); if (!l.length) throw E(15007, '"' + n + '" не является допустимым именем входа, или отсутствуют разрешения.', line); } out(S, 'spid s, ecid s, status, loginame, hostname, blk, dbname, cmd, request_id i', l.map(function (x) { return [x.id, 0, x.status, x.login, x.host || '', String(x.blk || 0), x.db, x.cmd, 0]; })); });
  proc('sp_who2', function (S, a) { var n = arg(a, '@loginame', 0), l = everyone(S, true); if (n && same(n, 'active')) l = l.filter(function (x) { return x.cmd !== 'AWAITING COMMAND'; }); else if (n && /^\d+$/.test(n)) l = l.filter(function (x) { return x.id === +n; }); function dt(v) { var d = new Date(v); return pad(d.getUTCMonth() + 1, 2) + '/' + pad(d.getUTCDate(), 2) + ' ' + T.fmtDateTime(v).slice(11, 19); } out(S, 'SPID, Status, Login, HostName, BlkBy, DBName, Command, CPUTime, DiskIO, LastBatch, ProgramName, SPID2, REQUESTID', l.map(function (x) { return [String(x.id), x.me ? 'RUNNABLE' : x.status === 'sleeping' ? 'sleeping' : up(x.status), x.login, x.host || '  .', x.blk ? String(x.blk) : '  .', x.db, x.cmd, String(x.cpu), String(x.writes), dt(x.req), x.prog || '', String(x.id), '0']; })); });
  proc('sp_lock', function (S) { out(S, 'spid s, dbid s, ObjId i, IndId s, Type, Resource, Mode, Status', T.SYSVIEWS.sys.dm_tran_locks.rows(S.db, S).map(function (r) { return [r[10], r[2], r[0] === 'OBJECT' ? r[4] : 0, 0, { DATABASE: 'DB', OBJECT: 'TAB', PAGE: 'PAG', KEY: 'KEY', RID: 'RID' }[r[0]], r[3], r[6], r[8]]; })); });
  T.SYSTVF['sys.dm_exec_input_buffer'] = { cols: 'event_type, parameters s, event_info m', rows: function (a, db, S) { var x = first(everyone(S), function (y) { return y.id === a[0]; }); return x ? [['Language Event', 0, x.sql]] : []; } };

  /* ---------- Статистика запросов ---------- */
  function batches(S, from, only) { // одинаковые по тексту запросы — одна строка
    var m = {}, l = []; (S.qlog || []).forEach(function (q) { if (q.no <= (from || 0) || q.kind === 'exec' || (only && !only(q)) || q.st === S.stNow) return; var tx = stText(q.st), k = q.dbn + '|' + tx.replace(/\s+/g, ' '), c = cost(q), g = m[k]; if (!g) { g = m[k] = { text: tx, db: q.dbn, mod: q.mod, n: 0, first: q.t, reads: 0, cpu: 0, dur: 0, rows: 0, writes: 0, mn: null, mx: null, seq: l.length + 1, kind: q.kind, adhoc: !q.mod }; l.push(g); } g.n++; g.last = q.t; g.reads += c.reads; g.cpu += c.cpu; g.dur += c.dur; g.rows += q.rows; g.writes += c.writes; g.lastc = c; g.lastr = q.rows; ['reads', 'cpu', 'dur'].forEach(function (z) { g['mn' + z] = Math.min(g['mn' + z] === undefined ? 1e15 : g['mn' + z], c[z]); g['mx' + z] = Math.max(g['mx' + z] || 0, c[z]); }); g.mnr = Math.min(g.mnr === undefined ? 1e15 : g.mnr, q.rows); g.mxr = Math.max(g.mxr || 0, q.rows); }); return l;
  }
  function cached(S) { return batches(S, S.server ? S.server.cleared.cache : 0); }
  function qhash(g) { return hexOf('qh:' + low(g.text).replace(/n?'[^']*'|\b\d+(\.\d+)?\b/g, '?').replace(/\s+/g, ' '), 8); }
  V('dm_exec_query_stats', 'sql_handle, statement_start_offset i, statement_end_offset i, plan_generation_num g, plan_handle, creation_time d, last_execution_time d, execution_count g, total_worker_time g, last_worker_time g, min_worker_time g, max_worker_time g, total_physical_reads g, last_physical_reads g, total_logical_writes g, last_logical_writes g, total_logical_reads g, last_logical_reads g, min_logical_reads g, max_logical_reads g, total_elapsed_time g, last_elapsed_time g, min_elapsed_time g, max_elapsed_time g, query_hash, query_plan_hash, total_rows g, last_rows g, min_rows g, max_rows g, total_dop g, last_dop g, total_grant_kb g', function (db, S) { return cached(S).map(function (g) { return [BIN(handle('sql', g.text)), 0, -1, 1, BIN(handle('plan', g.text)), g.first, g.last, g.n, g.cpu, g.lastc.cpu, g.mncpu, g.mxcpu, 0, 0, g.writes, g.lastc.writes, g.reads, g.lastc.reads, g.mnreads, g.mxreads, g.dur, g.lastc.dur, g.mndur, g.mxdur, BIN(qhash(g)), BIN(hexOf('ph:' + qhash(g), 8)), g.rows, g.lastr, g.mnr, g.mxr, g.n, 1, 0]; }); }, 'sql_handle plan_handle query_hash query_plan_hash');
  T.SYSTVF['sys.dm_exec_sql_text'] = { cols: 'dbid s, objectid i, number s, encrypted b, text m', rows: function (a, db, S) {
    var h = binHex(a[0]), r = null; if (!h) return []; (S.qlog || []).some(function (q) { var x = stText(q.st), m; if (handle('sql', x) !== h && handle('plan', x) !== h) return false; m = q.mod && first(T.sysMods(q.db), function (z) { return z.id === q.mod; }); r = [m ? T.dbId(S, q.dbn) : null, m ? m.id : null, null, 0, m ? m.text : x]; return true; });
    if (!r) first(everyone(S), function (x) { if (x.sql && (sHandle(x) === h || handle('plan', x.sql) === h)) { r = [null, null, null, 0, x.sql]; return true; } }); if (!r) T.sysMods(db).forEach(function (m) { if (handle('proc', m.id) === h) r = [T.dbId(S, db.name), m.id, 1, 0, m.text]; }); return r ? [r] : [];
  } };
  if (!T.SYSTVF['sys.dm_exec_query_plan']) T.SYSTVF['sys.dm_exec_query_plan'] = { cols: 'dbid s, objectid i, number s, encrypted b, query_plan m', rows: function (a) { return a[0] === null ? [] : [[null, null, null, 0, '<ShowPlanXML xmlns="http://schemas.microsoft.com/sqlserver/2004/07/showplan" Version="1.564" />']]; } };
  V('dm_exec_procedure_stats', 'database_id i, object_id i, type c2, type_desc, sql_handle, plan_handle, cached_time d, last_execution_time d, execution_count g, total_worker_time g, total_logical_reads g, total_elapsed_time g, last_elapsed_time g', function (db, S) {
    var m = {}; (S.qlog || []).forEach(function (q) { if (q.no <= (S.server && S.server.cleared.cache || 0)) return; if (q.kind === 'exec') { var k = q.pdb + q.proc.id, g = m[k] = m[k] || { p: q.proc, db: q.pdb, n: 0, f: q.t, r: 0, c: 0, d: 0 }; g.n++; g.l = q.t; } }); (S.qlog || []).forEach(function (q) { var g = q.kind !== 'exec' && q.mod && first(vals(m), function (x) { return x.p.id === q.mod; }), c; if (g) { c = cost(q); g.r += c.reads; g.c += c.cpu; g.d += c.dur; } });
    return vals(m).map(function (g) { return [T.dbId(S, g.db), g.p.id, 'P ', 'SQL_STORED_PROCEDURE', BIN(handle('proc', g.p.id)), BIN(handle('proc', g.p.id)), g.f, g.l, g.n, g.c + 60 * g.n, g.r, g.d + 80 * g.n, Math.round((g.d + 80 * g.n) / g.n)]; });
  }, 'sql_handle plan_handle');
  V('dm_exec_cached_plans', 'refcounts i, usecounts i, size_in_bytes i, cacheobjtype, objtype, plan_handle, pool_id i', function (db, S) { return cached(S).map(function (g) { return [2, g.n, 24576 + g.text.length * 32, 'Compiled Plan', g.mod ? 'Proc' : 'Adhoc', BIN(handle('plan', g.text)), 2]; }); }, 'plan_handle');

  /* ---------- Query Store ---------- */
  function qstore(S, db) { return batches(S, S.server ? S.server.cleared['qs:' + low(db.name)] : 0, function (q) { return q.qs && same(q.dbn, db.name); }).filter(function (g) { return !(adm(db)['qsdel:' + g.seq]); }); }
  V('database_query_store_options', 'desired_state s, desired_state_desc, actual_state s, actual_state_desc, readonly_reason i, current_storage_size_mb g, flush_interval_seconds g, interval_length_minutes g, max_storage_size_mb g, stale_query_threshold_days g, max_plans_per_query g, query_capture_mode s, query_capture_mode_desc, size_based_cleanup_mode s, size_based_cleanup_mode_desc, wait_stats_capture_mode s, wait_stats_capture_mode_desc', function (db) { var p = props(db), on = !!p.query_store, m = on ? p['qs:OPERATION_MODE'] || 'READ_WRITE' : 'OFF', st = { OFF: 0, READ_ONLY: 1, READ_WRITE: 2 }[m], c = p['qs:QUERY_CAPTURE_MODE'] || 'AUTO', z = p['qs:SIZE_BASED_CLEANUP_MODE'] || 'AUTO', w = p['qs:WAIT_STATS_CAPTURE_MODE'] || 'ON'; return [[st, m, st, m, 0, on ? 1 : 0, p['qs:DATA_FLUSH_INTERVAL_SECONDS'] || 900, p['qs:INTERVAL_LENGTH_MINUTES'] || 60, p['qs:MAX_STORAGE_SIZE_MB'] || 1000, p['qs:CLEANUP_POLICY'] || 30, p['qs:MAX_PLANS_PER_QUERY'] || 200, { ALL: 1, AUTO: 2, NONE: 3, CUSTOM: 4 }[c], c, z === 'AUTO' ? 1 : 0, z, w === 'ON' ? 1 : 0, w]]; });
  V('query_store_query_text', 'query_text_id g, query_sql_text m, statement_sql_handle, is_part_of_encrypted_module b, has_restricted_text b', function (db, S) { return qstore(S, db).map(function (g) { return [g.seq, g.text, BIN(handle('sql', g.text)), 0, 0]; }); }, 'statement_sql_handle');
  V('query_store_query', 'query_id g, query_text_id g, context_settings_id g, object_id g, query_hash, is_internal_query b, query_parameterization_type t, query_parameterization_type_desc, initial_compile_start_time d, last_compile_start_time d, last_execution_time d, count_compiles g, avg_compile_duration f, avg_optimize_duration f', function (db, S) { return qstore(S, db).map(function (g) { return [g.seq, g.seq, 1, g.mod, BIN(qhash(g)), 0, 0, 'None', g.first, g.first, g.last, 1, 240, 180]; }); }, 'query_hash');
  V('query_store_plan', 'plan_id g, query_id g, plan_group_id g, engine_version, compatibility_level s, query_plan_hash, query_plan m, is_online_index_plan b, is_trivial_plan b, is_parallel_plan b, is_forced_plan b, force_failure_count g, last_force_failure_reason_desc, count_compiles g, initial_compile_start_time d, last_compile_start_time d, last_execution_time d, avg_compile_duration f, last_compile_duration g, plan_forcing_type_desc', function (db, S) { return qstore(S, db).map(function (g) { var f = adm(db)['qsforce:' + g.seq]; return [g.seq, g.seq, 0, '16.0.4165.4', prop(db, 'compat', 160), BIN(hexOf('ph:' + qhash(g), 8)), '<ShowPlanXML xmlns="http://schemas.microsoft.com/sqlserver/2004/07/showplan" Version="1.564" />', 0, 0, 0, yes(f), 0, 'NONE', 1, g.first, g.first, g.last, 240, 240, f ? 'MANUAL' : 'NONE']; }); }, 'query_plan_hash');
  V('query_store_runtime_stats_interval', 'runtime_stats_interval_id g, start_time d, end_time d', function (db, S) { var h = {}; qstore(S, db).forEach(function (g) { h[Math.floor(g.last / 3600000)] = 1; }); return keys(h).map(Number).sort(function (a, b) { return a - b; }).map(function (x, i) { return [i + 1, x * 3600000, (x + 1) * 3600000]; }); });
  V('query_store_runtime_stats', 'runtime_stats_id g, plan_id g, runtime_stats_interval_id g, execution_type t, execution_type_desc, first_execution_time d, last_execution_time d, count_executions g, avg_duration f, last_duration g, min_duration g, max_duration g, avg_cpu_time f, last_cpu_time g, min_cpu_time g, max_cpu_time g, avg_logical_io_reads f, last_logical_io_reads g, min_logical_io_reads g, max_logical_io_reads g, avg_physical_io_reads f, avg_rowcount f, last_rowcount g, min_rowcount g, max_rowcount g, avg_dop f', function (db, S) { var iv = T.SYSVIEWS.sys.query_store_runtime_stats_interval.rows(db, S); function a(x, n) { return Math.round(x / n * 100) / 100; } return qstore(S, db).map(function (g) { return [g.seq, g.seq, first(iv, function (i) { return i[1] <= g.last && i[2] > g.last; })[0], 0, 'Regular', g.first, g.last, g.n, a(g.dur, g.n), g.lastc.dur, g.mndur, g.mxdur, a(g.cpu, g.n), g.lastc.cpu, g.mncpu, g.mxcpu, a(g.reads, g.n), g.lastc.reads, g.mnreads, g.mxreads, 0, a(g.rows, g.n), g.lastr, g.mnr, g.mxr, 1]; }); });
  V('query_store_wait_stats', 'wait_stats_id g, plan_id g, runtime_stats_interval_id g, wait_category t, wait_category_desc, execution_type_desc, total_query_wait_time_ms g, avg_query_wait_time_ms f', function (db, S) { return qstore(S, db).map(function (g) { var w = Math.round(g.reads / 40); return [g.seq, g.seq, 1, 6, 'Buffer IO', 'Regular', w, Math.round(w / g.n * 100) / 100]; }); });
  V('query_context_settings', 'context_settings_id g, language_id s, date_format s, date_first t', function () { return [[1, 0, 1, 7]]; });
  function qsPlan(S, a, line) { var q = arg(a, '@query_id', 0), p = arg(a, '@plan_id', 1), g = first(qstore(S, S.db), function (x) { return x.seq === q; }); if (!g) throw E(12406, 'Запрос с query_id ' + q + ' не найден в хранилище запросов для базы данных "' + S.db.name + '".', line, 'Номера запросов: SELECT query_id FROM sys.query_store_query;'); if (p !== undefined && p !== g.seq) throw E(12407, 'План с plan_id ' + p + ' не найден в хранилище запросов для запроса ' + q + '.', line); return g; }
  proc('sp_query_store_force_plan', function (S, a, line) { var g = qsPlan(S, a, line), db = curDb(S); adm(db)['qsforce:' + g.seq] = true; }); proc('sp_query_store_unforce_plan', function (S, a, line) { var g = qsPlan(S, a, line), db = curDb(S); delete adm(db)['qsforce:' + g.seq]; });
  proc('sp_query_store_remove_query', function (S, a, line) { var g = first(qstore(S, S.db), function (x) { return x.seq === arg(a, '@query_id', 0); }); if (!g) throw E(12406, 'Запрос с query_id ' + arg(a, '@query_id', 0) + ' не найден в хранилище запросов для базы данных "' + S.db.name + '".', line, 'Номера запросов: SELECT query_id FROM sys.query_store_query;'); adm(curDb(S))['qsdel:' + g.seq] = true; }); proc('sp_query_store_flush_db,sp_query_store_reset_exec_stats,sp_query_store_remove_plan', function () { });

  /* ---------- Ожидания, счётчики, ввод-вывод, журнал ---------- */
  V('dm_os_wait_stats', 'wait_type, waiting_tasks_count g, wait_time_ms g, max_wait_time_ms g, signal_wait_time_ms g', function (db, S) {
    var clr = S.server && S.server.cleared.waits, l = [['LAZYWRITER_SLEEP', 5120, 5104800, 1010, 210], ['SQLTRACE_INCREMENTAL_FLUSH_SLEEP', 1270, 5080000, 4005, 40], ['XE_TIMER_EVENT', 1020, 5100300, 5012, 96], ['PAGEIOLATCH_SH', 8412, 412600, 1840, 2100], ['CXPACKET', 21940, 287300, 2210, 9400], ['CXCONSUMER', 18300, 143900, 2204, 3900], ['ASYNC_NETWORK_IO', 6204, 118400, 940, 880], ['WRITELOG', 9310, 96200, 210, 1500], ['SOS_SCHEDULER_YIELD', 40210, 52800, 60, 51900], ['PAGELATCH_EX', 1804, 8120, 95, 610], ['BACKUPIO', 0, 0, 0, 0], ['LCK_M_U', 41, 38900, 9100, 12], ['LCK_M_X', 18, 21400, 7300, 5]];
    if (clr) l = l.map(function (x) { return [x[0], 0, 0, 0, 0]; }); if (S.server && S.server.backups.length) l.forEach(function (x) { if (x[0] === 'BACKUPIO') { x[1] = S.server.backups.length * 14; x[2] = S.server.backups.length * 460; x[3] = 80; x[4] = 9; } });
    var w = {}; everyone(S).forEach(function (x) { if (x.wait) { w[x.wait] = w[x.wait] || [0, 0, 0]; w[x.wait][0]++; w[x.wait][1] += waitMs(S, x); w[x.wait][2] = Math.max(w[x.wait][2], waitMs(S, x)); } }); keys(w).forEach(function (k) { l.push([k, w[k][0], w[k][1], w[k][2], w[k][0]]); }); return l;
  });
  V('dm_os_performance_counters', 'object_name, counter_name, instance_name, cntr_value g, cntr_type i', function (db, S) {
    var o = [], B = 'SQLServer:', blk = everyone(S).filter(function (x) { return x.blk; }).length, q = (S.qlog || []).length, mem = Math.min(12582912, config(S, 'max server memory (MB)') * 1024); function p(a, b, c, v, t) { o.push([B + a, b, c, v, t || 65792]); }
    p('Buffer Manager', 'Buffer cache hit ratio', '', 9962, 537003264); p('Buffer Manager', 'Buffer cache hit ratio base', '', 10000, 1073939712); p('Buffer Manager', 'Page life expectancy', '', 4820); p('Buffer Manager', 'Lazy writes/sec', '', 41, 272696576); p('Buffer Manager', 'Page reads/sec', '', 18240, 272696576); p('General Statistics', 'User Connections', '', everyone(S).length); p('General Statistics', 'Processes blocked', '', blk); p('Memory Manager', 'Target Server Memory (KB)', '', mem); p('Memory Manager', 'Total Server Memory (KB)', '', Math.min(mem, 1843200)); p('Memory Manager', 'Memory Grants Pending', '', 0);
    p('SQL Statistics', 'Batch Requests/sec', '', 64210 + q, 272696576); p('SQL Statistics', 'SQL Compilations/sec', '', 8120 + q, 272696576); p('SQL Statistics', 'SQL Re-Compilations/sec', '', 97, 272696576); p('Locks', 'Lock Waits/sec', '_Total', 61 + blk, 272696576); p('Locks', 'Number of Deadlocks/sec', '_Total', 2, 272696576); p('Access Methods', 'Full Scans/sec', '', 5402, 272696576); p('Access Methods', 'Index Searches/sec', '', 210480, 272696576);
    dbList(S).forEach(function (d) { var f = first(files(d.db), function (x) { return x.type === 'LOG'; }), u = logUsed(S, d.db), z = (f ? f.size : 8) * 1024; p('Databases', 'Data File(s) Size (KB)', d.name, (dbMb(d.db) - z / 1024) * 1024); p('Databases', 'Log File(s) Size (KB)', d.name, z); p('Databases', 'Log File(s) Used Size (KB)', d.name, Math.round(u / 1024)); p('Databases', 'Percent Log Used', d.name, Math.round(u / 1024 / z * 100)); }); return o;
  });
  T.SYSTVF['sys.dm_io_virtual_file_stats'] = { cols: 'database_id s, file_id s, sample_ms g, num_of_reads g, num_of_bytes_read g, io_stall_read_ms g, num_of_writes g, num_of_bytes_written g, io_stall_write_ms g, io_stall g, size_on_disk_bytes g', rows: function (a, db, S) { var o = []; inDbs(S, a[0]).forEach(function (d) { files(d.db).forEach(function (f) { if (a[1] && f.id !== a[1]) return; var h = hash('io:' + d.name + f.id), r = f.type === 'LOG' ? 40 + h % 90 : 800 + h % 5200, w = f.type === 'LOG' ? 900 + h % 4000 : 200 + h % 900, lr = 2 + h % 24, lw = 1 + h % 9; o.push([d.id, f.id, up_ms(S), r, r * 65536, r * lr, w, w * 8192, w * lw, r * lr + w * lw, f.size * 1048576]); }); }); return o; } };
  V('dm_db_log_space_usage', 'database_id s, total_log_size_in_bytes g, used_log_space_in_bytes g, used_log_space_in_percent f, log_space_in_bytes_since_last_backup g', function (db, S) { var z = files(db).filter(function (f) { return f.type === 'LOG'; }).reduce(function (m, f) { return m + f.size; }, 0) * 1048576 - 8192, u = Math.min(z, logUsed(S, db)); return [[T.dbId(S, db.name), z, u, Math.round(u / z * 10000) / 100, srv(S).log[low(db.name)] || 0]]; });
  T.SYSTVF['sys.dm_db_log_stats'] = { cols: 'database_id i, recovery_model, total_vlf_count g, total_log_size_mb f, active_vlf_count g, active_log_size_mb f, log_truncation_holdup_reason, log_backup_time d, log_since_last_log_backup_mb f', rows: function (a, db, S) { var d = first(dbList(S), function (x) { return x.id === a[0]; }), f; if (!d) return []; f = first(files(d.db), function (x) { return x.type === 'LOG'; }); var last = srv(S).backups.filter(function (b) { return b.type === 'L' && same(b.db, d.name); }).pop(), u = logUsed(S, d.db) / 1048576; return [[d.id, recovery(d.db), 4, f.size, 1, Math.round(u * 100) / 100, logWait(S, d.db)[1], last ? last.finish : null, Math.round((srv(S).log[low(d.name)] || 0) / 10485.76) / 100]]; } };
  T.SYSTVF['sys.dm_db_log_info'] = { cols: 'database_id i, file_id s, vlf_begin_offset g, vlf_size_mb f, vlf_sequence_number g, vlf_active b, vlf_status i, vlf_first_lsn', rows: function (a, db, S) { var d = first(dbList(S), function (x) { return x.id === a[0]; }) || { db: db, id: T.dbId(S, db.name) }, f = first(files(d.db), function (x) { return x.type === 'LOG'; }), n = 4, o = [], i; for (i = 0; i < n; i++) o.push([d.id, 2, 8192 + i * f.size * 1048576 / n, f.size / n, i ? 0 : 37, yes(!i), i ? 0 : 2, i ? '00000000:00000000:0000' : '00000025:00000010:0001']); return o; } };
  V('dm_db_file_space_usage', 'database_id s, file_id s, filegroup_id s, total_page_count g, allocated_extent_page_count g, unallocated_extent_page_count g, version_store_reserved_page_count g, user_object_reserved_page_count g, internal_object_reserved_page_count g, mixed_extent_page_count g', function (db, S) { return files(db).filter(function (f) { return f.type === 'ROWS'; }).map(function (f) { var z = f.size * 128, u = f.id === 1 ? Math.min(z, dbPages(db)) : 0; return [T.dbId(S, db.name), f.id, f.fg, z, u, z - u, 0, Math.max(0, u - 328), 0, 8]; }); });
  proc('sp_readerrorlog,xp_readerrorlog', function (S, a) {
    var n = arg(a, '@p1', 0, 0), kind = arg(a, '@p2', 1, 1), t1 = arg(a, '@p3', 2), t2 = arg(a, '@p4', 3), S0 = STARTED, l = kind === 2 ? [[S0 + 4000, '3', '[393] Waiting for SQL Server to recover database \'msdb\'...'], [S0 + 6000, '3', '[129] SQLSERVERAGENT starting under Windows NT service control']] : [[S0, 'Server', 'Microsoft SQL Server 2022 - 16.0.4165.4 (X64) Developer Edition (64-bit)'], [S0, 'Server', 'Server process ID is 4242.'], [S0, 'Server', 'Authentication mode is MIXED.'], [S0, 'Server', 'Logging SQL Server messages in file \'' + LOGDIR + 'ERRORLOG\'.'], [S0 + 400, 'Server', 'Detected 16384 MB of RAM. This is an informational message; no user action is required.'], [S0 + 2100, 'spid9s', 'Starting up database \'master\'.'], [S0 + 2600, 'spid13s', 'Starting up database \'msdb\'.'], [S0 + 2900, 'spid12s', 'Starting up database \'model\'.']].concat(keys(S.dbs).filter(function (k) { return !SYSID[k] && !prop(S.dbs[k], 'created'); }).map(function (k) { return [S0 + 3100, 'spid14s', 'Starting up database \'' + S.dbs[k].name + '\'.']; }), [[S0 + 3300, 'Server', 'Server is listening on [ \'any\' <ipv4> 1433].'], [S0 + 3600, 'spid9s', 'SQL Server is now ready for client connections. This is an informational message; no user action is required.'], [S0 + 3700, 'spid9s', 'Recovery is complete. This is an informational message only. No user action is required.'], [MADE + 5400000, 'Logon', 'Error: 18456, Severity: 14, State: 8.'], [MADE + 5400000, 'Logon', 'Login failed for user \'sa\'. Reason: Password did not match that for the login provided. [CLIENT: 192.168.10.77]']], srv(S).errlog);
    if (n > 0) l = []; l = l.filter(function (x) { return [t1, t2].every(function (t) { return !t || low(x[2]).indexOf(low(t)) >= 0 || low(x[1]).indexOf(low(t)) >= 0; }); }); out(S, 'LogDate d, ProcessInfo, Text m', l);
  });
  proc('sp_cycle_errorlog', function (S) { wr(S); srv(S).errlog = []; say(S, 'Выполнение DBCC завершено. Если DBCC выдает сообщения об ошибках, обратитесь к системному администратору.'); });
  proc('xp_logevent', function (S, a) { wr(S); errlog(S, 'Error: ' + arg(a, '@error', 0) + ', Severity: 10, State: 1.'); errlog(S, String(arg(a, '@message', 1))); });

  /* ---------- DBCC ---------- */
  var DBCC = {}, DONE = 'Выполнение DBCC завершено. Если DBCC выдает сообщения об ошибках, обратитесь к системному администратору.';
  T.addStatement('DBCC', function (t) {
    this.i++; var n = { type: 'dbcc', cmd: this.word(), args: [], opts: {}, line: t.line };
    if (this.acceptOp('(')) { if (!this.isOp(')')) do { var x = this.peek(); if (x.type === 'id' || x.type === 'kw') { var a = this.i, w = this.next(); while (this.acceptOp('.')) this.next(); n.args.push(w.type === 'kw' && w.value === 'NULL' ? null : { type: 'id', v: this.toks.slice(a, this.i).map(function (z) { return z.raw || z.value; }).join('') }); } else n.args.push(value(this)); } while (this.acceptOp(',')); this.expectOp(')'); }
    if (this.acceptKw('WITH')) do { var o = this.word(); n.opts[o] = true; if (this.acceptOp('=')) this.next(); } while (this.acceptOp(',')); return n;
  }, function (st, S) {
    var f = DBCC[st.cmd]; if (!f) throw E(2526, 'Неправильная инструкция DBCC "' + low(st.cmd) + '". Список команд DBCC см. в документации.', st.line, 'Выполняются: ' + keys(DBCC).join(', ') + '.');
    var a = st.args.map(function (x) { return x === null ? null : ev(S, x); }), quiet = st.opts.NO_INFOMSGS; if (f(S, a, st, quiet) !== false && !quiet) say(S, DONE);
  });
  function dbArg(S, a, line) { if (a === undefined || a === null || a === 0) return S.db; if (typeof a === 'number') { var d = first(dbList(S), function (x) { return x.id === a; }); if (!d) throw E(7955, 'Недопустимый идентификатор базы данных ' + a + '.', line); return d.db; } d = T.sysDb(S, a); if (!d) throw E(2520, 'Не удалось найти базу данных "' + a + '". База данных не существует или была удалена до того, как инструкция смогла ее использовать. Убедитесь, что база данных существует, запросив представление каталога sys.databases.', line); return d; }
  function dbccNeed(S, cmd, db, line) { if (!S.actx) return; var t = token(S, db); if (t.sys || (t.user && rolesOf(db, t.user).db_owner)) return; throw lvl(E(7983, 'Пользователь "' + (t.user || t.login) + '" не имеет разрешения на выполнение инструкции DBCC ' + cmd + ' для базы данных "' + db.name + '".', line, 'Нужна роль db_owner или sysadmin.'), 14); }
  function checkOne(S, x, quiet) { if (quiet) return; say(S, 'Результаты DBCC для "' + (x.schema === 'dbo' ? '' : x.schema + '.') + x.t.name + '".'); say(S, 'Имеется ' + x.t.rows.length + ' строк на ' + tablePages(x.t).data + ' страницах для объекта "' + x.t.name + '".'); }
  function repairOk(S, db, a, line) { var r = a.filter(function (x) { return /^REPAIR_/i.test(x || ''); })[0]; if (r && prop(db, 'access') !== 'SINGLE_USER') throw E(7919, 'Инструкция исправления не обработана. База данных должна находиться в однопользовательском режиме.', line, 'ALTER DATABASE ' + db.name + ' SET SINGLE_USER WITH ROLLBACK IMMEDIATE; Но сначала вспомните о резервной копии: REPAIR_ALLOW_DATA_LOSS удаляет повреждённые страницы вместе с данными.'); }
  DBCC.CHECKDB = function (S, a, st, quiet) {
    var db = dbArg(S, a[0], st.line); dbOpen(S, db, st.line); dbccNeed(S, st.cmd, db, st.line); repairOk(S, db, a.slice(1), st.line); if (st.opts.ESTIMATEONLY) { out(S, 'Estimated~TEMPDB~space~(KB)~needed~for~CHECKDB f', [[Math.round(dbPages(db) * 0.6)]]); return; }
    if (!quiet) { say(S, 'Результаты DBCC для "' + db.name + '".'); if (st.cmd === 'CHECKDB') say(S, 'Сообщение компонента Service Broker 9675, состояние 1: проанализировано типов сообщений: 14.'); } T.sysTables(db).forEach(function (x) { checkOne(S, x, quiet); }); if (!quiet) say(S, st.cmd + ' обнаружил 0 ошибок размещения и 0 ошибок согласованности в базе данных "' + db.name + '".');
    if (st.cmd === 'CHECKDB') { srv(S).checks[low(db.name)] = S.now; errlog(S, 'DBCC CHECKDB (' + db.name + ') executed by ' + ME + ' found 0 errors and repaired 0 errors. Elapsed time: 0 hours 0 minutes 2 seconds.'); } advance(S, 2000);
  }; DBCC.CHECKALLOC = DBCC.CHECKFILEGROUP = DBCC.CHECKDB;
  DBCC.CHECKCATALOG = function (S, a, st) { dbccNeed(S, 'CHECKCATALOG', dbArg(S, a[0], st.line), st.line); };
  function tabArg(S, a, st) { var o; if (typeof a === 'number') { o = first(T.sysTables(S.db), function (x) { return x.id === a; }); return o || badTab(); } try { o = objBy(S, a, st.line); } catch (e) { badTab(); } if (o.kind !== 'table') badTab(); return { t: o.x, k: T.tableKey(o.schema, o.name), schema: o.schema, id: o.temp ? 0 : T.tableId(S.db, T.tableKey(o.schema, o.name)), temp: o.temp }; function badTab() { throw E(2501, 'Не удалось найти таблицу или объект с именем "' + a + '". Проверьте системный каталог.', st.line, 'Проверьте имя таблицы и схему: DBCC CHECKTABLE (N\'dbo.Таблица\');'); } }
  DBCC.CHECKTABLE = function (S, a, st, quiet) { var x = tabArg(S, a[0], st); dbccNeed(S, 'CHECKTABLE', S.db, st.line); repairOk(S, S.db, a.slice(1), st.line); checkOne(S, x, quiet); if (!quiet) say(S, 'CHECKTABLE обнаружил 0 ошибок размещения и 0 ошибок согласованности в таблице "' + x.t.name + '" (идентификатор объекта ' + x.id + ').'); advance(S, 1000); };
  DBCC.CHECKCONSTRAINTS = function (S, a, st) { // строки, которые нарушают CHECK и внешние ключи (после NOCHECK и BULK INSERT)
    var o = [], list = a.length && a[0] ? [tabArg(S, a[0], st)] : T.sysTables(S.db).map(function (x) { return { t: x.t, k: x.k, schema: x.schema }; });
    list.forEach(function (x) {
      function where(cols, r) { return cols.map(function (c) { var i = T.colIndex(x.t, c); return '[' + c + '] ' + (r[i] === null ? 'IS NULL' : '= \'' + T.display(r[i], x.t.columns[i].type) + '\''); }).join(' AND '); } var nm = '[' + x.schema + '].[' + x.t.name + ']';
      (x.t.checks || []).forEach(function (c) { if (!st.opts.ALL_CONSTRAINTS && c.disabled) return; var f = X.cond(c.expr, T.tableCtx(S, x.t)).fn, cols = x.t.columns.filter(function (q) { return T.usesCol(c.text, q.name); }).map(function (q) { return q.name; }); x.t.rows.forEach(function (r) { if (f({ row: r, parent: null }) === false) o.push([nm, '[' + c.name + ']', where(cols, r)]); }); });
      (x.t.fks || []).forEach(function (f) { if (!st.opts.ALL_CONSTRAINTS && f.disabled) return; var p = S.db.tables[T.tableKey(f.ref.schema, f.ref.table)], m = p && T.keyMap(p, f.refCols), ix = f.cols.map(function (c) { return T.colIndex(x.t, c); }); if (!p) return; x.t.rows.forEach(function (r) { if (ix.some(function (i) { return r[i] === null; })) return; var k = ''; ix.forEach(function (i, j) { k += T.keyOf(r[i], p.columns[T.colIndex(p, f.refCols[j])].type.kind) + '\u0001'; }); if (!m.has(k)) o.push([nm, '[' + f.name + ']', where(f.cols, r)]); }); });
    }); if (o.length) out(S, 'Table, Constraint, Where m', o);
  };
  DBCC.CHECKIDENT = function (S, a, st, quiet) {
    var x = tabArg(S, a[0], st), t = x.t, ci = -1, mode = up(a[1] || ''), mx = null, cur, v = a[2]; t.columns.forEach(function (c, i) { if (c.ident) ci = i; }); if (ci < 0) throw E(7997, 'Таблица "' + t.name + '" не содержит столбца идентификаторов.', st.line, 'Команда работает только с таблицами, где есть IDENTITY.'); if (S.actx && !x.temp) needDb(S, S.db, 'ALTER', st.line, null, { cls: 'O', id: T.objKey(x.schema, t.name), schema: x.schema });
    var inc = t.columns[ci].ident.inc, seed = t.columns[ci].ident.seed; t.rows.forEach(function (r) { if (r[ci] !== null && (mx === null || (inc > 0 ? r[ci] > mx : r[ci] < mx))) mx = r[ci]; }); cur = t.ident.last;
    if (quiet !== true) say(S, 'Проверка сведений об идентификаторах: текущее значение идентификатора "' + (cur === null ? 'NULL' : cur) + '"' + (mode === 'RESEED' && v !== undefined ? '' : ', текущее значение столбца "' + (mx === null ? 'NULL' : mx) + '"') + '.'); if (mode === 'NORESEED') return;
    if (mode === 'RESEED' && v !== undefined && v !== null) cur = t.ident.last === null ? v - inc : v; else if (mx !== null && (cur === null || (inc > 0 ? cur < mx : cur > mx) || mode === 'RESEED')) cur = mx; else return;
    T.atomic(S, function () { if (x.temp) { S.temps[low(t.name)] = withProps(t, { ident: { last: cur } }); return; } var db = curDb(S); db.tables[x.k] = withProps(db.tables[x.k], { ident: { last: cur } }); }); if (seed === undefined) return;
  };
  function shrinkFrag(S, db) { T.sysTables(db).forEach(function (x) { T.tableIndexes(x.t).forEach(function (i) { if (pagesOf(x.t, i) > 1) defrag(S, db, x.k, x.t, i, 'SHRINK'); }); }); }
  function usedPg(S, db, f) { return f.type === 'LOG' ? Math.ceil(logUsed(S, db) / 8192) : f.id === 1 ? dbPages(db) : 8; }
  function shrinkTo(S, db, f, target, only) { var u = usedPg(S, db, f), min = Math.ceil(u / 128), to = Math.max(min, target || (f.type === 'LOG' ? 1 : 0)); return only ? Math.min(f.size, Math.max(min, f.size > min ? min : f.size)) : Math.min(f.size, to || min); }
  DBCC.SHRINKFILE = function (S, a, st) {
    var db = curDb(S), l = files(db).slice(), k = -1; dbccNeed(S, 'SHRINKFILE', db, st.line); l.forEach(function (f, i) { if (f.id === a[0] || same(f.name, a[0])) k = i; }); if (k < 0) throw E(8985, 'Не удалось найти файл "' + a[0] + '" для базы данных "' + db.name + '" в sys.database_files. Файл не существует или был удален.', st.line, 'Логические имена: SELECT file_id, name FROM sys.database_files;');
    var f = l[k], mode = a.filter(function (x) { return typeof x === 'string' && /^(EMPTYFILE|NOTRUNCATE|TRUNCATEONLY)$/i.test(x) && x !== a[0]; })[0], tg = typeof a[1] === 'number' ? a[1] : 0, z = same(mode, 'NOTRUNCATE') ? f.size : shrinkTo(S, db, f, tg, same(mode, 'TRUNCATEONLY')); if (same(mode, 'EMPTYFILE')) z = f.id < 3 ? f.size : 1; l[k] = withProps(f, { size: z }); props(db).files = l; if (f.type === 'ROWS' && !same(mode, 'TRUNCATEONLY')) shrinkFrag(S, db);
    out(S, 'DbId s, FileId i, CurrentSize i, MinimumSize i, UsedPages i, EstimatedPages i', [[T.dbId(S, db.name), f.id, z * 128, 1024, usedPg(S, db, f), usedPg(S, db, f)]]); if (f.type === 'ROWS' && f.id === 1 && !same(mode, 'TRUNCATEONLY')) note(S, 'сжатие перемещает страницы с конца файла в начало, и индексы сильно фрагментируются — посмотрите sys.dm_db_index_physical_stats.');
  };
  DBCC.SHRINKDATABASE = function (S, a, st) { var db = dbArg(S, a[0], st.line), l, p = typeof a[1] === 'number' ? a[1] : 0; dbccNeed(S, 'SHRINKDATABASE', db, st.line); wr(S); db = wdb(S, db); l = files(db).map(function (f) { return withProps(f, { size: shrinkTo(S, db, f, Math.ceil(usedPg(S, db, f) / 128 / (1 - Math.min(99, p) / 100))) }); }); props(db).files = l; shrinkFrag(S, db); out(S, 'DbId s, FileId i, CurrentSize i, MinimumSize i, UsedPages i, EstimatedPages i', l.map(function (f) { return [T.dbId(S, db.name), f.id, f.size * 128, 1024, usedPg(S, db, f), usedPg(S, db, f)]; })); };
  DBCC.SQLPERF = function (S, a, st) { var w = low(a[0]); if (w === 'logspace') { needSrv(S, 'VIEW SERVER STATE', st.line, E(297, 'Пользователь не имеет разрешения на выполнение этого действия.', st.line)); out(S, 'Database~Name, Log~Size~(MB) f, Log~Space~Used~(%) f, Status i', dbList(S).map(function (d) { var z = files(d.db).filter(function (f) { return f.type === 'LOG'; }).reduce(function (m, f) { return m + f.size; }, 0); return [d.name, z - 0.0078125, Math.round(logUsed(S, d.db) / (z * 1048576) * 1000000) / 10000, 0]; })); } else if (/wait_stats/.test(w)) { wr(S); srv(S).cleared.waits = true; } else if (!/latch_stats|umsstats|waitstats|iostats/.test(w)) throw E(2560, 'Неверный параметр 1 для данной инструкции DBCC.', st.line, 'DBCC SQLPERF(LOGSPACE);'); };
  DBCC.FREEPROCCACHE = function (S) { srv(S).cleared.cache = qseq(S); }; DBCC.FREESYSTEMCACHE = DBCC.FREESESSIONCACHE = DBCC.FREEPROCCACHE; DBCC.FLUSHPROCINDB = DBCC.FREEPROCCACHE; DBCC.DROPCLEANBUFFERS = function (S, a, st) { needSrv(S, 'ALTER SERVER STATE', st.line); };
  DBCC.SHOW_STATISTICS = function (S, a, st) {
    var x = tabArg(S, a[0], st), t = x.t, n = a[1], s = first(statList(S, S.db, x.k, t, x.id), function (y) { return same(y.name, n); }) || first(statList(S, S.db, x.k, t, x.id), function (y) { return same(y.cols[0], n); }), o = st.opts, all = !o.STAT_HEADER && !o.DENSITY_VECTOR && !o.HISTOGRAM; if (!s) throw E(2767, 'Не удалось найти статистику "' + n + '" в системных каталогах.', st.line, 'Статистики таблицы: EXEC sp_helpstats N\'' + a[0] + '\', \'ALL\';');
    var i = statInfo(S.db, x.k, t, s.name), h = histogram(t, s.cols[0]), rows = i.rows; function len(c) { return tablePages(t).width[T.colIndex(t, c)]; } if (i.time === null) { h = []; rows = null; }
    if (all || o.STAT_HEADER) out(S, 'Name, Updated, Rows g, Rows~Sampled g, Steps s, Density f, Average~key~length f, String~Index v3, Filter~Expression m, Unfiltered~Rows g, Persisted~Sample~Percent f', [[s.name, i.time === null ? null : T.fmtDateTime(i.time).slice(0, 19), rows, rows === null ? null : Math.round(rows * i.pct / 100), h.length, rows ? Math.round(1 / distinct(t, s.cols[0]) * 1e6) / 1e6 : null, s.cols.reduce(function (m, c) { return m + len(c); }, 0), t.columns[T.colIndex(t, s.cols[0])].type.kind === 'str' ? 'YES' : 'NO', s.filter ? s.filter.text : null, rows, 0]]);
    if (all || o.DENSITY_VECTOR) { var ix = [], w = 0; out(S, 'All~density f, Average~Length f, Columns m', s.cols.map(function (c, k) { ix.push(T.colIndex(t, c)); w += len(c); var set = new Set(); t.rows.forEach(function (r) { set.add(T.keyText(t, ix, r)); }); return [set.size ? Math.round(1 / set.size * 1e7) / 1e7 : null, w, s.cols.slice(0, k + 1).join(', ')]; })); }
    if (all || o.HISTOGRAM) out(S, 'RANGE_HI_KEY m, RANGE_ROWS f, EQ_ROWS f, DISTINCT_RANGE_ROWS g, AVG_RANGE_ROWS f', h);
  };
  DBCC.OPENTRAN = function (S, a, st) {
    var db = dbArg(S, a[0], st.line), l = everyone(S).filter(function (x) { return x.tran && same(x.db, db.name); }).sort(function (x, y) { return x.start - y.start; }), x = l[0]; if (!x) { say(S, 'Нет активных открытых транзакций.'); return; }
    if (st.opts.TABLERESULTS) { out(S, 'Unnamed, Value', [['OLDACT_SPID', String(x.id)], ['OLDACT_UID', '-1'], ['OLDACT_NAME', x.me && S.tran.name || 'user_transaction'], ['OLDACT_STARTTIME', T.fmtDateTime(x.start)]]); return; }
    say(S, 'Сведения о транзакциях для базы данных "' + db.name + '".'); say(S, 'Самая старая активная транзакция:'); say(S, '    SPID (идентификатор процесса сервера): ' + x.id); say(S, '    UID (идентификатор пользователя) : -1'); say(S, '    Имя          : ' + (x.me && S.tran.name || 'user_transaction')); say(S, '    LSN           : (37:1100:1)'); say(S, '    Время начала    : ' + T.fmtDateTime(x.start)); say(S, '    SID           : 0x' + low(loginSid(x.login, 'U')));
  };
  DBCC.INPUTBUFFER = function (S, a, st) { var x = first(everyone(S), function (y) { return y.id === a[0]; }); if (!x) throw E(7955, 'Недопустимый идентификатор SPID ' + a[0] + '.', st.line, 'Номера сеансов: EXEC sp_who2;'); out(S, 'EventType, Parameters s, EventInfo m', [['Language Event', 0, x.sql]]); };
  DBCC.HELP = function (S, a, st) { var n = up(a[0] || '?'), HLP = { CHECKDB: 'dbcc CHECKDB [ ( \'database_name\' | database_id | 0 [ , NOINDEX | { REPAIR_ALLOW_DATA_LOSS | REPAIR_FAST | REPAIR_REBUILD } ] ) ] [ WITH { [ ALL_ERRORMSGS ] [ , NO_INFOMSGS ] [ , TABLOCK ] [ , ESTIMATEONLY ] [ , PHYSICAL_ONLY ] } ]', CHECKTABLE: 'dbcc CHECKTABLE ( \'table_name\' | \'view_name\' [ , NOINDEX | index_id | { REPAIR_ALLOW_DATA_LOSS | REPAIR_FAST | REPAIR_REBUILD } ] ) [ WITH … ]', CHECKIDENT: 'dbcc CHECKIDENT ( \'table_name\' [ , { NORESEED | { RESEED [ , new_reseed_value ] } } ] ) [ WITH NO_INFOMSGS ]', SHRINKFILE: 'dbcc SHRINKFILE ( { \'file_name\' | file_id } { [ , EMPTYFILE ] | [ [ , target_size ] [ , { NOTRUNCATE | TRUNCATEONLY } ] ] } ) [ WITH NO_INFOMSGS ]', SHRINKDATABASE: 'dbcc SHRINKDATABASE ( { \'database_name\' | database_id | 0 } [ , target_percent ] [ , { NOTRUNCATE | TRUNCATEONLY } ] ) [ WITH NO_INFOMSGS ]', SQLPERF: 'dbcc SQLPERF ( [ LOGSPACE ] | [ "sys.dm_os_latch_stats" , CLEAR ] | [ "sys.dm_os_wait_stats" , CLEAR ] ) [ WITH NO_INFOMSGS ]' }; if (n === '?') { keys(DBCC).sort().forEach(function (k) { say(S, low(k)); }); return; } if (!DBCC[n]) throw E(8987, 'Нет справки по инструкции DBCC "' + a[0] + '".', st.line); say(S, HLP[n] || 'dbcc ' + n + ' ( … ) [ WITH NO_INFOMSGS ]'); };
  DBCC.USEROPTIONS = function (S) { var s = S.settings; out(S, 'Set~Option, Value', [['textsize', '2147483647'], ['language', s.language === 'russian' ? 'русский' : 'us_english'], ['dateformat', s.dateformat], ['datefirst', String(s.datefirst)], ['lock_timeout', String(s.lock_timeout === undefined ? -1 : s.lock_timeout)], ['quoted_identifier', 'SET'], ['arithabort', 'SET'], ['ansi_warnings', 'SET'], ['ansi_nulls', 'SET'], ['concat_null_yields_null', 'SET']].concat(s.xactAbort ? [['xact_abort', 'SET']] : [], [['isolation level', low(s.isolation || 'READ COMMITTED')]])); };
  DBCC.TRACEON = function (S, a) { wr(S); var g = a.indexOf(-1) >= 0; a.forEach(function (n) { if (n > 0) srv(S).flags[n] = g ? 2 : 1; }); }; DBCC.TRACEOFF = function (S, a) { wr(S); a.forEach(function (n) { delete srv(S).flags[n]; }); };
  DBCC.TRACESTATUS = function (S, a) { var f = srv(S).flags, l = keys(f).filter(function (n) { return a.filter(function (x) { return x > 0; }).length ? a.indexOf(+n) >= 0 : true; }); if (l.length) out(S, 'TraceFlag s, Status s, Global s, Session s', l.map(function (n) { return [+n, 1, f[n] === 2 ? 1 : 0, f[n] === 1 ? 1 : 0]; })); };
  DBCC.LOGINFO = function (S) { out(S, 'RecoveryUnitId i, FileId i, FileSize g, StartOffset g, FSeqNo i, Status i, Parity t, CreateLSN g', T.SYSTVF['sys.dm_db_log_info'].rows([T.dbId(S, S.db.name)], S.db, S).map(function (r) { return [0, 2, r[3] * 1048576, r[2], r[4], r[6], r[5] ? 64 : 0, 0]; })); };
  DBCC.DBREINDEX = function (S, a, st) { var x = tabArg(S, a[0], st); RUN.alterindex({ type: 'alterindex', all: !a[1], name: a[1] || undefined, table: { name: x.t.name, parts: [x.schema, x.t.name] }, act: 'REBUILD', opts: a[2] ? { FILLFACTOR: a[2] } : {}, line: st.line }, S); }; DBCC.INDEXDEFRAG = function (S, a, st) { var x = tabArg(S, a[1], st); RUN.alterindex({ type: 'alterindex', all: !a[2], name: a[2], table: { name: x.t.name, parts: [x.schema, x.t.name] }, act: 'REORGANIZE', line: st.line }, S); }; DBCC.UPDATEUSAGE = DBCC.CLEANTABLE = DBCC.PROCCACHE = DBCC.MEMORYSTATUS = function () { };

  /* ---------- Extended Events ---------- */
  function parseEvents(p, n) {
    function obj() { var parts = p.parseObjectName().parts, x = { name: parts[parts.length - 1], pkg: parts[parts.length - 2] || 'sqlserver' }; if (p.isOp('(')) { var a = p.i; p.skipParens(); x.text = p.src2(a); } return x; }
    while (p.isKw('ADD') || p.isKw('DROP')) { var del = p.next().value === 'DROP', w = p.word(); if (w !== 'EVENT' && w !== 'TARGET') throw p.fail(p.toks[p.i - 1]); (w === 'EVENT' ? (del ? n.delEv : n.ev) : (del ? n.delTg : n.tg)).push(obj()); p.acceptOp(','); }
    if (p.acceptKw('WITH')) n.opts = options(p, true); if (p.acceptWord('STATE')) { p.expectOp('='); n.state = p.word(); } return n;
  }
  function evHead(p) { p.expectWord('SESSION'); var n = { name: p.name(), ev: [], tg: [], delEv: [], delTg: [] }; p.expectKw('ON'); n.scope = p.word(); return n; }
  ddl('EVENT', { create: function () { return parseEvents(this, evHead(this)); }, alter: function () { return parseEvents(this, evHead(this)); }, drop: function () { return evHead(this); } }, {
    create: function (st, S) { wr(S); needSrv(S, 'ALTER ANY EVENT SESSION', st.line); var t = xes(S); if (t[low(st.name)]) throw E(25631, 'Сеанс событий "' + st.name + '" уже существует. Выберите уникальное имя для сеанса событий.', st.line); if (!st.ev.length) throw err(102, 'Сеансу нужно хотя бы одно событие: ADD EVENT sqlserver.sql_statement_completed.', st.line); st.ev.forEach(function (e) { xeKnown(e.name, st.line); }); t[low(st.name)] = { name: st.name, id: 65536 + keys(t).length, ev: st.ev, tg: st.tg, startup: !!(st.opts && st.opts.on('STARTUP_STATE')), on: false, created: S.now }; },
    alter: function (st, S) { wr(S); var t = xes(S), x = t[low(st.name)]; if (!x) throw E(15151, 'Не удалось изменить сеанс событий "' + st.name + '", так как он не существует, либо отсутствует разрешение.', st.line); x = copy(x); if (st.state) { if (st.state === 'START' && x.on) throw E(25705, 'Сеанс событий уже запущен.', st.line); if (st.state === 'STOP' && !x.on) throw E(25704, 'Сеанс событий уже остановлен.', st.line); x.on = st.state === 'START'; if (x.on) { x.from = qseq(S); x.to = 0; x.started = S.now; } else x.to = qseq(S); } x.ev = x.ev.filter(function (e) { return !has(st.delEv, e.name); }).concat(st.ev); x.tg = x.tg.filter(function (e) { return !has(st.delTg, e.name); }).concat(st.tg); if (st.opts && st.opts.get('STARTUP_STATE')) x.startup = st.opts.on('STARTUP_STATE'); t[low(st.name)] = x; },
    drop: function (st, S) { wr(S); var t = xes(S); if (!t[low(st.name)]) throw E(15151, 'Не удалось удалить сеанс событий "' + st.name + '", так как он не существует, либо отсутствует разрешение.', st.line); delete t[low(st.name)]; }
  });
  function xes(S) { var t = srv(S).t; if (!keys(t.xe).length) { t.xe.alwayson_health = { name: 'AlwaysOn_health', id: 65536, ev: [{ name: 'alwayson_ddl_executed', pkg: 'sqlserver' }], tg: [{ name: 'event_file', pkg: 'package0' }], on: false }; t.xe.system_health = { name: 'system_health', id: 65537, ev: ['error_reported', 'xml_deadlock_report', 'wait_info'].map(function (n) { return { name: n, pkg: n === 'wait_info' ? 'sqlos' : 'sqlserver' }; }), tg: [{ name: 'ring_buffer', pkg: 'package0' }, { name: 'event_file', pkg: 'package0' }], on: true, startup: true, started: STARTED, from: 1e9 }; } return t.xe; }
  var XEV = 'sql_statement_completed sql_statement_starting sql_batch_completed sql_batch_starting rpc_completed rpc_starting sp_statement_completed module_end error_reported xml_deadlock_report lock_deadlock lock_acquired lock_released lock_escalation blocked_process_report login logout wait_info wait_completed query_post_execution_showplan query_pre_execution_showplan database_file_size_change attention sql_statement_recompile page_split object_created object_altered object_deleted lock_timeout lock_timeout_greater_than_0 file_write_completed file_read_completed checkpoint_begin checkpoint_end databases_log_file_used_size_changed auto_stats missing_column_statistics missing_join_predicate hash_warning sort_warning execution_warning alwayson_ddl_executed'.split(' ');
  function xeKnown(n, line) { if (XEV.indexOf(low(n)) < 0) { var e = E(25623, 'Имя события "sqlserver.' + n + '" недопустимо, или объект не найден.', line, 'Список событий: SELECT name FROM sys.dm_xe_objects WHERE object_type = N\'event\';'); e.suggest = X.suggest(n, XEV); if (e.suggest.length) e.hintText = 'Может быть, вы имели в виду: ' + e.suggest.join(', ') + '?'; throw e; } }
  V('server_event_sessions', 'event_session_id i, name, event_retention_mode_desc, max_dispatch_latency i, max_memory i, track_causality b, startup_state b', function (db, S) { return vals(xes(S)).map(function (x) { return [x.id, x.name, 'ALLOW_SINGLE_EVENT_LOSS', 30000, 4096, 0, yes(x.startup)]; }); });
  V('server_event_session_events', 'event_session_id i, event_id i, name, package, predicate m', function (db, S) { var o = []; vals(xes(S)).forEach(function (x) { x.ev.forEach(function (e, i) { var m = /\bWHERE\b\s*([\s\S]*)\)\s*$/i.exec(e.text || ''); o.push([x.id, i + 1, e.name, e.pkg, m ? m[1].trim() : null]); }); }); return o; });
  V('server_event_session_targets', 'event_session_id i, target_id i, name, package', function (db, S) { var o = []; vals(xes(S)).forEach(function (x) { x.tg.forEach(function (e, i) { o.push([x.id, i + 1, e.name, e.pkg]); }); }); return o; });
  V('server_event_session_actions', 'event_session_id i, event_id i, name, package', function (db, S) { var o = []; vals(xes(S)).forEach(function (x) { x.ev.forEach(function (e, i) { var m = /ACTION\s*\(([^)]*)\)/i.exec(e.text || ''); if (m) m[1].split(',').forEach(function (a) { a = a.trim().split('.'); o.push([x.id, i + 1, a.pop(), a.pop() || 'sqlserver']); }); }); }); return o; });
  V('dm_xe_sessions', 'address, name, total_buffer_size g, dropped_event_count i, create_time d', function (db, S) { return vals(xes(S)).filter(function (x) { return x.on; }).map(function (x) { return [BIN(hexOf('xe:' + x.name, 8)), x.name, 4194304, 0, x.started]; }); }, 'address');
  // События сеанса: выполненные запросы, которые подходят под WHERE (duration, cpu_time, logical_reads, row_count)
  function xeEvents(S, x) {
    var nm = first(x.ev, function (e) { return /^sql_(statement|batch)_completed$|^sp_statement_completed$/i.test(e.name); }), w = nm && /\bWHERE\b([\s\S]*)\)\s*$/i.exec(nm.text || ''), cond = [];
    if (!nm || x.from === undefined) return [];
    if (w && !/\bOR\b/i.test(w[1])) w[1].replace(/\[?(duration|cpu_time|logical_reads|row_count)\]?\s*(>=|<=|<>|>|<|=)\s*\(?(\d+)/gi, function (m, f, o, n) { cond.push([low(f), o, +n]); });
    return (S.qlog || []).filter(function (q) { return q.no > x.from && (!x.to || q.no <= x.to) && q.kind !== 'exec' && q.st !== S.stNow; }).map(function (q) {
      var c = cost(q), v = { duration: c.dur, cpu_time: c.cpu, logical_reads: c.reads, row_count: q.rows }, esc = function (t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
      if (!cond.every(function (k) { var a = v[k[0]]; return k[1] === '>' ? a > k[2] : k[1] === '<' ? a < k[2] : k[1] === '>=' ? a >= k[2] : k[1] === '<=' ? a <= k[2] : k[1] === '=' ? a === k[2] : a !== k[2]; })) return null;
      var acts = (/ACTION\s*\(([^)]*)\)/i.exec(nm.text || '') || ['', ''])[1].split(',').map(function (a) { return low(a.trim().split('.').pop()); }), text = stText(q.st), src = { sql_text: text, session_id: SPID, database_name: q.db ? q.db.name || q.db : S.db.name, username: ME, client_app_name: 'Учебный курс' };
      return { name: nm.name, t: q.t, xml: '<event name="' + nm.name + '" package="sqlserver" timestamp="' + new Date(q.t - 21600000).toISOString() + '">' + keys(v).map(function (k) { return '<data name="' + k + '"><value>' + v[k] + '</value></data>'; }).join('') + '<data name="' + (/batch/.test(nm.name) ? 'batch_text' : 'statement') + '"><value>' + esc(text) + '</value></data>' + acts.filter(function (a) { return src[a] !== undefined; }).map(function (a) { return '<action name="' + a + '" package="sqlserver"><value>' + esc(src[a]) + '</value></action>'; }).join('') + '</event>' };
    }).filter(Boolean);
  }
  function xeFile(x) { var g = first(x.tg, function (e) { return same(e.name, 'event_file'); }), m = g && /filename\s*=\s*N?'([^']*)'/i.exec(g.text || ''); return g ? (m ? (/\\/.test(m[1]) ? '' : LOGDIR) + m[1].replace(/\.xel$/i, '') : LOGDIR + x.name) + '_0_134376012000000000.xel' : null; }
  V('dm_xe_session_targets', 'event_session_address, target_name, execution_count g, target_data m', function (db, S) {
    var o = []; vals(xes(S)).forEach(function (x) {
      if (!x.on) return; var l = xeEvents(S, x);
      x.tg.forEach(function (g) { o.push([BIN(hexOf('xe:' + x.name, 8)), g.name, l.length, g.name === 'ring_buffer' ? '<RingBufferTarget truncated="0" processingTime="0" totalEventsProcessed="' + l.length + '" eventCount="' + l.length + '" droppedCount="0" memoryUsed="' + l.length * 420 + '">' + l.slice(-100).map(function (e) { return e.xml; }).join('') + '</RingBufferTarget>' : '<EventFileTarget truncated="0"><File name="' + xeFile(x) + '" /></EventFileTarget>']); });
    }); return o;
  }, 'event_session_address');
  T.SYSTVF['sys.fn_xe_file_target_read_file'] = { cols: 'module_guid g, package_guid g, object_name, event_data m, file_name, file_offset g, timestamp_utc d', rows: function (a, db, S) {
    needSrv(S, 'VIEW SERVER STATE'); var re = new RegExp('^' + ((/\\/.test(a[0] || '') ? '' : LOGDIR) + String(a[0] || '')).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i'), o = [];
    vals(xes(S)).forEach(function (x) { var f = xeFile(x); if (f && (re.test(f) || re.test(f.replace(/_0_\d+(?=\.xel$)/, '')))) xeEvents(S, x).forEach(function (e, i) { o.push([guid('sqlserver'), guid('package0'), e.name, e.xml, f, 512 * (i + 1), e.t - 21600000]); }); }); return o;
  } };
  V('dm_xe_objects', 'name, object_type, package_guid, description', function () { return XEV.map(function (n) { return [n, 'event', guid('sqlserver'), n.replace(/_/g, ' ')]; }).concat([['ring_buffer', 'target', guid('package0'), 'Asynchronous ring buffer target.'], ['event_file', 'target', guid('package0'), 'Asynchronous file target.'], ['histogram', 'target', guid('package0'), 'Histogram target.'], ['sql_text', 'action', guid('sqlserver'), 'Collect SQL text'], ['client_app_name', 'action', guid('sqlserver'), 'Collect client application name'], ['database_name', 'action', guid('sqlserver'), 'Collect database name'], ['username', 'action', guid('sqlserver'), 'Collect username'], ['session_id', 'action', guid('sqlserver'), 'Collect session ID']]); });

  /* ============================================================
     5. SQL SERVER AGENT, ПОЧТА, СВЯЗАННЫЕ СЕРВЕРЫ, ФАЙЛЫ, ОТКАЗОУСТОЙЧИВОСТЬ
     ============================================================ */
  function findArg(a, n, i) { return first(a, function (x) { return x.name && same(x.name, n); }) || (i !== undefined && a[i] && !a[i].name ? a[i] : null); }
  function giveOut(a, n, i, v, type) { var x = findArg(a, n, i); if (x && x.out && x.back) x.back({ value: v, type: type || TY.str(128, true) }); }
  function msdb(S) { return T.sysDb(S, 'msdb'); }
  var AROLES = ['SQLAgentUserRole', 'SQLAgentReaderRole', 'SQLAgentOperatorRole', 'DatabaseMailUserRole'];
  T.sysDb = (function (base) { return function (S, name) { var d = base(S, name); if (d && low(name) === 'msdb' && d.objs && !d.objs.sec['p:sqlagentuserrole']) AROLES.forEach(function (n, i) { d.objs.sec['p:' + low(n)] = { name: n, id: 5 + i, type: 'R', owner: 'dbo', created: SYSMADE.msdb }; }); return d; }; })(T.sysDb);
  // Процедуры базы msdb: вызываются из неё или с полным именем msdb.dbo.…
  function agent(names, fn, role) {
    names.split(',').forEach(function (n) {
      T.addProc(n, function (S, a, line, st) {
        var p = st && st.parts, tok = S.actx && token(S, msdb(S)); if (p && !(p.length > 2 ? same(p[p.length - 3], 'msdb') : same(S.db.name, 'msdb'))) throw E(2812, 'Не удалось найти хранимую процедуру "' + p.join('.') + '".', line, 'Эта процедура лежит в базе msdb: EXEC msdb.dbo.' + n + ' …;');
        if (tok && !tok.sys && !(tok.user && (function (r) { return (role || AROLES.slice(0, 3)).some(function (x) { return r[low(x)]; }); })(rolesOf(msdb(S), tok.user)))) throw denied('EXECUTE', n, msdb(S), 'dbo', line);
        return T.atomic(S, function () { return fn(S, a, line); });
      });
    });
  }
  function dateInt(t) { var d = new Date(t); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); }
  function timeInt(t) { var d = new Date(t); return d.getUTCHours() * 10000 + d.getUTCMinutes() * 100 + d.getUTCSeconds(); }
  function toMs(di, ti) { return Date.UTC(Math.floor(di / 10000), Math.floor(di / 100) % 100 - 1, di % 100, Math.floor(ti / 10000), Math.floor(ti / 100) % 100, ti % 100); }
  function durInt(ms) { var s = Math.round(ms / 1000); return Math.floor(s / 3600) * 10000 + Math.floor(s / 60) % 60 * 100 + s % 60; }
  // Почему два значения: uniqueidentifier можно сохранить и в binary(16) — так делают скрипты SSMS
  function idForms(id) { var l = [low(id)]; try { if (TY.binary) l.push(convert(id, TY.guid(), TY.binary(16), {})); } catch (e) { } return l; }

  /* ---------- Задания ---------- */
  function jobOf(S, a, line, ni, ii) {
    var n = arg(a, '@job_name', ni), id = arg(a, '@job_id', ii), t = srv(S).t.jobs, j = null; if (n === undefined && id === undefined) throw E(14294, 'Укажите @job_id или @job_name, чтобы определить задание.', line);
    if (n !== undefined) j = t[low(n)] || first(vals(t), function (x) { return low(x.id) === low(n); }); else j = first(vals(t), function (x) { return idForms(x.id).indexOf(typeof id === 'string' && id.length !== 16 ? low(id) : id) >= 0; });
    if (!j) throw E(14262, 'Указанное значение ' + (n !== undefined ? '@job_name' : '@job_id') + ' ("' + (n !== undefined ? n : id) + '") не существует.', line, 'Список заданий: SELECT name FROM msdb.dbo.sysjobs;'); return j;
  }
  function putJob(S, j, o) { var t = srv(S).t.jobs; j = withProps(j, o); j.modified = S.now; j.ver++; t[low(j.name)] = j; return j; }
  function operId(S, n, line) { if (n === undefined) return null; if (!srv(S).t.opers[low(n)]) throw E(14262, 'Указанное значение @notify_email_operator_name ("' + n + '") не существует.', line, 'Сначала создайте оператора: EXEC msdb.dbo.sp_add_operator @name = N\'' + n + '\', @email_address = N\'…\';'); return n; }
  var CATS = [[0, '[Uncategorized (Local)]'], [1, 'Jobs from MSX'], [2, '[Uncategorized (Multi-Server)]'], [3, 'Database Maintenance'], [4, 'Web Assistant'], [5, 'Full-Text'], [6, 'Log Shipping'], [7, 'Database Engine Tuning Advisor'], [8, 'Data Collector'], [10, 'REPL-Distribution'], [13, 'REPL-LogReader'], [15, 'REPL-Snapshot']];
  function cats(S) { return CATS.concat(vals(srv(S).t.cfgs).filter(function (c) { return c.kind === 'cat'; }).map(function (c) { return [c.id, c.name]; })); }
  function catOf(S, n, line) { if (n === undefined) return 0; var c = first(cats(S), function (x) { return same(x[1], n); }); if (!c) throw E(14234, 'Указанное значение "@category_name" недопустимо (допустимые значения возвращает sp_help_category).', line, 'Своя категория: EXEC msdb.dbo.sp_add_category @class = N\'JOB\', @type = N\'LOCAL\', @name = N\'' + n + '\';'); return c[0]; }
  agent('sp_add_category', function (S, a, line) { wr(S); var n = arg(a, '@name', 2), t = srv(S).t.cfgs; if (first(cats(S), function (x) { return same(x[1], n); })) throw E(14261, 'Указанное значение @name ("' + n + '") уже существует.', line); t['cat:' + low(n)] = { kind: 'cat', id: 100 + keys(t).length, name: n }; });
  agent('sp_add_job', function (S, a, line) {
    wr(S); var n = arg(a, '@job_name', 0), t = srv(S).t.jobs, id; if (!n) throw E(201, 'Процедура или функция "sp_add_job" ожидает параметр "@job_name", который не был указан.', line); if (t[low(n)]) throw E(14261, 'Указанное значение @name ("' + n + '") уже существует.', line, 'Удалить старое: EXEC msdb.dbo.sp_delete_job @job_name = N\'' + n + '\';');
    var own = arg(a, '@owner_login_name', 6, T.loginName(S)), l = findLogin(S, own); if (!l) throw E(14234, 'Указанное значение "@owner_login_name" недопустимо (допустимые значения возвращает sp_helplogins [исключая группы Windows NT]).', line);
    id = guid('job:' + n); t[low(n)] = { id: id, name: n, enabled: +arg(a, '@enabled', 1, 1), desc: arg(a, '@description', 2, 'Описание отсутствует.'), start: arg(a, '@start_step_id', 3, 1), cat: catOf(S, arg(a, '@category_name', 4), line), owner: l.name, nlog: arg(a, '@notify_level_eventlog', 7, 2), nmail: arg(a, '@notify_level_email', 8, 0), oper: operId(S, arg(a, '@notify_email_operator_name', 11), line), del: arg(a, '@delete_level', 14, 0), server: false, created: S.now, modified: S.now, ver: 1, steps: [], sch: [] };
    giveOut(a, '@job_id', 15, id, TY.guid());
  });
  agent('sp_update_job', function (S, a, line) {
    wr(S); var j = jobOf(S, a, line, 1, 0), nn = arg(a, '@new_name', 2), o = {}, t = srv(S).t.jobs, m = { '@enabled': 'enabled', '@description': 'desc', '@start_step_id': 'start', '@notify_level_eventlog': 'nlog', '@notify_level_email': 'nmail', '@delete_level': 'del' }; keys(m).forEach(function (k, i) { var v = arg(a, k); if (v !== undefined) o[m[k]] = v; }); if (arg(a, '@category_name') !== undefined) o.cat = catOf(S, arg(a, '@category_name'), line); if (arg(a, '@owner_login_name') !== undefined) { if (!findLogin(S, arg(a, '@owner_login_name'))) throw E(14234, 'Указанное значение "@owner_login_name" недопустимо (допустимые значения возвращает sp_helplogins [исключая группы Windows NT]).', line); o.owner = findLogin(S, arg(a, '@owner_login_name')).name; } if (arg(a, '@notify_email_operator_name') !== undefined) o.oper = operId(S, arg(a, '@notify_email_operator_name'), line);
    if (nn && !same(nn, j.name)) { if (t[low(nn)]) throw E(14261, 'Указанное значение @new_name ("' + nn + '") уже существует.', line); delete t[low(j.name)]; o.name = nn; } putJob(S, j, o);
  });
  agent('sp_delete_job', function (S, a, line) { wr(S); var j = jobOf(S, a, line, 1, 0); delete srv(S).t.jobs[low(j.name)]; if (arg(a, '@delete_history', 3, 1)) srv(S).hist = srv(S).hist.filter(function (h) { return h.job !== j.id; }); if (arg(a, '@delete_unused_schedule', 4, 1)) j.sch.forEach(function (id) { if (!vals(srv(S).t.jobs).some(function (x) { return x.sch.indexOf(id) >= 0; })) keys(srv(S).t.scheds).forEach(function (k) { if (srv(S).t.scheds[k].id === id) delete srv(S).t.scheds[k]; }); }); });
  agent('sp_add_jobserver', function (S, a, line) { wr(S); var j = jobOf(S, a, line, 1, 0), s = arg(a, '@server_name', 2, SRV); if (!/^\(local\)$/i.test(s) && !same(s, SRV) && s !== '.') throw E(14262, 'Указанное значение @server_name ("' + s + '") не существует.', line); if (j.server) throw E(14269, 'Задание "' + j.name + '" уже предназначено для сервера "' + SRV + '".', line); putJob(S, j, { server: true }); });
  agent('sp_delete_jobserver', function (S, a, line) { wr(S); putJob(S, jobOf(S, a, line, 1, 0), { server: false }); });
  var SUBS = ['TSQL', 'CmdExec', 'PowerShell', 'SSIS', 'Snapshot', 'LogReader', 'Distribution', 'Merge', 'QueueReader', 'ANALYSISCOMMAND', 'ANALYSISQUERY', 'ActiveScripting'];
  function stepArgs(S, a, line, j, s) {
    var g = function (n, d) { var v = arg(a, n); return v === undefined ? d : v; }, sub = first(SUBS, function (x) { return same(x, g('@subsystem', s.sub)); }); if (!sub) throw E(14234, 'Указанное значение "@subsystem" недопустимо (допустимые значения возвращает sp_enum_sqlagent_subsystems).', line);
    var r = withProps(s, { name: g('@step_name', s.name), sub: sub, cmd: g('@command', s.cmd), db: g('@database_name', s.db), user: g('@database_user_name', s.user), okAct: +g('@on_success_action', s.okAct), okStep: +g('@on_success_step_id', s.okStep), failAct: +g('@on_fail_action', s.failAct), failStep: +g('@on_fail_step_id', s.failStep), retry: +g('@retry_attempts', s.retry), retryInt: +g('@retry_interval', s.retryInt), out: g('@output_file_name', s.out), flags: +g('@flags', s.flags) });
    if (!r.name) throw E(14043, 'Параметр @step_name, передаваемый в процедуру sp_add_jobstep, не может иметь значение NULL.', line); if (j.steps.some(function (x) { return same(x.name, r.name) && x.id !== s.id; })) throw E(14261, 'Указанное значение @step_name ("' + r.name + '") уже существует.', line);
    [r.okAct, r.failAct].forEach(function (x) { if ([1, 2, 3, 4].indexOf(x) < 0) throw E(14266, 'Указанное значение "' + (x === r.okAct ? '@on_success_action' : '@on_fail_action') + '" недопустимо (допустимые значения: 1, 2, 3, 4).', line, '1 — закончить с успехом, 2 — закончить с ошибкой, 3 — следующий шаг, 4 — шаг с указанным номером.'); }); return r;
  }
  agent('sp_add_jobstep', function (S, a, line) {
    wr(S); var j = jobOf(S, a, line, 1, 0), id = arg(a, '@step_id', 2), l = j.steps.slice(), s, named = first(a, function (x) { return !x.name; }); if (named && a.length > 2) { ['@job_id', '@job_name', '@step_id', '@step_name', '@subsystem', '@command'].forEach(function (n, i) { if (a[i] && !a[i].name) a[i] = withProps(a[i], { name: n }); }); id = arg(a, '@step_id'); }
    if (id === undefined) id = l.length + 1; if (id < 1 || id > l.length + 1) throw E(14266, 'Указанное значение "@step_id" недопустимо (допустимые значения: 1..' + (l.length + 1) + ').', line); s = stepArgs(S, a, line, j, { id: -1, name: null, sub: 'TSQL', cmd: '', db: 'master', user: null, okAct: 1, okStep: 0, failAct: 2, failStep: 0, retry: 0, retryInt: 0, out: null, flags: 0 });
    l.splice(id - 1, 0, s); l = l.map(function (x, i) { return x.id === i + 1 ? x : withProps(x, { id: i + 1 }); }); putJob(S, j, { steps: l }); giveOut(a, '@step_uid', undefined, guid('step:' + j.name + id), TY.guid());
  });
  agent('sp_update_jobstep', function (S, a, line) { wr(S); var j = jobOf(S, a, line, 1, 0), id = arg(a, '@step_id', 2), l = j.steps.slice(); if (!l[id - 1]) throw E(14262, 'Указанное значение @step_id ("' + id + '") не существует.', line); l[id - 1] = stepArgs(S, a, line, j, l[id - 1]); putJob(S, j, { steps: l }); });
  agent('sp_delete_jobstep', function (S, a, line) { wr(S); var j = jobOf(S, a, line, 1, 0), id = arg(a, '@step_id', 2), l; if (id !== 0 && !j.steps[id - 1]) throw E(14262, 'Указанное значение @step_id ("' + id + '") не существует.', line); l = id === 0 ? [] : j.steps.filter(function (x) { return x.id !== id; }).map(function (x, i) { return withProps(x, { id: i + 1 }); }); putJob(S, j, { steps: l }); });

  /* ---------- Расписания ---------- */
  function schedOf(S, a, line, ii, ni) { var id = arg(a, '@schedule_id', ii), n = arg(a, '@schedule_name', ni), s = first(vals(srv(S).t.scheds), function (x) { return id !== undefined ? x.id === +id : same(x.name, n); }); if (id === undefined && n === undefined) throw E(14373, 'Укажите @schedule_id или @schedule_name, чтобы определить расписание.', line); if (!s) throw E(14262, 'Указанное значение ' + (id !== undefined ? '@schedule_id ("' + id : '@schedule_name ("' + n) + '") не существует.', line); return s; }
  function schedArgs(S, a, line, s) {
    var g = function (n, d) { var v = arg(a, n); return v === undefined ? d : +v; }, r = withProps(s, { enabled: g('@enabled', s.enabled), type: g('@freq_type', s.type), interval: g('@freq_interval', s.interval), sub: g('@freq_subday_type', s.sub), subInt: g('@freq_subday_interval', s.subInt), rel: g('@freq_relative_interval', s.rel), rec: g('@freq_recurrence_factor', s.rec), sd: g('@active_start_date', s.sd), ed: g('@active_end_date', s.ed), st: g('@active_start_time', s.st), et: g('@active_end_time', s.et), modified: S.now });
    if ([1, 4, 8, 16, 32, 64, 128].indexOf(r.type) < 0) throw E(14266, 'Указанное значение "@freq_type" недопустимо (допустимые значения: 1, 4, 8, 16, 32, 64, 128).', line, '1 — один раз, 4 — ежедневно, 8 — еженедельно, 16 — ежемесячно по числу, 32 — ежемесячно по дню недели, 64 — при запуске Agent, 128 — при простое.');
    if (r.type === 8 && !(r.interval >= 1 && r.interval <= 127)) throw E(14266, 'Указанное значение "@freq_interval" недопустимо (допустимые значения: 1..127).', line, 'Дни недели складываются: воскресенье 1, понедельник 2, вторник 4, среда 8, четверг 16, пятница 32, суббота 64. По будням — 62.'); if (/^(8|16|32)$/.test(r.type) && !r.rec) throw E(14266, 'Указанное значение "@freq_recurrence_factor" недопустимо (допустимые значения: >= 1).', line, 'Для еженедельного и ежемесячного расписания укажите @freq_recurrence_factor = 1.'); if (r.type === 4 && !r.interval) r.interval = 1; return r;
  }
  function newSched(S, a, line, n) { var t = srv(S).t.scheds, id = vals(t).reduce(function (m, x) { return Math.max(m, x.id); }, 8) + 1, s; if (!n) throw E(201, 'Процедура или функция ожидает параметр "@schedule_name", который не был указан.', line); s = schedArgs(S, a, line, { id: id, name: n, enabled: 1, type: 1, interval: 0, sub: 0, subInt: 0, rel: 0, rec: 0, sd: dateInt(S.now), ed: 99991231, st: 0, et: 235959, created: S.now, owner: T.loginName(S) }); t[id] = s; return s; }
  agent('sp_add_schedule', function (S, a, line) { wr(S); var s = newSched(S, a, line, arg(a, '@schedule_name', 0)); giveOut(a, '@schedule_id', undefined, s.id, TY.int()); giveOut(a, '@schedule_uid', undefined, guid('sched:' + s.id), TY.guid()); });
  agent('sp_attach_schedule', function (S, a, line) { wr(S); var j = jobOf(S, a, line, 1, 0), s = schedOf(S, a, line, 2, 3); if (j.sch.indexOf(s.id) >= 0) throw E(14374, 'Расписание "' + s.name + '" уже присоединено к заданию "' + j.name + '".', line); putJob(S, j, { sch: j.sch.concat(s.id) }); });
  agent('sp_detach_schedule', function (S, a, line) { wr(S); var j = jobOf(S, a, line, 1, 0), s = schedOf(S, a, line, 2, 3); putJob(S, j, { sch: j.sch.filter(function (x) { return x !== s.id; }) }); });
  agent('sp_add_jobschedule', function (S, a, line) { wr(S); var j = jobOf(S, a, line, 1, 0), s = newSched(S, a, line, arg(a, '@name', 2)); putJob(S, j, { sch: j.sch.concat(s.id) }); giveOut(a, '@schedule_id', undefined, s.id, TY.int()); });
  agent('sp_update_schedule', function (S, a, line) { wr(S); var s = schedOf(S, a, line, 0, 1), n = arg(a, '@new_name', 2), r = schedArgs(S, a, line, s); if (n) r.name = n; srv(S).t.scheds[s.id] = r; });
  agent('sp_delete_schedule', function (S, a, line) { wr(S); var s = schedOf(S, a, line, 0, 1), used = vals(srv(S).t.jobs).filter(function (j) { return j.sch.indexOf(s.id) >= 0; }); if (used.length && !+arg(a, '@force_delete', 2, 0)) throw E(14372, 'Расписание не удалено, так как используется одним или несколькими заданиями.', line, 'Отсоедините его (sp_detach_schedule) или добавьте @force_delete = 1.'); used.forEach(function (j) { putJob(S, j, { sch: j.sch.filter(function (x) { return x !== s.id; }) }); }); delete srv(S).t.scheds[s.id]; });
  function dayOk(s, d, first0) { // подходит ли день (d — начало суток)
    var x = new Date(d), wd = x.getUTCDay(), dom = x.getUTCDate(), n = Math.round((d - first0) / 86400000), last = T.daysInMonth(x.getUTCFullYear(), x.getUTCMonth() + 1), f = new Date(first0), mon = (x.getUTCFullYear() - f.getUTCFullYear()) * 12 + x.getUTCMonth() - f.getUTCMonth();
    if (s.type === 1) return n === 0; if (s.type === 4) return n % Math.max(1, s.interval) === 0; if (s.type === 8) return !!(s.interval & 1 << wd) && Math.floor((n + f.getUTCDay()) / 7) % s.rec === 0; if (s.type === 16) return dom === Math.min(last, s.interval) && mon % s.rec === 0;
    if (s.type !== 32 || mon % s.rec) return false; function kind(q) { return s.interval === 8 ? true : s.interval === 9 ? q > 0 && q < 6 : s.interval === 10 ? q === 0 || q === 6 : q === s.interval - 1; } if (!kind(wd)) return false; var c = 0, after = 0, i; for (i = 1; i <= last; i++) { var q = (wd - dom + i + 70) % 7; if (kind(q)) { if (i <= dom) c++; else after++; } } return s.rel === 16 ? after === 0 : c === { 1: 1, 2: 2, 4: 3, 8: 4 }[s.rel];
  }
  function nextRun(s, after) { // ближайший запуск строго позже момента
    if (!s.enabled || s.type > 32) return null; var f = toMs(s.sd, 0), e = toMs(s.ed, 235959), d = Math.max(f, Math.floor(after / 86400000) * 86400000), i, t, step, a, b;
    for (i = 0; i < 1500; i++, d += 86400000) { if (d > e) return null; if (!dayOk(s, d, f)) { if (s.type === 1) return null; continue; } a = d + (toMs(20000101, s.st) - toMs(20000101, 0)); b = d + (toMs(20000101, s.et) - toMs(20000101, 0)); step = { 2: 1000, 4: 60000, 8: 3600000 }[s.sub]; if (!step || !s.subInt) { if (a > after) return a; continue; } step *= s.subInt; t = a > after ? a : a + (Math.floor((after - a) / step) + 1) * step; if (t <= b) return t; } return null;
  }
  function jobNext(S, j) { var best = null; if (!j.enabled) return null; j.sch.forEach(function (id) { var s = srv(S).t.scheds[id], n = s && nextRun(s, S.now); if (n && (!best || n < best.t)) best = { t: n, id: id }; }); return best; }

  /* ---------- Выполнение задания ---------- */
  // Шаг T-SQL — это отдельный сеанс: свои переменные, #таблицы и транзакция; изменения в базах настоящие
  function stepSql(S, j, s) {
    var keep = {}, res = { results: [], messages: [], log: [] }, errs = [], own = findLogin(S, j.owner), F0 = ['db', 'vars', 'temps', 'settings', 'tran', 'out', 'errors', 'actx', 'user', 'curErr', 'cursors', 'frame', 'tryDepth', 'nest', 'trigStack', 'pending', 'pseudo', 'inModule', 'viewDepth', 'stNow', 'reads', 'rowcount', 'identity', 'lastErr', 'trigCols', 'dmlEv', 'stmtSnap', 'fetchStatus'], db = T.sysDb(S, s.db);
    if (!db) return { ok: false, num: 911, sev: 16, text: 'База данных "' + s.db + '" не существует.' }; F0.forEach(function (k) { keep[k] = S[k]; });
    S.vars = {}; S.temps = {}; S.settings = { language: 'us_english', datefirst: 7, dateformat: 'mdy' }; S.tran = { count: 0, base: null, saves: {}, doomed: false }; S.out = res; S.errors = errs; S.actx = null; S.curErr = null; S.cursors = {}; S.frame = { proc: null }; S.tryDepth = 0; S.nest = 0; S.trigStack = []; S.pending = []; S.pseudo = null; S.inModule = null; S.viewDepth = 0; S.lastErr = 0;
    try {
      dbOpen(S, db, null); S.db = db; if (own && !isSys(S, own.name)) S.actx = { kind: 'LOGIN', login: own.name, prev: null }; syncUser(S); T.checkPerm(S, 'CONNECT', { kind: 'db', db: db, name: db.name }); if (s.user) { S.actx = userCtx(S, db, s.user); syncUser(S); }
      T.parseBatches(String(s.cmd)).forEach(function (b) { if (b.error) { T.reportError(S, b.error); return; } S.vars = {}; try { T.runBlock(b.stmts, S); } catch (e) { S.tryDepth = 0; S.nest = 0; T.reportError(S, e); } }); if (S.tran.count) T.endTran(S, true);
    } catch (e) { T.reportError(S, e); }
    finally { F0.forEach(function (k) { S[k] = keep[k]; }); S.db = T.sysDb(S, keep.db.name) || keep.db; }
    var e0 = errs[0]; return e0 ? { ok: false, num: e0.number, sev: e0.level || 16, text: e0.message + ' [SQLSTATE 42000] (Ошибка ' + e0.number + ').', out: res.messages } : { ok: true, num: 0, sev: 0, text: res.messages.filter(function (m) { return !/^\(затронуто/.test(m); }).map(function (m) { return m + ' [SQLSTATE 01000] (Сообщение 0)'; }).join('  '), out: res.messages };
  }
  function runJob(S, j, who, from) {
    var s = srv(S), t0 = S.now, cur = from || j.start, n = 0, st, r, ok = true, last = null, rows = [], tries, act, t1, msg; capture(S);
    function hist(id, name, o) { rows.push(withProps({ n: ++s.histNo, job: j.id, jname: j.name, step: id, name: name, t: S.now, ms: 0, num: 0, sev: 0, status: 1, retries: 0, text: '' }, o)); s.hist.push(rows[rows.length - 1]); }
    while ((st = j.steps[cur - 1]) && n++ < 60) {
      tries = 0; last = st;
      while (true) {
        t1 = S.now; if (st.sub === 'TSQL') r = stepSql(S, j, st); else r = { ok: true, num: 0, sev: 0, text: 'Учебный сервер не запускает внешние программы: команда ' + st.sub + ' записана как выполненная.' };
        advance(S, 1000); msg = 'Выполнено от имени пользователя: ' + (isSys(S, j.owner) ? 'NT SERVICE\\SQLSERVERAGENT' : j.owner) + '. ' + (r.text ? r.text + '  ' : ''); if (r.ok || tries >= st.retry) break; hist(st.id, st.name, { t: t1, ms: 1000, status: 2, retries: tries, num: r.num, sev: r.sev, text: msg + 'Не удалось выполнить шаг. Выполняется повторная попытка.' }); tries++; if (st.retryInt) advance(S, st.retryInt * 60000);
      }
      hist(st.id, st.name, { t: t1, ms: S.now - t1, status: r.ok ? 1 : 0, retries: tries, num: r.num, sev: r.sev, text: msg + (r.ok ? 'Шаг выполнен успешно.' : 'Не удалось выполнить шаг.') }); ok = r.ok; act = r.ok ? st.okAct : st.failAct; if (act === 1) { ok = true; break; } if (act === 2) { ok = false; break; } if (act === 4) { cur = r.ok ? st.okStep : st.failStep; continue; } cur++;
    }
    if (!last) { ok = false; } hist(0, '(Результат задания)', { t: t0, ms: S.now - t0, status: ok ? 1 : 0, text: (ok ? 'Задание выполнено успешно.' : 'Сбой задания.') + '  Задание было вызвано ' + who + '.  ' + (last ? 'Последним выполнялся шаг ' + last.id + ' (' + last.name + ').' : 'В задании нет шагов.') });
    s.activity[j.id] = { req: t0, stop: S.now, last: last ? last.id : 0, src: /^расписанием/.test(who) ? 1 : 4, hist: s.histNo };
    if (j.oper && ((j.nmail === 1 && ok) || (j.nmail === 2 && !ok) || j.nmail === 3)) { var op = s.t.opers[low(j.oper)]; if (op && op.email) mailPut(S, { profile: null, to: op.email, subject: 'Система заданий SQL Server: "' + j.name + '" ' + (ok ? 'завершено' : 'завершилось с ошибкой') + ' на \\\\' + SRV, body: rows[rows.length - 1].text }); }
    if ((j.del === 1 && ok) || (j.del === 2 && !ok) || j.del === 3) delete s.t.jobs[low(j.name)]; return ok;
  }
  // sp_start_job не «всё или ничего»: шаги меняют базы по-настоящему
  T.addProc('sp_start_job', function (S, a, line, st) {
    var p = st && st.parts, j; if (p && !(p.length > 2 ? same(p[p.length - 3], 'msdb') : same(S.db.name, 'msdb'))) throw E(2812, 'Не удалось найти хранимую процедуру "' + p.join('.') + '".', line, 'Эта процедура лежит в базе msdb: EXEC msdb.dbo.sp_start_job …;'); wr(S); j = jobOf(S, a, line, 0, 1); offXp(S, 'Agent XPs', line);
    if (S.actx && !token(S, msdb(S)).sys && !same(j.owner, T.loginName(S))) throw denied('EXECUTE', 'sp_start_job', msdb(S), 'dbo', line);
    if (!j.server) throw E(14256, 'Не удается запустить задание "' + j.name + '" (идентификатор ' + j.id + '), так как для него не определен сервер или серверы заданий. Свяжите задание с сервером заданий, вызвав процедуру sp_add_jobserver.', line, 'EXEC msdb.dbo.sp_add_jobserver @job_name = N\'' + j.name + '\';');
    if (!j.steps.length) throw E(14255, 'Невозможно запустить задание "' + j.name + '", так как в нем нет шагов.', line); say(S, 'Задание "' + j.name + '" успешно запущено.');
    var from = arg(a, '@step_name'), x = from && first(j.steps, function (q) { return same(q.name, from); }); if (from && !x) throw E(14262, 'Указанное значение @step_name ("' + from + '") не существует.', line); runJob(S, j, 'пользователем ' + T.loginName(S), x ? x.id : 0);
  });
  agent('sp_stop_job', function (S, a, line) { var j = jobOf(S, a, line, 0, 1); throw E(22022, 'Ошибка SQLServerAgent: запрос на остановку задания ' + j.name + ' отклонен, так как задание в данный момент не выполняется.', line, 'На учебном сервере задание заканчивается раньше, чем вы успеете его остановить.'); });
  // Часы сдвинулись (WAITFOR DELAY) — выполняются задания, чьё время подошло
  function runDue(S, from) {
    var s = S.server, end = S.now, due = [], u; if (!s || from >= end || !config(S, 'Agent XPs')) return;
    vals(s.t.jobs).forEach(function (j) { if (!j.enabled || !j.server) return; j.sch.forEach(function (id) { var x = s.t.scheds[id], t = from, n = 0; while (x && (t = nextRun(x, t)) && t <= end && n++ < 10) due.push({ t: t, j: j.name, s: x.name, id: id }); }); }); if (!due.length) return;
    due.sort(function (a, b) { return a.t - b.t; }); u = S.nowUtc - S.now; due.slice(0, 30).forEach(function (d) { var j = s.t.jobs[low(d.j)]; if (!j) return; S.now = Math.max(d.t, S.now === end ? d.t : S.now); S.nowUtc = S.now + u; runJob(S, j, 'расписанием ' + d.id + ' (' + d.s + ')'); }); S.now = Math.max(end, S.now); S.nowUtc = S.now + u;
  }

  /* ---------- Справки Agent и представления msdb ---------- */
  function lastRun(S, j, step) { return srv(S).hist.filter(function (h) { return h.job === j.id && h.step === (step || 0); }).pop(); }
  function jobRow(S, j) { var h = lastRun(S, j), n = jobNext(S, j); return [j.id, SRV, j.name, j.enabled, j.desc, j.start, cats(S).filter(function (c) { return c[0] === j.cat; })[0][1], j.owner, j.nlog, j.nmail, j.oper || '(неизвестно)', j.created, j.modified, j.ver, h ? dateInt(h.t) : 0, h ? timeInt(h.t) : 0, h ? h.status : 5, n ? dateInt(n.t) : 0, n ? timeInt(n.t) : 0, n ? n.id : 0, 4, j.steps.length, j.sch.length, yes(j.server)]; }
  var STEPC = 'step_id i, step_name, subsystem, command m, flags i, on_success_action t, on_success_step_id i, on_fail_action t, on_fail_step_id i, server, database_name, database_user_name, retry_attempts i, retry_interval i, output_file_name, last_run_outcome i, last_run_duration i, last_run_retries i, last_run_date i, last_run_time i';
  function stepRow(S, j, s) { var h = lastRun(S, j, s.id); return [s.id, s.name, s.sub, s.cmd, s.flags, s.okAct, s.okStep, s.failAct, s.failStep, null, s.db, s.user, s.retry, s.retryInt, s.out, h ? h.status : 5, h ? durInt(h.ms) : 0, h ? h.retries : 0, h ? dateInt(h.t) : 0, h ? timeInt(h.t) : 0]; }
  agent('sp_help_job', function (S, a, line) {
    var one = arg(a, '@job_name', 1) !== undefined || arg(a, '@job_id', 0) !== undefined, l = one ? [jobOf(S, a, line, 1, 0)] : vals(srv(S).t.jobs); if (arg(a, '@enabled') !== undefined) l = l.filter(function (j) { return j.enabled === +arg(a, '@enabled'); });
    out(S, 'job_id, originating_server, name, enabled t, description m, start_step_id i, category, owner, notify_level_eventlog i, notify_level_email i, notify_email_operator, date_created d, date_modified d, version_number i, last_run_date i, last_run_time i, last_run_outcome i, next_run_date i, next_run_time i, next_run_schedule_id i, current_execution_status i, has_step i, has_schedule i, has_target i', l.map(function (j) { return jobRow(S, j); }));
    if (one) { out(S, STEPC, l[0].steps.map(function (s) { return stepRow(S, l[0], s); })); helpSched(S, l[0]); out(S, 'server_id i, server_name, last_run_date i, last_run_time i, last_run_outcome t, last_outcome_message m', l[0].server ? [(function (h) { return [0, SRV, h ? dateInt(h.t) : 0, h ? timeInt(h.t) : 0, h ? h.status : 5, h ? h.text : null]; })(lastRun(S, l[0]))] : []); }
  });
  function schedText(s) { var tm = function (v) { v = pad(v, 6); return v.slice(0, 2) + ':' + v.slice(2, 4) + ':' + v.slice(4); }, DN = ['воскресенье', 'понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу'], d = { 1: 'Один раз ' + String(s.sd).replace(/(\d{4})(\d\d)(\d\d)/, '$3.$2.$1'), 4: s.interval > 1 ? 'Раз в ' + s.interval + ' дн.' : 'Каждый день', 8: 'Каждую неделю: ' + DN.filter(function (n, i) { return s.interval & 1 << i; }).join(', '), 16: 'Каждый месяц, число ' + s.interval, 32: 'Каждый месяц, по дню недели', 64: 'При запуске агента SQL Server', 128: 'Когда процессор простаивает' }[s.type]; if (s.type > 32) return d; return d + (s.sub > 1 && s.subInt ? ', каждые ' + s.subInt + ' ' + { 2: 'сек.', 4: 'мин.', 8: 'ч' }[s.sub] + ' с ' + tm(s.st) + ' до ' + tm(s.et) : ' в ' + tm(s.st)); }
  function helpSched(S, j) { out(S, 'schedule_id i, schedule_name, enabled i, freq_type i, freq_interval i, freq_subday_type i, freq_subday_interval i, freq_relative_interval i, freq_recurrence_factor i, active_start_date i, active_end_date i, active_start_time i, active_end_time i, date_created d, schedule_description m, next_run_date i, next_run_time i', j.sch.map(function (id) { var s = srv(S).t.scheds[id], n = nextRun(s, S.now); return [s.id, s.name, s.enabled, s.type, s.interval, s.sub, s.subInt, s.rel, s.rec, s.sd, s.ed, s.st, s.et, s.created, schedText(s), n ? dateInt(n) : 0, n ? timeInt(n) : 0]; })); }
  agent('sp_help_jobschedule', function (S, a, line) { helpSched(S, jobOf(S, a, line, 1, 0)); });
  agent('sp_help_jobstep', function (S, a, line) { var j = jobOf(S, a, line, 1, 0), id = arg(a, '@step_id', 2); out(S, STEPC, j.steps.filter(function (s) { return id === undefined || s.id === id; }).map(function (s) { return stepRow(S, j, s); })); });
  agent('sp_help_schedule', function (S, a) { var n = arg(a, '@schedule_name', 1), id = arg(a, '@schedule_id', 0); out(S, 'schedule_id i, schedule_uid, schedule_name, enabled i, freq_type i, freq_interval i, freq_subday_type i, freq_subday_interval i, freq_relative_interval i, freq_recurrence_factor i, active_start_date i, active_end_date i, active_start_time i, active_end_time i, date_created d, schedule_description m, job_count i', vals(srv(S).t.scheds).filter(function (s) { return (!n || same(s.name, n)) && (id === undefined || s.id === id); }).map(function (s) { return [s.id, guid('sched:' + s.id), s.name, s.enabled, s.type, s.interval, s.sub, s.subInt, s.rel, s.rec, s.sd, s.ed, s.st, s.et, s.created, schedText(s), vals(srv(S).t.jobs).filter(function (j) { return j.sch.indexOf(s.id) >= 0; }).length]; })); });
  agent('sp_help_jobhistory', function (S, a, line) {
    var one = arg(a, '@job_name', 1) !== undefined || arg(a, '@job_id', 0) !== undefined, j = one ? jobOf(S, a, line, 1, 0) : null, full = same(arg(a, '@mode'), 'FULL'), sid0 = arg(a, '@step_id', 2), l = srv(S).hist.filter(function (h) { return (!j || h.job === j.id) && (sid0 === undefined || h.step === sid0) && (arg(a, '@run_status') === undefined || h.status === +arg(a, '@run_status')); }).slice().reverse();
    if (full) out(S, 'instance_id i, job_id, job_name, step_id i, step_name, sql_message_id i, sql_severity i, message m, run_status i, run_date i, run_time i, run_duration i, operator_emailed, retries_attempted i, server', l.map(function (h) { return [h.n, h.job, h.jname, h.step, h.name, h.num, h.sev, h.text, h.status, dateInt(h.t), timeInt(h.t), durInt(h.ms), null, h.retries, SRV]; })); else out(S, 'job_id, job_name, run_status i, run_date i, run_time i, run_duration i, operator_emailed, operator_netsent, operator_paged, retries_attempted i, server', l.filter(function (h) { return sid0 !== undefined || h.step === 0; }).map(function (h) { return [h.job, h.jname, h.status, dateInt(h.t), timeInt(h.t), durInt(h.ms), '', '', '', h.retries, SRV]; }));
  });
  agent('sp_help_jobactivity', function (S, a, line) { var n = arg(a, '@job_name', 1), l = n ? [jobOf(S, a, line, 1, 0)] : vals(srv(S).t.jobs); out(S, 'session_id i, job_id, job_name, run_requested_date d, start_execution_date d, last_executed_step_id i, stop_execution_date d, next_scheduled_run_date d, run_status i', l.map(function (j) { var x = srv(S).activity[j.id], q = jobNext(S, j), h = lastRun(S, j); return [1, j.id, j.name, x ? x.req : null, x ? x.req : null, x ? x.last : null, x ? x.stop : null, q ? q.t : null, h ? h.status : null]; })); });
  agent('sp_help_category', function (S) { out(S, 'category_id i, category_type i, name', cats(S).map(function (c) { return [c[0], 1, c[1]]; })); });
  agent('sp_purge_jobhistory', function (S, a, line) { wr(S); var one = arg(a, '@job_name', 0) !== undefined || arg(a, '@job_id', 1) !== undefined, j = one ? jobOf(S, a, line, 0, 1) : null, d = arg(a, '@oldest_date'), s = srv(S), n = s.hist.length; if (d !== undefined && typeof d !== 'number') d = T.parseDateStr(String(d), 'datetime', S.settings); s.hist = s.hist.filter(function (h) { return (j && h.job !== j.id) || (d !== undefined && h.t >= d); }); say(S, 'Удалено записей журнала: ' + (n - s.hist.length) + '.'); });
  M('sysjobs', 'job_id, originating_server_id i, name, enabled t, description m, start_step_id i, category_id i, owner_sid, notify_level_eventlog i, notify_level_email i, notify_email_operator_id i, delete_level i, date_created d, date_modified d, version_number i', function (db, S) { return vals(srv(S).t.jobs).map(function (j) { return [j.id, 0, j.name, j.enabled, j.desc, j.start, j.cat, BIN((findLogin(S, j.owner) || {}).sid || '00'), j.nlog, j.nmail, j.oper ? (srv(S).t.opers[low(j.oper)] || { id: 0 }).id : 0, j.del, j.created, j.modified, j.ver]; }); }); T.SYSVIEWS['msdb.dbo'].sysjobs.cols.forEach(function (c) { if (c.name === 'owner_sid') c.type = BINT(85); });
  M('sysjobs_view', 'job_id, name, enabled t, description m, start_step_id i, category_id i, date_created d, date_modified d', function (db, S) { return vals(srv(S).t.jobs).map(function (j) { return [j.id, j.name, j.enabled, j.desc, j.start, j.cat, j.created, j.modified]; }); });
  M('sysjobsteps', 'job_id, ' + STEPC + ', step_uid', function (db, S) { var o = []; vals(srv(S).t.jobs).forEach(function (j) { j.steps.forEach(function (s) { o.push([j.id].concat(stepRow(S, j, s), [guid('step:' + j.name + s.id)])); }); }); return o; });
  M('sysschedules', 'schedule_id i, schedule_uid, originating_server_id i, name, enabled i, freq_type i, freq_interval i, freq_subday_type i, freq_subday_interval i, freq_relative_interval i, freq_recurrence_factor i, active_start_date i, active_end_date i, active_start_time i, active_end_time i, date_created d, date_modified d, version_number i', function (db, S) { return vals(srv(S).t.scheds).map(function (s) { return [s.id, guid('sched:' + s.id), 0, s.name, s.enabled, s.type, s.interval, s.sub, s.subInt, s.rel, s.rec, s.sd, s.ed, s.st, s.et, s.created, s.modified, 1]; }); });
  M('sysjobschedules', 'schedule_id i, job_id, next_run_date i, next_run_time i', function (db, S) { var o = []; vals(srv(S).t.jobs).forEach(function (j) { j.sch.forEach(function (id) { var s = srv(S).t.scheds[id], n = s && nextRun(s, S.now); o.push([id, j.id, n ? dateInt(n) : 0, n ? timeInt(n) : 0]); }); }); return o; });
  M('sysjobservers', 'job_id, server_id i, last_run_outcome t, last_outcome_message m, last_run_date i, last_run_time i, last_run_duration i', function (db, S) { return vals(srv(S).t.jobs).filter(function (j) { return j.server; }).map(function (j) { var h = lastRun(S, j); return [j.id, 0, h ? h.status : 5, h ? h.text : null, h ? dateInt(h.t) : 0, h ? timeInt(h.t) : 0, h ? durInt(h.ms) : 0]; }); });
  M('sysjobhistory', 'instance_id i, job_id, step_id i, step_name, sql_message_id i, sql_severity i, message m, run_status i, run_date i, run_time i, run_duration i, operator_id_emailed i, retries_attempted i, server', function (db, S) { return srv(S).hist.map(function (h) { return [h.n, h.job, h.step, h.name, h.num, h.sev, h.text, h.status, dateInt(h.t), timeInt(h.t), durInt(h.ms), 0, h.retries, SRV]; }); });
  M('sysjobactivity', 'session_id i, job_id, run_requested_date d, run_requested_source, start_execution_date d, last_executed_step_id i, stop_execution_date d, job_history_id i, next_scheduled_run_date d', function (db, S) { return vals(srv(S).t.jobs).map(function (j) { var x = srv(S).activity[j.id], q = jobNext(S, j); return [1, j.id, x ? x.req : null, x ? String(x.src) : null, x ? x.req : null, x ? x.last : null, x ? x.stop : null, x ? x.hist : null, q ? q.t : null]; }); });
  M('syscategories', 'category_id i, category_class i, category_type t, name', function (db, S) { return cats(S).map(function (c) { return [c[0], 1, 1, c[1]]; }); });
  M('syssubsystems', 'subsystem_id i, subsystem', function () { return SUBS.map(function (x, i) { return [i + 1, x]; }); });
  F('MSDB_AGENT_DATETIME', 2, 2, function () { return TY.datetime(); }, function (S, a) { return a[0] ? toMs(a[0], a[1] || 0) : null; });
  T.callUdf = (function (base) { return function (n, C) { if (same(n.name, 'agent_datetime') && (n.parts.length < 3 ? same(C.session.db.name, 'msdb') : same(n.parts[0], 'msdb'))) return T.FN.MSDB_AGENT_DATETIME.compile(n.args.map(function (x) { return X.val(x, C); }), n, C); return base(n, C); }; })(T.callUdf);

  /* ---------- Операторы, оповещения, почта ---------- */
  agent('sp_add_operator', function (S, a, line) { wr(S); var n = arg(a, '@name', 0), t = srv(S).t.opers; if (t[low(n)]) throw E(14261, 'Указанное значение @name ("' + n + '") уже существует.', line); t[low(n)] = { id: vals(t).length + 1, name: n, enabled: +arg(a, '@enabled', 1, 1), email: arg(a, '@email_address', 2, null) }; });
  agent('sp_update_operator', function (S, a, line) { wr(S); var n = arg(a, '@name', 0), t = srv(S).t.opers, o = {}; if (!t[low(n)]) throw E(14262, 'Указанное значение @name ("' + n + '") не существует.', line); if (arg(a, '@email_address') !== undefined) o.email = arg(a, '@email_address'); if (arg(a, '@enabled') !== undefined) o.enabled = +arg(a, '@enabled'); if (arg(a, '@new_name') !== undefined) o.name = arg(a, '@new_name'); o = withProps(t[low(n)], o); delete t[low(n)]; t[low(o.name)] = o; });
  agent('sp_delete_operator', function (S, a, line) { wr(S); var n = arg(a, '@name', 0), t = srv(S).t.opers; if (!t[low(n)]) throw E(14262, 'Указанное значение @name ("' + n + '") не существует.', line); delete t[low(n)]; vals(srv(S).t.jobs).forEach(function (j) { if (same(j.oper, n)) putJob(S, j, { oper: null, nmail: 0 }); }); });
  agent('sp_help_operator', function (S, a) { var n = arg(a, '@operator_name', 0); out(S, 'id i, name, enabled t, email_address', vals(srv(S).t.opers).filter(function (o) { return !n || same(o.name, n); }).map(function (o) { return [o.id, o.name, o.enabled, o.email]; })); });
  agent('sp_add_alert', function (S, a, line) { wr(S); var n = arg(a, '@name', 0), t = srv(S).t.alerts, m = +arg(a, '@message_id', 1, 0), sv = +arg(a, '@severity', 2, 0), jn = arg(a, '@job_name', 10), pc = arg(a, '@performance_condition'); if (t[low(n)]) throw E(14261, 'Указанное значение @name ("' + n + '") уже существует.', line); if (!m && !sv && !pc) throw E(14500, 'Необходимо указать ненулевой идентификатор сообщения, ненулевую степень серьезности, условие производительности или запрос инструментария управления Windows (WMI).', line, 'Например: @severity = 19 или @message_id = 9002.'); if (m && sv) throw E(14503, 'Нельзя одновременно указывать идентификатор сообщения и степень серьезности.', line); if (jn && !srv(S).t.jobs[low(jn)]) throw E(14262, 'Указанное значение @job_name ("' + jn + '") не существует.', line); t[low(n)] = { id: vals(t).length + 1, name: n, msg: m, sev: sv, enabled: +arg(a, '@enabled', 3, 1), delay: +arg(a, '@delay_between_responses', 4, 0), text: arg(a, '@notification_message', 5, null), db: arg(a, '@database_name', 7, null), key: arg(a, '@event_description_keyword', 8, null), job: jn || null, perf: pc || null, ops: [] }; });
  agent('sp_add_notification', function (S, a, line) { wr(S); var n = arg(a, '@alert_name', 0), o = arg(a, '@operator_name', 1), t = srv(S).t.alerts, x = t[low(n)]; if (!x) throw E(14262, 'Указанное значение @alert_name ("' + n + '") не существует.', line); if (!srv(S).t.opers[low(o)]) throw E(14262, 'Указанное значение @operator_name ("' + o + '") не существует.', line); t[low(n)] = withProps(x, { ops: x.ops.concat({ op: o, method: +arg(a, '@notification_method', 2, 1) }) }); });
  agent('sp_update_alert', function (S, a, line) { wr(S); var n = arg(a, '@name', 0), t = srv(S).t.alerts, x = t[low(n)], o = {}; if (!x) throw E(14262, 'Указанное значение @name ("' + n + '") не существует.', line); if (arg(a, '@enabled') !== undefined) o.enabled = +arg(a, '@enabled'); if (arg(a, '@severity') !== undefined) o.sev = +arg(a, '@severity'); if (arg(a, '@message_id') !== undefined) o.msg = +arg(a, '@message_id'); t[low(n)] = withProps(x, o); });
  agent('sp_delete_alert', function (S, a, line) { wr(S); var n = arg(a, '@name', 0), t = srv(S).t.alerts; if (!t[low(n)]) throw E(14262, 'Указанное значение @name ("' + n + '") не существует.', line); delete t[low(n)]; });
  M('sysoperators', 'id i, name, enabled t, email_address, last_email_date i, last_email_time i, pager_address, weekday_pager_start_time i, weekday_pager_end_time i, category_id i', function (db, S) { return vals(srv(S).t.opers).map(function (o) { return [o.id, o.name, o.enabled, o.email, 0, 0, null, 90000, 180000, 0]; }); });
  M('sysalerts', 'id i, name, event_source, message_id i, severity i, enabled t, delay_between_responses i, last_occurrence_date i, last_occurrence_time i, notification_message m, database_name, event_description_keyword, occurrence_count i, job_id, has_notification i, performance_condition m', function (db, S) { return vals(srv(S).t.alerts).map(function (x) { return [x.id, x.name, 'MSSQLSERVER', x.msg, x.sev, x.enabled, x.delay, x.last ? dateInt(x.last) : 0, x.last ? timeInt(x.last) : 0, x.text, x.db, x.key, x.count || 0, x.job ? srv(S).t.jobs[low(x.job)] && srv(S).t.jobs[low(x.job)].id : '00000000-0000-0000-0000-000000000000', x.ops.length ? 1 : 0, x.perf]; }); });
  // Ошибка, записанная в журнал (RAISERROR … WITH LOG), будит предупреждения Agent: письмо оператору и ответное задание
  function fireAlerts(S, num, sev, text) {
    var t = srv(S).t.alerts; errlog(S, 'Ошибка: ' + num + ', серьезность: ' + sev + ', состояние: 1.'); errlog(S, text); if (!config(S, 'Agent XPs')) return;
    keys(t).forEach(function (k) {
      var x = t[k], j; if (!x.enabled || x.perf || (x.msg ? x.msg !== num : x.sev !== sev) || (x.db && !same(x.db, S.db.name)) || (x.key && low(text).indexOf(low(x.key)) < 0)) return;
      t[k] = withProps(x, { count: (x.count || 0) + 1, last: S.now });
      x.ops.forEach(function (o) { var op = srv(S).t.opers[low(o.op)]; if (op && op.email && o.method & 1) mailPut(S, { profile: null, to: op.email, subject: 'Система предупреждений SQL Server: "' + x.name + '" на \\\\' + SRV, body: text + (x.text ? '\r\n' + x.text : '') }); });
      j = x.job && srv(S).t.jobs[low(x.job)]; if (j && j.steps.length) runJob(S, j, 'предупреждением ' + x.id + ' (' + x.name + ')');
    });
  }
  RUN.raiserror = (function (base) { return function (st, S) {
    var a = st._src, log = a && /\)\s*WITH\b[^()]*\bLOG\b[^()]*$/i.test(a[0].slice(a[1], a[2])), sev = T.evalIn(S, st.args[1]).value;
    if (sev > 18 && !log) throw E(2754, 'Степени серьезности ошибки выше 18 могут указывать только члены роли sysadmin с использованием параметра WITH LOG.', st.line, 'Для своих ошибок обычно хватает уровня 16.');
    if (!log || !S.write) return base(st, S);
    var n = S.out.messages.length; if (S.actx && !srvCan(S, token(S, S.db).login, ['ALTER TRACE'])) throw E(2778, 'Параметр LOG для команды RAISERROR может указывать только системный администратор.', st.line);
    try { base(st, S); if (S.out.messages.length > n) fireAlerts(S, 50000, sev, S.out.messages[S.out.messages.length - 1]); } catch (e) { if (e.user) fireAlerts(S, e.number, sev, e.message); throw e; }
  }; })(RUN.raiserror);
  M('sysnotifications', 'alert_id i, operator_id i, notification_method t', function (db, S) { var o = []; vals(srv(S).t.alerts).forEach(function (x) { x.ops.forEach(function (n) { o.push([x.id, (srv(S).t.opers[low(n.op)] || {}).id, n.method]); }); }); return o; });
  function mbox(S, pre) { var t = srv(S).t.mail; return keys(t).filter(function (k) { return k.indexOf(pre) === 0; }).map(function (k) { return t[k]; }); }
  agent('sysmail_add_account_sp', function (S, a, line) { wr(S); var n = arg(a, '@account_name', 0), t = srv(S).t.mail; if (t['a:' + low(n)]) throw E(14604, 'Учетная запись почты с именем "' + n + '" уже существует.', line); t['a:' + low(n)] = { id: mbox(S, 'a:').length + 1, name: n, email: arg(a, '@email_address', 1), display: arg(a, '@display_name', 2, null), server: arg(a, '@mailserver_name', 5, null), port: arg(a, '@port', 7, 25) }; giveOut(a, '@account_id', undefined, t['a:' + low(n)].id, TY.int()); }, ['sysadmin']);
  agent('sysmail_add_profile_sp', function (S, a, line) { wr(S); var n = arg(a, '@profile_name', 0), t = srv(S).t.mail; if (t['p:' + low(n)]) throw E(14604, 'Профиль почты с именем "' + n + '" уже существует.', line); t['p:' + low(n)] = { id: mbox(S, 'p:').length + 1, name: n, desc: arg(a, '@description', 1, null) }; giveOut(a, '@profile_id', undefined, t['p:' + low(n)].id, TY.int()); }, ['sysadmin']);
  agent('sysmail_add_profileaccount_sp', function (S, a, line) { wr(S); var p = arg(a, '@profile_name', 1), c = arg(a, '@account_name', 3), t = srv(S).t.mail; if (!t['p:' + low(p)]) throw E(14607, 'Недопустимое имя профиля.', line); if (!t['a:' + low(c)]) throw E(14607, 'Недопустимое имя учетной записи.', line); t['l:' + low(p) + '|' + low(c)] = { profile: p, account: c, seq: arg(a, '@sequence_number', 4, 1) }; }, ['sysadmin']);
  agent('sysmail_add_principalprofile_sp', function (S, a, line) { wr(S); var p = arg(a, '@profile_name', 3), who = arg(a, '@principal_name', 1, 'public'), t = srv(S).t.mail; if (!t['p:' + low(p)]) throw E(14607, 'Недопустимое имя профиля.', line); t['u:' + low(who) + '|' + low(p)] = { who: who, profile: p, def: !!+arg(a, '@is_default', 4, 0) }; }, ['sysadmin']);
  agent('sysmail_delete_profile_sp,sysmail_delete_account_sp', function (S, a) { wr(S); var p = arg(a, '@profile_name'), c = arg(a, '@account_name'), t = srv(S).t.mail; if (p) delete t['p:' + low(p)]; if (c) delete t['a:' + low(c)]; keys(t).forEach(function (k) { if (k[0] === 'l' && ((p && same(t[k].profile, p)) || (c && same(t[k].account, c)))) delete t[k]; }); }, ['sysadmin']);
  agent('sysmail_help_profile_sp', function (S) { out(S, 'profile_id i, name, description', mbox(S, 'p:').map(function (p) { return [p.id, p.name, p.desc]; })); }); agent('sysmail_help_account_sp', function (S) { out(S, 'account_id i, name, description, email_address, display_name, servername, port i', mbox(S, 'a:').map(function (p) { return [p.id, p.name, null, p.email, p.display, p.server, p.port]; })); }); agent('sysmail_help_status_sp', function (S) { out(S, 'Status', [['STARTED']]); }); agent('sysmail_start_sp,sysmail_stop_sp,sysmail_configure_sp', function () { });
  function mailPut(S, m) { var s = srv(S), t = s.t.mail, p = m.profile || (first(mbox(S, 'u:'), function (x) { return x.def; }) || {}).profile, ok = p && mbox(S, 'l:').some(function (x) { return same(x.profile, p) && t['a:' + low(x.account)] && t['a:' + low(x.account)].server; }); m = withProps({ id: s.mail.length + 1, prof: p ? (t['p:' + low(p)] || {}).id : null, cc: null, bcc: null, format: 'TEXT', imp: 'NORMAL', query: null, files: null, t: S.now, user: T.loginName(S), status: ok ? 'sent' : 'failed' }, m); s.mail.push(m); return m; }
  agent('sp_send_dbmail', function (S, a, line) {
    wr(S); offXp(S, 'Database Mail XPs', line); var p = arg(a, '@profile_name', 0), t = srv(S).t.mail, to = arg(a, '@recipients', 1), cc = arg(a, '@copy_recipients', 2), bcc = arg(a, '@blind_copy_recipients', 3), body = arg(a, '@body', 5, ''), q = arg(a, '@query', 10), m;
    if (p && !t['p:' + low(p)]) throw E(14607, 'Недопустимое имя профиля.', line, 'Профили: EXEC msdb.dbo.sysmail_help_profile_sp;'); if (!p && !first(mbox(S, 'u:'), function (x) { return x.def; })) throw E(14636, 'Глобальный профиль не настроен. Укажите имя профиля в параметре @profile_name.', line, 'Порядок настройки: sysmail_add_account_sp, sysmail_add_profile_sp, sysmail_add_profileaccount_sp.'); if (!to && !cc && !bcc) throw E(14624, 'Необходимо указать хотя бы один из следующих параметров: "@recipients, @copy_recipients, @blind_copy_recipients".', line);
    if (q) { var keep = S.out, cap = { results: [], messages: [], log: [] }, od = S.db; S.out = cap; S.tryDepth++; try { if (arg(a, '@execute_query_database')) S.db = dbByName(S, arg(a, '@execute_query_database'), line); T.runText(S, q); } finally { S.out = keep; S.tryDepth--; S.db = T.sysDb(S, od.name) || od; } body += '\r\n' + cap.results.map(function (r) { return r.columns.join('  ') + '\r\n' + r.rows.map(function (x) { return x.map(function (v) { return v === null ? 'NULL' : v; }).join('  '); }).join('\r\n'); }).join('\r\n\r\n'); }
    m = mailPut(S, { profile: p, to: to || null, cc: cc || null, bcc: bcc || null, subject: arg(a, '@subject', 4, 'Сообщение SQL Server'), body: body, format: up(arg(a, '@body_format', 6, 'TEXT')), imp: up(arg(a, '@importance', 7, 'NORMAL')), query: q || null, files: arg(a, '@file_attachments', 9, null) });
    say(S, 'Почта (идентификатор: ' + m.id + ') поставлена в очередь.'); giveOut(a, '@mailitem_id', undefined, m.id, TY.int()); if (m.status === 'failed') note(S, 'у профиля нет учётной записи с почтовым сервером, поэтому письмо не «отправлено» (sysmail_event_log).');
  }, ['DatabaseMailUserRole']);
  agent('sp_notify_operator', function (S, a, line) { wr(S); offXp(S, 'Database Mail XPs', line); var n = arg(a, '@name', 2), o = srv(S).t.opers[low(n)]; if (!o) throw E(14262, 'Указанное значение @name ("' + n + '") не существует.', line); mailPut(S, { profile: arg(a, '@profile_name', 0), to: o.email, subject: arg(a, '@subject', 3), body: arg(a, '@body', 4) }); });
  var MAILC = 'mailitem_id i, profile_id i, recipients m, copy_recipients m, blind_copy_recipients m, subject, body m, body_format, importance, file_attachments m, query m, send_request_date d, send_request_user, sent_account_id i, sent_status, sent_date d';
  [['sysmail_allitems', null], ['sysmail_sentitems', 'sent'], ['sysmail_faileditems', 'failed'], ['sysmail_unsentitems', 'unsent']].forEach(function (v) { M(v[0], MAILC, function (db, S) { return srv(S).mail.filter(function (m) { return !v[1] || m.status === v[1]; }).map(function (m) { return [m.id, m.prof, m.to, m.cc, m.bcc, m.subject, m.body, m.format, m.imp, m.files, m.query, m.t, m.user, m.status === 'sent' ? 1 : null, m.status, m.status === 'sent' ? m.t + 1000 : null]; }); }); });
  M('sysmail_event_log', 'log_id i, event_type, log_date d, description m, mailitem_id i', function (db, S) { return srv(S).mail.map(function (m, i) { return [i + 1, m.status === 'failed' ? 'error' : 'information', m.t, m.status === 'failed' ? 'Письмо не удалось отправить получателям из-за сбоя почтового сервера.' : 'Почта успешно отправлена.', m.id]; }); });
  M('sysmail_profile', 'profile_id i, name, description', function (db, S) { return mbox(S, 'p:').map(function (p) { return [p.id, p.name, p.desc]; }); }); M('sysmail_account', 'account_id i, name, email_address, display_name', function (db, S) { return mbox(S, 'a:').map(function (p) { return [p.id, p.name, p.email, p.display]; }); });

  /* ---------- Связанные серверы ----------
     Второго сервера нет. Работает связь с самим собой (источник данных — SQL-KURS, «.», localhost); до остальных «не дозвониться» */
  function isLocal(x) { return !x || /^(\.|\(local\)|localhost|127\.0\.0\.1|sql-kurs)(,\d+)?$/i.test(String(x).replace(/^(tcp|np|lpc):/i, '')); }
  proc('sp_addlinkedserver', function (S, a, line) {
    return inTx(S, function () { wr(S); needSrv(S, 'ALTER ANY LINKED SERVER', line); var n = arg(a, '@server', 0), t = srv(S).t.linked, pr = arg(a, '@srvproduct', 1, 'SQL Server'), pv = arg(a, '@provider', 2), src = arg(a, '@datasrc', 3); if (t[low(n)] || same(n, SRV)) throw E(15028, 'Сервер "' + n + '" уже существует.', line); if (same(pr, 'SQL Server') && (pv || src)) throw E(15428, 'Нельзя указывать поставщика или какие-либо свойства для продукта "' + pr + '".', line, 'Для своего источника пишут @srvproduct = N\'\', @provider = N\'MSOLEDBSQL\', @datasrc = N\'сервер\'.'); t[low(n)] = { name: n, id: keys(t).length + 1, product: pr, provider: pv || 'SQLNCLI', src: src || (same(pr, 'SQL Server') ? n : null), catalog: arg(a, '@catalog', 6, null), rpc: false, data: true, modified: S.now }; });
  });
  function linked(S, n, line) { var x = srv(S).t.linked[low(n)]; if (!x) throw E(7202, 'Не удалось найти сервер "' + n + '" в sys.servers. Убедитесь, что указано правильное имя сервера. При необходимости выполните хранимую процедуру sp_addlinkedserver, чтобы добавить сервер в sys.servers.', line); return x; }
  function reach(x, line) { if (!isLocal(x.src)) throw E(7303, 'Не удалось проинициализировать объект источника данных поставщика OLE DB "' + (x.provider === 'SQLNCLI' ? 'MSOLEDBSQL' : x.provider) + '" для связанного сервера "' + x.name + '".', line, 'Второго сервера в учебном курсе нет. Чтобы запросы через связанный сервер выполнялись, укажите в @datasrc этот же сервер: N\'' + SRV + '\'.'); return x; }
  proc('sp_dropserver', function (S, a, line) { return inTx(S, function () { wr(S); var n = arg(a, '@server', 0), t = srv(S).t, x = linked(S, n, line); if (!same(arg(a, '@droplogins', 1), 'droplogins') && vals(t.llogins).some(function (l) { return same(l.server, x.name); })) throw E(15190, 'Для сервера "' + n + '" еще существуют удаленные имена входа или имена входа связанных серверов.', line, 'EXEC sp_dropserver N\'' + n + '\', \'droplogins\';'); delete t.linked[low(n)]; keys(t.llogins).forEach(function (k) { if (same(t.llogins[k].server, n)) delete t.llogins[k]; }); }); });
  proc('sp_addlinkedsrvlogin', function (S, a, line) { return inTx(S, function () { wr(S); var x = linked(S, arg(a, '@rmtsrvname', 0), line), l = arg(a, '@locallogin', 2, null); srv(S).t.llogins[low(x.name + '|' + l)] = { server: x.name, local: l, self: !/^false$/i.test(arg(a, '@useself', 1, 'TRUE')), remote: arg(a, '@rmtuser', 3, null), modified: S.now }; }); });
  proc('sp_droplinkedsrvlogin', function (S, a, line) { return inTx(S, function () { wr(S); var x = linked(S, arg(a, '@rmtsrvname', 0), line); delete srv(S).t.llogins[low(x.name + '|' + arg(a, '@locallogin', 1, null))]; }); });
  proc('sp_serveroption', function (S, a, line) { return inTx(S, function () { wr(S); var x = linked(S, arg(a, '@server', 0), line), k = low(arg(a, '@optname', 1)), v = /^(true|on)$/i.test(arg(a, '@optvalue', 2)), o = {}; o[{ 'rpc out': 'rpc', rpc: 'rpcin', 'data access': 'data' }[k] || 'o_' + k] = v; srv(S).t.linked[low(x.name)] = withProps(x, o); }); });
  proc('sp_linkedservers', function (S) { out(S, 'SRV_NAME, SRV_PROVIDERNAME, SRV_PRODUCT, SRV_DATASOURCE, SRV_PROVIDERSTRING, SRV_LOCATION, SRV_CAT', [[SRV, 'SQLNCLI', 'SQL Server', SRV, null, null, null]].concat(vals(srv(S).t.linked).map(function (x) { return [x.name, x.provider, x.product, x.src, null, null, x.catalog]; }))); });
  proc('sp_helpserver', function (S) { out(S, 'name, network_name, status, id i', [[SRV, SRV, 'rpc,rpc out,use remote collation', 0]].concat(vals(srv(S).t.linked).map(function (x) { return [x.name, x.src, (x.rpc ? 'rpc out,' : '') + (x.data ? 'data access,' : '') + 'use remote collation', x.id]; }))); });
  proc('sp_testlinkedserver', function (S, a, line) { reach(linked(S, arg(a, '@servername', 0), line), line); });
  V('servers', 'server_id i, name, product, provider, data_source m, catalog, connect_timeout i, query_timeout i, is_linked b, is_remote_login_enabled b, is_rpc_out_enabled b, is_data_access_enabled b, modify_date d', function (db, S) { return [[0, SRV, 'SQL Server', 'SQLNCLI', SRV, null, 0, 0, 0, 1, 1, 0, MADE]].concat(vals(srv(S).t.linked).map(function (x) { return [x.id, x.name, x.product, x.provider, x.src, x.catalog, 0, 0, 1, yes(x.rpcin), yes(x.rpc), yes(x.data), x.modified]; })); });
  V('linked_logins', 'server_id i, local_principal_id i, uses_self_credential b, remote_name, modify_date d', function (db, S) { return vals(srv(S).t.llogins).map(function (l) { return [linked(S, l.server).id, l.local ? (findLogin(S, l.local) || {}).id : 0, yes(l.self), l.remote, l.modified]; }); });
  T.linkedServer = function (S, parts, line) { if (parts.length !== 4 || same(parts[0], SRV)) return parts.length === 4; var x = S.server && S.server.t.linked[low(parts[0])]; if (!x) return false; reach(x, line); if (!x.data) throw E(7411, 'Сервер "' + x.name + '" не настроен для DATA ACCESS.', line, 'EXEC sp_serveroption N\'' + x.name + '\', \'data access\', \'true\';'); return true; };
  RUN.execstr = (function (base) { return function (st, S) { if (!st.at) return base(st, S); var x = reach(linked(S, st.at, st.line), st.line), r = T.evalIn(S, st.expr), od = S.db; if (!x.rpc) throw E(7411, 'Сервер "' + x.name + '" не настроен для RPC.', st.line, 'EXEC sp_serveroption N\'' + x.name + '\', \'rpc out\', \'true\';'); if (x.catalog) S.db = dbByName(S, x.catalog, st.line); else S.db = T.sysDb(S, 'master'); try { T.runText(S, r.value); } finally { S.db = T.sysDb(S, od.name) || od; } }; })(RUN.execstr);
  // OPENQUERY(сервер, 'запрос') и OPENROWSET(BULK 'файл', …)
  P.parseTablePrimary = (function (base) { return function () {
    var t = this.peek(), n; if (t.type !== 'id' || t.quoted || !this.isOp('(', 1) || !/^(OPENQUERY|OPENROWSET|OPENDATASOURCE)$/i.test(t.value)) return base.call(this); this.i += 2; n = { type: 'tvf', name: up(t.value), parts: [up(t.value)], args: [], line: t.line };
    if (n.name === 'OPENQUERY') { n.server = this.name(); this.expectOp(','); var q = this.next(); if (q.type !== 'str') { var e = this.fail(q); e.hintText = 'Второй аргумент OPENQUERY — текст запроса в апострофах, не переменная.'; throw e; } n.query = q.value; }
    else if (n.name === 'OPENROWSET' && this.acceptKw('BULK')) { n.file = this.next().value; n.opts = { list: [] }; if (this.acceptOp(',')) n.opts = options(this); if (this.isOp(')') && this.isKw('WITH', 1)) { this.i += 2; n.schema = []; this.expectOp('('); do { n.schema.push({ name: this.name(), dtype: this.parseTypeRef(true) }); if (this.acceptKw('COLLATE')) this.name(); if (this.peek().type === 'num') this.i++; } while (this.acceptOp(',')); this.expectOp(')'); n.alias = this.parseAlias() || n.name; return n; } }
    else { n.adhoc = true; this.i--; this.skipParens(); n.alias = this.parseAlias() || n.name; return n; }
    this.expectOp(')'); n.alias = this.parseAlias() || n.name; if (this.isOp('(')) n.cols = this.parseNameList(); return n;
  }; })(P.parseTablePrimary);
  T.userTvf = (function (base) { return function (node, args, alias, S) {
    if (node.name === 'OPENQUERY' && node.query !== undefined) {
      var x = reach(linked(S, node.server, node.line), node.line), bs = T.parseBatches(node.query), st = bs[0] && bs[0].stmts[0], od = S.db, db = x.catalog ? dbByName(S, x.catalog, node.line) : T.sysDb(S, 'master'), p; if (bs[0] && bs[0].error) throw bs[0].error; if (!st || st.type !== 'select') throw E(7357, 'Не удается обработать объект "' + node.query + '". Поставщик OLE DB "MSOLEDBSQL" для связанного сервера "' + x.name + '" указывает, что либо объект не имеет столбцов, либо текущий пользователь не имеет разрешений на доступ к этому объекту.', node.line, 'OPENQUERY ждёт запрос SELECT. Команды без результата выполняют так: EXEC (N\'…\') AT ' + x.name + ';');
      S.db = db; try { p = X.compileQuery(st.query, new X.Env(null, S), null, {}); } finally { S.db = od; } return { cols: p.cols.map(function (c, i) { return X.mkCol(node.cols ? node.cols[i] : c.name, c.type, alias); }), run: function () { var o = S.db; S.db = db; try { return p.run(ROOT); } finally { S.db = o; } } };
    }
    if (node.adhoc) { offXp(S, 'Ad Hoc Distributed Queries', node.line); throw E(7303, 'Не удалось проинициализировать объект источника данных поставщика OLE DB для связанного сервера "(null)".', node.line, 'Разовое подключение к другому серверу или файлу Excel на учебном сервере недоступно: подключаться не к чему.'); }
    if (node.file !== undefined) return bulkSource(node, alias, S); return base(node, args, alias, S);
  }; })(T.userTvf);

  /* ---------- Файлы на виртуальном диске и BULK INSERT ---------- */
  var FILES = {
    'c:\\data\\clients_new.csv': ['C:\\Data\\clients_new.csv', 'ClientID;LastName;FirstName;MiddleName;Gender;BirthDate;City;Phone;Email;ClientType;RegistrationDate;BranchID\r\n301;Токтогулов;Азамат;Бакытович;М;1990-04-12;Бишкек;+996555100301;a.toktogulov@mail.kg;Физлицо;2026-10-26;1\r\n302;Сидорова;Елена;Петровна;Ж;1985-11-03;Ош;+996770100302;;Физлицо;2026-10-26;4\r\n303;Абдраева;Нургуль;;Ж;1997-07-21;Каракол;+996700100303;nurgul@mail.kg;ИП;2026-10-27;5\r\n304;Ким;Сергей;Львович;М;1978-01-30;Бишкек;;kim.s@mail.kg;Физлицо;2026-10-27;2\r\n305;Осмонов;Тимур;Эркинович;М;2001-09-09;Токмок;+996555100305;;Физлицо;2026-10-28;3\r\n306;Жумабаева;Айгерим;Маратовна;Ж;1993-02-14;Нарын;+996770100306;aigerim@mail.kg;ИП;2026-10-28;6\r\n'],
    'c:\\data\\rates.csv': ['C:\\Data\\rates.csv', 'RateDate,Currency,Rate\r\n2026-10-31,USD,87.0500\r\n2026-10-31,EUR,97.9100\r\n2026-10-31,RUB,1.0990\r\n2026-11-01,USD,87.1200\r\n2026-11-01,EUR,98.0300\r\n2026-11-01,RUB,1.1015\r\n'],
    'c:\\data\\payments.csv': ['C:\\Data\\payments.csv', 'PaymentID;AccountID;PayDate;Amount;Note\r\n1;1001;2026-10-28;1500.00;"Коммунальные; октябрь"\r\n2;1002;2026-10-28;320.50;Связь\r\n3;1003;2026-10-28;сто;Ошибка в сумме\r\n4;1001;2026-10-29;7800.00;Перевод\r\n5;1004;2026-10-29;45.90;\r\n6;1002;2026-13-40;600.00;Ошибка в дате\r\n7;1005;2026-10-30;12000.00;"Аренда ""Центр"""\r\n'],
    'c:\\data\\cities.txt': ['C:\\Data\\cities.txt', '1\tБишкек\tг. Бишкек\r\n2\tОш\tг. Ош\r\n3\tТокмок\tЧуйская\r\n4\tКаракол\tИссык-Кульская\r\n5\tНарын\tНарынская\r\n6\tТалас\tТаласская\r\n7\tДжалал-Абад\tДжалал-Абадская\r\n8\tБаткен\tБаткенская\r\n']
  };
  T.diskFiles = function () { return vals(FILES).map(function (f) { return { path: f[0], text: f[1] }; }); };
  function fileText(S, path, line) { var k = low(path), d = S.server && S.server.disk[k]; if (d && d.text !== undefined) return d.text; if (FILES[k]) return FILES[k][1]; if (d) throw E(4861, 'Невозможно выполнить массовую загрузку, так как не удалось открыть файл "' + path + '". Код ошибки операционной системы 32(Файл не является текстовым.).', line); throw E(4860, 'Невозможно выполнить массовую загрузку. Файл "' + path + '" не существует, или у вас нет прав на доступ к файлу.', line, 'На диске учебного сервера есть: ' + vals(FILES).map(function (f) { return f[0]; }).join(', ') + '.'); }
  function term(s, d) { if (s === undefined) return d; s = String(s); if (/^0x/i.test(s)) return s.slice(2).replace(/../g, function (h) { return String.fromCharCode(parseInt(h, 16)); }); return s.replace(/\\t/g, '\t').replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\0/g, '\0'); }
  function readRows(text, ft, rt, csv, q) { // записи файла: [[поле, …], …]
    if (/^\n|\r\n$/.test(rt) || rt === '\n') { text = text.replace(/\r\n/g, '\n'); rt = '\n'; } if (text.slice(-rt.length) === rt) text = text.slice(0, -rt.length); if (!csv) return text.split(rt).map(function (r) { return r.split(ft); });
    var rows = [], row = [], cur = '', i = 0, inq = false, n = text.length; while (i < n) { if (inq) { if (text[i] === q) { if (text[i + 1] === q) { cur += q; i += 2; } else { inq = false; i++; } } else cur += text[i++]; } else if (text[i] === q && cur === '') { inq = true; i++; } else if (text.substr(i, ft.length) === ft) { row.push(cur); cur = ''; i += ft.length; } else if (text.substr(i, rt.length) === rt) { row.push(cur); rows.push(row); row = []; cur = ''; i += rt.length; } else cur += text[i++]; } row.push(cur); rows.push(row); return rows;
  }
  T.addStatement('BULK', function (t) { this.i++; this.expectKw('INSERT'); var n = { type: 'bulkinsert', table: this.parseObjectName(), line: t.line }; this.expectKw('FROM'); n.file = value(this); n.opts = { list: [], get: function () { return null; } }; if (this.acceptKw('WITH')) n.opts = options(this, true); return n; });
  function bulkOpts(S, o, csv) { var g = function (k) { var x = o.get(k); return x && x.v ? ev(S, x.v) : undefined; }; return { ft: term(g('FIELDTERMINATOR'), csv ? ',' : '\t'), rt: term(g('ROWTERMINATOR'), '\n'), q: g('FIELDQUOTE') || '"', first: g('FIRSTROW') || 1, last: g('LASTROW') || 0, max: g('MAXERRORS') === undefined ? 10 : g('MAXERRORS') }; }
  RUN.bulkinsert = function (st, S) {
    var o = st.opts, csv = o.get('FORMAT') && /^CSV$/i.test(ev(S, o.get('FORMAT').v)), b = bulkOpts(S, o, csv), path = String(ev(S, st.file)), text, rows, ob, t, idx, good = [], bad = 0, line = st.line, keepId = !!o.get('KEEPIDENTITY'), idc = -1, nuls = !!o.get('KEEPNULLS'), T0 = TY.str(-1, true);
    if (S.actx && !token(S, S.db).sys && !srvCan(S, token(S, S.db).login, ['ADMINISTER BULK OPERATIONS'])) throw E(4834, 'У вас нет разрешения на использование инструкции массовой загрузки.', line, 'Нужна роль сервера bulkadmin и право INSERT на таблицу.'); if (o.get('FORMATFILE')) throw E(4861, 'Файлы форматирования на учебном сервере не читаются.', line, 'Укажите FIELDTERMINATOR и ROWTERMINATOR.');
    ob = T.findSource({ name: st.table.name, parts: st.table.parts, line: line, noperm: true }, S); if (!ob.table || ob.kind === 'sys') throw E(4883, 'Массовая загрузка возможна только в таблицу.', line); t = ob.table; text = fileText(S, path, line); idx = []; t.columns.forEach(function (c, i) { if (c.ident) idc = i; if (!c.comp && !c.rowver && !c.gen) idx.push(i); });
    rows = readRows(text, b.ft, b.rt, csv, b.q); rows.forEach(function (r, n) {
      var no = n + 1; if (no < b.first || (b.last && no > b.last)) return; if (r.length === 1 && r[0] === '' && idx.length > 1) return;
      try {
        if (r.length < idx.length) { if (r.length === 1 && idx.length > 1) throw E(4866, 'Сбой массовой загрузки. Длина столбца в файле данных слишком велика для строки ' + no + ', столбца 1. Убедитесь, что признак конца поля и признак конца строки заданы правильно.', line, 'Поля в файле не разделились. Первая строка файла: ' + rows[0].join('').slice(0, 60) + '… Разделитель указывают так: FIELDTERMINATOR = \';\'.'); throw E(4832, 'Массовая загрузка: обнаружен непредвиденный конец файла в файле данных.', line, 'В строке ' + no + ' полей ' + r.length + ', а в таблице столбцов ' + idx.length + '.'); }
        if (r.length > idx.length) r = r.slice(0, idx.length - 1).concat(r.slice(idx.length - 1).join(b.ft)); good.push(idx.map(function (i, k) { var c = t.columns[i], v = r[k]; if (v === '') return c.def && !nuls ? T.defaultOf(S, t, i) : null; try { return T.storeValue(S, v, T0, t, i, ob, line); } catch (e) { throw E(e.number === 2628 ? 4863 : 4864, 'Ошибка преобразования данных массовой загрузки (' + (e.number === 2628 ? 'усечение' : 'несоответствие типов или недопустимый символ для указанной кодовой страницы') + ') для строки ' + no + ', столбца ' + (k + 1) + ' (' + c.name + ').', line, 'В файле: «' + v.slice(0, 40) + '», а столбец ' + c.name + ' имеет тип ' + T.declText(c) + '.' + (no === 1 && b.first === 1 ? ' Похоже, первая строка — заголовок: добавьте FIRSTROW = 2.' : '')); } }));
      } catch (e) { if (!e.soft || S.tryDepth || e.number === 4866 || e.number === 4832) throw e; bad++; T.reportError(S, e, line); if (bad > b.max) throw E(4865, 'Невозможно выполнить массовую загрузку, так как превышено максимальное количество ошибок (' + b.max + ').', line, 'В файле есть строки, которые не подходят к столбцам таблицы. Номера строк — в предыдущих сообщениях. Пропустить несколько таких строк: WITH (…, MAXERRORS = 10).'); }
    });
    T.atomic(S, function () {
      var cols = idx, data = good, S0 = S.settings, was, n; if (idc >= 0 && !keepId) { cols = idx.filter(function (i) { return i !== idc; }); data = good.map(function (r) { return r.filter(function (v, k) { return idx[k] !== idc; }); }); }
      if (idc >= 0 && keepId) { S.settings = copy(S0); S.settings.identityInsert = ob.kind + ':' + ob.key; }
      try {
        if (ob.kind === 'base') { T.checkPerm(S, 'INSERT', ob, line); T.needWrite(S, ob); was = ob.db.tables[ob.key]; ob.table = was; if (!o.get('CHECK_CONSTRAINTS') && ((was.checks || []).length || (was.fks || []).length)) T.setTable(S, ob, withProps(was, { checks: (was.checks || []).map(function (c) { return withProps(c, { disabled: true }); }), fks: (was.fks || []).map(function (c) { return withProps(c, { disabled: true }); }) })); else was = null; }
        T.insertRows(S, ob, cols.map(function (i) { return t.columns[i].name; }), data, cols.map(function (i) { return t.columns[i].type; }), line); n = data.length;
        if (was) { ob.table = ob.db.tables[ob.key]; T.setTable(S, ob, withProps(ob.table, { checks: (was.checks || []).map(function (c) { return n ? withProps(c, { untrusted: true }) : c; }), fks: (was.fks || []).map(function (c) { return n ? withProps(c, { untrusted: true }) : c; }) })); }
      } finally { S.settings = S0; }
      T.rowsMsg(S, n); if (/[А-Яа-я]/.test(text) && !o.get('CODEPAGE') && !S.noteCp) { S.noteCp = true; note(S, 'файл в кодировке UTF-8. На настоящем сервере укажите CODEPAGE = \'65001\', иначе русские буквы испортятся.'); }
    });
  };
  function bulkSource(node, alias, S) {
    var o = node.opts, g = o.get || function () { return null; }, path = String(node.file), text, csv; if (S.actx && !token(S, S.db).sys && !srvCan(S, token(S, S.db).login, ['ADMINISTER BULK OPERATIONS'])) throw E(4834, 'У вас нет разрешения на использование инструкции массовой загрузки.', node.line);
    text = fileText(S, path, node.line); if (g('SINGLE_CLOB') || g('SINGLE_NCLOB') || g('SINGLE_BLOB')) return { cols: [X.mkCol(node.cols ? node.cols[0] : 'BulkColumn', TY.str(-1, true), alias)], run: function () { return [[text]]; } };
    csv = g('FORMAT') && /^CSV$/i.test(g('FORMAT').v.v); if (!node.schema) throw E(4861, 'Для чтения файла строками нужно описание столбцов.', node.line, 'Целиком: OPENROWSET(BULK N\'' + path + '\', SINGLE_CLOB) AS f; таблицей: OPENROWSET(BULK N\'' + path + '\', FORMAT = \'CSV\', FIRSTROW = 2) WITH (столбец тип, …) AS f.');
    var b = bulkOpts(S, o, csv), cols = node.schema.map(function (c) { return { name: c.name, type: T.resolveType(c.dtype, S, node.line).type }; });
    return { cols: cols.map(function (c) { return X.mkCol(c.name, c.type, alias); }), run: function () { return readRows(text, b.ft, b.rt, csv, b.q).slice(b.first - 1, b.last || undefined).map(function (r, n) { return cols.map(function (c, i) { var v = r[i]; if (v === undefined || v === '') return null; try { return convert(v, TY.str(-1, true), c.type, { settings: S.settings }); } catch (e) { throw E(4864, 'Ошибка преобразования данных массовой загрузки (несоответствие типов или недопустимый символ для указанной кодовой страницы) для строки ' + (n + b.first) + ', столбца ' + (i + 1) + ' (' + c.name + ').', node.line, 'В файле: «' + v.slice(0, 40) + '».'); } }); }); } };
  }
  function diskList(S) { return vals(FILES).map(function (f) { return { path: f[0], size: f[1].length * 2 - f[1].replace(/[^\x00-\x7f]/g, '').length }; }).concat(vals(srv(S).disk).filter(function (d) { return !FILES[low(d.path)]; }).map(function (d) { return { path: d.path, size: d.text !== undefined ? d.text.length : d.media ? d.media.sets.reduce(function (m, b) { return m + csize(b); }, 0) : 1024 }; }), dbList(S).reduce(function (l, d) { return l.concat(files(d.db).map(function (f) { return { path: f.path, size: f.size * 1048576 }; })); }, [])); }
  proc('xp_fileexist', function (S, a) { var p = low(arg(a, '@filename', 0)), l = diskList(S), f = yes(l.some(function (x) { return low(x.path) === p; })), x = a[1]; if (x && x.out && x.back) { x.back({ value: f, type: TY.int() }); return; } out(S, 'File~Exists i, File~is~a~Directory i, Parent~Directory~Exists i', [[f, yes(l.some(function (y) { return low(y.path).indexOf(p.replace(/\\?$/, '\\')) === 0; })), 1]]); });
  proc('xp_dirtree', function (S, a) { var d = low(arg(a, '@directory', 0)).replace(/\\?$/, '\\'), wf = arg(a, '@file', 2, 0), seen = {}, o = []; diskList(S).forEach(function (x) { if (low(x.path).indexOf(d) !== 0) return; var r = x.path.slice(d.length).split('\\'); if (r.length > 1 ? seen[r[0]] : false) return; seen[r[0]] = 1; if (r.length > 1) o.push([r[0], 1, 0]); else if (wf) o.push([r[0], 1, 1]); }); if (wf) out(S, 'subdirectory, depth i, file i', o); else out(S, 'subdirectory, depth i', o.map(function (r) { return r.slice(0, 2); })); });
  T.SYSTVF['sys.dm_os_enumerate_filesystem'] = { cols: 'full_filesystem_path m, parent_directory m, file_or_directory_name, level i, is_directory b, size_in_bytes g', rows: function (a, db, S) { var d = low(a[0]).replace(/\\?$/, '\\'), re = T.likeToRegex(low(a[1] || '*').replace(/%/g, '').replace(/\*/g, '%').replace(/\?/g, '_')); return diskList(S).filter(function (x) { var n = x.path.split('\\').pop(); return low(x.path).indexOf(d) === 0 && re.test(low(n)); }).map(function (x) { var n = x.path.split('\\').pop(); return [x.path, x.path.slice(0, -n.length), n, 0, 0, x.size]; }); } };
  T.SYSTVF['sys.dm_os_file_exists'] = { cols: 'file_exists i, file_is_a_directory i, parent_directory_exists i', rows: function (a, db, S) { return [[yes(diskList(S).some(function (x) { return low(x.path) === low(a[0]); })), 0, 1]]; } };
  // xp_cmdshell: bcp … out | queryout | in и dir — остальные программы не запускаются
  proc('xp_cmdshell', function (S, a, line) {
    offXp(S, 'xp_cmdshell', line); if (S.actx && !token(S, S.db).sys) throw denied('EXECUTE', 'xp_cmdshell', { name: 'mssqlsystemresource' }, 'sys', line); wr(S); var c = String(arg(a, '@command_string', 0, '')), w = [], ex = {}, l = [], i, sql, res, text, rows, path, k; c.replace(/"([^"]*)"|(\S+)/g, function (m, q, x) { w.push(q !== undefined ? q : x); return ''; });
    if (/^bcp(\.exe)?$/i.test(w[0])) {
      for (i = 4; i < w.length; i++) { k = /^-([a-zA-Z])(.*)$/.exec(w[i]); if (k) ex[k[1]] = k[2] || (/[tSUPdrFLeCbam]/.test(k[1]) && w[i + 1] && !/^-/.test(w[i + 1]) ? w[++i] : true); } path = w[3]; ex.t = term(typeof ex.t === 'string' ? ex.t : '\\t'); ex.r = term(typeof ex.r === 'string' ? ex.r : '\\n');
      if (/^(out|queryout)$/i.test(w[2])) { sql = /^queryout$/i.test(w[2]) ? w[1] : 'SELECT * FROM ' + w[1]; res = capText(S, sql, typeof ex.d === 'string' ? ex.d : null); if (!dirOk(path)) throw E(22053, 'Ошибка bcp: не удается открыть файл данных узла BCP.', line); text = res.rows.map(function (r) { return r.map(function (v) { return v === null ? '' : v; }).join(ex.t); }).join(ex.r === '\n' ? '\r\n' : ex.r) + (ex.r === '\n' ? '\r\n' : ex.r); srv(S).disk[low(path)] = { path: path, text: text }; rows = res.rows.length; }
      else if (/^in$/i.test(w[2])) { var opt0 = [['FIELDTERMINATOR', ex.t], ['ROWTERMINATOR', ex.r], ['FIRSTROW', +ex.F || 1], ['CODEPAGE', '65001']].map(function (x) { return { k: x[0], v: { v: x[1], type: 'str' } }; }), msg = S.out, cap = { results: [], messages: [], log: [] }, parts = w[1].replace(/[\[\]]/g, '').split('.'); if (ex.E) opt0.push({ k: 'KEEPIDENTITY' }); if (ex.k) opt0.push({ k: 'KEEPNULLS' }); S.out = cap; try { RUN.bulkinsert({ table: { name: parts[parts.length - 1], parts: parts }, file: { v: path, type: 'str' }, line: line, opts: { get: function (n) { return first(opt0, function (x) { return x.k === n; }); } } }, S); } finally { S.out = msg; } rows = S.rowcount; }
      else throw E(22053, 'Использование: bcp {dbtable | query} {in | out | queryout | format} файл_данных [-c] [-t признак_конца_поля] [-T] [-S сервер]', line);
      l = [null, 'Начато копирование...', null, 'Скопировано строк: ' + rows + '.', 'Размер сетевого пакета (байт): 4096', 'Общее время (мс)     : 16     Среднее : (' + (rows * 62.5).toFixed(2) + ' строк в секунду.)', null];
    } else if (/^dir$/i.test(w[0])) { path = low(w[1] || 'C:\\').replace(/\*.*$/, '').replace(/\\?$/, '\\'); l = [' Том в устройстве ' + up(path[0]) + ' имеет метку Data', '', ' Содержимое папки ' + (w[1] || 'C:\\'), ''].concat(diskList(S).filter(function (x) { return low(x.path).indexOf(path) === 0; }).map(function (x) { return T.fmtDateTime(S.now).slice(0, 16) + pad(x.size, 18, ' ') + ' ' + x.path.slice(path.length); }), [null]); if (l.length < 6) l = ['Файл не найден', null]; }
    else if (/^whoami$/i.test(w[0])) l = ['nt service\\mssqlserver', null]; else if (/^echo$/i.test(w[0])) l = [c.slice(5), null]; else if (/^type$/i.test(w[0])) { try { l = fileText(S, w[1] || '', line).split(/\r?\n/); } catch (e) { l = ['Не удается найти указанный файл.', null]; } } else l = ['"' + (w[0] || '') + '" на учебном сервере не запускается. Работают: bcp, dir, type, whoami, echo.', null];
    if (!a.some(function (x) { return low(x.value) === 'no_output'; })) out(S, 'output m', l.map(function (x) { return [x]; }));
  });
  function capText(S, sql, dbn) { var o = S.out, cap = { results: [], messages: [], log: [] }, od = S.db; S.out = cap; S.tryDepth++; try { if (dbn) S.db = dbByName(S, dbn); T.runText(S, sql); } finally { S.out = o; S.tryDepth--; S.db = T.sysDb(S, od.name) || od; } return cap.results[cap.results.length - 1] || { rows: [] }; }

  /* ---------- Сообщения пользователя (sys.messages) и блокировки приложений ---------- */
  function msgs(S) { return S.userMessages || (S.userMessages = {}); }
  proc('sp_addmessage', function (S, a, line) { wr(S); var n = arg(a, '@msgnum', 0), sv = arg(a, '@severity', 1), tx = arg(a, '@msgtext', 2), m = msgs(S); if (n <= 50000) throw E(15040, 'Определяемые пользователем сообщения об ошибках должны иметь идентификатор больше 50000.', line); if (m[n] && !same(arg(a, '@replace', 5), 'replace')) throw E(15043, 'Чтобы переписать существующее сообщение, необходимо указать "REPLACE".', line); m[n] = tx; (S.userSeverity = S.userSeverity || {})[n] = sv; });
  proc('sp_dropmessage', function (S, a, line) { wr(S); var n = arg(a, '@msgnum', 0); if (!msgs(S)[n]) throw E(15179, 'Сообщение номер ' + n + ' не существует.', line); delete msgs(S)[n]; }); proc('sp_altermessage', function () { });
  V('messages', 'message_id i, language_id s, severity t, is_event_logged b, text m', function (db, S) { return [[229, 14, 'Запрещено разрешение "%ls" на объект "%.*ls" базы данных "%.*ls", схемы "%.*ls".'], [547, 16, 'Конфликт инструкции %ls с ограничением %ls "%.*ls". Конфликт произошел в базе данных "%.*ls", таблица "%.*ls"%ls%.*ls%ls.'], [1205, 13, 'Транзакция (идентификатор процесса %d) вызвала взаимоблокировку ресурсов %.*ls с другим процессом и стала жертвой взаимоблокировки. Запустите транзакцию повторно.'], [2627, 14, 'Нарушение ограничения %ls "%.*ls". Не удается вставить повторяющийся ключ в объект "%.*ls". Повторяющееся значение ключа: %ls.'], [8134, 16, 'Обнаружена ошибка: деление на ноль.'], [9002, 17, 'Журнал транзакций для базы данных "%ls" заполнен. Причина: "%ls".'], [18456, 14, 'Ошибка входа пользователя "%.*ls".%.*ls%.*ls']].map(function (x) { return [x[0], 1049, x[1], x[0] === 1205 || x[0] === 9002 || x[0] === 18456 ? 1 : 0, x[2]]; }).concat(keys(S.userMessages).map(function (n) { return [+n, 1049, S.userSeverity[n], 0, S.userMessages[n]]; })); });
  if (!T.SYSPROCS.sp_getapplock) { proc('sp_getapplock', function (S, a, line) { if (!S.tran.count && !same(arg(a, '@LockOwner', 2), 'Session')) throw E(1223, 'Не удалось освободить блокировку приложения: сеанс не находится в транзакции.', line, 'Откройте транзакцию или укажите @LockOwner = \'Session\'.'); return 0; }); proc('sp_releaseapplock', function () { return 0; }); }

  /* ---------- Always On, доставка журналов, репликация, Resource Governor: только запись настроек ---------- */
  function onlyConfig(S, what) { note(S, what + ' — записана только настройка: учебный сервер один, второго сервера нет.'); }
  function replicas(p) { var l = []; do { var t = p.next(); if (t.type !== 'str') throw p.fail(t); var r = { name: t.value }; p.expectKw('WITH'); r.o = options(p, true); l.push(r); } while (p.isOp(',') && p.peek(1).type === 'str' && p.acceptOp(',')); return l; }
  function mkReplica(g, r, S) { var v = function (k, d) { var x = r.o.val(k); return x === undefined ? d : up(x); }; return { name: r.name, id: guid('replica:' + g + r.name), url: r.o.val('ENDPOINT_URL', null), mode: v('AVAILABILITY_MODE', 'ASYNCHRONOUS_COMMIT'), fail: v('FAILOVER_MODE', 'MANUAL'), seed: v('SEEDING_MODE', 'MANUAL'), prio: r.o.val('BACKUP_PRIORITY', 50), read: r.o.get('SECONDARY_ROLE') && /READ_ONLY|\bALL\b/i.test((r.o.get('SECONDARY_ROLE').toks || []).map(function (t) { return t.value; }).join(' ')) ? 'READ_ONLY' : 'NO', created: S.now }; }
  function agDb(S, n, line) { var d = T.sysDb(S, n); if (!d) throw E(911, 'База данных "' + n + '" не существует. Убедитесь, что имя указано правильно.', line); if (recovery(d) !== 'FULL') throw E(1465, 'База данных "' + n + '" не находится в режиме модели полного восстановления. Модель полного восстановления необходима, чтобы база данных могла участвовать в зеркальном отображении базы данных или в группе доступности.', line, 'ALTER DATABASE ' + n + ' SET RECOVERY FULL; и сделайте полную копию.'); if (!jr(S, d).full) throw E(1475, 'База данных "' + n + '" может содержать изменения, для которых не создана резервная копия. Создайте полную резервную копию и резервную копию журнала.', line, 'Перед добавлением в группу доступности нужна полная копия: BACKUP DATABASE ' + n + ' TO DISK = …;'); return d.name; }
  ddl('AVAILABILITY', {
    create: function () { this.expectKw('GROUP'); var n = { name: this.name(), dbs: [], reps: [] }; if (this.acceptKw('WITH')) n.opts = options(this, true); this.expectKw('FOR'); if (this.acceptKw('DATABASE')) do { n.dbs.push(this.name()); } while (this.acceptOp(',')); this.expectWord('REPLICA'); this.expectKw('ON'); n.reps = replicas(this); if (this.acceptOp(',') || this.isWord('LISTENER')) { this.expectWord('LISTENER'); n.listener = this.next().value; if (this.isOp('(')) this.skipParens(); } return n; },
    alter: function () { this.expectKw('GROUP'); var n = { name: this.name() }, w = this.word(); n.act = w; if (w === 'ADD' || w === 'REMOVE' || w === 'MODIFY') { n.what = this.word(); if (n.what === 'REPLICA') { this.expectKw('ON'); if (w === 'REMOVE') n.rep = this.next().value; else n.reps = replicas(this); } else if (n.what === 'LISTENER') { n.listener = this.next().value; if (this.isOp('(')) this.skipParens(); } else n.dbs = [this.name()]; while (n.dbs && this.acceptOp(',')) n.dbs.push(this.name()); } else rest(this); return n; }, drop: function () { this.expectKw('GROUP'); return { name: this.name() }; }
  }, {
    create: function (st, S) { wr(S); needSrv(S, 'CREATE AVAILABILITY GROUP', st.line); var t = srv(S).t.ags; if (t[low(st.name)]) throw E(41042, 'Группа доступности "' + st.name + '" уже существует.', st.line); srv(S).hadr = true; t[low(st.name)] = { name: st.name, id: guid('ag:' + st.name), dbs: st.dbs.map(function (n) { return agDb(S, n, st.line); }), replicas: st.reps.map(function (r) { return mkReplica(st.name, r, S); }), listener: st.listener || null, created: S.now, pref: st.opts ? up(st.opts.val('AUTOMATED_BACKUP_PREFERENCE', 'SECONDARY')) : 'SECONDARY' }; onlyConfig(S, 'группа доступности ' + st.name); },
    alter: function (st, S) { wr(S); var t = srv(S).t.ags, g = t[low(st.name)], o = {}; if (!g) throw E(15151, 'Не удалось изменить группа доступности "' + st.name + '", так как она не существует, либо отсутствует разрешение.', st.line); if (st.dbs) o.dbs = st.act === 'ADD' ? g.dbs.concat(st.dbs.map(function (n) { return agDb(S, n, st.line); })) : g.dbs.filter(function (n) { return !has(st.dbs, n); }); if (st.reps) o.replicas = g.replicas.filter(function (r) { return !has(st.reps, r.name); }).concat(st.reps.map(function (r) { return mkReplica(g.name, r, S); })); if (st.rep) o.replicas = g.replicas.filter(function (r) { return !same(r.name, st.rep); }); if (st.listener) o.listener = st.act === 'REMOVE' ? null : st.listener; if (/FAILOVER/.test(st.act)) throw E(41142, 'Реплика доступности для группы доступности "' + g.name + '" на этом экземпляре SQL Server не может стать первичной репликой. Одна или несколько баз данных не синхронизированы.', st.line, 'Переключаться не на что: на учебном сервере нет второй реплики.'); t[low(st.name)] = withProps(g, o); },
    drop: function (st, S) { wr(S); var t = srv(S).t.ags; if (!t[low(st.name)]) throw E(15151, 'Не удалось удалить группа доступности "' + st.name + '", так как она не существует, либо отсутствует разрешение.', st.line); delete t[low(st.name)]; }
  });
  function ags(S) { return vals(srv(S).t.ags); }
  function primary(g) { return first(g.replicas, function (r) { return same(r.name, SRV); }) || g.replicas[0]; }
  V('availability_groups', 'group_id, name, failure_condition_level i, health_check_timeout i, automated_backup_preference_desc, db_failover b, is_distributed b, cluster_type_desc', function (db, S) { return ags(S).map(function (g) { return [g.id, g.name, 3, 30000, g.pref, 1, 0, 'WSFC']; }); });
  V('availability_replicas', 'replica_id, group_id, replica_server_name, endpoint_url, availability_mode t, availability_mode_desc, failover_mode t, failover_mode_desc, session_timeout i, secondary_role_allow_connections_desc, create_date d, backup_priority i, seeding_mode_desc', function (db, S) { var o = []; ags(S).forEach(function (g) { g.replicas.forEach(function (r) { o.push([r.id, g.id, r.name, r.url, r.mode === 'SYNCHRONOUS_COMMIT' ? 1 : 0, r.mode, r.fail === 'AUTOMATIC' ? 0 : 1, r.fail, 10, r.read, r.created, r.prio, r.seed]); }); }); return o; });
  V('availability_databases_cluster', 'group_id, group_database_id, database_name', function (db, S) { var o = []; ags(S).forEach(function (g) { g.dbs.forEach(function (n) { o.push([g.id, guid('agdb:' + g.name + n), n]); }); }); return o; });
  V('availability_group_listeners', 'group_id, listener_id, dns_name, port i', function (db, S) { return ags(S).filter(function (g) { return g.listener; }).map(function (g) { return [g.id, guid('lsn:' + g.name), g.listener, 1433]; }); });
  V('dm_hadr_availability_group_states', 'group_id, primary_replica, primary_recovery_health_desc, secondary_recovery_health_desc, synchronization_health t, synchronization_health_desc', function (db, S) { return ags(S).map(function (g) { var one = g.replicas.length < 2; return [g.id, primary(g).name, 'ONLINE', null, one ? 2 : 0, one ? 'HEALTHY' : 'NOT_HEALTHY']; }); });
  V('dm_hadr_availability_replica_states', 'replica_id, group_id, is_local b, role t, role_desc, operational_state_desc, connected_state t, connected_state_desc, recovery_health_desc, synchronization_health t, synchronization_health_desc, last_connect_error_number i, last_connect_error_description m', function (db, S) { var o = []; ags(S).forEach(function (g) { g.replicas.forEach(function (r) { var p = r === primary(g); o.push([r.id, g.id, yes(p), p ? 1 : 2, p ? 'PRIMARY' : 'SECONDARY', p ? 'ONLINE' : null, p ? 1 : 0, p ? 'CONNECTED' : 'DISCONNECTED', p ? 'ONLINE' : null, p ? 2 : 0, p ? 'HEALTHY' : 'NOT_HEALTHY', p ? null : 35206, p ? null : 'Второго сервера в учебном курсе нет, поэтому реплика не подключена.']); }); }); return o; });
  V('dm_hadr_database_replica_states', 'database_id i, group_id, replica_id, is_local b, is_primary_replica b, synchronization_state t, synchronization_state_desc, synchronization_health_desc, database_state_desc, is_suspended b, last_hardened_lsn g, last_commit_time d, log_send_queue_size g, redo_queue_size g, secondary_lag_seconds g', function (db, S) { var o = []; ags(S).forEach(function (g) { g.dbs.forEach(function (n) { g.replicas.forEach(function (r) { var p = r === primary(g), d = T.sysDb(S, n); o.push([T.dbId(S, n), g.id, r.id, yes(p), yes(p), p ? 2 : 0, p ? 'SYNCHRONIZED' : 'NOT SYNCHRONIZING', p ? 'HEALTHY' : 'NOT_HEALTHY', p ? 'ONLINE' : null, 0, d ? jr(S, d).lsn : null, S.now, p ? 0 : 64, 0, p ? 0 : null]); }); }); }); return o; });
  V('dm_hadr_cluster', 'cluster_name, quorum_type t, quorum_type_desc, quorum_state t, quorum_state_desc', function (db, S) { return ags(S).length ? [['KURS-CLUSTER', 1, 'NODE_AND_DISK_MAJORITY', 1, 'NORMAL_QUORUM']] : []; });
  F('SYS_FN_HADR_IS_PRIMARY', 1, 1, INT, function (S, a) { var g = first(ags(S), function (x) { return has(x.dbs, a[0]); }); return g ? 1 : null; });
  T.callUdf = (function (base) { return function (n, C) { var l = low(n.name); if (l === 'fn_hadr_is_primary_replica' && same(n.parts[n.parts.length - 2], 'sys')) return T.FN.SYS_FN_HADR_IS_PRIMARY.compile(n.args.map(function (x) { return X.val(x, C); }), n, C); return base(n, C); }; })(T.callUdf);
  ddl('ENDPOINT', { create: function () { var n = { name: this.name() }, l = rest(this); n.on = l.some(function (t, i) { return up(t.value) === 'STARTED'; }); n.port = (l.filter(function (t, i) { return t.type === 'num'; })[0] || {}).value; n.mirror = l.some(function (t) { return up(t.value) === 'DATABASE_MIRRORING'; }); return n; }, alter: function () { var n = { name: this.name() }, l = rest(this); n.on = l.some(function (t) { return up(t.value) === 'STARTED'; }); return n; }, drop: function () { return { name: this.name() }; } }, {
    create: function (st, S) { wr(S); var t = srv(S).t.endpoints; if (t[low(st.name)]) throw E(15530, 'Объект конечная точка с именем "' + st.name + '" уже существует.', st.line); t[low(st.name)] = { name: st.name, id: 65536 + keys(t).length, on: st.on, port: st.port, mirror: st.mirror }; onlyConfig(S, 'конечная точка ' + st.name); },
    alter: function (st, S) { wr(S); var t = srv(S).t.endpoints; if (!t[low(st.name)]) throw notFound('конечная точка', st.name, st.line); t[low(st.name)] = withProps(t[low(st.name)], { on: st.on }); }, drop: function (st, S) { wr(S); var t = srv(S).t.endpoints; if (!t[low(st.name)]) throw notFound('конечная точка', st.name, st.line); delete t[low(st.name)]; }
  });
  V('endpoints', 'name, endpoint_id i, principal_id i, protocol_desc, type_desc, state t, state_desc, is_admin_endpoint b', function (db, S) { return [['Dedicated Admin Connection', 1, 1, 'TCP', 'TSQL', 0, 'STARTED', 1], ['TSQL Local Machine', 2, 1, 'SHARED_MEMORY', 'TSQL', 0, 'STARTED', 0], ['TSQL Named Pipes', 3, 1, 'NAMED_PIPES', 'TSQL', 0, 'STARTED', 0], ['TSQL Default TCP', 4, 1, 'TCP', 'TSQL', 0, 'STARTED', 0]].concat(vals(srv(S).t.endpoints).map(function (e) { return [e.name, e.id, 1, 'TCP', e.mirror ? 'DATABASE_MIRRORING' : 'TSQL', e.on ? 0 : 1, e.on ? 'STARTED' : 'STOPPED', 0]; })); });
  V('tcp_endpoints', 'name, endpoint_id i, port i, state_desc', function (db, S) { return [['TSQL Default TCP', 4, 1433, 'STARTED']].concat(vals(srv(S).t.endpoints).map(function (e) { return [e.name, e.id, e.port, e.on ? 'STARTED' : 'STOPPED']; })); });
  // Процедуры репликации и доставки журналов: параметры сохраняются и видны в справках
  function cfg(names, what) { names.split(',').forEach(function (n) { T.addProc(n, function (S, a, line) { return inTx(S, function () { wr(S); needSrv(S, 'CONTROL SERVER', line); var t = srv(S).t.cfgs, o = { kind: n, no: keys(t).length + 1, db: S.db.name, p: {} }; a.forEach(function (x, i) { o.p[low(x.name || '#' + i)] = x.value === undefined ? null : x.value; if (x.out && x.back) x.back({ value: guid(n + o.no + x.name), type: TY.guid() }); }); t[n + ':' + o.no] = o; if (S.cfgNote !== what) { S.cfgNote = what; onlyConfig(S, what); } }); }); }); }
  cfg('sp_adddistributor,sp_adddistributiondb,sp_adddistpublisher,sp_dropdistributor,sp_dropdistpublisher,sp_dropdistributiondb,sp_addlogreader_agent,sp_addqreader_agent,sp_addpublication_snapshot,sp_startpublication_snapshot,sp_articlecolumn,sp_articlefilter,sp_articleview,sp_addpushsubscription_agent,sp_addpullsubscription,sp_addpullsubscription_agent,sp_addmergepublication,sp_addmergearticle,sp_addmergesubscription,sp_changepublication,sp_changearticle,sp_reinitsubscription,sp_replicationdboption_agent,sp_posttracertoken', 'репликация');
  cfg('sp_addpublication,sp_addarticle,sp_addsubscription', 'репликация'); cfg('sp_add_log_shipping_primary_database,sp_add_log_shipping_primary_secondary,sp_add_log_shipping_secondary_primary,sp_add_log_shipping_secondary_database,sp_change_log_shipping_primary_database,sp_change_log_shipping_secondary_database,sp_delete_log_shipping_primary_database,sp_delete_log_shipping_secondary_database,sp_add_log_shipping_alert_job', 'доставка журналов');
  function cfgs(S, kind) { return vals(srv(S).t.cfgs).filter(function (c) { return c.kind === kind; }); }
  proc('sp_replicationdboption', function (S, a, line) { return inTx(S, function () { var d = dbByName(S, arg(a, '@dbname', 0), line), on = same(arg(a, '@value', 2), 'true'); wr(S); d = wdb(S, d); if (/publish/i.test(arg(a, '@optname', 1))) props(d).published = on; onlyConfig(S, 'репликация'); S.cfgNote = 'репликация'; }); });
  ['sp_droppublication', 'sp_droparticle', 'sp_dropsubscription'].forEach(function (n) { proc(n, function (S, a) { wr(S); var t = srv(S).t.cfgs, k = '@publication', v = arg(a, k, 0), kind = n.replace('drop', 'add'); keys(t).forEach(function (q) { var c = t[q]; if ((c.kind === kind || (n === 'sp_droppublication' && /^sp_add(article|subscription)$/.test(c.kind))) && (same(v, 'all') || same(c.p[k], v))) delete t[q]; }); }); });
  proc('sp_helppublication', function (S) { out(S, 'pubid i, name, status t, description m, repl_freq, db', cfgs(S, 'sp_addpublication').map(function (c, i) { return [i + 1, c.p['@publication'] || c.p['#0'], same(c.p['@status'], 'active') ? 1 : 0, c.p['@description'] || null, c.p['@repl_freq'] || 'continuous', c.db]; })); });
  proc('sp_helparticle', function (S, a) { var p = arg(a, '@publication', 0); out(S, 'article_id i, article_name, base_object, publication', cfgs(S, 'sp_addarticle').filter(function (c) { return !p || same(c.p['@publication'], p); }).map(function (c, i) { return [i + 1, c.p['@article'], c.p['@source_object'] || c.p['@article'], c.p['@publication']]; })); });
  proc('sp_helpsubscription', function (S) { out(S, 'publication, subscriber, destination_database, subscription_type, status', cfgs(S, 'sp_addsubscription').map(function (c) { return [c.p['@publication'], c.p['@subscriber'], c.p['@destination_db'], c.p['@subscription_type'] || 'push', 'не активна: второго сервера нет']; })); });
  M('log_shipping_primary_databases', 'primary_id, primary_database, backup_directory m, backup_share m, backup_retention_period i, backup_compression t', function (db, S) { return cfgs(S, 'sp_add_log_shipping_primary_database').map(function (c) { return [guid('ls:' + c.no), c.p['@database'], c.p['@backup_directory'], c.p['@backup_share'], c.p['@backup_retention_period'], c.p['@backup_compression'] || 2]; }); });
  M('log_shipping_secondary_databases', 'secondary_database, secondary_id, restore_delay i, restore_mode b, disconnect_users b', function (db, S) { return cfgs(S, 'sp_add_log_shipping_secondary_database').map(function (c) { return [c.p['@secondary_database'], guid('lss:' + c.no), c.p['@restore_delay'] || 0, c.p['@restore_mode'] || 0, c.p['@disconnect_users'] || 0]; }); });
  M('log_shipping_monitor_primary', 'primary_server, primary_database, backup_threshold i, threshold_alert_enabled b, last_backup_file m, last_backup_date d', function (db, S) { return cfgs(S, 'sp_add_log_shipping_primary_database').map(function (c) { var b = srv(S).backups.filter(function (x) { return x.type === 'L' && same(x.db, c.p['@database']); }).pop(); return [SRV, c.p['@database'], c.p['@backup_threshold'] || 60, c.p['@threshold_alert_enabled'] || 0, b ? b.media.paths[0] : null, b ? b.finish : null]; }); });
  // Resource Governor
  T.addDdl('RESOURCE', {
    create: function (t) { this.expectWord('POOL'); var n = { type: 'rgpool', act: 'create', name: this.name(), line: t.line }; if (this.acceptKw('WITH')) n.opts = options(this, true); return n; }, drop: function (t) { this.expectWord('POOL'); return { type: 'rgpool', act: 'drop', name: this.name(), line: t.line }; },
    alter: function (t) { if (this.acceptWord('GOVERNOR')) { var g = { type: 'rgset', line: t.line }; if (this.acceptWord('RECONFIGURE') || this.acceptKw('RECONFIGURE')) g.on = true; else if (this.acceptWord('DISABLE')) g.on = false; else { this.expectKw('WITH'); this.expectOp('('); this.expectWord('CLASSIFIER_FUNCTION'); this.expectOp('='); if (this.acceptKw('NULL')) g.fn = null; else g.fn = this.parseObjectName().parts.join('.'); this.expectOp(')'); } return g; } this.expectWord('POOL'); var n = { type: 'rgpool', act: 'alter', name: this.name(), line: t.line }; if (this.acceptKw('WITH')) n.opts = options(this, true); return n; }
  });
  T.addDdl('WORKLOAD', ['create', 'alter', 'drop'].reduce(function (o, act) { o[act] = function (t) { this.expectKw('GROUP'); var n = { type: 'rggroup', act: act, name: this.name(), line: t.line }; if (this.acceptKw('WITH')) n.opts = options(this, true); if (this.acceptWord('USING')) n.pool = this.name(); return n; }; return o; }, {}));
  function rgChange(S, st, t, o) { wr(S); var k = low(st.name); if (st.act === 'create') { if (t[k] || /^(default|internal)$/.test(k)) throw E(15530, 'Объект с именем "' + st.name + '" уже существует.', st.line); t[k] = withProps({ name: st.name, id: 256 + keys(t).length }, o); return; } if (!t[k]) throw notFound('объект', st.name, st.line); if (st.act === 'drop') delete t[k]; else t[k] = withProps(t[k], o); }
  function rgOpts(st) { var o = {}; if (st.opts) st.opts.list.forEach(function (x) { o[low(x.k)] = x.v ? x.v.v : null; }); return o; }
  run('rgpool', function (st, S) { rgChange(S, st, srv(S).t.pools, rgOpts(st)); }); run('rggroup', function (st, S) { var o = rgOpts(st); if (st.pool) { if (!srv(S).t.pools[low(st.pool)] && !same(st.pool, 'default')) throw notFound('пул ресурсов', st.pool, st.line); o.pool = st.pool; } rgChange(S, st, srv(S).t.groups, o); });
  run('rgset', function (st, S) { wr(S); var s = srv(S); if (st.fn !== undefined) s.rgFn = st.fn; else { s.rgOn = st.on; if (st.on) note(S, 'настройки Resource Governor применены, но нагрузку учебный сервер не ограничивает.'); } });
  V('resource_governor_resource_pools', 'pool_id i, name, min_cpu_percent i, max_cpu_percent i, min_memory_percent i, max_memory_percent i, cap_cpu_percent i', function (db, S) { return [[1, 'internal', 0, 100, 0, 100, 100], [2, 'default', 0, 100, 0, 100, 100]].concat(vals(srv(S).t.pools).map(function (p) { return [p.id, p.name, p.min_cpu_percent || 0, p.max_cpu_percent || 100, p.min_memory_percent || 0, p.max_memory_percent || 100, p.cap_cpu_percent || 100]; })); });
  V('resource_governor_workload_groups', 'group_id i, name, importance, request_max_memory_grant_percent i, max_dop i, pool_id i', function (db, S) { return [[1, 'internal', 'Medium', 25, 0, 1], [2, 'default', 'Medium', 25, 0, 2]].concat(vals(srv(S).t.groups).map(function (g) { return [g.id, g.name, g.importance || 'Medium', g.request_max_memory_grant_percent || 25, g.max_dop || 0, g.pool && !same(g.pool, 'default') ? srv(S).t.pools[low(g.pool)].id : 2]; })); });
  ['resource_governor_resource_pools', 'resource_governor_workload_groups'].forEach(function (n) { var v = T.SYSVIEWS.sys[n]; T.SYSVIEWS.sys['dm_' + n] = { name: 'dm_' + n, cols: v.cols, rows: v.rows }; });
  V('resource_governor_configuration', 'classifier_function_id i, is_enabled b', function (db, S) { var f = srv(S).rgFn, m = f && T.findMod(S, f.split('.'), 'func'); return [[m ? m.m.id : 0, yes(srv(S).rgOn)]]; });
  // Always Encrypted: ключи столбцов
  T.addDdl('COLUMN', ['create', 'alter', 'drop'].reduce(function (o, act) { o[act] = function (t) { var w = this.word(); if (w !== 'MASTER' && w !== 'ENCRYPTION') throw this.fail(this.toks[this.i - 1]); this.expectKw('KEY'); var n = { type: 'colkey', act: act, kind: w, name: this.name(), line: t.line }, l = rest(this), i; for (i = 0; i < l.length; i++) if (l[i + 2] && l[i + 1].value === '=') n[low(l[i].value)] = l[i + 2].value; return n; }; return o; }, {}));
  run('colkey', function (st, S) { var db = curDb(S), k = (st.kind === 'MASTER' ? 'y:' : 'z:') + low(st.name); if (st.act === 'drop') { if (!sec(db)[k]) throw notFound('ключ', st.name, st.line); delete sec(db)[k]; return; } if (st.act === 'create' && sec(db)[k]) throw E(15282, 'Ключ с именем "' + st.name + '" уже существует.', st.line); if (st.kind !== 'MASTER' && st.act === 'create' && !sec(db)['y:' + low(st.column_master_key)]) throw notFound('главный ключ столбца', st.column_master_key || '', st.line); sec(db)[k] = { name: st.name, id: nextKeyId(db, k[0], 1), store: st.key_store_provider_name, path: st.key_path, cmk: st.column_master_key, alg: st.algorithm, created: S.now }; });
  // sys.columns дополняется сортировкой и сведениями о шифровании столбцов
  (function (v) {
    v.cols = v.cols.concat(T.viewColumns('collation_name, encryption_type i, encryption_type_desc, encryption_algorithm_name, column_encryption_key_id i')); var base = v.rows;
    v.rows = function (db, S) {
      var by = {}; T.sysTables(db).forEach(function (x) { by[x.id] = x.t; });
      return base(db, S).map(function (r) {
        var t = by[r[0]], c = t && t.columns[r[2] - 1], e = c && typeof c.encrypted === 'string' ? c.encrypted : null, m = e && /COLUMN_ENCRYPTION_KEY\s*=\s*\[?([^\],)\s]+)/i.exec(e), k = m && sec(db)['z:' + low(m[1])], text = c && c.type && c.type.kind === 'str';
        return r.concat([text ? c.collate || prop(db, 'collation', COLL) : null, e ? (/RANDOMIZED/i.test(e) ? 2 : 1) : null, e ? (/RANDOMIZED/i.test(e) ? 'RANDOMIZED' : 'DETERMINISTIC') : null, e ? 'AEAD_AES_256_CBC_HMAC_SHA_256' : null, k ? k.id : null]);
      });
    };
  })(T.SYSVIEWS.sys.columns);
  V('column_master_keys', 'name, column_master_key_id i, create_date d, key_store_provider_name, key_path m', function (db) { return keyList(db, 'y').map(function (k) { return [k.name, k.id, k.created, k.store, k.path]; }); }); V('column_encryption_keys', 'name, column_encryption_key_id i, create_date d', function (db) { return keyList(db, 'z').map(function (k) { return [k.name, k.id, k.created]; }); });
  T.addStatement('SHUTDOWN', function (t) { this.i++; if (this.isKw('WITH')) rest(this); return { type: 'shutdown', line: t.line }; }, function (st, S) { needSrv(S, 'SHUTDOWN', st.line); note(S, 'на настоящем сервере эта команда остановила бы службу SQL Server для всех. Здесь ничего не произошло.'); });
  SERVERDDL.CONFIGURATION = { alter: function () { this.expectKw('SET'); rest(this); return {}; } }; RUN.serverconfigurationalter = function (st, S) { wr(S); note(S, 'параметры узла (процессоры, буферный пул, кластер) приняты, но на учебный сервер не влияют.'); };

  /* ============================================================
     6. ЧТО ИЗМЕНИЛОСЬ: пользователи, роли, права, политики, параметры базы
     ============================================================ */
  var SECKIND = { p: function (x) { return [x.type === 'R' || x.type === 'A' ? 'role' : 'user', x.name]; }, m: function (x) { return ['member', x.member + ' → ' + x.role]; }, x: function (x) { return ['policy', (x.schema === 'dbo' ? '' : x.schema + '.') + x.name]; }, c: function (x) { return ['certificate', x.name]; }, k: function (x) { return ['key', x.name]; }, a: function (x) { return ['key', x.name]; }, y: function (x) { return ['key', x.name]; }, z: function (x) { return ['key', x.name]; }, s: function (x) { return ['audit', x.name]; }, r: function (x) { return ['credential', x.name]; } };
  SECKIND.g = function (x) { var on = x.cls === 'D' ? '' : ' ON ' + (x.cls === 'S' ? 'SCHEMA::' + x.id : x.cls === 'P' ? 'USER::' + x.id : x.cls === 'X' ? x.id : x.on || x.id.replace(/^dbo\./, '')) + (x.col ? '(' + (x.colName || x.col) + ')' : ''); return ['permission', (x.state === 'D' ? 'DENY ' : 'GRANT ') + x.perm + on + ' TO ' + x.who]; };
  var OPTN = { recovery: 'модель восстановления', compat: 'уровень совместимости', readonly: 'только чтение', access: 'доступ', state: 'состояние', owner: 'владелец', query_store: 'Query Store', encrypted: 'шифрование (TDE)', files: 'файлы', fgs: 'файловые группы', collation: 'сортировка', containment: 'автономность', page_verify: 'PAGE_VERIFY', published: 'публикация' };
  T.diffHooks = (T.diffHooks || []).concat(function (A, B, res) {
    var a = A.sec || {}, b = B.sec || {}, all = {}; keys(a).concat(keys(b)).forEach(function (k) { all[k] = 1; });
    keys(all).forEach(function (k) {
      var x = a[k], y = b[k], f, n; if (x === y) return; if (k === 'mk' || k === 'dek') { res.push({ kind: 'key', name: k === 'mk' ? 'главный ключ базы' : 'ключ шифрования базы', state: !x ? 'new' : !y ? 'dropped' : 'changed' }); return; } f = SECKIND[k[0]]; if (!f || k[1] !== ':') return;
      if (k[0] === 'g' && (y || x).perm === 'CONNECT' && !(x && y) && all['p:' + low((y || x).who)] && a['p:' + low((y || x).who)] !== b['p:' + low((y || x).who)]) return;   // CONNECT выдаётся и пропадает вместе с пользователем
      n = f(y || x); if (x && y && k[0] === 'g') { if (x.state === y.state) return; res.push({ kind: n[0], name: f(x)[1], state: 'dropped' }); res.push({ kind: n[0], name: n[1], state: 'new' }); return; } res.push({ kind: n[0], name: n[1], state: !x ? 'new' : !y ? 'dropped' : 'changed' });
    });
    var pa = A.props || {}, pb = B.props || {}; all = {}; keys(pa).concat(keys(pb)).forEach(function (k) { all[k] = 1; });
    keys(all).forEach(function (k) { if (pa[k] === pb[k] || k === 'created') return; if (k === 'files' || k === 'fgs') { res.push({ kind: 'option', name: OPTN[k], state: 'changed' }); return; } var v = pb[k], nm = OPTN[k] || k.replace(/^(o|sc|qs):/, ''); res.push({ kind: 'option', name: nm + ': ' + (v === undefined ? 'по умолчанию' : v === true || typeof v === 'number' && k === 'encrypted' ? 'ON' : v === false ? 'OFF' : v), state: 'changed' }); });
  });
})(typeof window !== 'undefined' ? window : globalThis);
