/* Модуль 27: игры, тренажёр и экзамен. Формат — docs/КОНТЕНТ.md и начало content/games.js */
COURSE.addBank('m27', {
  games: {
    tables: {
      m27hist: {cols: ['Tariff', 'Fee', 'ValidFrom', 'ValidTo'], rows: [['Базовый', 100, '2025-01-01', '2026-02-01'], ['Базовый', 120, '2026-02-01', '2026-06-01'], ['Базовый', 150, '2026-06-01', '9999-12-31'], ['Премиум', 500, '2025-01-01', '9999-12-31'], ['Студенческий', 0, '2025-09-01', '2026-07-01']]}
    },
    cards: [
      ['Темпоральная таблица', 'Сама хранит прежние версии строк', 'Черновики в тетради: зачёркнутое всё ещё можно прочитать'],
      ['AS OF', 'Показать таблицу, какой она была в указанный миг', 'Машина времени для прайс-листа'],
      ['Секция', 'Часть таблицы со своим диапазоном значений', 'Ящик картотеки с одним годом'],
      ['SWITCH', 'Мгновенно передать секцию другой таблице', 'Переставить ящик, а не перекладывать папки'],
      ['RANGE RIGHT', 'Граница принадлежит секции справа', '1 января — это уже новый год'],
      ['Колоночный индекс', 'Хранит каждый столбец отдельно', 'Чтобы сложить цены, взяли только ленту с ценами'],
      ['CDC', 'Записывает каждое изменение строк, читая журнал', 'Видеокамера над складом'],
      ['Change Tracking', 'Помнит только, какие строки менялись', 'Флажок на почтовом ящике: что-то пришло'],
      ['Ledger', 'Выдаёт подделку: правки связаны отпечатками', 'Прошитая и опечатанная книга учёта']
    ],
    words: [['TEMPORAL', 'Таблица с историей, по-английски'], ['HISTORY', '…_TABLE — где лежат прежние версии'], ['HIDDEN', 'Спрятать столбцы периода от SELECT *'], ['PERIOD', '… FOR SYSTEM_TIME'], ['PARTITION', 'Секция по-английски'], ['SWITCH', 'Переставить секцию в другую таблицу'], ['SPLIT', 'Добавить границу'], ['MERGE', 'Убрать границу между секциями'], ['LEDGER', 'Таблица, в которой видно подделку'], ['UTC', 'Время, в котором сервер хранит историю']],
    tasks: [
      [ 'q', 'Нужен прайс-лист на 15 марта. Что написать после имени темпоральной таблицы?', ["`FOR SYSTEM_TIME AS OF '20260315'`", "`WHERE ValidFrom = '20260315'`", '`FOR SYSTEM_TIME ALL`', "`AT '20260315'`"], 'AS OF возвращает таблицу, какой она была в указанный миг.' ],
      [ 'q', 'Как быстрее всего убрать из секционированной таблицы старый год?', ['`SWITCH` или `TRUNCATE` секции', '`DELETE` по дате', '`DELETE` порциями', '`DROP TABLE`'], 'Секцию отдают или очищают целиком, строки по одной никто не трогает.' ],
      ['tf', 'Темпоральная таблица записывает, кто изменил строку', false, 'Только что и когда. Автора нужно хранить в отдельном столбце.'],
      ['tf', 'Столбец секционирования обязан входить в первичный ключ секционированной таблицы', true, 'Он должен быть в каждом уникальном индексе, который разделён вместе с таблицей. Иначе ошибка 1908.'],
      ['tf', 'Секционирование ускоряет поиск одной строки по номеру', false, 'Для этого есть индекс. Секции нужны, чтобы легко убирать и загружать большие куски.'],
      ['rows', 'Какие версии действовали 15 марта 2026 года?', 'm27hist', "ValidFrom <= '2026-03-15' AND ValidTo > '2026-03-15'", 'Началась не позже и закончилась позже. Именно это делает AS OF.'],
      ['rows', 'Какие версии уже закончились?', 'm27hist', "ValidTo < '9999-01-01'", 'У действующих строк конец периода — 9999 год.'],
      [ 'sort', 'Кому какой инструмент?', [ [ 'Темпоральная таблица', ['каким был оклад в мае', 'какой адрес был у клиента год назад'] ], [ 'Секции', ['убрать 2016 год за секунду', 'загрузить месяц одним движением'] ], [ 'Колоночный индекс', ['итог по 500 млн строк', 'средний чек за пять лет'] ] ], 'Прошлое, обслуживание, подсчёты — три разные задачи.' ],
      [ 'build', 'Соберите запрос: тарифы на Новый год', "SELECT TariffName, Fee | FROM (SELECT N'Базовый' AS TariffName, 120 AS Fee, CAST('20260101' AS date) AS OnDate) t | WHERE OnDate = '20260101'", ['HAVING Fee', 'ORDER Fee'], 'Каркас запроса обычный: что показать, откуда, какое условие.' ],
      [ 'gap', 'Создайте функцию, где 1 января открывает новую секцию', "CREATE PARTITION {FUNCTION} pf1 (date) AS RANGE {RIGHT} FOR VALUES ('20260101')", ['LEFT', 'SCHEME', 'TABLE'], 'RIGHT: граница относится к секции справа.' ],
      [ 'gap', 'Колоночная копия двух столбцов для отчётов', 'CREATE {NONCLUSTERED} {COLUMNSTORE} INDEX cs1 ON Transactions (Channel, Amount)', ['UNIQUE', 'ROWSTORE', 'CLUSTERED'], 'Кластеризованный забрал бы всю таблицу, а нужны два столбца рядом с ней.' ],
      [ 'bug', 'Историю хотели включить, но скрипт падает. Какая строка виновата?', ['CREATE TABLE Prices (', '    PriceID int NOT NULL,', '    ValidFrom datetime2 GENERATED ALWAYS AS ROW START NOT NULL,', '    ValidTo datetime2 GENERATED ALWAYS AS ROW END NOT NULL,', '    PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo)', ') WITH (SYSTEM_VERSIONING = ON);'], 1, 'У темпоральной таблицы должен быть первичный ключ: по нему сервер связывает версии одной строки.' ],
      [ 'pairs', 'Соедините вопрос и инструмент', [ ['каким был тариф в марте', 'темпоральная таблица'], ['какие строки менялись с утра', 'Change Tracking'], ['каждое значение, даже промежуточное', 'CDC'], ['доказать, что правок не было', 'ledger'], ['слово в любой форме', 'полнотекстовый поиск'] ], 'Сначала вопрос, потом инструмент — не наоборот.' ],
      [ 'order', 'Как разделить таблицу на секции?', ['CREATE PARTITION FUNCTION: границы', 'CREATE PARTITION SCHEME: где лежат секции', 'CREATE TABLE … ON схема(столбец)', 'Перенести строки'], 'Каждый следующий шаг опирается на предыдущий.' ],
      [ 'order', 'Конец года: сдвиньте окно', ['SWITCH: вынести самый старый год', 'MERGE RANGE: слить опустевшую секцию с пустой соседней', 'NEXT USED: указать место для новой секции', 'SPLIT RANGE: добавить границу будущего года'], 'Делят и сливают только пустые секции, иначе сервер начнёт переносить строки.' ],
      [ 'res', 'CREATE PARTITION FUNCTION pfg (int) AS RANGE RIGHT FOR VALUES (10, 20);\nSELECT $PARTITION.pfg(10);', ['1', '3', '0'], 'RIGHT: значение на границе уходит в секцию справа, во вторую.' ]
    ]
  },
  trainer: [
    {
      id: 't27-1', level: 1, title: 'Сжать таблицу', tags: ['DATA_COMPRESSION'], write: true,
      text: '<p>Диск заполняется. Таблицу <code>Loans</code> много читают и редко меняют. Перестройте её со сжатием <b>PAGE</b>.</p>',
      solution: 'ALTER TABLE Loans REBUILD WITH (DATA_COMPRESSION = PAGE);',
      probe: ["SELECT data_compression_desc, rows FROM sys.partitions WHERE object_id = OBJECT_ID('Loans') AND index_id < 2;"],
      hint: 'ALTER TABLE … REBUILD WITH (…).',
      wrong: ['ALTER TABLE Loans REBUILD WITH (DATA_COMPRESSION = ROW);', 'ALTER TABLE LoanProducts REBUILD WITH (DATA_COMPRESSION = PAGE);'],
      alsoOk: ['ALTER TABLE dbo.Loans REBUILD PARTITION = ALL WITH (DATA_COMPRESSION = PAGE);']
    },
    {
      id: 't27-2', level: 2, title: 'Выключить историю', tags: ['temporal', 'DROP TABLE'], write: true,
      setup: "CREATE TABLE Tariffs (\n    TariffID int NOT NULL PRIMARY KEY,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nCREATE TABLE TariffsHistory (\n    TariffID int NOT NULL,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nINSERT INTO Tariffs (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 150, '20260601', '99991231 23:59:59'),\n(2, N'Премиум', 500, '20250101', '99991231 23:59:59'),\n(4, N'Молодёжный', 50, '20260901', '99991231 23:59:59');\nINSERT INTO TariffsHistory (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 100, '20250101', '20260201'),\n(1, N'Базовый', 120, '20260201', '20260601'),\n(3, N'Студенческий', 0, '20250901', '20260701');\nALTER TABLE Tariffs ADD PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);\nALTER TABLE Tariffs SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.TariffsHistory));",
      text: '<p>Тарифы переехали в другую систему. Удалите темпоральную таблицу <code>Tariffs</code> вместе с её историей <code>TariffsHistory</code>.</p>',
      solution: 'ALTER TABLE Tariffs SET (SYSTEM_VERSIONING = OFF);\n\nDROP TABLE Tariffs;\nDROP TABLE TariffsHistory;',
      probe: ["SELECT COUNT(*) AS Cnt FROM sys.tables WHERE name IN ('Tariffs', 'TariffsHistory');"],
      hint: 'Пока история включена, DROP не сработает.',
      wrong: ['ALTER TABLE Tariffs SET (SYSTEM_VERSIONING = OFF);', 'ALTER TABLE Tariffs SET (SYSTEM_VERSIONING = OFF); DROP TABLE Tariffs;'],
      alsoOk: ['ALTER TABLE dbo.Tariffs SET (SYSTEM_VERSIONING = OFF); DROP TABLE TariffsHistory, Tariffs;']
    },
    {
      id: 't27-3', level: 3, title: 'Сколько продержалась цена', tags: ['temporal', 'DATEDIFF'], write: true,
      setup: "CREATE TABLE Tariffs (\n    TariffID int NOT NULL PRIMARY KEY,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nCREATE TABLE TariffsHistory (\n    TariffID int NOT NULL,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nINSERT INTO Tariffs (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 150, '20260601', '99991231 23:59:59'),\n(2, N'Премиум', 500, '20250101', '99991231 23:59:59'),\n(4, N'Молодёжный', 50, '20260901', '99991231 23:59:59');\nINSERT INTO TariffsHistory (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 100, '20250101', '20260201'),\n(1, N'Базовый', 120, '20260201', '20260601'),\n(3, N'Студенческий', 0, '20250901', '20260701');\nALTER TABLE Tariffs ADD PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);\nALTER TABLE Tariffs SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.TariffsHistory));\nCREATE TABLE PriceLife (TariffName nvarchar(50) NOT NULL, Fee decimal(10, 2) NOT NULL, Days int NOT NULL);",
      text: '<p>Маркетолог спрашивает, сколько дней действовала каждая <b>прошлая</b> цена. Заполните <code>PriceLife</code> (<code>TariffName</code>, <code>Fee</code>, <code>Days</code>) по темпоральной таблице <code>Tariffs</code>: по строке на каждую версию, которая уже закончилась (<code>ValidTo</code> раньше 9999 года). <code>Days</code> — число дней между <code>ValidFrom</code> и <code>ValidTo</code>.</p>',
      solution: "INSERT INTO PriceLife (TariffName, Fee, Days)\nSELECT TariffName, Fee, DATEDIFF(day, ValidFrom, ValidTo)\nFROM Tariffs FOR SYSTEM_TIME ALL\nWHERE ValidTo < '99990101';",
      probe: ['SELECT * FROM PriceLife;'],
      hint: 'FOR SYSTEM_TIME ALL и условие на ValidTo.',
      wrong: ['INSERT INTO PriceLife SELECT TariffName, Fee, DATEDIFF(day, ValidFrom, ValidTo) FROM Tariffs FOR SYSTEM_TIME ALL;', "INSERT INTO PriceLife SELECT TariffName, Fee, DATEDIFF(day, ValidFrom, ValidTo) FROM Tariffs WHERE ValidTo < '99990101';"],
      alsoOk: ['INSERT INTO PriceLife (TariffName, Fee, Days) SELECT TariffName, Fee, DATEDIFF(day, ValidFrom, ValidTo) FROM TariffsHistory;']
    },
    {
      id: 't27-4', level: 3, title: 'Двое редактируют карточку', tags: ['rowversion', '@@ROWCOUNT'], write: true,
      setup: "CREATE TABLE Cards (\n    ClientID int NOT NULL PRIMARY KEY,\n    Phone varchar(20) NOT NULL,\n    Ver rowversion NOT NULL\n);\nINSERT INTO Cards (ClientID, Phone) VALUES (1, '0555 100200'), (2, '0700 300400');\nCREATE TABLE OpenForms (ClientID int NOT NULL, Ver binary(8) NOT NULL);\nINSERT INTO OpenForms (ClientID, Ver) SELECT ClientID, Ver FROM Cards;\nUPDATE Cards SET Phone = '0777 999999' WHERE ClientID = 2;\nCREATE TABLE Conflicts (ClientID int NOT NULL);",
      text: '<p>Менеджер открыл карточки двух клиентов. Какими были версии строк в тот момент, записано в <code>OpenForms</code> (<code>ClientID</code>, <code>Ver</code>). Пока он думал, кто-то успел поправить одну из карточек в <code>Cards</code> (<code>ClientID</code>, <code>Phone</code>, <code>Ver</code> — <code>rowversion</code>).</p>' +
        '<p>Менеджер сохраняет обеим новый телефон <b>0312 555555</b>. Запишите его только тем, чья версия <b>не изменилась</b> с открытия. Номера остальных клиентов добавьте в <code>Conflicts</code> (<code>ClientID</code>): их попросят открыть карточку заново.</p>',
      solution: "INSERT INTO Conflicts (ClientID)\nSELECT f.ClientID\nFROM OpenForms f\nJOIN Cards c ON c.ClientID = f.ClientID\nWHERE c.Ver <> f.Ver;\n\nUPDATE c\nSET Phone = '0312 555555'\nFROM Cards c\nJOIN OpenForms f ON f.ClientID = c.ClientID\nWHERE c.Ver = f.Ver;",
      probe: ['SELECT ClientID, Phone FROM Cards;', 'SELECT * FROM Conflicts;'],
      hint: 'После вашего UPDATE версия строки изменится. Поэтому сначала запишите конфликты.',
      wrong: ["UPDATE Cards SET Phone = '0312 555555';", "UPDATE c SET Phone = '0312 555555' FROM Cards c JOIN OpenForms f ON f.ClientID = c.ClientID WHERE c.Ver = f.Ver; INSERT INTO Conflicts SELECT f.ClientID FROM OpenForms f JOIN Cards c ON c.ClientID = f.ClientID WHERE c.Ver <> f.Ver;"],
      alsoOk: ["DECLARE @ok TABLE (ClientID int); UPDATE c SET Phone = '0312 555555' OUTPUT inserted.ClientID INTO @ok FROM Cards c JOIN OpenForms f ON f.ClientID = c.ClientID AND f.Ver = c.Ver; INSERT INTO Conflicts SELECT ClientID FROM OpenForms WHERE ClientID NOT IN (SELECT ClientID FROM @ok);"]
    },
    {
      id: 't27-5', level: 4, title: 'Вернуть удалённое', tags: ['temporal', 'NOT EXISTS'], write: true,
      setup: "CREATE TABLE Tariffs (\n    TariffID int NOT NULL PRIMARY KEY,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nCREATE TABLE TariffsHistory (\n    TariffID int NOT NULL,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nINSERT INTO Tariffs (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 150, '20260601', '99991231 23:59:59'),\n(2, N'Премиум', 500, '20250101', '99991231 23:59:59'),\n(4, N'Молодёжный', 50, '20260901', '99991231 23:59:59');\nINSERT INTO TariffsHistory (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 100, '20250101', '20260201'),\n(1, N'Базовый', 120, '20260201', '20260601'),\n(3, N'Студенческий', 0, '20250901', '20261020 09:15'),\n(5, N'Пенсионный', 30, '20250101', '20261020 09:15'),\n(6, N'Детский', 10, '20250601', '20260301');\nALTER TABLE Tariffs ADD PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);\nALTER TABLE Tariffs SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.TariffsHistory));",
      text: '<p>20 октября 2026 года в 09:15 (UTC) кто-то по ошибке удалил несколько тарифов. Найдите их: строки, которые были в <code>Tariffs</code> <b>на 20 октября 2026, 09:00</b>, а сейчас их нет. Верните их в <code>Tariffs</code> с прежними <code>TariffID</code>, <code>TariffName</code> и <code>Fee</code>.</p>' +
        '<p>Тарифы, удалённые раньше, возвращать не нужно.</p>',
      solution: "INSERT INTO Tariffs (TariffID, TariffName, Fee)\nSELECT w.TariffID, w.TariffName, w.Fee\nFROM Tariffs FOR SYSTEM_TIME AS OF '20261020 09:00' AS w\nWHERE NOT EXISTS (\n    SELECT 1 FROM Tariffs t WHERE t.TariffID = w.TariffID\n);",
      probe: ['SELECT TariffID, TariffName, Fee FROM Tariffs;'],
      hint: 'Прошлое — AS OF, настоящее — та же таблица без FOR SYSTEM_TIME. Столбцы периода сервер заполнит сам.',
      wrong: ['INSERT INTO Tariffs (TariffID, TariffName, Fee) SELECT TariffID, TariffName, Fee FROM TariffsHistory h WHERE NOT EXISTS (SELECT 1 FROM Tariffs t WHERE t.TariffID = h.TariffID);'],
      alsoOk: ["INSERT INTO Tariffs (TariffID, TariffName, Fee) SELECT w.TariffID, w.TariffName, w.Fee FROM Tariffs FOR SYSTEM_TIME AS OF '20261020 09:00' AS w LEFT JOIN Tariffs t ON t.TariffID = w.TariffID WHERE t.TariffID IS NULL;", "INSERT INTO Tariffs (TariffID, TariffName, Fee) SELECT TariffID, TariffName, Fee FROM TariffsHistory WHERE ValidTo = '20261020 09:15';"]
    },
    {
      id: 't27-6', level: 4, title: 'Загрузить месяц одним движением', tags: ['секции', 'SWITCH', 'CHECK'], write: true,
      setup: "CREATE PARTITION FUNCTION pfYear (date) AS RANGE RIGHT FOR VALUES ('20260101', '20270101');\nCREATE PARTITION SCHEME psYear AS PARTITION pfYear ALL TO ([PRIMARY]);\nCREATE TABLE Ops (\n    OpID int NOT NULL,\n    OpDate date NOT NULL,\n    Amount decimal(18, 2) NOT NULL,\n    CONSTRAINT PK_Ops PRIMARY KEY (OpID, OpDate)\n) ON psYear (OpDate);\nINSERT INTO Ops (OpID, OpDate, Amount)\nSELECT TransactionID, CAST(TransDate AS date), Amount FROM Transactions;\nCREATE TABLE Load2027 (\n    OpID int NOT NULL,\n    OpDate date NOT NULL,\n    Amount decimal(18, 2) NOT NULL,\n    CONSTRAINT PK_Load2027 PRIMARY KEY (OpID, OpDate)\n);\nINSERT INTO Load2027 (OpID, OpDate, Amount) VALUES (600001, '20270104', 1500), (600002, '20270111', 700), (600003, '20270125', 90);",
      text: '<p>Операции января 2027 года загрузили и проверили в отдельной таблице <code>Load2027</code> — она устроена так же, как <code>Ops</code>. Вставьте её строки в <code>Ops</code> командой <code>SWITCH</code>: им место в секции <b>3</b> (с 1 января 2027 года), она сейчас пуста.</p>' +
        '<p>Сервер не поверит на слово, что все строки подходят: добавьте таблице <code>Load2027</code> ограничение <code>CHECK</code>, которое это гарантирует.</p>',
      solution: "ALTER TABLE Load2027\nADD CONSTRAINT CK_Load2027 CHECK (OpDate >= '20270101');\n\nALTER TABLE Load2027 SWITCH TO Ops PARTITION 3;",
      probe: ["SELECT partition_number, rows FROM sys.partitions WHERE object_id = OBJECT_ID('Ops') AND index_id < 2;", 'SELECT COUNT(*) AS LeftInLoad FROM Load2027;', "SELECT * FROM Ops WHERE OpDate >= '20270101';"],
      check: { forbid: [['\\b(INSERT|DELETE)\\b', 'Строки не копируют: переключите всю таблицу командой SWITCH.']] },
      hint: 'Из обычной таблицы в секцию: ALTER TABLE источник SWITCH TO приёмник PARTITION 3.',
      wrong: ["ALTER TABLE Load2027 ADD CONSTRAINT CK_Load2027 CHECK (OpDate >= '20270101');", "ALTER TABLE Load2027 ADD CONSTRAINT CK_Load2027 CHECK (OpDate >= '20260101'); ALTER TABLE Load2027 SWITCH TO Ops PARTITION 3;"],
      alsoOk: ["ALTER TABLE Load2027 WITH CHECK ADD CHECK (OpDate >= '20270101' AND OpDate < '20280101'); ALTER TABLE dbo.Load2027 SWITCH TO dbo.Ops PARTITION 3;"]
    },
    {
      id: 't27-7', level: 5, title: 'Найти подделку в цепочке', tags: ['HASHBYTES', 'LAG', 'ledger'], write: true,
      setup: "CREATE TABLE PayChain (\n    PayID int NOT NULL PRIMARY KEY,\n    Payer nvarchar(50) NOT NULL,\n    Amount int NOT NULL,\n    PrevHash varbinary(32) NOT NULL,\n    RowHash varbinary(32) NOT NULL\n);\nDECLARE @i int = 1, @prev varbinary(32) = 0x00, @h varbinary(32), @payer nvarchar(50);\nWHILE @i <= 6\nBEGIN\n    SET @payer = CONCAT(N'Клиент ', @i);\n    SET @h = HASHBYTES('SHA2_256', CONCAT(@i, N'|', @payer, N'|', @i * 100, N'|', CONVERT(varchar(70), @prev, 2)));\n    INSERT INTO PayChain (PayID, Payer, Amount, PrevHash, RowHash) VALUES (@i, @payer, @i * 100, @prev, @h);\n    SET @prev = @h;\n    SET @i += 1;\nEND;\nUPDATE PayChain SET Amount = 9000 WHERE PayID = 2;\nUPDATE PayChain SET Amount = 7000 WHERE PayID = 5;\nUPDATE PayChain SET RowHash = HASHBYTES('SHA2_256', CONCAT(PayID, N'|', Payer, N'|', Amount, N'|', CONVERT(varchar(70), PrevHash, 2))) WHERE PayID = 5;\nCREATE TABLE Suspicious (PayID int NOT NULL, Reason nvarchar(20) NOT NULL);",
      text: '<p>В <code>PayChain</code> (<code>PayID</code>, <code>Payer</code>, <code>Amount</code>, <code>PrevHash</code>, <code>RowHash</code>) каждая строка хранит свой отпечаток и отпечаток <b>предыдущей</b>. Отпечаток строки посчитан так:</p>' +
        '<pre class="sql">HASHBYTES(\'SHA2_256\', CONCAT(PayID, N\'|\', Payer, N\'|\', Amount, N\'|\',\n                             CONVERT(varchar(70), PrevHash, 2)))</pre>' +
        '<p>Кто-то подправил суммы. Один раз — просто поменял, другой раз — ещё и пересчитал отпечаток. Заполните <code>Suspicious</code> (<code>PayID</code>, <code>Reason</code>):</p>' +
        '<ul><li><b>строка</b> — отпечаток не сходится с содержимым строки;</li>' +
        '<li><b>цепочка</b> — <code>PrevHash</code> строки не равен <code>RowHash</code> предыдущей по <code>PayID</code> (у первой строки предыдущей нет, её не проверяйте).</li></ul>',
      solution: "INSERT INTO Suspicious (PayID, Reason)\nSELECT PayID, N'строка'\nFROM PayChain\nWHERE RowHash <> HASHBYTES('SHA2_256', CONCAT(PayID, N'|', Payer, N'|', Amount, N'|',\n                                              CONVERT(varchar(70), PrevHash, 2)))\nUNION ALL\nSELECT PayID, N'цепочка'\nFROM (\n    SELECT PayID, PrevHash,\n           LAG(RowHash) OVER (ORDER BY PayID) AS RealPrev\n    FROM PayChain\n) x\nWHERE PrevHash <> RealPrev;",
      probe: ['SELECT * FROM Suspicious;'],
      hint: 'Предыдущий отпечаток даст LAG(RowHash) OVER (ORDER BY PayID). Строка с пересчитанным отпечатком сама выглядит честно — её выдаст следующая.',
      wrong: ["INSERT INTO Suspicious (PayID, Reason) SELECT PayID, N'строка' FROM PayChain WHERE RowHash <> HASHBYTES('SHA2_256', CONCAT(PayID, N'|', Payer, N'|', Amount, N'|', CONVERT(varchar(70), PrevHash, 2)));", "INSERT INTO Suspicious (PayID, Reason) SELECT PayID, N'строка' FROM PayChain WHERE Amount >= 7000;"],
      alsoOk: ["INSERT INTO Suspicious SELECT PayID, N'строка' FROM PayChain WHERE RowHash <> HASHBYTES('SHA2_256', CONCAT(PayID, N'|', Payer, N'|', Amount, N'|', CONVERT(varchar(70), PrevHash, 2))); INSERT INTO Suspicious SELECT b.PayID, N'цепочка' FROM PayChain a JOIN PayChain b ON b.PayID = a.PayID + 1 WHERE b.PrevHash <> a.RowHash;"]
    }
  ],
  exam: [
    {
      id: 'ex-m27-1', pts: 2, title: 'Вернуть прежние цены', write: true,
      setup: "CREATE TABLE Tariffs (\n    TariffID int NOT NULL PRIMARY KEY,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nCREATE TABLE TariffsHistory (\n    TariffID int NOT NULL,\n    TariffName nvarchar(50) NOT NULL,\n    Fee decimal(10, 2) NOT NULL,\n    ValidFrom datetime2(0) NOT NULL,\n    ValidTo datetime2(0) NOT NULL\n);\nINSERT INTO Tariffs (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 150, '20260601', '99991231 23:59:59'),\n(2, N'Премиум', 500, '20250101', '99991231 23:59:59'),\n(4, N'Молодёжный', 50, '20260901', '99991231 23:59:59');\nINSERT INTO TariffsHistory (TariffID, TariffName, Fee, ValidFrom, ValidTo) VALUES\n(1, N'Базовый', 100, '20250101', '20260201'),\n(1, N'Базовый', 120, '20260201', '20260601'),\n(3, N'Студенческий', 0, '20250901', '20260701');\nALTER TABLE Tariffs ADD PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);\nALTER TABLE Tariffs SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.TariffsHistory));",
      text: '<p>Июньское подорожание отменили. Верните тарифам в <code>Tariffs</code> цены, которые действовали <b>15 мая 2026 года</b> (по UTC). Таблица ведёт историю. Тарифы, цена которых с тех пор не менялась, не трогайте; тариф, которого в мае ещё не было, должен остаться со своей ценой.</p>',
      solution: "UPDATE t\nSET Fee = w.Fee\nFROM Tariffs t\nJOIN Tariffs FOR SYSTEM_TIME AS OF '20260515' AS w\n    ON w.TariffID = t.TariffID\nWHERE t.Fee <> w.Fee;",
      probe: [
        'SELECT TariffID, TariffName, Fee FROM Tariffs;',
        { sql: 'SELECT TariffID, COUNT(*) AS Versions FROM TariffsHistory GROUP BY TariffID;', msg: 'Лишних версий в истории быть не должно' }
      ],
      explain: '<p>Таблицу соединяют с её же прошлым через <code>AS OF</code>. Условие <code>t.Fee &lt;&gt; w.Fee</code> важно: для истории любая <code>UPDATE</code> — новая версия, даже если значение то же самое.</p>',
      wrong: ["UPDATE t SET Fee = w.Fee FROM Tariffs t JOIN Tariffs FOR SYSTEM_TIME AS OF '20260515' AS w ON w.TariffID = t.TariffID;", "UPDATE t SET Fee = (SELECT w.Fee FROM Tariffs FOR SYSTEM_TIME AS OF '20250515' AS w WHERE w.TariffID = t.TariffID) FROM Tariffs t WHERE t.TariffID = 1;", 'UPDATE Tariffs SET Fee = 100 WHERE TariffID = 1;'],
      alsoOk: ["UPDATE Tariffs SET Fee = (SELECT w.Fee FROM Tariffs FOR SYSTEM_TIME AS OF '20260515' AS w WHERE w.TariffID = 1) WHERE TariffID = 1;"]
    },
    {
      id: 'ex-m27-2', pts: 2, title: 'Журнал по месяцам', write: true,
      text: '<p>Заводят журнал событий, старые месяцы которого будут убирать целиком.</p>' +
        '<ol><li>Функция секционирования <code>pfMonth</code> для <code>date</code>: границы — 1 ноября 2026, 1 декабря 2026 и 1 января 2027; день на границе относится к <b>новому</b> месяцу.</li>' +
        '<li>Схема <code>psMonth</code>: все секции — в <code>PRIMARY</code>.</li>' +
        '<li>Таблица <code>EventLog</code> на этой схеме: <code>EventID int</code>, <code>EventDate date</code>, <code>EventText nvarchar(200)</code>, все обязательные. Первичный ключ — такой, чтобы номер события входил в него и таблицу можно было создать на схеме.</li></ol>',
      solution: "CREATE PARTITION FUNCTION pfMonth (date)\nAS RANGE RIGHT FOR VALUES ('20261101', '20261201', '20270101');\n\nCREATE PARTITION SCHEME psMonth\nAS PARTITION pfMonth ALL TO ([PRIMARY]);\nGO\nCREATE TABLE EventLog (\n    EventID int NOT NULL,\n    EventDate date NOT NULL,\n    EventText nvarchar(200) NOT NULL,\n    CONSTRAINT PK_EventLog PRIMARY KEY (EventID, EventDate)\n) ON psMonth (EventDate);",
      probe: [
        "SELECT v.boundary_id, v.value, f.boundary_value_on_right FROM sys.partition_functions f JOIN sys.partition_range_values v ON v.function_id = f.function_id WHERE f.name = 'pfMonth';",
        "SELECT name, TYPE_NAME(user_type_id) AS TypeName, max_length, is_nullable FROM sys.columns WHERE object_id = OBJECT_ID('EventLog');",
        "SELECT c.name FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id WHERE i.object_id = OBJECT_ID('EventLog') AND i.is_primary_key = 1;",
        {
          sql: "INSERT INTO EventLog (EventID, EventDate, EventText) VALUES (1, '20261031', N'а'), (2, '20261101', N'б'), (3, '20261115', N'в'), (4, '20261201', N'г'), (5, '20270301', N'д'); SELECT partition_number, rows FROM sys.partitions WHERE object_id = OBJECT_ID('EventLog') AND index_id < 2;",
          msg: 'Строки должны разойтись по секциям своих месяцев'
        }
      ],
      explain: '<p><code>RANGE RIGHT</code> относит границу к секции справа: 1 ноября открывает ноябрь. Столбец секционирования обязан входить в первичный ключ, поэтому ключ составной — <code>EventID</code> и <code>EventDate</code>. С одним <code>EventID</code> будет ошибка 1908.</p>',
      wrong: ["CREATE PARTITION FUNCTION pfMonth (date) AS RANGE LEFT FOR VALUES ('20261101', '20261201', '20270101'); CREATE PARTITION SCHEME psMonth AS PARTITION pfMonth ALL TO ([PRIMARY]); CREATE TABLE EventLog (EventID int NOT NULL, EventDate date NOT NULL, EventText nvarchar(200) NOT NULL, PRIMARY KEY (EventID, EventDate)) ON psMonth (EventDate);", "CREATE PARTITION FUNCTION pfMonth (date) AS RANGE RIGHT FOR VALUES ('20261101', '20261201', '20270101'); CREATE PARTITION SCHEME psMonth AS PARTITION pfMonth ALL TO ([PRIMARY]); CREATE TABLE EventLog (EventID int NOT NULL PRIMARY KEY, EventDate date NOT NULL, EventText nvarchar(200) NOT NULL) ON psMonth (EventDate);", "CREATE PARTITION FUNCTION pfMonth (date) AS RANGE RIGHT FOR VALUES ('20261101', '20261201', '20270101'); CREATE PARTITION SCHEME psMonth AS PARTITION pfMonth ALL TO ([PRIMARY]); CREATE TABLE EventLog (EventID int NOT NULL, EventDate date NOT NULL, EventText nvarchar(200) NOT NULL, PRIMARY KEY (EventID, EventDate));"],
      alsoOk: ["CREATE PARTITION FUNCTION pfMonth (date) AS RANGE RIGHT FOR VALUES ('2026-11-01', '2026-12-01', '2027-01-01');\nGO\nCREATE PARTITION SCHEME psMonth AS PARTITION pfMonth TO ([PRIMARY], [PRIMARY], [PRIMARY], [PRIMARY]);\nGO\nCREATE TABLE EventLog (EventID int NOT NULL, EventDate date NOT NULL, EventText nvarchar(200) NOT NULL, CONSTRAINT PK_E PRIMARY KEY CLUSTERED (EventDate, EventID)) ON psMonth (EventDate);"]
    },
    {
      id: 'ex-m27-3', pts: 2, title: 'Ставки, которые помнят', write: true,
      text: "<p>Включите историю у существующей таблицы <code>LoanProducts</code>: столбцы периода <code>ValidFrom</code> и <code>ValidTo</code> (<code>datetime2(0)</code>, скрытые), для имеющихся строк начало периода — <code>'20260101'</code>, таблица истории — <code>dbo.LoanProductsHistory</code>.</p>" +
        '<p>После этого уменьшите <code>MaxRate</code> на 1 у продуктов, где она <b>больше 20</b>. Прежние ставки должны оказаться в истории.</p>',
      solution: "ALTER TABLE LoanProducts ADD\n    ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL\n        CONSTRAINT DF_LP_From DEFAULT '20260101',\n    ValidTo datetime2(0) GENERATED ALWAYS AS ROW END HIDDEN NOT NULL\n        CONSTRAINT DF_LP_To DEFAULT '99991231 23:59:59',\n    PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo);\n\nALTER TABLE LoanProducts\nSET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.LoanProductsHistory));\n\nUPDATE LoanProducts\nSET MaxRate = MaxRate - 1\nWHERE MaxRate > 20;",
      probe: ["SELECT t.name, t.temporal_type_desc, h.name AS HistoryTable FROM sys.tables t LEFT JOIN sys.tables h ON h.object_id = t.history_table_id WHERE t.name = 'LoanProducts';", 'SELECT * FROM LoanProducts;', 'SELECT ProductID, MaxRate, ValidFrom FROM LoanProductsHistory;'],
      explain: '<p>Сначала в таблицу добавляют два столбца и <code>PERIOD</code>, потом включают <code>SYSTEM_VERSIONING</code>. Только после этого меняют данные: то, что случилось до включения, в историю не попадёт. <code>HIDDEN</code> прячет служебные столбцы от <code>SELECT *</code>.</p>',
      wrong: ["UPDATE LoanProducts SET MaxRate = MaxRate - 1 WHERE MaxRate > 20; ALTER TABLE LoanProducts ADD ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL CONSTRAINT DF_LP_From DEFAULT '20260101', ValidTo datetime2(0) GENERATED ALWAYS AS ROW END HIDDEN NOT NULL CONSTRAINT DF_LP_To DEFAULT '99991231 23:59:59', PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo); ALTER TABLE LoanProducts SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.LoanProductsHistory));", "ALTER TABLE LoanProducts ADD ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL CONSTRAINT DF_LP_From DEFAULT '20260101', ValidTo datetime2(0) GENERATED ALWAYS AS ROW END HIDDEN NOT NULL CONSTRAINT DF_LP_To DEFAULT '99991231 23:59:59', PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo); ALTER TABLE LoanProducts SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.LoanProductsHistory)); UPDATE LoanProducts SET MaxRate = MaxRate - 1;", "ALTER TABLE LoanProducts ADD ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START NOT NULL CONSTRAINT DF_LP_From DEFAULT '20260101', ValidTo datetime2(0) GENERATED ALWAYS AS ROW END NOT NULL CONSTRAINT DF_LP_To DEFAULT '99991231 23:59:59', PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo); ALTER TABLE LoanProducts SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.LoanProductsHistory)); UPDATE LoanProducts SET MaxRate = MaxRate - 1 WHERE MaxRate > 20;"],
      alsoOk: ["ALTER TABLE LoanProducts ADD ValidFrom datetime2(0) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL DEFAULT '20260101', ValidTo datetime2(0) GENERATED ALWAYS AS ROW END HIDDEN NOT NULL DEFAULT '99991231 23:59:59', PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo); ALTER TABLE LoanProducts SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.LoanProductsHistory)); UPDATE LoanProducts SET MaxRate -= 1 WHERE MaxRate > 20;"]
    }
  ]
});
