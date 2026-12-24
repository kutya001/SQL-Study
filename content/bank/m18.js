/* Модуль 18: игры, тренажёр и экзамен. Формат — docs/КОНТЕНТ.md и начало content/games.js */
(function () {
  // Проверка устройства таблицы: столбцы, типы, обязательность. Порядок столбцов не важен
  function cols(table) { return { sql: "SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH AS MaxLen, NUMERIC_PRECISION AS Prec, NUMERIC_SCALE AS Scale, IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = '" + table + "';", msg: 'Проверьте столбцы таблицы ' + table + ': имена, типы, NULL и NOT NULL' }; }

  COURSE.addBank('m18', {
    games: {
      tables: {
        m18cols: { cols: ['ColumnName', 'TypeName', 'IsNullable'], rows: [['ClientID', 'int', 'NO'], ['LastName', 'nvarchar', 'NO'], ['Phone', 'varchar', 'YES'], ['Email', 'varchar', 'YES'], ['BirthDate', 'date', 'NO'], ['MiddleName', 'nvarchar', 'YES']] }
      },
      cards: [
        ['CREATE TABLE', 'Создаёт таблицу: столбцы, типы, правила', 'Заказать бланк анкеты в типографии'],
        ['ALTER TABLE', 'Меняет устройство таблицы, не трогая строки', 'Пристроить комнату к дому, где живут'],
        ['DROP TABLE', 'Удаляет таблицу вместе с данными', 'Снести дом, а не вынести мебель'],
        ['NOT NULL', 'Пустое значение запрещено', 'Поле со звёздочкой: без него анкету не примут'],
        ['DEFAULT', 'Значение, если столбец не назвали', 'Кофе без уточнений — без сахара'],
        ['Схема', 'Папка для таблиц внутри базы', 'Отдел в офисе: у каждого свой шкаф'],
        ['decimal(18, 2)', 'Точное число: 18 цифр, 2 после точки', 'Кассовый аппарат: копейка в копейку'],
        ['nvarchar', 'Текст на любом языке', 'Тетрадь, в которой есть буквы ө, ү, ң'],
        ['Вычисляемый столбец', 'Считается по формуле из других столбцов', 'Ячейка Excel с формулой вместо числа']
      ],
      words: [['CREATE', 'Создать таблицу'], ['ALTER', 'Изменить устройство таблицы'], ['DROP', 'Удалить таблицу целиком'], ['SCHEMA', 'Папка внутри базы, например dbo'], ['DEFAULT', 'Значение, если промолчали'], ['DECIMAL', 'Точный тип для денег'], ['NVARCHAR', 'Тип для текста на любом языке'], ['FLOAT', 'Приблизительное число'], ['SPARSE', 'Столбец, где почти всегда пусто'], ['BIT', 'Тип для ответа «да» или «нет»']],
      tasks: [
        ['pairs', 'Соедините данные и подходящий тип', [['Сумма перевода', 'decimal(18, 2)'], ['Фамилия клиента', 'nvarchar(50)'], ['Дата рождения', 'date'], ['Карта активна?', 'bit'], ['Телефон', 'varchar(20)']], 'Телефон — текст: у числа пропадёт ноль впереди.'],
        ['sort', 'Число или текст?', [['Числовой тип', ['остаток на счёте', 'срок кредита в месяцах', 'курс доллара']], ['Текстовый тип', ['ИНН', 'номер счёта', 'почтовый индекс']]], 'Если с этим не считают — это текст, даже когда внутри одни цифры.'],
        ['sort', 'Что сделает команда?', [['Уберёт строки, таблица останется', ['DELETE FROM Atms', 'TRUNCATE TABLE Atms']], ['Уберёт саму таблицу', ['DROP TABLE Atms', 'DROP TABLE IF EXISTS Atms']]], 'DROP — про таблицу, DELETE и TRUNCATE — про строки.'],
        ['build', 'Соберите команду: добавить клиентам ник в Telegram', 'ALTER TABLE | Clients | ADD | Telegram | varchar(50) | NULL', ['COLUMN', 'INSERT'], 'В ADD слова COLUMN нет.'],
        ['build', 'Соберите команду: расширить адрес филиала', 'ALTER TABLE | Branches | ALTER COLUMN | Address | nvarchar(300) | NOT NULL', ['ADD', 'UPDATE'], 'NOT NULL повторяют, иначе столбец станет необязательным.'],
        ['gap', 'Таблица с автонумерацией и ключом', 'CREATE {TABLE} Notes (NoteID int {IDENTITY}(1,1) NOT NULL {PRIMARY KEY}, Body nvarchar(200) NOT NULL)', ['SCHEMA', 'DEFAULT', 'UNIQUE'], 'IDENTITY раздаёт номера, PRIMARY KEY следит, чтобы они не повторялись.'],
        ['gap', 'Отметка «проверено», у всех пока ноль', 'ALTER TABLE Clients {ADD} IsChecked bit {NOT NULL} {DEFAULT} 0', ['ADD COLUMN', 'SET', 'NULL'], 'Обязательному столбцу в таблице со строками нужен DEFAULT.'],
        ['res', "SELECT CAST(12.345 AS decimal(5, 2))", ['12.34', '12.345', '12'], 'Две цифры после точки, третья округляется.'],
        ['res', "SELECT DATALENGTH(N'Ош')", ['2', '3', '8'], 'DATALENGTH считает байты. В тексте с N каждая буква занимает два.'],
        ['res', "SELECT CAST('0555' AS int)", ['0555', '05', 'Ошибка'], 'У числа нет нулей впереди. Поэтому телефон хранят текстом.'],
        ['bug', 'В какой строке ошибка?', ['CREATE TABLE Safes (', '    SafeID int NOT NULL PRIMARY KEY,', '    BranchID int NOT NULL', '    ClientID int NULL', ');'], 2, 'После описания столбца не хватает запятой.'],
        ['bug', 'Таблица денег. Какая строка подведёт бухгалтера?', ['CREATE TABLE Payments (', '    PaymentID int NOT NULL PRIMARY KEY,', '    PaidOn date NOT NULL,', '    Amount float NOT NULL', ');'], 3, 'float хранит число приблизительно. Для денег — decimal(18, 2).'],
        ['rows', 'Какие поля формы обязательны?', 'm18cols', "IsNullable = 'NO'", 'NO — пустое значение запрещено.'],
        ['order', 'Как сделать столбец обязательным, если в нём есть пустые значения?', ['Найти строки, где NULL', 'Заполнить их через UPDATE', 'ALTER COLUMN … NOT NULL', 'Проверить, что пустое больше не принимается'], 'Сначала убирают пустоту, потом запрещают новую.'],
        ['tf', 'Если задать столбцу `DEFAULT`, старые строки с `NULL` заполнятся сами', false, 'DEFAULT работает только для новых строк. Старые меняют через UPDATE.'],
        ['q', 'Что означает `varchar` без длины в `CREATE TABLE`?', ['Одна буква: varchar(1)', 'Любая длина', '30 букв', 'Ошибка'], 'Длину указывайте всегда.']
      ]
    },
    trainer: [
      { id: 't18-1', level: 1, title: 'Справочник валют', tags: ['CREATE TABLE'], write: true,
        text: '<p>Создайте таблицу <code>Currencies</code>: <code>Code</code> — <code>char(3)</code>, первичный ключ; <code>Title</code> — <code>nvarchar(50)</code>, обязательный. Добавьте в неё две строки: <b>KGS</b> — <b>Кыргызский сом</b>, <b>USD</b> — <b>Доллар США</b>.</p>',
        solution: "CREATE TABLE Currencies (\n    Code  char(3)      NOT NULL PRIMARY KEY,\n    Title nvarchar(50) NOT NULL\n);\n\nINSERT INTO Currencies (Code, Title)\nVALUES ('KGS', N'Кыргызский сом'), ('USD', N'Доллар США');",
        probe: [cols('Currencies'), 'SELECT Code, Title FROM Currencies;', { sql: "INSERT INTO Currencies (Code, Title) VALUES ('KGS', N'Сом');", msg: 'Code — первичный ключ: второй KGS должен быть запрещён.' }],
        hint: 'Сначала CREATE TABLE, потом INSERT.',
        wrong: ["CREATE TABLE Currencies (Code char(3) NOT NULL, Title nvarchar(50) NOT NULL); INSERT INTO Currencies (Code, Title) VALUES ('KGS', N'Кыргызский сом'), ('USD', N'Доллар США');", "CREATE TABLE Currencies (Code char(3) PRIMARY KEY, Title nvarchar(50)); INSERT INTO Currencies (Code, Title) VALUES ('KGS', N'Кыргызский сом'), ('USD', N'Доллар США');"],
        alsoOk: ["CREATE TABLE Currencies (Title nvarchar(50) NOT NULL, Code char(3) PRIMARY KEY); INSERT INTO Currencies VALUES (N'Доллар США', 'USD'); INSERT INTO Currencies VALUES (N'Кыргызский сом', 'KGS');"] },
      { id: 't18-2', level: 1, title: 'Удалить, если есть', tags: ['DROP TABLE'], write: true,
        setup: 'CREATE TABLE Report_2025 (ID int);\nCREATE TABLE Report_2026 (ID int);',
        text: '<p>Нужен скрипт уборки, который не падает: на одних серверах старые отчёты есть, на других их уже удалили. Уберите таблицы <code>Report_2024</code> и <code>Report_2025</code>. Первой в этой базе может не оказаться — ошибки быть не должно. <code>Report_2026</code> оставьте.</p>',
        solution: 'DROP TABLE IF EXISTS Report_2024;\nDROP TABLE IF EXISTS Report_2025;',
        probe: ["SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME LIKE 'Report%';"],
        hint: 'Как сказать серверу «если такая есть»?',
        wrong: ['DROP TABLE Report_2024; DROP TABLE Report_2025;', 'DROP TABLE IF EXISTS Report_2024; DROP TABLE IF EXISTS Report_2025; DROP TABLE IF EXISTS Report_2026;'],
        alsoOk: ['DROP TABLE IF EXISTS Report_2024, Report_2025;', "IF OBJECT_ID('Report_2024', 'U') IS NOT NULL DROP TABLE Report_2024; IF OBJECT_ID('Report_2025', 'U') IS NOT NULL DROP TABLE Report_2025;"] },
      { id: 't18-3', level: 2, title: 'Новое имя столбца', tags: ['sp_rename'], write: true,
        text: '<p>В <code>LoanProducts</code> столбец <code>MaxTermMonths</code> решили назвать короче — <code>MaxMonths</code>. Запросов, которые им пользуются, пока нет. Переименуйте столбец.</p>',
        solution: "EXEC sp_rename 'LoanProducts.MaxTermMonths', 'MaxMonths', 'COLUMN';",
        probe: ['SELECT ProductID, MaxMonths FROM LoanProducts;', cols('LoanProducts')],
        hint: 'Старое имя — вместе с таблицей, новое — отдельно, третьим параметром — что именно переименовываем.',
        wrong: ["EXEC sp_rename 'LoanProducts.MaxTermMonths', 'LoanProducts.MaxMonths', 'COLUMN';", 'ALTER TABLE LoanProducts ADD MaxMonths int NULL;'],
        alsoOk: ['ALTER TABLE LoanProducts ADD MaxMonths int NULL;\nGO\nUPDATE LoanProducts SET MaxMonths = MaxTermMonths; ALTER TABLE LoanProducts ALTER COLUMN MaxMonths int NOT NULL; ALTER TABLE LoanProducts DROP COLUMN MaxTermMonths;'] },
      { id: 't18-4', level: 3, title: 'Сколько букв помещается', tags: ['sys.columns', 'sys.types'],
        text: '<p>Дизайнер рисует форму и спрашивает, какой длины бывают тексты. Для столбцов типа <code>nvarchar</code> таблиц <code>Clients</code> и <code>Employees</code> выведите <code>TableName</code>, <code>ColumnName</code> и <code>Chars</code> — наибольшее число <b>символов</b>. Возьмите данные из <code>sys.tables</code>, <code>sys.columns</code> и <code>sys.types</code> и помните, что <code>max_length</code> там в байтах. Сортировка: по таблице, затем по <code>column_id</code>.</p>',
        solution: "SELECT tb.name AS TableName, c.name AS ColumnName, c.max_length / 2 AS Chars\nFROM sys.tables tb\nJOIN sys.columns c ON c.object_id = tb.object_id\nJOIN sys.types t ON t.user_type_id = c.user_type_id\nWHERE tb.name IN ('Clients', 'Employees')\n  AND t.name = 'nvarchar'\nORDER BY tb.name, c.column_id;",
        check: { names: true, ordered: true },
        hint: 'Одна буква nvarchar — два байта.',
        wrong: ["SELECT tb.name AS TableName, c.name AS ColumnName, c.max_length AS Chars FROM sys.tables tb JOIN sys.columns c ON c.object_id = tb.object_id JOIN sys.types t ON t.user_type_id = c.user_type_id WHERE tb.name IN ('Clients', 'Employees') AND t.name = 'nvarchar' ORDER BY tb.name, c.column_id;", "SELECT tb.name AS TableName, c.name AS ColumnName, c.max_length / 2 AS Chars FROM sys.tables tb JOIN sys.columns c ON c.object_id = tb.object_id JOIN sys.types t ON t.user_type_id = c.user_type_id WHERE tb.name IN ('Clients', 'Employees') AND t.name LIKE '%varchar' ORDER BY tb.name, c.column_id;"],
        alsoOk: ["SELECT TABLE_NAME AS TableName, COLUMN_NAME AS ColumnName, CHARACTER_MAXIMUM_LENGTH AS Chars FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME IN ('Clients', 'Employees') AND DATA_TYPE = 'nvarchar' ORDER BY TABLE_NAME, ORDINAL_POSITION;"] },
      { id: 't18-5', level: 3, title: 'Кредит помнит филиал', tags: ['ALTER TABLE', 'UPDATE', 'JOIN'], write: true,
        text: '<p>В отчётах по кредитам постоянно нужен филиал, а узнать его можно только через сотрудника. Добавьте в <code>Loans</code> столбец <code>BranchID</code> типа <code>int</code>, заполните его филиалом того сотрудника, который выдал кредит (<code>Loans.EmployeeID</code> → <code>Employees.BranchID</code>), и сделайте столбец <b>обязательным</b>.</p>',
        solution: 'ALTER TABLE Loans ADD BranchID int NULL;\nGO\n\nUPDATE l\nSET BranchID = e.BranchID\nFROM Loans l\nJOIN Employees e ON e.EmployeeID = l.EmployeeID;\n\nALTER TABLE Loans ALTER COLUMN BranchID int NOT NULL;',
        probe: ['SELECT LoanID, BranchID FROM Loans;', cols('Loans')],
        hint: 'Три шага: добавить с NULL, заполнить через UPDATE с JOIN, запретить NULL.',
        wrong: ['ALTER TABLE Loans ADD BranchID int NULL;\nGO\nUPDATE l SET BranchID = e.BranchID FROM Loans l JOIN Employees e ON e.EmployeeID = l.EmployeeID;', 'ALTER TABLE Loans ADD BranchID int NOT NULL DEFAULT 1;'],
        alsoOk: ['ALTER TABLE Loans ADD BranchID int NOT NULL DEFAULT 0;\nGO\nUPDATE Loans SET BranchID = (SELECT e.BranchID FROM Employees e WHERE e.EmployeeID = Loans.EmployeeID);'] },
      { id: 't18-6', level: 4, title: 'Из текста — в дату', tags: ['ALTER COLUMN', 'TRY_CONVERT'], write: true,
        setup: "CREATE TABLE Guarantees (GuaranteeID int NOT NULL PRIMARY KEY, SignedOn varchar(20) NULL);\nINSERT INTO Guarantees (GuaranteeID, SignedOn) VALUES (1, '15.03.2026'), (2, '02.04.2026'), (3, 'уточнить'), (4, NULL), (5, '30.09.2026'), (6, '31.06.2026');",
        text: '<p>В <code>Guarantees</code> (<code>GuaranteeID</code>, <code>SignedOn</code>) дата подписания хранится текстом вида <code>15.03.2026</code> (день, месяц, год). Сделайте столбец <code>SignedOn</code> типа <code>date</code>, не пересоздавая таблицу. То, что датой не является, должно стать <code>NULL</code>. Помните: 2 апреля не должно превратиться в 4 февраля.</p>',
        solution: 'UPDATE Guarantees\nSET SignedOn = CONVERT(varchar(20), TRY_CONVERT(date, SignedOn, 104), 112);\n\nALTER TABLE Guarantees ALTER COLUMN SignedOn date NULL;',
        probe: ['SELECT GuaranteeID, SignedOn FROM Guarantees;', { sql: "SELECT DATA_TYPE, IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Guarantees' AND COLUMN_NAME = 'SignedOn';", msg: 'Столбец SignedOn должен стать типа date' }],
        hint: 'Сначала приведите текст к виду, который сервер читает однозначно: 20260315 (стиль 112). Формат с точками — стиль 104. Что не прочиталось, TRY_CONVERT превратит в NULL.',
        wrong: ['ALTER TABLE Guarantees ALTER COLUMN SignedOn date NULL;', "UPDATE Guarantees SET SignedOn = NULL WHERE TRY_CONVERT(date, SignedOn, 104) IS NULL; ALTER TABLE Guarantees ALTER COLUMN SignedOn date NULL;", 'UPDATE Guarantees SET SignedOn = CONVERT(varchar(20), TRY_CONVERT(date, SignedOn, 104), 112);'],
        alsoOk: ["ALTER TABLE Guarantees ADD D date NULL;\nGO\nUPDATE Guarantees SET D = TRY_CONVERT(date, SignedOn, 104); ALTER TABLE Guarantees DROP COLUMN SignedOn; EXEC sp_rename 'Guarantees.D', 'SignedOn', 'COLUMN';"] },
      { id: 't18-7', level: 5, title: 'Переезд на новый столбец', tags: ['ALTER TABLE', 'UPDATE', 'DEFAULT'], write: true,
        setup: "CREATE TABLE Agents (AgentID int NOT NULL PRIMARY KEY, FullName nvarchar(100) NOT NULL, Tel int NULL CONSTRAINT DF_Agents_Tel DEFAULT 0);\nINSERT INTO Agents (AgentID, FullName, Tel) VALUES (1, N'Айбек Садыков', 555100200), (2, N'Ольга Ким', 700300400), (3, N'Тимур Асанов', 0), (4, N'Нургуль Токтоева', NULL);",
        text: '<p>В таблице <code>Agents</code> (<code>AgentID</code>, <code>FullName</code>, <code>Tel</code>) телефон хранили числом, и ноль впереди пропал. Переведите таблицу на текстовый столбец:</p>' +
          '<ol><li>добавьте <code>Phone</code> — <code>varchar(20)</code>, может быть пустым;</li>' +
          '<li>перенесите телефоны из <code>Tel</code>, вернув ноль впереди: <code>555100200</code> → <code>0555100200</code>. Если в <code>Tel</code> ноль или пусто, телефона нет — оставьте <code>NULL</code>;</li>' +
          '<li>удалите столбец <code>Tel</code>. На нём держится значение по умолчанию <code>DF_Agents_Tel</code>.</li></ol>',
        solution: "ALTER TABLE Agents ADD Phone varchar(20) NULL;\nGO\n\nUPDATE Agents\nSET Phone = CONCAT('0', Tel)\nWHERE Tel <> 0;\n\nALTER TABLE Agents DROP CONSTRAINT DF_Agents_Tel;\n\nALTER TABLE Agents DROP COLUMN Tel;",
        probe: [{ sql: 'SELECT AgentID, Phone, LEN(Phone) AS PhoneLen FROM Agents;', msg: 'В телефоне должно быть 10 цифр, первая — ноль' }, cols('Agents')],
        hint: 'Условие Tel <> 0 отсеет и ноль, и NULL. Перед DROP COLUMN — DROP CONSTRAINT.',
        wrong: ["ALTER TABLE Agents ADD Phone varchar(20) NULL;\nGO\nUPDATE Agents SET Phone = CONCAT('0', Tel); ALTER TABLE Agents DROP CONSTRAINT DF_Agents_Tel; ALTER TABLE Agents DROP COLUMN Tel;", "ALTER TABLE Agents ADD Phone varchar(20) NULL;\nGO\nUPDATE Agents SET Phone = CONCAT('0', Tel) WHERE Tel <> 0;", "ALTER TABLE Agents ADD Phone varchar(20) NULL;\nGO\nUPDATE Agents SET Phone = CAST(Tel AS varchar(20)) WHERE Tel <> 0; ALTER TABLE Agents DROP CONSTRAINT DF_Agents_Tel; ALTER TABLE Agents DROP COLUMN Tel;"],
        alsoOk: ["ALTER TABLE Agents DROP CONSTRAINT DF_Agents_Tel; ALTER TABLE Agents ALTER COLUMN Tel varchar(20) NULL;\nGO\nUPDATE Agents SET Tel = CASE WHEN Tel = '0' THEN NULL ELSE '0' + Tel END; EXEC sp_rename 'Agents.Tel', 'Phone', 'COLUMN';"] }
    ],
    exam: [
      { id: 'ex-m18-1', pts: 2, title: 'Блокировки карт', write: true,
        text: '<p>Создайте таблицу <code>CardBlocks</code> для учёта заблокированных карт:</p>' +
          '<ul><li><code>BlockID</code> — <code>int</code>, автонумерация с 1 по одному, первичный ключ;</li>' +
          '<li><code>CardNo</code> — <code>char(16)</code>, обязательный;</li>' +
          '<li><code>Reason</code> — <code>nvarchar(200)</code>, обязательный;</li>' +
          '<li><code>BlockedAt</code> — <code>datetime2(0)</code>, обязательный;</li>' +
          '<li><code>IsActive</code> — <code>bit</code>, обязательный, по умолчанию <b>1</b>;</li>' +
          '<li><code>UnblockedAt</code> — <code>datetime2(0)</code>, может быть пустым.</li></ul>',
        solution: 'CREATE TABLE CardBlocks (\n    BlockID     int IDENTITY(1,1) NOT NULL PRIMARY KEY,\n    CardNo      char(16)          NOT NULL,\n    Reason      nvarchar(200)     NOT NULL,\n    BlockedAt   datetime2(0)      NOT NULL,\n    IsActive    bit               NOT NULL CONSTRAINT DF_CardBlocks_IsActive DEFAULT 1,\n    UnblockedAt datetime2(0)      NULL\n);',
        probe: [cols('CardBlocks'), { sql: "INSERT INTO CardBlocks (CardNo, Reason, BlockedAt) VALUES ('4000123412341234', N'Утеря', '2026-11-02 10:00');", msg: 'Блокировка без номера и отметки IsActive должна добавляться.' }, 'SELECT BlockID, CardNo, IsActive, UnblockedAt FROM CardBlocks;', { sql: "INSERT INTO CardBlocks (CardNo, BlockedAt) VALUES ('4000123412341234', '2026-11-02 10:00');", msg: 'Без причины блокировка добавляться не должна.' }],
        explain: '<p>Номер карты — текст постоянной длины, поэтому <code>char(16)</code>. Номер блокировки раздаёт <code>IDENTITY</code>, а <code>DEFAULT 1</code> избавляет от необходимости каждый раз писать, что новая блокировка активна. Время снятия неизвестно заранее — столбец допускает <code>NULL</code>.</p>',
        wrong: ['CREATE TABLE CardBlocks (BlockID int NOT NULL PRIMARY KEY, CardNo char(16) NOT NULL, Reason nvarchar(200) NOT NULL, BlockedAt datetime2(0) NOT NULL, IsActive bit NOT NULL DEFAULT 1, UnblockedAt datetime2(0) NULL);', 'CREATE TABLE CardBlocks (BlockID int IDENTITY(1,1) PRIMARY KEY, CardNo char(16), Reason nvarchar(200), BlockedAt datetime2(0), IsActive bit DEFAULT 1, UnblockedAt datetime2(0));', 'CREATE TABLE CardBlocks (BlockID int IDENTITY(1,1) PRIMARY KEY, CardNo bigint NOT NULL, Reason nvarchar(200) NOT NULL, BlockedAt datetime2(0) NOT NULL, IsActive bit NOT NULL DEFAULT 1, UnblockedAt datetime2(0) NULL);'],
        alsoOk: ['CREATE TABLE CardBlocks (BlockID int IDENTITY PRIMARY KEY, IsActive bit NOT NULL DEFAULT (1), CardNo char(16) NOT NULL, Reason nvarchar(200) NOT NULL, BlockedAt datetime2(0) NOT NULL, UnblockedAt datetime2(0));'] },
      { id: 'ex-m18-2', pts: 2, title: 'Доработка таблицы сотрудников', write: true,
        text: '<p>Кадры просят две правки в <code>Employees</code>:</p>' +
          '<ol><li>столбец <code>FullName</code> расширить до <code>nvarchar(200)</code> — он остаётся <b>обязательным</b>;</li>' +
          '<li>добавить столбец <code>IsRemote</code> (работает удалённо) — <code>bit</code>, обязательный, у всех нынешних сотрудников и по умолчанию <b>0</b>.</li></ol>',
        solution: 'ALTER TABLE Employees ALTER COLUMN FullName nvarchar(200) NOT NULL;\n\nALTER TABLE Employees ADD IsRemote bit NOT NULL\n    CONSTRAINT DF_Employees_IsRemote DEFAULT 0;',
        probe: [cols('Employees'), 'SELECT EmployeeID, FullName, IsRemote FROM Employees;', { sql: "INSERT INTO Employees (EmployeeID, FullName, Position, BranchID, ManagerID, HireDate, Salary) VALUES (32, N'Проверка', N'Кассир', 1, 2, '20261102', 50000);", msg: 'Новый сотрудник без указания IsRemote должен добавляться.' }],
        explain: '<p><code>ALTER COLUMN</code> описывает столбец заново, поэтому <code>NOT NULL</code> повторяют: без него столбец молча станет необязательным. Новому обязательному столбцу в таблице со строками нужен <code>DEFAULT</code> — иначе ошибка 4901.</p>',
        wrong: ['ALTER TABLE Employees ALTER COLUMN FullName nvarchar(200); ALTER TABLE Employees ADD IsRemote bit NOT NULL DEFAULT 0;', 'ALTER TABLE Employees ALTER COLUMN FullName nvarchar(200) NOT NULL; ALTER TABLE Employees ADD IsRemote bit NULL DEFAULT 0;', 'ALTER TABLE Employees ALTER COLUMN FullName nvarchar(200) NOT NULL; ALTER TABLE Employees ADD IsRemote bit NOT NULL;'],
        alsoOk: ['ALTER TABLE Employees ADD IsRemote bit NOT NULL DEFAULT 0 WITH VALUES; ALTER TABLE dbo.Employees ALTER COLUMN FullName nvarchar(200) NOT NULL;'] },
      { id: 'ex-m18-3', pts: 2, title: 'Аренда, которая считает себя сама', write: true,
        text: '<p>Создайте таблицу <code>Rents</code>: <code>RentID</code> — <code>int</code>, первичный ключ; <code>AreaSqm</code> — <code>decimal(8, 2)</code>, обязательный (площадь); <code>PricePerSqm</code> — <code>decimal(10, 2)</code>, обязательный (цена за метр); <code>MonthCost</code> — <b>вычисляемый</b> столбец: площадь, умноженная на цену, приведённая к <code>decimal(18, 2)</code>. Добавьте строку: номер 1, площадь 45.5, цена 1200.</p>',
        solution: 'CREATE TABLE Rents (\n    RentID      int            NOT NULL PRIMARY KEY,\n    AreaSqm     decimal(8, 2)  NOT NULL,\n    PricePerSqm decimal(10, 2) NOT NULL,\n    MonthCost AS CAST(AreaSqm * PricePerSqm AS decimal(18, 2))\n);\n\nINSERT INTO Rents (RentID, AreaSqm, PricePerSqm)\nVALUES (1, 45.5, 1200);',
        probe: ['SELECT RentID, AreaSqm, PricePerSqm, MonthCost FROM Rents;', { sql: 'UPDATE Rents SET PricePerSqm = 1500 WHERE RentID = 1;', msg: 'Цена аренды должна меняться.' }, { sql: 'SELECT RentID, MonthCost FROM Rents;', msg: 'После изменения цены MonthCost должна пересчитаться сама.' }, { sql: "SELECT COLUMN_NAME, DATA_TYPE, NUMERIC_PRECISION AS Prec, NUMERIC_SCALE AS Scale FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Rents';", msg: 'Проверьте имена и типы столбцов Rents' }],
        explain: '<p>После имени вычисляемого столбца пишут <code>AS</code> и формулу, тип получается из неё. Обычный столбец пришлось бы пересчитывать при каждой правке цены — и однажды это забудут. В <code>INSERT</code> такой столбец не называют.</p>',
        wrong: ['CREATE TABLE Rents (RentID int NOT NULL PRIMARY KEY, AreaSqm decimal(8, 2) NOT NULL, PricePerSqm decimal(10, 2) NOT NULL, MonthCost decimal(18, 2) NULL); INSERT INTO Rents (RentID, AreaSqm, PricePerSqm, MonthCost) VALUES (1, 45.5, 1200, 54600);', 'CREATE TABLE Rents (RentID int NOT NULL PRIMARY KEY, AreaSqm decimal(8, 2) NOT NULL, PricePerSqm decimal(10, 2) NOT NULL, MonthCost AS AreaSqm + PricePerSqm); INSERT INTO Rents (RentID, AreaSqm, PricePerSqm) VALUES (1, 45.5, 1200);'],
        alsoOk: ['CREATE TABLE Rents (RentID int PRIMARY KEY, AreaSqm decimal(8, 2) NOT NULL, PricePerSqm decimal(10, 2) NOT NULL, MonthCost AS CONVERT(decimal(18, 2), PricePerSqm * AreaSqm) PERSISTED); INSERT INTO Rents (RentID, AreaSqm, PricePerSqm) VALUES (1, 45.50, 1200.00);'] },
      { id: 'ex-m18-4', pts: 2, title: 'Навести порядок в анкетах', write: true,
        setup: "CREATE TABLE Surveys (SurveyID int NOT NULL PRIMARY KEY, City nvarchar(50) NULL, Score int NOT NULL, Fax varchar(20) NULL CONSTRAINT DF_Surveys_Fax DEFAULT 'нет');\nINSERT INTO Surveys (SurveyID, City, Score) VALUES (1, N'Ош', 5), (2, NULL, 4), (3, N'Нарын', 3), (4, NULL, 5);",
        text: '<p>В таблице <code>Surveys</code> (<code>SurveyID</code>, <code>City</code>, <code>Score</code>, <code>Fax</code>) две проблемы. Исправьте их, не потеряв ни одной анкеты:</p>' +
          '<ol><li>пустой город замените на <b>Не указан</b> и сделайте <code>City</code> <b>обязательным</b> (тип прежний — <code>nvarchar(50)</code>);</li>' +
          '<li>столбец <code>Fax</code> удалите. На нём держится значение по умолчанию <code>DF_Surveys_Fax</code>.</li></ol>',
        solution: "UPDATE Surveys\nSET City = N'Не указан'\nWHERE City IS NULL;\n\nALTER TABLE Surveys ALTER COLUMN City nvarchar(50) NOT NULL;\n\nALTER TABLE Surveys DROP CONSTRAINT DF_Surveys_Fax;\n\nALTER TABLE Surveys DROP COLUMN Fax;",
        probe: ['SELECT SurveyID, City, Score FROM Surveys;', cols('Surveys')],
        explain: '<p>Запретить <code>NULL</code> можно только после того, как пустых значений не осталось. А столбец не удалится, пока на нём держится ограничение: сначала <code>DROP CONSTRAINT</code>, потом <code>DROP COLUMN</code>.</p>',
        wrong: ["UPDATE Surveys SET City = N'Не указан' WHERE City IS NULL; ALTER TABLE Surveys DROP CONSTRAINT DF_Surveys_Fax; ALTER TABLE Surveys DROP COLUMN Fax;", 'DELETE FROM Surveys WHERE City IS NULL; ALTER TABLE Surveys ALTER COLUMN City nvarchar(50) NOT NULL; ALTER TABLE Surveys DROP CONSTRAINT DF_Surveys_Fax; ALTER TABLE Surveys DROP COLUMN Fax;', "UPDATE Surveys SET City = N'Не указан' WHERE City IS NULL; ALTER TABLE Surveys ALTER COLUMN City nvarchar(50) NOT NULL; ALTER TABLE Surveys DROP COLUMN Fax;"],
        alsoOk: ["ALTER TABLE Surveys DROP CONSTRAINT DF_Surveys_Fax, COLUMN Fax; UPDATE Surveys SET City = ISNULL(City, N'Не указан'); ALTER TABLE Surveys ALTER COLUMN City nvarchar(50) NOT NULL;"] }
    ]
  });
})();
