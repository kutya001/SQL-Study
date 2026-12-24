/* Справочник, раздел «Ошибки по номерам», часть 1: ошибки 53–999.
   Формат описан в _docs.js: в syntax — текст сообщения. Проверка: node tools/validate-docs.js errors */
(function () {
  'use strict';
  var BASE = 'https://learn.microsoft.com/ru-ru/sql/relational-databases/errors-events/';
  // Общие поля статьи: номер, раздел, заголовок, ссылка на страницу ошибки (own) или на общий список
  function E(n, d) {
    d.id = 'err-' + n; d.cat = 'errors'; d.title = 'Ошибка ' + n;
    d.link = d.link || BASE + (d.own ? 'mssqlserver-' + n + '-database-engine-error' : 'database-engine-events-and-errors-0-to-999');
    delete d.own;
    DOCS.add(d);
  }

  E(53, { aka: ['не могу подключиться', 'сервер не найден', 'network-related or instance-specific error', 'error: 40', 'error: 26', '10061'], short: 'Программа не нашла сервер в сети',
    syntax: 'При установлении соединения с SQL Server произошла ошибка, связанная с сетью или с определённым экземпляром. Сервер не найден или недоступен. (provider: Named Pipes Provider, error: 40 - Не удалось открыть подключение к SQL Server) (Microsoft SQL Server, ошибка: 53)',
    params: [
      ['Имя', 'опечатка в имени сервера или забыто имя экземпляра: <code>СЕРВЕР\\SQLEXPRESS</code>'],
      ['Служба', 'SQL Server не запущен'],
      ['Протокол', 'TCP/IP выключен: включают в SQL Server Configuration Manager, потом перезапускают службу'],
      ['Сеть', 'межсетевой экран закрыл порт 1433 или вы вне корпоративной сети (забыли VPN)'],
      ['error: 26', 'сервер есть, но не отвечает SQL Server Browser: порт именованного экземпляра не найти'],
      ['ошибка: 10061', 'компьютер ответил, но на этом порту никто не слушает']
    ],
    body: '<p>До базы дело ещё не дошло: это не права и не пароль. Проверяйте по порядку: имя сервера, запущена ли служба, виден ли порт.</p>',
    examples: [{ h: 'Проверка из командной строки', sql: `-- PowerShell: отвечает ли порт
-- Test-NetConnection SRV-BANK -Port 1433

-- sqlcmd: подключиться с указанием порта и входом Windows
-- sqlcmd -S tcp:SRV-BANK,1433 -E -Q "SELECT @@SERVERNAME"

-- уже на сервере: какой порт слушает экземпляр
SELECT DISTINCT local_net_address, local_tcp_port
FROM sys.dm_exec_connections
WHERE local_tcp_port IS NOT NULL;` }],
    tips: ['Работает по адресу, но не по имени — вопрос к DNS, а не к SQL Server.'],
    see: ['err-18456', 'err-4060', 'connectionproperty'], lesson: 'm28l1', link: BASE + 'mssqlserver-10061-database-engine-error' });

  E(102, { own: 1, aka: ['неправильный синтаксис', 'Incorrect syntax near', 'синтаксическая ошибка', '170'], short: 'Запрос написан не по правилам: сервер не понял слово или знак',
    syntax: 'Неправильный синтаксис около конструкции "…".',
    params: [
      ['Скобка', 'не закрыта или лишняя'],
      ['Запятая', 'пропущена между столбцами или лишняя в конце'],
      ['Опечатка', 'в слове языка: <code>APLY</code>, <code>FORM</code>, <code>GRUOP</code>'],
      ['Чужой диалект', '<code>LIMIT 10</code>, <code>`имя`</code> — это другие базы']
    ],
    body: '<p>В сообщении указано место, где сервер споткнулся. Сама ошибка обычно стоит чуть раньше. Пакет не выполнился совсем, даже правильные команды до ошибки.</p>',
    examples: [
      { h: 'Лишнее слово', expectError: true, sql: `SELECT LastName, City
FROM Clients
LIMIT 10;` },
      { h: 'Исправлено', sql: `SELECT TOP (10) LastName, City
FROM Clients
ORDER BY LastName, City;` }
    ],
    tips: ['Дважды щёлкните по сообщению в SSMS — курсор встанет на нужную строку.', 'В SQL Server 2000 тот же текст шёл под номером 170.'],
    see: ['err-156', 'err-105', 'top'], lesson: 'm01l2' });

  E(105, { aka: ['незакрытые кавычки', 'Unclosed quotation mark'], short: 'Строка открыта кавычкой, но не закрыта',
    syntax: 'Незакрытые кавычки после символьной строки "…".',
    body: '<p>Чаще всего внутри текста есть апостроф: <code>N\'О\'Нил\'</code>. Для сервера строка закончилась на букве «О». Апостроф внутри строки удваивают.</p>',
    examples: [
      { h: 'Забытая кавычка', expectError: true, sql: `SELECT LastName FROM Clients WHERE City = N'Ош;` },
      { h: 'Апостроф внутри текста', sql: `SELECT N'О''Нил' AS LastName;` }
    ],
    tips: ['Скопировали запрос из Word или мессенджера? Там кавычки могли стать «ёлочками» или ’наклонными’. Наберите их заново.', 'Собираете запрос склейкой строк в программе? Передавайте значения параметрами: и апостроф не помешает, и инъекции не будет.'],
    see: ['constants', 'identifiers', 'err-102'], lesson: 'm01l2' });

  E(108, { aka: ['номер столбца в ORDER BY', 'ORDER BY position number'], short: 'ORDER BY ссылается на столбец с номером, которого нет в SELECT',
    syntax: 'Порядковый номер 5 в предложении ORDER BY выходит за пределы числа элементов в списке выбора.',
    examples: [
      { h: 'Столбцов два, а номер пятый', expectError: true, sql: `SELECT LastName, City FROM Clients ORDER BY 5;` },
      { h: 'Лучше по имени', sql: `SELECT TOP (5) LastName, City FROM Clients ORDER BY City, LastName;` }
    ],
    tips: ['Сортировка по номеру ломается, как только в <code>SELECT</code> добавят или уберут столбец. Пишите имена.'],
    see: ['order-by'], lesson: 'm02l1' });

  E(109, { aka: ['110', 'число значений не совпадает со столбцами', 'more columns in the INSERT statement than values'], short: 'В INSERT число столбцов и число значений не совпадает (109 — мало значений, 110 — много)',
    syntax: 'Инструкция INSERT содержит столбцов больше, чем указано значений в предложении VALUES. Число значений предложения VALUES должно соответствовать числу столбцов, указанных в инструкции INSERT.',
    examples: [
      { h: 'Три столбца, два значения', write: true, expectError: true, sql: `INSERT INTO LoanProducts (ProductID, ProductName, MinRate)
VALUES (7, N'Зелёный кредит');` },
      { h: 'Исправлено', write: true, sql: `INSERT INTO LoanProducts (ProductID, ProductName, MinRate, MaxRate, MaxTermMonths)
VALUES (7, N'Зелёный кредит', 8.00, 12.00, 60);
SELECT * FROM LoanProducts WHERE ProductID = 7;` }
    ],
    tips: ['Дробное число с запятой <code>8,5</code> — это два значения. Пишите <code>8.5</code>.'],
    see: ['err-213', 'err-120', 'err-515'], lesson: 'm16l1' });

  E(111, { aka: ['должна быть первой инструкцией в пакете', 'must be the first statement in a query batch', 'CREATE VIEW'], short: 'CREATE VIEW, PROCEDURE, FUNCTION или TRIGGER стоит не первой в пакете',
    syntax: '"CREATE VIEW" должна быть первой инструкцией в пакете запросов.',
    body: '<p>Поставьте перед командой <code>GO</code>. Он отделит её от предыдущих. После неё тоже нужен <code>GO</code>, иначе следующий запрос окажется внутри процедуры.</p>',
    examples: [
      { h: 'Нет GO', write: true, expectError: true, sql: `SELECT COUNT(*) AS Cnt FROM Clients;
CREATE VIEW vOsh AS SELECT ClientID, LastName FROM Clients WHERE City = N'Ош';` },
      { h: 'Исправлено', write: true, sql: `SELECT COUNT(*) AS Cnt FROM Clients;
GO
CREATE VIEW vOsh AS SELECT ClientID, LastName FROM Clients WHERE City = N'Ош';
GO
SELECT COUNT(*) AS Osh FROM vOsh;` }
    ],
    see: ['go'], lesson: 'm20l1' });

  E(113, { aka: ['не закрыт комментарий', 'Missing end comment mark'], short: 'Открыт комментарий /*, но нет закрывающего */',
    syntax: 'Отсутствует закрывающий знак комментария "*/".',
    body: '<p>Комментарии вкладываются друг в друга. Если внутри закомментированного текста встретилось ещё одно <code>/*</code>, закрывать надо дважды.</p>',
    examples: [
      { h: 'Не закрыт', expectError: true, sql: `SELECT COUNT(*) AS Cnt /* все клиенты
FROM Clients;` },
      { h: 'Исправлено', sql: `SELECT COUNT(*) AS Cnt /* все клиенты */
FROM Clients;` }
    ],
    see: ['comments'], lesson: 'm01l2' });

  E(116, { aka: ['только одно выражение в подзапросе', 'Only one expression can be specified'], short: 'Подзапрос вернул несколько столбцов там, где нужен один',
    syntax: 'Если вложенный запрос не начинается с EXISTS, в списке выбора можно указать только одно выражение.',
    body: '<p>После <code>=</code> и <code>IN</code>, а также в списке <code>SELECT</code> подзапрос должен отдавать ровно один столбец. Нужны два — берите <code>JOIN</code>, <code>APPLY</code> или <code>EXISTS</code>.</p>',
    examples: [
      { h: 'Два столбца в IN', expectError: true, sql: `SELECT LastName FROM Clients
WHERE ClientID IN (SELECT ClientID, Currency FROM Accounts);` },
      { h: 'Сравнить по двум столбцам — через EXISTS', sql: `SELECT c.LastName
FROM Clients c
WHERE EXISTS (SELECT 1 FROM Accounts a WHERE a.ClientID = c.ClientID AND a.Currency = 'RUB')
ORDER BY c.LastName;` }
    ],
    see: ['in', 'subquery', 'exists', 'err-512'], lesson: 'm10l1' });

  E(120, { aka: ['121', 'INSERT SELECT число столбцов', 'fewer items than the insert list'], short: 'В INSERT … SELECT число столбцов не совпадает (120 — мало, 121 — много)',
    syntax: 'Список выбора для инструкции INSERT содержит меньше элементов, чем список вставки. Число значений SELECT должно соответствовать числу столбцов INSERT.',
    examples: [
      { h: 'Не хватает столбца', write: true, expectError: true, setup: 'CREATE TABLE ClientsOsh (ClientID int, FullName nvarchar(110), Phone varchar(20));', sql: `INSERT INTO ClientsOsh (ClientID, FullName, Phone)
SELECT ClientID, LastName + N' ' + FirstName FROM Clients WHERE City = N'Ош';` },
      { h: 'Исправлено', write: true, setup: 'CREATE TABLE ClientsOsh (ClientID int, FullName nvarchar(110), Phone varchar(20));', sql: `INSERT INTO ClientsOsh (ClientID, FullName, Phone)
SELECT ClientID, LastName + N' ' + FirstName, Phone FROM Clients WHERE City = N'Ош';
SELECT COUNT(*) AS Cnt FROM ClientsOsh;` }
    ],
    tips: ['Не пишите <code>INSERT INTO t SELECT *</code>: новый столбец в любой из таблиц сломает загрузку.'],
    see: ['err-109', 'err-213'], lesson: 'm16l1' });

  E(130, { aka: ['агрегат внутри агрегата', 'SUM(COUNT(*))', 'Cannot perform an aggregate function on an expression containing an aggregate'], short: 'Агрегат вложен в агрегат или в нём стоит подзапрос',
    syntax: 'Невозможно выполнить статистическую функцию для выражения, содержащего статистическую функцию или вложенный запрос.',
    body: '<p>«Максимум из сумм» считают в два шага: сначала суммы в CTE или подзапросе, потом максимум снаружи.</p>',
    examples: [
      { h: 'Среднее число клиентов на город — так нельзя', expectError: true, sql: `SELECT AVG(COUNT(*)) AS X FROM Clients GROUP BY City;` },
      { h: 'В два шага', sql: `SELECT AVG(t.Cnt * 1.0) AS AvgClients, MAX(t.Cnt) AS MaxClients
FROM (SELECT City, COUNT(*) AS Cnt FROM Clients GROUP BY City) t;` }
    ],
    see: ['group-by', 'cte', 'over'], lesson: 'm10l1' });

  E(134, { aka: ['переменная уже объявлена', 'has already been declared'], short: 'Одна и та же переменная объявлена дважды в одном пакете',
    syntax: 'Имя переменной "@city" уже объявлено. Имена переменных должны быть уникальными в пределах пакета запросов.',
    body: '<p>Повторное присваивание делают через <code>SET</code>, без второго <code>DECLARE</code>. Блоки <code>BEGIN … END</code> и циклы своей области не создают: переменная одна на весь пакет.</p>',
    examples: [
      { h: 'Два DECLARE', expectError: true, sql: `DECLARE @city nvarchar(50) = N'Ош';
DECLARE @city nvarchar(50) = N'Талас';` },
      { h: 'Исправлено', sql: `DECLARE @city nvarchar(50) = N'Ош';
SET @city = N'Талас';
SELECT @city AS City;` }
    ],
    see: ['err-137', 'go'], lesson: 'm21l1' });

  E(137, { own: 1, aka: ['необходимо объявить скалярную переменную', 'Must declare the scalar variable', 'переменная не видна'], short: 'Переменная не объявлена в этом пакете',
    syntax: 'Необходимо объявить скалярную переменную "@city".',
    params: [
      ['GO', 'переменная объявлена в предыдущем пакете и после <code>GO</code> исчезла'],
      ['Динамический SQL', 'внутри строки, которую выполняет <code>EXEC</code>, внешних переменных не видно'],
      ['Опечатка', 'в имени или забыт <code>DECLARE</code>'],
      ['Выделение в SSMS', 'выполнили только часть запроса, без строки <code>DECLARE</code>']
    ],
    examples: [
      { h: 'Не видна внутри строки', expectError: true, sql: `DECLARE @city nvarchar(50) = N'Ош';
EXEC (N'SELECT COUNT(*) FROM Clients WHERE City = @city');` },
      { h: 'Передать параметром', sql: `DECLARE @city nvarchar(50) = N'Ош';
EXEC sp_executesql N'SELECT COUNT(*) AS Cnt FROM Clients WHERE City = @c', N'@c nvarchar(50)',
    @c = @city;` }
    ],
    see: ['go', 'err-134', 'err-8178'], lesson: 'm21l1' });

  E(141, { aka: ['присвоение и вывод в одном SELECT', 'must not be combined with data-retrieval'], short: 'Один SELECT и присваивает переменные, и выводит столбцы',
    syntax: 'Инструкция SELECT, присваивающая значение переменной, не должна объединяться с операциями извлечения данных.',
    examples: [
      { h: 'Вперемешку', expectError: true, sql: `DECLARE @cnt int;
SELECT @cnt = COUNT(*), MAX(Balance) FROM Accounts;` },
      { h: 'Исправлено', sql: `DECLARE @cnt int, @max decimal(18, 2);
SELECT @cnt = COUNT(*), @max = MAX(Balance) FROM Accounts;
SELECT @cnt AS Cnt, @max AS MaxBalance;` }
    ],
    tips: ['Нужны и переменная, и таблица на экране — сделайте два запроса.'],
    see: ['err-137', 'select'], lesson: 'm21l1' });

  E(144, { aka: ['агрегат в GROUP BY', 'Cannot use an aggregate or a subquery in an expression used for the group by list'], short: 'В GROUP BY стоит агрегат или подзапрос',
    syntax: 'Нельзя использовать статистическую функцию или вложенный запрос в выражении, используемом в списке GROUP BY предложения GROUP BY.',
    examples: [
      { h: 'Группировка по количеству', expectError: true, sql: `SELECT COUNT(*) AS Cnt FROM Accounts GROUP BY COUNT(*);` },
      { h: 'Сколько клиентов имеют 1, 2, 3 счёта', sql: `SELECT t.Accounts, COUNT(*) AS Clients
FROM (SELECT ClientID, COUNT(*) AS Accounts FROM Accounts GROUP BY ClientID) t
GROUP BY t.Accounts
ORDER BY t.Accounts;` }
    ],
    tips: ['«Сгруппировать по количеству» — всегда два шага: сначала посчитать, потом группировать по посчитанному.'],
    see: ['group-by', 'err-130', 'subquery'], lesson: 'm08l2' });

  E(145, { aka: ['ORDER BY и DISTINCT', 'ORDER BY items must appear in the select list if SELECT DISTINCT'], short: 'SELECT DISTINCT сортируют по столбцу, которого нет в результате',
    syntax: 'Элементы ORDER BY должны находиться в списке выбора, если указан оператор SELECT DISTINCT.',
    body: '<p>После <code>DISTINCT</code> одному городу соответствует много фамилий. По какой из них сортировать, непонятно.</p>',
    examples: [
      { h: 'Так нельзя', expectError: true, sql: `SELECT DISTINCT City FROM Clients ORDER BY RegistrationDate;` },
      { h: 'Через GROUP BY — можно', sql: `SELECT City FROM Clients GROUP BY City ORDER BY MIN(RegistrationDate);`, note: 'Здесь ясно, что сортируем по дате первого клиента города.' }
    ],
    see: ['distinct', 'order-by', 'group-by'], lesson: 'm02l3' });

  E(147, { aka: ['агрегат в WHERE', 'An aggregate may not appear in the WHERE clause', 'SUM в WHERE'], short: 'SUM, COUNT или другой агрегат стоит в WHERE',
    syntax: 'Агрегат не может находиться в предложении WHERE, если он не входит во вложенный запрос в предложении HAVING или в список выбора, и столбец, подвергаемый статистической обработке, не является внешней ссылкой.',
    body: '<p><code>WHERE</code> работает до группировки: сумм ещё нет. Условие на итог группы пишут в <code>HAVING</code>, сравнение строки с общим итогом — через подзапрос.</p>',
    examples: [
      { h: 'Итог в WHERE', expectError: true, sql: `SELECT ClientID, SUM(Balance) AS Total
FROM Accounts
WHERE SUM(Balance) > 400000
GROUP BY ClientID;` },
      { h: 'Итог в HAVING', sql: `SELECT ClientID, SUM(Balance) AS Total
FROM Accounts
WHERE Currency = 'KGS'
GROUP BY ClientID
HAVING SUM(Balance) > 400000
ORDER BY Total DESC;` },
      { h: 'Больше среднего', sql: `SELECT COUNT(*) AS Cnt FROM Loans WHERE Amount > (SELECT AVG(Amount) FROM Loans);` }
    ],
    see: ['having', 'where', 'select-order', 'err-157'], lesson: 'm08l3' });

  E(156, { aka: ['ошибка около ключевого слова', 'Incorrect syntax near the keyword'], short: 'Слово языка стоит не на своём месте',
    syntax: 'Неправильный синтаксис около ключевого слова "FROM".',
    params: [
      ['около FROM', 'лишняя запятая после последнего столбца'],
      ['около WHERE, GROUP', 'перед ним не хватает чего-то: условия <code>ON</code>, имени подзапроса'],
      ['около ORDER, USER, KEY…', 'столбец или таблица названы словом языка: возьмите имя в скобки <code>[Order]</code>']
    ],
    examples: [
      { h: 'Лишняя запятая', expectError: true, sql: `SELECT LastName, City,
FROM Clients;` },
      { h: 'Имя-слово в скобках', write: true, sql: `CREATE TABLE Queue ([User] nvarchar(50), [Order] int);
INSERT INTO Queue VALUES (N'Айгуль', 1);
SELECT [User], [Order] FROM Queue;` }
    ],
    see: ['err-102', 'identifiers', 'subquery'], lesson: 'm01l2' });

  E(157, { aka: ['агрегат в UPDATE', 'An aggregate may not appear in the set list of an UPDATE statement'], short: 'SUM или другой агрегат стоит прямо в SET',
    syntax: 'Агрегат не может находиться в списке SET инструкции UPDATE.',
    body: '<p>Итог считают в подзапросе или в CTE и уже готовое число присваивают.</p>',
    examples: [
      { h: 'Так нельзя', write: true, expectError: true, sql: `UPDATE a
SET a.Balance = SUM(t.Amount)
FROM Accounts a JOIN Transactions t ON t.AccountID = a.AccountID;` },
      { h: 'Исправлено: итог в подзапросе', write: true, setup: 'CREATE TABLE ClientTotals (ClientID int PRIMARY KEY, Total decimal(18, 2) NULL);\nINSERT INTO ClientTotals (ClientID) VALUES (1), (2), (3);', sql: `UPDATE ct
SET ct.Total = x.Total
FROM ClientTotals ct
JOIN (
    SELECT ClientID, SUM(Balance) AS Total
    FROM Accounts
    WHERE Currency = 'KGS'
    GROUP BY ClientID
) x ON x.ClientID = ct.ClientID;
SELECT * FROM ClientTotals;` }
    ],
    see: ['err-147', 'subquery', 'sum'], lesson: 'm16l2' });

  E(174, { aka: ['число аргументов функции', 'function requires argument(s)', '189'], short: 'У функции не столько параметров, сколько нужно',
    syntax: 'Для функции left требуются следующие аргументы: 2.',
    examples: [
      { h: 'Забыли, сколько символов', expectError: true, sql: `SELECT LEFT(Phone) FROM Clients;` },
      { h: 'Исправлено', sql: `SELECT TOP (3) LEFT(Phone, 7) AS Prefix FROM Clients ORDER BY ClientID;` }
    ],
    tips: ['Если функция принимает разное число параметров, похожая ошибка идёт под номером 189.', 'Дробное число с запятой <code>ROUND(12,5, 1)</code> — это три параметра, а не два.'],
    see: ['left-right', 'err-195'], lesson: 'm05l2' });

  E(195, { aka: ['не является распознаваемым именем встроенной функции', 'is not a recognized built-in function name', 'нет такой функции'], short: 'Такой встроенной функции в этой версии SQL Server нет',
    syntax: '"substr" не является распознаваемым именем встроенной функции.',
    params: [
      ['Из другой базы', '<code>SUBSTR</code> → <code>SUBSTRING</code>, <code>NVL</code> и <code>IFNULL</code> → <code>ISNULL</code>, <code>NOW()</code> → <code>GETDATE()</code>, <code>LENGTH</code> → <code>LEN</code>, <code>TO_CHAR</code> → <code>FORMAT</code>'],
      ['Новая для вашего сервера', '<code>STRING_AGG</code> и <code>TRIM</code> — с 2017, <code>DATETRUNC</code> и <code>GREATEST</code> — с 2022'],
      ['Своя функция', 'её вызывают со схемой: <code>dbo.MyFunc(1)</code>']
    ],
    examples: [
      { h: 'Функция из Oracle', expectError: true, sql: `SELECT SUBSTR(LastName, 1, 3) FROM Clients;` },
      { h: 'Исправлено', sql: `SELECT TOP (3) SUBSTRING(LastName, 1, 3) AS Part FROM Clients ORDER BY ClientID;` }
    ],
    see: ['err-4121', 'serverproperty', 'err-174'], lesson: 'm05l2' });

  E(201, { aka: ['процедура ожидает параметр', 'expects parameter which was not supplied'], short: 'Процедуру вызвали без обязательного параметра',
    syntax: 'Процедура или функция "ClientInfo" ожидает параметр "@ClientID", который не был указан.',
    body: '<p>Передайте параметр или задайте ему значение по умолчанию в самой процедуре: <code>@ClientID int = NULL</code>.</p>',
    examples: [
      { h: 'Без параметра', write: true, expectError: true, setup: 'CREATE PROCEDURE ClientInfo @ClientID int AS SELECT LastName, City FROM Clients WHERE ClientID = @ClientID;', sql: 'EXEC ClientInfo;' },
      { h: 'Исправлено', write: true, setup: 'CREATE PROCEDURE ClientInfo @ClientID int AS SELECT LastName, City FROM Clients WHERE ClientID = @ClientID;', sql: 'EXEC ClientInfo @ClientID = 15;' }
    ],
    see: ['err-8144', 'err-8145', 'err-8178'], lesson: 'm22l1' });

  E(203, { aka: ['не является допустимым идентификатором', 'is not a valid identifier', 'EXEC @sql без скобок'], short: 'EXEC принял текст запроса за имя процедуры: забыты скобки',
    syntax: 'Имя "SELECT * FROM dbo.Clients WHERE …" не является допустимым идентификатором.',
    body: '<p><code>EXEC @sql</code> значит «вызови процедуру с именем из переменной». Чтобы выполнить текст, нужны скобки: <code>EXEC (@sql)</code>. На коротком запросе без точек вместо 203 приходит ошибка 2812.</p>',
    examples: [
      { h: 'Без скобок', expectError: true, sql: `DECLARE @sql nvarchar(200) = N'SELECT TOP (3) c.LastName FROM dbo.Clients c';
EXEC @sql;` },
      { h: 'Исправлено', sql: `DECLARE @sql nvarchar(200) = N'SELECT TOP (3) c.LastName FROM dbo.Clients c ORDER BY c.ClientID';
EXEC (@sql);
EXEC sp_executesql @sql;` }
    ],
    see: ['err-2812', 'quotename'], lesson: 'm21l4' });

  E(205, { aka: ['UNION разное число столбцов', 'must have an equal number of expressions'], short: 'Запросы в UNION, INTERSECT или EXCEPT имеют разное число столбцов',
    syntax: 'Все запросы, объединенные с помощью операторов UNION, INTERSECT или EXCEPT, должны иметь одинаковое число выражений в целевых списках.',
    body: '<p>Недостающий столбец заполните <code>NULL</code> или подписью. И не пишите в таких запросах звёздочку: столбец добавят в одну таблицу, и отчёт сломается.</p>',
    examples: [
      { h: 'Два столбца и один', expectError: true, sql: `SELECT City, COUNT(*) FROM Clients GROUP BY City
UNION ALL
SELECT N'ИТОГО';` },
      { h: 'Исправлено', sql: `SELECT City, COUNT(*) AS Cnt FROM Clients GROUP BY City
UNION ALL
SELECT N'ИТОГО', COUNT(*) FROM Clients
ORDER BY Cnt;` }
    ],
    see: ['union', 'intersect-except'], lesson: 'm11l1' });

  E(206, { aka: ['конфликт типов операндов', 'Operand type clash', 'date is incompatible with int'], short: 'Два типа нельзя совместить: сервер не умеет превратить один в другой',
    syntax: 'Конфликт типов операндов: date несовместим с int',
    params: [
      ['date + число', 'прибавляйте дни через <code>DATEADD</code>'],
      ['даты без кавычек', '<code>2026-03-15</code> — это вычитание, получится число 2008'],
      ['перепутан порядок', 'в <code>INSERT … SELECT</code> столбцы стоят не в том порядке']
    ],
    examples: [
      { h: 'Дата без кавычек', expectError: true, sql: `SELECT COUNT(*) FROM Loans WHERE IssueDate > 2026-03-15;` },
      { h: 'Исправлено', sql: `SELECT COUNT(*) AS Cnt FROM Loans WHERE IssueDate > '20260315';` }
    ],
    see: ['dateadd', 'conversions', 'date', 'err-529'], lesson: 'm06l2' });

  E(207, { own: 1, aka: ['недопустимое имя столбца', 'Invalid column name', 'нет такого столбца'], short: 'Столбца с таким именем нет',
    syntax: 'Недопустимое имя столбца "Citty".',
    params: [
      ['Опечатка', 'или столбец из другой таблицы, которую забыли в <code>FROM</code>'],
      ['Псевдоним в WHERE', 'имя из <code>SELECT</code> там ещё не существует'],
      ['Двойные кавычки', '<code>City = "Ош"</code> — сервер ищет столбец с именем Ош. Текст пишут в одинарных'],
      ['Новый столбец', 'добавлен в этом же пакете: поставьте <code>GO</code> после <code>ALTER TABLE</code>']
    ],
    examples: [
      { h: 'Двойные кавычки', expectError: true, sql: `SELECT LastName FROM Clients WHERE City = "Ош";` },
      { h: 'Исправлено', sql: `SELECT COUNT(*) AS Cnt FROM Clients WHERE City = N'Ош';` },
      { h: 'Какие столбцы есть', sql: `SELECT name FROM sys.columns WHERE object_id = OBJECT_ID('dbo.Loans') ORDER BY column_id;` }
    ],
    tips: ['Столбец точно есть, а SSMS подчёркивает красным? Обновите подсказки: <kbd>Ctrl+Shift+R</kbd>.'],
    see: ['select-order', 'err-208', 'err-4104', 'constants'], lesson: 'm01l3' });

  E(208, { own: 1, aka: ['недопустимое имя объекта', 'Invalid object name', 'таблица не найдена'], short: 'Таблицы или представления с таким именем нет',
    syntax: 'Недопустимое имя объекта "Client".',
    params: [
      ['Не та база', 'в списке вверху окна SSMS выбрана <code>master</code>. Проверьте <code>SELECT DB_NAME()</code>'],
      ['Не та схема', 'таблица лежит не в <code>dbo</code>: пишите <code>sales.Orders</code>'],
      ['Опечатка', 'или единственное число вместо множественного'],
      ['#таблица', 'создана в другом окне или внутри процедуры, которая уже закончилась']
    ],
    examples: [
      { h: 'Опечатка', expectError: true, sql: `SELECT COUNT(*) FROM Client;` },
      { h: 'Найти похожее имя', sql: `SELECT SCHEMA_NAME(schema_id) AS SchemaName, name FROM sys.tables WHERE name LIKE '%Cli%';` }
    ],
    see: ['from', 'db-name', 'object-id', 'err-207'], lesson: 'm15l1' });

  E(209, { aka: ['неоднозначное имя столбца', 'Ambiguous column name'], short: 'Столбец с таким именем есть в нескольких таблицах запроса',
    syntax: 'Неоднозначное имя столбца "ClientID".',
    body: '<p>Подпишите столбец псевдонимом таблицы. В запросах с <code>JOIN</code> подписывайте все столбцы: завтра в другой таблице появится такое же имя, и запрос сломается.</p>',
    examples: [
      { h: 'Чей ClientID?', expectError: true, sql: `SELECT ClientID, LastName, Balance
FROM Clients c
JOIN Accounts a ON a.ClientID = c.ClientID;` },
      { h: 'Исправлено', sql: `SELECT TOP (3) c.ClientID, c.LastName, a.Balance
FROM Clients c
JOIN Accounts a ON a.ClientID = c.ClientID
ORDER BY a.Balance DESC;` }
    ],
    see: ['inner-join', 'alias', 'err-4104'], lesson: 'm09l1' });

  E(213, { aka: ['число значений не соответствует определению таблицы', 'Column name or number of supplied values does not match'], short: 'INSERT без списка столбцов дал не столько значений, сколько столбцов в таблице',
    syntax: 'Имя столбца или число предоставленных значений не соответствует определению таблицы.',
    body: '<p>Без списка столбцов значения нужны для всех, по порядку. Перечисляйте столбцы явно: тогда новый столбец в таблице не сломает загрузку.</p>',
    examples: [
      { h: 'Без списка', write: true, expectError: true, sql: `INSERT INTO LoanProducts VALUES (7, N'Зелёный кредит', 8.00, 12.00);` },
      { h: 'Со списком', write: true, sql: `INSERT INTO LoanProducts (ProductID, ProductName, MinRate, MaxRate, MaxTermMonths)
VALUES (7, N'Зелёный кредит', 8.00, 12.00, 60);
SELECT ProductName FROM LoanProducts WHERE ProductID = 7;` }
    ],
    see: ['err-109', 'err-120', 'err-8101'], lesson: 'm16l1' });

  E(217, { aka: ['превышен уровень вложенности', 'Maximum nesting level exceeded', '32 уровня'], short: 'Процедуры или триггеры вызывают друг друга глубже 32 уровней',
    syntax: 'Превышен максимальный уровень вложенности хранимых процедур, функций, триггеров или представлений (32).',
    params: [
      ['Процедура', 'вызывает сама себя без условия остановки'],
      ['Триггеры', 'триггер таблицы А меняет таблицу Б, а триггер Б — таблицу А'],
      ['Нет GO', 'строка <code>EXEC MyProc</code> для проверки попала внутрь текста процедуры']
    ],
    examples: [
      { h: 'Проверочный вызов оказался внутри', write: true, expectError: true, setup: 'CREATE PROCEDURE CountClients AS\nDECLARE @n int = (SELECT COUNT(*) FROM Clients);\nEXEC CountClients;', sql: 'EXEC CountClients;', note: 'После текста процедуры не поставили GO, и она стала вызывать саму себя.' }
    ],
    see: ['nestlevel', 'go', 'trigger-functions'], lesson: 'm22l1' });

  E(220, { aka: ['переполнение smallint', 'переполнение tinyint', 'Arithmetic overflow error for data type'], short: 'Число не помещается в tinyint или smallint',
    syntax: 'Ошибка арифметического переполнения для типа данных tinyint, значение = 300.',
    body: '<p><code>tinyint</code> — от 0 до 255, <code>smallint</code> — до 32 767. Если число пришло не из <code>int</code>, а из другого типа, похожая ошибка идёт под номером 8115 или 244.</p>',
    examples: [
      { h: 'Не поместилось', expectError: true, sql: `SELECT CAST(300 AS tinyint) AS X;` },
      { h: 'Расширить столбец', write: true, setup: 'CREATE TABLE Terms (TermID tinyint NOT NULL);', sql: `ALTER TABLE Terms ALTER COLUMN TermID smallint NOT NULL;
INSERT INTO Terms VALUES (300);
SELECT TermID FROM Terms;` }
    ],
    see: ['int', 'err-8115'], lesson: 'm18l2' });

  E(229, { aka: ['запрещено разрешение', 'permission was denied on the object', 'нет прав на SELECT', '230', 'EXECUTE permission'], short: 'У вас нет права на эту таблицу или процедуру',
    syntax: 'Запрещено разрешение "SELECT" на объект "Clients" базы данных "Bank", схемы "dbo".',
    body: '<p>В тексте есть всё для заявки администратору: какое право, на какой объект, в какой базе. Прошлый запрет <code>DENY</code> сильнее любого разрешения, даже полученного через роль. Ошибка 230 — то же самое, но для отдельного столбца.</p>',
    examples: [
      { h: 'Выдать право (делает администратор)', write: true, setup: `CREATE USER aigul WITHOUT LOGIN;
CREATE ROLE ReportRole;
GO
CREATE PROCEDURE dbo.ClientInfo @ClientID int AS SELECT LastName, City FROM dbo.Clients WHERE ClientID = @ClientID;`, sql: `GRANT SELECT ON dbo.Clients TO aigul;
GRANT EXECUTE ON dbo.ClientInfo TO ReportRole;` },
      { h: 'Какие права у меня есть', sql: `SELECT permission_name FROM sys.fn_my_permissions('dbo.Clients', 'OBJECT')
WHERE subentity_name = '';      -- без этой строки добавятся права на каждый столбец` }
    ],
    see: ['role-functions', 'err-262', 'err-916', 'user-name'], lesson: 'm29l2' });

  E(240, { aka: ['типы якорной и рекурсивной части', "Types don't match between the anchor and the recursive part"], short: 'В рекурсивном CTE столбец в двух частях имеет разный тип',
    syntax: 'Типы якорной и рекурсивной частей не совпадают в столбце "s" рекурсивного запроса "r".',
    body: '<p>Для текста важна и длина: <code>nvarchar(100)</code> и <code>nvarchar(203)</code> — разные типы. Приведите оба через <code>CAST</code> к одному.</p>',
    examples: [
      { h: 'Строка растёт', expectError: true, sql: `WITH t AS (
    SELECT EmployeeID, FullName FROM Employees WHERE ManagerID IS NULL
    UNION ALL
    SELECT e.EmployeeID, t.FullName + N' → ' + e.FullName
    FROM Employees e
    JOIN t ON t.EmployeeID = e.ManagerID
)
SELECT * FROM t;` },
      { h: 'Исправлено', sql: `WITH t AS (
    SELECT EmployeeID, CAST(FullName AS nvarchar(400)) AS PathName
    FROM Employees
    WHERE ManagerID IS NULL
    UNION ALL
    SELECT e.EmployeeID, CAST(t.PathName + N' → ' + e.FullName AS nvarchar(400))
    FROM Employees e
    JOIN t ON t.EmployeeID = e.ManagerID
)
SELECT TOP (3) * FROM t ORDER BY PathName;` }
    ],
    see: ['recursive-cte', 'cast', 'err-530'], lesson: 'm12l2' });

  E(241, { aka: ['ошибка преобразования даты', 'Conversion failed when converting date and/or time from character string'], short: 'Текст не удалось прочитать как дату',
    syntax: 'Ошибка преобразования даты или времени из символьной строки.',
    params: [
      ['Мусор', 'в столбце есть «вчера», «N/A» или пустой текст с пробелом'],
      ['Другой порядок', '<code>\'31.12.2026\'</code> при английском языке сеанса'],
      ['Несуществующая дата', '30 февраля']
    ],
    body: '<p>Найдите плохие строки через <code>TRY_CONVERT</code>. Указывайте стиль: 104 — для дд.мм.гггг.</p>',
    examples: [
      { h: 'Не дата', expectError: true, sql: `SELECT CAST('вчера' AS date) AS D;` },
      { h: 'Найти плохие строки', sql: `SELECT RowID, RawDate
FROM ImportRaw
WHERE RawDate IS NOT NULL
  AND COALESCE(TRY_CONVERT(date, RawDate, 23), TRY_CONVERT(date, RawDate, 104)) IS NULL;` }
    ],
    see: ['convert', 'try-cast', 'err-242', 'constants'], lesson: 'm06l3' });

  E(242, { aka: ['значение за пределами диапазона', 'resulted in an out-of-range value', 'дата datetime'], short: 'Текст похож на дату, но для datetime такой даты не бывает',
    syntax: 'Преобразование типа данных varchar в тип данных datetime привело к выходу значения за пределы диапазона.',
    body: '<p>Самая частая причина — порядок дня и месяца. При английском языке сеанса <code>\'31.12.2026\'</code> читается как 12-е число 31-го месяца. Вторая — дата раньше 1753 года.</p>',
    examples: [
      { h: 'День и месяц поменялись местами', expectError: true, sql: `SELECT CAST('31.12.2026' AS datetime) AS D;` },
      { h: 'Со стилем', sql: `SELECT CONVERT(datetime, '31.12.2026', 104) AS D1, CAST('20261231' AS datetime) AS D2;` }
    ],
    tips: ['Опаснее не ошибка, а её отсутствие: <code>\'05.03.2026\'</code> молча станет 3 мая. Всегда указывайте стиль или пишите ггггммдд.'],
    see: ['convert', 'datetime', 'err-241'], lesson: 'm06l3' });

  E(245, { aka: ['ошибка преобразования varchar в int', 'Conversion failed when converting the varchar value to data type int'], short: 'Текст не удалось превратить в целое число',
    syntax: 'Ошибка при преобразовании значения varchar "N/A" в тип данных int.',
    params: [
      ['Явно', '<code>CAST</code> встретил нецифры'],
      ['Незаметно', 'сравнили текстовый столбец с числом: <code>WHERE Code = 5</code>'],
      ['Склейка', '<code>\'Счёт \' + 5</code>'],
      ['CASE, UNION', 'в одной ветке число, в другой текст']
    ],
    examples: [
      { h: 'Текстовый столбец сравнили с числом', expectError: true, sql: `SELECT RowID FROM ImportRaw WHERE RawAmount = 1500;` },
      { h: 'Сравнить текст с текстом', sql: `SELECT RowID FROM ImportRaw WHERE RawAmount = '1500';` },
      { h: 'Безопасное преобразование', sql: `SELECT RowID, RawAmount
FROM ImportRaw
WHERE RawAmount <> '' AND TRY_CAST(RawAmount AS decimal(12, 2)) IS NULL;` }
    ],
    see: ['try-cast', 'conversions', 'concat', 'err-8114'], lesson: 'm05l1' });

  E(257, { aka: ['неявное преобразование не допускается', 'Implicit conversion from data type is not allowed'], short: 'Сам сервер такое преобразование не делает, но явно — можно',
    syntax: 'Неявное преобразование из типа данных varchar в varbinary не допускается. Чтобы выполнить этот запрос, используйте функцию CONVERT.',
    body: '<p>Напишите <code>CAST</code> или <code>CONVERT</code>. Частые пары: текст → <code>varbinary</code>, <code>sql_variant</code> → что угодно, <code>datetime</code> → <code>int</code>.</p>',
    examples: [
      { h: 'Текст в двоичный столбец', write: true, expectError: true, sql: `CREATE TABLE Files (FileID int, Body varbinary(100));
INSERT INTO Files VALUES (1, 'привет');` },
      { h: 'Явно', write: true, sql: `CREATE TABLE Files (FileID int, Body varbinary(100));
INSERT INTO Files VALUES (1, CAST(N'привет' AS varbinary(100)));
SELECT FileID, CAST(Body AS nvarchar(50)) AS Txt FROM Files;` }
    ],
    see: ['conversions', 'convert', 'err-529'], lesson: 'm05l1' });

  E(262, { aka: ['нет разрешения CREATE TABLE', 'permission denied in database', 'SHOWPLAN permission denied'], short: 'Нет права на действие во всей базе: создать таблицу, посмотреть план, сделать копию',
    syntax: 'Запрещено разрешение "CREATE TABLE" в базе данных "Bank".',
    body: '<p>Речь не об одной таблице, а о праве на уровне базы. Для плана запроса просят <code>SHOWPLAN</code>, для создания таблиц — роль <code>db_ddladmin</code> или право <code>CREATE TABLE</code> вместе с <code>ALTER</code> на схему.</p>',
    examples: [
      { h: 'Выдать (делает администратор)', write: true, setup: `CREATE USER aigul WITHOUT LOGIN;`, sql: `GRANT SHOWPLAN TO aigul;

GRANT CREATE TABLE TO aigul;
GRANT ALTER ON SCHEMA::dbo TO aigul;` },
      { h: 'Без особых прав — во временной таблице', sql: `SELECT City, COUNT(*) AS Cnt INTO #cities FROM Clients GROUP BY City;
SELECT TOP (3) * FROM #cities ORDER BY Cnt DESC;`, note: 'Создавать #таблицы может любой пользователь.' }
    ],
    see: ['err-229', 'role-functions'], lesson: 'm29l2' });

  E(263, { aka: ['SELECT * без FROM', 'Must specify table to select from'], short: 'SELECT * написан без FROM',
    syntax: 'При использовании "SELECT *" необходимо указать таблицы.',
    examples: [
      { h: 'Нет FROM', expectError: true, sql: 'SELECT *;' },
      { h: 'Исправлено', sql: 'SELECT * FROM LoanProducts;' }
    ],
    tips: ['Без <code>FROM</code> работает только <code>SELECT</code> с вычислениями: <code>SELECT GETDATE()</code>.'],
    see: ['select', 'from'], lesson: 'm01l2' });

  E(264, { aka: ['столбец указан дважды', 'column name is specified more than once in the SET clause'], short: 'Один столбец указан дважды в SET или в списке INSERT',
    syntax: 'Имя столбца "Status" указано более одного раза в предложении SET или списке столбцов инструкции INSERT.',
    examples: [
      { h: 'Два раза Status', write: true, expectError: true, sql: `UPDATE Loans SET Status = N'Погашен', CloseDate = '20261030', Status = N'Активен' WHERE LoanID = 7001;` },
      { h: 'Исправлено', write: true, sql: `UPDATE Loans SET Status = N'Погашен', CloseDate = '20261030' WHERE LoanID = 7001;
SELECT Status, CloseDate FROM Loans WHERE LoanID = 7001;` }
    ],
    tips: ['Нужно изменить столбец дважды — соберите всё в одно выражение: <code>SET Balance = (Balance + 100) * 1.01</code>.'],
    see: ['err-109', 'err-2705'], lesson: 'm16l2' });

  E(266, { aka: ['счётчик транзакций не совпадает', 'mismatching number of BEGIN and COMMIT'], short: 'Процедура закончилась с другим числом открытых транзакций, чем началась',
    syntax: 'Счетчик транзакций после выполнения EXECUTE показывает несовпадение числа инструкций BEGIN и COMMIT. Предыдущее число = 0, текущее число = 1.',
    params: [
      ['Текущее больше', 'в процедуре есть <code>BEGIN TRAN</code>, а до <code>COMMIT</code> дело не дошло: сработал <code>RETURN</code> или ошибка'],
      ['Текущее меньше', 'процедура сделала <code>ROLLBACK</code> и отменила транзакцию того, кто её вызвал']
    ],
    examples: [
      { h: 'RETURN раньше COMMIT', write: true, expectError: true, setup: `CREATE PROCEDURE CloseLoan @LoanID int AS
BEGIN TRAN;
UPDATE Loans SET Status = N'Погашен' WHERE LoanID = @LoanID;
IF @@ROWCOUNT = 0 RETURN;
COMMIT;`, sql: 'EXEC CloseLoan @LoanID = 1;\nIF @@TRANCOUNT > 0 ROLLBACK;', note: 'Перед RETURN надо было поставить ROLLBACK.' }
    ],
    see: ['trancount', 'err-3902', 'err-3903'], lesson: 'm22l3' });

  E(271, { aka: ['вычисляемый столбец нельзя изменить', 'cannot be modified because it is either a computed column'], short: 'Попытка записать значение в вычисляемый столбец',
    syntax: 'Столбец "Total" не может быть изменен, так как он является вычисляемым столбцом или результатом оператора UNION.',
    body: '<p>Уберите столбец из <code>INSERT</code> и <code>SET</code>: сервер посчитает его сам. Нужна другая формула — столбец удаляют и создают заново.</p>',
    examples: [
      { h: 'Лишний столбец', write: true, expectError: true, setup: 'CREATE TABLE Items (Qty int, Price decimal(10, 2), Total AS Qty * Price);', sql: `INSERT INTO Items (Qty, Price, Total) VALUES (3, 50, 150);` },
      { h: 'Исправлено', write: true, setup: 'CREATE TABLE Items (Qty int, Price decimal(10, 2), Total AS Qty * Price);', sql: `INSERT INTO Items (Qty, Price) VALUES (3, 50);
SELECT * FROM Items;` }
    ],
    see: ['err-544'], lesson: 'm18l4' });

  E(289, { aka: ['не удается создать тип данных date', 'Cannot construct data type date'], short: 'DATEFROMPARTS получил несуществующую дату',
    syntax: 'Не удается создать тип данных date: некоторые аргументы имеют недопустимые значения.',
    examples: [
      { h: '30 февраля', expectError: true, sql: 'SELECT DATEFROMPARTS(2026, 2, 30) AS D;' },
      { h: 'Последний день месяца', sql: 'SELECT EOMONTH(DATEFROMPARTS(2026, 2, 1)) AS D;' },
      { h: 'Без ошибки: NULL вместо плохой даты', sql: `SELECT v.Y, v.M, v.D, TRY_CONVERT(date, CONCAT(v.Y, '-', v.M, '-', v.D), 23) AS Dt
FROM (VALUES (2026, 2, 28), (2026, 2, 30)) v(Y, M, D);` }
    ],
    tips: ['Год, месяц и день пришли от пользователя? Проверьте их до вызова: функция не умеет возвращать <code>NULL</code> вместо ошибки.'],
    see: ['datefromparts', 'eomonth', 'err-241'], lesson: 'm06l1' });

  E(300, { aka: ['VIEW SERVER STATE', 'permission was denied on object server', 'нет прав смотреть состояние сервера'], short: 'Нет права смотреть состояние сервера',
    syntax: 'Запрещено разрешение "VIEW SERVER STATE" на объект "server", база данных "master".',
    body: '<p>Появляется при чтении <code>sys.dm_…</code>, открытии монитора активности или отчётов SSMS. Администратор выдаёт право на сервер целиком. В SQL Server 2022 оно разделено на два: <code>VIEW SERVER PERFORMANCE STATE</code> и <code>VIEW SERVER SECURITY STATE</code>.</p>',
    examples: [{ h: 'Выдать (делает администратор)', write: true, setup: `CREATE LOGIN [BANK\\aigul] FROM WINDOWS;`, sql: `USE master;
GRANT VIEW SERVER STATE TO [BANK\\aigul];` }],
    see: ['err-229', 'spid'], lesson: 'm31l3' });

  E(319, { aka: ['перед WITH нужна точка с запятой', "Incorrect syntax near the keyword 'with'", 'CTE точка с запятой'], short: 'Перед WITH … AS не закончена предыдущая команда',
    syntax: 'Неправильный синтаксис около ключевого слова "with". Если эта инструкция является обобщенным табличным выражением, предыдущая инструкция должна заканчиваться точкой с запятой.',
    body: '<p>Слово <code>WITH</code> бывает и началом CTE, и частью другой команды. Чтобы сервер не путал, перед CTE ставят точку с запятой.</p>',
    examples: [
      { h: 'Нет точки с запятой', expectError: true, sql: `DECLARE @city nvarchar(50) = N'Ош'
WITH c AS (SELECT * FROM Clients WHERE City = @city)
SELECT COUNT(*) AS Cnt FROM c;` },
      { h: 'Исправлено', sql: `DECLARE @city nvarchar(50) = N'Ош';
WITH c AS (SELECT * FROM Clients WHERE City = @city)
SELECT COUNT(*) AS Cnt FROM c;` }
    ],
    see: ['cte'], lesson: 'm12l1' });

  E(325, { aka: ['уровень совместимости', 'compatibility level of the current database', 'APPLY PIVOT старая база'], short: 'Команда новая, а база живёт по правилам старой версии',
    syntax: 'Неправильный синтаксис около конструкции "…". Возможно, для включения этого компонента нужно установить больший уровень совместимости текущей базы данных. См. справку для параметра SET COMPATIBILITY_LEVEL инструкции ALTER DATABASE.',
    body: '<p>У каждой базы есть уровень совместимости: 130 — 2016, 140 — 2017, 150 — 2019, 160 — 2022, 170 — 2025. После переноса на новый сервер он остаётся старым. Например, <code>STRING_SPLIT</code> требует 130, <code>GENERATE_SERIES</code> и <code>WINDOW</code> — 160.</p>',
    examples: [{ h: 'Посмотреть и поднять уровень', write: true, sql: `SELECT name, compatibility_level FROM sys.databases WHERE name = 'Bank';

ALTER DATABASE Bank SET COMPATIBILITY_LEVEL = 160;` }],
    tips: ['Уровень меняет и выбор планов запросов. На рабочей базе сначала проверьте на копии и включите Query Store.'],
    see: ['serverproperty', 'err-102', 'err-195'], lesson: 'm28l2' });

  E(402, { aka: ['типы несовместимы в операторе', 'The data types are incompatible in the operator'], short: 'Для этих двух типов такого действия нет',
    syntax: 'Типы данных xml и varchar несовместимы в операторе equal to.',
    body: '<p>Чаще всего это <code>xml</code>, <code>text</code> и <code>image</code>: их нельзя сравнивать и складывать. Приведите к <code>nvarchar(max)</code> или достаньте нужное значение методом <code>.value()</code>.</p>',
    examples: [
      { h: 'Сравнить XML с текстом', expectError: true, sql: `DECLARE @x xml = N'<city>Ош</city>';
SELECT IIF(@x = N'<city>Ош</city>', 1, 0) AS Same;` },
      { h: 'Сравнить значение', sql: `DECLARE @x xml = N'<city>Ош</city>';
SELECT IIF(@x.value('(/city)[1]', 'nvarchar(50)') = N'Ош', 1, 0) AS Same;` }
    ],
    see: ['err-206', 'err-8117', 'type-xml', 'varchar-max'], lesson: 'm05l1' });

  E(443, { aka: ['побочное действие в функции', 'Invalid use of a side-effecting operator within a function'], short: 'Функция пытается что-то изменить, а ей можно только считать',
    syntax: 'Недопустимое использование оператора "INSERT", оказывающего побочное действие, в функции.',
    body: '<p>Внутри функции нельзя менять таблицы, вызывать <code>NEWID()</code>, <code>RAND()</code>, <code>PRINT</code> и динамический SQL. Такую работу делает процедура.</p>',
    examples: [
      { h: 'INSERT в функции', write: true, expectError: true, sql: `CREATE FUNCTION dbo.AddNote (@txt nvarchar(50)) RETURNS int AS
BEGIN
    INSERT INTO Notes VALUES (@txt);
    RETURN 1;
END`, setup: 'CREATE TABLE Notes (Txt nvarchar(50));' },
      { h: 'Процедурой', write: true, setup: 'CREATE TABLE Notes (Txt nvarchar(50));', sql: `CREATE PROCEDURE dbo.AddNote @txt nvarchar(50) AS
INSERT INTO Notes VALUES (@txt);
GO
EXEC dbo.AddNote N'проверка';
SELECT * FROM Notes;` }
    ],
    see: ['newid', 'rand'], lesson: 'm23l1' });

  E(468, { aka: ['конфликт параметров сортировки', 'Cannot resolve the collation conflict', 'collation conflict'], short: 'Сравниваются два текстовых столбца с разными правилами сортировки',
    syntax: 'Не удалось разрешить конфликт параметров сортировки "Cyrillic_General_CI_AS" и "Latin1_General_CI_AS" в операции equal to.',
    body: '<p>Обычно так бывает с <code>#таблицей</code>: её столбцы получили сортировку сервера, а не вашей базы. Второй случай — соединение таблиц из двух баз.</p>',
    examples: [
      { h: 'Указать сортировку в сравнении', write: true, setup: `CREATE DATABASE OtherBase COLLATE Latin1_General_CI_AS;
GO
USE OtherBase;
CREATE TABLE dbo.Cities (City nvarchar(50));
INSERT INTO dbo.Cities VALUES (N'Талас');`, sql: `SELECT c.LastName
FROM Clients c
JOIN OtherBase.dbo.Cities t ON t.City COLLATE DATABASE_DEFAULT = c.City COLLATE DATABASE_DEFAULT;` },
      { h: 'Сразу создать #таблицу правильно', sql: `CREATE TABLE #c (City nvarchar(50) COLLATE DATABASE_DEFAULT);
INSERT INTO #c VALUES (N'Ош');
SELECT COUNT(*) AS Cnt FROM Clients c JOIN #c t ON t.City = c.City;` }
    ],
    see: ['collation', 'type-table'], lesson: 'm18l2' });

  E(512, { aka: ['вложенный запрос вернул больше одного значения', 'Subquery returned more than 1 value'], short: 'Подзапрос дал несколько строк там, где нужно одно значение',
    syntax: 'Вложенный запрос вернул больше одного значения. Это запрещено, когда вложенный запрос следует после =, !=, <, <=, >, >= или используется в качестве выражения.',
    params: [
      ['WHERE x = (…)', 'замените <code>=</code> на <code>IN</code>'],
      ['В SELECT', 'решите, какое значение нужно: <code>MAX</code>, <code>TOP (1) … ORDER BY</code>, <code>STRING_AGG</code>'],
      ['Триггер', 'написан в расчёте на одну строку, а изменили сразу много']
    ],
    body: '<p>Коварна тем, что вчера запрос работал: ошибка появляется, когда в данных нашёлся клиент со вторым счётом.</p>',
    examples: [
      { h: 'У клиента два счёта', expectError: true, sql: `SELECT c.LastName, (SELECT a.Balance FROM Accounts a WHERE a.ClientID = c.ClientID) AS Balance
FROM Clients c;` },
      { h: 'Одно значение на клиента', sql: `SELECT TOP (4) c.LastName,
    (SELECT SUM(a.Balance) FROM Accounts a WHERE a.ClientID = c.ClientID AND a.Currency = 'KGS') AS Balance
FROM Clients c
ORDER BY c.ClientID;` }
    ],
    see: ['subquery', 'in', 'apply', 'err-116'], lesson: 'm10l1' });

  E(515, { aka: ['не удалось вставить NULL', 'Cannot insert the value NULL into column', 'column does not allow nulls'], short: 'Обязательный столбец остался без значения',
    syntax: 'Не удалось вставить значение NULL в столбец "City", таблица "Bank.dbo.Clients"; в столбце запрещены значения NULL. Ошибка в INSERT.',
    params: [
      ['Пропущен столбец', 'его нет в списке <code>INSERT</code>, и у него нет <code>DEFAULT</code>'],
      ['Пришёл NULL', 'из файла или из <code>LEFT JOIN</code>'],
      ['UPDATE … SET x = (подзапрос)', 'подзапрос ничего не нашёл и дал <code>NULL</code>']
    ],
    examples: [
      { h: 'Нет обязательных столбцов', write: true, expectError: true, sql: `INSERT INTO LoanProducts (ProductID, ProductName) VALUES (7, N'Зелёный кредит');` },
      { h: 'Какие столбцы обязательны', sql: `SELECT c.name, TYPE_NAME(c.user_type_id) AS TypeName
FROM sys.columns c
WHERE c.object_id = OBJECT_ID('dbo.LoanProducts')
  AND c.is_nullable = 0 AND c.is_identity = 0 AND c.default_object_id = 0;` }
    ],
    see: ['null-type', 'isnull', 'err-213'], lesson: 'm16l1' });

  E(529, { aka: ['явное преобразование не разрешено', 'Explicit conversion from data type to is not allowed'], short: 'Такого преобразования нет совсем, даже через CAST',
    syntax: 'Явное преобразование из типа данных int в xml не разрешено.',
    body: '<p>Идите через промежуточный тип, чаще всего через текст. <code>TRY_CAST</code> эту ошибку не гасит: преобразование запрещено правилами, а не данными.</p>',
    examples: [
      { h: 'int в date', expectError: true, sql: 'SELECT CAST(20260315 AS date) AS D;' },
      { h: 'Через текст', sql: 'SELECT CAST(CAST(20260315 AS char(8)) AS date) AS D;' }
    ],
    see: ['cast', 'conversions', 'err-257'], lesson: 'm05l1' });

  E(530, { aka: ['максимальная рекурсия 100', 'maximum recursion 100 has been exhausted'], short: 'Рекурсивный CTE сделал больше 100 шагов',
    syntax: 'Выполнение инструкции прервано. Максимальная рекурсия 100 была исчерпана до завершения инструкции.',
    body: '<p>Либо шагов действительно нужно больше — поднимите предел через <code>OPTION (MAXRECURSION n)</code>, либо рекурсия бесконечная: нет условия остановки или в данных круг.</p>',
    examples: [
      { h: '365 дней', expectError: true, sql: `WITH d AS (
    SELECT CAST('20260101' AS date) AS D
    UNION ALL
    SELECT DATEADD(day, 1, D) FROM d WHERE D < '20261231'
)
SELECT COUNT(*) AS Days FROM d;` },
      { h: 'Предел поднят', sql: `WITH d AS (
    SELECT CAST('20260101' AS date) AS D
    UNION ALL
    SELECT DATEADD(day, 1, D) FROM d WHERE D < '20261231'
)
SELECT COUNT(*) AS Days FROM d
OPTION (MAXRECURSION 366);` }
    ],
    see: ['recursive-cte', 'option', 'generate-series'], lesson: 'm12l2' });

  E(535, { aka: ['переполнение datediff', 'The datediff function resulted in an overflow'], short: 'Между датами слишком много секунд или миллисекунд для int',
    syntax: 'Функция datediff вызвала переполнение. Число частей даты, разделяющих два экземпляра даты/времени, слишком велико. Попробуйте использовать функцию datediff с менее точной частью даты.',
    body: '<p>Предел <code>int</code> — это 24 дня в миллисекундах и 68 лет в секундах. Берите <code>DATEDIFF_BIG</code> или более крупную единицу.</p>',
    examples: [
      { h: 'Миллисекунды за год', expectError: true, sql: `SELECT DATEDIFF(millisecond, '20260101', '20270101') AS Ms;` },
      { h: 'Исправлено', sql: `SELECT DATEDIFF_BIG(millisecond, '20260101', '20270101') AS Ms;` }
    ],
    see: ['datediff', 'int'], lesson: 'm06l2' });

  E(537, { aka: ['недопустимый параметр длины', 'Invalid length parameter passed to the LEFT or SUBSTRING function', '536'], short: 'LEFT или SUBSTRING получили отрицательную длину',
    syntax: 'Недопустимый параметр длины, переданный функции LEFT или SUBSTRING.',
    body: '<p>Почти всегда виноват <code>CHARINDEX(…) - 1</code>: разделителя в строке нет, <code>CHARINDEX</code> вернул 0, получилось −1.</p>',
    examples: [
      { h: 'Не у всех есть пробел', expectError: true, sql: `SELECT SUBSTRING(RawName, 1, CHARINDEX(N' ', RawName) - 1) AS LastName FROM ImportRaw;` },
      { h: 'Исправлено: добавили пробел в конец', sql: `SELECT TOP (5) RawName, SUBSTRING(RawName, 1, CHARINDEX(N' ', RawName + N' ') - 1) AS LastName
FROM ImportRaw
ORDER BY RowID DESC;` }
    ],
    see: ['substring', 'charindex', 'left-right'], lesson: 'm05l2' });

  E(544, { aka: ['IDENTITY_INSERT имеет значение OFF', 'Cannot insert explicit value for identity column'], short: 'Попытка самому задать номер в столбце IDENTITY',
    syntax: 'Невозможно вставить явное значение для столбца идентификаторов в таблице "Requests", если параметр IDENTITY_INSERT имеет значение OFF.',
    body: '<p>Обычно столбец просто убирают из <code>INSERT</code>: номер даст сервер. Если переносите данные со старыми номерами, разрешите ручные номера на время загрузки.</p>',
    examples: [
      { h: 'Номер вручную', write: true, expectError: true, setup: 'CREATE TABLE Requests (RequestID int IDENTITY PRIMARY KEY, Txt nvarchar(50));', sql: `INSERT INTO Requests (RequestID, Txt) VALUES (15, N'Справка');` },
      { h: 'Перенос со старыми номерами', write: true, setup: 'CREATE TABLE Requests (RequestID int IDENTITY PRIMARY KEY, Txt nvarchar(50));', sql: `SET IDENTITY_INSERT Requests ON;
INSERT INTO Requests (RequestID, Txt) VALUES (15, N'Справка');
SET IDENTITY_INSERT Requests OFF;

INSERT INTO Requests (Txt) VALUES (N'Выписка');
SELECT * FROM Requests;` }
    ],
    tips: ['Включить параметр в сеансе можно только для одной таблицы. Не забудьте выключить.'],
    see: ['ident-current', 'err-545', 'err-8101'], lesson: 'm17l3' });

  E(545, { aka: ['IDENTITY_INSERT включен, а номера нет', 'Explicit value must be specified for identity column'], short: 'IDENTITY_INSERT включён, а номер в INSERT не указан',
    syntax: 'Явное значение должно быть указано для столбца идентификаторов в таблице "Requests", когда параметр IDENTITY_INSERT имеет значение ON.',
    body: '<p>Кто-то включил ручные номера и забыл выключить. Параметр действует до конца сеанса.</p>',
    examples: [
      { h: 'Забыли выключить', write: true, expectError: true, setup: 'CREATE TABLE Requests (RequestID int IDENTITY PRIMARY KEY, Txt nvarchar(50));', sql: `SET IDENTITY_INSERT Requests ON;
INSERT INTO Requests (Txt) VALUES (N'Выписка');` },
      { h: 'Исправлено', write: true, setup: 'CREATE TABLE Requests (RequestID int IDENTITY PRIMARY KEY, Txt nvarchar(50));', sql: `SET IDENTITY_INSERT Requests OFF;
INSERT INTO Requests (Txt) VALUES (N'Выписка');
SELECT * FROM Requests;` }
    ],
    see: ['err-544', 'err-8101'], lesson: 'm17l3' });

  E(550, { aka: ['WITH CHECK OPTION', 'the target view either specifies WITH CHECK OPTION'], short: 'Через представление записали строку, которую оно само не показывает',
    syntax: 'Попытка вставки или обновления завершилась неудачей, так как целевое представление либо указывает параметр WITH CHECK OPTION, либо относится к представлению, в котором указан параметр WITH CHECK OPTION, и одна или несколько строк, полученных в результате операции, не определены ограничением CHECK OPTION.',
    examples: [
      { h: 'Клиент уехал из представления', write: true, expectError: true, setup: `CREATE VIEW vOsh AS SELECT ClientID, LastName, City FROM Clients WHERE City = N'Ош' WITH CHECK OPTION;`, sql: `UPDATE vOsh SET City = N'Талас' WHERE ClientID = 2;`, note: 'После изменения строка пропала бы из vOsh. Меняйте саму таблицу: UPDATE Clients.' }
    ],
    tips: ['Без <code>WITH CHECK OPTION</code> строка молча изменилась бы и пропала из представления — это обычно хуже ошибки.'],
    see: ['err-271'], lesson: 'm20l1' });

  E(701, { own: 1, aka: ['недостаточно памяти', 'insufficient system memory'], short: 'Серверу не хватило памяти на запрос',
    syntax: 'Недостаточно системной памяти в пуле ресурсов "default" для выполнения этого запроса.',
    body: '<p>Запрос, который упал, не обязательно виноват: память мог занять соседний. Разовый случай можно просто повторить. Если повторяется, администратор проверяет <code>max server memory</code>, тяжёлые запросы с большой сортировкой и другие программы на том же компьютере.</p>',
    examples: [{ h: 'Кто сейчас держит память', noRun: true, sql: `SELECT TOP (5) session_id, requested_memory_kb / 1024 AS RequestedMB,
    granted_memory_kb / 1024 AS GrantedMB
FROM sys.dm_exec_query_memory_grants
ORDER BY requested_memory_kb DESC;` }],
    see: ['option', 'err-1105'], lesson: 'm31l3' });

  E(824, { own: 1, aka: ['823', 'повреждение базы', 'logical consistency-based I/O error', 'I/O error'], short: 'Сервер прочитал повреждённую страницу базы',
    syntax: 'SQL Server обнаружил логическую ошибку ввода-вывода, связанную с согласованностью: …. Произошло это при чтении страницы (1:12345) базы данных с идентификатором 7 …',
    params: [
      ['823', 'Windows не смогла прочитать или записать файл: диск, контроллер, сеть до хранилища'],
      ['824', 'прочитать удалось, но содержимое неверное'],
      ['825', 'прочиталось не с первого раза: предупреждение, что диск скоро откажет']
    ],
    body: '<p>Не отключайте базу и не чините наугад. По порядку: сделать копию того, что есть, выполнить <code>DBCC CHECKDB</code>, проверить диск, восстановиться из последней хорошей копии. Параметр <code>REPAIR_ALLOW_DATA_LOSS</code> — последнее средство: он удаляет данные.</p>',
    examples: [{ h: 'Проверить базу', sql: `DBCC CHECKDB ('Bank') WITH NO_INFOMSGS, ALL_ERRORMSGS;

SELECT * FROM msdb.dbo.suspect_pages;`, note: 'Нет сообщений и пустая таблица — повреждений нет.' }],
    see: ['err-3201', 'databasepropertyex'], lesson: 'm31l2' });

  E(911, { aka: ['база данных не существует', 'Database does not exist'], short: 'Базы с таким именем на этом сервере нет',
    syntax: 'База данных "Bnak" не существует. Проверьте правильность имени.',
    examples: [
      { h: 'Опечатка в USE', expectError: true, sql: 'USE Bnak;' },
      { h: 'Проверить имя', sql: `SELECT DB_NAME() AS CurrentDb, DB_ID('Bank') AS Found, DB_ID('Bnak') AS Missing;` }
    ],
    tips: ['Имя верное, а базы нет? Проверьте, к тому ли серверу вы подключены: <code>SELECT @@SERVERNAME</code>.'],
    see: ['db-name', 'err-4060', 'err-916'], lesson: 'm28l1' });

  E(916, { own: 1, aka: ['нет доступа к базе', 'is not able to access the database under the current security context'], short: 'На сервер вас пустили, а в эту базу — нет',
    syntax: 'Участник-сервер "BANK\\aigul" не может получить доступ к базе данных "Bank" в текущем контексте безопасности.',
    body: '<p>Логину не создали пользователя в этой базе. Делает администратор. Ещё так бывает внутри <code>EXECUTE AS USER</code>: такой пользователь живёт только в своей базе.</p>',
    examples: [{ h: 'Дать доступ', write: true, setup: `CREATE LOGIN [BANK\\aigul] FROM WINDOWS;`, sql: `USE Bank;
CREATE USER [BANK\\aigul] FOR LOGIN [BANK\\aigul];
ALTER ROLE db_datareader ADD MEMBER [BANK\\aigul];` }],
    see: ['err-4060', 'err-229', 'user-name'], lesson: 'm29l1' });
})();
