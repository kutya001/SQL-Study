/* Справочник, раздел «Ошибки по номерам», часть 2: ошибки 1000–7999.
   Формат описан в _docs.js: в syntax — текст сообщения. Проверка: node tools/validate-docs.js errors */
(function () {
  'use strict';
  var BASE = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/errors-events/';
  // Общие поля статьи: номер, раздел, заголовок, ссылка на страницу ошибки (own) или на общий список тысячи
  function E(n, d) {
    var t = Math.floor(n / 1000) * 1000;
    d.id = 'err-' + n; d.cat = 'errors'; d.title = 'Ошибка ' + n;
    d.link = d.link || BASE + (d.own ? 'mssqlserver-' + n + '-database-engine-error' : 'database-engine-events-and-errors-' + t + '-to-' + (t + 999));
    delete d.own;
    DOCS.add(d);
  }

  E(1013, { aka: ['одинаковые имена во FROM', 'have the same exposed names'], short: 'Одна таблица стоит во FROM дважды без псевдонимов',
    syntax: 'Объекты "Employees" и "Employees" в предложении FROM имеют одинаковые представленные имена. Используйте имена корреляции, чтобы различить их.',
    examples: [
      { h: 'Сотрудник и начальник без псевдонимов', expectError: true, sql: `SELECT Employees.FullName
FROM Employees
JOIN Employees ON Employees.EmployeeID = Employees.ManagerID;` },
      { h: 'Исправлено', sql: `SELECT TOP (4) e.FullName, m.FullName AS Manager
FROM Employees e
JOIN Employees m ON m.EmployeeID = e.ManagerID
ORDER BY e.EmployeeID;` }
    ],
    tips: ['Привычка давать псевдоним каждой таблице избавляет от этой ошибки совсем.'],
    see: ['self-join', 'alias'], lesson: 'm09l4' });

  E(1033, { aka: ['ORDER BY в представлении', 'ORDER BY в подзапросе', 'ORDER BY clause is invalid in views'], short: 'ORDER BY стоит внутри представления, подзапроса или CTE',
    syntax: 'Предложение ORDER BY недопустимо в представлениях, встроенных функциях, производных таблицах, вложенных запросах и обобщенных табличных выражениях, если не указаны также TOP, OFFSET или FOR XML.',
    body: '<p>Внутри запроса порядок строк ничего не значит: таблица — это множество. Сортируйте самый внешний <code>SELECT</code>.</p><p>Обход <code>TOP (100) PERCENT … ORDER BY</code> ошибку уберёт, но порядок не обещает: сервер вправе его не соблюдать.</p>',
    examples: [
      { h: 'Сортировка внутри', expectError: true, sql: `SELECT t.City, t.Cnt
FROM (SELECT City, COUNT(*) AS Cnt FROM Clients GROUP BY City ORDER BY Cnt DESC) t;` },
      { h: 'Снаружи', sql: `SELECT t.City, t.Cnt
FROM (SELECT City, COUNT(*) AS Cnt FROM Clients GROUP BY City) t
ORDER BY t.Cnt DESC;` }
    ],
    see: ['order-by', 'top', 'cte'], lesson: 'm10l1' });

  E(1038, { aka: ['имя столбца отсутствует', 'An object or column name is missing or empty', 'SELECT INTO без имени'], short: 'У столбца нет имени — обычно в SELECT … INTO',
    syntax: 'Имя объекта или столбца пропущено или пусто. Для инструкций SELECT INTO убедитесь, что у каждого столбца есть имя.',
    body: '<p>В таблице у каждого столбца должно быть имя, а у вычисления его нет, пока вы не напишете <code>AS</code>. Та же ошибка — на пустой псевдоним <code>AS ""</code> или <code>AS []</code>.</p>',
    examples: [
      { h: 'Без имени', expectError: true, sql: `SELECT City, COUNT(*) INTO #c FROM Clients GROUP BY City;` },
      { h: 'Исправлено', sql: `SELECT City, COUNT(*) AS Clients INTO #c FROM Clients GROUP BY City;
SELECT TOP (3) * FROM #c ORDER BY Clients DESC;` }
    ],
    see: ['alias', 'err-8155'], lesson: 'm12l3' });

  E(1105, { own: 1, aka: ['файловая группа заполнена', 'Could not allocate space for object', 'нет места в базе', 'диск заполнен', 'tempdb переполнен'], short: 'В файлах базы кончилось место',
    syntax: 'Не удалось выделить место для объекта "dbo.Transactions" в базе данных "Bank", поскольку файловая группа "PRIMARY" переполнена.',
    params: [
      ['Диск', 'на нём не осталось места'],
      ['Предел файла', 'у файла задан наибольший размер или выключен автоматический рост'],
      ['Express', 'в бесплатной редакции база не может быть больше 10 ГБ (в SQL Server 2025 — 50 ГБ)'],
      ['tempdb', 'запрос с огромной сортировкой или соединением без условия']
    ],
    examples: [{ h: 'Добавить место', write: true, sql: `SELECT name, size / 128 AS SizeMB, max_size, growth FROM sys.database_files;

ALTER DATABASE Bank MODIFY FILE (NAME = Bank, MAXSIZE = UNLIMITED, FILEGROWTH = 256MB);
ALTER DATABASE Bank ADD FILE (NAME = Bank_Data2, FILENAME = 'E:\\SQLData\\Bank_Data2.ndf', SIZE = 10GB);` }],
    see: ['file-name', 'err-9002', 'err-5133'], lesson: 'm28l2' });

  E(1205, { own: 1, aka: ['взаимоблокировка', 'deadlock', 'жертва взаимоблокировки', 'deadlock victim', 'дедлок'], short: 'Два сеанса ждали друг друга, и сервер прервал ваш',
    syntax: 'Транзакция (идентификатор процесса 57) вызвала взаимоблокировку ресурсов блокировка с другим процессом и стала жертвой взаимоблокировки. Запустите транзакцию повторно.',
    body: '<p>Первый держит строку А и ждёт Б, второй держит Б и ждёт А. Сами они не разойдутся, поэтому сервер отменяет того, кого дешевле откатить. Ваша транзакция отменена целиком: программа должна подождать и повторить её.</p>',
    examples: [
      { h: 'Повторить при взаимоблокировке', write: true, sql: `DECLARE @try int = 1;
WHILE @try <= 3
BEGIN
    BEGIN TRY
        BEGIN TRAN;
        UPDATE Accounts SET Balance = Balance - 100 WHERE AccountID = 1001;
        UPDATE Accounts SET Balance = Balance + 100 WHERE AccountID = 1002;
        COMMIT;
        BREAK;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK;
        IF ERROR_NUMBER() <> 1205 OR @try = 3 THROW;
        SET @try += 1;
        WAITFOR DELAY '00:00:01';
    END CATCH
END;
SELECT @try AS Attempts;` }
    ],
    tips: ['Меняйте таблицы и строки всегда в одном порядке: сначала меньший номер счёта, потом больший.', 'Короткие транзакции и нужные индексы уменьшают число взаимоблокировок. Разобрать случай поможет <code>system_health</code> в Extended Events.'],
    see: ['err-1222', 'lock-hints', 'trancount', 'err-3960'], lesson: 'm24l4' });

  E(1222, { own: 1, aka: ['превышено время ожидания блокировки', 'Lock request time out period exceeded'], short: 'Строку или таблицу держит другая транзакция, и ваше ожидание кончилось',
    syntax: 'Истекло время ожидания запроса на блокировку.',
    body: '<p>По умолчанию сервер ждёт бесконечно. Ошибка приходит, если задан <code>SET LOCK_TIMEOUT</code> или подсказка <code>NOWAIT</code>. SSMS получает её, когда открывают список таблиц базы, а кто-то держит незавершённую транзакцию с <code>ALTER TABLE</code>.</p>',
    examples: [
      { h: 'Не ждать дольше пяти секунд', sql: `SET LOCK_TIMEOUT 5000;
SELECT @@LOCK_TIMEOUT AS WaitMs, COUNT(*) AS Cnt FROM Accounts;` },
      { h: 'Кто кого держит', sql: `SELECT session_id, blocking_session_id, wait_type, wait_time, wait_resource
FROM sys.dm_exec_requests
WHERE blocking_session_id <> 0;` }
    ],
    see: ['err-1205', 'lock-hints', 'session-settings', 'spid'], lesson: 'm24l2' });

  E(1505, { own: 1, aka: ['CREATE UNIQUE INDEX прервано', 'duplicate key was found for the object name', 'повторы мешают создать индекс'], short: 'Уникальный индекс или ключ нельзя создать: в столбце уже есть повторы',
    syntax: 'Выполнение инструкции CREATE UNIQUE INDEX прервано, так как найден повторяющийся ключ для имени объекта "dbo.Phones" и имени индекса "UX_Phones". Повторяющееся значение ключа: (0555111222).',
    body: '<p>Найдите повторы и решите, что с ними делать: удалить, исправить или сделать ключ составным. Несколько <code>NULL</code> для уникального индекса — тоже повтор. Пустые можно исключить: <code>WHERE Phone IS NOT NULL</code>.</p>',
    examples: [
      { h: 'Повтор мешает', write: true, expectError: true, setup: `CREATE TABLE Phones (ClientID int, Phone varchar(20));\nINSERT INTO Phones VALUES (1, '0555111222'), (2, '0555111222'), (3, '0700333444');`, sql: `CREATE UNIQUE INDEX UX_Phones ON Phones (Phone);` },
      { h: 'Найти повторы', sql: `SELECT LastName, FirstName, BirthDate, COUNT(*) AS Cnt
FROM Clients
GROUP BY LastName, FirstName, BirthDate
HAVING COUNT(*) > 1;`, note: 'Пусто — повторов нет, уникальный индекс создастся.' }
    ],
    see: ['err-2601', 'err-2627', 'having', 'row-number'], lesson: 'm25l2' });

  E(1701, { aka: ['слишком длинная строка таблицы', '8060 байт', 'minimum row size', 'exceeds the maximum allowable table row size'], short: 'Строка таблицы не поместится на страницу: больше 8060 байт',
    syntax: 'Не удалось создать или изменить таблицу "Forms", поскольку минимальный размер строки составил бы 10007, включая 7 байт дополнительных данных. Это значение превышает максимально допустимый размер строки таблицы, равный 8060 байт.',
    body: '<p>Причина — несколько широких <code>char(n)</code> или <code>nchar(n)</code>: они занимают место целиком. Замените на <code>varchar</code> и <code>nvarchar</code>: длинные значения сервер вынесет на другие страницы.</p>',
    examples: [
      { h: 'Два столбца по 5000', write: true, expectError: true, sql: `CREATE TABLE Forms (Part1 char(5000) NOT NULL, Part2 char(5000) NOT NULL);` },
      { h: 'Исправлено', write: true, sql: `CREATE TABLE Forms (Part1 varchar(5000) NOT NULL, Part2 varchar(5000) NOT NULL);
SELECT name, max_length FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Forms');` }
    ],
    see: ['varchar', 'varchar-max'], lesson: 'm18l2' });

  E(1767, { aka: ['внешний ключ ссылается на недопустимую таблицу', 'references invalid table'], short: 'Внешний ключ ссылается на таблицу, которой ещё нет',
    syntax: 'Внешний ключ "FK_Sales_Shops" ссылается на недопустимую таблицу "Shops".',
    body: '<p>Создавайте сначала главную таблицу, потом ту, что на неё ссылается. Если таблицы ссылаются друг на друга, вторую связь добавьте потом через <code>ALTER TABLE</code>. Следом обычно идёт ошибка 1750: «не удалось создать ограничение».</p>',
    examples: [
      { h: 'Порядок перепутан', write: true, expectError: true, sql: `CREATE TABLE Sales (SaleID int PRIMARY KEY, ShopID int CONSTRAINT FK_Sales_Shops REFERENCES Shops (ShopID));` },
      { h: 'Исправлено', write: true, sql: `CREATE TABLE Shops (ShopID int PRIMARY KEY);
CREATE TABLE Sales (SaleID int PRIMARY KEY, ShopID int CONSTRAINT FK_Sales_Shops REFERENCES Shops (ShopID));
SELECT name FROM sys.foreign_keys WHERE name = 'FK_Sales_Shops';` }
    ],
    see: ['err-1776', 'err-1778', 'err-547'], lesson: 'm19l2' });

  E(1776, { aka: ['отсутствуют первичные или потенциальные ключи', 'There are no primary or candidate keys in the referenced table'], short: 'Внешний ключ ссылается на столбец, который не является ключом',
    syntax: 'В таблице "Shops", на которую ссылается внешний ключ "FK_Sales_Shops", отсутствуют первичные или потенциальные ключи, соответствующие списку ссылочных столбцов.',
    body: '<p>Ссылаться можно только на <code>PRIMARY KEY</code>, <code>UNIQUE</code> или уникальный индекс. Если ключ составной, в ссылке нужны все его столбцы.</p>',
    examples: [
      { h: 'У Shops нет ключа', write: true, expectError: true, setup: 'CREATE TABLE Shops (ShopID int NOT NULL, Title nvarchar(50));', sql: `CREATE TABLE Sales (SaleID int PRIMARY KEY, ShopID int CONSTRAINT FK_Sales_Shops REFERENCES Shops (ShopID));` },
      { h: 'Сначала ключ', write: true, setup: 'CREATE TABLE Shops (ShopID int NOT NULL, Title nvarchar(50));', sql: `ALTER TABLE Shops ADD CONSTRAINT PK_Shops PRIMARY KEY (ShopID);
CREATE TABLE Sales (SaleID int PRIMARY KEY, ShopID int CONSTRAINT FK_Sales_Shops REFERENCES Shops (ShopID));` }
    ],
    see: ['err-1767', 'err-1778', 'err-8111'], lesson: 'm19l2' });

  E(1778, { aka: ['тип столбца внешнего ключа не совпадает', 'is not the same data type as referencing column'], short: 'Столбцы внешнего ключа имеют разный тип или длину',
    syntax: 'Тип данных столбца "Shops.ShopID" не совпадает с типом данных ссылающегося столбца "Sales.ShopID" во внешнем ключе "FK_Sales_Shops".',
    body: '<p>Тип должен совпасть полностью: <code>int</code> и <code>bigint</code>, <code>varchar(10)</code> и <code>varchar(20)</code>, <code>varchar</code> и <code>nvarchar</code> — разные.</p>',
    examples: [
      { h: 'int и bigint', write: true, expectError: true, sql: `CREATE TABLE Shops (ShopID bigint PRIMARY KEY);
CREATE TABLE Sales (SaleID int PRIMARY KEY, ShopID int CONSTRAINT FK_Sales_Shops REFERENCES Shops (ShopID));` },
      { h: 'Исправлено', write: true, sql: `CREATE TABLE Shops (ShopID int PRIMARY KEY);
CREATE TABLE Sales (SaleID int PRIMARY KEY, ShopID int CONSTRAINT FK_Sales_Shops REFERENCES Shops (ShopID));` }
    ],
    see: ['err-1776', 'type-choice'], lesson: 'm19l2' });

  E(1779, { aka: ['уже есть первичный ключ', 'already has a primary key defined on it'], short: 'В таблице уже есть первичный ключ, второй создать нельзя',
    syntax: 'Таблица "Clients" уже имеет определенный для нее первичный ключ.',
    body: '<p>Первичный ключ один, но он может состоять из нескольких столбцов. Чтобы запретить повторы ещё в каком-то столбце, добавьте <code>UNIQUE</code>.</p>',
    examples: [
      { h: 'Второй ключ', write: true, expectError: true, sql: `ALTER TABLE Accounts ADD CONSTRAINT PK_Number PRIMARY KEY (AccountNumber);` },
      { h: 'UNIQUE вместо него', write: true, sql: `ALTER TABLE Accounts ADD CONSTRAINT UQ_Number UNIQUE (AccountNumber);
SELECT name, type_desc FROM sys.key_constraints WHERE parent_object_id = OBJECT_ID('dbo.Accounts');` }
    ],
    see: ['err-1902', 'err-8111'], lesson: 'm19l1' });

  E(1785, { own: 1, aka: ['циклы или множественные каскадные пути', 'may cause cycles or multiple cascade paths', 'ON DELETE CASCADE'], short: 'Каскадное удаление пришло бы к одной таблице двумя путями',
    syntax: 'Введение ограничения внешнего ключа (FOREIGN KEY) "FK_Units_Parent" для таблицы "Units" может привести к появлению циклов или множественных каскадных путей. Укажите ON DELETE NO ACTION или ON UPDATE NO ACTION либо измените другие ограничения внешнего ключа (FOREIGN KEY).',
    body: '<p>SQL Server не разбирается, какой путь правильный, и запрещает оба. Оставьте <code>CASCADE</code> на одном пути, а на другом — <code>NO ACTION</code>, и удаляйте эти строки сами: в процедуре или триггером <code>INSTEAD OF DELETE</code>.</p>',
    examples: [
      { h: 'Таблица ссылается сама на себя', write: true, expectError: true, sql: `CREATE TABLE Units (
    UnitID int PRIMARY KEY,
    ParentID int NULL CONSTRAINT FK_Units_Parent REFERENCES Units (UnitID) ON DELETE CASCADE
);` },
      { h: 'Два пути к одной таблице', write: true, expectError: true, sql: `CREATE TABLE Transfers (
    TransferID int PRIMARY KEY,
    FromAccount int REFERENCES Accounts (AccountID) ON DELETE CASCADE,
    ToAccount   int REFERENCES Accounts (AccountID) ON DELETE CASCADE    -- второй путь: ошибка 1785
);` },
      { h: 'Исправлено', write: true, sql: `CREATE TABLE Transfers (
    TransferID int PRIMARY KEY,
    FromAccount int REFERENCES Accounts (AccountID),
    ToAccount   int REFERENCES Accounts (AccountID)
);
SELECT COUNT(*) AS Links FROM sys.foreign_keys WHERE parent_object_id = OBJECT_ID('dbo.Transfers');` }
    ],
    see: ['err-547', 'err-1767'], lesson: 'm19l2' });

  E(1801, { aka: ['база уже существует', 'Database already exists'], short: 'База с таким именем уже есть',
    syntax: 'База данных "Bank" уже существует. Выберите другое имя базы данных.',
    examples: [{ h: 'Создать, только если нет', write: true, sql: `IF DB_ID('BankTest') IS NULL
    CREATE DATABASE BankTest;` }],
    tips: ['При восстановлении копии под существующим именем приходит другая ошибка — 3154.'],
    see: ['db-name', 'err-3154', 'err-2714'], lesson: 'm28l2' });

  E(1902, { aka: ['второй кластеризованный индекс', 'Cannot create more than one clustered index'], short: 'Кластеризованный индекс уже есть, второй создать нельзя',
    syntax: 'Невозможно создать больше одного кластеризованного индекса на таблице "Clients". Удалите существующий кластеризованный индекс "PK_Clients" перед созданием нового.',
    body: '<p>Кластеризованный индекс — это сама таблица, разложенная по ключу. Разложить её двумя способами сразу нельзя. Обычно его уже занял первичный ключ.</p>',
    examples: [
      { h: 'Место занято', write: true, expectError: true, sql: `CREATE CLUSTERED INDEX IX_Clients_City ON Clients (City);` },
      { h: 'Обычный индекс', write: true, sql: `CREATE NONCLUSTERED INDEX IX_Clients_City ON Clients (City) INCLUDE (LastName, FirstName);
SELECT name, type_desc FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Clients');` }
    ],
    see: ['indexproperty', 'err-1913', 'err-1779'], lesson: 'm25l1' });

  E(1913, { aka: ['индекс уже существует', 'an index or statistics with name already exists'], short: 'Индекс с таким именем на этой таблице уже есть',
    syntax: 'Операция не удалась, так как для таблицы "Clients" уже существует индекс или статистика с именем "IX_Clients_City".',
    examples: [
      { h: 'Сценарий запустили второй раз', write: true, expectError: true, setup: 'CREATE INDEX IX_Clients_City ON Clients (City);', sql: `CREATE INDEX IX_Clients_City ON Clients (City, LastName);` },
      { h: 'Заменить старый', write: true, setup: 'CREATE INDEX IX_Clients_City ON Clients (City);', sql: `CREATE INDEX IX_Clients_City ON Clients (City, LastName) WITH (DROP_EXISTING = ON);
SELECT name FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Clients');` },
      { h: 'Создать, если нет', write: true, sql: `IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Clients_City' AND object_id = OBJECT_ID('dbo.Clients'))
    CREATE INDEX IX_Clients_City ON Clients (City);` }
    ],
    tips: ['Имя индекса должно быть уникальным внутри таблицы, а не всей базы. Удобная схема имён: <code>IX_Таблица_Столбцы</code>.'],
    see: ['err-1902', 'err-2714'], lesson: 'm25l2' });

  E(1934, { aka: ['неправильные настройки SET', 'following SET options have incorrect settings', 'QUOTED_IDENTIFIER', 'ARITHABORT'], short: 'Для этой таблицы нужны другие настройки сеанса',
    syntax: 'INSERT не удалось выполнить, так как следующие параметры SET имеют неверные настройки: "QUOTED_IDENTIFIER".',
    body: '<p>Таблицы с отфильтрованным индексом, индексированным представлением, индексом на вычисляемом столбце или XML-индексом требуют <code>QUOTED_IDENTIFIER</code>, <code>ANSI_NULLS</code>, <code>ANSI_PADDING</code>, <code>ANSI_WARNINGS</code>, <code>ARITHABORT</code> и <code>CONCAT_NULL_YIELDS_NULL</code> включёнными, а <code>NUMERIC_ROUNDABORT</code> — выключенным.</p><p>SSMS включает всё сама. Ошибка приходит из заданий SQL Server Agent, <code>sqlcmd</code> и старых процедур: <code>QUOTED_IDENTIFIER</code> и <code>ANSI_NULLS</code> запоминаются в процедуре при её создании.</p>',
    examples: [{ h: 'Пересоздать процедуру с верными настройками', write: true, sql: `SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO
CREATE OR ALTER PROCEDURE dbo.LoadPrices AS
SELECT N'Цены загружены' AS Result;
GO

-- какие процедуры созданы со старыми настройками
SELECT OBJECT_NAME(object_id) AS ProcName
FROM sys.sql_modules
WHERE uses_quoted_identifier = 0 OR uses_ansi_nulls = 0;` }],
    see: ['session-settings'], lesson: 'm25l2' });

  E(2601, { aka: ['повторяющаяся строка ключа', 'Cannot insert duplicate key row in object with unique index', 'дубликат'], short: 'Значение уже есть в столбце с уникальным индексом',
    syntax: 'Не удается вставить повторяющуюся строку ключа в объект "dbo.Branches" с уникальным индексом "UX_Branches_Name". Повторяющееся значение ключа: (Ошский филиал).',
    body: '<p>То же самое, что 2627, только повтор запретил уникальный индекс, а не ограничение. В тексте указано значение, которое уже есть.</p>',
    examples: [
      { h: 'Такое название уже есть', write: true, expectError: true, setup: 'CREATE UNIQUE INDEX UX_Branches_Name ON Branches (BranchName);', sql: `INSERT INTO Branches (BranchID, BranchName, City, Address, OpenDate)
VALUES (9, N'Ошский филиал', N'Ош', N'ул. Масалиева, 1', '20261001');` },
      { h: 'Добавить, только если нет', write: true, setup: 'CREATE UNIQUE INDEX UX_Branches_Name ON Branches (BranchName);', sql: `INSERT INTO Branches (BranchID, BranchName, City, Address, OpenDate)
SELECT 9, N'Ошский филиал', N'Ош', N'ул. Масалиева, 1', '20261001'
WHERE NOT EXISTS (SELECT 1 FROM Branches WHERE BranchName = N'Ошский филиал');
SELECT @@ROWCOUNT AS Added;` }
    ],
    see: ['err-2627', 'err-1505', 'exists'], lesson: 'm19l1' });

  E(2627, { aka: ['нарушение PRIMARY KEY', 'Violation of PRIMARY KEY constraint', 'дубликат ключа', 'UNIQUE KEY', 'duplicate key'], short: 'Строка с таким ключом уже есть',
    syntax: 'Нарушение ограничения PRIMARY KEY "PK_Branches". Не удается вставить повторяющийся ключ в объект "dbo.Branches". Повторяющееся значение ключа: (1).',
    params: [
      ['Загрузку запустили дважды', 'строки уже в таблице'],
      ['Повтор в самом файле', 'проверьте источник через <code>GROUP BY … HAVING COUNT(*) &gt; 1</code>'],
      ['Номер взяли как MAX + 1', 'двое сделали это одновременно. Используйте <code>IDENTITY</code> или <code>SEQUENCE</code>']
    ],
    body: '<p>Отменяется вся команда: если из тысячи строк повторилась одна, не добавится ни одной.</p>',
    examples: [
      { h: 'Номер занят', write: true, expectError: true, sql: `INSERT INTO Branches (BranchID, BranchName, City, Address, OpenDate)
VALUES (1, N'Филиал «Юг»', N'Ош', N'ул. Масалиева, 1', '20261001');` },
      { h: 'Загрузить только новые', write: true, setup: `CREATE TABLE NewBranches (BranchID int, BranchName nvarchar(100), City nvarchar(50), Address nvarchar(200), OpenDate date);\nINSERT INTO NewBranches VALUES (8, N'Таласский филиал', N'Талас', N'-', '20181001'), (9, N'Филиал «Юг»', N'Ош', N'-', '20261001');`, sql: `INSERT INTO Branches (BranchID, BranchName, City, Address, OpenDate)
SELECT n.BranchID, n.BranchName, n.City, n.Address, n.OpenDate
FROM NewBranches n
WHERE NOT EXISTS (SELECT 1 FROM Branches b WHERE b.BranchID = n.BranchID);
SELECT @@ROWCOUNT AS Added;` }
    ],
    see: ['err-2601', 'err-547', 'exists'], lesson: 'm19l1' });

  E(2628, { aka: ['данные могут быть усечены', 'String or binary data would be truncated in table', 'текст не помещается', '8152'], short: 'Текст длиннее, чем разрешает столбец',
    syntax: 'Символьные или двоичные данные могут быть усечены в таблице "Bank.dbo.Clients", столбце "Phone". Усеченное значение: "+996 555 12 34 56 (р".',
    body: '<p>В тексте есть таблица, столбец и начало значения. До SQL Server 2019 приходила ошибка 8152 без подробностей. Увеличьте столбец или обрежьте значение сами — но осознанно, а не молча.</p>',
    examples: [
      { h: 'Не помещается', write: true, expectError: true, sql: `UPDATE Clients SET Phone = '+996 555 12 34 56 (рабочий)' WHERE ClientID = 1;` },
      { h: 'Увеличить столбец', write: true, sql: `ALTER TABLE Clients ALTER COLUMN Phone varchar(50) NULL;
UPDATE Clients SET Phone = '+996 555 12 34 56 (рабочий)' WHERE ClientID = 1;
SELECT Phone FROM Clients WHERE ClientID = 1;` },
      { h: 'Найти слишком длинные до загрузки', sql: `SELECT RowID, LEN(RawPhone) AS Chars, RawPhone FROM ImportRaw WHERE LEN(RawPhone) > 15;` }
    ],
    see: ['varchar', 'len', 'err-8152'], lesson: 'm16l1' });

  E(2705, { aka: ['имена столбцов должны быть уникальными', 'Column names in each table must be unique'], short: 'В таблице два столбца с одним именем',
    syntax: 'Имена столбцов в каждой таблице должны быть уникальными. Имя столбца "Email" в таблице "Clients" указано более одного раза.',
    params: [
      ['ALTER TABLE … ADD', 'столбец уже есть: сценарий запустили второй раз'],
      ['SELECT * INTO', 'в соединённых таблицах есть одинаковые имена']
    ],
    examples: [
      { h: 'Столбец уже есть', write: true, expectError: true, sql: `ALTER TABLE Clients ADD Email varchar(200) NULL;` },
      { h: 'Одинаковые имена в SELECT INTO', expectError: true, sql: `SELECT * INTO #t FROM Clients c JOIN Accounts a ON a.ClientID = c.ClientID;` },
      { h: 'Добавить, если нет', write: true, sql: `IF COL_LENGTH('dbo.Clients', 'Notes') IS NULL
    ALTER TABLE Clients ADD Notes nvarchar(200) NULL;` }
    ],
    see: ['columnproperty', 'err-8156', 'err-264'], lesson: 'm18l3' });

  E(2714, { aka: ['объект уже существует', 'There is already an object named', 'таблица уже есть'], short: 'Таблица, процедура или ограничение с таким именем уже есть',
    syntax: 'В базе данных уже существует объект с именем "Clients".',
    body: '<p>Имена таблиц, представлений, процедур и ограничений живут в одной схеме вместе: <code>FK_Main</code> в двух таблицах — тоже повтор. Для процедур и представлений пишите <code>CREATE OR ALTER</code>, для временных таблиц — <code>DROP TABLE IF EXISTS #t</code> в начале.</p>',
    examples: [
      { h: 'Уже есть', write: true, expectError: true, sql: `CREATE TABLE Clients (ClientID int);` },
      { h: 'Сценарий, который можно запускать много раз', write: true, sql: `DROP TABLE IF EXISTS #t;
SELECT City INTO #t FROM Branches;

DROP TABLE IF EXISTS #t;
SELECT City INTO #t FROM Clients;
SELECT COUNT(*) AS Cnt FROM #t;` }
    ],
    see: ['object-id', 'err-3701', 'err-1913'], lesson: 'm18l1' });

  E(2715, { aka: ['не удалось найти тип данных', 'Cannot find data type'], short: 'Опечатка в типе данных или тип из другой базы',
    syntax: 'Столбец, параметр или переменная #1: не удалось найти тип данных strng.',
    params: [
      ['Из MySQL, PostgreSQL', '<code>boolean</code> → <code>bit</code>, <code>text</code> → <code>nvarchar(max)</code>, <code>serial</code> → <code>int IDENTITY</code>, <code>number</code> → <code>decimal</code>'],
      ['Свой тип', 'создан в другой схеме или другой базе']
    ],
    examples: [
      { h: 'Нет такого типа', write: true, expectError: true, sql: `CREATE TABLE Flags (IsActive boolean);` },
      { h: 'Исправлено', write: true, sql: `CREATE TABLE Flags (IsActive bit NOT NULL);` }
    ],
    see: ['type-choice', 'bit'], lesson: 'm18l2' });

  E(2812, { aka: ['не удалось найти хранимую процедуру', 'Could not find stored procedure'], short: 'Процедуры с таким именем нет в этой базе',
    syntax: 'Не удалось найти хранимую процедуру "ClientInfo".',
    params: [
      ['Не та база', 'проверьте <code>SELECT DB_NAME()</code> или пишите <code>Bank.dbo.ClientInfo</code>'],
      ['Опечатка в команде', 'первое слово пакета сервер считает именем процедуры: <code>SELEC</code>, <code>UPDTE</code>'],
      ['EXEC @sql', 'забыли скобки: <code>EXEC (@sql)</code>'],
      ['Нет прав', 'процедуру, которую вам нельзя видеть, сервер тоже «не находит»']
    ],
    examples: [
      { h: 'Нет такой', expectError: true, sql: `EXEC dbo.ClientInfo @ClientID = 15;` },
      { h: 'Поискать похожую', sql: `SELECT SCHEMA_NAME(schema_id) AS SchemaName, name FROM sys.procedures WHERE name LIKE '%Client%';` }
    ],
    see: ['err-203', 'object-id', 'err-229'], lesson: 'm22l1' });

  E(3013, { own: 1, aka: ['BACKUP DATABASE прервано', 'RESTORE прервано', 'is terminating abnormally'], short: 'Копирование или восстановление прервано; причина — в сообщении перед этим',
    syntax: 'BACKUP DATABASE прервано с ошибкой.',
    body: '<p>Сама по себе ничего не объясняет. Смотрите предыдущую строку: 3201 — не открылся файл, 3241 — файл испорчен или из новой версии, 3154 — копия другой базы, 4214 — не было полной копии.</p>',
    examples: [{ h: 'Журнал ошибок сервера', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'D:\\Backup\\Bank.bak';`, sql: `EXEC sp_readerrorlog 0, 1, N'BACKUP';` }],
    see: ['err-3201', 'err-3241', 'err-3154', 'err-4214'], lesson: 'm30l2' });

  E(3154, { aka: ['копия другой базы данных', 'The backup set holds a backup of a database other than the existing'], short: 'Копию пытаются восстановить поверх другой базы',
    syntax: 'Резервный набор данных содержит резервную копию базы данных, отличной от существующей базы данных "BankTest".',
    body: '<p>Защита от случайной перезаписи: в файле копия базы Bank, а на сервере уже есть BankTest, созданная отдельно. Если перезаписать действительно нужно, добавьте <code>REPLACE</code>. Прежнее содержимое BankTest исчезнет.</p>',
    examples: [{ h: 'Восстановить копию рабочей базы в тестовую', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'D:\\Backup\\Bank.bak';`, sql: `RESTORE FILELISTONLY FROM DISK = 'D:\\Backup\\Bank.bak';    -- узнать имена файлов

RESTORE DATABASE BankTest
FROM DISK = 'D:\\Backup\\Bank.bak'
WITH REPLACE,
     MOVE 'Bank' TO 'D:\\SQLData\\BankTest.mdf',
     MOVE 'Bank_log' TO 'D:\\SQLData\\BankTest.ldf';` }],
    tips: ['Проще не создавать BankTest заранее: <code>RESTORE</code> создаст базу сам.'],
    see: ['err-3013', 'err-1801', 'err-3702'], lesson: 'm30l2' });

  E(3201, { own: 1, aka: ['не удаётся открыть устройство резервного копирования', 'Cannot open backup device', 'operating system error 5', 'Access is denied'], short: 'Сервер не может открыть файл копии: нет папки или прав',
    syntax: 'Не удалось открыть устройство резервного копирования "D:\\Backup\\Bank.bak". Ошибка операционной системы 5(Отказано в доступе.).',
    params: [
      ['ошибка 5', 'у учётной записи службы SQL Server нет прав на папку'],
      ['ошибка 3', 'папки нет'],
      ['ошибка 2', 'файла нет'],
      ['ошибка 53, 1326', 'сетевая папка недоступна или не принимает вход']
    ],
    body: '<p>Файл открывает служба SQL Server, а не вы. Поэтому путь считается от сервера, а <code>D:\\</code> — это диск сервера, а не вашего компьютера. Права нужны учётной записи службы.</p>',
    examples: [{ h: 'Кто пишет файл и куда', write: true, sql: `SELECT servicename, service_account FROM sys.dm_server_services;

BACKUP DATABASE Bank TO DISK = '\\\\NAS\\sqlbackup\\Bank.bak' WITH CHECKSUM, COMPRESSION;` }],
    see: ['err-3013', 'err-3241', 'err-5133'], lesson: 'm30l1' });

  E(3241, { aka: ['семейство носителей сформировано неправильно', 'The media family on device is incorrectly formed'], short: 'Файл копии не читается: повреждён, не докачан или сделан новой версией',
    syntax: 'Семейство носителей на устройстве "D:\\Backup\\Bank.bak" сформировано неправильно. SQL Server не может обработать это семейство носителей.',
    params: [
      ['Версия', 'копию с нового сервера старый не прочитает: с 2022 на 2019 перенести так нельзя'],
      ['Файл', 'скопирован не полностью или испорчен'],
      ['Не тот файл', 'это <code>.mdf</code>, архив или файл другой программы']
    ],
    examples: [{ h: 'Проверить файл', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'D:\\Backup\\Bank.bak';`, sql: `SELECT @@VERSION;

RESTORE HEADERONLY FROM DISK = 'D:\\Backup\\Bank.bak';     -- SoftwareVersionMajor: 16 — это 2022
RESTORE VERIFYONLY FROM DISK = 'D:\\Backup\\Bank.bak';` }],
    tips: ['На более старую версию базу переносят сценарием создания таблиц и выгрузкой данных (bcp, мастер импорта).'],
    see: ['err-3013', 'err-3154', 'serverproperty'], lesson: 'm30l2' });

  E(3609, { aka: ['транзакция завершилась в триггере', 'The transaction ended in the trigger'], short: 'Триггер сделал ROLLBACK, и весь пакет прерван',
    syntax: 'Транзакция завершилась в триггере. Выполнение пакета прервано.',
    body: '<p>Так триггер запрещает изменение. Понятную причину он должен сообщить сам: сначала <code>ROLLBACK</code>, потом <code>THROW</code> со своим текстом.</p>',
    examples: [
      { h: 'Триггер запретил', write: true, expectError: true, setup: `CREATE TRIGGER trg_NoDelete ON Branches AFTER DELETE AS
ROLLBACK;`, sql: `DELETE FROM Branches WHERE BranchID = 99;`, note: 'Триггер сработал, даже хотя подходящих строк не было: он запускается один раз на команду.' }
    ],
    see: ['trigger-functions', 'trancount'], lesson: 'm23l3' });

  E(3701, { aka: ['не удаётся удалить таблицу', 'Cannot drop the table because it does not exist or you do not have permission'], short: 'Удаляют объект, которого нет или на который нет прав',
    syntax: 'Не удалось удалить таблицу "Phones", так как она не существует или отсутствует разрешение.',
    examples: [
      { h: 'Нет такой таблицы', write: true, expectError: true, sql: 'DROP TABLE Phones;' },
      { h: 'Без ошибки', write: true, sql: 'DROP TABLE IF EXISTS Phones;' }
    ],
    tips: ['<code>IF EXISTS</code> работает с SQL Server 2016. Раньше: <code>IF OBJECT_ID(\'dbo.Phones\') IS NOT NULL DROP TABLE dbo.Phones;</code>.'],
    see: ['object-id', 'err-2714', 'err-3726'], lesson: 'm18l1' });

  E(3702, { aka: ['база данных используется', 'Cannot drop database because it is currently in use', 'не удаляется база', 'монопольный доступ'], short: 'Базу нельзя удалить: в ней кто-то работает',
    syntax: 'Не удалось удалить базу данных "BankTest", так как она используется в данный момент.',
    body: '<p>Часто это ваше собственное окно SSMS. Перейдите в <code>master</code> и отключите остальных. При восстановлении поверх базы та же причина даёт ошибку 3101.</p>',
    examples: [{ h: 'Отключить всех и удалить', write: true, setup: `CREATE DATABASE BankTest;`, sql: `USE master;
ALTER DATABASE BankTest SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
DROP DATABASE BankTest;` }],
    tips: ['<code>ROLLBACK IMMEDIATE</code> отменит чужие незавершённые транзакции. На рабочей базе сначала предупредите людей.'],
    see: ['err-3154', 'spid'], lesson: 'm28l2' });

  E(3726, { aka: ['на таблицу ссылается FOREIGN KEY', 'Could not drop object because it is referenced by a FOREIGN KEY constraint'], short: 'Таблицу нельзя удалить: на неё ссылаются другие',
    syntax: 'Не удалось удалить объект "Clients", так как на него ссылается ограничение FOREIGN KEY.',
    examples: [
      { h: 'Есть ссылки', write: true, expectError: true, sql: 'DROP TABLE LoanProducts;' },
      { h: 'Кто ссылается', sql: `SELECT name, OBJECT_NAME(parent_object_id) AS FromTable
FROM sys.foreign_keys
WHERE referenced_object_id = OBJECT_ID('dbo.LoanProducts');` },
      { h: 'Сначала убрать связь', write: true, sql: `ALTER TABLE Loans DROP CONSTRAINT FK_Loans_LoanProducts;
DROP TABLE LoanProducts;` }
    ],
    see: ['err-4712', 'err-547', 'err-5074'], lesson: 'm19l2' });

  E(3728, { aka: ['не является ограничением', 'is not a constraint'], short: 'Ограничения с таким именем в этой таблице нет',
    syntax: '"DF_Clients_City" не является ограничением.',
    body: '<p>Имя, которое не дали сами, сервер придумал: <code>DF__Clients__City__3B75D760</code>. На другом сервере оно будет другим. Поэтому называйте ограничения сами.</p>',
    examples: [
      { h: 'Имя не то', write: true, expectError: true, sql: 'ALTER TABLE Clients DROP CONSTRAINT Email;' },
      { h: 'Какие ограничения есть', sql: `SELECT name, type_desc, OBJECT_NAME(parent_object_id) AS TableName
FROM sys.objects
WHERE type IN ('PK', 'UQ', 'F', 'C', 'D') AND parent_object_id = OBJECT_ID('dbo.Loans');` }
    ],
    see: ['err-5074', 'err-3726'], lesson: 'm19l3' });

  E(3729, { aka: ['не удаётся удалить схему', 'because it is being referenced by object', 'SCHEMABINDING'], short: 'Объект нельзя удалить: от него зависит другой',
    syntax: 'Не удалось выполнить DROP SCHEMA для "reports", так как на него ссылается объект "Monthly".',
    params: [
      ['Схема', 'в ней ещё есть таблицы или процедуры'],
      ['Таблица или функция', 'на неё смотрит представление с <code>SCHEMABINDING</code>'],
      ['Тип', 'используется в таблице или процедуре']
    ],
    examples: [
      { h: 'Схема не пуста', write: true, expectError: true, setup: 'CREATE SCHEMA reports;\nGO\nCREATE TABLE reports.Monthly (M date);', sql: 'DROP SCHEMA reports;' },
      { h: 'Сначала освободить', write: true, setup: 'CREATE SCHEMA reports;\nGO\nCREATE TABLE reports.Monthly (M date);', sql: `ALTER SCHEMA dbo TRANSFER reports.Monthly;
DROP SCHEMA reports;` }
    ],
    see: ['err-3726', 'err-15138', 'schema-name'], lesson: 'm20l3' });

  E(3902, { aka: ['COMMIT без BEGIN TRANSACTION', 'COMMIT TRANSACTION request has no corresponding BEGIN TRANSACTION'], short: 'COMMIT есть, а открытой транзакции нет',
    syntax: 'Запрос COMMIT TRANSACTION не имеет соответствующей инструкции BEGIN TRANSACTION.',
    body: '<p>Либо забыли <code>BEGIN TRAN</code>, либо транзакцию уже закрыли: сработал <code>ROLLBACK</code>, ошибка с <code>XACT_ABORT ON</code> или второй раз выполнили <code>COMMIT</code>.</p>',
    examples: [
      { h: 'Два COMMIT', write: true, expectError: true, sql: `BEGIN TRAN;
UPDATE Loans SET DaysOverdue = 0 WHERE LoanID = 7001;
COMMIT;
COMMIT;` },
      { h: 'Проверить перед COMMIT', write: true, sql: `BEGIN TRAN;
UPDATE Loans SET DaysOverdue = 0 WHERE LoanID = 7001;
IF @@TRANCOUNT > 0 COMMIT;
SELECT @@TRANCOUNT AS OpenTran;` }
    ],
    see: ['trancount', 'err-3903', 'err-266'], lesson: 'm24l1' });

  E(3903, { aka: ['ROLLBACK без BEGIN TRANSACTION', 'ROLLBACK TRANSACTION request has no corresponding BEGIN TRANSACTION'], short: 'ROLLBACK есть, а отменять нечего',
    syntax: 'Запрос ROLLBACK TRANSACTION не имеет соответствующей инструкции BEGIN TRANSACTION.',
    body: '<p>Без <code>BEGIN TRAN</code> каждая команда сохраняется сразу. Если вы выполнили <code>UPDATE</code>, а потом решили написать <code>ROLLBACK</code>, вернуть ничего нельзя.</p>',
    examples: [
      { h: 'Поздно', write: true, expectError: true, sql: `UPDATE Loans SET DaysOverdue = 0 WHERE Status = N'Просрочен';
ROLLBACK;` },
      { h: 'Как надо было', write: true, sql: `BEGIN TRAN;
UPDATE Loans SET DaysOverdue = 0 WHERE Status = N'Просрочен';
SELECT @@ROWCOUNT AS Changed;
ROLLBACK;
SELECT COUNT(*) AS StillOverdue FROM Loans WHERE DaysOverdue > 0;` }
    ],
    tips: ['В <code>CATCH</code> пишите <code>IF @@TRANCOUNT &gt; 0 ROLLBACK;</code>.'],
    see: ['trancount', 'err-3902'], lesson: 'm24l1' });

  E(3930, { aka: ['транзакция не может быть зафиксирована', 'The current transaction cannot be committed', 'uncommittable transaction', 'doomed'], short: 'После ошибки транзакция испорчена: остался только ROLLBACK',
    syntax: 'Текущая транзакция не может быть зафиксирована и не поддерживает операции, вносящие записи в журнал. Выполните откат транзакции.',
    body: '<p>Так бывает в блоке <code>CATCH</code>, если включён <code>XACT_ABORT ON</code> или ошибка была серьёзной. Сначала <code>ROLLBACK</code>, и только потом запись в журнал ошибок: иначе и она не пройдёт.</p>',
    examples: [
      { h: 'Запись в журнал до ROLLBACK', write: true, expectError: true, setup: 'CREATE TABLE ErrorLog (Msg nvarchar(4000));', sql: `SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRAN;
    UPDATE Loans SET EmployeeID = 999 WHERE LoanID = 7001;
    COMMIT;
END TRY
BEGIN CATCH
    INSERT INTO ErrorLog VALUES (ERROR_MESSAGE());
    ROLLBACK;
END CATCH` },
      { h: 'Исправлено', write: true, setup: 'CREATE TABLE ErrorLog (Msg nvarchar(4000));', sql: `SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRAN;
    UPDATE Loans SET EmployeeID = 999 WHERE LoanID = 7001;
    COMMIT;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK;
    INSERT INTO ErrorLog VALUES (ERROR_MESSAGE());
END CATCH
SELECT COUNT(*) AS Logged FROM ErrorLog;` }
    ],
    see: ['trancount', 'error-functions', 'err-3902'], lesson: 'm21l2' });

  E(3960, { aka: ['конфликт обновлений SNAPSHOT', 'Snapshot isolation transaction aborted due to update conflict'], short: 'Пока вы работали со снимком данных, эту строку изменил другой',
    syntax: 'Транзакция изоляции моментального снимка прервана из-за конфликта обновления. Нельзя использовать изоляцию моментального снимка для доступа к таблице "dbo.Accounts" …',
    body: '<p>На уровне <code>SNAPSHOT</code> вы видите данные на момент начала транзакции. Если строку за это время изменили и сохранили, ваше изменение затёрло бы чужое, и сервер отменяет вашу транзакцию. Лечится повтором, как и взаимоблокировка.</p>',
    examples: [{ h: 'Как возникает', noRun: true, sql: `-- окно 1
SET TRANSACTION ISOLATION LEVEL SNAPSHOT;
BEGIN TRAN;
SELECT Balance FROM Accounts WHERE AccountID = 1001;

-- окно 2: UPDATE Accounts SET Balance = Balance - 500 WHERE AccountID = 1001;

-- окно 1
UPDATE Accounts SET Balance = Balance + 100 WHERE AccountID = 1001;    -- ошибка 3960` }],
    tips: ['Собираетесь менять прочитанное — читайте с <code>WITH (UPDLOCK)</code>.'],
    see: ['err-1205', 'lock-hints'], lesson: 'm24l3' });

  E(4060, { aka: ['не удаётся открыть базу данных', 'Cannot open database requested by the login'], short: 'Вход правильный, но база, указанная при подключении, не открывается',
    syntax: 'Не удалось открыть базу данных "Bank", запрашиваемую именем для входа. Не удалось выполнить вход.',
    params: [
      ['Имя', 'в строке подключения опечатка или базу переименовали'],
      ['Доступ', 'логину не создали пользователя в этой базе'],
      ['Состояние', 'база отключена (<code>OFFLINE</code>), восстанавливается или занята в режиме <code>SINGLE_USER</code>']
    ],
    body: '<p>Рядом идёт 18456 с состоянием 38. Попробуйте подключиться к <code>master</code> и посмотреть на базу оттуда. Если недоступна ваша база по умолчанию, придёт ошибка 4064.</p>',
    examples: [{ h: 'Что с базой', write: true, setup: `CREATE LOGIN [BANK\\aigul] FROM WINDOWS;`, sql: `SELECT name, state_desc, user_access_desc FROM sys.databases;

-- сменить базу по умолчанию у логина
ALTER LOGIN [BANK\\aigul] WITH DEFAULT_DATABASE = master;` }],
    see: ['err-18456', 'err-916', 'err-911'], lesson: 'm29l1' });

  E(4104, { own: 1, aka: ['не удалось привязать составной идентификатор', 'The multi-part identifier could not be bound'], short: 'Псевдоним или таблица перед точкой в этом запросе неизвестны',
    syntax: 'Не удалось привязать составной идентификатор "Clients.City".',
    params: [
      ['Есть псевдоним', 'написали <code>FROM Clients c</code>, а потом <code>Clients.City</code>: прежнее имя больше не действует'],
      ['Опечатка', 'в псевдониме или таблицы нет во <code>FROM</code>'],
      ['Порядок JOIN', 'в <code>ON</code> упомянута таблица, которая присоединяется позже']
    ],
    examples: [
      { h: 'Имя вместо псевдонима', expectError: true, sql: `SELECT Clients.LastName, a.Balance
FROM Clients c
JOIN Accounts a ON a.ClientID = c.ClientID;` },
      { h: 'Исправлено', sql: `SELECT TOP (3) c.LastName, a.Balance
FROM Clients c
JOIN Accounts a ON a.ClientID = c.ClientID
ORDER BY a.AccountID;` }
    ],
    see: ['alias', 'join', 'err-207', 'err-209'], lesson: 'm09l1' });

  E(4108, { aka: ['оконная функция в WHERE', 'Windowed functions can only appear in the SELECT or ORDER BY clauses', 'ROW_NUMBER в WHERE'], short: 'ROW_NUMBER или другое окно стоит в WHERE, GROUP BY или HAVING',
    syntax: 'Оконные функции могут использоваться только в предложениях SELECT или ORDER BY.',
    body: '<p>Окна считаются после <code>WHERE</code>. Посчитайте номер в CTE, а отберите снаружи.</p>',
    examples: [
      { h: 'Нельзя', expectError: true, sql: `SELECT FullName, BranchID, Salary
FROM Employees
WHERE ROW_NUMBER() OVER (PARTITION BY BranchID ORDER BY Salary DESC) = 1;` },
      { h: 'Через CTE', sql: `WITH r AS (
    SELECT FullName, BranchID, Salary,
        ROW_NUMBER() OVER (PARTITION BY BranchID ORDER BY Salary DESC) AS rn
    FROM Employees
)
SELECT BranchID, FullName, Salary FROM r WHERE rn = 1 ORDER BY BranchID;` }
    ],
    see: ['over', 'row-number', 'select-order', 'cte'], lesson: 'm13l2' });

  E(4121, { aka: ['не найдена пользовательская функция', 'Cannot find either column or the user-defined function or aggregate'], short: 'Своей функции с таким именем нет в этой схеме',
    syntax: 'Не удается найти либо столбец "dbo", либо определяемую пользователем функцию или статистическую функцию "dbo.AgeOf", либо имя неоднозначно.',
    body: '<p>Проверьте базу и схему. Скалярную функцию всегда вызывают со схемой: <code>dbo.AgeOf(…)</code>. Табличную функцию нельзя поставить в <code>SELECT</code>: её место во <code>FROM</code>.</p>',
    examples: [
      { h: 'Не создана', expectError: true, sql: `SELECT TOP (3) LastName, dbo.AgeOf(BirthDate) AS Age FROM Clients;` },
      { h: 'Создать и вызвать', write: true, sql: `CREATE FUNCTION dbo.AgeOf (@d date) RETURNS int AS
BEGIN
    RETURN DATEDIFF(year, @d, '20261231');
END;
GO
SELECT TOP (3) LastName, dbo.AgeOf(BirthDate) AS Age FROM Clients ORDER BY ClientID;` }
    ],
    see: ['err-195', 'err-208', 'object-id'], lesson: 'm23l1' });

  E(4145, { aka: ['ожидается условие', 'An expression of non-boolean type specified in a context where a condition is expected'], short: 'В WHERE, ON или IF стоит значение вместо условия',
    syntax: 'Выражение небулевого типа указано в контексте, где ожидается условие, около "…".',
    body: '<p>В SQL Server нет логического типа. Столбец <code>bit</code> сам по себе — не условие: допишите <code>= 1</code>. Другая причина — забыта вторая часть: <code>WHERE City = N\'Ош\' OR N\'Талас\'</code>.</p>',
    examples: [
      { h: 'Не хватает сравнения', expectError: true, sql: `SELECT LastName FROM Clients WHERE City = N'Ош' OR N'Талас';` },
      { h: 'Исправлено', sql: `SELECT COUNT(*) AS Cnt FROM Clients WHERE City IN (N'Ош', N'Талас');` }
    ],
    see: ['bit', 'in', 'where', 'and-or-not'], lesson: 'm03l2' });

  E(4214, { own: 1, aka: ['BACKUP LOG нельзя выполнить', 'BACKUP LOG cannot be performed because there is no current database backup'], short: 'Копию журнала нельзя сделать: полной копии базы ещё не было',
    syntax: 'Невозможно выполнить BACKUP LOG, так как нет текущей резервной копии базы данных.',
    body: '<p>Копии журнала продолжают полную копию. Цепочка обрывается и после перехода в модель <code>SIMPLE</code>: вернувшись в <code>FULL</code>, снова сделайте полную копию.</p>',
    examples: [{ h: 'Сначала полная, потом журнал', write: true, sql: `BACKUP DATABASE Bank TO DISK = 'D:\\Backup\\Bank_full.bak' WITH CHECKSUM;
BACKUP LOG Bank TO DISK = 'D:\\Backup\\Bank_log1.trn' WITH CHECKSUM;` }],
    see: ['err-4305', 'err-9002', 'databasepropertyex'], lesson: 'm30l1' });

  E(4305, { aka: ['копия журнала слишком поздняя', 'too recent to apply to the database', 'пропущена копия журнала'], short: 'При восстановлении пропущена одна из копий журнала',
    syntax: 'Журнал в данном резервном наборе данных начинается с номера LSN …, который слишком велик, чтобы применять его к базе данных. Более ранняя резервная копия журнала, включающая номер LSN …, может быть восстановлена.',
    body: '<p>Копии журнала восстанавливают подряд, без пропусков. Кто-то сделал лишнюю копию журнала вручную и унёс файл — цепочка порвалась. Обратная ошибка, 4326: копия слишком старая, её просто пропускают.</p>',
    examples: [{ h: 'Найти всю цепочку', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'D:\\Backup\\Bank_full.bak';
BACKUP LOG Bank TO DISK = 'D:\\Backup\\Bank_log1.trn';
BACKUP LOG Bank TO DISK = 'D:\\Backup\\Bank_log2.trn';`, sql: `SELECT b.backup_start_date, b.type, b.first_lsn, b.last_lsn, f.physical_device_name
FROM msdb.dbo.backupset b
JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = b.media_set_id
WHERE b.database_name = 'Bank'
ORDER BY b.backup_start_date;` }],
    tips: ['Для разовой копии вне расписания пишите <code>WITH COPY_ONLY</code>: она не ломает цепочку.'],
    see: ['err-4214', 'err-3013'], lesson: 'm30l2' });

  E(4712, { aka: ['TRUNCATE и FOREIGN KEY', 'Cannot truncate table because it is being referenced by a FOREIGN KEY constraint'], short: 'TRUNCATE не работает с таблицей, на которую ссылаются другие',
    syntax: 'Не удается усечь таблицу "LoanProducts", так как на нее ссылается ограничение FOREIGN KEY.',
    body: '<p>Запрет действует, даже если ссылающаяся таблица пуста. Используйте <code>DELETE</code> или временно удалите внешний ключ.</p>',
    examples: [
      { h: 'Есть ссылки', write: true, expectError: true, sql: 'TRUNCATE TABLE LoanProducts;' },
      { h: 'DELETE', write: true, sql: `DELETE FROM Loans;
DELETE FROM LoanProducts;
SELECT COUNT(*) AS Cnt FROM LoanProducts;`, note: 'Сначала строки, которые ссылаются, потом главные.' }
    ],
    see: ['err-3726', 'err-547'], lesson: 'm16l3' });

  E(4901, { aka: ['добавить столбец NOT NULL', 'ALTER TABLE only allows columns to be added that can contain nulls'], short: 'Обязательный столбец добавляют в таблицу, где уже есть строки',
    syntax: 'Инструкция ALTER TABLE позволяет добавлять только столбцы, которые могут содержать значения NULL, или имеют определение DEFAULT, или являются столбцами идентификаторов или отметки времени. Столбец "Rating" нельзя добавить в непустую таблицу "Clients", так как он не удовлетворяет этим условиям.',
    body: '<p>Сервер не знает, что записать в старые строки. Дайте <code>DEFAULT</code> или добавьте столбец с <code>NULL</code>, заполните и потом сделайте обязательным.</p>',
    examples: [
      { h: 'Нечем заполнить', write: true, expectError: true, sql: 'ALTER TABLE Clients ADD Rating int NOT NULL;' },
      { h: 'Со значением по умолчанию', write: true, sql: `ALTER TABLE Clients ADD Rating int NOT NULL CONSTRAINT DF_Clients_Rating DEFAULT 0;
GO
SELECT TOP (3) ClientID, Rating FROM Clients ORDER BY ClientID;`, note: '<code>GO</code> обязателен: сервер проверяет имена столбцов сразу во всём пакете, а до <code>ALTER TABLE</code> столбца <code>Rating</code> ещё нет.' }
    ],
    see: ['err-515', 'err-5074', 'null-type'], lesson: 'm18l3' });

  E(5074, { aka: ['объект зависит от столбца', 'is dependent on column', '4922', 'не удаляется столбец'], short: 'Столбец нельзя удалить или изменить: от него зависит индекс или ограничение',
    syntax: 'Объект "IX_Clients_City" зависит от столбца "City".\nСбой выполнения ALTER TABLE DROP COLUMN "City", так как с этим столбцом связан один или несколько объектов.',
    body: '<p>Имя виновника названо в тексте. Удалите его (<code>DROP INDEX</code> или <code>ALTER TABLE … DROP CONSTRAINT</code>), измените столбец и создайте заново. Чаще всего это <code>DEFAULT</code>, у которого имя придумал сервер. Второй строкой идёт ошибка 4922.</p>',
    examples: [
      { h: 'Мешает индекс', write: true, expectError: true, setup: 'CREATE INDEX IX_Clients_Email ON Clients (Email);', sql: 'ALTER TABLE Clients DROP COLUMN Email;' },
      { h: 'Исправлено', write: true, setup: 'CREATE INDEX IX_Clients_Email ON Clients (Email);', sql: `DROP INDEX IX_Clients_Email ON Clients;
ALTER TABLE Clients DROP COLUMN Email;
SELECT COL_LENGTH('dbo.Clients', 'Email') AS EmailExists;` }
    ],
    see: ['err-3728', 'err-3726', 'indexproperty'], lesson: 'm18l3' });

  E(5133, { aka: ['Directory lookup for the file failed', 'не найден каталог для файла', 'нет папки для mdf', '5123'], short: 'Папки для файла базы на сервере нет или к ней нет доступа',
    syntax: 'Сбой поиска в каталоге для файла "D:\\Data\\BankTest.mdf" из-за ошибки операционной системы 3(Системе не удается найти указанный путь.).',
    body: '<p>SQL Server папки не создаёт. Путь — на сервере, а не на вашем компьютере, и права нужны учётной записи службы. При <code>RESTORE</code> укажите существующую папку через <code>MOVE</code>. Ошибка 5123 — то же самое на шаге создания файла: обычно не хватает прав.</p>',
    examples: [{ h: 'Папки по умолчанию', sql: `SELECT SERVERPROPERTY('InstanceDefaultDataPath') AS DataPath,
    SERVERPROPERTY('InstanceDefaultLogPath') AS LogPath;` }],
    see: ['err-3201', 'err-3154', 'err-1105'], lesson: 'm28l2' });

  E(7202, { aka: ['сервер не найден в sys.servers', 'Could not find server in sys.servers', 'связанный сервер'], short: 'Связанного сервера с таким именем нет',
    syntax: 'Не удалось найти сервер "SRV_OSH" в sys.servers. Проверьте, указано ли верное имя сервера. При необходимости выполните хранимую процедуру sp_addlinkedserver, чтобы добавить сервер в sys.servers.',
    body: '<p>Появляется и без другого сервера: в имени <code>Bank.dbo.Clients.City.Name</code> слишком много точек, и первую часть приняли за сервер.</p>',
    examples: [
      { h: 'Нет такого сервера', expectError: true, sql: 'SELECT COUNT(*) FROM SRV_OSH.Bank.dbo.Clients;' },
      { h: 'Какие есть и как добавить', write: true, sql: `SELECT name, product, provider FROM sys.servers;

EXEC sp_addlinkedserver @server = N'SRV_OSH', @srvproduct = N'SQL Server';` }
    ],
    see: ['openquery', 'identifiers', 'err-7391'], lesson: 'm32l2' });

  E(7391, { own: 1, aka: ['распределённая транзакция', 'unable to begin a distributed transaction', 'MSDTC'], short: 'Транзакция затронула другой сервер, а служба MSDTC не настроена',
    syntax: 'Операцию выполнить не удалось, так как поставщик OLE DB "MSOLEDBSQL" для связанного сервера "SRV_OSH" не смог начать распределенную транзакцию.',
    body: '<p>Нужна служба «Координатор распределённых транзакций» (MSDTC) с сетевым доступом на обоих серверах. Часто проще обойтись без неё: сначала забрать данные во временную таблицу, потом открыть транзакцию и работать только у себя.</p>',
    examples: [{ h: 'Без распределённой транзакции', setup: "EXEC sp_addlinkedserver @server = N'SRV_OSH', @srvproduct = N'', @provider = N'MSOLEDBSQL', @datasrc = N'SQL-KURS';", write: true, sql: `SELECT AccountID, Balance INTO #osh FROM SRV_OSH.Bank.dbo.Accounts;    -- вне транзакции

BEGIN TRAN;
UPDATE a SET a.Balance = o.Balance FROM Accounts a JOIN #osh o ON o.AccountID = a.AccountID;
COMMIT;` }],
    tips: ['<code>INSERT … EXEC</code> процедуры с другого сервера тоже открывает распределённую транзакцию. Если она не нужна, выключите у связанного сервера <code>remote proc transaction promotion</code>.'],
    see: ['openquery', 'err-7202'], lesson: 'm32l2' });

  E(7601, { aka: ['полнотекстовый индекс не создан', 'is not full-text indexed'], short: 'CONTAINS или FREETEXT применили к столбцу без полнотекстового индекса',
    syntax: 'Нельзя использовать предикат CONTAINS или FREETEXT для таблица или индексированное представление "Transactions", так как оно не является полнотекстовым индексом.',
    examples: [{ h: 'Создать полнотекстовый индекс', noRun: true, sql: `CREATE FULLTEXT CATALOG ftBank AS DEFAULT;

CREATE FULLTEXT INDEX ON dbo.Transactions (Description LANGUAGE 1049)
KEY INDEX PK_Transactions;` },
      { h: 'Без индекса — LIKE', sql: `SELECT TOP (3) TransactionID, Description
FROM Transactions
WHERE Description LIKE N'%долг%'
ORDER BY TransactionID;` }],
    tips: ['Язык 1049 — русский: с ним поиск знает словоформы. Кыргызского среди языков полнотекстового поиска нет, для него берут нейтральный — 0.'],
    see: ['contains', 'like', 'fulltext-functions'], lesson: 'm27l3' });
})();
