/* Модуль 24: игры, тренажёр и экзамен. Формат — docs/КОНТЕНТ.md и начало content/games.js */
COURSE.addBank('m24', {
  games: {
    tables: {
      m24sess: {cols: ['Session', 'Login', 'BlockedBy', 'WaitSec'], rows: [[52, 'report', 0, 0], [58, 'buh', 0, 0], [61, 'kassa1', 58, 840], [64, 'kassa2', 58, 790], [66, 'mobile', 0, 0], [71, 'kassa3', 64, 25]]}
    },
    cards: [
      ['Транзакция', 'Несколько команд, которые сохраняются вместе или не сохраняются совсем', 'Обмен рукопожатием: одной рукой не получится'],
      ['COMMIT', 'Сохраняет всё, что сделано в транзакции', 'Подпись под договором'],
      ['SAVE TRANSACTION', 'Закладка внутри транзакции: можно отменить только то, что после неё', 'Сохранение в игре перед трудным местом'],
      ['SET XACT_ABORT ON', 'Любая ошибка отменяет всю транзакцию', 'Одна лампочка перегорела — гаснет вся гирлянда'],
      ['Блокировка S', 'Общая: я читаю. Читать могут многие сразу', 'Десять человек смотрят на одно расписание'],
      ['Блокировка X', 'Монопольная: я меняю, остальные ждут', 'Закрытая изнутри примерочная'],
      ['Грязное чтение', 'Увидели чужое изменение, которое ещё могут отменить', 'Прочитать черновик приказа и начать выполнять'],
      ['SNAPSHOT', 'Вся транзакция видит данные такими, какими они были в её начале', 'Фотография склада: пока вы её изучаете, товар на складе движется'],
      ['Взаимоблокировка', 'Каждый держит то, что нужно другому, и ждёт', 'Двое в дверях: «только после вас»']
    ],
    words: [['COMMIT', 'Сохранить изменения транзакции'], ['ROLLBACK', 'Отменить изменения транзакции'], ['SAVE', '… TRANSACTION — поставить закладку'], ['LOCK', 'Блокировка по-английски'], ['DEADLOCK', 'Ошибка 1205 по-английски, одним словом'], ['NOLOCK', 'Подсказка: читать, не глядя на чужие изменения'], ['SNAPSHOT', 'Уровень изоляции: вся транзакция видит данные на момент своего начала'], ['PHANTOM', 'Новая строка при повторном чтении, по-английски'], ['ACID', 'Четыре свойства транзакции'], ['KILL', 'Команда, которой администратор обрывает чужой сеанс']],
    tasks: [
      [ 'q', 'Транзакция из трёх команд, ошибка во второй, `XACT_ABORT` выключен, `CATCH` нет. Что сохранит `COMMIT`?', ['Первую и третью команды', 'Ничего', 'Только первую команду', 'Все три'], 'По умолчанию отменяется только команда с ошибкой, а скрипт идёт дальше.' ],
      [ 'q', 'Сеанс A читает счёт на обычном уровне, B тоже хочет его прочитать. Что будет?', ['Оба читают одновременно', 'B ждёт A', 'A ждёт B', 'Взаимоблокировка'], 'Общие блокировки S уживаются друг с другом.' ],
      ['tf', 'Обычное ожидание блокировки само заканчивается через минуту с ошибкой', false, 'По умолчанию ждут сколько угодно. Предел задаёт SET LOCK_TIMEOUT.'],
      ['tf', '`ROLLBACK` вернёт таблицу, которую удалили командой `DROP TABLE` внутри этой же транзакции', true, 'Создание и удаление объектов — тоже часть транзакции.'],
      ['tf', 'После `ROLLBACK` счётчик `IDENTITY` возвращается назад', false, 'Номера не возвращаются, поэтому в нумерации бывают пропуски.'],
      [ 'res', 'CREATE TABLE T (n int PRIMARY KEY);\nBEGIN TRAN;\nINSERT INTO T VALUES (1), (2);\nSAVE TRAN p;\nINSERT INTO T VALUES (3);\nROLLBACK TRAN p;\nCOMMIT;\nSELECT COUNT(*) FROM T;', ['3', '0', '1'], 'Откатились к закладке: строка 3 отменена, 1 и 2 сохранены.' ],
      [ 'res', 'BEGIN TRAN;\nBEGIN TRAN;\nCOMMIT;\nSELECT @@TRANCOUNT;', ['0', '2', 'NULL'], 'Было 2, COMMIT уменьшил счётчик на единицу. Внешняя транзакция ещё открыта.' ],
      [ 'res', 'DECLARE @t TABLE (n int);\nBEGIN TRAN;\nINSERT INTO @t VALUES (1), (2);\nROLLBACK;\nSELECT COUNT(*) FROM @t;', ['0', '1', 'NULL'], 'Табличная переменная от отката не меняется.' ],
      [ 'build', 'Отмените только то, что было после закладки p, и сохраните остальное', 'BEGIN TRANSACTION; | SAVE TRANSACTION p; | DELETE FROM ImportRaw; | ROLLBACK TRANSACTION p; | COMMIT;', ['ROLLBACK;', 'KILL p;'], 'ROLLBACK с именем возвращает к закладке и не закрывает транзакцию.' ],
      [ 'gap', 'Снимите 100 сомов так, чтобы второй кассир не испортил остаток', 'UPDATE Accounts {SET} Balance = {Balance} - 100 {WHERE} AccountID = 1001 AND Balance >= 100', ['@old', 'VALUES', 'LOCK'], 'Команда сама читает, проверяет и меняет. Прочитанное заранее значение @old к этому времени может устареть.' ],
      [ 'bug', 'Ошибку нужно записать в журнал, но журнал всегда пуст. Какая строка виновата?', ['BEGIN CATCH', '    INSERT INTO ErrorLog (ErrText) VALUES (ERROR_MESSAGE());', '    ROLLBACK;', '    THROW;', 'END CATCH;'], 1, 'Запись в журнал сделана до отката и отменяется вместе с транзакцией. Сначала ROLLBACK, потом INSERT.' ],
      [ 'bug', 'Скрипт перевёл деньги, но касса уже час ждёт. Какая строка виновата?', ['SET XACT_ABORT ON;', 'BEGIN TRANSACTION;', 'UPDATE Accounts SET Balance = Balance - 50 WHERE AccountID = 1001;', 'UPDATE Accounts SET Balance = Balance + 50 WHERE AccountID = 1002;', 'SELECT @@TRANCOUNT;   -- всё готово'], 4, 'Здесь должен стоять COMMIT. Пока его нет, строки заняты.' ],
      ['rows', 'Какие сеансы ждут других больше минуты?', 'm24sess', 'BlockedBy <> 0 AND WaitSec > 60', 'Ноль в BlockedBy значит «никого не жду».'],
      [ 'sort', 'Что вернёт `ROLLBACK`, а что нет?', [ [ 'Вернёт', ['удалённые строки', 'таблицу после TRUNCATE', 'изменённый оклад'] ], [ 'Не вернёт', ['номер IDENTITY', 'строки в @таблице', 'отправленное письмо'] ] ], 'Откатывается то, что записано в базу. Переменные, номера и внешний мир — нет.' ],
      [ 'pairs', 'Соедините явление и его описание', [ ['Грязное чтение', 'увидели то, что потом отменили'], ['Неповторяемое чтение', 'строка изменилась между двумя чтениями'], ['Фантом', 'во второй раз появилась новая строка'], ['Потерянное обновление', 'второй записал поверх первого'] ], 'От первого защищает READ COMMITTED, от второго — REPEATABLE READ, от фантомов — SERIALIZABLE или SNAPSHOT.' ],
      [ 'order', 'Два перевода навстречу друг другу. Как возникает взаимоблокировка?', ['A занял счёт 1001', 'B занял счёт 1002', 'A просит счёт 1002 и ждёт', 'B просит счёт 1001 — кольцо замкнулось', 'Сервер отменяет одну из транзакций'], 'Если оба начнут со счёта 1001, второй просто подождёт.' ]
    ]
  },
  trainer: [
    {
      id: 't24-1', level: 1, title: 'Поменять филиалами', tags: ['транзакция', 'UPDATE'], write: true,
      text: '<p>Операционисты меняются местами: сотрудник 27 переходит из филиала 1 в филиал 2, а сотрудник 28 — из филиала 2 в филиал 1. Измените <code>BranchID</code> в <code>Employees</code> двумя командами внутри <b>одной транзакции</b>: ни на миг не должно сохраниться, что оба в одном филиале.</p>',
      solution: 'BEGIN TRANSACTION;\n\nUPDATE Employees SET BranchID = 2 WHERE EmployeeID = 27;\nUPDATE Employees SET BranchID = 1 WHERE EmployeeID = 28;\n\nCOMMIT;',
      probe: ['SELECT EmployeeID, BranchID FROM Employees;'],
      check: { require: [['\\bBEGIN\\s+TRAN', 'Нужна транзакция: BEGIN TRANSACTION … COMMIT.']] },
      hint: 'BEGIN TRANSACTION, два UPDATE, COMMIT.',
      wrong: ['BEGIN TRANSACTION; UPDATE Employees SET BranchID = 2 WHERE EmployeeID = 27; UPDATE Employees SET BranchID = 1 WHERE EmployeeID = 28;', 'BEGIN TRANSACTION; UPDATE Employees SET BranchID = 2 WHERE BranchID = 1; UPDATE Employees SET BranchID = 1 WHERE BranchID = 2; COMMIT;'],
      alsoOk: ['BEGIN TRAN; UPDATE Employees SET BranchID = 3 - BranchID WHERE EmployeeID IN (27, 28); COMMIT;']
    },
    {
      id: 't24-2', level: 2, title: 'Лишний BEGIN', tags: ['транзакция', '@@TRANCOUNT'], write: true,
      text: '<p>После этого скрипта ставки в базе прежние, а сеанс держит таблицу. В конце <code>SELECT @@TRANCOUNT</code> возвращает 1. Исправьте скрипт: <b>обе</b> правки ставок должны сохраниться, открытых транзакций не должно остаться.</p>',
      starter: 'BEGIN TRANSACTION;\n\nUPDATE LoanProducts SET MaxRate = MaxRate - 1 WHERE ProductID = 1;\n\nBEGIN TRANSACTION;\n\nUPDATE LoanProducts SET MaxRate = MaxRate - 2 WHERE ProductID = 4;\n\nCOMMIT;\n\nSELECT @@TRANCOUNT AS OpenTran;',
      solution: 'BEGIN TRANSACTION;\n\nUPDATE LoanProducts SET MaxRate = MaxRate - 1 WHERE ProductID = 1;\n\nUPDATE LoanProducts SET MaxRate = MaxRate - 2 WHERE ProductID = 4;\n\nCOMMIT;\n\nSELECT @@TRANCOUNT AS OpenTran;',
      probe: ['SELECT ProductID, MaxRate FROM LoanProducts;'],
      check: { result: true },
      hint: 'На каждый BEGIN TRANSACTION нужен свой COMMIT. Или уберите лишний BEGIN.',
      wrong: ['BEGIN TRANSACTION; UPDATE LoanProducts SET MaxRate = MaxRate - 1 WHERE ProductID = 1; BEGIN TRANSACTION; UPDATE LoanProducts SET MaxRate = MaxRate - 2 WHERE ProductID = 4; COMMIT; SELECT @@TRANCOUNT AS OpenTran;', 'BEGIN TRANSACTION; UPDATE LoanProducts SET MaxRate = MaxRate - 1 WHERE ProductID = 1; BEGIN TRANSACTION; UPDATE LoanProducts SET MaxRate = MaxRate - 2 WHERE ProductID = 4; ROLLBACK; SELECT @@TRANCOUNT AS OpenTran;'],
      alsoOk: ['BEGIN TRANSACTION; UPDATE LoanProducts SET MaxRate = MaxRate - 1 WHERE ProductID = 1; BEGIN TRANSACTION; UPDATE LoanProducts SET MaxRate = MaxRate - 2 WHERE ProductID = 4; COMMIT; COMMIT; SELECT @@TRANCOUNT AS OpenTran;']
    },
    {
      id: 't24-3', level: 2, title: 'Евро под вопросом', tags: ['SAVE TRANSACTION'], write: true,
      text: '<p>Скрипт загружает курсы на 2 ноября. Курс евро пришёл с ошибкой: 9.78 вместо 97.80. Доллар нужно сохранить, а евро — отменить.</p>' +
        '<p>Поставьте перед вставкой евро точку сохранения и вернитесь к ней, если новый курс меньше <b>половины</b> последнего известного (на 30 октября евро стоил 97.7597). Сам <code>INSERT</code> с евро оставьте, удалять строку через <code>DELETE</code> нельзя.</p>',
      starter: "BEGIN TRANSACTION;\n\nINSERT INTO CurrencyRates (RateDate, Currency, Rate)\nVALUES ('20261102', 'USD', 87.05);\n\nINSERT INTO CurrencyRates (RateDate, Currency, Rate)\nVALUES ('20261102', 'EUR', 9.78);\n\nCOMMIT;",
      solution: "BEGIN TRANSACTION;\n\nINSERT INTO CurrencyRates (RateDate, Currency, Rate)\nVALUES ('20261102', 'USD', 87.05);\n\nSAVE TRANSACTION BeforeEur;\n\nINSERT INTO CurrencyRates (RateDate, Currency, Rate)\nVALUES ('20261102', 'EUR', 9.78);\n\nIF (SELECT Rate FROM CurrencyRates WHERE RateDate = '20261102' AND Currency = 'EUR') < 97.7597 / 2\n    ROLLBACK TRANSACTION BeforeEur;\n\nCOMMIT;",
      probe: ["SELECT * FROM CurrencyRates WHERE RateDate >= '20261030';"],
      check: {
        require: [
          ['\\bSAVE\\s+TRAN', 'Нужна точка сохранения: SAVE TRANSACTION имя.'],
          ["'EUR'|INSERT[\\s\\S]*INSERT", 'Вставку евро оставьте в скрипте.']
        ],
        forbid: [['\\bDELETE\\b', 'Обойдитесь без DELETE: верните транзакцию к точке сохранения.']]
      },
      hint: 'ROLLBACK TRANSACTION с именем точки. COMMIT в конце остаётся.',
      wrong: ["BEGIN TRANSACTION; INSERT INTO CurrencyRates VALUES ('20261102', 'USD', 87.05); SAVE TRANSACTION p; INSERT INTO CurrencyRates VALUES ('20261102', 'EUR', 9.78); COMMIT;", "BEGIN TRANSACTION; SAVE TRANSACTION p; INSERT INTO CurrencyRates VALUES ('20261102', 'USD', 87.05); INSERT INTO CurrencyRates VALUES ('20261102', 'EUR', 9.78); ROLLBACK TRANSACTION p; COMMIT;"],
      alsoOk: ["BEGIN TRAN; INSERT INTO CurrencyRates VALUES ('20261102', 'USD', 87.05); SAVE TRAN p; INSERT INTO CurrencyRates VALUES ('20261102', 'EUR', 9.78); IF EXISTS (SELECT 1 FROM CurrencyRates WHERE RateDate = '20261102' AND Currency = 'EUR' AND Rate < 48.88) ROLLBACK TRAN p; COMMIT;"]
    },
    {
      id: 't24-4', level: 3, title: 'Последнее место', tags: ['UPDATE', '@@ROWCOUNT'], write: true,
      setup: "CREATE TABLE Visits (\n    VisitID int NOT NULL PRIMARY KEY,\n    Topic nvarchar(50) NOT NULL,\n    FreeSeats int NOT NULL\n);\nINSERT INTO Visits (VisitID, Topic, FreeSeats) VALUES (1, N'Ипотека', 4), (2, N'Вклады', 0), (3, N'Кредит для бизнеса', 1);\nCREATE TABLE Bookings (\n    VisitID int NOT NULL,\n    ClientID int NOT NULL\n);",
      text: '<p>На консультацию 3 осталось одно место: <code>Visits</code> (<code>VisitID</code>, <code>Topic</code>, <code>FreeSeats</code>). Записаться хотят сразу двое: сначала клиент <b>15</b>, за ним клиент <b>27</b>.</p>' +
        '<p>Напишите для каждого одинаковый кусок скрипта, который работает верно, даже если они нажали кнопку одновременно: одной командой займите место, <b>только если оно есть</b>, и добавьте строку в <code>Bookings</code> (<code>VisitID</code>, <code>ClientID</code>), только если место досталось. Отдельного <code>SELECT</code> для проверки быть не должно.</p>',
      solution: 'UPDATE Visits SET FreeSeats = FreeSeats - 1\nWHERE VisitID = 3 AND FreeSeats > 0;\nIF @@ROWCOUNT = 1\n    INSERT INTO Bookings (VisitID, ClientID) VALUES (3, 15);\n\nUPDATE Visits SET FreeSeats = FreeSeats - 1\nWHERE VisitID = 3 AND FreeSeats > 0;\nIF @@ROWCOUNT = 1\n    INSERT INTO Bookings (VisitID, ClientID) VALUES (3, 27);',
      probe: ['SELECT * FROM Visits;', 'SELECT * FROM Bookings;'],
      check: {
        forbid: [['\\bSELECT\\b[^;]*FreeSeats[\\s\\S]*UPDATE', 'Между проверкой через SELECT и UPDATE место успеют занять. Проверьте его в WHERE самой команды UPDATE.']]
      },
      hint: 'UPDATE … WHERE VisitID = 3 AND FreeSeats > 0, а потом посмотрите @@ROWCOUNT.',
      wrong: ['UPDATE Visits SET FreeSeats = FreeSeats - 1 WHERE VisitID = 3; INSERT INTO Bookings VALUES (3, 15); UPDATE Visits SET FreeSeats = FreeSeats - 1 WHERE VisitID = 3; INSERT INTO Bookings VALUES (3, 27);', 'UPDATE Visits SET FreeSeats = FreeSeats - 1 WHERE VisitID = 3 AND FreeSeats > 0; INSERT INTO Bookings VALUES (3, 15); UPDATE Visits SET FreeSeats = FreeSeats - 1 WHERE VisitID = 3 AND FreeSeats > 0; INSERT INTO Bookings VALUES (3, 27);'],
      alsoOk: ['DECLARE @n int; BEGIN TRAN; UPDATE Visits SET FreeSeats -= 1 WHERE VisitID = 3 AND FreeSeats >= 1; SET @n = @@ROWCOUNT; IF @n > 0 INSERT INTO Bookings VALUES (3, 15); COMMIT; BEGIN TRAN; UPDATE Visits SET FreeSeats -= 1 WHERE VisitID = 3 AND FreeSeats >= 1; SET @n = @@ROWCOUNT; IF @n > 0 INSERT INTO Bookings VALUES (3, 27); COMMIT;']
    },
    {
      id: 't24-5', level: 3, title: 'Журнал, который всегда пуст', tags: ['TRY…CATCH', 'ROLLBACK'], write: true,
      setup: 'CREATE TABLE ErrorLog (\n    ErrorID int IDENTITY(1,1) PRIMARY KEY,\n    ErrNum int NOT NULL,\n    ErrText nvarchar(4000) NOT NULL\n);',
      text: '<p>Скрипт добавляет филиал и сотрудника. Сотрудник с номером 5 уже есть, поэтому всё отменяется — это верно. Но журнал <code>ErrorLog</code> остаётся пустым, хотя запись в него в скрипте есть.</p>' +
        '<p>Исправьте: филиал не должен сохраниться, а в <code>ErrorLog</code> должна появиться <b>одна</b> строка с номером и текстом ошибки. Наружу ошибку передавать не нужно.</p>',
      starter: "BEGIN TRY\n    BEGIN TRANSACTION;\n\n    INSERT INTO Branches (BranchID, BranchName, City, Address, OpenDate)\n    VALUES (9, N'Кантский филиал', N'Кант', N'ул. Мира, 1', '20261102');\n\n    INSERT INTO Employees (EmployeeID, FullName, Position, BranchID, ManagerID, HireDate, Salary)\n    VALUES (5, N'Маматов Айбек Нурланович', N'Директор филиала', 9, 2, '20261102', 150000);\n\n    COMMIT;\nEND TRY\nBEGIN CATCH\n    INSERT INTO ErrorLog (ErrNum, ErrText)\n    VALUES (ERROR_NUMBER(), ERROR_MESSAGE());\n\n    ROLLBACK;\nEND CATCH;",
      solution: "BEGIN TRY\n    BEGIN TRANSACTION;\n\n    INSERT INTO Branches (BranchID, BranchName, City, Address, OpenDate)\n    VALUES (9, N'Кантский филиал', N'Кант', N'ул. Мира, 1', '20261102');\n\n    INSERT INTO Employees (EmployeeID, FullName, Position, BranchID, ManagerID, HireDate, Salary)\n    VALUES (5, N'Маматов Айбек Нурланович', N'Директор филиала', 9, 2, '20261102', 150000);\n\n    COMMIT;\nEND TRY\nBEGIN CATCH\n    IF @@TRANCOUNT > 0 ROLLBACK;\n\n    INSERT INTO ErrorLog (ErrNum, ErrText)\n    VALUES (ERROR_NUMBER(), ERROR_MESSAGE());\nEND CATCH;",
      probe: ['SELECT ErrNum, CASE WHEN LEN(ErrText) > 5 THEN 1 ELSE 0 END AS HasText FROM ErrorLog;', 'SELECT BranchID FROM Branches;', 'SELECT COUNT(*) AS Cnt FROM Employees;'],
      hint: 'Команды в CATCH стоят не в том порядке.',
      wrong: ["BEGIN TRY BEGIN TRANSACTION; INSERT INTO Branches VALUES (9, N'Кантский филиал', N'Кант', N'ул. Мира, 1', '20261102'); INSERT INTO Employees VALUES (5, N'Маматов', N'Директор филиала', 9, 2, '20261102', 150000); COMMIT; END TRY BEGIN CATCH INSERT INTO ErrorLog (ErrNum, ErrText) VALUES (ERROR_NUMBER(), ERROR_MESSAGE()); ROLLBACK; END CATCH;", "BEGIN TRY BEGIN TRANSACTION; INSERT INTO Branches VALUES (9, N'Кантский филиал', N'Кант', N'ул. Мира, 1', '20261102'); INSERT INTO Employees VALUES (5, N'Маматов', N'Директор филиала', 9, 2, '20261102', 150000); COMMIT; END TRY BEGIN CATCH INSERT INTO ErrorLog (ErrNum, ErrText) VALUES (ERROR_NUMBER(), ERROR_MESSAGE()); COMMIT; END CATCH;"],
      alsoOk: ["DECLARE @n int, @m nvarchar(4000); BEGIN TRY BEGIN TRANSACTION; INSERT INTO Branches VALUES (9, N'Кантский филиал', N'Кант', N'ул. Мира, 1', '20261102'); INSERT INTO Employees VALUES (5, N'Маматов', N'Директор филиала', 9, 2, '20261102', 150000); COMMIT; END TRY BEGIN CATCH SELECT @n = ERROR_NUMBER(), @m = ERROR_MESSAGE(); ROLLBACK; INSERT INTO ErrorLog (ErrNum, ErrText) VALUES (@n, @m); END CATCH;"]
    },
    {
      id: 't24-6', level: 4, title: 'Пачка переводов', tags: ['транзакция', 'UPDATE', 'GROUP BY'], write: true,
      setup: 'CREATE TABLE Transfers (\n    TransferID int NOT NULL PRIMARY KEY,\n    FromID int NOT NULL,\n    ToID int NOT NULL,\n    Amount decimal(18, 2) NOT NULL,\n    Done bit NOT NULL DEFAULT 0\n);\nINSERT INTO Transfers (TransferID, FromID, ToID, Amount, Done) VALUES (1, 1001, 1002, 10000, 1), (2, 1001, 1004, 25000, 0), (3, 1006, 1001, 8000, 0), (4, 1001, 1002, 3000, 0), (5, 1004, 1006, 1500, 0);',
      text: '<p>В <code>Transfers</code> (<code>TransferID</code>, <code>FromID</code>, <code>ToID</code>, <code>Amount</code>, <code>Done</code>) накопились переводы. Выполните все, у которых <code>Done = 0</code>, в одной транзакции: измените <code>Balance</code> всех участвующих счетов <b>одной командой</b> <code>UPDATE Accounts</code> и поставьте переводам <code>Done = 1</code>.</p>' +
        '<p>Один счёт встречается в нескольких переводах, и как отправитель, и как получатель.</p>',
      solution: 'BEGIN TRANSACTION;\n\nWITH Sums AS (\n    SELECT AccountID, SUM(Amount) AS Diff\n    FROM (\n        SELECT ToID AS AccountID, Amount FROM Transfers WHERE Done = 0\n        UNION ALL\n        SELECT FromID, -Amount FROM Transfers WHERE Done = 0\n    ) x\n    GROUP BY AccountID\n)\nUPDATE a\nSET Balance = a.Balance + s.Diff\nFROM Accounts a\nJOIN Sums s ON s.AccountID = a.AccountID;\n\nUPDATE Transfers SET Done = 1 WHERE Done = 0;\n\nCOMMIT;',
      probe: ['SELECT AccountID, Balance FROM Accounts;', 'SELECT * FROM Transfers;'],
      check: { require: [['\\bBEGIN\\s+TRAN', 'Нужна одна транзакция на оба изменения.']] },
      hint: 'Сложите в один список получателей с плюсом и отправителей с минусом, сгруппируйте по счёту — получится, на сколько меняется каждый остаток.',
      wrong: ['BEGIN TRANSACTION; UPDATE a SET Balance = a.Balance + t.Amount FROM Accounts a JOIN Transfers t ON t.ToID = a.AccountID WHERE t.Done = 0; UPDATE a SET Balance = a.Balance - t.Amount FROM Accounts a JOIN Transfers t ON t.FromID = a.AccountID WHERE t.Done = 0; UPDATE Transfers SET Done = 1 WHERE Done = 0; COMMIT;', 'BEGIN TRANSACTION; WITH Sums AS ( SELECT AccountID, SUM(Amount) AS Diff FROM ( SELECT ToID AS AccountID, Amount FROM Transfers UNION ALL SELECT FromID, -Amount FROM Transfers ) x GROUP BY AccountID ) UPDATE a SET Balance = a.Balance + s.Diff FROM Accounts a JOIN Sums s ON s.AccountID = a.AccountID; UPDATE Transfers SET Done = 1 WHERE Done = 0; COMMIT;'],
      alsoOk: ['BEGIN TRANSACTION; UPDATE a SET Balance = a.Balance + ISNULL((SELECT SUM(Amount) FROM Transfers t WHERE t.ToID = a.AccountID AND t.Done = 0), 0) - ISNULL((SELECT SUM(Amount) FROM Transfers t WHERE t.FromID = a.AccountID AND t.Done = 0), 0) FROM Accounts a; UPDATE Transfers SET Done = 1; COMMIT;']
    },
    {
      id: 't24-7', level: 5, title: 'Сколько человек ждут', tags: ['блокировки', 'рекурсивный CTE'], write: true,
      setup: "CREATE TABLE Sessions (\n    SessionID int NOT NULL PRIMARY KEY,\n    BlockedBy int NOT NULL,   -- 0: никого не ждёт\n    LoginName nvarchar(50) NOT NULL,\n    WaitSec int NOT NULL\n);\nINSERT INTO Sessions (SessionID, BlockedBy, LoginName, WaitSec) VALUES\n(52, 0, N'report', 0), (58, 0, N'buhgalter', 0), (61, 58, N'kassa_1', 840), (64, 58, N'kassa_2', 790),\n(66, 0, N'mobile', 0), (71, 64, N'kassa_3', 600), (73, 66, N'bankomat', 15), (75, 71, N'mobile', 420);\nCREATE TABLE ChainReport (HeadID int NOT NULL PRIMARY KEY, Waiting int NOT NULL, MaxWaitSec int NOT NULL);",
      text: '<p>Снимок сеансов: <code>Sessions</code> (<code>SessionID</code>, <code>BlockedBy</code> — кого ждёт, 0 — никого, <code>LoginName</code>, <code>WaitSec</code>). Ждут цепочкой: 75 ждёт 71, тот — 64, а он — 58.</p>' +
        '<p>Для каждого начала цепочки запишите в <code>ChainReport</code>: <code>HeadID</code> — его номер, <code>Waiting</code> — сколько сеансов стоят за ним, считая <b>всю</b> цепочку, <code>MaxWaitSec</code> — сколько ждёт самый терпеливый из них. Сеансы, которые никого не держат, в отчёт не попадают.</p>',
      solution: 'WITH Chain AS (\n    SELECT s.SessionID AS HeadID, s.SessionID, 0 AS Lvl\n    FROM Sessions s\n    WHERE s.BlockedBy = 0\n\n    UNION ALL\n\n    SELECT c.HeadID, w.SessionID, c.Lvl + 1\n    FROM Chain c\n    JOIN Sessions w ON w.BlockedBy = c.SessionID\n)\nINSERT INTO ChainReport (HeadID, Waiting, MaxWaitSec)\nSELECT c.HeadID, COUNT(*), MAX(s.WaitSec)\nFROM Chain c\nJOIN Sessions s ON s.SessionID = c.SessionID\nWHERE c.Lvl > 0\nGROUP BY c.HeadID;',
      probe: ['SELECT * FROM ChainReport;'],
      hint: 'Рекурсивный CTE, как для дерева сотрудников: якорь — кто никого не ждёт, шаг — кто ждёт уже найденного. Номер начала цепочки несите с собой.',
      wrong: ['INSERT INTO ChainReport SELECT BlockedBy, COUNT(*), MAX(WaitSec) FROM Sessions WHERE BlockedBy <> 0 GROUP BY BlockedBy;', 'INSERT INTO ChainReport SELECT h.SessionID, COUNT(*), MAX(w.WaitSec) FROM Sessions h JOIN Sessions w ON w.BlockedBy = h.SessionID WHERE h.BlockedBy = 0 GROUP BY h.SessionID;'],
      alsoOk: ['WITH c AS (SELECT SessionID, BlockedBy AS HeadID, WaitSec FROM Sessions WHERE BlockedBy <> 0 UNION ALL SELECT c.SessionID, s.BlockedBy, c.WaitSec FROM c JOIN Sessions s ON s.SessionID = c.HeadID WHERE s.BlockedBy <> 0) INSERT INTO ChainReport (HeadID, Waiting, MaxWaitSec) SELECT c.HeadID, COUNT(*), MAX(c.WaitSec) FROM c JOIN Sessions h ON h.SessionID = c.HeadID WHERE h.BlockedBy = 0 GROUP BY c.HeadID;']
    }
  ],
  exam: [
    {
      id: 'ex-m24-1', pts: 2, title: 'Вернуть комиссию', write: true,
      text: '<p>Комиссию, снятую <b>с 1 сентября 2026 года</b>, решили вернуть. В одной транзакции:</p>' +
        "<ul><li>прибавьте к <code>Balance</code> каждого счёта сумму его <b>проведённых</b> (<code>Status = N'Проведена'</code>) операций типа <b>Комиссия</b> за это время;</li>" +
        '<li>сами эти операции переведите в статус <b>Отклонена</b>.</li></ul>' +
        '<p>У некоторых счетов таких операций несколько.</p>',
      solution: "BEGIN TRANSACTION;\n\nUPDATE a\nSET Balance = a.Balance + f.Total\nFROM Accounts a\nJOIN (\n    SELECT AccountID, SUM(Amount) AS Total\n    FROM Transactions\n    WHERE TransType = N'Комиссия'\n      AND Status = N'Проведена'\n      AND TransDate >= '20260901'\n    GROUP BY AccountID\n) f ON f.AccountID = a.AccountID;\n\nUPDATE Transactions\nSET Status = N'Отклонена'\nWHERE TransType = N'Комиссия'\n  AND Status = N'Проведена'\n  AND TransDate >= '20260901';\n\nCOMMIT;",
      probe: ['SELECT AccountID, Balance FROM Accounts;', 'SELECT TransactionID, Status FROM Transactions;'],
      check: { require: [['\\bBEGIN\\s+TRAN', 'Оба изменения должны быть в одной транзакции.']] },
      explain: '<p>Порядок важен: сначала вернуть деньги, потом сменить статус, иначе условие «Проведена» уже никого не найдёт. А суммы складывают заранее: <code>UPDATE</code> с <code>JOIN</code> меняет строку один раз, и из двух операций счёта прибавилась бы только одна.</p>',
      wrong: ["BEGIN TRANSACTION; UPDATE a SET Balance = a.Balance + t.Amount FROM Accounts a JOIN Transactions t ON t.AccountID = a.AccountID WHERE t.TransType = N'Комиссия' AND t.Status = N'Проведена' AND t.TransDate >= '20260901'; UPDATE Transactions SET Status = N'Отклонена' WHERE TransType = N'Комиссия' AND Status = N'Проведена' AND TransDate >= '20260901'; COMMIT;", "BEGIN TRANSACTION; UPDATE a SET Balance = a.Balance + f.Total FROM Accounts a JOIN ( SELECT AccountID, SUM(Amount) AS Total FROM Transactions WHERE TransType = N'Комиссия' AND TransDate >= '20260901' GROUP BY AccountID ) f ON f.AccountID = a.AccountID; UPDATE Transactions SET Status = N'Отклонена' WHERE TransType = N'Комиссия' AND Status = N'Проведена' AND TransDate >= '20260901'; COMMIT;"],
      alsoOk: ["BEGIN TRAN; UPDATE Accounts SET Balance += ISNULL((SELECT SUM(t.Amount) FROM Transactions t WHERE t.AccountID = Accounts.AccountID AND t.TransType = N'Комиссия' AND t.Status = N'Проведена' AND t.TransDate >= '20260901'), 0); UPDATE Transactions SET Status = N'Отклонена' WHERE TransType = N'Комиссия' AND Status = N'Проведена' AND TransDate >= '20260901'; COMMIT;"]
    },
    {
      id: 'ex-m24-2', pts: 2, title: 'Три карты, одна ошибка', write: true,
      setup: 'CREATE TABLE Cards (\n    CardID int NOT NULL PRIMARY KEY,\n    AccountID int NOT NULL CONSTRAINT FK_Cards_Accounts REFERENCES Accounts (AccountID),\n    Holder nvarchar(60) NOT NULL\n);',
      text: '<p>Скрипт выпускает три карты и берёт за каждую 300 сомов. У второй карты неверный счёт: вставка упадёт с ошибкой 547. Сейчас первая и третья карты при этом сохраняются.</p>' +
        '<p>Перепишите скрипт так, чтобы при любой ошибке не сохранялось <b>ничего</b>: ни карт, ни списаний. Сама ошибка должна дойти до того, кто запустил скрипт. Номера счетов не исправляйте.</p>',
      starter: "INSERT INTO Cards (CardID, AccountID, Holder) VALUES (1, 1001, N'АБДЫКАДЫРОВ ИВАН');\nUPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 1001;\n\nINSERT INTO Cards (CardID, AccountID, Holder) VALUES (2, 5000, N'НЕИЗВЕСТНЫЙ КЛИЕНТ');\nUPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 5000;\n\nINSERT INTO Cards (CardID, AccountID, Holder) VALUES (3, 1008, N'ИСАКОВА АЙДА');\nUPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 1008;",
      solution: "SET XACT_ABORT ON;\n\nBEGIN TRANSACTION;\n\nINSERT INTO Cards (CardID, AccountID, Holder) VALUES (1, 1001, N'АБДЫКАДЫРОВ ИВАН');\nUPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 1001;\n\nINSERT INTO Cards (CardID, AccountID, Holder) VALUES (2, 5000, N'НЕИЗВЕСТНЫЙ КЛИЕНТ');\nUPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 5000;\n\nINSERT INTO Cards (CardID, AccountID, Holder) VALUES (3, 1008, N'ИСАКОВА АЙДА');\nUPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 1008;\n\nCOMMIT;",
      probe: ['SELECT * FROM Cards;', 'SELECT AccountID, Balance FROM Accounts;'],
      check: { error: true },
      explain: '<p>Без транзакции каждая команда сохраняется сама. Одного <code>BEGIN TRANSACTION</code> тоже мало: ошибка отменит только свою команду, а <code>COMMIT</code> сохранит остальное. <code>SET XACT_ABORT ON</code> отменяет всю транзакцию и обрывает скрипт. То же даёт <code>TRY … CATCH</code> с <code>ROLLBACK</code> и <code>THROW</code>.</p>',
      wrong: ["INSERT INTO Cards (CardID, AccountID, Holder) VALUES (1, 1001, N'АБДЫКАДЫРОВ ИВАН'); UPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 1001; INSERT INTO Cards (CardID, AccountID, Holder) VALUES (2, 5000, N'НЕИЗВЕСТНЫЙ КЛИЕНТ'); UPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 5000; INSERT INTO Cards (CardID, AccountID, Holder) VALUES (3, 1008, N'ИСАКОВА АЙДА'); UPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 1008;", "BEGIN TRANSACTION; INSERT INTO Cards (CardID, AccountID, Holder) VALUES (1, 1001, N'АБДЫКАДЫРОВ ИВАН'); UPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 1001; INSERT INTO Cards (CardID, AccountID, Holder) VALUES (2, 5000, N'НЕИЗВЕСТНЫЙ КЛИЕНТ'); UPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 5000; INSERT INTO Cards (CardID, AccountID, Holder) VALUES (3, 1008, N'ИСАКОВА АЙДА'); UPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 1008; COMMIT;", "BEGIN TRY BEGIN TRANSACTION; INSERT INTO Cards (CardID, AccountID, Holder) VALUES (1, 1001, N'АБДЫКАДЫРОВ ИВАН'); UPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 1001; INSERT INTO Cards (CardID, AccountID, Holder) VALUES (2, 5000, N'НЕИЗВЕСТНЫЙ КЛИЕНТ'); UPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 5000; INSERT INTO Cards (CardID, AccountID, Holder) VALUES (3, 1008, N'ИСАКОВА АЙДА'); UPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 1008; COMMIT; END TRY BEGIN CATCH ROLLBACK; END CATCH;"],
      alsoOk: ["BEGIN TRY BEGIN TRANSACTION; INSERT INTO Cards (CardID, AccountID, Holder) VALUES (1, 1001, N'АБДЫКАДЫРОВ ИВАН'); UPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 1001; INSERT INTO Cards (CardID, AccountID, Holder) VALUES (2, 5000, N'НЕИЗВЕСТНЫЙ КЛИЕНТ'); UPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 5000; INSERT INTO Cards (CardID, AccountID, Holder) VALUES (3, 1008, N'ИСАКОВА АЙДА'); UPDATE Accounts SET Balance = Balance - 300 WHERE AccountID = 1008; COMMIT; END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH;"]
    },
    {
      id: 'ex-m24-3', pts: 2, title: 'Ставки, которые не сходятся', write: true,
      text: '<p>В одной транзакции измените ставки <b>всех</b> продуктов в <code>LoanProducts</code>:</p>' +
        '<ol><li>уменьшите <code>MaxRate</code> на 2;</li><li>поставьте точку сохранения;</li><li>увеличьте <code>MinRate</code> на 2.5;</li>' +
        '<li>если хотя бы у одного продукта <code>MinRate</code> стала больше <code>MaxRate</code>, отмените <b>только третий шаг</b>.</li></ol>' +
        '<p>Изменения сохраните.</p>',
      solution: 'BEGIN TRANSACTION;\n\nUPDATE LoanProducts SET MaxRate = MaxRate - 2;\n\nSAVE TRANSACTION BeforeMin;\n\nUPDATE LoanProducts SET MinRate = MinRate + 2.5;\n\nIF EXISTS (SELECT 1 FROM LoanProducts WHERE MinRate > MaxRate)\n    ROLLBACK TRANSACTION BeforeMin;\n\nCOMMIT;',
      probe: ['SELECT ProductID, MinRate, MaxRate FROM LoanProducts;'],
      check: { require: [
          ['\\bSAVE\\s+TRAN', 'Нужна точка сохранения.'],
          ['\\bIF\\b', 'Отмена должна зависеть от проверки ставок.']
        ] },
      explain: '<p>Ипотека получила бы 12% минимум при 12% максимум — это ещё допустимо, а вот у образовательного кредита вышло бы 14.5 против 14. Поэтому шаг 3 отменяется. <code>ROLLBACK TRANSACTION имя</code> возвращает к закладке, транзакция остаётся открытой, и <code>COMMIT</code> сохраняет первый шаг.</p>',
      wrong: ['BEGIN TRANSACTION; UPDATE LoanProducts SET MaxRate = MaxRate - 2; SAVE TRANSACTION p; UPDATE LoanProducts SET MinRate = MinRate + 2.5; IF EXISTS (SELECT 1 FROM LoanProducts WHERE MinRate > MaxRate) PRINT 1; COMMIT;', 'BEGIN TRANSACTION; SAVE TRANSACTION p; UPDATE LoanProducts SET MaxRate = MaxRate - 2; UPDATE LoanProducts SET MinRate = MinRate + 2.5; IF EXISTS (SELECT 1 FROM LoanProducts WHERE MinRate > MaxRate) ROLLBACK TRANSACTION p; COMMIT;'],
      alsoOk: ['BEGIN TRAN; UPDATE LoanProducts SET MaxRate -= 2; SAVE TRAN p; UPDATE LoanProducts SET MinRate += 2.5; IF (SELECT COUNT(*) FROM LoanProducts WHERE MinRate > MaxRate) > 0 BEGIN ROLLBACK TRAN p; END; COMMIT;']
    }
  ]
});
