/* Модуль 26. JSON, XML и обмен данными */
(function () {
'use strict';
// Заявка с сайта: на ней построен первый урок
var REQUEST = `DECLARE @j nvarchar(max) = N'{
  "requestId": 501,
  "client": { "name": "Асанов Бакыт", "phone": "+996555112233", "vip": false },
  "amount": 150000,
  "documents": ["паспорт", "справка о доходах"],
  "comment": null
}';`;
// Реестр платежей для урока об XML
var REGISTRY = `DECLARE @x xml = N'<registry date="2026-10-26">
  <payment id="701">
    <client>Асанов Бакыт</client>
    <sum currency="KGS">4500.00</sum>
  </payment>
  <payment id="702">
    <client>Ким Алексей</client>
    <sum currency="USD">120.50</sum>
  </payment>
</registry>';`;

COURSE.addModule({
  id: 'm26', num: 26, part: 'dev',
  title: 'JSON, XML и обмен данными',
  short: 'Разобрать заявку с сайта, отдать данные мобильному приложению, прочитать реестр в XML и загрузить файл.',
  goal: '<p>Сайт присылает заявку одним куском текста, приложение просит «клиента вместе со счетами», а государственный сервис принимает только XML. В этом модуле вы научитесь превращать такой текст <b>в строки таблицы</b> и обратно — прямо запросом, без отдельной программы.</p>',
  read: [
    ['Документация Microsoft: JSON в SQL Server', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/json/json-data-sql-server'],
    ['Документация Microsoft: OPENJSON', 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/openjson-transact-sql'],
    ['Документация Microsoft: FOR JSON', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/json/format-query-results-as-json-with-for-json-sql-server'],
    ['Документация Microsoft: методы типа xml', 'https://learn.microsoft.com/ru-ru/sql/t-sql/xml/xml-data-type-methods'],
    ['Документация Microsoft: чтение файлов, OPENROWSET(BULK)', 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/openrowset-bulk-transact-sql']
  ],
  lessons: [
    /* ---------------------------------------------------------------- 1 */
    {
      id: 'm26l1', title: 'Прочитать JSON', minutes: 16,
      steps: [
        {
          t: 'text', title: 'Заявка пришла одним куском текста',
          html: `<p>Клиент заполнил форму на сайте. Сайт отправил в базу вот что:</p>
<pre class="sql">{
  "requestId": 501,
  "client": { "name": "Асанов Бакыт", "phone": "+996555112233", "vip": false },
  "amount": 150000,
  "documents": ["паспорт", "справка о доходах"],
  "comment": null
}</pre>
<p>Это <b>JSON</b> — запись данных текстом, на которой договариваются почти все сайты и приложения. Правил немного:</p>
<ul><li><code>{ … }</code> — <b>объект</b>: пары «имя: значение», как одна строка таблицы;</li>
<li><code>[ … ]</code> — <b>массив</b>: список, как несколько строк;</li>
<li>имена и тексты — в двойных кавычках, числа, <code>true</code>, <code>false</code> и <code>null</code> — без кавычек.</li></ul>
<p>Для SQL Server это обычный текст, его хранят в <code>nvarchar(max)</code>. В SQL Server 2025 появился и отдельный тип <code>json</code>. Чтобы достать значение, пишут <b>путь</b>: <code>$</code> — весь документ, точка — войти в объект, <code>[0]</code> — первый элемент массива. Счёт в массивах идёт <b>с нуля</b>.</p>`
        },
        {
          t: 'example', title: 'Достать значения по пути',
          sql: REQUEST + `

SELECT ISJSON(@j)                         AS IsValid,
       JSON_VALUE(@j, '$.client.name')    AS ClientName,
       JSON_VALUE(@j, '$.documents[0]')   AS FirstDoc,
       JSON_QUERY(@j, '$.documents')      AS AllDocs,
       CAST(JSON_VALUE(@j, '$.amount') AS decimal(15,2)) AS Amount;`,
          after: `<ul><li><code>ISJSON</code> отвечает 1, если текст — правильный JSON. Уберите любую кавычку и посмотрите, что изменится.</li>
<li><code>JSON_VALUE</code> достаёт <b>одно значение</b>, <code>JSON_QUERY</code> — <b>кусок</b>: объект или массив целиком.</li>
<li><code>JSON_VALUE</code> возвращает текст, <code>nvarchar(4000)</code>. Число и дату приводите сами через <code>CAST</code>.</li></ul>`
        },
        {
          t: 'text', title: 'Ошибка, которая молчит',
          html: `<p>Если по пути ничего нет, функция не ругается, а возвращает <code>NULL</code>. Это называют мягким режимом (<code>lax</code>), он действует по умолчанию. Из-за него теряют данные:</p>
<table><tr><th>Написали</th><th>Получили</th><th>Почему</th></tr>
<tr><td><code>'$.Client.name'</code></td><td><code>NULL</code></td><td>регистр букв важен: ключ называется <code>client</code></td></tr>
<tr><td><code>JSON_VALUE(@j, '$.client')</code></td><td><code>NULL</code></td><td>там объект, а не одно значение: нужен <code>JSON_QUERY</code></td></tr>
<tr><td><code>JSON_QUERY(@j, '$.amount')</code></td><td><code>NULL</code></td><td>там одно значение: нужен <code>JSON_VALUE</code></td></tr>
<tr><td><code>JSON_VALUE</code> для текста длиннее 4000 знаков</td><td><code>NULL</code></td><td>не помещается: длинное читают через <code>OPENJSON</code></td></tr></table>
<p>Если значение обязано быть, поставьте перед путём слово <b><code>strict</code></b>: вместо тихого <code>NULL</code> будет ошибка.</p>`
        },
        {
          t: 'example', title: 'lax молчит, strict останавливает', expectError: true,
          sql: REQUEST + `

SELECT JSON_VALUE(@j, '$.client.name')  AS Correct,
       JSON_VALUE(@j, '$.Client.name')  AS WrongCase,
       JSON_VALUE(@j, '$.client')       AS WrongFunction;

SELECT JSON_VALUE(@j, 'strict $.client.email') AS Email;`,
          after: `<p>В первой строке результата два <code>NULL</code> — и никаких предупреждений. Второй запрос остановился с ошибкой <b>13608</b>: ключа <code>email</code> нет. Уберите слово <code>strict</code> — ошибка превратится в <code>NULL</code>.</p>`
        },
        {
          t: 'quiz', id: 'm26l1q1',
          q: `<p>В переменной <code>{"order": {"items": ["чай", "сахар", "мука"]}}</code>. Как получить слово «сахар»?</p>`,
          options: [`<code>JSON_VALUE(@j, '$.order.items[2]')</code>`, `<code>JSON_VALUE(@j, '$.order.items[1]')</code>`, `<code>JSON_QUERY(@j, '$.order.items[1]')</code>`, `<code>JSON_VALUE(@j, '$.items[1]')</code>`],
          answer: 1,
          explain: 'Счёт с нуля: чай — [0], сахар — [1]. Это одно значение, поэтому JSON_VALUE. В последнем варианте пропущен order, и вернётся NULL.'
        },
        {
          t: 'example', title: 'OPENJSON: что внутри',
          html: '<p><code>OPENJSON</code> стоит во <code>FROM</code> и превращает документ в строки. Без дополнительных указаний это три столбца: ключ, значение и вид значения. Удобно, чтобы осмотреться в незнакомом документе.</p>',
          sql: REQUEST + `

SELECT [key], value, type
FROM OPENJSON(@j);

SELECT [key], value
FROM OPENJSON(@j, '$.documents');`,
          after: `<p><code>type</code> — это номер: 0 — <code>null</code>, 1 — текст, 2 — число, 3 — <code>true</code>/<code>false</code>, 4 — массив, 5 — объект. Во втором запросе вторым аргументом указан путь, поэтому раскрылся только массив документов: ключи — номера элементов.</p>`
        },
        {
          t: 'example', title: 'OPENJSON … WITH: сразу таблица', write: true,
          setup: 'CREATE TABLE dbo.WebRequests (RequestID int PRIMARY KEY, ClientName nvarchar(100) NOT NULL, Phone varchar(20) NULL, Amount decimal(15,2) NOT NULL);',
          html: '<p>Главный приём урока. В <code>WITH</code> перечисляем столбцы: имя, тип и путь. Пришёл массив из трёх заявок — кладём их в таблицу <code>dbo.WebRequests</code> одной командой.</p>',
          sql: `DECLARE @j nvarchar(max) = N'[
  {"id": 501, "client": {"name": "Асанов Бакыт", "phone": "+996555112233"}, "amount": 150000},
  {"id": 502, "client": {"name": "Ким Алексей",  "phone": "+996700445566"}, "amount": 80000.5},
  {"id": 503, "client": {"name": "Орозова Жылдыз"}, "amount": 25000}
]';

INSERT INTO dbo.WebRequests (RequestID, ClientName, Phone, Amount)
SELECT RequestID, ClientName, Phone, Amount
FROM OPENJSON(@j) WITH (
    RequestID  int           '$.id',
    ClientName nvarchar(100) '$.client.name',
    Phone      varchar(20)   '$.client.phone',
    Amount     decimal(15,2) '$.amount'
);

SELECT * FROM dbo.WebRequests;`,
          after: `<p>Один элемент массива — одна строка, типы приведены сразу, <code>CAST</code> не нужен. У третьего клиента телефона нет, и в столбце <code>NULL</code>.</p><p>Если имя столбца совпадает с ключом, путь можно не писать: <code>amount decimal(15,2)</code>.</p>`
        },
        {
          t: 'example', title: 'Список внутри списка',
          html: '<p>В каждом заказе лежит свой массив товаров. Берём его куском — <code>nvarchar(max) … AS JSON</code> — и раскрываем вторым <code>OPENJSON</code> через <code>CROSS APPLY</code>: «для каждой строки слева выполни функцию справа».</p>',
          sql: `DECLARE @j nvarchar(max) = N'[
  {"id": 1, "city": "Ош",     "items": [{"code": "A4", "qty": 10}, {"code": "PEN", "qty": 50}]},
  {"id": 2, "city": "Нарын",  "items": [{"code": "A4", "qty": 3}]},
  {"id": 3, "city": "Бишкек", "items": []}
]';

SELECT o.OrderID, o.City, i.Code, i.Qty
FROM OPENJSON(@j) WITH (
         OrderID int           '$.id',
         City    nvarchar(50)  '$.city',
         Items   nvarchar(max) '$.items' AS JSON
     ) AS o
CROSS APPLY OPENJSON(o.Items) WITH (
         Code varchar(10) '$.code',
         Qty  int         '$.qty'
     ) AS i;`,
          after: `<p>Заказа 3 в результате нет: товаров в нём ноль, а <code>CROSS APPLY</code> берёт только строки, для которых справа что-то нашлось. Замените его на <code>OUTER APPLY</code> — заказ появится с <code>NULL</code>, как в <code>LEFT JOIN</code>.</p><p>Забудете <code>AS JSON</code> — в столбце <code>Items</code> будет <code>NULL</code>, и не останется ни одной строки.</p>`
        },
        {
          t: 'text', title: 'Хранить JSON в таблице?',
          html: `<p>Можно, если вы его почти не читаете: принятые документы «как пришли», редкие настройки, ответы чужого сервиса. Если же по сумме каждый день строят отчёт, ей место в обычном столбце с типом и правилами.</p>
<pre class="sql">CREATE TABLE dbo.Inbox (
    InboxID int IDENTITY(1,1) PRIMARY KEY,
    Body    nvarchar(max) NOT NULL CONSTRAINT CK_Inbox_Json CHECK (ISJSON(Body) = 1),
    City    AS CAST(JSON_VALUE(Body, '$.city') AS nvarchar(50))   -- вычисляемый столбец
);
CREATE INDEX IX_Inbox_City ON dbo.Inbox (City);</pre>
<ul><li><code>CHECK (ISJSON(Body) = 1)</code> не пустит испорченный документ.</li>
<li>Искать по значению внутри JSON без индекса — читать все документы подряд. Вычисляемый столбец с индексом решает это: сервер находит город сразу.</li></ul>
<div class="note"><code>OPENJSON</code> работает, если у базы уровень совместимости 130 и выше (SQL Server 2016). На старой базе ошибка звучит как «недопустимое имя объекта OPENJSON». Остальные функции JSON от уровня не зависят.</div>`
        },
        {
          t: 'quiz', id: 'm26l1q2',
          q: `<p>Запрос <code>SELECT sum FROM OPENJSON(@j) WITH (sum decimal(15,2) '$.total')</code> вернул по строке на каждый заказ, но везде <code>NULL</code>. Что проверить первым?</p>`,
          options: ['Права на функцию OPENJSON', 'Как на самом деле называется ключ в документе, вплоть до регистра букв', 'Хватает ли длины nvarchar(max)', 'Уровень совместимости базы'],
          answer: 1,
          explain: 'Строки нашлись, значит, документ читается. Пустой столбец — это путь, по которому ничего нет: другое имя, другой регистр или значение лежит глубже. Посмотрите ключи через OPENJSON без WITH.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm26l1t1', title: 'Карточка из ответа сервиса',
          text: '<p>Сервис проверки прислал ответ, он уже лежит в переменной <code>@j</code>. Выведите одной строкой: <code>Person</code> — ФИО, <code>Score int</code> — балл, <code>FirstReason</code> — первая причина из списка <code>reasons</code>.</p>',
          starter: `DECLARE @j nvarchar(max) = N'{"person": {"fullName": "Токтоев Марат", "inn": "20101199900123"}, "result": {"score": 640, "reasons": ["мало истории", "есть просрочка"]}}';

SELECT `,
          solution: `DECLARE @j nvarchar(max) = N'{"person": {"fullName": "Токтоев Марат", "inn": "20101199900123"}, "result": {"score": 640, "reasons": ["мало истории", "есть просрочка"]}}';

SELECT JSON_VALUE(@j, '$.person.fullName')            AS Person,
       CAST(JSON_VALUE(@j, '$.result.score') AS int)  AS Score,
       JSON_VALUE(@j, '$.result.reasons[0]')          AS FirstReason;`,
          check: { names: true },
          hint: 'Три JSON_VALUE с путями. Балл и причины лежат внутри result, счёт в массиве с нуля.',
          wrong: [`DECLARE @j nvarchar(max) = N'{"person": {"fullName": "Токтоев Марат", "inn": "20101199900123"}, "result": {"score": 640, "reasons": ["мало истории", "есть просрочка"]}}'; SELECT JSON_VALUE(@j, '$.person.fullname') AS Person, CAST(JSON_VALUE(@j, '$.result.score') AS int) AS Score, JSON_VALUE(@j, '$.result.reasons[1]') AS FirstReason;`],
          alsoOk: [`DECLARE @j nvarchar(max) = N'{"person": {"fullName": "Токтоев Марат", "inn": "20101199900123"}, "result": {"score": 640, "reasons": ["мало истории", "есть просрочка"]}}'; SELECT * FROM OPENJSON(@j) WITH (Person nvarchar(100) '$.person.fullName', Score int '$.result.score', FirstReason nvarchar(100) '$.result.reasons[0]');`]
        },
        {
          t: 'task', id: 'm26l1t2', title: 'Список номеров из программы',
          text: '<p>Программа передала выбранных клиентов массивом <code>[15, 87, 199, 9999]</code>. Выведите <code>ClientID</code>, <code>LastName</code> и <code>City</code> тех, кто есть в базе. Список раскройте через <code>OPENJSON</code>.</p>',
          starter: `DECLARE @ids nvarchar(max) = N'[15, 87, 199, 9999]';

`,
          solution: `DECLARE @ids nvarchar(max) = N'[15, 87, 199, 9999]';

SELECT ClientID, LastName, City
FROM Clients
WHERE ClientID IN (SELECT value FROM OPENJSON(@ids));`,
          check: { names: true, require: [['OPENJSON', 'Раскройте список через OPENJSON.']] },
          hint: 'OPENJSON массива чисел даёт столбец value — его можно поставить в подзапрос IN.',
          wrong: [`DECLARE @ids nvarchar(max) = N'[15, 87, 199, 9999]'; SELECT ClientID, LastName, City FROM Clients WHERE ClientID IN (SELECT [key] FROM OPENJSON(@ids));`],
          alsoOk: [`DECLARE @ids nvarchar(max) = N'[15, 87, 199, 9999]'; SELECT c.ClientID, c.LastName, c.City FROM OPENJSON(@ids) WITH (ID int '$') j JOIN Clients c ON c.ClientID = j.ID;`]
        },
        {
          t: 'task', id: 'm26l1t3', title: 'Банкоматы из приложения партнёра',
          text: '<p>Партнёр прислал список банкоматов в <code>@j</code>. Превратите его в таблицу: <code>AtmID int</code>, <code>City nvarchar(50)</code>, <code>Street nvarchar(100)</code>, <code>OpenedOn date</code>.</p>',
          starter: `DECLARE @j nvarchar(max) = N'{"count": 3, "atms": [
  {"id": 11, "address": {"city": "Бишкек", "street": "пр. Манаса, 40"}, "opened": "2024-05-20"},
  {"id": 12, "address": {"city": "Ош", "street": "ул. Ленина, 7"}, "opened": "2025-11-01"},
  {"id": 13, "address": {"city": "Каракол"}, "opened": "2026-02-14"}
]}';

`,
          solution: `DECLARE @j nvarchar(max) = N'{"count": 3, "atms": [
  {"id": 11, "address": {"city": "Бишкек", "street": "пр. Манаса, 40"}, "opened": "2024-05-20"},
  {"id": 12, "address": {"city": "Ош", "street": "ул. Ленина, 7"}, "opened": "2025-11-01"},
  {"id": 13, "address": {"city": "Каракол"}, "opened": "2026-02-14"}
]}';

SELECT AtmID, City, Street, OpenedOn
FROM OPENJSON(@j, '$.atms') WITH (
    AtmID    int           '$.id',
    City     nvarchar(50)  '$.address.city',
    Street   nvarchar(100) '$.address.street',
    OpenedOn date          '$.opened'
);`,
          check: { names: true },
          hint: 'Массив лежит внутри: OPENJSON(@j, \'$.atms\'). Адрес — вложенный объект, путь через точку.',
          wrong: [`DECLARE @j nvarchar(max) = N'{"count": 3, "atms": [{"id": 11, "address": {"city": "Бишкек", "street": "пр. Манаса, 40"}, "opened": "2024-05-20"}, {"id": 12, "address": {"city": "Ош", "street": "ул. Ленина, 7"}, "opened": "2025-11-01"}, {"id": 13, "address": {"city": "Каракол"}, "opened": "2026-02-14"}]}'; SELECT AtmID, City, Street, OpenedOn FROM OPENJSON(@j) WITH (AtmID int '$.id', City nvarchar(50) '$.address.city', Street nvarchar(100) '$.address.street', OpenedOn date '$.opened');`],
          alsoOk: [`DECLARE @j nvarchar(max) = N'{"count": 3, "atms": [{"id": 11, "address": {"city": "Бишкек", "street": "пр. Манаса, 40"}, "opened": "2024-05-20"}, {"id": 12, "address": {"city": "Ош", "street": "ул. Ленина, 7"}, "opened": "2025-11-01"}, {"id": 13, "address": {"city": "Каракол"}, "opened": "2026-02-14"}]}'; SELECT CAST(JSON_VALUE(value, '$.id') AS int) AS AtmID, JSON_VALUE(value, '$.address.city') AS City, JSON_VALUE(value, '$.address.street') AS Street, CAST(JSON_VALUE(value, '$.opened') AS date) AS OpenedOn FROM OPENJSON(@j, '$.atms');`]
        },
        {
          t: 'task', id: 'm26l1t4', title: 'Разложить принятый документ', write: true,
          text: '<p>В таблице <code>dbo.Inbox</code> лежит документ <code>InboxID = 1</code>: массив звонков, у каждого <code>id</code>, <code>clientId</code>, <code>date</code> и <code>topic</code>. Перенесите звонки в готовую таблицу <code>dbo.Calls</code> (<code>CallID</code>, <code>ClientID</code>, <code>CalledOn</code>, <code>Topic</code>).</p>',
          setup: `CREATE TABLE dbo.Inbox (InboxID int PRIMARY KEY, Body nvarchar(max) NOT NULL);
CREATE TABLE dbo.Calls (CallID int PRIMARY KEY, ClientID int NOT NULL, CalledOn date NOT NULL, Topic nvarchar(100) NULL);
INSERT INTO dbo.Inbox VALUES (1, N'[{"id": 1, "clientId": 15, "date": "2026-10-26", "topic": "Блокировка карты"}, {"id": 2, "clientId": 87, "date": "2026-10-26"}, {"id": 3, "clientId": 15, "date": "2026-10-27", "topic": "Остаток"}]'), (2, N'[{"id": 9, "clientId": 199, "date": "2026-10-28", "topic": "Другой документ"}]');`,
          solution: `INSERT INTO dbo.Calls (CallID, ClientID, CalledOn, Topic)
SELECT j.CallID, j.ClientID, j.CalledOn, j.Topic
FROM dbo.Inbox i
CROSS APPLY OPENJSON(i.Body) WITH (
    CallID   int           '$.id',
    ClientID int           '$.clientId',
    CalledOn date          '$.date',
    Topic    nvarchar(100) '$.topic'
) AS j
WHERE i.InboxID = 1;`,
          hint: 'FROM dbo.Inbox i CROSS APPLY OPENJSON(i.Body) WITH (…). И не забудьте отобрать документ 1.',
          probe: [{ sql: 'SELECT CallID, ClientID, CalledOn, Topic FROM dbo.Calls;', msg: 'Три звонка из документа 1' }],
          wrong: [`INSERT INTO dbo.Calls SELECT j.CallID, j.ClientID, j.CalledOn, j.Topic FROM dbo.Inbox i CROSS APPLY OPENJSON(i.Body) WITH (CallID int '$.id', ClientID int '$.clientId', CalledOn date '$.date', Topic nvarchar(100) '$.topic') j;`],
          alsoOk: [`DECLARE @b nvarchar(max) = (SELECT Body FROM dbo.Inbox WHERE InboxID = 1); INSERT INTO dbo.Calls (CallID, ClientID, CalledOn, Topic) SELECT id, clientId, [date], topic FROM OPENJSON(@b) WITH (id int, clientId int, [date] date, topic nvarchar(100));`]
        },
        {
          t: 'quiz', id: 'm26l1t5',
          q: '<p>Из документа нужны ФИО, сумма и город, по ним каждый день строят отчёты. Как лучше хранить?</p>',
          options: ['Только JSON в одном столбце: так гибче', 'Разложить нужное по обычным столбцам, а сам документ, если нужен, сохранить рядом', 'Хранить JSON в <code>varchar(100)</code>, чтобы было быстрее', 'По одному JSON-документу на каждое поле'],
          answer: 1,
          explain: 'У обычных столбцов есть типы, правила и индексы. Документ «как пришёл» хранят для разбора споров, но отчёты по нему не строят.'
        }
      ]
    },
    /* ---------------------------------------------------------------- 2 */
    {
      id: 'm26l2', title: 'Отдать и изменить JSON', minutes: 16,
      steps: [
        {
          t: 'text', title: 'Приложение просит клиента вместе со счетами',
          html: `<p>Разработчик мобильного приложения пишет: «Мне не нужны две таблицы. Пришлите один JSON: клиент, а внутри список его счетов». Для этого в конец запроса дописывают <code>FOR JSON PATH</code>:</p>
<pre class="sql">SELECT ProductName AS name,
       MinRate     AS [rate.min],
       MaxRate     AS [rate.max]
FROM LoanProducts
FOR JSON PATH;</pre>
<p>Устройство документа задают <b>имена столбцов</b>:</p>
<ul><li>псевдоним становится ключом: <code>name</code>;</li>
<li>точка в псевдониме создаёт вложенный объект: <code>rate.min</code> и <code>rate.max</code> попадут внутрь <code>rate</code>;</li>
<li>подзапрос с собственным <code>FOR JSON PATH</code> даёт вложенный список.</li></ul>
<p>Результат — одна строка с одним столбцом, внутри текст.</p>`
        },
        {
          t: 'example', title: 'Точка создаёт вложенность',
          sql: `SELECT ProductName AS name,
       MinRate     AS [rate.min],
       MaxRate     AS [rate.max]
FROM LoanProducts
WHERE ProductID <= 2
ORDER BY ProductID
FOR JSON PATH;`,
          after: `<p>Получилось <code>[{"name":"Потребительский","rate":{"min":18.00,"max":26.00}}, …]</code>. Числа остались числами, без кавычек. Столбцы одного объекта (<code>rate.min</code>, <code>rate.max</code>) должны идти рядом: если вставить между ними другой столбец, будет ошибка 13601.</p>`
        },
        {
          t: 'example', title: 'Клиент, а внутри — его счета',
          sql: `SELECT c.ClientID AS id,
       c.LastName + N' ' + c.FirstName AS name,
       (
           SELECT a.AccountNumber AS number,
                  a.Currency      AS currency,
                  a.Balance       AS balance
           FROM Accounts a
           WHERE a.ClientID = c.ClientID
           ORDER BY a.AccountID
           FOR JSON PATH
       ) AS accounts
FROM Clients c
WHERE c.ClientID IN (1, 2)
ORDER BY c.ClientID
FOR JSON PATH;`,
          after: `<p>Соединения нет: подзапрос выполняется для каждого клиента и видит его <code>ClientID</code>. Добавьте в список клиента <b>45</b>, у которого нет счетов: ключа <code>accounts</code> у него не будет вовсе. Приложение обычно ждёт пустой список, и тогда подзапрос оборачивают: <code>JSON_QUERY(ISNULL((SELECT … FOR JSON PATH), '[]')) AS accounts</code>.</p>`
        },
        {
          t: 'example', title: 'Три дополнения: ROOT, NULL и скобки',
          sql: `SELECT ClientID AS id, Email AS email
FROM Clients WHERE ClientID <= 2 ORDER BY ClientID
FOR JSON PATH;

SELECT ClientID AS id, Email AS email
FROM Clients WHERE ClientID <= 2 ORDER BY ClientID
FOR JSON PATH, ROOT('clients'), INCLUDE_NULL_VALUES;

SELECT ClientID AS id, City AS city
FROM Clients WHERE ClientID = 2
FOR JSON PATH, WITHOUT_ARRAY_WRAPPER;`,
          after: `<ul><li>В первом ответе почты нет: пустые значения <b>пропускаются</b> вместе с ключом.</li>
<li><code>INCLUDE_NULL_VALUES</code> оставляет ключ и пишет <code>null</code>. <code>ROOT('clients')</code> заворачивает всё в объект с этим именем.</li>
<li><code>WITHOUT_ARRAY_WRAPPER</code> убирает квадратные скобки — для случая, когда строка одна. Вместе с <code>ROOT</code> его писать нельзя.</li></ul>`
        },
        {
          t: 'quiz', id: 'm26l2q1',
          q: '<p>Приложение падает на некоторых клиентах: «нет ключа phone». В запросе <code>SELECT ClientID AS id, Phone AS phone … FOR JSON PATH</code>. Что исправить?</p>',
          options: ['Добавить <code>ORDER BY</code>', 'Добавить <code>INCLUDE_NULL_VALUES</code>: сейчас ключ пропадает, когда телефона нет', 'Заменить <code>PATH</code> на <code>AUTO</code>', 'Убрать псевдоним <code>phone</code>'],
          answer: 1,
          explain: 'FOR JSON по умолчанию выбрасывает пустые значения вместе с ключом. С INCLUDE_NULL_VALUES ключ будет всегда, со значением null.'
        },
        {
          t: 'text', title: 'Мелочи, о которых узнают поздно',
          html: `<ul><li>Есть и <code>FOR JSON AUTO</code>: вложенность сервер строит сам, по таблицам из <code>FROM</code>. Быстро набросать можно, но добавили соединение — изменился документ. Для договорённостей с другой программой берут <code>PATH</code>.</li>
<li>Если строк нет, <code>FOR JSON</code> не вернёт <b>ничего</b>, даже <code>[]</code>.</li>
<li>Длинный ответ сервер отдаёт кусками, в нескольких строках. Чтобы получить его целиком, положите в переменную: <code>DECLARE @r nvarchar(max) = (SELECT … FOR JSON PATH);</code></li>
<li>Готовый JSON внутри другого JSON сервер считает обычным текстом и экранирует: <code>"{\\"a\\":1}"</code>. Чтобы вставить его как есть, заверните в <code>JSON_QUERY(…)</code>. Подзапросы с <code>FOR JSON PATH</code> это не касается, кроме варианта <code>WITHOUT_ARRAY_WRAPPER</code>.</li></ul>`
        },
        {
          t: 'text', title: 'Изменить документ: JSON_MODIFY',
          html: `<p>Править JSON через <code>REPLACE</code> опасно: заменится и то, чего вы не ждали. Для этого есть <code>JSON_MODIFY(документ, путь, новое значение)</code>. Она возвращает исправленный текст, а сохраняет его обычный <code>UPDATE</code>.</p>
<table><tr><th>Что нужно</th><th>Как написать</th></tr>
<tr><td>заменить или добавить ключ</td><td><code>JSON_MODIFY(@j, '$.status', N'одобрена')</code></td></tr>
<tr><td>удалить ключ</td><td><code>JSON_MODIFY(@j, '$.comment', NULL)</code></td></tr>
<tr><td>дописать в конец массива</td><td><code>JSON_MODIFY(@j, 'append $.documents', N'договор')</code></td></tr>
<tr><td>вставить объект или массив</td><td><code>JSON_MODIFY(@j, '$.tags', JSON_QUERY(N'["vip"]'))</code></td></tr>
<tr><td>несколько правок</td><td>вложить вызовы друг в друга</td></tr></table>
<p>Число передавайте числом: <code>'$.amount', 200</code>. Если передать <code>'200'</code>, в документе окажется текст в кавычках.</p>`
        },
        {
          t: 'example', title: 'Заявка меняется', write: true,
          setup: `CREATE TABLE dbo.WebRequests (RequestID int PRIMARY KEY, Body nvarchar(max) NOT NULL CHECK (ISJSON(Body) = 1));
INSERT INTO dbo.WebRequests VALUES
(501, N'{"client":"Асанов Бакыт","amount":150000,"documents":["паспорт"],"comment":"позвонить"}'),
(502, N'{"client":"Ким Алексей","amount":80000,"documents":[]}');`,
          sql: `UPDATE dbo.WebRequests
SET Body = JSON_MODIFY(
             JSON_MODIFY(
               JSON_MODIFY(Body, '$.status', N'одобрена'),
               'append $.documents', N'договор'),
             '$.comment', NULL)
WHERE JSON_VALUE(Body, '$.client') = N'Асанов Бакыт';

SELECT RequestID, Body FROM dbo.WebRequests;

-- текст, похожий на массив, и настоящий массив
SELECT JSON_MODIFY(N'{"id":1}', '$.tags', N'["vip"]')             AS AsText,
       JSON_MODIFY(N'{"id":1}', '$.tags', JSON_QUERY(N'["vip"]')) AS AsArray;`,
          after: `<p>Читайте вложенные вызовы изнутри: сначала статус, потом документ в список, потом комментарий удалён. Во второй таблице сравните столбцы: без <code>JSON_QUERY</code> вместо массива получился текст в кавычках, и приложение его не разберёт.</p>`
        },
        {
          t: 'example', title: 'SQL Server 2022: собрать документ из частей',
          sql: `SELECT AccountID,
       JSON_OBJECT('number': AccountNumber, 'balance': Balance, 'closed': CloseDate) AS Doc,
       JSON_ARRAY(Currency, AccountType) AS Tags
FROM Accounts
WHERE AccountID <= 1002;`,
          after: `<p><code>FOR JSON</code> делает один документ на весь результат. А <code>JSON_OBJECT</code> и <code>JSON_ARRAY</code> — по документу <b>на каждую строку</b>. Ключ отделяют двоеточием. Обратите внимание на пустую дату: <code>JSON_OBJECT</code> по умолчанию пишет <code>null</code>, а не пропускает ключ.</p><p>Функции есть в SQL Server 2022 и новее.</p>`
        },
        {
          t: 'quiz', id: 'm26l2q2',
          q: `<p>Что вернёт <code>JSON_MODIFY(N'{"sum": 100, "note": "ok"}', '$.note', NULL)</code>?</p>`,
          options: [`<code>{"sum": 100, "note": null}</code>`, `<code>{"sum": 100}</code>`, `<code>NULL</code>`, `<code>{"sum": 100, "note": ""}</code>`],
          answer: 1,
          explain: 'В обычном режиме NULL означает «удалить ключ». Чтобы оставить ключ со значением null, пишут путь со словом strict: \'strict $.note\'.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm26l2t1', title: 'Филиалы для карты на сайте',
          text: `<p>Сайту нужен список филиалов в JSON. Для каждого филиала по порядку: <code>id</code> — <code>BranchID</code>, <code>name</code> — <code>BranchName</code>, внутри объекта <code>address</code> — <code>city</code> и <code>street</code> (столбцы <code>City</code> и <code>Address</code>). Сортировка по <code>BranchID</code>.</p>`,
          solution: `SELECT BranchID   AS id,
       BranchName AS name,
       City       AS [address.city],
       Address    AS [address.street]
FROM Branches
ORDER BY BranchID
FOR JSON PATH;`,
          check: { require: [['FOR\\s+JSON', 'Допишите в конец запроса FOR JSON PATH.']] },
          hint: 'Вложенный объект делает точка в псевдониме: AS [address.city].',
          wrong: ['SELECT BranchID AS id, BranchName AS name, City AS city, Address AS street FROM Branches ORDER BY BranchID FOR JSON PATH;', 'SELECT BranchID AS id, BranchName AS name, City AS [address.city], Address AS [address.street] FROM Branches ORDER BY BranchID;'],
          alsoOk: [`SELECT BranchID AS 'id', BranchName AS 'name', City AS 'address.city', Address AS 'address.street' FROM Branches ORDER BY BranchID FOR JSON PATH;`]
        },
        {
          t: 'task', id: 'm26l2t2', title: 'Продукт и его крупные кредиты',
          text: `<p>Для продуктов 2 и 5 (<code>LoanProducts</code>) соберите один JSON: <code>product</code> — название, <code>loans</code> — список кредитов этого продукта на сумму <b>от 3 000 000</b>, в каждом <code>id</code> (<code>LoanID</code>) и <code>amount</code> (<code>Amount</code>). Продукты — по <code>ProductID</code>, кредиты — по <code>LoanID</code>.</p>`,
          solution: `SELECT p.ProductName AS product,
       (
           SELECT l.LoanID AS id, l.Amount AS amount
           FROM Loans l
           WHERE l.ProductID = p.ProductID AND l.Amount >= 3000000
           ORDER BY l.LoanID
           FOR JSON PATH
       ) AS loans
FROM LoanProducts p
WHERE p.ProductID IN (2, 5)
ORDER BY p.ProductID
FOR JSON PATH;`,
          check: { require: [['FOR\\s+JSON', 'Допишите FOR JSON PATH: и внутри подзапроса, и в конце.']] },
          hint: 'Подзапрос в SELECT со своим FOR JSON PATH, связь по ProductID.',
          wrong: ['SELECT p.ProductName AS product, l.LoanID AS id, l.Amount AS amount FROM LoanProducts p JOIN Loans l ON l.ProductID = p.ProductID WHERE p.ProductID IN (2, 5) AND l.Amount >= 3000000 ORDER BY p.ProductID, l.LoanID FOR JSON PATH;'],
          alsoOk: ['SELECT p.ProductName AS product, JSON_QUERY((SELECT LoanID AS id, Amount AS amount FROM Loans WHERE ProductID = p.ProductID AND Amount >= 3000000 ORDER BY LoanID FOR JSON PATH)) AS loans FROM LoanProducts p WHERE p.ProductID = 2 OR p.ProductID = 5 ORDER BY p.ProductID FOR JSON PATH;']
        },
        {
          t: 'task', id: 'm26l2t3', title: 'Правка настроек', write: true,
          text: `<p>В таблице <code>dbo.AppSettings</code> (<code>UserID</code>, <code>Settings</code> — JSON) измените настройки пользователя <b>2</b>:</p><ul><li><code>theme</code> → <code>dark</code>;</li><li>в список <code>channels</code> добавить в конец <code>push</code>;</li><li>ключ <code>oldPin</code> удалить.</li></ul>`,
          setup: `CREATE TABLE dbo.AppSettings (UserID int PRIMARY KEY, Settings nvarchar(max) NOT NULL CHECK (ISJSON(Settings) = 1));
INSERT INTO dbo.AppSettings VALUES (1, N'{"theme":"light","channels":["sms"],"oldPin":"1111"}'), (2, N'{"theme":"light","channels":["sms","email"],"oldPin":"2222","limit":5000}');`,
          solution: `UPDATE dbo.AppSettings
SET Settings = JSON_MODIFY(
                 JSON_MODIFY(
                   JSON_MODIFY(Settings, '$.theme', 'dark'),
                   'append $.channels', 'push'),
                 '$.oldPin', NULL)
WHERE UserID = 2;`,
          hint: 'Три вложенных JSON_MODIFY. Дописать в массив — слово append перед путём, удалить ключ — значение NULL.',
          probe: [
            { sql: `SELECT UserID, JSON_VALUE(Settings, '$.theme') AS Theme, JSON_QUERY(Settings, '$.channels') AS Channels, JSON_VALUE(Settings, '$.limit') AS Limit FROM dbo.AppSettings;`, msg: 'Тема и каналы пользователя 2 должны измениться, остальное — остаться' },
            { sql: `SELECT UserID, [key] FROM dbo.AppSettings CROSS APPLY OPENJSON(Settings);`, msg: 'Ключа oldPin у пользователя 2 быть не должно, у пользователя 1 — остаётся' }
          ],
          wrong: [`UPDATE dbo.AppSettings SET Settings = JSON_MODIFY(JSON_MODIFY(JSON_MODIFY(Settings, '$.theme', 'dark'), 'append $.channels', 'push'), '$.oldPin', NULL);`, `UPDATE dbo.AppSettings SET Settings = JSON_MODIFY(JSON_MODIFY(JSON_MODIFY(Settings, '$.theme', 'dark'), '$.channels', 'push'), '$.oldPin', NULL) WHERE UserID = 2;`, `UPDATE dbo.AppSettings SET Settings = JSON_MODIFY(JSON_MODIFY(JSON_MODIFY(Settings, '$.theme', 'dark'), 'append $.channels', 'push'), '$.oldPin', '') WHERE UserID = 2;`],
          alsoOk: [`UPDATE dbo.AppSettings SET Settings = JSON_MODIFY(Settings, '$.theme', N'dark') WHERE UserID = 2; UPDATE dbo.AppSettings SET Settings = JSON_MODIFY(Settings, '$.channels', JSON_QUERY('["sms","email","push"]')) WHERE UserID = 2; UPDATE dbo.AppSettings SET Settings = JSON_MODIFY(Settings, '$.oldPin', NULL) WHERE UserID = 2;`]
        },
        {
          t: 'task', id: 'm26l2t4', title: 'Ответ на запрос об одном клиенте',
          text: `<p>Приложение спрашивает клиента <b>1</b> и ждёт <b>один объект без квадратных скобок</b>. Ключи по порядку: <code>id</code>, <code>lastName</code>, <code>email</code>, <code>phone</code> (столбцы <code>ClientID</code>, <code>LastName</code>, <code>Email</code>, <code>Phone</code>). Ключ <code>email</code> должен быть, даже если почты нет.</p>`,
          solution: `SELECT ClientID AS id,
       LastName AS lastName,
       Email    AS email,
       Phone    AS phone
FROM Clients
WHERE ClientID = 1
FOR JSON PATH, INCLUDE_NULL_VALUES, WITHOUT_ARRAY_WRAPPER;`,
          hint: 'После FOR JSON PATH через запятую — два дополнения.',
          wrong: ['SELECT ClientID AS id, LastName AS lastName, Email AS email, Phone AS phone FROM Clients WHERE ClientID = 1 FOR JSON PATH, WITHOUT_ARRAY_WRAPPER;', 'SELECT ClientID AS id, LastName AS lastName, Email AS email, Phone AS phone FROM Clients WHERE ClientID = 1 FOR JSON PATH, INCLUDE_NULL_VALUES;'],
          alsoOk: [`SELECT JSON_OBJECT('id': ClientID, 'lastName': LastName, 'email': Email, 'phone': Phone) FROM Clients WHERE ClientID = 1;`]
        },
        {
          t: 'quiz', id: 'm26l2t5',
          q: `<p>После <code>JSON_MODIFY(Body, '$.address', N'{"city":"Ош"}')</code> приложение видит в <code>address</code> не объект, а текст с обратными косыми чертами. Как исправить?</p>`,
          options: ['Убрать букву N перед текстом', 'Передать <code>JSON_QUERY(N\'{"city":"Ош"}\')</code>', 'Добавить <code>append</code>', 'Заменить двойные кавычки на одинарные'],
          answer: 1,
          explain: 'JSON_MODIFY считает переданный текст обычной строкой. JSON_QUERY говорит серверу: это уже готовый JSON, вставить как есть.'
        }
      ]
    },
    /* ---------------------------------------------------------------- 3 */
    {
      id: 'm26l3', title: 'XML, списки через запятую и файлы', minutes: 17,
      steps: [
        {
          t: 'text', title: 'Старший брат JSON',
          html: `<p>Реестр из 1С, ответ налоговой, выписка по международному стандарту — всё это обычно <b>XML</b>. Вместо скобок в нём именованные теги:</p>
<pre class="sql">&lt;registry date="2026-10-26"&gt;
  &lt;payment id="701"&gt;
    &lt;client&gt;Асанов Бакыт&lt;/client&gt;
    &lt;sum currency="KGS"&gt;4500.00&lt;/sum&gt;
  &lt;/payment&gt;
&lt;/registry&gt;</pre>
<ul><li><b>Элемент</b> — <code>&lt;client&gt;…&lt;/client&gt;</code>. Внутри текст или другие элементы.</li>
<li><b>Атрибут</b> — <code>id="701"</code> внутри открывающего тега.</li></ul>
<p>Для XML в SQL Server давно есть свой тип — <code>xml</code>. Он не примет документ с незакрытым тегом. А читают его методами, через точку после переменной или столбца:</p>
<table><tr><th>Метод</th><th>Что возвращает</th></tr>
<tr><td><code>.value('путь', 'тип')</code></td><td>одно значение нужного типа</td></tr>
<tr><td><code>.query('путь')</code></td><td>кусок XML</td></tr>
<tr><td><code>.exist('путь')</code></td><td>1 — есть, 0 — нет</td></tr>
<tr><td><code>.nodes('путь')</code></td><td>строки: по одной на каждый найденный элемент</td></tr></table>
<p>В пути элементы разделяет косая черта, атрибут начинается с <code>@</code>: <code>/registry/payment/@id</code>. Счёт — <b>с единицы</b>, в отличие от JSON.</p>`
        },
        {
          t: 'example', title: 'Одно значение: .value()',
          sql: REGISTRY + `

SELECT @x.value('(/registry/@date)[1]', 'date')                  AS RegistryDate,
       @x.value('(/registry/payment/client)[2]', 'nvarchar(100)') AS SecondClient,
       @x.value('count(/registry/payment)', 'int')               AS Payments,
       @x.exist('/registry/payment[@id="702"]')                  AS Has702;`,
          after: `<p>Скобки и <code>[1]</code> обязательны: <code>.value()</code> должен точно знать, что значение одно. Уберите <code>[1]</code> — ошибка 2389, даже если дата в документе единственная. Условие в квадратных скобках, <code>[@id="702"]</code>, отбирает элементы, как <code>WHERE</code>.</p><p>Имена методов пишут маленькими буквами.</p>`
        },
        {
          t: 'example', title: 'Много строк: .nodes()',
          html: '<p><code>.nodes()</code> — это <code>OPENJSON</code> для XML: каждый найденный элемент становится строкой. Дальше внутри него пути короткие, от самого элемента.</p>',
          sql: REGISTRY + `

SELECT p.n.value('@id', 'int')                        AS PaymentID,
       p.n.value('(client)[1]', 'nvarchar(100)')      AS ClientName,
       p.n.value('(sum)[1]', 'decimal(15,2)')         AS Amount,
       p.n.value('(sum/@currency)[1]', 'char(3)')     AS Currency
FROM @x.nodes('/registry/payment') AS p(n);`,
          after: `<p><code>p(n)</code> — имя таблицы и её единственного столбца, их придумываете вы. Сам столбец <code>n</code> вывести нельзя, у него можно только вызывать методы. Если документы лежат в столбце таблицы, пишут <code>FROM Docs CROSS APPLY Docs.Body.nodes('…') AS p(n)</code>.</p>`
        },
        {
          t: 'example', title: 'Собрать XML: FOR XML PATH',
          sql: `SELECT TOP (2)
       l.LoanID    AS '@id',
       c.LastName  AS 'client/lastName',
       c.City      AS 'client/city',
       l.Amount    AS 'amount'
FROM Loans l
JOIN Clients c ON c.ClientID = l.ClientID
ORDER BY l.LoanID
FOR XML PATH('loan'), ROOT('loans');`,
          after: `<p>Правила похожи на <code>FOR JSON PATH</code>, только вместо точки — косая черта, а <code>@</code> делает атрибут. В <code>PATH('loan')</code> — имя элемента для каждой строки, без него будет <code>&lt;row&gt;</code>. Атрибуты должны стоять в <code>SELECT</code> раньше элементов.</p>`
        },
        {
          t: 'text', title: 'Две ловушки XML',
          html: `<p><b>Пространство имён.</b> В документах из банков и ведомств у корня часто есть длинный адрес: <code>&lt;Document xmlns="urn:iso:std:iso:20022:…"&gt;</code>. С ним имя элемента становится другим, и обычный путь молча вернёт <code>NULL</code>. Адрес нужно назвать перед запросом:</p>
<pre class="sql">WITH XMLNAMESPACES (DEFAULT 'urn:bank:pay')
SELECT @x.value('(/docs/sum)[1]', 'decimal(15,2)');</pre>
<p><b>Изменение на месте.</b> Метод <code>.modify()</code> правит часть документа, но работает только в <code>UPDATE … SET</code> или в <code>SET @x.modify(…)</code>. В учебном движке он не выполняется, поэтому просто запомните, как выглядит:</p>
<pre class="sql">UPDATE Docs
SET Body.modify('replace value of (/registry/payment[@id="701"]/sum/text())[1] with "4600.00"')
WHERE DocID = 1;</pre>
<div class="tip"><b>JSON или XML?</b>Если выбираете вы — JSON: он короче, его понимают все приложения. XML берут, когда этого требует другая сторона.</div>`
        },
        {
          t: 'example', title: 'Тот же путь, но ответ NULL',
          sql: `DECLARE @x xml = N'<docs xmlns="urn:bank:pay"><sum>4500.00</sum></docs>';

SELECT @x.value('(/docs/sum)[1]', 'decimal(15,2)') AS WithoutNamespace;

WITH XMLNAMESPACES (DEFAULT 'urn:bank:pay')
SELECT @x.value('(/docs/sum)[1]', 'decimal(15,2)') AS WithNamespace;`,
          after: `<p>Документ и путь одни и те же. Если запрос к чужому XML вернул одни <code>NULL</code>, первым делом ищите в нём <code>xmlns</code>.</p>`
        },
        {
          t: 'quiz', id: 'm26l3q1',
          q: `<p>В реестре 200 элементов <code>&lt;payment&gt;</code>. Нужна таблица из 200 строк. Что поставить во <code>FROM</code>?</p>`,
          options: [`<code>@x.value('/registry/payment', 'nvarchar(max)')</code>`, `<code>@x.query('/registry/payment') AS p(n)</code>`, `<code>@x.nodes('/registry/payment') AS p(n)</code>`, `<code>@x.nodes('(/registry/payment)[1]') AS p(n)</code>`],
          answer: 2,
          explain: '.nodes() даёт строку на каждый элемент. .value() и .query() возвращают одно значение и во FROM не ставятся. С [1] останется только первый платёж.'
        },
        {
          t: 'example', title: 'Список через запятую: туда и обратно',
          sql: `-- текст → строки
SELECT TRIM(value) AS City
FROM STRING_SPLIT(N'Ош, Бишкек, Нарын', ',');

-- строки → текст
SELECT STRING_AGG(City, N', ') WITHIN GROUP (ORDER BY City) AS Cities
FROM (SELECT DISTINCT City FROM Branches) AS b;`,
          after: `<p><code>STRING_SPLIT</code> (SQL Server 2016) режет по <b>одному</b> символу и пробелы не убирает — для этого <code>TRIM</code>. Порядок строк не обещан: если он важен, в SQL Server 2022 добавьте третий аргумент — <code>STRING_SPLIT(…, ',', 1)</code>, и появится столбец <code>ordinal</code> с номером.</p><p><code>STRING_AGG</code> (SQL Server 2017) склеивает обратно. В старых скриптах вместо неё стоит <code>FOR XML PATH('')</code> со <code>STUFF</code> — теперь вы её узнаете.</p>`
        },
        {
          t: 'text', title: 'Файл на диске',
          html: `<p>Документ пришёл файлом. Прочитать его целиком и сразу разобрать помогает <code>OPENROWSET(BULK …)</code>:</p>
<pre class="sql">DECLARE @j nvarchar(max) = (
    SELECT BulkColumn
    FROM OPENROWSET(BULK N'D:\\Import\\requests.json', SINGLE_NCLOB) AS f
);
SELECT * FROM OPENJSON(@j) WITH (…);</pre>
<table><tr><th>Формат</th><th>Чем загрузить</th><th>Чем выгрузить</th></tr>
<tr><td>CSV, текст с разделителями</td><td><code>BULK INSERT</code> или <code>bcp … in</code> (модуль 17)</td><td><code>bcp … queryout</code></td></tr>
<tr><td>JSON</td><td><code>OPENROWSET(BULK …, SINGLE_NCLOB)</code> + <code>OPENJSON</code></td><td><code>FOR JSON</code>, в файл — через <code>bcp</code> или программу</td></tr>
<tr><td>XML</td><td><code>OPENROWSET(BULK …, SINGLE_BLOB)</code> + <code>.nodes()</code></td><td><code>FOR XML</code></td></tr>
<tr><td>Excel</td><td>мастер импорта SSMS или сохранить как CSV</td><td>запрос прямо из Excel</td></tr></table>
<ul><li><b>Путь — на сервере.</b> <code>D:\\Import</code> — это диск сервера, а не вашего компьютера. Нужны право <code>ADMINISTER BULK OPERATIONS</code> и доступ к самой папке.</li>
<li><b>Кириллица.</b> <code>SINGLE_NCLOB</code> ждёт файл в UTF-16, <code>SINGLE_CLOB</code> читает его в кодировке базы. Если вместо букв «Рђ СЃР°» — файл в другой кодировке. XML читайте через <code>SINGLE_BLOB</code>: кодировку он возьмёт из заголовка документа.</li></ul>
<p>В учебном движке диска нет, поэтому эти команды здесь не запускаются.</p>`
        },
        {
          t: 'order', id: 'm26l3q2',
          q: '<p>Каждую ночь приходит файл с заявками в JSON. Расставьте шаги загрузки.</p>',
          items: ['Прочитать файл в переменную через OPENROWSET(BULK)', 'Проверить, что это правильный JSON: ISJSON', 'Сохранить документ как пришёл, на случай разбирательств', 'Разложить его в промежуточную таблицу через OPENJSON', 'Проверить строки и перенести хорошие в рабочую таблицу'],
          explain: 'Сначала убеждаемся, что документ целый, и сохраняем оригинал. В рабочую таблицу попадает только то, что прошло проверку.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm26l3t1', title: 'Шапка выписки',
          text: '<p>В переменной <code>@x</code> выписка. Выведите одной строкой: номер счёта <code>Account varchar(20)</code> (атрибут), остаток на конец <code>Closing decimal(15,2)</code> и число операций <code>Ops int</code>.</p>',
          starter: `DECLARE @x xml = N'<statement account="1280178488556591"><opening>1000.00</opening><op sum="250.00"/><op sum="-90.50"/><op sum="40"/><closing>1199.50</closing></statement>';

SELECT `,
          solution: `DECLARE @x xml = N'<statement account="1280178488556591"><opening>1000.00</opening><op sum="250.00"/><op sum="-90.50"/><op sum="40"/><closing>1199.50</closing></statement>';

SELECT @x.value('(/statement/@account)[1]', 'varchar(20)')   AS Account,
       @x.value('(/statement/closing)[1]', 'decimal(15,2)')  AS Closing,
       @x.value('count(/statement/op)', 'int')               AS Ops;`,
          check: { names: true },
          hint: 'Атрибут — с @, элемент — без. Сосчитать элементы: count(/statement/op).',
          wrong: [`DECLARE @x xml = N'<statement account="1280178488556591"><opening>1000.00</opening><op sum="250.00"/><op sum="-90.50"/><op sum="40"/><closing>1199.50</closing></statement>'; SELECT @x.value('(/statement/account)[1]', 'varchar(20)') AS Account, @x.value('(/statement/closing)[1]', 'decimal(15,2)') AS Closing, @x.value('count(/statement/op)', 'int') AS Ops;`],
          alsoOk: [`DECLARE @x xml = N'<statement account="1280178488556591"><opening>1000.00</opening><op sum="250.00"/><op sum="-90.50"/><op sum="40"/><closing>1199.50</closing></statement>'; SELECT s.n.value('@account', 'varchar(20)') AS Account, s.n.value('(closing)[1]', 'decimal(15,2)') AS Closing, (SELECT COUNT(*) FROM @x.nodes('/statement/op') o(n)) AS Ops FROM @x.nodes('/statement') s(n);`]
        },
        {
          t: 'task', id: 'm26l3t2', title: 'Реестр зарплат', write: true,
          text: '<p>Компания прислала реестр в XML, он лежит в <code>dbo.Registries</code> (<code>RegistryID</code>, <code>Body xml</code>), номер <b>1</b>. Перенесите выплаты в <code>dbo.SalaryPayments</code> (<code>AccountNumber</code>, <code>FullName</code>, <code>Amount</code>): счёт — атрибут <code>account</code>, ФИО и сумма — элементы <code>name</code> и <code>sum</code>.</p>',
          setup: `CREATE TABLE dbo.Registries (RegistryID int PRIMARY KEY, Body xml NOT NULL);
CREATE TABLE dbo.SalaryPayments (AccountNumber varchar(20) NOT NULL, FullName nvarchar(100) NOT NULL, Amount decimal(15,2) NOT NULL);
INSERT INTO dbo.Registries VALUES (1, N'<registry company="ОсОО Береке"><pay account="1280178488556591"><name>Асанов Т.</name><sum>45000.00</sum></pay><pay account="1240417375835398"><name>Ким Р.</name><sum>52500.50</sum></pay></registry>');`,
          solution: `INSERT INTO dbo.SalaryPayments (AccountNumber, FullName, Amount)
SELECT p.n.value('@account', 'varchar(20)'),
       p.n.value('(name)[1]', 'nvarchar(100)'),
       p.n.value('(sum)[1]', 'decimal(15,2)')
FROM dbo.Registries r
CROSS APPLY r.Body.nodes('/registry/pay') AS p(n)
WHERE r.RegistryID = 1;`,
          hint: 'FROM dbo.Registries r CROSS APPLY r.Body.nodes(\'/registry/pay\') AS p(n), дальше p.n.value(…).',
          probe: [{ sql: 'SELECT AccountNumber, FullName, Amount FROM dbo.SalaryPayments;', msg: 'Две выплаты из реестра' }],
          wrong: [`INSERT INTO dbo.SalaryPayments SELECT Body.value('(/registry/pay/@account)[1]', 'varchar(20)'), Body.value('(/registry/pay/name)[1]', 'nvarchar(100)'), Body.value('(/registry/pay/sum)[1]', 'decimal(15,2)') FROM dbo.Registries;`],
          alsoOk: [`DECLARE @x xml = (SELECT Body FROM dbo.Registries WHERE RegistryID = 1); INSERT INTO dbo.SalaryPayments SELECT t.c.value('@account[1]', 'varchar(20)'), t.c.value('name[1]', 'nvarchar(100)'), t.c.value('sum[1]', 'decimal(15,2)') FROM @x.nodes('//pay') t(c);`]
        },
        {
          t: 'task', id: 'm26l3t3', title: 'Филиалы в XML',
          text: `<p>Выгрузите филиалы Бишкека в XML. Каждый — элемент <code>branch</code> с атрибутом <code>id</code> (<code>BranchID</code>) и элементами <code>name</code> (<code>BranchName</code>) и <code>opened</code> (<code>OpenDate</code>). Корень — <code>branches</code>. Сортировка по <code>BranchID</code>.</p>`,
          solution: `SELECT BranchID   AS '@id',
       BranchName AS 'name',
       OpenDate   AS 'opened'
FROM Branches
WHERE City = N'Бишкек'
ORDER BY BranchID
FOR XML PATH('branch'), ROOT('branches');`,
          hint: 'FOR XML PATH(\'branch\'), ROOT(\'branches\'). Атрибут — псевдоним с @.',
          wrong: [`SELECT BranchID AS 'id', BranchName AS 'name', OpenDate AS 'opened' FROM Branches WHERE City = N'Бишкек' ORDER BY BranchID FOR XML PATH('branch'), ROOT('branches');`, `SELECT BranchID AS '@id', BranchName AS 'name', OpenDate AS 'opened' FROM Branches WHERE City = N'Бишкек' ORDER BY BranchID FOR XML PATH('branch');`],
          alsoOk: [`SELECT BranchID AS [@id], BranchName AS name, OpenDate AS opened FROM Branches WHERE City = N'Бишкек' ORDER BY BranchID FOR XML PATH('branch'), ROOT('branches'), TYPE;`]
        },
        {
          t: 'task', id: 'm26l3t4', title: 'Клиенты из списка',
          text: `<p>Прислали строку с номерами клиентов: <code>'15; 87;199 ; 240'</code>. Для каждого номера выведите <code>ClientID</code> (число) и <code>LastName</code>; если такого клиента нет — <code>NULL</code> в фамилии.</p>`,
          starter: `DECLARE @s varchar(100) = '15; 87;199 ; 240';

`,
          solution: `DECLARE @s varchar(100) = '15; 87;199 ; 240';

SELECT CAST(TRIM(v.value) AS int) AS ClientID, c.LastName
FROM STRING_SPLIT(@s, ';') v
LEFT JOIN Clients c ON c.ClientID = CAST(TRIM(v.value) AS int);`,
          check: { names: true },
          hint: 'STRING_SPLIT по точке с запятой, TRIM убирает пробелы, LEFT JOIN сохранит номер, которого нет.',
          wrong: [`DECLARE @s varchar(100) = '15; 87;199 ; 240'; SELECT c.ClientID, c.LastName FROM STRING_SPLIT(@s, ';') v JOIN Clients c ON c.ClientID = CAST(TRIM(v.value) AS int);`],
          alsoOk: [`DECLARE @s varchar(100) = '15; 87;199 ; 240'; SELECT n.ClientID, c.LastName FROM (SELECT CAST(value AS int) AS ClientID FROM STRING_SPLIT(@s, ';')) n LEFT JOIN Clients c ON c.ClientID = n.ClientID;`]
        },
        {
          t: 'quiz', id: 'm26l3t5',
          q: `<p>Команда <code>OPENROWSET(BULK N'C:\\Users\\Aigul\\Desktop\\pay.xml', SINGLE_BLOB)</code> вернула «файл не найден», хотя файл лежит на рабочем столе. Почему?</p>`,
          options: ['Для XML нужен SINGLE_CLOB', 'Путь ищется на сервере, а файл — на компьютере сотрудника', 'Нужно закрыть файл в Блокноте', 'Имя файла должно быть кириллицей'],
          answer: 1,
          explain: 'Файл читает служба SQL Server со своего диска. Положите его в папку сервера или общую сетевую папку, к которой у службы есть доступ.'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm26hw1', title: 'Курсы для мобильного приложения',
      text: `<p>Приложение ждёт курсы на <b>30 октября 2026</b> одним объектом без внешних квадратных скобок:</p><pre class="sql">{"date":"2026-10-30","rates":[{"code":"EUR","rate":…},{"code":"RUB","rate":…},{"code":"USD","rate":…}]}</pre><p>Соберите его запросом из <code>CurrencyRates</code>. Валюты — по алфавиту. Дату можно написать текстом.</p>`,
      solution: `SELECT '2026-10-30' AS [date],
       (
           SELECT Currency AS code, Rate AS rate
           FROM CurrencyRates
           WHERE RateDate = '20261030'
           ORDER BY Currency
           FOR JSON PATH
       ) AS rates
FOR JSON PATH, WITHOUT_ARRAY_WRAPPER;`,
      hint: 'Внешний SELECT без FROM: дата и подзапрос. У внешнего — WITHOUT_ARRAY_WRAPPER, у внутреннего — нет.',
      wrong: [`SELECT '2026-10-30' AS [date], (SELECT Currency AS code, Rate AS rate FROM CurrencyRates WHERE RateDate = '20261030' ORDER BY Currency FOR JSON PATH) AS rates FOR JSON PATH;`, `SELECT Currency AS code, Rate AS rate FROM CurrencyRates WHERE RateDate = '20261030' ORDER BY Currency FOR JSON PATH, ROOT('rates');`],
      alsoOk: [`SELECT CAST('20261030' AS date) AS [date], JSON_QUERY((SELECT Currency AS code, Rate AS rate FROM CurrencyRates WHERE RateDate = '20261030' ORDER BY Currency FOR JSON PATH)) AS rates FOR JSON PATH, WITHOUT_ARRAY_WRAPPER;`]
    },
    {
      id: 'm26hw2', title: 'Приёмка документов', write: true,
      text: `<p>В <code>dbo.Inbox</code> (<code>InboxID</code>, <code>Body</code>, <code>Verdict</code>) пришли документы. Заполните <code>Verdict</code> у каждого:</p><ul><li><code>не JSON</code> — текст испорчен;</li><li><code>нет клиента</code> — JSON правильный, но ключа <code>clientId</code> нет;</li><li><code>неизвестный клиент</code> — такого номера нет в <code>Clients</code>;</li><li><code>принят</code> — всё хорошо.</li></ul>`,
      setup: `CREATE TABLE dbo.Inbox (InboxID int PRIMARY KEY, Body nvarchar(max) NOT NULL, Verdict nvarchar(30) NULL);
INSERT INTO dbo.Inbox (InboxID, Body) VALUES (1, N'{"clientId": 15, "sum": 100}'), (2, N'{"clientId": 15, "sum": 100'), (3, N'{"ClientID": 87, "sum": 50}'), (4, N'{"clientId": 9999}'), (5, N'[]'), (6, N'{"clientId": "87"}');`,
      solution: `UPDATE i
SET Verdict = CASE
        WHEN ISJSON(i.Body) = 0 THEN N'не JSON'
        WHEN JSON_VALUE(i.Body, '$.clientId') IS NULL THEN N'нет клиента'
        WHEN NOT EXISTS (SELECT 1 FROM Clients c
                         WHERE c.ClientID = CAST(JSON_VALUE(i.Body, '$.clientId') AS int))
             THEN N'неизвестный клиент'
        ELSE N'принят'
    END
FROM dbo.Inbox i;`,
      hint: 'CASE проверяет по порядку. Первой должна стоять проверка ISJSON: JSON_VALUE на испорченном тексте останавливает запрос с ошибкой.',
      probe: [{ sql: 'SELECT InboxID, Verdict FROM dbo.Inbox;', msg: 'У каждого документа — свой ответ. Помните о регистре букв в ключах' }],
      wrong: [`UPDATE dbo.Inbox SET Verdict = CASE WHEN ISJSON(Body) = 0 THEN N'не JSON' WHEN JSON_VALUE(Body, '$.clientId') IS NULL THEN N'нет клиента' ELSE N'принят' END;`, `UPDATE dbo.Inbox SET Verdict = CASE WHEN ISJSON(Body) = 1 THEN N'принят' ELSE N'не JSON' END;`],
      alsoOk: [`UPDATE dbo.Inbox SET Verdict = N'не JSON' WHERE ISJSON(Body) = 0; UPDATE dbo.Inbox SET Verdict = N'нет клиента' WHERE Verdict IS NULL AND JSON_VALUE(Body, '$.clientId') IS NULL; UPDATE dbo.Inbox SET Verdict = N'неизвестный клиент' WHERE Verdict IS NULL AND JSON_VALUE(Body, '$.clientId') NOT IN (SELECT ClientID FROM Clients); UPDATE dbo.Inbox SET Verdict = N'принят' WHERE Verdict IS NULL;`]
    },
    {
      id: 'm26hw3', title: 'Заказ и его строки', write: true,
      text: `<p>В <code>dbo.Inbox</code> документ <code>InboxID = 1</code> — массив заказов: <code>id</code>, <code>branch</code> (номер филиала), <code>date</code> и список <code>items</code> с <code>code</code> и <code>qty</code>. Разложите его по двум готовым таблицам: <code>dbo.Orders</code> (<code>OrderID</code>, <code>BranchID</code>, <code>OrderDate</code>) и <code>dbo.OrderLines</code> (<code>OrderID</code>, <code>ItemCode</code>, <code>Qty</code>).</p>`,
      setup: `CREATE TABLE dbo.Inbox (InboxID int PRIMARY KEY, Body nvarchar(max) NOT NULL);
CREATE TABLE dbo.Orders (OrderID int PRIMARY KEY, BranchID int NOT NULL REFERENCES dbo.Branches (BranchID), OrderDate date NOT NULL);
CREATE TABLE dbo.OrderLines (OrderID int NOT NULL REFERENCES dbo.Orders (OrderID), ItemCode varchar(10) NOT NULL, Qty int NOT NULL, PRIMARY KEY (OrderID, ItemCode));
INSERT INTO dbo.Inbox VALUES (1, N'[{"id": 10, "branch": 4, "date": "2026-10-20", "items": [{"code": "A4", "qty": 20}, {"code": "PEN", "qty": 100}]}, {"id": 11, "branch": 6, "date": "2026-10-21", "items": [{"code": "A4", "qty": 5}]}, {"id": 12, "branch": 1, "date": "2026-10-22", "items": []}]');`,
      solution: `INSERT INTO dbo.Orders (OrderID, BranchID, OrderDate)
SELECT o.OrderID, o.BranchID, o.OrderDate
FROM dbo.Inbox i
CROSS APPLY OPENJSON(i.Body) WITH (
    OrderID   int  '$.id',
    BranchID  int  '$.branch',
    OrderDate date '$.date'
) AS o
WHERE i.InboxID = 1;

INSERT INTO dbo.OrderLines (OrderID, ItemCode, Qty)
SELECT o.OrderID, l.ItemCode, l.Qty
FROM dbo.Inbox i
CROSS APPLY OPENJSON(i.Body) WITH (
    OrderID int           '$.id',
    Items   nvarchar(max) '$.items' AS JSON
) AS o
CROSS APPLY OPENJSON(o.Items) WITH (
    ItemCode varchar(10) '$.code',
    Qty      int         '$.qty'
) AS l
WHERE i.InboxID = 1;`,
      hint: 'Сначала заказы, потом строки: внешний ключ не пустит строку без заказа. Для строк — два OPENJSON подряд, список берите AS JSON.',
      probe: [
        { sql: 'SELECT OrderID, BranchID, OrderDate FROM dbo.Orders;', msg: 'Все три заказа, даже пустой' },
        { sql: 'SELECT OrderID, ItemCode, Qty FROM dbo.OrderLines;', msg: 'Три строки товаров' }
      ],
      wrong: [`INSERT INTO dbo.Orders SELECT o.OrderID, o.BranchID, o.OrderDate FROM dbo.Inbox i CROSS APPLY OPENJSON(i.Body) WITH (OrderID int '$.id', BranchID int '$.branch', OrderDate date '$.date') o; INSERT INTO dbo.OrderLines SELECT o.OrderID, l.ItemCode, l.Qty FROM dbo.Inbox i CROSS APPLY OPENJSON(i.Body) WITH (OrderID int '$.id', Items nvarchar(max) '$.items') o CROSS APPLY OPENJSON(o.Items) WITH (ItemCode varchar(10) '$.code', Qty int '$.qty') l;`],
      alsoOk: [`DECLARE @j nvarchar(max) = (SELECT Body FROM dbo.Inbox WHERE InboxID = 1); INSERT INTO dbo.Orders SELECT * FROM OPENJSON(@j) WITH (id int, branch int, [date] date); INSERT INTO dbo.OrderLines (OrderID, ItemCode, Qty) SELECT JSON_VALUE(o.value, '$.id'), JSON_VALUE(l.value, '$.code'), JSON_VALUE(l.value, '$.qty') FROM OPENJSON(@j) o CROSS APPLY OPENJSON(o.value, '$.items') l;`]
    },
    {
      id: 'm26hw4', title: 'Сверка реестра в XML',
      text: `<p>В конце реестра отправитель пишет контрольные цифры: число платежей и общую сумму. Проверьте их. Выведите одной строкой: <code>DeclaredCount int</code> и <code>DeclaredSum decimal(15,2)</code> — что написано в элементе <code>total</code>, <code>RealCount int</code> и <code>RealSum decimal(15,2)</code> — что на самом деле, и <code>Result</code>: <code>сходится</code> или <code>расхождение</code>.</p>`,
      starter: `DECLARE @x xml = N'<registry>
  <pay id="1"><sum>1500.00</sum></pay>
  <pay id="2"><sum>300.50</sum></pay>
  <pay id="3"><sum>99.50</sum></pay>
  <total count="3" sum="2000.00"/>
</registry>';

`,
      solution: `DECLARE @x xml = N'<registry>
  <pay id="1"><sum>1500.00</sum></pay>
  <pay id="2"><sum>300.50</sum></pay>
  <pay id="3"><sum>99.50</sum></pay>
  <total count="3" sum="2000.00"/>
</registry>';

WITH r AS (
    SELECT COUNT(*) AS RealCount,
           CAST(SUM(p.n.value('(sum)[1]', 'decimal(15,2)')) AS decimal(15,2)) AS RealSum
    FROM @x.nodes('/registry/pay') AS p(n)
),
d AS (
    SELECT @x.value('(/registry/total/@count)[1]', 'int')         AS DeclaredCount,
           @x.value('(/registry/total/@sum)[1]', 'decimal(15,2)') AS DeclaredSum
)
SELECT d.DeclaredCount, d.DeclaredSum, r.RealCount, r.RealSum,
       CASE WHEN d.DeclaredCount = r.RealCount AND d.DeclaredSum = r.RealSum
            THEN N'сходится' ELSE N'расхождение' END AS Result
FROM d CROSS JOIN r;`,
      check: { names: true },
      hint: 'Объявленное — через .value() из total, настоящее — COUNT и SUM по строкам .nodes().',
      wrong: [`DECLARE @x xml = N'<registry><pay id="1"><sum>1500.00</sum></pay><pay id="2"><sum>300.50</sum></pay><pay id="3"><sum>99.50</sum></pay><total count="3" sum="2000.00"/></registry>'; SELECT @x.value('(/registry/total/@count)[1]', 'int') AS DeclaredCount, @x.value('(/registry/total/@sum)[1]', 'decimal(15,2)') AS DeclaredSum, 3 AS RealCount, CAST(1900 AS decimal(15,2)) AS RealSum, N'сходится' AS Result;`],
      alsoOk: [`DECLARE @x xml = N'<registry><pay id="1"><sum>1500.00</sum></pay><pay id="2"><sum>300.50</sum></pay><pay id="3"><sum>99.50</sum></pay><total count="3" sum="2000.00"/></registry>'; DECLARE @c int = @x.value('(/registry/total/@count)[1]', 'int'), @s decimal(15,2) = @x.value('(/registry/total/@sum)[1]', 'decimal(15,2)'), @rc int = @x.value('count(/registry/pay)', 'int'), @rs decimal(15,2) = @x.value('sum(/registry/pay/sum)', 'decimal(15,2)'); SELECT @c AS DeclaredCount, @s AS DeclaredSum, @rc AS RealCount, @rs AS RealSum, IIF(@c = @rc AND @s = @rs, N'сходится', N'расхождение') AS Result;`],
      explain: '<p>Число платежей совпало, а суммы — нет: 1900 вместо 2000. Такой реестр возвращают отправителю, не загружая ни строки.</p>'
    },
    {
      id: 'm26hw5', title: 'Метки в одной ячейке', write: true,
      text: `<p>В <code>dbo.ClientTags</code> (<code>ClientID</code>, <code>Tags</code>) метки записаны через запятую, вразнобой: <code>'vip, ипотека,  зарплатный'</code>. Разложите их в новую таблицу <code>dbo.Tags</code>: <code>ClientID int</code>, <code>Tag nvarchar(50)</code>, ключ — оба столбца. Без пробелов по краям, без пустых меток и повторов.</p>`,
      setup: `CREATE TABLE dbo.ClientTags (ClientID int PRIMARY KEY, Tags nvarchar(200) NULL);
INSERT INTO dbo.ClientTags VALUES (15, N'vip, ипотека,  зарплатный'), (87, N'vip,,vip'), (199, NULL), (120, N' автокредит ');`,
      solution: `CREATE TABLE dbo.Tags (
    ClientID int          NOT NULL,
    Tag      nvarchar(50) NOT NULL,
    CONSTRAINT PK_Tags PRIMARY KEY (ClientID, Tag)
);

INSERT INTO dbo.Tags (ClientID, Tag)
SELECT DISTINCT t.ClientID, TRIM(s.value)
FROM dbo.ClientTags t
CROSS APPLY STRING_SPLIT(t.Tags, ',') s
WHERE TRIM(s.value) <> N'';`,
      hint: 'CROSS APPLY STRING_SPLIT, TRIM, отбросить пустые, DISTINCT против повторов.',
      probe: [
        { sql: 'SELECT ClientID, Tag, LEN(Tag) AS Len, DATALENGTH(Tag) AS Bytes FROM dbo.Tags;', msg: 'Пять меток, без пробелов по краям' },
        { sql: `INSERT INTO dbo.Tags (ClientID, Tag) VALUES (15, N'vip');`, msg: 'Повтор метки у клиента ключ должен отклонять' }
      ],
      wrong: [`CREATE TABLE dbo.Tags (ClientID int NOT NULL, Tag nvarchar(50) NOT NULL, PRIMARY KEY (ClientID, Tag)); INSERT INTO dbo.Tags SELECT DISTINCT t.ClientID, s.value FROM dbo.ClientTags t CROSS APPLY STRING_SPLIT(t.Tags, ',') s WHERE s.value <> N'';`, `CREATE TABLE dbo.Tags (ClientID int NOT NULL, Tag nvarchar(50) NOT NULL); INSERT INTO dbo.Tags SELECT DISTINCT t.ClientID, TRIM(s.value) FROM dbo.ClientTags t CROSS APPLY STRING_SPLIT(t.Tags, ',') s WHERE TRIM(s.value) <> N'';`],
      alsoOk: [`CREATE TABLE dbo.Tags (ClientID int, Tag nvarchar(50), PRIMARY KEY (Tag, ClientID)); INSERT INTO dbo.Tags (ClientID, Tag) SELECT t.ClientID, LTRIM(RTRIM(s.value)) FROM dbo.ClientTags t CROSS APPLY STRING_SPLIT(t.Tags, ',') s WHERE LEN(s.value) > 0 GROUP BY t.ClientID, LTRIM(RTRIM(s.value));`]
    },
    {
      id: 'm26hw6', title: 'Принять и ответить', write: true,
      text: `<p>Партнёр прислал пополнения счетов, документ лежит в <code>dbo.Inbox</code>, <code>InboxID = 1</code>: массив с <code>account</code> (<code>AccountID</code>) и <code>sum</code>. Одного счёта в банке нет.</p><ol><li>Прибавьте суммы к остаткам <code>Accounts.Balance</code> для счетов, которые существуют. На один счёт может прийти несколько пополнений.</li><li>Верните ответ — <b>один JSON-массив</b> по всем строкам документа: <code>account</code>, <code>sum</code>, <code>status</code> (<code>ok</code> или <code>not found</code>), в порядке <code>account</code>, затем <code>sum</code>.</li></ol>`,
      setup: `CREATE TABLE dbo.Inbox (InboxID int PRIMARY KEY, Body nvarchar(max) NOT NULL);
INSERT INTO dbo.Inbox VALUES (1, N'[{"account": 1001, "sum": 500.00}, {"account": 1002, "sum": 1200.50}, {"account": 7777, "sum": 10.00}, {"account": 1001, "sum": 250.00}]');`,
      solution: `SELECT p.AccountID, p.Amount
INTO #Pay
FROM dbo.Inbox i
CROSS APPLY OPENJSON(i.Body) WITH (
    AccountID int           '$.account',
    Amount    decimal(15,2) '$.sum'
) AS p
WHERE i.InboxID = 1;

UPDATE a
SET Balance = a.Balance + s.Total
FROM dbo.Accounts a
JOIN (SELECT AccountID, SUM(Amount) AS Total FROM #Pay GROUP BY AccountID) s
  ON s.AccountID = a.AccountID;

SELECT p.AccountID AS account,
       p.Amount    AS [sum],
       CASE WHEN a.AccountID IS NULL THEN 'not found' ELSE 'ok' END AS status
FROM #Pay p
LEFT JOIN dbo.Accounts a ON a.AccountID = p.AccountID
ORDER BY p.AccountID, p.Amount
FOR JSON PATH;`,
      check: { result: true },
      hint: 'Сложите разобранный документ в #Pay. Перед UPDATE сгруппируйте по счёту: если соединить напрямую, из двух пополнений применится только одно.',
      probe: [{ sql: 'SELECT AccountID, Balance FROM dbo.Accounts WHERE AccountID <= 1003;', msg: 'Счёт 1001 должен вырасти на 750, счёт 1002 — на 1200.50' }],
      wrong: [`SELECT p.AccountID, p.Amount INTO #Pay FROM dbo.Inbox i CROSS APPLY OPENJSON(i.Body) WITH (AccountID int '$.account', Amount decimal(15,2) '$.sum') AS p WHERE i.InboxID = 1; UPDATE a SET Balance = a.Balance + p.Amount FROM dbo.Accounts a JOIN #Pay p ON p.AccountID = a.AccountID; SELECT p.AccountID AS account, p.Amount AS [sum], CASE WHEN a.AccountID IS NULL THEN 'not found' ELSE 'ok' END AS status FROM #Pay p LEFT JOIN dbo.Accounts a ON a.AccountID = p.AccountID ORDER BY p.AccountID, p.Amount FOR JSON PATH;`],
      alsoOk: [`DECLARE @j nvarchar(max) = (SELECT Body FROM dbo.Inbox WHERE InboxID = 1); DECLARE @p TABLE (A int, S decimal(15,2)); INSERT INTO @p SELECT * FROM OPENJSON(@j) WITH (account int, [sum] decimal(15,2)); UPDATE Accounts SET Balance += (SELECT SUM(S) FROM @p WHERE A = AccountID) WHERE AccountID IN (SELECT A FROM @p); SELECT A AS account, S AS [sum], IIF(EXISTS (SELECT 1 FROM Accounts WHERE AccountID = A), 'ok', 'not found') AS status FROM @p ORDER BY A, S FOR JSON PATH;`]
    }
  ]
});
})();
