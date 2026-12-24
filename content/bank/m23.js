/* Модуль 23 «Функции и триггеры»: игры, тренажёр, экзамен. Формат — docs/КОНТЕНТ.md */
COURSE.addBank('m23', {
    games: {
      cards: [
        ['Скалярная функция', 'Принимает значения и возвращает одно значение', 'Кнопка на калькуляторе: ввели числа — получили ответ'],
        ['Табличная функция', 'Возвращает таблицу, стоит во FROM', 'Официанту: «всё меню, но только постное»'],
        ['CROSS APPLY', 'Вызвать функцию для каждой строки; без ответа строка исчезает', 'Обзвонить всех и записать только тех, кто взял трубку'],
        ['OUTER APPLY', 'То же, но строки без ответа остаются с NULL', 'Записать всех, а напротив молчунов — прочерк'],
        ['Триггер', 'Код, который запускается сам, когда меняют таблицу', 'Датчик двери: открыли — записал'],
        ['inserted', 'Как строки выглядят после команды', 'Фотография «после»'],
        ['deleted', 'Как строки выглядели до команды', 'Фотография «до»'],
        ['INSTEAD OF', 'Выполнить код вместо самой команды', 'Просили выбросить, а вещь унесли в кладовку'],
        ['Триггер DDL', 'Следит за созданием и удалением таблиц и других объектов', 'Охранник у склада: выносить мебель нельзя']
      ],
      words: [['FUNCTION', 'CREATE … — своя формула для запросов'], ['RETURNS', 'Объявить тип ответа'], ['APPLY', 'CROSS … — вызвать для каждой строки'], ['TRIGGER', 'Срабатывает сам при изменении таблицы'], ['INSERTED', 'Таблица «как стало»'], ['DELETED', 'Таблица «как было»'], ['AFTER', 'Когда строки уже изменены'], ['INSTEAD', '… OF — вместо команды'], ['DISABLE', 'Отключить сторожа на время'], ['DEFAULT', 'Слово вместо пропущенного параметра']],
      tasks: [
        ['q', '`UPDATE` изменил 500 строк. Сколько раз сработает триггер `AFTER UPDATE`?', ['Один', '500', 'Ни разу'], 'Один раз на команду. Все 500 строк лежат в inserted и deleted.'],
        ['tf', 'Триггер сработает, даже если `UPDATE` не задел ни одной строки', true, 'Сработает, а таблицы inserted и deleted будут пустыми.'],
        ['tf', '`TRUNCATE TABLE` запускает триггер на удаление', false, 'TRUNCATE не записывает удаление каждой строки, и триггер о нём не узнаёт.'],
        ['pairs', 'Что лежит в таблицах триггера?', [['inserted при INSERT', 'новые строки'], ['deleted при DELETE', 'удалённые строки'], ['deleted при UPDATE', 'строки до изменения'], ['deleted при INSERT', 'пусто']], ''],
        ['sort', 'Чем решить задачу?', [['Ограничение таблицы', ['остаток не меньше нуля', 'фамилия обязательна', 'ИНН не повторяется']], ['Триггер', ['журнал изменений окладов', 'запрет удалять таблицы']]], 'Правило об одной строке — ограничение. Триггер — когда ограничением не выразить.'],
        ['bug', 'Подняли оклады филиалу, а в журнале одна строка. Где ошибка?', ['CREATE TRIGGER trSalary ON Employees AFTER UPDATE AS', 'DECLARE @ID int;', 'SELECT @ID = EmployeeID FROM inserted;', 'INSERT INTO SalaryLog (EmployeeID) VALUES (@ID);'], 2, 'В inserted много строк, а переменная вмещает одну. Нужен INSERT … SELECT FROM inserted.'],
        ['bug', 'Функция не создаётся. В какой строке ошибка?', ['CREATE FUNCTION dbo.Tax (@Sum decimal(18, 2))', 'RETURN decimal(18, 2)', 'AS', 'BEGIN RETURN @Sum * 0.1; END'], 1, 'Тип ответа объявляет RETURNS — с буквой S.'],
        ['gap', 'Последний кредит каждого клиента, даже если кредитов не было', 'SELECT c.LastName, x.Amount FROM Clients c {OUTER} {APPLY} (SELECT TOP (1) Amount FROM Loans l WHERE l.ClientID = c.ClientID ORDER BY IssueDate DESC) x', ['CROSS', 'JOIN', 'ON'], 'OUTER сохраняет клиентов, для которых справа ничего не нашлось.'],
        ['build', 'Соберите: самая крупная операция каждого счёта', 'SELECT a.AccountID, x.Amount | FROM Accounts a | CROSS APPLY | (SELECT TOP (1) Amount FROM Transactions t WHERE t.AccountID = a.AccountID ORDER BY Amount DESC) | x', ['INNER JOIN', 'GROUP BY'], 'Слева таблица, справа запрос, который видит её строку.'],
        ['order', 'Что происходит при `UPDATE` с триггером `AFTER`?', ['Проверяются ограничения', 'Меняются строки', 'Работает триггер', 'Изменения фиксируются'], 'Триггер работает внутри той же транзакции, поэтому может всё отменить.'],
        ['q', 'Функцию `dbo.F(@a, @b = 5)` нужно вызвать со значением `@b` по умолчанию. Как?', ['`dbo.F(1, DEFAULT)`', '`dbo.F(1)`', '`dbo.F(1, NULL)`'], 'В функциях параметр не пропускают, а пишут слово DEFAULT.'],
        ['q', 'Почему скалярная функция с запросом внутри замедляет отчёт?', ['Запрос выполняется заново для каждой строки', 'Функции хранятся на диске', 'Функция блокирует таблицу'], 'Миллион строк — миллион маленьких запросов. Одно соединение быстрее.'],
        ['tf', 'Внутри функции можно выполнить `UPDATE` таблицы', false, 'Функция только читает и считает. Менять данные — работа процедуры.'],
        ['res', 'SELECT COUNT(*) FROM (VALUES (1), (2)) t(a) CROSS APPLY (SELECT a * 10 AS b WHERE a > 1) x', ['2', '0', '4'], 'Для строки 1 справа пусто, и CROSS APPLY её отбрасывает. Осталась одна строка.']
      ]
    },
    trainer: [
      {
        id: 't23-1', level: 1, title: 'Фамилия и инициалы', tags: ['скалярная функция'], write: true,
        text: '<p>В документах пишут «Асанов Б. К.». Создайте функцию <code>dbo.ShortName</code> с параметрами <code>@Last</code>, <code>@First</code>, <code>@Middle</code> — все <code>nvarchar(50)</code>, ответ <code>nvarchar(60)</code>: фамилия, пробел, первая буква имени с точкой, пробел, первая буква отчества с точкой. Отчества может не быть (NULL) — тогда «Асанов Б.» без пробела в конце.</p>',
        solution: 'CREATE OR ALTER FUNCTION dbo.ShortName (\n' +
          '    @Last nvarchar(50),\n' +
          '    @First nvarchar(50),\n' +
          '    @Middle nvarchar(50)\n' +
          ')\n' +
          'RETURNS nvarchar(60)\n' +
          'AS\n' +
          'BEGIN\n' +
          '    RETURN CONCAT(@Last, N\' \', LEFT(@First, 1), N\'.\', N\' \' + LEFT(@Middle, 1) + N\'.\');\n' +
          'END;',
        probe: [
          { sql: 'SELECT dbo.ShortName(N\'Асанов\', N\'Бакыт\', N\'Канатович\') AS A;' },
          { sql: 'SELECT dbo.ShortName(N\'Асанов\', N\'Бакыт\', NULL) + N\'|\' AS B;', msg: 'Без отчества должно получиться «Асанов Б.» без пробела в конце' },
          'SELECT ClientID, dbo.ShortName(LastName, FirstName, MiddleName) AS N FROM Clients WHERE ClientID <= 40'
        ],
        hint: 'Плюс с NULL даёт NULL, а CONCAT считает NULL пустой строкой. Вместе они уберут и отчество, и пробел перед ним.',
        wrong: [
          'CREATE FUNCTION dbo.ShortName (@Last nvarchar(50), @First nvarchar(50), @Middle nvarchar(50)) RETURNS nvarchar(60) AS BEGIN RETURN @Last + N\' \' + LEFT(@First, 1) + N\'. \' + LEFT(@Middle, 1) + N\'.\'; END',
          'CREATE FUNCTION dbo.ShortName (@Last nvarchar(50), @First nvarchar(50), @Middle nvarchar(50)) RETURNS nvarchar(60) AS BEGIN RETURN CONCAT(@Last, N\' \', LEFT(@First, 1), N\'. \', LEFT(@Middle, 1), N\'.\'); END'
        ],
        alsoOk: [
          'CREATE FUNCTION dbo.ShortName (@Last nvarchar(50), @First nvarchar(50), @Middle nvarchar(50)) RETURNS nvarchar(60) AS BEGIN DECLARE @r nvarchar(60) = @Last + N\' \' + LEFT(@First, 1) + N\'.\'; IF @Middle IS NOT NULL SET @r += N\' \' + LEFT(@Middle, 1) + N\'.\'; RETURN @r; END'
        ]
      },
      {
        id: 't23-2', level: 2, title: 'Счета в нужной валюте', tags: ['табличная функция'], write: true,
        text: '<p>Создайте табличную функцию <code>dbo.OpenAccounts</code> с параметрами <code>@Currency char(3)</code> и <code>@MinBalance decimal(18, 2)</code>. Она возвращает <code>AccountID</code>, <code>ClientID</code>, <code>Balance</code> <b>незакрытых</b> счетов в этой валюте с остатком не меньше указанного.</p>',
        solution: 'CREATE OR ALTER FUNCTION dbo.OpenAccounts (@Currency char(3), @MinBalance decimal(18, 2))\n' +
          'RETURNS TABLE\n' +
          'AS\n' +
          'RETURN (\n' +
          '    SELECT AccountID, ClientID, Balance\n' +
          '    FROM Accounts\n' +
          '    WHERE Currency = @Currency AND CloseDate IS NULL AND Balance >= @MinBalance\n' +
          ');',
        probe: [
          'SELECT * FROM dbo.OpenAccounts(\'USD\', 1000)',
          { sql: 'SELECT COUNT(*) AS Cnt FROM dbo.OpenAccounts(\'EUR\', 0)', msg: 'Закрытые счета в ответ попадать не должны' },
          'SELECT c.LastName, a.Balance FROM dbo.OpenAccounts(\'RUB\', 1) a JOIN Clients c ON c.ClientID = a.ClientID'
        ],
        wrong: [
          'CREATE FUNCTION dbo.OpenAccounts (@Currency char(3), @MinBalance decimal(18, 2)) RETURNS TABLE AS RETURN (SELECT AccountID, ClientID, Balance FROM Accounts WHERE Currency = @Currency AND Balance >= @MinBalance);'
        ]
      },
      {
        id: 't23-3', level: 3, title: 'Самый высокий оклад филиала', tags: ['APPLY'],
        text: '<p>Для <b>каждого</b> филиала выведите <code>BranchName</code>, <code>FullName</code> и <code>Salary</code> сотрудника с самым высоким окладом. При равных окладах берите сотрудника с меньшим <code>EmployeeID</code>. Филиал без сотрудников тоже остаётся в списке. Решите через <code>APPLY</code>.</p>',
        solution: 'SELECT b.BranchName, x.FullName, x.Salary\n' +
          'FROM Branches b\n' +
          'OUTER APPLY (\n' +
          '    SELECT TOP (1) e.FullName, e.Salary\n' +
          '    FROM Employees e\n' +
          '    WHERE e.BranchID = b.BranchID\n' +
          '    ORDER BY e.Salary DESC, e.EmployeeID\n' +
          ') x;',
        check: { names: true, require: [['\\bAPPLY\\b', 'Решите задачу через APPLY.']] },
        wrong: [
          'SELECT b.BranchName, x.FullName, x.Salary FROM Branches b OUTER APPLY (SELECT TOP (1) e.FullName, e.Salary FROM Employees e WHERE e.BranchID = b.BranchID ORDER BY e.Salary, e.EmployeeID) x;',
          'SELECT b.BranchName, x.FullName, x.Salary FROM Branches b OUTER APPLY (SELECT TOP (1) e.FullName, e.Salary FROM Employees e ORDER BY e.Salary DESC, e.EmployeeID) x;'
        ]
      },
      {
        id: 't23-4', level: 3, title: 'Счётчик правок', tags: ['триггер', 'inserted'], write: true,
        setup: 'ALTER TABLE Clients ADD EditsCnt int NOT NULL DEFAULT 0;',
        text: '<p>В <code>Clients</code> появился столбец <code>EditsCnt</code> — сколько раз меняли карточку. Создайте триггер <code>dbo.trEdits</code>, который после <code>UPDATE</code> увеличивает <code>EditsCnt</code> на 1 у <b>изменённых</b> клиентов, и только у них. Сам себя триггер заново не запустит: по умолчанию это в базе выключено.</p>',
        solution: 'CREATE OR ALTER TRIGGER dbo.trEdits\n' +
          'ON Clients\n' +
          'AFTER UPDATE\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT ON;\n' +
          '\n' +
          '    UPDATE c\n' +
          '    SET EditsCnt = c.EditsCnt + 1\n' +
          '    FROM Clients c\n' +
          '    JOIN inserted i ON i.ClientID = c.ClientID;\n' +
          'END;',
        probe: [
          'UPDATE Clients SET City = N\'Ош\' WHERE ClientID IN (1, 2, 3);',
          { sql: 'SELECT ClientID, EditsCnt FROM Clients WHERE ClientID <= 6', msg: 'После правки клиентов 1, 2 и 3 счётчик должен вырасти ровно у них' },
          'UPDATE Clients SET Phone = NULL WHERE ClientID = 2;',
          'SELECT ClientID, EditsCnt FROM Clients WHERE ClientID <= 6'
        ],
        hint: 'Кого изменили, знает таблица inserted. Соедините её с Clients по ключу.',
        wrong: [
          'CREATE TRIGGER dbo.trEdits ON Clients AFTER UPDATE AS UPDATE Clients SET EditsCnt = EditsCnt + 1;',
          'CREATE TRIGGER dbo.trEdits ON Clients AFTER UPDATE AS BEGIN DECLARE @ID int; SELECT @ID = ClientID FROM inserted; UPDATE Clients SET EditsCnt = EditsCnt + 1 WHERE ClientID = @ID; END'
        ],
        alsoOk: [
          'CREATE TRIGGER trEdits ON Clients FOR UPDATE AS BEGIN SET NOCOUNT ON; UPDATE Clients SET EditsCnt += 1 WHERE ClientID IN (SELECT ClientID FROM inserted); END'
        ]
      },
      {
        id: 't23-5', level: 4, title: 'Оклад не уменьшают', tags: ['триггер', 'THROW'], write: true,
        text: '<p>По трудовому договору оклад можно только повышать. Создайте на <code>Employees</code> триггер <code>dbo.trNoCut</code>: если после <code>UPDATE</code> хотя бы у одного сотрудника оклад стал <b>меньше</b> прежнего, вся команда отменяется с ошибкой <b>50110</b>.</p>',
        solution: 'CREATE OR ALTER TRIGGER dbo.trNoCut\n' +
          'ON Employees\n' +
          'AFTER UPDATE\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT ON;\n' +
          '\n' +
          '    IF EXISTS (\n' +
          '        SELECT 1\n' +
          '        FROM inserted i\n' +
          '        JOIN deleted d ON d.EmployeeID = i.EmployeeID\n' +
          '        WHERE i.Salary < d.Salary)\n' +
          '        THROW 50110, N\'Оклад нельзя уменьшать\', 1;\n' +
          'END;',
        probe: [
          'UPDATE Employees SET Salary = Salary + 1000 WHERE BranchID = 4;',
          { sql: 'UPDATE Employees SET Salary = 60000 WHERE EmployeeID IN (22, 29);', msg: 'Одному оклад подняли, другому снизили — команда отменяется с ошибкой 50110' },
          { sql: 'UPDATE Employees SET Salary = Salary WHERE BranchID = 4;', msg: 'Оклад не изменился — ошибки быть не должно' },
          'SELECT EmployeeID, Salary FROM Employees WHERE BranchID = 4'
        ],
        wrong: [
          'CREATE TRIGGER dbo.trNoCut ON Employees AFTER UPDATE AS BEGIN DECLARE @o decimal(18, 2), @n decimal(18, 2); SELECT @o = d.Salary, @n = i.Salary FROM inserted i JOIN deleted d ON d.EmployeeID = i.EmployeeID; IF @n < @o THROW 50110, N\'Нельзя\', 1; END',
          'CREATE TRIGGER dbo.trNoCut ON Employees AFTER UPDATE AS IF EXISTS (SELECT 1 FROM inserted i JOIN deleted d ON d.EmployeeID = i.EmployeeID WHERE i.Salary <= d.Salary) THROW 50110, N\'Нельзя\', 1;'
        ]
      },
      {
        id: 't23-6', level: 4, title: 'Загрузка курсов без повторов', tags: ['INSTEAD OF'], write: true,
        text: '<p>Файл с курсами иногда приходит дважды, и вторая загрузка падает на повторах ключа. Создайте на <code>CurrencyRates</code> триггер <code>dbo.trRates</code> вместо <code>INSERT</code>: если курс этой валюты на эту дату уже есть — он обновляется, если нет — добавляется. Команда может принести сразу и старые, и новые курсы.</p>',
        solution: 'CREATE OR ALTER TRIGGER dbo.trRates\n' +
          'ON CurrencyRates\n' +
          'INSTEAD OF INSERT\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT ON;\n' +
          '\n' +
          '    UPDATE r\n' +
          '    SET Rate = i.Rate\n' +
          '    FROM CurrencyRates r\n' +
          '    JOIN inserted i ON i.RateDate = r.RateDate AND i.Currency = r.Currency;\n' +
          '\n' +
          '    INSERT INTO CurrencyRates (RateDate, Currency, Rate)\n' +
          '    SELECT i.RateDate, i.Currency, i.Rate\n' +
          '    FROM inserted i\n' +
          '    WHERE NOT EXISTS (SELECT 1 FROM CurrencyRates r\n' +
          '                      WHERE r.RateDate = i.RateDate AND r.Currency = i.Currency);\n' +
          'END;',
        probe: [
          'INSERT INTO CurrencyRates (RateDate, Currency, Rate) VALUES (\'20261030\', \'USD\', 90), (\'20261102\', \'USD\', 91), (\'20261102\', \'EUR\', 99);',
          {
            sql: 'SELECT RateDate, Currency, Rate FROM CurrencyRates WHERE RateDate >= \'20261029\'',
            msg: 'Курс на 30 октября должен обновиться, два курса на 2 ноября — добавиться'
          }
        ],
        hint: 'Сначала UPDATE через JOIN с inserted, потом INSERT тех строк, которых в таблице ещё нет. Повторно этот же триггер вставка изнутри не вызовет.',
        wrong: [
          'CREATE TRIGGER dbo.trRates ON CurrencyRates INSTEAD OF INSERT AS INSERT INTO CurrencyRates (RateDate, Currency, Rate) SELECT i.RateDate, i.Currency, i.Rate FROM inserted i WHERE NOT EXISTS (SELECT 1 FROM CurrencyRates r WHERE r.RateDate = i.RateDate AND r.Currency = i.Currency);',
          'CREATE TRIGGER dbo.trRates ON CurrencyRates INSTEAD OF INSERT AS UPDATE r SET Rate = i.Rate FROM CurrencyRates r JOIN inserted i ON i.RateDate = r.RateDate AND i.Currency = r.Currency;'
        ],
        alsoOk: [
          'CREATE TRIGGER trRates ON CurrencyRates INSTEAD OF INSERT AS BEGIN SET NOCOUNT ON; MERGE CurrencyRates AS t USING inserted AS s ON t.RateDate = s.RateDate AND t.Currency = s.Currency WHEN MATCHED THEN UPDATE SET Rate = s.Rate WHEN NOT MATCHED THEN INSERT (RateDate, Currency, Rate) VALUES (s.RateDate, s.Currency, s.Rate); END'
        ]
      },
      {
        id: 't23-7', level: 5, title: 'Все подчинённые', tags: ['табличная функция', 'иерархия'], write: true,
        text: '<p>Кому разослать приказ руководителя? Создайте табличную функцию <code>dbo.Subordinates</code> с параметром <code>@EmployeeID int</code>. Она возвращает <b>всех</b> его подчинённых, прямых и непрямых: <code>EmployeeID</code>, <code>FullName</code> и <code>Lvl</code> (1 — прямые, 2 — их подчинённые и так далее). Самого руководителя в списке нет. Связь — <code>Employees.ManagerID</code>.</p>',
        solution: 'CREATE OR ALTER FUNCTION dbo.Subordinates (@EmployeeID int)\n' +
          'RETURNS TABLE\n' +
          'AS\n' +
          'RETURN (\n' +
          '    WITH Tree AS (\n' +
          '        SELECT EmployeeID, FullName, 1 AS Lvl\n' +
          '        FROM Employees\n' +
          '        WHERE ManagerID = @EmployeeID\n' +
          '        UNION ALL\n' +
          '        SELECT e.EmployeeID, e.FullName, t.Lvl + 1\n' +
          '        FROM Employees e\n' +
          '        JOIN Tree t ON e.ManagerID = t.EmployeeID\n' +
          '    )\n' +
          '    SELECT EmployeeID, FullName, Lvl FROM Tree\n' +
          ');',
        probe: [
          { sql: 'SELECT * FROM dbo.Subordinates(2)', msg: 'Подчинённые сотрудника 2 на всех уровнях — не те' },
          { sql: 'SELECT COUNT(*) AS Cnt, MAX(Lvl) AS Levels FROM dbo.Subordinates(1)', msg: 'У председателя подчинены все остальные' },
          { sql: 'SELECT * FROM dbo.Subordinates(31)', msg: 'У кого подчинённых нет, для того таблица пустая' }
        ],
        hint: 'Рекурсивный CTE из модуля 12 можно поставить внутрь встроенной функции. Второй путь — многооператорная функция с циклом: на каждом круге добавлять следующий уровень.',
        wrong: [
          'CREATE FUNCTION dbo.Subordinates (@EmployeeID int) RETURNS TABLE AS RETURN (SELECT EmployeeID, FullName, 1 AS Lvl FROM Employees WHERE ManagerID = @EmployeeID);'
        ],
        alsoOk: [
          'CREATE FUNCTION dbo.Subordinates (@EmployeeID int) RETURNS @t TABLE (EmployeeID int PRIMARY KEY, FullName nvarchar(100), Lvl int) AS BEGIN DECLARE @l int = 1; INSERT INTO @t SELECT EmployeeID, FullName, 1 FROM Employees WHERE ManagerID = @EmployeeID; WHILE @@ROWCOUNT > 0 BEGIN SET @l += 1; INSERT INTO @t SELECT e.EmployeeID, e.FullName, @l FROM Employees e JOIN @t p ON p.EmployeeID = e.ManagerID WHERE p.Lvl = @l - 1; END; RETURN; END'
        ]
      }
    ],
    exam: [
      {
        id: 'ex-m23-1', pts: 3, title: 'Комиссия банка', write: true,
        text: '<p>Тариф за перевод считают в нескольких программах. Создайте функцию <code>dbo.Commission</code> с параметрами <code>@Amount decimal(18, 2)</code> и <code>@ClientType nvarchar(20)</code>, ответ — <code>decimal(18, 2)</code>. Для типа «ИП» комиссия 1% от суммы, но не меньше 50; для всех остальных — 0.5%, но не меньше 20. Если сумма пустая (NULL), ноль или отрицательная, комиссия равна 0.</p>',
        solution: 'CREATE OR ALTER FUNCTION dbo.Commission (@Amount decimal(18, 2), @ClientType nvarchar(20))\n' +
          'RETURNS decimal(18, 2)\n' +
          'AS\n' +
          'BEGIN\n' +
          '    IF @Amount IS NULL OR @Amount <= 0\n' +
          '        RETURN 0;\n' +
          '\n' +
          '    DECLARE @Fee decimal(18, 2), @Min decimal(18, 2);\n' +
          '\n' +
          '    IF @ClientType = N\'ИП\'\n' +
          '        SELECT @Fee = @Amount * 0.01, @Min = 50;\n' +
          '    ELSE\n' +
          '        SELECT @Fee = @Amount * 0.005, @Min = 20;\n' +
          '\n' +
          '    IF @Fee < @Min\n' +
          '        SET @Fee = @Min;\n' +
          '\n' +
          '    RETURN @Fee;\n' +
          'END;',
        probe: [
          {
            sql: 'SELECT dbo.Commission(100000, N\'ИП\') AS A, dbo.Commission(100, N\'ИП\') AS B, dbo.Commission(100000, N\'Физлицо\') AS C, dbo.Commission(100, N\'Физлицо\') AS D;',
            msg: 'Проверка процента и минимума для двух типов клиентов'
          },
          {
            sql: 'SELECT dbo.Commission(NULL, N\'ИП\') AS A, dbo.Commission(0, N\'Физлицо\') AS B, dbo.Commission(-5, N\'ИП\') AS C;',
            msg: 'Для пустой, нулевой и отрицательной суммы комиссия — 0'
          }
        ],
        explain: '<p>Особые случаи отсекают первыми: <code>NULL</code> и суммы не больше нуля. Последняя команда функции — <code>RETURN</code>, даже если выше уже был другой.</p>',
        wrong: [
          'CREATE FUNCTION dbo.Commission (@Amount decimal(18, 2), @ClientType nvarchar(20)) RETURNS decimal(18, 2) AS BEGIN IF @ClientType = N\'ИП\' RETURN CASE WHEN @Amount * 0.01 < 50 THEN 50 ELSE @Amount * 0.01 END; RETURN CASE WHEN @Amount * 0.005 < 20 THEN 20 ELSE @Amount * 0.005 END; END',
          'CREATE FUNCTION dbo.Commission (@Amount decimal(18, 2), @ClientType nvarchar(20)) RETURNS decimal(18, 2) AS BEGIN IF ISNULL(@Amount, 0) <= 0 RETURN 0; RETURN @Amount * CASE WHEN @ClientType = N\'ИП\' THEN 0.01 ELSE 0.005 END; END'
        ],
        alsoOk: [
          'CREATE FUNCTION dbo.Commission (@Amount decimal(18, 2), @ClientType nvarchar(20)) RETURNS decimal(18, 2) AS BEGIN RETURN CASE WHEN @Amount > 0 THEN GREATEST(@Amount * IIF(@ClientType = N\'ИП\', 0.01, 0.005), IIF(@ClientType = N\'ИП\', 50, 20)) ELSE 0 END; END'
        ]
      },
      {
        id: 'ex-m23-2', pts: 3, title: 'Операции за день', write: true,
        text: '<p>Создайте табличную функцию <code>dbo.OpsOfDay</code> с параметрами <code>@Day date</code> и <code>@MinAmount decimal(18, 2)</code>. Она возвращает <code>TransactionID</code>, <code>ClientID</code>, <code>LastName</code> и <code>Amount</code> всех операций за <b>этот день целиком</b> с суммой не меньше указанной. В <code>TransDate</code> хранится дата вместе со временем.</p>',
        solution: 'CREATE OR ALTER FUNCTION dbo.OpsOfDay (@Day date, @MinAmount decimal(18, 2))\n' +
          'RETURNS TABLE\n' +
          'AS\n' +
          'RETURN (\n' +
          '    SELECT t.TransactionID, c.ClientID, c.LastName, t.Amount\n' +
          '    FROM Transactions t\n' +
          '    JOIN Accounts a ON a.AccountID = t.AccountID\n' +
          '    JOIN Clients c  ON c.ClientID = a.ClientID\n' +
          '    WHERE t.TransDate >= @Day\n' +
          '      AND t.TransDate < DATEADD(day, 1, @Day)\n' +
          '      AND t.Amount >= @MinAmount\n' +
          ');',
        probe: [
          { sql: 'SELECT * FROM dbo.OpsOfDay(\'20261015\', 0)', msg: 'За 15 октября вернулись не те операции: в столбце есть и время' },
          'SELECT * FROM dbo.OpsOfDay(\'20260831\', 10000)'
        ],
        explain: '<p>Условие <code>TransDate = @Day</code> нашло бы только операции ровно в полночь. Период «от начала дня до начала следующего» берёт весь день и не мешает индексу.</p>',
        wrong: [
          'CREATE FUNCTION dbo.OpsOfDay (@Day date, @MinAmount decimal(18, 2)) RETURNS TABLE AS RETURN (SELECT t.TransactionID, c.ClientID, c.LastName, t.Amount FROM Transactions t JOIN Accounts a ON a.AccountID = t.AccountID JOIN Clients c ON c.ClientID = a.ClientID WHERE t.TransDate = @Day AND t.Amount >= @MinAmount);',
          'CREATE FUNCTION dbo.OpsOfDay (@Day date, @MinAmount decimal(18, 2)) RETURNS TABLE AS RETURN (SELECT t.TransactionID, c.ClientID, c.LastName, t.Amount FROM Transactions t JOIN Accounts a ON a.AccountID = t.AccountID JOIN Clients c ON c.ClientID = a.ClientID WHERE t.TransDate >= @Day AND t.Amount >= @MinAmount);'
        ],
        alsoOk: [
          'CREATE FUNCTION dbo.OpsOfDay (@Day date, @MinAmount decimal(18, 2)) RETURNS TABLE AS RETURN (SELECT t.TransactionID, c.ClientID, c.LastName, t.Amount FROM Transactions t JOIN Accounts a ON a.AccountID = t.AccountID JOIN Clients c ON c.ClientID = a.ClientID WHERE CAST(t.TransDate AS date) = @Day AND t.Amount >= @MinAmount);'
        ]
      },
      {
        id: 'ex-m23-3', pts: 3, title: 'Корзина для удалённых курсов', write: true,
        setup: 'CREATE TABLE DeletedRates (\n' +
          '    RateDate date NOT NULL,\n' +
          '    Currency char(3) NOT NULL,\n' +
          '    Rate decimal(18, 4) NOT NULL\n' +
          ');',
        text: '<p>Курсы валют иногда удаляют по ошибке, и восстановить их неоткуда. Создайте на <code>CurrencyRates</code> триггер <code>dbo.trKeepRates</code>, который после удаления складывает <b>все</b> удалённые строки в таблицу <code>DeletedRates</code> (<code>RateDate</code>, <code>Currency</code>, <code>Rate</code>). Само удаление при этом происходит.</p>',
        solution: 'CREATE OR ALTER TRIGGER dbo.trKeepRates\n' +
          'ON CurrencyRates\n' +
          'AFTER DELETE\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT ON;\n' +
          '\n' +
          '    INSERT INTO DeletedRates (RateDate, Currency, Rate)\n' +
          '    SELECT RateDate, Currency, Rate\n' +
          '    FROM deleted;\n' +
          'END;',
        probe: [
          'DELETE FROM CurrencyRates WHERE RateDate >= \'20261029\';',
          { sql: 'SELECT RateDate, Currency, Rate FROM DeletedRates', msg: 'Одной командой удалили шесть курсов — все шесть должны быть в DeletedRates' },
          { sql: 'SELECT COUNT(*) AS Cnt FROM CurrencyRates WHERE RateDate >= \'20261029\'', msg: 'Курсы должны действительно удалиться' }
        ],
        explain: '<p>Удалённые строки лежат в <code>deleted</code>, причём сразу все. Одна команда <code>INSERT … SELECT</code> переносит их, сколько бы их ни было.</p>',
        wrong: [
          'CREATE TRIGGER dbo.trKeepRates ON CurrencyRates AFTER DELETE AS BEGIN DECLARE @d date, @c char(3), @r decimal(18, 4); SELECT @d = RateDate, @c = Currency, @r = Rate FROM deleted; INSERT INTO DeletedRates VALUES (@d, @c, @r); END',
          'CREATE TRIGGER dbo.trKeepRates ON CurrencyRates INSTEAD OF DELETE AS INSERT INTO DeletedRates SELECT RateDate, Currency, Rate FROM deleted;'
        ],
        alsoOk: [
          'CREATE TRIGGER trKeepRates ON CurrencyRates INSTEAD OF DELETE AS BEGIN SET NOCOUNT ON; INSERT INTO DeletedRates SELECT RateDate, Currency, Rate FROM deleted; DELETE r FROM CurrencyRates r JOIN deleted d ON d.RateDate = r.RateDate AND d.Currency = r.Currency; END'
        ]
      },
      {
        id: 'ex-m23-4', pts: 3, title: 'Лимит на клиента', write: true,
        text: '<p>Правление ввело лимит: сумма незакрытых кредитов клиента (статусы «Активен» и «Просрочен») не должна превышать 10 000 000. Создайте на <code>Loans</code> триггер <code>dbo.trLimit</code>, который после <code>INSERT</code> и <code>UPDATE</code> проверяет это для клиентов из изменённых строк. Нарушение — ошибка <b>50120</b>, команда отменяется целиком.</p>',
        solution: 'CREATE OR ALTER TRIGGER dbo.trLimit\n' +
          'ON Loans\n' +
          'AFTER INSERT, UPDATE\n' +
          'AS\n' +
          'BEGIN\n' +
          '    SET NOCOUNT ON;\n' +
          '\n' +
          '    IF EXISTS (\n' +
          '        SELECT l.ClientID\n' +
          '        FROM Loans l\n' +
          '        WHERE l.ClientID IN (SELECT ClientID FROM inserted)\n' +
          '          AND l.Status IN (N\'Активен\', N\'Просрочен\')\n' +
          '        GROUP BY l.ClientID\n' +
          '        HAVING SUM(l.Amount) > 10000000)\n' +
          '        THROW 50120, N\'Превышен лимит кредитов на клиента\', 1;\n' +
          'END;',
        probe: [
          {
            sql: 'INSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate, Amount, InterestRate, TermMonths, Status, DaysOverdue) VALUES (9001, 1, 5, 21, \'20261101\', 6000000, 20, 60, N\'Активен\', 0);',
            msg: 'Один кредит на 6 миллионов укладывается в лимит'
          },
          {
            sql: 'INSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate, Amount, InterestRate, TermMonths, Status, DaysOverdue) VALUES (9002, 3, 5, 21, \'20261101\', 6000000, 20, 60, N\'Активен\', 0), (9003, 3, 5, 21, \'20261101\', 5000000, 20, 60, N\'Активен\', 0), (9004, 6, 1, 21, \'20261101\', 50000, 20, 12, N\'Активен\', 0);',
            msg: 'Два кредита клиента 3 одной командой: по отдельности проходят, вместе — нет. Нужна ошибка 50120'
          },
          { sql: 'UPDATE Loans SET Amount = 9900000 WHERE LoanID IN (7004, 7001);', msg: 'У клиента 4 вместе с другим кредитом получается больше лимита — ошибка 50120' },
          'SELECT LoanID, Amount FROM Loans WHERE LoanID <= 7005 OR LoanID > 9000'
        ],
        explain: '<p>Когда работает <code>AFTER</code>-триггер, новые строки уже в таблице, поэтому сумму считают по <code>Loans</code>, а не по <code>inserted</code>. Проверка каждой строки по отдельности пропустила бы два кредита, выданных одной командой.</p>',
        wrong: [
          'CREATE TRIGGER dbo.trLimit ON Loans AFTER INSERT, UPDATE AS IF EXISTS (SELECT 1 FROM inserted WHERE Amount > 10000000) THROW 50120, N\'Лимит\', 1;',
          'CREATE TRIGGER dbo.trLimit ON Loans AFTER INSERT, UPDATE AS BEGIN DECLARE @c int; SELECT @c = ClientID FROM inserted; IF (SELECT SUM(Amount) FROM Loans WHERE ClientID = @c AND Status <> N\'Погашен\') > 10000000 THROW 50120, N\'Лимит\', 1; END'
        ],
        alsoOk: [
          'CREATE TRIGGER trLimit ON Loans FOR INSERT, UPDATE AS BEGIN SET NOCOUNT ON; IF EXISTS (SELECT 1 FROM inserted i CROSS APPLY (SELECT SUM(l.Amount) AS S FROM Loans l WHERE l.ClientID = i.ClientID AND l.Status <> N\'Погашен\') x WHERE x.S > 10000000) BEGIN ROLLBACK; THROW 50120, N\'Лимит\', 1; END; END'
        ]
      }
    ]
  }
);
