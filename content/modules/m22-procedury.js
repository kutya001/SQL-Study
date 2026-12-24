/* Модуль 22. Хранимые процедуры */
COURSE.addModule({
  id: 'm22', num: 22, part: 'dev', title: 'Хранимые процедуры',
  short: 'Скрипт с именем, который лежит в базе: параметры, ответы через OUTPUT и RETURN, списки, проверки и транзакция внутри.',
  goal: '<p>Скрипт, который нужен многим, не рассылают по почте, а кладут в базу. Так получается <b>хранимая процедура</b>: у неё есть имя, параметры и одна версия на всех. Кнопка «Перевести» в банковской программе — это почти всегда вызов процедуры. В конце модуля вы напишете именно такую.</p>',
  read: [
    [
      'Документация Microsoft: хранимые процедуры',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/stored-procedures/stored-procedures-database-engine'
    ],
    ['Документация Microsoft: CREATE PROCEDURE', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/create-procedure-transact-sql'],
    [
      'Документация Microsoft: как вернуть данные из процедуры',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/stored-procedures/return-data-from-a-stored-procedure'
    ],
    [
      'Документация Microsoft: табличные параметры',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/tables/use-table-valued-parameters-database-engine'
    ],
    ['Документация Microsoft: SET XACT_ABORT', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/set-xact-abort-transact-sql']
  ],
  lessons: [
    {
      id: 'm22l1', title: 'Первая процедура и параметры', minutes: 18,
      steps: [
        {
          t: 'text', title: 'Один скрипт на всех',
          html: '<p>Отчёт по филиалу просят пять человек. Вы разослали им файл со скриптом. Через месяц у каждого своя версия: один поправил условие, другой нет. Цифры не сходятся, и все правы.</p>' +
            '<p><b>Хранимая процедура</b> (stored procedure) решает это просто. Это скрипт, у которого есть имя и который лежит в самой базе. Его не рассылают, а <b>вызывают</b>. Поправили в одном месте — у всех новая версия.</p>' +
            '<pre class="sql">CREATE OR ALTER PROCEDURE dbo.BranchReport   -- имя: схема и название\n    @BranchID int                            -- параметр: что спросить при вызове\nAS\nBEGIN\n    SET NOCOUNT ON;\n    SELECT … WHERE BranchID = @BranchID;     -- обычный код\nEND;\nGO\nEXEC dbo.BranchReport @BranchID = 4;         -- вызов</pre>' +
            '<ul><li><b>Параметр</b> — это переменная, значение которой даёт тот, кто вызывает процедуру.</li>' +
            '<li><code>CREATE OR ALTER</code> создаст процедуру, а если она уже есть — заменит. На серверах старше SQL Server 2016 SP1 пишут отдельно <code>CREATE</code> или <code>ALTER</code>.</li>' +
            '<li><code>SET NOCOUNT ON</code> убирает сообщения «затронуто строк». Человеку они безразличны, а программам, которые вызывают процедуру, часто мешают. Ставьте первой строкой.</li></ul>' +
            '<p>Программе на сайте или в кассе тоже удобнее: ей не нужен текст запроса, только имя процедуры и значения.</p>'
        },
        {
          t: 'example', title: 'Создать и вызвать', write: true,
          sql: 'CREATE OR ALTER PROCEDURE dbo.BranchReport\n' +
            '    @BranchID int\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    SELECT b.BranchName,\n' +
            '           COUNT(DISTINCT c.ClientID) AS Clients,\n' +
            '           COUNT(a.AccountID)         AS Accounts\n' +
            '    FROM Branches b\n' +
            '    LEFT JOIN Clients c  ON c.BranchID = b.BranchID\n' +
            '    LEFT JOIN Accounts a ON a.ClientID = c.ClientID\n' +
            '    WHERE b.BranchID = @BranchID\n' +
            '    GROUP BY b.BranchName;\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'EXEC dbo.BranchReport @BranchID = 4;\n' +
            'EXEC dbo.BranchReport 7;',
          after: '<p>Первая часть ничего не выводит: она только записывает процедуру в базу. Работает она при вызове. Значение можно передать по имени (<code>@BranchID = 4</code>) или просто по порядку (<code>7</code>). По имени длиннее, зато через год понятно, что это за семёрка.</p>' +
            '<p>Уберите значение совсем — <code>EXEC dbo.BranchReport;</code>. Получите ошибку 201: процедура ждёт параметр.</p>'
        },
        {
          t: 'example', title: 'Забыли GO', write: true,
          expectError: true,
          html: '<p>Всё, что стоит в пакете после <code>AS</code>, становится телом процедуры — даже строки после <code>END</code>. Поэтому перед вызовом нужен <code>GO</code>. Посмотрите, что выйдет без него.</p>',
          sql: 'CREATE OR ALTER PROCEDURE dbo.Hello\n' +
            'AS\n' +
            'BEGIN\n' +
            '    PRINT N\'Здравствуйте\';\n' +
            'END;\n' +
            '\n' +
            'EXEC dbo.Hello;      -- тоже часть процедуры\n' +
            'GO\n' +
            '\n' +
            'EXEC dbo.Hello;',
          after: '<p>Процедура вызвала сама себя, та — снова себя, и так 32 раза, пока сервер не остановил её ошибкой 217. Поставьте <code>GO</code> после <code>END;</code> — здороваться она станет один раз за вызов.</p>' +
            '<p>По этой же причине команда <code>CREATE PROCEDURE</code> должна быть первой в своём пакете.</p>'
        },
        {
          t: 'text', title: 'Параметры, которые можно не указывать',
          html: '<p>После типа параметра можно поставить <code>=</code> и значение по умолчанию. Тогда при вызове его разрешается пропустить:</p>' +
            '<pre class="sql">CREATE OR ALTER PROCEDURE dbo.FindLoans\n    @Status nvarchar(20) = N\'Активен\',     -- обычно ищут активные\n    @MinAmount decimal(18, 2) = 0,         -- любые суммы\n    @City nvarchar(50) = NULL              -- NULL — значит «все города»\nAS …</pre>' +
            '<p>Приём с <code>NULL</code> пригодится для поиска, где человек заполняет не все поля. Условие пишут так: <code>(@City IS NULL OR c.City = @City)</code>. Город не указан — первая половина верна для всех строк, и фильтр как будто исчезает.</p>' +
            '<ul><li>Пропускать удобно, когда параметры передают по имени: <code>EXEC dbo.FindLoans @City = N\'Ош\';</code></li>' +
            '<li>В вызове нельзя писать выражения и функции: <code>EXEC dbo.P GETDATE();</code> — ошибка. Сначала положите значение в переменную.</li>' +
            '<li>Дату передавайте строкой без разделителей: <code>\'20261001\'</code>.</li></ul>'
        },
        {
          t: 'example', title: 'Поиск, где можно заполнить не всё', write: true,
          sql: 'CREATE OR ALTER PROCEDURE dbo.FindLoans\n' +
            '    @Status nvarchar(20) = N\'Активен\',\n' +
            '    @MinAmount decimal(18, 2) = 0,\n' +
            '    @City nvarchar(50) = NULL\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    SELECT l.LoanID, c.LastName, c.City, l.Amount, l.Status\n' +
            '    FROM Loans l\n' +
            '    JOIN Clients c ON c.ClientID = l.ClientID\n' +
            '    WHERE l.Status = @Status\n' +
            '      AND l.Amount >= @MinAmount\n' +
            '      AND (@City IS NULL OR c.City = @City)\n' +
            '    ORDER BY l.Amount DESC;\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'EXEC dbo.FindLoans @MinAmount = 5000000;\n' +
            'EXEC dbo.FindLoans @City = N\'Бишкек\', @Status = N\'Просрочен\';\n' +
            'EXEC dbo.FindLoans @City = N\'Нарын\', @MinAmount = 100000;',
          after: '<p>Одна процедура ответила на три разных вопроса. Попробуйте <code>EXEC dbo.FindLoans;</code> — вернутся все активные кредиты. А <code>@Status = NULL</code> не вернёт ничего: для статуса мы такой уловки не делали, а <code>= NULL</code> не бывает верным.</p>'
        },
        {
          t: 'text', title: 'Имена, порядок и поиск чужих процедур',
          html: '<ul><li><b>Пишите схему</b>: <code>dbo.FindLoans</code>, а не <code>FindLoans</code>. Серверу не придётся гадать, в какой схеме искать.</li>' +
            '<li><b>Не начинайте имя с <code>sp_</code></b>. Так называются системные процедуры, и однажды имя совпадёт. Хорошее имя — действие и предмет: <code>CloseAccount</code>, <code>FindLoans</code>.</li>' +
            '<li><b>Меняйте, а не пересоздавайте.</b> <code>ALTER</code> и <code>CREATE OR ALTER</code> сохраняют выданные права. После <code>DROP</code> и <code>CREATE</code> их придётся выдавать заново.</li>' +
            '<li><b>Удалить</b> — <code>DROP PROCEDURE IF EXISTS dbo.FindLoans;</code></li></ul>' +
            '<p>Посмотреть, что уже есть в базе:</p><table><tr><th>Вопрос</th><th>Команда</th></tr>' +
            '<tr><td>Какие есть процедуры?</td><td><code>SELECT name FROM sys.procedures</code></td></tr>' +
            '<tr><td>Какой у процедуры код?</td><td><code>EXEC sp_helptext \'dbo.FindLoans\'</code></td></tr>' +
            '<tr><td>Какие у неё параметры?</td><td><code>sys.parameters</code> или панель «Программирование» в SSMS</td></tr></table>' +
            '<div class="warn"><b>Создалась — не значит работает</b>Если в коде опечатка в имени таблицы, сервер всё равно создаст процедуру: вдруг таблица появится позже. Ошибка вылезет при первом вызове. Поэтому после <code>CREATE</code> сразу вызывайте.</div>'
        },
        {
          t: 'example', title: 'Изучить чужую процедуру',
          setup: 'CREATE PROCEDURE dbo.TopClients\n' +
            '    @Currency char(3) = \'KGS\',\n' +
            '    @N int = 3\n' +
            'AS\n' +
            'SELECT TOP (@N) ClientID, SUM(Balance) AS Total\n' +
            'FROM Accounts\n' +
            'WHERE Currency = @Currency\n' +
            'GROUP BY ClientID\n' +
            'ORDER BY Total DESC;',
          sql: 'SELECT name, create_date FROM sys.procedures;\n' +
            '\n' +
            'SELECT p.name, TYPE_NAME(p.system_type_id) AS type_name\n' +
            'FROM sys.parameters p\n' +
            'WHERE p.object_id = OBJECT_ID(\'dbo.TopClients\');\n' +
            '\n' +
            'EXEC sp_helptext \'dbo.TopClients\';\n' +
            '\n' +
            'EXEC dbo.TopClients @Currency = \'USD\';',
          after: '<p>В этой базе уже лежит чужая процедура. Четыре команды — и понятно, как её зовут, что она принимает, что внутри и что возвращает. Начинайте с этого, прежде чем писать свою: возможно, нужная уже есть.</p>'
        },
        {
          t: 'quiz', id: 'm22l1q1',
          q: '<p>Есть процедура <code>dbo.FindLoans</code> с параметрами <code>@Status = N\'Активен\'</code>, <code>@MinAmount = 0</code>, <code>@City = NULL</code>. Что вернёт <code>EXEC dbo.FindLoans N\'Ош\';</code>?</p>',
          options: [
            'Активные кредиты клиентов из Оша',
            'Ничего: значение попало в первый параметр — @Status',
            'Ошибку: не хватает параметров',
            'Все кредиты клиентов из Оша'
          ],
          answer: 1,
          explain: 'Без имени значения идут по порядку. «Ош» стал статусом, а кредитов со статусом «Ош» нет. Правильно: EXEC dbo.FindLoans @City = N\'Ош\';'
        },
        {
          t: 'order', id: 'm22l1q2',
          q: '<p>Нужно исправить отчёт, который лежит в процедуре. В каком порядке действовать?</p>',
          items: [
            'Посмотреть код: sp_helptext',
            'Сохранить старый текст в файл',
            'Исправить и выполнить CREATE OR ALTER PROCEDURE',
            'Вызвать процедуру и сверить результат',
            'Сообщить тем, кто ею пользуется'
          ],
          explain: 'Старой версии в базе не останется: сервер хранит только последнюю. Поэтому текст сначала сохраняют.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm22l1t1', title: 'Клиенты филиала', write: true,
          text: '<p>Создайте процедуру <code>dbo.BranchClients</code> с параметром <code>@BranchID int</code>. Она возвращает <code>ClientID</code>, <code>LastName</code>, <code>FirstName</code> и <code>Phone</code> клиентов этого филиала (<code>Clients.BranchID</code>).</p>',
          solution: 'CREATE OR ALTER PROCEDURE dbo.BranchClients\n' +
            '    @BranchID int\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    SELECT ClientID, LastName, FirstName, Phone\n' +
            '    FROM Clients\n' +
            '    WHERE BranchID = @BranchID;\n' +
            'END;',
          probe: [
            { sql: 'EXEC dbo.BranchClients 7;', msg: 'Вызов для филиала 7 вернул не то' },
            { sql: 'EXEC dbo.BranchClients @BranchID = 4;', msg: 'Вызов для филиала 4 вернул не то' },
            { sql: 'EXEC dbo.BranchClients 99;', msg: 'Для филиала, которого нет, должна вернуться пустая таблица' }
          ],
          hint: 'После AS — обычный SELECT, только вместо номера филиала стоит параметр.',
          wrong: [
            'CREATE PROCEDURE dbo.BranchClients @BranchID int AS SELECT ClientID, LastName, FirstName, Phone FROM Clients WHERE BranchID = 7;',
            'CREATE PROCEDURE dbo.BranchClients @ID int AS SELECT ClientID, LastName, FirstName, Phone FROM Clients WHERE BranchID = @ID;'
          ],
          alsoOk: [
            'CREATE PROC BranchClients (@BranchID int) AS SELECT c.ClientID, c.LastName, c.FirstName, c.Phone FROM dbo.Clients c WHERE c.BranchID = @BranchID ORDER BY c.LastName;'
          ]
        },
        {
          t: 'task', id: 'm22l1t2', title: 'Обычно — крупные и активные', write: true,
          text: '<p>Создайте процедуру <code>dbo.BigLoans</code> с двумя необязательными параметрами: <code>@MinAmount decimal(18, 2)</code>, по умолчанию 1 000 000, и <code>@Status nvarchar(20)</code>, по умолчанию «Активен». Она возвращает <code>LoanID</code>, <code>ClientID</code>, <code>Amount</code> кредитов с этим статусом и суммой не меньше указанной.</p>',
          solution: 'CREATE OR ALTER PROCEDURE dbo.BigLoans\n' +
            '    @MinAmount decimal(18, 2) = 1000000,\n' +
            '    @Status nvarchar(20) = N\'Активен\'\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    SELECT LoanID, ClientID, Amount\n' +
            '    FROM Loans\n' +
            '    WHERE Status = @Status AND Amount >= @MinAmount;\n' +
            'END;',
          probe: [
            { sql: 'EXEC dbo.BigLoans;', msg: 'Вызов без параметров должен вернуть активные кредиты от миллиона' },
            'EXEC dbo.BigLoans @MinAmount = 5000000;',
            'EXEC dbo.BigLoans @Status = N\'Погашен\';',
            'EXEC dbo.BigLoans 100000, N\'Просрочен\';'
          ],
          hint: 'Значение по умолчанию пишут сразу после типа: @Имя тип = значение.',
          wrong: [
            'CREATE PROCEDURE dbo.BigLoans @MinAmount decimal(18, 2), @Status nvarchar(20) AS SELECT LoanID, ClientID, Amount FROM Loans WHERE Status = @Status AND Amount >= @MinAmount;',
            'CREATE PROCEDURE dbo.BigLoans @MinAmount decimal(18, 2) = 1000000, @Status nvarchar(20) = N\'Активен\' AS SELECT LoanID, ClientID, Amount FROM Loans WHERE Status = @Status AND Amount > @MinAmount;'
          ],
          alsoOk: [
            'CREATE PROC dbo.BigLoans @MinAmount decimal(18, 2) = 1000000.00, @Status nvarchar(20) = N\'Активен\' AS BEGIN SELECT LoanID, ClientID, Amount FROM Loans WHERE Amount >= @MinAmount AND Status = @Status ORDER BY Amount DESC; END'
          ]
        },
        {
          t: 'task', id: 'm22l1t3', title: 'Поиск с пустыми полями', write: true,
          text: '<p>На форме поиска два поля: город и тип клиента. Любое можно оставить пустым. Создайте процедуру <code>dbo.FindClients</code> с параметрами <code>@City nvarchar(50) = NULL</code> и <code>@ClientType nvarchar(20) = NULL</code>. Если параметр равен NULL, по нему не фильтруют. Столбцы: <code>ClientID</code>, <code>LastName</code>, <code>City</code>, <code>ClientType</code>.</p>',
          solution: 'CREATE OR ALTER PROCEDURE dbo.FindClients\n' +
            '    @City nvarchar(50) = NULL,\n' +
            '    @ClientType nvarchar(20) = NULL\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    SELECT ClientID, LastName, City, ClientType\n' +
            '    FROM Clients\n' +
            '    WHERE (@City IS NULL OR City = @City)\n' +
            '      AND (@ClientType IS NULL OR ClientType = @ClientType);\n' +
            'END;',
          probe: [
            { sql: 'EXEC dbo.FindClients;', msg: 'Без параметров должны вернуться все клиенты' },
            { sql: 'EXEC dbo.FindClients @City = N\'Ош\';', msg: 'Указан только город — тип не должен ничего отсекать' },
            { sql: 'EXEC dbo.FindClients @ClientType = N\'ИП\';', msg: 'Указан только тип — город не должен ничего отсекать' },
            'EXEC dbo.FindClients @City = N\'Кант\', @ClientType = N\'ИП\';'
          ],
          hint: 'На каждый параметр — пара в скобках: (@City IS NULL OR City = @City).',
          explain: 'Без скобок AND и OR перепутались бы: AND выполняется раньше OR.',
          wrong: [
            'CREATE PROCEDURE dbo.FindClients @City nvarchar(50) = NULL, @ClientType nvarchar(20) = NULL AS SELECT ClientID, LastName, City, ClientType FROM Clients WHERE City = @City AND ClientType = @ClientType;',
            'CREATE PROCEDURE dbo.FindClients @City nvarchar(50) = NULL, @ClientType nvarchar(20) = NULL AS SELECT ClientID, LastName, City, ClientType FROM Clients WHERE @City IS NULL OR City = @City AND @ClientType IS NULL OR ClientType = @ClientType;'
          ],
          alsoOk: [
            'CREATE PROCEDURE dbo.FindClients @City nvarchar(50) = NULL, @ClientType nvarchar(20) = NULL AS SELECT ClientID, LastName, City, ClientType FROM Clients WHERE City = ISNULL(@City, City) AND ClientType = COALESCE(@ClientType, ClientType);'
          ]
        },
        {
          t: 'task', id: 'm22l1t4', title: 'Сменить телефон', write: true,
          text: '<p>Создайте процедуру <code>dbo.ChangePhone</code> с параметрами <code>@ClientID int</code> и <code>@Phone nvarchar(20)</code>. Она записывает новый телефон <b>этому</b> клиенту в <code>Clients.Phone</code>. Выводить ничего не нужно.</p>',
          solution: 'CREATE OR ALTER PROCEDURE dbo.ChangePhone\n' +
            '    @ClientID int,\n' +
            '    @Phone nvarchar(20)\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    UPDATE Clients\n' +
            '    SET Phone = @Phone\n' +
            '    WHERE ClientID = @ClientID;\n' +
            'END;',
          probe: [
            'EXEC dbo.ChangePhone 5, N\'+996555000111\';',
            { sql: 'SELECT ClientID, Phone FROM Clients WHERE ClientID BETWEEN 1 AND 10', msg: 'После вызова для клиента 5 телефон должен измениться только у него' },
            'EXEC dbo.ChangePhone @Phone = N\'+996700222333\', @ClientID = 9;',
            'SELECT ClientID, Phone FROM Clients WHERE ClientID BETWEEN 1 AND 10'
          ],
          explain: 'Процедура с UPDATE без WHERE опаснее одиночной команды: её будут вызывать снова и снова.',
          wrong: [
            'CREATE PROCEDURE dbo.ChangePhone @ClientID int, @Phone nvarchar(20) AS UPDATE Clients SET Phone = @Phone;',
            'CREATE PROCEDURE dbo.ChangePhone @ClientID int, @Phone nvarchar(5) AS UPDATE Clients SET Phone = @Phone WHERE ClientID = @ClientID;'
          ],
          alsoOk: ['CREATE PROC dbo.ChangePhone (@ClientID int, @Phone nvarchar(20)) AS UPDATE c SET c.Phone = @Phone FROM Clients c WHERE c.ClientID = @ClientID;']
        },
        {
          t: 'quiz', id: 'm22l1t5',
          q: '<p>Чем процедура лучше файла со скриптом, который рассылают по почте?</p>',
          options: ['Она всегда выполняется быстрее', 'Код один на всех: исправили в базе — у всех новая версия', 'Она не может сломать данные', 'В ней не нужен WHERE'],
          answer: 1,
          explain: 'Скорость у того же запроса такая же, и ошибиться в процедуре тоже можно. Главное — одна версия и понятный вызов по имени.'
        }
      ]
    },
    {
      id: 'm22l2', title: 'Вернуть ответ: OUTPUT, RETURN и списки', minutes: 18,
      steps: [
        {
          t: 'text', title: 'Четыре способа ответить',
          html: '<p>Процедуру вызывают не только люди, которые смотрят на таблицу. Её вызывают программы и другие процедуры, и ответ им нужен в переменную: новый номер заявки, сумма долга, «получилось или нет».</p>' +
            '<table><tr><th>Способ</th><th>Что возвращает</th><th>Когда</th></tr>' +
            '<tr><td><code>SELECT</code></td><td>таблицу</td><td>отчёт, список</td></tr>' +
            '<tr><td>параметр <code>OUTPUT</code></td><td>одно значение любого типа, таких параметров может быть несколько</td><td>сумма, новый номер, дата</td></tr>' +
            '<tr><td><code>RETURN</code></td><td>одно целое число</td><td>код: 0 — получилось, другое число — почему нет</td></tr>' +
            '<tr><td><code>THROW</code></td><td>ошибку</td><td>продолжать нельзя</td></tr></table>' +
            '<p>Параметр объявляют со словом <code>OUTPUT</code>, внутри процедуры в него кладут значение. При вызове нужна <b>переменная</b> и <b>снова слово OUTPUT</b>:</p>' +
            '<pre class="sql">DECLARE @Total decimal(18, 2);\nEXEC dbo.ClientTotal @ClientID = 7, @Total = @Total OUTPUT;\nSELECT @Total;</pre>'
        },
        {
          t: 'example', title: 'Два ответа через OUTPUT', write: true,
          sql: 'CREATE OR ALTER PROCEDURE dbo.ClientTotal\n' +
            '    @ClientID int,\n' +
            '    @Total decimal(18, 2) OUTPUT,\n' +
            '    @Cnt int OUTPUT\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    SELECT @Total = ISNULL(SUM(Balance), 0), @Cnt = COUNT(*)\n' +
            '    FROM Accounts\n' +
            '    WHERE ClientID = @ClientID AND Currency = \'KGS\';\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'DECLARE @Sum decimal(18, 2), @N int;\n' +
            'EXEC dbo.ClientTotal @ClientID = 7, @Total = @Sum OUTPUT, @Cnt = @N OUTPUT;\n' +
            '\n' +
            'SELECT @Sum AS TotalKGS, @N AS Accounts;',
          after: '<p>Процедура ничего не вывела — ответ пришёл в переменные, и с ним можно работать дальше. Уберите слово <code>OUTPUT</code> в строке с <code>EXEC</code> у <code>@Sum</code>: ошибки не будет, но в переменной останется <code>NULL</code>. Сервер решит, что ответ вам не нужен.</p>' +
            '<p>Слева от знака равно — имя параметра внутри процедуры, справа — ваша переменная.</p>'
        },
        {
          t: 'example', title: 'Новый номер строки', write: true,
          setup: 'CREATE TABLE Requests (\n' +
            '    RequestID int IDENTITY(100, 1) PRIMARY KEY,\n' +
            '    ClientID int NOT NULL,\n' +
            '    Topic nvarchar(100) NOT NULL\n' +
            ');',
          html: '<p>Самый частый случай для <code>OUTPUT</code>. Номер заявке даёт база (<code>IDENTITY</code>), а программе надо показать его клиенту. Номер последней вставленной строки отдаёт <code>SCOPE_IDENTITY()</code>.</p>',
          sql: 'CREATE OR ALTER PROCEDURE dbo.AddRequest\n' +
            '    @ClientID int,\n' +
            '    @Topic nvarchar(100),\n' +
            '    @RequestID int OUTPUT\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    INSERT INTO Requests (ClientID, Topic) VALUES (@ClientID, @Topic);\n' +
            '    SET @RequestID = SCOPE_IDENTITY();\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'DECLARE @ID int;\n' +
            'EXEC dbo.AddRequest 15, N\'Потеряна карта\', @ID OUTPUT;\n' +
            'PRINT CONCAT(N\'Ваша заявка № \', @ID);\n' +
            '\n' +
            'EXEC dbo.AddRequest 22, N\'Справка о счёте\', @ID OUTPUT;\n' +
            'PRINT CONCAT(N\'Ваша заявка № \', @ID);\n' +
            '\n' +
            'SELECT * FROM Requests;',
          after: '<p>Искать новый номер через <code>SELECT MAX(RequestID)</code> нельзя: пока вы ищете, кто-то другой добавит свою заявку, и клиент получит чужой номер.</p>'
        },
        {
          t: 'example', title: 'Код ответа через RETURN', write: true,
          sql: 'CREATE OR ALTER PROCEDURE dbo.ChangeCity\n' +
            '    @ClientID int,\n' +
            '    @City nvarchar(50)\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    IF NOT EXISTS (SELECT 1 FROM Clients WHERE ClientID = @ClientID)\n' +
            '        RETURN 1;          -- клиента нет, дальше не идём\n' +
            '\n' +
            '    UPDATE Clients SET City = @City WHERE ClientID = @ClientID;\n' +
            '    RETURN 0;              -- всё получилось\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'DECLARE @Code int;\n' +
            'EXEC @Code = dbo.ChangeCity 5, N\'Талас\';\n' +
            'SELECT @Code AS FirstCall;\n' +
            '\n' +
            'EXEC @Code = dbo.ChangeCity 9999, N\'Талас\';\n' +
            'SELECT @Code AS SecondCall;',
          after: '<p><code>RETURN</code> сразу выходит из процедуры: всё, что ниже, не выполнится. Вернуть можно только целое число. Если <code>RETURN</code> нет, процедура вернёт 0.</p>' +
            '<div class="note"><b>Код или ошибка?</b> Код легко не заметить: кто-то напишет <code>EXEC</code> без <code>@Code =</code> и не узнает о неудаче. Если продолжать нельзя — вызывайте <code>THROW</code>. Коды оставьте для обычных исходов: «уже закрыт», «нечего менять».</div>'
        },
        {
          t: 'example', title: 'Сложить ответ процедуры в таблицу',
          setup: 'CREATE PROCEDURE dbo.BranchTotals\n' +
            'AS\n' +
            'SELECT b.BranchID, b.BranchName, COUNT(c.ClientID) AS Clients\n' +
            'FROM Branches b\n' +
            'LEFT JOIN Clients c ON c.BranchID = b.BranchID\n' +
            'GROUP BY b.BranchID, b.BranchName;',
          html: '<p>Чужая процедура выводит таблицу, а вам нужна её часть или соединение с другой таблицей. Написать <code>SELECT * FROM EXEC …</code> нельзя. Зато можно вставить результат в подготовленную таблицу: <code>INSERT … EXEC</code>.</p>',
          sql: 'CREATE TABLE #t (BranchID int, BranchName nvarchar(100), Clients int);\n' +
            '\n' +
            'INSERT INTO #t (BranchID, BranchName, Clients)\n' +
            'EXEC dbo.BranchTotals;\n' +
            '\n' +
            'SELECT BranchName, Clients\n' +
            'FROM #t\n' +
            'WHERE Clients < 15\n' +
            'ORDER BY Clients;',
          after: '<p>Столбцов в таблице должно быть столько же, сколько в ответе процедуры, и типы должны подходить. Одно ограничение неприятное: если внутри вызванной процедуры уже есть свой <code>INSERT … EXEC</code>, сервер откажет с ошибкой 8164 — вкладывать их нельзя.</p>'
        },
        {
          t: 'text', title: 'Передать сразу список',
          html: '<p>Начальник прислал восемь номеров клиентов. Вызывать процедуру восемь раз? Делать восемь параметров? Для списка есть <b>табличный параметр</b> (table-valued parameter): в процедуру передают целую таблицу.</p>' +
            '<pre class="sql">CREATE TYPE dbo.IdList AS TABLE (ID int NOT NULL PRIMARY KEY);   -- 1. тип: какие столбцы\nGO\nCREATE OR ALTER PROCEDURE dbo.ClientsByList\n    @List dbo.IdList READONLY                                    -- 2. параметр этого типа\nAS …\nGO\nDECLARE @Ids dbo.IdList;                                         -- 3. переменная\nINSERT INTO @Ids VALUES (4), (15), (26);                         --    наполнить\nEXEC dbo.ClientsByList @List = @Ids;                             -- 4. передать</pre>' +
            '<ul><li>Тип создают один раз, он хранится в базе. Один <code>IdList</code> подойдёт десяткам процедур.</li>' +
            '<li><code>READONLY</code> обязателен: внутри процедуры список можно только читать.</li>' +
            '<li>Внутри это обычная таблица: с ней делают <code>JOIN</code>.</li></ul>'
        },
        {
          t: 'example', title: 'Список клиентов одним параметром', write: true,
          sql: 'CREATE TYPE dbo.IdList AS TABLE (ID int NOT NULL PRIMARY KEY);\n' +
            'GO\n' +
            'CREATE OR ALTER PROCEDURE dbo.ClientsByList\n' +
            '    @List dbo.IdList READONLY\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    SELECT c.ClientID, c.LastName, c.City, COUNT(l.LoanID) AS Loans\n' +
            '    FROM @List x\n' +
            '    JOIN Clients c ON c.ClientID = x.ID\n' +
            '    LEFT JOIN Loans l ON l.ClientID = c.ClientID\n' +
            '    GROUP BY c.ClientID, c.LastName, c.City;\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'DECLARE @Ids dbo.IdList;\n' +
            'INSERT INTO @Ids VALUES (4), (15), (26);\n' +
            'EXEC dbo.ClientsByList @List = @Ids;',
          after: '<p>Наполнить список можно и запросом: <code>INSERT INTO @Ids SELECT ClientID FROM Clients WHERE City = N\'Талас\'</code>. Попробуйте. Программы на C# и Java тоже умеют передавать такой параметр — это быстрее, чем вызывать процедуру на каждую строку.</p>'
        },
        {
          t: 'quiz', id: 'm22l2q1',
          q: '<p>Процедура <code>dbo.P</code> кладёт 100 в параметр <code>@x int OUTPUT</code>. Что выведет скрипт?</p>' +
            '<pre class="sql">DECLARE @r int = 5;\nEXEC dbo.P @x = @r;\nSELECT @r;</pre>',
          options: ['100', '5', 'NULL', 'Ошибку'],
          answer: 1,
          explain: 'В вызове нет слова OUTPUT, поэтому ответ назад не вернулся и переменная сохранила прежнее значение. Ошибки при этом нет — тем и опасно.'
        },
        {
          t: 'quiz', id: 'm22l2q2',
          q: '<p>Процедура должна вернуть программе дату следующего платежа. Что выбрать?</p>',
          options: ['RETURN @NextDate', 'Параметр @NextDate date OUTPUT', 'PRINT @NextDate', 'THROW с датой в тексте'],
          answer: 1,
          explain: 'RETURN возвращает только целое число, а PRINT — сообщение для человека, которое программа не прочитает. Для одного значения любого типа есть OUTPUT.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm22l2t1', title: 'Долг клиента', write: true,
          text: '<p>Создайте процедуру <code>dbo.ClientDebt</code> с параметрами <code>@ClientID int</code> и <code>@Total decimal(18, 2) OUTPUT</code>. В <code>@Total</code> она кладёт сумму (<code>Amount</code>) кредитов клиента в статусах «Активен» и «Просрочен». Если таких кредитов нет, должен вернуться <b>0</b>, а не NULL.</p>',
          solution: 'CREATE OR ALTER PROCEDURE dbo.ClientDebt\n' +
            '    @ClientID int,\n' +
            '    @Total decimal(18, 2) OUTPUT\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    SET @Total = (\n' +
            '        SELECT ISNULL(SUM(Amount), 0)\n' +
            '        FROM Loans\n' +
            '        WHERE ClientID = @ClientID AND Status IN (N\'Активен\', N\'Просрочен\'));\n' +
            'END;',
          probe: [
            { sql: 'DECLARE @t decimal(18, 2); EXEC dbo.ClientDebt 4, @t OUTPUT; SELECT @t AS Total;', msg: 'Для клиента 4 вернулась не та сумма' },
            {
              sql: 'DECLARE @t decimal(18, 2); EXEC dbo.ClientDebt @ClientID = 10, @Total = @t OUTPUT; SELECT @t AS Total;',
              msg: 'У клиента 10 есть только погашенный кредит — должен вернуться 0'
            },
            { sql: 'DECLARE @t decimal(18, 2); EXEC dbo.ClientDebt 1, @t OUTPUT; SELECT @t AS Total;', msg: 'У клиента 1 кредитов нет — должен вернуться 0' }
          ],
          hint: 'SUM по пустому набору — это NULL. Замените его нулём через ISNULL.',
          wrong: [
            'CREATE PROCEDURE dbo.ClientDebt @ClientID int, @Total decimal(18, 2) OUTPUT AS SET @Total = (SELECT SUM(Amount) FROM Loans WHERE ClientID = @ClientID AND Status IN (N\'Активен\', N\'Просрочен\'));',
            'CREATE PROCEDURE dbo.ClientDebt @ClientID int, @Total decimal(18, 2) OUTPUT AS SET @Total = (SELECT ISNULL(SUM(Amount), 0) FROM Loans WHERE ClientID = @ClientID);',
            'CREATE PROCEDURE dbo.ClientDebt @ClientID int, @Total decimal(18, 2) OUTPUT AS SELECT ISNULL(SUM(Amount), 0) FROM Loans WHERE ClientID = @ClientID AND Status IN (N\'Активен\', N\'Просрочен\');'
          ],
          alsoOk: [
            'CREATE PROC dbo.ClientDebt @ClientID int, @Total decimal(18, 2) OUT AS BEGIN SELECT @Total = SUM(Amount) FROM Loans WHERE ClientID = @ClientID AND Status <> N\'Погашен\'; IF @Total IS NULL SET @Total = 0; END'
          ]
        },
        {
          t: 'task', id: 'm22l2t2', title: 'Закрыть счёт', write: true,
          text: '<p>Создайте процедуру <code>dbo.CloseAccount</code> с параметрами <code>@AccountID int</code> и <code>@CloseDate date</code>. Она ставит счёту <code>CloseDate</code> и возвращает через <code>RETURN</code> код:</p>' +
            '<ul><li><b>1</b> — счёта с таким номером нет;</li>' +
            '<li><b>2</b> — на счёте есть деньги (<code>Balance</code> не ноль), закрывать нельзя;</li>' +
            '<li><b>0</b> — счёт закрыт.</li></ul><p>В случаях 1 и 2 ничего не меняется.</p>',
          solution: 'CREATE OR ALTER PROCEDURE dbo.CloseAccount\n' +
            '    @AccountID int,\n' +
            '    @CloseDate date\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    IF NOT EXISTS (SELECT 1 FROM Accounts WHERE AccountID = @AccountID)\n' +
            '        RETURN 1;\n' +
            '\n' +
            '    IF (SELECT Balance FROM Accounts WHERE AccountID = @AccountID) <> 0\n' +
            '        RETURN 2;\n' +
            '\n' +
            '    UPDATE Accounts SET CloseDate = @CloseDate WHERE AccountID = @AccountID;\n' +
            '    RETURN 0;\n' +
            'END;',
          probe: [
            { sql: 'DECLARE @r int; EXEC @r = dbo.CloseAccount 1005, \'20261101\'; SELECT @r AS Code;', msg: 'Счёт 1005 пуст — его можно закрыть, код 0' },
            { sql: 'DECLARE @r int; EXEC @r = dbo.CloseAccount 1001, \'20261101\'; SELECT @r AS Code;', msg: 'На счёте 1001 есть деньги — нужен код 2' },
            { sql: 'DECLARE @r int; EXEC @r = dbo.CloseAccount 77, \'20261101\'; SELECT @r AS Code;', msg: 'Счёта 77 нет — нужен код 1' },
            'SELECT AccountID, CloseDate FROM Accounts WHERE AccountID < 1015'
          ],
          hint: 'RETURN сразу выходит из процедуры, поэтому после каждой проверки ELSE не нужен.',
          wrong: [
            'CREATE PROCEDURE dbo.CloseAccount @AccountID int, @CloseDate date AS UPDATE Accounts SET CloseDate = @CloseDate WHERE AccountID = @AccountID; IF @@ROWCOUNT = 0 RETURN 1; IF (SELECT Balance FROM Accounts WHERE AccountID = @AccountID) <> 0 RETURN 2; RETURN 0;'
          ],
          alsoOk: [
            'CREATE PROC dbo.CloseAccount @AccountID int, @CloseDate date AS BEGIN SET NOCOUNT ON; UPDATE Accounts SET CloseDate = @CloseDate WHERE AccountID = @AccountID AND Balance = 0; IF @@ROWCOUNT = 1 RETURN 0; IF EXISTS (SELECT 1 FROM Accounts WHERE AccountID = @AccountID) RETURN 2; RETURN 1; END'
          ]
        },
        {
          t: 'task', id: 'm22l2t3', title: 'Взять из ответа только нужное', write: true,
          setup: 'CREATE TABLE BigBranches (\n' +
            '    BranchID int NOT NULL,\n' +
            '    Clients int NOT NULL\n' +
            ');\n' +
            'GO\n' +
            'CREATE PROCEDURE dbo.BranchTotals\n' +
            'AS\n' +
            'SELECT b.BranchID, COUNT(c.ClientID) AS Clients\n' +
            'FROM Branches b\n' +
            'LEFT JOIN Clients c ON c.BranchID = b.BranchID\n' +
            'GROUP BY b.BranchID;',
          text: '<p>В базе уже есть процедура <code>dbo.BranchTotals</code>. Она возвращает номер филиала и число его клиентов — по всем филиалам. Вызовите её и занесите в таблицу <code>BigBranches</code> (<code>BranchID</code>, <code>Clients</code>) только филиалы, где клиентов <b>больше 40</b>. Саму процедуру не меняйте и расчёт не переписывайте.</p>',
          solution: 'CREATE TABLE #t (BranchID int, Clients int);\n' +
            '\n' +
            'INSERT INTO #t (BranchID, Clients)\n' +
            'EXEC dbo.BranchTotals;\n' +
            '\n' +
            'INSERT INTO BigBranches (BranchID, Clients)\n' +
            'SELECT BranchID, Clients\n' +
            'FROM #t\n' +
            'WHERE Clients > 40;',
          probe: 'SELECT BranchID, Clients FROM BigBranches',
          check: { require: [['EXEC(UTE)?\\s+(dbo\\.)?BranchTotals', 'Вызовите процедуру dbo.BranchTotals.']] },
          hint: 'Сначала весь ответ — во временную таблицу через INSERT … EXEC, потом из неё — нужные строки.',
          wrong: ['INSERT INTO BigBranches (BranchID, Clients) EXEC dbo.BranchTotals;'],
          alsoOk: [
            'INSERT INTO BigBranches (BranchID, Clients) EXEC dbo.BranchTotals; DELETE FROM BigBranches WHERE Clients <= 40;',
            'DECLARE @t TABLE (ID int, N int); INSERT INTO @t EXEC dbo.BranchTotals; INSERT INTO BigBranches SELECT ID, N FROM @t WHERE N > 40;'
          ]
        },
        {
          t: 'task', id: 'm22l2t4', title: 'Кредиты по списку клиентов', write: true,
          setup: 'CREATE TYPE dbo.IdList AS TABLE (ID int NOT NULL PRIMARY KEY);',
          text: '<p>В базе уже есть тип <code>dbo.IdList</code> — таблица с одним столбцом <code>ID</code>. Создайте процедуру <code>dbo.LoansByClients</code> с параметром <code>@Clients</code> этого типа. Она возвращает <code>LoanID</code>, <code>ClientID</code>, <code>Amount</code>, <code>Status</code> кредитов всех клиентов из списка.</p>',
          solution: 'CREATE OR ALTER PROCEDURE dbo.LoansByClients\n' +
            '    @Clients dbo.IdList READONLY\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    SELECT l.LoanID, l.ClientID, l.Amount, l.Status\n' +
            '    FROM Loans l\n' +
            '    JOIN @Clients x ON x.ID = l.ClientID;\n' +
            'END;',
          probe: [
            { sql: 'DECLARE @x dbo.IdList; INSERT INTO @x VALUES (2), (4), (26), (1); EXEC dbo.LoansByClients @x;', msg: 'Для списка из четырёх клиентов вернулось не то' },
            { sql: 'DECLARE @x dbo.IdList; EXEC dbo.LoansByClients @Clients = @x;', msg: 'Для пустого списка должна вернуться пустая таблица' }
          ],
          hint: 'После типа нужно слово READONLY. Внутри процедуры параметр — это таблица для JOIN или IN.',
          wrong: [
            'CREATE PROCEDURE dbo.LoansByClients @Clients dbo.IdList AS SELECT l.LoanID, l.ClientID, l.Amount, l.Status FROM Loans l JOIN @Clients x ON x.ID = l.ClientID;',
            'CREATE PROCEDURE dbo.LoansByClients @Clients dbo.IdList READONLY AS SELECT LoanID, ClientID, Amount, Status FROM Loans WHERE ClientID = (SELECT MIN(ID) FROM @Clients);'
          ],
          alsoOk: [
            'CREATE PROC dbo.LoansByClients @Clients dbo.IdList READONLY AS SELECT LoanID, ClientID, Amount, Status FROM Loans WHERE ClientID IN (SELECT ID FROM @Clients);'
          ]
        },
        {
          t: 'quiz', id: 'm22l2t5',
          q: '<p>Почему новый номер строки берут из <code>SCOPE_IDENTITY()</code>, а не из <code>SELECT MAX(ID)</code>?</p>',
          options: [
            'MAX работает только с датами',
            'Между вставкой и чтением другой пользователь мог добавить свою строку, и MAX вернёт её номер',
            'SCOPE_IDENTITY() возвращает и текст строки',
            'MAX нельзя писать в процедуре'
          ],
          answer: 1,
          explain: 'SCOPE_IDENTITY() отдаёт номер, который получила ваша строка в этой же процедуре. Чужие вставки на него не влияют.'
        }
      ]
    },
    {
      id: 'm22l3', title: 'Надёжная процедура', minutes: 20,
      steps: [
        {
          t: 'text', title: 'Процедура, которой доверяют деньги',
          html: '<p>Скрипт для себя вы перезапустите, если что-то пойдёт не так. Процедуру вызывает касса сто раз в день, и рядом с ней никто не сидит. Поэтому сначала спросите себя: <b>что может пойти не так?</b></p>' +
            '<table><tr><th>Беда</th><th>Защита</th></tr>' +
            '<tr><td>передали ноль, минус или пустое значение</td><td>проверка в начале и <code>THROW</code></td></tr>' +
            '<tr><td>счёта с таким номером нет</td><td>посмотреть <code>@@ROWCOUNT</code> после <code>UPDATE</code></td></tr>' +
            '<tr><td>второй шаг упал, первый уже выполнен</td><td>транзакция</td></tr>' +
            '<tr><td>деньги кончились, пока мы проверяли</td><td>условие прямо в <code>UPDATE</code></td></tr>' +
            '<tr><td>ошибка случилась, а программа не узнала</td><td><code>THROW</code> в конце <code>CATCH</code></td></tr></table>' +
            '<p>Почти все надёжные процедуры построены по одному шаблону. Сохраните его себе:</p>' +
            '<pre class="sql">CREATE OR ALTER PROCEDURE dbo.Имя @Параметры …\nAS\nBEGIN\n    SET NOCOUNT, XACT_ABORT ON;\n\n    -- 1. Проверить параметры: THROW 50001, …\n\n    BEGIN TRY\n        BEGIN TRANSACTION;\n        -- 2. Все изменения\n        COMMIT;\n    END TRY\n    BEGIN CATCH\n        IF @@TRANCOUNT > 0 ROLLBACK;\n        -- 3. Записать в журнал, если он есть\n        THROW;\n    END CATCH;\nEND;</pre>' +
            '<p><code>SET XACT_ABORT ON</code> говорит серверу: любая ошибка отменяет транзакцию целиком. Это страховка на случай, когда до <code>CATCH</code> дело не дойдёт: например, программа устала ждать и отключилась.</p>'
        },
        {
          t: 'example', title: 'Перевод между счетами', write: true,
          setup: 'CREATE TABLE Transfers (\n' +
            '    TransferID int IDENTITY(1, 1) PRIMARY KEY,\n' +
            '    FromID int NOT NULL,\n' +
            '    ToID int NOT NULL,\n' +
            '    Amount decimal(18, 2) NOT NULL\n' +
            ');',
          sql: 'CREATE OR ALTER PROCEDURE dbo.MoveMoney\n' +
            '    @FromID int, @ToID int, @Amount decimal(18, 2)\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT, XACT_ABORT ON;\n' +
            '\n' +
            '    IF @Amount IS NULL OR @Amount <= 0\n' +
            '        THROW 50001, N\'Сумма должна быть больше нуля\', 1;\n' +
            '\n' +
            '    BEGIN TRY\n' +
            '        BEGIN TRANSACTION;\n' +
            '\n' +
            '        UPDATE Accounts SET Balance -= @Amount\n' +
            '        WHERE AccountID = @FromID AND Balance >= @Amount;\n' +
            '        IF @@ROWCOUNT = 0\n' +
            '            THROW 50002, N\'Счёта нет или на нём не хватает денег\', 1;\n' +
            '\n' +
            '        UPDATE Accounts SET Balance += @Amount\n' +
            '        WHERE AccountID = @ToID;\n' +
            '        IF @@ROWCOUNT = 0\n' +
            '            THROW 50003, N\'Счёт получателя не найден\', 1;\n' +
            '\n' +
            '        INSERT INTO Transfers (FromID, ToID, Amount)\n' +
            '        VALUES (@FromID, @ToID, @Amount);\n' +
            '\n' +
            '        COMMIT;\n' +
            '    END TRY\n' +
            '    BEGIN CATCH\n' +
            '        IF @@TRANCOUNT > 0 ROLLBACK;\n' +
            '        THROW;\n' +
            '    END CATCH;\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'EXEC dbo.MoveMoney @FromID = 1001, @ToID = 1002, @Amount = 5000;\n' +
            '\n' +
            'SELECT AccountID, Balance FROM Accounts WHERE AccountID IN (1001, 1002);\n' +
            'SELECT * FROM Transfers;',
          after: '<p>Прочитайте процедуру сверху вниз: проверка суммы → списание → зачисление → запись в журнал переводов → <code>COMMIT</code>. Три изменения, и все внутри одной транзакции.</p>' +
            '<p>Проверку суммы мы сделали <b>до</b> <code>BEGIN TRANSACTION</code>. Пока транзакция открыта, строки заблокированы, и чем она короче, тем меньше ждут остальные.</p>'
        },
        {
          t: 'example', title: 'Получателя нет', write: true,
          expectError: true,
          setup: 'CREATE TABLE Transfers (\n' +
            '    TransferID int IDENTITY(1, 1) PRIMARY KEY,\n' +
            '    FromID int NOT NULL,\n' +
            '    ToID int NOT NULL,\n' +
            '    Amount decimal(18, 2) NOT NULL\n' +
            ');\n' +
            'GO\n' +
            'CREATE OR ALTER PROCEDURE dbo.MoveMoney\n' +
            '    @FromID int, @ToID int, @Amount decimal(18, 2)\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT, XACT_ABORT ON;\n' +
            '\n' +
            '    IF @Amount IS NULL OR @Amount <= 0\n' +
            '        THROW 50001, N\'Сумма должна быть больше нуля\', 1;\n' +
            '\n' +
            '    BEGIN TRY\n' +
            '        BEGIN TRANSACTION;\n' +
            '\n' +
            '        UPDATE Accounts SET Balance -= @Amount\n' +
            '        WHERE AccountID = @FromID AND Balance >= @Amount;\n' +
            '        IF @@ROWCOUNT = 0\n' +
            '            THROW 50002, N\'Счёта нет или на нём не хватает денег\', 1;\n' +
            '\n' +
            '        UPDATE Accounts SET Balance += @Amount\n' +
            '        WHERE AccountID = @ToID;\n' +
            '        IF @@ROWCOUNT = 0\n' +
            '            THROW 50003, N\'Счёт получателя не найден\', 1;\n' +
            '\n' +
            '        INSERT INTO Transfers (FromID, ToID, Amount)\n' +
            '        VALUES (@FromID, @ToID, @Amount);\n' +
            '\n' +
            '        COMMIT;\n' +
            '    END TRY\n' +
            '    BEGIN CATCH\n' +
            '        IF @@TRANCOUNT > 0 ROLLBACK;\n' +
            '        THROW;\n' +
            '    END CATCH;\n' +
            'END;',
          html: '<p>Процедура из прошлого шага уже лежит в базе. Отправим деньги на счёт, которого нет. Списание к этому моменту уже выполнено.</p>',
          sql: 'EXEC dbo.MoveMoney @FromID = 1001, @ToID = 99999, @Amount = 5000;\n' +
            'GO\n' +
            '\n' +
            'SELECT AccountID, Balance FROM Accounts WHERE AccountID = 1001;\n' +
            'SELECT COUNT(*) AS Transfers FROM Transfers;',
          after: '<p>Программа получила ошибку 50003, а остаток счёта 1001 прежний: <code>ROLLBACK</code> вернул списанное. Попробуйте другие беды: сумму <code>-5</code>, сумму <code>1000000</code>, счёт отправителя <code>5</code>.</p>'
        },
        {
          t: 'text', title: 'Почему условие стоит внутри UPDATE',
          html: '<p>Кажется, проще сначала проверить остаток, а потом списать:</p>' +
            '<pre class="sql">IF (SELECT Balance FROM Accounts WHERE AccountID = @FromID) >= @Amount\n    UPDATE Accounts SET Balance -= @Amount WHERE AccountID = @FromID;</pre>' +
            '<p>На счёте 1 000. В один и тот же миг два кассира снимают по 800. Оба прочитали 1 000, оба решили «хватает», оба списали. Остаток — минус 600.</p>' +
            '<p>Надёжнее проверять и менять <b>одной командой</b>. Второй кассир подождёт первого, увидит уже 200 и ничего не спишет:</p>' +
            '<pre class="sql">UPDATE Accounts SET Balance -= @Amount\nWHERE AccountID = @FromID AND Balance >= @Amount;\n\nIF @@ROWCOUNT = 0\n    THROW 50002, N\'Счёта нет или на нём не хватает денег\', 1;</pre>' +
            '<p><code>@@ROWCOUNT</code> — сколько строк изменила <b>последняя</b> команда. Читайте его сразу. Стоит вставить между ними хоть одну команду, даже <code>SET @x = 1</code>, и там окажется уже другое число.</p>' +
            '<div class="tip"><b>Правило, а не надежда</b>Если остаток не может быть отрицательным, пусть это знает сама таблица: ограничение <code>CHECK (Balance >= 0)</code> из модуля 19 сработает, даже если в какой-то процедуре забыли проверку.</div>'
        },
        {
          t: 'example', title: 'Журнал ошибок', write: true,
          setup: 'CREATE TABLE ErrorLog (\n' +
            '    ErrorID int IDENTITY(1, 1) PRIMARY KEY,\n' +
            '    ProcName sysname NULL,\n' +
            '    ErrNum int NOT NULL,\n' +
            '    ErrText nvarchar(4000) NOT NULL\n' +
            ');',
          html: '<p>Касса увидела ошибку, кассир закрыл окно. Через неделю спрашивают, что было. Ответ должен остаться в базе.</p>',
          sql: 'CREATE OR ALTER PROCEDURE dbo.DeleteBranch\n' +
            '    @BranchID int\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT, XACT_ABORT ON;\n' +
            '\n' +
            '    BEGIN TRY\n' +
            '        BEGIN TRANSACTION;\n' +
            '        DELETE FROM Branches WHERE BranchID = @BranchID;\n' +
            '        COMMIT;\n' +
            '    END TRY\n' +
            '    BEGIN CATCH\n' +
            '        IF @@TRANCOUNT > 0 ROLLBACK;\n' +
            '\n' +
            '        INSERT INTO ErrorLog (ProcName, ErrNum, ErrText)\n' +
            '        VALUES (ERROR_PROCEDURE(), ERROR_NUMBER(), ERROR_MESSAGE());\n' +
            '\n' +
            '        THROW;\n' +
            '    END CATCH;\n' +
            'END;\n' +
            'GO\n' +
            '\n' +
            'BEGIN TRY\n' +
            '    EXEC dbo.DeleteBranch 4;\n' +
            'END TRY\n' +
            'BEGIN CATCH\n' +
            '    PRINT N\'Касса: операция не выполнена\';\n' +
            'END CATCH;\n' +
            '\n' +
            'SELECT * FROM ErrorLog;',
          after: '<p>Порядок в <code>CATCH</code> важен: <b>откат → журнал → <code>THROW</code></b>. Поменяйте местами первые два — запись исчезнет вместе с транзакцией. Поставите <code>THROW</code> раньше журнала — до записи дело не дойдёт.</p>'
        },
        {
          t: 'example', title: 'Проверить процедуру и ничего не испортить', write: true,
          setup: 'CREATE TABLE Transfers (\n' +
            '    TransferID int IDENTITY(1, 1) PRIMARY KEY,\n' +
            '    FromID int NOT NULL,\n' +
            '    ToID int NOT NULL,\n' +
            '    Amount decimal(18, 2) NOT NULL\n' +
            ');\n' +
            'GO\n' +
            'CREATE OR ALTER PROCEDURE dbo.MoveMoney\n' +
            '    @FromID int, @ToID int, @Amount decimal(18, 2)\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT, XACT_ABORT ON;\n' +
            '\n' +
            '    IF @Amount IS NULL OR @Amount <= 0\n' +
            '        THROW 50001, N\'Сумма должна быть больше нуля\', 1;\n' +
            '\n' +
            '    BEGIN TRY\n' +
            '        BEGIN TRANSACTION;\n' +
            '\n' +
            '        UPDATE Accounts SET Balance -= @Amount\n' +
            '        WHERE AccountID = @FromID AND Balance >= @Amount;\n' +
            '        IF @@ROWCOUNT = 0\n' +
            '            THROW 50002, N\'Счёта нет или на нём не хватает денег\', 1;\n' +
            '\n' +
            '        UPDATE Accounts SET Balance += @Amount\n' +
            '        WHERE AccountID = @ToID;\n' +
            '        IF @@ROWCOUNT = 0\n' +
            '            THROW 50003, N\'Счёт получателя не найден\', 1;\n' +
            '\n' +
            '        INSERT INTO Transfers (FromID, ToID, Amount)\n' +
            '        VALUES (@FromID, @ToID, @Amount);\n' +
            '\n' +
            '        COMMIT;\n' +
            '    END TRY\n' +
            '    BEGIN CATCH\n' +
            '        IF @@TRANCOUNT > 0 ROLLBACK;\n' +
            '        THROW;\n' +
            '    END CATCH;\n' +
            'END;',
          html: '<p>На рабочей базе нельзя перевести чужие деньги «для пробы». Зато можно выполнить процедуру внутри своей транзакции, посмотреть на результат и всё отменить.</p>',
          sql: 'BEGIN TRANSACTION;\n' +
            '\n' +
            'EXEC dbo.MoveMoney 1001, 1002, 5000;\n' +
            'SELECT AccountID, Balance FROM Accounts WHERE AccountID IN (1001, 1002);\n' +
            '\n' +
            'ROLLBACK;\n' +
            '\n' +
            'SELECT AccountID, Balance FROM Accounts WHERE AccountID IN (1001, 1002);',
          after: '<p>Первая таблица — после перевода, вторая — после отмены: всё как было. Держите такую транзакцию открытой недолго: пока вы смотрите, эти счета заблокированы для остальных. А номера <code>IDENTITY</code> назад не вернутся, в них останется пропуск. Это нормально.</p>'
        },
        {
          t: 'order', id: 'm22l3q1',
          q: '<p>Расставьте части надёжной процедуры.</p>',
          items: [
            'SET NOCOUNT, XACT_ABORT ON',
            'Проверка параметров и THROW',
            'BEGIN TRY и BEGIN TRANSACTION',
            'Изменения таблиц',
            'COMMIT',
            'В CATCH: ROLLBACK, журнал, THROW'
          ],
          explain: 'Проверки — до транзакции, чтобы не держать блокировки зря. COMMIT — последняя команда внутри TRY.'
        },
        {
          t: 'quiz', id: 'm22l3q2',
          q: '<p>Почему эта проверка не сработает?</p>' +
            '<pre class="sql">UPDATE Accounts SET Balance -= @Sum WHERE AccountID = @ID;\nSET @Done = 1;\nIF @@ROWCOUNT = 0\n    THROW 50002, N\'Счёт не найден\', 1;</pre>',
          options: [
            '@@ROWCOUNT работает только в триггерах',
            'После SET в @@ROWCOUNT уже 1 — это про команду SET, а не про UPDATE',
            'THROW нельзя писать после IF',
            'UPDATE всегда меняет хотя бы одну строку'
          ],
          answer: 1,
          explain: '@@ROWCOUNT относится к последней выполненной команде. Читайте его сразу или сохраните в переменную: SET @rows = @@ROWCOUNT.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm22l3t1', title: 'Проверки на входе', write: true,
          text: '<p>Процедура <code>dbo.Withdraw</code> снимает деньги и верит всему, что ей передали. Добавьте проверки. Сумма пустая (NULL), ноль или отрицательная — ошибка <b>50001</b>. Счёта нет — <b>50002</b>. На счёте меньше денег, чем нужно, — <b>50003</b>. При любой ошибке остаток не меняется. Текст сообщений — на ваш выбор.</p>',
          starter: 'CREATE OR ALTER PROCEDURE dbo.Withdraw\n' +
            '    @AccountID int,\n' +
            '    @Sum decimal(18, 2)\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    UPDATE Accounts\n' +
            '    SET Balance -= @Sum\n' +
            '    WHERE AccountID = @AccountID;\n' +
            'END;',
          solution: 'CREATE OR ALTER PROCEDURE dbo.Withdraw\n' +
            '    @AccountID int,\n' +
            '    @Sum decimal(18, 2)\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    IF @Sum IS NULL OR @Sum <= 0\n' +
            '        THROW 50001, N\'Сумма должна быть больше нуля\', 1;\n' +
            '\n' +
            '    IF NOT EXISTS (SELECT 1 FROM Accounts WHERE AccountID = @AccountID)\n' +
            '        THROW 50002, N\'Счёт не найден\', 1;\n' +
            '\n' +
            '    UPDATE Accounts\n' +
            '    SET Balance -= @Sum\n' +
            '    WHERE AccountID = @AccountID AND Balance >= @Sum;\n' +
            '\n' +
            '    IF @@ROWCOUNT = 0\n' +
            '        THROW 50003, N\'На счёте не хватает денег\', 1;\n' +
            'END;',
          probe: [
            { sql: 'EXEC dbo.Withdraw 1001, 100;', msg: 'Обычное снятие должно пройти' },
            { sql: 'EXEC dbo.Withdraw 1001, -100;', msg: 'Отрицательная сумма — ошибка 50001' },
            { sql: 'EXEC dbo.Withdraw 1001, NULL;', msg: 'Пустая сумма — ошибка 50001' },
            { sql: 'EXEC dbo.Withdraw 99999, 100;', msg: 'Счёта нет — ошибка 50002' },
            { sql: 'EXEC dbo.Withdraw 1001, 9000000;', msg: 'Денег не хватает — ошибка 50003' },
            { sql: 'SELECT AccountID, Balance FROM Accounts WHERE AccountID <= 1005', msg: 'После всех вызовов со счёта 1001 должно уйти ровно 100' }
          ],
          hint: 'NULL <= 0 не даёт «да», поэтому пустую сумму проверяют отдельно: @Sum IS NULL OR @Sum <= 0.',
          explain: 'Условие Balance >= @Sum внутри UPDATE защищает от двух снятий в один миг: проверка и списание происходят одной командой.',
          wrong: [
            'CREATE OR ALTER PROCEDURE dbo.Withdraw @AccountID int, @Sum decimal(18, 2) AS BEGIN SET NOCOUNT ON; IF @Sum <= 0 THROW 50001, N\'Сумма\', 1; IF NOT EXISTS (SELECT 1 FROM Accounts WHERE AccountID = @AccountID) THROW 50002, N\'Счёт\', 1; IF (SELECT Balance FROM Accounts WHERE AccountID = @AccountID) < @Sum THROW 50003, N\'Мало\', 1; UPDATE Accounts SET Balance -= @Sum WHERE AccountID = @AccountID; END;',
            'CREATE OR ALTER PROCEDURE dbo.Withdraw @AccountID int, @Sum decimal(18, 2) AS BEGIN SET NOCOUNT ON; IF @Sum IS NULL OR @Sum <= 0 THROW 50001, N\'Сумма\', 1; UPDATE Accounts SET Balance -= @Sum WHERE AccountID = @AccountID AND Balance >= @Sum; IF @@ROWCOUNT = 0 THROW 50002, N\'Счёт не найден\', 1; END;'
          ],
          alsoOk: [
            'CREATE OR ALTER PROC dbo.Withdraw @AccountID int, @Sum decimal(18, 2) AS BEGIN SET NOCOUNT, XACT_ABORT ON; IF ISNULL(@Sum, 0) <= 0 THROW 50001, N\'Плохая сумма\', 1; DECLARE @b decimal(18, 2) = (SELECT Balance FROM Accounts WHERE AccountID = @AccountID); IF @b IS NULL THROW 50002, N\'Нет счёта\', 1; IF @b < @Sum THROW 50003, N\'Мало денег\', 1; UPDATE Accounts SET Balance = Balance - @Sum WHERE AccountID = @AccountID; END;'
          ]
        },
        {
          t: 'task', id: 'm22l3t2', title: 'Всё или ничего', write: true,
          text: '<p>Процедура <code>dbo.PayOut</code> выдаёт деньги: списывает их со счёта и добавляет операцию. Если номер операции занят, вставка падает, а деньги остаются списанными. Перестройте процедуру по шаблону: оба шага в одной транзакции, при ошибке всё отменяется, а <b>та же самая</b> ошибка уходит вызвавшему. Открытых транзакций после себя процедура не оставляет.</p>',
          starter: 'CREATE OR ALTER PROCEDURE dbo.PayOut\n' +
            '    @AccountID int,\n' +
            '    @Sum decimal(18, 2),\n' +
            '    @TransactionID bigint\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    UPDATE Accounts SET Balance -= @Sum WHERE AccountID = @AccountID;\n' +
            '\n' +
            '    INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status)\n' +
            '    VALUES (@TransactionID, @AccountID, \'20261101\', @Sum, N\'Снятие наличных\', N\'Касса\', N\'Проведена\');\n' +
            'END;',
          solution: 'CREATE OR ALTER PROCEDURE dbo.PayOut\n' +
            '    @AccountID int,\n' +
            '    @Sum decimal(18, 2),\n' +
            '    @TransactionID bigint\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT, XACT_ABORT ON;\n' +
            '\n' +
            '    BEGIN TRY\n' +
            '        BEGIN TRANSACTION;\n' +
            '\n' +
            '        UPDATE Accounts SET Balance -= @Sum WHERE AccountID = @AccountID;\n' +
            '\n' +
            '        INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status)\n' +
            '        VALUES (@TransactionID, @AccountID, \'20261101\', @Sum, N\'Снятие наличных\', N\'Касса\', N\'Проведена\');\n' +
            '\n' +
            '        COMMIT;\n' +
            '    END TRY\n' +
            '    BEGIN CATCH\n' +
            '        IF @@TRANCOUNT > 0 ROLLBACK;\n' +
            '        THROW;\n' +
            '    END CATCH;\n' +
            'END;',
          probe: [
            {
              sql: 'EXEC dbo.PayOut 1001, 1000, 900001; SELECT @@TRANCOUNT AS OpenTran, (SELECT Balance FROM Accounts WHERE AccountID = 1001) AS Balance;',
              msg: 'Обычная выдача должна пройти и закрыть транзакцию'
            },
            {
              sql: 'BEGIN TRY EXEC dbo.PayOut 1001, 1000, 500001; SELECT 0 AS Err, @@TRANCOUNT AS OpenTran; END TRY BEGIN CATCH DECLARE @e int = ERROR_NUMBER(), @s int = XACT_STATE(); IF @s <> 0 ROLLBACK; SELECT @e AS Err, IIF(@s = 1, 1, 0) AS OpenTran; END CATCH;',
              msg: 'Когда номер операции занят, вызвавший должен получить ошибку 2627, а транзакция — закрыться'
            },
            { sql: 'SELECT Balance FROM Accounts WHERE AccountID = 1001', msg: 'Неудачная выдача не должна менять остаток' },
            'SELECT TransactionID, AccountID, Amount FROM Transactions WHERE TransactionID >= 900000'
          ],
          hint: 'Шаблон из урока: TRY, BEGIN TRANSACTION, два шага, COMMIT, а в CATCH — ROLLBACK и THROW.',
          wrong: [
            'CREATE OR ALTER PROCEDURE dbo.PayOut @AccountID int, @Sum decimal(18, 2), @TransactionID bigint AS BEGIN SET NOCOUNT ON; BEGIN TRY BEGIN TRANSACTION; UPDATE Accounts SET Balance -= @Sum WHERE AccountID = @AccountID; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status) VALUES (@TransactionID, @AccountID, \'20261101\', @Sum, N\'Снятие наличных\', N\'Касса\', N\'Проведена\'); COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; END CATCH; END;',
            'CREATE OR ALTER PROCEDURE dbo.PayOut @AccountID int, @Sum decimal(18, 2), @TransactionID bigint AS BEGIN SET NOCOUNT ON; BEGIN TRY BEGIN TRANSACTION; UPDATE Accounts SET Balance -= @Sum WHERE AccountID = @AccountID; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status) VALUES (@TransactionID, @AccountID, \'20261101\', @Sum, N\'Снятие наличных\', N\'Касса\', N\'Проведена\'); COMMIT; END TRY BEGIN CATCH THROW; END CATCH; END;'
          ],
          alsoOk: [
            'CREATE OR ALTER PROCEDURE dbo.PayOut @AccountID int, @Sum decimal(18, 2), @TransactionID bigint AS SET NOCOUNT, XACT_ABORT ON; BEGIN TRAN; BEGIN TRY INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status) VALUES (@TransactionID, @AccountID, \'20261101\', @Sum, N\'Снятие наличных\', N\'Касса\', N\'Проведена\'); UPDATE Accounts SET Balance -= @Sum WHERE AccountID = @AccountID; COMMIT; END TRY BEGIN CATCH IF XACT_STATE() <> 0 ROLLBACK; THROW; END CATCH;',
            'CREATE OR ALTER PROCEDURE dbo.PayOut @AccountID int, @Sum decimal(18, 2), @TransactionID bigint AS SET NOCOUNT, XACT_ABORT ON; BEGIN TRAN; UPDATE Accounts SET Balance -= @Sum WHERE AccountID = @AccountID; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status) VALUES (@TransactionID, @AccountID, \'20261101\', @Sum, N\'Снятие наличных\', N\'Касса\', N\'Проведена\'); COMMIT;'
          ]
        },
        {
          t: 'task', id: 'm22l3t3', title: 'Куда пропадают записи журнала', write: true,
          setup: 'CREATE TABLE ErrorLog (\n    ProcName sysname NULL,\n    ErrNum int NOT NULL\n);',
          text: '<p>Процедура <code>dbo.DropClient</code> должна оставлять след об ошибках в <code>ErrorLog</code>, но журнал всегда пуст. Найдите причину и исправьте. Всё остальное должно работать как раньше: клиент со счетами не удаляется, ошибка уходит вызвавшему.</p>',
          starter: 'CREATE OR ALTER PROCEDURE dbo.DropClient\n' +
            '    @ClientID int\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    BEGIN TRY\n' +
            '        BEGIN TRANSACTION;\n' +
            '        DELETE FROM Clients WHERE ClientID = @ClientID;\n' +
            '        COMMIT;\n' +
            '    END TRY\n' +
            '    BEGIN CATCH\n' +
            '        INSERT INTO ErrorLog (ProcName, ErrNum)\n' +
            '        VALUES (ERROR_PROCEDURE(), ERROR_NUMBER());\n' +
            '\n' +
            '        IF @@TRANCOUNT > 0 ROLLBACK;\n' +
            '        THROW;\n' +
            '    END CATCH;\n' +
            'END;',
          solution: 'CREATE OR ALTER PROCEDURE dbo.DropClient\n' +
            '    @ClientID int\n' +
            'AS\n' +
            'BEGIN\n' +
            '    SET NOCOUNT ON;\n' +
            '\n' +
            '    BEGIN TRY\n' +
            '        BEGIN TRANSACTION;\n' +
            '        DELETE FROM Clients WHERE ClientID = @ClientID;\n' +
            '        COMMIT;\n' +
            '    END TRY\n' +
            '    BEGIN CATCH\n' +
            '        IF @@TRANCOUNT > 0 ROLLBACK;\n' +
            '\n' +
            '        INSERT INTO ErrorLog (ProcName, ErrNum)\n' +
            '        VALUES (ERROR_PROCEDURE(), ERROR_NUMBER());\n' +
            '        THROW;\n' +
            '    END CATCH;\n' +
            'END;',
          probe: [
            { sql: 'EXEC dbo.DropClient 1;', msg: 'Ошибка 547 должна дойти до вызвавшего' },
            { sql: 'SELECT ProcName, ErrNum FROM ErrorLog', msg: 'После неудачного вызова в журнале должна остаться одна строка' },
            'SELECT ClientID FROM Clients WHERE ClientID <= 3'
          ],
          hint: 'Что происходит с INSERT, если после него выполнить ROLLBACK?',
          explain: 'Вставка в журнал шла внутри той же транзакции, и откат отменял её вместе с остальным.',
          wrong: [
            'CREATE OR ALTER PROCEDURE dbo.DropClient @ClientID int AS BEGIN SET NOCOUNT ON; BEGIN TRY BEGIN TRANSACTION; DELETE FROM Clients WHERE ClientID = @ClientID; COMMIT; END TRY BEGIN CATCH INSERT INTO ErrorLog (ProcName, ErrNum) VALUES (ERROR_PROCEDURE(), ERROR_NUMBER()); IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH; END;',
            'CREATE OR ALTER PROCEDURE dbo.DropClient @ClientID int AS BEGIN SET NOCOUNT ON; BEGIN TRY BEGIN TRANSACTION; DELETE FROM Clients WHERE ClientID = @ClientID; COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; INSERT INTO ErrorLog (ProcName, ErrNum) VALUES (ERROR_PROCEDURE(), ERROR_NUMBER()); END CATCH; END;'
          ],
          alsoOk: [
            'CREATE OR ALTER PROCEDURE dbo.DropClient @ClientID int AS BEGIN TRY DELETE FROM Clients WHERE ClientID = @ClientID; END TRY BEGIN CATCH INSERT INTO ErrorLog (ProcName, ErrNum) VALUES (N\'DropClient\', ERROR_NUMBER()); THROW; END CATCH;'
          ]
        },
        {
          t: 'quiz', id: 'm22l3t4',
          q: '<p>Зачем в процедуре <code>SET XACT_ABORT ON</code>, если уже есть <code>TRY … CATCH</code>?</p>',
          options: [
            'Чтобы процедура работала быстрее',
            'Чтобы ошибка гарантированно отменяла всю транзакцию, даже если до CATCH дело не дошло',
            'Чтобы отключить сообщения «затронуто строк»',
            'Чтобы транзакция началась сама'
          ],
          answer: 1,
          explain: 'Если программа отключилась посреди работы, CATCH не выполнится. С XACT_ABORT ON сервер откатит транзакцию сам, а не оставит её висеть с блокировками.'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm22hw1', title: 'Карточка клиента', write: true,
      text: '<p>Оператор колл-центра вводит номер клиента и хочет сразу видеть главное. Создайте процедуру <code>dbo.ClientCard</code> с параметром <code>@ClientID int</code>. Она возвращает одну строку: <code>ClientID</code>, <code>LastName</code>, <code>City</code>, <code>AccountsCnt</code> — число счетов и <code>LoansCnt</code> — число кредитов (0, если их нет). Если клиента с таким номером нет, процедура останавливается с ошибкой <b>50020</b>.</p>',
      solution: 'CREATE OR ALTER PROCEDURE dbo.ClientCard\n' +
        '    @ClientID int\n' +
        'AS\n' +
        'BEGIN\n' +
        '    SET NOCOUNT ON;\n' +
        '\n' +
        '    IF NOT EXISTS (SELECT 1 FROM Clients WHERE ClientID = @ClientID)\n' +
        '        THROW 50020, N\'Клиент не найден\', 1;\n' +
        '\n' +
        '    SELECT c.ClientID, c.LastName, c.City,\n' +
        '           (SELECT COUNT(*) FROM Accounts a WHERE a.ClientID = c.ClientID) AS AccountsCnt,\n' +
        '           (SELECT COUNT(*) FROM Loans l WHERE l.ClientID = c.ClientID)    AS LoansCnt\n' +
        '    FROM Clients c\n' +
        '    WHERE c.ClientID = @ClientID;\n' +
        'END;',
      probe: [
        { sql: 'EXEC dbo.ClientCard 4;', msg: 'У клиента 4 три счёта и два кредита' },
        { sql: 'EXEC dbo.ClientCard 12;', msg: 'У клиента 12 нет счетов, но есть кредиты' },
        { sql: 'EXEC dbo.ClientCard 6;', msg: 'У клиента 6 нет кредитов' },
        { sql: 'EXEC dbo.ClientCard 9999;', msg: 'Клиента нет — ошибка 50020' }
      ],
      hint: 'Если соединить сразу и счета, и кредиты, строки перемножатся. Два отдельных подзапроса надёжнее.',
      explain: 'У клиента с тремя счетами и двумя кредитами JOIN обеих таблиц даст шесть строк, и COUNT ошибётся в обоих столбцах.',
      wrong: [
        'CREATE PROCEDURE dbo.ClientCard @ClientID int AS IF NOT EXISTS (SELECT 1 FROM Clients WHERE ClientID = @ClientID) THROW 50020, N\'Нет\', 1; SELECT c.ClientID, c.LastName, c.City, COUNT(a.AccountID) AS AccountsCnt, COUNT(l.LoanID) AS LoansCnt FROM Clients c LEFT JOIN Accounts a ON a.ClientID = c.ClientID LEFT JOIN Loans l ON l.ClientID = c.ClientID WHERE c.ClientID = @ClientID GROUP BY c.ClientID, c.LastName, c.City;',
        'CREATE PROCEDURE dbo.ClientCard @ClientID int AS SELECT c.ClientID, c.LastName, c.City, (SELECT COUNT(*) FROM Accounts a WHERE a.ClientID = c.ClientID) AS AccountsCnt, (SELECT COUNT(*) FROM Loans l WHERE l.ClientID = c.ClientID) AS LoansCnt FROM Clients c WHERE c.ClientID = @ClientID;'
      ],
      alsoOk: [
        'CREATE PROC dbo.ClientCard @ClientID int AS BEGIN SELECT c.ClientID, c.LastName, c.City, COUNT(DISTINCT a.AccountID) AS AccountsCnt, COUNT(DISTINCT l.LoanID) AS LoansCnt FROM Clients c LEFT JOIN Accounts a ON a.ClientID = c.ClientID LEFT JOIN Loans l ON l.ClientID = c.ClientID WHERE c.ClientID = @ClientID GROUP BY c.ClientID, c.LastName, c.City; IF @@ROWCOUNT = 0 THROW 50020, N\'Нет клиента\', 1; END'
      ]
    },
    {
      id: 'm22hw2', title: 'Курс дня: исправить или добавить', write: true,
      text: '<p>Казначейство вносит курсы. Если курс на эту дату уже есть, его надо исправить, если нет — добавить. Создайте процедуру <code>dbo.SetRate</code> с параметрами <code>@RateDate date</code>, <code>@Currency char(3)</code>, <code>@Rate decimal(18, 4)</code>. Она меняет или добавляет строку в <code>CurrencyRates</code>. Курс пустой, нулевой или отрицательный — ошибка <b>50001</b>, и ничего не меняется.</p>',
      solution: 'CREATE OR ALTER PROCEDURE dbo.SetRate\n' +
        '    @RateDate date,\n' +
        '    @Currency char(3),\n' +
        '    @Rate decimal(18, 4)\n' +
        'AS\n' +
        'BEGIN\n' +
        '    SET NOCOUNT, XACT_ABORT ON;\n' +
        '\n' +
        '    IF @Rate IS NULL OR @Rate <= 0\n' +
        '        THROW 50001, N\'Курс должен быть больше нуля\', 1;\n' +
        '\n' +
        '    UPDATE CurrencyRates\n' +
        '    SET Rate = @Rate\n' +
        '    WHERE RateDate = @RateDate AND Currency = @Currency;\n' +
        '\n' +
        '    IF @@ROWCOUNT = 0\n' +
        '        INSERT INTO CurrencyRates (RateDate, Currency, Rate)\n' +
        '        VALUES (@RateDate, @Currency, @Rate);\n' +
        'END;',
      probe: [
        { sql: 'EXEC dbo.SetRate \'20261030\', \'USD\', 88.5;', msg: 'Курс на 30 октября уже есть — его нужно исправить' },
        { sql: 'EXEC dbo.SetRate \'20261102\', \'USD\', 89.1;', msg: 'Курса на 2 ноября нет — его нужно добавить' },
        { sql: 'EXEC dbo.SetRate \'20261102\', \'EUR\', -1;', msg: 'Отрицательный курс — ошибка 50001' },
        { sql: 'SELECT RateDate, Currency, Rate FROM CurrencyRates WHERE RateDate >= \'20261029\'', msg: 'После трёх вызовов таблица курсов должна измениться в двух местах' }
      ],
      hint: 'Сначала UPDATE. Если @@ROWCOUNT равен нулю, исправлять было нечего — значит, INSERT.',
      explain: 'Порядок «UPDATE, потом INSERT» проходит по таблице один раз, если курс уже есть. Вариант с IF EXISTS тоже верен.',
      wrong: [
        'CREATE PROCEDURE dbo.SetRate @RateDate date, @Currency char(3), @Rate decimal(18, 4) AS IF @Rate IS NULL OR @Rate <= 0 THROW 50001, N\'Курс\', 1; INSERT INTO CurrencyRates (RateDate, Currency, Rate) VALUES (@RateDate, @Currency, @Rate);',
        'CREATE PROCEDURE dbo.SetRate @RateDate date, @Currency char(3), @Rate decimal(18, 4) AS IF @Rate IS NULL OR @Rate <= 0 THROW 50001, N\'Курс\', 1; UPDATE CurrencyRates SET Rate = @Rate WHERE RateDate = @RateDate; IF @@ROWCOUNT = 0 INSERT INTO CurrencyRates (RateDate, Currency, Rate) VALUES (@RateDate, @Currency, @Rate);'
      ],
      alsoOk: [
        'CREATE PROC dbo.SetRate @RateDate date, @Currency char(3), @Rate decimal(18, 4) AS BEGIN IF ISNULL(@Rate, 0) <= 0 THROW 50001, N\'Курс\', 1; IF EXISTS (SELECT 1 FROM CurrencyRates WHERE RateDate = @RateDate AND Currency = @Currency) UPDATE CurrencyRates SET Rate = @Rate WHERE RateDate = @RateDate AND Currency = @Currency; ELSE INSERT INTO CurrencyRates VALUES (@RateDate, @Currency, @Rate); END',
        'CREATE PROC dbo.SetRate @RateDate date, @Currency char(3), @Rate decimal(18, 4) AS BEGIN IF @Rate IS NULL OR @Rate <= 0 THROW 50001, N\'Курс\', 1; MERGE CurrencyRates AS t USING (SELECT @RateDate AS D, @Currency AS C) AS s ON t.RateDate = s.D AND t.Currency = s.C WHEN MATCHED THEN UPDATE SET Rate = @Rate WHEN NOT MATCHED THEN INSERT (RateDate, Currency, Rate) VALUES (s.D, s.C, @Rate); END'
      ]
    },
    {
      id: 'm22hw3', title: 'Номер новой заявки', write: true,
      setup: 'CREATE TABLE LoanRequests (\n' +
        '    RequestID int IDENTITY(500, 1) PRIMARY KEY,\n' +
        '    ClientID int NOT NULL,\n' +
        '    Amount decimal(18, 2) NOT NULL,\n' +
        '    Status nvarchar(20) NOT NULL DEFAULT N\'Новая\'\n' +
        ');',
      text: '<p>Сайт принимает заявки на кредит в таблицу <code>LoanRequests</code>. Создайте процедуру <code>dbo.AddLoanRequest</code> с параметрами <code>@ClientID int</code>, <code>@Amount decimal(18, 2)</code> и <code>@RequestID int OUTPUT</code>. Она добавляет заявку и возвращает в <code>@RequestID</code> её номер. Если у клиента <b>уже есть</b> заявка в статусе «Новая», вторую не добавляйте, а верните номер существующей.</p>',
      solution: 'CREATE OR ALTER PROCEDURE dbo.AddLoanRequest\n' +
        '    @ClientID int,\n' +
        '    @Amount decimal(18, 2),\n' +
        '    @RequestID int OUTPUT\n' +
        'AS\n' +
        'BEGIN\n' +
        '    SET NOCOUNT ON;\n' +
        '\n' +
        '    SET @RequestID = (\n' +
        '        SELECT MIN(RequestID) FROM LoanRequests\n' +
        '        WHERE ClientID = @ClientID AND Status = N\'Новая\');\n' +
        '\n' +
        '    IF @RequestID IS NULL\n' +
        '    BEGIN\n' +
        '        INSERT INTO LoanRequests (ClientID, Amount) VALUES (@ClientID, @Amount);\n' +
        '        SET @RequestID = SCOPE_IDENTITY();\n' +
        '    END\n' +
        'END;',
      probe: [
        { sql: 'DECLARE @id int; EXEC dbo.AddLoanRequest 5, 100000, @id OUTPUT; SELECT @id AS RequestID;', msg: 'Первая заявка должна получить номер 500 и вернуть его' },
        { sql: 'DECLARE @id int; EXEC dbo.AddLoanRequest 8, 50000, @id OUTPUT; SELECT @id AS RequestID;', msg: 'Вторая заявка, от другого клиента, — номер 501' },
        {
          sql: 'DECLARE @id int; EXEC dbo.AddLoanRequest @ClientID = 5, @Amount = 70000, @RequestID = @id OUTPUT; SELECT @id AS RequestID;',
          msg: 'У клиента 5 уже есть новая заявка — должен вернуться её номер'
        },
        'SELECT RequestID, ClientID, Amount, Status FROM LoanRequests'
      ],
      hint: 'Сначала попробуйте найти номер в таблице. Не нашёлся (NULL) — вставляйте и берите SCOPE_IDENTITY().',
      wrong: [
        'CREATE PROCEDURE dbo.AddLoanRequest @ClientID int, @Amount decimal(18, 2), @RequestID int OUTPUT AS INSERT INTO LoanRequests (ClientID, Amount) VALUES (@ClientID, @Amount); SET @RequestID = SCOPE_IDENTITY();',
        'CREATE PROCEDURE dbo.AddLoanRequest @ClientID int, @Amount decimal(18, 2), @RequestID int OUTPUT AS IF NOT EXISTS (SELECT 1 FROM LoanRequests WHERE ClientID = @ClientID AND Status = N\'Новая\') INSERT INTO LoanRequests (ClientID, Amount) VALUES (@ClientID, @Amount); SET @RequestID = SCOPE_IDENTITY();'
      ],
      alsoOk: [
        'CREATE PROC dbo.AddLoanRequest @ClientID int, @Amount decimal(18, 2), @RequestID int OUTPUT AS BEGIN SET NOCOUNT ON; IF NOT EXISTS (SELECT 1 FROM LoanRequests WHERE ClientID = @ClientID AND Status = N\'Новая\') INSERT INTO LoanRequests (ClientID, Amount) VALUES (@ClientID, @Amount); SELECT @RequestID = RequestID FROM LoanRequests WHERE ClientID = @ClientID AND Status = N\'Новая\'; END'
      ]
    },
    {
      id: 'm22hw4', title: 'Кредит погашен', write: true,
      text: '<p>Клиент внёс последний платёж. Создайте процедуру <code>dbo.CloseLoan</code> с параметрами <code>@LoanID int</code> и <code>@CloseDate date</code>. Для кредита в статусе «Активен» или «Просрочен» она ставит статус «Погашен», <code>DaysOverdue = 0</code> и дату закрытия, и возвращает (<code>RETURN</code>) <b>0</b>. Если кредита нет — возвращает <b>1</b>. Если он уже погашен — <b>2</b>, и дата закрытия остаётся прежней.</p>',
      solution: 'CREATE OR ALTER PROCEDURE dbo.CloseLoan\n' +
        '    @LoanID int,\n' +
        '    @CloseDate date\n' +
        'AS\n' +
        'BEGIN\n' +
        '    SET NOCOUNT ON;\n' +
        '\n' +
        '    UPDATE Loans\n' +
        '    SET Status = N\'Погашен\', DaysOverdue = 0, CloseDate = @CloseDate\n' +
        '    WHERE LoanID = @LoanID AND Status IN (N\'Активен\', N\'Просрочен\');\n' +
        '\n' +
        '    IF @@ROWCOUNT = 1 RETURN 0;\n' +
        '\n' +
        '    IF EXISTS (SELECT 1 FROM Loans WHERE LoanID = @LoanID) RETURN 2;\n' +
        '    RETURN 1;\n' +
        'END;',
      probe: [
        { sql: 'DECLARE @r int; EXEC @r = dbo.CloseLoan 7004, \'20261101\'; SELECT @r AS Code;', msg: 'Просроченный кредит 7004 нужно погасить, код 0' },
        { sql: 'DECLARE @r int; EXEC @r = dbo.CloseLoan 7002, \'20261101\'; SELECT @r AS Code;', msg: 'Кредит 7002 уже погашен — код 2' },
        { sql: 'DECLARE @r int; EXEC @r = dbo.CloseLoan 1, \'20261101\'; SELECT @r AS Code;', msg: 'Кредита 1 нет — код 1' },
        'SELECT LoanID, Status, DaysOverdue, CloseDate FROM Loans WHERE LoanID <= 7005'
      ],
      hint: 'Условие на статус поставьте прямо в UPDATE, а код выберите по @@ROWCOUNT.',
      wrong: [
        'CREATE PROCEDURE dbo.CloseLoan @LoanID int, @CloseDate date AS SET NOCOUNT ON; UPDATE Loans SET Status = N\'Погашен\', DaysOverdue = 0, CloseDate = @CloseDate WHERE LoanID = @LoanID; IF @@ROWCOUNT = 0 RETURN 1; RETURN 0;'
      ],
      alsoOk: [
        'CREATE PROC dbo.CloseLoan @LoanID int, @CloseDate date AS BEGIN DECLARE @s nvarchar(20) = (SELECT Status FROM Loans WHERE LoanID = @LoanID); IF @s IS NULL RETURN 1; IF @s = N\'Погашен\' RETURN 2; UPDATE Loans SET Status = N\'Погашен\', DaysOverdue = 0, CloseDate = @CloseDate WHERE LoanID = @LoanID; END'
      ]
    },
    {
      id: 'm22hw5', title: 'Новые оклады списком', write: true,
      setup: 'CREATE TYPE dbo.SalaryList AS TABLE (\n' +
        '    EmployeeID int NOT NULL PRIMARY KEY,\n' +
        '    NewSalary decimal(18, 2) NOT NULL\n' +
        ');',
      text: '<p>Отдел кадров передаёт новые оклады сразу списком. Тип <code>dbo.SalaryList</code> (<code>EmployeeID</code>, <code>NewSalary</code>) уже создан. Напишите процедуру <code>dbo.UpdateSalaries</code> с параметрами <code>@List dbo.SalaryList</code> и <code>@Changed int OUTPUT</code>. Она записывает новые оклады в <code>Employees.Salary</code> и возвращает в <code>@Changed</code>, у скольких сотрудников они обновлены. Если в списке есть <b>хотя бы один</b> номер, которого нет в <code>Employees</code>, — ошибка <b>50030</b>, и оклады не меняются ни у кого.</p>',
      solution: 'CREATE OR ALTER PROCEDURE dbo.UpdateSalaries\n' +
        '    @List dbo.SalaryList READONLY,\n' +
        '    @Changed int OUTPUT\n' +
        'AS\n' +
        'BEGIN\n' +
        '    SET NOCOUNT ON;\n' +
        '\n' +
        '    IF EXISTS (SELECT 1 FROM @List x\n' +
        '               WHERE NOT EXISTS (SELECT 1 FROM Employees e WHERE e.EmployeeID = x.EmployeeID))\n' +
        '        THROW 50030, N\'В списке есть сотрудник, которого нет в базе\', 1;\n' +
        '\n' +
        '    UPDATE e\n' +
        '    SET Salary = x.NewSalary\n' +
        '    FROM Employees e\n' +
        '    JOIN @List x ON x.EmployeeID = e.EmployeeID;\n' +
        '\n' +
        '    SET @Changed = @@ROWCOUNT;\n' +
        'END;',
      probe: [
        {
          sql: 'DECLARE @l dbo.SalaryList, @n int; INSERT INTO @l VALUES (21, 80000), (22, 75000), (29, 57000); EXEC dbo.UpdateSalaries @l, @n OUTPUT; SELECT @n AS Changed;',
          msg: 'Список из трёх сотрудников должен обновить три оклада'
        },
        { sql: 'DECLARE @l dbo.SalaryList, @n int; INSERT INTO @l VALUES (21, 1), (777, 1); EXEC dbo.UpdateSalaries @l, @n OUTPUT;', msg: 'Сотрудника 777 нет — ошибка 50030' },
        { sql: 'SELECT EmployeeID, Salary FROM Employees', msg: 'После ошибочного списка оклады меняться не должны' }
      ],
      hint: 'Сначала проверка списка через NOT EXISTS, потом один UPDATE с JOIN. @@ROWCOUNT прочитайте сразу после него.',
      wrong: [
        'CREATE PROCEDURE dbo.UpdateSalaries @List dbo.SalaryList READONLY, @Changed int OUTPUT AS SET NOCOUNT ON; UPDATE e SET Salary = x.NewSalary FROM Employees e JOIN @List x ON x.EmployeeID = e.EmployeeID; SET @Changed = @@ROWCOUNT;',
        'CREATE PROCEDURE dbo.UpdateSalaries @List dbo.SalaryList READONLY, @Changed int OUTPUT AS SET NOCOUNT ON; UPDATE e SET Salary = x.NewSalary FROM Employees e JOIN @List x ON x.EmployeeID = e.EmployeeID; SET @Changed = @@ROWCOUNT; IF @Changed < (SELECT COUNT(*) FROM @List) THROW 50030, N\'Нет такого\', 1;'
      ],
      alsoOk: [
        'CREATE PROC dbo.UpdateSalaries @List dbo.SalaryList READONLY, @Changed int OUTPUT AS BEGIN SET NOCOUNT, XACT_ABORT ON; BEGIN TRY BEGIN TRAN; UPDATE Employees SET Salary = x.NewSalary FROM @List x WHERE x.EmployeeID = Employees.EmployeeID; SET @Changed = @@ROWCOUNT; IF @Changed <> (SELECT COUNT(*) FROM @List) THROW 50030, N\'Нет\', 1; COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH; END'
      ]
    },
    {
      id: 'm22hw6', title: 'Перевод, который не теряет деньги', write: true,
      setup: 'CREATE TABLE Transfers (\n' +
        '    TransferID int IDENTITY(1, 1) PRIMARY KEY,\n' +
        '    FromID int NOT NULL,\n' +
        '    ToID int NOT NULL,\n' +
        '    Amount decimal(18, 2) NOT NULL\n' +
        ');',
      text: '<p>Соберите всё вместе. Создайте процедуру <code>dbo.TransferMoney</code> с параметрами <code>@FromID int</code>, <code>@ToID int</code>, <code>@Amount decimal(18, 2)</code>. Она уменьшает остаток одного счёта, увеличивает остаток другого и добавляет строку в <code>Transfers</code> (<code>FromID</code>, <code>ToID</code>, <code>Amount</code>). Проверки:</p>' +
        '<ul><li>сумма пустая, ноль или меньше — ошибка <b>50001</b>;</li>' +
        '<li>счета <code>@FromID</code> или <code>@ToID</code> нет, или счёт закрыт (<code>CloseDate</code> заполнена) — <b>50002</b>;</li>' +
        '<li>валюты счетов разные — <b>50003</b>;</li>' +
        '<li>на счёте отправителя не хватает денег — <b>50004</b>.</li></ul>' +
        '<p>После любой ошибки в базе не меняется <b>ничего</b>, а ошибка уходит вызвавшему. Открытых транзакций не остаётся.</p>',
      solution: 'CREATE OR ALTER PROCEDURE dbo.TransferMoney\n' +
        '    @FromID int, @ToID int, @Amount decimal(18, 2)\n' +
        'AS\n' +
        'BEGIN\n' +
        '    SET NOCOUNT, XACT_ABORT ON;\n' +
        '\n' +
        '    IF @Amount IS NULL OR @Amount <= 0\n' +
        '        THROW 50001, N\'Сумма должна быть больше нуля\', 1;\n' +
        '\n' +
        '    DECLARE @FromCur char(3), @ToCur char(3);\n' +
        '    SELECT @FromCur = Currency FROM Accounts WHERE AccountID = @FromID AND CloseDate IS NULL;\n' +
        '    SELECT @ToCur   = Currency FROM Accounts WHERE AccountID = @ToID   AND CloseDate IS NULL;\n' +
        '\n' +
        '    IF @FromCur IS NULL OR @ToCur IS NULL\n' +
        '        THROW 50002, N\'Счёт не найден или закрыт\', 1;\n' +
        '    IF @FromCur <> @ToCur\n' +
        '        THROW 50003, N\'У счетов разные валюты\', 1;\n' +
        '\n' +
        '    BEGIN TRY\n' +
        '        BEGIN TRANSACTION;\n' +
        '\n' +
        '        UPDATE Accounts SET Balance -= @Amount\n' +
        '        WHERE AccountID = @FromID AND Balance >= @Amount;\n' +
        '        IF @@ROWCOUNT = 0\n' +
        '            THROW 50004, N\'На счёте не хватает денег\', 1;\n' +
        '\n' +
        '        UPDATE Accounts SET Balance += @Amount WHERE AccountID = @ToID;\n' +
        '\n' +
        '        INSERT INTO Transfers (FromID, ToID, Amount)\n' +
        '        VALUES (@FromID, @ToID, @Amount);\n' +
        '\n' +
        '        COMMIT;\n' +
        '    END TRY\n' +
        '    BEGIN CATCH\n' +
        '        IF @@TRANCOUNT > 0 ROLLBACK;\n' +
        '        THROW;\n' +
        '    END CATCH;\n' +
        'END;',
      probe: [
        { sql: 'EXEC dbo.TransferMoney 1001, 1002, 1500; SELECT @@TRANCOUNT AS OpenTran;', msg: 'Обычный перевод должен пройти' },
        { sql: 'EXEC dbo.TransferMoney 1001, 1002, 0;', msg: 'Нулевая сумма — ошибка 50001' },
        { sql: 'EXEC dbo.TransferMoney 1001, 99999, 10;', msg: 'Получателя нет — ошибка 50002' },
        { sql: 'EXEC dbo.TransferMoney 1010, 1020, 10;', msg: 'Счёт 1020 закрыт — ошибка 50002' },
        { sql: 'EXEC dbo.TransferMoney 1001, 1003, 10;', msg: 'Счёт 1003 в долларах — ошибка 50003' },
        { sql: 'EXEC dbo.TransferMoney 1002, 1001, 5000000;', msg: 'Денег не хватает — ошибка 50004' },
        { sql: 'SELECT AccountID, Balance FROM Accounts WHERE AccountID <= 1020', msg: 'После ошибок остатки должны быть прежними, изменить их мог только первый перевод' },
        'SELECT FromID, ToID, Amount FROM Transfers'
      ],
      hint: 'Проверки, которым транзакция не нужна, — до неё. Валюты прочитайте в две переменные: пустая переменная значит, что счёта нет.',
      explain: 'Проверка остатка стоит в самом UPDATE: между чтением и списанием никто не успеет вклиниться.',
      wrong: [
        'CREATE PROCEDURE dbo.TransferMoney @FromID int, @ToID int, @Amount decimal(18, 2) AS BEGIN SET NOCOUNT ON; IF @Amount IS NULL OR @Amount <= 0 THROW 50001, N\'Сумма\', 1; UPDATE Accounts SET Balance -= @Amount WHERE AccountID = @FromID; IF NOT EXISTS (SELECT 1 FROM Accounts WHERE AccountID = @ToID AND CloseDate IS NULL) THROW 50002, N\'Счёт\', 1; IF (SELECT Currency FROM Accounts WHERE AccountID = @FromID) <> (SELECT Currency FROM Accounts WHERE AccountID = @ToID) THROW 50003, N\'Валюта\', 1; IF (SELECT Balance FROM Accounts WHERE AccountID = @FromID) < 0 THROW 50004, N\'Деньги\', 1; UPDATE Accounts SET Balance += @Amount WHERE AccountID = @ToID; INSERT INTO Transfers (FromID, ToID, Amount) VALUES (@FromID, @ToID, @Amount); END;',
        'CREATE PROCEDURE dbo.TransferMoney @FromID int, @ToID int, @Amount decimal(18, 2) AS BEGIN SET NOCOUNT, XACT_ABORT ON; IF @Amount IS NULL OR @Amount <= 0 THROW 50001, N\'Сумма\', 1; IF (SELECT COUNT(*) FROM Accounts WHERE AccountID IN (@FromID, @ToID)) < 2 THROW 50002, N\'Счёт\', 1; IF (SELECT COUNT(DISTINCT Currency) FROM Accounts WHERE AccountID IN (@FromID, @ToID)) > 1 THROW 50003, N\'Валюта\', 1; BEGIN TRY BEGIN TRAN; UPDATE Accounts SET Balance -= @Amount WHERE AccountID = @FromID AND Balance >= @Amount; IF @@ROWCOUNT = 0 THROW 50004, N\'Деньги\', 1; UPDATE Accounts SET Balance += @Amount WHERE AccountID = @ToID; INSERT INTO Transfers (FromID, ToID, Amount) VALUES (@FromID, @ToID, @Amount); COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH; END;'
      ],
      alsoOk: [
        'CREATE PROC dbo.TransferMoney @FromID int, @ToID int, @Amount decimal(18, 2) AS BEGIN SET NOCOUNT, XACT_ABORT ON; IF ISNULL(@Amount, 0) <= 0 THROW 50001, N\'Сумма\', 1; IF (SELECT COUNT(*) FROM Accounts WHERE AccountID IN (@FromID, @ToID) AND CloseDate IS NULL) <> 2 THROW 50002, N\'Счёт\', 1; IF (SELECT COUNT(DISTINCT Currency) FROM Accounts WHERE AccountID IN (@FromID, @ToID)) > 1 THROW 50003, N\'Валюта\', 1; BEGIN TRAN; UPDATE Accounts SET Balance = Balance - @Amount WHERE AccountID = @FromID AND Balance >= @Amount; IF @@ROWCOUNT = 0 BEGIN ROLLBACK; THROW 50004, N\'Деньги\', 1; END; UPDATE Accounts SET Balance = Balance + @Amount WHERE AccountID = @ToID; INSERT INTO Transfers (FromID, ToID, Amount) VALUES (@FromID, @ToID, @Amount); COMMIT; END'
      ]
    }
  ]
});
