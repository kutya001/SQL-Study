/* Модуль 24. Транзакции и блокировки */
COURSE.addModule({
  id: 'm24', num: 24, part: 'dev',
  title: 'Транзакции и блокировки',
  short: 'Всё или ничего, кто кого ждёт и почему база иногда «висит».',
  goal: '<p>С базой банка одновременно работают кассы, мобильное приложение, отчёты и ночные задания. Этот модуль — о том, как они не портят друг другу данные: что такое транзакция, почему один сеанс ждёт другого, что видно в отчёте, пока данные меняются, и откуда берётся ошибка 1205.</p>' +
    '<p>Разработчику это нужно, чтобы не терять деньги в коде, администратору — чтобы понимать, почему «всё зависло» и кого искать.</p>',
  read: [
    ['Документация Microsoft: транзакции', 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/transactions-transact-sql'],
    ['Документация Microsoft: блокировки и версии строк', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/sql-server-transaction-locking-and-row-versioning-guide'],
    ['Документация Microsoft: уровни изоляции', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/set-transaction-isolation-level-transact-sql'],
    ['Документация Microsoft: взаимоблокировки', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/sql-server-deadlocks-guide'],
    ['Документация Microsoft: табличные подсказки', 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/hints-transact-sql-table']
  ],
  lessons: [
    {
      id: 'm24l1', title: 'Транзакция: всё или ничего', minutes: 18,
      steps: [
        {
          t: 'text', title: 'Деньги из воздуха',
          html: '<p>Со счёта 1004 нужно перевести 100 000 сомов на счёт 1002. Для человека это одно действие. Для базы — два: прибавить там, убавить здесь. Между ними доля секунды, и за неё успевает случиться что угодно: на счёте не хватило денег, пропала связь, отключили свет.</p>' +
            '<p><b>Транзакция</b> (transaction) — несколько команд, которые сервер выполняет как одну. Сохранится либо всё, либо ничего. От транзакции ждут четырёх свойств, их сокращают до <b>ACID</b>:</p>' +
            '<table><tr><th>Свойство</th><th>На примере перевода</th></tr>' +
            '<tr><td><b>A</b>tomicity — неделимость</td><td>списание и зачисление сохраняются вместе или не сохраняется ни одно</td></tr>' +
            '<tr><td><b>C</b>onsistency — согласованность</td><td>после перевода все правила базы выполнены: ключи, связи, <code>CHECK</code></td></tr>' +
            '<tr><td><b>I</b>solation — изолированность</td><td>другие не должны увидеть миг, когда деньги уже ушли, но ещё не пришли</td></tr>' +
            '<tr><td><b>D</b>urability — надёжность</td><td>сервер ответил «сохранено» — значит, перевод переживёт и выключенный рубильник</td></tr></table>' +
            '<p>За последнее отвечает <b>журнал транзакций</b> (transaction log). Сервер сначала записывает изменения в журнал на диск и только потом отвечает, что всё сохранено. После сбоя он читает журнал: завершённое доводит до конца, незавершённое отменяет.</p>'
        },
        {
          t: 'example', title: 'Две команды без транзакции', write: true, expectError: true,
          setup: 'ALTER TABLE Accounts ADD CONSTRAINT CK_Accounts_Balance CHECK (Balance >= 0);',
          html: '<p>Остаток не может быть отрицательным — это правило уже записано в таблице как <code>CHECK (Balance >= 0)</code>. Переводим 100 000 со счёта, на котором лежит 60 458:</p>',
          sql: 'UPDATE Accounts SET Balance = Balance + 100000 WHERE AccountID = 1002;\nUPDATE Accounts SET Balance = Balance - 100000 WHERE AccountID = 1004;\n\nSELECT AccountID, Balance FROM Accounts WHERE AccountID IN (1002, 1004);',
          after: '<p>Правило сработало: счёт 1004 в минус не ушёл. Но счёт 1002 свои 100 000 уже получил. Деньги появились из воздуха.</p>' +
            '<p>Пока вы не написали <code>BEGIN TRANSACTION</code>, каждая команда — сама себе транзакция: выполнилась и сразу сохранилась. Такой режим называют автоматической фиксацией (autocommit).</p>'
        },
        {
          t: 'example', title: 'BEGIN TRANSACTION, и всё равно беда', write: true, expectError: true,
          setup: 'ALTER TABLE Accounts ADD CONSTRAINT CK_Accounts_Balance CHECK (Balance >= 0);',
          html: '<p>Обернём обе команды в транзакцию. Казалось бы, теперь ошибка отменит всё:</p>',
          sql: 'BEGIN TRANSACTION;\n\nUPDATE Accounts SET Balance = Balance + 100000 WHERE AccountID = 1002;\nUPDATE Accounts SET Balance = Balance - 100000 WHERE AccountID = 1004;\n\nCOMMIT;\n\nSELECT AccountID, Balance FROM Accounts WHERE AccountID IN (1002, 1004);',
          after: '<p>Не отменила. Ошибка 547 отменила только ту команду, в которой случилась. Скрипт пошёл дальше, дошёл до <code>COMMIT</code> и честно сохранил половину перевода.</p>' +
            '<p>Добавьте первой строкой <code>SET XACT_ABORT ON;</code> и выполните снова. Теперь ошибка отменяет транзакцию целиком и останавливает пакет: до последнего <code>SELECT</code> дело не дойдёт, а вкладка «Что изменилось» останется пустой.</p>'
        },
        {
          t: 'text', title: 'Кто отменит транзакцию при ошибке',
          html: '<p>Есть два предохранителя. В серьёзном скрипте ставят оба.</p>' +
            '<table><tr><th>Предохранитель</th><th>Что делает</th></tr>' +
            '<tr><td><code>SET XACT_ABORT ON</code></td><td>любая ошибка во время выполнения отменяет всю транзакцию и обрывает пакет. По умолчанию настройка выключена</td></tr>' +
            '<tr><td><code>TRY … CATCH</code></td><td>при ошибке управление переходит в блок <code>CATCH</code>. Там вы сами пишете <code>ROLLBACK</code>, а заодно можете записать ошибку или сообщить о ней</td></tr></table>' +
            '<pre class="sql">SET XACT_ABORT ON;\n\nBEGIN TRY\n    BEGIN TRANSACTION;\n    -- все изменения\n    COMMIT;\nEND TRY\nBEGIN CATCH\n    IF @@TRANCOUNT > 0 ROLLBACK;   -- есть что отменять — отменяем\n    THROW;                         -- передать ошибку дальше\nEND CATCH;</pre>' +
            '<p>Функция <code>@@TRANCOUNT</code> показывает, открыта ли транзакция: 0 — нет, 1 и больше — да. Без проверки <code>ROLLBACK</code> сам может закончиться ошибкой: 3903, «отменять нечего».</p>' +
            '<div class="warn"><b>Программа устала ждать и отключилась</b>Если запрос оборвали по таймауту, <code>CATCH</code> не сработает. Без <code>XACT_ABORT</code> транзакция при этом может остаться открытой и держать чужие строки. Поэтому одного <code>CATCH</code> мало.</div>'
        },
        {
          t: 'example', title: 'Команда не упала, но ничего не сделала', write: true,
          html: '<p>Выдаём кредит: записываем договор и зачисляем деньги. В номере счёта опечатка: 10002 вместо 1002.</p>',
          sql: "SET XACT_ABORT ON;\n\nBEGIN TRY\n    BEGIN TRANSACTION;\n\n    INSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate,\n                       Amount, InterestRate, TermMonths, Status, DaysOverdue)\n    VALUES (7168, 2, 1, 19, '20261102', 200000, 20, 24, N'Активен', 0);\n\n    UPDATE Accounts SET Balance = Balance + 200000 WHERE AccountID = 10002;\n    IF @@ROWCOUNT <> 1\n        THROW 50010, N'Счёт для зачисления не найден', 1;\n\n    COMMIT;\n    PRINT N'Кредит выдан';\nEND TRY\nBEGIN CATCH\n    IF @@TRANCOUNT > 0 ROLLBACK;\n    PRINT CONCAT(N'Отменено: ', ERROR_MESSAGE());\nEND CATCH;\n\nSELECT COUNT(*) AS LoanSaved FROM Loans WHERE LoanID = 7168;",
          after: '<p><code>UPDATE</code>, который не нашёл ни одной строки, — для сервера не ошибка. Ни <code>XACT_ABORT</code>, ни <code>CATCH</code> сами его не заметят. Поэтому после важной команды проверяют <code>@@ROWCOUNT</code> и поднимают ошибку сами, через <code>THROW</code>.</p>' +
            '<p>Исправьте <code>10002</code> на <code>1002</code>: договор сохранится вместе с деньгами. А теперь верните ошибку и сотрите строку с <code>IF</code> и <code>THROW</code> — получится кредит, который клиент должен, но не получил.</p>'
        },
        {
          t: 'example', title: 'Точка сохранения: отменить не всё', write: true,
          html: '<p>Ночью банк начисляет проценты по депозитам, а потом списывает 500 сомов за обслуживание карт. Проценты нужны обязательно. Комиссию списываем, только если никто не уйдёт в минус. <b>Точка сохранения</b> (savepoint) — закладка внутри транзакции, к которой можно вернуться:</p>',
          sql: "BEGIN TRANSACTION;\n\nUPDATE Accounts SET Balance = Balance * 1.01\nWHERE AccountType = N'Депозит' AND CloseDate IS NULL;\n\nSAVE TRANSACTION BeforeFee;          -- закладка\n\nUPDATE Accounts SET Balance = Balance - 500\nWHERE AccountType = N'Карточный' AND CloseDate IS NULL;\n\nIF EXISTS (SELECT 1 FROM Accounts WHERE Balance < 0)\nBEGIN\n    ROLLBACK TRANSACTION BeforeFee;  -- вернуться к закладке\n    PRINT N'Комиссия отменена, проценты остались';\nEND;\n\nCOMMIT;",
          after: '<p>На вкладке «Что изменилось» — только депозиты. <code>ROLLBACK TRANSACTION имя</code> отменил то, что было <b>после</b> закладки, и не закрыл транзакцию: <code>COMMIT</code> всё ещё нужен.</p>' +
            '<p>Уберите имя и напишите просто <code>ROLLBACK</code>. Отменится всё, вместе с процентами, а <code>COMMIT</code> закончится ошибкой 3902: сохранять уже нечего.</p>'
        },
        {
          t: 'example', title: 'Вложенных транзакций не бывает',
          html: '<p>Процедура открывает транзакцию, внутри неё вызывают другую процедуру — и та тоже открывает транзакцию. Проследим за счётчиком:</p>',
          write: true,
          sql: 'BEGIN TRANSACTION;\nSELECT @@TRANCOUNT AS AfterFirstBegin;\n\n    BEGIN TRANSACTION;\n    DELETE FROM CurrencyRates;\n    SELECT @@TRANCOUNT AS AfterSecondBegin;\n    COMMIT;                                   -- внутренний\n\nSELECT @@TRANCOUNT AS AfterInnerCommit;\nROLLBACK;                                     -- внешний\n\nSELECT @@TRANCOUNT AS AtTheEnd, COUNT(*) AS RatesLeft FROM CurrencyRates;',
          after: '<p>Внутренний <code>COMMIT</code> ничего не сохранил, он только уменьшил счётчик с 2 до 1. По-настоящему сохраняет последний <code>COMMIT</code>, который доводит счётчик до нуля. А <code>ROLLBACK</code> отменяет всё до самого первого <code>BEGIN TRANSACTION</code> — сколько бы их ни было. Поэтому все 1434 курса на месте.</p>' +
            '<p>Отсюда правило: сколько раз написали <code>BEGIN TRANSACTION</code>, столько нужно <code>COMMIT</code>. Забыли один — транзакция осталась открытой.</p>'
        },
        {
          t: 'text', title: 'Что откат вернёт, а что нет',
          html: '<table><tr><th>Вернётся</th><th>Не вернётся</th></tr>' +
            '<tr><td>строки после <code>INSERT</code>, <code>UPDATE</code>, <code>DELETE</code>, <code>MERGE</code></td><td>номера <code>IDENTITY</code> и <code>SEQUENCE</code>: в нумерации останется пропуск</td></tr>' +
            '<tr><td>строки после <code>TRUNCATE TABLE</code></td><td>содержимое переменных и <code>@таблиц</code></td></tr>' +
            '<tr><td>созданные, изменённые и удалённые таблицы, индексы, процедуры</td><td>то, что уже ушло наружу: напечатанный чек, отправленное письмо</td></tr></table>' +
            '<p>Второй столбец полезен. Если нужно запомнить строки перед откатом, складывайте их в <code>@таблицу</code>: она переживёт <code>ROLLBACK</code>.</p>' +
            '<p>А письма и чеки отправляют <b>после</b> <code>COMMIT</code>. Иначе клиент получит сообщение о переводе, которого не было.</p>'
        },
        {
          t: 'quiz', id: 'm24l1q1',
          q: '<p>Настройку <code>XACT_ABORT</code> никто не включал. Что сохранится в таблице?</p>' +
            '<pre class="sql">CREATE TABLE T (n int PRIMARY KEY);\n\nBEGIN TRANSACTION;\nINSERT INTO T VALUES (1);\nINSERT INTO T VALUES (1);\nINSERT INTO T VALUES (2);\nCOMMIT;</pre>',
          options: ['Ничего: ошибка отменила транзакцию', 'Только 1', '1 и 2', 'Транзакция останется открытой'],
          answer: 2,
          explain: 'Повтор ключа отменяет одну команду, а не транзакцию. Скрипт идёт дальше, вставляет 2 и сохраняет всё, что получилось.'
        },
        {
          t: 'quiz', id: 'm24l1q2',
          q: '<p>Скрипт открыл две транзакции одну в другой и выполнил один <code>COMMIT</code>. Что с изменениями?</p>',
          options: ['Сохранены изменения внутренней транзакции', 'Сохранено всё', 'Пока не сохранено ничего: открыта внешняя транзакция', 'Всё отменено'],
          answer: 2,
          explain: 'COMMIT при @@TRANCOUNT = 2 только уменьшает счётчик. Сохранит всё следующий COMMIT, а ROLLBACK всё отменит.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm24l1t1', title: 'Открыть вклад', write: true,
          text: '<p>Клиент 1 открывает депозит и переводит на него деньги с карты. Сделайте это <b>одной транзакцией</b>:</p>' +
            '<ul><li>уменьшите <code>Balance</code> счёта 1001 на 200 000;</li>' +
            '<li>добавьте в <code>Accounts</code> счёт: <code>AccountID</code> — 1400, <code>AccountNumber</code> — 1280000000001400, <code>ClientID</code> — 1, валюта — KGS, тип — <b>Депозит</b>, дата открытия — 2 ноября 2026, остаток — 200 000.</li></ul>',
          solution: "BEGIN TRANSACTION;\n\nUPDATE Accounts\nSET Balance = Balance - 200000\nWHERE AccountID = 1001;\n\nINSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance)\nVALUES (1400, '1280000000001400', 1, 'KGS', N'Депозит', '20261102', 200000);\n\nCOMMIT;",
          probe: ['SELECT * FROM Accounts WHERE AccountID IN (1001, 1400);', 'SELECT SUM(Balance) AS Total FROM Accounts;'],
          check: { require: [['\\bBEGIN\\s+TRAN', 'Обе команды должны быть внутри одной транзакции: BEGIN TRANSACTION … COMMIT.']] },
          hint: 'BEGIN TRANSACTION, две команды, COMMIT. Порядок команд внутри не важен.',
          wrong: ["BEGIN TRANSACTION; UPDATE Accounts SET Balance = Balance - 200000 WHERE AccountID = 1001; INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance) VALUES (1400, '1280000000001400', 1, 'KGS', N'Депозит', '20261102', 200000);", "UPDATE Accounts SET Balance = Balance - 200000 WHERE AccountID = 1001; INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance) VALUES (1400, '1280000000001400', 1, 'KGS', N'Депозит', '20261102', 200000);", "BEGIN TRANSACTION; UPDATE Accounts SET Balance = Balance - 200000; INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance) VALUES (1400, '1280000000001400', 1, 'KGS', N'Депозит', '20261102', 200000); COMMIT;"],
          alsoOk: ["SET XACT_ABORT ON; BEGIN TRAN; INSERT INTO Accounts VALUES (1400, '1280000000001400', 1, 'KGS', N'Депозит', '2026-11-02', NULL, 200000); UPDATE Accounts SET Balance -= 200000 WHERE AccountID = 1001; COMMIT TRAN;"]
        },
        {
          t: 'task', id: 'm24l1t2', title: 'Две премии, одна ошибка', write: true,
          setup: 'ALTER TABLE Accounts ADD CONSTRAINT CK_Accounts_Balance CHECK (Balance >= 0);',
          text: '<p>Со счёта 1004 платят премии на счета 1002 и 1006, по 40 000. На 1004 всего 60 458, поэтому второе списание упирается в <code>CHECK (Balance >= 0)</code>. Скрипт падает с ошибкой, но часть денег успевает уйти.</p>' +
            '<p>Исправьте скрипт: при ошибке не должно сохраниться <b>ничего</b>. Саму ошибку не прячьте — её должны увидеть. Суммы и счета не меняйте.</p>',
          starter: 'BEGIN TRANSACTION;\n\nUPDATE Accounts SET Balance = Balance + 40000 WHERE AccountID = 1002;\nUPDATE Accounts SET Balance = Balance - 40000 WHERE AccountID = 1004;\n\nUPDATE Accounts SET Balance = Balance + 40000 WHERE AccountID = 1006;\nUPDATE Accounts SET Balance = Balance - 40000 WHERE AccountID = 1004;\n\nCOMMIT;',
          solution: 'SET XACT_ABORT ON;\n\nBEGIN TRANSACTION;\n\nUPDATE Accounts SET Balance = Balance + 40000 WHERE AccountID = 1002;\nUPDATE Accounts SET Balance = Balance - 40000 WHERE AccountID = 1004;\n\nUPDATE Accounts SET Balance = Balance + 40000 WHERE AccountID = 1006;\nUPDATE Accounts SET Balance = Balance - 40000 WHERE AccountID = 1004;\n\nCOMMIT;',
          probe: ['SELECT AccountID, Balance FROM Accounts;'],
          check: { error: true },
          hint: 'Одна настройка в начале скрипта. Или TRY … CATCH с ROLLBACK и THROW.',
          wrong: ['BEGIN TRANSACTION; UPDATE Accounts SET Balance = Balance + 40000 WHERE AccountID = 1002; UPDATE Accounts SET Balance = Balance - 40000 WHERE AccountID = 1004; UPDATE Accounts SET Balance = Balance + 40000 WHERE AccountID = 1006; UPDATE Accounts SET Balance = Balance - 40000 WHERE AccountID = 1004; COMMIT;', 'BEGIN TRY BEGIN TRANSACTION; UPDATE Accounts SET Balance = Balance + 40000 WHERE AccountID = 1002; UPDATE Accounts SET Balance = Balance - 40000 WHERE AccountID = 1004; UPDATE Accounts SET Balance = Balance + 40000 WHERE AccountID = 1006; UPDATE Accounts SET Balance = Balance - 40000 WHERE AccountID = 1004; COMMIT; END TRY BEGIN CATCH ROLLBACK; END CATCH;'],
          alsoOk: ['BEGIN TRY BEGIN TRANSACTION; UPDATE Accounts SET Balance = Balance + 40000 WHERE AccountID = 1002; UPDATE Accounts SET Balance = Balance - 40000 WHERE AccountID = 1004; UPDATE Accounts SET Balance = Balance + 40000 WHERE AccountID = 1006; UPDATE Accounts SET Balance = Balance - 40000 WHERE AccountID = 1004; COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH;']
        },
        {
          t: 'quiz', id: 'm24l1t3',
          q: '<p>Транзакция вставила строку с номером 57 (номера даёт <code>IDENTITY</code>), потом её отменили через <code>ROLLBACK</code>. Какой номер получит следующая строка?</p>',
          options: ['57 — отменённый номер вернётся', '58 — в нумерации останется пропуск', '1 — счётчик сбросится', 'Ошибка: номер 57 занят'],
          answer: 1,
          explain: 'Счётчик IDENTITY назад не идёт. Поэтому пропуски в номерах — это нормально, а не признак удалённых строк.'
        },
        {
          t: 'task', id: 'm24l1t4', title: 'Фонд оплаты не резиновый', write: true,
          text: '<p>Одной транзакцией повысьте оклады в <code>Employees</code>:</p>' +
            "<ol><li>кредитным специалистам (<code>Position = N'Кредитный специалист'</code>) — на 10%;</li>" +
            '<li>поставьте точку сохранения;</li>' +
            "<li>директорам филиалов (<code>N'Директор филиала'</code>) — на 20%;</li>" +
            '<li>если сумма всех окладов стала больше <b>4 600 000</b>, отмените <b>только третий шаг</b>.</li></ol>' +
            '<p>В конце сохраните транзакцию.</p>',
          solution: "BEGIN TRANSACTION;\n\nUPDATE Employees SET Salary = Salary * 1.10\nWHERE Position = N'Кредитный специалист';\n\nSAVE TRANSACTION BeforeDirectors;\n\nUPDATE Employees SET Salary = Salary * 1.20\nWHERE Position = N'Директор филиала';\n\nIF (SELECT SUM(Salary) FROM Employees) > 4600000\n    ROLLBACK TRANSACTION BeforeDirectors;\n\nCOMMIT;",
          probe: ['SELECT EmployeeID, Salary FROM Employees;'],
          check: {
            require: [
              ['\\bSAVE\\s+TRAN', 'Поставьте точку сохранения: SAVE TRANSACTION имя.'],
              ['ROLLBACK\\s+TRAN\\w*\\s+\\w+', 'Отменить нужно только часть: ROLLBACK TRANSACTION имя_точки.']
            ]
          },
          hint: 'Сумму окладов можно сравнить прямо в IF: (SELECT SUM(Salary) FROM Employees) > 4600000.',
          wrong: ["BEGIN TRANSACTION; UPDATE Employees SET Salary = Salary * 1.10 WHERE Position = N'Кредитный специалист'; SAVE TRANSACTION p; UPDATE Employees SET Salary = Salary * 1.20 WHERE Position = N'Директор филиала'; COMMIT;", "BEGIN TRANSACTION; SAVE TRANSACTION p; UPDATE Employees SET Salary = Salary * 1.10 WHERE Position = N'Кредитный специалист'; UPDATE Employees SET Salary = Salary * 1.20 WHERE Position = N'Директор филиала'; IF (SELECT SUM(Salary) FROM Employees) > 4600000 ROLLBACK TRANSACTION p; COMMIT;"],
          alsoOk: ["DECLARE @s decimal(18, 2); BEGIN TRAN; UPDATE Employees SET Salary *= 1.1 WHERE Position = N'Кредитный специалист'; SAVE TRAN p; UPDATE Employees SET Salary *= 1.2 WHERE Position = N'Директор филиала'; SELECT @s = SUM(Salary) FROM Employees; IF @s > 4600000 BEGIN ROLLBACK TRAN p; END; COMMIT;"]
        },
        {
          t: 'order', id: 'm24l1t5',
          q: '<p>Соберите надёжный скрипт. В каком порядке идут части?</p>',
          items: ['SET XACT_ABORT ON', 'BEGIN TRY', 'BEGIN TRANSACTION', 'Изменения и проверка @@ROWCOUNT', 'COMMIT', 'END TRY, BEGIN CATCH', 'IF @@TRANCOUNT > 0 ROLLBACK', 'THROW'],
          explain: 'COMMIT — последняя команда внутри TRY: до него доходят, только если ошибок не было. В CATCH сначала откат, потом THROW — после него уже ничего не выполняется.'
        }
      ]
    },
    {
      id: 'm24l2', title: 'Блокировки: кто кого ждёт', minutes: 18,
      steps: [
        {
          t: 'text', title: 'Касса зависла, а бухгалтер на обеде',
          html: '<p>В 13:10 звонят из кассы: «Программа висит, остаток клиента не показывает». Сервер не нагружен, сеть в порядке. Оказывается, бухгалтер в 12:55 открыл транзакцию, поправил этот самый счёт, увидел звонок от коллег — и ушёл обедать, не нажав <code>COMMIT</code>.</p>' +
            '<p>Сервер всё делает правильно. Пока изменение не подтверждено, показывать новый остаток нельзя: вдруг бухгалтер его отменит. А старый уже перезаписан. Поэтому касса ждёт.</p>' +
            '<p>Очередь держится на <b>блокировках</b> (locks). Блокировка — отметка на строке, странице или таблице: «занято». Главных видов два:</p>' +
            '<ul><li><b>S</b> (shared, общая) — «я читаю». Читать одну строку могут сразу многие. При обычных настройках такая отметка снимается сразу после чтения.</li>' +
            '<li><b>X</b> (exclusive, монопольная) — «я меняю». Рядом с ней не может быть ни чужого чтения, ни чужого изменения. Держится <b>до конца транзакции</b>.</li></ul>' +
            '<p>Ожидание по умолчанию бесконечное: касса простоит, пока бухгалтер не вернётся.</p>'
        },
        {
          t: 'widget', title: 'Обед бухгалтера по шагам', w: 'twoSessions',
          opts: {
            title: 'Сеанс A — бухгалтер, сеанс B — касса',
            custom: {
              title: 'Обед бухгалтера',
              text: 'Бухгалтер поправил счёт 1001 и не завершил транзакцию. Касса смотрит два счёта.',
              a: ['BEGIN TRAN', 'UPDATE Accounts SET Balance = Balance - 5000 WHERE AccountID = 1001', 'COMMIT'],
              b: ['SELECT Balance FROM Accounts WHERE AccountID = 1002', 'SELECT Balance FROM Accounts WHERE AccountID = 1001'],
              order: ['a', 'a', 'b', 'b', 'a'],
              vary: '',
              levels: ['READ COMMITTED']
            }
          },
          after: '<p>Соседний счёт 1002 касса прочитала без задержки: занята одна строка, а не вся таблица. На счёте 1001 она встала в очередь, а после <code>COMMIT</code> сразу получила ответ. Смотрите на нижний ряд: кто какую блокировку держит и кто ждёт.</p>'
        },
        {
          t: 'text', title: 'Виды блокировок и кто с кем уживается',
          html: '<table><tr><th>Блокировка</th><th>Кто ставит</th></tr>' +
            '<tr><td><b>S</b> — общая</td><td>чтение</td></tr>' +
            '<tr><td><b>U</b> — обновления (update)</td><td><code>UPDATE</code>, пока ищет нужные строки: «сейчас читаю, потом, возможно, изменю». Второй такой же рядом не встанет</td></tr>' +
            '<tr><td><b>X</b> — монопольная</td><td>изменение строки</td></tr>' +
            '<tr><td><b>IS</b>, <b>IX</b> — намерения (intent)</td><td>ставятся на таблицу: «внутри у меня заняты строки». Табличка на двери подъезда, чтобы не обходить все квартиры</td></tr>' +
            '<tr><td><b>Sch-M</b> — изменение схемы</td><td><code>ALTER TABLE</code>, <code>DROP TABLE</code>, <code>TRUNCATE</code>. Не уживается ни с чем, даже с чтением через <code>NOLOCK</code></td></tr></table>' +
            '<p>Одна транзакция уже держит строку, другая просит:</p>' +
            '<table><tr><th>Держат \\ просят</th><th>S</th><th>U</th><th>X</th></tr>' +
            '<tr><td><b>S</b></td><td>можно</td><td>можно</td><td>ждать</td></tr>' +
            '<tr><td><b>U</b></td><td>можно</td><td>ждать</td><td>ждать</td></tr>' +
            '<tr><td><b>X</b></td><td>ждать</td><td>ждать</td><td>ждать</td></tr></table>' +
            '<p>Запомнить проще так: читатели друг другу не мешают, писатель мешает всем, и все мешают писателю.</p>'
        },
        {
          t: 'widget', title: 'Без индекса ждут и те, кому чужая строка не нужна', w: 'twoSessions',
          opts: { scenario: 'scan', title: 'Поиск по ключу и поиск по столбцу без индекса' },
          after: '<p>Сеансу B нужен счёт 1003, а занят счёт 1001. Но индекса по <code>AccountNumber</code> нет, и сервер читает таблицу подряд — пока не упрётся в занятую строку. С индексом он пошёл бы сразу к своей. Немало жалоб «всё зависло» лечится не транзакциями, а индексом: этим займёмся в модуле 25.</p>'
        },
        {
          t: 'example', title: 'Считать до транзакции, менять внутри', write: true,
          html: '<p>Чем короче транзакция, тем меньше ждут остальные. Тяжёлый расчёт — обороты по десяти тысячам операций — делаем заранее, до <code>BEGIN TRANSACTION</code>. Внутри остаются только сами изменения:</p>',
          sql: "SET XACT_ABORT ON;\n\n-- 1. Долго считаем. Никто никого не ждёт\nSELECT AccountID, SUM(Amount) AS Turnover\nINTO #active\nFROM Transactions\nWHERE Status = N'Проведена'\n  AND TransDate >= '20261001' AND TransDate < '20261101'\nGROUP BY AccountID\nHAVING SUM(Amount) > 100000;\n\n-- 2. Быстро меняем\nBEGIN TRANSACTION;\n\nUPDATE a\nSET Balance = a.Balance + 100\nFROM Accounts a\nJOIN #active t ON t.AccountID = a.AccountID\nWHERE a.Currency = 'KGS';\n\nCOMMIT;",
          after: '<p>На учебной базе разницы не почувствовать: всё занимает миллисекунды. На рабочей расчёт может идти минуту. Окажись он внутри, после первого же <code>UPDATE</code>, — всю эту минуту изменённые счета были бы заняты.</p>' +
            '<p>По той же причине внутри транзакции не ждут человека: никаких «показать окно и спросить, верно ли».</p>'
        },
        {
          t: 'text', title: 'Когда занимают всю таблицу',
          html: '<p>Каждая блокировка — запись в памяти сервера. Если одна команда набрала в таблице <b>5000 блокировок или больше</b>, сервер пробует заменить их одной — на всю таблицу. Это <b>укрупнение</b> (lock escalation). Памяти уходит меньше, зато теперь ждут все, кто пришёл к этой таблице.</p>' +
            '<ul><li>Массовые <code>UPDATE</code> и <code>DELETE</code> делают порциями — меньше 5000 строк за раз, каждая порция сохраняется отдельно. Цикл для этого был в модуле 17.</li>' +
            '<li>Для таблицы укрупнение можно запретить: <code>ALTER TABLE Transactions SET (LOCK_ESCALATION = DISABLE);</code>. Это крайняя мера: память под блокировки не бесконечна.</li>' +
            '<li>Большие правки и создание индексов планируют на ночь.</li></ul>' +
            '<div class="tip"><b>Новые версии</b>В SQL Server 2025 и Azure SQL есть оптимизированная блокировка (optimized locking): строки освобождаются сразу после изменения, до конца транзакции остаётся одна отметка. Укрупнение случается гораздо реже. В SQL Server 2025 её нужно включить для базы.</div>'
        },
        {
          t: 'widget', title: 'NOLOCK: читать, не спрашивая', w: 'twoSessions',
          opts: { scenario: 'dirty', title: 'Что увидит B, пока A не закончил' },
          after: '<p>На уровне <code>READ UNCOMMITTED</code> сеанс B не ждёт — и видит остаток 0, которого в базе по-настоящему никогда не было: A отменил изменение. Это <b>грязное чтение</b> (dirty read). Переключите уровень на <code>READ COMMITTED</code>: B подождёт и увидит правду.</p>'
        },
        {
          t: 'text', title: 'Цена NOLOCK',
          html: '<p>Подсказку <code>WITH (NOLOCK)</code> любят ставить во все отчёты: «чтобы не мешал и не ждал». Она включает тот же <code>READ UNCOMMITTED</code> для одной таблицы:</p>' +
            '<pre class="sql">SELECT SUM(Balance) FROM Accounts WITH (NOLOCK);</pre>' +
            '<p>Ждать запрос действительно не будет. Но отчёт может:</p>' +
            '<ul><li>учесть изменение, которое потом отменят;</li>' +
            '<li>показать половину чужой транзакции: деньги ушли, но ещё не пришли;</li>' +
            '<li>пропустить строку или посчитать её дважды, если во время чтения она переехала на другую страницу;</li>' +
            '<li>упасть с ошибкой 601: данные сдвинулись прямо под запросом.</li></ul>' +
            '<p>Для вопроса «сколько примерно строк» это терпимо. Для денег, остатков и отчёта в Нацбанк — нет. Если отчёты мешают работе, правильнее включить версии строк — о них следующий урок.</p>'
        },
        {
          t: 'text', title: 'Кто держит всех: взгляд администратора',
          html: '<p>На рабочем сервере очередь видно в служебных представлениях. Самый короткий вопрос — кто ждёт и кого:</p>' +
            '<pre class="sql">SELECT session_id, blocking_session_id, wait_type, wait_time, command\nFROM sys.dm_exec_requests\nWHERE blocking_session_id &lt;> 0;</pre>' +
            '<p>Обычно ждёт целая цепочка: 71 ждёт 64, 64 ждёт 58. Искать надо <b>начало цепочки</b> — того, кто держит других, а сам никого не ждёт. Часто это не тяжёлый запрос, а сеанс, который вообще ничего не делает: открыл транзакцию и забыл.</p>' +
            '<ul><li>Сначала выяснить, чей это сеанс, и попросить завершить транзакцию.</li>' +
            '<li>Если некого просить — <code>KILL 58;</code>. Сервер отменит транзакцию этого сеанса. Долго менял — долго и отменять будет.</li>' +
            '<li>Программе не обязательно ждать вечно: <code>SET LOCK_TIMEOUT 5000;</code> — подождать 5 секунд и получить ошибку 1222. Транзакцию эта ошибка сама не закрывает, <code>ROLLBACK</code> остаётся за вами.</li></ul>' +
            '<p>Подробно о наблюдении за сервером — в модуле 31.</p>'
        },
        {
          t: 'quiz', id: 'm24l2q1',
          q: '<p>Сеанс A выполнил <code>BEGIN TRAN; SELECT Balance FROM Accounts WHERE AccountID = 1001;</code> и задумался. Настройки обычные. Сеанс B хочет изменить этот счёт. Что будет?</p>',
          options: ['B ждёт, пока A завершит транзакцию', 'B изменит счёт сразу: S-блокировка снята сразу после чтения', 'B получит ошибку', 'B изменит счёт, но COMMIT ему запретят'],
          answer: 1,
          explain: 'На уровне READ COMMITTED блокировка чтения живёт, пока строка читается. До конца транзакции держатся только блокировки изменения.'
        }
      ],
      training: [
        {
          t: 'quiz', id: 'm24l2t1',
          q: '<p>Сеанс A изменил счёт 1001 и не завершил транзакцию. Кто из остальных <b>не</b> будет ждать? Уровень изоляции обычный, версии строк выключены. Отметьте всех.</p>',
          options: ['<code>SELECT … WHERE AccountID = 1001</code>', '<code>SELECT … WHERE AccountID = 1050</code>', '<code>UPDATE … WHERE AccountID = 1001</code>', '<code>SELECT … FROM Accounts WITH (NOLOCK)</code>'],
          answer: [1, 3],
          explain: 'Счёт 1050 находят по ключу, занятая строка на пути не попадётся. NOLOCK читает, не глядя на блокировки, — и рискует увидеть то, что отменят.'
        },
        {
          t: 'task', id: 'm24l2t2', title: 'Сделать транзакцию короче', write: true,
          setup: 'CREATE TABLE BonusLog (\n    AccountID int NOT NULL PRIMARY KEY,\n    Bonus decimal(18, 2) NOT NULL\n);',
          text: '<p>Скрипт закрывает месяц: снимает по 50 сомов с текущих счетов, считает, у каких счетов за октябрь больше 4 операций, начисляет им бонус 200 и записывает бонус в <code>BonusLog</code>.</p>' +
            '<p>Работает он верно, но подсчёт идёт <b>между</b> изменениями. Всё это время счета из первого шага заняты, и кассы ждут. Перенесите подсчёт до начала транзакции. Все изменения должны остаться внутри.</p>',
          starter: "BEGIN TRANSACTION;\n\nUPDATE Accounts\nSET Balance = Balance - 50\nWHERE AccountType = N'Текущий' AND Currency = 'KGS' AND Balance >= 50;\n\nSELECT AccountID, COUNT(*) AS Cnt\nINTO #active\nFROM Transactions\nWHERE TransDate >= '20261001' AND TransDate < '20261101'\nGROUP BY AccountID\nHAVING COUNT(*) > 4;\n\nUPDATE a\nSET Balance = a.Balance + 200\nFROM Accounts a\nJOIN #active t ON t.AccountID = a.AccountID;\n\nINSERT INTO BonusLog (AccountID, Bonus)\nSELECT AccountID, 200 FROM #active;\n\nCOMMIT;",
          solution: "SELECT AccountID, COUNT(*) AS Cnt\nINTO #active\nFROM Transactions\nWHERE TransDate >= '20261001' AND TransDate < '20261101'\nGROUP BY AccountID\nHAVING COUNT(*) > 4;\n\nBEGIN TRANSACTION;\n\nUPDATE Accounts\nSET Balance = Balance - 50\nWHERE AccountType = N'Текущий' AND Currency = 'KGS' AND Balance >= 50;\n\nUPDATE a\nSET Balance = a.Balance + 200\nFROM Accounts a\nJOIN #active t ON t.AccountID = a.AccountID;\n\nINSERT INTO BonusLog (AccountID, Bonus)\nSELECT AccountID, 200 FROM #active;\n\nCOMMIT;",
          probe: ['SELECT * FROM BonusLog;', 'SELECT AccountID, Balance FROM Accounts;'],
          check: {
            require: [['\\bBEGIN\\s+TRAN', 'Изменения должны остаться внутри транзакции: BEGIN TRANSACTION … COMMIT.']],
            forbid: [
              ['BEGIN\\s+TRAN\\w*[\\s\\S]*GROUP\\s+BY[\\s\\S]*COMMIT', 'Подсчёт с GROUP BY всё ещё внутри транзакции. Перенесите его выше BEGIN TRANSACTION.'],
              ['(UPDATE|INTO\\s+(dbo\\.)?BonusLog)[\\s\\S]*BEGIN\\s+TRAN', 'Одно из изменений оказалось до BEGIN TRANSACTION. Наружу выносят только подсчёт.']
            ]
          },
          hint: 'Достаточно перенести одну команду — SELECT … INTO — в начало скрипта.',
          wrong: ["BEGIN TRANSACTION; UPDATE Accounts SET Balance = Balance - 50 WHERE AccountType = N'Текущий' AND Currency = 'KGS' AND Balance >= 50; SELECT AccountID, COUNT(*) AS Cnt INTO #active FROM Transactions WHERE TransDate >= '20261001' AND TransDate < '20261101' GROUP BY AccountID HAVING COUNT(*) > 4; UPDATE a SET Balance = a.Balance + 200 FROM Accounts a JOIN #active t ON t.AccountID = a.AccountID; INSERT INTO BonusLog (AccountID, Bonus) SELECT AccountID, 200 FROM #active; COMMIT;", "SELECT AccountID, COUNT(*) AS Cnt INTO #active FROM Transactions WHERE TransDate >= '20261001' AND TransDate < '20261101' GROUP BY AccountID HAVING COUNT(*) > 4; UPDATE Accounts SET Balance = Balance - 50 WHERE AccountType = N'Текущий' AND Currency = 'KGS' AND Balance >= 50; UPDATE a SET Balance = a.Balance + 200 FROM Accounts a JOIN #active t ON t.AccountID = a.AccountID; INSERT INTO BonusLog (AccountID, Bonus) SELECT AccountID, 200 FROM #active;", "UPDATE Accounts SET Balance = Balance - 50 WHERE AccountType = N'Текущий' AND Currency = 'KGS' AND Balance >= 50; SELECT AccountID, COUNT(*) AS Cnt INTO #active FROM Transactions WHERE TransDate >= '20261001' AND TransDate < '20261101' GROUP BY AccountID HAVING COUNT(*) > 4; BEGIN TRANSACTION; UPDATE a SET Balance = a.Balance + 200 FROM Accounts a JOIN #active t ON t.AccountID = a.AccountID; INSERT INTO BonusLog (AccountID, Bonus) SELECT AccountID, 200 FROM #active; COMMIT;"],
          alsoOk: ["DECLARE @t TABLE (AccountID int PRIMARY KEY); INSERT INTO @t SELECT AccountID FROM Transactions WHERE TransDate >= '20261001' AND TransDate < '20261101' GROUP BY AccountID HAVING COUNT(*) > 4; BEGIN TRAN; UPDATE Accounts SET Balance -= 50 WHERE AccountType = N'Текущий' AND Currency = 'KGS' AND Balance >= 50; INSERT INTO BonusLog SELECT AccountID, 200 FROM @t; UPDATE Accounts SET Balance += 200 WHERE AccountID IN (SELECT AccountID FROM @t); COMMIT;"]
        },
        {
          t: 'quiz', id: 'm24l2t3',
          q: '<p>Одна команда <code>UPDATE</code> меняет 40 000 строк таблицы операций в рабочее время. Чего ждать?</p>',
          options: ['Ничего особенного: заняты только эти строки', 'Сервер, скорее всего, займёт всю таблицу, и ждать будут все', 'Команда упадёт: больше 5000 строк менять нельзя', 'Остальные увидят строки по мере изменения'],
          answer: 1,
          explain: 'После 5000 блокировок сервер пробует заменить их одной на таблицу. Поэтому массовые правки делают порциями или ночью.'
        },
        {
          t: 'task', id: 'm24l2t4', title: 'Кто держит всех', write: true,
          setup: "CREATE TABLE Sessions (\n    SessionID int NOT NULL PRIMARY KEY,\n    BlockedBy int NOT NULL,   -- 0: никого не ждёт\n    LoginName nvarchar(50) NOT NULL,\n    WaitSec int NOT NULL\n);\nINSERT INTO Sessions (SessionID, BlockedBy, LoginName, WaitSec) VALUES\n(52, 0, N'report', 0), (58, 0, N'buhgalter', 0), (61, 58, N'kassa_1', 840), (64, 58, N'kassa_2', 790),\n(66, 0, N'mobile', 0), (71, 64, N'kassa_3', 600), (73, 66, N'bankomat', 15), (75, 71, N'mobile', 420);\nCREATE TABLE HeadBlockers (SessionID int NOT NULL PRIMARY KEY, LoginName nvarchar(50) NOT NULL);",
          text: '<p>В таблице <code>Sessions</code> — снимок сеансов: <code>SessionID</code>, кого ждёт <code>BlockedBy</code> (0 — никого), <code>LoginName</code>, сколько секунд ждёт <code>WaitSec</code>.</p>' +
            '<p>Запишите в пустую таблицу <code>HeadBlockers</code> (<code>SessionID</code>, <code>LoginName</code>) всех, с кого начинаются цепочки: они кого-то <b>держат</b>, а сами <b>никого не ждут</b>.</p>',
          solution: 'INSERT INTO HeadBlockers (SessionID, LoginName)\nSELECT s.SessionID, s.LoginName\nFROM Sessions s\nWHERE s.BlockedBy = 0\n  AND EXISTS (SELECT 1 FROM Sessions w WHERE w.BlockedBy = s.SessionID);',
          probe: ['SELECT * FROM HeadBlockers;'],
          hint: 'Два условия: сам не ждёт и есть хотя бы один, кто ждёт его.',
          wrong: ['INSERT INTO HeadBlockers (SessionID, LoginName) SELECT SessionID, LoginName FROM Sessions WHERE BlockedBy = 0;', 'INSERT INTO HeadBlockers (SessionID, LoginName) SELECT DISTINCT s.SessionID, s.LoginName FROM Sessions s JOIN Sessions w ON w.BlockedBy = s.SessionID;'],
          alsoOk: ['INSERT INTO HeadBlockers SELECT DISTINCT s.SessionID, s.LoginName FROM Sessions s JOIN Sessions w ON w.BlockedBy = s.SessionID WHERE s.BlockedBy = 0;', 'INSERT INTO HeadBlockers SELECT SessionID, LoginName FROM Sessions WHERE BlockedBy = 0 AND SessionID IN (SELECT BlockedBy FROM Sessions);']
        },
        {
          t: 'quiz', id: 'm24l2t5',
          q: '<p>Для какого запроса <code>WITH (NOLOCK)</code> терпим?</p>',
          options: ['Остаток клиента на экране кассира', 'Ежемесячный отчёт в Нацбанк', 'Примерное число строк в таблице операций, для графика нагрузки', 'Проверка, хватает ли денег перед списанием'],
          answer: 2,
          explain: 'Здесь ошибка на несколько строк ничего не меняет. Там, где по цифре принимают решение, грязные данные недопустимы.'
        }
      ]
    },
    {
      id: 'm24l3', title: 'Уровни изоляции и версии строк', minutes: 20,
      steps: [
        {
          t: 'text', title: 'Итог не сходится с расшифровкой',
          html: '<p>Отчёт за день состоит из двух запросов: сначала общая сумма, потом она же по филиалам. Суммы не сошлись на 1000 сомов. Ошибки в запросах нет: между ними кто-то успел провести платёж.</p>' +
            '<p>Насколько транзакция защищена от чужих изменений, решает <b>уровень изоляции</b> (isolation level). От чего вообще можно защищаться:</p>' +
            '<table><tr><th>Явление</th><th>Что случилось</th></tr>' +
            '<tr><td>Грязное чтение (dirty read)</td><td>увидели чужое изменение, которое потом отменили</td></tr>' +
            '<tr><td>Неповторяемое чтение (non-repeatable read)</td><td>прочитали строку дважды и получили разные значения</td></tr>' +
            '<tr><td>Фантом (phantom)</td><td>тот же запрос во второй раз вернул новую строку</td></tr>' +
            '<tr><td>Потерянное обновление (lost update)</td><td>двое прочитали одно значение, оба записали своё — первая запись пропала</td></tr></table>'
        },
        {
          t: 'widget', title: 'Прочитать дважды', w: 'twoSessions',
          opts: { scenarios: ['nonrepeatable', 'phantom'], title: 'A читает два раза, B вмешивается между ними' },
          after: '<p>Сначала посмотрите оба сценария на <code>READ COMMITTED</code>, потом меняйте уровень. <code>REPEATABLE READ</code> держит прочитанные строки, и изменить их нельзя — но <b>новую</b> строку вставить можно. От новых строк спасает только <code>SERIALIZABLE</code>: он занимает весь диапазон. А <code>SNAPSHOT</code> не заставляет ждать никого.</p>'
        },
        {
          t: 'text', title: 'Пять уровней',
          html: '<table><tr><th>Уровень</th><th>Грязное чтение</th><th>Неповторяемое</th><th>Фантом</th><th>Чем платим</th></tr>' +
            '<tr><td><code>READ UNCOMMITTED</code></td><td>бывает</td><td>бывает</td><td>бывает</td><td>неверными цифрами</td></tr>' +
            '<tr><td><code>READ COMMITTED</code> — по умолчанию</td><td>нет</td><td>бывает</td><td>бывает</td><td>читатели ждут писателей</td></tr>' +
            '<tr><td><code>REPEATABLE READ</code></td><td>нет</td><td>нет</td><td>бывает</td><td>писатели ждут читателей</td></tr>' +
            '<tr><td><code>SNAPSHOT</code></td><td>нет</td><td>нет</td><td>нет</td><td>местом для старых версий и ошибкой 3960</td></tr>' +
            '<tr><td><code>SERIALIZABLE</code></td><td>нет</td><td>нет</td><td>нет</td><td>ждут почти все, чаще взаимоблокировки</td></tr></table>' +
            '<pre class="sql">SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;</pre>' +
            '<p>Настройка действует на ваш сеанс, пока вы её не поменяете или не отключитесь. Если уровень задали внутри процедуры, после выхода из неё вернётся прежний.</p>' +
            '<p>На <b>запись</b> уровень не влияет: изменённая строка занята до конца транзакции всегда.</p>'
        },
        {
          t: 'example', title: 'Два запроса, одна картина',
          html: '<p>Итог и расшифровка должны сойтись. Поднимаем уровень, читаем оба раза внутри одной транзакции и сразу возвращаем обычный:</p>',
          sql: "SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;\nBEGIN TRANSACTION;\n\nSELECT SUM(Balance) AS Total\nFROM Accounts\nWHERE Currency = 'KGS';\n\nSELECT AccountType, SUM(Balance) AS Total\nFROM Accounts\nWHERE Currency = 'KGS'\nGROUP BY AccountType;\n\nCOMMIT;\nSET TRANSACTION ISOLATION LEVEL READ COMMITTED;",
          after: '<p>Одного <code>BEGIN TRANSACTION</code> для этого мало: на <code>READ COMMITTED</code> блокировки чтения снимаются сразу, и между запросами по-прежнему может вклиниться чужой платёж. Защищает именно <b>уровень</b>, а транзакция задаёт, до какого момента.</p>' +
            '<p>Цена: пока отчёт считается, изменить счёт не сможет никто, даже долларовый. Индекса по валюте нет, поэтому сервер прочитал и занял всю таблицу. Ночью это терпимо, днём лучше <code>SNAPSHOT</code>.</p>'
        },
        {
          t: 'text', title: 'Версии строк: читатели и писатели не ждут друг друга',
          html: '<p>Есть другой путь. Меняя строку, сервер откладывает её прежнюю <b>версию</b> в служебную базу tempdb. Читатель берёт версию и не ждёт. Включает это администратор — для всей базы:</p>' +
            '<pre class="sql">-- обычный READ COMMITTED начинает читать версии, код программ не меняется\nALTER DATABASE Bank SET READ_COMMITTED_SNAPSHOT ON;\n\n-- разрешить отдельный уровень SNAPSHOT: его программа выбирает сама\nALTER DATABASE Bank SET ALLOW_SNAPSHOT_ISOLATION ON;</pre>' +
            '<table><tr><th></th><th>READ_COMMITTED_SNAPSHOT (RCSI)</th><th>SNAPSHOT</th></tr>' +
            '<tr><td>Данные на какой момент</td><td>на начало <b>каждой команды</b></td><td>на начало <b>транзакции</b></td></tr>' +
            '<tr><td>Нужно менять программу</td><td>нет</td><td>да: <code>SET TRANSACTION ISOLATION LEVEL SNAPSHOT</code></td></tr>' +
            '<tr><td>Если строку успел изменить другой</td><td>подождёт и изменит новое значение</td><td>ошибка 3960, транзакция отменена</td></tr></table>' +
            '<ul><li>В SQL Server режим RCSI по умолчанию выключен, в Azure SQL — включён.</li>' +
            '<li>Плата — место в tempdb и до 14 байт на строку. Долгая забытая транзакция не даёт удалить старые версии, и tempdb растёт.</li>' +
            '<li>Команде, которая включает RCSI, нужно остаться в базе одной. Поэтому её выполняют, когда никто не работает.</li></ul>' +
            '<div class="tip"><b>В «Двух сеансах»</b>Флажок <code>READ_COMMITTED_SNAPSHOT ON</code> под сценарием включает этот режим. Попробуйте его в виджете выше и в сценарии «Грязное чтение» из прошлого урока: сеанс B увидит прежний остаток и не будет ждать.</div>'
        },
        {
          t: 'widget', title: 'Потерянное обновление', w: 'twoSessions',
          opts: { scenarios: ['lost', 'updlock'], title: 'Два кассира снимают деньги с одного счёта' },
          after: '<p>Один снял 100, второй — 200, а остаток уменьшился только на 200. Ошибки никто не увидел. Обычный уровень и RCSI от этого <b>не спасают</b>. <code>REPEATABLE READ</code> превращает потерю в ошибку 1205, <code>SNAPSHOT</code> — в 3960: это лучше, чем молча потерять деньги.</p>' +
            '<p>Во втором сценарии чтение идёт с подсказкой <code>UPDLOCK</code> — «читаю, чтобы потом изменить». Второй кассир ждёт своей очереди уже на чтении и видит новый остаток.</p>'
        },
        {
          t: 'example', title: 'Проще всего — одной командой', write: true,
          html: '<p>Потеря возникает там, где значение <b>прочитали</b> в программу, а потом <b>записали</b> обратно. Если считать прямо в <code>UPDATE</code>, промежутка нет:</p>',
          sql: 'DECLARE @amount decimal(18, 2) = 200;\n\nUPDATE Accounts\nSET Balance = Balance - @amount\nOUTPUT inserted.AccountID, deleted.Balance AS Was, inserted.Balance AS Now\nWHERE AccountID = 1001\n  AND Balance >= @amount;',
          after: '<p>Команда сама читает, проверяет и меняет. Второй кассир дождётся первого и отнимет уже от нового остатка. <code>OUTPUT</code> вернул и старое, и новое значение, отдельный <code>SELECT</code> не нужен.</p>' +
            '<p>Поставьте сумму 400000. Денег не хватит, условие не выполнится, команда не изменит ни строки и вернёт пустой результат.</p>'
        },
        {
          t: 'example', title: 'Добавить, если ещё нет', write: true,
          html: '<p>Другая классическая гонка: две программы проверили, что курса на сегодня ещё нет, и обе его добавили. Проверка и вставка должны быть одной командой, а проверенное место — занятым:</p>',
          sql: "INSERT INTO CurrencyRates (RateDate, Currency, Rate)\nSELECT '20261102', 'USD', 87.05\nWHERE NOT EXISTS (\n    SELECT 1\n    FROM CurrencyRates WITH (UPDLOCK, HOLDLOCK)\n    WHERE RateDate = '20261102' AND Currency = 'USD'\n);\n\nPRINT CONCAT(N'Добавлено строк: ', @@ROWCOUNT);",
          after: '<p><code>HOLDLOCK</code> — то же, что <code>SERIALIZABLE</code>, но для одной таблицы. Он занимает даже <b>пустое место</b>, где могла бы появиться такая строка. <code>UPDLOCK</code> пускает к проверке по одному. Чтобы сервер занял только этот кусочек, а не всю таблицу, нужен индекс по дате и валюте.</p>' +
            '<p>Самая надёжная защита от повторов — уникальный ключ. Подсказки избавляют от ошибок, а ключ не даст испортить данные, даже если про подсказки забыли.</p>'
        },
        {
          t: 'text', title: 'Что выбрать',
          html: '<table><tr><th>Задача</th><th>Решение</th></tr>' +
            '<tr><td>обычная программа</td><td><code>READ COMMITTED</code>; если отчёты и кассы мешают друг другу — включить RCSI</td></tr>' +
            '<tr><td>отчёт из нескольких запросов должен сойтись</td><td><code>SNAPSHOT</code>, а если он не разрешён — <code>SERIALIZABLE</code> ночью</td></tr>' +
            '<tr><td>изменить остаток, счётчик, количество на складе</td><td>одна команда <code>UPDATE</code> с условием</td></tr>' +
            '<tr><td>прочитать, посчитать в программе и записать</td><td><code>UPDLOCK</code> при чтении внутри транзакции</td></tr>' +
            '<tr><td>добавить, если нет</td><td><code>INSERT … WHERE NOT EXISTS</code> с <code>UPDLOCK, HOLDLOCK</code> и уникальный ключ</td></tr></table>' +
            '<p>Поднимать уровень для всей программы «на всякий случай» не стоит: ждать начнут даже те, кому это не нужно.</p>'
        },
        {
          t: 'quiz', id: 'm24l3q1',
          q: '<p>В базе включён <code>READ_COMMITTED_SNAPSHOT</code>. Отчёт из двух <code>SELECT</code> в одной транзакции всё равно не сошёлся. Почему?</p>',
          options: ['RCSI читает незафиксированные данные', 'Каждая команда видит данные на своё начало, а между ними прошёл платёж', 'Транзакция с RCSI невозможна', 'Нужно было поставить NOLOCK'],
          answer: 1,
          explain: 'RCSI даёт снимок на начало команды. Один снимок на всю транзакцию даёт уровень SNAPSHOT.'
        }
      ],
      training: [
        {
          t: 'order', id: 'm24l3t1',
          q: '<p>Расставьте уровни от самого слабого к самому строгому.</p>',
          items: ['READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE'],
          explain: 'Каждый следующий запрещает ещё одно явление: сначала грязное чтение, потом неповторяемое, потом фантомы. Чем строже, тем дольше ждут остальные.'
        },
        {
          t: 'quiz', id: 'm24l3t2',
          q: '<p>Аудитор открыл транзакцию на уровне <code>REPEATABLE READ</code> и посчитал операции за октябрь: 601. Через минуту тот же запрос в той же транзакции вернул 602. Что это?</p>',
          options: ['Грязное чтение', 'Фантом: кто-то добавил строку', 'Потерянное обновление', 'Ошибка сервера'],
          answer: 1,
          explain: 'REPEATABLE READ бережёт строки, которые уже прочитаны. Новую строку он вставить не мешает. От фантомов защищают SERIALIZABLE и SNAPSHOT.'
        },
        {
          t: 'task', id: 'm24l3t3', title: 'Номер договора без повторов', write: true,
          setup: "CREATE TABLE Counters (\n    CounterName varchar(20) NOT NULL PRIMARY KEY,\n    LastNo int NOT NULL\n);\nINSERT INTO Counters (CounterName, LastNo) VALUES ('Dogovor', 1500), ('Akt', 320);",
          text: '<p>В таблице <code>Counters</code> (<code>CounterName</code>, <code>LastNo</code>) хранится последний выданный номер. Программа читает его, прибавляет единицу и записывает обратно — и два менеджера в одну секунду получают одинаковые номера.</p>' +
            '<p>Выдайте следующий номер счётчика <code>Dogovor</code> <b>одной командой</b>: увеличьте <code>LastNo</code> на 1 и этой же командой верните новый номер в столбце <code>NewNo</code>.</p>',
          solution: "UPDATE Counters\nSET LastNo = LastNo + 1\nOUTPUT inserted.LastNo AS NewNo\nWHERE CounterName = 'Dogovor';",
          probe: ['SELECT * FROM Counters;'],
          check: {
            result: true,
            names: true,
            forbid: [['SELECT[\\s\\S]*\\bLastNo\\b[\\s\\S]*UPDATE', 'Между чтением и записью успеет вклиниться другой менеджер. Обойдитесь одной командой UPDATE.']]
          },
          hint: 'OUTPUT inserted.… стоит между SET и WHERE.',
          wrong: ["DECLARE @n int; SELECT @n = LastNo + 1 FROM Counters WHERE CounterName = 'Dogovor'; UPDATE Counters SET LastNo = @n WHERE CounterName = 'Dogovor'; SELECT @n AS NewNo;", "UPDATE Counters SET LastNo = LastNo + 1 OUTPUT deleted.LastNo AS NewNo WHERE CounterName = 'Dogovor';", 'UPDATE Counters SET LastNo = LastNo + 1 OUTPUT inserted.LastNo AS NewNo;'],
          alsoOk: ["DECLARE @n int; UPDATE Counters SET @n = LastNo = LastNo + 1 WHERE CounterName = 'Dogovor'; SELECT @n AS NewNo;"]
        },
        {
          t: 'task', id: 'm24l3t4', title: 'Сверка в одной картине',
          text: "<p>Для сверки нужны два числа по таблице <code>Loans</code>, снятые <b>в один и тот же момент</b>. Два запроса внутри одной транзакции: в переменную <code>@cnt</code> — число просроченных кредитов (<code>Status = N'Просрочен'</code>), в <code>@total</code> — их общая сумма <code>Amount</code>.</p>" +
            '<p>Выберите уровень изоляции, при котором между запросами не изменится ни одна строка и не появится новая. После <code>COMMIT</code> выведите одной строкой <code>Cnt</code> и <code>Total</code>.</p>',
          solution: "DECLARE @cnt int, @total decimal(18, 2);\n\nSET TRANSACTION ISOLATION LEVEL SERIALIZABLE;\nBEGIN TRANSACTION;\n\nSELECT @cnt = COUNT(*) FROM Loans WHERE Status = N'Просрочен';\nSELECT @total = SUM(Amount) FROM Loans WHERE Status = N'Просрочен';\n\nCOMMIT;\nSET TRANSACTION ISOLATION LEVEL READ COMMITTED;\n\nSELECT @cnt AS Cnt, @total AS Total;",
          check: {
            names: true,
            require: [
              ['ISOLATION\\s+LEVEL\\s+(SERIALIZABLE|SNAPSHOT)', 'Нужен уровень, который не пускает и новые строки: SERIALIZABLE.'],
              ['BEGIN\\s+TRAN', 'Оба запроса должны быть в одной транзакции.']
            ]
          },
          hint: 'REPEATABLE READ не подойдёт: от фантомов он не защищает. SNAPSHOT подошёл бы, но в базе Bank он не разрешён — будет ошибка 3952.',
          wrong: ["DECLARE @cnt int, @total decimal(18, 2); SET TRANSACTION ISOLATION LEVEL REPEATABLE READ; BEGIN TRAN; SELECT @cnt = COUNT(*) FROM Loans WHERE Status = N'Просрочен'; SELECT @total = SUM(Amount) FROM Loans WHERE Status = N'Просрочен'; COMMIT; SELECT @cnt AS Cnt, @total AS Total;"],
          alsoOk: ["DECLARE @cnt int, @total decimal(18, 2); SET TRANSACTION ISOLATION LEVEL SERIALIZABLE; BEGIN TRAN; SELECT @total = SUM(Amount) FROM Loans WHERE Status = N'Просрочен'; SELECT @cnt = COUNT(*) FROM Loans WHERE Status = N'Просрочен'; COMMIT; SELECT @cnt AS Cnt, @total AS Total;"]
        },
        {
          t: 'quiz', id: 'm24l3t5',
          q: '<p>Днём отчёты ждут кассу, а касса — отчёты. Код программ менять некому. Что предложить администратору?</p>',
          options: ['Добавить NOLOCK во все запросы', 'Включить READ_COMMITTED_SNAPSHOT для базы', 'Поднять уровень всем до SERIALIZABLE', 'Запретить отчёты днём'],
          answer: 1,
          explain: 'RCSI меняет поведение обычного READ COMMITTED: отчёты читают прошлые версии строк и никого не ждут. Правок в программе не нужно, но проверить её на тестовой базе стоит.'
        }
      ]
    },
    {
      id: 'm24l4', title: 'Взаимоблокировки', minutes: 16,
      steps: [
        {
          t: 'text', title: 'Две машины на узком мосту',
          html: '<p>Навстречу друг другу едут две машины, мост на одну. Каждая заехала на свою половину и ждёт, пока другая уступит. Ждать можно вечно.</p>' +
            '<p>В базе то же самое. Первый перевод занял счёт 1001 и просит 1002. Второй занял 1002 и просит 1001. Это <b>взаимоблокировка</b> (deadlock). Обычное ожидание когда-нибудь кончится само, а это — никогда.</p>' +
            '<p>Поэтому сервер вмешивается. Раз в несколько секунд он ищет такие кольца, выбирает <b>жертву</b> — обычно того, чью работу дешевле отменить, — и отменяет её транзакцию целиком. Жертва получает ошибку <b>1205</b>, второй сеанс продолжает как ни в чём не бывало.</p>' +
            '<div class="key"><b>1205 — не поломка</b>Данные целы: транзакция отменена полностью. Правильный ответ программы — подождать мгновение и повторить всё сначала.</div>'
        },
        {
          t: 'widget', title: 'Кольцо ожидания', w: 'twoSessions',
          opts: { scenario: 'deadlock', title: 'Два перевода навстречу друг другу' },
          after: '<p>На пятом шаге A просто ждёт B, и это ещё не беда. На шестом B просит строку, которую держит A, — кольцо замкнулось. Один сеанс получает 1205 и теряет всю свою транзакцию, другой сразу продолжает.</p>'
        },
        {
          t: 'text', title: 'Как не попадать в кольцо',
          html: '<p>Совсем исключить взаимоблокировки в большой системе нельзя. Сделать их редкими — можно:</p>' +
            '<ul><li><b>Один порядок для всех.</b> Все переводы сначала трогают счёт с меньшим номером, все процедуры — сначала клиентов, потом счета. Встречного движения нет — нет и кольца.</li>' +
            '<li><b>Короткие транзакции.</b> Меньше держишь — меньше шансов столкнуться.</li>' +
            '<li><b>Индексы под условия.</b> Команда без индекса по пути занимает лишние строки. Часть взаимоблокировок исчезает после одного <code>CREATE INDEX</code>.</li>' +
            '<li><b><code>UPDLOCK</code>, если прочитали, чтобы изменить.</b> Двое прочитали строку и держат её, оба хотят записать — это тоже кольцо, хотя строка одна.</li>' +
            '<li><b>Версии строк.</b> С RCSI чтение не ставит блокировок строк, и кольца «читатель — писатель» пропадают.</li></ul>'
        },
        {
          t: 'widget', title: 'Те же переводы, один порядок', w: 'twoSessions',
          opts: {
            title: 'Оба начинают со счёта 1001',
            custom: {
              title: 'Один порядок',
              text: 'Те же два перевода, но оба сначала меняют счёт с меньшим номером.',
              a: ['BEGIN TRAN', 'UPDATE Accounts SET Balance = Balance - 100 WHERE AccountID = 1001', 'UPDATE Accounts SET Balance = Balance + 100 WHERE AccountID = 1002', 'COMMIT'],
              b: ['BEGIN TRAN', 'UPDATE Accounts SET Balance = Balance + 50 WHERE AccountID = 1001', 'UPDATE Accounts SET Balance = Balance - 50 WHERE AccountID = 1002', 'COMMIT'],
              order: ['a', 'a', 'b', 'b', 'a', 'a', 'b', 'b'],
              vary: '',
              levels: ['READ COMMITTED']
            }
          },
          after: '<p>B остановился на первом же шаге и ничего не держит, поэтому A спокойно закончил. Потом закончил и B. Немного подождали — и ни одной ошибки.</p>'
        },
        {
          t: 'example', title: 'Оба счёта одной командой', write: true,
          html: '<p>Перевод можно записать одним <code>UPDATE</code>: <code>CASE</code> решает, у кого убавить, а кому прибавить.</p>',
          sql: 'DECLARE @from int = 1002, @to int = 1001, @amount decimal(18, 2) = 5000;\n\nUPDATE Accounts\nSET Balance = Balance + CASE AccountID WHEN @from THEN -@amount ELSE @amount END\nWHERE AccountID IN (@from, @to);\n\nSELECT AccountID, Balance FROM Accounts WHERE AccountID IN (@from, @to);',
          after: '<p>Одна команда — одна транзакция: половина перевода остаться не может. К тому же сервер обычно идёт по ключу от меньшего номера к большему, откуда бы и куда ни шёл перевод. Порядок одинаковый — кольцу взяться неоткуда.</p>' +
            '<p>Проверку «хватает ли денег» здесь удобно поручить ограничению <code>CHECK (Balance >= 0)</code>.</p>'
        },
        {
          t: 'example', title: 'Повторить после 1205', write: true,
          html: '<p>В одном скрипте настоящую взаимоблокировку не устроить, нужен второй сеанс. Поэтому первую попытку мы нарочно ломаем своей ошибкой 51205. На рабочем сервере проверяют <code>ERROR_NUMBER() = 1205</code>.</p>',
          sql: "DECLARE @try int = 1;\n\nWHILE @try <= 3\nBEGIN\n    BEGIN TRY\n        BEGIN TRANSACTION;\n        UPDATE Accounts SET Balance = Balance - 100 WHERE AccountID = 1001;\n        IF @try = 1 THROW 51205, N'Сеанс выбран жертвой', 1;   -- только для урока\n        UPDATE Accounts SET Balance = Balance + 100 WHERE AccountID = 1002;\n        COMMIT;\n        PRINT CONCAT(N'Готово с попытки ', @try);\n        BREAK;                                                  -- выйти из цикла\n    END TRY\n    BEGIN CATCH\n        IF @@TRANCOUNT > 0 ROLLBACK;\n        IF ERROR_NUMBER() <> 51205 OR @try = 3 THROW;           -- чужая ошибка или попытки кончились\n        PRINT CONCAT(N'Попытка ', @try, N': ', ERROR_MESSAGE());\n        SET @try += 1;\n        WAITFOR DELAY '00:00:01';                               -- дать другому закончить\n    END CATCH;\nEND;",
          after: '<p>Повторяется <b>вся</b> транзакция, с первой команды: сервер отменил её целиком. Другие ошибки не повторяют — от повтора деньги на счёте не появятся. И число попыток всегда ограничено.</p>' +
            '<p>Чаще такой цикл пишут в программе, а не в T-SQL, но смысл тот же.</p>'
        },
        {
          t: 'text', title: 'Разбор взаимоблокировки',
          html: '<p>Администратору не нужно ловить момент. Начиная с SQL Server 2012 сеанс наблюдения <code>system_health</code> включён всегда и сам записывает каждую взаимоблокировку. Посмотреть последние:</p>' +
            '<pre class="sql">SELECT x.value(\'@timestamp\', \'datetime2\') AS HappenedAt, x.query(\'.\') AS Graph\nFROM (SELECT CAST(t.target_data AS xml) AS d\n      FROM sys.dm_xe_session_targets t\n      JOIN sys.dm_xe_sessions s ON s.address = t.event_session_address\n      WHERE s.name = N\'system_health\' AND t.target_name = N\'ring_buffer\') AS r\nCROSS APPLY d.nodes(\'RingBufferTarget/event[@name="xml_deadlock_report"]\') AS n(x);</pre>' +
            '<p>В отчёте ищут три вещи: кто жертва, какие две команды столкнулись и какие строки каких таблиц держал каждый. Обычно этого хватает, чтобы увидеть встречный порядок или недостающий индекс.</p>' +
            '<p>Кто станет жертвой, можно подсказать: <code>SET DEADLOCK_PRIORITY LOW;</code> в начале ночного отчёта значит «если что, отменяйте меня, а не кассу».</p>'
        },
        {
          t: 'quiz', id: 'm24l4q1',
          q: '<p>Сеанс 58 держит строку, сеанс 64 ждёт её сорок минут. Почему сервер не вмешается и не выдаст 1205?</p>',
          options: ['Нужно подождать час', 'Это обычное ожидание, кольца нет: 58 никого не ждёт', 'Сервер вмешивается, только если попросить через KILL', 'Ошибка 1205 бывает только при SERIALIZABLE'],
          answer: 1,
          explain: 'Сеанс 58 может закончить в любой момент, и очередь пойдёт дальше. Взаимоблокировка — когда каждый ждёт другого, и сама она не разрешится.'
        },
        {
          t: 'order', id: 'm24l4q2',
          q: '<p>Программа получила ошибку 1205. Что она должна сделать?</p>',
          items: ['Убедиться, что транзакция отменена (ROLLBACK, если ещё открыта)', 'Проверить, что ошибка именно 1205', 'Подождать долю секунды', 'Повторить всю транзакцию с первой команды', 'После нескольких неудач сообщить пользователю'],
          explain: 'Повторять с середины нельзя: первые команды тоже отменены. Без предела попыток программа может застрять навсегда.'
        }
      ],
      training: [
        {
          t: 'quiz', id: 'm24l4t1',
          q: '<p>Какие меры уменьшат число взаимоблокировок? Отметьте все.</p>',
          options: ['Менять таблицы во всех процедурах в одном порядке', 'Увеличить время ожидания блокировки', 'Сделать транзакции короче', 'Создать индекс под условие UPDATE', 'Поднять уровень изоляции до SERIALIZABLE'],
          answer: [0, 2, 3],
          explain: 'Ожиданием кольцо не лечится: оно не кончится само. А SERIALIZABLE держит больше блокировок и дольше, поэтому колец станет только больше.'
        },
        {
          t: 'task', id: 'm24l4t2', title: 'Обмен остатками', write: true,
          text: '<p>Остатки двух счетов перепутали при вводе: то, что записано на 1006, должно быть на 1007, и наоборот. Поменяйте <code>Balance</code> этих счетов местами <b>одной командой</b> <code>UPDATE</code>. Числа руками не переписывайте.</p>',
          solution: 'UPDATE a\nSET Balance = b.Balance\nFROM Accounts a\nJOIN Accounts b ON b.AccountID = CASE a.AccountID WHEN 1006 THEN 1007 ELSE 1006 END\nWHERE a.AccountID IN (1006, 1007);',
          probe: ['SELECT AccountID, Balance FROM Accounts;'],
          check: {
            forbid: [
              ['UPDATE[\\s\\S]*UPDATE', 'Нужна одна команда UPDATE: тогда обе строки меняются сразу и в одном порядке.'],
              ['\\d{5,}', 'Не переписывайте остатки числами: возьмите их запросом.']
            ]
          },
          hint: 'Соедините таблицу саму с собой: каждому счёту — его пару. Новые значения считаются по старым строкам.',
          wrong: ['UPDATE Accounts SET Balance = (SELECT Balance FROM Accounts WHERE AccountID = 1007) WHERE AccountID IN (1006, 1007);', 'UPDATE Accounts SET Balance = (SELECT Balance FROM Accounts WHERE AccountID = 1007) WHERE AccountID = 1006; UPDATE Accounts SET Balance = (SELECT Balance FROM Accounts WHERE AccountID = 1006) WHERE AccountID = 1007;'],
          alsoOk: ['UPDATE Accounts SET Balance = CASE AccountID WHEN 1006 THEN (SELECT Balance FROM Accounts WHERE AccountID = 1007) ELSE (SELECT Balance FROM Accounts WHERE AccountID = 1006) END WHERE AccountID IN (1006, 1007);', 'UPDATE Accounts SET Balance = (SELECT SUM(Balance) FROM Accounts WHERE AccountID IN (1006, 1007)) - Balance WHERE AccountID IN (1006, 1007);']
        },
        {
          t: 'task', id: 'm24l4t3', title: 'Повтор, который не остановился', write: true,
          text: '<p>Коллега написал повтор на случай взаимоблокировки (в учебном скрипте её изображает ошибка 51205). После запуска со счёта 1001 списано не 100 сомов, а 200: первая попытка отменилась, как и задумано, а вторая и третья сохранились обе.</p>' +
            '<p>Найдите, чего не хватает, и исправьте. Удачная попытка должна быть ровно одна.</p>',
          starter: "DECLARE @try int = 1;\n\nWHILE @try <= 3\nBEGIN\n    BEGIN TRY\n        BEGIN TRANSACTION;\n        UPDATE Accounts SET Balance = Balance - 100 WHERE AccountID = 1001;\n        IF @try = 1 THROW 51205, N'Сеанс выбран жертвой', 1;\n        COMMIT;\n    END TRY\n    BEGIN CATCH\n        IF @@TRANCOUNT > 0 ROLLBACK;\n        IF ERROR_NUMBER() <> 51205 THROW;\n    END CATCH;\n\n    SET @try += 1;\nEND;",
          solution: "DECLARE @try int = 1;\n\nWHILE @try <= 3\nBEGIN\n    BEGIN TRY\n        BEGIN TRANSACTION;\n        UPDATE Accounts SET Balance = Balance - 100 WHERE AccountID = 1001;\n        IF @try = 1 THROW 51205, N'Сеанс выбран жертвой', 1;\n        COMMIT;\n        BREAK;\n    END TRY\n    BEGIN CATCH\n        IF @@TRANCOUNT > 0 ROLLBACK;\n        IF ERROR_NUMBER() <> 51205 THROW;\n    END CATCH;\n\n    SET @try += 1;\nEND;",
          probe: ['SELECT AccountID, Balance FROM Accounts;'],
          check: { require: [['\\bWHILE\\b', 'Цикл с повторами должен остаться.']] },
          hint: 'После COMMIT повторять уже нечего. Каким словом выходят из цикла?',
          wrong: ["DECLARE @try int = 1; WHILE @try <= 3 BEGIN BEGIN TRY BEGIN TRANSACTION; UPDATE Accounts SET Balance = Balance - 100 WHERE AccountID = 1001; IF @try = 1 THROW 51205, N'Сеанс выбран жертвой', 1; COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; IF ERROR_NUMBER() <> 51205 THROW; END CATCH; SET @try += 1; END;", "DECLARE @try int = 1; WHILE @try <= 3 BEGIN BEGIN TRY BEGIN TRANSACTION; UPDATE Accounts SET Balance = Balance - 100 WHERE AccountID = 1001; IF @try = 1 THROW 51205, N'Сеанс выбран жертвой', 1; COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; IF ERROR_NUMBER() <> 51205 THROW; BREAK; END CATCH; SET @try += 1; END;"],
          alsoOk: ["DECLARE @try int = 1, @ok bit = 0; WHILE @try <= 3 AND @ok = 0 BEGIN BEGIN TRY BEGIN TRANSACTION; UPDATE Accounts SET Balance = Balance - 100 WHERE AccountID = 1001; IF @try = 1 THROW 51205, N'Сеанс выбран жертвой', 1; COMMIT; SET @ok = 1; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; IF ERROR_NUMBER() <> 51205 THROW; END CATCH; SET @try += 1; END;"]
        },
        {
          t: 'quiz', id: 'm24l4t4',
          q: '<p>Ночной отчёт столкнулся с кассой, и сервер отменил кассу. Как сделать, чтобы в следующий раз жертвой стал отчёт?</p>',
          options: ['<code>SET DEADLOCK_PRIORITY LOW;</code> в начале отчёта', '<code>SET LOCK_TIMEOUT 0;</code> в кассе', '<code>WITH (NOLOCK)</code> в кассе', '<code>SET XACT_ABORT OFF;</code> в отчёте'],
          answer: 0,
          explain: 'Сервер сначала смотрит на приоритет и отменяет того, у кого он ниже. Если приоритеты равны, жертвой станет тот, чью работу дешевле отменить.'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm24hw1', title: 'Выдача кредита', write: true,
      text: '<p>Клиенту 10 выдают потребительский кредит, деньги зачисляют на его счёт. Сделайте всё <b>одной транзакцией</b>:</p>' +
        '<ul><li>договор в <code>Loans</code>: <code>LoanID</code> — 7168, <code>ClientID</code> — 10, <code>ProductID</code> — 1, <code>EmployeeID</code> — 19, дата — 2 ноября 2026, сумма — 150 000, ставка — 21, срок — 24 месяца, статус — <b>Активен</b>, просрочка — 0;</li>' +
        '<li>к <code>Balance</code> счёта 1018 прибавьте 150 000;</li>' +
        '<li>операция в <code>Transactions</code>: <code>TransactionID</code> — 510217, счёт 1018, время — 2 ноября 2026 10:00, сумма — 150 000, тип — <b>Пополнение</b>, канал — <b>Касса</b>, статус — <b>Проведена</b>, описание — <b>Выдача кредита 7168</b>.</li></ul>',
      solution: "BEGIN TRANSACTION;\n\nINSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate, Amount, InterestRate, TermMonths, Status, DaysOverdue)\nVALUES (7168, 10, 1, 19, '20261102', 150000, 21, 24, N'Активен', 0);\n\nUPDATE Accounts\nSET Balance = Balance + 150000\nWHERE AccountID = 1018;\n\nINSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status, Description)\nVALUES (510217, 1018, '20261102 10:00', 150000, N'Пополнение', N'Касса', N'Проведена', N'Выдача кредита 7168');\n\nCOMMIT;",
      probe: ['SELECT * FROM Loans WHERE LoanID > 7166;', 'SELECT AccountID, Balance FROM Accounts;', 'SELECT * FROM Transactions WHERE TransactionID > 510216;'],
      check: { require: [['\\bBEGIN\\s+TRAN', 'Все три команды должны быть внутри одной транзакции.']] },
      hint: 'Столбцы, о которых в условии ничего нет, не называйте: там останется NULL.',
      wrong: ["BEGIN TRANSACTION; INSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate, Amount, InterestRate, TermMonths, Status, DaysOverdue) VALUES (7168, 10, 1, 19, '20261102', 150000, 21, 24, N'Активен', 0); UPDATE Accounts SET Balance = Balance + 150000 WHERE AccountID = 1018; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status, Description) VALUES (510217, 1018, '20261102 10:00', 150000, N'Пополнение', N'Касса', N'Проведена', N'Выдача кредита 7168');", "BEGIN TRANSACTION; INSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate, Amount, InterestRate, TermMonths, Status, DaysOverdue) VALUES (7168, 10, 1, 19, '20261102', 150000, 21, 24, N'Активен', 0); UPDATE Accounts SET Balance = Balance + 150000 WHERE AccountID = 1018; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status, Description) VALUES (510217, 1018, '20261102 10:00', 150000, N'Пополнение', N'Касса', N'Проведена', N'Выдача кредита 7168'); ROLLBACK;", "INSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate, Amount, InterestRate, TermMonths, Status, DaysOverdue) VALUES (7168, 10, 1, 19, '20261102', 150000, 21, 24, N'Активен', 0); UPDATE Accounts SET Balance = Balance + 150000 WHERE AccountID = 1018; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status, Description) VALUES (510217, 1018, '20261102 10:00', 150000, N'Пополнение', N'Касса', N'Проведена', N'Выдача кредита 7168'); COMMIT;", "BEGIN TRANSACTION; INSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate, Amount, InterestRate, TermMonths, Status, DaysOverdue) VALUES (7168, 10, 1, 19, '20261102', 150000, 21, 24, N'Активен', 0); UPDATE Accounts SET Balance = Balance + 150000; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status, Description) VALUES (510217, 1018, '20261102 10:00', 150000, N'Пополнение', N'Касса', N'Проведена', N'Выдача кредита 7168'); COMMIT;"],
      alsoOk: ["SET XACT_ABORT ON; BEGIN TRY BEGIN TRANSACTION; INSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate, Amount, InterestRate, TermMonths, Status, DaysOverdue) VALUES (7168, 10, 1, 19, '20261102', 150000, 21, 24, N'Активен', 0); UPDATE Accounts SET Balance = Balance + 150000 WHERE AccountID = 1018; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status, Description) VALUES (510217, 1018, '20261102 10:00', 150000, N'Пополнение', N'Касса', N'Проведена', N'Выдача кредита 7168'); COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH;"]
    },
    {
      id: 'm24hw2', title: 'Обновление базы без мусора', write: true,
      text: '<p>Администратор обновляет базу скриптом из трёх команд: создать таблицу, заполнить её, добавить внешний ключ. Третья команда падает: филиала 99 нет. В базе остаётся наполовину готовая таблица, и повторный запуск спотыкается уже на первой команде.</p>' +
        '<p>Сделайте скрипт таким, чтобы при ошибке в базе <b>не осталось ничего</b>. Команды и данные не меняйте, ошибка 547 должна быть видна.</p>',
      starter: "CREATE TABLE BranchPhones (\n    PhoneID int IDENTITY(1,1) PRIMARY KEY,\n    BranchID int NOT NULL,\n    Phone varchar(20) NOT NULL\n);\n\nINSERT INTO BranchPhones (BranchID, Phone)\nVALUES (1, '0312 10-20-30'), (4, '03222 5-55-55'), (99, '0312 77-77-77');\n\nALTER TABLE BranchPhones\nADD CONSTRAINT FK_BranchPhones_Branches\n    FOREIGN KEY (BranchID) REFERENCES Branches (BranchID);",
      solution: "SET XACT_ABORT ON;\n\nBEGIN TRANSACTION;\n\nCREATE TABLE BranchPhones (\n    PhoneID int IDENTITY(1,1) PRIMARY KEY,\n    BranchID int NOT NULL,\n    Phone varchar(20) NOT NULL\n);\n\nINSERT INTO BranchPhones (BranchID, Phone)\nVALUES (1, '0312 10-20-30'), (4, '03222 5-55-55'), (99, '0312 77-77-77');\n\nALTER TABLE BranchPhones\nADD CONSTRAINT FK_BranchPhones_Branches\n    FOREIGN KEY (BranchID) REFERENCES Branches (BranchID);\n\nCOMMIT;",
      probe: ["SELECT COUNT(*) AS Cnt FROM sys.tables WHERE name = 'BranchPhones';", 'SELECT COUNT(*) AS Cnt FROM Branches;'],
      check: { error: true },
      hint: 'Создание таблицы отменяется так же, как вставка строк.',
      wrong: ["CREATE TABLE BranchPhones ( PhoneID int IDENTITY(1,1) PRIMARY KEY, BranchID int NOT NULL, Phone varchar(20) NOT NULL ); INSERT INTO BranchPhones (BranchID, Phone) VALUES (1, '0312 10-20-30'), (4, '03222 5-55-55'), (99, '0312 77-77-77'); ALTER TABLE BranchPhones ADD CONSTRAINT FK_BranchPhones_Branches FOREIGN KEY (BranchID) REFERENCES Branches (BranchID);", "BEGIN TRY BEGIN TRANSACTION; CREATE TABLE BranchPhones ( PhoneID int IDENTITY(1,1) PRIMARY KEY, BranchID int NOT NULL, Phone varchar(20) NOT NULL ); INSERT INTO BranchPhones (BranchID, Phone) VALUES (1, '0312 10-20-30'), (4, '03222 5-55-55'), (99, '0312 77-77-77'); ALTER TABLE BranchPhones ADD CONSTRAINT FK_BranchPhones_Branches FOREIGN KEY (BranchID) REFERENCES Branches (BranchID); COMMIT; END TRY BEGIN CATCH THROW; END CATCH;"],
      alsoOk: ["BEGIN TRY BEGIN TRANSACTION; CREATE TABLE BranchPhones ( PhoneID int IDENTITY(1,1) PRIMARY KEY, BranchID int NOT NULL, Phone varchar(20) NOT NULL ); INSERT INTO BranchPhones (BranchID, Phone) VALUES (1, '0312 10-20-30'), (4, '03222 5-55-55'), (99, '0312 77-77-77'); ALTER TABLE BranchPhones ADD CONSTRAINT FK_BranchPhones_Branches FOREIGN KEY (BranchID) REFERENCES Branches (BranchID); COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH;"]
    },
    {
      id: 'm24hw3', title: 'Взять задание из очереди', write: true,
      setup: "CREATE TABLE Jobs (\n    JobID int NOT NULL PRIMARY KEY,\n    Task nvarchar(60) NOT NULL,\n    Priority int NOT NULL,        -- 1 — самое срочное\n    Status nvarchar(20) NOT NULL DEFAULT N'Ждёт',\n    TakenBy nvarchar(20) NULL\n);\nINSERT INTO Jobs (JobID, Task, Priority, Status, TakenBy) VALUES\n(1, N'Выписка клиенту 15', 2, N'Готово', N'robot1'),\n(2, N'Курсы валют', 1, N'В работе', N'robot1'),\n(3, N'Рассылка СМС', 3, N'Ждёт', NULL),\n(4, N'Блокировка карты 1002', 1, N'Ждёт', NULL),\n(5, N'Отчёт по кассам', 2, N'Ждёт', NULL),\n(6, N'Блокировка карты 1010', 1, N'Ждёт', NULL);",
      text: '<p>Несколько роботов берут задания из таблицы <code>Jobs</code> (<code>JobID</code>, <code>Task</code>, <code>Priority</code>, <code>Status</code>, <code>TakenBy</code>). Два робота не должны взять одно задание и не должны ждать друг друга.</p>' +
        '<p>Напишите, как берёт задание <b>robot2</b>, — <b>одной командой</b>. Из заданий со статусом <b>Ждёт</b> выберите самое срочное (наименьший <code>Priority</code>, при равенстве — наименьший <code>JobID</code>), поставьте ему статус <b>В работе</b> и <code>TakenBy</code> = <b>robot2</b>. Верните <code>JobID</code> и <code>Task</code>. Строки, занятые другими роботами, пропускайте подсказкой <code>READPAST</code>.</p>',
      solution: "WITH NextJob AS (\n    SELECT TOP (1) JobID, Task, Status, TakenBy\n    FROM Jobs WITH (UPDLOCK, READPAST)\n    WHERE Status = N'Ждёт'\n    ORDER BY Priority, JobID\n)\nUPDATE NextJob\nSET Status = N'В работе',\n    TakenBy = N'robot2'\nOUTPUT inserted.JobID, inserted.Task;",
      probe: ['SELECT * FROM Jobs;'],
      check: {
        result: true,
        names: true,
        require: [['\\bREADPAST\\b', 'Чтобы не ждать других роботов, занятые строки пропускают: WITH (READPAST).']],
        forbid: [['UPDATE[\\s\\S]*;[\\s\\S]*SELECT|SELECT[\\s\\S]*;[\\s\\S]*UPDATE', 'Нужна одна команда: между SELECT и UPDATE задание успеет взять другой робот.']]
      },
      hint: 'У UPDATE нет ORDER BY. Поэтому нужную строку выбирает CTE с TOP (1) и ORDER BY, а UPDATE меняет её через CTE.',
      wrong: ["UPDATE TOP (1) Jobs WITH (READPAST) SET Status = N'В работе', TakenBy = N'robot2' OUTPUT inserted.JobID, inserted.Task WHERE Status = N'Ждёт';", "WITH n AS (SELECT TOP (1) * FROM Jobs WITH (READPAST) ORDER BY Priority, JobID) UPDATE n SET Status = N'В работе', TakenBy = N'robot2' OUTPUT inserted.JobID, inserted.Task;"],
      alsoOk: ["UPDATE j SET Status = N'В работе', TakenBy = N'robot2' OUTPUT inserted.JobID, inserted.Task FROM Jobs j JOIN (SELECT TOP (1) JobID FROM Jobs WITH (UPDLOCK, READPAST) WHERE Status = N'Ждёт' ORDER BY Priority, JobID) n ON n.JobID = j.JobID;"]
    },
    {
      id: 'm24hw4', title: 'Платёж пришёл дважды', write: true,
      setup: "CREATE TABLE PayLog (\n    ExtID varchar(20) NOT NULL PRIMARY KEY,\n    AccountID int NOT NULL,\n    Amount decimal(18, 2) NOT NULL\n);\nINSERT INTO PayLog (ExtID, AccountID, Amount) VALUES ('KG-1001', 1001, 3000), ('KG-1002', 1002, 1200);\nCREATE TABLE Incoming (\n    ExtID varchar(20) NOT NULL PRIMARY KEY,\n    AccountID int NOT NULL,\n    Amount decimal(18, 2) NOT NULL\n);\nINSERT INTO Incoming (ExtID, AccountID, Amount) VALUES ('KG-1002', 1002, 1200), ('KG-1003', 1004, 500), ('KG-1004', 1004, 700), ('KG-1005', 1006, 2500);",
      text: '<p>Платёжный шлюз при плохой связи присылает платёж повторно. Свежая партия лежит в <code>Incoming</code> (<code>ExtID</code>, <code>AccountID</code>, <code>Amount</code>), а всё, что уже зачислено, — в <code>PayLog</code> с теми же столбцами.</p>' +
        '<p>Одной транзакцией зачислите <b>только новые</b> платежи, которых нет в <code>PayLog</code> по <code>ExtID</code>: добавьте их в <code>PayLog</code> и прибавьте суммы к <code>Balance</code> счетов. На один счёт может прийти несколько платежей.</p>',
      solution: 'SET XACT_ABORT ON;\nDECLARE @new TABLE (AccountID int, Amount decimal(18, 2));\n\nBEGIN TRANSACTION;\n\nINSERT INTO PayLog (ExtID, AccountID, Amount)\nOUTPUT inserted.AccountID, inserted.Amount INTO @new (AccountID, Amount)\nSELECT i.ExtID, i.AccountID, i.Amount\nFROM Incoming i\nWHERE NOT EXISTS (\n    SELECT 1 FROM PayLog p WITH (UPDLOCK, HOLDLOCK) WHERE p.ExtID = i.ExtID\n);\n\nUPDATE a\nSET Balance = a.Balance + n.Total\nFROM Accounts a\nJOIN (SELECT AccountID, SUM(Amount) AS Total FROM @new GROUP BY AccountID) n\n    ON n.AccountID = a.AccountID;\n\nCOMMIT;',
      probe: ['SELECT * FROM PayLog;', 'SELECT AccountID, Balance FROM Accounts;'],
      check: { require: [['\\bBEGIN\\s+TRAN', 'Запись в журнал и зачисление должны быть в одной транзакции.']] },
      hint: 'После вставки в PayLog новых уже не отличить от старых. Запомните их через OUTPUT … INTO или начните с UPDATE.',
      wrong: ['BEGIN TRANSACTION; INSERT INTO PayLog SELECT * FROM Incoming i WHERE NOT EXISTS (SELECT 1 FROM PayLog p WHERE p.ExtID = i.ExtID); UPDATE a SET Balance = a.Balance + i.Amount FROM Accounts a JOIN Incoming i ON i.AccountID = a.AccountID; COMMIT;', 'BEGIN TRANSACTION; UPDATE a SET Balance = a.Balance + i.Amount FROM Accounts a JOIN Incoming i ON i.AccountID = a.AccountID WHERE NOT EXISTS (SELECT 1 FROM PayLog p WHERE p.ExtID = i.ExtID); INSERT INTO PayLog SELECT * FROM Incoming i WHERE NOT EXISTS (SELECT 1 FROM PayLog p WHERE p.ExtID = i.ExtID); COMMIT;'],
      alsoOk: ['BEGIN TRANSACTION; UPDATE a SET Balance = a.Balance + n.Total FROM Accounts a JOIN (SELECT i.AccountID, SUM(i.Amount) AS Total FROM Incoming i WHERE NOT EXISTS (SELECT 1 FROM PayLog p WHERE p.ExtID = i.ExtID) GROUP BY i.AccountID) n ON n.AccountID = a.AccountID; INSERT INTO PayLog SELECT * FROM Incoming i WHERE NOT EXISTS (SELECT 1 FROM PayLog p WHERE p.ExtID = i.ExtID); COMMIT;']
    },
    {
      id: 'm24hw5', title: 'Четыре пачки платежей', write: true,
      setup: 'CREATE TABLE PayIn (\n    PayID int NOT NULL PRIMARY KEY,\n    PackNo int NOT NULL,\n    AccountID int NOT NULL,\n    Amount decimal(18, 2) NOT NULL\n);\nINSERT INTO PayIn (PayID, PackNo, AccountID, Amount) VALUES\n(1, 1, 1001, 500), (2, 1, 1002, 700), (3, 2, 1004, 300), (4, 2, 99999, 900), (5, 3, 1006, 250), (6, 3, 1007, 400), (7, 4, 1008, 600), (8, 4, 1010, -50);\nCREATE TABLE PayOk (\n    PayID int NOT NULL PRIMARY KEY,\n    AccountID int NOT NULL CONSTRAINT FK_PayOk_Accounts REFERENCES Accounts (AccountID),\n    Amount decimal(18, 2) NOT NULL CONSTRAINT CK_PayOk_Amount CHECK (Amount > 0)\n);\nCREATE TABLE PackErrors (\n    PackNo int NOT NULL PRIMARY KEY,\n    ErrorText nvarchar(4000) NOT NULL\n);',
      text: '<p>Терминалы прислали четыре пачки платежей: таблица <code>PayIn</code> (<code>PayID</code>, <code>PackNo</code>, <code>AccountID</code>, <code>Amount</code>). Цикл по пачкам уже написан: он переносит платежи в <code>PayOk</code> и пополняет счета. В двух пачках есть негодные строки, и таблица <code>PayOk</code> их не примет.</p>' +
        '<p>Допишите скрипт. Пачка должна пройти <b>целиком или никак</b>, а неудача одной не должна мешать остальным. Номер отклонённой пачки и текст ошибки (<code>ERROR_MESSAGE()</code>) запишите в <code>PackErrors</code> (<code>PackNo</code>, <code>ErrorText</code>).</p>' +
        '<p>Подойдёт и отдельная транзакция на пачку, и одна общая с точками сохранения.</p>',
      starter: 'DECLARE @pack int = 1;\n\nWHILE @pack <= 4\nBEGIN\n    BEGIN TRY\n        INSERT INTO PayOk (PayID, AccountID, Amount)\n        SELECT PayID, AccountID, Amount FROM PayIn WHERE PackNo = @pack;\n\n        UPDATE a\n        SET Balance = a.Balance + p.Amount\n        FROM Accounts a\n        JOIN PayIn p ON p.AccountID = a.AccountID\n        WHERE p.PackNo = @pack;\n    END TRY\n    BEGIN CATCH\n        PRINT ERROR_MESSAGE();\n    END CATCH;\n\n    SET @pack += 1;\nEND;',
      solution: 'DECLARE @pack int = 1;\n\nWHILE @pack <= 4\nBEGIN\n    BEGIN TRY\n        BEGIN TRANSACTION;\n\n        INSERT INTO PayOk (PayID, AccountID, Amount)\n        SELECT PayID, AccountID, Amount FROM PayIn WHERE PackNo = @pack;\n\n        UPDATE a\n        SET Balance = a.Balance + p.Amount\n        FROM Accounts a\n        JOIN PayIn p ON p.AccountID = a.AccountID\n        WHERE p.PackNo = @pack;\n\n        COMMIT;\n    END TRY\n    BEGIN CATCH\n        IF @@TRANCOUNT > 0 ROLLBACK;\n\n        INSERT INTO PackErrors (PackNo, ErrorText)\n        VALUES (@pack, ERROR_MESSAGE());\n    END CATCH;\n\n    SET @pack += 1;\nEND;',
      probe: ['SELECT * FROM PayOk;', 'SELECT AccountID, Balance FROM Accounts;', 'SELECT PackNo, CASE WHEN LEN(ErrorText) > 5 THEN 1 ELSE 0 END AS HasText FROM PackErrors;'],
      hint: 'Сначала откат, потом запись в PackErrors: сделанное до отката исчезнет вместе с транзакцией.',
      wrong: ['DECLARE @pack int = 1; WHILE @pack <= 4 BEGIN BEGIN TRY UPDATE a SET Balance = a.Balance + p.Amount FROM Accounts a JOIN PayIn p ON p.AccountID = a.AccountID WHERE p.PackNo = @pack; INSERT INTO PayOk (PayID, AccountID, Amount) SELECT PayID, AccountID, Amount FROM PayIn WHERE PackNo = @pack; END TRY BEGIN CATCH INSERT INTO PackErrors (PackNo, ErrorText) VALUES (@pack, ERROR_MESSAGE()); END CATCH; SET @pack += 1; END;', 'DECLARE @pack int = 1; WHILE @pack <= 4 BEGIN BEGIN TRY BEGIN TRANSACTION; INSERT INTO PayOk (PayID, AccountID, Amount) SELECT PayID, AccountID, Amount FROM PayIn WHERE PackNo = @pack; UPDATE a SET Balance = a.Balance + p.Amount FROM Accounts a JOIN PayIn p ON p.AccountID = a.AccountID WHERE p.PackNo = @pack; COMMIT; END TRY BEGIN CATCH INSERT INTO PackErrors (PackNo, ErrorText) VALUES (@pack, ERROR_MESSAGE()); IF @@TRANCOUNT > 0 ROLLBACK; END CATCH; SET @pack += 1; END;', 'BEGIN TRANSACTION; DECLARE @pack int = 1; WHILE @pack <= 4 BEGIN BEGIN TRY INSERT INTO PayOk (PayID, AccountID, Amount) SELECT PayID, AccountID, Amount FROM PayIn WHERE PackNo = @pack; UPDATE a SET Balance = a.Balance + p.Amount FROM Accounts a JOIN PayIn p ON p.AccountID = a.AccountID WHERE p.PackNo = @pack; END TRY BEGIN CATCH ROLLBACK; END CATCH; SET @pack += 1; END; COMMIT;'],
      alsoOk: ['BEGIN TRANSACTION; DECLARE @pack int = 1; WHILE @pack <= 4 BEGIN BEGIN TRY SAVE TRANSACTION Pack; INSERT INTO PayOk (PayID, AccountID, Amount) SELECT PayID, AccountID, Amount FROM PayIn WHERE PackNo = @pack; UPDATE a SET Balance = a.Balance + p.Amount FROM Accounts a JOIN PayIn p ON p.AccountID = a.AccountID WHERE p.PackNo = @pack; END TRY BEGIN CATCH ROLLBACK TRANSACTION Pack; INSERT INTO PackErrors (PackNo, ErrorText) VALUES (@pack, ERROR_MESSAGE()); END CATCH; SET @pack += 1; END; COMMIT;']
    },
    {
      id: 'm24hw6', title: 'Закрытие дня', write: true,
      setup: 'CREATE TABLE DayLog (\n    DayDate date NOT NULL PRIMARY KEY,\n    InterestRows int NOT NULL,\n    FeeRows int NOT NULL,\n    Note nvarchar(200) NULL\n);',
      text: '<p>Соберите ночной скрипт закрытия дня. Всё — в <b>одной транзакции</b>, с <code>XACT_ABORT</code> и <code>TRY … CATCH</code>.</p>' +
        "<ol><li>Открытым (<code>CloseDate IS NULL</code>) депозитам (<code>AccountType = N'Депозит'</code>) в сомах начислите 1%: <code>Balance * 1.01</code>.</li>" +
        '<li>Поставьте точку сохранения.</li>' +
        "<li>С открытых <b>текущих</b> счетов (<code>N'Текущий'</code>) в сомах спишите по 300.</li>" +
        '<li>Если на каком-нибудь счёте получился минус, отмените только шаг 3.</li>' +
        '<li>Добавьте строку в <code>DayLog</code>: <code>DayDate</code> — 2 ноября 2026, <code>InterestRows</code> — сколько счетов получили проценты, <code>FeeRows</code> — сколько заплатили комиссию (0, если её отменили), <code>Note</code> — <b>Комиссия отменена</b> или <code>NULL</code>.</li></ol>',
      solution: "SET XACT_ABORT ON;\nDECLARE @interest int, @fee int, @note nvarchar(200);\n\nBEGIN TRY\n    BEGIN TRANSACTION;\n\n    UPDATE Accounts\n    SET Balance = Balance * 1.01\n    WHERE AccountType = N'Депозит' AND Currency = 'KGS' AND CloseDate IS NULL;\n    SET @interest = @@ROWCOUNT;\n\n    SAVE TRANSACTION BeforeFee;\n\n    UPDATE Accounts\n    SET Balance = Balance - 300\n    WHERE AccountType = N'Текущий' AND Currency = 'KGS' AND CloseDate IS NULL;\n    SET @fee = @@ROWCOUNT;\n\n    IF EXISTS (SELECT 1 FROM Accounts WHERE Balance < 0)\n    BEGIN\n        ROLLBACK TRANSACTION BeforeFee;\n        SET @fee = 0;\n        SET @note = N'Комиссия отменена';\n    END;\n\n    INSERT INTO DayLog (DayDate, InterestRows, FeeRows, Note)\n    VALUES ('20261102', @interest, @fee, @note);\n\n    COMMIT;\nEND TRY\nBEGIN CATCH\n    IF @@TRANCOUNT > 0 ROLLBACK;\n    THROW;\nEND CATCH;",
      probe: ['SELECT * FROM DayLog;', 'SELECT AccountID, Balance FROM Accounts;'],
      check: {
        require: [
          ['XACT_ABORT\\s+ON', 'Включите SET XACT_ABORT ON.'],
          ['\\bCATCH\\b', 'Добавьте TRY … CATCH с откатом.'],
          ['\\bSAVE\\s+TRAN', 'Нужна точка сохранения.']
        ]
      },
      hint: 'Число строк из @@ROWCOUNT кладите в переменную сразу после UPDATE. Переменные от отката не меняются, поэтому @fee после отмены обнулите сами.',
      wrong: ["SET XACT_ABORT ON; DECLARE @interest int, @fee int, @note nvarchar(200); BEGIN TRY BEGIN TRANSACTION; UPDATE Accounts SET Balance = Balance * 1.01 WHERE AccountType = N'Депозит' AND Currency = 'KGS' AND CloseDate IS NULL; SET @interest = @@ROWCOUNT; SAVE TRANSACTION BeforeFee; UPDATE Accounts SET Balance = Balance - 300 WHERE AccountType = N'Текущий' AND Currency = 'KGS' AND CloseDate IS NULL; SET @fee = @@ROWCOUNT; IF EXISTS (SELECT 1 FROM Accounts WHERE Balance < 0) BEGIN ROLLBACK TRANSACTION BeforeFee; SET @note = N'Комиссия отменена'; END; INSERT INTO DayLog (DayDate, InterestRows, FeeRows, Note) VALUES ('20261102', @interest, @fee, @note); COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH;", "SET XACT_ABORT ON; DECLARE @interest int, @fee int, @note nvarchar(200); BEGIN TRY BEGIN TRANSACTION; UPDATE Accounts SET Balance = Balance * 1.01 WHERE AccountType = N'Депозит' AND Currency = 'KGS' AND CloseDate IS NULL; SET @interest = @@ROWCOUNT; SAVE TRANSACTION BeforeFee; UPDATE Accounts SET Balance = Balance - 300 WHERE AccountType = N'Текущий' AND Currency = 'KGS' AND CloseDate IS NULL; SET @fee = @@ROWCOUNT; IF EXISTS (SELECT 1 FROM Accounts WHERE Balance < 0) BEGIN PRINT N'минус'; SET @fee = 0; SET @note = N'Комиссия отменена'; END; INSERT INTO DayLog (DayDate, InterestRows, FeeRows, Note) VALUES ('20261102', @interest, @fee, @note); COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH;", "SET XACT_ABORT ON; DECLARE @interest int, @fee int, @note nvarchar(200); BEGIN TRY BEGIN TRANSACTION; UPDATE Accounts SET Balance = Balance * 1.01 WHERE AccountType = N'Депозит' AND CloseDate IS NULL; SET @interest = @@ROWCOUNT; SAVE TRANSACTION BeforeFee; UPDATE Accounts SET Balance = Balance - 300 WHERE AccountType = N'Текущий' AND Currency = 'KGS' AND CloseDate IS NULL; SET @fee = @@ROWCOUNT; IF EXISTS (SELECT 1 FROM Accounts WHERE Balance < 0) BEGIN ROLLBACK TRANSACTION BeforeFee; SET @fee = 0; SET @note = N'Комиссия отменена'; END; INSERT INTO DayLog (DayDate, InterestRows, FeeRows, Note) VALUES ('20261102', @interest, @fee, @note); COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH;"],
      alsoOk: ["SET XACT_ABORT ON; DECLARE @interest int, @fee int, @note nvarchar(200); BEGIN TRY BEGIN TRANSACTION; UPDATE Accounts SET Balance = Balance * 1.01 WHERE AccountType = N'Депозит' AND Currency = 'KGS' AND CloseDate IS NULL; SET @interest = @@ROWCOUNT; SAVE TRAN p; UPDATE Accounts SET Balance -= 300 WHERE AccountType = N'Текущий' AND Currency = 'KGS' AND CloseDate IS NULL; SET @fee = @@ROWCOUNT; IF (SELECT MIN(Balance) FROM Accounts) < 0 BEGIN ROLLBACK TRAN p; SET @fee = 0; SET @note = N'Комиссия отменена'; END; INSERT INTO DayLog (DayDate, InterestRows, FeeRows, Note) VALUES ('20261102', @interest, @fee, @note); COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH;"]
    }
  ]
});
