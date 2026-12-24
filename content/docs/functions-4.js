/* Справочник, раздел «Функции», часть 4: объекты базы, сервер, сеанс, ошибки.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js functions */
DOCS.add([
  /* ---------- объекты базы ---------- */
  {
    id: 'object-id', cat: 'functions', title: 'OBJECT_ID', aka: ['номер объекта', 'есть ли таблица', 'проверить существование', 'существует ли процедура'],
    short: 'Номер объекта базы по имени; NULL — такого объекта нет',
    syntax: "OBJECT_ID('[база.][схема.]имя' [, 'вид'])",
    params: [
      ["'U'", 'таблица'],
      ["'V'", 'представление'],
      ["'P'", 'процедура'],
      ["'FN', 'IF', 'TF'", 'функция: скалярная, встроенная табличная, многооператорная табличная'],
      ["'TR'", 'триггер'],
      ["'tempdb..#имя'", 'временная таблица: её ищут в базе <code>tempdb</code>']
    ],
    body: '<p><code>NULL</code> возвращается и тогда, когда объект есть, но у вас нет на него прав. Для триггера базы и для индекса функция не подходит.</p>',
    examples: [
      { h: 'Что из этого есть в базе', sql: `SELECT v.Name, OBJECT_ID(v.Name) AS Id, IIF(OBJECT_ID(v.Name, 'U') IS NULL, N'нет', N'есть') AS IsTable
FROM (VALUES ('dbo.Clients'), ('dbo.Loans'), ('dbo.Payments')) v(Name);` },
      { h: 'Удалить временную таблицу, если осталась', sql: `IF OBJECT_ID('tempdb..#t') IS NOT NULL DROP TABLE #t;
SELECT City, COUNT(*) AS Cnt INTO #t FROM Clients GROUP BY City;
SELECT COUNT(*) AS Cities FROM #t;`, note: 'С SQL Server 2016 короче: DROP TABLE IF EXISTS #t.' }
    ],
    see: ['object-name', 'objectproperty', 'err-208', 'err-2714'], lesson: 'm18l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/object-id-transact-sql'
  },
  {
    id: 'object-name', cat: 'functions', title: 'OBJECT_NAME, OBJECT_SCHEMA_NAME', aka: ['имя объекта по номеру', 'имя таблицы по id', 'object_id в имя'],
    short: 'Имя объекта и его схемы по номеру',
    syntax: 'OBJECT_NAME(номер [, номер_базы])\nOBJECT_SCHEMA_NAME(номер [, номер_базы])',
    body: '<p>Служебные представления хранят номера, а не имена. Эти функции превращают <code>object_id</code> в понятное имя и избавляют от лишнего соединения с <code>sys.objects</code>.</p>',
    examples: [
      { h: 'Где есть столбец ClientID', sql: `SELECT OBJECT_SCHEMA_NAME(object_id) AS SchemaName, OBJECT_NAME(object_id) AS TableName, name
FROM sys.columns
WHERE name = 'ClientID'
ORDER BY TableName;` },
      { h: 'Кто на кого ссылается', sql: `SELECT name AS ForeignKey, OBJECT_NAME(parent_object_id) AS FromTable,
    OBJECT_NAME(referenced_object_id) AS ToTable
FROM sys.foreign_keys
ORDER BY FromTable, ToTable;` }
    ],
    tips: ['Номер из чужой базы без второго параметра даст <code>NULL</code> или, хуже, имя другого объекта.'],
    see: ['object-id', 'object-source', 'schema-name'], lesson: 'm15l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/object-name-transact-sql'
  },
  {
    id: 'objectproperty', cat: 'functions', title: 'OBJECTPROPERTY, OBJECTPROPERTYEX', aka: ['свойства объекта', 'есть ли первичный ключ', 'таблица или представление'],
    short: 'Свойства объекта: есть ли ключ, таблица это или процедура',
    syntax: "OBJECTPROPERTY(номер, 'свойство')      -- int\nOBJECTPROPERTYEX(номер, 'свойство')    -- sql_variant, свойств больше",
    params: [
      ['IsTable, IsView, IsProcedure', 'вид объекта: 1 — да, 0 — нет'],
      ['TableHasPrimaryKey, TableHasClustIndex', 'есть ли первичный ключ, кластеризованный индекс'],
      ['TableHasIdentity', 'есть ли автонумерация'],
      ['OwnerId, SchemaId', 'номер владельца, номер схемы'],
      ['неизвестное свойство', 'вернёт <code>NULL</code>, ошибки не будет']
    ],
    examples: [
      { h: 'Таблицы без первичного ключа', sql: `SELECT name, OBJECTPROPERTY(object_id, 'TableHasPrimaryKey') AS HasPk
FROM sys.tables
ORDER BY HasPk, name;` },
      { h: 'Что это за объект', sql: `SELECT OBJECTPROPERTY(OBJECT_ID('dbo.Clients'), 'IsTable') AS IsTable,
    OBJECTPROPERTY(OBJECT_ID('dbo.Clients'), 'IsView') AS IsView,
    OBJECTPROPERTY(OBJECT_ID('dbo.Nothing'), 'IsTable') AS Missing;` }
    ],
    tips: ['Свойства всех таблиц сразу удобнее смотреть в <code>sys.tables</code>, <code>sys.indexes</code>, <code>sys.columns</code>.'],
    see: ['object-id', 'columnproperty', 'databasepropertyex'], lesson: 'm18l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/objectproperty-transact-sql'
  },
  {
    id: 'columnproperty', cat: 'functions', title: 'COL_LENGTH, COL_NAME, COLUMNPROPERTY', aka: ['есть ли столбец', 'длина столбца', 'свойства столбца', 'IsIdentity'],
    short: 'Сведения о столбце: есть ли он, какой длины, допускает ли NULL',
    syntax: "COL_LENGTH('таблица', 'столбец')                   -- байт; NULL: столбца нет\nCOL_NAME(номер_таблицы, номер_столбца)\nCOLUMNPROPERTY(номер_таблицы, 'столбец', 'свойство')",
    params: [
      ['COL_LENGTH', 'длина в байтах: у <code>nvarchar(50)</code> — 100, у <code>max</code>-типов — −1'],
      ['AllowsNull', 'допускает ли <code>NULL</code>'],
      ['IsIdentity, IsComputed', 'автонумерация, вычисляемый столбец'],
      ['ColumnId', 'номер столбца']
    ],
    examples: [
      { h: 'Свойства столбцов', sql: `SELECT COL_LENGTH('dbo.Clients', 'LastName') AS Bytes,
    COL_NAME(OBJECT_ID('dbo.Clients'), 2) AS SecondColumn,
    COLUMNPROPERTY(OBJECT_ID('dbo.Clients'), 'Email', 'AllowsNull') AS EmailNull;` },
      { h: 'Добавить столбец, если его ещё нет', write: true, sql: `IF COL_LENGTH('dbo.Clients', 'Notes') IS NULL
    ALTER TABLE dbo.Clients ADD Notes nvarchar(200) NULL;
SELECT COL_LENGTH('dbo.Clients', 'Notes') AS Bytes;` }
    ],
    tips: ['Столбец, добавленный через <code>ALTER TABLE</code>, в том же пакете ещё не виден запросам. Поставьте <code>GO</code> между ними.'],
    see: ['object-id', 'objectproperty', 'type-name'], lesson: 'm18l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/columnproperty-transact-sql'
  },
  {
    id: 'schema-name', cat: 'functions', title: 'SCHEMA_NAME, SCHEMA_ID', aka: ['имя схемы', 'моя схема по умолчанию'],
    short: 'Имя схемы по номеру и номер по имени; без параметра — ваша схема по умолчанию',
    syntax: "SCHEMA_NAME([номер])\nSCHEMA_ID(['имя'])",
    examples: [
      { h: 'Таблицы со схемами', sql: `SELECT SCHEMA_NAME() AS MySchema, SCHEMA_NAME(schema_id) AS SchemaName, name
FROM sys.tables
ORDER BY name;` },
      { h: 'Есть ли схема', sql: `SELECT SCHEMA_ID('dbo') AS Dbo, SCHEMA_ID('reports') AS Reports;` }
    ],
    tips: ['Свою схему по умолчанию назначает администратор: <code>ALTER USER aigul WITH DEFAULT_SCHEMA = reports</code>. Без схемы в имени сервер ищет сначала в ней, потом в <code>dbo</code>.'],
    see: ['object-name', 'user-name'], lesson: 'm20l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/schema-name-transact-sql'
  },
  {
    id: 'db-name', cat: 'functions', title: 'DB_NAME, DB_ID', aka: ['имя базы', 'в какой я базе', 'номер базы', 'ORIGINAL_DB_NAME'],
    short: 'Имя базы по номеру и номер по имени; без параметра — текущая база',
    syntax: "DB_NAME([номер])\nDB_ID(['имя'])\nORIGINAL_DB_NAME()    -- база, указанная при подключении",
    params: [['результат', '<code>NULL</code>, если такой базы нет'], ['1–4', 'номера системных баз: <code>master</code>, <code>tempdb</code>, <code>model</code>, <code>msdb</code>']],
    examples: [
      { h: 'Где я', sql: `SELECT DB_NAME() AS CurrentDb, DB_ID() AS Id, DB_ID('master') AS MasterId, DB_ID('NoSuchDb') AS Missing;` },
      { h: 'Предохранитель в опасном сценарии', expectError: true, sql: `IF DB_NAME() <> N'BankTest'
    THROW 50001, N'Сценарий только для тестовой базы', 1;
PRINT N'Дальше — очистка таблиц';` }
    ],
    tips: ['Перед <code>DELETE</code> и <code>DROP</code> в чужом сценарии проверьте <code>DB_NAME()</code>: выполнить его не в той базе — самая дорогая ошибка новичка.'],
    see: ['object-id', 'databasepropertyex', 'err-911'], lesson: 'm28l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/db-name-transact-sql'
  },
  {
    id: 'databasepropertyex', cat: 'functions', title: 'DATABASEPROPERTYEX', aka: ['свойства базы', 'модель восстановления', 'сортировка базы', 'база только для чтения'],
    short: 'Один параметр базы: модель восстановления, состояние, сортировка',
    syntax: "DATABASEPROPERTYEX('база', 'свойство')",
    params: [
      ['Recovery', '<code>FULL</code>, <code>SIMPLE</code> или <code>BULK_LOGGED</code>'],
      ['Status', '<code>ONLINE</code>, <code>RESTORING</code>, <code>SUSPECT</code>…'],
      ['Collation', 'сортировка базы'],
      ['Updateability', '<code>READ_WRITE</code> или <code>READ_ONLY</code>'],
      ['LastGoodCheckDbTime', 'когда последний раз успешно прошла проверка <code>DBCC CHECKDB</code>. С SQL Server 2016 SP2']
    ],
    examples: [
      { h: 'Паспорт базы', sql: `SELECT DATABASEPROPERTYEX('Bank', 'Recovery') AS Recovery,
    DATABASEPROPERTYEX('Bank', 'Collation') AS Collation,
    DATABASEPROPERTYEX('Bank', 'LastGoodCheckDbTime') AS LastCheck;` }
    ],
    tips: ['Все параметры всех баз сразу — в <code>sys.databases</code>.'],
    see: ['serverproperty', 'db-name', 'collation'], lesson: 'm28l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/databasepropertyex-transact-sql'
  },
  {
    id: 'type-name', cat: 'functions', title: 'TYPE_NAME, TYPE_ID, TYPEPROPERTY', aka: ['имя типа по номеру', 'номер типа'],
    short: 'Имя типа данных по номеру и номер по имени',
    syntax: "TYPE_NAME(номер)\nTYPE_ID('[схема.]имя')\nTYPEPROPERTY('тип', 'Precision' | 'Scale' | 'AllowsNull')",
    examples: [
      { h: 'Типы столбцов таблицы', sql: `SELECT column_id, name, TYPE_NAME(user_type_id) AS TypeName, max_length, is_nullable
FROM sys.columns
WHERE object_id = OBJECT_ID('dbo.Loans')
ORDER BY column_id;` },
      { h: 'Есть ли такой тип', sql: `SELECT TYPE_ID('nvarchar') AS Nv, TYPE_ID('dbo.PhoneNumber') AS OwnType, TYPE_NAME(56) AS T56;` }
    ],
    tips: ['Для <code>nvarchar</code> столбец <code>max_length</code> показывает байты: 100 — это <code>nvarchar(50)</code>, −1 — <code>nvarchar(max)</code>.'],
    see: ['columnproperty', 'object-id', 'sql-variant-property'], lesson: 'm18l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/type-name-transact-sql'
  },
  {
    id: 'indexproperty', cat: 'functions', title: 'INDEX_COL, INDEXPROPERTY, INDEXKEY_PROPERTY', aka: ['столбец индекса', 'свойства индекса'],
    short: 'Сведения об индексе: какие столбцы, уникальный ли, какая глубина',
    syntax: "INDEX_COL('таблица', номер_индекса, номер_столбца)\nINDEXPROPERTY(номер_таблицы, 'индекс', 'IsUnique' | 'IsClustered' | 'IndexDepth' | …)\nINDEXKEY_PROPERTY(номер_таблицы, номер_индекса, номер_столбца, 'IsDescending' | 'ColumnId')",
    body: '<p>В новом коде удобнее представления <code>sys.indexes</code> и <code>sys.index_columns</code>: все индексы видны сразу.</p>',
    examples: [
      { h: 'Функцией', noRun: true, sql: `SELECT INDEX_COL('dbo.Clients', 1, 1) AS FirstKeyColumn,
    INDEXPROPERTY(OBJECT_ID('dbo.Clients'), 'PK_Clients', 'IndexDepth') AS Depth;` },
      { h: 'То же через представления', sql: `SELECT i.name, i.type_desc, i.is_unique, COL_NAME(c.object_id, c.column_id) AS ColumnName
FROM sys.indexes i
JOIN sys.index_columns c ON c.object_id = i.object_id AND c.index_id = i.index_id
WHERE i.object_id = OBJECT_ID('dbo.Clients')
ORDER BY i.index_id, c.key_ordinal;` }
    ],
    see: ['stats-date', 'objectproperty'], lesson: 'm25l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/indexproperty-transact-sql'
  },
  {
    id: 'stats-date', cat: 'functions', title: 'STATS_DATE', aka: ['когда обновляли статистику', 'старая статистика'],
    short: 'Когда последний раз обновляли статистику таблицы',
    syntax: 'STATS_DATE(номер_таблицы, номер_статистики)',
    body: '<p>По статистике сервер оценивает, сколько строк вернёт условие. Если она устарела, план запроса может оказаться плохим. <code>NULL</code> — статистику ещё не собирали.</p>',
    examples: [
      { h: 'Самая старая статистика', sql: `SELECT OBJECT_NAME(object_id) AS TableName, name AS StatsName,
    STATS_DATE(object_id, stats_id) AS Updated
FROM sys.stats
WHERE OBJECTPROPERTY(object_id, 'IsUserTable') = 1
ORDER BY Updated;` }
    ],
    see: ['indexproperty', 'option'], lesson: 'm25l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/stats-date-transact-sql'
  },
  {
    id: 'file-name', cat: 'functions', title: 'FILE_NAME, FILEPROPERTY, FILEGROUP_NAME', aka: ['файлы базы', 'сколько занято в файле', 'SpaceUsed', 'FILE_IDEX', 'FILEGROUP_ID'],
    short: 'Имена файлов и файловых групп, занятое место в файле',
    syntax: "FILE_NAME(номер)              FILE_IDEX('имя')\nFILEGROUP_NAME(номер)         FILEGROUP_ID('имя')\nFILEPROPERTY('имя файла', 'SpaceUsed')    -- страниц по 8 КБ",
    examples: [
      { h: 'Размер и свободное место в файлах базы', sql: `SELECT name, type_desc, size / 128 AS SizeMB,
    FILEPROPERTY(name, 'SpaceUsed') / 128 AS UsedMB,
    FILEGROUP_NAME(data_space_id) AS FileGroup
FROM sys.database_files;`, note: 'Размер хранится в страницах по 8 КБ: 128 страниц — это 1 МБ.' }
    ],
    tips: ['<code>FILEPROPERTY</code> работает только с файлами текущей базы. Сначала <code>USE</code>.'],
    see: ['databasepropertyex', 'err-9002'], lesson: 'm28l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/fileproperty-transact-sql'
  },
  {
    id: 'partition-number', cat: 'functions', title: '$PARTITION', aka: ['номер секции', 'в какую секцию попадёт строка'],
    short: 'Номер секции, в которую попадёт значение',
    syntax: '$PARTITION.функция_секционирования(значение)',
    examples: [
      { h: 'Строк в каждой секции', write: true, setup: `CREATE PARTITION FUNCTION pfMonths (datetime2(0)) AS RANGE RIGHT FOR VALUES ('20260801', '20260901', '20261001');
CREATE PARTITION SCHEME psMonths AS PARTITION pfMonths ALL TO ([PRIMARY]);
CREATE TABLE TransactionsArchive (TransactionID int NOT NULL, TransDate datetime2(0) NOT NULL, Amount decimal(18, 2) NOT NULL) ON psMonths (TransDate);
INSERT INTO TransactionsArchive SELECT TransactionID, TransDate, Amount FROM Transactions WHERE TransDate >= '20260701';`, sql: `SELECT $PARTITION.pfMonths(TransDate) AS PartitionNo, COUNT(*) AS Cnt, MIN(TransDate) AS FirstDate
FROM TransactionsArchive
GROUP BY $PARTITION.pfMonths(TransDate)
ORDER BY PartitionNo;` }
    ],
    tips: ['В условии <code>WHERE</code> пишите обычный отбор по столбцу секционирования, а не <code>$PARTITION</code>: сервер сам пропустит лишние секции.'],
    see: ['object-id', 'group-by'], lesson: 'm27l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/partition-transact-sql'
  },
  {
    id: 'ident-current', cat: 'functions', title: 'IDENT_CURRENT, IDENT_SEED, IDENT_INCR', aka: ['последний номер', 'какой id присвоен', 'текущее значение IDENTITY', 'номер новой строки', 'SCOPE_IDENTITY'],
    short: 'Последний выданный номер IDENTITY, его начало и шаг',
    syntax: "SCOPE_IDENTITY()             -- последний номер в этом сеансе и этой процедуре\n@@IDENTITY                   -- последний номер в сеансе, даже из триггера\nIDENT_CURRENT('таблица')     -- последний номер таблицы, кто бы его ни создал\nIDENT_SEED('таблица')        IDENT_INCR('таблица')",
    params: [
      ['SCOPE_IDENTITY()', 'обычно нужна именно она'],
      ['@@IDENTITY', 'если на таблице есть триггер, который вставляет строку в журнал, вернёт номер из журнала'],
      ['IDENT_CURRENT', 'между вашей вставкой и вызовом строку мог добавить кто-то другой']
    ],
    examples: [
      { h: 'Три функции после вставки', write: true, setup: 'CREATE TABLE Requests (RequestID int IDENTITY(100, 1) PRIMARY KEY, Txt nvarchar(50) NOT NULL);', sql: `INSERT INTO Requests (Txt) VALUES (N'Справка'), (N'Выписка');
SELECT SCOPE_IDENTITY() AS ScopeId, @@IDENTITY AS LastId, IDENT_CURRENT('Requests') AS TableId,
    IDENT_SEED('Requests') AS Seed, IDENT_INCR('Requests') AS Step;` },
      { h: 'Номера всех новых строк', write: true, setup: 'CREATE TABLE Requests (RequestID int IDENTITY(100, 1) PRIMARY KEY, Txt nvarchar(50) NOT NULL);', sql: `INSERT INTO Requests (Txt)
OUTPUT inserted.RequestID, inserted.Txt
VALUES (N'Справка'), (N'Выписка');` }
    ],
    tips: ['Вставили несколько строк — номера всех вернёт только <code>OUTPUT inserted.RequestID</code>.', 'Не вычисляйте следующий номер как <code>IDENT_CURRENT + 1</code> или <code>MAX + 1</code>: два человека одновременно получат одинаковый.'],
    see: ['scope-identity', 'next-value-for', 'rowcount', 'identity-function', 'newid', 'err-544'], lesson: 'm17l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/ident-current-transact-sql'
  },
  {
    id: 'identity-function', cat: 'functions', title: 'IDENTITY() в SELECT INTO', aka: ['пронумеровать при копировании', 'номер строки в новой таблице'],
    short: 'Добавляет столбец с автонумерацией в таблицу, которую создаёт SELECT … INTO',
    syntax: 'SELECT IDENTITY(тип [, начало, шаг]) AS имя, столбцы\nINTO новая_таблица\nFROM таблица;',
    params: [['где работает', 'только вместе с <code>INTO</code>. Это не то же самое, что свойство <code>IDENTITY</code> в <code>CREATE TABLE</code>']],
    examples: [
      { h: 'Копия с номерами строк', write: true, sql: `SELECT IDENTITY(int, 1, 1) AS RowNo, LastName, FirstName, City
INTO ClientsCopy
FROM Clients;

SELECT TOP (3) * FROM ClientsCopy ORDER BY RowNo;` },
      { h: 'Обычная замена — ROW_NUMBER', sql: `SELECT ROW_NUMBER() OVER (ORDER BY LastName, ClientID) AS RowNo, LastName, City
INTO #c
FROM Clients;
SELECT TOP (3) * FROM #c ORDER BY RowNo;`, note: 'Здесь порядок нумерации гарантирован.' }
    ],
    tips: ['Порядок номеров <code>IDENTITY()</code> с <code>ORDER BY</code> сервер не обещает. Важен порядок — нумеруйте через <code>ROW_NUMBER</code>.'],
    see: ['ident-current', 'row-number'], lesson: 'm17l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/identity-function-transact-sql'
  },

  /* ---------- сервер и сеанс ---------- */
  {
    id: 'serverproperty', cat: 'functions', title: 'SERVERPROPERTY, @@VERSION, @@SERVERNAME', aka: ['версия сервера', 'редакция', 'Enterprise или Standard', 'имя сервера', '@@SERVICENAME', 'какой SQL Server'],
    short: 'Версия, редакция, имя и настройки сервера',
    syntax: "SERVERPROPERTY('свойство')\n@@VERSION        -- всё одной строкой\n@@SERVERNAME     @@SERVICENAME",
    params: [
      ['ProductVersion', 'номер версии: 13 — 2016, 14 — 2017, 15 — 2019, 16 — 2022, 17 — 2025'],
      ['ProductLevel, ProductUpdateLevel', 'RTM или SP, номер накопительного обновления (CU)'],
      ['Edition, EngineEdition', 'редакция текстом и числом'],
      ['MachineName, InstanceName', 'имя компьютера и экземпляра. <code>NULL</code> — экземпляр по умолчанию'],
      ['Collation', 'сортировка сервера'],
      ['IsIntegratedSecurityOnly', '1 — вход только через Windows']
    ],
    examples: [
      { h: 'Что за сервер', sql: `SELECT SERVERPROPERTY('ProductVersion') AS Version, SERVERPROPERTY('Edition') AS Edition,
    SERVERPROPERTY('Collation') AS Collation, @@SERVERNAME AS ServerName;` },
      { h: 'Одной строкой', sql: `SELECT @@VERSION AS FullText;` }
    ],
    tips: ['Возвращает <code>sql_variant</code>. Для склейки с текстом приведите: <code>CAST(SERVERPROPERTY(\'Edition\') AS nvarchar(100))</code>.'],
    see: ['databasepropertyex', 'connectionproperty', 'sql-variant'], lesson: 'm28l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/serverproperty-transact-sql'
  },
  {
    id: 'user-name', cat: 'functions', title: 'USER_NAME, CURRENT_USER, SESSION_USER', aka: ['имя пользователя базы', 'кто я в базе', 'USER', 'USER_ID', 'DATABASE_PRINCIPAL_ID'],
    short: 'Под каким пользователем базы вы работаете',
    syntax: 'USER_NAME([номер])\nCURRENT_USER    SESSION_USER    USER     -- без скобок\nUSER_ID([имя])  DATABASE_PRINCIPAL_ID([имя])',
    params: [
      ['CURRENT_USER', 'пользователь, от чьего имени идёт код сейчас. Меняется после <code>EXECUTE AS</code>'],
      ['dbo', 'владелец базы. Так вы видны, если вошли администратором сервера']
    ],
    body: '<p>Не путайте пользователя базы с логином: логин пускает на сервер, пользователь — в базу. Имя логина покажет <code>SUSER_SNAME()</code>.</p>',
    examples: [
      { h: 'Пользователь и логин', sql: `SELECT CURRENT_USER AS DbUser, USER_NAME(1) AS FirstUser, SUSER_SNAME() AS LoginName;` }
    ],
    see: ['suser-sname', 'role-functions', 'schema-name'], lesson: 'm29l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/user-name-transact-sql'
  },
  {
    id: 'suser-sname', cat: 'functions', title: 'SUSER_SNAME, SYSTEM_USER, ORIGINAL_LOGIN', aka: ['имя логина', 'кто подключился', 'доменное имя', 'SUSER_NAME', 'SUSER_ID', 'SUSER_SID'],
    short: 'Имя логина — под кем вы вошли на сервер',
    syntax: 'SUSER_SNAME([sid])\nSYSTEM_USER          -- то же без скобок\nORIGINAL_LOGIN()     -- кто подключился на самом деле\nSUSER_ID([имя])   SUSER_SID([имя])',
    params: [
      ['ORIGINAL_LOGIN()', 'не меняется после <code>EXECUTE AS</code>. Для журнала изменений — самое честное имя'],
      ['вид имени', 'при входе через Windows — <code>ДОМЕН\\имя</code>']
    ],
    examples: [
      { h: 'Кто изменил строку', write: true, sql: `CREATE TABLE ChangeLog (
    LogID int IDENTITY PRIMARY KEY,
    Txt nvarchar(100) NOT NULL,
    ChangedBy nvarchar(128) NOT NULL DEFAULT ORIGINAL_LOGIN(),
    ChangedAt datetime2(0) NOT NULL DEFAULT SYSDATETIME()
);
INSERT INTO ChangeLog (Txt) VALUES (N'Изменена ставка');
SELECT Txt, ChangedBy FROM ChangeLog;` },
      { h: 'Все имена рядом', sql: `SELECT SUSER_SNAME() AS CurrentLogin, ORIGINAL_LOGIN() AS RealLogin, SYSTEM_USER AS SysUser,
    CURRENT_USER AS DbUser;` }
    ],
    tips: ['Программы часто подключаются под одним общим логином. Тогда настоящего человека передают через <code>SESSION_CONTEXT</code>.'],
    see: ['user-name', 'session-context', 'host-name'], lesson: 'm29l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/suser-sname-transact-sql'
  },
  {
    id: 'role-functions', cat: 'functions', title: 'IS_ROLEMEMBER, HAS_PERMS_BY_NAME…', aka: ['состоит ли в роли', 'проверить права', 'IS_SRVROLEMEMBER', 'IS_MEMBER', 'HAS_DBACCESS', 'есть ли доступ'],
    short: 'Проверка: состоит ли пользователь в роли и есть ли у него право',
    syntax: "IS_ROLEMEMBER('роль' [, 'пользователь'])          -- роль базы\nIS_SRVROLEMEMBER('роль' [, 'логин'])               -- роль сервера\nIS_MEMBER('роль' | 'ДОМЕН\\группа')                -- текущий пользователь\nHAS_PERMS_BY_NAME('объект', 'OBJECT', 'право')\nHAS_DBACCESS('база')",
    params: [
      ['1', 'да'],
      ['0', 'нет'],
      ['NULL', 'такой роли, права или объекта нет — или вам не видно']
    ],
    examples: [
      { h: 'Что мне можно', sql: `SELECT IS_SRVROLEMEMBER('sysadmin') AS IsAdmin,
    IS_ROLEMEMBER('db_owner') AS IsOwner,
    HAS_PERMS_BY_NAME('dbo.Clients', 'OBJECT', 'UPDATE') AS CanUpdate;` },
      { h: 'Таблицы, которые мне можно читать', sql: `SELECT name
FROM sys.tables
WHERE HAS_PERMS_BY_NAME(SCHEMA_NAME(schema_id) + '.' + name, 'OBJECT', 'SELECT') = 1;` }
    ],
    tips: ['Члены роли <code>sysadmin</code> проходят любую проверку, и права им не выдают.', 'Все свои права на объект покажет <code>sys.fn_my_permissions(\'dbo.Clients\', \'OBJECT\')</code>.'],
    see: ['user-name', 'suser-sname', 'err-229'], lesson: 'm29l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/has-perms-by-name-transact-sql'
  },
  {
    id: 'loginproperty', cat: 'functions', title: 'LOGINPROPERTY', aka: ['заблокирован ли логин', 'когда менялся пароль', 'срок пароля'],
    short: 'Сведения о логине: заблокирован ли, когда меняли пароль',
    syntax: "LOGINPROPERTY('логин', 'свойство')",
    params: [
      ['IsLocked, IsExpired, IsMustChange', 'заблокирован, пароль просрочен, надо сменить при входе'],
      ['BadPasswordCount, BadPasswordTime', 'сколько было неверных паролей и когда последний'],
      ['PasswordLastSetTime, DaysUntilExpiration', 'когда меняли пароль, сколько дней осталось']
    ],
    body: '<p>Работает для входов SQL Server. Паролями Windows управляет домен.</p>',
    examples: [
      { h: 'Проблемные входы', sql: `SELECT name, LOGINPROPERTY(name, 'IsLocked') AS Locked,
    LOGINPROPERTY(name, 'BadPasswordCount') AS BadTries,
    LOGINPROPERTY(name, 'PasswordLastSetTime') AS PasswordSet
FROM sys.sql_logins;` }
    ],
    see: ['suser-sname', 'pwdcompare', 'err-18456'], lesson: 'm29l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/loginproperty-transact-sql'
  },
  {
    id: 'host-name', cat: 'functions', title: 'HOST_NAME, APP_NAME', aka: ['имя компьютера', 'с какой программы подключились', 'PROGRAM_NAME', 'HOST_ID'],
    short: 'С какого компьютера и из какой программы подключён сеанс',
    syntax: 'HOST_NAME()\nAPP_NAME()\nHOST_ID()',
    body: '<p>Имена сообщает сама программа, и подделать их легко. Для подсказки в журнале годятся, для защиты — нет.</p>',
    examples: [
      { h: 'Мой сеанс', sql: `SELECT HOST_NAME() AS Computer, APP_NAME() AS Program, @@SPID AS SessionId;` }
    ],
    see: ['spid', 'connectionproperty', 'suser-sname'], lesson: 'm31l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/host-name-transact-sql'
  },
  {
    id: 'spid', cat: 'functions', title: '@@SPID, CURRENT_TRANSACTION_ID', aka: ['номер сеанса', 'id подключения', 'session_id', 'CURRENT_REQUEST_ID'],
    short: 'Номер вашего сеанса, запроса и транзакции',
    syntax: '@@SPID\nCURRENT_REQUEST_ID()\nCURRENT_TRANSACTION_ID()    -- SQL Server 2016',
    body: '<p>Номер сеанса виден в заголовке вкладки SSMS. По нему ищут себя в <code>sys.dm_exec_requests</code>, узнают, кто кого блокирует, и останавливают чужой запрос командой <code>KILL</code>.</p>',
    examples: [
      { h: 'Мой номер', sql: `SELECT @@SPID AS MySession;` },
      { h: 'Что делают остальные', sql: `SELECT session_id, status, command, wait_type, blocking_session_id
FROM sys.dm_exec_requests
WHERE session_id <> @@SPID;` }
    ],
    see: ['host-name', 'trancount', 'err-1205'], lesson: 'm31l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/spid-transact-sql'
  },
  {
    id: 'session-settings', cat: 'functions', title: '@@LANGUAGE, @@OPTIONS, SESSIONPROPERTY…', aka: ['настройки сеанса', '@@LOCK_TIMEOUT', '@@TEXTSIZE', '@@LANGID', '@@MAX_PRECISION', 'GETANSINULL', 'язык сеанса'],
    short: 'Текущие настройки вашего сеанса: язык, ожидание блокировок, параметры SET',
    syntax: "@@LANGUAGE   @@LANGID    -- язык сеанса\n@@DATEFIRST              -- первый день недели\n@@LOCK_TIMEOUT           -- сколько ждать блокировку, мс; −1: бесконечно\n@@OPTIONS                -- параметры SET одним числом\n@@TEXTSIZE   @@MAX_PRECISION\nSESSIONPROPERTY('ANSI_NULLS' | 'QUOTED_IDENTIFIER' | 'ARITHABORT' | …)",
    examples: [
      { h: 'Мои настройки', sql: `SELECT @@LANGUAGE AS Lang, @@DATEFIRST AS FirstDay, @@LOCK_TIMEOUT AS LockWait,
    IIF(@@OPTIONS & 512 = 512, 'ON', 'OFF') AS NoCount;` },
      { h: 'После SET', sql: `SET LANGUAGE Russian; SET LOCK_TIMEOUT 5000;
SELECT @@LANGUAGE AS Lang, @@DATEFIRST AS FirstDay, @@LOCK_TIMEOUT AS LockWait;` }
    ],
    tips: ['Запрос быстрый в SSMS и медленный в программе? Сравните настройки: <code>ARITHABORT</code> у них обычно разный, и планы хранятся отдельно.'],
    see: ['datepart', 'bitwise', 'err-1222'], lesson: 'm28l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/options-transact-sql'
  },
  {
    id: 'connectionproperty', cat: 'functions', title: 'CONNECTIONPROPERTY', aka: ['адрес клиента', 'IP', 'протокол подключения', 'Kerberos или NTLM', 'порт сервера'],
    short: 'Как подключён ваш сеанс: протокол, вид входа, адреса',
    syntax: "CONNECTIONPROPERTY('свойство')",
    params: [
      ['net_transport', '<code>TCP</code>, <code>Shared memory</code>, <code>Named pipe</code>'],
      ['auth_scheme', '<code>SQL</code>, <code>NTLM</code>, <code>KERBEROS</code>'],
      ['client_net_address', 'адрес вашего компьютера'],
      ['local_net_address, local_tcp_port', 'адрес и порт сервера']
    ],
    examples: [
      { h: 'Моё подключение', sql: `SELECT CONNECTIONPROPERTY('net_transport') AS Transport,
    CONNECTIONPROPERTY('auth_scheme') AS Auth,
    CONNECTIONPROPERTY('client_net_address') AS MyAddress,
    CONNECTIONPROPERTY('local_tcp_port') AS Port;` }
    ],
    tips: ['<code>Shared memory</code> вместо <code>TCP</code> значит, что вы сидите прямо на сервере.', '<code>NTLM</code> там, где ждали <code>KERBEROS</code>, — обычно не зарегистрировано имя службы (SPN). Из-за этого не проходит вход через второй сервер.'],
    see: ['host-name', 'spid', 'serverproperty'], lesson: 'm31l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/connectionproperty-transact-sql'
  },
  {
    id: 'server-counters', cat: 'functions', title: '@@CPU_BUSY, @@TOTAL_READ и другие счётчики', aka: ['@@CONNECTIONS', '@@IDLE', '@@IO_BUSY', '@@PACK_RECEIVED', '@@PACK_SENT', '@@PACKET_ERRORS', '@@TOTAL_WRITE', '@@TOTAL_ERRORS', '@@TIMETICKS', '@@MAX_CONNECTIONS', 'статистика сервера'],
    short: 'Старые счётчики работы сервера с момента запуска',
    syntax: `@@CONNECTIONS   @@MAX_CONNECTIONS          -- попытки подключения, предел
@@CPU_BUSY   @@IDLE   @@IO_BUSY             -- в тиках; × @@TIMETICKS = микросекунды
@@PACK_RECEIVED   @@PACK_SENT   @@PACKET_ERRORS
@@TOTAL_READ   @@TOTAL_WRITE   @@TOTAL_ERRORS`,
    body: '<p>Показывают общий итог с запуска и быстро переполняются. Для настоящего наблюдения берут динамические представления: <code>sys.dm_os_wait_stats</code>, <code>sys.dm_io_virtual_file_stats</code>, <code>sys.dm_os_performance_counters</code>.</p>',
    examples: [
      { h: 'Счётчики', sql: `SELECT @@CONNECTIONS AS Conns, @@MAX_CONNECTIONS AS MaxConns, @@TOTAL_READ AS Reads,
    @@TOTAL_WRITE AS Writes;`, note: 'В учебном движке это условные числа.' }
    ],
    see: ['serverproperty', 'spid'], lesson: 'm31l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/system-statistical-functions-transact-sql'
  },

  /* ---------- ошибки, транзакции, программы ---------- */
  {
    id: 'formatmessage', cat: 'functions', title: 'FORMATMESSAGE', aka: ['шаблон сообщения', 'подставить значения в текст', 'printf', '%s %d'],
    short: 'Подставляет значения в шаблон: %s — текст, %d — целое',
    syntax: "FORMATMESSAGE('шаблон' | номер_сообщения, значение1 [, значение2 …])",
    params: [
      ['%s', 'текст'],
      ['%d, %i', 'целое число. <code>%05d</code> — с нулями до пяти знаков'],
      ['%I64d', '<code>bigint</code>'],
      ['%x', 'шестнадцатеричное'],
      ['%%', 'сам знак процента'],
      ['шаблон строкой', 'с SQL Server 2016. Раньше — только номер из <code>sys.messages</code>']
    ],
    body: '<p>Дат и дробных чисел не принимает: сначала переведите их в текст. Длина результата — до 2047 символов.</p>',
    examples: [
      { h: 'Собрать сообщение', sql: `SELECT TOP (3) FORMATMESSAGE(N'Кредит %d просрочен на %d дн.', LoanID, DaysOverdue) AS Msg
FROM Loans
WHERE DaysOverdue > 0
ORDER BY DaysOverdue DESC, LoanID;` },
      { h: 'Текст для THROW', expectError: true, sql: `DECLARE @msg nvarchar(2048) = FORMATMESSAGE(N'Счёт %d не найден', 9999);
THROW 50001, @msg, 1;`, note: 'THROW сам значений не подставляет, поэтому текст готовят заранее.' }
    ],
    see: ['concat', 'format', 'error-functions'], lesson: 'm21l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/formatmessage-transact-sql'
  },
  {
    id: 'nestlevel', cat: 'functions', title: '@@NESTLEVEL, @@PROCID', aka: ['глубина вложенности', 'какая процедура выполняется', 'имя текущей процедуры'],
    short: 'Глубина вызовов процедур и номер той, что выполняется сейчас',
    syntax: '@@NESTLEVEL    -- 0: просто запрос, не больше 32\n@@PROCID       -- object_id текущей процедуры, функции или триггера',
    examples: [
      { h: 'Процедура знает своё имя', write: true, setup: `CREATE PROCEDURE dbo.WhoAmI AS
SELECT OBJECT_NAME(@@PROCID) AS ProcName, @@NESTLEVEL AS Lvl;`, sql: `SELECT @@NESTLEVEL AS Outside;
EXEC dbo.WhoAmI;` }
    ],
    tips: ['Глубже 32 уровней — ошибка 217. Обычно это процедура, которая по ошибке вызывает сама себя, или два триггера, меняющие таблицы друг друга.'],
    see: ['object-name', 'trigger-functions', 'err-217'], lesson: 'm22l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/nestlevel-transact-sql'
  },
  {
    id: 'trigger-functions', cat: 'functions', title: 'UPDATE(), COLUMNS_UPDATED, EVENTDATA', aka: ['какой столбец изменился', 'функции триггера', 'TRIGGER_NESTLEVEL', 'кто удалил таблицу'],
    short: 'Работают только внутри триггера: какие столбцы меняли, какая команда сработала',
    syntax: "IF UPDATE(столбец) …\nCOLUMNS_UPDATED()        -- биты всех столбцов\nTRIGGER_NESTLEVEL()      -- какой по счёту триггер в цепочке\nEVENTDATA()              -- XML с командой, для триггеров базы и сервера",
    params: [
      ['UPDATE(столбец)', 'верно, если столбец указан в <code>SET</code>, даже когда значение не поменялось. При <code>INSERT</code> верно для всех столбцов'],
      ['EVENTDATA()', 'вид события, логин, время и текст команды']
    ],
    examples: [
      { h: 'Журнал только при смене оклада', write: true, setup: `CREATE TABLE SalaryLog (EmployeeID int, OldSalary decimal(18, 2), NewSalary decimal(18, 2));`, sql: `CREATE TRIGGER trg_Salary ON Employees AFTER UPDATE AS
IF UPDATE(Salary)
    INSERT INTO SalaryLog
    SELECT i.EmployeeID, d.Salary, i.Salary
    FROM inserted i
    JOIN deleted d ON d.EmployeeID = i.EmployeeID
    WHERE i.Salary <> d.Salary;
GO
UPDATE Employees SET Salary = Salary + 5000 WHERE EmployeeID = 13;
UPDATE Employees SET Position = Position WHERE EmployeeID = 14;
SELECT * FROM SalaryLog;`, note: 'Второй UPDATE не тронул оклад, и записи о нём нет.' },
      { h: 'Кто и какой командой изменил базу', write: true, sql: `CREATE TRIGGER trg_Ddl ON DATABASE FOR DDL_TABLE_EVENTS AS
SELECT EVENTDATA().value('(/EVENT_INSTANCE/EventType)[1]', 'nvarchar(50)') AS EventType,
    EVENTDATA().value('(/EVENT_INSTANCE/ObjectName)[1]', 'nvarchar(128)') AS ObjectName;
GO
CREATE TABLE Temp1 (ID int);` }
    ],
    tips: ['<code>UPDATE(столбец)</code> не говорит, изменилось ли значение. Сравнивайте <code>inserted</code> и <code>deleted</code>.', 'В триггере может быть много строк сразу: никаких <code>SELECT @id = ID FROM inserted</code>.'],
    see: ['nestlevel', 'suser-sname'], lesson: 'm23l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/update-trigger-functions-transact-sql'
  },
  {
    id: 'cursor-functions', cat: 'functions', title: '@@FETCH_STATUS, CURSOR_STATUS, @@CURSOR_ROWS', aka: ['конец курсора', 'цикл по курсору', 'открыт ли курсор'],
    short: 'Состояние курсора: прочиталась ли строка, открыт ли он, сколько в нём строк',
    syntax: "@@FETCH_STATUS\nCURSOR_STATUS('local' | 'global', 'имя')\n@@CURSOR_ROWS",
    params: [
      ['@@FETCH_STATUS = 0', 'строка прочитана'],
      ['−1', 'строки кончились'],
      ['−2', 'строку уже удалили'],
      ['CURSOR_STATUS ≥ 0', 'курсор открыт (0 — в нём нет строк)'],
      ['CURSOR_STATUS = −1', 'закрыт'],
      ['CURSOR_STATUS = −3', 'такого курсора нет']
    ],
    examples: [
      { h: 'Обычный цикл', sql: `DECLARE @city nvarchar(50), @list nvarchar(200) = N'';
DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT DISTINCT City FROM Branches ORDER BY City;
OPEN c;
FETCH NEXT FROM c INTO @city;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @list += @city + N'; ';
    FETCH NEXT FROM c INTO @city;
END
CLOSE c;
DEALLOCATE c;
SELECT @list AS Cities;`, note: 'То же самое одной командой делает STRING_AGG — курсор нужен редко.' },
      { h: 'Открыт ли курсор', sql: `DECLARE c CURSOR LOCAL FOR SELECT BranchID FROM Branches;
SELECT CURSOR_STATUS('local', 'c') AS Declared;
OPEN c;
SELECT CURSOR_STATUS('local', 'c') AS Opened;
CLOSE c;
DEALLOCATE c;
SELECT CURSOR_STATUS('local', 'c') AS Gone;` }
    ],
    tips: ['Забыли <code>FETCH</code> внутри цикла — он станет бесконечным.', '<code>@@FETCH_STATUS</code> общий на все курсоры сеанса: проверяйте сразу после своего <code>FETCH</code>.'],
    see: ['string-agg'], lesson: 'm21l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/fetch-status-transact-sql'
  },
  {
    id: 'min-active-rowversion', cat: 'functions', title: '@@DBTS, MIN_ACTIVE_ROWVERSION', aka: ['последнее значение rowversion', 'загрузить только изменения', 'граница изменений'],
    short: 'Последнее и наименьшее незавершённое значение rowversion в базе',
    syntax: '@@DBTS\nMIN_ACTIVE_ROWVERSION()',
    params: [
      ['@@DBTS', 'последнее использованное значение счётчика базы'],
      ['MIN_ACTIVE_ROWVERSION()', 'с какого значения начинаются ещё не сохранённые транзакции']
    ],
    body: '<p>Нужны, когда каждую ночь забирают только изменённые строки. Верхней границей берут <code>MIN_ACTIVE_ROWVERSION()</code>, а не <code>@@DBTS</code>: иначе потеряются строки транзакций, которые в этот момент ещё не завершились.</p>',
    examples: [
      { h: 'Счётчик растёт', write: true, setup: 'CREATE TABLE Prices (ProductID int PRIMARY KEY, Price decimal(10, 2), Ver rowversion);', sql: `INSERT INTO Prices (ProductID, Price) VALUES (1, 100), (2, 200);
UPDATE Prices SET Price = 110 WHERE ProductID = 1;
SELECT ProductID, Price, Ver, CASE WHEN Ver = @@DBTS THEN N'последнее изменение' ELSE N'' END AS Note
FROM Prices;` },
      { h: 'Порция изменений', setup: 'CREATE TABLE Prices (ProductID int PRIMARY KEY, Price decimal(10, 2), Ver rowversion);\nINSERT INTO Prices (ProductID, Price) VALUES (1, 100), (2, 200);\nUPDATE Prices SET Price = 110 WHERE ProductID = 1;', sql: `DECLARE @from binary(8) = 0x00000000000007D3, @to binary(8) = MIN_ACTIVE_ROWVERSION();
SELECT ProductID, Price
FROM Prices
WHERE Ver >= @from AND Ver < @to;`, note: 'Вернулся только товар 1: его меняли после прошлой загрузки.' }
    ],
    see: ['rowversion', 'checksum'], lesson: 'm18l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/min-active-rowversion-transact-sql'
  },
  {
    id: 'sql-variant-property', cat: 'functions', title: 'SQL_VARIANT_PROPERTY', aka: ['узнать тип выражения', 'какой тип получился'],
    short: 'Тип, точность и длина значения — чтобы узнать, что на самом деле получилось',
    syntax: "SQL_VARIANT_PROPERTY(выражение, 'BaseType' | 'Precision' | 'Scale' | 'MaxLength' | 'TotalBytes' | 'Collation')",
    examples: [
      { h: 'Какого типа результат', sql: `SELECT v.Txt, SQL_VARIANT_PROPERTY(v.X, 'BaseType') AS BaseType,
    SQL_VARIANT_PROPERTY(v.X, 'Precision') AS P, SQL_VARIANT_PROPERTY(v.X, 'Scale') AS S
FROM (VALUES (N'1 / 2', CAST(1 / 2 AS sql_variant)),
             (N'1 / 2.0', CAST(1 / 2.0 AS sql_variant)),
             (N'GETDATE()', CAST(GETDATE() AS sql_variant)),
             (N'N''а''', CAST(N'а' AS sql_variant))) v(Txt, X);` }
    ],
    tips: ['Удобна, чтобы понять, почему деление дало целое или почему не работает индекс: видно настоящий тип выражения.'],
    see: ['sql-variant', 'conversions', 'type-name'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/sql-variant-property-transact-sql'
  },
  {
    id: 'applock-mode', cat: 'functions', title: 'APPLOCK_MODE, APPLOCK_TEST', aka: ['своя блокировка', 'sp_getapplock', 'не запускать дважды', 'запрет одновременного запуска'],
    short: 'Проверяют именованную блокировку, которую ставит sp_getapplock',
    syntax: "APPLOCK_MODE('роль', 'имя', 'Session' | 'Transaction')\nAPPLOCK_TEST('роль', 'имя', 'режим', 'Session' | 'Transaction')\n\nEXEC sp_getapplock @Resource = 'имя', @LockMode = 'Exclusive', @LockTimeout = 0;\nEXEC sp_releaseapplock @Resource = 'имя';",
    body: '<p>Блокирует не таблицу, а придуманное вами имя. Так не дают ночной загрузке запуститься второй раз, пока первая не закончила.</p>',
    examples: [
      { h: 'Один запуск за раз', write: true, sql: `BEGIN TRAN;
DECLARE @r int;
EXEC @r = sp_getapplock @Resource = 'NightLoad', @LockMode = 'Exclusive', @LockTimeout = 0;
IF @r < 0
BEGIN
    ROLLBACK;
    THROW 50001, N'Загрузка уже идёт', 1;
END;
PRINT N'Блокировка получена, загружаем';
COMMIT;    -- блокировка снимается вместе с транзакцией` }
    ],
    see: ['trancount', 'sp-getapplock'], lesson: 'm24l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/applock-mode-transact-sql'
  },
  {
    id: 'key-functions', cat: 'functions', title: 'KEY_GUID, CERTPROPERTY, SIGNBYCERT…', aka: ['функции сертификатов', 'CERT_ID', 'KEY_ID', 'KEY_NAME', 'ASYMKEY_ID', 'ASYMKEYPROPERTY', 'SYMKEYPROPERTY', 'VERIFYSIGNEDBYCERT', 'SIGNBYASYMKEY', 'CERTENCODED', 'CERTPRIVATEKEY', 'IS_OBJECTSIGNED', 'ENCRYPTBYASYMKEY', 'срок сертификата'],
    short: 'Сведения о сертификатах и ключах базы, подпись данных',
    syntax: `KEY_GUID('ключ')   KEY_ID('ключ')   KEY_NAME(шифртекст | guid)
CERT_ID('сертификат')   CERTPROPERTY(CERT_ID('…'), 'Expiry_Date' | 'Start_Date' | 'Subject' | …)
ASYMKEY_ID('ключ')
SIGNBYCERT(CERT_ID('…'), текст [, 'пароль'])
VERIFYSIGNEDBYCERT(CERT_ID('…'), текст, подпись)    -- 1: подпись верна`,
    body: '<p><code>KEY_GUID</code> нужен для <code>ENCRYPTBYKEY</code>. Подпись доказывает, что текст не изменили после подписания, но сам текст не прячет.</p>',
    examples: [
      { h: 'Когда закончится сертификат', noRun: true, sql: `SELECT name, CERTPROPERTY(certificate_id, 'Expiry_Date') AS Expires
FROM sys.certificates
ORDER BY Expires;` },
      { h: 'Подписать и проверить', noRun: true, sql: `DECLARE @txt nvarchar(100) = N'Остаток 15000 сом', @sign varbinary(8000);
SET @sign = SIGNBYCERT(CERT_ID('CertReports'), @txt, 'Parol-2026');
SELECT VERIFYSIGNEDBYCERT(CERT_ID('CertReports'), @txt, @sign) AS IsValid;` }
    ],
    see: ['encryptbypassphrase', 'hashbytes'], lesson: 'm29l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/cryptographic-functions-transact-sql'
  },
  {
    id: 'openquery', cat: 'functions', title: 'OPENQUERY, OPENROWSET, OPENDATASOURCE', aka: ['запрос к другому серверу', 'прочитать Excel', 'связанный сервер', 'linked server', 'чужая база'],
    short: 'Читают данные с другого сервера или из файла прямо в FROM',
    syntax: "FROM OPENQUERY(связанный_сервер, 'запрос')\nFROM OPENROWSET('поставщик', 'строка подключения', 'запрос' | объект)\nFROM OPENDATASOURCE('поставщик', 'строка подключения').база.схема.таблица",
    params: [
      ['OPENQUERY', 'весь запрос выполняется на том сервере, обратно приходит только результат. Переменные внутрь передать нельзя, длина — до 8 КБ'],
      ['OPENROWSET, OPENDATASOURCE', 'разовое подключение без связанного сервера. Работает, если администратор включил <code>Ad Hoc Distributed Queries</code>']
    ],
    body: '<p>Чтение файлов через <code>OPENROWSET(BULK …)</code> — отдельная возможность, она относится к загрузке данных.</p>',
    examples: [
      { h: 'Итоги с другого сервера', setup: "EXEC sp_addlinkedserver @server = N'SRV_OSH', @srvproduct = N'', @provider = N'MSOLEDBSQL', @datasrc = N'SQL-KURS';", write: true, sql: `SELECT *
FROM OPENQUERY(SRV_OSH, 'SELECT Currency, SUM(Balance) AS Total FROM Bank.dbo.Accounts GROUP BY Currency');` },
      { h: 'Разовое подключение', noRun: true, sql: `SELECT TOP (10) a.*
FROM OPENROWSET('MSOLEDBSQL', 'Server=SRV2;Trusted_Connection=yes;',
    'SELECT ClientID, LastName FROM Bank.dbo.Clients') AS a;` }
    ],
    tips: ['Обычная запись <code>SRV_OSH.Bank.dbo.Accounts</code> может притащить всю таблицу по сети и фильтровать уже у вас. <code>OPENQUERY</code> отбирает на месте.'],
    see: ['from', 'err-7202'], lesson: 'm32l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/openquery-transact-sql'
  },
  {
    id: 'fulltext-functions', cat: 'functions', title: 'FULLTEXTCATALOGPROPERTY, FULLTEXTSERVICEPROPERTY', aka: ['состояние полнотекстового индекса', 'установлен ли полнотекстовый поиск'],
    short: 'Установлен ли полнотекстовый поиск и достроен ли каталог',
    syntax: "FULLTEXTSERVICEPROPERTY('IsFullTextInstalled')\nFULLTEXTCATALOGPROPERTY('каталог', 'PopulateStatus' | 'ItemCount' | 'IndexSize' | …)",
    params: [
      ['PopulateStatus = 0', 'индекс построен, работы нет'],
      ['PopulateStatus = 1', 'идёт полное построение'],
      ['ItemCount', 'сколько записей в каталоге']
    ],
    examples: [
      { h: 'Готов ли поиск', noRun: true, sql: `SELECT FULLTEXTSERVICEPROPERTY('IsFullTextInstalled') AS Installed,
    FULLTEXTCATALOGPROPERTY('ftBank', 'PopulateStatus') AS Status,
    FULLTEXTCATALOGPROPERTY('ftBank', 'ItemCount') AS Items;` }
    ],
    tips: ['Первое построение большого индекса идёт в фоне. Пока оно не закончено, поиск находит не всё.', 'Свойство <code>PopulateStatus</code> Microsoft обещает убрать. В новом коде смотрите <code>sys.fulltext_indexes.has_crawl_completed</code>.'],
    see: ['contains'], lesson: 'm27l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/fulltextcatalogproperty-transact-sql'
  },
  {
    id: 'ai-functions', cat: 'functions', title: 'AI_GENERATE_EMBEDDINGS, AI_GENERATE_CHUNKS', aka: ['нейросеть в SQL', 'эмбеддинги', 'искусственный интеллект', 'CREATE EXTERNAL MODEL'],
    short: 'Получают вектор текста от нейросети и режут длинный текст на части',
    syntax: "AI_GENERATE_EMBEDDINGS(текст USE MODEL модель)\nFROM AI_GENERATE_CHUNKS(SOURCE = текст, CHUNK_TYPE = FIXED, CHUNK_SIZE = 500)",
    body: '<p>Модель сначала описывают командой <code>CREATE EXTERNAL MODEL</code>: адрес сервиса и ключ доступа. Текст при этом уходит во внешний сервис. Для данных клиентов банка это вопрос к службе безопасности, а не только к программисту.</p>',
    examples: [
      { h: 'Заполнить векторы', noRun: true, sql: `UPDATE Complaints
SET Embedding = AI_GENERATE_EMBEDDINGS(Txt USE MODEL EmbeddingModel)
WHERE Embedding IS NULL;` }
    ],
    see: ['vector-distance', 'vector'], since: '2025',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/ai-generate-embeddings-transact-sql'
  }
]);
