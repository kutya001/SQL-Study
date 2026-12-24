/* Справочник, раздел «Ошибки по номерам», часть 3: ошибки 8000 и выше, вход на сервер.
   Формат описан в _docs.js: в syntax — текст сообщения. Проверка: node tools/validate-docs.js errors */
(function () {
  'use strict';
  var BASE = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/errors-events/';
  // Общие поля статьи. page — страница общего списка, если у ошибки нет своей (own)
  function E(n, page, d) {
    d.id = 'err-' + n; d.cat = 'errors'; d.title = 'Ошибка ' + n;
    d.link = /^t-sql|^database/.test(page) ? 'https://learn.microsoft.com/ru-ru/sql/' + page : BASE + (page === 'own' ? 'mssqlserver-' + n + '-database-engine-error' : 'database-engine-events-and-errors-' + page);
    DOCS.add(d);
  }

  E(8101, '8000-to-8999', { aka: ['IDENTITY без списка столбцов', 'An explicit value for the identity column in table can only be specified when a column list is used'], short: 'INSERT без списка столбцов дал значение и для IDENTITY',
    syntax: 'Явное значение для столбца идентификаторов в таблице "Requests" может быть указано только тогда, когда используется список столбцов, а параметр IDENTITY_INSERT имеет значение ON.',
    body: '<p>Частая причина — копирование <code>INSERT INTO Archive SELECT * FROM Requests</code>, где в обеих таблицах есть <code>IDENTITY</code>. Перечислите столбцы и решите, нужны ли старые номера.</p>',
    examples: [
      { h: 'Копия через звёздочку', write: true, expectError: true, setup: `CREATE TABLE Requests (RequestID int IDENTITY PRIMARY KEY, Txt nvarchar(50));\nCREATE TABLE RequestsArchive (RequestID int IDENTITY PRIMARY KEY, Txt nvarchar(50));\nINSERT INTO Requests (Txt) VALUES (N'Справка');`, sql: 'INSERT INTO RequestsArchive SELECT * FROM Requests;' },
      { h: 'Со старыми номерами', write: true, setup: `CREATE TABLE Requests (RequestID int IDENTITY PRIMARY KEY, Txt nvarchar(50));\nCREATE TABLE RequestsArchive (RequestID int IDENTITY PRIMARY KEY, Txt nvarchar(50));\nINSERT INTO Requests (Txt) VALUES (N'Справка');`, sql: `SET IDENTITY_INSERT RequestsArchive ON;
INSERT INTO RequestsArchive (RequestID, Txt) SELECT RequestID, Txt FROM Requests;
SET IDENTITY_INSERT RequestsArchive OFF;
SELECT * FROM RequestsArchive;` }
    ],
    tips: ['В таблице-архиве <code>IDENTITY</code> обычно не нужен: сделайте столбец простым <code>int</code>.'],
    see: ['err-544', 'err-545', 'ident-current'], lesson: 'm17l3' });

  E(8111, '8000-to-8999', { aka: ['первичный ключ и NULL', 'Cannot define PRIMARY KEY constraint on nullable column'], short: 'Первичный ключ создают на столбце, который допускает NULL',
    syntax: 'Не удается определить ограничение PRIMARY KEY на столбце, допускающем значения NULL, в таблице "Shops".',
    examples: [
      { h: 'Столбец допускает NULL', write: true, expectError: true, setup: 'CREATE TABLE Shops (ShopID int NULL, Title nvarchar(50));', sql: 'ALTER TABLE Shops ADD CONSTRAINT PK_Shops PRIMARY KEY (ShopID);' },
      { h: 'Сначала NOT NULL', write: true, setup: 'CREATE TABLE Shops (ShopID int NULL, Title nvarchar(50));', sql: `ALTER TABLE Shops ALTER COLUMN ShopID int NOT NULL;
GO
ALTER TABLE Shops ADD CONSTRAINT PK_Shops PRIMARY KEY (ShopID);` }
    ],
    tips: ['<code>GO</code> между двумя <code>ALTER TABLE</code> нужен, чтобы второй увидел уже изменённый столбец.'],
    see: ['err-1779', 'err-1776', 'null-type'], lesson: 'm19l1' });

  E(8114, '8000-to-8999', { aka: ['ошибка преобразования типа varchar к numeric', 'Error converting data type varchar to numeric', 'nvarchar to float'], short: 'Текст не удалось превратить в decimal, float или другой нецелый тип',
    syntax: 'Ошибка при преобразовании типа данных varchar к numeric.',
    body: '<p>То же, что 245, но для дробных чисел, и плохое значение в тексте не названо. Виноваты запятая вместо точки, пробел между тысячами, буквы. Ещё так бывает при вызове процедуры: в числовой параметр передали текст.</p>',
    examples: [
      { h: 'Запятая и пробел', expectError: true, sql: `SELECT CAST('2 000,75' AS decimal(10, 2)) AS X;` },
      { h: 'Найти плохие значения', sql: `SELECT RowID, RawAmount
FROM ImportRaw
WHERE RawAmount <> '' AND TRY_CAST(RawAmount AS decimal(12, 2)) IS NULL;` },
      { h: 'Почистить и преобразовать', sql: `SELECT RowID, TRY_CAST(REPLACE(REPLACE(RawAmount, ' ', ''), ',', '.') AS decimal(12, 2)) AS Amount
FROM ImportRaw
WHERE RowID IN (2, 4, 11);` }
    ],
    see: ['err-245', 'try-cast', 'replace', 'decimal'], lesson: 'm05l1' });

  E(8115, '8000-to-8999', { aka: ['арифметическое переполнение', 'Arithmetic overflow error converting expression to data type int', 'число не помещается'], short: 'Результат не помещается в тип: слишком большое число',
    syntax: 'Ошибка арифметического переполнения при преобразовании expression к типу данных int.',
    params: [
      ['SUM по int', 'сумма больше 2 147 483 647'],
      ['Умножение', 'оба числа <code>int</code>, и результат тоже <code>int</code>'],
      ['decimal(p, s)', 'цифр до запятой больше, чем p − s'],
      ['CAST в короткий тип', 'число не влезло в <code>varchar(5)</code> или <code>smallmoney</code>']
    ],
    examples: [
      { h: 'Произведение не влезло в int', expectError: true, sql: 'SELECT 1000000 * 5000 AS X;' },
      { h: 'Расширить тип до вычисления', sql: 'SELECT CAST(1000000 AS bigint) * 5000 AS X;', note: 'CAST(1000000 * 5000 AS bigint) не поможет: переполнение случится раньше преобразования.' }
    ],
    see: ['int', 'decimal', 'sum', 'err-220'], lesson: 'm18l2' });

  E(8117, '8000-to-8999', { aka: ['тип операнда недопустим для оператора', 'Operand data type is invalid for sum operator', 'сумма по тексту'], short: 'Для этого типа такое действие не определено: сумма текста, среднее дат',
    syntax: 'Тип данных операнда nvarchar недопустим для оператора sum.',
    params: [
      ['SUM, AVG', 'не считают текст, даты и <code>bit</code>'],
      ['дата * 2, дата / 2', 'смысла не имеет']
    ],
    examples: [
      { h: 'Сумма текстового столбца', expectError: true, sql: 'SELECT SUM(RawAmount) FROM ImportRaw;' },
      { h: 'Сначала число', sql: 'SELECT SUM(TRY_CAST(RawAmount AS decimal(12, 2))) AS Total FROM ImportRaw;' },
      { h: 'Средняя дата', sql: `SELECT DATEADD(day, AVG(DATEDIFF(day, '20000101', BirthDate)), '20000101') AS AvgBirthDate FROM Clients;`, note: 'Дату перевели в число дней, усреднили и вернули обратно.' }
    ],
    see: ['sum', 'bit', 'err-402'], lesson: 'm08l1' });

  E(8120, '8000-to-8999', { aka: ['столбец не содержится в GROUP BY', 'is invalid in the select list because it is not contained in either an aggregate function or the GROUP BY clause', '8121', '8127'], short: 'Столбец в SELECT не входит в GROUP BY и не посчитан агрегатом',
    syntax: 'Столбец "Clients.LastName" недопустим в списке выбора, поскольку он не содержится ни в агрегатной функции, ни в предложении GROUP BY.',
    params: [
      ['Нужен как признак группы', 'добавьте в <code>GROUP BY</code>'],
      ['Нужно одно значение', 'возьмите <code>MIN</code>, <code>MAX</code> или <code>STRING_AGG</code>'],
      ['Нужны все строки и итог', 'уберите <code>GROUP BY</code> и считайте через <code>OVER</code>'],
      ['8121, 8127', 'то же самое в <code>HAVING</code> и в <code>ORDER BY</code>']
    ],
    body: '<p>В группе «Ош» тридцать фамилий. Какую из них показать, сервер не знает и не угадывает.</p>',
    examples: [
      { h: 'Лишний столбец', expectError: true, sql: `SELECT City, LastName, COUNT(*) AS Cnt
FROM Clients
GROUP BY City;` },
      { h: 'Одно значение на группу', sql: `SELECT City, COUNT(*) AS Cnt, MIN(LastName) AS FirstByAlphabet
FROM Clients
GROUP BY City
ORDER BY Cnt DESC;` },
      { h: 'Все строки и итог рядом', sql: `SELECT TOP (4) LastName, City, COUNT(*) OVER (PARTITION BY City) AS InCity
FROM Clients
ORDER BY ClientID;` }
    ],
    see: ['group-by', 'over', 'string-agg', 'having'], lesson: 'm08l2' });

  E(8134, '8000-to-8999', { aka: ['деление на ноль', 'Divide by zero error encountered'], short: 'В знаменателе оказался ноль',
    syntax: 'Обнаружена ошибка: деление на ноль.',
    body: '<p>Оберните делитель в <code>NULLIF(x, 0)</code>: вместо ошибки получится <code>NULL</code>. Если в отчёте нужен ноль — сверху <code>ISNULL</code>. Одного <code>WHERE x &lt;&gt; 0</code> может не хватить: сервер вправе посчитать выражение раньше, чем проверит условие.</p>',
    examples: [
      { h: 'Пустые счета', expectError: true, sql: `SELECT AccountID, 1000 / Balance AS Share FROM Accounts;` },
      { h: 'NULL вместо ошибки', sql: `SELECT TOP (4) AccountID, Balance, 1000 / NULLIF(Balance, 0) AS Share
FROM Accounts
WHERE AccountID BETWEEN 1003 AND 1006
ORDER BY AccountID;` }
    ],
    see: ['nullif', 'operators', 'case'], lesson: 'm04l2' });

  E(8144, '8000-to-8999', { aka: ['слишком много аргументов', 'has too many arguments specified', '8146'], short: 'Процедуре или функции передали больше параметров, чем у неё есть',
    syntax: 'Для процедуры или функции ClientInfo указано слишком много аргументов.',
    body: '<p>Либо процедуру обновили, а программу — нет, либо вы обращаетесь к старой версии в другой базе. Если параметров нет совсем, номер другой — 8146.</p>',
    examples: [
      { h: 'Один лишний', write: true, expectError: true, setup: 'CREATE PROCEDURE ClientInfo @ClientID int AS SELECT LastName FROM Clients WHERE ClientID = @ClientID;', sql: "EXEC ClientInfo 15, N'Ош';" },
      { h: 'Какие параметры есть', write: true, setup: 'CREATE PROCEDURE ClientInfo @ClientID int AS SELECT LastName FROM Clients WHERE ClientID = @ClientID;', sql: `SELECT parameter_id, name, max_length FROM sys.parameters WHERE object_id = OBJECT_ID('dbo.ClientInfo');` }
    ],
    see: ['err-201', 'err-8145'], lesson: 'm22l1' });

  E(8145, '8000-to-8999', { aka: ['не является параметром процедуры', 'is not a parameter for procedure'], short: 'Имя параметра в вызове не совпадает с именем в процедуре',
    syntax: '@Client не является параметром процедуры ClientInfo.',
    examples: [
      { h: 'Имя не то', write: true, expectError: true, setup: 'CREATE PROCEDURE ClientInfo @ClientID int AS SELECT LastName FROM Clients WHERE ClientID = @ClientID;', sql: 'EXEC ClientInfo @Client = 15;' },
      { h: 'Исправлено', write: true, setup: 'CREATE PROCEDURE ClientInfo @ClientID int AS SELECT LastName FROM Clients WHERE ClientID = @ClientID;', sql: 'EXEC ClientInfo @ClientID = 15;' }
    ],
    tips: ['Имена параметров в вызове можно и не писать, но тогда порядок должен совпасть. С именами надёжнее.'],
    see: ['err-201', 'err-8144'], lesson: 'm22l1' });

  E(8152, '8000-to-8999', { aka: ['символьные данные могут быть усечены', 'String or binary data would be truncated', 'какой столбец'], short: 'Текст не помещается в столбец; в новых версиях вместо неё — 2628 с подробностями',
    syntax: 'Символьные или двоичные данные могут быть усечены.',
    body: '<p>Старая ошибка: не говорит ни столбец, ни значение. С SQL Server 2019 (уровень совместимости 150) приходит 2628, где всё названо. В SQL Server 2017 CU12 и 2016 SP2 CU6 подробности включают флагом трассировки 460.</p>',
    examples: [
      { h: 'Включить подробности на 2016 и 2017', write: true, sql: 'DBCC TRACEON (460, -1);' },
      { h: 'Найти длинные значения до загрузки', sql: `SELECT MAX(LEN(RawName)) AS MaxName, MAX(LEN(RawCity)) AS MaxCity, MAX(LEN(RawPhone)) AS MaxPhone
FROM ImportRaw;`, note: 'Сравните с размерами столбцов таблицы, куда загружаете.' }
    ],
    see: ['err-2628', 'len', 'varchar'], lesson: 'm16l1' });

  E(8155, '8000-to-8999', { aka: ['не указано имя столбца', 'No column name was specified for column'], short: 'У вычисления в подзапросе или CTE нет имени',
    syntax: 'Не указано имя столбца для столбца 2 в "t".',
    examples: [
      { h: 'COUNT(*) без имени', expectError: true, sql: `SELECT * FROM (SELECT City, COUNT(*) FROM Clients GROUP BY City) t;` },
      { h: 'Исправлено', sql: `SELECT TOP (3) t.City, t.Cnt
FROM (SELECT City, COUNT(*) AS Cnt FROM Clients GROUP BY City) t
ORDER BY t.Cnt DESC;` }
    ],
    tips: ['Имена можно дать и после псевдонима: <code>(SELECT City, COUNT(*) …) AS t (City, Cnt)</code>.'],
    see: ['alias', 'subquery', 'cte', 'err-1038'], lesson: 'm10l1' });

  E(8156, '8000-to-8999', { aka: ['столбец указан несколько раз', 'was specified multiple times for'], short: 'В подзапросе, CTE или представлении два столбца с одним именем',
    syntax: 'Столбец "ClientID" указан несколько раз для "t".',
    body: '<p>Виновата звёздочка после <code>JOIN</code>: общий ключ есть в обеих таблицах. Перечислите столбцы.</p>',
    examples: [
      { h: 'Звёздочка принесла два ClientID', expectError: true, sql: `SELECT * FROM (SELECT * FROM Clients c JOIN Accounts a ON a.ClientID = c.ClientID) t;` },
      { h: 'Исправлено', sql: `SELECT TOP (3) t.* FROM (
    SELECT c.ClientID, c.LastName, a.AccountID, a.Balance
    FROM Clients c JOIN Accounts a ON a.ClientID = c.ClientID
) t
ORDER BY t.AccountID;` }
    ],
    see: ['err-209', 'err-2705', 'alias'], lesson: 'm10l1' });

  E(8169, '8000-to-8999', { aka: ['преобразование в uniqueidentifier', 'Conversion failed when converting from a character string to uniqueidentifier'], short: 'Строка не похожа на GUID',
    syntax: 'Ошибка преобразования символьной строки в uniqueidentifier.',
    body: '<p>Правильный вид: 32 шестнадцатеричных символа с дефисами, 8-4-4-4-12. Лишние пробелы, буквы после F или обрезанная строка — ошибка.</p>',
    examples: [
      { h: 'Не GUID', expectError: true, sql: `SELECT CAST('счёт-15' AS uniqueidentifier);` },
      { h: 'Правильный вид', sql: `SELECT CAST('6F9619FF-8B86-D011-B42D-00C04FC964FF' AS uniqueidentifier) AS Id;` },
      { h: 'Проверка перед загрузкой', noRun: true, sql: `SELECT RawId FROM ImportTable WHERE TRY_CAST(RawId AS uniqueidentifier) IS NULL;` }
    ],
    see: ['uniqueidentifier', 'try-cast'], lesson: 'm17l3' });

  E(8178, '8000-to-8999', { aka: ['параметризованный запрос ожидает параметр', 'The parameterized query expects the parameter, which was not supplied', 'AddWithValue'], short: 'Программа отправила запрос с параметром, но значение не передала',
    syntax: 'Параметризованный запрос "(@City nvarchar(50))SELECT …" ожидает параметр "@City", который не был указан.',
    body: '<p>В .NET так бывает, когда значение параметра равно <code>null</code>: драйвер его просто не отправляет. Для пустого значения передавайте <code>DBNull.Value</code>.</p>',
    examples: [
      { h: 'В T-SQL: забыт последний параметр', expectError: true, sql: `EXEC sp_executesql N'SELECT COUNT(*) FROM Clients WHERE City = @City', N'@City nvarchar(50)';` },
      { h: 'Исправлено', sql: `EXEC sp_executesql N'SELECT COUNT(*) AS Cnt FROM Clients WHERE City = @City', N'@City nvarchar(50)',
    @City = N'Ош';` }
    ],
    see: ['err-201', 'err-137'], lesson: 'm21l4' });

  E(8623, 'own', { aka: ['обработчику запросов не хватило внутренних ресурсов', 'The query processor ran out of internal resources', '8632', 'слишком длинный IN'], short: 'Запрос слишком сложный: сервер не смог составить план',
    syntax: 'Обработчик запросов исчерпал внутренние ресурсы, и ему не удалось предоставить план запроса. Это редкое событие, которое может происходить только при очень сложных запросах или запросах, которые обращаются к очень большому числу таблиц или секций. Упростите запрос.',
    body: '<p>Обычно виноват <code>IN</code> с десятками тысяч значений, который собрала программа, или гора вложенных представлений. Ошибка 8632 — похожая, про слишком длинное выражение.</p>',
    examples: [
      { h: 'Список — в таблицу', sql: `CREATE TABLE #ids (ClientID int PRIMARY KEY);
INSERT INTO #ids (ClientID) VALUES (2), (15), (36);

SELECT c.ClientID, c.LastName
FROM Clients c
JOIN #ids i ON i.ClientID = c.ClientID
ORDER BY c.ClientID;`, note: 'Десять тысяч номеров в таблице — обычное соединение вместо гигантского текста.' }
    ],
    see: ['in', 'cte', 'type-table'], lesson: 'm14l2' });

  E(9002, 'own', { aka: ['журнал транзакций переполнен', 'The transaction log for database is full', 'log_reuse_wait_desc', 'ACTIVE_TRANSACTION'], short: 'Журнал транзакций заполнен, изменения невозможны',
    syntax: 'Журнал транзакций для базы данных "Bank" переполнен. Причина: "LOG_BACKUP".',
    params: [
      ['LOG_BACKUP', 'модель <code>FULL</code>, а копии журнала не делают. Самая частая причина'],
      ['ACTIVE_TRANSACTION', 'открыта долгая транзакция. Найдите её через <code>DBCC OPENTRAN</code>'],
      ['AVAILABILITY_REPLICA, REPLICATION', 'вторая сторона не успевает забрать изменения'],
      ['NOTHING', 'журналу просто мало места: диск или предел размера файла']
    ],
    body: '<p>Читать базу ещё можно, менять — нет. Сначала сделайте копию журнала: место внутри файла освободится. Удалять файл <code>.ldf</code> нельзя: база может не открыться.</p>',
    examples: [{ h: 'Причина и лечение', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'D:\\Backup\\Bank.bak';`, sql: `SELECT name, recovery_model_desc, log_reuse_wait_desc FROM sys.databases WHERE name = 'Bank';
DBCC SQLPERF (LOGSPACE);

BACKUP LOG Bank TO DISK = 'D:\\Backup\\Bank_log.trn' WITH COMPRESSION, CHECKSUM;` }],
    tips: ['Для тестовой базы, где копии журнала не нужны, включите модель <code>SIMPLE</code>.', 'Большое удаление делайте порциями: одна огромная транзакция держит журнал целиком.'],
    see: ['err-1105', 'err-4214', 'databasepropertyex'], lesson: 'm30l1' });

  E(9829, '9000-to-9999', { aka: ['STRING_AGG 8000 байт', 'STRING_AGG aggregation result exceeded the limit of 8000 bytes'], short: 'Список из STRING_AGG получился длиннее 8000 байт',
    syntax: 'Результат статистического вычисления STRING_AGG превысил предельный размер 8000 байт. Используйте типы больших объектов, чтобы предотвратить усечение результатов.',
    body: '<p>Для <code>nvarchar</code> это 4000 символов. Приведите столбец к <code>nvarchar(max)</code> внутри функции.</p>',
    examples: [
      { h: 'Все клиенты в одну строку', expectError: true, sql: `SELECT STRING_AGG(CONCAT(LastName, N' ', FirstName, N' ', City), N'; ') FROM Clients;` },
      { h: 'Исправлено', sql: `SELECT LEN(STRING_AGG(CAST(CONCAT(LastName, N' ', FirstName, N' ', City) AS nvarchar(max)), N'; ')) AS Chars
FROM Clients;` }
    ],
    see: ['string-agg', 'varchar-max'], lesson: 'm05l3' });

  E(10054, '10000-to-10999', { aka: ['10053', 'транспортная ошибка', 'transport-level error', 'подключение разорвано', 'An existing connection was forcibly closed by the remote host', 'удалённый хост принудительно разорвал'], short: 'Соединение с сервером оборвалось посреди работы',
    syntax: 'При получении результатов с сервера произошла ошибка на транспортном уровне. (provider: TCP Provider, error: 0 - Удаленный хост принудительно разорвал существующее подключение.) (Microsoft SQL Server, ошибка: 10054)',
    params: [
      ['Служба', 'SQL Server перезапустили, или база переключилась на другой узел'],
      ['KILL', 'администратор остановил ваш сеанс'],
      ['Сеть', 'пропал Wi-Fi или VPN, межсетевой экран закрыл давно молчавшее соединение'],
      ['Шифрование', 'сразу при подключении: стороны не договорились о версии TLS'],
      ['10053', 'то же самое, но соединение закрыла ваша сторона']
    ],
    body: '<p>Незавершённая транзакция отменена. В SSMS запустите запрос ещё раз: окно переподключится само. Временные таблицы и настройки <code>SET</code> при этом пропали.</p>',
    examples: [{ h: 'Давно ли работает сервер', write: true, sql: `SELECT sqlserver_start_time FROM sys.dm_os_sys_info;

EXEC sp_readerrorlog 0, 1, N'kill';` }],
    see: ['err-53', 'spid', 'trancount'], lesson: 'm31l3' });

  E(10741, '10000-to-10999', { aka: ['TOP вместе с OFFSET', 'A TOP can not be used in the same query or sub-query as a OFFSET'], short: 'В одном запросе стоят и TOP, и OFFSET',
    syntax: 'Предложение TOP нельзя использовать в одном запросе или вложенном запросе с OFFSET.',
    examples: [
      { h: 'Оба сразу', expectError: true, sql: 'SELECT TOP (5) City FROM Clients ORDER BY City OFFSET 10 ROWS;' },
      { h: 'FETCH вместо TOP', sql: 'SELECT ClientID, City FROM Clients ORDER BY ClientID OFFSET 10 ROWS FETCH NEXT 5 ROWS ONLY;' }
    ],
    tips: ['<code>TOP (5)</code> равен <code>OFFSET 0 ROWS FETCH NEXT 5 ROWS ONLY</code>, только второй вариант требует <code>ORDER BY</code>.'],
    see: ['offset-fetch', 'top'], lesson: 'm02l2' });

  E(10759, '10000-to-10999', { aka: ['COUNT DISTINCT OVER', 'Use of DISTINCT is not allowed with the OVER clause'], short: 'COUNT(DISTINCT …) не работает вместе с OVER',
    syntax: 'Использование DISTINCT не допускается с предложением OVER.',
    examples: [
      { h: 'Нельзя', expectError: true, sql: 'SELECT ClientID, COUNT(DISTINCT Currency) OVER (PARTITION BY ClientID) AS Cur FROM Accounts;' },
      { h: 'Через DENSE_RANK', sql: `SELECT TOP (4) t.ClientID, t.AccountID, MAX(t.dr) OVER (PARTITION BY t.ClientID) AS Cur
FROM (
    SELECT ClientID, AccountID, DENSE_RANK() OVER (PARTITION BY ClientID ORDER BY Currency) AS dr
    FROM Accounts
) t
ORDER BY t.ClientID, t.AccountID;` }
    ],
    tips: ['Если <code>Currency</code> бывает <code>NULL</code>, <code>DENSE_RANK</code> посчитает и его отдельным значением, а <code>COUNT(DISTINCT)</code> — нет.'],
    see: ['over', 'rank', 'count'], lesson: 'm13l1' });

  E(15023, '15000-to-15999', { aka: ['пользователь уже существует', 'User, group, or role already exists in the current database', 'потерянный пользователь', 'orphaned user'], short: 'Такой пользователь уже есть в базе — часто после восстановления копии',
    syntax: 'Пользователь, группа или роль "aigul" уже существует в текущей базе данных.',
    body: '<p>Базу восстановили на другом сервере. Пользователь приехал вместе с ней, но привязан к логину старого сервера. Создавать его заново не нужно: свяжите с логином нового.</p>',
    examples: [{ h: 'Связать пользователя с логином', write: true, setup: `-- логин удалили и создали заново: пользователь базы остался со старым SID
CREATE LOGIN aigul WITH PASSWORD = N'Staryi-Parol-2026';
CREATE USER aigul FOR LOGIN aigul;
DROP LOGIN aigul;
CREATE LOGIN aigul WITH PASSWORD = N'Novyi-Parol-2026';`, sql: `USE Bank;

-- все потерянные пользователи
SELECT dp.name
FROM sys.database_principals dp
LEFT JOIN sys.server_principals sp ON sp.sid = dp.sid
WHERE dp.type = 'S' AND dp.authentication_type = 1 AND sp.sid IS NULL;

-- связать одного из них с логином
ALTER USER aigul WITH LOGIN = aigul;` }],
    see: ['err-916', 'err-18456', 'user-name'], lesson: 'm29l1' });

  E(15138, '15000-to-15999', { aka: ['участник владеет схемой', 'The database principal owns a schema in the database, and cannot be dropped', 'не удаляется пользователь'], short: 'Пользователя нельзя удалить: ему принадлежит схема',
    syntax: 'Участник базы данных является владельцем схема в базе данных, и его нельзя удалить.',
    examples: [{ h: 'Передать схему и удалить', write: true, setup: `CREATE USER aigul WITHOUT LOGIN;
GO
CREATE SCHEMA reports AUTHORIZATION aigul;`, sql: `SELECT name FROM sys.schemas WHERE principal_id = USER_ID('aigul');

ALTER AUTHORIZATION ON SCHEMA::reports TO dbo;
DROP USER aigul;` }],
    tips: ['Если пользователь владеет ролью, сначала передайте и её: <code>ALTER AUTHORIZATION ON ROLE::… TO dbo</code>.'],
    see: ['err-3729', 'err-15151', 'schema-name'], lesson: 'm29l1' });

  E(15151, '15000-to-15999', { aka: ['не удаётся найти пользователя', 'because it does not exist or you do not have permission', 'Cannot find the user'], short: 'Пользователя, логина или объекта нет — или вам его нельзя видеть',
    syntax: 'Не удается найти объект "пользователь" "aigul", так как он не существует или отсутствуют разрешения.',
    body: '<p>Чаще всего команда выполнена не в той базе. Логины живут на сервере, а пользователи — в каждой базе отдельно: <code>GRANT … TO</code> нужен пользователь.</p>',
    examples: [{ h: 'Кто есть в этой базе', sql: `USE Bank;
SELECT name, type_desc FROM sys.database_principals WHERE type IN ('S', 'U', 'G', 'R');` }],
    see: ['err-15023', 'err-229', 'db-name'], lesson: 'm29l2' });

  E(15281, '15000-to-15999', { aka: ['компонент отключён', 'SQL Server blocked access to procedure', 'xp_cmdshell', 'Ad Hoc Distributed Queries', 'Database Mail'], short: 'Нужная возможность выключена в настройках сервера ради безопасности',
    syntax: 'SQL Server заблокировал доступ к процедура "sys.xp_cmdshell" компонента "xp_cmdshell", поскольку этот компонент выключен как часть конфигурации безопасности данного сервера. Системный администратор может разрешить использование "xp_cmdshell" с помощью sp_configure.',
    body: '<p>Выключено нарочно: через <code>xp_cmdshell</code> можно выполнить любую команду Windows от имени службы. Прежде чем включать, подумайте, нельзя ли обойтись заданием SQL Server Agent или внешним сценарием.</p>',
    examples: [{ h: 'Включить (делает администратор)', write: true, sql: `EXEC sp_configure 'show advanced options', 1; RECONFIGURE;
EXEC sp_configure 'Ad Hoc Distributed Queries', 1; RECONFIGURE;` }],
    see: ['openquery', 'err-229'], lesson: 'm28l3' });

  E(18452, 'own', { aka: ['ненадёжный домен', 'The login is from an untrusted domain', 'Integrated authentication'], short: 'Сервер не может проверить вашу учётную запись Windows',
    syntax: 'Ошибка входа. Имя для входа из домена, не являющегося доверенным, и не может использоваться с проверкой подлинности Windows.',
    body: '<p>Компьютер не в домене, домены не доверяют друг другу или вы дома без VPN. Второй случай: логин SQL Server пытаются использовать на сервере, где разрешён только вход Windows.</p>',
    examples: [{ h: 'Какой вход разрешён', sql: `SELECT SERVERPROPERTY('IsIntegratedSecurityOnly') AS WindowsOnly;    -- 1: только Windows` }],
    tips: ['С компьютера вне домена: <code>runas /netonly /user:BANK\\aigul ssms.exe</code>.'],
    see: ['err-18456', 'connectionproperty'], lesson: 'm29l1' });

  E(18456, 'own', { aka: ['ошибка входа пользователя', 'Login failed for user', 'неверный пароль', 'состояние 1', 'State 8'], short: 'Сервер не пустил: неверный логин, пароль или нет доступа',
    syntax: 'Ошибка входа пользователя "aigul".',
    params: [
      ['State 2, 5', 'такого логина нет'],
      ['State 6', 'логин Windows пытаются использовать с паролем SQL Server'],
      ['State 7', 'логин отключён, и пароль неверный'],
      ['State 8, 9', 'пароль неверный'],
      ['State 11, 12', 'логин есть, но права на вход нет'],
      ['State 18', 'пароль нужно сменить'],
      ['State 38, 46', 'не нашлась база, указанная при подключении'],
      ['State 58', 'разрешён только вход Windows, а пришли с логином SQL Server']
    ],
    body: '<p>Пользователю сервер всегда показывает «состояние 1», чтобы не подсказывать взломщику. Настоящее состояние записано в журнале ошибок сервера.</p>',
    examples: [{ h: 'Настоящая причина (смотрит администратор)', write: true, setup: `CREATE LOGIN aigul WITH PASSWORD = N'Staryi-Parol-2026';
ALTER LOGIN aigul DISABLE;`, sql: `EXEC sp_readerrorlog 0, 1, N'Login failed', N'aigul';

ALTER LOGIN aigul ENABLE;
ALTER LOGIN aigul WITH PASSWORD = N'Новый-Пароль-2026' UNLOCK;` }],
    see: ['err-4060', 'err-18452', 'err-53', 'loginproperty'], lesson: 'm29l1' });

  E(50000, 't-sql/language-elements/raiserror-transact-sql', { aka: ['RAISERROR', 'THROW', 'сообщение из процедуры', 'своя ошибка'], short: 'Не ошибка сервера: сообщение написал автор процедуры или триггера',
    syntax: 'Недостаточно средств на счёте 1001.',
    body: '<p>Номер 50000 получает текст, который процедура передала в <code>RAISERROR</code>. У <code>THROW</code> номер автор выбирает сам, от 50000 и выше. Искать такую ошибку в документации Microsoft бесполезно — смотрите текст процедуры.</p>',
    examples: [
      { h: 'Проверка перед списанием', expectError: true, sql: `DECLARE @balance decimal(18, 2) = (SELECT Balance FROM Accounts WHERE AccountID = 1005);
IF @balance < 5000
    RAISERROR (N'Недостаточно средств на счёте %d.', 16, 1, 1005);` },
      { h: 'Найти, кто это написал', sql: `SELECT OBJECT_NAME(object_id) AS ObjectName
FROM sys.sql_modules
WHERE definition LIKE N'%Недостаточно средств%';`, note: 'В учебной базе процедур нет, поэтому пусто.' }
    ],
    see: ['formatmessage', 'error-functions', 'object-source', 'err-3609'], lesson: 'm21l2' });
})();
