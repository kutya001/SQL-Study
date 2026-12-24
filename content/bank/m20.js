/* Модуль 20: игры, тренажёр, экзамен. Формат игр — в начале content/games.js, задач — docs/КОНТЕНТ.md и docs/КОНТЕНТ.md */
COURSE.addBank('m20', {
  games: {
    tables: {
      m20devices: { cols: ['Num', 'City', 'Status'], rows: [[1, 'Ош', 'Работает'], [2, 'Бишкек', 'Работает'], [3, 'Ош', 'Ремонт'], [4, null, 'Работает'], [5, 'Ош', 'Работает'], [6, 'Нарын', 'Ремонт']] }
    },
    cards: [
      ['Представление (VIEW)', 'Запрос, которому дали имя. Строк он не хранит', 'Окно в цех: видно то, что там сейчас'],
      ['WITH CHECK OPTION', 'Через представление нельзя сделать строку, которую оно само не покажет', 'Из своей кассы нельзя переложить деньги в чужую'],
      ['SCHEMABINDING', 'Не даёт удалить столбец, на котором держится представление', 'Табличка «Несущая стена, не ломать»'],
      ['Индексированное представление', 'Результат посчитан заранее и обновляется вместе с таблицей', 'Табло с остатком: менять при каждой продаже, зато смотреть мгновенно'],
      ['#таблица', 'Временная таблица вашего сеанса', 'Лоток на вашем столе: ушли домой — его убрали'],
      ['@таблица', 'Табличная переменная, живёт до GO', 'Записка на ладони: дошли до кассы и смыли'],
      ['##таблица', 'Временная таблица, которую видят все', 'Доска объявлений в коридоре'],
      ['Схема', 'Раздел базы: отчёты отдельно, кадры отдельно', 'Отделы в магазине: молоко не ищут среди гвоздей'],
      ['Синоним', 'Второе имя таблицы или процедуры', 'Ярлык на рабочем столе: файл лежит в другом месте']
    ],
    words: [
      ['VIEW', 'Представление по-английски'], ['SCHEMA', 'Раздел базы: dbo, report, archive'], ['SYNONYM', 'Второе имя объекта'], ['TEMPDB', 'Служебная база, где лежат временные таблицы'], ['TRANSFER', 'ALTER SCHEMA dbo … — перенести объект'],
      ['OPTION', 'WITH CHECK …'], ['ALTER', 'CREATE OR … — создать или заменить'], ['DECLARE', 'С этого слова начинается табличная переменная'], ['TYPE', 'CREATE … — свой вид данных'], ['BASE', 'Таблица под представлением: … table']
    ],
    tasks: [
      ['q', 'Что хранит обычное представление?', ['Текст запроса', 'Копию строк на момент создания', 'Копию строк, обновляется раз в час', 'Права на таблицу'], 'При каждом чтении запрос выполняется заново, поэтому данные всегда свежие.'],
      ['order', 'Соберите скрипт: представление и запрос к нему', ['CREATE VIEW dbo.vRich AS', 'SELECT AccountID, Balance FROM dbo.Accounts WHERE Balance > 1000000;', 'GO', 'SELECT COUNT(*) FROM dbo.vRich;'], 'GO отделяет CREATE VIEW: она должна быть одна в своём пакете.'],
      ['bug', 'В какой строке ошибка?', ['CREATE VIEW dbo.vCities AS', 'SELECT City, COUNT(*)', 'FROM dbo.Clients', 'GROUP BY City;'], 1, 'У вычисляемого столбца нет имени, ошибка 4511. Нужно COUNT(*) AS Clients.'],
      ['build', 'Соберите команду: внутри представления сменить город нельзя', 'CREATE VIEW dbo.vOsh AS | SELECT ClientID, City | FROM dbo.Clients | WHERE City = N\'Ош\' | WITH CHECK OPTION', ['WITH SCHEMABINDING', 'ORDER BY City'], 'CHECK OPTION стоит последним и следит, чтобы строка не выпала из WHERE.'],
      ['rows', 'Представление показывает терминалы Оша. Какие строки в нём видны?', 'm20devices', 'City = \'Ош\'', 'Терминал без города не виден: сравнение с NULL даёт «неизвестно».'],
      ['pairs', 'Соедините инструмент и срок его жизни', [['CTE', 'одна команда'], ['@таблица', 'до GO'], ['#таблица', 'до конца сеанса'], ['обычная таблица', 'пока её не удалят']], 'Чем дольше нужен результат, тем ниже по списку.'],
      ['sort', 'Что возьмёте для промежуточного результата?', [['@таблица', ['список из пяти номеров', 'журнал, который переживёт ROLLBACK']], ['#таблица', ['300 000 операций для трёх запросов', 'нужен индекс, созданный позже']], ['CTE', ['шаг нужен один раз, для понятности']]], ''],
      ['tf', 'Табличная переменная хранится только в памяти, поэтому она всегда быстрее `#таблицы`', false, 'Обе лежат в tempdb. А без статистики большая @таблица чаще оказывается медленнее.'],
      ['gap', 'Перенести таблицу в архивную схему', 'CREATE TABLE dbo.OldRates (D date); EXEC (N\'CREATE SCHEMA archive\'); ALTER {SCHEMA} archive {TRANSFER} dbo.OldRates', ['TABLE', 'MOVE', 'RENAME'], 'ALTER SCHEMA куда TRANSFER что.'],
      ['q', 'Таблицу переименовали, столбцы остались прежними. Чем быстрее всего вернуть старое имя старым программам?', ['Синонимом', 'Копией таблицы', 'Временной таблицей', 'Уникальным индексом'], 'Если изменились и имена столбцов, синонима мало: нужно представление.'],
      ['tf', 'В представление можно передать параметр: `SELECT * FROM vLoans(2026)`', false, 'Нельзя. Фильтр пишут снаружи, а для параметров есть табличные функции.'],
      ['sort', 'Синоним или представление?', [['Синоним', ['дать второе имя процедуре', 'указать на таблицу другой базы один в один']], ['Представление', ['скрыть столбец с окладом', 'показать только открытые счета', 'соединить две таблицы под одним именем']]], 'Синоним ничего не меняет в содержимом, представление — это запрос.']
    ]
  },

  trainer: [
    { id: 't20-1', level: 1, title: 'Справочник без окладов', tags: ['CREATE VIEW'], write: true,
      text: '<p>На внутреннем сайте нужен список сотрудников, но без окладов. Создайте представление <code>dbo.vStaffPublic</code>: <code>EmployeeID</code>, <code>FullName</code>, <code>Position</code> и <code>BranchName</code> — название филиала.</p>',
      solution: 'CREATE VIEW dbo.vStaffPublic\nAS\nSELECT e.EmployeeID, e.FullName, e.Position, b.BranchName\nFROM dbo.Employees e\nJOIN dbo.Branches b ON b.BranchID = e.BranchID;',
      hint: 'Название филиала — в таблице Branches, соединяйте по BranchID.',
      probe: [{ sql: 'SELECT EmployeeID, FullName, Position, BranchName FROM dbo.vStaffPublic;', msg: 'Все сотрудники с названием филиала' }, { sql: 'SELECT TOP (1) * FROM dbo.vStaffPublic ORDER BY EmployeeID;', msg: 'Других столбцов, в том числе оклада, быть не должно' }],
      wrong: ['CREATE VIEW dbo.vStaffPublic AS SELECT e.EmployeeID, e.FullName, e.Position, b.BranchName, e.Salary FROM dbo.Employees e JOIN dbo.Branches b ON b.BranchID = e.BranchID;', 'SELECT e.EmployeeID, e.FullName, e.Position, b.BranchName FROM dbo.Employees e JOIN dbo.Branches b ON b.BranchID = e.BranchID;'],
      alsoOk: ['CREATE OR ALTER VIEW vStaffPublic AS SELECT EmployeeID, FullName, Position, (SELECT BranchName FROM Branches b WHERE b.BranchID = e.BranchID) AS BranchName FROM Employees e;'] },
    { id: 't20-2', level: 2, title: 'Новый столбец не виден', tags: ['sp_refreshview'], write: true,
      text: '<p>В таблицу <code>dbo.Partners</code> добавили столбец <code>Discount</code>, а в представлении <code>dbo.vPartners</code> (внутри <code>SELECT *</code>) он не появился. Сделайте так, чтобы представление показывало все столбцы таблицы: <code>PartnerID</code>, <code>Name</code>, <code>Discount</code>.</p>',
      setup: "CREATE TABLE dbo.Partners (PartnerID int PRIMARY KEY, Name nvarchar(50) NOT NULL);\nINSERT INTO dbo.Partners VALUES (1, N'АЗС «Партнёр»'), (2, N'Аптека 36');\nGO\nCREATE VIEW dbo.vPartners AS SELECT * FROM dbo.Partners;\nGO\nALTER TABLE dbo.Partners ADD Discount int NULL;\nGO\nUPDATE dbo.Partners SET Discount = 5 WHERE PartnerID = 1;",
      solution: 'CREATE OR ALTER VIEW dbo.vPartners\nAS\nSELECT PartnerID, Name, Discount\nFROM dbo.Partners;',
      hint: 'Есть два пути: обновить описание через sp_refreshview или переписать представление, перечислив столбцы.',
      probe: ['SELECT PartnerID, Name, Discount FROM dbo.vPartners;', { sql: 'SELECT PartnerID, Name, Discount FROM dbo.Partners;', msg: 'Саму таблицу менять не нужно' }],
      wrong: ['SELECT * FROM dbo.vPartners;', 'ALTER TABLE dbo.Partners DROP COLUMN Discount;'],
      alsoOk: ["EXEC sp_refreshview 'dbo.vPartners';", 'ALTER VIEW dbo.vPartners AS SELECT * FROM dbo.Partners;'],
      explain: '<p>Сервер запоминает список столбцов при создании. <code>sp_refreshview</code> перечитает его, но в следующий раз всё повторится. Надёжнее перечислить столбцы явно.</p>' },
    { id: 't20-3', level: 2, title: 'Один расчёт — два вопроса', tags: ['#таблица'],
      text: '<p>Посчитайте число операций по каждому счёту за 2026 год во временную таблицу <code>#Cnt</code> (<code>AccountID</code>, <code>Ops</code>). Затем одним запросом из неё выведите: сколько счетов работало (<code>Active</code>), сколько из них сделали больше 20 операций (<code>Busy</code>) и наибольшее число операций (<code>MaxOps</code>).</p>',
      solution: "SELECT AccountID, COUNT(*) AS Ops\nINTO #Cnt\nFROM Transactions\nWHERE TransDate >= '20260101' AND TransDate < '20270101'\nGROUP BY AccountID;\n\nSELECT COUNT(*) AS Active,\n       SUM(CASE WHEN Ops > 20 THEN 1 ELSE 0 END) AS Busy,\n       MAX(Ops) AS MaxOps\nFROM #Cnt;",
      check: { names: true, require: [['#Cnt', 'Сохраните расчёт во временную таблицу #Cnt.']] },
      hint: 'SELECT … INTO #Cnt, затем второй SELECT: COUNT, SUM(CASE …) и MAX.',
      wrong: ["SELECT AccountID, COUNT(*) AS Ops INTO #Cnt FROM Transactions WHERE TransDate >= '20260101' AND TransDate < '20270101' GROUP BY AccountID; SELECT COUNT(*) AS Active, SUM(CASE WHEN Ops >= 20 THEN 1 ELSE 0 END) AS Busy, MAX(Ops) AS MaxOps FROM #Cnt;", "SELECT AccountID, COUNT(*) AS Ops INTO #Cnt FROM Transactions GROUP BY AccountID; SELECT COUNT(*) AS Active, SUM(CASE WHEN Ops > 20 THEN 1 ELSE 0 END) AS Busy, MAX(Ops) AS MaxOps FROM #Cnt;"],
      alsoOk: ['CREATE TABLE #Cnt (AccountID int PRIMARY KEY, Ops int NOT NULL); INSERT INTO #Cnt SELECT AccountID, COUNT(*) FROM Transactions WHERE YEAR(TransDate) = 2026 GROUP BY AccountID; SELECT COUNT(*) AS Active, COUNT(CASE WHEN Ops > 20 THEN 1 END) AS Busy, MAX(Ops) AS MaxOps FROM #Cnt;'] },
    { id: 't20-4', level: 3, title: 'Две таблицы под одним именем', tags: ['UNION ALL'], write: true,
      text: '<p>Обращения за 2025 и 2026 годы лежат в таблицах <code>dbo.Tickets2025</code> и <code>dbo.Tickets2026</code> с одинаковыми столбцами <code>TicketID</code>, <code>Topic</code>. Создайте представление <code>dbo.vTickets</code>, которое показывает их вместе и добавляет столбец <code>TicketYear</code> (<code>int</code>) — год таблицы. Одинаковые строки терять нельзя.</p>',
      setup: "CREATE TABLE dbo.Tickets2025 (TicketID int NOT NULL, Topic nvarchar(50) NOT NULL);\nCREATE TABLE dbo.Tickets2026 (TicketID int NOT NULL, Topic nvarchar(50) NOT NULL);\nINSERT INTO dbo.Tickets2025 VALUES (1, N'Карта'), (2, N'Вклад'), (2, N'Вклад');\nINSERT INTO dbo.Tickets2026 VALUES (1, N'Карта'), (2, N'Кредит');",
      solution: 'CREATE VIEW dbo.vTickets\nAS\nSELECT 2025 AS TicketYear, TicketID, Topic FROM dbo.Tickets2025\nUNION ALL\nSELECT 2026, TicketID, Topic FROM dbo.Tickets2026;',
      hint: 'UNION убрал бы повторы. Нужен UNION ALL, а год — просто число в SELECT.',
      probe: [{ sql: 'SELECT TicketYear, TicketID, Topic FROM dbo.vTickets;', msg: 'Все строки обеих таблиц с годом' }, { sql: "INSERT INTO dbo.Tickets2026 VALUES (3, N'Перевод'); SELECT TicketYear, COUNT(*) AS Cnt FROM dbo.vTickets GROUP BY TicketYear;", msg: 'Новое обращение должно сразу появиться в представлении' }],
      wrong: ['CREATE VIEW dbo.vTickets AS SELECT 2025 AS TicketYear, TicketID, Topic FROM dbo.Tickets2025 UNION SELECT 2026, TicketID, Topic FROM dbo.Tickets2026;'],
      alsoOk: ["CREATE VIEW vTickets (Topic, TicketID, TicketYear) AS SELECT Topic, TicketID, CAST(2026 AS int) FROM Tickets2026 UNION ALL SELECT Topic, TicketID, 2025 FROM Tickets2025;"],
      explain: '<p>Так собирают таблицы, разложенные по годам. Если у каждой таблицы есть <code>CHECK</code> на год, сервер по условию <code>WHERE TicketYear = 2026</code> прочитает только одну из них. Современная замена этому приёму — секции (модуль 27).</p>' },
    { id: 't20-5', level: 3, title: 'Представление сломалось', tags: ['CREATE OR ALTER VIEW', '4413'], write: true,
      text: '<p>В таблице <code>dbo.Meters</code> столбец <code>Val</code> переименовали в <code>Reading</code>, и представление <code>dbo.vLastMeters</code> теперь выдаёт ошибку 4413. Почините <b>представление</b>: его столбцы должны остаться прежними — <code>MeterID</code>, <code>Val</code>, и показывать оно должно, как и раньше, только показания больше нуля. Таблицу не трогайте.</p>',
      setup: "CREATE TABLE dbo.Meters (MeterID int PRIMARY KEY, Val int NOT NULL);\nINSERT INTO dbo.Meters VALUES (1, 120), (2, 0), (3, 455);\nGO\nCREATE VIEW dbo.vLastMeters AS SELECT MeterID, Val FROM dbo.Meters WHERE Val > 0;\nGO\nEXEC sp_rename 'dbo.Meters.Val', 'Reading', 'COLUMN';",
      solution: 'CREATE OR ALTER VIEW dbo.vLastMeters\nAS\nSELECT MeterID, Reading AS Val\nFROM dbo.Meters\nWHERE Reading > 0;',
      hint: 'Прежний текст: SELECT OBJECT_DEFINITION(OBJECT_ID(\'dbo.vLastMeters\')). Новое имя столбца, старое — через AS.',
      probe: [{ sql: 'SELECT MeterID, Val FROM dbo.vLastMeters;', msg: 'Программы ждут прежние столбцы MeterID и Val' }, { sql: 'SELECT MeterID, Reading FROM dbo.Meters;', msg: 'Таблица должна остаться с новым именем столбца' }],
      wrong: ["EXEC sp_rename 'dbo.Meters.Reading', 'Val', 'COLUMN';", 'CREATE OR ALTER VIEW dbo.vLastMeters AS SELECT MeterID, Reading FROM dbo.Meters WHERE Reading > 0;', 'CREATE OR ALTER VIEW dbo.vLastMeters AS SELECT MeterID, Reading AS Val FROM dbo.Meters;'],
      alsoOk: ['ALTER VIEW dbo.vLastMeters (MeterID, Val) AS SELECT MeterID, Reading FROM dbo.Meters WHERE Reading > 0;'],
      explain: '<p><code>sp_rename</code> не проверяет, кто пользуется столбцом, и представления ломаются молча. Привязка <code>SCHEMABINDING</code> не дала бы его переименовать.</p>' },
    { id: 't20-6', level: 4, title: 'Подменить таблицу целиком', tags: ['ALTER SCHEMA', 'TRANSFER'], write: true,
      text: '<p>Новый прайс загрузили и проверили в <code>staging.Prices</code>. Рабочая таблица — <code>dbo.Prices</code>. Подмените её целиком, ничего не копируя построчно: старая таблица должна оказаться в схеме <code>archive</code>, новая — в <code>dbo</code>. Схемы <code>staging</code> и <code>archive</code> уже есть.</p>',
      setup: "CREATE SCHEMA staging;\nGO\nCREATE SCHEMA archive;\nGO\nCREATE TABLE dbo.Prices (ServiceCode varchar(10) PRIMARY KEY, Price decimal(10,2) NOT NULL);\nCREATE TABLE staging.Prices (ServiceCode varchar(10) PRIMARY KEY, Price decimal(10,2) NOT NULL);\nINSERT INTO dbo.Prices VALUES ('SMS', 30), ('CARD', 200);\nINSERT INTO staging.Prices VALUES ('SMS', 35), ('CARD', 250), ('SWIFT', 900);",
      solution: 'ALTER SCHEMA archive TRANSFER dbo.Prices;\nALTER SCHEMA dbo TRANSFER staging.Prices;',
      hint: 'Сначала освободите место: старую таблицу — в archive. Потом новую — в dbo.',
      probe: [
        { sql: 'SELECT ServiceCode, Price FROM dbo.Prices;', msg: 'В dbo должен быть новый прайс' },
        { sql: 'SELECT ServiceCode, Price FROM archive.Prices;', msg: 'Старый прайс должен сохраниться в archive' },
        { sql: "SELECT TABLE_SCHEMA FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'Prices';", msg: 'В staging таблицы остаться не должно' }
      ],
      wrong: ['ALTER SCHEMA archive TRANSFER dbo.Prices;', 'DROP TABLE dbo.Prices; ALTER SCHEMA dbo TRANSFER staging.Prices;'],
      alsoOk: ['BEGIN TRANSACTION;\nALTER SCHEMA archive TRANSFER dbo.Prices;\nALTER SCHEMA dbo TRANSFER staging.Prices;\nCOMMIT;'],
      explain: '<p>Перенос между схемами меняет только запись о таблице и занимает мгновение, сколько бы в ней ни было строк. На работе обе команды берут в одну транзакцию: тогда никто не застанет момент, когда <code>dbo.Prices</code> нет совсем. Права, выданные на саму таблицу, при переносе пропадают — удобнее выдавать их на схему.</p>' },
    { id: 't20-7', level: 5, title: 'Разделить таблицу и ничего не сломать', tags: ['VIEW', 'нормализация'], write: true,
      text: `<p>В таблице <code>dbo.Couriers</code> (<code>CourierID</code>, <code>FullName</code>, <code>Phone</code>, <code>City</code>) телефон хотят хранить отдельно. Программа менять запросы не будет: она выполняет <code>SELECT CourierID, FullName, Phone, City FROM dbo.Couriers</code>. Сделайте так:</p><ol><li>таблица <code>dbo.CourierPhones</code>: <code>CourierID int</code> — первичный ключ, <code>Phone varchar(20)</code> — обязательный. В ней телефоны тех, у кого они есть;</li><li>прежняя таблица называется <code>dbo.CourierList</code> и остаётся без столбца <code>Phone</code>;</li><li>представление <code>dbo.Couriers</code> собирает всё обратно: все курьеры, без телефона — <code>NULL</code>.</li></ol>`,
      setup: "CREATE TABLE dbo.Couriers (CourierID int PRIMARY KEY, FullName nvarchar(100) NOT NULL, Phone varchar(20) NULL, City nvarchar(50) NOT NULL);\nINSERT INTO dbo.Couriers VALUES (1, N'Асанов Т.', '0555 11-11-11', N'Бишкек'), (2, N'Ким Р.', NULL, N'Бишкек'), (3, N'Орозова Ж.', '0700 33-33-33', N'Ош');",
      solution: "CREATE TABLE dbo.CourierPhones (\n    CourierID int         NOT NULL PRIMARY KEY,\n    Phone     varchar(20) NOT NULL\n);\n\nINSERT INTO dbo.CourierPhones (CourierID, Phone)\nSELECT CourierID, Phone FROM dbo.Couriers WHERE Phone IS NOT NULL;\n\nALTER TABLE dbo.Couriers DROP COLUMN Phone;\n\nEXEC sp_rename 'dbo.Couriers', 'CourierList';\nGO\n\nCREATE VIEW dbo.Couriers\nAS\nSELECT l.CourierID, l.FullName, p.Phone, l.City\nFROM dbo.CourierList l\nLEFT JOIN dbo.CourierPhones p ON p.CourierID = l.CourierID;",
      hint: 'Порядок: новая таблица, перенос телефонов, DROP COLUMN, sp_rename, GO, представление с LEFT JOIN.',
      probe: [
        { sql: 'SELECT CourierID, FullName, Phone, City FROM dbo.Couriers;', msg: 'Запрос программы должен давать тот же результат' },
        { sql: 'SELECT CourierID, Phone FROM dbo.CourierPhones;', msg: 'В CourierPhones — только заполненные телефоны' },
        { sql: 'SELECT * FROM dbo.CourierList;', msg: 'В CourierList не должно быть столбца Phone' },
        { sql: "INSERT INTO dbo.CourierPhones (CourierID, Phone) VALUES (1, '0');", msg: 'У курьера один телефон: CourierID — первичный ключ' },
        { sql: "UPDATE dbo.CourierPhones SET Phone = '0700 44-44-44' WHERE CourierID = 3; SELECT Phone FROM dbo.Couriers WHERE CourierID = 3;", msg: 'Новый телефон должен быть виден программе' }
      ],
      wrong: ["CREATE TABLE dbo.CourierPhones (CourierID int NOT NULL PRIMARY KEY, Phone varchar(20) NOT NULL); INSERT INTO dbo.CourierPhones SELECT CourierID, Phone FROM dbo.Couriers WHERE Phone IS NOT NULL; ALTER TABLE dbo.Couriers DROP COLUMN Phone; EXEC sp_rename 'dbo.Couriers', 'CourierList';\nGO\nCREATE VIEW dbo.Couriers AS SELECT l.CourierID, l.FullName, p.Phone, l.City FROM dbo.CourierList l JOIN dbo.CourierPhones p ON p.CourierID = l.CourierID;"],
      alsoOk: ["SELECT CourierID, FullName, City INTO dbo.CourierList FROM dbo.Couriers; CREATE TABLE dbo.CourierPhones (CourierID int PRIMARY KEY, Phone varchar(20) NOT NULL); INSERT INTO dbo.CourierPhones SELECT CourierID, Phone FROM dbo.Couriers WHERE Phone IS NOT NULL; DROP TABLE dbo.Couriers;\nGO\nCREATE VIEW Couriers AS SELECT CourierID, FullName, (SELECT Phone FROM CourierPhones p WHERE p.CourierID = l.CourierID) AS Phone, City FROM CourierList l;"],
      explain: '<p>Это обычный способ менять устройство базы, не останавливая программы: таблицы переделали, а под старым именем осталось представление. Когда все программы перейдут на новые таблицы, его удаляют.</p>' }
  ],

  exam: [
    { id: 'ex-m20-1', pts: 2, title: 'Окно для филиала', write: true,
      text: `<p>Создайте для филиала 4 представление <code>dbo.vBranch4Clients</code> со столбцами <code>ClientID</code>, <code>LastName</code>, <code>Phone</code>, <code>BranchID</code> — только клиенты с <code>BranchID = 4</code>. Через него сотрудник может менять телефон, но не может передать клиента в другой филиал.</p>`,
      solution: `CREATE VIEW dbo.vBranch4Clients
AS
SELECT ClientID, LastName, Phone, BranchID
FROM dbo.Clients
WHERE BranchID = 4
WITH CHECK OPTION;`,
      probe: [
        { sql: 'SELECT ClientID, LastName, Phone, BranchID FROM dbo.vBranch4Clients;', msg: 'Только клиенты филиала 4' },
        { sql: "UPDATE dbo.vBranch4Clients SET Phone = '+996555123123' WHERE ClientID = 2; SELECT ClientID, Phone FROM dbo.Clients WHERE ClientID = 2;", msg: 'Телефон через представление меняться должен' },
        { sql: 'UPDATE dbo.vBranch4Clients SET BranchID = 1 WHERE ClientID = 2;', msg: 'Передать клиента в другой филиал через представление должно быть нельзя' }
      ],
      explain: '<p><code>WITH CHECK OPTION</code> сверяет изменённую строку с условием <code>WHERE</code>: если она выпадает из представления, команда отклоняется с ошибкой 550. Без этой строки клиент спокойно уехал бы в другой филиал.</p>',
      wrong: ['CREATE VIEW dbo.vBranch4Clients AS SELECT ClientID, LastName, Phone, BranchID FROM dbo.Clients WHERE BranchID = 4;', 'CREATE VIEW dbo.vBranch4Clients AS SELECT ClientID, LastName, Phone, BranchID FROM dbo.Clients WITH CHECK OPTION;'],
      alsoOk: ['CREATE OR ALTER VIEW vBranch4Clients (ClientID, LastName, Phone, BranchID) AS SELECT ClientID, LastName, Phone, BranchID FROM Clients WHERE BranchID IN (4) WITH CHECK OPTION;'] },
    { id: 'ex-m20-2', pts: 2, title: 'Продукты вместе с непроданными', write: true,
      text: `<p>В справочник добавили продукт, по которому кредитов ещё нет. Создайте представление <code>dbo.vProductStats</code>: <code>ProductName</code>, число кредитов <code>Loans</code> и сумма <code>Total</code>. Новый продукт должен быть в списке с <b>нулями</b> в обоих столбцах.</p>`,
      setup: "INSERT INTO LoanProducts (ProductID, ProductName, MinRate, MaxRate, MaxTermMonths) VALUES (7, N'Рассрочка', 0, 5, 12);",
      solution: `CREATE VIEW dbo.vProductStats
AS
SELECT p.ProductName,
       COUNT(l.LoanID) AS Loans,
       ISNULL(SUM(l.Amount), 0) AS Total
FROM dbo.LoanProducts p
LEFT JOIN dbo.Loans l ON l.ProductID = p.ProductID
GROUP BY p.ProductName;`,
      probe: [{ sql: 'SELECT ProductName, Loans, Total FROM dbo.vProductStats;', msg: 'Все продукты, у «Рассрочки» — нули' }],
      explain: '<p>Три места, где теряется ноль: <code>JOIN</code> вместо <code>LEFT JOIN</code> выбросит продукт, <code>COUNT(*)</code> насчитает ему один кредит, а <code>SUM</code> без <code>ISNULL</code> вернёт <code>NULL</code>.</p>',
      wrong: ['CREATE VIEW dbo.vProductStats AS SELECT p.ProductName, COUNT(*) AS Loans, ISNULL(SUM(l.Amount), 0) AS Total FROM dbo.LoanProducts p LEFT JOIN dbo.Loans l ON l.ProductID = p.ProductID GROUP BY p.ProductName;', 'CREATE VIEW dbo.vProductStats AS SELECT p.ProductName, COUNT(l.LoanID) AS Loans, SUM(l.Amount) AS Total FROM dbo.LoanProducts p LEFT JOIN dbo.Loans l ON l.ProductID = p.ProductID GROUP BY p.ProductName;'],
      alsoOk: ['CREATE VIEW vProductStats AS SELECT ProductName, (SELECT COUNT(*) FROM Loans l WHERE l.ProductID = p.ProductID) AS Loans, COALESCE((SELECT SUM(Amount) FROM Loans l WHERE l.ProductID = p.ProductID), 0) AS Total FROM LoanProducts p;'] },
    { id: 'ex-m20-3', pts: 2, title: 'Кадры — в свою схему', write: true,
      text: '<p>Таблицу <code>dbo.Vacations</code> нужно перенести в новую схему <code>hr</code>. Старые программы обращаются к ней как к <code>dbo.Vacations</code> и должны продолжать работать. Создайте схему, перенесите таблицу и оставьте на старом месте <b>синоним</b>.</p>',
      setup: "CREATE TABLE dbo.Vacations (EmployeeID int NOT NULL, StartDate date NOT NULL, Days int NOT NULL, PRIMARY KEY (EmployeeID, StartDate));\nINSERT INTO dbo.Vacations VALUES (5, '20260706', 14), (7, '20260803', 28);",
      solution: `CREATE SCHEMA hr;
GO

ALTER SCHEMA hr TRANSFER dbo.Vacations;

CREATE SYNONYM dbo.Vacations FOR hr.Vacations;`,
      probe: [
        { sql: 'SELECT EmployeeID, StartDate, Days FROM hr.Vacations;', msg: 'Таблица должна лежать в схеме hr' },
        { sql: "INSERT INTO dbo.Vacations VALUES (9, '20260901', 7); SELECT EmployeeID, StartDate, Days FROM hr.Vacations;", msg: 'Запись по старому имени должна попадать в ту же таблицу' },
        { sql: "SELECT SCHEMA_NAME(schema_id) AS SchemaName, name, type_desc FROM sys.objects WHERE name = 'Vacations';", msg: 'Одна таблица в hr и один синоним в dbo' }
      ],
      explain: '<p>Перенос не копирует строки: меняется только адрес таблицы. Синоним занимает освободившееся имя и направляет запросы, в том числе <code>INSERT</code>, в <code>hr.Vacations</code>. Копия через <code>SELECT INTO</code> разошлась бы с оригиналом при первой же записи.</p>',
      wrong: ['CREATE SCHEMA hr;\nGO\nALTER SCHEMA hr TRANSFER dbo.Vacations;', 'CREATE SCHEMA hr;\nGO\nSELECT * INTO hr.Vacations FROM dbo.Vacations;'],
      alsoOk: ['CREATE SCHEMA hr;\nGO\nALTER SCHEMA hr TRANSFER OBJECT::dbo.Vacations;\nCREATE SYNONYM Vacations FOR hr.Vacations;'] },
    { id: 'ex-m20-4', pts: 2, title: 'Премии по списку',
      text: '<p>Прислали список: сотруднику 5 — премия 10 000, сотруднику 7 — 15 000, сотруднику 12 — 8 000. Положите его в <b>табличную переменную</b> и выведите по каждому филиалу, где есть такие сотрудники: <code>BranchName</code>, число премий <code>Cnt</code> и их сумму <code>Bonus</code>.</p>',
      solution: `DECLARE @Bonus TABLE (EmployeeID int PRIMARY KEY, Bonus decimal(15,2) NOT NULL);

INSERT INTO @Bonus (EmployeeID, Bonus) VALUES (5, 10000), (7, 15000), (12, 8000);

SELECT b.BranchName, COUNT(*) AS Cnt, SUM(x.Bonus) AS Bonus
FROM @Bonus x
JOIN Employees e ON e.EmployeeID = x.EmployeeID
JOIN Branches b  ON b.BranchID = e.BranchID
GROUP BY b.BranchName;`,
      check: { names: true, require: [['DECLARE\\s+@\\w+\\s+(AS\\s+)?TABLE', 'Положите список в табличную переменную: DECLARE @имя TABLE (…).']] },
      explain: '<p>Для короткого списка табличная переменная удобнее временной таблицы: её не нужно удалять, и она не остаётся после скрипта. Главное — не ставить <code>GO</code> между <code>DECLARE</code> и запросом.</p>',
      wrong: ['DECLARE @Bonus TABLE (EmployeeID int PRIMARY KEY, Bonus decimal(15,2) NOT NULL); INSERT INTO @Bonus VALUES (5, 10000), (7, 15000), (12, 8000); SELECT b.BranchName, COUNT(*) AS Cnt, SUM(x.Bonus) AS Bonus FROM Branches b LEFT JOIN Employees e ON e.BranchID = b.BranchID LEFT JOIN @Bonus x ON x.EmployeeID = e.EmployeeID GROUP BY b.BranchName;'],
      alsoOk: ['DECLARE @t TABLE (ID int, S int); INSERT INTO @t VALUES (5, 10000); INSERT INTO @t VALUES (7, 15000); INSERT INTO @t VALUES (12, 8000); SELECT BranchName, COUNT(t.ID) AS Cnt, SUM(t.S) AS Bonus FROM Branches b JOIN Employees e ON e.BranchID = b.BranchID JOIN @t t ON t.ID = e.EmployeeID GROUP BY BranchName;'] }
  ]
});
