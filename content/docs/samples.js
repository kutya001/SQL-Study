/* Статьи-образцы справочника. Формат описан в _docs.js. Проверка: node tools/validate-docs.js */
DOCS.add([
  {
    id: 'select', cat: 'select', order: 1, title: 'SELECT', aka: ['выбрать', 'запрос', 'прочитать данные', 'вывести столбцы'],
    short: 'Читает данные: какие столбцы, из какой таблицы, какие строки и в каком порядке',
    syntax: "SELECT [DISTINCT] [TOP (n)] столбцы\nFROM таблица\n[WHERE условие на строки]\n[GROUP BY столбцы группы]\n[HAVING условие на группы]\n[ORDER BY столбцы [ASC | DESC]];",
    params: [
      ['DISTINCT', 'убирает полностью одинаковые строки результата'],
      ['TOP (n)', 'оставляет первые n строк. Без ORDER BY это случайные строки'],
      ['*', 'все столбцы таблицы. Удобно, чтобы осмотреться, но в отчётах лучше перечислять столбцы'],
      ['AS имя', 'название столбца в результате (псевдоним)'],
      ['FROM', 'откуда брать строки: таблица, представление, подзапрос или несколько таблиц через JOIN'],
      ['WHERE', 'оставляет строки, для которых условие верно'],
      ['GROUP BY, HAVING', 'складывают строки в группы и отбирают группы'],
      ['ORDER BY', 'порядок строк. Без него порядок не гарантирован']
    ],
    body: '<p>Команда читается сверху вниз, а выполняется в другом порядке: <b>FROM</b> → <b>WHERE</b> → <b>GROUP BY</b> → <b>HAVING</b> → <b>SELECT</b> → <b>ORDER BY</b> → <b>TOP</b>. Поэтому псевдоним из <code>SELECT</code> работает в <code>ORDER BY</code>, но не работает в <code>WHERE</code>: до <code>SELECT</code> очередь ещё не дошла.</p>',
    examples: [
      { h: 'Нужные столбцы и строки', sql: "SELECT LastName, FirstName, City\nFROM Clients\nWHERE City = N'Ош'\nORDER BY LastName;", note: 'Только жители Оша, по алфавиту.' },
      { h: 'Вычисление и своё название столбца', sql: "SELECT TOP (5) FullName, Salary, Salary * 12 AS YearSalary\nFROM Employees\nORDER BY YearSalary DESC;" },
      { h: 'Без таблицы', sql: "SELECT 2 + 2 AS Four, GETDATE() AS RightNow;", note: 'FROM не обязателен: SELECT может просто вычислить выражение.' }
    ],
    tips: ['Русский текст пишите с буквой N: <code>N\'Ош\'</code>. Без неё буквы могут превратиться в вопросительные знаки.', 'Для проверки чужой таблицы начните с <code>SELECT TOP (20) *</code>, а не с полного чтения.'],
    see: ['select-order', 'from', 'where', 'order-by', 'join', 'group-by', 'case'], lesson: 'm01l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/select-transact-sql'
  },
  {
    id: 'case', cat: 'select', title: 'CASE', aka: ['если', 'условие', 'когда тогда', 'IF в запросе', 'разложить по категориям'],
    short: 'Возвращает разное значение в зависимости от условия, как «ЕСЛИ» в Excel',
    syntax: "CASE\n    WHEN условие THEN значение\n    [WHEN условие THEN значение …]\n    [ELSE значение]\nEND\n\n-- короткая запись: сравнение одного выражения\nCASE выражение\n    WHEN значение THEN результат\n    [ELSE результат]\nEND",
    params: [
      ['WHEN … THEN', 'условия проверяются по порядку. Берётся первое верное, остальные не смотрят'],
      ['ELSE', 'что вернуть, если не подошло ни одно условие. Без ELSE получится NULL'],
      ['END', 'обязателен: закрывает CASE']
    ],
    body: '<p><code>CASE</code> — это выражение, а не команда: он возвращает одно значение. Поэтому его можно ставить всюду, где ждут значение: в <code>SELECT</code>, <code>WHERE</code>, <code>ORDER BY</code>, внутри <code>SUM</code>.</p><p>Все ветки должны возвращать совместимые типы. Если в одной число, а в другой текст, сервер попробует превратить текст в число и остановится с ошибкой 245.</p>',
    examples: [
      { h: 'Категории по сумме', sql: "SELECT AccountNumber, Balance,\n    CASE\n        WHEN Balance >= 100000 THEN N'крупный'\n        WHEN Balance > 0 THEN N'обычный'\n        ELSE N'пустой'\n    END AS Size\nFROM Accounts\nORDER BY Balance DESC;" },
      { h: 'Посчитать по условию', sql: "SELECT City,\n    COUNT(*) AS Clients,\n    SUM(CASE WHEN Email IS NULL THEN 1 ELSE 0 END) AS NoEmail\nFROM Clients\nGROUP BY City\nORDER BY NoEmail DESC;", note: 'Приём для отчётов: сумма единиц — это количество строк, где условие верно.' },
      { h: 'Свой порядок сортировки', sql: "SELECT BranchName, City\nFROM Branches\nORDER BY CASE WHEN City = N'Бишкек' THEN 0 ELSE 1 END, City;", note: 'Сначала столица, потом остальные города по алфавиту.' }
    ],
    tips: ['Ставьте более строгое условие первым: <code>&gt;= 100000</code> раньше, чем <code>&gt; 0</code>.', 'Проверка на NULL — только через <code>WHEN x IS NULL</code>. Короткая запись <code>CASE x WHEN NULL</code> никогда не сработает.', 'Если вариантов всего два, короче написать <code>IIF(условие, да, нет)</code>.'],
    see: ['iif', 'choose', 'pivot', 'conversions', 'count'], lesson: 'm07l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/case-transact-sql'
  },
  {
    id: 'count', cat: 'functions', title: 'COUNT', aka: ['посчитать', 'количество строк', 'сколько'],
    short: 'Считает строки или непустые значения',
    syntax: "COUNT(*)\nCOUNT(столбец)\nCOUNT(DISTINCT столбец)",
    params: [
      ['*', 'считает все строки, даже если в них одни NULL'],
      ['столбец', 'считает только строки, где в столбце есть значение: NULL пропускается'],
      ['DISTINCT столбец', 'считает разные значения. NULL не считается']
    ],
    body: '<p>Возвращает целое число типа <code>int</code>. Если строк больше двух миллиардов, берут <code>COUNT_BIG</code>. Вместе с <code>GROUP BY</code> считает отдельно в каждой группе, а с <code>OVER (…)</code> — рядом с каждой строкой, не сворачивая таблицу.</p>',
    examples: [
      { h: 'Три вида счёта рядом', sql: "SELECT COUNT(*) AS AllRows, COUNT(Email) AS WithEmail, COUNT(DISTINCT City) AS Cities\nFROM Clients;" },
      { h: 'По группам', sql: "SELECT Currency, COUNT(*) AS Cnt\nFROM Accounts\nGROUP BY Currency\nORDER BY Cnt DESC;" }
    ],
    tips: ['После <code>LEFT JOIN</code> считайте столбец правой таблицы, а не звёздочку: <code>COUNT(*)</code> посчитает и клиента без счетов как один счёт.', 'На пустой таблице <code>COUNT</code> вернёт 0, а <code>SUM</code> и <code>MAX</code> — NULL.'],
    see: ['sum', 'group-by', 'count-big', 'distinct', 'over', 'case'], lesson: 'm08l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/count-transact-sql'
  },
  {
    id: 'err-547', cat: 'errors', title: 'Ошибка 547', aka: ['конфликт с ограничением', 'FOREIGN KEY', 'внешний ключ', 'CHECK', 'REFERENCE', 'The INSERT statement conflicted with the FOREIGN KEY constraint'],
    short: 'Команда нарушила внешний ключ или проверку CHECK',
    syntax: 'Конфликт инструкции INSERT с ограничением FOREIGN KEY "FK_Sales_Shops".\nКонфликт произошёл в базе данных "Bank", таблица "dbo.Shops", столбец "ShopID".',
    params: [
      ['INSERT, UPDATE + FOREIGN KEY', 'вы ссылаетесь на строку, которой нет: продажа в магазине с номером 99, а магазина 99 не существует'],
      ['DELETE, UPDATE + REFERENCE', 'на строку, которую вы удаляете, ссылаются другие таблицы'],
      ['CHECK', 'значение не проходит проверку, например сумма меньше нуля']
    ],
    body: '<p>База защищает данные от противоречий. Вся команда отменяется целиком: даже если неверна одна строка из тысячи, не добавится ни одной.</p><p>В тексте ошибки уже есть всё нужное: имя ограничения, таблица и столбец. Начните с них.</p>',
    examples: [
      { h: 'Ссылка на строку, которой нет', write: true, expectError: true,
        setup: "CREATE TABLE Shops (ShopID int NOT NULL PRIMARY KEY, Title nvarchar(50) NOT NULL);\nCREATE TABLE Sales (SaleID int NOT NULL PRIMARY KEY, ShopID int NOT NULL CONSTRAINT FK_Sales_Shops REFERENCES Shops (ShopID), Amount decimal(10, 2) NOT NULL);\nINSERT INTO Shops (ShopID, Title) VALUES (1, N'Центральный'), (2, N'У вокзала');",
        sql: "INSERT INTO Sales (SaleID, ShopID, Amount)\nVALUES (1, 99, 250.00);", note: 'Магазинов всего два, номера 99 среди них нет.' },
      { h: 'Найти строки, которым не к чему привязаться', sql: "SELECT a.AccountID, a.ClientID\nFROM Accounts a\nWHERE NOT EXISTS (SELECT 1 FROM Clients c WHERE c.ClientID = a.ClientID);", note: 'Так проверяют данные до загрузки. Пустой результат — всё в порядке.' }
    ],
    tips: ['При загрузке соблюдайте порядок: сначала главные таблицы (магазины), потом те, что на них ссылаются (продажи). При удалении — наоборот.', 'Отключать ограничение ради загрузки — крайняя мера: после неё в базе остаются строки, которым никто не верит.'],
    see: ['err-1767', 'err-1776', 'err-3726', 'err-4712', 'err-2627', 'exists'], lesson: 'm19l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/relational-databases/tables/primary-and-foreign-key-constraints'
  }
]);
