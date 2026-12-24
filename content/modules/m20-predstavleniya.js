/* Модуль 20. Представления, синонимы, временные объекты */
COURSE.addModule({
  id: 'm20', num: 20, part: 'dev',
  title: 'Представления, синонимы, временные объекты',
  short: 'Сложный запрос под коротким именем, промежуточные таблицы на время работы и порядок в базе: схемы, синонимы, свои типы.',
  goal: '<p>Один и тот же запрос с четырьмя соединениями лежит у шести сотрудников, и у каждого он немного другой. Поэтому и цифры в отчётах разные. В этом модуле вы дадите запросу <b>имя</b> и положите его в базу, научитесь выбирать, где хранить промежуточный результат, и наведёте порядок там, где таблиц стало слишком много.</p>',
  read: [
    ['Документация Microsoft: CREATE VIEW', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/create-view-transact-sql'],
    ['Документация Microsoft: индексированные представления', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/views/create-indexed-views'],
    ['Документация Microsoft: тип table, табличные переменные', 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/table-transact-sql'],
    ['Документация Microsoft: синонимы', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/synonyms/synonyms-database-engine'],
    ['Документация Microsoft: CREATE SCHEMA', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/create-schema-transact-sql']
  ],
  lessons: [
    /* ---------------------------------------------------------------- 1 */
    {
      id: 'm20l1', title: 'Представление: запрос, у которого есть имя', minutes: 17,
      steps: [
        {
          t: 'text', title: 'Шесть версий одного запроса',
          html: `<p>Отдел отчётов каждое утро берёт клиентов с открытыми счетами. Запрос передавали друг другу в письмах, и теперь у одного в нём есть условие <code>CloseDate IS NULL</code>, а у другого нет. Начальник спрашивает, почему итоги не сходятся.</p>
<p><b>Представление (view)</b> — это <code>SELECT</code>, который сохранили в базе под именем. Дальше к нему обращаются как к обычной таблице:</p>
<pre class="sql">CREATE VIEW dbo.vClientAccounts
AS
SELECT … ;            -- любой запрос
GO

SELECT * FROM dbo.vClientAccounts WHERE City = N'Ош';</pre>
<div class="key"><b>Главное</b>Представление хранит <b>текст запроса, а не строки</b>. Каждый раз, когда вы его читаете, сервер выполняет запрос заново, и данные всегда свежие. Это окно, через которое видно таблицы, а не их копия.</div>
<p><code>CREATE VIEW</code> должна быть первой командой в пакете. Поэтому до и после неё ставят <code>GO</code> — разделитель, по которому редактор режет скрипт на части.</p>`
        },
        {
          t: 'example', title: 'Создаём и читаем', write: true,
          sql: `CREATE VIEW dbo.vClientAccounts
AS
SELECT c.ClientID,
       c.LastName + N' ' + c.FirstName AS ClientName,
       c.City, a.AccountNumber, a.Currency, a.Balance
FROM dbo.Clients c
JOIN dbo.Accounts a ON a.ClientID = c.ClientID
WHERE a.CloseDate IS NULL;
GO

SELECT City, COUNT(*) AS Accounts, SUM(Balance) AS Total
FROM dbo.vClientAccounts
WHERE Currency = 'KGS'
GROUP BY City
ORDER BY Total DESC;`,
          after: `<p>Соединение и условие «счёт открыт» спрятаны внутри. Тот, кто строит отчёт, уже не может о них забыть.</p><p>У каждого столбца представления должно быть имя: уберите <code>AS ClientName</code> — получите ошибку 4511. А если перед <code>CREATE VIEW</code> поставить любой <code>SELECT</code> и не разделить их словом <code>GO</code>, будет ошибка 111.</p>`
        },
        {
          t: 'text', title: 'Что представление даёт и чего не даёт',
          html: `<ul><li><b>Одна версия правды.</b> Правило «что считать открытым счётом» написано в одном месте. Изменили его — изменились все отчёты.</li>
<li><b>Меньше столбцов.</b> Оператору дают представление без телефона и паспорта, а доступ к самой таблице не дают (подробно — модуль 29).</li>
<li><b>Старое имя для старых программ.</b> Таблицу разделили на две, а представление с прежним именем собирает её обратно.</li></ul>
<p>Чего ждать не стоит:</p>
<ul><li>Представление <b>не ускоряет</b> запрос: внутри выполняется тот же <code>SELECT</code>.</li>
<li>В него <b>нельзя передать параметр</b>. Фильтр пишут снаружи, в <code>WHERE</code>. Если нужен именно параметр, берут табличную функцию (модуль 23).</li>
<li>Внутри нельзя <code>ORDER BY</code> без <code>TOP</code>: ошибка 1033. Порядок строк задаёт тот, кто читает.</li>
<li>Представление поверх представления поверх представления — плохая лестница. Два этажа ещё понятны, на пятом никто не знает, что на самом деле читает сервер.</li></ul>`
        },
        {
          t: 'example', title: 'Изменить: CREATE OR ALTER', write: true,
          setup: `CREATE VIEW dbo.vBigLoans AS SELECT LoanID, ClientID, Amount FROM dbo.Loans WHERE Amount >= 500000;`,
          html: '<p>Представление <code>dbo.vBigLoans</code> уже есть. Банк решил считать крупными кредиты от миллиона и показывать ещё и статус.</p>',
          sql: `CREATE OR ALTER VIEW dbo.vBigLoans
AS
SELECT LoanID, ClientID, Amount, Status
FROM dbo.Loans
WHERE Amount >= 1000000;
GO

SELECT Status, COUNT(*) AS Loans, SUM(Amount) AS Total
FROM dbo.vBigLoans
GROUP BY Status;

SELECT OBJECT_DEFINITION(OBJECT_ID('dbo.vBigLoans')) AS SavedText;`,
          after: `<p><code>CREATE OR ALTER</code> (SQL Server 2016 SP1 и новее) создаёт представление, а если оно есть — заменяет. Выданные на него права сохраняются. После <code>DROP</code> и <code>CREATE</code> права пришлось бы выдавать заново.</p><p>Последний запрос показывает сохранённый текст: так читают чужие представления.</p>`
        },
        {
          t: 'example', title: 'Ловушка: SELECT * внутри', write: true,
          html: '<p>Кажется, что со звёздочкой представление само подхватит новые столбцы. Проверим.</p>',
          sql: `CREATE VIEW dbo.vBranches AS SELECT * FROM dbo.Branches;
GO

ALTER TABLE dbo.Branches ADD Phone varchar(20) NULL;
GO

SELECT TOP (2) * FROM dbo.vBranches;     -- столбца Phone нет

EXEC sp_refreshview 'dbo.vBranches';

SELECT TOP (2) * FROM dbo.vBranches;     -- теперь есть`,
          after: `<p>Список столбцов сервер запоминает в момент создания. Новый столбец таблицы появится только после <code>sp_refreshview</code>. Хуже, если столбец <b>удалили</b> или добавили в таблицу, которая стоит в соединении первой: названия могут съехать, и под заголовком «Город» окажется адрес.</p><p>Поэтому в представлениях столбцы перечисляют по именам.</p>`
        },
        {
          t: 'text', title: 'Менять данные через представление',
          html: `<p><code>UPDATE</code>, <code>INSERT</code> и <code>DELETE</code> работают и с представлением: изменится таблица под ним. Но сервер должен однозначно понять, какую строку какой таблицы менять. Поэтому нельзя:</p>
<ul><li>менять вычисляемый столбец или представление с <code>GROUP BY</code>, <code>DISTINCT</code>, итогами — ошибка 4406;</li>
<li>одной командой менять столбцы двух таблиц — ошибка 4405.</li></ul>
<p>Есть и тонкость. Через представление «клиенты Оша» можно поменять клиенту город на Нарын — и он тут же исчезнет из этого представления. Чтобы такого не было, в конце дописывают <b><code>WITH CHECK OPTION</code></b>: изменить строку так, чтобы она перестала подходить под <code>WHERE</code>, не получится.</p>`
        },
        {
          t: 'example', title: 'Окно только на своих клиентов', write: true, expectError: true,
          sql: `CREATE VIEW dbo.vOshClients
AS
SELECT ClientID, LastName, FirstName, City, Phone
FROM dbo.Clients
WHERE City = N'Ош'
WITH CHECK OPTION;
GO

UPDATE dbo.vOshClients SET Phone = '+996555000001' WHERE ClientID = 2;   -- меняется таблица Clients

UPDATE dbo.vOshClients SET City = N'Нарын' WHERE ClientID = 2;           -- строка ушла бы из окна

SELECT ClientID, City, Phone FROM dbo.Clients WHERE ClientID = 2;`,
          after: `<p>Телефон изменился в самой таблице <code>Clients</code>. Город — нет: ошибка <b>550</b>, строка перестала бы подходить под условие. Уберите <code>WITH CHECK OPTION</code> и запустите снова: клиент уедет в Нарын и пропадёт из представления.</p>`
        },
        {
          t: 'quiz', id: 'm20l1q1',
          q: '<p>В 9:00 вы создали представление <code>vBalances</code> с остатками счетов. В 10:00 один из остатков изменился. Что покажет <code>SELECT * FROM vBalances</code> в 11:00?</p>',
          options: ['Остатки на 9:00', 'Остатки на 11:00', 'Ошибку: представление устарело', 'Остатки на 10:00, если выполнить <code>sp_refreshview</code>'],
          answer: 1,
          explain: 'Представление — это сохранённый запрос. Он выполнится в 11:00 и прочитает то, что лежит в таблице сейчас. sp_refreshview обновляет список столбцов, а не данные.'
        },
        {
          t: 'text', title: 'SCHEMABINDING и представление, которое хранит строки',
          html: `<p>Обычное представление не мешает удалить таблицу под собой: оно просто сломается при следующем чтении, ошибка 4413. Чтобы связать их крепко, пишут <code>WITH SCHEMABINDING</code>. Тогда нельзя удалить таблицу или столбец, на которых представление держится. Имена таблиц внутри — обязательно со схемой (<code>dbo.Accounts</code>), звёздочка запрещена.</p>
<p>На таком представлении можно построить <b>уникальный кластеризованный индекс</b>, и оно станет <b>индексированным (indexed view)</b>: сервер один раз посчитает результат, сохранит его и будет поправлять при каждом изменении таблиц. Чтение итогов становится мгновенным.</p>
<div class="warn"><b>За скорость платит запись</b>Теперь каждая вставка в <code>Accounts</code> меняет ещё и сохранённые итоги. Подходит для таблиц, которые много читают и редко меняют.</div>
<p>Требований много: с <code>GROUP BY</code> нужен столбец <code>COUNT_BIG(*)</code>, нельзя <code>LEFT JOIN</code>, <code>DISTINCT</code>, <code>MIN</code>, <code>MAX</code>, <code>AVG</code>, подзапросы, <code>GETDATE()</code>. В редакции Standard читайте его с подсказкой <code>WITH (NOEXPAND)</code>, иначе сервер пойдёт в обычные таблицы.</p>`
        },
        {
          t: 'example', title: 'Итоги, посчитанные заранее', write: true, expectError: true,
          sql: `CREATE VIEW dbo.vAccountTotals
WITH SCHEMABINDING
AS
SELECT Currency, AccountType,
       COUNT_BIG(*) AS Cnt,
       SUM(Balance) AS Total
FROM dbo.Accounts
GROUP BY Currency, AccountType;
GO

CREATE UNIQUE CLUSTERED INDEX UX_vAccountTotals
ON dbo.vAccountTotals (Currency, AccountType);
GO

SELECT Currency, SUM(Cnt) AS Accounts, SUM(Total) AS Total
FROM dbo.vAccountTotals WITH (NOEXPAND)
GROUP BY Currency;

ALTER TABLE dbo.Accounts DROP COLUMN Balance;   -- на нём держится представление`,
          after: `<p>На большой базе вместо миллионов счетов сервер прочитал бы шестнадцать готовых строк. А столбец <code>Balance</code> теперь не удалить: ошибка <b>5074</b> называет представление, которое его держит. Измените <code>COUNT_BIG(*)</code> на <code>COUNT(*)</code> — индекс не создастся.</p>`
        }
      ],
      training: [
        {
          t: 'task', id: 'm20l1t1', title: 'Действующие кредиты под именем', write: true,
          text: `<p>Создайте представление <code>dbo.vActiveLoans</code>: кредиты, которые ещё не погашены (<code>Status</code> не равен «Погашен»). Столбцы: <code>LoanID</code>, <code>ClientID</code>, <code>Amount</code>, <code>Status</code>, <code>DaysOverdue</code>.</p>`,
          solution: `CREATE VIEW dbo.vActiveLoans
AS
SELECT LoanID, ClientID, Amount, Status, DaysOverdue
FROM dbo.Loans
WHERE Status <> N'Погашен';`,
          hint: 'CREATE VIEW имя AS и обычный SELECT.',
          probe: [
            { sql: 'SELECT LoanID, ClientID, Amount, Status, DaysOverdue FROM dbo.vActiveLoans;', msg: 'Представление должно показывать все непогашенные кредиты' },
            { sql: `UPDATE dbo.Loans SET Status = N'Погашен' WHERE LoanID = 7001; SELECT COUNT(*) AS Cnt FROM dbo.vActiveLoans;`, msg: 'Погасили кредит — он должен сразу исчезнуть из представления' }
          ],
          wrong: [`CREATE VIEW dbo.vActiveLoans AS SELECT LoanID, ClientID, Amount, Status, DaysOverdue FROM dbo.Loans WHERE Status = N'Активен';`, `SELECT LoanID, ClientID, Amount, Status, DaysOverdue INTO dbo.vActiveLoans FROM dbo.Loans WHERE Status <> N'Погашен';`],
          alsoOk: [`CREATE OR ALTER VIEW vActiveLoans (LoanID, ClientID, Amount, Status, DaysOverdue) AS SELECT LoanID, ClientID, Amount, Status, DaysOverdue FROM Loans WHERE Status IN (N'Активен', N'Просрочен');`]
        },
        {
          t: 'task', id: 'm20l1t2', title: 'Филиалы вместе с пустыми', write: true,
          text: '<p>Представление <code>dbo.vBranchClients</code> показывает название филиала <code>BranchName</code> и число его клиентов <code>Clients</code>. Но филиалов, где клиентов нет, в нём не видно. Исправьте представление: такие филиалы должны быть в списке с нулём.</p>',
          setup: `INSERT INTO Branches (BranchID, BranchName, City, Address, OpenDate) VALUES (9, N'Токмокский филиал', N'Токмок', N'ул. Ленина, 1', '20261101');
GO
CREATE VIEW dbo.vBranchClients AS
SELECT b.BranchName, COUNT(*) AS Clients
FROM dbo.Branches b JOIN dbo.Clients c ON c.BranchID = b.BranchID
GROUP BY b.BranchName;`,
          starter: `CREATE OR ALTER VIEW dbo.vBranchClients
AS
SELECT b.BranchName, COUNT(*) AS Clients
FROM dbo.Branches b
JOIN dbo.Clients c ON c.BranchID = b.BranchID
GROUP BY b.BranchName;`,
          solution: `CREATE OR ALTER VIEW dbo.vBranchClients
AS
SELECT b.BranchName, COUNT(c.ClientID) AS Clients
FROM dbo.Branches b
LEFT JOIN dbo.Clients c ON c.BranchID = b.BranchID
GROUP BY b.BranchName;`,
          hint: 'LEFT JOIN сохранит все филиалы. А считать нужно столбец клиента, а не звёздочку: иначе вместо нуля получится 1.',
          probe: [{ sql: 'SELECT BranchName, Clients FROM dbo.vBranchClients;', msg: 'Все филиалы, у нового — 0 клиентов' }],
          wrong: ['CREATE OR ALTER VIEW dbo.vBranchClients AS SELECT b.BranchName, COUNT(*) AS Clients FROM dbo.Branches b LEFT JOIN dbo.Clients c ON c.BranchID = b.BranchID GROUP BY b.BranchName;'],
          alsoOk: ['ALTER VIEW dbo.vBranchClients AS SELECT b.BranchName, (SELECT COUNT(*) FROM dbo.Clients c WHERE c.BranchID = b.BranchID) AS Clients FROM dbo.Branches b;', 'DROP VIEW dbo.vBranchClients;\nGO\nCREATE VIEW dbo.vBranchClients AS SELECT b.BranchName, COUNT(c.ClientID) AS Clients FROM dbo.Branches b LEFT JOIN dbo.Clients c ON c.BranchID = b.BranchID GROUP BY b.BranchName;']
        },
        {
          t: 'task', id: 'm20l1t3', title: 'Только свои счета', write: true,
          text: `<p>Сотрудник валютного отдела работает только со счетами в долларах. Создайте представление <code>dbo.vUsdAccounts</code> со столбцами <code>AccountID</code>, <code>AccountNumber</code>, <code>Currency</code>, <code>Balance</code> по счетам в <code>USD</code>. Через него можно менять остаток, но нельзя превратить долларовый счёт в счёт другой валюты.</p>`,
          solution: `CREATE VIEW dbo.vUsdAccounts
AS
SELECT AccountID, AccountNumber, Currency, Balance
FROM dbo.Accounts
WHERE Currency = 'USD'
WITH CHECK OPTION;`,
          hint: 'Последняя строка — WITH CHECK OPTION.',
          probe: [
            { sql: 'SELECT AccountID, AccountNumber, Currency, Balance FROM dbo.vUsdAccounts;', msg: 'В представлении только долларовые счета' },
            { sql: 'UPDATE dbo.vUsdAccounts SET Balance = 777 WHERE AccountID = 1003; SELECT AccountID, Balance FROM dbo.Accounts WHERE AccountID = 1003;', msg: 'Остаток через представление меняться должен' },
            { sql: `UPDATE dbo.vUsdAccounts SET Currency = 'EUR' WHERE AccountID = 1003;`, msg: 'Сменить валюту через представление должно быть нельзя' }
          ],
          wrong: [`CREATE VIEW dbo.vUsdAccounts AS SELECT AccountID, AccountNumber, Currency, Balance FROM dbo.Accounts WHERE Currency = 'USD';`, `CREATE VIEW dbo.vUsdAccounts AS SELECT AccountID, AccountNumber, Currency, Balance FROM dbo.Accounts WITH CHECK OPTION;`],
          alsoOk: [`CREATE VIEW vUsdAccounts WITH SCHEMABINDING AS SELECT AccountID, AccountNumber, Currency, Balance FROM dbo.Accounts WHERE Currency = 'USD' WITH CHECK OPTION;`]
        },
        {
          t: 'quiz', id: 'm20l1t4',
          q: '<p>Отчёт по представлению работает 40 секунд. Коллега предлагает: «Сделаем из него ещё одно представление, попроще, будет быстрее». Поможет?</p>',
          options: ['Да, короткие запросы выполняются быстрее', 'Нет: сервер всё равно выполнит оба запроса внутри', 'Да, если во втором представлении меньше столбцов', 'Поможет, если добавить внутрь ORDER BY'],
          answer: 1,
          explain: 'Представление — это имя запроса, а не сохранённый результат. Ускоряют сам запрос и индексы (модуль 25), а для готовых итогов есть индексированное представление.'
        },
        {
          t: 'quiz', id: 'm20l1t5',
          q: '<p>Нужно, чтобы никто не смог случайно удалить из таблицы столбец, на котором держится представление. Что выбрать?</p>',
          options: ['<code>WITH CHECK OPTION</code>', '<code>WITH SCHEMABINDING</code>', '<code>sp_refreshview</code>', '<code>CREATE OR ALTER</code>'],
          answer: 1,
          explain: 'SCHEMABINDING привязывает представление к таблице: сервер откажется удалять или менять столбец, который в нём используется. CHECK OPTION следит за строками, а не за устройством таблицы.'
        }
      ]
    },
    /* ---------------------------------------------------------------- 2 */
    {
      id: 'm20l2', title: 'CTE, @таблица, #таблица, ##таблица: что выбрать', minutes: 15,
      steps: [
        {
          t: 'text', title: 'Куда положить промежуточный результат',
          html: `<p>Отчёт строится в пять шагов, и результат второго шага нужен дважды. Считать его заново — долго, создавать для этого настоящую таблицу — мусорить в базе. Для таких случаев есть четыре инструмента. С CTE и <code>#таблицами</code> вы познакомились в модуле 12, теперь соберём полную картину:</p>
<table><tr><th></th><th>CTE</th><th>@таблица</th><th>#таблица</th><th>##таблица</th></tr>
<tr><td>Как создать</td><td><code>WITH t AS (…)</code></td><td><code>DECLARE @t TABLE (…)</code></td><td><code>CREATE TABLE #t (…)</code> или <code>SELECT … INTO #t</code></td><td>как <code>#t</code>, но две решётки</td></tr>
<tr><td>Живёт</td><td>одну команду</td><td>до конца пакета (до <code>GO</code>)</td><td>до закрытия окна или <code>DROP</code></td><td>пока открыт сеанс, который её создал</td></tr>
<tr><td>Кто видит</td><td>эта команда</td><td>этот пакет</td><td>ваш сеанс, в том числе вызванные процедуры</td><td>все на сервере</td></tr>
<tr><td>Хранит строки</td><td>нет</td><td>да</td><td>да</td><td>да</td></tr></table>
<p>Обе решётки и <code>@таблица</code> лежат в служебной базе <b>tempdb</b>. То, что <code>@таблица</code> живёт «только в памяти», — распространённая ошибка.</p>`
        },
        {
          t: 'example', title: '#таблица: ключ, индекс и жизнь после GO',
          sql: `DROP TABLE IF EXISTS #Debtors;

CREATE TABLE #Debtors (
    ClientID int           NOT NULL PRIMARY KEY,
    Debt     decimal(15,2) NOT NULL,
    MaxDays  int           NOT NULL
);

INSERT INTO #Debtors (ClientID, Debt, MaxDays)
SELECT ClientID, SUM(Amount), MAX(DaysOverdue)
FROM Loans
WHERE Status = N'Просрочен'
GROUP BY ClientID;
GO

SELECT COUNT(*) AS Debtors, SUM(Debt) AS TotalDebt, MAX(MaxDays) AS MaxDays FROM #Debtors;

SELECT c.City, COUNT(*) AS Debtors, SUM(d.Debt) AS Debt
FROM #Debtors d
JOIN Clients c ON c.ClientID = d.ClientID
GROUP BY c.City
ORDER BY Debt DESC;`,
          after: `<p>Таблица создана с ключом, как настоящая: повтор клиента сервер бы не пустил, а соединение по <code>ClientID</code> пойдёт по индексу. <code>GO</code> её не удаляет. Первая строка нужна для повторного запуска в том же окне: иначе ошибка 2714 «уже существует».</p><p><code>SELECT … INTO</code> короче, но ключа не создаёт.</p>`
        },
        {
          t: 'example', title: '@таблица заканчивается на GO', expectError: true,
          sql: `DECLARE @Vip TABLE (ClientID int PRIMARY KEY, Note nvarchar(50));

INSERT INTO @Vip VALUES (15, N'Партнёр'), (87, N'Крупный вклад');

SELECT c.LastName, v.Note
FROM @Vip v
JOIN Clients c ON c.ClientID = v.ClientID;
GO

SELECT * FROM @Vip;   -- другой пакет: переменной уже нет`,
          after: `<p>До <code>GO</code> всё работает, после — ошибка <b>1087</b>. Табличная переменная ведёт себя как любая переменная. Удалять её не нужно, проверять «а вдруг уже есть» — тоже.</p><p>Ключ и <code>UNIQUE</code> задают прямо в <code>DECLARE</code>: потом ни <code>CREATE INDEX</code>, ни <code>ALTER TABLE</code> к ней не применить. И <code>SELECT … INTO @Vip</code> не бывает.</p>`
        },
        {
          t: 'example', title: 'ROLLBACK не трогает @таблицу',
          sql: `CREATE TABLE #Log (Msg nvarchar(50));
DECLARE @Log TABLE (Msg nvarchar(50));

BEGIN TRANSACTION;
    INSERT INTO #Log VALUES (N'шаг 1 выполнен');
    INSERT INTO @Log VALUES (N'шаг 1 выполнен');
ROLLBACK;

SELECT (SELECT COUNT(*) FROM #Log) AS InTempTable,
       (SELECT COUNT(*) FROM @Log) AS InTableVariable;`,
          after: `<p>Транзакцию отменили: из <code>#Log</code> строка исчезла, в <code>@Log</code> осталась. Это используют нарочно: ход работы пишут в табличную переменную, и если всё пришлось откатить, запись о том, что произошло, сохраняется.</p>`
        },
        {
          t: 'order', id: 'm20l2q1',
          q: '<p>Расставьте по времени жизни: от самого короткого к самому долгому.</p>',
          items: ['CTE', 'Табличная переменная @t', 'Временная таблица #t', 'Обычная таблица'],
          explain: 'CTE живёт одну команду, @t — один пакет, #t — весь сеанс, обычная таблица — пока её не удалят.'
        },
        {
          t: 'text', title: 'Почему большая @таблица тормозит',
          html: `<p>Перед выполнением сервер прикидывает, сколько строк ему встретится, и от этого выбирает способ. Для <code>#таблицы</code> он собирает <b>статистику</b> — краткое описание данных. Для <code>@таблицы</code> статистики нет.</p>
<ul><li>До SQL Server 2019 сервер считал, что в <code>@таблице</code> почти пусто: одна строка. План под одну строку для ста тысяч работает очень долго.</li>
<li>С SQL Server 2019 (уровень совместимости 150) он узнаёт настоящее число строк перед первым запросом. Стало лучше, но статистики по значениям всё равно нет.</li></ul>
<p>Отсюда простое правило:</p>
<table><tr><th>Ситуация</th><th>Берём</th></tr>
<tr><td>шаг нужен один раз и для понятности</td><td>CTE</td></tr>
<tr><td>короткий список, примерно до сотни строк; журнал, который переживёт откат; параметр процедуры</td><td><code>@таблица</code></td></tr>
<tr><td>много строк, результат нужен в нескольких запросах, нужны индексы</td><td><code>#таблица</code></td></tr>
<tr><td>показать данные другому сеансу</td><td><code>##таблица</code>, но почти всегда лучше обычная таблица</td></tr></table>
<div class="warn"><b>Не называйте ограничения в #таблицах</b><code>CONSTRAINT PK_Debtors PRIMARY KEY</code> в <code>#таблице</code> сработает у первого, а у второго, кто запустит тот же скрипт одновременно, упадёт: имена ограничений в tempdb общие. Просто <code>PRIMARY KEY</code> без имени — безопасно.</div>`
        },
        {
          t: 'quiz', id: 'm20l2q2',
          q: '<p>Процедура собирает 300 000 операций за месяц и потом три раза соединяет их с разными таблицами. Что взять для промежуточного результата?</p>',
          options: ['CTE: он короче всего', 'Табличную переменную: она живёт в памяти и поэтому быстрее', 'Временную таблицу <code>#t</code> с ключом', 'Глобальную <code>##t</code>, чтобы не создавать заново'],
          answer: 2,
          explain: 'Строк много и нужны они трижды. CTE посчитался бы три раза, @таблица осталась бы без статистики (и лежит она в tempdb, а не в памяти). Глобальная таблица одна на всех: два запуска одновременно помешают друг другу.'
        },
        {
          t: 'text', title: 'Мелочи, на которых спотыкаются',
          html: `<ul><li><code>#таблицу</code>, созданную <b>внутри процедуры</b>, снаружи не видно: она исчезает вместе с процедурой. Наоборот можно: создали снаружи, процедура её увидит.</li>
<li>Динамический SQL (<code>EXEC (N'…')</code>) видит вашу <code>#таблицу</code>, но не видит <code>@таблицу</code>.</li>
<li>Внешние ключи у <code>#таблиц</code> не действуют: сервер их молча пропускает.</li>
<li>В учебном тренажёре один запуск — один сеанс. Поэтому создавайте <code>#таблицу</code> и пользуйтесь ею в одном скрипте. В SSMS сеанс — это окно запроса.</li></ul>`
        }
      ],
      training: [
        {
          t: 'task', id: 'm20l2t1', title: 'Обороты с ключом',
          text: '<p>Создайте временную таблицу <code>#Turnover</code>: <code>AccountID int</code> — первичный ключ, <code>Total decimal(15,2)</code> — обязательный. Заполните её суммами проведённых операций (<code>Status</code> «Проведена») по каждому счёту за октябрь 2026 года. Затем одним запросом из неё выведите число счетов <code>Accounts</code> и общий оборот <code>Total</code>.</p>',
          solution: `CREATE TABLE #Turnover (
    AccountID int           NOT NULL PRIMARY KEY,
    Total     decimal(15,2) NOT NULL
);

INSERT INTO #Turnover (AccountID, Total)
SELECT AccountID, SUM(Amount)
FROM Transactions
WHERE Status = N'Проведена'
  AND TransDate >= '20261001' AND TransDate < '20261101'
GROUP BY AccountID;

SELECT COUNT(*) AS Accounts, SUM(Total) AS Total
FROM #Turnover;`,
          check: { names: true, require: [['CREATE\\s+TABLE\\s+#Turnover', 'Создайте таблицу командой CREATE TABLE #Turnover (…).'], ['PRIMARY\\s+KEY', 'Сделайте AccountID первичным ключом.']] },
          hint: 'Три команды: CREATE TABLE, INSERT … SELECT … GROUP BY, SELECT.',
          wrong: [`CREATE TABLE #Turnover (AccountID int PRIMARY KEY, Total decimal(15,2) NOT NULL); INSERT INTO #Turnover SELECT AccountID, SUM(Amount) FROM Transactions WHERE TransDate >= '20261001' AND TransDate < '20261101' GROUP BY AccountID; SELECT COUNT(*) AS Accounts, SUM(Total) AS Total FROM #Turnover;`],
          alsoOk: [`CREATE TABLE #Turnover (AccountID int NOT NULL, Total decimal(15,2) NOT NULL, PRIMARY KEY (AccountID)); INSERT #Turnover SELECT AccountID, SUM(Amount) FROM Transactions WHERE Status = N'Проведена' AND YEAR(TransDate) = 2026 AND MONTH(TransDate) = 10 GROUP BY AccountID; SELECT COUNT(AccountID) AS Accounts, SUM(Total) AS Total FROM #Turnover;`]
        },
        {
          t: 'task', id: 'm20l2t2', title: 'Список из письма',
          text: '<p>Прислали список: клиент 15 — скидка 5, клиент 87 — скидка 10, клиент 199 — скидка 7. Положите его в табличную переменную <code>@Discounts</code> (<code>ClientID int</code>, <code>Pct int</code>) и выведите для этих клиентов <code>ClientID</code>, <code>LastName</code>, <code>Pct</code> и общую сумму остатков на счетах в сомах <code>TotalKGS</code> (0, если таких счетов нет).</p>',
          solution: `DECLARE @Discounts TABLE (ClientID int PRIMARY KEY, Pct int NOT NULL);

INSERT INTO @Discounts (ClientID, Pct) VALUES (15, 5), (87, 10), (199, 7);

SELECT d.ClientID, c.LastName, d.Pct, ISNULL(SUM(a.Balance), 0) AS TotalKGS
FROM @Discounts d
JOIN Clients c ON c.ClientID = d.ClientID
LEFT JOIN Accounts a ON a.ClientID = d.ClientID AND a.Currency = 'KGS'
GROUP BY d.ClientID, c.LastName, d.Pct;`,
          check: { names: true, require: [['DECLARE\\s+@Discounts\\s+(AS\\s+)?TABLE', 'Объявите табличную переменную: DECLARE @Discounts TABLE (…).']] },
          hint: 'DECLARE @Discounts TABLE (…), затем INSERT, затем SELECT — всё в одном пакете, без GO.',
          wrong: [`DECLARE @Discounts TABLE (ClientID int, Pct int); INSERT INTO @Discounts VALUES (15, 5), (87, 10), (199, 7); SELECT d.ClientID, c.LastName, d.Pct, ISNULL(SUM(a.Balance), 0) AS TotalKGS FROM @Discounts d JOIN Clients c ON c.ClientID = d.ClientID LEFT JOIN Accounts a ON a.ClientID = d.ClientID GROUP BY d.ClientID, c.LastName, d.Pct;`],
          alsoOk: [`DECLARE @Discounts TABLE (ClientID int, Pct int); INSERT INTO @Discounts VALUES (15, 5), (87, 10), (199, 7); SELECT d.ClientID, c.LastName, d.Pct, (SELECT ISNULL(SUM(Balance), 0) FROM Accounts a WHERE a.ClientID = d.ClientID AND Currency = 'KGS') AS TotalKGS FROM @Discounts d JOIN Clients c ON c.ClientID = d.ClientID;`]
        },
        {
          t: 'task', id: 'm20l2t3', title: 'Почините скрипт',
          text: '<p>Скрипт считает кредиты по городам, но останавливается с ошибкой 1087. Исправьте его так, чтобы последний запрос выполнился. Сам <code>GO</code> оставьте: в большом скрипте он нужен.</p>',
          starter: `DECLARE @City TABLE (ClientID int, City nvarchar(50));

INSERT INTO @City
SELECT ClientID, City FROM Clients;
GO

SELECT t.City, COUNT(*) AS Loans
FROM @City t
JOIN Loans l ON l.ClientID = t.ClientID
GROUP BY t.City;`,
          solution: `CREATE TABLE #City (ClientID int, City nvarchar(50));

INSERT INTO #City
SELECT ClientID, City FROM Clients;
GO

SELECT t.City, COUNT(*) AS Loans
FROM #City t
JOIN Loans l ON l.ClientID = t.ClientID
GROUP BY t.City;`,
          check: { names: true, require: [['\\bGO\\b', 'Оставьте GO на месте.'], ['#\\w+', 'Нужен объект, который переживёт GO.']] },
          hint: 'Что живёт дольше одного пакета? Замените DECLARE @City TABLE на CREATE TABLE #City.',
          wrong: [`DECLARE @City TABLE (ClientID int, City nvarchar(50));\nINSERT INTO @City SELECT ClientID, City FROM Clients;\nSELECT t.City, COUNT(*) AS Loans FROM @City t JOIN Loans l ON l.ClientID = t.ClientID GROUP BY t.City;`],
          alsoOk: [`SELECT ClientID, City INTO #c FROM Clients;\nGO\nSELECT t.City, COUNT(*) AS Loans FROM #c t JOIN Loans l ON l.ClientID = t.ClientID GROUP BY t.City;`]
        },
        {
          t: 'quiz', id: 'm20l2t4',
          q: '<p>Внутри транзакции скрипт пишет ход работы в <code>#Log</code>. Случилась ошибка, выполнен <code>ROLLBACK</code>, и журнал пуст. Что изменить?</p>',
          options: ['Добавить в <code>#Log</code> первичный ключ', 'Писать ход работы в табличную переменную <code>@Log</code>', 'Назвать таблицу <code>##Log</code>', 'Выполнить <code>COMMIT</code> после <code>ROLLBACK</code>'],
          answer: 1,
          explain: 'ROLLBACK отменяет изменения во всех таблицах, включая # и ##. Табличная переменная — исключение: на неё откат не действует.'
        },
        {
          t: 'quiz', id: 'm20l2t5',
          q: '<p>Два сотрудника одновременно запустили один и тот же скрипт с <code>CREATE TABLE #Report (…)</code>. Помешают ли они друг другу?</p>',
          options: ['Да, второй получит ошибку «уже существует»', 'Нет: у каждого сеанса своя <code>#Report</code>', 'Нет, но оба будут писать в одну общую таблицу', 'Да, если у них одинаковый логин'],
          answer: 1,
          explain: 'Сервер сам дописывает к имени #таблицы уникальный хвост для каждого сеанса. А вот ##Report была бы общей.'
        }
      ]
    },
    /* ---------------------------------------------------------------- 3 */
    {
      id: 'm20l3', title: 'Схемы, синонимы и свои типы: порядок в базе', minutes: 14,
      steps: [
        {
          t: 'text', title: 'Триста таблиц в одной куче',
          html: `<p>Рабочая база растёт годами: <code>rep_Loans</code>, <code>tmp_Loans_2</code>, <code>Loans_old</code>, <code>hr_Staff</code>. Что можно трогать, а что нельзя, знает только тот, кто всё это создавал.</p>
<p><b>Схема (schema)</b> — это отдел внутри базы. Полное имя таблицы состоит из схемы и имени: <code>dbo.Loans</code>. Схема <code>dbo</code> есть всегда, остальные создают сами:</p>
<pre class="sql">CREATE SCHEMA report;
GO
CREATE VIEW report.LoansByCity AS … ;</pre>
<ul><li>В разных схемах могут жить таблицы с одинаковым именем: <code>dbo.Loans</code> и <code>archive.Loans</code>.</li>
<li>Права удобно выдавать сразу на схему: «отделу отчётов — читать всё в <code>report</code>» (модуль 29).</li>
<li>По имени сразу видно, чьё это: <code>staging.Clients</code> — сырая загрузка, на неё нельзя опираться.</li></ul>
<div class="tip"><b>Всегда пишите схему</b>Если написать просто <code>Loans</code>, сервер поищет таблицу сначала в схеме пользователя по умолчанию, а потом в <code>dbo</code>. Обычно это одно и то же, но в день, когда нет, вы прочитаете не ту таблицу.</div>`
        },
        {
          t: 'example', title: 'Своя схема для отчётов', write: true,
          sql: `CREATE SCHEMA report;
GO

CREATE VIEW report.LoansByCity
AS
SELECT c.City, COUNT(*) AS Loans, SUM(l.Amount) AS Total
FROM dbo.Loans l
JOIN dbo.Clients c ON c.ClientID = l.ClientID
GROUP BY c.City;
GO

SELECT TOP (3) City, Loans, Total FROM report.LoansByCity ORDER BY Total DESC;

SELECT TABLE_SCHEMA, TABLE_NAME, TABLE_TYPE
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_SCHEMA = 'report';`,
          after: `<p><code>CREATE SCHEMA</code>, как и <code>CREATE VIEW</code>, должна быть одна в своём пакете — отсюда <code>GO</code>. Представление лежит в <code>report</code>, а читает таблицы из <code>dbo</code>: схемы друг другу не мешают.</p>`
        },
        {
          t: 'example', title: 'Перенести объект и удалить схему', write: true, expectError: true,
          setup: `CREATE SCHEMA old;
GO
CREATE TABLE old.Holidays (HolidayDate date PRIMARY KEY, Name nvarchar(100) NOT NULL);
INSERT INTO old.Holidays VALUES ('20260321', N'Нооруз'), ('20260831', N'День независимости');`,
          html: '<p>В схеме <code>old</code> осталась одна нужная таблица. Переносим её в <code>dbo</code> и убираем схему.</p>',
          sql: `DROP SCHEMA old;              -- рано: внутри ещё есть таблица
GO

ALTER SCHEMA dbo TRANSFER old.Holidays;
DROP SCHEMA old;
GO

SELECT HolidayDate, Name FROM dbo.Holidays;`,
          after: `<p>Непустую схему удалить нельзя, ошибка <b>3729</b>. <code>ALTER SCHEMA куда TRANSFER что</code> переносит объект вместе с данными, но выданные на него права пропадают. И все запросы, где написано <code>old.Holidays</code>, придётся поправить.</p>`
        },
        {
          t: 'text', title: 'Синоним: второе имя',
          html: `<p>Сорок процедур читают таблицу заказов из другой базы: <code>Shop.dbo.Orders</code>. Базу переименовали — и менять нужно сорок мест. Лучше было дать таблице местное имя.</p>
<p><b>Синоним (synonym)</b> — это ярлык на объект: таблицу, представление, процедуру, функцию, в том числе в другой базе или на другом сервере.</p>
<pre class="sql">CREATE SYNONYM dbo.ShopOrders FOR Shop.dbo.Orders;

SELECT COUNT(*) FROM dbo.ShopOrders;      -- читаем как свою таблицу</pre>
<ul><li>Синоним ничего не хранит и не проверяет: ошибка в имени выяснится только при первом обращении.</li>
<li>Команды <code>ALTER SYNONYM</code> нет. Чтобы перенаправить ярлык, его удаляют и создают заново.</li>
<li>Синоним на синоним сделать нельзя.</li></ul>
<table><tr><th></th><th>Синоним</th><th>Представление</th></tr>
<tr><td>Что это</td><td>другое имя объекта</td><td>сохранённый запрос</td></tr>
<tr><td>Скрыть столбцы, добавить условие</td><td>нет</td><td>да</td></tr>
<tr><td>На что указывает</td><td>таблица, представление, процедура, функция</td><td>только запрос</td></tr></table>`
        },
        {
          t: 'example', title: 'Ярлык, который перенаправили', write: true,
          setup: `SELECT TransactionID, TransDate, Amount INTO dbo.Operations2025 FROM dbo.Transactions WHERE TransDate < '20260101';
SELECT TransactionID, TransDate, Amount INTO dbo.Operations2026 FROM dbo.Transactions WHERE TransDate >= '20260101';`,
          html: '<p>Операции каждого года лежат в своей таблице: <code>Operations2025</code>, <code>Operations2026</code>. Программы же читают «текущий год» — через синоним.</p>',
          sql: `CREATE SYNONYM dbo.CurrentOperations FOR dbo.Operations2025;

SELECT COUNT(*) AS Cnt, MIN(TransDate) AS FirstOp FROM dbo.CurrentOperations;

-- наступил новый год: перенаправляем ярлык
DROP SYNONYM dbo.CurrentOperations;
CREATE SYNONYM dbo.CurrentOperations FOR dbo.Operations2026;

SELECT COUNT(*) AS Cnt, MIN(TransDate) AS FirstOp FROM dbo.CurrentOperations;

SELECT name, base_object_name FROM sys.synonyms;`,
          after: `<p>Оба <code>SELECT</code> написаны одинаково, а читают разные таблицы. Программы менять не пришлось. Так же переключают их между рабочими и тестовыми данными.</p><p>Если подключена учебная база «Магазин», попробуйте сделать ярлык на таблицу соседней базы: <code>CREATE SYNONYM dbo.ShopOrders FOR Shop.dbo.Orders;</code></p>`
        },
        {
          t: 'quiz', id: 'm20l3q1',
          q: '<p>Выполнили <code>CREATE SYNONYM dbo.Rates FOR dbo.CurencyRates;</code> — с опечаткой. Что произойдёт?</p>',
          options: ['Ошибка сразу: такой таблицы нет', 'Команда выполнится, ошибка появится при первом SELECT', 'Сервер сам найдёт похожую таблицу', 'Создастся пустая таблица CurencyRates'],
          answer: 1,
          explain: 'Сервер не проверяет, существует ли объект, на который указывает синоним. Поэтому после создания сразу прочитайте через него одну строку.'
        },
        {
          t: 'text', title: 'Свой тип данных',
          html: `<p>Телефон хранят десять таблиц: где-то <code>varchar(20)</code>, где-то <code>nvarchar(15)</code>, где-то <code>bigint</code>. Можно договориться один раз и дать типу имя:</p>
<pre class="sql">CREATE TYPE dbo.PhoneNumber FROM varchar(20) NOT NULL;

CREATE TABLE dbo.Agents (AgentID int PRIMARY KEY, Phone dbo.PhoneNumber);</pre>
<p>Это <b>псевдоним типа (alias type)</b>: внутри тот же <code>varchar(20)</code>. Осторожно: изменить его потом нельзя, а удалить можно, только когда ни один столбец его не использует. Поэтому пользуются им нечасто.</p>
<p>А вот второй вид полезен постоянно — <b>табличный тип</b>. Он описывает форму таблицы, и по нему объявляют табличные переменные и параметры процедур (модуль 22):</p>
<pre class="sql">CREATE TYPE dbo.IdList AS TABLE (ID int NOT NULL PRIMARY KEY);</pre>`
        },
        {
          t: 'example', title: 'Список номеров своего типа', write: true,
          sql: `CREATE TYPE dbo.IdList AS TABLE (ID int NOT NULL PRIMARY KEY);
GO

DECLARE @Clients dbo.IdList, @Loans dbo.IdList;

INSERT INTO @Clients VALUES (15), (87), (199);
INSERT INTO @Loans SELECT LoanID FROM Loans WHERE ClientID IN (SELECT ID FROM @Clients);

SELECT (SELECT COUNT(*) FROM @Clients) AS Clients, (SELECT COUNT(*) FROM @Loans) AS Loans;

SELECT name, is_table_type FROM sys.types WHERE is_user_defined = 1;`,
          after: `<p>Форма описана один раз, а переменных такого типа может быть сколько угодно, и ключ есть у каждой.</p>`
        },
        {
          t: 'text', title: 'Договорённости, которые экономят часы',
          html: `<ul><li><b>Одно правило для имён.</b> Таблицы во множественном числе (<code>Clients</code>), ключ — <code>ClientID</code>, и во всех таблицах он называется одинаково.</li>
<li><b>Без пробелов, кириллицы и служебных слов.</b> Таблица <code>Order</code> всю жизнь будет требовать скобок: <code>[Order]</code>.</li>
<li><b>Не начинайте процедуры с <code>sp_</code></b>: сервер сначала ищет такие среди системных, в базе <code>master</code>.</li>
<li><b>Уберите «на минутку».</b> Для черновиков — <code>#таблицы</code> или отдельная схема, которую чистят по пятницам. <code>Loans_new2</code> в <code>dbo</code> остаётся навсегда.</li>
<li><b>Скрипты — в файлах.</b> Каждое создание и изменение объекта сохраняют в хранилище кода (Git), а не только на сервере.</li></ul>`
        }
      ],
      training: [
        {
          t: 'task', id: 'm20l3t1', title: 'Архив — в свою схему', write: true,
          text: '<p>Таблицу <code>dbo.LoansOld</code> нужно убрать из общей кучи. Создайте схему <code>archive</code> и перенесите туда таблицу вместе с данными.</p>',
          setup: `SELECT LoanID, ClientID, Amount INTO dbo.LoansOld FROM dbo.Loans WHERE Status = N'Погашен';`,
          solution: `CREATE SCHEMA archive;
GO

ALTER SCHEMA archive TRANSFER dbo.LoansOld;`,
          hint: 'CREATE SCHEMA — отдельным пакетом. Дальше ALTER SCHEMA куда TRANSFER что.',
          probe: [
            { sql: 'SELECT COUNT(*) AS Cnt, SUM(Amount) AS Total FROM archive.LoansOld;', msg: 'Таблица со всеми строками должна оказаться в схеме archive' },
            { sql: `SELECT TABLE_SCHEMA, TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'LoansOld';`, msg: 'Второй копии в dbo остаться не должно' }
          ],
          wrong: [`CREATE SCHEMA archive;\nGO\nSELECT * INTO archive.LoansOld FROM dbo.LoansOld;`, 'CREATE SCHEMA archive;'],
          alsoOk: [`CREATE SCHEMA archive;\nGO\nSELECT * INTO archive.LoansOld FROM dbo.LoansOld;\nDROP TABLE dbo.LoansOld;`]
        },
        {
          t: 'task', id: 'm20l3t2', title: 'Ярлык для программы отпусков', write: true,
          text: '<p>Купленная программа учёта отпусков ищет сотрудников в таблице <code>dbo.Staff</code>, а в банке она называется <code>dbo.Employees</code>. Столбцы совпадают. Дайте таблице второе имя — создайте <b>синоним</b>, ничего не копируя.</p>',
          solution: 'CREATE SYNONYM dbo.Staff FOR dbo.Employees;',
          hint: 'CREATE SYNONYM новое имя FOR настоящее имя.',
          probe: [
            { sql: 'SELECT COUNT(*) AS Cnt, SUM(Salary) AS Total FROM dbo.Staff;', msg: 'Через dbo.Staff должны читаться сотрудники' },
            { sql: `UPDATE dbo.Employees SET Position = N'Старший кассир' WHERE EmployeeID = 28; SELECT EmployeeID, Position FROM dbo.Staff WHERE EmployeeID = 28;`, msg: 'Изменения в Employees должны быть видны и под новым именем' },
            { sql: `SELECT name FROM sys.synonyms;`, msg: 'Нужен именно синоним, а не таблица или представление' }
          ],
          wrong: ['CREATE SYNONYM dbo.Employees FOR dbo.Staff;', 'CREATE VIEW dbo.Staff AS SELECT * FROM dbo.Employees;', 'SELECT * INTO dbo.Staff FROM dbo.Employees;', `EXEC sp_rename 'dbo.Employees', 'Staff';`],
          alsoOk: ['CREATE SYNONYM Staff FOR [Bank].[dbo].[Employees];']
        },
        {
          t: 'task', id: 'm20l3t3', title: 'Сколько чего в схемах',
          text: `<p>Познакомьтесь с базой глазами администратора. По <code>sys.objects</code> и <code>sys.schemas</code> выведите имя схемы <code>SchemaName</code>, вид объекта <code>type_desc</code> и число объектов <code>Cnt</code>.</p>`,
          solution: `SELECT s.name AS SchemaName, o.type_desc, COUNT(*) AS Cnt
FROM sys.objects o
JOIN sys.schemas s ON s.schema_id = o.schema_id
GROUP BY s.name, o.type_desc;`,
          check: { names: true },
          hint: 'Соединение по schema_id, группировка по имени схемы и виду объекта.',
          wrong: ['SELECT s.name AS SchemaName, o.type_desc, COUNT(*) AS Cnt FROM sys.objects o CROSS JOIN sys.schemas s GROUP BY s.name, o.type_desc;'],
          alsoOk: ['SELECT SCHEMA_NAME(schema_id) AS SchemaName, type_desc, COUNT(*) AS Cnt FROM sys.objects GROUP BY SCHEMA_NAME(schema_id), type_desc;']
        },
        {
          t: 'task', id: 'm20l3t4', title: 'Старое имя для старой программы', write: true,
          text: `<p>Таблицу <code>dbo.Rates</code> переименовали в <code>dbo.DailyRates</code>, а столбец <code>Rate</code> — в <code>RateKGS</code>. Старая программа по-прежнему читает <code>SELECT RateDate, Currency, Rate FROM dbo.Rates</code>. Сделайте так, чтобы этот запрос снова работал. Новую таблицу не меняйте и копию данных не создавайте.</p>`,
          setup: `CREATE TABLE dbo.DailyRates (RateDate date NOT NULL, Currency char(3) NOT NULL, RateKGS decimal(9,4) NOT NULL, PRIMARY KEY (RateDate, Currency));
INSERT INTO dbo.DailyRates VALUES ('20261101', 'USD', 87.45), ('20261101', 'EUR', 95.1), ('20261102', 'USD', 87.5);`,
          solution: `CREATE VIEW dbo.Rates
AS
SELECT RateDate, Currency, RateKGS AS Rate
FROM dbo.DailyRates;`,
          hint: 'Синоним дал бы старое имя таблице, но не столбцу. Нужен объект, который умеет переименовать столбец.',
          probe: [
            { sql: 'SELECT RateDate, Currency, Rate FROM dbo.Rates;', msg: 'Старый запрос должен работать' },
            { sql: `INSERT INTO dbo.DailyRates VALUES ('20261103', 'USD', 87.6); SELECT RateDate, Currency, Rate FROM dbo.Rates;`, msg: 'Новые курсы должны быть видны и старой программе' },
            { sql: 'SELECT * FROM dbo.DailyRates;', msg: 'Таблица DailyRates должна остаться прежней' }
          ],
          wrong: ['CREATE SYNONYM dbo.Rates FOR dbo.DailyRates;', 'SELECT RateDate, Currency, RateKGS AS Rate INTO dbo.Rates FROM dbo.DailyRates;'],
          alsoOk: ['CREATE VIEW Rates (RateDate, Currency, Rate) AS SELECT RateDate, Currency, RateKGS FROM DailyRates;']
        },
        {
          t: 'quiz', id: 'm20l3t5',
          q: '<p>В базе есть <code>dbo.Clients</code> и <code>staging.Clients</code>. Отчёт написан как <code>SELECT COUNT(*) FROM Clients</code>. У одного сотрудника он показывает 220, у другого 5000. Почему?</p>',
          options: ['У второго устарела копия базы', 'У них разные схемы по умолчанию, и <code>Clients</code> без схемы — разные таблицы', 'Второму не хватает прав', 'COUNT(*) считает приблизительно'],
          answer: 1,
          explain: 'Имя без схемы сервер ищет сначала в схеме пользователя по умолчанию. Если писать dbo.Clients, результат у всех одинаковый.'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm20hw1', title: 'Карточка клиента для контакт-центра', write: true,
      text: `<p>Операторы контакт-центра не должны видеть почту, дату рождения и остатки. Создайте для них представление <code>dbo.vCallCenter</code>:</p><ul><li><code>ClientID</code>;</li><li><code>FullName</code> — фамилия и имя через пробел;</li><li><code>City</code>;</li><li><code>PhoneEnd</code> — последние 4 цифры телефона, если телефона нет — <code>NULL</code>;</li><li><code>OpenAccounts</code> — число открытых счетов (<code>CloseDate</code> пустая), 0, если их нет.</li></ul><p>В представлении должны быть <b>все</b> клиенты.</p>`,
      solution: `CREATE VIEW dbo.vCallCenter
AS
SELECT c.ClientID,
       c.LastName + N' ' + c.FirstName AS FullName,
       c.City,
       RIGHT(c.Phone, 4) AS PhoneEnd,
       COUNT(a.AccountID) AS OpenAccounts
FROM dbo.Clients c
LEFT JOIN dbo.Accounts a ON a.ClientID = c.ClientID AND a.CloseDate IS NULL
GROUP BY c.ClientID, c.LastName, c.FirstName, c.City, c.Phone;`,
      hint: 'LEFT JOIN к счетам, а условие CloseDate IS NULL — в ON, иначе клиенты без открытых счетов пропадут.',
      probe: [{ sql: 'SELECT ClientID, FullName, City, PhoneEnd, OpenAccounts FROM dbo.vCallCenter;', msg: 'Все клиенты, без лишних столбцов' }, { sql: 'SELECT * FROM dbo.vCallCenter WHERE ClientID <= 3;', msg: 'Других столбцов в представлении быть не должно' }],
      wrong: [`CREATE VIEW dbo.vCallCenter AS SELECT c.ClientID, c.LastName + N' ' + c.FirstName AS FullName, c.City, RIGHT(c.Phone, 4) AS PhoneEnd, COUNT(*) AS OpenAccounts FROM dbo.Clients c LEFT JOIN dbo.Accounts a ON a.ClientID = c.ClientID AND a.CloseDate IS NULL GROUP BY c.ClientID, c.LastName, c.FirstName, c.City, c.Phone;`, `CREATE VIEW dbo.vCallCenter AS SELECT c.ClientID, c.LastName + N' ' + c.FirstName AS FullName, c.City, RIGHT(c.Phone, 4) AS PhoneEnd, COUNT(a.AccountID) AS OpenAccounts FROM dbo.Clients c LEFT JOIN dbo.Accounts a ON a.ClientID = c.ClientID WHERE a.CloseDate IS NULL GROUP BY c.ClientID, c.LastName, c.FirstName, c.City, c.Phone;`],
      alsoOk: [`CREATE VIEW vCallCenter AS SELECT ClientID, CONCAT(LastName, N' ', FirstName) AS FullName, City, RIGHT(Phone, 4) AS PhoneEnd, (SELECT COUNT(*) FROM Accounts a WHERE a.ClientID = c.ClientID AND a.CloseDate IS NULL) AS OpenAccounts FROM Clients c;`]
    },
    {
      id: 'm20hw2', title: 'Касса видит только терминалы своего города', write: true,
      text: `<p>В таблице <code>dbo.Devices</code> терминалы всех городов: <code>DeviceID</code>, <code>City</code>, <code>Status</code>, <code>Note</code>. Сделайте для ошского филиала представление <code>dbo.vOshDevices</code> с теми же столбцами, но только по городу <b>Ош</b>. Через него можно добавлять и менять терминалы, однако записать терминал <b>другого</b> города должно быть нельзя.</p><p>Затем <b>через представление</b> переведите терминал 3 в статус «Ремонт».</p>`,
      setup: `CREATE TABLE dbo.Devices (DeviceID int PRIMARY KEY, City nvarchar(50) NOT NULL, Status nvarchar(20) NOT NULL, Note nvarchar(100) NULL);
INSERT INTO dbo.Devices VALUES (1, N'Бишкек', N'Работает', NULL), (2, N'Ош', N'Работает', N'У входа'), (3, N'Ош', N'Работает', NULL), (4, N'Нарын', N'Работает', NULL);`,
      solution: `CREATE VIEW dbo.vOshDevices
AS
SELECT DeviceID, City, Status, Note
FROM dbo.Devices
WHERE City = N'Ош'
WITH CHECK OPTION;
GO

UPDATE dbo.vOshDevices
SET Status = N'Ремонт'
WHERE DeviceID = 3;`,
      hint: 'Условие WHERE, в конце WITH CHECK OPTION. После представления — GO, затем UPDATE.',
      probe: [
        { sql: 'SELECT DeviceID, City, Status, Note FROM dbo.Devices;', msg: 'Изменить нужно только терминал 3' },
        { sql: `INSERT INTO dbo.vOshDevices (DeviceID, City, Status, Note) VALUES (5, N'Ош', N'Работает', NULL); SELECT DeviceID, City, Status, Note FROM dbo.vOshDevices;`, msg: 'Терминал в Оше через представление добавляться должен' },
        { sql: `INSERT INTO dbo.vOshDevices (DeviceID, City, Status, Note) VALUES (6, N'Талас', N'Работает', NULL);`, msg: 'Терминал в Таласе через это представление добавляться не должен' },
        { sql: `UPDATE dbo.vOshDevices SET City = N'Талас' WHERE DeviceID = 2;`, msg: 'Перенести терминал в другой город через представление нельзя' }
      ],
      wrong: [`CREATE VIEW dbo.vOshDevices AS SELECT DeviceID, City, Status, Note FROM dbo.Devices WHERE City = N'Ош';\nGO\nUPDATE dbo.vOshDevices SET Status = N'Ремонт' WHERE DeviceID = 3;`, `CREATE VIEW dbo.vOshDevices AS SELECT DeviceID, City, Status, Note FROM dbo.Devices WHERE City = N'Ош' WITH CHECK OPTION;\nGO\nUPDATE dbo.vOshDevices SET Status = N'Ремонт';`],
      alsoOk: [`CREATE OR ALTER VIEW vOshDevices AS SELECT * FROM Devices WHERE City = N'Ош' WITH CHECK OPTION;\nGO\nUPDATE vOshDevices SET Status = N'Ремонт' WHERE DeviceID = 3 AND City = N'Ош';`]
    },
    {
      id: 'm20hw3', title: 'Отчёт в три шага',
      text: `<p>Руководству нужны <b>лучшие клиенты октября 2026</b>. Постройте отчёт через временные таблицы:</p><ol><li><code>#Spend</code> — по каждому клиенту сумма проведённых операций «Оплата картой» за октябрь;</li><li>среднее этой суммы по всем клиентам из <code>#Spend</code>;</li><li>итог: клиенты, потратившие больше среднего в 2 раза и более.</li></ol><p>Выведите <code>ClientID</code>, <code>LastName</code>, <code>Spent</code> (сумма) и <code>Times</code> — во сколько раз больше среднего, <code>decimal(9,2)</code>. Сортировка по <code>Spent</code> по убыванию.</p>`,
      solution: `CREATE TABLE #Spend (ClientID int NOT NULL PRIMARY KEY, Spent decimal(15,2) NOT NULL);

INSERT INTO #Spend (ClientID, Spent)
SELECT a.ClientID, SUM(t.Amount)
FROM Transactions t
JOIN Accounts a ON a.AccountID = t.AccountID
WHERE t.TransType = N'Оплата картой' AND t.Status = N'Проведена'
  AND t.TransDate >= '20261001' AND t.TransDate < '20261101'
GROUP BY a.ClientID;

DECLARE @Avg decimal(18,4) = (SELECT AVG(Spent) FROM #Spend);

SELECT s.ClientID, c.LastName, s.Spent, CAST(s.Spent / @Avg AS decimal(9,2)) AS Times
FROM #Spend s
JOIN Clients c ON c.ClientID = s.ClientID
WHERE s.Spent >= 2 * @Avg
ORDER BY s.Spent DESC;`,
      check: { names: true, order: [[2, 'desc']], require: [['#Spend', 'Сохраните суммы по клиентам во временную таблицу #Spend.']] },
      hint: 'Среднее удобно положить в переменную: DECLARE @Avg decimal(18,4) = (SELECT AVG(Spent) FROM #Spend).',
      wrong: [`SELECT a.ClientID, SUM(t.Amount) AS Spent INTO #Spend FROM Transactions t JOIN Accounts a ON a.AccountID = t.AccountID WHERE t.TransType = N'Оплата картой' AND t.Status = N'Проведена' AND t.TransDate >= '20261001' AND t.TransDate < '20261101' GROUP BY a.ClientID; SELECT s.ClientID, c.LastName, s.Spent, CAST(s.Spent / (SELECT AVG(Spent) FROM #Spend) AS decimal(9,2)) AS Times FROM #Spend s JOIN Clients c ON c.ClientID = s.ClientID WHERE s.Spent > (SELECT AVG(Spent) FROM #Spend) ORDER BY s.Spent DESC;`],
      alsoOk: [`SELECT a.ClientID, SUM(t.Amount) AS Spent INTO #Spend FROM Transactions t JOIN Accounts a ON a.AccountID = t.AccountID WHERE t.TransType = N'Оплата картой' AND t.Status = N'Проведена' AND t.TransDate >= '20261001' AND t.TransDate < '20261101' GROUP BY a.ClientID; WITH m AS (SELECT AVG(Spent) AS A FROM #Spend) SELECT s.ClientID, c.LastName, s.Spent, CAST(s.Spent / m.A AS decimal(9,2)) AS Times FROM #Spend s CROSS JOIN m JOIN Clients c ON c.ClientID = s.ClientID WHERE s.Spent / m.A >= 2 ORDER BY s.Spent DESC;`]
    },
    {
      id: 'm20hw4', title: 'Итоги по счетам наготове', write: true,
      text: `<p>Экран руководителя каждую минуту спрашивает итоги кредитов по статусам. Создайте представление <code>dbo.vLoanTotals</code>, которое <b>хранит</b> готовый результат: столбцы <code>Status</code>, <code>Cnt</code> (число кредитов, <code>COUNT_BIG(*)</code>) и <code>Total</code> (сумма <code>Amount</code>). Для этого представление должно быть привязано к схеме, а на столбце <code>Status</code> нужен уникальный кластеризованный индекс <code>UX_vLoanTotals</code>.</p>`,
      solution: `CREATE VIEW dbo.vLoanTotals
WITH SCHEMABINDING
AS
SELECT Status, COUNT_BIG(*) AS Cnt, SUM(Amount) AS Total
FROM dbo.Loans
GROUP BY Status;
GO

CREATE UNIQUE CLUSTERED INDEX UX_vLoanTotals
ON dbo.vLoanTotals (Status);`,
      hint: 'WITH SCHEMABINDING перед AS, таблица — со схемой dbo.Loans, счёт — COUNT_BIG(*).',
      probe: [
        { sql: 'SELECT Status, Cnt, Total FROM dbo.vLoanTotals;', msg: 'Итоги по каждому статусу' },
        { sql: `SELECT name, type_desc, is_unique FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.vLoanTotals');`, msg: 'На представлении должен быть уникальный кластеризованный индекс UX_vLoanTotals' },
        { sql: 'ALTER TABLE dbo.Loans DROP COLUMN Amount;', error: true, msg: 'Представление должно держать столбец Amount: нужен SCHEMABINDING' }
      ],
      wrong: [`CREATE VIEW dbo.vLoanTotals WITH SCHEMABINDING AS SELECT Status, COUNT_BIG(*) AS Cnt, SUM(Amount) AS Total FROM dbo.Loans GROUP BY Status;`, `CREATE VIEW dbo.vLoanTotals AS SELECT Status, COUNT_BIG(*) AS Cnt, SUM(Amount) AS Total FROM dbo.Loans GROUP BY Status;`],
      alsoOk: [`CREATE VIEW dbo.vLoanTotals (Status, Cnt, Total) WITH SCHEMABINDING AS SELECT l.Status, COUNT_BIG(*), SUM(l.Amount) FROM dbo.Loans AS l GROUP BY l.Status;\nGO\nCREATE UNIQUE CLUSTERED INDEX UX_vLoanTotals ON vLoanTotals (Status DESC);`]
    },
    {
      id: 'm20hw5', title: 'Лестница из представлений', write: true,
      text: `<p>Отчёт строят на <code>dbo.vStep3</code>, оно читает <code>dbo.vStep2</code>, а то — <code>dbo.vStep1</code>. Разберитесь в них (текст покажет <code>OBJECT_DEFINITION</code>) и замените всю лестницу <b>одним</b> представлением <code>dbo.vOverdue</code> с тем же результатом: <code>ClientName</code>, <code>City</code>, <code>Amount</code>, <code>DaysOverdue</code>. Внутри нового должны быть только таблицы. Старые три представления удалите.</p>`,
      setup: `CREATE VIEW dbo.vStep1 AS SELECT LoanID, ClientID, Amount, DaysOverdue, Status FROM dbo.Loans WHERE Status <> N'Погашен';
GO
CREATE VIEW dbo.vStep2 AS SELECT c.LastName + N' ' + c.FirstName AS ClientName, c.City, s.Amount, s.DaysOverdue, s.Status FROM dbo.vStep1 s JOIN dbo.Clients c ON c.ClientID = s.ClientID WHERE s.DaysOverdue > 0;
GO
CREATE VIEW dbo.vStep3 AS SELECT ClientName, City, Amount, DaysOverdue FROM dbo.vStep2 WHERE Amount >= 50000;`,
      starter: `SELECT name, OBJECT_DEFINITION(object_id) AS SavedText
FROM sys.views;`,
      solution: `CREATE VIEW dbo.vOverdue
AS
SELECT c.LastName + N' ' + c.FirstName AS ClientName,
       c.City, l.Amount, l.DaysOverdue
FROM dbo.Loans l
JOIN dbo.Clients c ON c.ClientID = l.ClientID
WHERE l.Status <> N'Погашен'
  AND l.DaysOverdue > 0
  AND l.Amount >= 50000;
GO

DROP VIEW dbo.vStep3, dbo.vStep2, dbo.vStep1;`,
      hint: 'Соберите условия всех трёх представлений в один WHERE. Сначала создайте новое, потом удаляйте старые.',
      probe: [
        { sql: 'SELECT ClientName, City, Amount, DaysOverdue FROM dbo.vOverdue;', msg: 'Результат должен совпасть с прежним vStep3' },
        { sql: 'SELECT name FROM sys.views;', msg: 'Должно остаться одно представление — vOverdue' }
      ],
      wrong: [`CREATE VIEW dbo.vOverdue AS SELECT c.LastName + N' ' + c.FirstName AS ClientName, c.City, l.Amount, l.DaysOverdue FROM dbo.Loans l JOIN dbo.Clients c ON c.ClientID = l.ClientID WHERE l.DaysOverdue > 0;\nGO\nDROP VIEW dbo.vStep3, dbo.vStep2, dbo.vStep1;`, `CREATE VIEW dbo.vOverdue AS SELECT ClientName, City, Amount, DaysOverdue FROM dbo.vStep3;\nGO\nDROP VIEW dbo.vStep2, dbo.vStep1;`],
      alsoOk: [`CREATE VIEW vOverdue AS SELECT CONCAT(c.LastName, N' ', c.FirstName) AS ClientName, c.City, l.Amount, l.DaysOverdue FROM Clients c JOIN Loans l ON l.ClientID = c.ClientID WHERE l.Status IN (N'Активен', N'Просрочен') AND l.DaysOverdue >= 1 AND l.Amount >= 50000;\nGO\nDROP VIEW vStep1;\nDROP VIEW vStep2;\nDROP VIEW vStep3;`]
    },
    {
      id: 'm20hw6', title: 'Отдел отчётов переезжает в свою схему', write: true,
      text: `<p>Соберите рабочее место для отдела отчётов:</p><ol><li>схема <code>report</code>;</li><li>представление <code>report.OpenAccounts</code>: <code>AccountID</code>, <code>ClientID</code>, <code>Currency</code>, <code>Balance</code> — только открытые счета (<code>CloseDate</code> пустая);</li><li>представление <code>report.CityTotals</code> на основе первого: <code>City</code>, <code>Currency</code>, <code>Accounts</code> (число открытых счетов), <code>Total</code> (сумма остатков);</li><li>синоним <code>report.Rates</code> для <code>dbo.CurrencyRates</code>.</li></ol>`,
      solution: `CREATE SCHEMA report;
GO

CREATE VIEW report.OpenAccounts
AS
SELECT AccountID, ClientID, Currency, Balance
FROM dbo.Accounts
WHERE CloseDate IS NULL;
GO

CREATE VIEW report.CityTotals
AS
SELECT c.City, a.Currency, COUNT(*) AS Accounts, SUM(a.Balance) AS Total
FROM report.OpenAccounts a
JOIN dbo.Clients c ON c.ClientID = a.ClientID
GROUP BY c.City, a.Currency;
GO

CREATE SYNONYM report.Rates FOR dbo.CurrencyRates;`,
      hint: 'CREATE SCHEMA и каждая CREATE VIEW — в своём пакете, между ними GO.',
      probe: [
        { sql: 'SELECT AccountID, ClientID, Currency, Balance FROM report.OpenAccounts;', msg: 'Только открытые счета' },
        { sql: 'SELECT City, Currency, Accounts, Total FROM report.CityTotals;', msg: 'Итоги по городу и валюте' },
        { sql: `SELECT COUNT(*) AS Cnt, MAX(RateDate) AS LastDate FROM report.Rates;`, msg: 'Курсы должны читаться через report.Rates' },
        { sql: `UPDATE dbo.Accounts SET CloseDate = '20261101' WHERE AccountID = 1001; SELECT City, Currency, Accounts, Total FROM report.CityTotals WHERE City = N'Кант';`, msg: 'Счёт закрыли — итоги должны измениться сами' },
        { sql: `SELECT o.name, o.type_desc FROM sys.objects o WHERE SCHEMA_NAME(o.schema_id) = 'report';`, msg: 'В схеме report — два представления и синоним' }
      ],
      wrong: [`CREATE SCHEMA report;\nGO\nCREATE VIEW report.OpenAccounts AS SELECT AccountID, ClientID, Currency, Balance FROM dbo.Accounts;\nGO\nCREATE VIEW report.CityTotals AS SELECT c.City, a.Currency, COUNT(*) AS Accounts, SUM(a.Balance) AS Total FROM report.OpenAccounts a JOIN dbo.Clients c ON c.ClientID = a.ClientID GROUP BY c.City, a.Currency;\nGO\nCREATE SYNONYM report.Rates FOR dbo.CurrencyRates;`, `CREATE SCHEMA report;\nGO\nCREATE VIEW report.OpenAccounts AS SELECT AccountID, ClientID, Currency, Balance FROM dbo.Accounts WHERE CloseDate IS NULL;\nGO\nCREATE VIEW report.CityTotals AS SELECT c.City, a.Currency, COUNT(*) AS Accounts, SUM(a.Balance) AS Total FROM report.OpenAccounts a JOIN dbo.Clients c ON c.ClientID = a.ClientID GROUP BY c.City, a.Currency;`],
      alsoOk: [`CREATE SCHEMA report;\nGO\nCREATE SYNONYM report.Rates FOR CurrencyRates;\nGO\nCREATE VIEW report.OpenAccounts AS SELECT AccountID, ClientID, Currency, Balance FROM Accounts WHERE CloseDate IS NULL;\nGO\nCREATE VIEW report.CityTotals (City, Currency, Accounts, Total) AS SELECT c.City, a.Currency, COUNT(a.AccountID), SUM(a.Balance) FROM Clients c JOIN report.OpenAccounts a ON c.ClientID = a.ClientID GROUP BY c.City, a.Currency;`]
    }
  ]
});
