/* ============================================================
   Редактор SQL: подсветка, номера строк, горячие клавиши,
   автодополнение таблиц/столбцов/ключевых слов.
   ============================================================ */
(function (G) {
  'use strict';
  var U = G.U, h = U.h;
  var KW = 'SELECT FROM WHERE AND OR NOT IN IS NULL LIKE BETWEEN AS ORDER BY GROUP HAVING TOP DISTINCT JOIN INNER LEFT RIGHT FULL OUTER CROSS APPLY ON UNION ALL EXCEPT INTERSECT CASE WHEN THEN ELSE END WITH ASC DESC OFFSET ROWS ROW FETCH NEXT ONLY PERCENT TIES EXISTS INTO DECLARE SET OVER PARTITION RANGE UNBOUNDED PRECEDING FOLLOWING CURRENT ROLLUP CUBE GROUPING SETS WITHIN OPTION MAXRECURSION DROP TABLE IF ANY SOME ESCAPE NOLOCK GO LANGUAGE DATEFIRST DATEFORMAT USE VALUES PIVOT UNPIVOT FOR INFORMATION_SCHEMA'.split(' ');
  var FUNCS = 'COUNT SUM AVG MIN MAX STRING_AGG ROW_NUMBER RANK DENSE_RANK NTILE LAG LEAD FIRST_VALUE LAST_VALUE PERCENT_RANK CUME_DIST PERCENTILE_CONT PERCENTILE_DISC CAST CONVERT TRY_CAST TRY_CONVERT ISNULL COALESCE NULLIF IIF CHOOSE LEN UPPER LOWER LTRIM RTRIM TRIM LEFT RIGHT SUBSTRING CHARINDEX PATINDEX REPLACE TRANSLATE REPLICATE REVERSE CONCAT CONCAT_WS FORMAT STUFF SPACE ROUND CEILING FLOOR ABS POWER SQRT SIGN GETDATE SYSDATETIME YEAR MONTH DAY DATEPART DATENAME DATEADD DATEDIFF EOMONTH DATEFROMPARTS DATETRUNC ISDATE ISNUMERIC GREATEST LEAST NEWID GENERATE_SERIES COUNT_BIG GROUPING DB_NAME'.split(' ');
  // Команды разработчика и администратора: изменение данных, таблицы, программы, права, копии
  var KW2 = ('INSERT UPDATE DELETE MERGE TRUNCATE OUTPUT INSERTED DELETED MATCHED SOURCE TARGET DEFAULT IDENTITY IDENTITY_INSERT SEQUENCE START INCREMENT BULK ' +
    'CREATE ALTER ADD COLUMN CONSTRAINT PRIMARY KEY FOREIGN REFERENCES UNIQUE CHECK NOCHECK CASCADE NO ACTION PERSISTED COLLATE SPARSE INDEX CLUSTERED NONCLUSTERED COLUMNSTORE INCLUDE FILLFACTOR REBUILD REORGANIZE DISABLE ENABLE ' +
    'VIEW SYNONYM SCHEMA DATABASE TYPE PROCEDURE PROC FUNCTION TRIGGER RETURNS RETURN SCHEMABINDING ENCRYPTION RECOMPILE AFTER INSTEAD OF EXEC EXECUTE ' +
    'BEGIN COMMIT ROLLBACK TRANSACTION TRAN SAVE WORK WHILE BREAK CONTINUE PRINT RAISERROR THROW TRY CATCH GOTO WAITFOR DELAY CURSOR OPEN CLOSE DEALLOCATE LOCAL FAST_FORWARD STATIC PRIOR FIRST LAST ABSOLUTE RELATIVE ' +
    'ISOLATION LEVEL READ UNCOMMITTED COMMITTED REPEATABLE SERIALIZABLE SNAPSHOT NOCOUNT XACT_ABORT ANSI_NULLS QUOTED_IDENTIFIER STATISTICS IO SHOWPLAN_ALL HOLDLOCK UPDLOCK ROWLOCK TABLOCK READPAST FORCESEEK MAXDOP ' +
    'JSON XML PATH AUTO ROOT ELEMENTS WITHOUT_ARRAY_WRAPPER INCLUDE_NULL_VALUES SYSTEM_TIME PERIOD GENERATED ALWAYS HIDDEN SYSTEM_VERSIONING HISTORY_TABLE CONTAINS FREETEXT FULLTEXT CATALOG SCHEME NODE EDGE MATCH ' +
    'GRANT REVOKE DENY LOGIN USER ROLE MEMBER PASSWORD WITHOUT PERMISSIONS CONTROL SELECT_CATALOG_ROLE SERVER AUTHORIZATION OWNER REVERT CERTIFICATE SYMMETRIC MASKED SECURITY POLICY FILTER PREDICATE AUDIT ' +
    'BACKUP RESTORE DISK LOG DIFFERENTIAL NORECOVERY RECOVERY STOPAT REPLACE MOVE FILE FILEGROUP SIZE MAXSIZE FILEGROWTH SIMPLE HEADERONLY FILELISTONLY VERIFYONLY COMPRESSION CHECKSUM INIT DBCC KILL RECONFIGURE').split(' ');
  // серверные переменные и системные процедуры — только для подсказок
  var SERVER = '@@ROWCOUNT @@ERROR @@IDENTITY @@TRANCOUNT @@VERSION @@SERVERNAME @@SPID @@FETCH_STATUS @@PROCID @@NESTLEVEL @@OPTIONS @@LOCK_TIMEOUT @@DATEFIRST @@LANGUAGE @@CONNECTIONS @@MAX_CONNECTIONS'.split(' ');
  var PROCS = ('sp_help sp_helptext sp_helpindex sp_helpdb sp_helpconstraint sp_columns sp_tables sp_who sp_who2 sp_lock sp_spaceused sp_rename sp_executesql sp_configure sp_updatestats sp_recompile sp_depends sp_getapplock sp_releaseapplock ' +
    'sp_addrolemember sp_helprole sp_helprolemember sp_helpuser sp_helplogins sp_addextendedproperty sp_set_session_context sp_describe_first_result_set sp_query_store_force_plan ' +
    'sp_add_job sp_add_jobstep sp_add_jobschedule sp_add_jobserver sp_start_job sp_help_job sp_send_dbmail sp_addlinkedserver xp_readerrorlog xp_cmdshell').split(' ');
  // что подсказать после «sys.»
  var VIEWS = ('tables columns objects schemas indexes index_columns foreign_keys foreign_key_columns check_constraints default_constraints key_constraints identity_columns computed_columns sequences synonyms views procedures parameters triggers sql_modules types partitions allocation_units stats ' +
    'databases database_files master_files configurations server_principals database_principals database_role_members server_role_members database_permissions server_permissions ' +
    'dm_exec_sessions dm_exec_requests dm_exec_connections dm_exec_query_stats dm_exec_sql_text dm_exec_query_plan dm_exec_procedure_stats dm_tran_locks dm_tran_active_transactions dm_os_wait_stats dm_os_waiting_tasks dm_os_performance_counters dm_os_sys_info dm_os_memory_clerks dm_db_index_usage_stats dm_db_index_physical_stats dm_db_missing_index_details dm_io_virtual_file_stats dm_db_file_space_usage dm_hadr_database_replica_states').split(' ');
  // Многие из этих слов — обычные имена столбцов (Size, Level, Status). Поэтому подсвечиваем их, только когда они написаны
  // заглавными, как принято писать команды; главные команды — в любом виде
  var LOUD = {}, ANY = {};
  'INSERT UPDATE DELETE MERGE TRUNCATE CREATE ALTER EXEC EXECUTE BEGIN COMMIT ROLLBACK WHILE RETURN PRINT GRANT REVOKE DENY BACKUP RESTORE PROCEDURE PROC TRIGGER FUNCTION VIEW PRIMARY FOREIGN REFERENCES CONSTRAINT IDENTITY TRANSACTION TRAN THROW DBCC'.split(' ').forEach(function (k) { ANY[k] = 1; });
  KW = KW.concat(KW2.filter(function (k, i) { return KW.indexOf(k) < 0 && KW2.indexOf(k) === i; }));
  var FUNCS2 = ('SCOPE_IDENTITY IDENT_CURRENT OBJECT_ID OBJECT_NAME OBJECT_DEFINITION COL_NAME COL_LENGTH SCHEMA_NAME SCHEMA_ID TYPE_NAME DB_ID ERROR_NUMBER ERROR_MESSAGE ERROR_LINE ERROR_PROCEDURE ERROR_SEVERITY ERROR_STATE XACT_STATE ' +
    'SUSER_SNAME SUSER_NAME USER_NAME ORIGINAL_LOGIN CURRENT_USER SESSION_USER SYSTEM_USER HAS_PERMS_BY_NAME IS_MEMBER IS_SRVROLEMEMBER SESSION_CONTEXT CONTEXT_INFO APP_NAME HOST_NAME ' +
    'ISJSON JSON_VALUE JSON_QUERY JSON_MODIFY JSON_OBJECT JSON_ARRAY OPENJSON OPENXML OPENROWSET STRING_SPLIT STRING_ESCAPE QUOTENAME ASCII UNICODE SOUNDEX STR HASHBYTES CHECKSUM CHECKSUM_AGG NEWSEQUENTIALID ' +
    'SERVERPROPERTY DATABASEPROPERTYEX OBJECTPROPERTY INDEXPROPERTY COLUMNPROPERTY DATALENGTH CURRENT_TIMESTAMP SYSUTCDATETIME GETUTCDATE SYSDATETIMEOFFSET SWITCHOFFSET TODATETIMEOFFSET DATETIMEFROMPARTS DATETIME2FROMPARTS TIMEFROMPARTS DATEDIFF_BIG DATE_BUCKET ' +
    'LOG EXP SQUARE RAND PI STDEV VAR VARP STDEVP APPROX_COUNT_DISTINCT GROUPING_ID ROWCOUNT_BIG LOGINPROPERTY').split(' ').filter(function (k) { return FUNCS.indexOf(k) < 0 && KW.indexOf(k) < 0; });
  FUNCS = FUNCS.concat(FUNCS2);
  KW2.concat(FUNCS2.filter(function (k) { return !/_/.test(k); })).forEach(function (k) { if (!ANY[k]) LOUD[k] = 1; });
  var KWSET = {}; KW.forEach(function (k) { KWSET[k] = 1; });
  var FNSET = {}; FUNCS.forEach(function (k) { FNSET[k] = 1; });
  var TYPES = { INT: 1, BIGINT: 1, SMALLINT: 1, TINYINT: 1, DECIMAL: 1, NUMERIC: 1, MONEY: 1, FLOAT: 1, REAL: 1, VARCHAR: 1, NVARCHAR: 1, CHAR: 1, NCHAR: 1, DATE: 1, TIME: 1, DATETIME: 1, DATETIME2: 1, BIT: 1, MAX: 1,
    SMALLMONEY: 1, SMALLDATETIME: 1, DATETIMEOFFSET: 1, TEXT: 1, NTEXT: 1, IMAGE: 1, BINARY: 1, VARBINARY: 1, UNIQUEIDENTIFIER: 1, ROWVERSION: 1, TIMESTAMP: 1, SQL_VARIANT: 1, HIERARCHYID: 1, GEOGRAPHY: 1, GEOMETRY: 1, SYSNAME: 1, VECTOR: 1 };

  // служебные списки таблиц и столбцов: что подсказать после «INFORMATION_SCHEMA.» и «sys.»
  var SYS = {
    'information_schema.tables': 'TABLE_CATALOG TABLE_SCHEMA TABLE_NAME TABLE_TYPE',
    'information_schema.columns': 'TABLE_CATALOG TABLE_SCHEMA TABLE_NAME COLUMN_NAME ORDINAL_POSITION IS_NULLABLE DATA_TYPE CHARACTER_MAXIMUM_LENGTH NUMERIC_PRECISION NUMERIC_SCALE',
    'sys.tables': 'name object_id schema_id type type_desc',
    'sys.columns': 'object_id name column_id max_length precision scale is_nullable'
  };
  Object.keys(SYS).forEach(function (k) { SYS[k] = SYS[k].split(' ').map(function (c) { return { name: c, type: 'служебный список', desc: k.split('.')[1].toUpperCase() }; }); });

  function highlight(src) {
    var out = '', re = /(--[^\n]*)|(\/\*[\s\S]*?(?:\*\/|$))|(N?'(?:[^']|'')*(?:'|$))|(\[[^\]\n]*\]?)|(@@?\w+)|(#\w+)|(\b\d+(?:\.\d+)?\b)|([A-Za-zА-Яа-яЁё_][\wА-Яа-яЁё]*)|([\s\S])/g, m;
    while ((m = re.exec(src))) {
      var t = m[0], e = U.esc(t);
      if (m[1] || m[2]) out += '<span class="hl-c">' + e + '</span>';
      else if (m[3]) out += '<span class="hl-s">' + e + '</span>';
      else if (m[4]) out += '<span class="hl-id">' + e + '</span>';
      else if (m[5]) out += '<span class="hl-v">' + e + '</span>';
      else if (m[6]) out += '<span class="hl-t">' + e + '</span>';
      else if (m[7]) out += '<span class="hl-n">' + e + '</span>';
      else if (m[8]) {
        var up = t.toUpperCase();
        if (LOUD[up] && t !== up) out += /^(?:xml|json)$/.test(t) ? '<span class="hl-ty">' + e + '</span>' : e;
        else if (KWSET[up]) out += '<span class="hl-k">' + e + '</span>';
        else if (FNSET[up]) out += '<span class="hl-f">' + e + '</span>';
        else if (TYPES[up]) out += '<span class="hl-ty">' + e + '</span>';
        else if (/^(?:sp|xp|fn|dm)_\w/i.test(t)) out += '<span class="hl-f">' + e + '</span>';
        else out += e;
      }
      else out += e;
    }
    return out + '\n';
  }
  G.highlightSQL = highlight;

  // словарь для автодополнения
  // tables: [{ name, cols: [[имя, тип, описание]] }] — схема текущей базы
  function schemaWords(tablesList) {
    var tables = [], cols = {}, allCols = {};
    (tablesList || (G.Editor.defaultSchema && G.Editor.defaultSchema()) || (G.TSQL && G.TSQL.SCHEMA) || []).forEach(function (t) {
      tables.push(t.name);
      cols[t.name.toLowerCase()] = t.cols.map(function (c) { return { name: c[0], type: c[1], desc: c[2] }; });
      t.cols.forEach(function (c) { if (!allCols[c[0]]) allCols[c[0]] = t.name; });
    });
    return { tables: tables, cols: cols, allCols: allCols };
  }

  G.Editor = {
    create: function (container, opts) {
      opts = opts || {};
      // на телефоне нет F5 и Ctrl+Enter — подсказка в пустом редакторе говорит о кнопке
      var touch = false;
      try { touch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); } catch (e) { }
      var wrap = h('div.editor');
      var gutter = h('div.ed-gutter');
      var pre = h('pre.ed-hl', { 'aria-hidden': 'true' });
      var ta = h('textarea.ed-ta', { spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', wrap: 'off', placeholder: opts.placeholder || (touch ? 'Напишите запрос и нажмите «Выполнить»' : 'Напишите запрос и нажмите F5 или Ctrl+Enter') });
      var area = h('div.ed-area', pre, ta);
      var pop = h('div.ed-pop');
      wrap.appendChild(gutter); wrap.appendChild(area); wrap.appendChild(pop);
      container.appendChild(wrap);
      if (opts.minHeight) wrap.style.minHeight = opts.minHeight + 'px';
      ta.value = opts.value || '';
      var sw = schemaWords(opts.schema);

      function render() {
        pre.innerHTML = highlight(ta.value);
        var n = ta.value.split('\n').length, g = '';
        for (var i = 1; i <= n; i++) g += i + '\n';
        gutter.textContent = g;
        autosize();
      }
      function autosize() {
        var lines = ta.value.split('\n').length;
        var lh = 21;
        var hgt = Math.max(opts.minLines || 5, Math.min(opts.maxLines || 22, lines + 1)) * lh + 16;
        area.style.height = hgt + 'px';
        gutter.style.height = hgt + 'px';
      }
      function sync() { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; gutter.scrollTop = ta.scrollTop; }
      ta.addEventListener('scroll', sync);
      ta.addEventListener('input', function () { render(); sync(); if (opts.onChange) opts.onChange(ta.value); suggest(); });

      function setSel(s, e) { ta.selectionStart = s; ta.selectionEnd = e === undefined ? s : e; }
      function replaceRange(s, e, text, selStart, selEnd) {
        ta.focus();
        ta.setSelectionRange(s, e);
        var ok = false;
        try { ok = document.execCommand('insertText', false, text); } catch (er) { ok = false; }
        if (!ok) { ta.value = ta.value.slice(0, s) + text + ta.value.slice(e); }
        if (selStart !== undefined) setSel(selStart, selEnd);
        render(); sync();
        if (opts.onChange) opts.onChange(ta.value);
      }
      function lineBounds(pos) { var v = ta.value; var s = v.lastIndexOf('\n', pos - 1) + 1; var e = v.indexOf('\n', pos); if (e < 0) e = v.length; return [s, e]; }

      /* --- автодополнение --- */
      var items = [], active = 0, popOpen = false, wordStart = 0;
      function closePop() { popOpen = false; pop.style.display = 'none'; }
      function aliasTable(alias) {
        var re = new RegExp('(?:FROM|JOIN|APPLY)\\s+(?:\\w+\\.(?:dbo)?\\.|dbo\\.)?\\[?(\\w+)\\]?\\s+(?:AS\\s+)?' + alias + '\\b', 'i');
        var m = re.exec(ta.value);
        if (m) return m[1];
        m = new RegExp('((?:INFORMATION_SCHEMA|sys)\\.(?:TABLES|COLUMNS))\\s+(?:AS\\s+)?' + alias + '\\b', 'i').exec(ta.value);
        if (m) return m[1];
        if (sw.cols[alias.toLowerCase()]) return alias;
        return null;
      }
      function suggest() {
        var pos = ta.selectionStart;
        if (pos !== ta.selectionEnd) return closePop();
        var before = ta.value.slice(0, pos);
        // не подсказываем внутри строк и комментариев (упрощённо)
        var lineStart = before.lastIndexOf('\n') + 1, line = before.slice(lineStart);
        if (/--/.test(line) || ((line.match(/'/g) || []).length % 2 === 1)) return closePop();
        var m = /([A-Za-zА-Яа-я_][\wА-Яа-я]*)\.([\w]*)$/.exec(before);
        var cand = [], sysOwner = m && /^(?:information_schema|sys)$/i.test(m[1]);
        if (sysOwner) {
          cand = (/^sys$/i.test(m[1]) ? VIEWS : ['TABLES', 'COLUMNS', 'TABLE_CONSTRAINTS', 'KEY_COLUMN_USAGE', 'REFERENTIAL_CONSTRAINTS', 'VIEWS', 'ROUTINES', 'PARAMETERS']).filter(function (t) { return t.toLowerCase().indexOf(m[2].toLowerCase()) === 0; }).map(function (t) { return { t: t, k: 'служебный список' }; });
          wordStart = pos - m[2].length;
          if (cand.length === 1 && cand[0].t.toLowerCase() === m[2].toLowerCase()) return closePop();
        } else if (m) {
          var tbl = aliasTable(m[1]);
          if (!tbl) return closePop();
          var cols = sw.cols[tbl.toLowerCase()] || SYS[tbl.toLowerCase()] || [];
          var pref = m[2].toLowerCase();
          cand = cols.filter(function (c) { return c.name.toLowerCase().indexOf(pref) === 0; }).map(function (c) { return { t: c.name, k: 'столбец', d: c.type + ' · ' + c.desc }; });
          wordStart = pos - m[2].length;
        } else {
          var w = /(@@?\w*|[A-Za-z_#]\w*)$/.exec(before);
          if (!w || w[1].length < 2) return closePop();
          var p = w[1].toLowerCase();
          wordStart = pos - w[1].length;
          if (p.charAt(0) === '@') {   // серверные переменные и свои, объявленные в тексте
            if (p.charAt(1) === '@') SERVER.forEach(function (k) { if (k.toLowerCase().indexOf(p) === 0) cand.push({ t: k, k: 'переменная сервера' }); });
            else { var own = {}; (ta.value.slice(0, wordStart).match(/@[A-Za-zА-Яа-яЁё_]\w*/g) || []).forEach(function (v) { if (v.toLowerCase().indexOf(p) === 0 && !own[v.toLowerCase()]) { own[v.toLowerCase()] = 1; cand.push({ t: v, k: 'переменная' }); } }); }
          } else {
          sw.tables.forEach(function (t) { if (t.toLowerCase().indexOf(p) === 0) cand.push({ t: t, k: 'таблица' }); });
          Object.keys(sw.allCols).forEach(function (c) { if (c.toLowerCase().indexOf(p) === 0) cand.push({ t: c, k: 'столбец', d: sw.allCols[c] }); });
          Object.keys(SYS).forEach(function (k) {
            if (ta.value.toLowerCase().indexOf(k) < 0) return;
            SYS[k].forEach(function (c) { if (c.name.toLowerCase().indexOf(p) === 0 && !cand.some(function (x) { return x.t === c.name; })) cand.push({ t: c.name, k: 'столбец', d: k }); });
          });
          KW.forEach(function (k) { if (k.toLowerCase().indexOf(p) === 0 && k.length > p.length) cand.push({ t: k, k: 'слово' }); });
          FUNCS.forEach(function (k) { if (k.toLowerCase().indexOf(p) === 0) cand.push({ t: k, k: 'функция' }); });
          Object.keys(TYPES).forEach(function (k) { if (k.toLowerCase().indexOf(p) === 0 && k.length > p.length) cand.push({ t: k, k: 'тип данных' }); });
          if (/^(?:sp|xp)/.test(p)) PROCS.forEach(function (k) { if (k.indexOf(p) === 0) cand.push({ t: k, k: 'системная процедура' }); });
          }
          if (cand.length === 1 && cand[0].t.toLowerCase() === p) return closePop();
        }
        if (!cand.length) return closePop();
        items = cand.slice(0, 12); active = 0;
        drawPop();
      }
      function drawPop() {
        U.clear(pop);
        items.forEach(function (it, i) {
          var row = h('div.ed-pop-item' + (i === active ? '.active' : ''), { onmousedown: function (e) { e.preventDefault(); active = i; accept(); } },
            h('span.ed-pop-t', it.t), h('span.ed-pop-k', it.k + (it.d ? ' · ' + it.d : '')));
          pop.appendChild(row);
        });
        // координаты курсора
        var before = ta.value.slice(0, ta.selectionStart).split('\n');
        var row2 = before.length - 1, col = before[before.length - 1].length;
        var cw = charWidth();
        var x = 12 + col * cw - ta.scrollLeft, y = 8 + (row2 + 1) * 21 - ta.scrollTop;
        pop.style.left = (gutter.offsetWidth + Math.min(x, area.clientWidth - 260)) + 'px';
        pop.style.top = (y + 2) + 'px';
        pop.style.display = 'block'; popOpen = true;
      }
      var cwCache = 0;
      function charWidth() {
        if (cwCache) return cwCache;
        var s = h('span', { style: { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre' } }, 'MMMMMMMMMM');
        pre.appendChild(s); cwCache = s.getBoundingClientRect().width / 10 || 8.4; s.remove();
        return cwCache;
      }
      function accept() {
        var it = items[active]; if (!it) return closePop();
        var pos = ta.selectionStart;
        var text = it.t;
        if (it.k === 'функция') text += '(';
        replaceRange(wordStart, pos, text, wordStart + text.length);
        closePop();
      }

      ta.addEventListener('keydown', function (e) {
        if (popOpen) {
          if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % items.length; drawPop(); return; }
          if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + items.length) % items.length; drawPop(); return; }
          if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); accept(); return; }
          if (e.key === 'Escape') { e.preventDefault(); closePop(); return; }
        }
        if ((e.key === 'Enter' && (e.ctrlKey || e.metaKey)) || e.key === 'F5') {
          e.preventDefault(); closePop();
          if (opts.onRun) opts.onRun(selectedOrAll());
          return;
        }
        if (e.key === 'Tab') {
          e.preventDefault();
          var s = ta.selectionStart, en = ta.selectionEnd;
          if (s === en && !e.shiftKey) { replaceRange(s, en, '    ', s + 4); return; }
          var lb = lineBounds(s), le = lineBounds(en);
          var block = ta.value.slice(lb[0], le[1]);
          var nb = e.shiftKey ? block.replace(/^ {1,4}/gm, '') : block.replace(/^/gm, '    ');
          replaceRange(lb[0], le[1], nb, lb[0], lb[0] + nb.length);
          return;
        }
        if (e.key === '/' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          var a = lineBounds(ta.selectionStart), b = lineBounds(ta.selectionEnd);
          var blk = ta.value.slice(a[0], b[1]);
          var allC = blk.split('\n').every(function (l) { return /^\s*--/.test(l) || !l.trim(); });
          var nb2 = allC ? blk.replace(/^(\s*)-- ?/gm, '$1') : blk.replace(/^/gm, '-- ');
          replaceRange(a[0], b[1], nb2, a[0], a[0] + nb2.length);
          return;
        }
        if (e.key === 'Enter' && !e.shiftKey) {
          var lb2 = lineBounds(ta.selectionStart);
          var ind = /^\s*/.exec(ta.value.slice(lb2[0], ta.selectionStart))[0];
          if (ind) { e.preventDefault(); var st = ta.selectionStart; replaceRange(st, ta.selectionEnd, '\n' + ind, st + 1 + ind.length); }
        }
      });
      ta.addEventListener('blur', function () { setTimeout(closePop, 150); });
      ta.addEventListener('click', closePop);

      function selectedOrAll() {
        var s = ta.selectionStart, e = ta.selectionEnd;
        if (e > s && ta.value.slice(s, e).trim()) return { sql: ta.value.slice(s, e), partial: true };
        return { sql: ta.value, partial: false };
      }
      render();
      return {
        el: wrap,
        textarea: ta,
        getValue: function () { return ta.value; },
        setValue: function (v) { ta.value = v || ''; render(); sync(); },
        focus: function () { ta.focus(); },
        insert: function (text) { var s = ta.selectionStart; replaceRange(s, ta.selectionEnd, text, s + text.length); },
        run: function () { if (opts.onRun) opts.onRun(selectedOrAll()); },
        setSchema: function (tablesList) { sw = schemaWords(tablesList); }
      };
    }
  };
})(window);
