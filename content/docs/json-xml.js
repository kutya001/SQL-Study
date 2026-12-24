/* Справочник: JSON, XML и обмен данными. Формат — _docs.js. Проверка: node tools/validate-docs.js json-xml */
(function () {
  'use strict';
  var F = 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/', J = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/json/',
    X = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/xml/', M = 'https://learn.microsoft.com/ru-ru/sql/t-sql/xml/';
  var ORDER = `<order id="105" date="2026-11-02">
  <client>Асанов Бакыт</client>
  <item sku="A1" qty="2" price="150.50">Чай</item>
  <item sku="B7" qty="1" price="890">Кофе</item>
</order>`;
  var EVENTS = `CREATE TABLE Events (EventID int IDENTITY(1, 1) PRIMARY KEY, Body nvarchar(max) NOT NULL CONSTRAINT CK_Events_Json CHECK (ISJSON(Body) = 1));
INSERT INTO Events (Body) VALUES
(N'{"kind":"login","client":4,"device":{"os":"Android","ver":14}}'),
(N'{"kind":"payment","client":4,"amount":1500,"tags":["qr","shop"]}'),
(N'{"kind":"payment","client":7,"amount":320.50,"tags":["card"]}');`;

  DOCS.add([
    /* ---------- JSON ---------- */
    {
      id: 'for-json-path', cat: 'json-xml', order: 1, title: 'FOR JSON PATH', aka: ['сделать JSON', 'выгрузить в JSON', 'результат запроса в JSON', 'WITHOUT_ARRAY_WRAPPER'],
      short: 'Превращает результат запроса в текст JSON',
      syntax: `SELECT столбец AS имя, столбец2 AS [папка.имя]
FROM …
FOR JSON PATH
    [, ROOT('имя')]
    [, INCLUDE_NULL_VALUES]
    [, WITHOUT_ARRAY_WRAPPER];`,
      params: [
        ['[папка.имя]', 'точка в псевдониме создаёт вложенный объект'],
        ["ROOT('имя')", 'обернуть всё в объект с одним ключом'],
        ['INCLUDE_NULL_VALUES', 'выводить <code>null</code>. Без параметра пустые поля пропускаются'],
        ['WITHOUT_ARRAY_WRAPPER', 'убрать квадратные скобки — для одной строки']
      ],
      body: '<p>Каждая строка становится объектом, а весь результат — массивом. Имена ключей — псевдонимы столбцов: называйте их так, как ждёт программа.</p><p>Вложенный список получают подзапросом со своим <code>FOR JSON PATH</code>.</p>',
      examples: [
        { h: 'Вложенный объект и вложенный список',
          sql: `SELECT c.ClientID AS id,
       c.LastName AS [name.last],
       c.FirstName AS [name.first],
       (SELECT a.AccountNumber AS number, a.Currency AS currency, a.Balance AS balance
        FROM Accounts a
        WHERE a.ClientID = c.ClientID
        FOR JSON PATH) AS accounts
FROM Clients c
WHERE c.ClientID IN (1, 2)
FOR JSON PATH, ROOT('clients');` },
        { h: 'Один объект без скобок',
          sql: `SELECT ClientID AS id, LastName AS lastName, Email AS email
FROM Clients
WHERE ClientID = 1
FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES;` }
      ],
      tips: ['Длинный результат SSMS показывает кусками по 2033 символа. Чтобы получить целиком, запишите в переменную: <code>DECLARE @j nvarchar(max) = (SELECT … FOR JSON PATH)</code>.', 'Готовый JSON, вставленный как обычный текст, превратится в строку с косыми чертами. Оберните его в <code>JSON_QUERY</code>.'],
      see: ['for-json-auto', 'json-query', 'openjson', 'json-object'], lesson: 'm26l2', since: '2016',
      link: J + 'format-query-results-as-json-with-for-json-sql-server'
    },
    {
      id: 'for-json-auto', cat: 'json-xml', order: 2, title: 'FOR JSON AUTO', aka: ['автоматический JSON', 'вложенность по JOIN'],
      short: 'JSON, вложенность которого сервер определяет сам — по порядку таблиц',
      syntax: `SELECT … FROM таблица1 JOIN таблица2 …
FOR JSON AUTO [, ROOT('имя')] [, INCLUDE_NULL_VALUES] [, WITHOUT_ARRAY_WRAPPER];`,
      body: '<p>Столбцы второй таблицы попадают во вложенный массив с именем её псевдонима. Удобно для быстрой пробы. Для обмена с программой берите <code>PATH</code>: там вид ответа задаёте вы, и он не изменится от перестановки столбцов.</p>',
      examples: [
        { h: 'Счета внутри клиента',
          sql: `SELECT client.ClientID, client.LastName, accounts.AccountID, accounts.Currency
FROM Clients AS client
JOIN Accounts AS accounts ON accounts.ClientID = client.ClientID
WHERE client.ClientID IN (2, 4)
ORDER BY client.ClientID
FOR JSON AUTO;` },
        { h: 'Одна таблица',
          sql: `SELECT TOP (2) BranchID, BranchName, City
FROM Branches
ORDER BY BranchID
FOR JSON AUTO, ROOT('branches');` }
      ],
      tips: ['Сортируйте по главной таблице: иначе один клиент может появиться в ответе несколько раз.'],
      see: ['for-json-path'], lesson: 'm26l2', since: '2016',
      link: J + 'format-json-output-automatically-with-auto-mode-sql-server'
    },
    {
      id: 'openjson', cat: 'json-xml', order: 3, title: 'OPENJSON', aka: ['прочитать JSON', 'JSON в таблицу', 'разобрать массив', 'загрузить JSON'],
      short: 'Превращает текст JSON в строки и столбцы',
      syntax: `SELECT *
FROM OPENJSON(@json [, 'путь'])
WITH (
    столбец тип ['$.путь'],
    вложенное nvarchar(max) '$.путь' AS JSON
);`,
      params: [
        ["'путь'", 'какую часть разбирать: например, <code>\'$.items\'</code>'],
        ['WITH', 'описание столбцов. Без него вернутся три столбца: key, value, type'],
        ['AS JSON', 'взять кусок JSON как есть. Тип столбца — только <code>nvarchar(max)</code>'],
        ['type', '0 — null, 1 — строка, 2 — число, 3 — true/false, 4 — массив, 5 — объект']
      ],
      body: '<p>Массив даёт по строке на элемент, объект — одну строку. Имена ключей чувствительны к регистру: <code>$.Id</code> и <code>$.id</code> — разные.</p><p>Не нашли ключ — будет <code>NULL</code>, а с <code>strict</code> в начале пути — ошибка. Базе нужен уровень совместимости от 130, иначе ошибка 208.</p>',
      examples: [
        { h: 'Массив в таблицу',
          sql: `DECLARE @json nvarchar(max) = N'[
  {"id": 1, "name": "Асан", "born": "1990-05-01", "address": {"city": "Ош"}},
  {"id": 2, "name": "Анна", "address": {"city": "Каракол"}}
]';

SELECT *
FROM OPENJSON(@json) WITH (
    ClientID int           '$.id',
    Name     nvarchar(50)  '$.name',
    Born     date          '$.born',
    City     nvarchar(50)  '$.address.city'
);` },
        { h: 'Массив внутри объекта: заказ и строки',
          sql: `DECLARE @json nvarchar(max) = N'{"order": 105, "items": [
  {"sku": "A1", "qty": 2, "price": 150.5}, {"sku": "B7", "qty": 1, "price": 890}]}';

SELECT o.OrderID, i.Sku, i.Qty, i.Qty * i.Price AS Total
FROM OPENJSON(@json) WITH (OrderID int '$.order', Items nvarchar(max) '$.items' AS JSON) AS o
CROSS APPLY OPENJSON(o.Items) WITH (Sku varchar(10) '$.sku', Qty int '$.qty', Price decimal(10, 2) '$.price') AS i;` },
        { h: 'Что вообще внутри',
          sql: `SELECT [key], value, type
FROM OPENJSON(N'{"id": 5, "vip": true, "phone": null, "tags": ["a", "b"]}');` }
      ],
      tips: ['Загрузка: <code>INSERT INTO … SELECT … FROM OPENJSON(@json) WITH (…)</code>.', 'Список номеров из программы удобно передать как <code>\'[1,5,9]\'</code>: <code>WHERE ClientID IN (SELECT value FROM OPENJSON(@ids))</code>.'],
      see: ['json-value', 'json-path', 'for-json-path', 'table-valued-parameters', 'apply-function', 'err-208'], lesson: 'm26l1', since: '2016',
      link: F + 'openjson-transact-sql'
    },
    {
      id: 'json-value', cat: 'json-xml', order: 4, title: 'JSON_VALUE', aka: ['достать значение из JSON', 'поле JSON', 'прочитать ключ'],
      short: 'Достаёт из JSON одно значение: текст, число или признак',
      syntax: `JSON_VALUE(json, 'путь')
JSON_VALUE(json, 'путь' RETURNING тип)      -- с версии 2025`,
      params: [
        ['путь', '<code>\'$.device.os\'</code>, <code>\'$.tags[0]\'</code>. Счёт в массиве — с нуля']
      ],
      body: '<p>Возвращает <code>nvarchar(4000)</code>: число тоже придёт текстом, поэтому для сравнений и сумм делайте <code>CAST</code>. Значение длиннее 4000 символов даст <code>NULL</code> — берите <code>OPENJSON</code>.</p><p>Если по пути лежит объект или массив, тоже будет <code>NULL</code>: для них есть <code>JSON_QUERY</code>.</p>',
      examples: [
        { h: 'Поля и условие по JSON', setup: EVENTS,
          sql: `SELECT EventID,
       JSON_VALUE(Body, '$.kind') AS Kind,
       JSON_VALUE(Body, '$.device.os') AS Os,
       CAST(JSON_VALUE(Body, '$.amount') AS decimal(10, 2)) AS Amount
FROM Events
WHERE JSON_VALUE(Body, '$.client') = '4';` },
        { h: 'Ключ с пробелом и ошибка в пути',
          sql: `DECLARE @j nvarchar(max) = N'{"Дата платежа": "2026-11-02", "sum": 100}';

SELECT JSON_VALUE(@j, '$."Дата платежа"') AS PayDate,
       JSON_VALUE(@j, '$.Sum') AS WrongCase;`,
          note: 'Ключ <code>Sum</code> с большой буквы не найден: регистр важен.' }
      ],
      tips: ['Часто ищете по одному полю — сделайте вычисляемый столбец и индекс на нём.'],
      see: ['json-query', 'json-path', 'json-index', 'openjson'], lesson: 'm26l1', since: '2016',
      link: F + 'json-value-transact-sql'
    },
    {
      id: 'json-query', cat: 'json-xml', order: 5, title: 'JSON_QUERY', aka: ['достать объект из JSON', 'вложенный JSON', 'кусок JSON'],
      short: 'Достаёт из JSON объект или массив целиком',
      syntax: `JSON_QUERY(json [, 'путь'])`,
      body: '<table><tr><th>По пути лежит</th><th>JSON_VALUE</th><th>JSON_QUERY</th></tr><tr><td>текст, число, true</td><td>значение</td><td>NULL</td></tr><tr><td>объект, массив</td><td>NULL</td><td>кусок JSON</td></tr></table><p>Второе применение — сказать «это уже JSON»: без <code>JSON_QUERY</code> функции <code>FOR JSON</code> и <code>JSON_MODIFY</code> вставят текст как обычную строку с косыми чертами.</p>',
      examples: [
        { h: 'Массив и объект', setup: EVENTS,
          sql: `SELECT EventID, JSON_QUERY(Body, '$.tags') AS Tags, JSON_QUERY(Body, '$.device') AS Device
FROM Events;` },
        { h: 'Готовый JSON внутри FOR JSON',
          sql: `DECLARE @tags nvarchar(50) = N'["vip","office"]';

SELECT 1 AS id, @tags AS asText, JSON_QUERY(@tags) AS asJson
FOR JSON PATH, WITHOUT_ARRAY_WRAPPER;` }
      ],
      see: ['json-value', 'json-modify', 'for-json-path'], lesson: 'm26l1', since: '2016',
      link: F + 'json-query-transact-sql'
    },
    {
      id: 'json-modify', cat: 'json-xml', order: 6, title: 'JSON_MODIFY', aka: ['изменить JSON', 'добавить ключ', 'удалить ключ', 'append'],
      short: 'Меняет, добавляет или удаляет значение внутри JSON',
      syntax: `JSON_MODIFY(json, '[append] [lax | strict] $.путь', новое_значение)`,
      params: [
        ['ключ есть', 'значение заменится'],
        ['ключа нет', 'добавится. Со <code>strict</code> — ошибка'],
        ['NULL', 'ключ удалится. Чтобы записать именно <code>null</code>, пишите <code>strict</code>'],
        ['append', 'дописать в конец массива']
      ],
      body: '<p>Функция возвращает новый текст, а сам столбец не меняет: нужен <code>UPDATE</code>. За один вызов — одно изменение; несколько вкладывают друг в друга.</p>',
      examples: [
        { h: 'Все виды изменений',
          sql: `DECLARE @j nvarchar(max) = N'{"name":"Асан","phone":"111","tags":["new"]}';

SELECT JSON_MODIFY(@j, '$.phone', '222') AS Changed,
       JSON_MODIFY(@j, '$.city', N'Ош') AS Added,
       JSON_MODIFY(@j, '$.phone', NULL) AS Removed,
       JSON_MODIFY(@j, 'append $.tags', 'vip') AS Appended,
       JSON_MODIFY(@j, '$.address', JSON_QUERY(N'{"zip":"720000"}')) AS WithObject;` },
        { h: 'Изменить в таблице', write: true, setup: EVENTS,
          sql: `UPDATE Events
SET Body = JSON_MODIFY(JSON_MODIFY(Body, '$.checked', CAST(1 AS bit)), '$.amount', NULL)
WHERE JSON_VALUE(Body, '$.kind') = 'payment';

SELECT * FROM Events;` }
      ],
      tips: ['Число передавайте числом, а признак — типом <code>bit</code>: текст попадёт в кавычки.', 'Переименовать ключ одной командой нельзя: добавьте новый и удалите старый.'],
      see: ['json-query', 'json-value', 'type-json'], lesson: 'm26l2', since: '2016',
      link: F + 'json-modify-transact-sql'
    },
    {
      id: 'isjson', cat: 'json-xml', order: 7, title: 'ISJSON', aka: ['проверить JSON', 'правильный ли JSON', 'JSON_PATH_EXISTS'],
      short: 'Проверяет, правильный ли это JSON',
      syntax: `ISJSON(текст)
ISJSON(текст, VALUE | ARRAY | OBJECT | SCALAR)      -- с версии 2022

JSON_PATH_EXISTS(json, 'путь')                      -- с версии 2022`,
      params: [
        ['1, 0, NULL', 'правильный, неправильный, на входе NULL'],
        ['без второго параметра', 'на верхнем уровне должен быть объект или массив']
      ],
      body: '<p><code>JSON_VALUE</code> и другие функции на испорченном тексте останавливают весь запрос с ошибкой 13609. Поэтому чужие данные сначала проверяют, а столбец с JSON защищают через <code>CHECK</code>.</p>',
      examples: [
        { h: 'Проверка перед чтением',
          sql: `SELECT t.Txt, ISJSON(t.Txt) AS IsOk,
       CASE WHEN ISJSON(t.Txt) = 1 THEN JSON_VALUE(t.Txt, '$.id') END AS Id
FROM (VALUES (N'{"id": 1}'), (N'{id: 2}'), (N'просто текст'), (NULL)) AS t (Txt);`,
          note: 'Во второй строке ключ без кавычек — в JSON так нельзя.' },
        { h: 'Не пустить испорченный JSON в таблицу', write: true, expectError: true, setup: EVENTS,
          sql: `INSERT INTO Events (Body) VALUES (N'{"kind": "login"');` }
      ],
      see: ['json-value', 'openjson', 'check-constraint', 'type-json'], lesson: 'm26l1', since: '2016',
      link: F + 'isjson-transact-sql'
    },
    {
      id: 'json-object', cat: 'json-xml', order: 8, title: 'JSON_OBJECT и JSON_ARRAY', aka: ['собрать объект JSON', 'собрать массив', 'создать JSON в строке'],
      short: 'Собирают JSON из значений прямо в строке запроса',
      syntax: `JSON_OBJECT('ключ': значение, … [NULL ON NULL | ABSENT ON NULL])
JSON_ARRAY(значение, … [NULL ON NULL | ABSENT ON NULL])`,
      params: [
        ['NULL ON NULL', 'писать <code>null</code>. Для объекта — по умолчанию'],
        ['ABSENT ON NULL', 'пропустить. Для массива — по умолчанию']
      ],
      body: '<p>В отличие от <code>FOR JSON</code>, работает для каждой строки отдельно: удобно для журнала или когда JSON — лишь один из столбцов. Можно вкладывать друг в друга.</p>',
      examples: [
        { h: 'JSON рядом с обычными столбцами',
          sql: `SELECT ClientID,
       JSON_OBJECT('name': CONCAT(LastName, N' ', FirstName), 'city': City, 'email': Email ABSENT ON NULL) AS Card,
       JSON_ARRAY(ClientID, City, Email) AS Arr
FROM Clients
WHERE ClientID IN (3, 4);` },
        { h: 'Записать событие в журнал', write: true,
          setup: `CREATE TABLE AuditLog (LogID int IDENTITY(1, 1) PRIMARY KEY, Details nvarchar(max) NOT NULL);`,
          sql: `DECLARE @ClientID int = 5, @Old varchar(20), @New varchar(20) = '+996555777888';
SELECT @Old = Phone FROM Clients WHERE ClientID = @ClientID;

UPDATE Clients SET Phone = @New WHERE ClientID = @ClientID;
INSERT INTO AuditLog (Details)
VALUES (JSON_OBJECT('action': 'phone', 'client': @ClientID, 'old': @Old, 'new': @New));

SELECT Details FROM AuditLog;` }
      ],
      see: ['json-agg', 'for-json-path', 'json-modify'], lesson: 'm26l2', since: '2022',
      link: F + 'json-object-transact-sql'
    },
    {
      id: 'json-agg', cat: 'json-xml', order: 9, title: 'JSON_ARRAYAGG и JSON_OBJECTAGG', aka: ['собрать группу в JSON', 'JSON из группы строк'],
      short: 'Собирают группу строк в массив или объект JSON',
      syntax: `JSON_ARRAYAGG(значение [ORDER BY …] [NULL ON NULL | ABSENT ON NULL])
JSON_OBJECTAGG(ключ: значение [NULL ON NULL | ABSENT ON NULL])`,
      body: '<p>То же, что <code>STRING_AGG</code>, но с правильными кавычками и экранированием. На версиях раньше 2025 пользуются подзапросом с <code>FOR JSON PATH</code>.</p>',
      examples: [
        { h: 'Филиалы города одной строкой',
          sql: `SELECT City,
       JSON_ARRAYAGG(BranchName ORDER BY BranchID) AS Branches,
       JSON_OBJECTAGG(BranchID: BranchName) AS ById
FROM Branches
GROUP BY City;` },
        { h: 'То же на версиях до 2025',
          sql: `SELECT b.City,
       (SELECT x.BranchName AS name FROM Branches x WHERE x.City = b.City ORDER BY x.BranchID FOR JSON PATH) AS Branches
FROM Branches b
GROUP BY b.City;`,
          note: 'Здесь получаются объекты <code>{"name": …}</code>, а не просто строки.' }
      ],
      see: ['json-object', 'list-in-string', 'for-json-path'], lesson: 'm26l2', since: '2025',
      link: F + 'json-arrayagg-transact-sql'
    },
    {
      id: 'json-path', cat: 'json-xml', order: 10, title: 'Пути JSON: $, lax, strict', aka: ['json path', '$.', 'элемент массива', 'строгий режим'],
      short: 'Как записать, где внутри JSON лежит нужное значение',
      body: '<table><tr><th>Путь</th><th>Что находит</th></tr><tr><td><code>$</code></td><td>весь документ</td></tr><tr><td><code>$.name</code></td><td>ключ name</td></tr><tr><td><code>$.address.city</code></td><td>ключ внутри вложенного объекта</td></tr><tr><td><code>$.items[0]</code></td><td>первый элемент массива</td></tr><tr><td><code>$.items[0].price</code></td><td>поле первого элемента</td></tr><tr><td><code>$."имя с пробелом"</code></td><td>ключ с пробелом, точкой или дефисом. Русские имена тоже берите в кавычки</td></tr><tr><td><code>$.items[*]</code></td><td>все элементы. С версии 2025, только для типа <code>json</code></td></tr></table><p><b>lax</b> (по умолчанию): пути нет — <code>NULL</code>. <b>strict</b>: пути нет — ошибка 13608. Слово пишут перед путём: <code>\'strict $.name\'</code>.</p><p>Имена ключей чувствительны к регистру при любых правилах сравнения в базе.</p>',
      examples: [
        { h: 'Разные пути',
          sql: `DECLARE @j nvarchar(max) = N'{"client": {"full name": "Ким Анна"}, "items": [{"sku": "A1"}, {"sku": "B7"}]}';

SELECT JSON_VALUE(@j, '$.client."full name"') AS Name,
       JSON_VALUE(@j, '$.items[1].sku') AS SecondSku,
       JSON_VALUE(@j, '$.items[9].sku') AS NoSuchItem;` },
        { h: 'Строгий режим', expectError: true,
          sql: `SELECT JSON_VALUE(N'{"id": 1}', 'strict $.name') AS Name;` }
      ],
      tips: ['Обязательные поля при загрузке читайте со <code>strict</code>: лучше ошибка сразу, чем тихий <code>NULL</code> в отчёте.'],
      see: ['json-value', 'openjson', 'json-modify'], lesson: 'm26l1', since: '2016',
      link: J + 'json-path-expressions-sql-server'
    },
    {
      id: 'json-index', cat: 'json-xml', order: 11, title: 'Индекс по JSON', aka: ['ускорить поиск в JSON', 'CREATE JSON INDEX', 'вычисляемый столбец JSON'],
      short: 'Как быстро искать по полю внутри JSON',
      syntax: `-- любая версия с 2016: вычисляемый столбец и обычный индекс
ALTER TABLE таблица ADD Поле AS (CAST(JSON_VALUE(Body, '$.поле') AS nvarchar(50)));
CREATE INDEX имя ON таблица (Поле);

-- с версии 2025: столбец типа json
CREATE JSON INDEX имя ON таблица (столбец_json) [FOR ('$.поле1', '$.поле2')];`,
      body: '<p>Без индекса сервер разбирает JSON каждой строки при каждом запросе. <code>CAST</code> нужен, чтобы ключ индекса был коротким: сам <code>JSON_VALUE</code> возвращает <code>nvarchar(4000)</code>, а предел ключа — 1700 байт.</p><p>Для индекса <code>JSON INDEX</code> таблице нужен кластеризованный первичный ключ.</p>',
      examples: [
        { h: 'Вычисляемый столбец с индексом', write: true, setup: EVENTS,
          sql: `ALTER TABLE Events ADD Kind AS (CAST(JSON_VALUE(Body, '$.kind') AS nvarchar(30)));
GO
CREATE INDEX IX_Events_Kind ON Events (Kind);

SELECT EventID, Kind, JSON_VALUE(Body, '$.amount') AS Amount
FROM Events
WHERE Kind = N'payment';` },
        { h: 'Новый вид индекса', noRun: true,
          sql: `CREATE TABLE dbo.EventsNew (EventID int NOT NULL PRIMARY KEY CLUSTERED, Body json NOT NULL);
CREATE JSON INDEX JI_EventsNew ON dbo.EventsNew (Body) FOR ('$.kind', '$.client');` }
      ],
      tips: ['Поле, по которому ищут, соединяют и считают, лучше сразу сделать обычным столбцом. JSON хорош для редкого и разного.'],
      see: ['computed-column-index', 'json-value', 'type-json'], lesson: 'm26l1', since: '2016',
      link: J + 'index-json-data'
    },
    /* ---------- FOR XML ---------- */
    {
      id: 'for-xml-path', cat: 'json-xml', order: 13, title: 'FOR XML PATH', aka: ['сделать XML', 'выгрузить в XML', 'отчёт в XML'],
      short: 'Превращает результат запроса в XML, вид которого задаёте вы',
      syntax: `SELECT столбец AS '@атрибут', столбец2 AS 'элемент/вложенный'
FROM …
FOR XML PATH('строка') [, ROOT('корень')] [, TYPE] [, ELEMENTS XSINIL];`,
      params: [
        ["'@имя'", 'атрибут. Атрибуты пишут раньше элементов'],
        ["'a/b'", 'элемент b внутри a'],
        ["'text()', '*'", 'текст самого элемента, без тега'],
        ["PATH('строка')", 'имя элемента для каждой строки. По умолчанию row, пустая строка — без элемента'],
        ['TYPE', 'вернуть тип <code>xml</code>, а не текст. Обязателен для вложенных запросов'],
        ['ELEMENTS XSINIL', 'показывать пустые значения. Без него <code>NULL</code> пропускается']
      ],
      body: '<p>Самый удобный из режимов <code>FOR XML</code>: подходит почти для любого формата, которого требует банк или госорган.</p>',
      examples: [
        { h: 'Счета клиента: атрибуты и вложенность',
          sql: `SELECT c.ClientID AS '@id',
       c.LastName AS 'name/last',
       c.FirstName AS 'name/first',
       (SELECT a.Currency AS '@currency', a.Balance AS 'text()'
        FROM Accounts a WHERE a.ClientID = c.ClientID
        FOR XML PATH('account'), TYPE) AS accounts
FROM Clients c
WHERE c.ClientID IN (1, 2)
FOR XML PATH('client'), ROOT('clients');` },
        { h: 'Старый способ склеить строки',
          sql: `SELECT STUFF((SELECT N', ' + BranchName
              FROM Branches WHERE City = N'Бишкек' ORDER BY BranchID
              FOR XML PATH(''), TYPE).value('.', 'nvarchar(max)'), 1, 2, N'') AS List;`,
          note: 'Так делали до версии 2017. Сейчас для этого есть <code>STRING_AGG</code>.' }
      ],
      see: ['for-xml-raw', 'for-xml-auto', 'xml-value', 'list-in-string'], lesson: 'm26l3',
      link: X + 'use-path-mode-with-for-xml'
    },
    {
      id: 'for-xml-raw', cat: 'json-xml', order: 14, title: 'FOR XML RAW', aka: ['простой XML', 'строка в атрибутах', 'ELEMENTS'],
      short: 'Каждая строка результата — один элемент, столбцы — атрибуты',
      syntax: `SELECT … FOR XML RAW [('имя')] [, ROOT('корень')] [, ELEMENTS] [, TYPE];`,
      params: [
        ["('имя')", 'имя элемента. По умолчанию row'],
        ['ELEMENTS', 'столбцы станут вложенными элементами, а не атрибутами']
      ],
      examples: [
        { h: 'Атрибутами',
          sql: `SELECT BranchID, BranchName, City
FROM Branches
WHERE BranchID <= 3
FOR XML RAW('branch'), ROOT('branches');` },
        { h: 'Элементами',
          sql: `SELECT BranchID, City
FROM Branches
WHERE BranchID <= 2
FOR XML RAW('branch'), ROOT('branches'), ELEMENTS;` }
      ],
      see: ['for-xml-path', 'for-xml-auto'], lesson: 'm26l3',
      link: X + 'use-raw-mode-with-for-xml'
    },
    {
      id: 'for-xml-auto', cat: 'json-xml', order: 15, title: 'FOR XML AUTO', aka: ['XML с вложенностью', 'автоматический XML'],
      short: 'XML с вложенностью по порядку таблиц в SELECT',
      syntax: `SELECT … FROM таблица1 JOIN таблица2 …
FOR XML AUTO [, ELEMENTS] [, ROOT('корень')] [, TYPE];`,
      body: '<p>Имена элементов — псевдонимы таблиц. Вложенность определяется тем, в каком порядке столбцы таблиц стоят в <code>SELECT</code>. Нужен точный формат — берите <code>PATH</code>.</p>',
      examples: [
        { h: 'Операции внутри счёта',
          sql: `SELECT acc.AccountID, acc.Currency, op.TransDate, op.Amount
FROM Accounts AS acc
JOIN Transactions AS op ON op.AccountID = acc.AccountID
WHERE acc.AccountID = 1001 AND op.TransDate >= '20260901'
ORDER BY acc.AccountID, op.TransDate
FOR XML AUTO, ROOT('statement');` },
        { h: 'Элементами и с корнем',
          sql: `SELECT branch.BranchID, branch.City, emp.FullName, emp.Position
FROM Branches AS branch
JOIN Employees AS emp ON emp.BranchID = branch.BranchID
WHERE branch.BranchID IN (5, 6)
ORDER BY branch.BranchID
FOR XML AUTO, ELEMENTS, ROOT('staff');` }
      ],
      see: ['for-xml-path', 'for-xml-raw', 'for-json-auto'], lesson: 'm26l3',
      link: X + 'use-auto-mode-with-for-xml'
    },
    /* ---------- Чтение XML ---------- */
    {
      id: 'xml-type', cat: 'json-xml', order: 16, title: 'Методы xml: value, query, exist, nodes, modify', aka: ['хранить XML', 'методы xml', 'XQuery', 'XML в столбце'],
      short: 'Как прочитать и изменить XML, который лежит в столбце или переменной',
      syntax: `DECLARE @x xml = N'<…>';
столбец xml [NULL | NOT NULL]

@x.value('путь', 'тип')   @x.query('путь')   @x.exist('путь')
@x.nodes('путь') AS t(c)   SET @x.modify('…')`,
      params: [
        ['.value()', 'одно значение нужного типа'],
        ['.query()', 'кусок XML'],
        ['.exist()', '1 — есть такой узел, 0 — нет'],
        ['.nodes()', 'разложить повторяющиеся элементы в строки'],
        ['.modify()', 'изменить: insert, delete, replace value of']
      ],
      body: '<p>При записи XML проверяется: незакрытый тег даёт ошибку. Хранится до 2 гигабайт, лишние пробелы не сохраняются. Имена методов пишут строчными буквами.</p><p>Путь (XPath) различает регистр: <code>/Order</code> и <code>/order</code> — разное. Атрибут — с <code>@</code>.</p><p>Русский XML с заголовком <code>encoding="utf-8"</code> нельзя присвоить строкой с N: сервер пожалуется на кодировку. Уберите заголовок или читайте файл как двоичные данные.</p>',
      examples: [
        { h: 'Все методы сразу',
          sql: `DECLARE @x xml = N'${ORDER}';

SELECT @x.value('(/order/@id)[1]', 'int') AS OrderID,
       @x.value('(/order/client)[1]', 'nvarchar(100)') AS Client,
       @x.query('/order/item[1]') AS FirstItem,
       @x.exist('/order/item[@sku="B7"]') AS HasB7;` },
        { h: 'Изменить документ', noRun: true,
          sql: `DECLARE @x xml = N'<order id="105"><item sku="A1" qty="2"/></order>';

SET @x.modify('replace value of (/order/item/@qty)[1] with "5"');
SET @x.modify('insert <item sku="C3" qty="1"/> as last into (/order)[1]');
SET @x.modify('delete /order/item[@sku="A1"]');

SELECT @x;` }
      ],
      see: ['xml-value', 'xml-nodes', 'xml-query', 'xml-exist', 'for-xml-path'], lesson: 'm26l3',
      link: M + 'xml-data-type-methods'
    },
    {
      id: 'xml-value', cat: 'json-xml', order: 17, title: '.value()', aka: ['достать значение из XML', 'атрибут XML', 'прочитать элемент'],
      short: 'Достаёт из XML одно значение и превращает в нужный тип',
      syntax: `xml.value('(путь)[1]', 'тип')`,
      params: [
        ['(путь)[1]', 'скобки и <code>[1]</code> обязательны: метод требует доказательства, что значение одно. Без них — ошибка 2389'],
        ["'тип'", 'любой, кроме <code>xml</code> и устаревших <code>text</code>, <code>image</code>']
      ],
      examples: [
        { h: 'Атрибут, элемент, сумма',
          sql: `DECLARE @x xml = N'${ORDER}';

SELECT @x.value('(/order/@date)[1]', 'date') AS OrderDate,
       @x.value('(/order/item/text())[1]', 'nvarchar(50)') AS FirstItem,
       @x.value('sum(/order/item/@qty)', 'int') AS TotalQty,
       @x.value('(/order/comment)[1]', 'nvarchar(50)') AS NoSuchElement;`,
          note: 'Элемента <code>comment</code> нет — получился <code>NULL</code>.' },
        { h: 'Значение из столбца таблицы',
          setup: `CREATE TABLE Docs (DocID int PRIMARY KEY, Body xml NOT NULL);
INSERT INTO Docs VALUES (1, N'<doc type="invoice"><sum currency="KGS">1500.00</sum></doc>'), (2, N'<doc type="act"/>');`,
          sql: `SELECT DocID,
       Body.value('(/doc/@type)[1]', 'varchar(20)') AS DocType,
       Body.value('(/doc/sum)[1]', 'decimal(18, 2)') AS Total,
       Body.value('(/doc/sum/@currency)[1]', 'char(3)') AS Currency
FROM Docs;` }
      ],
      tips: ['<code>/text()</code> в конце пути читает быстрее, чем элемент целиком.'],
      see: ['xml-nodes', 'xml-type', 'json-value'], lesson: 'm26l3',
      link: M + 'value-method-xml-data-type'
    },
    {
      id: 'xml-nodes', cat: 'json-xml', order: 18, title: '.nodes()', aka: ['XML в таблицу', 'разобрать XML', 'строки из XML', 'загрузить XML'],
      short: 'Превращает повторяющиеся элементы XML в строки таблицы',
      syntax: `SELECT t.c.value('@атрибут', 'тип'), t.c.value('(элемент)[1]', 'тип')
FROM @x.nodes('/корень/строка') AS t(c);

-- из столбца таблицы
FROM таблица CROSS APPLY таблица.столбец.nodes('/…') AS t(c)`,
      params: [
        ['t(c)', 'псевдоним таблицы и её единственного столбца. Пишут оба'],
        ["'@атрибут'", 'путь считается от найденного элемента, поэтому без косой черты в начале'],
        ["'.'", 'сам элемент']
      ],
      examples: [
        { h: 'Строки заказа',
          sql: `DECLARE @x xml = N'${ORDER}';

SELECT t.c.value('../@id', 'int') AS OrderID,
       t.c.value('@sku', 'varchar(10)') AS Sku,
       t.c.value('.', 'nvarchar(50)') AS Title,
       t.c.value('@qty', 'int') * t.c.value('@price', 'decimal(10, 2)') AS Total
FROM @x.nodes('/order/item') AS t(c);` },
        { h: 'Курсы НБКР: XML с датой и запятой в числе',
          sql: `DECLARE @x xml = N'<CurrencyRates Date="02.11.2026">
  <Currency ISOCode="USD"><Nominal>1</Nominal><Value>87,4500</Value></Currency>
  <Currency ISOCode="KZT"><Nominal>100</Nominal><Value>16,8000</Value></Currency>
</CurrencyRates>';

SELECT CONVERT(date, @x.value('(/CurrencyRates/@Date)[1]', 'varchar(10)'), 104) AS RateDate,
       t.c.value('@ISOCode', 'char(3)') AS Currency,
       CAST(REPLACE(t.c.value('(Value)[1]', 'varchar(20)'), ',', '.') AS decimal(10, 4))
         / t.c.value('(Nominal)[1]', 'int') AS Rate
FROM @x.nodes('/CurrencyRates/Currency') AS t(c);` }
      ],
      tips: ['Пустой результат чаще всего значит, что в XML есть пространство имён (<code>xmlns="…"</code>), а в пути его нет.'],
      see: ['xml-value', 'xml-namespaces', 'openjson', 'apply-function'], lesson: 'm26l3',
      link: M + 'nodes-method-xml-data-type'
    },
    {
      id: 'xml-query', cat: 'json-xml', order: 19, title: '.query()', aka: ['кусок XML', 'XQuery', 'FLWOR', 'выбрать элементы XML'],
      short: 'Возвращает часть XML или собирает из него новый',
      syntax: `xml.query('путь')
xml.query('for $i in путь where условие order by … return <элемент>{…}</элемент>')`,
      body: '<p>Возвращает всегда тип <code>xml</code>. Если ничего не нашлось — пустой XML, а не <code>NULL</code>. В фигурных скобках — выражение, <code>data($i)</code> — значение без тега.</p>',
      examples: [
        { h: 'Отобрать и собрать заново',
          sql: `DECLARE @x xml = N'${ORDER}';

SELECT @x.query('/order/item[@price > 200]') AS Expensive,
       @x.query('for $i in /order/item order by $i/@sku descending return <sku>{data($i/@sku)}</sku>') AS SkuList;` },
        { h: 'Посчитать прямо в пути',
          sql: `DECLARE @x xml = N'${ORDER}';

SELECT @x.query('<summary items="{count(/order/item)}" qty="{sum(/order/item/@qty)}"/>') AS Summary,
       @x.query('/order/item[last()]') AS LastItem;` }
      ],
      see: ['xml-value', 'xml-exist', 'xml-type'], lesson: 'm26l3',
      link: M + 'query-method-xml-data-type'
    },
    {
      id: 'xml-exist', cat: 'json-xml', order: 20, title: '.exist()', aka: ['есть ли элемент в XML', 'условие по XML', 'проверка узла'],
      short: 'Проверяет, есть ли в XML такой узел',
      syntax: `WHERE столбец.exist('путь[условие]') = 1`,
      params: [
        ['1, 0, NULL', 'нашлось, не нашлось, в столбце NULL'],
        ['sql:variable("@x")', 'подставить переменную T-SQL внутрь пути'],
        ['sql:column("t.c")', 'подставить столбец']
      ],
      body: '<p>Работает быстрее, чем сравнивать результат <code>.value()</code>, и умеет пользоваться XML-индексом. Условие ставьте в квадратные скобки: <code>[@id = 5]</code>.</p>',
      examples: [
        { h: 'Отобрать документы',
          setup: `CREATE TABLE Orders (OrderID int PRIMARY KEY, Doc xml NOT NULL);
INSERT INTO Orders VALUES (1, N'<order><item sku="A1"/><item sku="B7"/></order>'), (2, N'<order><item sku="C3"/></order>');`,
          sql: `SELECT OrderID
FROM Orders
WHERE Doc.exist('/order/item[@sku="B7"]') = 1;` },
        { h: 'Переменная внутри пути',
          sql: `DECLARE @x xml = N'${ORDER}', @sku varchar(10) = 'A1';

SELECT @x.exist('/order/item[@sku = sql:variable("@sku")]') AS HasSku,
       @x.exist('/order/item[@price > 1000]') AS HasExpensive;` }
      ],
      see: ['xml-value', 'xml-query', 'xml-nodes'], lesson: 'm26l3',
      link: M + 'exist-method-xml-data-type'
    },
    {
      id: 'xml-namespaces', cat: 'json-xml', order: 21, title: 'WITH XMLNAMESPACES', aka: ['пространство имён', 'xmlns', 'XML не читается', 'DEFAULT namespace'],
      short: 'Объявляет пространства имён XML для запроса',
      syntax: `WITH XMLNAMESPACES ('адрес' AS префикс, DEFAULT 'адрес')
SELECT …`,
      params: [
        ['DEFAULT', 'пространство для имён без префикса'],
        ['префикс', 'любой: важно совпадение адреса, а не буквы']
      ],
      body: '<p>Самая частая причина «путь правильный, а результат <code>NULL</code>»: у корня документа есть <code>xmlns="…"</code>. Тогда все элементы принадлежат этому пространству, и путь без него ничего не найдёт. На атрибуты без префикса это не распространяется.</p><p>Перед <code>WITH</code> ставят точку с запятой, как и перед CTE. Действует на одну команду.</p>',
      examples: [
        { h: 'Без объявления и с ним',
          sql: `DECLARE @x xml = N'<rates xmlns="urn:bank:rates"><rate code="USD">87.45</rate><rate code="EUR">94.10</rate></rates>';

SELECT @x.value('(/rates/rate)[1]', 'decimal(10, 2)') AS WithoutNs;

WITH XMLNAMESPACES (DEFAULT 'urn:bank:rates')
SELECT t.c.value('@code', 'char(3)') AS Code, t.c.value('.', 'decimal(10, 2)') AS Rate
FROM @x.nodes('/rates/rate') AS t(c);` },
        { h: 'Выгрузить с пространством имён',
          sql: `WITH XMLNAMESPACES (DEFAULT 'urn:bank:branches')
SELECT BranchID AS '@id', City
FROM Branches WHERE BranchID <= 2
FOR XML PATH('branch'), ROOT('branches');` }
      ],
      see: ['xml-nodes', 'xml-value', 'for-xml-path'], lesson: 'm26l3',
      link: M + 'with-xmlnamespaces'
    },
    {
      id: 'openxml', cat: 'json-xml', order: 22, title: 'OPENXML', aka: ['sp_xml_preparedocument', 'старый способ читать XML', 'sp_xml_removedocument'],
      short: 'Старый способ прочитать XML как таблицу',
      syntax: `DECLARE @h int;
EXEC sp_xml_preparedocument @h OUTPUT, @x;

SELECT * FROM OPENXML(@h, 'путь', флаг) WITH (столбец тип 'путь');

EXEC sp_xml_removedocument @h;`,
      params: [
        ['флаг', '1 — столбцы ищут среди атрибутов, 2 — среди элементов'],
        ['sp_xml_removedocument', 'обязательно: иначе документ останется в памяти до конца сеанса']
      ],
      body: '<p>Встречается в процедурах, написанных до 2005 года. Документ целиком разворачивается в памяти сервера. В новом коде пишите <code>.nodes()</code> и <code>.value()</code>: не нужно ничего открывать и закрывать.</p>',
      examples: [
        { h: 'Как это выглядело', noRun: true,
          sql: `DECLARE @h int, @x nvarchar(max) = N'<order><item sku="A1" qty="2"/><item sku="B7" qty="1"/></order>';

EXEC sp_xml_preparedocument @h OUTPUT, @x;
SELECT * FROM OPENXML(@h, '/order/item', 1) WITH (sku varchar(10), qty int);
EXEC sp_xml_removedocument @h;` },
        { h: 'То же через .nodes()',
          sql: `DECLARE @x xml = N'<order><item sku="A1" qty="2"/><item sku="B7" qty="1"/></order>';

SELECT t.c.value('@sku', 'varchar(10)') AS sku, t.c.value('@qty', 'int') AS qty
FROM @x.nodes('/order/item') AS t(c);` }
      ],
      see: ['xml-nodes', 'xml-value'], lesson: 'm26l3',
      link: X + 'openxml-sql-server'
    },
    /* ---------- Списки и форматы ---------- */
    {
      id: 'list-in-string', cat: 'json-xml', order: 23, title: 'Список через запятую: туда и обратно', aka: ['STRING_SPLIT', 'STRING_AGG', 'разбить строку', 'склеить в строку', 'CSV в столбце'],
      short: 'Разбить строку на значения и собрать значения в строку',
      syntax: `STRING_SPLIT(строка, разделитель [, 1])
STRING_AGG(выражение, разделитель) [WITHIN GROUP (ORDER BY столбец)]`,
      params: [
        ['STRING_SPLIT', 'таблица со столбцом <code>value</code>. Разделитель — один символ. С версии 2016'],
        ['третий параметр 1', 'добавить столбец <code>ordinal</code> — номер по порядку. С версии 2022'],
        ['STRING_AGG', 'склеивает значения группы, <code>NULL</code> пропускает. С версии 2017']
      ],
      body: '<p>Порядок строк у <code>STRING_SPLIT</code> без <code>ordinal</code> не гарантирован. Пробелы вокруг значений остаются: убирайте <code>TRIM</code>, а в число превращайте через <code>TRY_CAST</code>.</p><p>Если итог <code>STRING_AGG</code> длиннее 8000 байт, будет ошибка 9829. Сделайте первое значение длинным: <code>STRING_AGG(CAST(x AS nvarchar(max)), …)</code>.</p>',
      examples: [
        { h: 'Фильтр по списку из строки',
          sql: `DECLARE @ids varchar(100) = '2, 5,9';

SELECT c.ClientID, c.LastName, c.City
FROM Clients c
JOIN STRING_SPLIT(@ids, ',') s ON c.ClientID = TRY_CAST(TRIM(s.value) AS int);` },
        { h: 'Собрать список по группам',
          sql: `SELECT ClientID,
       STRING_AGG(Currency, ', ') WITHIN GROUP (ORDER BY Currency) AS Currencies
FROM (SELECT DISTINCT ClientID, Currency FROM Accounts WHERE ClientID <= 8) a
GROUP BY ClientID;` },
        { h: 'Строка CSV для выгрузки',
          sql: `SELECT STRING_AGG(CONCAT_WS(';', AccountNumber, Currency, Balance), CHAR(10)) WITHIN GROUP (ORDER BY AccountID) AS Csv
FROM Accounts
WHERE ClientID = 4;` }
      ],
      tips: ['Не храните список через запятую в столбце таблицы: по нему нельзя нормально искать и связать внешним ключом. Нужна отдельная таблица.', 'Если в значениях встречается сам разделитель, передавайте JSON: там всё экранируется.'],
      see: ['openjson', 'table-valued-parameters', 'json-agg', 'concat-operator', 'err-9829', 'string-split', 'string-agg'], lesson: 'm26l3', since: '2016',
      link: F + 'string-split-transact-sql'
    },
    {
      id: 'iso-8601', cat: 'json-xml', order: 24, title: 'Даты для обмена: ISO 8601', aka: ['формат даты', 'стиль 126', '2026-11-02T14:30:00', 'дата в JSON', 'часовой пояс Z'],
      short: 'В каком виде писать даты, чтобы их одинаково поняли все программы',
      syntax: `CONVERT(varchar(33), дата, 126)      -- 2026-11-02T14:30:05.123
CONVERT(varchar(33), дата, 127)      -- то же, время с поясом — в UTC с буквой Z
CONVERT(char(10), дата, 23)          -- 2026-11-02
CONVERT(char(8), дата, 112)          -- 20261102
CAST('2026-11-02T14:30:05+06:00' AS datetimeoffset)`,
      params: [
        ['T', 'разделяет дату и время. Обязательна: с пробелом строка для <code>datetime</code> зависит от настроек'],
        ['Z', 'время UTC'],
        ['+06:00', 'время с поясом Бишкека']
      ],
      body: '<p><code>FOR JSON</code> и <code>FOR XML</code> сами пишут даты в этом виде. Читая чужие данные с <code>Z</code> или <code>+06:00</code>, берите тип <code>datetimeoffset</code>: <code>datetime2</code> просто отбросит пояс, и время сдвинется на шесть часов.</p>',
      examples: [
        { h: 'Записать',
          sql: `DECLARE @d datetime2(3) = '2026-11-02T14:30:05.123';

SELECT CONVERT(varchar(33), @d, 126) AS Iso,
       CONVERT(char(10), @d, 23) AS DateOnly,
       CONVERT(varchar(33), CAST(@d AT TIME ZONE 'Central Asia Standard Time' AT TIME ZONE 'UTC' AS datetimeoffset(0)), 127) AS WithZ;`,
          note: 'Последний столбец — то же время Бишкека, переведённое в UTC: на шесть часов меньше.' },
        { h: 'Прочитать время с поясом',
          sql: `DECLARE @s varchar(40) = '2026-11-02T08:30:00Z';

SELECT CAST(@s AS datetimeoffset(0)) AS Utc,
       CAST(@s AS datetimeoffset(0)) AT TIME ZONE 'Central Asia Standard Time' AS Bishkek,
       CAST(CAST(@s AS datetimeoffset(0)) AT TIME ZONE 'Central Asia Standard Time' AS datetime2(0)) AS LocalTime;` },
        { h: 'Даты в JSON',
          sql: `SELECT TOP (2) TransactionID AS id, TransDate AS [date], CAST(TransDate AS date) AS [day]
FROM Transactions
WHERE AccountID = 1001
FOR JSON PATH;` }
      ],
      tips: ['Дата без времени — <code>\'20261102\'</code>: одинаково читается при любом языке и типе.', 'Не отправляйте <code>02.11.2026</code> или <code>11/02/2026</code>: получатель может прочитать как 11 февраля.'],
      see: ['set-dateformat', 'for-json-path', 'openjson', 'convert'], lesson: 'm26l3',
      link: F + 'cast-and-convert-transact-sql'
    }
  ]);
})();
