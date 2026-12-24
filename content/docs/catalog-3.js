/* Справочник, раздел «Служебные представления», часть 3: динамические представления sys.dm_* — чем занят сервер.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js catalog */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/system-dynamic-management-objects/';
  // Право на просмотр всего сервера: одинаково для большинства представлений
  var P = 'Нужно право <code>VIEW SERVER STATE</code>, а с SQL Server 2022 — <code>VIEW SERVER PERFORMANCE STATE</code>.';
  function A(d) { d.cat = 'catalog'; d.link = L + d.page; delete d.page; DOCS.add(d); }

  A({ id: 'dmv', order: 3, title: 'Динамические представления (DMV): обзор', aka: ['dm_', 'dynamic management views', 'мониторинг сервера', 'что происходит на сервере', 'карта DMV'],
    short: 'Представления sys.dm_*: сеансы, запросы, ожидания, блокировки, индексы, место',
    syntax: 'SELECT … FROM sys.dm_имя                     -- представление\nSELECT … FROM sys.dm_имя(параметры)          -- функция\nSELECT … FROM … CROSS APPLY sys.dm_имя(…)',
    params: [
      ['dm_exec_…', 'сеансы, запросы, планы: <code>sessions</code>, <code>requests</code>, <code>connections</code>, <code>query_stats</code>, <code>sql_text</code>, <code>query_plan</code>'],
      ['dm_os_…', 'сервер целиком: <code>wait_stats</code>, <code>waiting_tasks</code>, <code>performance_counters</code>, <code>sys_info</code>, <code>sys_memory</code>'],
      ['dm_tran_…', 'транзакции и блокировки: <code>locks</code>, <code>active_transactions</code>, <code>session_transactions</code>'],
      ['dm_db_…', 'внутри базы: <code>index_usage_stats</code>, <code>index_physical_stats</code>, <code>missing_index_…</code>, <code>log_space_usage</code>, <code>file_space_usage</code>'],
      ['dm_io_…', 'диск: <code>virtual_file_stats</code>'],
      ['dm_hadr_…', 'группы доступности Always On']
    ],
    body: `<p>Каталог <code>sys.tables</code> говорит, что в базе <b>есть</b>. Представления <code>dm_</code> говорят, что <b>происходит</b>: кто ждёт, что читается с диска, какие индексы работают.</p>
<p>Данные живут в памяти. Счётчики копятся с запуска сервера и после перезапуска начинаются с нуля. Поэтому рядом с любым числом нужна дата старта: «10 обращений к индексу» за год и за час — разные новости.</p>
<p>${P} Свой собственный сеанс видно и без него.</p>`,
    examples: [
      { h: 'С какого момента копятся счётчики', sql: `SELECT sqlserver_start_time, cpu_count, physical_memory_kb / 1048576 AS MemoryGB
FROM sys.dm_os_sys_info;` },
      { h: 'Кто сейчас что-то выполняет', sql: `SELECT r.session_id, s.login_name, r.status, r.command, r.wait_type, r.blocking_session_id
FROM sys.dm_exec_requests r
JOIN sys.dm_exec_sessions s ON s.session_id = r.session_id
WHERE s.is_user_process = 1;` }
    ],
    tips: ['Столбцы от версии к версии добавляются. Перечисляйте нужные, не пишите <code>SELECT *</code> в сохранённых скриптах.', 'Хотите знать, что было вчера, а не сейчас, — включите Query Store или сохраняйте снимки этих представлений заданием Agent.'],
    see: ['dm-exec-requests', 'dm-os-wait-stats', 'recipe-heavy-queries', 'recipe-blocking', 'everything-slow'], lesson: 'm31l3', page: 'system-dynamic-management-objects' });

  A({ id: 'dm-exec-sessions', title: 'sys.dm_exec_sessions', aka: ['подключённые пользователи', 'кто на сервере', 'список сеансов', 'program_name', 'сколько подключений'],
    short: 'Все сеансы: кто, откуда, какой программой, есть ли открытая транзакция',
    syntax: `SELECT session_id, login_name, host_name, program_name, status, login_time,
       last_request_start_time, last_request_end_time, database_id,
       cpu_time, logical_reads, open_transaction_count, is_user_process
FROM sys.dm_exec_sessions`,
    params: [
      ['status', '<code>running</code> — работает, <code>sleeping</code> — ждёт команду, <code>dormant</code> — сброшен в пуле и ждёт нового хозяина'],
      ['is_user_process', '1 — человек или программа, 0 — служебный'],
      ['program_name', 'как представилась программа. Это только подпись, её можно подделать'],
      ['open_transaction_count', 'больше 0 — есть незакрытая транзакция'],
      ['last_request_end_time', 'когда закончилась последняя команда'],
      ['cpu_time', 'процессорное время в миллисекундах'],
      ['transaction_isolation_level', '1 — READ UNCOMMITTED, 2 — READ COMMITTED, 3 — REPEATABLE READ, 4 — SERIALIZABLE, 5 — SNAPSHOT']
    ],
    examples: [
      { h: 'Кто подключён', sql: `SELECT session_id, login_name, host_name, program_name, status, DB_NAME(database_id) AS Db
FROM sys.dm_exec_sessions
WHERE is_user_process = 1
ORDER BY session_id;` },
      { h: 'Ушёл и забыл закрыть транзакцию', sql: `SELECT session_id, login_name, host_name, open_transaction_count,
    DATEDIFF(minute, last_request_end_time, GETDATE()) AS IdleMin
FROM sys.dm_exec_sessions
WHERE status = 'sleeping' AND open_transaction_count > 0;`, note: 'Самая частая причина «всё висит»: команда давно закончилась, а COMMIT никто не сделал.' }
    ],
    tips: ['Свой сеанс — <code>WHERE session_id = @@SPID</code>, его видно без особых прав.'],
    see: ['dm-exec-requests', 'dm-exec-connections', 'sp-who2', 'spid', 'kill'], lesson: 'm31l3', page: 'sys-dm-exec-sessions-transact-sql' });

  A({ id: 'dm-exec-requests', title: 'sys.dm_exec_requests', aka: ['что выполняется сейчас', 'процент выполнения', 'percent_complete', 'blocking_session_id', 'текущие запросы'],
    short: 'Запросы, которые выполняются прямо сейчас: чего ждут, кто мешает, сколько осталось',
    syntax: `SELECT session_id, status, command, start_time, database_id,
       blocking_session_id, wait_type, wait_time, wait_resource,
       cpu_time, total_elapsed_time, logical_reads, percent_complete,
       sql_handle, plan_handle
FROM sys.dm_exec_requests`,
    params: [
      ['status', '<code>running</code> — на процессоре, <code>runnable</code> — в очереди к процессору, <code>suspended</code> — ждёт'],
      ['blocking_session_id', 'кто мешает. 0 — никто'],
      ['wait_type, wait_time', 'чего ждёт и сколько миллисекунд'],
      ['wait_resource', 'что именно ждёт: база, таблица, ключ'],
      ['total_elapsed_time', 'миллисекунд с начала'],
      ['percent_complete', 'готовность <code>BACKUP</code>, <code>RESTORE</code>, <code>DBCC CHECKDB</code>, <code>SHRINK</code>, <code>REORGANIZE</code>, отката. У обычных запросов 0'],
      ['sql_handle, plan_handle', 'ключи к тексту и к плану']
    ],
    body: '<p>Строка есть, только пока запрос выполняется. Сеанс, который открыл транзакцию и молчит, здесь не появится — он виден в <code>sys.dm_exec_sessions</code>.</p>',
    examples: [
      { h: 'Что выполняется и чего ждёт', sql: `SELECT r.session_id, r.command, r.status, r.blocking_session_id AS BlockedBy,
    r.wait_type, r.wait_time / 1000 AS WaitSec, t.text
FROM sys.dm_exec_requests r
CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) t
WHERE r.session_id <> @@SPID;` },
      { h: 'Сколько осталось резервному копированию', noRun: true, sql: `SELECT session_id, command, percent_complete,
    estimated_completion_time / 60000 AS LeftMin
FROM sys.dm_exec_requests
WHERE percent_complete > 0;`, note: 'Запускают в соседнем окне, пока идёт BACKUP, RESTORE или CHECKDB.' }
    ],
    tips: ['Запрос долго в состоянии <code>runnable</code> — не хватает процессора. Долго <code>suspended</code> — смотрите <code>wait_type</code>.', P],
    see: ['dm-exec-sql-text', 'dm-os-waiting-tasks', 'recipe-blocking', 'dm-exec-sessions', 'kill'], lesson: 'm31l3', page: 'sys-dm-exec-requests-transact-sql' });

  A({ id: 'dm-exec-connections', title: 'sys.dm_exec_connections', aka: ['IP клиента', 'шифруется ли соединение', 'какой порт', 'NTLM или Kerberos', 'протокол подключения'],
    short: 'Сетевые соединения: адрес клиента, порт, шифрование, способ входа',
    syntax: `SELECT session_id, connect_time, net_transport, encrypt_option, auth_scheme,
       client_net_address, client_tcp_port, local_net_address, local_tcp_port
FROM sys.dm_exec_connections`,
    params: [
      ['net_transport', '<code>TCP</code>, <code>Shared memory</code> (тот же компьютер), <code>Named pipe</code>'],
      ['encrypt_option', '<code>TRUE</code> — трафик зашифрован'],
      ['auth_scheme', '<code>SQL</code> — логин и пароль, <code>NTLM</code> или <code>KERBEROS</code> — вход Windows'],
      ['client_net_address', 'IP клиента'],
      ['local_tcp_port', 'порт сервера']
    ],
    examples: [
      { h: 'Кто подключается без шифрования', sql: `SELECT s.session_id, s.login_name, s.host_name, c.client_net_address, c.encrypt_option, c.auth_scheme
FROM sys.dm_exec_connections c
JOIN sys.dm_exec_sessions s ON s.session_id = c.session_id
ORDER BY s.session_id;`, note: 'На учебном сервере все соединения зашифрованы. На своём ищите encrypt_option = FALSE.' },
      { h: 'Моё соединение', sql: `SELECT net_transport, auth_scheme, encrypt_option, local_tcp_port
FROM sys.dm_exec_connections
WHERE session_id = @@SPID;` }
    ],
    tips: ['Связанный сервер не пускает «от вашего имени» (ошибка 18456 для <code>ANONYMOUS LOGON</code>)? Если здесь <code>NTLM</code>, а не <code>KERBEROS</code>, причина в этом.'],
    see: ['dm-exec-sessions', 'connectionproperty', 'tls', 'connection-ports'], lesson: 'm29l4', page: 'sys-dm-exec-connections-transact-sql' });

  A({ id: 'dm-exec-sql-text', title: 'sys.dm_exec_sql_text', aka: ['текст запроса', 'sql_handle', 'что именно выполняет сеанс', 'INPUTBUFFER'],
    short: 'Возвращает текст запроса по его sql_handle',
    syntax: 'SELECT text, objectid, dbid\nFROM sys.dm_exec_sql_text(sql_handle | plan_handle)\n\nSELECT event_info\nFROM sys.dm_exec_input_buffer(session_id, NULL)',
    params: [
      ['sql_handle', 'берут из <code>dm_exec_requests</code>, <code>dm_exec_query_stats</code>, <code>dm_exec_connections</code>'],
      ['text', 'текст <b>всего пакета</b>. Нужную команду вырезают по <code>statement_start_offset</code> и <code>statement_end_offset</code>'],
      ['objectid', 'номер процедуры, если текст из неё'],
      ['dm_exec_input_buffer', 'что сеанс прислал последним. С SQL Server 2014 SP2, раньше — <code>DBCC INPUTBUFFER</code>']
    ],
    body: '<p>Смещения считаются в байтах, а текст — в Юникоде, поэтому их делят на 2. Конец −1 означает «до конца пакета».</p>',
    examples: [
      { h: 'Последняя команда спящего сеанса', sql: `SELECT c.session_id, t.text
FROM sys.dm_exec_connections c
CROSS APPLY sys.dm_exec_sql_text(c.most_recent_sql_handle) t
WHERE c.session_id = 58;`, note: 'Сеанс 58 спит и держит блокировку. Видно, какой командой он её взял.' },
      { h: 'Вырезать текущую команду из пакета', sql: `SELECT r.session_id,
    SUBSTRING(t.text, r.statement_start_offset / 2 + 1,
        (CASE r.statement_end_offset WHEN -1 THEN DATALENGTH(t.text)
              ELSE r.statement_end_offset END - r.statement_start_offset) / 2 + 1) AS CurrentStatement
FROM sys.dm_exec_requests r
CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) t
WHERE r.session_id IN (61, 63);` }
    ],
    see: ['dm-exec-requests', 'dm-exec-query-stats', 'dm-exec-query-plan', 'dbcc-opentran'], lesson: 'm31l3', page: 'sys-dm-exec-sql-text-transact-sql' });

  A({ id: 'dm-exec-query-stats', title: 'sys.dm_exec_query_stats', aka: ['статистика запросов', 'самые частые запросы', 'total_worker_time', 'кэш планов', 'нагрузка на процессор'],
    short: 'Сколько раз выполнялся запрос, сколько времени и чтений потратил — по планам в памяти',
    syntax: `SELECT sql_handle, plan_handle, execution_count, last_execution_time,
       total_worker_time, total_elapsed_time, total_logical_reads,
       total_logical_writes, total_rows, query_hash
FROM sys.dm_exec_query_stats`,
    params: [
      ['execution_count', 'сколько раз выполнялся с тех пор, как план попал в память'],
      ['total_worker_time', 'процессорное время <b>в микросекундах</b>. Миллисекунды — делите на 1000'],
      ['total_elapsed_time', 'полное время, тоже в микросекундах'],
      ['total_logical_reads', 'страницы по 8 КБ, прочитанные из памяти'],
      ['last_…, min_…, max_…', 'то же для последнего, самого лёгкого и самого тяжёлого выполнения'],
      ['query_hash', 'одинаков у запросов, которые отличаются только значениями']
    ],
    body: '<p>Одна строка — одна команда внутри плана. План вытеснили из памяти или очистили — строка пропала вместе со счётчиками. Поэтому здесь нет «всей истории», есть только то, что сейчас помнит сервер. Историю хранит Query Store.</p>',
    examples: [
      { h: 'Что я сегодня запускал и чего это стоило', sql: `SELECT COUNT(*) FROM Transactions WHERE AccountID = 1001;
SELECT Category, SUM(Amount) AS Total FROM Transactions GROUP BY Category;
SELECT COUNT(*) FROM Transactions WHERE AccountID = 1001;

SELECT t.text, s.execution_count, s.total_logical_reads, s.total_worker_time / 1000 AS CpuMs
FROM sys.dm_exec_query_stats s
CROSS APPLY sys.dm_exec_sql_text(s.sql_handle) t
WHERE t.text LIKE N'%FROM Transactions%'
ORDER BY s.total_logical_reads DESC;` },
      { h: 'Самые медленные за одно выполнение', sql: `SELECT AccountID, COUNT(*) AS Cnt FROM Transactions GROUP BY AccountID HAVING COUNT(*) > 50;

SELECT TOP (3) s.max_elapsed_time / 1000 AS MaxMs, s.execution_count, s.last_rows, t.text
FROM sys.dm_exec_query_stats s
CROSS APPLY sys.dm_exec_sql_text(s.sql_handle) t
ORDER BY s.max_elapsed_time DESC;` }
    ],
    tips: ['Сортируйте по сумме, а не по среднему. Запрос на 20 мс, который выполняют миллион раз в день, важнее отчёта на минуту.', P],
    see: ['recipe-heavy-queries', 'dm-exec-sql-text', 'dm-exec-query-plan', 'query-store', 'dbcc-freeproccache'], lesson: 'm31l4', page: 'sys-dm-exec-query-stats-transact-sql' });

  A({ id: 'dm-exec-query-plan', title: 'sys.dm_exec_query_plan, sys.dm_exec_cached_plans', aka: ['план из кэша', 'plan_handle', 'план чужого запроса', 'что лежит в кэше планов'],
    short: 'План запроса в XML по plan_handle; список планов в памяти',
    syntax: 'SELECT query_plan\nFROM sys.dm_exec_query_plan(plan_handle)\n\nSELECT usecounts, size_in_bytes, objtype, plan_handle\nFROM sys.dm_exec_cached_plans',
    params: [
      ['query_plan', 'план в XML. В SSMS щёлкните по нему — откроется картинка'],
      ['usecounts', 'сколько раз план использован. Много планов с единицей — программа склеивает запросы вместо параметров'],
      ['objtype', '<code>Adhoc</code> — разовый запрос, <code>Prepared</code> — с параметрами, <code>Proc</code> — процедура'],
      ['size_in_bytes', 'сколько памяти занимает']
    ],
    body: '<p>Это план с оценками, без фактических строк. В учебном движке XML пустой — настоящий план смотрите на вкладке «План запроса».</p>',
    examples: [
      { h: 'На что уходит память под планы', sql: `SELECT City FROM Clients WHERE ClientID = 1;
SELECT City FROM Clients WHERE ClientID = 2;
SELECT City FROM Clients WHERE ClientID = 3;

SELECT objtype, usecounts, COUNT(*) AS Plans, SUM(size_in_bytes) / 1024 AS KB
FROM sys.dm_exec_cached_plans
GROUP BY objtype, usecounts;`, note: 'Три запроса отличаются только числом, а планов в памяти три.' },
      { h: 'План запроса, который выполняется сейчас', noRun: true, sql: `SELECT r.session_id, p.query_plan
FROM sys.dm_exec_requests r
CROSS APPLY sys.dm_exec_query_plan(r.plan_handle) p
WHERE r.session_id <> @@SPID;` }
    ],
    see: ['dm-exec-query-stats', 'execution-plan', 'sp-executesql', 'sp-configure'], lesson: 'm25l3', page: 'sys-dm-exec-query-plan-transact-sql' });

  A({ id: 'dm-os-wait-stats', title: 'sys.dm_os_wait_stats', aka: ['ожидания', 'wait statistics', 'на что сервер тратит время', 'PAGEIOLATCH_SH', 'CXPACKET', 'WRITELOG'],
    short: 'Чего сервер ждал с момента запуска: диск, блокировки, процессор, сеть',
    syntax: `SELECT wait_type, waiting_tasks_count, wait_time_ms,
       max_wait_time_ms, signal_wait_time_ms
FROM sys.dm_os_wait_stats

DBCC SQLPERF ('sys.dm_os_wait_stats', CLEAR)   -- обнулить`,
    params: [
      ['PAGEIOLATCH_SH, _EX', 'чтение страниц с диска: мало памяти, медленный диск или запросы читают лишнее'],
      ['WRITELOG', 'запись журнала: медленный диск журнала или очень много мелких транзакций'],
      ['LCK_M_…', 'блокировки: кто-то долго держит транзакцию'],
      ['CXPACKET, CXCONSUMER', 'параллельные запросы. Сами по себе не беда'],
      ['SOS_SCHEDULER_YIELD', 'не хватает процессора'],
      ['ASYNC_NETWORK_IO', 'программа медленно забирает результат'],
      ['RESOURCE_SEMAPHORE', 'запрос ждёт память для сортировки или хэша'],
      ['THREADPOOL', 'кончились рабочие потоки: сервер почти не отвечает']
    ],
    body: '<p>Столбец <code>signal_wait_time_ms</code> — часть времени, когда ресурс уже освободился, а процессора ещё не досталось. Большая доля значит нехватку процессора.</p><p>Десятки видов ожиданий — это служебные потоки, которые спят по таймеру (<code>LAZYWRITER_SLEEP</code>, <code>XE_TIMER_EVENT</code>). Их исключают, иначе они займут весь список.</p>',
    examples: [
      { h: 'Главные ожидания без служебных', sql: `SELECT TOP (8) wait_type, wait_time_ms / 1000 AS WaitSec, waiting_tasks_count,
    CAST(100.0 * wait_time_ms / SUM(wait_time_ms) OVER () AS decimal(5, 1)) AS Pct
FROM sys.dm_os_wait_stats
WHERE wait_type NOT IN ('LAZYWRITER_SLEEP', 'XE_TIMER_EVENT', 'SQLTRACE_INCREMENTAL_FLUSH_SLEEP',
    'CHECKPOINT_QUEUE', 'REQUEST_FOR_DEADLOCK_SEARCH', 'LOGMGR_QUEUE', 'BROKER_TASK_STOP',
    'DIRTY_PAGE_POLL', 'HADR_FILESTREAM_IOMGR_IOCOMPLETION', 'SLEEP_TASK', 'WAITFOR')
ORDER BY wait_time_ms DESC;`, note: 'На учебном сервере числа условные и всегда одни и те же.' },
      { h: 'Хватает ли процессора', sql: `SELECT CAST(100.0 * SUM(signal_wait_time_ms) / SUM(wait_time_ms) AS decimal(5, 1)) AS SignalPct
FROM sys.dm_os_wait_stats
WHERE wait_type NOT LIKE '%SLEEP%' AND wait_type NOT LIKE 'XE%';`, note: 'Доля времени, когда запрос был готов работать и ждал только процессор. Больше 20–25% — повод присмотреться.' }
    ],
    tips: ['Одно число за полгода мало что говорит. Снимите показания, подождите 10 минут, снимите ещё раз и сравните разницу.', 'Представление показывает только закончившиеся ожидания. Кто ждёт сейчас — в <code>sys.dm_os_waiting_tasks</code>.'],
    see: ['dm-os-waiting-tasks', 'everything-slow', 'dm-io-virtual-file-stats', 'maxdop'], lesson: 'm31l3', page: 'sys-dm-os-wait-stats-transact-sql' });

  A({ id: 'dm-os-waiting-tasks', title: 'sys.dm_os_waiting_tasks', aka: ['кто сейчас ждёт', 'очередь ожидания', 'текущие ожидания'],
    short: 'Кто ждёт прямо сейчас, чего и кого',
    syntax: `SELECT session_id, exec_context_id, wait_duration_ms, wait_type,
       blocking_session_id, resource_description
FROM sys.dm_os_waiting_tasks`,
    params: [
      ['wait_duration_ms', 'сколько уже ждёт'],
      ['blocking_session_id', 'кого ждёт'],
      ['resource_description', 'что именно не может получить'],
      ['exec_context_id', 'номер потока. У параллельного запроса строк несколько']
    ],
    examples: [
      { h: 'Очередь за блокировками', sql: `SELECT w.session_id, w.wait_type, w.wait_duration_ms / 1000 AS WaitSec,
    w.blocking_session_id AS BlockedBy, s.login_name, s.program_name
FROM sys.dm_os_waiting_tasks w
JOIN sys.dm_exec_sessions s ON s.session_id = w.session_id
WHERE s.is_user_process = 1
ORDER BY w.wait_duration_ms DESC;` },
      { h: 'Кого ждут', sql: `SELECT blocking_session_id AS Blocker, COUNT(*) AS Waiters, MAX(wait_duration_ms) / 1000 AS MaxSec
FROM sys.dm_os_waiting_tasks
WHERE blocking_session_id IS NOT NULL
GROUP BY blocking_session_id
ORDER BY Waiters DESC, Blocker;` }
    ],
    tips: [P],
    see: ['dm-os-wait-stats', 'dm-exec-requests', 'recipe-blocking', 'dm-tran-locks'], lesson: 'm31l3', page: 'sys-dm-os-waiting-tasks-transact-sql' });

  A({ id: 'dm-tran-locks', title: 'sys.dm_tran_locks', aka: ['список блокировок', 'какие блокировки', 'sp_lock', 'request_mode', 'что заблокировано'],
    short: 'Все блокировки: кто, что и в каком режиме держит или ждёт',
    syntax: `SELECT request_session_id, resource_type, resource_database_id,
       resource_associated_entity_id, resource_description,
       request_mode, request_status
FROM sys.dm_tran_locks`,
    params: [
      ['resource_type', '<code>DATABASE</code>, <code>OBJECT</code> (таблица), <code>PAGE</code>, <code>KEY</code> (строка индекса), <code>RID</code> (строка кучи)'],
      ['request_mode', '<code>S</code> чтение, <code>U</code> намерение изменить, <code>X</code> изменение, <code>IS</code> / <code>IX</code> намерения на таблице, <code>Sch-S</code> / <code>Sch-M</code> — структура таблицы'],
      ['request_status', '<code>GRANT</code> — получена, <code>WAIT</code> — ждёт, <code>CONVERT</code> — ждёт более сильную'],
      ['resource_associated_entity_id', 'для <code>OBJECT</code> — номер таблицы, для строк и страниц — <code>hobt_id</code> из <code>sys.partitions</code>']
    ],
    examples: [
      { h: 'Кто держит и кто ждёт', sql: `SELECT request_session_id AS Session, DB_NAME(resource_database_id) AS Db,
    resource_type, resource_description, request_mode, request_status
FROM sys.dm_tran_locks
WHERE resource_type IN ('OBJECT', 'KEY')
ORDER BY resource_type, request_status;`, note: 'Сеанс 58 держит строку в режиме X, а 61 ждёт её для чтения (S).' },
      { h: 'Что блокирует моя транзакция', write: true, sql: `BEGIN TRANSACTION;
UPDATE Accounts SET Balance = Balance - 100 WHERE AccountID = 1001;
SELECT resource_type, request_mode, request_status, COUNT(*) AS Locks
FROM sys.dm_tran_locks
WHERE request_session_id = @@SPID
GROUP BY resource_type, request_mode, request_status;
ROLLBACK;` }
    ],
    tips: ['Имя таблицы: <code>OBJECT_NAME(resource_associated_entity_id, resource_database_id)</code> — только для <code>resource_type = \'OBJECT\'</code>.', 'Старая процедура <code>sp_lock</code> показывает то же самое, но короче и непонятнее.'],
    see: ['lock-modes', 'lock-escalation', 'recipe-blocking', 'dm-os-waiting-tasks'], lesson: 'm24l2', page: 'sys-dm-tran-locks-transact-sql' });

  A({ id: 'dm-tran-active', title: 'sys.dm_tran_active_transactions, dm_tran_session_transactions', aka: ['открытые транзакции', 'долгая транзакция', 'сколько открыта транзакция'],
    short: 'Открытые транзакции: чьи и с какого времени',
    syntax: `SELECT transaction_id, name, transaction_begin_time,
       transaction_type, transaction_state
FROM sys.dm_tran_active_transactions

SELECT session_id, transaction_id, is_user_transaction, open_transaction_count
FROM sys.dm_tran_session_transactions`,
    params: [
      ['transaction_begin_time', 'когда началась'],
      ['transaction_type', '1 — чтение и запись, 2 — только чтение, 3 — системная, 4 — распределённая'],
      ['transaction_state', '2 — активна, 7 — откатывается'],
      ['dm_tran_database_transactions', 'рядом: сколько журнала заняла транзакция в каждой базе']
    ],
    examples: [
      { h: 'Самые старые открытые транзакции', sql: `SELECT st.session_id, s.login_name, s.status, a.name,
    DATEDIFF(minute, a.transaction_begin_time, GETDATE()) AS OpenMin
FROM sys.dm_tran_session_transactions st
JOIN sys.dm_tran_active_transactions a ON a.transaction_id = st.transaction_id
JOIN sys.dm_exec_sessions s ON s.session_id = st.session_id
ORDER BY a.transaction_begin_time;`, note: 'Долгая транзакция держит блокировки и не даёт освободить журнал.' },
      { h: 'Сколько журнала заняла транзакция', write: true, sql: `BEGIN TRANSACTION;
UPDATE Transactions SET Amount = Amount WHERE AccountID <= 1050;
SELECT st.session_id, DB_NAME(d.database_id) AS Db,
    d.database_transaction_log_record_count AS LogRecords,
    d.database_transaction_log_bytes_used / 1024 AS LogKB
FROM sys.dm_tran_session_transactions st
JOIN sys.dm_tran_database_transactions d ON d.transaction_id = st.transaction_id
WHERE st.session_id = @@SPID;
ROLLBACK;` }
    ],
    see: ['dbcc-opentran', 'begin-transaction', 'log-full', 'kill'], lesson: 'm24l1', page: 'sys-dm-tran-active-transactions-transact-sql' });

  A({ id: 'dm-db-index-usage-stats', title: 'sys.dm_db_index_usage_stats', aka: ['используется ли индекс', 'ненужные индексы', 'user_seeks', 'user_scans'],
    short: 'Сколько раз индекс искали, читали и обновляли с момента запуска сервера',
    syntax: `SELECT database_id, object_id, index_id,
       user_seeks, user_scans, user_lookups, user_updates,
       last_user_seek, last_user_scan
FROM sys.dm_db_index_usage_stats`,
    params: [
      ['user_seeks', 'поиски по индексу — самое полезное'],
      ['user_scans', 'чтения целиком'],
      ['user_lookups', 'походы в кластеризованный индекс за недостающими столбцами'],
      ['user_updates', 'сколько раз индекс пришлось поддерживать при изменении данных']
    ],
    body: '<p>Индекс, у которого много <code>user_updates</code> и ноль чтений, только замедляет запись. Но прежде чем удалять, проверьте дату запуска сервера: счётчики обнуляются при перезапуске и при отсоединении базы. Индекс может работать раз в квартал — для отчётности.</p>',
    examples: [
      { h: 'Работают ли индексы', write: true, setup: `CREATE INDEX IX_Tr_Account ON Transactions (AccountID) INCLUDE (TransDate, Amount);
CREATE INDEX IX_Tr_Status ON Transactions (Status);`, sql: `SELECT TransDate, Amount FROM Transactions WHERE AccountID = 1006;
UPDATE Transactions SET Status = N'Проверена' WHERE AccountID = 1006;

SELECT i.name, u.user_seeks, u.user_scans, u.user_lookups, u.user_updates
FROM sys.indexes i
LEFT JOIN sys.dm_db_index_usage_stats u
    ON u.object_id = i.object_id AND u.index_id = i.index_id AND u.database_id = DB_ID()
WHERE i.object_id = OBJECT_ID(N'dbo.Transactions')
ORDER BY i.index_id;` },
      { h: 'Индексы, которые только мешают записи', write: true, setup: `CREATE INDEX IX_Tr_Channel ON Transactions (Channel);
CREATE INDEX IX_Tr_Account ON Transactions (AccountID) INCLUDE (TransDate, Amount);
SELECT TransDate, Amount FROM Transactions WHERE AccountID = 1001;
UPDATE Transactions SET Channel = N'Касса' WHERE AccountID = 1001;`, sql: `SELECT OBJECT_NAME(i.object_id) AS TableName, i.name, ISNULL(u.user_updates, 0) AS Updates
FROM sys.indexes i
LEFT JOIN sys.dm_db_index_usage_stats u
    ON u.object_id = i.object_id AND u.index_id = i.index_id AND u.database_id = DB_ID()
WHERE i.index_id > 1 AND i.is_unique = 0
  AND ISNULL(u.user_seeks + u.user_scans + u.user_lookups, 0) = 0;` }
    ],
    tips: ['Берите <code>LEFT JOIN</code> от <code>sys.indexes</code>: индекс, к которому не обращались ни разу, строки в этом представлении не имеет.', 'Уникальные индексы и первичные ключи не удаляют, даже если чтений нет: они проверяют данные.'],
    see: ['unused-indexes', 'sys-indexes', 'dm-db-missing-index', 'dm-db-index-physical-stats'], lesson: 'm25l4', page: 'sys-dm-db-index-usage-stats-transact-sql' });

  A({ id: 'dm-db-index-physical-stats', title: 'sys.dm_db_index_physical_stats', aka: ['фрагментация индекса', 'avg_fragmentation_in_percent', 'заполнение страниц', 'сколько страниц'],
    short: 'Физическое состояние индекса: фрагментация, число страниц, заполнение',
    syntax: `sys.dm_db_index_physical_stats (
    { database_id | NULL }, { object_id | NULL },
    { index_id | NULL }, { partition_number | NULL },
    { NULL | 'LIMITED' | 'SAMPLED' | 'DETAILED' } )`,
    params: [
      ['avg_fragmentation_in_percent', 'доля страниц, лежащих не по порядку'],
      ['page_count', 'страниц. До тысячи страниц на фрагментацию обычно не смотрят'],
      ['avg_page_space_used_in_percent', 'насколько заполнены страницы. В режиме <code>LIMITED</code> — <code>NULL</code>'],
      ['forwarded_record_count', 'у кучи: сколько строк переехало и оставило ссылку'],
      ['LIMITED', 'по умолчанию, самый быстрый: у индекса читает только верхние страницы'],
      ['SAMPLED, DETAILED', 'часть страниц и все страницы. На большой таблице это долго']
    ],
    examples: [
      { h: 'Фрагментация индексов базы', sql: `SELECT OBJECT_NAME(p.object_id) AS TableName, i.name AS IndexName,
    CAST(p.avg_fragmentation_in_percent AS decimal(5, 1)) AS Fragm, p.page_count
FROM sys.dm_db_index_physical_stats(DB_ID(), NULL, NULL, NULL, 'LIMITED') p
JOIN sys.indexes i ON i.object_id = p.object_id AND i.index_id = p.index_id
WHERE p.page_count > 1
ORDER BY Fragm DESC;` },
      { h: 'До и после перестройки', write: true, sql: `ALTER INDEX PK_Transactions ON Transactions REBUILD;
SELECT avg_fragmentation_in_percent, page_count, avg_page_space_used_in_percent
FROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'dbo.Transactions'), 1, NULL, 'DETAILED');` }
    ],
    tips: ['Не передавайте <code>NULL</code> вместо базы и режим <code>DETAILED</code> вместе: функция прочитает все таблицы всех баз сервера.', 'Имя таблицы с опечаткой даёт <code>OBJECT_ID = NULL</code>, а <code>NULL</code> здесь значит «все таблицы».'],
    see: ['index-fragmentation', 'index-rebuild', 'index-reorganize', 'fill-factor'], lesson: 'm31l1', page: 'sys-dm-db-index-physical-stats-transact-sql' });

  A({ id: 'dm-db-missing-index', title: 'sys.dm_db_missing_index_details, _groups, _group_stats', aka: ['недостающие индексы', 'каких индексов не хватает', 'рекомендации по индексам', 'missing index'],
    short: 'Каких индексов не хватило запросам и сколько они бы сберегли',
    syntax: `sys.dm_db_missing_index_details        -- таблица и столбцы
sys.dm_db_missing_index_groups         -- связь: index_handle ↔ index_group_handle
sys.dm_db_missing_index_group_stats    -- польза: group_handle, user_seeks, avg_user_impact`,
    params: [
      ['equality_columns', 'столбцы из условий «равно» — в ключ первыми'],
      ['inequality_columns', 'столбцы из условий «больше», «меньше» — в ключ после них'],
      ['included_columns', 'столбцы для <code>INCLUDE</code>'],
      ['user_seeks', 'сколько раз индекс пригодился бы'],
      ['avg_user_impact', 'на сколько процентов подешевел бы запрос']
    ],
    body: '<p>Это подсказки, а не готовые решения. Сервер не видит, что два предложения можно объединить, что похожий индекс уже есть и во сколько обойдётся запись. Список ограничен 600 строками и пропадает при перезапуске.</p>',
    examples: [
      { h: 'Предложения по убыванию пользы', sql: `SELECT TransDate, Amount FROM Transactions WHERE AccountID = 1006;
SELECT Amount FROM Transactions WHERE Category = N'Продукты' AND TransDate >= '20260901';

SELECT d.statement, d.equality_columns, d.inequality_columns, d.included_columns,
    s.user_seeks, CAST(s.avg_user_impact AS int) AS Impact
FROM sys.dm_db_missing_index_details d
JOIN sys.dm_db_missing_index_groups g ON g.index_handle = d.index_handle
JOIN sys.dm_db_missing_index_group_stats s ON s.group_handle = g.index_group_handle
ORDER BY s.avg_total_user_cost * s.avg_user_impact * (s.user_seeks + s.user_scans) DESC;` },
      { h: 'Черновик команды CREATE INDEX', sql: `SELECT TransDate, Amount FROM Transactions WHERE AccountID = 1006;

SELECT 'CREATE INDEX IX_новый ON ' + statement + ' ('
    + CONCAT_WS(', ', equality_columns, inequality_columns) + ')'
    + ISNULL(' INCLUDE (' + included_columns + ')', '') + ';' AS Draft
FROM sys.dm_db_missing_index_details;`, note: 'Именно черновик: порядок столбцов и похожие индексы проверьте сами.' }
    ],
    tips: ['Создавайте по одному индексу и сравнивайте план до и после. Двадцать индексов сразу замедлят запись.'],
    see: ['missing-indexes', 'create-index', 'include-columns', 'dm-db-index-usage-stats'], lesson: 'm25l4', page: 'sys-dm-db-missing-index-details-transact-sql' });

  A({ id: 'dm-io-virtual-file-stats', title: 'sys.dm_io_virtual_file_stats', aka: ['скорость диска', 'задержка диска', 'медленный диск', 'io_stall', 'нагрузка на файлы'],
    short: 'Чтения, записи и задержки по каждому файлу базы',
    syntax: 'sys.dm_io_virtual_file_stats ( { database_id | NULL }, { file_id | NULL } )',
    params: [
      ['num_of_reads, num_of_writes', 'сколько раз читали и писали'],
      ['io_stall_read_ms, io_stall_write_ms', 'сколько миллисекунд этого ждали'],
      ['num_of_bytes_read, num_of_bytes_written', 'сколько байт'],
      ['size_on_disk_bytes', 'размер файла']
    ],
    body: '<p>Полезна не сумма, а среднее: миллисекунды делят на число операций. Ориентиры из практики: журнал — единицы миллисекунд, данные — до 20 мс. Больше 50 мс пользователи уже чувствуют.</p>',
    examples: [
      { h: 'Средняя задержка по файлам', sql: `SELECT DB_NAME(v.database_id) AS Db, f.name,
    v.io_stall_read_ms / NULLIF(v.num_of_reads, 0) AS AvgReadMs,
    v.io_stall_write_ms / NULLIF(v.num_of_writes, 0) AS AvgWriteMs
FROM sys.dm_io_virtual_file_stats(NULL, NULL) v
JOIN sys.master_files f ON f.database_id = v.database_id AND f.file_id = v.file_id
WHERE v.database_id > 4
ORDER BY AvgReadMs DESC;`, note: 'На учебном сервере числа условные.' },
      { h: 'Какая база больше всех читает и пишет', sql: `SELECT DB_NAME(database_id) AS Db,
    SUM(num_of_bytes_read) / 1048576 AS ReadMB, SUM(num_of_bytes_written) / 1048576 AS WrittenMB
FROM sys.dm_io_virtual_file_stats(NULL, NULL)
GROUP BY database_id
ORDER BY ReadMB DESC;` }
    ],
    tips: ['Счётчики копятся с запуска службы. Чтобы узнать, что творится сейчас, снимите их дважды и посчитайте разницу.'],
    see: ['dm-os-wait-stats', 'files-and-filegroups', 'tempdb-setup', 'everything-slow'], lesson: 'm31l3', page: 'sys-dm-io-virtual-file-stats-transact-sql' });

  A({ id: 'dm-os-performance-counters', title: 'sys.dm_os_performance_counters', aka: ['счётчики производительности', 'Page life expectancy', 'Batch Requests/sec', 'perfmon'],
    short: 'Счётчики сервера: запросы в секунду, память, взаимоблокировки, размер журнала',
    syntax: 'SELECT object_name, counter_name, instance_name, cntr_value, cntr_type\nFROM sys.dm_os_performance_counters',
    params: [
      ['cntr_type = 65792', 'готовое число: берите как есть (<code>User Connections</code>, <code>Page life expectancy</code>)'],
      ['272696320, 272696576', 'счётчик «в секунду» копится с запуска. Снимите дважды и разделите разницу на секунды'],
      ['537003264', 'доля: делите на соседний счётчик с <code>base</code> в имени'],
      ['object_name', 'у именованного экземпляра начинается с <code>MSSQL$ИМЯ:</code>, у основного — с <code>SQLServer:</code>']
    ],
    examples: [
      { h: 'Память и подключения', sql: `SELECT counter_name, cntr_value
FROM sys.dm_os_performance_counters
WHERE counter_name IN ('Page life expectancy', 'User Connections', 'Processes blocked', 'Memory Grants Pending');` },
      { h: 'Доля чтений из памяти', sql: `SELECT CAST(100.0 * a.cntr_value / b.cntr_value AS decimal(5, 2)) AS BufferCacheHitPct
FROM sys.dm_os_performance_counters a
JOIN sys.dm_os_performance_counters b
    ON b.object_name = a.object_name AND b.counter_name = 'Buffer cache hit ratio base'
WHERE a.counter_name = 'Buffer cache hit ratio';` },
      { h: 'Запросов в секунду', sql: `DECLARE @a bigint, @b bigint;
SELECT @a = cntr_value FROM sys.dm_os_performance_counters WHERE counter_name = 'Batch Requests/sec';
WAITFOR DELAY '00:00:10';
SELECT @b = cntr_value FROM sys.dm_os_performance_counters WHERE counter_name = 'Batch Requests/sec';
SELECT (@b - @a) / 10.0 AS BatchesPerSec;`, note: 'На учебном сервере почти ноль: других программ на нём нет. На рабочем получится настоящая нагрузка.' }
    ],
    tips: ['Одно значение без сравнения бесполезно. Записывайте счётчики по расписанию: тогда в плохой день будет с чем сравнить.'],
    see: ['dm-os-wait-stats', 'dm-os-sys-info', 'everything-slow', 'server-memory'], lesson: 'm31l3', page: 'sys-dm-os-performance-counters-transact-sql' });

  A({ id: 'dm-os-sys-info', title: 'sys.dm_os_sys_info, sys.dm_os_sys_memory', aka: ['когда запустили сервер', 'сколько памяти на сервере', 'сколько процессоров', 'время работы сервера'],
    short: 'Процессоры, память и время запуска сервера',
    syntax: `SELECT sqlserver_start_time, cpu_count, physical_memory_kb,
       committed_kb, committed_target_kb
FROM sys.dm_os_sys_info

SELECT total_physical_memory_kb, available_physical_memory_kb,
       system_memory_state_desc
FROM sys.dm_os_sys_memory`,
    params: [
      ['sqlserver_start_time', 'когда запустилась служба: с этого момента копятся счётчики'],
      ['cpu_count', 'логических процессоров'],
      ['committed_kb', 'сколько памяти SQL Server уже занял'],
      ['committed_target_kb', 'сколько хочет занять'],
      ['available_physical_memory_kb', 'сколько свободно на компьютере']
    ],
    examples: [
      { h: 'Паспорт сервера', sql: `SELECT i.cpu_count, i.physical_memory_kb / 1048576 AS MemoryGB,
    i.committed_kb / 1024 AS UsedBySqlMB, m.available_physical_memory_kb / 1024 AS FreeMB,
    i.sqlserver_start_time
FROM sys.dm_os_sys_info i
CROSS JOIN sys.dm_os_sys_memory m;` },
      { h: 'Сколько дней без перезапуска', sql: `SELECT sqlserver_start_time, DATEDIFF(day, sqlserver_start_time, GETDATE()) AS DaysUp
FROM sys.dm_os_sys_info;`, note: 'Меньше дня, а вы сервер не перезапускали? Смотрите журнал ошибок.' }
    ],
    see: ['server-info', 'server-memory', 'serverproperty', 'dmv'], lesson: 'm28l3', page: 'sys-dm-os-sys-info-transact-sql' });

  A({ id: 'dm-db-partition-stats', title: 'sys.dm_db_partition_stats', aka: ['размер таблицы запросом', 'страницы таблицы', 'reserved_page_count', 'число строк'],
    short: 'Строки и страницы каждой таблицы и индекса — основа отчёта о размерах',
    syntax: `SELECT object_id, index_id, partition_number, row_count,
       used_page_count, reserved_page_count
FROM sys.dm_db_partition_stats`,
    params: [
      ['row_count', 'примерное число строк'],
      ['reserved_page_count', 'закреплено страниц по 8 КБ'],
      ['used_page_count', 'из них занято']
    ],
    examples: [
      { h: 'Таблица и её индексы', write: true, setup: 'CREATE INDEX IX_Tr_Date ON Transactions (TransDate) INCLUDE (Amount);', sql: `SELECT i.name, s.row_count, s.reserved_page_count * 8 AS ReservedKB
FROM sys.dm_db_partition_stats s
JOIN sys.indexes i ON i.object_id = s.object_id AND i.index_id = s.index_id
WHERE s.object_id = OBJECT_ID(N'dbo.Transactions');` },
      { h: 'Три самые большие таблицы', sql: `SELECT TOP (3) OBJECT_NAME(object_id) AS TableName, SUM(reserved_page_count) * 8 AS ReservedKB
FROM sys.dm_db_partition_stats
WHERE OBJECTPROPERTY(object_id, 'IsUserTable') = 1
GROUP BY object_id
ORDER BY ReservedKB DESC, TableName;` }
    ],
    tips: ['Право: <code>VIEW DATABASE STATE</code>, а с SQL Server 2022 — <code>VIEW DATABASE PERFORMANCE STATE</code>.'],
    see: ['recipe-table-sizes', 'sys-partitions', 'sp-spaceused'], lesson: 'm31l2', page: 'sys-dm-db-partition-stats-transact-sql' });

  A({ id: 'dm-db-log-space-usage', title: 'sys.dm_db_log_space_usage', aka: ['сколько занято в журнале', 'место в журнале транзакций', 'dm_db_log_stats', 'dm_db_log_info'],
    short: 'Сколько журнала транзакций занято в текущей базе',
    syntax: `SELECT total_log_size_in_bytes, used_log_space_in_bytes,
       used_log_space_in_percent, log_space_in_bytes_since_last_backup
FROM sys.dm_db_log_space_usage`,
    params: [
      ['total_log_size_in_bytes', 'размер файла журнала'],
      ['used_log_space_in_percent', 'занято, %'],
      ['log_space_in_bytes_since_last_backup', 'накопилось после последней копии журнала'],
      ['sys.dm_db_log_stats(DB_ID())', 'подробнее: модель, число внутренних кусков (VLF), почему журнал не освобождается. С SQL Server 2016 SP2']
    ],
    examples: [
      { h: 'Журнал до и после большой правки', write: true, sql: `SELECT used_log_space_in_percent FROM sys.dm_db_log_space_usage;
UPDATE Transactions SET Amount = Amount * 1;
SELECT total_log_size_in_bytes / 1048576 AS LogMB, used_log_space_in_percent
FROM sys.dm_db_log_space_usage;` },
      { h: 'Почему журнал не освобождается', sql: `SELECT recovery_model, total_vlf_count, active_log_size_mb, log_truncation_holdup_reason
FROM sys.dm_db_log_stats(DB_ID());` }
    ],
    tips: ['Все базы сразу показывает <code>DBCC SQLPERF(LOGSPACE)</code>.'],
    see: ['dbcc-sqlperf', 'log-full', 'backup-log', 'recovery-models'], lesson: 'm30l1', since: '2012', page: 'sys-dm-db-log-space-usage-transact-sql' });

  A({ id: 'dm-db-file-space-usage', title: 'sys.dm_db_file_space_usage', aka: ['свободное место в базе', 'кто занял tempdb', 'version store', 'место в tempdb'],
    short: 'Чем занято место в файлах данных; главное средство для разбора tempdb',
    syntax: `SELECT file_id, total_page_count, allocated_extent_page_count,
       unallocated_extent_page_count, version_store_reserved_page_count,
       user_object_reserved_page_count, internal_object_reserved_page_count
FROM sys.dm_db_file_space_usage`,
    params: [
      ['unallocated_extent_page_count', 'свободно внутри файла'],
      ['user_object_reserved_page_count', 'в tempdb: временные таблицы и переменные'],
      ['internal_object_reserved_page_count', 'в tempdb: сортировки и хэши запросов'],
      ['version_store_reserved_page_count', 'в tempdb: версии строк для <code>SNAPSHOT</code> и RCSI']
    ],
    examples: [
      { h: 'Свободное место в текущей базе', sql: `SELECT file_id, total_page_count / 128 AS TotalMB,
    allocated_extent_page_count / 128.0 AS UsedMB, unallocated_extent_page_count / 128.0 AS FreeMB
FROM sys.dm_db_file_space_usage;` },
      { h: 'Чем занята tempdb', sql: `SELECT SUM(user_object_reserved_page_count) * 8 AS TempTablesKB,
    SUM(internal_object_reserved_page_count) * 8 AS SortsKB,
    SUM(version_store_reserved_page_count) * 8 AS VersionsKB
FROM tempdb.sys.dm_db_file_space_usage;` }
    ],
    tips: ['Какой сеанс занял tempdb, показывает <code>sys.dm_db_session_space_usage</code>.'],
    see: ['tempdb', 'tempdb-setup', 'disk-full', 'sys-database-files'], lesson: 'm28l3', page: 'sys-dm-db-file-space-usage-transact-sql' });

  A({ id: 'dm-hadr', title: 'sys.dm_hadr_*', aka: ['состояние группы доступности', 'отставание реплики', 'log_send_queue_size', 'secondary_lag_seconds', 'Always On мониторинг'],
    short: 'Состояние групп доступности Always On: роли реплик, синхронизация, отставание',
    syntax: `sys.dm_hadr_availability_group_states      -- группа целиком: кто главный
sys.dm_hadr_availability_replica_states    -- каждая реплика: роль, связь
sys.dm_hadr_database_replica_states        -- каждая база: синхронизация, очереди
sys.dm_hadr_cluster                        -- кластер Windows`,
    params: [
      ['role_desc', '<code>PRIMARY</code> — главная, <code>SECONDARY</code> — вторичная'],
      ['synchronization_state_desc', '<code>SYNCHRONIZED</code> — без потерь, <code>SYNCHRONIZING</code> — догоняет или работает асинхронно, <code>NOT SYNCHRONIZING</code> — беда'],
      ['synchronization_health_desc', '<code>HEALTHY</code>, <code>PARTIALLY_HEALTHY</code>, <code>NOT_HEALTHY</code>'],
      ['log_send_queue_size', 'сколько журнала (КБ) ещё не отправлено: это и потеряется при аварии'],
      ['redo_queue_size', 'сколько журнала (КБ) получено, но ещё не применено'],
      ['secondary_lag_seconds', 'отставание вторичной базы в секундах. С SQL Server 2016']
    ],
    examples: [
      { h: 'Здоровы ли базы группы', write: true, setup: `USE master;
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
CREATE ENDPOINT Hadr_endpoint STATE = STARTED AS TCP (LISTENER_PORT = 5022) FOR DATABASE_MIRRORING (ROLE = ALL);
CREATE AVAILABILITY GROUP AG_Bank FOR DATABASE Bank REPLICA ON
    N'SQL-KURS' WITH (ENDPOINT_URL = N'TCP://sql-kurs:5022', AVAILABILITY_MODE = SYNCHRONOUS_COMMIT, FAILOVER_MODE = AUTOMATIC),
    N'SQL-REZERV' WITH (ENDPOINT_URL = N'TCP://sql-rezerv:5022', AVAILABILITY_MODE = SYNCHRONOUS_COMMIT, FAILOVER_MODE = AUTOMATIC);`, sql: `SELECT ar.replica_server_name, DB_NAME(d.database_id) AS Db,
    d.synchronization_state_desc, d.synchronization_health_desc,
    d.log_send_queue_size, d.redo_queue_size, d.secondary_lag_seconds
FROM sys.dm_hadr_database_replica_states d
JOIN sys.availability_replicas ar ON ar.replica_id = d.replica_id
ORDER BY ar.replica_server_name, Db;`, note: 'Второго сервера в курсе нет — поэтому одна реплика здорова, а другая не на связи.' },
      { h: 'Кто сейчас главный', write: true, setup: `USE master;
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
CREATE ENDPOINT Hadr_endpoint STATE = STARTED AS TCP (LISTENER_PORT = 5022) FOR DATABASE_MIRRORING (ROLE = ALL);
CREATE AVAILABILITY GROUP AG_Bank FOR DATABASE Bank REPLICA ON
    N'SQL-KURS' WITH (ENDPOINT_URL = N'TCP://sql-kurs:5022', AVAILABILITY_MODE = SYNCHRONOUS_COMMIT, FAILOVER_MODE = AUTOMATIC);`, sql: `SELECT g.name AS AgName, s.primary_replica, s.synchronization_health_desc
FROM sys.dm_hadr_availability_group_states s
JOIN sys.availability_groups g ON g.group_id = s.group_id;` }
    ],
    tips: ['На главной реплике видны все, на вторичной — только она сама.', P],
    see: ['ag-health', 'availability-groups', 'always-on', 'rpo-rto'], lesson: 'm32l3', since: '2012', page: 'sys-dm-hadr-database-replica-states-transact-sql' });
})();
