/* Справочник, раздел «Ошибки по номерам», часть 4: ещё ошибки, которые часто встречаются в упражнениях курса.
   Формат описан в _docs.js: в syntax — текст сообщения. Проверка: node tools/validate-docs.js errors */
(function () {
  'use strict';
  // Общие поля статьи: номер, раздел, заголовок, ссылка на список ошибок своей тысячи
  function E(n, d) {
    var t = Math.floor(n / 1000) * 1000, page = t === 16000 ? '16000-to-17999' : t + '-to-' + (t + 999);
    d.id = 'err-' + n; d.cat = 'errors'; d.title = 'Ошибка ' + n;
    d.link = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/errors-events/database-engine-events-and-errors-' + page;
    DOCS.add(d);
  }

  E(104, { aka: ['ORDER BY и UNION', 'ORDER BY items must appear in the select list if the statement contains a UNION'], short: 'Результат UNION сортируют по столбцу, которого в нём нет',
    syntax: 'Элементы ORDER BY должны находиться в списке выбора, если инструкция содержит оператор UNION, INTERSECT или EXCEPT.',
    body: '<p><code>ORDER BY</code> относится ко всему объединению и видит только его столбцы — по именам из первого запроса.</p>',
    examples: [
      { h: 'Столбца нет в результате', expectError: true, sql: `SELECT City FROM Clients
UNION
SELECT City FROM Branches
ORDER BY BranchID;` },
      { h: 'Свой порядок — отдельным столбцом', sql: `SELECT t.Kind, t.Title
FROM (
    SELECT 1 AS Ord, N'филиал' AS Kind, BranchName AS Title FROM Branches WHERE City = N'Ош'
    UNION ALL
    SELECT 2, N'сотрудник', FullName FROM Employees WHERE BranchID = 4
) t
ORDER BY t.Ord, t.Title;` }
    ],
    see: ['union', 'order-by', 'err-145'], lesson: 'm11l1' });

  E(110, { aka: ['значений больше, чем столбцов', 'fewer columns in the INSERT statement than values'], short: 'В INSERT … VALUES значений больше, чем столбцов в списке',
    syntax: 'Инструкция INSERT содержит столбцов меньше, чем указано значений в предложении VALUES. Число значений предложения VALUES должно соответствовать числу столбцов, указанных в инструкции INSERT.',
    body: '<p>Проверьте дробные числа: <code>12,5</code> с запятой — это два значения.</p>',
    examples: [
      { h: 'Запятая вместо точки', write: true, expectError: true, sql: `INSERT INTO CurrencyRates (RateDate, Currency, Rate)
VALUES ('20261102', 'USD', 87,25);` },
      { h: 'Исправлено', write: true, sql: `INSERT INTO CurrencyRates (RateDate, Currency, Rate)
VALUES ('20261102', 'USD', 87.25);
SELECT Rate FROM CurrencyRates WHERE RateDate = '20261102';` }
    ],
    see: ['err-109', 'err-213', 'constants'], lesson: 'm16l1' });

  E(121, { aka: ['в SELECT больше столбцов, чем в INSERT', 'more items than the insert list'], short: 'В INSERT … SELECT столбцов выбрано больше, чем указано в списке',
    syntax: 'Список выбора для инструкции INSERT содержит больше элементов, чем список вставки. Число значений SELECT должно соответствовать числу столбцов INSERT.',
    examples: [
      { h: 'Лишний столбец', write: true, expectError: true, setup: 'CREATE TABLE Contacts (ClientID int, Phone varchar(20));', sql: `INSERT INTO Contacts (ClientID, Phone)
SELECT ClientID, Phone, Email FROM Clients;` },
      { h: 'Исправлено', write: true, setup: 'CREATE TABLE Contacts (ClientID int, Phone varchar(20));', sql: `INSERT INTO Contacts (ClientID, Phone)
SELECT ClientID, Phone FROM Clients WHERE Phone IS NOT NULL;
SELECT COUNT(*) AS Cnt FROM Contacts;` }
    ],
    tips: ['Выделите в SSMS только часть <code>SELECT</code> и выполните: сразу видно, что и в каком порядке придёт.'],
    see: ['err-120', 'err-213'], lesson: 'm16l1' });

  E(155, { aka: ['неизвестная часть даты', 'is not a recognized dateadd option', 'is not a recognized datepart option'], short: 'Нет такой части даты',
    syntax: '"decade" не является распознаваемым параметром dateadd.',
    body: '<p>Допустимы <code>year</code>, <code>quarter</code>, <code>month</code>, <code>week</code>, <code>day</code>, <code>hour</code>, <code>minute</code>, <code>second</code> и доли секунды. Часть даты пишут без кавычек, и передать её переменной нельзя.</p>',
    examples: [
      { h: 'Десятилетия нет', expectError: true, sql: `SELECT DATEADD(decade, 1, '20260101') AS D;` },
      { h: 'Десять лет', sql: `SELECT DATEADD(year, 10, CAST('20260101' AS date)) AS D;` },
      { h: 'Часть выбирают через CASE', sql: `DECLARE @unit varchar(10) = 'month', @n int = 3;
SELECT CASE @unit
    WHEN 'day'   THEN DATEADD(day, @n, CAST('20260101' AS date))
    WHEN 'month' THEN DATEADD(month, @n, CAST('20260101' AS date))
END AS D;` }
    ],
    see: ['dateadd', 'datepart', 'datediff'], lesson: 'm06l2' });

  E(252, { aka: ['рекурсивный CTE без UNION ALL', 'does not contain a top-level UNION ALL operator'], short: 'CTE обращается к себе, но части соединены не через UNION ALL',
    syntax: 'Рекурсивное обобщенное табличное выражение "n" не содержит инструкции UNION ALL верхнего уровня.',
    body: '<p>Между началом и рекурсивной частью нужен именно <code>UNION ALL</code>. Простой <code>UNION</code> не подходит. Ещё одна причина: CTE назвали так же, как таблицу внутри него, и сервер принял это за рекурсию.</p>',
    examples: [
      { h: 'UNION вместо UNION ALL', expectError: true, sql: `WITH n AS (
    SELECT 1 AS i
    UNION
    SELECT i + 1 FROM n WHERE i < 5
)
SELECT i FROM n;` },
      { h: 'Исправлено', sql: `WITH n AS (
    SELECT 1 AS i
    UNION ALL
    SELECT i + 1 FROM n WHERE i < 5
)
SELECT i FROM n;` }
    ],
    see: ['recursive-cte', 'err-240', 'err-530'], lesson: 'm12l2' });

  E(281, { aka: ['недопустимый номер стиля', 'is not a valid style number'], short: 'У CONVERT нет такого номера стиля',
    syntax: '99 не является допустимым номером стиля при преобразовании из datetime в строку символов.',
    examples: [
      { h: 'Нет такого стиля', expectError: true, sql: `SELECT CONVERT(varchar(20), GETDATE(), 99) AS D;` },
      { h: 'дд.мм.гггг — это 104', sql: `SELECT CONVERT(varchar(10), CAST('20260315' AS date), 104) AS D;` }
    ],
    tips: ['Стили только с временем (108, 114) не подходят для типа <code>date</code>, а стили только с датой — для <code>time</code>.'],
    see: ['convert', 'format'], lesson: 'm06l3' });

  E(334, { aka: ['OUTPUT и триггер', 'cannot have any enabled triggers if the statement contains an OUTPUT clause without INTO clause'], short: 'OUTPUT без INTO не работает с таблицей, на которой есть триггер',
    syntax: 'Целевая таблица "Requests" инструкции DML не может иметь включенные триггеры, если инструкция содержит предложение OUTPUT без предложения INTO.',
    body: '<p>Сохраните результат в табличную переменную через <code>OUTPUT … INTO</code>, а потом прочитайте её. Программы на Entity Framework Core 7 и новее ловят эту ошибку, когда на таблицу добавили триггер.</p>',
    examples: [
      { h: 'Есть триггер', write: true, expectError: true, setup: `CREATE TABLE Requests (RequestID int IDENTITY PRIMARY KEY, Txt nvarchar(50));\nGO\nCREATE TRIGGER trg_Requests ON Requests AFTER INSERT AS SET NOCOUNT ON;`, sql: `INSERT INTO Requests (Txt) OUTPUT inserted.RequestID VALUES (N'Справка');` },
      { h: 'Исправлено', write: true, setup: `CREATE TABLE Requests (RequestID int IDENTITY PRIMARY KEY, Txt nvarchar(50));\nGO\nCREATE TRIGGER trg_Requests ON Requests AFTER INSERT AS SET NOCOUNT ON;`, sql: `DECLARE @ids TABLE (RequestID int);
INSERT INTO Requests (Txt) OUTPUT inserted.RequestID INTO @ids VALUES (N'Справка');
SELECT RequestID FROM @ids;` }
    ],
    see: ['trigger-functions', 'ident-current', 'type-table'], lesson: 'm16l4' });

  E(536, { aka: ['отрицательная длина в LEFT', 'Invalid length parameter passed to the left function'], short: 'LEFT или RIGHT получили отрицательную длину',
    syntax: 'Недопустимый параметр длины, переданный функции left.',
    body: '<p>То же, что 537 для <code>SUBSTRING</code>: разделителя в строке нет, <code>CHARINDEX</code> вернул 0, и после вычитания получилось −1.</p>',
    examples: [
      { h: 'В одной строке нет пробела', expectError: true, sql: `SELECT LEFT(RawName, CHARINDEX(N' ', RawName) - 1) AS LastName FROM ImportRaw;` },
      { h: 'Исправлено', sql: `SELECT TOP (4) RawName, LEFT(RawName, CHARINDEX(N' ', RawName + N' ') - 1) AS LastName
FROM ImportRaw
ORDER BY RowID DESC;` }
    ],
    see: ['err-537', 'left-right', 'charindex'], lesson: 'm05l2' });

  E(1062, { aka: ['WITH TIES без ORDER BY', 'TOP N WITH TIES clause is not allowed without a corresponding ORDER BY'], short: 'TOP … WITH TIES написан без ORDER BY',
    syntax: 'Предложение TOP N WITH TIES не разрешено без соответствующего предложения ORDER BY.',
    examples: [
      { h: 'Нет сортировки', expectError: true, sql: 'SELECT TOP (3) WITH TIES FullName, Salary FROM Employees;' },
      { h: 'Исправлено', sql: 'SELECT TOP (2) WITH TIES FullName, Salary FROM Employees ORDER BY Salary DESC;' }
    ],
    tips: ['<code>WITH TIES</code> добавляет «таких же, как последний». Без сортировки понятия «последний» нет.'],
    see: ['top', 'order-by'], lesson: 'm02l2' });

  E(1087, { aka: ['необходимо объявить табличную переменную', 'Must declare the table variable'], short: 'Табличная переменная не объявлена в этом пакете',
    syntax: 'Необходимо объявить табличную переменную "@t".',
    params: [
      ['GO', 'переменная исчезла вместе с предыдущим пакетом'],
      ['Динамический SQL', 'внутри <code>EXEC (N\'…\')</code> её не видно. Берите <code>#таблицу</code>'],
      ['Имя таблицы в переменной', '<code>SELECT * FROM @table</code>, где <code>@table</code> — текст: так подставить имя нельзя']
    ],
    examples: [
      { h: 'После GO переменной нет', write: true, expectError: true, sql: `DECLARE @t TABLE (ID int);
GO
SELECT * FROM @t;` },
      { h: '#таблица переживает GO', sql: `CREATE TABLE #t (ID int);
GO
INSERT INTO #t VALUES (1), (2);
SELECT COUNT(*) AS Cnt FROM #t;` }
    ],
    see: ['type-table', 'err-137', 'go', 'quotename'], lesson: 'm20l2' });

  E(2744, { aka: ['два IDENTITY', 'Multiple identity columns specified'], short: 'В таблице может быть только один столбец IDENTITY',
    syntax: 'Для таблицы "Orders" указано несколько столбцов идентификаторов. Для таблицы допускается только один столбец идентификаторов.',
    examples: [
      { h: 'Два счётчика', write: true, expectError: true, sql: 'CREATE TABLE Orders (OrderID int IDENTITY PRIMARY KEY, OrderNo int IDENTITY(1000, 1));' },
      { h: 'Второй номер — из SEQUENCE', write: true, sql: `CREATE SEQUENCE OrderNumbers AS int START WITH 1000;
GO
CREATE TABLE Orders (
    OrderID int IDENTITY PRIMARY KEY,
    OrderNo int NOT NULL DEFAULT NEXT VALUE FOR OrderNumbers,
    Txt nvarchar(20)
);
INSERT INTO Orders (Txt) VALUES (N'а'), (N'б');
SELECT * FROM Orders;` }
    ],
    tips: ['Если второй номер просто сдвинут относительно первого, хватит вычисляемого столбца: <code>OrderNo AS OrderID + 1000</code>.'],
    see: ['ident-current', 'err-544'], lesson: 'm17l3' });

  E(2760, { aka: ['схема не существует', 'The specified schema name either does not exist or you do not have permission to use it'], short: 'Схемы с таким именем нет или она вам недоступна',
    syntax: 'Указанное имя схемы "reports" не существует, либо у вас нет разрешения на его использование.',
    examples: [
      { h: 'Схемы ещё нет', write: true, expectError: true, sql: 'CREATE TABLE reports.Monthly (M date);' },
      { h: 'Сначала схема', write: true, sql: `CREATE SCHEMA reports;
GO
CREATE TABLE reports.Monthly (M date);
SELECT SCHEMA_NAME(schema_id) AS SchemaName, name FROM sys.tables WHERE name = 'Monthly';` }
    ],
    tips: ['<code>CREATE SCHEMA</code> должна быть первой в пакете: перед ней и после неё нужен <code>GO</code>.'],
    see: ['schema-name', 'err-208', 'err-3729'], lesson: 'm20l3' });

  E(3623, { aka: ['недопустимая операция с плавающей запятой', 'An invalid floating point operation occurred'], short: 'Корень из отрицательного, логарифм нуля или похожее действие',
    syntax: 'Произошла недопустимая операция с плавающей запятой.',
    params: [
      ['SQRT(x)', 'x меньше нуля'],
      ['LOG(x), LOG10(x)', 'x — ноль или меньше'],
      ['ACOS, ASIN', 'число вне диапазона −1…1. Бывает из-за погрешности: 1.0000000001']
    ],
    examples: [
      { h: 'Логарифм нуля', expectError: true, sql: 'SELECT LOG(Balance) FROM Accounts;' },
      { h: 'Только для положительных', sql: `SELECT TOP (4) AccountID, Balance, LOG10(CASE WHEN Balance > 0 THEN Balance END) AS Lg
FROM Accounts
WHERE AccountID BETWEEN 1003 AND 1006
ORDER BY AccountID;`, note: 'CASE без ELSE дал NULL там, где остаток нулевой.' }
    ],
    see: ['log-exp', 'power-sqrt', 'trigonometry'], lesson: 'm05l1' });

  E(4109, { aka: ['окно внутри агрегата', 'Windowed functions cannot be used in the context of another windowed function or aggregate'], short: 'Оконную функцию вложили в другую оконную или в SUM, MAX',
    syntax: 'Оконные функции не могут использоваться в контексте другой оконной функции или статистической функции.',
    body: '<p>Считайте по шагам: первое окно — в CTE, второе или агрегат — снаружи. Обратное вложение разрешено: <code>SUM(COUNT(*)) OVER ()</code> работает.</p>',
    examples: [
      { h: 'Нельзя', expectError: true, sql: `SELECT MAX(ROW_NUMBER() OVER (PARTITION BY City ORDER BY ClientID)) FROM Clients;` },
      { h: 'По шагам: самый долгий перерыв между операциями', sql: `WITH g AS (
    SELECT DATEDIFF(day, LAG(TransDate) OVER (ORDER BY TransDate), TransDate) AS Gap
    FROM Transactions
    WHERE AccountID = 1002
)
SELECT MAX(Gap) AS LongestGap FROM g;` }
    ],
    see: ['over', 'err-4108', 'cte'], lesson: 'm13l1' });

  E(4112, { aka: ['ROW_NUMBER без ORDER BY', 'must have an OVER clause with ORDER BY', '10753'], short: 'Этой оконной функции нужен ORDER BY внутри OVER',
    syntax: 'Функция "row_number" должна иметь предложение OVER с ORDER BY.',
    body: '<p>Номера, места и соседние строки не имеют смысла без порядка. Совсем без <code>OVER</code> придёт ошибка 10753.</p>',
    examples: [
      { h: 'Нет порядка', expectError: true, sql: 'SELECT LastName, ROW_NUMBER() OVER (PARTITION BY City) AS rn FROM Clients;' },
      { h: 'Исправлено', sql: `SELECT TOP (4) City, LastName, ROW_NUMBER() OVER (PARTITION BY City ORDER BY ClientID) AS rn
FROM Clients
ORDER BY City, rn;` }
    ],
    tips: ['Порядок действительно не важен — напишите <code>ORDER BY (SELECT NULL)</code>.'],
    see: ['row-number', 'rank', 'lag-lead', 'over'], lesson: 'm13l2' });

  E(4406, { aka: ['представление нельзя изменить', 'failed because it contains a derived or constant field', 'UPDATE через CTE с группировкой'], short: 'Через представление или CTE меняют вычисленный столбец',
    syntax: 'Не удалось обновить или вставить представление или функцию "vCities", так как они содержат производное или постоянное поле.',
    body: '<p>Сервер должен понимать, какую строку какой таблицы менять. Если внутри <code>GROUP BY</code>, <code>DISTINCT</code>, агрегат или формула, обратной дороги нет. Меняйте саму таблицу.</p>',
    examples: [
      { h: 'Изменить итог', write: true, expectError: true, setup: 'CREATE VIEW vCities AS SELECT City, COUNT(*) AS Clients FROM Clients GROUP BY City;', sql: `UPDATE vCities SET Clients = 100 WHERE City = N'Ош';` },
      { h: 'Простое представление — можно', write: true, setup: 'CREATE VIEW vPhones AS SELECT ClientID, Phone FROM Clients;', sql: `UPDATE vPhones SET Phone = '+996555000000' WHERE ClientID = 1;
SELECT Phone FROM Clients WHERE ClientID = 1;` }
    ],
    see: ['err-550', 'cte'], lesson: 'm20l1' });

  E(8116, { aka: ['тип аргумента недопустим', 'Argument data type is invalid for argument of function'], short: 'Функция не принимает параметр такого типа',
    syntax: 'Тип данных аргумента int недопустим для аргумента 1 функции substring.',
    body: '<p>Приведите параметр к нужному типу сами. Частые случаи: <code>SUBSTRING</code> и <code>STRING_SPLIT</code> по числу, <code>LEN</code> и <code>REPLACE</code> по старому типу <code>text</code>, <code>FORMAT</code> по тексту.</p>',
    examples: [
      { h: 'Часть числа', expectError: true, sql: 'SELECT SUBSTRING(LoanID, 1, 2) FROM Loans;' },
      { h: 'Исправлено', sql: 'SELECT TOP (3) SUBSTRING(CAST(LoanID AS varchar(10)), 1, 2) AS Part FROM Loans ORDER BY LoanID;' }
    ],
    see: ['cast', 'substring', 'err-8117'], lesson: 'm05l1' });

  E(8121, { aka: ['столбец недопустим в HAVING', 'is invalid in the HAVING clause'], short: 'В HAVING стоит столбец, которого нет в GROUP BY',
    syntax: 'Столбец "Clients.ClientType" недопустим в предложении HAVING, поскольку он не содержится ни в агрегатной функции, ни в предложении GROUP BY.',
    body: '<p>Условие на отдельную строку перенесите в <code>WHERE</code>, а в <code>HAVING</code> оставьте условия на группу.</p>',
    examples: [
      { h: 'Условие на строку в HAVING', expectError: true, sql: `SELECT City, COUNT(*) AS Cnt FROM Clients GROUP BY City HAVING ClientType = N'ИП';` },
      { h: 'Исправлено', sql: `SELECT City, COUNT(*) AS Cnt FROM Clients WHERE ClientType = N'ИП' GROUP BY City ORDER BY Cnt DESC;` }
    ],
    see: ['having', 'where', 'err-8120'], lesson: 'm08l3' });

  E(8127, { aka: ['столбец недопустим в ORDER BY', 'is invalid in the ORDER BY clause because it is not contained in either an aggregate function'], short: 'Группы сортируют по столбцу, которого нет в GROUP BY',
    syntax: 'Столбец "Clients.LastName" недопустим в предложении ORDER BY, поскольку он не содержится ни в агрегатной функции, ни в предложении GROUP BY.',
    examples: [
      { h: 'Фамилий в группе много', expectError: true, sql: 'SELECT City, COUNT(*) AS Cnt FROM Clients GROUP BY City ORDER BY RegistrationDate;' },
      { h: 'По значению группы', sql: 'SELECT City, COUNT(*) AS Cnt FROM Clients GROUP BY City ORDER BY MAX(RegistrationDate) DESC;', note: 'Сверху города, где клиент появился совсем недавно.' }
    ],
    tips: ['Сортировать группы можно по столбцам из <code>GROUP BY</code>, по агрегату или по псевдониму агрегата.'],
    see: ['order-by', 'group-by', 'err-8120'], lesson: 'm08l2' });

  E(8133, { aka: ['CASE из одних NULL', 'must be an expression other than the NULL constant'], short: 'Во всех ветках CASE или IIF стоит просто NULL',
    syntax: 'По крайней мере одно из результирующих выражений в спецификации CASE должно быть выражением, отличным от константы NULL.',
    body: '<p>Серверу неоткуда узнать тип результата. Дайте его: <code>CAST(NULL AS int)</code>.</p>',
    examples: [
      { h: 'Тип неизвестен', expectError: true, sql: 'SELECT IIF(Balance > 0, NULL, NULL) FROM Accounts;' },
      { h: 'Тип указан', sql: `SELECT TOP (3) AccountID, IIF(Balance > 0, CAST(NULL AS int), NULL) AS Reserved
FROM Accounts
ORDER BY AccountID;` }
    ],
    see: ['case', 'iif', 'null-type'], lesson: 'm07l1' });

  E(8158, { aka: ['8159', 'список столбцов CTE', 'has more columns than were specified in the column list'], short: 'Имён в скобках после CTE или псевдонима не столько, сколько столбцов внутри',
    syntax: 'В "t" больше столбцов, чем указано в списке столбцов.',
    body: '<p>8158 — столбцов внутри больше, чем имён, 8159 — меньше. Проще не писать список, а давать имена внутри через <code>AS</code>.</p>',
    examples: [
      { h: 'Два столбца, одно имя', expectError: true, sql: `WITH t (City) AS (SELECT City, COUNT(*) FROM Clients GROUP BY City)
SELECT * FROM t;` },
      { h: 'Исправлено', sql: `WITH t (City, Cnt) AS (SELECT City, COUNT(*) FROM Clients GROUP BY City)
SELECT TOP (3) * FROM t ORDER BY Cnt DESC;` }
    ],
    see: ['cte', 'values', 'err-8155'], lesson: 'm12l1' });

  E(8672, { aka: ['MERGE обновил строку дважды', 'The MERGE statement attempted to UPDATE or DELETE the same row more than once'], short: 'В источнике MERGE есть повторы ключа',
    syntax: 'Инструкция MERGE пыталась обновить или удалить одну и ту же строку более одного раза. Это происходит, если целевая строка соответствует более чем одной исходной строке. Уточните предложение ON или используйте предложение GROUP BY для группировки исходных строк.',
    body: '<p>Уберите повторы в источнике: оставьте по одной строке на ключ через <code>ROW_NUMBER</code>. <code>UPDATE … FROM</code> в такой же ситуации ошибку не даст и молча возьмёт какую-то одну строку — это хуже.</p>',
    examples: [
      { h: 'Два курса на один день', write: true, expectError: true, setup: `CREATE TABLE NewRates (RateDate date, Currency char(3), Rate decimal(10, 4), LoadedAt int);\nINSERT INTO NewRates VALUES ('20261030', 'USD', 87.10, 1), ('20261030', 'USD', 87.15, 2);`, sql: `MERGE CurrencyRates AS t
USING NewRates AS s ON t.RateDate = s.RateDate AND t.Currency = s.Currency
WHEN MATCHED THEN UPDATE SET Rate = s.Rate;` },
      { h: 'Взять последнюю загрузку', write: true, setup: `CREATE TABLE NewRates (RateDate date, Currency char(3), Rate decimal(10, 4), LoadedAt int);\nINSERT INTO NewRates VALUES ('20261030', 'USD', 87.10, 1), ('20261030', 'USD', 87.15, 2);`, sql: `WITH s AS (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY RateDate, Currency ORDER BY LoadedAt DESC) AS rn
    FROM NewRates
)
MERGE CurrencyRates AS t
USING (SELECT * FROM s WHERE rn = 1) AS s ON t.RateDate = s.RateDate AND t.Currency = s.Currency
WHEN MATCHED THEN UPDATE SET Rate = s.Rate;
SELECT Rate FROM CurrencyRates WHERE RateDate = '20261030' AND Currency = 'USD';` }
    ],
    see: ['row-number', 'err-2627', 'err-10713'], lesson: 'm17l2' });

  E(10713, { aka: ['MERGE без точки с запятой', 'A MERGE statement must be terminated by a semi-colon'], short: 'После MERGE нет точки с запятой',
    syntax: 'Инструкция MERGE должна заканчиваться точкой с запятой (;).',
    examples: [
      { h: 'Нет точки с запятой', write: true, expectError: true, sql: `MERGE Branches AS t
USING (VALUES (4, N'ул. Ленина, 207')) AS s (ID, Addr) ON t.BranchID = s.ID
WHEN MATCHED THEN UPDATE SET Address = s.Addr` },
      { h: 'Исправлено', write: true, sql: `MERGE Branches AS t
USING (VALUES (4, N'ул. Ленина, 207')) AS s (ID, Addr) ON t.BranchID = s.ID
WHEN MATCHED THEN UPDATE SET Address = s.Addr;
SELECT Address FROM Branches WHERE BranchID = 4;` }
    ],
    tips: ['Привыкайте ставить <code>;</code> после каждой команды: перед <code>WITH</code>, <code>THROW</code> и после <code>MERGE</code> она обязательна.'],
    see: ['err-319', 'err-8672'], lesson: 'm17l2' });

  E(16915, { aka: ['курсор уже существует', 'A cursor with the name already exists', '16905'], short: 'Курсор с таким именем остался от прошлого запуска',
    syntax: 'Курсор с именем "c" уже существует.',
    body: '<p>Прошлый запуск оборвался, и до <code>DEALLOCATE</code> дело не дошло. Объявляйте курсоры <code>LOCAL</code>: они исчезают вместе с пакетом. Ошибка 16905 — курсор уже открыт.</p>',
    examples: [
      { h: 'Нет DEALLOCATE', expectError: true, sql: `DECLARE c CURSOR FOR SELECT City FROM Branches;
OPEN c;
CLOSE c;
DECLARE c CURSOR FOR SELECT City FROM Clients;` },
      { h: 'Исправлено', sql: `DECLARE c CURSOR LOCAL FOR SELECT City FROM Branches;
OPEN c;
CLOSE c;
DEALLOCATE c;
DECLARE c CURSOR LOCAL FOR SELECT City FROM Clients;
SELECT CURSOR_STATUS('local', 'c') AS State;` }
    ],
    see: ['cursor-functions', 'err-16916'], lesson: 'm21l3' });

  E(16916, { aka: ['курсор не существует', 'A cursor with the name does not exist'], short: 'Курсора с таким именем нет в этом пакете',
    syntax: 'Курсор с именем "c" не существует.',
    params: [
      ['LOCAL и GO', 'локальный курсор не виден после <code>GO</code> и внутри <code>EXEC (…)</code>'],
      ['DEALLOCATE', 'курсор уже удалён'],
      ['Опечатка', 'в имени']
    ],
    examples: [
      { h: 'Уже удалён', expectError: true, sql: `DECLARE c CURSOR LOCAL FOR SELECT City FROM Branches;
DEALLOCATE c;
OPEN c;` }
    ],
    see: ['cursor-functions', 'err-16915', 'go'], lesson: 'm21l3' });
})();
