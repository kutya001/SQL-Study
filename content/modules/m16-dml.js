/* Модуль 16. Изменение данных: INSERT, UPDATE, DELETE */
COURSE.addModule({
  id: 'm16', num: 16, part: 'dev',
  title: 'Изменение данных: INSERT, UPDATE, DELETE',
  short: 'Добавить, исправить и удалить строки — и сделать это так, чтобы не задеть лишнего.',
  goal: '<p>До сих пор вы только читали данные. В этом модуле впервые будете их менять: добавлять строки, исправлять значения, удалять лишнее. Все примеры и задачи работают на копии базы, поэтому сломать ничего нельзя. Заодно появится привычка, которая спасает на работе: сначала <code>SELECT</code> с тем же <code>WHERE</code>, потом изменение.</p>',
  read: [
    ['Документация Microsoft: INSERT', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/insert-transact-sql'],
    ['Документация Microsoft: UPDATE', 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/update-transact-sql'],
    ['Документация Microsoft: DELETE', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/delete-transact-sql'],
    ['Документация Microsoft: TRUNCATE TABLE', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/truncate-table-transact-sql'],
    ['Документация Microsoft: предложение OUTPUT', 'https://learn.microsoft.com/ru-ru/sql/t-sql/queries/output-clause-transact-sql']
  ],
  lessons: [
    /* ==================== Урок 1 ==================== */
    {
      id: 'm16l1', title: 'INSERT: добавить строки', minutes: 15,
      steps: [
        {
          t: 'text', title: 'Здесь можно ломать',
          html: '<p>Банк открыл филиал, клиент подал заявку, кассир принял платёж — в базе появляется новая строка. Для этого есть три команды изменения данных:</p>' +
            '<table><tr><th>Команда</th><th>Что делает</th></tr>' +
            '<tr><td><code>INSERT</code></td><td>добавляет строки</td></tr>' +
            '<tr><td><code>UPDATE</code></td><td>исправляет значения в строках, которые уже есть</td></tr>' +
            '<tr><td><code>DELETE</code></td><td>удаляет строки</td></tr></table>' +
            '<p>Бояться не нужно. Каждый пример и каждая задача выполняются на <b>свежей копии базы</b>. Нажали «Выполнить» ещё раз — всё началось сначала. Что стало с базой, видно на вкладке <b>«Что изменилось»</b> под запросом.</p>' +
            '<div class="note"><b>На рабочем сервере иначе</b>Там копии нет: команда выполнилась — данные уже другие, и кнопки «Отменить» не будет. Поэтому последний урок модуля — о том, как менять данные спокойно.</div>'
        },
        {
          t: 'example', title: 'Новый филиал', write: true,
          sql: "INSERT INTO Branches (BranchID, BranchName, City, Address, OpenDate)\nVALUES (9, N'Токмокский филиал', N'Токмок', N'ул. Ленина, 5', '20261101');\n\nSELECT * FROM Branches;",
          after: '<p>Филиалов стало девять. В первых скобках написано, <b>куда</b> кладём, во вторых — <b>что</b> кладём: первое значение идёт в первый столбец списка, второе — во второй.</p>' +
            '<p>Поменяйте <code>9</code> на <code>8</code> и выполните снова. Сервер откажет: филиал с таким номером уже есть.</p>'
        },
        {
          t: 'text', title: 'Правила команды',
          html: '<pre class="sql">INSERT INTO таблица (столбец1, столбец2, …)\nVALUES (значение1, значение2, …);</pre>' +
            '<ul><li>Столбцы можно перечислить в любом порядке. Значения должны идти в том же порядке, что и столбцы.</li>' +
            '<li>Русский текст пишем с <code>N</code>: <code>N\'Ош\'</code>. Дату — строкой <code>\'20261101\'</code>. Числа — без кавычек, дробную часть — через точку.</li>' +
            '<li>Столбец, который вы не назвали, получит <b>значение по умолчанию</b>, если оно задано в таблице. Если не задано — <code>NULL</code>. Если и <code>NULL</code> там запрещён, команда закончится ошибкой 515.</li></ul>' +
            '<div class="warn"><b>Список столбцов пишите всегда</b>Команда <code>INSERT INTO Branches VALUES (…)</code> тоже работает: значения ложатся по порядку столбцов таблицы. Но стоит кому-то добавить в таблицу столбец — и ваш скрипт сломается. А если таблицу пересоздадут с другим порядком столбцов, ошибки может и не быть: данные просто лягут не туда.</div>'
        },
        {
          t: 'example', title: 'Несколько строк одной командой', write: true,
          html: '<p>Утром 2 ноября пришли новые курсы валют. Три строки — одна команда:</p>',
          sql: "INSERT INTO CurrencyRates (RateDate, Currency, Rate)\nVALUES ('20261102', 'USD', 87.0500),\n       ('20261102', 'EUR', 97.8000),\n       ('20261102', 'RUB', 1.0980);\n\nSELECT * FROM CurrencyRates WHERE RateDate >= '20261030';",
          after: '<p>Каждая строка — в своих скобках, между ними запятая. В одном <code>VALUES</code> помещается до 1000 строк. Если строк больше, их берут запросом или загружают из файла — об этом модуль 17.</p>'
        },
        {
          t: 'example', title: 'Одна плохая строка отменяет все', write: true, expectError: true,
          html: '<p>Добавляем два филиала, но во второй строке опечатка в номере:</p>',
          sql: "INSERT INTO Branches (BranchID, BranchName, City, Address, OpenDate)\nVALUES (9, N'Токмокский филиал', N'Токмок', N'ул. Ленина, 5', '20261101'),\n       (1, N'Кантский филиал', N'Кант', N'ул. Гагарина, 12', '20261115');\n\nSELECT COUNT(*) AS Cnt FROM Branches;",
          after: '<p>Филиалов по-прежнему восемь: не добавился ни один, хотя с первой строкой всё в порядке. Команда выполняется <b>целиком или никак</b>. Это удобно: не нужно выяснять, на какой строке всё остановилось. Исправьте <code>1</code> на <code>10</code>.</p>'
        },
        {
          t: 'example', title: 'Что сервер заполнит сам', write: true,
          setup: "CREATE TABLE Requests (\n    RequestID int IDENTITY(1,1) PRIMARY KEY,\n    ClientID int NOT NULL,\n    Topic nvarchar(100) NOT NULL,\n    Status nvarchar(20) NOT NULL DEFAULT N'Новая',\n    Note nvarchar(200) NULL\n);",
          html: '<p>В таблице обращений <code>Requests</code> пять столбцов: номер, клиент, тема, статус и примечание. Номер сервер ставит сам, а у статуса есть значение по умолчанию — «Новая».</p>',
          sql: "INSERT INTO Requests (ClientID, Topic)\nVALUES (15, N'Справка о счёте');\n\nINSERT INTO Requests (ClientID, Topic, Status)\nVALUES (27, N'Перевыпуск карты', DEFAULT),\n       (31, N'Жалоба на комиссию', N'Срочная');\n\nSELECT * FROM Requests;",
          after: '<p>Мы назвали только то, что знаем. Номера 1, 2, 3 появились сами: у столбца включена автонумерация <code>IDENTITY</code>. Статус подставился из значения по умолчанию, в примечании — <code>NULL</code>.</p>' +
            '<p>Слово <code>DEFAULT</code> вместо значения нужно, когда в одном <code>VALUES</code> у одной строки статус свой, а у другой — обычный.</p>'
        },
        {
          t: 'example', title: 'INSERT … SELECT: строки из запроса', write: true,
          setup: 'CREATE TABLE SmsList (\n    ClientID int NOT NULL,\n    Phone varchar(20) NOT NULL,\n    MessageText nvarchar(160) NOT NULL\n);',
          html: '<p>Завтра уходит рассылка тем, кто просрочил платёж. Пустая таблица <code>SmsList</code> уже готова. Писать <code>VALUES</code> руками незачем: нужные строки найдёт запрос.</p>',
          sql: "INSERT INTO SmsList (ClientID, Phone, MessageText)\nSELECT c.ClientID, c.Phone,\n       CONCAT(c.FirstName, N', платёж просрочен на ', l.DaysOverdue, N' дн.')\nFROM Loans l\nJOIN Clients c ON c.ClientID = l.ClientID\nWHERE l.Status = N'Просрочен'\n  AND c.Phone IS NOT NULL;\n\nSELECT * FROM SmsList;",
          after: '<p>Что вернул <code>SELECT</code>, то и добавилось. Имена столбцов в <code>SELECT</code> не важны, важен <b>порядок</b>. Слова <code>VALUES</code> здесь нет.</p>' +
            '<p>Удобный порядок работы: сначала выполнить один <code>SELECT</code> и посмотреть на строки, потом приписать сверху <code>INSERT</code>. Уберите условие про телефон — и увидите, как одна пустая ячейка отменит всю вставку.</p>'
        },
        {
          t: 'text', title: 'Частые ошибки',
          html: '<table><tr><th>Номер</th><th>Что случилось</th><th>Что делать</th></tr>' +
            '<tr><td>109, 110</td><td>в списке столбцов и в <code>VALUES</code> разное количество</td><td>посчитать запятые</td></tr>' +
            '<tr><td>213</td><td>списка столбцов нет, и значений не столько, сколько столбцов в таблице</td><td>написать список столбцов</td></tr>' +
            '<tr><td>515</td><td>обязательный столбец остался пустым</td><td>указать значение</td></tr>' +
            '<tr><td>2627</td><td>строка с таким ключом уже есть</td><td>взять другой номер или проверить, не добавили ли её раньше</td></tr>' +
            '<tr><td>547</td><td>ссылка на строку, которой нет: счёт для клиента 999</td><td>сначала добавить клиента, потом счёт</td></tr>' +
            '<tr><td>2628</td><td>текст длиннее, чем разрешает столбец</td><td>сократить текст или расширить столбец (модуль 18)</td></tr></table>' +
            '<div class="note"><b>Старые серверы</b>До версии 2019 вместо 2628 обычно приходит ошибка 8152: «данные могут быть усечены» — без имени столбца. Искать виновника приходится самому.</div>'
        },
        {
          t: 'quiz', id: 'm16l1q1',
          q: '<p>Столбец <code>Note</code> допускает <code>NULL</code>, значения по умолчанию у него нет. В списке столбцов <code>INSERT</code> вы его не указали. Что окажется в новой строке?</p>',
          options: ['Пустая строка', '<code>NULL</code>', 'Ошибка: нужно перечислить все столбцы', 'Значение из предыдущей строки'],
          answer: 1,
          explain: 'Неназванный столбец получает значение по умолчанию, а если его нет — NULL. Ошибка 515 была бы, если бы NULL в этом столбце запретили.'
        },
        {
          t: 'quiz', id: 'm16l1q2',
          q: '<p>Что станет с новым продуктом после этой команды?</p><pre class="sql">INSERT INTO LoanProducts (ProductID, ProductName, MinRate, MaxRate, MaxTermMonths)\nSELECT 7, N\'Рассрочка\', 12, 8, 12;</pre>',
          options: ['Сервер вернёт ошибку: минимум больше максимума', 'Сервер сам поменяет ставки местами', 'Добавится строка, где MinRate = 12, а MaxRate = 8', 'Ничего: без FROM строк нет'],
          answer: 2,
          explain: 'Сервер раскладывает значения по порядку и не знает, что минимум должен быть меньше максимума. Научить его такому правилу можно ограничением CHECK — это модуль 19.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm16l1t1', title: 'Новый кредитный продукт', write: true,
          text: '<p>Банк запускает «Зелёный кредит» на солнечные панели. Добавьте в <code>LoanProducts</code> строку: <code>ProductID</code> — 7, название — <b>Зелёный кредит</b>, ставка от 10 до 13.5, срок до 84 месяцев.</p>',
          solution: "INSERT INTO LoanProducts (ProductID, ProductName, MinRate, MaxRate, MaxTermMonths)\nVALUES (7, N'Зелёный кредит', 10, 13.5, 84);",
          probe: ['SELECT * FROM LoanProducts;'],
          hint: 'Имена столбцов посмотрите в панели «Схема». Порядок значений — тот же, что в списке столбцов.',
          wrong: ["INSERT INTO LoanProducts (ProductID, ProductName, MinRate, MaxRate, MaxTermMonths) VALUES (7, N'Зелёный кредит', 13.5, 10, 84);", "INSERT INTO LoanProducts (ProductID, ProductName, MinRate, MaxRate, MaxTermMonths) VALUES (7, 'Зелёный кредит', 10, 13, 84);"],
          alsoOk: ["INSERT INTO LoanProducts VALUES (7, N'Зелёный кредит', 10.00, 13.50, 84);", "INSERT LoanProducts (ProductName, ProductID, MaxTermMonths, MaxRate, MinRate) SELECT N'Зелёный кредит', 7, 84, 13.5, 10;"]
        },
        {
          t: 'task', id: 'm16l1t2', title: 'Два новых сотрудника', write: true,
          text: '<p>В Ошский филиал (<code>BranchID</code> 4) приняли двух операционистов. Добавьте их в <code>Employees</code> <b>одной командой</b>:</p>' +
            '<table><tr><th>EmployeeID</th><th>FullName</th><th>Position</th><th>ManagerID</th><th>HireDate</th><th>Salary</th></tr>' +
            '<tr><td>32</td><td>Маматов Айбек Нурланович</td><td>Операционист</td><td>7</td><td>2 ноября 2026</td><td>56000</td></tr>' +
            '<tr><td>33</td><td>Ниязова Гульнара Асановна</td><td>Операционист</td><td>7</td><td>9 ноября 2026</td><td>56000</td></tr></table>',
          solution: "INSERT INTO Employees (EmployeeID, FullName, Position, BranchID, ManagerID, HireDate, Salary)\nVALUES (32, N'Маматов Айбек Нурланович', N'Операционист', 4, 7, '20261102', 56000),\n       (33, N'Ниязова Гульнара Асановна', N'Операционист', 4, 7, '20261109', 56000);",
          probe: ['SELECT * FROM Employees WHERE EmployeeID > 31;', 'SELECT COUNT(*) AS Cnt FROM Employees;'],
          check: { forbid: [['INSERT[\\s\\S]*INSERT', 'Обе строки добавьте одной командой: VALUES (…), (…).']] },
          hint: 'После VALUES — две пары скобок через запятую. Филиал в таблице не показан, но он в условии.',
          wrong: ["INSERT INTO Employees (EmployeeID, FullName, Position, BranchID, ManagerID, HireDate, Salary) VALUES (32, N'Маматов Айбек Нурланович', N'Операционист', 7, 4, '20261102', 56000), (33, N'Ниязова Гульнара Асановна', N'Операционист', 7, 4, '20261109', 56000);", "INSERT INTO Employees (EmployeeID, FullName, Position, BranchID, HireDate, Salary) VALUES (32, N'Маматов Айбек Нурланович', N'Операционист', 4, '20261102', 56000), (33, N'Ниязова Гульнара Асановна', N'Операционист', 4, '20261109', 56000);"],
          alsoOk: ["INSERT INTO Employees VALUES (32, N'Маматов Айбек Нурланович', N'Операционист', 4, 7, '2026-11-02', 56000), (33, N'Ниязова Гульнара Асановна', N'Операционист', 4, 7, '2026-11-09', 56000);"]
        },
        {
          t: 'quiz', id: 'm16l1t3',
          q: '<p>В таблице <code>Branches</code> пять столбцов, и все обязательны. Какая команда добавит филиал?</p>',
          options: ["<code>INSERT INTO Branches (BranchID, City) VALUES (9, N'Кант');</code>", "<code>INSERT INTO Branches (BranchID, BranchName, City, Address, OpenDate) VALUES (9, N'Кантский филиал', N'Кант', N'ул. Гагарина, 12', '20261115');</code>", "<code>INSERT INTO Branches VALUES (N'Кантский филиал', N'Кант', N'ул. Гагарина, 12', '20261115');</code>", "<code>INSERT INTO Branches SET BranchID = 9, City = N'Кант';</code>"],
          answer: 1,
          explain: 'В первой команде пропущены обязательные столбцы (ошибка 515), в третьей не хватает номера (213). SET в INSERT — это MySQL, в SQL Server так не пишут.'
        },
        {
          t: 'task', id: 'm16l1t4', title: 'Заявки на кредит', write: true,
          setup: "CREATE TABLE LoanRequests (\n    RequestID int IDENTITY(1,1) PRIMARY KEY,\n    ClientID int NOT NULL,\n    Amount decimal(18, 2) NOT NULL,\n    Status nvarchar(20) NOT NULL DEFAULT N'Новая',\n    CreatedOn date NOT NULL DEFAULT '20261102'\n);",
          text: '<p>В таблицу <code>LoanRequests</code> (<code>RequestID</code>, <code>ClientID</code>, <code>Amount</code>, <code>Status</code>, <code>CreatedOn</code>) попадают заявки на кредит. Номер, статус и дату сервер ставит сам. Добавьте две заявки: клиент 40 просит 150 000, клиент 77 — 300 000. Именно в таком порядке.</p>',
          solution: 'INSERT INTO LoanRequests (ClientID, Amount)\nVALUES (40, 150000), (77, 300000);',
          probe: ['SELECT * FROM LoanRequests;'],
          hint: 'Назовите только те столбцы, которые знаете. Остальное заполнится само.',
          wrong: ['INSERT INTO LoanRequests (ClientID, Amount) VALUES (150000, 40), (300000, 77);', "INSERT INTO LoanRequests (RequestID, ClientID, Amount, Status, CreatedOn) VALUES (1, 40, 150000, N'Новая', '20261102'), (2, 77, 300000, N'Новая', '20261102');"],
          alsoOk: ['INSERT INTO LoanRequests (ClientID, Amount, Status, CreatedOn) VALUES (40, 150000, DEFAULT, DEFAULT), (77, 300000, DEFAULT, DEFAULT);', 'INSERT INTO LoanRequests VALUES (40, 150000, DEFAULT, DEFAULT); INSERT INTO LoanRequests (Amount, ClientID) VALUES (300000, 77);']
        },
        {
          t: 'task', id: 'm16l1t5', title: 'Кому звонить', write: true,
          setup: 'CREATE TABLE CallList (\n    ClientID int NOT NULL PRIMARY KEY,\n    LastName nvarchar(50) NOT NULL,\n    Phone varchar(20) NOT NULL\n);',
          text: '<p>Отдел продаж обзванивает клиентов из города <b>Ош</b>, у которых не указана электронная почта. Заполните таблицу <code>CallList</code> (<code>ClientID</code>, <code>LastName</code>, <code>Phone</code>) одним запросом. Клиентов без телефона в список не берите.</p>',
          solution: "INSERT INTO CallList (ClientID, LastName, Phone)\nSELECT ClientID, LastName, Phone\nFROM Clients\nWHERE City = N'Ош'\n  AND Email IS NULL\n  AND Phone IS NOT NULL;",
          probe: ['SELECT * FROM CallList;'],
          hint: 'Напишите сначала SELECT и проверьте его. Потом поставьте перед ним INSERT INTO CallList (…).',
          wrong: ["INSERT INTO CallList (ClientID, LastName, Phone) SELECT ClientID, LastName, Phone FROM Clients WHERE City = N'Ош' AND Phone IS NOT NULL;", "INSERT INTO CallList (ClientID, LastName, Phone) SELECT ClientID, LastName, Phone FROM Clients WHERE City = N'Ош' AND Email IS NULL;"],
          alsoOk: ["INSERT INTO CallList SELECT c.ClientID, c.LastName, c.Phone FROM Clients c WHERE c.City = N'Ош' AND c.Phone IS NOT NULL AND NOT (c.Email IS NOT NULL);"]
        }
      ]
    },
    /* ==================== Урок 2 ==================== */
    {
      id: 'm16l2', title: 'UPDATE: исправить строки', minutes: 15,
      steps: [
        {
          t: 'text', title: 'Исправить то, что уже есть',
          html: '<p>Клиент сменил телефон, подняли ставку, сотрудника перевели в другой филиал. Строка в базе уже есть, меняется одно-два значения в ней.</p>' +
            '<pre class="sql">UPDATE таблица\nSET столбец = новое значение\nWHERE какие строки;</pre>' +
            '<p>Читается так: «в таблице … поставь … у тех строк, где …». Старое значение нигде не останется, поэтому сначала посмотрим на строку, которую собираемся менять.</p>'
        },
        {
          t: 'example', title: 'Клиент сменил телефон', write: true,
          sql: "SELECT ClientID, LastName, FirstName, Phone\nFROM Clients\nWHERE ClientID = 2;\n\nUPDATE Clients\nSET Phone = '+996700112233'\nWHERE ClientID = 2;\n\nSELECT ClientID, LastName, FirstName, Phone\nFROM Clients\nWHERE ClientID = 2;",
          after: '<p>Условие ищет клиента по номеру, а не по фамилии: Кузнецовых в банке может быть несколько, а <code>ClientID = 2</code> один.</p>' +
            '<p>Откройте вкладку «Что изменилось»: там рядом видны старое и новое значение.</p>'
        },
        {
          t: 'example', title: 'Забыли WHERE', write: true,
          html: '<p>Просили поднять верхнюю ставку по одному продукту — «Кредит для бизнеса» — до 25%. Скрипт писали в спешке:</p>',
          sql: 'UPDATE LoanProducts\nSET MaxRate = 25;\n\nSELECT ProductID, ProductName, MinRate, MaxRate\nFROM LoanProducts;',
          after: '<p>25% теперь у всех, даже у ипотеки. Без <code>WHERE</code> команда меняет <b>каждую</b> строку, и сервер не переспрашивает. Заметить беду можно по сообщению «затронуто строк: 6»: ждали одну, а получили шесть.</p>' +
            '<p>Допишите <code>WHERE ProductID = 5</code> и выполните снова.</p>'
        },
        {
          t: 'example', title: 'Новое значение из старого', write: true,
          html: '<p>Ставки по ипотеке решили поднять на полпроцента, а срок — продлить на два года:</p>',
          sql: "UPDATE LoanProducts\nSET MinRate = MinRate + 0.5,\n    MaxRate += 0.5,\n    MaxTermMonths += 24\nWHERE ProductName = N'Ипотека';\n\nSELECT * FROM LoanProducts;",
          after: '<p>Справа от знака «равно» стоит <b>старое</b> значение, слева — то, что станет новым. Запись <code>MaxRate += 0.5</code> — короткая форма того же самого.</p>' +
            '<p>Несколько столбцов перечисляют через <b>запятую</b>. Частая ошибка — написать между ними <code>AND</code>.</p>' +
            '<p>Все новые значения считаются сразу, по строке до изменения. Поэтому <code>SET MinRate = MaxRate, MaxRate = MinRate</code> честно меняет два столбца местами.</p>'
        },
        {
          t: 'example', title: 'Разным строкам — разное: CASE', write: true,
          html: '<p>Повышение окладов в филиалах: операционистам 10%, кассирам 15%.</p>',
          sql: "UPDATE Employees\nSET Salary = CASE Position\n                 WHEN N'Операционист' THEN Salary * 1.10\n                 WHEN N'Кассир' THEN Salary * 1.15\n                 ELSE Salary\n             END\nWHERE Position IN (N'Операционист', N'Кассир');\n\nSELECT FullName, Position, Salary\nFROM Employees\nWHERE Position IN (N'Операционист', N'Кассир');",
          after: '<p><code>CASE</code> выбирает значение по условию, как «ЕСЛИ» в Excel (модуль 7). Одна команда вместо двух: каждая строка сама выбрала свою ветку. <code>WHERE</code> оставил только тех, кого касается повышение, а <code>ELSE Salary</code> — страховка: «остальным — как было».</p>' +
            '<p>Уберите и <code>ELSE</code>, и <code>WHERE</code>: остальным сотрудникам достанется <code>NULL</code>. Здесь спасёт ошибка 515, потому что оклад обязателен. А в столбце, где <code>NULL</code> разрешён, значения просто исчезли бы.</p>'
        },
        {
          t: 'text', title: 'Когда новые значения лежат в другой таблице',
          html: '<p>Колл-центр прислал список: номер клиента и его новый телефон. В Excel вы сделали бы ВПР. Здесь помогает <code>UPDATE</code> с <code>FROM</code> и <code>JOIN</code>:</p>' +
            '<pre class="sql">UPDATE c                        -- что меняем: псевдоним\nSET Phone = n.Phone             -- откуда берём значение\nFROM Clients c\nJOIN NewPhones n ON n.ClientID = c.ClientID;</pre>' +
            '<p>Проще всего начать с проверки: написать <code>SELECT c.Phone, n.Phone FROM … JOIN …</code>, посмотреть на пары «было — станет», а потом заменить строку <code>SELECT</code> на <code>UPDATE</code> и <code>SET</code>. Всё, что ниже, остаётся прежним.</p>' +
            '<div class="warn"><b>На строку — одна пара</b>Если в списке у клиента два телефона, сервер запишет один из них и ничего не скажет. Какой именно — не определено. Проверьте список заранее: <code>GROUP BY ClientID HAVING COUNT(*) &gt; 1</code>.</div>'
        },
        {
          t: 'example', title: 'Телефоны из списка', write: true,
          setup: "CREATE TABLE NewPhones (ClientID int NOT NULL PRIMARY KEY, Phone varchar(20) NOT NULL);\nINSERT INTO NewPhones (ClientID, Phone)\nVALUES (7, '+996555000007'), (15, '+996555000015'), (23, '+996555000023');",
          html: '<p>В таблице <code>NewPhones</code> три строки: <code>ClientID</code> и <code>Phone</code>.</p>',
          sql: 'SELECT c.ClientID, c.Phone AS OldPhone, n.Phone AS NewPhone\nFROM Clients c\nJOIN NewPhones n ON n.ClientID = c.ClientID;\n\nUPDATE c\nSET Phone = n.Phone\nFROM Clients c\nJOIN NewPhones n ON n.ClientID = c.ClientID;',
          after: '<p>Клиентов 220, а изменились три: <code>JOIN</code> оставил только тех, кто есть в списке. <code>WHERE</code> здесь не понадобился — его работу сделало соединение.</p>'
        },
        {
          t: 'quiz', id: 'm16l2q1',
          q: '<p>В строке <code>MinRate = 10</code> и <code>MaxRate = 14</code>. Что получится после <code>SET MinRate = MaxRate, MaxRate = MinRate + 1</code>?</p>',
          options: ['14 и 15', '14 и 11', '10 и 11', '14 и 14'],
          answer: 1,
          explain: 'Обе формулы берут значения из строки до изменения: MinRate был 10, поэтому MaxRate станет 10 + 1 = 11.'
        },
        {
          t: 'quiz', id: 'm16l2q2',
          q: '<p>В списке <code>NewPhones</code> у клиента 15 по ошибке два разных номера. Что сделает <code>UPDATE … FROM … JOIN</code>?</p>',
          options: ['Остановится с ошибкой о повторе', 'Запишет оба номера через запятую', 'Запишет один из двух, и заранее не известно какой', 'Не изменит этого клиента'],
          answer: 2,
          explain: 'Сервер не считает это ошибкой: он берёт любую из подошедших пар. Поэтому список с новыми значениями проверяют на повторы до UPDATE.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm16l2t1', title: 'Филиал переехал', write: true,
          text: '<p>Каракольский филиал (<code>BranchID</code> 6) переехал на <b>ул. Гебзе, 45</b>. Исправьте адрес.</p>',
          solution: "UPDATE Branches\nSET Address = N'ул. Гебзе, 45'\nWHERE BranchID = 6;",
          probe: ['SELECT * FROM Branches;'],
          wrong: ["UPDATE Branches SET Address = N'ул. Гебзе, 45';", "UPDATE Branches SET City = N'ул. Гебзе, 45' WHERE BranchID = 6;"],
          alsoOk: ["UPDATE Branches SET Address = N'ул. Гебзе, 45' WHERE BranchName = N'Каракольский филиал';", "UPDATE b SET b.Address = N'ул. Гебзе, 45' FROM Branches b WHERE b.City = N'Каракол';"]
        },
        {
          t: 'task', id: 'm16l2t2', title: 'Почините команду', write: true,
          text: '<p>Кредитного специалиста № 17 повысили: новая должность — <b>Старший кредитный специалист</b>, новый оклад — 95 000. Скрипт коллеги не выполняется. Исправьте его.</p>',
          starter: "UPDATE Employees\nSET Position = N'Старший кредитный специалист'\nAND Salary = 95000\nWHERE EmployeeID = 17;",
          solution: "UPDATE Employees\nSET Position = N'Старший кредитный специалист',\n    Salary = 95000\nWHERE EmployeeID = 17;",
          probe: ['SELECT * FROM Employees;'],
          hint: 'Чем разделяют столбцы в SELECT? В SET — тем же.',
          wrong: ["UPDATE Employees SET Position = N'Старший кредитный специалист', Salary = 95000;", 'UPDATE Employees SET Salary = 95000 WHERE EmployeeID = 17;'],
          alsoOk: ["UPDATE Employees SET Position = N'Старший кредитный специалист' WHERE EmployeeID = 17; UPDATE Employees SET Salary = 95000 WHERE EmployeeID = 17;"]
        },
        {
          t: 'task', id: 'm16l2t3', title: 'Кредитные каникулы', write: true,
          text: '<p>Банк пошёл навстречу должникам: по кредитам со статусом <b>Просрочен</b>, где просрочка <b>меньше 30 дней</b>, срок кредита (<code>TermMonths</code>) увеличивают на 6 месяцев, а дни просрочки (<code>DaysOverdue</code>) обнуляют. Статус этих кредитов становится <b>Активен</b>. Сделайте это одной командой.</p>',
          solution: "UPDATE Loans\nSET TermMonths = TermMonths + 6,\n    DaysOverdue = 0,\n    Status = N'Активен'\nWHERE Status = N'Просрочен'\n  AND DaysOverdue < 30;",
          probe: ['SELECT LoanID, TermMonths, DaysOverdue, Status FROM Loans;'],
          hint: 'Три столбца через запятую в одном SET. Сначала проверьте условие через SELECT.',
          wrong: ["UPDATE Loans SET TermMonths = TermMonths + 6, DaysOverdue = 0, Status = N'Активен' WHERE DaysOverdue < 30;", "UPDATE Loans SET TermMonths = TermMonths + 6, DaysOverdue = 0, Status = N'Активен' WHERE Status = N'Просрочен';", "UPDATE Loans SET TermMonths = 6, DaysOverdue = 0, Status = N'Активен' WHERE Status = N'Просрочен' AND DaysOverdue < 30;"],
          alsoOk: ["UPDATE Loans SET TermMonths += 6, DaysOverdue = 0, Status = N'Активен' WHERE Status = N'Просрочен' AND DaysOverdue BETWEEN 0 AND 29;"]
        },
        {
          t: 'task', id: 'm16l2t4', title: 'Группы риска', write: true,
          setup: 'CREATE TABLE LoanRisk (LoanID int NOT NULL PRIMARY KEY, DaysOverdue int NOT NULL, RiskGroup nvarchar(20) NULL);\nINSERT INTO LoanRisk (LoanID, DaysOverdue) SELECT LoanID, DaysOverdue FROM Loans WHERE CloseDate IS NULL;',
          text: '<p>В таблице <code>LoanRisk</code> открытые кредиты и дни просрочки. Столбец <code>RiskGroup</code> пока пуст. Заполните его у <b>всех</b> строк: просрочки нет (0 дней) — <b>Норма</b>, от 1 до 30 дней — <b>Внимание</b>, больше 30 — <b>Проблемный</b>.</p>',
          solution: "UPDATE LoanRisk\nSET RiskGroup = CASE\n                    WHEN DaysOverdue = 0 THEN N'Норма'\n                    WHEN DaysOverdue <= 30 THEN N'Внимание'\n                    ELSE N'Проблемный'\n                END;",
          probe: ['SELECT LoanID, RiskGroup FROM LoanRisk;'],
          hint: 'Здесь WHERE не нужен: меняются все строки. Разное значение даст CASE.',
          wrong: ["UPDATE LoanRisk SET RiskGroup = CASE WHEN DaysOverdue <= 30 THEN N'Внимание' WHEN DaysOverdue = 0 THEN N'Норма' ELSE N'Проблемный' END;", "UPDATE LoanRisk SET RiskGroup = CASE WHEN DaysOverdue BETWEEN 1 AND 30 THEN N'Внимание' WHEN DaysOverdue > 30 THEN N'Проблемный' END;"],
          alsoOk: ["UPDATE LoanRisk SET RiskGroup = N'Норма' WHERE DaysOverdue = 0; UPDATE LoanRisk SET RiskGroup = N'Внимание' WHERE DaysOverdue BETWEEN 1 AND 30; UPDATE LoanRisk SET RiskGroup = N'Проблемный' WHERE DaysOverdue > 30;"]
        },
        {
          t: 'task', id: 'm16l2t5', title: 'Оклады по приказу', write: true,
          setup: 'CREATE TABLE SalaryList (EmployeeID int NOT NULL PRIMARY KEY, NewSalary decimal(18, 2) NOT NULL);\nINSERT INTO SalaryList (EmployeeID, NewSalary) VALUES (13, 135000), (14, 125000), (18, 88000), (24, 77000);',
          text: '<p>Кадры прислали приказ: таблица <code>SalaryList</code> (<code>EmployeeID</code>, <code>NewSalary</code>), четыре сотрудника. Запишите новые оклады в <code>Employees</code>. У остальных оклад не меняется.</p>',
          solution: 'UPDATE e\nSET Salary = s.NewSalary\nFROM Employees e\nJOIN SalaryList s ON s.EmployeeID = e.EmployeeID;',
          probe: ['SELECT EmployeeID, Salary FROM Employees;'],
          hint: 'Напишите SELECT с JOIN двух таблиц, убедитесь, что строк четыре, и превратите его в UPDATE.',
          wrong: ['UPDATE Employees SET Salary = (SELECT NewSalary FROM SalaryList s WHERE s.EmployeeID = Employees.EmployeeID);', 'UPDATE Employees SET Salary = (SELECT MAX(NewSalary) FROM SalaryList) WHERE EmployeeID IN (SELECT EmployeeID FROM SalaryList);'],
          alsoOk: ['UPDATE Employees SET Salary = (SELECT NewSalary FROM SalaryList s WHERE s.EmployeeID = Employees.EmployeeID) WHERE EmployeeID IN (SELECT EmployeeID FROM SalaryList);', 'UPDATE Employees SET Salary = s.NewSalary FROM SalaryList s WHERE s.EmployeeID = Employees.EmployeeID;']
        }
      ]
    },
    /* ==================== Урок 3 ==================== */
    {
      id: 'm16l3', title: 'DELETE и TRUNCATE: удалить строки', minutes: 16,
      steps: [
        {
          t: 'text', title: 'Удалить строку или очистить ячейку',
          html: '<p>После загрузки из Excel в таблице остались строки с мусором. Их убирает <code>DELETE</code>:</p>' +
            '<pre class="sql">DELETE FROM таблица\nWHERE какие строки;</pre>' +
            '<p>Столбцы здесь не перечисляют: строка удаляется <b>целиком</b>. Если нужно стереть одно значение — например, старый телефон, — это работа для <code>UPDATE</code>: <code>SET Phone = NULL</code>.</p>' +
            '<p>Правило про <code>WHERE</code> то же: без него исчезнут все строки таблицы.</p>'
        },
        {
          t: 'example', title: 'Убрать строки, где нет суммы', write: true,
          html: '<p>В выгрузке <code>ImportRaw</code> сумма записана текстом. Оставим только те строки, где её можно прочитать как число:</p>',
          sql: 'SELECT RowID, RawName, RawAmount\nFROM ImportRaw\nWHERE TRY_CAST(RawAmount AS decimal(18, 2)) IS NULL;\n\nDELETE FROM ImportRaw\nWHERE TRY_CAST(RawAmount AS decimal(18, 2)) IS NULL;\n\nSELECT COUNT(*) AS LeftRows FROM ImportRaw;',
          after: '<p>Сначала <code>SELECT</code> показал, кого заденет условие, потом то же самое условие ушло в <code>DELETE</code>. Посмотрите на список внимательнее: вместе с мусором попали <code>1 500</code> и <code>2000,75</code> — это суммы, просто записанные по-другому. Их стоило бы исправить, а не удалять. Ради таких находок и нужен <code>SELECT</code> перед удалением.</p>'
        },
        {
          t: 'example', title: 'Сервер не дал удалить клиента', write: true, expectError: true,
          sql: 'DELETE FROM Clients\nWHERE ClientID = 4;',
          after: '<p>Ошибка 547. На клиента ссылаются другие таблицы: у него есть счета и кредит. Если бы клиент исчез, никто не узнал бы, чьи это деньги. За этим следит <b>внешний ключ</b> (foreign key).</p>' +
            '<p>В тексте ошибки есть имя ограничения и таблица — по ним видно, кто держит строку.</p>'
        },
        {
          t: 'example', title: 'Правильный порядок', write: true,
          html: '<p>Счёт 1071 закрыт, и его решили убрать вместе с операциями. Начинаем с тех, кто <b>ссылается</b>:</p>',
          sql: 'DELETE FROM Transactions\nWHERE AccountID = 1071;\n\nDELETE FROM Accounts\nWHERE AccountID = 1071;',
          after: '<p>Сначала операции, потом счёт. Поменяйте команды местами — и снова получите 547.</p>' +
            '<p>Если условие лежит в другой таблице, <code>DELETE</code> соединяют с ней так же, как <code>UPDATE</code>:</p>' +
            '<pre class="sql">DELETE t\nFROM Transactions t\nJOIN Accounts a ON a.AccountID = t.AccountID\nWHERE a.CloseDate &lt; \'20260101\';</pre>' +
            '<div class="note"><b>В настоящем банке</b>Счета и операции не удаляют: их должна увидеть проверка через несколько лет. Строку помечают — ставят дату закрытия или статус. Такое «мягкое удаление» встретится вам почти в каждой рабочей базе.</div>'
        },
        {
          t: 'text', title: 'DELETE и TRUNCATE: в чём разница',
          html: '<p>Таблицу целиком можно очистить двумя способами. <code>TRUNCATE TABLE CurrencyRates;</code> на первый взгляд делает то же, что <code>DELETE FROM CurrencyRates;</code>, но устроен иначе:</p>' +
            '<table><tr><th></th><th>DELETE</th><th>TRUNCATE TABLE</th></tr>' +
            '<tr><td>Условие</td><td>можно <code>WHERE</code></td><td>нельзя: только вся таблица</td></tr>' +
            '<tr><td>Как работает</td><td>строка за строкой, каждую записывает в журнал</td><td>освобождает место целиком. Быстро даже на миллионах строк</td></tr>' +
            '<tr><td>Автонумерация</td><td>продолжается</td><td>начинается сначала</td></tr>' +
            '<tr><td>Внешние ключи</td><td>можно, если на удаляемые строки никто не ссылается</td><td>нельзя, если на таблицу ссылается другая таблица, даже пустая</td></tr>' +
            '<tr><td>Триггеры</td><td>срабатывают</td><td>не срабатывают</td></tr>' +
            '<tr><td>Внутри транзакции</td><td>можно отменить</td><td>тоже можно отменить</td></tr></table>' +
            '<p>И не путайте с <code>DROP TABLE</code>: та команда убирает не строки, а саму таблицу.</p>'
        },
        {
          t: 'example', title: 'Что станет со счётчиком', write: true,
          setup: "CREATE TABLE Tickets (TicketID int IDENTITY(1,1) PRIMARY KEY, Service nvarchar(30) NOT NULL);\nINSERT INTO Tickets (Service) VALUES (N'Касса'), (N'Кредиты'), (N'Карты');",
          html: '<p>В таблице <code>Tickets</code> талоны электронной очереди, номера ставит сервер. Утром таблицу очищают. Сейчас в ней три талона.</p>',
          sql: "DELETE FROM Tickets;\nINSERT INTO Tickets (Service) VALUES (N'Касса');\nSELECT TicketID AS AfterDelete FROM Tickets;\n\nTRUNCATE TABLE Tickets;\nINSERT INTO Tickets (Service) VALUES (N'Касса');\nSELECT TicketID AS AfterTruncate FROM Tickets;",
          after: '<p>После <code>DELETE</code> первый талон получил номер 4, после <code>TRUNCATE</code> — снова 1. Для очереди удобнее второе.</p>'
        },
        {
          t: 'text', title: 'Удалить повторы, но оставить одну строку',
          html: '<p>Один и тот же номер записался в рассылку трижды. Условием <code>WHERE Phone = …</code> удалятся все три строки, а одна нужна. Как отличить одинаковые строки друг от друга? Пронумеровать:</p>' +
            '<pre class="sql">ROW_NUMBER() OVER (PARTITION BY Phone ORDER BY AddedOn DESC)</pre>' +
            '<p>Функция <code>ROW_NUMBER</code> нумерует строки. <code>PARTITION BY Phone</code> — для каждого телефона счёт начинается заново. <code>ORDER BY AddedOn DESC</code> — первой идёт самая свежая запись. У неё номер 1, у повторов — 2, 3 и дальше.</p>' +
            '<p>Остаётся удалить всё, что больше единицы. Поставить функцию прямо в <code>WHERE</code> нельзя, поэтому её прячут в CTE — именованный подзапрос, который пишут перед командой после слова <code>WITH</code> (модуль 12), — а удаляют <b>из CTE</b>.</p>'
        },
        {
          t: 'example', title: 'Чистим рассылку', write: true,
          setup: "CREATE TABLE Subscribers (Phone varchar(20) NOT NULL, FirstName nvarchar(50) NOT NULL, AddedOn date NOT NULL);\nINSERT INTO Subscribers (Phone, FirstName, AddedOn) VALUES ('0555 11-22-33', N'Айбек', '20260901'), ('0700 44-55-66', N'Нургуль', '20260903'), ('0555 11-22-33', N'Айбек', '20261010'), ('0555 11-22-33', N'Айбек А.', '20261025'), ('0777 88-99-00', N'Тимур', '20261011'), ('0700 44-55-66', N'Нургуль', '20260903');",
          html: '<p>Таблица <code>Subscribers</code>: телефон, имя, дата записи. Шесть строк, разных телефонов — три.</p>',
          sql: 'WITH Numbered AS (\n    SELECT Phone, AddedOn,\n           ROW_NUMBER() OVER (PARTITION BY Phone ORDER BY AddedOn DESC) AS rn\n    FROM Subscribers\n)\nDELETE FROM Numbered\nWHERE rn > 1;\n\nSELECT * FROM Subscribers;',
          after: '<p>Осталось по одной, самой свежей строке. CTE ничего не хранит, это окно в таблицу: удалили строку из <code>Numbered</code> — она исчезла из <code>Subscribers</code>.</p>' +
            '<p>Чтобы проверить себя заранее, замените <code>DELETE</code> на <code>SELECT *</code>: увидите строки, которые уйдут.</p>'
        },
        {
          t: 'quiz', id: 'm16l3q1',
          q: '<p>Таблицу <code>Clients</code> хотят очистить командой <code>TRUNCATE TABLE Clients</code>. Что произойдёт?</p>',
          options: ['Клиенты удалятся вместе со счетами', 'Удалятся только клиенты без счетов', 'Ошибка: на таблицу ссылаются внешние ключи', 'Таблица исчезнет из базы'],
          answer: 2,
          explain: 'TRUNCATE не проверяет строки по одной, поэтому сервер запрещает его для любой таблицы, на которую есть внешний ключ. Это ошибка 4712.'
        },
        {
          t: 'quiz', id: 'm16l3q2',
          q: '<p>Клиент попросил больше не хранить его почту. Какая команда верная?</p>',
          options: ['<code>DELETE Email FROM Clients WHERE ClientID = 8;</code>', '<code>DELETE FROM Clients WHERE ClientID = 8;</code>', '<code>UPDATE Clients SET Email = NULL WHERE ClientID = 8;</code>', '<code>UPDATE Clients SET Email IS NULL WHERE ClientID = 8;</code>'],
          answer: 2,
          explain: 'DELETE убирает строку целиком. Одно значение стирают через UPDATE. IS NULL — это проверка в условии, а в SET пишут = NULL.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm16l3t1', title: 'Старые курсы', write: true,
          text: '<p>Курсы валют за прошлые годы переехали в архив. Удалите из <code>CurrencyRates</code> всё, что <b>раньше 1 января 2026 года</b>. Сам 2026 год остаётся.</p>',
          solution: "DELETE FROM CurrencyRates\nWHERE RateDate < '20260101';",
          probe: ['SELECT * FROM CurrencyRates;'],
          wrong: ["DELETE FROM CurrencyRates WHERE RateDate <= '20260101';", 'DELETE FROM CurrencyRates;', "DELETE FROM CurrencyRates WHERE RateDate >= '20260101';"],
          alsoOk: ['DELETE FROM CurrencyRates WHERE YEAR(RateDate) < 2026;', "DELETE CurrencyRates WHERE RateDate <= '20251231';"]
        },
        {
          t: 'order', id: 'm16l3t2',
          q: '<p>Из учебной базы нужно убрать клиента со счетами и операциями. Расставьте команды так, чтобы не получить ошибку 547.</p>',
          items: ['Удалить операции по счетам клиента (Transactions)', 'Удалить счета клиента (Accounts)', 'Удалить самого клиента (Clients)'],
          explain: 'Идём от тех, кто ссылается, к тому, на кого ссылаются: операция ссылается на счёт, счёт — на клиента.'
        },
        {
          t: 'task', id: 'm16l3t3', title: 'Пустые закрытые счета', write: true,
          text: '<p>Удалите из <code>Accounts</code> счета, которые <b>закрыты</b> (<code>CloseDate</code> заполнена) и по которым <b>никогда не было операций</b> в <code>Transactions</code>.</p>',
          solution: 'DELETE FROM Accounts\nWHERE CloseDate IS NOT NULL\n  AND NOT EXISTS (SELECT 1 FROM Transactions t WHERE t.AccountID = Accounts.AccountID);',
          probe: ['SELECT AccountID FROM Accounts;', 'SELECT COUNT(*) AS Cnt FROM Transactions;'],
          hint: 'NOT EXISTS (SELECT …) верно, когда подзапрос не нашёл ни одной строки. Подробно — в модуле 10. Подойдёт и LEFT JOIN с IS NULL.',
          wrong: ['DELETE FROM Accounts WHERE NOT EXISTS (SELECT 1 FROM Transactions t WHERE t.AccountID = Accounts.AccountID);', 'DELETE FROM Transactions WHERE AccountID IN (SELECT AccountID FROM Accounts WHERE CloseDate IS NOT NULL); DELETE FROM Accounts WHERE CloseDate IS NOT NULL;', 'DELETE FROM Accounts WHERE CloseDate IS NOT NULL;'],
          alsoOk: ['DELETE a FROM Accounts a LEFT JOIN Transactions t ON t.AccountID = a.AccountID WHERE a.CloseDate IS NOT NULL AND t.TransactionID IS NULL;', 'DELETE FROM Accounts WHERE CloseDate IS NOT NULL AND AccountID NOT IN (SELECT AccountID FROM Transactions);']
        },
        {
          t: 'task', id: 'm16l3t4', title: 'Дубли в справочнике', write: true,
          setup: "CREATE TABLE Partners (PartnerID int NOT NULL PRIMARY KEY, INN char(14) NOT NULL, Title nvarchar(100) NOT NULL);\nINSERT INTO Partners (PartnerID, INN, Title) VALUES (1, '01234567890123', N'ОсОО «Ак-Суу»'), (2, '02345678901234', N'ОсОО «Береке»'), (3, '01234567890123', N'Ак-Суу ОсОО'), (4, '03456789012345', N'ИП Касымов'), (5, '02345678901234', N'Береке'), (6, '01234567890123', N'АК-СУУ');",
          text: '<p>В справочнике <code>Partners</code> (<code>PartnerID</code>, <code>INN</code>, <code>Title</code>) одна и та же компания записана по нескольку раз. Компания одна, если совпал <code>INN</code>. Оставьте по одной строке на каждый ИНН — ту, что занесли первой (с <b>наименьшим</b> <code>PartnerID</code>).</p>',
          solution: 'WITH Numbered AS (\n    SELECT PartnerID,\n           ROW_NUMBER() OVER (PARTITION BY INN ORDER BY PartnerID) AS rn\n    FROM Partners\n)\nDELETE FROM Numbered\nWHERE rn > 1;',
          probe: ['SELECT * FROM Partners;'],
          hint: 'Счёт начинается заново для каждого INN, а первым идёт меньший номер.',
          wrong: ['WITH n AS (SELECT PartnerID, ROW_NUMBER() OVER (PARTITION BY INN ORDER BY PartnerID DESC) AS rn FROM Partners) DELETE FROM n WHERE rn > 1;', 'WITH n AS (SELECT PartnerID, ROW_NUMBER() OVER (PARTITION BY Title ORDER BY PartnerID) AS rn FROM Partners) DELETE FROM n WHERE rn > 1;', 'DELETE FROM Partners WHERE INN IN (SELECT INN FROM Partners GROUP BY INN HAVING COUNT(*) > 1);'],
          alsoOk: ['DELETE FROM Partners WHERE PartnerID NOT IN (SELECT MIN(PartnerID) FROM Partners GROUP BY INN);', 'DELETE p FROM Partners p JOIN Partners q ON q.INN = p.INN AND q.PartnerID < p.PartnerID;']
        },
        {
          t: 'quiz', id: 'm16l3t5',
          q: '<p>Каждую ночь промежуточную таблицу на 20 миллионов строк очищают полностью. Внешних ключей на неё нет, условие не нужно. Что выбрать?</p>',
          options: ['<code>DELETE FROM</code> — он надёжнее', '<code>TRUNCATE TABLE</code> — он не удаляет строки по одной', '<code>DROP TABLE</code> — он быстрее всех', '<code>UPDATE</code> всех столбцов в <code>NULL</code>'],
          answer: 1,
          explain: 'TRUNCATE освобождает место целиком и почти не нагружает журнал. DROP убрал бы и саму таблицу, а ночной загрузке она нужна.'
        }
      ]
    },
    /* ==================== Урок 4 ==================== */
    {
      id: 'm16l4', title: 'Менять данные безопасно', minutes: 17,
      steps: [
        {
          t: 'text', title: 'Пятница, 18:40',
          html: '<p>Просят срочно поправить один оклад. Вы пишете <code>UPDATE</code>, выделяете мышью две строки из трёх, нажимаете F5 — и условие <code>WHERE</code> осталось невыделенным. В сообщении вместо «затронуто строк: 1» стоит «31».</p>' +
            '<p>Ошибки случаются у всех. Опытного человека отличает то, что ошибка у него ничего не ломает. Помогают четыре привычки:</p>' +
            '<ol><li>сначала <code>SELECT</code> с тем же <code>WHERE</code>;</li>' +
            '<li>менять внутри <b>транзакции</b>, чтобы можно было передумать;</li>' +
            '<li>смотреть, <b>сколько</b> строк изменилось и <b>какие</b>;</li>' +
            '<li>перед большой правкой сохранить старые строки в отдельную таблицу.</li></ol>'
        },
        {
          t: 'example', title: 'Привычка 1: сначала SELECT', write: true,
          sql: "-- 1. Кого заденет условие?\nSELECT EmployeeID, FullName, HireDate, Salary\nFROM Employees\nWHERE Position = N'Операционист'\n  AND HireDate < '20240101';\n\n-- 2. То же условие, слово в слово\nUPDATE Employees\nSET Salary = 65000\nWHERE Position = N'Операционист'\n  AND HireDate < '20240101';",
          after: '<p>Сравните два числа в сообщениях: сколько строк показал <code>SELECT</code> и сколько затронул <code>UPDATE</code>. Они должны совпасть. Условие копируйте, а не набирайте заново: опечатка во втором <code>WHERE</code> обесценит всю проверку.</p>'
        },
        {
          t: 'text', title: 'Привычка 2: транзакция',
          html: '<p><b>Транзакция</b> (transaction) — это черновик. Пока он не подписан, изменения можно отменить:</p>' +
            '<pre class="sql">BEGIN TRANSACTION;     -- открыли черновик\n\nUPDATE …;              -- меняем\nSELECT …;              -- смотрим, что получилось\n\nCOMMIT;                -- всё верно: сохранить\n-- или\nROLLBACK;              -- передумали: вернуть как было</pre>' +
            '<p>Если <code>BEGIN TRANSACTION</code> не написать, сервер сохраняет каждую команду сразу после выполнения. Поэтому без него отменять нечего.</p>' +
            '<div class="warn"><b>Не оставляйте черновик открытым</b>Пока вы не написали <code>COMMIT</code> или <code>ROLLBACK</code>, изменённые строки заняты. Другие сотрудники, которым нужны эти строки, будут ждать вас. Открыли, проверили, закрыли — и только потом на обед. Почему так, разберём в модуле 24.</div>'
        },
        {
          t: 'example', title: 'Передумали: ROLLBACK', write: true,
          sql: 'BEGIN TRANSACTION;\n\nDELETE FROM CurrencyRates;\nSELECT COUNT(*) AS InsideTran FROM CurrencyRates;\n\nROLLBACK;\nSELECT COUNT(*) AS AfterRollback FROM CurrencyRates;',
          after: '<p>Внутри транзакции таблица была пустой, после <code>ROLLBACK</code> все 1434 курса на месте. Замените <code>ROLLBACK</code> на <code>COMMIT</code> — и второй раз тоже увидите ноль.</p>' +
            '<p>Если убрать обе команды, черновик останется открытым. Тренажёр предупредит об этом и отменит изменения.</p>'
        },
        {
          t: 'example', title: 'Привычка 3: проверить число строк', write: true,
          html: '<p>Функция <code>@@ROWCOUNT</code> помнит, сколько строк затронула последняя команда. По этому числу скрипт сам решит, сохранять изменения или нет:</p>',
          sql: "DECLARE @rows int;\n\nBEGIN TRANSACTION;\n\nUPDATE Clients\nSET Phone = '+996700112233'\nWHERE LastName = N'Токтогулова' AND FirstName = N'Динара' AND City = N'Ош';\n\nSET @rows = @@ROWCOUNT;   -- запомнить сразу, следующей строкой\n\nIF @rows = 1\nBEGIN\n    COMMIT;\n    PRINT N'Сохранено';\nEND\nELSE\nBEGIN\n    ROLLBACK;\n    PRINT CONCAT(N'Отменено: строк ', @rows, N', а ждали одну');\nEND;",
          after: '<p>Казалось бы, фамилия, имя и город однозначно указывают на человека. Но в базе две Динары Токтогуловы из Оша, и скрипт отменил правку. Замените условие на <code>ClientID = 40</code> — и увидите «Сохранено».</p>' +
            '<p><code>@@ROWCOUNT</code> меняется после каждой команды, поэтому число сразу кладут в переменную. Про <code>IF</code> и переменные подробно — в модуле 21.</p>'
        },
        {
          t: 'example', title: 'OUTPUT: что именно изменилось', write: true,
          html: '<p>Число строк — хорошо, а список строк ещё лучше. Его возвращает <code>OUTPUT</code> прямо из команды изменения:</p>',
          sql: 'UPDATE LoanProducts\nSET MaxRate = MaxRate - 1\nOUTPUT deleted.ProductName,\n       deleted.MaxRate AS OldRate,\n       inserted.MaxRate AS NewRate\nWHERE MaxRate > 20;',
          after: '<p><code>deleted</code> — строка <b>до</b> изменения, <code>inserted</code> — <b>после</b>. У <code>INSERT</code> есть только <code>inserted</code>, у <code>DELETE</code> — только <code>deleted</code>.</p>' +
            '<p>Место у него твёрдое: после <code>SET</code>, перед <code>FROM</code> и <code>WHERE</code>. Результат можно не только показать, но и сохранить: <code>OUTPUT deleted.* INTO Журнал</code>.</p>'
        },
        {
          t: 'example', title: 'Привычка 4: копия строк перед правкой', write: true,
          html: '<p>Ошибку иногда замечают через неделю, когда <code>ROLLBACK</code> уже не поможет. Поможет копия: <code>SELECT … INTO</code> создаёт новую таблицу и складывает в неё строки.</p>',
          sql: "-- Копия тех строк, которые собираемся менять\nSELECT EmployeeID, Salary\nINTO Employees_20261102\nFROM Employees\nWHERE BranchID = 1;\n\n-- Правка: премию начислили по ошибке, вместо 5% дали 50%\nUPDATE Employees\nSET Salary = Salary * 1.5\nWHERE BranchID = 1;\n\n-- Через неделю: вернуть из копии\nUPDATE e\nSET Salary = b.Salary\nFROM Employees e\nJOIN Employees_20261102 b ON b.EmployeeID = e.EmployeeID;",
          after: '<p>На вкладке «Что изменилось» видна только новая таблица-копия: оклады вернулись к прежним. В копию кладут ключ (<code>EmployeeID</code>) — без него не понять, какой оклад чей. Дата в имени подсказывает, что это и когда можно удалить.</p>'
        },
        {
          t: 'text', title: 'Порядок правки на работе',
          html: '<ol><li>Убедиться, что вы на <b>нужном сервере и в нужной базе</b>. Перепутать рабочую базу с тестовой — классика.</li>' +
            '<li>Написать <code>SELECT</code>, посмотреть на строки, запомнить их число.</li>' +
            '<li>Если строк много или данные важные — скопировать их через <code>SELECT … INTO</code>.</li>' +
            '<li><code>BEGIN TRANSACTION</code>, затем <code>UPDATE</code> или <code>DELETE</code> с <b>тем же</b> <code>WHERE</code>.</li>' +
            '<li>Сравнить число затронутых строк с тем, что было в <code>SELECT</code>.</li>' +
            '<li>Совпало — <code>COMMIT</code>, нет — <code>ROLLBACK</code> и думать.</li></ol>' +
            '<div class="tip"><b>Маленькая хитрость</b>Набирайте команду с конца: сначала <code>WHERE</code>, потом <code>SET</code>. Тогда команды без условия в окне запросов просто не появится, даже если рука дрогнет и нажмёт F5.</div>'
        },
        {
          t: 'quiz', id: 'm16l4q1',
          q: '<p>Что напечатает этот скрипт, если <code>UPDATE</code> изменил 12 строк?</p><pre class="sql">UPDATE Employees SET Salary = Salary + 1000 WHERE BranchID = 1;\nSELECT TOP (3) FullName FROM Employees;\nPRINT @@ROWCOUNT;</pre>',
          options: ['12', '3', '0', '15'],
          answer: 1,
          explain: '@@ROWCOUNT относится к последней команде, а последним был SELECT, который вернул три строки. Поэтому число сохраняют в переменную сразу после UPDATE.'
        },
        {
          t: 'quiz', id: 'm16l4q2',
          q: '<p>Нужно узнать, какими были строки <b>до</b> удаления. Что написать?</p>',
          options: ['<code>DELETE FROM T OUTPUT deleted.* WHERE …</code>', '<code>DELETE FROM T OUTPUT inserted.* WHERE …</code>', '<code>DELETE FROM T WHERE … SELECT deleted</code>', '<code>DELETE * FROM T WHERE …</code>'],
          answer: 0,
          explain: 'У DELETE строки «после» не бывает, поэтому доступна только таблица deleted. OUTPUT стоит перед WHERE.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm16l4t1', title: 'Проверили — сохраняем', write: true,
          text: '<p>Сотрудникам филиала 4 (<code>BranchID</code>) повышают оклад на 5%. Коллега написал скрипт с проверкой, но после его запуска оклады остались прежними. Исправьте скрипт так, чтобы повышение <b>сохранилось</b>. Транзакцию оставьте.</p>',
          starter: 'BEGIN TRANSACTION;\n\nUPDATE Employees\nSET Salary = Salary * 1.05\nWHERE BranchID = 4;\n\nSELECT FullName, Salary FROM Employees WHERE BranchID = 4;\n\nROLLBACK;',
          solution: 'BEGIN TRANSACTION;\n\nUPDATE Employees\nSET Salary = Salary * 1.05\nWHERE BranchID = 4;\n\nSELECT FullName, Salary FROM Employees WHERE BranchID = 4;\n\nCOMMIT;',
          probe: ['SELECT EmployeeID, Salary FROM Employees;'],
          check: { require: [['\\bBEGIN\\s+TRAN', 'Оставьте транзакцию: BEGIN TRANSACTION … COMMIT.']] },
          wrong: ['BEGIN TRANSACTION; UPDATE Employees SET Salary = Salary * 1.05 WHERE BranchID = 4;', 'BEGIN TRANSACTION; UPDATE Employees SET Salary = Salary * 1.05 WHERE BranchID = 4; ROLLBACK;', 'BEGIN TRANSACTION; UPDATE Employees SET Salary = Salary * 1.05; COMMIT;'],
          alsoOk: ['BEGIN TRAN; UPDATE Employees SET Salary *= 1.05 WHERE BranchID = 4; COMMIT TRAN;']
        },
        {
          t: 'task', id: 'm16l4t2', title: 'Отчёт прямо из команды', write: true,
          text: '<p>Продуктам, у которых <code>MaxTermMonths</code> <b>не больше 60</b>, продлите максимальный срок на 12 месяцев. Той же командой, через <code>OUTPUT</code>, выведите таблицу: <code>ProductName</code>, старый срок <code>OldTerm</code>, новый срок <code>NewTerm</code>.</p>',
          solution: 'UPDATE LoanProducts\nSET MaxTermMonths = MaxTermMonths + 12\nOUTPUT deleted.ProductName,\n       deleted.MaxTermMonths AS OldTerm,\n       inserted.MaxTermMonths AS NewTerm\nWHERE MaxTermMonths <= 60;',
          probe: ['SELECT ProductID, MaxTermMonths FROM LoanProducts;'],
          check: { result: true, names: true, require: [['\\bOUTPUT\\b', 'Таблицу верните через OUTPUT.']] },
          hint: 'Старое значение — в deleted, новое — в inserted. OUTPUT стоит между SET и WHERE.',
          wrong: ['UPDATE LoanProducts SET MaxTermMonths = MaxTermMonths + 12 OUTPUT inserted.ProductName, inserted.MaxTermMonths AS OldTerm, deleted.MaxTermMonths AS NewTerm WHERE MaxTermMonths <= 60;', 'UPDATE LoanProducts SET MaxTermMonths = MaxTermMonths + 12 OUTPUT deleted.ProductName, deleted.MaxTermMonths AS OldTerm, inserted.MaxTermMonths AS NewTerm WHERE MaxTermMonths < 60;'],
          alsoOk: ['UPDATE p SET MaxTermMonths += 12 OUTPUT inserted.ProductName, deleted.MaxTermMonths AS OldTerm, inserted.MaxTermMonths AS NewTerm FROM LoanProducts p WHERE p.MaxTermMonths <= 60;']
        },
        {
          t: 'task', id: 'm16l4t3', title: 'Не удалить, а перенести в архив', write: true,
          setup: 'CREATE TABLE RatesArchive (RateDate date NOT NULL, Currency char(3) NOT NULL, Rate decimal(10, 4) NOT NULL);',
          text: '<p>Курсы рубля (<code>Currency = \'RUB\'</code>) за 2025 год нужно <b>перенести</b> из <code>CurrencyRates</code> в пустую таблицу <code>RatesArchive</code> (<code>RateDate</code>, <code>Currency</code>, <code>Rate</code>): в архиве они появятся, а в основной таблице исчезнут. Можно двумя командами, а можно одной — через <code>OUTPUT … INTO</code>.</p>',
          solution: "DELETE FROM CurrencyRates\nOUTPUT deleted.RateDate, deleted.Currency, deleted.Rate\nINTO RatesArchive (RateDate, Currency, Rate)\nWHERE Currency = 'RUB'\n  AND RateDate < '20260101';",
          probe: ['SELECT * FROM RatesArchive;', 'SELECT * FROM CurrencyRates;'],
          hint: 'OUTPUT deleted.… INTO RatesArchive (…) — между DELETE FROM и WHERE.',
          wrong: ["DELETE FROM CurrencyRates OUTPUT deleted.RateDate, deleted.Currency, deleted.Rate INTO RatesArchive (RateDate, Currency, Rate) WHERE Currency = 'RUB';", "INSERT INTO RatesArchive (RateDate, Currency, Rate) SELECT RateDate, Currency, Rate FROM CurrencyRates WHERE Currency = 'RUB' AND RateDate < '20260101';", "DELETE FROM CurrencyRates WHERE Currency = 'RUB' AND RateDate < '20260101'; INSERT INTO RatesArchive (RateDate, Currency, Rate) SELECT RateDate, Currency, Rate FROM CurrencyRates WHERE Currency = 'RUB' AND RateDate < '20260101';"],
          alsoOk: ["BEGIN TRAN; INSERT INTO RatesArchive (RateDate, Currency, Rate) SELECT RateDate, Currency, Rate FROM CurrencyRates WHERE Currency = 'RUB' AND RateDate < '20260101'; DELETE FROM CurrencyRates WHERE Currency = 'RUB' AND RateDate < '20260101'; COMMIT;", "DELETE FROM CurrencyRates OUTPUT deleted.* INTO RatesArchive WHERE Currency = 'RUB' AND YEAR(RateDate) = 2025;"]
        },
        {
          t: 'order', id: 'm16l4t4',
          q: '<p>Нужно исправить статус у 40 операций на рабочей базе. Расставьте шаги.</p>',
          items: ['SELECT с условием: убедиться, что строк ровно 40', 'BEGIN TRANSACTION', 'UPDATE с тем же условием', 'Проверить, что затронуто 40 строк', 'COMMIT'],
          explain: 'SELECT идёт до транзакции: пока вы разглядываете строки, никто не должен вас ждать. COMMIT — только после проверки числа.'
        },
        {
          t: 'task', id: 'm16l4t5', title: 'Копия и правка', write: true,
          text: '<p>Перед индексацией сохраните ставки: создайте таблицу <code>LoanProducts_old</code> со столбцами <code>ProductID</code>, <code>MinRate</code>, <code>MaxRate</code> и <b>всеми</b> продуктами. После этого поднимите в <code>LoanProducts</code> обе ставки на 1 у продуктов, где <code>MinRate</code> меньше 15.</p>',
          solution: 'SELECT ProductID, MinRate, MaxRate\nINTO LoanProducts_old\nFROM LoanProducts;\n\nUPDATE LoanProducts\nSET MinRate = MinRate + 1,\n    MaxRate = MaxRate + 1\nWHERE MinRate < 15;',
          probe: ['SELECT * FROM LoanProducts_old;', 'SELECT * FROM LoanProducts;'],
          hint: 'Порядок важен: сначала копия, потом правка.',
          wrong: ['UPDATE LoanProducts SET MinRate = MinRate + 1, MaxRate = MaxRate + 1 WHERE MinRate < 15; SELECT ProductID, MinRate, MaxRate INTO LoanProducts_old FROM LoanProducts;', 'SELECT ProductID, MinRate, MaxRate INTO LoanProducts_old FROM LoanProducts; UPDATE LoanProducts SET MinRate = MinRate + 1 WHERE MinRate < 15;', 'SELECT ProductID, MinRate, MaxRate INTO LoanProducts_old FROM LoanProducts; UPDATE LoanProducts SET MinRate = MinRate + 1 WHERE MinRate < 15; UPDATE LoanProducts SET MaxRate = MaxRate + 1 WHERE MinRate < 15;'],
          alsoOk: ['CREATE TABLE LoanProducts_old (ProductID int, MinRate decimal(5, 2), MaxRate decimal(5, 2)); INSERT INTO LoanProducts_old SELECT ProductID, MinRate, MaxRate FROM LoanProducts; UPDATE LoanProducts SET MinRate += 1, MaxRate += 1 WHERE MinRate < 15;']
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm16hw1', title: 'Открыть счёт', write: true,
      text: '<p>Клиент 45 открывает первый счёт. Добавьте строку в <code>Accounts</code>: <code>AccountID</code> — 1355, <code>AccountNumber</code> — 1250436029787799, валюта — KGS, <code>AccountType</code> — <b>Текущий</b>, дата открытия — 2 ноября 2026, остаток — 0. Счёт не закрыт.</p>',
      solution: "INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance)\nVALUES (1355, '1250436029787799', 45, 'KGS', N'Текущий', '20261102', 0);",
      probe: ['SELECT * FROM Accounts WHERE AccountID >= 1354;'],
      hint: 'Счёт не закрыт — значит, дату закрытия можно просто не называть.',
      wrong: ["INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, CloseDate, Balance) VALUES (1355, '1250436029787799', 45, 'KGS', N'Текущий', '20261102', '20261102', 0);", "INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate, Balance) VALUES (1355, '1250436029787799', 45, 'KGS', N'Текущий', '20260211', 0);"],
      alsoOk: ["INSERT INTO Accounts VALUES (1355, '1250436029787799', 45, 'KGS', N'Текущий', '2026-11-02', NULL, 0);"]
    },
    {
      id: 'm16hw2', title: 'Курсы на выходные', write: true,
      text: '<p>В выходные курсы не устанавливают, но отчёту нужны все дни. Добавьте в <code>CurrencyRates</code> строки за субботу <b>31 октября</b> и воскресенье <b>1 ноября 2026</b>: курсы всех трёх валют — те же, что были в пятницу, 30 октября. Числа руками не переписывайте, возьмите их запросом.</p>',
      solution: "INSERT INTO CurrencyRates (RateDate, Currency, Rate)\nSELECT d.RateDate, r.Currency, r.Rate\nFROM CurrencyRates r\nCROSS JOIN (VALUES (CAST('20261031' AS date)), (CAST('20261101' AS date))) AS d(RateDate)\nWHERE r.RateDate = '20261030';",
      probe: ["SELECT * FROM CurrencyRates WHERE RateDate >= '20261029';", 'SELECT COUNT(*) AS Cnt FROM CurrencyRates;'],
      check: { require: [['\\bSELECT\\b', 'Возьмите курсы запросом: INSERT … SELECT.']] },
      hint: 'В SELECT на месте даты может стоять просто \'20261031\'. Две даты — два INSERT или соединение со списком дат.',
      wrong: ["INSERT INTO CurrencyRates (RateDate, Currency, Rate) SELECT '20261031', Currency, Rate FROM CurrencyRates WHERE RateDate = '20261030';", "INSERT INTO CurrencyRates (RateDate, Currency, Rate) SELECT '20261031', Currency, Rate FROM CurrencyRates WHERE RateDate >= '20261029'; INSERT INTO CurrencyRates (RateDate, Currency, Rate) SELECT '20261101', Currency, Rate FROM CurrencyRates WHERE RateDate = '20261030';"],
      alsoOk: ["INSERT INTO CurrencyRates (RateDate, Currency, Rate) SELECT '20261031', Currency, Rate FROM CurrencyRates WHERE RateDate = '20261030'; INSERT INTO CurrencyRates (RateDate, Currency, Rate) SELECT '20261101', Currency, Rate FROM CurrencyRates WHERE RateDate = '20261030';", "INSERT INTO CurrencyRates (RateDate, Currency, Rate) SELECT DATEADD(day, n.N, r.RateDate), r.Currency, r.Rate FROM CurrencyRates r JOIN (VALUES (1), (2)) n(N) ON 1 = 1 WHERE r.RateDate = '20261030';"]
    },
    {
      id: 'm16hw3', title: 'Индексация окладов', write: true,
      text: '<p>Правление утвердило повышение окладов: <b>операционистам и кассирам</b> — на 15%, <b>кредитным специалистам</b> — на 10%, <b>директорам филиалов</b> (<code>Position = N\'Директор филиала\'</code>) — на 5%. Остальных не трогать. Сделайте это <b>одной</b> командой <code>UPDATE</code>: две команды подряд легко повысят кого-нибудь дважды.</p>',
      solution: "UPDATE Employees\nSET Salary = Salary * CASE\n                          WHEN Position IN (N'Операционист', N'Кассир') THEN 1.15\n                          WHEN Position = N'Кредитный специалист' THEN 1.10\n                          WHEN Position = N'Директор филиала' THEN 1.05\n                          ELSE 1\n                      END;",
      probe: ['SELECT EmployeeID, Salary FROM Employees;'],
      check: { forbid: [['UPDATE[\\s\\S]*UPDATE', 'Нужна одна команда UPDATE с CASE.']] },
      hint: 'CASE вернёт множитель. Что он вернёт тем, кого не трогаем?',
      wrong: ["UPDATE Employees SET Salary = Salary * CASE WHEN Position IN (N'Операционист', N'Кассир') THEN 1.15 WHEN Position = N'Кредитный специалист' THEN 1.10 ELSE 1.05 END;", "UPDATE Employees SET Salary = Salary * CASE WHEN Position IN (N'Операционист', N'Кассир') THEN 1.15 WHEN Position = N'Кредитный специалист' THEN 1.10 WHEN Position = N'Директор филиала' THEN 1.05 END;", "UPDATE Employees SET Salary = Salary * CASE WHEN Position = N'Операционист' THEN 1.15 WHEN Position = N'Кредитный специалист' THEN 1.10 WHEN Position = N'Директор филиала' THEN 1.05 ELSE 1 END;"],
      alsoOk: ["UPDATE Employees SET Salary = CASE Position WHEN N'Операционист' THEN Salary * 1.15 WHEN N'Кассир' THEN Salary * 1.15 WHEN N'Кредитный специалист' THEN Salary * 1.1 ELSE Salary * 1.05 END WHERE Position IN (N'Операционист', N'Кассир', N'Кредитный специалист', N'Директор филиала');", "UPDATE e SET Salary = e.Salary * v.K FROM Employees e JOIN (VALUES (N'Операционист', 1.15), (N'Кассир', 1.15), (N'Кредитный специалист', 1.10), (N'Директор филиала', 1.05)) v(Position, K) ON v.Position = e.Position;"]
    },
    {
      id: 'm16hw4', title: 'Привести города в порядок', write: true,
      text: '<p>В выгрузке <code>ImportRaw</code> города записаны как попало. Приведите столбец <code>RawCity</code> к виду справочника:</p>' +
        '<ul><li>уберите пробелы по краям <b>у всех</b> строк;</li><li><code>бишкек</code>, <code>БИШКЕК</code> и <code>Bishkek</code> превратите в <b>Бишкек</b>;</li><li><code>ош</code> и <code>г. Ош</code> — в <b>Ош</b>;</li><li><code>джалал-абад</code> — в <b>Джалал-Абад</b>.</li></ul>' +
        '<p>Команд может быть несколько. Остальные столбцы не меняйте. Регистр букв сервер при сравнении не различает: <code>N\'бишкек\' = N\'БИШКЕК\'</code>.</p>',
      solution: "UPDATE ImportRaw\nSET RawCity = CASE\n                  WHEN TRIM(RawCity) IN (N'бишкек', N'Bishkek') THEN N'Бишкек'\n                  WHEN TRIM(RawCity) IN (N'ош', N'г. Ош') THEN N'Ош'\n                  WHEN TRIM(RawCity) = N'джалал-абад' THEN N'Джалал-Абад'\n                  ELSE TRIM(RawCity)\n              END;",
      probe: ['SELECT RowID, RawCity FROM ImportRaw;', 'SELECT RowID, RawName, RawPhone, RawAmount FROM ImportRaw;'],
      hint: 'Сначала TRIM всем, потом замены. Или один UPDATE с CASE, где в ELSE стоит TRIM(RawCity).',
      wrong: ["UPDATE ImportRaw SET RawCity = N'Бишкек' WHERE RawCity IN (N'бишкек', N'Bishkek'); UPDATE ImportRaw SET RawCity = N'Ош' WHERE RawCity IN (N'ош', N'г. Ош'); UPDATE ImportRaw SET RawCity = N'Джалал-Абад' WHERE RawCity = N'джалал-абад';", "UPDATE ImportRaw SET RawCity = CASE WHEN TRIM(RawCity) IN (N'бишкек', N'Bishkek') THEN N'Бишкек' WHEN TRIM(RawCity) IN (N'ош', N'г. Ош') THEN N'Ош' ELSE N'Джалал-Абад' END;"],
      alsoOk: ["UPDATE ImportRaw SET RawCity = TRIM(RawCity); UPDATE ImportRaw SET RawCity = N'Бишкек' WHERE RawCity IN (N'бишкек', N'Bishkek'); UPDATE ImportRaw SET RawCity = N'Ош' WHERE RawCity LIKE N'%ош'; UPDATE ImportRaw SET RawCity = N'Джалал-Абад' WHERE RawCity = N'джалал-абад';"]
    },
    {
      id: 'm16hw5', title: 'Удалить тестового клиента', write: true,
      text: '<p>Клиент 27 завели для проверки, реальных денег у него нет. Удалите его из базы вместе со счетами и операциями по этим счетам. Кредитов у него не было. Другие клиенты пострадать не должны.</p>',
      solution: 'DELETE t\nFROM Transactions t\nJOIN Accounts a ON a.AccountID = t.AccountID\nWHERE a.ClientID = 27;\n\nDELETE FROM Accounts\nWHERE ClientID = 27;\n\nDELETE FROM Clients\nWHERE ClientID = 27;',
      probe: ['SELECT ClientID FROM Clients;', 'SELECT AccountID FROM Accounts;', 'SELECT COUNT(*) AS Cnt FROM Transactions;'],
      hint: 'В операциях нет номера клиента, есть только номер счёта. Дойти до клиента поможет JOIN или подзапрос.',
      wrong: ['DELETE FROM Clients WHERE ClientID = 27;', 'DELETE FROM Transactions WHERE AccountID IN (SELECT AccountID FROM Accounts WHERE ClientID = 27); DELETE FROM Accounts WHERE ClientID = 27;'],
      alsoOk: ['BEGIN TRAN; DELETE FROM Transactions WHERE AccountID IN (SELECT AccountID FROM Accounts WHERE ClientID = 27); DELETE FROM Accounts WHERE ClientID = 27; DELETE FROM Clients WHERE ClientID = 27; COMMIT;']
    },
    {
      id: 'm16hw6', title: 'Закрыть счёт и перевести остаток', write: true,
      text: '<p>Клиент 23 закрывает рублёвый счёт и хочет получить деньги на сомовый. Остаток на счёте <b>1039</b> — 5 404.34 рубля. Операционист договорился о курсе 1.0975 сома за рубль: это <b>5 931.26</b> сома. Проведите всё в <b>одной транзакции</b>:</p>' +
        '<ol><li>на счёте 1037 увеличьте остаток на 5931.26;</li><li>у счёта 1039 поставьте остаток 0 и дату закрытия 2 ноября 2026;</li><li>запишите в <code>Transactions</code> операцию: <code>TransactionID</code> — 510217, счёт 1037, время — 2 ноября 2026 10:00, сумма 5931.26, тип — <b>Перевод входящий</b>, канал — <b>Касса</b>, статус — <b>Проведена</b>, описание — <b>Закрытие счёта 1039</b>. Категории у операции нет.</li></ol>' +
        '<p>Если сломается один шаг, деньги не должны потеряться на полпути: для этого и нужна транзакция.</p>',
      solution: "BEGIN TRANSACTION;\n\nUPDATE Accounts\nSET Balance = Balance + 5931.26\nWHERE AccountID = 1037;\n\nUPDATE Accounts\nSET Balance = 0,\n    CloseDate = '20261102'\nWHERE AccountID = 1039;\n\nINSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status, Description)\nVALUES (510217, 1037, '20261102 10:00', 5931.26, N'Перевод входящий', N'Касса', N'Проведена', N'Закрытие счёта 1039');\n\nCOMMIT;",
      probe: ['SELECT AccountID, Balance, CloseDate FROM Accounts;', 'SELECT * FROM Transactions WHERE TransactionID > 510216;'],
      check: { require: [['\\bBEGIN\\s+TRAN', 'Все три шага должны быть внутри одной транзакции: BEGIN TRANSACTION … COMMIT.']] },
      hint: 'BEGIN TRANSACTION, два UPDATE, один INSERT, COMMIT. Дата и время вместе: \'20261102 10:00\'.',
      wrong: ["BEGIN TRANSACTION; UPDATE Accounts SET Balance = 5931.26 WHERE AccountID = 1037; UPDATE Accounts SET Balance = 0, CloseDate = '20261102' WHERE AccountID = 1039; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status, Description) VALUES (510217, 1037, '20261102 10:00', 5931.26, N'Перевод входящий', N'Касса', N'Проведена', N'Закрытие счёта 1039'); COMMIT;", "BEGIN TRANSACTION; UPDATE Accounts SET Balance = Balance + 5931.26 WHERE AccountID = 1037; UPDATE Accounts SET Balance = 0, CloseDate = '20261102' WHERE AccountID = 1039; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status, Description) VALUES (510217, 1037, '20261102 10:00', 5931.26, N'Перевод входящий', N'Касса', N'Проведена', N'Закрытие счёта 1039');", "UPDATE Accounts SET Balance = Balance + 5931.26 WHERE AccountID = 1037; UPDATE Accounts SET Balance = 0, CloseDate = '20261102' WHERE AccountID = 1039; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status, Description) VALUES (510217, 1037, '20261102 10:00', 5931.26, N'Перевод входящий', N'Касса', N'Проведена', N'Закрытие счёта 1039');"],
      alsoOk: ["BEGIN TRAN; INSERT INTO Transactions VALUES (510217, 1037, '2026-11-02T10:00:00', 5931.26, N'Перевод входящий', N'Касса', NULL, N'Проведена', N'Закрытие счёта 1039'); UPDATE Accounts SET Balance += CASE AccountID WHEN 1037 THEN 5931.26 ELSE -Balance END, CloseDate = CASE AccountID WHEN 1039 THEN '20261102' END WHERE AccountID IN (1037, 1039); COMMIT TRAN;"]
    }
  ]
});
