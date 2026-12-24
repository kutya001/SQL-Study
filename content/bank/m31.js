/* Модуль 31: игры, тренажёр и экзамен. Формат — docs/КОНТЕНТ.md и начало content/games.js */
COURSE.addBank('m31', {
  games: {
    tables: {
      m31who: { cols: ['Session', 'Blocker', 'OpenTran'], rows: [[62, 0, 1], [75, 62, 0], [80, 75, 0], [90, 62, 1], [95, 0, 0]] },
      m31waits: { cols: ['Query', 'Wait', 'Sec'], rows: [['Отчёт', 'LCK_M_S', 540], ['Выписка', 'PAGEIOLATCH_SH', 40], ['Касса', 'LCK_M_X', 60], ['Архив', 'PAGEIOLATCH_SH', 80], ['Индексы', 'LCK_M_X', 300], ['Загрузка', 'WRITELOG', 25]] }
    },
    cards: [
      ['Фрагментация', 'Страницы индекса лежат не по порядку', 'Тетрадь, куда вклеивали листы: после страницы 5 идёт 48'],
      ['REORGANIZE', 'Понемногу переставить страницы, никому не мешая', 'Разложить бумаги по порядку, не закрывая кабинет'],
      ['REBUILD', 'Построить индекс заново', 'Переписать тетрадь начисто'],
      ['DBCC CHECKDB', 'Прочитать всю базу и проверить, цела ли она', 'Перелистать весь архив в поисках размокших папок'],
      ['SHRINK', 'Сжать файл, перемешав страницы', 'Утоптать чемодан: влезло, но ничего не найти'],
      ['Голова цепочки', 'Сеанс, который держит всех, а сам никого не ждёт', 'Машина, что заглохла первой на узкой дороге'],
      ['KILL', 'Завершить сеанс и отменить его работу', 'Вывести из примерочной и вернуть вещи на вешалки'],
      ['Query Store', 'История запросов, их планов и скорости внутри базы', 'Видеорегистратор: видно, что было вчера в три часа'],
      ['Журнал ошибок', 'Дневник сервера: запуски, копии, неудачные входы, сбои', 'Вахтенный журнал на проходной']
    ],
    words: [['KILL', 'Завершить чужой сеанс'], ['CHECKDB', 'DBCC … — проверить целостность'], ['REBUILD', 'Построить индекс заново'], ['SHRINK', 'Сжатие файла, после которого индексы перемешаны'], ['SUSPECT', 'Состояние базы: файлы, похоже, повреждены'], ['OFFLINE', 'Состояние базы, которую выключили командой'], ['SLEEPING', 'Сеанс подключён, но ничего не выполняет'], ['FULLSCAN', 'Обновить статистику по всем строкам'], ['STORE', 'Query … — хранилище запросов'], ['EVENTS', 'Extended … — запись по заказу'], ['WAIT', 'Ожидание по-английски']],
    tasks: [
      ['build', 'Соберите команду: построить индекс заново', 'ALTER INDEX | PK_Clients | ON | Clients | REBUILD', ['REORGANIZE', 'UPDATE'], 'REORGANIZE только переставил бы страницы.'],
      ['build', 'Соберите команду: полная проверка базы без лишних сообщений', 'DBCC CHECKDB | (Bank) | WITH | NO_INFOMSGS', ['DBCC SHRINKFILE', 'REPAIR_ALLOW_DATA_LOSS'], 'Если ошибок нет, команда промолчит.'],
      ['gap', 'Обновите статистику, прочитав все строки', 'UPDATE {STATISTICS} Transactions WITH {FULLSCAN}', ['INDEX', 'SAMPLE', 'CHECKSUM'], 'Без FULLSCAN сервер посмотрит только на часть строк.'],
      ['gap', 'Кто сейчас ждёт чужую блокировку?', 'SELECT session_id, wait_type FROM sys.dm_exec_requests WHERE {blocking_session_id} {<>} 0', ['=', 'open_transaction_count', 'session_id'], 'У тех, кто никого не ждёт, стоит ноль.'],
      ['res', "SELECT state_desc\nFROM sys.databases\nWHERE name = 'Bank';", ['OFFLINE', 'RESTORING', 'SUSPECT'], 'Учебная база в строю.'],
      ['res', 'KILL 58;\nSELECT COUNT(*)\nFROM sys.dm_exec_requests\nWHERE blocking_session_id <> 0;', ['1', '2', '3'], 'Ушла голова цепочки — и вся очередь прошла.'],
      ['rows', 'Кто из них ждёт чужую блокировку?', 'm31who', 'Blocker <> 0', 'Blocker — номер того, кто держит. Ноль — ждать некого.'],
      ['rows', 'Кто здесь голова цепочки?', 'm31who', 'Blocker = 0 AND OpenTran = 1', 'Сеанс 62 держит 75 и 90, а сам никого не ждёт. Сеанс 95 тоже никого не ждёт, но и никому не мешает.'],
      ['group', 'Сложите ожидания по видам: на что ушло больше всего времени?', 'm31waits', 'Wait', 'Sec', 'SUM', 'Больше всего секунд — у блокировок: LCK_M_S и LCK_M_X. Диск и журнал тут второстепенны.'],
      ['bug', 'Ночное задание. После какой строки вся работа насмарку?', ['ALTER INDEX ALL ON Transactions REBUILD;', 'UPDATE STATISTICS Transactions WITH COLUMNS;', 'DBCC SHRINKDATABASE (Bank);', "BACKUP DATABASE Bank TO DISK = N'Bank.bak';"], 2, 'Сжатие снова перемешает только что построенные индексы.'],
      ['bug', 'После этого рабочий сервер стал медленнее. Где промах?', ['CREATE EVENT SESSION Trace1 ON SERVER', 'ADD EVENT sqlserver.sql_statement_completed', "ADD TARGET package0.event_file (SET filename = N'D:\\Trace1.xel');"], 1, 'Нет условия WHERE: записывается каждый запрос на сервере.'],
      ['pairs', 'Соедините состояние базы и действие', [['OFFLINE', 'спросить, кто выключил, и включить'], ['RESTORING', 'докатить копии или WITH RECOVERY'], ['RECOVERY_PENDING', 'вернуть пропавший файл или диск'], ['SUSPECT', 'готовить восстановление из копии']], 'Сначала состояние и журнал ошибок, потом действия.'],
      ['order', 'Звонят: «всё тормозит». Что за чем?', ['Уточнить, у кого и с какого времени', 'Проверить состояние баз и место на диске', 'Посмотреть, кто кого ждёт', 'Найти голову цепочки', 'Исправить и проверить', 'Записать, что было'], 'От общего к частному, а в конце — запись, чтобы не повторилось.'],
      ['sort', 'Где искать ответ?', [['Сейчас: dm_exec_requests', ['кто держит отчёт в эту минуту', 'чего ждёт сеанс 61']], ['Вчера: Query Store', ['когда запрос начал тормозить', 'какой план был до обновления']], ['Дневник: журнал ошибок', ['кто подбирал пароль ночью', 'почему база не поднялась']]], 'Представления с dm_exec живут в памяти и о вчерашнем дне не помнят.'],
      ['tf', 'После `KILL` место в очереди освобождается мгновенно, сколько бы сеанс ни успел изменить', false, 'Сервер сначала отменит сделанное. Долгая работа откатывается долго.'],
      ['tf', '`REBUILD` обновляет статистику индекса, а `REORGANIZE` — нет', true, 'После REORGANIZE статистику обновляют отдельной командой.'],
      ['q', 'Перезапуск сервера, когда «всё тормозит», —', ['стирает улики и не лечит причину', 'лучший первый шаг', 'ускоряет откат транзакций'], 'Пропадут планы, ожидания и цепочка блокировок, а откат продолжится после запуска.']
    ]
  },
  trainer: [
    {
      id: 't31-1', level: 1, title: 'Обход баз', tags: ['sys.databases'], write: true,
      setup: "USE master;\nALTER DATABASE Cargo SET OFFLINE WITH ROLLBACK IMMEDIATE;\nBACKUP DATABASE Sewing TO DISK = N'C:\\SQL\\Backup\\Sewing.bak';\nRESTORE DATABASE Sewing FROM DISK = N'C:\\SQL\\Backup\\Sewing.bak' WITH REPLACE, NORECOVERY;",
      text: '<p>Утренний обход: какие базы сейчас <b>не работают</b>? Выведите имя и состояние (<code>state_desc</code>) всех баз, которые не <code>ONLINE</code>.</p>',
      solution: "SELECT name, state_desc\nFROM sys.databases\nWHERE state_desc <> N'ONLINE';",
      check: { result: true },
      wrong: ["SELECT name, state_desc FROM sys.databases WHERE state_desc = N'OFFLINE';", 'SELECT name, state_desc FROM sys.databases;'],
      alsoOk: ['SELECT name, state_desc FROM sys.databases WHERE state <> 0;']
    },
    {
      id: 't31-2', level: 1, title: 'Статистика всей базы', tags: ['статистика'], write: true,
      setup: "UPDATE Clients SET City = N'Ош' WHERE City = N'Каракол';\nUPDATE Accounts SET Balance = Balance + 1;\nUPDATE Loans SET DaysOverdue = 0 WHERE DaysOverdue IS NULL;",
      text: '<p>Ночью правили сразу несколько таблиц базы <code>Bank</code>. Обновите статистику везде, где были изменения. Удобнее всего — одной процедурой на всю базу.</p>',
      solution: 'EXEC sp_updatestats;',
      probe: [
        { sql: 'USE Bank; SELECT COUNT(*) AS Stale FROM sys.stats s JOIN sys.tables t ON t.object_id = s.object_id CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) p WHERE p.modification_counter > 0;', msg: 'Осталась устаревшая статистика' }
      ],
      wrong: ['UPDATE STATISTICS Clients;', 'DBCC CHECKDB (Bank);'],
      alsoOk: ['UPDATE STATISTICS Clients; UPDATE STATISTICS Accounts WITH FULLSCAN; UPDATE STATISTICS Loans;', 'EXEC Bank.sys.sp_updatestats;']
    },
    {
      id: 't31-3', level: 2, title: 'Дольше всех', tags: ['dm_exec_requests'],
      text: '<p>Какой запрос ждёт дольше всех? Выведите одну строку: <code>session_id</code>, <code>wait_type</code> и сколько <b>минут</b> он ждёт, столбец <code>WaitMin</code> (целое число; <code>wait_time</code> — в миллисекундах).</p>',
      solution: 'SELECT TOP (1) session_id, wait_type, wait_time / 60000 AS WaitMin\nFROM sys.dm_exec_requests\nORDER BY wait_time DESC;',
      check: { names: true },
      wrong: ['SELECT TOP (1) session_id, wait_type, wait_time / 1000 AS WaitMin FROM sys.dm_exec_requests ORDER BY wait_time DESC;', 'SELECT TOP (1) session_id, wait_type, wait_time / 60000 AS WaitMin FROM sys.dm_exec_requests WHERE blocking_session_id <> 0 ORDER BY wait_time;'],
      alsoOk: ['SELECT TOP (1) session_id, wait_type, wait_duration_ms / 60000 AS WaitMin FROM sys.dm_os_waiting_tasks ORDER BY wait_duration_ms DESC;']
    },
    {
      id: 't31-4', level: 2, title: 'Сколько места внутри файлов', tags: ['sys.database_files'],
      text: "<p>Для каждого файла базы <code>Bank</code> выведите имя (<code>name</code>), размер <code>SizeMB</code> и свободное место внутри <code>FreeMB</code>. Источник — <code>sys.database_files</code>. Размер там дан в страницах, в одном мегабайте их 128. Занятые страницы возвращает <code>FILEPROPERTY(name, 'SpaceUsed')</code>. Оба столбца — целые мегабайты.</p>",
      solution: "SELECT name,\n       size / 128 AS SizeMB,\n       (size - FILEPROPERTY(name, 'SpaceUsed')) / 128 AS FreeMB\nFROM sys.database_files;",
      check: { names: true },
      wrong: ["SELECT name, size / 128 AS SizeMB, FILEPROPERTY(name, 'SpaceUsed') / 128 AS FreeMB FROM sys.database_files;", "SELECT name, size / 1024 AS SizeMB, (size - FILEPROPERTY(name, 'SpaceUsed')) / 1024 AS FreeMB FROM sys.database_files;"],
      alsoOk: ["SELECT name, size * 8 / 1024 AS SizeMB, (size - FILEPROPERTY(name, 'SpaceUsed')) * 8 / 1024 AS FreeMB FROM Bank.sys.database_files;"]
    },
    {
      id: 't31-5', level: 3, title: 'Автосжатие — вон', tags: ['ALTER DATABASE'], write: true,
      setup: 'ALTER DATABASE Cargo SET AUTO_SHRINK ON;\nALTER DATABASE Sewing SET AUTO_SHRINK ON;',
      text: '<p>На каких-то базах включено автоматическое сжатие. Найдите их (<code>is_auto_shrink_on</code> в <code>sys.databases</code>) и выключите его <b>везде</b>.</p>',
      solution: 'SELECT name FROM sys.databases WHERE is_auto_shrink_on = 1;\n\nALTER DATABASE Cargo SET AUTO_SHRINK OFF;\nALTER DATABASE Sewing SET AUTO_SHRINK OFF;',
      probe: [{ sql: 'SELECT name, is_auto_shrink_on FROM sys.databases;', msg: 'Где-то автосжатие ещё включено' }],
      wrong: ['ALTER DATABASE Bank SET AUTO_SHRINK OFF; ALTER DATABASE Shop SET AUTO_SHRINK OFF;', 'ALTER DATABASE Cargo SET AUTO_SHRINK OFF;'],
      alsoOk: ["DECLARE @q nvarchar(max) = N''; SELECT @q = @q + N'ALTER DATABASE ' + QUOTENAME(name) + N' SET AUTO_SHRINK OFF;' FROM sys.databases WHERE is_auto_shrink_on = 1; EXEC (@q);"]
    },
    {
      id: 't31-6', level: 4, title: 'Запросы, которые испортились', tags: ['Query Store'], write: true,
      setup: "ALTER DATABASE Bank SET QUERY_STORE = ON;\nCREATE INDEX IX_A ON Transactions (AccountID) INCLUDE (Amount);\nGO\nSELECT SUM(Amount) FROM Transactions WHERE AccountID = 1005;\nSELECT COUNT(*) FROM Transactions WHERE AccountID = 1010;\nSELECT COUNT(*) FROM Clients WHERE City = N'Ош';\nSELECT MAX(Amount) FROM Transactions;\nGO\nSELECT COUNT(*) FROM sys.query_store_runtime_stats;\nDROP INDEX IX_A ON Transactions;\nGO\nSELECT SUM(Amount) FROM Transactions WHERE AccountID = 1005;\nSELECT COUNT(*) FROM Transactions WHERE AccountID = 1010;\nSELECT COUNT(*) FROM Clients WHERE City = N'Ош';\nSELECT MAX(Amount) FROM Transactions;",
      text: '<p>Вчера что-то поменяли, и часть запросов базы <code>Bank</code> стала читать во много раз больше. По Query Store найдите запросы, у которых наибольшее число чтений (<code>max_logical_io_reads</code>) <b>не меньше чем в 10 раз</b> превышает наименьшее (<code>min_logical_io_reads</code>). Выведите текст запроса, <code>MinReads</code> и <code>MaxReads</code>.</p><p>Цепочка: <code>sys.query_store_query_text</code> → <code>sys.query_store_query</code> (<code>query_text_id</code>) → <code>sys.query_store_plan</code> (<code>query_id</code>) → <code>sys.query_store_runtime_stats</code> (<code>plan_id</code>). Запросы, где наименьшее равно 0, не берите.</p>',
      solution: 'SELECT t.query_sql_text,\n       r.min_logical_io_reads AS MinReads,\n       r.max_logical_io_reads AS MaxReads\nFROM sys.query_store_query_text t\nJOIN sys.query_store_query q ON q.query_text_id = t.query_text_id\nJOIN sys.query_store_plan p ON p.query_id = q.query_id\nJOIN sys.query_store_runtime_stats r ON r.plan_id = p.plan_id\nWHERE r.min_logical_io_reads > 0\n  AND r.max_logical_io_reads >= r.min_logical_io_reads * 10;',
      check: { result: true },
      wrong: ['SELECT t.query_sql_text, r.min_logical_io_reads AS MinReads, r.max_logical_io_reads AS MaxReads FROM sys.query_store_query_text t JOIN sys.query_store_query q ON q.query_text_id = t.query_text_id JOIN sys.query_store_plan p ON p.query_id = q.query_id JOIN sys.query_store_runtime_stats r ON r.plan_id = p.plan_id WHERE r.min_logical_io_reads > 0 AND r.max_logical_io_reads > r.min_logical_io_reads;', 'SELECT t.query_sql_text, r.min_logical_io_reads AS MinReads, r.max_logical_io_reads AS MaxReads FROM sys.query_store_query_text t JOIN sys.query_store_query q ON q.query_text_id = t.query_text_id JOIN sys.query_store_plan p ON p.query_id = q.query_id JOIN sys.query_store_runtime_stats r ON r.plan_id = p.plan_id WHERE r.max_logical_io_reads > 100;'],
      explain: 'Запросы по AccountID читали 2–3 страницы, а стали читать всю таблицу. MAX(Amount) тоже подорожал: раньше он читал узкий индекс целиком, но разница не десятикратная.'
    },
    {
      id: 't31-7', level: 5, title: 'Досье на виновника', tags: ['сеансы', 'транзакции'],
      text: '<p>Соберите всё о сеансах, которые <b>спят с открытой транзакцией</b>: <code>session_id</code>, <code>host_name</code>, время начала транзакции <code>transaction_begin_time</code> и последнюю команду <code>event_info</code>.</p>' +
        '<p>Понадобятся <code>sys.dm_exec_sessions</code>, <code>sys.dm_tran_session_transactions</code> (связь по <code>session_id</code>), <code>sys.dm_tran_active_transactions</code> (по <code>transaction_id</code>) и функция <code>sys.dm_exec_input_buffer(session_id, NULL)</code>.</p>',
      solution: "SELECT s.session_id, s.host_name, a.transaction_begin_time, b.event_info\nFROM sys.dm_exec_sessions s\nJOIN sys.dm_tran_session_transactions st ON st.session_id = s.session_id\nJOIN sys.dm_tran_active_transactions a ON a.transaction_id = st.transaction_id\nCROSS APPLY sys.dm_exec_input_buffer(s.session_id, NULL) b\nWHERE s.status = 'sleeping';",
      hint: 'Сеанс → его транзакция → её время начала. Функцию подставьте через CROSS APPLY.',
      wrong: ['SELECT s.session_id, s.host_name, a.transaction_begin_time, b.event_info FROM sys.dm_exec_sessions s JOIN sys.dm_tran_session_transactions st ON st.session_id = s.session_id JOIN sys.dm_tran_active_transactions a ON a.transaction_id = st.transaction_id CROSS APPLY sys.dm_exec_input_buffer(s.session_id, NULL) b;', "SELECT s.session_id, s.host_name, s.login_time AS transaction_begin_time, b.event_info FROM sys.dm_exec_sessions s CROSS APPLY sys.dm_exec_input_buffer(s.session_id, NULL) b WHERE s.status = 'sleeping' AND s.open_transaction_count > 0;"]
    }
  ],
  exam: [
    {
      id: 'ex-m31-1', pts: 2, title: 'Обслужить по делу', write: true,
      setup: "CREATE INDEX IX_Loans_Status ON Loans (Status);\nCREATE INDEX IX_Transactions_Channel ON Transactions (Channel);\nUPDATE Loans SET Status = N'Погашен' WHERE Status = N'Просрочен';\nUPDATE Transactions SET Channel = N'Касса' WHERE Channel IN (N'Банкомат', N'Терминал');\nALTER INDEX PK_Transactions ON Transactions REBUILD;",
      text: "<p>За ночь правили таблицы <code>Loans</code> и <code>Transactions</code>. Посмотрите фрагментацию (режим <code>'LIMITED'</code>) и постройте заново только те индексы, у которых <b>и</b> фрагментация выше 30%, <b>и</b> больше 20 страниц. Затем обновите статистику таблицы <code>Loans</code> по всем строкам (<code>FULLSCAN</code>).</p>",
      solution: 'ALTER INDEX IX_Transactions_Channel ON Transactions REBUILD;\n\nUPDATE STATISTICS Loans WITH FULLSCAN;',
      probe: [
        { sql: "USE Bank; SELECT i.name, CASE WHEN s.avg_fragmentation_in_percent = 0 THEN N'построен заново' ELSE N'не тронут' END AS State FROM sys.dm_db_index_physical_stats(DB_ID(), NULL, NULL, NULL, 'LIMITED') s JOIN sys.indexes i ON i.object_id = s.object_id AND i.index_id = s.index_id WHERE i.name IN (N'IX_Transactions_Channel', N'PK_Loans', N'PK_Transactions');", msg: 'Построены заново не те индексы' },
        { sql: "SELECT s.name, CASE WHEN p.modification_counter = 0 THEN N'свежая' ELSE N'устарела' END AS State FROM sys.stats s CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) p WHERE s.object_id = OBJECT_ID(N'Loans') AND s.name IN (N'PK_Loans', N'IX_Loans_Status');", msg: 'Статистика Loans устарела' }
      ],
      explain: '<p>Индексы таблицы <code>Loans</code> занимают одну-две страницы: процент там ничего не значит. <code>PK_Transactions</code> перестроили ночью. Остаётся один индекс. Статистику маленькой таблицы обновить всё равно полезно: по ней сервер выбирает план.</p>',
      wrong: ['ALTER INDEX IX_Transactions_Channel ON Transactions REORGANIZE; UPDATE STATISTICS Loans WITH FULLSCAN;', 'ALTER INDEX IX_Transactions_Channel ON Transactions REBUILD;', 'ALTER INDEX ALL ON Loans REBUILD; UPDATE STATISTICS Loans WITH FULLSCAN;'],
      alsoOk: ['UPDATE STATISTICS dbo.Loans WITH FULLSCAN; ALTER INDEX IX_Transactions_Channel ON dbo.Transactions REBUILD WITH (ONLINE = ON);']
    },
    {
      id: 'ex-m31-2', pts: 2, title: 'Журнал базы перевозок', write: true,
      setup: "BACKUP DATABASE Cargo TO DISK = N'C:\\SQL\\Backup\\Cargo.bak' WITH INIT;\nUPDATE Cargo.dbo.Shipments SET DeclaredValue = 0 WHERE DeclaredValue IS NULL;\nUPDATE Cargo.dbo.Shipments SET Cost = Cost + 1;\nUPDATE Cargo.dbo.Shipments SET Cost = Cost - 1;\nUPDATE Cargo.dbo.Shipments SET WeightKg = WeightKg + 1;\nUPDATE Cargo.dbo.Shipments SET WeightKg = WeightKg - 1;",
      text: '<p>Копии журнала базы <code>Cargo</code> две недели не делались, файл <code>Cargo_log</code> раздулся. Скопируйте журнал в <code>D:\\Backup\\Cargo.trn</code> и один раз сожмите его файл до <b>8 МБ</b>. Модель восстановления и файл данных не трогайте.</p>',
      solution: "BACKUP LOG Cargo\nTO DISK = N'D:\\Backup\\Cargo.trn'\nWITH INIT;\n\nUSE Cargo;\nDBCC SHRINKFILE (Cargo_log, 8);",
      probe: [
        { sql: "SELECT name, size / 128 AS SizeMB FROM sys.master_files WHERE database_id = DB_ID(N'Cargo');", msg: 'Размер файла не тот' },
        { sql: 'SELECT type FROM msdb.dbo.backupset WHERE backup_set_id > 1;', msg: 'Нет копии журнала' },
        { sql: "SELECT recovery_model_desc FROM sys.databases WHERE name = N'Cargo';", msg: 'Модель восстановления менять не просили' }
      ],
      explain: '<p>Сначала копия журнала освобождает место внутри файла, и только потом файл можно сжать: занятую часть <code>SHRINKFILE</code> не отрежет. Команда работает с файлами <b>текущей</b> базы, поэтому перед ней — <code>USE Cargo</code>. Чтобы история не повторилась, копию журнала ставят в расписание.</p>',
      wrong: ["BACKUP LOG Cargo TO DISK = N'D:\\Backup\\Cargo.trn' WITH INIT; DBCC SHRINKFILE (Bank_log, 8);", "BACKUP LOG Cargo TO DISK = N'D:\\Backup\\Cargo.trn' WITH INIT;", 'ALTER DATABASE Cargo SET RECOVERY SIMPLE; USE Cargo; DBCC SHRINKFILE (Cargo_log, 8);'],
      alsoOk: ["USE Cargo; BACKUP LOG Cargo TO DISK = N'D:\\Backup\\Cargo.trn'; DBCC SHRINKFILE (N'Cargo_log', 8);"]
    },
    {
      id: 'ex-m31-3', pts: 2, title: 'Кто сколько держит',
      text: '<p>Для каждого сеанса, который <b>прямо сейчас держит других</b>, выведите: его номер <code>session_id</code>, программу <code>program_name</code>, число открытых транзакций <code>open_transaction_count</code> и сколько запросов ждут именно его — <code>Waiters</code>.</p>',
      solution: 'SELECT s.session_id, s.program_name, s.open_transaction_count,\n       COUNT(*) AS Waiters\nFROM sys.dm_exec_sessions s\nJOIN sys.dm_exec_requests r ON r.blocking_session_id = s.session_id\nGROUP BY s.session_id, s.program_name, s.open_transaction_count;',
      check: { names: true },
      explain: '<p>Соединяем по <code>blocking_session_id</code>: слева — кто держит, справа — кто его ждёт. Внутреннее соединение само отбросит сеансы, которых никто не ждёт. Голова цепочки — тот из них, у кого есть открытая транзакция и кто сам никого не ждёт.</p>',
      wrong: ['SELECT s.session_id, s.program_name, s.open_transaction_count, COUNT(*) AS Waiters FROM sys.dm_exec_sessions s JOIN sys.dm_exec_requests r ON r.session_id = s.session_id WHERE r.blocking_session_id <> 0 GROUP BY s.session_id, s.program_name, s.open_transaction_count;', 'SELECT s.session_id, s.program_name, s.open_transaction_count, COUNT(*) AS Waiters FROM sys.dm_exec_sessions s LEFT JOIN sys.dm_exec_requests r ON r.blocking_session_id = s.session_id WHERE s.is_user_process = 1 GROUP BY s.session_id, s.program_name, s.open_transaction_count;'],
      alsoOk: ['SELECT s.session_id, s.program_name, s.open_transaction_count, (SELECT COUNT(*) FROM sys.dm_exec_requests r WHERE r.blocking_session_id = s.session_id) AS Waiters FROM sys.dm_exec_sessions s WHERE s.session_id IN (SELECT blocking_session_id FROM sys.dm_exec_requests);']
    },
    {
      id: 'ex-m31-4', pts: 2, title: 'Дорогие в среднем', write: true,
      setup: "DBCC FREEPROCCACHE;\nGO\nSELECT COUNT(*) FROM Transactions WHERE Status = N'Отклонена';\nGO 2\nSELECT COUNT(*) FROM Clients WHERE City = N'Ош';\nGO 60\nSELECT MAX(Balance) FROM Accounts;\nGO 100\nSELECT c.LastName, SUM(t.Amount) AS Total FROM Clients c JOIN Accounts a ON a.ClientID = c.ClientID JOIN Transactions t ON t.AccountID = a.AccountID GROUP BY c.LastName;",
      text: '<p>Какие <b>два</b> запроса читают больше всего страниц <b>за один запуск</b>? По <code>sys.dm_exec_query_stats</code> и <code>sys.dm_exec_sql_text(sql_handle)</code> выведите <code>execution_count</code>, <code>AvgReads</code> — среднее число логических чтений на запуск (сумму разделите на число запусков, целое число) — и <code>text</code>. Самый дорогой — первым.</p>',
      solution: 'SELECT TOP (2) q.execution_count,\n       q.total_logical_reads / q.execution_count AS AvgReads,\n       t.text\nFROM sys.dm_exec_query_stats q\nCROSS APPLY sys.dm_exec_sql_text(q.sql_handle) t\nORDER BY AvgReads DESC;',
      check: { result: true, names: true, order: [[1, 'desc']] },
      explain: '<p>Среднее получается делением <code>total_logical_reads</code> на <code>execution_count</code>. Сортировка по сумме показала бы другое: запрос по счетам дёшев, но выполнялся сто раз. Для нагрузки на сервер важнее сумма, для жалобы «отчёт долгий» — среднее.</p>',
      wrong: ['SELECT TOP (2) q.execution_count, q.total_logical_reads / q.execution_count AS AvgReads, t.text FROM sys.dm_exec_query_stats q CROSS APPLY sys.dm_exec_sql_text(q.sql_handle) t ORDER BY q.total_logical_reads DESC;', 'SELECT TOP (2) q.execution_count, q.total_logical_reads / q.execution_count AS AvgReads, t.text FROM sys.dm_exec_query_stats q CROSS APPLY sys.dm_exec_sql_text(q.sql_handle) t ORDER BY q.execution_count DESC;']
    }
  ]
});
