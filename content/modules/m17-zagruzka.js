/* Модуль 17. MERGE, загрузка данных, IDENTITY и SEQUENCE */
(function () {
  // Справочник банкоматов и свежий список от логистики: на них построен урок о MERGE
  var ATMS = "CREATE TABLE Atms (AtmID int NOT NULL PRIMARY KEY, City nvarchar(50) NOT NULL, Address nvarchar(100) NOT NULL, LimitKGS int NOT NULL);\n" +
    "INSERT INTO Atms (AtmID, City, Address, LimitKGS)\nVALUES (1, N'Бишкек', N'пр. Чуй, 101', 50000), (2, N'Бишкек', N'ул. Киевская, 48', 40000), (3, N'Ош', N'ул. Ленина, 205', 40000), (4, N'Ош', N'ул. Курманжан Датки, 12', 30000);\n";
  var ATMS_NEW = ATMS + "CREATE TABLE AtmsNew (AtmID int NOT NULL, City nvarchar(50) NOT NULL, Address nvarchar(100) NOT NULL, LimitKGS int NOT NULL);\n" +
    "INSERT INTO AtmsNew (AtmID, City, Address, LimitKGS)\nVALUES (1, N'Бишкек', N'пр. Чуй, 101', 50000), (2, N'Бишкек', N'ул. Киевская, 48', 60000), (3, N'Ош', N'ул. Масалиева, 7', 40000), (5, N'Нарын', N'ул. Ленина, 18', 20000);\n";
  var ATMS_TEXT = '<p>Наша таблица <code>Atms</code> и свежий список <code>AtmsNew</code> устроены одинаково: <code>AtmID</code>, <code>City</code>, <code>Address</code>, <code>LimitKGS</code> (сколько можно снять за раз).</p>';

  COURSE.addModule({
    id: 'm17', num: 17, part: 'dev',
    title: 'MERGE, загрузка данных, IDENTITY и SEQUENCE',
    short: 'Перенести данные из файла и из другой таблицы, сверить два списка, раздать номера новым строкам.',
    goal: '<p>Данные редко рождаются в вашей базе. Чаще их присылают: файлом из филиала, списком из другой программы, выгрузкой раз в сутки. В этом модуле вы научитесь <b>загружать</b> такие данные и проверять их по дороге, <b>сверять</b> свежий список со старым и <b>раздавать номера</b> новым строкам — так, чтобы они не повторялись.</p>',
    read: [
      ['Документация Microsoft: SELECT … INTO', 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-into-clause-transact-sql'],
      ['Документация Microsoft: BULK INSERT', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/bulk-insert-transact-sql'],
      ['Документация Microsoft: MERGE', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/merge-transact-sql'],
      ['Документация Microsoft: свойство IDENTITY', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/create-table-transact-sql-identity-property'],
      ['Документация Microsoft: порядковые номера (SEQUENCE)', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/sequence-numbers/sequence-numbers']
    ],
    lessons: [
      /* ==================== Урок 1 ==================== */
      {
        id: 'm17l1', title: 'Перенос данных: из таблицы и из файла', minutes: 17,
        steps: [
          {
            t: 'text', title: 'Данные приходят снаружи',
            html: '<p>Каждое утро филиал присылает файл с платежами. Если загрузить его сразу в рабочую таблицу, вместе с платежами туда попадут опечатки, повторы и слово «вчера» вместо даты. Поэтому данные идут через <b>приёмную</b>:</p>' +
              '<pre>файл  →  приёмная таблица  →  проверка  →  рабочая таблица\n                                  ↓\n                           список ошибок</pre>' +
              '<p>Приёмная таблица (staging table) принимает всё подряд: столбцы в ней текстовые, правил нет. Разбираться будем уже внутри базы, где есть <code>TRY_CAST</code>, <code>JOIN</code> и <code>WHERE</code>.</p>' +
              '<table><tr><th>Чем переносить</th><th>Когда</th></tr>' +
              '<tr><td><code>SELECT … INTO</code></td><td>таблицы ещё нет: создать её из запроса</td></tr>' +
              '<tr><td><code>INSERT … SELECT</code></td><td>таблица уже есть: добавить в неё строки</td></tr>' +
              '<tr><td><code>BULK INSERT</code></td><td>данные лежат в файле на сервере</td></tr>' +
              '<tr><td><code>bcp</code></td><td>то же, но из командной строки, в обе стороны</td></tr></table>'
          },
          {
            t: 'example', title: 'SELECT … INTO: таблица из запроса', write: true,
            sql: "SELECT ClientID, LastName, City\nINTO ClientsOsh\nFROM Clients\nWHERE City = N'Ош';\n\n-- Клиент 2 в таблице уже есть. Добавим его ещё раз:\nINSERT INTO ClientsOsh (ClientID, LastName, City)\nVALUES (2, N'Кузнецова', N'Ош');\n\nSELECT * FROM ClientsOsh WHERE ClientID = 2;",
            after: '<p>Таблица <code>ClientsOsh</code> появилась сама: имена столбцов, типы и запрет на <code>NULL</code> взяты из запроса. А повторный номер прошёл без ошибки. <code>SELECT … INTO</code> копирует <b>строки и столбцы, но не правила</b>: ключи, индексы, значения по умолчанию и триггеры остаются у старой таблицы.</p>' +
              '<ul><li>Таблицы с таким именем быть не должно, иначе ошибка 2714.</li><li>У каждого столбца должно быть имя: вычислениям нужен <code>AS</code>.</li><li>Нужна пустая копия — допишите условие, которое никогда не выполнится: <code>WHERE 1 = 0</code>.</li></ul>'
          },
          {
            t: 'example', title: 'Из приёмной — в рабочую таблицу', write: true,
            setup: 'CREATE TABLE Payments (PaymentID int NOT NULL PRIMARY KEY, PayerName nvarchar(100) NOT NULL, Amount decimal(18, 2) NOT NULL, PaidOn date NOT NULL);\nCREATE TABLE PaymentErrors (RowID int NOT NULL, RawAmount varchar(50) NULL, RawDate varchar(50) NULL);',
            html: '<p>Роль приёмной сыграет знакомая <code>ImportRaw</code>, где сумма и дата записаны текстом. Хорошие строки отправим в <code>Payments</code>, остальные — в <code>PaymentErrors</code>, чтобы с ними разобрался человек.</p>',
            sql: 'INSERT INTO Payments (PaymentID, PayerName, Amount, PaidOn)\nSELECT RowID, TRIM(RawName),\n       TRY_CAST(RawAmount AS decimal(18, 2)),\n       TRY_CAST(RawDate AS date)\nFROM ImportRaw\nWHERE TRY_CAST(RawAmount AS decimal(18, 2)) IS NOT NULL\n  AND TRY_CAST(RawDate AS date) IS NOT NULL;\n\nINSERT INTO PaymentErrors (RowID, RawAmount, RawDate)\nSELECT RowID, RawAmount, RawDate\nFROM ImportRaw\nWHERE TRY_CAST(RawAmount AS decimal(18, 2)) IS NULL\n   OR TRY_CAST(RawDate AS date) IS NULL;\n\nSELECT * FROM Payments;\nSELECT * FROM PaymentErrors;',
            after: '<p>Семь строк загружено, восемь отложено: вместе — все пятнадцать, ничего не потерялось. Второе условие — точное отрицание первого: было «заполнены обе», стало «пусто хотя бы одно».</p>' +
              '<div class="warn"><b>Дата 05.02.2026 — это не всегда 5 февраля</b>Сервер с английскими настройками прочитает её как <b>2 мая</b> и не пожалуется. Для записи с точками указывайте формат: <code>TRY_CONVERT(date, RawDate, 104)</code>.</div>'
          },
          {
            t: 'text', title: 'Миллион строк — порциями',
            html: '<p>Нужно удалить старые операции — десять миллионов строк. Одна команда <code>DELETE</code> будет работать час. Всё это время строки заняты, журнал базы растёт, а если на 59-й минуте что-то сломается, сервер начнёт возвращать удалённое — и это тоже надолго.</p>' +
              '<p>Поэтому большую работу делят на порции: удалили пять тысяч, сохранили, удалили следующие. Между порциями успевают поработать остальные.</p>' +
              '<pre class="sql">DELETE TOP (5000) FROM таблица WHERE условие;</pre>' +
              '<p><code>TOP</code> ограничивает команду: берёт любые 5000 подходящих строк. Чтобы не нажимать «Выполнить» две тысячи раз, команду ставят в цикл: <code>WHILE условие BEGIN … END</code> повторяет её, пока условие верно.</p>'
          },
          {
            t: 'example', title: 'Удаляем по 2000 строк', write: true,
            sql: "DECLARE @n int = 1;\n\nWHILE @n > 0\nBEGIN\n    DELETE TOP (2000)\n    FROM Transactions\n    WHERE TransDate < '20260101';\n\n    SET @n = @@ROWCOUNT;\n    PRINT CONCAT(N'Удалено: ', @n);\nEND;\n\nSELECT COUNT(*) AS LeftRows FROM Transactions;",
            after: '<p>Откройте вкладку «Сообщения»: две порции по 2000, одна на 1004 и последняя — ноль. Ноль и останавливает цикл: удалять больше нечего.</p>' +
              '<p>На рабочем сервере порции обычно больше, от 1 до 50 тысяч строк, и между ними делают паузу: <code>WAITFOR DELAY \'00:00:01\'</code>. Точно так же порциями обновляют и вставляют.</p>'
          },
          {
            t: 'text', title: 'BULK INSERT: из файла в таблицу',
            html: '<p>Вставлять миллион строк через <code>VALUES</code> невозможно. Для файлов есть отдельная команда. Допустим, на диске сервера лежит <code>clients_new.csv</code>, а приёмная таблица уже создана:</p>' +
              '<pre class="sql">BULK INSERT ClientsNew\nFROM \'C:\\Data\\clients_new.csv\'\nWITH (\n    FORMAT = \'CSV\',        -- запятые и кавычки по правилам CSV, с версии 2017\n    FIRSTROW = 2,          -- первую строку, с заголовками, пропустить\n    CODEPAGE = \'65001\',    -- файл в кодировке UTF-8, с версии 2016\n    TABLOCK                -- занять таблицу целиком: так быстрее\n);</pre>' +
              '<ul><li>Столбцы файла и таблицы должны совпадать по числу и порядку.</li>' +
              '<li>Разделитель — точка с запятой? Добавьте <code>FIELDTERMINATOR = \';\'</code>.</li>' +
              '<li>Проверки <code>CHECK</code> и внешние ключи при такой загрузке <b>пропускаются</b>, если не написать <code>CHECK_CONSTRAINTS</code>. Ещё одна причина грузить сначала в приёмную.</li></ul>' +
              '<div class="warn"><b>Диск C: — чей?</b>Путь отсчитывается от <b>сервера</b>, а не от вашего компьютера. Файл на вашем рабочем столе сервер не увидит. Его кладут на сервер или в сетевую папку: <code>\\\\server\\share\\clients_new.csv</code>.</div>'
          },
          {
            t: 'text', title: 'bcp и мастер импорта',
            html: '<p><b>bcp</b> (bulk copy program) — отдельная программа для командной строки. Она умеет и загружать, и выгружать, причём с вашего компьютера:</p>' +
              '<pre>bcp Bank.dbo.Clients out clients.csv -c -t, -S server01 -T\nbcp Bank.dbo.ClientsNew in clients_new.csv -c -t, -S server01 -T</pre>' +
              '<p><code>out</code> — выгрузить, <code>in</code> — загрузить, <code>-c</code> — обычный текст, <code>-t,</code> — разделитель запятая, <code>-S</code> — имя сервера, <code>-T</code> — вход под своей учётной записью Windows.</p>' +
              '<div class="tip"><b>Разовая загрузка</b>Если командная строка на работе закрыта, а файл нужен один раз, в SQL Server Management Studio есть мастер: правой кнопкой по базе → «Задачи» → «Импорт неструктурированного файла». Он сам создаст таблицу и предложит типы.</div>'
          },
          {
            t: 'quiz', id: 'm17l1q1',
            q: '<p>Файл <code>C:\\Data\\pay.csv</code> лежит на вашем ноутбуке. Вы подключились к рабочему серверу и выполнили <code>BULK INSERT … FROM \'C:\\Data\\pay.csv\'</code>. Что произойдёт?</p>',
            options: ['Файл загрузится с ноутбука', 'Сервер поищет файл на своём диске C: и не найдёт', 'SSMS сама скопирует файл на сервер', 'Загрузится только первая строка'],
            answer: 1,
            explain: 'Команду выполняет сервер, поэтому и путь — его. Файл сначала кладут на сервер или в сетевую папку, к которой у сервера есть доступ.'
          },
          {
            t: 'quiz', id: 'm17l1q2',
            q: '<p>Таблицу <code>Accounts</code> скопировали: <code>SELECT * INTO Accounts2 FROM Accounts</code>. Чего нет у <code>Accounts2</code>?</p>',
            options: ['Строк', 'Имён столбцов', 'Первичного ключа', 'Типов данных'],
            answer: 2,
            explain: 'Копируются столбцы, типы и строки. Ключи, индексы и ограничения нужно создать заново — это модули 18 и 19.'
          }
        ],
        training: [
          {
            t: 'task', id: 'm17l1t1', title: 'Архив закрытых счетов', write: true,
            text: '<p>Создайте таблицу <code>AccountsClosed</code> со столбцами <code>AccountID</code>, <code>ClientID</code>, <code>Currency</code>, <code>CloseDate</code> и сложите в неё все <b>закрытые</b> счета (<code>CloseDate</code> заполнена). Таблицы с таким именем ещё нет. В <code>Accounts</code> ничего не меняйте.</p>',
            solution: 'SELECT AccountID, ClientID, Currency, CloseDate\nINTO AccountsClosed\nFROM Accounts\nWHERE CloseDate IS NOT NULL;',
            probe: ['SELECT * FROM AccountsClosed;', 'SELECT COUNT(*) AS Cnt FROM Accounts;'],
            hint: 'INTO стоит между списком столбцов и FROM.',
            wrong: ['SELECT AccountID, ClientID, Currency, CloseDate INTO AccountsClosed FROM Accounts;', 'SELECT * INTO AccountsClosed FROM Accounts WHERE CloseDate IS NOT NULL;'],
            alsoOk: ['CREATE TABLE AccountsClosed (AccountID int, ClientID int, Currency char(3), CloseDate date); INSERT INTO AccountsClosed SELECT AccountID, ClientID, Currency, CloseDate FROM Accounts WHERE CloseDate IS NOT NULL;']
          },
          {
            t: 'task', id: 'm17l1t2', title: 'Курсы из приёмной', write: true,
            setup: "CREATE TABLE RatesRaw (RateDate varchar(20) NULL, Currency varchar(20) NULL, Rate varchar(20) NULL);\nINSERT INTO RatesRaw (RateDate, Currency, Rate) VALUES ('2026-11-02', 'USD', '87.0500'), ('2026-11-02', 'EUR', '97.8000'), ('2026-11-02', 'RUB', 'н/д'), ('2026-11-03', 'USD', '87.0800'), ('2026-11-31', 'EUR', '97.9100'), ('2026-11-03', 'RUB', '1.0991'), ('итого', NULL, '6');",
            text: '<p>В приёмной <code>RatesRaw</code> три текстовых столбца: <code>RateDate</code>, <code>Currency</code>, <code>Rate</code>. Перенесите в <code>CurrencyRates</code> только те строки, где <b>и дата, и курс</b> читаются: дата — как <code>date</code>, курс — как <code>decimal(10, 4)</code>.</p>',
            solution: 'INSERT INTO CurrencyRates (RateDate, Currency, Rate)\nSELECT TRY_CAST(RateDate AS date), Currency, TRY_CAST(Rate AS decimal(10, 4))\nFROM RatesRaw\nWHERE TRY_CAST(RateDate AS date) IS NOT NULL\n  AND TRY_CAST(Rate AS decimal(10, 4)) IS NOT NULL;',
            probe: ["SELECT * FROM CurrencyRates WHERE RateDate >= '20261030';", 'SELECT COUNT(*) AS Cnt FROM CurrencyRates;'],
            hint: 'Сначала SELECT с TRY_CAST и посмотрите, где получился NULL. Эти строки и отсеивает WHERE.',
            wrong: ['INSERT INTO CurrencyRates (RateDate, Currency, Rate) SELECT RateDate, Currency, Rate FROM RatesRaw;', 'INSERT INTO CurrencyRates (RateDate, Currency, Rate) SELECT TRY_CAST(RateDate AS date), Currency, TRY_CAST(Rate AS decimal(10, 4)) FROM RatesRaw WHERE TRY_CAST(RateDate AS date) IS NOT NULL;', 'INSERT INTO CurrencyRates (RateDate, Currency, Rate) SELECT TRY_CAST(RateDate AS date), Currency, ISNULL(TRY_CAST(Rate AS decimal(10, 4)), 0) FROM RatesRaw WHERE TRY_CAST(RateDate AS date) IS NOT NULL;'],
            alsoOk: ['WITH r AS (SELECT TRY_CONVERT(date, RateDate) AS D, Currency, TRY_CONVERT(decimal(10, 4), Rate) AS R FROM RatesRaw) INSERT INTO CurrencyRates (RateDate, Currency, Rate) SELECT D, Currency, R FROM r WHERE D IS NOT NULL AND R IS NOT NULL;']
          },
          {
            t: 'order', id: 'm17l1t3',
            q: '<p>Филиал прислал файл с платежами. Расставьте шаги загрузки.</p>',
            items: ['Загрузить файл в приёмную таблицу', 'Найти строки, которые не читаются или повторяются', 'Перенести хорошие строки в рабочую таблицу', 'Отправить список ошибок в филиал', 'Очистить приёмную к следующему утру'],
            explain: 'Приёмную очищают в конце, когда хорошее уже перенесено, а плохое записано в список ошибок.'
          },
          {
            t: 'task', id: 'm17l1t4', title: 'Удалить порциями', write: true,
            text: '<p>Удалите из <code>CurrencyRates</code> все курсы <b>за 2025 год</b> (раньше 1 января 2026) порциями: не больше <b>200 строк</b> за одну команду. Цикл должен остановиться сам.</p>',
            starter: "DECLARE @n int = 1;\n\nWHILE @n > 0\nBEGIN\n    -- удалить порцию\n\n    SET @n = @@ROWCOUNT;\nEND;",
            solution: "DECLARE @n int = 1;\n\nWHILE @n > 0\nBEGIN\n    DELETE TOP (200)\n    FROM CurrencyRates\n    WHERE RateDate < '20260101';\n\n    SET @n = @@ROWCOUNT;\nEND;",
            probe: ['SELECT * FROM CurrencyRates;'],
            check: { require: [['\\bWHILE\\b', 'Повторять порции должен цикл WHILE.'], ['\\bTOP\\s*\\(?\\s*200\\b', 'Ограничьте порцию: DELETE TOP (200).']] },
            hint: 'Внутрь цикла нужна одна команда DELETE TOP (200) с условием на дату. Сразу после неё — @@ROWCOUNT.',
            wrong: ["DELETE TOP (200) FROM CurrencyRates WHERE RateDate < '20260101'; WHILE 1 = 0 PRINT 1;", "DECLARE @n int = 1; WHILE @n > 0 BEGIN DELETE TOP (200) FROM CurrencyRates; SET @n = @@ROWCOUNT; END;", "DECLARE @n int = 1; WHILE @n <= 3 BEGIN DELETE TOP (200) FROM CurrencyRates WHERE RateDate < '20260101'; SET @n += 1; END;"],
            alsoOk: ["WHILE EXISTS (SELECT 1 FROM CurrencyRates WHERE RateDate < '20260101') DELETE TOP (200) FROM CurrencyRates WHERE RateDate < '20260101';", "SELECT 1; WHILE @@ROWCOUNT > 0 DELETE TOP (200) FROM CurrencyRates WHERE RateDate < '20260101';"]
          },
          {
            t: 'quiz', id: 'm17l1t5',
            q: '<p>Зачем в приёмной таблице все столбцы делают текстовыми?</p>',
            options: ['Текст занимает меньше места', 'Чтобы одна плохая дата не остановила всю загрузку', 'BULK INSERT не умеет числа и даты', 'Так требует формат CSV'],
            answer: 1,
            explain: 'В столбец date слово «вчера» не войдёт, и загрузка споткнётся. В текстовый столбец войдёт всё, а проверим мы уже внутри базы через TRY_CAST.'
          }
        ]
      },
      /* ==================== Урок 2 ==================== */
      {
        id: 'm17l2', title: 'MERGE: сверить два списка', minutes: 17,
        steps: [
          {
            t: 'text', title: 'Свежий справочник каждое утро',
            html: '<p>Логистика ведёт список банкоматов и каждое утро присылает его целиком. За сутки один банкомат переехал, у другого подняли лимит, один убрали, один поставили. Наш справочник должен стать таким же.</p>' +
              '<p>Сравниваем два списка по номеру банкомата. Каждая строка попадает в один из трёх случаев:</p>' +
              '<table><tr><th>Где есть номер</th><th>Что делаем</th></tr>' +
              '<tr><td>и у нас, и в свежем списке</td><td>обновляем — <code>UPDATE</code></td></tr>' +
              '<tr><td>только в свежем списке</td><td>добавляем — <code>INSERT</code></td></tr>' +
              '<tr><td>только у нас</td><td>удаляем — <code>DELETE</code></td></tr></table>'
          },
          {
            t: 'example', title: 'Тремя командами', write: true, setup: ATMS_NEW, html: ATMS_TEXT,
            sql: 'UPDATE t\nSET City = s.City, Address = s.Address, LimitKGS = s.LimitKGS\nFROM Atms t\nJOIN AtmsNew s ON s.AtmID = t.AtmID;\n\nINSERT INTO Atms (AtmID, City, Address, LimitKGS)\nSELECT s.AtmID, s.City, s.Address, s.LimitKGS\nFROM AtmsNew s\nWHERE NOT EXISTS (SELECT 1 FROM Atms t WHERE t.AtmID = s.AtmID);\n\nDELETE t\nFROM Atms t\nWHERE NOT EXISTS (SELECT 1 FROM AtmsNew s WHERE s.AtmID = t.AtmID);\n\nSELECT * FROM Atms;',
            after: '<p>Всё это вы уже умеете по модулю 16. Способ рабочий и понятный. На настоящем сервере три команды берут в одну транзакцию, чтобы никто не увидел справочник на полпути.</p>'
          },
          {
            t: 'text', title: 'То же одной командой',
            html: '<p><code>MERGE</code> сравнивает две таблицы один раз и для каждого случая выполняет своё действие:</p>' +
              '<pre class="sql">MERGE Atms AS t                       -- цель (target): что меняем\nUSING AtmsNew AS s                    -- источник (source): с чем сверяем\n   ON s.AtmID = t.AtmID               -- по какому ключу\nWHEN MATCHED THEN                     -- есть и там, и там\n    UPDATE SET City = s.City, …\nWHEN NOT MATCHED BY TARGET THEN       -- есть только в источнике\n    INSERT (AtmID, City, …) VALUES (s.AtmID, s.City, …)\nWHEN NOT MATCHED BY SOURCE THEN       -- есть только у нас\n    DELETE;</pre>' +
              '<ul><li>В <code>UPDATE</code> и <code>DELETE</code> внутри <code>MERGE</code> имя таблицы не пишут: цель уже названа.</li>' +
              '<li>Веток может быть одна, две или три. Не нужно удалять — просто не пишите третью.</li>' +
              '<li>После <code>MATCHED</code> можно добавить условие через <code>AND</code>.</li>' +
              '<li>В конце — обязательно <b>точка с запятой</b>, иначе ошибка 10713.</li></ul>'
          },
          {
            t: 'example', title: 'MERGE с отчётом', write: true, setup: ATMS_NEW, html: ATMS_TEXT,
            sql: 'MERGE Atms AS t\nUSING AtmsNew AS s\n   ON s.AtmID = t.AtmID\nWHEN MATCHED AND (t.City <> s.City OR t.Address <> s.Address OR t.LimitKGS <> s.LimitKGS) THEN\n    UPDATE SET City = s.City, Address = s.Address, LimitKGS = s.LimitKGS\nWHEN NOT MATCHED BY TARGET THEN\n    INSERT (AtmID, City, Address, LimitKGS)\n    VALUES (s.AtmID, s.City, s.Address, s.LimitKGS)\nWHEN NOT MATCHED BY SOURCE THEN\n    DELETE\nOUTPUT $action AS WhatHappened,\n       ISNULL(inserted.AtmID, deleted.AtmID) AS AtmID,\n       deleted.Address AS OldAddress, inserted.Address AS NewAddress,\n       deleted.LimitKGS AS OldLimit, inserted.LimitKGS AS NewLimit;\n\nSELECT * FROM Atms;',
            after: '<p><code>$action</code> — слово, которое есть только у <code>MERGE</code>: что случилось со строкой. Банкомата 1 в отчёте нет: у него ничего не поменялось, и условие после <code>MATCHED AND</code> не дало переписывать строку впустую.</p>' +
              '<p>Уберите это условие — и в отчёте появится лишний <code>UPDATE</code>.</p>'
          },
          {
            t: 'example', title: 'Ловушка 1: повтор в источнике', write: true, expectError: true, setup: ATMS_NEW,
            sql: "-- Логистика по ошибке прислала банкомат 2 дважды\nINSERT INTO AtmsNew (AtmID, City, Address, LimitKGS)\nVALUES (2, N'Бишкек', N'ул. Киевская, 48', 45000);\n\nMERGE Atms AS t\nUSING AtmsNew AS s\n   ON s.AtmID = t.AtmID\nWHEN MATCHED THEN\n    UPDATE SET LimitKGS = s.LimitKGS;",
            after: '<p>Лимит 60 000 или 45 000? Сервер не выбирает за вас: ошибка 8672, ничего не изменено. И это хорошо — <code>UPDATE … FROM … JOIN</code> в такой же ситуации молча взял бы одну из двух строк. Источник сначала чистят от повторов: приём с <code>ROW_NUMBER</code> из модуля 16.</p>'
          },
          {
            t: 'example', title: 'Ловушка 2: прислали не весь список', write: true, setup: ATMS_NEW,
            html: '<p>Сегодня пришли банкоматы только по Ошу. Команда та же:</p>',
            sql: "DELETE FROM AtmsNew WHERE City <> N'Ош';   -- в списке остался один Ош\n\nMERGE Atms AS t\nUSING AtmsNew AS s\n   ON s.AtmID = t.AtmID\nWHEN MATCHED THEN\n    UPDATE SET Address = s.Address, LimitKGS = s.LimitKGS\nWHEN NOT MATCHED BY SOURCE THEN\n    DELETE;\n\nSELECT * FROM Atms;",
            after: '<p>Бишкек исчез. Для команды «нет в источнике» означает «удалить», а почему его там нет — ей неизвестно.</p>' +
              '<p>Ограничьте ветку: <code>WHEN NOT MATCHED BY SOURCE AND t.City = N\'Ош\' THEN</code>. А если удалять не нужно совсем, пометьте строку: <code>UPDATE SET IsActive = 0</code>.</p>' +
              '<p>Условие ставят именно <b>в ветку</b>, а не в <code>ON</code>. В <code>ON</code> пишут только сравнение ключей, иначе пары перестанут находиться и строки задвоятся.</p>'
          },
          {
            t: 'text', title: 'MERGE или отдельные команды',
            html: '<p>Документация Microsoft советует <code>MERGE</code> там, где условия сложные и действий несколько. Если нужно только обновить одну таблицу по другой, обычные <code>INSERT</code>, <code>UPDATE</code> и <code>DELETE</code> работают быстрее, и читать их проще.</p>' +
              '<p>Самая частая задача — «есть строка — обнови, нет — добавь» — решается двумя командами:</p>' +
              '<pre class="sql">UPDATE Limits SET DayLimit = 50000 WHERE ClientID = 15;\n\nIF @@ROWCOUNT = 0\n    INSERT INTO Limits (ClientID, DayLimit) VALUES (15, 50000);</pre>' +
              '<div class="note"><b>Когда загрузок несколько сразу</b>Если две программы одновременно решат, что строки ещё нет, обе попробуют её добавить, и вторая получит ошибку о повторе ключа. С <code>MERGE</code> это тоже случается. Помогает подсказка <code>MERGE Atms WITH (HOLDLOCK) AS t</code>: она держит место занятым до конца команды. Подробнее о блокировках — в модуле 24.</div>'
          },
          {
            t: 'quiz', id: 'm17l2q1',
            q: '<p>В таблице 100 банкоматов. Источник <code>MERGE</code> по ошибке оказался <b>пустым</b>, а в команде есть ветка <code>WHEN NOT MATCHED BY SOURCE THEN DELETE</code>. Что произойдёт?</p>',
            options: ['Ничего: сверять не с чем', 'Ошибка: источник пуст', 'Удалятся все 100 банкоматов', 'Удалятся только те, что изменились'],
            answer: 2,
            explain: 'Ни одной строки нет в источнике — значит, под ветку попадают все. Перед MERGE с удалением проверяют, что источник не пуст и похож на вчерашний по числу строк.'
          },
          {
            t: 'quiz', id: 'm17l2q2',
            q: '<p>Что означает <code>WHEN NOT MATCHED BY TARGET</code>?</p>',
            options: ['Строка есть в источнике, но её нет в нашей таблице', 'Строка есть у нас, но её нет в источнике', 'Строка есть и там, и там, но отличается', 'Ключ в обеих таблицах пуст'],
            answer: 0,
            explain: 'Target — цель, то есть наша таблица. «Не найдена в цели» — значит, строка новая и её нужно добавить. Слова BY TARGET можно опустить: это значение по умолчанию.'
          }
        ],
        training: [
          {
            t: 'task', id: 'm17l2t1', title: 'Лимиты по картам', write: true,
            setup: 'CREATE TABLE Limits (ClientID int NOT NULL PRIMARY KEY, DayLimit int NOT NULL);\nINSERT INTO Limits (ClientID, DayLimit) VALUES (2, 30000), (7, 50000), (15, 20000);\nCREATE TABLE LimitsNew (ClientID int NOT NULL PRIMARY KEY, DayLimit int NOT NULL);\nINSERT INTO LimitsNew (ClientID, DayLimit) VALUES (7, 80000), (15, 20000), (31, 40000);',
            text: '<p>Клиенты через приложение поменяли дневные лимиты. Перенесите изменения из <code>LimitsNew</code> в <code>Limits</code> (<code>ClientID</code>, <code>DayLimit</code>): у кого лимит уже есть — обновите, у кого нет — добавьте. Из <code>Limits</code> <b>никого не удаляйте</b>. Способ — любой.</p>',
            solution: 'MERGE Limits AS t\nUSING LimitsNew AS s\n   ON s.ClientID = t.ClientID\nWHEN MATCHED THEN\n    UPDATE SET DayLimit = s.DayLimit\nWHEN NOT MATCHED THEN\n    INSERT (ClientID, DayLimit) VALUES (s.ClientID, s.DayLimit);',
            probe: ['SELECT * FROM Limits;'],
            hint: 'Две ветки MERGE или две команды: UPDATE с JOIN и INSERT с NOT EXISTS.',
            wrong: ['UPDATE t SET DayLimit = s.DayLimit FROM Limits t JOIN LimitsNew s ON s.ClientID = t.ClientID;', 'MERGE Limits AS t USING LimitsNew AS s ON s.ClientID = t.ClientID WHEN MATCHED THEN UPDATE SET DayLimit = s.DayLimit WHEN NOT MATCHED THEN INSERT (ClientID, DayLimit) VALUES (s.ClientID, s.DayLimit) WHEN NOT MATCHED BY SOURCE THEN DELETE;', 'DELETE FROM Limits; INSERT INTO Limits SELECT * FROM LimitsNew;'],
            alsoOk: ['UPDATE t SET DayLimit = s.DayLimit FROM Limits t JOIN LimitsNew s ON s.ClientID = t.ClientID; INSERT INTO Limits (ClientID, DayLimit) SELECT s.ClientID, s.DayLimit FROM LimitsNew s WHERE NOT EXISTS (SELECT 1 FROM Limits t WHERE t.ClientID = s.ClientID);', 'DELETE FROM Limits WHERE ClientID IN (SELECT ClientID FROM LimitsNew); INSERT INTO Limits SELECT ClientID, DayLimit FROM LimitsNew;']
          },
          {
            t: 'order', id: 'm17l2t2',
            q: '<p>Соберите команду из строк.</p>',
            items: ['MERGE Limits AS t', 'USING LimitsNew AS s', 'ON s.ClientID = t.ClientID', 'WHEN MATCHED THEN UPDATE SET DayLimit = s.DayLimit', 'WHEN NOT MATCHED BY SOURCE THEN DELETE', 'OUTPUT $action, deleted.ClientID;'],
            explain: 'Цель, источник, ключ, потом ветки. OUTPUT стоит последним, после всех веток.'
          },
          {
            t: 'task', id: 'm17l2t3', title: 'Телефоны филиалов', write: true,
            setup: "CREATE TABLE BranchPhones (BranchID int NOT NULL PRIMARY KEY, Phone varchar(20) NOT NULL);\nINSERT INTO BranchPhones (BranchID, Phone) VALUES (1, '0312 61-00-01'), (2, '0312 61-00-02'), (4, '03222 5-10-10'), (8, '03422 5-22-33');\nCREATE TABLE BranchPhonesNew (BranchID int NOT NULL PRIMARY KEY, Phone varchar(20) NOT NULL);\nINSERT INTO BranchPhonesNew (BranchID, Phone) VALUES (1, '0312 61-00-01'), (2, '0312 61-77-02'), (3, '0312 61-00-03'), (4, '03222 5-10-10'), (5, '03722 5-40-50');",
            text: '<p>Секретарь прислал полный список телефонов <code>BranchPhonesNew</code>. Приведите <code>BranchPhones</code> (<code>BranchID</code>, <code>Phone</code>) к этому списку <b>одной командой</b> <code>MERGE</code>: изменившиеся телефоны обновить, новые филиалы добавить, а те, которых в списке нет, удалить.</p>',
            solution: 'MERGE BranchPhones AS t\nUSING BranchPhonesNew AS s\n   ON s.BranchID = t.BranchID\nWHEN MATCHED AND t.Phone <> s.Phone THEN\n    UPDATE SET Phone = s.Phone\nWHEN NOT MATCHED BY TARGET THEN\n    INSERT (BranchID, Phone) VALUES (s.BranchID, s.Phone)\nWHEN NOT MATCHED BY SOURCE THEN\n    DELETE;',
            probe: ['SELECT * FROM BranchPhones;'],
            check: { require: [['\\bMERGE\\b', 'Решите задачу одной командой MERGE.']] },
            hint: 'Три ветки: MATCHED, NOT MATCHED BY TARGET, NOT MATCHED BY SOURCE. И точка с запятой в конце.',
            wrong: ['MERGE BranchPhones AS t USING BranchPhonesNew AS s ON s.BranchID = t.BranchID WHEN MATCHED THEN UPDATE SET Phone = s.Phone WHEN NOT MATCHED BY TARGET THEN INSERT (BranchID, Phone) VALUES (s.BranchID, s.Phone);', 'MERGE BranchPhones AS t USING BranchPhonesNew AS s ON s.BranchID = t.BranchID AND s.Phone = t.Phone WHEN NOT MATCHED BY SOURCE THEN DELETE;', 'MERGE BranchPhones AS t USING BranchPhonesNew AS s ON s.BranchID = t.BranchID WHEN MATCHED THEN DELETE WHEN NOT MATCHED BY TARGET THEN INSERT (BranchID, Phone) VALUES (s.BranchID, s.Phone);'],
            alsoOk: ['MERGE INTO BranchPhones t USING BranchPhonesNew s ON t.BranchID = s.BranchID WHEN NOT MATCHED BY SOURCE THEN DELETE WHEN NOT MATCHED THEN INSERT VALUES (s.BranchID, s.Phone) WHEN MATCHED THEN UPDATE SET t.Phone = s.Phone;']
          },
          {
            t: 'task', id: 'm17l2t4', title: 'Почините загрузку', write: true,
            setup: "CREATE TABLE Prices (ServiceID int NOT NULL PRIMARY KEY, Price decimal(10, 2) NOT NULL);\nINSERT INTO Prices (ServiceID, Price) VALUES (1, 50), (2, 120), (3, 300);\nCREATE TABLE PricesNew (ServiceID int NOT NULL, Price decimal(10, 2) NOT NULL, SentAt datetime2(0) NOT NULL);\nINSERT INTO PricesNew (ServiceID, Price, SentAt) VALUES (1, 60, '2026-11-02 09:00'), (2, 130, '2026-11-02 09:00'), (2, 150, '2026-11-02 11:30'), (4, 80, '2026-11-02 09:00'), (4, 90, '2026-11-02 10:15'), (3, 300, '2026-11-02 09:00');",
            text: '<p>Тарифы за день присылали несколько раз, и загрузка падает с ошибкой 8672. Исправьте команду: для каждой услуги (<code>ServiceID</code>) берите из <code>PricesNew</code> только <b>последнюю</b> присланную цену (по <code>SentAt</code>). Есть услуга — обновить цену, нет — добавить.</p>',
            starter: 'MERGE Prices AS t\nUSING PricesNew AS s\n   ON s.ServiceID = t.ServiceID\nWHEN MATCHED THEN\n    UPDATE SET Price = s.Price\nWHEN NOT MATCHED THEN\n    INSERT (ServiceID, Price) VALUES (s.ServiceID, s.Price);',
            solution: 'WITH LastPrices AS (\n    SELECT ServiceID, Price,\n           ROW_NUMBER() OVER (PARTITION BY ServiceID ORDER BY SentAt DESC) AS rn\n    FROM PricesNew\n)\nMERGE Prices AS t\nUSING (SELECT ServiceID, Price FROM LastPrices WHERE rn = 1) AS s\n   ON s.ServiceID = t.ServiceID\nWHEN MATCHED THEN\n    UPDATE SET Price = s.Price\nWHEN NOT MATCHED THEN\n    INSERT (ServiceID, Price) VALUES (s.ServiceID, s.Price);',
            probe: ['SELECT * FROM Prices;'],
            hint: 'После USING может стоять подзапрос в скобках. Оставьте в нём по одной строке на услугу — ROW_NUMBER из модуля 16.',
            wrong: ['MERGE Prices AS t USING (SELECT ServiceID, MIN(Price) AS Price FROM PricesNew GROUP BY ServiceID) AS s ON s.ServiceID = t.ServiceID WHEN MATCHED THEN UPDATE SET Price = s.Price WHEN NOT MATCHED THEN INSERT (ServiceID, Price) VALUES (s.ServiceID, s.Price);', 'MERGE Prices AS t USING PricesNew AS s ON s.ServiceID = t.ServiceID WHEN MATCHED THEN UPDATE SET Price = s.Price WHEN NOT MATCHED THEN INSERT (ServiceID, Price) VALUES (s.ServiceID, s.Price);'],
            alsoOk: ['MERGE Prices AS t USING (SELECT p.ServiceID, p.Price FROM PricesNew p WHERE p.SentAt = (SELECT MAX(q.SentAt) FROM PricesNew q WHERE q.ServiceID = p.ServiceID)) AS s ON s.ServiceID = t.ServiceID WHEN MATCHED THEN UPDATE SET Price = s.Price WHEN NOT MATCHED THEN INSERT VALUES (s.ServiceID, s.Price);']
          },
          {
            t: 'quiz', id: 'm17l2t5',
            q: '<p>Где правильно написать, что удалять можно только банкоматы Оша?</p>',
            options: ["<code>ON s.AtmID = t.AtmID AND t.City = N'Ош'</code>", "<code>WHEN NOT MATCHED BY SOURCE AND t.City = N'Ош' THEN DELETE</code>", "<code>DELETE WHERE t.City = N'Ош'</code> внутри ветки", "<code>USING AtmsNew AS s WHERE t.City = N'Ош'</code>"],
            answer: 1,
            explain: 'Условие добавляют к самой ветке через AND. В ON держат только ключ: с лишним условием строки Бишкека перестанут находить свою пару.'
          }
        ]
      },
      /* ==================== Урок 3 ==================== */
      {
        id: 'm17l3', title: 'Номера строк: IDENTITY, SEQUENCE, GUID', minutes: 18,
        steps: [
          {
            t: 'text', title: 'Кто придумывает номер',
            html: '<p>Новой заявке нужен номер, которого ещё ни у кого нет. Первая мысль — взять самый большой и прибавить один:</p>' +
              '<pre class="sql">SELECT MAX(RequestID) + 1 FROM Requests;   -- так не делают</pre>' +
              '<p>Пока вы один, это работает. Но два кассира нажали «Сохранить» одновременно, оба увидели максимум 500 и оба решили, что следующий — 501. Второй получит ошибку о повторе ключа, а если ключа нет — две заявки с одним номером.</p>' +
              '<p>Номера должен раздавать кто-то один. Для этого в SQL Server есть три способа:</p>' +
              '<ul><li><b>IDENTITY</b> — счётчик внутри одной таблицы;</li><li><b>SEQUENCE</b> — счётчик сам по себе, один на несколько таблиц;</li><li><b>GUID</b> — случайный номер, который не повторится и без счётчика.</li></ul>'
          },
          {
            t: 'example', title: 'IDENTITY: заявка и её строки', write: true,
            setup: "CREATE TABLE CardOrders (OrderID int IDENTITY(1,1) PRIMARY KEY, ClientID int NOT NULL, CreatedOn date NOT NULL DEFAULT '20261102');\nCREATE TABLE CardOrderItems (OrderID int NOT NULL REFERENCES CardOrders (OrderID), CardType nvarchar(30) NOT NULL, Qty int NOT NULL);\nINSERT INTO CardOrders (ClientID) VALUES (3), (8);",
            html: '<p>Клиент заказывает карты. Заявка — в <code>CardOrders</code>, какие карты и сколько — в <code>CardOrderItems</code>. Во второй таблице нужен номер заявки, а его только что придумал сервер. Как его узнать?</p>',
            sql: "DECLARE @id int;\n\nINSERT INTO CardOrders (ClientID)\nVALUES (15);\n\nSET @id = SCOPE_IDENTITY();   -- номер, который получила заявка\n\nINSERT INTO CardOrderItems (OrderID, CardType, Qty)\nVALUES (@id, N'Элкарт', 1),\n       (@id, N'Visa Gold', 2);\n\nSELECT * FROM CardOrders;\nSELECT * FROM CardOrderItems;",
            after: '<p>В описании столбца стоит <code>IDENTITY(1,1)</code>: начать с 1, прибавлять по 1. Столбец с <code>IDENTITY</code> в <code>INSERT</code> не называют.</p>' +
              '<p><code>SCOPE_IDENTITY()</code> возвращает последний номер, выданный <b>вашей</b> командой. Соседний кассир мог вставить свою заявку в ту же секунду — его номер вы не получите.</p>'
          },
          {
            t: 'text', title: 'Три похожие функции',
            html: '<table><tr><th>Функция</th><th>Чей номер вернёт</th></tr>' +
              '<tr><td><code>SCOPE_IDENTITY()</code></td><td>последний из вашего сеанса и <b>вашего кода</b>. Берите её</td></tr>' +
              '<tr><td><code>@@IDENTITY</code></td><td>последний из вашего сеанса, <b>даже если его выдал триггер</b></td></tr>' +
              '<tr><td><code>IDENT_CURRENT(\'Таблица\')</code></td><td>последний в этой таблице, <b>кто бы его ни получил</b></td></tr></table>' +
              '<p>Добавили сразу много строк? Одной функции мало: номера всех новых строк вернёт <code>OUTPUT inserted.OrderID</code>.</p>'
          },
          {
            t: 'example', title: 'Как @@IDENTITY обманывает', write: true,
            setup: "CREATE TABLE CardOrders (OrderID int IDENTITY(1,1) PRIMARY KEY, ClientID int NOT NULL);\nCREATE TABLE OrderLog (LogID int IDENTITY(500,1) PRIMARY KEY, OrderID int NOT NULL);\nGO\nCREATE TRIGGER trg_CardOrders ON CardOrders AFTER INSERT AS\nBEGIN\n    SET NOCOUNT ON;\n    INSERT INTO OrderLog (OrderID) SELECT OrderID FROM inserted;\nEND;",
            html: '<p>Администратор включил журнал: на каждую новую заявку срабатывает <b>триггер</b> — код, который сервер запускает сам, — и добавляет строку в <code>OrderLog</code>. Там свой счётчик, он начинается с 500.</p>',
            sql: "INSERT INTO CardOrders (ClientID)\nVALUES (15);\n\nSELECT SCOPE_IDENTITY() AS ScopeId,\n       @@IDENTITY AS LastId,\n       IDENT_CURRENT('CardOrders') AS TableId;",
            after: '<p>Заявка получила номер 1, а <code>@@IDENTITY</code> вернул 500 — номер строки журнала. Программа с <code>@@IDENTITY</code> работала годами и сломалась в день, когда в базу добавили журнал.</p>'
          },
          {
            t: 'example', title: 'В номерах бывают дыры', write: true, expectError: true,
            setup: 'CREATE TABLE Receipts (ReceiptID int IDENTITY(1,1) PRIMARY KEY, Amount decimal(18, 2) NOT NULL CHECK (Amount > 0));',
            sql: 'INSERT INTO Receipts (Amount) VALUES (100);\n\nINSERT INTO Receipts (Amount) VALUES (-5);   -- не пройдёт проверку\n\nBEGIN TRANSACTION;\nINSERT INTO Receipts (Amount) VALUES (200);\nROLLBACK;                                    -- передумали\n\nINSERT INTO Receipts (Amount) VALUES (300);\n\nSELECT * FROM Receipts;',
            after: '<p>Чеки 1 и 4. Номера 2 и 3 потрачены на вставку с ошибкой и на отменённую: счётчик назад не идёт. После внезапной перезагрузки сервера номера могут прыгнуть сразу на сотню или тысячу — сервер берёт их про запас.</p>' +
              '<div class="note"><b>Дыры — это нормально</b><code>IDENTITY</code> обещает следующий номер, а не номера подряд. Уникальность тоже держит не он, а ключ: поэтому рядом пишут <code>PRIMARY KEY</code>. Если по закону нумерация документов обязана быть сплошной, для неё делают отдельный механизм.</div>'
          },
          {
            t: 'example', title: 'Вставить свой номер', write: true,
            setup: "CREATE TABLE Contracts (ContractID int IDENTITY(1,1) PRIMARY KEY, Title nvarchar(50) NOT NULL);\nINSERT INTO Contracts (Title) VALUES (N'Аренда'), (N'Охрана'), (N'Связь');\nDELETE FROM Contracts WHERE ContractID = 2;",
            html: '<p>Договор 2 удалили по ошибке. Его нужно вернуть с <b>тем же</b> номером, но номера раздаёт сервер. На время переходим на ручное управление:</p>',
            sql: "SET IDENTITY_INSERT Contracts ON;\n\nINSERT INTO Contracts (ContractID, Title)\nVALUES (2, N'Охрана');\n\nSET IDENTITY_INSERT Contracts OFF;\n\nINSERT INTO Contracts (Title) VALUES (N'Уборка');\n\nSELECT * FROM Contracts ORDER BY ContractID;",
            after: '<p>Без <code>SET IDENTITY_INSERT … ON</code> была бы ошибка 544. Список столбцов здесь обязателен. Включить режим можно только для одной таблицы за раз, поэтому его сразу выключают.</p>' +
              '<p>Вставите номер больше текущего — счётчик продолжит уже с него. Попробуйте <code>100</code> вместо <code>2</code>.</p>'
          },
          {
            t: 'example', title: 'SEQUENCE: один счётчик на две таблицы', write: true,
            setup: 'CREATE TABLE DepositContracts (ContractNo int NOT NULL PRIMARY KEY, ClientID int NOT NULL);\nCREATE TABLE LoanContracts (ContractNo int NOT NULL PRIMARY KEY, ClientID int NOT NULL);',
            html: '<p>Договоры вкладов и кредитов лежат в разных таблицах, но нумерация в банке общая. <code>IDENTITY</code> живёт внутри одной таблицы и здесь не поможет.</p>',
            sql: 'CREATE SEQUENCE ContractNo AS int\n    START WITH 1001\n    INCREMENT BY 1;\n\nINSERT INTO DepositContracts (ContractNo, ClientID)\nVALUES (NEXT VALUE FOR ContractNo, 15);\n\nINSERT INTO LoanContracts (ContractNo, ClientID)\nVALUES (NEXT VALUE FOR ContractNo, 40);\n\nINSERT INTO DepositContracts (ContractNo, ClientID)\nVALUES (NEXT VALUE FOR ContractNo, 77);\n\nSELECT * FROM DepositContracts;\nSELECT * FROM LoanContracts;',
            after: '<p>Номера 1001, 1002, 1003 разошлись по двум таблицам без повторов. <b>Последовательность</b> (sequence) — отдельный объект базы, как аппарат с талонами: кто подошёл, тот и взял следующий.</p>' +
              '<ul><li>Номер можно узнать <b>до</b> вставки: <code>SELECT NEXT VALUE FOR ContractNo</code>.</li>' +
              '<li>Её можно поставить значением по умолчанию: <code>DEFAULT (NEXT VALUE FOR ContractNo)</code>.</li>' +
              '<li>Начать счёт заново — <code>ALTER SEQUENCE ContractNo RESTART WITH 1</code>.</li>' +
              '<li>Дыры здесь тоже бывают: взятый номер назад не вернётся.</li></ul>'
          },
          {
            t: 'text', title: 'GUID: номер без счётчика',
            html: '<p>Восемь филиалов работают без связи с центром, а ночью их базы сливают в одну. Заявка № 5 есть в каждом филиале. Чтобы номера не столкнулись, их берут случайными и очень длинными:</p>' +
              '<pre class="sql">SELECT NEWID();   -- например, 6F9619FF-8B86-D011-B42D-00C04FC964FF</pre>' +
              '<p>Тип такого столбца — <code>UNIQUEIDENTIFIER</code>, а сам номер называют GUID. Два одинаковых не выпадут, даже если компьютеры никогда не видели друг друга.</p>' +
              '<table><tr><th></th><th>IDENTITY</th><th>SEQUENCE</th><th>GUID</th></tr>' +
              '<tr><td>Размер</td><td>4 байта (<code>int</code>)</td><td>как у выбранного типа</td><td>16 байт</td></tr>' +
              '<tr><td>Продиктовать по телефону</td><td>легко</td><td>легко</td><td>мучительно</td></tr>' +
              '<tr><td>Не повторится в другой таблице</td><td>нет</td><td>да, если счётчик общий</td><td>да</td></tr>' +
              '<tr><td>Не повторится на другом сервере</td><td>нет</td><td>нет</td><td>да</td></tr>' +
              '<tr><td>Когда брать</td><td>обычная таблица</td><td>общая нумерация, номер нужен заранее</td><td>данные рождаются в разных местах</td></tr></table>' +
              '<div class="note">Случайные номера ложатся в таблицу вразброс, и большие таблицы от этого работают медленнее. Для значения по умолчанию есть <code>NEWSEQUENTIALID()</code>: такие GUID растут по порядку.</div>'
          },
          {
            t: 'quiz', id: 'm17l3q1',
            q: '<p>Последняя заявка в таблице — № 40. Вставку № 41 отменили через <code>ROLLBACK</code>. Какой номер получит следующая заявка?</p>',
            options: ['41', '42', '40', 'Любой свободный'],
            answer: 1,
            explain: 'Номер 41 уже выдан, и отмена его не возвращает. Счётчик идёт только вперёд.'
          },
          {
            t: 'quiz', id: 'm17l3q2',
            q: '<p>Счета-фактуры и накладные лежат в двух таблицах, но номера у них общие, без повторов. Что выбрать?</p>',
            options: ['IDENTITY в обеих таблицах', 'MAX + 1 из обеих таблиц', 'Одну SEQUENCE на обе таблицы', 'IDENTITY в одной таблице, во второй — ручной ввод'],
            answer: 2,
            explain: 'IDENTITY ничего не знает о соседней таблице. Последовательность — отдельный счётчик, и им могут пользоваться сколько угодно таблиц.'
          }
        ],
        training: [
          {
            t: 'task', id: 'm17l3t1', title: 'Обращение и сообщения', write: true,
            setup: "CREATE TABLE Tickets (TicketID int IDENTITY(1,1) PRIMARY KEY, ClientID int NOT NULL, Topic nvarchar(100) NOT NULL);\nCREATE TABLE TicketMessages (MessageID int IDENTITY(1,1) PRIMARY KEY, TicketID int NOT NULL REFERENCES Tickets (TicketID), Body nvarchar(200) NOT NULL);\nCREATE TABLE TicketLog (LogID int IDENTITY(100,1) PRIMARY KEY, TicketID int NOT NULL);\nINSERT INTO Tickets (ClientID, Topic) VALUES (3, N'Не пришла СМС'), (8, N'Комиссия');\nGO\nCREATE TRIGGER trg_Tickets ON Tickets AFTER INSERT AS\nBEGIN\n    SET NOCOUNT ON;\n    INSERT INTO TicketLog (TicketID) SELECT TicketID FROM inserted;\nEND;",
            text: '<p>Клиент 15 обратился в поддержку. Добавьте строку в <code>Tickets</code> (<code>ClientID</code>, <code>Topic</code>) с темой <b>Потеряна карта</b>, а потом в <code>TicketMessages</code> (<code>TicketID</code>, <code>Body</code>) — сообщение <b>Прошу заблокировать</b> к этому обращению. Номер обращения не пишите руками, а узнайте у сервера. Учтите, что новые обращения записывает в журнал триггер.</p>',
            solution: "DECLARE @id int;\n\nINSERT INTO Tickets (ClientID, Topic)\nVALUES (15, N'Потеряна карта');\n\nSET @id = SCOPE_IDENTITY();\n\nINSERT INTO TicketMessages (TicketID, Body)\nVALUES (@id, N'Прошу заблокировать');",
            probe: ['SELECT * FROM Tickets;', 'SELECT TicketID, Body FROM TicketMessages;'],
            check: { require: [['SCOPE_IDENTITY|IDENT_CURRENT|\\bOUTPUT\\b|@@IDENTITY', 'Номер обращения узнайте у сервера: SCOPE_IDENTITY().']] },
            hint: 'Функция, которая не замечает триггеры, — в таблице «Три похожие функции».',
            wrong: ["INSERT INTO Tickets (ClientID, Topic) VALUES (15, N'Потеряна карта'); INSERT INTO TicketMessages (TicketID, Body) VALUES (@@IDENTITY, N'Прошу заблокировать');", "INSERT INTO Tickets (ClientID, Topic) VALUES (15, N'Потеряна карта'); INSERT INTO TicketMessages (TicketID, Body) VALUES (3, N'Прошу заблокировать');"],
            alsoOk: ["INSERT INTO Tickets (ClientID, Topic) VALUES (15, N'Потеряна карта'); INSERT INTO TicketMessages (TicketID, Body) VALUES (SCOPE_IDENTITY(), N'Прошу заблокировать');", "DECLARE @t TABLE (id int); INSERT INTO Tickets (ClientID, Topic) OUTPUT inserted.TicketID INTO @t VALUES (15, N'Потеряна карта'); INSERT INTO TicketMessages (TicketID, Body) SELECT id, N'Прошу заблокировать' FROM @t;"]
          },
          {
            t: 'task', id: 'm17l3t2', title: 'Вернуть с прежним номером', write: true,
            setup: "CREATE TABLE Suppliers (SupplierID int IDENTITY(1,1) PRIMARY KEY, Title nvarchar(50) NOT NULL);\nINSERT INTO Suppliers (Title) VALUES (N'Канцторг'), (N'Вода плюс'), (N'Техносервис'), (N'Чистый дом');\nDELETE FROM Suppliers WHERE SupplierID = 3;",
            text: '<p>Из <code>Suppliers</code> (<code>SupplierID</code>, <code>Title</code>) по ошибке удалили поставщика <b>3 — Техносервис</b>. Номер стоит в бумажных договорах, поэтому верните строку именно с номером 3.</p>',
            solution: "SET IDENTITY_INSERT Suppliers ON;\n\nINSERT INTO Suppliers (SupplierID, Title)\nVALUES (3, N'Техносервис');\n\nSET IDENTITY_INSERT Suppliers OFF;",
            probe: ['SELECT * FROM Suppliers;', { sql: "INSERT INTO Suppliers (Title) VALUES (N'Проверка');", msg: 'После правки обычная вставка без номера должна работать.' }, 'SELECT * FROM Suppliers;'],
            hint: 'Включить ручные номера, вставить строку со списком столбцов, выключить.',
            wrong: ["INSERT INTO Suppliers (Title) VALUES (N'Техносервис');", "INSERT INTO Suppliers (SupplierID, Title) VALUES (3, N'Техносервис');"]
          },
          {
            t: 'task', id: 'm17l3t3', title: 'Счётчик накладных', write: true,
            text: '<p>Создайте последовательность <code>InvoiceNo</code> типа <code>int</code> (если тип не назвать, сервер возьмёт <code>bigint</code>). Первый номер — <b>5000</b>, каждый следующий больше на <b>10</b>.</p>',
            solution: 'CREATE SEQUENCE InvoiceNo AS int\n    START WITH 5000\n    INCREMENT BY 10;',
            probe: ['SELECT NEXT VALUE FOR InvoiceNo AS FirstNo;', 'SELECT NEXT VALUE FOR InvoiceNo AS SecondNo;', { sql: "SELECT maximum_value AS MaxNo FROM sys.sequences WHERE name = 'InvoiceNo';", msg: 'Тип последовательности должен быть int: без AS сервер берёт bigint.' }],
            hint: 'START WITH — откуда начать, INCREMENT BY — по сколько прибавлять.',
            wrong: ['CREATE SEQUENCE InvoiceNo AS int START WITH 5000 INCREMENT BY 1;', 'CREATE SEQUENCE InvoiceNo AS int START WITH 10 INCREMENT BY 5000;', 'CREATE SEQUENCE InvoiceNo START WITH 5000 INCREMENT BY 10;'],
            alsoOk: ['CREATE SEQUENCE dbo.InvoiceNo AS INT INCREMENT BY 10 START WITH 5000 MINVALUE 0 NO CYCLE;']
          },
          {
            t: 'task', id: 'm17l3t4', title: 'Номера всех новых строк', write: true,
            setup: "CREATE TABLE Couriers (CourierID int IDENTITY(21,1) PRIMARY KEY, FullName nvarchar(50) NOT NULL);\nINSERT INTO Couriers (FullName) VALUES (N'Токтобек'), (N'Рустам');",
            text: '<p>Приняли трёх курьеров: <b>Айзада</b>, <b>Максат</b>, <b>Олег</b>. Добавьте их в <code>Couriers</code> (<code>CourierID</code> ставит сервер, <code>FullName</code>) <b>одной командой</b> и той же командой верните таблицу с новыми номерами: <code>CourierID</code>, <code>FullName</code>.</p>',
            solution: "INSERT INTO Couriers (FullName)\nOUTPUT inserted.CourierID, inserted.FullName\nVALUES (N'Айзада'), (N'Максат'), (N'Олег');",
            probe: ['SELECT * FROM Couriers;'],
            check: { result: true, names: true, require: [['\\bOUTPUT\\b', 'Номера верните через OUTPUT.']] },
            hint: 'SCOPE_IDENTITY() вернёт только последний номер. Нужен OUTPUT — он стоит перед VALUES.',
            wrong: ["INSERT INTO Couriers (FullName) VALUES (N'Айзада'), (N'Максат'), (N'Олег'); SELECT SCOPE_IDENTITY() AS CourierID, N'Олег' AS FullName;", "INSERT INTO Couriers (FullName) OUTPUT inserted.FullName VALUES (N'Айзада'), (N'Максат'), (N'Олег');"],
            alsoOk: ["INSERT INTO Couriers OUTPUT inserted.* SELECT n FROM (VALUES (N'Айзада'), (N'Максат'), (N'Олег')) AS v(n);"]
          },
          {
            t: 'quiz', id: 'm17l3t5',
            q: '<p>Курьеры записывают доставки в телефоне без интернета, вечером всё уходит в общую базу. Какой ключ не даст записям столкнуться?</p>',
            options: ['IDENTITY в телефоне каждого курьера', 'GUID: UNIQUEIDENTIFIER и NEWID()', 'Номер по порядку за день', 'Время доставки'],
            answer: 1,
            explain: 'У каждого телефона свой счётчик, поэтому доставка № 1 была бы у всех. GUID уникален и без связи с сервером.'
          }
        ]
      }
    ],
    homework: [
      {
        id: 'm17hw1', title: 'Снимок для аудита', write: true,
        text: '<p>Аудиторы просят снимок октября, который больше не изменится. Создайте таблицу <code>AuditOctober</code> со столбцами <code>TransactionID</code>, <code>AccountID</code>, <code>TransDate</code>, <code>Amount</code> и сложите в неё операции за <b>октябрь 2026 года</b> со статусом <b>Проведена</b>.</p>',
        solution: "SELECT TransactionID, AccountID, TransDate, Amount\nINTO AuditOctober\nFROM Transactions\nWHERE Status = N'Проведена'\n  AND TransDate >= '20261001'\n  AND TransDate < '20261101';",
        probe: ['SELECT * FROM AuditOctober;'],
        hint: 'В TransDate есть время, поэтому конец периода — строго меньше 1 ноября.',
        wrong: ["SELECT TransactionID, AccountID, TransDate, Amount INTO AuditOctober FROM Transactions WHERE TransDate >= '20261001' AND TransDate < '20261101';", "SELECT TransactionID, AccountID, TransDate, Amount INTO AuditOctober FROM Transactions WHERE Status = N'Проведена' AND TransDate BETWEEN '20261001' AND '20261030';"],
        alsoOk: ["SELECT TransactionID, AccountID, TransDate, Amount INTO AuditOctober FROM Transactions WHERE Status = N'Проведена' AND YEAR(TransDate) = 2026 AND MONTH(TransDate) = 10;"]
      },
      {
        id: 'm17hw2', title: 'Суммы с пробелами и запятыми', write: true,
        setup: 'CREATE TABLE Leads (LeadID int NOT NULL PRIMARY KEY, FullName nvarchar(100) NOT NULL, Amount decimal(18, 2) NOT NULL);',
        text: '<p>В выгрузке <code>ImportRaw</code> часть сумм записана по-человечески: <code>1 500</code>, <code>2000,75</code>, <code>7 250,50</code>. Терять их жалко. Загрузите в <code>Leads</code> (<code>LeadID</code>, <code>FullName</code>, <code>Amount</code>) строки, у которых сумма читается как <code>decimal(18, 2)</code> <b>после</b> того, как из неё убрали пробелы, а запятую заменили на точку. <code>LeadID</code> — это <code>RowID</code>, у имени уберите пробелы по краям. Строки, где сумму прочитать нельзя, не загружайте.</p>',
        solution: "INSERT INTO Leads (LeadID, FullName, Amount)\nSELECT RowID, TRIM(RawName),\n       TRY_CAST(REPLACE(REPLACE(RawAmount, ' ', ''), ',', '.') AS decimal(18, 2))\nFROM ImportRaw\nWHERE TRY_CAST(REPLACE(REPLACE(RawAmount, ' ', ''), ',', '.') AS decimal(18, 2)) IS NOT NULL;",
        probe: ['SELECT * FROM Leads;'],
        hint: 'Два REPLACE, один внутри другого, а снаружи TRY_CAST. Чтобы не писать это дважды, посчитайте сумму в CTE.',
        wrong: ['INSERT INTO Leads (LeadID, FullName, Amount) SELECT RowID, TRIM(RawName), TRY_CAST(RawAmount AS decimal(18, 2)) FROM ImportRaw WHERE TRY_CAST(RawAmount AS decimal(18, 2)) IS NOT NULL;', "INSERT INTO Leads (LeadID, FullName, Amount) SELECT RowID, TRIM(RawName), TRY_CAST(REPLACE(REPLACE(RawAmount, ' ', ''), ',', '') AS decimal(18, 2)) FROM ImportRaw WHERE TRY_CAST(REPLACE(REPLACE(RawAmount, ' ', ''), ',', '') AS decimal(18, 2)) IS NOT NULL;"],
        alsoOk: ["WITH r AS (SELECT RowID, TRIM(RawName) AS N, TRY_CONVERT(decimal(18, 2), REPLACE(REPLACE(RawAmount, ',', '.'), ' ', '')) AS A FROM ImportRaw) INSERT INTO Leads SELECT RowID, N, A FROM r WHERE A IS NOT NULL;"]
      },
      {
        id: 'm17hw3', title: 'Партнёры: не удалять, а закрывать', write: true,
        setup: "CREATE TABLE Shops (ShopID int NOT NULL PRIMARY KEY, Title nvarchar(50) NOT NULL, Discount int NOT NULL, IsActive bit NOT NULL DEFAULT 1);\nINSERT INTO Shops (ShopID, Title, Discount) VALUES (1, N'Народный', 3), (2, N'Фрунзе', 5), (3, N'Планета', 7), (4, N'Берёзка', 2);\nCREATE TABLE ShopsNew (ShopID int NOT NULL PRIMARY KEY, Title nvarchar(50) NOT NULL, Discount int NOT NULL);\nINSERT INTO ShopsNew (ShopID, Title, Discount) VALUES (1, N'Народный', 5), (2, N'Фрунзе', 5), (5, N'Глобус', 4), (6, N'Спар', 6);",
        text: '<p>Маркетинг прислал полный список магазинов-партнёров <code>ShopsNew</code> (<code>ShopID</code>, <code>Title</code>, <code>Discount</code>). Обновите <code>Shops</code>:</p>' +
          '<ul><li>магазин есть в обоих списках — обновить <code>Title</code> и <code>Discount</code>;</li><li>магазин новый — добавить, <code>IsActive</code> = 1;</li><li>магазина в новом списке нет — <b>не удалять</b>, а поставить <code>IsActive</code> = 0.</li></ul>',
        solution: 'MERGE Shops AS t\nUSING ShopsNew AS s\n   ON s.ShopID = t.ShopID\nWHEN MATCHED THEN\n    UPDATE SET Title = s.Title, Discount = s.Discount\nWHEN NOT MATCHED BY TARGET THEN\n    INSERT (ShopID, Title, Discount) VALUES (s.ShopID, s.Title, s.Discount)\nWHEN NOT MATCHED BY SOURCE THEN\n    UPDATE SET IsActive = 0;',
        probe: ['SELECT * FROM Shops;'],
        hint: 'В ветке NOT MATCHED BY SOURCE может стоять не только DELETE, но и UPDATE.',
        wrong: ['MERGE Shops AS t USING ShopsNew AS s ON s.ShopID = t.ShopID WHEN MATCHED THEN UPDATE SET Title = s.Title, Discount = s.Discount WHEN NOT MATCHED BY TARGET THEN INSERT (ShopID, Title, Discount) VALUES (s.ShopID, s.Title, s.Discount) WHEN NOT MATCHED BY SOURCE THEN DELETE;', 'MERGE Shops AS t USING ShopsNew AS s ON s.ShopID = t.ShopID WHEN MATCHED THEN UPDATE SET Title = s.Title, Discount = s.Discount WHEN NOT MATCHED BY TARGET THEN INSERT (ShopID, Title, Discount) VALUES (s.ShopID, s.Title, s.Discount);'],
        alsoOk: ['UPDATE Shops SET IsActive = 0 WHERE ShopID NOT IN (SELECT ShopID FROM ShopsNew); UPDATE t SET Title = s.Title, Discount = s.Discount FROM Shops t JOIN ShopsNew s ON s.ShopID = t.ShopID; INSERT INTO Shops (ShopID, Title, Discount, IsActive) SELECT ShopID, Title, Discount, 1 FROM ShopsNew WHERE ShopID NOT IN (SELECT ShopID FROM Shops);']
      },
      {
        id: 'm17hw4', title: 'Общая нумерация договоров', write: true,
        setup: "CREATE TABLE LeaseContracts (DocNo int NOT NULL PRIMARY KEY, Partner nvarchar(50) NOT NULL);\nCREATE TABLE ServiceContracts (DocNo int NOT NULL PRIMARY KEY, Partner nvarchar(50) NOT NULL);",
        text: '<p>Юристы ведут договоры аренды (<code>LeaseContracts</code>) и обслуживания (<code>ServiceContracts</code>), в обеих таблицах — <code>DocNo</code> и <code>Partner</code>. Номера общие, начинаются с <b>301</b> и идут через один. Создайте последовательность <code>DocNo</code> и с её помощью добавьте договоры в таком порядке:</p>' +
          '<ol><li>аренда — <b>Дордой Плаза</b>;</li><li>обслуживание — <b>Лифтсервис</b>;</li><li>аренда — <b>ЦУМ</b>.</li></ol>',
        solution: "CREATE SEQUENCE DocNo AS int\n    START WITH 301\n    INCREMENT BY 1;\n\nINSERT INTO LeaseContracts (DocNo, Partner)\nVALUES (NEXT VALUE FOR DocNo, N'Дордой Плаза');\n\nINSERT INTO ServiceContracts (DocNo, Partner)\nVALUES (NEXT VALUE FOR DocNo, N'Лифтсервис');\n\nINSERT INTO LeaseContracts (DocNo, Partner)\nVALUES (NEXT VALUE FOR DocNo, N'ЦУМ');",
        probe: ['SELECT * FROM LeaseContracts;', 'SELECT * FROM ServiceContracts;', { sql: 'SELECT NEXT VALUE FOR DocNo AS NextNo;', msg: 'Следующий номер из последовательности DocNo должен быть 304.' }],
        hint: 'Последовательность создают один раз, а NEXT VALUE FOR пишут в каждом INSERT.',
        wrong: ["CREATE SEQUENCE DocNo AS int START WITH 301 INCREMENT BY 1; INSERT INTO LeaseContracts (DocNo, Partner) VALUES (NEXT VALUE FOR DocNo, N'Дордой Плаза'), (NEXT VALUE FOR DocNo, N'ЦУМ'); INSERT INTO ServiceContracts (DocNo, Partner) VALUES (NEXT VALUE FOR DocNo, N'Лифтсервис');", "CREATE SEQUENCE DocNo AS int START WITH 301 INCREMENT BY 1; INSERT INTO LeaseContracts (DocNo, Partner) VALUES (301, N'Дордой Плаза'), (303, N'ЦУМ'); INSERT INTO ServiceContracts (DocNo, Partner) VALUES (302, N'Лифтсервис');"]
      },
      {
        id: 'm17hw5', title: 'Категория порциями', write: true,
        text: '<p>В <code>Transactions</code> у тысяч операций не указана категория (<code>Category IS NULL</code>). Запишите им <b>Без категории</b>, но не одной командой, а порциями: не больше <b>1000 строк</b> за раз. Подумайте, почему цикл остановится сам.</p>',
        solution: "DECLARE @n int = 1;\n\nWHILE @n > 0\nBEGIN\n    UPDATE TOP (1000) Transactions\n    SET Category = N'Без категории'\n    WHERE Category IS NULL;\n\n    SET @n = @@ROWCOUNT;\nEND;",
        probe: ['SELECT Category, COUNT(*) AS Cnt FROM Transactions GROUP BY Category;'],
        check: { require: [['\\bWHILE\\b', 'Повторять порции должен цикл WHILE.'], ['\\bTOP\\s*\\(?\\s*1000\\b', 'Ограничьте порцию: UPDATE TOP (1000).']] },
        hint: 'TOP у UPDATE стоит сразу после слова UPDATE. Обновлённая строка больше не подходит под условие — поэтому порции не повторяются.',
        wrong: ["UPDATE TOP (1000) Transactions SET Category = N'Без категории' WHERE Category IS NULL; WHILE 1 = 0 PRINT 1;", "DECLARE @n int = 1; WHILE @n <= 3 BEGIN UPDATE TOP (1000) Transactions SET Category = N'Без категории' WHERE Category IS NULL; SET @n += 1; END;"],
        alsoOk: ["WHILE EXISTS (SELECT 1 FROM Transactions WHERE Category IS NULL) UPDATE TOP (1000) Transactions SET Category = N'Без категории' WHERE Category IS NULL;"]
      },
      {
        id: 'm17hw6', title: 'Реестр платежей из терминалов', write: true,
        setup: "CREATE TABLE PayRaw (LineNum int NOT NULL, AccountNo varchar(30) NULL, Amount varchar(30) NULL);\nINSERT INTO PayRaw (LineNum, AccountNo, Amount)\nSELECT v.LineNum, a.AccountNumber, v.Amount\nFROM (VALUES (1, 1001, '1500'), (2, 1002, '250.50'), (4, 1004, 'сто'), (5, 1006, '3000'), (6, 1007, '-40'), (7, 1002, '100')) v(LineNum, AccountID, Amount)\nJOIN Accounts a ON a.AccountID = v.AccountID;\nINSERT INTO PayRaw (LineNum, AccountNo, Amount) VALUES (3, '1200000000000000', '700'), (8, '1200000000000000', 'двести');\nCREATE TABLE Payments (PaymentID int IDENTITY(1,1) PRIMARY KEY, AccountID int NOT NULL, Amount decimal(18, 2) NOT NULL);\nCREATE TABLE PayErrors (LineNum int NOT NULL PRIMARY KEY, Reason nvarchar(50) NOT NULL);",
        text: '<p>Терминалы прислали реестр: приёмная <code>PayRaw</code> со столбцами <code>LineNum</code>, <code>AccountNo</code>, <code>Amount</code> (всё, кроме номера строки, — текст). Проведите загрузку целиком, в одной транзакции:</p>' +
          '<ol><li>строки, где счёт с таким номером есть в <code>Accounts</code> (столбец <code>AccountNumber</code>), а сумма читается как <code>decimal(18, 2)</code> и <b>больше нуля</b>, запишите в <code>Payments</code> (<code>AccountID</code>, <code>Amount</code>);</li>' +
          '<li>остальные — в <code>PayErrors</code> (<code>LineNum</code>, <code>Reason</code>). Причина: <b>Нет такого счёта</b>, если счёт не найден; иначе — <b>Неверная сумма</b>;</li>' +
          '<li>остатки счетов (<code>Balance</code>) увеличьте на загруженные суммы. На один счёт могло прийти несколько платежей.</li></ol>',
        solution: "BEGIN TRANSACTION;\n\nINSERT INTO Payments (AccountID, Amount)\nSELECT a.AccountID, TRY_CAST(r.Amount AS decimal(18, 2))\nFROM PayRaw r\nJOIN Accounts a ON a.AccountNumber = r.AccountNo\nWHERE TRY_CAST(r.Amount AS decimal(18, 2)) > 0;\n\nINSERT INTO PayErrors (LineNum, Reason)\nSELECT r.LineNum,\n       CASE WHEN a.AccountID IS NULL THEN N'Нет такого счёта' ELSE N'Неверная сумма' END\nFROM PayRaw r\nLEFT JOIN Accounts a ON a.AccountNumber = r.AccountNo\nWHERE a.AccountID IS NULL\n   OR ISNULL(TRY_CAST(r.Amount AS decimal(18, 2)), 0) <= 0;\n\nUPDATE a\nSET Balance = a.Balance + p.Total\nFROM Accounts a\nJOIN (SELECT AccountID, SUM(Amount) AS Total FROM Payments GROUP BY AccountID) p ON p.AccountID = a.AccountID;\n\nCOMMIT;",
        probe: ['SELECT AccountID, Amount FROM Payments;', 'SELECT * FROM PayErrors;', 'SELECT AccountID, Balance FROM Accounts;'],
        check: { require: [['\\bBEGIN\\s+TRAN', 'Все три шага должны быть внутри одной транзакции.']] },
        hint: 'Для ошибок нужен LEFT JOIN: строку без счёта обычный JOIN потеряет. Перед обновлением остатков сложите платежи по счетам — иначе из двух платежей учтётся один.',
        wrong: ["BEGIN TRANSACTION; INSERT INTO Payments (AccountID, Amount) SELECT a.AccountID, TRY_CAST(r.Amount AS decimal(18, 2)) FROM PayRaw r JOIN Accounts a ON a.AccountNumber = r.AccountNo WHERE TRY_CAST(r.Amount AS decimal(18, 2)) > 0; INSERT INTO PayErrors (LineNum, Reason) SELECT r.LineNum, CASE WHEN a.AccountID IS NULL THEN N'Нет такого счёта' ELSE N'Неверная сумма' END FROM PayRaw r LEFT JOIN Accounts a ON a.AccountNumber = r.AccountNo WHERE a.AccountID IS NULL OR ISNULL(TRY_CAST(r.Amount AS decimal(18, 2)), 0) <= 0; UPDATE a SET Balance = a.Balance + p.Amount FROM Accounts a JOIN Payments p ON p.AccountID = a.AccountID; COMMIT;", "BEGIN TRANSACTION; INSERT INTO Payments (AccountID, Amount) SELECT a.AccountID, TRY_CAST(r.Amount AS decimal(18, 2)) FROM PayRaw r JOIN Accounts a ON a.AccountNumber = r.AccountNo WHERE TRY_CAST(r.Amount AS decimal(18, 2)) IS NOT NULL; INSERT INTO PayErrors (LineNum, Reason) SELECT r.LineNum, CASE WHEN a.AccountID IS NULL THEN N'Нет такого счёта' ELSE N'Неверная сумма' END FROM PayRaw r LEFT JOIN Accounts a ON a.AccountNumber = r.AccountNo WHERE a.AccountID IS NULL OR TRY_CAST(r.Amount AS decimal(18, 2)) IS NULL; UPDATE a SET Balance = a.Balance + p.Total FROM Accounts a JOIN (SELECT AccountID, SUM(Amount) AS Total FROM Payments GROUP BY AccountID) p ON p.AccountID = a.AccountID; COMMIT;"],
        alsoOk: ["BEGIN TRAN; WITH g AS (SELECT r.LineNum, a.AccountID, TRY_CAST(r.Amount AS decimal(18, 2)) AS S FROM PayRaw r LEFT JOIN Accounts a ON a.AccountNumber = r.AccountNo) INSERT INTO PayErrors SELECT LineNum, IIF(AccountID IS NULL, N'Нет такого счёта', N'Неверная сумма') FROM g WHERE AccountID IS NULL OR S IS NULL OR S <= 0; INSERT INTO Payments (AccountID, Amount) SELECT a.AccountID, CAST(r.Amount AS decimal(18, 2)) FROM PayRaw r JOIN Accounts a ON a.AccountNumber = r.AccountNo WHERE NOT EXISTS (SELECT 1 FROM PayErrors e WHERE e.LineNum = r.LineNum); UPDATE Accounts SET Balance = Balance + (SELECT SUM(Amount) FROM Payments p WHERE p.AccountID = Accounts.AccountID) WHERE AccountID IN (SELECT AccountID FROM Payments); COMMIT;"]
      }
    ]
  });
})();
