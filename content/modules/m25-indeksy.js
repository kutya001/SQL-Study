/* Модуль 25. Индексы и скорость запросов */
COURSE.addModule({
  id: 'm25', num: 25, part: 'dev',
  title: 'Индексы и скорость запросов',
  short: 'Почему один запрос мгновенный, а другой думает, и что с этим делать.',
  goal: '<p>Один и тот же вопрос к базе можно решить за миллисекунду или за семь минут. Разница почти всегда в том, сколько данных серверу пришлось прочитать. В этом модуле вы увидите, как строки лежат на диске, научитесь создавать индексы, читать план запроса и разбирать жалобу «всё тормозит» по шагам.</p>' +
    '<p>Под каждым примером есть вкладка <b>«План запроса»</b>. Открывайте её: половина модуля именно там.</p>',
  read: [
    ['Документация Microsoft: как устроены индексы и как их проектировать', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/sql-server-index-design-guide'],
    ['Документация Microsoft: CREATE INDEX', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/create-index-transact-sql'],
    ['Документация Microsoft: включённые столбцы', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/indexes/create-indexes-with-included-columns'],
    ['Документация Microsoft: планы выполнения', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/performance/execution-plans'],
    ['Документация Microsoft: статистика', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/statistics/statistics']
  ],
  lessons: [
    {
      id: 'm25l1', title: 'Страницы, куча и кластеризованный индекс', minutes: 17,
      steps: [
        {
          t: 'text', title: 'Сколько листов придётся перевернуть',
          html: '<p>Найдите в телефонной книге Асанова. Вы откроете её почти сразу на нужном месте: фамилии идут по алфавиту. А теперь найдите того, чей номер кончается на 38-12. Придётся листать всё, от первой страницы до последней. Книга та же, вопрос другой.</p>' +
            '<p>У SQL Server ровно так же. Строки таблицы лежат на <b>страницах</b> (pages) по <b>8 КБ</b>. Одну строку прочитать нельзя, сервер берёт страницу целиком. Поэтому работу запроса измеряют не в строках и даже не в секундах, а в прочитанных страницах. Их называют <b>логическими чтениями</b> (logical reads).</p>' +
            '<p>Секунды обманывают: сегодня сервер свободен, завтра занят. Число страниц не меняется. Мало чтений — запрос лёгкий, много — тяжёлый.</p>'
        },
        {
          t: 'example', title: 'Две страницы и сто семьдесят восемь',
          html: '<p>В таблице операций 10 216 строк, они занимают 178 страниц. Настройка <code>SET STATISTICS IO ON</code> просит сервер отчитываться о чтениях:</p>',
          sql: 'SET STATISTICS IO ON;\n\nSELECT * FROM Transactions WHERE TransactionID = 505000;\n\nSELECT * FROM Transactions WHERE AccountID = 1003;',
          after: '<p>На вкладке «Сообщения» найдите «логических операций чтения»: <b>2</b> у первого запроса и <b>178</b> у второго. Номер операции сервер нашёл сразу, а ради одного счёта пролистал таблицу целиком.</p>' +
            '<p>На вкладке «План запроса» это видно словами: <b>Seek</b> — поиск, <b>Scan</b> — просмотр подряд.</p>' +
            '<div class="tip"><b>Честно о числах</b>178 страниц — это полтора мегабайта, и на глаз оба запроса мгновенные. В рабочей таблице на 10 миллионов строк второй прочитает уже около 170 тысяч страниц, больше гигабайта. А первый — всё те же 3–4.</div>'
        },
        {
          t: 'text', title: 'Как сервер находит строку за три шага',
          html: '<p>Секрет — в <b>индексе</b> (index). Он устроен как дерево, его называют <b>B-деревом</b> (B-tree):</p>' +
            '<ul><li>наверху одна страница — <b>корень</b> (root). На ней написано: «номера до 503000 — туда, остальные — сюда»;</li>' +
            '<li>ниже — промежуточные страницы с такими же указателями, но подробнее;</li>' +
            '<li>внизу — <b>листья</b> (leaf pages). Они стоят по порядку, и на них лежит то, что ищем.</li></ul>' +
            '<p>От корня до листа всегда одинаковое число шагов. И растёт оно очень медленно: в тысяче строк — два уровня, в десятках миллионов — обычно три или четыре.</p>'
        },
        {
          t: 'widget', title: 'Спуститься по дереву', w: 'indexViz',
          opts: { value: 29 },
          after: '<p>Поменяйте искомый номер, потом нажмите «Просмотр индекса» и «Таблица-куча». Сравните счётчик прочитанных страниц. Здесь на странице всего четыре строки, чтобы всё поместилось на экран, — на настоящей их десятки и сотни.</p>'
        },
        {
          t: 'text', title: 'Кластеризованный индекс — это сама таблица',
          html: '<p><b>Кластеризованный индекс</b> (clustered index) раскладывает по порядку сами строки. Его листья — это и есть таблица, отдельной копии нет. Поэтому он в таблице может быть <b>только один</b>: разложить книгу сразу и по алфавиту, и по номерам нельзя.</p>' +
            '<ul><li>Чаще всего вы его не создаёте вручную: <code>PRIMARY KEY</code> по умолчанию делает кластеризованный индекс, если его ещё нет.</li>' +
            '<li>Таблица без кластеризованного индекса называется <b>кучей</b> (heap). Строки лежат там, где нашлось место, и любой поиск без другого индекса — полный просмотр.</li>' +
            '<li>Кучу берут для временной приёмки: быстро загрузить файл, проверить и очистить.</li></ul>' +
            '<pre class="sql">CREATE CLUSTERED INDEX имя ON таблица (столбец1, столбец2);</pre>'
        },
        {
          t: 'example', title: 'Навести порядок в куче', write: true,
          html: '<p>У таблицы курсов нет ни ключа, ни индексов — это куча. Спросим курс на один день до и после того, как разложим строки по датам:</p>',
          sql: "SET STATISTICS IO ON;\n\nSELECT * FROM CurrencyRates WHERE RateDate = '20260115';\n\nCREATE CLUSTERED INDEX CIX_CurrencyRates\nON CurrencyRates (RateDate, Currency);\n\nSELECT * FROM CurrencyRates WHERE RateDate = '20260115';",
          after: '<p>Было 5 чтений, стало 2. Все пять страниц кучи прочитаны ради трёх строк, а после — корень и один лист.</p>' +
            '<p>Поменяйте столбцы местами: <code>(Currency, RateDate)</code>. Чтений станет 6, даже больше, чем в куче: книга теперь разложена по валютам, а внутри них — по датам, и нужный день разбросан по ней. Порядок столбцов в индексе решает всё — о нём следующий урок.</p>'
        },
        {
          t: 'text', title: 'По какому столбцу раскладывать',
          html: '<p>Хороший ключ кластеризованного индекса:</p>' +
            '<table><tr><th>Свойство</th><th>Почему</th></tr>' +
            '<tr><td><b>узкий</b></td><td>он хранится ещё и во всех остальных индексах таблицы: <code>int</code> — 4 байта, <code>uniqueidentifier</code> — 16</td></tr>' +
            '<tr><td><b>уникальный</b></td><td>к повторам сервер молча добавляет 4 байта, чтобы различать строки</td></tr>' +
            '<tr><td><b>не меняется</b></td><td>поменялся ключ — строка переезжает на другую страницу</td></tr>' +
            '<tr><td><b>растёт</b></td><td>новые строки ложатся в конец. Случайные значения вроде <code>NEWID()</code> попадают в середину, страницы делятся пополам и заполнены наполовину</td></tr></table>' +
            '<p>Номер с <code>IDENTITY</code> подходит под всё сразу, поэтому его и берут чаще всего. А если таблицу почти всегда спрашивают за период — журнал, операции, показания счётчиков, — её иногда раскладывают по дате, а первичный ключ делают отдельным, некластеризованным индексом.</p>'
        },
        {
          t: 'example', title: 'Ключ отдельно, порядок отдельно', write: true,
          sql: "CREATE TABLE Visits (\n    VisitID int NOT NULL CONSTRAINT PK_Visits PRIMARY KEY NONCLUSTERED,\n    VisitDate datetime2(0) NOT NULL,\n    ClientID int NOT NULL\n);\n\nCREATE CLUSTERED INDEX CIX_Visits_VisitDate ON Visits (VisitDate);\n\nSELECT name, type_desc, is_primary_key, is_unique\nFROM sys.indexes\nWHERE object_id = OBJECT_ID('Visits');",
          after: '<p>Строки лежат по дате визита, а за уникальностью номера следит отдельный индекс. Представление <code>sys.indexes</code> показывает все индексы базы. У кучи там тоже есть строка — с типом <code>HEAP</code> и без имени.</p>' +
            '<p>Уберите слово <code>NONCLUSTERED</code>: ключ займёт место кластеризованного индекса, и вторая команда закончится ошибкой 1902.</p>'
        },
        {
          t: 'quiz', id: 'm25l1q1',
          q: "<p>Таблица <code>Clients</code> разложена по <code>ClientID</code>. Сколько страниц прочитает запрос <code>WHERE LastName = N'Асанов'</code>, если других индексов нет?</p>",
          options: ['Две-три: корень и лист', 'Все страницы таблицы', 'Ровно одну', 'Только страницы, где есть Асановы'],
          answer: 1,
          explain: 'Порядок по номеру ничего не говорит о фамилиях. Сервер не знает, где Асановы, пока не посмотрит каждую страницу.'
        },
        {
          t: 'quiz', id: 'm25l1q2',
          q: '<p>Почему в таблице только один кластеризованный индекс?</p>',
          options: ['Так экономят лицензию', 'Он определяет порядок самих строк, а порядок может быть один', 'Второй замедлил бы вставку', 'Можно создать и больше, если они уникальные'],
          answer: 1,
          explain: 'Листья кластеризованного индекса — это строки таблицы. Остальные индексы — отдельные небольшие копии, и их может быть много.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm25l1t1', title: 'Порядок в курсах валют', write: true,
          text: "<p>Отчёты всегда спрашивают курсы одной валюты за период: <code>WHERE Currency = 'USD' AND RateDate >= …</code>. Создайте для кучи <code>CurrencyRates</code> <b>уникальный кластеризованный</b> индекс по столбцам <code>Currency</code>, <code>RateDate</code> — именно в таком порядке. Имя любое.</p>",
          solution: 'CREATE UNIQUE CLUSTERED INDEX CIX_CurrencyRates\nON CurrencyRates (Currency, RateDate);',
          probe: ["SELECT i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('CurrencyRates') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;"],
          hint: 'Слова идут в порядке: CREATE UNIQUE CLUSTERED INDEX имя ON таблица (столбцы).',
          wrong: ['CREATE UNIQUE CLUSTERED INDEX CIX ON CurrencyRates (RateDate, Currency);', 'CREATE CLUSTERED INDEX CIX ON CurrencyRates (Currency, RateDate);', 'CREATE UNIQUE INDEX UX ON CurrencyRates (Currency, RateDate);'],
          alsoOk: ['CREATE UNIQUE CLUSTERED INDEX [Курсы] ON dbo.CurrencyRates (Currency ASC, RateDate ASC);']
        },
        {
          t: 'quiz', id: 'm25l1t2',
          q: '<p>Какой столбец лучше всего взять ключом кластеризованного индекса для таблицы платежей?</p>',
          options: ['<code>PaymentID bigint IDENTITY</code>', '<code>Comment nvarchar(300)</code>', '<code>PaymentGuid</code> со значением <code>NEWID()</code>', '<code>Status nvarchar(20)</code>, который меняется'],
          answer: 0,
          explain: 'Узкий, уникальный, не меняется и растёт. GUID — широкий и случайный, комментарий — огромный, а смена статуса каждый раз переносила бы строку.'
        },
        {
          t: 'task', id: 'm25l1t3', title: 'Журнал входов', write: true,
          text: '<p>Администратор заводит журнал входов в систему. Смотреть его будут только за период, поэтому строки должны лежать по дате. Создайте таблицу <code>LoginLog</code>:</p>' +
            '<ul><li><code>LogID</code> — <code>int</code>, автонумерация с 1, первичный ключ, <b>некластеризованный</b>;</li>' +
            '<li><code>LoginName</code> — <code>nvarchar(50)</code>, обязательный;</li>' +
            '<li><code>LoginAt</code> — <code>datetime2(0)</code>, обязательный.</li></ul>' +
            '<p>И <b>кластеризованный</b> индекс по <code>LoginAt</code> (не уникальный: два человека могут войти в одну секунду).</p>',
          solution: 'CREATE TABLE LoginLog (\n    LogID int IDENTITY(1,1) NOT NULL PRIMARY KEY NONCLUSTERED,\n    LoginName nvarchar(50) NOT NULL,\n    LoginAt datetime2(0) NOT NULL\n);\n\nCREATE CLUSTERED INDEX CIX_LoginLog_LoginAt ON LoginLog (LoginAt);',
          probe: ["SELECT i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('LoginLog') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;", "SELECT type_desc FROM sys.indexes WHERE object_id = OBJECT_ID('LoginLog') AND is_primary_key = 1;", "SELECT name, TYPE_NAME(user_type_id) AS TypeName, max_length, is_nullable, is_identity FROM sys.columns WHERE object_id = OBJECT_ID('LoginLog');", "INSERT INTO LoginLog (LoginName, LoginAt) VALUES (N'a', '20261102 09:00'), (N'b', '20261102 09:00'); SELECT LogID, LoginName FROM LoginLog;"],
          hint: 'PRIMARY KEY NONCLUSTERED — оба слова в описании столбца. Индекс — отдельной командой.',
          wrong: ['CREATE TABLE LoginLog (LogID int IDENTITY(1,1) NOT NULL PRIMARY KEY, LoginName nvarchar(50) NOT NULL, LoginAt datetime2(0) NOT NULL); CREATE INDEX IX ON LoginLog (LoginAt);', 'CREATE TABLE LoginLog (LogID int IDENTITY(1,1) NOT NULL PRIMARY KEY NONCLUSTERED, LoginName nvarchar(50) NOT NULL, LoginAt datetime2(0) NOT NULL);', 'CREATE TABLE LoginLog (LogID int IDENTITY(1,1) NOT NULL PRIMARY KEY NONCLUSTERED, LoginName nvarchar(50) NOT NULL, LoginAt datetime2(0) NOT NULL); CREATE UNIQUE CLUSTERED INDEX CIX ON LoginLog (LoginAt);'],
          alsoOk: ['CREATE TABLE LoginLog (LogID int IDENTITY NOT NULL, LoginName nvarchar(50) NOT NULL, LoginAt datetime2(0) NOT NULL, INDEX CIX CLUSTERED (LoginAt), CONSTRAINT PK_LoginLog PRIMARY KEY NONCLUSTERED (LogID));']
        },
        {
          t: 'task', id: 'm25l1t4', title: 'Где в базе кучи',
          text: "<p>Администратор проверяет незнакомую базу. Выведите все таблицы без кластеризованного индекса: имя таблицы в столбце <code>TableName</code>. Имена таблиц лежат в <code>sys.tables</code>, индексы — в <code>sys.indexes</code>, связь — по <code>object_id</code>. У кучи <code>type_desc = 'HEAP'</code>.</p>",
          solution: "SELECT t.name AS TableName\nFROM sys.tables t\nJOIN sys.indexes i ON i.object_id = t.object_id\nWHERE i.type_desc = 'HEAP';",
          check: { names: true },
          hint: 'Обычный JOIN двух представлений и условие по type_desc.',
          wrong: ["SELECT t.name AS TableName FROM sys.tables t JOIN sys.indexes i ON i.object_id = t.object_id WHERE i.type_desc = 'CLUSTERED';"],
          alsoOk: ['SELECT name AS TableName FROM sys.tables t WHERE NOT EXISTS (SELECT 1 FROM sys.indexes i WHERE i.object_id = t.object_id AND i.index_id = 1);', 'SELECT OBJECT_NAME(object_id) AS TableName FROM sys.indexes WHERE index_id = 0 AND OBJECT_NAME(object_id) IN (SELECT name FROM sys.tables);']
        },
        {
          t: 'quiz', id: 'm25l1t5',
          q: '<p>Таблица выросла с 10 тысяч строк до 10 миллионов. Во сколько раз дольше станет искать одну строку по ключу кластеризованного индекса?</p>',
          options: ['В тысячу раз', 'Почти так же: добавится один-два уровня дерева', 'В сто раз', 'Поиск по ключу всегда читает одну страницу'],
          answer: 1,
          explain: 'Дерево растёт в высоту очень медленно. А вот полный просмотр действительно станет в тысячу раз тяжелее.'
        }
      ]
    },
    {
      id: 'm25l2', title: 'Некластеризованный индекс', minutes: 20,
      steps: [
        {
          t: 'text', title: 'Указатель в конце учебника',
          html: '<p>Главы учебника стоят по порядку. Но в конце есть алфавитный указатель: «Блокировка — стр. 214, 220». Он маленький, отсортирован по словам и ведёт на нужную страницу.</p>' +
            '<p><b>Некластеризованный индекс</b> (nonclustered index) — такой указатель. Это отдельное небольшое дерево. В его листьях — столбцы индекса и адрес строки: ключ кластеризованного индекса, а у кучи — место строки в файле.</p>' +
            '<pre class="sql">CREATE INDEX имя ON таблица (столбцы);\n-- слово NONCLUSTERED можно не писать, это вид по умолчанию</pre>' +
            '<p>Таких индексов в таблице может быть до 999, но обычно их от двух до десяти: у каждого своя цена, о ней — в конце урока.</p>'
        },
        {
          t: 'example', title: 'Операции одного счёта', write: true,
          sql: 'CREATE INDEX IX_Transactions_AccountID\nON Transactions (AccountID);\nGO\nSET STATISTICS IO ON;\n\nSELECT * FROM Transactions WHERE AccountID = 1003;',
          after: '<p>Было 178 чтений, стало 50. Откройте план. <b>Index Seek</b> нашёл в указателе 24 операции счёта. Но в указателе только номера, а попросили все столбцы. Поэтому за каждой строкой сервер сходил в таблицу: это <b>Key Lookup</b>, 24 похода по две страницы.</p>' +
            '<p>Замените счёт на <code>1004</code>. У него 60 операций, и сервер от индекса откажется: шестьдесят раз сбегать туда и обратно дороже, чем один раз прочитать всё подряд. Он сравнил цену и выбрал <b>Scan</b>. Индекс помогает, когда нужных строк <b>мало</b>.</p>'
        },
        {
          t: 'text', title: 'INCLUDE: чтобы не ходить в таблицу',
          html: '<p>Если нужные столбцы лежат прямо в указателе, поход в таблицу не понадобится. Их добавляют словом <code>INCLUDE</code>:</p>' +
            '<pre class="sql">CREATE INDEX IX_Transactions_AccountID\nON Transactions (AccountID)\nINCLUDE (TransDate, Amount);</pre>' +
            '<ul><li>По столбцам в скобках сервер <b>ищет и сортирует</b>.</li>' +
            '<li>Столбцы в <code>INCLUDE</code> просто <b>лежат рядом</b>, на листьях. Искать по ним нельзя.</li>' +
            '<li>Индекс, в котором есть всё для запроса, называют <b>покрывающим</b> (covering).</li></ul>' +
            '<div class="warn"><b>Не складывайте туда всё подряд</b>Индекс со всеми столбцами — вторая копия таблицы. Она занимает столько же места и так же обновляется при каждой правке. Добавляйте только то, что действительно просит частый запрос. И ещё одна причина не писать <code>SELECT *</code>: покрыть его — значит скопировать всю таблицу.</div>'
        },
        {
          t: 'widget', title: 'С INCLUDE и без него', w: 'planCompare',
          opts: {
            title: 'Дата и сумма операций счёта 1003',
            a: {
              title: 'Только ключ',
              setup: 'CREATE INDEX IX_acc\nON Transactions (AccountID);',
              sql: 'SELECT TransDate, Amount\nFROM Transactions\nWHERE AccountID = 1003'
            },
            b: {
              title: 'С INCLUDE',
              setup: 'CREATE INDEX IX_acc\nON Transactions (AccountID)\nINCLUDE (TransDate, Amount);',
              sql: 'SELECT TransDate, Amount\nFROM Transactions\nWHERE AccountID = 1003'
            }
          },
          after: '<p>50 чтений против 2. Слева — поиск и 24 похода в таблицу, справа — один короткий поиск.</p>'
        },
        {
          t: 'text', title: 'Порядок столбцов: сначала фамилия, потом имя',
          html: '<p>Телефонная книга отсортирована по фамилии, а внутри фамилии — по имени. «Асанов Бакыт» находится сразу. «Все Асановы» — тоже. А «все Бакыты» — никак: они рассыпаны по всей книге.</p>' +
            '<p>Индекс <code>(AccountID, TransDate)</code> работает так же:</p>' +
            '<table><tr><th>Условие</th><th>Поможет?</th></tr>' +
            '<tr><td><code>AccountID = 1003</code></td><td>да</td></tr>' +
            "<tr><td><code>AccountID = 1003 AND TransDate >= '20261001'</code></td><td>да, оба столбца</td></tr>" +
            "<tr><td><code>TransDate >= '20261001'</code></td><td>найти сразу — нет, только прочитать весь индекс</td></tr></table>" +
            '<p>Отсюда порядок, который подходит в большинстве случаев:</p>' +
            '<ol><li>сначала столбцы, которые сравнивают на <b>равенство</b>;</li>' +
            '<li>потом столбец с <b>диапазоном</b> или сортировкой;</li>' +
            '<li>всё, что только показывают, — в <code>INCLUDE</code>.</li></ol>'
        },
        {
          t: 'widget', title: 'Те же столбцы в другом порядке', w: 'planCompare',
          opts: {
            title: 'Операции счёта 1004 с июля 2025 года',
            a: {
              title: 'Сначала счёт',
              setup: 'CREATE INDEX IX_1\nON Transactions (AccountID, TransDate)\nINCLUDE (Amount);',
              sql: "SELECT TransDate, Amount\nFROM Transactions\nWHERE AccountID = 1004\nAND TransDate >= '20250701'"
            },
            b: {
              title: 'Сначала дата',
              setup: 'CREATE INDEX IX_2\nON Transactions (TransDate, AccountID)\nINCLUDE (Amount);',
              sql: "SELECT TransDate, Amount\nFROM Transactions\nWHERE AccountID = 1004\nAND TransDate >= '20250701'"
            }
          },
          after: '<p>И там и там написано <b>Seek</b>, но чтений 2 и 31. Справа сервер нашёл первую операцию июля и дальше перебирал <b>все</b> операции <b>всех</b> счетов до конца, отбирая один. Одного слова Seek в плане мало, смотрите ещё и на число прочитанных строк.</p>'
        },
        {
          t: 'example', title: 'Индекс на шесть строк', write: true,
          html: '<p>Каждую минуту программа ищет операции «В обработке». Их шесть из десяти тысяч. <b>Фильтрованный индекс</b> (filtered index) хранит только нужные строки:</p>',
          sql: "CREATE INDEX IX_Transactions_Pending\nON Transactions (TransDate)\nINCLUDE (AccountID, Amount)\nWHERE Status = N'В обработке';\nGO\nSET STATISTICS IO ON;\n\nSELECT TransDate, AccountID, Amount\nFROM Transactions\nWHERE Status = N'В обработке' AND TransDate < '20261029';",
          after: '<p>Одно чтение: весь индекс — одна страница. И обновлять его сервер будет редко, только когда меняются эти несколько строк.</p>' +
            "<p>Замените статус на <code>N'Отклонена'</code>: таких строк в индексе нет, и сервер прочитает таблицу. То же случится, если статус передать <b>переменной</b>: какое в ней будет значение, при составлении плана неизвестно.</p>"
        },
        {
          t: 'example', title: 'Уникальный, но не для пустых', write: true, expectError: true,
          html: '<p>Одна почта — один клиент. Ограничение <code>UNIQUE</code> здесь не подойдёт: для него и <code>NULL</code> — значение, второго клиента без почты оно не пустит. Помогает уникальный индекс с фильтром:</p>',
          sql: "CREATE UNIQUE INDEX UX_Clients_Email\nON Clients (Email)\nWHERE Email IS NOT NULL;\n\nUPDATE Clients\nSET Email = 'aleksey.aliev68@gmail.com'\nWHERE ClientID = 1;",
          after: '<p>Ошибка 2601: такая почта уже есть у клиента 4. А без почты могут быть сколько угодно клиентов. Так индекс работает не только на скорость, но и на порядок в данных.</p>'
        },
        {
          t: 'widget', title: 'Цена: каждый индекс — ещё одна запись', w: 'planCompare',
          opts: {
            title: 'Добавить одну операцию',
            a: {
              title: 'Без лишних индексов',
              sql: "INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status)\nVALUES (510217, 1001, '20261102', 50, N'Комиссия', N'Касса', N'Проведена')"
            },
            b: {
              title: 'Четыре индекса',
              setup: 'CREATE INDEX IX_1\nON Transactions (AccountID);\nCREATE INDEX IX_2\nON Transactions (TransDate);\nCREATE INDEX IX_3\nON Transactions (Status);\nCREATE INDEX IX_4\nON Transactions (Amount);',
              sql: "INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status)\nVALUES (510217, 1001, '20261102', 50, N'Комиссия', N'Касса', N'Проведена')"
            }
          },
          after: '<p>Указатель нужно переписать вместе с книгой. Новая строка попадает в таблицу и в <b>каждый</b> индекс, поэтому лишний индекс замедляет все <code>INSERT</code>, а <code>UPDATE</code> — если меняет столбцы индекса. Индекс создают под частый запрос, а не «на всякий случай».</p>'
        },
        {
          t: 'quiz', id: 'm25l2q1',
          q: '<p>Есть индекс <code>(LastName, FirstName)</code>. Для какого условия сервер <b>не</b> сможет сразу найти нужное место?</p>',
          options: ["<code>LastName = N'Ким'</code>", "<code>LastName = N'Ким' AND FirstName = N'Анна'</code>", "<code>FirstName = N'Анна'</code>", "<code>LastName LIKE N'Ки%'</code>"],
          answer: 2,
          explain: 'Имена упорядочены только внутри фамилии. Искать по второму столбцу без первого — как искать всех Анн в телефонной книге.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm25l2t1', title: 'Кредиты клиента', write: true,
          text: '<p>На экране менеджера постоянно выполняется запрос:</p>' +
            '<pre class="sql">SELECT IssueDate, Amount, Status FROM Loans WHERE ClientID = 40;</pre>' +
            '<p>Создайте для <code>Loans</code> покрывающий индекс: ищем по <code>ClientID</code>, остальные три столбца — в <code>INCLUDE</code>. Имя любое.</p>',
          solution: 'CREATE INDEX IX_Loans_ClientID\nON Loans (ClientID)\nINCLUDE (IssueDate, Amount, Status);',
          probe: ["SELECT i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Loans') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;"],
          hint: 'В скобках после таблицы — только то, по чему ищут.',
          wrong: ['CREATE INDEX IX ON Loans (ClientID);', 'CREATE INDEX IX ON Loans (ClientID, IssueDate, Amount, Status);', 'CREATE INDEX IX ON Loans (IssueDate) INCLUDE (ClientID, Amount, Status);'],
          alsoOk: ['CREATE NONCLUSTERED INDEX IX ON dbo.Loans (ClientID) INCLUDE (Status, Amount, IssueDate);']
        },
        {
          t: 'task', id: 'm25l2t2', title: 'Обороты касс', write: true,
          text: '<p>Отчёт считает обороты одного канала за период:</p>' +
            '<pre class="sql">SELECT SUM(Amount) FROM Transactions\nWHERE Channel = N\'Касса\' AND TransDate >= \'20261001\';</pre>' +
            '<p>Создайте один индекс, который полностью покрывает этот запрос: два столбца в ключе — <b>в правильном порядке</b> — и один в <code>INCLUDE</code>. Имя любое.</p>',
          solution: 'CREATE INDEX IX_Transactions_Channel_TransDate\nON Transactions (Channel, TransDate)\nINCLUDE (Amount);',
          probe: ["SELECT i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Transactions') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;"],
          hint: 'Сначала столбец, который сравнивают на равенство, потом — диапазон.',
          wrong: ['CREATE INDEX IX ON Transactions (TransDate, Channel) INCLUDE (Amount);', 'CREATE INDEX IX ON Transactions (Channel, TransDate);', 'CREATE INDEX IX ON Transactions (Channel) INCLUDE (TransDate, Amount);'],
          alsoOk: ['CREATE INDEX i1 ON Transactions (Channel ASC, TransDate ASC) INCLUDE (Amount) WITH (FILLFACTOR = 90);']
        },
        {
          t: 'task', id: 'm25l2t3', title: 'Только просроченные', write: true,
          text: '<p>Отдел взыскания каждый час открывает список просроченных кредитов. Их 9 из 167:</p>' +
            '<pre class="sql">SELECT ClientID, DaysOverdue FROM Loans\nWHERE Status = N\'Просрочен\' AND DaysOverdue > 30;</pre>' +
            '<p>Создайте фильтрованный индекс с именем <code>IX_Loans_Overdue</code>: ключ — <code>DaysOverdue</code>, <code>ClientID</code> — в <code>INCLUDE</code>, и только строки со статусом <b>Просрочен</b>.</p>',
          solution: "CREATE INDEX IX_Loans_Overdue\nON Loans (DaysOverdue)\nINCLUDE (ClientID)\nWHERE Status = N'Просрочен';",
          probe: [
            "SELECT i.name AS IndexName, i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Loans') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;",
            {
              sql: "SET SHOWPLAN_TEXT ON;\nGO\nSELECT ClientID, DaysOverdue FROM Loans WHERE Status = N'Просрочен' AND DaysOverdue > 30;\nGO\nSET SHOWPLAN_TEXT OFF;",
              msg: 'Запрос отдела взыскания должен искать по вашему индексу'
            }
          ],
          hint: 'Условие WHERE пишут в самом конце CREATE INDEX, после INCLUDE.',
          wrong: ['CREATE INDEX IX_Loans_Overdue ON Loans (DaysOverdue) INCLUDE (ClientID);', "CREATE INDEX IX_Loans_Overdue ON Loans (DaysOverdue) INCLUDE (ClientID) WHERE Status = N'Активен';", 'CREATE INDEX IX_Loans_Overdue ON Loans (Status, DaysOverdue) INCLUDE (ClientID);'],
          alsoOk: ["CREATE NONCLUSTERED INDEX IX_Loans_Overdue ON Loans (DaysOverdue ASC) INCLUDE (ClientID) WHERE (Status = N'Просрочен');"]
        },
        {
          t: 'quiz', id: 'm25l2t4',
          q: "<p>Запрос <code>SELECT * FROM Transactions WHERE Channel = N'Терминал'</code> возвращает 2877 строк из 10 216. Индекс по <code>Channel</code> есть, но сервер его не использует. Почему?</p>",
          options: ['Индекс повреждён, его нужно перестроить', 'Почти три тысячи походов в таблицу дороже, чем один полный просмотр', 'Индексы не работают с текстом', 'Нужно включить индекс командой ENABLE'],
          answer: 1,
          explain: 'Некластеризованный индекс выгоден, когда нужных строк мало или когда он покрывает запрос. Четверть таблицы — это много.'
        },
        {
          t: 'task', id: 'm25l2t5', title: 'Номер счёта не повторяется', write: true,
          text: '<p>Счета ищут по <code>AccountNumber</code>, и повториться он не должен. Сделайте так, чтобы <b>один</b> индекс решил обе задачи: быстрый поиск и запрет повторов. Имя любое, дополнительных столбцов не нужно.</p>',
          solution: 'CREATE UNIQUE INDEX UX_Accounts_AccountNumber\nON Accounts (AccountNumber);',
          probe: ["SELECT i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Accounts') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;", 'SELECT COUNT(*) AS Cnt FROM Accounts;'],
          hint: 'К обычному CREATE INDEX добавляется одно слово.',
          wrong: ['CREATE INDEX IX ON Accounts (AccountNumber);', 'CREATE UNIQUE INDEX UX ON Accounts (AccountNumber, ClientID);'],
          alsoOk: ['ALTER TABLE Accounts ADD CONSTRAINT UQ_Accounts_Number UNIQUE (AccountNumber);']
        }
      ]
    },
    {
      id: 'm25l3', title: 'План запроса и условия, понятные индексу', minutes: 20,
      steps: [
        {
          t: 'text', title: 'Навигатор выбирает дорогу',
          html: '<p>Вы говорите навигатору, <b>куда</b> ехать, а дорогу он выбирает сам. В SQL то же самое: запрос описывает, что нужно, а <b>оптимизатор</b> (query optimizer) решает, как это достать. Его решение — <b>план запроса</b> (execution plan).</p>' +
            '<p>В SSMS есть два вида:</p>' +
            '<ul><li><b>предполагаемый</b> — <code>Ctrl+L</code>: запрос не выполняется, все числа — догадка;</li>' +
            '<li><b>действительный</b> — <code>Ctrl+M</code>, потом выполнить: рядом с догадкой видно, сколько строк было на самом деле.</li></ul>' +
            '<p>В курсе план открывается на вкладке под примером, а числа строк — настоящие.</p>' +
            '<p>План — это дерево операторов. Читают его <b>справа налево</b>: справа строки достают из таблиц, слева получается готовый ответ. Чем толще стрелка, тем больше по ней прошло строк. Проценты показывают, на какой оператор придётся основная работа, — с него и начинают.</p>'
        },
        {
          t: 'example', title: 'Прочитать план',
          html: '<p>Счета клиентов из Нарына. Выполните и откройте вкладку «План запроса»:</p>',
          sql: "SELECT c.LastName, a.AccountNumber, a.Balance\nFROM Clients c\nJOIN Accounts a ON a.ClientID = c.ClientID\nWHERE c.City = N'Нарын'\nORDER BY a.Balance DESC;",
          after: '<p>Идите справа налево: сервер прочитал всех клиентов и отобрал Нарын, потом для каждого отобранного прочитал таблицу счетов целиком, соединил и отсортировал. Нажмите на любой оператор — под планом появится пояснение.</p>' +
            '<p>Под планом — совет: не хватает индекса по <code>Accounts.ClientID</code>. Внешний ключ сам индекса <b>не создаёт</b>, и о нём постоянно забывают.</p>'
        },
        {
          t: 'text', title: 'Двенадцать слов, которых хватает для начала',
          html: '<table><tr><th>Оператор</th><th>Что делает</th><th>Повод задуматься</th></tr>' +
            '<tr><td><b>Clustered Index Seek</b>, <b>Index Seek</b></td><td>спускается по дереву сразу к месту</td><td>если дальше читает тысячи строк</td></tr>' +
            '<tr><td><b>Clustered Index Scan</b>, <b>Index Scan</b>, <b>Table Scan</b></td><td>читает всё подряд</td><td>если нужны были единицы строк</td></tr>' +
            '<tr><td><b>Key Lookup</b>, <b>RID Lookup</b></td><td>ходит в таблицу за недостающими столбцами</td><td>если походов сотни</td></tr>' +
            '<tr><td><b>Nested Loops</b></td><td>для каждой строки из верхней ветки ищет пару в нижней</td><td>если в верхней много строк, а в нижней Scan</td></tr>' +
            '<tr><td><b>Hash Match</b></td><td>раскладывает одну таблицу по корзинам в памяти, вторую сверяет</td><td>обычен для больших наборов</td></tr>' +
            '<tr><td><b>Merge Join</b></td><td>идёт по двум отсортированным наборам сразу</td><td>если ради него пришлось сортировать</td></tr>' +
            '<tr><td><b>Sort</b></td><td>сортирует в памяти</td><td>если индекс мог дать готовый порядок</td></tr>' +
            '<tr><td><b>Stream Aggregate</b></td><td>считает итоги по отсортированным строкам</td><td>—</td></tr></table>' +
            '<p>Плохих операторов нет. Просмотр маленькой таблицы или отчёт по всем строкам — это нормально. Вопрос всегда один: соразмерна ли работа ответу.</p>'
        },
        {
          t: 'widget', title: 'Функция над столбцом', w: 'planCompare',
          opts: {
            title: 'Обороты за октябрь 2026',
            setup: 'CREATE INDEX IX_date\nON Transactions (TransDate)\nINCLUDE (Amount);',
            a: { title: 'YEAR и MONTH', sql: 'SELECT SUM(Amount)\nFROM Transactions\nWHERE YEAR(TransDate) = 2026 AND MONTH(TransDate) = 10' },
            b: { title: 'Диапазон дат', sql: "SELECT SUM(Amount)\nFROM Transactions\nWHERE TransDate >= '20261001'\nAND TransDate < '20261101'" }
          },
          after: '<p>Ответ один и тот же, индекс один и тот же, а чтений 36 и 4. Слева сервер вынужден посчитать <code>YEAR</code> и <code>MONTH</code> для каждой строки: в индексе лежат даты, а не месяцы.</p>'
        },
        {
          t: 'text', title: 'Не прячьте столбец',
          html: '<p>Условие, по которому можно искать в индексе, называют <b>SARG</b> (search argument). Правило простое: столбец стоит с одной стороны сравнения <b>один</b>, без функций и вычислений. Всё остальное — на другой стороне.</p>' +
            '<table><tr><th>Индекс не поможет искать</th><th>То же самое, но поможет</th></tr>' +
            "<tr><td><code>YEAR(TransDate) = 2026</code></td><td><code>TransDate >= '20260101' AND TransDate &lt; '20270101'</code></td></tr>" +
            '<tr><td><code>Amount * 1.1 > 50000</code></td><td><code>Amount > 50000 / 1.1</code></td></tr>' +
            "<tr><td><code>LEFT(LastName, 2) = N'Ас'</code></td><td><code>LastName LIKE N'Ас%'</code></td></tr>" +
            "<tr><td><code>LastName LIKE N'%ов'</code></td><td>не заменить: конец слова в индексе не упорядочен</td></tr>" +
            "<tr><td><code>ISNULL(CloseDate, '19000101') = '19000101'</code></td><td><code>CloseDate IS NULL</code></td></tr>" +
            "<tr><td><code>AccountNumber = 1280178488556591</code></td><td><code>AccountNumber = '1280178488556591'</code></td></tr></table>" +
            '<p>Последняя строка — <b>неявное преобразование</b>. Столбец текстовый, а сравнивают с числом. По правилам T-SQL к числу приводится текст, то есть <b>каждое</b> значение столбца.</p>' +
            '<div class="key"><b>Исключение</b><code>CAST(TransDate AS date) = \'20261015\'</code> сервер умеет превращать в диапазон сам. Но с <code>YEAR</code>, <code>MONTH</code>, <code>FORMAT</code> и <code>CONVERT</code> в текст такого не бывает.</div>'
        },
        {
          t: 'widget', title: 'Забыли кавычки', w: 'planCompare',
          opts: {
            title: 'Счёт по номеру',
            setup: 'CREATE INDEX IX_num\nON Accounts (AccountNumber)\nINCLUDE (ClientID, Balance);',
            a: { title: 'Число', sql: 'SELECT ClientID, Balance\nFROM Accounts\nWHERE AccountNumber = 1280759564660209' },
            b: { title: 'Текст', sql: "SELECT ClientID, Balance\nFROM Accounts\nWHERE AccountNumber = '1280759564660209'" }
          },
          after: '<p>На 354 счетах разница пустяковая, 3 чтения и 2. Смотрите не на числа, а на слова: слева <b>Scan</b>, справа <b>Seek</b>. На миллионе счетов это будут тысячи страниц против трёх. Такая ошибка часто прячется в программе, где параметр объявили не тем типом.</p>'
        },
        {
          t: 'widget', title: 'Почему сервер не взял мой индекс', w: 'planCompare',
          opts: {
            title: 'Один индекс, два счёта',
            setup: 'CREATE INDEX IX_acc\nON Transactions (AccountID);',
            a: { title: 'Счёт 1003: 24 операции', sql: 'SELECT *\nFROM Transactions\nWHERE AccountID = 1003' },
            b: { title: 'Счёт 1004: 60 операций', sql: 'SELECT *\nFROM Transactions\nWHERE AccountID = 1004' },
            note: 'Запросы одинаковые, а планы разные: сервер заранее знает, сколько строк найдётся, и считает, что дешевле.'
          },
          after: '<p>Откуда он знает число строк, ещё не прочитав их? Из <b>статистики</b> — о ней следующий урок. Отсюда же неприятный случай: процедуру впервые вызвали для маленького счёта, план запомнили, а потом с ним же обслуживают огромный. Это называют <b>прослушиванием параметров</b> (parameter sniffing). Самое простое лекарство — <code>OPTION (RECOMPILE)</code> в конце запроса: строить план заново при каждом вызове.</p>'
        },
        {
          t: 'quiz', id: 'm25l3q1',
          q: '<p>Индекс по <code>TransDate</code> есть. Какое условие позволит серверу искать, а не просматривать всё?</p>',
          options: ["<code>DATEDIFF(day, TransDate, '20261101') <= 30</code>", "<code>TransDate >= DATEADD(day, -30, '20261101')</code>", "<code>FORMAT(TransDate, 'yyyyMM') = '202610'</code>", "<code>TransDate + 30 >= '20261101'</code>"],
          answer: 1,
          explain: 'Только здесь столбец стоит один. DATEADD считается один раз, над константой, ещё до поиска.'
        },
        {
          t: 'quiz', id: 'm25l3q2',
          q: '<p>В плане: Nested Loops, в верхней ветке 5 000 строк, в нижней — Clustered Index Scan таблицы счетов. Что это значит?</p>',
          options: ['Всё хорошо: Nested Loops — самый быстрый способ', 'Таблица счетов читается целиком пять тысяч раз', 'Сервер прочитал 5 000 счетов', 'План испорчен, запрос вернёт ошибку'],
          answer: 1,
          explain: 'Nested Loops повторяет нижнюю ветку для каждой строки из верхней. Нужен индекс, чтобы там стал Seek, — или Hash Match вместо цикла.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm25l3t1', title: 'Комиссии первого полугодия',
          text: '<p>Запрос верный, но индекс по дате ему не поможет. Перепишите условие по дате так, чтобы <code>TransDate</code> стоял без функций. Результат — тот же: одна строка, <code>Cnt</code> и <code>Total</code>.</p>',
          starter: "SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total\nFROM Transactions\nWHERE TransType = N'Комиссия'\n  AND YEAR(TransDate) = 2026\n  AND MONTH(TransDate) <= 6;",
          solution: "SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total\nFROM Transactions\nWHERE TransType = N'Комиссия'\n  AND TransDate >= '20260101'\n  AND TransDate < '20260701';",
          check: {
            names: true,
            forbid: [['\\b(YEAR|MONTH|DATEPART|DATENAME|FORMAT|CONVERT|CAST|DATEDIFF|EOMONTH|DATETRUNC)\\s*\\(\\s*(\\w+\\s*,\\s*)?(\\w+\\.)?TransDate', 'TransDate всё ещё внутри функции. Оставьте столбец один, а границы напишите датами.']]
          },
          hint: 'С 1 января включительно до 1 июля не включая.',
          wrong: ["SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total FROM Transactions WHERE TransType = N'Комиссия' AND YEAR(TransDate) = 2026 AND MONTH(TransDate) <= 6;", "SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total FROM Transactions WHERE TransType = N'Комиссия' AND TransDate >= '20260101' AND TransDate <= '20260601';"],
          alsoOk: ["DECLARE @from datetime = '20260101'; SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total FROM Transactions WHERE TransType = N'Комиссия' AND TransDate >= @from AND TransDate < DATEADD(month, 6, @from);"]
        },
        {
          t: 'task', id: 'm25l3t2', title: 'Три условия с подвохом',
          text: '<p>Перепишите запрос так, чтобы во <b>всех трёх</b> условиях столбец стоял без функций и вычислений. Результат не должен измениться.</p>',
          starter: "SELECT AccountID, AccountNumber, Balance\nFROM Accounts\nWHERE LEFT(AccountNumber, 4) = '1280'\n  AND ISNULL(CloseDate, '19000101') = '19000101'\n  AND Balance * 2 > 800000;",
          solution: "SELECT AccountID, AccountNumber, Balance\nFROM Accounts\nWHERE AccountNumber LIKE '1280%'\n  AND CloseDate IS NULL\n  AND Balance > 800000 / 2;",
          check: {
            names: true,
            forbid: [
              ['\\b(LEFT|SUBSTRING|CHARINDEX|ISNULL|COALESCE|LEN)\\s*\\(', 'Одно из условий всё ещё прячет столбец в функцию.'],
              ['Balance\\s*[*/+-]|[*/+-]\\s*Balance', 'Перенесите вычисление на другую сторону сравнения: Balance должен стоять один.']
            ]
          },
          hint: 'Начало строки ищет LIKE с процентом в конце. Пустую дату — IS NULL.',
          wrong: ["SELECT AccountID, AccountNumber, Balance FROM Accounts WHERE AccountNumber LIKE '1280%' AND CloseDate IS NOT NULL AND Balance > 400000;", "SELECT AccountID, AccountNumber, Balance FROM Accounts WHERE AccountNumber LIKE '1280%' AND CloseDate IS NULL AND Balance > 1600000;"],
          alsoOk: ["SELECT AccountID, AccountNumber, Balance FROM Accounts WHERE AccountNumber >= '1280' AND AccountNumber < '1281' AND CloseDate IS NULL AND Balance > 400000;"]
        },
        {
          t: 'quiz', id: 'm25l3t3',
          q: '<p>Столбец <code>Phone</code> — <code>varchar(20)</code>, индекс по нему есть. Программа ищет <code>WHERE Phone = 996770374461</code> и работает медленно. Причина?</p>',
          options: ['Телефоны нельзя индексировать', 'Сервер переводит каждый телефон в число, прежде чем сравнить', 'Нужен кластеризованный индекс', 'В номере слишком много цифр'],
          answer: 1,
          explain: 'Число важнее текста в порядке приоритета типов, поэтому преобразуется столбец. Поставьте кавычки или исправьте тип параметра в программе.'
        },
        {
          t: 'order', id: 'm25l3t4',
          q: '<p>В каком порядке разбирать план медленного запроса?</p>',
          items: ['Найти операторы с наибольшей долей работы', 'Сравнить, сколько строк они прочитали и сколько отдали', 'Понять, почему прочитано лишнее: нет индекса или столбец спрятан в функции', 'Исправить условие или создать индекс', 'Снова посмотреть план и число чтений'],
          explain: 'Начинают с самого дорогого места, а не с первого непонятного слова. И всегда проверяют, что правка действительно помогла.'
        },
        {
          t: 'quiz', id: 'm25l3t5',
          q: '<p>Отчёт складывает суммы <b>всех</b> операций за всё время. В плане — Clustered Index Scan. Что делать?</p>',
          options: ['Создать индекс, чтобы получить Seek', 'Ничего плохого: нужны все строки, значит, их и нужно прочитать', 'Добавить подсказку FORCESEEK', 'Переписать через курсор'],
          answer: 1,
          explain: 'Просмотр — не ошибка, когда нужно почти всё. Помочь может узкий покрывающий или колоночный индекс (модуль 27): читать придётся те же строки, но меньше страниц.'
        }
      ]
    },
    {
      id: 'm25l4', title: 'Как разобрать медленный запрос', minutes: 20,
      steps: [
        {
          t: 'text', title: '«Отчёт идёт семь минут»',
          html: '<p>Первый порыв — создать побольше индексов. Не спешите. Сначала измерить, потом понять, потом чинить:</p>' +
            '<ol><li><b>Убедиться, что запрос работает, а не ждёт.</b> Если его держит чужая транзакция, индексы ни при чём (модуль 24).</li>' +
            '<li><b>Измерить.</b> <code>SET STATISTICS IO, TIME ON</code>: какая таблица читается больше всех.</li>' +
            '<li><b>Посмотреть план.</b> Где основная работа и почему.</li>' +
            '<li><b>Проверить сам запрос.</b> Функции над столбцами, лишние столбцы и таблицы, <code>SELECT *</code>.</li>' +
            '<li><b>И только потом — индекс.</b> Новый или расширить тот, что есть.</li>' +
            '<li><b>Измерить снова</b> и записать «было — стало».</li></ol>'
        },
        {
          t: 'example', title: 'Измерить',
          html: '<p>Выписка по клиенту 15 за 2026 год. Клиентам кажется, что она «долго открывается»:</p>',
          sql: "SET STATISTICS IO, TIME ON;\n\nSELECT a.AccountNumber, t.TransDate, t.Amount, t.Category\nFROM Accounts a\nJOIN Transactions t ON t.AccountID = a.AccountID\nWHERE a.ClientID = 15\n  AND t.TransDate >= '20260101'\nORDER BY t.TransDate;",
          after: '<p>На вкладке «Сообщения» две таблицы: <code>Accounts</code> — 5 чтений, <code>Transactions</code> — 178. Чинить нужно вторую. Время в курсе расчётное, у всех одинаковое; на рабочем сервере смотрите на <b>время ЦП</b> и на чтения.</p>' +
            '<p>В плане видно почему: ради четырёх строк прочитаны все десять тысяч. Там же — совет сервера: какого индекса не хватает. Кнопка «Проверить» под ним покажет, каким стал бы план.</p>'
        },
        {
          t: 'widget', title: 'Было и стало', w: 'planCompare',
          opts: {
            title: 'Выписка клиента 15',
            a: {
              title: 'Как сейчас',
              sql: "SELECT a.AccountNumber, t.TransDate, t.Amount, t.Category\nFROM Accounts a\nJOIN Transactions t ON t.AccountID = a.AccountID\nWHERE a.ClientID = 15\nAND t.TransDate >= '20260101'"
            },
            b: {
              title: 'С двумя индексами',
              setup: 'CREATE INDEX IX_Accounts_ClientID\nON Accounts (ClientID)\nINCLUDE (AccountNumber);\nCREATE INDEX IX_Transactions_Account_Date\nON Transactions (AccountID, TransDate)\nINCLUDE (Amount, Category);',
              sql: "SELECT a.AccountNumber, t.TransDate, t.Amount, t.Category\nFROM Accounts a\nJOIN Transactions t ON t.AccountID = a.AccountID\nWHERE a.ClientID = 15\nAND t.TransDate >= '20260101'"
            }
          },
          after: '<p>183 чтения против 6. Изменился и сам путь: вместо Hash Match с двумя просмотрами — два коротких поиска через Nested Loops.</p>'
        },
        {
          t: 'text', title: 'Статистика: откуда сервер знает число строк',
          html: '<p>Прежде чем выбрать дорогу, оптимизатор прикидывает, сколько строк найдётся. Для этого по столбцам хранится <b>статистика</b> (statistics): сколько разных значений и как они распределены — гистограмма не больше чем из 200 ступенек.</p>' +
            '<ul><li>Для столбцов индекса статистика появляется сама, для столбцов из условий сервер её тоже создаёт — если не выключен <code>AUTO_CREATE_STATISTICS</code>.</li>' +
            '<li>Обновляется она тоже сама, но не сразу: в таблице на 2 миллиона строк — примерно после 45 тысяч изменений.</li>' +
            '<li>Между обновлениями она может <b>врать</b>. Загрузили сегодняшний день, а гистограмма заканчивается вчерашним: сервер думает, что строк нет, и выбирает план для пустой таблицы.</li></ul>' +
            '<pre class="sql">UPDATE STATISTICS Transactions;                      -- по образцу строк\nUPDATE STATISTICS Transactions WITH FULLSCAN;        -- прочитать всё, точнее\nDBCC SHOW_STATISTICS (\'Transactions\', PK_Transactions);   -- посмотреть гистограмму</pre>' +
            '<p>Признак беды в действительном плане: ожидали 1 строку, а пришло 50 000. Тогда сначала обновляют статистику, а уже потом трогают запрос. После большой загрузки администратор делает это сразу, не дожидаясь автоматики.</p>'
        },
        {
          t: 'text', title: 'Советы сервера о недостающих индексах',
          html: '<p>Под планом сервер иногда пишет готовую команду <code>CREATE INDEX</code>. Все такие советы он копит, пока его не перезапустят:</p>' +
            '<pre class="sql">SELECT d.statement, d.equality_columns, d.inequality_columns, d.included_columns,\n       s.user_seeks, s.avg_user_impact\nFROM sys.dm_db_missing_index_details d\nJOIN sys.dm_db_missing_index_groups g ON g.index_handle = d.index_handle\nJOIN sys.dm_db_missing_index_group_stats s ON s.group_handle = g.index_group_handle\nORDER BY s.user_seeks * s.avg_total_user_cost * s.avg_user_impact DESC;</pre>' +
            '<p>Совет — это подсказка, а не приказ:</p>' +
            '<ul><li>он смотрит на один запрос и не знает об остальных. Три запроса — три почти одинаковых индекса, хотя хватило бы одного;</li>' +
            '<li>порядок столбцов внутри равенств он выбирает не всегда удачно;</li>' +
            '<li>в <code>INCLUDE</code> охотно складывает половину таблицы;</li>' +
            '<li>цену для <code>INSERT</code> и <code>UPDATE</code> не считает.</li></ul>' +
            '<p>Прежде чем создавать, посмотрите, какие индексы уже есть. Часто достаточно добавить столбец к существующему.</p>'
        },
        {
          t: 'example', title: 'Найти лишние индексы', write: true,
          html: '<p>За годы на таблицу навешали индексов. Соберём столбцы каждого в одну строку и сравним глазами:</p>',
          setup: 'CREATE INDEX IX_Trans_Acc ON Transactions (AccountID);\nCREATE INDEX IX_Trans_Acc2 ON Transactions (AccountID, TransDate) INCLUDE (Amount);\nCREATE INDEX IX_Trans_Date ON Transactions (TransDate);\nCREATE INDEX IX_Trans_Acc_Copy ON Transactions (AccountID);',
          sql: "SELECT i.name AS IndexName,\n       STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name END, ', ')\n           WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n       STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') AS Included\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Transactions')\nGROUP BY i.name\nORDER BY KeyColumns;\n\nDROP INDEX IX_Trans_Acc_Copy ON Transactions;\nDROP INDEX IX_Trans_Acc ON Transactions;",
          after: '<p><code>IX_Trans_Acc_Copy</code> — точная копия. А <code>IX_Trans_Acc</code> лишний потому, что его столбец — начало индекса <code>(AccountID, TransDate)</code>: всё, что умеет короткий, умеет и длинный. Индекс по <code>TransDate</code> оставляем: дата в длинном стоит второй, искать по ней он не может.</p>'
        },
        {
          t: 'text', title: 'Прежде чем удалить',
          html: '<p>Как часто индексом пользуются, сервер тоже считает:</p>' +
            '<pre class="sql">SELECT i.name, s.user_seeks, s.user_scans, s.user_lookups, s.user_updates\nFROM sys.indexes i\nLEFT JOIN sys.dm_db_index_usage_stats s\n       ON s.object_id = i.object_id AND s.index_id = i.index_id AND s.database_id = DB_ID()\nWHERE i.object_id = OBJECT_ID(\'Transactions\');</pre>' +
            '<p>Ноль поисков и миллион обновлений — кандидат на удаление. Но сначала три проверки:</p>' +
            '<ul><li>счётчики обнуляются при перезапуске сервера: спросите, сколько он работает. Годовой отчёт пользуется индексом раз в год;</li>' +
            '<li>уникальный индекс и индекс ключа нужны для правил, а не для скорости;</li>' +
            '<li>текст индекса сохраните, чтобы вернуть его за минуту. Можно сначала отключить: <code>ALTER INDEX имя ON таблица DISABLE;</code>, а вернуть — <code>REBUILD</code>. Только не отключайте кластеризованный: вместе с ним недоступна вся таблица.</li></ul>' +
            '<div class="tip"><b>Создавать — тихо</b>Обычное создание индекса на время останавливает запись в таблицу. В редакции Enterprise есть <code>WITH (ONLINE = ON)</code>, в остальных это делают ночью.</div>'
        },
        {
          t: 'order', id: 'm25l4q1',
          q: '<p>Пользователи жалуются: выписка открывается минуту. Расставьте шаги.</p>',
          items: ['Проверить, не ждёт ли запрос чужую блокировку', 'Измерить чтения: SET STATISTICS IO ON', 'Открыть план и найти самое дорогое место', 'Исправить запрос: условия, лишние столбцы', 'Создать или расширить индекс', 'Измерить снова и сравнить'],
          explain: 'Индекс — почти в самом конце: он не помогает от блокировок и не лечит функцию над столбцом. А без второго замера вы не узнаете, стало ли лучше.'
        },
        {
          t: 'quiz', id: 'm25l4q2',
          q: '<p>В действительном плане: ожидалась 1 строка, пришло 80 000. Вчера запрос работал быстро, ночью загрузили данные. С чего начать?</p>',
          options: ['Создать индексы по всем столбцам', 'Обновить статистику таблицы', 'Перезапустить сервер', 'Переписать запрос на курсор'],
          answer: 1,
          explain: 'Большое расхождение между ожиданием и фактом — признак устаревшей статистики. Сервер выбрал план для одной строки.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm25l4t1', title: 'Лишний из пяти', write: true,
          setup: 'CREATE INDEX IX_Loans_Client ON Loans (ClientID);\nCREATE INDEX IX_Loans_Client_Status ON Loans (ClientID, Status) INCLUDE (Amount);\nCREATE INDEX IX_Loans_Status ON Loans (Status);\nCREATE INDEX IX_Loans_Employee ON Loans (EmployeeID);\nCREATE INDEX IX_Loans_Product ON Loans (ProductID, IssueDate);',
          text: '<p>У таблицы <code>Loans</code> пять индексов:</p>' +
            '<table><tr><th>Имя</th><th>Ключ</th><th>INCLUDE</th></tr>' +
            '<tr><td>IX_Loans_Client</td><td>ClientID</td><td></td></tr>' +
            '<tr><td>IX_Loans_Client_Status</td><td>ClientID, Status</td><td>Amount</td></tr>' +
            '<tr><td>IX_Loans_Status</td><td>Status</td><td></td></tr>' +
            '<tr><td>IX_Loans_Employee</td><td>EmployeeID</td><td></td></tr>' +
            '<tr><td>IX_Loans_Product</td><td>ProductID, IssueDate</td><td></td></tr></table>' +
            '<p>Один из них не умеет ничего, чего не умел бы другой. Удалите только его.</p>',
          solution: 'DROP INDEX IX_Loans_Client ON Loans;',
          probe: ["SELECT name FROM sys.indexes WHERE object_id = OBJECT_ID('Loans');"],
          hint: 'Ищите индекс, чей ключ — начало ключа другого индекса.',
          wrong: ['DROP INDEX IX_Loans_Status ON Loans;', 'DROP INDEX IX_Loans_Client ON Loans; DROP INDEX IX_Loans_Status ON Loans;', 'DROP INDEX IX_Loans_Client_Status ON Loans;'],
          alsoOk: ['DROP INDEX IF EXISTS IX_Loans_Client ON dbo.Loans;']
        },
        {
          t: 'task', id: 'm25l4t2', title: 'Расширить, а не плодить', write: true,
          setup: 'CREATE INDEX IX_Transactions_Account ON Transactions (AccountID, TransDate);',
          text: '<p>У <code>Transactions</code> есть индекс <code>IX_Transactions_Account</code> по <code>(AccountID, TransDate)</code>. Частый запрос просит ещё <code>Amount</code> и <code>TransType</code>, и сервер советует новый индекс. Второй почти такой же не нужен.</p>' +
            '<p>Замените существующий: имя и ключ прежние, а <code>Amount</code> и <code>TransType</code> — в <code>INCLUDE</code>. В таблице должен остаться один индекс, не считая первичного ключа.</p>',
          solution: 'CREATE INDEX IX_Transactions_Account\nON Transactions (AccountID, TransDate)\nINCLUDE (Amount, TransType)\nWITH (DROP_EXISTING = ON);',
          probe: ["SELECT i.name AS IndexName, i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Transactions') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;"],
          hint: 'Либо DROP INDEX и CREATE INDEX, либо одна команда с WITH (DROP_EXISTING = ON).',
          wrong: ['CREATE INDEX IX_Transactions_Account2 ON Transactions (AccountID, TransDate) INCLUDE (Amount, TransType);', 'DROP INDEX IX_Transactions_Account ON Transactions; CREATE INDEX IX_Transactions_Account ON Transactions (AccountID) INCLUDE (TransDate, Amount, TransType);'],
          alsoOk: ['DROP INDEX IX_Transactions_Account ON Transactions; CREATE INDEX IX_Transactions_Account ON Transactions (AccountID, TransDate) INCLUDE (TransType, Amount);']
        },
        {
          t: 'quiz', id: 'm25l4t3',
          q: '<p>Счётчики показывают: индексом не пользовались ни разу. Сервер перезапустили вчера. Что делать?</p>',
          options: ['Удалить немедленно', 'Подождать хотя бы месяц и посмотреть снова', 'Перестроить индекс', 'Сделать его кластеризованным'],
          answer: 1,
          explain: 'За один день не было ни закрытия месяца, ни квартального отчёта. Счётчики копятся только с последнего запуска.'
        },
        {
          t: 'task', id: 'm25l4t4', title: 'Не тащить лишнего', write: true,
          text: '<p>Отчёт «последние пять операций счёта 1004» берёт все столбцы и сортирует все операции счёта:</p>' +
            '<pre class="sql">SELECT TOP (5) * FROM Transactions\nWHERE AccountID = 1004 ORDER BY TransDate DESC;</pre>' +
            '<p>На экране нужны только дата и сумма. Создайте индекс <code>IX_Transactions_Last</code>, который отдаст их уже отсортированными: ключ — <code>AccountID</code>, затем <code>TransDate</code> <b>по убыванию</b>, <code>Amount</code> — в <code>INCLUDE</code>. После этого выполните запрос, который выводит только <code>TransDate</code> и <code>Amount</code>.</p>',
          solution: 'CREATE INDEX IX_Transactions_Last\nON Transactions (AccountID, TransDate DESC)\nINCLUDE (Amount);\nGO\nSELECT TOP (5) TransDate, Amount\nFROM Transactions\nWHERE AccountID = 1004\nORDER BY TransDate DESC;',
          probe: ["SELECT i.name AS IndexName, i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Transactions') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;", 'SET SHOWPLAN_TEXT ON;\nGO\nSELECT TOP (5) TransDate, Amount FROM Transactions WHERE AccountID = 1004 ORDER BY TransDate DESC;\nGO\nSET SHOWPLAN_TEXT OFF;'],
          check: { result: true, names: true, ordered: true },
          hint: 'Направление пишут сразу после столбца: TransDate DESC. В плане не должно остаться Sort.',
          wrong: ['CREATE INDEX IX_Transactions_Last ON Transactions (AccountID) INCLUDE (TransDate, Amount); SELECT TOP (5) TransDate, Amount FROM Transactions WHERE AccountID = 1004 ORDER BY TransDate DESC;', 'CREATE INDEX IX_Transactions_Last ON Transactions (AccountID, TransDate DESC) INCLUDE (Amount); SELECT TOP (5) * FROM Transactions WHERE AccountID = 1004 ORDER BY TransDate DESC;'],
          alsoOk: ['CREATE NONCLUSTERED INDEX IX_Transactions_Last ON dbo.Transactions (AccountID ASC, TransDate DESC) INCLUDE (Amount); SELECT TOP 5 t.TransDate, t.Amount FROM Transactions t WHERE t.AccountID = 1004 ORDER BY t.TransDate DESC;']
        },
        {
          t: 'quiz', id: 'm25l4t5',
          q: '<p>Какие утверждения о совете «недостающий индекс» верны? Отметьте все.</p>',
          options: ['Он не учитывает, насколько замедлится вставка', 'Его нужно выполнять сразу, сервер не ошибается', 'Похожий индекс может уже существовать', 'После перезапуска сервера накопленные советы пропадают'],
          answer: [0, 2, 3],
          explain: 'Совет рассчитан под один запрос. Решение — за человеком, который видит все запросы и все индексы таблицы.'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm25hw1', title: 'Звонок в контакт-центр', write: true,
      text: '<p>Клиент звонит, программа определяет номер и показывает, кто это:</p>' +
        '<pre class="sql">SELECT ClientID, LastName, FirstName FROM Clients\nWHERE Phone = \'+996770374461\';</pre>' +
        '<p>Сейчас читается вся таблица. Создайте покрывающий индекс с именем <code>IX_Clients_Phone</code>. В ключе — только то, по чему ищут. Столбец <code>ClientID</code> добавлять не нужно: он ключ кластеризованного индекса и уже есть в любом другом.</p>',
      solution: 'CREATE INDEX IX_Clients_Phone\nON Clients (Phone)\nINCLUDE (LastName, FirstName);',
      probe: ["SELECT i.name AS IndexName, i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Clients') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;", "SET SHOWPLAN_TEXT ON;\nGO\nSELECT ClientID, LastName, FirstName FROM Clients WHERE Phone = '+996770374461';\nGO\nSET SHOWPLAN_TEXT OFF;"],
      hint: 'Ищем по Phone, фамилию и имя только показываем.',
      wrong: ['CREATE INDEX IX_Clients_Phone ON Clients (Phone);', 'CREATE INDEX IX_Clients_Phone ON Clients (LastName, FirstName) INCLUDE (Phone);', 'CREATE INDEX IX_Clients_Phone ON Clients (Phone, LastName, FirstName);'],
      alsoOk: ['CREATE NONCLUSTERED INDEX IX_Clients_Phone ON dbo.Clients (Phone) INCLUDE (FirstName, LastName);']
    },
    {
      id: 'm25hw2', title: 'Внешние ключи без опоры', write: true,
      text: '<p>Удаление клиента идёт долго: сервер проверяет, нет ли у него счетов и кредитов, и каждый раз читает <code>Accounts</code> и <code>Loans</code> целиком. Внешний ключ индекса не создаёт.</p>' +
        '<p>Создайте <b>два</b> индекса: для столбца <code>ClientID</code> в каждой из этих таблиц. Имена любые, дополнительных столбцов не нужно.</p>',
      solution: 'CREATE INDEX IX_Accounts_ClientID ON Accounts (ClientID);\nCREATE INDEX IX_Loans_ClientID ON Loans (ClientID);',
      probe: ["SELECT i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Accounts') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;", "SELECT i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Loans') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;"],
      hint: 'Два CREATE INDEX — по одному на таблицу.',
      wrong: ['CREATE INDEX IX_Accounts_ClientID ON Accounts (ClientID);', 'CREATE UNIQUE INDEX IX1 ON Loans (ClientID, LoanID); CREATE INDEX IX2 ON Accounts (ClientID);', 'CREATE INDEX IX1 ON Clients (ClientID); CREATE INDEX IX2 ON Accounts (ClientID);'],
      alsoOk: ['CREATE INDEX a ON Loans (ClientID); CREATE NONCLUSTERED INDEX b ON Accounts (ClientID);']
    },
    {
      id: 'm25hw3', title: 'Отчёт, который прячет столбцы',
      text: '<p>Отчёт показывает крупные октябрьские операции по каналам. Он верный, но ни одно условие не может воспользоваться индексом. Перепишите его: в <code>WHERE</code> столбцы <code>TransDate</code>, <code>Amount</code> и <code>Channel</code> должны стоять без функций и вычислений. Результат прежний.</p>',
      starter: "SELECT Channel, COUNT(*) AS Cnt, SUM(Amount) AS Total\nFROM Transactions\nWHERE CONVERT(char(6), TransDate, 112) = '202610'\n  AND Amount / 1000 >= 20\n  AND LEFT(Channel, 1) = N'К'\nGROUP BY Channel;",
      solution: "SELECT Channel, COUNT(*) AS Cnt, SUM(Amount) AS Total\nFROM Transactions\nWHERE TransDate >= '20261001'\n  AND TransDate < '20261101'\n  AND Amount >= 20 * 1000\n  AND Channel LIKE N'К%'\nGROUP BY Channel;",
      check: {
        names: true,
        forbid: [
          ['\\b(YEAR|MONTH|DATEPART|FORMAT|CONVERT|CAST|DATEDIFF|DATETRUNC|LEFT|SUBSTRING|CHARINDEX)\\s*\\(', 'Одно из условий всё ещё прячет столбец в функцию.'],
          ['Amount\\s*[*/+-]|[*/+-]\\s*Amount', 'Перенесите деление на другую сторону: Amount должен стоять один.']
        ]
      },
      hint: 'Три условия — три приёма: диапазон дат, перенос вычисления, LIKE с процентом в конце.',
      wrong: ["SELECT Channel, COUNT(*) AS Cnt, SUM(Amount) AS Total FROM Transactions WHERE TransDate >= '20261001' AND TransDate < '20261101' AND Amount > 200000 AND Channel LIKE N'К%' GROUP BY Channel;", "SELECT Channel, COUNT(*) AS Cnt, SUM(Amount) AS Total FROM Transactions WHERE TransDate BETWEEN '20261001' AND '20261010' AND Amount >= 20000 AND Channel LIKE N'К%' GROUP BY Channel;"],
      alsoOk: ["SELECT Channel, COUNT(*) AS Cnt, SUM(Amount) AS Total FROM Transactions WHERE TransDate >= '20261001' AND TransDate < DATEADD(month, 1, '20261001') AND Amount >= 20000 AND Channel = N'Касса' GROUP BY Channel;"]
    },
    {
      id: 'm25hw4', title: 'Уборка индексов', write: true,
      setup: 'CREATE UNIQUE INDEX UX_Accounts_Number ON Accounts (AccountNumber);\nCREATE INDEX IX_Accounts_Client ON Accounts (ClientID);\nCREATE INDEX IX_Accounts_Client_Copy ON Accounts (ClientID);\nCREATE INDEX IX_Accounts_Client_Currency ON Accounts (ClientID, Currency) INCLUDE (Balance);\nCREATE INDEX IX_Accounts_Currency_Client ON Accounts (Currency, ClientID);\nCREATE INDEX IX_Accounts_Currency ON Accounts (Currency);',
      text: '<p>На таблице <code>Accounts</code> шесть индексов кроме первичного ключа. Посмотрите их устройство запросом из урока 4 и удалите <b>лишние</b>:</p>' +
        '<ul><li>точные копии;</li><li>индексы, чей ключ — начало ключа другого индекса.</li></ul>' +
        '<p>Уникальный индекс следит за правилом «номер счёта не повторяется», его не трогайте.</p>' +
        '<p>Должно остаться три индекса, не считая первичного ключа.</p>',
      solution: 'DROP INDEX IX_Accounts_Client ON Accounts;\nDROP INDEX IX_Accounts_Client_Copy ON Accounts;\nDROP INDEX IX_Accounts_Currency ON Accounts;',
      probe: ["SELECT name FROM sys.indexes WHERE object_id = OBJECT_ID('Accounts');"],
      hint: '(ClientID, Currency) и (Currency, ClientID) — это разные индексы: первый ищет по клиенту, второй по валюте.',
      wrong: ['DROP INDEX IX_Accounts_Client_Copy ON Accounts; DROP INDEX IX_Accounts_Client ON Accounts; DROP INDEX IX_Accounts_Currency_Client ON Accounts;', 'DROP INDEX IX_Accounts_Client_Copy ON Accounts;', 'DROP INDEX IX_Accounts_Client ON Accounts; DROP INDEX IX_Accounts_Client_Copy ON Accounts; DROP INDEX IX_Accounts_Currency_Client ON Accounts;'],
      alsoOk: ['DROP INDEX IX_Accounts_Client ON Accounts, IX_Accounts_Client_Copy ON Accounts, IX_Accounts_Currency ON Accounts;']
    },
    {
      id: 'm25hw5', title: 'Опись индексов', write: true,
      setup: 'CREATE TABLE IndexList (\n    TableName sysname NOT NULL,\n    IndexName sysname NOT NULL,\n    KeyColumns nvarchar(400) NOT NULL\n);\nCREATE INDEX IX_Transactions_Account ON Transactions (AccountID, TransDate) INCLUDE (Amount);\nCREATE INDEX IX_Clients_City ON Clients (City, LastName);\nCREATE INDEX IX_Loans_Status ON Loans (Status);',
      text: "<p>Перед обновлением программы администратор составляет опись. Заполните таблицу <code>IndexList</code> (<code>TableName</code>, <code>IndexName</code>, <code>KeyColumns</code>): по строке на каждый <b>некластеризованный</b> индекс базы (<code>type_desc = 'NONCLUSTERED'</code>), который не является первичным ключом.</p>" +
        '<p>В <code>KeyColumns</code> — столбцы ключа через запятую с пробелом, <b>в том порядке, в каком они стоят в индексе</b>. Включённые столбцы (<code>is_included_column = 1</code>) не нужны.</p>',
      solution: "INSERT INTO IndexList (TableName, IndexName, KeyColumns)\nSELECT t.name, i.name,\n       STRING_AGG(c.name, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal)\nFROM sys.indexes i\nJOIN sys.tables t ON t.object_id = i.object_id\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.type_desc = 'NONCLUSTERED'\n  AND i.is_primary_key = 0\n  AND ic.is_included_column = 0\nGROUP BY t.name, i.name;",
      probe: ['SELECT * FROM IndexList;'],
      hint: 'Порядок в STRING_AGG задаёт WITHIN GROUP (ORDER BY ic.key_ordinal).',
      wrong: ["INSERT INTO IndexList SELECT t.name, i.name, STRING_AGG(c.name, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) FROM sys.indexes i JOIN sys.tables t ON t.object_id = i.object_id JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id WHERE i.type_desc = 'NONCLUSTERED' GROUP BY t.name, i.name;", "INSERT INTO IndexList SELECT t.name, i.name, STRING_AGG(c.name, ', ') WITHIN GROUP (ORDER BY c.name DESC) FROM sys.indexes i JOIN sys.tables t ON t.object_id = i.object_id JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id WHERE i.type_desc = 'NONCLUSTERED' AND ic.is_included_column = 0 GROUP BY t.name, i.name;"],
      alsoOk: ["INSERT INTO IndexList SELECT OBJECT_NAME(i.object_id), i.name, STRING_AGG(COL_NAME(ic.object_id, ic.column_id), ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id WHERE i.type = 2 AND i.is_primary_key = 0 AND ic.key_ordinal > 0 GROUP BY i.object_id, i.name;"]
    },
    {
      id: 'm25hw6', title: 'Разогнать выписку', write: true,
      text: '<p>Выписка за год открывается медленно. Доведите её до ума в одном скрипте.</p>' +
        '<ol><li>Создайте индекс <code>IX_Accounts_Statement</code> на <code>Accounts</code>: ищем по <code>ClientID</code>, показываем <code>AccountNumber</code>.</li>' +
        '<li>Создайте индекс <code>IX_Transactions_Statement</code> на <code>Transactions</code>: ключ — счёт и дата в правильном порядке, показываем <code>Amount</code>.</li>' +
        '<li>Выполните исправленный запрос: столбец <code>TransDate</code> в условии должен стоять без функций. Клиент — 2, год — 2026, порядок — по дате.</li></ol>',
      starter: 'SELECT a.AccountNumber, t.TransDate, t.Amount\nFROM Accounts a\nJOIN Transactions t ON t.AccountID = a.AccountID\nWHERE a.ClientID = 2\n  AND YEAR(t.TransDate) = 2026\nORDER BY t.TransDate;',
      solution: "CREATE INDEX IX_Accounts_Statement\nON Accounts (ClientID)\nINCLUDE (AccountNumber);\n\nCREATE INDEX IX_Transactions_Statement\nON Transactions (AccountID, TransDate)\nINCLUDE (Amount);\nGO\nSELECT a.AccountNumber, t.TransDate, t.Amount\nFROM Accounts a\nJOIN Transactions t ON t.AccountID = a.AccountID\nWHERE a.ClientID = 2\n  AND t.TransDate >= '20260101'\n  AND t.TransDate < '20270101'\nORDER BY t.TransDate;",
      probe: ["SELECT i.name AS IndexName, i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Accounts') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;", "SELECT i.name AS IndexName, i.type_desc, i.is_unique, i.has_filter,\n  STRING_AGG(CASE WHEN ic.is_included_column = 0 THEN c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END END, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyColumns,\n  STRING_AGG(CASE WHEN ic.is_included_column = 1 THEN c.name END, ', ') WITHIN GROUP (ORDER BY c.name) AS IncludedColumns\nFROM sys.indexes i\nJOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id\nJOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE i.object_id = OBJECT_ID('Transactions') AND i.is_primary_key = 0\nGROUP BY i.index_id, i.name, i.type_desc, i.is_unique, i.has_filter;"],
      check: {
        result: true,
        names: true,
        order: [[1, 'asc']],
        forbid: [['\\b(YEAR|DATEPART|FORMAT|CONVERT|CAST|DATEDIFF)\\s*\\(', 'TransDate в условии всё ещё внутри функции. Задайте год двумя границами.']]
      },
      hint: 'После создания индексов откройте план: должно остаться два Index Seek.',
      wrong: ["CREATE INDEX IX_Accounts_Statement ON Accounts (ClientID) INCLUDE (AccountNumber); CREATE INDEX IX_Transactions_Statement ON Transactions (TransDate, AccountID) INCLUDE (Amount); SELECT a.AccountNumber, t.TransDate, t.Amount FROM Accounts a JOIN Transactions t ON t.AccountID = a.AccountID WHERE a.ClientID = 2 AND t.TransDate >= '20260101' AND t.TransDate < '20270101' ORDER BY t.TransDate;", 'CREATE INDEX IX_Accounts_Statement ON Accounts (ClientID) INCLUDE (AccountNumber); CREATE INDEX IX_Transactions_Statement ON Transactions (AccountID, TransDate) INCLUDE (Amount); SELECT a.AccountNumber, t.TransDate, t.Amount FROM Accounts a JOIN Transactions t ON t.AccountID = a.AccountID WHERE a.ClientID = 2 AND YEAR(t.TransDate) = 2026 ORDER BY t.TransDate;', "CREATE INDEX IX_Accounts_Statement ON Accounts (ClientID); CREATE INDEX IX_Transactions_Statement ON Transactions (AccountID, TransDate); SELECT a.AccountNumber, t.TransDate, t.Amount FROM Accounts a JOIN Transactions t ON t.AccountID = a.AccountID WHERE a.ClientID = 2 AND t.TransDate >= '20260101' AND t.TransDate < '20270101' ORDER BY t.TransDate;"],
      alsoOk: ["CREATE INDEX IX_Transactions_Statement ON Transactions (AccountID, TransDate) INCLUDE (Amount); CREATE INDEX IX_Accounts_Statement ON Accounts (ClientID) INCLUDE (AccountNumber); SELECT a.AccountNumber, t.TransDate, t.Amount FROM Accounts a JOIN Transactions t ON t.AccountID = a.AccountID WHERE a.ClientID = 2 AND t.TransDate >= '20260101' AND t.TransDate < DATEADD(year, 1, '20260101') ORDER BY t.TransDate;"]
    }
  ]
});
