/* Модуль 23. Функции и триггеры */
COURSE.addModule({
  id: 'm23', num: 23, part: 'dev', title: 'Функции и триггеры',
  short: 'Своя формула внутри запроса, таблица с параметрами и APPLY, триггеры: журнал изменений, запреты и когда они вредят.',
  goal: '<p>Процедуру вызывают командой. Но иногда код нужен прямо <b>внутри запроса</b> — формула платежа, возраст, список операций клиента. Для этого есть функции. А иногда код должен сработать <b>сам</b>, что бы ни делал человек: записать, кто поменял оклад, или не дать удалить таблицу. Это триггеры. Оба инструмента удобны и оба легко применить не по делу — об этом тоже поговорим.</p>',
  read: [
    [
      'Документация Microsoft: функции, определяемые пользователем',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/user-defined-functions/user-defined-functions'
    ],
    [
      'Документация Microsoft: встраивание скалярных функций',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/user-defined-functions/scalar-udf-inlining'
    ],
    [
      'Документация Microsoft: таблицы inserted и deleted',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/triggers/use-the-inserted-and-deleted-tables'
    ],
    [
      'Документация Microsoft: триггеры и несколько строк',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/triggers/create-dml-triggers-to-handle-multiple-rows-of-data'
    ],
    ['Документация Microsoft: триггеры DDL', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/triggers/ddl-triggers']
  ],
  lessons: [
    {
      id: 'm23l1', title: 'Скалярные функции и их цена', minutes: 17,
      steps: [
        {
          t: 'text', title: 'Формула с именем',
          html: '<p>Ежемесячный платёж по кредиту считают по длинной формуле. Она скопирована в пять отчётов, и в одном из них ошибка — в каком, никто не помнит. Процедура здесь не поможет: её нельзя вставить в середину <code>SELECT</code>. А <b>функцию</b> (function) можно: она принимает значения и возвращает ответ прямо в запрос, как встроенные <code>LEN</code> или <code>ROUND</code>.</p>' +
            '<p>Функция, которая возвращает одно значение, называется скалярной (scalar):</p>' +
            '<pre class="sql">CREATE OR ALTER FUNCTION dbo.Имя (@Параметр тип, …)\nRETURNS тип                 -- что вернём: с буквой S\nAS\nBEGIN\n    …\n    RETURN значение;        -- сам ответ: без S\nEND;</pre>' +
            '<table><tr><th></th><th>Процедура</th><th>Функция</th></tr>' +
            '<tr><td>Как вызвать</td><td><code>EXEC dbo.P …</code></td><td>внутри запроса: <code>SELECT dbo.F(…)</code></td></tr>' +
            '<tr><td>Меняет данные</td><td>да</td><td>нет, только читает и считает</td></tr>' +
            '<tr><td>Транзакции, <code>TRY</code>, <code>THROW</code>, <code>PRINT</code></td><td>можно</td><td>нельзя</td></tr>' +
            '<tr><td>Ответ</td><td>таблицы, <code>OUTPUT</code>, код</td><td>одно значение или одна таблица</td></tr></table>'
        },
        {
          t: 'example', title: 'Платёж по кредиту', write: true,
          sql: 'CREATE OR ALTER FUNCTION dbo.MonthlyPayment (\n' +
            '    @Amount decimal(18, 2),\n' +
            '    @YearRate decimal(9, 4),\n' +
            '    @Months int\n' +
            ')\n' +
            'RETURNS decimal(18, 2)\n' +
            'AS\n' +
            'BEGIN\n' +
            '    DECLARE @r float = @YearRate / 100 / 12;      -- ставка за месяц\n' +
            '    RETURN @Amount * @r / (1 - POWER(1 + @r, -@Months));\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'SELECT dbo.MonthlyPayment(100000, 24, 12) AS Payment;\n' +
            '\n' +
            'SELECT LoanID, Amount, InterestRate, TermMonths,\n' +
            '       dbo.MonthlyPayment(Amount, InterestRate, TermMonths) AS Payment\n' +
            'FROM Loans\n' +
            'WHERE Status = N\'Просрочен\'\n' +
            'ORDER BY Payment DESC;',
          after: '<p>Формула живёт в одном месте, а отчёты читают её по имени. В функцию можно передать и число, и столбец — тогда она посчитает ответ для каждой строки.</p>' +
            '<p>Уберите <code>dbo.</code> перед именем: получите ошибку 195. Для своих скалярных функций схема обязательна, иначе сервер ищет функцию среди встроенных.</p>'
        },
        {
          t: 'text', title: 'Правила функций',
          html: '<ul><li><b>Последней командой должен быть <code>RETURN</code></b>. Даже если во всех ветках <code>IF</code> он уже есть.</li>' +
            '<li><b>Передают все параметры.</b> Значение по умолчанию задать можно, но при вызове вместо него пишут слово <code>DEFAULT</code>: <code>dbo.F(10, DEFAULT)</code>. Просто пропустить нельзя, в процедурах было иначе.</li>' +
            '<li><b>Функция ничего не меняет.</b> В ней нельзя сделать <code>INSERT</code>, <code>UPDATE</code>, <code>DELETE</code> в таблицы базы, создать <code>#таблицу</code>, вызвать <code>THROW</code> или <code>PRINT</code>. Разрешены переменные, <code>IF</code>, <code>WHILE</code>, <code>SELECT</code> и свои табличные переменные.</li>' +
            '<li><b>Подумайте про NULL.</b> Функцию вызовут и для строки с пустым значением. Решите заранее, что она ответит.</li></ul>'
        },
        {
          t: 'example', title: 'Функция с условиями', write: true,
          sql: 'CREATE OR ALTER FUNCTION dbo.OverdueGroup (@Days int)\n' +
            'RETURNS nvarchar(20)\n' +
            'AS\n' +
            'BEGIN\n' +
            '    IF @Days IS NULL OR @Days <= 0 RETURN N\'0. в срок\';\n' +
            '    IF @Days <= 30 RETURN N\'1. до 30 дней\';\n' +
            '    IF @Days <= 90 RETURN N\'2. 31–90 дней\';\n' +
            '    RETURN N\'3. больше 90 дней\';\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'SELECT dbo.OverdueGroup(DaysOverdue) AS OverdueGroup,\n' +
            '       COUNT(*) AS Cnt, SUM(Amount) AS Total\n' +
            'FROM Loans\n' +
            'WHERE Status <> N\'Погашен\'\n' +
            'GROUP BY dbo.OverdueGroup(DaysOverdue)\n' +
            'ORDER BY OverdueGroup;',
          after: '<p>Правило «что считать какой группой» теперь одно на весь банк. Изменят границу — поправите функцию, и все отчёты посчитают по-новому. Последний <code>RETURN</code> стоит без условия: он ловит всё, что не подошло выше.</p>'
        },
        {
          t: 'example', title: 'Функция не может менять данные', write: true,
          expectError: true,
          sql: 'CREATE OR ALTER FUNCTION dbo.NextNumber ()\n' +
            'RETURNS int\n' +
            'AS\n' +
            'BEGIN\n' +
            '    UPDATE Clients SET Phone = N\'0\' WHERE ClientID = 1;\n' +
            '    RETURN 1;\n' +
            'END;',
          after: '<p>Ошибка 443 приходит уже при создании. Запрет логичен: функцию вызывают из <code>SELECT</code>, а от чтения никто не ждёт, что оно что-то изменит. Нужно менять — пишите процедуру.</p>'
        },
        {
          t: 'text', title: 'Цена удобства',
          html: '<p>Попросить кассира посчитать одну сдачу — секунда. Попросить миллион раз по одной — другое дело. Скалярная функция работает так же: в таблице миллион строк — сервер вызовет её миллион раз.</p>' +
            '<ul><li><b>Запрос внутри функции</b> — самое дорогое. На каждую строку выполнится отдельный <code>SELECT</code>. Вместо одного соединения получится миллион маленьких.</li>' +
            '<li><b>Функция в WHERE</b> мешает индексу. <code>WHERE dbo.FullYears(BirthDate, …) > 60</code> заставит посчитать возраст всех, прежде чем кого-то отобрать.</li>' +
            '<li><b>Весь запрос идёт в один поток</b>, даже если на сервере 32 ядра.</li></ul>' +
            '<p>Начиная с SQL Server 2019 (уровень совместимости базы 150) сервер умеет сам вклеивать тело простой функции в запрос, и часть этих бед исчезает. Но не для всех функций: например, если внутри есть <code>WHILE</code> или <code>GETDATE()</code>, не вклеит. Подходит ли функция, показывает столбец <code>is_inlineable</code> в <code>sys.sql_modules</code>.</p>' +
            '<div class="tip"><b>Правило</b>Формула без обращений к таблицам — хорошая скалярная функция. Если внутри нужен <code>SELECT</code> — берите <code>JOIN</code> или табличную функцию из следующего урока.</div>'
        },
        {
          t: 'example', title: 'Один и тот же ответ, разная работа', write: true,
          html: '<p>Посчитаем число счетов каждого клиента двумя способами.</p>',
          sql: 'CREATE OR ALTER FUNCTION dbo.AccountsCnt (@ClientID int)\n' +
            'RETURNS int\n' +
            'AS\n' +
            'BEGIN\n' +
            '    RETURN (SELECT COUNT(*) FROM Accounts WHERE ClientID = @ClientID);\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            '-- 220 клиентов — 220 вызовов и 220 запросов внутри\n' +
            'SELECT TOP (5) ClientID, LastName, dbo.AccountsCnt(ClientID) AS Cnt\n' +
            'FROM Clients\n' +
            'ORDER BY ClientID;\n' +
            '\n' +
            '-- одно соединение\n' +
            'SELECT TOP (5) c.ClientID, c.LastName, COUNT(a.AccountID) AS Cnt\n' +
            'FROM Clients c\n' +
            'LEFT JOIN Accounts a ON a.ClientID = c.ClientID\n' +
            'GROUP BY c.ClientID, c.LastName\n' +
            'ORDER BY c.ClientID;',
          after: '<p>Таблицы одинаковые. На двухстах клиентах разницы не видно, на рабочей базе второй запрос может закончить за секунду то, на что первому нужны минуты.</p>'
        },
        {
          t: 'quiz', id: 'm23l1q1',
          q: '<p>Какую из этих функций лучше заменить соединением?</p>',
          options: [
            'Переводит сумму в тысячи и округляет',
            'Склеивает фамилию с инициалами',
            'По номеру клиента ищет в таблице сумму его остатков',
            'Определяет группу риска по числу дней'
          ],
          answer: 2,
          explain: 'Внутри неё запрос к таблице, и он выполнится для каждой строки отчёта. Остальные считают только по тому, что им передали.'
        },
        {
          t: 'quiz', id: 'm23l1q2',
          q: '<p>Функция <code>dbo.F(@a int, @b int = 5)</code> возвращает <code>@a + @b</code>. Как вызвать её с <code>@b</code> по умолчанию?</p>',
          options: ['dbo.F(1)', 'dbo.F(1, DEFAULT)', 'dbo.F(1, NULL)', 'EXEC dbo.F 1'],
          answer: 1,
          explain: 'В функциях параметр нельзя просто пропустить, вместо него пишут слово DEFAULT. NULL — это значение, и ответом тоже станет NULL.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm23l1t1', title: 'Полных лет', write: true,
          text: '<p>Возраст считают в десяти отчётах, и везде по-разному. Создайте функцию <code>dbo.FullYears</code> с параметрами <code>@Birth date</code> и <code>@On date</code>. Она возвращает <code>int</code> — сколько <b>полных</b> лет исполнилось человеку на дату <code>@On</code>. Если день рождения в этом году ещё не наступил, год не засчитывается; в сам день рождения — засчитывается.</p>',
          solution: 'CREATE OR ALTER FUNCTION dbo.FullYears (@Birth date, @On date)\n' +
            'RETURNS int\n' +
            'AS\n' +
            'BEGIN\n' +
            '    DECLARE @Years int = DATEDIFF(year, @Birth, @On);\n' +
            '\n' +
            '    IF DATEADD(year, @Years, @Birth) > @On\n' +
            '        SET @Years -= 1;\n' +
            '\n' +
            '    RETURN @Years;\n' +
            'END;',
          probe: [
            { sql: 'SELECT dbo.FullYears(\'19900615\', \'20260614\') AS Age;', msg: 'За день до дня рождения должно быть 35' },
            { sql: 'SELECT dbo.FullYears(\'19900615\', \'20260615\') AS Age;', msg: 'В день рождения должно быть 36' },
            { sql: 'SELECT dbo.FullYears(\'20001231\', \'20010101\') AS Age;', msg: 'На следующий день после рождения — 0 лет' },
            'SELECT ClientID, dbo.FullYears(BirthDate, \'20261101\') AS Age FROM Clients WHERE ClientID <= 50'
          ],
          hint: 'DATEDIFF(year, …) считает смены календарного года, а не полные годы. Прибавьте результат к дате рождения: получилось позже @On — отнимите единицу.',
          wrong: [
            'CREATE FUNCTION dbo.FullYears (@Birth date, @On date) RETURNS int AS BEGIN RETURN DATEDIFF(year, @Birth, @On); END',
            'CREATE FUNCTION dbo.FullYears (@Birth date, @On date) RETURNS int AS BEGIN DECLARE @y int = DATEDIFF(year, @Birth, @On); IF DATEADD(year, @y, @Birth) >= @On SET @y -= 1; RETURN @y; END'
          ],
          alsoOk: [
            'CREATE FUNCTION dbo.FullYears (@Birth date, @On date) RETURNS int AS BEGIN RETURN DATEDIFF(year, @Birth, @On) - CASE WHEN MONTH(@On) * 100 + DAY(@On) < MONTH(@Birth) * 100 + DAY(@Birth) THEN 1 ELSE 0 END; END'
          ]
        },
        {
          t: 'task', id: 'm23l1t2', title: 'Скрыть телефон', write: true,
          text: '<p>В отчёте для подрядчиков телефоны показывают частично. Создайте функцию <code>dbo.MaskPhone</code> с параметром <code>@Phone nvarchar(20)</code>, тип ответа — <code>nvarchar(20)</code>. Она оставляет первые 4 и последние 2 символа, а между ними ставит пять звёздочек: <code>+996999418514</code> → <code>+996*****14</code>. Для пустого телефона (NULL) возвращает «нет телефона».</p>',
          solution: 'CREATE OR ALTER FUNCTION dbo.MaskPhone (@Phone nvarchar(20))\n' +
            'RETURNS nvarchar(20)\n' +
            'AS\n' +
            'BEGIN\n' +
            '    IF @Phone IS NULL\n' +
            '        RETURN N\'нет телефона\';\n' +
            '\n' +
            '    RETURN LEFT(@Phone, 4) + N\'*****\' + RIGHT(@Phone, 2);\n' +
            'END;',
          probe: [
            { sql: 'SELECT dbo.MaskPhone(N\'+996999418514\') AS Phone;', msg: 'Для обычного телефона ответ не тот' },
            { sql: 'SELECT dbo.MaskPhone(NULL) AS Phone;', msg: 'Для NULL нужно вернуть «нет телефона»' },
            'SELECT ClientID, dbo.MaskPhone(Phone) AS Phone FROM Clients'
          ],
          wrong: [
            'CREATE FUNCTION dbo.MaskPhone (@Phone nvarchar(20)) RETURNS nvarchar(20) AS BEGIN RETURN LEFT(@Phone, 4) + N\'*****\' + RIGHT(@Phone, 2); END',
            'CREATE FUNCTION dbo.MaskPhone (@Phone nvarchar(20)) RETURNS nvarchar(20) AS BEGIN IF @Phone = NULL RETURN N\'нет телефона\'; RETURN LEFT(@Phone, 4) + N\'*****\' + RIGHT(@Phone, 2); END'
          ],
          alsoOk: [
            'CREATE FUNCTION dbo.MaskPhone (@Phone nvarchar(20)) RETURNS nvarchar(20) AS BEGIN RETURN ISNULL(SUBSTRING(@Phone, 1, 4) + REPLICATE(N\'*\', 5) + RIGHT(@Phone, 2), N\'нет телефона\'); END'
          ]
        },
        {
          t: 'task', id: 'm23l1t3', title: 'Перевод в сомы', write: true,
          text: '<p>Создайте функцию <code>dbo.ToKGS</code> с параметрами <code>@Amount decimal(18, 2)</code>, <code>@Currency char(3)</code>, <code>@RateDate date</code>. Она возвращает <code>decimal(18, 2)</code>: для валюты <code>KGS</code> — ту же сумму, для остальных — сумму, умноженную на курс из <code>CurrencyRates</code> на эту дату. Если курса на дату нет, возвращается NULL.</p>',
          solution: 'CREATE OR ALTER FUNCTION dbo.ToKGS (\n' +
            '    @Amount decimal(18, 2),\n' +
            '    @Currency char(3),\n' +
            '    @RateDate date\n' +
            ')\n' +
            'RETURNS decimal(18, 2)\n' +
            'AS\n' +
            'BEGIN\n' +
            '    IF @Currency = \'KGS\'\n' +
            '        RETURN @Amount;\n' +
            '\n' +
            '    RETURN @Amount * (SELECT Rate FROM CurrencyRates\n' +
            '                      WHERE Currency = @Currency AND RateDate = @RateDate);\n' +
            'END;',
          probe: [
            { sql: 'SELECT dbo.ToKGS(100, \'USD\', \'20261030\') AS KGS;', msg: '100 долларов на 30 октября 2026 года' },
            { sql: 'SELECT dbo.ToKGS(500, \'KGS\', \'20301231\') AS KGS;', msg: 'Сомы не пересчитывают, курс для них не нужен' },
            { sql: 'SELECT dbo.ToKGS(100, \'EUR\', \'20301231\') AS KGS;', msg: 'Курса на эту дату нет — нужен NULL' },
            'SELECT AccountID, dbo.ToKGS(Balance, Currency, \'20261030\') AS KGS FROM Accounts WHERE AccountID <= 1060'
          ],
          hint: 'Подзапрос, который не нашёл строк, даёт NULL, а NULL в умножении останется NULL. Отдельной проверки не нужно.',
          explain: 'Удобно, но внутри есть запрос к таблице. Для отчёта по миллиону операций курс лучше присоединить через JOIN.',
          wrong: [
            'CREATE FUNCTION dbo.ToKGS (@Amount decimal(18, 2), @Currency char(3), @RateDate date) RETURNS decimal(18, 2) AS BEGIN RETURN @Amount * (SELECT Rate FROM CurrencyRates WHERE Currency = @Currency AND RateDate = @RateDate); END',
            'CREATE FUNCTION dbo.ToKGS (@Amount decimal(18, 2), @Currency char(3), @RateDate date) RETURNS decimal(18, 2) AS BEGIN RETURN @Amount * ISNULL((SELECT Rate FROM CurrencyRates WHERE Currency = @Currency AND RateDate = @RateDate), 1); END'
          ],
          alsoOk: [
            'CREATE FUNCTION dbo.ToKGS (@Amount decimal(18, 2), @Currency char(3), @RateDate date) RETURNS decimal(18, 2) AS BEGIN DECLARE @r decimal(18, 4) = 1; IF @Currency <> \'KGS\' SET @r = (SELECT Rate FROM CurrencyRates WHERE Currency = @Currency AND RateDate = @RateDate); RETURN @Amount * @r; END'
          ]
        },
        {
          t: 'task', id: 'm23l1t4', title: 'Отчёт без функции',
          text: '<p>Отчёт тормозит: в нём для каждого клиента вызывается функция, внутри которой запрос <code>SELECT SUM(Amount) FROM Loans WHERE ClientID = @ClientID</code>. Напишите отчёт <b>без функции</b>, одним соединением. Для <b>каждого</b> клиента из города Ош выведите <code>ClientID</code>, <code>LastName</code> и <code>LoansTotal</code> — сумму всех его кредитов, 0 — если кредитов нет.</p>',
          solution: 'SELECT c.ClientID, c.LastName, ISNULL(SUM(l.Amount), 0) AS LoansTotal\n' +
            'FROM Clients c\n' +
            'LEFT JOIN Loans l ON l.ClientID = c.ClientID\n' +
            'WHERE c.City = N\'Ош\'\n' +
            'GROUP BY c.ClientID, c.LastName;',
          check: { names: true, forbid: [['CREATE\\s+(OR\\s+ALTER\\s+)?FUNCTION', 'Решите без функции — соединением таблиц.']] },
          hint: 'Клиенты без кредитов тоже нужны, поэтому LEFT JOIN.',
          wrong: [
            'SELECT c.ClientID, c.LastName, SUM(l.Amount) AS LoansTotal FROM Clients c JOIN Loans l ON l.ClientID = c.ClientID WHERE c.City = N\'Ош\' GROUP BY c.ClientID, c.LastName;',
            'SELECT c.ClientID, c.LastName, SUM(l.Amount) AS LoansTotal FROM Clients c LEFT JOIN Loans l ON l.ClientID = c.ClientID WHERE c.City = N\'Ош\' GROUP BY c.ClientID, c.LastName;'
          ],
          alsoOk: [
            'WITH t AS (SELECT ClientID, SUM(Amount) AS S FROM Loans GROUP BY ClientID) SELECT c.ClientID, c.LastName, COALESCE(t.S, 0) AS LoansTotal FROM Clients c LEFT JOIN t ON t.ClientID = c.ClientID WHERE c.City = N\'Ош\';'
          ]
        },
        {
          t: 'quiz', id: 'm23l1t5',
          q: '<p>Почему функция не создаётся?</p>' +
            '<pre class="sql">CREATE FUNCTION dbo.Size (@Sum decimal(18, 2))\nRETURNS nvarchar(10)\nAS\nBEGIN\n    IF @Sum > 1000000 RETURN N\'крупный\';\n    ELSE RETURN N\'обычный\';\nEND;</pre>',
          options: ['После IF нужен BEGIN … END', 'Последней командой должен стоять RETURN, а здесь стоит IF … ELSE', 'Нельзя возвращать текст', 'Не указана схема'],
          answer: 1,
          explain: 'Сервер не разбирается, всегда ли сработает одна из веток. Уберите ELSE и оставьте последней строкой RETURN N\'обычный\'; — ошибка 455 исчезнет.'
        }
      ]
    },
    {
      id: 'm23l2', title: 'Табличные функции и APPLY', minutes: 17,
      steps: [
        {
          t: 'text', title: 'Представление с параметром',
          html: '<p>Представление из модуля 20 удобно всем, кроме одного: ему нельзя сказать «покажи для этого клиента и с этой даты». Табличной функции — можно. Она возвращает таблицу, и пишут её во <code>FROM</code>, как обычную таблицу.</p>' +
            '<p>Самый простой и быстрый вид — <b>встроенная</b> табличная функция (inline table-valued function). Внутри ровно один <code>SELECT</code>:</p>' +
            '<pre class="sql">CREATE OR ALTER FUNCTION dbo.ClientOps (@ClientID int, @From date)\nRETURNS TABLE\nAS\nRETURN (\n    SELECT …\n    FROM Transactions …\n    WHERE … = @ClientID AND TransDate >= @From\n);</pre>' +
            '<ul><li><code>BEGIN … END</code> здесь нет: только <code>RETURN</code> и запрос в скобках.</li>' +
            '<li>Всем столбцам нужны имена. <code>ORDER BY</code> без <code>TOP</code> внутри нельзя, сортируют снаружи.</li>' +
            '<li>Сервер подставляет этот запрос в ваш и оптимизирует всё вместе. Поэтому такая функция работает не медленнее, чем тот же <code>SELECT</code>, написанный руками.</li></ul>'
        },
        {
          t: 'example', title: 'Операции клиента с нужной даты', write: true,
          sql: 'CREATE OR ALTER FUNCTION dbo.ClientOps (@ClientID int, @From date)\n' +
            'RETURNS TABLE\n' +
            'AS\n' +
            'RETURN (\n' +
            '    SELECT t.TransactionID, t.TransDate, t.TransType, t.Amount\n' +
            '    FROM Transactions t\n' +
            '    JOIN Accounts a ON a.AccountID = t.AccountID\n' +
            '    WHERE a.ClientID = @ClientID AND t.TransDate >= @From\n' +
            ');\n' +
            'GO\n' +
            '\n' +
            'SELECT * FROM dbo.ClientOps(2, \'20261001\') ORDER BY TransDate;\n' +
            '\n' +
            'SELECT TransType, COUNT(*) AS Cnt, SUM(Amount) AS Total\n' +
            'FROM dbo.ClientOps(2, \'20260101\')\n' +
            'GROUP BY TransType;',
          after: '<p>Результат функции — таблица, поэтому с ним работает всё привычное: <code>WHERE</code>, <code>GROUP BY</code>, <code>JOIN</code>. Процедура так не умеет: чтобы сгруппировать её ответ, понадобилась бы временная таблица.</p>'
        },
        {
          t: 'text', title: 'APPLY: вызвать для каждой строки',
          html: '<p>Нужны две последние операции <b>каждого</b> клиента. <code>TOP (2)</code> в обычном запросе даст две строки на всех. А функция «две последние операции клиента N» есть — осталось вызвать её для каждой строки таблицы <code>Clients</code>. Это делает <code>APPLY</code>:</p>' +
            '<pre class="sql">SELECT c.LastName, o.TransDate, o.Amount\nFROM Clients c\nCROSS APPLY dbo.LastOps(c.ClientID, 2) o;</pre>' +
            '<p>Слева таблица, справа функция, и в неё можно передать столбец строки слева. <code>JOIN</code> так не умеет: его правая часть о левой ничего не знает.</p>' +
            '<table><tr><th></th><th>Функция вернула пусто</th><th>Похоже на</th></tr>' +
            '<tr><td><code>CROSS APPLY</code></td><td>строка слева исчезает</td><td><code>JOIN</code></td></tr>' +
            '<tr><td><code>OUTER APPLY</code></td><td>строка остаётся, справа <code>NULL</code></td><td><code>LEFT JOIN</code></td></tr></table>' +
            '<p>Справа может стоять и обычный подзапрос в скобках — функцию заводить не обязательно.</p>'
        },
        {
          t: 'example', title: 'Две последние операции каждого', write: true,
          sql: 'CREATE OR ALTER FUNCTION dbo.LastOps (@ClientID int, @N int)\n' +
            'RETURNS TABLE\n' +
            'AS\n' +
            'RETURN (\n' +
            '    SELECT TOP (@N) t.TransDate, t.TransType, t.Amount\n' +
            '    FROM Transactions t\n' +
            '    JOIN Accounts a ON a.AccountID = t.AccountID\n' +
            '    WHERE a.ClientID = @ClientID\n' +
            '    ORDER BY t.TransDate DESC, t.TransactionID DESC\n' +
            ');\n' +
            'GO\n' +
            '\n' +
            'SELECT c.ClientID, c.LastName, o.TransDate, o.TransType, o.Amount\n' +
            'FROM Clients c\n' +
            'OUTER APPLY dbo.LastOps(c.ClientID, 2) o\n' +
            'WHERE c.ClientID BETWEEN 9 AND 13\n' +
            'ORDER BY c.ClientID, o.TransDate DESC;',
          after: '<p>У клиентов 12 и 13 операций нет, поэтому справа <code>NULL</code>. Замените <code>OUTER</code> на <code>CROSS</code> — они пропадут из списка. С <code>TOP</code> внутри функции <code>ORDER BY</code> разрешён и даже нужен: иначе «последние» операции будут случайными.</p>'
        },
        {
          t: 'text', title: 'Когда одного SELECT мало',
          html: '<p>Бывает, что таблицу нужно собрать по шагам: в цикле, с условиями. Для этого есть второй вид — <b>многооператорная</b> табличная функция (multi-statement). Она описывает таблицу-ответ, наполняет её командами и возвращает:</p>' +
            '<pre class="sql">CREATE OR ALTER FUNCTION dbo.Days (@From date, @To date)\nRETURNS @t TABLE (D date NOT NULL PRIMARY KEY)\nAS\nBEGIN\n    …  INSERT INTO @t …\n    RETURN;              -- без значения\nEND;</pre>' +
            '<table><tr><th></th><th>Встроенная</th><th>Многооператорная</th></tr>' +
            '<tr><td>Внутри</td><td>один <code>SELECT</code></td><td>любые команды, кроме изменения таблиц базы</td></tr>' +
            '<tr><td>Скорость</td><td>как у обычного запроса</td><td>часто хуже: сначала собирается вся таблица, потом читается</td></tr>' +
            '<tr><td>Знает ли сервер, сколько будет строк</td><td>да</td><td>долгое время предполагал 100 (до версии 2014 — одну) и на больших данных выбирал неудачный план</td></tr></table>' +
            '<p>С SQL Server 2017 сервер научился в части случаев сначала выполнять такую функцию, а потом выбирать план. Но правило прежнее: получается одним <code>SELECT</code> — берите встроенную.</p>'
        },
        {
          t: 'example', title: 'Календарь по шагам', write: true,
          sql: 'CREATE OR ALTER FUNCTION dbo.Days (@From date, @To date)\n' +
            'RETURNS @t TABLE (D date NOT NULL PRIMARY KEY, IsWeekend bit NOT NULL)\n' +
            'AS\n' +
            'BEGIN\n' +
            '    WHILE @From <= @To\n' +
            '    BEGIN\n' +
            '        INSERT INTO @t (D, IsWeekend)\n' +
            '        VALUES (@From, CASE WHEN DATEDIFF(day, \'19000101\', @From) % 7 >= 5 THEN 1 ELSE 0 END);\n' +
            '        SET @From = DATEADD(day, 1, @From);\n' +
            '    END\n' +
            '    RETURN;\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'SELECT d.D, d.IsWeekend, COUNT(l.LoanID) AS Loans\n' +
            'FROM dbo.Days(\'20260608\', \'20260616\') d\n' +
            'LEFT JOIN Loans l ON l.IssueDate = d.D\n' +
            'GROUP BY d.D, d.IsWeekend\n' +
            'ORDER BY d.D;',
          after: '<p>В отчёте видны и те дни, когда кредитов не выдавали. Параметр <code>@From</code> мы сдвигаем прямо внутри: параметр функции — это обычная переменная, вызвавшему это не мешает.</p>'
        },
        {
          t: 'quiz', id: 'm23l2q1',
          q: '<p>Нужен список всех филиалов и по одному самому дорогому кредиту в каждом. В некоторых филиалах кредитов не было, но в отчёте они нужны. Что взять?</p>',
          options: ['JOIN с функцией', 'CROSS APPLY', 'OUTER APPLY', 'Скалярную функцию'],
          answer: 2,
          explain: 'Функция «самый дорогой кредит филиала» вызывается для каждой строки — это APPLY. А OUTER сохраняет филиалы, для которых она вернула пусто.'
        },
        {
          t: 'quiz', id: 'm23l2q2',
          q: '<p>Чем встроенная табличная функция похожа на представление?</p>',
          options: [
            'Обе хранят готовые строки на диске',
            'Обе — это сохранённый SELECT, который сервер подставляет в ваш запрос',
            'Обе вызывают командой EXEC',
            'Обе могут менять данные'
          ],
          answer: 1,
          explain: 'Строки ни там ни там не хранятся. Разница одна: у функции есть параметры.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm23l2t1', title: 'Кредиты клиента', write: true,
          text: '<p>Создайте встроенную табличную функцию <code>dbo.ClientLoans</code> с параметром <code>@ClientID int</code>. Она возвращает <code>LoanID</code>, <code>ProductName</code> (из <code>LoanProducts</code>), <code>Amount</code> и <code>Status</code> всех кредитов клиента.</p>',
          solution: 'CREATE OR ALTER FUNCTION dbo.ClientLoans (@ClientID int)\n' +
            'RETURNS TABLE\n' +
            'AS\n' +
            'RETURN (\n' +
            '    SELECT l.LoanID, p.ProductName, l.Amount, l.Status\n' +
            '    FROM Loans l\n' +
            '    JOIN LoanProducts p ON p.ProductID = l.ProductID\n' +
            '    WHERE l.ClientID = @ClientID\n' +
            ');',
          probe: [
            { sql: 'SELECT * FROM dbo.ClientLoans(4)', msg: 'Для клиента 4 функция вернула не то' },
            { sql: 'SELECT * FROM dbo.ClientLoans(1)', msg: 'У клиента 1 кредитов нет — нужна пустая таблица' },
            'SELECT c.ClientID, x.LoanID, x.ProductName FROM Clients c CROSS APPLY dbo.ClientLoans(c.ClientID) x WHERE c.City = N\'Ош\''
          ],
          hint: 'RETURNS TABLE AS RETURN ( один SELECT ).',
          wrong: [
            'CREATE FUNCTION dbo.ClientLoans (@ClientID int) RETURNS TABLE AS RETURN (SELECT l.LoanID, p.ProductName, l.Amount, l.Status FROM Loans l JOIN LoanProducts p ON p.ProductID = l.ProductID);',
            'CREATE PROCEDURE dbo.ClientLoans @ClientID int AS SELECT l.LoanID, p.ProductName, l.Amount, l.Status FROM Loans l JOIN LoanProducts p ON p.ProductID = l.ProductID WHERE l.ClientID = @ClientID;'
          ],
          alsoOk: [
            'CREATE FUNCTION dbo.ClientLoans (@ClientID int) RETURNS @t TABLE (LoanID int, ProductName nvarchar(100), Amount decimal(18, 2), Status nvarchar(20)) AS BEGIN INSERT INTO @t SELECT l.LoanID, p.ProductName, l.Amount, l.Status FROM Loans l JOIN LoanProducts p ON p.ProductID = l.ProductID WHERE l.ClientID = @ClientID; RETURN; END'
          ]
        },
        {
          t: 'task', id: 'm23l2t2', title: 'Лучшие кредиты по продукту', write: true,
          text: '<p>Создайте табличную функцию <code>dbo.TopLoans</code> с параметрами <code>@ProductID int</code> и <code>@N int</code>. Она возвращает <code>LoanID</code> и <code>Amount</code> <code>@N</code> самых крупных кредитов этого продукта. При равных суммах раньше идёт кредит с меньшим <code>LoanID</code>.</p>',
          solution: 'CREATE OR ALTER FUNCTION dbo.TopLoans (@ProductID int, @N int)\n' +
            'RETURNS TABLE\n' +
            'AS\n' +
            'RETURN (\n' +
            '    SELECT TOP (@N) LoanID, Amount\n' +
            '    FROM Loans\n' +
            '    WHERE ProductID = @ProductID\n' +
            '    ORDER BY Amount DESC, LoanID\n' +
            ');',
          probe: [
            { sql: 'SELECT * FROM dbo.TopLoans(4, 5)', msg: 'Пять крупнейших кредитов продукта 4 — не те' },
            'SELECT p.ProductName, x.LoanID, x.Amount FROM LoanProducts p CROSS APPLY dbo.TopLoans(p.ProductID, 2) x'
          ],
          wrong: [
            'CREATE FUNCTION dbo.TopLoans (@ProductID int, @N int) RETURNS TABLE AS RETURN (SELECT TOP (@N) LoanID, Amount FROM Loans WHERE ProductID = @ProductID);',
            'CREATE FUNCTION dbo.TopLoans (@ProductID int, @N int) RETURNS TABLE AS RETURN (SELECT TOP (@N) LoanID, Amount FROM Loans WHERE ProductID = @ProductID ORDER BY Amount);'
          ],
          alsoOk: [
            'CREATE FUNCTION dbo.TopLoans (@ProductID int, @N int) RETURNS TABLE AS RETURN (SELECT LoanID, Amount FROM Loans WHERE ProductID = @ProductID ORDER BY Amount DESC, LoanID OFFSET 0 ROWS FETCH NEXT @N ROWS ONLY);'
          ]
        },
        {
          t: 'task', id: 'm23l2t3', title: 'Последний кредит каждого клиента',
          text: '<p>Отдел продаж звонит клиентам из города Талас. Для <b>каждого</b> такого клиента выведите <code>ClientID</code>, <code>LastName</code>, а также <code>IssueDate</code> и <code>Amount</code> его последнего кредита (по дате выдачи, при совпадении дат — с большим <code>LoanID</code>). У кого кредитов не было, — пустые значения. Решите через <code>APPLY</code> с подзапросом в скобках, функцию создавать не нужно.</p>',
          solution: 'SELECT c.ClientID, c.LastName, x.IssueDate, x.Amount\n' +
            'FROM Clients c\n' +
            'OUTER APPLY (\n' +
            '    SELECT TOP (1) l.IssueDate, l.Amount\n' +
            '    FROM Loans l\n' +
            '    WHERE l.ClientID = c.ClientID\n' +
            '    ORDER BY l.IssueDate DESC, l.LoanID DESC\n' +
            ') x\n' +
            'WHERE c.City = N\'Талас\';',
          check: { names: true, require: [['\\bAPPLY\\b', 'Решите задачу через APPLY.']] },
          hint: 'Внутри скобок — TOP (1) с условием на клиента из внешнего запроса. Нужны и клиенты без кредитов — значит, OUTER.',
          wrong: [
            'SELECT c.ClientID, c.LastName, x.IssueDate, x.Amount FROM Clients c CROSS APPLY (SELECT TOP (1) l.IssueDate, l.Amount FROM Loans l WHERE l.ClientID = c.ClientID ORDER BY l.IssueDate DESC, l.LoanID DESC) x WHERE c.City = N\'Талас\';',
            'SELECT c.ClientID, c.LastName, x.IssueDate, x.Amount FROM Clients c OUTER APPLY (SELECT TOP (1) l.IssueDate, l.Amount FROM Loans l ORDER BY l.IssueDate DESC, l.LoanID DESC) x WHERE c.City = N\'Талас\';'
          ]
        },
        {
          t: 'task', id: 'm23l2t4', title: 'Рабочие дни месяца', write: true,
          text: '<p>Создайте табличную функцию <code>dbo.WorkDays</code> с параметрами <code>@From date</code> и <code>@To date</code>. Она возвращает один столбец <code>D</code> — все даты от <code>@From</code> до <code>@To</code> включительно, <b>кроме</b> суббот и воскресений. День недели считайте так: <code>DATEDIFF(day, \'19000101\', дата) % 7</code>, где 5 — суббота, 6 — воскресенье.</p>',
          solution: 'CREATE OR ALTER FUNCTION dbo.WorkDays (@From date, @To date)\n' +
            'RETURNS @t TABLE (D date NOT NULL PRIMARY KEY)\n' +
            'AS\n' +
            'BEGIN\n' +
            '    WHILE @From <= @To\n' +
            '    BEGIN\n' +
            '        IF DATEDIFF(day, \'19000101\', @From) % 7 < 5\n' +
            '            INSERT INTO @t (D) VALUES (@From);\n' +
            '        SET @From = DATEADD(day, 1, @From);\n' +
            '    END\n' +
            '    RETURN;\n' +
            'END;',
          probe: [
            { sql: 'SELECT D FROM dbo.WorkDays(\'20261026\', \'20261108\')', msg: 'За две недели с 26 октября вернулись не те дни' },
            { sql: 'SELECT COUNT(*) AS Cnt FROM dbo.WorkDays(\'20260101\', \'20261231\')', msg: 'Рабочих дней в 2026 году' },
            { sql: 'SELECT D FROM dbo.WorkDays(\'20261031\', \'20261101\')', msg: 'Суббота и воскресенье — рабочих дней нет' }
          ],
          hint: 'Возьмите функцию Days из урока и не вставляйте выходные. Дату сдвигайте на каждом круге, а не только в рабочий день.',
          wrong: [
            'CREATE FUNCTION dbo.WorkDays (@From date, @To date) RETURNS @t TABLE (D date) AS BEGIN WHILE @From < @To BEGIN IF DATEDIFF(day, \'19000101\', @From) % 7 < 5 INSERT INTO @t (D) VALUES (@From); SET @From = DATEADD(day, 1, @From); END RETURN; END',
            'CREATE FUNCTION dbo.WorkDays (@From date, @To date) RETURNS @t TABLE (D date) AS BEGIN WHILE @From <= @To BEGIN INSERT INTO @t (D) VALUES (@From); SET @From = DATEADD(day, 1, @From); END RETURN; END'
          ],
          alsoOk: [
            'CREATE FUNCTION dbo.WorkDays (@From date, @To date) RETURNS TABLE AS RETURN (SELECT DATEADD(day, value, @From) AS D FROM GENERATE_SERIES(0, DATEDIFF(day, @From, @To)) WHERE DATEDIFF(day, \'19000101\', DATEADD(day, value, @From)) % 7 < 5);'
          ]
        },
        {
          t: 'quiz', id: 'm23l2t5',
          q: '<p>Коллега написал многооператорную функцию: одна команда <code>INSERT INTO @t SELECT …</code> и <code>RETURN</code>. Что посоветуете?</p>',
          options: [
            'Оставить: так надёжнее',
            'Переделать во встроенную — там тот же SELECT, но сервер сможет его оптимизировать',
            'Добавить WITH (NOLOCK)',
            'Переделать в скалярную'
          ],
          answer: 1,
          explain: 'Если всё помещается в один SELECT, таблица-посредник только мешает: сервер сначала заполнит её целиком и лишь потом прочитает.'
        }
      ]
    },
    {
      id: 'm23l3', title: 'Триггеры AFTER: журнал и запреты', minutes: 20,
      steps: [
        {
          t: 'text', title: 'Кто поменял оклад?',
          html: '<p>Оклад сотрудника вырос вдвое, и никто не признаётся. Процедура записала бы изменение в журнал, но поменять оклад можно и мимо неё — простым <code>UPDATE</code> из SSMS. Нужен сторож, который стоит у самой таблицы.</p>' +
            '<p><b>Триггер</b> (trigger) — это код, который сервер запускает <b>сам</b>, когда таблицу меняют. Вызывать его не нужно, и забыть о нём не получится.</p>' +
            '<pre class="sql">CREATE OR ALTER TRIGGER dbo.trSalary\nON Employees\nAFTER UPDATE                    -- можно INSERT, UPDATE, DELETE через запятую\nAS\nBEGIN\n    SET NOCOUNT ON;\n    …\nEND;</pre>' +
            '<p>Внутри доступны две особые таблицы. Столбцы в них такие же, как у самой таблицы:</p>' +
            '<table><tr><th>Команда</th><th><code>deleted</code> — как было</th><th><code>inserted</code> — как стало</th></tr>' +
            '<tr><td><code>INSERT</code></td><td>пусто</td><td>новые строки</td></tr>' +
            '<tr><td><code>DELETE</code></td><td>удалённые строки</td><td>пусто</td></tr>' +
            '<tr><td><code>UPDATE</code></td><td>строки до изменения</td><td>те же строки после</td></tr></table>'
        },
        {
          t: 'example', title: 'Журнал окладов', write: true,
          setup: 'CREATE TABLE SalaryLog (\n' +
            '    LogID int IDENTITY(1, 1) PRIMARY KEY,\n' +
            '    EmployeeID int NOT NULL,\n' +
            '    OldSalary decimal(18, 2) NOT NULL,\n' +
            '    NewSalary decimal(18, 2) NOT NULL\n' +
            ');',
          sql: 'CREATE OR ALTER TRIGGER dbo.trSalary\n' +
            'ON Employees\n' +
            'AFTER UPDATE\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    INSERT INTO SalaryLog (EmployeeID, OldSalary, NewSalary)\n' +
            '    SELECT i.EmployeeID, d.Salary, i.Salary\n' +
            '    FROM inserted i\n' +
            '    JOIN deleted d ON d.EmployeeID = i.EmployeeID\n' +
            '    WHERE i.Salary <> d.Salary;\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'UPDATE Employees SET Salary = Salary * 1.1 WHERE BranchID = 4;\n' +
            'UPDATE Employees SET Position = N\'Старший кассир\' WHERE EmployeeID = 30;\n' +
            '\n' +
            'SELECT * FROM SalaryLog;',
          after: '<p>Первая команда изменила четыре оклада — в журнале четыре строки. Вторая оклады не трогала, и условие <code>WHERE i.Salary &lt;&gt; d.Salary</code> ничего не пропустило. На рабочей базе в журнал добавляют ещё <code>SUSER_SNAME()</code> — кто менял и <code>SYSDATETIME()</code> — когда.</p>'
        },
        {
          t: 'text', title: 'Один раз на команду, а не на строку',
          html: '<p>Это главное, что нужно знать о триггерах SQL Server. <code>UPDATE</code> на тысячу строк запустит триггер <b>один раз</b>, и в <code>inserted</code> будет сразу тысяча строк. Команда, которая не задела ни одной строки, тоже его запустит — с пустыми таблицами.</p>' +
            '<p>Поэтому код в стиле «взять номер в переменную» — ошибка:</p>' +
            '<pre class="sql">DECLARE @ID int;\nSELECT @ID = EmployeeID FROM inserted;      -- а если строк много?\nINSERT INTO SalaryLog … VALUES (@ID, …);</pre>' +
            '<p>Пока меняют по одной строке, он работает. Однажды кто-то поднимет оклады целому филиалу, и в журнал попадёт только один сотрудник. Ошибки не будет — просто записей не хватит, и обнаружат это через год.</p>' +
            '<div class="warn"><b>Правило</b>В триггере не бывает «той самой строки». Пишите так, будто строк всегда много: <code>INSERT … SELECT … FROM inserted</code>, <code>UPDATE … FROM … JOIN inserted</code>.</div>'
        },
        {
          t: 'example', title: 'Триггер, который теряет строки', write: true,
          setup: 'CREATE TABLE SalaryLog (\n' +
            '    LogID int IDENTITY(1, 1) PRIMARY KEY,\n' +
            '    EmployeeID int NOT NULL,\n' +
            '    OldSalary decimal(18, 2) NOT NULL,\n' +
            '    NewSalary decimal(18, 2) NOT NULL\n' +
            ');',
          sql: 'CREATE OR ALTER TRIGGER dbo.trSalary\n' +
            'ON Employees\n' +
            'AFTER UPDATE\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '    DECLARE @ID int, @Old decimal(18, 2), @New decimal(18, 2);\n' +
            '\n' +
            '    SELECT @ID = i.EmployeeID, @Old = d.Salary, @New = i.Salary\n' +
            '    FROM inserted i\n' +
            '    JOIN deleted d ON d.EmployeeID = i.EmployeeID;\n' +
            '\n' +
            '    INSERT INTO SalaryLog (EmployeeID, OldSalary, NewSalary)\n' +
            '    VALUES (@ID, @Old, @New);\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'UPDATE Employees SET Salary = Salary * 1.1 WHERE BranchID = 4;\n' +
            '\n' +
            'SELECT * FROM SalaryLog;',
          after: '<p>Окладов изменилось четыре, а в журнале одна строка: в переменные попал последний сотрудник. Замените <code>4</code> на <code>99</code> — такого филиала нет. Команда не изменит ничего, но триггер всё равно запустится, а вставка упадёт на пустых значениях.</p>'
        },
        {
          t: 'text', title: 'Триггер внутри вашей транзакции',
          html: '<p>Порядок такой: сервер проверяет ограничения (ключи, <code>CHECK</code>), меняет строки, запускает триггер <code>AFTER</code> — и только потом фиксирует изменения. Всё это <b>одна транзакция</b>. Отсюда три следствия:</p>' +
            '<ul><li><b>Триггер может запретить.</b> <code>THROW</code> внутри него отменит команду целиком: и саму правку, и всё, что было раньше в той же транзакции.</li>' +
            '<li><b>Ошибка в триггере ломает чужую работу.</b> Закончилось место в журнале — и касса не может принять платёж.</li>' +
            '<li><b>Медленный триггер замедляет каждую правку.</b> Человек ждёт, пока он закончит.</li></ul>' +
            '<p>Ещё несколько правил:</p>' +
            '<ul><li><code>IF UPDATE(Salary)</code> — столбец был упомянут в команде. Изменилось ли значение, так не узнать: сравните <code>inserted</code> и <code>deleted</code>.</li>' +
            '<li><code>TRUNCATE TABLE</code> триггер на удаление не запускает.</li>' +
            '<li>Не пишите в триггере <code>SELECT</code>, который выводит строки: программа их не ждёт.</li></ul>'
        },
        {
          t: 'example', title: 'Правило, которое не запишешь в CHECK', write: true,
          expectError: true,
          html: '<p><code>CHECK</code> видит только свою строку. А правило «нельзя закрыть счёт клиента, у которого есть просроченный кредит» смотрит в другую таблицу. Это работа для триггера.</p>',
          sql: 'CREATE OR ALTER TRIGGER dbo.trCloseAccount\n' +
            'ON Accounts\n' +
            'AFTER UPDATE\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    IF EXISTS (\n' +
            '        SELECT 1\n' +
            '        FROM inserted i\n' +
            '        JOIN deleted d ON d.AccountID = i.AccountID\n' +
            '        JOIN Loans l   ON l.ClientID = i.ClientID AND l.Status = N\'Просрочен\'\n' +
            '        WHERE d.CloseDate IS NULL AND i.CloseDate IS NOT NULL)\n' +
            '        THROW 50050, N\'У клиента есть просроченный кредит: счёт закрывать нельзя\', 1;\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'UPDATE Accounts SET CloseDate = \'20261101\' WHERE ClientID = 2;   -- просрочки нет\n' +
            'GO\n' +
            'UPDATE Accounts SET CloseDate = \'20261101\' WHERE ClientID = 4;   -- просрочка есть\n' +
            'GO\n' +
            '\n' +
            'SELECT AccountID, ClientID, CloseDate FROM Accounts WHERE ClientID IN (2, 4);',
          after: '<p>Счета клиента 2 закрылись, а команда для клиента 4 отменена. Попробуйте закрыть счета обоих одной командой: <code>WHERE ClientID IN (2, 4)</code>. Отменится всё — команда либо проходит целиком, либо нет.</p>'
        },
        {
          t: 'quiz', id: 'm23l3q1',
          q: '<p>На таблице триггер <code>AFTER UPDATE</code>. Выполнили <code>UPDATE</code>, который изменил 500 строк. Сколько раз сработал триггер?</p>',
          options: ['500', '1', '0: он сработает при COMMIT', 'По числу изменённых столбцов'],
          answer: 1,
          explain: 'Один раз на команду. Все 500 строк лежат в inserted и deleted сразу.'
        },
        {
          t: 'quiz', id: 'm23l3q2',
          q: '<p>Как в одном триггере <code>AFTER INSERT, UPDATE, DELETE</code> понять, что строки именно <b>удалили</b>?</p>',
          options: [
            'В inserted есть строки, а в deleted — нет',
            'В deleted есть строки, а в inserted — нет',
            'Строки есть в обеих таблицах',
            'Проверить @@ROWCOUNT = 0'
          ],
          answer: 1,
          explain: 'После удаления «как стало» не существует, поэтому inserted пуста. Обе таблицы заполнены только при UPDATE.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm23l3t1', title: 'Журнал телефонов', write: true,
          setup: 'CREATE TABLE PhoneLog (\n' +
            '    ClientID int NOT NULL,\n' +
            '    OldPhone nvarchar(20) NULL,\n' +
            '    NewPhone nvarchar(20) NULL\n' +
            ');',
          text: '<p>Мошенники меняют телефон клиента, чтобы получать его коды. Создайте на таблице <code>Clients</code> триггер <code>dbo.trPhone</code>, который после <code>UPDATE</code> пишет в <code>PhoneLog</code> номер клиента, старый и новый телефон — по строке на <b>каждого</b> клиента, у кого телефон <b>действительно изменился</b>. Телефон может быть пустым (NULL): появление и стирание номера — тоже изменения.</p>',
          solution: 'CREATE OR ALTER TRIGGER dbo.trPhone\n' +
            'ON Clients\n' +
            'AFTER UPDATE\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    INSERT INTO PhoneLog (ClientID, OldPhone, NewPhone)\n' +
            '    SELECT i.ClientID, d.Phone, i.Phone\n' +
            '    FROM inserted i\n' +
            '    JOIN deleted d ON d.ClientID = i.ClientID\n' +
            '    WHERE ISNULL(i.Phone, N\'\') <> ISNULL(d.Phone, N\'\');\n' +
            'END;',
          probe: [
            'UPDATE Clients SET Phone = N\'+996555000001\' WHERE ClientID IN (1, 2, 3);',
            { sql: 'SELECT ClientID, OldPhone, NewPhone FROM PhoneLog', msg: 'Одна команда изменила три телефона — в журнале должны быть три строки' },
            'UPDATE Clients SET City = N\'Ош\' WHERE ClientID <= 20;',
            { sql: 'SELECT COUNT(*) AS Cnt FROM PhoneLog', msg: 'Менялся только город — в журнале ничего не должно прибавиться' },
            'UPDATE Clients SET Phone = NULL WHERE ClientID = 5;',
            { sql: 'SELECT ClientID, OldPhone, NewPhone FROM PhoneLog', msg: 'Телефон стёрли (стал NULL) — это тоже изменение' }
          ],
          hint: 'Соедините inserted и deleted по ClientID. Сравнение с NULL не даёт «да», поэтому замените пустоту через ISNULL.',
          explain: 'Условие i.Phone <> d.Phone пропустит случаи, когда одно из значений NULL. А именно стирание номера и интересно безопасности.',
          wrong: [
            'CREATE TRIGGER dbo.trPhone ON Clients AFTER UPDATE AS BEGIN SET NOCOUNT ON; DECLARE @ID int, @Old nvarchar(20), @New nvarchar(20); SELECT @ID = i.ClientID, @Old = d.Phone, @New = i.Phone FROM inserted i JOIN deleted d ON d.ClientID = i.ClientID; IF ISNULL(@Old, N\'\') <> ISNULL(@New, N\'\') INSERT INTO PhoneLog VALUES (@ID, @Old, @New); END',
            'CREATE TRIGGER dbo.trPhone ON Clients AFTER UPDATE AS BEGIN SET NOCOUNT ON; INSERT INTO PhoneLog (ClientID, OldPhone, NewPhone) SELECT i.ClientID, d.Phone, i.Phone FROM inserted i JOIN deleted d ON d.ClientID = i.ClientID WHERE i.Phone <> d.Phone; END',
            'CREATE TRIGGER dbo.trPhone ON Clients AFTER UPDATE AS BEGIN SET NOCOUNT ON; INSERT INTO PhoneLog (ClientID, OldPhone, NewPhone) SELECT i.ClientID, d.Phone, i.Phone FROM inserted i JOIN deleted d ON d.ClientID = i.ClientID; END'
          ],
          alsoOk: [
            'CREATE TRIGGER trPhone ON dbo.Clients FOR UPDATE AS SET NOCOUNT ON; IF UPDATE(Phone) INSERT INTO PhoneLog SELECT d.ClientID, d.Phone, i.Phone FROM deleted d JOIN inserted i ON i.ClientID = d.ClientID WHERE i.Phone IS DISTINCT FROM d.Phone;'
          ]
        },
        {
          t: 'task', id: 'm23l3t2', title: 'Почините счётчик', write: true,
          setup: 'ALTER TABLE Branches ADD ClientsCnt int NOT NULL DEFAULT 0;\n' +
            'GO\n' +
            'UPDATE b SET ClientsCnt = (SELECT COUNT(*) FROM Clients c WHERE c.BranchID = b.BranchID) FROM Branches b;',
          text: '<p>В <code>Branches.ClientsCnt</code> хранится число клиентов филиала. Триггер <code>dbo.trNewClient</code> увеличивает его при добавлении клиента, но после массовой загрузки цифры разошлись. Исправьте триггер: он должен верно считать при вставке <b>любого</b> числа клиентов сразу, в том числе в разные филиалы.</p>',
          starter: 'CREATE OR ALTER TRIGGER dbo.trNewClient\n' +
            'ON Clients\n' +
            'AFTER INSERT\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '    DECLARE @BranchID int;\n' +
            '    SELECT @BranchID = BranchID FROM inserted;\n' +
            '\n' +
            '    UPDATE Branches\n' +
            '    SET ClientsCnt = ClientsCnt + 1\n' +
            '    WHERE BranchID = @BranchID;\n' +
            'END;',
          solution: 'CREATE OR ALTER TRIGGER dbo.trNewClient\n' +
            'ON Clients\n' +
            'AFTER INSERT\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    UPDATE b\n' +
            '    SET ClientsCnt = b.ClientsCnt + x.Cnt\n' +
            '    FROM Branches b\n' +
            '    JOIN (SELECT BranchID, COUNT(*) AS Cnt\n' +
            '          FROM inserted\n' +
            '          GROUP BY BranchID) x ON x.BranchID = b.BranchID;\n' +
            'END;',
          probe: [
            'INSERT INTO Clients (ClientID, LastName, FirstName, Gender, BirthDate, City, ClientType, RegistrationDate, BranchID) VALUES (901, N\'А\', N\'А\', N\'М\', \'19900101\', N\'Ош\', N\'Физлицо\', \'20261101\', 4), (902, N\'Б\', N\'Б\', N\'М\', \'19900101\', N\'Ош\', N\'Физлицо\', \'20261101\', 4), (903, N\'В\', N\'В\', N\'М\', \'19900101\', N\'Талас\', N\'Физлицо\', \'20261101\', 8);',
            { sql: 'SELECT BranchID, ClientsCnt FROM Branches', msg: 'Добавили двух клиентов в филиал 4 и одного в филиал 8 одной командой' },
            'INSERT INTO Clients (ClientID, LastName, FirstName, Gender, BirthDate, City, ClientType, RegistrationDate, BranchID) VALUES (904, N\'Г\', N\'Г\', N\'Ж\', \'19900101\', N\'Ош\', N\'Физлицо\', \'20261101\', 1);',
            'SELECT BranchID, ClientsCnt FROM Branches'
          ],
          hint: 'Посчитайте строки inserted по филиалам через GROUP BY и прибавьте каждому филиалу своё число.',
          explain: 'UPDATE b … FROM Branches b JOIN inserted i без группировки тоже ошибётся: строка филиала изменится один раз, сколько бы клиентов ни пришло.',
          wrong: [
            'CREATE OR ALTER TRIGGER dbo.trNewClient ON Clients AFTER INSERT AS BEGIN SET NOCOUNT ON; DECLARE @BranchID int; SELECT @BranchID = BranchID FROM inserted; UPDATE Branches SET ClientsCnt = ClientsCnt + 1 WHERE BranchID = @BranchID; END',
            'CREATE OR ALTER TRIGGER dbo.trNewClient ON Clients AFTER INSERT AS BEGIN SET NOCOUNT ON; UPDATE b SET ClientsCnt = b.ClientsCnt + 1 FROM Branches b JOIN inserted i ON i.BranchID = b.BranchID; END'
          ],
          alsoOk: [
            'CREATE OR ALTER TRIGGER dbo.trNewClient ON Clients AFTER INSERT AS BEGIN SET NOCOUNT ON; UPDATE Branches SET ClientsCnt = (SELECT COUNT(*) FROM Clients c WHERE c.BranchID = Branches.BranchID) WHERE BranchID IN (SELECT BranchID FROM inserted); END',
            'CREATE OR ALTER TRIGGER dbo.trNewClient ON Clients AFTER INSERT AS UPDATE Branches SET ClientsCnt += (SELECT COUNT(*) FROM inserted i WHERE i.BranchID = Branches.BranchID);'
          ]
        },
        {
          t: 'task', id: 'm23l3t3', title: 'Ставка в пределах продукта', write: true,
          text: '<p>Ставка кредита должна лежать между <code>MinRate</code> и <code>MaxRate</code> его продукта (границы разрешены). <code>CHECK</code> в другую таблицу заглянуть не может. Создайте на <code>Loans</code> триггер <code>dbo.trRate</code>, который после <code>INSERT</code> и <code>UPDATE</code> проверяет изменённые строки. Если хотя бы одна нарушает правило — ошибка <b>50060</b>, и вся команда отменяется.</p>',
          solution: 'CREATE OR ALTER TRIGGER dbo.trRate\n' +
            'ON Loans\n' +
            'AFTER INSERT, UPDATE\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    IF EXISTS (\n' +
            '        SELECT 1\n' +
            '        FROM inserted i\n' +
            '        JOIN LoanProducts p ON p.ProductID = i.ProductID\n' +
            '        WHERE i.InterestRate < p.MinRate OR i.InterestRate > p.MaxRate)\n' +
            '        THROW 50060, N\'Ставка вне пределов продукта\', 1;\n' +
            'END;',
          probe: [
            { sql: 'UPDATE Loans SET InterestRate = 18 WHERE LoanID = 7003;', msg: 'Ставка 18 для кредита 7003 — нижняя граница, она разрешена' },
            { sql: 'UPDATE Loans SET InterestRate = 26 WHERE LoanID IN (7003, 7001, 7002);', msg: 'У кредита 7002 предел 20 — вся команда должна отмениться с ошибкой 50060' },
            {
              sql: 'INSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate, Amount, InterestRate, TermMonths, Status, DaysOverdue) VALUES (9001, 1, 2, 21, \'20261101\', 1000000, 1, 120, N\'Активен\', 0);',
              msg: 'Ипотека под 1% — ошибка 50060'
            },
            'SELECT LoanID, InterestRate FROM Loans WHERE LoanID <= 7005 OR LoanID > 9000'
          ],
          hint: 'Проверка через IF EXISTS по inserted и LoanProducts: нашлась хоть одна плохая строка — THROW.',
          wrong: [
            'CREATE TRIGGER dbo.trRate ON Loans AFTER INSERT, UPDATE AS BEGIN SET NOCOUNT ON; DECLARE @r decimal(5, 2), @a decimal(5, 2), @b decimal(5, 2); SELECT @r = i.InterestRate, @a = p.MinRate, @b = p.MaxRate FROM inserted i JOIN LoanProducts p ON p.ProductID = i.ProductID; IF @r < @a OR @r > @b THROW 50060, N\'Ставка\', 1; END',
            'CREATE TRIGGER dbo.trRate ON Loans AFTER INSERT AS BEGIN SET NOCOUNT ON; IF EXISTS (SELECT 1 FROM inserted i JOIN LoanProducts p ON p.ProductID = i.ProductID WHERE i.InterestRate NOT BETWEEN p.MinRate AND p.MaxRate) THROW 50060, N\'Ставка\', 1; END'
          ],
          alsoOk: [
            'CREATE TRIGGER trRate ON Loans FOR UPDATE, INSERT AS IF EXISTS (SELECT 1 FROM inserted i WHERE NOT EXISTS (SELECT 1 FROM LoanProducts p WHERE p.ProductID = i.ProductID AND i.InterestRate BETWEEN p.MinRate AND p.MaxRate)) BEGIN ROLLBACK; THROW 50060, N\'Ставка вне пределов\', 1; END'
          ]
        },
        {
          t: 'quiz', id: 'm23l3t4',
          q: '<p>В триггере стоит <code>IF UPDATE(Phone)</code>. Выполнили <code>UPDATE Clients SET Phone = Phone WHERE ClientID = 1</code>. Сработает ли ветка под <code>IF</code>?</p>',
          options: ['Да: столбец упомянут в команде, хотя значение не изменилось', 'Нет: значение прежнее', 'Нет: триггер не запустится', 'Будет ошибка'],
          answer: 0,
          explain: 'UPDATE(столбец) отвечает на вопрос «писали ли в него». Изменилось ли значение, покажет только сравнение inserted и deleted.'
        }
      ]
    },
    {
      id: 'm23l4', title: 'INSTEAD OF, триггеры базы и когда триггер не нужен', minutes: 18,
      steps: [
        {
          t: 'text', title: 'Вместо, а не после',
          html: '<p>Кредитный продукт больше не выдают. Удалить его нельзя: на него ссылаются старые кредиты. Правильно — пометить как архивный. Но кто-нибудь всё равно выполнит <code>DELETE</code>…</p>' +
            '<p>Триггер <code>INSTEAD OF</code> («вместо») перехватывает команду. Самого удаления не будет, выполнится только код триггера. Таблицы <code>deleted</code> и <code>inserted</code> при этом заполнены: в них то, что <b>собирались</b> сделать.</p>' +
            '<table><tr><th></th><th>AFTER</th><th>INSTEAD OF</th></tr>' +
            '<tr><td>Когда</td><td>строки уже изменены</td><td>вместо изменения</td></tr>' +
            '<tr><td>Ограничения таблицы</td><td>уже проверены</td><td>ещё не проверялись</td></tr>' +
            '<tr><td>Для представления</td><td>нельзя</td><td>можно</td></tr>' +
            '<tr><td>Сколько на одну операцию</td><td>сколько угодно</td><td>один</td></tr></table>' +
            '<p>Второе применение — <b>представление из нескольких таблиц</b>. Вставить в него строку напрямую сервер не может: он не знает, что положить в какую таблицу. Триггер ему объяснит.</p>'
        },
        {
          t: 'example', title: 'Удаление превращается в пометку', write: true,
          setup: 'ALTER TABLE LoanProducts ADD IsArchived bit NOT NULL DEFAULT 0;',
          sql: 'CREATE OR ALTER TRIGGER dbo.trKeepProduct\n' +
            'ON LoanProducts\n' +
            'INSTEAD OF DELETE\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    UPDATE p\n' +
            '    SET IsArchived = 1\n' +
            '    FROM LoanProducts p\n' +
            '    JOIN deleted d ON d.ProductID = p.ProductID;\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'DELETE FROM LoanProducts WHERE ProductName IN (N\'Ипотека\', N\'Автокредит\');\n' +
            '\n' +
            'SELECT ProductID, ProductName, IsArchived FROM LoanProducts;',
          after: '<p>Команда <code>DELETE</code> выполнилась без ошибки, но все строки на месте, а два продукта помечены. Без триггера она упала бы с ошибкой 547: на продукты ссылаются кредиты.</p>' +
            '<p>Учтите обратную сторону: человек видит «затронуто строк: 2» и уверен, что удалил. О таких триггерах коллег предупреждают заранее.</p>'
        },
        {
          t: 'example', title: 'Вставка в представление', write: true,
          setup: 'CREATE VIEW dbo.StaffList AS\n' +
            'SELECT e.EmployeeID, e.FullName, e.Position, b.BranchName\n' +
            'FROM Employees e\n' +
            'JOIN Branches b ON b.BranchID = e.BranchID;',
          html: '<p>Кадровику удобно работать с представлением <code>dbo.StaffList</code>, где вместо номера филиала — его название. Научим это представление принимать новые строки.</p>',
          sql: 'CREATE OR ALTER TRIGGER dbo.trStaffInsert\n' +
            'ON dbo.StaffList\n' +
            'INSTEAD OF INSERT\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    INSERT INTO Employees (EmployeeID, FullName, Position, BranchID, HireDate, Salary)\n' +
            '    SELECT i.EmployeeID, i.FullName, i.Position, b.BranchID, \'20261101\', 45000\n' +
            '    FROM inserted i\n' +
            '    JOIN Branches b ON b.BranchName = i.BranchName;\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'INSERT INTO dbo.StaffList (EmployeeID, FullName, Position, BranchName)\n' +
            'VALUES (101, N\'Ормонова Нурзада\', N\'Стажёр\', N\'Ошский филиал\'),\n' +
            '       (102, N\'Ли Виктор\', N\'Стажёр\', N\'Таласский филиал\');\n' +
            '\n' +
            'SELECT * FROM Employees WHERE EmployeeID > 100;',
          after: '<p>Триггер нашёл номера филиалов по названиям и разложил данные по столбцам. А теперь подумайте: что будет, если ошибиться в названии? <code>JOIN</code> не найдёт пару, и сотрудник <b>молча</b> не добавится. Проверьте, а потом решите, как это исправить.</p>'
        },
        {
          t: 'text', title: 'Триггер на саму базу',
          html: '<p>Сторожа можно поставить не только у таблицы, но и у всей базы. <b>Триггер DDL</b> срабатывает, когда кто-то создаёт, меняет или удаляет объекты: <code>CREATE_TABLE</code>, <code>ALTER_TABLE</code>, <code>DROP_TABLE</code>, <code>CREATE_PROCEDURE</code>… Есть и группы: <code>DDL_TABLE_EVENTS</code> — всё, что касается таблиц.</p>' +
            '<pre class="sql">CREATE TRIGGER trNoDrop\nON DATABASE\nFOR DROP_TABLE\nAS …</pre>' +
            '<p>Таблиц <code>inserted</code> и <code>deleted</code> здесь нет. Что произошло, рассказывает функция <code>EVENTDATA()</code>: она возвращает XML с именем объекта, логином и полным текстом команды. Доставать из него значения можно по готовому образцу из примера ниже, а сам XML — тема модуля 26.</p>' +
            '<ul><li>Такой триггер бывает только <code>AFTER</code> (или <code>FOR</code> — это одно и то же). Отменить команду можно через <code>ROLLBACK</code> или <code>THROW</code>.</li>' +
            '<li>Имя пишут без схемы, а удаляют так: <code>DROP TRIGGER trNoDrop ON DATABASE;</code></li>' +
            '<li>Вместо <code>ON DATABASE</code> бывает <code>ON ALL SERVER</code> — события всего сервера, в том числе вход пользователей. С триггером на вход осторожнее: ошибка в нём не пустит на сервер никого.</li></ul>'
        },
        {
          t: 'example', title: 'Журнал изменений структуры и запрет удаления', write: true,
          expectError: true,
          setup: 'CREATE TABLE DdlLog (\n' +
            '    EventType nvarchar(100) NULL,\n' +
            '    ObjectName nvarchar(200) NULL,\n' +
            '    LoginName nvarchar(200) NULL,\n' +
            '    CommandText nvarchar(max) NULL\n' +
            ');',
          sql: 'CREATE OR ALTER TRIGGER trWatchTables\n' +
            'ON DATABASE\n' +
            'FOR DDL_TABLE_EVENTS\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '    DECLARE @e xml = EVENTDATA();\n' +
            '    DECLARE @Type nvarchar(100) = @e.value(\'(/EVENT_INSTANCE/EventType)[1]\', \'nvarchar(100)\');\n' +
            '\n' +
            '    IF @Type = N\'DROP_TABLE\'\n' +
            '        THROW 50070, N\'Таблицы в этой базе удаляет только администратор\', 1;\n' +
            '\n' +
            '    INSERT INTO DdlLog (EventType, ObjectName, LoginName, CommandText)\n' +
            '    SELECT @Type,\n' +
            '           @e.value(\'(/EVENT_INSTANCE/ObjectName)[1]\', \'nvarchar(200)\'),\n' +
            '           @e.value(\'(/EVENT_INSTANCE/LoginName)[1]\', \'nvarchar(200)\'),\n' +
            '           @e.value(\'(/EVENT_INSTANCE/TSQLCommand/CommandText)[1]\', \'nvarchar(max)\');\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'CREATE TABLE Test1 (ID int);\n' +
            'ALTER TABLE Test1 ADD Note nvarchar(50);\n' +
            'GO\n' +
            'DROP TABLE ImportRaw;\n' +
            'GO\n' +
            '\n' +
            'SELECT * FROM DdlLog;\n' +
            'SELECT COUNT(*) AS ImportRows FROM ImportRaw;',
          after: '<p>Создание и изменение записались в журнал вместе с текстом команды. Удаление отменено, и таблица <code>ImportRaw</code> цела. Это защита от случайности, а не от злого умысла: у кого есть права, тот сначала отключит триггер.</p>'
        },
        {
          t: 'text', title: 'Когда триггер — плохая идея',
          html: '<p>Триггер невидим. Человек читает <code>UPDATE</code> и не знает, что за ним меняются ещё три таблицы. Поэтому сначала проверьте, нет ли способа проще:</p>' +
            '<table><tr><th>Задача</th><th>Вместо триггера</th></tr>' +
            '<tr><td>число в пределах, поле не пустое</td><td><code>CHECK</code>, <code>NOT NULL</code></td></tr>' +
            '<tr><td>ссылка на существующую строку</td><td><code>FOREIGN KEY</code></td></tr>' +
            '<tr><td>подставить дату или имя по умолчанию</td><td><code>DEFAULT</code></td></tr>' +
            '<tr><td>посчитать столбец из соседних</td><td>вычисляемый столбец</td></tr>' +
            '<tr><td>хранить все прошлые версии строк</td><td>таблица с историей (модуль 27)</td></tr>' +
            '<tr><td>несколько шагов одной операции</td><td>процедура: код виден там, где его вызывают</td></tr>' +
            '<tr><td>отправить письмо</td><td>запись в очередь и задание по расписанию: почта зависнет — зависнет и касса</td></tr></table>' +
            '<p>Триггеру остаются журнал изменений, правила между таблицами и защита структуры базы. Пишите его коротким, без циклов и запросов к большим таблицам, и оставляйте в документации строку: «на этой таблице есть триггер».</p>' +
            '<div class="warn"><b>Цепочки</b>Триггер меняет таблицу, на которой есть свой триггер, тот — следующую… Сервер остановит цепочку на 32-м уровне, но разбираться в ней придётся вам.</div>'
        },
        {
          t: 'example', title: 'Найти, отключить, включить', write: true,
          setup: 'CREATE TABLE EditLog (Note nvarchar(50));\n' +
            'GO\n' +
            'CREATE TRIGGER dbo.trBranchEdit ON Branches AFTER UPDATE AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '    INSERT INTO EditLog SELECT CONCAT(N\'филиал \', BranchID) FROM inserted;\n' +
            'END;',
          html: '<p>Таблица ведёт себя странно: меняете одно, а меняется другое. Первым делом посмотрите, нет ли на ней триггеров.</p>',
          sql: 'SELECT name, OBJECT_NAME(parent_id) AS table_name, is_disabled, is_instead_of_trigger\n' +
            'FROM sys.triggers;\n' +
            '\n' +
            'DISABLE TRIGGER dbo.trBranchEdit ON Branches;\n' +
            'UPDATE Branches SET Address = N\'ул. Токтогула, 7\' WHERE BranchID = 2;\n' +
            '\n' +
            'ENABLE TRIGGER dbo.trBranchEdit ON Branches;\n' +
            'UPDATE Branches SET Address = N\'ул. Токтогула, 9\' WHERE BranchID = 3;\n' +
            '\n' +
            'SELECT * FROM EditLog;',
          after: '<p>В журнале только филиал 3: первую правку сторож проспал. Отключают триггер на время большой загрузки, и отключается он <b>для всех</b>. Поэтому <code>ENABLE</code> пишите в том же скрипте сразу, а не «потом». Код триггера покажет <code>sp_helptext</code>, а удалит его <code>DROP TRIGGER</code>.</p>'
        },
        {
          t: 'quiz', id: 'm23l4q1',
          q: '<p>Остаток на счёте не должен быть отрицательным. Чем это обеспечить?</p>',
          options: ['Триггером AFTER UPDATE', 'Ограничением CHECK (Balance >= 0)', 'Триггером INSTEAD OF UPDATE', 'Скалярной функцией'],
          answer: 1,
          explain: 'Правило касается одного столбца одной строки. CHECK для этого и создан: он быстрее, виден в описании таблицы и не зависит от чужого кода.'
        },
        {
          t: 'quiz', id: 'm23l4q2',
          q: '<p>На таблице <code>T</code> триггер <code>INSTEAD OF DELETE</code>, внутри которого только <code>PRINT N\'Нельзя\'</code>. Что станет со строками после <code>DELETE FROM T</code>?</p>',
          options: ['Удалятся, но появится сообщение', 'Останутся: триггер заменил собой удаление', 'Удалятся после COMMIT', 'Команда закончится ошибкой'],
          answer: 1,
          explain: 'INSTEAD OF выполняется вместо команды. Если триггер сам ничего не удаляет, не удалит никто.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm23l4t1', title: 'Филиалы не удаляют', write: true,
          setup: 'ALTER TABLE Branches ADD ClosedOn date NULL;',
          text: '<p>Филиал закрывают, но его строка нужна для истории. Создайте на <code>Branches</code> триггер <code>dbo.trCloseBranch</code>: вместо удаления он записывает в <code>ClosedOn</code> дату <b>1 ноября 2026 года</b> — всем филиалам, которые пытались удалить. Если дата закрытия уже стоит, её не меняют.</p>',
          solution: 'CREATE OR ALTER TRIGGER dbo.trCloseBranch\n' +
            'ON Branches\n' +
            'INSTEAD OF DELETE\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    UPDATE b\n' +
            '    SET ClosedOn = \'20261101\'\n' +
            '    FROM Branches b\n' +
            '    JOIN deleted d ON d.BranchID = b.BranchID\n' +
            '    WHERE b.ClosedOn IS NULL;\n' +
            'END;',
          probe: [
            'DELETE FROM Branches WHERE BranchID IN (6, 7);',
            { sql: 'SELECT BranchID, ClosedOn FROM Branches', msg: 'После удаления филиалов 6 и 7 все строки должны остаться, а дата — появиться у обоих' },
            'UPDATE Branches SET ClosedOn = \'20250101\' WHERE BranchID = 8; DELETE FROM Branches WHERE BranchID = 8;',
            { sql: 'SELECT BranchID, ClosedOn FROM Branches', msg: 'Дата закрытия филиала 8 уже стояла — менять её нельзя' }
          ],
          wrong: [
            'CREATE TRIGGER dbo.trCloseBranch ON Branches INSTEAD OF DELETE AS BEGIN SET NOCOUNT ON; DECLARE @ID int; SELECT @ID = BranchID FROM deleted; UPDATE Branches SET ClosedOn = \'20261101\' WHERE BranchID = @ID AND ClosedOn IS NULL; END',
            'CREATE TRIGGER dbo.trCloseBranch ON Branches INSTEAD OF DELETE AS UPDATE b SET ClosedOn = \'20261101\' FROM Branches b JOIN deleted d ON d.BranchID = b.BranchID;'
          ],
          alsoOk: [
            'CREATE TRIGGER trCloseBranch ON Branches INSTEAD OF DELETE AS UPDATE Branches SET ClosedOn = ISNULL(ClosedOn, \'20261101\') WHERE BranchID IN (SELECT BranchID FROM deleted);'
          ]
        },
        {
          t: 'task', id: 'm23l4t2', title: 'Таблицы под охраной', write: true,
          text: '<p>Стажёр уже дважды удалял не ту таблицу. Создайте в базе триггер <code>trNoDrop</code>, который отменяет любой <code>DROP TABLE</code> с ошибкой <b>50080</b>. Создавать и менять таблицы по-прежнему можно.</p>',
          solution: 'CREATE OR ALTER TRIGGER trNoDrop\n' +
            'ON DATABASE\n' +
            'FOR DROP_TABLE\n' +
            'AS\n' +
            'BEGIN\n' +
            '    THROW 50080, N\'Удалять таблицы нельзя\', 1;\n' +
            'END;',
          probe: [
            { sql: 'DROP TABLE ImportRaw;', msg: 'Удаление таблицы должно заканчиваться ошибкой 50080' },
            { sql: 'SELECT COUNT(*) AS Cnt FROM ImportRaw', msg: 'Таблица ImportRaw должна остаться на месте' },
            {
              sql: 'CREATE TABLE Temp1 (ID int); ALTER TABLE Temp1 ADD Note nvarchar(10); INSERT INTO Temp1 VALUES (1, N\'а\'); SELECT ID, Note FROM Temp1;',
              msg: 'Создавать и менять таблицы должно быть можно'
            }
          ],
          hint: 'ON DATABASE вместо имени таблицы, а событие — DROP_TABLE.',
          wrong: [
            'CREATE TRIGGER trNoDrop ON DATABASE FOR DDL_TABLE_EVENTS AS THROW 50080, N\'Нельзя\', 1;',
            'CREATE TRIGGER trNoDrop ON DATABASE FOR DROP_TABLE AS PRINT N\'Нельзя\';',
            'CREATE TRIGGER trNoDrop ON DATABASE FOR DROP_TABLE AS BEGIN PRINT N\'Нельзя\'; ROLLBACK; END'
          ],
          alsoOk: ['CREATE TRIGGER trNoDrop ON DATABASE AFTER DROP_TABLE AS BEGIN ROLLBACK; THROW 50080, N\'Таблицу удалять нельзя\', 1; END']
        },
        {
          t: 'task', id: 'm23l4t3', title: 'Лишний триггер', write: true,
          setup: 'CREATE TRIGGER dbo.trBalance ON Accounts AFTER INSERT, UPDATE AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '    IF EXISTS (SELECT 1 FROM inserted WHERE Balance < 0)\n' +
            '        THROW 50090, N\'Остаток не может быть отрицательным\', 1;\n' +
            'END;',
          text: '<p>В базе есть триггер <code>dbo.trBalance</code>: он не даёт записать в <code>Accounts.Balance</code> отрицательное число. Замените его тем, что для этого и придумано: <b>удалите триггер</b> и добавьте таблице ограничение <code>CHECK</code> с тем же смыслом.</p>',
          solution: 'DROP TRIGGER dbo.trBalance;\n' +
            '\n' +
            'ALTER TABLE Accounts\n' +
            'ADD CONSTRAINT CK_Accounts_Balance CHECK (Balance >= 0);',
          probe: [
            { sql: 'SELECT COUNT(*) AS Cnt FROM sys.triggers WHERE name = N\'trBalance\'', msg: 'Триггер trBalance нужно удалить' },
            { sql: 'UPDATE Accounts SET Balance = -1 WHERE AccountID = 1001;', msg: 'Отрицательный остаток должно запретить ограничение CHECK (ошибка 547)' },
            { sql: 'UPDATE Accounts SET Balance = 0 WHERE AccountID = 1001; SELECT Balance FROM Accounts WHERE AccountID = 1001;', msg: 'Нулевой остаток разрешён' }
          ],
          wrong: [
            'DROP TRIGGER dbo.trBalance;',
            'ALTER TABLE Accounts ADD CONSTRAINT CK_Accounts_Balance CHECK (Balance >= 0);',
            'DROP TRIGGER dbo.trBalance; ALTER TABLE Accounts ADD CHECK (Balance > 0);'
          ],
          alsoOk: ['ALTER TABLE Accounts ADD CHECK (NOT Balance < 0); DROP TRIGGER IF EXISTS trBalance;']
        },
        {
          t: 'quiz', id: 'm23l4t4',
          q: '<p>Для каких задач триггер подходит? Отметьте все.</p>',
          options: [
            'Записать в журнал, кто и когда менял ставки по кредитам',
            'Запретить пустую фамилию',
            'Запретить закрывать филиал, в котором есть клиенты',
            'Подставить сегодняшнюю дату в новую строку',
            'Не дать удалить таблицу'
          ],
          answer: [0, 2, 4],
          explain: 'Пустую фамилию запрещает NOT NULL, дату подставляет DEFAULT. Журнал, правило между двумя таблицами и защита структуры — работа триггера.'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm23hw1', title: 'Группа риска', write: true,
      text: '<p>Отдел рисков просит одно правило на все отчёты. Создайте функцию <code>dbo.RiskGroup</code> с параметрами <code>@Days int</code> и <code>@Amount decimal(18, 2)</code>, тип ответа — <code>nvarchar(20)</code>. Правила проверяются по порядку:</p>' +
        '<ul><li>просрочки нет (NULL, ноль или меньше) — «Низкий»;</li>' +
        '<li>просрочка больше 90 дней <b>или</b> сумма больше 1 000 000 — «Высокий»;</li>' +
        '<li>всё остальное — «Средний».</li></ul>',
      solution: 'CREATE OR ALTER FUNCTION dbo.RiskGroup (@Days int, @Amount decimal(18, 2))\n' +
        'RETURNS nvarchar(20)\n' +
        'AS\n' +
        'BEGIN\n' +
        '    IF @Days IS NULL OR @Days <= 0\n' +
        '        RETURN N\'Низкий\';\n' +
        '\n' +
        '    IF @Days > 90 OR @Amount > 1000000\n' +
        '        RETURN N\'Высокий\';\n' +
        '\n' +
        '    RETURN N\'Средний\';\n' +
        'END;',
      probe: [
        {
          sql: 'SELECT dbo.RiskGroup(NULL, 5000000) AS A, dbo.RiskGroup(0, 5000000) AS B, dbo.RiskGroup(90, 1000000) AS C, dbo.RiskGroup(91, 10) AS D, dbo.RiskGroup(5, 1000001) AS E;',
          msg: 'Проверка границ: NULL, 0, 90 и 91 день, ровно миллион и миллион с сомом'
        },
        'SELECT LoanID, dbo.RiskGroup(DaysOverdue, Amount) AS Risk FROM Loans'
      ],
      hint: 'Каждое правило — свой IF с RETURN. Последний RETURN без условия.',
      wrong: [
        'CREATE FUNCTION dbo.RiskGroup (@Days int, @Amount decimal(18, 2)) RETURNS nvarchar(20) AS BEGIN IF @Days > 90 OR @Amount > 1000000 RETURN N\'Высокий\'; IF @Days <= 0 RETURN N\'Низкий\'; RETURN N\'Средний\'; END',
        'CREATE FUNCTION dbo.RiskGroup (@Days int, @Amount decimal(18, 2)) RETURNS nvarchar(20) AS BEGIN IF @Days <= 0 RETURN N\'Низкий\'; IF @Days > 90 OR @Amount > 1000000 RETURN N\'Высокий\'; RETURN N\'Средний\'; END'
      ],
      alsoOk: [
        'CREATE FUNCTION dbo.RiskGroup (@Days int, @Amount decimal(18, 2)) RETURNS nvarchar(20) AS BEGIN RETURN CASE WHEN ISNULL(@Days, 0) <= 0 THEN N\'Низкий\' WHEN @Days > 90 OR @Amount > 1000000 THEN N\'Высокий\' ELSE N\'Средний\' END; END'
      ]
    },
    {
      id: 'm23hw2', title: 'Отчёт о выдачах за период', write: true,
      text: '<p>Каждый месяц просят один отчёт за разные даты. Создайте табличную функцию <code>dbo.IssuedLoans</code> с параметрами <code>@From date</code> и <code>@To date</code>. Для <b>каждого</b> продукта она возвращает <code>ProductID</code>, <code>ProductName</code>, <code>Cnt</code> — сколько кредитов выдано с <code>@From</code> по <code>@To</code> <b>включительно</b>, и <code>Total</code> — их сумму. Если выдач не было, <code>Cnt</code> и <code>Total</code> равны 0.</p>',
      solution: 'CREATE OR ALTER FUNCTION dbo.IssuedLoans (@From date, @To date)\n' +
        'RETURNS TABLE\n' +
        'AS\n' +
        'RETURN (\n' +
        '    SELECT p.ProductID, p.ProductName,\n' +
        '           COUNT(l.LoanID) AS Cnt,\n' +
        '           ISNULL(SUM(l.Amount), 0) AS Total\n' +
        '    FROM LoanProducts p\n' +
        '    LEFT JOIN Loans l ON l.ProductID = p.ProductID\n' +
        '                     AND l.IssueDate BETWEEN @From AND @To\n' +
        '    GROUP BY p.ProductID, p.ProductName\n' +
        ');',
      probe: [
        { sql: 'SELECT * FROM dbo.IssuedLoans(\'20260901\', \'20260930\')', msg: 'За сентябрь 2026 года вернулось не то. Продукты без выдач тоже должны быть в списке' },
        'SELECT * FROM dbo.IssuedLoans(\'20250101\', \'20251231\')',
        { sql: 'SELECT SUM(Cnt) AS Cnt FROM dbo.IssuedLoans(\'19990101\', \'19991231\')', msg: 'В пустом периоде должно быть шесть продуктов с нулями' },
        'SELECT COUNT(*) AS Products FROM dbo.IssuedLoans(\'19990101\', \'19991231\')'
      ],
      hint: 'Условие на дату поставьте в ON, а не в WHERE: иначе LEFT JOIN превратится в обычный, и продукты без выдач пропадут.',
      wrong: [
        'CREATE FUNCTION dbo.IssuedLoans (@From date, @To date) RETURNS TABLE AS RETURN (SELECT p.ProductID, p.ProductName, COUNT(l.LoanID) AS Cnt, ISNULL(SUM(l.Amount), 0) AS Total FROM LoanProducts p LEFT JOIN Loans l ON l.ProductID = p.ProductID WHERE l.IssueDate BETWEEN @From AND @To GROUP BY p.ProductID, p.ProductName);',
        'CREATE FUNCTION dbo.IssuedLoans (@From date, @To date) RETURNS TABLE AS RETURN (SELECT p.ProductID, p.ProductName, COUNT(*) AS Cnt, ISNULL(SUM(l.Amount), 0) AS Total FROM LoanProducts p LEFT JOIN Loans l ON l.ProductID = p.ProductID AND l.IssueDate BETWEEN @From AND @To GROUP BY p.ProductID, p.ProductName);'
      ],
      alsoOk: [
        'CREATE FUNCTION dbo.IssuedLoans (@From date, @To date) RETURNS TABLE AS RETURN (SELECT p.ProductID, p.ProductName, x.Cnt, x.Total FROM LoanProducts p CROSS APPLY (SELECT COUNT(*) AS Cnt, ISNULL(SUM(Amount), 0) AS Total FROM Loans l WHERE l.ProductID = p.ProductID AND l.IssueDate >= @From AND l.IssueDate <= @To) x);'
      ]
    },
    {
      id: 'm23hw3', title: 'Три крупнейшие операции',
      text: '<p>Служба безопасности проверяет клиентов из города Талас. Для каждого их счёта в сомах (<code>Currency = \'KGS\'</code>) выведите три самые крупные <b>проведённые</b> операции: <code>AccountID</code>, <code>TransactionID</code>, <code>Amount</code>. При равных суммах раньше идёт операция с меньшим номером. Счета без операций не нужны. Решите через <code>APPLY</code>.</p>',
      solution: 'SELECT a.AccountID, x.TransactionID, x.Amount\n' +
        'FROM Accounts a\n' +
        'JOIN Clients c ON c.ClientID = a.ClientID\n' +
        'CROSS APPLY (\n' +
        '    SELECT TOP (3) t.TransactionID, t.Amount\n' +
        '    FROM Transactions t\n' +
        '    WHERE t.AccountID = a.AccountID AND t.Status = N\'Проведена\'\n' +
        '    ORDER BY t.Amount DESC, t.TransactionID\n' +
        ') x\n' +
        'WHERE c.City = N\'Талас\' AND a.Currency = \'KGS\';',
      check: { require: [['\\bAPPLY\\b', 'Решите задачу через APPLY.']] },
      hint: 'Слева — счета нужных клиентов, справа в скобках — TOP (3) операций этого счёта.',
      wrong: [
        'SELECT TOP (3) a.AccountID, t.TransactionID, t.Amount FROM Accounts a JOIN Clients c ON c.ClientID = a.ClientID JOIN Transactions t ON t.AccountID = a.AccountID WHERE c.City = N\'Талас\' AND a.Currency = \'KGS\' AND t.Status = N\'Проведена\' ORDER BY t.Amount DESC;',
        'SELECT a.AccountID, x.TransactionID, x.Amount FROM Accounts a JOIN Clients c ON c.ClientID = a.ClientID CROSS APPLY (SELECT TOP (3) t.TransactionID, t.Amount FROM Transactions t WHERE t.AccountID = a.AccountID ORDER BY t.Amount DESC, t.TransactionID) x WHERE c.City = N\'Талас\' AND a.Currency = \'KGS\';'
      ]
    },
    {
      id: 'm23hw4', title: 'Полный журнал кредитов', write: true,
      setup: 'CREATE TABLE LoanAudit (\n' +
        '    LoanID int NOT NULL,\n' +
        '    Action nvarchar(10) NOT NULL,\n' +
        '    OldAmount decimal(18, 2) NULL,\n' +
        '    NewAmount decimal(18, 2) NULL\n' +
        ');',
      text: '<p>Аудиторы хотят видеть историю сумм. Создайте на <code>Loans</code> один триггер <code>dbo.trLoanAudit</code> на <code>INSERT</code>, <code>UPDATE</code> и <code>DELETE</code>. Он добавляет в <code>LoanAudit</code> по строке на <b>каждый</b> кредит:</p>' +
        '<ul><li>новый — <code>Action</code> «INSERT», старая сумма NULL;</li>' +
        '<li>удалённый — «DELETE», новая сумма NULL;</li>' +
        '<li>изменённый — «UPDATE», обе суммы, но только если <code>Amount</code> действительно изменился.</li></ul>',
      solution: 'CREATE OR ALTER TRIGGER dbo.trLoanAudit\n' +
        'ON Loans\n' +
        'AFTER INSERT, UPDATE, DELETE\n' +
        'AS\n' +
        'BEGIN\n' +
        '    SET NOCOUNT ON;\n' +
        '\n' +
        '    INSERT INTO LoanAudit (LoanID, Action, OldAmount, NewAmount)\n' +
        '    SELECT ISNULL(i.LoanID, d.LoanID),\n' +
        '           CASE WHEN d.LoanID IS NULL THEN N\'INSERT\'\n' +
        '                WHEN i.LoanID IS NULL THEN N\'DELETE\'\n' +
        '                ELSE N\'UPDATE\' END,\n' +
        '           d.Amount, i.Amount\n' +
        '    FROM inserted i\n' +
        '    FULL JOIN deleted d ON d.LoanID = i.LoanID\n' +
        '    WHERE d.LoanID IS NULL OR i.LoanID IS NULL OR i.Amount <> d.Amount;\n' +
        'END;',
      probe: [
        'INSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate, Amount, InterestRate, TermMonths, Status, DaysOverdue) VALUES (9001, 1, 1, 21, \'20261101\', 50000, 20, 12, N\'Активен\', 0), (9002, 3, 1, 21, \'20261101\', 60000, 20, 12, N\'Активен\', 0);',
        'UPDATE Loans SET Amount = Amount + 1000 WHERE LoanID IN (7001, 7003, 9001);',
        'UPDATE Loans SET Status = N\'Погашен\' WHERE LoanID IN (7001, 7003);',
        'DELETE FROM Loans WHERE LoanID >= 9001;',
        {
          sql: 'SELECT LoanID, Action, OldAmount, NewAmount FROM LoanAudit',
          msg: 'После двух вставок, трёх изменений суммы, двух изменений статуса и двух удалений в журнале должно быть семь строк'
        }
      ],
      hint: 'FULL JOIN между inserted и deleted показывает все три случая сразу: пусто слева, пусто справа или заполнены обе стороны.',
      wrong: [
        'CREATE TRIGGER dbo.trLoanAudit ON Loans AFTER INSERT, UPDATE, DELETE AS BEGIN SET NOCOUNT ON; INSERT INTO LoanAudit (LoanID, Action, OldAmount, NewAmount) SELECT i.LoanID, N\'INSERT\', NULL, i.Amount FROM inserted i; INSERT INTO LoanAudit (LoanID, Action, OldAmount, NewAmount) SELECT d.LoanID, N\'DELETE\', d.Amount, NULL FROM deleted d; END',
        'CREATE TRIGGER dbo.trLoanAudit ON Loans AFTER INSERT, UPDATE, DELETE AS BEGIN SET NOCOUNT ON; INSERT INTO LoanAudit (LoanID, Action, OldAmount, NewAmount) SELECT ISNULL(i.LoanID, d.LoanID), CASE WHEN d.LoanID IS NULL THEN N\'INSERT\' WHEN i.LoanID IS NULL THEN N\'DELETE\' ELSE N\'UPDATE\' END, d.Amount, i.Amount FROM inserted i FULL JOIN deleted d ON d.LoanID = i.LoanID; END'
      ],
      alsoOk: [
        'CREATE TRIGGER dbo.trLoanAudit ON Loans AFTER INSERT, UPDATE, DELETE AS BEGIN SET NOCOUNT ON; INSERT INTO LoanAudit SELECT i.LoanID, N\'INSERT\', NULL, i.Amount FROM inserted i WHERE NOT EXISTS (SELECT 1 FROM deleted d WHERE d.LoanID = i.LoanID); INSERT INTO LoanAudit SELECT d.LoanID, N\'DELETE\', d.Amount, NULL FROM deleted d WHERE NOT EXISTS (SELECT 1 FROM inserted i WHERE i.LoanID = d.LoanID); INSERT INTO LoanAudit SELECT i.LoanID, N\'UPDATE\', d.Amount, i.Amount FROM inserted i JOIN deleted d ON d.LoanID = i.LoanID WHERE i.Amount <> d.Amount; END'
      ]
    },
    {
      id: 'm23hw5', title: 'Филиал с клиентами не закрыть', write: true,
      setup: 'ALTER TABLE Branches ADD IsOpen bit NOT NULL DEFAULT 1;',
      text: '<p>В <code>Branches</code> появился столбец <code>IsOpen</code>. Правило банка: филиал нельзя закрыть (<code>IsOpen = 0</code>), пока за ним числится хотя бы один клиент (<code>Clients.BranchID</code>). Создайте на <code>Branches</code> триггер <code>dbo.trBranchClose</code>, который после <code>UPDATE</code> проверяет это и отменяет команду ошибкой <b>50055</b>. Остальные изменения филиалов проходят свободно, даже если филиал уже закрыт и клиентов у него нет.</p>',
      solution: 'CREATE OR ALTER TRIGGER dbo.trBranchClose\n' +
        'ON Branches\n' +
        'AFTER UPDATE\n' +
        'AS\n' +
        'BEGIN\n' +
        '    SET NOCOUNT ON;\n' +
        '\n' +
        '    IF EXISTS (\n' +
        '        SELECT 1\n' +
        '        FROM inserted i\n' +
        '        WHERE i.IsOpen = 0\n' +
        '          AND EXISTS (SELECT 1 FROM Clients c WHERE c.BranchID = i.BranchID))\n' +
        '        THROW 50055, N\'В филиале есть клиенты: закрывать нельзя\', 1;\n' +
        'END;',
      probe: [
        { sql: 'UPDATE Branches SET IsOpen = 0 WHERE BranchID = 7;', msg: 'В филиале 7 есть клиенты — ошибка 50055' },
        {
          sql: 'UPDATE Clients SET BranchID = 4 WHERE BranchID = 8; UPDATE Branches SET IsOpen = 0 WHERE BranchID = 8; SELECT BranchID, IsOpen FROM Branches;',
          msg: 'Клиентов филиала 8 перевели в другой — теперь его можно закрыть'
        },
        { sql: 'UPDATE Branches SET Address = N\'ул. Новая, 1\' WHERE BranchID IN (1, 8);', msg: 'Смена адреса должна проходить' },
        { sql: 'UPDATE Branches SET IsOpen = 0 WHERE BranchID IN (7, 8);', msg: 'Одна из двух строк нарушает правило — вся команда отменяется с ошибкой 50055' },
        'SELECT BranchID, IsOpen, Address FROM Branches'
      ],
      hint: 'Ищите в inserted строки с IsOpen = 0, у которых есть клиенты. Нашлась хоть одна — THROW.',
      wrong: [
        'CREATE TRIGGER dbo.trBranchClose ON Branches AFTER UPDATE AS BEGIN SET NOCOUNT ON; DECLARE @ID int, @Open bit; SELECT @ID = BranchID, @Open = IsOpen FROM inserted; IF @Open = 0 AND EXISTS (SELECT 1 FROM Clients WHERE BranchID = @ID) THROW 50055, N\'Нельзя\', 1; END',
        'CREATE TRIGGER dbo.trBranchClose ON Branches AFTER UPDATE AS BEGIN SET NOCOUNT ON; IF EXISTS (SELECT 1 FROM inserted i JOIN Clients c ON c.BranchID = i.BranchID) THROW 50055, N\'Нельзя\', 1; END'
      ],
      alsoOk: [
        'CREATE TRIGGER dbo.trBranchClose ON Branches FOR UPDATE AS IF EXISTS (SELECT 1 FROM inserted i JOIN Clients c ON c.BranchID = i.BranchID WHERE i.IsOpen = 0) BEGIN ROLLBACK; THROW 50055, N\'Нельзя\', 1; END'
      ]
    },
    {
      id: 'm23hw6', title: 'Заявки на наличные', write: true,
      setup: 'CREATE TABLE CashOrders (\n' +
        '    OrderID int IDENTITY(1, 1) PRIMARY KEY,\n' +
        '    AccountID int NOT NULL,\n' +
        '    Amount decimal(18, 2) NOT NULL CHECK (Amount > 0)\n' +
        ');',
      text: '<p>Клиенты заранее заказывают наличные: заявки лежат в <code>CashOrders</code>. По счёту нельзя заказать больше, чем на нём есть. Сделайте два объекта:</p>' +
        '<ol><li>функцию <code>dbo.FreeSum</code> с параметром <code>@AccountID int</code>, ответ <code>decimal(18, 2)</code>: остаток счёта (<code>Accounts.Balance</code>) минус сумма всех его заявок. Заявок нет — просто остаток. Счёта нет — NULL;</li>' +
        '<li>триггер <code>dbo.trCashOrders</code> на вставку в <code>CashOrders</code>: если после вставки хотя бы у одного счёта свободная сумма отрицательная или счёта не существует, — ошибка <b>50100</b>, и не добавляется ни одна заявка из команды. Используйте в нём свою функцию.</li></ol>',
      solution: 'CREATE OR ALTER FUNCTION dbo.FreeSum (@AccountID int)\n' +
        'RETURNS decimal(18, 2)\n' +
        'AS\n' +
        'BEGIN\n' +
        '    DECLARE @Ordered decimal(18, 2) =\n' +
        '        (SELECT ISNULL(SUM(Amount), 0) FROM CashOrders WHERE AccountID = @AccountID);\n' +
        '\n' +
        '    RETURN (SELECT Balance FROM Accounts WHERE AccountID = @AccountID) - @Ordered;\n' +
        'END;\n' +
        'GO\n' +
        '\n' +
        'CREATE OR ALTER TRIGGER dbo.trCashOrders\n' +
        'ON CashOrders\n' +
        'AFTER INSERT\n' +
        'AS\n' +
        'BEGIN\n' +
        '    SET NOCOUNT ON;\n' +
        '\n' +
        '    IF EXISTS (SELECT 1 FROM inserted WHERE ISNULL(dbo.FreeSum(AccountID), -1) < 0)\n' +
        '        THROW 50100, N\'Счёта нет или на нём не хватает денег для заявки\', 1;\n' +
        'END;',
      probe: [
        { sql: 'SELECT dbo.FreeSum(1002) AS A, dbo.FreeSum(5) AS B;', msg: 'Без заявок FreeSum возвращает остаток счёта, а для несуществующего счёта — NULL' },
        { sql: 'INSERT INTO CashOrders (AccountID, Amount) VALUES (1002, 30000), (1004, 1000);', msg: 'Две обычные заявки должны пройти' },
        { sql: 'SELECT dbo.FreeSum(1002) AS A;', msg: 'После заявки свободная сумма должна уменьшиться' },
        { sql: 'INSERT INTO CashOrders (AccountID, Amount) VALUES (1002, 30000);', msg: 'Вторая заявка вместе с первой превышает остаток — ошибка 50100' },
        {
          sql: 'INSERT INTO CashOrders (AccountID, Amount) VALUES (1001, 100), (1010, 900000), (1004, 100);',
          msg: 'Одна из трёх заявок слишком большая — вся команда отменяется с ошибкой 50100'
        },
        { sql: 'INSERT INTO CashOrders (AccountID, Amount) VALUES (5, 100);', msg: 'Счёта 5 нет — ошибка 50100' },
        'SELECT AccountID, Amount FROM CashOrders'
      ],
      hint: 'Когда работает AFTER-триггер, новые заявки уже лежат в CashOrders, поэтому FreeSum их учтёт. Осталось найти среди inserted счета, где получилось меньше нуля или NULL.',
      explain: 'Функция с запросом внутри вызывается только для строк из inserted, а их обычно одна-две. Для такой проверки цена приемлема.',
      wrong: [
        'CREATE FUNCTION dbo.FreeSum (@AccountID int) RETURNS decimal(18, 2) AS BEGIN RETURN (SELECT Balance FROM Accounts WHERE AccountID = @AccountID) - (SELECT ISNULL(SUM(Amount), 0) FROM CashOrders WHERE AccountID = @AccountID); END;\nGO\nCREATE TRIGGER dbo.trCashOrders ON CashOrders AFTER INSERT AS BEGIN SET NOCOUNT ON; IF EXISTS (SELECT 1 FROM inserted WHERE dbo.FreeSum(AccountID) < 0) THROW 50100, N\'Мало\', 1; END;',
        'CREATE FUNCTION dbo.FreeSum (@AccountID int) RETURNS decimal(18, 2) AS BEGIN RETURN (SELECT Balance FROM Accounts WHERE AccountID = @AccountID) - (SELECT SUM(Amount) FROM CashOrders WHERE AccountID = @AccountID); END;\nGO\nCREATE TRIGGER dbo.trCashOrders ON CashOrders AFTER INSERT AS BEGIN SET NOCOUNT ON; IF EXISTS (SELECT 1 FROM inserted WHERE ISNULL(dbo.FreeSum(AccountID), -1) < 0) THROW 50100, N\'Мало\', 1; END;'
      ],
      alsoOk: [
        'CREATE FUNCTION dbo.FreeSum (@AccountID int) RETURNS decimal(18, 2) AS BEGIN DECLARE @b decimal(18, 2); SELECT @b = a.Balance - ISNULL((SELECT SUM(o.Amount) FROM CashOrders o WHERE o.AccountID = a.AccountID), 0) FROM Accounts a WHERE a.AccountID = @AccountID; RETURN @b; END;\nGO\nCREATE TRIGGER dbo.trCashOrders ON CashOrders AFTER INSERT AS IF EXISTS (SELECT 1 FROM inserted i WHERE dbo.FreeSum(i.AccountID) IS NULL OR dbo.FreeSum(i.AccountID) < 0) BEGIN ROLLBACK; THROW 50100, N\'Нельзя\', 1; END;'
      ]
    }
  ]
});
