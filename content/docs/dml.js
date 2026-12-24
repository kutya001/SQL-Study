/* Справочник: изменение данных (INSERT, UPDATE, DELETE, MERGE, загрузка). Формат — _docs.js. Проверка: node tools/validate-docs.js dml */
(function () {
  'use strict';
  var REQ = `CREATE TABLE Requests (
    RequestID int IDENTITY(1, 1) PRIMARY KEY,
    ClientID  int NOT NULL,
    Topic     nvarchar(50) NOT NULL,
    Status    nvarchar(20) NOT NULL DEFAULT N'Новая'
);`;
  var REQ3 = REQ + `
INSERT INTO Requests (ClientID, Topic, Status)
VALUES (1, N'Справка', N'Новая'), (2, N'Карта', N'Закрыта'), (3, N'Кредит', N'Новая');`;
  var TARIFF = `CREATE TABLE Tariffs (Code varchar(10) PRIMARY KEY, Title nvarchar(50) NOT NULL, Price decimal(10, 2) NOT NULL);
INSERT INTO Tariffs VALUES ('SMS', N'СМС-уведомления', 50), ('CARD', N'Обслуживание карты', 300), ('OLD', N'Старый тариф', 10);
CREATE TABLE TariffsNew (Code varchar(10) PRIMARY KEY, Title nvarchar(50) NOT NULL, Price decimal(10, 2) NOT NULL);
INSERT INTO TariffsNew VALUES ('SMS', N'СМС-уведомления', 60), ('CARD', N'Обслуживание карты', 300), ('SAFE', N'Сейфовая ячейка', 900);`;
  var DUPS = `CREATE TABLE Leads (LeadID int IDENTITY(1, 1) PRIMARY KEY, Phone varchar(20) NOT NULL, FullName nvarchar(100) NOT NULL);
INSERT INTO Leads (Phone, FullName) VALUES
('+996555000001', N'Асанов Бакыт'), ('+996555000002', N'Ким Анна'),
('+996555000001', N'Асанов Бакыт'), ('+996555000003', N'Осмонов Эрлан'),
('+996555000001', N'Асанов Б.');`;

  DOCS.add([
    {
      id: 'insert', cat: 'dml', order: 1, title: 'INSERT', aka: ['добавить строку', 'вставить', 'INSERT INTO VALUES', 'записать в таблицу'],
      short: 'Добавляет в таблицу новые строки',
      syntax: `INSERT [INTO] таблица [(столбец1, столбец2, …)]
[OUTPUT inserted.столбец]
VALUES (значение1, значение2, …)
     [, (значение1, значение2, …)];

INSERT INTO таблица DEFAULT VALUES;`,
      params: [
        ['(столбцы)', 'какие столбцы заполняем. Порядок может быть любым, лишь бы совпадал с порядком значений'],
        ['VALUES', 'значения одной или нескольких строк. В одном списке VALUES — не больше 1000 строк'],
        ['DEFAULT', 'поставить значение по умолчанию этого столбца'],
        ['DEFAULT VALUES', 'строка, в которой все значения взяты по умолчанию'],
        ['OUTPUT inserted.…', 'показать, что записалось: например, номер, который выдал сервер']
      ],
      body: '<p>Столбец можно не указывать, если сервер сам знает, чем его заполнить: у столбца есть <code>IDENTITY</code>, <code>DEFAULT</code>, он вычисляемый или допускает <code>NULL</code>. Иначе будет ошибка 515.</p><p>Одна команда — одно целое: если хотя бы одна строка из списка не проходит проверку, не добавится ни одной.</p>',
      examples: [
        { h: 'Одна и несколько строк', write: true, setup: REQ,
          sql: `INSERT INTO Requests (ClientID, Topic)
VALUES (4, N'Выписка');

INSERT INTO Requests (ClientID, Topic, Status)
VALUES (5, N'Карта', N'В работе'),
       (6, N'Кредит', DEFAULT);

SELECT * FROM Requests;`,
          note: 'Номер <code>RequestID</code> поставил сервер, статус «Новая» — значение по умолчанию.' },
        { h: 'Сразу узнать номер новой строки', write: true, setup: REQ,
          sql: `INSERT INTO Requests (ClientID, Topic)
OUTPUT inserted.RequestID, inserted.Status
VALUES (7, N'Депозит');` },
        { h: 'Обязательный столбец забыли', write: true, setup: REQ, expectError: true,
          sql: `INSERT INTO Requests (ClientID) VALUES (8);`,
          note: 'У <code>Topic</code> нет значения по умолчанию, а <code>NULL</code> в нём запрещён: ошибка 515.' }
      ],
      tips: ['Всегда перечисляйте столбцы. Команда без списка сломается, как только в таблицу добавят новый столбец.', 'Русский текст — с буквой N: <code>N\'Карта\'</code>. Без неё в столбце могут оказаться вопросительные знаки.', 'Нужно добавить больше 1000 строк — берите <code>INSERT … SELECT</code> или <code>BULK INSERT</code>.'],
      see: ['insert-select', 'output-clause', 'identity', 'default-constraint', 'err-547', 'err-515'], lesson: 'm16l1',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/insert-transact-sql'
    },
    {
      id: 'insert-select', cat: 'dml', order: 2, title: 'INSERT … SELECT', aka: ['скопировать строки', 'вставить результат запроса', 'перенести в другую таблицу'],
      short: 'Добавляет в таблицу строки, которые вернул запрос',
      syntax: `INSERT INTO таблица (столбец1, столбец2, …)
SELECT выражение1, выражение2, …
FROM источник
[WHERE условие];`,
      params: [
        ['столбцы', 'список слева и список SELECT сопоставляются по порядку, а не по именам'],
        ['SELECT', 'любой запрос: с JOIN, GROUP BY, подзапросами'],
        ['WITH … INSERT', 'CTE пишут перед словом INSERT, а не внутри SELECT']
      ],
      body: '<p>Запрос выполняется целиком и только потом строки попадают в таблицу. Поэтому можно добавлять в таблицу строки, прочитанные из неё же.</p><p>Если число столбцов слева и справа разное, сервер остановится с ошибкой 120 или 121.</p>',
      examples: [
        { h: 'Список клиентов для рассылки', write: true,
          setup: `CREATE TABLE Mailing (ClientID int PRIMARY KEY, FullName nvarchar(150) NOT NULL, Email varchar(100) NOT NULL);`,
          sql: `INSERT INTO Mailing (ClientID, FullName, Email)
SELECT ClientID, CONCAT(LastName, N' ', FirstName), Email
FROM Clients
WHERE City = N'Ош' AND Email IS NOT NULL;

SELECT TOP (5) * FROM Mailing;` },
        { h: 'Добавить только новых', write: true,
          setup: `CREATE TABLE Mailing (ClientID int PRIMARY KEY, City nvarchar(50));
INSERT INTO Mailing SELECT ClientID, City FROM Clients WHERE City = N'Нарын';`,
          sql: `INSERT INTO Mailing (ClientID, City)
SELECT c.ClientID, c.City
FROM Clients c
WHERE c.City IN (N'Нарын', N'Талас')
  AND NOT EXISTS (SELECT 1 FROM Mailing m WHERE m.ClientID = c.ClientID);

SELECT City, COUNT(*) AS Cnt FROM Mailing GROUP BY City;`,
          note: 'Без <code>NOT EXISTS</code> второй запуск упал бы на повторе ключа (ошибка 2627).' },
        { h: 'Итоги — в отдельную таблицу', write: true,
          setup: `CREATE TABLE CityTotals (City nvarchar(50) PRIMARY KEY, Clients int NOT NULL);`,
          sql: `WITH c AS (
    SELECT City, COUNT(*) AS Cnt FROM Clients GROUP BY City
)
INSERT INTO CityTotals (City, Clients)
SELECT City, Cnt FROM c WHERE Cnt >= 10;

SELECT * FROM CityTotals ORDER BY Clients DESC;` }
      ],
      tips: ['Сначала выполните один <code>SELECT</code> и посмотрите на строки. Потом допишите сверху <code>INSERT</code>.', '<code>ORDER BY</code> здесь не задаёт порядок хранения. Он влияет только на то, в каком порядке раздаются номера <code>IDENTITY</code>.'],
      see: ['insert', 'select-into', 'batch-load', 'upsert', 'err-120', 'err-2627'], lesson: 'm16l1',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/insert-transact-sql'
    },
    {
      id: 'select-into', cat: 'dml', order: 3, title: 'SELECT … INTO', aka: ['создать таблицу из запроса', 'копия таблицы', 'резервная таблица', 'сохранить результат'],
      short: 'Создаёт новую таблицу и сразу записывает в неё результат запроса',
      syntax: `SELECT столбцы
INTO новая_таблица
FROM источник
[WHERE условие];`,
      params: [
        ['новая_таблица', 'имя таблицы, которой ещё нет: обычной или временной (<code>#имя</code>). Если она уже есть — ошибка 2714']
      ],
      body: '<p>Имена и типы столбцов берутся из запроса. Из одной таблицы переносятся <code>NOT NULL</code> и <code>IDENTITY</code> (с <code>JOIN</code> и группировкой <code>IDENTITY</code> пропадает), а ключи, индексы, ограничения и триггеры — нет. Вычисляемый столбец становится обычным, с готовым значением.</p><p>Удобно, чтобы снять копию перед опасным изменением или сохранить промежуточный результат. Для постоянной таблицы лучше явный <code>CREATE TABLE</code>: видно типы и ключи.</p>',
      examples: [
        { h: 'Копия перед изменением', write: true,
          sql: `SELECT *
INTO Accounts_copy
FROM Accounts
WHERE Currency = 'USD';

SELECT COUNT(*) AS Saved FROM Accounts_copy;` },
        { h: 'Промежуточный результат во временной таблице', write: true,
          sql: `SELECT AccountID, SUM(Amount) AS Total
INTO #card
FROM Transactions
WHERE TransType = N'Оплата картой'
GROUP BY AccountID;

SELECT TOP (3) * FROM #card ORDER BY Total DESC;`,
          note: 'Таблица <code>#card</code> исчезнет сама, когда закроется соединение.' },
        { h: 'Пустая таблица с теми же столбцами', write: true,
          sql: `SELECT * INTO Clients_empty FROM Clients WHERE 1 = 0;

SELECT COUNT(*) AS RowsCount FROM Clients_empty;` }
      ],
      tips: ['У столбца-выражения должно быть имя: <code>SUM(Amount) AS Total</code>.', 'Нужна запись в уже существующую таблицу — это <code>INSERT … SELECT</code>.', 'После загрузки добавьте первичный ключ и индексы: сами они не появятся.'],
      see: ['insert-select', 'temp-tables', 'create-table', 'safe-change', 'err-2714'], lesson: 'm17l1',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-into-clause-transact-sql'
    },
    {
      id: 'insert-exec', cat: 'dml', order: 4, title: 'INSERT … EXEC', aka: ['сохранить результат процедуры', 'INSERT INTO EXEC'],
      short: 'Записывает в таблицу строки, которые вернула процедура или динамический запрос',
      syntax: `INSERT INTO таблица (столбцы)
EXEC процедура [параметры];

INSERT INTO таблица (столбцы)
EXEC (N'текст запроса');`,
      params: [
        ['таблица', 'должна уже существовать, а её столбцы — подходить к результату процедуры по числу, порядку и типам']
      ],
      body: '<p>Если процедура возвращает несколько наборов строк, в таблицу попадут все, поэтому они должны быть одинаковыми по устройству.</p><p>Вкладывать такие вставки нельзя: если сама процедура внутри делает <code>INSERT … EXEC</code>, сервер выдаст ошибку 8164.</p>',
      examples: [
        { h: 'Результат процедуры — во временную таблицу', write: true,
          setup: `CREATE PROCEDURE dbo.ClientsOfCity @City nvarchar(50) AS
SELECT ClientID, LastName, City FROM Clients WHERE City = @City;`,
          sql: `CREATE TABLE #t (ClientID int, LastName nvarchar(50), City nvarchar(50));

INSERT INTO #t (ClientID, LastName, City)
EXEC dbo.ClientsOfCity @City = N'Узген';

SELECT * FROM #t ORDER BY LastName;` },
        { h: 'Результат динамического запроса', write: true,
          sql: `DECLARE @r TABLE (Cnt int);

INSERT INTO @r
EXEC (N'SELECT COUNT(*) FROM Loans WHERE DaysOverdue > 0');

SELECT Cnt FROM @r;` }
      ],
      tips: ['<code>OUTPUT</code> вместе с <code>INSERT … EXEC</code> не работает.', 'Если процедура ваша, проще оформить запрос как табличную функцию: её результат можно читать прямо в <code>FROM</code>.'],
      see: ['insert', 'execute', 'create-procedure', 'inline-table-function'], lesson: 'm22l2',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/insert-transact-sql'
    },
    {
      id: 'update', cat: 'dml', order: 5, title: 'UPDATE', aka: ['изменить', 'обновить строки', 'исправить данные', 'SET'],
      short: 'Меняет значения в уже существующих строках',
      syntax: `UPDATE [TOP (n)] таблица
SET столбец1 = выражение1
  [, столбец2 = выражение2]
[OUTPUT deleted.столбец, inserted.столбец]
[WHERE условие];`,
      params: [
        ['SET', 'что и на что поменять. Справа — значение, выражение, <code>CASE</code>, подзапрос, <code>DEFAULT</code> или <code>NULL</code>'],
        ['+=, -=, *=, /=', 'короткая запись: <code>Salary += 5000</code> то же, что <code>Salary = Salary + 5000</code>'],
        ['WHERE', 'какие строки менять. Без WHERE изменятся все строки таблицы'],
        ['TOP (n)', 'изменить не больше n строк. Какие именно — сервер не обещает'],
        ['@x = столбец = …', 'одновременно изменить столбец и запомнить новое значение в переменной']
      ],
      body: '<p>Справа от знака равенства всегда стоят старые значения строки. Поэтому <code>SET a = b, b = a</code> честно меняет столбцы местами.</p><p>Если строка не проходит проверку (<code>CHECK</code>, внешний ключ, длина), отменяется вся команда.</p>',
      examples: [
        { h: 'Поправить одну строку', write: true,
          sql: `UPDATE Clients
SET City = N'Бишкек', Phone = '+996555123456'
WHERE ClientID = 1;

SELECT ClientID, LastName, City, Phone FROM Clients WHERE ClientID = 1;` },
        { h: 'Разное повышение по условию', write: true,
          sql: `UPDATE Employees
SET Salary = Salary * CASE WHEN Salary < 50000 THEN 1.10 ELSE 1.05 END
OUTPUT inserted.FullName, deleted.Salary AS OldSalary, inserted.Salary AS NewSalary
WHERE BranchID = 4;`,
          note: '<code>OUTPUT</code> показывает строку до и после — удобная проверка.' },
        { h: 'Значение из подзапроса', write: true,
          setup: `CREATE TABLE BranchInfo (BranchID int PRIMARY KEY, Staff int NULL);
INSERT INTO BranchInfo (BranchID) SELECT BranchID FROM Branches;`,
          sql: `UPDATE BranchInfo
SET Staff = (SELECT COUNT(*) FROM Employees e WHERE e.BranchID = BranchInfo.BranchID);

SELECT * FROM BranchInfo;` }
      ],
      tips: ['Сначала напишите <code>SELECT</code> с тем же <code>WHERE</code> и проверьте строки, потом замените начало на <code>UPDATE … SET</code>.', 'Забытый <code>WHERE</code> — самая дорогая ошибка. Важные изменения делайте внутри <code>BEGIN TRAN</code>, чтобы был <code>ROLLBACK</code>.', '<code>@@ROWCOUNT</code> сразу после команды скажет, сколько строк изменилось.'],
      see: ['update-from', 'output-clause', 'safe-change', 'rowcount'], lesson: 'm16l2',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/update-transact-sql'
    },
    {
      id: 'update-from', cat: 'dml', order: 6, title: 'UPDATE … FROM', aka: ['обновить из другой таблицы', 'UPDATE с JOIN', 'подтянуть значения', 'как ВПР, но с записью'],
      short: 'Меняет строки по данным из другой таблицы',
      syntax: `UPDATE псевдоним
SET псевдоним.столбец = источник.столбец
FROM таблица AS псевдоним
JOIN источник ON источник.ключ = псевдоним.ключ
[WHERE условие];`,
      params: [
        ['UPDATE псевдоним', 'после UPDATE пишут тот же псевдоним, что в FROM: так не перепутать, какую таблицу меняем'],
        ['JOIN', 'строки без пары не меняются. Нужно менять и их — LEFT JOIN']
      ],
      body: '<p>Следите, чтобы одной строке таблицы соответствовала одна строка источника. Если их несколько, сервер возьмёт какую-то одну без предупреждения, и результат будет случайным. Повторы в источнике сначала сворачивают через <code>GROUP BY</code> или <code>ROW_NUMBER</code>.</p>',
      examples: [
        { h: 'Новые цены из загруженной таблицы', write: true, setup: TARIFF,
          sql: `UPDATE t
SET t.Price = n.Price
FROM Tariffs AS t
JOIN TariffsNew AS n ON n.Code = t.Code
WHERE t.Price <> n.Price;

SELECT * FROM Tariffs;`,
          note: 'Условие <code>WHERE</code> оставляет только строки, где цена действительно другая.' },
        { h: 'Итог по связанной таблице', write: true,
          setup: `CREATE TABLE ClientStat (ClientID int PRIMARY KEY, Accounts int NOT NULL DEFAULT 0, TotalKGS decimal(18, 2) NOT NULL DEFAULT 0);
INSERT INTO ClientStat (ClientID) SELECT ClientID FROM Clients WHERE ClientID <= 5;`,
          sql: `UPDATE s
SET s.Accounts = a.Cnt, s.TotalKGS = a.Total
FROM ClientStat AS s
JOIN (SELECT ClientID, COUNT(*) AS Cnt, SUM(Balance) AS Total
      FROM Accounts
      WHERE Currency = 'KGS'
      GROUP BY ClientID) AS a ON a.ClientID = s.ClientID;

SELECT * FROM ClientStat;`,
          note: 'Суммы сначала посчитаны в подзапросе, поэтому на клиента приходится одна строка.' }
      ],
      tips: ['Проверка до изменения: замените две первые строки на <code>SELECT t.*, n.Price</code> — увидите, что будет записано.', 'Такая запись есть только в T-SQL: в других СУБД синтаксис отличается.'],
      see: ['update', 'merge', 'delete-from'], lesson: 'm16l2',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/update-transact-sql'
    },
    {
      id: 'delete', cat: 'dml', order: 7, title: 'DELETE', aka: ['удалить строки', 'стереть', 'DELETE FROM'],
      short: 'Удаляет строки из таблицы',
      syntax: `DELETE [TOP (n)] [FROM] таблица
[OUTPUT deleted.столбец]
[WHERE условие];`,
      params: [
        ['WHERE', 'какие строки удалить. Без WHERE удалятся все'],
        ['TOP (n)', 'удалить не больше n строк за раз — для удаления порциями'],
        ['OUTPUT deleted.*', 'показать или сохранить удалённые строки']
      ],
      body: '<p>Удаляются строки, а сама таблица, её столбцы и ограничения остаются. Счётчик <code>IDENTITY</code> не сбрасывается.</p><p>Если на строку ссылается другая таблица через внешний ключ, команда остановится с ошибкой 547: сначала удалите зависимые строки.</p>',
      examples: [
        { h: 'Удалить и увидеть, что удалили', write: true, setup: REQ3,
          sql: `DELETE FROM Requests
OUTPUT deleted.RequestID, deleted.Topic
WHERE Status = N'Закрыта';

SELECT * FROM Requests;` },
        { h: 'Сначала зависимые строки, потом главная', write: true,
          sql: `DELETE FROM Transactions WHERE AccountID = 1001;
DELETE FROM Accounts WHERE AccountID = 1001;

SELECT COUNT(*) AS Left1001 FROM Accounts WHERE AccountID = 1001;`,
          note: 'В обратном порядке первая же команда дала бы ошибку 547.' },
        { h: 'Строку держит внешний ключ', write: true, expectError: true,
          sql: `DELETE FROM Clients WHERE ClientID = 1;` }
      ],
      tips: ['Перед удалением выполните <code>SELECT COUNT(*)</code> с тем же условием.', 'В рабочих базах данные часто не удаляют, а помечают: столбец <code>IsDeleted</code> или <code>CloseDate</code>.', 'Очистить большую таблицу целиком быстрее через <code>TRUNCATE TABLE</code>.'],
      see: ['delete-from', 'truncate-table', 'delete-duplicates', 'foreign-key', 'err-547'], lesson: 'm16l3',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/delete-transact-sql'
    },
    {
      id: 'delete-from', cat: 'dml', order: 8, title: 'DELETE … FROM с JOIN', aka: ['удалить по другой таблице', 'DELETE JOIN', 'удалить через псевдоним'],
      short: 'Удаляет строки, отобранные с помощью другой таблицы',
      syntax: `DELETE псевдоним
FROM таблица AS псевдоним
JOIN другая ON другая.ключ = псевдоним.ключ
[WHERE условие];

-- то же самое через подзапрос
DELETE FROM таблица
WHERE EXISTS (SELECT 1 FROM другая WHERE другая.ключ = таблица.ключ);`,
      params: [
        ['DELETE псевдоним', 'удаляются строки только этой таблицы. Из таблиц, присоединённых через JOIN, ничего не пропадёт']
      ],
      body: '<p>Обе записи дают одинаковый результат. Вариант с <code>EXISTS</code> понятнее, когда из второй таблицы нужен только ответ «есть / нет».</p>',
      examples: [
        { h: 'Удалить заявки клиентов из Бишкека', write: true, setup: REQ + `
INSERT INTO Requests (ClientID, Topic) SELECT ClientID, N'Карта' FROM Clients WHERE ClientID <= 6;`,
          sql: `DELETE r
FROM Requests AS r
JOIN Clients AS c ON c.ClientID = r.ClientID
WHERE c.City = N'Бишкек';

SELECT r.RequestID, c.LastName, c.City
FROM Requests r JOIN Clients c ON c.ClientID = r.ClientID;` },
        { h: 'Строки без пары', write: true, setup: REQ + `
INSERT INTO Requests (ClientID, Topic) VALUES (1, N'Карта'), (9999, N'Кредит'), (2, N'Справка');`,
          sql: `DELETE FROM Requests
WHERE NOT EXISTS (SELECT 1 FROM Clients c WHERE c.ClientID = Requests.ClientID);

SELECT * FROM Requests;`,
          note: 'Клиента 9999 нет, поэтому его заявка удалена.' }
      ],
      tips: ['<code>NOT IN</code> с подзапросом, где встречается <code>NULL</code>, не удалит ничего. Надёжнее <code>NOT EXISTS</code>.'],
      see: ['delete', 'update-from', 'delete-duplicates'], lesson: 'm16l3',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/delete-transact-sql'
    },
    {
      id: 'truncate-table', cat: 'dml', order: 9, title: 'TRUNCATE TABLE', aka: ['очистить таблицу', 'удалить все строки', 'обнулить'],
      short: 'Быстро удаляет все строки таблицы и сбрасывает счётчик IDENTITY',
      syntax: `TRUNCATE TABLE таблица;

-- только указанные секции (с версии 2016)
TRUNCATE TABLE таблица WITH (PARTITIONS (2, 4 TO 6));`,
      params: [
        ['PARTITIONS', 'номера секций секционированной таблицы, которые нужно очистить']
      ],
      body: '<table><tr><th></th><th>DELETE</th><th>TRUNCATE TABLE</th></tr><tr><td>Условие WHERE</td><td>можно</td><td>нельзя: только всё</td></tr><tr><td>Запись в журнал</td><td>каждая строка</td><td>освобождение страниц, поэтому быстро</td></tr><tr><td>Счётчик IDENTITY</td><td>продолжается</td><td>начинается заново</td></tr><tr><td>Триггеры DELETE</td><td>срабатывают</td><td>не срабатывают</td></tr><tr><td>Откат в транзакции</td><td>да</td><td>тоже да</td></tr><tr><td>Нужное право</td><td>DELETE</td><td>ALTER на таблицу</td></tr></table><p>Нельзя очистить таблицу, на которую ссылается внешний ключ другой таблицы (ошибка 4712), таблицу с историей и таблицу, по которой построено индексированное представление.</p>',
      examples: [
        { h: 'Счётчик начинается заново', write: true, setup: REQ3,
          sql: `TRUNCATE TABLE Requests;

INSERT INTO Requests (ClientID, Topic) VALUES (10, N'Вклад');

SELECT * FROM Requests;`,
          note: 'Номер снова 1. После <code>DELETE</code> был бы 4.' },
        { h: 'Откатить можно', write: true, setup: REQ3,
          sql: `BEGIN TRAN;
TRUNCATE TABLE Requests;
SELECT COUNT(*) AS Inside FROM Requests;
ROLLBACK;

SELECT COUNT(*) AS AfterRollback FROM Requests;` },
        { h: 'На таблицу есть ссылки', write: true, expectError: true,
          sql: `TRUNCATE TABLE Clients;` }
      ],
      tips: ['Не помогает даже удаление строк в зависимых таблицах: мешает само наличие внешнего ключа. Используйте <code>DELETE</code> или временно удалите ключ.'],
      see: ['delete', 'drop-table', 'identity', 'foreign-key', 'err-4712'], lesson: 'm16l3',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/truncate-table-transact-sql'
    },
    {
      id: 'merge', cat: 'dml', order: 10, title: 'MERGE', aka: ['слияние', 'обновить или вставить', 'UPSERT', 'синхронизировать таблицы', 'WHEN MATCHED'],
      short: 'За одну команду обновляет, добавляет и удаляет строки, сравнивая таблицу с источником',
      syntax: `MERGE [INTO] цель AS t
USING источник AS s
   ON t.ключ = s.ключ
WHEN MATCHED [AND условие] THEN
    UPDATE SET t.столбец = s.столбец        -- или DELETE
WHEN NOT MATCHED [BY TARGET] [AND условие] THEN
    INSERT (столбцы) VALUES (s.столбцы)
WHEN NOT MATCHED BY SOURCE [AND условие] THEN
    DELETE                                  -- или UPDATE
[OUTPUT $action, inserted.ключ, deleted.ключ];`,
      params: [
        ['ON', 'только сравнение ключей. Отбор строк сюда не пишут: он незаметно меняет смысл всей команды'],
        ['WHEN MATCHED', 'строка есть и в цели, и в источнике'],
        ['WHEN NOT MATCHED', 'строка есть только в источнике'],
        ['WHEN NOT MATCHED BY SOURCE', 'строка есть только в цели'],
        ['$action', 'что сделано со строкой: INSERT, UPDATE или DELETE'],
        [';', 'обязательна в конце, иначе ошибка 10713']
      ],
      body: '<p>Одна строка цели должна совпасть не больше чем с одной строкой источника. Повтор ключа в источнике — ошибка 8672.</p><p><code>MERGE</code> — одна команда, но от одновременной вставки того же ключа другим сеансом она не защищает. Если двое могут грузить одно и то же, добавьте <code>WITH (HOLDLOCK)</code> после имени цели.</p>',
      examples: [
        { h: 'Привести тарифы к новому списку', write: true, setup: TARIFF,
          sql: `MERGE INTO Tariffs AS t
USING TariffsNew AS s
   ON t.Code = s.Code
WHEN MATCHED AND (t.Price <> s.Price OR t.Title <> s.Title) THEN
    UPDATE SET Price = s.Price, Title = s.Title
WHEN NOT MATCHED THEN
    INSERT (Code, Title, Price) VALUES (s.Code, s.Title, s.Price)
WHEN NOT MATCHED BY SOURCE THEN
    DELETE
OUTPUT $action, ISNULL(inserted.Code, deleted.Code) AS Code, deleted.Price AS OldPrice, inserted.Price AS NewPrice;

SELECT * FROM Tariffs;`,
          note: 'Тариф CARD не изменился, поэтому в отчёте <code>OUTPUT</code> его нет.' },
        { h: 'Повтор в источнике', write: true, expectError: true, setup: TARIFF,
          sql: `MERGE INTO Tariffs AS t
USING (VALUES ('SMS', 70), ('SMS', 80)) AS s (Code, Price)
   ON t.Code = s.Code
WHEN MATCHED THEN UPDATE SET Price = s.Price;` }
      ],
      tips: ['<code>WHEN NOT MATCHED BY SOURCE THEN DELETE</code> удалит всё, чего нет в источнике. Загрузили файл за один день — потеряете остальные дни. Ограничьте условием: <code>AND t.LoadDate = @d</code>.', 'Для простого «обновить или вставить» две команды <code>UPDATE</code> и <code>INSERT</code> читаются легче и часто работают быстрее.', '<code>@@ROWCOUNT</code> после <code>MERGE</code> — сумма всех трёх действий.'],
      see: ['upsert', 'output-clause', 'update-from', 'insert-select', 'err-8672', 'err-10713'], lesson: 'm17l2',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/merge-transact-sql'
    },
    {
      id: 'output-clause', cat: 'dml', order: 11, title: 'OUTPUT', aka: ['что изменилось', 'inserted deleted', 'вернуть изменённые строки', 'получить новые номера'],
      short: 'Возвращает строки, которые команда добавила, изменила или удалила',
      syntax: `INSERT INTO таблица (…) OUTPUT inserted.столбец VALUES (…);
UPDATE таблица SET … OUTPUT deleted.столбец, inserted.столбец WHERE …;
DELETE FROM таблица OUTPUT deleted.* WHERE …;

-- не показать, а записать
OUTPUT deleted.столбец INTO таблица_или_@переменная [(столбцы)]`,
      params: [
        ['inserted', 'строка после изменения. Есть у INSERT, UPDATE, MERGE'],
        ['deleted', 'строка до изменения. Есть у UPDATE, DELETE, MERGE'],
        ['INTO', 'сохранить строки в таблицу, #временную таблицу или @табличную переменную'],
        ['$action', 'только в MERGE: какое действие выполнено']
      ],
      body: '<p>Так узнают номера сразу всех добавленных строк: <code>SCOPE_IDENTITY()</code> вернёт только последний. И так сохраняют удалённое в архив — одной командой, без риска, что между чтением и удалением что-то поменяется.</p><p>Порядок строк в <code>OUTPUT</code> не гарантирован.</p>',
      examples: [
        { h: 'Перенести в архив и удалить', write: true, setup: REQ3 + `
CREATE TABLE RequestsArchive (RequestID int, ClientID int, Topic nvarchar(50), Status nvarchar(20));`,
          sql: `DELETE FROM Requests
OUTPUT deleted.RequestID, deleted.ClientID, deleted.Topic, deleted.Status
INTO RequestsArchive (RequestID, ClientID, Topic, Status)
WHERE Status = N'Закрыта';

SELECT * FROM RequestsArchive;` },
        { h: 'Номера всех добавленных строк', write: true, setup: REQ,
          sql: `DECLARE @new TABLE (RequestID int, ClientID int);

INSERT INTO Requests (ClientID, Topic)
OUTPUT inserted.RequestID, inserted.ClientID INTO @new
SELECT TOP (3) ClientID, N'Карта' FROM Clients ORDER BY ClientID;

SELECT * FROM @new;` },
        { h: 'Было и стало', write: true,
          sql: `UPDATE Loans
SET InterestRate = InterestRate - 1
OUTPUT inserted.LoanID, deleted.InterestRate AS WasRate, inserted.InterestRate AS NowRate
WHERE ProductID = 2 AND Status = N'Активен';` }
      ],
      tips: ['Если у таблицы есть включённый триггер на эту операцию, <code>OUTPUT</code> без <code>INTO</code> даст ошибку 334. Пишите <code>OUTPUT … INTO</code>.', 'Таблица для <code>INTO</code> не может иметь триггеров и участвовать во внешних ключах.'],
      see: ['insert', 'update', 'delete', 'merge', 'scope-identity', 'err-334'], lesson: 'm16l4',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/output-clause-transact-sql'
    },
    {
      id: 'bulk-insert', cat: 'dml', order: 12, title: 'BULK INSERT', aka: ['загрузить файл', 'импорт CSV', 'загрузка из текста', 'большой файл'],
      short: 'Загружает в таблицу строки из текстового файла или CSV',
      syntax: `BULK INSERT таблица
FROM 'путь_к_файлу'
WITH (
    FORMAT = 'CSV',             -- с версии 2017: понимает кавычки
    FIRSTROW = 2,               -- пропустить заголовок
    FIELDTERMINATOR = ';',
    ROWTERMINATOR = '0x0a',
    CODEPAGE = '65001',         -- UTF-8
    TABLOCK,
    BATCHSIZE = 50000,
    MAXERRORS = 0,
    ERRORFILE = 'путь_для_плохих_строк'
);`,
      params: [
        ['FROM', 'путь видит сервер, а не ваш компьютер. Файл с рабочей станции указывают сетевым путём <code>\\\\сервер\\папка\\файл.csv</code>'],
        ['FIRSTROW', 'с какой строки начать. Значение 2 пропускает заголовок'],
        ['FIELDTERMINATOR', 'разделитель столбцов. По умолчанию — табуляция'],
        ['ROWTERMINATOR', 'конец строки. По умолчанию <code>\\r\\n</code>. Файлам из Linux нужно <code>\'0x0a\'</code>'],
        ['CODEPAGE', 'кодировка: <code>65001</code> — UTF-8, <code>1251</code> — кириллица Windows'],
        ['BATCHSIZE', 'сколько строк в одной порции. Каждая порция — своя транзакция. Без параметра весь файл — одна'],
        ['MAXERRORS', 'сколько испорченных строк можно пропустить. По умолчанию 10'],
        ['CHECK_CONSTRAINTS, FIRE_TRIGGERS', 'проверять CHECK и внешние ключи, запускать триггеры. По умолчанию — нет'],
        ['KEEPIDENTITY, KEEPNULLS', 'взять номера IDENTITY из файла; пустое оставить NULL, а не заменить значением по умолчанию'],
        ['TABLOCK', 'заблокировать таблицу целиком: загрузка идёт быстрее']
      ],
      body: '<p>Нужны права <code>INSERT</code> на таблицу и <code>ADMINISTER BULK OPERATIONS</code> на сервер (их даёт роль <code>bulkadmin</code>).</p><p>Загружайте сначала в промежуточную таблицу, где все столбцы текстовые. Там проверьте и почистите значения, а потом перенесите в рабочую через <code>INSERT … SELECT</code> с <code>TRY_CONVERT</code>.</p>',
      examples: [
        { h: 'Файл с заголовком', write: true,
          sql: `CREATE TABLE dbo.PaymentsRaw (
    PaymentID nvarchar(100), AccountID nvarchar(100), PayDate nvarchar(100),
    Amount nvarchar(100), Note nvarchar(200)
);

BULK INSERT dbo.PaymentsRaw
FROM 'C:\\Data\\payments.csv'
WITH (FORMAT = 'CSV', FIRSTROW = 2, FIELDTERMINATOR = ';', CODEPAGE = '65001');

SELECT * FROM dbo.PaymentsRaw;`,
          note: 'Файл лежит на диске учебного сервера. Все столбцы текстовые: видно строку с «сто» вместо суммы и дату 2026-13-40.' },
        { h: 'Из общей папки', noRun: true,
          sql: `BULK INSERT dbo.PaymentsRaw
FROM '\\\\srv-files\\exchange\\payments_2026_11.csv'
WITH (FORMAT = 'CSV', FIRSTROW = 2, FIELDTERMINATOR = ';', ROWTERMINATOR = '0x0a', CODEPAGE = '65001', TABLOCK);` },
        { h: 'После загрузки: проверить и перенести', write: true,
          setup: `CREATE TABLE Payments (PaymentID int PRIMARY KEY, City nvarchar(50), Amount decimal(18, 2) NOT NULL, PayDate date NOT NULL);`,
          sql: `INSERT INTO Payments (PaymentID, City, Amount, PayDate)
SELECT r.RowID, TRIM(r.RawCity), c.Amount, c.PayDate
FROM ImportRaw r
CROSS APPLY (SELECT
    TRY_CONVERT(decimal(18, 2), REPLACE(REPLACE(r.RawAmount, ' ', ''), ',', '.')) AS Amount,
    COALESCE(TRY_CONVERT(date, r.RawDate, 23), TRY_CONVERT(date, r.RawDate, 104)) AS PayDate) AS c
WHERE c.Amount IS NOT NULL AND c.PayDate IS NOT NULL;

SELECT * FROM Payments;

SELECT RowID, RawAmount, RawDate
FROM ImportRaw
WHERE RowID NOT IN (SELECT PaymentID FROM Payments);`,
          note: 'Пробелы и запятые в суммах исправлены на ходу, даты приняты в двух форматах: 2026-01-15 и 15.01.2026. Первая таблица — что прошло, вторая — что нужно исправить вручную.' }
      ],
      tips: ['Ошибка 4860 или 4861 «файл не открывается» почти всегда значит, что до файла не дотягивается сервер: нет пути или прав у учётной записи службы.', 'Без <code>CHECK_CONSTRAINTS</code> внешние ключи и CHECK после загрузки помечаются как непроверенные. Проверьте их: <code>ALTER TABLE … WITH CHECK CHECK CONSTRAINT ALL</code>.'],
      see: ['openrowset-bulk', 'insert-select', 'batch-load', 'disable-constraint'], lesson: 'm17l1',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/bulk-insert-transact-sql'
    },
    {
      id: 'openrowset-bulk', cat: 'dml', order: 13, title: 'OPENROWSET', aka: ['прочитать файл запросом', 'OPENROWSET BULK', 'SINGLE_CLOB', 'файл как таблица'],
      short: 'Читает файл или чужой источник прямо в FROM, как таблицу',
      syntax: `-- файл целиком: одна строка, один столбец BulkColumn
SELECT BulkColumn
FROM OPENROWSET(BULK 'путь', SINGLE_CLOB) AS f;

-- файл построчно, с форматным файлом
SELECT f.*
FROM OPENROWSET(BULK 'путь', FORMATFILE = 'путь_формата') AS f;

-- другой источник через поставщика OLE DB
SELECT *
FROM OPENROWSET('MSOLEDBSQL', 'Server=srv2;Trusted_Connection=yes;', 'SELECT …') AS r;`,
      params: [
        ['SINGLE_CLOB', 'весь файл как varchar(max)'],
        ['SINGLE_NCLOB', 'весь файл как nvarchar(max). Файл должен быть в UTF-16'],
        ['SINGLE_BLOB', 'весь файл как varbinary(max): картинки, документы, XML'],
        ['FORMATFILE', 'описание столбцов файла: имена, типы, разделители']
      ],
      body: '<p>В отличие от <code>BULK INSERT</code>, здесь результат можно сразу отфильтровать, соединить с таблицами и превратить типы. Права те же: <code>ADMINISTER BULK OPERATIONS</code>.</p><p>Запрос к другому источнику работает, только если администратор включил параметр <code>Ad Hoc Distributed Queries</code>. По умолчанию он выключен.</p>',
      examples: [
        { h: 'Прочитать файл целиком',
          sql: `SELECT f.BulkColumn AS FileText
FROM OPENROWSET(BULK 'C:\\Data\\rates.csv', SINGLE_CLOB) AS f;`,
          note: 'Одна строка, один столбец. Файл лежит на диске учебного сервера.' },
        { h: 'Разобрать строки файла прямо в запросе',
          sql: `SELECT s.ordinal AS LineNum, s.value AS Line
FROM OPENROWSET(BULK 'C:\\Data\\rates.csv', SINGLE_CLOB) AS f
CROSS APPLY STRING_SPLIT(REPLACE(f.BulkColumn, CHAR(13), ''), CHAR(10), 1) AS s
WHERE s.ordinal > 1 AND s.value <> '';` },
        { h: 'Загрузить JSON-файл', noRun: true,
          sql: `INSERT INTO dbo.Rates (RateDate, Currency, Rate)
SELECT j.RateDate, j.Currency, j.Rate
FROM OPENROWSET(BULK 'D:\\exchange\\rates.json', SINGLE_CLOB) AS f
CROSS APPLY OPENJSON(f.BulkColumn)
     WITH (RateDate date, Currency char(3), Rate decimal(10, 4)) AS j;` },
        { h: 'Положить документ в таблицу', noRun: true,
          sql: `INSERT INTO dbo.Documents (Title, Body)
SELECT N'Договор 15', f.BulkColumn
FROM OPENROWSET(BULK 'D:\\docs\\15.pdf', SINGLE_BLOB) AS f;` }
      ],
      tips: ['<code>SINGLE_CLOB</code> читает файл в кодовой странице базы, и русские буквы из UTF-8 испортятся. XML берите как <code>SINGLE_BLOB</code> и преобразуйте в тип <code>xml</code>, а JSON сохраните в UTF-16 и берите <code>SINGLE_NCLOB</code>.', 'После скобок обязателен псевдоним: <code>AS f</code>.'],
      see: ['bulk-insert', 'openjson', 'xml-nodes'], lesson: 'm17l1',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/openrowset-bulk-transact-sql'
    },
    {
      id: 'identity', cat: 'dml', order: 14, title: 'IDENTITY', aka: ['автонумерация', 'счётчик', 'автоинкремент', 'auto increment', 'порядковый номер'],
      short: 'Столбец, в который сервер сам ставит следующий номер',
      syntax: `столбец int IDENTITY [(начало, шаг)] [NOT NULL]

-- посмотреть и поправить счётчик
DBCC CHECKIDENT ('таблица', NORESEED);
DBCC CHECKIDENT ('таблица', RESEED, новое_значение);`,
      params: [
        ['начало, шаг', 'первое число и прибавка. По умолчанию (1, 1)'],
        ['тип', '<code>tinyint</code>, <code>smallint</code>, <code>int</code>, <code>bigint</code> или <code>decimal(p, 0)</code>'],
        ['RESEED', 'установить счётчик. Следующая строка получит это число плюс шаг. Если таблица новая или очищена через TRUNCATE — само это число']
      ],
      body: '<p>В таблице может быть только один такой столбец. Номера уникальны сами по себе не гарантированно: уникальность обеспечивает первичный ключ.</p><p>Пропуски в номерах — норма. Номер расходуется, даже если вставка не удалась или транзакция откатилась, а после аварийной остановки сервера может пропасть целая пачка заранее взятых номеров.</p>',
      examples: [
        { h: 'Счётчик и пропуск после отката', write: true, setup: REQ,
          sql: `INSERT INTO Requests (ClientID, Topic) VALUES (1, N'Первая');

BEGIN TRAN;
INSERT INTO Requests (ClientID, Topic) VALUES (2, N'Отменённая');
ROLLBACK;

INSERT INTO Requests (ClientID, Topic) VALUES (3, N'Третья');

SELECT RequestID, Topic FROM Requests;`,
          note: 'Номер 2 израсходован отменённой вставкой и больше не появится.' },
        { h: 'Начать с другого числа', write: true,
          sql: `CREATE TABLE Contracts (ContractNo int IDENTITY(26000, 10) PRIMARY KEY, Title nvarchar(50));

INSERT INTO Contracts (Title) VALUES (N'Аренда'), (N'Охрана');

SELECT * FROM Contracts;` },
        { h: 'Проверить и сдвинуть счётчик', write: true, setup: REQ3,
          sql: `DBCC CHECKIDENT ('dbo.Requests', NORESEED);

DBCC CHECKIDENT ('dbo.Requests', RESEED, 1000);
INSERT INTO Requests (ClientID, Topic) VALUES (9, N'После сдвига');

SELECT RequestID, Topic FROM Requests;` }
      ],
      tips: ['Не показывайте этот номер клиентам как «номер документа без пропусков»: пропуски будут обязательно.', 'Добавить свойство <code>IDENTITY</code> существующему столбцу нельзя — только новому.', 'Тип <code>int</code> заканчивается на 2 147 483 647. Для таблиц с миллиардами строк сразу берите <code>bigint</code>.'],
      see: ['identity-insert', 'scope-identity', 'next-value-for', 'primary-key'], lesson: 'm17l3',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/create-table-transact-sql-identity-property'
    },
    {
      id: 'identity-insert', cat: 'dml', order: 15, title: 'SET IDENTITY_INSERT', aka: ['вставить свой номер', 'явное значение в IDENTITY', 'перенос с сохранением номеров'],
      short: 'Временно разрешает вставлять в столбец IDENTITY свои номера',
      syntax: `SET IDENTITY_INSERT таблица ON;
INSERT INTO таблица (НомерСтолбец, …) VALUES (…);
SET IDENTITY_INSERT таблица OFF;`,
      params: [
        ['ON', 'номера указываете вы. Список столбцов в INSERT обязателен'],
        ['OFF', 'номера снова ставит сервер']
      ],
      body: '<p>Нужно, когда переносят данные между базами и номера должны сохраниться. Без этой настройки явный номер даёт ошибку 544.</p><p>Настройка действует только в текущем сеансе и только для одной таблицы сразу. Если вставленный номер больше текущего счётчика, счётчик сам передвинется вперёд.</p>',
      examples: [
        { h: 'Перенести строку с её номером', write: true, setup: REQ,
          sql: `SET IDENTITY_INSERT Requests ON;
INSERT INTO Requests (RequestID, ClientID, Topic) VALUES (500, 1, N'Перенесённая');
SET IDENTITY_INSERT Requests OFF;

INSERT INTO Requests (ClientID, Topic) VALUES (2, N'Обычная');

SELECT RequestID, Topic FROM Requests;` },
        { h: 'Без настройки', write: true, setup: REQ, expectError: true,
          sql: `INSERT INTO Requests (RequestID, ClientID, Topic) VALUES (7, 1, N'Своя');`,
          note: 'Ошибка 544.' }
      ],
      tips: ['Не забудьте вернуть <code>OFF</code>: пока включено, обычные вставки без номера не пройдут (ошибка 545).', 'Нужно быть владельцем таблицы или иметь право <code>ALTER</code> на неё.'],
      see: ['identity', 'insert', 'bulk-insert', 'err-544', 'err-545'], lesson: 'm17l3',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/set-identity-insert-transact-sql'
    },
    {
      id: 'scope-identity', cat: 'dml', order: 16, title: 'SCOPE_IDENTITY, @@IDENTITY, IDENT_CURRENT', aka: ['последний номер', 'номер вставленной строки', 'last insert id'],
      short: 'Какой номер IDENTITY выдан последним',
      syntax: `SCOPE_IDENTITY()
@@IDENTITY
IDENT_CURRENT('таблица')`,
      params: [
        ['SCOPE_IDENTITY()', 'последний номер в вашем сеансе и в этом же скрипте, процедуре или триггере. Обычно нужен именно он'],
        ['@@IDENTITY', 'последний номер в вашем сеансе, но и из триггера тоже: может вернуть номер чужой таблицы'],
        ['IDENT_CURRENT(…)', 'последний номер в указанной таблице, кто бы его ни получил']
      ],
      body: '<p>Все три возвращают <code>numeric(38, 0)</code>. Если в сеансе ещё не было вставок с <code>IDENTITY</code>, первые две дадут <code>NULL</code>.</p>',
      examples: [
        { h: 'Связать новую заявку с её историей', write: true, setup: REQ + `
CREATE TABLE RequestLog (LogID int IDENTITY(1000, 1) PRIMARY KEY, RequestID int NOT NULL, Note nvarchar(100));`,
          sql: `DECLARE @id int;

INSERT INTO Requests (ClientID, Topic) VALUES (1, N'Карта');
SET @id = SCOPE_IDENTITY();

INSERT INTO RequestLog (RequestID, Note) VALUES (@id, N'Заявка создана');

SELECT @id AS NewRequest;
SELECT * FROM RequestLog;` },
        { h: 'Почему не @@IDENTITY', write: true, setup: REQ + `
CREATE TABLE RequestLog (LogID int IDENTITY(1000, 1) PRIMARY KEY, RequestID int NOT NULL);
GO
CREATE TRIGGER trg_Requests_Log ON Requests AFTER INSERT AS
INSERT INTO RequestLog (RequestID) SELECT RequestID FROM inserted;`,
          sql: `INSERT INTO Requests (ClientID, Topic) VALUES (1, N'Карта');

SELECT SCOPE_IDENTITY() AS ScopeId, @@IDENTITY AS LastId, IDENT_CURRENT('Requests') AS TableId;`,
          note: 'Триггер записал строку в журнал, и <code>@@IDENTITY</code> вернул номер журнала — 1000, а не номер заявки.' }
      ],
      tips: ['Добавляете несколько строк сразу — берите <code>OUTPUT inserted.RequestID</code>: он вернёт все номера.', '<code>MAX(RequestID)</code> для этой цели не годится: между вставкой и чтением успеет вклиниться другой сеанс.'],
      see: ['identity', 'output-clause', 'trigger-after'], lesson: 'm17l3',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/scope-identity-transact-sql'
    },
    {
      id: 'next-value-for', cat: 'dml', order: 17, title: 'NEXT VALUE FOR', aka: ['следующий номер', 'последовательность', 'SEQUENCE', 'общая нумерация'],
      short: 'Берёт следующее число из последовательности SEQUENCE',
      syntax: `NEXT VALUE FOR последовательность [OVER (ORDER BY столбец)]`,
      params: [
        ['OVER (ORDER BY …)', 'в каком порядке раздать номера строкам запроса']
      ],
      body: '<p>Последовательность — отдельный счётчик, не привязанный к таблице. Поэтому номер можно узнать до вставки, а одна нумерация может быть общей для нескольких таблиц.</p><p>Как и у <code>IDENTITY</code>, взятый номер не возвращается при откате: пропуски возможны.</p>',
      examples: [
        { h: 'Общая нумерация двух таблиц', write: true,
          setup: `CREATE SEQUENCE DocNo AS int START WITH 100 INCREMENT BY 1;
CREATE TABLE Incoming (DocNo int PRIMARY KEY, Title nvarchar(50));
CREATE TABLE Outgoing (DocNo int PRIMARY KEY DEFAULT (NEXT VALUE FOR DocNo), Title nvarchar(50));`,
          sql: `INSERT INTO Incoming (DocNo, Title) VALUES (NEXT VALUE FOR DocNo, N'Письмо от НБКР');
INSERT INTO Outgoing (Title) VALUES (N'Ответ');
INSERT INTO Incoming (DocNo, Title) VALUES (NEXT VALUE FOR DocNo, N'Запрос клиента');

SELECT N'входящий' AS Kind, * FROM Incoming
UNION ALL
SELECT N'исходящий', * FROM Outgoing
ORDER BY DocNo;` },
        { h: 'Номер до вставки', write: true, setup: `CREATE SEQUENCE DocNo AS int START WITH 1;`,
          sql: `DECLARE @n int = NEXT VALUE FOR DocNo;

SELECT CONCAT('KG-2026-', FORMAT(@n, '00000')) AS ContractNo;` }
      ],
      tips: ['Нельзя использовать вместе с <code>DISTINCT</code>, <code>UNION</code> и <code>UNION ALL</code>, <code>TOP</code>, в <code>WHERE</code>, в <code>CASE</code> и <code>ISNULL</code>, внутри подзапроса и CTE.', 'Нужна пачка номеров — <code>sys.sp_sequence_get_range</code> забирает диапазон одним вызовом.'],
      see: ['create-sequence', 'identity', 'default-constraint'], lesson: 'm17l3', since: '2012',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/next-value-for-transact-sql'
    },
    {
      id: 'rowcount', cat: 'dml', order: 18, title: '@@ROWCOUNT', aka: ['сколько строк затронуто', 'количество изменённых строк', 'ROWCOUNT_BIG'],
      short: 'Сколько строк затронула предыдущая команда',
      syntax: `@@ROWCOUNT
ROWCOUNT_BIG()`,
      params: [
        ['@@ROWCOUNT', 'число типа <code>int</code>'],
        ['ROWCOUNT_BIG()', 'то же самое, но <code>bigint</code> — для команд больше двух миллиардов строк']
      ],
      body: '<p>Значение живёт до следующей команды: любой <code>PRINT</code>, <code>SET</code> настройки или <code>IF</code> его сбрасывает. Нужно несколько раз — сразу сохраните в переменную.</p>',
      examples: [
        { h: 'Проверить, что изменилась ровно одна строка', write: true,
          sql: `DECLARE @rows int;

BEGIN TRAN;
UPDATE Clients SET Phone = '+996700000000' WHERE ClientID = 5;
SET @rows = @@ROWCOUNT;

IF @rows = 1
BEGIN
    COMMIT;
    PRINT N'Сохранено';
END
ELSE
BEGIN
    ROLLBACK;
    PRINT CONCAT(N'Отменено, строк: ', @rows);
END;`,
          note: 'Поменяйте условие на <code>City = N\'Ош\'</code> — изменение отменится.' },
        { h: 'Сбрасывается следующей же командой', write: true,
          sql: `UPDATE Branches SET City = City;
PRINT N'Готово';
SELECT @@ROWCOUNT AS AfterPrint;`,
          note: 'Филиалов восемь, но ответ — 0: его сбросил <code>PRINT</code>.' }
      ],
      tips: ['<code>SET NOCOUNT ON</code> прячет сообщения «затронуто строк», но <code>@@ROWCOUNT</code> продолжает работать.'],
      see: ['update', 'set-nocount', 'batch-load', 'safe-change'], lesson: 'm16l4',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/rowcount-transact-sql'
    },
    {
      id: 'delete-duplicates', cat: 'dml', order: 19, title: 'Удалить повторы', aka: ['дубли', 'дубликаты', 'оставить одну строку', 'ROW_NUMBER DELETE'],
      short: 'Как оставить по одной строке из каждой группы одинаковых',
      syntax: `WITH d AS (
    SELECT *, ROW_NUMBER() OVER (
               PARTITION BY столбцы_повтора   -- что считаем одинаковым
               ORDER BY что_оставить_первым) AS rn
    FROM таблица
)
DELETE FROM d
WHERE rn > 1;`,
      params: [
        ['PARTITION BY', 'столбцы, по которым строки считаются повторами'],
        ['ORDER BY', 'первая строка в этом порядке останется: например, самая новая или с меньшим номером'],
        ['DELETE FROM d', 'удаление через CTE убирает строки из самой таблицы']
      ],
      examples: [
        { h: 'Сначала посмотреть', setup: DUPS,
          sql: `SELECT Phone, COUNT(*) AS Cnt, MIN(LeadID) AS KeepID
FROM Leads
GROUP BY Phone
HAVING COUNT(*) > 1;` },
        { h: 'Удалить, оставив первую запись', write: true, setup: DUPS,
          sql: `WITH d AS (
    SELECT LeadID, ROW_NUMBER() OVER (PARTITION BY Phone ORDER BY LeadID) AS rn
    FROM Leads
)
DELETE FROM d
WHERE rn > 1;

SELECT * FROM Leads;` },
        { h: 'Не пустить повторы снова', write: true, expectError: true,
          setup: DUPS + `
WITH d AS (SELECT ROW_NUMBER() OVER (PARTITION BY Phone ORDER BY LeadID) AS rn FROM Leads) DELETE FROM d WHERE rn > 1;`,
          sql: `ALTER TABLE Leads ADD CONSTRAINT UQ_Leads_Phone UNIQUE (Phone);

INSERT INTO Leads (Phone, FullName) VALUES ('+996555000002', N'Ким А.');`,
          note: 'Ограничение <code>UNIQUE</code> отклонило повтор: ошибка 2627.' }
      ],
      tips: ['Проверьте запрос, заменив <code>DELETE FROM d</code> на <code>SELECT * FROM d</code>.', 'На удаляемые строки могут ссылаться другие таблицы. Сначала переведите ссылки на строку, которая останется.'],
      see: ['delete', 'unique-constraint', 'unique-index', 'err-2627', 'row-number'], lesson: 'm16l3',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/row-number-transact-sql'
    },
    {
      id: 'upsert', cat: 'dml', order: 20, title: 'Обновить или вставить', aka: ['upsert', 'добавить или изменить', 'INSERT ON DUPLICATE KEY', 'если есть — обновить'],
      short: 'Строка есть — изменить её, нет — добавить',
      syntax: `BEGIN TRAN;

UPDATE таблица WITH (UPDLOCK, SERIALIZABLE)
SET столбец = @значение
WHERE ключ = @ключ;

IF @@ROWCOUNT = 0
    INSERT INTO таблица (ключ, столбец) VALUES (@ключ, @значение);

COMMIT;`,
      params: [
        ['UPDLOCK, SERIALIZABLE', 'держат место за ключом до конца транзакции: второй сеанс подождёт и не вставит такой же']
      ],
      body: '<p>Без подсказок возможна гонка: два сеанса одновременно не нашли строку, оба вставляют, и один получает ошибку 2627. Для ручных скриптов это не важно, для программы с многими пользователями — важно.</p><p>Для списка строк порядок такой же: сначала <code>UPDATE … FROM</code>, потом <code>INSERT … WHERE NOT EXISTS</code>. Либо один <code>MERGE</code>.</p>',
      examples: [
        { h: 'Одна строка', write: true, setup: TARIFF,
          sql: `DECLARE @Code varchar(10) = 'SAFE', @Price decimal(10, 2) = 950;

BEGIN TRAN;
UPDATE Tariffs WITH (UPDLOCK, SERIALIZABLE)
SET Price = @Price
WHERE Code = @Code;

IF @@ROWCOUNT = 0
    INSERT INTO Tariffs (Code, Title, Price) VALUES (@Code, N'Новый тариф', @Price);
COMMIT;

SELECT * FROM Tariffs;`,
          note: 'Поставьте код <code>\'SMS\'</code>: строка обновится, а новая не появится.' },
        { h: 'Список строк', write: true, setup: TARIFF,
          sql: `BEGIN TRAN;

UPDATE t
SET t.Title = n.Title, t.Price = n.Price
FROM Tariffs t JOIN TariffsNew n ON n.Code = t.Code;

INSERT INTO Tariffs (Code, Title, Price)
SELECT n.Code, n.Title, n.Price
FROM TariffsNew n
WHERE NOT EXISTS (SELECT 1 FROM Tariffs t WHERE t.Code = n.Code);

COMMIT;

SELECT * FROM Tariffs;` }
      ],
      tips: ['У таблицы должен быть первичный или уникальный ключ. Без него от повторов не спасёт никакая запись.'],
      see: ['merge', 'update-from', 'lock-hints', 'isolation-levels', 'err-2627'], lesson: 'm17l2',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/merge-transact-sql'
    },
    {
      id: 'batch-load', cat: 'dml', order: 21, title: 'Менять и загружать порциями', aka: ['по частям', 'пачками', 'удалить много строк', 'batch', 'большое удаление'],
      short: 'Как изменить миллионы строк, не заблокировав таблицу и не раздув журнал',
      syntax: `DECLARE @n int = 1;

WHILE @n > 0
BEGIN
    DELETE TOP (5000) FROM таблица
    WHERE условие;

    SET @n = @@ROWCOUNT;
END;`,
      params: [
        ['TOP (5000)', 'размер порции. Обычно от одной до десяти тысяч строк'],
        ['@@ROWCOUNT', 'когда менять больше нечего, вернёт 0 и цикл закончится']
      ],
      body: '<p>Одна огромная команда держит блокировки до самого конца, а при ошибке откатывается так же долго, как работала. К тому же, когда одна команда берёт около 5000 блокировок на таблицу, сервер может заблокировать таблицу целиком (эскалация).</p><p>Порции — это отдельные короткие транзакции: другие успевают поработать между ними, а в журнале освобождается место. В модели восстановления FULL для этого нужны копии журнала.</p>',
      examples: [
        { h: 'Удалить старые операции порциями', write: true,
          sql: `DECLARE @n int = 1, @total int = 0;

WHILE @n > 0
BEGIN
    DELETE TOP (1000) FROM Transactions
    WHERE TransDate < '20250401';

    SET @n = @@ROWCOUNT;
    SET @total += @n;
    PRINT CONCAT(N'Удалено: ', @n);
END;

SELECT @total AS TotalDeleted;` },
        { h: 'Перенос порциями по ключу', write: true,
          setup: `SELECT * INTO TransArchive FROM Transactions WHERE 1 = 0;`,
          sql: `DECLARE @from int = 500000, @step int = 2000, @max int = (SELECT MAX(TransactionID) FROM Transactions);

WHILE @from <= @max
BEGIN
    INSERT INTO TransArchive
    SELECT * FROM Transactions
    WHERE TransactionID > @from AND TransactionID <= @from + @step;

    SET @from += @step;
END;

SELECT COUNT(*) AS Copied FROM TransArchive;` }
      ],
      tips: ['По столбцу из условия нужен индекс, иначе каждая порция будет заново читать всю таблицу.', 'Между порциями можно дать серверу передохнуть: <code>WAITFOR DELAY \'00:00:01\'</code>.', 'Не оборачивайте весь цикл в одну транзакцию: тогда смысл порций теряется.'],
      see: ['delete', 'rowcount', 'lock-escalation', 'while', 'top'], lesson: 'm17l1',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/top-transact-sql'
    },
    {
      id: 'safe-change', cat: 'dml', order: 22, title: 'Как менять данные безопасно', aka: ['проверить перед изменением', 'отменить изменение', 'случайно обновил всё', 'страховка'],
      short: 'Порядок действий, чтобы не испортить рабочую базу',
      body: '<ol><li>Напишите <code>SELECT</code> с будущим условием. Посмотрите строки и их количество.</li><li>Сохраните копию: <code>SELECT … INTO Accounts_20261102</code>.</li><li>Откройте транзакцию: <code>BEGIN TRAN</code>.</li><li>Выполните изменение, проверьте <code>@@ROWCOUNT</code> и посмотрите на результат.</li><li>Всё верно — <code>COMMIT</code>. Нет — <code>ROLLBACK</code>.</li></ol><p>Пока транзакция открыта, изменённые строки заблокированы для других. Не уходите на обед между шагами 3 и 5.</p>',
      examples: [
        { h: 'Проверка внутри транзакции', write: true,
          sql: `BEGIN TRAN;

UPDATE Employees
SET Salary = Salary * 1.10
WHERE BranchID = 4;

SELECT @@ROWCOUNT AS Changed;

SELECT FullName, Salary FROM Employees WHERE BranchID = 4;

ROLLBACK;  -- всё верно — замените на COMMIT

SELECT FullName, Salary AS SalaryNow FROM Employees WHERE BranchID = 4;`,
          note: 'Изменились четыре строки, как и ожидали. Пример заканчивается <code>ROLLBACK</code>, поэтому последняя таблица показывает прежние оклады.' },
        { h: 'Вернуть значения из копии', write: true,
          setup: `SELECT AccountID, Balance INTO Accounts_copy FROM Accounts;
UPDATE Accounts SET Balance = 0;`,
          sql: `UPDATE a
SET a.Balance = c.Balance
FROM Accounts a
JOIN Accounts_copy c ON c.AccountID = a.AccountID
WHERE a.Balance <> c.Balance;

SELECT SUM(Balance) AS Restored FROM Accounts WHERE Currency = 'KGS';` }
      ],
      tips: ['Без открытой транзакции отменить команду нельзя: каждая сохраняется сразу. Останется только копия таблицы или восстановление из резервной копии.', 'В SSMS включите цветную полосу соединения для рабочего сервера: меньше шансов перепутать окна.', 'Проверить, не забыли ли закрыть транзакцию: <code>SELECT @@TRANCOUNT</code> — должно быть 0.'],
      see: ['update', 'delete', 'begin-transaction', 'select-into'], lesson: 'm16l4',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/begin-transaction-transact-sql'
    }
  ]);
})();
