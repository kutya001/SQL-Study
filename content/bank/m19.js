/* Модуль 19: игры, тренажёр, экзамен. Формат игр — в начале content/games.js, задач — docs/КОНТЕНТ.md и docs/КОНТЕНТ.md */
COURSE.addBank('m19', {
  games: {
    tables: {
      m19apps: { cols: ['Num', 'Amount', 'Term'], rows: [[1, 50000, 12], [2, 0, 6], [3, null, 24], [4, -100, 12], [5, 300, 300], [6, 750000, 240]] }
    },
    cards: [
      ['PRIMARY KEY', 'Значение, по которому строку не спутать: без повторов и без пустот', 'Номер паспорта: двух одинаковых не бывает'],
      ['Составной ключ', 'Уникальна только пара столбцов, а не каждый из них', 'Место в кино: ряд 5 много раз, место 7 много раз, а «ряд 5, место 7» одно'],
      ['Суррогатный ключ', 'Номер от сервера, который сам по себе ничего не значит', 'Номерок в гардеробе'],
      ['UNIQUE', 'Значение не повторяется, но это не главный ключ', 'Номер телефона: чужой себе не запишешь'],
      ['FOREIGN KEY', 'Здесь может стоять только номер, который есть в другой таблице', 'Пропуск выдают лишь тому, кто есть в списке сотрудников'],
      ['ON DELETE CASCADE', 'Удалили родителя — исчезли и его строки', 'Выбросили папку вместе со всеми листами'],
      ['CHECK', 'Условие, которое должна выполнить каждая строка', 'Рост от 120 см для входа на аттракцион'],
      ['WITH NOCHECK', 'Правило действует для новых строк, старые не проверены', 'Новый охранник не спрашивает билеты у тех, кто уже в зале'],
      ['Нормализация', 'Каждый факт записан один раз и на своём месте', 'Один телефон в записной книжке, а не на десяти бумажках']
    ],
    words: [
      ['PRIMARY', 'Главный ключ: … KEY'], ['FOREIGN', 'Ссылка на другую таблицу: … KEY'], ['UNIQUE', 'Значения без повторов'], ['CHECK', 'Условие для значений столбца'], ['DEFAULT', 'Что подставить, если значение не указали'],
      ['CASCADE', 'ON DELETE … — удалить вместе с родителем'], ['REFERENCES', 'Слово перед таблицей, на которую ведёт ссылка'], ['CONSTRAINT', 'После этого слова пишут имя ограничения'], ['ORPHAN', 'Строка-сирота по-английски'], ['ACTION', 'NO … — ничего не удалять, вернуть ошибку']
    ],
    tasks: [
      ['q', 'Чем `PRIMARY KEY` отличается от `UNIQUE`?', ['Он один на таблицу и не разрешает `NULL`', 'Он работает только с числами', 'Он разрешает повторы', 'Ничем, это два имени одного правила'], '`UNIQUE` может быть несколько, и каждый пропустит одну строку с пустым значением.'],
      ['tf', 'В столбце с `UNIQUE` может быть сколько угодно строк с `NULL`', false, 'В SQL Server — только одна. Для необязательных столбцов берут уникальный индекс с условием WHERE … IS NOT NULL.'],
      ['bug', 'Таблица лимитов: у карты несколько видов лимита. В какой строке ошибка?', ['CREATE TABLE CardLimits (', '  CardID int NOT NULL PRIMARY KEY,', '  LimitType nvarchar(20) NOT NULL,', '  Amount decimal(15,2) NOT NULL);'], 1, 'Ключ только по карте разрешит один лимит на карту. Нужен составной: PRIMARY KEY (CardID, LimitType).'],
      ['build', 'Соберите команду: срок кредита — от 3 до 240 месяцев', 'ALTER TABLE Loans | ADD CONSTRAINT | CK_Loans_Term | CHECK | (TermMonths BETWEEN 3 AND 240)', ['DEFAULT', 'UNIQUE'], 'ADD CONSTRAINT, имя, вид правила, условие в скобках.'],
      ['gap', 'Счёт ссылается на клиента', 'CREATE TABLE Bonus (BonusID int {PRIMARY KEY}, ClientID int NOT NULL {REFERENCES} Clients (ClientID))', ['UNIQUE', 'CHECK', 'FROM'], 'REFERENCES называет таблицу и столбец, на которые ведёт ссылка.'],
      ['rows', 'Правило: `CHECK (Amount > 0)`. Какие строки его нарушают?', 'm19apps', 'NOT (Amount > 0)', 'У строки 3 сумма неизвестна. Ответ «неизвестно» CHECK пропускает, поэтому нарушителем она не считается.'],
      ['res', 'SELECT CASE WHEN NULL > 0 THEN \'да\' WHEN NOT (NULL > 0) THEN \'нет\' ELSE \'неизвестно\' END', ['да', 'нет', 'NULL'], 'Поэтому CHECK (Amount > 0) пропускает строку без суммы. Не нужна пустота — ставьте NOT NULL.'],
      ['pairs', 'Удаляют заявку. Соедините правило и судьбу её документов', [['NO ACTION', 'ошибка, ничего не удалено'], ['CASCADE', 'документы удалены вместе с ней'], ['SET NULL', 'документы остались без ссылки'], ['SET DEFAULT', 'ссылка ведёт на строку-заглушку']], 'Если ничего не написать, действует NO ACTION.'],
      ['sort', 'Какой это вид связи?', [['Один ко многим', ['филиал и сотрудники', 'клиент и счета']], ['Многие ко многим', ['сотрудники и курсы', 'заказы и товары', 'кредиты и поручители']]], 'Для «многие ко многим» нужна третья таблица, где строка — одна пара.'],
      ['order', 'Правило выключали на время загрузки. Как вернуть его как следует?', ['Найти строки, которые его нарушают', 'Исправить или удалить их', 'Выполнить WITH CHECK CHECK CONSTRAINT', 'Убедиться, что is_not_trusted = 0'], 'Пока в таблице есть нарушители, включение с проверкой закончится ошибкой 547.'],
      ['sort', 'Где лежит этот столбец, если данные нормализованы?', [['Таблица товаров', ['название товара', 'цена сегодня']], ['Строки заказа', ['количество', 'цена в день продажи']], ['Таблица поставщиков', ['телефон поставщика']]], 'Спросите, от чего зависит значение: от товара, от пары «заказ + товар» или от поставщика.'],
      ['q', 'Внешний ключ не создаётся: ошибка 547 в команде `ALTER TABLE`. Почему?', ['В таблице уже есть строки-сироты', 'Такой ключ уже есть', 'Типы столбцов разные', 'В таблице нет первичного ключа'], 'Сервер проверил старые строки и нашёл ссылку в никуда. Найдите их через LEFT JOIN … IS NULL.']
    ]
  },

  trainer: [
    { id: 't19-1', level: 1, title: 'Номер счёта не повторяется', tags: ['UNIQUE'], write: true,
      text: '<p>В таблице <code>Accounts</code> первичный ключ — <code>AccountID</code>, а повтор номера счёта <code>AccountNumber</code> сейчас ничто не запрещает. Запретите его.</p>',
      solution: 'ALTER TABLE Accounts\nADD CONSTRAINT UQ_Accounts_AccountNumber UNIQUE (AccountNumber);',
      hint: 'Ключ у таблицы уже есть, поэтому нужно другое правило: UNIQUE.',
      probe: [
        { sql: "BEGIN TRY UPDATE Accounts SET AccountNumber = '1280178488556591' WHERE AccountID = 1002; END TRY BEGIN CATCH END CATCH; SELECT AccountID, AccountNumber FROM Accounts WHERE AccountID <= 1003;", msg: 'Номер 1280178488556591 занят счётом 1001, отдать его счёту 1002 нельзя' },
        { sql: "UPDATE Accounts SET AccountNumber = '0000000000000001' WHERE AccountID = 1002; SELECT AccountNumber FROM Accounts WHERE AccountID = 1002;", msg: 'Свободный номер записывать можно' }
      ],
      wrong: ['CREATE INDEX IX_Accounts_Number ON Accounts (AccountNumber);', 'ALTER TABLE Accounts ADD CONSTRAINT UQ_A UNIQUE (AccountID, AccountNumber);'],
      alsoOk: ['CREATE UNIQUE INDEX UX_Accounts_Number ON Accounts (AccountNumber);'],
      explain: '<p>Второй первичный ключ добавить нельзя, он один. А правил <code>UNIQUE</code> может быть сколько угодно. Пара <code>(AccountID, AccountNumber)</code> не помогла бы: <code>AccountID</code> и так разный, значит, и пара всегда разная.</p>' },
    { id: 't19-2', level: 2, title: 'Паспорт связей таблицы Loans', tags: ['sys.foreign_keys'],
      text: '<p>Выведите, на какие таблицы ссылается <code>Loans</code>: имя столбца <code>ColumnName</code> и имя родительской таблицы <code>ParentTable</code>.</p>',
      solution: "SELECT COL_NAME(parent_object_id, parent_column_id) AS ColumnName,\n       OBJECT_NAME(referenced_object_id) AS ParentTable\nFROM sys.foreign_key_columns\nWHERE parent_object_id = OBJECT_ID('Loans');",
      check: { names: true },
      hint: 'Столбцы ключей — в sys.foreign_key_columns. Имена дают функции COL_NAME и OBJECT_NAME.',
      wrong: ["SELECT COL_NAME(parent_object_id, parent_column_id) AS ColumnName, OBJECT_NAME(parent_object_id) AS ParentTable FROM sys.foreign_key_columns WHERE parent_object_id = OBJECT_ID('Loans');"],
      alsoOk: ["SELECT c.name AS ColumnName, p.name AS ParentTable FROM sys.foreign_key_columns k JOIN sys.columns c ON c.object_id = k.parent_object_id AND c.column_id = k.parent_column_id JOIN sys.tables p ON p.object_id = k.referenced_object_id JOIN sys.tables t ON t.object_id = k.parent_object_id WHERE t.name = 'Loans';"],
      explain: '<p>В служебных списках <code>parent_object_id</code> — таблица, в которой стоит ключ, а <code>referenced_object_id</code> — та, на которую он ведёт. Названия легко перепутать.</p>' },
    { id: 't19-3', level: 2, title: 'Процентная ставка в пределах разумного', tags: ['CHECK'], write: true,
      text: '<p>Однажды вместо 18.5 записали 185, и клиенту насчитали лишнего. Добавьте в <code>Loans</code> правило: ставка <code>InterestRate</code> больше 0 и не больше 60.</p>',
      solution: 'ALTER TABLE Loans\nADD CONSTRAINT CK_Loans_Rate CHECK (InterestRate > 0 AND InterestRate <= 60);',
      hint: 'BETWEEN 0 AND 60 пропустит ноль. Напишите два сравнения через AND.',
      probe: [
        { sql: 'UPDATE Loans SET InterestRate = 60 WHERE LoanID = 7001; SELECT InterestRate FROM Loans WHERE LoanID = 7001;', msg: 'Ставка 60 допустима' },
        { sql: 'UPDATE Loans SET InterestRate = 0 WHERE LoanID = 7001;', msg: 'Нулевая ставка недопустима' },
        { sql: 'UPDATE Loans SET InterestRate = 60.5 WHERE LoanID = 7001;', msg: 'Ставка больше 60 недопустима' }
      ],
      wrong: ['ALTER TABLE Loans ADD CONSTRAINT CK_Loans_Rate CHECK (InterestRate BETWEEN 0 AND 60);', 'ALTER TABLE Loans ADD CONSTRAINT CK_Loans_Rate CHECK (InterestRate > 0 AND InterestRate < 60);'],
      alsoOk: ['ALTER TABLE Loans ADD CONSTRAINT CK1 CHECK (InterestRate > 0), CONSTRAINT CK2 CHECK (InterestRate <= 60);'] },
    { id: 't19-4', level: 3, title: 'Одна действующая карта на счёт', tags: ['UNIQUE INDEX'], write: true,
      text: '<p>В таблице <code>Cards</code> (<code>CardID</code>, <code>AccountID</code>, <code>Status</code>) к счёту может быть сколько угодно карт со статусом «Закрыта», но <b>действующая</b> (<code>Status = N\'Активна\'</code>) — только одна. Сделайте так, чтобы за этим следил сервер.</p>',
      setup: "CREATE TABLE Cards (CardID int PRIMARY KEY, AccountID int NOT NULL REFERENCES Accounts (AccountID), Status nvarchar(20) NOT NULL);\nINSERT INTO Cards VALUES (1, 1001, N'Закрыта'), (2, 1001, N'Закрыта'), (3, 1001, N'Активна'), (4, 1002, N'Активна');",
      solution: "CREATE UNIQUE INDEX UX_Cards_Active\nON Cards (AccountID)\nWHERE Status = N'Активна';",
      hint: 'Уникальный индекс может смотреть только на часть строк: допишите WHERE.',
      probe: [
        { sql: "INSERT INTO Cards VALUES (5, 1001, N'Закрыта'), (6, 1003, N'Активна'); SELECT CardID, AccountID, Status FROM Cards;", msg: 'Закрытых карт может быть много' },
        { sql: "INSERT INTO Cards VALUES (7, 1002, N'Активна');", msg: 'Вторая активная карта к счёту 1002 появиться не должна' },
        { sql: "UPDATE Cards SET Status = N'Закрыта' WHERE CardID = 4; INSERT INTO Cards VALUES (8, 1002, N'Активна'); SELECT CardID, Status FROM Cards WHERE AccountID = 1002;", msg: 'Когда старая карта закрыта, новую выпустить можно' }
      ],
      wrong: ['ALTER TABLE Cards ADD CONSTRAINT UQ_Cards UNIQUE (AccountID, CardID);', "CREATE INDEX IX_Cards_Active ON Cards (AccountID) WHERE Status = N'Активна';"],
      alsoOk: ["CREATE UNIQUE INDEX UX1 ON Cards (AccountID, Status) WHERE Status = N'Активна';"],
      explain: '<p>Обычный <code>UNIQUE (AccountID, Status)</code> запретил бы и вторую закрытую карту. Условие <code>WHERE</code> оставляет в индексе только активные карты, поэтому сравниваются только они.</p>' },
    { id: 't19-5', level: 3, title: 'Сироты в журнале звонков', tags: ['FOREIGN KEY'], write: true,
      text: '<p>В журнале <code>CallLog</code> (<code>CallID</code>, <code>EmployeeID</code>, <code>CalledOn</code>) остались звонки сотрудников, которых в <code>Employees</code> уже нет. Звонки важны, поэтому у таких строк ссылку сделайте пустой. Затем добавьте внешний ключ на <code>Employees</code>, причём такой, чтобы и <b>дальше</b> при удалении сотрудника ссылка сама становилась пустой.</p>',
      setup: "CREATE TABLE CallLog (CallID int PRIMARY KEY, EmployeeID int NULL, CalledOn date NOT NULL);\nINSERT INTO CallLog VALUES (1, 28, '20261001'), (2, 77, '20261001'), (3, 5, '20261002'), (4, 90, '20261003'), (5, 28, '20261004');",
      solution: 'UPDATE CallLog\nSET EmployeeID = NULL\nWHERE EmployeeID NOT IN (SELECT EmployeeID FROM Employees);\n\nALTER TABLE CallLog\nADD CONSTRAINT FK_CallLog_Employees FOREIGN KEY (EmployeeID)\n    REFERENCES Employees (EmployeeID) ON DELETE SET NULL;',
      hint: 'Два шага: UPDATE для сирот, потом ключ с ON DELETE SET NULL.',
      probe: [
        { sql: 'SELECT CallID, EmployeeID, CalledOn FROM CallLog;', msg: 'Звонки должны остаться все, у сирот — пустая ссылка' },
        { sql: "INSERT INTO CallLog VALUES (6, 77, '20261005');", msg: 'Звонок несуществующего сотрудника вставиться не должен' },
        { sql: "INSERT INTO Employees (EmployeeID, FullName, Position, BranchID, ManagerID, HireDate, Salary) VALUES (500, N'Тест', N'Кассир', 1, 1, '20260101', 1); INSERT INTO CallLog VALUES (7, 500, '20261005'); DELETE FROM Employees WHERE EmployeeID = 500; SELECT CallID, EmployeeID FROM CallLog WHERE CallID = 7;", msg: 'После удаления сотрудника звонок должен остаться с пустой ссылкой' }
      ],
      wrong: ['UPDATE CallLog SET EmployeeID = NULL WHERE EmployeeID NOT IN (SELECT EmployeeID FROM Employees); ALTER TABLE CallLog ADD CONSTRAINT FK_CallLog_Employees FOREIGN KEY (EmployeeID) REFERENCES Employees (EmployeeID);', 'UPDATE CallLog SET EmployeeID = NULL WHERE EmployeeID NOT IN (SELECT EmployeeID FROM Employees); ALTER TABLE CallLog ADD CONSTRAINT FK_CallLog_Employees FOREIGN KEY (EmployeeID) REFERENCES Employees (EmployeeID) ON DELETE CASCADE;'],
      alsoOk: ['UPDATE l SET EmployeeID = NULL FROM CallLog l WHERE NOT EXISTS (SELECT 1 FROM Employees e WHERE e.EmployeeID = l.EmployeeID); ALTER TABLE CallLog ADD FOREIGN KEY (EmployeeID) REFERENCES Employees ON DELETE SET NULL;'] },
    { id: 't19-6', level: 4, title: 'Повторы мешают ключу', tags: ['PRIMARY KEY', 'ROW_NUMBER'], write: true,
      text: '<p>В таблицу <code>Tariffs</code> (<code>ServiceCode</code>, <code>ValidFrom</code>, <code>Price</code>, <code>LoadedAt</code>) загрузки приходили по нескольку раз. На одну услугу и дату должна остаться <b>одна строка — самая поздняя</b> по <code>LoadedAt</code>. Удалите лишние и сделайте пару <code>ServiceCode</code> + <code>ValidFrom</code> первичным ключом.</p>',
      setup: "CREATE TABLE Tariffs (ServiceCode varchar(10) NOT NULL, ValidFrom date NOT NULL, Price decimal(10,2) NOT NULL, LoadedAt datetime NOT NULL);\nINSERT INTO Tariffs VALUES ('SMS', '20260101', 30, '20251220 10:00'), ('SMS', '20260101', 35, '20251225 18:30'), ('SMS', '20260701', 40, '20260620 09:00'), ('SWIFT', '20260101', 900, '20251220 10:00'), ('SWIFT', '20260101', 950, '20251221 10:00'), ('SWIFT', '20260101', 920, '20251220 23:59'), ('CASH', '20260101', 0, '20251220 10:00');",
      solution: 'WITH x AS (\n    SELECT ROW_NUMBER() OVER (PARTITION BY ServiceCode, ValidFrom ORDER BY LoadedAt DESC) AS rn\n    FROM Tariffs\n)\nDELETE FROM x WHERE rn > 1;\n\nALTER TABLE Tariffs\nADD CONSTRAINT PK_Tariffs PRIMARY KEY (ServiceCode, ValidFrom);',
      hint: 'Пронумеруйте строки внутри каждой пары от новой к старой и удалите все номера больше единицы.',
      probe: [
        { sql: 'SELECT ServiceCode, ValidFrom, Price FROM Tariffs;', msg: 'Должны остаться самые поздние загрузки' },
        { sql: "INSERT INTO Tariffs VALUES ('SMS', '20260101', 1, '20270101');", msg: 'Повтор пары ключ должен отклонять' },
        { sql: "INSERT INTO Tariffs VALUES ('SMS', '20270101', 45, '20270101'); SELECT COUNT(*) AS Cnt FROM Tariffs;", msg: 'Новая дата той же услуги допустима' }
      ],
      wrong: ['WITH x AS (SELECT ROW_NUMBER() OVER (PARTITION BY ServiceCode, ValidFrom ORDER BY LoadedAt) AS rn FROM Tariffs) DELETE FROM x WHERE rn > 1; ALTER TABLE Tariffs ADD CONSTRAINT PK_Tariffs PRIMARY KEY (ServiceCode, ValidFrom);', 'WITH x AS (SELECT ROW_NUMBER() OVER (PARTITION BY ServiceCode, ValidFrom ORDER BY LoadedAt DESC) AS rn FROM Tariffs) DELETE FROM x WHERE rn > 1;', 'WITH x AS (SELECT ROW_NUMBER() OVER (PARTITION BY ServiceCode ORDER BY LoadedAt DESC) AS rn FROM Tariffs) DELETE FROM x WHERE rn > 1; ALTER TABLE Tariffs ADD CONSTRAINT PK_Tariffs PRIMARY KEY (ServiceCode, ValidFrom);'],
      alsoOk: ['DELETE t FROM Tariffs t WHERE EXISTS (SELECT 1 FROM Tariffs n WHERE n.ServiceCode = t.ServiceCode AND n.ValidFrom = t.ValidFrom AND n.LoadedAt > t.LoadedAt); ALTER TABLE Tariffs ADD PRIMARY KEY (ValidFrom, ServiceCode);'],
      explain: '<p>Не путайте «самая поздняя» и «самая дорогая»: у SWIFT последняя загрузка — 950. <code>ROW_NUMBER</code> в CTE позволяет удалить именно лишние строки, даже если они совпадают целиком.</p>' },
    { id: 't19-7', level: 4, title: 'График и платежи', tags: ['составной FOREIGN KEY'], write: true,
      text: '<p>График погашения <code>Schedule</code> имеет ключ из двух столбцов: <code>LoanID</code> и <code>PaymentNo</code> (номер платежа). Создайте таблицу <code>Receipts</code> — фактические платежи: <code>ReceiptID int</code> — первичный ключ, <code>LoanID int</code> и <code>PaymentNo int</code> — обязательные, вместе ссылаются на строку графика, <code>PaidOn date</code> — обязательная.</p>',
      setup: "CREATE TABLE Schedule (LoanID int NOT NULL REFERENCES Loans (LoanID), PaymentNo int NOT NULL, DueDate date NOT NULL, Amount decimal(15,2) NOT NULL, CONSTRAINT PK_Schedule PRIMARY KEY (LoanID, PaymentNo));\nINSERT INTO Schedule VALUES (7001, 1, '20251205', 4800), (7001, 2, '20260105', 4800), (7001, 3, '20260205', 4800), (7003, 1, '20251011', 5700);",
      solution: 'CREATE TABLE Receipts (\n    ReceiptID int  NOT NULL CONSTRAINT PK_Receipts PRIMARY KEY,\n    LoanID    int  NOT NULL,\n    PaymentNo int  NOT NULL,\n    PaidOn    date NOT NULL,\n    CONSTRAINT FK_Receipts_Schedule FOREIGN KEY (LoanID, PaymentNo)\n        REFERENCES Schedule (LoanID, PaymentNo)\n);',
      hint: 'Ключ из двух столбцов пишут отдельной строкой: FOREIGN KEY (LoanID, PaymentNo) REFERENCES Schedule (LoanID, PaymentNo).',
      probe: [
        { sql: "INSERT INTO Receipts (ReceiptID, LoanID, PaymentNo, PaidOn) VALUES (1, 7001, 1, '20251203'), (2, 7001, 2, '20260106'), (3, 7003, 1, '20251011'); SELECT ReceiptID, LoanID, PaymentNo, PaidOn FROM Receipts;", msg: 'Платежи по строкам графика должны вставляться' },
        { sql: "INSERT INTO Receipts (ReceiptID, LoanID, PaymentNo, PaidOn) VALUES (4, 7003, 3, '20260101');", msg: 'У кредита 7003 нет третьего платежа: такая пара должна отклоняться' },
        { sql: "INSERT INTO Receipts (ReceiptID, LoanID, PaymentNo, PaidOn) VALUES (5, 7001, NULL, '20260101');", msg: 'Номер платежа обязателен' }
      ],
      wrong: ['CREATE TABLE Receipts (ReceiptID int PRIMARY KEY, LoanID int NOT NULL REFERENCES Loans (LoanID), PaymentNo int NOT NULL, PaidOn date NOT NULL);', 'CREATE TABLE Receipts (ReceiptID int PRIMARY KEY, LoanID int, PaymentNo int, PaidOn date NOT NULL, FOREIGN KEY (LoanID, PaymentNo) REFERENCES Schedule (LoanID, PaymentNo));'],
      alsoOk: ['CREATE TABLE Receipts (ReceiptID int NOT NULL, LoanID int NOT NULL, PaymentNo int NOT NULL, PaidOn date NOT NULL, PRIMARY KEY (ReceiptID), FOREIGN KEY (LoanID, PaymentNo) REFERENCES Schedule);'],
      explain: '<p>Две отдельные ссылки не подошли бы: и кредит 7003, и номер 3 существуют, но не вместе. Осторожно с <code>NULL</code>: если хотя бы один столбец составной ссылки пустой, сервер её не проверяет. Поэтому оба столбца <code>NOT NULL</code>.</p>' },
    { id: 't19-8', level: 5, title: 'Разобрать лист аренды', tags: ['нормализация', '1НФ–3НФ'], write: true,
      text: '<p>Лист <code>RentSheet</code>: <code>ContractNo</code>, <code>LandlordName</code>, <code>LandlordPhone</code>, <code>MonthlyFee</code>, <code>Branches</code> — номера филиалов через запятую (один договор может быть на несколько помещений). Разложите его на три таблицы:</p><ul><li><code>Landlords</code>: <code>LandlordID int IDENTITY(1,1)</code> — ключ, <code>LandlordName nvarchar(100)</code> — обязательное, без повторов, <code>Phone varchar(20)</code>;</li><li><code>Contracts</code>: <code>ContractNo int</code> — ключ, <code>LandlordID</code> — обязательная ссылка, <code>MonthlyFee decimal(15,2)</code> — обязательная;</li><li><code>ContractBranches</code>: <code>ContractNo</code> и <code>BranchID</code> — ссылки на <code>Contracts</code> и <code>Branches</code>, вместе — ключ.</li></ul><p>Телефон у арендодателя во всех строках одинаковый. Перенесите все данные.</p>',
      setup: "CREATE TABLE RentSheet (ContractNo int, LandlordName nvarchar(100), LandlordPhone varchar(20), MonthlyFee decimal(15,2), Branches varchar(50));\nINSERT INTO RentSheet VALUES (101, N'Акматов Т.', '0555 10-10-10', 120000, '1, 2'), (102, N'ОсОО «Недвижимость»', '0312 90-90-90', 80000, '4'), (103, N'Акматов Т.', '0555 10-10-10', 45000, '3'), (104, N'ОсОО «Недвижимость»', '0312 90-90-90', 210000, '5, 6, 7');",
      solution: "CREATE TABLE Landlords (\n    LandlordID   int IDENTITY(1,1) CONSTRAINT PK_Landlords PRIMARY KEY,\n    LandlordName nvarchar(100) NOT NULL CONSTRAINT UQ_Landlords_Name UNIQUE,\n    Phone        varchar(20)   NULL\n);\nCREATE TABLE Contracts (\n    ContractNo int NOT NULL CONSTRAINT PK_Contracts PRIMARY KEY,\n    LandlordID int NOT NULL CONSTRAINT FK_Contracts_Landlords REFERENCES Landlords (LandlordID),\n    MonthlyFee decimal(15,2) NOT NULL\n);\nCREATE TABLE ContractBranches (\n    ContractNo int NOT NULL CONSTRAINT FK_CB_Contracts REFERENCES Contracts (ContractNo),\n    BranchID   int NOT NULL CONSTRAINT FK_CB_Branches  REFERENCES Branches (BranchID),\n    CONSTRAINT PK_ContractBranches PRIMARY KEY (ContractNo, BranchID)\n);\n\nINSERT INTO Landlords (LandlordName, Phone)\nSELECT DISTINCT LandlordName, LandlordPhone FROM RentSheet;\n\nINSERT INTO Contracts (ContractNo, LandlordID, MonthlyFee)\nSELECT r.ContractNo, l.LandlordID, r.MonthlyFee\nFROM RentSheet r\nJOIN Landlords l ON l.LandlordName = r.LandlordName;\n\nINSERT INTO ContractBranches (ContractNo, BranchID)\nSELECT r.ContractNo, CAST(TRIM(b.value) AS int)\nFROM RentSheet r\nCROSS APPLY STRING_SPLIT(r.Branches, ',') b;",
      hint: 'Порядок: Landlords, Contracts, ContractBranches. Список филиалов режет STRING_SPLIT, пробелы убирает TRIM.',
      probe: [
        { sql: 'SELECT LandlordName, Phone FROM Landlords;', msg: 'Каждый арендодатель — одной строкой' },
        { sql: 'SELECT c.ContractNo, l.LandlordName, c.MonthlyFee FROM Contracts c JOIN Landlords l ON l.LandlordID = c.LandlordID;', msg: 'Договоры должны ссылаться на своих арендодателей' },
        { sql: 'SELECT ContractNo, BranchID FROM ContractBranches;', msg: 'На каждый филиал из списка — своя строка' },
        { sql: 'INSERT INTO ContractBranches (ContractNo, BranchID) VALUES (101, 1);', msg: 'Пара «договор + филиал» не должна повторяться' },
        { sql: 'INSERT INTO ContractBranches (ContractNo, BranchID) VALUES (101, 99);', msg: 'Филиала 99 нет' },
        { sql: 'INSERT INTO Contracts (ContractNo, LandlordID, MonthlyFee) VALUES (105, 77, 1);', msg: 'Арендодателя 77 нет' },
        { sql: "BEGIN TRY INSERT INTO Landlords (LandlordName) VALUES (N'Акматов Т.'); END TRY BEGIN CATCH END CATCH; SELECT COUNT(*) AS Cnt FROM Landlords;", msg: 'Имя арендодателя не должно повторяться' }
      ],
      wrong: ["CREATE TABLE Landlords (LandlordID int IDENTITY(1,1) PRIMARY KEY, LandlordName nvarchar(100) NOT NULL UNIQUE, Phone varchar(20)); CREATE TABLE Contracts (ContractNo int PRIMARY KEY, LandlordID int NOT NULL, MonthlyFee decimal(15,2) NOT NULL); CREATE TABLE ContractBranches (ContractNo int NOT NULL, BranchID int NOT NULL, PRIMARY KEY (ContractNo, BranchID)); INSERT INTO Landlords SELECT DISTINCT LandlordName, LandlordPhone FROM RentSheet; INSERT INTO Contracts SELECT r.ContractNo, l.LandlordID, r.MonthlyFee FROM RentSheet r JOIN Landlords l ON l.LandlordName = r.LandlordName; INSERT INTO ContractBranches SELECT r.ContractNo, CAST(TRIM(b.value) AS int) FROM RentSheet r CROSS APPLY STRING_SPLIT(r.Branches, ',') b;"],
      alsoOk: ["CREATE TABLE Landlords (LandlordID int IDENTITY(1,1) PRIMARY KEY, LandlordName nvarchar(100) NOT NULL UNIQUE, Phone varchar(20)); INSERT INTO Landlords (LandlordName, Phone) SELECT LandlordName, MIN(LandlordPhone) FROM RentSheet GROUP BY LandlordName; CREATE TABLE Contracts (ContractNo int PRIMARY KEY, LandlordID int NOT NULL REFERENCES Landlords, MonthlyFee decimal(15,2) NOT NULL); INSERT INTO Contracts SELECT ContractNo, (SELECT LandlordID FROM Landlords l WHERE l.LandlordName = r.LandlordName), MonthlyFee FROM RentSheet r; CREATE TABLE ContractBranches (ContractNo int REFERENCES Contracts, BranchID int REFERENCES Branches, PRIMARY KEY (BranchID, ContractNo)); INSERT INTO ContractBranches (ContractNo, BranchID) SELECT ContractNo, value FROM RentSheet CROSS APPLY STRING_SPLIT(Branches, ',');"],
      explain: '<p>Список филиалов в ячейке нарушал 1НФ, телефон арендодателя зависел от арендодателя, а не от договора, — это 3НФ. Правила на новых таблицах сразу проверили и сам перенос: ошибись вы в номере филиала, вставка бы не прошла.</p>' }
  ],

  exam: [
    { id: 'ex-m19-1', pts: 2, title: 'Таблица обращений', write: true,
      text: `<p>Создайте таблицу <code>Tickets</code> для обращений клиентов:</p><ul><li><code>TicketID int</code> — первичный ключ, номер ставит сервер;</li><li><code>ClientID int</code> — обязательная ссылка на <code>Clients</code>;</li><li><code>Topic nvarchar(200)</code> — обязательный;</li><li><code>Priority int</code> — обязательный, от 1 до 3, если не указан — 2.</li></ul>`,
      solution: `CREATE TABLE Tickets (
    TicketID int IDENTITY(1,1) CONSTRAINT PK_Tickets PRIMARY KEY,
    ClientID int NOT NULL CONSTRAINT FK_Tickets_Clients REFERENCES Clients (ClientID),
    Topic    nvarchar(200) NOT NULL,
    Priority int NOT NULL CONSTRAINT DF_Tickets_Priority DEFAULT 2
                          CONSTRAINT CK_Tickets_Priority CHECK (Priority BETWEEN 1 AND 3)
);`,
      probe: [
        { sql: "INSERT INTO Tickets (ClientID, Topic) VALUES (15, N'Не пришла выписка'); INSERT INTO Tickets (ClientID, Topic, Priority) VALUES (15, N'Блокировка карты', 1); SELECT TicketID, ClientID, Topic, Priority FROM Tickets;", msg: 'Номер и приоритет по умолчанию должен подставлять сервер' },
        { sql: "INSERT INTO Tickets (ClientID, Topic) VALUES (9999, N'Проверка');", msg: 'Клиента 9999 нет' },
        { sql: "INSERT INTO Tickets (ClientID, Topic, Priority) VALUES (15, N'Проверка', 4);", msg: 'Приоритета 4 не бывает' },
        { sql: "INSERT INTO Tickets (ClientID, Topic, Priority) VALUES (15, N'Проверка', NULL);", msg: 'Приоритет обязателен' },
        { sql: 'INSERT INTO Tickets (ClientID) VALUES (15);', msg: 'Тема обязательна' }
      ],
      explain: '<p>Четыре вида правил в одной таблице: ключ, ссылка, условие и значение по умолчанию. <code>CHECK</code> пропускает <code>NULL</code>, поэтому обязательность задают отдельно, словом <code>NOT NULL</code>. <code>DEFAULT</code> его не заменяет: явно переданный <code>NULL</code> он не исправит.</p>',
      wrong: ['CREATE TABLE Tickets (TicketID int IDENTITY(1,1) PRIMARY KEY, ClientID int NOT NULL REFERENCES Clients (ClientID), Topic nvarchar(200) NOT NULL, Priority int DEFAULT 2 CHECK (Priority BETWEEN 1 AND 3));', 'CREATE TABLE Tickets (TicketID int IDENTITY(1,1) PRIMARY KEY, ClientID int NOT NULL, Topic nvarchar(200) NOT NULL, Priority int NOT NULL DEFAULT 2 CHECK (Priority BETWEEN 1 AND 3));'],
      alsoOk: ['CREATE TABLE Tickets (TicketID int IDENTITY PRIMARY KEY, ClientID int NOT NULL, Topic nvarchar(200) NOT NULL, Priority int NOT NULL DEFAULT (2), FOREIGN KEY (ClientID) REFERENCES Clients, CHECK (Priority IN (1, 2, 3)));'] },
    { id: 'ex-m19-2', pts: 2, title: 'Акции и филиалы', write: true,
      text: '<p>Таблица <code>Promos</code> (акции, ключ <code>PromoID</code>) уже есть. Одна акция идёт в нескольких филиалах, в филиале — несколько акций. Создайте таблицу <code>PromoBranches</code> со столбцами <code>PromoID int</code> и <code>BranchID int</code>: обе ссылки должны вести на существующие строки, одна и та же пара не повторяется. При удалении акции её строки в <code>PromoBranches</code> должны исчезать сами, а филиал с акциями удалить нельзя.</p>',
      setup: "CREATE TABLE Promos (PromoID int PRIMARY KEY, PromoName nvarchar(100) NOT NULL);\nINSERT INTO Promos VALUES (1, N'Кэшбэк на АЗС'), (2, N'Вклад с бонусом');",
      solution: `CREATE TABLE PromoBranches (
    PromoID  int NOT NULL CONSTRAINT FK_PB_Promos   REFERENCES Promos (PromoID) ON DELETE CASCADE,
    BranchID int NOT NULL CONSTRAINT FK_PB_Branches REFERENCES Branches (BranchID),
    CONSTRAINT PK_PromoBranches PRIMARY KEY (PromoID, BranchID)
);`,
      probe: [
        { sql: 'INSERT INTO PromoBranches (PromoID, BranchID) VALUES (1, 1), (1, 4), (2, 1); SELECT PromoID, BranchID FROM PromoBranches;', msg: 'Связь должна быть «многие ко многим»' },
        { sql: 'INSERT INTO PromoBranches (PromoID, BranchID) VALUES (1, 1);', msg: 'Пара не должна повторяться' },
        { sql: 'INSERT INTO PromoBranches (PromoID, BranchID) VALUES (1, 99);', msg: 'Филиала 99 нет' },
        { sql: 'DELETE FROM Promos WHERE PromoID = 1; SELECT PromoID, BranchID FROM PromoBranches;', msg: 'Вместе с акцией должны исчезнуть её строки' },
        { sql: "INSERT INTO Branches (BranchID, BranchName, City, Address, OpenDate) VALUES (50, N'Тест', N'Ош', N'-', '20260101'); INSERT INTO PromoBranches (PromoID, BranchID) VALUES (2, 50); DELETE FROM Branches WHERE BranchID = 50;", msg: 'Филиал, в котором идёт акция, удалиться не должен' }
      ],
      explain: '<p>Связь «многие ко многим» — это отдельная таблица с составным ключом. Каскад нужен только на одной ссылке: строка связки без акции бессмысленна, а вот филиал удалять вместе с делом не стоит, поэтому там остаётся <code>NO ACTION</code>.</p>',
      wrong: ['CREATE TABLE PromoBranches (PromoID int NOT NULL REFERENCES Promos (PromoID), BranchID int NOT NULL REFERENCES Branches (BranchID), PRIMARY KEY (PromoID, BranchID));', 'CREATE TABLE PromoBranches (PromoID int NOT NULL REFERENCES Promos (PromoID) ON DELETE CASCADE, BranchID int NOT NULL REFERENCES Branches (BranchID) ON DELETE CASCADE, PRIMARY KEY (PromoID, BranchID));', 'CREATE TABLE PromoBranches (PromoID int NOT NULL REFERENCES Promos (PromoID) ON DELETE CASCADE, BranchID int NOT NULL REFERENCES Branches (BranchID));'],
      alsoOk: ['CREATE TABLE PromoBranches (BranchID int, PromoID int, PRIMARY KEY (BranchID, PromoID), FOREIGN KEY (PromoID) REFERENCES Promos ON DELETE CASCADE, FOREIGN KEY (BranchID) REFERENCES Branches);'] },
    { id: 'ex-m19-3', pts: 2, title: 'Просрочка и статус', write: true,
      text: '<p>В <code>Loans</code> нужно правило: у погашенного кредита (<code>Status = N\'Погашен\'</code>) просрочка <code>DaysOverdue</code> равна нулю, у остальных — от нуля и больше. Сейчас одна строка это нарушает: у кредита <b>7002</b> осталась старая просрочка. Исправьте её на 0 и добавьте правило так, чтобы сервер проверил <b>все</b> строки.</p>',
      setup: 'UPDATE Loans SET DaysOverdue = 14 WHERE LoanID = 7002;',
      solution: `UPDATE Loans SET DaysOverdue = 0 WHERE LoanID = 7002;

ALTER TABLE Loans
ADD CONSTRAINT CK_Loans_Overdue
    CHECK (DaysOverdue = 0 OR (DaysOverdue > 0 AND Status <> N'Погашен'));`,
      probe: [
        { sql: 'SELECT LoanID, DaysOverdue FROM Loans WHERE LoanID <= 7010;', msg: 'Исправить нужно только кредит 7002' },
        { sql: `UPDATE Loans SET DaysOverdue = 5 WHERE LoanID = 7001; SELECT LoanID, Status, DaysOverdue FROM Loans WHERE LoanID = 7001;`, msg: 'У активного кредита просрочка возможна' },
        { sql: 'UPDATE Loans SET DaysOverdue = 5 WHERE LoanID = 7002;', msg: 'У погашенного кредита просрочки быть не может' },
        { sql: 'UPDATE Loans SET DaysOverdue = -1 WHERE LoanID = 7001;', msg: 'Отрицательной просрочки не бывает' },
        { sql: `SELECT COUNT(*) AS Untrusted FROM sys.check_constraints WHERE parent_object_id = OBJECT_ID('Loans') AND is_not_trusted = 1;`, msg: 'Старые строки должны быть проверены: без WITH NOCHECK' }
      ],
      explain: '<p>Условие касается двух столбцов сразу, и это обычный <code>CHECK</code> уровня таблицы. Правило «если погашен, то ноль» записывают через <code>OR</code>: либо просрочка ноль, либо кредит не погашен. <code>WITH NOCHECK</code> позволил бы создать правило поверх ошибки, но сервер бы ему не доверял.</p>',
      wrong: [`ALTER TABLE Loans WITH NOCHECK ADD CONSTRAINT CK_Loans_Overdue CHECK (DaysOverdue = 0 OR (DaysOverdue > 0 AND Status <> N'Погашен'));`, `UPDATE Loans SET DaysOverdue = 0 WHERE LoanID = 7002; ALTER TABLE Loans ADD CONSTRAINT CK_Loans_Overdue CHECK (DaysOverdue = 0 OR Status <> N'Погашен');`, `UPDATE Loans SET DaysOverdue = 0; ALTER TABLE Loans ADD CONSTRAINT CK_Loans_Overdue CHECK (DaysOverdue = 0 OR (DaysOverdue > 0 AND Status <> N'Погашен'));`],
      alsoOk: [`UPDATE Loans SET DaysOverdue = 0 WHERE Status = N'Погашен'; ALTER TABLE Loans ADD CONSTRAINT CK_A CHECK (DaysOverdue >= 0), CONSTRAINT CK_B CHECK (Status <> N'Погашен' OR DaysOverdue = 0);`] },
    { id: 'ex-m19-4', pts: 2, title: 'Повторяющиеся коды услуг', write: true,
      text: '<p>В справочнике <code>Services</code> (<code>ServiceID</code>, <code>Code</code>, <code>ServiceName</code>) первичный ключ — <code>ServiceID</code>. Код <code>Code</code> должен быть <b>без повторов</b>, но у части услуг его ещё нет (<code>NULL</code>), и таких может быть много. Два кода совпали: у услуги <b>4</b> замените код на <code>C-04</code>. Затем настройте правило.</p>',
      setup: "CREATE TABLE Services (ServiceID int PRIMARY KEY, Code varchar(10) NULL, ServiceName nvarchar(100) NOT NULL);\nINSERT INTO Services VALUES (1, 'C-01', N'Справка об остатке'), (2, 'C-02', N'Выписка'), (3, NULL, N'Копия договора'), (4, 'C-02', N'Дубликат карты'), (5, NULL, N'Доставка карты');",
      solution: "UPDATE Services SET Code = 'C-04' WHERE ServiceID = 4;\n\nCREATE UNIQUE INDEX UX_Services_Code\nON Services (Code)\nWHERE Code IS NOT NULL;",
      probe: [
        { sql: 'SELECT ServiceID, Code FROM Services;', msg: 'Исправить нужно только код услуги 4' },
        { sql: "INSERT INTO Services VALUES (6, NULL, N'Новая'), (7, 'C-07', N'Ещё одна'); SELECT ServiceID, Code FROM Services WHERE ServiceID > 5;", msg: 'Услуг без кода может быть много' },
        { sql: "BEGIN TRY INSERT INTO Services VALUES (8, 'C-01', N'Повтор'); END TRY BEGIN CATCH END CATCH; SELECT COUNT(*) AS Cnt FROM Services;", msg: 'Занятый код вставиться не должен' }
      ],
      explain: '<p>Обычный <code>UNIQUE</code> здесь не создастся: два <code>NULL</code> для него — уже повтор. Уникальный индекс с условием <code>WHERE Code IS NOT NULL</code> сравнивает только заполненные коды.</p>',
      wrong: ["UPDATE Services SET Code = 'C-04' WHERE ServiceID = 4;", "UPDATE Services SET Code = 'C-04' WHERE ServiceID = 4; CREATE INDEX IX_Services_Code ON Services (Code) WHERE Code IS NOT NULL;", "UPDATE Services SET Code = 'C-04' WHERE Code = 'C-02'; CREATE UNIQUE INDEX UX_Services_Code ON Services (Code) WHERE Code IS NOT NULL;"],
      alsoOk: ["UPDATE Services SET Code = 'C-04' WHERE ServiceID = 4; CREATE UNIQUE NONCLUSTERED INDEX UX1 ON dbo.Services (Code) INCLUDE (ServiceName) WHERE Code IS NOT NULL;"] }
  ]
});
