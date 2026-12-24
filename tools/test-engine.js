// Самопроверка движка T-SQL: короткие запросы с известным результатом SQL Server.
// Запуск: node tools/test-engine.js   (0 — всё совпало, 1 — есть расхождения)
// Сюда добавляют случай при каждом исправлении движка, чтобы ошибка не вернулась.
const { loadAll, T } = require('./lib.js');
const { packs, dbs } = loadAll();
const bank = packs.find(p => p.id === 'bank');

// Результат последнего набора: строки через « ;; », значения через « | »; ошибка — «ERR номер»
function run(sql) {
  const r = T.execute(sql, bank.db, { dbs });
  if (r.error) return 'ERR ' + r.error.number;
  const rs = r.results[r.results.length - 1];
  if (!rs) return '(нет набора)';
  return rs.rows.map(row => row.map(v => v === null ? 'NULL' : String(v)).join(' | ')).join(' ;; ');
}
function types(sql) {
  const r = T.execute(sql, bank.db, { dbs });
  return r.error ? 'ERR ' + r.error.number : r.results[r.results.length - 1].types.join(' | ');
}

const V = '(SELECT 1 AS x UNION ALL SELECT 2 UNION ALL SELECT 2 UNION ALL SELECT 3) v';
// g — строка сводной, m — будущий столбец, x — значение
const P = "(SELECT * FROM (VALUES (N'a', 1, 10), (N'a', 1, 20), (N'a', 2, 5), (N'b', 2, 7), (N'c', NULL, 9)) t(g, m, x)) s";
const CASES = [
  // --- целые и десятичные числа
  ['SELECT 7/2, -7/2, 7%2, -7%2', '3 | -3 | 1 | -1'],
  ['SELECT 7.0/2, 7/2.0, 7*1.0/2, 1.0/3, 10*1.0/4', '3.500000 | 3.500000 | 3.500000 | 0.333333 | 2.500000'],   // целая константа — минимальная точность
  ['SELECT 1.00000/3, 1.000000/3', '0.3333333 | 0.33333333'],
  ['DECLARE @n int = 7; SELECT 1.0 / @n', '0.142857142857'],                                                  // переменная int — как numeric(10,0)
  ['SELECT COUNT(*) * 1.0 / COUNT(*) FROM Clients', '1.000000000000'],
  ['SELECT TOP 1 Amount / 3 FROM Transactions ORDER BY TransactionID', '2377.636667'],
  ['SELECT ROUND(2.5,0), ROUND(-2.5,0), ROUND(123.456,-1), ROUND(14.9999,2,1)', '3.0 | -3.0 | 120.000 | 14.9900'],
  ['SELECT CAST(7.9 AS INT), CAST(-7.9 AS INT), CAST(12.355 AS DECIMAL(5,2)), CAST(5 AS BIT)', '7 | -7 | 12.36 | 1'],
  ['SELECT 1/0', 'ERR 8134'],
  ['SELECT 2147483647 + 1', 'ERR 8115'],
  ['SELECT AVG(x), AVG(x*1.0), SUM(x), COUNT(DISTINCT x) FROM ' + V, '2 | 2.000000 | 8 | 3'],
  // --- строки и неявные преобразования
  ["SELECT '10'+5, '10'+'5', 'a'+NULL, CONCAT('a',NULL,'b')", '15 | 105 | NULL | ab'],
  ["SELECT 'abc'+1", 'ERR 245'],
  ["SELECT CAST('abc' AS INT)", 'ERR 245'],
  ["SELECT TRY_CAST('abc' AS INT), TRY_CAST('12.5' AS DECIMAL(5,1))", 'NULL | 12.5'],
  ["SELECT LEN('abc  '), LEN('  abc'), DATALENGTH('abc  ')", '3 | 5 | 5'],
  ["SELECT CASE WHEN 'a'='a  ' THEN 1 ELSE 0 END, CASE WHEN 'A'='a' THEN 1 ELSE 0 END", '1 | 1'],
  ["SELECT SUBSTRING('abcdef',0,3), LEFT('abc',10), CHARINDEX('c','abcabc',4), STUFF('abcdef',2,3,'ZZ')", 'ab | abc | 6 | aZZef'],
  ["SELECT ISNULL(CAST(NULL AS varchar(3)),'abcdef'), COALESCE(CAST(NULL AS varchar(3)),'abcdef'), NULLIF(5,5)", 'abc | abcdef | NULL'],
  ["SELECT CASE WHEN '10' < '9' THEN 's' ELSE 'n' END, CASE WHEN '10' < 9 THEN 's' ELSE 'n' END", 's | n'],
  // --- порядок строк: знаки, цифры, латиница, кириллица (как в SQL Server); NULL — первым
  ["SELECT x FROM (SELECT N'яма' x UNION ALL SELECT 'apple' UNION ALL SELECT N'Бишкек' UNION ALL SELECT '9' UNION ALL SELECT N'Zebra') t ORDER BY x", '9 ;; apple ;; Zebra ;; Бишкек ;; яма'],
  ['SELECT x FROM (SELECT 3 AS x UNION ALL SELECT NULL UNION ALL SELECT 1) t ORDER BY x', 'NULL ;; 1 ;; 3'],
  // --- NULL и логика
  ['SELECT 1 WHERE 1 NOT IN (2,NULL)', ''],
  ['SELECT 1 WHERE 3 > ALL (SELECT 1 WHERE 1=0)', '1'],
  ['SELECT CASE WHEN NULL=NULL THEN 1 WHEN NULL IS NULL THEN 2 END', '2'],
  ['SELECT SUM(Balance), COUNT(*) FROM Accounts WHERE 1=0', 'NULL | 0'],
  // --- UNION / INTERSECT / EXCEPT
  ["SELECT 'a' AS x UNION ALL SELECT NULL", 'a ;; NULL'],                                                   // константа NULL не навязывает тип int
  ["SELECT NULL AS x UNION ALL SELECT NULL UNION ALL SELECT 'a'", 'NULL ;; NULL ;; a'],
  ["SELECT NULL AS x UNION ALL SELECT CAST('2026-01-01' AS date)", 'NULL ;; 2026-01-01'],
  ["SELECT City FROM Clients WHERE ClientID = 1 UNION SELECT NULL ORDER BY City", 'NULL ;; Кант'],
  ["SELECT x FROM (SELECT NULL AS x) t UNION ALL SELECT 'a'", 'ERR 245'],                                   // столбец подзапроса уже имеет тип int
  ["SELECT 'a' AS v UNION ALL SELECT 1", 'ERR 245'],
  ['SELECT 1 AS a UNION ALL SELECT 2 INTERSECT SELECT 2', '1 ;; 2'],
  ["SELECT 1 AS a, 'x' AS b UNION SELECT 2", 'ERR 205'],
  // --- TOP, OFFSET, группировка
  ['SELECT TOP 2 WITH TIES x FROM ' + V + ' ORDER BY x', '1 ;; 2 ;; 2'],
  ['SELECT TOP 30 PERCENT x FROM ' + V + ' ORDER BY x', '1 ;; 2'],
  ['SELECT x FROM ' + V + ' ORDER BY x OFFSET 1 ROWS FETCH NEXT 2 ROWS ONLY', '2 ;; 2'],
  ['SELECT COUNT(*) FROM ' + V + ' WHERE 1=0', '0'],
  ['SELECT COUNT(*) FROM ' + V + ' WHERE 1=0 GROUP BY x', ''],
  ['SELECT City, COUNT(*) FROM Clients', 'ERR 8120'],
  ['SELECT LastName AS L FROM Clients WHERE L = 1', 'ERR 207'],
  ['SELECT ClientID FROM Clients c JOIN Accounts a ON a.ClientID = c.ClientID', 'ERR 209'],
  ['SELECT DISTINCT City FROM Clients ORDER BY LastName', 'ERR 145'],
  ['SELECT City FROM Clients WHERE COUNT(*) > 1', 'ERR 147'],
  ['SELECT (SELECT ClientID FROM Clients)', 'ERR 512'],
  // --- оконные функции
  ['SELECT x, ROW_NUMBER() OVER (ORDER BY x), RANK() OVER (ORDER BY x), DENSE_RANK() OVER (ORDER BY x), NTILE(3) OVER (ORDER BY x) FROM ' + V + ' ORDER BY 2', '1 | 1 | 1 | 1 | 1 ;; 2 | 2 | 2 | 2 | 1 ;; 2 | 3 | 2 | 2 | 2 ;; 3 | 4 | 4 | 3 | 3'],
  ['SELECT x, SUM(x) OVER (ORDER BY x), SUM(x) OVER (ORDER BY x ROWS UNBOUNDED PRECEDING) FROM ' + V + ' ORDER BY 1, 3', '1 | 1 | 1 ;; 2 | 5 | 3 ;; 2 | 5 | 5 ;; 3 | 8 | 8'],
  ['SELECT x, LAG(x) OVER (ORDER BY x), LEAD(x,2,-1) OVER (ORDER BY x) FROM ' + V + ' ORDER BY 1, 2', '1 | NULL | 2 ;; 2 | 1 | 3 ;; 2 | 2 | -1 ;; 3 | 2 | -1'],
  ['SELECT x, ROW_NUMBER() OVER () FROM ' + V, 'ERR 4112'],
  // --- даты
  ["SELECT DATEDIFF(day,'2026-01-31','2026-03-01'), DATEDIFF(month,'2026-01-31','2026-02-01'), DATEDIFF(year,'2025-12-31','2026-01-01')", '29 | 1 | 1'],
  ["SELECT CAST(DATEADD(month,1,'2026-01-31') AS date), EOMONTH('2024-02-10'), DATEPART(weekday,'2026-11-16'), DATENAME(month,'2026-11-16')", '2026-02-28 | 2024-02-29 | 2 | November'],
  ["SELECT CONVERT(varchar(10), CAST('2026-03-05' AS date), 104), FORMAT(CAST('2026-03-05' AS date), 'dd.MM.yyyy')", '05.03.2026 | 05.03.2026'],
  ["SELECT CAST('2026-03-05' AS date) + 1", 'ERR 206'],
  ["SELECT CAST('2026-02-30' AS datetime)", 'ERR 242'],
  // --- VALUES: список строк прямо в запросе
  ["SELECT * FROM (VALUES (1, N'а'), (2, N'б')) AS v(id, name)", '1 | а ;; 2 | б'],
  ['SELECT * FROM (VALUES (1, 2.5), (NULL, 10), (-3, NULL)) v(a, b)', '1 | 2.5 ;; NULL | 10.0 ;; -3 | NULL'],
  ["SELECT * FROM (VALUES ('20260101'), (CAST('2026-02-01' AS date))) v(d)", '2026-01-01 ;; 2026-02-01'],
  ["SELECT v.City, COUNT(c.ClientID) FROM (VALUES (N'Ош'), (N'Москва')) v(City) LEFT JOIN Clients c ON c.City = v.City GROUP BY v.City ORDER BY v.City", 'Москва | 0 ;; Ош | 30'],
  ['WITH v AS (SELECT n FROM (VALUES (1),(2),(3)) t(n)) SELECT SUM(n), COUNT(*) FROM v', '6 | 3'],
  ['SELECT x.n, x.v FROM Employees e CROSS APPLY (VALUES (1, e.BranchID), (2, e.ManagerID)) x(n, v) WHERE e.EmployeeID = 1', '1 | 1 ;; 2 | NULL'],
  ['SELECT (SELECT MAX(v) FROM (VALUES (e.BranchID), (e.EmployeeID)) t(v)) FROM Employees e WHERE e.EmployeeID = 9', '9'],
  ['SELECT * FROM ((VALUES (1),(2)) a(x) CROSS JOIN (VALUES (10),(20)) b(y)) WHERE x = 2', '2 | 10 ;; 2 | 20'],
  ["SELECT * FROM (VALUES (1), ('x')) v(a)", 'ERR 245'],
  ["SELECT * FROM (VALUES (1), (CAST('2026-01-01' AS date))) v(a)", 'ERR 206'],
  ['SELECT * FROM (VALUES (1, 2), (3)) v(a, b)', 'ERR 10709'],
  ['SELECT * FROM (VALUES (1, 2)) v(a)', 'ERR 8158'],
  ['SELECT * FROM (VALUES (1, 2)) v(a, b, c)', 'ERR 8159'],
  ['SELECT * FROM (VALUES (1, 2)) v(a, A)', 'ERR 8156'],
  ['SELECT * FROM (VALUES (1), (2)) v', 'ERR 8155'],
  ['SELECT * FROM (VALUES (1), (2))', 'ERR 102'],
  ['SELECT * FROM (VALUES 1, 2) v(a)', 'ERR 102'],
  ['SELECT * FROM VALUES (1) v(a)', 'ERR 156'],
  // --- PIVOT и UNPIVOT
  ['SELECT * FROM (SELECT g, m, x FROM ' + P + ') w PIVOT (SUM(x) FOR m IN ([1],[2],[3])) p', 'a | 30 | 5 | NULL ;; b | NULL | 7 | NULL ;; c | NULL | NULL | NULL'],
  ['SELECT g, [1], [2] FROM ' + P + ' PIVOT (COUNT(x) FOR m IN ([1],[2])) p ORDER BY g DESC', 'c | 0 | 0 ;; b | 0 | 1 ;; a | 2 | 1'],
  ['SELECT g, [1], [2] FROM ' + P + ' PIVOT (AVG(x) FOR m IN ([1],[2])) p WHERE [1] IS NOT NULL', 'a | 15 | 5'],
  ['SELECT * FROM (SELECT m, x FROM ' + P + ') s PIVOT (MAX(x) FOR m IN ([1],[2])) p', '20 | 7'],                     // других столбцов нет — одна строка
  ['SELECT * FROM (SELECT Gender, City, ClientID FROM Clients) s PIVOT (COUNT(ClientID) FOR gender IN ([м],[Ж])) p WHERE City = N\'Ош\'', 'Ош | 14 | 16'],
  ["SELECT * FROM (SELECT d, x FROM (VALUES (CAST('20260105' AS date), 1), ('20260106', 2)) v(d, x)) s PIVOT (MIN(x) FOR d IN ([2026-01-05],[20260106])) p", '1 | 2'],
  ['SELECT q.y, p.[1] FROM ' + P + ' PIVOT (SUM(x) FOR m IN ([1],[2])) p JOIN (VALUES (N\'a\', 100)) q(g, y) ON q.g = p.g', '100 | 30'],
  ['SELECT p.g, p.[1] FROM (VALUES (N\'a\'), (N\'b\')) q(g) JOIN ' + P + ' PIVOT (SUM(x) FOR m IN ([1],[2])) p ON q.g = p.g ORDER BY p.g', 'a | 30 ;; b | NULL'],
  ['SELECT s.g FROM ' + P + ' PIVOT (SUM(x) FOR m IN ([1],[2])) p', 'ERR 4104'],                                       // после PIVOT старый псевдоним не виден
  ['SELECT * FROM ' + P + " PIVOT (SUM(x) FOR m IN ('1','2')) p", 'ERR 102'],
  ['SELECT * FROM ' + P + ' PIVOT (SUM(x) FOR m IN (SELECT 1)) p', 'ERR 156'],
  ['SELECT * FROM ' + P + ' PIVOT (SUM(x) FOR m IN ([1],[2]))', 'ERR 102'],
  ['SELECT * FROM ' + P + ' PIVOT (SUM(x * 2) FOR m IN ([1],[2])) p', 'ERR 102'],
  ['SELECT * FROM ' + P + ' PIVOT (COUNT(*) FOR m IN ([1],[2])) p', 'ERR 102'],
  ['SELECT * FROM ' + P + ' PIVOT (UPPER(x) FOR m IN ([1],[2])) p', 'ERR 102'],
  ['SELECT * FROM ' + P + ' PIVOT (SUM(g) FOR m IN ([1],[2])) p', 'ERR 8117'],
  ['SELECT * FROM ' + P + ' PIVOT (SUM(x) FOR m IN ([1],[янв])) p', 'ERR 473'],
  ['SELECT * FROM ' + P + ' PIVOT (SUM(x) FOR m IN ([1],[g])) p', 'ERR 265'],
  ['SELECT * FROM ' + P + ' PIVOT (SUM(x) FOR m IN ([1],[1])) p', 'ERR 8156'],
  ['SELECT * FROM ' + P + ' PIVOT (SUM(y) FOR m IN ([1],[2])) p', 'ERR 207'],
  ['SELECT * FROM Accounts a JOIN Clients c ON c.ClientID = a.ClientID PIVOT (SUM(Balance) FOR Currency IN ([KGS])) p', 'ERR 8156'],
  ['SELECT * FROM (VALUES (1, 10, NULL), (2, 20, 30)) t(id, a, b) UNPIVOT (v FOR n IN (a, b)) u', '1 | 10 | a ;; 2 | 20 | a ;; 2 | 30 | b'],   // строки с NULL пропадают
  ['SELECT n, SUM(v) FROM (VALUES (1, 10, 5), (2, 20, 30)) t(id, a, b) UNPIVOT (v FOR n IN (a, b)) u GROUP BY n ORDER BY n', 'a | 30 ;; b | 35'],
  ['SELECT * FROM LoanProducts UNPIVOT (v FOR n IN (MinRate, MaxTermMonths)) u', 'ERR 8167'],
  ['SELECT * FROM LoanProducts UNPIVOT (v FOR n IN (MinRate, MinRate)) u', 'ERR 277'],
  ['SELECT * FROM LoanProducts UNPIVOT (ProductID FOR n IN (MinRate, MaxRate)) u', 'ERR 8156'],
  ["SELECT * FROM LoanProducts UNPIVOT (v FOR n IN ('MinRate', 'MaxRate')) u", 'ERR 102'],
  // --- TRANSLATE
  ["SELECT TRANSLATE('2*[3+4]/{7-2}', '[]{}', '()()'), TRANSLATE('ABab', 'ab', 'xy'), TRANSLATE(NULL, 'a', 'b'), TRANSLATE(12345, '24', '**')", '2*(3+4)/(7-2) | xyxy | NULL | 1*3*5'],
  ["SELECT REPLACE(TRANSLATE('+996 (770) 33-44', '+()- ', '#####'), '#', '')", '9967703344'],
  ["SELECT TRANSLATE('abc', 'ab', 'x')", 'ERR 9828'],
  ["SELECT TRANSLATE('abc', 'ab')", 'ERR 174'],
  // --- служебные списки таблиц и столбцов
  ['SELECT COUNT(*), MIN(TABLE_CATALOG), MIN(TABLE_SCHEMA), MIN(TABLE_TYPE) FROM INFORMATION_SCHEMA.TABLES', '9 | Bank | dbo | BASE TABLE'],
  ["SELECT COLUMN_NAME, ORDINAL_POSITION, IS_NULLABLE, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, NUMERIC_PRECISION, NUMERIC_SCALE FROM information_schema.columns WHERE table_name = 'accounts' AND ORDINAL_POSITION IN (1, 4, 7, 8)", 'AccountID | 1 | NO | int | NULL | 10 | 0 ;; Currency | 4 | NO | char | 3 | NULL | NULL ;; CloseDate | 7 | YES | date | NULL | NULL | NULL ;; Balance | 8 | NO | decimal | NULL | 18 | 2'],
  ['SELECT COUNT(*), MIN(TABLE_CATALOG) FROM Shop.INFORMATION_SCHEMA.TABLES', '8 | Shop'],
  ['USE Shop; SELECT MIN(t.TABLE_CATALOG) FROM INFORMATION_SCHEMA.TABLES t', 'Shop'],
  ["SELECT t.name, c.name, c.max_length, c.is_nullable FROM sys.tables t JOIN sys.columns c ON c.object_id = t.object_id WHERE t.name = 'Clients' AND c.name LIKE '%Name'", 'Clients | LastName | 100 | 0 ;; Clients | FirstName | 100 | 0 ;; Clients | MiddleName | 100 | 1'],
  ['SELECT * FROM INFORMATION_SCHEMA.VIEWS', 'ERR 208'],
  ['SELECT * FROM Nope.INFORMATION_SCHEMA.TABLES', 'ERR 208'],
  ['SELECT * FROM TABLES', 'ERR 208'],
  // --- TIME: дата отбрасывается
  ["SELECT CAST(CAST('2026-10-30 08:50:28' AS datetime) AS TIME), CAST(CAST('2026-10-30 08:50:28' AS datetime) AS TIME(0)), CONVERT(TIME(3), '8:05 PM')", '08:50:28.0000000 | 08:50:28 | 20:05:00.000'],
  ["SELECT SUM(IIF(CAST(TransDate AS TIME) >= '20:00', 1, 0)), SUM(IIF(DATEPART(hour, TransDate) >= 20, 1, 0)) FROM Transactions", '1089 | 1089'],
  ["SELECT t FROM (VALUES (CAST('21:30' AS TIME(0))), ('9:15'), ('21:30')) v(t) GROUP BY t ORDER BY t DESC", '21:30:00 ;; 09:15:00'],
  ["SELECT DATEPART(hour, CAST('08:41:12' AS TIME)), DATEPART(minute, CAST('08:41:12' AS TIME)), DATEDIFF(minute, '08:00', CAST('09:30' AS TIME)), DATEADD(hour, 2, CAST('23:15' AS TIME(0)))", '8 | 41 | 90 | 01:15:00'],
  ["SELECT CAST(CAST('08:01:02' AS TIME) AS varchar(5)), CAST(CAST('08:01' AS TIME) AS datetime), CONVERT(varchar(8), CAST('08:01:02.5' AS TIME), 108)", '08:01 | 1900-01-01 08:01:00.000 | 08:01:02'],
  ["SELECT TRY_CAST('25:00' AS TIME), TRY_CAST('abc' AS TIME(0)), CAST('23:59:59.999' AS TIME(0)), FORMAT(CAST('08:41' AS TIME), 'hh\\:mm')", 'NULL | NULL | 00:00:00 | 08:41'],
  ["SELECT CASE WHEN CAST('9:00' AS TIME) = CAST('09:00:00' AS TIME(0)) THEN 1 END, CASE WHEN CAST('10:30' AS TIME) BETWEEN '10:00' AND '11:00' THEN 1 END", '1 | 1'],
  ["SELECT CAST('25:00' AS TIME)", 'ERR 241'],
  ["SELECT CAST(CAST('2026-01-01' AS date) AS TIME)", 'ERR 529'],
  ["SELECT CAST('08:00' AS TIME) + 1", 'ERR 206'],
  ["SELECT 1 FROM Transactions WHERE TransDate >= CAST('20:00' AS TIME)", 'ERR 402'],
  ["SELECT DATEPART(year, CAST('08:00' AS TIME))", 'ERR 9810'],
  ["SELECT DATEPART(hour, CAST('2026-01-01' AS date))", 'ERR 9810'],
  // --- старая запись итогов: GROUP BY … WITH ROLLUP | CUBE
  ["SELECT City, ClientType, COUNT(*) FROM Clients WHERE City IN (N'Ош', N'Кант') GROUP BY City, ClientType WITH ROLLUP", 'Кант | ИП | 2 ;; Кант | Физлицо | 6 ;; Кант | NULL | 8 ;; Ош | ИП | 3 ;; Ош | Физлицо | 27 ;; Ош | NULL | 30 ;; NULL | NULL | 38'],
  ["SELECT City, ClientType, COUNT(*) FROM Clients WHERE City IN (N'Ош', N'Кант') GROUP BY City, ClientType WITH CUBE HAVING GROUPING(City) = 1 ORDER BY 3", 'NULL | ИП | 5 ;; NULL | Физлицо | 33 ;; NULL | NULL | 38'],
  ['WITH q AS (SELECT Currency, COUNT(*) AS n FROM Accounts GROUP BY Currency WITH ROLLUP) SELECT n FROM q WHERE Currency IS NULL', '354'],
  ['SELECT City FROM Clients GROUP BY ROLLUP (City) WITH ROLLUP', 'ERR 10702'],
  ['SELECT City FROM Clients GROUP BY City WITH x AS (SELECT 1 AS a) SELECT a FROM x', 'ERR 319'],
  // --- CTE, несколько баз, служебное
  ['WITH c AS (SELECT 1 AS n UNION ALL SELECT n+1 FROM c WHERE n < 5) SELECT SUM(n) FROM c', '15'],
  ['WITH c AS (SELECT 1 AS n UNION ALL SELECT n+1 FROM c WHERE n < 200) SELECT COUNT(*) FROM c', 'ERR 530'],
  ['USE Shop; SELECT DB_NAME()', 'Shop'],
  ['SELECT 1 FROM Nope', 'ERR 208'],
  ["UPDATE Clients SET City = 'x'", 'ERR 50000'],
];
const TYPES = [
  ['SELECT 7.0/2, 7/2.0', 'decimal(7,6) | decimal(8,6)'],
  ["SELECT 'a' AS x UNION ALL SELECT NULL", 'varchar(1)'],
  ['SELECT NULL AS x UNION SELECT NULL', 'int'],
  ["SELECT * FROM (VALUES (1, N'аб', NULL), (2.5, 'в', NULL)) v(a, b, c)", 'decimal(11,1) | nvarchar(2) | int'],
  ['SELECT * FROM (SELECT AccountType, Currency, Balance FROM Accounts) s PIVOT (SUM(Balance) FOR Currency IN ([KGS])) p', 'nvarchar(30) | decimal(38,2)'],
  ["SELECT CAST('8:00' AS TIME) AS a, CAST('8:00' AS TIME(0)) AS b", 'time(7) | time(0)'],
  ['SELECT v, n FROM LoanProducts UNPIVOT (v FOR n IN (MinRate, MaxRate)) u', 'decimal(5,2) | nvarchar(128)'],
];

let bad = 0;
for (const [sql, want] of CASES) {
  const got = run(sql);
  if (got !== want) { bad++; console.log('РАСХОЖДЕНИЕ\n  запрос:    ' + sql + '\n  ожидалось: ' + want + '\n  получено:  ' + got); }
}
for (const [sql, want] of TYPES) {
  const got = types(sql);
  if (got !== want) { bad++; console.log('РАСХОЖДЕНИЕ ТИПОВ\n  запрос:    ' + sql + '\n  ожидалось: ' + want + '\n  получено:  ' + got); }
}
console.log('Самопроверка движка: случаев ' + (CASES.length + TYPES.length) + ', расхождений ' + bad);
process.exit(bad ? 1 : 0);
