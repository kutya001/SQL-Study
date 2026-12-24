/* Справочник, раздел «Типы данных».
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js types */
DOCS.add([
  {
    id: 'type-choice', cat: 'types', order: 1, title: 'Какой тип выбрать', aka: ['типы данных', 'как хранить деньги', 'как хранить телефон', 'синонимы типов', 'sysname', 'numeric или decimal'],
    short: 'Короткая таблица: что вы храните — какой тип взять',
    body: `<table><tr><th>Что храним</th><th>Тип</th><th>Почему</th></tr>
<tr><td>Номер строки, количество</td><td><code>int</code></td><td>до 2,1 миллиарда. Больше — <code>bigint</code></td></tr>
<tr><td>Деньги, ставка, курс</td><td><code>decimal(18, 2)</code>, <code>decimal(9, 4)</code></td><td>точный. <code>float</code> теряет тыйыны</td></tr>
<tr><td>Да или нет</td><td><code>bit</code></td><td>0, 1 или <code>NULL</code></td></tr>
<tr><td>Имя, город, адрес</td><td><code>nvarchar(n)</code></td><td>кыргызские буквы Ө, Ү, Ң не пропадут</td></tr>
<tr><td>Код валюты, статус латиницей</td><td><code>char(3)</code>, <code>varchar(n)</code></td><td>один байт на символ</td></tr>
<tr><td>Телефон, ИНН, номер счёта</td><td><code>varchar(20)</code></td><td>это текст: ведущие нули, плюс, складывать их никто не будет</td></tr>
<tr><td>Дата рождения, дата договора</td><td><code>date</code></td><td>3 байта, нет лишнего времени</td></tr>
<tr><td>Момент операции</td><td><code>datetime2(0)</code> или <code>(3)</code></td><td>точнее и короче старого <code>datetime</code></td></tr>
<tr><td>Момент для разных стран</td><td><code>datetimeoffset</code></td><td>хранит сдвиг часового пояса</td></tr>
<tr><td>Длинный текст</td><td><code>nvarchar(max)</code></td><td>до 2 ГБ, но индекс по нему не построить</td></tr>
<tr><td>Ключ, который создают на разных серверах</td><td><code>uniqueidentifier</code></td><td>не повторится</td></tr></table>
<p>Синонимы, которые встречаются в чужих сценариях: <code>numeric</code> = <code>decimal</code>, <code>integer</code> = <code>int</code>, <code>dec</code> = <code>decimal</code>, <code>double precision</code> = <code>float(53)</code>, <code>timestamp</code> = <code>rowversion</code>, <code>sysname</code> = <code>nvarchar(128) NOT NULL</code> (имена объектов).</p>`,
    examples: [
      { h: 'Какие типы в учебной базе', sql: `SELECT DATA_TYPE, COUNT(*) AS Cols
FROM INFORMATION_SCHEMA.COLUMNS
GROUP BY DATA_TYPE
ORDER BY Cols DESC, DATA_TYPE;` }
    ],
    tips: ['Берите самый узкий тип, в который данные точно поместятся через десять лет. Узкие строки — меньше чтения с диска.', 'Один и тот же смысл — один и тот же тип во всех таблицах. Иначе соединение будет преобразовывать каждую строку.'],
    see: ['int', 'decimal', 'nvarchar', 'date', 'datetime2', 'conversions'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/data-types-transact-sql'
  },
  {
    id: 'int', cat: 'types', title: 'int, bigint, smallint, tinyint', aka: ['целое число', 'integer', 'номер', 'максимальное число'],
    short: 'Целые числа разного размера',
    syntax: 'столбец int',
    params: [
      ['tinyint', '1 байт: от 0 до 255. Отрицательных нет'],
      ['smallint', '2 байта: от −32 768 до 32 767'],
      ['int', '4 байта: от −2 147 483 648 до 2 147 483 647'],
      ['bigint', '8 байт: примерно ±9,2 × 10¹⁸']
    ],
    body: '<p><code>int</code> — выбор по умолчанию. <code>bigint</code> берут для журналов и операций, где строк больше двух миллиардов, <code>tinyint</code> — для маленьких справочников.</p>',
    examples: [
      { h: 'Не поместилось', expectError: true, sql: `SELECT 2147483647 + 1 AS X;`, note: 'Оба числа — int, и результат тоже int. Помогает CAST(2147483647 AS bigint) + 1.' },
      { h: 'Деление целых', sql: `SELECT 5 / 2 AS IntDiv, 5 / 2.0 AS DecDiv, 5 % 2 AS Remainder;` }
    ],
    tips: ['Номер телефона, счёта, ИНН — не число, даже если там одни цифры. Берите <code>varchar</code>.', 'Число больше двух миллиардов, написанное в запросе, получает тип <code>decimal</code>, а не <code>bigint</code>.'],
    see: ['decimal', 'operators', 'count-big', 'err-8115', 'err-220'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/int-bigint-smallint-and-tinyint-transact-sql'
  },
  {
    id: 'decimal', cat: 'types', title: 'decimal (numeric)', aka: ['деньги', 'точное число', 'число с копейками', 'numeric', 'масштаб', 'точность'],
    short: 'Точное дробное число: сколько всего цифр и сколько после запятой',
    syntax: 'decimal(всего_цифр, после_запятой)\nnumeric(…)    -- то же самое',
    params: [
      ['всего цифр', 'от 1 до 38, по умолчанию 18'],
      ['после запятой', 'от 0 до «всего цифр», по умолчанию 0: просто <code>decimal</code> хранит целые'],
      ['размер', '1–9 цифр — 5 байт, 10–19 — 9, 20–28 — 13, 29–38 — 17']
    ],
    body: '<p><code>decimal(10, 2)</code> — восемь цифр до запятой и две после: до 99 999 999,99. Лишние знаки округляются, лишние цифры слева — ошибка 8115.</p><p>При умножении и делении сервер сам подбирает точность результата. Если в сумме набирается больше 38 цифр, он урезает дробную часть.</p>',
    examples: [
      { h: 'Округление и точность деления', sql: `SELECT CAST(12.345 AS decimal(5, 2)) AS Rounded, 1.10 * 1.10 AS Mult, 10 / 3.0 AS Div,
    CAST(10 AS decimal(19, 4)) / 3 AS Div2;` },
      { h: 'Цифр слева больше, чем можно', expectError: true, sql: `SELECT CAST(1234567 AS decimal(5, 2)) AS X;` }
    ],
    tips: ['Для сумм — <code>decimal(18, 2)</code> или <code>decimal(19, 4)</code>, для ставок и курсов — не меньше четырёх знаков.', 'Округляйте один раз, в самом конце расчёта.'],
    see: ['money', 'float', 'round', 'err-8115'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/decimal-and-numeric-transact-sql'
  },
  {
    id: 'money', cat: 'types', title: 'money, smallmoney', aka: ['денежный тип', 'валюта'],
    short: 'Денежный тип с четырьмя знаками после запятой',
    syntax: 'столбец money',
    params: [
      ['money', '8 байт: примерно ±922 триллиона'],
      ['smallmoney', '4 байта: от −214 748,3648 до 214 748,3647'],
      ['валюта', 'не хранится: это просто число. Код валюты держите в соседнем столбце']
    ],
    body: '<p>Складывать и вычитать безопасно. При делении и умножении каждый промежуточный результат обрезается до четырёх знаков, и проценты расходятся. Поэтому в новых таблицах берут <code>decimal</code>.</p>',
    examples: [
      { h: 'Куда делся тыйын', sql: `SELECT CAST(100 AS money) / 3 * 3 AS WithMoney, CAST(100 AS decimal(19, 4)) / 3 * 3 AS WithDecimal;` },
      { h: 'Доля в процентах', sql: `DECLARE @part money = 1000, @total money = 300000;
SELECT @part / @total * 100 AS Bad, CAST(@part AS decimal(19, 4)) / @total * 100 AS Good;` }
    ],
    see: ['decimal', 'float', 'convert'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/money-and-smallmoney-transact-sql'
  },
  {
    id: 'float', cat: 'types', title: 'float, real', aka: ['приблизительное число', 'число с плавающей точкой', 'double', 'научная запись', '1e5'],
    short: 'Приблизительное дробное число — для измерений, но не для денег',
    syntax: 'столбец float [(n)]\nстолбец real        -- то же, что float(24)',
    params: [
      ['float', '8 байт, около 15 значащих цифр. По умолчанию <code>float(53)</code>'],
      ['real', '4 байта, около 7 цифр'],
      ['диапазон float', 'до 1,79 × 10³⁰⁸']
    ],
    body: '<p>Число хранится в двоичном виде, и простое 0,1 туда точно не помещается. Поэтому <code>0.1 + 0.2</code> не равно <code>0.3</code>. Подходит для координат, веса, температуры, статистики.</p>',
    examples: [
      { h: 'Почему не для денег', sql: `SELECT
    IIF(CAST(0.1 AS float) + CAST(0.2 AS float) = CAST(0.3 AS float), N'равно', N'не равно') AS WithFloat,
    IIF(0.1 + 0.2 = 0.3, N'равно', N'не равно') AS WithDecimal;` },
      { h: 'Сравнивать с допуском', sql: `DECLARE @a float = 0.1 + CAST(0.2 AS float), @b float = 0.3;
SELECT IIF(ABS(@a - @b) < 0.000001, N'почти равны', N'разные') AS Result;` }
    ],
    tips: ['Не ставьте на <code>float</code> условие <code>=</code> и не делайте его ключом.', 'Для вывода приводите к <code>decimal</code>: <code>CAST(x AS decimal(18, 4))</code>.'],
    see: ['decimal', 'money', 'round'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/float-and-real-transact-sql'
  },
  {
    id: 'bit', cat: 'types', title: 'bit', aka: ['да нет', 'логический тип', 'boolean', 'true false', 'флаг'],
    short: '1, 0 или NULL — вместо логического типа',
    syntax: 'IsActive bit NOT NULL DEFAULT 1',
    params: [
      ['размер', 'до восьми столбцов <code>bit</code> занимают вместе один байт'],
      ["'true', 'false'", 'строки превращаются в 1 и 0'],
      ['любое число, кроме 0', 'станет 1']
    ],
    body: '<p>Отдельного типа <code>boolean</code> в SQL Server нет. Поэтому условие пишется полностью: <code>WHERE IsActive = 1</code>, а не <code>WHERE IsActive</code>.</p>',
    examples: [
      { h: 'Что во что превращается', sql: `SELECT CAST(5 AS bit) AS FromFive, CAST('true' AS bit) AS FromTrue, CAST(0 AS bit) AS FromZero,
    CAST(NULL AS bit) AS FromNull;` },
      { h: 'Посчитать единицы', write: true, sql: `CREATE TABLE Tasks (TaskID int PRIMARY KEY, IsDone bit NOT NULL DEFAULT 0);
INSERT INTO Tasks (TaskID, IsDone) VALUES (1, 1), (2, 0), (3, 1);
SELECT COUNT(*) AS Total, SUM(CAST(IsDone AS int)) AS Done FROM Tasks;` }
    ],
    tips: ['<code>SUM</code>, <code>MIN</code>, <code>MAX</code> тип <code>bit</code> не принимают: сначала <code>CAST(… AS int)</code>.', 'Объявляйте <code>NOT NULL</code>, если третьего ответа «неизвестно» быть не может.'],
    see: ['int', 'bitwise', 'null-type', 'err-4145'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/bit-transact-sql'
  },
  {
    id: 'varchar', cat: 'types', title: 'varchar, char', aka: ['строка', 'текст', 'ansi', 'фиксированная длина', 'короткий текст'],
    short: 'Текст, один байт на символ: переменной и постоянной длины',
    syntax: 'varchar(n)    -- n от 1 до 8000\nchar(n)       -- n от 1 до 8000, короткое дополняется пробелами\nvarchar(max)  -- до 2 ГБ',
    params: [
      ['varchar(n)', 'занимает столько байт, сколько символов, плюс 2'],
      ['char(n)', 'всегда ровно n байт. Для кодов одной длины: <code>KGS</code>, <code>USD</code>'],
      ['n', 'это байты, а не символы. Разница заметна в базах с кодировкой UTF-8'],
      ['без n', 'в <code>DECLARE</code> и <code>CREATE TABLE</code> — 1 символ, в <code>CAST</code> — 30']
    ],
    body: '<div class="warn"><b>Кыргызские буквы</b>Однобайтовая кодировка русской базы знает русский и английский, но не знает Ө, Ү и Ң. Сервер молча заменит их на знак вопроса. Для имён и адресов берите <code>nvarchar</code>.</div><p>В базах с сортировкой <code>…_UTF8</code> (с SQL Server 2019) <code>varchar</code> хранит любые символы, но русская буква занимает 2 байта.</p>',
    examples: [
      { h: 'char дополняется пробелами', sql: `SELECT DATALENGTH(CAST('KG' AS char(10))) AS CharBytes,
    DATALENGTH(CAST('KG' AS varchar(10))) AS VarcharBytes;` },
      { h: 'Забыли длину', sql: `DECLARE @s varchar = 'Bishkek';
SELECT @s AS OneLetter;`, note: 'varchar без длины в DECLARE — это varchar(1). Ошибки нет, данные потеряны.' }
    ],
    tips: ['Длинная строка не помещается в столбец — ошибка 2628 (в старых версиях 8152).', 'Не пишите <code>varchar(8000)</code> «с запасом»: сервер выделяет память под запрос по объявленной длине.'],
    see: ['nvarchar', 'varchar-max', 'datalength', 'collation', 'err-2628'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/char-and-varchar-transact-sql'
  },
  {
    id: 'nvarchar', cat: 'types', title: 'nvarchar, nchar', aka: ['юникод', 'unicode', 'русский текст', 'кыргызские буквы', 'буква N перед кавычкой'],
    short: 'Текст на любом языке, два байта на символ',
    syntax: "nvarchar(n)     -- n от 1 до 4000\nnchar(n)        -- постоянная длина, от 1 до 4000\nnvarchar(max)   -- до 2 ГБ\n\nN'текст'        -- константа в Юникоде",
    params: [
      ['размер', '2 байта на символ плюс 2. Редкие знаки и эмодзи занимают 4 байта, то есть два «символа» длины'],
      ["N'…'", 'без буквы <code>N</code> строка сначала станет <code>varchar</code>, и Ө превратится в <code>?</code> ещё до записи в столбец']
    ],
    examples: [
      { h: 'Символы и байты', sql: `SELECT LEN(N'Өзгөн') AS Chars, DATALENGTH(N'Өзгөн') AS Bytes, UNICODE(N'Ө') AS Code;` },
      { h: 'Поиск по русскому тексту', sql: `SELECT ClientID, LastName, City
FROM Clients
WHERE City = N'Джалал-Абад'
ORDER BY LastName;` }
    ],
    tips: ['Столбец <code>varchar</code>, а параметр <code>nvarchar</code>? Сервер переведёт в <code>nvarchar</code> весь столбец, и индекс не поможет. Типы параметров в программе подбирайте под столбец.', 'Длину назначайте по смыслу: <code>nvarchar(50)</code> для фамилии, <code>nvarchar(200)</code> для адреса.'],
    see: ['varchar', 'ascii-char', 'collation', 'precedence', 'constants'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/nchar-and-nvarchar-transact-sql'
  },
  {
    id: 'varchar-max', cat: 'types', title: 'varchar(max), nvarchar(max), text', aka: ['длинный текст', 'большой текст', 'text', 'ntext', 'image', 'LOB', '2 ГБ'],
    short: 'Текст до 2 ГБ; старые text и ntext заменены ими',
    syntax: 'varchar(max)      nvarchar(max)      varbinary(max)\n\ntext  ntext  image    -- устарели, в новых таблицах не использовать',
    params: [
      ['до 8000 байт', 'хранится прямо в строке таблицы'],
      ['больше', 'уходит на отдельные страницы, в строке остаётся ссылка'],
      ['индекс', 'ключом индекса быть не может. Можно добавить в <code>INCLUDE</code>'],
      ['text, ntext, image', 'не работают с <code>=</code>, <code>LEN</code>, <code>REPLACE</code>. Замена: <code>ALTER TABLE … ALTER COLUMN … nvarchar(max)</code>']
    ],
    examples: [
      { h: 'Обычные функции обрезают на 8000 байт', sql: `SELECT LEN(REPLICATE('x', 10000)) AS Cut, LEN(REPLICATE(CAST('x' AS varchar(max)), 10000)) AS Full10000;`, note: 'Ответ: 8000 и 10000. Длинный результат получится, только если сама строка max-типа.' },
      { h: 'Длинный текст собирается без потерь', sql: `SELECT COUNT(*) AS Clients,
    LEN(STRING_AGG(CAST(CONCAT(LastName, N' ', FirstName, N' ', City) AS nvarchar(max)), N'; ')) AS Chars
FROM Clients;`, note: 'Без CAST к nvarchar(max) сервер остановился бы на 4000 символах с ошибкой 9829.' }
    ],
    tips: ['Не делайте <code>nvarchar(max)</code> из лени: сортировка и группировка по таким столбцам медленнее, а память под запрос выделяется с запасом.', 'Файлы (сканы, договоры) чаще хранят на диске, а в таблице — путь.'],
    see: ['varchar', 'nvarchar', 'varbinary', 'type-choice'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/ntext-text-and-image-transact-sql'
  },
  {
    id: 'date', cat: 'types', title: 'date', aka: ['дата без времени', 'дата рождения', 'только дата'],
    short: 'Дата без времени',
    syntax: 'столбец date',
    params: [
      ['диапазон', 'от 0001-01-01 до 9999-12-31'],
      ['размер', '3 байта'],
      ["'20260315'", 'запись, которую сервер поймёт при любом языке. Для <code>date</code> безопасна и <code>\'2026-03-15\'</code>']
    ],
    examples: [
      { h: 'Сравнение и арифметика', sql: `SELECT TOP (4) LoanID, IssueDate, DATEADD(month, 1, IssueDate) AS FirstPayment,
    DATEDIFF(day, IssueDate, '20261101') AS DaysPassed
FROM Loans
WHERE IssueDate >= '20260901'
ORDER BY IssueDate, LoanID;` },
      { h: 'Плюс один — нельзя', expectError: true, sql: `SELECT CAST('20260315' AS date) + 1 AS Tomorrow;`, note: 'К date число не прибавляют: пишите DATEADD(day, 1, …).' }
    ],
    tips: ['Сравнивая <code>date</code> со столбцом, где есть время, помните: <code>\'20260315\'</code> — это полночь. Операции дня берут диапазоном.'],
    see: ['datetime2', 'dateadd', 'cast', 'getdate', 'err-206'], lesson: 'm06l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/date-transact-sql'
  },
  {
    id: 'datetime2', cat: 'types', title: 'datetime2', aka: ['дата и время', 'точное время', 'современный datetime'],
    short: 'Дата и время с нужной точностью — для новых таблиц',
    syntax: 'datetime2 [(знаков_после_секунды)]    -- от 0 до 7, по умолчанию 7',
    params: [
      ['диапазон', 'от 0001-01-01 до 9999-12-31 23:59:59.9999999'],
      ['0–2 знака', '6 байт'],
      ['3–4 знака', '7 байт'],
      ['5–7 знаков', '8 байт']
    ],
    body: '<p>По сравнению со старым <code>datetime</code>: больше диапазон, выше точность, при трёх знаках — на байт короче, лишние доли секунды не округляются до 3 миллисекунд.</p>',
    examples: [
      { h: 'Сколько знаков нужно', sql: `DECLARE @t datetime2(3) = '2026-03-15T14:30:45.678';
SELECT @t AS Millis, CAST(@t AS datetime2(0)) AS Seconds, CAST(@t AS date) AS OnlyDate;`, note: 'При уменьшении точности время округляется: 45,678 секунды стали 46.' }
    ],
    tips: ['Для журналов и операций хватает <code>datetime2(0)</code> или <code>datetime2(3)</code>.', 'Прибавить число, как к <code>datetime</code>, нельзя: только <code>DATEADD</code>.'],
    see: ['datetime', 'date', 'datetimeoffset', 'getdate'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/datetime2-transact-sql'
  },
  {
    id: 'datetime', cat: 'types', title: 'datetime, smalldatetime', aka: ['старый тип даты', 'дата и время', '3 миллисекунды', '1900-01-01'],
    short: 'Старые типы даты и времени — встречаются почти в каждой базе',
    syntax: 'datetime          smalldatetime',
    params: [
      ['datetime', '8 байт, с 1753-01-01. Доли секунды округляются до .000, .003 или .007'],
      ['smalldatetime', '4 байта, с 1900-01-01 до 2079-06-06. Секунд нет: до 29,998 округляется вниз, от 29,999 — вверх до минуты'],
      ['0', 'число 0 превращается в 1900-01-01']
    ],
    body: '<p>Отсюда правило «не пишите <code>BETWEEN … AND \'20260331 23:59:59.999\'</code>»: <code>.999</code> округлится до полуночи следующего дня, и в март попадёт апрель.</p>',
    examples: [
      { h: 'Округление до минуты и нулевая дата', sql: `SELECT CAST('2026-03-31T23:59:30' AS smalldatetime) AS Sdt, CAST(0 AS datetime) AS Zero;`, note: 'smalldatetime перескочил в апрель.' },
      { h: 'Миллисекунды в datetime', sql: `SELECT CAST('2026-03-31T23:59:59.999' AS datetime) AS Dt;`, note: 'Время округлилось до следующего дня: точность <code>datetime</code> — около трёх миллисекунд.' },
      { h: 'Правильная граница периода', sql: `SELECT COUNT(*) AS March
FROM Transactions
WHERE TransDate >= '20260301' AND TransDate < '20260401';` }
    ],
    tips: ['Строка <code>\'2026-03-15\'</code> для <code>datetime</code> читается по языку сеанса: в русском год-день-месяц, и будет ошибка 242. Пишите <code>\'20260315\'</code> или <code>\'2026-03-15T14:30:00\'</code>.', 'Дата раньше 1753 года — ошибка 242.'],
    see: ['datetime2', 'date', 'between', 'err-242'], lesson: 'm06l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/datetime-transact-sql'
  },
  {
    id: 'datetimeoffset', cat: 'types', title: 'datetimeoffset', aka: ['дата с часовым поясом', 'UTC', 'сдвиг +06:00'],
    short: 'Дата и время вместе со сдвигом часового пояса',
    syntax: 'datetimeoffset [(знаков_после_секунды)]',
    params: [
      ['размер', '8, 9 или 10 байт в зависимости от знаков'],
      ['сдвиг', 'от −14:00 до +14:00. Хранится сдвиг, а не название пояса'],
      ['сравнение', 'идёт по моменту времени: 12:00 +06:00 равно 09:00 +03:00']
    ],
    examples: [
      { h: 'Один и тот же момент', sql: `DECLARE @a datetimeoffset(0) = '2026-03-15 12:00 +06:00',
    @b datetimeoffset(0) = '2026-03-15 09:00 +03:00';
SELECT IIF(@a = @b, N'один момент', N'разные') AS Result, SWITCHOFFSET(@a, '+00:00') AS Utc;` },
      { h: 'Узнать сдвиг и отбросить его', sql: `DECLARE @a datetimeoffset(0) = '2026-03-15 12:00 +06:00';
SELECT DATEPART(tzoffset, @a) AS OffsetMinutes, CAST(@a AS datetime2(0)) AS LocalTime,
    CAST(SWITCHOFFSET(@a, 0) AS datetime2(0)) AS UtcTime;` }
    ],
    tips: ['Летнего времени тип не знает: хранится число +06:00, а не «Бишкек». Для пересчёта по правилам пояса берите <code>AT TIME ZONE</code>.', 'Если все пользователи в одной стране, хватит <code>datetime2</code>.'],
    see: ['at-time-zone', 'datetime2', 'getdate'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/datetimeoffset-transact-sql'
  },
  {
    id: 'time', cat: 'types', title: 'time', aka: ['время без даты', 'часы работы', 'продолжительность'],
    short: 'Время суток без даты',
    syntax: 'time [(знаков_после_секунды)]    -- от 0 до 7',
    params: [
      ['диапазон', 'от 00:00:00 до 23:59:59.9999999. Больше суток не бывает'],
      ['размер', '3, 4 или 5 байт']
    ],
    examples: [
      { h: 'Операции в обед', sql: `SELECT COUNT(*) AS Cnt
FROM Transactions
WHERE CAST(TransDate AS time) >= '12:00' AND CAST(TransDate AS time) < '13:00';` },
      { h: 'Длительность — числом', sql: `DECLARE @from datetime2(0) = '2026-03-15T08:20:00', @to datetime2(0) = '2026-03-16T10:05:00';
SELECT DATEDIFF(minute, @from, @to) AS Minutes, DATEDIFF(minute, @from, @to) / 60 AS H,
    DATEDIFF(minute, @from, @to) % 60 AS M;`, note: 'Прошло больше суток — в time такое не хранят, берут минуты или секунды в int.' }
    ],
    tips: ['Сложить несколько <code>time</code> через <code>SUM</code> нельзя: ошибка 8117. Храните длительность в минутах.'],
    see: ['datetime2', 'datediff', 'datepart'], lesson: 'm06l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/time-transact-sql'
  },
  {
    id: 'uniqueidentifier', cat: 'types', title: 'uniqueidentifier', aka: ['GUID', 'UUID', 'уникальный ключ'],
    short: 'GUID — 16 байт, которые не повторятся',
    syntax: "столбец uniqueidentifier DEFAULT NEWID()\n\n'6F9619FF-8B86-D011-B42D-00C04FC964FF'",
    params: [['размер', '16 байт — вчетверо больше <code>int</code>. И он повторится в каждом индексе таблицы']],
    body: '<p>Хорош, когда номера создают разные программы или серверы и потом данные сливают вместе. В одной базе удобнее <code>int IDENTITY</code>: он короче, его можно прочитать и продиктовать.</p>',
    examples: [
      { h: 'Записать и найти', write: true, sql: `CREATE TABLE Sessions (SessionID uniqueidentifier NOT NULL PRIMARY KEY, UserName nvarchar(50));
INSERT INTO Sessions VALUES ('6F9619FF-8B86-D011-B42D-00C04FC964FF', N'aigul'), (NEWID(), N'bakyt');
SELECT UserName FROM Sessions WHERE SessionID = '6f9619ff-8b86-d011-b42d-00c04fc964ff';` }
    ],
    tips: ['Строка, которая не похожа на GUID, — ошибка 8169.', 'Случайный GUID в кластеризованном ключе раскидывает строки по всей таблице. Берите <code>NEWSEQUENTIALID()</code>.'],
    see: ['newid', 'int', 'type-choice'], lesson: 'm17l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/uniqueidentifier-transact-sql'
  },
  {
    id: 'varbinary', cat: 'types', title: 'binary, varbinary', aka: ['двоичные данные', 'файл в базе', 'картинка', 'хеш', '0x'],
    short: 'Двоичные данные: хеши, файлы, зашифрованные значения',
    syntax: 'binary(n)        -- ровно n байт, до 8000\nvarbinary(n)     -- до 8000\nvarbinary(max)   -- до 2 ГБ\n\n0x1F2A           -- константа',
    params: [
      ['короткое в binary(n)', 'дополняется нулевыми байтами справа, а число — слева'],
      ['в текст', '<code>CONVERT(varchar(100), x, 1)</code> — с <code>0x</code>, стиль 2 — без него']
    ],
    examples: [
      { h: 'Преобразования', sql: `SELECT CAST('ABC' AS varbinary(10)) AS FromText, CAST(255 AS varbinary(4)) AS FromInt,
    CAST(0x424142 AS varchar(10)) AS ToText,
    CONVERT(varbinary(8), '0x1F2A', 1) AS FromHex;` },
      { h: 'Хеш в столбце', write: true, sql: `CREATE TABLE Docs (DocID int PRIMARY KEY, Title nvarchar(100) NOT NULL, Hash binary(32) NOT NULL);
INSERT INTO Docs VALUES (1, N'Договор 7001', HASHBYTES('SHA2_256', N'текст договора'));
SELECT DocID, CONVERT(varchar(12), Hash, 2) + '…' AS HashStart, DATALENGTH(Hash) AS Bytes FROM Docs;` }
    ],
    tips: ['<code>CAST(\'0x1F2A\' AS varbinary)</code> даст коды символов «0», «x»…, а не байты 1F 2A. Нужен <code>CONVERT(…, 1)</code>.', 'Текст, превращённый в двоичный вид из <code>nvarchar</code>, обратно приводите тоже к <code>nvarchar</code>.'],
    see: ['hashbytes', 'convert', 'varchar-max', 'compress'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/binary-and-varbinary-transact-sql'
  },
  {
    id: 'rowversion', cat: 'types', title: 'rowversion (timestamp)', aka: ['версия строки', 'изменилась ли строка', 'timestamp', 'отметка версии', 'столбец ROWVERSION', 'что изменилось после выгрузки'],
    short: 'Номер версии строки: сам меняется при каждом изменении',
    syntax: 'столбец rowversion',
    params: [
      ['размер', '8 байт'],
      ['один на таблицу', 'писать в него нельзя, сервер заполняет сам'],
      ['timestamp', 'старое имя того же типа. К дате и времени отношения не имеет']
    ],
    body: '<p>Это растущий счётчик базы. По нему проверяют, не изменил ли строку кто-то другой, и находят строки, которые менялись после прошлой выгрузки. Текущее значение счётчика — <code>@@DBTS</code>.</p>',
    examples: [
        { h: 'Что изменилось после выгрузки', write: true,
          sql: `CREATE TABLE Prices (Code varchar(10) PRIMARY KEY, Price decimal(10, 2), Ver rowversion);
INSERT INTO Prices (Code, Price) VALUES ('SMS', 50), ('CARD', 300), ('SAFE', 900);

DECLARE @last binary(8) = @@DBTS;   -- запомнили при выгрузке

UPDATE Prices SET Price = 320 WHERE Code = 'CARD';

SELECT Code, Price FROM Prices WHERE Ver > @last;` },
        { h: 'Значение меняется при каждом UPDATE', write: true,
          sql: `CREATE TABLE Prices (Code varchar(10) PRIMARY KEY, Price decimal(10, 2), Ver rowversion);
INSERT INTO Prices (Code, Price) VALUES ('SMS', 50);
SELECT Code, Ver FROM Prices;

UPDATE Prices SET Price = 50;     -- то же самое число
SELECT Code, Ver FROM Prices;` }
    ],
    tips: ['Значение меняется, даже если <code>UPDATE</code> записал то же самое.', 'Не делайте <code>rowversion</code> ключом: ключ не должен меняться.'],
    see: ['optimistic-concurrency', 'min-active-rowversion', 'create-table', 'temporal-tables', 'varbinary'], lesson: 'm18l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/rowversion-transact-sql'
  },
  {
    id: 'sql-variant', cat: 'types', title: 'sql_variant', aka: ['любой тип', 'универсальный столбец', 'значения разных типов'],
    short: 'Столбец, где в каждой строке может быть значение своего типа',
    syntax: 'столбец sql_variant',
    params: [
      ['размер', 'до 8016 байт вместе со сведениями о типе'],
      ['нельзя', '<code>max</code>-типы, <code>xml</code>, <code>text</code>, <code>rowversion</code>, <code>geography</code>'],
      ['сравнение', 'сначала по семейству типов, потом по значению: текст <code>\'5\'</code> и число 5 не равны']
    ],
    body: '<p>Соблазнителен для таблицы «параметр — значение», но с ним трудно: перед любым расчётом нужен <code>CAST</code>, драйверы программ его не любят. Чаще берут <code>nvarchar</code> и отдельный столбец с типом.</p>',
    examples: [
      { h: 'Разные типы в одном столбце', write: true, sql: `CREATE TABLE Settings (Name varchar(30) PRIMARY KEY, Value sql_variant);
INSERT INTO Settings
VALUES ('MaxLoan', CAST(7000000 AS int)), ('Title', N'Банк'), ('StartDate', CAST('20260101' AS date));
SELECT Name, Value, SQL_VARIANT_PROPERTY(Value, 'BaseType') AS BaseType FROM Settings;` }
    ],
    see: ['sql-variant-property', 'conversions', 'serverproperty'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/sql-variant-transact-sql'
  },
  {
    id: 'type-xml', cat: 'types', title: 'xml', aka: ['тип xml', 'документ xml'],
    short: 'XML-документ с проверкой, что он правильно построен',
    syntax: 'столбец xml [(схема)]',
    params: [
      ['размер', 'до 2 ГБ'],
      ['проверка', 'незакрытый тег — ошибка 94xx уже при записи'],
      ['методы', '<code>.value()</code>, <code>.nodes()</code>, <code>.query()</code>, <code>.exist()</code>, <code>.modify()</code>']
    ],
    body: '<p>Сравнивать и сортировать столбец <code>xml</code> нельзя, ключом он не бывает. Исходные пробелы и порядок атрибутов не сохраняются: если нужен документ буква в букву, храните <code>nvarchar(max)</code>.</p>',
    examples: [
      { h: 'Записать и прочитать', sql: `DECLARE @x xml = N'<client id="15"><city>Ош</city></client>';
SELECT @x.value('(/client/@id)[1]', 'int') AS ClientID,
    @x.value('(/client/city)[1]', 'nvarchar(50)') AS City;` },
      { h: 'Каждый узел — строка', sql: `DECLARE @x xml = N'<accounts><a id="1001" sum="150"/><a id="1002" sum="70"/></accounts>';
SELECT t.n.value('@id', 'int') AS AccountID, t.n.value('@sum', 'decimal(10, 2)') AS Amount
FROM @x.nodes('/accounts/a') t(n);` }
    ],
    see: ['xml-type', 'type-json', 'varchar-max'], lesson: 'm26l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/xml/xml-transact-sql'
  },
  {
    id: 'type-json', cat: 'types', title: 'json', aka: ['тип json', 'столбец json', 'хранить JSON', 'где хранить JSON'],
    short: 'JSON-документ в двоичном виде; до 2025 года JSON хранили в nvarchar(max)',
    syntax: 'столбец json                                          -- SQL Server 2025\nстолбец nvarchar(max) CHECK (ISJSON(столбец) = 1)     -- раньше',
    params: [
      ['плюсы', 'читается быстрее текста, занимает меньше места, неверный JSON не запишется'],
      ['ограничения', 'сравнивать и сортировать нельзя, обычным ключом индекса не бывает']
    ],
    body: '<p>Документ разбирают один раз, при записи, а потом читают быстрее. Размер — до 2 гигабайт. Обратно в строку переводят явно, через <code>CAST</code>.</p><p>Повторяющиеся ключи не сохраняются: остаётся первый. Порядок и пробелы исходного текста тоже могут измениться, поэтому подписанный документ храните как текст.</p><p>Функции <code>JSON_VALUE</code>, <code>JSON_QUERY</code>, <code>OPENJSON</code>, <code>JSON_MODIFY</code> работают и с типом <code>json</code>, и с текстом.</p>',
    examples: [
      { h: 'Записать и прочитать', write: true, sql: `CREATE TABLE Profiles (ClientID int PRIMARY KEY, Data json NOT NULL);
INSERT INTO Profiles VALUES (15, N'{"city": "Ош", "tags": ["vip", "ip"]}');
SELECT ClientID, JSON_VALUE(Data, '$.city') AS City, JSON_VALUE(Data, '$.tags[0]') AS FirstTag
FROM Profiles;` },
        { h: 'Изменить на месте', noRun: true,
          sql: `UPDATE dbo.Profiles SET Data.modify('$.city', N'Нарын') WHERE ClientID = 15;` }
    ],
    tips: ['Поле, по которому ищут каждый день, вынесите в обычный столбец: так проще ставить индексы и ограничения.'],
    see: ['json-value', 'json-modify', 'isjson', 'json-index', 'type-xml', 'varchar-max'], lesson: 'm26l1', since: '2025',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/json-data-type'
  },
  {
    id: 'hierarchyid', cat: 'types', title: 'hierarchyid', aka: ['дерево', 'иерархия', 'структура подчинения', 'папки'],
    short: 'Место узла в дереве: путь от корня вида /1/3/2/',
    syntax: "столбец hierarchyid\n\nhierarchyid::GetRoot()               -- корень\nузел.GetLevel()                      -- уровень\nузел.GetAncestor(1)                  -- родитель\nузел.IsDescendantOf(@другой)         -- лежит ли внутри\nузел.GetDescendant(@слева, @справа)  -- место для нового узла\nузел.ToString()                      -- '/1/3/2/'",
    body: '<p>Занимает несколько байт и позволяет найти всю ветку без рекурсии. Но правильность дерева сервер не проверяет: за тем, чтобы у узла был родитель, следите сами. Обычный столбец <code>ManagerID</code> с рекурсивным CTE проще и чаще достаточен.</p>',
    examples: [
      { h: 'Все подразделения внутри ветки', noRun: true, sql: `CREATE TABLE Departments (Node hierarchyid PRIMARY KEY, Title nvarchar(100) NOT NULL);
INSERT INTO Departments
VALUES ('/', N'Банк'), ('/1/', N'Розница'), ('/1/1/', N'Карты'), ('/2/', N'Риски');

DECLARE @retail hierarchyid = '/1/';
SELECT Node.ToString() AS NodePath, Node.GetLevel() AS Lvl, Title
FROM Departments
WHERE Node.IsDescendantOf(@retail) = 1;` }
    ],
    see: ['recursive-cte', 'self-join'], lesson: 'm27l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/hierarchyid-data-type-method-reference'
  },
  {
    id: 'geography', cat: 'types', title: 'geography, geometry', aka: ['координаты', 'карта', 'расстояние', 'широта и долгота', 'пространственные данные', 'GPS'],
    short: 'Точки и области на карте: расстояния, вхождение в район',
    syntax: "geography::Point(широта, долгота, 4326)\nточка1.STDistance(точка2)          -- метры\nобласть.STContains(точка)          -- 1: внутри\nточка.STAsText()                   -- 'POINT (долгота широта)'",
    params: [
      ['geography', 'поверхность Земли, координаты в градусах. 4326 — система GPS'],
      ['geometry', 'плоский лист: план склада, схема здания']
    ],
    body: '<p>Осторожно с порядком: в <code>Point</code> первой идёт широта, а в тексте <code>POINT(…)</code> — долгота. Для быстрых запросов создают пространственный индекс.</p>',
    examples: [
      { h: 'Ближайший банкомат', noRun: true, sql: `DECLARE @me geography = geography::Point(42.8746, 74.5698, 4326);

SELECT TOP (3) AtmID, Address, Place.STDistance(@me) AS Meters
FROM Atms
WHERE Place.STDistance(@me) < 2000
ORDER BY Meters;` }
    ],
    see: ['trigonometry', 'float'], lesson: 'm27l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/spatial-geography/point-geography-data-type'
  },
  {
    id: 'vector', cat: 'types', title: 'vector', aka: ['эмбеддинг', 'поиск по смыслу', 'ИИ', 'VECTOR_SEARCH'],
    short: 'Массив чисел, которым нейросеть описывает смысл текста или картинки',
    syntax: 'столбец vector(размерность)    -- от 1 до 1998 чисел по 4 байта',
    params: [
      ['размерность', 'должна совпадать с моделью: например, 1536'],
      ['запись', 'как JSON-массив: <code>\'[0.1, 0.25, -0.7]\'</code>'],
      ['float16', 'числа по 2 байта, размерность до 3996. В SQL Server 2025 — предварительная возможность']
    ],
    body: '<p>Сравнивать векторы через <code>=</code> бессмысленно и нельзя: ищут ближайшие по <code>VECTOR_DISTANCE</code>.</p>',
    examples: [
      { h: 'Таблица с векторами', noRun: true, sql: `CREATE TABLE Complaints (
    ComplaintID int PRIMARY KEY,
    Txt nvarchar(1000) NOT NULL,
    Embedding vector(3) NULL
);
INSERT INTO Complaints VALUES (1, N'Не работает карта', '[0.9, 0.1, 0.0]');
SELECT ComplaintID, VECTOR_DISTANCE('cosine', Embedding, CAST('[1, 0, 0]' AS vector(3))) AS Dist
FROM Complaints;` }
    ],
    see: ['vector-distance', 'type-json'], since: '2025',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/vector-data-type'
  },
  {
    id: 'type-table', cat: 'types', title: 'Типы table и cursor', aka: ['тип table', 'тип cursor', 'табличный тип', 'курсорная переменная'],
    short: 'Типы только для переменных и параметров: где они разрешены, а где нет',
    syntax: 'DECLARE @t TABLE (столбцы и ограничения);\nDECLARE @c CURSOR;',
    params: [
      ['столбец таблицы', 'не бывает ни <code>table</code>, ни <code>cursor</code>'],
      ['параметр процедуры', '<code>table</code> — только через свой тип и с <code>READONLY</code>. <code>cursor</code> — только <code>CURSOR VARYING OUTPUT</code>'],
      ['результат функции', '<code>RETURNS TABLE</code> или <code>RETURNS @t TABLE (…)</code>. Курсор функция вернуть не может']
    ],
    body: '<p>Как работать с табличной переменной и когда лучше взять <code>#таблицу</code> — в статье «Табличные переменные».</p>',
    examples: [
      { h: 'Свой табличный тип', write: true, sql: `CREATE TYPE dbo.IdList AS TABLE (ID int PRIMARY KEY);
GO
DECLARE @ids dbo.IdList;
INSERT INTO @ids VALUES (1), (4), (7);

SELECT c.ClientID, c.LastName FROM @ids i JOIN Clients c ON c.ClientID = i.ID;`, note: 'Такую переменную можно передать в процедуру.' },
      { h: 'Курсор в переменной', sql: `DECLARE @c CURSOR, @name nvarchar(50);
SET @c = CURSOR LOCAL FAST_FORWARD FOR SELECT City FROM dbo.Branches;

OPEN @c;
FETCH NEXT FROM @c INTO @name;
PRINT @name;
CLOSE @c;
DEALLOCATE @c;` }
    ],
    see: ['table-variables', 'create-type', 'table-valued-parameters', 'cursor', 'cursor-functions'], lesson: 'm20l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/table-transact-sql'
  },
  {
    id: 'constants', cat: 'types', title: 'Константы: как писать значения', aka: ['литералы', 'дата в запросе', 'кавычки', 'апостроф', 'число в запросе', 'шестнадцатеричное', "{d '2026-01-01'}"],
    short: 'Как записать в запросе текст, число, дату, двоичное значение — и какой у него будет тип',
    syntax: `'text'          -- varchar
N'текст'        -- nvarchar
'О''Нил'        -- апостроф внутри удваивают
42              -- int
42.50           -- decimal(4, 2)
1.5e3           -- float
$42.50          -- money
0x1F2A          -- varbinary
'20260315'                 -- дата: год, месяц, день подряд
'2026-03-15T14:30:00'      -- дата и время
NULL`,
    params: [
      ['Дата', 'своей записи у неё нет: это строка, которую сервер переводит в нужный тип'],
      ['Дробное число', 'всегда с точкой, не с запятой'],
      ['Число больше int', 'получает тип <code>decimal</code>'],
      ["{d '2026-03-15'}, {ts '…'}", 'запись ODBC. Встречается в запросах из Excel и Access']
    ],
    examples: [
      { h: 'Типы констант', sql: `SELECT SQL_VARIANT_PROPERTY(42, 'BaseType') AS A, SQL_VARIANT_PROPERTY(42.50, 'BaseType') AS B,
    SQL_VARIANT_PROPERTY(1.5e3, 'BaseType') AS C,
    SQL_VARIANT_PROPERTY('x', 'BaseType') AS D, SQL_VARIANT_PROPERTY(N'ы', 'BaseType') AS E;` },
      { h: 'Одна и та же дата', sql: `SELECT CAST('20260315' AS date) AS D1, CAST('2026-03-15T14:30:00' AS datetime) AS D2,
    CONVERT(date, '15.03.2026', 104) AS D3;` }
    ],
    tips: ['Запись <code>\'15.03.2026\'</code> без <code>CONVERT(…, 104)</code> зависит от языка сеанса. Не пишите так.'],
    see: ['identifiers', 'cast', 'convert', 'nvarchar', 'err-105'], lesson: 'm05l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/constants-transact-sql'
  },
  {
    id: 'conversions', cat: 'types', order: 2, title: 'Неявные преобразования типов', aka: ['implicit conversion', 'сервер сам преобразовал', 'несовпадение типов', 'индекс не используется', 'CONVERT_IMPLICIT'],
    short: 'Что происходит, когда в выражении встретились разные типы',
    body: `<p>Если типы разные, сервер молча приводит «младший» к «старшему». Старшинство: даты → <code>float</code> → <code>decimal</code> → <code>money</code> → целые → <code>bit</code> → <code>nvarchar</code> → <code>varchar</code>. Строки почти всегда проигрывают.</p>
<table><tr><th>Выражение</th><th>Что будет</th></tr>
<tr><td><code>'5' + 3</code></td><td>8: текст стал числом</td></tr>
<tr><td><code>'5' + '3'</code></td><td>53: склейка</td></tr>
<tr><td><code>'Счёт ' + 5</code></td><td>ошибка 245</td></tr>
<tr><td><code>varchar_столбец = 5</code></td><td>в число переводится весь столбец: индекс не поможет, а строка «N/A» остановит запрос</td></tr>
<tr><td><code>varchar_столбец = N'…'</code></td><td>столбец переводится в <code>nvarchar</code></td></tr>
<tr><td><code>date + 1</code></td><td>ошибка 206: такие типы несовместимы</td></tr></table>`,
    examples: [
      { h: 'Строка и число', sql: `SELECT '5' + 3 AS Num, '5' + '3' AS Txt, 7 / 2 AS IntDiv, 7 / 2.0 AS DecDiv;` },
      { h: 'Ветки CASE тоже приводятся к одному типу', expectError: true, sql: `SELECT TOP (3) AccountID, CASE WHEN Balance > 0 THEN Balance ELSE 'пусто' END AS B
FROM Accounts
WHERE Balance = 0;`, note: 'Число старше текста: сервер попробовал превратить «пусто» в число.' },
      { h: 'Правильно: перевести число в текст', sql: `SELECT TOP (3) AccountID,
    CASE WHEN Balance > 0 THEN CAST(Balance AS nvarchar(20)) ELSE N'пусто' END AS B
FROM Accounts
ORDER BY Balance;` }
    ],
    tips: ['В плане запроса преобразование видно как <code>CONVERT_IMPLICIT</code>, часто с жёлтым восклицательным знаком.', 'Пишите константу того же типа, что и столбец: <code>AccountNumber = \'1240…\'</code>.'],
    see: ['precedence', 'cast', 'type-choice', 'err-245', 'err-206', 'err-257'], lesson: 'm05l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/data-type-conversion-database-engine'
  },
  {
    id: 'precedence', cat: 'types', order: 3, title: 'Приоритет типов', aka: ['старшинство типов', 'data type precedence', 'к какому типу приведёт'],
    short: 'Полный список: к какому типу приводятся остальные',
    body: `<p>В выражении с двумя типами младший превращается в старшего. От старшего к младшему:</p>
<table><tr><th>Группа</th><th>Порядок</th></tr>
<tr><td>Особые</td><td>json, sql_variant, xml, свои типы</td></tr>
<tr><td>Дата и время</td><td>datetimeoffset, datetime2, datetime, smalldatetime, date, time</td></tr>
<tr><td>Дробные</td><td>float, real, decimal, money, smallmoney</td></tr>
<tr><td>Целые</td><td>bigint, int, smallint, tinyint, bit</td></tr>
<tr><td>Старые большие</td><td>ntext, text, image</td></tr>
<tr><td>Остальные</td><td>rowversion, uniqueidentifier</td></tr>
<tr><td>Текст</td><td>nvarchar, nchar, varchar, char</td></tr>
<tr><td>Двоичные</td><td>vector, varbinary, binary</td></tr></table>
<p>По этому же правилу выбирается тип столбца в <code>CASE</code>, <code>COALESCE</code>, <code>UNION</code> и <code>VALUES</code>. Исключение — <code>ISNULL</code>: он берёт тип первого параметра.</p>`,
    examples: [
      { h: 'Какой тип победил', sql: `SELECT SQL_VARIANT_PROPERTY(1 + 2.5, 'BaseType') AS IntAndDecimal,
    SQL_VARIANT_PROPERTY(COALESCE(NULL, 1, 2.5e0), 'BaseType') AS IntAndFloat,
    SQL_VARIANT_PROPERTY('a' + N'б', 'BaseType') AS VarcharAndNvarchar;` }
    ],
    see: ['conversions', 'coalesce', 'case', 'union'], lesson: 'm05l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/data-type-precedence-transact-sql'
  },
  {
    id: 'collation', cat: 'types', order: 4, title: 'Сортировка (collation)', aka: ['COLLATE', 'кодировка', 'регистр букв', 'Cyrillic_General_CI_AS', 'кодовая страница', 'COLLATIONPROPERTY', 'различать большие и маленькие', 'ё и е'],
    short: 'Правила сравнения и сортировки текста: важен ли регистр, ударение, какой алфавит',
    syntax: 'выражение COLLATE Cyrillic_General_CI_AS\nстолбец nvarchar(50) COLLATE Cyrillic_General_CS_AS NOT NULL',
    params: [
      ['Cyrillic_General', 'алфавит и кодовая страница для <code>varchar</code>'],
      ['CI / CS', 'регистр не важен / важен'],
      ['AS / AI', 'ударения и точки важны / не важны: с <code>AI</code> буквы «ё» и «е» равны'],
      ['BIN2', 'сравнение по кодам символов: самое быстрое и строгое'],
      ['_UTF8', '<code>varchar</code> хранит любые символы. С SQL Server 2019'],
      ['_SC', 'правильно считает редкие символы и эмодзи']
    ],
    body: '<p>Сортировка есть у сервера, у базы и у каждого текстового столбца. Если сравнить столбцы с разными сортировками, будет ошибка 468. Чаще всего так бывает с <code>#таблицами</code>: они создаются по сортировке <code>tempdb</code>, то есть сервера.</p>',
    examples: [
      { h: 'Найти строки, где важен регистр', sql: `SELECT RowID, RawCity
FROM ImportRaw
WHERE RawCity COLLATE Cyrillic_General_CS_AS = N'бишкек';` },
      { h: 'Не важно, «ё» или «е»', sql: `SELECT FullName
FROM Employees
WHERE FullName COLLATE Cyrillic_General_CI_AI LIKE N'%Артем%';` },
      { h: 'Временная таблица без ошибки 468', sql: `CREATE TABLE #cities (City nvarchar(50) COLLATE DATABASE_DEFAULT NOT NULL);
INSERT INTO #cities VALUES (N'Ош'), (N'Талас');
SELECT c.City, COUNT(*) AS Clients
FROM Clients c
JOIN #cities t ON t.City = c.City
GROUP BY c.City;` }
    ],
    tips: ['<code>COLLATE</code> на столбце в условии мешает индексу. Для постоянного поиска создайте столбец с нужной сортировкой.', 'Все доступные сортировки: <code>SELECT name, description FROM sys.fn_helpcollations()</code>.'],
    see: ['comparison', 'order-by', 'varchar', 'err-468'], lesson: 'm18l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/relational-databases/collations/collation-and-unicode-support'
  },
  {
    id: 'null-type', cat: 'types', order: 5, title: 'NULL', aka: ['неизвестно', 'пустое значение', 'трёхзначная логика', 'нет данных'],
    short: '«Значение неизвестно» — как ведёт себя в сравнениях, расчётах и итогах',
    body: `<table><tr><th>Где</th><th>Что происходит</th></tr>
<tr><td><code>NULL = NULL</code>, <code>NULL &lt;&gt; 5</code></td><td>неизвестно, строка в <code>WHERE</code> не пройдёт</td></tr>
<tr><td><code>100 + NULL</code>, <code>'a' + NULL</code></td><td><code>NULL</code></td></tr>
<tr><td><code>CONCAT('a', NULL)</code></td><td><code>a</code></td></tr>
<tr><td><code>COUNT(*)</code> / <code>COUNT(столбец)</code></td><td>считает / пропускает</td></tr>
<tr><td><code>SUM</code>, <code>AVG</code>, <code>MIN</code>, <code>MAX</code></td><td>пропускают</td></tr>
<tr><td><code>GROUP BY</code>, <code>DISTINCT</code>, <code>UNION</code></td><td>все <code>NULL</code> — одна группа</td></tr>
<tr><td><code>ORDER BY</code></td><td>самый маленький: первый при ASC</td></tr>
<tr><td><code>NOT IN (…, NULL)</code></td><td>не вернёт ни одной строки</td></tr>
<tr><td><code>JOIN … ON a = b</code></td><td>не соединяется</td></tr>
<tr><td><code>CHECK</code></td><td>пропускает: «неизвестно» — не нарушение</td></tr>
<tr><td><code>UNIQUE</code></td><td>допускает только один <code>NULL</code></td></tr></table>`,
    examples: [
      { h: 'Всё сразу', sql: `SELECT COUNT(*) AS AllRows, COUNT(v.x) AS NotNull, SUM(v.x) AS Total, AVG(v.x * 1.0) AS Average,
    SUM(ISNULL(v.x, 0)) / 3.0 AS AvgWithZero
FROM (VALUES (10), (20), (NULL)) v(x);` },
      { h: 'Сравнение и склейка', sql: `SELECT IIF(NULL = NULL, N'да', N'нет') AS EqualNull, 100 + CAST(NULL AS int) AS Plus,
    CONCAT(N'а', NULL, N'б') AS WithConcat;` }
    ],
    tips: ['Создавая столбец, решите сразу: может ли значение отсутствовать? Если нет — <code>NOT NULL</code>.', 'Не заменяйте «неизвестно» нулём или датой 1900-01-01: отчёт начнёт врать.'],
    see: ['is-null', 'isnull', 'coalesce', 'is-distinct-from', 'in'], lesson: 'm04l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/language-elements/null-and-unknown-transact-sql'
  }
]);
