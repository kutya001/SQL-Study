/* Справочник: транзакции, блокировки, уровни изоляции. Формат — _docs.js. Проверка: node tools/validate-docs.js transactions */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/', S = 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/',
    R = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/', G = R + 'sql-server-transaction-locking-and-row-versioning-guide';
  var TRANSFER = `CREATE PROCEDURE dbo.Transfer @From int, @To int, @Amount decimal(18, 2) AS
BEGIN
    SET NOCOUNT, XACT_ABORT ON;
    BEGIN TRY
        IF @Amount <= 0 THROW 50001, N'Сумма должна быть больше нуля', 1;

        BEGIN TRAN;

        UPDATE dbo.Accounts SET Balance -= @Amount
        WHERE AccountID = @From AND Balance >= @Amount;
        IF @@ROWCOUNT = 0 THROW 50002, N'Недостаточно средств или нет такого счёта', 1;

        UPDATE dbo.Accounts SET Balance += @Amount WHERE AccountID = @To;
        IF @@ROWCOUNT = 0 THROW 50003, N'Счёт получателя не найден', 1;

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;`;

  DOCS.add([
    {
      id: 'begin-transaction', cat: 'transactions', order: 1, title: 'BEGIN TRANSACTION', aka: ['BEGIN TRAN', 'начать транзакцию', 'открыть транзакцию', 'всё или ничего'],
      short: 'Начинает транзакцию: дальше изменения либо сохранятся все, либо не сохранится ни одно',
      syntax: `BEGIN TRAN[SACTION] [имя] [WITH MARK N'описание'];
    команды;
COMMIT;      -- сохранить
-- или
ROLLBACK;    -- отменить`,
      params: [
        ['имя', 'до 32 символов, регистр важен. Нужно редко: имя имеет смысл только у внешней транзакции'],
        ['WITH MARK', 'пометить место в журнале: потом можно восстановить базу до этой метки']
      ],
      body: '<p>Без <code>BEGIN TRAN</code> каждая команда — сама себе транзакция и сохраняется сразу (режим autocommit). Явная транзакция нужна, когда команд несколько и по отдельности они бессмысленны: списать с одного счёта и зачислить на другой.</p><p>Пока транзакция открыта, изменённые строки заблокированы для других. Держите её как можно короче.</p>',
      examples: [
        { h: 'Перевод между счетами', write: true,
          sql: `BEGIN TRAN;

UPDATE Accounts SET Balance -= 5000 WHERE AccountID = 1001;
UPDATE Accounts SET Balance += 5000 WHERE AccountID = 1002;

COMMIT;

SELECT AccountID, Balance FROM Accounts WHERE AccountID IN (1001, 1002);` },
        { h: 'Передумали', write: true,
          sql: `BEGIN TRAN;
DELETE FROM CurrencyRates;
SELECT COUNT(*) AS Inside FROM CurrencyRates;
ROLLBACK;

SELECT COUNT(*) AS AfterRollback FROM CurrencyRates;` }
      ],
      tips: ['Забыли <code>COMMIT</code> и ушли — остальные будут ждать ваших строк. Проверка: <code>SELECT @@TRANCOUNT</code>.', 'Не ждите внутри транзакции человека: подтверждение в окне, выбор файла, ответ чужого сервиса.', '<code>BEGIN TRAN</code> и <code>BEGIN … END</code> — разные вещи: второе просто объединяет команды.'],
      see: ['commit', 'rollback', 'trancount', 'transaction-template', 'safe-change'], lesson: 'm24l1',
      link: L + 'begin-transaction-transact-sql'
    },
    {
      id: 'commit', cat: 'transactions', order: 2, title: 'COMMIT', aka: ['сохранить изменения', 'подтвердить транзакцию', 'зафиксировать', 'DELAYED_DURABILITY'],
      short: 'Сохраняет всё, что сделано с начала транзакции',
      syntax: `COMMIT [TRAN[SACTION] [имя]] [WITH (DELAYED_DURABILITY = ON)];`,
      params: [
        ['DELAYED_DURABILITY = ON', 'не ждать записи журнала на диск. Быстрее, но при аварии последние транзакции могут пропасть']
      ],
      body: '<p>После <code>COMMIT</code> отменить изменения нельзя: они уже в журнале на диске и переживут отключение питания.</p><p>Если транзакции вложены, внутренний <code>COMMIT</code> ничего не сохраняет, а только уменьшает <code>@@TRANCOUNT</code>. Настоящее сохранение — последний, когда счётчик станет нулём.</p>',
      examples: [
        { h: 'Внутренний COMMIT ничего не гарантирует', write: true,
          sql: `BEGIN TRAN;                              -- 1
    BEGIN TRAN;                          -- 2
    DELETE FROM ImportRaw;
    COMMIT;                              -- снова 1, ничего не сохранено
ROLLBACK;                                -- отменено всё

SELECT COUNT(*) AS StillHere FROM ImportRaw;` },
        { h: 'Лишний COMMIT', write: true, expectError: true, sql: `COMMIT;`, note: 'Открытой транзакции нет: ошибка 3902.' }
      ],
      see: ['begin-transaction', 'rollback', 'trancount', 'err-3902'], lesson: 'm24l1',
      link: L + 'commit-transaction-transact-sql'
    },
    {
      id: 'rollback', cat: 'transactions', order: 3, title: 'ROLLBACK', aka: ['отменить изменения', 'откат', 'откатить транзакцию', 'undo'],
      short: 'Отменяет всё, что сделано с начала транзакции',
      syntax: `ROLLBACK [TRAN[SACTION]];
ROLLBACK TRAN точка_сохранения;`,
      params: [
        ['без имени', 'отменяет всё, включая вложенные транзакции, и обнуляет @@TRANCOUNT'],
        ['точка_сохранения', 'отменяет только то, что сделано после SAVE TRAN. Транзакция остаётся открытой']
      ],
      body: '<p>Отменяются изменения строк, создание и удаление таблиц, <code>TRUNCATE</code>. Не отменяются: выданные номера <code>IDENTITY</code> и <code>SEQUENCE</code>, содержимое табличных переменных, напечатанные сообщения.</p><p>Откат занимает время: отменить час работы одной командой — может тоже быть около часа.</p>',
      examples: [
        { h: 'Что вернулось, а что нет', write: true,
          setup: `CREATE TABLE T (Id int IDENTITY(1, 1) PRIMARY KEY, V nvarchar(20));`,
          sql: `DECLARE @log TABLE (Msg nvarchar(50));

BEGIN TRAN;
INSERT INTO T (V) VALUES (N'первая');
INSERT INTO @log VALUES (N'вставили первую');
CREATE TABLE T2 (x int);
ROLLBACK;

INSERT INTO T (V) VALUES (N'вторая');

SELECT * FROM T;                                       -- номер 2, а не 1
SELECT * FROM @log;                                    -- запись осталась
SELECT ISNULL(OBJECT_ID('T2'), 0) AS T2Exists;         -- таблицы нет` },
        { h: 'Откатить создание таблицы и удаление строк', write: true,
          sql: `BEGIN TRAN;
CREATE TABLE Temp1 (Id int);
DELETE FROM ImportRaw;
TRUNCATE TABLE CurrencyRates;
ROLLBACK;

SELECT (SELECT COUNT(*) FROM ImportRaw) AS ImportRows,
       (SELECT COUNT(*) FROM CurrencyRates) AS RateRows,
       OBJECT_ID('Temp1') AS Temp1;` }
      ],
      tips: ['В <code>CATCH</code> пишите <code>IF @@TRANCOUNT &gt; 0 ROLLBACK;</code> — без проверки получите ошибку 3903, если транзакции уже нет.', '<code>ROLLBACK</code> внутри вызванной процедуры отменит и транзакцию того, кто её вызвал.'],
      see: ['save-transaction', 'commit', 'xact-state', 'table-variables', 'err-3903'], lesson: 'm24l1',
      link: L + 'rollback-transaction-transact-sql'
    },
    {
      id: 'save-transaction', cat: 'transactions', order: 4, title: 'SAVE TRANSACTION', aka: ['точка сохранения', 'savepoint', 'частичный откат', 'SAVE TRAN'],
      short: 'Отметка внутри транзакции, до которой можно откатиться',
      syntax: `SAVE TRAN имя;
…
ROLLBACK TRAN имя;`,
      body: '<p>Откат до точки не завершает транзакцию: её всё равно нужно закончить <code>COMMIT</code> или полным <code>ROLLBACK</code>. Имя — до 32 символов, регистр важен всегда.</p><p>Если транзакция уже «испорчена» (<code>XACT_STATE() = -1</code>), откатиться к точке нельзя, только целиком. При <code>XACT_ABORT ON</code> так бывает почти после любой ошибки.</p>',
      examples: [
        { h: 'Отменить только второй шаг', write: true,
          sql: `BEGIN TRAN;

UPDATE Branches SET Address = N'пр. Чуй, 103' WHERE BranchID = 1;

SAVE TRAN step2;
UPDATE Branches SET Address = N'не тот адрес';
ROLLBACK TRAN step2;

COMMIT;

SELECT BranchID, Address FROM Branches WHERE BranchID <= 3;` },
        { h: 'Пропустить неудачную строку, остальное сохранить', write: true,
          setup: `CREATE TABLE Codes (Code int PRIMARY KEY);
INSERT INTO Codes VALUES (2);`,
          sql: `SET XACT_ABORT OFF;
DECLARE @i int = 1;

BEGIN TRAN;
WHILE @i <= 4
BEGIN
    SAVE TRAN one_row;
    BEGIN TRY
        INSERT INTO Codes VALUES (@i);
    END TRY
    BEGIN CATCH
        ROLLBACK TRAN one_row;
        PRINT CONCAT(N'Пропущен код ', @i);
    END CATCH;
    SET @i += 1;
END;
COMMIT;

SELECT Code FROM Codes ORDER BY Code;` }
      ],
      see: ['rollback', 'xact-state', 'begin-transaction'], lesson: 'm24l1',
      link: L + 'save-transaction-transact-sql'
    },
    {
      id: 'trancount', cat: 'transactions', order: 5, title: '@@TRANCOUNT', aka: ['открыта ли транзакция', 'вложенные транзакции', 'счётчик транзакций', 'сколько вложенных транзакций', 'незавершённая транзакция'],
      short: 'Сколько раз в сеансе открыта транзакция. 0 — открытых нет',
      syntax: `@@TRANCOUNT`,
      body: '<table><tr><th>Команда</th><th>Что с @@TRANCOUNT</th></tr><tr><td><code>BEGIN TRAN</code></td><td>+1</td></tr><tr><td><code>COMMIT</code></td><td>−1; сохранение — когда стало 0</td></tr><tr><td><code>ROLLBACK</code></td><td>сразу 0</td></tr><tr><td><code>ROLLBACK TRAN точка</code></td><td>не меняется</td></tr></table><p>Настоящих вложенных транзакций в SQL Server нет: есть одна внешняя и счётчик.</p>',
      examples: [
        { h: 'Как меняется счётчик', write: true,
          sql: `SELECT @@TRANCOUNT AS BeforeTran;
BEGIN TRAN;
BEGIN TRAN;
SELECT @@TRANCOUNT AS AfterTwoBegins;
COMMIT;
SELECT @@TRANCOUNT AS AfterCommit;
ROLLBACK;
SELECT @@TRANCOUNT AS AfterRollback;` },
        { h: 'Процедура работает и сама, и внутри чужой транзакции', write: true,
          sql: `CREATE PROCEDURE dbo.TouchBranch @BranchID int AS
BEGIN
    SET NOCOUNT, XACT_ABORT ON;
    DECLARE @own bit = IIF(@@TRANCOUNT = 0, 1, 0);
    IF @own = 1 BEGIN TRAN;
    UPDATE dbo.Branches SET Address = Address WHERE BranchID = @BranchID;
    IF @own = 1 COMMIT;
    PRINT CONCAT(N'Своя транзакция: ', @own);
END;
GO
EXEC dbo.TouchBranch 1;

BEGIN TRAN;
EXEC dbo.TouchBranch 1;
ROLLBACK;` }
      ],
      tips: ['В триггере счётчик всегда не меньше 1: он работает внутри транзакции команды.', 'Если процедура вышла с другим значением счётчика, чем вошла, будет ошибка 266: где-то потерялся <code>COMMIT</code> или <code>ROLLBACK</code>.', 'Окно SSMS с забытой транзакцией держит блокировки. Перед закрытием проверьте <code>SELECT @@TRANCOUNT</code>.'],
      see: ['begin-transaction', 'xact-state', 'commit', 'err-266', 'err-3902'], lesson: 'm24l1',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/trancount-transact-sql'
    },
    {
      id: 'xact-state', cat: 'transactions', order: 6, title: 'XACT_STATE', aka: ['состояние транзакции', 'испорченная транзакция', 'можно ли сохранить', 'можно ли сделать COMMIT', '3930'],
      short: 'Можно ли ещё сохранить открытую транзакцию',
      syntax: `XACT_STATE()`,
      params: [
        ['1', 'транзакция открыта, сохранить можно'],
        ['0', 'открытой транзакции нет'],
        ['-1', 'транзакция открыта, но испорчена ошибкой: только <code>ROLLBACK</code>']
      ],
      body: '<p>Нужна в блоке <code>CATCH</code>. При значении −1 любая запись, в том числе в журнал ошибок, даёт ошибку 3930. Сначала откат, потом журнал.</p><p>От <code>@@TRANCOUNT</code> отличается тем, что видит испорченную транзакцию.</p>',
      examples: [
        { h: 'После ошибки с XACT_ABORT', write: true,
          sql: `SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRAN;
    UPDATE Accounts SET ClientID = 99999 WHERE AccountID = 1001;   -- нет такого клиента
    COMMIT;
END TRY
BEGIN CATCH
    SELECT XACT_STATE() AS TranState, @@TRANCOUNT AS TranCount;
    IF XACT_STATE() <> 0 ROLLBACK;
    PRINT CONCAT(N'Отменено. Ошибка ', ERROR_NUMBER());
END CATCH;` },
        { h: 'Без XACT_ABORT ту же ошибку можно пережить', write: true,
          sql: `SET XACT_ABORT OFF;

BEGIN TRY
    BEGIN TRAN;
    UPDATE Accounts SET ClientID = 99999 WHERE AccountID = 1001;
    COMMIT;
END TRY
BEGIN CATCH
    SELECT XACT_STATE() AS TranState;
    IF XACT_STATE() <> 0 ROLLBACK;
END CATCH;` }
      ],
      see: ['try-catch', 'set-xact-abort', 'trancount', 'err-3930'], lesson: 'm24l1',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/xact-state-transact-sql'
    },
    {
      id: 'set-xact-abort', cat: 'transactions', order: 7, title: 'SET XACT_ABORT', aka: ['откатить при ошибке', 'автоматический откат', 'прервать при ошибке'],
      short: 'При любой ошибке выполнения сам отменяет транзакцию и останавливает пакет',
      syntax: `SET XACT_ABORT ON | OFF;`,
      body: '<p>По умолчанию выключено, и это ловушка: если вторая команда из трёх не прошла, первая и третья всё равно сохранятся. Внутри триггеров, наоборот, включено.</p><p>Пишите <code>SET XACT_ABORT ON</code> в начале каждой процедуры с транзакцией. Он сработает и там, где <code>CATCH</code> бессилен: когда программа прервала запрос по тайм-ауту, транзакция не останется висеть.</p><p><code>RAISERROR</code> эту настройку не замечает, <code>THROW</code> — замечает.</p>',
      examples: [
        { h: 'Выключено: сохранилась половина', write: true, expectError: true,
          setup: `CREATE TABLE T (Id int PRIMARY KEY);
INSERT INTO T VALUES (2);`,
          sql: `SET XACT_ABORT OFF;
BEGIN TRAN;
INSERT INTO T VALUES (1);
INSERT INTO T VALUES (2);   -- повтор ключа
INSERT INTO T VALUES (3);
COMMIT;

SELECT * FROM T ORDER BY Id;` },
        { h: 'Включено: не сохранилось ничего', write: true, expectError: true,
          setup: `CREATE TABLE T (Id int PRIMARY KEY);
INSERT INTO T VALUES (2);`,
          sql: `SET XACT_ABORT ON;
BEGIN TRAN;
INSERT INTO T VALUES (1);
INSERT INTO T VALUES (2);
INSERT INTO T VALUES (3);
COMMIT;
GO
SELECT * FROM T;` }
      ],
      see: ['try-catch', 'xact-state', 'transaction-template', 'raiserror'], lesson: 'm24l1',
      link: S + 'set-xact-abort-transact-sql'
    },
    {
      id: 'transaction-template', cat: 'transactions', order: 8, title: 'Шаблон надёжной транзакции', aka: ['образец процедуры', 'TRY CATCH TRAN', 'правильная транзакция', 'перевод денег'],
      short: 'Готовая заготовка процедуры, которая меняет данные',
      syntax: `CREATE PROCEDURE dbo.Имя … AS
BEGIN
    SET NOCOUNT, XACT_ABORT ON;
    BEGIN TRY
        -- проверки параметров: THROW 5000x
        BEGIN TRAN;
        -- изменения, после каждого — проверка @@ROWCOUNT
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        -- запись в журнал ошибок
        THROW;
    END CATCH;
END;`,
      body: '<p>Почему именно так:</p><ul><li>проверки — до <code>BEGIN TRAN</code>, чтобы не держать блокировки зря;</li><li>условие <code>Balance &gt;= @Amount</code> стоит в самом <code>UPDATE</code>: между отдельным <code>SELECT</code> и <code>UPDATE</code> деньги мог снять кто-то другой;</li><li><code>@@ROWCOUNT = 0</code> ловит случай «счёта нет»: ошибкой он сам по себе не считается;</li><li><code>THROW</code> в конце, чтобы программа узнала о неудаче.</li></ul>',
      examples: [
        { h: 'Перевод: удачный', write: true, setup: TRANSFER,
          sql: `EXEC dbo.Transfer @From = 1001, @To = 1002, @Amount = 5000;

SELECT AccountID, Balance FROM Accounts WHERE AccountID IN (1001, 1002);` },
        { h: 'Перевод: счёта получателя нет', write: true, expectError: true, setup: TRANSFER,
          sql: `EXEC dbo.Transfer @From = 1001, @To = 9, @Amount = 5000;
GO
SELECT AccountID, Balance FROM Accounts WHERE AccountID = 1001;
SELECT @@TRANCOUNT AS OpenTransactions;`,
          note: 'Списание тоже отменилось, открытой транзакции не осталось. Текст процедуры — в «Что подготовлено заранее».' }
      ],
      see: ['try-catch', 'set-xact-abort', 'create-procedure', 'throw'], lesson: 'm22l3',
      link: L + 'try-catch-transact-sql'
    },
    {
      id: 'implicit-transactions', cat: 'transactions', order: 9, title: 'SET IMPLICIT_TRANSACTIONS', aka: ['неявная транзакция', 'autocommit', 'как в Oracle', 'транзакция открылась сама'],
      short: 'Каждая команда сама открывает транзакцию, а закрывать её нужно вручную',
      syntax: `SET IMPLICIT_TRANSACTIONS ON | OFF;`,
      body: '<p>Так работает Oracle: изменения не сохранены, пока не написали <code>COMMIT</code>. В SQL Server режим по умолчанию выключен, и включать его без нужды не стоит: транзакцию открывает даже <code>SELECT</code>, и блокировки остаются висеть.</p><p>Если изменения «пропадают» после закрытия окна, проверьте, не включён ли он в настройках SSMS: Параметры → Выполнение запроса → ANSI.</p>',
      examples: [
        { h: 'Транзакция появилась сама', write: true,
          sql: `SET IMPLICIT_TRANSACTIONS ON;

DELETE FROM ImportRaw;
SELECT @@TRANCOUNT AS OpenTran;

ROLLBACK;
SET IMPLICIT_TRANSACTIONS OFF;

SELECT COUNT(*) AS Cnt FROM ImportRaw;` },
        { h: 'Обычный режим: каждая команда сохраняется сразу', write: true, expectError: true,
          sql: `DELETE FROM ImportRaw WHERE RowID = 1;
SELECT @@TRANCOUNT AS OpenTran;
ROLLBACK;`,
          note: 'Откатывать нечего: ошибка 3903.' }
      ],
      see: ['begin-transaction', 'trancount', 'set-options', 'err-3903'], lesson: 'm24l1',
      link: S + 'set-implicit-transactions-transact-sql'
    },
    {
      id: 'acid', cat: 'transactions', order: 10, title: 'ACID', aka: ['свойства транзакции', 'атомарность', 'согласованность', 'изолированность', 'надёжность'],
      short: 'Четыре обещания, которые база даёт о транзакциях',
      body: '<table><tr><th>Буква</th><th>Свойство</th><th>Что значит</th><th>Чем обеспечено</th></tr><tr><td>A</td><td>атомарность (atomicity)</td><td>всё или ничего</td><td>журнал транзакций и откат</td></tr><tr><td>C</td><td>согласованность (consistency)</td><td>правила базы не нарушены ни до, ни после</td><td>ключи, <code>CHECK</code>, <code>NOT NULL</code></td></tr><tr><td>I</td><td>изолированность (isolation)</td><td>чужая незаконченная работа не мешает</td><td>блокировки и версии строк; насколько строго — уровень изоляции</td></tr><tr><td>D</td><td>долговечность (durability)</td><td>сохранённое переживёт сбой питания</td><td>журнал пишется на диск до ответа «готово»</td></tr></table><p>На уровнях изоляции буква I ослаблена ради скорости: по умолчанию другой сеанс может изменить данные между двумя вашими чтениями.</p>',
      examples: [
        { h: 'Атомарность одной команды', write: true, expectError: true,
          sql: `UPDATE Accounts SET ClientID = CASE WHEN AccountID = 1001 THEN 2 ELSE 99999 END
WHERE AccountID IN (1001, 1002);

SELECT AccountID, ClientID FROM Accounts WHERE AccountID IN (1001, 1002);`,
          note: 'Первая строка была бы верной, но вторая нарушает внешний ключ, поэтому не изменилась ни одна.' },
        { h: 'Согласованность: сумма до и после перевода', write: true,
          sql: `SELECT SUM(Balance) AS TotalBefore FROM Accounts WHERE AccountID IN (1001, 1002);

BEGIN TRAN;
UPDATE Accounts SET Balance -= 700 WHERE AccountID = 1001;
UPDATE Accounts SET Balance += 700 WHERE AccountID = 1002;
COMMIT;

SELECT SUM(Balance) AS TotalAfter FROM Accounts WHERE AccountID IN (1001, 1002);` }
      ],
      see: ['begin-transaction', 'isolation-levels', 'lock-modes', 'err-547'], lesson: 'm24l1',
      link: G
    },
    {
      id: 'lock-modes', cat: 'transactions', order: 11, title: 'Виды блокировок', aka: ['S, U, X', 'совместимость блокировок', 'shared', 'exclusive', 'IS IX', 'Sch-M', 'lock'],
      short: 'Какие бывают блокировки и какие из них уживаются',
      body: '<table><tr><th>Вид</th><th>Кто ставит</th><th>Смысл</th></tr><tr><td><b>S</b> — общая</td><td><code>SELECT</code></td><td>читаю, не меняйте</td></tr><tr><td><b>U</b> — обновления</td><td><code>UPDATE</code>, пока ищет строки</td><td>собираюсь менять. Двое сразу не могут, поэтому не возникает взаимоблокировка</td></tr><tr><td><b>X</b> — монопольная</td><td><code>INSERT</code>, <code>UPDATE</code>, <code>DELETE</code></td><td>меняю, не трогать. Держится до конца транзакции</td></tr><tr><td><b>IS, IX</b> — намерения</td><td>на странице и таблице</td><td>«внутри есть заблокированная строка»</td></tr><tr><td><b>Sch-S, Sch-M</b> — схемы</td><td>любой запрос / <code>ALTER</code>, <code>DROP</code></td><td>Sch-M не пускает никого, даже <code>NOLOCK</code></td></tr></table><p>Совместимость: что получит второй, если первый уже держит блокировку.</p><table><tr><th>держит → просит ↓</th><th>IS</th><th>S</th><th>U</th><th>IX</th><th>X</th></tr><tr><td>IS</td><td>да</td><td>да</td><td>да</td><td>да</td><td>ждёт</td></tr><tr><td>S</td><td>да</td><td>да</td><td>да</td><td>ждёт</td><td>ждёт</td></tr><tr><td>U</td><td>да</td><td>да</td><td>ждёт</td><td>ждёт</td><td>ждёт</td></tr><tr><td>IX</td><td>да</td><td>ждёт</td><td>ждёт</td><td>да</td><td>ждёт</td></tr><tr><td>X</td><td>ждёт</td><td>ждёт</td><td>ждёт</td><td>ждёт</td><td>ждёт</td></tr></table><p>Блокируется строка (<code>KEY</code>, <code>RID</code>), страница (<code>PAGE</code>) или таблица (<code>OBJECT</code>). Сервер выбирает сам.</p>',
      examples: [
        { h: 'Увидеть свои блокировки', write: true,
          sql: `BEGIN TRAN;
UPDATE dbo.Accounts SET Balance += 1 WHERE AccountID = 1001;

SELECT resource_type, request_mode, request_status, COUNT(*) AS Cnt
FROM sys.dm_tran_locks
WHERE request_session_id = @@SPID
GROUP BY resource_type, request_mode, request_status;
ROLLBACK;`,
          note: 'Обычно видно: IX на таблице и странице, X на ключе и S на всей базе.' },
        { h: 'Таблица целиком', noRun: true,
          sql: `-- окно 1
BEGIN TRAN;
SELECT COUNT(*) FROM dbo.Branches WITH (TABLOCK, HOLDLOCK);   -- S на всю таблицу

-- окно 2
SELECT COUNT(*) FROM dbo.Branches;                            -- S + S: проходит сразу
UPDATE dbo.Branches SET City = City WHERE BranchID = 1;       -- IX против S: ждёт окно 1` }
      ],
      see: ['lock-escalation', 'isolation-levels', 'lock-hints', 'find-blocker', 'deadlock'], lesson: 'm24l2',
      link: G
    },
    {
      id: 'lock-escalation', cat: 'transactions', order: 12, title: 'Эскалация блокировок', aka: ['заблокирована вся таблица', 'LOCK_ESCALATION', '5000 блокировок'],
      short: 'Много мелких блокировок сервер заменяет одной — на всю таблицу',
      syntax: `ALTER TABLE таблица SET (LOCK_ESCALATION = TABLE | AUTO | DISABLE);`,
      params: [
        ['TABLE', 'по умолчанию: блокируется таблица целиком'],
        ['AUTO', 'у секционированной таблицы — только секция'],
        ['DISABLE', 'почти никогда не укрупнять. Расходует память сервера']
      ],
      body: '<p>Порог — примерно 5000 блокировок, которые одна команда взяла на одну таблицу или индекс. Второй повод — блокировки заняли слишком много памяти.</p><p>После эскалации изменения в таблице ждут все, а не только те, кому нужны ваши строки. Не получилось из-за чужих блокировок — сервер пробует снова через каждые 1250.</p>',
      examples: [
        { h: 'Не довести до эскалации', write: true,
          sql: `DECLARE @n int = 1;

WHILE @n > 0
BEGIN
    UPDATE TOP (2000) Transactions
    SET Description = N'архив'
    WHERE TransDate < '20251001' AND ISNULL(Description, N'') <> N'архив';
    SET @n = @@ROWCOUNT;
END;

SELECT COUNT(*) AS Marked FROM Transactions WHERE Description = N'архив';`,
          note: 'Каждая порция — отдельная короткая транзакция меньше порога.' },
        { h: 'Настройка таблицы', write: true,
          sql: `SELECT name, lock_escalation_desc FROM sys.tables WHERE name = N'Transactions';

ALTER TABLE dbo.Transactions SET (LOCK_ESCALATION = AUTO);` }
      ],
      tips: ['Блокировка таблицы часто признак того, что нет нужного индекса: команда читает и блокирует всё подряд.'],
      see: ['lock-modes', 'batch-load', 'partitioning'], lesson: 'm24l2',
      link: G
    },
    {
      id: 'isolation-levels', cat: 'transactions', order: 13, title: 'Уровни изоляции', aka: ['SET TRANSACTION ISOLATION LEVEL', 'грязное чтение', 'фантомы', 'неповторяемое чтение', 'READ COMMITTED', 'SERIALIZABLE'],
      short: 'Насколько чужие изменения видны вашей транзакции',
      syntax: `SET TRANSACTION ISOLATION LEVEL
    READ UNCOMMITTED | READ COMMITTED | REPEATABLE READ | SNAPSHOT | SERIALIZABLE;`,
      params: [
        ['READ UNCOMMITTED', 'читать и то, что ещё не сохранено. То же, что <code>NOLOCK</code>'],
        ['READ COMMITTED', 'по умолчанию: только сохранённое. Блокировка чтения снимается сразу после прочтения'],
        ['REPEATABLE READ', 'прочитанные строки никто не изменит до конца транзакции'],
        ['SERIALIZABLE', 'к тому же никто не вставит новые строки, подходящие под ваше условие'],
        ['SNAPSHOT', 'видеть базу такой, какой она была в начале транзакции, никого не блокируя']
      ],
      body: '<table><tr><th>Уровень</th><th>Грязное чтение</th><th>Неповторяемое чтение</th><th>Фантомы</th></tr><tr><td>READ UNCOMMITTED</td><td>да</td><td>да</td><td>да</td></tr><tr><td>READ COMMITTED</td><td>нет</td><td>да</td><td>да</td></tr><tr><td>REPEATABLE READ</td><td>нет</td><td>нет</td><td>да</td></tr><tr><td>SNAPSHOT</td><td>нет</td><td>нет</td><td>нет</td></tr><tr><td>SERIALIZABLE</td><td>нет</td><td>нет</td><td>нет</td></tr></table><ul><li><b>Грязное чтение</b>: увидели сумму, которую потом отменили.</li><li><b>Неповторяемое чтение</b>: прочитали строку дважды, а значения разные.</li><li><b>Фантом</b>: второй раз тот же запрос вернул новую строку.</li></ul><p>Чем строже уровень, тем больше сеансы ждут друг друга. Настройка действует до конца сеанса; заданная в процедуре — до её конца.</p>',
      examples: [
        { h: 'Сверка, которой нельзя мешать', write: true,
          sql: `SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
BEGIN TRAN;

SELECT SUM(Balance) AS Total FROM Accounts WHERE ClientID = 4 AND Currency = 'KGS';
-- пока транзакция открыта, эти счета никто не изменит
SELECT AccountID, Balance FROM Accounts WHERE ClientID = 4 AND Currency = 'KGS';

COMMIT;
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;` },
        { h: 'Какой уровень сейчас',
          sql: `SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;

SELECT CASE transaction_isolation_level
           WHEN 1 THEN 'READ UNCOMMITTED' WHEN 2 THEN 'READ COMMITTED'
           WHEN 3 THEN 'REPEATABLE READ' WHEN 4 THEN 'SERIALIZABLE' WHEN 5 THEN 'SNAPSHOT' END AS Lvl
FROM sys.dm_exec_sessions
WHERE session_id = @@SPID;` }
      ],
      tips: ['Для отчётов, которым мешают блокировки, лучше включить RCSI у базы, чем писать <code>NOLOCK</code>.', 'Даже при <code>READ COMMITTED</code> один большой <code>SELECT</code> может прочитать строку дважды или пропустить, если её в это время передвинули.'],
      see: ['read-committed-snapshot', 'snapshot-isolation', 'nolock', 'lock-modes'], lesson: 'm24l3',
      link: S + 'set-transaction-isolation-level-transact-sql'
    },
    {
      id: 'read-committed-snapshot', cat: 'transactions', order: 14, title: 'READ_COMMITTED_SNAPSHOT (RCSI)', aka: ['RCSI', 'читатели не блокируют писателей', 'версии строк', 'включить снимок'],
      short: 'Настройка базы: читающие запросы берут прошлую версию строки и не ждут',
      syntax: `ALTER DATABASE база SET READ_COMMITTED_SNAPSHOT ON [WITH ROLLBACK IMMEDIATE];`,
      params: [
        ['WITH ROLLBACK IMMEDIATE', 'оборвать чужие транзакции: команде нужно, чтобы других подключений к базе не было']
      ],
      body: '<p>Включают один раз для базы, и обычный уровень <code>READ COMMITTED</code> начинает работать по-другому: каждая команда видит данные на момент своего начала. Кто читает, не ждёт того, кто пишет, и наоборот. Два писателя одной строки по-прежнему ждут.</p><p>Цена: прежние версии строк хранятся в <code>tempdb</code> (при ускоренном восстановлении ADR — в самой базе), а к изменяемым строкам добавляется 14 байт. В SQL Server по умолчанию выключено, в Azure SQL — включено.</p>',
      examples: [
        { h: 'Проверить и включить', write: true,
          sql: `ALTER DATABASE Bank SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;

SELECT name, is_read_committed_snapshot_on, snapshot_isolation_state_desc
FROM sys.databases
WHERE name = N'Bank';` },
        { h: 'Прочитать всё-таки с блокировкой', write: true,
          sql: `SELECT AccountID, Balance
FROM Accounts WITH (READCOMMITTEDLOCK)
WHERE AccountID = 1001;`,
          note: 'Нужно, когда решение принимают по самому свежему значению.' }
      ],
      tips: ['Проверьте код, который полагался на ожидание: «прочитал остаток — проверил — списал». При RCSI он может прочитать старую версию. Помогает <code>UPDLOCK</code> или условие прямо в <code>UPDATE</code>.', 'Долгая забытая транзакция не даёт удалять старые версии, и <code>tempdb</code> растёт.'],
      see: ['snapshot-isolation', 'isolation-levels', 'nolock', 'tempdb'], lesson: 'm24l3',
      link: S + 'alter-database-transact-sql-set-options'
    },
    {
      id: 'snapshot-isolation', cat: 'transactions', order: 15, title: 'SNAPSHOT', aka: ['изоляция снимков', 'ALLOW_SNAPSHOT_ISOLATION', '3960', 'конфликт обновления'],
      short: 'Вся транзакция видит базу такой, какой она была в её начале',
      syntax: `ALTER DATABASE база SET ALLOW_SNAPSHOT_ISOLATION ON;

SET TRANSACTION ISOLATION LEVEL SNAPSHOT;
BEGIN TRAN;
…
COMMIT;`,
      body: '<table><tr><th></th><th>RCSI</th><th>SNAPSHOT</th></tr><tr><td>Включается</td><td>в базе, для всех</td><td>в базе разрешить + в сеансе выбрать</td></tr><tr><td>Данные на момент</td><td>начала каждой команды</td><td>начала транзакции</td></tr><tr><td>Код менять</td><td>не нужно</td><td>нужно</td></tr><tr><td>Конфликт изменений</td><td>ждёт</td><td>ошибка 3960</td></tr></table><p>Ошибка 3960 — строку, которую вы меняете, кто-то уже изменил после начала вашей транзакции. Транзакция отменена, её повторяют заново.</p>',
      examples: [
        { h: 'Согласованный отчёт из нескольких запросов',
          setup: 'ALTER DATABASE Bank SET ALLOW_SNAPSHOT_ISOLATION ON;',
          sql: `SET TRANSACTION ISOLATION LEVEL SNAPSHOT;
BEGIN TRAN;
SELECT Currency, SUM(Balance) AS Total FROM dbo.Accounts GROUP BY Currency;
SELECT COUNT(*) AS Operations FROM dbo.Transactions WHERE TransDate >= '20261001';
COMMIT;`,
          note: 'Оба запроса видят одно и то же состояние базы, даже если между ними прошли операции. Без <code>ALLOW_SNAPSHOT_ISOLATION</code> первый же запрос дал бы ошибку 3952; в этом примере параметр уже включён.' },
        { h: 'Конфликт изменений', noRun: true,
          sql: `-- окно 1
SET TRANSACTION ISOLATION LEVEL SNAPSHOT;
BEGIN TRAN;
SELECT Balance FROM dbo.Accounts WHERE AccountID = 1001;

-- окно 2: изменило и сохранило ту же строку
UPDATE dbo.Accounts SET Balance += 100 WHERE AccountID = 1001;

-- окно 1
UPDATE dbo.Accounts SET Balance += 50 WHERE AccountID = 1001;   -- ошибка 3960` }
      ],
      see: ['read-committed-snapshot', 'isolation-levels', 'optimistic-concurrency', 'err-3960'], lesson: 'm24l3',
      link: S + 'set-transaction-isolation-level-transact-sql'
    },
    {
      id: 'nolock', cat: 'transactions', order: 16, title: 'WITH (NOLOCK)', aka: ['NOLOCK', 'подсказка NOLOCK', 'READUNCOMMITTED', 'грязное чтение', 'читать без блокировок'],
      short: 'Читает, не дожидаясь чужих изменений, и может показать неверные данные',
      syntax: `SELECT … FROM таблица WITH (NOLOCK);
-- то же самое для всех таблиц
SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;`,
      body: '<p>Что можно получить:</p><ul><li>сумму, которую через секунду отменят;</li><li>одну и ту же строку дважды или не получить её вовсе;</li><li>ошибку 601: данные сдвинулись прямо во время чтения.</li></ul><p>Допустимо для примерных цифр: «сколько примерно строк», «идёт ли загрузка». Для остатков, балансов и сверок — нет. «Не блокирует» тоже не до конца: блокировку схемы <code>NOLOCK</code> всё же берёт и команду <code>ALTER TABLE</code> задержит.</p>',
      examples: [
        { h: 'Примерное число строк',
          sql: `SELECT COUNT(*) AS Approx FROM Transactions WITH (NOLOCK);` },
        { h: 'Увидеть то, чего не было', noRun: true,
          sql: `-- окно 1
BEGIN TRAN;
UPDATE dbo.Accounts SET Balance = 0;

-- окно 2
SELECT SUM(Balance) FROM dbo.Accounts WITH (NOLOCK);   -- 0

-- окно 1
ROLLBACK;                                              -- а нулей на самом деле и не было` }
      ],
      tips: ['Если отчёты постоянно ждут, включите RCSI: ожидания уйдут, а цифры останутся верными.', 'Пишите со словом <code>WITH</code>: форма <code>FROM t (NOLOCK)</code> устарела.', 'В <code>UPDATE</code> и <code>DELETE</code> для изменяемой таблицы подсказка запрещена.'],
      see: ['read-committed-snapshot', 'isolation-levels', 'lock-hints'], lesson: 'm24l2',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/hints-transact-sql-table'
    },
    {
      id: 'lock-hints', cat: 'transactions', order: 17, title: 'Подсказки таблиц WITH (UPDLOCK, READPAST…)', aka: ['UPDLOCK', 'HOLDLOCK', 'READPAST', 'ROWLOCK', 'TABLOCK', 'XLOCK', 'табличные подсказки', 'подсказки блокировок', 'table hints', 'WITH'],
      short: 'Какие блокировки брать именно в этом запросе',
      syntax: `FROM таблица WITH (подсказка1, подсказка2)`,
      params: [
        ['UPDLOCK', 'взять блокировку обновления уже при чтении и держать до конца транзакции: «прочитал, чтобы изменить»'],
        ['HOLDLOCK, SERIALIZABLE', 'не дать вставить строки в прочитанный диапазон до конца транзакции'],
        ['READPAST', 'пропустить заблокированные строки, не ждать. Для очередей'],
        ['ROWLOCK, PAGLOCK', 'начать с блокировок строк или страниц'],
        ['TABLOCK, TABLOCKX', 'сразу вся таблица: общая или монопольная'],
        ['XLOCK', 'монопольная блокировка до конца транзакции'],
        ['NOWAIT', 'не ждать вовсе: ошибка 1222'],
        ['READCOMMITTEDLOCK', 'читать с блокировкой, даже если включён RCSI']
      ],
      examples: [
        { h: 'Прочитать, чтобы изменить', write: true,
          sql: `BEGIN TRAN;

DECLARE @b decimal(18, 2);
SELECT @b = Balance
FROM Accounts WITH (UPDLOCK)
WHERE AccountID = 1001;      -- второй такой же сеанс подождёт здесь

IF @b >= 10000
    UPDATE Accounts SET Balance = @b - 10000 WHERE AccountID = 1001;

COMMIT;

SELECT Balance FROM Accounts WHERE AccountID = 1001;` },
        { h: 'Очередь: каждый берёт свою задачу', write: true,
          setup: `CREATE TABLE Jobs (JobID int IDENTITY(1, 1) PRIMARY KEY, Payload nvarchar(50));
INSERT INTO Jobs VALUES (N'письмо 1'), (N'письмо 2'), (N'письмо 3');`,
          sql: `WITH next_job AS (
    SELECT TOP (1) * FROM Jobs WITH (ROWLOCK, UPDLOCK, READPAST) ORDER BY JobID
)
DELETE FROM next_job
OUTPUT deleted.JobID, deleted.Payload;`,
          note: 'Если строку уже взял другой обработчик, <code>READPAST</code> пропустит её и вернёт следующую.' }
      ],
      tips: ['Подсказки — для точечных случаев. Сначала проверьте индекс и длину транзакции.', 'Слово <code>WITH</code> пишите всегда: запись <code>FROM t (UPDLOCK)</code> без него устарела.', 'Подсказки про индекс — <code>INDEX</code>, <code>FORCESEEK</code>, <code>NOEXPAND</code> — и чтение без ожидания <code>NOLOCK</code> описаны отдельно: ссылки ниже.'],
      see: ['nolock', 'lock-modes', 'upsert', 'index-hints', 'err-1222'], lesson: 'm24l2',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/hints-transact-sql-table'
    },
    {
      id: 'deadlock', cat: 'transactions', order: 18, title: 'Взаимоблокировка (deadlock)', aka: ['1205', 'deadlock victim', 'жертва взаимоблокировки', 'DEADLOCK_PRIORITY', 'дедлок'],
      short: 'Два сеанса ждут друг друга, и сервер отменяет одного из них',
      syntax: `SET DEADLOCK_PRIORITY LOW | NORMAL | HIGH;`,
      params: [
        ['LOW', 'если что, отменять меня: для отчётов и фоновых заданий'],
        ['NORMAL', 'по умолчанию. При равных отменяют того, чью работу дешевле откатить']
      ],
      body: '<p>Сеанс 1 изменил счёт А и хочет Б. Сеанс 2 изменил Б и хочет А. Ждать бесполезно, поэтому сервер раз в несколько секунд ищет такие круги и отменяет одного: он получает ошибку 1205, его транзакция откатывается целиком.</p><p>Это не поломка: просто повторите транзакцию. А чтобы случалось реже:</p><ul><li>меняйте таблицы и строки везде в одном порядке;</li><li>держите транзакции короткими;</li><li>добавьте индекс, чтобы команда блокировала только нужные строки;</li><li>читаете, чтобы изменить, — <code>UPDLOCK</code>;</li><li>если мешают читатели — включите RCSI.</li></ul>',
      examples: [
        { h: 'Как получить: два окна SSMS', noRun: true,
          sql: `-- Окно 1                                       -- Окно 2
BEGIN TRAN;                                      -- BEGIN TRAN;
UPDATE dbo.Accounts SET Balance += 1
WHERE AccountID = 1001;
                                                 -- UPDATE dbo.Accounts SET Balance += 1
                                                 -- WHERE AccountID = 1002;
UPDATE dbo.Accounts SET Balance += 1
WHERE AccountID = 1002;      -- ждёт окно 2
                                                 -- UPDATE dbo.Accounts SET Balance += 1
                                                 -- WHERE AccountID = 1001;   -- 1205 у одного из окон` },
        { h: 'Повторить при 1205', write: true, setup: TRANSFER,
          sql: `DECLARE @try int = 1;

WHILE @try <= 3
BEGIN
    BEGIN TRY
        EXEC dbo.Transfer @From = 1001, @To = 1002, @Amount = 100;
        BREAK;                                  -- получилось
    END TRY
    BEGIN CATCH
        IF ERROR_NUMBER() <> 1205 OR @try = 3 THROW;
        SET @try += 1;
        WAITFOR DELAY '00:00:01';
    END CATCH;
END;

SELECT @try AS Attempts;` },
        { h: 'Что случилось: отчёты о взаимоблокировках', noRun: true,
          sql: `SELECT CAST(event_data AS xml) AS DeadlockReport
FROM sys.fn_xe_file_target_read_file(N'system_health*.xel', NULL, NULL, NULL)
WHERE object_name = N'xml_deadlock_report';`,
          note: 'Сеанс <code>system_health</code> включён всегда. Щёлкните по XML в SSMS: видно, кто что держал и чего ждал.' }
      ],
      see: ['lock-modes', 'lock-timeout', 'find-blocker', 'transaction-template', 'err-1205'], lesson: 'm24l4',
      link: R + 'sql-server-deadlocks-guide'
    },
    {
      id: 'lock-timeout', cat: 'transactions', order: 19, title: 'SET LOCK_TIMEOUT', aka: ['сколько ждать блокировку', '1222', 'не ждать', '@@LOCK_TIMEOUT'],
      short: 'Сколько миллисекунд ждать чужую блокировку',
      syntax: `SET LOCK_TIMEOUT миллисекунды;
SELECT @@LOCK_TIMEOUT;`,
      params: [
        ['-1', 'ждать бесконечно. По умолчанию'],
        ['0', 'не ждать совсем'],
        ['5000', 'через 5 секунд — ошибка 1222']
      ],
      body: '<p>Ошибка 1222 отменяет команду, но не транзакцию: её нужно откатить самим. С <code>XACT_ABORT ON</code> она откатится сама.</p><p>Это не тайм-аут программы: тот считает всё время выполнения и называется <code>CommandTimeout</code>.</p>',
      examples: [
        { h: 'Посмотреть и поменять',
          sql: `SELECT @@LOCK_TIMEOUT AS DefaultMs;
SET LOCK_TIMEOUT 5000;
SELECT @@LOCK_TIMEOUT AS NowMs;` },
        { h: 'Осторожно изменить рабочую таблицу', write: true,
          sql: `SET LOCK_TIMEOUT 3000;
ALTER TABLE dbo.Clients ADD Rating tinyint NULL;
GO
SELECT TOP (2) ClientID, LastName, Rating FROM dbo.Clients;`,
          note: 'Если таблицу кто-то держит, через 3 секунды будет ошибка. Без этого ваш <code>ALTER</code> встал бы в очередь, а за ним — все остальные.' }
      ],
      see: ['find-blocker', 'deadlock', 'lock-hints', 'err-1222'], lesson: 'm24l2',
      link: S + 'set-lock-timeout-transact-sql'
    },
    {
      id: 'sp-getapplock', cat: 'transactions', order: 20, title: 'sp_getapplock', aka: ['своя блокировка', 'только один запуск', 'не запускать дважды', 'мьютекс'],
      short: 'Блокировка с произвольным именем: чтобы процедуру не запустили дважды одновременно',
      syntax: `EXEC @r = sp_getapplock
    @Resource = N'имя',
    @LockMode = 'Exclusive',
    @LockOwner = 'Transaction' | 'Session',
    @LockTimeout = миллисекунды;

EXEC sp_releaseapplock @Resource = N'имя', @LockOwner = '…';`,
      params: [
        ['@Resource', 'любое имя, до 255 символов'],
        ['@LockMode', '<code>Shared</code>, <code>Update</code>, <code>Exclusive</code>, <code>IntentShared</code>, <code>IntentExclusive</code>'],
        ['@LockOwner', '<code>Transaction</code> — снимется вместе с транзакцией (по умолчанию), <code>Session</code> — с соединением'],
        ['@LockTimeout', '0 — не ждать, −1 — ждать сколько угодно']
      ],
      body: '<p>Ответ: 0 — взяли сразу, 1 — взяли, подождав, −1 — не дождались, −3 — жертва взаимоблокировки, −999 — ошибка в параметрах. Отрицательное число — это не ошибка SQL, поэтому проверяйте его сами.</p>',
      examples: [
        { h: 'Закрытие дня — только в одном экземпляре', write: true,
          sql: `BEGIN TRAN;

DECLARE @r int;
EXEC @r = sp_getapplock @Resource = N'CloseDay', @LockMode = 'Exclusive', @LockTimeout = 0;

IF @r < 0
BEGIN
    ROLLBACK;
    THROW 50030, N'Закрытие дня уже выполняется', 1;
END;

PRINT CONCAT(N'Блокировка получена, ответ: ', @r);
-- здесь сама работа
COMMIT;          -- блокировка снимется сама` },
        { h: 'На весь сеанс, без транзакции', write: true,
          sql: `EXEC sp_getapplock @Resource = N'NightLoad', @LockMode = 'Exclusive', @LockOwner = 'Session', @LockTimeout = 60000;

PRINT N'Шаг 1';
PRINT N'Шаг 2';

EXEC sp_releaseapplock @Resource = N'NightLoad', @LockOwner = 'Session';` }
      ],
      see: ['lock-modes', 'lock-hints', 'begin-transaction'], lesson: 'm24l2',
      link: R + 'system-stored-procedures/sp-getapplock-transact-sql'
    },
    {
      id: 'optimistic-concurrency', cat: 'transactions', order: 21, title: 'Оптимистичная блокировка', aka: ['двое редактируют одну запись', 'потерянное обновление', 'rowversion', 'версия строки'],
      short: 'Проверить при сохранении, не изменил ли строку кто-то другой',
      syntax: `-- при открытии карточки запомнили Ver
UPDATE таблица
SET …
WHERE ключ = @ключ AND Ver = @Ver;

IF @@ROWCOUNT = 0
    -- строку уже изменили или удалили`,
      body: '<p>Два сотрудника открыли карточку клиента. Первый сохранил, второй сохранил через минуту — и затёр работу первого. Держать строку заблокированной, пока открыто окно, нельзя: человек может уйти на обед.</p><p>Решение — столбец <code>rowversion</code>: он меняется при каждом изменении строки. При сохранении сравнивают его с запомненным.</p>',
      examples: [
        { h: 'Второй сотрудник узнаёт о чужом изменении', write: true,
          sql: `CREATE TABLE Tariffs (Code varchar(10) PRIMARY KEY, Price decimal(10, 2) NOT NULL, Ver rowversion);
INSERT INTO Tariffs (Code, Price) VALUES ('CARD', 300);

DECLARE @Ver binary(8);
SELECT @Ver = Ver FROM Tariffs WHERE Code = 'CARD';       -- открыли карточку

UPDATE Tariffs SET Price = 350 WHERE Code = 'CARD';       -- тем временем коллега

UPDATE Tariffs SET Price = 310 WHERE Code = 'CARD' AND Ver = @Ver;
IF @@ROWCOUNT = 0 PRINT N'Запись изменил другой сотрудник. Обновите карточку.';

SELECT Code, Price FROM Tariffs;` },
        { h: 'Процедура сохранения карточки', write: true,
          sql: `CREATE TABLE Cards (CardID int PRIMARY KEY, Holder nvarchar(50) NOT NULL, Ver rowversion);
INSERT INTO Cards (CardID, Holder) VALUES (1, N'Асанов');
GO
CREATE PROCEDURE dbo.SaveCard @CardID int, @Holder nvarchar(50), @Ver binary(8) AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.Cards SET Holder = @Holder WHERE CardID = @CardID AND Ver = @Ver;
    IF @@ROWCOUNT = 0 THROW 50060, N'Карточку уже изменили. Обновите данные.', 1;
END;
GO
DECLARE @v binary(8) = (SELECT Ver FROM Cards WHERE CardID = 1);

EXEC dbo.SaveCard 1, N'Асанов Б.', @v;          -- версия совпала
BEGIN TRY
    EXEC dbo.SaveCard 1, N'Асанова', @v;        -- версия уже старая
END TRY
BEGIN CATCH
    PRINT ERROR_MESSAGE();
END CATCH;

SELECT CardID, Holder FROM Cards;` }
      ],
      tips: ['Нет столбца версии — можно сравнить старые значения всех полей в <code>WHERE</code>, но это длиннее и ломается на <code>NULL</code>.'],
      see: ['rowversion', 'snapshot-isolation', 'update', 'rowcount'], lesson: 'm24l4',
      link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/rowversion-transact-sql'
    },
    {
      id: 'find-blocker', cat: 'transactions', order: 22, title: 'Найти, кто блокирует', aka: ['запрос висит', 'кто держит таблицу', 'blocking_session_id', 'KILL', 'sp_who2'],
      short: 'Запрос ждёт: чей сеанс мешает и что с ним делать',
      syntax: `SELECT session_id, blocking_session_id, wait_type, wait_time, wait_resource
FROM sys.dm_exec_requests
WHERE blocking_session_id <> 0;

KILL номер_сеанса;`,
      body: '<p>Порядок действий:</p><ol><li>Найдите ждущих и того, кого ждут.</li><li>Идите по цепочке до «корня» — сеанса, который сам никого не ждёт. Часто он вообще ничего не делает: открыл транзакцию и забыл.</li><li>Посмотрите, кто это и какой запрос выполнял последним. Лучше попросить завершить работу.</li><li><code>KILL</code> — крайняя мера: транзакция откатится, и это тоже может занять время.</li></ol><p>Нужно право <code>VIEW SERVER STATE</code>, с версии 2022 — <code>VIEW SERVER PERFORMANCE STATE</code>.</p>',
      examples: [
        { h: 'Кто кого ждёт и что выполняет',
          sql: `SELECT r.session_id, r.blocking_session_id, r.wait_type, r.wait_time / 1000 AS WaitSec,
       s.login_name, s.host_name, s.program_name, t.text AS SqlText
FROM sys.dm_exec_requests AS r
JOIN sys.dm_exec_sessions AS s ON s.session_id = r.session_id
CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) AS t
WHERE r.blocking_session_id <> 0
ORDER BY r.wait_time DESC;`,
          note: 'На учебном сервере всегда есть такая очередь: 63 ждёт 61, а 61 ждёт 58. Самого 58 в списке нет — он ничего не выполняет.' },
        { h: 'Корень: спит с открытой транзакцией',
          sql: `SELECT s.session_id, s.login_name, s.host_name, s.status, s.open_transaction_count,
       s.last_request_end_time, t.text AS LastSql
FROM sys.dm_exec_sessions AS s
JOIN sys.dm_exec_connections AS c ON c.session_id = s.session_id
CROSS APPLY sys.dm_exec_sql_text(c.most_recent_sql_handle) AS t
WHERE s.open_transaction_count > 0
ORDER BY s.last_request_end_time;`,
          note: 'Вот и причина: сеанс 58 начал транзакцию, изменил заказ и уснул.' },
        { h: 'Крайняя мера', write: true,
          sql: `KILL 58;

SELECT session_id, blocking_session_id
FROM sys.dm_exec_requests
WHERE blocking_session_id <> 0;`,
          note: 'Транзакция сеанса 58 отменена, очередь рассосалась.' }
      ],
      tips: ['Перед <code>KILL</code> посмотрите <code>KILL номер WITH STATUSONLY</code>: если сеанс уже откатывается, там видно, сколько осталось.', 'Системные сеансы не трогайте: у них <code>is_user_process = 0</code> в <code>sys.dm_exec_sessions</code>.'],
      see: ['recipe-blocking', 'lock-modes', 'lock-timeout', 'deadlock'], lesson: 'm24l2',
      link: R + 'system-dynamic-management-objects/sys-dm-exec-requests-transact-sql'
    },
    {
      id: 'optimized-locking', cat: 'transactions', order: 23, title: 'OPTIMIZED_LOCKING', aka: ['оптимизированная блокировка', 'меньше блокировок', 'TID'],
      short: 'Новый способ блокировок: меньше памяти и меньше ожиданий',
      syntax: `ALTER DATABASE база SET ACCELERATED_DATABASE_RECOVERY = ON;
ALTER DATABASE база SET OPTIMIZED_LOCKING = ON;`,
      body: '<p>Строки и страницы освобождаются сразу после изменения, а до конца транзакции держится одна блокировка с её номером. Поэтому эскалация почти не случается, а два <code>UPDATE</code> разных строк реже мешают друг другу.</p><p>Сначала включают ускоренное восстановление (ADR). Наибольшая польза — вместе с RCSI. В SQL Server 2025 по умолчанию выключено, в Azure SQL Database включено всегда.</p>',
      examples: [
        { h: 'Включено ли', noRun: true,
          sql: `SELECT name, is_accelerated_database_recovery_on, is_read_committed_snapshot_on, is_optimized_locking_on
FROM sys.databases
WHERE name = DB_NAME();` },
        { h: 'Включить у базы', noRun: true,
          sql: `USE master;
ALTER DATABASE Bank SET ACCELERATED_DATABASE_RECOVERY = ON WITH ROLLBACK IMMEDIATE;
ALTER DATABASE Bank SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;
ALTER DATABASE Bank SET OPTIMIZED_LOCKING = ON WITH ROLLBACK IMMEDIATE;` }
      ],
      see: ['lock-escalation', 'read-committed-snapshot', 'lock-modes'], lesson: 'm24l2', since: '2025',
      link: R + 'performance/optimized-locking'
    }
  ]);
})();
