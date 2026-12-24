/* Модуль 25: игры, тренажёр и экзамен. Формат — docs/КОНТЕНТ.md и начало content/games.js */
COURSE.addBank('m25', {
  games: {
    tables: {
      m25book: {cols: ['LastName', 'FirstName', 'Phone'], rows: [['Абаев', 'Тимур', '0555 10'], ['Асанов', 'Бакыт', '0700 21'], ['Асанов', 'Эрлан', '0777 35'], ['Ким', 'Анна', '0555 48'], ['Касымова', 'Анна', '0550 52'], ['Осмонов', 'Бакыт', '0700 66']]},
      m25ix: {cols: ['Operator', 'RowsRead', 'RowsOut'], rows: [['Index Seek', 24, 24], ['Clustered Index Scan', 10216, 24], ['Key Lookup', 24, 24], ['Index Scan', 354, 1], ['Table Scan', 1434, 3], ['Clustered Index Seek', 1, 1]]}
    },
    cards: [
      ['Страница', '8 КБ данных: наименьшая порция, которую читает сервер', 'Лист книги: полстрочки отдельно не перевернуть'],
      ['Кластеризованный индекс', 'Сами строки таблицы, разложенные по ключу', 'Телефонная книга, отсортированная по фамилии'],
      ['Некластеризованный индекс', 'Отдельный маленький указатель с адресами строк', 'Алфавитный указатель в конце учебника'],
      ['Куча', 'Таблица без кластеризованного индекса', 'Стопка бумаг: новый лист кладут туда, где есть место'],
      ['Index Seek', 'Спуск по дереву сразу к нужному месту', 'Открыть словарь на букву «К»'],
      ['Scan', 'Чтение всех страниц подряд', 'Искать фразу, листая книгу с первой страницы'],
      ['Key Lookup', 'Поход в таблицу за столбцами, которых нет в индексе', 'Нашли в указателе «стр. 214» — теперь откройте страницу 214'],
      ['INCLUDE', 'Столбцы, которые лежат в индексе рядом с ключом', 'Телефон, выписанный прямо в указатель'],
      ['Статистика', 'Примерное распределение значений в столбце', 'Прогноз навигатора: где сейчас пробки']
    ],
    words: [['INDEX', 'CREATE … — ускорить поиск'], ['HEAP', 'Таблица без кластеризованного индекса, по-английски'], ['SEEK', 'Точный поиск в плане запроса'], ['SCAN', 'Чтение всего подряд в плане запроса'], ['INCLUDE', 'Слово перед столбцами, которые просто лежат рядом'], ['UNIQUE', 'Индекс, который не пускает повторы'], ['PLAN', 'Дорога, которую выбрал оптимизатор'], ['PAGE', 'Порция данных в 8 КБ, по-английски'], ['ROOT', 'Верхняя страница дерева, по-английски'], ['SARG', 'Условие, понятное индексу']],
    tasks: [
      [ 'q', 'Чем измеряют работу запроса, чтобы не зависеть от загрузки сервера?', ['Числом прочитанных страниц', 'Секундами', 'Числом строк в ответе', 'Длиной запроса'], 'Время каждый раз разное, а логические чтения — нет.' ],
      [ 'q', 'Индекс `(City, LastName)`. Для какого условия он бесполезен?', ["`LastName = N'Ким'`", "`City = N'Ош'`", "`City = N'Ош' AND LastName = N'Ким'`", "`City LIKE N'О%'`"], 'Без первого столбца искать негде: фамилии упорядочены только внутри города.' ],
      ['tf', 'Внешний ключ автоматически создаёт индекс', false, 'Первичный ключ — да, внешний — нет. Об индексе нужно позаботиться самому.'],
      ['tf', 'Кластеризованных индексов в таблице может быть несколько, если они уникальные', false, 'Он один: строки можно разложить только в одном порядке.'],
      ['tf', 'Лишний индекс замедляет вставку строк', true, 'Новую строку нужно записать и в таблицу, и в каждый индекс.'],
      [ 'sort', 'Какие условия смогут искать по индексу?', [ [ 'Смогут', ["City = N'Ош'", "LastName LIKE N'Ас%'", "TransDate >= '20261001'", 'CloseDate IS NULL'] ], [ 'Не смогут', ['YEAR(TransDate) = 2026', "LastName LIKE N'%ов'", 'Amount * 2 > 1000'] ] ], 'Столбец должен стоять один, без функций и вычислений, а у LIKE известно начало.' ],
      ['rows', 'Книга отсортирована по фамилии и имени. Какие записи найдёт условие «фамилия Асанов»?', 'm25book', "LastName = N'Асанов'", 'Они стоят рядом, поэтому и находятся сразу.'],
      ['rows', 'Какие операторы прочитали намного больше, чем отдали?', 'm25ix', 'RowsRead > RowsOut * 10', 'Здесь и стоит искать недостающий индекс или функцию над столбцом.'],
      [ 'build', 'Соберите покрывающий индекс для запроса «сумма по дате операций счёта»', 'CREATE INDEX IX_1 | ON Transactions | (AccountID, TransDate) | INCLUDE (Amount);', ['WHERE (Amount)', '(Amount)'], 'Ключ — то, по чему ищут, INCLUDE — то, что показывают.' ],
      [ 'gap', 'Фильтрованный индекс только для просроченных кредитов', "CREATE INDEX IX_2 {ON} Loans (DaysOverdue) {INCLUDE} (ClientID) {WHERE} Status = N'Просрочен'", ['FROM', 'HAVING', 'FILTER'], 'Условие стоит в самом конце.' ],
      [ 'gap', 'Перепишите `YEAR(TransDate) = 2026` так, чтобы индекс помог', "SELECT COUNT(*) FROM Transactions WHERE TransDate {>=} '20260101' {AND} TransDate {<} '20270101'", ['OR', '<=', '='], 'Начало года входит, начало следующего — нет.' ],
      [ 'bug', 'Индекс по телефону есть, а запрос читает всю таблицу. Какая строка виновата?', ['SELECT ClientID, LastName', 'FROM Clients', 'WHERE Phone = 996770374461', 'ORDER BY LastName;'], 2, 'Phone — текст, а сравнивают с числом. Сервер переводит в число каждый телефон.' ],
      [ 'bug', 'Индекс по дате есть, но план показывает Scan. Какая строка виновата?', ['SELECT SUM(Amount)', 'FROM Transactions', "WHERE FORMAT(TransDate, 'yyyyMM') = '202610'", "  AND Status = N'Проведена';"], 2, 'Столбец спрятан в функцию. Нужен диапазон дат.' ],
      [ 'pairs', 'Соедините образ и термин', [ ['алфавитный указатель', 'некластеризованный индекс'], ['книга по алфавиту', 'кластеризованный индекс'], ['стопка бумаг', 'куча'], ['прогноз пробок', 'статистика'], ['дорога, которую выбрал навигатор', 'план запроса'] ], 'Индексы — это про порядок, план — про решение, статистика — про догадку.' ],
      [ 'order', 'Как сервер ищет строку по индексу?', ['Читает корневую страницу', 'Спускается на промежуточную', 'Доходит до листа', 'Берёт строку'], 'Шагов столько, сколько уровней в дереве, — обычно три-четыре.' ],
      [ 'res', "CREATE INDEX a ON Clients (City);\nCREATE INDEX b ON Clients (LastName) INCLUDE (Phone);\nSELECT COUNT(*) FROM sys.indexes WHERE object_id = OBJECT_ID('Clients');", ['2', '1', '4'], 'Два новых и кластеризованный индекс первичного ключа — всего три.' ]
    ]
  },
  trainer: [
    {
      id: 't25-1', level: 1, title: 'Клиенты города', tags: ['CREATE INDEX', 'INCLUDE'], write: true,
      text: '<p>Филиалы весь день выбирают клиентов своего города:</p>' +
        '<pre class="sql">SELECT LastName, Phone FROM Clients WHERE City = N\'Нарын\';</pre>' +
        '<p>Создайте для этого запроса покрывающий индекс. В ключе — один столбец. Имя любое.</p>',
      solution: 'CREATE INDEX IX_Clients_City\nON Clients (City)\nINCLUDE (LastName, Phone);',
      probe: ["SELECT i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Clients') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;"],
      hint: 'По чему ищем — в скобки, что показываем — в INCLUDE.',
      wrong: ['CREATE INDEX IX_Clients_City ON Clients (City);', 'CREATE INDEX IX_Clients_City ON Clients (LastName, Phone) INCLUDE (City);'],
      alsoOk: ['CREATE NONCLUSTERED INDEX i ON dbo.Clients (City ASC) INCLUDE (Phone, LastName);']
    },
    {
      id: 't25-2', level: 2, title: 'Два продукта с одним именем', tags: ['UNIQUE INDEX'], write: true,
      text: '<p>В справочнике кредитных продуктов чуть не появились две «Ипотеки». Создайте для <code>LoanProducts</code> <b>уникальный индекс</b>, который не даст повторить <code>ProductName</code>. Имя любое.</p>',
      solution: 'CREATE UNIQUE INDEX UX_LoanProducts_ProductName\nON LoanProducts (ProductName);',
      probe: [
        "SELECT i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('LoanProducts') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;",
        {
          sql: "INSERT INTO LoanProducts (ProductID, ProductName, MinRate, MaxRate, MaxTermMonths) VALUES (7, N'Лизинг', 12, 18, 60);",
          msg: 'Новое название должно добавляться'
        },
        'SELECT ProductID FROM LoanProducts;'
      ],
      hint: 'Одно слово между CREATE и INDEX.',
      wrong: ['CREATE INDEX UX ON LoanProducts (ProductName);', 'CREATE UNIQUE INDEX UX ON LoanProducts (ProductName, MinRate);'],
      alsoOk: ['ALTER TABLE LoanProducts ADD UNIQUE (ProductName);']
    },
    {
      id: 't25-3', level: 2, title: 'Один день', tags: ['SARG', 'даты'],
      text: '<p>Перепишите условие так, чтобы индекс по <code>TransDate</code> мог искать: столбец должен стоять без функции. Нужны операции за <b>15 октября 2026</b>, со временем от полуночи до полуночи. Столбцы и порядок не меняйте.</p>',
      starter: "SELECT TransactionID, TransDate, Amount\nFROM Transactions\nWHERE CONVERT(varchar(10), TransDate, 104) = '15.10.2026'\nORDER BY TransactionID;",
      solution: "SELECT TransactionID, TransDate, Amount\nFROM Transactions\nWHERE TransDate >= '20261015'\n  AND TransDate < '20261016'\nORDER BY TransactionID;",
      check: {
        names: true,
        ordered: true,
        forbid: [['\\b(CONVERT|CAST|FORMAT|YEAR|MONTH|DAY|DATEPART|DATEDIFF|DATETRUNC)\\s*\\(', 'TransDate всё ещё внутри функции. Задайте день двумя границами.']]
      },
      hint: 'Начало дня — включительно, начало следующего — не включая.',
      wrong: ["SELECT TransactionID, TransDate, Amount FROM Transactions WHERE TransDate = '20261015' ORDER BY TransactionID;", "SELECT TransactionID, TransDate, Amount FROM Transactions WHERE TransDate BETWEEN '20261015' AND '20261017' ORDER BY TransactionID;"],
      alsoOk: ["DECLARE @d datetime = '20261015'; SELECT TransactionID, TransDate, Amount FROM Transactions WHERE TransDate >= @d AND TransDate < DATEADD(day, 1, @d) ORDER BY TransactionID;"]
    },
    {
      id: 't25-4', level: 3, title: 'Самые крупные остатки', tags: ['порядок столбцов', 'Sort'], write: true,
      text: '<p>Экран VIP-отдела показывает десять самых крупных счетов в выбранной валюте:</p>' +
        '<pre class="sql">SELECT TOP (10) AccountNumber, Balance FROM Accounts\nWHERE Currency = \'KGS\' ORDER BY Balance DESC;</pre>' +
        '<p>Создайте индекс <code>IX_Accounts_Top</code>, с которым сервер не читает лишнего и <b>не сортирует</b>: два столбца в ключе, второй — по убыванию, третий — в <code>INCLUDE</code>.</p>',
      solution: 'CREATE INDEX IX_Accounts_Top\nON Accounts (Currency, Balance DESC)\nINCLUDE (AccountNumber);',
      probe: [
        "SELECT i.name AS IndexName, i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Accounts') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;",
        {
          sql: "SET SHOWPLAN_TEXT ON;\nGO\nSELECT TOP (10) AccountNumber, Balance FROM Accounts WHERE Currency = 'KGS' ORDER BY Balance DESC;\nGO\nSET SHOWPLAN_TEXT OFF;",
          msg: 'В плане должен остаться один Index Seek, без Sort'
        }
      ],
      hint: 'Сначала равенство, потом сортировка.',
      wrong: ['CREATE INDEX IX_Accounts_Top ON Accounts (Balance DESC, Currency) INCLUDE (AccountNumber);', 'CREATE INDEX IX_Accounts_Top ON Accounts (Currency) INCLUDE (Balance, AccountNumber);'],
      alsoOk: ['CREATE NONCLUSTERED INDEX IX_Accounts_Top ON dbo.Accounts (Currency ASC, Balance DESC) INCLUDE (AccountNumber);']
    },
    {
      id: 't25-5', level: 3, title: 'Отклонённые в терминалах', tags: ['фильтрованный индекс'], write: true,
      text: '<p>Служба поддержки разбирает отклонённые операции, их 620 из 10 216:</p>' +
        '<pre class="sql">SELECT TransDate, AccountID, Amount FROM Transactions\nWHERE Status = N\'Отклонена\' AND Channel = N\'Терминал\'\n  AND TransDate >= \'20261001\';</pre>' +
        '<p>Создайте индекс <code>IX_Transactions_Rejected</code> <b>только</b> для строк со статусом <b>Отклонена</b>. Ключ — канал и дата в правильном порядке, остальное, что показывает запрос, — в <code>INCLUDE</code>.</p>',
      solution: "CREATE INDEX IX_Transactions_Rejected\nON Transactions (Channel, TransDate)\nINCLUDE (AccountID, Amount)\nWHERE Status = N'Отклонена';",
      probe: ["SELECT i.name AS IndexName, i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Transactions') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;", "SET SHOWPLAN_TEXT ON;\nGO\nSELECT TransDate, AccountID, Amount FROM Transactions WHERE Status = N'Отклонена' AND Channel = N'Терминал' AND TransDate >= '20261001';\nGO\nSET SHOWPLAN_TEXT OFF;"],
      hint: 'Status в ключ не нужен: в индексе и так только отклонённые.',
      wrong: ["CREATE INDEX IX_Transactions_Rejected ON Transactions (TransDate, Channel) INCLUDE (AccountID, Amount) WHERE Status = N'Отклонена';", 'CREATE INDEX IX_Transactions_Rejected ON Transactions (Channel, TransDate) INCLUDE (AccountID, Amount);', "CREATE INDEX IX_Transactions_Rejected ON Transactions (Channel, TransDate) INCLUDE (AccountID, Amount) WHERE Status = N'Проведена';"],
      alsoOk: ["CREATE INDEX IX_Transactions_Rejected ON Transactions (Channel, TransDate) INCLUDE (Amount, AccountID) WHERE (Status = N'Отклонена');"]
    },
    {
      id: 't25-6', level: 4, title: 'Какие внешние ключи без индекса', tags: ['sys.foreign_keys', 'sys.index_columns'], write: true,
      setup: 'CREATE TABLE FkReport (TableName sysname NOT NULL, ColumnName sysname NOT NULL);\nCREATE INDEX IX_Accounts_ClientID ON Accounts (ClientID);\nCREATE INDEX IX_Transactions_Account ON Transactions (AccountID, TransDate);\nCREATE INDEX IX_Loans_Issue ON Loans (IssueDate, EmployeeID);\nCREATE INDEX IX_Clients_Branch ON Clients (BranchID);',
      text: '<p>Администратор принимает чужую базу. Заполните <code>FkReport</code> (<code>TableName</code>, <code>ColumnName</code>): столбцы внешних ключей, для которых <b>нет</b> индекса, начинающегося с этого столбца.</p>' +
        '<p>Столбцы внешних ключей — в <code>sys.foreign_key_columns</code> (<code>parent_object_id</code>, <code>parent_column_id</code>), столбцы индексов — в <code>sys.index_columns</code>; первый столбец ключа — <code>key_ordinal = 1</code>. Все внешние ключи здесь из одного столбца.</p>',
      solution: 'INSERT INTO FkReport (TableName, ColumnName)\nSELECT OBJECT_NAME(f.parent_object_id), c.name\nFROM sys.foreign_key_columns f\nJOIN sys.columns c ON c.object_id = f.parent_object_id\n                  AND c.column_id = f.parent_column_id\nWHERE NOT EXISTS (\n    SELECT 1\n    FROM sys.index_columns ic\n    WHERE ic.object_id = f.parent_object_id\n      AND ic.column_id = f.parent_column_id\n      AND ic.key_ordinal = 1\n);',
      probe: ['SELECT * FROM FkReport;'],
      hint: 'Индекс, где столбец стоит вторым, не помогает: проверяйте key_ordinal = 1.',
      wrong: ['INSERT INTO FkReport SELECT OBJECT_NAME(f.parent_object_id), c.name FROM sys.foreign_key_columns f JOIN sys.columns c ON c.object_id = f.parent_object_id AND c.column_id = f.parent_column_id WHERE NOT EXISTS (SELECT 1 FROM sys.index_columns ic WHERE ic.object_id = f.parent_object_id AND ic.column_id = f.parent_column_id);', 'INSERT INTO FkReport SELECT OBJECT_NAME(f.parent_object_id), c.name FROM sys.foreign_key_columns f JOIN sys.columns c ON c.object_id = f.parent_object_id AND c.column_id = f.parent_column_id;'],
      alsoOk: ['INSERT INTO FkReport SELECT t.name, COL_NAME(f.parent_object_id, f.parent_column_id) FROM sys.foreign_key_columns f JOIN sys.tables t ON t.object_id = f.parent_object_id LEFT JOIN sys.index_columns ic ON ic.object_id = f.parent_object_id AND ic.column_id = f.parent_column_id AND ic.key_ordinal = 1 WHERE ic.object_id IS NULL;']
    },
    {
      id: 't25-7', level: 5, title: 'Поиск лишних индексов по всей базе', tags: ['sys.indexes', 'STRING_AGG', 'CTE'], write: true,
      setup: 'CREATE TABLE Redundant (IndexName sysname NOT NULL, CoveredBy sysname NOT NULL);\nCREATE INDEX IX_Acc_Client ON Accounts (ClientID);\nCREATE INDEX IX_Acc_Client_Cur ON Accounts (ClientID, Currency);\nCREATE INDEX IX_Acc_Cur ON Accounts (Currency, OpenDate);\nCREATE INDEX IX_Tr_Acc_Date ON Transactions (AccountID, TransDate);\nCREATE INDEX IX_Tr_Acc_Date_Status ON Transactions (AccountID, TransDate, Status);\nCREATE INDEX IX_Tr_Date ON Transactions (TransDate);\nCREATE INDEX IX_Loans_Client ON Loans (ClientID);\nCREATE INDEX IX_Cl_City ON Clients (City);\nCREATE INDEX IX_Cl_CityName ON Clients (City, LastName);',
      text: "<p>Найдите во всей базе некластеризованные индексы (<code>type_desc = 'NONCLUSTERED'</code>), чей список столбцов ключа — <b>начало</b> списка другого некластеризованного индекса <b>той же таблицы</b>. Заполните <code>Redundant</code>: <code>IndexName</code> — лишний индекс, <code>CoveredBy</code> — тот, что его заменяет.</p>" +
        '<p>Точных копий, фильтров и <code>INCLUDE</code> в базе нет, порядок сортировки везде обычный.</p>',
      solution: "WITH Keys AS (\n    SELECT i.object_id, i.index_id, i.name,\n           STRING_AGG(CAST(ic.column_id AS varchar(10)), ',')\n               WITHIN GROUP (ORDER BY ic.key_ordinal) + ',' AS KeyList\n    FROM sys.indexes i\n    JOIN sys.index_columns ic ON ic.object_id = i.object_id\n                             AND ic.index_id = i.index_id\n    WHERE i.type_desc = 'NONCLUSTERED'\n    GROUP BY i.object_id, i.index_id, i.name\n)\nINSERT INTO Redundant (IndexName, CoveredBy)\nSELECT s.name, w.name\nFROM Keys s\nJOIN Keys w ON w.object_id = s.object_id\n           AND w.index_id <> s.index_id\n           AND w.KeyList LIKE s.KeyList + '%';",
      probe: ['SELECT * FROM Redundant;'],
      hint: 'Соберите столбцы ключа в строку через STRING_AGG, а потом сравните строки одной таблицы через LIKE. Не забудьте разделитель в конце: иначе столбец 1 окажется началом столбца 12.',
      wrong: ["WITH k AS (SELECT i.object_id, i.name, STRING_AGG(c.name, ',') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyList FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id WHERE i.type_desc = 'NONCLUSTERED' GROUP BY i.object_id, i.name) INSERT INTO Redundant SELECT s.name, w.name FROM k s JOIN k w ON w.name <> s.name AND w.KeyList LIKE s.KeyList + '%';", "WITH k AS (SELECT i.object_id, i.name, STRING_AGG(c.name, ',') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyList FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id WHERE i.type_desc = 'NONCLUSTERED' GROUP BY i.object_id, i.name) INSERT INTO Redundant SELECT s.name, w.name FROM k s JOIN k w ON w.object_id = s.object_id AND w.name <> s.name AND w.KeyList LIKE '%' + s.KeyList + '%';"],
      alsoOk: ["WITH k AS (SELECT i.object_id, i.name, STRING_AGG(c.name, ',') WITHIN GROUP (ORDER BY ic.key_ordinal) + ',' AS KeyList FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id WHERE i.type_desc = 'NONCLUSTERED' GROUP BY i.object_id, i.name) INSERT INTO Redundant SELECT s.name, w.name FROM k s JOIN k w ON w.object_id = s.object_id AND LEN(w.KeyList) > LEN(s.KeyList) AND LEFT(w.KeyList, LEN(s.KeyList)) = s.KeyList;"]
    }
  ],
  exam: [
    {
      id: 'ex-m25-1', pts: 2, title: 'Портфель кредитного специалиста', write: true,
      text: '<p>Руководители несколько раз в день открывают список кредитов своего сотрудника за последнее время:</p>' +
        '<pre class="sql">SELECT ClientID, Amount FROM Loans\nWHERE EmployeeID = 19 AND IssueDate >= \'20260101\';</pre>' +
        '<p>Создайте на <code>Loans</code> <b>один</b> индекс, с которым серверу не придётся обращаться к самой таблице и перебирать чужие кредиты. В ключе — два столбца, остальные — в <code>INCLUDE</code>. Имя любое.</p>',
      solution: 'CREATE INDEX IX_Loans_Employee_Date\nON Loans (EmployeeID, IssueDate)\nINCLUDE (ClientID, Amount);',
      probe: ["SELECT i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Loans') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;"],
      explain: '<p>Первым идёт столбец, который сравнивают на равенство, вторым — диапазон: все кредиты сотрудника лежат рядом и упорядочены по дате. В обратном порядке пришлось бы перебирать кредиты всех сотрудников за период. <code>INCLUDE</code> избавляет от похода в таблицу.</p>',
      wrong: ['CREATE INDEX IX ON Loans (IssueDate, EmployeeID) INCLUDE (ClientID, Amount);', 'CREATE INDEX IX ON Loans (EmployeeID, IssueDate);', 'CREATE INDEX IX ON Loans (EmployeeID) INCLUDE (IssueDate, ClientID, Amount);'],
      alsoOk: ['CREATE NONCLUSTERED INDEX IX ON dbo.Loans (EmployeeID ASC, IssueDate ASC) INCLUDE (Amount, ClientID);']
    },
    {
      id: 'ex-m25-2', pts: 2, title: 'Условия, которые мешают индексу',
      text: '<p>Запрос возвращает верный ответ, но столбцы в <code>WHERE</code> спрятаны в функции и вычисления. Перепишите его так, чтобы <code>IssueDate</code>, <code>Amount</code> и <code>Status</code> стояли в условиях одни. Результат — тот же.</p>',
      starter: "SELECT LoanID, IssueDate, Amount\nFROM Loans\nWHERE DATEPART(year, IssueDate) = 2025\n  AND Amount - 300000 > 0\n  AND SUBSTRING(Status, 1, 4) = N'Акти';",
      solution: "SELECT LoanID, IssueDate, Amount\nFROM Loans\nWHERE IssueDate >= '20250101'\n  AND IssueDate < '20260101'\n  AND Amount > 300000\n  AND Status LIKE N'Акти%';",
      check: {
        names: true,
        forbid: [
          ['\\b(YEAR|MONTH|DATEPART|DATENAME|FORMAT|CONVERT|CAST|DATEDIFF|DATETRUNC|LEFT|SUBSTRING|CHARINDEX)\\s*\\(', 'Одно из условий всё ещё прячет столбец в функцию.'],
          ['Amount\\s*[*/+-]|[*/+-]\\s*Amount', 'Перенесите вычисление: Amount должен стоять один.']
        ]
      },
      explain: '<p>Индекс хранит сами значения, а не результат функции от них. Поэтому год задают двумя границами, вычисление переносят на другую сторону, а начало строки ищут через <code>LIKE</code> с процентом в конце.</p>',
      wrong: ["SELECT LoanID, IssueDate, Amount FROM Loans WHERE IssueDate >= '20250101' AND IssueDate <= '20251001' AND Amount > 300000 AND Status LIKE N'Акти%';", "SELECT LoanID, IssueDate, Amount FROM Loans WHERE IssueDate >= '20250101' AND IssueDate < '20260101' AND Amount > 30000 AND Status LIKE N'Акти%';"],
      alsoOk: ["SELECT LoanID, IssueDate, Amount FROM Loans WHERE IssueDate BETWEEN '20250101' AND '20251231' AND Amount > 300000 AND Status = N'Активен';"]
    },
    {
      id: 'ex-m25-3', pts: 2, title: 'Один открытый депозит', write: true,
      text: '<p>Новое правило банка: у клиента может быть только <b>один открытый депозит в каждой валюте</b>. Закрытые депозиты и счета других типов правило не касается.</p>' +
        '<p>Поручите его базе: создайте на <code>Accounts</code> уникальный индекс по <code>ClientID</code>, <code>Currency</code>, в который попадают только открытые (<code>CloseDate IS NULL</code>) счета типа <b>Депозит</b>. Имя любое.</p>',
      solution: "CREATE UNIQUE INDEX UX_Accounts_OpenDeposit\nON Accounts (ClientID, Currency)\nWHERE AccountType = N'Депозит' AND CloseDate IS NULL;",
      probe: [
        {
          sql: "INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance) VALUES (1401, '1280000000001401', 1, 'KGS', N'Депозит', '20261102', 0);",
          msg: 'Первый депозит клиента должен открываться'
        },
        {
          sql: "INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance) VALUES (1402, '1280000000001402', 1, 'KGS', N'Депозит', '20261102', 0);",
          msg: 'Второй открытый депозит в той же валюте должен отклоняться'
        },
        {
          sql: "INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance) VALUES (1403, '1280000000001403', 1, 'USD', N'Депозит', '20261102', 0), (1404, '1280000000001404', 1, 'KGS', N'Текущий', '20261102', 0), (1405, '1280000000001405', 1, 'KGS', N'Текущий', '20261102', 0);",
          msg: 'Другая валюта и другие типы счетов должны проходить'
        },
        {
          sql: "INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, CloseDate, Balance) VALUES (1406, '1280000000001406', 1, 'KGS', N'Депозит', '20250101', '20260101', 0);",
          msg: 'Закрытый депозит правилу не мешает'
        },
        'SELECT COUNT(*) AS Cnt FROM Accounts WHERE ClientID = 1;'
      ],
      explain: '<p>Обычное ограничение <code>UNIQUE</code> запретило бы вторую карту в сомах. Фильтрованный уникальный индекс проверяет только те строки, которые в него попали, — открытые депозиты.</p>',
      wrong: ["CREATE UNIQUE INDEX UX ON Accounts (ClientID, Currency) WHERE AccountType = N'Депозит';", "CREATE UNIQUE INDEX UX ON Accounts (ClientID) WHERE AccountType = N'Депозит' AND CloseDate IS NULL;", "CREATE INDEX IX ON Accounts (ClientID, Currency) WHERE AccountType = N'Депозит' AND CloseDate IS NULL;"],
      alsoOk: ["CREATE UNIQUE INDEX UX ON Accounts (Currency, ClientID) WHERE CloseDate IS NULL AND AccountType = N'Депозит';"]
    }
  ]
});
