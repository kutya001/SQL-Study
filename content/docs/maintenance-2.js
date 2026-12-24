/* Справочник, раздел «Обслуживание», часть 2: память, журнал, наблюдение, порядок разбора.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js maintenance */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/', DB = 't-sql/database-console-commands/', RD = 'relational-databases/';
  function A(d) { d.cat = 'maintenance'; d.link = L + d.page; delete d.page; DOCS.add(d); }

  A({ id: 'dbcc-freeproccache', title: 'DBCC FREEPROCCACHE, DROPCLEANBUFFERS', aka: ['очистить кэш планов', 'удалить план', 'очистить память', 'CLEAR PROCEDURE_CACHE', 'холодный запуск'],
    short: 'Удаляет планы запросов или страницы данных из памяти',
    syntax: `DBCC FREEPROCCACHE [(plan_handle | sql_handle | 'пул')]     -- планы всего сервера или один
ALTER DATABASE SCOPED CONFIGURATION CLEAR PROCEDURE_CACHE   -- планы текущей базы (с 2016)
DBCC DROPCLEANBUFFERS                                       -- страницы данных: только для опытов`,
    params: [
      ['без аргумента', 'все планы сервера. Следующие минуты процессор занят тем, что строит их заново'],
      ['(plan_handle)', 'один план — то, что нужно при «застрявшем» плохом плане'],
      ['DROPCLEANBUFFERS', 'следующий запрос прочитает всё с диска. Делают на тестовом сервере, после <code>CHECKPOINT</code>']
    ],
    examples: [
      { h: 'Выбросить один план', sql: `SELECT COUNT(*) AS Cnt FROM Transactions WHERE Category = N'Продукты';

DECLARE @h varbinary(64);
SELECT TOP (1) @h = s.plan_handle
FROM sys.dm_exec_query_stats s CROSS APPLY sys.dm_exec_sql_text(s.sql_handle) t
WHERE t.text LIKE N'%Продукты%' AND t.text NOT LIKE N'%dm_exec%';
DBCC FREEPROCCACHE (@h);` },
      { h: 'Планы только этой базы', noRun: true, sql: `USE Bank;
ALTER DATABASE SCOPED CONFIGURATION CLEAR PROCEDURE_CACHE;` }
    ],
    tips: ['На рабочем сервере целиком кэш не чистят: можно устроить тормоза всем, пытаясь помочь одному запросу.', 'Помогло? Причина осталась — почти всегда это подобранный под чужие параметры план. Он вернётся.'],
    see: ['dm-exec-query-stats', 'parameter-sniffing', 'option-recompile', 'query-store-admin'], lesson: 'm31l4', page: DB + 'dbcc-freeproccache-transact-sql' });

  A({ id: 'dbcc-sqlperf', title: 'DBCC SQLPERF', aka: ['LOGSPACE', 'сколько занят журнал', 'место в журналах всех баз', 'обнулить ожидания'],
    short: 'Заполненность журналов всех баз; сброс счётчиков ожиданий',
    syntax: "DBCC SQLPERF (LOGSPACE)\nDBCC SQLPERF ('sys.dm_os_wait_stats', CLEAR)",
    params: [
      ['Log Size (MB)', 'размер файла журнала'],
      ['Log Space Used (%)', 'сколько занято'],
      ['CLEAR', 'обнулить счётчики ожиданий, чтобы измерить свежий промежуток']
    ],
    examples: [
      { h: 'Журналы всех баз', sql: 'DBCC SQLPERF (LOGSPACE);' },
      { h: 'Сохранить в таблицу и найти полные', sql: `CREATE TABLE #log (Db sysname, SizeMB float, UsedPct float, Status int);
INSERT INTO #log EXEC (N'DBCC SQLPERF (LOGSPACE) WITH NO_INFOMSGS');
SELECT l.Db, CAST(l.SizeMB AS decimal(10, 1)) AS SizeMB, CAST(l.UsedPct AS decimal(5, 1)) AS UsedPct, d.log_reuse_wait_desc
FROM #log l JOIN sys.databases d ON d.name = l.Db
ORDER BY l.UsedPct DESC, l.Db;` }
    ],
    see: ['dm-db-log-space-usage', 'log-full', 'backup-log', 'dm-os-wait-stats'], lesson: 'm30l1', page: DB + 'dbcc-sqlperf-transact-sql' });

  A({ id: 'dbcc-opentran', title: 'DBCC OPENTRAN', aka: ['самая старая транзакция', 'незакрытая транзакция', 'что держит журнал'],
    short: 'Показывает самую старую открытую транзакцию базы',
    syntax: 'DBCC OPENTRAN [(база)] [WITH TABLERESULTS] [, NO_INFOMSGS]',
    params: [
      ['SPID', 'номер сеанса — его и ищут'],
      ['Start time', 'когда началась'],
      ['WITH TABLERESULTS', 'в виде таблицы']
    ],
    body: '<p>Одна забытая транзакция не даёт освободить журнал целиком: всё, что записано после её начала, приходится хранить. База растёт, а <code>log_reuse_wait_desc</code> показывает <code>ACTIVE_TRANSACTION</code>.</p>',
    examples: [
      { h: 'Кто держит базу Shop', sql: 'DBCC OPENTRAN (Shop);' },
      { h: 'Моя собственная', write: true, sql: `BEGIN TRANSACTION;
UPDATE Accounts SET Balance = Balance WHERE AccountID = 1001;
DBCC OPENTRAN;
ROLLBACK;` }
    ],
    see: ['dm-tran-active', 'log-full', 'recipe-blocking', 'kill'], lesson: 'm31l3', page: DB + 'dbcc-opentran-transact-sql' });

  A({ id: 'kill', title: 'KILL', aka: ['завершить сеанс', 'убить процесс', 'снять зависший запрос', 'WITH STATUSONLY', 'откат идёт долго'],
    short: 'Завершает чужой сеанс и отменяет его незаконченную транзакцию',
    syntax: 'KILL номер_сеанса\nKILL номер_сеанса WITH STATUSONLY      -- сколько осталось отката',
    params: [
      ['номер_сеанса', 'из <code>sp_who2</code> или <code>sys.dm_exec_sessions</code>. Свой завершить нельзя (ошибка 6104)'],
      ['WITH STATUSONLY', 'только показать ход отката, ничего не завершая']
    ],
    body: '<p>Всё, что сеанс не успел зафиксировать, отменяется. Большая правка на два часа может откатываться столько же и дольше, и ускорить это нельзя. Перезапуск службы не поможет: откат продолжится при запуске, а база в это время будет закрыта.</p>',
    examples: [
      { h: 'Посмотреть и снять', write: true, sql: `SELECT session_id, login_name, program_name, open_transaction_count
FROM sys.dm_exec_sessions WHERE session_id = 58;
KILL 58;
SELECT COUNT(*) AS StillHere FROM sys.dm_exec_sessions WHERE session_id = 58;` },
      { h: 'Такого сеанса нет', write: true, expectError: true, sql: 'KILL 999;' }
    ],
    tips: ['Между «посмотрел» и «снял» номер мог достаться другому человеку. Проверяйте логин перед самой командой.', 'Право: <code>ALTER ANY CONNECTION</code> или роль <code>processadmin</code>.'],
    see: ['recipe-blocking', 'sp-who2', 'dbcc-opentran', 'rollback'], lesson: 'm31l3', page: 't-sql/language-elements/kill-transact-sql' });

  A({ id: 'trace-flags', title: 'Флаги трассировки: DBCC TRACEON', aka: ['trace flag', 'TRACEON', 'TRACESTATUS', '1222', '3226', '4199', 'параметр запуска -T'],
    short: 'Скрытые переключатели сервера: включить, посмотреть, самые нужные',
    syntax: `DBCC TRACEON (номер [, …] [, -1])       -- -1: для всего сервера, иначе только сеанс
DBCC TRACEOFF (номер [, -1])
DBCC TRACESTATUS (-1)                    -- что включено
-T1222                                   -- параметр запуска службы: переживёт перезапуск`,
    params: [
      ['1222', 'записывать подробности взаимоблокировок в журнал ошибок. Сейчас это же есть в сеансе <code>system_health</code>'],
      ['3226', 'не засорять журнал ошибок сообщениями об удачных копиях'],
      ['4199', 'включить исправления оптимизатора из накопительных обновлений'],
      ['9481', 'старая модель оценки числа строк (как в SQL Server 2012)'],
      ['1117, 1118', 'для tempdb. С SQL Server 2016 не нужны: такое поведение у tempdb по умолчанию'],
      ['2371', 'частое обновление статистики. С уровнем совместимости 130 не нужен']
    ],
    body: '<p>Включённое командой пропадёт при перезапуске. Чтобы осталось, добавляют параметр <code>-T</code> в SQL Server Configuration Manager.</p>',
    examples: [
      { h: 'Включить, проверить, выключить', write: true, sql: `DBCC TRACEON (3226, -1) WITH NO_INFOMSGS;
DBCC TRACESTATUS (-1) WITH NO_INFOMSGS;
DBCC TRACEOFF (3226, -1) WITH NO_INFOMSGS;` },
      { h: 'Вместо флага — подсказка одному запросу', sql: `SELECT City, COUNT(*) AS Clients
FROM Clients
GROUP BY City
OPTION (USE HINT ('FORCE_LEGACY_CARDINALITY_ESTIMATION'));`, note: 'То же, что флаг 9481, но без прав администратора и только здесь.' }
    ],
    tips: ['Не включайте флаг, потому что «так советуют в интернете». Запишите, какой, зачем и когда включили.', 'Многое теперь настраивается для одной базы: <code>ALTER DATABASE SCOPED CONFIGURATION</code>.'],
    see: ['scoped-configuration', 'error-log', 'configuration-manager', 'deadlock'], lesson: 'm31l4', page: DB + 'dbcc-traceon-trace-flags-transact-sql' });

  A({ id: 'error-log', title: 'Журнал ошибок: sp_readerrorlog', aka: ['ERRORLOG', 'xp_readerrorlog', 'журнал SQL Server', 'sp_cycle_errorlog', 'почему сервер перезапустился', 'неудачные входы'],
    short: 'Читает журнал событий сервера: запуск, ошибки, неудачные входы, копии',
    syntax: `EXEC sp_readerrorlog [номер_файла] [, 1 | 2] [, N'текст'] [, N'второй текст']
EXEC sp_cycle_errorlog                       -- начать новый файл

RAISERROR (N'сообщение', 10, 1) WITH LOG     -- записать своё`,
    params: [
      ['номер_файла', '0 — текущий, 1 — предыдущий и так далее. По умолчанию хранится 6 старых'],
      ['1 | 2', '1 — журнал SQL Server, 2 — журнал Agent'],
      ['тексты', 'показать только строки, где есть первый (и второй) текст']
    ],
    body: '<p>Обычный текстовый файл <code>ERRORLOG</code> в папке <code>Log</code> экземпляра. Это <b>не</b> журнал транзакций. Если сервер не запускается, откройте файл Блокнотом: причина почти всегда в последних строках.</p>',
    examples: [
      { h: 'Почему не пускает', sql: `EXEC sp_readerrorlog 0, 1, N'Login failed';`, note: 'Настоящая причина ошибки 18456 видна только здесь.' },
      { h: 'Когда сервер запускался', sql: `EXEC sp_readerrorlog 0, 1, N'ready for client connections';` },
      { h: 'Записать своё событие', write: true, sql: `RAISERROR (N'Загрузка курсов: нет файла за сегодня', 16, 1) WITH LOG;`, expectError: true }
    ],
    tips: ['Новый файл начинается при каждом перезапуске. На сервере, который не перезапускали год, файл огромный: раз в неделю выполняйте <code>sp_cycle_errorlog</code> заданием.', 'Увеличьте число хранимых файлов до 30: шесть перезапусков за ночь сотрут всё важное.'],
    see: ['login-18456-states', 'extended-events', 'alerts', 'raiserror'], lesson: 'm31l4', page: RD + 'system-stored-procedures/sp-readerrorlog-transact-sql' });

  A({ id: 'extended-events', title: 'Extended Events — расширенные события', aka: ['XEvents', 'CREATE EVENT SESSION', 'поймать медленный запрос', 'замена Profiler', 'system_health', 'поймать взаимоблокировку'],
    short: 'Записывает выбранные события сервера: медленные запросы, блокировки, ошибки',
    syntax: `CREATE EVENT SESSION имя ON SERVER
ADD EVENT sqlserver.событие
    (ACTION (sqlserver.sql_text, sqlserver.username, …)
     WHERE условие)
ADD TARGET package0.event_file (SET filename = N'путь.xel', max_file_size = 50)
WITH (STARTUP_STATE = ON);

ALTER EVENT SESSION имя ON SERVER STATE = { START | STOP }
DROP EVENT SESSION имя ON SERVER`,
    params: [
      ['sql_statement_completed', 'команда закончилась: длительность, чтения, текст'],
      ['rpc_completed, sql_batch_completed', 'вызов процедуры из программы, пакет целиком'],
      ['xml_deadlock_report', 'взаимоблокировка'],
      ['blocked_process_report', 'долгая блокировка (нужен параметр <code>blocked process threshold</code>)'],
      ['error_reported', 'любая ошибка'],
      ['ACTION', 'что добавить: кто, откуда, какой текст'],
      ['WHERE', 'отбор. <b>Обязателен</b>: без него запишется всё'],
      ['duration', 'в микросекундах: 1 000 000 — одна секунда']
    ],
    body: '<p>Пришли на смену Profiler и почти не нагружают сервер. Сеанс <code>system_health</code> уже работает на каждом сервере и хранит взаимоблокировки и тяжёлые ошибки — часто нужное уже записано.</p>',
    examples: [
      { h: 'Поймать запросы дольше миллисекунды', write: true, sql: `CREATE EVENT SESSION SlowQueries ON SERVER
ADD EVENT sqlserver.sql_statement_completed
    (ACTION (sqlserver.sql_text, sqlserver.username)
     WHERE duration > 1000)
ADD TARGET package0.event_file (SET filename = N'C:\\SQL\\Log\\Slow.xel', max_file_size = 50);
ALTER EVENT SESSION SlowQueries ON SERVER STATE = START;

SELECT Category, SUM(Amount) AS Total FROM Transactions GROUP BY Category HAVING SUM(Amount) > 1500000;

SELECT x.e.value('(event/data[@name="duration"]/value)[1]', 'bigint') / 1000.0 AS Ms,
    x.e.value('(event/data[@name="logical_reads"]/value)[1]', 'bigint') AS Reads,
    x.e.value('(event/data[@name="statement"]/value)[1]', 'nvarchar(max)') AS Statement
FROM (SELECT CAST(event_data AS xml) AS e
      FROM sys.fn_xe_file_target_read_file('C:\\SQL\\Log\\Slow*.xel', NULL, NULL, NULL)) x;

DROP EVENT SESSION SlowQueries ON SERVER;`, note: 'На рабочем сервере начинайте с 1–5 секунд: duration > 1000000.' },
      { h: 'Взаимоблокировки, которые уже записаны', noRun: true, sql: `SELECT CAST(event_data AS xml) AS DeadlockReport
FROM sys.fn_xe_file_target_read_file('system_health*.xel', NULL, NULL, NULL)
WHERE object_name = 'xml_deadlock_report';`, note: 'Файл .xel удобнее открыть в SSMS: двойной щелчок, есть фильтр и группировка.' }
    ],
    tips: ['Право: <code>ALTER ANY EVENT SESSION</code>, а с SQL Server 2022 есть и более узкие.', 'Поймали что искали — остановите сеанс. Забытый сеанс без отбора съедает диск.'],
    see: ['query-store-admin', 'deadlock', 'error-log', 'everything-slow'], lesson: 'm31l4', page: RD + 'extended-events/extended-events' });

  A({ id: 'query-store-admin', title: 'Query Store: включить, настроить, посмотреть', aka: ['хранилище запросов', 'история запросов', 'план изменился', 'force plan', 'sp_query_store_force_plan', 'что изменилось со вчера'],
    short: 'История запросов и планов внутри базы: найти, что стало медленнее, и вернуть старый план',
    syntax: `ALTER DATABASE база SET QUERY_STORE = ON
    (OPERATION_MODE = READ_WRITE, MAX_STORAGE_SIZE_MB = 1000,
     QUERY_CAPTURE_MODE = AUTO, CLEANUP_POLICY = (STALE_QUERY_THRESHOLD_DAYS = 30))

EXEC sp_query_store_force_plan @query_id = …, @plan_id = …
EXEC sp_query_store_unforce_plan @query_id = …, @plan_id = …`,
    params: [
      ['sys.query_store_query_text', 'текст запроса'],
      ['sys.query_store_query', 'запрос'],
      ['sys.query_store_plan', 'его планы. Несколько планов у одного запроса — ищите, какой лучше'],
      ['sys.query_store_runtime_stats', 'сколько раз и как долго — по промежуткам времени. Время в микросекундах'],
      ['QUERY_CAPTURE_MODE = AUTO', 'не записывать разовую мелочь'],
      ['actual_state_desc', 'стало <code>READ_ONLY</code> — кончилось отведённое место, запись остановилась']
    ],
    body: '<p>В отличие от представлений <code>dm_exec_…</code>, переживает перезапуск сервера и хранит историю. В SQL Server 2022 включено само для новых баз, в старых базах включают вручную. В SSMS есть готовые отчёты: «Запросы с ухудшенной производительностью», «Самые ресурсоёмкие запросы».</p>',
    examples: [
      { h: 'Включить и увидеть самые тяжёлые', write: true, sql: `ALTER DATABASE Bank SET QUERY_STORE = ON (OPERATION_MODE = READ_WRITE, QUERY_CAPTURE_MODE = ALL);
GO
SELECT SUM(Amount) AS S FROM Transactions WHERE YEAR(TransDate) = 2026;
SELECT COUNT(*) AS C FROM Clients WHERE City = N'Ош';
GO
SELECT TOP (5) q.query_id, p.plan_id, r.count_executions AS Runs,
    CAST(r.avg_duration / 1000 AS decimal(10, 2)) AS AvgMs, CAST(r.avg_logical_io_reads AS int) AS AvgReads,
    t.query_sql_text
FROM sys.query_store_query q
JOIN sys.query_store_query_text t ON t.query_text_id = q.query_text_id
JOIN sys.query_store_plan p ON p.query_id = q.query_id
JOIN sys.query_store_runtime_stats r ON r.plan_id = p.plan_id
ORDER BY r.avg_logical_io_reads DESC;` },
      { h: 'Работает ли хранилище', write: true, setup: 'ALTER DATABASE Bank SET QUERY_STORE = ON;', sql: `SELECT actual_state_desc, current_storage_size_mb, max_storage_size_mb,
    query_capture_mode_desc, stale_query_threshold_days
FROM sys.database_query_store_options;` },
      { h: 'Закрепить хороший план', write: true, setup: `ALTER DATABASE Bank SET QUERY_STORE = ON (QUERY_CAPTURE_MODE = ALL);
SELECT SUM(Amount) FROM Transactions WHERE AccountID = 1001;`, sql: `DECLARE @q bigint, @p bigint;
SELECT TOP (1) @q = query_id, @p = plan_id FROM sys.query_store_plan ORDER BY plan_id;
EXEC sp_query_store_force_plan @query_id = @q, @plan_id = @p;
SELECT plan_id, is_forced_plan FROM sys.query_store_plan WHERE plan_id = @p;`, note: 'Скорая помощь, а не лечение. Запишите закреплённые планы и вернитесь к ним через месяц.' }
    ],
    tips: ['Перед обновлением сервера или уровня совместимости включите хранилище на неделю раньше: будет с чем сравнить.'],
    see: ['query-store', 'recipe-heavy-queries', 'parameter-sniffing', 'compatibility-level', 'upgrade'], lesson: 'm31l4', since: '2016', page: RD + 'performance/manage-the-query-store' });

  A({ id: 'maintenance-plan', title: 'План обслуживания: что делать и как часто', aka: ['регламентные работы', 'расписание обслуживания', 'обязанности администратора', 'maintenance plan', 'ночные задания'],
    short: 'Расписание работ администратора: каждый день, неделю, месяц',
    syntax: `SSMS → Управление → Планы обслуживания         -- мастер, без кода
или задания SQL Server Agent с готовыми скриптами  -- гибче`,
    body: `<table><tr><th>Когда</th><th>Что</th></tr>
<tr><td>Каждые 15 минут</td><td>копия журнала рабочих баз</td></tr>
<tr><td>Каждую ночь</td><td>разностная или полная копия, статистика, проверка, что вчерашние задания прошли</td></tr>
<tr><td>Каждую неделю</td><td><code>DBCC CHECKDB</code>, полная копия, индексы по замерам, свободное место на дисках</td></tr>
<tr><td>Каждый месяц</td><td>пробное восстановление, чистка истории msdb, размеры таблиц, список администраторов</td></tr>
<tr><td>Раз в квартал</td><td>обновления SQL Server, проверка прав, сверка настроек</td></tr></table>
<p>Порядок ночью: проверка целостности → копия → статистика и индексы. Если проверка нашла порчу, старые копии удалять нельзя.</p>`,
    examples: [
      { h: 'Что сегодня ночью не прошло', write: true, setup: `EXEC msdb.dbo.sp_add_job @job_name = N'Ночная проверка';
EXEC msdb.dbo.sp_add_jobstep @job_name = N'Ночная проверка', @step_name = N'CHECKDB', @command = N'DBCC CHECKDB (NoSuchDb)', @database_name = N'master';
EXEC msdb.dbo.sp_add_jobserver @job_name = N'Ночная проверка';
EXEC msdb.dbo.sp_start_job @job_name = N'Ночная проверка';`, sql: `SELECT j.name, h.step_name, h.run_date, h.message
FROM msdb.dbo.sysjobhistory h
JOIN msdb.dbo.sysjobs j ON j.job_id = h.job_id
WHERE h.run_status = 0 AND h.step_id > 0
ORDER BY h.instance_id DESC;`, note: 'Утро администратора начинается с этого запроса — или с письма от него.' }
    ],
    tips: ['Мастер планов обслуживания не умеет выбирать индексы по фрагментации так же хорошо, как готовые скрипты, но для маленьких баз его хватает.', 'Не ставьте в план «Сжатие базы». Кнопка есть, а пользы нет.'],
    see: ['backup-plan', 'dbcc-checkdb', 'index-maintenance', 'sp-add-job', 'job-history', 'shrink-warning'], lesson: 'm31l1', page: RD + 'maintenance-plans/maintenance-plans' });

  A({ id: 'everything-slow', order: 4, title: '«Всё тормозит»: порядок разбора', aka: ['сервер тормозит', 'медленно работает программа', 'с чего начать', 'диагностика производительности'],
    short: 'Семь шагов от «сейчас всё висит» до причины — с запросами',
    syntax: `1. Все или один?            → один пользователь = его запрос или сеть
2. Блокировки?              → sys.dm_exec_requests, blocking_session_id
3. Что выполняется сейчас?  → самые долгие запросы
4. Чего ждут?               → wait_type
5. Процессор, память, диск  → счётчики
6. Что изменилось?          → обновление, статистика, план, новые данные
7. Что было вчера?          → Query Store`,
    params: [
      ['LCK_M_…', 'блокировка: ищите начало цепочки'],
      ['PAGEIOLATCH_…', 'чтение с диска: нет индекса или мало памяти'],
      ['WRITELOG', 'диск журнала'],
      ['ASYNC_NETWORK_IO', 'программа не успевает забирать строки: дело не в сервере'],
      ['RESOURCE_SEMAPHORE', 'огромным запросам не хватает памяти'],
      ['CXPACKET', 'смотрите, какой запрос читает столько, что его распараллелили'],
      ['runnable без ожидания', 'не хватает процессора']
    ],
    examples: [
      { h: 'Шаги 2–4 одним запросом', sql: `SELECT r.session_id, s.login_name, s.program_name, r.status, r.command,
    r.wait_type, r.wait_time / 1000 AS WaitSec, r.blocking_session_id AS BlockedBy,
    r.total_elapsed_time / 1000 AS TotalSec, r.logical_reads, t.text
FROM sys.dm_exec_requests r
JOIN sys.dm_exec_sessions s ON s.session_id = r.session_id
CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) t
WHERE s.is_user_process = 1 AND r.session_id <> @@SPID
ORDER BY r.wait_time DESC;`, note: 'Два запроса стоят в очереди за сеансом 58. Дальше — рецепт «Кто кого блокирует».' },
      { h: 'Шаг 5: память и очередь', sql: `SELECT counter_name, cntr_value
FROM sys.dm_os_performance_counters
WHERE counter_name IN ('Page life expectancy', 'Memory Grants Pending', 'Processes blocked', 'User Connections');

SELECT total_physical_memory_kb / 1024 AS TotalMB, available_physical_memory_kb / 1024 AS FreeMB, system_memory_state_desc
FROM sys.dm_os_sys_memory;` },
      { h: 'Шаг 6: свежа ли статистика', sql: `SELECT TOP (5) OBJECT_NAME(s.object_id) AS TableName, s.name, p.last_updated, p.rows, p.modification_counter
FROM sys.stats s
JOIN sys.tables t ON t.object_id = s.object_id
CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) p
ORDER BY p.last_updated;` }
    ],
    tips: ['Перезапуск сервера «лечит» на полчаса и стирает все улики. Сначала сохраните результаты этих запросов.', 'Не меняйте пять настроек сразу. Одна правка — один замер.', 'Сервер не отвечает совсем — попробуйте аварийное подключение администратора: <code>admin:ИМЯ_СЕРВЕРА</code>.'],
    see: ['recipe-blocking', 'recipe-heavy-queries', 'dm-os-wait-stats', 'slow-query-checklist', 'query-store-admin', 'dedicated-admin-connection'], lesson: 'm31l4', page: RD + 'performance/monitor-and-tune-for-performance' });

  A({ id: 'disk-full', order: 5, title: '«Кончилось место»: порядок разбора', aka: ['диск заполнен', 'ошибка 1105', 'нет места на диске', 'could not allocate space', 'база выросла'],
    short: 'Найти, что заняло диск, освободить сейчас и не допустить завтра',
    syntax: `1. Какой диск и чьи файлы?      → sys.master_files + dm_os_volume_stats
2. Данные, журнал или tempdb?   → size по типам файлов
3. Журнал  → log_reuse_wait_desc, копия журнала
4. Данные  → самые большие таблицы, старые строки, сжатие
5. Не база → старые копии, файлы трассировок, дампы`,
    params: [
      ['1105', 'в файле данных нет места: кончился диск или достигнут <code>MAXSIZE</code>'],
      ['9002', 'полон журнал транзакций: отдельная статья'],
      ['1101, 1104', 'то же самое для tempdb и файловых групп']
    ],
    examples: [
      { h: 'Шаги 1–2: диски и файлы', sql: `SELECT v.volume_mount_point AS Disk, v.available_bytes / 1073741824 AS FreeGB,
    DB_NAME(f.database_id) AS Db, f.name, f.type_desc, f.size / 128 AS SizeMB,
    IIF(f.max_size = -1, N'до конца диска', CONCAT(CAST(f.max_size AS bigint) / 128, ' MB')) AS MaxSize
FROM sys.master_files f
CROSS APPLY sys.dm_os_volume_stats(f.database_id, f.file_id) v
ORDER BY f.size DESC, Db;` },
      { h: 'Шаг 4: кто вырос', sql: `SELECT TOP (5) t.name, SUM(s.reserved_page_count) * 8 / 1024.0 AS MB
FROM sys.dm_db_partition_stats s
JOIN sys.tables t ON t.object_id = s.object_id
GROUP BY t.name
ORDER BY MB DESC;` },
      { h: 'Быстрая помощь: файл на другом диске', write: true, sql: `ALTER DATABASE Bank ADD FILE (NAME = Bank2, FILENAME = 'D:\\SQL\\Data\\Bank2.ndf', SIZE = 1GB, FILEGROWTH = 256MB);
SELECT name, physical_name, size / 128 AS SizeMB FROM sys.database_files;` }
    ],
    tips: ['Удалили миллион строк, а место на диске не вернулось — так и должно быть: оно осталось внутри файла и пойдёт под новые строки.', 'Не удаляйте файл <code>.ldf</code>. Никогда. База после этого может не открыться.', 'Поставьте предупреждение, когда свободно меньше 15%: ночью в пятницу искать место неприятно.'],
    see: ['log-full', 'recipe-table-sizes', 'database-files-alter', 'data-compression', 'shrink-warning', 'err-1105'], lesson: 'm31l2', page: RD + 'errors-events/mssqlserver-1105-database-engine-error' });

  A({ id: 'log-full', order: 6, title: 'Журнал транзакций переполнен (9002)', aka: ['ошибка 9002', 'журнал заполнен из-за LOG_BACKUP', 'ldf огромный', 'как уменьшить журнал', 'log_reuse_wait_desc', 'ACTIVE_TRANSACTION'],
    short: 'Почему журнал не освобождается и что сделать для каждой причины',
    syntax: `SELECT name, log_reuse_wait_desc FROM sys.databases WHERE name = N'база'`,
    params: [
      ['LOG_BACKUP', 'давно не было копии журнала → <code>BACKUP LOG</code>. А если копии и не нужны — модель <code>SIMPLE</code>'],
      ['ACTIVE_TRANSACTION', 'кто-то держит транзакцию → <code>DBCC OPENTRAN</code>, потом разговор или <code>KILL</code>'],
      ['CHECKPOINT', 'обычное дело, пройдёт само; можно выполнить <code>CHECKPOINT</code>'],
      ['ACTIVE_BACKUP_OR_RESTORE', 'идёт копирование — подождать'],
      ['AVAILABILITY_REPLICA', 'вторичная реплика отстала или отключена'],
      ['REPLICATION', 'репликация или CDC не прочитали журнал: проверьте их задания'],
      ['NOTHING', 'ничего не мешает: место освободится само']
    ],
    body: '<p>Когда журнал полон и расти ему некуда, база продолжает читать, но не может записать ни строчки.</p>',
    examples: [
      { h: 'Довести до ошибки', write: true, expectError: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
ALTER DATABASE Bank MODIFY FILE (NAME = Bank_log, MAXSIZE = 10MB);`, sql: `UPDATE Transactions SET Description = REPLICATE(N'x', 100);
UPDATE Transactions SET Description = REPLICATE(N'y', 100);` },
      { h: 'Найти причину и устранить', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
UPDATE Transactions SET Description = REPLICATE(N'x', 100);`, sql: `SELECT d.log_reuse_wait_desc, u.used_log_space_in_percent
FROM sys.databases d CROSS JOIN sys.dm_db_log_space_usage u WHERE d.name = N'Bank';

BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\Bank_1.trn' WITH INIT;

SELECT d.log_reuse_wait_desc, u.used_log_space_in_percent
FROM sys.databases d CROSS JOIN sys.dm_db_log_space_usage u WHERE d.name = N'Bank';` }
    ],
    tips: ['Совет «переключи в SIMPLE и обратно» рвёт цепочку копий. После него сразу делайте полную копию — или не делайте так вовсе.', 'Одна огромная правка — разбейте на порции по 10–50 тысяч строк с копией журнала между ними.', 'Освободили — один раз верните файлу обычный размер через <code>SHRINKFILE</code>.'],
    see: ['backup-log', 'recovery-models', 'dbcc-opentran', 'dbcc-shrinkfile', 'batch-load', 'err-9002'], lesson: 'm30l1', page: RD + 'logs/troubleshoot-a-full-transaction-log-sql-server-error-9002' });
})();
