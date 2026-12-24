// Самопроверка: план запроса, логические чтения, секции, «Два сеанса».
// Запуск: node tools/test-plan.js            (0 — всё совпало, 1 — есть расхождения)
//         node tools/test-plan.js секции     (только случаи, в названии которых есть «секции»)
//         node tools/test-plan.js --show …   (напечатать полученное — чтобы добавить новый случай)
// PLANS: [название, скрипт, ожидаемые планы]. План — строка операторов (T.planLine), после «!» — коды предупреждений, инструкции — через « // ».
// READS: [название, скрипт, «Таблица просмотров/чтений»] — как в SET STATISTICS IO.
// LOGS:  [название, скрипт, журнал] — как в test-write.js: таблицы «a | b ;; c | d», ошибки «!547», сообщения «>текст».
// LOCKS: [название, параметры T.locksLab, «сеанс:статус=результат<аномалия>(нужна vs держат)»].
const { loadAll, T } = require('./lib.js');
const { packs, dbs } = loadAll(), args = process.argv.slice(2), show = args[0] === '--show', only = args[show ? 1 : 0];
const bank = packs.find(p => p.id === 'bank').db, NOW = Date.UTC(2026, 10, 2, 10, 0, 0);
const plans = sql => { const r = T.plan(sql, bank, { dbs, now: NOW }); return r.stmts.length ? r.stmts : [{ error: r.error }]; };
const codes = s => T.planFind(s.root, n => n.warnings.length).flatMap(n => n.warnings.map(w => w.code)).filter((c, i, l) => l.indexOf(c) === i).join(',');
const planText = sql => plans(sql).filter(s => !/^INSERT INTO [A-Z]\w* SELECT/.test(s.sql || '')).map(s => s.error ? '!' + s.error.number : T.planLine(s.root) + (codes(s) ? ' !' + codes(s) : '')).join(' // ');
const reads = sql => plans(sql).map(s => s.tables.map(t => t.name + ' ' + t.scans + '/' + t.reads + (t.lob ? '+' + t.lob : '')).join(', ')).join(' // ');
const log = sql => { const r = T.execute(sql, T.cloneDb(bank), { write: true, dbs, now: NOW }); return r.log.map(l => l.error ? '!' + l.error.number + (l.error.internal ? ' ' + l.error.message : '') : l.msg !== undefined ? (/^\(затронуто|^Команды выполнены/.test(l.msg) ? '' : '>' + l.msg) : r.results[l.result].rows.map(x => x.map(v => v === null ? 'NULL' : String(v)).join(' | ')).join(' ;; ')).filter(Boolean).join(' // '); };
const locks = o => { const r = T.locksLab(bank, Object.assign({ now: NOW }, o)); return r.map(s => s.who + ':' + s.status + (s.error ? '!' + s.error.number : '') + (s.result ? '=' + s.result.rows.map(x => x.join('|')).join(';') : '') + (s.anomaly ? '<' + s.anomaly + '>' : '') + (s.waitsFor ? '(' + s.waitsFor.want + ' vs ' + s.waitsFor.mode + ')' : '')).join(' ') + (r.waiting.length ? ' ждёт ' + r.waiting : ''); };
const IX = 'CREATE INDEX IX_acc ON Transactions (AccountID);\n', IXC = 'CREATE INDEX IX_acc ON Transactions (AccountID) INCLUDE (Amount);\n', IXD = 'CREATE INDEX IX_date ON Transactions (TransDate);\n', CITY = 'CREATE INDEX IX_city ON Clients (City);\n';
const PART = "CREATE PARTITION FUNCTION pf (date) AS RANGE RIGHT FOR VALUES ('2025-07-01', '2026-01-01', '2026-07-01');\nCREATE PARTITION SCHEME ps AS PARTITION pf ALL TO ([PRIMARY]);\nCREATE TABLE Ops (id int NOT NULL, d date NOT NULL, s money NULL, CONSTRAINT PK_Ops PRIMARY KEY (id, d)) ON ps(d);\nINSERT INTO Ops SELECT TransactionID, CAST(TransDate AS date), Amount FROM Transactions;\n";
const PMSG = '>Схема секционирования "ps" успешно создана. "PRIMARY" помечена как следующая используемая файловая группа в схеме секционирования "ps". // ';
const U = (id, s) => 'UPDATE Accounts SET Balance = ' + s + ' WHERE AccountID = ' + id, R = id => 'SELECT Balance FROM Accounts WHERE AccountID = ' + id, sc = (k, o) => { const c = T.locksScenarios[k]; return Object.assign({ a: c.a, b: c.b, order: c.order }, o); };
const PLANS = [
  // --- FOR JSON и FOR XML: строки собираются в один документ
  ['FOR JSON у внешнего запроса', 'SELECT ClientID AS id FROM Clients WHERE ClientID <= 2 ORDER BY ClientID FOR JSON PATH', 'FOR JSON(Clustered Index Seek[PK_Clients])'],
  ['FOR XML с TYPE — оператор UDX', 'SELECT TOP (3) ClientID FROM Clients ORDER BY LastName FOR XML RAW, TYPE', 'UDX{FOR XML}(Sort{Top N Sort}(Clustered Index Scan[PK_Clients]))'],
  ['FOR JSON в подзапросе с ORDER BY', 'CREATE INDEX IX_c ON Accounts (ClientID) INCLUDE (Balance);\nSELECT c.ClientID, (SELECT a.Balance FROM Accounts a WHERE a.ClientID = c.ClientID ORDER BY a.Balance FOR JSON PATH) FROM Clients c WHERE c.ClientID <= 5', 'Nested Loops{Left Outer Join}(Clustered Index Seek[PK_Clients], UDX{FOR JSON}(Sort(Index Seek[IX_c])))'],
  ['условие на документ не уходит внутрь', "SELECT j FROM (SELECT ClientID AS id FROM Clients FOR JSON PATH) x(j) WHERE j LIKE '%5%'", 'Filter(UDX{FOR JSON}(Clustered Index Scan[PK_Clients]))'],
  // --- поиск и просмотр
  ['ключ: поиск', 'SELECT * FROM Clients WHERE ClientID = 5', 'Clustered Index Seek[PK_Clients]'],
  ['без условия: просмотр', 'SELECT * FROM Clients', 'Clustered Index Scan[PK_Clients]'],
  ['куча: просмотр таблицы', "SELECT * FROM CurrencyRates WHERE Currency = 'USD'", 'Table Scan[CurrencyRates]'],
  ['диапазон по ключу', 'SELECT * FROM Clients WHERE ClientID BETWEEN 5 AND 9', 'Clustered Index Seek[PK_Clients]'],
  ['индекс и Key Lookup', IX + 'SELECT * FROM Transactions WHERE AccountID = 1005', 'Nested Loops(Index Seek[IX_acc], Key Lookup[PK_Transactions])'],
  ['много строк: просмотр выгоднее индекса', IX + 'SELECT * FROM Transactions WHERE AccountID > 1100', 'Clustered Index Scan[PK_Transactions]'],
  ['покрывающий индекс', IXC + 'SELECT AccountID, Amount FROM Transactions WHERE AccountID = 1001', 'Index Seek[IX_acc]'],
  ['ключ кластеризованного индекса есть в любом индексе', IX + 'SELECT TransactionID FROM Transactions WHERE AccountID = 1001', 'Index Seek[IX_acc]'],
  ['куча и RID Lookup', 'CREATE INDEX IX_cur ON CurrencyRates (RateDate);\nSELECT * FROM CurrencyRates WITH (INDEX(IX_cur)) WHERE RateDate = \'2026-01-15\'', 'Nested Loops(Index Seek[IX_cur], RID Lookup[CurrencyRates])'],
  ['узкий индекс читается целиком вместо таблицы', IX + 'SELECT COUNT(*) FROM Transactions', 'Stream Aggregate(Index Scan[IX_acc])'],
  ['второй столбец индекса не помогает искать', 'CREATE INDEX IX_2 ON Transactions (AccountID, TransDate);\nSELECT TransactionID FROM Transactions WHERE TransDate = \'2026-01-15\'', 'Index Scan[IX_2]'],
  ['IN — несколько поисков', 'SELECT * FROM Clients WHERE ClientID IN (1, 50, 200)', 'Clustered Index Seek[PK_Clients]'],
  ['отключённый индекс', IXC + 'ALTER INDEX IX_acc ON Transactions DISABLE;\nSELECT Amount FROM Transactions WHERE AccountID = 1001', 'Clustered Index Scan[PK_Transactions]'],
  ['подсказка INDEX', IX + 'SELECT * FROM Transactions WITH (INDEX(IX_acc)) WHERE AccountID > 1100', 'Nested Loops(Index Seek[IX_acc], Key Lookup[PK_Transactions]) !lookup'],
  // --- SARG
  ['функция над столбцом', IXD + 'SELECT TransactionID FROM Transactions WHERE YEAR(TransDate) = 2026 AND MONTH(TransDate) = 1', 'Index Scan[IX_date] !func'],
  ['то же диапазоном', IXD + "SELECT TransactionID FROM Transactions WHERE TransDate >= '2026-01-01' AND TransDate < '2026-02-01'", 'Index Seek[IX_date]'],
  ['CAST AS date — исключение', IXD + "SELECT TransactionID FROM Transactions WHERE CAST(TransDate AS date) = '2026-01-15'", 'Index Seek[IX_date] !day'],
  ['LIKE со знаком % в начале', "CREATE INDEX IX_ln ON Clients (LastName);\nSELECT LastName FROM Clients WHERE LastName LIKE N'%ов'", 'Index Scan[IX_ln] !like'],
  ['LIKE по началу строки', "CREATE INDEX IX_ln ON Clients (LastName);\nSELECT LastName FROM Clients WHERE LastName LIKE N'Аб%'", 'Index Seek[IX_ln]'],
  ['строка и число', 'CREATE INDEX IX_ph ON Clients (Phone);\nSELECT ClientID FROM Clients WHERE Phone = 996555123456', 'Index Scan[IX_ph] !convert'],
  ['varchar и nvarchar', "CREATE INDEX IX_ph ON Clients (Phone);\nSELECT ClientID FROM Clients WHERE Phone = N'996555123456'", 'Index Seek[IX_ph] !convert'],
  ['OR по разным столбцам', CITY + "SELECT ClientID FROM Clients WHERE City = N'Ош' OR ClientType = N'VIP'", 'Clustered Index Scan[PK_Clients] !or'],
  ['OR по одному столбцу — тот же IN', CITY + "SELECT ClientID FROM Clients WHERE City = N'Ош' OR City = N'Нарын'", 'Index Seek[IX_city]'],
  ['вычисление над столбцом', 'SELECT * FROM Transactions WHERE TransactionID + 1 = 500100', 'Clustered Index Scan[PK_Transactions] !calc,estimate'],
  ['вычисление на другой стороне', 'SELECT * FROM Transactions WHERE TransactionID = 500100 - 1', 'Clustered Index Seek[PK_Transactions]'],
  // --- фильтрованный и колоночный индексы
  ['фильтрованный индекс', "CREATE INDEX fx ON Loans (DaysOverdue) INCLUDE (ClientID) WHERE Status = N'Просрочен';\nSELECT ClientID FROM Loans WHERE Status = N'Просрочен' AND DaysOverdue > 30", 'Index Seek[fx]'],
  ['фильтрованный индекс и переменная', "CREATE INDEX fx ON Loans (DaysOverdue) INCLUDE (ClientID) WHERE Status = N'Просрочен';\nDECLARE @s nvarchar(20) = N'Просрочен'; SELECT ClientID FROM Loans WHERE Status = @s AND DaysOverdue > 30", 'Clustered Index Scan[PK_Loans] !filtered'],
  ['колоночный индекс', 'CREATE NONCLUSTERED COLUMNSTORE INDEX cs ON Transactions (AccountID, Amount);\nSELECT AccountID, SUM(Amount) FROM Transactions GROUP BY AccountID', 'Hash Match{Aggregate}(Columnstore Index Scan[cs])'],
  // --- соединения
  ['Nested Loops: мало строк сверху', 'SELECT t.Amount, a.Balance FROM Transactions t JOIN Accounts a ON a.AccountID = t.AccountID WHERE t.TransactionID = 500100', 'Nested Loops(Clustered Index Seek[PK_Transactions], Clustered Index Seek[PK_Accounts])'],
  ['Hash Match: большие наборы без порядка', 'SELECT t.Amount, a.Balance FROM Transactions t JOIN Accounts a ON a.AccountID = t.AccountID', 'Hash Match(Clustered Index Scan[PK_Accounts], Clustered Index Scan[PK_Transactions])'],
  ['Merge Join: порядок даёт индекс', IXC + 'SELECT t.Amount, a.Balance FROM Transactions t JOIN Accounts a ON a.AccountID = t.AccountID', 'Merge Join(Index Scan[IX_acc], Clustered Index Scan[PK_Accounts])'],
  ['подсказка способа соединения', 'SELECT t.Amount FROM Transactions t INNER LOOP JOIN Accounts a ON a.AccountID = t.AccountID', 'Nested Loops(Clustered Index Scan[PK_Transactions], Clustered Index Seek[PK_Accounts])'],
  ['OPTION (MERGE JOIN)', 'SELECT c.ClientID FROM Clients c JOIN Accounts a ON a.ClientID = c.ClientID OPTION (MERGE JOIN)', 'Merge Join(Clustered Index Scan[PK_Clients], Sort(Clustered Index Scan[PK_Accounts]))'],
  ['LEFT JOIN и условие в WHERE', "SELECT c.ClientID FROM Clients c LEFT JOIN Accounts a ON a.ClientID = c.ClientID WHERE a.Currency = 'USD'", 'Nested Loops(Clustered Index Scan[PK_Accounts], Clustered Index Seek[PK_Clients]) !outer'],
  ['LEFT JOIN … IS NULL', 'SELECT c.ClientID FROM Clients c LEFT JOIN Accounts a ON a.ClientID = c.ClientID WHERE a.AccountID IS NULL', 'Filter(Hash Match{Left Outer Join}(Clustered Index Scan[PK_Clients], Clustered Index Scan[PK_Accounts]))'],
  ['EXISTS — полусоединение', 'CREATE INDEX IX_cl ON Accounts (ClientID);\nSELECT c.ClientID FROM Clients c WHERE EXISTS (SELECT 1 FROM Accounts a WHERE a.ClientID = c.ClientID)', 'Merge Join{Left Semi Join}(Clustered Index Scan[PK_Clients], Index Scan[IX_cl])'],
  ['NOT IN и NULL', 'SELECT EmployeeID FROM Employees WHERE EmployeeID NOT IN (SELECT ManagerID FROM Employees)', 'Nested Loops{Left Anti Semi Join}(Clustered Index Scan[PK_Employees], Clustered Index Scan[PK_Employees]) !notin'],
  ['декартово произведение', 'SELECT c.LastName, b.City FROM Clients c, Branches b', 'Nested Loops(Clustered Index Scan[PK_Branches], Clustered Index Scan[PK_Clients]) !nojoin'],
  ['соединение по выражению', 'SELECT 1 FROM Clients c JOIN Accounts a ON a.ClientID + 0 = c.ClientID', 'Hash Match(Clustered Index Scan[PK_Clients], Clustered Index Scan[PK_Accounts]) !func'],
  // --- сортировка, группы, TOP, окна
  ['ORDER BY по ключу без сортировки', 'SELECT * FROM Clients ORDER BY ClientID DESC', 'Clustered Index Scan[PK_Clients]'],
  ['ORDER BY без индекса', 'SELECT * FROM Clients ORDER BY LastName', 'Sort(Clustered Index Scan[PK_Clients])'],
  ['TOP по индексу', 'SELECT TOP (3) * FROM Transactions ORDER BY TransactionID DESC', 'Top(Clustered Index Scan[PK_Transactions])'],
  ['TOP с сортировкой', 'SELECT TOP (3) * FROM Transactions ORDER BY Amount DESC', 'Sort{Top N Sort}(Clustered Index Scan[PK_Transactions])'],
  ['OFFSET FETCH', 'SELECT * FROM Clients ORDER BY ClientID OFFSET 20 ROWS FETCH NEXT 10 ROWS ONLY', 'Top(Clustered Index Scan[PK_Clients])'],
  ['GROUP BY: порядок даёт индекс', IXC + 'SELECT AccountID, SUM(Amount) FROM Transactions GROUP BY AccountID', 'Stream Aggregate(Index Scan[IX_acc])'],
  ['GROUP BY без индекса', 'SELECT AccountID, SUM(Amount) FROM Transactions GROUP BY AccountID', 'Hash Match{Aggregate}(Clustered Index Scan[PK_Transactions])'],
  ['HAVING', 'SELECT City, COUNT(*) FROM Clients GROUP BY City HAVING COUNT(*) > 10', 'Filter(Stream Aggregate(Sort(Clustered Index Scan[PK_Clients])))'],
  ['MAX по ключу', 'SELECT MAX(TransactionID) FROM Transactions', 'Stream Aggregate(Top(Clustered Index Scan[PK_Transactions]))'],
  ['DISTINCT', 'SELECT DISTINCT City FROM Clients', 'Sort{Distinct Sort}(Clustered Index Scan[PK_Clients])'],
  ['DISTINCT по ключу не нужен', 'SELECT DISTINCT ClientID, City FROM Clients', 'Clustered Index Scan[PK_Clients] !distinct'],
  ['ROW_NUMBER', 'SELECT ROW_NUMBER() OVER (PARTITION BY City ORDER BY LastName) FROM Clients', 'Sequence Project(Segment(Sort(Clustered Index Scan[PK_Clients])))'],
  ['нарастающий итог без рамки', 'SELECT SUM(Balance) OVER (ORDER BY AccountID) FROM Accounts', 'Stream Aggregate(Window Spool(Segment(Clustered Index Scan[PK_Accounts]))) !range'],
  ['UNION и UNION ALL', 'SELECT City FROM Clients UNION ALL SELECT City FROM Branches; SELECT City FROM Clients UNION SELECT City FROM Branches', 'Concatenation(Clustered Index Scan[PK_Clients], Clustered Index Scan[PK_Branches]) // Sort{Distinct Sort}(Concatenation(Clustered Index Scan[PK_Clients], Clustered Index Scan[PK_Branches])) !union'],
  // --- подзапросы, CTE, представления
  ['условие проталкивается в CTE', 'WITH x AS (SELECT * FROM Transactions) SELECT * FROM x WHERE TransactionID = 500100', 'Clustered Index Seek[PK_Transactions]'],
  ['условие проталкивается в группировку', 'SELECT * FROM (SELECT AccountID, COUNT(*) AS n FROM Accounts GROUP BY AccountID) g WHERE AccountID = 1001', 'Stream Aggregate(Clustered Index Seek[PK_Accounts])'],
  ['CTE читается при каждом обращении', 'WITH x AS (SELECT COUNT(*) AS n FROM Accounts) SELECT a.n, b.n FROM x a CROSS JOIN x b', 'Nested Loops(Stream Aggregate(Clustered Index Scan[PK_Accounts]), Stream Aggregate(Clustered Index Scan[PK_Accounts]))'],
  ['подзапрос для каждой строки: временный индекс', 'SELECT c.ClientID, (SELECT COUNT(*) FROM Accounts a WHERE a.ClientID = c.ClientID) FROM Clients c', 'Nested Loops{Left Outer Join}(Clustered Index Scan[PK_Clients], Stream Aggregate(Index Spool[Accounts](Clustered Index Scan[PK_Accounts]))) !spool'],
  ['APPLY с TOP и индексом', 'CREATE INDEX IX_ad ON Transactions (AccountID, TransDate) INCLUDE (Amount);\nSELECT a.AccountID, x.Amount FROM Accounts a CROSS APPLY (SELECT TOP (1) t.Amount FROM Transactions t WHERE t.AccountID = a.AccountID ORDER BY t.TransDate DESC) x', 'Nested Loops(Clustered Index Scan[PK_Accounts], Top(Index Seek[IX_ad]))'],
  ['подзапрос по столбцу группировки', "SELECT c.City, (SELECT COUNT(*) FROM Branches b WHERE b.City = c.City) FROM Clients c GROUP BY c.City", 'Nested Loops{Left Outer Join}(Stream Aggregate(Sort(Clustered Index Scan[PK_Clients])), Stream Aggregate(Clustered Index Scan[PK_Branches]))'],
  ['рекурсивное CTE', 'WITH r AS (SELECT EmployeeID FROM Employees WHERE ManagerID IS NULL UNION ALL SELECT e.EmployeeID FROM Employees e JOIN r ON r.EmployeeID = e.ManagerID) SELECT * FROM r', 'Index Spool(Concatenation(Clustered Index Scan[PK_Employees], Nested Loops(Table Spool, Clustered Index Scan[PK_Employees])))'],
  ['условие, которое не выполнится никогда', 'SELECT * FROM Clients WHERE 1 = 0', 'Constant Scan'],
  ['скалярная функция', 'CREATE FUNCTION dbo.f (@n int) RETURNS int AS BEGIN RETURN @n * 2; END;\nGO\nSELECT dbo.f(ClientID) FROM Clients', 'Compute Scalar(Clustered Index Scan[PK_Clients]) !udf'],
  // --- изменение данных
  ['INSERT и внешний ключ', "INSERT INTO Accounts VALUES (1, 'a', 1, 'KGS', N'x', '2026-01-01', NULL, 5)", 'Assert(Nested Loops{Left Semi Join}(Clustered Index Insert[PK_Accounts](Constant Scan), Clustered Index Seek[PK_Clients]))'],
  ['UPDATE по ключу', 'UPDATE Accounts SET Balance = 0 WHERE AccountID = 1001', 'Clustered Index Update[PK_Accounts](Clustered Index Seek[PK_Accounts])'],
  ['UPDATE столбца индекса, по которому ищем', CITY + "UPDATE Clients SET City = N'X' WHERE City = N'Ош'", 'Clustered Index Update[PK_Clients](Table Spool(Index Seek[IX_city]))'],
  ['DELETE: внешний ключ без индекса', 'DELETE FROM Accounts WHERE AccountID = 1', 'Assert(Nested Loops{Left Semi Join}(Clustered Index Delete[PK_Accounts](Clustered Index Seek[PK_Accounts]), Clustered Index Scan[PK_Transactions])) !fkscan'],
  ['DELETE: внешний ключ с индексом', IX + 'DELETE FROM Accounts WHERE AccountID = 1', 'Assert(Nested Loops{Left Semi Join}(Clustered Index Delete[PK_Accounts](Clustered Index Seek[PK_Accounts]), Index Seek[IX_acc]))'],
  ['MERGE', 'MERGE ImportRaw AS t USING (VALUES (1), (99)) AS s (id) ON t.RowID = s.id WHEN MATCHED THEN DELETE;', 'Clustered Index Merge[PK_ImportRaw](Compute Scalar(Nested Loops(Constant Scan, Clustered Index Seek[PK_ImportRaw])))'],
  ['SELECT INTO и временная таблица', 'SELECT * INTO #t FROM Accounts; CREATE CLUSTERED INDEX cx ON #t (AccountID); SELECT * FROM #t WHERE AccountID = 1001', 'Table Insert[#t](Clustered Index Scan[PK_Accounts]) // Clustered Index Seek[cx]'],
  ['ошибка в имени', 'SELECT * FROM Nope', '!208']
];
const READS = [
  ['чтения: поиск по ключу и полный просмотр', 'SELECT * FROM Transactions WHERE TransactionID = 500100; SELECT * FROM Transactions', 'Transactions 0/2 // Transactions 1/178'],
  ['чтения: индекс и Key Lookup', IX + 'SELECT * FROM Transactions WHERE AccountID = 1005', 'Transactions 1/78'],
  ['чтения: Nested Loops ищет для каждой строки', "SELECT a.AccountID, c.LastName FROM Accounts a JOIN Clients c ON c.ClientID = a.ClientID WHERE a.Currency = 'USD'", 'Accounts 1/5, Clients 0/82'],
  ['чтения: колоночный индекс', 'CREATE NONCLUSTERED COLUMNSTORE INDEX cs ON Transactions (AccountID, Amount);\nSELECT SUM(Amount) FROM Transactions', 'Transactions 1/0+3'],
  ['чтения: UPDATE и лишний индекс', "UPDATE Accounts SET Balance = 0 WHERE AccountID = 1001;\nCREATE INDEX IX_b ON Accounts (Balance);\nUPDATE Accounts SET Balance = 0 WHERE AccountID = 1001", 'Accounts 0/4 // Accounts 0/6'],
  ['чтения: секции — одна, все, поиск без столбца секционирования', PART + "SELECT SUM(s) FROM Ops WHERE d >= '2026-01-01' AND d < '2026-07-01'; SELECT SUM(s) FROM Ops; SELECT * FROM Ops WHERE id = 500100", 'Ops 0/20432, Transactions 1/178 // Ops 1/10 // Ops 4/36 // Ops 4/8']
];
const LOGS = [
  ['SET STATISTICS IO', 'SET STATISTICS IO ON; SELECT ClientID FROM Clients WHERE ClientID = 5', '5 // >Таблица "Clients". Число просмотров 0, логических операций чтения 2, физических операций чтения 0, операций чтения, выполненных с упреждением 0, логических операций чтения больших объектов 0, физических операций чтения больших объектов 0, операций чтения больших объектов, выполненных с упреждением 0.'],
  ['SET STATISTICS TIME: числа одинаковы у всех', 'SET STATISTICS TIME ON; SELECT COUNT(*) FROM Transactions', '>Время синтаксического анализа и компиляции SQL Server:\n время ЦП = 0 мс, истекшее время = 1 мс. // 10216 // >Время работы SQL Server:\n Время ЦП = 13 мс, затраченное время = 16 мс.'],
  ['SET SHOWPLAN_TEXT: команда не выполняется', 'SET SHOWPLAN_TEXT ON;\nGO\nDELETE FROM ImportRaw WHERE RowID = 1;\nGO\nSET SHOWPLAN_TEXT OFF;\nGO\nSELECT COUNT(*) FROM ImportRaw', 'DELETE FROM ImportRaw WHERE RowID = 1 //   |--Clustered Index Delete(OBJECT:([Bank].[dbo].[ImportRaw].[PK_ImportRaw])) ;;        |--Clustered Index Seek(OBJECT:([Bank].[dbo].[ImportRaw].[PK_ImportRaw]), SEEK:([Bank].[dbo].[ImportRaw].[RowID]=1) ORDERED FORWARD) // 15'],
  ['SET SHOWPLAN — единственная в пакете', 'SET SHOWPLAN_ALL ON; SELECT 1', '!1067'],
  ['секции: номер по значению, LEFT и RIGHT', "CREATE PARTITION FUNCTION l (int) AS RANGE LEFT FOR VALUES (10, 20); CREATE PARTITION FUNCTION r (int) AS RANGE RIGHT FOR VALUES (10, 20); SELECT $PARTITION.l(10), $PARTITION.r(10), $PARTITION.l(21), $PARTITION.r(NULL)", '1 | 2 | 3 | 1'],
  ['секции: строки в sys.partitions', PART + "SELECT partition_number, rows FROM sys.partitions WHERE object_id = OBJECT_ID('Ops')", PMSG + '1 | 2397 ;; 2 | 2607 ;; 3 | 2981 ;; 4 | 2231'],
  ['секции: место по sys.allocation_units', PART + "SELECT p.partition_number, a.used_pages - a.data_pages, a.data_space_id FROM sys.partitions p JOIN sys.allocation_units a ON a.container_id = p.hobt_id WHERE p.object_id = OBJECT_ID('Ops')", PMSG + '1 | 2 | 1 ;; 2 | 2 | 1 ;; 3 | 2 | 1 ;; 4 | 2 | 1'],
  ['сжатие видно в sys.partitions', "ALTER TABLE Transactions REBUILD WITH (DATA_COMPRESSION = PAGE); SELECT data_compression, data_compression_desc, rows FROM sys.partitions WHERE data_compression > 0", '2 | PAGE | 10216'],
  ['секции: TRUNCATE одной', PART + "TRUNCATE TABLE Ops WITH (PARTITIONS (1, 3 TO 4)); SELECT $PARTITION.pf(d), COUNT(*) FROM Ops GROUP BY $PARTITION.pf(d); TRUNCATE TABLE Ops WITH (PARTITIONS (9))", PMSG + '2 | 2607 // !7722'],
  ['секции: SWITCH наружу и обратно', PART + "CREATE TABLE Old (id int NOT NULL, d date NOT NULL, s money NULL, CONSTRAINT PK_Old PRIMARY KEY (id, d)); ALTER TABLE Ops SWITCH PARTITION 1 TO Old; SELECT COUNT(*) FROM Old; ALTER TABLE Old SWITCH TO Ops PARTITION 1; ALTER TABLE Old ADD CHECK (d < '2025-07-01'); ALTER TABLE Old SWITCH TO Ops PARTITION 1; SELECT COUNT(*) FROM Old", PMSG + '2397 // !4982 // 0'],
  ['секции: SPLIT и MERGE', PART + "ALTER PARTITION FUNCTION pf() SPLIT RANGE ('2027-01-01'); ALTER PARTITION FUNCTION pf() SPLIT RANGE ('2028-01-01'); ALTER PARTITION FUNCTION pf() MERGE RANGE ('2025-07-01'); SELECT boundary_id, value FROM sys.partition_range_values", PMSG + '!7710 // 1 | 2026-01-01 ;; 2 | 2026-07-01 ;; 3 | 2027-01-01'],
  ['секции: уникальный ключ без столбца секционирования', PART + 'CREATE TABLE K (id int PRIMARY KEY, d date) ON ps(d)', PMSG + '!1908'],
  ['секции: другой тип столбца', PART + 'CREATE TABLE K (id int, d datetime) ON ps(d)', PMSG + '!7726'],
  ['секции: функция и схема заняты', PART + 'DROP PARTITION FUNCTION pf; DROP PARTITION SCHEME ps; DROP TABLE Ops; DROP PARTITION SCHEME ps; DROP PARTITION FUNCTION pf; SELECT COUNT(*) FROM sys.partition_schemes', PMSG + '!7706 // !7717 // 0'],
  ['секции: отмена вместе с транзакцией', 'BEGIN TRAN; CREATE PARTITION FUNCTION f (int) AS RANGE LEFT FOR VALUES (1); ROLLBACK; SELECT COUNT(*) FROM sys.partition_functions', '0']
];
const LOCKS = [
  ['блокировки: грязное чтение', sc('dirty', { isolationB: 'READ UNCOMMITTED' }), 'a:ok a:ok b:ok=1001|0.00<dirty> a:ok<dirty> b:ok=1001|365424.13'],
  ['блокировки: READ COMMITTED ждёт', sc('dirty'), 'a:ok a:ok b:wait(S vs X) a:ok b:resumed=1001|365424.13 b:ok=1001|365424.13'],
  ['блокировки: READ_COMMITTED_SNAPSHOT не ждёт', sc('dirty', { rcsi: true }), 'a:ok a:ok b:ok=1001|365424.13 a:ok b:ok=1001|365424.13'],
  ['блокировки: неповторяемое чтение', sc('nonrepeatable'), 'a:ok a:ok=1001|365424.13 b:ok a:ok=1001|500.00<nonrepeatable> a:ok'],
  ['блокировки: REPEATABLE READ держит S', sc('nonrepeatable', { isolationA: 'REPEATABLE READ' }), 'a:ok a:ok=1001|365424.13 b:wait(X vs S) a:ok=1001|365424.13 a:ok b:resumed'],
  ['блокировки: фантом при REPEATABLE READ', sc('phantom', { isolationA: 'REPEATABLE READ' }), 'a:ok a:ok=2 b:ok a:ok=3<phantom> a:ok'],
  ['блокировки: SERIALIZABLE не пускает вставку', sc('phantom', { isolationA: 'SERIALIZABLE' }), 'a:ok a:ok=2 b:wait(RangeI-N vs RangeS-S) a:ok=2 a:ok b:resumed'],
  ['блокировки: потерянное обновление', sc('lost'), 'a:ok a:ok a:ok b:ok b:ok b:ok a:ok a:ok b:ok<lost> b:ok b:ok=1001|365224.13'],
  ['блокировки: REPEATABLE READ — взаимоблокировка вместо потери', sc('lost', { isolationA: 'REPEATABLE READ', isolationB: 'REPEATABLE READ' }), 'a:ok a:ok a:ok b:ok b:ok b:ok a:wait(X vs S) b:wait(X vs S) b:error!1205<deadlock> a:resumed a:ok b:ok=1001|365324.13'],
  ['блокировки: SNAPSHOT — конфликт 3960', sc('lost', { isolationA: 'SNAPSHOT', isolationB: 'SNAPSHOT' }), 'a:ok a:ok a:ok b:ok b:ok b:ok a:ok a:ok b:error!3960<conflict> b:ok=1001|365324.13'],
  ['блокировки: UPDLOCK', sc('updlock'), 'a:ok a:ok a:ok b:ok b:ok b:wait(U vs U) a:ok a:ok b:resumed b:ok b:ok b:ok=1001|365124.13'],
  ['блокировки: взаимоблокировка и жертва', sc('deadlock'), 'a:ok a:ok b:ok b:ok a:wait(U vs X) b:wait(U vs X) b:error!1205<deadlock> a:resumed a:ok'],
  ['блокировки: DEADLOCK_PRIORITY', { a: ['BEGIN TRAN', U(1001, 1), U(1002, 1), 'COMMIT'], b: ['SET DEADLOCK_PRIORITY HIGH', 'BEGIN TRAN', U(1002, 2), U(1001, 2), 'COMMIT', R(1001)], order: ['a', 'a', 'b', 'b', 'b', 'a', 'b', 'a', 'b', 'b'] }, 'a:ok a:ok b:ok b:ok b:ok a:wait(U vs X) b:wait(U vs X) a:error!1205<deadlock> b:resumed b:ok b:ok=2.00'],
  ['блокировки: просмотр без индекса упирается в чужую строку', sc('scan'), 'a:ok a:ok b:ok=1005|0.00 b:wait(S vs X) a:ok b:resumed=1003|1938.83'],
  ['блокировки: атомарный UPDATE не теряет изменений', { a: ['BEGIN TRAN', U(1001, 'Balance - 1'), 'COMMIT'], b: [U(1001, 'Balance - 2'), R(1001)], order: ['a', 'a', 'b', 'a', 'b'] }, 'a:ok a:ok b:wait(U vs X) a:ok b:resumed b:ok=365421.13'],
  ['блокировки: диапазон по ключу', { a: ['SET TRANSACTION ISOLATION LEVEL SERIALIZABLE', 'BEGIN TRAN', 'SELECT COUNT(*) FROM ImportRaw WHERE RowID BETWEEN 5 AND 100', 'COMMIT'], b: ["INSERT INTO ImportRaw VALUES (200, N'a', N'b', NULL, '1', NULL, NULL)", "INSERT INTO ImportRaw VALUES (50, N'a', N'b', NULL, '1', NULL, NULL)"], order: ['a', 'a', 'a', 'b', 'b', 'a'] }, 'a:ok a:ok a:ok=11 b:ok b:wait(RangeI-N vs RangeS-S) a:ok b:resumed'],
  ['блокировки: чужой незафиксированный ключ', { a: ['BEGIN TRAN', "INSERT INTO Branches VALUES (99, N'х', N'х', N'х', '20260101')", 'COMMIT'], b: ["INSERT INTO Branches VALUES (99, N'у', N'у', N'у', '20260101')"], order: ['a', 'a', 'b', 'a'] }, 'a:ok a:ok b:wait(S vs X) a:ok b:error!2627'],
  ['блокировки: READPAST и NOLOCK', { a: ['BEGIN TRAN', 'DELETE FROM ImportRaw WHERE RowID = 3'], b: ['SELECT COUNT(*) FROM ImportRaw WITH (READPAST)', 'SELECT COUNT(*) FROM ImportRaw WITH (NOLOCK)'], order: ['a', 'a', 'b', 'b'] }, 'a:ok a:ok b:ok=14 b:ok=14<dirty>'],
  ['блокировки: DELETE TOP … READPAST берёт следующую свободную строку', { a: ['BEGIN TRAN', 'DELETE TOP (1) FROM ImportRaw WITH (ROWLOCK, READPAST) OUTPUT deleted.RowID', 'COMMIT'], b: ['DELETE TOP (1) FROM ImportRaw WITH (ROWLOCK, READPAST) OUTPUT deleted.RowID', 'SELECT COUNT(*) FROM ImportRaw'], order: ['a', 'a', 'b', 'a', 'b'] }, 'a:ok a:ok=1 b:ok=2 a:ok b:ok=13'],
  ['блокировки: изменение схемы останавливает и NOLOCK', { a: ['BEGIN TRAN', 'ALTER TABLE ImportRaw ADD z int NULL'], b: ['SELECT COUNT(*) FROM ImportRaw WITH (NOLOCK)'], order: ['a', 'a', 'b'] }, 'a:ok a:ok b:wait(Sch-S vs Sch-M) ждёт b'],
  ['блокировки: LOCK_TIMEOUT', { a: ['BEGIN TRAN', U(1001, 1)], b: ['SET LOCK_TIMEOUT 1000', R(1001)], order: ['a', 'a', 'b', 'b'] }, 'a:ok a:ok b:ok b:error!1222'],
  ['блокировки: точка сохранения', { a: ['BEGIN TRAN', U(1001, 1), 'SAVE TRAN p', U(1001, 2), 'ROLLBACK TRAN p', 'COMMIT', R(1001)] }, 'a:ok a:ok a:ok a:ok a:ok a:ok a:ok=1.00']
];
let bad = 0, n = 0;
function fail(name, want, got) { bad++; console.log('РАСХОЖДЕНИЕ: ' + name + '\n  ожидалось: ' + want + '\n  получено:  ' + got); }
[[PLANS, planText], [READS, reads], [LOGS, log], [LOCKS, locks]].forEach(([list, fn]) => list.forEach(([name, input, want]) => {
  if (only && !name.includes(only)) return; n++; const got = fn(input);
  if (show) console.log('• ' + name + '\n    ' + got); else if (got !== want) fail(name, want, got);
}));
if (show) process.exit(0);
if (!only) {
  // в SHOWPLAN сборки документа у внешнего запроса нет: сервер делает её при отправке ответа; с TYPE — есть
  const sp = x => T.execute('SET SHOWPLAN_TEXT ON\nGO\nSELECT ClientID AS id FROM Clients FOR XML RAW' + x, bank, { dbs }).results[1].rows.map(y => y[0]).join(); if (/FOR XML/.test(sp('')) || !/UDX\(FOR XML\)/.test(sp(', TYPE'))) fail('SHOWPLAN и FOR XML', 'UDX только с TYPE', sp('') + ' // ' + sp(', TYPE'));
  // совет о недостающем индексе: с ним план действительно становится дешевле
  const q = 'SELECT TransDate, Amount FROM Transactions WHERE AccountID = 1001', m = T.plan(q, bank, { dbs }).stmts[0], w = 'CREATE NONCLUSTERED INDEX [IX_Transactions_AccountID]\nON [dbo].[Transactions] ([AccountID])\nINCLUDE ([TransDate], [Amount]);';
  if (m.missingIndex !== w) fail('недостающий индекс', w, m.missingIndex);
  const after = T.plan(m.missingIndex + '\n' + q, bank, { dbs }).stmts[0]; if (!(after.totalCost < m.totalCost * 0.2) || after.missingIndex) fail('после создания индекса', 'дешевле в 5 раз и без нового совета', after.totalCost + ' против ' + m.totalCost);
  // план не меняет базу и считается по состоянию до запуска
  const db = T.cloneDb(bank), r = T.execute('DELETE FROM ImportRaw', db, { write: true }), p = r.plan().stmts[0]; if (p.root.rows !== 15 || db.tables.importraw.rows.length || bank.tables.importraw.rows.length !== 15) fail('план после DELETE', '15 строк', p.root.rows);
  // у каждого оператора есть пояснение; число строк в корне плана равно ответу движка; одинаковый запрос — одинаковый план
  let ops = {}, checked = 0; const seen = new Set();
  packs.forEach(pk => (pk.examples || []).concat(...(pk.modules || []).map(x => x.lessons || []).flat().map(l => l.steps || [])).forEach(e => { if (e.sql && !seen.has(pk.id + e.sql)) { seen.add(pk.id + e.sql); test(pk, e.sql); } }));
  globalThis.COURSE.modules.forEach(x => x.lessons.forEach(l => (l.steps || []).forEach(s => { if (s.sql && !seen.has('bank' + s.sql)) { seen.add('bank' + s.sql); test(packs[0], s.sql); } })));
  function test(pk, sql) {
    const e = T.execute(sql, pk.db, { dbs, now: pk.today }), pl = T.plan(sql, pk.db, { dbs, now: pk.today }); if (e.error) return; const sel = pl.stmts.filter(s => s.kind === 'SELECT'); checked++;
    pl.stmts.forEach(s => { if (s.error) return fail('план запроса', 'без ошибки', s.error.message + '\n' + sql); T.planFind(s.root, () => true).forEach(x => { ops[x.op] = 1; if (!T.planHelp[x.op]) fail('пояснение к оператору', x.op, 'нет в T.planHelp'); if (!(x.reads >= 0) || !(x.rows >= 0) || !(x.cost >= 0) || !(x.estRows >= 1)) fail('числа оператора ' + x.op, 'не меньше нуля', JSON.stringify([x.rows, x.estRows, x.reads, x.cost]) + '\n' + sql); }); });
    if (sel.length === e.results.length) sel.forEach((s, i) => { if (s.root && s.root.rows !== e.results[i].rows.length) fail('строк в корне плана', e.results[i].rows.length, s.root.rows + '\n' + sql); });
  }
  const one = 'SELECT c.City, SUM(a.Balance) FROM Clients c JOIN Accounts a ON a.ClientID = c.ClientID GROUP BY c.City', x1 = T.planText(T.plan(one, bank, {}).stmts[0].root), x2 = T.planText(T.plan(one, T.cloneDb(bank), {}).stmts[0].root); if (x1 !== x2) fail('план повторяется', x1, x2);
  console.log('Планы запросов курса: ' + checked + ', разных операторов ' + Object.keys(ops).length);
}
console.log('План, чтения, секции, блокировки: случаев ' + n + ', расхождений ' + bad);
process.exit(bad ? 1 : 0);
