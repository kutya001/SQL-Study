/* Справочник, раздел «Служебные представления», часть 4: готовые рецепты.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js catalog */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/';
  function A(d) { d.cat = 'catalog'; d.link = L + d.page; delete d.page; DOCS.add(d); }

  A({ id: 'recipe-foreign-keys', order: 10, title: 'Рецепт: все внешние ключи таблицы', aka: ['кто ссылается на таблицу', 'связи таблицы', 'на что ссылается таблица', 'карта связей'],
    short: 'На кого ссылается таблица и кто ссылается на неё — со столбцами',
    syntax: `sys.foreign_keys            -- сами ключи
sys.foreign_key_columns     -- пары столбцов
OBJECT_NAME(…), COL_NAME(…) -- номера → имена`,
    body: '<p>Нужен перед удалением строк, перед переносом таблицы и просто чтобы понять чужую базу. Одного запроса хватает на обе стороны связи.</p>',
    examples: [
      { h: 'Обе стороны связи', sql: `DECLARE @t sysname = N'dbo.Loans';

SELECT IIF(k.parent_object_id = OBJECT_ID(@t), N'ссылается на', N'на неё ссылается') AS Direction,
    f.name AS ForeignKey,
    OBJECT_NAME(k.parent_object_id) + '.' + COL_NAME(k.parent_object_id, k.parent_column_id) AS Child,
    OBJECT_NAME(k.referenced_object_id) + '.' + COL_NAME(k.referenced_object_id, k.referenced_column_id) AS Parent,
    f.delete_referential_action_desc AS OnDelete, f.is_disabled, f.is_not_trusted
FROM sys.foreign_key_columns k
JOIN sys.foreign_keys f ON f.object_id = k.constraint_object_id
WHERE OBJECT_ID(@t) IN (k.parent_object_id, k.referenced_object_id)
ORDER BY Direction, ForeignKey, k.constraint_column_id;` },
      { h: 'В каком порядке загружать таблицы', sql: `WITH lv AS (
    SELECT t.object_id, 0 AS Lvl
    FROM sys.tables t
    WHERE NOT EXISTS (SELECT 1 FROM sys.foreign_keys f
                      WHERE f.parent_object_id = t.object_id AND f.referenced_object_id <> t.object_id)
    UNION ALL
    SELECT f.parent_object_id, lv.Lvl + 1
    FROM lv
    JOIN sys.foreign_keys f ON f.referenced_object_id = lv.object_id
    WHERE f.parent_object_id <> f.referenced_object_id AND lv.Lvl < 20
)
SELECT MAX(Lvl) AS Step, OBJECT_NAME(object_id) AS TableName
FROM lv
GROUP BY object_id
ORDER BY Step, TableName;`, note: 'Сначала таблицы с шагом 0, потом 1 и так далее. Удаляют в обратном порядке.' }
    ],
    see: ['sys-foreign-keys', 'sys-foreign-key-columns', 'err-547', 'foreign-key'], lesson: 'm19l2', page: 'system-catalog-views/querying-the-sql-server-system-catalog-faq' });

  A({ id: 'recipe-table-sizes', order: 11, title: 'Рецепт: размер всех таблиц', aka: ['самые большие таблицы', 'сколько места занимает таблица', 'что съело место', 'строки и мегабайты'],
    short: 'Таблицы по убыванию размера: строки, данные, индексы',
    syntax: 'sys.dm_db_partition_stats   -- строки и страницы\nстраниц * 8 / 1024.0        -- мегабайты',
    body: '<p>Работает мгновенно даже на огромной базе: сами таблицы не читаются. Число строк берётся только у самой таблицы (<code>index_id</code> 0 или 1), а место — вместе с индексами.</p>',
    examples: [
      { h: 'Все таблицы', sql: `SELECT SCHEMA_NAME(t.schema_id) + '.' + t.name AS TableName,
    SUM(IIF(s.index_id IN (0, 1), s.row_count, 0)) AS Rows,
    CAST(SUM(s.reserved_page_count) * 8 / 1024.0 AS decimal(12, 2)) AS TotalMB,
    CAST(SUM(IIF(s.index_id IN (0, 1), s.reserved_page_count, 0)) * 8 / 1024.0 AS decimal(12, 2)) AS DataMB,
    CAST(SUM(IIF(s.index_id > 1, s.reserved_page_count, 0)) * 8 / 1024.0 AS decimal(12, 2)) AS IndexMB
FROM sys.dm_db_partition_stats s
JOIN sys.tables t ON t.object_id = s.object_id
GROUP BY t.schema_id, t.name
ORDER BY TotalMB DESC, TableName;` },
      { h: 'Самые большие индексы', write: true, setup: `CREATE INDEX IX_Tr_Account ON Transactions (AccountID) INCLUDE (TransDate, Amount, Category);
CREATE INDEX IX_Tr_Date ON Transactions (TransDate);`, sql: `SELECT TOP (10) t.name AS TableName, i.name AS IndexName, i.type_desc,
    SUM(s.reserved_page_count) * 8 AS ReservedKB
FROM sys.dm_db_partition_stats s
JOIN sys.indexes i ON i.object_id = s.object_id AND i.index_id = s.index_id
JOIN sys.tables t ON t.object_id = s.object_id
GROUP BY t.name, i.name, i.type_desc
ORDER BY ReservedKB DESC;` }
    ],
    tips: ['Сохраняйте результат раз в неделю в таблицу. Через полгода станет видно, когда кончится место.'],
    see: ['dm-db-partition-stats', 'sp-spaceused', 'sys-partitions', 'disk-full', 'data-compression'], lesson: 'm31l2', page: 'system-dynamic-management-objects/sys-dm-db-partition-stats-transact-sql' });

  A({ id: 'recipe-find-column', order: 12, title: 'Рецепт: где есть такой столбец', aka: ['найти столбец по имени', 'в какой таблице столбец', 'поиск по названию столбца', 'поиск во всех базах'],
    short: 'Найти столбец по части имени во всех таблицах и во всех базах',
    syntax: "SELECT TABLE_NAME, COLUMN_NAME\nFROM INFORMATION_SCHEMA.COLUMNS\nWHERE COLUMN_NAME LIKE N'%часть%'",
    examples: [
      { h: 'В этой базе', sql: `SELECT c.TABLE_NAME, c.COLUMN_NAME, c.DATA_TYPE
FROM INFORMATION_SCHEMA.COLUMNS c
JOIN INFORMATION_SCHEMA.TABLES t
    ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME AND t.TABLE_TYPE = 'BASE TABLE'
WHERE c.COLUMN_NAME LIKE N'%Date%'
ORDER BY c.TABLE_NAME, c.COLUMN_NAME;` },
      { h: 'Во всех базах сервера', sql: `DECLARE @sql nvarchar(max);

SELECT @sql = STRING_AGG(CAST(N'SELECT N''' + name + N''' AS Db, TABLE_NAME, COLUMN_NAME FROM '
    + QUOTENAME(name) + N'.INFORMATION_SCHEMA.COLUMNS WHERE COLUMN_NAME LIKE N''%Phone%''' AS nvarchar(max)),
    N' UNION ALL ')
FROM sys.databases
WHERE database_id > 4 AND state_desc = 'ONLINE';

EXEC sp_executesql @sql;`, note: 'Скрипт сам собирает запрос ко всем открытым базам.' }
    ],
    tips: ['Ищете не столбец, а место, где он <b>используется</b> в процедурах, — это рецепт «Где используется таблица или столбец».'],
    see: ['is-columns', 'sys-columns', 'recipe-find-in-code', 'dynamic-sql'], lesson: 'm15l1', page: 'system-information-schema-views/columns-transact-sql' });

  A({ id: 'recipe-find-in-code', order: 13, title: 'Рецепт: где используется таблица или столбец', aka: ['найти в процедурах', 'кто использует столбец', 'поиск по коду', 'что сломается, если переименовать'],
    short: 'Найти процедуры, представления, триггеры и задания, где встречается имя',
    syntax: "SELECT OBJECT_NAME(object_id)\nFROM sys.sql_modules\nWHERE definition LIKE N'%имя%'",
    body: `<p>Одного места, где видно всё, нет. Проверяют по очереди:</p>
<ol><li>текст программ в базе — <code>sys.sql_modules</code>;</li>
<li>проверки, значения по умолчанию, вычисляемые столбцы — у них свои представления;</li>
<li>задания Agent — <code>msdb.dbo.sysjobsteps</code>;</li>
<li>программы и отчёты вне сервера. Их запросы видны в Query Store.</li></ol>`,
    examples: [
      { h: 'Во всём коде базы', write: true, setup: `CREATE VIEW vOverdue AS SELECT LoanID, ClientID, DaysOverdue FROM dbo.Loans WHERE DaysOverdue > 0;
GO
CREATE PROCEDURE dbo.ClearOverdue @LoanID int AS UPDATE dbo.Loans SET DaysOverdue = 0 WHERE LoanID = @LoanID;
GO
ALTER TABLE Loans ADD CONSTRAINT CK_Loans_Days CHECK (DaysOverdue >= 0);`, sql: `DECLARE @what nvarchar(128) = N'DaysOverdue';

SELECT o.type_desc AS Kind, o.name
FROM sys.sql_modules m
JOIN sys.objects o ON o.object_id = m.object_id
WHERE m.definition LIKE N'%' + @what + N'%'
UNION ALL
SELECT N'CHECK_CONSTRAINT', name
FROM sys.check_constraints
WHERE definition LIKE N'%' + @what + N'%'
UNION ALL
SELECT N'JOB_STEP', step_name
FROM msdb.dbo.sysjobsteps
WHERE command LIKE N'%' + @what + N'%'
ORDER BY Kind, name;` },
      { h: 'По списку зависимостей — точнее, но без динамического SQL', write: true, setup: `CREATE VIEW vOverdue AS SELECT l.LoanID, c.LastName FROM dbo.Loans l JOIN dbo.Clients c ON c.ClientID = l.ClientID;
GO
CREATE PROCEDURE dbo.LoanCount AS SELECT COUNT(*) FROM dbo.Loans;`, sql: `SELECT OBJECT_NAME(referencing_id) AS UsedBy
FROM sys.sql_expression_dependencies
WHERE referenced_entity_name = N'Loans'
ORDER BY UsedBy;` }
    ],
    tips: ['Подчёркивание в <code>LIKE</code> — это «любой символ». Для точного поиска <code>Client_ID</code> пишите <code>Client[_]ID</code>.', 'Код с <code>WITH ENCRYPTION</code> поиск не увидит: его <code>definition</code> — <code>NULL</code>.'],
    see: ['sys-sql-modules', 'sys-dependencies', 'dependencies', 'sp-rename', 'sp-add-jobstep'], lesson: 'm22l1', page: 'system-catalog-views/sys-sql-modules-transact-sql' });

  A({ id: 'recipe-blocking', order: 14, title: 'Рецепт: кто кого блокирует', aka: ['всё висит', 'цепочка блокировок', 'главный блокировщик', 'blocked by', 'найти виновника'],
    short: 'Цепочка блокировок: кто первый держит, кто за ним ждёт и сколько',
    syntax: 'sys.dm_exec_requests.blocking_session_id   -- кто мешает этому запросу\nKILL номер_сеанса                          -- крайняя мера',
    body: '<p>Ищите начало цепочки: сеанс, который держит других, но сам никого не ждёт. Остальные — жертвы, снимать их бесполезно.</p><p>Часто виновник — спящий сеанс с открытой транзакцией. В <code>sys.dm_exec_requests</code> его нет, поэтому запрос идёт и в <code>sys.dm_exec_sessions</code>.</p>',
    examples: [
      { h: 'Начало цепочки', sql: `SELECT s.session_id, s.login_name, s.host_name, s.program_name, s.status,
    s.open_transaction_count AS OpenTran, t.text AS LastCommand
FROM sys.dm_exec_sessions s
JOIN sys.dm_exec_connections c ON c.session_id = s.session_id
CROSS APPLY sys.dm_exec_sql_text(c.most_recent_sql_handle) t
WHERE s.session_id IN (SELECT blocking_session_id FROM sys.dm_exec_requests)
  AND NOT EXISTS (SELECT 1 FROM sys.dm_exec_requests r
                  WHERE r.session_id = s.session_id AND r.blocking_session_id <> 0);`, note: 'Касса начала транзакцию, изменила заказ и не завершила её. С этим человеком и надо поговорить.' },
      { h: 'Вся цепочка деревом', sql: `WITH ch AS (
    SELECT DISTINCT r.blocking_session_id AS sid, 0 AS Lvl,
        CAST(r.blocking_session_id AS varchar(200)) AS Path
    FROM sys.dm_exec_requests r
    WHERE r.blocking_session_id <> 0
      AND r.blocking_session_id NOT IN (SELECT session_id FROM sys.dm_exec_requests WHERE blocking_session_id <> 0)
    UNION ALL
    SELECT CAST(r.session_id AS smallint), ch.Lvl + 1,
        CAST(ch.Path + ' > ' + CAST(r.session_id AS varchar(10)) AS varchar(200))
    FROM sys.dm_exec_requests r
    JOIN ch ON r.blocking_session_id = ch.sid
)
SELECT ch.Path, s.login_name, s.program_name, r.wait_type, r.wait_time / 1000 AS WaitSec
FROM ch
JOIN sys.dm_exec_sessions s ON s.session_id = ch.sid
LEFT JOIN sys.dm_exec_requests r ON r.session_id = ch.sid
ORDER BY ch.Path;` },
      { h: 'Снять виновника', write: true, sql: `KILL 58;
SELECT COUNT(*) AS StillWaiting
FROM sys.dm_exec_requests
WHERE blocking_session_id <> 0;`, note: 'Незавершённая транзакция сеанса 58 откатилась, очередь рассосалась. Сначала попробуйте договориться: человек потеряет несохранённую работу.' }
    ],
    tips: ['Хотите ловить такие случаи без дежурства — задайте параметр <code>blocked process threshold (s)</code> и сеанс Extended Events на событие <code>blocked_process_report</code>.', 'Повторяется каждый день — лечите причину: короткие транзакции, индекс под условие <code>UPDATE</code>, чтение по версиям строк (RCSI).'],
    see: ['find-blocker', 'kill', 'dm-exec-requests', 'dm-tran-locks', 'read-committed-snapshot', 'everything-slow'], lesson: 'm31l3', page: 'performance/monitor-and-tune-for-performance' });

  A({ id: 'recipe-heavy-queries', order: 15, title: 'Рецепт: самые тяжёлые запросы', aka: ['топ запросов', 'что грузит процессор', 'самые долгие запросы', 'top cpu queries'],
    short: 'Запросы, которые больше всех съели процессора, чтений и времени',
    syntax: 'sys.dm_exec_query_stats s\nCROSS APPLY sys.dm_exec_sql_text(s.sql_handle) t\nORDER BY s.total_worker_time DESC',
    body: `<p>По чему сортировать, зависит от жалобы:</p>
<ul><li>процессор загружен на 100% — <code>total_worker_time</code>;</li>
<li>диск не справляется, памяти мало — <code>total_logical_reads</code>;</li>
<li>пользователи ждут — <code>total_elapsed_time</code> и среднее на одно выполнение.</li></ul>`,
    examples: [
      { h: 'Топ-10', sql: `SELECT AccountID, SUM(Amount) AS Total FROM Transactions GROUP BY AccountID HAVING SUM(Amount) > 900000;
SELECT COUNT(*) AS Cnt FROM Clients WHERE City = N'Ош';

SELECT TOP (10)
    s.execution_count AS Runs,
    s.total_worker_time / 1000 AS CpuMs,
    s.total_worker_time / 1000 / s.execution_count AS AvgCpuMs,
    s.total_logical_reads AS Reads,
    s.total_logical_reads / s.execution_count AS AvgReads,
    SUBSTRING(t.text, s.statement_start_offset / 2 + 1,
        (IIF(s.statement_end_offset = -1, DATALENGTH(t.text), s.statement_end_offset)
         - s.statement_start_offset) / 2 + 1) AS Query
FROM sys.dm_exec_query_stats s
CROSS APPLY sys.dm_exec_sql_text(s.sql_handle) t
ORDER BY s.total_logical_reads DESC;` },
      { h: 'По процедурам', write: true, setup: `CREATE PROCEDURE dbo.AccountTurnover @AccountID int AS SELECT SUM(Amount) AS Total FROM dbo.Transactions WHERE AccountID = @AccountID;`, sql: `EXEC dbo.AccountTurnover 1001;
EXEC dbo.AccountTurnover 1005;

SELECT OBJECT_NAME(object_id, database_id) AS ProcName, execution_count,
    total_logical_reads / execution_count AS AvgReads, last_execution_time
FROM sys.dm_exec_procedure_stats
ORDER BY total_logical_reads DESC;` }
    ],
    tips: ['Счётчики живут, пока план в памяти. После перезапуска или нехватки памяти список начинается заново.', 'Нужно «что изменилось со вчера» — это работа для Query Store.'],
    see: ['dm-exec-query-stats', 'query-store-admin', 'slow-query-checklist', 'everything-slow'], lesson: 'm31l4', page: 'system-dynamic-management-objects/sys-dm-exec-query-stats-transact-sql' });

  A({ id: 'recipe-db-description', order: 16, title: 'Рецепт: описание базы в одном запросе', aka: ['документация базы', 'словарь данных', 'выгрузить структуру', 'описание столбцов', 'data dictionary'],
    short: 'Таблица «таблица — столбец — тип — ключ — на что ссылается» для документации',
    syntax: 'sys.tables + sys.columns + ключи + sys.extended_properties',
    body: '<p>Результат копируют в Excel и отдают новому сотруднику. Понятные описания столбцов хранят прямо в базе — в расширенных свойствах <code>MS_Description</code>.</p>',
    examples: [
      { h: 'Словарь данных', sql: `SELECT t.name AS TableName, c.column_id AS N, c.name AS ColumnName,
    TYPE_NAME(c.user_type_id) AS TypeName,
    IIF(c.is_nullable = 1, N'', N'да') AS Required,
    IIF(pk.column_id IS NULL, '', 'PK') AS PK,
    ISNULL(OBJECT_NAME(fk.referenced_object_id), '') AS RefersTo
FROM sys.tables t
JOIN sys.columns c ON c.object_id = t.object_id
LEFT JOIN (
    SELECT ic.object_id, ic.column_id
    FROM sys.indexes i
    JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
    WHERE i.is_primary_key = 1
) pk ON pk.object_id = c.object_id AND pk.column_id = c.column_id
LEFT JOIN sys.foreign_key_columns fk ON fk.parent_object_id = c.object_id AND fk.parent_column_id = c.column_id
ORDER BY t.name, c.column_id;` },
      { h: 'Описания столбцов', write: true, sql: `EXEC sys.sp_addextendedproperty @name = N'MS_Description',
    @value = N'Дней просрочки на сегодня. 0 — платит вовремя',
    @level0type = N'SCHEMA', @level0name = N'dbo',
    @level1type = N'TABLE',  @level1name = N'Loans',
    @level2type = N'COLUMN', @level2name = N'DaysOverdue';

SELECT OBJECT_NAME(major_id) AS TableName, COL_NAME(major_id, minor_id) AS ColumnName, value
FROM sys.extended_properties
WHERE name = N'MS_Description';`, note: 'Эти описания показывают SSMS и многие программы для документирования.' }
    ],
    see: ['extended-properties', 'sys-columns', 'recipe-foreign-keys', 'information-schema'], lesson: 'm18l4', page: 'system-catalog-views/querying-the-sql-server-system-catalog-faq' });

  A({ id: 'recipe-find-value', order: 17, title: 'Рецепт: в какой таблице лежит это значение', aka: ['поиск значения по всей базе', 'найти текст во всех таблицах', 'откуда программа берёт цифру'],
    short: 'Найти слово или номер во всех текстовых столбцах всех таблиц',
    syntax: "-- для каждого текстового столбца собирается и выполняется\nSELECT N'таблица.столбец', COUNT(*) FROM таблица WHERE столбец LIKE @what",
    body: '<p>Спасает, когда документации нет, а на экране программы видно значение. Скрипт сам собирает запросы по списку столбцов из каталога.</p><div class="warn"><b>Осторожно</b>Каждая таблица читается целиком. На рабочей базе запускайте вечером или на копии.</div>',
    examples: [
      { h: 'Где встречается «Каракол»', sql: `DECLARE @what nvarchar(100) = N'%Каракол%', @sql nvarchar(max);

SELECT @sql = STRING_AGG(CAST(
        N'SELECT N''' + t.name + N'.' + c.name + N''' AS Place, COUNT(*) AS Cnt FROM '
        + QUOTENAME(SCHEMA_NAME(t.schema_id)) + N'.' + QUOTENAME(t.name)
        + N' WHERE ' + QUOTENAME(c.name) + N' LIKE @w' AS nvarchar(max)), N' UNION ALL ')
FROM sys.tables t
JOIN sys.columns c ON c.object_id = t.object_id
WHERE TYPE_NAME(c.user_type_id) IN ('nvarchar', 'varchar', 'nchar', 'char');

SET @sql = N'SELECT Place, Cnt FROM (' + @sql + N') x WHERE Cnt > 0 ORDER BY Cnt DESC;';
EXEC sp_executesql @sql, N'@w nvarchar(100)', @w = @what;` }
    ],
    tips: ['Искомое передаётся параметром, а имена таблиц берутся из каталога и оборачиваются в <code>QUOTENAME</code>. Так нельзя сломать запрос кавычкой в тексте.'],
    see: ['dynamic-sql', 'quotename', 'recipe-find-column', 'like'], lesson: 'm21l4', page: 'system-stored-procedures/sp-executesql-transact-sql' });
})();
