/* Модуль 22 «Хранимые процедуры»: игры, тренажёр, экзамен. Формат — docs/КОНТЕНТ.md */
COURSE.addBank('m22', {
    games: {
      cards: [
        ['Хранимая процедура', 'Скрипт с именем, который лежит в базе', 'Кнопка на кофейном автомате: рецепт внутри, вы только нажимаете'],
        ['EXEC', 'Вызвать процедуру', 'Нажать кнопку'],
        ['Параметр', 'Значение, которое передают при вызове', 'Сколько сахара положить'],
        ['Значение по умолчанию', 'Подставляется, если параметр не указан', 'Не выбрали размер — нальют средний'],
        ['OUTPUT', 'Процедура кладёт ответ в вашу переменную', 'Дали пустой конверт — вернули с письмом'],
        ['RETURN', 'Выйти из процедуры и вернуть целое число', 'Поднятый палец: получилось или нет'],
        ['SET NOCOUNT ON', 'Не присылать «затронуто строк» после каждой команды', 'Продавец не комментирует каждое своё движение'],
        ['Табличный параметр', 'Передать в процедуру сразу список', 'Дать весь список покупок, а не звонить по каждой'],
        ['@@ROWCOUNT', 'Сколько строк задела последняя команда', 'Спросить сразу: «Сколько штук отгрузили?»']
      ],
      words: [['PROCEDURE', 'CREATE … — создать скрипт с именем'], ['EXEC', 'Вызвать по имени'], ['OUTPUT', 'Параметр, через который возвращается ответ'], ['RETURN', 'Выйти и вернуть целое число'], ['NOCOUNT', 'SET … ON — без сообщений о числе строк'], ['READONLY', 'Обязательное слово у табличного параметра'], ['DEFAULT', 'Значение, если ничего не передали'], ['ALTER', 'Изменить готовую процедуру'], ['COMMIT', 'Подтвердить транзакцию'], ['ROLLBACK', 'Отменить транзакцию']],
      tasks: [
        ['q', 'Почему перед `EXEC` нужен `GO`, если процедура создаётся в том же файле?', ['Иначе EXEC станет частью самой процедуры', 'Иначе процедура удалится', 'Так быстрее'], 'Тело процедуры — всё до конца пакета, даже строки после END.'],
        ['tf', 'Если при вызове забыть слово `OUTPUT`, сервер выдаст ошибку', false, 'Ошибки не будет: переменная просто останется прежней. Поэтому забытое OUTPUT трудно заметить.'],
        ['tf', '`RETURN` может вернуть текст', false, 'Только целое число. Для текста, суммы или даты есть параметр OUTPUT.'],
        ['pairs', 'Чем вернуть ответ?', [['Список клиентов', 'SELECT'], ['Номер новой заявки', 'OUTPUT'], ['Код «уже закрыт»', 'RETURN'], ['Продолжать нельзя', 'THROW']], ''],
        ['order', 'Части надёжной процедуры', ['SET NOCOUNT, XACT_ABORT ON', 'Проверка параметров', 'BEGIN TRANSACTION', 'Изменения', 'COMMIT'], 'Проверки — до транзакции, чтобы не держать блокировки зря.'],
        ['bug', 'Списали деньги, но проверка не работает. Где ошибка?', ['UPDATE Accounts SET Balance -= @Sum WHERE AccountID = @ID;', 'PRINT N\'Готово\';', 'IF @@ROWCOUNT = 0', '    THROW 50002, N\'Счёт не найден\', 1;'], 1, 'Между UPDATE и проверкой стоит другая команда, и @@ROWCOUNT уже относится к ней.'],
        ['bug', 'Журнал ошибок всегда пуст. Какая строка стоит не на своём месте?', ['BEGIN CATCH', '    INSERT INTO ErrorLog VALUES (ERROR_NUMBER());', '    IF @@TRANCOUNT > 0 ROLLBACK;', '    THROW;', 'END CATCH'], 1, 'Запись сделана до отката и отменяется вместе с ним. Сначала ROLLBACK, потом журнал.'],
        ['gap', 'Верните в переменную число клиентов', 'DECLARE @n int; EXEC sp_executesql N\'SELECT @c = COUNT(*) FROM Clients\', N\'@c int OUTPUT\', @c = @n {OUTPUT}; {SELECT} @n', ['RETURN', 'READONLY', 'PRINT'], 'OUTPUT нужен и в описании, и в вызове.'],
        ['build', 'Соберите: узнать имена всех процедур базы', 'SELECT | name | FROM | sys.procedures', ['EXEC', 'sys.tables'], 'Список процедур хранит сама база.'],
        ['sort', 'Где это пишут?', [['При создании процедуры', ['@City nvarchar(50) = NULL', 'AS BEGIN … END', '@List dbo.IdList READONLY']], ['При вызове', ['@City = N\'Ош\'', '@Total = @Sum OUTPUT']]], 'При создании указывают тип, при вызове — значение.'],
        ['q', '`WHERE (@City IS NULL OR City = @City)`. Что вернёт процедура, если `@City` не указан?', ['Клиентов из всех городов', 'Клиентов без города', 'Ничего', 'Ошибку'], '@City IS NULL верно для каждой строки, и фильтр как будто исчезает.'],
        ['q', 'Два кассира одновременно снимают деньги с одного счёта. Что спасёт от минуса?', ['`UPDATE … WHERE Balance >= @Sum`', 'Проверка остатка через `IF` до `UPDATE`', 'Команда `PRINT` после списания'], 'Проверка и списание происходят одной командой, между ними никто не вклинится.'],
        ['tf', 'Процедура создастся, даже если в ней указана таблица, которой нет', true, 'Сервер решит, что таблица появится позже. Ошибка будет при первом вызове.'],
        ['res', 'SELECT ISNULL(SUM(Amount), 0) FROM Loans WHERE ClientID = 1', ['NULL', '1', 'Ошибка'], 'Кредитов у клиента 1 нет. SUM по пустому набору — NULL, а ISNULL превращает его в 0.']
      ]
    },
    trainer: [
      {
        id: 't22-1', level: 1, title: 'Кто работает в филиале', tags: ['CREATE PROCEDURE'], write: true,
        text: '<p>Создайте процедуру <code>dbo.BranchStaff</code> с параметром <code>@BranchID int</code>. Она возвращает <code>FullName</code>, <code>Position</code> и <code>Salary</code> сотрудников филиала, от большего оклада к меньшему.</p>',
        solution: 'CREATE OR ALTER PROCEDURE dbo.BranchStaff\n' +
          '    @BranchID int\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT ON;\n' +
          '\n' +
          '    SELECT FullName, Position, Salary\n' +
          '    FROM Employees\n' +
          '    WHERE BranchID = @BranchID\n' +
          '    ORDER BY Salary DESC;\n' +
          'END;',
        probe: [
          { sql: 'EXEC dbo.BranchStaff 4;', ordered: true, msg: 'Список сотрудников филиала 4 не тот или идёт в другом порядке' },
          { sql: 'EXEC dbo.BranchStaff @BranchID = 5;', ordered: true }
        ],
        wrong: [
          'CREATE PROCEDURE dbo.BranchStaff @BranchID int AS SELECT FullName, Position, Salary FROM Employees WHERE BranchID = @BranchID ORDER BY Salary;',
          'CREATE PROCEDURE dbo.BranchStaff @BranchID int AS SELECT FullName, Position, Salary FROM Employees ORDER BY Salary DESC;'
        ],
        alsoOk: [
          'CREATE PROC BranchStaff @BranchID int AS SELECT e.FullName, e.Position, e.Salary FROM dbo.Employees AS e WHERE e.BranchID = @BranchID ORDER BY 3 DESC;'
        ]
      },
      {
        id: 't22-2', level: 2, title: 'Обороты за период', tags: ['параметры', 'даты'], write: true,
        text: '<p>Создайте процедуру <code>dbo.Turnover</code> с параметрами <code>@From date</code> и <code>@To date = NULL</code>. Она возвращает одну строку: число <code>Cnt</code> и сумму <code>Total</code> операций в статусе «Проведена» с даты <code>@From</code> <b>включительно</b> до даты <code>@To</code>, <b>не включая</b> её. Если <code>@To</code> не указана, берётся один месяц начиная с <code>@From</code>.</p>',
        solution: 'CREATE OR ALTER PROCEDURE dbo.Turnover\n' +
          '    @From date,\n' +
          '    @To date = NULL\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT ON;\n' +
          '\n' +
          '    IF @To IS NULL\n' +
          '        SET @To = DATEADD(month, 1, @From);\n' +
          '\n' +
          '    SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total\n' +
          '    FROM Transactions\n' +
          '    WHERE Status = N\'Проведена\' AND TransDate >= @From AND TransDate < @To;\n' +
          'END;',
        probe: [
          { sql: 'EXEC dbo.Turnover \'20260901\', \'20261001\';', msg: 'За сентябрь вернулось не то' },
          { sql: 'EXEC dbo.Turnover \'20260901\';', msg: 'Без второй даты должен считаться один месяц — тот же сентябрь' },
          { sql: 'EXEC dbo.Turnover @From = \'20260115\', @To = \'20260116\';', msg: 'Период в один день: 15 января' }
        ],
        hint: 'Параметр — обычная переменная: если он NULL, положите в него нужную дату через SET.',
        wrong: [
          'CREATE PROCEDURE dbo.Turnover @From date, @To date = NULL AS SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total FROM Transactions WHERE Status = N\'Проведена\' AND TransDate >= @From AND TransDate < @To;',
          'CREATE PROCEDURE dbo.Turnover @From date, @To date = NULL AS SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total FROM Transactions WHERE Status = N\'Проведена\' AND CAST(TransDate AS date) BETWEEN @From AND ISNULL(@To, DATEADD(month, 1, @From));'
        ],
        alsoOk: [
          'CREATE PROC dbo.Turnover @From date, @To date = NULL AS SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total FROM Transactions WHERE Status = N\'Проведена\' AND TransDate >= @From AND TransDate < ISNULL(@To, DATEADD(month, 1, @From));'
        ]
      },
      {
        id: 't22-3', level: 2, title: 'Вилка окладов', tags: ['OUTPUT'], write: true,
        text: '<p>Создайте процедуру <code>dbo.SalaryRange</code> с параметрами <code>@BranchID int</code>, <code>@MinSalary decimal(18, 2) OUTPUT</code> и <code>@MaxSalary decimal(18, 2) OUTPUT</code>. Она находит наименьший и наибольший оклад в филиале и возвращает их через параметры. Таблиц процедура не выводит.</p>',
        solution: 'CREATE OR ALTER PROCEDURE dbo.SalaryRange\n' +
          '    @BranchID int,\n' +
          '    @MinSalary decimal(18, 2) OUTPUT,\n' +
          '    @MaxSalary decimal(18, 2) OUTPUT\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT ON;\n' +
          '\n' +
          '    SELECT @MinSalary = MIN(Salary), @MaxSalary = MAX(Salary)\n' +
          '    FROM Employees\n' +
          '    WHERE BranchID = @BranchID;\n' +
          'END;',
        probe: [
          {
            sql: 'DECLARE @a decimal(18, 2), @b decimal(18, 2); EXEC dbo.SalaryRange 4, @a OUTPUT, @b OUTPUT; SELECT @a AS MinSalary, @b AS MaxSalary;',
            msg: 'Для филиала 4 вернулись не те оклады'
          },
          {
            sql: 'DECLARE @a decimal(18, 2), @b decimal(18, 2); EXEC dbo.SalaryRange @BranchID = 1, @MaxSalary = @b OUTPUT, @MinSalary = @a OUTPUT; SELECT @a AS MinSalary, @b AS MaxSalary;'
          }
        ],
        wrong: [
          'CREATE PROCEDURE dbo.SalaryRange @BranchID int, @MinSalary decimal(18, 2), @MaxSalary decimal(18, 2) AS SELECT @MinSalary = MIN(Salary), @MaxSalary = MAX(Salary) FROM Employees WHERE BranchID = @BranchID;',
          'CREATE PROCEDURE dbo.SalaryRange @BranchID int, @MinSalary decimal(18, 2) OUTPUT, @MaxSalary decimal(18, 2) OUTPUT AS SELECT MIN(Salary), MAX(Salary) FROM Employees WHERE BranchID = @BranchID;'
        ],
        alsoOk: [
          'CREATE PROC dbo.SalaryRange @BranchID int, @MinSalary decimal(18, 2) OUT, @MaxSalary decimal(18, 2) OUT AS BEGIN SET @MinSalary = (SELECT MIN(Salary) FROM Employees WHERE BranchID = @BranchID); SET @MaxSalary = (SELECT MAX(Salary) FROM Employees WHERE BranchID = @BranchID); END'
        ]
      },
      {
        id: 't22-4', level: 3, title: 'Сколько удалили', tags: ['RETURN', '@@ROWCOUNT'], write: true,
        text: '<p>Старые курсы валют чистят раз в год. Создайте процедуру <code>dbo.PurgeRates</code> с параметром <code>@Before date</code>. Она удаляет из <code>CurrencyRates</code> курсы с датой <b>раньше</b> <code>@Before</code>, печатает сообщение <code>PRINT N\'Очистка закончена\'</code> и возвращает через <code>RETURN</code> число удалённых строк.</p>',
        solution: 'CREATE OR ALTER PROCEDURE dbo.PurgeRates\n' +
          '    @Before date\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT ON;\n' +
          '    DECLARE @Rows int;\n' +
          '\n' +
          '    DELETE FROM CurrencyRates WHERE RateDate < @Before;\n' +
          '    SET @Rows = @@ROWCOUNT;\n' +
          '\n' +
          '    PRINT N\'Очистка закончена\';\n' +
          '    RETURN @Rows;\n' +
          'END;',
        probe: [
          { sql: 'DECLARE @n int; EXEC @n = dbo.PurgeRates \'20250203\'; SELECT @n AS Deleted;', msg: 'Число удалённых строк не то' },
          { sql: 'DECLARE @n int; EXEC @n = dbo.PurgeRates \'20250203\'; SELECT @n AS Deleted;', msg: 'Повторный вызов ничего не удаляет — должен вернуться 0' },
          'SELECT MIN(RateDate) AS FirstDate, COUNT(*) AS Cnt FROM CurrencyRates'
        ],
        check: { require: [['\\bPRINT\\b', 'Процедура должна напечатать сообщение через PRINT.']] },
        hint: 'PRINT обнуляет @@ROWCOUNT. Сохраните число строк в переменную сразу после DELETE.',
        explain: '@@ROWCOUNT живёт до следующей команды. Прочитанный после PRINT, он всегда вернёт 0.',
        wrong: [
          'CREATE PROCEDURE dbo.PurgeRates @Before date AS SET NOCOUNT ON; DELETE FROM CurrencyRates WHERE RateDate < @Before; PRINT N\'Очистка закончена\'; RETURN @@ROWCOUNT;',
          'CREATE PROCEDURE dbo.PurgeRates @Before date AS DECLARE @n int; DELETE FROM CurrencyRates WHERE RateDate <= @Before; SET @n = @@ROWCOUNT; PRINT N\'Очистка закончена\'; RETURN @n;'
        ],
        alsoOk: [
          'CREATE PROC dbo.PurgeRates @Before date AS BEGIN DECLARE @n int = (SELECT COUNT(*) FROM CurrencyRates WHERE RateDate < @Before); DELETE CurrencyRates WHERE RateDate < @Before; PRINT N\'Очистка закончена\'; RETURN @n; END'
        ]
      },
      {
        id: 't22-5', level: 3, title: 'Остатки по списку счетов', tags: ['табличный параметр'], write: true,
        setup: 'CREATE TYPE dbo.AccountList AS TABLE (AccountID int NOT NULL PRIMARY KEY);',
        text: '<p>Тип <code>dbo.AccountList</code> со столбцом <code>AccountID</code> уже создан. Напишите процедуру <code>dbo.CheckAccounts</code> с параметром <code>@List</code> этого типа. Для <b>каждого</b> номера из списка она возвращает <code>AccountID</code> и <code>Info</code>: «нет такого», если счёта нет в <code>Accounts</code>, «закрыт», если у него заполнена <code>CloseDate</code>, иначе «открыт».</p>',
        solution: 'CREATE OR ALTER PROCEDURE dbo.CheckAccounts\n' +
          '    @List dbo.AccountList READONLY\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT ON;\n' +
          '\n' +
          '    SELECT x.AccountID,\n' +
          '           CASE WHEN a.AccountID IS NULL THEN N\'нет такого\'\n' +
          '                WHEN a.CloseDate IS NOT NULL THEN N\'закрыт\'\n' +
          '                ELSE N\'открыт\' END AS Info\n' +
          '    FROM @List x\n' +
          '    LEFT JOIN Accounts a ON a.AccountID = x.AccountID;\n' +
          'END;',
        probe: [
          {
            sql: 'DECLARE @x dbo.AccountList; INSERT INTO @x VALUES (1001), (1011), (5), (1020), (1002); EXEC dbo.CheckAccounts @x;',
            msg: 'Для списка из пяти номеров ответ не тот'
          }
        ],
        hint: 'Нужны и те номера, которых нет в базе. Значит, список — слева от LEFT JOIN.',
        wrong: [
          'CREATE PROCEDURE dbo.CheckAccounts @List dbo.AccountList READONLY AS SELECT a.AccountID, CASE WHEN a.CloseDate IS NOT NULL THEN N\'закрыт\' ELSE N\'открыт\' END AS Info FROM Accounts a JOIN @List x ON x.AccountID = a.AccountID;',
          'CREATE PROCEDURE dbo.CheckAccounts @List dbo.AccountList READONLY AS SELECT x.AccountID, CASE WHEN a.CloseDate IS NOT NULL THEN N\'закрыт\' ELSE N\'открыт\' END AS Info FROM @List x LEFT JOIN Accounts a ON a.AccountID = x.AccountID;'
        ]
      },
      {
        id: 't22-6', level: 4, title: 'Перевод клиента в другой филиал', tags: ['THROW', 'транзакция'], write: true,
        setup: 'CREATE TABLE BranchMoves (\n' +
          '    ClientID int NOT NULL,\n' +
          '    FromBranch int NOT NULL,\n' +
          '    ToBranch int NOT NULL\n' +
          ');',
        text: '<p>Создайте процедуру <code>dbo.MoveClient</code> с параметрами <code>@ClientID int</code> и <code>@NewBranch int</code>. Она меняет <code>Clients.BranchID</code> и записывает переезд в <code>BranchMoves</code> (<code>ClientID</code>, <code>FromBranch</code> — старый филиал, <code>ToBranch</code> — новый). Оба изменения — в одной транзакции. Клиента нет — ошибка <b>50001</b>; филиала нет в <code>Branches</code> — <b>50002</b>; клиент уже в этом филиале — <b>50003</b>.</p>',
        solution: 'CREATE OR ALTER PROCEDURE dbo.MoveClient\n' +
          '    @ClientID int,\n' +
          '    @NewBranch int\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT, XACT_ABORT ON;\n' +
          '\n' +
          '    DECLARE @Old int = (SELECT BranchID FROM Clients WHERE ClientID = @ClientID);\n' +
          '\n' +
          '    IF @Old IS NULL\n' +
          '        THROW 50001, N\'Клиент не найден\', 1;\n' +
          '    IF NOT EXISTS (SELECT 1 FROM Branches WHERE BranchID = @NewBranch)\n' +
          '        THROW 50002, N\'Такого филиала нет\', 1;\n' +
          '    IF @Old = @NewBranch\n' +
          '        THROW 50003, N\'Клиент уже в этом филиале\', 1;\n' +
          '\n' +
          '    BEGIN TRY\n' +
          '        BEGIN TRANSACTION;\n' +
          '        UPDATE Clients SET BranchID = @NewBranch WHERE ClientID = @ClientID;\n' +
          '        INSERT INTO BranchMoves (ClientID, FromBranch, ToBranch)\n' +
          '        VALUES (@ClientID, @Old, @NewBranch);\n' +
          '        COMMIT;\n' +
          '    END TRY\n' +
          '    BEGIN CATCH\n' +
          '        IF @@TRANCOUNT > 0 ROLLBACK;\n' +
          '        THROW;\n' +
          '    END CATCH;\n' +
          'END;',
        probe: [
          'EXEC dbo.MoveClient 2, 5; SELECT @@TRANCOUNT AS OpenTran;',
          { sql: 'EXEC dbo.MoveClient 9999, 5;', msg: 'Клиента нет — ошибка 50001' },
          { sql: 'EXEC dbo.MoveClient 3, 77;', msg: 'Филиала нет — ошибка 50002' },
          { sql: 'EXEC dbo.MoveClient 2, 5;', msg: 'Клиент уже там — ошибка 50003' },
          'SELECT ClientID, BranchID FROM Clients WHERE ClientID <= 5',
          { sql: 'SELECT ClientID, FromBranch, ToBranch FROM BranchMoves', msg: 'В журнале переездов должна быть одна строка со старым и новым филиалом' }
        ],
        hint: 'Старый филиал прочитайте в переменную до UPDATE: после него узнать будет негде.',
        wrong: [
          'CREATE PROCEDURE dbo.MoveClient @ClientID int, @NewBranch int AS BEGIN SET NOCOUNT ON; IF NOT EXISTS (SELECT 1 FROM Clients WHERE ClientID = @ClientID) THROW 50001, N\'а\', 1; IF NOT EXISTS (SELECT 1 FROM Branches WHERE BranchID = @NewBranch) THROW 50002, N\'б\', 1; IF EXISTS (SELECT 1 FROM Clients WHERE ClientID = @ClientID AND BranchID = @NewBranch) THROW 50003, N\'в\', 1; BEGIN TRAN; UPDATE Clients SET BranchID = @NewBranch WHERE ClientID = @ClientID; INSERT INTO BranchMoves SELECT ClientID, BranchID, @NewBranch FROM Clients WHERE ClientID = @ClientID; COMMIT; END'
        ],
        alsoOk: [
          'CREATE PROC dbo.MoveClient @ClientID int, @NewBranch int AS BEGIN SET NOCOUNT, XACT_ABORT ON; IF NOT EXISTS (SELECT 1 FROM Clients WHERE ClientID = @ClientID) THROW 50001, N\'а\', 1; IF NOT EXISTS (SELECT 1 FROM Branches WHERE BranchID = @NewBranch) THROW 50002, N\'б\', 1; UPDATE Clients SET BranchID = @NewBranch OUTPUT inserted.ClientID, deleted.BranchID, inserted.BranchID INTO BranchMoves (ClientID, FromBranch, ToBranch) WHERE ClientID = @ClientID AND BranchID <> @NewBranch; IF @@ROWCOUNT = 0 THROW 50003, N\'в\', 1; END'
        ]
      },
      {
        id: 't22-7', level: 5, title: 'Паспорт столбца', tags: ['динамический SQL', 'процедура'], write: true,
        text: '<p>Аналитики постоянно спрашивают: сколько в столбце разных значений и сколько пустых. Создайте процедуру <code>dbo.ColumnStats</code> с параметрами <code>@Table sysname</code> и <code>@Column sysname</code>. Для любой таблицы и столбца она возвращает одну строку: <code>RowsCnt</code> — всего строк, <code>DistinctCnt</code> — разных непустых значений, <code>NullCnt</code> — пустых. Если такого столбца в такой таблице нет (проверьте по <code>INFORMATION_SCHEMA.COLUMNS</code>), — ошибка <b>50040</b>. Имена оборачивайте в <code>QUOTENAME</code>.</p>',
        solution: 'CREATE OR ALTER PROCEDURE dbo.ColumnStats\n' +
          '    @Table sysname,\n' +
          '    @Column sysname\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT ON;\n' +
          '\n' +
          '    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS\n' +
          '                   WHERE TABLE_NAME = @Table AND COLUMN_NAME = @Column)\n' +
          '        THROW 50040, N\'Такого столбца нет\', 1;\n' +
          '\n' +
          '    DECLARE @c nvarchar(260) = QUOTENAME(@Column);\n' +
          '    DECLARE @sql nvarchar(max) =\n' +
          '        N\'SELECT COUNT(*) AS RowsCnt, COUNT(DISTINCT \' + @c + N\') AS DistinctCnt,\n' +
          '                 COUNT(*) - COUNT(\' + @c + N\') AS NullCnt\n' +
          '          FROM \' + QUOTENAME(@Table) + N\';\';\n' +
          '\n' +
          '    EXEC sp_executesql @sql;\n' +
          'END;',
        probe: [
          'EXEC dbo.ColumnStats N\'Clients\', N\'Email\';',
          'EXEC dbo.ColumnStats @Table = N\'Loans\', @Column = N\'Status\';',
          { sql: 'EXEC dbo.ColumnStats N\'Loans\', N\'City\';', msg: 'Столбца City в Loans нет — ошибка 50040' },
          { sql: 'EXEC dbo.ColumnStats N\'Clients; DELETE FROM ImportRaw; --\', N\'City\';', msg: 'Подозрительное имя таблицы должно остановиться на проверке с ошибкой 50040' },
          'SELECT COUNT(*) AS Cnt FROM ImportRaw'
        ],
        check: { require: [['QUOTENAME', 'Имена таблицы и столбца оберните в QUOTENAME.']] },
        hint: 'COUNT(столбец) пропускает NULL. Значит, пустых — это COUNT(*) минус COUNT(столбец).',
        wrong: [
          'CREATE PROCEDURE dbo.ColumnStats @Table sysname, @Column sysname AS DECLARE @sql nvarchar(max) = N\'SELECT COUNT(*) AS RowsCnt, COUNT(DISTINCT \' + QUOTENAME(@Column) + N\') AS DistinctCnt, COUNT(*) - COUNT(\' + QUOTENAME(@Column) + N\') AS NullCnt FROM \' + QUOTENAME(@Table); EXEC sp_executesql @sql;'
        ]
      }
    ],
    exam: [
      {
        id: 'ex-m22-1', pts: 3, title: 'Поиск операций', write: true,
        text: '<p>Для службы поддержки создайте процедуру <code>dbo.FindOps</code>: параметр <code>@AccountID int</code> обязательный, <code>@Channel nvarchar(30) = NULL</code> и <code>@MinAmount decimal(18, 2) = 0</code> — нет. Она возвращает <code>TransactionID</code>, <code>Amount</code>, <code>Channel</code> операций счёта с суммой не меньше <code>@MinAmount</code>. Если канал не указан, по нему не фильтруют.</p>',
        solution: 'CREATE OR ALTER PROCEDURE dbo.FindOps\n' +
          '    @AccountID int,\n' +
          '    @Channel nvarchar(30) = NULL,\n' +
          '    @MinAmount decimal(18, 2) = 0\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT ON;\n' +
          '\n' +
          '    SELECT TransactionID, Amount, Channel\n' +
          '    FROM Transactions\n' +
          '    WHERE AccountID = @AccountID\n' +
          '      AND Amount >= @MinAmount\n' +
          '      AND (@Channel IS NULL OR Channel = @Channel);\n' +
          'END;',
        probe: [
          { sql: 'EXEC dbo.FindOps 1002;', msg: 'Указан только счёт — должны вернуться все его операции' },
          { sql: 'EXEC dbo.FindOps @AccountID = 1002, @Channel = N\'Касса\';' },
          { sql: 'EXEC dbo.FindOps @AccountID = 1002, @MinAmount = 20000;', msg: 'Канал не указан — по нему не фильтруют' },
          'EXEC dbo.FindOps 1002, N\'Терминал\', 5000;'
        ],
        explain: '<p>Необязательный фильтр пишут как <code>(@Channel IS NULL OR Channel = @Channel)</code> — обязательно в скобках. Без них <code>AND</code> выполнится раньше <code>OR</code>, и в ответ попадут операции чужих счетов.</p>',
        wrong: [
          'CREATE PROCEDURE dbo.FindOps @AccountID int, @Channel nvarchar(30) = NULL, @MinAmount decimal(18, 2) = 0 AS SELECT TransactionID, Amount, Channel FROM Transactions WHERE AccountID = @AccountID AND Amount >= @MinAmount AND Channel = @Channel;',
          'CREATE PROCEDURE dbo.FindOps @AccountID int, @Channel nvarchar(30) = NULL, @MinAmount decimal(18, 2) = 0 AS SELECT TransactionID, Amount, Channel FROM Transactions WHERE AccountID = @AccountID AND Amount >= @MinAmount AND @Channel IS NULL OR Channel = @Channel;'
        ],
        alsoOk: [
          'CREATE PROC dbo.FindOps @AccountID int, @Channel nvarchar(30) = NULL, @MinAmount decimal(18, 2) = 0 AS SELECT TransactionID, Amount, Channel FROM Transactions WHERE AccountID = @AccountID AND Amount >= @MinAmount AND Channel = COALESCE(@Channel, Channel);'
        ]
      },
      {
        id: 'ex-m22-2', pts: 3, title: 'Последняя операция', write: true,
        text: '<p>Создайте процедуру <code>dbo.LastOp</code> с параметрами <code>@ClientID int</code>, <code>@LastDate datetime OUTPUT</code> и <code>@OpsCnt int OUTPUT</code>. В них она возвращает дату последней операции по всем счетам клиента и число этих операций. Если операций нет, в <code>@OpsCnt</code> — 0, в <code>@LastDate</code> — NULL.</p>',
        solution: 'CREATE OR ALTER PROCEDURE dbo.LastOp\n' +
          '    @ClientID int,\n' +
          '    @LastDate datetime OUTPUT,\n' +
          '    @OpsCnt int OUTPUT\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT ON;\n' +
          '\n' +
          '    SELECT @LastDate = MAX(t.TransDate), @OpsCnt = COUNT(*)\n' +
          '    FROM Transactions t\n' +
          '    JOIN Accounts a ON a.AccountID = t.AccountID\n' +
          '    WHERE a.ClientID = @ClientID;\n' +
          'END;',
        probe: [
          {
            sql: 'DECLARE @d datetime, @n int; EXEC dbo.LastOp 2, @d OUTPUT, @n OUTPUT; SELECT @d AS LastDate, @n AS OpsCnt;',
            msg: 'Для клиента 2 ответ не тот: у него два счёта'
          },
          {
            sql: 'DECLARE @d datetime, @n int; EXEC dbo.LastOp @ClientID = 12, @LastDate = @d OUTPUT, @OpsCnt = @n OUTPUT; SELECT @d AS LastDate, @n AS OpsCnt;',
            msg: 'У клиента 12 операций нет: ожидаются NULL и 0'
          }
        ],
        explain: '<p>Слово <code>OUTPUT</code> стоит у каждого параметра, через который возвращают ответ. <code>MAX</code> и <code>COUNT</code> без <code>GROUP BY</code> всегда дают ровно одну строку, даже по пустому набору, — поэтому присваивание сработает и для клиента без операций.</p>',
        wrong: [
          'CREATE PROCEDURE dbo.LastOp @ClientID int, @LastDate datetime, @OpsCnt int AS SELECT @LastDate = MAX(t.TransDate), @OpsCnt = COUNT(*) FROM Transactions t JOIN Accounts a ON a.AccountID = t.AccountID WHERE a.ClientID = @ClientID;',
          'CREATE PROCEDURE dbo.LastOp @ClientID int, @LastDate datetime OUTPUT, @OpsCnt int OUTPUT AS SELECT @LastDate = MAX(t.TransDate), @OpsCnt = COUNT(*) FROM Transactions t JOIN Accounts a ON a.AccountID = t.AccountID WHERE a.ClientID = @ClientID GROUP BY a.ClientID;'
        ],
        alsoOk: [
          'CREATE PROC dbo.LastOp @ClientID int, @LastDate datetime OUTPUT, @OpsCnt int OUTPUT AS BEGIN SET @OpsCnt = (SELECT COUNT(*) FROM Transactions WHERE AccountID IN (SELECT AccountID FROM Accounts WHERE ClientID = @ClientID)); SET @LastDate = (SELECT MAX(TransDate) FROM Transactions WHERE AccountID IN (SELECT AccountID FROM Accounts WHERE ClientID = @ClientID)); END'
        ]
      },
      {
        id: 'ex-m22-3', pts: 3, title: 'Изменить ставку', write: true,
        text: '<p>Создайте процедуру <code>dbo.SetLoanRate</code> с параметрами <code>@LoanID int</code> и <code>@Rate decimal(5, 2)</code>. Она записывает новую ставку в <code>Loans.InterestRate</code>. Ставка должна лежать в пределах продукта этого кредита — от <code>MinRate</code> до <code>MaxRate</code> из <code>LoanProducts</code>, границы разрешены. Кредита нет — ошибка <b>50001</b>, ставка вне пределов или не указана (NULL) — <b>50002</b>. При ошибке ничего не меняется.</p>',
        solution: 'CREATE OR ALTER PROCEDURE dbo.SetLoanRate\n' +
          '    @LoanID int,\n' +
          '    @Rate decimal(5, 2)\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT ON;\n' +
          '\n' +
          '    DECLARE @Min decimal(5, 2), @Max decimal(5, 2);\n' +
          '\n' +
          '    SELECT @Min = p.MinRate, @Max = p.MaxRate\n' +
          '    FROM Loans l\n' +
          '    JOIN LoanProducts p ON p.ProductID = l.ProductID\n' +
          '    WHERE l.LoanID = @LoanID;\n' +
          '\n' +
          '    IF @Min IS NULL\n' +
          '        THROW 50001, N\'Кредит не найден\', 1;\n' +
          '    IF @Rate IS NULL OR @Rate < @Min OR @Rate > @Max\n' +
          '        THROW 50002, N\'Ставка вне пределов продукта\', 1;\n' +
          '\n' +
          '    UPDATE Loans SET InterestRate = @Rate WHERE LoanID = @LoanID;\n' +
          'END;',
        probe: [
          { sql: 'EXEC dbo.SetLoanRate 7003, 18;', msg: 'Ставка 18 — нижняя граница продукта, она разрешена' },
          { sql: 'EXEC dbo.SetLoanRate 7003, 40;', msg: 'Ставка выше максимума — ошибка 50002' },
          { sql: 'EXEC dbo.SetLoanRate 7003, NULL;', msg: 'Пустая ставка — ошибка 50002' },
          { sql: 'EXEC dbo.SetLoanRate 1, 20;', msg: 'Кредита 1 нет — ошибка 50001' },
          'SELECT LoanID, InterestRate FROM Loans WHERE LoanID <= 7005'
        ],
        explain: '<p>Сравнение с <code>NULL</code> не даёт «да», поэтому пустую ставку проверяют отдельно. Проверки стоят до <code>UPDATE</code>: <code>THROW</code> прерывает процедуру, и до изменения дело не доходит.</p>',
        wrong: [
          'CREATE PROCEDURE dbo.SetLoanRate @LoanID int, @Rate decimal(5, 2) AS IF NOT EXISTS (SELECT 1 FROM Loans WHERE LoanID = @LoanID) THROW 50001, N\'а\', 1; IF EXISTS (SELECT 1 FROM Loans l JOIN LoanProducts p ON p.ProductID = l.ProductID WHERE l.LoanID = @LoanID AND (@Rate < p.MinRate OR @Rate > p.MaxRate)) THROW 50002, N\'б\', 1; UPDATE Loans SET InterestRate = @Rate WHERE LoanID = @LoanID;'
        ],
        alsoOk: [
          'CREATE PROC dbo.SetLoanRate @LoanID int, @Rate decimal(5, 2) AS BEGIN SET NOCOUNT ON; UPDATE l SET InterestRate = @Rate FROM Loans l JOIN LoanProducts p ON p.ProductID = l.ProductID WHERE l.LoanID = @LoanID AND @Rate BETWEEN p.MinRate AND p.MaxRate; IF @@ROWCOUNT = 1 RETURN; IF EXISTS (SELECT 1 FROM Loans WHERE LoanID = @LoanID) THROW 50002, N\'б\', 1; THROW 50001, N\'а\', 1; END'
        ]
      },
      {
        id: 'ex-m22-4', pts: 3, title: 'Новый счёт с первым взносом', write: true,
        text: '<p>Создайте процедуру <code>dbo.OpenWithDeposit</code> с параметрами <code>@AccountID int</code>, <code>@ClientID int</code>, <code>@Sum decimal(18, 2)</code>, <code>@TransactionID bigint</code>. Она добавляет счёт (номер <code>AccountNumber</code> — «NEW», валюта KGS, тип «Текущий», дата открытия 1 ноября 2026 года, остаток <code>@Sum</code>) и операцию пополнения на ту же сумму (<code>TransDate</code> — 1 ноября 2026, <code>TransType</code> — «Пополнение», <code>Channel</code> — «Касса», <code>Status</code> — «Проведена»). Если не удался любой шаг, не должно остаться <b>ничего</b>, а ошибка должна дойти до вызвавшего.</p>',
        solution: 'CREATE OR ALTER PROCEDURE dbo.OpenWithDeposit\n' +
          '    @AccountID int,\n' +
          '    @ClientID int,\n' +
          '    @Sum decimal(18, 2),\n' +
          '    @TransactionID bigint\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT, XACT_ABORT ON;\n' +
          '\n' +
          '    BEGIN TRY\n' +
          '        BEGIN TRANSACTION;\n' +
          '\n' +
          '        INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance)\n' +
          '        VALUES (@AccountID, N\'NEW\', @ClientID, \'KGS\', N\'Текущий\', \'20261101\', @Sum);\n' +
          '\n' +
          '        INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status)\n' +
          '        VALUES (@TransactionID, @AccountID, \'20261101\', @Sum, N\'Пополнение\', N\'Касса\', N\'Проведена\');\n' +
          '\n' +
          '        COMMIT;\n' +
          '    END TRY\n' +
          '    BEGIN CATCH\n' +
          '        IF @@TRANCOUNT > 0 ROLLBACK;\n' +
          '        THROW;\n' +
          '    END CATCH;\n' +
          'END;',
        probe: [
          'EXEC dbo.OpenWithDeposit 9001, 1, 500, 900001; SELECT @@TRANCOUNT AS OpenTran;',
          {
            sql: 'BEGIN TRY EXEC dbo.OpenWithDeposit 9002, 1, 700, 500001; SELECT 0 AS Err, @@TRANCOUNT AS OpenTran; END TRY BEGIN CATCH DECLARE @e int = ERROR_NUMBER(), @s int = XACT_STATE(); IF @s <> 0 ROLLBACK; SELECT @e AS Err, IIF(@s = 1, 1, 0) AS OpenTran; END CATCH;',
            msg: 'Номер операции занят: вызвавший должен получить ошибку 2627, а транзакция — закрыться'
          },
          {
            sql: 'SELECT AccountID, ClientID, Currency, AccountType, OpenDate, Balance FROM Accounts WHERE AccountID >= 9000',
            msg: 'Счёт из неудачного вызова не должен остаться в базе'
          },
          'SELECT TransactionID, AccountID, Amount, TransType, Status FROM Transactions WHERE TransactionID >= 900000'
        ],
        explain: '<p>Без транзакции при занятом номере операции остался бы счёт с деньгами, которых никто не вносил. <code>ROLLBACK</code> убирает и его, а <code>THROW;</code> передаёт программе настоящую причину.</p>',
        wrong: [
          'CREATE PROCEDURE dbo.OpenWithDeposit @AccountID int, @ClientID int, @Sum decimal(18, 2), @TransactionID bigint AS BEGIN SET NOCOUNT ON; INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance) VALUES (@AccountID, N\'NEW\', @ClientID, \'KGS\', N\'Текущий\', \'20261101\', @Sum); INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status) VALUES (@TransactionID, @AccountID, \'20261101\', @Sum, N\'Пополнение\', N\'Касса\', N\'Проведена\'); END'
        ],
        alsoOk: [
          'CREATE PROC dbo.OpenWithDeposit @AccountID int, @ClientID int, @Sum decimal(18, 2), @TransactionID bigint AS SET NOCOUNT, XACT_ABORT ON; BEGIN TRAN; INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance) VALUES (@AccountID, N\'NEW\', @ClientID, \'KGS\', N\'Текущий\', \'20261101\', @Sum); INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status) VALUES (@TransactionID, @AccountID, \'20261101\', @Sum, N\'Пополнение\', N\'Касса\', N\'Проведена\'); COMMIT;'
        ]
      }
    ]
  }
);
