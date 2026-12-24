/* Справочник, раздел «Запросы SELECT», часть 2: соединения, группировка, множества, CTE.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js select */
DOCS.add([
  {
    id: 'join', cat: 'select', order: 10, title: 'JOIN — какой выбрать', aka: ['соединить таблицы', 'связать таблицы', 'склеить', 'виды соединений', 'ON'],
    short: 'Все виды соединений в одной таблице: какие строки остаются в каждом',
    syntax: `FROM A
[INNER] JOIN B ON A.ключ = B.ключ
LEFT  [OUTER] JOIN B ON …
RIGHT [OUTER] JOIN B ON …
FULL  [OUTER] JOIN B ON …
CROSS JOIN B
CROSS APPLY (подзапрос, который видит строку A)
OUTER APPLY (подзапрос, который видит строку A)`,
    params: [
      ['INNER JOIN', 'только пары, у которых условие верно'],
      ['LEFT JOIN', 'все строки левой таблицы. Нет пары справа — там <code>NULL</code>'],
      ['RIGHT JOIN', 'все строки правой таблицы. То же самое, что <code>LEFT</code> с переставленными таблицами'],
      ['FULL JOIN', 'все строки обеих таблиц'],
      ['CROSS JOIN', 'каждая строка с каждой, без условия'],
      ['CROSS / OUTER APPLY', 'подзапрос для каждой строки слева, например «три последние операции каждого счёта»']
    ],
    body: `<p>Соединение не склеивает таблицы «рядом», а подбирает пары строк по условию <code>ON</code>. Если одной строке слева подходят три справа, она появится три раза. Отсюда главная ошибка в отчётах: сумма остатков, посчитанная после <code>JOIN</code> с операциями, завышена во столько раз, сколько операций было.</p>
<p>Условие <code>ON</code> может быть любым: по двум столбцам, с диапазоном дат, со знаком «больше».</p>`,
    examples: [
      { h: 'Три таблицы', sql: `SELECT TOP (5) l.LoanID, c.LastName, p.ProductName, l.Amount
FROM Loans l
JOIN Clients c ON c.ClientID = l.ClientID
JOIN LoanProducts p ON p.ProductID = l.ProductID
ORDER BY l.Amount DESC;` },
      { h: 'Как размножаются строки', sql: `SELECT
    (SELECT SUM(Balance) FROM Accounts WHERE Currency = 'KGS') AS RealTotal,
    (SELECT SUM(a.Balance) FROM Accounts a
     JOIN Transactions t ON t.AccountID = a.AccountID
     WHERE a.Currency = 'KGS') AS AfterJoin;`, note: 'Остаток счёта прибавился столько раз, сколько у счёта операций.' }
    ],
    tips: ['Перед <code>SUM</code> после <code>JOIN</code> проверьте: число строк не выросло? Если выросло — сначала сверните вторую таблицу в подзапросе, потом соединяйте.', 'Столбцы с одинаковыми именами подписывайте псевдонимом таблицы: <code>c.ClientID</code>. Иначе будет ошибка 209.', 'Порядок таблиц во внутренних соединениях на результат не влияет. Сервер сам решает, с какой начать.'],
    see: ['inner-join', 'left-join', 'full-join', 'cross-join', 'self-join', 'apply'], lesson: 'm09l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/relational-databases/performance/joins'
  },
  {
    id: 'inner-join', cat: 'select', order: 11, title: 'INNER JOIN', aka: ['внутреннее соединение', 'только совпадения', 'JOIN'],
    short: 'Соединяет строки двух таблиц и оставляет только те, у которых нашлась пара',
    syntax: 'FROM таблица1 a\n[INNER] JOIN таблица2 b ON a.ключ = b.ключ [AND ещё условие]',
    params: [
      ['INNER', 'можно не писать: просто <code>JOIN</code> — это <code>INNER JOIN</code>'],
      ['ON', 'условие пары. Обязательно'],
      ['NULL в ключе', 'не соединяется ни с чем, даже с другим <code>NULL</code>']
    ],
    examples: [
      { h: 'Счёт и его владелец', sql: `SELECT TOP (5) a.AccountNumber, a.Balance, c.LastName, c.City
FROM Accounts a
JOIN Clients c ON c.ClientID = a.ClientID
WHERE a.Currency = 'USD'
ORDER BY a.Balance DESC;` },
      { h: 'Условие по двум столбцам', sql: `SELECT TOP (5) a.AccountID, a.Balance, r.Rate, a.Balance * r.Rate AS BalanceKGS
FROM Accounts a
JOIN CurrencyRates r ON r.Currency = a.Currency AND r.RateDate = '20260601'
ORDER BY BalanceKGS DESC;`, note: 'Без условия на дату каждый счёт соединился бы с курсом каждого дня.' }
    ],
    tips: ['Если после соединения строк стало меньше, чем было, — у части нет пары. Нужны все — берите <code>LEFT JOIN</code>.', 'Отбор строк для внутреннего соединения можно писать и в <code>ON</code>, и в <code>WHERE</code>: результат одинаков. Для порядка связь держите в <code>ON</code>, отбор — в <code>WHERE</code>.'],
    see: ['join', 'left-join', 'where', 'err-209', 'err-4104'], lesson: 'm09l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/from-transact-sql'
  },
  {
    id: 'left-join', cat: 'select', order: 12, title: 'LEFT JOIN, RIGHT JOIN', aka: ['левое соединение', 'правое соединение', 'внешнее соединение', 'LEFT OUTER JOIN', 'все строки даже без пары'],
    short: 'Оставляет все строки одной таблицы; где пары нет, подставляет NULL',
    syntax: 'FROM главная a\nLEFT [OUTER] JOIN дополнительная b ON a.ключ = b.ключ [AND условие на b]',
    params: [
      ['LEFT', 'целиком сохраняется таблица, написанная до <code>JOIN</code>'],
      ['RIGHT', 'целиком сохраняется таблица, написанная после <code>JOIN</code>'],
      ['OUTER', 'необязательное слово, ничего не меняет']
    ],
    body: `<div class="warn"><b>Условие на правую таблицу — в ON</b><code>LEFT JOIN Loans l ON … WHERE l.Status = N'Активен'</code> превращается в обычный <code>JOIN</code>: у строк без пары <code>Status</code> равен <code>NULL</code>, и <code>WHERE</code> их выбросит.</div>`,
    examples: [
      { h: 'Сколько активных кредитов у каждого сотрудника', sql: `SELECT e.FullName, COUNT(l.LoanID) AS ActiveLoans
FROM Employees e
LEFT JOIN Loans l ON l.EmployeeID = e.EmployeeID AND l.Status = N'Активен'
WHERE e.Position = N'Кредитный специалист'
GROUP BY e.FullName
ORDER BY ActiveLoans DESC;`, note: 'Считаем l.LoanID, а не звёздочку: у специалиста без кредитов получится 0, а не 1.' },
      { h: 'Чего нет: продукты без новых кредитов', sql: `SELECT p.ProductName
FROM LoanProducts p
LEFT JOIN Loans l ON l.ProductID = p.ProductID AND l.IssueDate >= '20260901'
WHERE l.LoanID IS NULL
ORDER BY p.ProductName;`, note: 'Единственный случай, когда условие на правую таблицу в WHERE уместно.' }
    ],
    tips: ['<code>RIGHT JOIN</code> почти не пишут: проще поменять таблицы местами и читать запрос слева направо.', 'После <code>LEFT JOIN</code> следующий обычный <code>JOIN</code> к правой таблице снова уберёт строки без пары.'],
    see: ['join', 'inner-join', 'exists', 'isnull', 'full-join'], lesson: 'm09l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/relational-databases/performance/joins'
  },
  {
    id: 'full-join', cat: 'select', order: 13, title: 'FULL JOIN', aka: ['полное внешнее соединение', 'FULL OUTER JOIN', 'сверка двух таблиц'],
    short: 'Оставляет все строки обеих таблиц: и с парой, и без',
    syntax: 'FROM A\nFULL [OUTER] JOIN B ON A.ключ = B.ключ',
    body: '<p>Там, где пары нет, столбцы другой стороны равны <code>NULL</code>. Ключ удобно брать через <code>COALESCE(A.ключ, B.ключ)</code>. Лучшее применение — сверка: что есть только у нас, что только у них, где суммы разошлись.</p>',
    examples: [
      { h: 'Сверка двух списков', sql: `WITH ours AS (SELECT * FROM (VALUES (1, 100), (2, 250), (3, 70)) v(ID, Amount)),
     bank AS (SELECT * FROM (VALUES (2, 250), (3, 75), (4, 10)) v(ID, Amount))
SELECT COALESCE(o.ID, b.ID) AS ID, o.Amount AS OurAmount, b.Amount AS BankAmount,
    CASE WHEN b.ID IS NULL THEN N'нет в банке'
         WHEN o.ID IS NULL THEN N'нет у нас'
         WHEN o.Amount <> b.Amount THEN N'сумма отличается'
         ELSE N'совпало' END AS Result
FROM ours o
FULL JOIN bank b ON b.ID = o.ID
ORDER BY ID;` },
      { h: 'Выдача и погашение кредитов по годам', sql: `WITH g AS (SELECT YEAR(IssueDate) AS Y, COUNT(*) AS Issued FROM Loans GROUP BY YEAR(IssueDate)),
     c AS (SELECT YEAR(CloseDate) AS Y, COUNT(*) AS Closed FROM Loans
           WHERE CloseDate IS NOT NULL GROUP BY YEAR(CloseDate))
SELECT COALESCE(g.Y, c.Y) AS LoanYear, ISNULL(g.Issued, 0) AS Issued, ISNULL(c.Closed, 0) AS Closed
FROM g
FULL JOIN c ON c.Y = g.Y
ORDER BY LoanYear;`, note: 'Год попадёт в отчёт, даже если в нём только выдавали или только погашали.' }
    ],
    tips: ['Условие в <code>WHERE</code> на любую из сторон превращает <code>FULL</code> в <code>LEFT</code> или <code>RIGHT</code>. Отбирайте строки заранее, в CTE.'],
    see: ['join', 'left-join', 'coalesce', 'intersect-except'], lesson: 'm09l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/relational-databases/performance/joins'
  },
  {
    id: 'cross-join', cat: 'select', order: 14, title: 'CROSS JOIN', aka: ['декартово произведение', 'все сочетания', 'каждый с каждым'],
    short: 'Соединяет каждую строку с каждой, без условия',
    syntax: 'FROM A\nCROSS JOIN B',
    body: '<p>Строк получится столько, сколько выйдет при умножении: 8 филиалов × 4 валюты = 32. Нужен, чтобы построить полную сетку «филиал × месяц» и увидеть пустые клетки или подставить один итог ко всем строкам.</p>',
    examples: [
      { h: 'Полная сетка для отчёта', sql: `SELECT b.BranchName, k.Currency, COUNT(a.AccountID) AS Accounts
FROM Branches b
CROSS JOIN (SELECT DISTINCT Currency FROM Accounts) k
LEFT JOIN Clients c ON c.BranchID = b.BranchID
LEFT JOIN Accounts a ON a.ClientID = c.ClientID AND a.Currency = k.Currency
WHERE b.BranchID IN (6, 7)
GROUP BY b.BranchName, k.Currency
ORDER BY b.BranchName, k.Currency;`, note: 'Валюта без счетов тоже видна — с нулём.' },
      { h: 'Доля от общего итога', sql: `SELECT a.Currency, COUNT(*) AS Cnt, COUNT(*) * 100.0 / MAX(t.Total) AS Pct
FROM Accounts a
CROSS JOIN (SELECT COUNT(*) AS Total FROM Accounts) t
GROUP BY a.Currency
ORDER BY Pct DESC;` }
    ],
    tips: ['Две таблицы по сто тысяч строк дадут десять миллиардов. Проверяйте размеры до запуска.', 'Случайный <code>CROSS JOIN</code> появляется, когда таблицы перечислили через запятую и забыли условие.'],
    see: ['join', 'values', 'generate-series', 'apply'], lesson: 'm09l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/from-transact-sql'
  },
  {
    id: 'self-join', cat: 'select', order: 15, title: 'Таблица сама с собой', aka: ['self join', 'самосоединение', 'начальник и подчинённый', 'найти дубликаты'],
    short: 'Соединение таблицы с самой собой: сотрудник и его начальник, пары похожих строк',
    syntax: 'FROM таблица a\nJOIN таблица b ON b.ключ = a.ссылка',
    body: '<p>Отдельной команды нет: одну таблицу пишут дважды под разными псевдонимами и дальше считают их двумя разными таблицами.</p>',
    examples: [
      { h: 'Сотрудник и начальник', sql: `SELECT e.FullName, m.FullName AS Manager
FROM Employees e
LEFT JOIN Employees m ON m.EmployeeID = e.ManagerID
WHERE e.BranchID = 1
ORDER BY m.EmployeeID, e.FullName;`, note: 'LEFT нужен, чтобы не потерять председателя: у него начальника нет.' },
      { h: 'Однофамильцы и тёзки', sql: `SELECT a.ClientID, b.ClientID AS OtherID, a.LastName, a.FirstName, a.BirthDate,
    b.BirthDate AS OtherBirth
FROM Clients a
JOIN Clients b ON b.LastName = a.LastName AND b.FirstName = a.FirstName AND b.ClientID > a.ClientID
ORDER BY a.LastName, a.ClientID;`, note: 'Знак «больше» оставляет каждую пару один раз и не даёт строке соединиться с собой.' }
    ],
    tips: ['Для соседних строк по дате (прошлый месяц, предыдущая операция) проще и быстрее <code>LAG</code> и <code>LEAD</code>.', 'Вся цепочка начальников до самого верха — это рекурсивный CTE.'],
    see: ['join', 'left-join', 'recursive-cte', 'lag-lead'], lesson: 'm09l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/from-transact-sql'
  },
  {
    id: 'apply', cat: 'select', order: 16, title: 'CROSS APPLY, OUTER APPLY', aka: ['подзапрос для каждой строки', 'топ для каждой группы', 'LATERAL', 'разложить строку'],
    short: 'Выполняет подзапрос или табличную функцию для каждой строки слева',
    syntax: 'FROM A a\nCROSS APPLY (SELECT … FROM B WHERE B.ключ = a.ключ …) AS x\n\nFROM A a\nOUTER APPLY табличная_функция(a.столбец) AS x',
    params: [
      ['CROSS APPLY', 'строка слева остаётся, только если подзапрос что-то вернул'],
      ['OUTER APPLY', 'строка слева остаётся всегда, пустая правая часть — <code>NULL</code>']
    ],
    body: '<p>Отличие от <code>JOIN</code>: подзапрос справа видит столбцы левой строки, и внутри можно писать <code>TOP</code> и <code>ORDER BY</code>. Так же вызывают табличные функции: <code>STRING_SPLIT</code>, <code>OPENJSON</code>, свои.</p>',
    examples: [
      { h: 'Две последние операции каждого счёта клиента', sql: `SELECT a.AccountID, x.TransDate, x.Amount, x.TransType
FROM Accounts a
CROSS APPLY (
    SELECT TOP (2) t.TransDate, t.Amount, t.TransType
    FROM Transactions t
    WHERE t.AccountID = a.AccountID
    ORDER BY t.TransDate DESC
) x
WHERE a.ClientID = 2
ORDER BY a.AccountID, x.TransDate DESC;` },
      { h: 'Дать имя вычислению', sql: `SELECT l.LoanID, l.Amount, v.MonthRate, v.Interest
FROM Loans l
CROSS APPLY (VALUES (l.InterestRate / 100 / 12, l.Amount * l.InterestRate / 100 / 12)) v(MonthRate, Interest)
WHERE v.Interest > 60000
ORDER BY v.Interest DESC;`, note: 'Имя Interest видно в WHERE, потому что APPLY выполняется вместе с FROM.' },
      { h: 'Разрезать строку на части', sql: `SELECT c.ClientID, c.Email, s.value AS Part
FROM Clients c
CROSS APPLY STRING_SPLIT(c.Email, '@') s
WHERE c.ClientID IN (4, 5);` }
    ],
    tips: ['Чтобы «топ-N для каждой строки» был быстрым, нужен индекс по ключу и столбцу сортировки: здесь — <code>Transactions(AccountID, TransDate)</code>.', 'То же самое в PostgreSQL называется <code>LATERAL</code>.'],
    see: ['join', 'subquery', 'top', 'row-number', 'string-split', 'values'], lesson: 'm10l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/from-transact-sql'
  },
  {
    id: 'group-by', cat: 'select', order: 20, title: 'GROUP BY', aka: ['группировка', 'сгруппировать', 'итоги по', 'посчитать по каждому'],
    short: 'Складывает строки с одинаковыми значениями в одну и считает по ней итоги',
    syntax: 'SELECT столбцы_группы, агрегаты\nFROM таблица\n[WHERE …]\nGROUP BY столбцы_группы\n[HAVING условие на группу]',
    params: [
      ['столбцы_группы', 'столбцы или выражения, например <code>YEAR(TransDate)</code>. Псевдоним из <code>SELECT</code> здесь не виден'],
      ['агрегаты', '<code>COUNT</code>, <code>SUM</code>, <code>AVG</code>, <code>MIN</code>, <code>MAX</code>, <code>STRING_AGG</code> и другие']
    ],
    body: '<p>После группировки от строк остаются только группы. Поэтому в <code>SELECT</code> можно писать то, что есть в <code>GROUP BY</code>, и агрегаты. Остальное — ошибка 8120: сервер не знает, какое из значений группы показать.</p><p>Все <code>NULL</code> попадают в одну группу.</p>',
    examples: [
      { h: 'Итоги по валюте', sql: `SELECT Currency, COUNT(*) AS Accounts, SUM(Balance) AS Total, AVG(Balance) AS Average
FROM Accounts
GROUP BY Currency
ORDER BY Accounts DESC;` },
      { h: 'По месяцу', sql: `SELECT YEAR(TransDate) AS Y, MONTH(TransDate) AS M, COUNT(*) AS Cnt, SUM(Amount) AS Total
FROM Transactions
WHERE Status = N'Проведена' AND TransDate >= '20260701'
GROUP BY YEAR(TransDate), MONTH(TransDate)
ORDER BY Y, M;`, note: 'Выражение в GROUP BY повторяют целиком. С SQL Server 2022 короче: DATETRUNC(month, TransDate).' }
    ],
    tips: ['Порядок групп без <code>ORDER BY</code> не гарантирован.', 'Группируйте по ключу, а не по фамилии: двух однофамильцев иначе сложит в одного. Имя добавьте вторым столбцом: <code>GROUP BY ClientID, LastName</code>.', '<code>GROUP BY</code> без агрегатов — то же самое, что <code>DISTINCT</code>.'],
    see: ['having', 'count', 'sum', 'rollup', 'grouping-sets', 'err-8120'], lesson: 'm08l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-group-by-transact-sql'
  },
  {
    id: 'having', cat: 'select', order: 21, title: 'HAVING', aka: ['условие на группу', 'отбор по итогу', 'где сумма больше'],
    short: 'Отбирает группы по итогу — то, чего не умеет WHERE',
    syntax: 'GROUP BY столбцы\nHAVING агрегат оператор значение',
    params: [
      ['WHERE', 'отбирает строки до группировки'],
      ['HAVING', 'отбирает готовые группы после неё']
    ],
    body: '<p>Можно и без <code>GROUP BY</code>: тогда вся таблица — одна группа.</p>',
    examples: [
      { h: 'Клиенты с четырьмя и более открытыми счетами', sql: `SELECT ClientID, COUNT(*) AS Accounts
FROM Accounts
WHERE CloseDate IS NULL
GROUP BY ClientID
HAVING COUNT(*) >= 4
ORDER BY Accounts DESC, ClientID;`, note: 'WHERE убрал закрытые счета, HAVING оставил клиентов, у которых открытых счетов четыре и больше.' },
      { h: 'Найти повторы', sql: `SELECT LastName, FirstName, COUNT(*) AS Cnt
FROM Clients
GROUP BY LastName, FirstName
HAVING COUNT(*) > 1
ORDER BY Cnt DESC, LastName;` }
    ],
    tips: ['Условие без агрегата, например на город, ставьте в <code>WHERE</code>: лишние строки уйдут раньше, и запрос будет быстрее.', 'Псевдоним из <code>SELECT</code> в <code>HAVING</code> не виден: повторите <code>COUNT(*)</code>.'],
    see: ['group-by', 'where', 'select-order', 'err-147'], lesson: 'm08l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-having-transact-sql'
  },
  {
    id: 'rollup', cat: 'select', order: 22, title: 'ROLLUP, CUBE', aka: ['промежуточные итоги', 'подытоги', 'итого', 'общий итог'],
    short: 'Добавляют к группам строки с промежуточными и общими итогами',
    syntax: 'GROUP BY ROLLUP (a, b)     -- (a, b), (a), ()\nGROUP BY CUBE (a, b)       -- (a, b), (a), (b), ()',
    params: [
      ['ROLLUP', 'итоги «лесенкой»: по филиалу и валюте, по филиалу, по всему банку. Порядок столбцов важен'],
      ['CUBE', 'итоги по всем сочетаниям столбцов'],
      ['NULL в столбце группы', 'значит «все», то есть строка итога. От настоящего <code>NULL</code> её отличает <code>GROUPING()</code>']
    ],
    body: '<p>Старая запись <code>GROUP BY a, b WITH ROLLUP</code> работает, но оставлена только ради старых программ.</p>',
    examples: [
      { h: 'Счета: тип, валюта и итоги', sql: `SELECT
    CASE WHEN GROUPING(AccountType) = 1 THEN N'ВСЕГО' ELSE AccountType END AS AccountType,
    CASE WHEN GROUPING(Currency) = 1 THEN N'итого' ELSE Currency END AS Currency,
    COUNT(*) AS Cnt
FROM Accounts
WHERE AccountType IN (N'Депозит', N'Сберегательный')
GROUP BY ROLLUP (AccountType, Currency)
ORDER BY GROUPING(AccountType), AccountType, GROUPING(Currency), Currency;` },
      { h: 'CUBE', sql: `SELECT Status, TermMonths, COUNT(*) AS Cnt
FROM Loans
WHERE TermMonths IN (12, 24) AND Status <> N'Просрочен'
GROUP BY CUBE (Status, TermMonths)
ORDER BY GROUPING(Status), Status, GROUPING(TermMonths), TermMonths;`, note: 'Есть и итог по каждому сроку — у ROLLUP его бы не было.' }
    ],
    tips: ['Не складывайте столбец такого результата ещё раз: итоги посчитаются вместе с данными.', 'Нужны только определённые уровни — берите <code>GROUPING SETS</code>.'],
    see: ['group-by', 'grouping-sets', 'grouping'], lesson: 'm14l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-group-by-transact-sql'
  },
  {
    id: 'grouping-sets', cat: 'select', order: 23, title: 'GROUPING SETS', aka: ['наборы группировки', 'несколько группировок в одном запросе'],
    short: 'Считает несколько группировок за один запрос — ровно те, что перечислены',
    syntax: 'GROUP BY GROUPING SETS (\n    (a, b),    -- по двум столбцам\n    (a),       -- по одному\n    ()         -- общий итог\n)',
    body: '<p>Заменяет несколько запросов, склеенных через <code>UNION ALL</code>, и читает таблицу один раз. Столбец, который в строке не участвует, равен <code>NULL</code>.</p>',
    examples: [
      { h: 'Отдельно по каналам и отдельно по статусам', sql: `SELECT Channel, Status, COUNT(*) AS Cnt
FROM Transactions
GROUP BY GROUPING SETS ((Channel), (Status), ())
ORDER BY GROUPING_ID(Channel, Status), Channel, Status;` },
      { h: 'Месяц с типом операции и общий итог', sql: `SELECT MONTH(TransDate) AS M, TransType, COUNT(*) AS Cnt
FROM Transactions
WHERE TransDate >= '20260901' AND TransType IN (N'Комиссия', N'Пополнение')
GROUP BY GROUPING SETS ((MONTH(TransDate), TransType), ())
ORDER BY GROUPING(MONTH(TransDate)), M, TransType;` }
    ],
    tips: ['Самих наборов может быть до 4096 — этого хватит любому отчёту, но <code>CUBE</code> по 13 столбцам уже не пройдёт.', '<code>GROUPING_ID</code> помогает понять, какой набор дал строку, и отсортировать отчёт.'],
    see: ['rollup', 'grouping', 'group-by', 'union'], lesson: 'm14l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-group-by-transact-sql'
  },
  {
    id: 'union', cat: 'select', order: 24, title: 'UNION, UNION ALL', aka: ['объединить запросы', 'сложить результаты', 'одну таблицу под другой'],
    short: 'Ставит результаты двух запросов друг под другом',
    syntax: 'SELECT … \nUNION [ALL]\nSELECT …\n[ORDER BY …]    -- один на всё, в самом конце',
    params: [
      ['UNION ALL', 'оставляет все строки. Быстрее'],
      ['UNION', 'убирает одинаковые строки. Для этого сервер сортирует или хеширует весь результат']
    ],
    body: '<p>Число столбцов во всех запросах должно совпадать, типы — быть совместимыми. Имена столбцов берутся из первого запроса.</p>',
    examples: [
      { h: 'Лента событий из двух таблиц', sql: `SELECT N'Счёт открыт' AS EventName, OpenDate AS EventDate,
    CAST(AccountNumber AS nvarchar(30)) AS Details
FROM Accounts WHERE ClientID = 2
UNION ALL
SELECT N'Кредит выдан', IssueDate, CAST(Amount AS nvarchar(30))
FROM Loans WHERE ClientID = 2
ORDER BY EventDate;` },
      { h: 'Разница между UNION и UNION ALL', sql: `SELECT
    (SELECT COUNT(*) FROM (SELECT City FROM Clients UNION ALL SELECT City FROM Branches) t) AS WithAll,
    (SELECT COUNT(*) FROM (SELECT City FROM Clients UNION SELECT City FROM Branches) t) AS WithoutAll;` }
    ],
    tips: ['По умолчанию пишите <code>UNION ALL</code>. <code>UNION</code> без нужды замедляет запрос и может молча съесть две одинаковые честные операции.', 'Разное число столбцов — ошибка 205. Недостающий столбец заполните <code>NULL</code> или константой.'],
    see: ['intersect-except', 'join', 'grouping-sets', 'err-205'], lesson: 'm11l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/set-operators-union-transact-sql'
  },
  {
    id: 'intersect-except', cat: 'select', order: 25, title: 'INTERSECT, EXCEPT', aka: ['пересечение', 'разность', 'есть в обеих', 'есть в первой и нет во второй', 'MINUS', 'отток'],
    short: 'INTERSECT — строки, которые есть в обоих запросах; EXCEPT — которые есть только в первом',
    syntax: 'SELECT … INTERSECT SELECT …\nSELECT … EXCEPT SELECT …',
    params: [
      ['Повторы', 'убираются в обоих случаях'],
      ['NULL', 'два <code>NULL</code> считаются одинаковыми — в отличие от <code>JOIN</code>'],
      ['Порядок', 'сначала скобки, потом <code>INTERSECT</code>, потом <code>EXCEPT</code> и <code>UNION</code> слева направо']
    ],
    examples: [
      { h: 'Клиенты и со счётом в долларах, и с кредитом', sql: `SELECT ClientID FROM Accounts WHERE Currency = 'USD'
INTERSECT
SELECT ClientID FROM Loans WHERE Status = N'Активен'
ORDER BY ClientID;` },
      { h: 'Города без филиала', sql: `SELECT City FROM Clients
EXCEPT
SELECT City FROM Branches;` },
      { h: 'Сравнить две выборки', sql: `SELECT ClientID, Currency FROM Accounts WHERE AccountType = N'Депозит'
EXCEPT
SELECT ClientID, Currency FROM Accounts WHERE AccountType = N'Карточный'
ORDER BY ClientID;`, note: 'Депозиты клиентов, у которых нет карты в той же валюте.' }
    ],
    tips: ['Проверка «две таблицы одинаковы»: <code>A EXCEPT B</code> и <code>B EXCEPT A</code> должны быть пустыми.', '<code>A EXCEPT B</code> и <code>B EXCEPT A</code> — разные вопросы.', 'В Oracle вместо <code>EXCEPT</code> пишут <code>MINUS</code>.'],
    see: ['union', 'exists', 'is-distinct-from', 'full-join'], lesson: 'm11l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/set-operators-except-and-intersect-transact-sql'
  },
  {
    id: 'subquery', cat: 'select', order: 26, title: 'Подзапрос', aka: ['вложенный запрос', 'запрос в запросе', 'коррелированный подзапрос', 'производная таблица'],
    short: 'Запрос внутри другого запроса: как значение, как список или как таблица',
    syntax: `-- одно значение
SELECT …, (SELECT MAX(x) FROM t2) AS m FROM t1
-- список
WHERE ключ IN (SELECT ключ FROM t2)
-- таблица
FROM (SELECT … FROM t2) AS x
-- коррелированный: видит внешнюю строку
WHERE a.x > (SELECT AVG(b.x) FROM t2 b WHERE b.грп = a.грп)`,
    params: [
      ['Как значение', 'ровно один столбец и не больше одной строки. Ноль строк даёт <code>NULL</code>, две — ошибку 512'],
      ['Как список', 'один столбец, строк сколько угодно'],
      ['Как таблица', 'нужен псевдоним и имена у всех столбцов. <code>ORDER BY</code> внутри без <code>TOP</code> нельзя']
    ],
    examples: [
      { h: 'Сравнить со средним', sql: `SELECT FullName, Salary, (SELECT AVG(Salary) FROM Employees) AS AvgSalary
FROM Employees
WHERE Salary > (SELECT AVG(Salary) FROM Employees)
ORDER BY Salary DESC;` },
      { h: 'Со средним по своему филиалу', sql: `SELECT e.BranchID, e.FullName, e.Salary
FROM Employees e
WHERE e.Salary > (SELECT AVG(x.Salary) FROM Employees x WHERE x.BranchID = e.BranchID)
ORDER BY e.BranchID, e.Salary DESC;`, note: 'Внутренний запрос видит филиал внешней строки.' }
    ],
    tips: ['Опечатка в имени столбца внутри подзапроса опасна: если такой столбец есть снаружи, ошибки не будет, а условие станет бессмысленным. Подписывайте столбцы псевдонимами.', 'Вложенность в три этажа читать трудно. Вынесите шаги в CTE.'],
    see: ['cte', 'exists', 'in', 'apply', 'err-512', 'err-116'], lesson: 'm10l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/relational-databases/performance/subqueries'
  },
  {
    id: 'cte', cat: 'select', order: 27, title: 'WITH … AS (CTE)', aka: ['обобщённое табличное выражение', 'common table expression', 'запрос по шагам', 'WITH'],
    short: 'Даёт подзапросу имя, чтобы писать сложный запрос по шагам',
    syntax: `WITH имя1 [(столбцы)] AS (
    SELECT …
),
имя2 AS (
    SELECT … FROM имя1
)
SELECT … FROM имя2;    -- или INSERT, UPDATE, DELETE, MERGE`,
    params: [
      ['имя', 'живёт только до конца этой одной команды'],
      ['(столбцы)', 'имена столбцов. Нужны, если у вычислений внутри нет своих имён'],
      ['несколько шагов', 'через запятую. Каждый следующий видит предыдущие, <code>WITH</code> пишется один раз']
    ],
    body: '<p>CTE — это не временная таблица: результат никуда не сохраняется. Если сослаться на имя дважды, запрос внутри может выполниться дважды. Для тяжёлого шага, который нужен много раз, берите <code>#таблицу</code>.</p>',
    examples: [
      { h: 'Два шага', sql: `WITH m AS (
    SELECT AccountID, SUM(Amount) AS Spent
    FROM Transactions
    WHERE TransType = N'Оплата картой' AND Status = N'Проведена'
    GROUP BY AccountID
),
r AS (
    SELECT c.City, m.Spent
    FROM m
    JOIN Accounts a ON a.AccountID = m.AccountID
    JOIN Clients c ON c.ClientID = a.ClientID
)
SELECT City, COUNT(*) AS Cards, SUM(Spent) AS Total
FROM r
GROUP BY City
ORDER BY Total DESC;` },
      { h: 'Удалить повторы через CTE', write: true, setup: `CREATE TABLE Phones (ClientID int NOT NULL, Phone varchar(20) NOT NULL);
INSERT INTO Phones (ClientID, Phone) VALUES (1, '0555111222'), (1, '0555111222'), (2, '0700333444');`, sql: `WITH d AS (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY ClientID, Phone ORDER BY ClientID) AS rn
    FROM Phones
)
DELETE FROM d WHERE rn > 1;

SELECT * FROM Phones;`, note: 'Удаление через CTE меняет настоящую таблицу.' }
    ],
    tips: ['Предыдущая команда должна закончиться точкой с запятой, иначе — ошибка 319. Поэтому иногда пишут <code>;WITH</code>.', '<code>ORDER BY</code> внутри CTE без <code>TOP</code> нельзя, <code>INTO</code> — тоже.'],
    see: ['recursive-cte', 'subquery', 'row-number', 'err-319'], lesson: 'm12l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/with-common-table-expression-transact-sql'
  },
  {
    id: 'recursive-cte', cat: 'select', order: 28, title: 'Рекурсивный CTE', aka: ['рекурсия', 'иерархия', 'дерево', 'MAXRECURSION', 'календарь', 'вся цепочка подчинения'],
    short: 'CTE, который обращается к себе: дерево подчинения, цепочка, ряд дат',
    syntax: `WITH t AS (
    SELECT …            -- начало (якорь)
    UNION ALL
    SELECT …            -- следующий шаг, обращается к t
    FROM t JOIN …
    WHERE условие остановки
)
SELECT … FROM t
OPTION (MAXRECURSION n);`,
    params: [
      ['Якорь', 'выполняется один раз'],
      ['Рекурсивная часть', 'получает строки предыдущего шага. Когда шаг ничего не вернул, рекурсия закончена'],
      ['MAXRECURSION', 'предел числа шагов: по умолчанию 100, наибольшее значение 32767, 0 — без предела']
    ],
    body: '<p>Типы столбцов в обеих частях должны совпадать точно. Строки, которые растут на каждом шаге, приведите к одному типу через <code>CAST</code>, иначе будет ошибка 240.</p>',
    examples: [
      { h: 'Подчинение сверху вниз', sql: `WITH t AS (
    SELECT EmployeeID, FullName, 0 AS Lvl, CAST(FullName AS nvarchar(400)) AS PathName
    FROM Employees
    WHERE ManagerID IS NULL
    UNION ALL
    SELECT e.EmployeeID, e.FullName, t.Lvl + 1, CAST(t.PathName + N' → ' + e.FullName AS nvarchar(400))
    FROM Employees e
    JOIN t ON e.ManagerID = t.EmployeeID
)
SELECT TOP (8) Lvl, REPLICATE(N'    ', Lvl) + FullName AS Tree
FROM t
ORDER BY PathName;` },
      { h: 'Ряд дат', sql: `WITH d AS (
    SELECT CAST('20260301' AS date) AS D
    UNION ALL
    SELECT DATEADD(day, 1, D) FROM d WHERE D < '20260331'
)
SELECT d.D, COUNT(l.LoanID) AS Loans
FROM d
LEFT JOIN Loans l ON l.IssueDate = d.D
GROUP BY d.D
ORDER BY d.D;`, note: 'В отчёте есть и дни без выдач. Для ряда длиннее ста дней добавьте OPTION (MAXRECURSION 0).' }
    ],
    tips: ['Больше 100 шагов — ошибка 530. Сначала проверьте, нет ли в данных круга (А подчиняется Б, Б — А), и только потом увеличивайте предел.', 'В рекурсивной части нельзя <code>GROUP BY</code>, <code>DISTINCT</code>, <code>TOP</code>, <code>LEFT JOIN</code>, подзапросы и агрегаты.', 'Ряд чисел или дат в SQL Server 2022 проще получить через <code>GENERATE_SERIES</code>.'],
    see: ['cte', 'self-join', 'generate-series', 'option', 'err-530', 'err-240'], lesson: 'm12l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/recursive-common-table-expression-transact-sql'
  }
]);
