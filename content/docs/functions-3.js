/* Справочник, раздел «Функции», часть 3: итоги, окна, хеши и случайные значения.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js functions */
DOCS.add([
  /* ---------- итоги ---------- */
  {
    id: 'sum', cat: 'functions', title: 'SUM', aka: ['сумма', 'сложить', 'итого', 'СУММ', 'нарастающий итог'],
    short: 'Складывает числа группы, пропуская NULL',
    syntax: 'SUM(выражение)\nSUM(DISTINCT выражение)\nSUM(выражение) OVER ([PARTITION BY …] [ORDER BY …])',
    params: [
      ['int', 'сумма тоже <code>int</code>. Больше 2 147 483 647 — ошибка 8115. Спасает <code>SUM(CAST(x AS bigint))</code>'],
      ['decimal(p, s)', 'сумма <code>decimal(38, s)</code>, переполнения можно не бояться'],
      ['пустая группа', 'ноль строк или одни <code>NULL</code> — ответ <code>NULL</code>, а не 0'],
      ['OVER', 'сумма рядом с каждой строкой. С <code>ORDER BY</code> — нарастающая']
    ],
    examples: [
      { h: 'Итоги и доли условий', sql: `SELECT Channel, SUM(Amount) AS Total,
    SUM(CASE WHEN Status = N'Отклонена' THEN Amount ELSE 0 END) AS Declined
FROM Transactions
WHERE TransDate >= '20261001'
GROUP BY Channel
ORDER BY Total DESC;` },
      { h: 'Нет строк — NULL', sql: `SELECT SUM(Amount) AS Raw, ISNULL(SUM(Amount), 0) AS Fixed, COUNT(*) AS Cnt
FROM Loans
WHERE IssueDate >= '20300101';` }
    ],
    tips: ['Сумма после <code>JOIN</code> больше ожидаемой? Строки размножились: сначала сверните вторую таблицу.', 'Складывать остатки в разных валютах бессмысленно: умножьте на курс или группируйте по валюте.'],
    see: ['count', 'avg', 'over', 'group-by', 'join'], lesson: 'm08l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/sum-transact-sql'
  },
  {
    id: 'avg', cat: 'functions', title: 'AVG', aka: ['среднее', 'средний чек', 'СРЗНАЧ', 'взвешенное среднее'],
    short: 'Среднее арифметическое без учёта NULL',
    syntax: 'AVG(выражение)\nAVG(DISTINCT выражение)',
    params: [
      ['int', 'среднее целых — тоже целое, дробь отбрасывается: среднее 1 и 2 — это 1. Пишите <code>AVG(x * 1.0)</code>'],
      ['NULL', 'не участвует ни в сумме, ни в количестве. Если пустое значит ноль: <code>AVG(ISNULL(x, 0))</code>']
    ],
    examples: [
      { h: 'Целое и дробное среднее', sql: `SELECT AVG(TermMonths) AS IntAvg, AVG(TermMonths * 1.0) AS DecAvg
FROM Loans
WHERE Status = N'Активен';` },
      { h: 'Средняя ставка: обычная и по сумме', sql: `SELECT p.ProductName, CAST(AVG(l.InterestRate) AS decimal(5, 2)) AS AvgRate,
    CAST(SUM(l.InterestRate * l.Amount) / SUM(l.Amount) AS decimal(5, 2)) AS WeightedRate
FROM Loans l
JOIN LoanProducts p ON p.ProductID = l.ProductID
WHERE l.Status = N'Активен'
GROUP BY p.ProductName
ORDER BY p.ProductName;`, note: 'Взвешенная ставка честнее: большой кредит влияет сильнее маленького.' }
    ],
    tips: ['Несколько огромных значений уводят среднее вверх. Рядом покажите медиану — <code>PERCENTILE_CONT(0.5)</code>.', 'Среднее от средних неверно, если группы разного размера.'],
    see: ['sum', 'percentile', 'count', 'min-max'], lesson: 'm08l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/avg-transact-sql'
  },
  {
    id: 'min-max', cat: 'functions', title: 'MIN, MAX', aka: ['минимум', 'максимум', 'самый большой', 'последняя дата', 'первая дата', 'МИН', 'МАКС'],
    short: 'Наименьшее и наибольшее значение: числа, даты и текст',
    syntax: 'MIN(выражение)\nMAX(выражение)',
    params: [
      ['текст', 'сравнивается по алфавиту сортировки столбца'],
      ['NULL', 'пропускается. Если строк нет, ответ <code>NULL</code>'],
      ['bit', 'не принимает. Приведите: <code>MAX(CAST(IsClosed AS tinyint))</code>']
    ],
    examples: [
      { h: 'Первая и последняя операция счёта', sql: `SELECT TOP (5) AccountID, MIN(TransDate) AS FirstOp, MAX(TransDate) AS LastOp, MAX(Amount) AS Biggest
FROM Transactions
GROUP BY AccountID
ORDER BY LastOp;`, note: 'Сверху — счета, где дольше всего ничего не происходило.' },
      { h: 'Вся строка с наибольшим значением', sql: `SELECT TOP (1) WITH TIES LoanID, ClientID, Amount
FROM Loans
ORDER BY Amount DESC;`, note: 'MAX даёт только число. Чтобы получить всю строку, берут TOP или ROW_NUMBER.' }
    ],
    tips: ['<code>MAX(ID) + 1</code> для нового номера — ошибка: двое одновременно получат одинаковый. Есть <code>IDENTITY</code> и <code>SEQUENCE</code>.', 'С индексом по столбцу <code>MIN</code> и <code>MAX</code> мгновенны: сервер читает только край индекса.'],
    see: ['greatest-least', 'top', 'row-number', 'avg'], lesson: 'm08l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/max-transact-sql'
  },
  {
    id: 'count-big', cat: 'functions', title: 'COUNT_BIG', aka: ['количество больше двух миллиардов', 'bigint count'],
    short: 'То же, что COUNT, но возвращает bigint',
    syntax: 'COUNT_BIG(*)\nCOUNT_BIG([DISTINCT] выражение)',
    body: '<p>Нужен в двух случаях: строк больше 2 147 483 647 или вы создаёте индексированное представление с <code>GROUP BY</code> — там <code>COUNT_BIG(*)</code> обязателен.</p>',
    examples: [
      { h: 'Счёт в bigint', sql: `SELECT TransType, COUNT_BIG(*) AS Cnt
FROM Transactions
GROUP BY TransType
ORDER BY Cnt DESC;` }
    ],
    tips: ['Сколько строк в огромной таблице, быстрее узнать из <code>sys.partitions</code>: читать саму таблицу не придётся.'],
    see: ['count', 'group-by', 'int'], lesson: 'm08l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/count-big-transact-sql'
  },
  {
    id: 'stdev-var', cat: 'functions', title: 'STDEV, STDEVP, VAR, VARP', aka: ['стандартное отклонение', 'дисперсия', 'разброс', 'выбросы', 'СТАНДОТКЛОН'],
    short: 'Разброс значений: стандартное отклонение и дисперсия',
    syntax: 'STDEV(x)    VAR(x)      -- по выборке (делится на n − 1)\nSTDEVP(x)   VARP(x)     -- по всем данным (делится на n)',
    params: [
      ['STDEV', 'стандартное отклонение, корень из дисперсии. В тех же единицах, что и данные'],
      ['одно значение', '<code>STDEV</code> и <code>VAR</code> дадут <code>NULL</code>, <code>STDEVP</code> и <code>VARP</code> — 0']
    ],
    examples: [
      { h: 'Необычно крупные операции', sql: `WITH s AS (
    SELECT TransType, AVG(Amount) AS A, STDEV(Amount) AS S
    FROM Transactions
    GROUP BY TransType
)
SELECT TOP (5) t.TransactionID, t.TransType, t.Amount,
    CAST((t.Amount - s.A) / s.S AS decimal(6, 1)) AS Sigmas
FROM Transactions t
JOIN s ON s.TransType = t.TransType
WHERE t.Amount > s.A + 3 * s.S
ORDER BY Sigmas DESC, t.TransactionID;`, note: 'Операция дальше трёх стандартных отклонений от среднего — повод посмотреть внимательнее.' },
      { h: 'Разброс окладов', sql: `SELECT BranchID, COUNT(*) AS Cnt, CAST(AVG(Salary) AS decimal(10, 0)) AS AvgSalary,
    CAST(STDEV(Salary) AS decimal(10, 0)) AS Spread
FROM Employees
GROUP BY BranchID
ORDER BY Spread DESC;` }
    ],
    tips: ['Для выбросов в деньгах среднее и отклонение сами портятся от огромных значений. Надёжнее процентили: <code>PERCENTILE_CONT(0.99)</code>.'],
    see: ['avg', 'percentile'], lesson: 'm08l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/stdev-transact-sql'
  },
  {
    id: 'product', cat: 'functions', title: 'PRODUCT', aka: ['произведение', 'перемножить группу', 'накопленная доходность'],
    short: 'Перемножает значения группы',
    syntax: 'PRODUCT([DISTINCT] выражение)\nPRODUCT(выражение) OVER (…)',
    body: '<p>Есть только в SQL Server 2025 и Azure. <code>NULL</code> пропускается. Раньше писали <code>EXP(SUM(LOG(x)))</code> — работает только для положительных чисел и с погрешностью <code>float</code>.</p>',
    examples: [
      { h: 'Доходность за несколько месяцев', sql: `SELECT PRODUCT(1 + v.Pct / 100.0) AS Growth, EXP(SUM(LOG(1 + v.Pct / 100.0))) AS OldWay
FROM (VALUES (2.0), (-1.0), (3.5)) v(Pct);`, note: 'Проценты за месяцы не складывают, а перемножают коэффициенты.' },
      { h: 'Нарастающее произведение', sql: `SELECT v.M, v.Pct, CAST(PRODUCT(1 + v.Pct / 100.0) OVER (ORDER BY v.M) AS decimal(8, 4)) AS Growth
FROM (VALUES (1, 2.0), (2, -1.0), (3, 3.5)) v(M, Pct)
ORDER BY v.M;` }
    ],
    see: ['sum', 'log-exp', 'over'], since: '2025',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/product-aggregate-transact-sql'
  },
  {
    id: 'approx-count-distinct', cat: 'functions', title: 'APPROX_COUNT_DISTINCT', aka: ['примерное количество уникальных', 'быстрый COUNT DISTINCT'],
    short: 'Примерное число разных значений — быстро и почти без памяти',
    syntax: 'APPROX_COUNT_DISTINCT(выражение)',
    body: '<p>Ошибка не больше 2% с вероятностью 97%. Смысл появляется на сотнях миллионов строк, где <code>COUNT(DISTINCT …)</code> занимает всю память. На маленькой таблице берите точный счёт.</p>',
    examples: [
      { h: 'Точно и примерно', sql: `SELECT COUNT(DISTINCT AccountID) AS Exact, APPROX_COUNT_DISTINCT(AccountID) AS Approx
FROM Transactions;` },
      { h: 'Активные счета по месяцам', sql: `SELECT MONTH(TransDate) AS M, APPROX_COUNT_DISTINCT(AccountID) AS ActiveAccounts
FROM Transactions
WHERE TransDate >= '20260701'
GROUP BY MONTH(TransDate)
ORDER BY M;` }
    ],
    see: ['count', 'distinct'], lesson: 'm14l2', since: '2019',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/approx-count-distinct-transact-sql'
  },
  {
    id: 'percentile', cat: 'functions', title: 'PERCENTILE_CONT, PERCENTILE_DISC', aka: ['медиана', 'процентиль', 'квартиль', 'перцентиль', 'APPROX_PERCENTILE_CONT', 'APPROX_PERCENTILE_DISC', 'MEDIAN'],
    short: 'Процентили: медиана — это процентиль 0,5',
    syntax: `PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY столбец) OVER ([PARTITION BY …])
PERCENTILE_DISC(0.5) WITHIN GROUP (ORDER BY столбец) OVER ([PARTITION BY …])

-- обычные агрегаты для GROUP BY, приблизительные, SQL Server 2022
APPROX_PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY столбец)
APPROX_PERCENTILE_DISC(0.5) WITHIN GROUP (ORDER BY столбец)`,
    params: [
      ['0.5', 'доля от 0 до 1: 0.5 — медиана, 0.9 — «90% не больше этого»'],
      ['CONT', 'считает промежуточное значение, если медиана попала между двумя строками'],
      ['DISC', 'возвращает значение, которое действительно есть в столбце'],
      ['OVER', 'обязателен. Результат повторяется в каждой строке группы, поэтому добавляют <code>DISTINCT</code>']
    ],
    body: '<p>Функции <code>MEDIAN</code> в SQL Server нет. Приблизительные варианты ошибаются по месту в ряду не больше чем на 1,33% и работают вместе с обычным <code>GROUP BY</code>.</p>',
    examples: [
      { h: 'Медиана и среднее оклада по филиалам', sql: `SELECT DISTINCT BranchID,
    AVG(Salary) OVER (PARTITION BY BranchID) AS AvgSalary,
    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY Salary) OVER (PARTITION BY BranchID) AS Median
FROM Employees
ORDER BY BranchID;` },
      { h: 'С обычной группировкой', sql: `SELECT Status, COUNT(*) AS Cnt,
    APPROX_PERCENTILE_DISC(0.5) WITHIN GROUP (ORDER BY Amount) AS MedianAmount
FROM Loans
GROUP BY Status
ORDER BY Status;` }
    ],
    see: ['avg', 'percent-rank', 'ntile', 'over'], lesson: 'm13l1', since: '2012',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/percentile-cont-transact-sql'
  },
  {
    id: 'grouping', cat: 'functions', title: 'GROUPING, GROUPING_ID', aka: ['строка итога', 'отличить итог от NULL', 'уровень итога'],
    short: 'Показывают, что строка — это итог, добавленный ROLLUP, CUBE или GROUPING SETS',
    syntax: 'GROUPING(столбец)              -- 1: столбец свёрнут в итог, 0: обычное значение\nGROUPING_ID(столбец1, столбец2)  -- то же для нескольких столбцов одним числом',
    params: [
      ['GROUPING_ID(a, b)', 'двоичное число из признаков: 0 — обе группы, 1 — итог по <code>b</code>, 2 — итог по <code>a</code>, 3 — общий итог']
    ],
    examples: [
      { h: 'Подписать итоги', sql: `SELECT CASE GROUPING_ID(City, ClientType)
           WHEN 3 THEN N'ВСЕГО'
           WHEN 1 THEN City + N' — итого'
           ELSE City END AS City,
    ClientType, COUNT(*) AS Clients, GROUPING_ID(City, ClientType) AS Lvl
FROM Clients
WHERE City IN (N'Ош', N'Кант')
GROUP BY ROLLUP (City, ClientType)
ORDER BY GROUPING(City), City, GROUPING(ClientType), ClientType;` },
      { h: 'Оставить только итоги по городам', sql: `SELECT City, COUNT(*) AS Clients
FROM Clients
GROUP BY ROLLUP (City, ClientType)
HAVING GROUPING_ID(City, ClientType) = 1
ORDER BY Clients DESC;` }
    ],
    tips: ['Проверять итог через <code>City IS NULL</code> нельзя: в данных могут быть и настоящие <code>NULL</code>.'],
    see: ['rollup', 'grouping-sets', 'group-by'], lesson: 'm14l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/grouping-transact-sql'
  },

  /* ---------- окна ---------- */
  {
    id: 'row-number', cat: 'functions', title: 'ROW_NUMBER', aka: ['номер строки', 'пронумеровать', 'топ в группе', 'первая строка группы', 'удалить дубликаты', 'последняя запись'],
    short: 'Нумерует строки подряд, отдельно в каждой группе',
    syntax: 'ROW_NUMBER() OVER ([PARTITION BY группа] ORDER BY порядок)',
    params: [
      ['PARTITION BY', 'в каждой группе счёт начинается с единицы'],
      ['ORDER BY', 'обязателен. Если порядок неважен: <code>ORDER BY (SELECT NULL)</code>']
    ],
    body: '<p>Самая полезная оконная функция. «Последняя операция каждого счёта», «три самых крупных кредита в каждом филиале», «оставить одну строку из повторов» — всё это <code>ROW_NUMBER</code> и условие <code>rn = 1</code> снаружи.</p>',
    examples: [
      { h: 'Последний кредит клиента', sql: `WITH r AS (
    SELECT ClientID, LoanID, IssueDate, Amount,
        ROW_NUMBER() OVER (PARTITION BY ClientID ORDER BY IssueDate DESC, LoanID DESC) AS rn
    FROM Loans
)
SELECT TOP (5) ClientID, LoanID, IssueDate, Amount
FROM r
WHERE rn = 1
ORDER BY ClientID;` },
      { h: 'По три самых высоких оклада в двух филиалах', sql: `SELECT BranchID, rn, FullName, Salary
FROM (
    SELECT BranchID, FullName, Salary,
        ROW_NUMBER() OVER (PARTITION BY BranchID ORDER BY Salary DESC, EmployeeID) AS rn
    FROM Employees
) t
WHERE rn <= 3 AND BranchID IN (1, 2)
ORDER BY BranchID, rn;` }
    ],
    tips: ['Порядок с повторами даёт номера как повезёт. Добавьте в конец уникальный столбец.', 'Одинаковым значениям нужны одинаковые места — берите <code>RANK</code> или <code>DENSE_RANK</code>.'],
    see: ['rank', 'over', 'top', 'cte', 'err-4108'], lesson: 'm13l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/row-number-transact-sql'
  },
  {
    id: 'rank', cat: 'functions', title: 'RANK, DENSE_RANK', aka: ['место', 'рейтинг', 'ранг', 'одинаковые места'],
    short: 'Место в рейтинге: одинаковым значениям — одинаковые места',
    syntax: 'RANK() OVER ([PARTITION BY …] ORDER BY …)\nDENSE_RANK() OVER ([PARTITION BY …] ORDER BY …)',
    params: [
      ['RANK', 'после двух вторых мест идёт четвёртое: 1, 2, 2, 4'],
      ['DENSE_RANK', 'без пропусков: 1, 2, 2, 3']
    ],
    examples: [
      { h: 'Три вида номеров рядом', sql: `SELECT TOP (6) FullName, Salary,
    ROW_NUMBER() OVER (ORDER BY Salary DESC) AS Num,
    RANK() OVER (ORDER BY Salary DESC) AS Rnk,
    DENSE_RANK() OVER (ORDER BY Salary DESC) AS Dense
FROM Employees
ORDER BY Salary DESC, EmployeeID;` },
      { h: 'Сколько разных значений в окне', sql: `SELECT TOP (4) t.ClientID, t.AccountID, t.Currency,
    MAX(t.dr) OVER (PARTITION BY t.ClientID) AS Currencies
FROM (
    SELECT ClientID, AccountID, Currency,
        DENSE_RANK() OVER (PARTITION BY ClientID ORDER BY Currency) AS dr
    FROM Accounts
) t
ORDER BY t.ClientID, t.AccountID;`, note: 'Замена COUNT(DISTINCT Currency) OVER (…), которого в SQL Server нет.' }
    ],
    tips: ['Нужно ровно три строки — <code>ROW_NUMBER</code>. Нужны «все, кто в тройке» — <code>RANK() &lt;= 3</code>: при равенстве строк будет больше.'],
    see: ['row-number', 'ntile', 'percent-rank', 'over'], lesson: 'm13l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/rank-transact-sql'
  },
  {
    id: 'ntile', cat: 'functions', title: 'NTILE', aka: ['разбить на равные части', 'квартили', 'децили', 'на 4 группы'],
    short: 'Делит строки на n примерно равных групп и пишет номер группы',
    syntax: 'NTILE(n) OVER ([PARTITION BY …] ORDER BY …)',
    body: '<p>Делит по количеству строк, а не по сумме. Если поровну не выходит, первые группы на одну строку больше. Одинаковые значения могут попасть в соседние группы.</p>',
    examples: [
      { h: 'Четверти клиентов по остатку', sql: `SELECT q.Quarter, COUNT(*) AS Accounts, MIN(q.Balance) AS MinBalance, MAX(q.Balance) AS MaxBalance
FROM (
    SELECT Balance, NTILE(4) OVER (ORDER BY Balance DESC) AS Quarter
    FROM Accounts
    WHERE Currency = 'KGS'
) q
GROUP BY q.Quarter
ORDER BY q.Quarter;` },
      { h: 'Разделить работу на троих', sql: `SELECT t.Part, COUNT(*) AS Loans, MIN(t.LoanID) AS FromID, MAX(t.LoanID) AS ToID
FROM (SELECT LoanID, NTILE(3) OVER (ORDER BY LoanID) AS Part FROM Loans WHERE Status = N'Активен') t
GROUP BY t.Part
ORDER BY t.Part;` }
    ],
    see: ['percentile', 'rank', 'row-number'], lesson: 'm13l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/ntile-transact-sql'
  },
  {
    id: 'lag-lead', cat: 'functions', title: 'LAG, LEAD', aka: ['предыдущая строка', 'следующая строка', 'прошлый месяц', 'разница с предыдущим', 'прирост'],
    short: 'Значение из предыдущей или следующей строки',
    syntax: 'LAG(выражение [, сдвиг [, если_нет]]) [IGNORE NULLS] OVER ([PARTITION BY …] ORDER BY …)\nLEAD(выражение [, сдвиг [, если_нет]]) [IGNORE NULLS] OVER (…)',
    params: [
      ['сдвиг', 'на сколько строк, по умолчанию 1. Отрицательным быть не может'],
      ['если_нет', 'что вернуть у первой или последней строки. По умолчанию <code>NULL</code>'],
      ['IGNORE NULLS', 'пропускать пустые и взять ближайшее заполненное. С SQL Server 2022']
    ],
    examples: [
      { h: 'Изменение к прошлому месяцу', sql: `WITH m AS (
    SELECT DATETRUNC(month, TransDate) AS M, SUM(Amount) AS Total
    FROM Transactions
    WHERE TransDate >= '20260501' AND Status = N'Проведена'
    GROUP BY DATETRUNC(month, TransDate)
)
SELECT CAST(M AS date) AS M, Total, LAG(Total) OVER (ORDER BY M) AS Prev,
    CAST((Total - LAG(Total) OVER (ORDER BY M)) * 100 / LAG(Total) OVER (ORDER BY M) AS decimal(5, 1)) AS Pct
FROM m
ORDER BY M;` },
      { h: 'Перерыв между операциями', sql: `SELECT TransactionID, TransDate,
    DATEDIFF(day, LAG(TransDate) OVER (ORDER BY TransDate), TransDate) AS DaysSince
FROM Transactions
WHERE AccountID = 1002 AND TransDate >= '20260601'
ORDER BY TransDate;` }
    ],
    tips: ['<code>LAG</code> берёт предыдущую строку, а не предыдущий месяц. Если месяц пропущен, сравнение будет с позапрошлым — дополните календарь.'],
    see: ['first-last-value', 'over', 'self-join', 'row-number'], lesson: 'm13l3', since: '2012',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/lag-transact-sql'
  },
  {
    id: 'first-last-value', cat: 'functions', title: 'FIRST_VALUE, LAST_VALUE', aka: ['первое значение в группе', 'последнее значение', 'курс на начало'],
    short: 'Первое и последнее значение окна',
    syntax: 'FIRST_VALUE(выражение) [IGNORE NULLS] OVER ([PARTITION BY …] ORDER BY …)\nLAST_VALUE(выражение) [IGNORE NULLS] OVER ([PARTITION BY …] ORDER BY …\n    ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)',
    params: [
      ['LAST_VALUE', 'без явной рамки вернёт текущую строку: рамка по умолчанию кончается на ней'],
      ['IGNORE NULLS', 'не считать пустые значения. С SQL Server 2022']
    ],
    examples: [
      { h: 'Курс в начале, в конце и рост', sql: `SELECT RateDate, Rate,
    FIRST_VALUE(Rate) OVER (ORDER BY RateDate) AS FirstRate,
    LAST_VALUE(Rate) OVER (ORDER BY RateDate) AS Wrong,
    LAST_VALUE(Rate) OVER (ORDER BY RateDate
        ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS LastRate
FROM CurrencyRates
WHERE Currency = 'EUR' AND RateDate >= '20261026'
ORDER BY RateDate;`, note: 'Столбец Wrong повторяет текущий курс: рамка не указана.' },
      { h: 'Протянуть последнее известное значение', sql: `SELECT v.D, v.Rate,
    LAST_VALUE(v.Rate) IGNORE NULLS OVER (ORDER BY v.D ROWS UNBOUNDED PRECEDING) AS Filled
FROM (VALUES (1, 87.10), (2, NULL), (3, NULL), (4, 87.25)) v(D, Rate)
ORDER BY v.D;`, note: 'В выходные курса нет — берём последний установленный.' }
    ],
    tips: ['Вместо <code>LAST_VALUE</code> проще написать <code>FIRST_VALUE</code> с обратной сортировкой.'],
    see: ['window-frame', 'lag-lead', 'min-max'], lesson: 'm13l3', since: '2012',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/first-value-transact-sql'
  },
  {
    id: 'percent-rank', cat: 'functions', title: 'PERCENT_RANK, CUME_DIST', aka: ['относительное место', 'лучше скольких процентов', 'накопленное распределение'],
    short: 'Место строки в долях: выше скольких процентов она стоит',
    syntax: 'PERCENT_RANK() OVER ([PARTITION BY …] ORDER BY …)\nCUME_DIST() OVER ([PARTITION BY …] ORDER BY …)',
    params: [
      ['PERCENT_RANK', '(место − 1) / (строк − 1). От 0 до 1, первая строка — 0'],
      ['CUME_DIST', 'доля строк со значением не больше текущего. Больше 0, последняя — 1']
    ],
    examples: [
      { h: 'Место оклада в филиале', sql: `SELECT FullName, Salary,
    CAST(PERCENT_RANK() OVER (ORDER BY Salary) AS decimal(4, 2)) AS PctRank,
    CAST(CUME_DIST() OVER (ORDER BY Salary) AS decimal(4, 2)) AS CumeDist
FROM Employees
WHERE BranchID = 1
ORDER BY Salary DESC, EmployeeID;` },
      { h: 'Верхние 2% остатков', sql: `SELECT t.AccountNumber, t.Balance
FROM (
    SELECT AccountNumber, Balance, PERCENT_RANK() OVER (ORDER BY Balance) AS Pr
    FROM Accounts
    WHERE Currency = 'KGS'
) t
WHERE t.Pr >= 0.98
ORDER BY t.Balance DESC;` }
    ],
    tips: ['Нужен не ранг строки, а само значение на границе («сколько у 90% клиентов») — это <code>PERCENTILE_CONT(0.9)</code>.'],
    see: ['percentile', 'rank', 'ntile'], lesson: 'm13l2', since: '2012',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/percent-rank-transact-sql'
  },

  /* ---------- идентификаторы, хеши, шифрование ---------- */
  {
    id: 'newid', cat: 'functions', title: 'NEWID, NEWSEQUENTIALID', aka: ['GUID', 'уникальный идентификатор', 'случайный порядок', 'случайные строки', 'uuid'],
    short: 'Новый GUID — идентификатор, который не повторится ни на одном сервере',
    syntax: 'NEWID()\n\n-- только как значение столбца по умолчанию\nстолбец uniqueidentifier DEFAULT NEWSEQUENTIALID()',
    params: [
      ['NEWID', 'случайный. Каждая строка запроса получает свой'],
      ['NEWSEQUENTIALID', 'каждый следующий больше предыдущего, пока Windows не перезагрузили. Ключ не разбрасывает строки по страницам, но следующий можно угадать']
    ],
    examples: [
      { h: 'Пять случайных клиентов', sql: `SELECT TOP (5) ClientID, LastName, City
FROM Clients
ORDER BY NEWID();`, note: 'Каждый запуск — другие строки. На огромной таблице медленно: сортируется всё.' },
      { h: 'Ключ-GUID', write: true, sql: `CREATE TABLE Requests (
    RequestID uniqueidentifier NOT NULL DEFAULT NEWSEQUENTIALID() PRIMARY KEY,
    Txt nvarchar(50) NOT NULL
);
INSERT INTO Requests (Txt) VALUES (N'первая'), (N'вторая');
SELECT RequestID, Txt FROM Requests;` }
    ],
    tips: ['Случайный <code>NEWID()</code> в кластеризованном ключе замедляет вставку больших таблиц. Берите <code>int IDENTITY</code> или <code>NEWSEQUENTIALID()</code>.'],
    see: ['uniqueidentifier', 'rand', 'checksum'], lesson: 'm17l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/newid-transact-sql'
  },
  {
    id: 'checksum', cat: 'functions', title: 'CHECKSUM, BINARY_CHECKSUM, CHECKSUM_AGG', aka: ['контрольная сумма', 'изменилась ли строка', 'сравнить таблицы', 'случайное целое'],
    short: 'Быстрая контрольная сумма строки или таблицы, но с возможными совпадениями',
    syntax: 'CHECKSUM(столбец1, столбец2 | *)\nBINARY_CHECKSUM(столбец1, столбец2 | *)\nCHECKSUM_AGG(выражение)          -- по группе строк',
    params: [
      ['результат', '<code>int</code>. Разные строки иногда дают одну и ту же сумму'],
      ['CHECKSUM', 'сравнивает по правилам сортировки: «ОШ» и «Ош» дадут одинаковую сумму. Дефис в <code>nvarchar</code> не учитывает'],
      ['BINARY_CHECKSUM', 'различает регистр'],
      ['CHECKSUM_AGG', 'сумма группы, порядок строк не важен']
    ],
    body: '<p>Когда пропустить изменение нельзя, берите <code>HASHBYTES</code> с SHA2_256: совпадение там практически невозможно.</p>',
    examples: [
      { h: 'Случайное целое для каждой строки', sql: `SELECT TOP (4) EmployeeID, ABS(CHECKSUM(NEWID())) % 6 + 1 AS Dice
FROM Employees
ORDER BY EmployeeID;` },
      { h: 'Изменилось ли что-то в таблице', write: true, sql: `SELECT CHECKSUM_AGG(BINARY_CHECKSUM(BranchID, BranchName, City)) AS Before FROM Branches;
UPDATE Branches SET City = N'Ош-2' WHERE BranchID = 4;
SELECT CHECKSUM_AGG(BINARY_CHECKSUM(BranchID, BranchName, City)) AS After FROM Branches;` }
    ],
    see: ['hashbytes', 'newid', 'rand'],
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/checksum-transact-sql'
  },
  {
    id: 'hashbytes', cat: 'functions', title: 'HASHBYTES', aka: ['хеш', 'SHA2_256', 'MD5', 'отпечаток строки', 'сравнить большие тексты'],
    short: 'Хеш значения: одинаковый вход — одинаковый отпечаток, обратно не восстановить',
    syntax: "HASHBYTES('алгоритм', строка_или_двоичные_данные)",
    params: [
      ['SHA2_256', '32 байта. Подходит почти всегда'],
      ['SHA2_512', '64 байта'],
      ['MD5, SHA1 и старше', 'устарели с SQL Server 2016: коллизии для них научились подбирать'],
      ['вход', 'до SQL Server 2016 — не больше 8000 байт']
    ],
    body: '<p><code>varchar</code> и <code>nvarchar</code> с одинаковым текстом дают разный хеш: байты у них разные. Регистр и пробелы тоже важны.</p>',
    examples: [
      { h: 'Отпечаток текстом', sql: `SELECT CONVERT(char(64), HASHBYTES('SHA2_256', N'Бишкек'), 2) AS HashText,
    IIF(HASHBYTES('SHA2_256', 'abc') = HASHBYTES('SHA2_256', N'abc'), N'да', N'нет') AS SameForUnicode;` },
      { h: 'Отпечаток всей строки', sql: `SELECT TOP (3) ClientID,
    CONVERT(varchar(16),
        HASHBYTES('SHA2_256', CONCAT_WS(N'|', LastName, FirstName, Phone, ISNULL(Email, N'~'))), 2) AS RowHash
FROM Clients
ORDER BY ClientID;`, note: 'Разделитель нужен: без него «Ким» + «Анна» и «КимА» + «нна» дали бы один хеш.' }
    ],
    tips: ['Пароли так не хранят: простой хеш перебирается быстро. Для них — готовые средства приложения с «солью».'],
    see: ['checksum', 'encryptbypassphrase', 'concat-ws'], lesson: 'm29l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/hashbytes-transact-sql'
  },
  {
    id: 'crypt-gen-random', cat: 'functions', title: 'CRYPT_GEN_RANDOM', aka: ['криптографическое случайное число', 'код подтверждения', 'соль'],
    short: 'Случайные байты, которые нельзя предсказать',
    syntax: 'CRYPT_GEN_RANDOM(сколько_байт [, начальное_значение])',
    params: [['сколько_байт', 'от 1 до 8000, иначе <code>NULL</code>'], ['результат', '<code>varbinary</code>']],
    examples: [
      { h: 'Шестизначный код', sql: `SELECT RIGHT('000000' + CAST(CAST(CRYPT_GEN_RANDOM(4) AS bigint) % 1000000 AS varchar(6)), 6) AS Code,
    CRYPT_GEN_RANDOM(8) AS Salt;` }
    ],
    tips: ['<code>RAND()</code> для кодов подтверждения и паролей не берут: зная несколько чисел, следующие можно вычислить.'],
    see: ['rand', 'newid', 'hashbytes'], lesson: 'm29l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/crypt-gen-random-transact-sql'
  },
  {
    id: 'encryptbypassphrase', cat: 'functions', title: 'ENCRYPTBYPASSPHRASE, DECRYPTBYPASSPHRASE', aka: ['зашифровать паролем', 'шифрование столбца', 'расшифровать', 'ENCRYPTBYKEY', 'DECRYPTBYKEY', 'ENCRYPTBYCERT'],
    short: 'Шифруют значение паролем и расшифровывают обратно',
    syntax: "ENCRYPTBYPASSPHRASE('пароль', текст)            -- varbinary\nDECRYPTBYPASSPHRASE('пароль', зашифрованное)    -- varbinary, приведите к исходному типу\n\n-- ключом базы, а не паролем\nENCRYPTBYKEY(KEY_GUID('ключ'), текст)\nDECRYPTBYKEY(зашифрованное)",
    params: [
      ['алгоритм', 'с SQL Server 2017 — AES с ключом 256 бит, раньше — Triple DES'],
      ['неверный пароль', 'ошибки не будет, вернётся <code>NULL</code>'],
      ['размер', 'текст до 8000 байт. Один и тот же текст каждый раз шифруется по-разному']
    ],
    body: '<p>Пароль при этом виден в тексте запроса и может остаться в журналах. Для настоящей защиты столбца берут симметричный ключ, закрытый сертификатом (<code>ENCRYPTBYKEY</code>), или Always Encrypted, где сервер вообще не видит открытых данных.</p>',
    examples: [
      { h: 'Туда и обратно', sql: `DECLARE @secret varbinary(200) = ENCRYPTBYPASSPHRASE('kluch-2026', N'AN1234567');
SELECT CAST(DECRYPTBYPASSPHRASE('kluch-2026', @secret) AS nvarchar(50)) AS Good,
    CAST(DECRYPTBYPASSPHRASE('ne-tot', @secret) AS nvarchar(50)) AS WrongPassword;` },
      { h: 'Симметричным ключом', write: true, setup: `CREATE MASTER KEY ENCRYPTION BY PASSWORD = N'Dlinnyi-Parol-2026';`, sql: `CREATE CERTIFICATE CertCards WITH SUBJECT = 'Номера паспортов';
CREATE SYMMETRIC KEY KeyCards WITH ALGORITHM = AES_256 ENCRYPTION BY CERTIFICATE CertCards;

OPEN SYMMETRIC KEY KeyCards DECRYPTION BY CERTIFICATE CertCards;
SELECT ENCRYPTBYKEY(KEY_GUID('KeyCards'), N'AN1234567') AS Encrypted;
CLOSE SYMMETRIC KEY KeyCards;` }
    ],
    see: ['hashbytes', 'varbinary', 'pwdcompare'], lesson: 'm29l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/encryptbypassphrase-transact-sql'
  },
  {
    id: 'pwdcompare', cat: 'functions', title: 'PWDENCRYPT, PWDCOMPARE', aka: ['проверить пароль', 'слабые пароли', 'хеш пароля'],
    short: 'Хеш пароля и сравнение пароля с хешем — так администратор ищет слабые пароли',
    syntax: "PWDCOMPARE('пароль', хеш)    -- 1: подходит\nPWDENCRYPT('пароль')         -- устарела",
    examples: [
      { h: 'Подходит ли пароль', sql: `DECLARE @hash varbinary(128) = PWDENCRYPT('Bishkek2026');
SELECT PWDCOMPARE('Bishkek2026', @hash) AS Good, PWDCOMPARE('123456', @hash) AS Bad;` },
      { h: 'Входы с пустым паролем или паролем как имя', write: true, setup: "CREATE LOGIN oldapp WITH PASSWORD = N'oldapp', CHECK_POLICY = OFF;\nCREATE LOGIN otchet WITH PASSWORD = N'Tulpan-7-Ozero';", sql: `SELECT name
FROM sys.sql_logins
WHERE PWDCOMPARE('', password_hash) = 1 OR PWDCOMPARE(name, password_hash) = 1;` }
    ],
    tips: ['Пароли учётных записей своей программы храните не через <code>PWDENCRYPT</code>, а средствами самой программы.', 'Политика паролей Windows (<code>CHECK_POLICY = ON</code> у логина) не даст завести слабый пароль.'],
    see: ['hashbytes', 'encryptbypassphrase'], lesson: 'm29l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/pwdcompare-transact-sql'
  },
  {
    id: 'compress', cat: 'functions', title: 'COMPRESS, DECOMPRESS', aka: ['сжать текст', 'gzip', 'архив в столбце'],
    short: 'Сжимают значение алгоритмом GZIP и распаковывают',
    syntax: 'COMPRESS(выражение)       -- varbinary(max)\nCAST(DECOMPRESS(сжатое) AS nvarchar(max))',
    body: '<p>Подходит для длинных текстов, которые редко читают: журналы, старый JSON. Искать внутри сжатого нельзя. Распаковывать надо в тот же тип, из которого сжимали.</p>',
    examples: [
      { h: 'Сжать и прочитать', noRun: true, sql: `SELECT LogID, COMPRESS(Body) AS Body
INTO LogArchive
FROM Log
WHERE CreatedAt < '20260101';

SELECT CAST(DECOMPRESS(Body) AS nvarchar(max)) AS Body
FROM LogArchive
WHERE LogID = 15;` }
    ],
    tips: ['Сжать таблицу целиком без переделки запросов можно средствами самой таблицы: <code>DATA_COMPRESSION = PAGE</code>.'],
    see: ['varbinary', 'datalength'], since: '2016',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/compress-transact-sql'
  },
  {
    id: 'vector-distance', cat: 'functions', title: 'VECTOR_DISTANCE', aka: ['вектор', 'эмбеддинг', 'поиск по смыслу', 'косинусное расстояние', 'VECTOR_NORM', 'VECTOR_NORMALIZE', 'VECTORPROPERTY'],
    short: 'Расстояние между двумя векторами: чем меньше, тем ближе по смыслу',
    syntax: "VECTOR_DISTANCE('cosine' | 'euclidean' | 'dot', вектор1, вектор2)\n\nVECTOR_NORM(вектор, 'norm1' | 'norm2' | 'norminf')\nVECTOR_NORMALIZE(вектор, 'norm2')\nVECTORPROPERTY(вектор, 'Dimensions' | 'BaseType')",
    params: [
      ['cosine', 'угол между векторами: 0 — одинаковы, 2 — противоположны'],
      ['euclidean', 'обычное расстояние, 0 — одинаковы'],
      ['dot', 'скалярное произведение со знаком минус'],
      ['векторы', 'одной размерности']
    ],
    body: '<p>Нейросеть превращает текст в вектор из сотен чисел. Близкие по смыслу тексты получают близкие векторы. Так ищут «похожие жалобы», даже если в них нет общих слов.</p>',
    examples: [
      { h: 'Пять самых похожих обращений', noRun: true, sql: `DECLARE @q vector(1536) = (SELECT Embedding FROM Complaints WHERE ComplaintID = 15);

SELECT TOP (5) ComplaintID, Txt, VECTOR_DISTANCE('cosine', Embedding, @q) AS Dist
FROM Complaints
WHERE ComplaintID <> 15
ORDER BY Dist;` }
    ],
    see: ['vector', 'contains'], since: '2025',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/vector-distance-transact-sql'
  }
]);
