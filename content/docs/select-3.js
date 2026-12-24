/* Справочник, раздел «Запросы SELECT», часть 3: сводные таблицы, окна, подсказки, запись запроса.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js select */
DOCS.add([
  {
    id: 'values', cat: 'select', order: 29, title: 'VALUES', aka: ['таблица из значений', 'свой список', 'конструктор таблицы', 'строки вручную'],
    short: 'Делает маленькую таблицу прямо в запросе',
    syntax: `FROM (VALUES
        (значение, значение),
        (значение, значение)
     ) AS t (столбец1, столбец2)`,
    params: [
      ['t (столбцы)', 'имя таблицы и имена столбцов. Обязательны'],
      ['значение', 'константа, выражение, даже подзапрос']
    ],
    body: '<p>Удобен, когда списка нет в базе: план по месяцам, расшифровка кодов, границы групп. Внутри <code>CROSS APPLY</code> превращает столбцы в строки. В <code>INSERT … VALUES</code> за раз можно передать до 1000 строк, а у <code>FROM (VALUES …)</code> такого предела нет.</p>',
    examples: [
      { h: 'Группы по сумме', sql: `SELECT g.Title, COUNT(l.LoanID) AS Loans, SUM(l.Amount) AS Total
FROM (VALUES (N'до 100 тысяч', 0, 100000),
             (N'100–500 тысяч', 100000, 500000),
             (N'больше 500 тысяч', 500000, 1000000000)) g(Title, MinSum, MaxSum)
LEFT JOIN Loans l ON l.Amount >= g.MinSum AND l.Amount < g.MaxSum
GROUP BY g.Title, g.MinSum
ORDER BY g.MinSum;` },
      { h: 'Наибольшее из нескольких столбцов', sql: `SELECT l.LoanID, l.IssueDate, l.CloseDate,
    (SELECT MAX(v.D) FROM (VALUES (l.IssueDate), (l.CloseDate)) v(D)) AS LastDate
FROM Loans l
WHERE l.LoanID BETWEEN 7001 AND 7004;`, note: 'В SQL Server 2022 для этого есть GREATEST.' }
    ],
    tips: ['Тип столбца выбирается по всем строкам сразу. Одно число среди текстов — и сервер попробует превратить тексты в числа (ошибка 245).'],
    see: ['cross-join', 'apply', 'unpivot', 'greatest-least'], lesson: 'm15l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/table-value-constructor-transact-sql'
  },
  {
    id: 'pivot', cat: 'select', order: 30, title: 'PIVOT', aka: ['сводная таблица', 'строки в столбцы', 'развернуть', 'кросс-таблица', 'повернуть'],
    short: 'Превращает значения строк в столбцы: месяцы, валюты, статусы — в шапку таблицы',
    syntax: `SELECT столбцы_строк, [значение1], [значение2]
FROM (SELECT столбцы_строк, шапка, число FROM …) AS s
PIVOT (SUM(число) FOR шапка IN ([значение1], [значение2])) AS p`,
    params: [
      ['(SELECT …) AS s', 'только нужные столбцы: строки, шапка, число. По всем лишним столбцам <code>PIVOT</code> тоже сгруппирует'],
      ['SUM(число)', 'один агрегат: <code>SUM</code>, <code>COUNT</code>, <code>MAX</code>… <code>COUNT(*)</code> здесь нельзя'],
      ['IN ([…])', 'список будущих столбцов. Пишется вручную, в квадратных скобках']
    ],
    body: '<p>Список столбцов сервер сам не подставит: он должен знать шапку заранее. Когда значения меняются, текст запроса собирают динамически. То же самое можно сделать через <code>SUM(CASE WHEN … END)</code>, и часто это гибче: разные агрегаты, условия, итог в последнем столбце.</p>',
    examples: [
      { h: 'Счета по типам и валютам', sql: `SELECT AccountType, [KGS], [USD], [EUR], [RUB]
FROM (SELECT AccountType, Currency, AccountID FROM Accounts) s
PIVOT (COUNT(AccountID) FOR Currency IN ([KGS], [USD], [EUR], [RUB])) p
ORDER BY AccountType;` },
      { h: 'То же через CASE', sql: `SELECT AccountType,
    SUM(CASE WHEN Currency = 'KGS' THEN 1 ELSE 0 END) AS KGS,
    SUM(CASE WHEN Currency = 'USD' THEN 1 ELSE 0 END) AS USD,
    SUM(CASE WHEN Currency NOT IN ('KGS', 'USD') THEN 1 ELSE 0 END) AS Other,
    COUNT(*) AS Total
FROM Accounts
GROUP BY AccountType
ORDER BY AccountType;` }
    ],
    tips: ['Строк получилось слишком много — в подзапросе остался лишний столбец, например номер операции.', 'Пустые клетки равны <code>NULL</code> (у <code>COUNT</code> — 0). Замените через <code>ISNULL([KGS], 0)</code>.'],
    see: ['unpivot', 'case', 'group-by', 'quotename'], lesson: 'm15l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/from-using-pivot-and-unpivot'
  },
  {
    id: 'unpivot', cat: 'select', order: 31, title: 'UNPIVOT', aka: ['столбцы в строки', 'развернуть обратно', 'из широкой таблицы в длинную'],
    short: 'Превращает столбцы в строки — широкую таблицу из Excel в нормальный список',
    syntax: `SELECT ключ, имя_столбца, значение
FROM таблица
UNPIVOT (значение FOR имя_столбца IN (столбец1, столбец2)) AS u

-- то же через APPLY, гибче
FROM таблица t
CROSS APPLY (VALUES ('столбец1', t.столбец1), ('столбец2', t.столбец2)) AS u (имя, значение)`,
    params: [
      ['NULL', '<code>UNPIVOT</code> молча выбрасывает пустые значения. <code>CROSS APPLY (VALUES …)</code> их оставит'],
      ['Типы', 'все перечисленные столбцы должны быть одного типа и длины']
    ],
    examples: [
      { h: 'Ставки продукта: две колонки в две строки', sql: `SELECT ProductName, RateKind, Rate
FROM LoanProducts
UNPIVOT (Rate FOR RateKind IN (MinRate, MaxRate)) u
ORDER BY ProductName, Rate;` },
      { h: 'Через CROSS APPLY', sql: `SELECT c.ClientID, v.Kind, v.Contact
FROM Clients c
CROSS APPLY (VALUES (N'телефон', c.Phone), (N'почта', c.Email)) v(Kind, Contact)
WHERE c.ClientID IN (3, 4)
ORDER BY c.ClientID, v.Kind;`, note: 'Пустая почта осталась в результате. UNPIVOT её бы потерял.' }
    ],
    tips: ['Когда месяцы лежат в столбцах Jan, Feb, Mar…, разверните их один раз и дальше считайте обычным <code>GROUP BY</code>.'],
    see: ['pivot', 'apply', 'values'], lesson: 'm15l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/from-using-pivot-and-unpivot'
  },
  {
    id: 'over', cat: 'select', order: 32, title: 'OVER', aka: ['оконная функция', 'окно', 'PARTITION BY', 'итог рядом со строкой', 'нарастающий итог', 'доля от итога'],
    short: 'Считает итог по группе строк, но сами строки не сворачивает',
    syntax: `функция(…) OVER (
    [PARTITION BY столбцы]     -- на какие группы разбить
    [ORDER BY столбцы]         -- в каком порядке идти внутри группы
    [ROWS | RANGE рамка]       -- какие строки брать вокруг текущей
)`,
    params: [
      ['PARTITION BY', 'группы. Без него окно — весь результат запроса'],
      ['ORDER BY', 'порядок внутри группы. С ним <code>SUM</code> становится нарастающим итогом'],
      ['рамка', 'часть группы: «три предыдущие строки и текущая»'],
      ['Какие функции', 'агрегаты (<code>SUM</code>, <code>COUNT</code>, <code>AVG</code>…), номера (<code>ROW_NUMBER</code>, <code>RANK</code>), соседи (<code>LAG</code>, <code>LEAD</code>), края (<code>FIRST_VALUE</code>, <code>LAST_VALUE</code>)']
    ],
    body: '<p>Окна считаются на шаге <code>SELECT</code>, после <code>WHERE</code> и <code>GROUP BY</code>. Поэтому их можно писать только в <code>SELECT</code> и <code>ORDER BY</code>. Отбор по результату делают снаружи, через CTE (иначе ошибка 4108).</p>',
    examples: [
      { h: 'Доля в филиале', sql: `SELECT BranchID, FullName, Salary,
    SUM(Salary) OVER (PARTITION BY BranchID) AS BranchTotal,
    CAST(Salary * 100 / SUM(Salary) OVER (PARTITION BY BranchID) AS decimal(5, 1)) AS Pct
FROM Employees
WHERE BranchID IN (2, 3)
ORDER BY BranchID, Salary DESC;` },
      { h: 'Нарастающий итог', sql: `SELECT TransactionID, TransDate, Amount,
    SUM(Amount) OVER (ORDER BY TransDate, TransactionID ROWS UNBOUNDED PRECEDING) AS Running
FROM Transactions
WHERE AccountID = 1002 AND TransDate >= '20260801'
ORDER BY TransDate, TransactionID;` },
      { h: 'Окно поверх группировки', sql: `SELECT City, COUNT(*) AS Clients,
    CAST(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER () AS decimal(5, 1)) AS Pct
FROM Clients
GROUP BY City
ORDER BY Clients DESC;`, note: 'Сначала GROUP BY посчитал города, потом окно сложило их счётчики.' }
    ],
    tips: ['Есть <code>ORDER BY</code>, но нет рамки — действует <code>RANGE UNBOUNDED PRECEDING</code>. Для нарастающего итога пишите <code>ROWS</code> явно: быстрее и без сюрпризов на одинаковых датах.', '<code>COUNT(DISTINCT x) OVER (…)</code> не разрешён (ошибка 10759). Обход — <code>DENSE_RANK</code> и максимум от него.'],
    see: ['window-frame', 'window', 'row-number', 'lag-lead', 'sum', 'group-by'], lesson: 'm13l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-over-clause-transact-sql'
  },
  {
    id: 'window-frame', cat: 'select', order: 33, title: 'ROWS, RANGE — рамка окна', aka: ['рамка', 'скользящее среднее', 'PRECEDING', 'FOLLOWING', 'CURRENT ROW', 'UNBOUNDED', 'последние 7 строк'],
    short: 'Какие строки вокруг текущей участвуют в оконном расчёте',
    syntax: `ORDER BY … ROWS BETWEEN начало AND конец
ORDER BY … ROWS начало          -- до текущей строки

-- начало и конец:
UNBOUNDED PRECEDING   n PRECEDING   CURRENT ROW   n FOLLOWING   UNBOUNDED FOLLOWING`,
    params: [
      ['ROWS', 'считает строки: «две предыдущие»'],
      ['RANGE', 'берёт все строки с тем же значением сортировки, что и у текущей. Числа <code>n</code> с ним нельзя, только <code>UNBOUNDED</code> и <code>CURRENT ROW</code>'],
      ['UNBOUNDED PRECEDING', 'от начала группы'],
      ['CURRENT ROW', 'текущая строка']
    ],
    body: `<p>Если рамку не написать, но <code>ORDER BY</code> есть, действует <code>RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW</code>. Отсюда две неожиданности:</p>
<ul><li>при одинаковых датах нарастающий итог прыгает сразу на несколько строк;</li><li><code>LAST_VALUE</code> возвращает текущую строку, а не последнюю.</li></ul>`,
    examples: [
      { h: 'ROWS и RANGE при одинаковых значениях', sql: `SELECT v.D, v.Amount,
    SUM(v.Amount) OVER (ORDER BY v.D ROWS UNBOUNDED PRECEDING) AS ByRows,
    SUM(v.Amount) OVER (ORDER BY v.D RANGE UNBOUNDED PRECEDING) AS ByRange
FROM (VALUES (1, 10), (2, 20), (2, 30), (3, 40)) v(D, Amount)
ORDER BY v.D, v.Amount;`, note: 'Две строки со значением 2 в RANGE получили один и тот же итог.' },
      { h: 'Скользящее среднее курса за 3 дня', sql: `SELECT RateDate, Rate,
    CAST(AVG(Rate) OVER (ORDER BY RateDate ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS decimal(10, 4)) AS Avg3
FROM CurrencyRates
WHERE Currency = 'USD' AND RateDate >= '20261020'
ORDER BY RateDate;` }
    ],
    tips: ['<code>ROWS 6 PRECEDING</code> — это 7 строк, а не 7 дней. Если каких-то дней в данных нет, сначала дополните ряд дат.', '<code>ROWS</code> обычно быстрее <code>RANGE</code>: сервер держит счётчик в памяти.'],
    see: ['over', 'window', 'first-last-value', 'sum'], lesson: 'm13l4', since: '2012',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-over-clause-transact-sql'
  },
  {
    id: 'window', cat: 'select', order: 34, title: 'WINDOW', aka: ['именованное окно', 'не повторять OVER'],
    short: 'Даёт окну имя, чтобы не писать одно и то же OVER несколько раз',
    syntax: `SELECT …, SUM(x) OVER w, AVG(x) OVER (w ROWS 2 PRECEDING)
FROM …
[HAVING …]
WINDOW w AS (PARTITION BY … ORDER BY …)
[ORDER BY …];`,
    body: '<p>Стоит после <code>HAVING</code>, перед <code>ORDER BY</code>. Имя можно дополнить в скобках: взять <code>w</code> и добавить свою рамку. Нужен уровень совместимости базы 160.</p>',
    examples: [
      { h: 'Одно окно — три расчёта', sql: `SELECT FullName, Salary,
    RANK() OVER w AS Place,
    LAG(FullName) OVER w AS HigherThanMe,
    SUM(Salary) OVER (w ROWS UNBOUNDED PRECEDING) AS Running
FROM Employees
WHERE BranchID = 4
WINDOW w AS (ORDER BY Salary DESC, EmployeeID)
ORDER BY Salary DESC;` },
      { h: 'Общее окно с разным порядком', sql: `SELECT BranchID, FullName, Salary,
    ROW_NUMBER() OVER (b ORDER BY Salary DESC) AS BySalary,
    ROW_NUMBER() OVER (b ORDER BY HireDate) AS BySeniority
FROM Employees
WHERE BranchID IN (3, 4)
WINDOW b AS (PARTITION BY BranchID)
ORDER BY BranchID, BySalary;` }
    ],
    tips: ['До SQL Server 2022 такого нет — повторяйте <code>OVER (…)</code> целиком.'],
    see: ['over', 'window-frame'], lesson: 'm13l4', since: '2022',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-window-transact-sql'
  },
  {
    id: 'option', cat: 'select', order: 40, title: 'OPTION в конце запроса', aka: ['хинты', 'hints', 'предел рекурсии', 'MAXRECURSION', 'RECOMPILE'],
    short: 'Куда пишут указания серверу и две самые нужные: MAXRECURSION и RECOMPILE',
    syntax: 'SELECT …\nFROM …\n[ORDER BY …]\nOPTION (подсказка [, подсказка …]);',
    params: [
      ['MAXRECURSION n', 'предел шагов рекурсивного CTE. По умолчанию 100, 0 — без предела'],
      ['RECOMPILE', 'собрать план заново под сегодняшние значения параметров'],
      ['MAXDOP, OPTIMIZE FOR, USE HINT…', 'влияют только на скорость. Разобраны в статье «Подсказки оптимизатору»']
    ],
    body: '<p>Пишется один раз, в самом конце команды. На результат подсказки не влияют, только на скорость и расход памяти. Исключение — <code>MAXRECURSION</code>: он решает, закончится ли запрос ошибкой 530.</p>',
    examples: [
        { h: 'Календарь на год через рекурсию',
          sql: `WITH d AS (
    SELECT CAST('20260101' AS date) AS D
    UNION ALL
    SELECT DATEADD(day, 1, D) FROM d WHERE D < '20261231'
)
SELECT COUNT(*) AS DayCount FROM d
OPTION (MAXRECURSION 366);`,
          note: 'Без подсказки запрос остановился бы на сотом шаге с ошибкой 530.' },
      { h: 'Необязательный параметр', sql: `DECLARE @city nvarchar(50) = N'Ош';
SELECT ClientID, LastName
FROM Clients
WHERE (@city IS NULL OR City = @city) AND ClientType = N'ИП'
ORDER BY LastName
OPTION (RECOMPILE);`, note: 'С RECOMPILE сервер видит, что город задан, и строит план именно под него.' }
    ],
    tips: ['Подсказка — последнее средство. Сначала индексы, статистика и сам запрос: через год данные изменятся, а подсказка останется.', '<code>OPTION (RECOMPILE)</code> стоит времени на сборку плана. Для запроса, который бежит тысячу раз в минуту, это дорого.'],
    see: ['query-hints', 'option-recompile', 'recursive-cte', 'err-530'], lesson: 'm14l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/hints-transact-sql-query'
  },
  {
    id: 'contains', cat: 'select', order: 42, title: 'CONTAINS, FREETEXT', aka: ['полнотекстовый поиск', 'поиск слов', 'full-text', 'CONTAINSTABLE', 'морфология'],
    short: 'Ищут слова и словоформы в больших текстах по полнотекстовому индексу',
    syntax: `WHERE CONTAINS(столбец | (столбцы) | *, 'условие поиска')
WHERE FREETEXT(столбец | (столбцы) | *, 'текст')

FROM CONTAINSTABLE(таблица, столбец, 'условие поиска')    -- с оценкой RANK`,
    params: [
      ['"слово*"', 'слова с таким началом. Кавычки обязательны'],
      ['FORMSOF(INFLECTIONAL, слово)', 'все формы слова: платёж, платежа, платежи'],
      ['слово1 AND | OR | AND NOT слово2', 'несколько условий'],
      ['NEAR((а, б), 5)', 'слова рядом друг с другом'],
      ['FREETEXT', 'ищет по смыслу фразы: сам разбивает её на слова и берёт все формы']
    ],
    body: '<p>Быстрее, чем <code>LIKE \'%слово%\'</code>, но работает только со столбцом, на котором создан полнотекстовый индекс. Без него — ошибка 7601. Компонент полнотекстового поиска ставится вместе с сервером отдельной галочкой.</p>',
    examples: [
      { h: 'Операции с упоминанием аренды', noRun: true, sql: `SELECT TransactionID, Description
FROM Transactions
WHERE CONTAINS(Description, N'FORMSOF(INFLECTIONAL, "аренда")');` },
      { h: 'С сортировкой по близости к запросу', noRun: true, sql: `SELECT TOP (10) t.TransactionID, t.Description, k.[RANK]
FROM CONTAINSTABLE(Transactions, Description, N'"возврат*" AND долг') k
JOIN Transactions t ON t.TransactionID = k.[KEY]
ORDER BY k.[RANK] DESC;` }
    ],
    tips: ['Очень частые слова («и», «на») из индекса исключены: это стоп-слова.', 'Индекс обновляется не мгновенно: только что добавленная строка может найтись через несколько секунд.'],
    see: ['like', 'patindex'], lesson: 'm27l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/contains-transact-sql'
  },
  {
    id: 'alias', cat: 'select', order: 43, title: 'AS — псевдоним', aka: ['псевдоним', 'переименовать столбец', 'название столбца', 'имя столбца по-русски'],
    short: 'Своё имя для столбца результата или для таблицы внутри запроса',
    syntax: 'SELECT выражение [AS] имя\nFROM таблица [AS] имя',
    params: [
      ['столбец', 'имя видно в результате и в <code>ORDER BY</code>. В <code>WHERE</code>, <code>GROUP BY</code> и <code>HAVING</code> — нет'],
      ['таблица', 'имя видно во всём запросе. Прежнее имя таблицы после этого не работает'],
      ['[Имя с пробелом]', 'пробелы и русские слова берут в квадратные скобки. Русские буквы без пробелов можно и без скобок']
    ],
    examples: [
      { h: 'Столбцы и таблицы', sql: `SELECT TOP (3) c.LastName AS [Фамилия клиента], a.Balance AS Остаток
FROM Clients AS c
JOIN Accounts AS a ON a.ClientID = c.ClientID
ORDER BY Остаток DESC;` },
      { h: 'Забытая запятая', sql: `SELECT TOP (3) LastName City
FROM Clients
ORDER BY ClientID;`, note: 'Один столбец вместо двух: City стал псевдонимом фамилии. Ошибки нет.' }
    ],
    tips: ['Слово <code>AS</code> перед именем столбца лучше писать: без него забытая запятая <code>SELECT City Phone</code> превратит второй столбец в псевдоним первого — и ошибки не будет.', 'Запись <code>имя = выражение</code> тоже работает, но только в SQL Server.'],
    see: ['select', 'select-order', 'identifiers'], lesson: 'm01l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-clause-transact-sql'
  },
  {
    id: 'identifiers', cat: 'select', order: 44, title: 'Имена и [квадратные скобки]', aka: ['идентификатор', '[имя]', 'скобки', 'имя с пробелом', 'зарезервированное слово', 'двойные кавычки', 'QUOTED_IDENTIFIER', 'полное имя', 'апостроф'],
    short: 'Как писать имена таблиц и столбцов и когда нужны скобки',
    syntax: `имя                                  -- буквы, цифры, _ @ # $
[имя с пробелом]    [Order]          -- любое имя в скобках
"имя"                                -- то же по стандарту
сервер.база.схема.объект             -- полное имя`,
    params: [
      ['Обычное имя', 'начинается с буквы, <code>_</code>, <code>@</code> или <code>#</code>, до 128 символов, без пробелов, не слово языка'],
      ['Полное имя', 'части слева можно не писать, но схему лучше указывать всегда: <code>dbo.Clients</code>'],
      ['@имя', 'переменная'],
      ['#имя, ##имя', 'временная таблица: своя и общая для всех. Имя <code>#таблицы</code> — до 116 символов'],
      ['[имя]', 'скобки нужны для пробелов, дефисов, слов языка (<code>Order</code>, <code>User</code>, <code>Key</code>). Скобку <code>]</code> внутри имени удваивают'],
      ["'текст'", 'одинарные кавычки — это строка, а не имя. Апостроф внутри удваивают: <code>\'О\'\'Нил\'</code>']
    ],
    body: '<p>Различает ли сервер большие и маленькие буквы в именах, зависит от сортировки базы. Обычно не различает.</p><p>Буквы могут быть русскими, но переключать раскладку в каждом запросе утомительно.</p>',
    examples: [
      { h: 'Имена, которым нужны скобки', write: true, sql: `CREATE TABLE [Order Items] ([Key] int NOT NULL, [Цена, сом] decimal(10, 2) NOT NULL);
INSERT INTO [Order Items] ([Key], [Цена, сом]) VALUES (1, 150.50);
SELECT [Key], [Цена, сом] FROM [Order Items];` },
      { h: 'Апостроф и кавычки', sql: `SELECT 'О''Нил' AS Txt, N'ОсОО «Ак-Жол»' AS Firm;` },
        { h: 'Таблица из другой базы', sql: `SELECT TOP (3) ProductName, Price FROM Shop.dbo.Products ORDER BY Price DESC;` }
    ],
    tips: ['Для своих таблиц берите имена без пробелов и не из слов языка — скобки не понадобятся.', 'Имя собираете в строку для динамического SQL — оборачивайте его в <code>QUOTENAME</code>.'],
    see: ['alias', 'from', 'quotename', 'create-schema', 'use', 'dynamic-sql', 'err-156', 'err-105'], lesson: 'm18l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/relational-databases/databases/database-identifiers'
  },
  {
    id: 'comments', cat: 'select', order: 45, title: 'Комментарии', aka: ['закомментировать', 'пояснение в запросе', 'пояснение в коде', '--', '/* */'],
    short: 'Текст, который сервер пропускает',
    syntax: '-- до конца строки\n\n/* несколько\n   строк */',
    body: '<p>Комментарий нужен, чтобы объяснить «почему», а не «что». Ещё так временно отключают часть запроса.</p>',
    examples: [
      { h: 'Пояснение и отключённое условие', sql: `/* Отчёт для отдела рисков.
   Просроченные кредиты, самые старые сверху. */
SELECT LoanID, Amount, DaysOverdue
FROM Loans
WHERE Status = N'Просрочен'
  -- AND Amount > 100000   -- пока показываем все
ORDER BY DaysOverdue DESC;` },
        { h: 'Шапка процедуры', write: true,
          sql: `/* =====================================================
   Остаток по счёту на сегодня.
   Автор: отдел отчётности. 02.11.2026 — первая версия.
   ===================================================== */
CREATE PROCEDURE dbo.AccountBalance @AccountID int AS
SELECT Balance FROM dbo.Accounts WHERE AccountID = @AccountID;
GO
EXEC dbo.AccountBalance 1002;`,
          note: 'Комментарий перед <code>CREATE</code> в том же пакете сохраняется вместе с текстом процедуры.' }
    ],
    tips: ['В SSMS выделите строки и нажмите <kbd>Ctrl+K</kbd>, <kbd>Ctrl+C</kbd> — закомментировать; <kbd>Ctrl+K</kbd>, <kbd>Ctrl+U</kbd> — вернуть.', 'Блочные комментарии можно вкладывать друг в друга, поэтому незакрытый <code>/*</code> внутри текста даст ошибку 113.', 'Не ставьте <code>GO</code> внутри <code>/* */</code>: SSMS всё равно может принять его за конец пакета.'],
    see: ['go', 'identifiers', 'extended-properties', 'err-113'], lesson: 'm01l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/slash-star-comment-transact-sql'
  },
]);
