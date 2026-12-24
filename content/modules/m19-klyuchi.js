/* Модуль 19. Ключи, ограничения и проектирование базы */
(function () {
'use strict';
// Лист закупок, который урок 4 раскладывает на таблицы
var SHEET = `CREATE TABLE OrdersSheet (OrderNo int, OrderDate date, SupplierName nvarchar(100), SupplierPhone varchar(20), Items nvarchar(200));
INSERT INTO OrdersSheet VALUES
(1, '20261005', N'Канцтовары', '0312 40-10-10', N'Бумага А4; Ручки'),
(2, '20261012', N'Тонер-Сервис', '0555 70-70-70', N'Картридж'),
(3, '20261019', N'Канцтовары', '0312 40-10-11', N'Бумага А4; Степлер'),
(4, '20261026', N'Канцтовары', '0312 40-10-10', N'Папки');`;

COURSE.addModule({
  id: 'm19', num: 19, part: 'dev',
  title: 'Ключи, ограничения и проектирование базы',
  short: 'PRIMARY KEY, FOREIGN KEY, UNIQUE и CHECK: правила, которые база проверяет сама. И как из одного листа Excel сделать понятные таблицы.',
  goal: '<p>Таблица без правил примет что угодно: двух клиентов с одним номером, кредит на минус сто сомов, счёт несуществующего клиента. В этом модуле вы научите базу <b>не пускать такие строки</b>, кто бы их ни вставлял: программа, скрипт или коллега вручную. А в последнем уроке разложите запутанный лист Excel на таблицы, в которых каждый факт записан один раз.</p>',
  read: [
    ['Документация Microsoft: первичные и внешние ключи', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/tables/primary-and-foreign-key-constraints'],
    ['Документация Microsoft: ограничения UNIQUE и CHECK', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/tables/unique-constraints-and-check-constraints'],
    ['Документация Microsoft: ограничения в ALTER TABLE', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/alter-table-table-constraint-transact-sql'],
    ['Документация Microsoft: список внешних ключей sys.foreign_keys', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/system-catalog-views/sys-foreign-keys-transact-sql'],
    ['Документация Microsoft: ошибка 1785, два пути каскада', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/errors-events/mssqlserver-1785-database-engine-error']
  ],
  lessons: [
    /* ---------------------------------------------------------------- 1 */
    {
      id: 'm19l1', title: 'PRIMARY KEY и UNIQUE: строку нельзя спутать', minutes: 14,
      steps: [
        {
          t: 'text', title: 'Какого Асанова?',
          html: `<p>Звонок в банк: «Заблокируйте карту Асанова Бакыта». В листе Excel таких строк две, и они одинаковые. Какую блокировать?</p>
<p>В таблице у каждой строки должно быть значение, по которому её не спутать с другой. Это <b>первичный ключ (primary key)</b>. У клиента это <code>ClientID</code>, у счёта — <code>AccountID</code>. Сервер сам следит за тремя правилами:</p>
<ul><li>значение не повторяется;</li><li>значение есть всегда: <code>NULL</code> в ключе запрещён;</li><li>первичный ключ у таблицы один.</li></ul>
<pre class="sql">CREATE TABLE Cards (
    CardNumber char(16) NOT NULL CONSTRAINT PK_Cards PRIMARY KEY,
    AccountID  int      NOT NULL
);</pre>
<p><code>CONSTRAINT PK_Cards</code> — имя этого правила. Без него сервер придумает своё, вроде <code>PK__Cards__A4E9FFE8C5C7C2B1</code>. Почему лучше называть самим, разберём в третьем уроке.</p>`
        },
        {
          t: 'example', title: 'Ключ не пускает повтор и пустоту', write: true, expectError: true,
          sql: `CREATE TABLE Cards (
    CardNumber char(16) NOT NULL CONSTRAINT PK_Cards PRIMARY KEY,
    AccountID  int      NOT NULL
);

INSERT INTO Cards (CardNumber, AccountID) VALUES ('4169580000000001', 1001);
INSERT INTO Cards (CardNumber, AccountID) VALUES ('4169580000000001', 1002);   -- тот же номер
INSERT INTO Cards (CardNumber, AccountID) VALUES (NULL, 1003);                 -- номера нет

SELECT CardNumber, AccountID FROM Cards;`,
          after: `<p>В таблице одна строка. Вторая вставка — повтор ключа, ошибка <b>2627</b>: в сообщении видно, какое значение уже занято. Третья — без номера, ошибка <b>515</b>.</p><p>Уберите из первой команды слова <code>NOT NULL CONSTRAINT PK_Cards PRIMARY KEY</code> и запустите ещё раз: таблица молча примет все три строки.</p>`
        },
        {
          t: 'text', title: 'Значение из жизни или номер от сервера',
          html: `<table><tr><th></th><th>Естественный ключ (natural)</th><th>Суррогатный ключ (surrogate)</th></tr>
<tr><td>Что это</td><td>значение из жизни: ИНН, номер карты, код валюты</td><td>номер, который сам по себе ничего не значит. Обычно его ставит сервер: <code>IDENTITY</code></td></tr>
<tr><td>Хорошо</td><td>понятен человеку</td><td>короткий и никогда не меняется</td></tr>
<tr><td>Плохо</td><td>может измениться или прийти с опечаткой</td><td>не мешает завести одного клиента дважды</td></tr></table>
<p>Паспорт меняют, телефон переходит к другому человеку, в ИНН ошибается оператор. А менять ключ дорого: на него ссылаются другие таблицы.</p>
<div class="tip"><b>Обычный выбор</b>Ключ — короткое число от сервера. А на значение из жизни — отдельное правило <code>UNIQUE</code>, «не повторяется». Исключение — короткие справочники с вечным кодом: <code>KGS</code>, <code>USD</code>, <code>EUR</code> сами годятся в ключи.</div>`
        },
        {
          t: 'example', title: 'Номер от сервера плюс UNIQUE', write: true, expectError: true,
          sql: `CREATE TABLE Cards (
    CardID     int IDENTITY(1,1) CONSTRAINT PK_Cards PRIMARY KEY,
    CardNumber char(16) NOT NULL CONSTRAINT UQ_Cards_CardNumber UNIQUE,
    AccountID  int      NOT NULL
);

INSERT INTO Cards (CardNumber, AccountID) VALUES ('4169580000000001', 1001);
INSERT INTO Cards (CardNumber, AccountID) VALUES ('4169580000000001', 1002);   -- повтор
INSERT INTO Cards (CardNumber, AccountID) VALUES ('4169580000000002', 1002);

SELECT CardID, CardNumber, AccountID FROM Cards;`,
          after: `<p>Ключ теперь <code>CardID</code>, но повторить номер карты всё равно нельзя: его сторожит <code>UNIQUE</code>.</p><p>Посмотрите на номера строк: 1 и 3. Номер 2 достался неудачной вставке, назад сервер его не берёт. Дырки в нумерации — это нормально, чинить их не нужно.</p>`
        },
        {
          t: 'example', title: 'Ключ из двух столбцов', write: true, expectError: true,
          html: `<p>В учебном банке у таблицы курсов <code>CurrencyRates</code> ключа нет, и ничто не мешает записать на один день два курса доллара. Дата повторяется: в день приходит три курса. Валюта повторяется: курс есть на каждый день. А вот <b>пара</b> «дата + валюта» встречается один раз. Такой ключ называют <b>составным (composite)</b>.</p>`,
          sql: `-- сначала смотрим, нет ли уже повторов
SELECT RateDate, Currency, COUNT(*) AS Cnt
FROM CurrencyRates
GROUP BY RateDate, Currency
HAVING COUNT(*) > 1;

ALTER TABLE CurrencyRates
ADD CONSTRAINT PK_CurrencyRates PRIMARY KEY (RateDate, Currency);

-- второй курс доллара на ту же дату
INSERT INTO CurrencyRates (RateDate, Currency, Rate) VALUES ('20261001', 'USD', 99.9);`,
          after: `<p>Повторов не нашлось, поэтому ключ создался. Если бы они были, <code>ALTER TABLE</code> остановился бы с ошибкой 1505: сначала пришлось бы разобраться со старыми строками.</p><p>Замените <code>'USD'</code> на <code>'KZT'</code> — строка вставится: такой пары ещё нет.</p>`
        },
        {
          t: 'quiz', id: 'm19l1q1',
          q: `<p>Лимиты по картам хранятся в таблице с ключом <code>PRIMARY KEY (CardID, LimitType)</code>. В ней уже есть строка <code>(15, 'Снятие', 50000)</code>. Какая вставка <b>не пройдёт</b>?</p>`,
          options: [`<code>(15, 'Покупки', 50000)</code>`, `<code>(16, 'Снятие', 50000)</code>`, `<code>(15, 'Снятие', 80000)</code>`, `Не пройдут все три: в каждой что-то повторяется`],
          answer: 2,
          explain: 'Сравнивается только пара «карта + вид лимита». Пара (15, Снятие) уже есть, и другая сумма не поможет. В остальных строках повторяется лишь половина ключа — это разрешено.'
        },
        {
          t: 'text', title: 'Чем UNIQUE отличается от PRIMARY KEY',
          html: `<table><tr><th></th><th>PRIMARY KEY</th><th>UNIQUE</th></tr>
<tr><td>Сколько в таблице</td><td>один</td><td>сколько нужно</td></tr>
<tr><td>NULL</td><td>запрещён</td><td>разрешён, но только в <b>одной</b> строке</td></tr>
<tr><td>Можно ли сослаться внешним ключом</td><td>да</td><td>да</td></tr>
<tr><td>Какой индекс создаст сервер</td><td>кластеризованный, если его ещё нет</td><td>некластеризованный</td></tr></table>
<p>Чтобы быстро находить повторы, под каждое из этих правил сервер сам строит индекс. Что это такое, расскажет модуль 25, а пока достаточно знать: поиск по ключу — быстрый.</p>
<div class="warn"><b>Два пустых значения — уже повтор</b>В SQL Server два <code>NULL</code> в столбце с <code>UNIQUE</code> считаются одинаковыми. Если почта необязательна, обычный <code>UNIQUE</code> разрешит только одного клиента без почты. Для таких столбцов берут <b>уникальный индекс с условием</b>: он смотрит только на заполненные строки.</div>`
        },
        {
          t: 'example', title: 'Почта: необязательная, но без повторов', write: true, expectError: true,
          sql: `-- попытка 1: обычное ограничение
ALTER TABLE Clients ADD CONSTRAINT UQ_Clients_Email UNIQUE (Email);

-- попытка 2: уникальный индекс только по заполненным строкам
CREATE UNIQUE INDEX UX_Clients_Email ON Clients (Email) WHERE Email IS NOT NULL;

-- проверка: отдаём клиенту 1 чужой адрес
UPDATE Clients SET Email = 'aleksey.aliev68@gmail.com' WHERE ClientID = 1;`,
          after: `<p>Первая команда упала с ошибкой 1505, повторяющееся значение — <code>&lt;NULL&gt;</code>: у 95 клиентов почты нет. Вторая сработала. Третья отклонена: этот адрес занят.</p><p>Ограничение сообщает о повторе ошибкой 2627, уникальный индекс — ошибкой 2601. Смысл один и тот же.</p>`
        },
        {
          t: 'order', id: 'm19l1q2',
          q: '<p>В рабочей таблице нет первичного ключа, а строк в ней уже тысячи. Расставьте шаги.</p>',
          items: ['Найти повторы: GROUP BY по будущему ключу и HAVING COUNT(*) > 1', 'Решить с владельцем данных, какая из одинаковых строк верная', 'Удалить лишние строки', 'Запретить пустые значения: ALTER COLUMN … NOT NULL', 'Добавить ключ: ADD CONSTRAINT … PRIMARY KEY'],
          explain: 'Ключ добавляют последним: сервер проверит все старые строки и откажет, если найдёт повтор или NULL.'
        }
      ],
      training: [
        {
          t: 'quiz', id: 'm19l1t1',
          q: '<p>Какой столбец лучше сделать первичным ключом новой таблицы клиентов?</p>',
          options: ['Телефон: по нему клиента ищут', 'Фамилию, имя и дату рождения вместе', '<code>ClientID int IDENTITY(1,1)</code>, а на ИНН поставить <code>UNIQUE</code>', 'Никакой: ключ можно добавить позже, когда понадобится'],
          answer: 2,
          explain: 'Телефон меняется и переходит к другим людям, полные тёзки с одной датой рождения встречаются. Номер от сервера не меняется никогда, а UNIQUE на ИНН не даст завести человека дважды.'
        },
        {
          t: 'task', id: 'm19l1t2', title: 'Годится ли пара в ключи',
          text: '<p>Коллега предлагает: «Пусть ключом счетов будет пара <code>ClientID</code> + <code>Currency</code>». Проверьте по таблице <code>Accounts</code>: выведите пары, которые <b>повторяются</b>, — <code>ClientID</code>, <code>Currency</code> и число счетов <code>Cnt</code>.</p>',
          solution: `SELECT ClientID, Currency, COUNT(*) AS Cnt
FROM Accounts
GROUP BY ClientID, Currency
HAVING COUNT(*) > 1;`,
          check: { names: true },
          hint: 'Сгруппируйте по обоим столбцам сразу и оставьте группы, где больше одной строки.',
          wrong: ['SELECT ClientID, Currency, COUNT(*) AS Cnt FROM Accounts GROUP BY ClientID, Currency;', 'SELECT ClientID, MIN(Currency) AS Currency, COUNT(*) AS Cnt FROM Accounts GROUP BY ClientID HAVING COUNT(*) > 1;'],
          explain: '<p>Строк много: у клиента бывает и карточный счёт в сомах, и депозит в сомах. Значит, пара в ключи не годится.</p>'
        },
        {
          t: 'task', id: 'm19l1t3', title: 'Справочник валют', write: true,
          text: '<p>Создайте таблицу <code>Currencies</code>: код валюты <code>Code char(3)</code> — <b>первичный ключ</b>, название <code>Name nvarchar(50)</code> — обязательное и <b>без повторов</b>. Строки вставлять не нужно: проверка вставит их сама.</p>',
          solution: `CREATE TABLE Currencies (
    Code char(3)      NOT NULL CONSTRAINT PK_Currencies PRIMARY KEY,
    Name nvarchar(50) NOT NULL CONSTRAINT UQ_Currencies_Name UNIQUE
);`,
          hint: 'Два правила в одной таблице: PRIMARY KEY у кода и UNIQUE у названия.',
          probe: [
            { sql: `INSERT INTO Currencies (Code, Name) VALUES ('KGS', N'Сом'), ('USD', N'Доллар США'); SELECT Code, Name FROM Currencies;`, msg: 'В таблицу должны вставляться обычные строки' },
            { sql: `INSERT INTO Currencies (Code, Name) VALUES ('KGS', N'Другое название');`, msg: 'Второй раз код KGS вставиться не должен' },
            { sql: `INSERT INTO Currencies (Code, Name) VALUES ('RUB', NULL);`, msg: 'Название обязательно' },
            { sql: `BEGIN TRY INSERT INTO Currencies (Code, Name) VALUES ('SOM', N'Сом'); END TRY BEGIN CATCH END CATCH; SELECT Code FROM Currencies;`, msg: 'Название валюты не должно повторяться' },
            { sql: `SELECT k.COLUMN_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE k ON k.CONSTRAINT_NAME = t.CONSTRAINT_NAME WHERE t.TABLE_NAME = 'Currencies' AND t.CONSTRAINT_TYPE = 'PRIMARY KEY';`, msg: 'Первичный ключ таблицы — столбец Code' }
          ],
          wrong: ['CREATE TABLE Currencies (Code char(3) PRIMARY KEY, Name nvarchar(50) NOT NULL);', 'CREATE TABLE Currencies (Code char(3) NOT NULL, Name nvarchar(50) NOT NULL UNIQUE);', 'CREATE TABLE Currencies (Code char(3) NOT NULL, Name nvarchar(50) NOT NULL, CONSTRAINT PK_Currencies PRIMARY KEY (Code, Name));'],
          alsoOk: ['CREATE TABLE Currencies (Code char(3), Name nvarchar(50) NOT NULL, PRIMARY KEY (Code), UNIQUE (Name));', 'CREATE TABLE dbo.Currencies (Name nvarchar(50) NOT NULL, Code char(3) NOT NULL); ALTER TABLE Currencies ADD CONSTRAINT PK_C PRIMARY KEY (Code); CREATE UNIQUE INDEX UX_Currencies ON Currencies (Name);']
        },
        {
          t: 'task', id: 'm19l1t4', title: 'Один план на филиал и месяц', write: true,
          text: '<p>В таблице <code>BranchPlans</code> план выдач: филиал <code>BranchID</code>, первый день месяца <code>PlanMonth</code>, сумма <code>LoanPlan</code>. Ключа у таблицы нет. Добавьте <b>первичный ключ</b> так, чтобы у филиала на один месяц был один план, а планов на разные месяцы — сколько угодно.</p>',
          setup: `CREATE TABLE BranchPlans (BranchID int NOT NULL, PlanMonth date NOT NULL, LoanPlan decimal(15,2) NOT NULL);
INSERT INTO BranchPlans VALUES (1, '20261001', 9000000), (1, '20261101', 9500000), (4, '20261001', 3000000), (4, '20261101', 3000000);`,
          solution: `ALTER TABLE BranchPlans
ADD CONSTRAINT PK_BranchPlans PRIMARY KEY (BranchID, PlanMonth);`,
          hint: 'Ни филиал, ни месяц по отдельности не уникальны. Уникальна пара.',
          probe: [
            { sql: `INSERT INTO BranchPlans VALUES (1, '20261201', 100), (6, '20261001', 200); SELECT BranchID, PlanMonth, LoanPlan FROM BranchPlans;`, msg: 'Другой месяц того же филиала и другой филиал в том же месяце должны вставляться' },
            { sql: `INSERT INTO BranchPlans VALUES (4, '20261001', 1);`, msg: 'Второй план филиала на тот же месяц вставиться не должен' },
            { sql: `SELECT k.COLUMN_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE k ON k.CONSTRAINT_NAME = t.CONSTRAINT_NAME WHERE t.TABLE_NAME = 'BranchPlans' AND t.CONSTRAINT_TYPE = 'PRIMARY KEY';`, msg: 'Нужен первичный ключ из двух столбцов' }
          ],
          wrong: ['ALTER TABLE BranchPlans ADD CONSTRAINT UQ_BranchPlans UNIQUE (BranchID, PlanMonth);', 'ALTER TABLE BranchPlans ADD CONSTRAINT PK_BranchPlans PRIMARY KEY (BranchID, PlanMonth, LoanPlan);', 'ALTER TABLE BranchPlans ADD PlanID int IDENTITY(1,1) CONSTRAINT PK_BranchPlans PRIMARY KEY;'],
          alsoOk: ['ALTER TABLE BranchPlans ADD PRIMARY KEY (PlanMonth, BranchID);']
        },
        {
          t: 'task', id: 'm19l1t5', title: 'Телефон без повторов', write: true,
          text: '<p>Один телефон — один клиент. Сделайте так, чтобы в <code>Clients</code> нельзя было записать уже занятый <code>Phone</code>, но клиентов <b>без телефона</b> (<code>NULL</code>) могло быть сколько угодно.</p>',
          solution: `CREATE UNIQUE INDEX UX_Clients_Phone
ON Clients (Phone)
WHERE Phone IS NOT NULL;`,
          hint: 'Обычный UNIQUE пустит только одного клиента без телефона. Нужен индекс с условием WHERE.',
          probe: [
            { sql: `UPDATE Clients SET Phone = NULL WHERE ClientID IN (1, 2); SELECT ClientID, Phone FROM Clients WHERE ClientID <= 3;`, msg: 'Клиентов без телефона может быть много' },
            { sql: `UPDATE Clients SET Phone = '+996557371959' WHERE ClientID = 1;`, msg: 'Телефон +996557371959 занят клиентом 3: отдать его клиенту 1 нельзя' }
          ],
          wrong: ['CREATE INDEX IX_Clients_Phone ON Clients (Phone) WHERE Phone IS NOT NULL;', 'ALTER TABLE Clients ALTER COLUMN Phone varchar(20) NULL;'],
          alsoOk: ['CREATE UNIQUE NONCLUSTERED INDEX IX_Phone ON dbo.Clients (Phone) INCLUDE (LastName) WHERE Phone IS NOT NULL;']
        }
      ]
    },
    /* ---------------------------------------------------------------- 2 */
    {
      id: 'm19l2', title: 'FOREIGN KEY: ссылка, которую нельзя порвать', minutes: 16,
      steps: [
        {
          t: 'text', title: 'Счёт без клиента',
          html: `<p>Клиента удалили, а его счёт остался. В отчёте по остаткам деньги есть, а чьи они — неизвестно. Такие строки называют <b>сиротами (orphans)</b>: они ссылаются на то, чего уже нет.</p>
<p><b>Внешний ключ (foreign key)</b> — правило «в этом столбце может стоять только номер, который есть в другой таблице». Таблицу, на которую ссылаются, называют родительской, а ту, где стоит ссылка, — дочерней.</p>
<pre class="sql">CREATE TABLE Cards (
    …
    AccountID int NOT NULL
        CONSTRAINT FK_Cards_Accounts FOREIGN KEY REFERENCES Accounts (AccountID)
);</pre>
<p>Правило работает в обе стороны: не даёт вставить ссылку в никуда и не даёт удалить строку, на которую кто-то ссылается.</p>`
        },
        {
          t: 'example', title: 'Обе стороны под охраной', write: true, expectError: true,
          html: '<p>В учебном банке внешние ключи уже есть. Попробуем их обойти.</p>',
          sql: `-- счёт для клиента, которого нет
INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, CloseDate, Balance)
VALUES (2001, '1280000000000001', 9999, 'KGS', N'Текущий', '20261101', NULL, 0);

-- удаляем клиента, у которого есть счета
DELETE FROM Clients WHERE ClientID = 4;`,
          after: `<p>Обе команды отклонены с одной и той же ошибкой <b>547</b>. В тексте сообщения всё есть: имя ключа, таблица и столбец. Читайте его целиком — обычно этого хватает, чтобы найти причину.</p><p>Замените <code>9999</code> на <code>4</code>: счёт откроется.</p>`
        },
        {
          t: 'example', title: 'Новая таблица со ссылками', write: true,
          sql: `CREATE TABLE Cards (
    CardID     int IDENTITY(1,1) CONSTRAINT PK_Cards PRIMARY KEY,
    CardNumber char(16) NOT NULL CONSTRAINT UQ_Cards_CardNumber UNIQUE,
    AccountID  int NOT NULL CONSTRAINT FK_Cards_Accounts  FOREIGN KEY REFERENCES Accounts (AccountID),
    IssuedBy   int NULL     CONSTRAINT FK_Cards_Employees FOREIGN KEY REFERENCES Employees (EmployeeID)
);

INSERT INTO Cards (CardNumber, AccountID, IssuedBy)
VALUES ('4169580000000001', 1001, 12),
       ('4169580000000002', 1002, NULL);

SELECT c.CardNumber, a.Balance, e.FullName AS IssuedBy
FROM Cards c
JOIN Accounts a ON a.AccountID = c.AccountID
LEFT JOIN Employees e ON e.EmployeeID = c.IssuedBy;`,
          after: `<p>У второй карты сотрудник не указан, и внешний ключ не против: <code>NULL</code> значит «ссылки нет», а не «ссылка в никуда». Если ссылка обязательна, столбцу нужен ещё и <code>NOT NULL</code>, как у <code>AccountID</code>.</p>`
        },
        {
          t: 'example', title: 'Связь поверх старых данных', write: true,
          setup: `CREATE TABLE CardRequests (RequestID int PRIMARY KEY, ClientID int NOT NULL, RequestDate date NOT NULL);
INSERT INTO CardRequests VALUES (1, 15, '20261005'), (2, 777, '20261006'), (3, 87, '20261007');`,
          html: '<p>Таблица заявок <code>CardRequests</code> жила без ключа. Прежде чем его добавить, ищем сирот — уже знакомым приёмом <code>LEFT JOIN … IS NULL</code>.</p>',
          sql: `SELECT r.RequestID, r.ClientID
FROM CardRequests r
LEFT JOIN Clients c ON c.ClientID = r.ClientID
WHERE c.ClientID IS NULL;

DELETE FROM CardRequests WHERE RequestID = 2;

ALTER TABLE CardRequests
ADD CONSTRAINT FK_CardRequests_Clients FOREIGN KEY (ClientID) REFERENCES Clients (ClientID);`,
          after: `<p>Заявка 2 ссылалась на клиента 777, которого нет. Мы её удалили, и ключ создался. Уберите <code>DELETE</code> и запустите снова: сервер проверит старые строки и откажет с ошибкой 547.</p><p>В жизни сирот не всегда удаляют. Иногда находят правильного клиента, иногда ставят <code>NULL</code> — это решает владелец данных.</p>`
        },
        {
          t: 'text', title: 'Родителя удаляют. Что делать с детьми?',
          html: `<p>Удаление клиента со счетами сервер отклонил. Это поведение по умолчанию, но его можно выбрать, дописав к ключу <code>ON DELETE …</code>:</p>
<table><tr><th>Правило</th><th>Что произойдёт</th><th>Когда подходит</th></tr>
<tr><td><code>NO ACTION</code></td><td>ошибка 547, никто не удалён</td><td>по умолчанию. Деньги, договоры, всё ценное</td></tr>
<tr><td><code>CASCADE</code></td><td>дети удаляются вместе с родителем</td><td>дети без родителя бессмысленны: строки черновика, вложения к письму</td></tr>
<tr><td><code>SET NULL</code></td><td>ссылка у детей становится пустой</td><td>дети важны сами по себе. Столбец должен разрешать <code>NULL</code></td></tr>
<tr><td><code>SET DEFAULT</code></td><td>в ссылку записывается значение по умолчанию</td><td>есть строка-заглушка, например «Без менеджера»</td></tr></table>
<p>То же самое пишут для смены ключа: <code>ON UPDATE …</code>. Если номер выдаёт сервер, он не меняется, и это не нужно.</p>
<div class="warn"><b>Каскад удаляет молча</b>Сервер сообщит только о строках, которые вы удалили сами: «затронуто строк: 1». О тысяче каскадных он не скажет. Там, где деньги, каскад не ставят.</div>`
        },
        {
          t: 'example', title: 'CASCADE и SET NULL на одной заявке', write: true,
          setup: `CREATE TABLE Applications (ApplicationID int PRIMARY KEY, ClientID int NOT NULL REFERENCES Clients (ClientID), Amount decimal(15,2) NOT NULL);
CREATE TABLE ApplicationDocs (DocID int PRIMARY KEY, DocName nvarchar(50) NOT NULL,
    ApplicationID int NOT NULL CONSTRAINT FK_Docs_Applications REFERENCES Applications (ApplicationID) ON DELETE CASCADE);
CREATE TABLE Calls (CallID int PRIMARY KEY, Topic nvarchar(50) NOT NULL,
    ApplicationID int NULL CONSTRAINT FK_Calls_Applications REFERENCES Applications (ApplicationID) ON DELETE SET NULL);
INSERT INTO Applications VALUES (1, 15, 50000), (2, 87, 300000);
INSERT INTO ApplicationDocs VALUES (1, N'Паспорт', 1), (2, N'Паспорт', 2), (3, N'Справка о доходах', 2);
INSERT INTO Calls VALUES (1, N'Уточнить сумму', 1), (2, N'Попросить справку', 2);`,
          html: '<p>К заявке <code>Applications</code> привязаны документы (<code>ON DELETE CASCADE</code>) и звонки (<code>ON DELETE SET NULL</code>). Таблицы уже созданы, удаляем заявку 2.</p>',
          sql: `DELETE FROM Applications WHERE ApplicationID = 2;

SELECT DocID, DocName, ApplicationID FROM ApplicationDocs;
SELECT CallID, Topic, ApplicationID FROM Calls;`,
          after: `<p>Мы удалили одну строку, а изменились три таблицы. Документы второй заявки исчезли вместе с ней. Звонок остался в журнале, но уже без ссылки. На вкладке «Что изменилось» видно всё, о чём сервер промолчал.</p>`
        },
        {
          t: 'quiz', id: 'm19l2q1',
          q: '<p>Сотрудник увольняется, и его строку удаляют из <code>Employees</code>. На него ссылаются выданные кредиты. Какое правило подойдёт для ссылки <code>Loans.EmployeeID</code>?</p>',
          options: ['<code>ON DELETE CASCADE</code>: лишние строки никому не нужны', '<code>NO ACTION</code>: удалять такого сотрудника нельзя, лучше пометить уволенным', 'Внешний ключ здесь вообще не нужен', '<code>ON DELETE CASCADE</code>, но только для погашенных кредитов'],
          answer: 1,
          explain: 'CASCADE вместе с сотрудником удалил бы его кредиты. Людей и договоры обычно не удаляют совсем: добавляют столбец вроде FireDate или IsActive. Каскад «по условию» невозможен.'
        },
        {
          t: 'text', title: 'Где ломаются внешние ключи',
          html: `<ul><li><b>1776</b> — ссылаться можно только на столбец с <code>PRIMARY KEY</code> или <code>UNIQUE</code>. Иначе непонятно, на какую из одинаковых строк указывает ссылка.</li>
<li><b>1778</b> — типы должны совпадать точно: <code>int</code> и <code>bigint</code> не подойдут друг другу.</li>
<li><b>3726</b> и <b>4712</b> — таблицу, на которую ссылаются, нельзя удалить через <code>DROP TABLE</code> и очистить через <code>TRUNCATE</code>, даже если дочерняя пуста.</li>
<li><b>1785</b> — каскад может прийти в одну таблицу двумя путями: через клиента напрямую и через его заявки. SQL Server такого не разрешает, один из путей оставляют <code>NO ACTION</code>.</li></ul>
<div class="note">Для внешнего ключа сервер <b>не создаёт индекс</b>, в отличие от <code>PRIMARY KEY</code>. А он нужен: при каждом удалении родителя сервер ищет его детей, и по этому же столбцу вы соединяете таблицы. Индекс добавляют сами: <code>CREATE INDEX IX_Cards_AccountID ON Cards (AccountID);</code></div>
<p>Ссылка работает только внутри одной базы. У временных таблиц внешние ключи не действуют.</p>`
        },
        {
          t: 'example', title: 'Карта связей всей базы',
          sql: `SELECT OBJECT_NAME(fk.parent_object_id)     AS ChildTable,
       COL_NAME(c.parent_object_id, c.parent_column_id) AS ChildColumn,
       OBJECT_NAME(fk.referenced_object_id) AS ParentTable,
       fk.delete_referential_action_desc    AS OnDelete,
       fk.name
FROM sys.foreign_keys fk
JOIN sys.foreign_key_columns c ON c.constraint_object_id = fk.object_id
ORDER BY ParentTable, ChildTable;`,
          after: `<p>Восемь связей банка. Начинайте с этого запроса знакомство с любой чужой базой: он точнее, чем догадки по именам столбцов. В <code>sys.foreign_keys</code> имена обманчивы: <code>parent_object_id</code> — это таблица, <b>в которой стоит</b> ключ, то есть дочерняя.</p>`
        },
        {
          t: 'order', id: 'm19l2q2',
          q: '<p>Платежи ссылаются на кредиты, кредиты — на клиентов. В каком порядке удалять эти три таблицы?</p>',
          items: ['Платежи', 'Кредиты', 'Клиенты'],
          explain: 'Сначала те, на кого никто не ссылается. Создавать и заполнять таблицы нужно в обратном порядке: от родителей к детям.'
        }
      ],
      training: [
        {
          t: 'quiz', id: 'm19l2t1',
          q: '<p>Команда <code>INSERT INTO Loans …</code> остановилась: «Конфликт инструкции INSERT с ограничением FOREIGN KEY "FK_Loans_LoanProducts"». Что случилось?</p>',
          options: ['Такой кредит уже есть', 'В справочнике продуктов нет продукта с указанным номером', 'Не заполнено обязательное поле', 'У вас нет прав на таблицу продуктов'],
          answer: 1,
          explain: 'Имя ключа говорит, куда ведёт ссылка: из Loans в LoanProducts. Проверьте ProductID: такого номера в справочнике нет.'
        },
        {
          t: 'task', id: 'm19l2t2', title: 'Карты к счетам', write: true,
          text: '<p>Создайте таблицу <code>Cards</code>: <code>CardID int</code> — первичный ключ (номер укажут при вставке, <code>IDENTITY</code> не нужен), <code>AccountID int</code> — обязательная ссылка на <code>Accounts</code>, <code>ExpireDate date</code> — обязательный срок действия.</p>',
          solution: `CREATE TABLE Cards (
    CardID     int  NOT NULL CONSTRAINT PK_Cards PRIMARY KEY,
    AccountID  int  NOT NULL CONSTRAINT FK_Cards_Accounts FOREIGN KEY REFERENCES Accounts (AccountID),
    ExpireDate date NOT NULL
);`,
          hint: 'После типа столбца: NOT NULL, а затем FOREIGN KEY REFERENCES Accounts (AccountID).',
          probe: [
            { sql: `INSERT INTO Cards (CardID, AccountID, ExpireDate) VALUES (1, 1001, '20301031'), (2, 1001, '20311031'); SELECT CardID, AccountID, ExpireDate FROM Cards;`, msg: 'К одному счёту можно выпустить несколько карт' },
            { sql: `INSERT INTO Cards (CardID, AccountID, ExpireDate) VALUES (3, 9999, '20301031');`, msg: 'Карта к несуществующему счёту вставиться не должна' },
            { sql: `INSERT INTO Cards (CardID, AccountID, ExpireDate) VALUES (4, NULL, '20301031');`, msg: 'Счёт у карты обязателен' },
            { sql: `INSERT INTO Cards (CardID, AccountID, ExpireDate) VALUES (1, 1002, '20301031');`, msg: 'Номер карты CardID — первичный ключ' }
          ],
          wrong: ['CREATE TABLE Cards (CardID int PRIMARY KEY, AccountID int NOT NULL, ExpireDate date NOT NULL);', 'CREATE TABLE Cards (CardID int PRIMARY KEY, AccountID int REFERENCES Accounts (AccountID), ExpireDate date NOT NULL);', 'CREATE TABLE Cards (CardID int PRIMARY KEY, AccountID int NOT NULL UNIQUE REFERENCES Accounts (AccountID), ExpireDate date NOT NULL);'],
          alsoOk: ['CREATE TABLE Cards (CardID int, AccountID int NOT NULL, ExpireDate date NOT NULL, PRIMARY KEY (CardID), FOREIGN KEY (AccountID) REFERENCES Accounts);']
        },
        {
          t: 'task', id: 'm19l2t3', title: 'Сироты среди обращений', write: true,
          text: '<p>В таблице <code>Complaints</code> (обращения клиентов: <code>ComplaintID</code>, <code>ClientID</code>, <code>Topic</code>) есть ссылки на клиентов, которых нет. Само обращение терять нельзя, поэтому у таких строк поставьте в <code>ClientID</code> <code>NULL</code>. Затем добавьте внешний ключ на <code>Clients</code>.</p>',
          setup: `CREATE TABLE Complaints (ComplaintID int PRIMARY KEY, ClientID int NULL, Topic nvarchar(100) NOT NULL);
INSERT INTO Complaints VALUES (1, 15, N'Не пришло СМС'), (2, 508, N'Списали комиссию'), (3, 87, N'Долгая очередь'), (4, 333, N'Не работает банкомат'), (5, NULL, N'Анонимно: грубый охранник');`,
          solution: `UPDATE Complaints
SET ClientID = NULL
WHERE ClientID NOT IN (SELECT ClientID FROM Clients);

ALTER TABLE Complaints
ADD CONSTRAINT FK_Complaints_Clients FOREIGN KEY (ClientID) REFERENCES Clients (ClientID);`,
          hint: 'Сначала UPDATE для номеров, которых нет в Clients, потом ALTER TABLE … ADD CONSTRAINT.',
          probe: [
            { sql: 'SELECT ComplaintID, ClientID, Topic FROM Complaints;', msg: 'Обращения должны остаться все пять, а у сирот ссылка — стать пустой' },
            { sql: `INSERT INTO Complaints (ComplaintID, ClientID, Topic) VALUES (6, 999, N'Проверка');`, msg: 'Внешний ключ должен отклонять обращение от несуществующего клиента' }
          ],
          wrong: ['DELETE FROM Complaints WHERE ClientID NOT IN (SELECT ClientID FROM Clients); ALTER TABLE Complaints ADD CONSTRAINT FK_Complaints_Clients FOREIGN KEY (ClientID) REFERENCES Clients (ClientID);', 'ALTER TABLE Complaints ADD CONSTRAINT FK_Complaints_Clients FOREIGN KEY (ClientID) REFERENCES Clients (ClientID);', 'UPDATE Complaints SET ClientID = NULL WHERE ClientID NOT IN (SELECT ClientID FROM Clients);'],
          alsoOk: ['UPDATE x SET ClientID = NULL FROM Complaints x LEFT JOIN Clients c ON c.ClientID = x.ClientID WHERE c.ClientID IS NULL; ALTER TABLE Complaints ADD FOREIGN KEY (ClientID) REFERENCES Clients;', 'UPDATE Complaints SET ClientID = NULL WHERE NOT EXISTS (SELECT 1 FROM Clients c WHERE c.ClientID = Complaints.ClientID); ALTER TABLE Complaints ADD CONSTRAINT FK1 FOREIGN KEY (ClientID) REFERENCES Clients (ClientID);']
        },
        {
          t: 'task', id: 'm19l2t4', title: 'Черновик уходит вместе со строками', write: true,
          text: '<p>Черновик платёжного поручения <code>Drafts</code> удалить нельзя: мешает ключ <code>FK_DraftLines_Drafts</code> таблицы <code>DraftLines</code>. Строки черновика сами по себе не нужны. Замените ключ так, чтобы строки удалялись <b>вместе с черновиком</b>. Изменить правило у готового ключа нельзя: его удаляют и создают заново.</p>',
          setup: `CREATE TABLE Drafts (DraftID int PRIMARY KEY, Author nvarchar(50) NOT NULL);
CREATE TABLE DraftLines (LineID int PRIMARY KEY, DraftID int NOT NULL CONSTRAINT FK_DraftLines_Drafts REFERENCES Drafts (DraftID), Amount decimal(15,2) NOT NULL);
INSERT INTO Drafts VALUES (1, N'Асель'), (2, N'Бакыт');
INSERT INTO DraftLines VALUES (1, 1, 500), (2, 1, 700), (3, 2, 900);`,
          solution: `ALTER TABLE DraftLines DROP CONSTRAINT FK_DraftLines_Drafts;

ALTER TABLE DraftLines
ADD CONSTRAINT FK_DraftLines_Drafts FOREIGN KEY (DraftID)
    REFERENCES Drafts (DraftID) ON DELETE CASCADE;`,
          hint: 'Две команды: DROP CONSTRAINT и ADD CONSTRAINT … ON DELETE CASCADE.',
          probe: [
            { sql: 'SELECT DraftID, Author FROM Drafts;', msg: 'Сами черновики удалять не нужно, меняем только правило' },
            { sql: 'DELETE FROM Drafts WHERE DraftID = 1; SELECT LineID, DraftID, Amount FROM DraftLines;', msg: 'После удаления черновика 1 его строки должны исчезнуть' },
            { sql: 'INSERT INTO DraftLines VALUES (9, 77, 1);', msg: 'Строка несуществующего черновика вставиться не должна' }
          ],
          wrong: ['ALTER TABLE DraftLines DROP CONSTRAINT FK_DraftLines_Drafts;', 'DELETE FROM DraftLines WHERE DraftID = 1; DELETE FROM Drafts WHERE DraftID = 1;', 'ALTER TABLE DraftLines DROP CONSTRAINT FK_DraftLines_Drafts; ALTER TABLE DraftLines ADD CONSTRAINT FK_DraftLines_Drafts FOREIGN KEY (DraftID) REFERENCES Drafts (DraftID) ON UPDATE CASCADE;'],
          alsoOk: ['ALTER TABLE DraftLines DROP CONSTRAINT FK_DraftLines_Drafts; ALTER TABLE DraftLines ADD FOREIGN KEY (DraftID) REFERENCES Drafts ON DELETE CASCADE ON UPDATE CASCADE;']
        },
        {
          t: 'task', id: 'm19l2t5', title: 'Кто ссылается на клиентов',
          text: '<p>Клиента не удаётся удалить. Узнайте, какие таблицы на него ссылаются: выведите имя дочерней таблицы <code>ChildTable</code> и имя ключа <code>KeyName</code> для всех внешних ключей, которые ведут в <code>Clients</code>.</p>',
          solution: `SELECT OBJECT_NAME(parent_object_id) AS ChildTable, name AS KeyName
FROM sys.foreign_keys
WHERE referenced_object_id = OBJECT_ID('Clients');`,
          check: { names: true },
          hint: 'В sys.foreign_keys таблица, на которую ссылаются, — это referenced_object_id.',
          wrong: [`SELECT OBJECT_NAME(referenced_object_id) AS ChildTable, name AS KeyName FROM sys.foreign_keys WHERE parent_object_id = OBJECT_ID('Clients');`],
          alsoOk: [`SELECT t.name AS ChildTable, f.name AS KeyName FROM sys.foreign_keys f JOIN sys.tables t ON t.object_id = f.parent_object_id JOIN sys.tables p ON p.object_id = f.referenced_object_id WHERE p.name = 'Clients';`]
        }
      ]
    },
    /* ---------------------------------------------------------------- 3 */
    {
      id: 'm19l3', title: 'CHECK и DEFAULT: какие значения допустимы', minutes: 15,
      steps: [
        {
          t: 'text', title: 'Кредит на минус сто сомов',
          html: `<p>Программа не даст ввести сумму меньше нуля. Но данные приходят не только из неё: ночная загрузка, скрипт коллеги, правка вручную. Все они идут мимо окошка с проверкой, а мимо таблицы не пройдёт никто.</p>
<p><b>CHECK</b> — условие, которое должна выполнить каждая строка. <b>DEFAULT</b> — значение, которое сервер подставит, если столбец в <code>INSERT</code> не назван.</p>
<table><tr><th>Что проверяем</th><th>Условие</th></tr>
<tr><td>диапазон</td><td><code>CHECK (TermMonths BETWEEN 3 AND 240)</code></td></tr>
<tr><td>список значений</td><td><code>CHECK (Status IN (N'Новая', N'Одобрена', N'Отказ'))</code></td></tr>
<tr><td>вид текста</td><td><code>CHECK (Phone LIKE '+996%')</code></td></tr>
<tr><td>только цифры</td><td><code>CHECK (CardNumber NOT LIKE '%[^0-9]%')</code></td></tr>
<tr><td>два столбца вместе</td><td><code>CHECK (CloseDate &gt;= OpenDate)</code></td></tr></table>
<p>Условие видит только <b>свою строку</b>. Подзапрос к другой таблице в <code>CHECK</code> не разрешён, ошибка 1046: для таких правил есть внешние ключи, процедуры и триггеры.</p>`
        },
        {
          t: 'example', title: 'Пять правил в одной таблице', write: true, expectError: true,
          sql: `CREATE TABLE Applications (
    ApplicationID int IDENTITY(1,1) CONSTRAINT PK_Applications PRIMARY KEY,
    Amount     decimal(15,2) NOT NULL CONSTRAINT CK_Applications_Amount CHECK (Amount > 0),
    TermMonths int           NOT NULL CONSTRAINT CK_Applications_Term   CHECK (TermMonths BETWEEN 3 AND 240),
    Status     nvarchar(20)  NOT NULL CONSTRAINT DF_Applications_Status DEFAULT N'Новая',
    CreatedOn  date          NOT NULL,
    DecidedOn  date          NULL,
    CONSTRAINT CK_Applications_Dates CHECK (DecidedOn >= CreatedOn)
);

INSERT INTO Applications (Amount, TermMonths, CreatedOn) VALUES (50000, 12, '20261005');
INSERT INTO Applications (Amount, TermMonths, CreatedOn) VALUES (-100, 12, '20261005');
INSERT INTO Applications (Amount, TermMonths, CreatedOn) VALUES (50000, 500, '20261005');
INSERT INTO Applications (Amount, TermMonths, CreatedOn, DecidedOn) VALUES (50000, 12, '20261005', '20261001');

SELECT * FROM Applications;`,
          after: `<p>Прошла только первая строка, и статус «Новая» сервер подставил сам. Остальные нарушили каждая своё правило. Номер ошибки у всех один, <b>547</b>, поэтому смотрите на имя: <code>CK_Applications_Term</code> сразу говорит, что дело в сроке.</p><p>Правило о двух датах написано отдельной строкой: оно относится не к одному столбцу, а ко всей таблице.</p>`
        },
        {
          t: 'text', title: '«Неизвестно» проходит',
          html: `<p>Вспомните <code>WHERE</code>: он берёт только строки, где ответ «да». А <code>CHECK</code> отклоняет только те, где ответ «нет». Разница — в ответе «неизвестно»:</p>
<table><tr><th>Amount</th><th><code>Amount &gt; 0</code></th><th>WHERE</th><th>CHECK</th></tr>
<tr><td>500</td><td>да</td><td>берёт</td><td>пускает</td></tr>
<tr><td>-100</td><td>нет</td><td>отбрасывает</td><td>отклоняет</td></tr>
<tr><td>NULL</td><td>неизвестно</td><td>отбрасывает</td><td><b>пускает</b></td></tr></table>
<p>Иногда это удобно. Правило <code>DecidedOn &gt;= CreatedOn</code> не мешает хранить заявку без решения: дата решения пустая, ответ «неизвестно», строка проходит. А если пустота недопустима, рядом с <code>CHECK</code> ставят <code>NOT NULL</code>.</p>`
        },
        {
          t: 'example', title: 'NULL прошёл сквозь CHECK', write: true,
          sql: `CREATE TABLE Fees (
    FeeID  int PRIMARY KEY,
    Amount decimal(15,2) CONSTRAINT CK_Fees_Amount CHECK (Amount > 0)
);

INSERT INTO Fees (FeeID, Amount) VALUES (1, 150), (2, NULL);

SELECT FeeID, Amount FROM Fees;`,
          after: `<p>Комиссия без суммы записалась, хотя правило требует «больше нуля». Допишите после <code>decimal(15,2)</code> слова <code>NOT NULL</code> — и команда <code>INSERT</code> остановится целиком: не вставится даже первая строка, потому что одна команда выполняется вся или никак.</p>`
        },
        {
          t: 'quiz', id: 'm19l3q1',
          q: `<p>У столбца правило <code>CHECK (Currency IN ('KGS', 'USD'))</code>, пустые значения разрешены. Что попадёт в таблицу?</p>`,
          options: [`Только <code>'KGS'</code> и <code>'USD'</code>`, `<code>'KGS'</code>, <code>'USD'</code> и <code>NULL</code>`, `<code>'KGS'</code>, <code>'USD'</code> и пустая строка <code>''</code>`, `Любое значение: CHECK только предупреждает`],
          answer: 1,
          explain: 'Для NULL ответ «неизвестно», а CHECK отклоняет только «нет». Пустая строка — обычное значение, которого нет в списке, поэтому она не пройдёт.'
        },
        {
          t: 'text', title: 'Дайте правилу имя',
          html: `<p>Если не написать <code>CONSTRAINT имя</code>, сервер сочинит его сам: <code>CK__Applicati__Amoun__3B75D760</code>. Хвост случайный, на тестовом и рабочем сервере он разный. Скрипт, который удаляет правило по имени, сработает на одном и упадёт на другом.</p>
<p>Обычно имена строят так: <code>PK_Таблица</code>, <code>FK_Дочерняя_Родительская</code>, <code>UQ_Таблица_Столбец</code>, <code>CK_Таблица_Смысл</code>, <code>DF_Таблица_Столбец</code>.</p>
<p>Изменить готовое ограничение нельзя: его удаляют и создают заново. То же с <code>DEFAULT</code>, это тоже ограничение, и оно не даст удалить столбец, пока его не снимут.</p>
<pre class="sql">ALTER TABLE Loans DROP CONSTRAINT CK_Loans_Term;
ALTER TABLE Loans ADD  CONSTRAINT CK_Loans_Term CHECK (TermMonths BETWEEN 3 AND 360);

ALTER TABLE Loans ADD  CONSTRAINT DF_Loans_Status DEFAULT N'Активен' FOR Status;</pre>
<div class="note"><code>DEFAULT</code> срабатывает, только когда столбец <b>не назван</b> в <code>INSERT</code> или вместо значения написано слово <code>DEFAULT</code>. Если передать <code>NULL</code> явно, запишется <code>NULL</code>.</div>`
        },
        {
          t: 'example', title: 'Меняем правило', write: true,
          setup: `ALTER TABLE Loans ADD CONSTRAINT CK_Loans_Overdue CHECK (DaysOverdue BETWEEN 0 AND 365);`,
          html: '<p>В таблице кредитов уже есть правило: просрочка от 0 до 365 дней. Банк решил хранить и более долгую.</p>',
          sql: `ALTER TABLE Loans DROP CONSTRAINT CK_Loans_Overdue;

ALTER TABLE Loans
ADD CONSTRAINT CK_Loans_Overdue CHECK (DaysOverdue >= 0);

SELECT name, definition
FROM sys.check_constraints
WHERE parent_object_id = OBJECT_ID('Loans');`,
          after: `<p>Все проверки таблицы перечислены в <code>sys.check_constraints</code>. На настоящем сервере текст правила выглядит чуть иначе: <code>([DaysOverdue]&gt;=(0))</code>. Сервер хранит его в своей записи, смысл тот же.</p>`
        },
        {
          t: 'text', title: 'Старые строки и доверие',
          html: `<p>Новое правило сервер сначала примеряет к старым строкам. Нашлось нарушение — ошибка 547, правило не создано. Есть обходной путь: <code>WITH NOCHECK</code>, «на старые не смотри, проверяй только новые».</p>
<pre class="sql">ALTER TABLE Loans WITH NOCHECK
ADD CONSTRAINT CK_Loans_Amount CHECK (Amount &gt;= 1000);</pre>
<p>Ещё правило можно на время выключить, например перед большой загрузкой, и включить обратно:</p>
<pre class="sql">ALTER TABLE Loans NOCHECK CONSTRAINT CK_Loans_Amount;            -- выключить
ALTER TABLE Loans CHECK CONSTRAINT CK_Loans_Amount;              -- включить, старые строки не проверять
ALTER TABLE Loans WITH CHECK CHECK CONSTRAINT CK_Loans_Amount;   -- включить и проверить все строки</pre>
<div class="warn"><b>Два слова CHECK подряд — не опечатка</b><code>WITH CHECK</code> — «проверь старые строки», <code>CHECK CONSTRAINT</code> — «включи». Без <code>WITH CHECK</code> правило работает, но сервер ему <b>не доверяет</b>: в столбце <code>is_not_trusted</code> стоит 1. Недоверенные правила не помогают строить быстрые планы запросов, а в таблице могут прятаться плохие строки.</div>
<p>Так можно поступать только с <code>CHECK</code> и <code>FOREIGN KEY</code>. <code>PRIMARY KEY</code> и <code>UNIQUE</code> проверяют старые строки всегда.</p>`
        },
        {
          t: 'example', title: 'Вернуть доверие', write: true,
          setup: `CREATE TABLE OldLoans (LoanID int PRIMARY KEY, Amount decimal(15,2) NOT NULL);
INSERT INTO OldLoans VALUES (1, 50000), (2, 0), (3, 120000);
ALTER TABLE OldLoans WITH NOCHECK ADD CONSTRAINT CK_OldLoans_Amount CHECK (Amount > 0);`,
          html: '<p>Правило для <code>OldLoans</code> когда-то создали с <code>WITH NOCHECK</code>. Одна строка его нарушает.</p>',
          sql: `SELECT name, is_disabled, is_not_trusted FROM sys.check_constraints;

SELECT LoanID, Amount FROM OldLoans WHERE NOT (Amount > 0);

UPDATE OldLoans SET Amount = 75000 WHERE LoanID = 2;   -- сумму нашли в договоре

ALTER TABLE OldLoans WITH CHECK CHECK CONSTRAINT CK_OldLoans_Amount;

SELECT name, is_disabled, is_not_trusted FROM sys.check_constraints;`,
          after: `<p>Порядок всегда такой: найти нарушителей, исправить, включить с проверкой. Было <code>is_not_trusted = 1</code>, стало 0. Уберите <code>UPDATE</code> — и включение с проверкой упадёт.</p><p>На настоящем сервере нарушителей всех правил таблицы сразу покажет команда <code>DBCC CHECKCONSTRAINTS ('OldLoans');</code></p>`
        },
        {
          t: 'quiz', id: 'm19l3q2',
          q: '<p>После ночной загрузки выполнили <code>ALTER TABLE Loans CHECK CONSTRAINT ALL;</code>. Ошибок нет. Можно ли теперь ручаться, что все строки соблюдают правила?</p>',
          options: ['Да, правила снова включены', 'Нет: загруженные строки никто не проверил, правила остались недоверенными', 'Да, если таблица небольшая', 'Нет: команда ничего не делает без имени ограничения'],
          answer: 1,
          explain: 'Правила включены, но действуют только для новых изменений. Чтобы проверить всё, нужно WITH CHECK CHECK CONSTRAINT ALL.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm19l3t1', title: 'Сумма кредита больше нуля', write: true,
          text: '<p>Добавьте в таблицу <code>Loans</code> правило: сумма <code>Amount</code> строго больше нуля.</p>',
          solution: `ALTER TABLE Loans
ADD CONSTRAINT CK_Loans_Amount CHECK (Amount > 0);`,
          probe: [
            { sql: `UPDATE Loans SET Amount = 0.01 WHERE LoanID = 7001; SELECT LoanID, Amount FROM Loans WHERE LoanID = 7001;`, msg: 'Любая сумма больше нуля допустима' },
            { sql: `UPDATE Loans SET Amount = 0 WHERE LoanID = 7001;`, msg: 'Ноль правило должно отклонять' },
            { sql: `UPDATE Loans SET Amount = -5 WHERE LoanID = 7001;`, msg: 'Отрицательную сумму правило должно отклонять' }
          ],
          wrong: ['ALTER TABLE Loans ADD CONSTRAINT CK_Loans_Amount CHECK (Amount >= 0);', 'ALTER TABLE Loans ADD CONSTRAINT CK_Loans_Amount CHECK (Amount >= 1);'],
          alsoOk: ['ALTER TABLE Loans ADD CHECK (0 < Amount);', 'ALTER TABLE Loans WITH NOCHECK ADD CONSTRAINT CK_A CHECK (NOT Amount <= 0);']
        },
        {
          t: 'task', id: 'm19l3t2', title: 'Закрыть раньше, чем открыть', write: true,
          text: '<p>Счёт не может закрыться раньше, чем открылся. Добавьте в <code>Accounts</code> правило: дата закрытия <code>CloseDate</code> не раньше даты открытия <code>OpenDate</code>. Незакрытые счета (<code>CloseDate</code> пустая) и счета, закрытые в день открытия, допустимы.</p>',
          solution: `ALTER TABLE Accounts
ADD CONSTRAINT CK_Accounts_Dates CHECK (CloseDate >= OpenDate);`,
          hint: 'Отдельно разрешать NULL не нужно: сравнение с ним даёт «неизвестно», а это CHECK пропускает.',
          probe: [
            { sql: `UPDATE Accounts SET CloseDate = OpenDate WHERE AccountID = 1001; UPDATE Accounts SET CloseDate = NULL WHERE AccountID = 1002; SELECT AccountID, OpenDate, CloseDate FROM Accounts WHERE AccountID IN (1001, 1002);`, msg: 'Закрыть счёт в день открытия и оставить дату пустой можно' },
            { sql: `UPDATE Accounts SET CloseDate = '20000101' WHERE AccountID = 1003;`, msg: 'Дату закрытия раньше открытия правило должно отклонять' }
          ],
          wrong: ['ALTER TABLE Accounts ADD CONSTRAINT CK_Accounts_Dates CHECK (CloseDate > OpenDate);', 'ALTER TABLE Accounts WITH NOCHECK ADD CONSTRAINT CK_Accounts_Dates CHECK (CloseDate IS NOT NULL AND CloseDate >= OpenDate);'],
          alsoOk: ['ALTER TABLE Accounts ADD CONSTRAINT CK_D CHECK (CloseDate IS NULL OR CloseDate >= OpenDate);', 'ALTER TABLE Accounts ADD CHECK (NOT CloseDate < OpenDate);']
        },
        {
          t: 'task', id: 'm19l3t3', title: 'Новый кредит всегда активен', write: true,
          text: `<p>При выдаче кредита оператор каждый раз пишет одно и то же: статус «Активен» и просрочка 0. Сделайте так, чтобы сервер подставлял это сам: значения по умолчанию для столбцов <code>Status</code> и <code>DaysOverdue</code> таблицы <code>Loans</code>.</p>`,
          solution: `ALTER TABLE Loans ADD CONSTRAINT DF_Loans_Status      DEFAULT N'Активен' FOR Status;
ALTER TABLE Loans ADD CONSTRAINT DF_Loans_DaysOverdue DEFAULT 0          FOR DaysOverdue;`,
          hint: 'ALTER TABLE … ADD CONSTRAINT имя DEFAULT значение FOR столбец — по одной команде на столбец.',
          probe: [
            { sql: `INSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate, Amount, InterestRate, TermMonths) VALUES (8001, 15, 1, 19, '20261102', 50000, 20, 12); SELECT LoanID, Status, DaysOverdue FROM Loans WHERE LoanID = 8001;`, msg: 'Если статус и просрочка не указаны, сервер должен подставить «Активен» и 0' },
            { sql: `SELECT COUNT(*) AS Cnt, SUM(DaysOverdue) AS Days, COUNT(DISTINCT Status) AS Statuses FROM Loans WHERE LoanID < 8000;`, msg: 'Старые кредиты меняться не должны' }
          ],
          wrong: [`ALTER TABLE Loans ADD CONSTRAINT DF_Loans_Status DEFAULT N'Активен' FOR Status;`, `UPDATE Loans SET Status = N'Активен', DaysOverdue = 0;`],
          alsoOk: [`ALTER TABLE Loans ADD DEFAULT N'Активен' FOR Status, DEFAULT 0 FOR DaysOverdue;`]
        },
        {
          t: 'task', id: 'm19l3t4', title: 'Правило, которому не верят', write: true,
          text: '<p>У таблицы <code>Deposits</code> правило <code>CK_Deposits_Rate</code> (ставка от 0 до 20) после загрузки осталось <b>выключенным</b>. Одна строка его нарушает: у вклада 3 ставка 135, а должно быть 13.5. Исправьте строку и включите правило так, чтобы сервер снова ему <b>доверял</b>.</p>',
          setup: `CREATE TABLE Deposits (DepositID int PRIMARY KEY, ClientID int NOT NULL, Rate decimal(5,2) NOT NULL CONSTRAINT CK_Deposits_Rate CHECK (Rate BETWEEN 0 AND 20));
ALTER TABLE Deposits NOCHECK CONSTRAINT CK_Deposits_Rate;
INSERT INTO Deposits VALUES (1, 15, 12), (2, 87, 14.25), (3, 199, 135), (4, 15, 10);`,
          solution: `UPDATE Deposits SET Rate = 13.5 WHERE DepositID = 3;

ALTER TABLE Deposits WITH CHECK CHECK CONSTRAINT CK_Deposits_Rate;`,
          hint: 'Сначала исправьте строку. Затем WITH CHECK CHECK CONSTRAINT — слово CHECK дважды.',
          probe: [
            { sql: 'SELECT DepositID, ClientID, Rate FROM Deposits;', msg: 'Исправить нужно только вклад 3' },
            { sql: `SELECT is_disabled, is_not_trusted FROM sys.check_constraints WHERE parent_object_id = OBJECT_ID('Deposits');`, msg: 'Правило должно быть включено (is_disabled = 0) и проверено (is_not_trusted = 0)' },
            { sql: 'INSERT INTO Deposits VALUES (5, 15, 21);', msg: 'Ставку 21 правило должно отклонять' }
          ],
          wrong: ['UPDATE Deposits SET Rate = 13.5 WHERE DepositID = 3; ALTER TABLE Deposits CHECK CONSTRAINT CK_Deposits_Rate;', 'DELETE FROM Deposits WHERE DepositID = 3; ALTER TABLE Deposits WITH CHECK CHECK CONSTRAINT CK_Deposits_Rate;', 'UPDATE Deposits SET Rate = 13.5 WHERE DepositID = 3;'],
          alsoOk: ['UPDATE Deposits SET Rate = Rate / 10 WHERE Rate > 20; ALTER TABLE Deposits WITH CHECK CHECK CONSTRAINT ALL;', 'ALTER TABLE Deposits DROP CONSTRAINT CK_Deposits_Rate; UPDATE Deposits SET Rate = 13.50 WHERE DepositID = 3; ALTER TABLE Deposits ADD CONSTRAINT CK_Deposits_Rate CHECK (Rate >= 0 AND Rate <= 20);']
        },
        {
          t: 'quiz', id: 'm19l3t5',
          q: '<p>Скрипт обновления <code>ALTER TABLE Orders DROP CONSTRAINT CK__Orders__Qty__4F7CD00D;</code> прошёл на тестовом сервере, а на рабочем упал: такого ограничения нет. Почему?</p>',
          options: ['На рабочем сервере другая версия SQL Server', 'Имя ограничению дал сервер, и на каждом сервере оно своё', 'Нужны права администратора', 'Ограничения нельзя удалять на рабочем сервере'],
          answer: 1,
          explain: 'Хвост имени случайный. Поэтому ограничения называют сами: CONSTRAINT CK_Orders_Qty.'
        }
      ]
    },
    /* ---------------------------------------------------------------- 4 */
    {
      id: 'm19l4', title: 'От листа Excel к таблицам: нормализация', minutes: 18,
      steps: [
        {
          t: 'text', title: 'Один лист на всё',
          html: `<p>Хозяйственный отдел ведёт закупки в Excel. Всё на одном листе, и первое время это удобно:</p>
<table><tr><th>Заказ</th><th>Дата</th><th>Поставщик</th><th>Телефон</th><th>Товары</th></tr>
<tr><td>1</td><td>05.10</td><td>Канцтовары</td><td>0312 40-10-10</td><td>Бумага А4; Ручки</td></tr>
<tr><td>2</td><td>12.10</td><td>Тонер-Сервис</td><td>0555 70-70-70</td><td>Картридж</td></tr>
<tr><td>3</td><td>19.10</td><td>Канцтовары</td><td><b>0312 40-10-11</b></td><td>Бумага А4; Степлер</td></tr>
<tr><td>4</td><td>26.10</td><td>Канцтовары</td><td>0312 40-10-10</td><td>Папки</td></tr></table>
<p>Со временем лист начинает врать:</p>
<ul><li><b>Изменение.</b> У поставщика новый телефон. Исправили в одной строке, в других забыли. Какой верный?</li>
<li><b>Удаление.</b> Удалили заказ 2 — и вместе с ним пропал телефон «Тонер-Сервиса».</li>
<li><b>Вставка.</b> Нового поставщика некуда записать, пока у него нет заказа.</li></ul>
<p>Причина одна: про поставщика написано в нескольких местах. <b>Нормализация</b> — это раскладывание данных по таблицам так, чтобы <b>каждый факт хранился один раз</b>.</p>`
        },
        {
          t: 'example', title: 'Поймать лист на противоречии',
          setup: SHEET,
          html: '<p>Лист загружен в таблицу <code>OrdersSheet</code> как есть. Ищем поставщиков, у которых телефонов больше одного.</p>',
          sql: `SELECT SupplierName,
       COUNT(*)                      AS Orders,
       COUNT(DISTINCT SupplierPhone) AS Phones,
       MIN(SupplierPhone)            AS Phone1,
       MAX(SupplierPhone)            AS Phone2
FROM OrdersSheet
GROUP BY SupplierName
HAVING COUNT(DISTINCT SupplierPhone) > 1;`,
          after: `<p>Такой запрос — быстрая проверка любого большого листа: если у одного клиента два адреса, а у одного товара две цены, данные пора раскладывать. Какой телефон верный, база не знает: это спрашивают у человека.</p>`
        },
        {
          t: 'example', title: 'Шаг 1: в одной ячейке — одно значение',
          setup: SHEET,
          html: `<p><b>Первая нормальная форма (1НФ)</b>: у таблицы есть ключ, в ячейке одно значение, нет столбцов-близнецов вроде «Телефон 1, Телефон 2, Телефон 3». Список через точку с запятой это правило нарушает: попробуйте посчитать по нему, сколько раз заказывали бумагу. Разбираем список на строки:</p>`,
          sql: `SELECT s.OrderNo, TRIM(i.value) AS Item
FROM OrdersSheet s
CROSS APPLY STRING_SPLIT(s.Items, ';') i;`,
          after: `<p>Было 4 заказа — стало 6 строк «заказ + товар». <code>STRING_SPLIT</code> режет текст по разделителю на строки, <code>CROSS APPLY</code> делает это для каждого заказа слева, <code>TRIM</code> убирает пробел после точки с запятой. Подробнее — в модуле 26.</p>`
        },
        {
          t: 'text', title: 'Шаги 2 и 3: каждый столбец — о своём',
          html: `<p>Задайте каждому столбцу вопрос: <b>«От чего ты зависишь?»</b> Верный ответ — «от ключа, от всего ключа и только от него».</p>
<p><b>Вторая форма (2НФ): от всего ключа.</b> Важна, когда ключ составной. В строках заказа ключ — «заказ + товар», а название товара зависит только от товара:</p>
<table><tr><th>OrderNo (ключ)</th><th>ItemID (ключ)</th><th>Qty</th><th>ItemName</th></tr><tr><td>1</td><td>7</td><td>10</td><td><b>Бумага А4</b></td></tr><tr><td>3</td><td>7</td><td>4</td><td><b>Бумага А4</b></td></tr></table>
<p><code>ItemName</code> уходит в таблицу товаров, <code>Qty</code> остаётся: количество относится именно к этой паре.</p>
<p><b>Третья форма (3НФ): только от ключа.</b> В таблице заказов телефон зависит не от номера заказа, а от поставщика, который в заказе указан:</p>
<table><tr><th>OrderNo (ключ)</th><th>OrderDate</th><th>SupplierName</th><th>SupplierPhone</th></tr><tr><td>1</td><td>05.10</td><td>Канцтовары</td><td><b>0312 40-10-10</b></td></tr></table>
<p>Телефон уходит в таблицу поставщиков, а в заказе остаётся ссылка <code>SupplierID</code>.</p>
<div class="key"><b>Коротко</b>1НФ — одно значение в ячейке. 2НФ — столбец зависит от всего ключа. 3НФ — столбец не зависит от другого неключевого столбца. На практике этого хватает почти всегда.</div>`
        },
        {
          t: 'quiz', id: 'm19l4q1',
          q: `<p>Таблица <code>Employees</code>: <code>EmployeeID</code> (ключ), <code>FullName</code>, <code>BranchID</code>, <code>BranchCity</code>. Что в ней не так?</p>`,
          options: ['Нарушена 1НФ: в ячейке несколько значений', 'Нарушена 2НФ: столбец зависит от части ключа', 'Нарушена 3НФ: город зависит от филиала, а не от сотрудника', 'Всё в порядке'],
          answer: 2,
          explain: 'Город определяется филиалом. Переедет филиал — придётся менять строки всех его сотрудников. Город должен лежать в таблице филиалов. О части ключа речи нет: ключ состоит из одного столбца.'
        },
        {
          t: 'example', title: 'Из одного листа — четыре таблицы', write: true,
          setup: SHEET,
          sql: `CREATE TABLE Suppliers (
    SupplierID   int IDENTITY(1,1) CONSTRAINT PK_Suppliers PRIMARY KEY,
    SupplierName nvarchar(100) NOT NULL CONSTRAINT UQ_Suppliers_Name UNIQUE,
    Phone        varchar(20)   NULL);
CREATE TABLE Items (
    ItemID   int IDENTITY(1,1) CONSTRAINT PK_Items PRIMARY KEY,
    ItemName nvarchar(100) NOT NULL CONSTRAINT UQ_Items_Name UNIQUE);
CREATE TABLE Orders (
    OrderNo    int  NOT NULL CONSTRAINT PK_Orders PRIMARY KEY,
    OrderDate  date NOT NULL,
    SupplierID int  NOT NULL CONSTRAINT FK_Orders_Suppliers REFERENCES Suppliers (SupplierID));
CREATE TABLE OrderItems (
    OrderNo int NOT NULL CONSTRAINT FK_OrderItems_Orders REFERENCES Orders (OrderNo),
    ItemID  int NOT NULL CONSTRAINT FK_OrderItems_Items  REFERENCES Items (ItemID),
    CONSTRAINT PK_OrderItems PRIMARY KEY (OrderNo, ItemID));

-- сначала родители: каждый поставщик и каждый товар по одному разу
INSERT INTO Suppliers (SupplierName, Phone)
SELECT SupplierName, MIN(SupplierPhone) FROM OrdersSheet GROUP BY SupplierName;

INSERT INTO Items (ItemName)
SELECT DISTINCT TRIM(i.value) FROM OrdersSheet CROSS APPLY STRING_SPLIT(Items, ';') i;

-- потом дети: вместо названий — номера
INSERT INTO Orders (OrderNo, OrderDate, SupplierID)
SELECT o.OrderNo, o.OrderDate, s.SupplierID
FROM OrdersSheet o JOIN Suppliers s ON s.SupplierName = o.SupplierName;

INSERT INTO OrderItems (OrderNo, ItemID)
SELECT o.OrderNo, it.ItemID
FROM OrdersSheet o
CROSS APPLY STRING_SPLIT(o.Items, ';') i
JOIN Items it ON it.ItemName = TRIM(i.value);

-- прежний лист собирается запросом
SELECT o.OrderNo, o.OrderDate, s.SupplierName, s.Phone, STRING_AGG(it.ItemName, N'; ') AS Items
FROM Orders o
JOIN Suppliers s   ON s.SupplierID = o.SupplierID
JOIN OrderItems oi ON oi.OrderNo = o.OrderNo
JOIN Items it      ON it.ItemID = oi.ItemID
GROUP BY o.OrderNo, o.OrderDate, s.SupplierName, s.Phone;`,
          after: `<p>Лист никуда не делся: последний запрос собирает его целиком, а <code>STRING_AGG</code> склеивает товары обратно в список. Но телефон теперь записан один раз, и во всех заказах он одинаковый. Из двух номеров «Канцтоваров» мы взяли меньший просто для примера.</p><p>Порядок вставки не случайный: внешние ключи не пустили бы заказ раньше поставщика.</p>`
        },
        {
          t: 'text', title: 'Как связаны таблицы',
          html: `<table><tr><th>Связь</th><th>Пример</th><th>Где стоит ссылка</th></tr>
<tr><td><b>Один ко многим (1:М)</b></td><td>у клиента много счетов, у счёта один клиент</td><td>в таблице на стороне «много»: <code>Accounts.ClientID</code></td></tr>
<tr><td><b>Многие ко многим (М:М)</b></td><td>у кредита несколько поручителей, один человек поручился за нескольких</td><td>в отдельной таблице-связке: <code>LoanID</code> + <code>ClientID</code></td></tr>
<tr><td><b>Один к одному (1:1)</b></td><td>у клиента одна анкета с редкими полями</td><td>ключ второй таблицы — он же ссылка на первую</td></tr></table>
<p>Связь «многие ко многим» двумя таблицами не записать. Нужна третья, где строка — одна пара. Её ключ обычно составной: одна и та же пара не должна появиться дважды. А ещё в ней есть место для того, что относится к паре: сумма поручительства, дата, количество.</p>`
        },
        {
          t: 'example', title: 'Поручители: многие ко многим', write: true, expectError: true,
          sql: `CREATE TABLE LoanGuarantors (
    LoanID   int NOT NULL CONSTRAINT FK_Guarantors_Loans   REFERENCES Loans (LoanID),
    ClientID int NOT NULL CONSTRAINT FK_Guarantors_Clients REFERENCES Clients (ClientID),
    Amount   decimal(15,2) NOT NULL CONSTRAINT CK_Guarantors_Amount CHECK (Amount > 0),
    CONSTRAINT PK_LoanGuarantors PRIMARY KEY (LoanID, ClientID)
);

INSERT INTO LoanGuarantors (LoanID, ClientID, Amount)
VALUES (7001, 15, 25000), (7001, 87, 26000), (7002, 15, 410000);

-- та же пара ещё раз
INSERT INTO LoanGuarantors (LoanID, ClientID, Amount) VALUES (7001, 15, 1000);

-- за какие кредиты поручился клиент 15
SELECT c.LastName, g.LoanID, l.Status, g.Amount
FROM LoanGuarantors g
JOIN Clients c ON c.ClientID = g.ClientID
JOIN Loans l   ON l.LoanID = g.LoanID
WHERE g.ClientID = 15;`,
          after: `<p>У кредита 7001 два поручителя, клиент 15 поручился дважды — и всё это обычные строки связки. Повтор пары отклонён составным ключом. В запросе через связку проходят два <code>JOIN</code>: один к людям, другой к кредитам.</p>`
        },
        {
          t: 'text', title: 'Когда правила нарушают нарочно',
          html: `<p>Иногда факт хранят дважды сознательно. Это <b>денормализация</b>, и у неё должна быть причина.</p>
<ul><li><b>История — не дубль.</b> Цена в строке заказа повторяет цену товара только в день продажи. Завтра товар подорожает, а в старом заказе цена должна остаться. Убирать её нельзя.</li>
<li><b>Готовый итог.</b> Остаток на счёте можно посчитать по всем операциям, но делать это при каждом входе в приложение слишком долго. Поэтому он хранится в <code>Accounts.Balance</code>, и каждая операция меняет его в одной транзакции (модуль 24).</li>
<li><b>Хранилище для отчётов.</b> Там данные почти не меняют, зато читают миллионами строк, и широкие таблицы удобнее.</li></ul>
<div class="warn"><b>Обратная крайность</b>Не стоит заводить отдельную таблицу для каждого списка из двух значений. Пол или вид счёта проще ограничить через <code>CHECK</code>. Справочник нужен, когда список растёт или у значения есть свои свойства: у валюты — название и число знаков.</div>`
        },
        {
          t: 'order', id: 'm19l4q2',
          q: '<p>Вам дают лист Excel и просят «сделать из этого базу». Расставьте шаги.</p>',
          items: ['Выписать, о чём здесь факты: заказы, поставщики, товары', 'Для каждого завести таблицу и первичный ключ', 'Перенести столбцы: каждый — в таблицу того, о чём он говорит', 'Связать таблицы внешними ключами, для «многие ко многим» добавить связку', 'Добавить NOT NULL, UNIQUE и CHECK', 'Перенести данные: сначала родители, потом дети'],
          explain: 'Сначала смысл, потом столбцы, потом связи и правила. Данные переносят последними, и ограничения сразу покажут ошибки старого листа.'
        }
      ],
      training: [
        {
          t: 'quiz', id: 'm19l4t1',
          q: `<p>Таблица оценок: ключ <code>(StudentID, CourseID)</code>, столбцы <code>Grade</code> и <code>CourseName</code>. Какой столбец лишний и почему?</p>`,
          options: ['<code>Grade</code>: оценка зависит от студента', '<code>CourseName</code>: название зависит только от курса, то есть от части ключа (2НФ)', '<code>CourseName</code>: в ячейке несколько значений (1НФ)', 'Лишних нет'],
          answer: 1,
          explain: 'Оценка относится к паре «студент + курс» и стоит на своём месте. Название курса повторится у каждого студента, ему место в таблице курсов.'
        },
        {
          t: 'task', id: 'm19l4t2', title: 'Сотрудники и курсы', write: true,
          text: '<p>Сотрудник проходит много курсов, на курс ходит много сотрудников. Таблица <code>Courses</code> (ключ <code>CourseID</code>) уже есть. Создайте связку <code>EmployeeCourses</code>: <code>EmployeeID int</code> — ссылка на <code>Employees</code>, <code>CourseID int</code> — ссылка на <code>Courses</code>, <code>PassedOn date</code> — когда пройден, может быть пустой. Одна и та же пара не должна повторяться.</p>',
          setup: `CREATE TABLE Courses (CourseID int PRIMARY KEY, CourseName nvarchar(100) NOT NULL);
INSERT INTO Courses VALUES (1, N'Кассовая дисциплина'), (2, N'Информационная безопасность');`,
          solution: `CREATE TABLE EmployeeCourses (
    EmployeeID int  NOT NULL CONSTRAINT FK_EC_Employees REFERENCES Employees (EmployeeID),
    CourseID   int  NOT NULL CONSTRAINT FK_EC_Courses   REFERENCES Courses (CourseID),
    PassedOn   date NULL,
    CONSTRAINT PK_EmployeeCourses PRIMARY KEY (EmployeeID, CourseID)
);`,
          hint: 'Две ссылки и составной ключ из них же.',
          probe: [
            { sql: `INSERT INTO EmployeeCourses (EmployeeID, CourseID, PassedOn) VALUES (5, 1, '20261010'), (5, 2, NULL), (6, 1, NULL); SELECT EmployeeID, CourseID, PassedOn FROM EmployeeCourses;`, msg: 'Сотрудник может пройти несколько курсов, а на курс могут ходить несколько сотрудников' },
            { sql: `INSERT INTO EmployeeCourses (EmployeeID, CourseID) VALUES (5, 1);`, msg: 'Пара «сотрудник + курс» не должна повторяться' },
            { sql: `INSERT INTO EmployeeCourses (EmployeeID, CourseID) VALUES (999, 1);`, msg: 'Сотрудника 999 нет' },
            { sql: `INSERT INTO EmployeeCourses (EmployeeID, CourseID) VALUES (6, 99);`, msg: 'Курса 99 нет' }
          ],
          wrong: ['CREATE TABLE EmployeeCourses (EmployeeID int NOT NULL REFERENCES Employees (EmployeeID), CourseID int NOT NULL REFERENCES Courses (CourseID), PassedOn date NULL);', 'CREATE TABLE EmployeeCourses (EmployeeID int PRIMARY KEY REFERENCES Employees (EmployeeID), CourseID int NOT NULL REFERENCES Courses (CourseID), PassedOn date NULL);', 'CREATE TABLE EmployeeCourses (EmployeeID int, CourseID int, PassedOn date NULL, PRIMARY KEY (EmployeeID, CourseID));'],
          alsoOk: ['CREATE TABLE EmployeeCourses (CourseID int NOT NULL, EmployeeID int NOT NULL, PassedOn date, PRIMARY KEY (CourseID, EmployeeID), FOREIGN KEY (CourseID) REFERENCES Courses, FOREIGN KEY (EmployeeID) REFERENCES Employees);']
        },
        {
          t: 'task', id: 'm19l4t3', title: 'Телефон 1, Телефон 2', write: true,
          text: '<p>В листе поставщиков <code>SupplierSheet</code> два столбца-близнеца: <code>Phone1</code> и <code>Phone2</code>. Перенесите телефоны в новую таблицу <code>SupplierPhones</code> со столбцами <code>SupplierID int</code> и <code>Phone varchar(20)</code>, ключ — оба столбца вместе. Одна строка — один телефон, пустые не переносите. Исходную таблицу не меняйте.</p>',
          setup: `CREATE TABLE SupplierSheet (SupplierID int PRIMARY KEY, SupplierName nvarchar(100) NOT NULL, Phone1 varchar(20) NULL, Phone2 varchar(20) NULL);
INSERT INTO SupplierSheet VALUES (1, N'Канцтовары', '0312 40-10-10', '0555 40-10-10'), (2, N'Тонер-Сервис', '0555 70-70-70', NULL), (3, N'Чистый дом', NULL, NULL), (4, N'Мебель Плюс', NULL, '0700 11-22-33');`,
          solution: `CREATE TABLE SupplierPhones (
    SupplierID int         NOT NULL,
    Phone      varchar(20) NOT NULL,
    CONSTRAINT PK_SupplierPhones PRIMARY KEY (SupplierID, Phone)
);

INSERT INTO SupplierPhones (SupplierID, Phone)
SELECT SupplierID, Phone1 FROM SupplierSheet WHERE Phone1 IS NOT NULL
UNION ALL
SELECT SupplierID, Phone2 FROM SupplierSheet WHERE Phone2 IS NOT NULL;`,
          hint: 'Два SELECT через UNION ALL: первые телефоны и вторые. Или UNPIVOT.',
          probe: [
            { sql: 'SELECT SupplierID, Phone FROM SupplierPhones;', msg: 'По строке на каждый заполненный телефон' },
            { sql: `INSERT INTO SupplierPhones (SupplierID, Phone) VALUES (2, '0555 70-70-70');`, msg: 'Один и тот же телефон у поставщика не должен повторяться' },
            { sql: 'SELECT SupplierID, SupplierName, Phone1, Phone2 FROM SupplierSheet;', msg: 'Исходный лист должен остаться прежним' }
          ],
          wrong: ['CREATE TABLE SupplierPhones (SupplierID int NOT NULL, Phone varchar(20) NOT NULL, PRIMARY KEY (SupplierID, Phone)); INSERT INTO SupplierPhones SELECT SupplierID, Phone1 FROM SupplierSheet WHERE Phone1 IS NOT NULL;', `CREATE TABLE SupplierPhones (SupplierID int NOT NULL, Phone varchar(20) NOT NULL, PRIMARY KEY (SupplierID, Phone)); INSERT INTO SupplierPhones SELECT SupplierID, ISNULL(Phone1, '') FROM SupplierSheet UNION SELECT SupplierID, ISNULL(Phone2, '') FROM SupplierSheet;`],
          alsoOk: ['CREATE TABLE SupplierPhones (SupplierID int REFERENCES SupplierSheet (SupplierID), Phone varchar(20), PRIMARY KEY (SupplierID, Phone)); INSERT INTO SupplierPhones SELECT SupplierID, Phone FROM SupplierSheet UNPIVOT (Phone FOR N IN (Phone1, Phone2)) u;', 'CREATE TABLE SupplierPhones (SupplierID int NOT NULL, Phone varchar(20) NOT NULL, CONSTRAINT PK1 PRIMARY KEY (Phone, SupplierID)); INSERT INTO SupplierPhones (SupplierID, Phone) SELECT s.SupplierID, v.P FROM SupplierSheet s CROSS APPLY (VALUES (s.Phone1), (s.Phone2)) v(P) WHERE v.P IS NOT NULL;']
        },
        {
          t: 'task', id: 'm19l4t4', title: 'Город — в свою таблицу', write: true,
          text: `<p>В таблице <code>Terminals</code> (терминалы оплаты) у каждого терминала записан город и его код: код зависит от города, а не от терминала. Сделайте три шага:</p><ol><li>создайте справочник <code>Cities</code>: <code>CityName nvarchar(50)</code> — первичный ключ, <code>PhoneCode varchar(10)</code> — обязательный;</li><li>заполните его городами из <code>Terminals</code>, каждый один раз;</li><li>удалите из <code>Terminals</code> столбец <code>PhoneCode</code> и свяжите <code>Terminals.CityName</code> с <code>Cities</code> внешним ключом.</li></ol>`,
          setup: `CREATE TABLE Terminals (TerminalID int PRIMARY KEY, Address nvarchar(100) NOT NULL, CityName nvarchar(50) NOT NULL, PhoneCode varchar(10) NOT NULL);
INSERT INTO Terminals VALUES (1, N'ТЦ «Бишкек Парк»', N'Бишкек', '0312'), (2, N'Базар «Дордой»', N'Бишкек', '0312'), (3, N'Рынок', N'Ош', '03222'), (4, N'Вокзал', N'Нарын', '03522'), (5, N'Аэропорт', N'Ош', '03222');`,
          solution: `CREATE TABLE Cities (
    CityName  nvarchar(50) NOT NULL CONSTRAINT PK_Cities PRIMARY KEY,
    PhoneCode varchar(10)  NOT NULL
);

INSERT INTO Cities (CityName, PhoneCode)
SELECT DISTINCT CityName, PhoneCode FROM Terminals;

ALTER TABLE Terminals DROP COLUMN PhoneCode;

ALTER TABLE Terminals
ADD CONSTRAINT FK_Terminals_Cities FOREIGN KEY (CityName) REFERENCES Cities (CityName);`,
          hint: 'SELECT DISTINCT город и код — готовое содержимое справочника. Столбец удаляют только после переноса.',
          probe: [
            { sql: 'SELECT CityName, PhoneCode FROM Cities;', msg: 'В справочнике по одной строке на город' },
            { sql: 'SELECT * FROM Terminals;', msg: 'В Terminals должны остаться номер, адрес и город' },
            { sql: `INSERT INTO Terminals (TerminalID, Address, CityName) VALUES (6, N'Центр', N'Талас');`, msg: 'Таласа нет в справочнике: терминал вставиться не должен' }
          ],
          wrong: ['CREATE TABLE Cities (CityName nvarchar(50) PRIMARY KEY, PhoneCode varchar(10) NOT NULL); INSERT INTO Cities SELECT DISTINCT CityName, PhoneCode FROM Terminals; ALTER TABLE Terminals DROP COLUMN PhoneCode;', 'CREATE TABLE Cities (CityName nvarchar(50) PRIMARY KEY, PhoneCode varchar(10) NOT NULL); INSERT INTO Cities SELECT DISTINCT CityName, PhoneCode FROM Terminals; ALTER TABLE Terminals ADD CONSTRAINT FK_T FOREIGN KEY (CityName) REFERENCES Cities (CityName);'],
          alsoOk: ['CREATE TABLE Cities (CityName nvarchar(50) PRIMARY KEY, PhoneCode varchar(10) NOT NULL); INSERT INTO Cities SELECT CityName, MAX(PhoneCode) FROM Terminals GROUP BY CityName; ALTER TABLE Terminals ADD FOREIGN KEY (CityName) REFERENCES Cities; ALTER TABLE Terminals DROP COLUMN PhoneCode;']
        },
        {
          t: 'quiz', id: 'm19l4t5',
          q: '<p>В строке чека хранится цена товара, хотя она есть и в справочнике товаров. Коллега предлагает её убрать: «это же дубль». Что ответить?</p>',
          options: ['Согласиться: факт должен храниться один раз', 'Это не дубль: в чеке цена на момент продажи, и меняться вместе со справочником она не должна', 'Убрать цену из справочника, оставить в чеке', 'Хранить в чеке только название товара'],
          answer: 1,
          explain: 'Цена сегодня и цена в день продажи — два разных факта. После подорожания старые чеки показали бы неверную сумму.'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm19hw1', title: 'Сейфовые ячейки', write: true,
      text: `<p>Банк начинает сдавать ячейки. Создайте таблицу <code>SafeBoxes</code>:</p><ul><li><code>BoxID int</code> — первичный ключ, номер ставит сервер (<code>IDENTITY</code>);</li><li><code>BranchID int</code> — обязательная ссылка на <code>Branches</code>;</li><li><code>BoxNumber int</code> — номер на дверце, обязательный. В одном филиале он не повторяется, в разных — может;</li><li><code>BoxSize char(1)</code> — обязательный, только <code>S</code>, <code>M</code> или <code>L</code>;</li><li><code>Price decimal(10,2)</code> — обязательная, больше нуля.</li></ul>`,
      solution: `CREATE TABLE SafeBoxes (
    BoxID     int IDENTITY(1,1) CONSTRAINT PK_SafeBoxes PRIMARY KEY,
    BranchID  int           NOT NULL CONSTRAINT FK_SafeBoxes_Branches REFERENCES Branches (BranchID),
    BoxNumber int           NOT NULL,
    BoxSize   char(1)       NOT NULL CONSTRAINT CK_SafeBoxes_Size  CHECK (BoxSize IN ('S', 'M', 'L')),
    Price     decimal(10,2) NOT NULL CONSTRAINT CK_SafeBoxes_Price CHECK (Price > 0),
    CONSTRAINT UQ_SafeBoxes_Number UNIQUE (BranchID, BoxNumber)
);`,
      hint: 'Уникальна пара «филиал + номер на дверце». Такое правило пишут отдельной строкой после столбцов.',
      probe: [
        { sql: `INSERT INTO SafeBoxes (BranchID, BoxNumber, BoxSize, Price) VALUES (1, 1, 'S', 500), (1, 2, 'L', 1500), (4, 1, 'M', 0.01); SELECT BoxID, BranchID, BoxNumber, BoxSize, Price FROM SafeBoxes;`, msg: 'Ячейка с номером 1 может быть и в филиале 1, и в филиале 4' },
        { sql: `BEGIN TRY INSERT INTO SafeBoxes (BranchID, BoxNumber, BoxSize, Price) VALUES (1, 2, 'S', 700); END TRY BEGIN CATCH END CATCH; SELECT COUNT(*) AS Cnt FROM SafeBoxes;`, msg: 'Вторая ячейка номер 2 в филиале 1 появиться не должна' },
        { sql: `INSERT INTO SafeBoxes (BranchID, BoxNumber, BoxSize, Price) VALUES (99, 1, 'S', 500);`, msg: 'Филиала 99 нет' },
        { sql: `INSERT INTO SafeBoxes (BranchID, BoxNumber, BoxSize, Price) VALUES (5, 1, 'X', 500);`, msg: 'Размера X не бывает' },
        { sql: `INSERT INTO SafeBoxes (BranchID, BoxNumber, BoxSize, Price) VALUES (5, 1, 'S', 0);`, msg: 'Цена должна быть больше нуля' },
        { sql: `INSERT INTO SafeBoxes (BranchID, BoxNumber, BoxSize, Price) VALUES (5, 1, 'S', NULL);`, msg: 'Цена обязательна' }
      ],
      wrong: [`CREATE TABLE SafeBoxes (BoxID int IDENTITY PRIMARY KEY, BranchID int NOT NULL REFERENCES Branches (BranchID), BoxNumber int NOT NULL UNIQUE, BoxSize char(1) NOT NULL CHECK (BoxSize IN ('S','M','L')), Price decimal(10,2) NOT NULL CHECK (Price > 0));`, `CREATE TABLE SafeBoxes (BoxID int IDENTITY PRIMARY KEY, BranchID int NOT NULL REFERENCES Branches (BranchID), BoxNumber int NOT NULL, BoxSize char(1) NOT NULL CHECK (BoxSize IN ('S','M','L')), Price decimal(10,2) CHECK (Price > 0), UNIQUE (BranchID, BoxNumber));`],
      alsoOk: [`CREATE TABLE SafeBoxes (BoxID int IDENTITY(1,1) NOT NULL, BranchID int NOT NULL, BoxNumber int NOT NULL, BoxSize char(1) NOT NULL, Price decimal(10,2) NOT NULL, PRIMARY KEY (BoxID), FOREIGN KEY (BranchID) REFERENCES Branches, CHECK (BoxSize = 'S' OR BoxSize = 'M' OR BoxSize = 'L'), CHECK (Price > 0)); CREATE UNIQUE INDEX UX_Box ON SafeBoxes (BranchID, BoxNumber);`]
    },
    {
      id: 'm19hw2', title: 'У каких таблиц нет ключа',
      text: '<p>Аудитор просит список таблиц базы, у которых <b>нет первичного ключа</b>. Выведите один столбец <code>TableName</code>. Имена таблиц — в <code>sys.tables</code>, ключи — в <code>sys.key_constraints</code> (у первичных <code>type = \'PK\'</code>).</p>',
      solution: `SELECT t.name AS TableName
FROM sys.tables t
WHERE NOT EXISTS (
    SELECT 1
    FROM sys.key_constraints k
    WHERE k.parent_object_id = t.object_id AND k.type = 'PK'
);`,
      check: { names: true },
      hint: 'Все таблицы, для которых нет строки в sys.key_constraints. NOT EXISTS или LEFT JOIN … IS NULL.',
      wrong: [`SELECT t.name AS TableName FROM sys.tables t WHERE EXISTS (SELECT 1 FROM sys.key_constraints k WHERE k.parent_object_id = t.object_id AND k.type = 'PK');`],
      alsoOk: [`SELECT t.TABLE_NAME AS TableName FROM INFORMATION_SCHEMA.TABLES t LEFT JOIN INFORMATION_SCHEMA.TABLE_CONSTRAINTS c ON c.TABLE_NAME = t.TABLE_NAME AND c.CONSTRAINT_TYPE = 'PRIMARY KEY' WHERE c.CONSTRAINT_NAME IS NULL;`, `SELECT name AS TableName FROM sys.tables WHERE OBJECTPROPERTY(object_id, 'TableHasPrimaryKey') = 0;`],
      explain: '<p>Такая таблица в банке одна — курсы валют. В первом уроке вы уже видели, какой ключ ей нужен.</p>'
    },
    {
      id: 'm19hw3', title: 'Порядок в курсах валют', write: true,
      text: `<p>Наведите порядок в таблице <code>CurrencyRates</code>:</p><ul><li>на одну дату у валюты может быть только один курс — сделайте это <b>первичным ключом</b>;</li><li>курс <code>Rate</code> больше нуля;</li><li>если дата не указана, пусть подставляется <b>сегодняшняя</b>: <code>CAST(GETDATE() AS date)</code>.</li></ul>`,
      solution: `ALTER TABLE CurrencyRates ADD CONSTRAINT PK_CurrencyRates PRIMARY KEY (RateDate, Currency);
ALTER TABLE CurrencyRates ADD CONSTRAINT CK_CurrencyRates_Rate CHECK (Rate > 0);
ALTER TABLE CurrencyRates ADD CONSTRAINT DF_CurrencyRates_Date DEFAULT CAST(GETDATE() AS date) FOR RateDate;`,
      hint: 'Три команды ALTER TABLE … ADD CONSTRAINT: PRIMARY KEY, CHECK и DEFAULT … FOR столбец.',
      probe: [
        { sql: `INSERT INTO CurrencyRates (RateDate, Currency, Rate) VALUES ('20301231', 'USD', 90), ('20301231', 'EUR', 99); SELECT Currency, Rate FROM CurrencyRates WHERE RateDate = '20301231';`, msg: 'Два курса разных валют на одну дату допустимы' },
        { sql: `INSERT INTO CurrencyRates (RateDate, Currency, Rate) VALUES ('20301231', 'USD', 91);`, msg: 'Второй курс доллара на ту же дату вставиться не должен' },
        { sql: `INSERT INTO CurrencyRates (RateDate, Currency, Rate) VALUES ('20301230', 'USD', 0);`, msg: 'Нулевой курс вставиться не должен' },
        { sql: `INSERT INTO CurrencyRates (Currency, Rate) VALUES ('CNY', 12.5); SELECT Currency, Rate, DATEDIFF(day, RateDate, GETDATE()) AS DaysAgo FROM CurrencyRates WHERE Currency = 'CNY';`, msg: 'Без даты должен записаться курс на сегодня' },
        { sql: `SELECT k.COLUMN_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE k ON k.CONSTRAINT_NAME = t.CONSTRAINT_NAME WHERE t.TABLE_NAME = 'CurrencyRates' AND t.CONSTRAINT_TYPE = 'PRIMARY KEY';`, msg: 'Нужен первичный ключ из даты и валюты' }
      ],
      wrong: ['ALTER TABLE CurrencyRates ADD CONSTRAINT PK_CurrencyRates PRIMARY KEY (RateDate, Currency); ALTER TABLE CurrencyRates ADD CONSTRAINT CK_CurrencyRates_Rate CHECK (Rate > 0);', `ALTER TABLE CurrencyRates ADD CONSTRAINT PK_CurrencyRates PRIMARY KEY (RateDate, Currency); ALTER TABLE CurrencyRates ADD CONSTRAINT CK_CurrencyRates_Rate CHECK (Rate > 0); ALTER TABLE CurrencyRates ADD CONSTRAINT DF_CurrencyRates_Date DEFAULT '20261101' FOR RateDate;`],
      alsoOk: ['ALTER TABLE CurrencyRates ADD PRIMARY KEY (Currency, RateDate), CHECK (Rate > 0), DEFAULT GETDATE() FOR RateDate;']
    },
    {
      id: 'm19hw4', title: 'Заявка удаляется, звонки остаются', write: true,
      text: `<p>Заявки <code>Requests</code> нужно иногда удалять, а сейчас мешают две таблицы. Настройте ключи (старые: <code>FK_Files_Requests</code> и <code>FK_Talks_Requests</code>):</p><ul><li>файлы <code>RequestFiles</code> удаляются вместе с заявкой;</li><li>разговоры <code>Talks</code> остаются, но их ссылка <code>RequestID</code> становится пустой.</li></ul><p>После этого удалите заявку <b>2</b>.</p>`,
      setup: `CREATE TABLE Requests (RequestID int PRIMARY KEY, ClientID int NOT NULL REFERENCES Clients (ClientID));
CREATE TABLE RequestFiles (FileID int PRIMARY KEY, RequestID int NOT NULL CONSTRAINT FK_Files_Requests REFERENCES Requests (RequestID), FileName nvarchar(50) NOT NULL);
CREATE TABLE Talks (TalkID int PRIMARY KEY, RequestID int NULL CONSTRAINT FK_Talks_Requests REFERENCES Requests (RequestID), Note nvarchar(100) NOT NULL);
INSERT INTO Requests VALUES (1, 15), (2, 87), (3, 199);
INSERT INTO RequestFiles VALUES (1, 1, N'паспорт.pdf'), (2, 2, N'паспорт.pdf'), (3, 2, N'справка.pdf'), (4, 3, N'паспорт.pdf');
INSERT INTO Talks VALUES (1, 2, N'Перезвонить в пятницу'), (2, 3, N'Уточнить адрес');`,
      solution: `ALTER TABLE RequestFiles DROP CONSTRAINT FK_Files_Requests;
ALTER TABLE RequestFiles ADD CONSTRAINT FK_Files_Requests
    FOREIGN KEY (RequestID) REFERENCES Requests (RequestID) ON DELETE CASCADE;

ALTER TABLE Talks DROP CONSTRAINT FK_Talks_Requests;
ALTER TABLE Talks ADD CONSTRAINT FK_Talks_Requests
    FOREIGN KEY (RequestID) REFERENCES Requests (RequestID) ON DELETE SET NULL;

DELETE FROM Requests WHERE RequestID = 2;`,
      hint: 'Каждый ключ удалите и создайте заново: у файлов ON DELETE CASCADE, у разговоров ON DELETE SET NULL.',
      probe: [
        { sql: 'SELECT RequestID, ClientID FROM Requests;', msg: 'Удалить нужно только заявку 2' },
        { sql: 'SELECT FileID, RequestID, FileName FROM RequestFiles;', msg: 'Файлы заявки 2 должны исчезнуть, остальные — остаться' },
        { sql: 'SELECT TalkID, RequestID, Note FROM Talks;', msg: 'Разговоры должны остаться все' },
        { sql: 'DELETE FROM Requests WHERE RequestID = 3; SELECT f.Files, t.Talks, t.Links FROM (SELECT COUNT(*) AS Files FROM RequestFiles) f CROSS JOIN (SELECT COUNT(*) AS Talks, COUNT(RequestID) AS Links FROM Talks) t;', msg: 'Правила должны работать и для следующих удалений' },
        { sql: `INSERT INTO Talks VALUES (9, 77, N'Проверка');`, msg: 'Ссылка на несуществующую заявку по-прежнему запрещена' }
      ],
      wrong: ['DELETE FROM RequestFiles WHERE RequestID = 2; UPDATE Talks SET RequestID = NULL WHERE RequestID = 2; DELETE FROM Requests WHERE RequestID = 2;', 'ALTER TABLE RequestFiles DROP CONSTRAINT FK_Files_Requests; ALTER TABLE RequestFiles ADD CONSTRAINT FK_Files_Requests FOREIGN KEY (RequestID) REFERENCES Requests (RequestID) ON DELETE CASCADE; ALTER TABLE Talks DROP CONSTRAINT FK_Talks_Requests; ALTER TABLE Talks ADD CONSTRAINT FK_Talks_Requests FOREIGN KEY (RequestID) REFERENCES Requests (RequestID) ON DELETE CASCADE; DELETE FROM Requests WHERE RequestID = 2;'],
      alsoOk: ['ALTER TABLE Talks DROP CONSTRAINT FK_Talks_Requests; ALTER TABLE RequestFiles DROP CONSTRAINT FK_Files_Requests; ALTER TABLE Talks ADD FOREIGN KEY (RequestID) REFERENCES Requests ON DELETE SET NULL; ALTER TABLE RequestFiles ADD FOREIGN KEY (RequestID) REFERENCES Requests ON DELETE CASCADE; DELETE Requests WHERE RequestID = 2;']
    },
    {
      id: 'm19hw5', title: 'После ночной загрузки', write: true,
      text: `<p>Перед загрузкой в <code>Payments</code> выключили все правила и забыли включить. Таблица: <code>PaymentID</code>, <code>LoanID</code> (ссылка на <code>Loans</code>, ключ <code>FK_Payments_Loans</code>), <code>Amount</code> (правило <code>CK_Payments_Amount</code>: больше нуля).</p><ol><li>Платежи по несуществующим кредитам удалите.</li><li>У отрицательных сумм уберите минус: это ошибка выгрузки.</li><li>Включите оба правила с проверкой всех строк, чтобы сервер им <b>доверял</b>.</li></ol>`,
      setup: `CREATE TABLE Payments (PaymentID int PRIMARY KEY, LoanID int NOT NULL CONSTRAINT FK_Payments_Loans REFERENCES Loans (LoanID), Amount decimal(15,2) NOT NULL CONSTRAINT CK_Payments_Amount CHECK (Amount > 0));
ALTER TABLE Payments NOCHECK CONSTRAINT ALL;
INSERT INTO Payments VALUES (1, 7001, 4500), (2, 7003, -8200), (3, 9001, 1000), (4, 7001, 4500), (5, 7010, -150.50), (6, 1, 99);`,
      solution: `DELETE FROM Payments
WHERE LoanID NOT IN (SELECT LoanID FROM Loans);

UPDATE Payments
SET Amount = -Amount
WHERE Amount < 0;

ALTER TABLE Payments WITH CHECK CHECK CONSTRAINT ALL;`,
      hint: 'Последняя команда: WITH CHECK CHECK CONSTRAINT ALL. Без WITH CHECK доверие не вернётся.',
      probe: [
        { sql: 'SELECT PaymentID, LoanID, Amount FROM Payments;', msg: 'Должны остаться платежи по настоящим кредитам, все суммы положительные' },
        { sql: `SELECT is_disabled, is_not_trusted FROM sys.foreign_keys WHERE parent_object_id = OBJECT_ID('Payments') UNION ALL SELECT is_disabled, is_not_trusted FROM sys.check_constraints WHERE parent_object_id = OBJECT_ID('Payments');`, msg: 'Оба правила должны быть включены и проверены: is_disabled = 0, is_not_trusted = 0' },
        { sql: 'INSERT INTO Payments VALUES (10, 9001, 5);', msg: 'Платёж по несуществующему кредиту вставиться не должен' }
      ],
      wrong: ['DELETE FROM Payments WHERE LoanID NOT IN (SELECT LoanID FROM Loans); UPDATE Payments SET Amount = -Amount WHERE Amount < 0; ALTER TABLE Payments CHECK CONSTRAINT ALL;', 'DELETE FROM Payments WHERE LoanID NOT IN (SELECT LoanID FROM Loans) OR Amount < 0; ALTER TABLE Payments WITH CHECK CHECK CONSTRAINT ALL;', 'ALTER TABLE Payments WITH CHECK CHECK CONSTRAINT ALL;'],
      alsoOk: ['UPDATE Payments SET Amount = ABS(Amount); DELETE p FROM Payments p LEFT JOIN Loans l ON l.LoanID = p.LoanID WHERE l.LoanID IS NULL; ALTER TABLE Payments WITH CHECK CHECK CONSTRAINT FK_Payments_Loans; ALTER TABLE Payments WITH CHECK CHECK CONSTRAINT CK_Payments_Amount;']
    },
    {
      id: 'm19hw6', title: 'Лист «Обучение» превращается в базу', write: true,
      text: `<p>Отдел кадров ведёт обучение одним листом <code>TrainingSheet</code>: <code>EmployeeID</code>, <code>CourseName</code>, <code>Trainer</code> (кто ведёт курс), <code>Score</code> (оценка, может быть пустой). Тренер зависит от курса, поэтому лист раскладываем на две таблицы:</p>
<ul><li><code>Courses</code>: <code>CourseID int IDENTITY(1,1)</code> — первичный ключ, <code>CourseName nvarchar(100)</code> — обязательное, без повторов, <code>Trainer nvarchar(100)</code> — обязательный;</li>
<li><code>CourseResults</code>: <code>CourseID int</code> — ссылка на <code>Courses</code>, <code>EmployeeID int</code> — ссылка на <code>Employees</code>, <code>Score int</code> — пусто или от 0 до 100. Ключ — курс и сотрудник вместе.</li></ul>
<p>Создайте таблицы и перенесите в них данные листа. Сам лист не меняйте.</p>`,
      setup: `CREATE TABLE TrainingSheet (EmployeeID int NOT NULL, CourseName nvarchar(100) NOT NULL, Trainer nvarchar(100) NOT NULL, Score int NULL);
INSERT INTO TrainingSheet VALUES (5, N'Кассовая дисциплина', N'Исаева Г.', 88), (6, N'Кассовая дисциплина', N'Исаева Г.', 71), (5, N'Информационная безопасность', N'Ли В.', NULL), (7, N'Информационная безопасность', N'Ли В.', 95), (8, N'Excel для отчётов', N'Исаева Г.', 60);`,
      solution: `CREATE TABLE Courses (
    CourseID   int IDENTITY(1,1) CONSTRAINT PK_Courses PRIMARY KEY,
    CourseName nvarchar(100) NOT NULL CONSTRAINT UQ_Courses_Name UNIQUE,
    Trainer    nvarchar(100) NOT NULL
);

CREATE TABLE CourseResults (
    CourseID   int NOT NULL CONSTRAINT FK_Results_Courses   REFERENCES Courses (CourseID),
    EmployeeID int NOT NULL CONSTRAINT FK_Results_Employees REFERENCES Employees (EmployeeID),
    Score      int NULL CONSTRAINT CK_Results_Score CHECK (Score BETWEEN 0 AND 100),
    CONSTRAINT PK_CourseResults PRIMARY KEY (CourseID, EmployeeID)
);

INSERT INTO Courses (CourseName, Trainer)
SELECT DISTINCT CourseName, Trainer FROM TrainingSheet;

INSERT INTO CourseResults (CourseID, EmployeeID, Score)
SELECT c.CourseID, s.EmployeeID, s.Score
FROM TrainingSheet s
JOIN Courses c ON c.CourseName = s.CourseName;`,
      hint: 'Сначала справочник курсов через SELECT DISTINCT, потом результаты: соедините лист с Courses по названию и возьмите оттуда CourseID.',
      probe: [
        { sql: 'SELECT CourseName, Trainer FROM Courses;', msg: 'Каждый курс — одной строкой, со своим тренером' },
        { sql: 'SELECT c.CourseName, r.EmployeeID, r.Score FROM CourseResults r JOIN Courses c ON c.CourseID = r.CourseID;', msg: 'Все результаты листа должны попасть в CourseResults' },
        { sql: `BEGIN TRY INSERT INTO Courses (CourseName, Trainer) VALUES (N'Excel для отчётов', N'Другой тренер'); END TRY BEGIN CATCH END CATCH; SELECT COUNT(*) AS Cnt FROM Courses;`, msg: 'Название курса не должно повторяться' },
        { sql: `INSERT INTO CourseResults (CourseID, EmployeeID, Score) SELECT CourseID, 5, 50 FROM Courses WHERE CourseName = N'Кассовая дисциплина';`, msg: 'Второй результат того же сотрудника по тому же курсу вставиться не должен' },
        { sql: `INSERT INTO CourseResults (CourseID, EmployeeID, Score) SELECT CourseID, 9, 101 FROM Courses WHERE CourseName = N'Кассовая дисциплина';`, msg: 'Оценка не больше 100' },
        { sql: `INSERT INTO CourseResults (CourseID, EmployeeID, Score) SELECT CourseID, 999, 50 FROM Courses WHERE CourseName = N'Кассовая дисциплина';`, msg: 'Сотрудника 999 нет' },
        { sql: 'INSERT INTO CourseResults (CourseID, EmployeeID, Score) VALUES (99, 9, 50);', msg: 'Курса 99 нет' }
      ],
      wrong: ['CREATE TABLE Courses (CourseID int IDENTITY(1,1) PRIMARY KEY, CourseName nvarchar(100) NOT NULL UNIQUE, Trainer nvarchar(100) NOT NULL); CREATE TABLE CourseResults (CourseID int NOT NULL REFERENCES Courses (CourseID), EmployeeID int NOT NULL REFERENCES Employees (EmployeeID), Score int NULL CHECK (Score BETWEEN 0 AND 100), PRIMARY KEY (CourseID, EmployeeID)); INSERT INTO Courses SELECT DISTINCT CourseName, Trainer FROM TrainingSheet; INSERT INTO CourseResults SELECT c.CourseID, s.EmployeeID, s.Score FROM TrainingSheet s JOIN Courses c ON c.CourseName = s.CourseName WHERE s.Score IS NOT NULL;', 'CREATE TABLE Courses (CourseID int IDENTITY(1,1) PRIMARY KEY, CourseName nvarchar(100) NOT NULL UNIQUE, Trainer nvarchar(100) NOT NULL); CREATE TABLE CourseResults (CourseID int NOT NULL, EmployeeID int NOT NULL, Score int NULL, PRIMARY KEY (CourseID, EmployeeID)); INSERT INTO Courses SELECT DISTINCT CourseName, Trainer FROM TrainingSheet; INSERT INTO CourseResults SELECT c.CourseID, s.EmployeeID, s.Score FROM TrainingSheet s JOIN Courses c ON c.CourseName = s.CourseName;'],
      alsoOk: ['CREATE TABLE Courses (CourseID int IDENTITY(1,1) NOT NULL PRIMARY KEY, CourseName nvarchar(100) NOT NULL, Trainer nvarchar(100) NOT NULL, UNIQUE (CourseName)); INSERT INTO Courses (CourseName, Trainer) SELECT CourseName, MAX(Trainer) FROM TrainingSheet GROUP BY CourseName; CREATE TABLE CourseResults (EmployeeID int NOT NULL REFERENCES Employees, CourseID int NOT NULL REFERENCES Courses, Score int CHECK (Score >= 0 AND Score <= 100), PRIMARY KEY (EmployeeID, CourseID)); INSERT INTO CourseResults (EmployeeID, CourseID, Score) SELECT s.EmployeeID, (SELECT CourseID FROM Courses c WHERE c.CourseName = s.CourseName), s.Score FROM TrainingSheet s;']
    }
  ]
});
})();
