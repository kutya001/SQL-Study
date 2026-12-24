/* Справочник, раздел «Функции», часть 2: числа, даты, преобразования типов, NULL и выбор значения.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js functions */
DOCS.add([
  /* ---------- числа ---------- */
  {
    id: 'abs-sign', cat: 'functions', title: 'ABS, SIGN', aka: ['модуль числа', 'без минуса', 'знак числа', 'абсолютное значение'],
    short: 'ABS — число без знака, SIGN — только знак: −1, 0 или 1',
    syntax: 'ABS(число)\nSIGN(число)',
    examples: [
      { h: 'Отклонение от среднего', sql: `SELECT TOP (5) FullName, Salary, ABS(Salary - 100000) AS Diff, SIGN(Salary - 100000) AS Side
FROM Employees
ORDER BY Diff, EmployeeID;`, note: 'Ближе всех к 100 000 сомов; Side = −1 — ниже, 1 — выше.' },
      { h: 'Курс вырос или упал', sql: `SELECT RateDate, Rate, SIGN(Rate - LAG(Rate) OVER (ORDER BY RateDate)) AS Direction
FROM CurrencyRates
WHERE Currency = 'USD' AND RateDate >= '20261026'
ORDER BY RateDate;`, note: '1 — вырос, −1 — упал, NULL — сравнить не с чем.' }
    ],
    tips: ['<code>ABS</code> от самого маленького <code>int</code> (−2 147 483 648) даёт ошибку 8115: такого положительного числа в <code>int</code> нет.'],
    see: ['round', 'operators'], lesson: 'm05l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/abs-transact-sql'
  },
  {
    id: 'round', cat: 'functions', title: 'ROUND', aka: ['округлить', 'до копеек', 'до тысяч', 'отбросить дробную часть', 'ОКРУГЛ'],
    short: 'Округляет число до нужного знака; тип при этом не меняет',
    syntax: 'ROUND(число, знаков [, 0 | 1])',
    params: [
      ['знаков', '2 — до сотых, 0 — до целого, −3 — до тысяч'],
      ['третий параметр', '0 или нет — округлить, любое другое число — просто отбросить лишнее']
    ],
    body: '<p>Половина округляется от нуля: 2,5 → 3, −2,5 → −3. Число знаков в типе остаётся прежним: <code>ROUND(12.345, 1)</code> покажет <code>12.300</code>. Чтобы лишние нули исчезли, приведите к типу: <code>CAST(x AS decimal(10, 1))</code> — он тоже округляет.</p>',
    examples: [
      { h: 'До сотых, до тысяч, с отбрасыванием', sql: `SELECT ROUND(1234.567, 2) AS Cents, ROUND(1234.567, 0) AS Whole, ROUND(1234.567, -2) AS Hundreds,
    ROUND(1234.567, 2, 1) AS Cut, CAST(1234.567 AS decimal(10, 1)) AS WithCast;` },
      { h: 'Суммы в тысячах сомов', sql: `SELECT p.ProductName, CAST(SUM(l.Amount) / 1000 AS decimal(12, 0)) AS ThousandSom
FROM Loans l
JOIN LoanProducts p ON p.ProductID = l.ProductID
GROUP BY p.ProductName
ORDER BY ThousandSom DESC;` }
    ],
    tips: ['Сначала сложите, потом округлите. Сумма округлённых строк не равна округлённой сумме.', 'Число <code>748.58</code> в запросе имеет тип <code>decimal(5, 2)</code>, и <code>ROUND(748.58, -3)</code> на сервере упадёт с ошибкой 8115: 1000,00 в такой тип не помещается.'],
    see: ['ceiling-floor', 'cast', 'decimal'], lesson: 'm05l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/round-transact-sql'
  },
  {
    id: 'ceiling-floor', cat: 'functions', title: 'CEILING, FLOOR', aka: ['округлить вверх', 'округлить вниз', 'до большего целого', 'ОКРВВЕРХ', 'ОКРВНИЗ'],
    short: 'Округляют до целого: CEILING — вверх, FLOOR — вниз',
    syntax: 'CEILING(число)\nFLOOR(число)',
    body: '<p>«Вверх» и «вниз» — по числовой прямой: <code>CEILING(-1.2) = -1</code>, <code>FLOOR(-1.2) = -2</code>.</p>',
    examples: [
      { h: 'Сколько страниц по 50 строк', sql: `SELECT COUNT(*) AS RowsCnt, CEILING(COUNT(*) / 50.0) AS Pages
FROM Clients;`, note: 'Делим на 50.0, а не на 50: иначе дробь отбросит само деление.' },
      { h: 'Разложить по ступеням', sql: `SELECT FLOOR(Salary / 50000) * 50000 AS SalaryFrom, COUNT(*) AS Employees
FROM Employees
GROUP BY FLOOR(Salary / 50000)
ORDER BY SalaryFrom;`, note: 'Гистограмма: сколько сотрудников в каждой ступени по 50 000.' }
    ],
    see: ['round', 'operators'], lesson: 'm05l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/ceiling-transact-sql'
  },
  {
    id: 'power-sqrt', cat: 'functions', title: 'POWER, SQRT, SQUARE', aka: ['степень', 'корень', 'квадрат', 'возвести в степень', 'сложный процент'],
    short: 'Степень, квадратный корень, квадрат числа',
    syntax: 'POWER(основание, степень)\nSQRT(число)\nSQUARE(число)',
    params: [
      ['POWER', 'результат того же типа, что и основание. Поэтому <code>POWER(2, -1) = 0</code>, а <code>POWER(2.0, -1) = 0.5</code>'],
      ['SQRT, SQUARE', 'всегда <code>float</code>. Корень из отрицательного числа — ошибка 3623']
    ],
    examples: [
      { h: 'Ежемесячный платёж по кредиту', sql: `SELECT LoanID, Amount, InterestRate, TermMonths,
    CAST(Amount * r.m / (1 - POWER(1 + r.m, -TermMonths)) AS decimal(12, 2)) AS Payment
FROM Loans
CROSS APPLY (SELECT CAST(InterestRate / 1200 AS float) AS m) r
WHERE LoanID IN (7001, 7003, 7007);`, note: 'Аннуитет: месячную ставку переводим во float, иначе округление внутри decimal исказит степень.' },
      { h: 'Тип основания решает всё', sql: `SELECT POWER(2, 10) AS P10, POWER(2, -1) AS IntResult, POWER(2.00, -1) AS DecResult, SQRT(144) AS Root;` }
    ],
    tips: ['Рост в процентах за несколько лет: <code>POWER(конец / начало, 1.0 / лет) - 1</code>. Если пишете <code>1 / лет</code>, целочисленное деление даст 0.', 'Не поместилось в тип основания — ошибка 8115. Приведите основание к <code>float</code>.'],
    see: ['log-exp', 'round', 'float'], lesson: 'm05l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/power-transact-sql'
  },
  {
    id: 'log-exp', cat: 'functions', title: 'LOG, LOG10, EXP', aka: ['логарифм', 'экспонента', 'натуральный логарифм', 'произведение группы'],
    short: 'Логарифмы и экспонента',
    syntax: 'LOG(число [, основание])    -- без основания: натуральный\nLOG10(число)\nEXP(число)',
    params: [
      ['основание', 'целое число. С SQL Server 2012'],
      ['число', 'больше нуля, иначе ошибка 3623']
    ],
    examples: [
      { h: 'За сколько лет удвоится вклад', sql: `SELECT v.Rate, CAST(LOG(2) / LOG(1 + v.Rate / 100) AS decimal(5, 1)) AS Years
FROM (VALUES (8.0), (12.0), (16.0)) v(Rate);` },
      { h: 'Основания и экспонента', sql: `SELECT LOG(8, 2) AS Log2, LOG10(1000) AS Lg, EXP(1) AS E;` }
    ],
    tips: ['До SQL Server 2025 произведение по группе считали так: <code>EXP(SUM(LOG(x)))</code>. Теперь есть <code>PRODUCT</code>.'],
    see: ['power-sqrt', 'product'], lesson: 'm05l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/log-transact-sql'
  },
  {
    id: 'trigonometry', cat: 'functions', title: 'PI, SIN, COS, TAN, RADIANS…', aka: ['тригонометрия', 'синус', 'косинус', 'расстояние между точками', 'ASIN', 'ACOS', 'ATAN', 'ATN2', 'COT', 'DEGREES'],
    short: 'Тригонометрия: углы в радианах, результат float',
    syntax: `PI()
SIN(x)   COS(x)   TAN(x)   COT(x)
ASIN(x)  ACOS(x)  ATAN(x)  ATN2(y, x)
RADIANS(градусы)   DEGREES(радианы)`,
    params: [
      ['RADIANS, DEGREES', 'перевод углов. Возвращают тот же тип, что получили: <code>RADIANS(1)</code> даст 0, пишите <code>RADIANS(1.0)</code>'],
      ['ASIN, ACOS', 'число от −1 до 1, иначе ошибка 3623']
    ],
    examples: [
      { h: 'Расстояние от Бишкека до Оша по прямой', sql: `DECLARE @lat1 float = 42.87, @lon1 float = 74.59, @lat2 float = 40.53, @lon2 float = 72.80;
SELECT CAST(6371 * ACOS(
    SIN(RADIANS(@lat1)) * SIN(RADIANS(@lat2)) +
    COS(RADIANS(@lat1)) * COS(RADIANS(@lat2)) * COS(RADIANS(@lon2 - @lon1))
) AS decimal(6, 1)) AS Km;` },
      { h: 'Градусы и радианы', sql: `SELECT DEGREES(PI()) AS Deg, CAST(RADIANS(180.0) AS decimal(6, 4)) AS Rad,
    ROUND(SIN(RADIANS(30.0)), 4) AS Sin30;` }
    ],
    tips: ['Чаще всего ошибаются с единицами: функции ждут радианы, а координаты записаны в градусах.', 'Для расстояний на карте точнее и проще тип <code>geography</code> и метод <code>STDistance</code>.'],
    see: ['power-sqrt', 'float'],
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/mathematical-functions-transact-sql'
  },
  {
    id: 'rand', cat: 'functions', title: 'RAND', aka: ['случайное число', 'СЛЧИС', 'случайные строки', 'тестовые данные'],
    short: 'Случайное дробное число от 0 до 1',
    syntax: 'RAND([начальное_число])',
    params: [['начальное_число', 'с одним и тем же числом результат всегда одинаковый']],
    body: '<p>В одном запросе <code>RAND()</code> вычисляется один раз, и все строки получают одно и то же число. Чтобы у каждой строки было своё, берут <code>CHECKSUM(NEWID())</code>.</p>',
    examples: [
      { h: 'Одно число на весь запрос', sql: `SELECT TOP (3) BranchID, RAND() AS SameForAll, ABS(CHECKSUM(NEWID())) % 100 AS OwnForEach
FROM Branches
ORDER BY BranchID;` },
      { h: 'Повторяемое', sql: `SELECT RAND(5) AS A, RAND(5) AS B;` }
    ],
    tips: ['Случайные пять строк: <code>SELECT TOP (5) … ORDER BY NEWID()</code>.', 'Для паролей и ключей не годится — берите <code>CRYPT_GEN_RANDOM</code>.'],
    see: ['newid', 'crypt-gen-random', 'checksum'],
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/rand-transact-sql'
  },
  {
    id: 'isnumeric', cat: 'functions', title: 'ISNUMERIC', aka: ['это число', 'проверить число', 'ЕЧИСЛО'],
    short: 'Можно ли превратить строку в какой-нибудь числовой тип: 1 — да, 0 — нет',
    syntax: 'ISNUMERIC(выражение)',
    body: '<div class="warn"><b>Верить нельзя</b>Ответ 1 означает «подойдёт хотя бы один числовой тип». Поэтому функция одобряет <code>\'1e5\'</code>, <code>\'$\'</code>, <code>\'+\'</code> и <code>\'1,5\'</code>, а <code>CAST(… AS int)</code> на них упадёт. Надёжная проверка — <code>TRY_CAST(x AS int) IS NOT NULL</code>.</div>',
    examples: [
      { h: 'Чем отличается от TRY_CAST', sql: `SELECT v.Txt, ISNUMERIC(v.Txt) AS IsNum, TRY_CAST(v.Txt AS int) AS AsInt,
    TRY_CAST(v.Txt AS decimal(10, 2)) AS AsDec
FROM (VALUES ('150'), ('15.5'), ('1e5'), ('abc')) v(Txt);`, note: '1e5 для ISNUMERIC — число, а для int и decimal — нет.' },
      { h: 'Только цифры — через LIKE', sql: `SELECT RowID, RawAmount
FROM ImportRaw
WHERE RawAmount <> '' AND RawAmount NOT LIKE '%[^0-9]%';`, note: 'Строка, в которой нет ни одного символа, кроме цифр.' }
    ],
    see: ['try-cast', 'isdate'], lesson: 'm05l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/isnumeric-transact-sql'
  },
  {
    id: 'greatest-least', cat: 'functions', title: 'GREATEST, LEAST', aka: ['наибольшее из столбцов', 'наименьшее из нескольких', 'максимум в строке', 'больший из двух'],
    short: 'Наибольшее и наименьшее из нескольких значений в одной строке',
    syntax: 'GREATEST(значение1, значение2 [, …])\nLEAST(значение1, значение2 [, …])',
    params: [
      ['значения', 'от 1 до 254. Приводятся к одному типу'],
      ['NULL', 'пропускается. <code>NULL</code> получится, только если пустые все']
    ],
    body: '<p>Не путайте с <code>MAX</code>: он ищет наибольшее в столбце, а <code>GREATEST</code> — среди столбцов одной строки.</p>',
    examples: [
      { h: 'Последнее событие по кредиту', sql: `SELECT TOP (4) LoanID, IssueDate, CloseDate, GREATEST(IssueDate, CloseDate) AS LastEvent
FROM Loans
ORDER BY LoanID;` },
      { h: 'Ограничить число сверху и снизу', sql: `SELECT v.x, LEAST(GREATEST(v.x, 0), 100) AS Limited
FROM (VALUES (-20), (55), (130)) v(x);` }
    ],
    tips: ['До SQL Server 2022: <code>(SELECT MAX(v.x) FROM (VALUES (a), (b), (c)) v(x))</code>.'],
    see: ['min-max', 'values', 'case', 'iif'], lesson: 'm07l2', since: '2022',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/logical-functions-greatest-transact-sql'
  },
  {
    id: 'generate-series', cat: 'functions', title: 'GENERATE_SERIES', aka: ['ряд чисел', 'последовательность чисел', 'календарь', 'список дат'],
    short: 'Таблица с числами от и до — готовый ряд для календаря и пропусков',
    syntax: 'SELECT value\nFROM GENERATE_SERIES(начало, конец [, шаг])',
    params: [
      ['начало, конец', 'числа одного типа: целые или <code>decimal</code>'],
      ['шаг', 'по умолчанию 1, а если начало больше конца — −1. Ноль — ошибка'],
      ['value', 'имя столбца в результате']
    ],
    body: '<p>Нужен уровень совместимости базы 160.</p>',
    examples: [
      { h: 'Календарь на неделю', sql: `SELECT DATEADD(day, s.value, CAST('20260601' AS date)) AS D, COUNT(t.TransactionID) AS Cnt
FROM GENERATE_SERIES(0, 6) s
LEFT JOIN Transactions t ON CAST(t.TransDate AS date) = DATEADD(day, s.value, CAST('20260601' AS date))
GROUP BY s.value
ORDER BY s.value;` },
      { h: 'Пропущенные номера', sql: `SELECT s.value AS MissingID
FROM GENERATE_SERIES(1, 10) s
WHERE NOT EXISTS (SELECT 1 FROM Branches b WHERE b.BranchID = s.value);` }
    ],
    tips: ['Дат функция не принимает: генерируйте числа и прибавляйте их через <code>DATEADD</code>.', 'В старых версиях ряд строят рекурсивным CTE или таблицей чисел.'],
    see: ['recursive-cte', 'dateadd', 'cross-join'], lesson: 'm12l2', since: '2022',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/generate-series-transact-sql'
  },

  /* ---------- даты ---------- */
  {
    id: 'getdate', cat: 'functions', title: 'GETDATE, SYSDATETIME, CURRENT_TIMESTAMP', aka: ['сейчас', 'текущая дата', 'сегодня', 'текущее время', 'ТДАТА', 'GETUTCDATE', 'SYSUTCDATETIME', 'SYSDATETIMEOFFSET', 'CURRENT_DATE'],
    short: 'Текущие дата и время сервера',
    syntax: `GETDATE()              -- datetime, время сервера
CURRENT_TIMESTAMP      -- то же самое по стандарту, без скобок
SYSDATETIME()          -- datetime2(7), точнее
GETUTCDATE()           SYSUTCDATETIME()       -- по Гринвичу (UTC)
SYSDATETIMEOFFSET()    -- со сдвигом часового пояса
CURRENT_DATE           -- только дата, SQL Server 2025`,
    params: [
      ['GETDATE', 'точность 3 миллисекунды'],
      ['SYSDATETIME', 'точность типа — 100 наносекунд'],
      ['…UTC…', 'не зависит от часового пояса сервера. Бишкек — это UTC+6']
    ],
    body: '<p>Время берётся с компьютера, где работает сервер, а не с вашего. В одном запросе <code>GETDATE()</code> возвращает одно значение для всех строк.</p>',
    examples: [
      { h: 'Сейчас и сегодня', sql: `SELECT GETDATE() AS NowValue, CAST(GETDATE() AS date) AS Today, SYSDATETIMEOFFSET() AS WithZone;` },
      { h: 'Операции за последние 90 дней', sql: `SELECT COUNT(*) AS Cnt, MIN(TransDate) AS FirstOne
FROM Transactions
WHERE TransDate >= DATEADD(day, -90, CAST(GETDATE() AS date));`, note: 'CAST AS date отрезает время, поэтому первый день попадает целиком.' }
    ],
    tips: ['Дату «сегодня без времени» в старых версиях получают только через <code>CAST(GETDATE() AS date)</code>.', 'В таблицах, которыми пользуются из разных стран, храните время в UTC, а в местное переводите при показе.'],
    see: ['dateadd', 'datetime2', 'at-time-zone', 'cast'], lesson: 'm06l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/getdate-transact-sql'
  },
  {
    id: 'year-month-day', cat: 'functions', title: 'YEAR, MONTH, DAY', aka: ['год из даты', 'номер месяца', 'число месяца', 'ГОД', 'МЕСЯЦ', 'ДЕНЬ'],
    short: 'Год, номер месяца и число из даты',
    syntax: 'YEAR(дата)\nMONTH(дата)\nDAY(дата)',
    examples: [
      { h: 'Выдачи по годам', sql: `SELECT YEAR(IssueDate) AS LoanYear, COUNT(*) AS Loans, SUM(Amount) AS Total
FROM Loans
GROUP BY YEAR(IssueDate)
ORDER BY LoanYear;` },
      { h: 'Дни рождения в марте', sql: `SELECT TOP (5) LastName, FirstName, DAY(BirthDate) AS D
FROM Clients
WHERE MONTH(BirthDate) = 3
ORDER BY D, LastName;` }
    ],
    tips: ['В <code>WHERE</code> по большой таблице вместо <code>YEAR(TransDate) = 2026</code> пишите <code>TransDate &gt;= \'20260101\' AND TransDate &lt; \'20270101\'</code>: сможет работать индекс.', 'Группировка только по <code>MONTH</code> сложит январи разных лет.'],
    see: ['datepart', 'datename', 'datetrunc'], lesson: 'm06l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/year-transact-sql'
  },
  {
    id: 'datepart', cat: 'functions', title: 'DATEPART', aka: ['часть даты', 'квартал', 'неделя', 'день недели', 'час', 'номер дня в году', 'DATEFIRST', '@@DATEFIRST'],
    short: 'Любая часть даты числом: квартал, неделя, день недели, час',
    syntax: 'DATEPART(часть, дата)',
    params: [
      ['year, quarter, month', 'год, квартал 1–4, месяц'],
      ['day, dayofyear', 'число месяца, номер дня в году'],
      ['week, iso_week', 'номер недели. <code>iso_week</code> — по международному правилу: неделя с понедельника, первая — та, где первый четверг года'],
      ['weekday', 'день недели 1–7. С какого дня считать, решает <code>SET DATEFIRST</code>; в английском языке сеанса — с воскресенья'],
      ['hour, minute, second', 'часы 0–23, минуты, секунды'],
      ['millisecond, microsecond, nanosecond', 'доли секунды'],
      ['tzoffset', 'сдвиг часового пояса в минутах']
    ],
    examples: [
      { h: 'Операции по часам дня', sql: `SELECT DATEPART(hour, TransDate) AS H, COUNT(*) AS Cnt
FROM Transactions
GROUP BY DATEPART(hour, TransDate)
ORDER BY H;` },
      { h: 'День недели без зависимости от настроек', sql: `SET DATEFIRST 1;
SELECT DATEPART(weekday, TransDate) AS Wd, COUNT(*) AS Cnt
FROM Transactions
WHERE TransDate >= '20260901' AND TransDate < '20261001'
GROUP BY DATEPART(weekday, TransDate)
ORDER BY Wd;`, note: 'SET DATEFIRST 1 — неделя с понедельника. Действует до конца сеанса.' }
    ],
    tips: ['Нельзя менять <code>DATEFIRST</code>? Понедельник = 1 при любой настройке: <code>(DATEPART(weekday, D) + @@DATEFIRST - 2) % 7 + 1</code>.', 'Для отчётов по неделям берите <code>iso_week</code>, а год — от четверга этой недели: 1 января может относиться к 53-й неделе прошлого года.'],
    see: ['datename', 'year-month-day', 'datetrunc'], lesson: 'm06l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/datepart-transact-sql'
  },
  {
    id: 'datename', cat: 'functions', title: 'DATENAME', aka: ['название месяца', 'название дня недели', 'месяц словом', 'по-русски'],
    short: 'Часть даты текстом: «март», «воскресенье»',
    syntax: 'DATENAME(часть, дата)',
    params: [
      ['часть', 'те же слова, что в <code>DATEPART</code>. Словами получаются только <code>month</code> и <code>weekday</code>, остальное — число в виде текста'],
      ['язык', 'берётся из сеанса: <code>SET LANGUAGE Russian</code>']
    ],
    examples: [
      { h: 'По-русски и по-английски', sql: `SELECT DATENAME(month, '20260315') AS M, DATENAME(weekday, '20260315') AS W;
SET LANGUAGE Russian;
SELECT DATENAME(month, '20260315') AS M, DATENAME(weekday, '20260315') AS W;` },
      { h: 'Не меняя язык сеанса', sql: `SELECT DISTINCT FORMAT(IssueDate, 'MMMM', 'ru-RU') AS MonthName, MONTH(IssueDate) AS M
FROM Loans
WHERE IssueDate >= '20260101'
ORDER BY M;` }
    ],
    tips: ['Сортируйте по номеру месяца, а не по названию: иначе август встанет раньше января.', '<code>SET LANGUAGE</code> меняет и порядок дня и месяца при чтении дат из текста, и первый день недели.'],
    see: ['datepart', 'format'], lesson: 'm06l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/datename-transact-sql'
  },
  {
    id: 'dateadd', cat: 'functions', title: 'DATEADD', aka: ['прибавить дни', 'сдвинуть дату', 'месяц назад', 'через год', 'ДАТАМЕС', 'первое число месяца'],
    short: 'Сдвигает дату на заданное число дней, месяцев, часов',
    syntax: 'DATEADD(часть, сколько, дата)',
    params: [
      ['часть', '<code>year</code>, <code>quarter</code>, <code>month</code>, <code>day</code>, <code>week</code>, <code>hour</code>, <code>minute</code>, <code>second</code>…'],
      ['сколько', 'целое число. Отрицательное — назад, дробная часть отбрасывается'],
      ['результат', 'тот же тип, что у даты. Для даты-строки — <code>datetime</code>']
    ],
    body: '<p>Если в новом месяце нет такого числа, берётся последний день: 31 января плюс месяц — 28 февраля. Поэтому сдвиг туда и обратно может не вернуть исходную дату.</p>',
    examples: [
      { h: 'Дата последнего платежа', sql: `SELECT TOP (4) LoanID, IssueDate, TermMonths, DATEADD(month, TermMonths, IssueDate) AS LastPayment
FROM Loans
WHERE Status = N'Активен'
ORDER BY LoanID;` },
      { h: 'Границы месяца', sql: `DECLARE @d date = '20260315';
SELECT DATEFROMPARTS(YEAR(@d), MONTH(@d), 1) AS MonthStart,
    DATEADD(month, 1, DATEFROMPARTS(YEAR(@d), MONTH(@d), 1)) AS NextMonth,
    DATEADD(month, -1, DATEFROMPARTS(YEAR(@d), MONTH(@d), 1)) AS PrevMonth;` }
    ],
    tips: ['К <code>date</code> нельзя прибавить число: <code>IssueDate + 30</code> — ошибка 206. Только <code>DATEADD</code>.', 'Не заворачивайте столбец: <code>WHERE TransDate &gt;= DATEADD(day, -30, @today)</code>, а не <code>WHERE DATEADD(day, 30, TransDate) &gt;= @today</code>.'],
    see: ['datediff', 'eomonth', 'getdate', 'datetrunc'], lesson: 'm06l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/dateadd-transact-sql'
  },
  {
    id: 'datediff', cat: 'functions', title: 'DATEDIFF, DATEDIFF_BIG', aka: ['разница дат', 'сколько дней прошло', 'возраст', 'РАЗНДАТ', 'количество месяцев'],
    short: 'Сколько границ дня, месяца или года между двумя датами',
    syntax: 'DATEDIFF(часть, начало, конец)\nDATEDIFF_BIG(часть, начало, конец)    -- ответ bigint',
    params: [
      ['часть', 'единица: <code>day</code>, <code>month</code>, <code>year</code>, <code>hour</code>, <code>second</code>…'],
      ['начало, конец', 'если конец раньше начала, ответ отрицательный'],
      ['DATEDIFF_BIG', 'с SQL Server 2016. Нужен для миллисекунд: в <code>int</code> их помещается меньше 25 дней']
    ],
    body: '<div class="warn"><b>Считаются границы, а не полные периоды</b><code>DATEDIFF(year, \'20251231\', \'20260101\')</code> = 1, хотя прошёл один день. Для возраста и полных лет нужна поправка.</div>',
    examples: [
      { h: 'Срок закрытия кредита', sql: `SELECT TOP (4) LoanID, IssueDate, CloseDate,
    DATEDIFF(day, IssueDate, CloseDate) AS Days, DATEDIFF(month, IssueDate, CloseDate) AS Months
FROM Loans
WHERE CloseDate IS NOT NULL
ORDER BY LoanID;` },
      { h: 'Возраст в полных годах', sql: `DECLARE @today date = '20260601';
SELECT TOP (4) LastName, BirthDate,
    DATEDIFF(year, BirthDate, @today)
      - CASE WHEN DATEADD(year, DATEDIFF(year, BirthDate, @today), BirthDate) > @today THEN 1 ELSE 0 END AS Age
FROM Clients
ORDER BY ClientID;`, note: 'Отнимаем год, если день рождения ещё не наступил.' }
    ],
    tips: ['Полные часы: <code>DATEDIFF(minute, a, b) / 60</code>, а не <code>DATEDIFF(hour, …)</code>.', 'Границей недели всегда считается воскресенье, <code>SET DATEFIRST</code> на <code>DATEDIFF</code> не влияет.', 'Слишком много единиц для <code>int</code> — ошибка 535.'],
    see: ['dateadd', 'datepart', 'err-535'], lesson: 'm06l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/datediff-transact-sql'
  },
  {
    id: 'datetrunc', cat: 'functions', title: 'DATETRUNC', aka: ['начало месяца', 'начало квартала', 'обрезать дату', 'округлить дату вниз'],
    short: 'Обрезает дату до начала года, квартала, месяца, недели, часа',
    syntax: 'DATETRUNC(часть, дата)',
    params: [
      ['часть', '<code>year</code>, <code>quarter</code>, <code>month</code>, <code>day</code>, <code>week</code>, <code>iso_week</code>, <code>hour</code>, <code>minute</code>, <code>second</code>…'],
      ['week', 'начало недели по <code>DATEFIRST</code>. <code>iso_week</code> — всегда понедельник'],
      ['результат', 'тот же тип, что у исходной даты']
    ],
    examples: [
      { h: 'Обороты по месяцам', sql: `SELECT CAST(DATETRUNC(month, TransDate) AS date) AS MonthStart, COUNT(*) AS Cnt, SUM(Amount) AS Total
FROM Transactions
WHERE TransDate >= '20260601' AND Status = N'Проведена'
GROUP BY DATETRUNC(month, TransDate)
ORDER BY MonthStart;` },
      { h: 'Разные начала', sql: `DECLARE @d date = '20260520';
SELECT DATETRUNC(year, @d) AS Y, DATETRUNC(quarter, @d) AS Q, DATETRUNC(month, @d) AS M,
    DATETRUNC(iso_week, @d) AS W;` }
    ],
    tips: ['До SQL Server 2022: <code>DATEFROMPARTS(YEAR(d), MONTH(d), 1)</code> или <code>DATEADD(month, DATEDIFF(month, 0, d), 0)</code>.', 'Для равных отрезков (15 минут, 2 недели) есть <code>DATE_BUCKET</code>.'],
    see: ['date-bucket', 'eomonth', 'datepart', 'group-by'], lesson: 'm06l1', since: '2022',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/datetrunc-transact-sql'
  },
  {
    id: 'date-bucket', cat: 'functions', title: 'DATE_BUCKET', aka: ['интервалы по 15 минут', 'корзины времени', 'по две недели'],
    short: 'Начало отрезка времени заданной ширины, в который попадает дата',
    syntax: 'DATE_BUCKET(часть, ширина, дата [, начало_отсчёта])',
    params: [
      ['ширина', 'сколько единиц в отрезке: <code>minute, 15</code> — четверть часа'],
      ['начало_отсчёта', 'от какой точки нарезать. По умолчанию 1 января 1900 года, понедельник'],
      ['дата', 'не строка: приведите к <code>date</code> или <code>datetime2</code>']
    ],
    examples: [
      { h: 'Операции по 6 часов', sql: `SELECT DATE_BUCKET(hour, 6, TransDate) AS Slot, COUNT(*) AS Cnt
FROM Transactions
WHERE TransDate >= '20261026' AND TransDate < '20261028'
GROUP BY DATE_BUCKET(hour, 6, TransDate)
ORDER BY Slot;` },
      { h: 'По две недели от начала года', sql: `SELECT DATE_BUCKET(week, 2, IssueDate, CAST('20260105' AS date)) AS Period, COUNT(*) AS Loans
FROM Loans
WHERE IssueDate >= '20260105'
GROUP BY DATE_BUCKET(week, 2, IssueDate, CAST('20260105' AS date))
ORDER BY Period;` }
    ],
    tips: ['Недели от начала отсчёта по умолчанию начинаются с понедельника: 1 января 1900 года — понедельник.', 'До SQL Server 2022 четверть часа считали так: <code>DATEADD(minute, DATEDIFF(minute, 0, d) / 15 * 15, 0)</code>.'],
    see: ['datetrunc', 'group-by'], since: '2022',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/date-bucket-transact-sql'
  },
  {
    id: 'eomonth', cat: 'functions', title: 'EOMONTH', aka: ['конец месяца', 'последний день месяца', 'КОНМЕСЯЦА', 'сколько дней в месяце'],
    short: 'Последний день месяца',
    syntax: 'EOMONTH(дата [, на_сколько_месяцев_сдвинуть])',
    params: [['сдвиг', '1 — конец следующего месяца, −1 — конец прошлого']],
    examples: [
      { h: 'Конец этого, прошлого и число дней', sql: `DECLARE @d date = '20260215';
SELECT EOMONTH(@d) AS ThisMonth, EOMONTH(@d, -1) AS PrevMonth, DAY(EOMONTH(@d)) AS DaysInMonth,
    DATEADD(day, 1, EOMONTH(@d, -1)) AS FirstDay;` },
      { h: 'Курс на последний день каждого месяца', sql: `SELECT RateDate, Rate
FROM CurrencyRates
WHERE Currency = 'USD' AND RateDate = EOMONTH(RateDate) AND RateDate >= '20260101'
ORDER BY RateDate;`, note: 'Если конец месяца выпал на выходной, курса на этот день нет, и месяц пропущен.' }
    ],
    tips: ['Возвращает <code>date</code> без времени. Условие <code>TransDate &lt;= EOMONTH(@d)</code> потеряет операции последнего дня: пишите <code>&lt; DATEADD(day, 1, EOMONTH(@d))</code>.'],
    see: ['dateadd', 'datetrunc', 'datefromparts'], lesson: 'm06l2', since: '2012',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/eomonth-transact-sql'
  },
  {
    id: 'datefromparts', cat: 'functions', title: 'DATEFROMPARTS и другие …FROMPARTS', aka: ['собрать дату', 'дата из года месяца дня', 'ДАТА', 'DATETIME2FROMPARTS', 'DATETIMEFROMPARTS', 'TIMEFROMPARTS', 'SMALLDATETIMEFROMPARTS', 'DATETIMEOFFSETFROMPARTS'],
    short: 'Собирают дату или время из чисел',
    syntax: `DATEFROMPARTS(год, месяц, день)
DATETIME2FROMPARTS(год, месяц, день, час, минута, секунда, доли, знаков)
DATETIMEFROMPARTS(год, месяц, день, час, минута, секунда, миллисекунды)
SMALLDATETIMEFROMPARTS(год, месяц, день, час, минута)
TIMEFROMPARTS(час, минута, секунда, доли, знаков)
DATETIMEOFFSETFROMPARTS(год, …, доли, сдвиг_часов, сдвиг_минут, знаков)`,
    params: [
      ['доли, знаков', 'дробная часть секунды и сколько в ней цифр: <code>5, 1</code> — это 0,5 секунды'],
      ['неверные числа', '30 февраля — ошибка 289'],
      ['NULL', 'любая часть <code>NULL</code> — результат <code>NULL</code>']
    ],
    examples: [
      { h: 'День рождения в этом году', sql: `SELECT TOP (4) LastName, BirthDate,
    DATEFROMPARTS(2026, MONTH(BirthDate), DAY(BirthDate)) AS Birthday2026
FROM Clients
WHERE NOT (MONTH(BirthDate) = 2 AND DAY(BirthDate) = 29)
ORDER BY ClientID;`, note: 'Родившихся 29 февраля исключили: в 2026 году такого дня нет, и функция остановила бы запрос.' },
      { h: 'Дата и время', sql: `SELECT DATETIME2FROMPARTS(2026, 3, 15, 14, 30, 0, 0, 0) AS Dt, TIMEFROMPARTS(9, 5, 0, 0, 0) AS T;` }
    ],
    tips: ['Склейка <code>CAST(@y AS varchar) + \'-\' + …</code> зависит от языка сеанса, а <code>DATEFROMPARTS</code> — нет.'],
    see: ['dateadd', 'eomonth', 'date', 'datetime2'], lesson: 'm06l1', since: '2012',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/datefromparts-transact-sql'
  },
  {
    id: 'isdate', cat: 'functions', title: 'ISDATE', aka: ['это дата', 'проверить дату', 'правильная дата'],
    short: 'Можно ли превратить строку в datetime: 1 — да, 0 — нет',
    syntax: 'ISDATE(строка)',
    body: '<p>Проверяет старый тип <code>datetime</code>: дата раньше 1753 года — уже 0. Ответ зависит от языка сеанса: <code>\'15/03/2026\'</code> для русского — дата, для английского — нет. Надёжнее <code>TRY_CONVERT</code> со стилем: и проверка, и готовое значение.</p>',
    examples: [
      { h: 'ISDATE и TRY_CONVERT', sql: `SELECT RowID, RawDate, ISDATE(RawDate) AS IsD,
    COALESCE(TRY_CONVERT(date, RawDate, 23), TRY_CONVERT(date, RawDate, 104),
        TRY_CONVERT(date, RawDate, 112)) AS D
FROM ImportRaw
WHERE RawDate IS NOT NULL AND RowID <= 11;`, note: 'COALESCE пробует форматы по очереди и берёт первый подошедший.' },
      { h: 'Зависит от языка сеанса', sql: `SELECT ISDATE('15.03.2026') AS InEnglish;
SET LANGUAGE Russian;
SELECT ISDATE('15.03.2026') AS InRussian;` }
    ],
    see: ['try-cast', 'convert', 'isnumeric'], lesson: 'm06l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/isdate-transact-sql'
  },
  {
    id: 'at-time-zone', cat: 'functions', title: 'AT TIME ZONE, SWITCHOFFSET', aka: ['часовой пояс', 'перевести в местное время', 'UTC в Бишкек', 'TODATETIMEOFFSET', 'CURRENT_TIMEZONE', 'CURRENT_TIMEZONE_ID', 'летнее время'],
    short: 'Переводят время между часовыми поясами',
    syntax: `дата AT TIME ZONE 'имя пояса'                          -- объявить, что это время такого пояса
дата AT TIME ZONE 'UTC' AT TIME ZONE 'имя пояса'      -- перевести из UTC

SWITCHOFFSET(datetimeoffset, '+03:00')                 -- тот же момент с другим сдвигом
TODATETIMEOFFSET(дата, '+06:00')                       -- приписать сдвиг
CURRENT_TIMEZONE()   CURRENT_TIMEZONE_ID()             -- пояс сервера, SQL Server 2022`,
    params: [
      ['имя пояса', 'из Windows: <code>\'Central Asia Standard Time\'</code> (UTC+6), <code>\'Russian Standard Time\'</code> (Москва), <code>\'UTC\'</code>. Полный список — <code>sys.time_zone_info</code>'],
      ['дата без сдвига', '<code>AT TIME ZONE</code> только приписывает пояс, часы не меняет'],
      ['datetimeoffset', 'часы пересчитываются в новый пояс']
    ],
    examples: [
      { h: 'Из UTC в бишкекское время', sql: `SELECT v.Utc,
    v.Utc AT TIME ZONE 'UTC' AT TIME ZONE 'Central Asia Standard Time' AS Bishkek,
    CAST(v.Utc AT TIME ZONE 'UTC' AT TIME ZONE 'Central Asia Standard Time' AS datetime2(0)) AS LocalTime
FROM (VALUES (CAST('2026-03-15T20:30:00' AS datetime2(0)))) v(Utc);`, note: 'Дата сменилась: в UTC ещё 15 марта, в Бишкеке уже 16-е.' },
      { h: 'Тот же момент в Москве', sql: `DECLARE @bishkek datetime2(0) = '2026-03-15T14:30:00';
SELECT SWITCHOFFSET(TODATETIMEOFFSET(@bishkek, '+06:00'), '+03:00') AS Moscow;` }
    ],
    tips: ['<code>AT TIME ZONE</code> знает про летнее время, <code>SWITCHOFFSET</code> — нет: сдвиг указываете вы.', 'В <code>WHERE</code> переводите параметр, а не столбец.'],
    see: ['getdate', 'datetimeoffset'], lesson: 'm06l1', since: '2016',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/at-time-zone-transact-sql'
  },

  /* ---------- преобразования ---------- */
  {
    id: 'cast', cat: 'functions', title: 'CAST', aka: ['преобразовать тип', 'привести к типу', 'число в текст', 'текст в число', 'убрать время из даты'],
    short: 'Превращает значение в другой тип',
    syntax: 'CAST(выражение AS тип[(размер)])',
    params: [
      ['varchar без размера', 'в <code>CAST</code> это 30 символов, при объявлении столбца или переменной — 1. Всегда указывайте размер'],
      ['число → меньше знаков', 'в <code>decimal</code> округляется, в <code>int</code> дробная часть отбрасывается'],
      ['текст → короче', 'лишнее молча обрезается: <code>CAST(\'abcdef\' AS varchar(3))</code> = <code>abc</code>'],
      ['текст → число', 'не получилось — ошибка 245 или 8114. Без ошибки — <code>TRY_CAST</code>']
    ],
    body: '<p>Стандартная запись, работает в любой базе данных. Когда важен вид даты в тексте, берут <code>CONVERT</code>: у него есть номер стиля.</p>',
    examples: [
      { h: 'Частые случаи', sql: `SELECT CAST('150' AS int) + 1 AS TextToInt, CAST(7 AS decimal(10, 2)) / 2 AS Division,
    CAST(2.75 AS decimal(5, 1)) AS Rounded, CAST(2.75 AS int) AS Cut,
    CAST('2026-03-15 14:30' AS date) AS OnlyDate;` },
      { h: 'Дни из даты со временем', sql: `SELECT CAST(TransDate AS date) AS D, COUNT(*) AS Cnt
FROM Transactions
WHERE TransDate >= '20261026'
GROUP BY CAST(TransDate AS date)
ORDER BY D;` }
    ],
    tips: ['Преобразование столбца в условии мешает индексу. Исключение — <code>CAST(столбец AS date)</code>: сервер умеет превратить его в диапазон.', 'Дату из текста пишите как <code>\'20260315\'</code>: этот вид понимается одинаково при любом языке.'],
    see: ['convert', 'try-cast', 'conversions', 'format', 'err-245', 'err-8114'], lesson: 'm05l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/cast-and-convert-transact-sql'
  },
  {
    id: 'convert', cat: 'functions', title: 'CONVERT и стили даты', aka: ['номер стиля', 'дата в текст', 'формат даты 104', 'dd.mm.yyyy', 'стиль 120', 'CONVERT(varchar'],
    short: 'Превращает значение в другой тип, с номером стиля для дат, денег и двоичных данных',
    syntax: 'CONVERT(тип[(размер)], выражение [, стиль])',
    params: [
      ['стиль', 'вид даты в тексте: и когда дату пишут, и когда читают из текста'],
      ['100 + n', 'год из четырёх цифр. Без сотни (4 вместо 104) — из двух']
    ],
    body: `<table><tr><th>Стиль</th><th>Вид</th><th>Где встречается</th></tr>
<tr><td><b>104</b></td><td>15.03.2026</td><td>Кыргызстан, Россия, Германия</td></tr>
<tr><td><b>120</b></td><td>2026-03-15 14:05:09</td><td>обмен между программами</td></tr>
<tr><td><b>121</b></td><td>2026-03-15 14:05:09.123</td><td>то же с миллисекундами</td></tr>
<tr><td><b>23</b></td><td>2026-03-15</td><td>только дата</td></tr>
<tr><td><b>112</b></td><td>20260315</td><td>самый надёжный для чтения</td></tr>
<tr><td><b>126</b></td><td>2026-03-15T14:05:09.123</td><td>ISO 8601: JSON, XML</td></tr>
<tr><td>127</td><td>2026-03-15T14:05:09.123Z</td><td>ISO 8601 с часовым поясом</td></tr>
<tr><td>101</td><td>03/15/2026</td><td>США: сначала месяц</td></tr>
<tr><td>102</td><td>2026.03.15</td><td>ANSI</td></tr>
<tr><td>103</td><td>15/03/2026</td><td>Британия, Франция</td></tr>
<tr><td>105</td><td>15-03-2026</td><td>Италия</td></tr>
<tr><td>106</td><td>15 Mar 2026</td><td>месяц буквами, зависит от языка</td></tr>
<tr><td>107</td><td>Mar 15, 2026</td><td>то же, сначала месяц</td></tr>
<tr><td>108</td><td>14:05:09</td><td>только время</td></tr>
<tr><td>114</td><td>14:05:09:123</td><td>время с миллисекундами</td></tr>
<tr><td>110, 111</td><td>03-15-2026, 2026/03/15</td><td>США, Япония</td></tr>
<tr><td>0, 100</td><td>Mar 15 2026 2:05PM</td><td>стиль по умолчанию для datetime</td></tr>
<tr><td>109, 113</td><td>Mar 15 2026 2:05:09:123PM, 15 Mar 2026 14:05:09:123</td><td>полный вид</td></tr></table>
<p><b>Деньги</b> (<code>money</code>): 0 — <code>4235.98</code>, 1 — <code>4,235.98</code>, 2 — <code>4235.9819</code>. <b>Двоичные данные</b>: 1 — текст с <code>0x</code> впереди, 2 — без него. <b>float</b>: 3 — все значащие цифры, без потерь (с SQL Server 2016).</p>`,
    examples: [
      { h: 'Дата в текст', sql: `DECLARE @d datetime = '2026-03-15T14:05:09.123';
SELECT CONVERT(varchar(10), @d, 104) AS S104, CONVERT(varchar(19), @d, 120) AS S120,
    CONVERT(varchar(8), @d, 112) AS S112, CONVERT(varchar(5), @d, 108) AS HourMin;`, note: 'Короткий varchar отрезает лишнее: varchar(5) от 14:05:09 оставил часы и минуты.' },
      { h: 'Текст в дату', sql: `SELECT CONVERT(date, '15.03.2026', 104) AS Rus, CONVERT(date, '03/15/2026', 101) AS Usa;` },
      { h: 'Двоичные данные', sql: `SELECT CONVERT(varchar(20), 0x1F2A, 1) AS WithPrefix, CONVERT(varchar(20), 0x1F2A, 2) AS NoPrefix;` }
    ],
    tips: ['Строка <code>\'15.03.2026\'</code> без стиля читается по языку сеанса: в английском будет ошибка 242 или 241, а <code>\'03.04.2026\'</code> молча станет 4 марта. Указывайте стиль.', 'Не храните и не сортируйте даты текстом: 01.12.2025 окажется раньше 15.03.2025.'],
    see: ['cast', 'format', 'try-cast', 'isdate', 'err-241', 'err-242'], lesson: 'm06l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/cast-and-convert-transact-sql'
  },
  {
    id: 'try-cast', cat: 'functions', title: 'TRY_CAST, TRY_CONVERT', aka: ['безопасное преобразование', 'без ошибки', 'проверить число', 'найти плохие данные'],
    short: 'То же, что CAST и CONVERT, но вместо ошибки возвращают NULL',
    syntax: 'TRY_CAST(выражение AS тип)\nTRY_CONVERT(тип, выражение [, стиль])',
    body: '<p>Не ловят только преобразование, запрещённое вообще, например <code>int</code> в <code>xml</code>: там остаётся ошибка 529.</p>',
    examples: [
      { h: 'Найти строки, которые не загрузятся', sql: `SELECT RowID, RawAmount
FROM ImportRaw
WHERE RawAmount <> '' AND TRY_CAST(RawAmount AS decimal(12, 2)) IS NULL;` },
      { h: 'Сложить то, что удалось прочитать', sql: `SELECT COUNT(*) AS RowsCnt, COUNT(TRY_CAST(RawAmount AS decimal(12, 2))) AS Good,
    SUM(TRY_CAST(RawAmount AS decimal(12, 2))) AS Total
FROM ImportRaw;` }
    ],
    tips: ['<code>NULL</code> в ответе может значить и «не получилось», и «было пусто». Различайте: <code>WHERE Txt IS NOT NULL AND TRY_CAST(…) IS NULL</code>.', 'Не заглушайте ошибки в отчёте молча: посчитайте отброшенные строки и покажите их число.'],
    see: ['cast', 'convert', 'parse', 'isnumeric'], lesson: 'm05l1', since: '2012',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/try-cast-transact-sql'
  },
  {
    id: 'parse', cat: 'functions', title: 'PARSE, TRY_PARSE', aka: ['прочитать дату по-русски', 'сумма с запятой', 'текст в число с языком'],
    short: 'Читают дату или число из текста по правилам языка: «15 марта 2026», «1 234,56»',
    syntax: "PARSE('текст' AS тип [USING 'язык'])\nTRY_PARSE('текст' AS тип [USING 'язык'])    -- NULL вместо ошибки",
    params: [
      ['тип', 'только числа и даты'],
      ["USING 'ru-RU'", 'чьи правила. Без него — язык сеанса']
    ],
    body: '<p>Работают через .NET и заметно медленнее, чем <code>CONVERT</code>. На большой загрузке берите их только для строк, которые не прочитались иначе.</p>',
    examples: [
      { h: 'По-русски', sql: `SELECT PARSE(N'15 марта 2026' AS date USING 'ru-RU') AS D,
    PARSE('2000,75' AS decimal(10, 2) USING 'ru-RU') AS N;` },
      { h: 'Разобрать файл', sql: `SELECT RowID, RawDate, TRY_PARSE(RawDate AS date USING 'ru-RU') AS D
FROM ImportRaw
WHERE RawDate IS NOT NULL AND RowID <= 8;` }
    ],
    see: ['try-cast', 'convert', 'format'], lesson: 'm06l3', since: '2012',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/parse-transact-sql'
  },

  /* ---------- NULL и выбор значения ---------- */
  {
    id: 'isnull', cat: 'functions', title: 'ISNULL', aka: ['заменить NULL', 'если пусто', 'ноль вместо пустого', 'NVL', 'IFNULL'],
    short: 'Возвращает запасное значение, если первое — NULL',
    syntax: 'ISNULL(значение, запасное)',
    params: [
      ['тип результата', 'берётся у первого параметра. Длинное запасное значение обрежется под него']
    ],
    examples: [
      { h: 'Ноль вместо пустого', sql: `SELECT p.ProductName, ISNULL(SUM(l.Amount), 0) AS Issued
FROM LoanProducts p
LEFT JOIN Loans l ON l.ProductID = p.ProductID AND l.IssueDate >= '20260901'
GROUP BY p.ProductName
ORDER BY Issued DESC, p.ProductName;` },
      { h: 'Обрезанный текст', sql: `DECLARE @code varchar(3);
SELECT ISNULL(@code, 'нет данных') AS WithIsNull, COALESCE(@code, 'нет данных') AS WithCoalesce;`, note: 'ISNULL подогнал текст под varchar(3), COALESCE — нет.' }
    ],
    tips: ['Не пишите <code>WHERE ISNULL(Email, \'\') = \'\'</code>: функция вокруг столбца мешает индексу. Лучше <code>WHERE Email IS NULL OR Email = \'\'</code>.', 'Не путайте с условием <code>IS NULL</code>: одно заменяет, другое проверяет.'],
    see: ['coalesce', 'is-null', 'nullif'], lesson: 'm04l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/isnull-transact-sql'
  },
  {
    id: 'coalesce', cat: 'functions', title: 'COALESCE', aka: ['первое непустое', 'несколько запасных вариантов', 'заменить NULL'],
    short: 'Возвращает первое значение, которое не NULL',
    syntax: 'COALESCE(значение1, значение2 [, …])',
    params: [
      ['тип результата', 'самый «старший» из типов всех параметров. Число и текст вместе — риск ошибки 245'],
      ['все NULL', 'вернётся <code>NULL</code>']
    ],
    body: '<p>Стандартная функция, есть во всех базах. По сути — короткая запись <code>CASE WHEN a IS NOT NULL THEN a WHEN b IS NOT NULL THEN b … END</code>.</p>',
    examples: [
      { h: 'Любой доступный контакт', sql: `SELECT TOP (5) ClientID, LastName, COALESCE(Email, Phone, N'нет контактов') AS Contact
FROM Clients
WHERE Phone IS NULL OR Email IS NULL
ORDER BY ClientID DESC;` },
      { h: 'Когда кредит закрыт или закроется', sql: `SELECT TOP (4) LoanID, CloseDate, COALESCE(CloseDate, DATEADD(month, TermMonths, IssueDate)) AS EndDate
FROM Loans
ORDER BY LoanID;` }
    ],
    tips: ['Подзапрос внутри <code>COALESCE</code> может выполниться дважды. Для подзапроса лучше <code>ISNULL</code> или <code>OUTER APPLY</code>.', '<code>COALESCE(NULL, NULL)</code> из одних констант — ошибка 4127: сервер не знает тип.'],
    see: ['isnull', 'nullif', 'case', 'precedence'], lesson: 'm04l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/coalesce-transact-sql'
  },
  {
    id: 'nullif', cat: 'functions', title: 'NULLIF', aka: ['деление на ноль', 'превратить в NULL', 'пустая строка в NULL'],
    short: 'Возвращает NULL, если два значения равны, иначе — первое',
    syntax: 'NULLIF(значение, чему_равно)',
    examples: [
      { h: 'Деление без ошибки', sql: `SELECT b.BranchName,
    COUNT(l.LoanID) AS Loans,
    SUM(CASE WHEN l.Status = N'Просрочен' THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(l.LoanID), 0) AS OverduePct
FROM Branches b
LEFT JOIN Employees e ON e.BranchID = b.BranchID
LEFT JOIN Loans l ON l.EmployeeID = e.EmployeeID
GROUP BY b.BranchName
ORDER BY b.BranchName;`, note: 'У филиала без кредитов делитель стал NULL, и вместо ошибки 8134 получилось пустое значение.' },
      { h: 'Пустая строка — тоже «нет данных»', sql: `SELECT RowID, RawPhone, ISNULL(NULLIF(RawPhone, ''), 'нет телефона') AS Phone
FROM ImportRaw
WHERE RowID IN (5, 6, 7);` }
    ],
    tips: ['Работает и для чисел, и для текста, и для дат: <code>NULLIF(EndDate, \'19000101\')</code> уберёт «нулевые» даты из старой программы.'],
    see: ['isnull', 'coalesce', 'operators', 'err-8134'], lesson: 'm04l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/nullif-transact-sql'
  },
  {
    id: 'iif', cat: 'functions', title: 'IIF', aka: ['ЕСЛИ', 'да или нет', 'короткий CASE'],
    short: 'Одно из двух значений в зависимости от условия, как ЕСЛИ в Excel',
    syntax: 'IIF(условие, если_верно, если_нет)',
    body: '<p>Короткая запись <code>CASE WHEN условие THEN a ELSE b END</code>. Если условие «неизвестно» из-за <code>NULL</code>, вернётся второе значение.</p>',
    examples: [
      { h: 'Признак', sql: `SELECT TOP (5) AccountNumber, Balance, IIF(Balance > 0, N'есть деньги', N'пусто') AS State
FROM Accounts
ORDER BY AccountID;` },
      { h: 'Внутри SUM', sql: `SELECT ClientType, COUNT(*) AS Clients, SUM(IIF(Email IS NULL, 1, 0)) AS NoEmail
FROM Clients
GROUP BY ClientType;` }
    ],
    tips: ['Больше двух вариантов — пишите <code>CASE</code>: вложенные <code>IIF</code> трудно читать.', 'Вторым и третьим нельзя поставить одно лишь <code>NULL</code> в оба места: сервер не узнает тип.'],
    see: ['case', 'choose', 'isnull'], lesson: 'm07l1', since: '2012',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/logical-functions-iif-transact-sql'
  },
  {
    id: 'choose', cat: 'functions', title: 'CHOOSE', aka: ['выбрать по номеру', 'ВЫБОР', 'название месяца по номеру'],
    short: 'Возвращает значение из списка по номеру',
    syntax: 'CHOOSE(номер, значение1, значение2 [, …])',
    params: [['номер', 'счёт с единицы. Вне списка — <code>NULL</code>, дробная часть отбрасывается']],
    examples: [
      { h: 'Квартал словами', sql: `SELECT CHOOSE(DATEPART(quarter, IssueDate), N'I квартал', N'II квартал', N'III квартал', N'IV квартал') AS Q,
    COUNT(*) AS Loans
FROM Loans
WHERE IssueDate >= '20250101' AND IssueDate < '20260101'
GROUP BY DATEPART(quarter, IssueDate)
ORDER BY DATEPART(quarter, IssueDate);` },
      { h: 'День недели по-русски', sql: `SELECT TOP (4) IssueDate,
    CHOOSE((DATEPART(weekday, IssueDate) + @@DATEFIRST - 2) % 7 + 1,
        N'пн', N'вт', N'ср', N'чт', N'пт', N'сб', N'вс') AS Wd
FROM Loans
ORDER BY LoanID;`, note: 'Выражение внутри даёт 1 для понедельника при любой настройке DATEFIRST.' }
    ],
    tips: ['Список длиннее пяти-шести значений лучше держать в таблице или в <code>VALUES</code>: его проще проверить и исправить.'],
    see: ['case', 'iif', 'values'], lesson: 'm07l1', since: '2012',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/logical-functions-choose-transact-sql'
  }
]);
