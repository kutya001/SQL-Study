/* Справочник, раздел «Запросы SELECT», часть 1: предложения запроса, условия, операторы.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js select */
DOCS.add([
  {
    id: 'select-order', cat: 'select', order: 2, title: 'Порядок выполнения SELECT', aka: ['логический порядок запроса', 'что выполняется раньше', 'почему псевдоним не виден'],
    short: 'В каком порядке сервер обрабатывает части запроса — и почему псевдоним не работает в WHERE',
    syntax: `-- пишем так                -- выполняется в таком порядке
SELECT DISTINCT TOP (n)    -- 5. SELECT   6. DISTINCT   8. TOP
FROM   … JOIN … ON         -- 1. FROM, JOIN, APPLY
WHERE  …                   -- 2. WHERE
GROUP BY …                 -- 3. GROUP BY
HAVING …                   -- 4. HAVING
ORDER BY …;                -- 7. ORDER BY`,
    body: `<p>Это логический порядок: он объясняет, какие имена и строки видны на каждом шаге. Внутри сервер может переставить работу, но результат обязан совпасть с этим порядком.</p>
<ul><li>Псевдоним из <code>SELECT</code> появляется на пятом шаге. Поэтому в <code>WHERE</code>, <code>GROUP BY</code> и <code>HAVING</code> его ещё нет, а в <code>ORDER BY</code> он уже есть.</li>
<li><code>WHERE</code> работает до группировки, поэтому <code>SUM</code> и <code>COUNT</code> в нём запрещены. Для них есть <code>HAVING</code>.</li>
<li>Оконные функции считаются на шаге <code>SELECT</code>, уже после <code>HAVING</code>. Отобрать строки по их результату можно только снаружи — через CTE или подзапрос.</li></ul>`,
    examples: [
      { h: 'Псевдоним в ORDER BY работает', sql: `SELECT FullName, Salary * 12 AS YearSalary
FROM Employees
WHERE Salary * 12 > 2000000
ORDER BY YearSalary DESC;`, note: 'В WHERE выражение пришлось повторить: столбца YearSalary на этом шаге ещё нет.' },
      { h: 'А в WHERE — ошибка', expectError: true, sql: `SELECT FullName, Salary * 12 AS YearSalary
FROM Employees
WHERE YearSalary > 2000000;` },
      { h: 'Отбор по оконной функции — через CTE', sql: `WITH r AS (
    SELECT FullName, BranchID, Salary,
        ROW_NUMBER() OVER (PARTITION BY BranchID ORDER BY Salary DESC) AS rn
    FROM Employees
)
SELECT BranchID, FullName, Salary
FROM r
WHERE rn = 1
ORDER BY BranchID;`, note: 'Самый высокий оклад в каждом филиале.' }
    ],
    tips: ['Не хочется повторять длинное выражение — вычислите его в <code>CROSS APPLY (VALUES (…)) v(имя)</code> или в CTE: тогда имя будет видно и в <code>WHERE</code>.'],
    see: ['select', 'where', 'having', 'cte', 'apply'], lesson: 'm08l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-transact-sql'
  },
  {
    id: 'from', cat: 'select', order: 3, title: 'FROM', aka: ['откуда брать данные', 'источник строк', 'таблица запроса', 'имя из трёх частей'],
    short: 'Называет источник строк: таблицу, представление, подзапрос, функцию или соединение таблиц',
    syntax: `FROM [база.][схема.]таблица [AS] псевдоним
    [JOIN таблица2 [AS] псевдоним2 ON условие …]

FROM (подзапрос) AS псевдоним
FROM функция(параметры) AS псевдоним
FROM таблица TABLESAMPLE (n PERCENT)`,
    params: [
      ['база.схема.таблица', 'полное имя. Схема по умолчанию обычно <code>dbo</code>. Базу указывают, когда таблица лежит в другой базе этого же сервера'],
      ['псевдоним', 'короткое имя таблицы внутри запроса. Если псевдоним задан, старое имя в этом запросе не работает'],
      ['(подзапрос) AS имя', 'производная таблица. Псевдоним обязателен, у каждого столбца должно быть имя'],
      ['TABLESAMPLE', 'примерная доля страниц таблицы — быстрый взгляд на огромную таблицу. Число строк каждый раз разное']
    ],
    body: '<p><code>FROM</code> выполняется первым. Всё, что ниже — <code>WHERE</code>, <code>GROUP BY</code>, <code>SELECT</code>, — видит только те таблицы и столбцы, которые здесь названы.</p>',
    examples: [
      { h: 'Таблица с псевдонимом', sql: `SELECT c.LastName, c.FirstName, c.City
FROM dbo.Clients AS c
WHERE c.ClientType = N'ИП'
ORDER BY c.LastName;` },
      { h: 'Подзапрос вместо таблицы', sql: `SELECT t.City, t.Clients
FROM (
    SELECT City, COUNT(*) AS Clients
    FROM Clients
    GROUP BY City
) AS t
WHERE t.Clients > 10
ORDER BY t.Clients DESC;`, note: 'Скобки посчитали клиентов по городам, внешний запрос отобрал крупные.' },
      { h: 'Быстрая выборка из большой таблицы', sql: `SELECT *
FROM Transactions TABLESAMPLE (1 PERCENT);`, note: 'Сервер берёт целые случайные страницы, поэтому каждый раз приходит разное число строк, а на маленькой таблице может прийти и ноль. В тренажёре это всегда первый процент строк.' }
    ],
    tips: ['Пишите схему: <code>dbo.Clients</code>. Так сервер не гадает, чью таблицу вы имели в виду.', 'Старую запись через запятую <code>FROM A, B WHERE A.ID = B.ID</code> оставьте прошлому: забытое условие молча перемножит таблицы.', 'Подсказки в <code>FROM</code>, например <code>WITH (NOLOCK)</code>, описаны отдельно.'],
    see: ['join', 'subquery', 'apply', 'nolock', 'identifiers', 'err-208'], lesson: 'm01l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/from-transact-sql'
  },
  {
    id: 'where', cat: 'select', order: 4, title: 'WHERE', aka: ['отобрать строки', 'фильтр', 'условие', 'где'],
    short: 'Оставляет строки, для которых условие верно',
    syntax: 'SELECT столбцы\nFROM таблица\nWHERE условие [AND | OR условие …]',
    params: [
      ['=, <>, <, >, <=, >=', 'сравнение'],
      ['BETWEEN a AND b', 'от a до b, границы входят'],
      ['IN (…)', 'одно из списка или из подзапроса'],
      ['LIKE \'шаблон\'', 'поиск по части текста'],
      ['IS NULL', 'значение не заполнено'],
      ['EXISTS (…)', 'подзапрос нашёл хотя бы одну строку']
    ],
    body: `<p>Условие даёт один из трёх ответов: верно, неверно или неизвестно. Неизвестно получается при сравнении с <code>NULL</code>. В результат попадают только строки с ответом «верно».</p>
<p>Работает и в <code>UPDATE</code>, и в <code>DELETE</code>. Там забытый <code>WHERE</code> изменит всю таблицу.</p>`,
    examples: [
      { h: 'Два условия сразу', sql: `SELECT AccountNumber, Currency, Balance
FROM Accounts
WHERE Currency = 'USD' AND Balance > 5000
ORDER BY Balance DESC;` },
      { h: 'Период по дате и времени', sql: `SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total
FROM Transactions
WHERE TransDate >= '20260301' AND TransDate < '20260401'
  AND Status = N'Проведена';`, note: 'Правая граница — начало следующего месяца, строго меньше. Так не теряются операции последнего дня.' }
    ],
    tips: ['Не заворачивайте столбец в функцию: <code>WHERE YEAR(TransDate) = 2026</code> заставит сервер прочитать всю таблицу, а границы дат позволят взять индекс.', 'Условие на правую таблицу <code>LEFT JOIN</code> ставьте в <code>ON</code>. В <code>WHERE</code> оно выбросит строки без пары.', 'Нельзя: псевдоним из <code>SELECT</code> и <code>SUM</code> / <code>COUNT</code>. Для итогов по группам есть <code>HAVING</code>.'],
    see: ['and-or-not', 'comparison', 'between', 'in', 'like', 'is-null', 'having'], lesson: 'm03l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/where-transact-sql'
  },
  {
    id: 'comparison', cat: 'select', title: '=, <>, <, >, <=, >=', aka: ['операторы сравнения', 'больше', 'меньше', 'не равно', '!=', 'равно'],
    short: 'Сравнивают два значения',
    syntax: `a = b        -- равно
a <> b       -- не равно (то же самое: a != b)
a <  b       a <= b
a >  b       a >= b`,
    params: [
      ['<> и !=', 'одно и то же. <code>&lt;&gt;</code> — запись из стандарта SQL'],
      ['!<, !>', '«не меньше» и «не больше». Нестандартные, вместо них пишите <code>&gt;=</code> и <code>&lt;=</code>']
    ],
    body: `<p>Если с одной из сторон <code>NULL</code>, ответ «неизвестно», и строка не попадёт в результат. Это касается и <code>&lt;&gt;</code>.</p>
<p>Строки сравниваются по правилам сортировки базы (collation). В обычной русской базе регистр не важен: <code>N'ош' = N'Ош'</code>. Пробелы в конце не учитываются.</p>`,
    examples: [
      { h: 'Не равно теряет NULL', sql: `SELECT
    SUM(CASE WHEN Category = N'Продукты' THEN 1 ELSE 0 END) AS Food,
    SUM(CASE WHEN Category <> N'Продукты' THEN 1 ELSE 0 END) AS NotFood,
    SUM(CASE WHEN Category IS NULL THEN 1 ELSE 0 END) AS NoCategory
FROM Transactions;`, note: 'Операции без категории не попали ни в «продукты», ни в «не продукты». Их надо считать отдельно.' },
      { h: 'Дата и регистр', sql: `SELECT TOP (5) LastName, City, RegistrationDate
FROM Clients
WHERE City = N'ОШ' AND RegistrationDate >= '20250101'
ORDER BY RegistrationDate;` }
    ],
    tips: ['Число сравнивайте с числом, а текст с текстом. <code>AccountNumber = 123</code> заставит сервер переводить каждый номер счёта в число: медленно и может закончиться ошибкой.', 'Нужно сравнить так, чтобы <code>NULL</code> считался обычным значением, — берите <code>IS DISTINCT FROM</code>.'],
    see: ['where', 'is-null', 'is-distinct-from', 'collation'], lesson: 'm03l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/comparison-operators-transact-sql'
  },
  {
    id: 'and-or-not', cat: 'select', title: 'AND, OR, NOT', aka: ['и', 'или', 'не', 'логические операторы', 'несколько условий', 'приоритет операторов'],
    short: 'Соединяют условия: «и», «или», «не»',
    syntax: 'условие1 AND условие2     -- верны оба\nусловие1 OR условие2      -- верно хотя бы одно\nNOT условие               -- наоборот',
    params: [
      ['Порядок', 'сначала <code>NOT</code>, потом <code>AND</code>, потом <code>OR</code>. Скобки меняют порядок'],
      ['NULL и AND', '«неизвестно» AND «неверно» = неверно, «неизвестно» AND «верно» = неизвестно'],
      ['NULL и OR', '«неизвестно» OR «верно» = верно, «неизвестно» OR «неверно» = неизвестно'],
      ['NOT и NULL', 'NOT «неизвестно» — тоже «неизвестно»']
    ],
    body: '<p>Главная ловушка — смесь <code>AND</code> и <code>OR</code> без скобок. <code>A OR B AND C</code> сервер понимает как <code>A OR (B AND C)</code>.</p>',
    examples: [
      { h: 'Скобки меняют ответ', sql: `SELECT
    SUM(CASE WHEN City = N'Ош' OR City = N'Узген' AND ClientType = N'ИП' THEN 1 ELSE 0 END) AS WithoutBrackets,
    SUM(CASE WHEN (City = N'Ош' OR City = N'Узген') AND ClientType = N'ИП' THEN 1 ELSE 0 END) AS WithBrackets
FROM Clients;`, note: 'Нужны были предприниматели из двух городов. Без скобок пришли все жители Оша.' },
      { h: 'NOT перед скобкой', sql: `SELECT City, COUNT(*) AS Clients
FROM Clients
WHERE NOT (City = N'Бишкек' OR City = N'Ош')
GROUP BY City
ORDER BY Clients DESC;` }
    ],
    tips: ['Есть и <code>AND</code>, и <code>OR</code> — ставьте скобки всегда, даже если порядок и так верный. Следующему читателю не придётся вспоминать правила.', 'Несколько <code>OR</code> по одному столбцу короче записать через <code>IN</code>.', 'Не рассчитывайте, что левое условие проверится раньше правого. Порядок выбирает сервер.'],
    see: ['where', 'in', 'operators'], lesson: 'm03l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/logical-operators-transact-sql'
  },
  {
    id: 'in', cat: 'select', title: 'IN, NOT IN', aka: ['в списке', 'одно из', 'входит в список', 'не входит'],
    short: 'Проверяет, есть ли значение в списке или в результате подзапроса',
    syntax: 'выражение [NOT] IN (значение1, значение2, …)\nвыражение [NOT] IN (SELECT один_столбец FROM …)',
    params: [
      ['список', 'значения через запятую, того же типа, что и столбец'],
      ['подзапрос', 'ровно один столбец']
    ],
    body: '<div class="warn"><b>NOT IN и NULL</b>Если в списке или в подзапросе есть хотя бы один <code>NULL</code>, <code>NOT IN</code> не вернёт ни одной строки. Сервер не может сказать «точно не равно» про неизвестное значение.</div>',
    examples: [
      { h: 'Список', sql: `SELECT LastName, FirstName, City
FROM Clients
WHERE City IN (N'Нарын', N'Талас')
ORDER BY City, LastName;` },
      { h: 'Подзапрос', sql: `SELECT ClientID, LastName, FirstName
FROM Clients
WHERE ClientID IN (SELECT ClientID FROM Loans WHERE Status = N'Просрочен')
ORDER BY LastName;` },
      { h: 'Ловушка NOT IN', sql: `SELECT
    (SELECT COUNT(*) FROM Employees
     WHERE EmployeeID NOT IN (SELECT ManagerID FROM Employees)) AS Wrong,
    (SELECT COUNT(*) FROM Employees
     WHERE EmployeeID NOT IN (SELECT ManagerID FROM Employees WHERE ManagerID IS NOT NULL)) AS Correct;`, note: 'Ищем сотрудников без подчинённых. У председателя нет начальника, его ManagerID — NULL, и первый вариант вернул ноль.' }
    ],
    tips: ['Для подзапроса надёжнее <code>NOT EXISTS</code>: он с <code>NULL</code> не ошибается.', 'Тысячи значений в скобках — плохая идея: запрос может не разобраться (ошибки 8623 и 8632). Положите их в таблицу и соединитесь с ней.'],
    see: ['exists', 'any-all', 'where', 'and-or-not'], lesson: 'm03l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/in-transact-sql'
  },
  {
    id: 'between', cat: 'select', title: 'BETWEEN', aka: ['между', 'диапазон', 'от и до', 'период'],
    short: 'Проверяет, что значение лежит в диапазоне; обе границы входят',
    syntax: 'выражение [NOT] BETWEEN начало AND конец\n\n-- то же самое\nвыражение >= начало AND выражение <= конец',
    params: [['начало, конец', 'границы того же типа. Начало должно быть не больше конца, иначе не подойдёт ни одна строка']],
    body: `<p>Для целых чисел и столбцов типа <code>date</code> удобен. Со столбцом, где есть время, опасен: <code>'20260331'</code> — это полночь, и операции 31 марта в течение дня не попадут.</p>`,
    examples: [
      { h: 'Числа', sql: `SELECT FullName, Salary
FROM Employees
WHERE Salary BETWEEN 100000 AND 200000
ORDER BY Salary;` },
      { h: 'Даты без времени', sql: `SELECT LoanID, IssueDate, Amount
FROM Loans
WHERE IssueDate BETWEEN '20260301' AND '20260331'
ORDER BY IssueDate;` },
      { h: 'Потерянный последний день', sql: `SELECT
    SUM(CASE WHEN TransDate BETWEEN '20260301' AND '20260331' THEN 1 ELSE 0 END) AS WithBetween,
    SUM(CASE WHEN TransDate >= '20260301' AND TransDate < '20260401' THEN 1 ELSE 0 END) AS Correct
FROM Transactions;`, note: 'В TransDate есть время, поэтому BETWEEN потерял почти весь день 31 марта.' }
    ],
    tips: ['Для дат со временем пишите <code>&gt;= начало AND &lt; следующий день</code>.', 'Буквы: <code>BETWEEN N\'А\' AND N\'В\'</code> не возьмёт «Васильева»: это слово больше, чем одна буква «В».'],
    see: ['where', 'datetime', 'comparison'], lesson: 'm03l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/between-transact-sql'
  },
  {
    id: 'like', cat: 'select', title: 'LIKE', aka: ['похоже на', 'поиск по части слова', 'содержит', 'начинается с', 'шаблон', 'ESCAPE', 'процент'],
    short: 'Ищет текст по шаблону: начинается, содержит, заканчивается',
    syntax: "выражение [NOT] LIKE 'шаблон' [ESCAPE 'символ']",
    params: [
      ['%', 'любое количество любых символов, в том числе ноль'],
      ['_', 'ровно один любой символ'],
      ['[абв], [0-9]', 'один символ из набора или диапазона'],
      ['[^0-9]', 'один символ, которого нет в наборе'],
      ["ESCAPE '!'", 'символ после <code>!</code> — обычный, а не подстановочный']
    ],
    body: '<p>Русский шаблон пишите с <code>N</code>: <code>LIKE N\'%мат%\'</code>. Большие и маленькие буквы в обычной базе не различаются: это решает сортировка (collation).</p>',
    examples: [
      { h: 'Начинается с…', sql: `SELECT LastName, FirstName
FROM Clients
WHERE LastName LIKE N'Аб%'
ORDER BY LastName;` },
      { h: 'Набор символов', sql: `SELECT RowID, RawPhone
FROM ImportRaw
WHERE RawPhone LIKE '%[^0-9+]%';`, note: 'Телефоны, где есть что-то кроме цифр и плюса: пробелы, скобки, дефисы.' },
      { h: 'Найти сам знак процента', sql: `SELECT v.Txt
FROM (VALUES (N'Скидка 10%'), (N'Скидка 10 сомов'), (N'100% оплата')) v(Txt)
WHERE v.Txt LIKE N'%10!%%' ESCAPE '!';` }
    ],
    tips: ['Шаблон с <code>%</code> в начале не может использовать индекс и читает всю таблицу. <code>N\'Аб%\'</code> — может.', 'Чтобы искать саму скобку, пишите <code>[[]</code>, а подчёркивание — <code>[_]</code>.', 'Для поиска слов в больших текстах есть полнотекстовый индекс и <code>CONTAINS</code>, для сложных шаблонов в SQL Server 2025 — <code>REGEXP_LIKE</code>.'],
    see: ['patindex', 'charindex', 'contains', 'where'], lesson: 'm03l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/like-transact-sql'
  },
  {
    id: 'is-null', cat: 'select', title: 'IS NULL', aka: ['пусто', 'не заполнено', 'IS NOT NULL', 'проверка на null'],
    short: 'Проверяет, что значения нет',
    syntax: 'выражение IS NULL\nвыражение IS NOT NULL',
    body: '<p><code>NULL</code> значит «неизвестно». Сравнивать с ним через <code>=</code> бесполезно: ответ всегда «неизвестно», и строка не попадёт в результат. Поэтому для пустых значений есть отдельная проверка.</p><p>Пустая строка <code>\'\'</code> и ноль — это не <code>NULL</code>, а обычные значения.</p>',
    examples: [
      { h: 'Клиенты без почты', sql: `SELECT TOP (5) ClientID, LastName, Phone
FROM Clients
WHERE Email IS NULL
ORDER BY ClientID;` },
      { h: 'Почему не = NULL', sql: `SELECT
    (SELECT COUNT(*) FROM Clients WHERE Email = NULL) AS WithEquals,
    (SELECT COUNT(*) FROM Clients WHERE Email IS NULL) AS WithIsNull;` }
    ],
    tips: ['Нужно найти и незаполненные, и пустые строки: <code>WHERE Phone IS NULL OR Phone = \'\'</code>.', 'Чтобы подставить что-то вместо <code>NULL</code>, есть <code>ISNULL</code> и <code>COALESCE</code>.'],
    see: ['isnull', 'coalesce', 'is-distinct-from', 'null-type'], lesson: 'm04l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/is-null-transact-sql'
  },
  {
    id: 'is-distinct-from', cat: 'select', title: 'IS DISTINCT FROM', aka: ['сравнить с учётом NULL', 'IS NOT DISTINCT FROM', 'изменилось ли значение'],
    short: 'Сравнивает два значения, считая NULL обычным значением',
    syntax: 'a IS DISTINCT FROM b        -- отличаются\na IS NOT DISTINCT FROM b    -- одинаковы, в том числе оба NULL',
    params: [
      ['10 и NULL', '<code>IS DISTINCT FROM</code> — верно, а обычное <code>&lt;&gt;</code> даёт «неизвестно»'],
      ['NULL и NULL', '<code>IS NOT DISTINCT FROM</code> — верно, а обычное <code>=</code> даёт «неизвестно»']
    ],
    body: '<p>Нужен там, где ищут отличия: сверка двух таблиц, условие «обновлять, только если что-то поменялось». Ответ всегда «верно» или «неверно», третьего варианта нет.</p>',
    examples: [
      { h: 'Операции не из категории «Продукты», включая пустые', sql: `SELECT
    SUM(CASE WHEN Category <> N'Продукты' THEN 1 ELSE 0 END) AS Usual,
    SUM(CASE WHEN Category IS DISTINCT FROM N'Продукты' THEN 1 ELSE 0 END) AS WithNull
FROM Transactions;` },
      { h: 'Все сочетания', sql: `SELECT v.a, v.b,
    CASE WHEN v.a = v.b THEN N'да' ELSE N'нет или неизвестно' END AS Equal,
    CASE WHEN v.a IS NOT DISTINCT FROM v.b THEN N'да' ELSE N'нет' END AS NotDistinct
FROM (VALUES (1, 1), (1, 2), (1, NULL), (NULL, NULL)) v(a, b);` }
    ],
    tips: ['До SQL Server 2022 то же самое пишут так: <code>NOT EXISTS (SELECT a INTERSECT SELECT b)</code> — «отличаются».'],
    see: ['comparison', 'is-null', 'intersect-except'], lesson: 'm04l1', since: '2022',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/is-distinct-from-transact-sql'
  },
  {
    id: 'exists', cat: 'select', title: 'EXISTS', aka: ['существует', 'есть хотя бы одна', 'NOT EXISTS', 'чего нет', 'без счетов'],
    short: 'Проверяет, нашёл ли подзапрос хотя бы одну строку',
    syntax: 'WHERE [NOT] EXISTS (\n    SELECT 1\n    FROM другая_таблица d\n    WHERE d.ключ = t.ключ\n)',
    params: [
      ['подзапрос', 'обычно связан с внешней строкой условием <code>WHERE</code>. Что перечислено в его <code>SELECT</code>, не важно: пишут <code>1</code> или <code>*</code>']
    ],
    body: '<p>Сервер останавливается на первой найденной строке. Поэтому <code>EXISTS</code> не размножает строки, как <code>JOIN</code>, и обычно быстрее, чем <code>COUNT(*) &gt; 0</code>.</p><p><code>NULL</code> его не путает: ответ всегда «верно» или «неверно».</p>',
    examples: [
      { h: 'Клиенты с валютным счётом', sql: `SELECT c.ClientID, c.LastName, c.City
FROM Clients c
WHERE EXISTS (
    SELECT 1 FROM Accounts a
    WHERE a.ClientID = c.ClientID AND a.Currency = 'EUR'
)
ORDER BY c.LastName;`, note: 'Клиент с двумя счетами в евро показан один раз.' },
      { h: 'Чего нет: сотрудники без подчинённых', sql: `SELECT e.FullName, e.Position
FROM Employees e
WHERE NOT EXISTS (SELECT 1 FROM Employees s WHERE s.ManagerID = e.EmployeeID)
  AND e.BranchID = 1
ORDER BY e.FullName;` }
    ],
    tips: ['Забыли связь <code>d.ключ = t.ключ</code> — условие станет одинаковым для всех строк, и вернётся либо всё, либо ничего.', '«Есть в одной таблице и нет в другой» — всегда <code>NOT EXISTS</code>, а не <code>NOT IN</code>.'],
    see: ['in', 'subquery', 'left-join', 'any-all'], lesson: 'm10l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/exists-transact-sql'
  },
  {
    id: 'any-all', cat: 'select', title: 'ANY, SOME, ALL', aka: ['любой', 'каждый', 'больше всех', 'больше любого'],
    short: 'Сравнивает значение с каждым значением из подзапроса',
    syntax: 'выражение оператор ANY (подзапрос)    -- верно хотя бы для одного (SOME — то же самое)\nвыражение оператор ALL (подзапрос)    -- верно для всех',
    params: [
      ['оператор', '<code>=</code>, <code>&lt;&gt;</code>, <code>&lt;</code>, <code>&gt;</code>, <code>&lt;=</code>, <code>&gt;=</code>'],
      ['= ANY', 'то же, что <code>IN</code>'],
      ['<> ALL', 'то же, что <code>NOT IN</code>, с той же ловушкой <code>NULL</code>']
    ],
    body: '<p>Если подзапрос ничего не вернул, <code>ALL</code> даёт «верно», а <code>ANY</code> — «неверно».</p>',
    examples: [
      { h: 'Больше всех в другом филиале', sql: `SELECT FullName, BranchID, Salary
FROM Employees
WHERE Salary > ALL (SELECT Salary FROM Employees WHERE BranchID = 4)
ORDER BY Salary DESC;` },
      { h: 'Привычнее — через MAX', sql: `SELECT FullName, BranchID, Salary
FROM Employees
WHERE Salary > (SELECT MAX(Salary) FROM Employees WHERE BranchID = 4)
ORDER BY Salary DESC;`, note: 'Ответ тот же, а читается проще.' }
    ],
    tips: ['В чужом коде встречается редко. В своём чаще берут <code>IN</code>, <code>EXISTS</code>, <code>MAX</code> и <code>MIN</code>.', 'Разница: если подзапрос пуст, <code>&gt; ALL</code> вернёт все строки, а <code>&gt; (SELECT MAX(…))</code> — ни одной.'],
    see: ['in', 'exists', 'subquery'], lesson: 'm10l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/all-transact-sql'
  },
  {
    id: 'operators', cat: 'select', title: '+, -, *, /, %', aka: ['арифметика', 'арифметические операторы', 'сложение', '+ - * / %', 'деление', 'остаток', 'целочисленное деление', 'процент', 'приоритет операторов', 'математические операторы'],
    short: 'Арифметика в запросе; целое, делённое на целое, даёт целое',
    syntax: 'a + b    a - b    a * b\na / b    -- деление\na % b    -- остаток от деления\n-a       -- смена знака',
    params: [
      ['int / int', 'дробная часть отбрасывается: <code>7 / 2 = 3</code>'],
      ['7 % 2', 'остаток: 1. Удобно проверять чётность и делить строки на порции'],
      ['деление на 0', 'ошибка 8134'],
      ['NULL', 'любое действие с <code>NULL</code> даёт <code>NULL</code>'],
      ['Порядок', '<code>~</code> → <code>* / %</code> → <code>+ -</code> и битовые → сравнения → <code>NOT</code> → <code>AND</code> → <code>OR</code>, <code>BETWEEN</code>, <code>IN</code>, <code>LIKE</code> и присваивание']
    ],
    body: '<p>Чтобы получить дробь из целых чисел, сделайте одно из них дробным: <code>7 * 1.0 / 2</code> или <code>CAST(7 AS decimal(10, 2)) / 2</code>.</p><p>Плюс между строками склеивает их. Для старого типа <code>datetime</code> работает и сложение с числом дней: <code>GETDATE() + 1</code>, но с <code>date</code> и <code>datetime2</code> так нельзя — берите <code>DATEADD</code>.</p>',
    examples: [
      { h: 'Целое и дробное деление', sql: `SELECT 7 / 2 AS IntDiv, 7 % 2 AS Remainder, 7 * 1.0 / 2 AS DecDiv, 7 / 2.0 AS DecDiv2, 100 + NULL AS WithNull;` },
      { h: 'Доля без деления на ноль', sql: `SELECT City,
    COUNT(*) AS Clients,
    SUM(CASE WHEN Email IS NOT NULL THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0) AS EmailPct
FROM Clients
GROUP BY City
ORDER BY EmailPct DESC;`, note: 'NULLIF превращает ноль в NULL, и вместо ошибки получится пустое значение.' },
        { h: 'Проценты: целые и настоящие',
          sql: `SELECT City,
       COUNT(*) * 100 / 220 AS WrongPct,
       CAST(COUNT(*) * 100.0 / 220 AS decimal(5, 2)) AS RightPct
FROM Clients
GROUP BY City
ORDER BY RightPct DESC;` }
    ],
    tips: ['Проценты считайте как <code>100.0 * часть / целое</code>: точка в <code>100.0</code> спасает от целочисленного деления.', 'Сумма целых не поместилась в <code>int</code> — будет ошибка 8115. Переведите столбец в <code>bigint</code> до сложения.'],
    see: ['nullif', 'round', 'bitwise', 'operator-precedence', 'compound-assignment', 'concat-operator', 'set-arithabort', 'err-8134', 'err-8115'], lesson: 'm05l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/arithmetic-operators-transact-sql'
  },
  {
    id: 'concat-operator', cat: 'select', title: 'Склейка строк: + и ||', aka: ['склеить строки', '+ со строками', '||', 'сцепить', 'соединить текст', 'сложение строк'],
    short: 'Соединяют строки в одну. Чем отличаются от CONCAT',
    syntax: "строка1 + строка2\nстрока1 || строка2        -- SQL Server 2025\nпеременная += строка       -- дописать в конец",
    params: [
      ['||', 'то же, что плюс, в записи стандарта SQL. Появился в SQL Server 2025'],
      ['+=', 'дописать в конец переменной или столбца']
    ],
    body: '<p>Для отчётов удобнее функции <code>CONCAT</code> и <code>CONCAT_WS</code>.</p><table><tr><th></th><th>+</th><th>CONCAT</th></tr><tr><td>Если часть NULL</td><td>весь результат NULL</td><td>NULL считается пустой строкой</td></tr><tr><td>Число внутри</td><td>ошибка 245: нужен CAST</td><td>само станет текстом</td></tr><tr><td>Разделитель</td><td>пишете сами</td><td><code>CONCAT_WS</code> поставит и пропустит NULL</td></tr></table>',
    examples: [
        { h: 'Клиент без отчества',
          sql: `SELECT ClientID,
       LastName + N' ' + FirstName + N' ' + MiddleName AS ByPlus,
       CONCAT(LastName, N' ', FirstName, N' ', MiddleName) AS ByConcat,
       CONCAT_WS(N' ', LastName, FirstName, MiddleName) AS ByConcatWs
FROM Clients
WHERE ClientID IN (5, 6);`,
          note: 'У клиента 6 отчество <code>NULL</code>: плюс потерял всё имя.' },
      { h: 'Число нужно перевести в текст', sql: `SELECT TOP (3)
    N'Кредит № ' + CAST(LoanID AS nvarchar(10)) + N' на ' + CAST(TermMonths AS nvarchar(5)) + N' мес.' AS Title
FROM Loans
ORDER BY LoanID;` },
        { h: 'Число и дата внутри текста',
          sql: `SELECT TOP (3) CONCAT(N'Кредит ', LoanID, N' от ', CONVERT(varchar(10), IssueDate, 104), N': ', Amount, N' сом') AS Line
FROM Loans
ORDER BY IssueDate DESC;`,
          note: 'Без <code>CONVERT</code> дата попала бы в текст как 2026-10-16.' }
    ],
    tips: ['Склейка двух <code>nvarchar(n)</code> обрежется на 4000 символах. Нужно длиннее — приведите первую часть к <code>nvarchar(max)</code>.', 'Собрать список из многих строк таблицы — <code>STRING_AGG</code>.'],
    see: ['concat', 'concat-ws', 'string-agg', 'list-in-string', 'compound-assignment', 'cast', 'err-245'], lesson: 'm05l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/string-concatenation-transact-sql'
  },
  {
    id: 'bitwise', cat: 'select', title: '&, |, ^, ~', aka: ['битовые операторы', 'побитовые операторы', 'битовая маска', 'побитовое и', 'флаги', 'маска', 'сдвиг битов', 'BIT_COUNT', 'LEFT_SHIFT', 'GET_BIT', 'SET_BIT'],
    short: 'Работают с отдельными битами числа — для столбцов, где в одном числе спрятано несколько признаков',
    syntax: `a & b      -- И: биты, которые есть в обоих
a | b      -- ИЛИ: биты, которые есть хотя бы в одном
a ^ b      -- исключающее ИЛИ
~a         -- все биты наоборот

-- функции SQL Server 2022
BIT_COUNT(число)            GET_BIT(число, номер)      SET_BIT(число, номер [, 0])
LEFT_SHIFT(число, сдвиг)    RIGHT_SHIFT(число, сдвиг)  -- или << и >>`,
    params: [
      ['Status & 4 = 4', 'проверка: включён ли признак со значением 4'],
      ['Status | 4', 'включить признак'],
      ['Status & ~4', 'выключить признак'],
      ['BIT_COUNT', 'сколько битов равно 1'],
      ['GET_BIT, SET_BIT', 'прочитать или установить бит. Номера с нуля, справа налево']
    ],
    body: '<p>Признаки имеют значения 1, 2, 4, 8, 16… — степени двойки, а в столбце хранится их сумма. Так устроены, например, <code>@@OPTIONS</code> (параметры сеанса) и дни недели в расписаниях SQL Server Agent.</p>',
    examples: [
      { h: 'Разобрать число на признаки', sql: `SELECT v.Flags,
    CASE WHEN v.Flags & 1 = 1 THEN N'да' ELSE N'нет' END AS Sms,
    CASE WHEN v.Flags & 2 = 2 THEN N'да' ELSE N'нет' END AS Email,
    CASE WHEN v.Flags & 4 = 4 THEN N'да' ELSE N'нет' END AS Push
FROM (VALUES (0), (3), (5), (7)) v(Flags);`, note: '1 — SMS, 2 — почта, 4 — уведомления. 5 = 1 + 4.' },
        { h: 'Добавить и убрать признак',
          sql: `DECLARE @f int = 1;

SET @f = @f | 4;     -- добавили
SELECT @f AS Added;
SET @f = @f & ~4;    -- убрали
SELECT @f AS Removed;` },
      { h: 'Функции 2022 года', sql: `SELECT BIT_COUNT(7) AS Bits, GET_BIT(5, 2) AS Bit2, SET_BIT(1, 2) AS SetBit, LEFT_SHIFT(1, 4) AS Shift;` }
    ],
    tips: ['В своих таблицах заводите отдельные столбцы <code>bit</code>: их видно без расшифровки, и на них можно ставить условия и индексы. Место не теряется: восемь таких столбцов сервер упакует в один байт.'],
    see: ['operators', 'bit', 'operator-precedence'], lesson: 'm21l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/bitwise-operators-transact-sql'
  },
  {
    id: 'order-by', cat: 'select', order: 5, title: 'ORDER BY', aka: ['сортировка', 'упорядочить', 'по алфавиту', 'по убыванию', 'ASC', 'DESC'],
    short: 'Задаёт порядок строк в результате',
    syntax: 'ORDER BY выражение [ASC | DESC] [, выражение [ASC | DESC] …]\n    [OFFSET n ROWS [FETCH NEXT m ROWS ONLY]]',
    params: [
      ['ASC', 'по возрастанию, это значение по умолчанию'],
      ['DESC', 'по убыванию. Пишется после каждого столбца отдельно'],
      ['выражение', 'столбец, псевдоним, вычисление или <code>CASE</code>. Столбец может и не входить в <code>SELECT</code>'],
      ['COLLATE имя', 'сортировать текст по другим правилам алфавита']
    ],
    body: '<p>Без <code>ORDER BY</code> порядок строк не гарантирован. Сегодня он один, а после нового индекса или обновления сервера — другой.</p><p><code>NULL</code> считается самым маленьким: при <code>ASC</code> он первый, при <code>DESC</code> — последний.</p>',
    examples: [
      { h: 'По двум столбцам', sql: `SELECT City, LastName, FirstName
FROM Clients
WHERE ClientType = N'ИП'
ORDER BY City, LastName DESC;` },
      { h: 'NULL в конец', sql: `SELECT FullName, ManagerID
FROM Employees
WHERE BranchID = 1
ORDER BY CASE WHEN ManagerID IS NULL THEN 1 ELSE 0 END, ManagerID, FullName;` }
    ],
    tips: ['Запись по номеру столбца <code>ORDER BY 2</code> работает, но сломается, когда в <code>SELECT</code> добавят столбец.', 'С <code>SELECT DISTINCT</code> сортировать можно только по тому, что есть в <code>SELECT</code>.', 'В представлении и подзапросе <code>ORDER BY</code> без <code>TOP</code> или <code>OFFSET</code> запрещён — ошибка 1033. Сортируйте внешний запрос.'],
    see: ['top', 'offset-fetch', 'case', 'collation', 'err-1033'], lesson: 'm02l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-order-by-clause-transact-sql'
  },
  {
    id: 'top', cat: 'select', order: 6, title: 'TOP', aka: ['первые строки', 'ограничить количество строк', 'WITH TIES', 'LIMIT', 'самые большие'],
    short: 'Оставляет первые n строк или n процентов строк',
    syntax: 'SELECT TOP (n) [PERCENT] [WITH TIES] столбцы\nFROM таблица\nORDER BY …;',
    params: [
      ['n', 'число или переменная: <code>TOP (@n)</code>'],
      ['PERCENT', 'доля строк в процентах. Дробный результат округляется вверх'],
      ['WITH TIES', 'добавить строки, у которых значение сортировки такое же, как у последней. Нужен <code>ORDER BY</code>']
    ],
    body: '<p>Сортировка выполняется раньше, чем <code>TOP</code> отрезает строки. Без <code>ORDER BY</code> придут какие-то n строк, и в другой раз они могут оказаться другими.</p><p><code>TOP</code> работает и в <code>INSERT</code>, <code>UPDATE</code>, <code>DELETE</code>: так большие изменения делают порциями.</p>',
    examples: [
      { h: 'Пять самых крупных кредитов', sql: `SELECT TOP (5) LoanID, ClientID, Amount
FROM Loans
ORDER BY Amount DESC;` },
      { h: 'WITH TIES', sql: `SELECT TOP (2) WITH TIES FullName, Salary
FROM Employees
ORDER BY Salary DESC;`, note: 'Просили двоих, пришли трое: у третьего оклад такой же, как у второго.' },
      { h: 'Процент строк', sql: `SELECT TOP (1) PERCENT TransactionID, Amount
FROM Transactions
ORDER BY Amount DESC, TransactionID;` }
    ],
    tips: ['Скобки в <code>SELECT</code> можно опустить, в <code>UPDATE</code> и <code>DELETE</code> они обязательны. Пишите их всегда.', 'Нужны «три самых крупных на каждый город» — <code>TOP</code> не поможет, берите <code>ROW_NUMBER</code> или <code>CROSS APPLY</code>.', 'В других базах вместо <code>TOP</code> пишут <code>LIMIT</code>. В SQL Server его нет.'],
    see: ['order-by', 'offset-fetch', 'row-number', 'apply'], lesson: 'm02l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/top-transact-sql'
  },
  {
    id: 'offset-fetch', cat: 'select', order: 7, title: 'OFFSET … FETCH', aka: ['постраничный вывод', 'страница', 'пропустить строки', 'LIMIT OFFSET', 'пагинация'],
    short: 'Пропускает часть строк и берёт следующие — страница за страницей',
    syntax: 'ORDER BY столбец\nOFFSET n ROWS\n[FETCH NEXT m ROWS ONLY]',
    params: [
      ['OFFSET n ROWS', 'сколько строк пропустить, ноль или больше'],
      ['FETCH NEXT m ROWS ONLY', 'сколько взять, не меньше одной. Без него придут все оставшиеся'],
      ['ROW / ROWS, FIRST / NEXT', 'слова взаимозаменяемы']
    ],
    body: '<p>Часть предложения <code>ORDER BY</code>, без него не работает. Чтобы строки не перескакивали между страницами, сортировка должна быть однозначной: добавьте в конец уникальный столбец.</p>',
    examples: [
      { h: 'Третья страница по 5 строк', sql: `SELECT ClientID, LastName, FirstName
FROM Clients
ORDER BY LastName, FirstName, ClientID
OFFSET 10 ROWS FETCH NEXT 5 ROWS ONLY;` },
      { h: 'Номер страницы в переменной', sql: `DECLARE @page int = 2, @size int = 4;
SELECT TransactionID, TransDate, Amount
FROM Transactions
ORDER BY TransDate DESC, TransactionID DESC
OFFSET (@page - 1) * @size ROWS FETCH NEXT @size ROWS ONLY;` }
    ],
    tips: ['Вместе с <code>TOP</code> в одном запросе не ставится — ошибка 10741.', 'Далёкие страницы медленные: чтобы пропустить миллион строк, их надо прочитать. Для больших списков запоминайте последний ключ и пишите <code>WHERE ID &gt; @last</code>.'],
    see: ['order-by', 'top'], lesson: 'm02l2', since: '2012',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-order-by-clause-transact-sql'
  },
  {
    id: 'distinct', cat: 'select', order: 8, title: 'DISTINCT', aka: ['уникальные значения', 'без повторов', 'убрать дубликаты', 'разные'],
    short: 'Убирает одинаковые строки из результата',
    syntax: 'SELECT DISTINCT столбец1 [, столбец2 …]\nFROM таблица;\n\nCOUNT(DISTINCT столбец)    -- сколько разных',
    body: '<p>Сравнивается вся строка результата, а не первый столбец. <code>DISTINCT City, ClientType</code> даст все разные пары. Два <code>NULL</code> считаются одинаковыми.</p>',
    examples: [
      { h: 'Какие города есть', sql: `SELECT DISTINCT City
FROM Clients
ORDER BY City;` },
      { h: 'Разные пары', sql: `SELECT DISTINCT TransType, Channel
FROM Transactions
WHERE Status = N'В обработке'
ORDER BY TransType, Channel;` },
      { h: 'Посчитать разные', sql: `SELECT COUNT(*) AS Loans, COUNT(DISTINCT ClientID) AS Borrowers
FROM Loans;` }
    ],
    tips: ['Повторы появились после <code>JOIN</code>? Не прячьте их через <code>DISTINCT</code>: скорее всего, ошибка в условии соединения, и суммы уже завышены.', '<code>DISTINCT</code> — не функция. Скобки в <code>DISTINCT (City), LastName</code> ничего не меняют.', 'Нужна одна строка на группу с дополнительными столбцами — это <code>ROW_NUMBER</code>, а не <code>DISTINCT</code>.'],
    see: ['select', 'group-by', 'count', 'row-number'], lesson: 'm02l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-clause-transact-sql'
  }
]);
