/* Модуль 15. Незнакомая база и сводные таблицы (дополнительный) */
COURSE.addModule({
  id: 'm15', num: 15, extra: true,   // дополнительный: не нужен для достижений «Выпускник», «Половина пути» и «Отличник»
 
  title: 'Незнакомая база и сводные таблицы',
  short: 'Дополнительный модуль: найти нужную таблицу среди сотен, развернуть отчёт через PIVOT, подставить в запрос свой список.',
  goal: '<p>Дополнительный модуль после основного курса. Три умения, которые пригодятся на работе в первую же неделю: <b>разобраться в чужой базе</b>, где сотни таблиц и нет описания, <b>развернуть результат</b> как сводную таблицу Excel и <b>подставить в запрос свой список</b> — без новых таблиц в базе.</p>',
  read: [
    ['Документация Microsoft: список столбцов INFORMATION_SCHEMA.COLUMNS', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/system-information-schema-views/columns-transact-sql'],
    ['Документация Microsoft: операторы PIVOT и UNPIVOT', 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/from-using-pivot-and-unpivot'],
    ['Документация Microsoft: конструктор табличных значений VALUES', 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/table-value-constructor-transact-sql'],
    ['Документация Microsoft: TRANSLATE', 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/translate-transact-sql']
  ],
  lessons: [
    {
      id: 'm15l1', title: 'Как найти нужную таблицу', minutes: 13,
      steps: [
        {
          t: 'text', title: 'Первый день с чужой базой',
          html: '<p>В учебном банке девять таблиц и есть красивая схема. На работе вам дадут доступ к базе, где таблиц триста, а описания нет. Это как получить папку с сотнями файлов Excel и вопросом «где тут кредиты?».</p>' +
            '<p>К счастью, база сама хранит список своих таблиц и столбцов. Он лежит в служебной схеме <code>INFORMATION_SCHEMA</code>, и читают его обычным <code>SELECT</code>:</p>' +
            '<table><tr><th>Список</th><th>Одна строка — это…</th><th>Главные столбцы</th></tr>' +
            '<tr><td><code>INFORMATION_SCHEMA.TABLES</code></td><td>таблица</td><td><code>TABLE_NAME</code>, <code>TABLE_TYPE</code></td></tr>' +
            '<tr><td><code>INFORMATION_SCHEMA.COLUMNS</code></td><td>столбец какой-то таблицы</td><td><code>TABLE_NAME</code>, <code>COLUMN_NAME</code>, <code>DATA_TYPE</code>, <code>IS_NULLABLE</code></td></tr></table>' +
            '<div class="tip"><b>Другая база</b>Список чужой базы на том же сервере — с её именем впереди: <code>Shop.INFORMATION_SCHEMA.TABLES</code>.</div>'
        },
        {
          t: 'example', title: 'Какие таблицы есть в базе',
          sql: 'SELECT TABLE_NAME, TABLE_TYPE\nFROM INFORMATION_SCHEMA.TABLES\nORDER BY TABLE_NAME;',
          after: '<p>Девять строк — девять таблиц. На рабочей базе добавьте условие по имени: <code>WHERE TABLE_NAME LIKE \'%Loan%\'</code>. Учтите, что видны только те таблицы, к которым у вас есть доступ.</p>'
        },
        {
          t: 'example', title: 'Из чего состоит таблица',
          sql: "SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE\nFROM INFORMATION_SCHEMA.COLUMNS\nWHERE TABLE_NAME = 'Loans'\nORDER BY ORDINAL_POSITION;",
          after: '<p><code>ORDINAL_POSITION</code> — номер столбца в таблице. <code>IS_NULLABLE = \'YES\'</code> предупреждает: здесь бывают пустые значения, не забудьте про NULL. Замените <code>Loans</code> на другую таблицу и посмотрите.</p>'
        },
        {
          t: 'example', title: 'Поиск столбца по имени',
          html: '<p>Самый полезный приём. Нужны данные о клиентах — ищем <b>все столбцы</b>, в имени которых есть <code>Client</code>:</p>',
          sql: "SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE\nFROM INFORMATION_SCHEMA.COLUMNS\nWHERE COLUMN_NAME LIKE '%Client%'\nORDER BY TABLE_NAME;",
          after: '<p>За секунду видно, где есть клиенты: в самой таблице <code>Clients</code>, в счетах и в кредитах. Попробуйте <code>\'%Date%\'</code> или <code>\'%Rate%\'</code>.</p>'
        },
        {
          t: 'quiz', id: 'm15l1q1',
          q: '<p>В базе 300 таблиц. Как быстрее всего узнать, в каких из них есть номер телефона?</p>',
          options: ['Открывать таблицы по одной через <code>SELECT TOP (10) *</code>', '<code>SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE COLUMN_NAME LIKE \'%Phone%\'</code>', '<code>SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME LIKE \'%Phone%\'</code>', '<code>SELECT Phone FROM INFORMATION_SCHEMA.COLUMNS</code>'],
          answer: 1,
          explain: 'Телефон — это столбец, поэтому ищем в COLUMNS по COLUMN_NAME. TABLES нашла бы только таблицы, у которых Phone в собственном имени.'
        },
        {
          t: 'text', title: 'По каким столбцам соединять',
          html: '<p>Одинаковое имя в двух таблицах — подсказка, как их соединить: <code>ClientID</code> есть и в <code>Clients</code>, и в <code>Accounts</code>. Обычно это столбец с окончанием <code>ID</code>.</p>' +
            '<div class="warn"><b>Имя — только подсказка</b><ul><li>Совпало, но не связь: <code>Status</code> есть в кредитах и в операциях, <code>CloseDate</code> — в кредитах и в счетах. Соединять по ним бессмысленно.</li>' +
            '<li>Связь есть, а имена разные: <code>Employees.ManagerID</code> ссылается на <code>Employees.EmployeeID</code>.</li></ul></div>' +
            '<p>Проверяйте себя: соедините таблицы и сравните число строк с тем, что было до <code>JOIN</code>.</p>'
        },
        {
          t: 'example', title: 'Общие столбцы всей базы',
          sql: "SELECT COLUMN_NAME, COUNT(*) AS TablesCnt\nFROM INFORMATION_SCHEMA.COLUMNS\nWHERE COLUMN_NAME LIKE '%ID'\nGROUP BY COLUMN_NAME\nHAVING COUNT(*) > 1\nORDER BY TablesCnt DESC, COLUMN_NAME;",
          after: '<p>Получился список связей базы: клиенты и филиалы встречаются в трёх таблицах, счета, сотрудники и продукты — в двух.</p>'
        },
        {
          t: 'example', title: 'Таблица нашлась — знакомимся',
          sql: 'SELECT TOP (5) * FROM Loans;\n\nSELECT COUNT(*) AS Cnt, MIN(IssueDate) AS FirstDate, MAX(IssueDate) AS LastDate\nFROM Loans;',
          after: '<p>Три быстрых вопроса к новой таблице: <b>как выглядят строки</b> (<code>TOP</code>), <b>сколько их</b> (<code>COUNT(*)</code>), <b>за какой период данные</b> (<code>MIN</code> и <code>MAX</code> даты). Последнее часто спасает: таблица с подходящим именем оказывается архивом за позапрошлый год.</p>'
        },
        {
          t: 'order', id: 'm15l1q2',
          q: '<p>Вам нужен отчёт по кредитам из незнакомой базы. Расставьте шаги.</p>',
          items: ['Найти таблицы и столбцы по имени: %Loan%, %Credit%', 'Посмотреть первые строки через TOP', 'Проверить число строк и период данных', 'Понять, по какому столбцу соединить с клиентами', 'Написать запрос отчёта'],
          explain: 'Сначала ищем и проверяем таблицу, потом строим отчёт. Пять минут разведки экономят часы на переделку.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm15l1t1', title: 'Список таблиц',
          text: '<p>Выведите имена всех таблиц базы (один столбец <code>TABLE_NAME</code>) по алфавиту.</p>',
          solution: 'SELECT TABLE_NAME\nFROM INFORMATION_SCHEMA.TABLES\nORDER BY TABLE_NAME;',
          check: { order: [[0, 'asc']] },
          hint: 'Список таблиц — в INFORMATION_SCHEMA.TABLES.',
          wrong: ['SELECT TABLE_NAME FROM INFORMATION_SCHEMA.COLUMNS ORDER BY TABLE_NAME;', 'SELECT * FROM INFORMATION_SCHEMA.TABLES ORDER BY TABLE_NAME;'],
          alsoOk: ['SELECT name FROM sys.tables ORDER BY name;', 'SELECT DISTINCT TABLE_NAME FROM INFORMATION_SCHEMA.COLUMNS ORDER BY TABLE_NAME;']
        },
        {
          t: 'task', id: 'm15l1t2', title: 'Паспорт таблицы',
          text: '<p>Коллега просит описание таблицы <code>Transactions</code>. Выведите <code>COLUMN_NAME</code>, <code>DATA_TYPE</code> и <code>IS_NULLABLE</code> в том порядке, в каком столбцы идут в таблице.</p>',
          solution: "SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE\nFROM INFORMATION_SCHEMA.COLUMNS\nWHERE TABLE_NAME = 'Transactions'\nORDER BY ORDINAL_POSITION;",
          check: { ordered: true },
          hint: 'Порядок столбцов в таблице хранит ORDINAL_POSITION.',
          wrong: ["SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Transactions' ORDER BY COLUMN_NAME;"],
          alsoOk: ["SELECT c.column_name, c.data_type, c.is_nullable FROM information_schema.columns c WHERE c.table_name = N'transactions' ORDER BY c.ordinal_position;"]
        },
        {
          t: 'task', id: 'm15l1t3', title: 'Где лежат суммы',
          text: '<p>Найдите все столбцы базы, в имени которых <b>есть</b> слово <code>Amount</code>. Выведите <code>TABLE_NAME</code> и <code>COLUMN_NAME</code>.</p>',
          solution: "SELECT TABLE_NAME, COLUMN_NAME\nFROM INFORMATION_SCHEMA.COLUMNS\nWHERE COLUMN_NAME LIKE '%Amount%';",
          wrong: ["SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE COLUMN_NAME = 'Amount';", "SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE COLUMN_NAME LIKE 'Amount%';"],
          alsoOk: ["SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE CHARINDEX('Amount', COLUMN_NAME) > 0;"]
        },
        {
          t: 'task', id: 'm15l1t4', title: 'Что общего у счетов и кредитов',
          text: '<p>Выведите имена столбцов (<code>COLUMN_NAME</code>), которые есть <b>и</b> в <code>Accounts</code>, <b>и</b> в <code>Loans</code>. Потом подумайте: какой из них — настоящая связь, а какой просто совпал по имени?</p>',
          solution: "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Accounts'\nINTERSECT\nSELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Loans';",
          hint: 'Два списка и их общая часть — INTERSECT из модуля 11. Можно и через JOIN списка COLUMNS с самим собой.',
          wrong: ["SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME IN ('Accounts', 'Loans');", "SELECT DISTINCT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME IN ('Accounts', 'Loans');"],
          alsoOk: ["SELECT a.COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS a JOIN INFORMATION_SCHEMA.COLUMNS l ON l.COLUMN_NAME = a.COLUMN_NAME WHERE a.TABLE_NAME = 'Accounts' AND l.TABLE_NAME = 'Loans';", "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME IN ('Accounts', 'Loans') GROUP BY COLUMN_NAME HAVING COUNT(*) = 2;"]
        },
        {
          t: 'task', id: 'm15l1t5', title: 'За какой период операции',
          text: '<p>Проверьте таблицу <code>Transactions</code>: выведите одной строкой число строк <code>Cnt</code>, дату первой операции <code>FirstOp</code> и последней <code>LastOp</code>.</p>',
          solution: 'SELECT COUNT(*) AS Cnt, MIN(TransDate) AS FirstOp, MAX(TransDate) AS LastOp\nFROM Transactions;',
          check: { names: true }
        }
      ]
    },
    {
      id: 'm15l2', title: 'Сводная таблица: PIVOT и UNPIVOT', minutes: 15,
      steps: [
        {
          t: 'text', title: 'Из строк — в столбцы',
          html: '<p>В модуле 8 вы разворачивали отчёт через <code>SUM(CASE …)</code>: на каждую валюту — свой столбец. Это работает всегда, но формулу приходится повторять. Для простых случаев есть оператор <code>PIVOT</code>. Он устроен как сводная таблица Excel:</p>' +
            '<table><tr><th>Поле сводной в Excel</th><th>В PIVOT</th></tr>' +
            '<tr><td>Значения</td><td><code>SUM(Balance)</code> — что и как считаем</td></tr>' +
            '<tr><td>Столбцы</td><td><code>FOR Currency IN ([KGS], [USD])</code> — чьи значения станут столбцами</td></tr>' +
            '<tr><td>Строки</td><td>всё остальное, что осталось в источнике</td></tr></table>'
        },
        {
          t: 'example', title: 'Было: SUM(CASE …)',
          sql: "SELECT AccountType,\n       SUM(CASE WHEN Currency = 'KGS' THEN Balance END) AS KGS,\n       SUM(CASE WHEN Currency = 'USD' THEN Balance END) AS USD,\n       SUM(CASE WHEN Currency = 'EUR' THEN Balance END) AS EUR\nFROM Accounts\nGROUP BY AccountType;"
        },
        {
          t: 'example', title: 'Стало: PIVOT',
          sql: 'SELECT AccountType, [KGS], [USD], [EUR]\nFROM (\n    SELECT AccountType, Currency, Balance\n    FROM Accounts\n) AS s\nPIVOT (\n    SUM(Balance) FOR Currency IN ([KGS], [USD], [EUR])\n) AS p;',
          after: '<p>Результат тот же. На что смотреть:</p><ul><li>в <code>IN</code> стоят <b>имена будущих столбцов</b>, поэтому квадратные скобки, а не апострофы;</li><li><code>GROUP BY</code> не нужен: PIVOT группирует сам;</li><li>псевдоним после скобок (<code>AS p</code>) обязателен, а старый псевдоним <code>s</code> снаружи уже не виден.</li></ul>'
        },
        {
          t: 'example', title: 'Ловушка: лишние столбцы',
          html: '<p>PIVOT группирует по <b>всем столбцам источника</b>, кроме двух названных. Уберём подзапрос и возьмём таблицу целиком:</p>',
          sql: 'SELECT AccountType, [KGS], [USD], [EUR]\nFROM Accounts\nPIVOT (SUM(Balance) FOR Currency IN ([KGS], [USD], [EUR])) AS p;',
          after: '<p>Вместо 4 строк — 354, по одной на счёт: в источнике остался номер счёта, а он у каждого свой. Поэтому правило: <b>сначала подзапрос только с нужными столбцами, потом PIVOT</b>.</p>'
        },
        {
          t: 'quiz', id: 'm15l2q1',
          q: '<p>В источнике PIVOT столбцы <code>City</code>, <code>Gender</code>, <code>LastName</code>, <code>ClientID</code>. Пишем <code>COUNT(ClientID) FOR Gender IN ([М], [Ж])</code>. По чему сгруппируются строки?</p>',
          options: ['По городу', 'По городу и фамилии', 'По полу', 'По всем четырём столбцам'],
          answer: 1,
          explain: 'Группировка — по всему, что не названо в PIVOT: City и LastName. Чтобы получить строку на город, уберите LastName из подзапроса.'
        },
        {
          t: 'example', title: 'Пустые ячейки — это NULL',
          sql: 'SELECT ProductName,\n       [Активен], [Просрочен],\n       ISNULL([Просрочен], 0) AS [Просрочен, с нулём]\nFROM (\n    SELECT p.ProductName, l.Status, l.Amount\n    FROM Loans l\n    JOIN LoanProducts p ON p.ProductID = l.ProductID\n) AS s\nPIVOT (SUM(Amount) FOR Status IN ([Активен], [Просрочен])) AS p;',
          after: '<p>Просроченной ипотеки нет — в ячейке <code>NULL</code>. Ноль подставляют в самом верхнем <code>SELECT</code> через <code>ISNULL</code>. Исключение — <code>COUNT</code>: он в пустой ячейке сам вернёт 0.</p>'
        },
        {
          t: 'text', title: 'PIVOT или CASE?',
          html: '<ul><li><b>PIVOT</b> — один показатель и заранее известные столбцы: валюты, кварталы, статусы.</li>' +
            '<li><b>SUM(CASE …)</b> — несколько показателей сразу, итоги, доли и сложные условия.</li></ul>' +
            '<div class="warn"><b>Новые значения сами не появятся</b>Список в <code>IN</code> пишут руками. Откроют счета в юанях — в отчёте их не будет, пока вы не добавите <code>[CNY]</code>. Подзапрос вместо списка поставить нельзя.</div>' +
            '<p>Внутри PIVOT может стоять только имя столбца. Нужен квартал или год — посчитайте его в подзапросе и дайте имя.</p>'
        },
        {
          t: 'example', title: 'Обратно: UNPIVOT',
          html: '<p>Бывает наоборот: из Excel пришла широкая таблица, а для расчётов удобны строки. <code>UNPIVOT</code> складывает столбцы в два: <b>значение</b> и <b>имя бывшего столбца</b>.</p>',
          sql: 'SELECT ProductName, RateKind, Rate\nFROM LoanProducts\nUNPIVOT (Rate FOR RateKind IN (MinRate, MaxRate)) AS u;',
          after: '<p>Было 6 продуктов по две ставки — стало 12 строк. Два правила: пустые значения (<code>NULL</code>) в результат <b>не попадают</b>, а типы складываемых столбцов должны совпадать полностью — иначе приведите их через <code>CAST</code> в подзапросе.</p>'
        },
        {
          t: 'quiz', id: 'm15l2q2',
          q: '<p>В таблице 5 строк и столбцы <code>Q1</code> и <code>Q2</code>. В двух строках <code>Q2</code> пустой. Сколько строк вернёт <code>UNPIVOT (V FOR Q IN (Q1, Q2))</code>?</p>',
          options: ['5', '10', '8', '7'],
          answer: 2,
          explain: '5 строк × 2 столбца = 10 ячеек, минус 2 пустые: UNPIVOT пропускает NULL. Остаётся 8.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm15l2t1', title: 'Мужчины и женщины по городам',
          text: '<p>Сделайте сводную: в строках — <code>City</code>, в столбцах — пол (<code>[М]</code> и <code>[Ж]</code>), в ячейках — число клиентов. Решите через <code>PIVOT</code>.</p>',
          solution: 'SELECT City, [М], [Ж]\nFROM (SELECT City, Gender, ClientID FROM Clients) AS s\nPIVOT (COUNT(ClientID) FOR Gender IN ([М], [Ж])) AS p;',
          check: { require: [['\\bPIVOT\\b', 'Решите задачу через PIVOT.']] },
          hint: 'В подзапросе нужны три столбца: город, пол и то, что считаем.',
          wrong: ['SELECT City, [М], [Ж] FROM Clients PIVOT (COUNT(ClientID) FOR Gender IN ([М], [Ж])) AS p;', 'SELECT City, [Ж], [М] FROM (SELECT City, Gender, ClientID FROM Clients) AS s PIVOT (COUNT(ClientID) FOR Gender IN ([М], [Ж])) AS p;'],
          alsoOk: ['SELECT * FROM (SELECT City, Gender, Gender AS G FROM Clients) AS s PIVOT (COUNT(G) FOR Gender IN ([М], [Ж])) AS p;']
        },
        {
          t: 'task', id: 'm15l2t2', title: 'Почините сводную',
          text: '<p>Нужна одна строка на тип операции: сколько операций проведено и сколько отклонено. Но запрос вернул по несколько строк на каждый тип. Исправьте его.</p>',
          starter: 'SELECT TransType, [Проведена], [Отклонена]\nFROM (\n    SELECT TransType, Channel, Status, TransactionID\n    FROM Transactions\n) AS s\nPIVOT (COUNT(TransactionID) FOR Status IN ([Проведена], [Отклонена])) AS p;',
          solution: 'SELECT TransType, [Проведена], [Отклонена]\nFROM (\n    SELECT TransType, Status, TransactionID\n    FROM Transactions\n) AS s\nPIVOT (COUNT(TransactionID) FOR Status IN ([Проведена], [Отклонена])) AS p;',
          hint: 'Посмотрите, какие столбцы остались в подзапросе: по ним и идёт группировка.',
          wrong: ['SELECT TransType, [Проведена], [Отклонена] FROM (SELECT TransType, Channel, Status, TransactionID FROM Transactions) AS s PIVOT (COUNT(TransactionID) FOR Status IN ([Проведена], [Отклонена])) AS p;'],
          alsoOk: ["SELECT TransType, SUM(CASE WHEN Status = N'Проведена' THEN 1 ELSE 0 END), SUM(CASE WHEN Status = N'Отклонена' THEN 1 ELSE 0 END) FROM Transactions GROUP BY TransType;"]
        },
        {
          t: 'task', id: 'm15l2t3', title: 'Кредиты по годам',
          text: '<p>Для каждого продукта (<code>ProductID</code>) выведите сумму кредитов, выданных в 2024, 2025 и 2026 годах, — три столбца <code>[2024]</code>, <code>[2025]</code>, <code>[2026]</code>. Там, где кредитов не было, должен стоять <b>0</b>. Решите через <code>PIVOT</code>.</p>',
          solution: 'SELECT ProductID,\n       ISNULL([2024], 0) AS [2024],\n       ISNULL([2025], 0) AS [2025],\n       ISNULL([2026], 0) AS [2026]\nFROM (SELECT ProductID, YEAR(IssueDate) AS Y, Amount FROM Loans) AS s\nPIVOT (SUM(Amount) FOR Y IN ([2024], [2025], [2026])) AS p;',
          check: { names: true, require: [['\\bPIVOT\\b', 'Решите задачу через PIVOT.']] },
          hint: 'Год посчитайте в подзапросе: YEAR(IssueDate) AS Y. Ноль подставьте снаружи, в верхнем SELECT.',
          wrong: ['SELECT ProductID, [2024], [2025], [2026] FROM (SELECT ProductID, YEAR(IssueDate) AS Y, Amount FROM Loans) AS s PIVOT (SUM(Amount) FOR Y IN ([2024], [2025], [2026])) AS p;', 'SELECT ProductID, ISNULL([2024], 0) AS [2024], ISNULL([2025], 0) AS [2025], ISNULL([2026], 0) AS [2026] FROM (SELECT ProductID, IssueDate, YEAR(IssueDate) AS Y, Amount FROM Loans) AS s PIVOT (SUM(Amount) FOR Y IN ([2024], [2025], [2026])) AS p;'],
          alsoOk: ["SELECT ProductID, COALESCE([2024], 0) AS [2024], COALESCE([2025], 0) AS [2025], COALESCE([2026], 0) AS [2026] FROM (SELECT ProductID, DATEPART(year, IssueDate) AS Y, Amount FROM Loans WHERE IssueDate >= '20240101' AND IssueDate < '20270101') AS s PIVOT (SUM(Amount) FOR Y IN ([2024], [2025], [2026])) AS p;"]
        },
        {
          t: 'task', id: 'm15l2t4', title: 'Курсы валют в строку',
          text: '<p>Для каждой даты октября 2026 выведите курсы трёх валют рядом: <code>RateDate</code>, <code>[USD]</code>, <code>[EUR]</code>, <code>[RUB]</code>. Сортировка по дате. Решите через <code>PIVOT</code>.</p><p>Курс на дату один, но функция всё равно обязательна. Возьмите <code>MAX</code>: из одного значения она вернёт его же.</p>',
          solution: "SELECT RateDate, [USD], [EUR], [RUB]\nFROM (\n    SELECT RateDate, Currency, Rate\n    FROM CurrencyRates\n    WHERE RateDate >= '20261001' AND RateDate < '20261101'\n) AS s\nPIVOT (MAX(Rate) FOR Currency IN ([USD], [EUR], [RUB])) AS p\nORDER BY RateDate;",
          check: { order: [[0, 'asc']], require: [['\\bPIVOT\\b', 'Решите задачу через PIVOT.']] },
          wrong: ['SELECT RateDate, [USD], [EUR], [RUB] FROM CurrencyRates PIVOT (MAX(Rate) FOR Currency IN ([USD], [EUR], [RUB])) AS p ORDER BY RateDate;'],
          alsoOk: ["SELECT * FROM CurrencyRates PIVOT (MIN(Rate) FOR Currency IN ([USD], [EUR], [RUB])) AS p WHERE RateDate BETWEEN '20261001' AND '20261031' ORDER BY RateDate;"]
        },
        {
          t: 'task', id: 'm15l2t5', title: 'Счета: из столбцов в строки',
          text: '<p>Для каждого счёта клиента № 23 выведите его даты строками: <code>AccountID</code>, <code>EventKind</code> (имя столбца: <code>OpenDate</code> или <code>CloseDate</code>) и <code>EventDate</code>. Счёт ещё открыт — даты закрытия нет, и строки с ней быть не должно. Решите через <code>UNPIVOT</code>.</p>',
          solution: 'SELECT AccountID, EventKind, EventDate\nFROM (SELECT AccountID, OpenDate, CloseDate FROM Accounts WHERE ClientID = 23) AS s\nUNPIVOT (EventDate FOR EventKind IN (OpenDate, CloseDate)) AS u;',
          check: { names: true, require: [['\\bUNPIVOT\\b', 'Решите задачу через UNPIVOT.']] },
          hint: 'Перед FOR — имя нового столбца со значением, после FOR — имя столбца, куда попадут прежние названия.',
          alsoOk: ['SELECT AccountID, EventKind, EventDate FROM Accounts UNPIVOT (EventDate FOR EventKind IN (OpenDate, CloseDate)) AS u WHERE ClientID = 23;']
        }
      ]
    },
    {
      id: 'm15l3', title: 'Свой маленький список: VALUES и TRANSLATE', minutes: 13,
      steps: [
        {
          t: 'text', title: 'Списка в базе нет, а он нужен',
          html: '<p>Руководитель прислал пять номеров клиентов или план по продуктам. В Excel вы вставили бы их на соседний лист и сделали ВПР. В базе создавать таблицы нельзя, но маленькую таблицу можно написать <b>прямо в запросе</b> — через <code>VALUES</code>:</p>' +
            '<pre class="sql">FROM (VALUES (N\'Ош\', N\'Юг\'),\n             (N\'Каракол\', N\'Иссык-Куль\')) AS v(City, Region)</pre>' +
            '<ul><li>каждая строка — в своих скобках, значений везде поровну;</li><li>после псевдонима — имена столбцов: без них сервер не знает, как их называть;</li><li>дальше это обычная таблица: соединяйте, фильтруйте, группируйте.</li></ul>' +
            '<p>Таблица живёт только внутри этого запроса и в базе ничего не меняет.</p>'
        },
        {
          t: 'example', title: 'Свой справочник для JOIN',
          sql: "SELECT ISNULL(v.Region, N'Остальные') AS Region, COUNT(*) AS Cnt\nFROM Clients c\nLEFT JOIN (VALUES (N'Ош', N'Юг'),\n                  (N'Джалал-Абад', N'Юг'),\n                  (N'Каракол', N'Иссык-Куль')) AS v(City, Region)\n       ON v.City = c.City\nGROUP BY v.Region;",
          after: '<p>Регионов в базе нет — мы принесли их с собой. <code>LEFT JOIN</code> сохранил клиентов из городов, которых нет в списке. Допишите в список строку <code>(N\'Узген\', N\'Юг\')</code> и выполните снова.</p>'
        },
        {
          t: 'example', title: 'Кого из списка нет в базе',
          html: '<p>Вопрос «каких валют из списка у нас нет?» через <code>WHERE Currency IN (…)</code> не решить: <code>IN</code> покажет только то, что нашлось. Нужен список <b>слева</b> и <code>LEFT JOIN</code>:</p>',
          sql: "SELECT v.Currency, COUNT(a.AccountID) AS Cnt\nFROM (VALUES ('KGS'), ('USD'), ('EUR'), ('CNY'), ('KZT')) AS v(Currency)\nLEFT JOIN Accounts a ON a.Currency = v.Currency\nGROUP BY v.Currency\nORDER BY Cnt;",
          after: '<p>Юаней и тенге нет: 0 счетов. Чтобы вывести <b>только отсутствующие</b>, уберите группировку и добавьте <code>WHERE a.AccountID IS NULL</code> — анти-соединение из модуля 9.</p>'
        },
        {
          t: 'quiz', id: 'm15l3q1',
          q: '<p>Что не так с запросом <code>SELECT * FROM (VALUES (1, N\'а\'), (2, N\'б\')) AS v</code>?</p>',
          options: ['Нельзя использовать <code>*</code>', 'Не заданы имена столбцов: нужно <code>AS v(id, name)</code>', 'Не хватает слова SELECT перед VALUES', 'Всё верно'],
          answer: 1,
          explain: 'У значений в VALUES нет собственных имён, поэтому их перечисляют в скобках после псевдонима.'
        },
        {
          t: 'text', title: 'TRANSLATE: замена по символам',
          html: '<p>Телефон записан как <code>+996 (770) 33-44-55</code>, а нужны только цифры. Через <code>REPLACE</code> пришлось бы вложить пять функций друг в друга. <code>TRANSLATE</code> меняет много символов за один раз — первый на первый, второй на второй:</p>' +
            '<pre class="sql">TRANSLATE(строка, \'откуда\', \'куда\')\nTRANSLATE(\'2*[3+4]\', \'[]\', \'()\')   -- 2*(3+4)</pre>' +
            '<div class="warn"><b>Символов должно быть поровну</b>Во втором и третьем аргументах — одинаковое число символов, пробел тоже символ. Иначе ошибка. Удалить символ TRANSLATE не умеет, только заменить.</div>' +
            '<p>Функция есть в SQL Server 2017 и новее.</p>'
        },
        {
          t: 'example', title: 'Чистим телефоны в два шага',
          sql: "SELECT RawPhone,\n       TRANSLATE(RawPhone, '+()- ', '#####') AS Step1,\n       REPLACE(TRANSLATE(RawPhone, '+()- ', '#####'), '#', '') AS Digits\nFROM ImportRaw;",
          after: '<p>Сначала весь «мусор» превращаем в один знак <code>#</code>, потом один <code>REPLACE</code> убирает этот знак. Пять символов слева — пять решёток справа.</p>'
        },
        {
          t: 'quiz', id: 'm15l3q2',
          q: '<p>В выгрузке сумма записана как <code>1.250,75</code>. Что вернёт <code>TRANSLATE(\'1.250,75\', \'.,\', \',.\')</code>?</p>',
          options: ['1.250.75', '1,250.75', '1,250,75', '1250.75'],
          answer: 1,
          explain: 'Точка стала запятой, а запятая — точкой, причём за один проход. Два REPLACE подряд так не смогут: второй испортит работу первого.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm15l3t1', title: 'Клиенты по регионам',
          text: '<p>Посчитайте клиентов в двух регионах. <b>Юг</b>: Ош, Джалал-Абад, Узген. <b>Иссык-Куль</b>: Каракол, Балыкчы. Остальные города не нужны. Столбцы: <code>Region</code>, <code>Cnt</code>. Справочник городов напишите через <code>VALUES</code>.</p>',
          solution: "SELECT v.Region, COUNT(*) AS Cnt\nFROM Clients c\nJOIN (VALUES (N'Ош', N'Юг'), (N'Джалал-Абад', N'Юг'), (N'Узген', N'Юг'),\n             (N'Каракол', N'Иссык-Куль'), (N'Балыкчы', N'Иссык-Куль')) AS v(City, Region)\n  ON v.City = c.City\nGROUP BY v.Region;",
          check: { names: true, require: [['\\bVALUES\\b', 'Справочник городов напишите через VALUES.']] },
          hint: 'Две колонки в списке: город и регион. Соединяйте по городу, группируйте по региону.',
          wrong: ["SELECT v.Region, COUNT(*) AS Cnt FROM Clients c LEFT JOIN (VALUES (N'Ош', N'Юг'), (N'Джалал-Абад', N'Юг'), (N'Узген', N'Юг'), (N'Каракол', N'Иссык-Куль'), (N'Балыкчы', N'Иссык-Куль')) AS v(City, Region) ON v.City = c.City GROUP BY v.Region;"],
          alsoOk: ["WITH v AS (SELECT * FROM (VALUES (N'Юг', N'Ош'), (N'Юг', N'Джалал-Абад'), (N'Юг', N'Узген'), (N'Иссык-Куль', N'Каракол'), (N'Иссык-Куль', N'Балыкчы')) AS t(Region, City)) SELECT v.Region, COUNT(c.ClientID) AS Cnt FROM v LEFT JOIN Clients c ON c.City = v.City GROUP BY v.Region;"]
        },
        {
          t: 'task', id: 'm15l3t2', title: 'Каких клиентов нет',
          text: '<p>Из другого отдела прислали номера клиентов: 15, 87, 199, 240, 305. Каких из них <b>нет</b> в таблице <code>Clients</code>? Выведите <code>ClientID</code>. Список напишите через <code>VALUES</code>.</p>',
          solution: 'SELECT v.ClientID\nFROM (VALUES (15), (87), (199), (240), (305)) AS v(ClientID)\nLEFT JOIN Clients c ON c.ClientID = v.ClientID\nWHERE c.ClientID IS NULL;',
          check: { require: [['\\bVALUES\\b', 'Список номеров напишите через VALUES.']] },
          hint: 'Список — слева, таблица Clients — справа. Оставьте строки, где пары не нашлось.',
          wrong: ['SELECT v.ClientID FROM (VALUES (15), (87), (199), (240), (305)) AS v(ClientID) JOIN Clients c ON c.ClientID = v.ClientID;'],
          alsoOk: ['SELECT v.ClientID FROM (VALUES (15), (87), (199), (240), (305)) AS v(ClientID) WHERE NOT EXISTS (SELECT 1 FROM Clients c WHERE c.ClientID = v.ClientID);', 'SELECT n FROM (VALUES (15), (87), (199), (240), (305)) AS v(n) EXCEPT SELECT ClientID FROM Clients;']
        },
        {
          t: 'task', id: 'm15l3t3', title: 'Только цифры',
          text: '<p>Из таблицы <code>ImportRaw</code> выведите <code>RowID</code> и телефон <code>Phone</code>, в котором остались <b>только цифры</b>: уберите плюс, скобки, дефисы и пробелы. Пустые телефоны не трогайте.</p>',
          solution: "SELECT RowID,\n       REPLACE(TRANSLATE(RawPhone, '+()- ', '#####'), '#', '') AS Phone\nFROM ImportRaw;",
          check: { names: true },
          hint: 'Сначала TRANSLATE превращает пять лишних символов в один знак, потом REPLACE его убирает.',
          wrong: ["SELECT RowID, TRANSLATE(RawPhone, '+()- ', '#####') AS Phone FROM ImportRaw;", "SELECT RowID, REPLACE(REPLACE(RawPhone, ' ', ''), '-', '') AS Phone FROM ImportRaw;"],
          alsoOk: ["SELECT RowID, REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(RawPhone, '+', ''), '(', ''), ')', ''), '-', ''), ' ', '') AS Phone FROM ImportRaw;", "SELECT RowID, REPLACE(TRANSLATE(RawPhone, '+()-', '    '), ' ', '') AS Phone FROM ImportRaw;"]
        },
        {
          t: 'quiz', id: 'm15l3t4',
          q: '<p>Запрос с <code>TRANSLATE(Phone, \'+-() \', \'\')</code> завершился ошибкой. Почему?</p>',
          options: ['TRANSLATE не работает с телефонами', 'Слева пять символов, справа ни одного: их должно быть поровну', 'Пробел нельзя заменять', 'Нужно писать REPLACE вместо TRANSLATE в любом случае'],
          answer: 1,
          explain: 'TRANSLATE только заменяет, символ на символ. Чтобы удалить лишнее, замените всё на один знак и уберите его через REPLACE.'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm15hw1', title: 'Паспорт базы',
      text: '<p>Новому аналитику нужна справка по базе. Для каждой таблицы выведите <code>TABLE_NAME</code>, число столбцов <code>Cols</code> и сколько из них могут быть пустыми — <code>NullableCols</code> (<code>IS_NULLABLE = \'YES\'</code>; если таких нет — 0). Сортировка: сначала таблицы с большим числом столбцов, при равенстве — по имени.</p>',
      solution: "SELECT TABLE_NAME,\n       COUNT(*) AS Cols,\n       SUM(CASE WHEN IS_NULLABLE = 'YES' THEN 1 ELSE 0 END) AS NullableCols\nFROM INFORMATION_SCHEMA.COLUMNS\nGROUP BY TABLE_NAME\nORDER BY Cols DESC, TABLE_NAME;",
      check: { names: true, ordered: true },
      wrong: ["SELECT TABLE_NAME, COUNT(*) AS Cols, COUNT(IS_NULLABLE) AS NullableCols FROM INFORMATION_SCHEMA.COLUMNS GROUP BY TABLE_NAME ORDER BY Cols DESC, TABLE_NAME;", "SELECT TABLE_NAME, COUNT(*) AS Cols, SUM(CASE WHEN IS_NULLABLE = 'YES' THEN 1 END) AS NullableCols FROM INFORMATION_SCHEMA.COLUMNS GROUP BY TABLE_NAME ORDER BY Cols DESC, TABLE_NAME;"],
      alsoOk: ["SELECT TABLE_NAME, COUNT(*) AS Cols, COUNT(NULLIF(IS_NULLABLE, 'NO')) AS NullableCols FROM INFORMATION_SCHEMA.COLUMNS GROUP BY TABLE_NAME ORDER BY 2 DESC, 1;"]
    },
    {
      id: 'm15hw2', title: 'Где в базе даты',
      text: '<p>Аудит просит список всех столбцов, где хранятся <b>настоящие даты</b>: тип <code>date</code> или <code>datetime</code>. Выведите <code>TABLE_NAME</code>, <code>COLUMN_NAME</code>, <code>DATA_TYPE</code>, сортировка по таблице, затем по столбцу. Поиск по имени здесь подведёт: проверьте, почему.</p>',
      solution: "SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE\nFROM INFORMATION_SCHEMA.COLUMNS\nWHERE DATA_TYPE IN ('date', 'datetime')\nORDER BY TABLE_NAME, COLUMN_NAME;",
      check: { order: [[0, 'asc'], [1, 'asc']] },
      hint: 'Фильтруйте по DATA_TYPE. В «грязной» выгрузке ImportRaw дата лежит текстом.',
      wrong: ["SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE COLUMN_NAME LIKE '%Date%' ORDER BY TABLE_NAME, COLUMN_NAME;", "SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE DATA_TYPE = 'date' ORDER BY TABLE_NAME, COLUMN_NAME;"],
      alsoOk: ["SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE DATA_TYPE LIKE 'date%' ORDER BY TABLE_NAME, COLUMN_NAME;"]
    },
    {
      id: 'm15hw3', title: 'Каналы по кварталам',
      text: '<p>Руководству нужна сводная за 2026 год: в строках — канал (<code>Channel</code>), в столбцах — кварталы <code>Q1</code>, <code>Q2</code>, <code>Q3</code>, <code>Q4</code>, в ячейках — сумма операций. Берите только операции со статусом «Проведена». Решите через <code>PIVOT</code>.</p>',
      solution: "SELECT Channel, [1] AS Q1, [2] AS Q2, [3] AS Q3, [4] AS Q4\nFROM (\n    SELECT Channel, DATEPART(quarter, TransDate) AS Q, Amount\n    FROM Transactions\n    WHERE Status = N'Проведена'\n      AND TransDate >= '20260101' AND TransDate < '20270101'\n) AS s\nPIVOT (SUM(Amount) FOR Q IN ([1], [2], [3], [4])) AS p;",
      check: { names: true, require: [['\\bPIVOT\\b', 'Решите задачу через PIVOT.']] },
      hint: 'Номер квартала — DATEPART(quarter, TransDate) в подзапросе. Столбцы [1]…[4] переименуйте в верхнем SELECT.',
      wrong: ["SELECT Channel, [1] AS Q1, [2] AS Q2, [3] AS Q3, [4] AS Q4 FROM (SELECT Channel, DATEPART(quarter, TransDate) AS Q, Amount FROM Transactions WHERE TransDate >= '20260101' AND TransDate < '20270101') AS s PIVOT (SUM(Amount) FOR Q IN ([1], [2], [3], [4])) AS p;", "SELECT Channel, [1] AS Q1, [2] AS Q2, [3] AS Q3, [4] AS Q4 FROM (SELECT Channel, DATEPART(quarter, TransDate) AS Q, Amount FROM Transactions WHERE Status = N'Проведена') AS s PIVOT (SUM(Amount) FOR Q IN ([1], [2], [3], [4])) AS p;"],
      alsoOk: ["SELECT Channel, Q1, Q2, Q3, Q4 FROM (SELECT Channel, CONCAT('Q', DATEPART(quarter, TransDate)) AS Q, Amount FROM Transactions WHERE Status = N'Проведена' AND YEAR(TransDate) = 2026) AS s PIVOT (SUM(Amount) FOR Q IN (Q1, Q2, Q3, Q4)) AS p;"]
    },
    {
      id: 'm15hw4', title: 'Какие контакты заполнены',
      text: '<p>Отдел рассылок спрашивает, сколько клиентов указали телефон и сколько — почту. Сделайте отчёт из двух строк: <code>Kind</code> (<code>Phone</code> или <code>Email</code>) и <code>Cnt</code>. Решите через <code>UNPIVOT</code> — он сам пропустит пустые значения. Осторожно: у столбцов разная длина.</p>',
      solution: 'SELECT Kind, COUNT(*) AS Cnt\nFROM (SELECT CAST(Phone AS VARCHAR(100)) AS Phone, Email FROM Clients) AS s\nUNPIVOT (Contact FOR Kind IN (Phone, Email)) AS u\nGROUP BY Kind;',
      check: { names: true, require: [['\\bUNPIVOT\\b', 'Решите задачу через UNPIVOT.']] },
      hint: 'Phone — varchar(20), Email — varchar(100). Приведите телефон к varchar(100) в подзапросе.',
      wrong: ['SELECT Kind, COUNT(*) AS Cnt FROM (SELECT ISNULL(CAST(Phone AS VARCHAR(100)), \'\') AS Phone, Email FROM Clients) AS s UNPIVOT (Contact FOR Kind IN (Phone, Email)) AS u GROUP BY Kind;'],
      alsoOk: ['SELECT Kind, COUNT(Contact) AS Cnt FROM (SELECT CAST(Phone AS NVARCHAR(200)) AS Phone, CAST(Email AS NVARCHAR(200)) AS Email FROM Clients) AS s UNPIVOT (Contact FOR Kind IN (Email, Phone)) AS u GROUP BY Kind;']
    },
    {
      id: 'm15hw5', title: 'План и факт',
      text: '<p>Плана по кредитам в базе нет, его прислали письмом: Ипотека — 30 000 000, Автокредит — 5 000 000, Микрокредит — 1 000 000, Рассрочка — 500 000. Напишите план через <code>VALUES</code> и сравните с суммой кредитов, выданных в 2026 году. Столбцы: <code>Product</code>, <code>PlanAmount</code>, <code>FactAmount</code> (0, если кредитов не было). В отчёте должны остаться <b>все четыре</b> строки плана.</p>',
      solution: "SELECT v.Product, v.PlanAmount, ISNULL(SUM(l.Amount), 0) AS FactAmount\nFROM (VALUES (N'Ипотека', 30000000), (N'Автокредит', 5000000),\n             (N'Микрокредит', 1000000), (N'Рассрочка', 500000)) AS v(Product, PlanAmount)\nLEFT JOIN LoanProducts p ON p.ProductName = v.Product\nLEFT JOIN Loans l ON l.ProductID = p.ProductID\n                 AND l.IssueDate >= '20260101' AND l.IssueDate < '20270101'\nGROUP BY v.Product, v.PlanAmount;",
      check: { names: true, require: [['\\bVALUES\\b', 'План напишите через VALUES.']] },
      hint: 'План — слева, оба соединения — LEFT JOIN. Условие на год держите в ON, иначе строка «Рассрочка» пропадёт.',
      wrong: ["SELECT v.Product, v.PlanAmount, SUM(l.Amount) AS FactAmount FROM (VALUES (N'Ипотека', 30000000), (N'Автокредит', 5000000), (N'Микрокредит', 1000000), (N'Рассрочка', 500000)) AS v(Product, PlanAmount) JOIN LoanProducts p ON p.ProductName = v.Product JOIN Loans l ON l.ProductID = p.ProductID AND l.IssueDate >= '20260101' AND l.IssueDate < '20270101' GROUP BY v.Product, v.PlanAmount;", "SELECT v.Product, v.PlanAmount, ISNULL(SUM(l.Amount), 0) AS FactAmount FROM (VALUES (N'Ипотека', 30000000), (N'Автокредит', 5000000), (N'Микрокредит', 1000000), (N'Рассрочка', 500000)) AS v(Product, PlanAmount) LEFT JOIN LoanProducts p ON p.ProductName = v.Product LEFT JOIN Loans l ON l.ProductID = p.ProductID GROUP BY v.Product, v.PlanAmount;"],
      alsoOk: ["WITH F AS (SELECT p.ProductName, SUM(l.Amount) AS S FROM Loans l JOIN LoanProducts p ON p.ProductID = l.ProductID WHERE YEAR(l.IssueDate) = 2026 GROUP BY p.ProductName) SELECT v.Product, v.PlanAmount, ISNULL(F.S, 0) AS FactAmount FROM (VALUES (N'Ипотека', 30000000.0), (N'Автокредит', 5000000.0), (N'Микрокредит', 1000000.0), (N'Рассрочка', 500000.0)) AS v(Product, PlanAmount) LEFT JOIN F ON F.ProductName = v.Product;"]
    }
  ]
});
