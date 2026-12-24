/* Справочник: представления, процедуры, функции, триггеры. Формат — _docs.js. Проверка: node tools/validate-docs.js objects */
(function () {
  'use strict';
  var T = 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/', R = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/';
  var IDLIST = `CREATE TYPE dbo.IdList AS TABLE (Id int NOT NULL PRIMARY KEY);`;
  var HIST = `CREATE TABLE dbo.SalaryLog (LogID int IDENTITY(1, 1) PRIMARY KEY, EmployeeID int, OldSalary decimal(18, 2), NewSalary decimal(18, 2), Who nvarchar(128));`;

  DOCS.add([
    /* ---------- Представления ---------- */
    {
      id: 'create-view', cat: 'objects', order: 1, title: 'CREATE VIEW', aka: ['представление', 'вьюха', 'сохранить запрос', 'view'],
      short: 'Сохраняет запрос под именем: дальше к нему обращаются как к таблице',
      syntax: `CREATE [OR ALTER] VIEW [схема.]имя [(столбец1, столбец2, …)]
[WITH SCHEMABINDING | ENCRYPTION]
AS
SELECT …
[WITH CHECK OPTION];`,
      params: [
        ['OR ALTER', 'создать или заменить, если уже есть. С версии 2016 SP1'],
        ['(столбцы)', 'свои имена столбцов. Обязательны, если в SELECT есть выражение без псевдонима'],
        ['SCHEMABINDING', 'не давать менять и удалять таблицы, от которых оно зависит'],
        ['CHECK OPTION', 'не пропускать через представление строки, которых в нём не будет видно']
      ],
      body: '<p>Данные не копируются: каждый раз выполняется запрос из определения. Скорость такая же, как у самого запроса.</p><p>Зачем: спрятать сложный <code>JOIN</code>, дать отчётам понятные имена, показать пользователю только часть столбцов и строк — право выдают на представление, а не на таблицу.</p><p><code>ORDER BY</code> внутри нельзя без <code>TOP</code>, и порядок строк он всё равно не гарантирует. Сортируйте снаружи.</p>',
      examples: [
        { h: 'Счета с клиентами', write: true,
          sql: `CREATE VIEW dbo.vClientAccounts AS
SELECT c.ClientID, CONCAT(c.LastName, N' ', c.FirstName) AS ClientName, c.City,
       a.AccountID, a.Currency, a.Balance
FROM dbo.Clients c
JOIN dbo.Accounts a ON a.ClientID = c.ClientID
WHERE a.CloseDate IS NULL;
GO
SELECT TOP (5) ClientName, Currency, Balance
FROM dbo.vClientAccounts
WHERE City = N'Ош'
ORDER BY Balance DESC;` },
        { h: 'SELECT * не замечает новый столбец', write: true,
          sql: `CREATE VIEW dbo.vBranches AS SELECT * FROM dbo.Branches;
GO
ALTER TABLE dbo.Branches ADD Phone varchar(20);
GO
SELECT TOP (1) * FROM dbo.vBranches;

EXEC sp_refreshview N'dbo.vBranches';
SELECT TOP (1) * FROM dbo.vBranches;`,
          note: 'До <code>sp_refreshview</code> столбца <code>Phone</code> в представлении нет.' },
        { h: 'Выражение без имени', write: true, expectError: true,
          sql: `CREATE VIEW dbo.vCount AS
SELECT City, COUNT(*) FROM dbo.Clients GROUP BY City;`,
          note: 'Ошибка 4511: у второго столбца нет имени. Допишите <code>AS Clients</code>.' }
      ],
      tips: ['Не пишите <code>SELECT *</code>: новый столбец таблицы в представлении не появится, пока не выполнить <code>EXEC sp_refreshview</code>, а данные могут сместиться под чужие заголовки.', 'Представление на представлении на представлении трудно понять и медленно выполнять. Держитесь одного уровня.', 'Переменных и параметров у представления нет. Нужен параметр — табличная функция.'],
      see: ['create-or-alter', 'updatable-view', 'with-check-option', 'schemabinding', 'inline-table-function'], lesson: 'm20l1',
      link: T + 'create-view-transact-sql'
    },
    {
      id: 'create-or-alter', cat: 'objects', order: 2, title: 'CREATE OR ALTER', aka: ['ALTER VIEW', 'ALTER PROCEDURE', 'ALTER FUNCTION', 'изменить процедуру', 'изменить представление'],
      short: 'Создаёт представление, процедуру, функцию или триггер либо заменяет существующее',
      syntax: `CREATE OR ALTER VIEW | PROCEDURE | FUNCTION | TRIGGER имя …
ALTER VIEW | PROCEDURE | FUNCTION | TRIGGER имя …`,
      body: '<p>При <code>ALTER</code> пишут определение целиком, а не только изменённую часть. Права, выданные на объект, сохраняются. Если удалить и создать заново (<code>DROP</code> + <code>CREATE</code>), права пропадут.</p><p>Параметры вроде <code>WITH RECOMPILE</code> и <code>SCHEMABINDING</code> нужно повторить: не написали — они сняты.</p><p>Сменить вид функции (скалярную на табличную) через <code>ALTER</code> нельзя. Таблицы, индексы и схемы <code>OR ALTER</code> не поддерживают.</p>',
      examples: [
        { h: 'Скрипт можно запускать много раз', write: true,
          sql: `CREATE OR ALTER VIEW dbo.vOverdue AS
SELECT LoanID, ClientID, DaysOverdue FROM dbo.Loans WHERE DaysOverdue > 0;
GO
CREATE OR ALTER VIEW dbo.vOverdue AS
SELECT LoanID, ClientID, DaysOverdue, Amount FROM dbo.Loans WHERE DaysOverdue > 30;
GO
SELECT * FROM dbo.vOverdue;` },
        { h: 'Дополнить процедуру параметром', write: true,
          setup: `CREATE PROCEDURE dbo.LoansOf @ClientID int AS SELECT LoanID, Amount FROM dbo.Loans WHERE ClientID = @ClientID;`,
          sql: `ALTER PROCEDURE dbo.LoansOf @ClientID int, @OnlyActive bit = 0 AS
SELECT LoanID, Amount, Status
FROM dbo.Loans
WHERE ClientID = @ClientID AND (@OnlyActive = 0 OR Status = N'Активен');
GO
EXEC dbo.LoansOf 2;
EXEC dbo.LoansOf 2, @OnlyActive = 1;`,
          note: 'Новый параметр со значением по умолчанию: старые вызовы продолжают работать.' }
      ],
      see: ['create-view', 'create-procedure', 'drop-object', 'if-exists'], lesson: 'm20l1', since: '2016 SP1',
      link: T + 'alter-view-transact-sql'
    },
    {
      id: 'updatable-view', cat: 'objects', order: 3, title: 'Изменение данных через представление', aka: ['обновляемое представление', 'UPDATE VIEW', 'вставить через view'],
      short: 'Когда INSERT, UPDATE и DELETE работают через представление',
      syntax: `UPDATE представление SET столбец = … WHERE …;
INSERT INTO представление (столбцы) VALUES (…);
DELETE FROM представление WHERE …;`,
      body: '<p>Изменения попадают в таблицу, если:</p><ul><li>команда меняет столбцы только одной таблицы, даже когда в представлении их несколько;</li><li>изменяемый столбец — настоящий, а не выражение, <code>SUM</code> или результат функции;</li><li>в представлении нет <code>GROUP BY</code>, <code>HAVING</code>, <code>DISTINCT</code>.</li></ul><p><code>DELETE</code> через представление с <code>JOIN</code> невозможен. Для сложных случаев пишут триггер <code>INSTEAD OF</code>.</p>',
      examples: [
        { h: 'Обновление проходит насквозь', write: true,
          setup: `CREATE VIEW dbo.vPhones AS SELECT ClientID, LastName, Phone AS Tel FROM dbo.Clients;`,
          sql: `UPDATE dbo.vPhones SET Tel = '+996555000111' WHERE ClientID = 3;

SELECT ClientID, Phone FROM dbo.Clients WHERE ClientID = 3;` },
        { h: 'Итоги обновить нельзя', write: true, expectError: true,
          setup: `CREATE VIEW dbo.vCity AS SELECT City, COUNT(*) AS Cnt FROM dbo.Clients GROUP BY City;`,
          sql: `UPDATE dbo.vCity SET Cnt = 0 WHERE City = N'Ош';` }
      ],
      tips: ['При вставке через представление столбцы таблицы, которых в нём нет, должны допускать <code>NULL</code> или иметь <code>DEFAULT</code>.'],
      see: ['create-view', 'with-check-option', 'trigger-instead-of'], lesson: 'm20l1',
      link: R + 'views/modify-data-through-a-view'
    },
    {
      id: 'with-check-option', cat: 'objects', order: 4, title: 'WITH CHECK OPTION', aka: ['проверка при вставке через представление', 'CHECK OPTION'],
      short: 'Через представление нельзя сохранить строку, которой в нём не будет видно',
      syntax: `CREATE VIEW имя AS
SELECT … WHERE условие
WITH CHECK OPTION;`,
      body: '<p>Без этой настройки можно взять строку из представления «клиенты Оша», поменять ей город — и она молча исчезнет из представления. С настройкой команда отменится с ошибкой 550.</p><p>Действует только на изменения через представление. Таблицу напрямую менять можно как угодно.</p>',
      examples: [
        { h: 'Город менять нельзя', write: true, expectError: true,
          sql: `CREATE VIEW dbo.vOshClients AS
SELECT ClientID, LastName, City, Phone FROM dbo.Clients
WHERE City = N'Ош'
WITH CHECK OPTION;
GO
UPDATE dbo.vOshClients SET Phone = '+996700111222' WHERE ClientID = 2;
SELECT ClientID, Phone FROM dbo.vOshClients WHERE ClientID = 2;

UPDATE dbo.vOshClients SET City = N'Бишкек' WHERE ClientID = 2;` },
        { h: 'Вставить чужой город тоже нельзя', write: true, expectError: true,
          setup: `CREATE TABLE Offices (OfficeID int PRIMARY KEY, City nvarchar(50) NOT NULL);
GO
CREATE VIEW dbo.vOshOffices AS SELECT OfficeID, City FROM dbo.Offices WHERE City = N'Ош' WITH CHECK OPTION;`,
          sql: `INSERT INTO dbo.vOshOffices VALUES (1, N'Ош');
INSERT INTO dbo.vOshOffices VALUES (2, N'Талас');` }
      ],
      see: ['create-view', 'updatable-view', 'check-constraint', 'err-550'], lesson: 'm20l1',
      link: T + 'create-view-transact-sql'
    },
    {
      id: 'schemabinding', cat: 'objects', order: 5, title: 'WITH SCHEMABINDING', aka: ['привязка к схеме', 'защитить таблицу от изменений', 'не дать удалить столбец'],
      short: 'Не даёт удалить или изменить таблицы, от которых зависит представление или функция',
      syntax: `CREATE VIEW dbo.имя
WITH SCHEMABINDING
AS
SELECT столбец1, столбец2 FROM dbo.таблица;`,
      body: '<p>Требования: имена из двух частей (<code>dbo.Clients</code>), столбцы перечислены явно, все объекты — в той же базе.</p><p>Обязателен для индексированных представлений. Для функций тоже полезен: сервер понимает, что функция не читает данные, и строит лучшие планы.</p>',
      examples: [
        { h: 'Столбец теперь держит представление', write: true, expectError: true,
          sql: `CREATE VIEW dbo.vCities WITH SCHEMABINDING AS
SELECT ClientID, City FROM dbo.Clients;
GO
ALTER TABLE dbo.Clients DROP COLUMN City;` },
        { h: 'Что создано с привязкой', write: true,
          setup: `CREATE VIEW dbo.vCities WITH SCHEMABINDING AS SELECT ClientID, City FROM dbo.Clients;`,
          sql: `SELECT OBJECT_NAME(object_id) AS ObjectName, is_schema_bound
FROM sys.sql_modules;` }
      ],
      tips: ['Чтобы всё-таки изменить таблицу, сначала пересоздайте представление без этой настройки или удалите его.'],
      see: ['indexed-view', 'create-view', 'scalar-function', 'dependencies'], lesson: 'm20l1',
      link: T + 'create-view-transact-sql'
    },
    {
      id: 'indexed-view', cat: 'objects', order: 6, title: 'Индексированное представление', aka: ['материализованное представление', 'indexed view', 'сохранённые итоги', 'NOEXPAND'],
      short: 'Представление, результат которого хранится на диске и обновляется сам',
      syntax: `CREATE VIEW dbo.имя WITH SCHEMABINDING AS
SELECT ключ, SUM(ISNULL(сумма, 0)) AS Total, COUNT_BIG(*) AS Cnt
FROM dbo.таблица
GROUP BY ключ;
GO
CREATE UNIQUE CLUSTERED INDEX имя_индекса ON dbo.имя (ключ);`,
      params: [
        ['SCHEMABINDING', 'обязателен'],
        ['COUNT_BIG(*)', 'обязателен, если есть GROUP BY'],
        ['UNIQUE CLUSTERED INDEX', 'первый индекс. Именно он сохраняет результат на диск'],
        ['WITH (NOEXPAND)', 'подсказка в запросе: читать готовый результат, а не пересчитывать']
      ],
      body: '<p>Итоги читаются мгновенно, но каждое изменение таблицы обновляет и их. Поэтому годится для данных, которые часто читают и редко меняют.</p><p>Запрещено много: <code>LEFT JOIN</code>, подзапросы, <code>DISTINCT</code>, <code>TOP</code>, <code>UNION</code>, оконные функции, <code>AVG</code>, <code>MIN</code>, <code>MAX</code>, <code>HAVING</code>. Среднее считают из суммы и количества.</p>',
      examples: [
        { h: 'Остатки по валютам', write: true,
          sql: `CREATE VIEW dbo.vCurrencyTotals WITH SCHEMABINDING AS
SELECT Currency, SUM(Balance) AS Total, COUNT_BIG(*) AS Accounts
FROM dbo.Accounts
GROUP BY Currency;
GO
CREATE UNIQUE CLUSTERED INDEX UX_vCurrencyTotals ON dbo.vCurrencyTotals (Currency);
GO
SELECT Currency, Total, Total / Accounts AS AvgBalance
FROM dbo.vCurrencyTotals WITH (NOEXPAND);` },
        { h: 'Итог обновляется сам', write: true,
          setup: `CREATE VIEW dbo.vClientTotals WITH SCHEMABINDING AS
SELECT ClientID, Currency, SUM(Balance) AS Total, COUNT_BIG(*) AS Cnt FROM dbo.Accounts GROUP BY ClientID, Currency;
GO
CREATE UNIQUE CLUSTERED INDEX UX_vClientTotals ON dbo.vClientTotals (ClientID, Currency);`,
          sql: `SELECT Total FROM dbo.vClientTotals WITH (NOEXPAND) WHERE ClientID = 1 AND Currency = 'KGS';

UPDATE dbo.Accounts SET Balance += 1000 WHERE AccountID = 1001;

SELECT Total FROM dbo.vClientTotals WITH (NOEXPAND) WHERE ClientID = 1 AND Currency = 'KGS';` }
      ],
      tips: ['Без <code>NOEXPAND</code> сервер сам подставит такое представление только в редакции Enterprise. В остальных подсказка обязательна.', 'Много одновременных вставок с одним и тем же ключом (одной валютой) будут ждать друг друга: все меняют одну строку итогов.'],
      see: ['schemabinding', 'clustered-index', 'columnstore-index', 'computed-column-index'], lesson: 'm20l1',
      link: R + 'views/create-indexed-views'
    },
    /* ---------- Процедуры ---------- */
    {
      id: 'create-procedure', cat: 'objects', order: 7, title: 'CREATE PROCEDURE', aka: ['хранимая процедура', 'CREATE PROC', 'сохранить скрипт в базе', 'stored procedure'],
      short: 'Сохраняет в базе набор команд, который запускают одной строкой',
      syntax: `CREATE [OR ALTER] PROCEDURE [схема.]имя
    @параметр1 тип [= значение] [OUTPUT],
    @параметр2 тип
[WITH RECOMPILE | ENCRYPTION | EXECUTE AS …]
AS
BEGIN
    SET NOCOUNT ON;
    команды;
END;`,
      params: [
        ['@параметр', 'до 2100 штук'],
        ['= значение', 'по умолчанию: такой параметр при вызове можно не указывать'],
        ['OUTPUT', 'параметр возвращает значение обратно'],
        ['SET NOCOUNT ON', 'первая строка почти любой процедуры']
      ],
      body: '<p>Процедура может всё: читать, менять данные, создавать таблицы, управлять транзакцией, возвращать несколько таблиц. Права дают на запуск, а не на таблицы.</p><p>Если таблицы ещё нет, процедура всё равно создастся, а ошибка появится при запуске. А вот неверное имя столбца в существующей таблице — ошибка 207 сразу.</p>',
      examples: [
        { h: 'Отчёт с параметрами', write: true,
          sql: `CREATE OR ALTER PROCEDURE dbo.OverdueLoans
    @MinDays int = 1,
    @City nvarchar(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT l.LoanID, c.LastName, c.City, l.DaysOverdue, l.Amount
    FROM dbo.Loans l
    JOIN dbo.Clients c ON c.ClientID = l.ClientID
    WHERE l.DaysOverdue >= @MinDays
      AND (@City IS NULL OR c.City = @City)
    ORDER BY l.DaysOverdue DESC;
END;
GO
EXEC dbo.OverdueLoans @MinDays = 30;
EXEC dbo.OverdueLoans @City = N'Бишкек';` },
        { h: 'Процедура возвращает две таблицы', write: true,
          sql: `CREATE PROCEDURE dbo.ClientCard @ClientID int AS
BEGIN
    SET NOCOUNT ON;
    SELECT ClientID, LastName, FirstName, City FROM dbo.Clients WHERE ClientID = @ClientID;
    SELECT AccountNumber, Currency, Balance FROM dbo.Accounts WHERE ClientID = @ClientID;
END;
GO
EXEC dbo.ClientCard 2;` }
      ],
      tips: ['Не начинайте имя с <code>sp_</code>: сервер сначала ищет такие процедуры среди системных.', 'Необязательный фильтр <code>(@City IS NULL OR …)</code> на большой таблице даёт плохой план. Помогает <code>OPTION (RECOMPILE)</code>.', '<code>CREATE PROCEDURE</code> — первая команда в пакете: всё до следующего <code>GO</code> станет её телом, даже если <code>END</code> уже был.'],
      see: ['execute', 'procedure-parameters', 'output-parameters', 'transaction-template', 'parameter-sniffing', 'err-207'], lesson: 'm22l1',
      link: T + 'create-procedure-transact-sql'
    },
    {
      id: 'procedure-parameters', cat: 'objects', order: 8, title: 'Параметры процедуры', aka: ['значение по умолчанию', 'необязательный параметр', 'передать параметр'],
      short: 'Обязательные, необязательные, с проверкой',
      syntax: `CREATE PROCEDURE имя
    @обязательный int,
    @необязательный date = NULL,
    @со_значением nvarchar(3) = N'KGS'
AS …

EXEC имя @обязательный = 5, @со_значением = DEFAULT;`,
      params: [
        ['без значения', 'не передали — ошибка 201'],
        ['= NULL', 'необязательный: внутри проверяют <code>IS NULL</code>'],
        ['DEFAULT', 'явно взять значение по умолчанию при вызове']
      ],
      body: '<p>Значение по умолчанию — только константа. Для сегодняшней даты ставят <code>NULL</code> и внутри пишут <code>SET @d = ISNULL(@d, GETDATE())</code>.</p><p>Если передать явный <code>NULL</code>, значение по умолчанию не подставится.</p>',
      examples: [
        { h: 'Проверка и значение по умолчанию', write: true, expectError: true,
          sql: `CREATE PROCEDURE dbo.AccountsOf @ClientID int, @Currency char(3) = NULL AS
BEGIN
    SET NOCOUNT ON;
    IF @ClientID IS NULL OR @ClientID <= 0
        THROW 50001, N'Укажите номер клиента', 1;

    SELECT AccountID, Currency, Balance FROM dbo.Accounts
    WHERE ClientID = @ClientID AND Currency = ISNULL(@Currency, Currency);
END;
GO
EXEC dbo.AccountsOf 2;
EXEC dbo.AccountsOf @ClientID = 2, @Currency = 'USD';
EXEC dbo.AccountsOf @ClientID = -5;` },
        { h: 'Какие параметры у процедуры', write: true,
          setup: `CREATE PROCEDURE dbo.Demo @From date, @To date = NULL, @Total int = NULL OUTPUT AS SET @Total = 1;`,
          sql: `SELECT p.name, TYPE_NAME(p.system_type_id) AS TypeName, p.is_output
FROM sys.parameters p
WHERE p.object_id = OBJECT_ID('dbo.Demo')
ORDER BY p.parameter_id;` }
      ],
      tips: ['Тип и длина параметра должны совпадать со столбцом. Параметр <code>nvarchar(20)</code> молча обрежет длинную фамилию.'],
      see: ['create-procedure', 'execute', 'output-parameters', 'table-valued-parameters', 'err-201'], lesson: 'm22l1',
      link: R + 'stored-procedures/specify-parameters'
    },
    {
      id: 'output-parameters', cat: 'objects', order: 9, title: 'Параметры OUTPUT', aka: ['вернуть значение из процедуры', 'выходной параметр', 'OUT'],
      short: 'Процедура записывает значение в переменную вызывающего',
      syntax: `CREATE PROCEDURE имя @вход int, @ответ int OUTPUT AS
    SELECT @ответ = … ;

DECLARE @x int;
EXEC имя @вход = 5, @ответ = @x OUTPUT;`,
      params: [
        ['OUTPUT при вызове', 'обязателен и там: без него переменная останется прежней, и ошибки не будет']
      ],
      body: '<p>Так возвращают одно или несколько отдельных значений: номер новой записи, сумму, признак. Для списка строк — обычный <code>SELECT</code>. Табличный тип вернуть через <code>OUTPUT</code> нельзя.</p>',
      examples: [
        { h: 'Два ответа сразу', write: true,
          sql: `CREATE PROCEDURE dbo.ClientTotals
    @ClientID int, @Accounts int OUTPUT, @Total decimal(18, 2) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT @Accounts = COUNT(*), @Total = SUM(Balance)
    FROM dbo.Accounts
    WHERE ClientID = @ClientID AND Currency = 'KGS';
END;
GO
DECLARE @n int, @s decimal(18, 2);
EXEC dbo.ClientTotals @ClientID = 4, @Accounts = @n OUTPUT, @Total = @s OUTPUT;
SELECT @n AS Accounts, @s AS Total;` },
        { h: 'Забыли OUTPUT при вызове', write: true,
          setup: `CREATE PROCEDURE dbo.CountLoans @ClientID int, @Cnt int OUTPUT AS
SELECT @Cnt = COUNT(*) FROM dbo.Loans WHERE ClientID = @ClientID;`,
          sql: `DECLARE @a int, @b int;

EXEC dbo.CountLoans 2, @a OUTPUT;
EXEC dbo.CountLoans 2, @b;

SELECT @a AS WithOutput, @b AS WithoutOutput;`,
          note: 'Ошибки нет, но переменная <code>@b</code> осталась пустой.' }
      ],
      see: ['procedure-return', 'execute', 'create-procedure', 'sp-executesql'], lesson: 'm22l2',
      link: R + 'stored-procedures/return-data-from-a-stored-procedure'
    },
    {
      id: 'table-valued-parameters', cat: 'objects', order: 10, title: 'Табличный параметр', aka: ['TVP', 'передать список в процедуру', 'READONLY', 'таблица в параметре'],
      short: 'Передаёт в процедуру или функцию целую таблицу строк',
      syntax: `CREATE TYPE dbo.ИмяТипа AS TABLE (столбец тип, …);

CREATE PROCEDURE имя @список dbo.ИмяТипа READONLY AS …

DECLARE @t dbo.ИмяТипа;
INSERT INTO @t …;
EXEC имя @список = @t;`,
      params: [
        ['READONLY', 'обязателен. Менять строки параметра внутри процедуры нельзя']
      ],
      body: '<p>Нужен, когда программа передаёт сразу много строк: корзину, список номеров, загрузку примерно до тысячи строк. Это быстрее, чем вызывать процедуру для каждой, и удобнее, чем строка через запятую.</p><p>Статистики у такого параметра нет. Для больших списков переложите строки во временную таблицу.</p>',
      examples: [
        { h: 'Список клиентов', write: true, setup: IDLIST,
          sql: `CREATE PROCEDURE dbo.ClientsByIds @Ids dbo.IdList READONLY AS
SELECT c.ClientID, c.LastName, c.City
FROM dbo.Clients c
JOIN @Ids i ON i.Id = c.ClientID;
GO
DECLARE @list dbo.IdList;
INSERT INTO @list VALUES (3), (7), (11);
EXEC dbo.ClientsByIds @Ids = @list;` },
        { h: 'Сохранить сразу несколько строк', write: true,
          setup: `CREATE TYPE dbo.PaymentRows AS TABLE (AccountID int NOT NULL PRIMARY KEY, Amount decimal(18, 2) NOT NULL);
GO
CREATE PROCEDURE dbo.AddPayments @Rows dbo.PaymentRows READONLY AS
BEGIN
    SET NOCOUNT ON;
    UPDATE a SET a.Balance += r.Amount
    FROM dbo.Accounts a JOIN @Rows r ON r.AccountID = a.AccountID;
    SELECT @@ROWCOUNT AS Updated;
END;`,
          sql: `DECLARE @p dbo.PaymentRows;
INSERT INTO @p VALUES (1001, 500), (1002, 700), (1004, 900);

EXEC dbo.AddPayments @Rows = @p;` }
      ],
      tips: ['Тип нельзя изменить, пока его использует хоть одна процедура. Сразу продумайте столбцы.', 'Не передали параметр — внутри будет пустая таблица, ошибки не будет.'],
      see: ['create-type', 'table-variables', 'list-in-string', 'openjson'], lesson: 'm22l2',
      link: R + 'tables/use-table-valued-parameters-database-engine'
    },
    {
      id: 'procedure-return', cat: 'objects', order: 11, title: 'RETURN в процедуре', aka: ['код возврата', 'результат процедуры', 'return code'],
      short: 'Процедура возвращает целое число — код результата',
      syntax: `RETURN [целое_число];

DECLARE @code int;
EXEC @code = имя …;`,
      body: '<table><tr><th>Способ вернуть данные</th><th>Когда</th></tr><tr><td><code>RETURN</code></td><td>код: 0 — хорошо, другое — причина отказа</td></tr><tr><td><code>OUTPUT</code></td><td>одно-два значения любого типа</td></tr><tr><td><code>SELECT</code></td><td>таблица строк</td></tr><tr><td><code>THROW</code></td><td>что-то пошло не так, дальше нельзя</td></tr></table><p>Без <code>RETURN</code> процедура вернёт 0. Вернуть строку или <code>NULL</code> нельзя: вместо <code>NULL</code> будет 0 и предупреждение.</p>',
      examples: [
        { h: 'Можно ли удалить клиента', write: true,
          sql: `CREATE PROCEDURE dbo.TryDeleteClient @ClientID int AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.Clients WHERE ClientID = @ClientID) RETURN 1;
    IF EXISTS (SELECT 1 FROM dbo.Accounts WHERE ClientID = @ClientID) RETURN 2;
    DELETE FROM dbo.Clients WHERE ClientID = @ClientID;
    RETURN 0;
END;
GO
DECLARE @r int;
EXEC @r = dbo.TryDeleteClient @ClientID = 1;
SELECT @r AS Code, CHOOSE(@r + 1, N'удалён', N'не найден', N'есть счета') AS Meaning;` },
        { h: 'Остановиться по коду', write: true,
          setup: `CREATE PROCEDURE dbo.CheckRates @Day date AS
IF NOT EXISTS (SELECT 1 FROM dbo.CurrencyRates WHERE RateDate = @Day) RETURN 1;`,
          sql: `DECLARE @code int;
EXEC @code = dbo.CheckRates @Day = '20300101';

IF @code <> 0
BEGIN
    PRINT N'Курсы на этот день не загружены';
    RETURN;
END;
PRINT N'Можно считать';`,
          note: 'Если курсы есть, <code>RETURN</code> не выполнится и процедура сама вернёт 0.' }
      ],
      see: ['return', 'output-parameters', 'throw'], lesson: 'm22l2',
      link: R + 'stored-procedures/return-data-from-a-stored-procedure'
    },
    {
      id: 'with-recompile', cat: 'objects', order: 12, title: 'WITH RECOMPILE', aka: ['не сохранять план', 'sp_recompile', 'перекомпилировать процедуру'],
      short: 'Строит план процедуры заново при каждом запуске',
      syntax: `CREATE PROCEDURE имя … WITH RECOMPILE AS …   -- всегда
EXEC имя … WITH RECOMPILE;                   -- один раз
EXEC sp_recompile N'dbo.имя';                -- сбросить сохранённый план`,
      body: '<p>Обычно план строится один раз и используется дальше. Если параметры очень разные (один клиент с тремя операциями, другой — с миллионом), старый план может не подойти.</p><p>Чаще лучше точечно: <code>OPTION (RECOMPILE)</code> у одного запроса внутри процедуры. Тогда остальные команды сохранят свои планы.</p>',
      examples: [
        { h: 'Запустить с новым планом один раз', write: true,
          setup: `CREATE PROCEDURE dbo.TransOf @AccountID int AS SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total FROM dbo.Transactions WHERE AccountID = @AccountID;`,
          sql: `EXEC dbo.TransOf @AccountID = 1001 WITH RECOMPILE;` },
        { h: 'Процедура без сохранённого плана', write: true,
          sql: `CREATE PROCEDURE dbo.TransByPeriod @From date, @To date WITH RECOMPILE AS
SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total
FROM dbo.Transactions
WHERE TransDate >= @From AND TransDate < @To;
GO
EXEC dbo.TransByPeriod '20260901', '20260902';
EXEC dbo.TransByPeriod '20250101', '20270101';`,
          note: 'Один день и два года — слишком разный объём для одного плана.' }
      ],
      tips: ['Построение плана тратит процессор. Для процедуры, которую вызывают сотни раз в секунду, это дорого.'],
      see: ['option-recompile', 'parameter-sniffing', 'execute'], lesson: 'm25l4',
      link: R + 'stored-procedures/recompile-a-stored-procedure'
    },
    {
      id: 'execute-as-module', cat: 'objects', order: 13, title: 'WITH EXECUTE AS', aka: ['от чьего имени выполняется процедура', 'EXECUTE AS OWNER', 'права процедуры'],
      short: 'От чьего имени выполняется процедура, функция или триггер',
      syntax: `CREATE PROCEDURE имя
WITH EXECUTE AS CALLER | OWNER | SELF | 'пользователь'
AS …`,
      params: [
        ['CALLER', 'от имени того, кто запустил. По умолчанию'],
        ['OWNER', 'от имени владельца процедуры'],
        ['SELF', 'от имени того, кто её создал'],
        ["'пользователь'", 'от имени указанного пользователя базы']
      ],
      body: '<p>Обычно не нужно: если процедура и таблицы принадлежат одному владельцу (все в <code>dbo</code>), права на таблицы не проверяются — достаточно права на запуск.</p><p>Нужно, когда внутри динамический SQL, <code>TRUNCATE TABLE</code> или обращение к таблицам другого владельца.</p>',
      examples: [
        { h: 'Кто внутри', write: true,
          sql: `CREATE PROCEDURE dbo.WhoInside WITH EXECUTE AS OWNER AS
SELECT USER_NAME() AS RunsAs, ORIGINAL_LOGIN() AS WhoCalled;
GO
EXEC dbo.WhoInside;` },
        { h: 'Дать право очищать таблицу загрузки', write: true, setup: `CREATE USER loader WITHOUT LOGIN;`,
          sql: `CREATE PROCEDURE dbo.ClearImport WITH EXECUTE AS OWNER AS
TRUNCATE TABLE dbo.ImportRaw;
GO
GRANT EXECUTE ON dbo.ClearImport TO loader;      -- права ALTER на таблицу не нужны
GO
EXECUTE AS USER = 'loader';
EXEC dbo.ClearImport;
REVERT;

SELECT COUNT(*) AS RowsLeft FROM dbo.ImportRaw;`,
          note: '<code>TRUNCATE</code> требует права <code>ALTER</code>. Процедура выполняет его от имени владельца.' }
      ],
      tips: ['<code>EXECUTE AS OWNER</code> в схеме <code>dbo</code> — это полные права на базу. Динамический SQL внутри такой процедуры обязан быть защищён от инъекций.', 'Для журнала берите <code>ORIGINAL_LOGIN()</code>: <code>USER_NAME()</code> вернёт владельца.'],
      see: ['create-procedure', 'dynamic-sql', 'truncate-table'], lesson: 'm29l3',
      link: T + 'execute-as-clause-transact-sql'
    },
    /* ---------- Функции ---------- */
    {
      id: 'scalar-function', cat: 'objects', order: 14, title: 'Скалярная функция', aka: ['CREATE FUNCTION', 'своя функция', 'функция возвращает значение', 'UDF'],
      short: 'Своя функция, которая возвращает одно значение',
      syntax: `CREATE [OR ALTER] FUNCTION dbo.имя (@параметр тип [= значение])
RETURNS тип
[WITH SCHEMABINDING | RETURNS NULL ON NULL INPUT]
AS
BEGIN
    DECLARE …;
    RETURN выражение;
END;`,
      params: [
        ['dbo.', 'вызывают только со схемой: <code>dbo.имя(…)</code>. Без неё — ошибка 195'],
        ['DEFAULT', 'скобки и все параметры обязательны. Чтобы взять значение по умолчанию, пишут слово <code>DEFAULT</code>'],
        ['RETURNS NULL ON NULL INPUT', 'если передан NULL, вернуть NULL, не выполняя тело']
      ],
      body: '<p>Функция не может менять таблицы базы, вызывать процедуры, использовать <code>TRY … CATCH</code>, <code>PRINT</code>, временные таблицы и динамический SQL.</p><p><b>Цена.</b> Функция вызывается для каждой строки. На миллионе строк это очень медленно, а запрос с ней не распараллеливается. С версии 2019 (уровень совместимости 150) сервер умеет подставлять простые функции прямо в запрос, но не любые: например, не те, где есть <code>GETDATE()</code>.</p>',
      examples: [
        { h: 'Полных лет', write: true,
          sql: `CREATE FUNCTION dbo.AgeOn (@Birth date, @On date) RETURNS int
WITH SCHEMABINDING
AS
BEGIN
    RETURN DATEDIFF(year, @Birth, @On)
         - CASE WHEN DATEADD(year, DATEDIFF(year, @Birth, @On), @Birth) > @On THEN 1 ELSE 0 END;
END;
GO
SELECT TOP (4) LastName, BirthDate, dbo.AgeOn(BirthDate, '20261102') AS Age
FROM Clients
ORDER BY ClientID;` },
        { h: 'Со значением по умолчанию', write: true,
          sql: `CREATE FUNCTION dbo.ToKGS (@Amount decimal(18, 2), @Currency char(3), @Day date = '20261101') RETURNS decimal(18, 2) AS
BEGIN
    IF @Currency = 'KGS' RETURN @Amount;
    RETURN @Amount * (SELECT TOP (1) Rate FROM dbo.CurrencyRates
                      WHERE Currency = @Currency AND RateDate <= @Day ORDER BY RateDate DESC);
END;
GO
SELECT dbo.ToKGS(100, 'USD', DEFAULT) AS Usd100, dbo.ToKGS(100, 'KGS', DEFAULT) AS Kgs100;`,
          note: 'Параметр со значением по умолчанию пропустить нельзя: на его месте пишут <code>DEFAULT</code>.' }
      ],
      tips: ['Не вызывайте в <code>WHERE</code> функцию от столбца: индекс не сработает, а функция выполнится для каждой строки.', 'Часто вместо скалярной функции лучше встроенная табличная с <code>CROSS APPLY</code>: она раскрывается в запрос.'],
      see: ['inline-table-function', 'apply-function', 'schemabinding', 'sarg', 'err-195'], lesson: 'm23l1',
      link: T + 'create-function-transact-sql'
    },
    {
      id: 'inline-table-function', cat: 'objects', order: 15, title: 'Встроенная табличная функция', aka: ['RETURNS TABLE', 'представление с параметрами', 'iTVF', 'inline function'],
      short: 'Представление с параметрами: один запрос, результат — таблица',
      syntax: `CREATE [OR ALTER] FUNCTION dbo.имя (@параметр тип)
RETURNS TABLE
[WITH SCHEMABINDING]
AS
RETURN (
    SELECT … WHERE столбец = @параметр
);`,
      params: [
        ['RETURNS TABLE', 'столбцы не описывают: они берутся из запроса'],
        ['RETURN (…)', 'ровно один SELECT, без BEGIN и END']
      ],
      body: '<p>Самый выгодный вид функций: сервер подставляет её запрос в ваш и строит общий план. Скорость такая же, как если бы вы написали всё вместе.</p>',
      examples: [
        { h: 'Последние операции по счёту', write: true,
          sql: `CREATE FUNCTION dbo.LastOperations (@AccountID int, @N int) RETURNS TABLE AS
RETURN (
    SELECT TOP (@N) TransactionID, TransDate, TransType, Amount
    FROM dbo.Transactions
    WHERE AccountID = @AccountID
    ORDER BY TransDate DESC
);
GO
SELECT * FROM dbo.LastOperations(1001, 3);` },
        { h: 'Соединить с таблицей', write: true,
          setup: `CREATE FUNCTION dbo.ActiveAccounts (@Currency char(3)) RETURNS TABLE AS
RETURN (SELECT AccountID, ClientID, Balance FROM dbo.Accounts WHERE CloseDate IS NULL AND Currency = @Currency);`,
          sql: `SELECT TOP (5) c.LastName, c.City, a.Balance
FROM dbo.ActiveAccounts('USD') a
JOIN Clients c ON c.ClientID = a.ClientID
ORDER BY a.Balance DESC;` }
      ],
      tips: ['Вызывают в <code>FROM</code>, скобки обязательны даже без параметров: <code>FROM dbo.f()</code>.', 'Одинаковые столбцы и условия в десяти отчётах — повод завести такую функцию.'],
      see: ['apply-function', 'multi-statement-function', 'scalar-function', 'create-view'], lesson: 'm23l2',
      link: R + 'user-defined-functions/create-user-defined-functions-database-engine'
    },
    {
      id: 'multi-statement-function', cat: 'objects', order: 16, title: 'Многооператорная табличная функция', aka: ['RETURNS @t TABLE', 'MSTVF', 'функция с циклом'],
      short: 'Собирает результат в табличную переменную за несколько шагов',
      syntax: `CREATE FUNCTION dbo.имя (@параметр тип)
RETURNS @r TABLE (столбец тип, …)
AS
BEGIN
    INSERT INTO @r …;
    UPDATE @r …;
    RETURN;
END;`,
      params: [
        ['@r TABLE (…)', 'столбцы результата описывают явно, можно с <code>PRIMARY KEY</code>'],
        ['RETURN;', 'без значения: вернётся содержимое @r']
      ],
      body: '<p>Нужна, если одним запросом не обойтись: цикл, несколько шагов. Меняет только свою табличную переменную.</p><p>Работает медленнее встроенной: сервер не видит, что внутри, и неточно угадывает число строк. До версии 2017 он всегда считал, что строк 100 (в старых версиях — одна).</p>',
      examples: [
        { h: 'Календарь с выходными', write: true,
          sql: `CREATE FUNCTION dbo.Calendar (@From date, @To date)
RETURNS @r TABLE (D date PRIMARY KEY, IsWorkday bit NOT NULL)
AS
BEGIN
    WHILE @From <= @To
    BEGIN
        INSERT INTO @r VALUES (@From, IIF(DATEDIFF(day, '19000101', @From) % 7 < 5, 1, 0));
        SET @From = DATEADD(day, 1, @From);
    END;
    RETURN;
END;
GO
SELECT * FROM dbo.Calendar('20261105', '20261110');

SELECT SUM(CAST(IsWorkday AS int)) AS Workdays FROM dbo.Calendar('20261101', '20261130');` },
        { h: 'Подчинённые на всех уровнях', write: true,
          sql: `CREATE FUNCTION dbo.Subordinates (@ManagerID int)
RETURNS @r TABLE (EmployeeID int PRIMARY KEY, Lvl int NOT NULL)
AS
BEGIN
    DECLARE @lvl int = 1;
    INSERT INTO @r SELECT EmployeeID, 1 FROM dbo.Employees WHERE ManagerID = @ManagerID;
    WHILE @@ROWCOUNT > 0
    BEGIN
        SET @lvl += 1;
        INSERT INTO @r
        SELECT e.EmployeeID, @lvl FROM dbo.Employees e JOIN @r r ON r.EmployeeID = e.ManagerID
        WHERE r.Lvl = @lvl - 1;
    END;
    RETURN;
END;
GO
SELECT Lvl, COUNT(*) AS People FROM dbo.Subordinates(1) GROUP BY Lvl;` }
      ],
      see: ['inline-table-function', 'apply-function', 'table-variables'], lesson: 'm23l2',
      link: T + 'create-function-transact-sql'
    },
    {
      id: 'apply-function', cat: 'objects', order: 17, title: 'APPLY с функцией', aka: ['CROSS APPLY', 'OUTER APPLY', 'вызвать функцию для каждой строки'],
      short: 'Вызывает табличную функцию для каждой строки таблицы',
      syntax: `FROM таблица t
CROSS APPLY dbo.функция(t.столбец) f

FROM таблица t
OUTER APPLY dbo.функция(t.столбец) f`,
      params: [
        ['CROSS APPLY', 'строки, для которых функция ничего не вернула, пропадают — как в INNER JOIN'],
        ['OUTER APPLY', 'остаются с NULL — как в LEFT JOIN']
      ],
      body: '<p>Обычный <code>JOIN</code> не умеет передавать столбец левой таблицы в параметр функции, а <code>APPLY</code> умеет. Вместо функции можно написать подзапрос в скобках.</p>',
      examples: [
        { h: 'Самый большой кредит каждого клиента', write: true,
          sql: `CREATE FUNCTION dbo.TopLoans (@ClientID int, @N int) RETURNS TABLE AS
RETURN (SELECT TOP (@N) LoanID, Amount, Status FROM dbo.Loans WHERE ClientID = @ClientID ORDER BY Amount DESC);
GO
SELECT c.ClientID, c.LastName, l.LoanID, l.Amount
FROM Clients c
OUTER APPLY dbo.TopLoans(c.ClientID, 1) l
WHERE c.ClientID <= 5;` },
        { h: 'То же с подзапросом, без функции',
          sql: `SELECT c.ClientID, c.LastName, t.TransDate, t.Amount
FROM Clients c
JOIN Accounts a ON a.ClientID = c.ClientID
CROSS APPLY (
    SELECT TOP (1) TransDate, Amount FROM Transactions
    WHERE AccountID = a.AccountID ORDER BY TransDate DESC
) t
WHERE c.ClientID <= 3;` }
      ],
      see: ['inline-table-function', 'openjson', 'xml-nodes', 'apply'], lesson: 'm23l2',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/from-transact-sql'
    },
    /* ---------- Триггеры ---------- */
    {
      id: 'trigger-after', cat: 'objects', order: 18, title: 'Триггер AFTER', aka: ['CREATE TRIGGER', 'триггер', 'FOR INSERT', 'журнал изменений', 'сработать после'],
      short: 'Процедура, которая сама запускается после INSERT, UPDATE или DELETE',
      syntax: `CREATE [OR ALTER] TRIGGER имя ON таблица
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    … inserted … deleted …
END;`,
      params: [
        ['AFTER', 'после команды и всех проверок. <code>FOR</code> — то же самое'],
        ['INSERT, UPDATE, DELETE', 'на какие команды реагировать'],
        ['UPDATE(столбец)', 'внутри триггера: упомянут ли столбец в команде']
      ],
      body: '<p>Триггер срабатывает <b>один раз на команду</b>, а не на строку: в <code>inserted</code> может быть и одна строка, и миллион, и ни одной. Поэтому внутри — только запросы по всему набору.</p><p>Работает в той же транзакции. Ошибка или <code>ROLLBACK</code> в триггере отменяет и саму команду. <code>TRUNCATE TABLE</code> и <code>BULK INSERT</code> (без <code>FIRE_TRIGGERS</code>) триггер не запускают.</p>',
      examples: [
        { h: 'Журнал изменения окладов', write: true, setup: HIST,
          sql: `CREATE TRIGGER dbo.trg_Employees_Salary ON dbo.Employees AFTER UPDATE AS
BEGIN
    SET NOCOUNT ON;
    INSERT INTO dbo.SalaryLog (EmployeeID, OldSalary, NewSalary, Who)
    SELECT i.EmployeeID, d.Salary, i.Salary, ORIGINAL_LOGIN()
    FROM inserted i
    JOIN deleted d ON d.EmployeeID = i.EmployeeID
    WHERE i.Salary <> d.Salary;
END;
GO
UPDATE Employees SET Salary = Salary + 5000 WHERE BranchID = 6;

SELECT * FROM dbo.SalaryLog;` },
        { h: 'Не пропустить неверное изменение', write: true, expectError: true,
          sql: `CREATE TRIGGER dbo.trg_Accounts_Check ON dbo.Accounts AFTER UPDATE AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM inserted WHERE CloseDate IS NOT NULL AND Balance <> 0)
        THROW 50020, N'Нельзя закрыть счёт с остатком', 1;
END;
GO
UPDATE Accounts SET CloseDate = '20261102' WHERE AccountID = 1001;` }
      ],
      tips: ['Главная ошибка: <code>SELECT @id = ID FROM inserted</code>. При изменении десяти строк обработается одна.', 'Триггер не виден в коде программы и замедляет каждую команду. Простые правила надёжнее выразить через <code>CHECK</code>, внешний ключ и <code>DEFAULT</code>.', 'Не возвращайте из триггера таблицы через <code>SELECT</code>: программа их не ждёт.'],
      see: ['inserted-deleted', 'trigger-instead-of', 'disable-trigger', 'temporal-tables'], lesson: 'm23l3',
      link: T + 'create-trigger-transact-sql'
    },
    {
      id: 'inserted-deleted', cat: 'objects', order: 19, title: 'Таблицы inserted и deleted', aka: ['старое и новое значение', 'что изменилось в триггере', 'UPDATE()', 'COLUMNS_UPDATED'],
      short: 'Строки до и после изменения внутри триггера',
      syntax: `SELECT … FROM inserted;    -- новые строки
SELECT … FROM deleted;     -- прежние строки
IF UPDATE(столбец) …       -- столбец упомянут в команде`,
      body: '<table><tr><th>Команда</th><th>inserted</th><th>deleted</th></tr><tr><td>INSERT</td><td>добавленные строки</td><td>пусто</td></tr><tr><td>UPDATE</td><td>строки после изменения</td><td>строки до изменения</td></tr><tr><td>DELETE</td><td>пусто</td><td>удалённые строки</td></tr></table><p>Столбцы те же, что у таблицы. Менять их нельзя. Строку «до» и «после» соединяют по первичному ключу.</p><p><code>UPDATE(Salary)</code> верно, даже если записали то же самое значение. Настоящее изменение проверяют сравнением <code>inserted</code> и <code>deleted</code>.</p>',
      examples: [
        { h: 'Какая команда сработала', write: true,
          setup: `CREATE TABLE T (Id int PRIMARY KEY, V int);`,
          sql: `CREATE TRIGGER trg_T ON T AFTER INSERT, UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @i int = (SELECT COUNT(*) FROM inserted), @d int = (SELECT COUNT(*) FROM deleted);
    PRINT CONCAT(CASE WHEN @i > 0 AND @d > 0 THEN 'UPDATE' WHEN @i > 0 THEN 'INSERT' WHEN @d > 0 THEN 'DELETE' ELSE N'ничего' END,
                 ': inserted = ', @i, ', deleted = ', @d);
END;
GO
INSERT INTO T VALUES (1, 10), (2, 20), (3, 30);
UPDATE T SET V = 0 WHERE Id > 1;
DELETE FROM T WHERE Id = 1;
DELETE FROM T WHERE Id = 999;`,
          note: 'Последняя команда не нашла строк, но триггер всё равно сработал.' },
        { h: 'Функция UPDATE(): столбец упомянут, но не изменился', write: true,
          setup: `CREATE TABLE T (Id int PRIMARY KEY, V int);
INSERT INTO T VALUES (1, 10), (2, 20);`,
          sql: `CREATE TRIGGER trg_T ON T AFTER UPDATE AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @n int = (SELECT COUNT(*) FROM inserted i JOIN deleted d ON d.Id = i.Id WHERE i.V <> d.V);
    IF UPDATE(V) PRINT CONCAT(N'V упомянут, изменилось строк: ', @n);
END;
GO
UPDATE T SET V = 10;`,
          note: 'Команда затронула две строки, а новое значение получила одна.' }
      ],
      tips: ['Начинайте триггер с <code>IF NOT EXISTS (SELECT 1 FROM inserted) AND NOT EXISTS (SELECT 1 FROM deleted) RETURN;</code> — не делать пустую работу.', 'Сравнивая старое и новое, помните про <code>NULL</code>: <code>NULL &lt;&gt; 5</code> не считается изменением. С версии 2022 удобно <code>i.X IS DISTINCT FROM d.X</code>.'],
      see: ['trigger-after', 'output-clause', 'trigger-instead-of'], lesson: 'm23l3',
      link: R + 'triggers/use-the-inserted-and-deleted-tables'
    },
    {
      id: 'trigger-instead-of', cat: 'objects', order: 20, title: 'Триггер INSTEAD OF', aka: ['вместо команды', 'мягкое удаление', 'триггер на представление'],
      short: 'Выполняется вместо INSERT, UPDATE или DELETE',
      syntax: `CREATE TRIGGER имя ON таблица_или_представление
INSTEAD OF INSERT | UPDATE | DELETE
AS …`,
      body: '<p>Сама команда не выполняется: что триггер сделает, то и будет. На каждую команду — не больше одного такого триггера. Только он бывает у представлений, и так делают обновляемыми представления с <code>JOIN</code>.</p><p>Нельзя создать на <code>DELETE</code>, если у таблицы есть внешний ключ с <code>ON DELETE CASCADE</code>, и на представлении с <code>CHECK OPTION</code>.</p>',
      examples: [
        { h: 'Пометить вместо удаления', write: true,
          setup: `CREATE TABLE Docs (DocID int PRIMARY KEY, Title nvarchar(50) NOT NULL, IsDeleted bit NOT NULL DEFAULT 0);
INSERT INTO Docs (DocID, Title) VALUES (1, N'Договор'), (2, N'Счёт'), (3, N'Акт');`,
          sql: `CREATE TRIGGER trg_Docs_Delete ON Docs INSTEAD OF DELETE AS
BEGIN
    SET NOCOUNT ON;
    UPDATE t SET IsDeleted = 1
    FROM Docs t
    JOIN deleted d ON d.DocID = t.DocID;
END;
GO
DELETE FROM Docs WHERE DocID IN (1, 2);

SELECT * FROM Docs;` },
        { h: 'Вставка через представление с JOIN', write: true,
          setup: `CREATE VIEW dbo.vStaff AS
SELECT e.EmployeeID, e.FullName, e.Position, b.BranchName, e.Salary, e.HireDate
FROM dbo.Employees e JOIN dbo.Branches b ON b.BranchID = e.BranchID;`,
          sql: `CREATE TRIGGER trg_vStaff_Insert ON dbo.vStaff INSTEAD OF INSERT AS
BEGIN
    SET NOCOUNT ON;
    INSERT INTO dbo.Employees (EmployeeID, FullName, Position, BranchID, HireDate, Salary)
    SELECT i.EmployeeID, i.FullName, i.Position, b.BranchID, i.HireDate, i.Salary
    FROM inserted i JOIN dbo.Branches b ON b.BranchName = i.BranchName;
END;
GO
INSERT INTO dbo.vStaff (EmployeeID, FullName, Position, BranchName, Salary, HireDate)
VALUES (100, N'Садыкова Айнура', N'Кассир', N'Ошский филиал', 45000, '20261102');

SELECT EmployeeID, FullName, BranchID FROM dbo.Employees WHERE EmployeeID = 100;` }
      ],
      see: ['trigger-after', 'updatable-view', 'inserted-deleted'], lesson: 'm23l4',
      link: R + 'triggers/dml-triggers'
    },
    {
      id: 'ddl-trigger', cat: 'objects', order: 21, title: 'Триггер DDL', aka: ['триггер базы данных', 'запретить удаление таблиц', 'EVENTDATA', 'журнал изменений структуры'],
      short: 'Срабатывает на CREATE, ALTER и DROP в базе или на сервере',
      syntax: `CREATE TRIGGER имя ON DATABASE | ALL SERVER
FOR CREATE_TABLE, ALTER_TABLE, DROP_TABLE
AS …

DROP TRIGGER имя ON DATABASE;`,
      params: [
        ['ON DATABASE', 'события одной базы'],
        ['ON ALL SERVER', 'события всего сервера: создание баз, логинов'],
        ['FOR …', 'события или их группы: <code>DDL_TABLE_EVENTS</code>, <code>DDL_DATABASE_LEVEL_EVENTS</code>'],
        ['EVENTDATA()', 'XML с подробностями: кто, когда, какой командой']
      ],
      body: '<p>Два применения: защита от случайного <code>DROP TABLE</code> и журнал «кто менял структуру базы». Срабатывает после команды, но в той же транзакции, поэтому <code>ROLLBACK</code> её отменяет.</p>',
      examples: [
        { h: 'Запретить удаление таблиц', write: true, expectError: true,
          sql: `CREATE TRIGGER trg_NoDrop ON DATABASE FOR DROP_TABLE AS
BEGIN
    PRINT N'Удалять таблицы нельзя. Сначала отключите триггер trg_NoDrop.';
    ROLLBACK;
END;
GO
DROP TABLE ImportRaw;
GO
SELECT COUNT(*) AS StillHere FROM ImportRaw;` },
        { h: 'Журнал изменений структуры', write: true,
          setup: `CREATE TABLE dbo.DdlLog (EventType nvarchar(50), ObjectName nvarchar(128), LoginName nvarchar(128), CommandText nvarchar(max));`,
          sql: `CREATE TRIGGER trg_DdlLog ON DATABASE FOR DDL_TABLE_EVENTS AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @x xml = EVENTDATA();
    INSERT INTO dbo.DdlLog
    SELECT @x.value('(/EVENT_INSTANCE/EventType)[1]', 'nvarchar(50)'),
           @x.value('(/EVENT_INSTANCE/ObjectName)[1]', 'nvarchar(128)'),
           @x.value('(/EVENT_INSTANCE/LoginName)[1]', 'nvarchar(128)'),
           @x.value('(/EVENT_INSTANCE/TSQLCommand/CommandText)[1]', 'nvarchar(max)');
END;
GO
CREATE TABLE dbo.Test1 (Id int);
DROP TABLE dbo.Test1;

SELECT EventType, ObjectName, CommandText FROM dbo.DdlLog;` }
      ],
      tips: ['Такие триггеры не видны в списке таблицы. Они лежат в разделе «Программирование → Триггеры базы данных» и в <code>sys.triggers</code> с <code>parent_class = 0</code>.'],
      see: ['disable-trigger', 'logon-trigger', 'xml-value'], lesson: 'm23l4',
      link: R + 'triggers/ddl-triggers'
    },
    {
      id: 'logon-trigger', cat: 'objects', order: 22, title: 'Триггер LOGON', aka: ['триггер входа', 'ограничить подключения', 'запретить вход'],
      short: 'Срабатывает при подключении к серверу и может его запретить',
      syntax: `CREATE TRIGGER имя ON ALL SERVER
[WITH EXECUTE AS 'логин']
FOR LOGON
AS
BEGIN
    IF условие ROLLBACK;
END;`,
      body: '<p>Выполняется после проверки пароля, но до начала сеанса. <code>ROLLBACK</code> отклоняет вход, а <code>PRINT</code> уходит в журнал ошибок сервера: пользователь его не увидит.</p><p><b>Опасно.</b> Ошибка в таком триггере закроет вход всем, включая администраторов. Спасает выделенное административное подключение (DAC) или запуск сервера с ключом <code>-f</code>.</p>',
      examples: [
        { h: 'Не больше трёх сеансов отчётного логина', noRun: true,
          sql: `CREATE TRIGGER trg_LimitReport ON ALL SERVER
WITH EXECUTE AS 'sa'
FOR LOGON
AS
BEGIN
    IF ORIGINAL_LOGIN() = N'report_user'
       AND (SELECT COUNT(*) FROM sys.dm_exec_sessions
            WHERE is_user_process = 1 AND original_login_name = N'report_user') > 3
        ROLLBACK;
END;` },
        { h: 'Убрать', noRun: true, sql: `DROP TRIGGER trg_LimitReport ON ALL SERVER;` }
      ],
      tips: ['Держите второе открытое подключение администратора, пока проверяете триггер.', 'Ограничить число соединений и время проще средствами Resource Governor, а запретить вход — <code>DENY CONNECT SQL</code>.'],
      see: ['ddl-trigger', 'disable-trigger'], lesson: 'm23l4',
      link: R + 'triggers/logon-triggers'
    },
    {
      id: 'disable-trigger', cat: 'objects', order: 23, title: 'DISABLE и ENABLE TRIGGER', aka: ['отключить триггер', 'включить триггер', 'загрузить без триггера', 'sp_settriggerorder'],
      short: 'Временно выключает триггер, не удаляя его',
      syntax: `DISABLE TRIGGER имя | ALL ON таблица | DATABASE | ALL SERVER;
ENABLE TRIGGER имя | ALL ON таблица | DATABASE | ALL SERVER;

-- то же для таблицы
ALTER TABLE таблица DISABLE TRIGGER имя;`,
      params: [
        ['ALL', 'все триггеры этой таблицы, базы или сервера']
      ],
      body: '<p>Отключение действует для всех сеансов, а не только для вашего. Пока вы грузите данные, чужие изменения тоже пройдут мимо триггера.</p><p>Если на одну команду триггеров несколько, порядок не определён. Первый и последний можно назначить: <code>EXEC sp_settriggerorder \'имя\', \'First\', \'INSERT\'</code>.</p>',
      examples: [
        { h: 'Выключить на время загрузки', write: true,
          setup: `CREATE TABLE T (Id int);
GO
CREATE TRIGGER trg_T ON T AFTER INSERT AS PRINT N'Триггер сработал';`,
          sql: `INSERT INTO T VALUES (1);

DISABLE TRIGGER trg_T ON T;
INSERT INTO T VALUES (2);
SELECT name, is_disabled FROM sys.triggers WHERE name = 'trg_T';

ENABLE TRIGGER trg_T ON T;
INSERT INTO T VALUES (3);` },
        { h: 'Все триггеры таблицы сразу', write: true,
          setup: `CREATE TABLE T (Id int);
GO
CREATE TRIGGER trg_A ON T AFTER INSERT AS PRINT 'A';
GO
CREATE TRIGGER trg_B ON T AFTER INSERT AS PRINT 'B';`,
          sql: `DISABLE TRIGGER ALL ON T;

SELECT OBJECT_NAME(parent_id) AS TableName, name, is_disabled
FROM sys.triggers;` }
      ],
      tips: ['Перед <code>DISABLE TRIGGER</code> поставьте точку с запятой: иначе сервер может принять <code>DISABLE</code> за псевдоним в предыдущей команде.', 'Чтобы пропустить только свой сеанс, триггер может проверять <code>SESSION_CONTEXT</code>.'],
      see: ['trigger-after', 'session-context', 'disable-constraint'], lesson: 'm23l4',
      link: T + 'disable-trigger-transact-sql'
    },
    /* ---------- Общее ---------- */
    {
      id: 'drop-object', cat: 'objects', order: 24, title: 'DROP VIEW, PROCEDURE, FUNCTION, TRIGGER', aka: ['удалить процедуру', 'удалить представление', 'удалить функцию', 'удалить триггер'],
      short: 'Удаляет представление, процедуру, функцию или триггер',
      syntax: `DROP VIEW      [IF EXISTS] имя [, имя2];
DROP PROCEDURE [IF EXISTS] имя [, имя2];
DROP FUNCTION  [IF EXISTS] имя [, имя2];
DROP TRIGGER   [IF EXISTS] имя [ON DATABASE | ALL SERVER];`,
      params: [
        ['IF EXISTS', 'не выдавать ошибку, если объекта нет. С версии 2016'],
        ['ON DATABASE', 'обязательно для триггеров DDL']
      ],
      body: '<p>Данные таблиц не меняются. Вместе с объектом пропадают права, выданные на него. Объекты, которые его вызывали, останутся и сломаются при запуске.</p><p>Представление или функцию, на которых держится другой объект с <code>SCHEMABINDING</code>, удалить нельзя (ошибка 3729).</p>',
      examples: [
        { h: 'Удалить и убедиться', write: true,
          setup: `CREATE VIEW dbo.vTmp AS SELECT 1 AS a;
GO
CREATE PROCEDURE dbo.pTmp AS SELECT 1 AS a;`,
          sql: `DROP VIEW IF EXISTS dbo.vTmp;
DROP PROCEDURE IF EXISTS dbo.pTmp, dbo.pNoSuch;

SELECT COUNT(*) AS LeftObjects FROM sys.objects WHERE name IN ('vTmp', 'pTmp');` },
        { h: 'Функция удаляется, триггер базы — с ON DATABASE', write: true,
          setup: `CREATE FUNCTION dbo.f () RETURNS int AS BEGIN RETURN 1; END;
GO
CREATE TRIGGER trg_Db ON DATABASE FOR DROP_VIEW AS PRINT 'view';`,
          sql: `DROP FUNCTION dbo.f;
DROP TRIGGER trg_Db ON DATABASE;

SELECT COUNT(*) AS TriggersLeft FROM sys.triggers;` }
      ],
      tips: ['Перед удалением сохраните текст: <code>SELECT OBJECT_DEFINITION(OBJECT_ID(\'dbo.vTmp\'))</code>.'],
      see: ['if-exists', 'dependencies', 'object-source', 'create-or-alter', 'err-3729'], lesson: 'm20l1',
      link: T + 'drop-procedure-transact-sql'
    },
    {
      id: 'object-source', cat: 'objects', order: 25, title: 'Текст объекта: OBJECT_DEFINITION, sp_helptext', aka: ['текст процедуры', 'посмотреть код', 'исходный текст представления', 'sp_helptext', 'OBJECT_DEFINITION', 'sys.sql_modules', 'код процедуры', 'найти в процедурах'],
      short: 'Показывает исходный текст представления, процедуры, функции или триггера',
      syntax: `SELECT OBJECT_DEFINITION(OBJECT_ID(N'dbo.имя'));
EXEC sp_helptext N'dbo.имя';
SELECT definition FROM sys.sql_modules WHERE object_id = OBJECT_ID(N'dbo.имя');`,
      params: [
        ['OBJECT_DEFINITION', 'текст одной строкой'],
        ['sp_helptext', 'текст по строкам, не длиннее 255 символов каждая. Длинные строки режутся'],
        ['sys.sql_modules', 'все тексты базы: по ним удобно искать']
      ],
      body: '<p>Если объект создан <code>WITH ENCRYPTION</code>, вернётся <code>NULL</code>. То же, если у вас нет права <code>VIEW DEFINITION</code> или это таблица: у неё текста нет.</p>',
      examples: [
        { h: 'Где упоминается таблица', write: true,
          setup: `CREATE VIEW dbo.vActiveLoans AS SELECT LoanID, Amount FROM dbo.Loans WHERE Status = N'Активен';
GO
CREATE PROCEDURE dbo.LoanCount AS SELECT COUNT(*) AS Cnt FROM dbo.Loans;`,
          sql: `SELECT OBJECT_NAME(object_id) AS ObjectName
FROM sys.sql_modules
WHERE definition LIKE N'%Loans%';

SELECT OBJECT_DEFINITION(OBJECT_ID(N'dbo.LoanCount')) AS SourceText;` },
        { h: 'sp_helptext: построчно', write: true,
          setup: `CREATE VIEW dbo.vOverdue AS
SELECT LoanID, ClientID, DaysOverdue
FROM dbo.Loans
WHERE DaysOverdue > 0;`,
          sql: `EXEC sp_helptext N'dbo.vOverdue';` },
        { h: 'Кто и когда менял объекты', write: true,
          setup: `CREATE VIEW dbo.vA AS SELECT 1 AS a;
GO
CREATE PROCEDURE dbo.pB AS SELECT 2 AS b;`,
          sql: `SELECT name, type_desc, modify_date
FROM sys.objects
WHERE type IN ('V', 'P', 'FN', 'IF', 'TF', 'TR')
ORDER BY modify_date DESC;`,
          note: 'Дата есть, а имени автора нет: для этого нужен триггер DDL или аудит.' }
      ],
      tips: ['Не копируйте код через <code>sp_helptext</code>: длинные строки разорвутся посередине слова. В SSMS — правая кнопка, «Изменить».'],
      see: ['dependencies', 'drop-object', 'create-or-alter', 'object-id'], lesson: 'm20l1',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/object-definition-transact-sql'
    },
    {
      id: 'dependencies', cat: 'objects', order: 26, title: 'Зависимости объектов', aka: ['что сломается', 'кто использует таблицу', 'sys.sql_expression_dependencies', 'sp_depends', 'sys.dm_sql_referencing_entities'],
      short: 'Какие представления и процедуры используют таблицу, прежде чем её менять',
      syntax: `-- кто ссылается на объект
SELECT OBJECT_NAME(referencing_id), referenced_entity_name
FROM sys.sql_expression_dependencies
WHERE referenced_id = OBJECT_ID(N'dbo.имя');

SELECT * FROM sys.dm_sql_referencing_entities(N'dbo.имя', N'OBJECT');   -- кто использует его
SELECT * FROM sys.dm_sql_referenced_entities(N'dbo.имя', N'OBJECT');    -- что использует он`,
      body: '<p>Не попадают в список: динамический SQL, запросы из программ и отчётов Excel. Поэтому нулевой список ещё не значит, что таблица никому не нужна.</p><p>Старая процедура <code>sp_depends</code> даёт неполный ответ, не полагайтесь на неё.</p>',
      examples: [
        { h: 'Кто использует Clients', write: true,
          setup: `CREATE VIEW dbo.vClientCities AS SELECT ClientID, City FROM dbo.Clients;
GO
CREATE PROCEDURE dbo.CityReport AS SELECT City, COUNT(*) AS Cnt FROM dbo.vClientCities GROUP BY City;`,
          sql: `SELECT OBJECT_NAME(referencing_id) AS WhoUses, referenced_entity_name AS UsesWhat
FROM sys.sql_expression_dependencies;`,
          note: 'Процедура зависит от таблицы через представление, поэтому в списке два шага.' },
        { h: 'С уточнением до столбцов',
          setup: `CREATE VIEW dbo.vClientCities AS SELECT ClientID, City FROM dbo.Clients;
GO
CREATE PROCEDURE dbo.CityReport AS SELECT City, COUNT(*) AS Cnt FROM dbo.vClientCities GROUP BY City;`,
          sql: `SELECT referenced_entity_name, referenced_minor_name
FROM sys.dm_sql_referenced_entities(N'dbo.CityReport', N'OBJECT');` }
      ],
      tips: ['В SSMS: правая кнопка на таблице → «Просмотреть зависимости».', 'Второй способ — поиск по тексту: <code>sys.sql_modules</code> и <code>LIKE</code>. Он найдёт и упоминания внутри динамического SQL.'],
      see: ['object-source', 'schemabinding', 'sp-rename', 'drop-column'], lesson: 'm20l3',
      link: R + 'system-catalog-views/sys-sql-expression-dependencies-transact-sql'
    }
  ]);
})();
