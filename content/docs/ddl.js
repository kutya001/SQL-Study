/* Справочник: таблицы, столбцы, ключи, схемы, типы и особые таблицы. Формат — _docs.js. Проверка: node tools/validate-docs.js ddl */
(function () {
  'use strict';
  var T = 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/', R = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/';
  var CARDS = `CREATE TABLE Cards (
    CardID    int IDENTITY(1, 1) CONSTRAINT PK_Cards PRIMARY KEY,
    AccountID int NOT NULL,
    Holder    nvarchar(50) NOT NULL,
    IssuedAt  date NOT NULL,
    ClosedAt  date NULL
);
INSERT INTO Cards (AccountID, Holder, IssuedAt)
VALUES (1001, N'Абдыкадыров', '20250110'), (1002, N'Кузнецова', '20250215'), (1003, N'Кузнецова', '20260301');`;
  // Таблица с историей, в которой уже есть прошлые версии с понятными датами
  var RATE = `CREATE TABLE dbo.DepositRate (RateID int NOT NULL PRIMARY KEY, Title nvarchar(50) NOT NULL, Pct decimal(5, 2) NOT NULL,
    ValidFrom datetime2 NOT NULL, ValidTo datetime2 NOT NULL);
CREATE TABLE dbo.DepositRateHistory (RateID int NOT NULL, Title nvarchar(50) NOT NULL, Pct decimal(5, 2) NOT NULL,
    ValidFrom datetime2 NOT NULL, ValidTo datetime2 NOT NULL);
INSERT INTO dbo.DepositRateHistory VALUES
(1, N'Вклад «Сом»', 12, '20260101', '20260401'),
(1, N'Вклад «Сом»', 13, '20260401', '20260901'),
(2, N'Вклад «Доллар»', 3, '20260101', '20260701');
INSERT INTO dbo.DepositRate VALUES (1, N'Вклад «Сом»', 14, '20260901', '9999-12-31 23:59:59.9999999');
ALTER TABLE dbo.DepositRate ADD PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);
ALTER TABLE dbo.DepositRate SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.DepositRateHistory));`;

  // Секционированная копия операций: 2025 год — секция 2, 2026-й — секция 3
  var PART = `CREATE PARTITION FUNCTION pfYear (date) AS RANGE RIGHT FOR VALUES ('20250101', '20260101', '20270101');
CREATE PARTITION SCHEME psYear AS PARTITION pfYear ALL TO ([PRIMARY]);
CREATE TABLE dbo.TransBig (TransID int NOT NULL, TransDate date NOT NULL, Amount decimal(18, 2) NOT NULL,
    CONSTRAINT PK_TransBig PRIMARY KEY (TransDate, TransID)) ON psYear (TransDate);
INSERT INTO dbo.TransBig (TransID, TransDate, Amount) SELECT TransactionID, TransDate, Amount FROM dbo.Transactions;`;

  DOCS.add([
    {
      id: 'database-ddl', cat: 'ddl', order: 1, title: 'CREATE, ALTER, DROP DATABASE', aka: ['создать базу данных', 'удалить базу', 'изменить базу', 'CREATE DATABASE'],
      short: 'Создаёт, настраивает и удаляет базу данных',
      syntax: `CREATE DATABASE имя_базы [COLLATE правила_сравнения];

ALTER DATABASE имя_базы SET параметр = значение;
ALTER DATABASE имя_базы MODIFY NAME = новое_имя;

DROP DATABASE [IF EXISTS] имя_базы;`,
      params: [
        ['COLLATE', 'правила сравнения и сортировки текста для новых столбцов. Без него берутся правила сервера'],
        ['SET …', 'параметры базы: модель восстановления, READ_COMMITTED_SNAPSHOT, Query Store и другие'],
        ['DROP DATABASE', 'удаляет базу вместе с файлами. Отменить нельзя, только восстановить из копии']
      ],
      body: '<p>Новая база — копия системной базы <code>model</code>: что настроено там, получат все новые базы.</p><p>Удалить базу нельзя, пока к ней кто-то подключён (ошибка 3702). Команда не работает внутри транзакции.</p>',
      examples: [
        { h: 'Создать и настроить', write: true,
          sql: `CREATE DATABASE BankTest COLLATE Cyrillic_General_CI_AS;
GO
ALTER DATABASE BankTest SET RECOVERY SIMPLE;
GO
USE BankTest;
SELECT DB_NAME() AS CurrentDb;

SELECT name, recovery_model_desc, collation_name FROM sys.databases WHERE name IN ('Bank', 'BankTest');` },
        { h: 'Отключить всех и удалить', write: true,
          sql: `CREATE DATABASE BankTest;
GO
USE master;
ALTER DATABASE BankTest SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
DROP DATABASE BankTest;

SELECT ISNULL(DB_ID('BankTest'), 0) AS BankTestId;`,
          note: '<code>ROLLBACK IMMEDIATE</code> обрывает чужие транзакции. Для рабочей базы это крайняя мера.' }
      ],
      tips: ['Перед удалением убедитесь, что есть свежая резервная копия и что она восстанавливается.'],
      see: ['create-table', 'create-schema', 'collate', 'err-3702'], lesson: 'm18l1',
      link: T + 'create-database-transact-sql'
    },
    {
      id: 'create-table', cat: 'ddl', order: 2, title: 'CREATE TABLE', aka: ['создать таблицу', 'новая таблица', 'описать столбцы'],
      short: 'Создаёт пустую таблицу: столбцы, их типы, ключи и проверки',
      syntax: `CREATE TABLE [схема.]таблица (
    столбец тип [NULL | NOT NULL]
        [IDENTITY (1, 1)]
        [CONSTRAINT имя DEFAULT значение]
        [CONSTRAINT имя PRIMARY KEY | UNIQUE]
        [CONSTRAINT имя REFERENCES другая (столбец)]
        [CONSTRAINT имя CHECK (условие)],
    вычисляемый AS (выражение) [PERSISTED],
    CONSTRAINT имя PRIMARY KEY (столбец1, столбец2),
    INDEX имя (столбец)
);`,
      params: [
        ['схема.', 'папка внутри базы. Без неё — схема пользователя по умолчанию, обычно <code>dbo</code>'],
        ['тип', 'что хранится и какого размера: <code>int</code>, <code>decimal(18, 2)</code>, <code>nvarchar(100)</code>, <code>date</code>…'],
        ['NOT NULL', 'значение обязательно. Пишите явно <code>NULL</code> или <code>NOT NULL</code> у каждого столбца'],
        ['CONSTRAINT имя', 'своё имя ограничения. Без него сервер придумает случайное вроде <code>CK__Cards__3F466844</code>'],
        ['ограничение в конце', 'так пишут ключи и проверки сразу по нескольким столбцам']
      ],
      body: '<p>В таблице может быть до 1024 столбцов, а строка вместе со служебными данными должна поместиться на одной странице: 8060 байт. Длинные <code>varchar(max)</code> и <code>nvarchar(max)</code> хранятся отдельно и в этот предел не входят.</p>',
      examples: [
        { h: 'Таблица карт с ключами и проверками', write: true,
          sql: `CREATE TABLE dbo.Cards (
    CardID     int IDENTITY(1, 1) NOT NULL CONSTRAINT PK_Cards PRIMARY KEY,
    AccountID  int NOT NULL CONSTRAINT FK_Cards_Accounts REFERENCES dbo.Accounts (AccountID),
    CardNumber char(16) NOT NULL CONSTRAINT UQ_Cards_Number UNIQUE,
    DayLimit   decimal(12, 2) NOT NULL
        CONSTRAINT DF_Cards_DayLimit DEFAULT 50000
        CONSTRAINT CK_Cards_DayLimit CHECK (DayLimit >= 0),
    IssuedAt   date NOT NULL
);

INSERT INTO dbo.Cards (AccountID, CardNumber, IssuedAt)
VALUES (1001, '4169000000000001', '20261102');

SELECT * FROM dbo.Cards;` },
        { h: 'Посмотреть, что получилось', setup: CARDS,
          sql: `SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH AS Len, IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = 'Cards'
ORDER BY ORDINAL_POSITION;` }
      ],
      tips: ['Деньги — <code>decimal</code>, а не <code>float</code>: у <code>float</code> копейки теряются на округлении.', 'Русский текст — <code>nvarchar</code>. Телефон, ИНН, номер счёта — строка, а не число: иначе пропадут ведущие нули.', 'Первичный ключ нужен каждой таблице, даже справочнику из трёх строк.'],
      see: ['alter-table', 'primary-key', 'foreign-key', 'default-constraint', 'drop-table', 'select-into'], lesson: 'm18l1',
      link: T + 'create-table-transact-sql'
    },
    {
      id: 'alter-table', cat: 'ddl', order: 3, title: 'ALTER TABLE', aka: ['изменить таблицу', 'поменять структуру', 'доработать таблицу'],
      short: 'Меняет устройство существующей таблицы: столбцы, ограничения, настройки',
      syntax: `ALTER TABLE таблица ADD столбец тип [NULL | NOT NULL] [DEFAULT …];
ALTER TABLE таблица ALTER COLUMN столбец тип [NULL | NOT NULL];
ALTER TABLE таблица DROP COLUMN [IF EXISTS] столбец;

ALTER TABLE таблица ADD CONSTRAINT имя PRIMARY KEY | UNIQUE | CHECK | FOREIGN KEY …;
ALTER TABLE таблица DROP CONSTRAINT [IF EXISTS] имя;
ALTER TABLE таблица NOCHECK | CHECK CONSTRAINT имя | ALL;`,
      params: [
        ['ADD', 'добавить столбцы или ограничения. Слово COLUMN не пишется'],
        ['ALTER COLUMN', 'поменять тип или обязательность одного столбца'],
        ['DROP COLUMN, DROP CONSTRAINT', 'удалить столбец или ограничение'],
        ['NOCHECK, CHECK', 'отключить и снова включить проверку']
      ],
      body: '<p>На время изменения сервер берёт полную блокировку таблицы (Sch-M): ждут даже те, кто просто читает. Одни изменения мгновенные (новый необязательный столбец), другие переписывают все строки (смена типа).</p><p>Новый столбец виден только в следующем пакете. Если в одном скрипте добавили столбец и сразу к нему обращаетесь, поставьте между ними <code>GO</code>.</p>',
      examples: [
        { h: 'Несколько изменений подряд', write: true, setup: CARDS,
          sql: `ALTER TABLE Cards ADD Currency char(3) NOT NULL CONSTRAINT DF_Cards_Currency DEFAULT 'KGS';
ALTER TABLE Cards ALTER COLUMN Holder nvarchar(100) NOT NULL;
ALTER TABLE Cards ADD CONSTRAINT CK_Cards_Dates CHECK (ClosedAt >= IssuedAt);
GO
SELECT * FROM Cards;` },
        { h: 'Несколько столбцов одной командой', write: true, setup: CARDS,
          sql: `ALTER TABLE Cards ADD Pin varchar(4) NULL, Tariff nvarchar(30) NULL, IsVirtual bit NOT NULL DEFAULT 0;
GO
ALTER TABLE Cards DROP COLUMN Pin, Tariff;
GO
SELECT * FROM Cards;`,
          note: 'Добавлять и удалять можно по нескольку столбцов сразу, а менять тип — только по одному.' }
      ],
      tips: ['Большую рабочую таблицу меняйте в тихое время и сначала засеките время на копии.', 'Таблицу и её историю версий храните в скриптах: кто, когда и зачем добавил столбец.'],
      see: ['add-column', 'alter-column', 'drop-column', 'add-constraint', 'disable-constraint', 'sp-rename'], lesson: 'm18l3',
      link: T + 'alter-table-transact-sql'
    },
    {
      id: 'add-column', cat: 'ddl', order: 4, title: 'Добавить столбец', aka: ['ALTER TABLE ADD', 'новый столбец', 'ADD COLUMN', 'WITH VALUES'],
      short: 'ALTER TABLE … ADD: новый столбец в конце таблицы',
      syntax: `ALTER TABLE таблица
ADD столбец1 тип [NULL | NOT NULL] [CONSTRAINT имя DEFAULT значение] [WITH VALUES],
    столбец2 тип …;`,
      params: [
        ['NULL', 'в существующих строках будет NULL. Самый быстрый и безопасный вариант'],
        ['NOT NULL DEFAULT …', 'в существующие строки сразу попадёт значение по умолчанию'],
        ['WITH VALUES', 'заполнить старые строки значением по умолчанию и у необязательного столбца']
      ],
      body: '<p>Если таблица не пуста, <code>NOT NULL</code> без <code>DEFAULT</code> добавить нельзя: серверу нечего записать в старые строки (ошибка 4901).</p><p>Столбец всегда становится последним. Место столбца в таблице ни на что не влияет: нужный порядок задают в <code>SELECT</code>.</p>',
      examples: [
        { h: 'Обязательный столбец со значением', write: true, setup: CARDS,
          sql: `ALTER TABLE Cards
ADD Status nvarchar(20) NOT NULL CONSTRAINT DF_Cards_Status DEFAULT N'Активна',
    Comment nvarchar(200) NULL;
GO
SELECT CardID, Holder, Status, Comment FROM Cards;` },
        { h: 'С WITH VALUES и без', write: true, setup: CARDS,
          sql: `ALTER TABLE Cards ADD A int NULL DEFAULT 5;
ALTER TABLE Cards ADD B int NULL DEFAULT 5 WITH VALUES;
GO
SELECT CardID, A, B FROM Cards;` },
        { h: 'Обязательный без значения', write: true, setup: CARDS, expectError: true,
          sql: `ALTER TABLE Cards ADD PinHash varbinary(32) NOT NULL;` }
      ],
      tips: ['Слова <code>ADD COLUMN</code>, как в других СУБД, здесь нет: пишите просто <code>ADD</code>.', 'Проверить, есть ли уже столбец: <code>IF COL_LENGTH(\'dbo.Cards\', \'Status\') IS NULL ALTER TABLE …</code>'],
      see: ['alter-table', 'default-constraint', 'null-not-null', 'drop-column', 'err-4901'], lesson: 'm18l3',
      link: R + 'tables/add-columns-to-a-table-database-engine'
    },
    {
      id: 'alter-column', cat: 'ddl', order: 5, title: 'Изменить столбец', aka: ['ALTER COLUMN', 'поменять тип столбца', 'увеличить длину', 'сделать обязательным'],
      short: 'ALTER TABLE … ALTER COLUMN: другой тип, длина или обязательность',
      syntax: `ALTER TABLE таблица
ALTER COLUMN столбец новый_тип [COLLATE …] [NULL | NOT NULL];`,
      params: [
        ['новый_тип', 'все существующие значения должны в него превратиться, иначе команда остановится'],
        ['NOT NULL', 'повторяйте явно. Если не написать, столбец станет допускать NULL']
      ],
      body: '<p>За одну команду меняется один столбец. Увеличить длину <code>nvarchar(50)</code> → <code>nvarchar(100)</code> — быстро. Сменить тип, например <code>int</code> → <code>bigint</code>, — сервер перепишет все строки.</p><p>Столбец, который держит ключ, индекс, <code>CHECK</code> или <code>DEFAULT</code>, просто так не изменить (кроме увеличения длины строки): ошибка 5074 назовёт мешающий объект. Его удаляют, меняют столбец и создают снова.</p>',
      examples: [
        { h: 'Увеличить длину', write: true, setup: CARDS,
          sql: `ALTER TABLE Cards ALTER COLUMN Holder nvarchar(120) NOT NULL;

SELECT COLUMN_NAME, CHARACTER_MAXIMUM_LENGTH AS Len, IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = 'Cards' AND COLUMN_NAME = 'Holder';`,
          note: 'Уберите <code>NOT NULL</code> и выполните ещё раз: <code>IS_NULLABLE</code> станет YES.' },
        { h: 'Сделать обязательным', write: true,
          sql: `UPDATE Clients SET Email = '' WHERE Email IS NULL;
ALTER TABLE Clients ALTER COLUMN Email varchar(100) NOT NULL;

SELECT COUNT(*) AS EmptyEmail FROM Clients WHERE Email = '';`,
          note: 'Без первой строки была бы ошибка 515: в столбце есть <code>NULL</code>.' },
        { h: 'Данные не помещаются', write: true, setup: CARDS, expectError: true,
          sql: `ALTER TABLE Cards ALTER COLUMN Holder nvarchar(5) NOT NULL;` }
      ],
      tips: ['Перед сменой типа найдите значения, которые не превратятся: <code>WHERE TRY_CONVERT(новый_тип, столбец) IS NULL AND столбец IS NOT NULL</code>.', 'Проверьте, что в процедурах и программах переменные такой же длины: иначе данные обрежутся там.'],
      see: ['alter-table', 'add-column', 'null-not-null', 'collate', 'err-5074', 'err-515'], lesson: 'm18l3',
      link: R + 'tables/modify-columns-database-engine'
    },
    {
      id: 'drop-column', cat: 'ddl', order: 6, title: 'Удалить столбец', aka: ['DROP COLUMN', 'убрать столбец'],
      short: 'ALTER TABLE … DROP COLUMN: столбец пропадает вместе с данными',
      syntax: `ALTER TABLE таблица DROP CONSTRAINT имя_ограничения;   -- если оно есть
ALTER TABLE таблица DROP COLUMN [IF EXISTS] столбец1 [, столбец2];`,
      params: [
        ['DROP CONSTRAINT', 'сначала снимают всё, что держит столбец: DEFAULT, CHECK, ключ. Индексы удаляют через DROP INDEX'],
        ['IF EXISTS', 'не ругаться, если столбца уже нет. С версии 2016']
      ],
      body: '<p>Место на диске сразу не освобождается: сервер помечает столбец удалённым. Вернуть место поможет перестроение: <code>ALTER TABLE … REBUILD</code> или <code>ALTER INDEX ALL … REBUILD</code>.</p>',
      examples: [
        { h: 'Столбец без зависимостей', write: true, setup: CARDS,
          sql: `ALTER TABLE Cards DROP COLUMN ClosedAt;
GO
SELECT * FROM Cards;` },
        { h: 'Сначала снять DEFAULT', write: true, setup: CARDS + `
GO
ALTER TABLE Cards ADD Status nvarchar(20) NOT NULL CONSTRAINT DF_Cards_Status DEFAULT N'Активна';`,
          sql: `ALTER TABLE Cards DROP CONSTRAINT DF_Cards_Status;
ALTER TABLE Cards DROP COLUMN Status;
GO
SELECT * FROM Cards;` },
        { h: 'Столбец держит ограничение', write: true, setup: CARDS, expectError: true,
          sql: `ALTER TABLE Cards DROP COLUMN CardID;`, note: 'Ошибка 5074: сначала пришлось бы удалить первичный ключ.' }
      ],
      tips: ['Представления и процедуры, где упомянут столбец, сломаются только при запуске. Найдите их заранее через зависимости.', 'Осторожный порядок: переименовать столбец, подождать неделю, потом удалить.'],
      see: ['alter-table', 'add-constraint', 'dependencies', 'if-exists', 'err-5074'], lesson: 'm18l3',
      link: R + 'tables/delete-columns-from-a-table'
    },
    {
      id: 'add-constraint', cat: 'ddl', order: 7, title: 'Добавить и удалить ограничение', aka: ['ADD CONSTRAINT', 'DROP CONSTRAINT', 'добавить ключ', 'снять проверку'],
      short: 'ALTER TABLE … ADD и DROP CONSTRAINT для ключей и проверок',
      syntax: `ALTER TABLE таблица ADD CONSTRAINT PK_имя PRIMARY KEY (столбец);
ALTER TABLE таблица ADD CONSTRAINT UQ_имя UNIQUE (столбец);
ALTER TABLE таблица ADD CONSTRAINT CK_имя CHECK (условие);
ALTER TABLE таблица ADD CONSTRAINT DF_имя DEFAULT значение FOR столбец;
ALTER TABLE таблица ADD CONSTRAINT FK_имя
    FOREIGN KEY (столбец) REFERENCES другая (столбец);

ALTER TABLE таблица DROP CONSTRAINT [IF EXISTS] имя;`,
      params: [
        ['WITH NOCHECK', 'перед ADD: не проверять имеющиеся строки, только новые. Ограничение останется «недоверенным»'],
        ['DEFAULT … FOR', 'только у DEFAULT указывают, к какому столбцу он относится']
      ],
      body: '<p>При добавлении сервер проверяет все строки таблицы. Если хоть одна не подходит, ограничение не создаётся: ошибка 547 для <code>CHECK</code> и внешнего ключа, 1505 — для ключа с повторами.</p><p>Обычные приставки в именах: <code>PK_</code>, <code>FK_</code>, <code>UQ_</code>, <code>CK_</code>, <code>DF_</code>.</p>',
      examples: [
        { h: 'Все виды сразу', write: true, setup: CARDS,
          sql: `ALTER TABLE Cards ADD CONSTRAINT FK_Cards_Accounts FOREIGN KEY (AccountID) REFERENCES Accounts (AccountID);
ALTER TABLE Cards ADD CONSTRAINT CK_Cards_Dates CHECK (ClosedAt >= IssuedAt);
ALTER TABLE Cards ADD CONSTRAINT DF_Cards_Issued DEFAULT CAST(GETDATE() AS date) FOR IssuedAt;

SELECT name, type_desc
FROM sys.objects
WHERE parent_object_id = OBJECT_ID('Cards');` },
        { h: 'Старые строки не подходят', write: true, setup: CARDS, expectError: true,
          sql: `ALTER TABLE Cards ADD CONSTRAINT CK_Cards_Issued CHECK (IssuedAt >= '20260101');`,
          note: 'Две карты выпущены в 2025 году.' },
        { h: 'Найти имя и удалить', write: true, setup: CARDS + `
GO
ALTER TABLE Cards ADD CHECK (IssuedAt >= '20000101');`,
          sql: `SELECT name, definition FROM sys.check_constraints WHERE parent_object_id = OBJECT_ID('Cards');

DECLARE @sql nvarchar(400);
SELECT @sql = N'ALTER TABLE Cards DROP CONSTRAINT ' + QUOTENAME(name)
FROM sys.check_constraints WHERE parent_object_id = OBJECT_ID('Cards');
EXEC (@sql);

SELECT COUNT(*) AS ChecksLeft FROM sys.check_constraints WHERE parent_object_id = OBJECT_ID('Cards');`,
          note: 'Имя придумал сервер, поэтому его пришлось искать. Давайте имена сами.' }
      ],
      see: ['primary-key', 'foreign-key', 'check-constraint', 'default-constraint', 'disable-constraint', 'err-547'], lesson: 'm19l3',
      link: T + 'alter-table-table-constraint-transact-sql'
    },
    {
      id: 'disable-constraint', cat: 'ddl', order: 8, title: 'Отключить и включить ограничение', aka: ['NOCHECK CONSTRAINT', 'WITH CHECK CHECK CONSTRAINT', 'выключить внешний ключ', 'is_not_trusted'],
      short: 'NOCHECK временно выключает CHECK и внешний ключ, CHECK включает обратно',
      syntax: `ALTER TABLE таблица NOCHECK CONSTRAINT имя | ALL;

-- включить и проверить все строки
ALTER TABLE таблица WITH CHECK CHECK CONSTRAINT имя | ALL;`,
      params: [
        ['NOCHECK CONSTRAINT', 'новые и изменяемые строки больше не проверяются'],
        ['WITH CHECK', 'при включении проверить все уже имеющиеся строки'],
        ['ALL', 'сразу все CHECK и внешние ключи таблицы']
      ],
      body: '<p>Работает только для <code>CHECK</code> и <code>FOREIGN KEY</code>. Первичный ключ и <code>UNIQUE</code> так не отключить.</p><p>Слово <code>CHECK</code> дважды — не опечатка: первое говорит «проверь старые строки», второе — «включи». Без <code>WITH CHECK</code> ограничение включится, но останется «недоверенным» (<code>is_not_trusted = 1</code>): в таблице могут лежать плохие строки, и оптимизатор не станет на него опираться.</p>',
      examples: [
        { h: 'Отключили, загрузили, включили', write: true,
          sql: `ALTER TABLE Accounts NOCHECK CONSTRAINT FK_Accounts_Clients;

INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance)
VALUES (9001, '1280000000009001', 1, 'KGS', N'Текущий', '20261102', 0);

ALTER TABLE Accounts WITH CHECK CHECK CONSTRAINT FK_Accounts_Clients;

SELECT name, is_disabled, is_not_trusted
FROM sys.foreign_keys WHERE name = 'FK_Accounts_Clients';` },
        { h: 'Найти недоверенные ограничения базы', write: true, setup: `ALTER TABLE Loans NOCHECK CONSTRAINT FK_Loans_Clients;
ALTER TABLE Loans CHECK CONSTRAINT FK_Loans_Clients;`,
          sql: `SELECT OBJECT_NAME(parent_object_id) AS TableName, name, is_disabled, is_not_trusted
FROM sys.foreign_keys
WHERE is_not_trusted = 1;`,
          note: 'Ключ включили без <code>WITH CHECK</code> — он работает, но доверия к старым строкам нет.' }
      ],
      tips: ['Отключённое ограничение легко забыть. Включайте его в том же скрипте, в котором отключили.'],
      see: ['add-constraint', 'foreign-key', 'check-constraint', 'bulk-insert', 'err-547'], lesson: 'm19l3',
      link: R + 'tables/disable-foreign-key-constraints-with-insert-and-update-statements'
    },
    {
      id: 'drop-table', cat: 'ddl', order: 9, title: 'DROP TABLE', aka: ['удалить таблицу', 'убрать таблицу'],
      short: 'Удаляет таблицу целиком: строки, столбцы, ключи, индексы и триггеры',
      syntax: `DROP TABLE [IF EXISTS] таблица1 [, таблица2];`,
      params: [
        ['IF EXISTS', 'не выдавать ошибку, если таблицы нет. С версии 2016']
      ],
      body: '<p>Таблицу, на которую ссылается внешний ключ, удалить нельзя (ошибка 3726). Сначала удаляют таблицу со ссылкой или сам ключ.</p><p>Представления и процедуры, которые читали таблицу, остаются, но при запуске дадут ошибку 208.</p>',
      examples: [
        { h: 'Удалить, если есть', write: true, setup: CARDS,
          sql: `DROP TABLE IF EXISTS Cards;
DROP TABLE IF EXISTS Cards;   -- второй раз — без ошибки

SELECT COUNT(*) AS Cnt FROM sys.tables WHERE name = 'Cards';` },
        { h: 'Мешает внешний ключ', write: true, expectError: true,
          sql: `DROP TABLE Clients;` }
      ],
      tips: ['Нужно только очистить таблицу — <code>TRUNCATE TABLE</code> или <code>DELETE</code>.', 'Отменить можно, лишь пока открыта транзакция: <code>BEGIN TRAN; DROP TABLE …; ROLLBACK;</code>'],
      see: ['truncate-table', 'if-exists', 'foreign-key', 'dependencies', 'err-3726', 'err-208'], lesson: 'm18l1',
      link: T + 'drop-table-transact-sql'
    },
    {
      id: 'if-exists', cat: 'ddl', order: 10, title: 'IF EXISTS в DROP', aka: ['удалить если существует', 'создать если нет', 'повторный запуск скрипта', 'IF NOT EXISTS'],
      short: 'Как написать скрипт, который можно запускать много раз',
      syntax: `DROP TABLE | VIEW | PROCEDURE | FUNCTION | TRIGGER | INDEX | SCHEMA … IF EXISTS имя;
ALTER TABLE таблица DROP COLUMN | CONSTRAINT IF EXISTS имя;

-- «создать, если нет»: такого слова в T-SQL нет, проверяют сами
IF OBJECT_ID(N'dbo.Имя', N'U') IS NULL
    CREATE TABLE dbo.Имя (…);`,
      params: [
        ['OBJECT_ID(имя, вид)', 'номер объекта или NULL, если его нет. Вид: <code>U</code> — таблица, <code>V</code> — представление, <code>P</code> — процедура, <code>FN</code>, <code>IF</code>, <code>TF</code> — функции, <code>TR</code> — триггер'],
        ['COL_LENGTH(таблица, столбец)', 'NULL, если столбца нет'],
        ['CREATE OR ALTER', 'для представлений, процедур, функций и триггеров: создать или заменить']
      ],
      examples: [
        { h: 'Создать таблицу и столбец, если их нет', write: true,
          sql: `IF OBJECT_ID(N'dbo.Cards', N'U') IS NULL
    CREATE TABLE dbo.Cards (CardID int NOT NULL PRIMARY KEY);

IF COL_LENGTH(N'dbo.Cards', N'Holder') IS NULL
    ALTER TABLE dbo.Cards ADD Holder nvarchar(100) NULL;

SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Cards';`,
          note: 'Выполните два раза в песочнице: второй запуск ничего не сломает.' },
        { h: 'Удалить старое без ошибок', write: true,
          sql: `DROP VIEW IF EXISTS dbo.vOld;
DROP PROCEDURE IF EXISTS dbo.OldProc;
DROP TABLE IF EXISTS #tmp;
PRINT N'Чисто';` }
      ],
      tips: ['До версии 2016 писали длиннее: <code>IF OBJECT_ID(\'tempdb..#tmp\') IS NOT NULL DROP TABLE #tmp;</code>', '<code>IF EXISTS</code> скрывает опечатку в имени: команда молча ничего не сделает.'],
      see: ['drop-table', 'drop-object', 'create-view', 'create-procedure'], lesson: 'm18l1', since: '2016',
      link: T + 'drop-table-transact-sql'
    },
    {
      id: 'sp-rename', cat: 'ddl', order: 11, title: 'sp_rename', aka: ['переименовать таблицу', 'переименовать столбец', 'RENAME'],
      short: 'Переименовывает таблицу, столбец, индекс или ограничение',
      syntax: `EXEC sp_rename 'схема.старое_имя', 'новое_имя';                       -- таблица, ограничение
EXEC sp_rename 'схема.таблица.столбец', 'новое_имя', 'COLUMN';
EXEC sp_rename 'схема.таблица.индекс', 'новое_имя', 'INDEX';`,
      params: [
        ['старое_имя', 'можно со схемой и таблицей'],
        ['новое_имя', 'только само имя, без схемы и без скобок. Скобки станут частью имени'],
        ['COLUMN, INDEX, OBJECT, USERDATATYPE', 'что переименовываем']
      ],
      body: '<p>Меняется только имя. Представления, процедуры и отчёты, где написано старое имя, сервер не исправит — об этом и предупреждает сообщение.</p><p>Процедуры, функции, представления и триггеры так не переименовывают: внутри определения останется старое имя. Их удаляют и создают заново.</p>',
      examples: [
        { h: 'Столбец и таблица', write: true, setup: CARDS,
          sql: `EXEC sp_rename 'dbo.Cards.Holder', 'HolderName', 'COLUMN';
EXEC sp_rename 'dbo.Cards', 'BankCards';
GO
SELECT * FROM BankCards;` },
        { h: 'Ограничение и индекс', write: true, setup: CARDS + `
CREATE INDEX IX1 ON Cards (AccountID);`,
          sql: `EXEC sp_rename 'dbo.Cards.IX1', 'IX_Cards_AccountID', 'INDEX';
EXEC sp_rename 'dbo.PK_Cards', 'PK_BankCards';

SELECT name, type_desc FROM sys.indexes WHERE object_id = OBJECT_ID('Cards');`,
          note: 'Вместе с ограничением переименовался и его индекс.' }
      ],
      tips: ['Чтобы старые отчёты не сломались сразу, оставьте на месте старого имени синоним или представление.', 'Перенести объект в другую схему — <code>ALTER SCHEMA … TRANSFER</code>, а не <code>sp_rename</code>.'],
      see: ['dependencies', 'synonym', 'alter-schema', 'alter-table'], lesson: 'm18l3',
      link: R + 'system-stored-procedures/sp-rename-transact-sql'
    },
    {
      id: 'temp-tables', cat: 'ddl', order: 12, title: 'Временные таблицы #', aka: ['временная таблица', 'temp table', '#таблица', '##глобальная', 'промежуточный результат'],
      short: 'Таблица на время работы: # — только вам, ## — всем сеансам',
      syntax: `CREATE TABLE #имя (столбцы);
SELECT … INTO #имя FROM …;
DROP TABLE [IF EXISTS] #имя;`,
      params: [
        ['#имя', 'видна только вашему сеансу и вызванным из него процедурам. Имя — до 116 символов'],
        ['##имя', 'видна всем. Исчезает, когда создавший сеанс закрылся и никто её больше не использует']
      ],
      body: '<table><tr><th></th><th>#таблица</th><th>@таблица</th><th>CTE (WITH)</th></tr><tr><td>Живёт</td><td>до конца сеанса или процедуры</td><td>до конца пакета</td><td>одну команду</td></tr><tr><td>Индексы</td><td>любые, и потом тоже</td><td>только в объявлении</td><td>нет</td></tr><tr><td>Статистика</td><td>есть</td><td>нет</td><td>нет, это часть запроса</td></tr><tr><td>Откат транзакции</td><td>отменяет изменения</td><td>не действует</td><td>—</td></tr><tr><td>Когда брать</td><td>много строк, несколько шагов</td><td>десятки строк</td><td>сделать запрос понятнее</td></tr></table><p>Таблица, созданная в процедуре, исчезнет, как только процедура закончится. Хранятся временные таблицы в системной базе <code>tempdb</code>.</p>',
      examples: [
        { h: 'Отчёт в два шага', write: true,
          sql: `CREATE TABLE #spend (ClientID int PRIMARY KEY, Total decimal(18, 2) NOT NULL);

INSERT INTO #spend (ClientID, Total)
SELECT a.ClientID, SUM(t.Amount)
FROM Transactions t
JOIN Accounts a ON a.AccountID = t.AccountID
WHERE t.TransType = N'Оплата картой' AND a.Currency = 'KGS'
GROUP BY a.ClientID;

SELECT TOP (5) c.LastName, c.City, s.Total
FROM #spend s
JOIN Clients c ON c.ClientID = s.ClientID
ORDER BY s.Total DESC;` },
        { h: 'Пересоздать перед расчётом', write: true,
          sql: `DROP TABLE IF EXISTS #rates;

SELECT Currency, MAX(Rate) AS MaxRate
INTO #rates
FROM CurrencyRates
GROUP BY Currency;

SELECT * FROM #rates;`,
          note: 'Первая строка нужна, когда скрипт запускают несколько раз в одном окне.' }
      ],
      tips: ['Ограничениям временной таблицы не давайте имён: два сеанса с одинаковым именем <code>PK_…</code> помешают друг другу.', 'Если в <code>tempdb</code> другие правила сравнения строк, при соединении будет ошибка 468. Пишите у столбцов <code>COLLATE DATABASE_DEFAULT</code>.'],
      see: ['table-variables', 'select-into', 'tempdb', 'if-exists', 'err-468'], lesson: 'm20l2',
      link: T + 'create-table-transact-sql'
    },
    {
      id: 'table-variables', cat: 'ddl', order: 13, title: 'Табличные переменные @', aka: ['табличная переменная', 'переменная-таблица', 'DECLARE TABLE', 'таблица в переменной', '@таблица', 'table variable'],
      short: 'Маленькая таблица в переменной: как завести, наполнить и когда лучше #таблица',
      syntax: `DECLARE @имя TABLE (
    столбец тип [NOT NULL] [PRIMARY KEY] [UNIQUE],
    INDEX имя (столбец)
);`,
      params: [
        ['PRIMARY KEY, UNIQUE, INDEX', 'только прямо в объявлении: <code>CREATE INDEX</code> для переменной не работает']
      ],
      body: '<p>Откат транзакции на неё не действует, поэтому в ней удобно сохранить сообщения об ошибках.</p><p>Статистики у неё нет. До уровня совместимости 150 (SQL Server 2019) сервер считал, что в ней одна строка, и на больших объёмах выбирал плохой план. Если строк больше сотни, берите <code>#таблицу</code>.</p>',
      examples: [
        { h: 'Список клиентов для отбора', write: true,
          sql: `DECLARE @vip TABLE (ClientID int PRIMARY KEY);
INSERT INTO @vip VALUES (1), (4), (7);

SELECT c.ClientID, c.LastName, c.City
FROM Clients c
JOIN @vip v ON v.ClientID = c.ClientID;` },
        { h: 'Откат её не касается', write: true,
          sql: `DECLARE @log TABLE (Msg nvarchar(100));

BEGIN TRAN;
DELETE FROM ImportRaw;
INSERT INTO @log VALUES (CONCAT(N'Удалено строк: ', @@ROWCOUNT));
ROLLBACK;

SELECT Msg FROM @log;
SELECT COUNT(*) AS StillHere FROM ImportRaw;` },
      { h: 'Запомнить номера и использовать дважды', sql: `DECLARE @big TABLE (ClientID int PRIMARY KEY);
INSERT INTO @big (ClientID)
SELECT ClientID FROM Accounts WHERE Currency = 'KGS' GROUP BY ClientID HAVING SUM(Balance) > 400000;

SELECT c.LastName, c.City FROM @big b JOIN Clients c ON c.ClientID = b.ClientID ORDER BY c.LastName;
SELECT COUNT(*) AS Loans FROM Loans WHERE ClientID IN (SELECT ClientID FROM @big);` }
      ],
      tips: ['После <code>GO</code> переменная исчезает.', 'В динамическом SQL её не видно. Передать можно как табличный параметр.', '<code>SELECT … INTO @t</code> и <code>TRUNCATE TABLE @t</code> не работают.'],
      see: ['temp-tables', 'declare', 'table-valued-parameters', 'type-table'], lesson: 'm20l2',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/table-transact-sql'
    },
    {
      id: 'primary-key', cat: 'ddl', order: 14, title: 'PRIMARY KEY', aka: ['первичный ключ', 'главный ключ', 'составной ключ', 'суррогатный ключ'],
      short: 'Столбец или набор столбцов, по которым строку узнают однозначно',
      syntax: `-- в столбце
столбец int NOT NULL CONSTRAINT PK_имя PRIMARY KEY

-- отдельной строкой, можно по нескольким столбцам
CONSTRAINT PK_имя PRIMARY KEY [CLUSTERED | NONCLUSTERED] (столбец1, столбец2)`,
      params: [
        ['CLUSTERED', 'строки таблицы хранятся в порядке ключа. Так по умолчанию, если кластеризованного индекса ещё нет'],
        ['NONCLUSTERED', 'ключ — отдельный индекс, а порядок строк задаёт другой индекс или никто']
      ],
      body: '<p>Ключ не допускает повторов и <code>NULL</code>. В таблице он один, но в него может входить до 32 столбцов общей длиной до 900 байт.</p><p><b>Естественный</b> ключ — данные из жизни: ИНН, код валюты. <b>Суррогатный</b> — придуманный номер (<code>IDENTITY</code>). Номера удобнее: они короткие и не меняются. Но если есть естественный ключ, добавьте на него <code>UNIQUE</code>, иначе в таблицу попадут два одинаковых клиента под разными номерами.</p>',
      examples: [
        { h: 'Составной ключ', write: true, expectError: true,
          sql: `CREATE TABLE BranchPlan (
    BranchID  int NOT NULL,
    PlanMonth date NOT NULL,
    Amount    decimal(18, 2) NOT NULL,
    CONSTRAINT PK_BranchPlan PRIMARY KEY (BranchID, PlanMonth)
);

INSERT INTO BranchPlan VALUES (1, '20261101', 500000), (1, '20261201', 550000), (2, '20261101', 300000);
INSERT INTO BranchPlan VALUES (1, '20261101', 999);`,
          note: 'Филиал и месяц по отдельности повторяются, а пара — нет. Последняя вставка даёт ошибку 2627.' },
        { h: 'Добавить ключ в готовую таблицу', write: true, setup: `CREATE TABLE Cities (CityID int NULL, Name nvarchar(50) NOT NULL);
INSERT INTO Cities VALUES (1, N'Бишкек'), (2, N'Ош');`,
          sql: `ALTER TABLE Cities ALTER COLUMN CityID int NOT NULL;
ALTER TABLE Cities ADD CONSTRAINT PK_Cities PRIMARY KEY (CityID);

SELECT name, type_desc FROM sys.indexes WHERE object_id = OBJECT_ID('Cities');`,
          note: 'Столбец с <code>NULL</code> ключом быть не может (ошибка 8111), поэтому сначала <code>NOT NULL</code>.' }
      ],
      tips: ['Не делайте ключом то, что может измениться: телефон, фамилию, название.', 'Для случайных <code>uniqueidentifier</code> кластеризованный ключ невыгоден: новые строки попадают в середину таблицы.'],
      see: ['unique-constraint', 'foreign-key', 'clustered-index', 'identity', 'err-2627', 'err-8111'], lesson: 'm19l1',
      link: R + 'tables/primary-and-foreign-key-constraints'
    },
    {
      id: 'foreign-key', cat: 'ddl', order: 15, title: 'FOREIGN KEY', aka: ['внешний ключ', 'связь таблиц', 'REFERENCES', 'ON DELETE CASCADE', 'каскадное удаление'],
      short: 'Следит, чтобы ссылка всегда вела на существующую строку другой таблицы',
      syntax: `CONSTRAINT FK_имя FOREIGN KEY (столбец)
    REFERENCES главная_таблица (ключ)
    [ON DELETE NO ACTION | CASCADE | SET NULL | SET DEFAULT]
    [ON UPDATE NO ACTION | CASCADE | SET NULL | SET DEFAULT]`,
      params: [
        ['NO ACTION', 'по умолчанию: пока есть зависимые строки, удалить главную нельзя'],
        ['CASCADE', 'вместе с главной строкой удалятся (или изменятся) все зависимые'],
        ['SET NULL', 'в зависимых строках ссылка станет NULL. Столбец должен допускать NULL'],
        ['SET DEFAULT', 'ссылка станет значением по умолчанию этого столбца']
      ],
      body: '<p>Ссылаться можно на первичный ключ или на столбец с <code>UNIQUE</code>. Типы столбцов должны совпадать, иначе ошибка 1778. <code>NULL</code> в столбце ссылки проверку проходит.</p><p>Индекс на столбец ссылки сервер сам не создаёт. Без него медленны и соединения, и удаление главных строк: каждый раз приходится читать всю зависимую таблицу.</p>',
      examples: [
        { h: 'Каскадное удаление', write: true, setup: CARDS + `
CREATE TABLE CardLimits (LimitID int PRIMARY KEY, CardID int NOT NULL, Amount decimal(12, 2),
    CONSTRAINT FK_CardLimits_Cards FOREIGN KEY (CardID) REFERENCES Cards (CardID) ON DELETE CASCADE);
INSERT INTO CardLimits VALUES (1, 1, 1000), (2, 1, 5000), (3, 2, 700);`,
          sql: `DELETE FROM Cards WHERE CardID = 1;

SELECT * FROM CardLimits;`,
          note: 'Вместе с картой пропали и её лимиты. Сервер об этом не спросил.' },
        { h: 'Все связи таблицы Clients',
          sql: `SELECT name,
       OBJECT_NAME(parent_object_id) AS FromTable,
       OBJECT_NAME(referenced_object_id) AS ToTable,
       delete_referential_action_desc AS OnDelete
FROM sys.foreign_keys
WHERE referenced_object_id = OBJECT_ID('Clients');` },
        { h: 'Ссылка в никуда', write: true, expectError: true,
          sql: `INSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate, Amount, InterestRate, TermMonths, Status, DaysOverdue)
VALUES (9999, 77777, 1, 1, '20261102', 10000, 20, 12, N'Активен', 0);` }
      ],
      tips: ['<code>CASCADE</code> годится для частей целого: строки заказа вместе с заказом. Для клиентов и счетов — нет: одно удаление унесёт историю операций.', 'Сразу создавайте индекс: <code>CREATE INDEX IX_Cards_AccountID ON Cards (AccountID)</code>.'],
      see: ['primary-key', 'disable-constraint', 'delete', 'nonclustered-index', 'err-547', 'err-1778'], lesson: 'm19l2',
      link: R + 'tables/primary-and-foreign-key-constraints'
    },
    {
      id: 'unique-constraint', cat: 'ddl', order: 16, title: 'UNIQUE', aka: ['уникальность', 'запретить повторы', 'альтернативный ключ'],
      short: 'Запрещает повторы в столбце или в наборе столбцов',
      syntax: `столбец тип CONSTRAINT UQ_имя UNIQUE

CONSTRAINT UQ_имя UNIQUE (столбец1, столбец2)`,
      params: [
        ['(столбец1, столбец2)', 'уникальна пара, а не каждый столбец по отдельности']
      ],
      body: '<p>В отличие от первичного ключа, таких ограничений может быть много, и столбец может допускать <code>NULL</code>. Но <code>NULL</code> здесь считается обычным значением: в столбце он может встретиться только один раз.</p><p>Внутри это уникальный индекс, поэтому поиск по такому столбцу быстрый.</p>',
      examples: [
        { h: 'Второй такой же телефон не пройдёт', write: true, expectError: true,
          sql: `CREATE TABLE Leads (
    LeadID int IDENTITY(1, 1) PRIMARY KEY,
    Phone  varchar(20) NOT NULL CONSTRAINT UQ_Leads_Phone UNIQUE
);

INSERT INTO Leads (Phone) VALUES ('+996555111222');
INSERT INTO Leads (Phone) VALUES ('+996555111222');` },
        { h: 'Много NULL, но без повторов среди значений', write: true,
          setup: `CREATE TABLE Leads (LeadID int IDENTITY(1, 1) PRIMARY KEY, Email varchar(100) NULL);`,
          sql: `CREATE UNIQUE INDEX UX_Leads_Email ON Leads (Email) WHERE Email IS NOT NULL;

INSERT INTO Leads (Email) VALUES (NULL), (NULL), ('a@bank.kg'), ('b@bank.kg');

SELECT * FROM Leads;`,
          note: 'Обычный <code>UNIQUE</code> пропустил бы только один <code>NULL</code>. Уникальный индекс с фильтром на пустые не смотрит.' }
      ],
      tips: ['Не создаётся из-за повторов (ошибка 1505) — найдите их: <code>GROUP BY … HAVING COUNT(*) &gt; 1</code>.'],
      see: ['primary-key', 'unique-index', 'filtered-index', 'delete-duplicates', 'err-1505'], lesson: 'm19l1',
      link: R + 'tables/unique-constraints-and-check-constraints'
    },
    {
      id: 'check-constraint', cat: 'ddl', order: 17, title: 'CHECK', aka: ['проверка значения', 'допустимые значения', 'правило для столбца'],
      short: 'Пускает в таблицу только строки, которые проходят условие',
      syntax: `столбец тип CONSTRAINT CK_имя CHECK (условие)

CONSTRAINT CK_имя CHECK (условие на несколько столбцов)`,
      params: [
        ['условие', 'как в WHERE, но только по столбцам этой же строки. Подзапросы нельзя']
      ],
      body: '<p>Строка отклоняется, только когда условие ложно. Если результат неизвестен (в столбце <code>NULL</code>), строка проходит. Поэтому обязательность задают отдельно — <code>NOT NULL</code>.</p>',
      examples: [
        { h: 'Проверки по одному и двум столбцам', write: true, expectError: true,
          sql: `CREATE TABLE Deposits (
    DepositID int PRIMARY KEY,
    Currency  char(3) NOT NULL CONSTRAINT CK_Deposits_Currency CHECK (Currency IN ('KGS', 'USD', 'EUR', 'RUB')),
    Amount    decimal(18, 2) NOT NULL CONSTRAINT CK_Deposits_Amount CHECK (Amount > 0),
    OpenedAt  date NOT NULL,
    ClosedAt  date NULL,
    CONSTRAINT CK_Deposits_Dates CHECK (ClosedAt >= OpenedAt)
);

INSERT INTO Deposits VALUES (1, 'KGS', 1000, '20261101', NULL);
INSERT INTO Deposits VALUES (2, 'USD', 500, '20261101', '20261001');`,
          note: 'Первая строка прошла: дата закрытия <code>NULL</code>. Вторая закрыта раньше, чем открыта, — ошибка 547.' },
        { h: 'Проверка формата', write: true,
          setup: `CREATE TABLE Leads (Phone varchar(20) NOT NULL);
INSERT INTO Leads VALUES ('+996555111222');`,
          sql: `ALTER TABLE Leads ADD CONSTRAINT CK_Leads_Phone
CHECK (Phone LIKE '+996[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]');

SELECT name, definition FROM sys.check_constraints;` }
      ],
      tips: ['Список допустимых значений, который часто меняется, лучше вынести в справочник и связать внешним ключом.', 'Правило для нескольких строк (например, сумма лимитов) через <code>CHECK</code> не выразить: нужен триггер или процедура.'],
      see: ['add-constraint', 'disable-constraint', 'null-not-null', 'err-547'], lesson: 'm19l3',
      link: R + 'tables/unique-constraints-and-check-constraints'
    },
    {
      id: 'default-constraint', cat: 'ddl', order: 18, title: 'DEFAULT', aka: ['значение по умолчанию', 'дата создания автоматически', 'кто создал'],
      short: 'Значение, которое сервер подставит, если столбец не указали',
      syntax: `столбец тип CONSTRAINT DF_имя DEFAULT значение

ALTER TABLE таблица ADD CONSTRAINT DF_имя DEFAULT значение FOR столбец;`,
      params: [
        ['значение', 'константа, <code>NULL</code>, функция (<code>SYSDATETIME()</code>, <code>SUSER_SNAME()</code>, <code>NEWID()</code>) или <code>NEXT VALUE FOR</code>']
      ],
      body: '<p>Работает только при вставке и только когда столбец не назван или написано слово <code>DEFAULT</code>. Если передать <code>NULL</code> явно, запишется <code>NULL</code>.</p>',
      examples: [
        { h: 'Дата, автор и статус сами', write: true,
          sql: `CREATE TABLE Notes (
    NoteID    int IDENTITY(1, 1) PRIMARY KEY,
    Body      nvarchar(200) NOT NULL,
    Status    nvarchar(20) NULL CONSTRAINT DF_Notes_Status DEFAULT N'Новая',
    CreatedAt datetime2(0) NOT NULL CONSTRAINT DF_Notes_CreatedAt DEFAULT SYSDATETIME(),
    CreatedBy nvarchar(128) NOT NULL CONSTRAINT DF_Notes_CreatedBy DEFAULT SUSER_SNAME()
);

INSERT INTO Notes (Body) VALUES (N'Позвонить клиенту');
INSERT INTO Notes (Body, Status) VALUES (N'Проверить договор', NULL);

SELECT * FROM Notes;`,
          note: 'Во второй строке статус <code>NULL</code>: его передали явно.' },
        { h: 'Поменять значение по умолчанию', write: true,
          setup: `CREATE TABLE Notes (NoteID int IDENTITY PRIMARY KEY, Pri int NOT NULL CONSTRAINT DF_Notes_Pri DEFAULT 1);`,
          sql: `ALTER TABLE Notes DROP CONSTRAINT DF_Notes_Pri;
ALTER TABLE Notes ADD CONSTRAINT DF_Notes_Pri DEFAULT 3 FOR Pri;

INSERT INTO Notes DEFAULT VALUES;
SELECT * FROM Notes;`,
          note: 'Исправить существующий <code>DEFAULT</code> нельзя: старый удаляют, новый создают.' }
      ],
      tips: ['Давайте имя <code>DF_Таблица_Столбец</code>. Безымянный <code>DEFAULT</code> потом мешает удалить столбец.'],
      see: ['add-column', 'insert', 'next-value-for', 'null-not-null'], lesson: 'm18l4',
      link: R + 'tables/specify-default-values-for-columns'
    },
    {
      id: 'null-not-null', cat: 'ddl', order: 19, title: 'NULL и NOT NULL', aka: ['обязательный столбец', 'пустое значение', 'можно ли оставить пустым'],
      short: 'Может ли столбец остаться без значения',
      syntax: `столбец тип NOT NULL
столбец тип NULL`,
      params: [
        ['NOT NULL', 'вставить или обновить строку без значения нельзя: ошибка 515'],
        ['NULL', 'значение неизвестно или ещё не наступило: дата закрытия, отчество']
      ],
      body: '<p><code>NULL</code> — это не ноль и не пустая строка, а «неизвестно». Он заразителен: <code>100 + NULL</code> — это <code>NULL</code>, а <code>NULL = NULL</code> — не «верно». Чем меньше столбцов допускает <code>NULL</code>, тем меньше ловушек в отчётах.</p>',
      examples: [
        { h: 'Сделать столбец обязательным', write: true, setup: CARDS,
          sql: `UPDATE Cards SET ClosedAt = '99991231' WHERE ClosedAt IS NULL;
ALTER TABLE Cards ALTER COLUMN ClosedAt date NOT NULL;

SELECT COLUMN_NAME, IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Cards';` },
        { h: 'Где в базе есть необязательные столбцы',
          sql: `SELECT OBJECT_NAME(object_id) AS TableName, name
FROM sys.columns
WHERE is_nullable = 1 AND OBJECT_NAME(object_id) IN ('Clients', 'Accounts', 'Loans');` }
      ],
      tips: ['Пишите <code>NULL</code> или <code>NOT NULL</code> всегда. Без слова результат зависит от настроек соединения.', 'Не заменяйте «неизвестно» выдуманными значениями вроде 0 или 01.01.1900: средние и подсчёты станут неверными.'],
      see: ['create-table', 'alter-column', 'default-constraint', 'err-515'], lesson: 'm18l1',
      link: T + 'create-table-transact-sql'
    },
    {
      id: 'computed-columns', cat: 'ddl', order: 20, title: 'Вычисляемые столбцы', aka: ['computed column', 'PERSISTED', 'формула в таблице', 'автоматический расчёт'],
      short: 'Столбец-формула: значение считается из других столбцов строки',
      syntax: `столбец AS (выражение) [PERSISTED [NOT NULL]]

ALTER TABLE таблица ADD столбец AS (выражение);`,
      params: [
        ['без PERSISTED', 'не хранится: считается при каждом чтении'],
        ['PERSISTED', 'хранится на диске и пересчитывается, когда меняются исходные столбцы. Выражение должно быть детерминированным: при тех же данных — всегда тот же ответ']
      ],
      body: '<p>Записать значение в такой столбец самим нельзя (ошибка 271). Использовать столбцы других таблиц и подзапросы в выражении тоже нельзя.</p>',
      examples: [
        { h: 'Сумма и налог', write: true,
          sql: `CREATE TABLE Invoices (
    InvoiceID int PRIMARY KEY,
    Qty       int NOT NULL,
    Price     decimal(10, 2) NOT NULL,
    Total     AS (Qty * Price) PERSISTED,
    Vat       AS (CAST(Qty * Price * 0.12 AS decimal(12, 2)))
);

INSERT INTO Invoices (InvoiceID, Qty, Price) VALUES (1, 3, 100), (2, 10, 45.50);
UPDATE Invoices SET Qty = 5 WHERE InvoiceID = 1;

SELECT * FROM Invoices;` },
        { h: 'Добавить в готовую таблицу', write: true,
          sql: `ALTER TABLE Clients ADD FullName AS (CONCAT(LastName, N' ', FirstName));
GO
SELECT TOP (3) ClientID, FullName FROM Clients;` }
      ],
      tips: ['По вычисляемому столбцу можно построить индекс — так ускоряют поиск по выражению.', 'Возраст и «дней до оплаты» нельзя сделать <code>PERSISTED</code>: ответ зависит от сегодняшней даты.'],
      see: ['computed-column-index', 'add-column', 'check-constraint', 'err-271'], lesson: 'm18l4',
      link: R + 'tables/specify-computed-columns-in-a-table'
    },
    {
      id: 'sparse-columns', cat: 'ddl', order: 22, title: 'SPARSE', aka: ['разреженный столбец', 'почти всегда пусто', 'column set'],
      short: 'Столбец, где NULL почти не занимает места',
      syntax: `столбец тип SPARSE NULL`,
      params: [
        ['SPARSE', 'NULL не занимает места, зато заполненное значение стоит дороже: для большинства типов на 4 байта']
      ],
      body: '<p>Имеет смысл, когда столбец почти всегда пуст: Microsoft советует его при экономии места не меньше 20–40 процентов. Чтобы сэкономить 40 процентов, у <code>int</code> должно быть пусто 64 процента строк, у <code>datetime</code> — 52, у <code>bit</code> — 98.</p><p>Такой столбец обязан допускать <code>NULL</code>, не может иметь <code>DEFAULT</code>, быть <code>IDENTITY</code> или <code>ROWGUIDCOL</code>.</p>',
      examples: [
        { h: 'Редко заполняемые свойства', write: true,
          sql: `CREATE TABLE ClientExtra (
    ClientID    int NOT NULL PRIMARY KEY,
    PassportOld varchar(20) SPARSE NULL,
    ForeignTax  varchar(30) SPARSE NULL
);

INSERT INTO ClientExtra (ClientID, ForeignTax) VALUES (1, NULL), (2, 'DE-778812');

SELECT * FROM ClientExtra;` },
        { h: 'Обязательным он быть не может', write: true, expectError: true,
          sql: `CREATE TABLE dbo.Wrong (
    Id  int NOT NULL PRIMARY KEY,
    Tax varchar(30) SPARSE NOT NULL     -- ошибка: SPARSE требует NULL
);` }
      ],
      tips: ['Часто проще вынести редкие свойства в отдельную таблицу «клиент — свойство — значение» или в столбец с JSON.'],
      see: ['create-table', 'null-not-null', 'filtered-index'], lesson: 'm18l4',
      link: R + 'tables/use-sparse-columns'
    },
    {
      id: 'collate', cat: 'ddl', order: 23, title: 'COLLATE', aka: ['правила сравнения строк', 'регистр букв', 'сортировка', 'кодировка', 'collation'],
      short: 'Как сравнивать и сортировать текст: регистр, ударения, алфавит',
      syntax: `-- у столбца
столбец nvarchar(50) COLLATE Cyrillic_General_CS_AS NOT NULL

-- прямо в запросе
WHERE столбец = N'Ош' COLLATE Cyrillic_General_CS_AS
ORDER BY столбец COLLATE Cyrillic_General_CI_AS`,
      params: [
        ['CI / CS', 'регистр не важен / важен: в CI <code>ОШ</code> и <code>ош</code> — одно и то же'],
        ['AI / AS', 'надстрочные знаки не важны / важны'],
        ['BIN2', 'сравнение по кодам символов: быстрое и строгое, но сортировка не алфавитная'],
        ['_UTF8', 'с версии 2019: <code>varchar</code> хранит любые символы в UTF-8'],
        ['DATABASE_DEFAULT', 'правила текущей базы — для столбцов временных таблиц']
      ],
      body: '<p>Правила задаются на четырёх уровнях: сервер, база, столбец, выражение. Действует самый близкий. Смена правил у базы не меняет уже созданные столбцы.</p><p>Если правила двух столбцов разные, сравнить их нельзя: ошибка 468. Допишите <code>COLLATE</code> с одной стороны.</p>',
      examples: [
        { h: 'Поиск с учётом регистра',
          sql: `SELECT ClientID, LastName
FROM dbo.Clients
WHERE LastName = N'ким' COLLATE Cyrillic_General_CS_AS;   -- «Ким» не найдётся` },
        { h: 'Соединение баз с разными правилами', noRun: true,
          sql: `SELECT c.ClientID, o.OrderID
FROM Bank.dbo.Clients AS c
JOIN Shop.dbo.Orders AS o ON o.Email = c.Email COLLATE DATABASE_DEFAULT;` },
        { h: 'Правила сервера',
          sql: `SELECT SERVERPROPERTY('Collation') AS ServerCollation;` }
      ],
      tips: ['<code>COLLATE</code> в <code>WHERE</code> мешает использовать индекс по столбцу.'],
      see: ['alter-column', 'temp-tables', 'database-ddl', 'err-468'], lesson: 'm18l2',
      link: T + 'collations'
    },
    {
      id: 'create-schema', cat: 'ddl', order: 24, title: 'CREATE SCHEMA', aka: ['схема', 'папка для таблиц', 'dbo', 'пространство имён'],
      short: 'Создаёт схему — «папку» для таблиц, процедур и прав',
      syntax: `CREATE SCHEMA имя [AUTHORIZATION владелец];`,
      params: [
        ['AUTHORIZATION', 'кому принадлежит схема. Без него — тому, кто создал']
      ],
      body: '<p>Полное имя таблицы — <code>схема.таблица</code>. В разных схемах могут быть таблицы с одинаковым именем. Главная польза — права: можно разрешить отчётной программе читать только схему <code>report</code>.</p><p>Команда должна быть первой в пакете, поэтому после неё ставят <code>GO</code>.</p>',
      examples: [
        { h: 'Схема для отчётов', write: true,
          sql: `CREATE SCHEMA report;
GO
CREATE TABLE report.CityStat (City nvarchar(50) PRIMARY KEY, Clients int NOT NULL);

INSERT INTO report.CityStat
SELECT City, COUNT(*) FROM dbo.Clients GROUP BY City;

SELECT TOP (3) * FROM report.CityStat ORDER BY Clients DESC;` },
        { h: 'Какие схемы есть',
          sql: `SELECT s.name AS SchemaName, COUNT(t.object_id) AS Tables
FROM sys.schemas s
LEFT JOIN sys.tables t ON t.schema_id = s.schema_id
GROUP BY s.name;` }
      ],
      tips: ['В процедурах всегда пишите имя со схемой: <code>dbo.Clients</code>. Так сервер не тратит время на поиск и не перепутает таблицы.'],
      see: ['alter-schema', 'drop-schema', 'create-table', 'synonym'], lesson: 'm20l3',
      link: T + 'create-schema-transact-sql'
    },
    {
      id: 'alter-schema', cat: 'ddl', order: 25, title: 'ALTER SCHEMA … TRANSFER', aka: ['перенести таблицу в другую схему', 'сменить схему'],
      short: 'Переносит таблицу или другой объект в другую схему',
      syntax: `ALTER SCHEMA новая_схема TRANSFER старая_схема.объект;

-- пользовательский тип
ALTER SCHEMA новая_схема TRANSFER TYPE::старая_схема.тип;`,
      params: [
        ['новая_схема', 'куда переносим. Она уже должна существовать']
      ],
      body: '<p>Данные не копируются, меняется только адрес. Права, выданные на сам объект, при переносе пропадают: их нужно выдать заново. Упоминания старого имени в процедурах и представлениях сервер не исправляет.</p>',
      examples: [
        { h: 'Перенести таблицу в схему archive', write: true, setup: `CREATE TABLE dbo.OldImport (Id int);
INSERT INTO dbo.OldImport VALUES (1), (2);
GO
CREATE SCHEMA archive;`,
          sql: `ALTER SCHEMA archive TRANSFER dbo.OldImport;

SELECT SCHEMA_NAME(schema_id) AS SchemaName, name FROM sys.tables WHERE name = 'OldImport';` },
        { h: 'Подменить таблицу новой за мгновение', write: true,
          setup: `CREATE TABLE dbo.Rates (Code char(3), Rate decimal(10, 4));
INSERT INTO dbo.Rates VALUES ('USD', 87.10);
GO
CREATE SCHEMA staging;
GO
CREATE SCHEMA old;
GO
CREATE TABLE staging.Rates (Code char(3), Rate decimal(10, 4));
INSERT INTO staging.Rates VALUES ('USD', 87.45), ('EUR', 94.20);`,
          sql: `BEGIN TRAN;
ALTER SCHEMA old TRANSFER dbo.Rates;
ALTER SCHEMA dbo TRANSFER staging.Rates;
COMMIT;

SELECT * FROM dbo.Rates;`,
          note: 'Новую таблицу спокойно наполнили в стороне, а подмена заняла миг: данные не копировались.' }
      ],
      tips: ['Процедуры, функции и представления так переносить не советуют: в тексте их определения останется старая схема. Лучше удалить и создать заново.'],
      see: ['create-schema', 'sp-rename', 'dependencies'], lesson: 'm20l3',
      link: T + 'alter-schema-transact-sql'
    },
    {
      id: 'drop-schema', cat: 'ddl', order: 26, title: 'DROP SCHEMA', aka: ['удалить схему'],
      short: 'Удаляет пустую схему',
      syntax: `DROP SCHEMA [IF EXISTS] имя;`,
      body: '<p>Схема должна быть пустой. Если в ней остались таблицы, представления или процедуры, будет ошибка 3729 с именем первого из них. Каскадного удаления нет.</p>',
      examples: [
        { h: 'Что лежит в схеме, и удаление', write: true, setup: `CREATE SCHEMA tmp;
GO
CREATE TABLE tmp.A (i int);
CREATE TABLE tmp.B (i int);`,
          sql: `SELECT name, type_desc FROM sys.objects WHERE schema_id = SCHEMA_ID('tmp');

DROP TABLE tmp.A, tmp.B;
DROP SCHEMA tmp;

SELECT ISNULL(SCHEMA_ID('tmp'), 0) AS SchemaId;` },
        { h: 'Схема не пуста', write: true, expectError: true, setup: `CREATE SCHEMA tmp;
GO
CREATE TABLE tmp.A (i int);`, sql: `DROP SCHEMA tmp;` }
      ],
      see: ['create-schema', 'alter-schema', 'if-exists', 'err-3729'], lesson: 'm20l3',
      link: T + 'drop-schema-transact-sql'
    },
    {
      id: 'synonym', cat: 'ddl', order: 27, title: 'CREATE SYNONYM', aka: ['синоним', 'псевдоним таблицы', 'короткое имя', 'ярлык'],
      short: 'Второе имя для таблицы, представления или процедуры, в том числе из другой базы',
      syntax: `CREATE SYNONYM [схема.]имя FOR [база.][схема.]объект;
DROP SYNONYM [IF EXISTS] [схема.]имя;`,
      params: [
        ['FOR', 'на что указывает: таблица, представление, процедура, функция, даже на другом сервере']
      ],
      body: '<p>Синоним — ярлык. Скрипты пишут короткое имя, а куда оно ведёт, меняют в одном месте. Изменить синоним нельзя: удалить и создать заново.</p><p>Существование объекта проверяется не при создании, а при обращении.</p>',
      examples: [
        { h: 'Таблица другой базы под коротким именем', write: true,
          sql: `CREATE SYNONYM dbo.ShopProducts FOR Shop.dbo.Products;
GO
SELECT TOP (3) * FROM dbo.ShopProducts;

SELECT name, base_object_name FROM sys.synonyms;` },
        { h: 'Перенаправить на другую таблицу', write: true, setup: `CREATE SYNONYM dbo.CurrentRates FOR dbo.CurrencyRates;`,
          sql: `SELECT COUNT(*) AS Cnt FROM dbo.CurrentRates;

DROP SYNONYM dbo.CurrentRates;
CREATE SYNONYM dbo.CurrentRates FOR dbo.LoanProducts;
GO
SELECT COUNT(*) AS Cnt FROM dbo.CurrentRates;`,
          note: 'Запрос не изменился, а читает он уже другую таблицу.' }
      ],
      tips: ['Чтобы создать синоним, права на сам объект не нужны: их проверят при обращении.', 'Синоним на синоним создать нельзя, и столбцы через него не изменить: <code>ALTER TABLE</code> с синонимом не работает.'],
      see: ['create-view', 'sp-rename', 'create-schema'], lesson: 'm20l3',
      link: T + 'create-synonym-transact-sql'
    },
    {
      id: 'create-type', cat: 'ddl', order: 28, title: 'CREATE TYPE', aka: ['свой тип данных', 'табличный тип', 'пользовательский тип', 'TABLE TYPE'],
      short: 'Создаёт свой тип: именованный обычный или табличный для параметров',
      syntax: `CREATE TYPE [схема.]имя FROM системный_тип [NULL | NOT NULL];

CREATE TYPE [схема.]имя AS TABLE (
    столбец тип [NOT NULL] [PRIMARY KEY], …
);

DROP TYPE [IF EXISTS] [схема.]имя;`,
      params: [
        ['FROM', 'второе имя существующего типа: чтобы телефон везде был одной длины'],
        ['AS TABLE', 'устройство таблицы для переменных и табличных параметров процедур']
      ],
      body: '<p>Команды <code>ALTER TYPE</code> нет. Чтобы изменить тип, удаляют всё, что его использует, затем сам тип и создают заново. Поэтому обычные именованные типы применяют редко, а табличные — часто.</p>',
      examples: [
        { h: 'Табличный тип для списка номеров', write: true,
          sql: `CREATE TYPE dbo.IdList AS TABLE (Id int NOT NULL PRIMARY KEY);
GO
DECLARE @ids dbo.IdList;
INSERT INTO @ids VALUES (1), (5), (9);

SELECT c.ClientID, c.LastName
FROM Clients c
JOIN @ids i ON i.Id = c.ClientID;` },
        { h: 'Свой тип для телефона', write: true,
          sql: `CREATE TYPE dbo.Phone FROM varchar(20) NOT NULL;
GO
CREATE TABLE Contacts (ContactID int PRIMARY KEY, Phone dbo.Phone);

SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH AS Len, IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Contacts';` }
      ],
      see: ['table-valued-parameters', 'table-variables', 'create-table'], lesson: 'm20l3',
      link: T + 'create-type-transact-sql'
    },
    {
      id: 'create-sequence', cat: 'ddl', order: 29, title: 'CREATE SEQUENCE', aka: ['последовательность', 'генератор номеров', 'ALTER SEQUENCE', 'RESTART WITH'],
      short: 'Создаёт отдельный счётчик номеров, не привязанный к таблице',
      syntax: `CREATE SEQUENCE [схема.]имя
    [AS тип]
    [START WITH число]
    [INCREMENT BY шаг]
    [MINVALUE число] [MAXVALUE число]
    [CYCLE | NO CYCLE]
    [CACHE n | NO CACHE];

ALTER SEQUENCE имя RESTART [WITH число];
DROP SEQUENCE [IF EXISTS] имя;`,
      params: [
        ['AS тип', 'по умолчанию <code>bigint</code>'],
        ['START WITH', 'первое число. Не указали — начнётся с минимального числа типа, то есть с огромного отрицательного'],
        ['CYCLE', 'дойдя до конца, начать сначала. По умолчанию — ошибка 11728'],
        ['CACHE n', 'сервер заранее берёт n номеров. Быстрее, но при аварийной остановке они пропадут']
      ],
      body: '<table><tr><th></th><th>IDENTITY</th><th>SEQUENCE</th></tr><tr><td>Где живёт</td><td>столбец одной таблицы</td><td>отдельный объект</td></tr><tr><td>Номер до вставки</td><td>нельзя</td><td>можно</td></tr><tr><td>Общая нумерация таблиц</td><td>нет</td><td>да</td></tr><tr><td>Изменить номер через UPDATE</td><td>нельзя</td><td>можно, это обычный столбец</td></tr></table>',
      examples: [
        { h: 'Счётчик по кругу', write: true,
          sql: `CREATE SEQUENCE dbo.WindowNo AS int START WITH 1 INCREMENT BY 1 MINVALUE 1 MAXVALUE 3 CYCLE;
GO
SELECT ClientID, LastName, NEXT VALUE FOR dbo.WindowNo OVER (ORDER BY ClientID) AS WindowNo
FROM Clients
WHERE ClientID <= 7;`,
          note: 'Клиенты распределены по трём окнам по очереди.' },
        { h: 'Начать заново с нового года', write: true, setup: `CREATE SEQUENCE dbo.DocNo AS int START WITH 1;`,
          sql: `DECLARE @a int = NEXT VALUE FOR dbo.DocNo, @b int;

ALTER SEQUENCE dbo.DocNo RESTART WITH 2027001;
SET @b = NEXT VALUE FOR dbo.DocNo;

SELECT @a AS OldNo, @b AS NewNo;` }
      ],
      tips: ['Последовательность сама не следит за уникальностью: на столбец с номером поставьте <code>PRIMARY KEY</code> или <code>UNIQUE</code>.'],
      see: ['next-value-for', 'identity', 'default-constraint'], lesson: 'm17l3', since: '2012',
      link: T + 'create-sequence-transact-sql'
    },
    {
      id: 'temporal-tables', cat: 'ddl', order: 30, title: 'Таблицы с историей', aka: ['temporal table', 'SYSTEM_VERSIONING', 'история изменений', 'версии строк', 'таблица с управлением версиями'],
      short: 'Сервер сам сохраняет прежние версии каждой строки',
      syntax: `CREATE TABLE dbo.Таблица (
    Ключ      int NOT NULL PRIMARY KEY,
    …,
    ValidFrom datetime2 GENERATED ALWAYS AS ROW START [HIDDEN] NOT NULL,
    ValidTo   datetime2 GENERATED ALWAYS AS ROW END   [HIDDEN] NOT NULL,
    PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo)
) WITH (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.ТаблицаHistory));

ALTER TABLE dbo.Таблица SET (SYSTEM_VERSIONING = OFF);`,
      params: [
        ['ValidFrom, ValidTo', 'с какого и по какой момент версия действовала. Заполняет сервер, время — UTC'],
        ['HIDDEN', 'не показывать столбцы периода в <code>SELECT *</code>'],
        ['HISTORY_TABLE', 'имя таблицы с прежними версиями, обязательно со схемой'],
        ['HISTORY_RETENTION_PERIOD', 'сколько хранить историю, например <code>= 2 YEARS</code>. С версии 2017']
      ],
      body: '<p>При <code>UPDATE</code> и <code>DELETE</code> старая версия строки сама переезжает в таблицу истории. Программу менять не нужно: она работает с обычной таблицей.</p><p>Первичный ключ обязателен. Пока история включена, нельзя выполнить <code>TRUNCATE TABLE</code> и <code>DROP TABLE</code> и поправить историю вручную: сначала <code>SYSTEM_VERSIONING = OFF</code>.</p>',
      examples: [
        { h: 'Кто был до изменения', write: true, setup: RATE,
          sql: `SELECT RateID, Title, Pct FROM dbo.DepositRate;

SELECT RateID, Title, Pct, ValidFrom, ValidTo
FROM dbo.DepositRate FOR SYSTEM_TIME ALL
ORDER BY RateID, ValidFrom;`,
          note: 'В самой таблице одна строка. Вместе с историей — четыре версии, среди них удалённый вклад.' },
        { h: 'Каждое изменение попадает в историю', write: true, setup: RATE,
          sql: `UPDATE dbo.DepositRate SET Pct = 15 WHERE RateID = 1;

SELECT Pct, ValidFrom, ValidTo FROM dbo.DepositRateHistory WHERE RateID = 1 ORDER BY ValidFrom;`,
          note: 'Прежние 14% сами переехали в таблицу истории.' },
        { h: 'Включить для существующей таблицы', write: true, setup: CARDS,
          sql: `ALTER TABLE dbo.Cards ADD
    ValidFrom datetime2 GENERATED ALWAYS AS ROW START HIDDEN NOT NULL
        CONSTRAINT DF_Cards_From DEFAULT '20200101',
    ValidTo datetime2 GENERATED ALWAYS AS ROW END HIDDEN NOT NULL
        CONSTRAINT DF_Cards_To DEFAULT '9999-12-31 23:59:59.9999999',
    PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);
GO
ALTER TABLE dbo.Cards SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.CardsHistory));
GO
UPDATE dbo.Cards SET Holder = N'Исаев' WHERE CardID = 1;

SELECT CardID, Holder FROM dbo.CardsHistory;` },
        { h: 'Удалить таблицу с историей', write: true, setup: RATE,
          sql: `ALTER TABLE dbo.DepositRate SET (SYSTEM_VERSIONING = OFF);
DROP TABLE dbo.DepositRate;
DROP TABLE dbo.DepositRateHistory;

SELECT COUNT(*) AS Cnt FROM sys.tables WHERE name LIKE 'DepositRate%';` }
      ],
      tips: ['Кто изменил строку, история не знает. Добавьте столбец <code>ChangedBy</code> и заполняйте его при изменении.', 'История растёт быстро. Настройте срок хранения и не включайте её для таблиц, где строки меняются каждую секунду.'],
      see: ['for-system-time', 'trigger-after', 'ledger-tables', 'rowversion'], lesson: 'm27l1', since: '2016',
      link: R + 'tables/temporal/overview'
    },
    {
      id: 'for-system-time', cat: 'ddl', order: 31, title: 'FOR SYSTEM_TIME', aka: ['состояние на дату', 'AS OF', 'как было вчера', 'запрос к истории'],
      short: 'Читает таблицу с историей: как было на момент или за период',
      syntax: `FROM таблица FOR SYSTEM_TIME
      AS OF момент
    | FROM начало TO конец
    | BETWEEN начало AND конец
    | CONTAINED IN (начало, конец)
    | ALL`,
      params: [
        ['AS OF', 'версии, действовавшие в этот момент. По одной на строку'],
        ['FROM … TO', 'все версии, которые действовали хотя бы часть периода. Версии, начавшиеся ровно в «конец», не входят'],
        ['BETWEEN … AND', 'то же, но вместе с начавшимися ровно в «конец»'],
        ['CONTAINED IN', 'версии, которые и начались, и закончились внутри периода'],
        ['ALL', 'текущие строки и вся история']
      ],
      body: '<p>Время в истории — UTC. В Бишкеке это на 6 часов меньше местного: полдень 2 ноября — <code>\'2026-11-02 06:00\'</code>. Перевести местное время: <code>@местное AT TIME ZONE \'Central Asia Standard Time\' AT TIME ZONE \'UTC\'</code>.</p>',
      examples: [
        { h: 'Какими были ставки 1 мая', setup: RATE,
          sql: `SELECT RateID, Title, Pct
FROM dbo.DepositRate FOR SYSTEM_TIME AS OF '2026-05-01';`,
          note: 'Вклад «Доллар» закрыли в июле, поэтому в мае он ещё был. Сейчас его в таблице нет.' },
        { h: 'Что действовало во втором полугодии', setup: RATE,
          sql: `SELECT Title, Pct, ValidFrom, ValidTo
FROM dbo.DepositRate FOR SYSTEM_TIME FROM '2026-07-01' TO '2027-01-01'
ORDER BY ValidFrom;`,
          note: 'Ставка 13% началась раньше июля, но часть периода действовала — поэтому она здесь.' },
        { h: 'Сколько раз менялась ставка', setup: RATE,
          sql: `SELECT Title, COUNT(*) AS Versions, MIN(Pct) AS MinPct, MAX(Pct) AS MaxPct
FROM dbo.DepositRate FOR SYSTEM_TIME ALL
GROUP BY Title;` },
        { h: 'Вернуть удалённую строку', write: true, setup: RATE,
          sql: `INSERT INTO dbo.DepositRate (RateID, Title, Pct)
SELECT TOP (1) RateID, Title, Pct
FROM dbo.DepositRateHistory
WHERE RateID = 2
ORDER BY ValidTo DESC;

SELECT RateID, Title, Pct FROM dbo.DepositRate;` }
      ],
      tips: ['<code>FOR SYSTEM_TIME</code> пишут сразу после имени таблицы, до псевдонима.'],
      see: ['temporal-tables'], lesson: 'm27l1', since: '2016',
      link: R + 'tables/temporal/query-data'
    },
    {
      id: 'partitioning', cat: 'ddl', order: 32, title: 'Секционирование', aka: ['секции', 'partition', 'разбить большую таблицу', 'таблица по месяцам'],
      short: 'Большая таблица из частей: снаружи одна, внутри — по месяцам или годам',
      syntax: `CREATE PARTITION FUNCTION pfYear (date)
AS RANGE RIGHT FOR VALUES ('20250101', '20260101');

CREATE PARTITION SCHEME psYear
AS PARTITION pfYear ALL TO ([PRIMARY]);

CREATE TABLE Таблица (… , TransDate date NOT NULL) ON psYear (TransDate);`,
      params: [
        ['функция', 'границы: по какому значению строка попадает в какую секцию'],
        ['схема секционирования', 'в каких файловых группах лежат секции'],
        ['ON схема (столбец)', 'по какому столбцу делить таблицу']
      ],
      body: '<p>Главная выгода — обслуживание. Удалить год данных можно за секунду, отключив секцию, вместо долгого <code>DELETE</code>. Копировать и перестраивать индексы тоже можно по частям.</p><p>Запросам помогает, только если в <code>WHERE</code> есть столбец секционирования: тогда сервер читает нужные секции. Хороший индекс обычно даёт больше.</p><p>Первичный ключ и уникальные индексы должны включать столбец секционирования, иначе быструю замену секций использовать не получится. До 2016 SP1 секционирование было только в редакции Enterprise. В таблице может быть до 15 000 секций.</p>',
      examples: [
        { h: 'Таблица операций по годам', write: true,
          sql: `CREATE PARTITION FUNCTION pfYear (date) AS RANGE RIGHT FOR VALUES ('20250101', '20260101', '20270101');
CREATE PARTITION SCHEME psYear AS PARTITION pfYear ALL TO ([PRIMARY]);

CREATE TABLE dbo.TransBig (
    TransID   int NOT NULL,
    TransDate date NOT NULL,
    Amount    decimal(18, 2) NOT NULL,
    CONSTRAINT PK_TransBig PRIMARY KEY (TransDate, TransID)
) ON psYear (TransDate);

INSERT INTO dbo.TransBig (TransID, TransDate, Amount)
SELECT TransactionID, TransDate, Amount FROM dbo.Transactions;

SELECT partition_number, rows
FROM sys.partitions
WHERE object_id = OBJECT_ID('dbo.TransBig');`,
          note: 'Границ три, секций четыре. Крайние пусты: одна для старых данных, другая для будущих.' },
        { h: 'Запрос читает только нужную секцию', setup: PART,
          sql: `SELECT $PARTITION.pfYear(TransDate) AS PartNo, COUNT(*) AS Cnt, SUM(Amount) AS Total
FROM dbo.TransBig
WHERE TransDate >= '20260101' AND TransDate < '20270101'
GROUP BY $PARTITION.pfYear(TransDate);`,
          note: 'Откройте вкладку «План запроса»: там указано, сколько секций прочитано из четырёх.' }
      ],
      tips: ['До нескольких десятков миллионов строк секции обычно не нужны.', 'Держите крайние секции пустыми: тогда добавить новую границу можно мгновенно.'],
      see: ['partition-function', 'partition-scheme', 'switch-partition', 'columnstore-index', 'partition-number'], lesson: 'm27l2',
      link: R + 'partitions/partitioned-tables-and-indexes'
    },
    {
      id: 'partition-function', cat: 'ddl', order: 33, title: 'CREATE PARTITION FUNCTION', aka: ['функция секционирования', 'RANGE RIGHT', 'RANGE LEFT', 'SPLIT RANGE', 'MERGE RANGE'],
      short: 'Задаёт границы секций',
      syntax: `CREATE PARTITION FUNCTION имя (тип)
AS RANGE [LEFT | RIGHT] FOR VALUES (граница1, граница2, …);

ALTER PARTITION FUNCTION имя () SPLIT RANGE (новая_граница);
ALTER PARTITION FUNCTION имя () MERGE RANGE (лишняя_граница);
DROP PARTITION FUNCTION имя;`,
      params: [
        ['LEFT', 'граница входит в секцию слева. Действует по умолчанию'],
        ['RIGHT', 'граница входит в секцию справа. Удобно для дат: 1 января попадает в новый год'],
        ['SPLIT RANGE', 'добавить границу: одна секция станет двумя'],
        ['MERGE RANGE', 'убрать границу: две секции станут одной'],
        ['$PARTITION.имя(значение)', 'в какую секцию попадёт значение']
      ],
      body: '<p>Границ n — секций n + 1. Перед <code>SPLIT</code> нужно сказать схеме, куда положить новую секцию: <code>ALTER PARTITION SCHEME … NEXT USED</code>.</p><table><tr><th>Значение</th><th>LEFT, граница 20260101</th><th>RIGHT, граница 20260101</th></tr><tr><td>31.12.2025</td><td>секция 1</td><td>секция 1</td></tr><tr><td>01.01.2026</td><td>секция 1</td><td>секция 2</td></tr></table>',
      examples: [
        { h: 'LEFT и RIGHT: куда попадает сама граница', write: true,
          sql: `CREATE PARTITION FUNCTION pfL (int) AS RANGE LEFT FOR VALUES (10, 20);
CREATE PARTITION FUNCTION pfR (int) AS RANGE RIGHT FOR VALUES (10, 20);

SELECT v.n, $PARTITION.pfL(v.n) AS PartLeft, $PARTITION.pfR(v.n) AS PartRight
FROM (VALUES (5), (10), (11), (20), (21)) AS v (n);`,
          note: 'Число 10 при <code>LEFT</code> остаётся в секции 1, при <code>RIGHT</code> открывает секцию 2.' },
        { h: 'Добавить следующий год', write: true, setup: PART,
          sql: `ALTER PARTITION SCHEME psYear NEXT USED [PRIMARY];
ALTER PARTITION FUNCTION pfYear () SPLIT RANGE ('20280101');

SELECT f.name, v.boundary_id, v.value
FROM sys.partition_functions f
JOIN sys.partition_range_values v ON v.function_id = f.function_id;` },
        { h: 'Забыли NEXT USED', write: true, expectError: true, setup: PART,
          sql: `ALTER PARTITION FUNCTION pfYear () SPLIT RANGE ('20280101');
ALTER PARTITION FUNCTION pfYear () SPLIT RANGE ('20290101');`,
          note: 'Первый раз прошёл: место подсказала сама схема при создании. Для второго его уже нет — ошибка 7710.' }
      ],
      tips: ['Делить и сливать лучше пустые секции: иначе сервер перемещает строки и пишет всё в журнал.'],
      see: ['partitioning', 'partition-scheme', 'switch-partition'], lesson: 'm27l2',
      link: T + 'create-partition-function-transact-sql'
    },
    {
      id: 'partition-scheme', cat: 'ddl', order: 34, title: 'CREATE PARTITION SCHEME', aka: ['схема секционирования', 'NEXT USED', 'файловые группы секций'],
      short: 'Раскладывает секции по файловым группам',
      syntax: `CREATE PARTITION SCHEME имя
AS PARTITION функция
{ TO (группа1, группа2, …) | ALL TO (группа) };

ALTER PARTITION SCHEME имя NEXT USED группа;
DROP PARTITION SCHEME имя;`,
      params: [
        ['TO (…)', 'по группе на каждую секцию: групп должно быть не меньше, чем секций'],
        ['ALL TO ([PRIMARY])', 'все секции в одной группе. Самый простой вариант'],
        ['NEXT USED', 'куда положить секцию, которую создаст следующий SPLIT']
      ],
      body: '<p>Разные группы нужны, чтобы старые годы хранить на дешёвом диске, сделать их доступными только для чтения и копировать отдельно.</p>',
      examples: [
        { h: 'Старое — на медленный диск', write: true,
          setup: 'ALTER DATABASE Bank ADD FILEGROUP FG_Archive;\nALTER DATABASE Bank ADD FILEGROUP FG_Current;',
          sql: `CREATE PARTITION FUNCTION pfYear (date) AS RANGE RIGHT FOR VALUES ('20250101', '20260101', '20270101');
CREATE PARTITION SCHEME psYear
AS PARTITION pfYear TO (FG_Archive, FG_Archive, FG_Current, FG_Current);

SELECT d.destination_id AS PartNo, s.name AS FileGroupName
FROM sys.destination_data_spaces d
JOIN sys.data_spaces s ON s.data_space_id = d.data_space_id
ORDER BY d.destination_id;`,
          note: 'Файловые группы <code>FG_Archive</code> и <code>FG_Current</code> созданы заранее: схема принимает только те, что уже есть в базе.' },
        { h: 'Сколько места занимает каждая секция', setup: PART,
          sql: `SELECT p.partition_number, fg.name AS FileGroupName, p.rows, a.total_pages * 8 AS SizeKB
FROM sys.partitions AS p
JOIN sys.allocation_units AS a ON a.container_id = p.hobt_id
JOIN sys.filegroups AS fg ON fg.data_space_id = a.data_space_id
WHERE p.object_id = OBJECT_ID(N'dbo.TransBig') AND p.index_id = 1;` }
      ],
      see: ['partitioning', 'partition-function'], lesson: 'm27l2',
      link: T + 'create-partition-scheme-transact-sql'
    },
    {
      id: 'switch-partition', cat: 'ddl', order: 35, title: 'SWITCH PARTITION', aka: ['заменить секцию', 'быстро удалить старые данные', 'скользящее окно', 'архив за секунду'],
      short: 'Мгновенно переносит секцию из одной таблицы в другую',
      syntax: `ALTER TABLE таблица SWITCH PARTITION номер TO архив [PARTITION номер];
ALTER TABLE загрузка SWITCH TO таблица PARTITION номер;`,
      params: [
        ['архив', 'пустая таблица (или секция) с точно таким же устройством: столбцы, типы, индексы, файловая группа']
      ],
      body: '<p>Строки не копируются: меняется запись о том, кому принадлежат страницы. Поэтому и миллиард строк переносится за доли секунды.</p><p>При обратной замене — из таблицы загрузки — на ней должен быть <code>CHECK</code>, который доказывает, что все строки подходят под границы секции.</p>',
      examples: [
        { h: 'Перенести 2025 год в архив', write: true, setup: PART,
          sql: `CREATE TABLE dbo.TransBig_2025 (
    TransID int NOT NULL, TransDate date NOT NULL, Amount decimal(18, 2) NOT NULL,
    CONSTRAINT PK_TransBig_2025 PRIMARY KEY (TransDate, TransID)
);

DECLARE @p int = $PARTITION.pfYear('20250615');
SELECT @p AS PartNo;

ALTER TABLE dbo.TransBig SWITCH PARTITION 2 TO dbo.TransBig_2025;

SELECT (SELECT COUNT(*) FROM dbo.TransBig) AS LeftInTable,
       (SELECT COUNT(*) FROM dbo.TransBig_2025) AS InArchive;` },
        { h: 'Просто очистить секцию', write: true, setup: PART,
          sql: `TRUNCATE TABLE dbo.TransBig WITH (PARTITIONS (2));

SELECT partition_number, rows
FROM sys.partitions
WHERE object_id = OBJECT_ID('dbo.TransBig');` },
        { h: 'Вернуть без CHECK не получится', write: true, expectError: true, setup: PART,
          sql: `CREATE TABLE dbo.Load2027 (
    TransID int NOT NULL, TransDate date NOT NULL, Amount decimal(18, 2) NOT NULL,
    CONSTRAINT PK_Load2027 PRIMARY KEY (TransDate, TransID)
);
INSERT INTO dbo.Load2027 VALUES (1, '20270110', 100);

ALTER TABLE dbo.Load2027 SWITCH TO dbo.TransBig PARTITION 4;`,
          note: 'Нужно доказать, что строки из 2027 года: <code>CHECK (TransDate &gt;= \'20270101\')</code>.' }
      ],
      tips: ['Ошибки 4900–4999 при замене говорят, чем таблицы отличаются: индекс, сжатие, вычисляемый столбец.'],
      see: ['partitioning', 'truncate-table', 'batch-load'], lesson: 'm27l2',
      link: R + 'partitions/partitioned-tables-and-indexes'
    },
    {
      id: 'graph-tables', cat: 'ddl', order: 36, title: 'Графовые таблицы', aka: ['AS NODE', 'AS EDGE', 'граф', 'MATCH', 'SHORTEST_PATH', 'связи между людьми'],
      short: 'Узлы и рёбра: кто с кем связан и через кого',
      syntax: `CREATE TABLE Узел (…) AS NODE;
CREATE TABLE Ребро [(…)] AS EDGE;

INSERT INTO Ребро ($from_id, $to_id)
VALUES ((SELECT $node_id FROM Узел WHERE …), (SELECT $node_id FROM Узел WHERE …));

SELECT …
FROM Узел AS a, Ребро AS r, Узел AS b
WHERE MATCH(a-(r)->b);`,
      params: [
        ['AS NODE', 'таблица узлов: люди, компании, счета. Сервер добавляет столбец <code>$node_id</code>'],
        ['AS EDGE', 'таблица связей: столбцы <code>$edge_id</code>, <code>$from_id</code>, <code>$to_id</code>'],
        ['MATCH', 'рисунок связи стрелками: <code>a-(r)-&gt;b</code>'],
        ['SHORTEST_PATH', 'кратчайшая цепочка связей. С версии 2019'],
        ['CONNECTION', 'ограничение ребра: какие узлы можно соединять. С версии 2019']
      ],
      body: '<p>Удобно, когда вопрос — о цепочках: деньги прошли через три компании, клиент и поручитель связаны родством. Обычными таблицами это тоже решается, но с каждым шагом добавляется новый <code>JOIN</code>.</p>',
      examples: [
        { h: 'Поручители клиентов', noRun: true,
          sql: `CREATE TABLE Person (PersonID int PRIMARY KEY, Name nvarchar(100)) AS NODE;
CREATE TABLE Guarantees (LoanID int) AS EDGE;

INSERT INTO Person VALUES (1, N'Асанов'), (2, N'Ким'), (3, N'Петров');
INSERT INTO Guarantees ($from_id, $to_id, LoanID)
VALUES ((SELECT $node_id FROM Person WHERE PersonID = 1), (SELECT $node_id FROM Person WHERE PersonID = 2), 7001),
       ((SELECT $node_id FROM Person WHERE PersonID = 2), (SELECT $node_id FROM Person WHERE PersonID = 3), 7002);

SELECT a.Name AS Guarantor, b.Name AS Borrower, c.Name AS ThroughOne
FROM Person a, Guarantees g1, Person b, Guarantees g2, Person c
WHERE MATCH(a-(g1)->b-(g2)->c);`,
          note: 'Найдёт цепочку Асанов → Ким → Петров.' },
        { h: 'Кратчайшая цепочка', noRun: true,
          sql: `SELECT a.Name AS StartPerson,
       STRING_AGG(b.Name, N' → ') WITHIN GROUP (GRAPH PATH) AS Path_,
       COUNT(b.Name) WITHIN GROUP (GRAPH PATH) AS Steps
FROM Person AS a, Guarantees FOR PATH AS g, Person FOR PATH AS b
WHERE MATCH(SHORTEST_PATH(a(-(g)->b)+)) AND a.Name = N'Асанов';`,
          note: '<code>+</code> значит «один шаг или больше». Можно ограничить: <code>{1,3}</code>.' }
      ],
      see: ['create-table', 'foreign-key'], lesson: 'm27l3', since: '2017',
      link: R + 'graphs/sql-graph-overview'
    },
    {
      id: 'memory-optimized', cat: 'ddl', order: 37, title: 'Таблицы In-Memory', aka: ['MEMORY_OPTIMIZED', 'таблица в памяти', 'Hekaton', 'In-Memory OLTP'],
      short: 'Таблица целиком живёт в памяти и работает без блокировок',
      syntax: `CREATE TABLE dbo.Имя (
    столбец тип NOT NULL PRIMARY KEY NONCLUSTERED [HASH WITH (BUCKET_COUNT = 1000000)],
    …
) WITH (MEMORY_OPTIMIZED = ON, DURABILITY = SCHEMA_AND_DATA | SCHEMA_ONLY);`,
      params: [
        ['MEMORY_OPTIMIZED = ON', 'строки в памяти. Базе сначала нужна файловая группа <code>CONTAINS MEMORY_OPTIMIZED_DATA</code>'],
        ['SCHEMA_AND_DATA', 'по умолчанию: данные переживут перезапуск сервера'],
        ['SCHEMA_ONLY', 'после перезапуска таблица останется пустой. Быстрее, годится для сеансов и промежуточных данных'],
        ['HASH', 'индекс для точного поиска <code>=</code>. Для диапазонов нужен обычный <code>NONCLUSTERED</code>']
      ],
      body: '<p>Помогает там, где тысячи сеансов одновременно пишут в одну таблицу и ждут блокировок. Для отчётов и больших чтений пользы мало: там нужен columnstore.</p><p>Вся таблица должна помещаться в память сервера. Нехватка памяти остановит изменения.</p>',
      examples: [
        { h: 'Таблица сеансов', noRun: true,
          sql: `ALTER DATABASE Bank ADD FILEGROUP fg_mem CONTAINS MEMORY_OPTIMIZED_DATA;
ALTER DATABASE Bank ADD FILE (NAME = 'mem1', FILENAME = 'D:\\data\\bank_mem1') TO FILEGROUP fg_mem;
GO
CREATE TABLE dbo.WebSession (
    SessionID uniqueidentifier NOT NULL PRIMARY KEY NONCLUSTERED HASH WITH (BUCKET_COUNT = 200000),
    ClientID  int NOT NULL,
    LastSeen  datetime2(0) NOT NULL
) WITH (MEMORY_OPTIMIZED = ON, DURABILITY = SCHEMA_ONLY);` },
        { h: 'Табличный тип в памяти — без tempdb', write: true,
          sql: `CREATE TYPE dbo.IdListMem AS TABLE (
    Id int NOT NULL PRIMARY KEY NONCLUSTERED
) WITH (MEMORY_OPTIMIZED = ON);
GO
DECLARE @ids dbo.IdListMem;
INSERT INTO @ids VALUES (1), (2), (3);

SELECT c.ClientID, c.LastName FROM @ids i JOIN Clients c ON c.ClientID = i.Id;`,
          note: 'В курсе тип работает как обычный. На сервере базе нужна файловая группа для таблиц в памяти.' }
      ],
      tips: ['Удалить файловую группу для таких таблиц из базы непросто: пробуйте на тестовой базе.', 'С версии 2016 SP1 доступно и в редакциях Standard и Express, но с ограничением по памяти.'],
      see: ['tempdb', 'columnstore-index', 'temp-tables'], lesson: 'm27l3', since: '2014',
      link: R + 'in-memory-oltp/introduction-to-memory-optimized-tables'
    },
    {
      id: 'ledger-tables', cat: 'ddl', order: 38, title: 'Таблицы LEDGER', aka: ['реестр', 'защита от подделки', 'блокчейн', 'ledger'],
      short: 'Таблица, где подделку данных можно обнаружить',
      syntax: `CREATE TABLE dbo.Имя (…)
WITH (SYSTEM_VERSIONING = ON, LEDGER = ON);              -- менять можно, но всё записывается

CREATE TABLE dbo.Имя (…)
WITH (LEDGER = ON (APPEND_ONLY = ON));                   -- только добавлять`,
      params: [
        ['LEDGER = ON', 'изменения каждой транзакции связываются в цепочку контрольных сумм'],
        ['APPEND_ONLY = ON', 'изменить или удалить строку нельзя никому'],
        ['дайджест', 'контрольная сумма базы. Хранят отдельно от сервера и сверяют процедурой <code>sp_verify_database_ledger</code>']
      ],
      body: '<p>Обычную историю администратор может переписать. Здесь он тоже может добраться до файлов, но проверка покажет расхождение. Нужно там, где цифры доказывают третьей стороне: платежи, решения по кредитам, журналы доступа.</p><p>Выключить <code>LEDGER</code> у таблицы нельзя.</p>',
      examples: [
        { h: 'Журнал решений — только добавление', noRun: true,
          sql: `CREATE TABLE dbo.CreditDecision (
    DecisionID int IDENTITY(1, 1) NOT NULL,
    LoanID     int NOT NULL,
    Decision   nvarchar(20) NOT NULL,
    DecidedBy  nvarchar(128) NOT NULL
) WITH (LEDGER = ON (APPEND_ONLY = ON));

EXEC sys.sp_generate_database_ledger_digest;   -- сохраните результат вне сервера` },
        { h: 'Кто и что менял', noRun: true,
          sql: `CREATE TABLE dbo.Limits (ClientID int NOT NULL PRIMARY KEY, Amount decimal(18, 2) NOT NULL)
WITH (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.LimitsHistory), LEDGER = ON);

SELECT l.*, t.commit_time, t.principal_name
FROM dbo.Limits_Ledger AS l
JOIN sys.database_ledger_transactions AS t ON t.transaction_id = l.ledger_transaction_id
ORDER BY t.commit_time;`,
          note: 'Представление <code>Limits_Ledger</code> сервер создаёт сам: в нём каждое изменение и его автор.' }
      ],
      see: ['temporal-tables', 'trigger-after'], lesson: 'm27l3', since: '2022',
      link: R + 'security/ledger/ledger-overview'
    },
    {
      id: 'extended-properties', cat: 'ddl', order: 39, title: 'Комментарии к таблицам и столбцам', aka: ['sp_addextendedproperty', 'MS_Description', 'описание столбца', 'расширенные свойства', 'документировать базу'],
      short: 'Описание таблицы или столбца, которое хранится в самой базе',
      syntax: `EXEC sys.sp_addextendedproperty
    @name = N'MS_Description', @value = N'описание',
    @level0type = N'SCHEMA', @level0name = N'dbo',
    @level1type = N'TABLE',  @level1name = N'таблица'
    [, @level2type = N'COLUMN', @level2name = N'столбец'];

EXEC sys.sp_updateextendedproperty …;   -- изменить
EXEC sys.sp_dropextendedproperty …;     -- удалить`,
      params: [
        ['@name', 'имя свойства. <code>MS_Description</code> показывает SSMS в поле «Описание»'],
        ['@value', 'текст, до 7500 байт'],
        ['@level2type', 'для столбца — COLUMN, для ограничения — CONSTRAINT, для индекса — INDEX']
      ],
      body: '<p>Команды <code>COMMENT ON</code>, как в PostgreSQL и Oracle, в SQL Server нет: описания хранят как расширенные свойства. Их читают SSMS и программы, которые строят документацию по базе.</p>',
      examples: [
        { h: 'Описать таблицу и столбец', write: true,
          sql: `EXEC sys.sp_addextendedproperty N'MS_Description', N'Счета клиентов во всех валютах',
     N'SCHEMA', N'dbo', N'TABLE', N'Accounts';

EXEC sys.sp_addextendedproperty N'MS_Description', N'Остаток в валюте счёта, не в сомах',
     N'SCHEMA', N'dbo', N'TABLE', N'Accounts', N'COLUMN', N'Balance';` },
        { h: 'Прочитать все описания',
          setup: `EXEC sys.sp_addextendedproperty N'MS_Description', N'Счета клиентов во всех валютах', N'SCHEMA', N'dbo', N'TABLE', N'Accounts';
EXEC sys.sp_addextendedproperty N'MS_Description', N'Остаток в валюте счёта, не в сомах', N'SCHEMA', N'dbo', N'TABLE', N'Accounts', N'COLUMN', N'Balance';`,
          sql: `SELECT OBJECT_NAME(p.major_id) AS TableName, c.name AS ColumnName, p.value AS Description
FROM sys.extended_properties AS p
LEFT JOIN sys.columns AS c ON c.object_id = p.major_id AND c.column_id = p.minor_id
WHERE p.class = 1 AND p.name = N'MS_Description'
ORDER BY TableName, p.minor_id;` }
      ],
      tips: ['Описывайте то, чего не видно из имени: единицы, валюту, откуда берётся значение, что значат коды.'],
      see: ['create-table', 'comments', 'dependencies'], lesson: 'm20l3',
      link: R + 'system-stored-procedures/sp-addextendedproperty-transact-sql'
    }
  ]);
})();
