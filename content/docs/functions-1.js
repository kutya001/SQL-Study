/* Справочник, раздел «Функции», часть 1: строки.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js functions */
DOCS.add([
  {
    id: 'len', cat: 'functions', title: 'LEN', aka: ['длина строки', 'количество символов', 'ДЛСТР'],
    short: 'Число символов в строке без пробелов на конце',
    syntax: 'LEN(строка)',
    params: [
      ['результат', '<code>int</code>. Для <code>varchar(max)</code> и <code>nvarchar(max)</code> — <code>bigint</code>'],
      ['пробелы', 'в начале и в середине считаются, в конце — нет'],
      ['NULL', 'длина <code>NULL</code> — тоже <code>NULL</code>, длина пустой строки — 0']
    ],
    examples: [
      { h: 'Подозрительные номера телефонов', sql: `SELECT ClientID, LastName, Phone, LEN(Phone) AS PhoneLen
FROM Clients
WHERE LEN(Phone) <> 13 OR Phone IS NULL
ORDER BY ClientID;`, note: 'Правильный номер +996XXXXXXXXX — 13 символов.' },
      { h: 'Пробелы в конце', sql: `SELECT LEN(N'Ош   ') AS LenValue, DATALENGTH(N'Ош   ') AS Bytes, LEN(N'   Ош') AS LeftSpaces;` }
    ],
    tips: ['Нужно посчитать и пробелы в конце: <code>LEN(Txt + N\'|\') - 1</code>.', 'Сколько раз встречается буква: <code>LEN(Txt) - LEN(REPLACE(Txt, N\'а\', N\'\'))</code>.'],
    see: ['datalength', 'trim', 'replace', 'varchar'], lesson: 'm05l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/len-transact-sql'
  },
  {
    id: 'datalength', cat: 'functions', title: 'DATALENGTH', aka: ['размер в байтах', 'сколько занимает значение'],
    short: 'Сколько байт занимает значение',
    syntax: 'DATALENGTH(выражение)',
    params: [
      ['varchar', '1 байт на символ (для русского — по однобайтовой кодировке базы)'],
      ['nvarchar', '2 байта на символ'],
      ['NULL', 'возвращает <code>NULL</code>']
    ],
    body: '<p>Работает с любым типом: число, дата, файл в <code>varbinary</code>. В отличие от <code>LEN</code> считает и пробелы на конце.</p>',
    examples: [
      { h: 'Символы и байты', sql: `SELECT LEN(N'Бишкек') AS Chars, DATALENGTH(N'Бишкек') AS Unicode, DATALENGTH('Bishkek') AS Ansi,
    DATALENGTH(CAST(1 AS int)) AS IntBytes, DATALENGTH(CAST('20260315' AS date)) AS DateBytes;` },
      { h: 'Сколько места занимает столбец', sql: `SELECT SUM(DATALENGTH(Description)) AS Bytes, AVG(DATALENGTH(Description)) AS AvgBytes,
    MAX(LEN(Description)) AS MaxChars
FROM Transactions;` }
    ],
    tips: ['Если <code>LEN</code> и <code>DATALENGTH</code> не сходятся, в конце строки есть пробелы — частая беда после загрузки из файлов.'],
    see: ['len', 'nvarchar', 'varbinary'], lesson: 'm05l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/datalength-transact-sql'
  },
  {
    id: 'upper-lower', cat: 'functions', title: 'UPPER, LOWER', aka: ['большие буквы', 'маленькие буквы', 'верхний регистр', 'нижний регистр', 'заглавная буква', 'ПРОПИСН', 'СТРОЧН'],
    short: 'Переводят текст в заглавные или строчные буквы',
    syntax: 'UPPER(строка)\nLOWER(строка)',
    examples: [
      { h: 'Привести имена к одному виду', sql: `SELECT RawName,
    UPPER(LEFT(TRIM(RawName), 1)) + LOWER(SUBSTRING(TRIM(RawName), 2, 100)) AS Fixed
FROM ImportRaw
WHERE RowID IN (2, 5, 11);`, note: 'Функции «Каждое Слово С Большой» в T-SQL нет. Этот приём исправляет только первую букву строки.' },
      { h: 'Разный регистр — одно значение', sql: `SELECT LOWER(TRIM(RawCity)) AS City, COUNT(*) AS Cnt
FROM ImportRaw
GROUP BY LOWER(TRIM(RawCity))
ORDER BY Cnt DESC, City;` }
    ],
    tips: ['Для поиска без учёта регистра <code>UPPER</code> обычно не нужен: сортировка базы и так считает «ОШ» и «Ош» одинаковыми. А функция вокруг столбца мешает взять индекс.'],
    see: ['trim', 'collation', 'left-right'], lesson: 'm05l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/upper-transact-sql'
  },
  {
    id: 'trim', cat: 'functions', title: 'TRIM, LTRIM, RTRIM', aka: ['убрать пробелы', 'лишние пробелы', 'обрезать края', 'СЖПРОБЕЛЫ'],
    short: 'Убирают пробелы или другие символы по краям строки',
    syntax: `TRIM(строка)
TRIM([LEADING | TRAILING | BOTH] 'символы' FROM строка)
LTRIM(строка [, 'символы'])    -- только слева
RTRIM(строка [, 'символы'])    -- только справа`,
    params: [
      ["'символы'", 'набор символов, а не слово: <code>TRIM(\'.,\' FROM Txt)</code> уберёт с краёв точки и запятые в любом порядке'],
      ['LEADING, TRAILING, BOTH', 'слева, справа, с обеих сторон. SQL Server 2022, уровень совместимости 160'],
      ['второй параметр LTRIM и RTRIM', 'тоже с SQL Server 2022 и уровня 160']
    ],
    body: '<p><code>TRIM</code> появился в SQL Server 2017. До него писали <code>LTRIM(RTRIM(Txt))</code>. Пробелы внутри строки функция не трогает.</p>',
    examples: [
      { h: 'Пробелы по краям', sql: `SELECT RowID, N'[' + RawCity + N']' AS Before, N'[' + TRIM(RawCity) + N']' AS After
FROM ImportRaw
WHERE RawCity <> TRIM(RawCity) OR DATALENGTH(RawCity) <> DATALENGTH(TRIM(RawCity));` },
      { h: 'Другие символы', sql: `SELECT TRIM('. ' FROM N'  Ош. ') AS City, LTRIM('000451', '0') AS NoZeros;`, note: 'Нули в начале номера убрал LTRIM со вторым параметром.' }
    ],
    tips: ['Неразрывный пробел из Excel и веб-страниц <code>TRIM</code> не уберёт: это другой символ. Помогает <code>REPLACE(Txt, NCHAR(160), N\' \')</code>.', 'Табуляция и перевод строки — тоже не пробелы: <code>TRIM(CHAR(9) + CHAR(10) + CHAR(13) + \' \' FROM Txt)</code>.'],
    see: ['replace', 'len', 'ascii-char'], lesson: 'm05l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/trim-transact-sql'
  },
  {
    id: 'left-right', cat: 'functions', title: 'LEFT, RIGHT', aka: ['первые символы', 'последние символы', 'начало строки', 'конец строки', 'ЛЕВСИМВ', 'ПРАВСИМВ', 'ведущие нули'],
    short: 'Берут несколько символов с начала или с конца строки',
    syntax: 'LEFT(строка, n)\nRIGHT(строка, n)',
    params: [['n', 'сколько символов. Больше длины строки — вернётся вся строка, меньше нуля — ошибка']],
    examples: [
      { h: 'Маска номера счёта', sql: `SELECT TOP (3) AccountNumber, LEFT(AccountNumber, 4) + '********' + RIGHT(AccountNumber, 4) AS Masked
FROM Accounts
ORDER BY AccountID;` },
      { h: 'Ведущие нули', sql: `SELECT BranchID, RIGHT('000' + CAST(BranchID AS varchar(3)), 3) AS Code
FROM Branches;` }
    ],
    tips: ['Для отбора «начинается с» пишите <code>LIKE \'124%\'</code>, а не <code>LEFT(AccountNumber, 3) = \'124\'</code>: с <code>LIKE</code> сервер сможет взять индекс.'],
    see: ['substring', 'charindex', 'like'], lesson: 'm05l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/left-transact-sql'
  },
  {
    id: 'substring', cat: 'functions', title: 'SUBSTRING', aka: ['часть строки', 'вырезать', 'ПСТР', 'с такого-то символа'],
    short: 'Вырезает часть строки: с какого символа и сколько',
    syntax: 'SUBSTRING(строка, начало, длина)',
    params: [
      ['начало', 'номер символа, счёт с единицы'],
      ['длина', 'сколько символов взять. Больше, чем осталось, — возьмёт до конца. Отрицательная — ошибка 537. В SQL Server 2025 её можно не указывать']
    ],
    examples: [
      { h: 'Имя почтового ящика и домен', sql: `SELECT TOP (4) Email,
    SUBSTRING(Email, 1, CHARINDEX('@', Email) - 1) AS Box,
    SUBSTRING(Email, CHARINDEX('@', Email) + 1, 100) AS Domain
FROM Clients
WHERE Email LIKE '%@%'
ORDER BY ClientID;` },
      { h: 'Код оператора', sql: `SELECT SUBSTRING(Phone, 5, 3) AS Code, COUNT(*) AS Clients
FROM Clients
WHERE Phone LIKE '+996%'
GROUP BY SUBSTRING(Phone, 5, 3)
ORDER BY Clients DESC;` }
    ],
    tips: ['Если разделителя в строке нет, <code>CHARINDEX</code> вернёт 0, длина станет −1, и запрос остановится. Отберите строки через <code>LIKE</code> или подстрахуйтесь: <code>NULLIF(CHARINDEX(\'@\', Email), 0)</code>.'],
    see: ['left-right', 'charindex', 'stuff', 'string-split'], lesson: 'm05l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/substring-transact-sql'
  },
  {
    id: 'charindex', cat: 'functions', title: 'CHARINDEX', aka: ['найти позицию', 'где находится символ', 'НАЙТИ', 'ПОИСК', 'содержит ли строка'],
    short: 'Номер символа, с которого начинается искомый текст; 0 — не найден',
    syntax: 'CHARINDEX(что_искать, где_искать [, с_какого_символа])',
    params: [
      ['что_искать', 'точный текст, без подстановочных знаков. До 8000 символов'],
      ['с_какого_символа', 'откуда начать. Помогает найти второе вхождение']
    ],
    body: '<p>Порядок параметров обратный привычному: сначала что, потом где. Большие и маленькие буквы различаются или нет — решает сортировка столбца.</p>',
    examples: [
      { h: 'Фамилия из полного имени', sql: `SELECT TOP (4) FullName, LEFT(FullName, CHARINDEX(N' ', FullName) - 1) AS LastName
FROM Employees
ORDER BY EmployeeID;` },
      { h: 'Второй пробел', sql: `SELECT TOP (4) FullName,
    SUBSTRING(FullName, CHARINDEX(N' ', FullName, CHARINDEX(N' ', FullName) + 1) + 1, 50) AS MiddleName
FROM Employees
ORDER BY EmployeeID;` }
    ],
    tips: ['Искать по шаблону (цифра, любая буква) умеет <code>PATINDEX</code>.', 'Для обычного «содержит» в <code>WHERE</code> понятнее <code>LIKE N\'%текст%\'</code>.'],
    see: ['patindex', 'substring', 'left-right', 'like'], lesson: 'm05l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/charindex-transact-sql'
  },
  {
    id: 'patindex', cat: 'functions', title: 'PATINDEX', aka: ['позиция по шаблону', 'найти первую цифру', 'поиск по шаблону'],
    short: 'Номер первого символа, который подходит под шаблон LIKE; 0 — не найден',
    syntax: "PATINDEX('%шаблон%', строка)",
    params: [['шаблон', 'те же знаки, что в <code>LIKE</code>: <code>%</code>, <code>_</code>, <code>[0-9]</code>, <code>[^0-9]</code>. Проценты по краям нужны, если текст может стоять в середине']],
    examples: [
      { h: 'Номер дома из адреса', sql: `SELECT Address, SUBSTRING(Address, PATINDEX(N'%[0-9]%', Address), 10) AS House
FROM Branches
WHERE Address LIKE N'%[0-9]%';` },
      { h: 'Найти лишний символ в сумме', sql: `SELECT RowID, RawAmount, PATINDEX('%[^0-9.]%', RawAmount) AS BadPos
FROM ImportRaw
WHERE PATINDEX('%[^0-9.]%', RawAmount) > 0;`, note: 'Показывает, на каком месте стоит то, что мешает превратить текст в число.' }
    ],
    tips: ['Шаблон без процентов совпадёт только с целой строкой: <code>PATINDEX(\'[0-9]\', Txt)</code> находит цифру, лишь если вся строка — одна цифра.'],
    see: ['charindex', 'like', 'regexp-like', 'try-cast'], lesson: 'm05l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/patindex-transact-sql'
  },
  {
    id: 'replace', cat: 'functions', title: 'REPLACE', aka: ['заменить текст', 'подставить', 'убрать символы'],
    short: 'Заменяет в строке один текст на другой',
    syntax: 'REPLACE(строка, что, на_что)',
    params: [
      ['на_что', 'пустая строка <code>\'\'</code> — просто удалить'],
      ['NULL', 'если любой параметр <code>NULL</code>, результат <code>NULL</code>'],
      ['длина', 'строка не <code>max</code>-типа обрежется на 8000 байт']
    ],
    body: '<p>Меняются все вхождения, а не только первое.</p>',
    examples: [
      { h: 'Сумма из файла с пробелами и запятой', sql: `SELECT RowID, RawAmount,
    TRY_CAST(REPLACE(REPLACE(RawAmount, ' ', ''), ',', '.') AS decimal(12, 2)) AS Amount
FROM ImportRaw
WHERE RowID <= 12;`, note: 'Вложенные REPLACE читаются изнутри: сначала убрали пробелы, потом запятую заменили точкой.' },
      { h: 'Сколько раз встречается символ', sql: `SELECT TOP (3) Phone, LEN(Phone) - LEN(REPLACE(Phone, '9', '')) AS Nines
FROM Clients
ORDER BY Nines DESC, ClientID;` }
    ],
    tips: ['Много одиночных символов сразу удобнее менять через <code>TRANSLATE</code>.'],
    see: ['translate', 'stuff', 'regexp-replace', 'trim'], lesson: 'm05l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/replace-transact-sql'
  },
  {
    id: 'translate', cat: 'functions', title: 'TRANSLATE', aka: ['заменить несколько символов', 'посимвольная замена'],
    short: 'Меняет сразу несколько символов: первый на первый, второй на второй',
    syntax: 'TRANSLATE(строка, какие_символы, на_какие)',
    params: [
      ['какие_символы, на_какие', 'строки одинаковой длины. Разная длина — ошибка 9828'],
      ['NULL', 'любой параметр <code>NULL</code> — результат <code>NULL</code>']
    ],
    body: '<p>Удалять символы не умеет, только менять один на один. Чтобы удалить, замените лишнее на пробелы, а потом уберите пробелы через <code>REPLACE</code>.</p>',
    examples: [
      { h: 'Телефон без скобок, пробелов и дефисов', sql: `SELECT RowID, RawPhone,
    REPLACE(TRANSLATE(RawPhone, '()-', '   '), ' ', '') AS Phone
FROM ImportRaw
WHERE RawPhone LIKE '%[() -]%';` },
      { h: 'Одинаковые буквы двух алфавитов', sql: `SELECT TRANSLATE(N'01КG123ABC', N'АВСЕНКМОРТХ', N'ABCEHKMOPTX') AS PlateNumber;`, note: 'Русские А, В, С превратились в латинские. Полезно для номеров машин и документов.' }
    ],
    see: ['replace', 'regexp-replace'], lesson: 'm15l3', since: '2017',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/translate-transact-sql'
  },
  {
    id: 'stuff', cat: 'functions', title: 'STUFF', aka: ['вставить в середину', 'заменить по позиции'],
    short: 'Вырезает кусок строки по номеру символа и вставляет на его место другой',
    syntax: 'STUFF(строка, начало, сколько_вырезать, что_вставить)',
    params: [
      ['сколько_вырезать', '0 — ничего не вырезать, только вставить'],
      ['NULL', 'если <code>начало</code> меньше 1 или больше длины строки, вернётся <code>NULL</code>']
    ],
    examples: [
      { h: 'Скрыть середину номера', sql: `SELECT TOP (3) AccountNumber, STUFF(AccountNumber, 5, 8, '********') AS Masked
FROM Accounts
ORDER BY AccountID;` },
      { h: 'Вставить, ничего не удаляя', sql: `SELECT STUFF('20260315', 5, 0, '-') AS Step1, STUFF(STUFF('20260315', 7, 0, '-'), 5, 0, '-') AS Step2;` }
    ],
    tips: ['В старых запросах <code>STUFF(… FOR XML PATH(\'\'))</code> — это склейка строк через запятую. С SQL Server 2017 её заменяет <code>STRING_AGG</code>.'],
    see: ['replace', 'substring', 'string-agg'], lesson: 'm05l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/stuff-transact-sql'
  },
  {
    id: 'concat', cat: 'functions', title: 'CONCAT', aka: ['склеить', 'сцепить', 'соединить строки'],
    short: 'Склеивает значения в одну строку; NULL считает пустой строкой',
    syntax: 'CONCAT(значение1, значение2 [, …])',
    params: [
      ['значения', 'от 2 до 254, любых типов: числа и даты переводятся в текст сами'],
      ['результат', 'обычно до 8000 байт. Длиннее — если среди значений есть <code>nvarchar(max)</code>']
    ],
    examples: [
      { h: 'Полное имя', sql: `SELECT TOP (6) CONCAT(LastName, N' ', FirstName, N' ' + MiddleName) AS FullName
FROM Clients
ORDER BY ClientID;`, note: 'Плюс внутри нужен нарочно: у клиента без отчества N\' \' + NULL даст NULL, и лишнего пробела не будет.' },
      { h: 'Текст с числами и датой', sql: `SELECT TOP (3)
    CONCAT(N'Кредит № ', LoanID, N' от ', FORMAT(IssueDate, 'dd.MM.yyyy'), N', ', Amount, N' сом') AS Txt
FROM Loans
ORDER BY LoanID;` }
    ],
    tips: ['Разделитель между всеми частями — это <code>CONCAT_WS</code>.', 'Внутри группы строк склеивает <code>STRING_AGG</code>.'],
    see: ['concat-ws', 'concat-operator', 'string-agg'], lesson: 'm05l3', since: '2012',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/concat-transact-sql'
  },
  {
    id: 'concat-ws', cat: 'functions', title: 'CONCAT_WS', aka: ['склеить через запятую', 'с разделителем', 'ОБЪЕДИНИТЬ'],
    short: 'Склеивает значения через разделитель и пропускает NULL',
    syntax: "CONCAT_WS('разделитель', значение1, значение2 [, …])",
    params: [
      ['разделитель', 'ставится между частями, но не после последней'],
      ['NULL', 'пропускается вместе со своим разделителем. Пустая строка <code>\'\'</code> — нет']
    ],
    examples: [
      { h: 'Контакты одной строкой', sql: `SELECT TOP (4) LastName, CONCAT_WS(N'; ', City, Phone, Email) AS Contacts
FROM Clients
ORDER BY ClientID;` },
      { h: 'Пустые строки через NULLIF', sql: `SELECT CONCAT_WS(', ', 'a', '', 'b') AS WithEmpty, CONCAT_WS(', ', 'a', NULLIF('', ''), 'b') AS Clean;` }
    ],
    tips: ['Одни <code>NULL</code> на входе дают пустую строку, а не <code>NULL</code>.', 'До SQL Server 2017: <code>STUFF(CONCAT(N\', \' + a, N\', \' + b), 1, 2, N\'\')</code>.'],
    see: ['concat', 'string-agg', 'nullif'], lesson: 'm05l3', since: '2017',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/concat-ws-transact-sql'
  },
  {
    id: 'string-agg', cat: 'functions', title: 'STRING_AGG', aka: ['список через запятую', 'собрать строки группы', 'склеить значения группы', 'GROUP_CONCAT', 'LISTAGG'],
    short: 'Собирает значения группы в одну строку через разделитель',
    syntax: "STRING_AGG(выражение, 'разделитель')\n    [WITHIN GROUP (ORDER BY столбец [ASC | DESC])]",
    params: [
      ['WITHIN GROUP (ORDER BY …)', 'порядок внутри списка. Без него порядок случайный'],
      ['NULL', 'пропускается. Чтобы он был виден, оберните: <code>ISNULL(Email, N\'нет\')</code>'],
      ['результат', 'до 8000 байт (4000 символов <code>nvarchar</code>). Длиннее — ошибка 9829. Помогает <code>CAST(столбец AS nvarchar(max))</code>']
    ],
    examples: [
      { h: 'Филиалы по городам', sql: `SELECT City, COUNT(*) AS Cnt,
    STRING_AGG(BranchName, N', ') WITHIN GROUP (ORDER BY BranchName) AS Branches
FROM Branches
GROUP BY City
ORDER BY Cnt DESC, City;` },
      { h: 'Валюты клиента без повторов', sql: `SELECT d.ClientID, STRING_AGG(d.Currency, ', ') WITHIN GROUP (ORDER BY d.Currency) AS Currencies
FROM (SELECT DISTINCT ClientID, Currency FROM Accounts) d
GROUP BY d.ClientID
HAVING COUNT(*) >= 3
ORDER BY d.ClientID;`, note: 'DISTINCT внутри STRING_AGG писать нельзя, повторы убирают заранее.' }
    ],
    tips: ['До SQL Server 2017 то же делали через <code>STUFF((SELECT … FOR XML PATH(\'\')), 1, 2, \'\')</code>.', 'Обратное действие — <code>STRING_SPLIT</code>.'],
    see: ['string-split', 'concat-ws', 'stuff', 'group-by'], lesson: 'm05l3', since: '2017',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/string-agg-transact-sql'
  },
  {
    id: 'string-split', cat: 'functions', title: 'STRING_SPLIT', aka: ['разбить строку', 'разделить по запятой', 'список в строки', 'split'],
    short: 'Разрезает строку по разделителю: каждая часть — отдельная строка таблицы',
    syntax: "SELECT value [, ordinal]\nFROM STRING_SPLIT(строка, 'разделитель' [, 1])",
    params: [
      ['разделитель', 'ровно один символ'],
      ['1', 'добавить столбец <code>ordinal</code> — номер части с единицы. С SQL Server 2022'],
      ['value', 'имя столбца с частью строки'],
      ['NULL', 'из пустого значения получится ноль строк']
    ],
    body: '<p>Табличная функция: стоит в <code>FROM</code>, для каждой строки таблицы — в <code>CROSS APPLY</code>. Нужен уровень совместимости базы не ниже 130.</p>',
    examples: [
      { h: 'Список номеров из программы', sql: `DECLARE @ids varchar(200) = '1001,1003,1006';
SELECT AccountID, Currency, Balance
FROM Accounts
WHERE AccountID IN (SELECT CAST(value AS int) FROM STRING_SPLIT(@ids, ','));` },
      { h: 'Части имени с номерами', sql: `SELECT e.EmployeeID, s.ordinal, s.value
FROM Employees e
CROSS APPLY STRING_SPLIT(e.FullName, N' ', 1) s
WHERE e.EmployeeID IN (1, 2)
ORDER BY e.EmployeeID, s.ordinal;` }
    ],
    tips: ['Без <code>ordinal</code> порядок частей не гарантирован.', 'Между двумя запятыми подряд получится пустая строка. Уберите её: <code>WHERE value &lt;&gt; \'\'</code>.', 'Разделитель из нескольких символов сначала замените на один: <code>REPLACE(Txt, \', \', \',\')</code>.'],
    see: ['string-agg', 'apply', 'regexp-matches'], lesson: 'm26l3', since: '2016',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/string-split-transact-sql'
  },
  {
    id: 'replicate', cat: 'functions', title: 'REPLICATE, SPACE', aka: ['повторить символ', 'пробелы', 'дополнить нулями', 'ПОВТОР', 'диаграмма в тексте'],
    short: 'Повторяют строку или пробел заданное число раз',
    syntax: 'REPLICATE(строка, сколько_раз)\nSPACE(сколько_пробелов)',
    params: [
      ['сколько_раз', 'отрицательное число даёт <code>NULL</code>'],
      ['длина', '<code>REPLICATE</code> обрезает результат на 8000 байт, если строка не <code>max</code>-типа. <code>SPACE</code> — не больше 8000 пробелов']
    ],
    examples: [
      { h: 'Диаграмма прямо в результате', sql: `SELECT Currency, COUNT(*) AS Cnt, REPLICATE(N'█', COUNT(*) / 10) AS Bar
FROM Accounts
GROUP BY Currency
ORDER BY Cnt DESC;` },
      { h: 'Дополнить нулями до 8 знаков', sql: `SELECT TOP (3) LoanID, REPLICATE('0', 8 - LEN(LoanID)) + CAST(LoanID AS varchar(8)) AS Code
FROM Loans
ORDER BY LoanID;` }
    ],
    tips: ['Для чисел с ведущими нулями короче <code>FORMAT(x, \'D8\')</code>, а быстрее — <code>RIGHT(\'00000000\' + …, 8)</code>.'],
    see: ['left-right', 'format', 'str'], lesson: 'm05l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/replicate-transact-sql'
  },
  {
    id: 'reverse', cat: 'functions', title: 'REVERSE', aka: ['задом наперёд', 'перевернуть строку', 'последнее вхождение'],
    short: 'Переворачивает строку задом наперёд',
    syntax: 'REVERSE(строка)',
    body: '<p>Сам по себе нужен редко. Главное применение — найти последнее вхождение символа: переворачивают строку и ищут первое.</p>',
    examples: [
      { h: 'Последнее слово', sql: `SELECT Address, RIGHT(Address, CHARINDEX(N' ', REVERSE(Address)) - 1) AS LastWord
FROM Branches
ORDER BY BranchID;` },
      { h: 'Расширение файла', sql: `SELECT v.FileName, RIGHT(v.FileName, CHARINDEX('.', REVERSE(v.FileName)) - 1) AS Ext
FROM (VALUES ('report.2026.xlsx'), ('scan.pdf')) v(FileName);` }
    ],
    see: ['charindex', 'left-right'], lesson: 'm05l2',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/reverse-transact-sql'
  },
  {
    id: 'ascii-char', cat: 'functions', title: 'ASCII, CHAR, UNICODE, NCHAR', aka: ['код символа', 'перевод строки', 'табуляция', 'символ по коду', 'UNISTR', 'невидимый символ', 'КОДСИМВ'],
    short: 'Код символа по символу и символ по коду',
    syntax: `ASCII(символ)     CHAR(код)       -- 0–255, кодовая страница базы
UNICODE(символ)   NCHAR(код)      -- любой символ Юникода
UNISTR(N'\\0416')                 -- SQL Server 2025: коды прямо в строке`,
    params: [
      ['CHAR(9), CHAR(10), CHAR(13)', 'табуляция, перевод строки, возврат каретки. Конец строки в Windows — <code>CHAR(13) + CHAR(10)</code>'],
      ['NCHAR(160)', 'неразрывный пробел: выглядит как обычный, но <code>TRIM</code> его не видит'],
      ['строка из нескольких символов', '<code>ASCII</code> и <code>UNICODE</code> возьмут первый']
    ],
    examples: [
      { h: 'Кыргызские буквы', sql: `SELECT UNICODE(N'Ө') AS CodeO, UNICODE(N'Ү') AS CodeU, NCHAR(1256) AS O, NCHAR(1198) AS U,
    NCHAR(1186) AS Ng;` },
      { h: 'Чем отличаются две одинаковые буквы', sql: `SELECT v.Ch, UNICODE(v.Ch) AS Code
FROM (VALUES (N'C'), (N'С'), (N'O'), (N'О')) v(Ch);`, note: 'Латинская C — 67, русская С — 1057. На глаз не отличить, а соединение по такому полю не сработает.' }
    ],
    tips: ['Строка выглядит правильной, но не совпадает? Посмотрите код каждого символа: <code>UNICODE(SUBSTRING(Txt, 5, 1))</code>.'],
    see: ['trim', 'translate', 'nvarchar'], lesson: 'm05l3',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/nchar-transact-sql'
  },
  {
    id: 'format', cat: 'functions', title: 'FORMAT', aka: ['формат числа', 'формат даты', 'разделитель тысяч', 'дата по-русски', 'название месяца', 'ТЕКСТ'],
    short: 'Превращает число или дату в текст нужного вида, с учётом языка',
    syntax: "FORMAT(значение, 'формат' [, 'язык'])",
    params: [
      ["'dd.MM.yyyy'", 'день, месяц, год. <code>MM</code> — месяц, <code>mm</code> — минуты, <code>HH</code> — часы от 0 до 23'],
      ["'MMMM yyyy'", 'название месяца. По-русски — с языком <code>\'ru-RU\'</code>'],
      ["'N2'", 'число с разделителями тысяч и двумя знаками'],
      ["'0.0', '#,##0.00'", 'свой шаблон: <code>0</code> — цифра обязательна, <code>#</code> — если есть'],
      ["'P1'", 'проценты: число умножится на 100'],
      ["'D6'", 'целое с ведущими нулями']
    ],
    body: '<p>Возвращает <code>nvarchar</code> — это уже текст, складывать его нельзя, а сортируется он как текст. Неверный формат даёт <code>NULL</code>, неизвестный язык — ошибку 9818.</p>',
    examples: [
      { h: 'Дата и сумма для отчёта', sql: `SELECT TOP (4) FORMAT(IssueDate, 'dd.MM.yyyy') AS Issued,
    FORMAT(IssueDate, 'MMMM yyyy', 'ru-RU') AS MonthName,
    FORMAT(Amount, 'N2', 'ru-RU') AS AmountText
FROM Loans
ORDER BY Amount DESC, LoanID;` },
      { h: 'Числа', sql: `SELECT FORMAT(1234567.891, '#,##0.00', 'en-US') AS Usa, FORMAT(1234567.891, 'N0', 'ru-RU') AS Rus,
    FORMAT(42, 'D6') AS Zeros;` }
    ],
    tips: ['Медленная: на сотнях тысяч строк <code>CONVERT(varchar(10), D, 104)</code> быстрее в десятки раз. Оформление лучше оставить отчёту или Excel.', 'Не называйте результат именем исходного столбца: <code>FORMAT(Amount, …) AS Amount … ORDER BY Amount</code> отсортирует текст, и 97 000 окажется больше, чем 7 700 000.', 'Не группируйте по <code>FORMAT(D, \'yyyy-MM\')</code> — берите <code>DATETRUNC</code> или <code>YEAR</code> и <code>MONTH</code>.'],
    see: ['convert', 'cast', 'datename', 'str'], lesson: 'm06l3', since: '2012',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/format-transact-sql'
  },
  {
    id: 'str', cat: 'functions', title: 'STR', aka: ['число в текст с выравниванием'],
    short: 'Превращает число в текст заданной длины, прижатый вправо',
    syntax: 'STR(число [, длина [, знаков_после_запятой]])',
    params: [
      ['длина', 'вся длина вместе с точкой и минусом, по умолчанию 10'],
      ['знаков', 'после точки, по умолчанию 0: число округлится до целого'],
      ['не помещается', 'вернутся звёздочки <code>*****</code>']
    ],
    body: '<p>Нужна для старых файлов с фиксированной шириной полей. В остальных случаях берите <code>CAST</code>, <code>CONVERT</code> или <code>FORMAT</code>. Число сначала переводится во <code>float</code>, поэтому для точных сумм длиннее 15 цифр не годится.</p>',
    examples: [
      { h: 'Колонка фиксированной ширины', sql: `SELECT TOP (4) STR(LoanID, 8) + STR(Amount, 14, 2) AS FileLine
FROM Loans
ORDER BY LoanID;` },
      { h: 'Не поместилось', sql: `SELECT STR(1234567, 5) AS TooShort, STR(3.14159, 6, 2) AS Pi;` }
    ],
    see: ['format', 'cast', 'replicate'], lesson: 'm05l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/str-transact-sql'
  },
  {
    id: 'quotename', cat: 'functions', title: 'QUOTENAME', aka: ['обернуть имя в скобки', 'защита от инъекции', 'имя для динамического SQL'],
    short: 'Берёт имя в квадратные скобки и удваивает опасные символы внутри',
    syntax: "QUOTENAME('имя' [, 'символ'])",
    params: [
      ['имя', 'до 128 символов. Длиннее — вернётся <code>NULL</code>'],
      ['символ', 'чем окружить: <code>[</code> (по умолчанию), <code>\'</code>, <code>"</code>, <code>(</code>, <code>&lt;</code>, <code>{</code> или обратный апостроф']
    ],
    examples: [
      { h: 'Столбцы для PIVOT', sql: `SELECT STRING_AGG(QUOTENAME(Currency), ', ') WITHIN GROUP (ORDER BY Currency) AS Cols
FROM (SELECT DISTINCT Currency FROM Accounts) d;` },
      { h: 'Скобка внутри имени', sql: `SELECT QUOTENAME(N'Order Items') AS Usual, QUOTENAME(N'a]; DROP TABLE t --') AS Safe;`, note: 'Скобка удвоилась, поэтому «выйти» из имени и дописать команду не получится.' }
    ],
    tips: ['Имя таблицы или столбца в динамическом SQL — только через <code>QUOTENAME</code>, а значения — только параметрами <code>sp_executesql</code>.'],
    see: ['identifiers', 'pivot', 'parsename'], lesson: 'm21l4',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/quotename-transact-sql'
  },
  {
    id: 'parsename', cat: 'functions', title: 'PARSENAME', aka: ['часть имени объекта', 'разобрать по точкам', 'IP-адрес'],
    short: 'Возвращает часть имени, разделённого точками',
    syntax: "PARSENAME('сервер.база.схема.объект', номер_части)",
    params: [
      ['1', 'объект — последняя часть'],
      ['2', 'схема'],
      ['3', 'база'],
      ['4', 'сервер — первая часть'],
      ['больше четырёх частей', 'вернётся <code>NULL</code>']
    ],
    body: '<p>Не проверяет, есть ли такой объект, — просто режет строку. Поэтому её берут и для других строк с точками, где частей не больше четырёх: IP-адрес, номер версии.</p>',
    examples: [
      { h: 'Имя и IP-адрес', sql: `SELECT PARSENAME('Bank.dbo.Clients', 1) AS Obj, PARSENAME('Bank.dbo.Clients', 2) AS Sch,
    PARSENAME('192.168.10.25', 1) AS LastByte;` },
      { h: 'Правильная сортировка IP-адресов', sql: `SELECT v.Ip
FROM (VALUES ('10.0.0.9'), ('10.0.0.10'), ('9.1.1.1')) v(Ip)
ORDER BY CAST(PARSENAME(v.Ip, 4) AS int), CAST(PARSENAME(v.Ip, 3) AS int),
    CAST(PARSENAME(v.Ip, 2) AS int), CAST(PARSENAME(v.Ip, 1) AS int);`, note: 'Как текст «10.0.0.10» встал бы раньше «10.0.0.9».' }
    ],
    see: ['string-split', 'object-id', 'quotename'], lesson: 'm15l1',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/parsename-transact-sql'
  },
  {
    id: 'soundex', cat: 'functions', title: 'SOUNDEX, DIFFERENCE', aka: ['похожие по звучанию', 'фонетический поиск', 'созвучие'],
    short: 'Сравнивают английские слова по звучанию',
    syntax: 'SOUNDEX(слово)              -- код из буквы и трёх цифр\nDIFFERENCE(слово1, слово2)  -- 0…4: чем больше, тем похожее',
    body: '<p>Рассчитаны на английский. Для русских и кыргызских слов код получится бесполезным: сначала переведите имя в латиницу или возьмите функции нечёткого сравнения из SQL Server 2025.</p>',
    examples: [
      { h: 'Разное написание одного имени', sql: `SELECT SOUNDEX('Smith') AS Code1, SOUNDEX('Smythe') AS Code2, DIFFERENCE('Smith', 'Smythe') AS Diff;` }
    ],
    see: ['edit-distance', 'like'],
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/soundex-transact-sql'
  },
  {
    id: 'edit-distance', cat: 'functions', title: 'EDIT_DISTANCE, JARO_WINKLER_SIMILARITY', aka: ['нечёткое сравнение', 'опечатки', 'похожие строки', 'расстояние Левенштейна', 'EDIT_DISTANCE_SIMILARITY', 'JARO_WINKLER_DISTANCE', 'дубликаты клиентов'],
    short: 'Измеряют, насколько две строки похожи: поиск опечаток и повторов',
    syntax: `EDIT_DISTANCE(строка1, строка2 [, предел])
EDIT_DISTANCE_SIMILARITY(строка1, строка2)
JARO_WINKLER_DISTANCE(строка1, строка2)
JARO_WINKLER_SIMILARITY(строка1, строка2)`,
    params: [
      ['EDIT_DISTANCE', 'сколько букв надо вставить, удалить, заменить или поменять местами. 0 — строки одинаковы'],
      ['EDIT_DISTANCE_SIMILARITY', 'то же в процентах: 100 — одинаковы'],
      ['JARO_WINKLER_DISTANCE', 'от 0 (одинаковы) до 1. Больше ценит совпадение начала слова'],
      ['JARO_WINKLER_SIMILARITY', 'то же в процентах: 100 — одинаковы']
    ],
    body: '<p>Есть только в SQL Server 2025. До накопительного обновления CU11 функции считались предварительными: нужен параметр базы <code>PREVIEW_FEATURES = ON</code>. Строки <code>max</code>-типов не принимают.</p>',
    examples: [
      { h: 'Опечатка в фамилии', sql: `SELECT v.A, v.B, EDIT_DISTANCE(v.A, v.B) AS Edits, EDIT_DISTANCE_SIMILARITY(v.A, v.B) AS Pct,
    JARO_WINKLER_SIMILARITY(v.A, v.B) AS Jw
FROM (VALUES (N'Токтогулов', N'Токтогулв'), (N'Асанов', N'Асанова'), (N'Ким', N'Цой')) v(A, B);` },
      { h: 'Кого из справочника имели в виду', sql: `SELECT TOP (3) d.City, EDIT_DISTANCE(d.City, N'Джалалабат') AS Edits
FROM (SELECT DISTINCT City FROM Branches) d
ORDER BY Edits, d.City;` }
    ],
    tips: ['Сравнение «все со всеми» на ста тысячах клиентов — это пять миллиардов пар. Сначала сузьте круг: одинаковая дата рождения или первые две буквы.'],
    see: ['soundex', 'like', 'regexp-like'], since: '2025',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/edit-distance-transact-sql'
  },
  {
    id: 'regexp-like', cat: 'functions', title: 'REGEXP_LIKE, REGEXP_COUNT, REGEXP_INSTR', aka: ['регулярные выражения', 'регулярка', 'regex', 'проверить формат'],
    short: 'Проверяют строку регулярным выражением, считают совпадения и находят их место',
    syntax: `WHERE REGEXP_LIKE(строка, 'шаблон' [, 'флаги'])
REGEXP_COUNT(строка, 'шаблон' [, начало [, 'флаги']])
REGEXP_INSTR(строка, 'шаблон' [, начало [, номер [, 0 | 1 [, 'флаги' [, группа]]]]])`,
    params: [
      ['^  $', 'начало и конец строки'],
      ['[0-9], \\d', 'цифра'],
      ['+  *  ?', 'один и больше, ноль и больше, ноль или один'],
      ['{9}, {2,4}', 'ровно девять, от двух до четырёх'],
      ['(а|б)', 'одно из двух'],
      ['флаги', '<code>i</code> — без учёта регистра, <code>c</code> — с учётом (по умолчанию), <code>m</code> — много строк, <code>s</code> — точка совпадает и с переводом строки']
    ],
    body: '<p><code>REGEXP_LIKE</code> — это условие: его место в <code>WHERE</code>, <code>ON</code>, <code>CASE WHEN</code>. Для него нужен уровень совместимости базы 170, остальным функциям — любой.</p>',
    examples: [
      { h: 'Телефоны в правильном виде', sql: `SELECT RowID, RawPhone
FROM ImportRaw
WHERE REGEXP_LIKE(RawPhone, '^\\+996[0-9]{9}$');` },
      { h: 'Сколько чисел в строке и где первое', sql: `SELECT Address, REGEXP_COUNT(Address, '[0-9]+') AS Numbers, REGEXP_INSTR(Address, '[0-9]') AS FirstAt
FROM Branches
ORDER BY BranchID;` }
    ],
    tips: ['Регулярное выражение читает все строки таблицы. Сначала отберите лишнее обычными условиями.', 'До SQL Server 2025 обходились <code>LIKE</code> и <code>PATINDEX</code>.'],
    see: ['regexp-replace', 'regexp-matches', 'like', 'patindex'], since: '2025',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/regexp-like-transact-sql'
  },
  {
    id: 'regexp-replace', cat: 'functions', title: 'REGEXP_REPLACE, REGEXP_SUBSTR', aka: ['замена по регулярному выражению', 'вырезать по шаблону', 'оставить только цифры'],
    short: 'Заменяют или вырезают то, что подошло под регулярное выражение',
    syntax: `REGEXP_REPLACE(строка, 'шаблон' [, 'замена' [, начало [, номер [, 'флаги']]]])
REGEXP_SUBSTR(строка, 'шаблон' [, начало [, номер [, 'флаги' [, группа]]]])`,
    params: [
      ['замена', 'по умолчанию пустая строка, то есть удалить. <code>\\1</code>, <code>\\2</code> — то, что попало в первую и вторую скобки'],
      ['номер', 'какое по счёту совпадение. У замены 0 — все'],
      ['группа', 'номер скобок, содержимое которых вернуть']
    ],
    examples: [
      { h: 'Оставить только цифры', sql: `SELECT RowID, RawPhone, REGEXP_REPLACE(RawPhone, '[^0-9]') AS Digits
FROM ImportRaw
WHERE RawPhone IS NOT NULL AND RowID <= 11;` },
      { h: 'Переставить части даты', sql: `SELECT REGEXP_REPLACE('15.03.2026', '(\\d{2})\\.(\\d{2})\\.(\\d{4})', '\\3-\\2-\\1') AS IsoDate,
    REGEXP_SUBSTR(N'договор № 7015 от 2 марта', '[0-9]+') AS FirstNumber;` }
    ],
    tips: ['В шаблоне перед точкой и скобкой нужна обратная черта: точка сама по себе значит «любой символ».', 'До SQL Server 2025 цифры из строки доставали вложенными <code>REPLACE</code> или циклом.'],
    see: ['regexp-like', 'replace', 'translate'], since: '2025',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/regexp-replace-transact-sql'
  },
  {
    id: 'regexp-matches', cat: 'functions', title: 'REGEXP_MATCHES, REGEXP_SPLIT_TO_TABLE', aka: ['все совпадения', 'разрезать по регулярному выражению', 'разделитель из нескольких символов'],
    short: 'Табличные функции: все совпадения шаблона или части строки между ними',
    syntax: `FROM REGEXP_MATCHES(строка, 'шаблон' [, 'флаги'])
FROM REGEXP_SPLIT_TO_TABLE(строка, 'шаблон' [, 'флаги'])`,
    params: [
      ['REGEXP_MATCHES', 'столбцы <code>match_id</code>, <code>start_position</code>, <code>end_position</code>, <code>match_value</code> и <code>substring_matches</code> (группы в виде JSON)'],
      ['REGEXP_SPLIT_TO_TABLE', 'столбцы <code>value</code> и <code>ordinal</code>']
    ],
    body: '<p>Нужен уровень совместимости базы 170.</p>',
    examples: [
      { h: 'Все числа из текста', sql: `SELECT match_id, match_value
FROM REGEXP_MATCHES(N'оплата по договорам 7001, 7015 и 7122', '[0-9]+');` },
      { h: 'Разные разделители сразу', sql: `SELECT ordinal, value
FROM REGEXP_SPLIT_TO_TABLE(N'Ош, Талас;Нарын / Каракол', '\\s*[,;/]\\s*');` }
    ],
    see: ['string-split', 'regexp-like', 'apply'], since: '2025',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/regexp-matches-transact-sql'
  },
  {
    id: 'string-escape', cat: 'functions', title: 'STRING_ESCAPE', aka: ['экранировать', 'JSON вручную'],
    short: 'Экранирует спецсимволы, чтобы строку можно было вставить в JSON',
    syntax: "STRING_ESCAPE(текст, 'json')",
    params: [["'json'", 'единственный поддерживаемый вид. Кавычка, обратная черта и переводы строк получат <code>\\</code> перед собой']],
    body: '<p>Нужен, если JSON собирают руками. <code>FOR JSON</code> и <code>JSON_OBJECT</code> экранируют сами.</p>',
    examples: [
      { h: 'Кавычки в названии', sql: `SELECT STRING_ESCAPE(N'ОсОО "Ак-Жол"', 'json') AS Escaped;` },
      { h: 'Перевод строки и обратная черта', sql: `SELECT STRING_ESCAPE(N'C:\\Отчёты' + CHAR(10) + N'Март', 'json') AS Escaped;` }
    ],
    see: ['quotename', 'replace'], lesson: 'm26l2', since: '2016',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/string-escape-transact-sql'
  },
  {
    id: 'base64', cat: 'functions', title: 'BASE64_ENCODE, BASE64_DECODE', aka: ['кодировать base64', 'двоичные данные в текст'],
    short: 'Переводят двоичные данные в текст Base64 и обратно',
    syntax: 'BASE64_ENCODE(двоичные_данные [, url_безопасно])\nBASE64_DECODE(текст)',
    params: [
      ['url_безопасно', '1 — заменить <code>+</code> и <code>/</code> на <code>-</code> и <code>_</code> и убрать знаки <code>=</code>: для адресов страниц']
    ],
    body: '<p>Base64 — не шифрование: раскодировать текст может любой. Его берут, чтобы передать файл или картинку там, где разрешён только текст. До SQL Server 2025 то же делали через XML: <code>CAST(\'\' AS xml).value(\'xs:base64Binary(…)\', …)</code>.</p>',
    examples: [
      { h: 'Туда и обратно', sql: `SELECT BASE64_ENCODE(CAST(N'Бишкек' AS varbinary(50))) AS Encoded,
    CAST(BASE64_DECODE('EQQ4BEgEOgQ1BDoE') AS nvarchar(50)) AS Decoded;` },
      { h: 'Короткий код для ссылки', sql: `SELECT BASE64_ENCODE(HASHBYTES('MD5', 'client-15'), 1) AS UrlToken;` }
    ],
    see: ['hashbytes', 'varbinary', 'convert'], since: '2025',
    link: 'https://learn.microsoft.com/ru-ru/sql/t-sql/functions/base64-encode-transact-sql'
  }
]);
