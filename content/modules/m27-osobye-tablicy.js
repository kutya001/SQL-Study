/* Модуль 27. Особые таблицы */
COURSE.addModule({
  id: 'm27', num: 27, part: 'dev',
  title: 'Особые таблицы',
  short: 'История изменений, секции, колоночный индекс — и ещё пять инструментов, о которых полезно знать.',
  goal: '<p>Обычной таблицы с индексами хватает почти всегда. Но бывают задачи, где её мало: «покажите, каким был тариф в марте», «удалите старый год за секунду», «посчитайте итог по миллиарду строк». Для них в SQL Server есть особые виды таблиц.</p>' +
    '<p>Первые два урока — практика: таблицы с историей, секции, колоночный индекс. Третий — обзор: что ещё есть и как понять, что пора это брать.</p>',
  read: [
    ['Документация Microsoft: темпоральные таблицы', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/tables/temporal/overview'],
    ['Документация Microsoft: секционированные таблицы', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/partitions/partitioned-tables-and-indexes'],
    ['Документация Microsoft: колоночные индексы', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/indexes/columnstore-indexes-overview'],
    ['Документация Microsoft: сжатие данных', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/data-compression/data-compression'],
    ['Документация Microsoft: отслеживание изменений (CDC и Change Tracking)', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/track-changes/track-data-changes-sql-server']
  ],
  lessons: [
    {
      id: 'm27l1', title: 'Таблицы с историей', minutes: 18,
      steps: [
        {
          t: 'text', title: 'Каким был тариф в марте?',
          html: '<p>Клиент спорит: в марте с него сняли 120 сомов, а в тарифах написано 150. Кто прав? Обычная таблица помнит только <b>сейчас</b>: новая цена стёрла старую.</p>' +
            '<p>Можно писать историю самим — триггером, как в модуле 23. А можно попросить сервер. <b>Темпоральная таблица</b> (system-versioned temporal table, с SQL Server 2016) сама складывает прежние версии строк в отдельную таблицу истории.</p>' +
            '<p>Для этого нужны три вещи:</p>' +
            '<ul><li>первичный ключ;</li>' +
            '<li>два столбца <code>datetime2</code>: с какого момента строка действует и до какого. Заполняет их сервер;</li>' +
            '<li>включённая настройка <code>SYSTEM_VERSIONING</code> и имя таблицы истории.</li></ul>' +
            '<p>Работать с такой таблицей можно как с обычной: те же <code>INSERT</code>, <code>UPDATE</code>, <code>DELETE</code>, программы переписывать не нужно.</p>'
        },
        {
          t: 'example', title: 'Создать и изменить', write: true,
          sql: "CREATE TABLE Tariffs (\n    TariffID int NOT NULL PRIMARY KEY,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START NOT NULL,\n    ValidTo   datetime2(0) GENERATED ALWAYS AS ROW END NOT NULL,\n    PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo)\n)\nWITH (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.TariffsHistory));\n\nINSERT INTO Tariffs (TariffID, TariffName, Fee)\nVALUES (1, N'Базовый', 100), (2, N'Премиум', 500);\n\nWAITFOR DELAY '00:05:00';      -- прошло пять минут\nUPDATE Tariffs SET Fee = 120 WHERE TariffID = 1;\n\nWAITFOR DELAY '00:05:00';      -- ещё пять\nDELETE FROM Tariffs WHERE TariffID = 2;\n\nSELECT * FROM Tariffs;\nSELECT * FROM TariffsHistory;",
          after: '<p>В самой таблице — только то, что действует сейчас. Конец периода у таких строк — 9999 год, то есть «пока не изменится». В истории — старая цена «Базового» и удалённый «Премиум», каждая со своими датами.</p>' +
            '<p>На настоящем сервере <code>WAITFOR</code> действительно ждал бы десять минут. В курсе часы просто переводятся вперёд.</p>'
        },
        {
          t: 'text', title: 'Спросить о прошлом',
          html: '<p>После имени таблицы пишут <code>FOR SYSTEM_TIME</code> и уточняют, что нужно. Сервер сам соберёт строки из обеих таблиц:</p>' +
            '<table><tr><th>Запись</th><th>Что вернёт</th></tr>' +
            "<tr><td><code>AS OF '20260315'</code></td><td>таблицу, какой она была в этот миг. Нужна чаще всего</td></tr>" +
            '<tr><td><code>FROM a TO b</code></td><td>все версии, которые действовали хоть миг между <code>a</code> и <code>b</code>. Начавшиеся ровно в <code>b</code> не входят</td></tr>' +
            '<tr><td><code>BETWEEN a AND b</code></td><td>то же, но начавшиеся ровно в <code>b</code> входят</td></tr>' +
            '<tr><td><code>CONTAINED IN (a, b)</code></td><td>версии, которые и начались, и закончились внутри периода</td></tr>' +
            '<tr><td><code>ALL</code></td><td>всё, что было и есть</td></tr></table>' +
            '<div class="warn"><b>Время — по Гринвичу</b>Сервер пишет в эти столбцы время <b>UTC</b>. В Бишкеке оно на шесть часов больше. «Начало 1 марта по Бишкеку» — это <code>\'2026-02-28 18:00\'</code>.</div>'
        },
        {
          t: 'example', title: 'Тариф на 15 марта',
          setup: "CREATE TABLE Tariffs (\n    TariffID int NOT NULL PRIMARY KEY,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nCREATE TABLE TariffsHistory (\n    TariffID int NOT NULL,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nINSERT INTO Tariffs (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 150, '20260601', '99991231 23:59:59'),\n(2, N'Премиум', 500, '20250101', '99991231 23:59:59'),\n(4, N'Молодёжный', 50, '20260901', '99991231 23:59:59');\nINSERT INTO TariffsHistory (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 100, '20250101', '20260201'),\n(1, N'Базовый', 120, '20260201', '20260601'),\n(3, N'Студенческий', 0, '20250901', '20260701');\nALTER TABLE Tariffs ADD PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);\nALTER TABLE Tariffs SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.TariffsHistory));",
          html: '<p>В таблице тарифов уже накопилась история за полтора года. Кто прав в споре?</p>',
          sql: "SELECT TariffName, Fee\nFROM Tariffs FOR SYSTEM_TIME AS OF '20260315';\n\nSELECT TariffName, Fee, ValidFrom, ValidTo\nFROM Tariffs FOR SYSTEM_TIME ALL\nWHERE TariffID = 1\nORDER BY ValidFrom;",
          after: '<p>В марте «Базовый» стоил 120: сняли верно, а 150 стало только в июне. Заметьте «Студенческий» в первом результате: сейчас такого тарифа нет вообще, но в марте он был.</p>' +
            "<p>Попробуйте <code>AS OF '20250601'</code>. А потом замените <code>ALL</code> на <code>CONTAINED IN ('20250101', '20260601')</code>.</p>"
        },
        {
          t: 'example', title: 'Было и стало рядом',
          setup: "CREATE TABLE Tariffs (\n    TariffID int NOT NULL PRIMARY KEY,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nCREATE TABLE TariffsHistory (\n    TariffID int NOT NULL,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nINSERT INTO Tariffs (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 150, '20260601', '99991231 23:59:59'),\n(2, N'Премиум', 500, '20250101', '99991231 23:59:59'),\n(4, N'Молодёжный', 50, '20260901', '99991231 23:59:59');\nINSERT INTO TariffsHistory (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 100, '20250101', '20260201'),\n(1, N'Базовый', 120, '20260201', '20260601'),\n(3, N'Студенческий', 0, '20250901', '20260701');\nALTER TABLE Tariffs ADD PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);\nALTER TABLE Tariffs SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.TariffsHistory));",
          html: '<p>Одну таблицу можно соединить с её же прошлым. Что изменилось с 15 марта?</p>',
          sql: "SELECT COALESCE(n.TariffName, w.TariffName) AS TariffName,\n       w.Fee AS InMarch,\n       n.Fee AS Now\nFROM Tariffs FOR SYSTEM_TIME AS OF '20260315' AS w\nFULL JOIN Tariffs AS n ON n.TariffID = w.TariffID\nWHERE w.TariffID IS NULL OR n.TariffID IS NULL OR w.Fee <> n.Fee;",
          after: '<p>«Базовый» подорожал, «Студенческий» закрыли, «Молодёжный» появился. <code>FULL JOIN</code> нужен, чтобы увидеть и новое, и исчезнувшее. Псевдоним ставят <b>после</b> <code>FOR SYSTEM_TIME …</code>.</p>'
        },
        {
          t: 'example', title: 'Включить историю у таблицы, которая уже есть', write: true,
          html: '<p>Справочник кредитных продуктов работает давно. Добавим ему память, ничего не ломая:</p>',
          sql: "ALTER TABLE LoanProducts ADD\n    ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL\n        CONSTRAINT DF_LoanProducts_From DEFAULT '20260101',\n    ValidTo datetime2(0) GENERATED ALWAYS AS ROW END HIDDEN NOT NULL\n        CONSTRAINT DF_LoanProducts_To DEFAULT '99991231 23:59:59',\n    PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);\n\nALTER TABLE LoanProducts\nSET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.LoanProductsHistory));\n\nUPDATE LoanProducts SET MaxRate = 24 WHERE ProductID = 1;\n\nSELECT * FROM LoanProducts;\nSELECT ProductID, MaxRate, ValidFrom, ValidTo\nFROM LoanProducts FOR SYSTEM_TIME ALL\nWHERE ProductID = 1;",
          after: '<p>Значения по умолчанию нужны для строк, которые уже лежат в таблице. Слово <code>HIDDEN</code> прячет новые столбцы от <code>SELECT *</code> и от <code>INSERT</code> без списка столбцов: старые программы ничего не заметят. Нужны — назовите их по имени.</p>'
        },
        {
          t: 'example', title: 'Историю не подправить', write: true, expectError: true,
          setup: "CREATE TABLE Tariffs (\n    TariffID int NOT NULL PRIMARY KEY,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nCREATE TABLE TariffsHistory (\n    TariffID int NOT NULL,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nINSERT INTO Tariffs (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 150, '20260601', '99991231 23:59:59'),\n(2, N'Премиум', 500, '20250101', '99991231 23:59:59'),\n(4, N'Молодёжный', 50, '20260901', '99991231 23:59:59');\nINSERT INTO TariffsHistory (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 100, '20250101', '20260201'),\n(1, N'Базовый', 120, '20260201', '20260601'),\n(3, N'Студенческий', 0, '20250901', '20260701');\nALTER TABLE Tariffs ADD PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);\nALTER TABLE Tariffs SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.TariffsHistory));",
          sql: 'UPDATE TariffsHistory SET Fee = 150 WHERE TariffID = 1;\nGO\n-- Удалить можно только так: сначала отключить историю\nALTER TABLE Tariffs SET (SYSTEM_VERSIONING = OFF);\nDROP TABLE Tariffs;\nDROP TABLE TariffsHistory;',
          after: '<p>Ошибка 13561: пока история включена, менять её нельзя даже владельцу базы. Именно за это её любят аудиторы. Но это защита от случайности, а не от злого умысла: тот, кто вправе выполнить <code>SYSTEM_VERSIONING = OFF</code>, потом исправит что угодно. От этого защищает ledger — о нём в уроке 3.</p>'
        },
        {
          t: 'text', title: 'О чём помнить',
          html: '<ul><li><b>Кто</b> изменил строку, история не знает — только когда и что. Нужен автор — добавьте столбец с именем, и он попадёт в историю вместе с остальными.</li>' +
            '<li>Команда, которая ничего не поменяла (<code>SET Fee = Fee</code>), всё равно создаёт новую версию.</li>' +
            '<li>Все изменения одной транзакции получают одно время — её начало.</li>' +
            '<li><code>TRUNCATE TABLE</code> и <code>DROP TABLE</code> не работают, пока история включена.</li>' +
            '<li>История растёт. С версии 2017 ей можно задать срок: <code>HISTORY_RETENTION_PERIOD = 3 YEARS</code>, старое сервер удалит сам.</li></ul>' +
            '<div class="tip"><b>Когда брать</b>Справочники, цены, лимиты, оклады, договоры: меняются нечасто, а прошлое спрашивают. Таблице, где каждую секунду меняются тысячи строк, — остатки, счётчики — история обойдётся дорого.</div>'
        },
        {
          t: 'quiz', id: 'm27l1q1',
          q: '<p>Из темпоральной таблицы удалили строку командой <code>DELETE</code>. Где её искать?</p>',
          options: ['Нигде, она удалена', 'В таблице истории: у неё появилась дата окончания', 'В самой таблице, с пометкой', 'Только в резервной копии'],
          answer: 1,
          explain: 'Удаление для истории — это конец периода. Запрос AS OF на любой момент до удаления покажет строку как ни в чём не бывало.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm27l1t1', title: 'Лимиты с памятью', write: true,
          text: '<p>Лимиты по картам меняют, и клиенты потом спрашивают, каким был лимит. Создайте темпоральную таблицу <code>CardLimits</code>:</p>' +
            '<ul><li><code>CardID</code> — <code>int</code>, первичный ключ;</li>' +
            '<li><code>DayLimit</code> — <code>decimal(18, 2)</code>, обязательный;</li>' +
            '<li><code>ValidFrom</code> и <code>ValidTo</code> — <code>datetime2(0)</code>, начало и конец периода.</li></ul>' +
            '<p>Таблица истории — <code>dbo.CardLimitsHistory</code>.</p>',
          solution: 'CREATE TABLE CardLimits (\n    CardID int NOT NULL PRIMARY KEY,\n    DayLimit decimal(18, 2) NOT NULL,\n    ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START NOT NULL,\n    ValidTo   datetime2(0) GENERATED ALWAYS AS ROW END NOT NULL,\n    PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo)\n)\nWITH (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.CardLimitsHistory));',
          probe: [
            "SELECT t.name, t.temporal_type_desc, h.name AS HistoryTable FROM sys.tables t LEFT JOIN sys.tables h ON h.object_id = t.history_table_id WHERE t.name = 'CardLimits';",
            "SELECT name, TYPE_NAME(user_type_id) AS TypeName, scale, is_nullable FROM sys.columns WHERE object_id = OBJECT_ID('CardLimits');",
            {
              sql: 'INSERT INTO CardLimits (CardID, DayLimit) VALUES (1, 50000); UPDATE CardLimits SET DayLimit = 80000 WHERE CardID = 1; SELECT CardID, DayLimit FROM CardLimitsHistory;',
              msg: 'После UPDATE прежний лимит должен оказаться в истории'
            }
          ],
          hint: 'Образец — в шаге 2. Имя таблицы истории пишут вместе со схемой: dbo.…',
          wrong: ['CREATE TABLE CardLimits (CardID int NOT NULL PRIMARY KEY, DayLimit decimal(18, 2) NOT NULL, ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START NOT NULL, ValidTo datetime2(0) GENERATED ALWAYS AS ROW END NOT NULL, PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo));', 'CREATE TABLE CardLimits (CardID int NOT NULL PRIMARY KEY, DayLimit decimal(18, 2) NOT NULL, ValidFrom datetime2(0) NOT NULL, ValidTo datetime2(0) NOT NULL); CREATE TABLE CardLimitsHistory (CardID int, DayLimit decimal(18, 2));'],
          alsoOk: ['CREATE TABLE dbo.CardLimits (CardID int NOT NULL, DayLimit decimal(18, 2) NOT NULL, ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START NOT NULL, ValidTo datetime2(0) GENERATED ALWAYS AS ROW END NOT NULL, PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo), CONSTRAINT PK_CL PRIMARY KEY (CardID)); ALTER TABLE CardLimits SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.CardLimitsHistory));']
        },
        {
          t: 'task', id: 'm27l1t2', title: 'Прайс на прошлый Новый год', write: true,
          setup: "CREATE TABLE Tariffs (\n    TariffID int NOT NULL PRIMARY KEY,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nCREATE TABLE TariffsHistory (\n    TariffID int NOT NULL,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nINSERT INTO Tariffs (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 150, '20260601', '99991231 23:59:59'),\n(2, N'Премиум', 500, '20250101', '99991231 23:59:59'),\n(4, N'Молодёжный', 50, '20260901', '99991231 23:59:59');\nINSERT INTO TariffsHistory (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 100, '20250101', '20260201'),\n(1, N'Базовый', 120, '20260201', '20260601'),\n(3, N'Студенческий', 0, '20250901', '20260701');\nALTER TABLE Tariffs ADD PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);\nALTER TABLE Tariffs SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.TariffsHistory));\nCREATE TABLE PriceSnapshot (TariffName nvarchar(50) NOT NULL, Fee decimal(10, 2) NOT NULL);",
          text: '<p>Суду нужен список тарифов, действовавших <b>31 декабря 2025 года в 12:00 по UTC</b>. Таблица <code>Tariffs</code> ведёт историю. Заполните пустую <code>PriceSnapshot</code> (<code>TariffName</code>, <code>Fee</code>) одним запросом. Обращаться к таблице истории напрямую не нужно.</p>',
          solution: "INSERT INTO PriceSnapshot (TariffName, Fee)\nSELECT TariffName, Fee\nFROM Tariffs FOR SYSTEM_TIME AS OF '20251231 12:00';",
          probe: ['SELECT * FROM PriceSnapshot;'],
          hint: 'AS OF и время.',
          wrong: ['INSERT INTO PriceSnapshot (TariffName, Fee) SELECT TariffName, Fee FROM Tariffs;', "INSERT INTO PriceSnapshot (TariffName, Fee) SELECT TariffName, Fee FROM TariffsHistory WHERE ValidFrom <= '20251231 12:00' AND ValidTo > '20251231 12:00';"],
          alsoOk: ["DECLARE @t datetime2 = '2025-12-31T12:00:00'; INSERT INTO PriceSnapshot SELECT t.TariffName, t.Fee FROM Tariffs FOR SYSTEM_TIME AS OF @t AS t;"]
        },
        {
          t: 'task', id: 'm27l1t3', title: 'Память для филиалов', write: true,
          text: "<p>Филиалы переезжают, а старые адреса нужны для писем. Включите историю у существующей таблицы <code>Branches</code>: столбцы периода — <code>ValidFrom</code> и <code>ValidTo</code>, тип <code>datetime2(0)</code>, <b>скрытые</b>; таблица истории — <code>dbo.BranchesHistory</code>. Строкам, которые уже есть, начало периода поставьте <code>'20260101'</code>.</p>" +
            '<p>Затем запишите новый адрес филиала 4: <b>ул. Курманжан Датка, 12</b>.</p>',
          solution: "ALTER TABLE Branches ADD\n    ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL\n        CONSTRAINT DF_Branches_From DEFAULT '20260101',\n    ValidTo datetime2(0) GENERATED ALWAYS AS ROW END HIDDEN NOT NULL\n        CONSTRAINT DF_Branches_To DEFAULT '99991231 23:59:59',\n    PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);\n\nALTER TABLE Branches\nSET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.BranchesHistory));\n\nUPDATE Branches\nSET Address = N'ул. Курманжан Датка, 12'\nWHERE BranchID = 4;",
          probe: ["SELECT t.name, t.temporal_type_desc, h.name AS HistoryTable FROM sys.tables t LEFT JOIN sys.tables h ON h.object_id = t.history_table_id WHERE t.name = 'Branches';", 'SELECT * FROM Branches;', 'SELECT BranchID, Address, ValidFrom FROM BranchesHistory;'],
          hint: 'Порядок важен: сначала столбцы и PERIOD, потом SYSTEM_VERSIONING, и только потом UPDATE.',
          wrong: ["UPDATE Branches SET Address = N'ул. Курманжан Датка, 12' WHERE BranchID = 4; ALTER TABLE Branches ADD ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL DEFAULT '20260101', ValidTo datetime2(0) GENERATED ALWAYS AS ROW END HIDDEN NOT NULL DEFAULT '99991231 23:59:59', PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo); ALTER TABLE Branches SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.BranchesHistory));", "ALTER TABLE Branches ADD ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START NOT NULL DEFAULT '20260101', ValidTo datetime2(0) GENERATED ALWAYS AS ROW END NOT NULL DEFAULT '99991231 23:59:59', PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo); ALTER TABLE Branches SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.BranchesHistory)); UPDATE Branches SET Address = N'ул. Курманжан Датка, 12' WHERE BranchID = 4;"],
          alsoOk: ["ALTER TABLE Branches ADD ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL DEFAULT '20260101', ValidTo datetime2(0) GENERATED ALWAYS AS ROW END HIDDEN NOT NULL DEFAULT '99991231 23:59:59', PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo); ALTER TABLE Branches SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.BranchesHistory)); UPDATE Branches SET Address = N'ул. Курманжан Датка, 12' WHERE BranchID = 4;"]
        },
        {
          t: 'quiz', id: 'm27l1t4',
          q: '<p>Нужны тарифы на <b>полночь 1 марта 2026 года по Бишкеку</b> (UTC+6). Что написать?</p>',
          options: ["<code>AS OF '20260301'</code>", "<code>AS OF '20260228 18:00'</code>", "<code>AS OF '20260301 06:00'</code>", "<code>FROM '20260228' TO '20260301'</code>"],
          answer: 1,
          explain: 'Столбцы периода хранят UTC. Когда в Бишкеке полночь, по Гринвичу ещё 18:00 предыдущего дня.'
        },
        {
          t: 'quiz', id: 'm27l1t5',
          q: '<p>Какая запись вернёт <b>все</b> версии тарифов, которые действовали хоть сколько-нибудь в 2026 году?</p>',
          options: ["<code>AS OF '20260101'</code>", "<code>CONTAINED IN ('20260101', '20270101')</code>", "<code>FROM '20260101' TO '20270101'</code>", '<code>ALL</code>'],
          answer: 2,
          explain: 'CONTAINED IN пропустит версии, которые начались раньше или ещё действуют. AS OF покажет только один миг, а ALL — и то, что закончилось до 2026 года.'
        }
      ]
    },
    {
      id: 'm27l2', title: 'Секции, колоночный индекс и сжатие', minutes: 20,
      steps: [
        {
          t: 'text', title: 'Удалить год за секунду',
          html: '<p>В таблице операций за десять лет — двести миллионов строк. Правление разрешило убрать 2016 год. <code>DELETE</code> будет удалять двадцать миллионов строк несколько часов, журнал раздуется, кассы встанут.</p>' +
            '<p>А теперь представьте, что операции каждого года лежат в отдельном <b>ящике</b>. Вынуть ящик — одно движение, сколько бы бумаг в нём ни было.</p>' +
            '<p>Это <b>секционирование</b> (partitioning): снаружи одна таблица, внутри — секции. Чтобы так сделать, нужны три шага:</p>' +
            '<ol><li><b>функция секционирования</b> — где проходят границы;</li>' +
            '<li><b>схема секционирования</b> — в какой файловой группе лежит каждая секция;</li>' +
            '<li><b>таблица</b>, созданная на этой схеме.</li></ol>' +
            '<p>Нижние два слоя программам не видны: запросы остаются прежними.</p>'
        },
        {
          t: 'widget', title: 'Какие ящики откроет запрос', w: 'partitionViz',
          opts: { right: true },
          after: '<p>По условию на дату сервер сразу понимает, какие секции не нужны, и даже не открывает их. Это <b>отсечение секций</b> (partition elimination). Посмотрите на <code>YEAR(d) = 2026</code>: функция над столбцом прячет дату, и читаются все секции — то же правило, что и с индексами.</p>' +
            '<p>Переключите <code>RIGHT</code> на <code>LEFT</code> и следите, в какую секцию уходит сама граница. Для дат берут <b>RIGHT</b>: тогда 1 января открывает новую секцию, а не закрывает старую.</p>'
        },
        {
          t: 'example', title: 'Разложить операции по годам', write: true,
          sql: "CREATE PARTITION FUNCTION pfYear (date)\nAS RANGE RIGHT FOR VALUES ('20260101', '20270101');\n\nCREATE PARTITION SCHEME psYear\nAS PARTITION pfYear ALL TO ([PRIMARY]);\nGO\nCREATE TABLE Ops (\n    OpID int NOT NULL,\n    OpDate date NOT NULL,\n    Amount decimal(18, 2) NOT NULL,\n    CONSTRAINT PK_Ops PRIMARY KEY (OpID, OpDate)\n) ON psYear (OpDate);\n\nINSERT INTO Ops (OpID, OpDate, Amount)\nSELECT TransactionID, CAST(TransDate AS date), Amount\nFROM Transactions;\n\nSELECT partition_number, rows\nFROM sys.partitions\nWHERE object_id = OBJECT_ID('Ops');",
          after: '<p>Две границы — три секции: до 2026 года, 2026-й и всё, что позже. Третья пока пуста, она ждёт будущего.</p>' +
            '<p>Обратите внимание на первичный ключ: в него пришлось добавить <code>OpDate</code>. Столбец, по которому делят, обязан входить в каждый уникальный индекс секционированной таблицы. Уберите его из ключа — получите ошибку 1908.</p>'
        },
        {
          t: 'example', title: 'Вынуть секцию: SWITCH', write: true,
          setup: "CREATE PARTITION FUNCTION pfYear (date) AS RANGE RIGHT FOR VALUES ('20260101', '20270101');\nCREATE PARTITION SCHEME psYear AS PARTITION pfYear ALL TO ([PRIMARY]);\nCREATE TABLE Ops (\n    OpID int NOT NULL,\n    OpDate date NOT NULL,\n    Amount decimal(18, 2) NOT NULL,\n    CONSTRAINT PK_Ops PRIMARY KEY (OpID, OpDate)\n) ON psYear (OpDate);\nINSERT INTO Ops (OpID, OpDate, Amount)\nSELECT TransactionID, CAST(TransDate AS date), Amount FROM Transactions;",
          html: '<p>Уносим 2025 год в архив. Приёмник — пустая таблица точно такого же устройства:</p>',
          sql: 'CREATE TABLE Ops2025 (\n    OpID int NOT NULL,\n    OpDate date NOT NULL,\n    Amount decimal(18, 2) NOT NULL,\n    CONSTRAINT PK_Ops2025 PRIMARY KEY (OpID, OpDate)\n);\n\nALTER TABLE Ops SWITCH PARTITION 1 TO Ops2025;\n\nSELECT (SELECT COUNT(*) FROM Ops) AS StillInOps,\n       (SELECT COUNT(*) FROM Ops2025) AS InArchive;',
          after: '<p>5004 строки оказались в другой таблице мгновенно. Их никто не копировал: сервер переписал пару служебных записей о том, чьи это страницы. С двадцатью миллионами будет так же.</p>' +
            '<p>Если архив не нужен, есть ещё короче: <code>TRUNCATE TABLE Ops WITH (PARTITIONS (1));</code>. Измените у приёмника тип <code>Amount</code> на <code>money</code> и посмотрите, как строго сервер сверяет устройство таблиц.</p>'
        },
        {
          t: 'text', title: 'Когда секции нужны, а когда нет',
          html: '<p>Раз в год окно <b>сдвигают</b>: старый год выносят, для будущего готовят место. Пусть границы — 1 января 2025, 2026 и 2027 года. 2025 год лежит в секции 2, а крайние секции, 1 и 4, нарочно держат пустыми:</p>' +
            '<pre class="sql">ALTER TABLE Ops SWITCH PARTITION 2 TO Ops2025;                -- вынести 2025 год\nALTER PARTITION FUNCTION pfYear() MERGE RANGE (\'20250101\');   -- слить пустые секции 1 и 2\nALTER PARTITION SCHEME psYear NEXT USED [PRIMARY];            -- где будет новая секция\nALTER PARTITION FUNCTION pfYear() SPLIT RANGE (\'20280101\');   -- разделить пустую последнюю</pre>' +
            '<div class="warn"><b>Делите и сливайте только пустые секции</b>Если в секции есть строки, сервер начнёт переносить их, и это надолго. Для того и нужен запас с обоих краёв.</div>' +
            '<ul><li>Секции берут ради <b>обслуживания</b>: быстро убрать старое, загрузить новое, перестроить индекс только у последнего года.</li>' +
            '<li>Обычный поиск они <b>не ускоряют</b>. Одну строку индекс находит и так, а без условия на дату придётся искать в каждой секции отдельно.</li>' +
            '<li>Секций может быть до 15 000. Смысл в них появляется, когда строк десятки миллионов. До SQL Server 2016 SP1 это было только в редакции Enterprise.</li></ul>'
        },
        {
          t: 'text', title: 'Хранить по столбцам, а не по строкам',
          html: '<p>Отчёт складывает <code>Amount</code> по всем операциям. На странице лежат строки целиком — с типами, каналами, описаниями. Ради одного числа приходится читать всё.</p>' +
            '<p><b>Колоночный индекс</b> (columnstore) хранит каждый столбец отдельно. Нужны два столбца — прочитаются два. К тому же одинаковые значения рядом отлично сжимаются: «Касса, Касса, Касса» превращается в «Касса × 3».</p>' +
            '<table><tr><th>Вид</th><th>Что это</th></tr>' +
            '<tr><td><code>CLUSTERED COLUMNSTORE</code></td><td>вся таблица хранится по столбцам. Для архивов и хранилищ данных</td></tr>' +
            '<tr><td><code>NONCLUSTERED COLUMNSTORE</code></td><td>колоночная копия нескольких столбцов рядом с обычной таблицей. Кассы работают со строками, отчёты — со столбцами</td></tr></table>' +
            '<p>Строки складываются группами примерно по миллиону. Поэтому на маленькой таблице выигрыша нет, а искать в ней одну строку по номеру — медленно.</p>'
        },
        {
          t: 'widget', title: 'Обороты по каналам', w: 'planCompare',
          opts: {
            title: 'Один отчёт, два способа хранения',
            a: { title: 'По строкам', sql: 'SELECT Channel, SUM(Amount) AS Total\nFROM Transactions\nGROUP BY Channel' },
            b: {
              title: 'Колоночный индекс',
              setup: 'CREATE NONCLUSTERED COLUMNSTORE INDEX CS_1\nON Transactions (Channel, Amount);',
              sql: 'SELECT Channel, SUM(Amount) AS Total\nFROM Transactions\nGROUP BY Channel'
            }
          },
          after: '<p>Из девяти столбцов прочитаны два, да ещё сжатые: 4 чтения вместо 178. На миллионах строк добавится ещё одно ускорение: сервер обрабатывает такие данные пачками примерно по 900 строк, а не поштучно.</p>'
        },
        {
          t: 'example', title: 'Сжатие обычных таблиц', write: true,
          html: '<p>Обычную таблицу тоже можно сжать: на страницу поместится больше строк, читать придётся меньше страниц. <code>ROW</code> убирает пустоту внутри чисел и коротких строк, <code>PAGE</code> вдобавок выносит повторы на странице в словарик.</p>',
          sql: "SELECT index_id, rows, data_compression_desc\nFROM sys.partitions\nWHERE object_id = OBJECT_ID('Transactions');\n\nALTER TABLE Transactions REBUILD WITH (DATA_COMPRESSION = PAGE);\n\nSELECT index_id, rows, data_compression_desc\nFROM sys.partitions\nWHERE object_id = OBJECT_ID('Transactions');",
          after: '<p>Программы разницы не заметят, а процессору работы прибавится: распаковать при чтении, сжать при записи. Поэтому сжимают в первую очередь то, что много читают и редко меняют. Прикинуть выигрыш заранее помогает процедура <code>sp_estimate_data_compression_savings</code>.</p>' +
            '<p>В курсе меняется только отметка в каталоге: размер учебной таблицы не пересчитывается.</p>'
        },
        {
          t: 'quiz', id: 'm27l2q1',
          q: "<p>Функция: <code>AS RANGE RIGHT FOR VALUES ('20260101', '20270101')</code>. В какую секцию попадёт операция от 1 января 2026 года?</p>",
          options: ['В первую', 'Во вторую', 'В третью', 'Будет ошибка: значение на границе'],
          answer: 1,
          explain: 'RIGHT значит, что граница принадлежит секции справа от неё. С RANGE LEFT эта операция ушла бы в первую секцию, к 2025 году.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm27l2t1', title: 'По полугодиям', write: true,
          text: '<p>Разложите операции по полугодиям.</p>' +
            '<ol><li>Функция <code>pfHalf</code> для типа <code>date</code>: границы — 1 июля 2025, 1 января 2026 и 1 июля 2026; каждая граница открывает <b>новую</b> секцию.</li>' +
            '<li>Схема <code>psHalf</code>: все секции — в группе <code>PRIMARY</code>.</li>' +
            '<li>Таблица <code>OpsHalf</code> на этой схеме: <code>OpID int</code>, <code>OpDate date</code>, <code>Amount decimal(18, 2)</code>, все обязательные; первичный ключ — <code>OpID</code> и <code>OpDate</code>.</li>' +
            '<li>Перенесите в неё номер, дату и сумму всех операций из <code>Transactions</code>.</li></ol>',
          solution: "CREATE PARTITION FUNCTION pfHalf (date)\nAS RANGE RIGHT FOR VALUES ('20250701', '20260101', '20260701');\n\nCREATE PARTITION SCHEME psHalf\nAS PARTITION pfHalf ALL TO ([PRIMARY]);\nGO\nCREATE TABLE OpsHalf (\n    OpID int NOT NULL,\n    OpDate date NOT NULL,\n    Amount decimal(18, 2) NOT NULL,\n    PRIMARY KEY (OpID, OpDate)\n) ON psHalf (OpDate);\n\nINSERT INTO OpsHalf (OpID, OpDate, Amount)\nSELECT TransactionID, CAST(TransDate AS date), Amount\nFROM Transactions;",
          probe: ["SELECT v.boundary_id, v.value, f.boundary_value_on_right FROM sys.partition_functions f JOIN sys.partition_range_values v ON v.function_id = f.function_id WHERE f.name = 'pfHalf';", "SELECT partition_number, rows FROM sys.partitions WHERE object_id = OBJECT_ID('OpsHalf') AND index_id < 2;"],
          hint: 'Три границы — четыре секции. «Граница открывает новую секцию» — это RIGHT.',
          wrong: ["CREATE PARTITION FUNCTION pfHalf (date) AS RANGE LEFT FOR VALUES ('20250701', '20260101', '20260701'); CREATE PARTITION SCHEME psHalf AS PARTITION pfHalf ALL TO ([PRIMARY]); CREATE TABLE OpsHalf (OpID int NOT NULL, OpDate date NOT NULL, Amount decimal(18, 2) NOT NULL, PRIMARY KEY (OpID, OpDate)) ON psHalf (OpDate); INSERT INTO OpsHalf SELECT TransactionID, CAST(TransDate AS date), Amount FROM Transactions;", "CREATE PARTITION FUNCTION pfHalf (date) AS RANGE RIGHT FOR VALUES ('20250701', '20260101', '20260701'); CREATE PARTITION SCHEME psHalf AS PARTITION pfHalf ALL TO ([PRIMARY]); CREATE TABLE OpsHalf (OpID int NOT NULL, OpDate date NOT NULL, Amount decimal(18, 2) NOT NULL, PRIMARY KEY (OpID, OpDate)); INSERT INTO OpsHalf SELECT TransactionID, CAST(TransDate AS date), Amount FROM Transactions;"],
          alsoOk: ["CREATE PARTITION FUNCTION pfHalf (date) AS RANGE RIGHT FOR VALUES ('2025-07-01', '2026-01-01', '2026-07-01');\nGO\nCREATE PARTITION SCHEME psHalf AS PARTITION pfHalf TO ([PRIMARY], [PRIMARY], [PRIMARY], [PRIMARY]);\nGO\nCREATE TABLE OpsHalf (OpID int NOT NULL, OpDate date NOT NULL, Amount decimal(18, 2) NOT NULL, CONSTRAINT PK_X PRIMARY KEY (OpDate, OpID)) ON psHalf (OpDate); INSERT INTO OpsHalf SELECT TransactionID, TransDate, Amount FROM Transactions;"]
        },
        {
          t: 'task', id: 'm27l2t2', title: 'Год — в архив', write: true,
          setup: "CREATE PARTITION FUNCTION pfYear (date) AS RANGE RIGHT FOR VALUES ('20260101', '20270101');\nCREATE PARTITION SCHEME psYear AS PARTITION pfYear ALL TO ([PRIMARY]);\nCREATE TABLE Ops (\n    OpID int NOT NULL,\n    OpDate date NOT NULL,\n    Amount decimal(18, 2) NOT NULL,\n    CONSTRAINT PK_Ops PRIMARY KEY (OpID, OpDate)\n) ON psYear (OpDate);\nINSERT INTO Ops (OpID, OpDate, Amount)\nSELECT TransactionID, CAST(TransDate AS date), Amount FROM Transactions;",
          text: '<p>Таблица <code>Ops</code> (<code>OpID int</code>, <code>OpDate date</code>, <code>Amount decimal(18, 2)</code>, ключ — <code>OpID, OpDate</code>) разделена по годам, 2025-й — в секции 1.</p>' +
            '<p>Создайте таблицу <code>OpsArchive</code> точно такого же устройства и перенесите в неё секцию 1 командой <code>SWITCH</code>. Копировать строки через <code>INSERT</code> нельзя: на настоящих объёмах это часы.</p>',
          solution: 'CREATE TABLE OpsArchive (\n    OpID int NOT NULL,\n    OpDate date NOT NULL,\n    Amount decimal(18, 2) NOT NULL,\n    CONSTRAINT PK_OpsArchive PRIMARY KEY (OpID, OpDate)\n);\n\nALTER TABLE Ops SWITCH PARTITION 1 TO OpsArchive;',
          probe: ['SELECT COUNT(*) AS Cnt, MIN(OpDate) AS D1, MAX(OpDate) AS D2 FROM OpsArchive;', "SELECT partition_number, rows FROM sys.partitions WHERE object_id = OBJECT_ID('Ops') AND index_id < 2;"],
          check: { forbid: [['\\b(INSERT|DELETE|SELECT)\\b', 'Строки не копируют и не удаляют: секцию переключают целиком, ALTER TABLE … SWITCH.']] },
          hint: 'Обязательность столбцов и ключ тоже должны совпасть.',
          wrong: ['CREATE TABLE OpsArchive (OpID int NOT NULL, OpDate date NOT NULL, Amount decimal(18, 2) NOT NULL, CONSTRAINT PK_OpsArchive PRIMARY KEY (OpID, OpDate)); ALTER TABLE Ops SWITCH PARTITION 2 TO OpsArchive;', 'CREATE TABLE OpsArchive (OpID int NOT NULL, OpDate date NOT NULL, Amount decimal(18, 2) NOT NULL); ALTER TABLE Ops SWITCH PARTITION 1 TO OpsArchive;'],
          alsoOk: ['CREATE TABLE OpsArchive (OpID int NOT NULL, OpDate date NOT NULL, Amount decimal(18, 2) NOT NULL, PRIMARY KEY CLUSTERED (OpID, OpDate)); ALTER TABLE dbo.Ops SWITCH PARTITION 1 TO dbo.OpsArchive;']
        },
        {
          t: 'quiz', id: 'm27l2t3',
          q: '<p>Таблицу на 200 миллионов строк разделили по месяцам. Запрос <code>WHERE ClientID = 40</code> без условия на дату стал не быстрее, а чуть медленнее. Почему?</p>',
          options: ['Секции сломали статистику', 'Сервер ищет клиента в каждой секции отдельно', 'Секционированные таблицы нельзя индексировать', 'Нужно было выбрать RANGE LEFT'],
          answer: 1,
          explain: 'Индекс тоже разделён на секции, и без даты непонятно, в какой искать. Секции нужны для обслуживания больших таблиц, а не для точечного поиска.'
        },
        {
          t: 'task', id: 'm27l2t4', title: 'Индекс для отчётов', write: true,
          text: '<p>Аналитики весь день складывают суммы по счетам и датам. Создайте на <code>Transactions</code> <b>некластеризованный колоночный</b> индекс <code>CS_Transactions</code> из столбцов <code>AccountID</code>, <code>TransDate</code>, <code>Amount</code>. Обычная таблица должна остаться как есть.</p>',
          solution: 'CREATE NONCLUSTERED COLUMNSTORE INDEX CS_Transactions\nON Transactions (AccountID, TransDate, Amount);',
          probe: ["SELECT i.name, i.type_desc, c.name AS ColumnName FROM sys.indexes i LEFT JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id LEFT JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id WHERE i.object_id = OBJECT_ID('Transactions');"],
          hint: 'К обычному CREATE NONCLUSTERED INDEX добавляется одно слово.',
          wrong: ['CREATE NONCLUSTERED INDEX CS_Transactions ON Transactions (AccountID, TransDate, Amount);', 'CREATE NONCLUSTERED COLUMNSTORE INDEX CS_Transactions ON Transactions (AccountID, Amount);'],
          alsoOk: ['CREATE COLUMNSTORE INDEX CS_Transactions ON dbo.Transactions (Amount, TransDate, AccountID);']
        },
        {
          t: 'quiz', id: 'm27l2t5',
          q: '<p>Для какой таблицы <b>кластеризованный колоночный</b> индекс — плохой выбор?</p>',
          options: ['Архив продаж на 500 миллионов строк, по которому строят отчёты', 'Таблица открытых сеансов: строки постоянно ищут и меняют по номеру', 'Показания датчиков, которые только добавляют', 'Хранилище данных, куда раз в ночь загружают день'],
          answer: 1,
          explain: 'Колоночное хранение сильно в сумме по многим строкам и слабо в точечных правках: чтобы собрать одну строку, нужно заглянуть в каждый столбец.'
        }
      ]
    },
    {
      id: 'm27l3', title: 'Что ещё есть и когда это брать', minutes: 18,
      steps: [
        {
          t: 'text', title: 'Ящик с редкими инструментами',
          html: '<p>В этом уроке — пять возможностей, которые вряд ли понадобятся вам в первый год. Но узнать задачу «для них» нужно уметь: иначе то, что есть готовым, пишут руками месяцами.</p>' +
            '<table><tr><th>Жалоба</th><th>Инструмент</th></tr>' +
            '<tr><td>«Тысячи вставок в секунду, все ждут друг друга»</td><td>In-Memory OLTP</td></tr>' +
            '<tr><td>«Поиск по тексту жалоб идёт минуту»</td><td>полнотекстовый поиск</td></tr>' +
            '<tr><td>«Передавайте в хранилище только то, что изменилось»</td><td>CDC или Change Tracking</td></tr>' +
            '<tr><td>«Кто с кем связан через третьи руки»</td><td>графовые таблицы</td></tr>' +
            '<tr><td>«Докажите, что данные никто не подменил»</td><td>ledger</td></tr></table>' +
            '<div class="tip"><b>Здесь можно только прочитать</b>Этим возможностям нужны служебные файлы, фоновые процессы или отдельные компоненты сервера. Команды с серым фоном в курсе не выполняются. Рядом — примеры, которые решают похожую задачу обычными средствами: они работают.</div>'
        },
        {
          t: 'text', title: 'In-Memory OLTP: таблица в памяти',
          html: '<p>Таблица целиком живёт в оперативной памяти, строки хранятся версиями, блокировок и страниц нет. Там, где тысячи сеансов толкаются у одной таблицы — биржа, турникеты, корзины магазина, — это снимает очередь.</p>' +
            '<pre class="sql">CREATE TABLE GateEvents (\n    EventID bigint IDENTITY NOT NULL PRIMARY KEY NONCLUSTERED,\n    GateID int NOT NULL,\n    PassedAt datetime2 NOT NULL\n)\nWITH (MEMORY_OPTIMIZED = ON, DURABILITY = SCHEMA_AND_DATA);</pre>' +
            '<ul><li>Базе нужна особая файловая группа <code>MEMORY_OPTIMIZED_DATA</code>, а убрать её потом нельзя (стало можно только в SQL Server 2025).</li>' +
            '<li>Памяти должно хватить на все строки и их версии. Кончилась — вставки останавливаются.</li>' +
            '<li>С <code>DURABILITY = SCHEMA_ONLY</code> после перезапуска останется пустая таблица. Это удобно для временных данных и быстрее всего.</li></ul>' +
            '<p>Обычному отчёту не поможет: там узкое место не в блокировках.</p>'
        },
        {
          t: 'text', title: 'Полнотекстовый поиск: искать слова, а не буквы',
          html: "<p><code>LIKE N'%перевод%'</code> читает всё подряд и не знает, что «перевод», «перевода» и «переводы» — одно слово. <b>Полнотекстовый индекс</b> (full-text index) разбирает текст на слова и помнит, где какое встречается:</p>" +
            '<pre class="sql">CREATE FULLTEXT CATALOG ftBank AS DEFAULT;\n\nCREATE FULLTEXT INDEX ON Complaints (ComplaintText LANGUAGE 1049)   -- 1049 — русский\nKEY INDEX PK_Complaints;\n\nSELECT ComplaintID, ComplaintText\nFROM Complaints\nWHERE CONTAINS(ComplaintText, N\'FORMSOF(INFLECTIONAL, перевод) AND комиссия\');</pre>' +
            '<ul><li>Это отдельный компонент: его отмечают галочкой при установке сервера.</li>' +
            '<li>Индекс обновляется в фоне, поэтому свежая строка находится не мгновенно.</li>' +
            '<li>Середину слова он не ищет. Для «найти по куску номера» останется <code>LIKE</code>.</li></ul>'
        },
        {
          t: 'example', title: 'Чем плох LIKE с процентом впереди',
          sql: "SET STATISTICS IO ON;\n\nSELECT TransactionID, Description\nFROM Transactions\nWHERE Description LIKE N'%аренд%';",
          after: '<p>Прочитаны все 178 страниц, и обычный индекс тут не поможет: он упорядочен по началу текста, а мы ищем середину. На учебной таблице это незаметно. На миллионе жалоб — та самая минута, и пора думать о полнотекстовом поиске.</p>'
        },
        {
          t: 'text', title: 'Что изменилось с прошлого раза: CDC и Change Tracking',
          html: '<p>Раз в час нужно передать изменения в хранилище отчётов. Перекачивать всю таблицу глупо. Готовых ответа два:</p>' +
            '<table><tr><th></th><th>Change Tracking</th><th>CDC (change data capture)</th></tr>' +
            '<tr><td>Что помнит</td><td>номера изменённых строк</td><td>сами значения: до и после</td></tr>' +
            '<tr><td>Промежуточные правки</td><td>нет, только последнее состояние</td><td>да, каждую</td></tr>' +
            '<tr><td>Как работает</td><td>отмечает строку прямо в транзакции</td><td>читает журнал транзакций в фоне, заданиями SQL Server Agent</td></tr>' +
            '<tr><td>Для чего</td><td>синхронизация с мобильным приложением</td><td>загрузка хранилища, разбор «что тут происходило»</td></tr></table>' +
            '<pre class="sql">-- Change Tracking\nALTER DATABASE Bank SET CHANGE_TRACKING = ON (CHANGE_RETENTION = 2 DAYS, AUTO_CLEANUP = ON);\nALTER TABLE Clients ENABLE CHANGE_TRACKING;\n\n-- CDC\nEXEC sys.sp_cdc_enable_db;\nEXEC sys.sp_cdc_enable_table @source_schema = N\'dbo\', @source_name = N\'Clients\', @role_name = NULL;</pre>' +
            '<p>Чем это отличается от темпоральной таблицы? Та отвечает на вопрос человека «как было тогда». CDC и Change Tracking отвечают на вопрос программы «что забрать теперь».</p>'
        },
        {
          t: 'example', title: 'То же самое своими силами: rowversion', write: true,
          setup: "CREATE TABLE Goods (\n    GoodID int NOT NULL PRIMARY KEY,\n    GoodName nvarchar(50) NOT NULL,\n    Price decimal(10, 2) NOT NULL,\n    Ver rowversion NOT NULL\n);\nINSERT INTO Goods (GoodID, GoodName, Price) VALUES (1, N'Чай', 180), (2, N'Сахар', 110), (3, N'Рис', 120), (4, N'Мука', 65);",
          html: '<p>Столбец типа <code>rowversion</code> сервер меняет сам при каждой правке строки, и число в нём всегда растёт по всей базе. Запомнили последнее — в следующий раз берём всё, что больше:</p>',
          sql: "DECLARE @last binary(8) = (SELECT MAX(Ver) FROM Goods);   -- до какого места уже забрали\n\nUPDATE Goods SET Price = 125 WHERE GoodID = 3;\nINSERT INTO Goods (GoodID, GoodName, Price) VALUES (5, N'Соль', 25);\n\nSELECT GoodID, GoodName, Price\nFROM Goods\nWHERE Ver > @last;",
          after: '<p>Только изменённая и новая строки. Ничего включать не нужно, работает в любой редакции. Слабое место — <b>удалённые</b> строки: их в таблице уже нет, и о пропаже никто не узнает. Для них либо помечают строку вместо удаления, либо берут Change Tracking.</p>'
        },
        {
          t: 'text', title: 'Графы и ledger',
          html: '<p><b>Графовые таблицы</b> (с SQL Server 2017) хранят «узлы» и «рёбра»: люди и переводы между ними, детали и сборки. Запрос пишут стрелками:</p>' +
            '<pre class="sql">CREATE TABLE Person (ID int PRIMARY KEY, Name nvarchar(50)) AS NODE;\nCREATE TABLE SentTo (Amount money) AS EDGE;\n\nSELECT a.Name, c.Name\nFROM Person a, SentTo s1, Person b, SentTo s2, Person c\nWHERE MATCH(a-(s1)->b-(s2)->c);      -- через одного посредника</pre>' +
            '<p>Для дерева подчинения хватает рекурсивного CTE из модуля 12. Граф берут, когда связей много, они разных видов и длина цепочки заранее неизвестна: поиск мошенников, рекомендации.</p>' +
            '<p><b>Ledger</b> (с SQL Server 2022) — таблица, подделку в которой можно <b>обнаружить</b>. Каждое изменение получает криптографический отпечаток (хеш), связанный с предыдущими, как в блокчейне:</p>' +
            '<pre class="sql">CREATE TABLE Payments (PayID int PRIMARY KEY, Amount money)\nWITH (SYSTEM_VERSIONING = ON, LEDGER = ON);\n\nCREATE TABLE AuditLog (EventID int IDENTITY, EventText nvarchar(200))\nWITH (LEDGER = ON (APPEND_ONLY = ON));      -- только добавлять</pre>' +
            '<p>Правки она не запрещает, а делает заметными: сверка с контрольной суммой, которую хранят вне сервера, покажет, что историю переписали. Даже если это сделал администратор.</p>'
        },
        {
          t: 'example', title: 'Идея ledger на пальцах', write: true,
          setup: "CREATE TABLE PayBook (\n    PayID int NOT NULL PRIMARY KEY,\n    Payer nvarchar(50) NOT NULL,\n    Amount decimal(18, 2) NOT NULL,\n    RowHash varbinary(32) NOT NULL\n);\nINSERT INTO PayBook (PayID, Payer, Amount, RowHash)\nSELECT v.PayID, v.Payer, v.Amount, HASHBYTES('SHA2_256', CONCAT(v.PayID, N'|', v.Payer, N'|', v.Amount))\nFROM (VALUES (1, N'Асанов', CAST(5000 AS decimal(18, 2))), (2, N'Петрова', 1200), (3, N'Ким', 800)) v(PayID, Payer, Amount);",
          html: '<p>В книге платежей рядом с каждой строкой лежит её отпечаток — <code>HASHBYTES</code> от содержимого. Кто-то тихо поправил сумму:</p>',
          sql: "UPDATE PayBook SET Amount = 12000 WHERE PayID = 2;\n\nSELECT PayID, Payer, Amount,\n       CASE WHEN RowHash = HASHBYTES('SHA2_256', CONCAT(PayID, N'|', Payer, N'|', Amount))\n            THEN N'цела' ELSE N'ИЗМЕНЕНА' END AS Verdict\nFROM PayBook;",
          after: '<p>Отпечаток не сошёлся. Конечно, хитрец пересчитал бы и его. Поэтому в ledger отпечатки связаны в цепочку, а итоговый хранится там, куда администратор базы не дотянется.</p>'
        },
        {
          t: 'quiz', id: 'm27l3q1',
          q: '<p>Аудитор спрашивает: «Какой была ставка по ипотеке 10 апреля?» Что должно было быть включено заранее?</p>',
          options: ['Change Tracking', 'Темпоральная таблица', 'Полнотекстовый индекс', 'Колоночный индекс'],
          answer: 1,
          explain: 'Нужно состояние на момент времени — это AS OF. Change Tracking помнит только, какие строки менялись, без прежних значений.'
        }
      ],
      training: [
        {
          t: 'quiz', id: 'm27l3t1',
          q: '<p>Хранилище отчётов должно получить <b>каждое</b> изменение остатка за день, даже если их было десять подряд. Что подойдёт?</p>',
          options: ['Change Tracking', 'CDC', 'Столбец rowversion', 'READ_COMMITTED_SNAPSHOT'],
          answer: 1,
          explain: 'CDC читает журнал и сохраняет все промежуточные значения. Change Tracking и rowversion покажут только, что строка менялась, и последнее состояние.'
        },
        {
          t: 'task', id: 'm27l3t2', title: 'Забрать изменения', write: true,
          setup: "CREATE TABLE Goods (\n    GoodID int NOT NULL PRIMARY KEY,\n    GoodName nvarchar(50) NOT NULL,\n    Price decimal(10, 2) NOT NULL,\n    Ver rowversion NOT NULL\n);\nINSERT INTO Goods (GoodID, GoodName, Price) VALUES (1, N'Чай', 180), (2, N'Сахар', 110), (3, N'Рис', 120), (4, N'Мука', 65), (5, N'Соль', 25);\nCREATE TABLE SyncState (LastVer binary(8) NOT NULL);\nINSERT INTO SyncState (LastVer) SELECT MAX(Ver) FROM Goods;\nCREATE TABLE Outbox (GoodID int NOT NULL PRIMARY KEY, Price decimal(10, 2) NOT NULL);\nUPDATE Goods SET Price = 190 WHERE GoodID = 1;\nUPDATE Goods SET Price = 70 WHERE GoodID = 4;\nINSERT INTO Goods (GoodID, GoodName, Price) VALUES (6, N'Масло', 210);",
          text: '<p>Магазин отправляет в интернет-витрину только изменённые цены. В <code>Goods</code> (<code>GoodID</code>, <code>GoodName</code>, <code>Price</code>, <code>Ver</code>) столбец <code>Ver</code> — <code>rowversion</code>. В <code>SyncState</code> одна строка: <code>LastVer</code> — до какой версии уже отправлено.</p>' +
            '<ol><li>Запишите в <code>Outbox</code> (<code>GoodID</code>, <code>Price</code>) товары, изменённые после <code>LastVer</code>.</li>' +
            '<li>Поставьте в <code>LastVer</code> наибольшее значение <code>Ver</code>, чтобы в следующий раз не отправить их снова.</li></ol>' +
            '<p>Обе команды — в одной транзакции.</p>',
          solution: 'SET XACT_ABORT ON;\nBEGIN TRANSACTION;\n\nINSERT INTO Outbox (GoodID, Price)\nSELECT GoodID, Price\nFROM Goods\nWHERE Ver > (SELECT LastVer FROM SyncState);\n\nUPDATE SyncState\nSET LastVer = (SELECT MAX(Ver) FROM Goods);\n\nCOMMIT;',
          probe: [
            'SELECT * FROM Outbox;',
            { sql: 'SELECT COUNT(*) AS NextTime FROM Goods WHERE Ver > (SELECT LastVer FROM SyncState);', msg: 'В следующий раз отправлять должно быть нечего' },
            'SELECT COUNT(*) AS Cnt FROM SyncState;'
          ],
          check: { require: [['\\bBEGIN\\s+TRAN', 'Обе команды — в одной транзакции: иначе сбой между ними отправит цены дважды или потеряет.']] },
          hint: 'Порядок важен: сначала забрать, потом сдвинуть отметку.',
          wrong: ['BEGIN TRAN; UPDATE SyncState SET LastVer = (SELECT MAX(Ver) FROM Goods); INSERT INTO Outbox (GoodID, Price) SELECT GoodID, Price FROM Goods WHERE Ver > (SELECT LastVer FROM SyncState); COMMIT;', 'BEGIN TRAN; INSERT INTO Outbox (GoodID, Price) SELECT GoodID, Price FROM Goods; UPDATE SyncState SET LastVer = (SELECT MAX(Ver) FROM Goods); COMMIT;', 'BEGIN TRAN; INSERT INTO Outbox (GoodID, Price) SELECT GoodID, Price FROM Goods WHERE Ver > (SELECT LastVer FROM SyncState); COMMIT;'],
          alsoOk: ['DECLARE @from binary(8), @to binary(8); BEGIN TRAN; SELECT @from = LastVer FROM SyncState; SELECT @to = MAX(Ver) FROM Goods; INSERT INTO Outbox SELECT GoodID, Price FROM Goods WHERE Ver > @from AND Ver <= @to; UPDATE SyncState SET LastVer = @to; COMMIT;']
        },
        {
          t: 'quiz', id: 'm27l3t3',
          q: '<p>Таблица создана с <code>MEMORY_OPTIMIZED = ON, DURABILITY = SCHEMA_ONLY</code>. Сервер перезапустили. Что в ней?</p>',
          options: ['Все строки на месте', 'Таблица есть, но она пустая', 'Таблицы нет', 'Строки за последнюю минуту потеряны'],
          answer: 1,
          explain: 'SCHEMA_ONLY сохраняет только устройство таблицы. Это годится для кэша и промежуточных данных. Чтобы строки пережили перезапуск, нужен SCHEMA_AND_DATA.'
        },
        {
          t: 'quiz', id: 'm27l3t4',
          q: '<p>Что умеет ledger, чего не умеет темпоральная таблица?</p>',
          options: ['Показать данные на прошлую дату', 'Доказать, что историю не переписали', 'Хранить удалённые строки', 'Работать быстрее обычной таблицы'],
          answer: 1,
          explain: 'Историю ведут обе. Но историю темпоральной таблицы администратор может отключить, поправить и включить снова. В ledger такая правка обнаружится при проверке.'
        },
        {
          t: 'quiz', id: 'm27l3t5',
          q: "<p>Поиск <code>WHERE ComplaintText LIKE N'%карт%'</code> по миллиону жалоб медленный. Что поможет?</p>",
          options: ['Обычный индекс по ComplaintText', 'Полнотекстовый индекс и CONTAINS', 'Секции по дате', 'Уровень изоляции SNAPSHOT'],
          answer: 1,
          explain: 'Обычный индекс упорядочен по началу текста и здесь бесполезен. Полнотекстовый хранит отдельные слова и найдёт жалобы, где есть «карта» в любой форме.'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm27hw1', title: 'Кому и на сколько подняли оклад', write: true,
      setup: 'CREATE TABLE SalaryChanges (\n    EmployeeID int NOT NULL PRIMARY KEY,\n    OldSalary decimal(18, 2) NOT NULL,\n    NewSalary decimal(18, 2) NOT NULL\n);',
      text: '<p>Отдел кадров хочет видеть прежние оклады.</p>' +
        "<ol><li>Включите историю у <code>Employees</code>: столбцы периода <code>ValidFrom</code> и <code>ValidTo</code>, <code>datetime2(0)</code>, скрытые; для уже имеющихся строк начало периода — <code>'20260101'</code>; таблица истории — <code>dbo.EmployeesHistory</code>.</li>" +
        '<li>Поднимите оклад сотрудникам филиала 4 (<code>BranchID</code>) на 10%.</li>' +
        '<li>Заполните <code>SalaryChanges</code> (<code>EmployeeID</code>, <code>OldSalary</code>, <code>NewSalary</code>): прежний оклад — из истории, новый — из самой таблицы.</li></ol>',
      solution: "ALTER TABLE Employees ADD\n    ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL\n        CONSTRAINT DF_Emp_From DEFAULT '20260101',\n    ValidTo datetime2(0) GENERATED ALWAYS AS ROW END HIDDEN NOT NULL\n        CONSTRAINT DF_Emp_To DEFAULT '99991231 23:59:59',\n    PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);\n\nALTER TABLE Employees\nSET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.EmployeesHistory));\n\nUPDATE Employees\nSET Salary = Salary * 1.10\nWHERE BranchID = 4;\n\nINSERT INTO SalaryChanges (EmployeeID, OldSalary, NewSalary)\nSELECT e.EmployeeID, h.Salary, e.Salary\nFROM Employees e\nJOIN EmployeesHistory h ON h.EmployeeID = e.EmployeeID;",
      probe: ["SELECT t.name, t.temporal_type_desc, h.name AS HistoryTable FROM sys.tables t LEFT JOIN sys.tables h ON h.object_id = t.history_table_id WHERE t.name = 'Employees';", 'SELECT * FROM SalaryChanges;', 'SELECT EmployeeID, Salary FROM Employees;', 'SELECT EmployeeID, Salary, ValidFrom FROM EmployeesHistory;'],
      hint: 'Историю включают до UPDATE: то, что случилось раньше, сервер уже не вспомнит.',
      wrong: ["UPDATE Employees SET Salary = Salary * 1.10 WHERE BranchID = 4; ALTER TABLE Employees ADD ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL CONSTRAINT DF_Emp_From DEFAULT '20260101', ValidTo datetime2(0) GENERATED ALWAYS AS ROW END HIDDEN NOT NULL CONSTRAINT DF_Emp_To DEFAULT '99991231 23:59:59', PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo); ALTER TABLE Employees SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.EmployeesHistory)); INSERT INTO SalaryChanges SELECT EmployeeID, Salary / 1.1, Salary FROM Employees WHERE BranchID = 4;", "ALTER TABLE Employees ADD ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL CONSTRAINT DF_Emp_From DEFAULT '20260101', ValidTo datetime2(0) GENERATED ALWAYS AS ROW END HIDDEN NOT NULL CONSTRAINT DF_Emp_To DEFAULT '99991231 23:59:59', PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo); ALTER TABLE Employees SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.EmployeesHistory)); UPDATE Employees SET Salary = Salary * 1.10 WHERE BranchID = 4; INSERT INTO SalaryChanges SELECT EmployeeID, Salary, Salary FROM EmployeesHistory;"],
      alsoOk: ["ALTER TABLE Employees ADD ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL CONSTRAINT DF_Emp_From DEFAULT '20260101', ValidTo datetime2(0) GENERATED ALWAYS AS ROW END HIDDEN NOT NULL CONSTRAINT DF_Emp_To DEFAULT '99991231 23:59:59', PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo); ALTER TABLE Employees SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.EmployeesHistory)); UPDATE Employees SET Salary *= 1.1 WHERE BranchID = 4; INSERT INTO SalaryChanges SELECT e.EmployeeID, w.Salary, e.Salary FROM Employees e JOIN Employees FOR SYSTEM_TIME AS OF '20260201' AS w ON w.EmployeeID = e.EmployeeID WHERE w.Salary <> e.Salary;"]
    },
    {
      id: 'm27hw2', title: 'Сколько стоило на дату платежа', write: true,
      setup: "CREATE TABLE Tariffs (\n    TariffID int NOT NULL PRIMARY KEY,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nCREATE TABLE TariffsHistory (\n    TariffID int NOT NULL,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nINSERT INTO Tariffs (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 150, '20260601', '99991231 23:59:59'),\n(2, N'Премиум', 500, '20250101', '99991231 23:59:59'),\n(4, N'Молодёжный', 50, '20260901', '99991231 23:59:59');\nINSERT INTO TariffsHistory (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 100, '20250101', '20260201'),\n(1, N'Базовый', 120, '20260201', '20260601'),\n(3, N'Студенческий', 0, '20250901', '20260701');\nALTER TABLE Tariffs ADD PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);\nALTER TABLE Tariffs SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.TariffsHistory));\nCREATE TABLE FeePayments (PayID int NOT NULL PRIMARY KEY, TariffID int NOT NULL, PaidOn date NOT NULL);\nINSERT INTO FeePayments (PayID, TariffID, PaidOn) VALUES (1, 1, '20250715'), (2, 1, '20260201'), (3, 1, '20260531'), (4, 1, '20260815'), (5, 2, '20260110'), (6, 3, '20260630'), (7, 4, '20261001');\nCREATE TABLE FeeCheck (PayID int NOT NULL PRIMARY KEY, Fee decimal(10, 2) NOT NULL);",
      text: '<p>Проверка: по каждому платежу из <code>FeePayments</code> (<code>PayID</code>, <code>TariffID</code>, <code>PaidOn</code>) нужно узнать, сколько стоил тариф <b>в день платежа</b>. Таблица <code>Tariffs</code> (<code>TariffID</code>, <code>TariffName</code>, <code>Fee</code>, <code>ValidFrom</code>, <code>ValidTo</code>) ведёт историю.</p>' +
        '<p>Заполните <code>FeeCheck</code> (<code>PayID</code>, <code>Fee</code>) одним запросом. Дата платежа у каждой строки своя, поэтому <code>AS OF</code> не подойдёт: возьмите все версии и выберите нужную условием. Версия действует с <code>ValidFrom</code> включительно до <code>ValidTo</code> не включая. Разницей часовых поясов пренебрегите.</p>',
      solution: 'INSERT INTO FeeCheck (PayID, Fee)\nSELECT p.PayID, t.Fee\nFROM FeePayments p\nJOIN Tariffs FOR SYSTEM_TIME ALL AS t\n  ON t.TariffID = p.TariffID\n AND p.PaidOn >= t.ValidFrom\n AND p.PaidOn < t.ValidTo;',
      probe: ['SELECT * FROM FeeCheck;'],
      hint: 'FOR SYSTEM_TIME ALL и два условия на даты прямо в JOIN.',
      wrong: ['INSERT INTO FeeCheck (PayID, Fee) SELECT p.PayID, t.Fee FROM FeePayments p JOIN Tariffs t ON t.TariffID = p.TariffID;', 'INSERT INTO FeeCheck (PayID, Fee) SELECT p.PayID, MIN(t.Fee) FROM FeePayments p JOIN Tariffs FOR SYSTEM_TIME ALL AS t ON t.TariffID = p.TariffID AND p.PaidOn BETWEEN t.ValidFrom AND t.ValidTo GROUP BY p.PayID;'],
      alsoOk: ['INSERT INTO FeeCheck (PayID, Fee) SELECT p.PayID, (SELECT t.Fee FROM Tariffs FOR SYSTEM_TIME ALL AS t WHERE t.TariffID = p.TariffID AND t.ValidFrom <= p.PaidOn AND t.ValidTo > p.PaidOn) FROM FeePayments p;']
    },
    {
      id: 'm27hw3', title: 'Разделить то, что уже есть', write: true,
      setup: "CREATE TABLE Readings (\n    ReadingID int NOT NULL CONSTRAINT PK_Readings PRIMARY KEY,\n    ReadOn date NOT NULL,\n    Kwh int NOT NULL\n);\nINSERT INTO Readings (ReadingID, ReadOn, Kwh)\nSELECT ROW_NUMBER() OVER (ORDER BY TransactionID), CAST(TransDate AS date), TransactionID % 90 + 10\nFROM Transactions WHERE TransDate >= '20260101';",
      text: '<p>Показания счётчиков за 2026 год лежат в обычной таблице <code>Readings</code>: <code>ReadingID int</code>, <code>ReadOn date</code>, <code>Kwh int</code>, все обязательные. Её нужно разделить по кварталам.</p>' +
        '<ol><li>Функция <code>pfQuarter</code> (<code>date</code>) с границами 1 апреля, 1 июля и 1 октября 2026, каждая открывает новую секцию; схема <code>psQuarter</code> — всё в <code>PRIMARY</code>.</li>' +
        '<li>Новая таблица <code>ReadingsNew</code> с теми же столбцами на этой схеме, первичный ключ — <code>ReadingID</code> и <code>ReadOn</code>. Перенесите в неё все строки.</li>' +
        '<li>Удалите старую таблицу и переименуйте новую в <code>Readings</code> процедурой <code>sp_rename</code>.</li></ol>',
      solution: "CREATE PARTITION FUNCTION pfQuarter (date)\nAS RANGE RIGHT FOR VALUES ('20260401', '20260701', '20261001');\n\nCREATE PARTITION SCHEME psQuarter\nAS PARTITION pfQuarter ALL TO ([PRIMARY]);\nGO\nCREATE TABLE ReadingsNew (\n    ReadingID int NOT NULL,\n    ReadOn date NOT NULL,\n    Kwh int NOT NULL,\n    CONSTRAINT PK_ReadingsNew PRIMARY KEY (ReadingID, ReadOn)\n) ON psQuarter (ReadOn);\n\nINSERT INTO ReadingsNew (ReadingID, ReadOn, Kwh)\nSELECT ReadingID, ReadOn, Kwh FROM Readings;\n\nDROP TABLE Readings;\nEXEC sp_rename 'dbo.ReadingsNew', 'Readings';",
      probe: ["SELECT v.boundary_id, v.value, f.boundary_value_on_right FROM sys.partition_functions f JOIN sys.partition_range_values v ON v.function_id = f.function_id WHERE f.name = 'pfQuarter';", "SELECT partition_number, rows FROM sys.partitions WHERE object_id = OBJECT_ID('Readings') AND index_id < 2;", 'SELECT COUNT(*) AS Cnt, SUM(Kwh) AS Total FROM Readings;', "SELECT COUNT(*) AS OldName FROM sys.tables WHERE name = 'ReadingsNew';"],
      hint: "EXEC sp_rename 'dbo.старое', 'новое' — новое имя без схемы.",
      wrong: ["CREATE PARTITION FUNCTION pfQuarter (date) AS RANGE LEFT FOR VALUES ('20260401', '20260701', '20261001'); CREATE PARTITION SCHEME psQuarter AS PARTITION pfQuarter ALL TO ([PRIMARY]); CREATE TABLE ReadingsNew (ReadingID int NOT NULL, ReadOn date NOT NULL, Kwh int NOT NULL, PRIMARY KEY (ReadingID, ReadOn)) ON psQuarter (ReadOn); INSERT INTO ReadingsNew SELECT * FROM Readings; DROP TABLE Readings; EXEC sp_rename 'dbo.ReadingsNew', 'Readings';", "CREATE PARTITION FUNCTION pfQuarter (date) AS RANGE RIGHT FOR VALUES ('20260401', '20260701', '20261001'); CREATE PARTITION SCHEME psQuarter AS PARTITION pfQuarter ALL TO ([PRIMARY]);"],
      alsoOk: ["CREATE PARTITION FUNCTION pfQuarter (date) AS RANGE RIGHT FOR VALUES ('20260401', '20260701', '20261001'); CREATE PARTITION SCHEME psQuarter AS PARTITION pfQuarter ALL TO ([PRIMARY]); CREATE TABLE ReadingsNew (ReadingID int NOT NULL, ReadOn date NOT NULL, Kwh int NOT NULL, PRIMARY KEY (ReadOn, ReadingID)) ON psQuarter (ReadOn); INSERT INTO ReadingsNew SELECT * FROM Readings; DROP TABLE Readings; EXEC sp_rename 'ReadingsNew', 'Readings';"]
    },
    {
      id: 'm27hw4', title: 'Сдвинуть окно', write: true,
      setup: "CREATE PARTITION FUNCTION pfYear (date) AS RANGE RIGHT FOR VALUES ('20250101', '20260101', '20270101');\nCREATE PARTITION SCHEME psYear AS PARTITION pfYear ALL TO ([PRIMARY]);\nCREATE TABLE Ops (\n    OpID int NOT NULL,\n    OpDate date NOT NULL,\n    Amount decimal(18, 2) NOT NULL,\n    CONSTRAINT PK_Ops PRIMARY KEY (OpID, OpDate)\n) ON psYear (OpDate);\nINSERT INTO Ops (OpID, OpDate, Amount)\nSELECT TransactionID, CAST(TransDate AS date), Amount FROM Transactions;\nCREATE TABLE Ops2025 (\n    OpID int NOT NULL,\n    OpDate date NOT NULL,\n    Amount decimal(18, 2) NOT NULL,\n    CONSTRAINT PK_Ops2025 PRIMARY KEY (OpID, OpDate)\n);",
      text: '<p>Конец года: пора убрать старое и подготовить место для нового. Таблица <code>Ops</code> разделена функцией <code>pfYear</code> (<code>RANGE RIGHT</code>, границы — 1 января 2025, 2026 и 2027) по схеме <code>psYear</code>. Секции 1 и 4 пустые, это запас с обоих краёв. 2025 год лежит в секции 2. Пустая таблица <code>Ops2025</code> такого же устройства уже создана.</p>' +
        '<ol><li>Вынесите 2025 год в <code>Ops2025</code>.</li>' +
        '<li>Теперь рядом две пустые секции — 1 и 2. Слейте их: уберите границу между ними.</li>' +
        '<li>Добавьте границу <b>1 января 2028</b>. Новую секцию положите в <code>PRIMARY</code>.</li></ol>' +
        '<p>Переносить строки сервер не должен: сливайте и делите только пустые секции.</p>',
      solution: "ALTER TABLE Ops SWITCH PARTITION 2 TO Ops2025;\n\nALTER PARTITION FUNCTION pfYear() MERGE RANGE ('20250101');\n\nALTER PARTITION SCHEME psYear NEXT USED [PRIMARY];\n\nALTER PARTITION FUNCTION pfYear() SPLIT RANGE ('20280101');",
      probe: ["SELECT v.boundary_id, v.value, f.boundary_value_on_right FROM sys.partition_functions f JOIN sys.partition_range_values v ON v.function_id = f.function_id WHERE f.name = 'pfYear';", "SELECT partition_number, rows FROM sys.partitions WHERE object_id = OBJECT_ID('Ops') AND index_id < 2;", 'SELECT COUNT(*) AS Cnt FROM Ops2025;'],
      hint: 'SWITCH, потом MERGE RANGE, потом NEXT USED и SPLIT RANGE. Между секциями 1 и 2 проходит граница 1 января 2025.',
      wrong: ["ALTER TABLE Ops SWITCH PARTITION 2 TO Ops2025; ALTER PARTITION FUNCTION pfYear() MERGE RANGE ('20260101'); ALTER PARTITION SCHEME psYear NEXT USED [PRIMARY]; ALTER PARTITION FUNCTION pfYear() SPLIT RANGE ('20280101');", "ALTER TABLE Ops SWITCH PARTITION 3 TO Ops2025; ALTER PARTITION FUNCTION pfYear() MERGE RANGE ('20250101'); ALTER PARTITION SCHEME psYear NEXT USED [PRIMARY]; ALTER PARTITION FUNCTION pfYear() SPLIT RANGE ('20280101');", "ALTER TABLE Ops SWITCH PARTITION 2 TO Ops2025; ALTER PARTITION SCHEME psYear NEXT USED [PRIMARY]; ALTER PARTITION FUNCTION pfYear() SPLIT RANGE ('20280101');", "TRUNCATE TABLE Ops WITH (PARTITIONS (2)); ALTER PARTITION FUNCTION pfYear() MERGE RANGE ('20250101'); ALTER PARTITION SCHEME psYear NEXT USED [PRIMARY]; ALTER PARTITION FUNCTION pfYear() SPLIT RANGE ('20280101');"],
      alsoOk: ["ALTER PARTITION SCHEME psYear NEXT USED [PRIMARY]; ALTER PARTITION FUNCTION pfYear() SPLIT RANGE ('20280101'); ALTER TABLE Ops SWITCH PARTITION 2 TO Ops2025; ALTER PARTITION FUNCTION pfYear() MERGE RANGE ('20250101');"]
    },
    {
      id: 'm27hw5', title: 'Архив для аналитиков', write: true,
      text: '<p>Аналитикам нужна отдельная таблица с операциями прошлых лет, чтобы не мешать кассам. Менять её не будут, только складывать и группировать.</p>' +
        '<ol><li>Создайте таблицу <code>TransArchive</code> со <b>всеми</b> столбцами <code>Transactions</code> и операциями <b>до 1 января 2026 года</b>.</li>' +
        '<li>Создайте на ней <b>кластеризованный колоночный</b> индекс <code>CCI_TransArchive</code>.</li></ol>' +
        '<p>Из основной таблицы ничего не удаляйте.</p>',
      solution: "SELECT *\nINTO TransArchive\nFROM Transactions\nWHERE TransDate < '20260101';\n\nCREATE CLUSTERED COLUMNSTORE INDEX CCI_TransArchive ON TransArchive;",
      probe: ["SELECT name, type_desc FROM sys.indexes WHERE object_id = OBJECT_ID('TransArchive');", 'SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total, MAX(TransDate) AS LastDate FROM TransArchive;', "SELECT COUNT(*) AS Cols FROM sys.columns WHERE object_id = OBJECT_ID('TransArchive');", 'SELECT COUNT(*) AS Cnt FROM Transactions;'],
      hint: 'У кластеризованного колоночного индекса список столбцов не пишут: в него входит вся таблица.',
      wrong: ["SELECT * INTO TransArchive FROM Transactions WHERE TransDate < '20260101';", "SELECT * INTO TransArchive FROM Transactions WHERE TransDate < '20260101'; CREATE NONCLUSTERED COLUMNSTORE INDEX CCI_TransArchive ON TransArchive (Amount);", 'SELECT * INTO TransArchive FROM Transactions; CREATE CLUSTERED COLUMNSTORE INDEX CCI_TransArchive ON TransArchive;'],
      alsoOk: ['SELECT * INTO dbo.TransArchive FROM Transactions WHERE YEAR(TransDate) < 2026; CREATE CLUSTERED COLUMNSTORE INDEX CCI_TransArchive ON dbo.TransArchive WITH (DATA_COMPRESSION = COLUMNSTORE_ARCHIVE);']
    },
    {
      id: 'm27hw6', title: 'Чем отличается новый прайс', write: true,
      setup: "CREATE TABLE Tariffs (\n    TariffID int NOT NULL PRIMARY KEY,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nCREATE TABLE TariffsHistory (\n    TariffID int NOT NULL,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nINSERT INTO Tariffs (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 150, '20260601', '99991231 23:59:59'),\n(2, N'Премиум', 500, '20250101', '99991231 23:59:59'),\n(4, N'Молодёжный', 50, '20260901', '99991231 23:59:59');\nINSERT INTO TariffsHistory (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 100, '20250101', '20260201'),\n(1, N'Базовый', 120, '20260201', '20260601'),\n(3, N'Студенческий', 0, '20250901', '20260701');\nALTER TABLE Tariffs ADD PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);\nALTER TABLE Tariffs SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.TariffsHistory));\nCREATE TABLE TariffChanges (\n    TariffName nvarchar(50) NOT NULL,\n    OldFee decimal(10, 2) NULL,\n    NewFee decimal(10, 2) NULL,\n    Change nvarchar(20) NOT NULL\n);",
      text: '<p>Правлению нужна справка: что изменилось в тарифах <b>между 1 января и 1 октября 2026 года</b> (по UTC). Таблица <code>Tariffs</code> ведёт историю.</p>' +
        '<p>Сравните прайс на обе даты и заполните <code>TariffChanges</code>: <code>TariffName</code>, <code>OldFee</code> — цена на 1 января, <code>NewFee</code> — на 1 октября (<code>NULL</code>, если тарифа тогда не было), <code>Change</code> — одно из слов: <b>Новый</b>, <b>Закрыт</b>, <b>Подорожал</b>, <b>Подешевел</b>. Тарифы без изменений не нужны.</p>',
      solution: "INSERT INTO TariffChanges (TariffName, OldFee, NewFee, Change)\nSELECT COALESCE(n.TariffName, w.TariffName), w.Fee, n.Fee,\n       CASE WHEN w.TariffID IS NULL THEN N'Новый'\n            WHEN n.TariffID IS NULL THEN N'Закрыт'\n            WHEN n.Fee > w.Fee THEN N'Подорожал'\n            ELSE N'Подешевел' END\nFROM Tariffs FOR SYSTEM_TIME AS OF '20260101' AS w\nFULL JOIN Tariffs FOR SYSTEM_TIME AS OF '20261001' AS n ON n.TariffID = w.TariffID\nWHERE w.TariffID IS NULL OR n.TariffID IS NULL OR w.Fee <> n.Fee;",
      probe: ['SELECT * FROM TariffChanges;'],
      hint: 'Одна и та же таблица дважды: AS OF на первую дату и AS OF на вторую. Соединение — FULL, иначе потеряются новые или закрытые.',
      wrong: ["INSERT INTO TariffChanges (TariffName, OldFee, NewFee, Change) SELECT COALESCE(n.TariffName, w.TariffName), w.Fee, n.Fee, CASE WHEN w.TariffID IS NULL THEN N'Новый' WHEN n.TariffID IS NULL THEN N'Закрыт' WHEN n.Fee > w.Fee THEN N'Подорожал' ELSE N'Подешевел' END FROM Tariffs FOR SYSTEM_TIME AS OF '20260101' AS w JOIN Tariffs FOR SYSTEM_TIME AS OF '20261001' AS n ON n.TariffID = w.TariffID WHERE w.TariffID IS NULL OR n.TariffID IS NULL OR w.Fee <> n.Fee;", "INSERT INTO TariffChanges (TariffName, OldFee, NewFee, Change) SELECT COALESCE(n.TariffName, w.TariffName), n.Fee, w.Fee, CASE WHEN w.TariffID IS NULL THEN N'Новый' WHEN n.TariffID IS NULL THEN N'Закрыт' WHEN n.Fee > w.Fee THEN N'Подорожал' ELSE N'Подешевел' END FROM Tariffs AS w FULL JOIN Tariffs FOR SYSTEM_TIME AS OF '20261001' AS n ON n.TariffID = w.TariffID WHERE w.TariffID IS NULL OR n.TariffID IS NULL OR w.Fee <> n.Fee;", "INSERT INTO TariffChanges (TariffName, OldFee, NewFee, Change) SELECT COALESCE(n.TariffName, w.TariffName), w.Fee, n.Fee, CASE WHEN w.TariffID IS NULL THEN N'Новый' WHEN n.TariffID IS NULL THEN N'Закрыт' WHEN n.Fee > w.Fee THEN N'Подорожал' ELSE N'Подешевел' END FROM Tariffs FOR SYSTEM_TIME AS OF '20260101' AS w FULL JOIN Tariffs FOR SYSTEM_TIME AS OF '20261001' AS n ON n.TariffID = w.TariffID;"],
      alsoOk: ["WITH w AS (SELECT * FROM Tariffs FOR SYSTEM_TIME AS OF '20260101'), n AS (SELECT * FROM Tariffs FOR SYSTEM_TIME AS OF '20261001') INSERT INTO TariffChanges SELECT ISNULL(n.TariffName, w.TariffName), w.Fee, n.Fee, CASE WHEN w.Fee IS NULL THEN N'Новый' WHEN n.Fee IS NULL THEN N'Закрыт' WHEN n.Fee < w.Fee THEN N'Подешевел' ELSE N'Подорожал' END FROM w FULL JOIN n ON n.TariffID = w.TariffID WHERE ISNULL(w.Fee, -1) <> ISNULL(n.Fee, -1);"]
    }
  ]
});
