/* Справочник: индексы, планы запросов, статистика, настройка скорости. Формат — _docs.js. Проверка: node tools/validate-docs.js performance
   Планы и чтения считает js/engine/tsql-plan.js, служебные представления сервера — tsql-admin.js. */
(function () {
  'use strict';
  var T = 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/', Q = 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/',
    R = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/', OPS = R + 'showplan-logical-and-physical-operators-reference';
  // Какие столбцы в индексах таблицы — запрос для примеров
  var IXCOLS = `SELECT i.name, i.type_desc, i.is_unique,
       STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name END, ', ') AS KeyColumns,
       STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') AS Included
FROM sys.indexes i
JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
WHERE i.object_id = OBJECT_ID('@')
GROUP BY i.name, i.type_desc, i.is_unique;`;
  function ix(t) { return IXCOLS.replace('@', t); }

  DOCS.add([
    /* ---------- Индексы ---------- */
    {
      id: 'create-index', cat: 'performance', order: 1, title: 'CREATE INDEX', aka: ['создать индекс', 'ускорить запрос', 'индекс', 'index'],
      short: 'Создаёт индекс — «алфавитный указатель», по которому строки находят без чтения всей таблицы',
      syntax: `CREATE [UNIQUE] [CLUSTERED | NONCLUSTERED] INDEX имя
ON таблица (столбец1 [ASC | DESC], столбец2)
[INCLUDE (столбец3, столбец4)]
[WHERE условие]
[WITH (FILLFACTOR = 90, ONLINE = ON, DROP_EXISTING = ON, DATA_COMPRESSION = PAGE)]
[ON файловая_группа];`,
      params: [
        ['(столбцы)', 'ключ индекса. Порядок важен. До 32 столбцов и 1700 байт (у кластеризованного — 900)'],
        ['INCLUDE', 'столбцы «в придачу»: искать по ним нельзя, но не придётся идти за ними в таблицу'],
        ['WHERE', 'индексировать только часть строк'],
        ['ONLINE = ON', 'не блокировать таблицу на время создания. Только в редакции Enterprise и в Azure'],
        ['DROP_EXISTING = ON', 'заменить индекс с таким же именем одним действием'],
        ['FILLFACTOR', 'на сколько процентов заполнять страницы. По умолчанию — полностью']
      ],
      body: '<p>Индекс ускоряет чтение и замедляет запись: каждый <code>INSERT</code>, <code>DELETE</code> и <code>UPDATE</code> его столбцов меняет и таблицу, и индекс. Пять продуманных индексов лучше двадцати случайных.</p><p>Кандидаты: столбцы внешних ключей, столбцы из <code>WHERE</code>, <code>JOIN</code> и <code>ORDER BY</code> частых запросов.</p>',
      examples: [
        { h: 'Индекс под частый запрос', write: true,
          sql: `CREATE NONCLUSTERED INDEX IX_Transactions_Account_Date
ON Transactions (AccountID, TransDate)
INCLUDE (Amount, TransType);

-- этот запрос теперь найдёт строки сразу
SELECT TOP (3) TransDate, TransType, Amount
FROM Transactions
WHERE AccountID = 1001 AND TransDate >= '20260801'
ORDER BY TransDate;` },
        { h: 'Какие индексы есть у таблицы', setup: `CREATE INDEX IX_Transactions_Account_Date ON Transactions (AccountID, TransDate) INCLUDE (Amount, TransType);`,
          sql: ix('Transactions') }
      ],
      tips: ['Называйте по содержанию: <code>IX_Таблица_Столбцы</code>.', 'На большой рабочей таблице создавайте индекс в тихое время: без <code>ONLINE</code> изменения будут ждать.', 'Прежде чем создать новый, проверьте, нельзя ли расширить имеющийся.'],
      see: ['clustered-index', 'nonclustered-index', 'include-columns', 'index-key-order', 'filtered-index', 'unused-indexes'], lesson: 'm25l2',
      link: T + 'create-index-transact-sql'
    },
    {
      id: 'alter-index', cat: 'performance', order: 2, title: 'ALTER INDEX', aka: ['перестроить индекс', 'REBUILD', 'REORGANIZE', 'отключить индекс', 'DISABLE'],
      short: 'Перестраивает, упорядочивает или отключает индекс',
      syntax: `ALTER INDEX имя | ALL ON таблица
    REBUILD [WITH (ONLINE = ON, FILLFACTOR = 90, …)]
  | REORGANIZE
  | DISABLE
  | SET (…);`,
      params: [
        ['REBUILD', 'построить заново. Убирает фрагментацию, обновляет статистику индекса полным чтением, включает отключённый индекс'],
        ['REORGANIZE', 'привести в порядок по частям. Не блокирует надолго, можно прервать без потерь. Статистику не обновляет'],
        ['DISABLE', 'отключить: индекс не занимает место и не тормозит загрузку. Включить обратно — только REBUILD'],
        ['ALL', 'все индексы таблицы']
      ],
      body: '<p>Поменять состав столбцов этой командой нельзя: нужен новый индекс или <code>CREATE INDEX … WITH (DROP_EXISTING = ON)</code>.</p>',
      examples: [
        { h: 'Отключить на время загрузки', write: true, setup: `CREATE INDEX IX_Clients_City ON Clients (City);`,
          sql: `ALTER INDEX IX_Clients_City ON Clients DISABLE;
SELECT name, is_disabled FROM sys.indexes WHERE object_id = OBJECT_ID('Clients');

-- … большая загрузка …

ALTER INDEX IX_Clients_City ON Clients REBUILD;
SELECT name, is_disabled FROM sys.indexes WHERE object_id = OBJECT_ID('Clients');` },
        { h: 'Перестроить и упорядочить', write: true,
          sql: `ALTER INDEX PK_Transactions ON dbo.Transactions REBUILD WITH (ONLINE = ON, MAXDOP = 4);
ALTER INDEX ALL ON dbo.Accounts REORGANIZE;
PRINT N'Готово';` }
      ],
      tips: ['Не отключайте кластеризованный индекс: таблица станет недоступной целиком.', 'Перестраивать все индексы каждую ночь обычно незачем. Часто хватает обновления статистики.'],
      see: ['index-fragmentation', 'fill-factor', 'statistics', 'drop-index'], lesson: 'm31l1',
      link: T + 'alter-index-transact-sql'
    },
    {
      id: 'drop-index', cat: 'performance', order: 3, title: 'DROP INDEX', aka: ['удалить индекс'],
      short: 'Удаляет индекс',
      syntax: `DROP INDEX [IF EXISTS] имя ON таблица;`,
      body: '<p>Индекс, который создан ключом или <code>UNIQUE</code>, так не удалить (ошибка 3723): снимают само ограничение — <code>ALTER TABLE … DROP CONSTRAINT</code>.</p><p>При удалении кластеризованного индекса таблица превращается в кучу, а все остальные индексы перестраиваются. На большой таблице это надолго.</p>',
      examples: [
        { h: 'Удалить лишний', write: true, setup: `CREATE INDEX IX_Clients_City ON Clients (City);
CREATE INDEX IX_Clients_City2 ON Clients (City, LastName);`,
          sql: `DROP INDEX IX_Clients_City ON Clients;   -- его заменяет второй: тот же первый столбец

${ix('Clients')}` },
        { h: 'Индекс первичного ключа', write: true, expectError: true, sql: `DROP INDEX PK_Clients ON Clients;` }
      ],
      tips: ['Сомневаетесь — сначала <code>DISABLE</code>: если станет медленно, перестроить проще, чем вспоминать определение.'],
      see: ['alter-index', 'unused-indexes', 'add-constraint'], lesson: 'm25l2',
      link: T + 'drop-index-transact-sql'
    },
    {
      id: 'clustered-index', cat: 'performance', order: 4, title: 'Кластеризованный индекс', aka: ['clustered index', 'порядок строк в таблице', 'B-дерево', 'сама таблица'],
      short: 'Сама таблица, разложенная в порядке ключа. Бывает только один',
      syntax: `CREATE [UNIQUE] CLUSTERED INDEX имя ON таблица (столбец);

-- обычно появляется вместе с первичным ключом
CONSTRAINT PK_имя PRIMARY KEY [CLUSTERED] (столбец)`,
      body: '<p>Представьте словарь: слова идут по алфавиту, и толкование тут же. Нижний уровень индекса — это и есть строки таблицы.</p><p>Хороший ключ: короткий (его копию хранит каждый некластеризованный индекс), уникальный, не меняется, растёт. Под это подходит <code>int IDENTITY</code>. Если ключ не уникален, сервер сам добавляет к повторам четыре байта.</p>',
      examples: [
        { h: 'Больше одного нельзя', write: true, expectError: true,
          sql: `SELECT name, type_desc FROM sys.indexes WHERE object_id = OBJECT_ID('Clients');

CREATE CLUSTERED INDEX CX_Clients_City ON Clients (City);` },
        { h: 'Ключ отдельно, порядок строк отдельно', write: true,
          sql: `CREATE TABLE Ledger (
    LedgerID uniqueidentifier NOT NULL DEFAULT NEWID() CONSTRAINT PK_Ledger PRIMARY KEY NONCLUSTERED,
    PostedAt datetime2(3) NOT NULL,
    Amount   decimal(18, 2) NOT NULL
);
CREATE CLUSTERED INDEX CX_Ledger_PostedAt ON Ledger (PostedAt);

SELECT name, type_desc FROM sys.indexes WHERE object_id = OBJECT_ID('Ledger');`,
          note: 'Случайный <code>uniqueidentifier</code> плох как порядок строк, поэтому таблица разложена по дате.' }
      ],
      tips: ['Запросы по диапазону (<code>BETWEEN</code>, «за месяц») читают кластеризованный индекс быстрее всего: нужные строки лежат рядом.'],
      see: ['heap', 'nonclustered-index', 'primary-key', 'key-lookup'], lesson: 'm25l1',
      link: R + 'indexes/clustered-and-nonclustered-indexes-described'
    },
    {
      id: 'heap', cat: 'performance', order: 5, title: 'Куча (heap)', aka: ['таблица без кластеризованного индекса', 'heap', 'RID', 'forwarded records'],
      short: 'Таблица без кластеризованного индекса: строки лежат как попало',
      body: '<p>Строку узнают по адресу: файл, страница, место (RID). Найти что-то без индекса можно, только прочитав всю таблицу.</p><p>Подходит для промежуточных таблиц: загрузили, обработали целиком, очистили. Для постоянных — почти никогда. Если строка после <code>UPDATE</code> стала длиннее и не помещается, она переезжает, а на старом месте остаётся ссылка: чтение замедляется. После <code>DELETE</code> пустые страницы могут остаться за таблицей.</p>',
      examples: [
        { h: 'Куча становится кластеризованной', write: true,
          sql: `CREATE TABLE Staging (Id int, City nvarchar(50));
SELECT index_id, type_desc FROM sys.indexes WHERE object_id = OBJECT_ID('Staging');

CREATE CLUSTERED INDEX CX_Staging ON Staging (Id);
SELECT index_id, type_desc FROM sys.indexes WHERE object_id = OBJECT_ID('Staging');` },
        { h: 'Найти кучи в базе',
          sql: `SELECT OBJECT_NAME(i.object_id) AS TableName
FROM sys.indexes i
JOIN sys.tables t ON t.object_id = i.object_id
WHERE i.type = 0;` }
      ],
      tips: ['Убрать пустые страницы и ссылки: <code>ALTER TABLE имя REBUILD</code>.'],
      see: ['clustered-index', 'truncate-table', 'bulk-insert'], lesson: 'm25l1',
      link: R + 'indexes/heaps-tables-without-clustered-indexes'
    },
    {
      id: 'nonclustered-index', cat: 'performance', order: 6, title: 'Некластеризованный индекс', aka: ['nonclustered index', 'вторичный индекс', 'индекс на внешний ключ'],
      short: 'Отдельный указатель: значение → где лежит строка. Может быть много',
      syntax: `CREATE INDEX имя ON таблица (столбцы) [INCLUDE (столбцы)];`,
      body: '<p>Как предметный указатель в конце книги: слова по алфавиту и номер страницы. Вместо номера страницы здесь ключ кластеризованного индекса. Поэтому столбцы первичного ключа уже есть в каждом некластеризованном индексе и добавлять их не нужно.</p><p>Если запросу нужны столбцы, которых в индексе нет, за каждой строкой сервер идёт в таблицу (Key Lookup). Когда строк много, ему выгоднее прочитать всю таблицу, и индекс не используется.</p><p>Предел — 999 штук на таблицу, но у таблицы с частыми изменениями разумно держать не больше нескольких.</p>',
      examples: [
        { h: 'Внешние ключи без индекса', write: true,
          sql: `SELECT OBJECT_NAME(fk.parent_object_id) AS TableName, c.name AS ColumnName, fk.name AS ForeignKey
FROM sys.foreign_keys fk
JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
JOIN sys.columns c ON c.object_id = fkc.parent_object_id AND c.column_id = fkc.parent_column_id
WHERE NOT EXISTS (SELECT 1 FROM sys.index_columns ic
                  WHERE ic.object_id = fkc.parent_object_id
                    AND ic.column_id = fkc.parent_column_id AND ic.key_ordinal = 1);` },
        { h: 'Индекс на внешний ключ', write: true,
          sql: `CREATE INDEX IX_Transactions_AccountID ON Transactions (AccountID);

SELECT TransactionID, TransDate, Amount
FROM Transactions
WHERE AccountID = 1005;`,
          note: 'В плане — Index Seek по новому индексу и Key Lookup за датой и суммой.' }
      ],
      see: ['create-index', 'include-columns', 'key-lookup', 'clustered-index', 'foreign-key'], lesson: 'm25l2',
      link: R + 'indexes/create-nonclustered-indexes'
    },
    {
      id: 'index-key-order', cat: 'performance', order: 7, title: 'Порядок столбцов в индексе', aka: ['составной индекс', 'какой столбец первым', 'левый столбец', 'префикс индекса'],
      short: 'Почему индекс (A, B) не помогает искать по одному B',
      body: '<p>Телефонная книга упорядочена по фамилии, потом по имени. Найти всех Асановых легко, всех Бакытов — нет: придётся читать всю.</p><table><tr><th>Условие при индексе (AccountID, TransDate)</th><th>Поможет</th></tr><tr><td><code>AccountID = 5</code></td><td>да</td></tr><tr><td><code>AccountID = 5 AND TransDate &gt;= …</code></td><td>да, полностью</td></tr><tr><td><code>AccountID = 5 ORDER BY TransDate</code></td><td>да, сортировать не нужно</td></tr><tr><td><code>TransDate &gt;= …</code></td><td>нет</td></tr><tr><td><code>AccountID &gt; 5 AND TransDate = …</code></td><td>частично: только по первому столбцу</td></tr></table><p>Правило: сначала столбцы с условием «равно», за ними один столбец с диапазоном или сортировкой. Остальное, что нужно запросу, — в <code>INCLUDE</code>.</p>',
      examples: [
        { h: 'Индекс под запрос «равно + диапазон + сортировка»', write: true,
          sql: `CREATE INDEX IX_Loans_Status_Date ON Loans (Status, IssueDate DESC) INCLUDE (ClientID, Amount);

SELECT TOP (5) LoanID, ClientID, Amount, IssueDate
FROM Loans
WHERE Status = N'Активен' AND IssueDate >= '20260101'
ORDER BY IssueDate DESC;` },
        { h: 'Два индекса, где хватит одного', write: true,
          setup: `CREATE INDEX IX_Loans_Client ON Loans (ClientID);
CREATE INDEX IX_Loans_Client_Date ON Loans (ClientID, IssueDate);`,
          sql: `-- индексы, чей первый столбец совпадает
SELECT c.name AS FirstColumn, COUNT(*) AS Indexes, STRING_AGG(i.name, ', ') AS Names
FROM sys.indexes i
JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.key_ordinal = 1
JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
WHERE i.object_id = OBJECT_ID('Loans')
GROUP BY c.name
HAVING COUNT(*) > 1;`,
          note: 'Всё, что умеет <code>IX_Loans_Client</code>, умеет и второй индекс.' }
      ],
      tips: ['Индексы <code>(A)</code> и <code>(A, B)</code> вместе обычно лишние: первый удалите.', '«Самый разборчивый столбец — первым» верно только среди столбцов с условием «равно».'],
      see: ['create-index', 'include-columns', 'sarg', 'missing-indexes'], lesson: 'm25l2',
      link: R + 'sql-server-index-design-guide'
    },
    {
      id: 'include-columns', cat: 'performance', order: 8, title: 'INCLUDE', aka: ['включённые столбцы', 'покрывающий индекс', 'covering index'],
      short: 'Добавляет в индекс столбцы, которые нужны запросу, но по которым не ищут',
      syntax: `CREATE INDEX имя ON таблица (ключ) INCLUDE (столбец1, столбец2);`,
      body: '<p>Если в индексе есть всё, что просит запрос, в таблицу сервер не идёт. Такой индекс называют покрывающим.</p><p>Включённые столбцы лежат только на нижнем уровне и не упорядочены. Поэтому они не входят в предел 1700 байт, и в них можно положить даже <code>nvarchar(max)</code>. Но место занимают, и при изменении таблицы их тоже нужно обновлять.</p>',
      examples: [
        { h: 'Покрыть запрос', write: true,
          sql: `CREATE INDEX IX_Accounts_Client ON Accounts (ClientID) INCLUDE (Currency, Balance);

SELECT Currency, Balance FROM Accounts WHERE ClientID = 4;

${ix('Accounts')}` },
        { h: 'Дополнить имеющийся индекс', write: true, setup: `CREATE INDEX IX_Accounts_Client ON Accounts (ClientID);`,
          sql: `CREATE INDEX IX_Accounts_Client ON Accounts (ClientID)
INCLUDE (Currency, Balance)
WITH (DROP_EXISTING = ON);

SELECT c.name, ic.is_included_column
FROM sys.index_columns ic
JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
JOIN sys.indexes i ON i.object_id = ic.object_id AND i.index_id = ic.index_id
WHERE i.name = 'IX_Accounts_Client';` }
      ],
      tips: ['Не включайте все столбцы подряд: получится вторая копия таблицы.', 'Столбцы из <code>WHERE</code> и <code>ORDER BY</code> — в ключ, из <code>SELECT</code> — в <code>INCLUDE</code>.'],
      see: ['key-lookup', 'index-key-order', 'nonclustered-index'], lesson: 'm25l2',
      link: R + 'indexes/create-indexes-with-included-columns'
    },
    {
      id: 'unique-index', cat: 'performance', order: 9, title: 'Уникальный индекс', aka: ['UNIQUE INDEX', 'CREATE UNIQUE INDEX', 'IGNORE_DUP_KEY', 'запрет повторов'],
      short: 'Индекс, который не допускает повторов',
      syntax: `CREATE UNIQUE INDEX имя ON таблица (столбцы) [WHERE условие]
[WITH (IGNORE_DUP_KEY = ON)];`,
      params: [
        ['WHERE', 'повторы запрещены только среди отобранных строк. У ограничения <code>UNIQUE</code> так нельзя'],
        ['IGNORE_DUP_KEY = ON', 'при вставке повтор молча пропускается с предупреждением, а остальные строки добавляются']
      ],
      body: '<p>Ограничение <code>UNIQUE</code> создаёт такой же индекс. Для правила «так устроены данные» пишут ограничение, для правила с условием — индекс. Повтор даёт ошибку 2601 (у ограничения — 2627).</p><p>Уникальность помогает и скорости: сервер знает, что строка одна, и строит план проще.</p>',
      examples: [
        { h: 'Один основной счёт на клиента', write: true, expectError: true,
          setup: `CREATE TABLE ClientPhones (PhoneID int IDENTITY(1, 1) PRIMARY KEY, ClientID int NOT NULL, Phone varchar(20) NOT NULL, IsMain bit NOT NULL);
INSERT INTO ClientPhones (ClientID, Phone, IsMain) VALUES (1, '+996555000001', 1), (1, '+996555000002', 0), (2, '+996555000003', 1);`,
          sql: `CREATE UNIQUE INDEX UX_ClientPhones_Main ON ClientPhones (ClientID) WHERE IsMain = 1;

INSERT INTO ClientPhones (ClientID, Phone, IsMain) VALUES (1, '+996555000004', 0);   -- можно
INSERT INTO ClientPhones (ClientID, Phone, IsMain) VALUES (1, '+996555000005', 1);   -- второй основной` },
        { h: 'Пропускать повторы при загрузке', write: true,
          setup: 'CREATE TABLE dbo.Codes (Code int NOT NULL);',
          sql: `CREATE UNIQUE INDEX UX_Codes ON dbo.Codes (Code) WITH (IGNORE_DUP_KEY = ON);

INSERT INTO dbo.Codes (Code) VALUES (1), (1), (2);   -- добавятся 1 и 2, о повторе — предупреждение` }
      ],
      see: ['unique-constraint', 'filtered-index', 'delete-duplicates', 'err-2601'], lesson: 'm25l2',
      link: R + 'indexes/create-unique-indexes'
    },
    {
      id: 'filtered-index', cat: 'performance', order: 10, title: 'Фильтрованный индекс', aka: ['filtered index', 'индекс с WHERE', 'частичный индекс'],
      short: 'Индекс только по части строк: маленький и точный',
      syntax: `CREATE INDEX имя ON таблица (столбцы)
[INCLUDE (столбцы)]
WHERE столбец = значение;`,
      params: [
        ['WHERE', 'простые сравнения, <code>IN</code>, <code>IS NULL</code>, <code>IS NOT NULL</code>, соединённые через <code>AND</code>. <code>OR</code>, <code>LIKE</code>, <code>BETWEEN</code> и функции нельзя']
      ],
      body: '<p>Из миллиона заявок открыты сто, и все работают только с ними. Индекс по открытым — одна страница вместо тысяч.</p><p>Условие запроса должно совпадать с условием индекса. Если значение приходит в параметре (<code>Status = @s</code>), сервер не может быть уверен, что подойдёт именно этот индекс, и не возьмёт его. Помогает константа в запросе или <code>OPTION (RECOMPILE)</code>.</p>',
      examples: [
        { h: 'Только просроченные кредиты', write: true,
          sql: `CREATE INDEX IX_Loans_Overdue ON Loans (DaysOverdue DESC)
INCLUDE (ClientID, Amount)
WHERE DaysOverdue > 0;

SELECT LoanID, ClientID, DaysOverdue, Amount
FROM Loans
WHERE DaysOverdue > 0
ORDER BY DaysOverdue DESC;

SELECT name, filter_definition FROM sys.indexes WHERE has_filter = 1;` },
        { h: 'Только открытые счета', write: true,
          sql: `CREATE INDEX IX_Accounts_Open ON Accounts (ClientID) INCLUDE (Balance)
WHERE CloseDate IS NULL;

SELECT COUNT(*) AS OpenAccounts FROM Accounts WHERE CloseDate IS NULL;` }
      ],
      tips: ['Все, кто пишет в такую таблицу, должны работать с <code>QUOTED_IDENTIFIER ON</code>, иначе вставка упадёт с ошибкой 1934.'],
      see: ['unique-index', 'create-index', 'option-recompile', 'set-ansi-nulls', 'err-1934'], lesson: 'm25l2',
      link: R + 'indexes/create-filtered-indexes'
    },
    {
      id: 'computed-column-index', cat: 'performance', order: 11, title: 'Индекс на вычисляемом столбце', aka: ['индекс по выражению', 'индекс по функции', 'поиск без учёта регистра'],
      short: 'Ускоряет поиск по выражению, а не по самому столбцу',
      syntax: `ALTER TABLE таблица ADD столбец AS (выражение);
CREATE INDEX имя ON таблица (столбец);`,
      body: '<p>Условие <code>WHERE REPLACE(Phone, \'+\', \'\') = …</code> не может использовать индекс по <code>Phone</code>. Но если выражение сделать столбцом и построить индекс по нему, сервер найдёт строки сразу. Менять запрос даже не обязательно: он узнаёт то же выражение.</p><p>Выражение должно быть детерминированным: <code>GETDATE()</code> нельзя. Неявные преобразования строк в дату тоже нельзя, пишите <code>CONVERT</code> со стилем.</p>',
      examples: [
        { h: 'Поиск телефона по последним цифрам', write: true,
          sql: `ALTER TABLE Clients ADD PhoneTail AS (RIGHT(Phone, 6));
GO
CREATE INDEX IX_Clients_PhoneTail ON Clients (PhoneTail) INCLUDE (LastName, Phone);

SELECT ClientID, LastName, Phone FROM Clients WHERE PhoneTail = '418514';` },
        { h: 'Год и месяц для отчётов', write: true,
          sql: `ALTER TABLE Loans ADD IssueMonth AS (YEAR(IssueDate) * 100 + MONTH(IssueDate)) PERSISTED;
GO
CREATE INDEX IX_Loans_IssueMonth ON Loans (IssueMonth) INCLUDE (Amount);

SELECT IssueMonth, COUNT(*) AS Cnt, SUM(Amount) AS Total
FROM Loans
WHERE IssueMonth BETWEEN 202601 AND 202603
GROUP BY IssueMonth
ORDER BY IssueMonth;` }
      ],
      see: ['computed-columns', 'sarg', 'json-index'], lesson: 'm25l3',
      link: R + 'indexes/indexes-on-computed-columns'
    },
    {
      id: 'columnstore-index', cat: 'performance', order: 12, title: 'Индекс columnstore', aka: ['колоночный индекс', 'CLUSTERED COLUMNSTORE', 'для отчётов', 'хранилище данных'],
      short: 'Хранит данные по столбцам: быстрые итоги по миллионам строк и сильное сжатие',
      syntax: `CREATE CLUSTERED COLUMNSTORE INDEX имя ON таблица;                    -- вся таблица
CREATE NONCLUSTERED COLUMNSTORE INDEX имя ON таблица (столбцы) [WHERE …];`,
      body: '<p>Обычная таблица хранит строку целиком. Чтобы сложить одну сумму по ста миллионам строк, приходится читать и все остальные столбцы. Columnstore хранит каждый столбец отдельно: читается только нужный, и сжимается он хорошо, потому что похожие значения лежат рядом. Microsoft называет выигрыш до 10 раз и по скорости, и по размеру.</p><p>Строки сжимаются группами примерно по миллиону. Поэтому на таблицах меньше нескольких миллионов строк пользы мало, а искать одну строку по номеру обычный индекс умеет быстрее.</p><p>Некластеризованный вариант ставят рядом с обычными индексами на рабочую таблицу, чтобы отчёты не мешали операторам.</p>',
      examples: [
        { h: 'Отчётный индекс на рабочей таблице', write: true,
          sql: `CREATE NONCLUSTERED COLUMNSTORE INDEX NCCI_Transactions
ON Transactions (AccountID, TransDate, Amount, TransType, Category);

SELECT TransType, COUNT(*) AS Cnt, SUM(Amount) AS Total
FROM Transactions
GROUP BY TransType
ORDER BY Total DESC;

SELECT name, type_desc FROM sys.indexes WHERE object_id = OBJECT_ID('Transactions');` },
        { h: 'Архив целиком в columnstore', write: true,
          sql: `SELECT * INTO TransArchive FROM Transactions WHERE TransDate < '20260101';
CREATE CLUSTERED COLUMNSTORE INDEX CCI_TransArchive ON TransArchive;

SELECT YEAR(TransDate) AS Y, MONTH(TransDate) AS M, COUNT(*) AS Cnt
FROM TransArchive
GROUP BY YEAR(TransDate), MONTH(TransDate)
ORDER BY Y, M;` }
      ],
      tips: ['Загружайте порциями от 102 400 строк: меньшие сначала попадают в обычную, несжатую часть.', 'Частые <code>UPDATE</code> и <code>DELETE</code> для columnstore дороги: строка помечается удалённой, а новая пишется рядом.'],
      see: ['create-index', 'data-compression', 'partitioning', 'indexed-view'], lesson: 'm27l2', since: '2012',
      link: R + 'indexes/columnstore-indexes-overview'
    },
    {
      id: 'fill-factor', cat: 'performance', order: 13, title: 'FILLFACTOR', aka: ['коэффициент заполнения', 'расщепление страниц', 'page split'],
      short: 'Сколько места оставлять на страницах индекса для новых строк',
      syntax: `CREATE INDEX имя ON таблица (столбец) WITH (FILLFACTOR = 90);
ALTER INDEX имя ON таблица REBUILD WITH (FILLFACTOR = 90);`,
      params: [
        ['100 или 0', 'заполнять полностью. По умолчанию'],
        ['90', 'оставить 10 процентов свободными']
      ],
      body: '<p>Если новая строка должна попасть в середину заполненной страницы, страница делится пополам. Это лишняя запись и фрагментация. Свободное место отодвигает этот момент, но делает индекс больше, и читать его дольше.</p><p>Действует только в момент создания и перестройки: дальше сервер свободное место не поддерживает.</p>',
      examples: [
        { h: 'Индекс, куда вставляют вразнобой', write: true,
          sql: `CREATE INDEX IX_Clients_Name ON Clients (LastName, FirstName) WITH (FILLFACTOR = 90);

SELECT name, type_desc FROM sys.indexes WHERE object_id = OBJECT_ID('Clients');` },
        { h: 'Посмотреть у имеющихся индексов', write: true,
          setup: `CREATE INDEX IX_Clients_City ON Clients (City) WITH (FILLFACTOR = 80);
CREATE INDEX IX_Loans_Status ON Loans (Status) WITH (FILLFACTOR = 95);`,
          sql: `SELECT OBJECT_NAME(object_id) AS TableName, name, fill_factor
FROM sys.indexes
WHERE fill_factor NOT IN (0, 100);` }
      ],
      tips: ['Для ключа, который только растёт (<code>IDENTITY</code>, дата создания), оставляйте 100: в середину никто не вставляет.', 'Не ставьте 80 «на всякий случай» всему серверу: память и диск потратятся впустую.'],
      see: ['alter-index', 'index-fragmentation'], lesson: 'm31l1',
      link: R + 'indexes/specify-fill-factor-for-an-index'
    },
    {
      id: 'data-compression', cat: 'performance', order: 14, title: 'Сжатие данных', aka: ['DATA_COMPRESSION', 'PAGE', 'ROW', 'уменьшить таблицу'],
      short: 'Хранит строки таблицы и индексов компактнее',
      syntax: `ALTER TABLE таблица REBUILD WITH (DATA_COMPRESSION = PAGE);
ALTER INDEX имя ON таблица REBUILD WITH (DATA_COMPRESSION = ROW);

EXEC sp_estimate_data_compression_savings 'dbo', 'таблица', NULL, NULL, 'PAGE';`,
      params: [
        ['ROW', 'числа и строки занимают ровно столько, сколько нужно'],
        ['PAGE', 'плюс повторы на странице хранятся один раз. Сжимает сильнее, тратит больше процессора'],
        ['COLUMNSTORE, COLUMNSTORE_ARCHIVE', 'для индексов columnstore']
      ],
      body: '<p>Меньше страниц — меньше чтения и больше данных помещается в память. Программы разницы не видят. Сжимать выгодно большие таблицы, которые чаще читают, чем меняют. С версии 2016 SP1 работает во всех редакциях.</p><p>Каждый индекс сжимают отдельно: перестройка таблицы некластеризованные индексы не сжимает.</p>',
      examples: [
        { h: 'Сначала оценить, потом сжать', write: true,
          sql: `EXEC sys.sp_estimate_data_compression_savings
     @schema_name = N'dbo', @object_name = N'Transactions',
     @index_id = NULL, @partition_number = NULL, @data_compression = N'PAGE';

ALTER TABLE dbo.Transactions REBUILD WITH (DATA_COMPRESSION = PAGE);` },
        { h: 'Что уже сжато', write: true, setup: `ALTER TABLE dbo.Transactions REBUILD WITH (DATA_COMPRESSION = PAGE);`,
          sql: `SELECT OBJECT_NAME(p.object_id) AS TableName, i.name AS IndexName, p.data_compression_desc, p.rows
FROM sys.partitions AS p
JOIN sys.indexes AS i ON i.object_id = p.object_id AND i.index_id = p.index_id
WHERE p.data_compression > 0;` }
      ],
      see: ['columnstore-index', 'alter-index', 'partitioning'], lesson: 'm27l2',
      link: R + 'system-stored-procedures/sp-estimate-data-compression-savings-transact-sql'
    },
    /* ---------- Условия и планы ---------- */
    {
      id: 'sarg', cat: 'performance', order: 15, title: 'Условия, которые понимает индекс (SARG)', aka: ['sargable', 'индекс не используется', 'функция в WHERE', 'почему медленно', 'неявное преобразование'],
      short: 'Столбец в условии должен стоять один, без функций и вычислений',
      body: '<table><tr><th>Индекс не поможет</th><th>Поможет</th></tr><tr><td><code>YEAR(TransDate) = 2026</code></td><td><code>TransDate &gt;= \'20260101\' AND TransDate &lt; \'20270101\'</code></td></tr><tr><td><code>LEFT(LastName, 3) = N\'Аса\'</code></td><td><code>LastName LIKE N\'Аса%\'</code></td></tr><tr><td><code>LIKE N\'%ова\'</code></td><td>никак: начало неизвестно</td></tr><tr><td><code>Amount * 1.12 &gt; 1000</code></td><td><code>Amount &gt; 1000 / 1.12</code></td></tr><tr><td><code>ISNULL(CloseDate, \'19000101\') = \'19000101\'</code></td><td><code>CloseDate IS NULL</code></td></tr><tr><td><code>AccountNumber = 1280178488556591</code> (столбец — строка)</td><td><code>AccountNumber = \'1280178488556591\'</code></td></tr></table><p>Последняя строка — неявное преобразование: число «старше» строки, поэтому сервер превращает в число каждое значение столбца. То же бывает, когда столбец <code>varchar</code>, а параметр из программы — <code>nvarchar</code>. В плане это видно как <code>CONVERT_IMPLICIT</code>.</p>',
      examples: [
        { h: 'Один результат, разная работа', write: true,
          setup: `CREATE INDEX IX_Transactions_Date ON Transactions (TransDate);`,
          sql: `SET STATISTICS IO ON;

SELECT COUNT(*) AS Slow
FROM Transactions
WHERE YEAR(TransDate) = 2026 AND MONTH(TransDate) = 3;

SELECT COUNT(*) AS Fast
FROM Transactions
WHERE TransDate >= '20260301' AND TransDate < '20260401';`,
          note: 'Первый запрос прочитал весь индекс и вычислил функцию для каждой строки. Второй взял только март. Сравните чтения в «Сообщениях».' },
        { h: 'Начало строки: LIKE вместо LEFT', write: true,
          setup: `CREATE INDEX IX_Clients_LastName ON Clients (LastName);`,
          sql: `SELECT ClientID, LastName FROM Clients WHERE LEFT(LastName, 3) = N'Аса';
SELECT ClientID, LastName FROM Clients WHERE LastName LIKE N'Аса%';`,
          note: 'В плане первого запроса — Index Scan, второго — Index Seek.' },
        { h: 'Последний день и BETWEEN',
          sql: `SELECT COUNT(*) AS WithBetween
FROM Transactions
WHERE TransDate BETWEEN '20260301' AND '20260331';

SELECT COUNT(*) AS WithLess
FROM Transactions
WHERE TransDate >= '20260301' AND TransDate < '20260401';`,
          note: '<code>BETWEEN</code> остановился на полуночи 31 марта и потерял операции этого дня.' }
      ],
      tips: ['Приведение <code>CAST(TransDate AS date) = \'20260301\'</code> — исключение: его сервер умеет превращать в диапазон.', 'Верхнюю границу дат пишите через «меньше следующего дня», а не <code>BETWEEN</code>: иначе потеряются операции последнего дня.', 'Нужно искать по выражению — сделайте вычисляемый столбец с индексом.'],
      see: ['index-key-order', 'computed-column-index', 'plan-seek-scan', 'scalar-function'], lesson: 'm25l3',
      link: R + 'query-processing-architecture-guide'
    },
    {
      id: 'execution-plan', cat: 'performance', order: 16, title: 'План запроса', aka: ['execution plan', 'как выполняется запрос', 'операторы плана', 'Ctrl+M'],
      short: 'Как прочитать, каким путём сервер выполнил запрос',
      body: '<p>В SSMS: <b>Ctrl+L</b> — предполагаемый план без выполнения, <b>Ctrl+M</b> и запуск — действительный, с настоящим числом строк.</p><p>Читают справа налево и сверху вниз. На что смотреть:</p><ol><li>толстые стрелки — много строк; хорошо бы отсеять их раньше;</li><li>«ожидалось 1 строка, пришло 100 000» — устарела статистика или не угадан параметр;</li><li>Scan там, где нужно несколько строк;</li><li>Key Lookup, который выполнялся тысячи раз;</li><li>жёлтый треугольник: неявное преобразование, нет статистики, сортировка не поместилась в память.</li></ol><table><tr><th>Оператор</th><th>Что делает</th><th>Когда плохо</th></tr><tr><td>Index Seek</td><td>сразу находит нужные строки</td><td>если потом тысячи Lookup</td></tr><tr><td>Index Scan, Table Scan</td><td>читает всё подряд</td><td>если нужна малая часть</td></tr><tr><td>Key Lookup, RID Lookup</td><td>идёт в таблицу за недостающими столбцами</td><td>много строк</td></tr><tr><td>Nested Loops</td><td>для каждой строки ищет пару</td><td>если строк слева много</td></tr><tr><td>Hash Match</td><td>строит таблицу в памяти</td><td>не хватило памяти</td></tr><tr><td>Merge Join</td><td>идёт по двум упорядоченным спискам</td><td>если ради этого сортировали</td></tr><tr><td>Sort</td><td>сортирует</td><td>много строк, нет подходящего индекса</td></tr><tr><td>Filter</td><td>проверяет условие уже после чтения</td><td>условие не помогло индексу</td></tr></table>',
      examples: [
        { h: 'План текстом', sql: `SET SHOWPLAN_TEXT ON;
GO
SELECT c.LastName, a.Balance
FROM dbo.Accounts a
JOIN dbo.Clients c ON c.ClientID = a.ClientID
WHERE a.AccountID = 1001;
GO
SET SHOWPLAN_TEXT OFF;`,
          note: 'Отступ показывает вложенность: Nested Loops получает строки от двух поисков по ключу.' },
        { h: 'План схемой', sql: `SELECT TOP (5) c.LastName, SUM(t.Amount) AS Total
FROM Transactions t
JOIN Accounts a ON a.AccountID = t.AccountID
JOIN Clients c ON c.ClientID = a.ClientID
WHERE t.TransType = N'Оплата картой'
GROUP BY c.ClientID, c.LastName
ORDER BY Total DESC;`,
          note: 'Выполните и откройте вкладку «План запроса». Найдите, где прочитано больше всего строк и какой индекс предлагает сервер.' },
        { h: 'Запросы и планы, которые сейчас в памяти сервера',
          sql: `SELECT COUNT(*) AS Cnt FROM Transactions WHERE Status = N'Отклонена';
SELECT LastName FROM Clients WHERE ClientID = 5;
GO
SELECT TOP (10) s.execution_count, s.total_logical_reads / s.execution_count AS AvgReads, t.text AS SqlText
FROM sys.dm_exec_query_stats AS s
CROSS APPLY sys.dm_exec_sql_text(s.sql_handle) AS t
ORDER BY s.total_logical_reads DESC;`,
          note: 'Чтобы получить и план, добавьте <code>CROSS APPLY sys.dm_exec_query_plan(s.plan_handle) AS p</code> и столбец <code>p.query_plan</code>: в SSMS он открывается схемой.' }
      ],
      tips: ['Проценты стоимости в плане — оценка до выполнения, даже в действительном плане. Смотрите на строки и время.', 'Сравнить два варианта: выполните оба и посмотрите «логические чтения».'],
      see: ['plan-seek-scan', 'key-lookup', 'nested-loops', 'hash-match', 'merge-join', 'sort-operator', 'showplan', 'statistics-io'], lesson: 'm25l3',
      link: R + 'performance/execution-plans'
    },
    {
      id: 'plan-seek-scan', cat: 'performance', order: 17, title: 'Index Seek и Index Scan', aka: ['поиск по индексу', 'сканирование', 'Table Scan', 'Clustered Index Scan'],
      short: 'Найти сразу или прочитать всё: два способа взять строки',
      body: '<p><b>Seek</b> спускается по дереву индекса к нужному месту и читает только подходящие строки. <b>Scan</b> читает индекс или таблицу от начала до конца.</p><p>Scan — не всегда плохо. Если нужна половина таблицы, прочитать её целиком быстрее, чем половину по одной строке. Плохо, когда ради пяти строк прочитан миллион.</p><p>Почему Scan вместо Seek: нет индекса с нужным первым столбцом; функция над столбцом; неявное преобразование; <code>LIKE \'%…\'</code>; нужны почти все строки; таблица маленькая.</p>',
      examples: [
        { h: 'Создать индекс, чтобы Scan стал Seek', write: true,
          sql: `SET STATISTICS IO ON;

SELECT ClientID, LastName FROM Clients WHERE Phone = '+996999418514';     -- Clustered Index Scan

CREATE INDEX IX_Clients_Phone ON Clients (Phone) INCLUDE (LastName);

SELECT ClientID, LastName FROM Clients WHERE Phone = '+996999418514';     -- Index Seek`,
          note: 'Логических чтений было 5, стало 2. На таблице в миллион строк было бы десятки тысяч и три-четыре.' },
        { h: 'Функция превращает Seek в Scan', write: true,
          setup: `CREATE INDEX IX_Transactions_Date ON Transactions (TransDate) INCLUDE (Amount);`,
          sql: `SET STATISTICS IO ON;

SELECT SUM(Amount) AS Total FROM Transactions WHERE CONVERT(char(8), TransDate, 112) = '20260301';
SELECT SUM(Amount) AS Total FROM Transactions WHERE TransDate >= '20260301' AND TransDate < '20260302';`,
          note: 'Сумма одна, а чтений 36 и 2: в первом запросе индекс прочитан целиком.' }
      ],
      tips: ['У Seek посмотрите свойства «Seek Predicates» и «Predicate»: второе — условие, которое проверяли уже после чтения.'],
      see: ['execution-plan', 'sarg', 'create-index', 'key-lookup'], lesson: 'm25l3',
      link: OPS
    },
    {
      id: 'key-lookup', cat: 'performance', order: 18, title: 'Key Lookup', aka: ['поиск ключа', 'RID Lookup', 'bookmark lookup', 'обращение к таблице'],
      short: 'Индекс нашёл строку, но за остальными столбцами пришлось идти в таблицу',
      body: '<p>Для десяти строк это незаметно. Для десяти тысяч — десять тысяч отдельных походов, и сервер в какой-то момент решает, что проще прочитать всю таблицу. Поэтому один и тот же запрос может работать то через индекс, то без него — в зависимости от числа строк.</p><p>Лечение: добавить недостающие столбцы в <code>INCLUDE</code> или убрать их из <code>SELECT</code>.</p>',
      examples: [
        { h: 'Индекс нашёл, за остальным пошли в таблицу', write: true,
          setup: `CREATE INDEX IX_Transactions_AccountID ON Transactions (AccountID);`,
          sql: `SET STATISTICS IO ON;
SELECT TransDate, TransType, Amount FROM Transactions WHERE AccountID = 1005;`,
          note: '38 строк и 78 чтений: по два на каждый поход в таблицу и ещё два на поиск в индексе. В плане — Index Seek и Key Lookup.' },
        { h: 'Убрать Lookup', write: true,
          setup: `CREATE INDEX IX_Transactions_AccountID ON Transactions (AccountID);`,
          sql: `CREATE INDEX IX_Transactions_AccountID ON Transactions (AccountID)
INCLUDE (TransDate, TransType, Amount)
WITH (DROP_EXISTING = ON);

SET STATISTICS IO ON;
SELECT TransDate, TransType, Amount FROM Transactions WHERE AccountID = 1005;`,
          note: 'Тот же запрос — 2 чтения. <code>TransactionID</code> включать не нужно: ключ таблицы уже есть в каждом индексе.' },
        { h: 'Слишком много строк — индекс не нужен', write: true,
          setup: `CREATE INDEX IX_Transactions_AccountID ON Transactions (AccountID);`,
          sql: `SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total
FROM Transactions
WHERE AccountID > 1100;`,
          note: 'В плане Clustered Index Scan: семь с лишним тысяч походов в таблицу обошлись бы дороже, чем прочитать её всю.' }
      ],
      see: ['include-columns', 'execution-plan', 'nested-loops', 'heap'], lesson: 'm25l3',
      link: OPS
    },
    {
      id: 'nested-loops', cat: 'performance', order: 19, title: 'Nested Loops', aka: ['вложенные циклы', 'loop join', 'соединение циклом'],
      short: 'Соединение: для каждой строки слева ищет пару справа',
      body: '<p>Хорош, когда слева мало строк, а справа есть индекс по столбцу соединения. Первые строки появляются сразу, памяти почти не нужно.</p><p>Плох, когда слева пришло намного больше строк, чем ожидалось: поиск повторится для каждой. В плане смотрите «Число выполнений» у нижней ветки.</p>',
      examples: [
        { h: 'Типичный случай', write: true,
          setup: `CREATE INDEX IX_Transactions_Account ON Transactions (AccountID) INCLUDE (TransDate, Amount);`,
          sql: `SELECT a.AccountNumber, t.TransDate, t.Amount
FROM Accounts a
JOIN Transactions t ON t.AccountID = a.AccountID
WHERE a.ClientID = 4;`,
          note: 'Три счёта клиента — три поиска по индексу операций. Смотрите вкладку «План запроса».' },
        { h: 'Когда строк слева много',
          sql: `SET STATISTICS IO ON;

SELECT COUNT(*) AS Cnt FROM Accounts a JOIN Transactions t ON t.AccountID = a.AccountID
OPTION (LOOP JOIN);

SELECT COUNT(*) AS Cnt FROM Accounts a JOIN Transactions t ON t.AccountID = a.AccountID
OPTION (HASH JOIN);`,
          note: 'Циклом — больше двадцати тысяч чтений таблицы счетов, по два на каждую операцию. Через хэш — пять.' }
      ],
      tips: ['Если план вышел таким по ошибке в оценке, обновите статистику — это надёжнее, чем подсказка <code>HASH JOIN</code>.'],
      see: ['hash-match', 'merge-join', 'execution-plan', 'query-hints', 'join'], lesson: 'm25l3',
      link: R + 'performance/joins'
    },
    {
      id: 'hash-match', cat: 'performance', order: 20, title: 'Hash Match', aka: ['хэш-соединение', 'hash join', 'группировка в памяти'],
      short: 'Соединение или группировка больших наборов через таблицу в памяти',
      body: '<p>Из меньшего набора строится хэш-таблица, потом по ней пробегают большим. Порядок и индексы не нужны, поэтому так соединяют много строк со многими.</p><p>Нужна память. Если её выделили мало, часть данных уходит в <code>tempdb</code> — в плане появится предупреждение (Hash Warning). Обычная причина — неверная оценка числа строк.</p><p>Соединять можно только по равенству.</p>',
      examples: [
        { h: 'Все операции со всеми счетами',
          sql: `SELECT a.Currency, COUNT(*) AS Cnt, SUM(t.Amount) AS Total
FROM Transactions t
JOIN Accounts a ON a.AccountID = t.AccountID
GROUP BY a.Currency;`,
          note: 'В плане Hash Match дважды: для соединения и для группировки. Таблица в памяти строится по счетам: их меньше.' },
        { h: 'Кому сейчас не хватает памяти', noRun: true,
          sql: `SELECT session_id, requested_memory_kb / 1024 AS AskedMB, granted_memory_kb / 1024 AS GivenMB,
       used_memory_kb / 1024 AS UsedMB, wait_time_ms
FROM sys.dm_exec_query_memory_grants
ORDER BY requested_memory_kb DESC;` }
      ],
      tips: ['Hash Match в запросе, который вызывают тысячи раз ради нескольких строк, — признак недостающего индекса.'],
      see: ['nested-loops', 'merge-join', 'statistics', 'tempdb', 'join'], lesson: 'm25l3',
      link: R + 'performance/joins'
    },
    {
      id: 'merge-join', cat: 'performance', order: 21, title: 'Merge Join', aka: ['соединение слиянием', 'два упорядоченных списка'],
      short: 'Соединение двух наборов, уже упорядоченных по ключу',
      body: '<p>Сервер идёт по двум спискам одновременно, как при сверке двух ведомостей по алфавиту. Быстрее всех на больших наборах, если оба уже упорядочены индексами.</p><p>Если перед ним в плане стоит Sort, вся выгода может уйти на сортировку. Не путайте с командой <code>MERGE</code>: они не связаны.</p>',
      examples: [
        { h: 'Оба списка упорядочены по ключу', write: true,
          setup: `CREATE INDEX IX_Transactions_Account ON Transactions (AccountID) INCLUDE (Amount);`,
          sql: `SELECT TOP (10) a.AccountID, a.Balance, t.Amount
FROM Accounts a
INNER MERGE JOIN Transactions t ON t.AccountID = a.AccountID
ORDER BY a.AccountID;`,
          note: 'Счета упорядочены первичным ключом, операции — индексом. Сортировки в плане нет.' },
        { h: 'Без индекса приходится сортировать',
          sql: `SELECT a.AccountID, SUM(t.Amount) AS Total
FROM Accounts a
JOIN Transactions t ON t.AccountID = a.AccountID
GROUP BY a.AccountID
OPTION (MERGE JOIN);          -- только чтобы посмотреть план`,
          note: 'Перед Merge Join появился Sort: операции пришлось упорядочить по счёту.' }
      ],
      see: ['hash-match', 'nested-loops', 'sort-operator', 'join'], lesson: 'm25l3',
      link: R + 'performance/joins'
    },
    {
      id: 'sort-operator', cat: 'performance', order: 22, title: 'Sort в плане', aka: ['сортировка', 'Sort Warnings', 'spill', 'память запроса'],
      short: 'Сортировка: требует памяти и задерживает весь запрос',
      body: '<p>Появляется из-за <code>ORDER BY</code>, <code>DISTINCT</code>, оконных функций, <code>GROUP BY</code>, <code>UNION</code> и Merge Join. Пока не отсортированы все строки, дальше не пойдёт ни одна.</p><p>Не хватило памяти — сортировка продолжается в <code>tempdb</code> (предупреждение Spill).</p><p>Как убрать: индекс, где строки уже лежат в нужном порядке; меньше столбцов в <code>SELECT</code>; <code>UNION ALL</code> вместо <code>UNION</code>, если повторов не бывает.</p>',
      examples: [
        { h: 'С сортировкой', sql: `SELECT TransDate, Amount
FROM Transactions
WHERE AccountID = 1001
ORDER BY TransDate;`,
          note: 'В плане есть Sort: таблица разложена по номеру операции, а не по дате.' },
        { h: 'Индекс вместо сортировки', write: true,
          setup: `CREATE INDEX IX_Transactions_Account_Date ON Transactions (AccountID, TransDate) INCLUDE (Amount);`,
          sql: `SELECT TransDate, Amount
FROM Transactions
WHERE AccountID = 1001
ORDER BY TransDate;`,
          note: 'Строки в индексе уже идут по дате внутри счёта, поэтому Sort пропал.' },
        { h: 'UNION ищет повторы, UNION ALL — нет',
          sql: `SELECT City FROM Clients UNION SELECT City FROM Branches;

SELECT COUNT(*) AS AllRows
FROM (SELECT City FROM Clients UNION ALL SELECT City FROM Branches) t;`,
          note: 'Чтобы убрать повторы, сервер сортирует строки или строит хэш-таблицу. Повторы не мешают — пишите <code>UNION ALL</code>.' }
      ],
      see: ['index-key-order', 'tempdb', 'execution-plan'], lesson: 'm25l3',
      link: OPS
    },
    /* ---------- Измерить ---------- */
    {
      id: 'statistics-io', cat: 'performance', order: 23, title: 'SET STATISTICS IO', aka: ['логические чтения', 'сколько прочитано страниц', 'logical reads'],
      short: 'Показывает, сколько страниц прочитал запрос из каждой таблицы',
      syntax: `SET STATISTICS IO ON;
запрос;
SET STATISTICS IO OFF;`,
      params: [
        ['logical reads', 'страниц прочитано из памяти. Главное число: чем меньше, тем лучше'],
        ['physical reads', 'из них взято с диска. При повторном запуске обычно 0'],
        ['read-ahead reads', 'страниц, которые сервер подгрузил заранее'],
        ['scan count', 'сколько раз начинали поиск или чтение'],
        ['lob logical reads', 'чтения длинных значений: <code>nvarchar(max)</code>, <code>xml</code>']
      ],
      body: '<p>Страница — 8 килобайт. 10 000 логических чтений — это около 78 мегабайт, поднятых ради одного запроса.</p><p>Время зависит от загрузки сервера, а чтения — нет. Поэтому варианты запроса сравнивают по ним.</p>',
      examples: [
        { h: 'Сравнить до и после индекса', write: true,
          sql: `SET STATISTICS IO ON;

SELECT SUM(Amount) AS Total FROM Transactions WHERE AccountID = 1001;

CREATE INDEX IX_Transactions_Account ON Transactions (AccountID) INCLUDE (Amount);

SELECT SUM(Amount) AS Total FROM Transactions WHERE AccountID = 1001;`,
          note: 'Числа — на вкладке «Сообщения»: 178 логических чтений без индекса и 2 с ним.' },
        { h: 'Одна строка по первичному ключу',
          sql: `SET STATISTICS IO ON;
SELECT LastName FROM Clients WHERE ClientID = 5;`,
          note: 'Две страницы: верхний уровень дерева и страница со строкой.' }
      ],
      tips: ['Чтения внутри скалярных функций сюда не попадают. Их видно в Query Store и Extended Events.'],
      see: ['statistics-time', 'execution-plan', 'slow-query-checklist'], lesson: 'm25l4',
      link: T + 'set-statistics-io-transact-sql'
    },
    {
      id: 'statistics-time', cat: 'performance', order: 24, title: 'SET STATISTICS TIME', aka: ['время выполнения', 'CPU time', 'elapsed time', 'сколько секунд'],
      short: 'Показывает время процессора и общее время команды',
      syntax: `SET STATISTICS TIME ON;
запрос;
SET STATISTICS TIME OFF;`,
      params: [
        ['CPU time', 'сколько работал процессор, в миллисекундах'],
        ['elapsed time', 'сколько прошло по часам'],
        ['parse and compile', 'сколько ушло на построение плана']
      ],
      body: '<p>Если прошло намного больше, чем работал процессор, запрос чего-то ждал: диска, блокировки, программы, которая медленно забирает строки. Если процессорное время больше прошедшего, работало несколько ядер сразу.</p>',
      examples: [
        { h: 'Измерить', sql: `SET STATISTICS IO, TIME ON;

SELECT Category, COUNT(*) AS Cnt, SUM(Amount) AS Total
FROM Transactions
GROUP BY Category;

SET STATISTICS IO, TIME OFF;`,
          note: 'В курсе время не измеряется, а считается по объёму работы: числа у всех одинаковые. На сервере они будут каждый раз немного другими.' },
        { h: 'Засечь время отрезка скрипта', noRun: true,
          sql: `DECLARE @t0 datetime2 = SYSDATETIME();

EXEC dbo.NightReport;

PRINT CONCAT(N'Прошло, мс: ', DATEDIFF(millisecond, @t0, SYSDATETIME()));` }
      ],
      tips: ['Измеряйте несколько раз: первый запуск включает чтение с диска и построение плана.'],
      see: ['statistics-io', 'find-blocker', 'query-store'], lesson: 'm25l4',
      link: T + 'set-statistics-time-transact-sql'
    },
    {
      id: 'showplan', cat: 'performance', order: 25, title: 'SET SHOWPLAN', aka: ['план без выполнения', 'SHOWPLAN_XML', 'SHOWPLAN_TEXT', 'STATISTICS XML', 'предполагаемый план'],
      short: 'Показывает план запроса, не выполняя его',
      syntax: `SET SHOWPLAN_XML ON;       -- предполагаемый план, запрос не выполняется
GO
запрос;
GO
SET SHOWPLAN_XML OFF;

SET STATISTICS XML ON;     -- выполнить и показать действительный план`,
      params: [
        ['SHOWPLAN_XML', 'план, который SSMS рисует схемой'],
        ['SHOWPLAN_TEXT, SHOWPLAN_ALL', 'текстом. Microsoft советует XML-вариант'],
        ['STATISTICS XML', 'с настоящим числом строк']
      ],
      body: '<p>Команда должна быть единственной в пакете, поэтому вокруг стоят <code>GO</code>. Пока <code>SHOWPLAN</code> включён, не выполняется ничего, даже <code>UPDATE</code> и <code>CREATE TABLE</code>: удобно посмотреть план опасной команды.</p><p>Нужно право <code>SHOWPLAN</code> в базе.</p>',
      examples: [
        { h: 'План команды, которую страшно запускать', write: true,
          sql: `SET SHOWPLAN_TEXT ON;
GO
DELETE FROM Transactions WHERE TransDate < '20250201';
GO
SET SHOWPLAN_TEXT OFF;
GO
SELECT COUNT(*) AS StillThere FROM Transactions;`,
          note: 'План показан, а строки на месте: <code>DELETE</code> не выполнялся.' },
        { h: 'Действительный план вместе с результатом',
          sql: `SET STATISTICS PROFILE ON;
SELECT City, COUNT(*) AS Cnt FROM Clients GROUP BY City;
SET STATISTICS PROFILE OFF;`,
          note: 'Сначала результат, потом план с настоящим числом строк (столбец <code>Rows</code>). В SSMS удобнее Ctrl+M: та же информация схемой.' }
      ],
      see: ['execution-plan', 'set-noexec', 'statistics-io'], lesson: 'm25l3',
      link: T + 'set-showplan-xml-transact-sql'
    },
    /* ---------- Статистика и подсказки ---------- */
    {
      id: 'statistics', cat: 'performance', order: 26, title: 'Статистика', aka: ['UPDATE STATISTICS', 'CREATE STATISTICS', 'гистограмма', 'оценка числа строк', 'sp_updatestats'],
      short: 'Сведения о распределении значений, по которым сервер угадывает число строк',
      syntax: `UPDATE STATISTICS таблица [имя] [WITH FULLSCAN | SAMPLE 30 PERCENT];
CREATE STATISTICS имя ON таблица (столбец1, столбец2);
EXEC sp_updatestats;
DBCC SHOW_STATISTICS ('таблица', имя);`,
      params: [
        ['FULLSCAN', 'прочитать все строки: точнее и дольше'],
        ['SAMPLE', 'прочитать часть строк. По умолчанию сервер выбирает её сам'],
        ['sp_updatestats', 'обновить по всей базе там, где что-то изменилось']
      ],
      body: '<p>Перед выполнением сервер прикидывает: «в Нарыне 10 клиентов, в Бишкеке 114» — и по этому выбирает способ. Оценка неверна — и план неверен.</p><p>Статистика создаётся и обновляется сама (<code>AUTO_CREATE_STATISTICS</code>, <code>AUTO_UPDATE_STATISTICS</code>). Обновляется, когда изменилось достаточно строк: в таблице на 2 миллиона — примерно 45 тысяч (уровень совместимости от 130). Если вы загрузили сегодняшний день, а порог не набрался, про новые даты сервер не знает и может сильно ошибиться в оценке.</p>',
      examples: [
        { h: 'Гистограмма: что сервер знает о городах', write: true,
          sql: `CREATE STATISTICS st_Clients_City ON Clients (City) WITH FULLSCAN;

DBCC SHOW_STATISTICS ('Clients', st_Clients_City) WITH HISTOGRAM;`,
          note: '<code>EQ_ROWS</code> — сколько строк с этим значением. По ней сервер и угадает, что в Бишкеке 114 клиентов.' },
        { h: 'Сколько строк изменилось с прошлого обновления', write: true,
          sql: `UPDATE Clients SET City = City WHERE ClientID <= 50;

SELECT s.name, p.last_updated, p.rows, p.modification_counter
FROM sys.stats AS s
CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) AS p
WHERE s.object_id = OBJECT_ID(N'dbo.Clients');

UPDATE STATISTICS dbo.Clients WITH FULLSCAN;

SELECT s.name, p.modification_counter
FROM sys.stats AS s
CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) AS p
WHERE s.object_id = OBJECT_ID(N'dbo.Clients');` }
      ],
      tips: ['Перестройка индекса (<code>REBUILD</code>) уже обновила его статистику полным чтением. Обновлять её следом с выборкой — сделать хуже.'],
      see: ['alter-index', 'parameter-sniffing', 'execution-plan', 'slow-query-checklist'], lesson: 'm25l4',
      link: R + 'statistics/statistics'
    },
    {
      id: 'parameter-sniffing', cat: 'performance', order: 27, title: 'Прослушивание параметров', aka: ['parameter sniffing', 'то быстро то медленно', 'процедура вдруг стала медленной'],
      short: 'План построен под первое значение параметра и плохо подходит остальным',
      body: '<p>Процедуру первый раз вызвали для клиента с тремя операциями, и сервер построил план «найти по индексу». Потом её вызвали для клиента с миллионом операций — по тому же плану. Признак: одна и та же процедура то мгновенная, то минуты, а после сброса плана снова быстрая.</p><p>Что делать, от простого к сложному:</p><ol><li>покрывающий индекс: хороший план станет одним для всех;</li><li><code>OPTION (RECOMPILE)</code> у проблемного запроса;</li><li><code>OPTION (OPTIMIZE FOR (@p = типичное))</code> или <code>OPTIMIZE FOR UNKNOWN</code>;</li><li>закрепить хороший план через Query Store;</li><li>уровень совместимости 160 (SQL Server 2022): сервер сам хранит несколько планов для одного запроса.</li></ol>',
      examples: [
        { h: 'План под каждое значение', write: true,
          sql: `CREATE OR ALTER PROCEDURE dbo.AccountHistory @AccountID int AS
BEGIN
    SET NOCOUNT ON;
    SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total
    FROM dbo.Transactions
    WHERE AccountID = @AccountID
    OPTION (RECOMPILE);
END;
GO
EXEC dbo.AccountHistory 1001;
EXEC dbo.AccountHistory 1012;` },
        { h: 'Сбросить план одной процедуры', write: true,
          setup: `CREATE PROCEDURE dbo.AccountHistory @AccountID int AS SELECT COUNT(*) AS Cnt FROM dbo.Transactions WHERE AccountID = @AccountID;`,
          sql: `EXEC sp_recompile N'dbo.AccountHistory';` }
      ],
      tips: ['Это не ошибка сервера: в большинстве случаев подстроиться под первый параметр выгодно.', 'Не лечите очисткой всего кэша (<code>DBCC FREEPROCCACHE</code>) на рабочем сервере: заново будут строиться планы всех запросов.'],
      see: ['option-recompile', 'query-hints', 'query-store', 'with-recompile'], lesson: 'm25l4',
      link: R + 'performance/parameter-sensitive-plan-optimization'
    },
    {
      id: 'option-recompile', cat: 'performance', order: 28, title: 'OPTION (RECOMPILE)', aka: ['построить план заново', 'не использовать кэш плана'],
      short: 'Строит план этого запроса заново при каждом выполнении',
      syntax: `SELECT …
OPTION (RECOMPILE);`,
      body: '<p>Сервер видит настоящие значения переменных и параметров и строит план точно под них. Особенно помогает:</p><ul><li>запросам с необязательными фильтрами <code>(@City IS NULL OR City = @City)</code>;</li><li>запросам с табличными переменными: сервер увидит, сколько в них строк;</li><li>процедурам с очень разными параметрами.</li></ul><p>Цена — время на построение плана при каждом запуске. Для отчёта раз в час незаметно, для запроса тысячу раз в секунду — много.</p><p>В SQL Server 2025 с уровнем совместимости 170 сервер и сам умеет держать разные планы для необязательных фильтров.</p>',
      examples: [
        { h: 'Поиск с необязательными условиями',
          sql: `DECLARE @City nvarchar(50) = N'Ош', @LastName nvarchar(50) = NULL;

SELECT ClientID, LastName, FirstName, City
FROM Clients
WHERE (@City IS NULL OR City = @City)
  AND (@LastName IS NULL OR LastName = @LastName)
ORDER BY LastName
OPTION (RECOMPILE);` },
        { h: 'Табличная переменная с большим числом строк', write: true,
          sql: `DECLARE @ids TABLE (AccountID int PRIMARY KEY);
INSERT INTO @ids SELECT AccountID FROM Accounts WHERE Currency = 'KGS';

SELECT COUNT(*) AS Operations, SUM(t.Amount) AS Total
FROM @ids i
JOIN Transactions t ON t.AccountID = i.AccountID
OPTION (RECOMPILE);`,
          note: 'К моменту построения плана сервер уже знает, что в <code>@ids</code> 282 строки, а не одна.' }
      ],
      see: ['parameter-sniffing', 'with-recompile', 'query-hints', 'option'], lesson: 'm25l4',
      link: Q + 'hints-transact-sql-query'
    },
    {
      id: 'query-hints', cat: 'performance', order: 29, title: 'Подсказки оптимизатору: MAXDOP, OPTIMIZE FOR…', aka: ['query hints', 'MAXDOP', 'OPTIMIZE FOR', 'FAST', 'хинты', 'USE HINT', 'FORCE ORDER'],
      short: 'Что значит каждая подсказка из OPTION и когда она помогает скорости',
      syntax: `SELECT …
OPTION (подсказка1, подсказка2);`,
      params: [
        ['MAXDOP n', 'использовать не больше n ядер. 1 — без распараллеливания'],
        ['OPTIMIZE FOR (@p = 5)', 'строить план так, будто в параметре 5'],
        ['OPTIMIZE FOR UNKNOWN', 'брать среднее по статистике, а не первое значение'],
        ['FAST n', 'как можно быстрее отдать первые n строк, даже если весь запрос выйдет дольше'],
        ['LOOP, HASH, MERGE JOIN', 'какими способами соединять таблицы'],
        ['FORCE ORDER', 'соединять в том порядке, в котором написано'],
        ['MAX_GRANT_PERCENT = n', 'не больше такой доли памяти'],
        ["USE HINT ('имя')", 'другие режимы, например <code>\'FORCE_LEGACY_CARDINALITY_ESTIMATION\'</code>. Список — <code>sys.dm_exec_valid_use_hints</code>']
      ],
      body: '<p>Подсказка — приказ. Данные изменятся, а она останется и однажды начнёт мешать. Сначала индексы, статистика и сам запрос, и только потом подсказка — с комментарием, зачем она здесь.</p>',
      examples: [
        { h: 'Тяжёлый отчёт в одно ядро',
          sql: `SELECT Category, SUM(Amount) AS Total
FROM Transactions
WHERE TransType = N'Оплата картой'
GROUP BY Category
ORDER BY Total DESC
OPTION (MAXDOP 1);` },
        { h: 'План под обычное значение, а не под первое попавшееся', write: true,
          sql: `CREATE PROCEDURE dbo.AccountTotals @AccountID int AS
SELECT TransType, COUNT(*) AS Cnt, SUM(Amount) AS Total
FROM dbo.Transactions
WHERE AccountID = @AccountID
GROUP BY TransType
ORDER BY Total DESC
OPTION (OPTIMIZE FOR (@AccountID UNKNOWN));
GO
EXEC dbo.AccountTotals 1001;`,
          note: 'Без подсказки план построился бы под счёт из первого вызова и достался бы всем следующим. С ней сервер берёт среднее число строк на счёт.' }
      ],
      tips: ['Код программы менять нельзя? С версии 2022 подсказку можно назначить запросу через Query Store: <code>sys.sp_query_store_set_hints</code>.'],
      see: ['option-recompile', 'parameter-sniffing', 'index-hints', 'query-store', 'option'], lesson: 'm25l4',
      link: Q + 'hints-transact-sql-query'
    },
    {
      id: 'index-hints', cat: 'performance', order: 30, title: 'Подсказки INDEX, FORCESEEK', aka: ['заставить использовать индекс', 'NOEXPAND', 'WITH INDEX', 'FORCESCAN'],
      short: 'Заставляет взять указанный индекс или искать, а не читать всё',
      syntax: `FROM таблица WITH (INDEX (имя_индекса))
FROM таблица WITH (FORCESEEK)
FROM таблица WITH (FORCESCAN)`,
      params: [
        ['INDEX (имя)', 'взять именно этот индекс. Удалят его — запрос перестанет работать с ошибкой 308'],
        ['INDEX (0), INDEX (1)', 'читать кучу или кластеризованный индекс'],
        ['FORCESEEK', 'только поиск, без полного чтения'],
        ['FORCESCAN', 'только полное чтение'],
        ['NOEXPAND', 'читать индексированное представление как таблицу']
      ],
      body: '<p>Полезны, чтобы проверить догадку: «а если через этот индекс — будет ли меньше чтений?» В постоянном коде почти всегда лучше поправить индекс или статистику.</p>',
      examples: [
        { h: 'Проверить, лучше ли с индексом', write: true,
          setup: `CREATE INDEX IX_Clients_City ON Clients (City) INCLUDE (LastName);`,
          sql: `SELECT COUNT(*) AS Cnt FROM Clients WITH (INDEX (IX_Clients_City)) WHERE City = N'Талас';
SELECT COUNT(*) AS Cnt FROM Clients WITH (FORCESEEK) WHERE City = N'Талас';`,
          note: 'Результат одинаковый. Сравните планы и логические чтения с запросом без подсказки.' },
        { h: 'Прочитать таблицу целиком', write: true,
          setup: `CREATE INDEX IX_Clients_City ON Clients (City);`,
          sql: `SELECT City, COUNT(*) AS Cnt
FROM Clients WITH (INDEX (1))      -- 1 — кластеризованный индекс, то есть сама таблица
WHERE City IN (N'Нарын', N'Талас')
GROUP BY City;` }
      ],
      see: ['query-hints', 'statistics-io', 'lock-hints', 'indexed-view'], lesson: 'm25l4',
      link: Q + 'hints-transact-sql-table'
    },
    /* ---------- Поиск проблем ---------- */
    {
      id: 'missing-indexes', cat: 'performance', order: 31, title: 'Недостающие индексы', aka: ['missing index', 'какой индекс создать', 'sys.dm_db_missing_index_details'],
      short: 'Каких индексов не хватало серверу — подсказка, а не готовое решение',
      syntax: `sys.dm_db_missing_index_details        -- таблица и столбцы
sys.dm_db_missing_index_groups         -- связь
sys.dm_db_missing_index_group_stats    -- сколько раз пригодился бы`,
      body: '<p>Сервер записывает, каких индексов ему не хватило, а план показывает это зелёной строкой. Почему нельзя создавать всё подряд:</p><ul><li>порядок столбцов в ключе не подобран: его решаете вы;</li><li>похожие предложения повторяются, их нужно объединить в один индекс;</li><li>цена для вставки и изменения не учитывается;</li><li>список обнуляется при перезапуске сервера и хранит не больше 600 групп.</li></ul>',
      examples: [
        { h: 'Самые нужные',
          sql: `SELECT SUM(Amount) AS Total FROM Transactions WHERE AccountID = 1001;
SELECT COUNT(*) AS Cnt FROM Transactions WHERE TransDate >= '20261001';
GO
SELECT TOP (20)
       d.statement AS TableName, d.equality_columns, d.inequality_columns, d.included_columns,
       s.user_seeks, s.avg_user_impact,
       CAST(s.user_seeks * s.avg_total_user_cost * s.avg_user_impact AS decimal(18, 2)) AS Benefit
FROM sys.dm_db_missing_index_details AS d
JOIN sys.dm_db_missing_index_groups AS g ON g.index_handle = d.index_handle
JOIN sys.dm_db_missing_index_group_stats AS s ON s.group_handle = g.index_group_handle
WHERE d.database_id = DB_ID()
ORDER BY Benefit DESC;`,
          note: '<code>equality_columns</code> — в начало ключа, <code>inequality_columns</code> — после них, <code>included_columns</code> — в <code>INCLUDE</code>.' },
        { h: 'Предложение в плане',
          sql: `SELECT TransDate, TransType, Amount
FROM Transactions
WHERE AccountID = 1001 AND TransDate >= '20260801';`,
          note: 'Выполните и откройте вкладку «План запроса»: под планом — индекс, которого не хватило, и насколько он помог бы.' },
        { h: 'Из предложения — в команду', write: true,
          sql: `-- equality_columns: [AccountID]; inequality_columns: [TransDate]; included_columns: [Amount], [TransType]
CREATE INDEX IX_Transactions_Account_Date
ON Transactions (AccountID, TransDate)
INCLUDE (Amount, TransType);

SELECT TransDate, TransType, Amount
FROM Transactions
WHERE AccountID = 1001 AND TransDate >= '20260801';` }
      ],
      see: ['create-index', 'index-key-order', 'unused-indexes'], lesson: 'm25l4',
      link: R + 'indexes/tune-nonclustered-missing-index-suggestions'
    },
    {
      id: 'unused-indexes', cat: 'performance', order: 32, title: 'Лишние индексы', aka: ['неиспользуемые индексы', 'sys.dm_db_index_usage_stats', 'дубли индексов'],
      short: 'Индексы, которые только замедляют запись',
      syntax: `sys.dm_db_index_usage_stats
    user_seeks, user_scans, user_lookups   -- сколько раз читали
    user_updates                           -- сколько раз обновляли`,
      body: '<p>Счётчики начинаются с нуля при каждом запуске сервера. Прежде чем удалить индекс, убедитесь, что прошло достаточно времени: например, были месячный и годовой отчёты.</p><p>Не трогайте индексы первичных ключей и <code>UNIQUE</code>: они держат правило, даже если по ним не ищут.</p>',
      examples: [
        { h: 'Обновляют, но не читают', write: true,
          setup: `CREATE INDEX IX_Clients_City ON Clients (City) INCLUDE (LastName);
CREATE INDEX IX_Clients_Phone ON Clients (Phone);`,
          sql: `UPDATE Clients SET Phone = NULL, City = City WHERE ClientID = 5;
SELECT LastName FROM Clients WHERE City = N'Талас';
GO
SELECT OBJECT_NAME(i.object_id) AS TableName, i.name AS IndexName,
       ISNULL(u.user_seeks + u.user_scans + u.user_lookups, 0) AS Reads,
       ISNULL(u.user_updates, 0) AS Writes
FROM sys.indexes AS i
JOIN sys.tables AS t ON t.object_id = i.object_id
LEFT JOIN sys.dm_db_index_usage_stats AS u
       ON u.object_id = i.object_id AND u.index_id = i.index_id AND u.database_id = DB_ID()
WHERE i.type = 2 AND i.is_primary_key = 0 AND i.is_unique_constraint = 0
ORDER BY Reads, Writes DESC;`,
          note: 'По <code>IX_Clients_Phone</code> никто не искал, а обновлять его пришлось.' },
        { h: 'С какого момента идёт счёт', sql: `SELECT sqlserver_start_time FROM sys.dm_os_sys_info;` }
      ],
      tips: ['Сначала <code>ALTER INDEX … DISABLE</code>, через неделю — <code>DROP INDEX</code>. Сохраните скрипт создания.'],
      see: ['missing-indexes', 'drop-index', 'alter-index'], lesson: 'm25l4',
      link: R + 'system-dynamic-management-objects/sys-dm-db-index-usage-stats-transact-sql'
    },
    {
      id: 'index-fragmentation', cat: 'performance', order: 33, title: 'Фрагментация индексов', aka: ['REBUILD или REORGANIZE', 'sys.dm_db_index_physical_stats', 'обслуживание индексов', 'плотность страниц'],
      short: 'Страницы индекса идут не по порядку или полупусты',
      syntax: `SELECT … FROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'таблица'), NULL, NULL, 'SAMPLED');

ALTER INDEX имя ON таблица REORGANIZE;
ALTER INDEX имя ON таблица REBUILD;`,
      params: [
        ['avg_fragmentation_in_percent', 'доля страниц не по порядку'],
        ['avg_page_space_used_in_percent', 'насколько страницы заполнены. Считается в режимах SAMPLED и DETAILED'],
        ['page_count', 'размер индекса в страницах']
      ],
      body: '<p>Полупустые страницы вреднее беспорядка: они занимают память и требуют лишних чтений. На современных дисках порядок страниц почти не важен.</p><p>Привычное правило — до 5% ничего, 5–30% <code>REORGANIZE</code>, больше 30% <code>REBUILD</code>, индексы меньше 1000 страниц не трогать — лишь отправная точка. Microsoft советует сначала измерить, стало ли запросам лучше. Часто помогает не перестройка, а обновление статистики, которое происходит вместе с ней.</p>',
      examples: [
        { h: 'Найти индексы, которым нужен уход',
          sql: `SELECT OBJECT_NAME(p.object_id) AS TableName, i.name AS IndexName, p.page_count,
       CAST(p.avg_fragmentation_in_percent AS decimal(5, 1)) AS FragPct,
       CAST(p.avg_page_space_used_in_percent AS decimal(5, 1)) AS FullPct
FROM sys.dm_db_index_physical_stats(DB_ID(), NULL, NULL, NULL, 'SAMPLED') AS p
JOIN sys.indexes AS i ON i.object_id = p.object_id AND i.index_id = p.index_id
WHERE p.page_count >= 100          -- в рабочей базе берите 1000
ORDER BY p.avg_fragmentation_in_percent DESC;` },
        { h: 'Одна таблица: до и после', write: true,
          sql: `SELECT index_id, page_count, avg_fragmentation_in_percent AS FragPct, avg_page_space_used_in_percent AS FullPct
FROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'dbo.Transactions'), NULL, NULL, 'DETAILED');

ALTER INDEX ALL ON dbo.Transactions REBUILD;

SELECT index_id, page_count, avg_fragmentation_in_percent AS FragPct, avg_page_space_used_in_percent AS FullPct
FROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'dbo.Transactions'), NULL, NULL, 'DETAILED');` }
      ],
      see: ['index-maintenance', 'alter-index', 'fill-factor', 'statistics'], lesson: 'm31l1',
      link: R + 'indexes/reorganize-and-rebuild-indexes'
    },
    {
      id: 'query-store', cat: 'performance', order: 34, title: 'Query Store', aka: ['хранилище запросов', 'история планов', 'закрепить план', 'почему вчера было быстро'],
      short: 'Хранит в базе историю запросов, их планов и времени',
      syntax: `ALTER DATABASE база SET QUERY_STORE = ON (OPERATION_MODE = READ_WRITE);

EXEC sp_query_store_force_plan @query_id = 48, @plan_id = 49;      -- закрепить план
EXEC sp_query_store_unforce_plan @query_id = 48, @plan_id = 49;`,
      params: [
        ['sys.query_store_query_text', 'тексты запросов'],
        ['sys.query_store_plan', 'планы'],
        ['sys.query_store_runtime_stats', 'время, чтения, число запусков по интервалам'],
        ['sys.query_store_wait_stats', 'чего ждали. С версии 2017']
      ],
      body: '<p>Отвечает на вопрос «вчера работало, сегодня нет»: видно, какие планы были у запроса и когда сменились. Если новый хуже, прежний можно закрепить — программу менять не нужно.</p><p>Данные переживают перезапуск сервера. В новых базах SQL Server 2022 включён сразу, в базах, перенесённых со старых версий, — включите сами. В SSMS есть готовые отчёты: папка «Хранилище запросов».</p>',
      examples: [
        { h: 'Самые тяжёлые запросы за сутки', write: true,
          sql: `ALTER DATABASE Bank SET QUERY_STORE = ON;
GO
SELECT COUNT(*) AS Cnt FROM Clients WHERE City = N'Ош';
SELECT Category, SUM(Amount) AS Total FROM Transactions GROUP BY Category;
GO
SELECT TOP (10) q.query_id, qt.query_sql_text,
       SUM(rs.count_executions) AS Runs,
       CAST(SUM(rs.avg_duration * rs.count_executions) / 1000 AS decimal(12, 1)) AS TotalMs,
       COUNT(DISTINCT p.plan_id) AS Plans
FROM sys.query_store_query_text AS qt
JOIN sys.query_store_query AS q ON q.query_text_id = qt.query_text_id
JOIN sys.query_store_plan AS p ON p.query_id = q.query_id
JOIN sys.query_store_runtime_stats AS rs ON rs.plan_id = p.plan_id
WHERE rs.last_execution_time >= DATEADD(day, -1, SYSUTCDATETIME())
GROUP BY q.query_id, qt.query_sql_text
ORDER BY TotalMs DESC;`,
          note: 'Длительность в этих представлениях — в микросекундах. Несколько планов у одного запроса — повод присмотреться.' },
        { h: 'Включить с разумными пределами', write: true,
          sql: `ALTER DATABASE Bank SET QUERY_STORE = ON (
    OPERATION_MODE = READ_WRITE,
    MAX_STORAGE_SIZE_MB = 2048,
    CLEANUP_POLICY = (STALE_QUERY_THRESHOLD_DAYS = 30),
    QUERY_CAPTURE_MODE = AUTO
);

SELECT actual_state_desc, current_storage_size_mb, max_storage_size_mb
FROM sys.database_query_store_options;` }
      ],
      tips: ['Следите за размером: когда место кончается, хранилище переходит в режим «только чтение» и перестаёт записывать.', 'Закреплённый план — лекарство на время. Выясните, почему сервер выбрал плохой.'],
      see: ['query-store-admin', 'parameter-sniffing', 'execution-plan', 'query-hints', 'slow-query-checklist'], lesson: 'm31l4', since: '2016',
      link: R + 'performance/monitoring-performance-by-using-the-query-store'
    },
    {
      id: 'tempdb', cat: 'performance', order: 35, title: 'tempdb', aka: ['временная база', 'закончилось место', 'сколько файлов tempdb', 'внутренние объекты'],
      short: 'Общая для всего сервера база временных данных. Создаётся заново при каждом запуске',
      body: '<p>Кто её занимает:</p><ul><li>временные таблицы и табличные переменные;</li><li>сортировки и хэш-соединения, которым не хватило памяти;</li><li>версии строк для RCSI, SNAPSHOT и перестройки индексов ONLINE;</li><li>курсоры, промежуточные результаты (Spool).</li></ul><p>Настройка: несколько файлов данных одинакового размера — по числу логических процессоров, но не больше восьми для начала; размер задать сразу с запасом, чтобы файлы не росли понемногу; отдельный быстрый диск. Программа установки с версии 2016 предлагает это сама.</p>',
      examples: [
        { h: 'Кто занимает место', noRun: true,
          sql: `SELECT TOP (10) s.session_id, s.login_name, s.program_name,
       (u.user_objects_alloc_page_count - u.user_objects_dealloc_page_count) * 8 / 1024 AS TempTablesMB,
       (u.internal_objects_alloc_page_count - u.internal_objects_dealloc_page_count) * 8 / 1024 AS SortsMB
FROM sys.dm_db_session_space_usage AS u
JOIN sys.dm_exec_sessions AS s ON s.session_id = u.session_id
WHERE s.is_user_process = 1
ORDER BY TempTablesMB + SortsMB DESC;` },
        { h: 'Файлы tempdb',
          sql: `SELECT name, size * 8 / 1024 AS SizeMB, growth, physical_name
FROM tempdb.sys.database_files;` }
      ],
      tips: ['Не храните в <code>tempdb</code> ничего нужного: после перезапуска она пустая.', 'Удаляйте большую временную таблицу, как только она не нужна: <code>DROP TABLE #t</code>.'],
      see: ['tempdb-setup', 'temp-tables', 'sort-operator', 'read-committed-snapshot'], lesson: 'm28l3',
      link: R + 'databases/tempdb-database'
    },
    {
      id: 'slow-query-checklist', cat: 'performance', order: 36, title: 'Медленный запрос: порядок проверки', aka: ['запрос тормозит', 'оптимизация запроса', 'чек-лист', 'как ускорить'],
      short: 'Что и в каком порядке смотреть, когда запрос работает долго',
      body: '<ol><li><b>Он работает или ждёт?</b> <code>sys.dm_exec_requests</code>: если <code>blocking_session_id</code> не ноль — мешает чужая блокировка, и дело не в запросе.</li><li><b>Сколько он читает?</b> <code>SET STATISTICS IO, TIME ON</code>. Сравните чтения с числом строк в ответе.</li><li><b>Не просит ли он лишнего?</b> <code>SELECT *</code>, миллион строк ради одного итога, лишний <code>JOIN</code>, <code>DISTINCT</code>, который прячет повторы.</li><li><b>План.</b> Где самые толстые стрелки, есть ли Scan ради нескольких строк, Lookup тысячами, Sort, предупреждения.</li><li><b>Оценка и действительность.</b> Расходятся в десятки раз — обновите статистику.</li><li><b>Условия.</b> Нет ли функции над столбцом и неявного преобразования.</li><li><b>Индекс.</b> Есть ли подходящий, правилен ли порядок столбцов, не дополнить ли <code>INCLUDE</code>.</li><li><b>То быстро, то медленно?</b> Прослушивание параметров: <code>OPTION (RECOMPILE)</code>, Query Store.</li><li><b>Измерьте снова.</b> Меняйте по одной вещи за раз.</li></ol>',
      examples: [
        { h: 'Шаг 1: что происходит с запросом прямо сейчас',
          sql: `SELECT r.session_id, r.status, r.blocking_session_id, r.wait_type,
       r.total_elapsed_time / 1000 AS Sec, r.logical_reads, r.percent_complete,
       t.text AS SqlText
FROM sys.dm_exec_requests AS r
CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) AS t
WHERE r.session_id <> @@SPID
ORDER BY r.total_elapsed_time DESC;`,
          note: 'Оба чужих запроса на учебном сервере не работают, а ждут: <code>suspended</code> и блокировка <code>LCK_…</code>.' },
        { h: 'Шаг 3 и 6: переписать запрос',
          sql: `-- было: функция над столбцом и подзапрос для каждой строки
SELECT c.LastName,
       (SELECT SUM(t.Amount) FROM Transactions t JOIN Accounts a ON a.AccountID = t.AccountID
        WHERE a.ClientID = c.ClientID AND YEAR(t.TransDate) = 2026) AS Total
FROM Clients c
WHERE c.City = N'Узген';

-- стало: диапазон дат и одно соединение
SELECT c.LastName, SUM(t.Amount) AS Total
FROM Clients c
JOIN Accounts a ON a.ClientID = c.ClientID
JOIN Transactions t ON t.AccountID = a.AccountID
     AND t.TransDate >= '20260101' AND t.TransDate < '20270101'
WHERE c.City = N'Узген'
GROUP BY c.ClientID, c.LastName;` }
      ],
      see: ['statistics-io', 'execution-plan', 'sarg', 'find-blocker', 'parameter-sniffing', 'missing-indexes'], lesson: 'm25l4',
      link: R + 'performance/monitor-and-tune-for-performance'
    }
  ]);
})();
