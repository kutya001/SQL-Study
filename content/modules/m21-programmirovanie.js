/* Модуль 21. Программирование на T-SQL */
COURSE.addModule({
  id: 'm21', num: 21, part: 'dev', title: 'Программирование на T-SQL',
  short: 'Переменные, IF и WHILE, обработка ошибок, курсоры и динамический SQL: скрипт, который сам решает, что делать дальше.',
  goal: '<p>До сих пор вы отправляли серверу по одной команде и сами решали, что делать дальше. В этом модуле решать начнёт скрипт: запомнит промежуточное значение, проверит условие, повторит шаг и не бросит работу на первой плохой строке. Программировать раньше не нужно — начнём с переменной.</p>',
  read: [
    ['Документация Microsoft: управление ходом выполнения', 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/control-of-flow'],
    ['Документация Microsoft: TRY … CATCH', 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/try-catch-transact-sql'],
    ['Документация Microsoft: DECLARE CURSOR', 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/declare-cursor-transact-sql'],
    [
      'Документация Microsoft: sp_executesql',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/system-stored-procedures/sp-executesql-transact-sql'
    ],
    ['Документация Microsoft: SQL-инъекция', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/security/sql-injection']
  ],
  lessons: [
    {
      id: 'm21l1', title: 'Переменные, IF и WHILE', minutes: 20,
      steps: [
        {
          t: 'text', title: 'Скрипт, который решает сам',
          html: '<p>Каждое утро вы делаете одно и то же: проверяете, загрузился ли курс доллара. Загрузился — считаете отчёт. Нет — пишете коллегам. Запросы выполняет сервер, а <b>решаете</b> каждый раз вы.</p>' +
            '<p>Решение тоже можно поручить скрипту. Для этого хватит четырёх вещей:</p>' +
            '<table><tr><th>Что</th><th>Зачем</th><th>В жизни</th></tr>' +
            '<tr><td>Переменная</td><td>запомнить одно значение</td><td>листок с цифрой на столе</td></tr>' +
            '<tr><td><code>IF … ELSE</code></td><td>выбрать, что делать</td><td>«если дождь — беру зонт, иначе — нет»</td></tr>' +
            '<tr><td><code>WHILE</code></td><td>повторять, пока условие верно</td><td>«мешать, пока сахар не растворится»</td></tr>' +
            '<tr><td><code>PRINT</code></td><td>написать сообщение</td><td>записка самому себе</td></tr></table>' +
            '<p>Начнём с переменной (variable). Это имя, под которым лежит <b>одно</b> значение. Имя начинается с <code>@</code>, а тип указывают при объявлении:</p>' +
            '<pre class="sql">DECLARE @City nvarchar(50) = N\'Ош\';   -- объявили и сразу положили значение\nDECLARE @Rate decimal(9, 4);          -- объявили, внутри пока NULL\nSET @Rate = 87.5;                     -- положили значение\nSELECT @Rate * 100 AS Som;            -- использовали</pre>' +
            '<div class="note"><b>Только значение.</b> Переменная заменяет число, дату или текст. Имя таблицы или столбца через неё не подставить: <code>FROM @City</code> не сработает. Что делать в таком случае — в уроке 4.</div>'
        },
        {
          t: 'example', title: 'Одно значение на весь скрипт',
          sql: 'DECLARE @City nvarchar(50) = N\'Ош\',\n' +
            '        @From date = \'20260101\';\n' +
            '\n' +
            'SELECT COUNT(*) AS Clients\n' +
            'FROM Clients\n' +
            'WHERE City = @City;\n' +
            '\n' +
            'SELECT COUNT(*) AS NewClients\n' +
            'FROM Clients\n' +
            'WHERE City = @City AND RegistrationDate >= @From;\n' +
            '\n' +
            'SELECT COUNT(*) AS Accounts\n' +
            'FROM Accounts a\n' +
            'JOIN Clients c ON c.ClientID = a.ClientID\n' +
            'WHERE c.City = @City;',
          after: '<p>Три ответа про один город. Поменяйте <code>N\'Ош\'</code> на <code>N\'Нарын\'</code> в первой строке — изменятся все три. Без переменной город пришлось бы править в трёх местах, и в одном его обязательно забыли бы.</p>'
        },
        {
          t: 'example', title: 'Положить в переменную значение из таблицы',
          html: '<p>Это делают двумя способами: через <code>SET</code> и через <code>SELECT</code>. Пока строка в таблице одна, разницы нет. Посмотрите, что будет, если строки <b>нет</b>: курса юаня в базе не существует.</p>',
          sql: 'DECLARE @Rate decimal(9, 4) = 1;\n' +
            '\n' +
            'SELECT @Rate = Rate FROM CurrencyRates WHERE Currency = \'CNY\';\n' +
            'SELECT @Rate AS AfterSelect;\n' +
            '\n' +
            'SET @Rate = (SELECT Rate FROM CurrencyRates WHERE Currency = \'CNY\');\n' +
            'SELECT @Rate AS AfterSet;',
          after: '<p><code>SELECT</code> не нашёл строк и оставил в переменной старое значение. Отчёт посчитался бы по курсу 1, и никто бы не заметил. <code>SET</code> честно положил <code>NULL</code>.</p>' +
            '<p>Есть и второе отличие. Если строк несколько, <code>SELECT</code> молча возьмёт последнюю попавшуюся, а <code>SET</code> остановится с ошибкой 512. Поэтому одно значение берите через <code>SET</code>. <code>SELECT @a = …, @b = …</code> удобен, когда нужно заполнить несколько переменных из одной строки.</p>'
        },
        {
          t: 'text', title: 'IF … ELSE: выбрать, что делать',
          html: '<pre class="sql">IF EXISTS (SELECT * FROM CurrencyRates WHERE RateDate = \'20261031\')\n    PRINT N\'Курс есть, можно считать\';\nELSE\n    PRINT N\'Курса ещё нет, ждём\';</pre>' +
            '<ul><li>После <code>IF</code> стоит условие, такое же, как в <code>WHERE</code>. Верно — выполняется команда под ним, иначе — команда под <code>ELSE</code>. Часть <code>ELSE</code> можно не писать.</li>' +
            '<li>Если в условии встретился <code>NULL</code>, ответ «неизвестно», и скрипт идёт в <code>ELSE</code>.</li>' +
            '<li><code>IF</code> управляет <b>одной</b> следующей командой. Нужно несколько — объедините их словами <code>BEGIN … END</code>.</li></ul>' +
            '<div class="warn"><b>Отступ ничего не значит</b>Здесь удаление выполнится всегда, хотя выглядит как часть <code>IF</code>:<pre class="sql">IF @Loaded = 1\n    PRINT N\'Данные загружены\';\n    DELETE FROM ImportRaw;      -- к IF уже не относится</pre>Чтобы не попасться, ставьте <code>BEGIN … END</code> даже вокруг одной команды.</div>'
        },
        {
          t: 'example', title: 'Тревога, если просрочки много',
          sql: 'DECLARE @Bad int = (SELECT COUNT(*) FROM Loans WHERE Status = N\'Просрочен\');\n' +
            'DECLARE @All int = (SELECT COUNT(*) FROM Loans WHERE Status <> N\'Погашен\');\n' +
            'DECLARE @Share decimal(5, 2) = 100.0 * @Bad / @All;\n' +
            '\n' +
            'IF @Share > 10\n' +
            'BEGIN\n' +
            '    PRINT CONCAT(N\'Тревога: просрочено кредитов, % — \', @Share);\n' +
            '    SELECT LoanID, ClientID, Amount, DaysOverdue\n' +
            '    FROM Loans\n' +
            '    WHERE Status = N\'Просрочен\'\n' +
            '    ORDER BY DaysOverdue DESC;\n' +
            'END\n' +
            'ELSE\n' +
            '    PRINT CONCAT(N\'В норме. Просрочено, % — \', @Share);',
          after: '<p>Доля чуть больше десяти процентов, поэтому скрипт и написал сообщение, и вывел список. Поставьте порог <code>15</code>: список исчезнет, останется одна строка на вкладке «Сообщения».</p>'
        },
        {
          t: 'text', title: 'WHILE: повторять, пока верно',
          html: '<p><code>WHILE</code> проверяет условие, выполняет команду под собой и возвращается к проверке. Когда условие перестаёт быть верным, скрипт идёт дальше.</p>' +
            '<pre class="sql">DECLARE @i int = 1;\nWHILE @i <= 3\nBEGIN\n    PRINT @i;\n    SET @i += 1;      -- то же, что SET @i = @i + 1\nEND</pre>' +
            '<p>Проверка идёт <b>перед</b> каждым кругом. Поэтому после цикла в <code>@i</code> лежит 4: на этом числе условие и перестало быть верным.</p>' +
            '<ul><li><code>BREAK</code> — выйти из цикла сразу;</li>' +
            '<li><code>CONTINUE</code> — бросить этот круг и перейти к следующей проверке.</li></ul>' +
            '<div class="warn"><b>Вечный цикл</b>Внутри цикла должно меняться то, что стоит в условии. Забудете <code>SET @i += 1</code> — цикл не кончится никогда. В SSMS его останавливают красной кнопкой, а учебный движок сам прервёт такой скрипт через несколько секунд.</div>'
        },
        {
          t: 'example', title: 'За сколько месяцев накопится сумма',
          html: '<p>На вкладе 100 000 сомов, каждый месяц добавляется 1%. Через сколько месяцев там будет 120 000? Заранее число кругов неизвестно — как раз случай для <code>WHILE</code>.</p>',
          sql: 'DECLARE @Sum decimal(18, 2) = 100000,\n' +
            '        @Month int = 0;\n' +
            '\n' +
            'WHILE @Sum < 120000\n' +
            'BEGIN\n' +
            '    SET @Sum = @Sum * 1.01;\n' +
            '    SET @Month += 1;\n' +
            '    PRINT CONCAT(N\'Месяц \', @Month, N\': \', @Sum);\n' +
            'END\n' +
            '\n' +
            'SELECT @Month AS Months, @Sum AS Total;',
          after: '<p>На вкладке «Сообщения» виден каждый круг. Попробуйте изменить цель на 200 000 или поставить внутрь цикла <code>IF @Month = 12 BREAK;</code> — он остановится через год.</p>'
        },
        {
          t: 'example', title: 'GO: граница пакета',
          expectError: true,
          html: '<p>Слово <code>GO</code> вы уже видели. Это не команда T-SQL, а метка для программы (SSMS, sqlcmd): «отправь серверу всё, что выше, одной посылкой». Такая посылка называется <b>пакет</b> (batch). Переменная живёт только до конца своего пакета.</p>',
          sql: 'DECLARE @City nvarchar(50) = N\'Ош\';\n' +
            'SELECT COUNT(*) AS Cnt FROM Clients WHERE City = @City;\n' +
            'GO\n' +
            'SELECT COUNT(*) AS Cnt FROM Clients WHERE City = @City;',
          after: '<p>Первый пакет выполнился, а во втором переменной уже нет: ошибка 137. Уберите <code>GO</code> — заработает.</p>' +
            '<p>Зачем тогда <code>GO</code>? Некоторые команды обязаны быть первыми в пакете: <code>CREATE VIEW</code>, <code>CREATE PROCEDURE</code>, <code>CREATE FUNCTION</code>, <code>CREATE TRIGGER</code>. А <code>GO 5</code> выполнит пакет пять раз. Точку с запятой после <code>GO</code> не ставят.</p>'
        },
        {
          t: 'quiz', id: 'm21l1q1',
          q: '<p>Что появится в сообщениях?</p>' +
            '<pre class="sql">DECLARE @Cnt int = 5;\nIF @Cnt > 10\n    PRINT N\'Много\';\n    PRINT N\'Проверьте список\';</pre>',
          options: ['Ничего', 'Только «Проверьте список»', 'Обе строки', 'Ошибка: нет ELSE'],
          answer: 1,
          explain: 'IF управляет одной командой. Второй PRINT к нему не относится, поэтому выполняется всегда. Чтобы условие действовало на обе строки, нужны BEGIN … END.'
        },
        {
          t: 'quiz', id: 'm21l1q2',
          q: '<p>Какое число вернёт скрипт?</p>' +
            '<pre class="sql">DECLARE @i int = 10;\nWHILE @i > 0\n    SET @i -= 3;\nSELECT @i;</pre>',
          options: ['0', '1', '-2', 'Цикл не закончится'],
          answer: 2,
          explain: 'Значения по кругам: 10, 7, 4, 1, −2. При 1 условие ещё верно, поэтому круг выполняется ещё раз. На −2 проверка даёт «нет».'
        }
      ],
      training: [
        {
          t: 'task', id: 'm21l1t1', title: 'Порог в переменной',
          text: '<p>Отдел рисков каждую неделю называет новый порог суммы. Объявите переменную <code>@MinAmount</code> типа <code>decimal(18, 2)</code> со значением 1 000 000 и выведите <code>LoanID</code>, <code>ClientID</code>, <code>Amount</code> кредитов в статусе «Активен» с суммой <b>не меньше</b> порога. В самом запросе числа быть не должно — только переменная.</p>',
          solution: 'DECLARE @MinAmount decimal(18, 2) = 1000000;\n' +
            '\n' +
            'SELECT LoanID, ClientID, Amount\n' +
            'FROM Loans\n' +
            'WHERE Status = N\'Активен\' AND Amount >= @MinAmount;',
          check: {
            require: [
              ['DECLARE\\s+@MinAmount\\b', 'Объявите переменную @MinAmount через DECLARE.'],
              ['SELECT[\\s\\S]*@MinAmount', 'Подставьте @MinAmount в условие запроса.']
            ]
          },
          hint: 'DECLARE @имя тип = значение; — а дальше имя переменной вместо числа.',
          wrong: [
            'DECLARE @MinAmount decimal(18, 2) = 1000000; SELECT LoanID, ClientID, Amount FROM Loans WHERE Status = N\'Активен\' AND Amount > @MinAmount;',
            'SELECT LoanID, ClientID, Amount FROM Loans WHERE Status = N\'Активен\' AND Amount >= 1000000;'
          ],
          alsoOk: [
            'DECLARE @MinAmount decimal(18, 2); SET @MinAmount = 1000000; SELECT LoanID, ClientID, Amount FROM Loans WHERE Amount >= @MinAmount AND Status = N\'Активен\';'
          ]
        },
        {
          t: 'task', id: 'm21l1t2', title: 'Сначала среднее, потом отбор',
          text: '<p>Положите в переменную <code>@Avg</code> средний оклад по таблице <code>Employees</code>, а потом выведите <code>FullName</code> и <code>Salary</code> сотрудников, чей оклад больше среднего <b>в два раза и более</b>. Тип переменной — <code>decimal(18, 2)</code>.</p>',
          solution: 'DECLARE @Avg decimal(18, 2);\n' +
            'SET @Avg = (SELECT AVG(Salary) FROM Employees);\n' +
            '\n' +
            'SELECT FullName, Salary\n' +
            'FROM Employees\n' +
            'WHERE Salary >= 2 * @Avg;',
          check: { require: [['DECLARE\\s+@Avg\\b', 'Объявите переменную @Avg.'], ['WHERE[\\s\\S]*@Avg', 'Используйте @Avg в условии WHERE.']] },
          hint: 'Сначала SET @Avg = (подзапрос), затем обычный SELECT с этой переменной.',
          wrong: ['DECLARE @Avg decimal(18, 2) = (SELECT AVG(Salary) FROM Employees); SELECT FullName, Salary FROM Employees WHERE Salary >= @Avg;'],
          alsoOk: ['DECLARE @Avg decimal(18, 2); SELECT @Avg = AVG(Salary) FROM Employees; SELECT FullName, Salary FROM Employees WHERE Salary / @Avg >= 2;']
        },
        {
          t: 'task', id: 'm21l1t3', title: 'Разбор загрузки', write: true,
          setup: 'CREATE TABLE DutyLog (Note nvarchar(100) NOT NULL);',
          text: '<p>Дежурный проверяет таблицу загрузки <code>ImportRaw</code>. Напишите скрипт:</p>' +
            '<ul><li>если в <code>ImportRaw</code> <b>больше 20</b> строк — добавить в таблицу <code>DutyLog</code> (столбец <code>Note</code>) строку «Проверить загрузку» <b>и</b> удалить все строки <code>ImportRaw</code>;</li>' +
            '<li>иначе — добавить в <code>DutyLog</code> строку «Загрузка в норме», а <code>ImportRaw</code> не трогать.</li></ul>',
          solution: 'DECLARE @Cnt int = (SELECT COUNT(*) FROM ImportRaw);\n' +
            '\n' +
            'IF @Cnt > 20\n' +
            'BEGIN\n' +
            '    INSERT INTO DutyLog (Note) VALUES (N\'Проверить загрузку\');\n' +
            '    DELETE FROM ImportRaw;\n' +
            'END\n' +
            'ELSE\n' +
            '    INSERT INTO DutyLog (Note) VALUES (N\'Загрузка в норме\');',
          probe: ['SELECT Note FROM DutyLog', { sql: 'SELECT RowID FROM ImportRaw', msg: 'Строк в ImportRaw меньше двадцати, поэтому удалять их нельзя' }],
          hint: 'В первой ветке две команды — им нужны BEGIN … END.',
          explain: 'Если забыть BEGIN … END, под условием останется только первая команда, а DELETE выполнится всегда.',
          wrong: [
            'IF (SELECT COUNT(*) FROM ImportRaw) > 20 INSERT INTO DutyLog (Note) VALUES (N\'Проверить загрузку\'); DELETE FROM ImportRaw; IF (SELECT COUNT(*) FROM ImportRaw) <= 20 INSERT INTO DutyLog (Note) VALUES (N\'Загрузка в норме\');',
            'INSERT INTO DutyLog (Note) VALUES (N\'Проверить загрузку\'); INSERT INTO DutyLog (Note) VALUES (N\'Загрузка в норме\');'
          ],
          alsoOk: [
            'IF (SELECT COUNT(*) FROM ImportRaw) <= 20 INSERT INTO DutyLog (Note) VALUES (N\'Загрузка в норме\'); ELSE BEGIN DELETE FROM ImportRaw; INSERT INTO DutyLog (Note) VALUES (N\'Проверить загрузку\'); END'
          ]
        },
        {
          t: 'task', id: 'm21l1t4', title: 'График на год вперёд', write: true,
          setup: 'CREATE TABLE PayPlan (\n' +
            '    N int NOT NULL PRIMARY KEY,\n' +
            '    PayDate date NOT NULL,\n' +
            '    Amount decimal(18, 2) NOT NULL\n' +
            ');',
          text: '<p>Клиент платит по рассрочке 4 500 сомов в месяц в течение года. Заполните таблицу <code>PayPlan</code>: 12 строк, <code>N</code> — номер платежа от 1 до 12, <code>PayDate</code> — дата (первый платёж 15 ноября 2026 года, дальше каждое 15-е число), <code>Amount</code> — 4500.</p>',
          solution: 'DECLARE @i int = 1;\n' +
            '\n' +
            'WHILE @i <= 12\n' +
            'BEGIN\n' +
            '    INSERT INTO PayPlan (N, PayDate, Amount)\n' +
            '    VALUES (@i, DATEADD(month, @i - 1, \'20261115\'), 4500);\n' +
            '    SET @i += 1;\n' +
            'END',
          probe: 'SELECT N, PayDate, Amount FROM PayPlan',
          hint: 'Дата платежа — это 15.11.2026 плюс (номер − 1) месяцев: DATEADD(month, …).',
          wrong: [
            'DECLARE @i int = 1; WHILE @i < 12 BEGIN INSERT INTO PayPlan (N, PayDate, Amount) VALUES (@i, DATEADD(month, @i - 1, \'20261115\'), 4500); SET @i += 1; END',
            'DECLARE @i int = 1; WHILE @i <= 12 BEGIN INSERT INTO PayPlan (N, PayDate, Amount) VALUES (@i, DATEADD(month, @i, \'20261115\'), 4500); SET @i += 1; END'
          ],
          alsoOk: [
            'INSERT INTO PayPlan (N, PayDate, Amount) SELECT value, DATEADD(month, value - 1, \'20261115\'), 4500 FROM GENERATE_SERIES(1, 12);',
            'DECLARE @n int = 0, @d date = \'20261115\'; WHILE @n < 12 BEGIN SET @n += 1; INSERT INTO PayPlan VALUES (@n, @d, 4500); SET @d = DATEADD(month, 1, @d); END'
          ]
        },
        {
          t: 'quiz', id: 'm21l1t5',
          q: '<p>Коллега запустил скрипт, и он «завис». Почему?</p>' +
            '<pre class="sql">DECLARE @i int = 1;\nWHILE @i <= 3\n    PRINT @i;\n    SET @i += 1;</pre>',
          options: [
            'В PRINT нельзя выводить число',
            'В цикл попала только команда PRINT, и @i внутри него не меняется',
            'Условие нужно писать в скобках',
            'Таблица заблокирована другим пользователем'
          ],
          answer: 1,
          explain: 'Без BEGIN … END в цикл попадает одна команда. SET стоит с отступом, но выполнится только после цикла, а он не кончится.'
        }
      ]
    },
    {
      id: 'm21l2', title: 'Ошибки: TRY, CATCH и THROW', minutes: 18,
      steps: [
        {
          t: 'text', title: 'Что будет, когда скрипт сломается',
          html: '<p>Ночью скрипт переводит деньги между счетами. С первого счёта списал, а на втором шаге — ошибка. Утром у клиента не хватает 5 000 сомов, и никто не знает почему.</p>' +
            '<p>Сам по себе SQL Server ведёт себя при ошибке по-разному. Чаще всего прерывается только одна команда, а скрипт идёт дальше, будто ничего не случилось. Другие ошибки — например, неудачное превращение текста в число — обрывают весь пакет. Полагаться на это нельзя. Ошибку ловят сами:</p>' +
            '<pre class="sql">BEGIN TRY\n    -- план А: что хотим сделать\nEND TRY\nBEGIN CATCH\n    -- план Б: что делать, если не вышло\nEND CATCH;</pre>' +
            '<ul><li>Ошибок нет — блок <code>CATCH</code> пропускается.</li>' +
            '<li>Случилась ошибка — остаток <code>TRY</code> пропускается, и скрипт сразу переходит в <code>CATCH</code>.</li>' +
            '<li>Пойманная ошибка на экран <b>не выводится</b>. Пустой <code>CATCH</code> — это ошибка, о которой никто не узнает.</li></ul>' +
            '<p>Между <code>END TRY</code> и <code>BEGIN CATCH</code> нельзя поставить ни команду, ни <code>GO</code>.</p>'
        },
        {
          t: 'example', title: 'Поймать и прочитать ошибку', write: true,
          sql: 'BEGIN TRY\n' +
            '    INSERT INTO Branches (BranchID, BranchName, City, Address, OpenDate)\n' +
            '    VALUES (1, N\'Кантский филиал\', N\'Кант\', N\'ул. Мира, 1\', \'20261101\');\n' +
            '    PRINT N\'Филиал добавлен\';\n' +
            'END TRY\n' +
            'BEGIN CATCH\n' +
            '    SELECT ERROR_NUMBER()  AS ErrNumber,\n' +
            '           ERROR_LINE()    AS ErrLine,\n' +
            '           ERROR_MESSAGE() AS ErrText;\n' +
            'END CATCH;\n' +
            '\n' +
            'PRINT N\'Скрипт дошёл до конца\';',
          after: '<p>Филиал с номером 1 уже есть. Строка «Филиал добавлен» не напечаталась: до неё дело не дошло. Зато последняя команда выполнилась — скрипт не упал. Замените номер на <code>9</code>, и <code>CATCH</code> не понадобится.</p>'
        },
        {
          t: 'text', title: 'Что можно узнать и что не поймать',
          html: '<table><tr><th>Функция</th><th>Что вернёт</th></tr>' +
            '<tr><td><code>ERROR_NUMBER()</code></td><td>номер: 2627 — повтор ключа, 547 — нарушена связь или правило</td></tr>' +
            '<tr><td><code>ERROR_MESSAGE()</code></td><td>полный текст с именами таблиц и значениями</td></tr>' +
            '<tr><td><code>ERROR_LINE()</code></td><td>номер строки, где это случилось</td></tr>' +
            '<tr><td><code>ERROR_PROCEDURE()</code></td><td>имя процедуры или триггера, если ошибка внутри них</td></tr>' +
            '<tr><td><code>ERROR_SEVERITY()</code></td><td>серьёзность. 11–16 — ошибку можно исправить самому, от 17 — дело к администратору</td></tr></table>' +
            '<p>Работают они только внутри <code>CATCH</code>. Снаружи все вернут <code>NULL</code>.</p>' +
            '<div class="warn"><b>CATCH не сработает</b><ul><li>если в скрипте опечатка в синтаксисе: сервер не начнёт выполнять пакет вообще;</li>' +
            '<li>если таблицы или столбца нет, а запрос стоит в этом же блоке <code>TRY</code>. Тот же запрос внутри процедуры или динамического SQL — уже поймается;</li>' +
            '<li>если это не ошибка, а сообщение (серьёзность 10 и меньше).</li></ul></div>'
        },
        {
          t: 'example', title: 'Своя ошибка: THROW',
          expectError: true,
          html: '<p>Базе всё равно, что сумма перевода отрицательная: число как число. Правило знаете вы — вам и останавливать скрипт. Команда <code>THROW</code> ждёт номер (от 50000), текст и состояние — число от 0 до 255, обычно 1.</p>',
          sql: 'DECLARE @Amount decimal(18, 2) = -500;\n' +
            '\n' +
            'IF @Amount <= 0\n' +
            '    THROW 50001, N\'Сумма перевода должна быть больше нуля\', 1;\n' +
            '\n' +
            'PRINT N\'Переводим деньги\';',
          after: '<p><code>THROW</code> прервал пакет, до <code>PRINT</code> дело не дошло. Поставьте <code>500</code> — сообщение появится.</p>' +
            '<p>Внутри <code>CATCH</code> можно написать просто <code>THROW;</code> — без параметров. Он отправит дальше ту же самую ошибку: вы записали её в журнал, а программа всё равно узнает, что операция не прошла.</p>'
        },
        {
          t: 'text', title: 'THROW или RAISERROR',
          html: '<p>В старом коде вместо <code>THROW</code> встретится <code>RAISERROR(N\'Текст\', 16, 1)</code>. Microsoft советует в новом коде брать <code>THROW</code>. Разница важна, когда читаете чужие скрипты:</p>' +
            '<table><tr><th></th><th>THROW</th><th>RAISERROR</th></tr>' +
            '<tr><td>Номер ошибки</td><td>ваш, от 50000</td><td>50000, если передан текст</td></tr>' +
            '<tr><td>Скрипт после неё</td><td>останавливается</td><td>идёт дальше (если нет <code>TRY</code>)</td></tr>' +
            '<tr><td>Серьёзность</td><td>всегда 16</td><td>указываете сами</td></tr>' +
            '<tr><td>Подстановка <code>%d</code>, <code>%s</code></td><td>нет, текст собирают заранее</td><td>есть</td></tr></table>' +
            '<div class="warn"><b>Точка с запятой перед THROW</b>Команда перед <code>THROW</code> обязана заканчиваться точкой с запятой: <code>ROLLBACK; THROW;</code>. Без неё сервер не поймёт, что началась новая команда.</div>' +
            '<div class="tip"><b>RAISERROR ещё полезен</b>С серьёзностью 0 это не ошибка, а сообщение. <code>RAISERROR(N\'Готово строк: %d\', 0, 1, @n) WITH NOWAIT;</code> показывает ход долгого скрипта сразу, а <code>PRINT</code> копит строки и выводит их с опозданием.</div>'
        },
        {
          t: 'example', title: 'Отменить всё, если второй шаг не удался', write: true,
          html: '<p>Вспомним перевод из начала урока. Обе команды помещаем в транзакцию, а в <code>CATCH</code> её отменяем. Счёта 99999 в базе нет, поэтому второй шаг упадёт.</p>',
          sql: 'BEGIN TRY\n' +
            '    BEGIN TRANSACTION;\n' +
            '\n' +
            '    UPDATE Accounts SET Balance -= 5000 WHERE AccountID = 1001;\n' +
            '\n' +
            '    INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status)\n' +
            '    VALUES (900001, 99999, \'20261101\', 5000, N\'Перевод входящий\', N\'Касса\', N\'Проведена\');\n' +
            '\n' +
            '    COMMIT;\n' +
            'END TRY\n' +
            'BEGIN CATCH\n' +
            '    IF XACT_STATE() <> 0 ROLLBACK;\n' +
            '    PRINT CONCAT(N\'Перевод отменён. \', ERROR_MESSAGE());\n' +
            'END CATCH;\n' +
            '\n' +
            'SELECT AccountID, Balance FROM Accounts WHERE AccountID = 1001;',
          after: '<p>Остаток прежний, 365 424,13: списание отменилось вместе с неудачной вставкой.</p>' +
            '<p><code>XACT_STATE()</code> отвечает, что с транзакцией: <b>0</b> — её нет, <b>1</b> — открыта, <b>−1</b> — открыта, но испорчена, и её можно только откатить. Откатывать несуществующую транзакцию — тоже ошибка, поэтому сначала проверка. Подробно о транзакциях — в модуле 24.</p>' +
            '<p>Удалите строку с <code>ROLLBACK</code> и посмотрите на сообщения: транзакция останется открытой. На рабочем сервере она держала бы блокировки, и коллеги ждали бы вас.</p>'
        },
        {
          t: 'order', id: 'm21l2q1',
          q: '<p>Скрипт поймал ошибку посреди транзакции. Расставьте команды внутри <code>CATCH</code>.</p>',
          items: ['Откатить транзакцию: IF XACT_STATE() <> 0 ROLLBACK;', 'Записать ошибку в журнал: INSERT INTO ErrorLog …', 'Передать ошибку дальше: THROW;'],
          explain: 'Запись в журнал — тоже изменение данных. Сделаете её до ROLLBACK — откат сотрёт и её. THROW всегда последний: после него ничего не выполняется.'
        },
        {
          t: 'quiz', id: 'm21l2q2',
          q: '<p>Какие из этих ошибок поймает <code>CATCH</code>, если они случились прямо в блоке <code>TRY</code>? Отметьте все.</p>',
          options: ['Деление на ноль', 'Запрос к таблице, которой нет', 'Повтор первичного ключа', 'THROW 50001'],
          answer: [0, 2, 3],
          explain: 'Имя таблицы сервер проверяет, когда готовит запрос, и такая ошибка проходит мимо CATCH того же уровня. Остальные случаются во время выполнения.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm21l2t1', title: 'Номер и текст ошибки',
          text: '<p>В блоке <code>TRY</code> выполните <code>SELECT 100 / 0;</code>, а в блоке <code>CATCH</code> выведите одной строкой номер ошибки (столбец <code>ErrNum</code>) и её текст (<code>ErrText</code>).</p>',
          solution: 'BEGIN TRY\n' +
            '    SELECT 100 / 0;\n' +
            'END TRY\n' +
            'BEGIN CATCH\n' +
            '    SELECT ERROR_NUMBER() AS ErrNum, ERROR_MESSAGE() AS ErrText;\n' +
            'END CATCH;',
          check: { names: true, require: [['BEGIN\\s+CATCH', 'Поймайте ошибку блоком BEGIN CATCH … END CATCH.']] },
          hint: 'ERROR_NUMBER() и ERROR_MESSAGE() работают только внутри CATCH.',
          wrong: ['BEGIN TRY SELECT 100 / 0; END TRY BEGIN CATCH PRINT ERROR_MESSAGE(); END CATCH; SELECT ERROR_NUMBER() AS ErrNum, ERROR_MESSAGE() AS ErrText;'],
          alsoOk: [
            'DECLARE @n int, @t nvarchar(4000); BEGIN TRY SELECT 100 / 0; END TRY BEGIN CATCH SET @n = ERROR_NUMBER(); SET @t = ERROR_MESSAGE(); END CATCH; SELECT @n AS ErrNum, @t AS ErrText;'
          ]
        },
        {
          t: 'task', id: 'm21l2t2', title: 'Журнал ошибок', write: true,
          setup: 'CREATE TABLE ErrorLog (\n    ErrNum int NOT NULL,\n    ErrText nvarchar(4000) NOT NULL\n);',
          text: '<p>Попробуйте удалить клиента с <code>ClientID = 1</code>. У него есть счета, и база удалить его не даст. Скрипт не должен закончиться ошибкой: поймайте её и запишите номер и текст в таблицу <code>ErrorLog</code> (столбцы <code>ErrNum</code> и <code>ErrText</code>).</p>',
          solution: 'BEGIN TRY\n' +
            '    DELETE FROM Clients WHERE ClientID = 1;\n' +
            'END TRY\n' +
            'BEGIN CATCH\n' +
            '    INSERT INTO ErrorLog (ErrNum, ErrText)\n' +
            '    VALUES (ERROR_NUMBER(), ERROR_MESSAGE());\n' +
            'END CATCH;',
          probe: ['SELECT ErrNum, ErrText FROM ErrorLog', 'SELECT ClientID FROM Clients WHERE ClientID <= 3'],
          wrong: [
            'DELETE FROM Clients WHERE ClientID = 1; INSERT INTO ErrorLog (ErrNum, ErrText) VALUES (@@ERROR, ERROR_MESSAGE());',
            'BEGIN TRY DELETE FROM Clients WHERE ClientID = 1; END TRY BEGIN CATCH SELECT ERROR_NUMBER(), ERROR_MESSAGE(); END CATCH;'
          ],
          alsoOk: [
            'BEGIN TRY DELETE FROM Clients WHERE ClientID = 1; END TRY BEGIN CATCH DECLARE @n int = ERROR_NUMBER(), @m nvarchar(4000) = ERROR_MESSAGE(); INSERT INTO ErrorLog SELECT @n, @m; END CATCH;'
          ]
        },
        {
          t: 'task', id: 'm21l2t3', title: 'Денег не хватает', write: true,
          text: '<p>Напишите скрипт снятия денег. Объявите <code>@AccountID int = 1001</code> и <code>@Sum decimal(18, 2) = 1000000</code>. Если на счёте <b>меньше</b> денег, чем <code>@Sum</code>, остановите скрипт своей ошибкой с номером <b>50010</b> и текстом «Недостаточно средств». Иначе уменьшите <code>Balance</code> счёта на <code>@Sum</code>.</p>' +
            '<p>На счёте 1001 миллиона нет, поэтому правильный скрипт закончится ошибкой 50010, а остаток не изменится.</p>',
          solution: 'DECLARE @AccountID int = 1001,\n' +
            '        @Sum decimal(18, 2) = 1000000;\n' +
            '\n' +
            'IF (SELECT Balance FROM Accounts WHERE AccountID = @AccountID) < @Sum\n' +
            '    THROW 50010, N\'Недостаточно средств\', 1;\n' +
            '\n' +
            'UPDATE Accounts\n' +
            'SET Balance -= @Sum\n' +
            'WHERE AccountID = @AccountID;',
          check: { error: true, require: [['UPDATE\\s+Accounts', 'Допишите вторую половину: UPDATE, который списывает деньги, когда их хватает.']] },
          probe: { sql: 'SELECT Balance FROM Accounts WHERE AccountID = 1001', msg: 'Деньги списались, хотя их не хватало: проверка должна стоять до UPDATE' },
          hint: 'Проверка — раньше изменения. THROW номер, текст, 1;',
          explain: 'THROW останавливает пакет, поэтому UPDATE после него не выполняется. RAISERROR так не умеет: сообщение появится, а деньги всё равно спишутся.',
          wrong: [
            'DECLARE @AccountID int = 1001, @Sum decimal(18, 2) = 1000000; IF (SELECT Balance FROM Accounts WHERE AccountID = @AccountID) < @Sum RAISERROR(N\'Недостаточно средств\', 16, 1); UPDATE Accounts SET Balance -= @Sum WHERE AccountID = @AccountID;',
            'DECLARE @AccountID int = 1001, @Sum decimal(18, 2) = 1000000; UPDATE Accounts SET Balance -= @Sum WHERE AccountID = @AccountID; IF (SELECT Balance FROM Accounts WHERE AccountID = @AccountID) < 0 THROW 50010, N\'Недостаточно средств\', 1;'
          ],
          alsoOk: [
            'DECLARE @AccountID int = 1001, @Sum decimal(18, 2) = 1000000; IF EXISTS (SELECT 1 FROM Accounts WHERE AccountID = @AccountID AND Balance >= @Sum) UPDATE Accounts SET Balance -= @Sum WHERE AccountID = @AccountID; ELSE THROW 50010, N\'Недостаточно средств\', 1;'
          ]
        },
        {
          t: 'task', id: 'm21l2t4', title: 'Почините перевод', write: true,
          setup: 'CREATE TABLE ErrorLog (\n    ErrNum int NOT NULL,\n    ErrText nvarchar(4000) NOT NULL\n);',
          text: '<p>Скрипт снимает 5 000 со счёта 1001 и записывает операцию. Номер операции 500001 уже занят, поэтому второй шаг падает — а деньги остаются списанными. Исправьте скрипт:</p>' +
            '<ul><li>если что-то не удалось, не должно остаться <b>ни одного</b> изменения счетов и операций;</li>' +
            '<li>номер и текст ошибки должны попасть в <code>ErrorLog</code>;</li>' +
            '<li>сам скрипт должен завершиться без ошибки.</li></ul>',
          starter: 'BEGIN TRY\n' +
            '    UPDATE Accounts SET Balance -= 5000 WHERE AccountID = 1001;\n' +
            '\n' +
            '    INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status)\n' +
            '    VALUES (500001, 1001, \'20261101\', 5000, N\'Перевод исходящий\', N\'Касса\', N\'Проведена\');\n' +
            'END TRY\n' +
            'BEGIN CATCH\n' +
            '    INSERT INTO ErrorLog (ErrNum, ErrText)\n' +
            '    VALUES (ERROR_NUMBER(), ERROR_MESSAGE());\n' +
            'END CATCH;',
          solution: 'BEGIN TRY\n' +
            '    BEGIN TRANSACTION;\n' +
            '\n' +
            '    UPDATE Accounts SET Balance -= 5000 WHERE AccountID = 1001;\n' +
            '\n' +
            '    INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status)\n' +
            '    VALUES (500001, 1001, \'20261101\', 5000, N\'Перевод исходящий\', N\'Касса\', N\'Проведена\');\n' +
            '\n' +
            '    COMMIT;\n' +
            'END TRY\n' +
            'BEGIN CATCH\n' +
            '    IF XACT_STATE() <> 0 ROLLBACK;\n' +
            '\n' +
            '    INSERT INTO ErrorLog (ErrNum, ErrText)\n' +
            '    VALUES (ERROR_NUMBER(), ERROR_MESSAGE());\n' +
            'END CATCH;',
          probe: [
            { sql: 'SELECT Balance FROM Accounts WHERE AccountID = 1001', msg: 'Списание должно отмениться вместе с неудачной вставкой' },
            { sql: 'SELECT ErrNum, ErrText FROM ErrorLog', msg: 'В журнале должна остаться одна строка об ошибке' }
          ],
          hint: 'BEGIN TRANSACTION в начале TRY, COMMIT в конце, ROLLBACK — в CATCH. Подумайте, до или после ROLLBACK писать в журнал.',
          explain: 'Откат отменяет всё, что сделано после BEGIN TRANSACTION, в том числе запись в журнал. Поэтому сначала ROLLBACK, потом INSERT в ErrorLog. Функции ERROR_… помнят ошибку до конца CATCH.',
          wrong: [
            'BEGIN TRY UPDATE Accounts SET Balance -= 5000 WHERE AccountID = 1001; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status) VALUES (500001, 1001, \'20261101\', 5000, N\'Перевод исходящий\', N\'Касса\', N\'Проведена\'); END TRY BEGIN CATCH INSERT INTO ErrorLog (ErrNum, ErrText) VALUES (ERROR_NUMBER(), ERROR_MESSAGE()); END CATCH;',
            'BEGIN TRY BEGIN TRANSACTION; UPDATE Accounts SET Balance -= 5000 WHERE AccountID = 1001; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status) VALUES (500001, 1001, \'20261101\', 5000, N\'Перевод исходящий\', N\'Касса\', N\'Проведена\'); COMMIT; END TRY BEGIN CATCH INSERT INTO ErrorLog (ErrNum, ErrText) VALUES (ERROR_NUMBER(), ERROR_MESSAGE()); ROLLBACK; END CATCH;'
          ],
          alsoOk: [
            'SET XACT_ABORT ON; BEGIN TRANSACTION; BEGIN TRY UPDATE Accounts SET Balance -= 5000 WHERE AccountID = 1001; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status) VALUES (500001, 1001, \'20261101\', 5000, N\'Перевод исходящий\', N\'Касса\', N\'Проведена\'); COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; INSERT INTO ErrorLog (ErrNum, ErrText) VALUES (ERROR_NUMBER(), ERROR_MESSAGE()); END CATCH;'
          ]
        },
        {
          t: 'quiz', id: 'm21l2t5',
          q: '<p>Что увидит пользователь, который запустил этот скрипт?</p>' +
            '<pre class="sql">BEGIN TRY\n    UPDATE Accounts SET Balance = Balance / 0;\nEND TRY\nBEGIN CATCH\nEND CATCH;</pre>',
          options: [
            'Красный текст ошибки 8134',
            'Ничего: скрипт выглядит успешным, хотя остатки не изменились',
            'Сообщение «транзакция откатывается»',
            'Остатки обнулятся'
          ],
          answer: 1,
          explain: 'Пустой CATCH проглатывает ошибку. Человек уверен, что всё сделано. Минимум, который должен быть в CATCH, — THROW;'
        }
      ]
    },
    {
      id: 'm21l3', title: 'Курсоры и чем их заменить', minutes: 17,
      steps: [
        {
          t: 'text', title: 'Закладка в результате запроса',
          html: '<p>Кто писал макросы в Excel, привык думать циклом: взял первую строку, что-то сделал, перешёл к следующей. В SQL Server для этого есть <b>курсор</b> (cursor) — закладка в результате запроса. Она стоит на одной строке и по команде сдвигается на следующую.</p>' +
            '<pre class="sql">DECLARE b CURSOR LOCAL FAST_FORWARD FOR      -- 1. какие строки обходить\n    SELECT BranchID, BranchName FROM Branches ORDER BY BranchID;\nOPEN b;                                      -- 2. выполнить запрос\nFETCH NEXT FROM b INTO @ID, @Name;           -- 3. взять первую строку\nWHILE @@FETCH_STATUS = 0                     -- 4. пока строка нашлась\nBEGIN\n    …                                        --    работа со строкой\n    FETCH NEXT FROM b INTO @ID, @Name;       --    взять следующую\nEND\nCLOSE b;                                     -- 5. закрыть и освободить\nDEALLOCATE b;</pre>' +
            '<ul><li><code>FETCH … INTO</code> раскладывает столбцы строки по переменным. Их должно быть столько же, сколько столбцов в запросе.</li>' +
            '<li><code>@@FETCH_STATUS</code> — чем закончилось последнее чтение: 0 — строка есть, −1 — строки кончились.</li>' +
            '<li><code>LOCAL</code> — курсор виден только в этом скрипте. <code>FAST_FORWARD</code> — ходить только вперёд и только читать; так быстрее всего.</li></ul>'
        },
        {
          t: 'example', title: 'Обойти филиалы по одному',
          sql: 'DECLARE @ID int, @Name nvarchar(100), @Cnt int;\n' +
            '\n' +
            'DECLARE b CURSOR LOCAL FAST_FORWARD FOR\n' +
            '    SELECT BranchID, BranchName FROM Branches ORDER BY BranchID;\n' +
            'OPEN b;\n' +
            'FETCH NEXT FROM b INTO @ID, @Name;\n' +
            '\n' +
            'WHILE @@FETCH_STATUS = 0\n' +
            'BEGIN\n' +
            '    SET @Cnt = (SELECT COUNT(*) FROM Clients WHERE BranchID = @ID);\n' +
            '    PRINT CONCAT(@Name, N\': клиентов \', @Cnt);\n' +
            '\n' +
            '    FETCH NEXT FROM b INTO @ID, @Name;\n' +
            'END\n' +
            '\n' +
            'CLOSE b;\n' +
            'DEALLOCATE b;',
          after: '<p>Восемь филиалов — восемь кругов, и на каждом отдельный запрос к <code>Clients</code>. Уберите второй <code>FETCH</code>: закладка перестанет двигаться, и цикл станет вечным. Это самая частая ошибка с курсорами.</p>'
        },
        {
          t: 'text', title: 'Почему курсор — запасной вариант',
          html: '<p>Представьте, что со склада нужно привезти тысячу коробок. Можно пригнать грузовик, а можно тысячу раз сходить пешком. SQL Server — это грузовик: одна команда обрабатывает сразу все строки. Курсор заставляет его ходить за каждой коробкой отдельно, и на больших таблицах минуты превращаются в часы.</p>' +
            '<table><tr><th>Что хочется сделать в цикле</th><th>Одной командой</th></tr>' +
            '<tr><td>изменить строки по разным правилам</td><td><code>UPDATE … SET x = CASE …</code></td></tr>' +
            '<tr><td>взять значение из другой таблицы</td><td><code>UPDATE … FROM … JOIN</code></td></tr>' +
            '<tr><td>посчитать что-то по каждому клиенту</td><td><code>GROUP BY</code></td></tr>' +
            '<tr><td>склеить значения в строку</td><td><code>STRING_AGG</code></td></tr>' +
            '<tr><td>разнести по таблицам хорошие и плохие строки</td><td>два <code>INSERT … SELECT</code> с разными условиями</td></tr></table>' +
            '<p>Когда цикл всё-таки нужен: для каждой строки надо <b>вызвать команду</b>. Сделать копию каждой базы, выполнить процедуру для каждого филиала, обработать каждую таблицу из списка. Таких строк обычно десятки, а не миллионы.</p>'
        },
        {
          t: 'example', title: 'Повышение окладов курсором', write: true,
          sql: 'DECLARE @ID int, @Salary decimal(18, 2), @Commands int = 0;\n' +
            '\n' +
            'DECLARE e CURSOR LOCAL FAST_FORWARD FOR\n' +
            '    SELECT EmployeeID, Salary FROM Employees;\n' +
            'OPEN e;\n' +
            'FETCH NEXT FROM e INTO @ID, @Salary;\n' +
            '\n' +
            'WHILE @@FETCH_STATUS = 0\n' +
            'BEGIN\n' +
            '    IF @Salary < 100000\n' +
            '        UPDATE Employees SET Salary = Salary * 1.10 WHERE EmployeeID = @ID;\n' +
            '    ELSE\n' +
            '        UPDATE Employees SET Salary = Salary * 1.05 WHERE EmployeeID = @ID;\n' +
            '\n' +
            '    SET @Commands += 1;\n' +
            '    FETCH NEXT FROM e INTO @ID, @Salary;\n' +
            'END\n' +
            '\n' +
            'CLOSE e;\n' +
            'DEALLOCATE e;\n' +
            '\n' +
            'SELECT @Commands AS UpdateCommands, SUM(Salary) AS Fund FROM Employees;',
          after: '<p>Сотрудников 31 — и команд <code>UPDATE</code> тоже 31. Запомните фонд оплаты: 4 649 450. Сейчас получим его же одной командой.</p>'
        },
        {
          t: 'example', title: 'То же самое одной командой', write: true,
          sql: 'UPDATE Employees\n' +
            'SET Salary = Salary * CASE WHEN Salary < 100000 THEN 1.10 ELSE 1.05 END;\n' +
            '\n' +
            'SELECT SUM(Salary) AS Fund FROM Employees;',
          after: '<p>Фонд тот же. <code>IF</code> из цикла превратился в <code>CASE</code>, а сам цикл исчез: <code>UPDATE</code> и так проходит по всем строкам. С этого вопроса и начинайте переделку любого курсора: «какое действие я делаю с каждой строкой?»</p>'
        },
        {
          t: 'example', title: 'Цикл без курсора',
          html: '<p>Если обойти строки по одной всё же нужно, закладкой может служить сам номер: берём самый маленький, потом следующий за ним.</p>',
          sql: 'DECLARE @ID int = (SELECT MIN(BranchID) FROM Branches);\n' +
            '\n' +
            'WHILE @ID IS NOT NULL\n' +
            'BEGIN\n' +
            '    PRINT CONCAT(N\'Обрабатываем филиал № \', @ID);\n' +
            '    SET @ID = (SELECT MIN(BranchID) FROM Branches WHERE BranchID > @ID);\n' +
            'END',
          after: '<p>Когда номера кончатся, <code>MIN</code> по пустому набору вернёт <code>NULL</code>, и цикл остановится. Здесь нечего открывать и закрывать. Условие одно: значения столбца не должны повторяться.</p>'
        },
        {
          t: 'order', id: 'm21l3q1',
          q: '<p>Расставьте шаги работы с курсором.</p>',
          items: ['DECLARE … CURSOR FOR SELECT …', 'OPEN', 'Первый FETCH NEXT', 'WHILE @@FETCH_STATUS = 0 … FETCH NEXT … END', 'CLOSE', 'DEALLOCATE'],
          explain: 'Первый FETCH стоит до цикла, второй — последней командой внутри него. CLOSE освобождает результат запроса, DEALLOCATE — сам курсор.'
        },
        {
          t: 'quiz', id: 'm21l3q2',
          q: '<p>Для какой задачи курсор оправдан?</p>',
          options: [
            'Увеличить ставку по всем просроченным кредитам',
            'Посчитать число счетов у каждого клиента',
            'Сделать резервную копию каждой из двадцати баз по списку',
            'Проставить клиентам город из справочника'
          ],
          answer: 2,
          explain: 'Команда BACKUP работает с одной базой, поэтому её придётся вызвать двадцать раз. Остальное делается одним UPDATE или GROUP BY.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm21l3t1', title: 'Карточки филиалов', write: true,
          setup: 'CREATE TABLE BranchNote (\n' +
            '    BranchID int NOT NULL PRIMARY KEY,\n' +
            '    Note nvarchar(200) NOT NULL\n' +
            ');',
          text: '<p>Напишите курсор по таблице <code>Branches</code>. Для каждого филиала добавьте в <code>BranchNote</code> строку: <code>BranchID</code> и <code>Note</code> вида «Ошский филиал: клиентов 35» — название, двоеточие, пробел, слово «клиентов», пробел и число клиентов этого филиала (<code>Clients.BranchID</code>).</p>' +
            '<p>Здесь можно и без курсора, но цель — разобраться, как он устроен.</p>',
          solution: 'DECLARE @ID int, @Name nvarchar(100), @Cnt int;\n' +
            '\n' +
            'DECLARE b CURSOR LOCAL FAST_FORWARD FOR\n' +
            '    SELECT BranchID, BranchName FROM Branches;\n' +
            'OPEN b;\n' +
            'FETCH NEXT FROM b INTO @ID, @Name;\n' +
            '\n' +
            'WHILE @@FETCH_STATUS = 0\n' +
            'BEGIN\n' +
            '    SET @Cnt = (SELECT COUNT(*) FROM Clients WHERE BranchID = @ID);\n' +
            '    INSERT INTO BranchNote (BranchID, Note)\n' +
            '    VALUES (@ID, CONCAT(@Name, N\': клиентов \', @Cnt));\n' +
            '\n' +
            '    FETCH NEXT FROM b INTO @ID, @Name;\n' +
            'END\n' +
            '\n' +
            'CLOSE b;\n' +
            'DEALLOCATE b;',
          probe: 'SELECT BranchID, Note FROM BranchNote',
          check: { require: [['\\bCURSOR\\b', 'Решите задачу через курсор.'], ['@@FETCH_STATUS', 'Цикл должен проверять @@FETCH_STATUS.']] },
          hint: 'Возьмите за основу пример урока: PRINT замените на INSERT.',
          explain: 'Если внутри цикла сначала вызвать FETCH, а потом работать со строкой, первый филиал пропадёт. Порядок такой: обработали — взяли следующую.',
          wrong: [
            'DECLARE @ID int, @Name nvarchar(100); DECLARE b CURSOR LOCAL FAST_FORWARD FOR SELECT BranchID, BranchName FROM Branches; OPEN b; FETCH NEXT FROM b INTO @ID, @Name; WHILE @@FETCH_STATUS = 0 BEGIN FETCH NEXT FROM b INTO @ID, @Name; IF @@FETCH_STATUS = 0 INSERT INTO BranchNote (BranchID, Note) VALUES (@ID, CONCAT(@Name, N\': клиентов \', (SELECT COUNT(*) FROM Clients WHERE BranchID = @ID))); END CLOSE b; DEALLOCATE b;',
            'INSERT INTO BranchNote (BranchID, Note) SELECT b.BranchID, CONCAT(b.BranchName, N\': клиентов \', COUNT(c.ClientID)) FROM Branches b LEFT JOIN Clients c ON c.BranchID = b.BranchID GROUP BY b.BranchID, b.BranchName;'
          ],
          alsoOk: [
            'DECLARE b CURSOR FOR SELECT b.BranchID, b.BranchName, COUNT(c.ClientID) FROM Branches b LEFT JOIN Clients c ON c.BranchID = b.BranchID GROUP BY b.BranchID, b.BranchName; DECLARE @i int, @n nvarchar(100), @c int; OPEN b; WHILE 1 = 1 BEGIN FETCH NEXT FROM b INTO @i, @n, @c; IF @@FETCH_STATUS <> 0 BREAK; INSERT INTO BranchNote VALUES (@i, @n + N\': клиентов \' + CAST(@c AS nvarchar(10))); END; CLOSE b; DEALLOCATE b;'
          ]
        },
        {
          t: 'task', id: 'm21l3t2', title: 'Штраф без цикла', write: true,
          text: '<p>Скрипт повышает ставку просроченных кредитов курсором: на 2 пункта, если просрочка больше 60 дней, и на 1 пункт в остальных случаях. Перепишите его <b>одной командой</b> <code>UPDATE</code>, без курсора и цикла. Меняются только кредиты в статусе «Просрочен».</p>',
          starter: 'DECLARE @ID int, @Days int;\n' +
            '\n' +
            'DECLARE l CURSOR LOCAL FAST_FORWARD FOR\n' +
            '    SELECT LoanID, DaysOverdue FROM Loans WHERE Status = N\'Просрочен\';\n' +
            'OPEN l;\n' +
            'FETCH NEXT FROM l INTO @ID, @Days;\n' +
            '\n' +
            'WHILE @@FETCH_STATUS = 0\n' +
            'BEGIN\n' +
            '    IF @Days > 60\n' +
            '        UPDATE Loans SET InterestRate = InterestRate + 2 WHERE LoanID = @ID;\n' +
            '    ELSE\n' +
            '        UPDATE Loans SET InterestRate = InterestRate + 1 WHERE LoanID = @ID;\n' +
            '    FETCH NEXT FROM l INTO @ID, @Days;\n' +
            'END\n' +
            '\n' +
            'CLOSE l;\n' +
            'DEALLOCATE l;',
          solution: 'UPDATE Loans\n' +
            'SET InterestRate = InterestRate + CASE WHEN DaysOverdue > 60 THEN 2 ELSE 1 END\n' +
            'WHERE Status = N\'Просрочен\';',
          probe: 'SELECT LoanID, InterestRate FROM Loans',
          check: { forbid: [['\\bCURSOR\\b', 'Решите без курсора — одним UPDATE.'], ['\\bWHILE\\b', 'Цикл здесь не нужен: UPDATE сам пройдёт по всем строкам.']] },
          hint: 'IF внутри цикла превращается в CASE внутри SET, а условие курсора — в WHERE.',
          wrong: [
            'UPDATE Loans SET InterestRate = InterestRate + CASE WHEN DaysOverdue > 60 THEN 2 ELSE 1 END;',
            'UPDATE Loans SET InterestRate = InterestRate + 1 WHERE Status = N\'Просрочен\'; UPDATE Loans SET InterestRate = InterestRate + 2 WHERE Status = N\'Просрочен\' AND DaysOverdue > 60;'
          ],
          alsoOk: [
            'UPDATE Loans SET InterestRate += IIF(DaysOverdue > 60, 2, 1) WHERE Status = N\'Просрочен\';',
            'UPDATE Loans SET InterestRate += 2 WHERE Status = N\'Просрочен\' AND DaysOverdue > 60; UPDATE Loans SET InterestRate += 1 WHERE Status = N\'Просрочен\' AND DaysOverdue <= 60;'
          ]
        },
        {
          t: 'task', id: 'm21l3t3', title: 'Список счетов без курсора',
          text: '<p>В старом скрипте курсор склеивал номера счетов клиента в одну строку. Сделайте это одним запросом. Для клиентов с <code>ClientID</code> от 1 до 10 выведите <code>ClientID</code> и столбец <code>AccountList</code> — номера <code>AccountID</code> через запятую с пробелом, по возрастанию: <code>1002, 1003</code>. Клиентов без счетов не выводите.</p>',
          solution: 'SELECT ClientID,\n' +
            '       STRING_AGG(AccountID, N\', \') WITHIN GROUP (ORDER BY AccountID) AS AccountList\n' +
            'FROM Accounts\n' +
            'WHERE ClientID BETWEEN 1 AND 10\n' +
            'GROUP BY ClientID;',
          check: { names: true, forbid: [['\\bCURSOR\\b|\\bWHILE\\b', 'Решите без курсора и цикла.']] },
          hint: 'STRING_AGG(что, разделитель) WITHIN GROUP (ORDER BY …) склеивает значения группы. Группа — клиент.',
          wrong: [
            'SELECT ClientID, STRING_AGG(AccountID, N\',\') WITHIN GROUP (ORDER BY AccountID) AS AccountList FROM Accounts WHERE ClientID BETWEEN 1 AND 10 GROUP BY ClientID;',
            'SELECT ClientID, AccountID AS AccountList FROM Accounts WHERE ClientID BETWEEN 1 AND 10;'
          ],
          alsoOk: [
            'SELECT c.ClientID, STRING_AGG(CAST(a.AccountID AS nvarchar(20)), N\', \') WITHIN GROUP (ORDER BY a.AccountID) AS AccountList FROM Clients c JOIN Accounts a ON a.ClientID = c.ClientID WHERE c.ClientID <= 10 GROUP BY c.ClientID;'
          ]
        },
        {
          t: 'quiz', id: 'm21l3t4',
          q: '<p>Скрипт с курсором упал на середине. Запускаете его снова в том же окне и получаете ошибку 16915: «Курсор с именем "c" уже существует». Что помогло бы?</p>',
          options: ['Объявить курсор со словом LOCAL', 'Поставить GO в конце скрипта', 'Убрать ORDER BY из запроса курсора', 'Написать FETCH FIRST вместо FETCH NEXT'],
          answer: 0,
          explain: 'Без LOCAL курсор обычно получается глобальным и живёт до DEALLOCATE или до закрытия соединения. Локальный исчезает вместе с пакетом, даже если скрипт упал.'
        }
      ]
    },
    {
      id: 'm21l4', title: 'Динамический SQL', minutes: 18,
      steps: [
        {
          t: 'text', title: 'Когда имя таблицы заранее неизвестно',
          html: '<p>Каждый месяц выгрузка приходит в новую таблицу: <code>Load_2026_09</code>, <code>Load_2026_10</code>… Хочется написать <code>SELECT * FROM @Table</code>, но сервер ответит ошибкой: переменная хранит значение, а здесь нужно <b>имя</b>.</p>' +
            '<p>Выход — собрать текст запроса как обычную строку и попросить сервер выполнить её. Это и есть <b>динамический SQL</b>:</p>' +
            '<pre class="sql">DECLARE @Table sysname = N\'Load_2026_10\';\nDECLARE @sql nvarchar(max) = N\'SELECT COUNT(*) FROM \' + QUOTENAME(@Table);\nEXEC sp_executesql @sql;</pre>' +
            '<ul><li><code>sysname</code> — тип для имён объектов, то же, что <code>nvarchar(128)</code>.</li>' +
            '<li><code>QUOTENAME</code> берёт имя в квадратные скобки: <code>[Load_2026_10]</code>. Имя с пробелом или дефисом тоже станет правильным.</li>' +
            '<li>Текст должен быть <code>nvarchar</code>: ставьте <code>N</code> перед каждой кавычкой.</li></ul>' +
            '<div class="note"><b>Отдельный пакет.</b> Собранный запрос выполняется отдельно и ваших переменных не видит. Передать их можно, но явно — об этом следующий текст. А вот <code>#временные</code> таблицы, созданные раньше, видны.</div>'
        },
        {
          t: 'example', title: 'Имя таблицы — в переменной',
          sql: 'DECLARE @Table sysname = N\'Branches\';\n' +
            'DECLARE @sql nvarchar(max) = N\'SELECT COUNT(*) AS Cnt FROM \' + QUOTENAME(@Table) + N\';\';\n' +
            '\n' +
            'PRINT @sql;\n' +
            'EXEC sp_executesql @sql;',
          after: '<p>Замените <code>Branches</code> на <code>Transactions</code>. На вкладке «Сообщения» виден готовый текст запроса. <b>Сначала <code>PRINT</code>, потом <code>EXEC</code></b> — так ошибка в склейке находится за секунды: скопируйте текст и запустите отдельно.</p>'
        },
        {
          t: 'text', title: 'Значения передают параметрами',
          html: '<p>Город, дату или сумму приклеивать к тексту не нужно. У <code>sp_executesql</code> для них есть параметры, и вызов состоит из трёх частей:</p>' +
            '<pre class="sql">EXEC sp_executesql\n    N\'SELECT COUNT(*) FROM Clients WHERE City = @c\',   -- 1. текст запроса\n    N\'@c nvarchar(50)\',                                -- 2. какие в нём параметры\n    @c = N\'Ош\';                                        -- 3. их значения</pre>' +
            '<p>Чтобы забрать ответ наружу, параметр объявляют со словом <code>OUTPUT</code> — и во второй части, и в третьей.</p>' +
            '<table><tr><th>Что подставляем</th><th>Как</th></tr>' +
            '<tr><td>значение: город, дата, сумма</td><td>параметр <code>sp_executesql</code></td></tr>' +
            '<tr><td>имя таблицы или столбца</td><td><code>QUOTENAME(@имя)</code>, а лучше ещё и проверить, что такое имя есть в <code>sys.tables</code> или <code>sys.columns</code></td></tr>' +
            '<tr><td>направление <code>ASC</code> / <code>DESC</code></td><td>свой список вариантов: <code>CASE WHEN @Desc = 1 THEN N\'DESC\' ELSE N\'ASC\' END</code></td></tr></table>'
        },
        {
          t: 'example', title: 'Имена, параметр и ответ наружу',
          sql: 'DECLARE @Table sysname = N\'Accounts\',\n' +
            '        @Column sysname = N\'Currency\',\n' +
            '        @Cnt int;\n' +
            '\n' +
            'DECLARE @sql nvarchar(max) =\n' +
            '    N\'SELECT @n = COUNT(*) FROM \' + QUOTENAME(@Table) +\n' +
            '    N\' WHERE \' + QUOTENAME(@Column) + N\' = @v;\';\n' +
            '\n' +
            'EXEC sp_executesql @sql,\n' +
            '    N\'@v nvarchar(50), @n int OUTPUT\',\n' +
            '    @v = N\'USD\', @n = @Cnt OUTPUT;\n' +
            '\n' +
            'PRINT @sql;\n' +
            'SELECT @Cnt AS Cnt;',
          after: '<p>Имена таблицы и столбца вошли в текст, а значение <code>USD</code> — нет: в сообщении на его месте стоит <code>@v</code>. Попробуйте таблицу <code>Loans</code>, столбец <code>Status</code> и значение <code>N\'Активен\'</code>.</p>'
        },
        {
          t: 'example', title: 'SQL-инъекция: чужая команда в вашем запросе', write: true,
          html: '<p>На сайте есть поле «Фамилия», а программист приклеил его значение к тексту запроса. Обычный человек введёт «Ким». А кто-то введёт это:</p>',
          sql: 'DECLARE @Name nvarchar(100) = N\'x\'\'; DELETE FROM ImportRaw; --\';\n' +
            '\n' +
            'DECLARE @sql nvarchar(max) =\n' +
            '    N\'SELECT LastName, City FROM Clients WHERE LastName = N\'\'\' + @Name + N\'\'\';\';\n' +
            '\n' +
            'PRINT @sql;\n' +
            'EXEC sp_executesql @sql;\n' +
            '\n' +
            'SELECT COUNT(*) AS RowsLeft FROM ImportRaw;',
          after: '<p>Прочитайте сообщение. Апостроф из поля закрыл строку, дальше пошла <b>чужая команда</b>, а <code>--</code> спрятал остаток. Таблица пуста. Это SQL-инъекция (SQL injection) — один из самых старых и до сих пор рабочих способов взлома.</p>'
        },
        {
          t: 'example', title: 'То же поле, но параметром',
          sql: 'DECLARE @Name nvarchar(100) = N\'x\'\'; DELETE FROM ImportRaw; --\';\n' +
            '\n' +
            'EXEC sp_executesql\n' +
            '    N\'SELECT LastName, City FROM Clients WHERE LastName = @n;\',\n' +
            '    N\'@n nvarchar(100)\',\n' +
            '    @n = @Name;\n' +
            '\n' +
            'SELECT COUNT(*) AS RowsLeft FROM ImportRaw;',
          after: '<p>Сервер ищет человека с такой странной фамилией, не находит, и ничего не удаляется: параметр — это всегда значение, командой он стать не может. Замены апострофов «на всякий случай» таким щитом не служат. Правило простое: <b>всё, что ввёл человек, — параметром</b>.</p>'
        },
        {
          t: 'example', title: 'Сколько строк в каждой таблице базы',
          html: '<p>Частая рабочая задача: таблиц много, и по каждой нужен свой <code>SELECT</code>. Пусть запрос напишет запрос: список таблиц базы лежит в <code>sys.tables</code>, а <code>STRING_AGG</code> склеит части.</p>',
          sql: 'DECLARE @sql nvarchar(max) = (\n' +
            '    SELECT STRING_AGG(\n' +
            '               CAST(N\'SELECT \'\'\' + name + N\'\'\' AS TableName, COUNT(*) AS Cnt FROM \' + QUOTENAME(name) AS nvarchar(max)),\n' +
            '               N\' UNION ALL \')\n' +
            '    FROM sys.tables);\n' +
            '\n' +
            'SET @sql += N\' ORDER BY Cnt DESC;\';\n' +
            'EXEC sp_executesql @sql;',
          after: '<p>Девять таблиц — девять частей, соединённых <code>UNION ALL</code>. Добавьте перед <code>EXEC</code> строку <code>PRINT @sql;</code> и посмотрите, что получилось. <code>CAST … AS nvarchar(max)</code> нужен, чтобы длинный текст не обрезался.</p>'
        },
        {
          t: 'quiz', id: 'm21l4q1',
          q: '<p>Пользователь выбирает в отчёте столбец сортировки, его имя приходит в переменной <code>@Sort</code>. Как безопасно добавить его в динамический запрос?</p>',
          options: [
            'Параметром: N\'… ORDER BY @Sort\'',
            'Склейкой: N\'… ORDER BY \' + @Sort',
            'N\'… ORDER BY \' + QUOTENAME(@Sort), предварительно проверив имя по списку столбцов',
            'Никак, сортировка в динамическом SQL запрещена'
          ],
          answer: 2,
          explain: 'Параметр — это значение: сервер не воспримет его как имя столбца. Простая склейка открывает дорогу инъекции. Имя берут в QUOTENAME и сверяют со своим списком.'
        },
        {
          t: 'quiz', id: 'm21l4q2',
          q: '<p>Что ответит сервер?</p>' +
            '<pre class="sql">DECLARE @City nvarchar(50) = N\'Ош\';\nEXEC sp_executesql N\'SELECT COUNT(*) FROM Clients WHERE City = @City\';</pre>',
          options: ['Число клиентов в Оше', '0', 'Ошибка 137: переменная @City не объявлена', 'Число всех клиентов'],
          answer: 2,
          explain: 'Динамический запрос выполняется отдельным пакетом и снаружи ничего не видит. Нужно передать: N\'@City nvarchar(50)\', @City = @City.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm21l4t1', title: 'Город параметром',
          text: '<p>Выведите <code>LastName</code>, <code>FirstName</code> и <code>Phone</code> клиентов из города Нарын через <code>sp_executesql</code>. В тексте запроса должен стоять параметр <code>@c</code> типа <code>nvarchar(50)</code>, а город передайте отдельно.</p>',
          solution: 'EXEC sp_executesql\n' +
            '    N\'SELECT LastName, FirstName, Phone FROM Clients WHERE City = @c;\',\n' +
            '    N\'@c nvarchar(50)\',\n' +
            '    @c = N\'Нарын\';',
          check: { require: [['sp_executesql', 'Выполните запрос через sp_executesql.'], ['@c\\s*=', 'Передайте город параметром: @c = N\'Нарын\'.']] },
          hint: 'Три части через запятую: текст, описание параметров, значения.',
          wrong: [
            'SELECT LastName, FirstName, Phone FROM Clients WHERE City = N\'Нарын\';',
            'EXEC sp_executesql N\'SELECT LastName, FirstName, Phone FROM Clients WHERE City = @c;\', N\'@c nvarchar(50)\', @c = N\'Нарынкол\';'
          ],
          alsoOk: [
            'DECLARE @sql nvarchar(max) = N\'SELECT LastName, FirstName, Phone FROM Clients WHERE City = @c\'; DECLARE @City nvarchar(50) = N\'Нарын\'; EXECUTE sp_executesql @stmt = @sql, @params = N\'@c nvarchar(50)\', @c = @City;'
          ]
        },
        {
          t: 'task', id: 'm21l4t2', title: 'Таблица по выбору',
          text: '<p>Объявите переменную <code>@Table</code> типа <code>sysname</code> со значением <code>N\'LoanProducts\'</code>. Соберите и выполните запрос, который выводит <b>все строки и столбцы</b> таблицы с этим именем. Имя таблицы оберните в <code>QUOTENAME</code>.</p>',
          solution: 'DECLARE @Table sysname = N\'LoanProducts\';\n' +
            'DECLARE @sql nvarchar(max) = N\'SELECT * FROM \' + QUOTENAME(@Table) + N\';\';\n' +
            '\n' +
            'EXEC sp_executesql @sql;',
          check: {
            require: [
              ['\\bQUOTENAME\\s*\\(\\s*@Table\\s*\\)', 'Возьмите имя в скобки через QUOTENAME(@Table).'],
              ['\\bEXEC(UTE)?\\b', 'Выполните собранный текст через EXEC sp_executesql.']
            ]
          },
          wrong: ['SELECT * FROM LoanProducts;', 'DECLARE @Table sysname = N\'LoanProducts\'; EXEC sp_executesql N\'SELECT * FROM @Table\';'],
          alsoOk: [
            'DECLARE @Table sysname; SET @Table = N\'LoanProducts\'; DECLARE @q nvarchar(500); SET @q = N\'SELECT * FROM dbo.\' + QUOTENAME(@Table); EXEC (@q);'
          ]
        },
        {
          t: 'task', id: 'm21l4t3', title: 'Закройте дыру', write: true,
          setup: 'CREATE TABLE SearchLog (\n    SearchText nvarchar(100) NOT NULL,\n    Found int NOT NULL\n);',
          text: '<p>Скрипт ищет клиентов по фамилии и пишет в журнал, сколько нашлось. Он склеивает текст запроса, и хитрая «фамилия» заставляет его посчитать <b>всех</b> клиентов. Исправьте: фамилия должна передаваться <b>параметром</b>. Значение <code>@Name</code> не меняйте. Правильный ответ в <code>Found</code> — 0: клиента с такой фамилией нет.</p>',
          starter: 'DECLARE @Name nvarchar(100) = N\'Ким\'\' OR 1 = 1 --\', @Cnt int;\n' +
            '\n' +
            'DECLARE @sql nvarchar(max) =\n' +
            '    N\'SELECT @c = COUNT(*) FROM Clients WHERE LastName = N\'\'\' + @Name + N\'\'\'\';\n' +
            '\n' +
            'EXEC sp_executesql @sql, N\'@c int OUTPUT\', @c = @Cnt OUTPUT;\n' +
            '\n' +
            'INSERT INTO SearchLog (SearchText, Found) VALUES (@Name, @Cnt);',
          solution: 'DECLARE @Name nvarchar(100) = N\'Ким\'\' OR 1 = 1 --\', @Cnt int;\n' +
            '\n' +
            'DECLARE @sql nvarchar(max) =\n' +
            '    N\'SELECT @c = COUNT(*) FROM Clients WHERE LastName = @n\';\n' +
            '\n' +
            'EXEC sp_executesql @sql, N\'@n nvarchar(100), @c int OUTPUT\', @n = @Name, @c = @Cnt OUTPUT;\n' +
            '\n' +
            'INSERT INTO SearchLog (SearchText, Found) VALUES (@Name, @Cnt);',
          probe: 'SELECT SearchText, Found FROM SearchLog',
          check: {
            require: [['sp_executesql', 'Оставьте sp_executesql — исправьте способ передачи фамилии.']],
            forbid: [['\\+\\s*@Name', 'Фамилия всё ещё приклеивается к тексту запроса.'], ['REPLACE', 'Не вычищайте апострофы, а передайте фамилию параметром.']]
          },
          hint: 'Во второй части sp_executesql опишите ещё один параметр: N\'@n nvarchar(100), @c int OUTPUT\'.',
          wrong: [
            'DECLARE @Name nvarchar(100) = N\'Ким\', @Cnt int; EXEC sp_executesql N\'SELECT @c = COUNT(*) FROM Clients WHERE LastName = @n\', N\'@n nvarchar(100), @c int OUTPUT\', @n = @Name, @c = @Cnt OUTPUT; INSERT INTO SearchLog (SearchText, Found) VALUES (@Name, @Cnt);',
            'DECLARE @Name nvarchar(100) = N\'Ким\'\' OR 1 = 1 --\', @Cnt int; DECLARE @sql nvarchar(max) = N\'SELECT @c = COUNT(*) FROM Clients WHERE LastName = N\'\'\' + @Name + N\'\'\'\'; EXEC sp_executesql @sql, N\'@c int OUTPUT\', @c = @Cnt OUTPUT; INSERT INTO SearchLog (SearchText, Found) VALUES (@Name, @Cnt);'
          ],
          alsoOk: [
            'DECLARE @Name nvarchar(100) = N\'Ким\'\' OR 1 = 1 --\', @Cnt int; EXEC sp_executesql N\'SELECT @c = COUNT(*) FROM Clients WHERE LastName = @Name\', N\'@Name nvarchar(100), @c int OUTPUT\', @Name, @Cnt OUTPUT; INSERT INTO SearchLog (SearchText, Found) VALUES (@Name, @Cnt);'
          ]
        },
        {
          t: 'task', id: 'm21l4t4', title: 'Архив за год', write: true,
          text: '<p>В начале года кредиты прошлого года копируют в отдельную таблицу. Объявите <code>@Year int = 2025</code> и динамическим запросом создайте таблицу <code>Loans_2025</code> со <b>всеми столбцами</b> кредитов, выданных в этом году (<code>IssueDate</code>). Год в имени таблицы должен браться из переменной: завтра в ней напишут 2026.</p>',
          solution: 'DECLARE @Year int = 2025;\n' +
            'DECLARE @sql nvarchar(max) =\n' +
            '    N\'SELECT * INTO \' + QUOTENAME(CONCAT(N\'Loans_\', @Year)) +\n' +
            '    N\' FROM Loans WHERE YEAR(IssueDate) = @y;\';\n' +
            '\n' +
            'EXEC sp_executesql @sql, N\'@y int\', @y = @Year;',
          probe: 'SELECT LoanID, ClientID, IssueDate, Amount, Status FROM Loans_2025',
          check: {
            require: [
              ['\\bEXEC(UTE)?\\b', 'Нужен динамический запрос: соберите текст и выполните его через EXEC sp_executesql.'],
              ['@Year', 'Объявите переменную @Year и используйте её.']
            ],
            forbid: [['\\bINTO\\s+\\[?Loans_2025', 'Имя таблицы должно собираться из @Year, а не стоять в коде.']]
          },
          hint: 'SELECT * INTO имя FROM … создаёт таблицу. Имя: QUOTENAME(CONCAT(N\'Loans_\', @Year)). Сам год в условие передайте параметром.',
          wrong: [
            'DECLARE @Year int = 2025; DECLARE @sql nvarchar(max) = N\'SELECT * INTO \' + QUOTENAME(CONCAT(N\'Loans_\', @Year)) + N\' FROM Loans;\'; EXEC sp_executesql @sql;',
            'SELECT * INTO Loans_2025 FROM Loans WHERE YEAR(IssueDate) = 2025;'
          ],
          alsoOk: [
            'DECLARE @Year int = 2025, @sql nvarchar(max); SET @sql = CONCAT(N\'SELECT * INTO Loans_\', @Year, N\' FROM Loans WHERE IssueDate >= \'\'\', @Year, N\'0101\'\' AND IssueDate < \'\'\', @Year + 1, N\'0101\'\'\'); EXEC (@sql);'
          ]
        },
        {
          t: 'quiz', id: 'm21l4t5',
          q: '<p>Скрипт <code>EXEC sp_executesql \'SELECT 1 AS n\';</code> закончился ошибкой 214. В чём дело?</p>',
          options: [
            'Перед текстом запроса нет буквы N',
            'Не хватает точки с запятой внутри текста',
            'sp_executesql работает только с параметрами',
            'В динамическом SQL нельзя писать псевдонимы'
          ],
          answer: 0,
          explain: 'Процедура ждёт текст типа nvarchar. Строка без N — это varchar. Напишите N\'SELECT 1 AS n\' или положите текст в переменную nvarchar(max).'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm21hw1', title: 'Светофор для правления', write: true,
      setup: 'CREATE TABLE RiskLog (\n' +
        '    Level nvarchar(20) NOT NULL,\n' +
        '    Total decimal(18, 2) NOT NULL\n' +
        ');',
      text: '<p>Правление хочет видеть не цифры, а цвет. Посчитайте сумму кредитов (<code>Amount</code>) в статусе «Просрочен» и добавьте в <code>RiskLog</code> <b>одну</b> строку: сумму в столбец <code>Total</code> и цвет в столбец <code>Level</code>:</p>' +
        '<ul><li>больше 5 000 000 — «Красный»;</li><li>больше 1 000 000 — «Жёлтый»;</li>' +
        '<li>иначе — «Зелёный».</li></ul>',
      solution: 'DECLARE @Total decimal(18, 2) = (SELECT SUM(Amount) FROM Loans WHERE Status = N\'Просрочен\');\n' +
        'DECLARE @Level nvarchar(20);\n' +
        '\n' +
        'IF @Total > 5000000\n' +
        '    SET @Level = N\'Красный\';\n' +
        'ELSE IF @Total > 1000000\n' +
        '    SET @Level = N\'Жёлтый\';\n' +
        'ELSE\n' +
        '    SET @Level = N\'Зелёный\';\n' +
        '\n' +
        'INSERT INTO RiskLog (Level, Total) VALUES (@Level, @Total);',
      probe: 'SELECT Level, Total FROM RiskLog',
      hint: 'После ELSE может стоять ещё один IF. Проверяйте от большего порога к меньшему.',
      explain: 'Как и в CASE, срабатывает первое верное условие, поэтому порядок проверок важен.',
      wrong: [
        'DECLARE @Total decimal(18, 2) = (SELECT SUM(Amount) FROM Loans); INSERT INTO RiskLog (Level, Total) VALUES (CASE WHEN @Total > 5000000 THEN N\'Красный\' WHEN @Total > 1000000 THEN N\'Жёлтый\' ELSE N\'Зелёный\' END, @Total);',
        'DECLARE @Total decimal(18, 2) = (SELECT SUM(Amount) FROM Loans WHERE Status = N\'Просрочен\'); IF @Total > 5000000 INSERT INTO RiskLog VALUES (N\'Красный\', @Total); IF @Total > 1000000 INSERT INTO RiskLog VALUES (N\'Жёлтый\', @Total); IF @Total > 0 INSERT INTO RiskLog VALUES (N\'Зелёный\', @Total);'
      ],
      alsoOk: [
        'INSERT INTO RiskLog (Level, Total) SELECT CASE WHEN SUM(Amount) > 5000000 THEN N\'Красный\' WHEN SUM(Amount) > 1000000 THEN N\'Жёлтый\' ELSE N\'Зелёный\' END, SUM(Amount) FROM Loans WHERE Status = N\'Просрочен\';'
      ]
    },
    {
      id: 'm21hw2', title: 'График погашения кредита', write: true,
      setup: 'CREATE TABLE LoanPlan (\n' +
        '    N int NOT NULL PRIMARY KEY,\n' +
        '    Interest decimal(18, 2) NOT NULL,\n' +
        '    Payment decimal(18, 2) NOT NULL,\n' +
        '    Rest decimal(18, 2) NOT NULL\n' +
        ');',
      text: '<p>Клиент берёт 100 000 сомов под 2% в месяц и готов платить по 15 000. Постройте график в таблице <code>LoanPlan</code>. На каждом шаге:</p>' +
        '<ol><li>начисляются проценты: <code>Interest</code> = остаток × 0.02, округлить до двух знаков через <code>ROUND</code>;</li>' +
        '<li>платёж <code>Payment</code> равен 15 000, но в последний раз — ровно столько, сколько осталось вместе с процентами;</li>' +
        '<li>новый остаток <code>Rest</code> = остаток + проценты − платёж.</li></ol>' +
        '<p>Строки добавляйте, пока остаток не станет равен нулю. <code>N</code> — номер месяца с 1.</p>',
      solution: 'DECLARE @Rest decimal(18, 2) = 100000,\n' +
        '        @N int = 0,\n' +
        '        @Interest decimal(18, 2),\n' +
        '        @Payment decimal(18, 2);\n' +
        '\n' +
        'WHILE @Rest > 0\n' +
        'BEGIN\n' +
        '    SET @N += 1;\n' +
        '    SET @Interest = ROUND(@Rest * 0.02, 2);\n' +
        '    SET @Payment = 15000;\n' +
        '    IF @Payment > @Rest + @Interest\n' +
        '        SET @Payment = @Rest + @Interest;\n' +
        '    SET @Rest = @Rest + @Interest - @Payment;\n' +
        '\n' +
        '    INSERT INTO LoanPlan (N, Interest, Payment, Rest)\n' +
        '    VALUES (@N, @Interest, @Payment, @Rest);\n' +
        'END',
      probe: 'SELECT N, Interest, Payment, Rest FROM LoanPlan',
      hint: 'Держите остаток в переменной. Перед вставкой проверьте, не больше ли платёж, чем остаток с процентами.',
      explain: 'Число месяцев заранее неизвестно, поэтому нужен WHILE с условием по остатку, а не по номеру.',
      wrong: [
        'DECLARE @Rest decimal(18, 2) = 100000, @N int = 0, @I decimal(18, 2); WHILE @Rest > 0 BEGIN SET @N += 1; SET @I = ROUND(@Rest * 0.02, 2); SET @Rest = @Rest + @I - 15000; INSERT INTO LoanPlan (N, Interest, Payment, Rest) VALUES (@N, @I, 15000, @Rest); END'
      ],
      alsoOk: [
        'DECLARE @r decimal(18, 2) = 100000, @n int = 1, @i decimal(18, 2), @p decimal(18, 2); WHILE 1 = 1 BEGIN SET @i = ROUND(@r * 0.02, 2); SET @p = CASE WHEN @r + @i < 15000 THEN @r + @i ELSE 15000 END; SET @r += @i - @p; INSERT INTO LoanPlan VALUES (@n, @i, @p, @r); IF @r = 0 BREAK; SET @n += 1; END'
      ]
    },
    {
      id: 'm21hw3', title: 'Загрузка, которая не падает', write: true,
      setup: 'CREATE TABLE PaymentsIn (\n' +
        '    RowID int NOT NULL PRIMARY KEY,\n' +
        '    Amount decimal(18, 2) NOT NULL\n' +
        ');\n' +
        'CREATE TABLE LoadErrors (\n' +
        '    RowID int NOT NULL PRIMARY KEY,\n' +
        '    RawAmount nvarchar(50) NULL\n' +
        ');',
      text: '<p>В <code>ImportRaw</code> столбец <code>RawAmount</code> — текст, и часть строк испорчена: «N/A», «1 500» с пробелом, буква О вместо нуля. Разложите строки:</p>' +
        '<ul><li>если <code>RawAmount</code> превращается в <code>decimal(18, 2)</code> — в <code>PaymentsIn</code> (<code>RowID</code>, <code>Amount</code>);</li>' +
        '<li>если нет — в <code>LoadErrors</code> (<code>RowID</code> и исходный <code>RawAmount</code>).</li></ul>' +
        '<p>Способ любой: цикл с <code>TRY … CATCH</code> на каждую строку или две команды без цикла. Чистить значения не нужно.</p>',
      solution: 'INSERT INTO PaymentsIn (RowID, Amount)\n' +
        'SELECT RowID, TRY_CAST(RawAmount AS decimal(18, 2))\n' +
        'FROM ImportRaw\n' +
        'WHERE TRY_CAST(RawAmount AS decimal(18, 2)) IS NOT NULL;\n' +
        '\n' +
        'INSERT INTO LoadErrors (RowID, RawAmount)\n' +
        'SELECT RowID, RawAmount\n' +
        'FROM ImportRaw\n' +
        'WHERE TRY_CAST(RawAmount AS decimal(18, 2)) IS NULL;',
      probe: ['SELECT RowID, Amount FROM PaymentsIn', 'SELECT RowID, RawAmount FROM LoadErrors'],
      hint: 'TRY_CAST вернёт NULL там, где CAST упал бы с ошибкой. По этому признаку строки и делятся.',
      explain: 'Две команды INSERT … SELECT короче и быстрее курсора. Цикл с TRY … CATCH пригодится, когда нужен текст ошибки по каждой строке.',
      wrong: [
        'INSERT INTO PaymentsIn (RowID, Amount) SELECT RowID, CAST(RawAmount AS decimal(18, 2)) FROM ImportRaw;',
        'INSERT INTO PaymentsIn (RowID, Amount) SELECT RowID, ISNULL(TRY_CAST(RawAmount AS decimal(18, 2)), 0) FROM ImportRaw; INSERT INTO LoadErrors (RowID, RawAmount) SELECT RowID, RawAmount FROM ImportRaw WHERE TRY_CAST(RawAmount AS decimal(18, 2)) IS NULL;'
      ],
      alsoOk: [
        'DECLARE @ID int, @Raw nvarchar(50); DECLARE r CURSOR LOCAL FAST_FORWARD FOR SELECT RowID, RawAmount FROM ImportRaw; OPEN r; FETCH NEXT FROM r INTO @ID, @Raw; WHILE @@FETCH_STATUS = 0 BEGIN BEGIN TRY INSERT INTO PaymentsIn (RowID, Amount) VALUES (@ID, CAST(@Raw AS decimal(18, 2))); END TRY BEGIN CATCH INSERT INTO LoadErrors (RowID, RawAmount) VALUES (@ID, @Raw); END CATCH; FETCH NEXT FROM r INTO @ID, @Raw; END CLOSE r; DEALLOCATE r;'
      ]
    },
    {
      id: 'm21hw4', title: 'Курсор на пенсию', write: true,
      setup: 'CREATE TABLE ClientStats (\n' +
        '    ClientID int NOT NULL PRIMARY KEY,\n' +
        '    AccountsCnt int NOT NULL,\n' +
        '    LastOpen date NULL\n' +
        ');',
      text: '<p>Ночное задание заполняет <code>ClientStats</code> курсором: для <b>каждого</b> клиента, в том числе без счетов, — число счетов и дату открытия последнего. Клиентов стало много, и задание работает час. Перепишите его одной командой <code>INSERT … SELECT</code>, чтобы таблица получилась такой же.</p>',
      starter: 'DECLARE @ID int, @Cnt int, @Last date;\n' +
        '\n' +
        'DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT ClientID FROM Clients;\n' +
        'OPEN c;\n' +
        'FETCH NEXT FROM c INTO @ID;\n' +
        '\n' +
        'WHILE @@FETCH_STATUS = 0\n' +
        'BEGIN\n' +
        '    SELECT @Cnt = COUNT(*), @Last = MAX(OpenDate) FROM Accounts WHERE ClientID = @ID;\n' +
        '    INSERT INTO ClientStats (ClientID, AccountsCnt, LastOpen) VALUES (@ID, @Cnt, @Last);\n' +
        '    FETCH NEXT FROM c INTO @ID;\n' +
        'END\n' +
        '\n' +
        'CLOSE c;\n' +
        'DEALLOCATE c;',
      solution: 'INSERT INTO ClientStats (ClientID, AccountsCnt, LastOpen)\n' +
        'SELECT c.ClientID, COUNT(a.AccountID), MAX(a.OpenDate)\n' +
        'FROM Clients c\n' +
        'LEFT JOIN Accounts a ON a.ClientID = c.ClientID\n' +
        'GROUP BY c.ClientID;',
      probe: 'SELECT ClientID, AccountsCnt, LastOpen FROM ClientStats',
      check: { forbid: [['\\bCURSOR\\b|\\bWHILE\\b', 'Решите без курсора и цикла.']] },
      hint: 'Все клиенты, даже без счетов, — это LEFT JOIN. И считайте столбец счета, а не звёздочку.',
      explain: 'COUNT(*) посчитал бы клиента без счетов как один счёт: строка после LEFT JOIN у него есть. COUNT(a.AccountID) пропускает NULL и даёт 0.',
      wrong: [
        'INSERT INTO ClientStats (ClientID, AccountsCnt, LastOpen) SELECT ClientID, COUNT(*), MAX(OpenDate) FROM Accounts GROUP BY ClientID;',
        'INSERT INTO ClientStats (ClientID, AccountsCnt, LastOpen) SELECT c.ClientID, COUNT(*), MAX(a.OpenDate) FROM Clients c LEFT JOIN Accounts a ON a.ClientID = c.ClientID GROUP BY c.ClientID;'
      ],
      alsoOk: [
        'INSERT INTO ClientStats (ClientID, AccountsCnt, LastOpen) SELECT ClientID, (SELECT COUNT(*) FROM Accounts a WHERE a.ClientID = c.ClientID), (SELECT MAX(OpenDate) FROM Accounts a WHERE a.ClientID = c.ClientID) FROM Clients c;'
      ]
    },
    {
      id: 'm21hw5', title: 'Архив сразу за три года', write: true,
      text: '<p>Аудиторам нужны отдельные таблицы кредитов за 2023, 2024 и 2025 годы. Одним скриптом, в цикле, создайте <code>Loans_2023</code>, <code>Loans_2024</code> и <code>Loans_2025</code>: в каждой все столбцы кредитов, выданных в этом году.</p>',
      solution: 'DECLARE @Year int = 2023, @sql nvarchar(max);\n' +
        '\n' +
        'WHILE @Year <= 2025\n' +
        'BEGIN\n' +
        '    SET @sql = N\'SELECT * INTO \' + QUOTENAME(CONCAT(N\'Loans_\', @Year)) +\n' +
        '               N\' FROM Loans WHERE YEAR(IssueDate) = @y;\';\n' +
        '    EXEC sp_executesql @sql, N\'@y int\', @y = @Year;\n' +
        '    SET @Year += 1;\n' +
        'END',
      probe: [
        'SELECT LoanID, IssueDate, Amount FROM Loans_2023',
        'SELECT LoanID, IssueDate, Amount FROM Loans_2024',
        'SELECT LoanID, IssueDate, Amount FROM Loans_2025'
      ],
      check: { require: [['\\bWHILE\\b|\\bCURSOR\\b', 'Соберите таблицы в цикле.'], ['\\bEXEC(UTE)?\\b', 'Имя таблицы меняется — нужен динамический запрос.']] },
      hint: 'Возьмите решение задачи «Архив за год» и поместите его в WHILE.',
      wrong: [
        'DECLARE @Year int = 2023, @sql nvarchar(max); WHILE @Year < 2025 BEGIN SET @sql = N\'SELECT * INTO \' + QUOTENAME(CONCAT(N\'Loans_\', @Year)) + N\' FROM Loans WHERE YEAR(IssueDate) = @y;\'; EXEC sp_executesql @sql, N\'@y int\', @y = @Year; SET @Year += 1; END',
        'SELECT * INTO Loans_2023 FROM Loans WHERE YEAR(IssueDate) = 2023; SELECT * INTO Loans_2024 FROM Loans WHERE YEAR(IssueDate) = 2024; SELECT * INTO Loans_2025 FROM Loans WHERE YEAR(IssueDate) = 2025;'
      ],
      alsoOk: [
        'DECLARE @y int = 2023, @sql nvarchar(max); WHILE @y < 2026 BEGIN SET @sql = CONCAT(N\'SELECT * INTO Loans_\', @y, N\' FROM Loans WHERE IssueDate BETWEEN \'\'\', @y, N\'0101\'\' AND \'\'\', @y, N\'1231\'\'\'); EXEC (@sql); SET @y += 1; END'
      ]
    },
    {
      id: 'm21hw6', title: 'Собрать файлы филиалов', write: true,
      setup: 'CREATE TABLE Load_Osh (ClientID int, Amount nvarchar(30));\n' +
        'INSERT INTO Load_Osh VALUES (2, N\'1500\'), (17, N\'820.50\');\n' +
        'CREATE TABLE Load_Naryn (ClientID int, Amount nvarchar(30));\n' +
        'INSERT INTO Load_Naryn VALUES (31, N\'400\'), (32, N\'пятьсот\');\n' +
        'CREATE TABLE Load_Talas (ClientID int, Amount nvarchar(30));\n' +
        'INSERT INTO Load_Talas VALUES (44, N\'990\');\n' +
        'CREATE TABLE LoadFiles (TableName sysname NOT NULL PRIMARY KEY, Status nvarchar(20) NULL);\n' +
        'INSERT INTO LoadFiles (TableName) VALUES (N\'Load_Osh\'), (N\'Load_Naryn\'), (N\'Load_Kant\'), (N\'Load_Talas\');\n' +
        'CREATE TABLE AllLoads (SourceTable sysname NOT NULL, ClientID int NOT NULL, Amount decimal(18, 2) NOT NULL);',
      text: '<p>Филиалы прислали выгрузки, каждая в своей таблице. Их имена перечислены в <code>LoadFiles</code>. Напишите скрипт, который проходит по списку и для каждой таблицы:</p>' +
        '<ul><li>переносит её строки в <code>AllLoads</code>: имя таблицы (<code>SourceTable</code>), <code>ClientID</code> и <code>Amount</code>, превращённый через <code>CAST</code> в <code>decimal(18, 2)</code>;</li>' +
        '<li>если всё прошло — ставит в <code>LoadFiles.Status</code> «Загружено»;</li>' +
        '<li>если случилась ошибка — ставит «Ошибка» и продолжает со следующей таблицы. Из испорченной таблицы не должна попасть <b>ни одна</b> строка.</li></ul>' +
        '<p>Подвох есть: в одной выгрузке сумма написана словом, а одной таблицы из списка вообще нет.</p>',
      solution: 'DECLARE @Table sysname, @sql nvarchar(max);\n' +
        '\n' +
        'DECLARE f CURSOR LOCAL FAST_FORWARD FOR\n' +
        '    SELECT TableName FROM LoadFiles;\n' +
        'OPEN f;\n' +
        'FETCH NEXT FROM f INTO @Table;\n' +
        '\n' +
        'WHILE @@FETCH_STATUS = 0\n' +
        'BEGIN\n' +
        '    BEGIN TRY\n' +
        '        SET @sql = N\'INSERT INTO AllLoads (SourceTable, ClientID, Amount)\n' +
        '                     SELECT @t, ClientID, CAST(Amount AS decimal(18, 2)) FROM \' + QUOTENAME(@Table) + N\';\';\n' +
        '        EXEC sp_executesql @sql, N\'@t sysname\', @t = @Table;\n' +
        '\n' +
        '        UPDATE LoadFiles SET Status = N\'Загружено\' WHERE TableName = @Table;\n' +
        '    END TRY\n' +
        '    BEGIN CATCH\n' +
        '        UPDATE LoadFiles SET Status = N\'Ошибка\' WHERE TableName = @Table;\n' +
        '    END CATCH;\n' +
        '\n' +
        '    FETCH NEXT FROM f INTO @Table;\n' +
        'END\n' +
        '\n' +
        'CLOSE f;\n' +
        'DEALLOCATE f;',
      probe: ['SELECT SourceTable, ClientID, Amount FROM AllLoads', 'SELECT TableName, Status FROM LoadFiles'],
      check: { require: [['BEGIN\\s+TRY', 'Ошибка в одной таблице не должна остановить остальные: нужен TRY … CATCH.']] },
      hint: 'TRY … CATCH стоит внутри цикла, а FETCH — после него: следующую таблицу нужно взять в любом случае.',
      explain: 'Отсутствие таблицы обычно проходит мимо CATCH. Но здесь запрос динамический, он выполняется уровнем ниже — и ошибка 208 ловится. Одна команда INSERT … SELECT либо переносит всю таблицу, либо ничего.',
      wrong: [
        'DECLARE @Table sysname, @sql nvarchar(max); DECLARE f CURSOR LOCAL FAST_FORWARD FOR SELECT TableName FROM LoadFiles; OPEN f; FETCH NEXT FROM f INTO @Table; BEGIN TRY WHILE @@FETCH_STATUS = 0 BEGIN SET @sql = N\'INSERT INTO AllLoads (SourceTable, ClientID, Amount) SELECT @t, ClientID, CAST(Amount AS decimal(18, 2)) FROM \' + QUOTENAME(@Table); EXEC sp_executesql @sql, N\'@t sysname\', @t = @Table; UPDATE LoadFiles SET Status = N\'Загружено\' WHERE TableName = @Table; FETCH NEXT FROM f INTO @Table; END END TRY BEGIN CATCH UPDATE LoadFiles SET Status = N\'Ошибка\' WHERE TableName = @Table; END CATCH; CLOSE f; DEALLOCATE f;'
      ],
      alsoOk: [
        'DECLARE @T sysname = (SELECT MIN(TableName) FROM LoadFiles), @s nvarchar(max); WHILE @T IS NOT NULL BEGIN BEGIN TRY SET @s = N\'INSERT INTO AllLoads SELECT \'\'\' + @T + N\'\'\', ClientID, CAST(Amount AS decimal(18, 2)) FROM \' + QUOTENAME(@T); EXEC (@s); UPDATE LoadFiles SET Status = N\'Загружено\' WHERE TableName = @T; END TRY BEGIN CATCH UPDATE LoadFiles SET Status = N\'Ошибка\' WHERE TableName = @T; END CATCH; SET @T = (SELECT MIN(TableName) FROM LoadFiles WHERE TableName > @T); END'
      ]
    }
  ]
});
