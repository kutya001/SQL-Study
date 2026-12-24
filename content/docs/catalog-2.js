/* Справочник, раздел «Служебные представления», часть 2: INFORMATION_SCHEMA и процедуры-справки sp_*.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js catalog */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/';
  function A(dir, d) { d.cat = 'catalog'; d.link = L + dir + '/' + d.page; delete d.page; DOCS.add(d); }
  var IS = A.bind(null, 'system-information-schema-views'), SP = A.bind(null, 'system-stored-procedures');

  /* ---------- INFORMATION_SCHEMA ---------- */
  IS({ id: 'information-schema', order: 2, title: 'INFORMATION_SCHEMA: обзор', aka: ['стандартный каталог', 'описание таблиц по стандарту', 'INFORMATION_SCHEMA или sys'],
    short: 'Описание базы по стандарту SQL: таблицы, столбцы, ключи словами, а не номерами',
    syntax: 'SELECT … FROM INFORMATION_SCHEMA.TABLES\nSELECT … FROM INFORMATION_SCHEMA.COLUMNS',
    params: [
      ['TABLES, COLUMNS, VIEWS', 'таблицы, столбцы, представления'],
      ['ROUTINES, PARAMETERS, ROUTINE_COLUMNS', 'процедуры и функции, их параметры, столбцы табличных функций'],
      ['TABLE_CONSTRAINTS, KEY_COLUMN_USAGE', 'ключи и их столбцы'],
      ['REFERENTIAL_CONSTRAINTS, CHECK_CONSTRAINTS', 'внешние ключи и проверки'],
      ['CONSTRAINT_COLUMN_USAGE, CONSTRAINT_TABLE_USAGE', 'какие столбцы и таблицы задействованы в ограничениях'],
      ['VIEW_TABLE_USAGE, VIEW_COLUMN_USAGE', 'из каких таблиц и столбцов собрано представление'],
      ['TABLE_PRIVILEGES, COLUMN_PRIVILEGES', 'права на таблицы и столбцы'],
      ['SCHEMATA, SEQUENCES, DOMAINS', 'схемы, последовательности, свои типы']
    ],
    body: `<p>Читать легче, чем <code>sys.*</code>: схема, таблица и тип написаны словами, длина строк — в символах. Такие же представления есть в других СУБД.</p>
<p>Зато здесь нет ничего, чего нет в стандарте: индексов, числа строк, автонумерации, вычисляемых столбцов, дат изменения. За ними идут в <code>sys.*</code>. Microsoft прямо предупреждает, что эти представления неполны, и надёжно узнать схему объекта можно только в <code>sys.objects</code>.</p>`,
    examples: [
      { h: 'То же самое двумя способами', sql: `SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = N'Branches';

SELECT name, TYPE_NAME(user_type_id) AS TypeName, max_length
FROM sys.columns
WHERE object_id = OBJECT_ID(N'dbo.Branches');`, note: 'В первом ответе длина BranchName — 100 символов, во втором — 200 байт.' },
      { h: 'Сколько столбцов каждого типа', sql: `SELECT DATA_TYPE, COUNT(*) AS Columns
FROM INFORMATION_SCHEMA.COLUMNS
GROUP BY DATA_TYPE
ORDER BY Columns DESC;` }
    ],
    tips: ['Имена пишите заглавными: на сервере с сортировкой, где важен регистр, <code>information_schema.tables</code> не найдётся.', 'В учебном движке есть десять представлений: TABLES, COLUMNS, VIEWS, ROUTINES, PARAMETERS, SCHEMATA, TABLE_CONSTRAINTS, KEY_COLUMN_USAGE, REFERENTIAL_CONSTRAINTS, CHECK_CONSTRAINTS.'],
    see: ['is-tables', 'is-columns', 'system-catalog', 'sys-objects'], lesson: 'm15l1', page: 'system-information-schema-views-transact-sql' });

  IS({ id: 'is-tables', title: 'INFORMATION_SCHEMA.TABLES', aka: ['список таблиц', 'BASE TABLE', 'таблицы и представления'],
    short: 'Таблицы и представления базы с их схемами',
    syntax: 'SELECT TABLE_CATALOG, TABLE_SCHEMA, TABLE_NAME, TABLE_TYPE\nFROM INFORMATION_SCHEMA.TABLES',
    params: [
      ['TABLE_CATALOG', 'имя базы'],
      ['TABLE_SCHEMA', 'схема'],
      ['TABLE_NAME', 'имя таблицы или представления'],
      ['TABLE_TYPE', '<code>BASE TABLE</code> — таблица, <code>VIEW</code> — представление']
    ],
    examples: [
      { h: 'Все таблицы базы', sql: `SELECT TABLE_SCHEMA, TABLE_NAME
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_TYPE = 'BASE TABLE'
ORDER BY TABLE_NAME;` },
      { h: 'Таблицы другой базы', sql: `SELECT TABLE_CATALOG, TABLE_NAME
FROM Shop.INFORMATION_SCHEMA.TABLES
ORDER BY TABLE_NAME;` },
      { h: 'Таблица есть? Если нет — создать', write: true, sql: `IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.TABLES
               WHERE TABLE_SCHEMA = N'dbo' AND TABLE_NAME = N'Holidays')
    CREATE TABLE dbo.Holidays (HolidayDate date NOT NULL PRIMARY KEY, Title nvarchar(50) NOT NULL);
SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME LIKE N'Holi%';` }
    ],
    see: ['sys-tables', 'is-columns', 'if-exists', 'object-id'], lesson: 'm15l1', page: 'tables-transact-sql' });

  IS({ id: 'is-columns', title: 'INFORMATION_SCHEMA.COLUMNS', aka: ['столбцы таблицы', 'тип и длина столбца', 'обязательный столбец', 'поиск столбца'],
    short: 'Столбцы таблиц и представлений: тип словом, длина в символах, NULL',
    syntax: `SELECT TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, ORDINAL_POSITION, COLUMN_DEFAULT,
       IS_NULLABLE, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH,
       NUMERIC_PRECISION, NUMERIC_SCALE, DATETIME_PRECISION, COLLATION_NAME
FROM INFORMATION_SCHEMA.COLUMNS`,
    params: [
      ['ORDINAL_POSITION', 'номер столбца'],
      ['DATA_TYPE', 'тип словом: <code>nvarchar</code>, <code>decimal</code>'],
      ['CHARACTER_MAXIMUM_LENGTH', 'длина в символах, −1 для <code>max</code>'],
      ['NUMERIC_PRECISION, NUMERIC_SCALE', 'у <code>decimal(18, 2)</code> — 18 и 2'],
      ['IS_NULLABLE', 'текст <code>YES</code> или <code>NO</code>, а не 1 и 0'],
      ['COLUMN_DEFAULT', 'значение по умолчанию']
    ],
    examples: [
      { h: 'Описание таблицы', sql: `SELECT ORDINAL_POSITION AS N, COLUMN_NAME, DATA_TYPE,
    CHARACTER_MAXIMUM_LENGTH AS Len, NUMERIC_PRECISION AS Prec, NUMERIC_SCALE AS Scale, IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = N'Accounts'
ORDER BY ORDINAL_POSITION;` },
      { h: 'Где хранятся деньги', sql: `SELECT TABLE_NAME, COLUMN_NAME, NUMERIC_PRECISION, NUMERIC_SCALE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE DATA_TYPE = 'decimal'
ORDER BY TABLE_NAME, COLUMN_NAME;` },
      { h: 'Список столбцов для SELECT', sql: `SELECT STRING_AGG(QUOTENAME(COLUMN_NAME), ', ') WITHIN GROUP (ORDER BY ORDINAL_POSITION) AS ColumnList
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = N'Loans';`, note: 'Удобно, чтобы заменить SELECT * на честный список.' }
    ],
    see: ['sys-columns', 'recipe-find-column', 'is-tables', 'sp-columns'], lesson: 'm15l1', page: 'columns-transact-sql' });

  IS({ id: 'is-views', title: 'INFORMATION_SCHEMA.VIEWS', aka: ['список представлений', 'текст представления'],
    short: 'Представления и их текст',
    syntax: 'SELECT TABLE_SCHEMA, TABLE_NAME, VIEW_DEFINITION, CHECK_OPTION, IS_UPDATABLE\nFROM INFORMATION_SCHEMA.VIEWS',
    params: [
      ['VIEW_DEFINITION', 'текст. Длиннее 4000 знаков — обрезан'],
      ['CHECK_OPTION', '<code>CASCADE</code> — создано с <code>WITH CHECK OPTION</code>, <code>NONE</code> — без него'],
      ['IS_UPDATABLE', 'всегда <code>NO</code>, даже если через представление можно менять данные']
    ],
    examples: [
      { h: 'Представления базы', write: true, setup: `CREATE VIEW vOsh AS SELECT ClientID, LastName, City FROM dbo.Clients WHERE City = N'Ош' WITH CHECK OPTION;
GO
CREATE VIEW vOverdue AS SELECT LoanID, ClientID, Amount FROM dbo.Loans WHERE Status = N'Просрочен';`, sql: `SELECT TABLE_NAME, CHECK_OPTION, LEFT(VIEW_DEFINITION, 60) AS Beginning
FROM INFORMATION_SCHEMA.VIEWS
ORDER BY TABLE_NAME;` },
      { h: 'Представления, где упомянута таблица', write: true, setup: `CREATE VIEW vOsh AS SELECT ClientID, LastName FROM dbo.Clients WHERE City = N'Ош';
GO
CREATE VIEW vOverdue AS SELECT LoanID, Amount FROM dbo.Loans WHERE Status = N'Просрочен';`, sql: `SELECT TABLE_NAME
FROM INFORMATION_SCHEMA.VIEWS
WHERE VIEW_DEFINITION LIKE N'%Loans%';` }
    ],
    tips: ['Полный текст любой длины — в <code>sys.sql_modules</code>.'],
    see: ['sys-views', 'sys-sql-modules', 'create-view'], lesson: 'm20l1', page: 'views-transact-sql' });

  IS({ id: 'is-routines', title: 'INFORMATION_SCHEMA.ROUTINES', aka: ['список процедур и функций', 'ROUTINE_DEFINITION'],
    short: 'Хранимые процедуры и функции',
    syntax: `SELECT ROUTINE_SCHEMA, ROUTINE_NAME, ROUTINE_TYPE, DATA_TYPE,
       ROUTINE_DEFINITION, CREATED, LAST_ALTERED
FROM INFORMATION_SCHEMA.ROUTINES`,
    params: [
      ['ROUTINE_TYPE', '<code>PROCEDURE</code> или <code>FUNCTION</code>'],
      ['DATA_TYPE', 'что возвращает функция; у табличной — <code>TABLE</code>'],
      ['ROUTINE_DEFINITION', 'первые 4000 знаков текста'],
      ['LAST_ALTERED', 'когда меняли']
    ],
    examples: [
      { h: 'Процедуры и функции', write: true, setup: `CREATE PROCEDURE dbo.GetClient @ClientID int AS SELECT * FROM dbo.Clients WHERE ClientID = @ClientID;
GO
CREATE FUNCTION dbo.ClientLoans (@ClientID int) RETURNS TABLE AS RETURN (SELECT LoanID, Amount FROM dbo.Loans WHERE ClientID = @ClientID);`, sql: `SELECT ROUTINE_NAME, ROUTINE_TYPE, DATA_TYPE
FROM INFORMATION_SCHEMA.ROUTINES
ORDER BY ROUTINE_NAME;` },
      { h: 'Что меняли последним', write: true, setup: `CREATE PROCEDURE dbo.GetClient @ClientID int AS SELECT * FROM dbo.Clients WHERE ClientID = @ClientID;
GO
CREATE PROCEDURE dbo.LoanCount AS SELECT COUNT(*) FROM dbo.Loans;`, sql: `SELECT TOP (5) ROUTINE_NAME, ROUTINE_TYPE, LAST_ALTERED
FROM INFORMATION_SCHEMA.ROUTINES
ORDER BY LAST_ALTERED DESC, ROUTINE_NAME;` }
    ],
    tips: ['Поиск слова через <code>ROUTINE_DEFINITION LIKE</code> пропустит всё, что дальше 4000 знаков. Ищите в <code>sys.sql_modules</code>.', 'Параметры процедур лежат рядом, в <code>INFORMATION_SCHEMA.PARAMETERS</code>.'],
    see: ['sys-procedures', 'sys-parameters', 'recipe-find-in-code'], lesson: 'm22l1', page: 'routines-transact-sql' });

  IS({ id: 'is-parameters', title: 'INFORMATION_SCHEMA.PARAMETERS', aka: ['параметры процедуры', 'PARAMETER_MODE'],
    short: 'Параметры процедур и функций',
    syntax: `SELECT SPECIFIC_NAME, ORDINAL_POSITION, PARAMETER_MODE, IS_RESULT,
       PARAMETER_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH
FROM INFORMATION_SCHEMA.PARAMETERS`,
    params: [
      ['PARAMETER_MODE', '<code>IN</code> — входной, <code>INOUT</code> — параметр <code>OUTPUT</code>, <code>OUT</code> — результат функции'],
      ['IS_RESULT', '<code>YES</code> — это возвращаемое значение функции'],
      ['PARAMETER_NAME', 'имя вместе с <code>@</code>']
    ],
    examples: [
      { h: 'Параметры всех процедур', setup: 'CREATE PROCEDURE dbo.LoansByCity @City nvarchar(50), @Total decimal(18, 2) OUTPUT AS SELECT @Total = SUM(l.Amount) FROM dbo.Loans l JOIN dbo.Clients c ON c.ClientID = l.ClientID WHERE c.City = @City;', sql: `SELECT SPECIFIC_NAME, PARAMETER_NAME, PARAMETER_MODE, DATA_TYPE
FROM INFORMATION_SCHEMA.PARAMETERS
ORDER BY SPECIFIC_NAME, ORDINAL_POSITION;` },
      { h: 'То же самое через sys.parameters', write: true, setup: 'CREATE PROCEDURE dbo.LoansByCity @City nvarchar(50), @Total decimal(18, 2) OUTPUT AS SELECT @Total = SUM(l.Amount) FROM dbo.Loans l JOIN dbo.Clients c ON c.ClientID = l.ClientID WHERE c.City = @City;', sql: `SELECT OBJECT_NAME(object_id) AS ProcName, name, TYPE_NAME(system_type_id) AS TypeName,
    IIF(is_output = 1, 'INOUT', 'IN') AS Mode
FROM sys.parameters
ORDER BY ProcName, parameter_id;` }
    ],
    see: ['sys-parameters', 'is-routines', 'procedure-parameters'], lesson: 'm22l2', page: 'parameters-transact-sql' });

  IS({ id: 'is-table-constraints', title: 'INFORMATION_SCHEMA.TABLE_CONSTRAINTS', aka: ['ключи таблицы', 'ограничения таблицы', 'есть ли первичный ключ'],
    short: 'Ключи и проверки таблиц: первичные, внешние, уникальные, CHECK',
    syntax: 'SELECT CONSTRAINT_SCHEMA, CONSTRAINT_NAME, TABLE_SCHEMA, TABLE_NAME, CONSTRAINT_TYPE\nFROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS',
    params: [['CONSTRAINT_TYPE', '<code>PRIMARY KEY</code>, <code>FOREIGN KEY</code>, <code>UNIQUE</code>, <code>CHECK</code>. Значений по умолчанию здесь нет']],
    examples: [
      { h: 'Сколько ограничений у каждой таблицы', sql: `SELECT TABLE_NAME,
    SUM(IIF(CONSTRAINT_TYPE = 'PRIMARY KEY', 1, 0)) AS PK,
    SUM(IIF(CONSTRAINT_TYPE = 'FOREIGN KEY', 1, 0)) AS FK
FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
GROUP BY TABLE_NAME
ORDER BY TABLE_NAME;` },
      { h: 'Таблицы без первичного ключа', sql: `SELECT t.TABLE_NAME
FROM INFORMATION_SCHEMA.TABLES t
LEFT JOIN INFORMATION_SCHEMA.TABLE_CONSTRAINTS c
    ON c.TABLE_SCHEMA = t.TABLE_SCHEMA AND c.TABLE_NAME = t.TABLE_NAME
   AND c.CONSTRAINT_TYPE = 'PRIMARY KEY'
WHERE t.TABLE_TYPE = 'BASE TABLE' AND c.CONSTRAINT_NAME IS NULL;` }
    ],
    see: ['is-key-column-usage', 'sys-key-constraints', 'sys-default-constraints', 'primary-key'], lesson: 'm19l1', page: 'table-constraints-transact-sql' });

  IS({ id: 'is-key-column-usage', title: 'INFORMATION_SCHEMA.KEY_COLUMN_USAGE', aka: ['столбцы первичного ключа', 'по каким столбцам ключ'],
    short: 'Столбцы первичных, внешних и уникальных ключей',
    syntax: 'SELECT CONSTRAINT_NAME, TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, ORDINAL_POSITION\nFROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE',
    params: [['ORDINAL_POSITION', 'место столбца в ключе. У составного ключа их несколько']],
    examples: [
      { h: 'Первичный ключ каждой таблицы', sql: `SELECT k.TABLE_NAME, k.COLUMN_NAME, k.ORDINAL_POSITION
FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
JOIN INFORMATION_SCHEMA.TABLE_CONSTRAINTS c
    ON c.CONSTRAINT_NAME = k.CONSTRAINT_NAME AND c.TABLE_NAME = k.TABLE_NAME
WHERE c.CONSTRAINT_TYPE = 'PRIMARY KEY'
ORDER BY k.TABLE_NAME, k.ORDINAL_POSITION;` },
      { h: 'Составные ключи', write: true, setup: 'CREATE TABLE BranchPlans (BranchID int NOT NULL, PlanMonth date NOT NULL, Amount decimal(18, 2) NOT NULL, CONSTRAINT PK_BranchPlans PRIMARY KEY (BranchID, PlanMonth));', sql: `SELECT TABLE_NAME, CONSTRAINT_NAME,
    STRING_AGG(COLUMN_NAME, ', ') WITHIN GROUP (ORDER BY ORDINAL_POSITION) AS KeyColumns
FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
GROUP BY TABLE_NAME, CONSTRAINT_NAME
HAVING COUNT(*) > 1;` }
    ],
    see: ['is-table-constraints', 'sys-index-columns', 'sys-foreign-key-columns'], lesson: 'm19l1', page: 'key-column-usage-transact-sql' });

  IS({ id: 'is-referential-constraints', title: 'INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS', aka: ['внешние ключи', 'на какой ключ ссылается', 'DELETE_RULE'],
    short: 'Внешние ключи: на какой ключ ссылаются и что делают при удалении',
    syntax: `SELECT CONSTRAINT_NAME, UNIQUE_CONSTRAINT_NAME,
       MATCH_OPTION, UPDATE_RULE, DELETE_RULE
FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS`,
    params: [
      ['UNIQUE_CONSTRAINT_NAME', 'первичный или уникальный ключ главной таблицы'],
      ['UPDATE_RULE, DELETE_RULE', '<code>NO ACTION</code>, <code>CASCADE</code>, <code>SET NULL</code>, <code>SET DEFAULT</code>'],
      ['MATCH_OPTION', 'всегда <code>SIMPLE</code>: строка с <code>NULL</code> в столбце ключа не проверяется']
    ],
    examples: [
      { h: 'Дочерняя и главная таблица', sql: `SELECT r.CONSTRAINT_NAME, ch.TABLE_NAME AS ChildTable, ch.COLUMN_NAME AS ChildColumn,
    pr.TABLE_NAME AS ParentTable, r.DELETE_RULE
FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE ch ON ch.CONSTRAINT_NAME = r.CONSTRAINT_NAME
JOIN INFORMATION_SCHEMA.TABLE_CONSTRAINTS pr ON pr.CONSTRAINT_NAME = r.UNIQUE_CONSTRAINT_NAME
ORDER BY ChildTable;` },
      { h: 'Ключи с каскадным удалением', write: true, setup: 'CREATE TABLE ClientNotes (NoteID int NOT NULL PRIMARY KEY, ClientID int NOT NULL CONSTRAINT FK_Notes_Clients REFERENCES Clients (ClientID) ON DELETE CASCADE);', sql: `SELECT CONSTRAINT_NAME, DELETE_RULE
FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS
WHERE DELETE_RULE <> 'NO ACTION';`, note: 'Удалите клиента — его заметки исчезнут молча. О таких ключах лучше знать заранее.' }
    ],
    see: ['sys-foreign-keys', 'recipe-foreign-keys', 'foreign-key'], lesson: 'm19l2', page: 'referential-constraints-transact-sql' });

  IS({ id: 'is-check-constraints', title: 'INFORMATION_SCHEMA.CHECK_CONSTRAINTS', aka: ['проверки CHECK', 'CHECK_CLAUSE'],
    short: 'Проверки CHECK и текст их условий',
    syntax: 'SELECT CONSTRAINT_SCHEMA, CONSTRAINT_NAME, CHECK_CLAUSE\nFROM INFORMATION_SCHEMA.CHECK_CONSTRAINTS',
    params: [['CHECK_CLAUSE', 'условие']],
    body: '<p>Имени таблицы здесь нет — его берут из <code>TABLE_CONSTRAINTS</code>. Не видно и того, отключена ли проверка.</p>',
    examples: [
      { h: 'Проверки вместе с таблицей', write: true, setup: "ALTER TABLE Loans ADD CONSTRAINT CK_Loans_Amount CHECK (Amount > 0), CONSTRAINT CK_Loans_Term CHECK (TermMonths BETWEEN 1 AND 360);", sql: `SELECT t.TABLE_NAME, c.CONSTRAINT_NAME, c.CHECK_CLAUSE
FROM INFORMATION_SCHEMA.CHECK_CONSTRAINTS c
JOIN INFORMATION_SCHEMA.TABLE_CONSTRAINTS t ON t.CONSTRAINT_NAME = c.CONSTRAINT_NAME
ORDER BY c.CONSTRAINT_NAME;` },
      { h: 'Где проверок нет совсем', sql: `SELECT t.TABLE_NAME
FROM INFORMATION_SCHEMA.TABLES t
WHERE t.TABLE_TYPE = 'BASE TABLE'
  AND NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS c
                  WHERE c.TABLE_NAME = t.TABLE_NAME AND c.CONSTRAINT_TYPE = 'CHECK')
ORDER BY t.TABLE_NAME;` }
    ],
    see: ['sys-check-constraints', 'check-constraint', 'is-table-constraints'], lesson: 'm19l3', page: 'check-constraints-transact-sql' });

  IS({ id: 'is-schemata', title: 'INFORMATION_SCHEMA.SCHEMATA', aka: ['список схем', 'владелец схемы'],
    short: 'Схемы базы и их владельцы',
    syntax: 'SELECT CATALOG_NAME, SCHEMA_NAME, SCHEMA_OWNER\nFROM INFORMATION_SCHEMA.SCHEMATA',
    params: [
      ['SCHEMA_NAME', 'имя схемы'],
      ['SCHEMA_OWNER', 'имя владельца — сразу словом, без <code>USER_NAME</code>']
    ],
    examples: [
      { h: 'Схемы и таблицы в них', write: true, setup: `CREATE SCHEMA archive;
GO
CREATE TABLE archive.Loans2024 (LoanID int NOT NULL PRIMARY KEY, Amount decimal(18, 2) NOT NULL);`, sql: `SELECT s.SCHEMA_NAME, s.SCHEMA_OWNER, COUNT(t.TABLE_NAME) AS Tables
FROM INFORMATION_SCHEMA.SCHEMATA s
LEFT JOIN INFORMATION_SCHEMA.TABLES t ON t.TABLE_SCHEMA = s.SCHEMA_NAME
GROUP BY s.SCHEMA_NAME, s.SCHEMA_OWNER
ORDER BY s.SCHEMA_NAME;`, note: 'На сервере в списке будут ещё схемы встроенных ролей: db_owner, db_datareader и другие.' },
      { h: 'Создать схему, если её нет', write: true, sql: `IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = N'report')
    EXEC (N'CREATE SCHEMA report');
SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = N'report';`, note: 'CREATE SCHEMA должна быть первой в пакете, поэтому внутри IF её выполняют через EXEC.' }
    ],
    see: ['sys-schemas', 'create-schema'], lesson: 'm20l3', page: 'schemata-transact-sql' });

  /* ---------- Процедуры-справки ---------- */
  SP({ id: 'sp-help', title: 'sp_help', aka: ['описание таблицы', 'структура таблицы', 'Alt+F1', 'что за таблица'],
    short: 'Всё о таблице сразу: столбцы, IDENTITY, индексы, ограничения',
    syntax: "EXEC sp_help                      -- список объектов базы\nEXEC sp_help 'схема.объект'       -- один объект",
    params: [
      ['1-й результат', 'имя, владелец, тип, дата создания'],
      ['2-й', 'столбцы: тип, длина <b>в байтах</b>, можно ли <code>NULL</code>'],
      ['3-й и 4-й', 'автонумерация и столбец <code>ROWGUIDCOL</code>'],
      ['5-й', 'файловая группа'],
      ['6-й и 7-й', 'индексы и ограничения'],
      ['8-й', 'кто ссылается на таблицу внешним ключом']
    ],
    body: '<p>В SSMS выделите имя таблицы и нажмите <b>Alt+F1</b> — выполнится эта процедура. Имя со схемой, например <code>dbo.Loans</code>, выделяйте вместе с кавычками, иначе будет ошибка синтаксиса.</p>',
    examples: [
      { h: 'Таблица', sql: `EXEC sp_help 'dbo.CurrencyRates';` },
      { h: 'Процедура: её параметры', write: true, setup: 'CREATE PROCEDURE dbo.GetClient @ClientID int, @WithLoans bit = 0 AS SELECT * FROM dbo.Clients WHERE ClientID = @ClientID;', sql: `EXEC sp_help 'dbo.GetClient';` }
    ],
    tips: ['Результат — несколько разных таблиц, поэтому сохранить его через <code>INSERT … EXEC</code> нельзя. Для отчёта берите <code>sys.columns</code>.'],
    see: ['sp-helpindex', 'sp-helptext', 'sp-helpconstraint', 'sys-columns'], lesson: 'm18l4', page: 'sp-help-transact-sql' });

  SP({ id: 'sp-helptext', title: 'sp_helptext', aka: ['показать текст процедуры', 'код представления', 'исходник триггера'],
    short: 'Печатает текст процедуры, функции, представления, триггера',
    syntax: "EXEC sp_helptext [@objname =] 'схема.имя'\n    [, [@columnname =] 'вычисляемый_столбец']",
    params: [
      ['@objname', 'имя объекта в текущей базе'],
      ['@columnname', 'вычисляемый столбец таблицы, чью формулу показать']
    ],
    body: '<p>Возвращает столбец <code>Text</code>, по строке на строку кода. Длинные строки режутся по 255 знаков, поэтому скопированный код может не запуститься.</p>',
    examples: [
      { h: 'Текст представления', write: true, setup: `CREATE VIEW dbo.vOverdue
AS
SELECT l.LoanID, c.LastName, l.Amount, l.DaysOverdue
FROM dbo.Loans l
JOIN dbo.Clients c ON c.ClientID = l.ClientID
WHERE l.Status = N'Просрочен';`, sql: `EXEC sp_helptext 'dbo.vOverdue';` },
      { h: 'Объекта нет', expectError: true, sql: `EXEC sp_helptext 'dbo.NoSuchProc';` }
    ],
    tips: ['Нужен код целиком — <code>SELECT OBJECT_DEFINITION(OBJECT_ID(\'dbo.vOverdue\'))</code> или правая кнопка → «Создать скрипт» в SSMS.', 'Объект создан <code>WITH ENCRYPTION</code> — текста не покажет никто.'],
    see: ['sys-sql-modules', 'object-source'], lesson: 'm22l1', page: 'sp-helptext-transact-sql' });

  SP({ id: 'sp-helpindex', title: 'sp_helpindex', aka: ['индексы таблицы', 'показать индексы'],
    short: 'Индексы таблицы и столбцы их ключей',
    syntax: "EXEC sp_helpindex 'схема.таблица'",
    params: [
      ['index_name', 'имя'],
      ['index_description', 'кластеризованный или нет, уникальный ли, файловая группа'],
      ['index_keys', 'столбцы ключа. Минус в скобках <code>(-)</code> — сортировка по убыванию']
    ],
    examples: [
      { h: 'Индексы кредитов', write: true, setup: `CREATE INDEX IX_Loans_Client ON Loans (ClientID, IssueDate DESC) INCLUDE (Amount);`, sql: `EXEC sp_helpindex 'dbo.Loans';` },
      { h: 'Таблица без индексов', sql: `EXEC sp_helpindex 'dbo.CurrencyRates';` }
    ],
    tips: ['Столбцов <code>INCLUDE</code> и условия фильтра здесь не видно. Полный состав даёт запрос к <code>sys.index_columns</code>.'],
    see: ['sys-indexes', 'sys-index-columns', 'create-index'], lesson: 'm25l4', page: 'sp-helpindex-transact-sql' });

  SP({ id: 'sp-helpconstraint', title: 'sp_helpconstraint, sp_fkeys, sp_pkeys', aka: ['ограничения таблицы', 'кто ссылается на таблицу', 'внешние ключи таблицы'],
    short: 'Ограничения таблицы и таблицы, которые на неё ссылаются',
    syntax: "EXEC sp_helpconstraint 'схема.таблица'      -- все ограничения\nEXEC sp_pkeys 'таблица'                     -- столбцы первичного ключа\nEXEC sp_fkeys @pktable_name = 'таблица'     -- кто ссылается на таблицу\nEXEC sp_fkeys @fktable_name = 'таблица'     -- на кого ссылается она",
    params: [
      ['sp_helpconstraint', 'полное имя со схемой. Показывает тип, действие при удалении, включено ли'],
      ['sp_pkeys, sp_fkeys', 'имя таблицы <b>без</b> схемы; схема — в отдельном параметре']
    ],
    examples: [
      { h: 'Кто ссылается на Accounts', sql: `EXEC sp_fkeys @pktable_name = N'Accounts';` },
      { h: 'Все ограничения таблицы', sql: `EXEC sp_helpconstraint 'dbo.Loans';` }
    ],
    see: ['sys-foreign-keys', 'recipe-foreign-keys', 'sp-help'], lesson: 'm19l2', page: 'sp-helpconstraint-transact-sql' });

  SP({ id: 'sp-spaceused', title: 'sp_spaceused', aka: ['размер таблицы', 'размер базы', 'сколько места занимает', 'reserved data index_size'],
    short: 'Сколько места занимает база или одна таблица',
    syntax: "EXEC sp_spaceused                         -- вся база\nEXEC sp_spaceused 'схема.таблица'         -- одна таблица\n    [, @updateusage = 'TRUE']",
    params: [
      ['database_size', 'размер файлов данных и журнала вместе'],
      ['unallocated space', 'место в файлах данных, ещё не отданное объектам'],
      ['reserved', 'сколько места закреплено за объектом: data + index_size + unused'],
      ['data', 'сами строки'],
      ['index_size', 'индексы'],
      ['unused', 'закреплено, но ещё не занято'],
      ["@updateusage = 'TRUE'", 'сначала пересчитать место (<code>DBCC UPDATEUSAGE</code>). На большой таблице долго']
    ],
    examples: [
      { h: 'Одна таблица', sql: `EXEC sp_spaceused 'dbo.Transactions';` },
      { h: 'Вся база', sql: `EXEC sp_spaceused;`, note: 'Два результата: размер файлов и то, чем занято место.' },
      { h: 'Насколько таблицу увеличит индекс', write: true, sql: `CREATE INDEX IX_Tr_Account ON Transactions (AccountID) INCLUDE (TransDate, Amount);
EXEC sp_spaceused 'dbo.Transactions';` }
    ],
    tips: ['Все таблицы сразу, отсортированные по размеру, — рецепт «Размер всех таблиц».', 'Число строк здесь примерное, как в <code>sys.partitions</code>.'],
    see: ['recipe-table-sizes', 'sys-partitions', 'sys-database-files', 'disk-full'], lesson: 'm31l2', page: 'sp-spaceused-transact-sql' });

  SP({ id: 'sp-who2', title: 'sp_who2', aka: ['кто подключён', 'BlkBy', 'кто блокирует', 'sp_who', 'активные сеансы'],
    short: 'Кто подключён к серверу, что делает и кто его держит',
    syntax: "EXEC sp_who2                 -- все сеансы\nEXEC sp_who2 'active'        -- без тех, кто ждёт следующую команду\nEXEC sp_who2 57              -- один сеанс",
    params: [
      ['SPID', 'номер сеанса. До 50 — обычно служебные'],
      ['Status', '<code>sleeping</code> — ждёт команду, <code>RUNNABLE</code> — ждёт процессор, <code>SUSPENDED</code> — ждёт блокировку или диск'],
      ['BlkBy', 'номер сеанса, который не даёт работать. Точка — никто не мешает'],
      ['Command', 'что выполняется'],
      ['CPUTime, DiskIO', 'потрачено за всё время сеанса'],
      ['LastBatch', 'когда пришла последняя команда']
    ],
    body: '<p>Процедура <code>sp_who2</code> есть на каждом сервере, но в документации Microsoft её нет: описана только старая <code>sp_who</code>. Быстрый взгляд она даёт отлично, а для разбора лучше <code>sys.dm_exec_requests</code>: там видны текст запроса и вид ожидания.</p>',
    examples: [
      { h: 'Кто работает сейчас', sql: `EXEC sp_who2 'active';`, note: 'Сеанс 61 ждёт сеанс 58, а 63 ждёт 61. Виноват первый в цепочке.' },
      { h: 'Один сеанс', sql: `EXEC sp_who2 58;`, note: 'Статус sleeping — и всё равно всех держит: открыл транзакцию и ушёл.' }
    ],
    tips: ['Без права <code>VIEW SERVER STATE</code> (с SQL Server 2022 — <code>VIEW SERVER PERFORMANCE STATE</code>) вы увидите только свой сеанс.'],
    see: ['dm-exec-requests', 'dm-exec-sessions', 'recipe-blocking', 'kill'], lesson: 'm31l3', page: 'sp-who-transact-sql' });

  SP({ id: 'sp-columns', title: 'sp_columns, sp_tables', aka: ['столбцы таблицы', 'список таблиц процедурой', 'ODBC каталог'],
    short: 'Столбцы и таблицы в том виде, как их запрашивают драйверы ODBC',
    syntax: "EXEC sp_columns @table_name = 'таблица'\n    [, @table_owner = 'схема'] [, @column_name = 'столбец']\n\nEXEC sp_tables [@table_name = 'шаблон'] [, @table_owner = 'схема']\n    [, @table_type = \"'TABLE'\"]",
    params: [
      ['@table_name', 'имя без схемы. Можно шаблон: <code>\'Loan%\'</code>'],
      ['@table_owner', 'схема'],
      ['PRECISION, LENGTH', 'длина в символах и в байтах'],
      ['NULLABLE', '1 — разрешён <code>NULL</code>']
    ],
    examples: [
      { h: 'Столбцы', sql: `EXEC sp_columns @table_name = N'Branches';` },
      { h: 'Таблицы по началу имени', sql: `EXEC sp_tables @table_name = N'Loan%';` }
    ],
    tips: ['Для своих запросов удобнее <code>INFORMATION_SCHEMA.COLUMNS</code>: те же сведения, но их можно отбирать и соединять.'],
    see: ['is-columns', 'sys-columns', 'sp-help'], lesson: 'm15l1', page: 'sp-columns-transact-sql' });
})();
