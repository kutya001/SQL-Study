/* Модуль 18. Таблицы: CREATE, ALTER, DROP */
(function () {
  // Проверка устройства таблицы: столбцы, типы, обязательность. Порядок столбцов и имена ограничений не сравниваются
  function cols(table, msg) {
    var p = table.split('.'), name = p.pop();
    return { sql: "SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH AS MaxLen, NUMERIC_PRECISION AS Prec, NUMERIC_SCALE AS Scale, IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = '" + name + "'" + (p.length ? " AND TABLE_SCHEMA = '" + p[0] + "'" : '') + ';', msg: msg || 'Проверьте столбцы таблицы ' + table + ': имена, типы, NULL и NOT NULL' };
  }

  COURSE.addModule({
    id: 'm18', num: 18, part: 'dev',
    title: 'Таблицы: CREATE, ALTER, DROP',
    short: 'Создать таблицу с нуля, выбрать типы, поменять её устройство на ходу и прочитать, как она устроена.',
    goal: '<p>Раньше таблицы были готовы, и вы работали с тем, что есть. Теперь вы сами решаете, <b>какие столбцы нужны</b>, какого они типа и что в них нельзя писать. А когда требования поменяются — научитесь менять устройство таблицы, в которой уже лежат данные. Всё по-прежнему на копии базы: создавайте, ломайте, удаляйте.</p>',
    read: [
      ['Документация Microsoft: CREATE TABLE', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/create-table-transact-sql'],
      ['Документация Microsoft: ALTER TABLE', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/alter-table-transact-sql'],
      ['Документация Microsoft: типы данных', 'https://learn.microsoft.com/ru-ru/sql/t-sql/data-types/data-types-transact-sql'],
      ['Документация Microsoft: вычисляемые столбцы', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/tables/specify-computed-columns-in-a-table'],
      ['Документация Microsoft: разреженные столбцы', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/tables/use-sparse-columns']
    ],
    lessons: [
      /* ==================== Урок 1 ==================== */
      {
        id: 'm18l1', title: 'База, схема и CREATE TABLE', minutes: 16,
        steps: [
          {
            t: 'text', title: 'Где живёт таблица',
            html: '<p>Сервер похож на бизнес-центр. В нём несколько организаций — это <b>базы данных</b>. Внутри организации есть отделы — это <b>схемы</b> (schema). А в отделе стоят шкафы с папками — это <b>таблицы</b>.</p>' +
              '<p>Отсюда полное имя таблицы: база, схема, таблица.</p>' +
              '<pre class="sql">SELECT * FROM Bank.dbo.Clients;</pre>' +
              '<p>Схема <code>dbo</code> есть в каждой базе. Если схему не назвать, сервер обычно ищет в ней, поэтому вы её до сих пор не писали.</p>' +
              '<p>Сама база создаётся командой <code>CREATE DATABASE Cafe;</code>. О её файлах и настройках — модуль 28. Здесь мы работаем внутри готовой базы <code>Bank</code> и создаём таблицы в ней.</p>'
          },
          {
            t: 'example', title: 'Первая своя таблица', write: true,
            html: '<p>Банк решил вести учёт банкоматов. На листе Excel вы написали бы заголовки. В базе к каждому заголовку добавляют <b>тип</b> и ответ на вопрос «можно ли оставить пустым»:</p>',
            sql: "CREATE TABLE Atms (\n    AtmID       int           NOT NULL PRIMARY KEY,\n    City        nvarchar(50)  NOT NULL,\n    Address     nvarchar(100) NOT NULL,\n    InstalledOn date          NOT NULL,\n    Note        nvarchar(200) NULL\n);\n\nINSERT INTO Atms (AtmID, City, Address, InstalledOn)\nVALUES (1, N'Бишкек', N'пр. Чуй, 101', '20240315'),\n       (2, N'Ош', N'ул. Ленина, 205', '20250901');\n\nSELECT * FROM Atms;",
            after: '<p>Таблица создана пустой, строки мы добавили следующей командой. На вкладке «Что изменилось» видно и устройство таблицы, и её содержимое.</p>' +
              '<p>Попробуйте вставить банкомат без города или с адресом длиннее ста букв: таблица сама не пустит плохие данные.</p>'
          },
          {
            t: 'text', title: 'Из чего состоит описание столбца',
            html: '<pre class="sql">City   nvarchar(50)   NOT NULL</pre>' +
              '<ul><li><b>Имя.</b> Латиницей, без пробелов, понятное через год: <code>InstalledOn</code>, а не <code>dt2</code>. Русские имена работают, но их неудобно набирать, а с пробелом внутри придётся всегда писать квадратные скобки.</li>' +
              '<li><b>Тип.</b> Что здесь лежит и сколько помещается. О выборе — следующий урок.</li>' +
              '<li><b>NULL или NOT NULL.</b> Можно ли оставить пустым. Если не написать ничего, сервер обычно разрешит <code>NULL</code>. Поэтому пишите всегда и явно.</li>' +
              '<li><b>PRIMARY KEY</b> — первичный ключ: значение не повторяется и не бывает пустым. По нему строку узнают. Ключам посвящён модуль 19.</li>' +
              '<li><b>IDENTITY(1,1)</b> — номер ставит сам сервер: начать с 1, прибавлять по 1. Пишут сразу после типа: <code>ID int IDENTITY(1,1) NOT NULL PRIMARY KEY</code>. В <code>INSERT</code> такой столбец не называют.</li></ul>' +
              '<p>Столбцы разделяют запятые, после последнего запятая не нужна.</p>' +
              '<div class="tip"><b>С чего начать</b>Спросите про каждый столбец: «Что я буду делать, если здесь пусто?» Если ответа нет — столбец <code>NOT NULL</code>. Пустые значения потом догоняют в каждом отчёте.</div>'
          },
          {
            t: 'example', title: 'Скрипт, который можно запускать дважды', write: true,
            setup: "CREATE TABLE Atms (AtmID int NOT NULL PRIMARY KEY, City nvarchar(20) NOT NULL);\nINSERT INTO Atms (AtmID, City) VALUES (1, N'Бишкек');",
            html: '<p>Таблица <code>Atms</code> уже есть, но устроена не так, как нужно. Создать вторую с тем же именем нельзя. Поэтому старую сначала убирают:</p>',
            sql: "DROP TABLE IF EXISTS Atms;\n\nCREATE TABLE Atms (\n    AtmID   int           NOT NULL PRIMARY KEY,\n    City    nvarchar(50)  NOT NULL,\n    Address nvarchar(100) NOT NULL\n);\n\nSELECT * FROM Atms;",
            after: '<p><code>DROP TABLE</code> удаляет таблицу <b>вместе с данными</b>: Бишкека в новой таблице уже нет. Уберите первую строку — получите ошибку 2714: имя занято.</p>' +
              '<p><code>IF EXISTS</code> (есть с версии 2016) означает «если такая есть»: без него удаление несуществующей таблицы закончится ошибкой 3701.</p>' +
              '<p>На рабочей базе так поступают только с таблицами, которых не жалко: пробными и промежуточными. Таблицу с нужными данными не пересоздают, а меняют — это урок 3.</p>'
          },
          {
            t: 'example', title: 'Удалить нужную таблицу не получится', write: true, expectError: true,
            sql: 'DROP TABLE Clients;',
            after: '<p>Ошибка 3726: на клиентов ссылаются счета и кредиты. База защищает связи так же, как при <code>DELETE</code>. А вот <code>Transactions</code>, на которую никто не ссылается, удалится без единого вопроса — со всеми десятью тысячами операций.</p>'
          },
          {
            t: 'example', title: 'Своя схема', write: true,
            html: '<p>Отдел кадров просит таблицу отпусков, но не хочет, чтобы она терялась среди банковских. Для неё заведём отдельную схему:</p>',
            sql: "CREATE SCHEMA hr;\nGO\n\nCREATE TABLE hr.Vacations (\n    VacationID int  NOT NULL PRIMARY KEY,\n    EmployeeID int  NOT NULL,\n    StartsOn   date NOT NULL,\n    DaysCnt    int  NOT NULL\n);\n\nINSERT INTO hr.Vacations (VacationID, EmployeeID, StartsOn, DaysCnt)\nVALUES (1, 13, '20261207', 14);\n\nSELECT * FROM hr.Vacations;",
            after: '<p>Теперь имя пишем полностью: <code>hr.Vacations</code>. Уберите <code>hr.</code> из последнего запроса — таблица «пропадёт»: сервер ищет её в <code>dbo</code>.</p>' +
              '<p><code>GO</code> — не команда SQL, а разделитель: «выполни всё, что выше, потом продолжай». <code>CREATE SCHEMA</code> должна быть одна в своём куске скрипта, поэтому после неё стоит <code>GO</code>. Удобна схема и для прав: доступ выдают сразу ко всему, что в ней лежит.</p>'
          },
          {
            t: 'quiz', id: 'm18l1q1',
            q: '<p>В <code>CREATE TABLE</code> написали <code>Phone varchar(20)</code> и больше ничего. Можно ли вставить строку без телефона?</p>',
            options: ['Нет: по умолчанию столбец обязателен', 'Да: если не указано NOT NULL, пустое значение обычно разрешено', 'Да, но сервер запишет пустую строку', 'Команда не выполнится: нужно указать NULL или NOT NULL'],
            answer: 1,
            explain: 'Без указания столбец принимает NULL. Чтобы не гадать и не зависеть от настроек, пишите NULL или NOT NULL у каждого столбца.'
          },
          {
            t: 'quiz', id: 'm18l1q2',
            q: '<p>Нужно убрать все строки из <code>Atms</code>, но саму таблицу оставить. Какая команда <b>не</b> подойдёт?</p>',
            options: ['<code>DELETE FROM Atms;</code>', '<code>TRUNCATE TABLE Atms;</code>', '<code>DROP TABLE Atms;</code>', 'Подойдут все три'],
            answer: 2,
            explain: 'DELETE и TRUNCATE убирают строки, DROP — саму таблицу вместе со строками и всеми настройками.'
          }
        ],
        training: [
          {
            t: 'task', id: 'm18l1t1', title: 'Таблица курьеров', write: true,
            text: '<p>Банк заводит доставку карт. Создайте таблицу <code>Couriers</code>:</p>' +
              '<table><tr><th>Столбец</th><th>Тип</th><th>Пусто?</th></tr>' +
              '<tr><td><code>CourierID</code></td><td><code>int</code>, первичный ключ</td><td>нельзя</td></tr>' +
              '<tr><td><code>FullName</code></td><td><code>nvarchar(100)</code></td><td>нельзя</td></tr>' +
              '<tr><td><code>Phone</code></td><td><code>varchar(20)</code></td><td>нельзя</td></tr>' +
              '<tr><td><code>FiredOn</code></td><td><code>date</code></td><td>можно</td></tr></table>',
            solution: 'CREATE TABLE Couriers (\n    CourierID int           NOT NULL PRIMARY KEY,\n    FullName  nvarchar(100) NOT NULL,\n    Phone     varchar(20)   NOT NULL,\n    FiredOn   date          NULL\n);',
            probe: [cols('Couriers'), { sql: "INSERT INTO Couriers (CourierID, FullName, Phone) VALUES (1, N'Айбек', '0555 100200');", msg: 'Курьер без даты увольнения должен добавляться.' }, { sql: "INSERT INTO Couriers (CourierID, FullName, Phone) VALUES (1, N'Другой', '0700 300400');", msg: 'CourierID — первичный ключ: повторный номер должен быть запрещён.' }],
            hint: 'Имя, тип, NULL или NOT NULL. Слова PRIMARY KEY — после NOT NULL у первого столбца.',
            wrong: ['CREATE TABLE Couriers (CourierID int NOT NULL, FullName nvarchar(100) NOT NULL, Phone varchar(20) NOT NULL, FiredOn date NULL);', 'CREATE TABLE Couriers (CourierID int NOT NULL PRIMARY KEY, FullName nvarchar(100), Phone varchar(20), FiredOn date);', 'CREATE TABLE Couriers (CourierID int NOT NULL PRIMARY KEY, FullName nvarchar(100) NOT NULL, Phone varchar(20) NOT NULL, FiredOn date NOT NULL);'],
            alsoOk: ['CREATE TABLE dbo.Couriers (Phone varchar(20) NOT NULL, CourierID int PRIMARY KEY, FullName nvarchar(100) NOT NULL, FiredOn date);', 'CREATE TABLE Couriers (CourierID int NOT NULL, FullName nvarchar(100) NOT NULL, Phone varchar(20) NOT NULL, FiredOn date NULL, CONSTRAINT PK_Couriers PRIMARY KEY (CourierID));']
          },
          {
            t: 'task', id: 'm18l1t2', title: 'Почините скрипт', write: true,
            text: '<p>Скрипт коллеги должен создать таблицу <code>Safes</code> с ячейками хранения, но не выполняется: в нём <b>две</b> ошибки. Имена и типы столбцов верные.</p>',
            starter: 'CREATE TABLE Safes (\n    SafeID   int NOT NULL PRIMARY KEY,\n    BranchID int NOT NULL\n    SizeCm   nvarchar(20) NOT NULL,\n    ClientID int NULL,\n;',
            solution: 'CREATE TABLE Safes (\n    SafeID   int NOT NULL PRIMARY KEY,\n    BranchID int NOT NULL,\n    SizeCm   nvarchar(20) NOT NULL,\n    ClientID int NULL\n);',
            probe: [cols('Safes'), { sql: "INSERT INTO Safes (SafeID, BranchID, SizeCm) VALUES (1, 1, N'30×40');", msg: 'Свободная ячейка — без клиента — должна добавляться.' }],
            hint: 'Проверьте запятые в конце каждой строки и скобки.',
            wrong: ['CREATE TABLE Safes (SafeID int NOT NULL PRIMARY KEY, BranchID int NOT NULL, ClientID int NULL);', 'CREATE TABLE Safes (SafeID int NOT NULL PRIMARY KEY, BranchID int NOT NULL, SizeCm nvarchar(20) NOT NULL, ClientID int NOT NULL);'],
            alsoOk: ['DROP TABLE IF EXISTS Safes; CREATE TABLE Safes (SafeID int NOT NULL PRIMARY KEY, BranchID int NOT NULL, SizeCm nvarchar(20) NOT NULL, ClientID int NULL);']
          },
          {
            t: 'task', id: 'm18l1t3', title: 'Таблица для аудита', write: true,
            text: '<p>Внутренний аудит просит свою схему. Создайте схему <code>audit</code>, а в ней — таблицу <code>Checks</code>: <code>CheckID</code> — <code>int</code>, первичный ключ; <code>BranchID</code> — <code>int</code>, обязательный; <code>CheckedOn</code> — <code>date</code>, обязательный; <code>Result</code> — <code>nvarchar(200)</code>, может быть пустым.</p>',
            solution: 'CREATE SCHEMA audit;\nGO\n\nCREATE TABLE audit.Checks (\n    CheckID   int           NOT NULL PRIMARY KEY,\n    BranchID  int           NOT NULL,\n    CheckedOn date          NOT NULL,\n    Result    nvarchar(200) NULL\n);',
            probe: [cols('audit.Checks'), { sql: "INSERT INTO audit.Checks (CheckID, BranchID, CheckedOn) VALUES (1, 4, '20261102');", msg: 'Проверка без результата должна добавляться.' }],
            hint: 'После CREATE SCHEMA поставьте GO на отдельной строке. Имя таблицы — вместе со схемой.',
            wrong: ['CREATE SCHEMA audit;\nGO\nCREATE TABLE Checks (CheckID int NOT NULL PRIMARY KEY, BranchID int NOT NULL, CheckedOn date NOT NULL, Result nvarchar(200) NULL);', 'CREATE TABLE audit.Checks (CheckID int NOT NULL PRIMARY KEY, BranchID int NOT NULL, CheckedOn date NOT NULL, Result nvarchar(200) NULL);']
          },
          {
            t: 'quiz', id: 'm18l1t4',
            q: '<p>Скрипт <code>CREATE TABLE Report (…)</code> выполнили утром, а вечером он падает с ошибкой 2714. Что случилось?</p>',
            options: ['Утром таблица уже создана, второй раз с тем же именем нельзя', 'Таблицы удаляются сами в конце дня', 'Нет прав на создание таблиц', 'В имени таблицы опечатка'],
            answer: 0,
            explain: 'Обычная таблица живёт, пока её не удалят. Если её можно пересоздать без потерь, в начало скрипта ставят DROP TABLE IF EXISTS Report;'
          },
          {
            t: 'task', id: 'm18l1t5', title: 'Уборка', write: true,
            setup: "CREATE TABLE Tmp_Import (ID int);\nCREATE TABLE Tmp_Clients (ID int NOT NULL PRIMARY KEY);\nCREATE TABLE Tmp_Phones (ClientID int NOT NULL REFERENCES Tmp_Clients (ID), Phone varchar(20));",
            text: '<p>После загрузки остались временные таблицы <code>Tmp_Import</code>, <code>Tmp_Clients</code> и <code>Tmp_Phones</code>. Удалите все три. <code>Tmp_Phones</code> ссылается на <code>Tmp_Clients</code> внешним ключом — порядок важен.</p>',
            solution: 'DROP TABLE Tmp_Import;\nDROP TABLE Tmp_Phones;\nDROP TABLE Tmp_Clients;',
            probe: ["SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME LIKE 'Tmp%';", "SELECT COUNT(*) AS Cnt FROM INFORMATION_SCHEMA.TABLES;"],
            hint: 'Как и со строками: сначала тот, кто ссылается.',
            wrong: ['DROP TABLE Tmp_Import; DROP TABLE Tmp_Phones;', 'DELETE FROM Tmp_Import; DELETE FROM Tmp_Phones; DELETE FROM Tmp_Clients;', 'DROP TABLE Tmp_Import, Tmp_Clients, Tmp_Phones;'],
            alsoOk: ['DROP TABLE IF EXISTS Tmp_Phones, Tmp_Clients, Tmp_Import;']
          }
        ]
      },
      /* ==================== Урок 2 ==================== */
      {
        id: 'm18l2', title: 'Типы данных: как выбрать', minutes: 18,
        steps: [
          {
            t: 'text', title: 'Тип — это обещание',
            html: '<p>Тип столбца решает три вещи сразу: <b>что</b> в него можно записать, <b>сколько места</b> это займёт и <b>как точно</b> будет считаться. Поменять тип потом можно, но в таблице уже миллион строк, отчёты и программы.</p>' +
              '<p>Перед каждым столбцом задайте три вопроса:</p>' +
              '<ol><li>Это число, текст или дата? Складывать и умножать буду?</li><li>Какое <b>самое большое</b> значение возможно через десять лет?</li><li>Нужна ли точность до тыйына, до секунды?</li></ol>'
          },
          {
            t: 'example', title: 'Деньги во float',
            setup: 'CREATE TABLE Tips (PayFloat float NOT NULL, PayDecimal decimal(18, 2) NOT NULL);\nINSERT INTO Tips (PayFloat, PayDecimal) VALUES (0.1, 0.1), (0.2, 0.2);',
            html: '<p>В таблице <code>Tips</code> одни и те же суммы, 0.10 и 0.20 сома, записаны в столбцы двух типов: <code>float</code> и <code>decimal(18, 2)</code>.</p>',
            sql: "SELECT SUM(PayFloat) AS FloatSum,\n       IIF(SUM(PayFloat) = 0.3, N'равно 0.3', N'не равно 0.3') AS FloatCheck,\n       SUM(PayDecimal) AS DecimalSum,\n       IIF(SUM(PayDecimal) = 0.3, N'равно 0.3', N'не равно 0.3') AS DecimalCheck\nFROM Tips;",
            after: '<p>На экране у обоих 0.3, но <code>float</code> хранит число <b>приблизительно</b>: внутри 0.30000000000000004. Для расстояний и температуры это не беда, а в бухгалтерии отчёт однажды не сойдётся на тыйын.</p>' +
              '<p>Деньги — всегда <code>decimal</code>. Запись <code>decimal(18, 2)</code> читается так: всего 18 цифр, из них 2 после точки. Без скобок получится <code>decimal(18, 0)</code>, и тыйыны пропадут при округлении.</p>'
          },
          {
            t: 'text', title: 'Числа',
            html: '<table><tr><th>Тип</th><th>Что помещается</th><th>Байт</th><th>Для чего</th></tr>' +
              '<tr><td><code>bit</code></td><td>0, 1, NULL</td><td>1 байт на восемь таких столбцов</td><td>да / нет</td></tr>' +
              '<tr><td><code>tinyint</code></td><td>0 … 255</td><td>1</td><td>возраст, номер месяца</td></tr>' +
              '<tr><td><code>smallint</code></td><td>± 32 767</td><td>2</td><td>год, номер кабинета</td></tr>' +
              '<tr><td><code>int</code></td><td>± 2,1 миллиарда</td><td>4</td><td>обычный выбор для номеров и количеств</td></tr>' +
              '<tr><td><code>bigint</code></td><td>± 9 квинтиллионов</td><td>8</td><td>номера операций, очень большие счётчики</td></tr>' +
              '<tr><td><code>decimal(p, s)</code></td><td>до 38 цифр, точно</td><td>5–17</td><td>деньги, курсы, проценты, вес</td></tr>' +
              '<tr><td><code>float</code></td><td>огромный диапазон, приблизительно</td><td>8</td><td>измерения, научные расчёты</td></tr></table>' +
              '<div class="warn"><b>А тип money?</b>Он есть, и хранит четыре знака после точки. Но при делении и умножении теряет точность: <code>100 / 3 * 3</code> в <code>money</code> даёт 99.9999. Документация Microsoft советует для расчётов <code>decimal</code>.</div>'
          },
          {
            t: 'example', title: 'Когда int уже мал', expectError: true,
            setup: 'CREATE TABLE Budgets (BudgetYear smallint NOT NULL, Amount int NOT NULL);\nINSERT INTO Budgets (BudgetYear, Amount) VALUES (2025, 1400000000), (2026, 1700000000);',
            html: '<p>В таблице <code>Budgets</code> два годовых бюджета в сомах, столбец <code>Amount</code> типа <code>int</code>. Каждое число помещается, а сумма — нет:</p>',
            sql: 'SELECT SUM(Amount) AS Total\nFROM Budgets;\n\nSELECT SUM(CAST(Amount AS bigint)) AS Total\nFROM Budgets;',
            after: '<p>Первый запрос закончился ошибкой 8115: сумма целых <code>int</code> — тоже <code>int</code>, а 3,1 миллиарда больше его предела. Второй сначала превратил каждое число в <code>bigint</code>.</p>' +
              '<p>Так ломаются программы, которые работали годами: просто накопилось много строк.</p>'
          },
          {
            t: 'example', title: 'Телефон — не число', write: true,
            html: '<p>Телефон и ИНН состоят из цифр. Значит, число? Проверим:</p>',
            sql: "CREATE TABLE Contacts (\n    PhoneAsNumber int         NOT NULL,\n    PhoneAsText   varchar(20) NOT NULL\n);\n\nINSERT INTO Contacts (PhoneAsNumber, PhoneAsText)\nVALUES ('0555123456', '0555123456');\n\nSELECT * FROM Contacts;",
            after: '<p>Ноль впереди пропал: для числа 0555 и 555 — одно и то же. Плюс и скобки число тоже не примет.</p>' +
              '<p>Правило простое: <b>если с этим не считают — это текст</b>. Никто не складывает телефоны и не ищет средний ИНН. Номер счёта, паспорт, почтовый индекс, артикул — тоже <code>varchar</code>.</p>'
          },
          {
            t: 'text', title: 'Текст',
            html: '<table><tr><th>Тип</th><th>Что хранит</th><th>Место</th></tr>' +
              '<tr><td><code>char(n)</code></td><td>латиница и цифры, всегда одной длины: <code>KGS</code>, <code>USD</code></td><td>ровно n байт, короткое дополняется пробелами</td></tr>' +
              '<tr><td><code>varchar(n)</code></td><td>латиница и цифры разной длины: почта, телефон</td><td>по длине текста + 2 байта</td></tr>' +
              '<tr><td><code>nvarchar(n)</code></td><td><b>любой язык</b>: имена, адреса, комментарии</td><td>2 байта на букву + 2</td></tr>' +
              '<tr><td><code>nvarchar(max)</code></td><td>длинный текст, до 2 ГБ</td><td>по длине текста</td></tr></table>' +
              '<div class="warn"><b>Кыргызские буквы</b>Имена и адреса храните в <code>nvarchar</code> и пишите с <code>N</code>. В обычной кириллической кодировке нет букв <b>ө</b>, <b>ү</b>, <b>ң</b>: в <code>varchar</code> «Көк-Жар» превратится в «К?к-Жар», и вернуть букву будет неоткуда. То же случится в <code>nvarchar</code>, если забыть <code>N</code> перед апострофом.</div>' +
              '<p>Длину указывайте всегда. <code>varchar</code> без скобок в описании столбца — это <code>varchar(1)</code>, одна буква. Но и <code>nvarchar(max)</code> «на всякий случай» — плохая идея: такой столбец медленнее, и его нельзя сделать ключом индекса.</p>'
          },
          {
            t: 'example', title: 'Дата и время', write: true,
            sql: "CREATE TABLE Moments (\n    AsDate      date,\n    AsDatetime  datetime,\n    AsDatetime2 datetime2(3)\n);\n\nINSERT INTO Moments (AsDate, AsDatetime, AsDatetime2)\nVALUES ('2026-10-31 23:59:59.999',\n        '2026-10-31 23:59:59.999',\n        '2026-10-31 23:59:59.999');\n\nSELECT * FROM Moments;",
            after: '<p>Посмотрите на второй столбец: <b>1 ноября</b>. Старый тип <code>datetime</code> хранит доли секунды с шагом в три тысячных и округлил последний миг октября до полуночи. Операция уехала в чужой месяц.</p>' +
              '<ul><li><code>date</code> — только дата, 3 байта: рождение, срок договора.</li>' +
              '<li><code>datetime2(0)</code> — дата и время до секунды, 6 байт. Выбирайте для новых таблиц.</li>' +
              '<li><code>datetime</code> — 8 байт, встречается в старых базах, в том числе в нашей <code>Transactions</code>.</li>' +
              '<li><code>time</code> — только время: начало смены.</li></ul>'
          },
          {
            t: 'text', title: 'Шпаргалка и цена ошибки',
            html: '<table><tr><th>Что хранить</th><th>Тип</th></tr>' +
              '<tr><td>Фамилия, адрес, комментарий</td><td><code>nvarchar(50)</code> … <code>nvarchar(400)</code></td></tr>' +
              '<tr><td>Телефон, почта, номер счёта</td><td><code>varchar(20)</code>, <code>varchar(100)</code></td></tr>' +
              '<tr><td>ИНН: всегда 14 цифр</td><td><code>char(14)</code></td></tr>' +
              '<tr><td>Код валюты</td><td><code>char(3)</code></td></tr>' +
              '<tr><td>Сумма в сомах</td><td><code>decimal(18, 2)</code></td></tr>' +
              '<tr><td>Курс валюты</td><td><code>decimal(10, 4)</code></td></tr>' +
              '<tr><td>Дата рождения</td><td><code>date</code></td></tr>' +
              '<tr><td>Момент операции</td><td><code>datetime2(0)</code></td></tr>' +
              '<tr><td>Активен / закрыт</td><td><code>bit</code></td></tr></table>' +
              '<p>Ошибка в типе стоит дороже, чем кажется:</p>' +
              '<ul><li><b>дата текстом</b> — «31.02.2026» запишется без вопросов, а сортировка поставит 1 декабря перед 2 января;</li>' +
              '<li><b>запас «на всякий случай»</b> — лишние 100 байт в строке на 100 миллионах строк — это 10 ГБ в базе и в каждой резервной копии;</li>' +
              '<li><b>разные типы у одного и того же</b> — номер клиента <code>int</code> в одной таблице и <code>varchar</code> в другой: соединять их сервер будет медленно.</li></ul>'
          },
          {
            t: 'quiz', id: 'm18l2q1',
            q: '<p>Номер паспорта выглядит так: <code>ID1234567</code> или <code>AN0012345</code>. Какой тип выбрать?</p>',
            options: ['<code>int</code>', '<code>bigint</code>', '<code>varchar(20)</code>', '<code>decimal(9, 0)</code>'],
            answer: 2,
            explain: 'В номере есть буквы и нули впереди, и складывать паспорта никто не будет. Это текст.'
          },
          {
            t: 'quiz', id: 'm18l2q2',
            q: '<p>Какое самое большое число поместится в <code>decimal(5, 2)</code>?</p>',
            options: ['99999.99', '99999', '999.99', '5.99'],
            answer: 2,
            explain: 'Пять — это все цифры, две из них после точки. На целую часть остаётся три.'
          }
        ],
        training: [
          {
            t: 'quiz', id: 'm18l2t1',
            q: '<p>В таблице звонков нужно хранить длительность звонка в секундах. Самый длинный — несколько часов. Какой тип экономнее всего и при этом подходит?</p>',
            options: ['<code>tinyint</code>: до 255', '<code>smallint</code>: до 32 767', '<code>bigint</code>', '<code>varchar(10)</code>'],
            answer: 1,
            explain: '255 секунд — это четыре минуты, мало. 32 767 секунд — девять часов, хватит. Если звонки бывают дольше, берут int.'
          },
          {
            t: 'task', id: 'm18l2t2', title: 'Договор вклада', write: true,
            text: '<p>Создайте таблицу <code>DepositDeals</code>. Все столбцы обязательны, переведите описания в типы:</p>' +
              '<ul><li><code>DealID</code> — номер, целое <code>int</code>, первичный ключ;</li>' +
              '<li><code>ContractNo</code> — номер договора, <b>всегда 12</b> латинских букв и цифр: <code>char</code>;</li>' +
              '<li><code>OwnerName</code> — имя вкладчика, до <b>100</b> букв, бывают кыргызские: <code>nvarchar</code>;</li>' +
              '<li><code>Amount</code> — сумма, <code>decimal</code>: всего <b>18</b> цифр, <b>2</b> из них после точки;</li>' +
              '<li><code>Rate</code> — ставка, <code>decimal</code>: всего <b>5</b> цифр, <b>2</b> после точки;</li>' +
              '<li><code>SignedOn</code> — дата без времени: <code>date</code>;</li>' +
              '<li><code>IsClosed</code> — да или нет: <code>bit</code>.</li></ul>',
            solution: 'CREATE TABLE DepositDeals (\n    DealID     int            NOT NULL PRIMARY KEY,\n    ContractNo char(12)       NOT NULL,\n    OwnerName  nvarchar(100)  NOT NULL,\n    Amount     decimal(18, 2) NOT NULL,\n    Rate       decimal(5, 2)  NOT NULL,\n    SignedOn   date           NOT NULL,\n    IsClosed   bit            NOT NULL\n);',
            probe: [cols('DepositDeals'), { sql: "INSERT INTO DepositDeals (DealID, ContractNo, OwnerName, Amount, Rate, SignedOn, IsClosed) VALUES (1, 'DP2026000001', N'Өмүрбек уулу Нурлан', 1250000.55, 12.75, '20261102', 0);", msg: 'Обычный договор должен добавляться.' }, 'SELECT DealID, ContractNo, OwnerName, Amount, Rate, SignedOn, IsClosed FROM DepositDeals;'],
            wrong: ['CREATE TABLE DepositDeals (DealID int NOT NULL PRIMARY KEY, ContractNo char(12) NOT NULL, OwnerName nvarchar(100) NOT NULL, Amount decimal NOT NULL, Rate decimal NOT NULL, SignedOn date NOT NULL, IsClosed bit NOT NULL);', 'CREATE TABLE DepositDeals (DealID int NOT NULL PRIMARY KEY, ContractNo char(12) NOT NULL, OwnerName nvarchar(100) NOT NULL, Amount float NOT NULL, Rate float NOT NULL, SignedOn datetime NOT NULL, IsClosed bit NOT NULL);'],
            alsoOk: ['CREATE TABLE DepositDeals (IsClosed bit NOT NULL, SignedOn date NOT NULL, Rate decimal(5, 2) NOT NULL, Amount decimal(18, 2) NOT NULL, OwnerName nvarchar(100) NOT NULL, ContractNo char(12) NOT NULL, DealID int NOT NULL, CONSTRAINT PK_DD PRIMARY KEY (DealID));']
          },
          {
            t: 'task', id: 'm18l2t3', title: 'Почему не помещается', write: true,
            text: '<p>Скрипт падает с ошибкой 2628: текст не помещается в столбец. Исправьте <b>описание таблицы</b> <code>Mentors</code>, а не данные: для <code>FullName</code> нужно 100 символов, для <code>Email</code> — тоже 100. Остальное не меняйте.</p>',
            starter: "CREATE TABLE Mentors (\n    MentorID int      NOT NULL PRIMARY KEY,\n    FullName nvarchar NOT NULL,\n    Email    varchar  NOT NULL\n);\n\nINSERT INTO Mentors (MentorID, FullName, Email)\nVALUES (1, N'Кузнецова Ольга Петровна', 'kuznetsova@bank.kg');",
            solution: "CREATE TABLE Mentors (\n    MentorID int           NOT NULL PRIMARY KEY,\n    FullName nvarchar(100) NOT NULL,\n    Email    varchar(100)  NOT NULL\n);\n\nINSERT INTO Mentors (MentorID, FullName, Email)\nVALUES (1, N'Кузнецова Ольга Петровна', 'kuznetsova@bank.kg');",
            probe: [cols('Mentors'), 'SELECT MentorID, FullName, Email FROM Mentors;'],
            hint: 'Сколько букв хранит nvarchar без скобок?',
            wrong: ["CREATE TABLE Mentors (MentorID int NOT NULL PRIMARY KEY, FullName nvarchar(100) NOT NULL, Email varchar NOT NULL); INSERT INTO Mentors (MentorID, FullName, Email) VALUES (1, N'Кузнецова Ольга Петровна', 'k');", "CREATE TABLE Mentors (MentorID int NOT NULL PRIMARY KEY, FullName nvarchar(max) NOT NULL, Email varchar(max) NOT NULL); INSERT INTO Mentors (MentorID, FullName, Email) VALUES (1, N'Кузнецова Ольга Петровна', 'kuznetsova@bank.kg');"]
          },
          {
            t: 'task', id: 'm18l2t4', title: 'Обороты в тыйынах',
            text: '<p>Программа обмена принимает суммы только целыми, в тыйынах: 1 сом = 100 тыйын. Коллега перевёл сумму каждой операции в <code>int</code>, и запрос падает с ошибкой 8115. Исправьте его, чтобы вернулось одно число — <code>TotalTyiyn</code>, сумма всех операций <code>Transactions</code> в тыйынах.</p>',
            starter: 'SELECT SUM(CAST(Amount * 100 AS int)) AS TotalTyiyn\nFROM Transactions;',
            solution: 'SELECT SUM(CAST(Amount * 100 AS bigint)) AS TotalTyiyn\nFROM Transactions;',
            check: { names: true },
            hint: 'Предел int — 2,1 миллиарда. Какой целый тип больше?',
            wrong: ['SELECT SUM(Amount) AS TotalTyiyn FROM Transactions;', 'SELECT SUM(CAST(Amount AS bigint)) * 100 AS TotalTyiyn FROM Transactions;'],
            alsoOk: ['SELECT CAST(SUM(Amount) * 100 AS bigint) AS TotalTyiyn FROM Transactions;', 'SELECT SUM(Amount * 100) AS TotalTyiyn FROM Transactions;']
          },
          {
            t: 'quiz', id: 'm18l2t5',
            q: '<p>В старой программе дату платежа хранят в <code>varchar(10)</code>: <code>02.01.2026</code>, <code>01.12.2025</code>. Отчёт сортирует по этому столбцу. Что будет первым?</p>',
            options: ['01.12.2025 — оно раньше', '02.01.2026', '01.12.2025, но только потому, что текст начинается с 01', 'Сервер вернёт ошибку'],
            answer: 2,
            explain: 'Текст сравнивается по буквам слева направо: 01 меньше 02. Порядок совпал случайно: 01.12.2026 тоже оказался бы раньше, чем 02.01.2026. Тип date сортирует по-настоящему.'
          }
        ]
      },
      /* ==================== Урок 3 ==================== */
      {
        id: 'm18l3', title: 'ALTER TABLE: изменить таблицу с данными', minutes: 18,
        steps: [
          {
            t: 'text', title: 'Требования меняются',
            html: '<p>Таблица клиентов живёт десять лет. За это время появились мессенджеры, адреса стали длиннее, а поле «факс» никто не заполняет. Пересоздавать таблицу нельзя: в ней данные, на неё ссылаются другие. Её <b>меняют на ходу</b>:</p>' +
              '<pre class="sql">ALTER TABLE Clients ADD Telegram varchar(50) NULL;               -- добавить столбец\nALTER TABLE Clients ALTER COLUMN Email varchar(200) NULL;        -- изменить столбец\nALTER TABLE Clients DROP COLUMN Telegram;                        -- удалить столбец</pre>' +
              '<p>Обратите внимание: в <code>ADD</code> слова <code>COLUMN</code> нет, а в двух других командах оно обязательно. На этом спотыкаются все.</p>'
          },
          {
            t: 'example', title: 'Добавить столбец', write: true,
            html: '<p>Нужны ник в Telegram (есть не у всех) и отметка «важный клиент» (должна быть у каждого):</p>',
            sql: 'ALTER TABLE Clients ADD Telegram varchar(50) NULL;\n\nALTER TABLE Clients ADD IsVip bit NOT NULL\n    CONSTRAINT DF_Clients_IsVip DEFAULT 0;\nGO\n\nUPDATE Clients\nSET IsVip = 1\nWHERE ClientID IN (2, 15);\n\nSELECT TOP (3) ClientID, LastName, Telegram, IsVip\nFROM Clients;',
            after: '<p>В таблице уже 220 строк, и каждой нужно значение нового столбца. У <code>Telegram</code> это <code>NULL</code>, у <code>IsVip</code> — ноль из <code>DEFAULT</code>. Уберите <code>DEFAULT</code>: сервер откажет с ошибкой 4901, потому что пустым столбец оставить нельзя, а чем заполнять — неизвестно.</p>' +
              '<div class="warn"><b>Зачем GO</b>Сервер проверяет кусок скрипта целиком, до выполнения. Если добавить столбец и тут же, без <code>GO</code>, обратиться к нему, выйдет ошибка 207: столбца ещё нет.</div>'
          },
          {
            t: 'example', title: 'Расширить столбец — и не потерять NOT NULL', write: true,
            html: '<p>Должности стали длиннее ста букв. Увеличим длину и сразу посмотрим на устройство столбца через служебный список <code>INFORMATION_SCHEMA.COLUMNS</code>: в нём записан каждый столбец каждой таблицы.</p>',
            sql: "ALTER TABLE Employees ALTER COLUMN Position nvarchar(200);\nGO\n\nSELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE\nFROM INFORMATION_SCHEMA.COLUMNS\nWHERE TABLE_NAME = 'Employees' AND COLUMN_NAME = 'Position';",
            after: '<p>Длина 200, но <code>IS_NULLABLE</code> стало <code>YES</code>. Раньше должность была обязательной, а мы это не повторили — и сервер решил, что пустые значения теперь разрешены. Ошибки не было, никто ничего не заметил.</p>' +
              '<p><code>ALTER COLUMN</code> описывает столбец <b>заново и целиком</b>. Допишите <code>NOT NULL</code> после типа.</p>'
          },
          {
            t: 'example', title: 'Укоротить не всегда получится', write: true, expectError: true,
            sql: 'ALTER TABLE Clients ALTER COLUMN City nvarchar(5) NOT NULL;',
            after: '<p>«Бишкек» — шесть букв, и в пять он не войдёт. Сервер не обрезает данные молча, а отказывается менять столбец. Прежде чем укорачивать, спросите у таблицы: <code>SELECT MAX(LEN(City)) FROM Clients</code>.</p>' +
              '<p>То же с типом: превратить текст в число или дату получится, только если читается <b>каждое</b> значение. Проверить заранее поможет <code>TRY_CAST</code>: где он вернёт <code>NULL</code>, там значение не читается.</p>'
          },
          {
            t: 'example', title: 'Сделать столбец обязательным', write: true,
            html: '<p>В <code>ImportRaw</code> комментарий бывает пустым (<code>NULL</code>). Решили: теперь он обязателен. Сначала заполняем пустые места, потом запрещаем новые:</p>',
            sql: "UPDATE ImportRaw\nSET RawComment = N'без комментария'\nWHERE RawComment IS NULL;\n\nALTER TABLE ImportRaw\nALTER COLUMN RawComment nvarchar(200) NOT NULL;",
            after: '<p>Уберите <code>UPDATE</code> — и вторая команда остановится: запретить пустоту, пока она есть в таблице, нельзя.</p>'
          },
          {
            t: 'example', title: 'Удалить столбец, за который кто-то держится', write: true,
            setup: "ALTER TABLE Clients ADD Fax varchar(20) NULL CONSTRAINT DF_Clients_Fax DEFAULT '';",
            html: '<p>В копии базы у клиентов есть старый столбец <code>Fax</code> со значением по умолчанию. Факсов больше нет, столбец убираем:</p>',
            sql: 'ALTER TABLE Clients DROP CONSTRAINT DF_Clients_Fax;\n\nALTER TABLE Clients DROP COLUMN Fax;',
            after: '<p>Уберите первую команду — получите ошибку 5074: на столбце держится объект <code>DF_Clients_Fax</code>. Значение по умолчанию — это отдельный объект со своим именем. Точно так же столбец держат ключи, проверки и индексы.</p>' +
              '<p>Если имя не дать самому, сервер придумает своё, вроде <code>DF__Clients__Fax__3B75D760</code>, и на каждом сервере разное. Поэтому в <code>ADD</code> мы писали <code>CONSTRAINT DF_…</code>.</p>' +
              '<div class="warn">Данные удалённого столбца пропадают сразу. Сначала убедитесь, что они никому не нужны, или сохраните их через <code>SELECT … INTO</code>.</div>'
          },
          {
            t: 'text', title: 'Переименовать: sp_rename',
            html: '<p>Команды <code>ALTER TABLE … RENAME</code> в SQL Server нет. Переименовывает готовая процедура <code>sp_rename</code>:</p>' +
              '<pre class="sql">EXEC sp_rename \'Atms\', \'CashMachines\';                          -- таблицу\nEXEC sp_rename \'Atms.Address\', \'FullAddress\', \'COLUMN\';        -- столбец</pre>' +
              '<p>Старое имя пишут вместе с таблицей, новое — <b>само по себе</b>. Если написать вторым <code>\'Atms.FullAddress\'</code> — получится столбец с точкой в самом имени.</p>' +
              '<p>И главное: сервер меняет имя только у самого столбца. Запросы, процедуры и отчёты, где оно записано, <b>остаются со старым</b> и ломаются. Кто пользуется таблицей, подскажет служебный список зависимостей:</p>' +
              '<pre class="sql">SELECT OBJECT_NAME(referencing_id) AS WhoUses\nFROM sys.sql_expression_dependencies\nWHERE referenced_entity_name = \'Clients\';</pre>' +
              '<p>Увидит он только то, что живёт внутри базы. Файл Excel с запросом и программу на другом компьютере придётся искать самому.</p>'
          },
          {
            t: 'example', title: 'Переименовали — и отчёт сломался', write: true, expectError: true,
            setup: "CREATE VIEW CityReport AS\nSELECT City, COUNT(*) AS Cnt FROM Clients GROUP BY City;",
            html: '<p>В базе есть <code>CityReport</code> — сохранённый запрос (представление, о них модуль 20). Он считает клиентов по <code>City</code>.</p>',
            sql: "SELECT OBJECT_NAME(referencing_id) AS WhoUses\nFROM sys.sql_expression_dependencies\nWHERE referenced_entity_name = 'Clients';\n\nEXEC sp_rename 'Clients.City', 'Town', 'COLUMN';\nGO\n\nSELECT * FROM CityReport;",
            after: '<p>Список зависимостей предупреждал, но мы не послушали. Отчёт ищет <code>City</code>, а столбца с таким именем больше нет.</p>' +
              '<p>Спокойный способ на рабочей базе — не переименовывать, а <b>добавить</b> столбец с новым именем, перенести данные, перевести на него всех, кто читает старый, и только потом удалить старый.</p>'
          },
          {
            t: 'quiz', id: 'm18l3q1',
            q: '<p>Столбец <code>Email varchar(100) NOT NULL</code> нужно расширить до 200 символов, оставив обязательным. Какая команда верная?</p>',
            options: ['<code>ALTER TABLE T ALTER Email varchar(200) NOT NULL;</code>', '<code>ALTER TABLE T ALTER COLUMN Email varchar(200);</code>', '<code>ALTER TABLE T ALTER COLUMN Email varchar(200) NOT NULL;</code>', '<code>UPDATE T SET Email = varchar(200);</code>'],
            answer: 2,
            explain: 'Без слова COLUMN — ошибка в записи. Без NOT NULL команда выполнится, но столбец перестанет быть обязательным.'
          },
          {
            t: 'quiz', id: 'm18l3q2',
            q: '<p>В таблице миллион строк. Добавляем столбец <code>Priority tinyint NOT NULL</code> без <code>DEFAULT</code>. Что ответит сервер?</p>',
            options: ['Поставит всем 0', 'Поставит всем NULL', 'Ошибка 4901: чем заполнить старые строки, неизвестно', 'Добавит столбец только новым строкам'],
            answer: 2,
            explain: 'Обязательному столбцу нужно значение в каждой строке. Дайте DEFAULT или добавьте столбец с NULL, заполните его и потом запретите NULL.'
          }
        ],
        training: [
          {
            t: 'task', id: 'm18l3t1', title: 'Карточка филиала', write: true,
            text: '<p>Добавьте в <code>Branches</code> два столбца: <code>Phone</code> — <code>varchar(20)</code>, может быть пустым; <code>HasRamp</code> (есть ли пандус) — <code>bit</code>, обязательный, у всех нынешних филиалов и по умолчанию — <b>0</b>.</p>',
            solution: 'ALTER TABLE Branches ADD Phone varchar(20) NULL;\n\nALTER TABLE Branches ADD HasRamp bit NOT NULL\n    CONSTRAINT DF_Branches_HasRamp DEFAULT 0;',
            probe: [cols('Branches'), 'SELECT BranchID, Phone, HasRamp FROM Branches;', { sql: "INSERT INTO Branches (BranchID, BranchName, City, Address, OpenDate) VALUES (9, N'Кантский филиал', N'Кант', N'ул. Гагарина, 12', '20261115');", msg: 'Новый филиал без указания HasRamp должен добавляться.' }],
            hint: 'После ADD слово COLUMN не пишут. Обязательному столбцу нужен DEFAULT.',
            wrong: ['ALTER TABLE Branches ADD Phone varchar(20) NULL; ALTER TABLE Branches ADD HasRamp bit NULL;', 'ALTER TABLE Branches ADD Phone varchar(20) NULL; ALTER TABLE Branches ADD HasRamp bit NOT NULL DEFAULT 1;', 'ALTER TABLE Branches ADD Phone varchar(20) NULL; ALTER TABLE Branches ADD HasRamp bit NULL DEFAULT 0;'],
            alsoOk: ['ALTER TABLE Branches ADD Phone varchar(20), HasRamp bit NOT NULL DEFAULT 0;']
          },
          {
            t: 'task', id: 'm18l3t2', title: 'Длинные адреса', write: true,
            text: '<p>В таблице <code>Branches</code> столбцу <code>Address</code> не хватает двухсот символов. Увеличьте длину до <b>300</b>. Тип остаётся <code>nvarchar</code>, и адрес по-прежнему <b>обязателен</b>.</p>',
            solution: 'ALTER TABLE Branches\nALTER COLUMN Address nvarchar(300) NOT NULL;',
            probe: [cols('Branches'), 'SELECT BranchID, Address FROM Branches;'],
            hint: 'ALTER COLUMN описывает столбец целиком. Что будет, если промолчать про пустые значения?',
            wrong: ['ALTER TABLE Branches ALTER COLUMN Address nvarchar(300);', 'ALTER TABLE Branches ALTER COLUMN Address varchar(300) NOT NULL;'],
            alsoOk: ['ALTER TABLE dbo.Branches ALTER COLUMN [Address] nvarchar(300) NOT NULL;']
          },
          {
            t: 'task', id: 'm18l3t3', title: 'Почта становится обязательной', write: true,
            setup: "CREATE TABLE Users (UserID int NOT NULL PRIMARY KEY, Login varchar(30) NOT NULL, Email varchar(100) NULL);\nINSERT INTO Users (UserID, Login, Email) VALUES (1, 'aibek', 'aibek@bank.kg'), (2, 'nurgul', NULL), (3, 'timur', NULL), (4, 'olga', 'olga@bank.kg');",
            text: '<p>В таблице <code>Users</code> (<code>UserID</code>, <code>Login</code>, <code>Email</code>) почта указана не у всех. По новым правилам она обязательна. Тем, у кого почты нет, поставьте <b>логин и <code>@bank.kg</code></b> (например, <code>nurgul@bank.kg</code>), а затем сделайте столбец обязательным. Тип остаётся <code>varchar(100)</code>.</p>',
            solution: "UPDATE Users\nSET Email = CONCAT(Login, '@bank.kg')\nWHERE Email IS NULL;\n\nALTER TABLE Users\nALTER COLUMN Email varchar(100) NOT NULL;",
            probe: ['SELECT * FROM Users;', cols('Users'), { sql: "INSERT INTO Users (UserID, Login) VALUES (5, 'new');", msg: 'Пользователь без почты добавляться не должен.' }],
            hint: 'Сначала UPDATE, потом ALTER COLUMN. Наоборот не выйдет.',
            wrong: ["UPDATE Users SET Email = CONCAT(Login, '@bank.kg') WHERE Email IS NULL;", "UPDATE Users SET Email = '' WHERE Email IS NULL; ALTER TABLE Users ALTER COLUMN Email varchar(100) NOT NULL;", 'ALTER TABLE Users ALTER COLUMN Email varchar(100) NOT NULL;'],
            alsoOk: ["UPDATE Users SET Email = ISNULL(Email, Login + '@bank.kg'); ALTER TABLE Users ALTER COLUMN Email varchar(100) NOT NULL;"]
          },
          {
            t: 'task', id: 'm18l3t4', title: 'Лишний столбец', write: true,
            setup: "ALTER TABLE Loans ADD OldCode varchar(10) NOT NULL CONSTRAINT DF_Loans_OldCode DEFAULT 'none';",
            text: '<p>В <code>Loans</code> остался столбец <code>OldCode</code> из старой программы. Удалите его. Команда <code>DROP COLUMN</code> сама по себе не проходит: на столбце держится значение по умолчанию с именем <code>DF_Loans_OldCode</code>.</p>',
            solution: 'ALTER TABLE Loans DROP CONSTRAINT DF_Loans_OldCode;\n\nALTER TABLE Loans DROP COLUMN OldCode;',
            probe: [cols('Loans'), "SELECT COUNT(*) AS Cnt FROM sys.default_constraints WHERE name = 'DF_Loans_OldCode';", 'SELECT COUNT(*) AS Cnt FROM Loans;'],
            wrong: ['ALTER TABLE Loans DROP CONSTRAINT DF_Loans_OldCode;', "UPDATE Loans SET OldCode = '';"],
            alsoOk: ['ALTER TABLE Loans DROP CONSTRAINT DF_Loans_OldCode, COLUMN OldCode;']
          },
          {
            t: 'order', id: 'm18l3t5',
            q: '<p>На рабочей базе столбец <code>Tel</code> хотят назвать <code>Phone</code>, а им пользуются десятки отчётов. Расставьте шаги спокойного перехода.</p>',
            items: ['Добавить столбец Phone', 'Скопировать в него значения из Tel', 'Перевести отчёты и программы на Phone', 'Убедиться, что Tel больше никто не читает', 'Удалить столбец Tel'],
            explain: 'Пока существуют оба столбца, ничего не ломается, и переходить можно по одному отчёту. sp_rename сломал бы все сразу.'
          }
        ]
      },
      /* ==================== Урок 4 ==================== */
      {
        id: 'm18l4', title: 'Умные столбцы и паспорт таблицы', minutes: 17,
        steps: [
          {
            t: 'text', title: 'DEFAULT: значение, если промолчали',
            html: '<p>Дата создания, статус «Новая», отметка «активен» — такое программист каждый раз пишет одинаково, а однажды забывает. Проще один раз сказать таблице:</p>' +
              '<pre class="sql">CreatedAt datetime2(0) NOT NULL\n    CONSTRAINT DF_Orders_CreatedAt DEFAULT SYSDATETIME()</pre>' +
              '<p>После <code>DEFAULT</code> может стоять значение или функция: <code>GETDATE()</code>, <code>NEWID()</code>, <code>NEXT VALUE FOR …</code>. Обратиться к другому столбцу нельзя — для этого есть вычисляемые столбцы, о них дальше.</p>' +
              '<p>Столбец уже есть, а значения по умолчанию у него нет? Добавим:</p>' +
              '<pre class="sql">ALTER TABLE LoanProducts\nADD CONSTRAINT DF_LoanProducts_MaxTerm DEFAULT 60 FOR MaxTermMonths;</pre>'
          },
          {
            t: 'example', title: 'Что DEFAULT делает, а чего нет', write: true,
            setup: "CREATE TABLE Tasks (TaskID int NOT NULL PRIMARY KEY, Title nvarchar(50) NOT NULL, Priority nvarchar(10) NULL);\nINSERT INTO Tasks (TaskID, Title) VALUES (1, N'Старая задача');",
            html: '<p>В таблице <code>Tasks</code> уже есть задача без приоритета. Добавляем значение по умолчанию и две новые задачи:</p>',
            sql: "ALTER TABLE Tasks\nADD CONSTRAINT DF_Tasks_Priority DEFAULT N'обычный' FOR Priority;\n\nINSERT INTO Tasks (TaskID, Title)\nVALUES (2, N'Приоритет не назван');\n\nINSERT INTO Tasks (TaskID, Title, Priority)\nVALUES (3, N'Приоритет — NULL', NULL);\n\nSELECT * FROM Tasks;",
            after: '<p>Значение подставилось только задаче 2. Старую строку сервер не тронул. А в задаче 3 мы сами написали <code>NULL</code> — для сервера это ответ, а не молчание. Чтобы так не получалось, столбец делают ещё и <code>NOT NULL</code>.</p>'
          },
          {
            t: 'example', title: 'Вычисляемый столбец', write: true,
            html: '<p>Комиссия — всегда процент от суммы. Если хранить её обычным столбцом, однажды сумму исправят, а комиссию забудут. Пусть считает сама таблица:</p>',
            sql: 'CREATE TABLE Transfers (\n    TransferID int            NOT NULL PRIMARY KEY,\n    Amount     decimal(18, 2) NOT NULL,\n    FeePercent decimal(5, 2)  NOT NULL,\n    Fee AS CAST(Amount * FeePercent / 100 AS decimal(18, 2)) PERSISTED\n);\n\nINSERT INTO Transfers (TransferID, Amount, FeePercent)\nVALUES (1, 10000, 1.5), (2, 2500, 2);\n\nUPDATE Transfers\nSET Amount = 20000\nWHERE TransferID = 1;\n\nSELECT * FROM Transfers;',
            after: '<p>Комиссию мы нигде не писали, а после <code>UPDATE</code> она пересчиталась сама: 300. Тип у такого столбца не указывают, он получается из формулы. Записать в него своё значение нельзя — ошибка 271.</p>' +
              '<ul><li><b>Без</b> слова <code>PERSISTED</code> значение считается при каждом чтении и места не занимает.</li>' +
              '<li><b>С ним</b> — хранится в таблице и пересчитывается, когда меняются исходные столбцы. Годится для тяжёлых формул. Формула должна всегда давать один ответ: <code>GETDATE()</code> сюда не подойдёт.</li></ul>'
          },
          {
            t: 'example', title: 'ROWVERSION: заметить чужую правку', write: true,
            setup: "CREATE TABLE Tariffs (TariffID int NOT NULL PRIMARY KEY, Title nvarchar(50) NOT NULL, Price decimal(10, 2) NOT NULL, RV rowversion);\nINSERT INTO Tariffs (TariffID, Title, Price) VALUES (1, N'Обслуживание карты', 300);",
            html: '<p>Айгуль и Бакыт одновременно открыли один тариф. Айгуль сохранила первой. Бакыт смотрит на старую цену и тоже жмёт «Сохранить» — и правка Айгуль пропадает без следа. Помогает столбец типа <code>rowversion</code>: сервер сам меняет его при <b>каждом</b> изменении строки.</p>',
            sql: '-- Бакыт открыл карточку и запомнил версию строки\nDECLARE @old binary(8) = (SELECT RV FROM Tariffs WHERE TariffID = 1);\n\n-- Айгуль успела сохранить свою цену\nUPDATE Tariffs SET Price = 350 WHERE TariffID = 1;\n\n-- Бакыт сохраняет, только если строка прежняя\nUPDATE Tariffs\nSET Price = 280\nWHERE TariffID = 1 AND RV = @old;\n\nSELECT @@ROWCOUNT AS RowsChanged;\n\nSELECT * FROM Tariffs;',
            after: '<p>Изменено строк: 0. Версия уже другая, и цена Айгуль уцелела. Программа увидит ноль и скажет Бакыту: «Запись изменил другой сотрудник, откройте её заново».</p>' +
              '<p><code>rowversion</code> — это счётчик, а не дата и время, хотя его старое имя — <code>timestamp</code>. Писать в него нельзя, и в таблице он может быть только один.</p>'
          },
          {
            t: 'text', title: 'SPARSE: столбец, где почти всегда пусто',
            html: '<p>В анкете на сто вопросов каждый клиент отвечает на пять. Девяносто пять столбцов пустые, но место занимают. Слово <code>SPARSE</code> (разреженный) говорит серверу: здесь почти всегда <code>NULL</code>, не храни его.</p>' +
              '<pre class="sql">SecondPassport varchar(20) SPARSE NULL</pre>' +
              '<p>Плата за это — несколько лишних байтов на каждое <b>заполненное</b> значение и чуть более медленное чтение. По документации Microsoft, столбец <code>int</code> даёт заметную экономию, если пусто не меньше чем в 64% строк, <code>nvarchar</code> — от 60%, <code>bit</code> — от 98%. Обязательным такой столбец быть не может, значения по умолчанию у него тоже нет.</p>' +
              '<p>Встречается это редко. Чаще сотня почти пустых столбцов значит, что данные просятся в отдельную таблицу «вопрос — ответ».</p>'
          },
          {
            t: 'example', title: 'Паспорт чужой таблицы',
            html: '<p>Вам показали незнакомую таблицу. Как она устроена? База хранит описание самой себя в служебных списках <code>sys</code>. Соединим два: столбцы и типы.</p>',
            sql: "SELECT c.column_id, c.name AS ColumnName, t.name AS TypeName,\n       c.max_length, c.precision, c.scale,\n       c.is_nullable, c.is_identity, c.is_computed\nFROM sys.columns c\nJOIN sys.types t ON t.user_type_id = c.user_type_id\nWHERE c.object_id = OBJECT_ID('Loans')\nORDER BY c.column_id;",
            after: '<p><code>OBJECT_ID(\'Loans\')</code> превращает имя таблицы в её внутренний номер. <code>max_length</code> — в <b>байтах</b>: у <code>nvarchar(20)</code> здесь 40.</p>' +
              '<p>Ещё полезны <code>sys.tables</code> (таблицы), <code>sys.default_constraints</code> (значения по умолчанию с текстом), <code>sys.computed_columns</code> (формулы). Список попроще, без байтов, — <code>INFORMATION_SCHEMA.COLUMNS</code>.</p>'
          },
          {
            t: 'text', title: 'Быстрые способы в SSMS',
            html: '<p>Писать запрос к <code>sys</code> каждый раз не нужно. В SQL Server Management Studio есть короткая дорога:</p>' +
              '<ul><li>выделите имя таблицы в запросе и нажмите <b>Alt+F1</b> — выполнится процедура <code>sp_help</code> и покажет столбцы, типы, ключи, индексы и ограничения;</li>' +
              '<li>то же самое текстом:</li></ul>' +
              '<pre class="sql">EXEC sp_help \'dbo.Loans\';</pre>' +
              '<ul><li>правой кнопкой по таблице → «Создать скрипт для таблицы» → <code>CREATE</code> — получите готовую команду <code>CREATE TABLE</code>, по которой её можно повторить в другой базе.</li></ul>' +
              '<div class="tip"><b>Храните скрипты</b>Каждую команду <code>CREATE</code> и <code>ALTER</code> сохраняйте в файл с датой. Когда понадобится такая же база для проверки, вы выполните файлы по порядку, а не будете вспоминать, что меняли в марте.</div>'
          },
          {
            t: 'quiz', id: 'm18l4q1',
            q: '<p>У столбца <code>Status</code> задано <code>DEFAULT N\'Новая\'</code>, <code>NULL</code> разрешён. Что запишет команда <code>INSERT INTO T (ID, Status) VALUES (1, NULL)</code>?</p>',
            options: ['«Новая»', '<code>NULL</code>', 'Пустую строку', 'Ошибку'],
            answer: 1,
            explain: 'DEFAULT срабатывает, когда столбец не назван или вместо значения стоит слово DEFAULT. Явный NULL — это значение, которое вы выбрали сами.'
          },
          {
            t: 'quiz', id: 'm18l4q2',
            q: '<p>Возраст клиента хотят показывать в таблице. Что лучше?</p>',
            options: ['Обычный столбец <code>Age</code>, обновлять раз в год', 'Вычисляемый столбец с <code>PERSISTED</code> от <code>GETDATE()</code>', 'Хранить дату рождения, а возраст считать при чтении', 'Столбец <code>Age</code> с <code>DEFAULT</code>'],
            answer: 2,
            explain: 'Возраст меняется каждый день у кого-то из клиентов, а дата рождения — никогда. Формулу с GETDATE() сервер сохранить (PERSISTED) не разрешит: её ответ зависит от дня.'
          }
        ],
        training: [
          {
            t: 'task', id: 'm18l4t1', title: 'Остаток по умолчанию', write: true,
            text: '<p>При открытии счёта остаток всегда ноль, но программа каждый раз передаёт его явно. Добавьте столбцу <code>Balance</code> таблицы <code>Accounts</code> значение по умолчанию <b>0</b>.</p>',
            solution: 'ALTER TABLE Accounts\nADD CONSTRAINT DF_Accounts_Balance DEFAULT 0 FOR Balance;',
            probe: [{ sql: "INSERT INTO Accounts (AccountID, AccountNumber, ClientID, Currency, AccountType, OpenDate) VALUES (1355, '1250000000000001', 45, 'KGS', N'Текущий', '20261102');", msg: 'Счёт без указания остатка должен добавляться.' }, 'SELECT AccountID, Balance FROM Accounts WHERE AccountID >= 1354;', cols('Accounts')],
            hint: 'Столбец уже есть, поэтому не ADD столбец, а ADD CONSTRAINT … DEFAULT … FOR столбец.',
            wrong: ['UPDATE Accounts SET Balance = 0 WHERE Balance IS NULL;', 'ALTER TABLE Accounts ADD CONSTRAINT DF_Accounts_Balance DEFAULT 1 FOR Balance;', 'ALTER TABLE Accounts ALTER COLUMN Balance decimal(18, 2) NULL;'],
            alsoOk: ['ALTER TABLE Accounts ADD DEFAULT (0) FOR Balance;']
          },
          {
            t: 'task', id: 'm18l4t2', title: 'Дата последнего платежа', write: true,
            text: '<p>В отчётах постоянно считают, когда закончится кредит. Добавьте в <code>Loans</code> <b>вычисляемый</b> столбец <code>PlannedEnd</code>: дата выдачи (<code>IssueDate</code>) плюс срок в месяцах (<code>TermMonths</code>).</p>',
            solution: 'ALTER TABLE Loans\nADD PlannedEnd AS DATEADD(month, TermMonths, IssueDate);',
            probe: ['SELECT LoanID, PlannedEnd FROM Loans;', { sql: 'UPDATE Loans SET TermMonths = TermMonths + 6 WHERE LoanID = 7001;', msg: 'Срок кредита должен меняться.' }, { sql: 'SELECT LoanID, PlannedEnd FROM Loans WHERE LoanID = 7001;', msg: 'После изменения срока PlannedEnd должна пересчитаться сама.' }],
            hint: 'После имени столбца — слово AS и формула. Тип не нужен.',
            wrong: ['ALTER TABLE Loans ADD PlannedEnd date NULL;\nGO\nUPDATE Loans SET PlannedEnd = DATEADD(month, TermMonths, IssueDate);', 'ALTER TABLE Loans ADD PlannedEnd AS DATEADD(day, TermMonths, IssueDate);'],
            alsoOk: ['ALTER TABLE Loans ADD PlannedEnd AS DATEADD(mm, TermMonths, IssueDate) PERSISTED;']
          },
          {
            t: 'task', id: 'm18l4t3', title: 'Что обязательно у клиента',
            text: '<p>Пишете форму «Новый клиент» и хотите знать, какие поля отметить звёздочкой. Выведите из <code>sys.columns</code> имена (<code>name</code>) <b>обязательных</b> столбцов таблицы <code>Clients</code> — тех, где <code>NULL</code> запрещён, — в порядке их следования в таблице.</p>',
            solution: "SELECT name\nFROM sys.columns\nWHERE object_id = OBJECT_ID('Clients')\n  AND is_nullable = 0\nORDER BY column_id;",
            check: { ordered: true },
            hint: 'Нужную таблицу найдёт OBJECT_ID. Порядок столбцов — в column_id.',
            wrong: ["SELECT name FROM sys.columns WHERE object_id = OBJECT_ID('Clients') AND is_nullable = 1 ORDER BY column_id;", 'SELECT name FROM sys.columns WHERE is_nullable = 0 ORDER BY column_id;'],
            alsoOk: ["SELECT COLUMN_NAME AS name FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Clients' AND IS_NULLABLE = 'NO' ORDER BY ORDINAL_POSITION;"]
          },
          {
            t: 'task', id: 'm18l4t4', title: 'Сохранить, если никто не менял', write: true,
            setup: "CREATE TABLE Limits (LimitID int NOT NULL PRIMARY KEY, Amount int NOT NULL, RV rowversion);\nINSERT INTO Limits (LimitID, Amount) VALUES (1, 30000), (2, 50000);\nCREATE TABLE Opened (LimitID int NOT NULL PRIMARY KEY, RV binary(8) NOT NULL);\nINSERT INTO Opened (LimitID, RV) SELECT LimitID, RV FROM Limits;\nUPDATE Limits SET Amount = 35000 WHERE LimitID = 1;",
            text: '<p>Бакыт открыл карточки двух лимитов, и программа запомнила их версии в таблице <code>Opened</code> (<code>LimitID</code>, <code>RV</code>). Потом кто-то изменил один из лимитов. Бакыт сохраняет: <b>обоим</b> лимитам — <code>Amount</code> = 90000. Напишите <b>одну</b> команду <code>UPDATE</code> для <code>Limits</code>, которая изменит только те строки, где версия <code>RV</code> <b>осталась прежней</b>.</p>',
            solution: 'UPDATE l\nSET Amount = 90000\nFROM Limits l\nJOIN Opened o ON o.LimitID = l.LimitID\n             AND o.RV = l.RV;',
            probe: ['SELECT LimitID, Amount FROM Limits;'],
            hint: 'Соедините таблицы и по номеру, и по версии.',
            wrong: ['UPDATE Limits SET Amount = 90000;', 'UPDATE l SET Amount = 90000 FROM Limits l JOIN Opened o ON o.LimitID = l.LimitID;', 'UPDATE l SET Amount = 90000 FROM Limits l JOIN Opened o ON o.LimitID = l.LimitID AND o.RV <> l.RV;'],
            alsoOk: ['UPDATE Limits SET Amount = 90000 WHERE RV = (SELECT RV FROM Opened o WHERE o.LimitID = Limits.LimitID);', 'UPDATE Limits SET Amount = 90000 WHERE EXISTS (SELECT 1 FROM Opened o WHERE o.LimitID = Limits.LimitID AND o.RV = Limits.RV);']
          },
          {
            t: 'quiz', id: 'm18l4t5',
            q: '<p>В <code>sys.columns</code> у столбца <code>City nvarchar(50)</code> поле <code>max_length</code> равно 100. Почему?</p>',
            options: ['Кто-то расширил столбец', 'Длина записана в байтах, а nvarchar занимает два байта на символ', 'Это запас сервера на будущее', 'Это число символов вместе с пробелами'],
            answer: 1,
            explain: 'В sys.columns длина указана в байтах. У varchar(50) там было бы 50. Число символов показывает INFORMATION_SCHEMA.COLUMNS.'
          }
        ]
      }
    ],
    homework: [
      {
        id: 'm18hw1', title: 'Журнал посетителей', write: true,
        text: '<p>Охрана хочет вести журнал посетителей в базе. Создайте таблицу <code>Visitors</code>:</p>' +
          '<ul><li><code>VisitorID</code> — <code>int</code>, первичный ключ, номера ставит сервер: с 1, по одному;</li>' +
          '<li><code>FullName</code> — <code>nvarchar(100)</code>, обязательно;</li>' +
          '<li><code>PassportNo</code> — <code>varchar(20)</code>, обязательно;</li>' +
          '<li><code>CameAt</code> — <code>datetime2(0)</code>, обязательно;</li>' +
          '<li><code>LeftAt</code> — <code>datetime2(0)</code>, может быть пустым: посетитель ещё внутри;</li>' +
          '<li><code>BadgeReturned</code> — <code>bit</code>, обязательно, по умолчанию <b>0</b>.</li></ul>',
        solution: 'CREATE TABLE Visitors (\n    VisitorID     int IDENTITY(1,1) NOT NULL PRIMARY KEY,\n    FullName      nvarchar(100)     NOT NULL,\n    PassportNo    varchar(20)       NOT NULL,\n    CameAt        datetime2(0)      NOT NULL,\n    LeftAt        datetime2(0)      NULL,\n    BadgeReturned bit               NOT NULL CONSTRAINT DF_Visitors_Badge DEFAULT 0\n);',
        probe: [cols('Visitors'), { sql: "INSERT INTO Visitors (FullName, PassportNo, CameAt) VALUES (N'Орозбаев Азамат', 'ID1234567', '2026-11-02 09:15'), (N'Ли Анна', 'AN0012345', '2026-11-02 09:40');", msg: 'Посетитель без номера, времени ухода и отметки о пропуске должен добавляться.' }, 'SELECT VisitorID, FullName, PassportNo, CameAt, LeftAt, BadgeReturned FROM Visitors;'],
        hint: 'Автонумерация — IDENTITY(1,1) после типа int.',
        wrong: ['CREATE TABLE Visitors (VisitorID int NOT NULL PRIMARY KEY, FullName nvarchar(100) NOT NULL, PassportNo varchar(20) NOT NULL, CameAt datetime2(0) NOT NULL, LeftAt datetime2(0) NULL, BadgeReturned bit NOT NULL DEFAULT 0);', 'CREATE TABLE Visitors (VisitorID int IDENTITY(1,1) PRIMARY KEY, FullName nvarchar(100) NOT NULL, PassportNo varchar(20) NOT NULL, CameAt datetime2(0) NOT NULL, LeftAt datetime2(0) NOT NULL, BadgeReturned bit NOT NULL DEFAULT 0);', 'CREATE TABLE Visitors (VisitorID int IDENTITY(1,1) PRIMARY KEY, FullName nvarchar(100) NOT NULL, PassportNo varchar(20) NOT NULL, CameAt datetime NOT NULL, LeftAt datetime NULL, BadgeReturned bit NOT NULL DEFAULT 0);'],
        alsoOk: ['CREATE TABLE Visitors (VisitorID int IDENTITY PRIMARY KEY, FullName nvarchar(100) NOT NULL, PassportNo varchar(20) NOT NULL, CameAt datetime2(0) NOT NULL, LeftAt datetime2(0), BadgeReturned bit NOT NULL DEFAULT (0));']
      },
      {
        id: 'm18hw2', title: 'Согласие на рассылку', write: true,
        text: '<p>Закон требует хранить согласие клиента на рассылку. Добавьте в <code>Clients</code>:</p>' +
          '<ul><li><code>AllowSms</code> — <code>bit</code>, обязательный, по умолчанию <b>0</b> (у всех нынешних клиентов тоже 0);</li><li><code>ConsentOn</code> — <code>date</code>, дата согласия, может быть пустой.</li></ul>' +
          '<p>Клиенты с номерами 2, 15 и 40 согласие уже подписали 1 ноября 2026 года. Отметьте это: <code>AllowSms</code> = 1 и дата в <code>ConsentOn</code>.</p>',
        solution: "ALTER TABLE Clients ADD AllowSms bit NOT NULL\n    CONSTRAINT DF_Clients_AllowSms DEFAULT 0;\n\nALTER TABLE Clients ADD ConsentOn date NULL;\nGO\n\nUPDATE Clients\nSET AllowSms = 1,\n    ConsentOn = '20261101'\nWHERE ClientID IN (2, 15, 40);",
        probe: [cols('Clients'), 'SELECT ClientID, AllowSms, ConsentOn FROM Clients;', { sql: "INSERT INTO Clients (ClientID, LastName, FirstName, Gender, BirthDate, City, ClientType, RegistrationDate, BranchID) VALUES (221, N'Садыков', N'Эмиль', N'М', '19900101', N'Ош', N'Физлицо', '20261102', 4);", msg: 'Новый клиент без указания AllowSms должен добавляться.' }],
        hint: 'Между ALTER TABLE и UPDATE поставьте GO.',
        wrong: ["ALTER TABLE Clients ADD AllowSms bit NULL; ALTER TABLE Clients ADD ConsentOn date NULL;\nGO\nUPDATE Clients SET AllowSms = 1, ConsentOn = '20261101' WHERE ClientID IN (2, 15, 40);", 'ALTER TABLE Clients ADD AllowSms bit NOT NULL DEFAULT 0; ALTER TABLE Clients ADD ConsentOn date NULL;', "ALTER TABLE Clients ADD AllowSms bit NOT NULL DEFAULT 0; ALTER TABLE Clients ADD ConsentOn date NULL;\nGO\nUPDATE Clients SET AllowSms = 1, ConsentOn = '20261101';"],
        alsoOk: ["ALTER TABLE Clients ADD AllowSms bit NOT NULL DEFAULT 0, ConsentOn date;\nGO\nUPDATE Clients SET ConsentOn = '20261101', AllowSms = 1 WHERE ClientID = 2 OR ClientID = 15 OR ClientID = 40;"]
      },
      {
        id: 'm18hw3', title: 'Опись денежных столбцов',
        text: '<p>Перед сменой валютного формата нужен список всех столбцов базы с типом <code>decimal</code>. Выведите <code>TableName</code>, <code>ColumnName</code>, <code>precision</code> и <code>scale</code>, сортировка по таблице, затем по столбцу. Данные возьмите из <code>sys.tables</code>, <code>sys.columns</code> и <code>sys.types</code>.</p>',
        solution: "SELECT tb.name AS TableName, c.name AS ColumnName, c.precision, c.scale\nFROM sys.tables tb\nJOIN sys.columns c ON c.object_id = tb.object_id\nJOIN sys.types t ON t.user_type_id = c.user_type_id\nWHERE t.name = 'decimal'\nORDER BY tb.name, c.name;",
        check: { names: true, order: [[0, 'asc'], [1, 'asc']] },
        hint: 'Таблица и столбец связаны через object_id, столбец и тип — через user_type_id.',
        wrong: ["SELECT tb.name AS TableName, c.name AS ColumnName, c.precision, c.scale FROM sys.tables tb JOIN sys.columns c ON c.object_id = tb.object_id JOIN sys.types t ON t.user_type_id = c.user_type_id WHERE t.name IN ('decimal', 'int') ORDER BY tb.name, c.name;", "SELECT tb.name AS TableName, c.name AS ColumnName, c.precision, c.scale FROM sys.tables tb JOIN sys.columns c ON c.object_id = tb.object_id WHERE c.name LIKE '%Amount%' ORDER BY tb.name, c.name;"],
        alsoOk: ["SELECT TABLE_NAME AS TableName, COLUMN_NAME AS ColumnName, NUMERIC_PRECISION AS [precision], NUMERIC_SCALE AS [scale] FROM INFORMATION_SCHEMA.COLUMNS WHERE DATA_TYPE = 'decimal' ORDER BY TABLE_NAME, COLUMN_NAME;"]
      },
      {
        id: 'm18hw4', title: 'Исправить типы в чужой таблице', write: true,
        setup: "CREATE TABLE OldPayments (PaymentID int NOT NULL PRIMARY KEY, Payer varchar(20) NOT NULL, Amount varchar(20) NULL, PaidOn varchar(20) NULL);\nINSERT INTO OldPayments (PaymentID, Payer, Amount, PaidOn) VALUES (1, 'Asanov', '1500', '2026-10-01'), (2, 'Petrova', '250.50', '2026-10-02'), (3, 'Kim', NULL, '2026-10-02'), (4, 'Li', '99.9', '2026-10-05');",
        text: '<p>В таблице <code>OldPayments</code> сумма и дата хранятся текстом. Приведите её в порядок, <b>не пересоздавая</b> и не теряя строк:</p>' +
          '<ul><li>пустую сумму замените на <b>0</b>;</li><li><code>Amount</code> — <code>decimal(18, 2)</code>, обязательный;</li><li><code>PaidOn</code> — <code>date</code>, обязательный;</li><li><code>Payer</code> — <code>nvarchar(100)</code>, обязательный.</li></ul>',
        solution: "UPDATE OldPayments\nSET Amount = '0'\nWHERE Amount IS NULL;\n\nALTER TABLE OldPayments ALTER COLUMN Amount decimal(18, 2) NOT NULL;\nALTER TABLE OldPayments ALTER COLUMN PaidOn date NOT NULL;\nALTER TABLE OldPayments ALTER COLUMN Payer nvarchar(100) NOT NULL;",
        probe: [cols('OldPayments'), 'SELECT * FROM OldPayments;', 'SELECT SUM(Amount) AS Total FROM OldPayments;'],
        hint: 'Один ALTER COLUMN — один столбец. И в каждом повторите NOT NULL.',
        wrong: ["UPDATE OldPayments SET Amount = '0' WHERE Amount IS NULL; ALTER TABLE OldPayments ALTER COLUMN Amount decimal(18, 2); ALTER TABLE OldPayments ALTER COLUMN PaidOn date; ALTER TABLE OldPayments ALTER COLUMN Payer nvarchar(100);", "DELETE FROM OldPayments WHERE Amount IS NULL; ALTER TABLE OldPayments ALTER COLUMN Amount decimal(18, 2) NOT NULL; ALTER TABLE OldPayments ALTER COLUMN PaidOn date NOT NULL; ALTER TABLE OldPayments ALTER COLUMN Payer nvarchar(100) NOT NULL;"],
        alsoOk: ['ALTER TABLE OldPayments ALTER COLUMN Payer nvarchar(100) NOT NULL; ALTER TABLE OldPayments ALTER COLUMN PaidOn date NOT NULL; ALTER TABLE OldPayments ALTER COLUMN Amount decimal(18, 2) NULL; UPDATE OldPayments SET Amount = 0 WHERE Amount IS NULL; ALTER TABLE OldPayments ALTER COLUMN Amount decimal(18, 2) NOT NULL;']
      },
      {
        id: 'm18hw5', title: 'Расчёты прямо в таблице', write: true,
        text: '<p>Кредитный отдел устал пересчитывать одно и то же. Добавьте в таблицу <code>Loans</code> два <b>вычисляемых</b> столбца:</p>' +
          '<ul><li><code>BasePayment</code> — сумма кредита, делённая на срок в месяцах (<code>Amount / TermMonths</code>), приведённая к <code>decimal(18, 2)</code>;</li><li><code>IsLong</code> — <code>1</code>, если срок больше 36 месяцев, иначе <code>0</code> (через <code>CASE</code> или <code>IIF</code>).</li></ul>',
        solution: 'ALTER TABLE Loans\nADD BasePayment AS CAST(Amount / TermMonths AS decimal(18, 2));\n\nALTER TABLE Loans\nADD IsLong AS CASE WHEN TermMonths > 36 THEN 1 ELSE 0 END;',
        probe: ['SELECT LoanID, BasePayment, IsLong FROM Loans;', { sql: 'UPDATE Loans SET TermMonths = 60 WHERE LoanID = 7001;', msg: 'Срок кредита должен меняться.' }, { sql: 'SELECT LoanID, BasePayment, IsLong FROM Loans WHERE LoanID = 7001;', msg: 'После изменения срока оба столбца должны пересчитаться сами.' }],
        hint: 'ADD имя AS формула. Формулу с CAST сначала проверьте обычным SELECT.',
        wrong: ['ALTER TABLE Loans ADD BasePayment AS CAST(Amount / TermMonths AS decimal(18, 2)); ALTER TABLE Loans ADD IsLong AS CASE WHEN TermMonths >= 36 THEN 1 ELSE 0 END;', 'ALTER TABLE Loans ADD BasePayment decimal(18, 2) NULL, IsLong int NULL;\nGO\nUPDATE Loans SET BasePayment = Amount / TermMonths, IsLong = IIF(TermMonths > 36, 1, 0);'],
        alsoOk: ['ALTER TABLE Loans ADD BasePayment AS CONVERT(decimal(18, 2), Amount / TermMonths) PERSISTED, IsLong AS IIF(TermMonths > 36, 1, 0);']
      },
      {
        id: 'm18hw6', title: 'Страховые полисы с нуля', write: true,
        text: '<p>Банк начинает продавать страховки. Подготовьте базу целиком:</p>' +
          '<ol><li>создайте схему <code>ins</code>;</li>' +
          '<li>в ней — таблицу <code>Policies</code>: <code>PolicyID</code> (<code>int</code>, автонумерация с <b>1001</b> по одному, первичный ключ), <code>ClientID</code> (<code>int</code>, обязательный), <code>Premium</code> (<code>decimal(18, 2)</code>, обязательный), <code>StartsOn</code> (<code>date</code>, обязательный), <code>MonthsCnt</code> (<code>tinyint</code>, обязательный, по умолчанию <b>12</b>), <code>EndsOn</code> — <b>вычисляемый</b>: <code>StartsOn</code> плюс <code>MonthsCnt</code> месяцев;</li>' +
          '<li>добавьте два полиса в таком порядке: клиент 15, премия 4 500, с 2 ноября 2026, срок обычный; клиент 40, премия 9 000, с 1 декабря 2026, на 24 месяца;</li>' +
          '<li>после этого выяснилось, что нужен комментарий: добавьте в таблицу столбец <code>Note</code> — <code>nvarchar(200)</code>, может быть пустым.</li></ol>',
        solution: "CREATE SCHEMA ins;\nGO\n\nCREATE TABLE ins.Policies (\n    PolicyID  int IDENTITY(1001,1) NOT NULL PRIMARY KEY,\n    ClientID  int                  NOT NULL,\n    Premium   decimal(18, 2)       NOT NULL,\n    StartsOn  date                 NOT NULL,\n    MonthsCnt tinyint              NOT NULL CONSTRAINT DF_Policies_Months DEFAULT 12,\n    EndsOn AS DATEADD(month, MonthsCnt, StartsOn)\n);\n\nINSERT INTO ins.Policies (ClientID, Premium, StartsOn)\nVALUES (15, 4500, '20261102');\n\nINSERT INTO ins.Policies (ClientID, Premium, StartsOn, MonthsCnt)\nVALUES (40, 9000, '20261201', 24);\n\nALTER TABLE ins.Policies ADD Note nvarchar(200) NULL;",
        probe: [cols('ins.Policies'), 'SELECT PolicyID, ClientID, Premium, StartsOn, MonthsCnt, EndsOn, Note FROM ins.Policies;', { sql: 'UPDATE ins.Policies SET MonthsCnt = 6 WHERE PolicyID = 1001;', msg: 'Срок полиса должен меняться.' }, { sql: 'SELECT PolicyID, EndsOn FROM ins.Policies;', msg: 'EndsOn должна пересчитываться сама.' }],
        hint: 'Схема, GO, таблица, две вставки, ALTER TABLE. IDENTITY(1001,1): откуда начать и по сколько прибавлять.',
        wrong: ["CREATE SCHEMA ins;\nGO\nCREATE TABLE ins.Policies (PolicyID int IDENTITY(1,1) PRIMARY KEY, ClientID int NOT NULL, Premium decimal(18, 2) NOT NULL, StartsOn date NOT NULL, MonthsCnt tinyint NOT NULL DEFAULT 12, EndsOn AS DATEADD(month, MonthsCnt, StartsOn), Note nvarchar(200) NULL); INSERT INTO ins.Policies (ClientID, Premium, StartsOn) VALUES (15, 4500, '20261102'); INSERT INTO ins.Policies (ClientID, Premium, StartsOn, MonthsCnt) VALUES (40, 9000, '20261201', 24);", "CREATE SCHEMA ins;\nGO\nCREATE TABLE ins.Policies (PolicyID int IDENTITY(1001,1) PRIMARY KEY, ClientID int NOT NULL, Premium decimal(18, 2) NOT NULL, StartsOn date NOT NULL, MonthsCnt tinyint NOT NULL DEFAULT 12, EndsOn date NULL, Note nvarchar(200) NULL); INSERT INTO ins.Policies (ClientID, Premium, StartsOn, EndsOn) VALUES (15, 4500, '20261102', '20271102'); INSERT INTO ins.Policies (ClientID, Premium, StartsOn, MonthsCnt, EndsOn) VALUES (40, 9000, '20261201', 24, '20281201');"],
        alsoOk: ["CREATE SCHEMA ins;\nGO\nCREATE TABLE ins.Policies (PolicyID int IDENTITY(1001,1) PRIMARY KEY, ClientID int NOT NULL, Premium decimal(18, 2) NOT NULL, StartsOn date NOT NULL, MonthsCnt tinyint NOT NULL DEFAULT (12), EndsOn AS (DATEADD(month, MonthsCnt, StartsOn)) PERSISTED); INSERT INTO ins.Policies (ClientID, Premium, StartsOn, MonthsCnt) VALUES (15, 4500, '20261102', DEFAULT), (40, 9000, '20261201', 24);\nGO\nALTER TABLE ins.Policies ADD Note nvarchar(200);"]
      }
    ]
  });
})();
