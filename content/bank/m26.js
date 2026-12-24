/* Модуль 26: игры, тренажёр, экзамен. Формат игр — в начале content/games.js, задач — docs/КОНТЕНТ.md и docs/КОНТЕНТ.md */
(function () {
'use strict';
var ORDERS = `DECLARE @j nvarchar(max) = N'{"shop": "Дордой-1", "items": [
  {"group": "Ткани", "name": "Хлопок", "qty": 3, "price": 450.00},
  {"group": "Нитки", "name": "Белые", "qty": 10, "price": 35.50},
  {"group": "Ткани", "name": "Лён", "qty": 2, "price": 820.00},
  {"group": "Нитки", "name": "Чёрные", "qty": 4, "price": 35.50}
]}';`;
var STATEMENT = `DECLARE @x xml = N'<Document xmlns="urn:bank:statement">
  <Entry no="1"><Sum cur="KGS">15000.00</Sum><Type>CRDT</Type></Entry>
  <Entry no="2"><Sum cur="KGS">2300.50</Sum><Type>DBIT</Type></Entry>
  <Entry no="3"><Sum cur="USD">120.00</Sum><Type>CRDT</Type></Entry>
</Document>';`;
var RATES = `DECLARE @j nvarchar(max) = N'[
  {"product": "Ипотека", "min": 9.5, "max": 14},
  {"product": "Автокредит", "min": 13, "max": 20},
  {"product": "Микрокредит", "min": 24, "max": 30},
  {"product": "Рассрочка", "min": 0, "max": 5}
]';`;
var PAYS = `DECLARE @x xml = N'<registry>
  <pay cur="KGS"><client>15</client><sum>500.00</sum></pay>
  <pay cur="USD"><client>87</client><sum>20.00</sum></pay>
  <pay cur="KGS"><client>199</client><sum>1500.00</sum></pay>
</registry>';`;
var TRANSFERS = `DECLARE @j nvarchar(max) = N'{"batch": 77, "transfers": [
  {"no": 1, "client": {"id": 15}, "sum": 1200.00},
  {"no": 2, "client": {"id": 9999}, "sum": 300.00},
  {"no": 3, "client": {"id": 87}, "sum": 4500.75}
]}';`;
var FLIGHTS = `DECLARE @x xml = N'<trips month="2026-10">
  <trip employee="5"><city>Ош</city><days>3</days></trip>
  <trip employee="7"><city>Нарын</city><days>2</days></trip>
  <trip employee="5"><city>Талас</city><days>4</days></trip>
</trips>';`;

COURSE.addBank('m26', {
  games: {
    cards: [
      ['JSON', 'Запись данных текстом, понятная любой программе', 'Анкета, где у каждой графы есть подпись'],
      ['Массив [ ]', 'Список значений. Счёт с нуля', 'Вагоны поезда: первый — номер 0'],
      ['JSON_VALUE', 'Одно значение по пути', 'Достать из посылки одну вещь'],
      ['JSON_QUERY', 'Кусок документа: объект или массив', 'Достать из посылки коробку, не открывая'],
      ['OPENJSON', 'Превращает документ в строки', 'Распаковать посылку и разложить вещи на столе'],
      ['FOR JSON PATH', 'Собирает результат запроса в JSON', 'Упаковать вещи в посылку и подписать'],
      ['JSON_MODIFY', 'Меняет одно место в документе', 'Исправить строку в анкете, не переписывая её'],
      ['.nodes()', 'Строка на каждый найденный элемент XML', 'Разрезать ленту билетов на отдельные билеты'],
      ['STRING_SPLIT', 'Режет строку по разделителю', 'Нарезать колбасу: каждый кусок отдельно']
    ],
    words: [
      ['JSON', 'Формат с фигурными и квадратными скобками'], ['XML', 'Формат с именованными тегами'], ['OPENJSON', 'Функция, которая превращает документ в строки'], ['STRICT', 'Режим пути, в котором пропажа — это ошибка'], ['LAX', 'Режим пути, в котором пропажа молчит'],
      ['PATH', 'FOR JSON … — вложенность задают псевдонимы'], ['ROOT', 'Дополнение, которое заворачивает ответ в один общий объект'], ['NODES', 'Метод: строка на каждый элемент'], ['APPEND', 'Слово перед путём: дописать в конец массива'], ['APPLY', 'CROSS … — раскрыть список внутри каждой строки']
    ],
    tasks: [
      ['res', 'SELECT JSON_VALUE(N\'{"a": {"b": [10, 20, 30]}}\', \'$.a.b[1]\')', ['10', '30', 'NULL'], 'Счёт в массиве с нуля: [0] — 10, [1] — 20.'],
      ['res', 'SELECT JSON_VALUE(N\'{"City": "Ош"}\', \'$.city\')', ['Ош', 'City', 'Ошибка'], 'Регистр букв в ключах важен. Мягкий режим не ругается, а возвращает NULL.'],
      ['res', 'SELECT COUNT(*) FROM OPENJSON(N\'[5, 5, 7]\')', ['2', '1', '17'], 'Строка на каждый элемент массива, повторы не убираются.'],
      ['res', 'SELECT JSON_MODIFY(N\'{"a":1,"b":2}\', \'$.b\', NULL)', ['{"a":1,"b":null}', 'NULL', '{"a":1,"b":2}'], 'NULL в обычном режиме удаляет ключ.'],
      ['pairs', 'Соедините задачу и функцию', [['достать город из документа', 'JSON_VALUE'], ['взять весь список товаров', 'JSON_QUERY'], ['разложить документ в таблицу', 'OPENJSON'], ['проверить, не испорчен ли текст', 'ISJSON'], ['поменять статус внутри', 'JSON_MODIFY']], 'Сначала решите: одно значение, кусок или строки.'],
      ['bug', 'Список товаров не раскрывается: ни одной строки. Где ошибка?', ['SELECT i.code FROM OPENJSON(@j)', 'WITH (id int, items nvarchar(max)) AS o', 'CROSS APPLY OPENJSON(o.items)', 'WITH (code varchar(10)) AS i;'], 1, 'Чтобы взять массив куском, нужно items nvarchar(max) AS JSON. Без этих слов в столбце NULL.'],
      ['build', 'Соберите запрос: валюты и курсы в JSON', 'SELECT | Currency AS code, Rate AS rate | FROM CurrencyRates | WHERE RateDate = \'20261030\' | FOR JSON PATH', ['FOR XML PATH', 'AS JSON'], 'FOR JSON PATH стоит в самом конце, после WHERE и ORDER BY.'],
      ['gap', 'Клиенты из списка номеров', 'SELECT LastName FROM Clients WHERE ClientID {IN} (SELECT value FROM {OPENJSON}(N\'[15, 87, 199]\'))', ['JSON_VALUE', '=', 'LIKE'], 'OPENJSON массива даёт столбец value — готовый список для IN.'],
      ['sort', 'JSON или XML?', [['JSON', ['$.client.name', 'счёт с нуля', 'фигурные скобки']], ['XML', ['/order/@id', 'счёт с единицы', 'закрывающий тег']]], ''],
      ['tf', 'Путь в `OPENROWSET(BULK …)` ищется на вашем компьютере', false, 'Файл читает сервер, поэтому и путь — на его диске или в сетевой папке, куда у него есть доступ.'],
      ['order', 'Как принять документ от партнёра?', ['Проверить, что текст правильный: ISJSON', 'Сохранить его как пришёл', 'Разложить по столбцам через OPENJSON', 'Перенести проверенные строки в рабочую таблицу'], 'Оригинал сохраняют до разбора: пригодится, если партнёр скажет «мы такого не присылали».'],
      ['res', 'SELECT CAST(N\'<r><p id="5"/><p id="7"/></r>\' AS xml).value(\'(/r/p/@id)[2]\', \'int\')', ['5', '2', 'NULL'], 'В XML счёт с единицы: [2] — второй элемент.']
    ]
  },

  trainer: [
    { id: 't26-1', level: 1, title: 'Кто и куда', tags: ['JSON_VALUE'],
      text: '<p>Служба доставки прислала ответ в <code>@j</code>. Выведите одной строкой: <code>Courier</code> — имя курьера, <code>City</code> — город из адреса, <code>FirstPhone</code> — первый телефон из списка.</p>',
      starter: `DECLARE @j nvarchar(max) = N'{"track": "KG-55", "courier": {"name": "Адилет", "phones": ["0555 10-20-30", "0700 40-50-60"]}, "address": {"city": "Каракол", "street": "ул. Токтогула, 5"}}';\n\nSELECT `,
      solution: `DECLARE @j nvarchar(max) = N'{"track": "KG-55", "courier": {"name": "Адилет", "phones": ["0555 10-20-30", "0700 40-50-60"]}, "address": {"city": "Каракол", "street": "ул. Токтогула, 5"}}';\n\nSELECT JSON_VALUE(@j, '$.courier.name')      AS Courier,\n       JSON_VALUE(@j, '$.address.city')      AS City,\n       JSON_VALUE(@j, '$.courier.phones[0]') AS FirstPhone;`,
      check: { names: true },
      hint: 'Путь начинается с $, дальше имена через точку, номер в массиве — с нуля.',
      wrong: [`DECLARE @j nvarchar(max) = N'{"track": "KG-55", "courier": {"name": "Адилет", "phones": ["0555 10-20-30", "0700 40-50-60"]}, "address": {"city": "Каракол", "street": "ул. Токтогула, 5"}}'; SELECT JSON_VALUE(@j, '$.courier.name') AS Courier, JSON_VALUE(@j, '$.city') AS City, JSON_VALUE(@j, '$.courier.phones[1]') AS FirstPhone;`],
      alsoOk: [`DECLARE @j nvarchar(max) = N'{"track": "KG-55", "courier": {"name": "Адилет", "phones": ["0555 10-20-30", "0700 40-50-60"]}, "address": {"city": "Каракол", "street": "ул. Токтогула, 5"}}'; SELECT Courier, City, FirstPhone FROM OPENJSON(@j) WITH (Courier nvarchar(50) '$.courier.name', City nvarchar(50) '$.address.city', FirstPhone varchar(20) '$.courier.phones[0]');`] },
    { id: 't26-2', level: 2, title: 'Чек по группам', tags: ['OPENJSON', 'GROUP BY'],
      text: '<p>Касса прислала чек в <code>@j</code>. Посчитайте сумму по каждой группе товаров: <code>GroupName</code> и <code>Total decimal(15,2)</code> (количество × цена).</p>',
      starter: ORDERS + '\n\n',
      solution: ORDERS + `\n\nSELECT GroupName, CAST(SUM(Qty * Price) AS decimal(15,2)) AS Total\nFROM OPENJSON(@j, '$.items') WITH (\n    GroupName nvarchar(50)  '$.group',\n    Qty       int           '$.qty',\n    Price     decimal(10,2) '$.price'\n)\nGROUP BY GroupName;`,
      check: { names: true },
      hint: 'Список лежит в $.items. После OPENJSON … WITH это обычная таблица: группируйте как всегда.',
      wrong: [ORDERS + ` SELECT GroupName, CAST(SUM(Price) AS decimal(15,2)) AS Total FROM OPENJSON(@j, '$.items') WITH (GroupName nvarchar(50) '$.group', Qty int '$.qty', Price decimal(10,2) '$.price') GROUP BY GroupName;`],
      alsoOk: [ORDERS + ` SELECT JSON_VALUE(value, '$.group') AS GroupName, SUM(CAST(JSON_VALUE(value, '$.qty') AS int) * CAST(JSON_VALUE(value, '$.price') AS decimal(10,2))) AS Total FROM OPENJSON(@j, '$.items') GROUP BY JSON_VALUE(value, '$.group');`] },
    { id: 't26-3', level: 2, title: 'Сотрудники филиала для справочника', tags: ['FOR JSON PATH', 'ROOT'],
      text: '<p>Выгрузите сотрудников филиала 4 в JSON с корнем <code>staff</code>. Ключи по порядку: <code>id</code> (<code>EmployeeID</code>), <code>name</code> (<code>FullName</code>), внутри объекта <code>job</code> — <code>title</code> (<code>Position</code>) и <code>since</code> (<code>HireDate</code>). Сортировка по <code>EmployeeID</code>.</p>',
      solution: "SELECT EmployeeID AS id,\n       FullName   AS name,\n       Position   AS [job.title],\n       HireDate   AS [job.since]\nFROM Employees\nWHERE BranchID = 4\nORDER BY EmployeeID\nFOR JSON PATH, ROOT('staff');",
      hint: 'Вложенность — точкой в псевдониме, корень — ROOT(\'staff\') после запятой.',
      wrong: ['SELECT EmployeeID AS id, FullName AS name, Position AS [job.title], HireDate AS [job.since] FROM Employees WHERE BranchID = 4 ORDER BY EmployeeID FOR JSON PATH;'],
      alsoOk: ["SELECT EmployeeID AS 'id', FullName AS 'name', Position AS 'job.title', HireDate AS 'job.since' FROM Employees WHERE BranchID = 4 ORDER BY EmployeeID FOR JSON PATH, ROOT('staff');"] },
    { id: 't26-4', level: 3, title: 'Лимит вырос, но только у активных', tags: ['JSON_MODIFY', 'UPDATE'], write: true,
      text: '<p>В <code>dbo.CardSettings</code> (<code>CardID</code>, <code>Data</code> — JSON) у каждой карты <code>limit</code> и <code>active</code>. Увеличьте <code>limit</code> на <b>10 000</b> у карт, где <code>active</code> равно <code>true</code>. Лимит должен остаться <b>числом</b>, а не текстом в кавычках.</p>',
      setup: `CREATE TABLE dbo.CardSettings (CardID int PRIMARY KEY, Data nvarchar(max) NOT NULL CHECK (ISJSON(Data) = 1));\nINSERT INTO dbo.CardSettings VALUES (1, N'{"limit":50000,"active":true}'), (2, N'{"limit":20000,"active":false}'), (3, N'{"limit":5000,"active":true,"note":"новая"}');`,
      solution: `UPDATE dbo.CardSettings\nSET Data = JSON_MODIFY(Data, '$.limit',\n              CAST(JSON_VALUE(Data, '$.limit') AS int) + 10000)\nWHERE JSON_VALUE(Data, '$.active') = 'true';`,
      hint: 'JSON_VALUE возвращает текст: для сложения приведите к int. true тоже приходит текстом — \'true\'.',
      probe: [{ sql: `SELECT c.CardID, j.[key], j.value, j.type FROM dbo.CardSettings c CROSS APPLY OPENJSON(c.Data) j;`, msg: 'Лимит карт 1 и 3 должен вырасти на 10 000 и остаться числом' }],
      wrong: [`UPDATE dbo.CardSettings SET Data = JSON_MODIFY(Data, '$.limit', CAST(JSON_VALUE(Data, '$.limit') AS int) + 10000);`, `UPDATE dbo.CardSettings SET Data = JSON_MODIFY(Data, '$.limit', CAST(CAST(JSON_VALUE(Data, '$.limit') AS int) + 10000 AS varchar(20))) WHERE JSON_VALUE(Data, '$.active') = 'true';`],
      alsoOk: [`UPDATE dbo.CardSettings SET Data = JSON_MODIFY(Data, '$.limit', JSON_VALUE(Data, '$.limit') + 10000) WHERE CAST(JSON_VALUE(Data, '$.active') AS bit) = 1;`],
      explain: '<p><code>JSON_MODIFY</code> смотрит на тип третьего аргумента: число запишет как <code>60000</code>, текст — как <code>"60000"</code>. Приложение, которое ждёт число, на втором варианте споткнётся.</p>' },
    { id: 't26-5', level: 3, title: 'Поступления из выписки', tags: ['XML', 'XMLNAMESPACES'],
      text: '<p>В выписке <code>@x</code> у корня указано пространство имён. Выведите только поступления (<code>Type</code> = <code>CRDT</code>): номер записи <code>EntryNo int</code>, сумму <code>Amount decimal(15,2)</code> и валюту <code>Currency char(3)</code>.</p>',
      starter: STATEMENT + '\n\n',
      solution: STATEMENT + `\n\nWITH XMLNAMESPACES (DEFAULT 'urn:bank:statement')\nSELECT e.n.value('@no', 'int')                    AS EntryNo,\n       e.n.value('(Sum)[1]', 'decimal(15,2)')     AS Amount,\n       e.n.value('(Sum/@cur)[1]', 'char(3)')      AS Currency\nFROM @x.nodes('/Document/Entry') AS e(n)\nWHERE e.n.value('(Type)[1]', 'char(4)') = 'CRDT';`,
      check: { names: true },
      hint: 'Перед SELECT: WITH XMLNAMESPACES (DEFAULT \'urn:bank:statement\'). Без этого .nodes() не найдёт ни одной записи.',
      wrong: [STATEMENT + ` WITH XMLNAMESPACES (DEFAULT 'urn:bank:statement') SELECT e.n.value('@no', 'int') AS EntryNo, e.n.value('(Sum)[1]', 'decimal(15,2)') AS Amount, e.n.value('(Sum/@cur)[1]', 'char(3)') AS Currency FROM @x.nodes('/Document/Entry') AS e(n);`, STATEMENT + ` SELECT e.n.value('@no', 'int') AS EntryNo, e.n.value('(Sum)[1]', 'decimal(15,2)') AS Amount, e.n.value('(Sum/@cur)[1]', 'char(3)') AS Currency FROM @x.nodes('/Document/Entry') AS e(n) WHERE e.n.value('(Type)[1]', 'char(4)') = 'CRDT';`],
      alsoOk: [STATEMENT + ` WITH XMLNAMESPACES ('urn:bank:statement' AS b) SELECT e.n.value('@no', 'int') AS EntryNo, e.n.value('(b:Sum)[1]', 'decimal(15,2)') AS Amount, e.n.value('(b:Sum/@cur)[1]', 'char(3)') AS Currency FROM @x.nodes('/b:Document/b:Entry[b:Type="CRDT"]') AS e(n);`],
      explain: '<p>Атрибутам пространство имён по умолчанию не достаётся, поэтому <code>@no</code> и <code>@cur</code> пишутся как обычно. Условие можно поставить и прямо в путь: <code>/Document/Entry[Type="CRDT"]</code>.</p>' },
    { id: 't26-6', level: 4, title: 'Чем прайс отличается от базы', tags: ['OPENJSON', 'FULL JOIN'],
      text: '<p>Маркетинг прислал ставки в <code>@j</code>. Сравните их с таблицей <code>LoanProducts</code> и выведите только <b>расхождения</b>: <code>Product</code>, <code>FileMin</code>, <code>FileMax</code> (<code>decimal(5,2)</code>, из файла), <code>BaseMin</code>, <code>BaseMax</code> (из базы). Продукты, которых нет в базе, тоже расхождение: у них <code>BaseMin</code> и <code>BaseMax</code> — <code>NULL</code>. Продукты, которых нет в файле, не показывайте.</p>',
      starter: RATES + '\n\n',
      solution: RATES + `\n\nSELECT f.Product, f.FileMin, f.FileMax, p.MinRate AS BaseMin, p.MaxRate AS BaseMax\nFROM OPENJSON(@j) WITH (\n    Product nvarchar(100) '$.product',\n    FileMin decimal(5,2)  '$.min',\n    FileMax decimal(5,2)  '$.max'\n) AS f\nLEFT JOIN LoanProducts p ON p.ProductName = f.Product\nWHERE p.ProductID IS NULL\n   OR p.MinRate <> f.FileMin\n   OR p.MaxRate <> f.FileMax;`,
      check: { names: true },
      hint: 'Файл — слева, LEFT JOIN к LoanProducts. Условие «не равно» не сработает для NULL: отсутствие в базе проверьте отдельно.',
      wrong: [RATES + ` SELECT f.Product, f.FileMin, f.FileMax, p.MinRate AS BaseMin, p.MaxRate AS BaseMax FROM OPENJSON(@j) WITH (Product nvarchar(100) '$.product', FileMin decimal(5,2) '$.min', FileMax decimal(5,2) '$.max') AS f LEFT JOIN LoanProducts p ON p.ProductName = f.Product WHERE p.MinRate <> f.FileMin OR p.MaxRate <> f.FileMax;`],
      alsoOk: [RATES + ` SELECT f.Product, f.FileMin, f.FileMax, p.MinRate AS BaseMin, p.MaxRate AS BaseMax FROM OPENJSON(@j) WITH (Product nvarchar(100) '$.product', FileMin decimal(5,2) '$.min', FileMax decimal(5,2) '$.max') f LEFT JOIN LoanProducts p ON p.ProductName = f.Product WHERE NOT EXISTS (SELECT f.FileMin, f.FileMax INTERSECT SELECT p.MinRate, p.MaxRate);`] },
    { id: 't26-7', level: 5, title: 'Переводчик с XML на JSON', tags: ['nodes', 'FOR JSON PATH'],
      text: '<p>Старая система присылает реестр в XML, новая понимает только JSON. Превратите <code>@x</code> в JSON-массив: по одному объекту на валюту, ключи — <code>currency</code>, <code>total</code> (сумма, <code>decimal(15,2)</code>) и <code>payments</code> — список платежей с <code>client</code> (число) и <code>sum</code>. Валюты по алфавиту, платежи по <code>client</code>.</p>',
      starter: PAYS + '\n\n',
      solution: PAYS + `\n\nSELECT p.n.value('@cur', 'char(3)')             AS Currency,\n       p.n.value('(client)[1]', 'int')         AS ClientID,\n       p.n.value('(sum)[1]', 'decimal(15,2)')  AS Amount\nINTO #Pay\nFROM @x.nodes('/registry/pay') AS p(n);\n\nSELECT g.Currency AS currency,\n       CAST(SUM(g.Amount) AS decimal(15,2)) AS total,\n       (\n           SELECT d.ClientID AS client, d.Amount AS [sum]\n           FROM #Pay d\n           WHERE d.Currency = g.Currency\n           ORDER BY d.ClientID\n           FOR JSON PATH\n       ) AS payments\nFROM #Pay g\nGROUP BY g.Currency\nORDER BY g.Currency\nFOR JSON PATH;`,
      hint: 'Два шага: .nodes() во временную таблицу, потом GROUP BY по валюте и вложенный подзапрос с FOR JSON PATH.',
      wrong: [PAYS + ` SELECT p.n.value('@cur', 'char(3)') AS currency, p.n.value('(client)[1]', 'int') AS client, p.n.value('(sum)[1]', 'decimal(15,2)') AS [sum] FROM @x.nodes('/registry/pay') AS p(n) FOR JSON PATH;`],
      alsoOk: [PAYS + ` WITH d AS (SELECT p.n.value('@cur', 'char(3)') AS cur, p.n.value('(client)[1]', 'int') AS c, p.n.value('(sum)[1]', 'decimal(15,2)') AS s FROM @x.nodes('/registry/pay') AS p(n)) SELECT g.cur AS currency, CAST(SUM(g.s) AS decimal(15,2)) AS total, (SELECT c AS client, s AS [sum] FROM d WHERE d.cur = g.cur ORDER BY c FOR JSON PATH) AS payments FROM d g GROUP BY g.cur ORDER BY g.cur FOR JSON PATH;`],
      explain: '<p>Промежуточная таблица здесь не просто для красоты: разобранный XML нужен дважды — для итогов и для списков. Имена и порядок ключей задают псевдонимы, поэтому с другой стороной договариваются именно о них.</p>' }
  ],

  exam: [
    { id: 'ex-m26-1', pts: 2, title: 'Пакет переводов',
      text: '<p>В переменной <code>@j</code> пакет переводов. Выведите <code>No int</code> — номер, <code>LastName</code> — фамилию клиента из <code>Clients</code> (<code>NULL</code>, если клиента нет) и <code>Amount decimal(15,2)</code> — сумму. В результате должны быть <b>все</b> переводы.</p>',
      starter: TRANSFERS + '\n\n',
      solution: TRANSFERS + `\n\nSELECT t.No, c.LastName, t.Amount\nFROM OPENJSON(@j, '$.transfers') WITH (\n    No       int           '$.no',\n    ClientID int           '$.client.id',\n    Amount   decimal(15,2) '$.sum'\n) AS t\nLEFT JOIN Clients c ON c.ClientID = t.ClientID;`,
      check: { names: true },
      explain: '<p>Массив лежит не в корне, а в ключе <code>transfers</code>, поэтому путь — второй аргумент <code>OPENJSON</code>. Номер клиента вложен: <code>$.client.id</code>. <code>LEFT JOIN</code> сохраняет перевод, для которого клиента не нашлось.</p>',
      wrong: [TRANSFERS + ` SELECT t.No, c.LastName, t.Amount FROM OPENJSON(@j, '$.transfers') WITH (No int '$.no', ClientID int '$.client.id', Amount decimal(15,2) '$.sum') AS t JOIN Clients c ON c.ClientID = t.ClientID;`, TRANSFERS + ` SELECT t.No, c.LastName, t.Amount FROM OPENJSON(@j) WITH (No int '$.no', ClientID int '$.client.id', Amount decimal(15,2) '$.sum') AS t LEFT JOIN Clients c ON c.ClientID = t.ClientID;`],
      alsoOk: [TRANSFERS + ` SELECT CAST(JSON_VALUE(t.value, '$.no') AS int) AS No, (SELECT LastName FROM Clients c WHERE c.ClientID = JSON_VALUE(t.value, '$.client.id')) AS LastName, CAST(JSON_VALUE(t.value, '$.sum') AS decimal(15,2)) AS Amount FROM OPENJSON(@j, '$.transfers') t;`] },
    { id: 'ex-m26-2', pts: 2, title: 'Город и его филиалы',
      text: '<p>Для сайта нужен JSON-массив городов, где есть филиалы. В каждом объекте: <code>city</code> — город и <code>branches</code> — список филиалов с ключами <code>id</code> (<code>BranchID</code>) и <code>name</code> (<code>BranchName</code>). Города по алфавиту, филиалы по <code>BranchID</code>. Каждый город — один раз.</p>',
      solution: `SELECT c.City AS city,
       (
           SELECT b.BranchID AS id, b.BranchName AS name
           FROM Branches b
           WHERE b.City = c.City
           ORDER BY b.BranchID
           FOR JSON PATH
       ) AS branches
FROM (SELECT DISTINCT City FROM Branches) AS c
ORDER BY c.City
FOR JSON PATH;`,
      explain: '<p>Вложенный список даёт подзапрос со своим <code>FOR JSON PATH</code>. Внешний запрос должен вернуть каждый город один раз — для этого <code>DISTINCT</code> или <code>GROUP BY</code>, иначе Бишкек появится трижды.</p>',
      wrong: ['SELECT c.City AS city, (SELECT b.BranchID AS id, b.BranchName AS name FROM Branches b WHERE b.City = c.City ORDER BY b.BranchID FOR JSON PATH) AS branches FROM Branches c ORDER BY c.City FOR JSON PATH;', 'SELECT City AS city, BranchID AS [branches.id], BranchName AS [branches.name] FROM Branches ORDER BY City, BranchID FOR JSON PATH;'],
      alsoOk: ['SELECT City AS city, (SELECT BranchID AS id, BranchName AS name FROM Branches b WHERE b.City = c.City ORDER BY BranchID FOR JSON PATH) AS branches FROM Branches c GROUP BY City ORDER BY City FOR JSON PATH;'] },
    { id: 'ex-m26-3', pts: 2, title: 'Отметка в журнале заявок', write: true,
      text: '<p>В <code>dbo.WebOrders</code> (<code>OrderID</code>, <code>Body</code> — JSON) обработали заявки, у которых <code>sum</code> <b>меньше 1000</b>. Поставьте им <code>state</code> равным <code>auto</code> и допишите в конец списка <code>log</code> слово <code>approved</code>. Остальные заявки не меняйте.</p>',
      setup: `CREATE TABLE dbo.WebOrders (OrderID int PRIMARY KEY, Body nvarchar(max) NOT NULL CHECK (ISJSON(Body) = 1));\nINSERT INTO dbo.WebOrders VALUES (1, N'{"sum":950,"state":"new","log":["created"]}'), (2, N'{"sum":15000,"state":"new","log":["created"]}'), (3, N'{"sum":90,"state":"new","log":["created","called"]}');`,
      solution: `UPDATE dbo.WebOrders
SET Body = JSON_MODIFY(
             JSON_MODIFY(Body, '$.state', 'auto'),
             'append $.log', 'approved')
WHERE CAST(JSON_VALUE(Body, '$.sum') AS decimal(15,2)) < 1000;`,
      probe: [{ sql: `SELECT OrderID, JSON_VALUE(Body, '$.state') AS State, JSON_QUERY(Body, '$.log') AS LogList, JSON_VALUE(Body, '$.sum') AS OrderSum FROM dbo.WebOrders;`, msg: 'Измениться должны заявки 1 и 3' }],
      explain: '<p><code>JSON_VALUE</code> возвращает текст. Если сравнить его с текстом <code>\'1000\'</code>, то <code>\'950\' &lt; \'1000\'</code> окажется ложью: строки сравниваются по буквам. Поэтому сумму приводят к числу. Слово <code>append</code> дописывает элемент, без него весь список заменился бы одним словом.</p>',
      wrong: [`UPDATE dbo.WebOrders SET Body = JSON_MODIFY(JSON_MODIFY(Body, '$.state', 'auto'), 'append $.log', 'approved') WHERE JSON_VALUE(Body, '$.sum') < '1000';`, `UPDATE dbo.WebOrders SET Body = JSON_MODIFY(JSON_MODIFY(Body, '$.state', 'auto'), '$.log', 'approved') WHERE CAST(JSON_VALUE(Body, '$.sum') AS int) < 1000;`],
      alsoOk: [`UPDATE dbo.WebOrders SET Body = JSON_MODIFY(JSON_MODIFY(Body, 'append $.log', N'approved'), '$.state', N'auto') WHERE JSON_VALUE(Body, '$.sum') < 1000;`] },
    { id: 'ex-m26-4', pts: 2, title: 'Командировки из XML',
      text: '<p>Бухгалтерия прислала командировки в <code>@x</code>. По каждому сотруднику выведите <code>FullName</code> из <code>Employees</code>, число поездок <code>Trips</code> и всего дней <code>Days</code>.</p>',
      starter: FLIGHTS + '\n\n',
      solution: FLIGHTS + `\n\nWITH t AS (\n    SELECT p.n.value('@employee', 'int')   AS EmployeeID,\n           p.n.value('(days)[1]', 'int')   AS Days\n    FROM @x.nodes('/trips/trip') AS p(n)\n)\nSELECT e.FullName, COUNT(*) AS Trips, SUM(t.Days) AS Days\nFROM t\nJOIN Employees e ON e.EmployeeID = t.EmployeeID\nGROUP BY e.FullName;`,
      check: { names: true },
      explain: '<p><code>.nodes()</code> даёт строку на каждую поездку, <code>.value()</code> — номер сотрудника из атрибута и дни из элемента. Разобрать XML удобно в CTE: группировать прямо по методам <code>.value()</code> сервер не разрешает.</p>',
      wrong: [FLIGHTS + ` SELECT e.FullName, 1 AS Trips, @x.value('(/trips/trip/days)[1]', 'int') AS Days FROM Employees e WHERE e.EmployeeID = @x.value('(/trips/trip/@employee)[1]', 'int');`],
      alsoOk: [FLIGHTS + ` SELECT e.FullName, COUNT(*) AS Trips, SUM(t.D) AS Days FROM Employees e JOIN (SELECT p.n.value('@employee[1]', 'int') AS E, p.n.value('days[1]', 'int') AS D FROM @x.nodes('//trip') p(n)) t ON t.E = e.EmployeeID GROUP BY e.EmployeeID, e.FullName;`] }
  ]
});
})();
