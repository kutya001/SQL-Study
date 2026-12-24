/* Модуль 21 «Программирование на T-SQL»: игры, тренажёр, экзамен. Формат — docs/КОНТЕНТ.md */
COURSE.addBank('m21', {
    games: {
      cards: [
        ['DECLARE @x int', 'Объявить переменную: имя, под которым лежит одно значение', 'Подписать пустой листок и положить на стол'],
        ['IF … ELSE', 'Выполнить одну команду или другую', 'Дождь — беру зонт, иначе — нет'],
        ['BEGIN … END', 'Объединить несколько команд в одну', 'Сложить покупки в один пакет'],
        ['WHILE', 'Повторять, пока условие верно', 'Мешать чай, пока сахар не растворится'],
        ['TRY … CATCH', 'Запасной план на случай ошибки', 'Лифт не работает — идём по лестнице'],
        ['THROW', 'Остановить скрипт своей ошибкой', 'Охранник: «Стоп, без пропуска нельзя»'],
        ['Курсор', 'Закладка, которая идёт по результату строка за строкой', 'Читать список, ведя по нему пальцем'],
        ['Динамический SQL', 'Собрать текст запроса и выполнить его', 'Продиктовать письмо секретарю, а не писать самому'],
        ['QUOTENAME', 'Взять имя таблицы или столбца в квадратные скобки', 'Положить бумагу в конверт, чтобы ничего не выпало']
      ],
      words: [['DECLARE', 'Объявить переменную'], ['SET', 'Положить значение в переменную'], ['WHILE', 'Повторять, пока условие верно'], ['BREAK', 'Выйти из цикла сразу'], ['BEGIN', 'Открывает блок команд'], ['CATCH', 'Блок, куда скрипт попадает после ошибки'], ['THROW', 'Вызвать свою ошибку'], ['CURSOR', 'Закладка в результате запроса'], ['FETCH', 'Взять следующую строку закладки'], ['PRINT', 'Написать сообщение']],
      tasks: [
        ['res', 'DECLARE @x int = 5; SET @x += 3; SELECT @x', ['5', '3', '53'], '+= прибавляет к тому, что уже лежит в переменной.'],
        ['res', 'DECLARE @i int = 1; WHILE @i < 10 SET @i = @i * 2; SELECT @i', ['8', '10', '9'], 'По кругам: 2, 4, 8, 16. При 8 условие ещё верно, поэтому круг выполняется ещё раз.'],
        ['res', 'SELECT QUOTENAME(\'Мои счета\')', ['Мои счета', '\'Мои счета\'', '(Мои счета)'], 'QUOTENAME берёт имя в квадратные скобки — так его поймёт сервер.'],
        ['tf', 'После `IF` без `BEGIN … END` условие действует только на одну команду', true, 'Остальные команды выполнятся всегда, какой бы отступ у них ни был.'],
        ['tf', 'Переменная, объявленная до `GO`, видна и после него', false, 'GO заканчивает пакет, а переменная живёт до конца пакета.'],
        ['q', 'Блок `CATCH` пустой. Что увидит человек, если случилась ошибка?', ['Ничего: ошибка исчезла без следа', 'Красный текст ошибки', 'Скрипт повторится сам'], 'Пойманная ошибка на экран не выводится. Минимум для CATCH — THROW;'],
        ['bug', 'Цикл никогда не кончается. В какой строке ошибка?', ['DECLARE @i int = 1;', 'WHILE @i <= 3', '    PRINT @i;', '    SET @i += 1;'], 1, 'После условия нет BEGIN … END, поэтому в цикл попал только PRINT.'],
        ['bug', 'Фамилию вводит посетитель сайта. Какая строка опасна?', ['DECLARE @sql nvarchar(max) =', '    N\'SELECT * FROM Clients WHERE LastName = \'\'\' + @Name + N\'\'\'\';', 'PRINT @sql;', 'EXEC sp_executesql @sql;'], 1, 'Введённый текст становится частью команды. Значение передают параметром.'],
        ['order', 'Порядок работы с курсором', ['DECLARE', 'OPEN', 'FETCH', 'CLOSE', 'DEALLOCATE'], 'Объявить, открыть, читать строки, закрыть, освободить.'],
        ['order', 'Что делать в CATCH, если была транзакция?', ['ROLLBACK', 'Записать ошибку в журнал', 'THROW'], 'Запись, сделанная до отката, отменится вместе с транзакцией.'],
        ['gap', 'Поймайте деление на ноль', 'BEGIN {TRY} SELECT 1 / 0; END TRY BEGIN {CATCH} PRINT {ERROR_MESSAGE}(); END CATCH', ['THROW', 'IF', 'PRINT_ERROR'], 'Сразу за END TRY идёт BEGIN CATCH, между ними ничего.'],
        ['build', 'Соберите: переменная с датой 1 октября 2026 года', 'DECLARE | @From | date | = | \'20261001\'', ['SET', 'AS TABLE'], 'Имя, тип, знак равно и значение.'],
        ['pairs', 'Соедините цикл и команду, которая его заменит', [['Прибавить 10% каждому', 'UPDATE'], ['Посчитать счета каждого клиента', 'GROUP BY'], ['Склеить номера через запятую', 'STRING_AGG'], ['Разные ставки по условию', 'CASE']], 'Прежде чем писать курсор, поищите одну команду.'],
        ['sort', 'Как подставить это в динамический запрос?', [['Параметром', ['город', 'дата', 'сумма']], ['Через QUOTENAME', ['имя таблицы', 'имя столбца']]], 'Значения — параметрами, имена — в скобки.'],
        ['q', '`SELECT @Rate = Rate …` не нашёл ни одной строки. Что в `@Rate`?', ['То, что было раньше', 'NULL', '0'], 'SELECT не трогает переменную, если строк нет. SET с подзапросом положил бы NULL.']
      ]
    },
    trainer: [
      {
        id: 't21-1', level: 1, title: 'По курсу дня', tags: ['переменные'],
        text: '<p>Положите в переменную <code>@Rate</code> курс доллара (<code>Currency = \'USD\'</code>) на 30 октября 2026 года, а затем выведите долларовые счета: <code>AccountID</code>, <code>Balance</code> и остаток в сомах <code>BalanceKGS</code> типа <code>decimal(18, 2)</code>.</p>',
        solution: 'DECLARE @Rate decimal(9, 4);\n' +
          'SET @Rate = (SELECT Rate FROM CurrencyRates WHERE Currency = \'USD\' AND RateDate = \'20261030\');\n' +
          '\n' +
          'SELECT AccountID, Balance, CAST(Balance * @Rate AS decimal(18, 2)) AS BalanceKGS\n' +
          'FROM Accounts\n' +
          'WHERE Currency = \'USD\';',
        check: {
          names: true,
          require: [
            ['DECLARE\\s+@Rate\\b', 'Положите курс в переменную @Rate.'],
            ['Balance\\s*\\*\\s*@Rate|@Rate\\s*\\*\\s*(\\w+\\.)?Balance', 'Умножайте остаток на переменную @Rate.']
          ]
        },
        hint: 'SET @Rate = (SELECT … ) — один курс на одну дату.',
        wrong: [
          'DECLARE @Rate decimal(9, 4); SELECT @Rate = Rate FROM CurrencyRates WHERE Currency = \'EUR\' AND RateDate = \'20261030\'; SELECT AccountID, Balance, CAST(Balance * @Rate AS decimal(18, 2)) AS BalanceKGS FROM Accounts WHERE Currency = \'USD\';'
        ],
        alsoOk: [
          'DECLARE @Rate decimal(9, 4); SELECT @Rate = Rate FROM CurrencyRates WHERE Currency = \'USD\' AND RateDate = \'20261030\'; SELECT a.AccountID, a.Balance, CAST(@Rate * a.Balance AS decimal(18, 2)) AS BalanceKGS FROM Accounts a WHERE a.Currency = \'USD\';'
        ]
      },
      {
        id: 't21-2', level: 2, title: 'Хватит ли фонда', tags: ['IF'], write: true,
        setup: 'CREATE TABLE SalaryLog (Note nvarchar(100) NOT NULL);',
        text: '<p>Руководство готово поднять всем оклады на 5%, но только если общий фонд окладов <b>после повышения</b> не превысит 4 500 000. Напишите скрипт: хватает — поднимите <code>Salary</code> всем сотрудникам; не хватает — оклады не трогайте и добавьте в <code>SalaryLog</code> строку «Фонда не хватает».</p>',
        solution: 'DECLARE @Fund decimal(18, 2) = (SELECT SUM(Salary) * 1.05 FROM Employees);\n' +
          '\n' +
          'IF @Fund <= 4500000\n' +
          '    UPDATE Employees SET Salary = Salary * 1.05;\n' +
          'ELSE\n' +
          '    INSERT INTO SalaryLog (Note) VALUES (N\'Фонда не хватает\');',
        probe: ['SELECT EmployeeID, Salary FROM Employees', 'SELECT Note FROM SalaryLog'],
        check: { require: [['\\bIF\\b', 'Решение должен принимать скрипт: нужен IF.'], ['\\bUPDATE\\b', 'Напишите и вторую ветку — повышение окладов.']] },
        hint: 'Сравнивать нужно не сегодняшний фонд, а будущий: сумма окладов × 1.05.',
        explain: 'Сегодняшний фонд в лимит помещается, а будущий — уже нет. Проверка должна смотреть на то, что получится после изменения.',
        wrong: [
          'IF (SELECT SUM(Salary) FROM Employees) <= 4500000 UPDATE Employees SET Salary = Salary * 1.05; ELSE INSERT INTO SalaryLog (Note) VALUES (N\'Фонда не хватает\');'
        ],
        alsoOk: [
          'IF (SELECT SUM(Salary * 1.05) FROM Employees) > 4500000 BEGIN INSERT INTO SalaryLog VALUES (N\'Фонда не хватает\'); END ELSE BEGIN UPDATE Employees SET Salary *= 1.05; END'
        ]
      },
      {
        id: 't21-3', level: 2, title: 'Записал и передал дальше', tags: ['TRY CATCH', 'THROW'], write: true,
        setup: 'CREATE TABLE ErrorLog (\n    ErrNum int NOT NULL,\n    ErrText nvarchar(4000) NOT NULL\n);',
        text: '<p>Добавьте в <code>LoanProducts</code> продукт: номер 1, «Зелёный кредит», ставка от 10 до 15, срок до 36 месяцев. Номер 1 занят, и команда упадёт. Поймайте ошибку, запишите её номер и текст в <code>ErrorLog</code> (<code>ErrNum</code>, <code>ErrText</code>) и <b>передайте ту же ошибку дальше</b>, чтобы программа узнала о неудаче. Скрипт должен закончиться ошибкой 2627.</p>',
        solution: 'BEGIN TRY\n' +
          '    INSERT INTO LoanProducts (ProductID, ProductName, MinRate, MaxRate, MaxTermMonths)\n' +
          '    VALUES (1, N\'Зелёный кредит\', 10, 15, 36);\n' +
          'END TRY\n' +
          'BEGIN CATCH\n' +
          '    INSERT INTO ErrorLog (ErrNum, ErrText)\n' +
          '    VALUES (ERROR_NUMBER(), ERROR_MESSAGE());\n' +
          '\n' +
          '    THROW;\n' +
          'END CATCH;',
        check: { error: true, require: [['BEGIN\\s+CATCH', 'Ошибку нужно поймать блоком CATCH.']] },
        probe: 'SELECT ErrNum, ErrText FROM ErrorLog',
        hint: 'THROW без параметров внутри CATCH повторяет пойманную ошибку.',
        explain: 'THROW прерывает скрипт, поэтому запись в журнал стоит до него.',
        wrong: [
          'BEGIN TRY INSERT INTO LoanProducts (ProductID, ProductName, MinRate, MaxRate, MaxTermMonths) VALUES (1, N\'Зелёный кредит\', 10, 15, 36); END TRY BEGIN CATCH INSERT INTO ErrorLog (ErrNum, ErrText) VALUES (ERROR_NUMBER(), ERROR_MESSAGE()); END CATCH;',
          'BEGIN TRY INSERT INTO LoanProducts (ProductID, ProductName, MinRate, MaxRate, MaxTermMonths) VALUES (1, N\'Зелёный кредит\', 10, 15, 36); END TRY BEGIN CATCH THROW; INSERT INTO ErrorLog (ErrNum, ErrText) VALUES (ERROR_NUMBER(), ERROR_MESSAGE()); END CATCH;'
        ]
      },
      {
        id: 't21-4', level: 3, title: 'Рабочие дни ноября', tags: ['WHILE', 'даты'], write: true,
        setup: 'CREATE TABLE WorkDays (D date NOT NULL PRIMARY KEY);',
        text: '<p>Кадрам нужен список рабочих дней. Заполните <code>WorkDays</code> всеми датами ноября 2026 года, кроме суббот и воскресений.</p>' +
          '<p>Номер дня недели удобно считать так: <code>DATEDIFF(day, \'19000101\', @D) % 7</code>. 1 января 1900 года был понедельник, поэтому 0 — это понедельник, 5 — суббота, 6 — воскресенье. От настроек языка сервера такой способ не зависит.</p>',
        solution: 'DECLARE @D date = \'20261101\';\n' +
          '\n' +
          'WHILE @D <= \'20261130\'\n' +
          'BEGIN\n' +
          '    IF DATEDIFF(day, \'19000101\', @D) % 7 < 5\n' +
          '        INSERT INTO WorkDays (D) VALUES (@D);\n' +
          '    SET @D = DATEADD(day, 1, @D);\n' +
          'END',
        probe: 'SELECT D FROM WorkDays',
        hint: 'Дата идёт с 1-го по 30-е, шаг — один день. Выходной просто не вставляем, но дату всё равно сдвигаем.',
        wrong: [
          'DECLARE @D date = \'20261101\'; WHILE @D <= \'20261130\' BEGIN INSERT INTO WorkDays (D) VALUES (@D); SET @D = DATEADD(day, 1, @D); END',
          'DECLARE @D date = \'20261101\'; WHILE @D < \'20261130\' BEGIN IF DATEDIFF(day, \'19000101\', @D) % 7 < 5 INSERT INTO WorkDays (D) VALUES (@D); SET @D = DATEADD(day, 1, @D); END'
        ],
        alsoOk: [
          'INSERT INTO WorkDays (D) SELECT DATEADD(day, value, \'20261101\') FROM GENERATE_SERIES(0, 29) WHERE DATEDIFF(day, \'19000101\', DATEADD(day, value, \'20261101\')) % 7 NOT IN (5, 6);'
        ]
      },
      {
        id: 't21-5', level: 3, title: 'Сортировка по выбору', tags: ['динамический SQL'],
        text: '<p>В отчёте о филиалах пользователь сам выбирает столбец сортировки. Объявите <code>@Sort sysname = N\'OpenDate\'</code> и динамическим запросом выведите <code>BranchName</code>, <code>City</code>, <code>OpenDate</code> из <code>Branches</code>, отсортировав по столбцу из переменной. Имя столбца оберните в <code>QUOTENAME</code>.</p>',
        solution: 'DECLARE @Sort sysname = N\'OpenDate\';\n' +
          'DECLARE @sql nvarchar(max) =\n' +
          '    N\'SELECT BranchName, City, OpenDate FROM Branches ORDER BY \' + QUOTENAME(@Sort) + N\';\';\n' +
          '\n' +
          'EXEC sp_executesql @sql;',
        check: {
          order: [[2, 'asc']],
          require: [
            ['QUOTENAME\\s*\\(\\s*@Sort\\s*\\)', 'Имя столбца возьмите через QUOTENAME(@Sort).'],
            ['\\bEXEC(UTE)?\\b', 'Выполните собранный запрос через EXEC sp_executesql.']
          ]
        },
        explain: 'ORDER BY @Sort не сработал бы: переменная — это значение, а не имя столбца.',
        wrong: [
          'DECLARE @Sort sysname = N\'OpenDate\'; EXEC sp_executesql N\'SELECT BranchName, City, OpenDate FROM Branches ORDER BY @s;\', N\'@s sysname\', @s = @Sort;',
          'DECLARE @Sort sysname = N\'City\'; DECLARE @sql nvarchar(max) = N\'SELECT BranchName, City, OpenDate FROM Branches ORDER BY \' + QUOTENAME(@Sort); EXEC sp_executesql @sql;'
        ]
      },
      {
        id: 't21-6', level: 4, title: 'Платёж по очереди', tags: ['курсор', 'WHILE'], write: true,
        setup: 'CREATE TABLE Debts (\n' +
          '    DebtID int NOT NULL PRIMARY KEY,\n' +
          '    DueDate date NOT NULL,\n' +
          '    Amount decimal(18, 2) NOT NULL,\n' +
          '    Paid decimal(18, 2) NOT NULL DEFAULT 0\n' +
          ');\n' +
          'INSERT INTO Debts (DebtID, DueDate, Amount) VALUES\n' +
          '    (1, \'20261215\', 4000), (2, \'20260915\', 3500), (3, \'20261015\', 6000), (4, \'20261115\', 2000);',
        text: '<p>Клиент внёс 10 000 сомов на все свои долги сразу. Деньги гасят долги <b>по очереди, начиная с самого раннего срока</b> (<code>DueDate</code>): сначала целиком первый, потом второй… На последний денег может хватить лишь частично. Запишите в <code>Debts.Paid</code>, сколько досталось каждому долгу. Здесь результат каждого шага зависит от предыдущего, поэтому цикл уместен.</p>',
        solution: 'DECLARE @Rest decimal(18, 2) = 10000, @ID int, @Amount decimal(18, 2), @Pay decimal(18, 2);\n' +
          '\n' +
          'DECLARE d CURSOR LOCAL FAST_FORWARD FOR\n' +
          '    SELECT DebtID, Amount FROM Debts ORDER BY DueDate;\n' +
          'OPEN d;\n' +
          'FETCH NEXT FROM d INTO @ID, @Amount;\n' +
          '\n' +
          'WHILE @@FETCH_STATUS = 0 AND @Rest > 0\n' +
          'BEGIN\n' +
          '    SET @Pay = CASE WHEN @Rest >= @Amount THEN @Amount ELSE @Rest END;\n' +
          '    UPDATE Debts SET Paid = @Pay WHERE DebtID = @ID;\n' +
          '    SET @Rest -= @Pay;\n' +
          '\n' +
          '    FETCH NEXT FROM d INTO @ID, @Amount;\n' +
          'END\n' +
          '\n' +
          'CLOSE d;\n' +
          'DEALLOCATE d;',
        probe: 'SELECT DebtID, Paid FROM Debts',
        hint: 'Держите остаток денег в переменной. На каждый долг идёт меньшее из двух: сам долг или остаток.',
        explain: 'Без ORDER BY DueDate в запросе курсора деньги ушли бы сначала на долг с меньшим номером, а не на самый ранний.',
        wrong: [
          'DECLARE @Rest decimal(18, 2) = 10000, @ID int, @Amount decimal(18, 2), @Pay decimal(18, 2); DECLARE d CURSOR LOCAL FAST_FORWARD FOR SELECT DebtID, Amount FROM Debts ORDER BY DebtID; OPEN d; FETCH NEXT FROM d INTO @ID, @Amount; WHILE @@FETCH_STATUS = 0 AND @Rest > 0 BEGIN SET @Pay = CASE WHEN @Rest >= @Amount THEN @Amount ELSE @Rest END; UPDATE Debts SET Paid = @Pay WHERE DebtID = @ID; SET @Rest -= @Pay; FETCH NEXT FROM d INTO @ID, @Amount; END CLOSE d; DEALLOCATE d;'
        ],
        alsoOk: [
          'WITH x AS (SELECT DebtID, Amount, Paid, SUM(Amount) OVER (ORDER BY DueDate ROWS UNBOUNDED PRECEDING) - Amount AS Prev FROM Debts) UPDATE x SET Paid = CASE WHEN Prev >= 10000 THEN 0 WHEN 10000 - Prev >= Amount THEN Amount ELSE 10000 - Prev END;'
        ]
      },
      {
        id: 't21-7', level: 5, title: 'Ревизия базы', tags: ['динамический SQL', 'sys.tables'], write: true,
        setup: 'CREATE TABLE TableSizes (\n' +
          '    TableName sysname NOT NULL PRIMARY KEY,\n' +
          '    RowsCnt int NOT NULL\n' +
          ');',
        text: '<p>Администратор просит снимок базы: сколько строк в каждой таблице. Заполните <code>TableSizes</code>: по строке на каждую таблицу из <code>sys.tables</code>, <b>кроме самой</b> <code>TableSizes</code>. Имена таблиц в скрипте не перечисляйте: завтра появится новая, и она тоже должна попасть в снимок.</p>',
        solution: 'DECLARE @Table sysname, @sql nvarchar(max);\n' +
          '\n' +
          'DECLARE t CURSOR LOCAL FAST_FORWARD FOR\n' +
          '    SELECT name FROM sys.tables WHERE name <> N\'TableSizes\';\n' +
          'OPEN t;\n' +
          'FETCH NEXT FROM t INTO @Table;\n' +
          '\n' +
          'WHILE @@FETCH_STATUS = 0\n' +
          'BEGIN\n' +
          '    SET @sql = N\'INSERT INTO TableSizes (TableName, RowsCnt) SELECT @t, COUNT(*) FROM \' + QUOTENAME(@Table) + N\';\';\n' +
          '    EXEC sp_executesql @sql, N\'@t sysname\', @t = @Table;\n' +
          '\n' +
          '    FETCH NEXT FROM t INTO @Table;\n' +
          'END\n' +
          '\n' +
          'CLOSE t;\n' +
          'DEALLOCATE t;',
        probe: 'SELECT TableName, RowsCnt FROM TableSizes',
        check: { require: [['sys\\.tables|INFORMATION_SCHEMA', 'Список таблиц возьмите из sys.tables.']] },
        hint: 'Два пути: курсор по sys.tables с динамическим INSERT на каждом шаге или один длинный запрос, склеенный через STRING_AGG и UNION ALL.',
        wrong: [
          'DECLARE @sql nvarchar(max) = (SELECT STRING_AGG(CAST(N\'SELECT \'\'\' + name + N\'\'\', COUNT(*) FROM \' + QUOTENAME(name) AS nvarchar(max)), N\' UNION ALL \') FROM sys.tables); SET @sql = N\'INSERT INTO TableSizes \' + @sql; EXEC sp_executesql @sql;'
        ],
        alsoOk: [
          'DECLARE @sql nvarchar(max) = (SELECT STRING_AGG(CAST(N\'SELECT N\'\'\' + name + N\'\'\', COUNT(*) FROM \' + QUOTENAME(name) AS nvarchar(max)), N\' UNION ALL \') FROM sys.tables WHERE name <> N\'TableSizes\'); SET @sql = N\'INSERT INTO TableSizes (TableName, RowsCnt) \' + @sql; EXEC sp_executesql @sql;'
        ]
      }
    ],
    exam: [
      {
        id: 'ex-m21-1', pts: 2, title: 'Решение о рекламе', write: true,
        setup: 'CREATE TABLE Decisions (Note nvarchar(50) NOT NULL, Cnt int NOT NULL);',
        text: '<p>Маркетинг решает, рекламировать ли мобильное приложение. Посчитайте в переменную число <b>проведённых</b> операций (<code>Status</code> «Проведена») через канал «Мобильное приложение» за октябрь 2026 года. Если их <b>больше 140</b>, добавьте в таблицу <code>Decisions</code> строку «Реклама не нужна», иначе — «Запускаем рекламу». Число операций запишите в столбец <code>Cnt</code>.</p>',
        solution: 'DECLARE @Cnt int = (\n' +
          '    SELECT COUNT(*)\n' +
          '    FROM Transactions\n' +
          '    WHERE Channel = N\'Мобильное приложение\' AND Status = N\'Проведена\'\n' +
          '      AND TransDate >= \'20261001\' AND TransDate < \'20261101\');\n' +
          '\n' +
          'IF @Cnt > 140\n' +
          '    INSERT INTO Decisions (Note, Cnt) VALUES (N\'Реклама не нужна\', @Cnt);\n' +
          'ELSE\n' +
          '    INSERT INTO Decisions (Note, Cnt) VALUES (N\'Запускаем рекламу\', @Cnt);',
        probe: 'SELECT Note, Cnt FROM Decisions',
        explain: '<p>Число считается один раз и лежит в переменной: она нужна и в условии, и во вставке. Без <code>ELSE</code> в таблицу могли бы попасть обе строки.</p>',
        wrong: [
          'DECLARE @Cnt int = (SELECT COUNT(*) FROM Transactions WHERE Channel = N\'Мобильное приложение\' AND TransDate >= \'20261001\' AND TransDate < \'20261101\'); IF @Cnt > 140 INSERT INTO Decisions (Note, Cnt) VALUES (N\'Реклама не нужна\', @Cnt); ELSE INSERT INTO Decisions (Note, Cnt) VALUES (N\'Запускаем рекламу\', @Cnt);'
        ],
        alsoOk: [
          'INSERT INTO Decisions (Note, Cnt) SELECT IIF(COUNT(*) > 140, N\'Реклама не нужна\', N\'Запускаем рекламу\'), COUNT(*) FROM Transactions WHERE Channel = N\'Мобильное приложение\' AND Status = N\'Проведена\' AND TransDate >= \'20261001\' AND TransDate < \'20261101\';'
        ]
      },
      {
        id: 'ex-m21-2', pts: 2, title: 'Удалить клиента целиком', write: true,
        setup: 'CREATE TABLE ErrorLog (\n    ErrNum int NOT NULL,\n    ErrText nvarchar(4000) NOT NULL\n);',
        text: '<p>Клиент № 2 попросил удалить свои данные. Скрипт должен удалить по порядку операции по его счетам, сами счета и строку клиента. Но у клиента есть кредиты, поэтому на последнем шаге база ответит ошибкой 547. Напишите скрипт так, чтобы в этом случае <b>не удалилось ничего</b>, а номер и текст ошибки попали в <code>ErrorLog</code> (<code>ErrNum</code>, <code>ErrText</code>). Сам скрипт завершается без ошибки.</p>',
        solution: 'BEGIN TRY\n' +
          '    BEGIN TRANSACTION;\n' +
          '\n' +
          '    DELETE FROM Transactions\n' +
          '    WHERE AccountID IN (SELECT AccountID FROM Accounts WHERE ClientID = 2);\n' +
          '\n' +
          '    DELETE FROM Accounts WHERE ClientID = 2;\n' +
          '    DELETE FROM Clients WHERE ClientID = 2;\n' +
          '\n' +
          '    COMMIT;\n' +
          'END TRY\n' +
          'BEGIN CATCH\n' +
          '    IF XACT_STATE() <> 0 ROLLBACK;\n' +
          '\n' +
          '    INSERT INTO ErrorLog (ErrNum, ErrText)\n' +
          '    VALUES (ERROR_NUMBER(), ERROR_MESSAGE());\n' +
          'END CATCH;',
        probe: ['SELECT COUNT(*) AS Cnt FROM Transactions', 'SELECT AccountID FROM Accounts WHERE ClientID = 2', 'SELECT ErrNum, ErrText FROM ErrorLog'],
        check: {
          require: [
            ['DELETE\\s+(FROM\\s+)?(dbo\\.)?Transactions|DELETE\\s+\\w+\\s+FROM\\s+(dbo\\.)?Transactions', 'Начните с удаления операций по счетам клиента.'],
            ['DELETE\\s+(FROM\\s+)?(dbo\\.)?Clients', 'Последний шаг — удаление самого клиента.']
          ]
        },
        explain: '<p>Без транзакции операции и счета исчезли бы, а клиент остался бы: первые две команды успели выполниться. Журнал пишут после <code>ROLLBACK</code>, иначе откат сотрёт и его.</p>',
        wrong: [
          'BEGIN TRY DELETE FROM Transactions WHERE AccountID IN (SELECT AccountID FROM Accounts WHERE ClientID = 2); DELETE FROM Accounts WHERE ClientID = 2; DELETE FROM Clients WHERE ClientID = 2; END TRY BEGIN CATCH INSERT INTO ErrorLog (ErrNum, ErrText) VALUES (ERROR_NUMBER(), ERROR_MESSAGE()); END CATCH;',
          'BEGIN TRY BEGIN TRANSACTION; DELETE FROM Transactions WHERE AccountID IN (SELECT AccountID FROM Accounts WHERE ClientID = 2); DELETE FROM Accounts WHERE ClientID = 2; DELETE FROM Clients WHERE ClientID = 2; COMMIT; END TRY BEGIN CATCH INSERT INTO ErrorLog (ErrNum, ErrText) VALUES (ERROR_NUMBER(), ERROR_MESSAGE()); IF XACT_STATE() <> 0 ROLLBACK; END CATCH;'
        ],
        alsoOk: [
          'SET XACT_ABORT ON; BEGIN TRY BEGIN TRAN; DELETE t FROM Transactions t JOIN Accounts a ON a.AccountID = t.AccountID WHERE a.ClientID = 2; DELETE FROM Accounts WHERE ClientID = 2; DELETE FROM Clients WHERE ClientID = 2; COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; INSERT INTO ErrorLog VALUES (ERROR_NUMBER(), ERROR_MESSAGE()); END CATCH;'
        ]
      },
      {
        id: 'ex-m21-3', pts: 2, title: 'Счётчик без цикла', write: true,
        setup: 'ALTER TABLE Employees ADD LoansCnt int NOT NULL DEFAULT 0;',
        text: '<p>В таблицу <code>Employees</code> добавили столбец <code>LoansCnt</code> — сколько кредитов оформил сотрудник (<code>Loans.EmployeeID</code>). Его заполняет курсор. Замените курсор <b>одной командой</b> <code>UPDATE</code>. У сотрудников без кредитов должен быть 0, а не NULL.</p>',
        starter: 'DECLARE @ID int;\n' +
          '\n' +
          'DECLARE e CURSOR LOCAL FAST_FORWARD FOR SELECT EmployeeID FROM Employees;\n' +
          'OPEN e;\n' +
          'FETCH NEXT FROM e INTO @ID;\n' +
          '\n' +
          'WHILE @@FETCH_STATUS = 0\n' +
          'BEGIN\n' +
          '    UPDATE Employees\n' +
          '    SET LoansCnt = (SELECT COUNT(*) FROM Loans WHERE EmployeeID = @ID)\n' +
          '    WHERE EmployeeID = @ID;\n' +
          '    FETCH NEXT FROM e INTO @ID;\n' +
          'END\n' +
          '\n' +
          'CLOSE e;\n' +
          'DEALLOCATE e;',
        solution: 'UPDATE e\n' +
          'SET LoansCnt = (SELECT COUNT(*) FROM Loans l WHERE l.EmployeeID = e.EmployeeID)\n' +
          'FROM Employees e;',
        probe: 'SELECT EmployeeID, LoansCnt FROM Employees',
        check: { forbid: [['\\bCURSOR\\b|\\bWHILE\\b', 'Решите без курсора и цикла.']] },
        explain: '<p>Переменная <code>@ID</code> из цикла превращается в ссылку на строку внешнего запроса: <code>l.EmployeeID = e.EmployeeID</code>. <code>COUNT(*)</code> в подзапросе по пустому набору вернёт 0.</p>',
        wrong: [
          'UPDATE Employees SET LoansCnt = (SELECT COUNT(*) FROM Loans);',
          'UPDATE e SET LoansCnt = (SELECT COUNT(*) FROM Loans l WHERE l.EmployeeID = e.EmployeeID AND l.Status = N\'Активен\') FROM Employees e;'
        ],
        alsoOk: [
          'WITH x AS (SELECT EmployeeID, COUNT(*) AS Cnt FROM Loans GROUP BY EmployeeID) UPDATE e SET LoansCnt = ISNULL(x.Cnt, 0) FROM Employees e LEFT JOIN x ON x.EmployeeID = e.EmployeeID;',
          'UPDATE Employees SET LoansCnt = (SELECT COUNT(*) FROM Loans WHERE Loans.EmployeeID = Employees.EmployeeID);'
        ]
      },
      {
        id: 'ex-m21-4', pts: 2, title: 'Разрез по любому столбцу',
        text: '<p>Отчёт показывает число клиентов в разрезе столбца, который выбирает пользователь. Объявите <code>@Column sysname = N\'ClientType\'</code> и динамическим запросом выведите два столбца: <code>Value</code> — значение выбранного столбца таблицы <code>Clients</code> и <code>Cnt</code> — число клиентов с ним. Имя столбца берите только из переменной и через <code>QUOTENAME</code>.</p>',
        solution: 'DECLARE @Column sysname = N\'ClientType\';\n' +
          'DECLARE @sql nvarchar(max) =\n' +
          '    N\'SELECT \' + QUOTENAME(@Column) + N\' AS Value, COUNT(*) AS Cnt\n' +
          '      FROM Clients\n' +
          '      GROUP BY \' + QUOTENAME(@Column) + N\';\';\n' +
          '\n' +
          'EXEC sp_executesql @sql;',
        check: { names: true, require: [['QUOTENAME\\s*\\(\\s*@Column\\s*\\)', 'Имя столбца возьмите через QUOTENAME(@Column).'], ['\\bEXEC(UTE)?\\b', 'Нужен динамический запрос.']] },
        explain: '<p>Имя столбца нельзя передать параметром: в <code>GROUP BY @c</code> сервер увидит значение, а не столбец, и ответит ошибкой. Поэтому имя входит в текст запроса, но в квадратных скобках от <code>QUOTENAME</code>.</p>',
        wrong: [
          'DECLARE @Column sysname = N\'City\'; DECLARE @sql nvarchar(max) = N\'SELECT \' + QUOTENAME(@Column) + N\' AS Value, COUNT(*) AS Cnt FROM Clients GROUP BY \' + QUOTENAME(@Column); EXEC sp_executesql @sql;',
          'SELECT ClientType AS Value, COUNT(*) AS Cnt FROM Clients GROUP BY ClientType;'
        ],
        alsoOk: [
          'DECLARE @Column sysname = N\'ClientType\', @q nvarchar(max), @c nvarchar(200); SET @c = QUOTENAME(@Column); SET @q = CONCAT(N\'SELECT \', @c, N\' AS Value, COUNT(*) AS Cnt FROM Clients GROUP BY \', @c); EXEC (@q);'
        ]
      }
    ]
  }
);
