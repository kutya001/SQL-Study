// Самопроверка движка: изменение данных, объекты базы, процедуры, транзакции.
// Запуск: node tools/test-write.js        (0 — всё совпало, 1 — есть расхождения)
//         node tools/test-write.js FK     (только случаи, в названии которых есть «FK»)
// Случай: [название, скрипт, ожидаемый журнал]. Скрипт выполняется на копии базы Bank.
// Журнал — по порядку: таблицы «a | b ;; c | d», ошибки «!547», PRINT и другие сообщения «>текст»; строки «(затронуто строк…)» не пишутся.
const { loadAll, T } = require('./lib.js');
const { packs, dbs } = loadAll();
const bank = packs.find(p => p.id === 'bank').db, only = process.argv[2];
function log(sql) {
  const r = T.execute(sql, T.cloneDb(bank), { write: true, dbs, now: Date.UTC(2026, 10, 2, 10, 0, 0) });
  return r.log.map(l => l.error ? '!' + l.error.number + (l.error.internal ? ' ' + l.error.message : '') : l.msg !== undefined ? (/^\(затронуто|^Команды выполнены/.test(l.msg) ? '' : '>' + l.msg)
    : r.results[l.result].rows.map(row => row.map(v => v === null ? 'NULL' : String(v)).join(' | ')).join(' ;; ')).filter(Boolean).join(' // ');
}
const T1 = 'CREATE TABLE T (id int PRIMARY KEY, n nvarchar(10), q int);\nINSERT INTO T VALUES (1, N\'а\', 10), (2, N\'б\', 20), (3, N\'в\', 30);\n';
const PC = 'CREATE TABLE P (id int PRIMARY KEY, n nvarchar(20));\nCREATE TABLE C (id int PRIMARY KEY, pid int NULL CONSTRAINT FK_C REFERENCES P (id) @);\nINSERT INTO P VALUES (1, N\'а\'), (2, N\'б\');\nINSERT INTO C VALUES (1, 1), (2, 1), (3, 2), (4, NULL);\n';
const pc = act => PC.replace('@', act);
const CASES = [
  // --- INSERT
  ['INSERT по списку столбцов', T1 + 'INSERT INTO T (q, id) VALUES (5, 9); SELECT * FROM T WHERE id = 9', '9 | NULL | 5'],
  ['INSERT: повтор ключа, пакет продолжается', T1 + "INSERT INTO T VALUES (1, N'х', 1); PRINT 'дальше'", '!2627 // >дальше'],
  ['INSERT: несколько строк — всё или ничего', T1 + "INSERT INTO T VALUES (4, N'г', 1), (1, N'х', 1); SELECT COUNT(*) FROM T", '!2627 // 3'],
  ['INSERT: лишнее значение', T1 + 'INSERT INTO T VALUES (1, 2, 3, 4)', '!213'],
  ['INSERT: список короче значений', T1 + 'INSERT INTO T (id) VALUES (1, 2)', '!110'],
  ['INSERT: список длиннее значений', T1 + 'INSERT INTO T (id, n) VALUES (1)', '!109'],
  ['INSERT SELECT: число столбцов', T1 + 'INSERT INTO T (id, n) SELECT 1', '!120'],
  ['INSERT: длинная строка', T1 + "INSERT INTO T VALUES (4, N'12345678901', 1)", '!2628'],
  ['INSERT: NULL в ключ', T1 + 'INSERT INTO T (n) VALUES (N\'х\')', '!515'],
  ['INSERT DEFAULT и DEFAULT VALUES', 'CREATE TABLE D (id int IDENTITY, a int DEFAULT 7, b nvarchar(5) DEFAULT N\'нет\'); INSERT INTO D DEFAULT VALUES; INSERT INTO D (a, b) VALUES (DEFAULT, N\'да\'); SELECT * FROM D', '1 | 7 | нет ;; 2 | 7 | да'],
  ['INSERT EXEC', "CREATE TABLE #r (a int); INSERT INTO #r EXEC (N'SELECT 5 UNION ALL SELECT 6'); SELECT SUM(a) FROM #r", '11'],
  ['IDENTITY: номер не возвращается', 'CREATE TABLE D (id int IDENTITY(10, 5) PRIMARY KEY, a int CHECK (a > 0)); INSERT INTO D VALUES (1); INSERT INTO D VALUES (-1); INSERT INTO D VALUES (2); SELECT * FROM D; SELECT SCOPE_IDENTITY(), @@IDENTITY, IDENT_CURRENT(\'D\')', '!547 // 10 | 1 ;; 20 | 2 // 20 | 20 | 20'],
  ['IDENTITY: явный номер', 'CREATE TABLE D (id int IDENTITY, a int); INSERT INTO D (id, a) VALUES (5, 1); SET IDENTITY_INSERT D ON; INSERT INTO D (id, a) VALUES (5, 1); SET IDENTITY_INSERT D OFF; INSERT INTO D VALUES (2); SELECT * FROM D', '!544 // 5 | 1 ;; 6 | 2'],
  ['IDENTITY: явный номер без списка столбцов', 'CREATE TABLE D (id int IDENTITY, a int); INSERT INTO D VALUES (5, 1);\nGO\nSET IDENTITY_INSERT D ON;\nGO\nINSERT INTO D VALUES (5, 1);\nGO\nINSERT INTO D VALUES (1);\nGO\nINSERT INTO D (id, a) VALUES (7, 1); SELECT * FROM D', '!8101 // !8101 // !545 // 7 | 1'],
  ['ROLLBACK не возвращает счётчик IDENTITY', 'CREATE TABLE D (id int IDENTITY, a int); BEGIN TRAN; INSERT INTO D VALUES (1); ROLLBACK; INSERT INTO D VALUES (2); SELECT id FROM D', '2'],
  ['SELECT INTO сохраняет IDENTITY и NOT NULL, но не ключ', T1 + "SELECT * INTO T2 FROM T; SELECT COLUMNPROPERTY(OBJECT_ID('T2'), 'id', 'AllowsNull'), OBJECTPROPERTY(OBJECT_ID('T2'), 'TableHasPrimaryKey')", '0 | 0'],
  // --- UPDATE
  ['UPDATE с FROM и JOIN', T1 + 'UPDATE t SET q = t.q + v.x FROM T t JOIN (VALUES (1, 1), (3, 3)) v (id, x) ON v.id = t.id; SELECT q FROM T ORDER BY id', '11 ;; 20 ;; 33'],
  ['UPDATE: обмен значений', "CREATE TABLE S (a int, b int); INSERT INTO S VALUES (1, 2); UPDATE S SET a = b, b = a; SELECT * FROM S", '2 | 1'],
  ['UPDATE с переменной', T1 + 'DECLARE @s int = 0; UPDATE T SET @s = q = @s + q; SELECT q, @s FROM T', '10 | 60 ;; 30 | 60 ;; 60 | 60'],
  ['UPDATE += и OUTPUT', T1 + 'UPDATE T SET q += 1 OUTPUT deleted.q, inserted.q WHERE id > 1', '20 | 21 ;; 30 | 31'],
  ['UPDATE через CTE', T1 + 'WITH x AS (SELECT q, ROW_NUMBER() OVER (ORDER BY id DESC) AS r FROM T) UPDATE x SET q = r; SELECT q FROM T ORDER BY id', '3 ;; 2 ;; 1'],
  ['UPDATE TOP', T1 + 'UPDATE TOP (2) T SET q = 0; SELECT COUNT(*) FROM T WHERE q = 0; SELECT @@ROWCOUNT', '2 // 1'],
  ['UPDATE: столбца нет', T1 + 'UPDATE T SET zz = 1', '!207'],
  // --- DELETE
  ['DELETE: удаление повторов', "CREATE TABLE #x (a int, b int); INSERT INTO #x VALUES (1, 1), (1, 1), (2, 2), (1, 1); WITH d AS (SELECT *, ROW_NUMBER() OVER (PARTITION BY a, b ORDER BY a) AS rn FROM #x) DELETE FROM d WHERE rn > 1; SELECT * FROM #x", '1 | 1 ;; 2 | 2'],
  ['DELETE с JOIN', T1 + 'DELETE t FROM T t JOIN (VALUES (2)) v (id) ON v.id = t.id; SELECT id FROM T', '1 ;; 3'],
  ['DELETE OUTPUT INTO', T1 + 'DECLARE @d TABLE (id int); DELETE FROM T OUTPUT deleted.id INTO @d WHERE q > 10; SELECT * FROM @d', '2 ;; 3'],
  ['TRUNCATE сбрасывает IDENTITY, DELETE — нет', 'CREATE TABLE D (id int IDENTITY, a int); INSERT INTO D VALUES (1), (2); DELETE FROM D; INSERT INTO D VALUES (3); SELECT id FROM D; TRUNCATE TABLE D; INSERT INTO D VALUES (4); SELECT id FROM D', '3 // 1'],
  // --- MERGE
  ['MERGE: три ветки', T1 + "MERGE T AS t USING (VALUES (2, N'Б', 5), (4, N'г', 40)) AS s (id, n, q) ON t.id = s.id WHEN MATCHED THEN UPDATE SET n = s.n, q += s.q WHEN NOT MATCHED THEN INSERT VALUES (s.id, s.n, s.q) WHEN NOT MATCHED BY SOURCE THEN DELETE OUTPUT $action; SELECT * FROM T", 'DELETE ;; UPDATE ;; DELETE ;; INSERT // 2 | Б | 25 ;; 4 | г | 40'],
  ['MERGE: повторы в источнике', T1 + 'MERGE T AS t USING (VALUES (2, 1), (2, 2)) AS s (id, q) ON t.id = s.id WHEN MATCHED THEN UPDATE SET q = s.q;', '!8672'],
  ['MERGE без точки с запятой', T1 + 'MERGE T AS t USING (VALUES (2)) AS s (id) ON t.id = s.id WHEN MATCHED THEN DELETE', '!10713'],
  // --- ключи и ограничения
  ['FK: нет родителя', pc('') + 'INSERT INTO C VALUES (9, 77)', '!547'],
  ['FK: NO ACTION', pc('') + 'DELETE FROM P WHERE id = 1; SELECT COUNT(*) FROM P', '!547 // 2'],
  ['FK: CASCADE', pc('ON DELETE CASCADE') + 'DELETE FROM P WHERE id = 1; SELECT * FROM C', '3 | 2 ;; 4 | NULL'],
  ['FK: SET NULL', pc('ON DELETE SET NULL') + 'DELETE FROM P WHERE id = 1; SELECT * FROM C', '1 | NULL ;; 2 | NULL ;; 3 | 2 ;; 4 | NULL'],
  ['FK: ON UPDATE CASCADE', pc('ON UPDATE CASCADE') + 'UPDATE P SET id = 10 WHERE id = 1; SELECT pid FROM C', '10 ;; 10 ;; 2 ;; NULL'],
  ['FK: DROP и TRUNCATE родителя', pc('') + 'DROP TABLE P; TRUNCATE TABLE P', '!3726 // !4712'],
  ['FK: разные типы', "CREATE TABLE P (id bigint PRIMARY KEY); CREATE TABLE C (pid int REFERENCES P (id))", '!1778'],
  ['FK: ссылка не на ключ', "CREATE TABLE P (id int); CREATE TABLE C (pid int REFERENCES P (id))", '!1776'],
  ['FK: два пути каскада', 'CREATE TABLE P (id int PRIMARY KEY); CREATE TABLE A (id int PRIMARY KEY, p int REFERENCES P ON DELETE CASCADE); CREATE TABLE B (id int PRIMARY KEY, p int REFERENCES P ON DELETE CASCADE, a int REFERENCES A ON DELETE CASCADE); CREATE TABLE B (id int PRIMARY KEY, p int REFERENCES P, a int REFERENCES A ON DELETE CASCADE); SELECT name FROM sys.tables WHERE LEN(name) = 1', '!1785 // P ;; A ;; B'],
  ['FK: SET NULL у обязательного столбца', 'CREATE TABLE P (id int PRIMARY KEY); CREATE TABLE A (p int NOT NULL REFERENCES P ON DELETE SET NULL)', '!1761'],
  ['CHECK: подзапрос не разрешён', 'CREATE TABLE A (p int CHECK (p IN (SELECT ClientID FROM Clients)))', '!1046'],
  ['FK в учебной базе', 'DELETE FROM Clients WHERE ClientID = 4', '!547'],
  ['CHECK пропускает NULL', 'CREATE TABLE K (a int CHECK (a > 0)); INSERT INTO K VALUES (NULL), (1); INSERT INTO K VALUES (0); SELECT COUNT(*) FROM K', '!547 // 2'],
  ['UNIQUE: один NULL', 'CREATE TABLE K (a int UNIQUE); INSERT INTO K VALUES (NULL); INSERT INTO K VALUES (NULL)', '!2627'],
  ['Уникальный индекс с фильтром', 'CREATE TABLE K (a int, act bit); CREATE UNIQUE INDEX ux ON K (a) WHERE act = 1; INSERT INTO K VALUES (1, 1), (1, 0), (1, 0); INSERT INTO K VALUES (1, 1)', '!2601'],
  ['Уникальный индекс: в таблице повторы', 'CREATE UNIQUE INDEX ux ON Clients (City)', '!1505'],
  ['Ограничение на имеющиеся данные', T1 + 'ALTER TABLE T ADD CONSTRAINT CK_q CHECK (q < 25); ALTER TABLE T WITH NOCHECK ADD CONSTRAINT CK_q CHECK (q < 25); UPDATE T SET q = 99 WHERE id = 1; SELECT is_not_trusted FROM sys.check_constraints', '!547 // !547 // 1'],
  ['Отключить и включить ограничение', T1 + 'ALTER TABLE T ADD CONSTRAINT CK_q CHECK (q < 99); ALTER TABLE T NOCHECK CONSTRAINT CK_q; UPDATE T SET q = 100 WHERE id = 1; ALTER TABLE T WITH CHECK CHECK CONSTRAINT CK_q', '!547'],
  // --- ALTER и DROP
  ['ALTER: столбец NOT NULL в непустую таблицу', T1 + 'ALTER TABLE T ADD z int NOT NULL; ALTER TABLE T ADD z int NOT NULL DEFAULT 5; SELECT z FROM T', '!4901 // 5 ;; 5 ;; 5'],
  ['ALTER: DEFAULT у необязательного столбца', T1 + 'ALTER TABLE T ADD z int DEFAULT 5; ALTER TABLE T ADD y int DEFAULT 6 WITH VALUES; SELECT TOP (1) z, y FROM T', 'NULL | 6'],
  ['ALTER: столбец держит ограничение', T1 + 'ALTER TABLE T DROP COLUMN id', '!5074'],
  ['ALTER COLUMN: короче, чем данные', 'ALTER TABLE Clients ALTER COLUMN City nvarchar(3)', '!2628'],
  ['sp_rename столбца', T1 + "EXEC sp_rename 'T.n', 'Name', 'COLUMN'; SELECT Name FROM T WHERE id = 1", '>Внимание! Изменение любой части имени объекта может нарушить работу сценариев и хранимых процедур. // а'],
  ['DROP IF EXISTS', 'DROP TABLE IF EXISTS Nope; DROP TABLE Nope', '!3701'],
  ['Вычисляемый столбец', 'CREATE TABLE K (a int, b AS a * 2 PERSISTED); INSERT INTO K VALUES (3); UPDATE K SET a = 4; SELECT b FROM K; UPDATE K SET b = 1', '8 // !271'],
  ['Вычисляемый столбец PERSISTED от GETDATE()', 'CREATE TABLE K (d date, a AS DATEDIFF(day, d, GETDATE()) PERSISTED);\nGO\nCREATE TABLE K (d date, a AS DATEDIFF(day, d, GETDATE())); INSERT INTO K (d) VALUES (\'20261101\'); SELECT a FROM K', '!4936 // 1'],
  ['CREATE TABLE: без типа', 'CREATE TABLE K (a, b int)', '!173'],
  ['Схемы', 'CREATE SCHEMA rep;\nGO\nCREATE TABLE rep.X (i int); INSERT INTO rep.X VALUES (1); ALTER SCHEMA dbo TRANSFER rep.X; SELECT * FROM X; DROP SCHEMA rep; CREATE TABLE rep.Y (i int)', '1 // !2760'],
  ['Разреженный столбец', "CREATE TABLE K (a int, b int SPARSE NULL, c nvarchar(5) SPARSE); SELECT name FROM sys.columns WHERE object_id = OBJECT_ID('K') AND is_sparse = 1;\nGO\nCREATE TABLE K2 (a int, b int SPARSE NOT NULL)", 'b ;; c // !1731'],
  ['datetime округляет доли секунды, datetime2 — нет', "CREATE TABLE K (a datetime, b datetime2(3), c datetime2(0)); INSERT INTO K VALUES ('2026-10-31 23:59:59.999', '2026-10-31 23:59:59.999', '2026-10-31 23:59:59.4'), ('2026-10-31 10:00:00.005', '2026-10-31 10:00:00.005', CAST('2026-10-31 10:00:00.998' AS datetime2(3))); SELECT * FROM K; SELECT COUNT(*) FROM K WHERE a >= '20261101'", '2026-11-01 00:00:00.000 | 2026-10-31 23:59:59.999 | 2026-10-31 23:59:59 ;; 2026-10-31 10:00:00.007 | 2026-10-31 10:00:00.005 | 2026-10-31 10:00:01 // 1'],
  ['Временная таблица из процедуры исчезает', 'CREATE PROC p AS CREATE TABLE #a (i int);\nGO\nEXEC p; SELECT * FROM #a', '!208'],
  // --- представления
  ['Представление: обновление насквозь', 'CREATE VIEW v AS SELECT ClientID, City AS Town FROM Clients;\nGO\nUPDATE v SET Town = N\'Я\' WHERE ClientID = 1; SELECT City FROM Clients WHERE ClientID = 1', 'Я'],
  ['Представление WITH CHECK OPTION', "CREATE VIEW v AS SELECT ClientID, City FROM Clients WHERE City = N'Ош' WITH CHECK OPTION;\nGO\nUPDATE v SET City = N'Нарын'", '!550'],
  ['Представление с GROUP BY не обновить', 'CREATE VIEW v AS SELECT City, COUNT(*) AS c FROM Clients GROUP BY City;\nGO\nDELETE FROM v', '!4406'],
  ['Представление: вычисляемый столбец не обновить', "CREATE VIEW v AS SELECT ClientID, UPPER(City) AS Town FROM Clients;\nGO\nUPDATE v SET Town = N'Я' WHERE ClientID = 1", '!4406'],
  ['Представление с JOIN: одна таблица за раз', "CREATE VIEW v AS SELECT a.AccountID, a.Balance, c.City FROM Accounts a JOIN Clients c ON c.ClientID = a.ClientID;\nGO\nUPDATE v SET City = N'Я' WHERE AccountID = 1001; SELECT City FROM Clients WHERE ClientID = 1;\nGO\nUPDATE v SET Balance = 1, City = N'Ю' WHERE AccountID = 1001;\nGO\nDELETE FROM v WHERE AccountID = 1001", 'Я // !4405 // !4405'],
  ['Представление с SELECT * помнит столбцы', 'CREATE TABLE K (a int, b int); INSERT INTO K VALUES (1, 2);\nGO\nCREATE VIEW v AS SELECT * FROM K;\nGO\nALTER TABLE K ADD c int NULL;\nGO\nSELECT * FROM v; EXEC sp_refreshview \'v\'; SELECT * FROM v; ALTER TABLE K DROP COLUMN b; SELECT * FROM v', '1 | 2 // 1 | 2 | NULL // !4502'],
  ['Представление на временной таблице', 'CREATE TABLE #k (a int);\nGO\nCREATE VIEW v AS SELECT a FROM #k', '!4508'],
  ['Представление: имена столбцов повторяются', 'CREATE VIEW v AS SELECT City, City FROM Clients', '!4506'],
  ['SCHEMABINDING держит столбец', 'CREATE TABLE K (a int, b int);\nGO\nCREATE VIEW v WITH SCHEMABINDING AS SELECT a FROM dbo.K;\nGO\nALTER TABLE K DROP COLUMN b; ALTER TABLE K DROP COLUMN a', '!5074'],
  ['Индексированное представление', 'CREATE VIEW v WITH SCHEMABINDING AS SELECT City, COUNT_BIG(*) AS c FROM dbo.Clients GROUP BY City;\nGO\nCREATE INDEX i ON v (City);\nGO\nCREATE UNIQUE CLUSTERED INDEX i ON v (City); SELECT type_desc, is_unique FROM sys.indexes WHERE object_id = OBJECT_ID(\'v\');\nGO\nCREATE VIEW w WITH SCHEMABINDING AS SELECT City, SUM(ClientID) AS c FROM dbo.Clients GROUP BY City;\nGO\nCREATE UNIQUE CLUSTERED INDEX i ON w (City)', '!1940 // CLUSTERED | 1 // !10138'],
  ['CREATE VIEW — первая в пакете', 'SELECT 1; CREATE VIEW v AS SELECT 1 AS a', '!111'],
  ['Представление без имени столбца', 'CREATE VIEW v AS SELECT COUNT(*) FROM Clients', '!4511'],
  ['SCHEMABINDING держит таблицу', 'CREATE TABLE K (a int);\nGO\nCREATE VIEW v WITH SCHEMABINDING AS SELECT a FROM dbo.K;\nGO\nDROP TABLE K', '!3729'],
  ['SCHEMABINDING держит столбец', 'CREATE TABLE K (a int, b int, c int);\nGO\nCREATE VIEW v WITH SCHEMABINDING AS SELECT a, b FROM dbo.K;\nGO\nALTER TABLE K DROP COLUMN b; ALTER TABLE K DROP COLUMN c; SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(\'K\')', '!5074 // 2'],
  // --- процедуры и функции
  ['Процедура: OUTPUT и RETURN', 'CREATE PROC p @a int, @b int OUTPUT AS SET @b = @a * 2; RETURN 7;\nGO\nDECLARE @x int, @r int; EXEC @r = p 5, @x OUTPUT; SELECT @x, @r', '10 | 7'],
  ['Процедура: нет параметра', 'CREATE PROC p @a int AS SELECT @a;\nGO\nEXEC p; EXEC p @b = 1; EXEC p 1, 2', '!201 // !8145 // !8144'],
  ['Функция: скалярная и рекурсия', 'CREATE FUNCTION dbo.f (@n int) RETURNS bigint AS BEGIN IF @n < 2 RETURN 1; RETURN @n * dbo.f(@n - 1); END;\nGO\nSELECT dbo.f(10); SELECT f(3)', '3628800 // !195'],
  ['Функция: табличная и CROSS APPLY', 'CREATE FUNCTION dbo.f (@c int) RETURNS TABLE AS RETURN (SELECT AccountID FROM Accounts WHERE ClientID = @c);\nGO\nSELECT c.ClientID, f.AccountID FROM Clients c CROSS APPLY dbo.f(c.ClientID) f WHERE c.ClientID IN (1, 2)', '1 | 1001 ;; 2 | 1002 ;; 2 | 1003'],
  ['Функция не меняет данные', 'CREATE FUNCTION dbo.f () RETURNS int AS BEGIN DELETE FROM Clients; RETURN 1; END', '!443'],
  ['Табличный параметр', 'CREATE TYPE dbo.Ids AS TABLE (id int);\nGO\nCREATE PROC p @l dbo.Ids READONLY AS SELECT COUNT(*) FROM @l;\nGO\nDECLARE @t dbo.Ids; INSERT INTO @t VALUES (1), (2); EXEC p @t', '2'],
  ['Табличный параметр только для чтения', 'CREATE TYPE dbo.Ids AS TABLE (id int);\nGO\nCREATE PROC p @l dbo.Ids READONLY AS DELETE FROM @l;\nGO\nDECLARE @t dbo.Ids; INSERT INTO @t VALUES (1), (2); EXEC p @t; SELECT COUNT(*) FROM @t', '!10700'],
  ['Бесконечная рекурсия', 'CREATE PROC p AS EXEC p;\nGO\nEXEC p', '!217'],
  // --- триггеры
  ['Триггер: журнал', T1 + "CREATE TABLE L (t nvarchar(20), n int);\nGO\nCREATE TRIGGER tr ON T AFTER INSERT, UPDATE, DELETE AS BEGIN SET NOCOUNT ON; INSERT INTO L SELECT CASE WHEN EXISTS (SELECT * FROM inserted) THEN CASE WHEN EXISTS (SELECT * FROM deleted) THEN N'изменено' ELSE N'добавлено' END ELSE N'удалено' END, @@TRANCOUNT; END;\nGO\nINSERT INTO T VALUES (4, N'г', 1); UPDATE T SET q = 0; DELETE FROM T WHERE id = 4; SELECT * FROM L", 'добавлено | 1 ;; изменено | 1 ;; удалено | 1'],
  ['Триггер: ROLLBACK', T1 + "GO\nCREATE TRIGGER tr ON T AFTER DELETE AS BEGIN ROLLBACK; END;\nGO\nDELETE FROM T; PRINT 'нет';\nGO\nSELECT COUNT(*) FROM T", '!3609 // 3'],
  ['Триггер: ошибка отменяет команду', T1 + "GO\nCREATE TRIGGER tr ON T AFTER UPDATE AS SELECT 1 / 0;\nGO\nUPDATE T SET q = 0; PRINT 'нет';\nGO\nSELECT @@TRANCOUNT, SUM(q) FROM T", '!8134 // 0 | 60'],
  ['Триггер: THROW и открытая транзакция', T1 + "GO\nCREATE TRIGGER tr ON T AFTER UPDATE AS THROW 50020, N'нет', 1;\nGO\nBEGIN TRY BEGIN TRAN; UPDATE T SET q = 0; COMMIT; END TRY BEGIN CATCH SELECT @@TRANCOUNT, XACT_STATE(); ROLLBACK; END CATCH;\nGO\nBEGIN TRAN; DELETE FROM T WHERE id = 1; UPDATE T SET q = 0; PRINT 'нет';\nGO\nSELECT @@TRANCOUNT, COUNT(*) FROM T", '1 | -1 // !50020 // 0 | 3'],
  ['Триггер: пойманная внутри ошибка', T1 + "GO\nCREATE TRIGGER tr ON T AFTER UPDATE AS BEGIN TRY SELECT 1 / 0; END TRY BEGIN CATCH PRINT 'поймали'; END CATCH;\nGO\nUPDATE T SET q = 0;\nGO\nSELECT SUM(q) FROM T", '>поймали // !3616 // 60'],
  ['Триггер: UPDATE(столбец)', T1 + "GO\nCREATE TRIGGER tr ON T AFTER UPDATE AS IF UPDATE(q) PRINT 'q';\nGO\nUPDATE T SET n = N'х'; UPDATE T SET q = 1", '>q'],
  ['Триггер INSTEAD OF у представления', T1 + "GO\nCREATE VIEW v AS SELECT id, UPPER(n) AS u FROM T;\nGO\nCREATE TRIGGER tr ON v INSTEAD OF INSERT AS INSERT INTO T (id, n) SELECT id, LOWER(u) FROM inserted;\nGO\nINSERT INTO v VALUES (7, N'Ж'); SELECT n FROM T WHERE id = 7", 'ж'],
  ['Триггер базы на DROP_TABLE', "CREATE TRIGGER noDrop ON DATABASE FOR DROP_TABLE AS BEGIN PRINT N'нельзя'; ROLLBACK; END;\nGO\nDROP TABLE ImportRaw;\nGO\nSELECT COUNT(*) FROM ImportRaw", '>нельзя // !3609 // 15'],
  // --- ошибки и транзакции
  ['TRY CATCH', "BEGIN TRY SELECT 1 / 0; PRINT 'нет'; END TRY BEGIN CATCH SELECT ERROR_NUMBER(), ERROR_SEVERITY(), ERROR_LINE(); END CATCH; SELECT ERROR_NUMBER()", '8134 | 16 | 1 // NULL'],
  ['TRY не ловит имя таблицы в том же блоке', "BEGIN TRY SELECT * FROM Nope; END TRY BEGIN CATCH PRINT 'нет'; END CATCH", '!208'],
  ['TRY ловит его из процедуры', "CREATE PROC p AS SELECT * FROM Nope;\nGO\nBEGIN TRY EXEC p; END TRY BEGIN CATCH PRINT ERROR_PROCEDURE(); END CATCH", '>p'],
  ['THROW прерывает пакет, RAISERROR — нет', "RAISERROR(N'раз %d', 16, 1, 5); PRINT 'а'; THROW 50001, N'два', 1; PRINT 'б';", '!50000 // >а // !50001'],
  ['THROW 50001 внутри TRY ловится', "BEGIN TRY THROW 50001, N'два', 3; END TRY BEGIN CATCH SELECT ERROR_NUMBER(), ERROR_STATE(), ERROR_MESSAGE(); END CATCH", '50001 | 3 | два'],
  ['Транзакция: откат', 'BEGIN TRAN; DELETE FROM ImportRaw; SELECT COUNT(*), @@TRANCOUNT FROM ImportRaw; ROLLBACK; SELECT COUNT(*), @@TRANCOUNT FROM ImportRaw', '0 | 1 // 15 | 0'],
  ['Транзакция: точка сохранения', 'BEGIN TRAN; DELETE FROM ImportRaw WHERE RowID = 1; SAVE TRAN a; DELETE FROM ImportRaw; ROLLBACK TRAN a; COMMIT; SELECT COUNT(*) FROM ImportRaw', '14'],
  ['Транзакция: вложенный COMMIT', 'BEGIN TRAN; BEGIN TRAN; DELETE FROM ImportRaw; COMMIT; ROLLBACK; SELECT COUNT(*) FROM ImportRaw', '15'],
  ['Транзакция не закрыта', 'BEGIN TRAN; DELETE FROM ImportRaw', '>Транзакция осталась открытой: BEGIN TRANSACTION есть, а COMMIT нет. Изменения не сохранены.'],
  ['XACT_ABORT', "SET XACT_ABORT ON; BEGIN TRAN; DELETE FROM ImportRaw; INSERT INTO Branches VALUES (1, N'х', N'х', N'х', '20260101'); COMMIT;\nGO\nSELECT COUNT(*), @@TRANCOUNT FROM ImportRaw", '!2627 // 15 | 0'],
  ['Без XACT_ABORT остаток транзакции сохраняется', "BEGIN TRAN; DELETE FROM ImportRaw; INSERT INTO Branches VALUES (1, N'х', N'х', N'х', '20260101'); COMMIT; SELECT COUNT(*) FROM ImportRaw", '!2627 // 0'],
  ['XACT_STATE = -1', "SET XACT_ABORT ON; BEGIN TRAN; BEGIN TRY SELECT 1 / 0; END TRY BEGIN CATCH SELECT XACT_STATE(); ROLLBACK; END CATCH", '-1'],
  ['DDL откатывается', 'BEGIN TRAN; CREATE TABLE K (a int); DROP TABLE ImportRaw; ROLLBACK; SELECT COUNT(*) FROM ImportRaw; SELECT * FROM K', '15 // !208'],
  ['Табличная переменная не откатывается', 'DECLARE @t TABLE (a int); BEGIN TRAN; INSERT INTO @t VALUES (1); ROLLBACK; SELECT COUNT(*) FROM @t', '1'],
  // --- программирование
  ['WHILE, BREAK, CONTINUE', 'DECLARE @i int = 0, @s int = 0; WHILE 1 = 1 BEGIN SET @i += 1; IF @i > 10 BREAK; IF @i % 2 = 0 CONTINUE; SET @s += @i; END; SELECT @s', '25'],
  ['GOTO', "DECLARE @i int = 0; again: SET @i += 1; IF @i < 3 GOTO again; SELECT @i", '3'],
  ['Курсор и WHERE CURRENT OF', T1 + 'DECLARE c CURSOR FOR SELECT id FROM T ORDER BY id; DECLARE @i int; OPEN c; FETCH NEXT FROM c INTO @i; WHILE @@FETCH_STATUS = 0 BEGIN IF @i = 2 UPDATE T SET q = 0 WHERE CURRENT OF c; FETCH NEXT FROM c INTO @i; END; CLOSE c; DEALLOCATE c; SELECT q FROM T ORDER BY id', '10 ;; 0 ;; 30'],
  ['Курсор SCROLL', T1 + 'DECLARE c SCROLL CURSOR FOR SELECT id FROM T ORDER BY id; OPEN c; FETCH LAST FROM c; FETCH PRIOR FROM c; FETCH ABSOLUTE 1 FROM c; FETCH RELATIVE 1 FROM c; DEALLOCATE c', '3 // 2 // 1 // 2'],
  ['sp_executesql с параметрами', "DECLARE @n int; EXEC sp_executesql N'SELECT @o = COUNT(*) FROM Clients WHERE City = @c', N'@c nvarchar(50), @o int OUTPUT', @c = N'Ош', @o = @n OUTPUT; SELECT @n", '30'],
  ['Динамический SQL не видит переменные', "DECLARE @a int = 1; EXEC (N'SELECT @a')", '!137'],
  ['GO сбрасывает переменные', 'DECLARE @a int = 1;\nGO\nSELECT @a', '!137'],
  ['GO 3', 'CREATE TABLE K (a int);\nGO\nINSERT INTO K VALUES (1);\nGO 3\nSELECT COUNT(*) FROM K', '3'],
  ['Последовательность', 'CREATE SEQUENCE s START WITH 5 INCREMENT BY 5 MAXVALUE 10; SELECT NEXT VALUE FOR s; SELECT NEXT VALUE FOR s; SELECT NEXT VALUE FOR s; ALTER SEQUENCE s RESTART; SELECT NEXT VALUE FOR s', '5 // 10 // !11728'],
  ['Синоним', 'CREATE SYNONYM cl FOR dbo.Clients; SELECT COUNT(*) FROM cl WHERE ClientID = 1; UPDATE cl SET City = N\'Я\' WHERE ClientID = 1; SELECT City FROM Clients WHERE ClientID = 1', '1 // Я'],
  ['Таблица с историей', "CREATE TABLE E (id int PRIMARY KEY, s int, a datetime2 GENERATED ALWAYS AS ROW START HIDDEN, b datetime2 GENERATED ALWAYS AS ROW END HIDDEN, PERIOD FOR SYSTEM_TIME (a, b)) WITH (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.EH)); INSERT INTO E (id, s) VALUES (1, 100), (2, 200); UPDATE E SET s = 150 WHERE id = 1; DELETE FROM E WHERE id = 2; SELECT * FROM E; SELECT * FROM E FOR SYSTEM_TIME ALL ORDER BY id, s; SELECT id, s FROM EH; DROP TABLE E", '1 | 150 // 1 | 100 ;; 1 | 150 ;; 2 | 200 // 1 | 100 ;; 2 | 200 // !13552'],
  ['Таблица истории: править можно только с выключенной историей', "CREATE TABLE E (id int PRIMARY KEY, s int, a datetime2 GENERATED ALWAYS AS ROW START HIDDEN, b datetime2 GENERATED ALWAYS AS ROW END HIDDEN, PERIOD FOR SYSTEM_TIME (a, b)) WITH (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.EH)); INSERT INTO E (id, s) VALUES (1, 100); UPDATE E SET s = 150;\nGO\nUPDATE EH SET s = 1;\nGO\nDELETE FROM EH;\nGO\nINSERT INTO EH VALUES (9, 9, '2025-01-01', '2025-01-02');\nGO\nTRUNCATE TABLE EH;\nGO\nALTER TABLE E SET (SYSTEM_VERSIONING = OFF); DELETE FROM EH; SELECT COUNT(*) FROM EH", '!13561 // !13560 // !13559 // !13545 // 0'],
  ['Чужая база меняется на своей копии', 'UPDATE Shop.dbo.Products SET Price = 0; SELECT MAX(Price) FROM Shop.dbo.Products; USE Shop; SELECT MAX(Price) FROM Products', '0.00 // 0.00'],
  // --- каталог
  ['sys.objects и OBJECT_ID', T1 + "SELECT name, type_desc FROM sys.tables WHERE object_id = OBJECT_ID('dbo.T'); SELECT OBJECT_ID('T', 'V'); SELECT name FROM sys.indexes WHERE object_id = OBJECT_ID('Clients')", 'T | USER_TABLE // NULL // PK_Clients'],
  ['OBJECT_DEFINITION', "CREATE VIEW v AS SELECT 1 AS a;\nGO\nSELECT OBJECT_DEFINITION(OBJECT_ID('v'))", 'CREATE VIEW v AS SELECT 1 AS a;'],
  ['Только чтение: временные таблицы можно', 'SELECT 1', '1'],
  ["Темпоральная таблица: столбец добавляется и удаляется в истории", "CREATE TABLE R (ID int PRIMARY KEY, P int, F datetime2 GENERATED ALWAYS AS ROW START NOT NULL, T datetime2 GENERATED ALWAYS AS ROW END NOT NULL, PERIOD FOR SYSTEM_TIME (F, T)) WITH (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.RH));\nINSERT INTO R (ID, P) VALUES (1, 10); UPDATE R SET P = 11;\nGO\nALTER TABLE R ADD Note nvarchar(20) NULL, Flag int NOT NULL DEFAULT 7;\nGO\nUPDATE R SET Note = N'я';\nGO\nALTER TABLE R ALTER COLUMN P bigint NULL; ALTER TABLE R DROP COLUMN Note;\nGO\nSELECT name, TYPE_NAME(user_type_id) FROM sys.columns WHERE object_id = OBJECT_ID('RH'); SELECT ID, P, Flag FROM RH ORDER BY P", "ID | int ;; P | bigint ;; F | datetime2 ;; T | datetime2 ;; Flag | int // 1 | 10 | 7 ;; 1 | 11 | 7"],
  ["ALTER INDEX … REBUILD WITH (DATA_COMPRESSION, FILLFACTOR)", "CREATE INDEX IX_a ON Accounts (Balance); ALTER INDEX IX_a ON Accounts REBUILD WITH (DATA_COMPRESSION = PAGE, FILLFACTOR = 80);\nSELECT i.name, p.data_compression_desc FROM sys.partitions p JOIN sys.indexes i ON i.object_id = p.object_id AND i.index_id = p.index_id WHERE p.object_id = OBJECT_ID('Accounts') ORDER BY i.index_id; SELECT name, fill_factor FROM sys.indexes WHERE object_id = OBJECT_ID('Accounts'); ALTER INDEX ALL ON Accounts REBUILD WITH (FILLFACTOR = 70); SELECT name, fill_factor FROM sys.indexes WHERE object_id = OBJECT_ID('Accounts')", "PK_Accounts | NONE ;; IX_a | PAGE // PK_Accounts | 0 ;; IX_a | 80 // PK_Accounts | 70 ;; IX_a | 70"],
  ["Сжатие таблицы не касается остальных индексов", "CREATE INDEX IX_a ON Accounts (Balance); ALTER TABLE Accounts REBUILD WITH (DATA_COMPRESSION = ROW);\nSELECT i.name, p.data_compression_desc FROM sys.partitions p JOIN sys.indexes i ON i.object_id = p.object_id AND i.index_id = p.index_id WHERE p.object_id = OBJECT_ID('Accounts') ORDER BY i.index_id", "PK_Accounts | ROW ;; IX_a | NONE"],
  ["1921: нет такой файловой группы", "CREATE TABLE G (A int) ON NoSuchGroup;\nGO\nCREATE INDEX IX_g ON Clients (City) ON NoSuchGroup;\nGO\nCREATE TABLE G (A int) ON [PRIMARY]; SELECT COUNT(*) FROM G", "!1921 // !1921 // 0"],
  ["Схема пользователя по умолчанию", "CREATE SCHEMA rep;\nGO\nCREATE TABLE rep.Clients (N int); INSERT INTO rep.Clients VALUES (42); CREATE USER u1 WITHOUT LOGIN WITH DEFAULT_SCHEMA = rep; GRANT SELECT ON SCHEMA::rep TO u1;\nGO\nEXECUTE AS USER = 'u1'; SELECT * FROM Clients; REVERT; SELECT COUNT(*) FROM Clients", "42 // 220"],
  ["База и столбец с учётом регистра", "CREATE DATABASE CsDb COLLATE Cyrillic_General_CS_AS;\nGO\nUSE CsDb;\nGO\nCREATE TABLE T (A nvarchar(10), B nvarchar(10) COLLATE Cyrillic_General_CI_AS); INSERT INTO T VALUES (N'а', N'а'), (N'А', N'А'); SELECT COUNT(*) FROM T WHERE A = N'а'; SELECT COUNT(*) FROM T WHERE B = N'а'", "1 // 2"],
  ["SELECT @x += … накапливает по строкам", "DECLARE @q nvarchar(max) = N'', @s int = 0, @m int = 100, @n int; SELECT @q += name + N';' FROM sys.databases WHERE database_id <= 4; SELECT @s += AccountID, @m -= 1 FROM Accounts WHERE AccountID < 1004; SELECT @n += 1; SELECT @q, @s, @m, @n; SELECT @m *= 2, @s %= 1000; SELECT @m /= 4, @s |= 8; SELECT @m ^= 1, @s &= 12; SELECT @m, @s", "master;tempdb;model;msdb; | 3006 | 97 | NULL // 49 | 12"],
  ["INFORMATION_SCHEMA.PARAMETERS, ROUTINES и SCHEMATA", "CREATE FUNCTION dbo.f1 (@a decimal(10, 2), @s nvarchar(20) = N'x') RETURNS decimal(12, 3) AS BEGIN RETURN @a; END;\nGO\nSELECT ROUTINE_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.ROUTINES; SELECT ORDINAL_POSITION, PARAMETER_MODE, IS_RESULT, PARAMETER_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, NUMERIC_PRECISION FROM INFORMATION_SCHEMA.PARAMETERS; SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA", "f1 | decimal // 0 | OUT | YES |  | decimal | NULL | 12 ;; 1 | IN | NO | @a | decimal | NULL | 10 ;; 2 | IN | NO | @s | nvarchar | 20 | NULL // dbo ;; guest ;; INFORMATION_SCHEMA ;; sys"],
  ["MIN_ACTIVE_ROWVERSION, fn_helpcollations, suspect_pages, sys.types", "SELECT IIF(MIN_ACTIVE_ROWVERSION() > @@DBTS, 1, 0); SELECT description FROM sys.fn_helpcollations() WHERE name = 'Cyrillic_General_CI_AS'; SELECT COUNT(*) FROM msdb.dbo.suspect_pages; SELECT name, max_length FROM sys.types WHERE name IN ('int', 'nvarchar', 'decimal', 'sysname', 'xml', 'money') ORDER BY name", "1 // Cyrillic-General, case-insensitive, accent-sensitive, kanatype-insensitive, width-insensitive // 0 // decimal | 17 ;; int | 4 ;; money | 8 ;; nvarchar | 8000 ;; sysname | 256 ;; xml | -1"],
  ["dm_sql_referenced_entities: столбцы представления", "CREATE VIEW v AS SELECT ClientID, City FROM Clients;\nGO\nCREATE PROCEDURE p AS SELECT City FROM v;\nGO\nSELECT referenced_entity_name, referenced_minor_name FROM sys.dm_sql_referenced_entities(N'dbo.p', N'OBJECT')", "v | NULL ;; v | City"]
];

/* ---------- JSON, XML и особые типы в таблицах, процедурах и функциях (js/engine/tsql-json.js) ---------- */
CASES.push(
  ['Особые типы в таблице', `CREATE TABLE J (id int IDENTITY PRIMARY KEY, j nvarchar(max) CHECK (ISJSON(j) = 1), x xml, b varbinary(50), rv rowversion, d datetime2(0), o datetimeoffset(0), m money, c char(4), v sql_variant); INSERT INTO J (j, x, b, d, o, m, c, v) VALUES (N'{"a":1}', '<r id="5"/>', 0x0102, '2026-01-01 10:00', '2026-01-01 10:00 +06:00', 12.5, 'ab', 5); UPDATE J SET j = JSON_MODIFY(j, '$.b', 'x'); SELECT j, x, b, rv, d, o, m, c + '|', v, x.value('(/r/@id)[1]', 'int') FROM J`, '{"a":1,"b":"x"} | <r id="5"/> | 0x0102 | 0x00000000000007D2 | 2026-01-01 10:00:00 | 2026-01-01 10:00:00 +06:00 | 12.5000 | ab  | | 5 | 5'],
  ['Особые типы в INFORMATION_SCHEMA и sys.columns', "CREATE TABLE J (x xml, b varbinary(50), rv rowversion, d datetime2(3), m money, c char(5), v sql_variant); SELECT DATA_TYPE, CHARACTER_MAXIMUM_LENGTH FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'J'; SELECT max_length, precision, scale, system_type_id FROM sys.columns WHERE object_id = OBJECT_ID('J')", 'xml | -1 ;; varbinary | 50 ;; timestamp | NULL ;; datetime2 | NULL ;; money | NULL ;; char | 5 ;; sql_variant | NULL // -1 | 0 | 0 | 241 ;; 50 | 0 | 0 | 165 ;; 8 | 0 | 0 | 189 ;; 7 | 23 | 3 | 42 ;; 8 | 19 | 4 | 60 ;; 5 | 0 | 0 | 175 ;; 8016 | 0 | 0 | 98'],
  ['CHECK (ISJSON) не пускает испорченный JSON', "CREATE TABLE J (j nvarchar(max) CHECK (ISJSON(j) = 1)); INSERT INTO J VALUES ('oops'); INSERT INTO J VALUES ('[]'); SELECT COUNT(*) FROM J", '!547 // 1'],
  ['XML с ошибкой не вставляется', "CREATE TABLE J (x xml); INSERT INTO J VALUES ('<a>')", '!9400'],
  ['Строка в varbinary — только через CONVERT', "CREATE TABLE J (b varbinary(3)); INSERT INTO J VALUES ('abc')", '!257'],
  ['Двоичные данные не помещаются', "CREATE TABLE J (b varbinary(3)); INSERT INTO J VALUES (0x01), (CONVERT(varbinary(3), 'ab')); INSERT INTO J VALUES (0x01020304); SELECT b FROM J ORDER BY b", '!2628 // 0x01 ;; 0x6162'],
  ['Неявное преобразование XML в SET', "DECLARE @x xml = '<a/>', @s nvarchar(20); SET @s = @x", '!257'],
  ['OPENJSON и CROSS APPLY по столбцу таблицы', `CREATE TABLE J (id int, j nvarchar(max)); INSERT INTO J VALUES (1, '{"t":["a","b"]}'), (2, NULL); SELECT J.id, k.value FROM J CROSS APPLY OPENJSON(J.j, '$.t') k`, '1 | a ;; 1 | b'],
  ['INSERT … SELECT FROM OPENJSON', `CREATE TABLE J (id int, n nvarchar(10)); INSERT INTO J SELECT id, n FROM OPENJSON(N'[{"id":1,"n":"а"},{"id":2}]') WITH (id int, n nvarchar(10)); SELECT * FROM J`, '1 | а ;; 2 | NULL'],
  ['INSERT … SELECT … FOR JSON', 'CREATE TABLE J (j nvarchar(max)); INSERT INTO J SELECT TOP 1 ClientID FROM Clients ORDER BY 1 FOR JSON PATH; INSERT INTO J VALUES ((SELECT 1 AS a FOR XML PATH)); SELECT j FROM J', '[{"ClientID":1}] ;; <row><a>1</a></row>'],
  ['SELECT INTO с XML и nodes()', `SELECT t.c.value('@n', 'int') AS n, t.c.query('*') AS q INTO J FROM (SELECT CAST('<r><i n="1"><b/></i><i n="2"/></r>' AS xml) AS x) s CROSS APPLY s.x.nodes('/r/i') t(c); SELECT * FROM J`, '1 | <b/> ;; 2 | '],
  ['FOR JSON в представлении, процедуре и переменной', `CREATE VIEW v AS SELECT ClientID, (SELECT AccountID FROM Accounts a WHERE a.ClientID = c.ClientID FOR JSON PATH) AS j FROM Clients c;\nGO\nSELECT j FROM v WHERE ClientID = 2;\nGO\nCREATE PROC p @j nvarchar(max) AS SELECT id FROM OPENJSON(@j) WITH (id int) FOR JSON PATH, ROOT('r');\nGO\nEXEC p N'[{"id":1}]';\nDECLARE @s nvarchar(max) = (SELECT 1 AS a FOR JSON PATH); PRINT @s`, '[{"AccountID":1002},{"AccountID":1003}] // {"r":[{"id":1}]} // >[{"a":1}]'],
  ['Функция с параметром XML', "CREATE FUNCTION dbo.F (@x xml) RETURNS int AS BEGIN RETURN @x.value('(/a)[1]', 'int') END;\nGO\nSELECT dbo.F('<a>5</a>'), dbo.F(CAST('<a>7</a>' AS xml))", '5 | 7'],
  ['rowversion в таблице со строками', 'CREATE TABLE J (id int); INSERT INTO J VALUES (1), (2); ALTER TABLE J ADD rv rowversion; SELECT COUNT(rv), COUNT(DISTINCT rv) FROM J', '2 | 2'],
  ['rowversion растёт при изменении', 'CREATE TABLE J (id int, rv rowversion); INSERT INTO J (id) VALUES (1), (2); DECLARE @v binary(8) = @@DBTS; UPDATE J SET id = 10 WHERE id = 1; SELECT id, IIF(rv > @v, 1, 0) FROM J; SELECT IIF(MAX(rv) = @@DBTS, 1, 0) FROM J', '10 | 1 ;; 2 | 0 // 1'],
  ['Именованное окно внутри CTE', 'WITH c AS (SELECT x, SUM(x) OVER (w ROWS UNBOUNDED PRECEDING) AS s FROM (VALUES (1), (2)) t(x) WINDOW w AS (ORDER BY x)) SELECT s FROM c', '1 ;; 3'],
  ['XMLNAMESPACES действует на одну инструкцию', "WITH XMLNAMESPACES ('urn:x' AS q) SELECT 1 AS 'q:a' FOR XML PATH; SELECT 1 AS a FOR XML PATH", '<row xmlns:q="urn:x"><q:a>1</q:a></row> // <row><a>1</a></row>'],
  ['XMLNAMESPACES перед UPDATE', `CREATE TABLE J (x xml, n int); INSERT INTO J (x) VALUES ('<r xmlns="urn:x"><a>5</a></r>'); WITH XMLNAMESPACES ('urn:x' AS q) UPDATE J SET n = x.value('(/q:r/q:a)[1]', 'int'); SELECT n FROM J`, '5'],
  ['RAISERROR: подстановка с флагами', "BEGIN TRY RAISERROR('%s: %05d %-4d|%x', 16, 1, 'x', 42, 7, 255) END TRY BEGIN CATCH SELECT ERROR_MESSAGE() END CATCH", 'x: 00042 7   |ff'],
  ['Табличная переменная с xml и json', `DECLARE @t TABLE (x xml, j json); INSERT INTO @t VALUES ('<a/>', '{"a": 1}'); SELECT x, j, x.exist('/a') FROM @t`, '<a/> | {"a":1} | 1'],
  ['Динамический SQL и OPENJSON', "EXEC sp_executesql N'SELECT value FROM OPENJSON(@p)', N'@p nvarchar(max)', @p = N'[1,2]'", '1 ;; 2'],
  ['RAND в цикле — каждый раз новое число', 'DECLARE @t TABLE (r float); DECLARE @i int = 0; WHILE @i < 5 BEGIN INSERT INTO @t VALUES (RAND()); SET @i += 1; END; SELECT COUNT(DISTINCT r) FROM @t', '5']
);

/* ---------- Ошибки в триггерах, свои номера ошибок, sp_helptext ---------- */
CASES.push(
  ['THROW 50001 ловится, %% превращается в %', "BEGIN TRY THROW 50001, N'рост 15%% за год', 1; END TRY BEGIN CATCH SELECT ERROR_NUMBER(), ERROR_MESSAGE(); END CATCH", '50001 | рост 15% за год'],
  ['Триггер: THROW отменяет команду и не оставляет транзакцию', "CREATE TRIGGER tr ON ImportRaw AFTER DELETE AS THROW 50005, N'нельзя', 1;\nGO\nDELETE FROM ImportRaw; PRINT 'нет';\nGO\nSELECT @@TRANCOUNT, COUNT(*) FROM ImportRaw", '!50005 // 0 | 15'],
  ['Триггер: THROW в открытой транзакции откатывает её всю', "CREATE TRIGGER tr ON ImportRaw AFTER DELETE AS THROW 50005, N'нельзя', 1;\nGO\nBEGIN TRAN; UPDATE Branches SET City = N'Я' WHERE BranchID = 1; DELETE FROM ImportRaw; COMMIT;\nGO\nSELECT @@TRANCOUNT, City FROM Branches WHERE BranchID = 1", '!50005 // 0 | Бишкек'],
  ['Триггер: после THROW снаружи XACT_STATE = -1', "CREATE TRIGGER tr ON ImportRaw AFTER DELETE AS THROW 50005, N'нельзя', 1;\nGO\nBEGIN TRAN; BEGIN TRY DELETE FROM ImportRaw; END TRY BEGIN CATCH SELECT ERROR_NUMBER(), ERROR_PROCEDURE(), XACT_STATE(); ROLLBACK; END CATCH; SELECT COUNT(*) FROM ImportRaw", '50005 | tr | -1 // 15'],
  ['Триггер: ошибку проглотили в CATCH', "CREATE TRIGGER tr ON ImportRaw AFTER DELETE AS BEGIN TRY SELECT 1 / 0; END TRY BEGIN CATCH PRINT XACT_STATE(); END CATCH;\nGO\nDELETE FROM ImportRaw;\nGO\nSELECT COUNT(*) FROM ImportRaw", '>-1 // !3616 // 15'],
  ['Триггер: ROLLBACK ловится снаружи (3609)', "CREATE TRIGGER tr ON ImportRaw AFTER DELETE AS ROLLBACK;\nGO\nBEGIN TRY DELETE FROM ImportRaw; END TRY BEGIN CATCH SELECT ERROR_NUMBER(), @@TRANCOUNT; END CATCH; SELECT COUNT(*) FROM ImportRaw", '3609 | 0 // 15'],
  ['Триггер базы: THROW', "CREATE TRIGGER tr ON DATABASE FOR DROP_TABLE AS THROW 50005, N'нельзя', 1;\nGO\nDROP TABLE ImportRaw;\nGO\nSELECT @@TRANCOUNT, COUNT(*) FROM ImportRaw", '!50005 // 0 | 15'],
  ['THROW без точки с запятой перед ним', "BEGIN TRY SELECT 1 / 0; END TRY BEGIN CATCH PRINT 'x' THROW; END CATCH", '!102'],
  ['THROW сразу после IF и BEGIN', "IF 1 = 1 THROW 50001, N'а', 1; ELSE BEGIN THROW 50002, N'б', 1 END", '!50001'],
  ['INSTEAD OF: вставка в ту же таблицу изнутри выполняется', T1 + "GO\nCREATE TRIGGER tr ON T INSTEAD OF INSERT AS BEGIN SET NOCOUNT ON; UPDATE t SET q = i.q FROM T t JOIN inserted i ON i.id = t.id; INSERT INTO T SELECT * FROM inserted i WHERE NOT EXISTS (SELECT 1 FROM T WHERE T.id = i.id); END;\nGO\nINSERT INTO T VALUES (1, N'х', 99), (7, N'ж', 70); SELECT * FROM T", '1 | а | 99 ;; 2 | б | 20 ;; 3 | в | 30 ;; 7 | ж | 70'],
  ['INSTEAD OF DELETE удаляет сам', T1 + "GO\nCREATE TRIGGER tr ON T INSTEAD OF DELETE AS DELETE t FROM T t JOIN deleted d ON d.id = t.id WHERE t.q > 10;\nGO\nDELETE FROM T; SELECT id FROM T", '1'],
  ['INSERT EXEC не вкладывается', "CREATE PROC a AS SELECT 1 AS x;\nGO\nCREATE PROC b AS BEGIN CREATE TABLE #t (x int); INSERT INTO #t EXEC a; SELECT x FROM #t; END;\nGO\nEXEC b; CREATE TABLE #z (x int); INSERT INTO #z EXEC b", '1 // !8164'],
  ['Табличный параметр только для чтения', "CREATE TYPE dbo.Ids AS TABLE (id int);\nGO\nCREATE PROC p @l dbo.Ids READONLY AS BEGIN DELETE FROM @l; SELECT COUNT(*) FROM @l; END;\nGO\nDECLARE @t dbo.Ids; INSERT INTO @t VALUES (1); EXEC p @t", '!10700'],
  ['XACT_ABORT внутри процедуры, TRY снаружи', "CREATE PROC p AS SET NOCOUNT, XACT_ABORT ON; BEGIN TRAN; DELETE FROM ImportRaw; SELECT 1 / 0; COMMIT;\nGO\nBEGIN TRY EXEC p; END TRY BEGIN CATCH SELECT XACT_STATE(), @@TRANCOUNT; ROLLBACK; END CATCH; SELECT COUNT(*) FROM ImportRaw", '-1 | 1 // 15'],
  ['sp_helptext', "CREATE PROC p AS\nSELECT 1;\nGO\nEXEC sp_helptext 'dbo.p'; EXEC sp_helptext 'dbo.q'", 'CREATE PROC p AS ;; SELECT 1; // !15009']
);

/* ---------- Правила сравнения столбцов ---------- */
const CS = 'CREATE TABLE T (id int, a nvarchar(10) COLLATE Cyrillic_General_CS_AS UNIQUE, b nvarchar(10));\n';
CASES.push(
  ['COLLATE у столбца: уникальность, поиск, группировка', CS + "INSERT INTO T VALUES (1, N'ош', N'ош'), (2, N'ОШ', N'ОШ'); INSERT INTO T (a) VALUES (N'ош'); SELECT id FROM T WHERE a = N'ОШ'; SELECT COUNT(DISTINCT a), COUNT(DISTINCT b) FROM T; SELECT name, collation_name FROM sys.columns WHERE object_id = OBJECT_ID('T') AND name = 'a'", '!2627 // 2 // 2 | 1 // a | Cyrillic_General_CS_AS'],
  ['COLLATE: столбцы с разной сортировкой', CS + 'SELECT 1 FROM T WHERE a = b', '!468'],
  ['COLLATE: явное правило снимает конфликт', CS + "INSERT INTO T VALUES (1, N'ош', N'ОШ'); SELECT COUNT(*) FROM T WHERE a = b COLLATE DATABASE_DEFAULT; SELECT COUNT(*) FROM T x JOIN T y ON x.a = y.b COLLATE Cyrillic_General_CS_AS", '1 // 0'],
  ['COLLATE: склейка и UNION столбцов с разной сортировкой', CS + 'SELECT a + b FROM T;\nGO\nSELECT a FROM T UNION SELECT b FROM T', '!451 // !468'],
  ['ALTER COLUMN … COLLATE', "CREATE TABLE T (a varchar(10)); INSERT INTO T VALUES ('x'), ('X');\nGO\nSELECT COUNT(*) FROM T WHERE a = 'x'; ALTER TABLE T ALTER COLUMN a varchar(10) COLLATE Latin1_General_BIN2;\nGO\nSELECT COUNT(*) FROM T WHERE a = 'x'", '2 // 1'],
  ['FK: столбцы с разной сортировкой', "CREATE TABLE P (a varchar(5) PRIMARY KEY); CREATE TABLE C (a varchar(5) COLLATE Latin1_General_CS_AS REFERENCES P (a))", '!1757'],
  ['varchar теряет буквы вне кодовой страницы', "CREATE TABLE T (a varchar(10), b nvarchar(10)); INSERT INTO T VALUES (N'Өзгөн', N'Өзгөн'), ('Өзгөн', 'Өзгөн'); SELECT * FROM T", '?зг?н | Өзгөн ;; ?зг?н | ?зг?н']
);
/* ---------- Номера ошибок и поведение, как у сервера ---------- */
CASES.push(
  ['INSERT числа вне диапазона tinyint', "CREATE TABLE T (a tinyint, b varchar(2)); INSERT INTO T (a) VALUES (256); INSERT INTO T (b) VALUES (12345); SELECT b FROM T", '!220 // *'],
  ['CREATE TABLE: строка длиннее страницы', 'CREATE TABLE T (a char(8000), b char(100))', '!1701'],
  ['CREATE TABLE: строка постоянной длины помещается', 'CREATE TABLE T (a char(8000), b varchar(8000), c int); SELECT 1', '1'],
  ['CREATE TABLE: тип не найден, пустые скобки', 'CREATE TABLE T (A strng(5));\nGO\nCREATE TABLE T ()', '!2715 // !102'],
  ['CREATE PROCEDURE: столбца нет', 'CREATE PROC p AS SELECT Nope FROM Clients;\nGO\nEXEC p', '!207 // !2812'],
  ['CREATE PROCEDURE: таблицы ещё нет', 'CREATE PROC p AS SELECT Nope FROM NoTable;\nGO\nEXEC p', '!208'],
  ['CREATE PROCEDURE: таблица создаётся внутри', 'CREATE PROC p AS BEGIN CREATE TABLE #t (a int); INSERT INTO #t VALUES (1); SELECT a FROM #t; END;\nGO\nEXEC p', '1'],
  ['CREATE TRIGGER: столбца нет в inserted', T1 + 'GO\nCREATE TRIGGER g ON T AFTER INSERT AS SELECT zz FROM inserted', '!207'],
  ['Функция: RAND, NEWID и TRY запрещены', 'CREATE FUNCTION f() RETURNS float AS BEGIN RETURN RAND(); END;\nGO\nCREATE FUNCTION f() RETURNS TABLE AS RETURN SELECT NEWID() AS id;\nGO\nCREATE FUNCTION f() RETURNS int AS BEGIN BEGIN TRY RETURN 1; END TRY BEGIN CATCH RETURN 0; END CATCH; END', '!443 // !443 // !443'],
  ['UPDATE: агрегат в SET', T1 + 'UPDATE T SET q = SUM(q)', '!157'],
  ['EXEC: лишний параметр и неверный тип', "CREATE PROC p AS SELECT 1;\nGO\nCREATE PROC q @a int AS SELECT @a;\nGO\nEXEC p 5; EXEC p @x = 5; EXEC q N'abc'", '!8146 // !8146 // !8114'],
  ['sp_executesql: нет значения параметра', "EXEC sp_executesql N'SELECT @a', N'@a int'", '!8178'],
  ['INSERT в представление из двух таблиц', 'CREATE VIEW v AS SELECT c.LastName, a.Balance FROM Clients c JOIN Accounts a ON a.ClientID = c.ClientID;\nGO\nINSERT INTO v (LastName, Balance) VALUES (N\'х\', 1)', '!4405'],
  ['#таблица с тем же именем внутри процедуры', 'CREATE PROC p AS BEGIN CREATE TABLE #t (b int); INSERT INTO #t VALUES (5); SELECT b FROM #t; DROP TABLE #t; SELECT a FROM #t; END;\nGO\nCREATE TABLE #t (a int); INSERT INTO #t VALUES (1); EXEC p; SELECT a FROM #t; CREATE TABLE #t (c int)', '5 // 1 // 1 // !2714'],
  ['CREATE SCHEMA не первой в пакете', 'SELECT 1; CREATE SCHEMA s', '!111'],
  ['ALTER TABLE ADD и UPDATE в одном пакете', T1 + 'GO\nALTER TABLE T ADD x int; UPDATE T SET x = 1;\nGO\nSELECT COUNT(*) FROM T;\nGO\nALTER TABLE T ADD x int;\nGO\nUPDATE T SET x = 1; SELECT SUM(x) FROM T', '!207 // 3 // 3'],
  ['Имена проверяются до выполнения', T1 + "GO\nPRINT 'нет'; UPDATE T SET q = 1 WHERE zz = 1;\nGO\nBEGIN TRY SELECT zz FROM T; END TRY BEGIN CATCH PRINT 'нет'; END CATCH;\nGO\nBEGIN TRY EXEC (N'SELECT zz FROM T'); END TRY BEGIN CATCH PRINT ERROR_NUMBER(); END CATCH", '!207 // !207 // >207'],
  ['Таблица, созданная в этом же пакете, проверяется позже', "CREATE TABLE T (a int);\nGO\nDROP TABLE T; CREATE TABLE T (b int); INSERT INTO T (b) VALUES (1); SELECT b FROM T; SELECT b AS c INTO #x FROM T; SELECT c FROM #x", '1 // 1'],
  ['NEWSEQUENTIALID растёт', "CREATE TABLE T (id uniqueidentifier DEFAULT NEWSEQUENTIALID(), n int); INSERT INTO T (n) VALUES (1), (2), (3); INSERT INTO T (n) SELECT TOP (300) 4 FROM Transactions; SELECT TOP (4) n FROM T ORDER BY id; SELECT COUNT(DISTINCT id) FROM T", '1 ;; 2 ;; 3 ;; 4 // 303'],
  ['IDENTITY(int, 1, 1) в SELECT INTO', "SELECT IDENTITY(int, 10, 5) AS n, City INTO T FROM (VALUES (N'а'), (N'б')) v(City); INSERT INTO T VALUES (N'в'); SELECT * FROM T", '10 | а ;; 15 | б ;; 20 | в'],
  ['SET CONTEXT_INFO', "SET CONTEXT_INFO 0x4A6F;\nGO\nSELECT LEFT(CAST(CONTEXT_INFO() AS varchar(128)), 2), DATALENGTH(CONTEXT_INFO()), IIF(CONTEXT_INFO() = 0x4A6F, 1, 0)", 'Jo | 128 | 1'],
  ['sp_settriggerorder и sys.trigger_events', T1 + ['a', 'b', 'c'].map(x => 'GO\nCREATE TRIGGER t' + x + ' ON T AFTER INSERT, UPDATE AS PRINT \'' + x + '\';\n').join('') + "GO\nEXEC sp_settriggerorder 'tc', 'First', 'INSERT'; EXEC sp_settriggerorder 'ta', 'Last', 'INSERT'; INSERT INTO T VALUES (9, N'х', 1); UPDATE T SET q = 1 WHERE id = 9; SELECT t.name, e.type_desc, e.is_first, e.is_last FROM sys.trigger_events e JOIN sys.triggers t ON t.object_id = e.object_id WHERE t.name <> 'tb' ORDER BY t.name, e.type; EXEC sp_settriggerorder 'tb', 'First', 'INSERT'; EXEC sp_settriggerorder 'tb', 'First', 'DELETE'", '>c // >b // >a // >a // >b // >c // ta | INSERT | 0 | 1 ;; ta | UPDATE | 0 | 0 ;; tc | INSERT | 1 | 0 ;; tc | UPDATE | 0 | 0 // !15130 // !15125'],
  ['Параметры, последовательности и функции в sys', "CREATE PROC p @a int, @s nvarchar(20) = N'x' OUTPUT AS SELECT 1;\nGO\nCREATE FUNCTION f(@a int) RETURNS int AS BEGIN RETURN @a + 1; END;\nGO\nCREATE SEQUENCE sq AS int;\nGO\nSELECT p.name, TYPE_NAME(p.user_type_id), p.is_output FROM sys.parameters p WHERE p.object_id = OBJECT_ID('p') ORDER BY p.parameter_id; SELECT is_inlineable FROM sys.sql_modules WHERE object_id = OBJECT_ID('dbo.f'); SELECT TYPE_NAME(user_type_id) FROM sys.sequences", '@a | int | 0 ;; @s | nvarchar | 1 // 1 // int']
);
/* ---------- Права и маски ---------- */
CASES.push(
  ['Маска partial с пробелами после запятых', "CREATE USER u WITHOUT LOGIN; GRANT SELECT ON Clients TO u; ALTER TABLE Clients ALTER COLUMN Phone ADD MASKED WITH (FUNCTION = 'partial(4, \"***\", 2)'); EXECUTE AS USER = 'u'; SELECT Phone FROM Clients WHERE ClientID = 1; REVERT", '+996***14'],
  ['Пересозданное имя входа получает новый SID: пользователь базы остаётся без него, пока не свяжут', "CREATE LOGIN a1 WITH PASSWORD = N'Tulpan-7-Ozero'; CREATE USER a1 FOR LOGIN a1; DROP LOGIN a1; CREATE LOGIN a1 WITH PASSWORD = N'Reka-5-Kamen!'; SELECT COUNT(*) FROM sys.database_principals u JOIN sys.server_principals l ON l.sid = u.sid WHERE u.name = 'a1'; ALTER USER a1 WITH LOGIN = a1; SELECT COUNT(*) FROM sys.database_principals u JOIN sys.server_principals l ON l.sid = u.sid WHERE u.name = 'a1'", '>Предупреждение: в базах данных остались пользователи, сопоставленные этому имени входа (Bank). Без имени входа они не смогут подключиться. // 0 // 1'],
  ['CREATE LOGIN … SID = …', "CREATE LOGIN a1 WITH PASSWORD = N'Tulpan-7-Ozero', SID = 0x5A1D7C3E9B024F6688AA11BB22CC33DD; SELECT sid FROM sys.sql_logins WHERE name = 'a1'", '0x5A1D7C3E9B024F6688AA11BB22CC33DD'],
  ['fn_my_permissions без sys', "SELECT COUNT(*) FROM fn_my_permissions('dbo.Clients', 'OBJECT') WHERE permission_name = 'SELECT' AND subentity_name = ''", '1']
);

/* ---------- Параметры сеанса ---------- */
CASES.push(
  ['SET ROWCOUNT', T1 + 'SET ROWCOUNT 2; SELECT id FROM T; UPDATE T SET q = 0; SELECT @@ROWCOUNT; DELETE FROM T; DECLARE @n int = 0; SET ROWCOUNT @n; SELECT id FROM T', '1 ;; 2 // 2 // 3'],
  ['SET NOEXEC и PARSEONLY', T1 + "GO\nSET NOEXEC ON;\nGO\nDELETE FROM T; PRINT 'нет';\nGO\nSELECT zz FROM T;\nGO\nSET NOEXEC OFF;\nGO\nSET PARSEONLY ON;\nGO\nDELETE FROM T; SELECT zz FROM T;\nGO\nSELECT FROM;\nGO\nSET PARSEONLY OFF;\nGO\nSELECT COUNT(*) FROM T", '!207 // !156 // 3'],
  ['Деление на ноль при ANSI_WARNINGS и ARITHABORT OFF', 'SET ANSI_WARNINGS OFF; SELECT 1/0;\nGO\nSET ARITHABORT OFF; SELECT 1/0, 7 % 0, 2147483647 + 1; SET ANSI_WARNINGS ON; SELECT 1/0', '!8134 // >Обнаружено деление на ноль. // >Произошло арифметическое переполнение. // NULL | NULL | NULL // !8134'],
  ['ANSI_WARNINGS OFF: длинная строка обрезается', "CREATE TABLE S (a varchar(3)); SET ANSI_WARNINGS OFF; INSERT INTO S VALUES ('абвгд'); SELECT a FROM S", 'абв'],
  ['IGNORE_DUP_KEY', 'CREATE TABLE T (a int); CREATE UNIQUE INDEX u ON T (a) WITH (IGNORE_DUP_KEY = ON); INSERT INTO T VALUES (1), (1), (2); SELECT @@ROWCOUNT; INSERT INTO T SELECT 2 UNION ALL SELECT 3; SELECT a FROM T; SELECT ignore_dup_key FROM sys.indexes WHERE name = \'u\'; UPDATE T SET a = 1; CREATE INDEX n ON T (a) WITH (IGNORE_DUP_KEY = ON)', '>Повторяющийся ключ был пропущен. // 2 // >Повторяющийся ключ был пропущен. // 1 ;; 2 ;; 3 // 1 // !2601 // !1916'],
  ['IGNORE_DUP_KEY у первичного ключа', 'CREATE TABLE T (a int PRIMARY KEY WITH (IGNORE_DUP_KEY = ON)); INSERT INTO T VALUES (1), (1); SELECT a FROM T', '>Повторяющийся ключ был пропущен. // 1'],
  ['sp_set_session_context: read_only', "EXEC sp_set_session_context 'k', 1, @read_only = 1; EXEC sp_set_session_context N'K', 2; SELECT SESSION_CONTEXT(N'k')", '!15664 // 1'],
  ['Подсказка с несуществующим индексом', "SELECT COUNT(*) FROM Clients WITH (INDEX(PK_Clients)); SELECT COUNT(*) FROM Clients WITH (INDEX(NoSuch));\nGO\nSELECT COUNT(*) FROM Clients WITH (INDEX(9))", '220 // !308 // !307'],
  ['SNAPSHOT нужно разрешить в базе', 'SET TRANSACTION ISOLATION LEVEL SNAPSHOT; SELECT COUNT(*) FROM Clients;\nGO\nALTER DATABASE Bank SET ALLOW_SNAPSHOT_ISOLATION ON;\nGO\nSELECT COUNT(*) FROM Clients; UPDATE Clients SET City = City; SELECT @@ROWCOUNT', '!3952 // 220 // 220'],
  ['Конец периода — семь девяток', "CREATE TABLE E (id int PRIMARY KEY, f datetime2 GENERATED ALWAYS AS ROW START, t datetime2 GENERATED ALWAYS AS ROW END, PERIOD FOR SYSTEM_TIME (f, t)) WITH (SYSTEM_VERSIONING = ON); INSERT INTO E (id) VALUES (1); SELECT t, CAST(t AS datetime2(0)), CAST('23:59:59.9999999' AS time(0)) FROM E WHERE t = '9999-12-31 23:59:59.9999999'", '9999-12-31 23:59:59.9999999 | 9999-12-31 23:59:59 | 00:00:00'],
  ['DROP INDEX у представления', "CREATE VIEW v WITH SCHEMABINDING AS SELECT ClientID, LastName FROM dbo.Clients;\nGO\nCREATE UNIQUE CLUSTERED INDEX a ON v (ClientID); CREATE INDEX b ON v (LastName); DROP INDEX b ON v; DROP INDEX b ON v; DROP INDEX a ON v; SELECT COUNT(*) FROM sys.indexes WHERE object_id = OBJECT_ID('v')", '!3701 // 0'],
  ['EXEC @переменная без скобок', "DECLARE @s nvarchar(50) = N'SELECT 1'; EXEC @s; EXEC (@s)", '!203 // 1']
);
/* ---------- Каталог: definition, расширенные свойства, зависимости ---------- */
CASES.push(
  ['definition в записи сервера', "CREATE TABLE T (a int CHECK (a > 0), s varchar(5) DEFAULT 'x', n nvarchar(5) DEFAULT N'я', d datetime DEFAULT GETDATE(), q int DEFAULT (0), c AS a * 2 + LEN(s), CONSTRAINT C1 CHECK (s IN ('a', 'b') AND (a BETWEEN 1 AND 5 OR n IS NOT NULL)), CONSTRAINT C2 CHECK (s LIKE '[0-9]%' AND YEAR(d) >= 2000)); SELECT definition FROM sys.check_constraints WHERE parent_object_id = OBJECT_ID('T'); SELECT definition FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID('T') ORDER BY parent_column_id; SELECT definition FROM sys.computed_columns", "(([s]='b' OR [s]='a') AND ([a]>=(1) AND [a]<=(5) OR [n] IS NOT NULL)) ;; ([s] like '[0-9]%' AND datepart(year,[d])>=(2000)) ;; ([a]>(0)) // ('x') ;; (N'я') ;; (getdate()) ;; ((0)) // ([a]*(2)+len([s]))"],
  ['sys.tables.lock_escalation_desc', T1 + "SELECT lock_escalation_desc FROM sys.tables WHERE name = 'T'; ALTER TABLE T SET (LOCK_ESCALATION = AUTO); SELECT lock_escalation, lock_escalation_desc FROM sys.tables WHERE name = 'T'", 'TABLE // 2 | AUTO'],
  ['Расширенные свойства', T1 + "EXEC sp_addextendedproperty 'MS_Description', N'Таблица', 'SCHEMA', 'dbo', 'TABLE', 'T'; EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Название', @level0type = 'SCHEMA', @level0name = 'dbo', @level1type = 'TABLE', @level1name = 'T', @level2type = 'COLUMN', @level2name = 'n'; EXEC sp_addextendedproperty 'MS_Description', N'х', 'SCHEMA', 'dbo', 'TABLE', 'T'; EXEC sp_updateextendedproperty 'MS_Description', N'Тест', 'SCHEMA', 'dbo', 'TABLE', 'T'; SELECT p.class_desc, OBJECT_NAME(p.major_id), p.minor_id, p.value FROM sys.extended_properties p ORDER BY p.minor_id; SELECT objname, value FROM fn_listextendedproperty(NULL, 'SCHEMA', 'dbo', 'TABLE', 'T', 'COLUMN', default); EXEC sp_dropextendedproperty 'MS_Description', 'SCHEMA', 'dbo', 'TABLE', 'T'; EXEC sp_dropextendedproperty 'MS_Description', 'SCHEMA', 'dbo', 'TABLE', 'T'; EXEC sp_addextendedproperty 'a', 1, 'SCHEMA', 'dbo', 'TABLE', 'Нет'; SELECT COUNT(*) FROM sys.extended_properties", '!15233 // OBJECT_OR_COLUMN | T | 0 | Тест ;; OBJECT_OR_COLUMN | T | 2 | Название // n | Название // !15217 // !15135 // 1'],
  ['Кто на кого ссылается', "CREATE VIEW v AS SELECT c.LastName, a.Balance FROM dbo.Clients c JOIN dbo.Accounts a ON a.ClientID = c.ClientID;\nGO\nCREATE PROC p AS UPDATE dbo.Accounts SET Balance = 0 WHERE AccountID = 1;\nGO\nSELECT referenced_entity_name, referenced_minor_name FROM sys.dm_sql_referenced_entities('dbo.v', 'OBJECT'); SELECT referenced_minor_name, is_selected, is_updated FROM sys.dm_sql_referenced_entities('dbo.p', 'OBJECT') WHERE referenced_minor_id > 0; SELECT referencing_entity_name FROM sys.dm_sql_referencing_entities('dbo.Accounts', 'OBJECT') ORDER BY 1", 'Clients | NULL ;; Clients | ClientID ;; Clients | LastName ;; Accounts | NULL ;; Accounts | ClientID ;; Accounts | Balance // AccountID | 1 | 0 ;; Balance | 0 | 1 // p ;; v']
);
/* ---------- Курсорные переменные и вложенный DML ---------- */
CASES.push(
  ['Переменная типа CURSOR', T1 + "DECLARE @c CURSOR, @id int, @s int = 0; SET @c = CURSOR LOCAL FAST_FORWARD FOR SELECT id FROM T ORDER BY id; OPEN @c; FETCH NEXT FROM @c INTO @id; WHILE @@FETCH_STATUS = 0 BEGIN SET @s += @id; FETCH NEXT FROM @c INTO @id; END; CLOSE @c; DEALLOCATE @c; SELECT @s; OPEN @c", '6 // !16950'],
  ['Переменной присваивается готовый курсор', T1 + 'DECLARE k CURSOR SCROLL FOR SELECT id FROM T ORDER BY id; DECLARE @c CURSOR; SET @c = k; OPEN @c; FETCH LAST FROM @c; FETCH FIRST FROM k; CLOSE k; DEALLOCATE k; DEALLOCATE @c', '3 // 1'],
  ['INSERT … SELECT из UPDATE … OUTPUT', T1 + "CREATE TABLE L (id int, was int, act varchar(10)); INSERT INTO L (id, was, act) SELECT x.id, x.q, 'upd' FROM (UPDATE T SET q += 1 OUTPUT inserted.id, deleted.q WHERE id < 3) AS x WHERE x.id > 1; SELECT * FROM L; SELECT q FROM T", '2 | 20 | upd // 11 ;; 21 ;; 30'],
  ['INSERT … SELECT из MERGE … OUTPUT', T1 + "CREATE TABLE L (act nvarchar(10), id int); INSERT INTO L SELECT a, i FROM (MERGE T USING (VALUES (1), (7)) s (id) ON T.id = s.id WHEN MATCHED THEN DELETE WHEN NOT MATCHED THEN INSERT (id) VALUES (s.id) OUTPUT $action, ISNULL(inserted.id, deleted.id)) AS m (a, i); SELECT * FROM L ORDER BY id", 'DELETE | 1 ;; INSERT | 7'],
  ['Вложенный DML вне INSERT', T1 + 'SELECT * FROM (DELETE FROM T OUTPUT deleted.id) AS x', '!10729']
);

let bad = 0, n = 0;
for (const [name, sql, want] of CASES) {
  if (only && !name.includes(only)) continue; n++;
  const got = log(sql); if (got !== want) { bad++; console.log('РАСХОЖДЕНИЕ: ' + name + '\n  ожидалось: ' + want + '\n  получено:  ' + got); }
}
// зацикленный скрипт останавливает сам движок: TRY … CATCH его не ловит, номер не из пользовательских
[['WHILE', 'WHILE 1 = 1 SET @i += 1'], ['GOTO', 'a: SET @i += 1; GOTO a']].forEach(([k, body]) => {
  const r = T.execute('DECLARE @i int = 0; BEGIN TRY ' + body + '; END TRY BEGIN CATCH SELECT 1; END CATCH', T.cloneDb(bank), { write: true, dbs, timeoutMs: 60 });
  if (!r.error || !r.error.stop || r.error.number >= 50000 || r.results.length) { bad++; console.log('РАСХОЖДЕНИЕ: бесконечный ' + k + ' должен останавливаться движком'); }
});
// предел размера промежуточного результата — тоже не ошибка сервера
const big = T.execute('BEGIN TRY SELECT COUNT(*) FROM Transactions a, Transactions b; END TRY BEGIN CATCH SELECT ERROR_NUMBER(); END CATCH', T.cloneDb(bank), { write: true, dbs });
if (!big.error || !big.error.stop || big.results.length) { bad++; console.log('РАСХОЖДЕНИЕ: слишком большой результат должен останавливаться движком'); }
// исходная база не изменилась
const ro = T.execute("CREATE TABLE #t (a int); INSERT INTO #t VALUES (1); DELETE FROM Clients;", bank, { dbs });
if (!ro.error || ro.error.number !== 3906 || !ro.error.forbidden) { bad++; console.log('РАСХОЖДЕНИЕ: без write изменение базы должно давать 3906'); }
if (T.dbDiff(bank, T.cloneDb(bank)).length || bank.tables.importraw.rows.length !== 15) { bad++; console.log('РАСХОЖДЕНИЕ: исходная база изменилась'); }
// счётчик rowversion живёт в базе: в новом сеансе и в копии он продолжается
const rv = T.cloneDb(bank); T.execute('CREATE TABLE V (id int, r rowversion); INSERT INTO V (id) VALUES (1)', rv, { write: true, dbs });
const rv2 = T.cloneDb(rv), rr = T.execute('DECLARE @o binary(8) = (SELECT r FROM V); UPDATE V SET id = 2; UPDATE V SET id = 3 WHERE r = @o; SELECT id FROM V', rv2, { write: true, dbs });
if (rr.error || rr.results[0].rows[0][0] !== '2') { bad++; console.log('РАСХОЖДЕНИЕ: rowversion не меняется в новом сеансе'); }
// правка регистра и пробелов по краям видна в списке изменений
const cs = T.cloneDb(bank); T.execute("UPDATE ImportRaw SET RawCity = N'Бишкек' WHERE RowID IN (1, 2, 3)", cs, { write: true, dbs });
if (((T.dbDiff(bank, cs)[0] || {}).updated || []).length !== 2) { bad++; console.log('РАСХОЖДЕНИЕ: dbDiff не видит правку регистра и пробелов'); }
// состояние сервера (логины, настройки) переходит из setup в ответ и в probe, а у ученика и эталона оно своё
{
  const Ch = globalThis.Checker, one = "CREATE LOGIN a1 WITH PASSWORD = N'Tulpan-7-Ozero';", two = "ALTER LOGIN a1 DISABLE; EXEC sp_configure 'backup compression default', 1; RECONFIGURE;";
  const t = { id: 'x', text: 'x', write: true, setup: one, solution: two, probe: ["SELECT name, is_disabled FROM sys.sql_logins;", "SELECT value_in_use FROM sys.configurations WHERE name = 'backup compression default';"] };
  const a = Ch.check(t, two, bank), b = Ch.check(t, 'SELECT 1 AS n;', bank), c = Ch.check(t, two.replace(' RECONFIGURE;', ''), bank);
  if (!a.ok || b.ok || c.ok) { bad++; console.log('РАСХОЖДЕНИЕ: проверка заданий не видит состояние сервера: ' + [a.msg, b.msg, c.msg].join(' / ')); }
}
{ // сжатие и включённая история видны в списке изменений
  const d = T.cloneDb(bank); T.execute('ALTER TABLE Loans REBUILD WITH (DATA_COMPRESSION = PAGE)', d, { write: true });
  if (!T.dbDiff(bank, d).some(x => x.name === 'Loans' && x.schema.includes('+ сжатие PAGE'))) { bad++; console.log('РАСХОЖДЕНИЕ: dbDiff не видит сжатие таблицы'); }
}
// часы, которые перевёл setup (WAITFOR, BACKUP), в ответе и в probe идут дальше: STOPAT не должен оказаться в прошлом
{
  const Ch = globalThis.Checker, back = "USE master; DECLARE @t datetime = CONVERT(char(8), GETDATE(), 112) + ' 14:19'; BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\t.trn' WITH NORECOVERY; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\f.bak' WITH NORECOVERY; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\t.trn' WITH STOPAT = @t;";
  const t = { id: 'x', text: 'x', write: true, setup: "WAITFOR TIME '13:00'; BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\f.bak'; WAITFOR TIME '14:20'; DELETE FROM CurrencyRates; WAITFOR TIME '14:30';", solution: back, probe: ['USE master; SELECT COUNT(*) AS n FROM Bank.dbo.CurrencyRates;'] };
  const a = Ch.check(t, back, bank, { dbs }), b = Ch.check(t, back.replace('14:19', '14:25'), bank, { dbs });
  if (!a.ok || b.ok) { bad++; console.log('РАСХОЖДЕНИЕ: часы после setup вернулись назад: ' + [a.msg, b.msg].join(' / ')); }
}
console.log('Изменение данных и объекты: случаев ' + n + ', расхождений ' + bad);
process.exit(bad ? 1 : 0);
