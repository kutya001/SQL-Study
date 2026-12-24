/* Справочник: язык T-SQL — переменные, условия, циклы, ошибки, курсоры, динамический SQL, настройки SET, операторы. Формат — _docs.js.
   Проверка: node tools/validate-docs.js tsql */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/', S = 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/',
    F = 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/', P = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/system-stored-procedures/';
  var ERRLOG = `CREATE TABLE ErrorLog (LogID int IDENTITY(1, 1) PRIMARY KEY, ErrNo int, ErrText nvarchar(2048), ProcName nvarchar(128), LineNum int);`;

  DOCS.add([
    /* ---------- Переменные и блоки ---------- */
    {
      id: 'declare', cat: 'tsql', order: 1, title: 'DECLARE', aka: ['объявить переменную', 'переменная', '@переменная', 'local variable'],
      short: 'Объявляет переменную, в которой можно хранить значение',
      syntax: `DECLARE @имя тип [= значение]
     [, @имя2 тип [= значение]];

DECLARE @таблица TABLE (столбец тип, …);`,
      params: [
        ['@имя', 'всегда начинается с <code>@</code>. Регистр букв не важен, если у сервера правила сравнения без учёта регистра'],
        ['тип', 'любой, кроме <code>text</code>, <code>ntext</code>, <code>image</code>. Длину строки указывайте: просто <code>nvarchar</code> — это один символ'],
        ['= значение', 'без него в переменной <code>NULL</code>']
      ],
      body: '<p>Переменная живёт до конца пакета (до <code>GO</code>) или процедуры. Имя таблицы или столбца в переменную подставить нельзя: <code>FROM @t</code> работает только с табличной переменной.</p>',
      examples: [
        { h: 'Параметры отчёта в начале скрипта',
          sql: `DECLARE @City nvarchar(50) = N'Ош', @From date = '20240101';

SELECT ClientID, LastName, RegistrationDate
FROM Clients
WHERE City = @City AND RegistrationDate >= @From
ORDER BY RegistrationDate;` },
        { h: 'Забыли длину строки',
          sql: `DECLARE @short nvarchar = N'Бишкек', @ok nvarchar(50) = N'Бишкек';

SELECT @short AS WithoutLength, @ok AS WithLength;`,
          note: 'Без длины сохранилась одна буква, и сервер не предупредил.' }
      ],
      tips: ['Давайте переменной тот же тип, что у столбца, с которым сравниваете: иначе сервер будет преобразовывать весь столбец и не сможет использовать индекс.', 'Инициализация <code>@c int = @a + 1</code> не видит переменную, объявленную в этой же команде <code>DECLARE</code>. Разделите на две.'],
      see: ['set-variable', 'table-variables', 'batches-scope', 'go'], lesson: 'm21l1',
      link: L + 'declare-local-variable-transact-sql'
    },
    {
      id: 'set-variable', cat: 'tsql', order: 2, title: 'SET и SELECT для переменных', aka: ['присвоить значение', 'записать в переменную', 'SELECT @x ='],
      short: 'Два способа положить значение в переменную и чем они отличаются',
      syntax: `SET @x = выражение;
SET @x = (SELECT … );            -- подзапрос вернёт одно значение

SELECT @a = столбец1, @b = столбец2
FROM таблица
WHERE …;`,
      body: '<table><tr><th></th><th>SET</th><th>SELECT</th></tr><tr><td>Сколько переменных</td><td>одна</td><td>несколько сразу</td></tr><tr><td>Запрос вернул несколько строк</td><td>ошибка 512</td><td>молча останется значение последней прочитанной строки</td></tr><tr><td>Запрос не вернул строк</td><td>переменная станет NULL</td><td>переменная сохранит прежнее значение</td></tr></table>',
      examples: [
        { h: 'Когда строк нет',
          sql: `DECLARE @a nvarchar(50) = N'было', @b nvarchar(50) = N'было';

SET @a = (SELECT City FROM Clients WHERE ClientID = -1);
SELECT @b = City FROM Clients WHERE ClientID = -1;

SELECT @a AS BySet, @b AS BySelect;`,
          note: 'После <code>SELECT</code> осталось старое значение. В цикле это частая причина неверных расчётов.' },
        { h: 'Несколько значений одной строкой',
          sql: `DECLARE @Cnt int, @Total decimal(18, 2);

SELECT @Cnt = COUNT(*), @Total = SUM(Balance)
FROM Accounts
WHERE Currency = 'KGS';

PRINT CONCAT(N'Счетов: ', @Cnt, N', всего: ', @Total);` }
      ],
      tips: ['Одно значение из таблицы берите через <code>SET</code>: он сразу покажет, если строк оказалось больше одной.', 'Склейка строк через <code>SELECT @s = @s + …</code> с <code>ORDER BY</code> может дать неверный результат. Для этого есть <code>STRING_AGG</code>.'],
      see: ['declare', 'compound-assignment', 'list-in-string', 'err-512'], lesson: 'm21l1',
      link: L + 'set-local-variable-transact-sql'
    },
    {
      id: 'if-else', cat: 'tsql', order: 3, title: 'IF … ELSE', aka: ['условие', 'если', 'иначе', 'ветвление', 'IF EXISTS'],
      short: 'Выполняет одну команду или другую в зависимости от условия',
      syntax: `IF условие
    команда | BEGIN … END
[ELSE
    команда | BEGIN … END]`,
      params: [
        ['условие', 'сравнение, <code>EXISTS (…)</code>, <code>IS NULL</code>, <code>AND</code> / <code>OR</code>. Если результат неизвестен (<code>NULL</code>), выполнится ELSE'],
        ['BEGIN … END', 'нужны, когда команд больше одной']
      ],
      body: '<p><code>IF</code> управляет ходом скрипта. Выбрать значение внутри запроса — это <code>CASE</code> или <code>IIF</code>.</p>',
      examples: [
        { h: 'Несколько вариантов',
          sql: `DECLARE @Overdue int = (SELECT COUNT(*) FROM Loans WHERE DaysOverdue > 0);

IF @Overdue = 0
    PRINT N'Просрочки нет';
ELSE IF @Overdue < 5
    PRINT N'Просрочек немного';
ELSE
BEGIN
    PRINT CONCAT(N'Просроченных кредитов: ', @Overdue);
    SELECT LoanID, DaysOverdue FROM Loans WHERE DaysOverdue > 0 ORDER BY DaysOverdue DESC;
END;` },
        { h: 'Проверить, есть ли строка',
          sql: `IF EXISTS (SELECT 1 FROM Clients WHERE Phone = '+996999418514')
    PRINT N'Такой телефон уже есть';
ELSE
    PRINT N'Можно добавлять';` }
      ],
      tips: ['Без <code>BEGIN … END</code> к <code>IF</code> относится только одна следующая команда. Вторая выполнится всегда, как бы красиво ни стоял отступ.', '<code>EXISTS</code> быстрее, чем <code>COUNT(*) &gt; 0</code>: он останавливается на первой строке.'],
      see: ['begin-end', 'while', 'case'], lesson: 'm21l1',
      link: L + 'if-else-transact-sql'
    },
    {
      id: 'begin-end', cat: 'tsql', order: 4, title: 'BEGIN … END', aka: ['блок', 'скобки для команд', 'несколько команд'],
      short: 'Объединяет несколько команд в одну',
      syntax: `BEGIN
    команда1;
    команда2;
END`,
      body: '<p>Нужен после <code>IF</code>, <code>ELSE</code>, <code>WHILE</code> и в теле некоторых функций. Блоки можно вкладывать друг в друга.</p><p>Это не транзакция: <code>BEGIN</code> и <code>BEGIN TRAN</code> — разные команды. И не граница видимости: переменная, объявленная внутри блока, доступна и после <code>END</code>.</p>',
      examples: [
        { h: 'Переменная видна после блока',
          sql: `IF 1 = 1
BEGIN
    DECLARE @msg nvarchar(50) = N'объявлена внутри';
    PRINT N'Блок выполнен';
END;

PRINT @msg;` },
        { h: 'Что бывает без блока',
          sql: `IF 1 = 0
    PRINT N'Первая команда';
    PRINT N'Вторая команда';`,
          note: 'Условие ложно, но вторая строка напечаталась: к <code>IF</code> она не относится.' }
      ],
      see: ['if-else', 'while', 'begin-transaction'], lesson: 'm21l1',
      link: L + 'begin-end-transact-sql'
    },
    {
      id: 'while', cat: 'tsql', order: 5, title: 'WHILE', aka: ['цикл', 'повторять пока', 'FOR', 'loop'],
      short: 'Повторяет команды, пока условие верно',
      syntax: `WHILE условие
BEGIN
    команды;
    [BREAK;]
    [CONTINUE;]
END;`,
      params: [
        ['условие', 'проверяется перед каждым повтором. Сразу ложно — цикл не выполнится ни разу']
      ],
      body: '<p>Цикла <code>FOR</code> в T-SQL нет. Счётчик увеличивают сами, внутри цикла: забудете — цикл не остановится.</p><p>Обрабатывать строки таблицы по одной почти всегда медленнее, чем одной командой <code>UPDATE</code> или <code>INSERT … SELECT</code>. Цикл хорош для порций, повторных попыток и календаря.</p>',
      examples: [
        { h: 'Календарь на неделю', write: true,
          sql: `DECLARE @days TABLE (D date PRIMARY KEY, DayName nvarchar(20));
DECLARE @d date = '20261102';

SET LANGUAGE Russian;
WHILE @d < '20261109'
BEGIN
    INSERT INTO @days VALUES (@d, DATENAME(weekday, @d));
    SET @d = DATEADD(day, 1, @d);
END;

SELECT * FROM @days;` },
        { h: 'То же самое без цикла',
          sql: `SELECT DATEADD(day, value, CAST('20261102' AS date)) AS D
FROM GENERATE_SERIES(0, 6);`,
          note: '<code>GENERATE_SERIES</code> есть с версии 2022.' }
      ],
      tips: ['Перед запуском найдите строку, которая меняет условие. Нет её — цикл бесконечный.', 'Внутри долгого цикла поставьте <code>SET NOCOUNT ON</code>: тысячи сообщений о строках замедляют работу.'],
      see: ['break-continue', 'batch-load', 'cursor', 'waitfor'], lesson: 'm21l1',
      link: L + 'while-transact-sql'
    },
    {
      id: 'break-continue', cat: 'tsql', order: 6, title: 'BREAK и CONTINUE', aka: ['выйти из цикла', 'пропустить шаг', 'прервать цикл'],
      short: 'BREAK выходит из цикла, CONTINUE сразу переходит к следующему повтору',
      syntax: `WHILE условие
BEGIN
    IF условие_выхода BREAK;
    IF условие_пропуска CONTINUE;
    …
END;`,
      body: '<p>Обе команды действуют только на ближайший цикл. Из вложенного цикла <code>BREAK</code> выйдет на один уровень.</p>',
      examples: [
        { h: 'Рабочие дни, не больше трёх',
          sql: `DECLARE @d date = '20261106', @n int = 0;

WHILE 1 = 1
BEGIN
    SET @d = DATEADD(day, 1, @d);
    IF DATEDIFF(day, '19000101', @d) % 7 IN (5, 6) CONTINUE;   -- суббота и воскресенье

    SET @n += 1;
    PRINT CONCAT(@n, N': ', CONVERT(varchar(10), @d, 104));
    IF @n = 3 BREAK;
END;` },
        { h: 'BREAK выходит только из своего цикла',
          sql: `DECLARE @a int = 0, @b int;

WHILE @a < 3
BEGIN
    SET @a += 1;
    SET @b = 0;
    WHILE 1 = 1
    BEGIN
        SET @b += 1;
        IF @b = 2 BREAK;
    END;
    PRINT CONCAT('a = ', @a, ', b = ', @b);
END;` }
      ],
      tips: ['Меняйте счётчик до <code>CONTINUE</code>. Иначе команда перескочит через увеличение, и цикл зависнет.'],
      see: ['while', 'goto', 'return'], lesson: 'm21l1',
      link: L + 'break-transact-sql'
    },
    {
      id: 'goto', cat: 'tsql', order: 7, title: 'GOTO', aka: ['перейти к метке', 'метка', 'прыжок'],
      short: 'Переходит к метке в этом же пакете или процедуре',
      syntax: `GOTO метка;
…
метка:
    команды;`,
      body: '<p>Перейти внутрь блока <code>TRY</code> или <code>CATCH</code> нельзя, выйти из них — можно. Перейти из одного пакета в другой нельзя.</p><p>Встречается в старых процедурах для обработки ошибок. В новом коде пишите <code>TRY … CATCH</code>, <code>RETURN</code> или <code>BREAK</code>: порядок действий читается сверху вниз.</p>',
      examples: [
        { h: 'Старый стиль: переход к ошибке',
          sql: `DECLARE @Amount decimal(18, 2) = -50;

IF @Amount <= 0 GOTO BadAmount;
PRINT N'Сумма принята';
RETURN;

BadAmount:
PRINT N'Сумма должна быть больше нуля';` },
        { h: 'То же самое без GOTO',
          sql: `DECLARE @Amount decimal(18, 2) = -50;

IF @Amount <= 0
BEGIN
    PRINT N'Сумма должна быть больше нуля';
    RETURN;
END;

PRINT N'Сумма принята';` }
      ],
      see: ['try-catch', 'return', 'break-continue'], lesson: 'm21l1',
      link: L + 'goto-transact-sql'
    },
    {
      id: 'return', cat: 'tsql', order: 8, title: 'RETURN', aka: ['выйти из процедуры', 'завершить скрипт', 'код возврата'],
      short: 'Сразу заканчивает процедуру, функцию или пакет',
      syntax: `RETURN;
RETURN целое_число;      -- в процедуре
RETURN выражение;        -- в скалярной функции`,
      body: '<p>Команды после <code>RETURN</code> не выполняются. В обычном скрипте он прерывает только текущий пакет: после <code>GO</code> работа продолжится.</p><p>Процедура возвращает целое число: 0 — всё хорошо, другое — код проблемы. Данные так не возвращают: для них есть <code>OUTPUT</code> и <code>SELECT</code>.</p>',
      examples: [
        { h: 'Выйти, если нечего делать',
          sql: `IF NOT EXISTS (SELECT 1 FROM Loans WHERE Status = N'На проверке')
BEGIN
    PRINT N'Заявок на проверке нет';
    RETURN;
END;

PRINT N'Эта строка не напечатается';
GO
PRINT N'А следующий пакет выполнится';` },
        { h: 'Код возврата процедуры', write: true,
          setup: `CREATE PROCEDURE dbo.CheckClient @ClientID int AS
IF NOT EXISTS (SELECT 1 FROM Clients WHERE ClientID = @ClientID) RETURN 1;
RETURN 0;`,
          sql: `DECLARE @r int;
EXEC @r = dbo.CheckClient @ClientID = 9999;
SELECT @r AS ReturnCode;` }
      ],
      see: ['procedure-return', 'break-continue', 'throw'], lesson: 'm21l1',
      link: L + 'return-transact-sql'
    },
    {
      id: 'print', cat: 'tsql', order: 9, title: 'PRINT', aka: ['вывести сообщение', 'напечатать', 'отладка'],
      short: 'Показывает текст на вкладке «Сообщения»',
      syntax: `PRINT строка | @переменная | выражение;`,
      params: [
        ['длина', 'до 8000 символов обычной строки или 4000 символов с буквой N. Остальное отрежется']
      ],
      body: '<p>Нужен, чтобы следить за ходом скрипта. Чтобы склеить текст с числом, берите <code>CONCAT</code>: с плюсом сервер попробует превратить текст в число (ошибка 245).</p><p>Сообщения приходят не сразу, а пачкой, часто уже после окончания. Нужно немедленно — <code>RAISERROR(N\'текст\', 0, 1) WITH NOWAIT</code>.</p>',
      examples: [
        { h: 'Ход выполнения',
          sql: `DECLARE @n int = (SELECT COUNT(*) FROM Transactions);

PRINT CONCAT(N'Операций: ', @n, N', проверено: ', CONVERT(varchar(10), GETDATE(), 104));
RAISERROR(N'Шаг %d из %d', 0, 1, 1, 3) WITH NOWAIT;` },
        { h: 'Текст с числом: плюс и CONCAT', expectError: true,
          sql: `PRINT CONCAT(N'Филиалов: ', 8);
PRINT N'Филиалов: ' + CAST(8 AS nvarchar(10));
PRINT N'Филиалов: ' + 8;`,
          note: 'Последняя строка — ошибка 245: сервер пытается превратить в число слово «Филиалов».' }
      ],
      tips: ['Длинный динамический SQL печатайте частями: <code>PRINT SUBSTRING(@sql, 1, 4000)</code>.'],
      see: ['raiserror', 'dynamic-sql', 'concat-operator', 'err-245'], lesson: 'm21l1',
      link: L + 'print-transact-sql'
    },
    {
      id: 'waitfor', cat: 'tsql', order: 10, title: 'WAITFOR', aka: ['пауза', 'подождать', 'sleep', 'задержка', 'DELAY'],
      short: 'Приостанавливает скрипт на время или до указанного часа',
      syntax: `WAITFOR DELAY 'чч:мм:сс';
WAITFOR TIME 'чч:мм:сс';`,
      params: [
        ['DELAY', 'сколько ждать, не больше 24 часов. <code>\'00:00:05\'</code> — пять секунд, а <code>\'00:05\'</code> — пять минут'],
        ['TIME', 'до какого времени ждать. Дату указать нельзя']
      ],
      body: '<p>Соединение всё это время занято. Если открыта транзакция, её блокировки тоже держатся, поэтому внутри транзакции не ждите.</p>',
      examples: [
        { h: 'Пауза между порциями',
          sql: `DECLARE @i int = 0, @start datetime2(0) = SYSDATETIME();

WHILE @i < 3
BEGIN
    SET @i += 1;
    WAITFOR DELAY '00:00:10';
END;

SELECT DATEDIFF(second, @start, SYSDATETIME()) AS SecondsPassed;`,
          note: 'В курсе часы просто переводятся вперёд, ждать не придётся.' },
        { h: 'Подождать до 23:00',
          sql: `WAITFOR TIME '23:00:00';
SELECT CONVERT(varchar(8), SYSDATETIME(), 108) AS TimeNow;` }
      ],
      tips: ['Запускать что-то каждую ночь лучше заданием SQL Server Agent, а не скриптом, который ждёт до утра.'],
      see: ['while', 'batch-load', 'deadlock'], lesson: 'm21l1',
      link: L + 'waitfor-transact-sql'
    },
    /* ---------- Ошибки ---------- */
    {
      id: 'try-catch', cat: 'tsql', order: 11, title: 'TRY … CATCH', aka: ['обработка ошибок', 'поймать ошибку', 'исключение', 'BEGIN TRY'],
      short: 'Если в блоке TRY случилась ошибка, управление переходит в CATCH',
      syntax: `BEGIN TRY
    команды;
END TRY
BEGIN CATCH
    что делать при ошибке;
    THROW;        -- передать ошибку дальше
END CATCH;`,
      params: [
        ['TRY', 'после ошибки остальные команды блока пропускаются'],
        ['CATCH', 'выполняется только при ошибке. Стоит сразу после END TRY, без GO между ними'],
        ['THROW', 'без параметров повторяет пойманную ошибку, чтобы её увидела программа']
      ],
      body: '<p>Ловятся ошибки с серьёзностью больше 10, которые не обрывают соединение. Не ловятся:</p><ul><li>синтаксические ошибки в этом же пакете;</li><li>обращение к несуществующей таблице в этом же пакете (если она внутри вызванной процедуры — ловится);</li><li>предупреждения;</li><li>обрыв соединения и <code>KILL</code>.</li></ul>',
      examples: [
        { h: 'Записать ошибку в журнал', write: true, setup: ERRLOG,
          sql: `BEGIN TRY
    INSERT INTO Branches (BranchID, BranchName, City, Address, OpenDate)
    VALUES (1, N'Новый', N'Бишкек', N'ул. Токтогула, 5', '20261102');
    PRINT N'Добавлено';
END TRY
BEGIN CATCH
    INSERT INTO ErrorLog (ErrNo, ErrText, LineNum)
    VALUES (ERROR_NUMBER(), ERROR_MESSAGE(), ERROR_LINE());
END CATCH;

SELECT * FROM ErrorLog;` },
        { h: 'Вместе с транзакцией', write: true, expectError: true,
          sql: `BEGIN TRY
    BEGIN TRAN;
    UPDATE Accounts SET Balance = Balance - 1000 WHERE AccountID = 1001;
    UPDATE Accounts SET ClientID = 99999 WHERE AccountID = 1002;   -- такого клиента нет
    COMMIT;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK;
    PRINT N'Обе команды отменены';
    THROW;
END CATCH;` }
      ],
      tips: ['Пустой <code>CATCH</code> прячет ошибку: программа будет думать, что всё получилось. Всегда заканчивайте <code>THROW</code> или записью в журнал.', 'Первым делом в <code>CATCH</code> откатите транзакцию, потом пишите журнал: иначе откат сотрёт и запись.'],
      see: ['throw', 'error-functions', 'xact-state', 'transaction-template'], lesson: 'm21l2',
      link: L + 'try-catch-transact-sql'
    },
    {
      id: 'throw', cat: 'tsql', order: 12, title: 'THROW', aka: ['вызвать ошибку', 'своя ошибка', 'исключение', 'прервать с ошибкой'],
      short: 'Вызывает ошибку или передаёт дальше пойманную',
      syntax: `THROW номер, N'сообщение', состояние;

THROW;     -- только внутри CATCH`,
      params: [
        ['номер', 'от 50000 до 2147483647. Меньшие заняты самим сервером'],
        ['сообщение', 'строка или переменная, до 2048 символов. Знак процента пишут дважды: <code>%%</code>'],
        ['состояние', 'число от 0 до 255: по нему ищут место в коде, если ошибка вызывается из нескольких мест']
      ],
      body: '<table><tr><th></th><th>THROW</th><th>RAISERROR</th></tr><tr><td>Прерывает пакет</td><td>да</td><td>нет</td></tr><tr><td>Подчиняется XACT_ABORT</td><td>да</td><td>нет</td></tr><tr><td>Серьёзность</td><td>всегда 16</td><td>задаёте вы</td></tr><tr><td>Подстановка %s, %d</td><td>нет</td><td>да</td></tr></table><p>Команда перед <code>THROW</code> должна заканчиваться точкой с запятой.</p>',
      examples: [
        { h: 'Проверка параметра', expectError: true,
          sql: `DECLARE @Amount decimal(18, 2) = -100;

IF @Amount <= 0
    THROW 50001, N'Сумма должна быть больше нуля', 1;

PRINT N'Сюда не дойдёт';` },
        { h: 'Сообщение с подробностями', expectError: true,
          sql: `DECLARE @ClientID int = 777;
DECLARE @msg nvarchar(2048) = CONCAT(N'Клиент ', @ClientID, N' не найден');

IF NOT EXISTS (SELECT 1 FROM Clients WHERE ClientID = @ClientID)
    THROW 50002, @msg, 1;`,
          note: 'Выражение прямо в <code>THROW</code> написать нельзя, поэтому текст собран в переменной.' }
      ],
      tips: ['Составьте список своих номеров ошибок: программа сможет узнавать их по номеру, а не по тексту.'],
      see: ['raiserror', 'try-catch', 'set-xact-abort'], lesson: 'm21l2', since: '2012',
      link: L + 'throw-transact-sql'
    },
    {
      id: 'raiserror', cat: 'tsql', order: 13, title: 'RAISERROR', aka: ['вызвать ошибку', 'сообщение с параметрами', 'NOWAIT', 'предупреждение', 'sp_addmessage'],
      short: 'Показывает сообщение или вызывает ошибку заданной серьёзности',
      syntax: `RAISERROR (N'текст с %s и %d', серьёзность, состояние [, аргументы])
[WITH NOWAIT | LOG];`,
      params: [
        ['%s, %d', 'сюда подставятся аргументы: строка и целое число'],
        ['серьёзность', '0–10 — просто сообщение, 11–18 — ошибка (обычно 16), 19–25 — только для администратора и с WITH LOG'],
        ['WITH NOWAIT', 'показать сообщение сразу, не дожидаясь конца скрипта'],
        ['WITH LOG', 'записать в журнал ошибок сервера']
      ],
      body: '<p>Номер такой ошибки — 50000. Пакет она не прерывает: следующая команда выполнится. Внутри <code>TRY</code> при серьёзности от 11 управление переходит в <code>CATCH</code>.</p><p>Для новых скриптов Microsoft советует <code>THROW</code>. <code>RAISERROR</code> остаётся удобным ради <code>NOWAIT</code> и подстановки.</p>',
      examples: [
        { h: 'Сообщения о ходе работы',
          sql: `RAISERROR (N'Обработано %d из %d (%s)', 0, 1, 250, 1000, N'клиенты') WITH NOWAIT;
RAISERROR (N'Готово', 0, 1) WITH NOWAIT;` },
        { h: 'Ошибка не останавливает скрипт', expectError: true,
          sql: `RAISERROR (N'Не найден филиал %d', 16, 1, 99);
PRINT N'А эта строка всё равно выполнилась';` }
      ],
      tips: ['Команда пишется с одной «E» в середине: <code>RAISERROR</code>.', 'Числа с дробной частью подставить нельзя: сначала переведите в текст.'],
      see: ['throw', 'print', 'try-catch'], lesson: 'm21l2',
      link: L + 'raiserror-transact-sql'
    },
    {
      id: 'error-functions', cat: 'tsql', order: 14, title: 'ERROR_NUMBER, ERROR_MESSAGE и другие ERROR_*', aka: ['текст ошибки', 'номер ошибки', 'строка ошибки', 'CATCH', 'ERROR_LINE', 'ERROR_PROCEDURE', 'ERROR_SEVERITY', 'ERROR_STATE'],
      short: 'Подробности пойманной ошибки внутри CATCH',
      syntax: `ERROR_NUMBER()      -- номер
ERROR_MESSAGE()     -- текст
ERROR_LINE()        -- строка
ERROR_PROCEDURE()   -- процедура или триггер, NULL для обычного скрипта
ERROR_SEVERITY()    -- серьёзность
ERROR_STATE()       -- состояние`,
      params: [
        ['вне CATCH', 'все возвращают <code>NULL</code>'],
        ['вложенный CATCH', 'показывает свою ошибку, а не внешнюю'],
        ['ERROR_LINE()', 'строка считается от начала пакета или процедуры, а не файла']
      ],
      body: '<p>Работают в любом месте <code>CATCH</code> и в процедурах, которые вызваны из него.</p>',
      examples: [
        { h: 'Всё об ошибке',
          sql: `BEGIN TRY
    SELECT CAST(N'сто' AS int);
END TRY
BEGIN CATCH
    SELECT ERROR_NUMBER() AS ErrNo, ERROR_SEVERITY() AS Severity, ERROR_STATE() AS ErrState,
           ERROR_LINE() AS LineNum, ERROR_PROCEDURE() AS ProcName, ERROR_MESSAGE() AS ErrText;
END CATCH;` },
        { h: 'Разная реакция на разные ошибки', write: true,
          sql: `BEGIN TRY
    DELETE FROM Clients WHERE ClientID = 1;
END TRY
BEGIN CATCH
    IF ERROR_NUMBER() = 547
        PRINT N'У клиента есть счета или кредиты, удалять нельзя';
    ELSE
        THROW;
END CATCH;` },
      { h: 'Записать в журнал и передать дальше', write: true, expectError: true, setup: 'CREATE TABLE ErrorLog (Num int, Msg nvarchar(4000));', sql: `BEGIN TRY
    INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance)
    VALUES (1001, '1', 1, 'KGS', N'Текущий', '20260101', 0);
END TRY
BEGIN CATCH
    INSERT INTO ErrorLog VALUES (ERROR_NUMBER(), ERROR_MESSAGE());
    THROW;
END CATCH`, note: 'THROW без параметров повторяет исходную ошибку: программа о ней узнает.' }
      ],
      tips: ['Не заканчивайте <code>CATCH</code> молчанием: ошибка исчезнет, а программа решит, что всё получилось.', '<code>CATCH</code> не поймает опечатку в имени таблицы в том же пакете: такая ошибка возникает до начала выполнения.'],
      see: ['try-catch', 'throw', 'at-error', 'xact-state', 'formatmessage', 'err-547'], lesson: 'm21l2',
      link: F + 'error-message-transact-sql'
    },
    {
      id: 'at-error', cat: 'tsql', order: 15, title: '@@ERROR', aka: ['номер последней ошибки', 'проверка ошибки по-старому', 'проверка ошибки старым способом'],
      short: 'Номер ошибки предыдущей команды, 0 — если её не было',
      syntax: `@@ERROR`,
      body: '<p>Сбрасывается каждой следующей командой, даже <code>IF</code> и <code>PRINT</code>. Поэтому раньше после каждой команды значение сразу сохраняли в переменную. Сейчас вместо этого пишут <code>TRY … CATCH</code>, но в старых процедурах <code>@@ERROR</code> встречается часто.</p>',
      examples: [
        { h: 'Живёт одну команду', expectError: true,
          sql: `SELECT 1 / 0;
SELECT @@ERROR AS AfterError;
SELECT @@ERROR AS OneMoreTime;` },
        { h: 'Старая проверка и её замена', write: true, expectError: true,
          sql: `-- старый стиль
DECLARE @err int;
DELETE FROM Clients WHERE ClientID = 1;
SET @err = @@ERROR;
IF @err <> 0 PRINT CONCAT(N'Не удалено, ошибка ', @err);

-- новый стиль
BEGIN TRY
    DELETE FROM Clients WHERE ClientID = 1;
END TRY
BEGIN CATCH
    PRINT CONCAT(N'Не удалено, ошибка ', ERROR_NUMBER());
END CATCH;`,
          note: 'В старом варианте ошибка всё равно показана пользователю, в новом её перехватили.' }
      ],
      see: ['try-catch', 'error-functions', 'rowcount', 'err-547'], lesson: 'm21l2',
      link: F + 'error-transact-sql'
    },
    /* ---------- Курсоры ---------- */
    {
      id: 'cursor', cat: 'tsql', order: 16, title: 'DECLARE CURSOR', aka: ['курсор', 'перебрать строки', 'по одной строке', 'FAST_FORWARD'],
      short: 'Проходит по строкам запроса одной за другой',
      syntax: `DECLARE имя CURSOR LOCAL FAST_FORWARD FOR
    SELECT столбец1, столбец2 FROM … ORDER BY …;

OPEN имя;
FETCH NEXT FROM имя INTO @a, @b;
WHILE @@FETCH_STATUS = 0
BEGIN
    …работа с @a и @b…
    FETCH NEXT FROM имя INTO @a, @b;
END;
CLOSE имя;
DEALLOCATE имя;`,
      params: [
        ['LOCAL', 'виден только в этом пакете или процедуре. Пишите всегда'],
        ['FAST_FORWARD', 'только вперёд и только чтение. Самый быстрый'],
        ['STATIC', 'работает с копией строк, сделанной при открытии'],
        ['KEYSET, DYNAMIC', 'видят чужие изменения: частично или полностью'],
        ['SCROLL', 'можно ходить назад и к любой строке'],
        ['FOR UPDATE', 'разрешить менять текущую строку через WHERE CURRENT OF']
      ],
      body: '<p>Курсор оправдан, когда для каждой строки нужно выполнить отдельное действие: вызвать процедуру, отправить письмо, выполнить команду по каждой таблице. Посчитать, обновить или вставить строки обычным запросом проще и намного быстрее.</p>',
      examples: [
        { h: 'Команда для каждой таблицы',
          sql: `DECLARE @t sysname, @sql nvarchar(400);

DECLARE tables_cur CURSOR LOCAL FAST_FORWARD FOR
    SELECT TOP (4) name FROM sys.tables ORDER BY name;

OPEN tables_cur;
FETCH NEXT FROM tables_cur INTO @t;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @sql = N'SELECT ''' + @t + N''' AS TableName, COUNT(*) AS Cnt FROM ' + QUOTENAME(@t);
    EXEC (@sql);
    FETCH NEXT FROM tables_cur INTO @t;
END;
CLOSE tables_cur;
DEALLOCATE tables_cur;` },
        { h: 'Нарастающий итог — курсор не нужен',
          sql: `SELECT TransDate, Amount,
       SUM(Amount) OVER (ORDER BY TransDate, TransactionID ROWS UNBOUNDED PRECEDING) AS Running
FROM Transactions
WHERE AccountID = 1001
ORDER BY TransDate;`,
          note: 'Раньше для этого писали курсоры. Оконная функция делает то же одним запросом.' }
      ],
      tips: ['Не закрыли курсор и запустили скрипт ещё раз — ошибка 16915: такой курсор уже есть. С <code>LOCAL</code> её не будет.', 'Перед курсором спросите себя, нельзя ли сделать то же через <code>UPDATE … FROM</code>, <code>CASE</code> или оконную функцию.'],
      see: ['fetch', 'while', 'dynamic-sql', 'update-from', 'err-16915'], lesson: 'm21l3',
      link: L + 'declare-cursor-transact-sql'
    },
    {
      id: 'fetch', cat: 'tsql', order: 17, title: 'FETCH и @@FETCH_STATUS', aka: ['следующая строка курсора', 'FETCH NEXT', 'WHERE CURRENT OF', 'статус выборки'],
      short: 'Берёт строку из курсора и сообщает, получилось ли',
      syntax: `FETCH NEXT | PRIOR | FIRST | LAST | ABSOLUTE n | RELATIVE n
FROM курсор
INTO @a, @b;

@@FETCH_STATUS`,
      params: [
        ['NEXT', 'следующая строка. Остальные варианты — только для курсора SCROLL'],
        ['ABSOLUTE n', 'строка номер n от начала, при отрицательном n — от конца'],
        ['RELATIVE n', 'на n строк вперёд или назад от текущей'],
        ['INTO', 'переменных должно быть столько же, сколько столбцов в запросе курсора'],
        ['@@FETCH_STATUS', '0 — строка получена, −1 — строки кончились, −2 — строку успели удалить']
      ],
      body: '<p><code>@@FETCH_STATUS</code> — общий для всех курсоров сеанса. При вложенных курсорах проверяйте его сразу после своего <code>FETCH</code>.</p>',
      examples: [
        { h: 'Изменить текущую строку', write: true,
          sql: `DECLARE @id int, @salary decimal(18, 2);

DECLARE c CURSOR LOCAL FOR
    SELECT EmployeeID, Salary FROM Employees WHERE BranchID = 5
    FOR UPDATE OF Salary;

OPEN c;
FETCH NEXT FROM c INTO @id, @salary;
WHILE @@FETCH_STATUS = 0
BEGIN
    UPDATE Employees SET Salary = CEILING(@salary * 1.05 / 1000) * 1000 WHERE CURRENT OF c;
    FETCH NEXT FROM c INTO @id, @salary;
END;
CLOSE c;
DEALLOCATE c;

SELECT FullName, Salary FROM Employees WHERE BranchID = 5;`,
          note: 'Пример показывает приём. Здесь хватило бы одного <code>UPDATE</code>.' },
        { h: 'Прыжки по строкам',
          sql: `DECLARE c SCROLL CURSOR FOR SELECT BranchID, City FROM Branches ORDER BY BranchID;
OPEN c;
FETCH LAST FROM c;
FETCH ABSOLUTE 2 FROM c;
FETCH RELATIVE 3 FROM c;
CLOSE c;
DEALLOCATE c;` }
      ],
      tips: ['Забытый <code>FETCH</code> в конце цикла — бесконечный цикл по одной строке.'],
      see: ['cursor', 'while'], lesson: 'm21l3',
      link: L + 'fetch-transact-sql'
    },
    /* ---------- Вызов и динамический SQL ---------- */
    {
      id: 'execute', cat: 'tsql', order: 18, title: 'EXECUTE', aka: ['EXEC', 'запустить процедуру', 'выполнить строку', 'WITH RESULT SETS'],
      short: 'Запускает процедуру или выполняет текст команды',
      syntax: `[EXEC[UTE]] [@код =] процедура
    [@параметр = значение | @переменная [OUTPUT] | DEFAULT] [, …]
    [WITH RECOMPILE | RESULT SETS (…)];

EXEC (N'текст команды' + @строка);
EXEC (N'текст команды') AT связанный_сервер;`,
      params: [
        ['@код =', 'сюда попадёт число из RETURN процедуры'],
        ['@параметр =', 'передача по имени: порядок не важен. Начали по имени — дальше все по имени'],
        ['OUTPUT', 'процедура вернёт значение в эту переменную. Слово нужно и здесь, и в процедуре'],
        ['DEFAULT', 'взять значение по умолчанию'],
        ['WITH RESULT SETS', 'дать столбцам результата другие имена и типы']
      ],
      body: '<p>Слово <code>EXEC</code> можно не писать только в первой команде пакета. Значением параметра может быть константа или переменная, но не выражение: <code>EXEC p @a + 1</code> — ошибка.</p>',
      examples: [
        { h: 'Все способы передать параметры', write: true,
          setup: `CREATE PROCEDURE dbo.TopClients @City nvarchar(50) = N'Бишкек', @N int = 3 AS
SELECT TOP (@N) ClientID, LastName, City FROM Clients WHERE City = @City ORDER BY ClientID;`,
          sql: `EXEC dbo.TopClients;
EXEC dbo.TopClients N'Ош', 2;
EXEC dbo.TopClients @N = 1, @City = N'Нарын';` },
        { h: 'Выполнить собранный текст',
          sql: `DECLARE @t sysname = N'Loans';
EXEC (N'SELECT COUNT(*) AS Cnt FROM ' + @t);`,
          note: 'Если имя приходит извне, обязательно <code>QUOTENAME</code>, а лучше <code>sp_executesql</code>.' }
      ],
      tips: ['Передавайте параметры по имени: вызов не сломается, когда в процедуру добавят новый параметр.', 'Дату в параметр пишите строкой <code>\'20261102\'</code>. Выражение вроде <code>GETDATE()</code> сначала положите в переменную.'],
      see: ['sp-executesql', 'create-procedure', 'output-parameters', 'insert-exec'], lesson: 'm22l1',
      link: L + 'execute-transact-sql'
    },
    {
      id: 'sp-executesql', cat: 'tsql', order: 19, title: 'sp_executesql', aka: ['динамический запрос с параметрами', 'безопасный динамический SQL', 'параметризованный запрос'],
      short: 'Выполняет текст запроса и передаёт в него параметры',
      syntax: `EXEC sp_executesql
    @текст,                                  -- nvarchar
    N'@p1 тип, @p2 тип OUTPUT',              -- описание параметров
    @p1 = значение, @p2 = @переменная OUTPUT;`,
      params: [
        ['@текст', 'строка <code>nvarchar</code> или константа с N. Склеивать строки прямо здесь нельзя: соберите в переменной заранее'],
        ['описание параметров', 'как в DECLARE, одной строкой'],
        ['OUTPUT', 'получить значение обратно']
      ],
      body: '<p>Лучше, чем <code>EXEC (строка)</code>, по двум причинам. Значение остаётся значением и не может превратиться в команду — это защита от SQL-инъекции. И текст запроса не меняется, поэтому сервер использует готовый план.</p><p>Параметром может быть только значение. Имя таблицы или столбца подставляют в текст через <code>QUOTENAME</code>.</p>',
      examples: [
        { h: 'Параметр и ответ', write: true,
          sql: `DECLARE @sql nvarchar(max) = N'SELECT @cnt = COUNT(*) FROM Clients WHERE City = @city';
DECLARE @n int;

EXEC sp_executesql @sql,
     N'@city nvarchar(50), @cnt int OUTPUT',
     @city = N'Каракол', @cnt = @n OUTPUT;

SELECT @n AS Clients;` },
        { h: 'Фильтр только по заполненным полям',
          sql: `DECLARE @City nvarchar(50) = N'Ош', @Year int = NULL;
DECLARE @sql nvarchar(max) = N'SELECT ClientID, LastName, City, BirthDate FROM Clients WHERE 1 = 1';

IF @City IS NOT NULL SET @sql += N' AND City = @City';
IF @Year IS NOT NULL SET @sql += N' AND YEAR(BirthDate) = @Year';
SET @sql += N' ORDER BY LastName';

PRINT @sql;
EXEC sp_executesql @sql, N'@City nvarchar(50), @Year int', @City, @Year;` }
      ],
      tips: ['Перед запуском выведите текст через <code>PRINT</code> и выполните его отдельно.', 'Нет буквы N — ошибка 214: процедура ждёт <code>nvarchar</code>.'],
      see: ['dynamic-sql', 'execute', 'parameter-sniffing'], lesson: 'm21l4',
      link: P + 'sp-executesql-transact-sql'
    },
    {
      id: 'dynamic-sql', cat: 'tsql', order: 20, title: 'Динамический SQL и QUOTENAME', aka: ['собрать запрос строкой', 'имя таблицы в переменной', 'SQL-инъекция', 'QUOTENAME', 'динамический PIVOT'],
      short: 'Запрос, текст которого собирается во время работы',
      syntax: `DECLARE @sql nvarchar(max) =
    N'SELECT … FROM ' + QUOTENAME(@схема) + N'.' + QUOTENAME(@таблица) + N' WHERE x = @p';
EXEC sp_executesql @sql, N'@p int', @p = 5;

QUOTENAME(имя [, 'знак'])`,
      params: [
        ['QUOTENAME(имя)', 'берёт имя в квадратные скобки и удваивает скобку внутри. Имя длиннее 128 символов — вернёт NULL'],
        ['знак', '<code>\'[\'</code> по умолчанию, одинарная или двойная кавычка, другие скобки']
      ],
      body: '<p>Нужен, когда заранее неизвестны имена: таблица, столбцы, список столбцов для <code>PIVOT</code>. Для значений он не нужен: есть параметры.</p><p><b>SQL-инъекция.</b> Если склеивать запрос с тем, что ввёл человек, вместо фамилии могут прислать <code>\'; DROP TABLE Clients; --</code>. Правило: значения — параметрами <code>sp_executesql</code>, имена — через <code>QUOTENAME</code> и только после проверки, что такая таблица есть.</p>',
      examples: [
        { h: 'Имя таблицы из переменной, с проверкой', write: true,
          sql: `DECLARE @t sysname = N'Loans', @sql nvarchar(max);

IF OBJECT_ID(QUOTENAME(@t), 'U') IS NULL
    THROW 50010, N'Такой таблицы нет', 1;

SET @sql = N'SELECT COUNT(*) AS Cnt FROM dbo.' + QUOTENAME(@t);
EXEC sp_executesql @sql;` },
        { h: 'Чем опасна склейка',
          sql: `DECLARE @name nvarchar(100) = N'x'' OR 1 = 1 --';   -- «фамилия» от злоумышленника
DECLARE @bad nvarchar(max) = N'SELECT COUNT(*) AS Leaked FROM Clients WHERE LastName = ''' + @name + N'''';

PRINT @bad;
EXEC (@bad);

EXEC sp_executesql N'SELECT COUNT(*) AS Safe FROM Clients WHERE LastName = @n', N'@n nvarchar(100)', @n = @name;`,
          note: 'Первый запрос посчитал всех клиентов, второй — ни одного: странная фамилия осталась просто текстом.' },
        { h: 'Столбцы PIVOT из данных',
          sql: `DECLARE @cols nvarchar(max), @sql nvarchar(max);

SELECT @cols = STRING_AGG(QUOTENAME(Currency), N', ')
FROM (SELECT DISTINCT Currency FROM Accounts) c;

SET @sql = N'SELECT AccountType, ' + @cols + N'
FROM (SELECT AccountType, Currency, AccountID FROM Accounts) s
PIVOT (COUNT(AccountID) FOR Currency IN (' + @cols + N')) p';

EXEC sp_executesql @sql;` }
      ],
      tips: ['Динамический запрос не видит ваших переменных, но видит <code>#временные</code> таблицы.', 'Процедура с динамическим SQL требует прав на сами таблицы: права на запуск процедуры уже не хватает.'],
      see: ['sp-executesql', 'execute', 'identifiers', 'batches-scope', 'quotename'], lesson: 'm21l4',
      link: F + 'quotename-transact-sql'
    },
    /* ---------- Пакеты и сеанс ---------- */
    {
      id: 'go', cat: 'tsql', order: 21, title: 'GO', aka: ['разделитель пакетов', 'пакет', 'batch', 'конец пакета', 'повторить пакет', 'выполнить несколько раз'],
      short: 'Делит скрипт на пакеты. Это команда SSMS и sqlcmd, а не сервера',
      syntax: `команды
GO [сколько_раз]`,
      params: [
        ['сколько_раз', 'выполнить пакет несколько раз подряд. Удобно для тестовых данных']
      ],
      body: '<p>Программа отправляет серверу всё до <code>GO</code>, ждёт ответа и отправляет следующую часть. Поэтому:</p><ul><li>переменные из одного пакета не видны в другом, а временные таблицы остаются;</li><li>ошибка в одном пакете не мешает выполниться следующим: длинный скрипт может отработать наполовину;</li><li><code>CREATE VIEW</code>, <code>CREATE PROCEDURE</code>, <code>CREATE FUNCTION</code>, <code>CREATE TRIGGER</code> и <code>CREATE SCHEMA</code> должны быть первыми в пакете.</li></ul>',
      examples: [
        { h: 'Представление и запрос к нему', write: true,
          sql: `CREATE VIEW dbo.vOsh AS SELECT ClientID, LastName FROM dbo.Clients WHERE City = N'Ош';
GO
SELECT COUNT(*) AS Cnt FROM dbo.vOsh;` },
        { h: 'Заполнить тестовыми строками', write: true, setup: `CREATE TABLE T (Id int IDENTITY PRIMARY KEY, At datetime2(0) DEFAULT SYSDATETIME());`,
          sql: `INSERT INTO T DEFAULT VALUES;
GO 5
SELECT COUNT(*) AS Cnt FROM T;` },
        { h: 'Переменная не переживает GO', expectError: true,
          sql: `DECLARE @city nvarchar(50) = N'Ош';
GO
SELECT @city;`,
          note: 'Ошибка 137: во втором пакете такой переменной уже нет.' }
      ],
      tips: ['<code>GO</code> пишут на отдельной строке и без точки с запятой: <code>GO;</code> — ошибка.', 'Из программы (C#, Python, 1С) <code>GO</code> отправлять нельзя: сервер ответит ошибкой 102. В тело процедуры его тоже не вставишь: процедура на нём закончится. Разделите текст на части сами.'],
      see: ['batches-scope', 'declare', 'create-procedure', 'comments', 'err-102', 'err-111', 'err-137'], lesson: 'm21l1',
      link: L + 'sql-server-utilities-statements-go'
    },
    {
      id: 'batches-scope', cat: 'tsql', order: 22, title: 'Пакеты и область видимости', aka: ['что где видно', 'batch', 'scope', 'время жизни переменной'],
      short: 'Где видны переменные, временные таблицы и настройки SET',
      body: '<table><tr><th>Что</th><th>Где видно</th><th>Когда исчезает</th></tr><tr><td><code>@переменная</code>, <code>@таблица</code></td><td>только в своём пакете или процедуре</td><td>в конце пакета</td></tr><tr><td><code>#таблица</code></td><td>в сеансе, в вызванных процедурах и в динамическом SQL</td><td>в конце сеанса; созданная в процедуре — вместе с процедурой</td></tr><tr><td><code>##таблица</code></td><td>всем</td><td>когда закрылся создавший её сеанс и никто не читает</td></tr><tr><td>Настройки <code>SET</code></td><td>до конца сеанса</td><td>изменённые в процедуре возвращаются после её окончания</td></tr><tr><td><code>SESSION_CONTEXT</code></td><td>во всём сеансе</td><td>в конце сеанса</td></tr></table>',
      examples: [
        { h: 'Динамический SQL видит #таблицу, но не переменную', write: true, expectError: true,
          sql: `DECLARE @x int = 5;
CREATE TABLE #t (v int);
INSERT INTO #t VALUES (@x);

EXEC (N'SELECT v FROM #t');
EXEC (N'SELECT @x AS v');` },
        { h: 'Настройка из процедуры не остаётся', write: true,
          setup: `CREATE PROCEDURE dbo.UseDmy AS
SET DATEFORMAT dmy;
SELECT MONTH(CAST('05/11/2026' AS date)) AS InsideMonth;`,
          sql: `SET DATEFORMAT mdy;
EXEC dbo.UseDmy;
SELECT MONTH(CAST('05/11/2026' AS date)) AS OutsideMonth;` }
      ],
      tips: ['Программы часто используют соединения повторно. Сеанс при этом сбрасывается: временные таблицы и настройки не сохраняются.'],
      see: ['go', 'declare', 'temp-tables', 'session-context'], lesson: 'm21l1',
      link: L + 'variables-transact-sql'
    },
    {
      id: 'use', cat: 'tsql', order: 23, title: 'USE', aka: ['сменить базу', 'переключиться на другую базу', 'выбрать базу'],
      short: 'Переключает на другую базу данных того же сервера',
      syntax: `USE база;`,
      body: '<p>Действует до следующего <code>USE</code> или конца сеанса. Внутри процедуры, функции и триггера команда запрещена: там пишут полное имя <code>База.Схема.Таблица</code>.</p><p>В Azure SQL Database <code>USE</code> не переключает базу: нужно новое соединение.</p>',
      examples: [
        { h: 'Две базы в одном скрипте',
          sql: `SELECT DB_NAME() AS CurrentDb;
USE Shop;
SELECT DB_NAME() AS CurrentDb, COUNT(*) AS Products FROM dbo.Products;
SELECT COUNT(*) AS BankClients FROM Bank.dbo.Clients;` },
        { h: 'Проверить базу перед опасной командой', expectError: true,
          sql: `USE Shop;

IF DB_NAME() <> N'Bank'
    THROW 50040, N'Скрипт предназначен для базы Bank', 1;

PRINT N'Сюда не дойдёт';` }
      ],
      tips: ['Начинайте рабочий скрипт с <code>USE НужнаяБаза;</code>. Иначе таблица однажды окажется в <code>master</code>.'],
      see: ['identifiers', 'go', 'synonym'], lesson: 'm21l1',
      link: L + 'use-transact-sql'
    },
    {
      id: 'session-context', cat: 'tsql', order: 24, title: 'SESSION_CONTEXT', aka: ['переменная сеанса', 'глобальная переменная', 'передать пользователя программы', 'передать пользователя в триггер', 'sp_set_session_context', 'CONTEXT_INFO'],
      short: 'Хранит пары «ключ — значение» до конца сеанса',
      syntax: `EXEC sp_set_session_context @key = N'ключ', @value = значение [, @read_only = 1];

SESSION_CONTEXT(N'ключ')

-- старый способ: 128 байт на весь сеанс
SET CONTEXT_INFO 0x…;    CONTEXT_INFO()`,
      params: [
        ['@key', 'имя, до 128 байт'],
        ['@value', 'любое значение типа <code>sql_variant</code>, до 8000 байт. Весь контекст сеанса — до 1 МБ'],
        ['@read_only = 1', 'запретить менять до конца соединения']
      ],
      body: '<p>Программа обычно подключается под одной учётной записью, и сервер не знает, какой сотрудник нажал кнопку. Программа записывает его номер в контекст сеанса, а триггеры и процедуры читают.</p><p>Значение возвращается типом <code>sql_variant</code> — приводите к нужному через <code>CAST</code>.</p>',
      examples: [
        { h: 'Кто изменил строку', write: true,
          setup: `CREATE TABLE BranchLog (BranchID int, UserId int, At datetime2(0) DEFAULT SYSDATETIME());
GO
CREATE TRIGGER trg_Branches_Log ON Branches AFTER UPDATE AS
INSERT INTO BranchLog (BranchID, UserId)
SELECT BranchID, CAST(SESSION_CONTEXT(N'UserId') AS int) FROM inserted;`,
          sql: `EXEC sp_set_session_context @key = N'UserId', @value = 42;

UPDATE Branches SET Address = N'ул. Ленина, 207' WHERE BranchID = 4;

SELECT BranchID, UserId FROM BranchLog;` },
        { h: 'Прочитать с приведением типа', write: true,
          sql: `EXEC sp_set_session_context N'BranchID', 4;

SELECT ClientID, LastName
FROM Clients
WHERE BranchID = CAST(SESSION_CONTEXT(N'BranchID') AS int) AND ClientID < 60;

SELECT SESSION_CONTEXT(N'NoSuchKey') AS Missing;`,
          note: 'Несуществующий ключ даёт <code>NULL</code>, а не ошибку.' }
      ],
      tips: ['Для защиты строк по пользователю ставьте <code>@read_only = 1</code>, чтобы значение нельзя было подменить позже.', 'Соединения используются повторно, и контекст при этом очищается. Программа должна задавать его при каждом подключении.'],
      see: ['batches-scope', 'trigger-after', 'suser-sname', 'sql-variant'], lesson: 'm21l1', since: '2016',
      link: F + 'session-context-transact-sql'
    },
    {
      id: 'sysvars', cat: 'tsql', order: 25, title: 'Системные функции @@', aka: ['глобальные переменные', '@@VERSION', '@@SPID', '@@SERVERNAME', '@@NESTLEVEL'],
      short: 'Сведения о сервере, сеансе и последней команде',
      body: '<table><tr><th>Функция</th><th>Что возвращает</th></tr><tr><td><code>@@ROWCOUNT</code></td><td>сколько строк затронула последняя команда</td></tr><tr><td><code>@@ERROR</code></td><td>номер ошибки последней команды</td></tr><tr><td><code>@@TRANCOUNT</code></td><td>сколько транзакций открыто</td></tr><tr><td><code>@@IDENTITY</code></td><td>последний номер IDENTITY в сеансе</td></tr><tr><td><code>@@FETCH_STATUS</code></td><td>результат последнего FETCH</td></tr><tr><td><code>@@SPID</code></td><td>номер вашего сеанса</td></tr><tr><td><code>@@NESTLEVEL</code></td><td>глубина вложенности процедур, предел — 32</td></tr><tr><td><code>@@PROCID</code></td><td>номер текущей процедуры</td></tr><tr><td><code>@@SERVERNAME</code></td><td>имя сервера</td></tr><tr><td><code>@@VERSION</code></td><td>версия и редакция сервера</td></tr><tr><td><code>@@LANGUAGE</code>, <code>@@DATEFIRST</code></td><td>язык и первый день недели</td></tr><tr><td><code>@@DBTS</code></td><td>последнее значение счётчика rowversion</td></tr></table><p>Это функции, хотя раньше их называли глобальными переменными. Присвоить им значение нельзя.</p>',
      examples: [
        { h: 'Где я и кто я',
          sql: `SELECT @@SERVERNAME AS ServerName, DB_NAME() AS DbName, @@SPID AS SessionId,
       ORIGINAL_LOGIN() AS LoginName, HOST_NAME() AS Computer, @@LANGUAGE AS Lang;` },
        { h: 'Версия сервера',
          sql: `SELECT SERVERPROPERTY('ProductVersion') AS ProductVersion,
       SERVERPROPERTY('ProductLevel') AS ProductLevel,
       SERVERPROPERTY('Edition') AS EditionName;` }
      ],
      see: ['rowcount', 'at-error', 'trancount', 'scope-identity'], lesson: 'm21l1',
      link: F + 'functions'
    },
    /* ---------- Настройки SET ---------- */
    {
      id: 'set-options', cat: 'tsql', order: 26, title: 'Настройки SET', aka: ['параметры сеанса', 'SET ON OFF', 'настройки соединения', 'DBCC USEROPTIONS'],
      short: 'Обзор команд SET, которые меняют поведение сеанса',
      syntax: `SET параметр ON | OFF;
SET параметр значение;`,
      body: '<table><tr><th>Настройка</th><th>Зачем</th></tr><tr><td><code>NOCOUNT</code></td><td>не сообщать «затронуто строк»</td></tr><tr><td><code>XACT_ABORT</code></td><td>при ошибке откатить транзакцию и прервать пакет</td></tr><tr><td><code>TRANSACTION ISOLATION LEVEL</code></td><td>уровень изоляции</td></tr><tr><td><code>LOCK_TIMEOUT</code></td><td>сколько ждать чужую блокировку</td></tr><tr><td><code>DATEFORMAT</code>, <code>DATEFIRST</code>, <code>LANGUAGE</code></td><td>как читать даты, с какого дня неделя, язык сообщений</td></tr><tr><td><code>STATISTICS IO</code>, <code>STATISTICS TIME</code></td><td>сколько прочитано страниц и потрачено времени</td></tr><tr><td><code>SHOWPLAN_XML</code></td><td>показать план, не выполняя</td></tr><tr><td><code>IDENTITY_INSERT</code></td><td>разрешить свои номера в IDENTITY</td></tr><tr><td><code>ANSI_NULLS</code>, <code>QUOTED_IDENTIFIER</code>, <code>ARITHABORT</code></td><td>правила стандарта. Оставляйте ON</td></tr></table><p>Настройка действует до конца сеанса. Изменённая внутри процедуры возвращается, когда процедура закончилась.</p>',
      examples: [
        { h: 'Обычное начало процедуры', write: true,
          sql: `CREATE PROCEDURE dbo.CloseOldRequests AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    PRINT N'Дальше — сама работа';
END;
GO
EXEC dbo.CloseOldRequests;` },
        { h: 'Посмотреть настройки сеанса', sql: `SET DATEFORMAT dmy;
SET LOCK_TIMEOUT 5000;
DBCC USEROPTIONS;` }
      ],
      tips: ['Запрос быстрый в SSMS и медленный в программе? У них по умолчанию разный <code>ARITHABORT</code>, поэтому планы хранятся отдельно и могут отличаться.'],
      see: ['set-nocount', 'set-xact-abort', 'set-ansi-nulls', 'set-dateformat', 'statistics-io'], lesson: 'm21l1',
      link: S + 'set-statements-transact-sql'
    },
    {
      id: 'set-nocount', cat: 'tsql', order: 27, title: 'SET NOCOUNT', aka: ['убрать сообщения о строках', 'затронуто строк', 'rows affected'],
      short: 'Отключает сообщения «затронуто строк»',
      syntax: `SET NOCOUNT ON | OFF;`,
      body: '<p>Пишут первой строкой почти в каждой процедуре и триггере. Меньше обмена по сети в циклах, а некоторые программы и вовсе принимают лишнее сообщение за результат и теряют данные.</p><p>На <code>@@ROWCOUNT</code> не влияет.</p>',
      examples: [
        { h: 'Сравните сообщения', write: true,
          sql: `UPDATE Branches SET City = City;

SET NOCOUNT ON;
UPDATE Branches SET City = City;
PRINT CONCAT(N'Строк по @@ROWCOUNT: ', @@ROWCOUNT);` },
        { h: 'В процедуре', write: true,
          sql: `CREATE PROCEDURE dbo.RaiseSalary @BranchID int, @Pct decimal(5, 2) AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.Employees SET Salary = Salary * (1 + @Pct / 100) WHERE BranchID = @BranchID;
    SELECT @@ROWCOUNT AS Changed;
END;
GO
EXEC dbo.RaiseSalary @BranchID = 4, @Pct = 5;`,
          note: 'Вызывающий получает только таблицу с числом, без сообщения об изменённых строках.' }
      ],
      see: ['rowcount', 'create-procedure', 'set-options'], lesson: 'm22l1',
      link: S + 'set-nocount-transact-sql'
    },
    {
      id: 'set-ansi-nulls', cat: 'tsql', order: 28, title: 'SET ANSI_NULLS и QUOTED_IDENTIFIER', aka: ['двойные кавычки', 'сравнение с NULL', 'ANSI настройки', 'SET ANSI_DEFAULTS'],
      short: 'Правила стандарта для NULL и кавычек. Должны быть включены',
      syntax: `SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;`,
      params: [
        ['ANSI_NULLS ON', 'сравнение <code>= NULL</code> никогда не верно, нужно <code>IS NULL</code>'],
        ['QUOTED_IDENTIFIER ON', 'двойные кавычки — это имя столбца, а текст пишут только в одинарных']
      ],
      body: '<p>Эти две строки SSMS добавляет в скрипт каждой процедуры: их значения запоминаются в момент создания процедуры, и поменять их потом можно, только пересоздав её.</p><p>Если <code>QUOTED_IDENTIFIER</code> выключен, не создаются и не обновляются фильтрованные индексы, индексированные представления и индексы на вычисляемых столбцах (ошибка 1934), не работают методы типа <code>xml</code>.</p>',
      examples: [
        { h: '= NULL не находит ничего',
          sql: `SELECT COUNT(*) AS ByEquals FROM Clients WHERE Email = NULL;
SELECT COUNT(*) AS ByIsNull FROM Clients WHERE Email IS NULL;` },
        { h: 'Кто создан с выключенными настройками', write: true,
          setup: `CREATE VIEW dbo.vA AS SELECT 1 AS a;`,
          sql: `SELECT OBJECT_NAME(object_id) AS ObjectName, uses_ansi_nulls, uses_quoted_identifier
FROM sys.sql_modules;` }
      ],
      tips: ['<code>SET ANSI_NULLS OFF</code> считается устаревшей. Условие с необязательным значением пишите явно: <code>(Email = @e OR (Email IS NULL AND @e IS NULL))</code> или, с версии 2022, <code>Email IS NOT DISTINCT FROM @e</code>.', 'Задания SQL Server Agent и <code>sqlcmd</code> по умолчанию выключают <code>QUOTED_IDENTIFIER</code>. У <code>sqlcmd</code> его включает ключ <code>-I</code>.'],
      see: ['set-options', 'identifiers', 'filtered-index', 'null-not-null', 'err-1934'], lesson: 'm21l1',
      link: S + 'set-ansi-nulls-transact-sql'
    },
    {
      id: 'set-arithabort', cat: 'tsql', order: 29, title: 'SET ARITHABORT и ANSI_WARNINGS', aka: ['деление на ноль NULL', 'переполнение', 'предупреждение о NULL', 'string truncation'],
      short: 'Что делать при делении на ноль и переполнении',
      syntax: `SET ANSI_WARNINGS ON | OFF;
SET ARITHABORT ON | OFF;`,
      params: [
        ['ANSI_WARNINGS ON', 'деление на ноль и слишком длинная строка — ошибка. Так по умолчанию'],
        ['ANSI_WARNINGS OFF', 'длинная строка молча обрежется, а вместе с ARITHABORT OFF деление на ноль даст NULL'],
        ['ARITHABORT', 'важен, только когда ANSI_WARNINGS выключен. Но входит в ключ кэша планов']
      ],
      body: '<p>Не выключайте ради того, чтобы «не ругалось». Для деления есть <code>NULLIF</code>: ошибка останется там, где она настоящая.</p>',
      examples: [
        { h: 'Правильная защита от деления на ноль',
          sql: `SELECT a.AccountID, a.Balance, l.Amount AS Loan,
       a.Balance / NULLIF(l.Amount, 0) AS Ratio
FROM Accounts a
LEFT JOIN Loans l ON l.ClientID = a.ClientID
WHERE a.AccountID BETWEEN 1001 AND 1005;` },
        { h: 'Поведение с выключенными настройками',
          sql: `SET ANSI_WARNINGS OFF;
SET ARITHABORT OFF;
SELECT 1 / 0 AS X;      -- NULL и предупреждение вместо ошибки 8134` }
      ],
      see: ['set-options', 'operators', 'computed-column-index'], lesson: 'm21l1',
      link: S + 'set-arithabort-transact-sql'
    },
    {
      id: 'set-dateformat', cat: 'tsql', order: 30, title: 'SET DATEFORMAT', aka: ['порядок день месяц год', 'дата читается неправильно', 'dmy', 'mdy'],
      short: 'В каком порядке читать день, месяц и год в строках с датами',
      syntax: `SET DATEFORMAT dmy | mdy | ymd | ydm | myd | dym;`,
      params: [
        ['dmy', 'день, месяц, год: как принято у нас'],
        ['mdy', 'месяц, день, год: по умолчанию для английского языка']
      ],
      body: '<p>Действует только на чтение строк, на вывод дат не влияет. Самый надёжный способ — писать даты так, чтобы настройка была не нужна: <code>\'20261102\'</code>.</p><p>Строка <code>\'2026-11-02\'</code> безопасна для типов <code>date</code> и <code>datetime2</code>, а для старого <code>datetime</code> — нет: при <code>dmy</code> месяц и день поменяются местами.</p>',
      examples: [
        { h: 'Одна строка — две даты',
          sql: `SET DATEFORMAT dmy;
SELECT CAST('05/11/2026' AS date) AS ByDmy;

SET DATEFORMAT mdy;
SELECT CAST('05/11/2026' AS date) AS ByMdy;` },
        { h: 'Ловушка datetime',
          sql: `SET DATEFORMAT dmy;
SELECT CAST('2026-11-02' AS datetime) AS OldType,
       CAST('2026-11-02' AS date) AS NewType,
       CAST('20261102' AS datetime) AS SafeText;` }
      ],
      tips: ['Разобрать дату в известном формате лучше через <code>CONVERT(date, \'02.11.2026\', 104)</code>: от настроек не зависит.'],
      see: ['set-language', 'iso-8601', 'set-datefirst'], lesson: 'm21l1',
      link: S + 'set-dateformat-transact-sql'
    },
    {
      id: 'set-language', cat: 'tsql', order: 31, title: 'SET LANGUAGE', aka: ['язык сообщений', 'названия месяцев по-русски', 'русский язык'],
      short: 'Язык сообщений сервера, названий месяцев и дней недели',
      syntax: `SET LANGUAGE Russian;
SET LANGUAGE us_english;`,
      body: '<p>Вместе с языком меняются порядок чтения дат (<code>DATEFORMAT</code>) и первый день недели (<code>DATEFIRST</code>). Список языков — <code>sys.syslanguages</code>. Язык по умолчанию задан у логина.</p>',
      examples: [
        { h: 'Месяц и день по-русски',
          sql: `SET LANGUAGE us_english;
SELECT DATENAME(month, '20261102') AS M, DATENAME(weekday, '20261102') AS D, @@DATEFIRST AS FirstDay;

SET LANGUAGE Russian;
SELECT DATENAME(month, '20261102') AS M, DATENAME(weekday, '20261102') AS D, @@DATEFIRST AS FirstDay;` },
        { h: 'Без смены языка сеанса',
          sql: `SELECT FORMAT(CAST('20261102' AS date), 'd MMMM yyyy', 'ru-RU') AS DateText;` }
      ],
      tips: ['Один и тот же скрипт под разными логинами может прочитать дату по-разному. Поэтому в скриптах — только <code>\'ГГГГММДД\'</code>.'],
      see: ['set-dateformat', 'set-datefirst'], lesson: 'm21l1',
      link: S + 'set-language-transact-sql'
    },
    {
      id: 'set-datefirst', cat: 'tsql', order: 32, title: 'SET DATEFIRST', aka: ['первый день недели', 'понедельник', 'номер дня недели'],
      short: 'С какого дня начинается неделя для DATEPART(weekday)',
      syntax: `SET DATEFIRST 1;     -- понедельник, …, 7 — воскресенье`,
      body: '<p>Для английского языка первый день — воскресенье (7), для русского — понедельник (1). От настройки зависят <code>DATEPART(weekday, …)</code> и <code>DATEPART(week, …)</code>, а <code>DATEPART(iso_week, …)</code> не зависит.</p>',
      examples: [
        { h: 'Понедельник: первый или второй',
          sql: `SET DATEFIRST 7;
SELECT DATEPART(weekday, '20261102') AS SundayFirst;

SET DATEFIRST 1;
SELECT DATEPART(weekday, '20261102') AS MondayFirst;` },
        { h: 'Номер дня, который ни от чего не зависит',
          sql: `SELECT DATEDIFF(day, '19000101', '20261102') % 7 + 1 AS MondayIs1;`,
          note: '1 января 1900 года — понедельник, поэтому остаток от деления на 7 даёт день недели.' }
      ],
      see: ['set-language', 'set-dateformat'], lesson: 'm21l1',
      link: S + 'set-datefirst-transact-sql'
    },
    {
      id: 'set-rowcount', cat: 'tsql', order: 33, title: 'SET ROWCOUNT', aka: ['ограничить число строк', 'остановить после n строк'],
      short: 'Останавливает каждый запрос после n строк. Устаревший способ',
      syntax: `SET ROWCOUNT 1000;
…
SET ROWCOUNT 0;      -- снять ограничение`,
      body: '<p>Действует на все команды сеанса, пока не вернёте 0. Для <code>INSERT</code>, <code>UPDATE</code> и <code>DELETE</code> Microsoft обещает отключить это ограничение в будущем. Используйте <code>TOP</code>.</p>',
      examples: [
        { h: 'Было и как лучше', write: true,
          setup: `CREATE TABLE dbo.Log (LogID int IDENTITY(1, 1) PRIMARY KEY, LogDate date NOT NULL);
INSERT INTO dbo.Log (LogDate) SELECT TOP (2500) '20240101' FROM dbo.Transactions;
INSERT INTO dbo.Log (LogDate) VALUES ('20261101');`,
          sql: `SET ROWCOUNT 1000;
DELETE FROM dbo.Log WHERE LogDate < '20250101';
SET ROWCOUNT 0;

-- лучше:
DELETE TOP (1000) FROM dbo.Log WHERE LogDate < '20250101';`,
          note: 'Старых строк 2500. Каждая команда удалит по 1000, останется 500.' },
        { h: 'Первые строки — через TOP',
          sql: `SELECT TOP (3) TransactionID, TransDate, Amount
FROM Transactions
ORDER BY Amount DESC;` }
      ],
      see: ['batch-load', 'set-options'], lesson: 'm21l1',
      link: S + 'set-rowcount-transact-sql'
    },
    {
      id: 'set-noexec', cat: 'tsql', order: 34, title: 'SET NOEXEC и PARSEONLY', aka: ['проверить без выполнения', 'только проверка синтаксиса', 'не выполнять'],
      short: 'Проверяет скрипт, не выполняя его',
      syntax: `SET PARSEONLY ON | OFF;    -- только синтаксис
SET NOEXEC ON | OFF;       -- синтаксис, имена столбцов и план, без выполнения`,
      body: '<p><code>NOEXEC</code> удобен в больших скриптах обновления: если проверка в начале не прошла, включают его — и все следующие пакеты до конца не выполняются, хотя и разделены <code>GO</code>.</p>',
      examples: [
        { h: 'Остановить весь скрипт с GO', write: true,
          sql: `IF DB_NAME() <> N'Bank'
BEGIN
    PRINT N'Не та база, дальше ничего не выполняем';
    SET NOEXEC ON;
END;
GO
ALTER TABLE dbo.Clients ADD Rating tinyint NULL;
GO
SET NOEXEC OFF;` },
        { h: 'Только синтаксис', expectError: true,
          sql: `SET PARSEONLY ON;
GO
SELEKT * FROM dbo.Clients;      -- ошибка синтаксиса будет найдена
SELECT * FROM dbo.NoSuchTable;  -- а отсутствие таблицы — нет
GO
SET PARSEONLY OFF;` }
      ],
      tips: ['В SSMS проверить синтаксис проще кнопкой «Проверить» (Ctrl+F5).'],
      see: ['go', 'set-options', 'showplan'], lesson: 'm21l1',
      link: S + 'set-noexec-transact-sql'
    },
    /* ---------- Операторы и запись ---------- */
    {
      id: 'compound-assignment', cat: 'tsql', order: 37, title: 'Составное присваивание +=', aka: ['+=', '-=', 'прибавить к переменной', 'увеличить на'],
      short: 'Прибавить, вычесть или умножить и сразу записать',
      syntax: `@x += 5     -- то же, что @x = @x + 5
@x -= 5   @x *= 2   @x /= 2   @x %= 10
@x &= 1   @x |= 4   @x ^= 1`,
      body: '<p>Работает в <code>SET</code>, <code>SELECT</code> для переменных и в <code>UPDATE … SET</code> для столбцов. Со строками <code>+=</code> дописывает текст в конец.</p>',
      examples: [
        { h: 'Переменные и столбцы', write: true,
          sql: `DECLARE @n int = 10, @s nvarchar(50) = N'Итого: ';
SET @n += 5;
SET @s += CAST(@n AS nvarchar(10));
PRINT @s;

UPDATE Employees SET Salary += 1000 WHERE EmployeeID = 1;
SELECT FullName, Salary FROM Employees WHERE EmployeeID = 1;` },
        { h: 'Собрать текст в цикле',
          sql: `DECLARE @i int = 1, @s varchar(50) = '';

WHILE @i <= 5
BEGIN
    SET @s += CAST(@i AS varchar(10)) + ' ';
    SET @i += 1;
END;

SELECT @s AS Result, LEN(@s) AS TextLength;` }
      ],
      tips: ['Если в переменной <code>NULL</code>, то и после <code>+=</code> будет <code>NULL</code>. Задайте начальное значение: <code>DECLARE @s nvarchar(max) = N\'\'</code>.'],
      see: ['set-variable', 'operators', 'update'], lesson: 'm21l1',
      link: L + 'compound-operators-transact-sql'
    },
    {
      id: 'operator-precedence', cat: 'tsql', order: 38, title: 'Порядок операторов', aka: ['приоритет операторов', 'AND и OR', 'скобки в условии', 'что выполняется раньше'],
      short: 'Что вычисляется раньше: умножение, сравнение, AND, OR',
      body: '<table><tr><th>Порядок</th><th>Операторы</th></tr><tr><td>1</td><td><code>~</code></td></tr><tr><td>2</td><td><code>*</code> <code>/</code> <code>%</code></td></tr><tr><td>3</td><td><code>+</code> <code>-</code>, склейка строк, <code>&amp;</code> <code>^</code> <code>|</code></td></tr><tr><td>4</td><td>сравнения: <code>=</code> <code>&lt;&gt;</code> <code>&gt;</code> <code>&lt;</code> <code>&gt;=</code> <code>&lt;=</code></td></tr><tr><td>5</td><td><code>NOT</code></td></tr><tr><td>6</td><td><code>AND</code></td></tr><tr><td>7</td><td><code>OR</code>, <code>IN</code>, <code>LIKE</code>, <code>BETWEEN</code>, <code>ANY</code>, <code>ALL</code></td></tr><tr><td>8</td><td>присваивание <code>=</code></td></tr></table><p>Операторы одного уровня выполняются слева направо. Главное: <code>AND</code> раньше, чем <code>OR</code>.</p>',
      examples: [
        { h: 'Забытые скобки',
          sql: `SELECT COUNT(*) AS WithoutBrackets
FROM Accounts
WHERE Currency = 'USD' OR Currency = 'EUR' AND Balance > 5000;

SELECT COUNT(*) AS WithBrackets
FROM Accounts
WHERE (Currency = 'USD' OR Currency = 'EUR') AND Balance > 5000;`,
          note: 'В первом запросе условие на остаток относится только к евро, поэтому доллары попали все.' },
        { h: 'NOT действует на ближайшее условие',
          sql: `SELECT COUNT(*) AS A FROM Clients WHERE NOT City = N'Ош' AND Email IS NULL;
SELECT COUNT(*) AS B FROM Clients WHERE NOT (City = N'Ош' AND Email IS NULL);

SELECT 2 + 3 * 4 AS NoBrackets, (2 + 3) * 4 AS WithBrackets;` }
      ],
      tips: ['Есть <code>OR</code> — ставьте скобки, даже если порядок и так верный. Следующий читатель не будет гадать.', 'Вместо цепочки <code>OR</code> по одному столбцу — <code>IN (…)</code>.'],
      see: ['operators', 'bitwise', 'if-else'], lesson: 'm21l1',
      link: L + 'operator-precedence-transact-sql'
    },
  ]);
})();
