/* Справочник, раздел «Служебные представления», часть 1: каталог sys.* — таблицы, столбцы, ключи, индексы, программы.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js catalog */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/system-catalog-views/';
  function A(d) { d.cat = 'catalog'; d.link = d.link || L + d.page; delete d.page; DOCS.add(d); }

  A({ id: 'system-catalog', order: 1, title: 'Системный каталог: где что искать', aka: ['служебные таблицы', 'системные представления', 'метаданные', 'sys', 'карта каталога', 'посмотреть структуру базы'],
    short: 'База описывает сама себя: карта представлений sys, INFORMATION_SCHEMA и dm_',
    syntax: `SELECT … FROM sys.имя                      -- каталог: что есть в базе и на сервере
SELECT … FROM INFORMATION_SCHEMA.ИМЯ       -- то же самое по стандарту SQL, но короче
SELECT … FROM sys.dm_имя                   -- что происходит сейчас (DMV)
EXEC sp_имя                                -- готовая справка`,
    params: [
      ['Таблицы и столбцы', '<code>sys.tables</code>, <code>sys.columns</code>, <code>sys.types</code>, <code>sys.schemas</code>'],
      ['Ключи и ограничения', '<code>sys.foreign_keys</code>, <code>sys.key_constraints</code>, <code>sys.check_constraints</code>, <code>sys.default_constraints</code>'],
      ['Индексы и место', '<code>sys.indexes</code>, <code>sys.index_columns</code>, <code>sys.partitions</code>, <code>sys.stats</code>'],
      ['Программы', '<code>sys.procedures</code>, <code>sys.views</code>, <code>sys.triggers</code>, <code>sys.sql_modules</code> (текст), <code>sys.parameters</code>'],
      ['Весь сервер', '<code>sys.databases</code>, <code>sys.master_files</code>, <code>sys.configurations</code>, <code>sys.server_principals</code>'],
      ['Права', '<code>sys.database_principals</code>, <code>sys.database_permissions</code>, <code>sys.database_role_members</code>'],
      ['Сейчас', '<code>sys.dm_exec_requests</code>, <code>sys.dm_exec_sessions</code>, <code>sys.dm_tran_locks</code>']
    ],
    body: `<p>Список таблиц, столбцов и ключей хранится в самой базе. Его читают обычным <code>SELECT</code>. Изменить каталог напрямую нельзя: он меняется сам, когда вы выполняете <code>CREATE</code>, <code>ALTER</code> и <code>DROP</code>.</p>
<p>Каталог показывает только то, на что у вас есть хоть какие-то права. Коллега видит меньше таблиц — скорее всего, дело в правах, а не в базе.</p>`,
    examples: [
      { h: 'Что вообще есть в базе', sql: `SELECT type_desc, COUNT(*) AS Cnt
FROM sys.objects
WHERE is_ms_shipped = 0
GROUP BY type_desc
ORDER BY Cnt DESC;` },
      { h: 'Таблицы и число столбцов', sql: `SELECT t.name AS TableName, COUNT(*) AS Columns
FROM sys.tables t
JOIN sys.columns c ON c.object_id = t.object_id
GROUP BY t.name
ORDER BY t.name;`, note: 'Почти все представления связаны одним номером — object_id.' }
    ],
    tips: ['Имя по номеру даёт <code>OBJECT_NAME(object_id)</code>, номер по имени — <code>OBJECT_ID(N\'dbo.Clients\')</code>.', 'Каталог <code>sys</code> у каждой базы свой. Для другой базы пишите <code>Shop.sys.tables</code>.', 'Старые <code>sysobjects</code>, <code>syscolumns</code>, <code>sysindexes</code> оставлены для совместимости. В новом коде берите <code>sys.*</code>.'],
    see: ['sys-objects', 'sys-tables', 'information-schema', 'dmv', 'object-id'], lesson: 'm15l1', page: 'catalog-views-transact-sql' });

  A({ id: 'sys-objects', title: 'sys.objects', aka: ['все объекты базы', 'тип объекта', 'U V P FN', 'что изменилось недавно', 'дата изменения'],
    short: 'Все объекты базы: таблицы, представления, процедуры, функции, ключи, ограничения',
    syntax: `SELECT name, object_id, schema_id, parent_object_id,
       type, type_desc, create_date, modify_date, is_ms_shipped
FROM sys.objects`,
    params: [
      ['type', '<code>U</code> таблица, <code>V</code> представление, <code>P</code> процедура, <code>FN</code> скалярная функция, <code>IF</code> встроенная табличная, <code>TF</code> табличная, <code>TR</code> триггер'],
      ['type (ограничения)', '<code>PK</code> первичный ключ, <code>UQ</code> уникальность, <code>F</code> внешний ключ, <code>C</code> проверка, <code>D</code> значение по умолчанию'],
      ['parent_object_id', 'чей это объект: у ключа и триггера — номер таблицы, у таблицы — 0'],
      ['modify_date', 'когда объект меняли командой <code>ALTER</code>. У таблицы дата меняется и при создании или изменении индекса'],
      ['is_ms_shipped', '1 — служебный объект самого сервера']
    ],
    body: '<p>Самый широкий список. Для отдельных видов есть готовые представления — <code>sys.tables</code>, <code>sys.views</code>, <code>sys.procedures</code>: в них те же столбцы и ещё свои.</p><p>Триггеров на события базы (DDL) здесь нет: они не принадлежат схеме, ищите их в <code>sys.triggers</code>.</p>',
    examples: [
      { h: 'Что меняли за последнюю неделю', write: true, setup: `CREATE TABLE Visits (VisitID int NOT NULL PRIMARY KEY, ClientID int NOT NULL);
GO
CREATE VIEW vOsh AS SELECT ClientID, LastName FROM dbo.Clients WHERE City = N'Ош';`, sql: `SELECT SCHEMA_NAME(schema_id) AS SchemaName, name, type_desc
FROM sys.objects
WHERE modify_date > DATEADD(day, -7, GETDATE())
ORDER BY name;`, note: 'Первый вопрос после «вчера всё работало»: что поменялось. Удалённые объекты здесь уже не видны.' },
      { h: 'Всё, что принадлежит таблице', sql: `SELECT name, type, type_desc
FROM sys.objects
WHERE parent_object_id = OBJECT_ID(N'dbo.Loans')
ORDER BY type;` }
    ],
    tips: ['<code>modify_date</code> говорит, что объект меняли, но не говорит кто и что. Для этого нужен триггер на события базы или аудит.', 'Чтобы увидеть и системные объекты, есть <code>sys.all_objects</code>.'],
    see: ['sys-tables', 'sys-sql-modules', 'object-id', 'object-name', 'objectproperty'], lesson: 'm15l1', page: 'sys-objects-transact-sql' });

  A({ id: 'sys-tables', title: 'sys.tables', aka: ['список таблиц', 'какие таблицы есть', 'таблицы без первичного ключа'],
    short: 'Список пользовательских таблиц базы',
    syntax: `SELECT name, object_id, schema_id, create_date, modify_date,
       temporal_type_desc, history_table_id, is_memory_optimized
FROM sys.tables`,
    params: [
      ['name, schema_id', 'имя и схема. Полное имя: <code>SCHEMA_NAME(schema_id) + \'.\' + name</code>'],
      ['object_id', 'номер таблицы: по нему присоединяют столбцы, индексы и ключи'],
      ['temporal_type_desc', '<code>NON_TEMPORAL_TABLE</code> — обычная, <code>SYSTEM_VERSIONED_TEMPORAL_TABLE</code> — с историей, <code>HISTORY_TABLE</code> — сама история (с SQL Server 2016)'],
      ['is_memory_optimized', '1 — таблица в памяти (In-Memory OLTP)'],
      ['lock_escalation_desc', 'как укрупняются блокировки: <code>TABLE</code>, <code>AUTO</code>, <code>DISABLE</code>']
    ],
    examples: [
      { h: 'Таблицы и число строк в них', sql: `SELECT t.name, SUM(p.rows) AS Rows
FROM sys.tables t
JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0, 1)
GROUP BY t.name
ORDER BY Rows DESC;`, note: 'Мгновенно, без чтения самих таблиц. Число примерное, но обычно очень близкое.' },
      { h: 'Таблицы без первичного ключа', sql: `SELECT SCHEMA_NAME(t.schema_id) AS SchemaName, t.name
FROM sys.tables t
WHERE NOT EXISTS (SELECT 1 FROM sys.key_constraints k
                  WHERE k.parent_object_id = t.object_id AND k.type = 'PK');`, note: 'У курсов валют ключа нет: одну и ту же дату можно загрузить дважды.' }
    ],
    tips: ['Таблицы нет в списке, хотя она точно есть? Проверьте, в той ли вы базе: <code>SELECT DB_NAME()</code>. Потом — права.', 'Временные таблицы <code>#имя</code> живут в <code>tempdb.sys.tables</code>.'],
    see: ['sys-columns', 'sys-partitions', 'recipe-table-sizes', 'is-tables', 'sp-help'], lesson: 'm15l1', page: 'sys-tables-transact-sql' });

  A({ id: 'sys-columns', title: 'sys.columns', aka: ['список столбцов', 'тип столбца', 'какие столбцы в таблице', 'длина столбца', 'max_length'],
    short: 'Все столбцы таблиц и представлений: тип, длина, NULL, IDENTITY',
    syntax: `SELECT object_id, name, column_id, user_type_id, max_length, precision, scale,
       collation_name, is_nullable, is_identity, is_computed, default_object_id
FROM sys.columns`,
    params: [
      ['column_id', 'порядковый номер. После удаления столбца в номерах остаются дырки'],
      ['max_length', 'длина <b>в байтах</b>. У <code>nvarchar</code> делите на 2. −1 — это <code>max</code>'],
      ['precision, scale', 'для <code>decimal(18, 2)</code>: 18 и 2'],
      ['user_type_id', 'номер типа. Имя даёт <code>TYPE_NAME(user_type_id)</code>'],
      ['is_nullable', '1 — разрешён <code>NULL</code>'],
      ['is_identity, is_computed', 'автонумерация и вычисляемый столбец'],
      ['default_object_id', 'номер значения по умолчанию, 0 — его нет']
    ],
    examples: [
      { h: 'Устройство таблицы, как в CREATE TABLE', sql: `SELECT c.column_id, c.name,
    TYPE_NAME(c.user_type_id)
    + CASE
        WHEN TYPE_NAME(c.user_type_id) IN ('nvarchar', 'nchar') THEN '(' + IIF(c.max_length = -1, 'max', CAST(c.max_length / 2 AS varchar(10))) + ')'
        WHEN TYPE_NAME(c.user_type_id) IN ('varchar', 'char', 'varbinary') THEN '(' + IIF(c.max_length = -1, 'max', CAST(c.max_length AS varchar(10))) + ')'
        WHEN TYPE_NAME(c.user_type_id) IN ('decimal', 'numeric') THEN '(' + CAST(c.precision AS varchar(10)) + ', ' + CAST(c.scale AS varchar(10)) + ')'
        ELSE '' END AS DataType,
    IIF(c.is_nullable = 1, 'NULL', 'NOT NULL') AS Nullable
FROM sys.columns c
WHERE c.object_id = OBJECT_ID(N'dbo.Accounts')
ORDER BY c.column_id;` },
      { h: 'Одно имя — разные типы', write: true, setup: 'CREATE TABLE ClientNotes (NoteID int NOT NULL, ClientID varchar(10) NOT NULL, City nvarchar(30) NULL);', sql: `SELECT c.name, COUNT(DISTINCT CONCAT(c.user_type_id, '/', c.max_length)) AS Variants
FROM sys.columns c
JOIN sys.tables t ON t.object_id = c.object_id
GROUP BY c.name
HAVING COUNT(DISTINCT CONCAT(c.user_type_id, '/', c.max_length)) > 1
ORDER BY c.name;`, note: 'В новой таблице заметок номер клиента сделали текстом, а город — короче, чем в Clients. На соединении таких столбцов сервер тратит время на преобразование, а текст может не поместиться.' }
    ],
    tips: ['Забыли про байты — и <code>nvarchar(50)</code> выглядит как 100. Самая частая ошибка при чтении этого представления.', 'Проще прочитать <code>INFORMATION_SCHEMA.COLUMNS</code>: там длина уже в символах, а тип — словом.'],
    see: ['is-columns', 'sys-types', 'recipe-find-column', 'columnproperty', 'sp-help'], lesson: 'm18l4', page: 'sys-columns-transact-sql' });

  A({ id: 'sys-types', title: 'sys.types', aka: ['список типов данных', 'пользовательские типы', 'свой тип', 'табличный тип'],
    short: 'Типы данных: встроенные и созданные командой CREATE TYPE',
    syntax: `SELECT name, system_type_id, user_type_id, schema_id, max_length,
       is_user_defined, is_table_type
FROM sys.types`,
    params: [
      ['user_type_id', 'номер типа. По нему соединяют с <code>sys.columns</code>'],
      ['system_type_id', 'встроенный тип, на котором основан свой: у «телефона» это <code>varchar</code>'],
      ['is_user_defined', '1 — создан командой <code>CREATE TYPE</code>'],
      ['is_table_type', '1 — табличный тип для передачи таблицы в процедуру']
    ],
    examples: [
      { h: 'Какие типы используются в базе', sql: `SELECT ty.name AS TypeName, COUNT(*) AS Columns
FROM sys.columns c
JOIN sys.tables t ON t.object_id = c.object_id
JOIN sys.types ty ON ty.user_type_id = c.user_type_id
GROUP BY ty.name
ORDER BY Columns DESC;` },
      { h: 'Свои типы базы', write: true, setup: `CREATE TYPE dbo.PhoneNumber FROM varchar(20) NULL;
CREATE TYPE dbo.IdList AS TABLE (ID int NOT NULL PRIMARY KEY);`, sql: `SELECT SCHEMA_NAME(schema_id) AS SchemaName, name,
    TYPE_NAME(system_type_id) AS BaseType, is_table_type
FROM sys.types
WHERE is_user_defined = 1
ORDER BY name;` }
    ],
    tips: ['Соединяйте по <code>user_type_id</code>, а не по <code>system_type_id</code>. Иначе <code>nvarchar</code> найдётся дважды — второй раз как <code>sysname</code>, — и строки удвоятся.'],
    see: ['sys-columns', 'type-choice', 'type-name', 'type-table'], lesson: 'm20l3', page: 'sys-types-transact-sql' });

  A({ id: 'sys-schemas', title: 'sys.schemas', aka: ['список схем', 'схемы базы', 'чья схема'],
    short: 'Схемы базы и их владельцы',
    syntax: 'SELECT name, schema_id, principal_id\nFROM sys.schemas',
    params: [
      ['schema_id', 'номер схемы: он стоит в <code>sys.tables</code> и <code>sys.objects</code>'],
      ['principal_id', 'владелец. Имя даёт <code>USER_NAME(principal_id)</code>']
    ],
    examples: [
      { h: 'Схемы, владельцы и число объектов', write: true, setup: `CREATE SCHEMA report;
GO
CREATE VIEW report.Branches AS SELECT BranchID, BranchName, City FROM dbo.Branches;`, sql: `SELECT s.name AS SchemaName, USER_NAME(s.principal_id) AS Owner, COUNT(o.object_id) AS Objects
FROM sys.schemas s
LEFT JOIN sys.objects o ON o.schema_id = s.schema_id AND o.type IN ('U', 'V', 'P')
WHERE s.name IN ('dbo', 'report')
GROUP BY s.name, s.principal_id
ORDER BY s.name;` },
      { h: 'Пустые схемы', write: true, setup: `CREATE SCHEMA report;
GO
CREATE SCHEMA old_import;
GO
CREATE VIEW report.v AS SELECT BranchID FROM dbo.Branches;`, sql: `SELECT s.name
FROM sys.schemas s
WHERE s.schema_id BETWEEN 5 AND 16383
  AND NOT EXISTS (SELECT 1 FROM sys.objects o WHERE o.schema_id = s.schema_id);`, note: 'Номера до 4 и от 16384 — служебные схемы, их не трогаем.' }
    ],
    tips: ['На настоящем сервере в списке есть ещё схемы с именами старых ролей: <code>db_owner</code>, <code>db_datareader</code> и другие. Они пустые и не мешают.', 'Не можете удалить пользователя (ошибка 15138) — найдите здесь схему, которой он владеет, и передайте её другому.'],
    see: ['create-schema', 'schema-permissions', 'schema-name', 'err-15138', 'is-schemata'], lesson: 'm20l3', page: 'schemas-catalog-views-sys-schemas' });

  A({ id: 'sys-indexes', title: 'sys.indexes', aka: ['список индексов', 'какие индексы у таблицы', 'куча', 'HEAP', 'отключённые индексы'],
    short: 'Индексы таблиц и представлений; таблица без кластеризованного индекса — строка HEAP',
    syntax: `SELECT object_id, name, index_id, type_desc, is_unique, is_primary_key,
       is_unique_constraint, fill_factor, is_disabled, has_filter, filter_definition
FROM sys.indexes`,
    params: [
      ['index_id', '0 — куча, 1 — кластеризованный индекс, больше 1 — некластеризованные. Номер уникален внутри таблицы'],
      ['type_desc', '<code>HEAP</code>, <code>CLUSTERED</code>, <code>NONCLUSTERED</code>, <code>CLUSTERED COLUMNSTORE</code>, <code>NONCLUSTERED COLUMNSTORE</code>, <code>XML</code>, <code>SPATIAL</code>'],
      ['is_primary_key, is_unique_constraint', 'индекс создан ключом. Такой индекс удаляют вместе с ограничением, а не командой <code>DROP INDEX</code>'],
      ['fill_factor', 'заполнение страниц в процентах. 0 — значение по умолчанию, то есть страницы полные'],
      ['is_disabled', '1 — индекс отключён, запросы его не используют'],
      ['has_filter, filter_definition', 'фильтрованный индекс и его условие']
    ],
    examples: [
      { h: 'Таблицы без кластеризованного индекса', sql: `SELECT OBJECT_NAME(i.object_id) AS TableName, i.type_desc
FROM sys.indexes i
JOIN sys.tables t ON t.object_id = i.object_id
WHERE i.index_id = 0;` },
      { h: 'Индексы одной таблицы', write: true, setup: `CREATE INDEX IX_Loans_Client ON Loans (ClientID) INCLUDE (Amount);
CREATE INDEX IX_Loans_Overdue ON Loans (IssueDate) WHERE Status = N'Просрочен';`, sql: `SELECT i.index_id, i.name, i.type_desc, i.is_unique, i.filter_definition
FROM sys.indexes i
WHERE i.object_id = OBJECT_ID(N'dbo.Loans')
ORDER BY i.index_id;` }
    ],
    tips: ['Столбцы индекса лежат отдельно, в <code>sys.index_columns</code>.', 'Нужны ли индексы на самом деле, покажет <code>sys.dm_db_index_usage_stats</code>.'],
    see: ['sys-index-columns', 'sp-helpindex', 'dm-db-index-usage-stats', 'dm-db-index-physical-stats', 'create-index'], lesson: 'm25l4', page: 'sys-indexes-transact-sql' });

  A({ id: 'sys-index-columns', title: 'sys.index_columns', aka: ['столбцы индекса', 'INCLUDE столбцы', 'порядок столбцов в индексе', 'состав индекса'],
    short: 'Из каких столбцов состоит индекс: ключ, порядок, включённые',
    syntax: `SELECT object_id, index_id, column_id, key_ordinal,
       is_descending_key, is_included_column
FROM sys.index_columns`,
    params: [
      ['key_ordinal', 'место столбца в ключе: 1, 2, 3… У включённых столбцов 0'],
      ['is_descending_key', '1 — столбец отсортирован по убыванию'],
      ['is_included_column', '1 — столбец добавлен через <code>INCLUDE</code>: лежит в индексе, но поиск по нему не идёт']
    ],
    body: '<p>Соединять нужно по двум столбцам сразу: <code>object_id</code> и <code>index_id</code>. Номер индекса без таблицы ничего не значит.</p>',
    examples: [
      { h: 'Все индексы со столбцами в одну строку', write: true, setup: `CREATE INDEX IX_Tr_Account ON Transactions (AccountID, TransDate DESC) INCLUDE (Amount, Category);
CREATE INDEX IX_Clients_City ON Clients (City) INCLUDE (LastName, FirstName);`, sql: `SELECT OBJECT_NAME(i.object_id) AS TableName, i.name AS IndexName,
    STRING_AGG(CASE WHEN ic.is_included_column = 0
                    THEN c.name + IIF(ic.is_descending_key = 1, ' DESC', '') END, ', ')
        WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,
    STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ')
        WITHIN GROUP (ORDER BY ic.index_column_id) AS Included
FROM sys.indexes i
JOIN sys.tables t ON t.object_id = i.object_id
JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
GROUP BY i.object_id, i.index_id, i.name
ORDER BY TableName, i.index_id;` },
      { h: 'Одинаковые индексы', write: true, setup: `CREATE INDEX IX_Loans_Client ON Loans (ClientID);
CREATE INDEX IX_Loans_ClientID ON Loans (ClientID);`, sql: `WITH k AS (
    SELECT i.object_id, i.name,
        STRING_AGG(CAST(ic.column_id AS varchar(10)), ',') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyIds
    FROM sys.indexes i
    JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
    WHERE ic.is_included_column = 0
    GROUP BY i.object_id, i.name
)
SELECT OBJECT_NAME(a.object_id) AS TableName, a.name AS Index1, b.name AS Index2
FROM k a
JOIN k b ON b.object_id = a.object_id AND b.KeyIds = a.KeyIds AND b.name > a.name;`, note: 'Два индекса с одним ключом: место и время записи тратятся дважды, а пользы нет.' }
    ],
    see: ['sys-indexes', 'include-columns', 'index-key-order', 'sp-helpindex'], lesson: 'm25l2', page: 'sys-index-columns-transact-sql' });

  A({ id: 'sys-foreign-keys', title: 'sys.foreign_keys', aka: ['список внешних ключей', 'связи таблиц', 'недоверенные ключи', 'каскадное удаление'],
    short: 'Внешние ключи: какая таблица на какую ссылается и что делать при удалении',
    syntax: `SELECT name, parent_object_id, referenced_object_id, is_disabled, is_not_trusted,
       delete_referential_action_desc, update_referential_action_desc
FROM sys.foreign_keys`,
    params: [
      ['parent_object_id', 'таблица, в которой создан ключ (дочерняя, например <code>Accounts</code>)'],
      ['referenced_object_id', 'таблица, на которую он ссылается (главная, <code>Clients</code>)'],
      ['is_disabled', '1 — ключ отключён и ничего не проверяет'],
      ['is_not_trusted', '1 — ключ включён, но старые строки не проверены. Оптимизатор таким ключам не верит'],
      ['delete_referential_action_desc', '<code>NO_ACTION</code>, <code>CASCADE</code>, <code>SET_NULL</code>, <code>SET_DEFAULT</code>']
    ],
    examples: [
      { h: 'Карта связей базы', sql: `SELECT OBJECT_NAME(parent_object_id) AS ChildTable, name AS ForeignKey,
    OBJECT_NAME(referenced_object_id) AS ParentTable, delete_referential_action_desc AS OnDelete
FROM sys.foreign_keys
ORDER BY ParentTable, ChildTable;` },
      { h: 'Ключи, которым нельзя верить', write: true, setup: `ALTER TABLE Loans NOCHECK CONSTRAINT FK_Loans_Employees;
ALTER TABLE Accounts NOCHECK CONSTRAINT FK_Accounts_Clients;
ALTER TABLE Accounts CHECK CONSTRAINT FK_Accounts_Clients;`, sql: `SELECT name, is_disabled, is_not_trusted
FROM sys.foreign_keys
WHERE is_disabled = 1 OR is_not_trusted = 1
ORDER BY name;`, note: 'Первый ключ после загрузки забыли включить. Второй включили без проверки старых строк. Исправляет WITH CHECK CHECK CONSTRAINT.' }
    ],
    tips: ['По каким столбцам идёт связь, написано в <code>sys.foreign_key_columns</code>.', 'Удобнее один раз сохранить готовый запрос: см. рецепт «Все внешние ключи таблицы».'],
    see: ['sys-foreign-key-columns', 'recipe-foreign-keys', 'foreign-key', 'disable-constraint', 'err-547'], lesson: 'm19l2', page: 'sys-foreign-keys-transact-sql' });

  A({ id: 'sys-foreign-key-columns', title: 'sys.foreign_key_columns', aka: ['столбцы внешнего ключа', 'по какому столбцу связь', 'составной внешний ключ'],
    short: 'Пары столбцов внешнего ключа: какой столбец на какой ссылается',
    syntax: `SELECT constraint_object_id, constraint_column_id,
       parent_object_id, parent_column_id,
       referenced_object_id, referenced_column_id
FROM sys.foreign_key_columns`,
    params: [
      ['constraint_object_id', 'номер ключа из <code>sys.foreign_keys</code>'],
      ['constraint_column_id', 'номер пары: у составного ключа их несколько'],
      ['parent_column_id', 'столбец дочерней таблицы'],
      ['referenced_column_id', 'столбец главной таблицы']
    ],
    examples: [
      { h: 'Условия соединения для всех связей', sql: `SELECT OBJECT_NAME(k.constraint_object_id) AS ForeignKey,
    CONCAT(OBJECT_NAME(k.parent_object_id), '.', COL_NAME(k.parent_object_id, k.parent_column_id), ' = ',
           OBJECT_NAME(k.referenced_object_id), '.', COL_NAME(k.referenced_object_id, k.referenced_column_id)) AS JoinOn
FROM sys.foreign_key_columns k
ORDER BY ForeignKey, k.constraint_column_id;`, note: 'Готовая подсказка, как соединять таблицы чужой базы.' },
      { h: 'Внешние ключи без индекса', sql: `SELECT OBJECT_NAME(k.parent_object_id) AS TableName,
    COL_NAME(k.parent_object_id, k.parent_column_id) AS ColumnName
FROM sys.foreign_key_columns k
WHERE k.constraint_column_id = 1
  AND NOT EXISTS (SELECT 1 FROM sys.index_columns ic
                  WHERE ic.object_id = k.parent_object_id AND ic.column_id = k.parent_column_id
                    AND ic.key_ordinal = 1)
ORDER BY TableName, ColumnName;`, note: 'Индекс на столбец внешнего ключа сервер сам не создаёт. Без него медленны и соединения, и удаление из главной таблицы.' }
    ],
    see: ['sys-foreign-keys', 'recipe-foreign-keys', 'is-referential-constraints', 'join'], lesson: 'm19l2', page: 'sys-foreign-key-columns-transact-sql' });

  A({ id: 'sys-key-constraints', title: 'sys.key_constraints', aka: ['первичные ключи', 'список PRIMARY KEY', 'UNIQUE ограничения', 'имя первичного ключа'],
    short: 'Первичные ключи и ограничения уникальности',
    syntax: `SELECT name, parent_object_id, type, type_desc,
       unique_index_id, is_system_named
FROM sys.key_constraints`,
    params: [
      ['type', '<code>PK</code> — первичный ключ, <code>UQ</code> — уникальность'],
      ['unique_index_id', 'номер индекса, который держит этот ключ (<code>index_id</code> из <code>sys.indexes</code>)'],
      ['is_system_named', '1 — имя придумал сервер, например <code>PK__Visits__4D3AA1BE…</code>']
    ],
    examples: [
      { h: 'Столбцы первичных ключей', sql: `SELECT OBJECT_NAME(k.parent_object_id) AS TableName, k.name AS KeyName,
    STRING_AGG(COL_NAME(ic.object_id, ic.column_id), ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns
FROM sys.key_constraints k
JOIN sys.index_columns ic ON ic.object_id = k.parent_object_id AND ic.index_id = k.unique_index_id
WHERE k.type = 'PK'
GROUP BY k.parent_object_id, k.name
ORDER BY TableName;` },
      { h: 'Ключи с именем от сервера', write: true, setup: 'CREATE TABLE Visits (VisitID int NOT NULL PRIMARY KEY, Ticket int NOT NULL CONSTRAINT UQ_Visits_Ticket UNIQUE);', sql: `SELECT OBJECT_NAME(parent_object_id) AS TableName, type_desc, is_system_named
FROM sys.key_constraints
WHERE parent_object_id = OBJECT_ID(N'dbo.Visits')
ORDER BY type_desc;` }
    ],
    tips: ['Имя от сервера на каждом сервере своё, и скрипт изменения с таким именем не сработает у коллег. Называйте ключи сами: <code>CONSTRAINT PK_Visits PRIMARY KEY</code>.'],
    see: ['primary-key', 'unique-constraint', 'sys-index-columns', 'is-table-constraints'], lesson: 'm19l1', page: 'sys-key-constraints-transact-sql' });

  A({ id: 'sys-check-constraints', title: 'sys.check_constraints', aka: ['список CHECK', 'какие проверки в таблице', 'правила таблицы', 'условие проверки'],
    short: 'Проверки CHECK: текст условия и работает ли оно',
    syntax: `SELECT name, parent_object_id, definition, is_disabled, is_not_trusted
FROM sys.check_constraints`,
    params: [
      ['definition', 'текст условия, как его понял сервер. На настоящем сервере он переписан: <code>IN (…)</code> превращается в несколько <code>OR</code>'],
      ['parent_column_id', 'столбец, если проверка записана у столбца. 0 — проверка на всю таблицу'],
      ['is_disabled', '1 — проверка отключена'],
      ['is_not_trusted', '1 — старые строки не проверялись']
    ],
    examples: [
      { h: 'Правила таблицы', write: true, setup: `ALTER TABLE Loans ADD CONSTRAINT CK_Loans_Amount CHECK (Amount > 0);
ALTER TABLE Accounts WITH NOCHECK ADD CONSTRAINT CK_Accounts_Currency CHECK (Currency IN ('KGS', 'USD'));`, sql: `SELECT OBJECT_NAME(parent_object_id) AS TableName, name, definition, is_not_trusted
FROM sys.check_constraints
ORDER BY TableName;`, note: 'У второй проверки is_not_trusted = 1: её добавили WITH NOCHECK, и в таблице уже могут быть другие валюты.' },
      { h: 'Проверить старые строки и вернуть доверие', write: true, setup: 'ALTER TABLE Accounts WITH NOCHECK ADD CONSTRAINT CK_Accounts_Balance CHECK (Balance >= -1000000);', sql: `ALTER TABLE Accounts WITH CHECK CHECK CONSTRAINT CK_Accounts_Balance;
SELECT name, is_not_trusted FROM sys.check_constraints;`, note: 'Два CHECK подряд — не опечатка: первый велит проверить строки, второй включает ограничение.' }
    ],
    tips: ['Пришла ошибка 547 с именем <code>CK_…</code> — само условие найдёте здесь.'],
    see: ['check-constraint', 'is-check-constraints', 'sys-default-constraints', 'err-547'], lesson: 'm19l3', page: 'sys-check-constraints-transact-sql' });

  A({ id: 'sys-default-constraints', title: 'sys.default_constraints', aka: ['значения по умолчанию', 'список DEFAULT', 'имя DEFAULT', 'не удаляется столбец'],
    short: 'Значения по умолчанию: у какого столбца и какое',
    syntax: `SELECT name, parent_object_id, parent_column_id, definition, is_system_named
FROM sys.default_constraints`,
    params: [
      ['parent_column_id', 'номер столбца. Имя: <code>COL_NAME(parent_object_id, parent_column_id)</code>'],
      ['definition', 'выражение: <code>(getdate())</code>, <code>((0))</code>']
    ],
    body: '<p>Нужнее всего тогда, когда столбец не удаляется с ошибкой 5074: к нему привязано значение по умолчанию, а имя ему придумал сервер. Имя находят здесь и удаляют ограничение первым.</p>',
    examples: [
      { h: 'Все значения по умолчанию', write: true, setup: "CREATE TABLE Visits (VisitID int NOT NULL, VisitDate datetime NOT NULL CONSTRAINT DF_Visits_Date DEFAULT GETDATE(), Status nvarchar(20) NOT NULL CONSTRAINT DF_Visits_Status DEFAULT N'новый');", sql: `SELECT OBJECT_NAME(parent_object_id) AS TableName,
    COL_NAME(parent_object_id, parent_column_id) AS ColumnName, name, definition
FROM sys.default_constraints
ORDER BY TableName, ColumnName;` },
      { h: 'Найти имя и удалить вместе со столбцом', write: true, setup: 'CREATE TABLE Visits (VisitID int NOT NULL, Rating int NOT NULL DEFAULT 5);', sql: `DECLARE @sql nvarchar(max);
SELECT @sql = N'ALTER TABLE dbo.Visits DROP CONSTRAINT ' + QUOTENAME(name)
FROM sys.default_constraints
WHERE parent_object_id = OBJECT_ID(N'dbo.Visits')
  AND COL_NAME(parent_object_id, parent_column_id) = N'Rating';
EXEC (@sql);
ALTER TABLE dbo.Visits DROP COLUMN Rating;
SELECT name FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.Visits');` }
    ],
    see: ['default-constraint', 'drop-column', 'err-5074', 'sys-columns'], lesson: 'm18l4', page: 'sys-default-constraints-transact-sql' });

  A({ id: 'sys-identity-columns', title: 'sys.identity_columns, sys.computed_columns', aka: ['автонумерация', 'последний номер IDENTITY', 'переполнение int', 'вычисляемые столбцы', 'формула столбца'],
    short: 'Столбцы с автонумерацией (последний номер) и вычисляемые столбцы (формула)',
    syntax: `SELECT object_id, name, seed_value, increment_value, last_value
FROM sys.identity_columns

SELECT object_id, name, definition, is_persisted
FROM sys.computed_columns`,
    params: [
      ['seed_value, increment_value', 'с какого номера начали и с каким шагом'],
      ['last_value', 'последний выданный номер. <code>NULL</code> — ещё ни одного'],
      ['definition', 'формула вычисляемого столбца'],
      ['is_persisted', '1 — результат хранится в таблице, 0 — считается при чтении']
    ],
    examples: [
      { h: 'Сколько номеров ещё осталось', write: true, setup: `CREATE TABLE Visits (VisitID smallint IDENTITY(1, 1) NOT NULL, Note nvarchar(50));
SET IDENTITY_INSERT Visits ON;
INSERT INTO Visits (VisitID, Note) VALUES (31000, N'после переноса');
SET IDENTITY_INSERT Visits OFF;`, sql: `SELECT OBJECT_NAME(ic.object_id) AS TableName, ic.name, TYPE_NAME(c.system_type_id) AS TypeName,
    CAST(ic.last_value AS int) AS LastValue,
    CAST(100.0 * CAST(ic.last_value AS int) / 32767 AS decimal(5, 1)) AS UsedPercent
FROM sys.identity_columns ic
JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
WHERE TYPE_NAME(c.system_type_id) = 'smallint';`, note: 'Когда номера кончатся, вставка остановится с ошибкой 8115. У smallint потолок 32 767, у int — 2 147 483 647.' },
      { h: 'Формулы вычисляемых столбцов', write: true, setup: 'ALTER TABLE Loans ADD YearInterest AS (Amount * InterestRate / 100);', sql: `SELECT OBJECT_NAME(object_id) AS TableName, name, definition, is_persisted
FROM sys.computed_columns;` }
    ],
    see: ['identity', 'computed-columns', 'ident-current', 'dbcc-checkident', 'err-8115'], lesson: 'm17l3', page: 'sys-identity-columns-transact-sql' });

  A({ id: 'sys-views', title: 'sys.views', aka: ['список представлений', 'какие представления есть'],
    short: 'Список представлений базы',
    syntax: `SELECT name, object_id, schema_id, create_date, modify_date, with_check_option
FROM sys.views`,
    params: [
      ['with_check_option', '1 — создано с <code>WITH CHECK OPTION</code>'],
      ['modify_date', 'когда представление меняли'],
      ['текст запроса', 'лежит в <code>sys.sql_modules</code>, здесь его нет']
    ],
    examples: [
      { h: 'Представления и таблицы, из которых они читают', write: true, setup: `CREATE VIEW vOsh AS SELECT ClientID, LastName FROM dbo.Clients WHERE City = N'Ош';
GO
CREATE VIEW vOverdue AS SELECT l.LoanID, c.LastName FROM dbo.Loans l JOIN dbo.Clients c ON c.ClientID = l.ClientID WHERE l.Status = N'Просрочен';`, sql: `SELECT v.name AS ViewName, d.referenced_entity_name AS UsesObject
FROM sys.views v
JOIN sys.sql_expression_dependencies d ON d.referencing_id = v.object_id
ORDER BY ViewName, UsesObject;` },
      { h: 'Представления, которые стоит обновить', write: true, setup: `CREATE VIEW vOsh AS SELECT ClientID, LastName FROM dbo.Clients WHERE City = N'Ош';`, sql: `SELECT v.name, m.is_schema_bound
FROM sys.views v
JOIN sys.sql_modules m ON m.object_id = v.object_id
WHERE m.is_schema_bound = 0;`, note: 'После изменения таблиц такому представлению может понадобиться sp_refreshview: список его столбцов запомнен при создании.' }
    ],
    see: ['create-view', 'sys-sql-modules', 'is-views', 'dependencies'], lesson: 'm20l1', page: 'sys-views-transact-sql' });

  A({ id: 'sys-procedures', title: 'sys.procedures', aka: ['список процедур', 'какие процедуры есть', 'хранимые процедуры базы'],
    short: 'Список хранимых процедур базы',
    syntax: `SELECT name, object_id, schema_id, type_desc, create_date, modify_date
FROM sys.procedures`,
    params: [
      ['type_desc', '<code>SQL_STORED_PROCEDURE</code> — обычная, <code>CLR_STORED_PROCEDURE</code> — на .NET'],
      ['modify_date', 'когда последний раз выполняли <code>ALTER PROCEDURE</code>'],
      ['is_auto_executed', '1 — запускается сама при старте сервера (только в master)']
    ],
    examples: [
      { h: 'Процедуры и число параметров', write: true, setup: `CREATE PROCEDURE dbo.GetClient @ClientID int AS SELECT * FROM dbo.Clients WHERE ClientID = @ClientID;
GO
CREATE PROCEDURE dbo.LoansByCity @City nvarchar(50), @Status nvarchar(20) = NULL AS SELECT l.* FROM dbo.Loans l JOIN dbo.Clients c ON c.ClientID = l.ClientID WHERE c.City = @City AND (@Status IS NULL OR l.Status = @Status);`, sql: `SELECT p.name, COUNT(pr.parameter_id) AS Params
FROM sys.procedures p
LEFT JOIN sys.parameters pr ON pr.object_id = p.object_id
GROUP BY p.name
ORDER BY p.name;` },
      { h: 'Найти процедуру по слову в тексте', write: true, setup: `CREATE PROCEDURE dbo.LoansByCity @City nvarchar(50) AS SELECT l.* FROM dbo.Loans l JOIN dbo.Clients c ON c.ClientID = l.ClientID WHERE c.City = @City;`, sql: `SELECT p.name
FROM sys.procedures p
JOIN sys.sql_modules m ON m.object_id = p.object_id
WHERE m.definition LIKE N'%Loans%';` }
    ],
    see: ['sys-sql-modules', 'sys-parameters', 'create-procedure', 'is-routines', 'sp-helptext'], lesson: 'm22l1', page: 'sys-procedures-transact-sql' });

  A({ id: 'sys-sql-modules', title: 'sys.sql_modules', aka: ['текст процедуры', 'исходный код', 'найти в коде', 'где используется таблица', 'definition'],
    short: 'Текст процедур, функций, представлений и триггеров',
    syntax: `SELECT object_id, definition, uses_ansi_nulls, uses_quoted_identifier,
       is_schema_bound
FROM sys.sql_modules`,
    params: [
      ['definition', 'полный текст команды <code>CREATE</code>. <code>NULL</code> — нет права на просмотр или объект зашифрован (<code>WITH ENCRYPTION</code>)'],
      ['is_schema_bound', '1 — создан с <code>SCHEMABINDING</code>'],
      ['execute_as_principal_id', 'от чьего имени выполняется; <code>NULL</code> — от имени вызвавшего']
    ],
    examples: [
      { h: 'Где в коде встречается слово', write: true, setup: `CREATE VIEW vOverdue AS SELECT LoanID, ClientID, Amount FROM dbo.Loans WHERE Status = N'Просрочен';
GO
CREATE PROCEDURE dbo.CloseLoan @LoanID int AS UPDATE dbo.Loans SET Status = N'Закрыт' WHERE LoanID = @LoanID;`, sql: `SELECT o.type_desc, o.name
FROM sys.sql_modules m
JOIN sys.objects o ON o.object_id = m.object_id
WHERE m.definition LIKE N'%Status%'
ORDER BY o.name;`, note: 'Находит и комментарии, и имена, собранные в строку для динамического SQL. Список зависимостей такое не увидит.' },
      { h: 'Прочитать текст целиком', write: true, setup: `CREATE VIEW vOverdue AS SELECT LoanID, ClientID, Amount FROM dbo.Loans WHERE Status = N'Просрочен';`, sql: `SELECT definition
FROM sys.sql_modules
WHERE object_id = OBJECT_ID(N'dbo.vOverdue');` }
    ],
    tips: ['Право видеть текст — <code>VIEW DEFINITION</code>. Имя процедуры видно, а <code>definition</code> пуст — попросите это право.', 'Подчёркивание в <code>LIKE</code> означает любой символ: ищете <code>Client_ID</code> — пишите <code>Client[_]ID</code>.'],
    see: ['sp-helptext', 'object-source', 'recipe-find-in-code', 'sys-procedures'], lesson: 'm22l1', page: 'sys-sql-modules-transact-sql' });

  A({ id: 'sys-parameters', title: 'sys.parameters', aka: ['параметры процедуры', 'какие параметры у процедуры', 'параметры функции'],
    short: 'Параметры процедур и функций: тип, порядок, OUTPUT',
    syntax: `SELECT object_id, name, parameter_id, system_type_id, user_type_id,
       max_length, precision, scale, is_output, has_default_value
FROM sys.parameters`,
    params: [
      ['parameter_id', 'номер по порядку. 0 — возвращаемое значение скалярной функции'],
      ['is_output', '1 — параметр <code>OUTPUT</code>'],
      ['has_default_value', 'заполнен только у объектов CLR. У обычных процедур всегда 0, даже если значение по умолчанию есть']
    ],
    examples: [
      { h: 'Параметры процедуры', write: true, setup: `CREATE PROCEDURE dbo.AddClientNote @ClientID int, @Note nvarchar(200), @Rate decimal(5, 2) = 1, @NewID int OUTPUT AS SET @NewID = @ClientID;`, sql: `SELECT parameter_id, name, TYPE_NAME(system_type_id) AS TypeName, max_length, is_output
FROM sys.parameters
WHERE object_id = OBJECT_ID(N'dbo.AddClientNote')
ORDER BY parameter_id;`, note: 'max_length в байтах: nvarchar(200) — это 400.' },
      { h: 'Процедуры, которые возвращают значение через OUTPUT', write: true, setup: `CREATE PROCEDURE dbo.LoansTotal @City nvarchar(50), @Total decimal(18, 2) OUTPUT AS SELECT @Total = SUM(l.Amount) FROM dbo.Loans l JOIN dbo.Clients c ON c.ClientID = l.ClientID WHERE c.City = @City;
GO
CREATE PROCEDURE dbo.GetClient @ClientID int AS SELECT * FROM dbo.Clients WHERE ClientID = @ClientID;`, sql: `SELECT OBJECT_NAME(object_id) AS ProcName, name
FROM sys.parameters
WHERE is_output = 1 AND parameter_id > 0;` }
    ],
    tips: ['Значение параметра по умолчанию T-SQL в каталоге не хранит. Его видно только в тексте процедуры.'],
    see: ['sys-procedures', 'procedure-parameters', 'output-parameters', 'sp-help'], lesson: 'm22l2', page: 'sys-parameters-transact-sql' });

  A({ id: 'sys-triggers', title: 'sys.triggers', aka: ['список триггеров', 'отключённые триггеры', 'есть ли триггер на таблице'],
    short: 'Триггеры таблиц, представлений и базы; включены ли они',
    syntax: `SELECT name, object_id, parent_class_desc, parent_id, type_desc,
       is_disabled, is_instead_of_trigger, create_date, modify_date
FROM sys.triggers`,
    params: [
      ['parent_class_desc', '<code>OBJECT_OR_COLUMN</code> — триггер таблицы, <code>DATABASE</code> — триггер на события базы'],
      ['parent_id', 'номер таблицы; у триггера базы — 0'],
      ['is_disabled', '1 — отключён'],
      ['is_instead_of_trigger', '1 — <code>INSTEAD OF</code>, 0 — <code>AFTER</code>']
    ],
    body: '<p>Триггер — невидимый участник любой команды. Данные меняются «сами» или вставка медленная — первым делом посмотрите сюда.</p>',
    examples: [
      { h: 'Триггеры и их таблицы', write: true, setup: `CREATE TABLE Log (LogID int IDENTITY PRIMARY KEY, Txt nvarchar(100));
GO
CREATE TRIGGER trLoansLog ON Loans AFTER UPDATE AS INSERT INTO Log (Txt) SELECT N'кредит ' + CAST(LoanID AS nvarchar(10)) FROM inserted;
GO
CREATE TRIGGER trNoDrop ON DATABASE FOR DROP_TABLE AS PRINT N'Удаление таблиц запрещено';
GO
DISABLE TRIGGER trLoansLog ON Loans;`, sql: `SELECT name, parent_class_desc, OBJECT_NAME(parent_id) AS TableName,
    is_disabled, is_instead_of_trigger
FROM sys.triggers
ORDER BY name;`, note: 'Триггер журнала отключён: кто-то загружал данные и забыл его включить.' },
      { h: 'Есть ли триггеры на таблице', write: true, setup: `CREATE TRIGGER trNoDelete ON Clients INSTEAD OF DELETE AS PRINT N'Клиентов не удаляем';`, sql: `SELECT name, is_disabled, is_instead_of_trigger
FROM sys.triggers
WHERE parent_id = OBJECT_ID(N'dbo.Clients');`, note: 'DELETE «выполняется», а строки на месте — вот и ответ.' }
    ],
    tips: ['На какие события настроен триггер, видно в <code>sys.trigger_events</code>. Триггеры на вход и на события сервера — в <code>sys.server_triggers</code>.'],
    see: ['trigger-after', 'ddl-trigger', 'disable-trigger', 'sys-objects'], lesson: 'm23l3', page: 'sys-triggers-transact-sql' });

  A({ id: 'sys-sequences', title: 'sys.sequences', aka: ['список последовательностей', 'текущее значение SEQUENCE'],
    short: 'Последовательности: шаг, границы, текущее значение',
    syntax: `SELECT name, start_value, increment, minimum_value, maximum_value,
       is_cycling, is_cached, cache_size, current_value, is_exhausted
FROM sys.sequences`,
    params: [
      ['current_value', 'последнее выданное значение. До первой выдачи — начальное'],
      ['is_cycling', '1 — после максимума начнёт сначала'],
      ['cache_size', 'сколько номеров держится в памяти. После сбоя сервера они могут пропасть'],
      ['is_exhausted', '1 — номера кончились']
    ],
    examples: [
      { h: 'Сколько выдано', write: true, setup: `CREATE SEQUENCE dbo.DocNumber AS int START WITH 1000 INCREMENT BY 1 MAXVALUE 9999;
SELECT NEXT VALUE FOR dbo.DocNumber;
SELECT NEXT VALUE FOR dbo.DocNumber;`, sql: `SELECT name, start_value, increment, maximum_value, current_value
FROM sys.sequences;` },
      { h: 'Скоро закончатся номера', write: true, setup: `CREATE SEQUENCE dbo.DocNumber AS int START WITH 9500 INCREMENT BY 1 MAXVALUE 9999;
CREATE SEQUENCE dbo.OrderNumber AS bigint START WITH 1;
SELECT NEXT VALUE FOR dbo.DocNumber;`, sql: `SELECT name, CAST(current_value AS bigint) AS CurrentValue, CAST(maximum_value AS bigint) AS MaxValue
FROM sys.sequences
WHERE is_cycling = 0 AND CAST(current_value AS float) / CAST(maximum_value AS float) > 0.9;` }
    ],
    see: ['create-sequence', 'next-value-for', 'sys-identity-columns'], lesson: 'm17l3', since: '2012', page: 'sys-sequences-transact-sql' });

  A({ id: 'sys-synonyms', title: 'sys.synonyms', aka: ['список синонимов', 'куда указывает синоним'],
    short: 'Синонимы и объекты, на которые они указывают',
    syntax: 'SELECT name, object_id, schema_id, base_object_name\nFROM sys.synonyms',
    params: [['base_object_name', 'настоящее имя объекта — как его написали в <code>CREATE SYNONYM</code>, в квадратных скобках']],
    examples: [
      { h: 'Синонимы, которые никуда не ведут', write: true, setup: `CREATE SYNONYM dbo.Kurs FOR dbo.CurrencyRates;
CREATE SYNONYM dbo.OldClients FOR dbo.Clients_2020;`, sql: `SELECT name, base_object_name,
    IIF(OBJECT_ID(base_object_name) IS NULL, N'объекта нет', N'в порядке') AS State
FROM sys.synonyms
ORDER BY name;`, note: 'При создании синонима сервер не проверяет, есть ли объект. Ошибка появится только при обращении.' }
    ],
    see: ['synonym', 'object-id', 'err-208'], lesson: 'm20l3', page: 'sys-synonyms-transact-sql' });

  A({ id: 'sys-partitions', title: 'sys.partitions', aka: ['число строк в таблице', 'секции таблицы', 'быстро посчитать строки', 'сжатие таблицы'],
    short: 'Секции таблиц и индексов: число строк и сжатие. У любой таблицы есть хотя бы одна',
    syntax: `SELECT partition_id, object_id, index_id, partition_number,
       rows, data_compression_desc
FROM sys.partitions`,
    params: [
      ['partition_number', 'номер секции с 1. У обычной таблицы — только 1'],
      ['rows', '<b>примерное</b> число строк в секции'],
      ['index_id', '0 или 1 — сама таблица, больше 1 — некластеризованные индексы'],
      ['data_compression_desc', '<code>NONE</code>, <code>ROW</code>, <code>PAGE</code>, <code>COLUMNSTORE</code>, <code>COLUMNSTORE_ARCHIVE</code>']
    ],
    examples: [
      { h: 'Число строк без COUNT(*)', sql: `SELECT SUM(rows) AS Rows
FROM sys.partitions
WHERE object_id = OBJECT_ID(N'dbo.Transactions') AND index_id IN (0, 1);`, note: 'Без условия на index_id каждый дополнительный индекс посчитает те же строки ещё раз.' },
      { h: 'Строки по секциям', write: true, setup: `CREATE PARTITION FUNCTION pfHalf (date) AS RANGE RIGHT FOR VALUES ('2025-07-01', '2026-01-01');
CREATE PARTITION SCHEME psHalf AS PARTITION pfHalf ALL TO ([PRIMARY]);
CREATE TABLE LoansArc (LoanID int NOT NULL, IssueDate date NOT NULL, Amount decimal(18, 2) NOT NULL) ON psHalf (IssueDate);
INSERT INTO LoansArc SELECT LoanID, IssueDate, Amount FROM Loans;`, sql: `SELECT partition_number, rows, data_compression_desc
FROM sys.partitions
WHERE object_id = OBJECT_ID(N'dbo.LoansArc')
ORDER BY partition_number;` }
    ],
    tips: ['Точное число даёт только <code>COUNT(*)</code>. Для отчёта берите его, для «примерно сколько» — это представление.'],
    see: ['recipe-table-sizes', 'partitioning', 'data-compression', 'sp-spaceused', 'dm-db-partition-stats'], lesson: 'm27l2', page: 'sys-partitions-transact-sql' });

  A({ id: 'sys-stats', title: 'sys.stats', aka: ['список статистик', 'статистика таблицы', '_WA_Sys', 'когда обновлялась статистика'],
    short: 'Статистика: по каким столбцам есть, кто создал, есть ли фильтр',
    syntax: `SELECT object_id, stats_id, name, auto_created, user_created,
       no_recompute, has_filter, filter_definition
FROM sys.stats`,
    params: [
      ['auto_created', '1 — сервер создал сам, имя начинается с <code>_WA_Sys_</code>'],
      ['user_created', '1 — создана командой <code>CREATE STATISTICS</code>'],
      ['оба 0', 'статистика индекса: она появляется вместе с ним'],
      ['no_recompute', '1 — автоматическое обновление выключено']
    ],
    body: '<p>По статистике сервер угадывает, сколько строк вернёт условие, и выбирает план. Столбцы — в <code>sys.stats_columns</code>, свежесть — в функции <code>sys.dm_db_stats_properties</code>.</p>',
    examples: [
      { h: 'Когда обновлялась и сколько изменений с тех пор', write: true, setup: `CREATE STATISTICS st_Loans_Status ON Loans (Status) WITH FULLSCAN;
UPDATE Loans SET Status = N'Закрыт' WHERE Status = N'Просрочен';`, sql: `SELECT s.name, STATS_DATE(s.object_id, s.stats_id) AS LastUpdated, p.rows, p.modification_counter
FROM sys.stats s
CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) p
WHERE s.object_id = OBJECT_ID(N'dbo.Loans');` },
      { h: 'По каким столбцам статистика', write: true, setup: 'CREATE STATISTICS st_City_Type ON Clients (City, ClientType);', sql: `SELECT s.name, sc.stats_column_id AS N, COL_NAME(sc.object_id, sc.column_id) AS ColumnName
FROM sys.stats s
JOIN sys.stats_columns sc ON sc.object_id = s.object_id AND sc.stats_id = s.stats_id
WHERE s.object_id = OBJECT_ID(N'dbo.Clients')
ORDER BY s.name, sc.stats_column_id;` }
    ],
    tips: ['Много изменений и старая дата — повод выполнить <code>UPDATE STATISTICS</code>.'],
    see: ['statistics', 'update-statistics', 'dbcc-show-statistics', 'stats-date', 'create-statistics'], lesson: 'm31l1', page: 'sys-stats-transact-sql' });

  A({ id: 'sys-dependencies', title: 'sys.sql_expression_dependencies', aka: ['кто использует таблицу', 'зависимости объекта', 'что сломается, если удалить', 'sp_depends'],
    short: 'Кто на кого ссылается по имени: какие процедуры и представления используют таблицу',
    syntax: `SELECT referencing_id, referenced_schema_name, referenced_entity_name, referenced_id
FROM sys.sql_expression_dependencies`,
    params: [
      ['referencing_id', 'кто ссылается: номер процедуры, представления, функции'],
      ['referenced_entity_name', 'на что ссылается: имя таблицы или другого объекта'],
      ['referenced_id', 'номер этого объекта, <code>NULL</code> — его нет или он в другой базе'],
      ['referenced_database_name', 'другая база, если имя из трёх частей']
    ],
    examples: [
      { h: 'Кто пользуется таблицей', write: true, setup: `CREATE VIEW vOverdue AS SELECT l.LoanID, c.LastName FROM dbo.Loans l JOIN dbo.Clients c ON c.ClientID = l.ClientID WHERE l.Status = N'Просрочен';
GO
CREATE PROCEDURE dbo.GetClient @ClientID int AS SELECT * FROM dbo.Clients WHERE ClientID = @ClientID;`, sql: `SELECT OBJECT_NAME(referencing_id) AS UsedBy
FROM sys.sql_expression_dependencies
WHERE referenced_entity_name = N'Clients'
ORDER BY UsedBy;` },
      { h: 'Из чего собрана процедура', write: true, setup: `CREATE PROCEDURE dbo.ClientCard @ClientID int AS
SELECT c.LastName, a.AccountNumber, l.Amount
FROM dbo.Clients c
LEFT JOIN dbo.Accounts a ON a.ClientID = c.ClientID
LEFT JOIN dbo.Loans l ON l.ClientID = c.ClientID
WHERE c.ClientID = @ClientID;`, sql: `SELECT referenced_schema_name, referenced_entity_name
FROM sys.sql_expression_dependencies
WHERE referencing_id = OBJECT_ID(N'dbo.ClientCard')
ORDER BY referenced_entity_name;` }
    ],
    tips: ['Динамический SQL сюда не попадает: имя таблицы внутри строки сервер не разбирает. Дополняйте поиском по тексту в <code>sys.sql_modules</code>.', 'Старую процедуру <code>sp_depends</code> Microsoft советует больше не использовать.'],
    see: ['dependencies', 'recipe-find-in-code', 'schemabinding', 'sys-sql-modules'], lesson: 'm20l1', page: 'sys-sql-expression-dependencies-transact-sql' });

  A({ id: 'sys-databases', title: 'sys.databases', aka: ['список баз', 'состояние базы', 'модель восстановления', 'параметры баз', 'suspect', 'RESTORING'],
    short: 'Все базы сервера и их параметры: состояние, модель восстановления, совместимость',
    syntax: `SELECT name, database_id, state_desc, recovery_model_desc, compatibility_level,
       collation_name, user_access_desc, is_read_only, log_reuse_wait_desc
FROM sys.databases`,
    params: [
      ['database_id', '1 master, 2 tempdb, 3 model, 4 msdb, дальше — ваши базы'],
      ['state_desc', '<code>ONLINE</code>, <code>RESTORING</code>, <code>RECOVERING</code>, <code>RECOVERY_PENDING</code>, <code>SUSPECT</code>, <code>EMERGENCY</code>, <code>OFFLINE</code>'],
      ['recovery_model_desc', '<code>FULL</code>, <code>BULK_LOGGED</code>, <code>SIMPLE</code>'],
      ['compatibility_level', '100 — 2008, 110 — 2012, 120 — 2014, 130 — 2016, 140 — 2017, 150 — 2019, 160 — 2022, 170 — 2025'],
      ['log_reuse_wait_desc', 'почему журнал не освобождается: <code>NOTHING</code>, <code>LOG_BACKUP</code>, <code>ACTIVE_TRANSACTION</code>…'],
      ['is_read_committed_snapshot_on', '1 — чтение не ждёт запись (RCSI)'],
      ['is_auto_shrink_on, is_auto_close_on', 'должны быть 0']
    ],
    examples: [
      { h: 'Базы и главное о них', sql: `SELECT name, state_desc, recovery_model_desc, compatibility_level, log_reuse_wait_desc
FROM sys.databases
WHERE database_id > 4
ORDER BY name;` },
      { h: 'Базы с опасными параметрами', write: true, setup: `ALTER DATABASE Cargo SET AUTO_SHRINK ON;
ALTER DATABASE Sewing SET PAGE_VERIFY NONE;`, sql: `SELECT name, is_auto_shrink_on, is_auto_close_on, page_verify_option_desc
FROM sys.databases
WHERE is_auto_shrink_on = 1 OR is_auto_close_on = 1 OR page_verify_option_desc <> 'CHECKSUM';`, note: 'Сжатие по расписанию рвёт индексы на куски, а без CHECKSUM сервер не заметит испорченную страницу.' }
    ],
    tips: ['База в состоянии <code>RESTORING</code> ждёт следующую копию. Если копий больше нет, её открывает <code>RESTORE DATABASE имя WITH RECOVERY</code>.', 'Один параметр удобнее спросить функцией <code>DATABASEPROPERTYEX</code>.'],
    see: ['database-options', 'alter-database', 'recovery-models', 'sys-master-files', 'databasepropertyex', 'log-full'], lesson: 'm28l2', page: 'sys-databases-transact-sql' });

  A({ id: 'sys-database-files', title: 'sys.database_files', aka: ['файлы базы', 'где лежит база', 'размер файла базы', 'mdf ldf', 'свободное место в файле'],
    short: 'Файлы текущей базы: путь, размер, прирост, предел',
    syntax: `SELECT file_id, type_desc, name, physical_name, state_desc,
       size, max_size, growth, is_percent_growth
FROM sys.database_files`,
    params: [
      ['size', 'размер <b>в страницах по 8 КБ</b>. Мегабайты: <code>size / 128.0</code>'],
      ['type_desc', '<code>ROWS</code> — данные, <code>LOG</code> — журнал'],
      ['max_size', '−1 — расти до конца диска, 268435456 — предел журнала в 2 ТБ, 0 — расти нельзя'],
      ['growth', 'на сколько расти: страниц или процентов — смотрите <code>is_percent_growth</code>. 0 — не растёт'],
      ['name, physical_name', 'логическое имя (для команд) и путь на диске']
    ],
    examples: [
      { h: 'Размер, занято, прирост', sql: `SELECT name, type_desc, physical_name,
    size / 128 AS SizeMB,
    FILEPROPERTY(name, 'SpaceUsed') / 128 AS UsedMB,
    IIF(is_percent_growth = 1, CONCAT(growth, '%'), CONCAT(growth / 128, ' MB')) AS Growth
FROM sys.database_files;` },
      { h: 'Файлы, которые растут на проценты', write: true, setup: `ALTER DATABASE Bank MODIFY FILE (NAME = Bank_log, FILEGROWTH = 10%);`, sql: `SELECT name, growth, is_percent_growth
FROM sys.database_files
WHERE is_percent_growth = 1;`, note: '10% от журнала в 200 ГБ — это 20 ГБ за один раз. Задавайте прирост в мегабайтах.' }
    ],
    tips: ['Файлы всех баз сразу — в <code>sys.master_files</code>.'],
    see: ['sys-master-files', 'files-and-filegroups', 'database-files-alter', 'dbcc-shrinkfile', 'file-name'], lesson: 'm28l2', page: 'sys-database-files-transact-sql' });

  A({ id: 'sys-master-files', title: 'sys.master_files', aka: ['файлы всех баз', 'размер всех баз', 'где лежат базы', 'сколько места занимают базы'],
    short: 'Файлы всех баз сервера: путь, размер, прирост',
    syntax: `SELECT database_id, file_id, type_desc, name, physical_name,
       size, max_size, growth, is_percent_growth
FROM sys.master_files`,
    params: [
      ['database_id', 'база. Имя даёт <code>DB_NAME(database_id)</code>'],
      ['остальное', 'как в <code>sys.database_files</code>: размер в страницах по 8 КБ']
    ],
    examples: [
      { h: 'Размер каждой базы', sql: `SELECT DB_NAME(database_id) AS DatabaseName,
    SUM(IIF(type_desc = 'ROWS', size, 0)) / 128 AS DataMB,
    SUM(IIF(type_desc = 'LOG', size, 0)) / 128 AS LogMB
FROM sys.master_files
GROUP BY database_id
ORDER BY DataMB DESC, DatabaseName;` },
      { h: 'Сколько места на дисках с базами', sql: `SELECT DISTINCT v.volume_mount_point AS Disk,
    v.total_bytes / 1073741824 AS TotalGB, v.available_bytes / 1073741824 AS FreeGB
FROM sys.master_files f
CROSS APPLY sys.dm_os_volume_stats(f.database_id, f.file_id) v;` }
    ],
    tips: ['У tempdb здесь начальный размер — с каким она запустится. Текущий смотрите в <code>tempdb.sys.database_files</code>.', 'Занятое место внутри файлов отсюда не видно: <code>FILEPROPERTY</code> работает только в своей базе.'],
    see: ['sys-database-files', 'sys-databases', 'disk-full', 'files-and-filegroups'], lesson: 'm28l2', page: 'sys-master-files-transact-sql' });

  A({ id: 'sys-configurations', title: 'sys.configurations', aka: ['параметры сервера', 'настройки сервера', 'value_in_use', 'изменённые настройки'],
    short: 'Все параметры сервера: что задано и что действует сейчас',
    syntax: `SELECT name, value, value_in_use, minimum, maximum,
       is_dynamic, is_advanced, description
FROM sys.configurations`,
    params: [
      ['value', 'что задали через <code>sp_configure</code>'],
      ['value_in_use', 'что действует сейчас'],
      ['is_dynamic', '1 — применяется сразу после <code>RECONFIGURE</code>, 0 — после перезапуска службы'],
      ['is_advanced', '1 — виден в <code>sp_configure</code> только после <code>show advanced options</code>. Здесь видны все']
    ],
    examples: [
      { h: 'Параметры, на которые смотрят первыми', sql: `SELECT name, value_in_use, is_dynamic
FROM sys.configurations
WHERE name IN ('max server memory (MB)', 'max degree of parallelism',
    'cost threshold for parallelism', 'optimize for ad hoc workloads',
    'backup compression default', 'xp_cmdshell')
ORDER BY name;` },
      { h: 'Задано, но не применено', write: true, setup: `EXEC sp_configure 'show advanced options', 1;
RECONFIGURE;
EXEC sp_configure 'max server memory (MB)', 24576;`, sql: `SELECT name, value, value_in_use
FROM sys.configurations
WHERE value <> value_in_use;`, note: 'Число поменяли, а RECONFIGURE забыли. Сервер живёт со старым значением.' }
    ],
    see: ['sp-configure', 'server-memory', 'maxdop', 'xp-cmdshell', 'err-15281'], lesson: 'm28l3', page: 'sys-configurations-transact-sql' });
})();
