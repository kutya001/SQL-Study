/* Модуль 28. Как устроен SQL Server: экземпляр, базы и файлы, настройка сервера */
COURSE.addModule({
  id: 'm28', num: 28, part: 'dba', title: 'Как устроен SQL Server',
  short: 'Экземпляр, службы, системные базы, файлы. Создать базу, настроить память и процессоры, выбрать редакцию.',
  goal: '<p>До сих пор сервер был для вас окном, куда пишут запросы. Теперь заглянем внутрь: что это за программа, где на диске лежат данные, как создать базу, чтобы через год не чинить её ночью, и что проверяют в первый рабочий день.</p>' +
    '<p>Все команды выполняются на учебном сервере <code>SQL-KURS</code>. Базы, файлы и настройки на нём меняются, а каждый запуск начинается с чистого листа. Сломать ничего нельзя.</p>',
  read: [
    [
      'Документация Microsoft: системные базы данных',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/databases/system-databases'
    ],
    [
      'Документация Microsoft: файлы и файловые группы',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/databases/database-files-and-filegroups'
    ],
    [
      'Документация Microsoft: CREATE DATABASE',
      'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/create-database-transact-sql'
    ],
    [
      'Документация Microsoft: память сервера',
      'https://learn.microsoft.com/ru-ru/sql/database-engine/configure-windows/server-memory-server-configuration-options'
    ],
    [
      'Документация Microsoft: редакции SQL Server 2022',
      'https://learn.microsoft.com/ru-ru/sql/sql-server/editions-and-components-of-sql-server-2022'
    ]
  ],
  lessons: [
    {
      id: 'm28l1', title: 'Сервер изнутри: службы, базы, файлы', minutes: 18,
      steps: [
        {
          t: 'text', title: 'Понедельник, сервер теперь ваш',
          html: '<p>Прежний администратор уволился и оставил записку: «SQL-KURS. Всё работает, не трогать». Через час звонят из кассы: программа не видит базу. Чтобы понять, где искать, разберёмся, из чего сервер состоит.</p>' +
            '<p>SQL Server — программа, которая работает без окна и ждёт запросов. Одна установленная копия этой программы называется <b>экземпляром</b> (instance). Это как бизнес-центр: своё здание, своя охрана, свои арендаторы. На одном участке могут стоять два здания — и на одном компьютере иногда работают два экземпляра, скажем, рабочий и тестовый.</p>' +
            '<table><tr><th>Экземпляр</th><th>Сколько на компьютере</th><th>Как подключиться</th></tr>' +
            '<tr><td>по умолчанию (default instance)</td><td>один</td><td>имя компьютера: <code>SQL-KURS</code></td></tr>' +
            '<tr><td>именованный (named instance)</td><td>сколько нужно</td><td>компьютер и имя: <code>SQL-KURS\\TEST</code></td></tr></table>' +
            '<p>Экземпляр по умолчанию обычно ждёт на сетевом порту 1433. Именованный при запуске берёт свободный порт, а клиенту этот порт подсказывает отдельная служба — <b>SQL Server Browser</b>. Поэтому «не вижу <code>SQL-KURS\\TEST</code>» часто означает, что Browser выключен или порт закрыт в брандмауэре.</p>'
        },
        {
          t: 'example', title: 'Куда я попал и что запущено',
          html: '<p>Экземпляр работает как <b>служба Windows</b> (service): она стартует вместе с компьютером, даже если никто в него не вошёл. Рядом работает вторая служба — SQL Server Agent. Она выполняет задания по расписанию.</p>',
          sql: 'SELECT SERVERPROPERTY(\'ServerName\')     AS ServerName,\n' +
            '       SERVERPROPERTY(\'InstanceName\')   AS InstanceName,\n' +
            '       SERVERPROPERTY(\'Edition\')        AS Edition,\n' +
            '       SERVERPROPERTY(\'ProductVersion\') AS ProductVersion;\n' +
            '\n' +
            'SELECT servicename, status_desc, startup_type_desc, last_startup_time\n' +
            'FROM sys.dm_server_services;',
          after: '<p><code>InstanceName</code> пуст — это экземпляр по умолчанию. Версия начинается с 16, значит, перед нами SQL Server 2022. У 2019 — 15, у 2017 — 14, у 2025 — 17.</p>' +
            '<p>Посмотрите на <code>last_startup_time</code>. Если сервер перезапустился сегодня в 3:40, а вы об этом не знали, первая зацепка уже есть: причину ищут в журнале ошибок (модуль 31).</p>' +
            '<div class="note"><b>Перезапуск — не лечение.</b> Остановка службы обрывает всех: незаконченные транзакции откатятся, причина тормозов не исчезнет. Службы останавливают и запускают через SQL Server Configuration Manager или SSMS, а днём — только если другого выхода нет.</div>'
        },
        {
          t: 'text', title: 'Четыре базы, которых вы не создавали',
          html: '<p>В списке баз кроме рабочих есть чужие. Это <b>системные базы</b> (system databases), без них экземпляр не живёт:</p>' +
            '<table><tr><th>База</th><th>Что хранит</th><th>Если потерять</th></tr>' +
            '<tr><td><code>master</code></td><td>имена входа, список баз, настройки сервера</td><td>экземпляр не запустится</td></tr>' +
            '<tr><td><code>msdb</code></td><td>задания и расписания Agent, историю резервных копий, почту</td><td>пропадут все задания</td></tr>' +
            '<tr><td><code>model</code></td><td>образец: новая база начинается как её копия</td><td>экземпляр не запустится: по образцу создаётся <code>tempdb</code></td></tr>' +
            '<tr><td><code>tempdb</code></td><td>временные таблицы, промежуточные результаты запросов</td><td>ничего: при каждом запуске создаётся заново</td></tr></table>' +
            '<p>Отсюда два правила. <b>Копируйте <code>master</code> и <code>msdb</code> так же, как рабочие базы.</b> Об этом обычно вспоминают, когда уже поздно (модуль 30). И <b>не храните в <code>tempdb</code> ничего нужного</b>: перезапуск сотрёт всё, а резервную копию этой базы сделать нельзя.</p>' +
            '<p>Есть и пятая база, <code>Resource</code>. В ней лежит код системных процедур и представлений. В списке её не видно, и трогать её не приходится.</p>'
        },
        {
          t: 'example', title: 'Какие базы на сервере',
          sql: 'SELECT database_id, name, create_date, state_desc, recovery_model_desc\nFROM sys.databases\nORDER BY database_id;',
          after: '<p>Номера с 1 по 4 — системные базы, рабочие начинаются с 5. Поэтому в запросах администратора часто встречается <code>WHERE database_id &gt; 4</code>.</p>' +
            '<p><code>state_desc = ONLINE</code> — база открыта. <code>RECOVERY_PENDING</code> или <code>SUSPECT</code> — сервер не смог её открыть: файл недоступен или повреждён. Когда «программа не видит базу», этот столбец смотрят одним из первых.</p>' +
            '<p>Дата создания <code>tempdb</code> — это момент последнего запуска сервера. Сравните её с <code>last_startup_time</code> из прошлого примера.</p>'
        },
        {
          t: 'example', title: 'model — образец для новых баз', write: true,
          html: '<p>Положим в <code>model</code> пустую таблицу-паспорт и создадим новую базу. Команда <code>USE</code> переключает сеанс на другую базу.</p>',
          sql: 'USE model;\n' +
            'CREATE TABLE dbo.DbPassport (\n' +
            '    Owner   nvarchar(100) NOT NULL,   -- кто отвечает за базу\n' +
            '    Purpose nvarchar(200) NULL        -- зачем она нужна\n' +
            ');\n' +
            'GO\n' +
            '\n' +
            'CREATE DATABASE Kassa;\n' +
            'GO\n' +
            '\n' +
            'SELECT name AS TableInKassa FROM Kassa.sys.tables;\n' +
            'SELECT COUNT(*) AS TablesInBank FROM Bank.sys.tables WHERE name = \'DbPassport\';',
          after: '<p>В <code>Kassa</code> таблица появилась сама, а в старой базе <code>Bank</code> её нет: образец действует только на базы, созданные после него. Так же передаются и параметры базы, например модель восстановления.</p>' +
            '<p>Увлекаться не стоит. Всё, что лежит в <code>model</code>, попадёт в каждую новую базу, а при перезапуске — и в <code>tempdb</code>.</p>'
        },
        {
          t: 'text', title: 'База — это файлы на диске',
          html: '<p>Для Windows база — просто файлы. Их минимум два:</p>' +
            '<table><tr><th>Файл</th><th>Что внутри</th><th>Сколько</th></tr>' +
            '<tr><td><code>.mdf</code> — основной файл данных</td><td>таблицы, индексы, сведения о самой базе</td><td>ровно один</td></tr>' +
            '<tr><td><code>.ndf</code> — дополнительный файл данных</td><td>те же таблицы и индексы</td><td>сколько нужно, можно ни одного</td></tr>' +
            '<tr><td><code>.ldf</code> — журнал транзакций (transaction log)</td><td>все изменения по порядку</td><td>хотя бы один, обычно один</td></tr></table>' +
            '<p>Журнал — это бортовой самописец. Сервер сначала записывает изменение в журнал и только потом отвечает «готово», а в файл данных изменённые страницы попадают позже. Погас свет — при запуске сервер прочитает журнал, доделает подтверждённое и отменит начатое.</p>' +
            '<ul><li>Файлы работающей базы заняты сервером. Скопировать их как обычный документ нельзя, для этого есть <code>BACKUP</code> (модуль 30).</li>' +
            '<li>«Удалю <code>.ldf</code>, он занимает место» — известный способ потерять базу: без журнала она может не открыться.</li>' +
            '<li>Данные и журнал держат на <b>разных дисках</b>. Тогда они не мешают друг другу, и поломка одного диска не заберёт сразу всё.</li></ul>'
        },
        {
          t: 'example', title: 'Где лежат файлы',
          sql: 'SELECT DB_NAME(database_id) AS DbName,\n' +
            '       name                 AS LogicalName,\n' +
            '       type_desc,\n' +
            '       physical_name,\n' +
            '       size * 8 / 1024      AS SizeMB,\n' +
            '       growth * 8 / 1024    AS GrowthMB\n' +
            'FROM sys.master_files\n' +
            'ORDER BY database_id, file_id;',
          after: '<p>У файла два имени. <code>physical_name</code> — путь на диске. <code>LogicalName</code> — короткое имя для команд: его пишут в <code>ALTER DATABASE</code>.</p>' +
            '<p>Размер сервер считает <b>страницами</b> по 8 КБ, поэтому умножаем на 8 и делим на 1024. <code>GrowthMB</code> — порция, на которую файл вырастает, когда место кончилось. О ней — следующий урок.</p>' +
            '<p>Все файлы здесь на диске C:, рядом с Windows. Для учёбы годится, для работы — нет: переполнится диск, и остановятся сразу и база, и система.</p>'
        },
        {
          t: 'text', title: 'Пульт — это не сервер',
          html: '<p>SQL Server часто путают с программой, в которой пишут запросы. Но SSMS — только <b>пульт</b>: он стоит на вашем компьютере и говорит с сервером по сети. Закрыли SSMS — сервер работает дальше.</p>' +
            '<table><tr><th>Инструмент</th><th>Для чего</th></tr>' +
            '<tr><td>SQL Server Management Studio (SSMS)</td><td>главный инструмент администратора; бесплатный, ставится отдельно, только для Windows</td></tr>' +
            '<tr><td>SQL Server Configuration Manager</td><td>службы и их учётные записи, сетевые протоколы, порты; работает на самом сервере</td></tr>' +
            '<tr><td><code>sqlcmd</code></td><td>командная строка: скрипты, ночные задания, сервер, на котором нет SSMS</td></tr>' +
            '<tr><td>VS Code с расширением MSSQL</td><td>запросы и разработка на Windows, macOS и Linux</td></tr></table>' +
            '<p>Программу Azure Data Studio, которую советуют старые статьи, Microsoft закрыла в феврале 2026 года.</p>' +
            '<p>Так выглядит <code>sqlcmd</code> (в курсе он не запускается, это программа Windows):</p>' +
            '<pre>sqlcmd -S SQL-KURS -d Bank -E -Q "SELECT COUNT(*) FROM Clients"\nsqlcmd -S SQL-KURS\\TEST -U op_aida -i C:\\scripts\\night.sql -o C:\\scripts\\night.log</pre>' +
            '<p><code>-S</code> — сервер, <code>-d</code> — база, <code>-E</code> — войти под своей учётной записью Windows, <code>-U</code> — под именем входа SQL, <code>-Q</code> — выполнить запрос и выйти, <code>-i</code> — взять скрипт из файла, <code>-o</code> — записать ответ в файл. Большая и маленькая буквы — разные ключи. Новые версии <code>sqlcmd</code> шифруют соединение и могут отказаться работать с неизвестным сертификатом. Что с этим делать, расскажет модуль 29.</p>'
        },
        {
          t: 'quiz', id: 'm28l1q1',
          q: '<p>В пятницу аналитик сложил расчёт за месяц в таблицу <code>tempdb.dbo.MonthReport</code>. В выходные сервер перезапустили после обновления Windows. Что будет в понедельник?</p>',
          options: [
            'Таблица на месте: она же не с решёткой',
            'Таблица есть, но пустая',
            'Таблицы нет, и вернуть её неоткуда',
            'Таблицу восстановят из резервной копии tempdb'
          ],
          answer: 2,
          explain: 'tempdb создаётся заново при каждом запуске, вместе со всеми таблицами внутри. Резервной копии у неё не бывает.'
        },
        {
          t: 'quiz', id: 'm28l1q2',
          q: '<p>Диск почти полон. Коллега нашёл <code>Bank_log.ldf</code> на 40 ГБ: «Остановим сервер, удалим, он создаст новый. Это же просто журнал». Что ответить?</p>',
          options: [
            'Нельзя: в журнале могут быть изменения, которых ещё нет в файле данных. Надо выяснить, почему он вырос',
            'Можно, если сделать это ночью',
            'Можно, сервер хранит вторую копию журнала в master',
            'Лучше удалить .mdf, он больше'
          ],
          answer: 0,
          explain: 'Журнал — часть базы, а не отчёт. Место в нём освобождает резервная копия журнала; как это делается, расскажет модуль 30.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm28l1t1', title: 'Карточка сервера',
          text: '<p>Аудитор просит карточку сервера. Выведите одну строку с четырьмя столбцами: <code>ServerName</code> — имя сервера, <code>Edition</code> — редакция, <code>ProductVersion</code> — версия, <code>Collation</code> — правила сравнения строк. Все значения знает функция <code>SERVERPROPERTY</code>, имена свойств такие же, как имена столбцов.</p>',
          solution: 'SELECT SERVERPROPERTY(\'ServerName\')     AS ServerName,\n' +
            '       SERVERPROPERTY(\'Edition\')        AS Edition,\n' +
            '       SERVERPROPERTY(\'ProductVersion\') AS ProductVersion,\n' +
            '       SERVERPROPERTY(\'Collation\')      AS Collation;',
          check: { names: true },
          wrong: [
            'SELECT @@SERVERNAME AS ServerName, @@VERSION AS Edition, SERVERPROPERTY(\'ProductVersion\') AS ProductVersion, SERVERPROPERTY(\'Collation\') AS Collation;'
          ],
          alsoOk: [
            'SELECT @@SERVERNAME AS ServerName, CAST(SERVERPROPERTY(\'Edition\') AS nvarchar(100)) AS Edition, CAST(SERVERPROPERTY(\'ProductVersion\') AS nvarchar(50)) AS ProductVersion, SERVERPROPERTY(\'Collation\') AS Collation;'
          ]
        },
        {
          t: 'order', id: 'm28l1t2',
          q: '<p>Касса жалуется: «Нет связи с базой». Идём от сервера к программе: сначала проверяем то, без чего остальное не работает. Расставьте шаги.</p>',
          items: [
            'Запущена ли служба SQL Server',
            'Пускает ли сервер вас, если подключиться прямо на нём',
            'Открыта ли база: state_desc = ONLINE',
            'Виден ли сервер с компьютера кассы: имя, порт, брандмауэр',
            'Верны ли имя входа и права самой программы'
          ],
          explain: 'Каждый шаг опирается на предыдущий. Нет службы — остальное проверять рано; сервер и база в порядке, но с кассы не видны — дело в сети.'
        },
        {
          t: 'task', id: 'm28l1t3', title: 'Сколько места занимают базы', write: true,
          setup: 'CREATE DATABASE Kassa\n' +
            'ON (NAME = Kassa_data, FILENAME = \'D:\\SQL\\Data\\Kassa.mdf\', SIZE = 512MB)\n' +
            'LOG ON (NAME = Kassa_log, FILENAME = \'E:\\SQL\\Log\\Kassa_log.ldf\', SIZE = 128MB);\n' +
            'CREATE DATABASE Archive2024\n' +
            'ON (NAME = Archive_data, FILENAME = \'D:\\SQL\\Data\\Archive2024.mdf\', SIZE = 2GB)\n' +
            'LOG ON (NAME = Archive_log, FILENAME = \'E:\\SQL\\Log\\Archive2024_log.ldf\', SIZE = 64MB);',
          text: '<p>На сервере появились ещё две базы, <code>Kassa</code> и <code>Archive2024</code>. По представлению <code>sys.master_files</code> выведите для каждой рабочей базы (<code>database_id</code> больше 4) её имя <code>DbName</code> и общий размер <b>всех</b> её файлов в мегабайтах <code>SizeMB</code>. Сортировка — от большей базы к меньшей, при равном размере — по имени.</p>',
          solution: 'SELECT DB_NAME(database_id)   AS DbName,\n' +
            '       SUM(size) * 8 / 1024   AS SizeMB\n' +
            'FROM sys.master_files\n' +
            'WHERE database_id > 4\n' +
            'GROUP BY database_id\n' +
            'ORDER BY SizeMB DESC, DbName;',
          check: { result: true, names: true, ordered: true },
          hint: 'Размер в size — в страницах по 8 КБ. Файлов у базы несколько, поэтому нужны SUM и GROUP BY.',
          wrong: [
            'SELECT DB_NAME(database_id) AS DbName, SUM(size) AS SizeMB FROM sys.master_files WHERE database_id > 4 GROUP BY database_id ORDER BY SizeMB DESC, DbName;',
            'SELECT DB_NAME(database_id) AS DbName, SUM(size) * 8 / 1024 AS SizeMB FROM sys.master_files WHERE database_id > 4 AND type_desc = \'ROWS\' GROUP BY database_id ORDER BY SizeMB DESC, DbName;',
            'SELECT DB_NAME(database_id) AS DbName, SUM(size) * 8 / 1024 AS SizeMB FROM sys.master_files GROUP BY database_id ORDER BY SizeMB DESC, DbName;'
          ],
          alsoOk: [
            'SELECT d.name AS DbName, SUM(f.size) / 128 AS SizeMB FROM sys.databases d JOIN sys.master_files f ON f.database_id = d.database_id WHERE d.database_id > 4 GROUP BY d.name ORDER BY 2 DESC, 1;'
          ]
        },
        {
          t: 'task', id: 'm28l1t4', title: 'Правило для тестового сервера', write: true,
          text: '<p>Допустим, это тестовый сервер. Восстанавливать тестовые базы по минутам никто не будет, поэтому журнал им нужен самый простой. Сделайте так, чтобы у <b>каждой новой</b> базы модель восстановления сразу была <code>SIMPLE</code>, а затем создайте базу <code>Test_Loans</code>. Существующую базу <code>Bank</code> не меняйте.</p>' +
            '<p>Модель меняет команда <code>ALTER DATABASE имя SET RECOVERY SIMPLE;</code></p>',
          solution: 'ALTER DATABASE model SET RECOVERY SIMPLE;\n' +
            'GO\n' +
            '\n' +
            'CREATE DATABASE Test_Loans;',
          probe: [
            {
              sql: 'SELECT name, recovery_model_desc FROM sys.databases WHERE name IN (\'Test_Loans\', \'Bank\');',
              msg: 'Параметры базы не такие, как в задании'
            },
            {
              sql: 'CREATE DATABASE Test_Next;\nGO\nSELECT name, recovery_model_desc FROM sys.databases WHERE name = \'Test_Next\';',
              msg: 'Следующая новая база тоже должна получить SIMPLE'
            }
          ],
          hint: 'Новая база начинается как копия одной из системных. Какой?',
          explain: 'Новая база наследует параметры model. Поменяли образец — и помнить о настройке для каждой базы больше не нужно.',
          wrong: [
            'CREATE DATABASE Test_Loans; ALTER DATABASE Test_Loans SET RECOVERY SIMPLE;',
            'CREATE DATABASE Test_Loans; ALTER DATABASE model SET RECOVERY SIMPLE;',
            'ALTER DATABASE model SET RECOVERY SIMPLE; ALTER DATABASE Bank SET RECOVERY SIMPLE; CREATE DATABASE Test_Loans;'
          ],
          alsoOk: [
            'USE master; ALTER DATABASE model SET RECOVERY SIMPLE; CREATE DATABASE Test_Loans; ALTER DATABASE Test_Loans SET RECOVERY SIMPLE;'
          ]
        },
        {
          t: 'quiz', id: 'm28l1t5',
          q: '<p>На компьютере <code>SRV-1</code> стоят экземпляр по умолчанию и экземпляр <code>TEST</code>. Вы создали базу в <code>TEST</code>, аналитик подключился к <code>SRV-1</code> и базы не видит. Почему?</p>',
          options: [
            'Список баз обновляется раз в сутки',
            'Нужно перезапустить службу SQL Server',
            'База попала в model, её надо перенести',
            'У каждого экземпляра свои базы и имена входа: подключаться надо к SRV-1\\TEST'
          ],
          answer: 3,
          explain: 'Два экземпляра — два отдельных сервера на одном компьютере. Общий у них только процессор, память и диски.'
        }
      ]
    },
    {
      id: 'm28l2', title: 'База данных: CREATE и ALTER DATABASE', minutes: 19,
      steps: [
        {
          t: 'text', title: 'Пять решений до команды',
          html: '<p>Отделу касс нужна база. Команда <code>CREATE DATABASE Kassa;</code> сработает: сервер сам выберет папку, размер и порцию роста. Через год окажется, что база лежит на диске C: рядом с Windows, а её файл десятки раз рос посреди рабочего дня. Поэтому сначала отвечают на вопросы:</p>' +
            '<ol><li><b>Где лежат файлы?</b> Данные и журнал — на разных дисках, и не на системном.</li>' +
            '<li><b>Сколько места дать сразу?</b> Столько, сколько понадобится за ближайший год.</li>' +
            '<li><b>По сколько расти потом?</b> Одинаковыми порциями в мегабайтах.</li>' +
            '<li><b>Как сравнивать строки?</b> За язык и регистр букв отвечают правила сравнения (collation). Берите те же, что у сервера: иначе, когда запрос сравнит текст из базы с текстом из <code>#таблицы</code>, придёт ошибка 468.</li>' +
            '<li><b>Сколько данных можно потерять?</b> От ответа зависит модель восстановления. Ей посвящён модуль 30.</li></ol>'
        },
        {
          t: 'example', title: 'База для касс', write: true,
          sql: 'CREATE DATABASE Kassa\n' +
            'ON PRIMARY (\n' +
            '    NAME = Kassa_data,\n' +
            '    FILENAME = \'D:\\SQL\\Data\\Kassa.mdf\',\n' +
            '    SIZE = 2GB,\n' +
            '    FILEGROWTH = 256MB\n' +
            ')\n' +
            'LOG ON (\n' +
            '    NAME = Kassa_log,\n' +
            '    FILENAME = \'E:\\SQL\\Log\\Kassa_log.ldf\',\n' +
            '    SIZE = 512MB,\n' +
            '    FILEGROWTH = 64MB\n' +
            ');\n' +
            'GO\n' +
            '\n' +
            'SELECT name, type_desc, physical_name,\n' +
            '       size / 128 AS SizeMB, growth / 128 AS GrowthMB\n' +
            'FROM Kassa.sys.database_files;',
          after: '<p><code>ON PRIMARY</code> — файл данных, <code>LOG ON</code> — журнал. В мегабайте 128 страниц, поэтому деление на 128 сразу даёт мегабайты. Представление <code>sys.database_files</code> показывает файлы одной базы, а <code>sys.master_files</code> — всех.</p>' +
            '<p>На учебном сервере есть диски C:, D: и E:. Замените <code>D:</code> на <code>Z:</code> — получите ошибку 5133: путь не найден. На рабочем сервере она значит, что папки нет: сервер её не создаёт. А ошибка 5123 с текстом «Отказано в доступе» говорит, что папка есть, но прав на неё нет у учётной записи <b>службы SQL Server</b>. Ваши собственные права тут ни при чём.</p>'
        },
        {
          t: 'text', title: 'Автоматический рост — это страховка',
          html: '<p>Когда место в файле кончается, сервер увеличивает файл на порцию <code>FILEGROWTH</code>. Пока файл растёт, тот, кто добавлял строку, ждёт. Поэтому размер задают с запасом, а рост оставляют на случай, если вы ошиблись в расчёте.</p>' +
            '<table><tr><th>Настройка</th><th>Что из неё выйдет</th></tr>' +
            '<tr><td><code>FILEGROWTH = 10%</code></td><td>от 1 ГБ это 100 МБ, а от 500 ГБ — уже 50 ГБ: долгая пауза и внезапно полный диск</td></tr>' +
            '<tr><td><code>FILEGROWTH = 1MB</code></td><td>тысячи крошечных приростов. Так было по умолчанию до версии 2016</td></tr>' +
            '<tr><td><code>FILEGROWTH = 64MB</code> … <code>512MB</code></td><td>разумная порция. 64 МБ — значение по умолчанию с версии 2016</td></tr>' +
            '<tr><td><code>MAXSIZE = 50GB</code></td><td>потолок. Соседи по диску защищены, но упёршаяся в него база перестанет принимать новые данные</td></tr></table>' +
            '<p>Размер считают просто. Сейчас в программе касс 500 МБ, каждый месяц прибавляется 120 МБ. Через год будет 500 + 12 × 120 = 1940 МБ. Значит, сразу создаём 2 ГБ.</p>' +
            '<div class="warn"><b>AUTO_SHRINK не включайте</b>Параметр обещает сжимать файлы сам. На деле сервер по кругу сжимает файл и растит его снова, а индексы от каждого сжатия перемешиваются. Освободить место один раз можно вручную, и это редкая операция.</div>'
        },
        {
          t: 'example', title: 'Место кончается: ALTER DATABASE', write: true,
          setup: 'CREATE DATABASE Kassa\n' +
            'ON (NAME = Kassa_data, FILENAME = \'D:\\SQL\\Data\\Kassa.mdf\', SIZE = 500MB, FILEGROWTH = 10%)\n' +
            'LOG ON (NAME = Kassa_log, FILENAME = \'E:\\SQL\\Log\\Kassa_log.ldf\', SIZE = 100MB, FILEGROWTH = 64MB);',
          html: '<p>Базу <code>Kassa</code> создали маленькой, с ростом 10%. Исправим рост, сразу добавим места и второй файл — на диске E:, где свободнее.</p>',
          sql: 'ALTER DATABASE Kassa MODIFY FILE (NAME = Kassa_data, FILEGROWTH = 128MB);\n' +
            'ALTER DATABASE Kassa MODIFY FILE (NAME = Kassa_data, SIZE = 1GB);\n' +
            '\n' +
            'ALTER DATABASE Kassa ADD FILE (\n' +
            '    NAME = Kassa_data2,\n' +
            '    FILENAME = \'E:\\SQL\\Data\\Kassa_data2.ndf\',\n' +
            '    SIZE = 1GB,\n' +
            '    FILEGROWTH = 128MB\n' +
            ');\n' +
            '\n' +
            'SELECT name, physical_name, size / 128 AS SizeMB, growth, is_percent_growth\n' +
            'FROM Kassa.sys.database_files;',
          after: '<p>В <code>MODIFY FILE</code> пишут логическое имя файла и новый размер <b>целиком</b>, а не прибавку. Если он не больше текущего, придёт ошибка 5039.</p>' +
            '<p>В столбце <code>growth</code> лежат страницы. Но если <code>is_percent_growth = 1</code>, то же число означает проценты. Легко ошибиться, когда ищешь базы с плохим ростом.</p>' +
            '<p>Программа ничего не заметит: таблицы теперь занимают оба файла, запросы остались прежними. Набор файлов называется <b>файловой группой</b> (filegroup), и оба наших лежат в группе <code>PRIMARY</code>. Можно завести свою группу на медленном дешёвом диске и отправить туда, например, архивные таблицы: <code>CREATE TABLE … ON Archive</code>.</p>'
        },
        {
          t: 'text', title: 'Параметры базы: ALTER DATABASE … SET',
          html: '<table><tr><th>Команда</th><th>Зачем</th></tr>' +
            '<tr><td><code>SET RECOVERY FULL | SIMPLE</code></td><td>как ведётся журнал и на какой момент можно вернуться (модуль 30)</td></tr>' +
            '<tr><td><code>SET READ_ONLY | READ_WRITE</code></td><td>закрыть базу от изменений: архив прошлых лет</td></tr>' +
            '<tr><td><code>SET SINGLE_USER | MULTI_USER</code></td><td>пустить в базу одного на время работ и открыть снова</td></tr>' +
            '<tr><td><code>SET OFFLINE | ONLINE</code></td><td>закрыть базу совсем: сервер отпустит её файлы</td></tr>' +
            '<tr><td><code>SET READ_COMMITTED_SNAPSHOT ON</code></td><td>читатели перестанут ждать тех, кто пишет (модуль 24)</td></tr>' +
            '<tr><td><code>SET PAGE_VERIFY CHECKSUM</code></td><td>сервер заметит страницу, испорченную диском. Так и должно стоять</td></tr>' +
            '<tr><td><code>SET AUTO_CLOSE OFF</code></td><td>не закрывать базу, когда из неё все вышли. На рабочем сервере — только <code>OFF</code></td></tr></table>' +
            '<p>Чтобы сменить режим, сервер ждёт, пока освободится база. Ждать можно долго, поэтому сразу говорят, что делать с остальными:</p>' +
            '<ul><li><code>WITH ROLLBACK IMMEDIATE</code> — отключить всех сейчас, их незаконченные изменения отменятся;</li>' +
            '<li><code>WITH ROLLBACK AFTER 60</code> — дать 60 секунд;</li>' +
            '<li><code>WITH NO_WAIT</code> — не ждать, а сразу вернуть ошибку.</li></ul>' +
            '<div class="warn"><b>SINGLE_USER — это один сеанс, и не обязательно ваш</b>Единственное место может занять программа, которая переподключилась быстрее. Поэтому сначала <code>USE</code> нужной базы, потом команда. Закончили — сразу <code>MULTI_USER</code>.</div>'
        },
        {
          t: 'example', title: 'Архив, который никто не поправит', write: true, expectError: true,
          setup: 'CREATE DATABASE Archive2024;\n' +
            'GO\n' +
            'USE Archive2024;\n' +
            'CREATE TABLE Ops (OpID int NOT NULL PRIMARY KEY, Amount decimal(18, 2) NOT NULL);\n' +
            'INSERT INTO Ops (OpID, Amount) VALUES (1, 500), (2, 1200);',
          html: '<p>Операции за 2024 год проверены и закрыты. Пусть их не изменят даже случайно.</p>',
          sql: 'ALTER DATABASE Archive2024 SET READ_ONLY WITH ROLLBACK IMMEDIATE;\n' +
            'GO\n' +
            '\n' +
            'SELECT * FROM Archive2024.dbo.Ops;\n' +
            '\n' +
            'UPDATE Archive2024.dbo.Ops\n' +
            'SET Amount = 0\n' +
            'WHERE OpID = 1;',
          after: '<p>Прочитать можно, изменить — ошибка 3906. Запрет действует на всех, даже на администратора, пока он сам не вернёт <code>READ_WRITE</code>.</p>' +
            '<p>Есть и две приятные мелочи: сервер не ставит в такой базе блокировок, а резервная копия нужна одна — данные больше не меняются.</p>'
        },
        {
          t: 'text', title: 'Новый сервер, старые привычки',
          html: '<p>Базу перенесли с SQL Server 2016 на 2022, и один отчёт вместо минуты стал идти двадцать. Или наоборот: ждали ускорения, а не изменилось ничего. В обоих случаях смотрят на <b>уровень совместимости</b> (compatibility level). Он велит серверу вести себя как такая-то версия: от него зависит, как строятся планы запросов, и часть возможностей языка.</p>' +
            '<table><tr><th>Уровень</th><td>120</td><td>130</td><td>140</td><td>150</td><td>160</td><td>170</td></tr>' +
            '<tr><th>Версия</th><td>2014</td><td>2016</td><td>2017</td><td>2019</td><td>2022</td><td>2025</td></tr></table>' +
            '<p>При переносе на новый сервер база <b>сохраняет прежний уровень</b>. Поднимают его отдельным шагом:</p>' +
            '<pre class="sql">ALTER DATABASE Bank SET COMPATIBILITY_LEVEL = 160;</pre>' +
            '<p>Microsoft советует не спешить: перенести базу, оставить старый уровень, включить Query Store — журнал запросов и их скорости (модуль 31), — поработать, поднять уровень и сравнить. Если стало хуже, уровень возвращают той же командой: данных она не касается.</p>' +
            '<div class="note"><b>Обратной дороги нет.</b> База, которую открыл SQL Server 2022, на 2019 уже не восстановится, какой бы уровень у неё ни стоял.</div>'
        },
        {
          t: 'example', title: 'Кто живёт по старым правилам', write: true,
          setup: 'CREATE DATABASE Kassa;\n' +
            'CREATE DATABASE Penalty;\n' +
            'ALTER DATABASE Kassa SET COMPATIBILITY_LEVEL = 130;\n' +
            'ALTER DATABASE Penalty SET COMPATIBILITY_LEVEL = 120;',
          sql: 'SELECT name, compatibility_level\n' +
            'FROM sys.databases\n' +
            'WHERE compatibility_level < 160;\n' +
            '\n' +
            'ALTER DATABASE Penalty SET COMPATIBILITY_LEVEL = 160;\n' +
            '\n' +
            'SELECT name, compatibility_level\n' +
            'FROM sys.databases\n' +
            'WHERE compatibility_level < 160;',
          after: '<p>Две базы приехали со старых серверов. Одну мы подняли, вторая пока живёт по правилам 2016 года. Попробуйте уровень 90: SQL Server 2022 знает уровни от 100, а на остальные ответит ошибкой 15048.</p>'
        },
        {
          t: 'quiz', id: 'm28l2q1',
          q: '<p>Команда <code>ALTER DATABASE Kassa SET SINGLE_USER;</code> выполняется уже пять минут. Что происходит?</p>',
          options: [
            'Сервер копирует базу',
            'Сервер ждёт, пока из базы выйдут остальные',
            'Сервер сжимает файлы',
            'Команда зависла, нужно перезапустить службу'
          ],
          answer: 1,
          explain: 'Без WITH … сервер ждёт сколько угодно. Допишите WITH ROLLBACK IMMEDIATE, если уверены, что остальных можно отключить.'
        },
        {
          t: 'quiz', id: 'm28l2q2',
          q: '<p>Файл данных — 300 ГБ, рост — 10%. Утром место в файле закончилось. Чего ждать?</p>',
          options: [
            'Файл вырастет на 10 МБ',
            'Сервер удалит старые строки',
            'Файл попросит 30 ГБ: вставки подождут, а диску может не хватить места',
            'База станет READ_ONLY'
          ],
          answer: 2,
          explain: 'Проценты считают от текущего размера, поэтому порция растёт вместе с базой. Для больших файлов рост задают в мегабайтах.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm28l2t1', title: 'База для отчётов', write: true,
          text: '<p>Аналитикам нужна база <code>Reports</code>. Создайте её с такими файлами:</p>' +
            '<table><tr><th></th><th>Логическое имя</th><th>Путь</th><th>Размер</th><th>Рост</th></tr>' +
            '<tr><td>Данные</td><td><code>Reports_data</code></td><td><code>D:\\SQL\\Data\\Reports.mdf</code></td><td>1 ГБ</td><td>128 МБ</td></tr>' +
            '<tr><td>Журнал</td><td><code>Reports_log</code></td><td><code>E:\\SQL\\Log\\Reports_log.ldf</code></td><td>256 МБ</td><td>64 МБ</td></tr></table>',
          solution: 'CREATE DATABASE Reports\n' +
            'ON PRIMARY (\n' +
            '    NAME = Reports_data,\n' +
            '    FILENAME = \'D:\\SQL\\Data\\Reports.mdf\',\n' +
            '    SIZE = 1GB,\n' +
            '    FILEGROWTH = 128MB\n' +
            ')\n' +
            'LOG ON (\n' +
            '    NAME = Reports_log,\n' +
            '    FILENAME = \'E:\\SQL\\Log\\Reports_log.ldf\',\n' +
            '    SIZE = 256MB,\n' +
            '    FILEGROWTH = 64MB\n' +
            ');',
          probe: [
            {
              sql: 'SELECT name, type_desc, physical_name, size / 128 AS SizeMB, growth, is_percent_growth FROM Reports.sys.database_files;',
              msg: 'Файлы базы не такие, как в задании'
            }
          ],
          hint: 'Внутри скобок четыре свойства через запятую: NAME, FILENAME, SIZE, FILEGROWTH. После последнего запятой нет.',
          wrong: [
            'CREATE DATABASE Reports;',
            'CREATE DATABASE Reports ON (NAME = Reports_data, FILENAME = \'D:\\SQL\\Data\\Reports.mdf\', SIZE = 1GB) LOG ON (NAME = Reports_log, FILENAME = \'E:\\SQL\\Log\\Reports_log.ldf\', SIZE = 256MB);',
            'CREATE DATABASE Reports ON (NAME = Reports_data, FILENAME = \'E:\\SQL\\Log\\Reports_log.ldf\', SIZE = 1GB, FILEGROWTH = 128MB) LOG ON (NAME = Reports_log, FILENAME = \'D:\\SQL\\Data\\Reports.mdf\', SIZE = 256MB, FILEGROWTH = 64MB);'
          ],
          alsoOk: [
            'CREATE DATABASE Reports ON (NAME = N\'Reports_data\', FILENAME = N\'D:\\SQL\\Data\\Reports.mdf\', SIZE = 1024MB, FILEGROWTH = 131072KB) LOG ON (NAME = N\'Reports_log\', FILENAME = N\'E:\\SQL\\Log\\Reports_log.ldf\', SIZE = 256, FILEGROWTH = 64);'
          ]
        },
        {
          t: 'task', id: 'm28l2t2', title: 'Почините рост', write: true,
          setup: 'CREATE DATABASE Cards\n' +
            'ON (NAME = Cards_data, FILENAME = \'D:\\SQL\\Data\\Cards.mdf\', SIZE = 900MB, FILEGROWTH = 1MB)\n' +
            'LOG ON (NAME = Cards_log, FILENAME = \'E:\\SQL\\Log\\Cards_log.ldf\', SIZE = 200MB, FILEGROWTH = 10%);',
          text: '<p>Базу <code>Cards</code> создали по старому скрипту: файл данных <code>Cards_data</code> растёт по 1 МБ, журнал <code>Cards_log</code> — на 10%. Поставьте файлу данных рост <b>128 МБ</b>, журналу — <b>64 МБ</b>. Размеры файлов не меняйте.</p>',
          solution: 'ALTER DATABASE Cards MODIFY FILE (NAME = Cards_data, FILEGROWTH = 128MB);\nALTER DATABASE Cards MODIFY FILE (NAME = Cards_log, FILEGROWTH = 64MB);',
          probe: [
            {
              sql: 'SELECT name, size / 128 AS SizeMB, growth, is_percent_growth FROM Cards.sys.database_files;',
              msg: 'Файлы базы не такие, как в задании'
            }
          ],
          wrong: [
            'ALTER DATABASE Cards MODIFY FILE (NAME = Cards_data, FILEGROWTH = 128MB);',
            'ALTER DATABASE Cards MODIFY FILE (NAME = Cards_data, FILEGROWTH = 128MB); ALTER DATABASE Cards MODIFY FILE (NAME = Cards_log, FILEGROWTH = 64%);',
            'ALTER DATABASE Cards MODIFY FILE (NAME = Cards_data, SIZE = 1028MB, FILEGROWTH = 128MB); ALTER DATABASE Cards MODIFY FILE (NAME = Cards_log, FILEGROWTH = 64MB);'
          ],
          alsoOk: [
            'USE Cards; ALTER DATABASE CURRENT MODIFY FILE (NAME = Cards_log, FILEGROWTH = 64MB); ALTER DATABASE CURRENT MODIFY FILE (NAME = Cards_data, FILEGROWTH = 131072KB);'
          ]
        },
        {
          t: 'quiz', id: 'm28l2t3',
          q: '<p>Базу перенесли с SQL Server 2017 на 2022 через резервную копию. Больше ничего не делали. Какой у неё уровень совместимости?</p>',
          options: [
            '160: новый сервер — новый уровень',
            '140: база сохранила свой',
            '150: средний между ними',
            'Никакого, пока его не зададут'
          ],
          answer: 1,
          explain: 'Уровень переезжает вместе с базой, и до 160 его поднимаете вы, когда проверите программу. Поэтому сразу после переезда ускорения обычно не видно.'
        },
        {
          t: 'task', id: 'm28l2t4', title: 'Старая база касс', write: true,
          setup: 'CREATE DATABASE Kassa;\nALTER DATABASE Kassa SET SINGLE_USER;',
          text: '<p>Кассы перешли на новую программу. Ночью базу <code>Kassa</code> перевели в режим одного пользователя и так и оставили, а утром бухгалтеры не смогли посмотреть старые чеки. Доведите дело до конца:</p>' +
            '<ul><li>переименуйте базу в <code>Kassa_old</code> (<code>MODIFY NAME = …</code>);</li>' +
            '<li>сделайте её доступной <b>только для чтения</b>;</li><li>пустите в неё снова <b>всех</b>.</li></ul>',
          solution: 'ALTER DATABASE Kassa MODIFY NAME = Kassa_old;\nALTER DATABASE Kassa_old SET READ_ONLY;\nALTER DATABASE Kassa_old SET MULTI_USER;',
          probe: [
            {
              sql: 'SELECT name, user_access_desc, is_read_only FROM sys.databases WHERE name LIKE \'Kassa%\';',
              msg: 'Параметры базы не такие, как в задании'
            }
          ],
          hint: 'После первой команды базы Kassa уже нет: дальше обращайтесь по новому имени.',
          wrong: [
            'ALTER DATABASE Kassa MODIFY NAME = Kassa_old; ALTER DATABASE Kassa_old SET READ_ONLY;',
            'ALTER DATABASE Kassa SET MULTI_USER; ALTER DATABASE Kassa SET READ_ONLY;',
            'ALTER DATABASE Kassa SET MULTI_USER; ALTER DATABASE Kassa MODIFY NAME = Kassa_old;'
          ],
          alsoOk: [
            'USE master; ALTER DATABASE Kassa SET READ_ONLY, MULTI_USER WITH ROLLBACK IMMEDIATE; ALTER DATABASE Kassa MODIFY NAME = Kassa_old;',
            'ALTER DATABASE Kassa SET MULTI_USER WITH ROLLBACK IMMEDIATE; EXEC sp_renamedb \'Kassa\', \'Kassa_old\'; ALTER DATABASE Kassa_old SET READ_ONLY;'
          ]
        },
        {
          t: 'order', id: 'm28l2t5',
          q: '<p>Рабочая база переезжает с SQL Server 2017 на 2022. Расставьте шаги так, чтобы в любой момент было куда отступить.</p>',
          items: [
            'Проверить программу на копии базы на тестовом сервере',
            'Перенести рабочую базу, уровень оставить 140',
            'Включить Query Store и поработать неделю',
            'Поднять уровень до 160',
            'Сравнить скорость запросов и при потерях вернуть 140'
          ],
          explain: 'Меняем по одной вещи за раз: сначала сервер, потом уровень. Тогда видно, что именно замедлило запрос, и отменить можно только это.'
        }
      ]
    },
    {
      id: 'm28l3', title: 'Настроить сервер: память, процессоры, tempdb', minutes: 20,
      steps: [
        {
          t: 'text', title: 'Какую редакцию брать',
          html: '<p>Банк открывает филиал, бухгалтерия просит «тот SQL, который бесплатный». Программа одна и та же, а разрешения у редакций разные. Вот SQL Server 2022:</p>' +
            '<table><tr><th>Редакция</th><th>Пределы</th><th>Для чего</th></tr>' +
            '<tr><td><b>Express</b>, бесплатно</td><td>база до 10 ГБ, около 1,4 ГБ памяти под данные, 4 ядра, нет SQL Server Agent</td><td>одна касса, маленькая программа</td></tr>' +
            '<tr><td><b>Standard</b></td><td>24 ядра, 128 ГБ памяти под данные</td><td>большинство рабочих серверов</td></tr>' +
            '<tr><td><b>Enterprise</b></td><td>сколько есть у компьютера; обслуживание индексов без остановки работы, полные группы доступности</td><td>большие базы, работа круглые сутки</td></tr>' +
            '<tr><td><b>Developer</b>, бесплатно</td><td>всё, что в Enterprise</td><td>только разработка и тесты</td></tr></table>' +
            '<p>В SQL Server 2025 пределы подняли: у Express база до 50 ГБ, у Standard — 32 ядра и 256 ГБ.</p>' +
            '<div class="warn"><b>Developer на рабочем сервере — нарушение лицензии</b>Работает он как Enterprise, поэтому «временно поставили и забыли» всплывает только при проверке. Перейти с меньшей редакции на большую можно на месте. Обратно — только удалить сервер и поставить заново.</div>'
        },
        {
          t: 'text', title: 'Установка: что решают в мастере',
          html: '<p>Нажать «Далее» двенадцать раз может каждый. Разница в том, что выбрать по дороге:</p>' +
            '<table><tr><th>Страница</th><th>Что выбрать</th></tr>' +
            '<tr><td>Компоненты</td><td>только то, что нужно. Обычно хватает Database Engine: каждый лишний компонент потом обновлять и защищать</td></tr>' +
            '<tr><td>Экземпляр</td><td>по умолчанию, если он на компьютере один</td></tr>' +
            '<tr><td>Учётные записи служб</td><td>отдельные, без прав администратора. Предложенные мастером <code>NT Service\\…</code> подходят</td></tr>' +
            '<tr><td>Правила сравнения</td><td>те, что требует программа. Потом у сервера их меняют, только пересобрав системные базы</td></tr>' +
            '<tr><td>Вход</td><td>только вход Windows, если нет программ с паролем SQL. Себя добавить в администраторы</td></tr>' +
            '<tr><td>Папки</td><td>данные, журналы, <code>tempdb</code> и копии — по разным дискам</td></tr>' +
            '<tr><td><code>tempdb</code>, MAXDOP, память</td><td>новые версии предлагают значения сами. Ниже разберём, чем проверить</td></tr></table>' +
            '<p>После установки: поставить последнее накопительное обновление (cumulative update, CU), открыть порт в брандмауэре только нужным компьютерам, настроить резервные копии. SSMS ставят себе, а не на сервер.</p>' +
            '<div class="note"><b>В курсе</b>Сервер уже установлен, поэтому мастер мы не запускаем. Зато всё, что идёт дальше, выполняется.</div>'
        },
        {
          t: 'example', title: 'Настройка включается в два шага', write: true,
          sql: 'EXEC sp_configure \'show advanced options\', 1;\n' +
            'RECONFIGURE;\n' +
            '\n' +
            'EXEC sp_configure \'max server memory (MB)\', 12288;\n' +
            '\n' +
            'SELECT name, value, value_in_use\n' +
            'FROM sys.configurations\n' +
            'WHERE name = \'max server memory (MB)\';\n' +
            '\n' +
            'RECONFIGURE;\n' +
            '\n' +
            'SELECT name, value, value_in_use\n' +
            'FROM sys.configurations\n' +
            'WHERE name = \'max server memory (MB)\';',
          after: '<p><code>sp_configure</code> записывает новое значение, <code>RECONFIGURE</code> включает его. В первой таблице <code>value</code> уже новое, а <code>value_in_use</code> ещё старое. Частая жалоба «я же поставил память, а ничего не изменилось» — как раз об этом.</p>' +
            '<p>Уберите первые две строки: придёт ошибка 15123. Память и процессоры — дополнительные параметры, сначала их нужно показать.</p>' +
            '<p>Некоторым параметрам мало и <code>RECONFIGURE</code>, они ждут перезапуска службы. В <code>sys.configurations</code> у таких <code>is_dynamic = 0</code>.</p>'
        },
        {
          t: 'text', title: 'Память: оставьте Windows её долю',
          html: '<p>SQL Server держит прочитанные страницы в памяти, чтобы реже ходить на диск, и берёт столько, сколько дадут. Предел по умолчанию — 2 147 483 647 МБ, то есть его нет. На сервере, где работает что-то ещё, памяти начнёт не хватать Windows, антивирусу, второй программе, и замедлится всё сразу.</p>' +
            '<p>Microsoft советует начать с <b>75%</b> памяти, которую не занимают другие программы:</p>' +
            '<table><tr><th>Память компьютера</th><td>16 ГБ</td><td>32 ГБ</td><td>64 ГБ</td></tr>' +
            '<tr><th><code>max server memory (MB)</code></th><td>12288</td><td>24576</td><td>49152</td></tr></table>' +
            '<p>В гигабайте 1024 мегабайта, поэтому 16 ГБ — это 16384 МБ, а три четверти от них — 12288. Дальше смотрят, сколько памяти остаётся свободной, и поправляют.</p>' +
            '<div class="tip"><b>«SQL Server съел всю память»</b>Если сервер занял почти всё, что ему разрешили, это не утечка. Он держит данные под рукой и отдаёт память, когда её просит Windows. Плохо, когда разрешили слишком много.</div>'
        },
        {
          t: 'example', title: 'Процессоры: сколько ядер одному запросу', write: true,
          html: '<p>Большой мешок монет пять кассиров пересчитают быстрее одного. Но если впятером считать горсть мелочи, больше времени уйдёт на договорённости. Меру держат два параметра:</p>' +
            '<ul><li><code>max degree of parallelism</code> (MAXDOP) — сколько ядер можно отдать одному запросу. 0 — сколько угодно;</li>' +
            '<li><code>cost threshold for parallelism</code> — начиная с какой оценочной стоимости запрос вообще стоит делить.</li></ul>',
          sql: 'SELECT cpu_count, physical_memory_kb / 1024 AS MemoryMB\n' +
            'FROM sys.dm_os_sys_info;\n' +
            '\n' +
            'EXEC sp_configure \'show advanced options\', 1;\n' +
            'RECONFIGURE;\n' +
            'EXEC sp_configure \'max degree of parallelism\', 8;\n' +
            'EXEC sp_configure \'cost threshold for parallelism\', 50;\n' +
            'RECONFIGURE;\n' +
            '\n' +
            '-- свой предел только для базы Bank\n' +
            'ALTER DATABASE SCOPED CONFIGURATION SET MAXDOP = 4;\n' +
            '\n' +
            'SELECT name, value_in_use\n' +
            'FROM sys.configurations\n' +
            'WHERE name IN (\'max degree of parallelism\', \'cost threshold for parallelism\');',
          after: '<p>Совет Microsoft для обычного сервера: до 8 ядер — MAXDOP не больше их числа, ядер больше — 8. На больших машинах с несколькими узлами NUMA (процессор со своей частью памяти) считают ядра одного узла.</p>' +
            '<p>Стоимость 5 — значение по умолчанию из девяностых. Microsoft называет его отправной точкой, а не рекомендацией. На практике часто начинают с 50 и смотрят на нагрузку.</p>' +
            '<p>Предел самой базы важнее серверного: запросы в <code>Bank</code> получат не больше четырёх ядер, в остальных базах — до восьми.</p>'
        },
        {
          t: 'example', title: 'tempdb: несколько одинаковых дверей', write: true,
          html: '<p>В <code>tempdb</code> одновременно создают свои временные таблицы сотни сеансов и толкаются у одной двери. Дверей делают несколько: файлов данных столько, сколько ядер, но для начала не больше восьми. И все <b>одного размера</b>.</p>',
          sql: 'ALTER DATABASE tempdb MODIFY FILE (NAME = tempdev, SIZE = 256MB, FILEGROWTH = 64MB);\n' +
            'ALTER DATABASE tempdb ADD FILE\n' +
            '    (NAME = temp2, FILENAME = \'D:\\SQL\\TempDB\\temp2.ndf\', SIZE = 256MB, FILEGROWTH = 64MB),\n' +
            '    (NAME = temp3, FILENAME = \'D:\\SQL\\TempDB\\temp3.ndf\', SIZE = 256MB, FILEGROWTH = 64MB),\n' +
            '    (NAME = temp4, FILENAME = \'D:\\SQL\\TempDB\\temp4.ndf\', SIZE = 256MB, FILEGROWTH = 64MB);\n' +
            '\n' +
            'SELECT name, type_desc, physical_name, size / 128 AS SizeMB, growth / 128 AS GrowthMB\n' +
            'FROM tempdb.sys.database_files;',
          after: '<p>Почему одинаковые? Сервер охотнее пишет туда, где больше свободного места. Один большой файл среди маленьких снова станет единственной дверью. Журнал при этом остаётся один: второй скорости не прибавит.</p>' +
            '<p>Файл <code>tempdev</code> по-прежнему на C:. Его путь меняет <code>MODIFY FILE (NAME = tempdev, FILENAME = \'…\')</code>, а действует новый путь после перезапуска службы.</p>'
        },
        {
          t: 'example', title: 'Осмотр чужого сервера',
          html: '<p>Первый день на новом месте. Одним запросом смотрим параметры, о которых чаще всего забывают:</p>',
          sql: 'SELECT name, value_in_use\n' +
            'FROM sys.configurations\n' +
            'WHERE name IN (\'max server memory (MB)\', \'max degree of parallelism\',\n' +
            '               \'cost threshold for parallelism\', \'backup compression default\',\n' +
            '               \'xp_cmdshell\', \'remote admin connections\')\n' +
            'ORDER BY name;',
          after: '<ul><li><code>backup compression default = 0</code> — копии не сжимаются. В Standard и Enterprise сжатие обычно включают: файл меньше, запись быстрее.</li>' +
            '<li><code>max server memory (MB)</code> и MAXDOP не настроены: так сервер выглядит, если после установки его не открывали.</li>' +
            '<li><code>remote admin connections = 0</code> — аварийный вход администратора (DAC) работает только с самого сервера. Включите его: он пустит вас, когда сервер уже никому не отвечает.</li>' +
            '<li><code>xp_cmdshell = 0</code> — хорошо. Эта процедура выполняет команды Windows прямо из запроса, и открывать её без нужды опасно (модуль 29).</li></ul>'
        },
        {
          t: 'quiz', id: 'm28l3q1',
          q: '<p>В <code>sys.configurations</code> у параметра памяти <code>value = 24576</code>, а <code>value_in_use = 2147483647</code>. Что забыли?</p>',
          options: [
            'Перезапустить Windows',
            'Выполнить RECONFIGURE',
            'Купить редакцию Enterprise',
            'Ничего: value_in_use показывает установленную память'
          ],
          answer: 1,
          explain: 'Значение записано, но не включено. После RECONFIGURE столбцы совпадут, перезапуск для памяти не нужен.'
        },
        {
          t: 'quiz', id: 'm28l3q2',
          q: '<p>На сервере 24 ядра в одном узле. MAXDOP стоит 0. Отчёт бухгалтерии забирает все ядра, и кассы ждут. Какое изменение разумнее всего?</p>',
          options: ['MAXDOP = 24', 'MAXDOP = 1 для всех', 'MAXDOP = 8', 'Отключить бухгалтерию'],
          answer: 2,
          explain: 'При восьми ядрах тяжёлый запрос останется быстрым, а остальные ядра достанутся другим. Единица запретила бы делить даже те запросы, которым это нужно, а 24 — то же самое, что 0.'
        }
      ],
      training: [
        {
          t: 'quiz', id: 'm28l3t1',
          q: '<p>Филиалу нужен SQL Server 2022. База сейчас 14 ГБ, резервные копии должен делать по расписанию сам сервер. Какая самая дешёвая редакция подойдёт?</p>',
          options: ['Express', 'Developer', 'Standard', 'Enterprise'],
          answer: 2,
          explain: 'У Express 2022 база не больше 10 ГБ, и в нём нет SQL Server Agent. Developer нельзя использовать для рабочих данных. Возможности Enterprise здесь не нужны.'
        },
        {
          t: 'task', id: 'm28l3t2', title: 'Новый сервер отчётов', write: true,
          text: '<p>Представьте, что сервер новый: <b>32 ГБ</b> памяти, <b>4 ядра</b>, кроме SQL Server на нём ничего нет. Настройте и включите:</p>' +
            '<ul><li><code>max server memory (MB)</code> — 75% памяти;</li>' +
            '<li><code>max degree of parallelism</code> — по числу ядер;</li>' +
            '<li><code>cost threshold for parallelism</code> — 50.</li></ul>',
          solution: 'EXEC sp_configure \'show advanced options\', 1;\n' +
            'RECONFIGURE;\n' +
            '\n' +
            'EXEC sp_configure \'max server memory (MB)\', 24576;\n' +
            'EXEC sp_configure \'max degree of parallelism\', 4;\n' +
            'EXEC sp_configure \'cost threshold for parallelism\', 50;\n' +
            'RECONFIGURE;',
          probe: [
            {
              sql: 'SELECT name, value, value_in_use FROM sys.configurations WHERE name IN (\'max server memory (MB)\', \'max degree of parallelism\', \'cost threshold for parallelism\');',
              msg: 'Действующие параметры сервера не такие, как в задании'
            }
          ],
          hint: '32 ГБ — это 32 × 1024 мегабайт. Возьмите от них три четверти.',
          wrong: [
            'EXEC sp_configure \'show advanced options\', 1; RECONFIGURE; EXEC sp_configure \'max server memory (MB)\', 24576; EXEC sp_configure \'max degree of parallelism\', 4; EXEC sp_configure \'cost threshold for parallelism\', 50;',
            'EXEC sp_configure \'show advanced options\', 1; RECONFIGURE; EXEC sp_configure \'max server memory (MB)\', 24; EXEC sp_configure \'max degree of parallelism\', 4; EXEC sp_configure \'cost threshold for parallelism\', 50; RECONFIGURE;',
            'EXEC sp_configure \'show advanced options\', 1; RECONFIGURE; EXEC sp_configure \'max server memory (MB)\', 24000; EXEC sp_configure \'max degree of parallelism\', 4; EXEC sp_configure \'cost threshold for parallelism\', 50; RECONFIGURE;'
          ],
          alsoOk: [
            'EXEC sp_configure \'show advanced options\', 1; RECONFIGURE; EXEC sys.sp_configure N\'cost threshold for parallelism\', N\'50\'; RECONFIGURE WITH OVERRIDE; EXEC sys.sp_configure N\'max degree of parallelism\', N\'4\'; RECONFIGURE; EXEC sys.sp_configure N\'max server memory (MB)\', N\'24576\'; RECONFIGURE; EXEC sp_configure \'show advanced options\', 0; RECONFIGURE;'
          ]
        },
        {
          t: 'task', id: 'm28l3t3', title: 'Кто забыл RECONFIGURE', write: true,
          setup: 'EXEC sp_configure \'show advanced options\', 1;\n' +
            'RECONFIGURE;\n' +
            'EXEC sp_configure \'backup compression default\', 1;\n' +
            'RECONFIGURE;\n' +
            'EXEC sp_configure \'max degree of parallelism\', 6;\n' +
            'EXEC sp_configure \'cost threshold for parallelism\', 40;',
          text: '<p>Сменщик уверяет, что настроил сервер, но разницы не видно. Найдите в <code>sys.configurations</code> параметры, у которых записанное значение <b>ещё не действует</b>. Выведите <code>name</code>, <code>value</code> и <code>value_in_use</code>. Сами настройки не трогайте.</p>',
          solution: 'SELECT name, value, value_in_use\nFROM sys.configurations\nWHERE value <> value_in_use;',
          probe: [
            {
              sql: 'SELECT name, value, value_in_use FROM sys.configurations WHERE name IN (\'max degree of parallelism\', \'cost threshold for parallelism\');',
              msg: 'Действующие параметры сервера не такие, как в задании'
            }
          ],
          check: { result: true, names: true },
          wrong: [
            'SELECT name, value, value_in_use FROM sys.configurations WHERE value > 0;',
            'RECONFIGURE; SELECT name, value, value_in_use FROM sys.configurations WHERE value <> value_in_use;'
          ],
          alsoOk: [
            'SELECT c.name, c.value, c.value_in_use FROM sys.configurations AS c WHERE NOT c.value = c.value_in_use ORDER BY c.name;'
          ]
        },
        {
          t: 'task', id: 'm28l3t4', title: 'Кривая tempdb', write: true,
          setup: 'ALTER DATABASE tempdb MODIFY FILE (NAME = tempdev, SIZE = 1GB, FILEGROWTH = 128MB);\n' +
            'ALTER DATABASE tempdb ADD FILE\n' +
            '    (NAME = temp2, FILENAME = \'D:\\SQL\\TempDB\\temp2.ndf\', SIZE = 64MB, FILEGROWTH = 1MB),\n' +
            '    (NAME = temp3, FILENAME = \'D:\\SQL\\TempDB\\temp3.ndf\', SIZE = 64MB, FILEGROWTH = 10%);',
          text: '<p>Сервер с четырьмя ядрами жалуется на очереди в <code>tempdb</code>. Файлов данных в ней три, и все разные: <code>tempdev</code> — 1 ГБ, <code>temp2</code> и <code>temp3</code> — по 64 МБ. Приведите их к одному виду: размер <b>1 ГБ</b>, рост <b>128 МБ</b>. Четвёртый файл добавьте сами: имя <code>temp4</code>, путь <code>D:\\SQL\\TempDB\\temp4.ndf</code>, те же размер и рост.</p>',
          solution: 'ALTER DATABASE tempdb MODIFY FILE (NAME = temp2, SIZE = 1GB, FILEGROWTH = 128MB);\n' +
            'ALTER DATABASE tempdb MODIFY FILE (NAME = temp3, SIZE = 1GB, FILEGROWTH = 128MB);\n' +
            'ALTER DATABASE tempdb ADD FILE\n' +
            '    (NAME = temp4, FILENAME = \'D:\\SQL\\TempDB\\temp4.ndf\', SIZE = 1GB, FILEGROWTH = 128MB);',
          probe: [
            {
              sql: 'SELECT name, physical_name, size / 128 AS SizeMB, growth, is_percent_growth FROM tempdb.sys.database_files WHERE type_desc = \'ROWS\';',
              msg: 'Файлы базы не такие, как в задании'
            }
          ],
          hint: 'Два MODIFY FILE и один ADD FILE. Файл tempdev уже такой, как нужно.',
          wrong: [
            'ALTER DATABASE tempdb MODIFY FILE (NAME = temp2, SIZE = 1GB); ALTER DATABASE tempdb MODIFY FILE (NAME = temp3, SIZE = 1GB); ALTER DATABASE tempdb ADD FILE (NAME = temp4, FILENAME = \'D:\\SQL\\TempDB\\temp4.ndf\', SIZE = 1GB, FILEGROWTH = 128MB);',
            'ALTER DATABASE tempdb MODIFY FILE (NAME = temp2, SIZE = 1GB, FILEGROWTH = 128MB); ALTER DATABASE tempdb MODIFY FILE (NAME = temp3, SIZE = 1GB, FILEGROWTH = 128MB);'
          ],
          alsoOk: [
            'USE master; ALTER DATABASE tempdb ADD FILE (NAME = temp4, FILENAME = \'D:\\SQL\\TempDB\\temp4.ndf\', SIZE = 1024MB, FILEGROWTH = 128MB); ALTER DATABASE tempdb MODIFY FILE (NAME = temp2, FILEGROWTH = 128MB); ALTER DATABASE tempdb MODIFY FILE (NAME = temp2, SIZE = 1024MB); ALTER DATABASE tempdb MODIFY FILE (NAME = temp3, FILEGROWTH = 128MB); ALTER DATABASE tempdb MODIFY FILE (NAME = temp3, SIZE = 1024MB);'
          ]
        },
        {
          t: 'order', id: 'm28l3t5',
          q: '<p>Вам дали новый компьютер под сервер базы. Расставьте шаги.</p>',
          items: [
            'Выбрать редакцию по размеру базы и требованиям',
            'Подготовить диски и учётные записи служб',
            'Установить сервер и последнее накопительное обновление',
            'Настроить память, MAXDOP и tempdb',
            'Настроить резервные копии и проверить восстановление',
            'Пустить на сервер программу и людей'
          ],
          explain: 'Людей пускают последними. Данные, которые появились раньше резервных копий, защитить уже нечем.'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm28hw1', title: 'Опись баз', write: true,
      setup: 'CREATE DATABASE Kassa\n' +
        'ON (NAME = Kassa_data, FILENAME = \'D:\\SQL\\Data\\Kassa.mdf\', SIZE = 1GB)\n' +
        'LOG ON (NAME = Kassa_log, FILENAME = \'E:\\SQL\\Log\\Kassa_log.ldf\', SIZE = 256MB);\n' +
        'CREATE DATABASE Archive2024\n' +
        'ON (NAME = Arch_1, FILENAME = \'D:\\SQL\\Data\\Archive_1.mdf\', SIZE = 3GB),\n' +
        '   (NAME = Arch_2, FILENAME = \'E:\\SQL\\Data\\Archive_2.ndf\', SIZE = 2GB)\n' +
        'LOG ON (NAME = Arch_log, FILENAME = \'E:\\SQL\\Log\\Archive_log.ldf\', SIZE = 64MB);\n' +
        'ALTER DATABASE Archive2024 SET RECOVERY SIMPLE;\n' +
        'ALTER DATABASE Archive2024 SET COMPATIBILITY_LEVEL = 140;',
      text: '<p>Вы принимаете сервер и составляете опись. Для каждой рабочей базы (<code>database_id &gt; 4</code>) выведите:</p>' +
        '<ul><li><code>DbName</code> — имя;</li>' +
        '<li><code>RecoveryModel</code> — модель восстановления (<code>recovery_model_desc</code>);</li>' +
        '<li><code>CompatLevel</code> — уровень совместимости;</li>' +
        '<li><code>DataMB</code> — размер всех файлов <b>данных</b> (<code>type_desc = \'ROWS\'</code>) в мегабайтах;</li>' +
        '<li><code>LogMB</code> — размер <b>журнала</b> (<code>\'LOG\'</code>).</li></ul>' +
        '<p>Базы — из <code>sys.databases</code>, файлы — из <code>sys.master_files</code>. Сложить только нужные файлы поможет <code>CASE</code>, это «ЕСЛИ» языка SQL: <code>SUM(CASE WHEN условие THEN size ELSE 0 END)</code>.</p>',
      solution: 'SELECT d.name AS DbName,\n' +
        '       d.recovery_model_desc AS RecoveryModel,\n' +
        '       d.compatibility_level AS CompatLevel,\n' +
        '       SUM(CASE WHEN f.type_desc = \'ROWS\' THEN f.size ELSE 0 END) / 128 AS DataMB,\n' +
        '       SUM(CASE WHEN f.type_desc = \'LOG\' THEN f.size ELSE 0 END) / 128 AS LogMB\n' +
        'FROM sys.databases d\n' +
        'JOIN sys.master_files f ON f.database_id = d.database_id\n' +
        'WHERE d.database_id > 4\n' +
        'GROUP BY d.name, d.recovery_model_desc, d.compatibility_level;',
      check: { result: true, names: true },
      hint: 'Одна строка на базу — значит, GROUP BY по имени, модели и уровню. В мегабайте 128 страниц.',
      wrong: [
        'SELECT d.name AS DbName, d.recovery_model_desc AS RecoveryModel, d.compatibility_level AS CompatLevel, f.size / 128 AS DataMB, l.size / 128 AS LogMB FROM sys.databases d JOIN sys.master_files f ON f.database_id = d.database_id AND f.type_desc = \'ROWS\' JOIN sys.master_files l ON l.database_id = d.database_id AND l.type_desc = \'LOG\' WHERE d.database_id > 4;',
        'SELECT d.name AS DbName, d.recovery_model_desc AS RecoveryModel, d.compatibility_level AS CompatLevel, SUM(f.size) / 128 AS DataMB, SUM(CASE WHEN f.type_desc = \'LOG\' THEN f.size ELSE 0 END) / 128 AS LogMB FROM sys.databases d JOIN sys.master_files f ON f.database_id = d.database_id WHERE d.database_id > 4 GROUP BY d.name, d.recovery_model_desc, d.compatibility_level;'
      ],
      alsoOk: [
        'SELECT d.name AS DbName, d.recovery_model_desc AS RecoveryModel, d.compatibility_level AS CompatLevel, (SELECT SUM(size) * 8 / 1024 FROM sys.master_files f WHERE f.database_id = d.database_id AND f.type_desc = \'ROWS\') AS DataMB, (SELECT SUM(size) * 8 / 1024 FROM sys.master_files f WHERE f.database_id = d.database_id AND f.type_desc = \'LOG\') AS LogMB FROM sys.databases d WHERE d.database_id > 4;'
      ]
    },
    {
      id: 'm28hw2', title: 'База для заявок', write: true,
      text: '<p>Кредитному отделу нужна база <code>LoanDesk</code>. Сейчас в их старой программе 900 МБ данных, каждый месяц прибавляется 150 МБ. Создайте базу так, чтобы файл данных без роста прожил <b>12 месяцев</b>:</p>' +
        '<ul><li>данные: <code>LoanDesk_data</code>, <code>D:\\SQL\\Data\\LoanDesk.mdf</code>, размер посчитайте, рост 256 МБ;</li>' +
        '<li>журнал: <code>LoanDesk_log</code>, <code>E:\\SQL\\Log\\LoanDesk_log.ldf</code>, размер 512 МБ, рост 64 МБ, но <b>не больше 8 ГБ</b> (<code>MAXSIZE</code>).</li></ul>' +
        '<p>Модель восстановления — <code>FULL</code>, уровень совместимости — 160: и то и другое у новой базы на этом сервере уже такое.</p>',
      solution: 'CREATE DATABASE LoanDesk\n' +
        'ON PRIMARY (\n' +
        '    NAME = LoanDesk_data,\n' +
        '    FILENAME = \'D:\\SQL\\Data\\LoanDesk.mdf\',\n' +
        '    SIZE = 2700MB,          -- 900 + 12 × 150\n' +
        '    FILEGROWTH = 256MB\n' +
        ')\n' +
        'LOG ON (\n' +
        '    NAME = LoanDesk_log,\n' +
        '    FILENAME = \'E:\\SQL\\Log\\LoanDesk_log.ldf\',\n' +
        '    SIZE = 512MB,\n' +
        '    MAXSIZE = 8GB,\n' +
        '    FILEGROWTH = 64MB\n' +
        ');',
      probe: [
        {
          sql: 'SELECT name, physical_name, size / 128 AS SizeMB, max_size, growth, is_percent_growth FROM LoanDesk.sys.database_files;',
          msg: 'Файлы базы не такие, как в задании'
        }
      ],
      hint: 'К сегодняшним 900 МБ прибавьте прирост за двенадцать месяцев.',
      wrong: [
        'CREATE DATABASE LoanDesk ON (NAME = LoanDesk_data, FILENAME = \'D:\\SQL\\Data\\LoanDesk.mdf\', SIZE = 1800MB, FILEGROWTH = 256MB) LOG ON (NAME = LoanDesk_log, FILENAME = \'E:\\SQL\\Log\\LoanDesk_log.ldf\', SIZE = 512MB, MAXSIZE = 8GB, FILEGROWTH = 64MB);',
        'CREATE DATABASE LoanDesk ON (NAME = LoanDesk_data, FILENAME = \'D:\\SQL\\Data\\LoanDesk.mdf\', SIZE = 2700MB, FILEGROWTH = 256MB) LOG ON (NAME = LoanDesk_log, FILENAME = \'E:\\SQL\\Log\\LoanDesk_log.ldf\', SIZE = 512MB, FILEGROWTH = 64MB);'
      ],
      alsoOk: [
        'CREATE DATABASE LoanDesk ON (NAME = LoanDesk_data, FILENAME = \'D:\\SQL\\Data\\LoanDesk.mdf\', SIZE = 2700, FILEGROWTH = 256) LOG ON (NAME = LoanDesk_log, FILENAME = \'E:\\SQL\\Log\\LoanDesk_log.ldf\', SIZE = 512, FILEGROWTH = 64); ALTER DATABASE LoanDesk MODIFY FILE (NAME = LoanDesk_log, MAXSIZE = 8192MB);'
      ]
    },
    {
      id: 'm28hw3', title: 'Наследство', write: true,
      setup: 'CREATE DATABASE OldCrm\n' +
        'ON (NAME = OldCrm_data, FILENAME = \'D:\\SQL\\Data\\OldCrm.mdf\', SIZE = 700MB, FILEGROWTH = 10%)\n' +
        'LOG ON (NAME = OldCrm_log, FILENAME = \'E:\\SQL\\Log\\OldCrm_log.ldf\', SIZE = 100MB, FILEGROWTH = 64MB);\n' +
        'ALTER DATABASE OldCrm SET AUTO_SHRINK ON;\n' +
        'ALTER DATABASE OldCrm SET AUTO_CLOSE ON;\n' +
        'ALTER DATABASE OldCrm SET PAGE_VERIFY NONE;\n' +
        'ALTER DATABASE OldCrm SET COMPATIBILITY_LEVEL = 110;',
      text: '<p>База <code>OldCrm</code> приехала со старого сервера вместе с плохими привычками: сама сжимает файлы, закрывается, когда из неё все вышли, не проверяет страницы, а файл данных <code>OldCrm_data</code> растёт на 10%. Приведите её в порядок:</p>' +
        '<ul><li>сжатие и автозакрытие выключить;</li><li>проверка страниц — <code>CHECKSUM</code>;</li>' +
        '<li>рост файла данных — 128 МБ.</li></ul>' +
        '<p>Уровень совместимости <b>не трогайте</b>: программу на новом уровне ещё не проверяли.</p>',
      solution: 'ALTER DATABASE OldCrm SET AUTO_SHRINK OFF;\n' +
        'ALTER DATABASE OldCrm SET AUTO_CLOSE OFF;\n' +
        'ALTER DATABASE OldCrm SET PAGE_VERIFY CHECKSUM;\n' +
        'ALTER DATABASE OldCrm MODIFY FILE (NAME = OldCrm_data, FILEGROWTH = 128MB);',
      probe: [
        {
          sql: 'SELECT name, is_auto_shrink_on, is_auto_close_on, page_verify_option_desc, compatibility_level FROM sys.databases WHERE name = \'OldCrm\';',
          msg: 'Параметры базы не такие, как в задании'
        },
        {
          sql: 'SELECT name, size / 128 AS SizeMB, growth, is_percent_growth FROM OldCrm.sys.database_files;',
          msg: 'Файлы базы не такие, как в задании'
        }
      ],
      hint: 'Три команды ALTER DATABASE … SET и одна MODIFY FILE.',
      wrong: [
        'ALTER DATABASE OldCrm SET AUTO_SHRINK OFF; ALTER DATABASE OldCrm SET AUTO_CLOSE OFF; ALTER DATABASE OldCrm SET PAGE_VERIFY CHECKSUM; ALTER DATABASE OldCrm SET COMPATIBILITY_LEVEL = 160; ALTER DATABASE OldCrm MODIFY FILE (NAME = OldCrm_data, FILEGROWTH = 128MB);',
        'ALTER DATABASE OldCrm SET AUTO_SHRINK OFF; ALTER DATABASE OldCrm MODIFY FILE (NAME = OldCrm_data, FILEGROWTH = 128MB);'
      ],
      alsoOk: [
        'ALTER DATABASE OldCrm SET AUTO_SHRINK OFF, AUTO_CLOSE OFF, PAGE_VERIFY CHECKSUM WITH ROLLBACK IMMEDIATE; USE OldCrm; ALTER DATABASE CURRENT MODIFY FILE (NAME = OldCrm_data, FILEGROWTH = 128MB);'
      ]
    },
    {
      id: 'm28hw4', title: 'Диск D: заполнен', write: true,
      setup: 'CREATE DATABASE Kassa\n' +
        'ON (NAME = Kassa_data, FILENAME = \'D:\\SQL\\Data\\Kassa.mdf\', SIZE = 6GB, FILEGROWTH = 512MB)\n' +
        'LOG ON (NAME = Kassa_log, FILENAME = \'E:\\SQL\\Log\\Kassa_log.ldf\', SIZE = 512MB, FILEGROWTH = 64MB);',
      text: '<p>На диске D: остались последние мегабайты. Новый диск привезут через неделю, а кассы работают сейчас. Для базы <code>Kassa</code>:</p>' +
        '<ol><li>запретите файлу <code>Kassa_data</code> расти: порция роста <b>0</b>;</li>' +
        '<li>добавьте второй файл данных <code>Kassa_data2</code> по пути <code>E:\\SQL\\Data\\Kassa_data2.ndf</code>: 2 ГБ, рост 256 МБ. Новые строки пойдут в него.</li></ol>',
      solution: 'ALTER DATABASE Kassa MODIFY FILE (NAME = Kassa_data, FILEGROWTH = 0);\n' +
        '\n' +
        'ALTER DATABASE Kassa ADD FILE (\n' +
        '    NAME = Kassa_data2,\n' +
        '    FILENAME = \'E:\\SQL\\Data\\Kassa_data2.ndf\',\n' +
        '    SIZE = 2GB,\n' +
        '    FILEGROWTH = 256MB\n' +
        ');',
      probe: [
        {
          sql: 'SELECT name, type_desc, physical_name, size / 128 AS SizeMB, growth FROM Kassa.sys.database_files;',
          msg: 'Файлы базы не такие, как в задании'
        }
      ],
      wrong: [
        'ALTER DATABASE Kassa ADD FILE (NAME = Kassa_data2, FILENAME = \'E:\\SQL\\Data\\Kassa_data2.ndf\', SIZE = 2GB, FILEGROWTH = 256MB);',
        'ALTER DATABASE Kassa MODIFY FILE (NAME = Kassa_data, FILEGROWTH = 0); ALTER DATABASE Kassa ADD LOG FILE (NAME = Kassa_data2, FILENAME = \'E:\\SQL\\Data\\Kassa_data2.ndf\', SIZE = 2GB, FILEGROWTH = 256MB);'
      ],
      alsoOk: [
        'USE master; ALTER DATABASE Kassa ADD FILE (NAME = Kassa_data2, FILENAME = \'E:\\SQL\\Data\\Kassa_data2.ndf\', SIZE = 2048MB, FILEGROWTH = 256MB) TO FILEGROUP [PRIMARY]; ALTER DATABASE Kassa MODIFY FILE (NAME = Kassa_data, FILEGROWTH = 0MB);'
      ]
    },
    {
      id: 'm28hw5', title: 'После чужих рук', write: true,
      setup: 'EXEC sp_configure \'show advanced options\', 1;\n' +
        'RECONFIGURE;\n' +
        'EXEC sp_configure \'max server memory (MB)\', 2048;\n' +
        'EXEC sp_configure \'max degree of parallelism\', 1;\n' +
        'EXEC sp_configure \'xp_cmdshell\', 1;\n' +
        'RECONFIGURE;',
      text: '<p>Сервер «настроил» подрядчик, и теперь всё медленно. Посмотрите в <code>sys.dm_os_sys_info</code>, сколько у учебного сервера памяти (<code>physical_memory_kb</code>) и ядер (<code>cpu_count</code>), и поставьте по советам из урока:</p>' +
        '<ul><li><code>max server memory (MB)</code> — 75% всей памяти, других программ на сервере нет;</li>' +
        '<li><code>max degree of parallelism</code> — столько, сколько ядер, но не больше 8;</li>' +
        '<li><code>xp_cmdshell</code> — выключить;</li><li><code>remote admin connections</code> — включить.</li></ul>',
      solution: 'SELECT cpu_count, physical_memory_kb / 1024 AS MemoryMB\n' +
        'FROM sys.dm_os_sys_info;          -- 8 ядер, 16384 МБ\n' +
        '\n' +
        'EXEC sp_configure \'show advanced options\', 1;\n' +
        'RECONFIGURE;\n' +
        '\n' +
        'EXEC sp_configure \'max server memory (MB)\', 12288;\n' +
        'EXEC sp_configure \'max degree of parallelism\', 8;\n' +
        'EXEC sp_configure \'xp_cmdshell\', 0;\n' +
        'EXEC sp_configure \'remote admin connections\', 1;\n' +
        'RECONFIGURE;',
      probe: [
        {
          sql: 'SELECT name, value_in_use FROM sys.configurations WHERE name IN (\'max server memory (MB)\', \'max degree of parallelism\', \'xp_cmdshell\', \'remote admin connections\');',
          msg: 'Действующие параметры сервера не такие, как в задании'
        }
      ],
      hint: 'Память в sys.dm_os_sys_info — в килобайтах, а параметр ждёт мегабайты.',
      wrong: [
        'EXEC sp_configure \'max server memory (MB)\', 12288; EXEC sp_configure \'max degree of parallelism\', 8; EXEC sp_configure \'xp_cmdshell\', 0; EXEC sp_configure \'remote admin connections\', 1;',
        'EXEC sp_configure \'max server memory (MB)\', 16384; EXEC sp_configure \'max degree of parallelism\', 0; EXEC sp_configure \'xp_cmdshell\', 0; EXEC sp_configure \'remote admin connections\', 1; RECONFIGURE;'
      ],
      alsoOk: [
        'EXEC sp_configure \'xp_cmdshell\', 0; RECONFIGURE; EXEC sp_configure \'remote admin connections\', 1; RECONFIGURE; EXEC sp_configure \'max degree of parallelism\', 8; RECONFIGURE; DECLARE @m int = (SELECT physical_memory_kb / 1024 * 3 / 4 FROM sys.dm_os_sys_info); EXEC sp_configure \'max server memory (MB)\', @m; RECONFIGURE;'
      ]
    },
    {
      id: 'm28hw6', title: 'База нового филиала', write: true,
      text: '<p>Банк открывает филиал № 9, программу для него делает подрядчик. Подготовьте базу <code>Filial9</code> целиком:</p>' +
        '<ol><li>данные: <code>Filial9_data</code>, <code>D:\\SQL\\Data\\Filial9.mdf</code>, 1 ГБ, рост 128 МБ; журнал: <code>Filial9_log</code>, <code>E:\\SQL\\Log\\Filial9_log.ldf</code>, 256 МБ, рост 64 МБ;</li>' +
        '<li>подрядчик проверял программу только на SQL Server 2019: поставьте соответствующий <b>уровень совместимости</b>;</li>' +
        '<li>включите <code>READ_COMMITTED_SNAPSHOT</code>;</li>' +
        '<li>внутри базы ограничьте запросы <b>двумя</b> ядрами: <code>ALTER DATABASE SCOPED CONFIGURATION SET MAXDOP = …</code>;</li>' +
        '<li>создайте в ней таблицу <code>dbo.DbPassport</code> со столбцами <code>Owner nvarchar(100) NOT NULL</code> и <code>Purpose nvarchar(200) NOT NULL</code> и добавьте строку: владелец — <b>Отдел сопровождения</b>, назначение — <b>Операции филиала 9</b>.</li></ol>',
      solution: 'CREATE DATABASE Filial9\n' +
        'ON PRIMARY (NAME = Filial9_data, FILENAME = \'D:\\SQL\\Data\\Filial9.mdf\', SIZE = 1GB, FILEGROWTH = 128MB)\n' +
        'LOG ON (NAME = Filial9_log, FILENAME = \'E:\\SQL\\Log\\Filial9_log.ldf\', SIZE = 256MB, FILEGROWTH = 64MB);\n' +
        'GO\n' +
        '\n' +
        'ALTER DATABASE Filial9 SET COMPATIBILITY_LEVEL = 150;\n' +
        'ALTER DATABASE Filial9 SET READ_COMMITTED_SNAPSHOT ON;\n' +
        'GO\n' +
        '\n' +
        'USE Filial9;\n' +
        'ALTER DATABASE SCOPED CONFIGURATION SET MAXDOP = 2;\n' +
        '\n' +
        'CREATE TABLE dbo.DbPassport (\n' +
        '    Owner   nvarchar(100) NOT NULL,\n' +
        '    Purpose nvarchar(200) NOT NULL\n' +
        ');\n' +
        '\n' +
        'INSERT INTO dbo.DbPassport (Owner, Purpose)\n' +
        'VALUES (N\'Отдел сопровождения\', N\'Операции филиала 9\');',
      probe: [
        {
          sql: 'SELECT name, physical_name, size / 128 AS SizeMB, growth, is_percent_growth FROM Filial9.sys.database_files;',
          msg: 'Файлы базы не такие, как в задании'
        },
        {
          sql: 'SELECT name, compatibility_level, is_read_committed_snapshot_on FROM sys.databases WHERE name = \'Filial9\';',
          msg: 'Параметры базы не такие, как в задании'
        },
        {
          sql: 'SELECT name, value FROM Filial9.sys.database_scoped_configurations WHERE name = \'MAXDOP\';',
          msg: 'MAXDOP нужно задать внутри базы Filial9'
        },
        'SELECT Owner, Purpose FROM Filial9.dbo.DbPassport;',
        { sql: 'INSERT INTO Filial9.dbo.DbPassport (Owner) VALUES (N\'?\');', msg: 'Назначение базы должно быть обязательным' }
      ],
      hint: 'Команды про MAXDOP и таблицу действуют в текущей базе. Перед ними нужен USE Filial9.',
      wrong: [
        'CREATE DATABASE Filial9 ON (NAME = Filial9_data, FILENAME = \'D:\\SQL\\Data\\Filial9.mdf\', SIZE = 1GB, FILEGROWTH = 128MB) LOG ON (NAME = Filial9_log, FILENAME = \'E:\\SQL\\Log\\Filial9_log.ldf\', SIZE = 256MB, FILEGROWTH = 64MB);\n' +
          'GO\n' +
          'ALTER DATABASE Filial9 SET COMPATIBILITY_LEVEL = 150; ALTER DATABASE Filial9 SET READ_COMMITTED_SNAPSHOT ON; ALTER DATABASE SCOPED CONFIGURATION SET MAXDOP = 2;\n' +
          'CREATE TABLE Filial9.dbo.DbPassport (Owner nvarchar(100) NOT NULL, Purpose nvarchar(200) NOT NULL); INSERT INTO Filial9.dbo.DbPassport VALUES (N\'Отдел сопровождения\', N\'Операции филиала 9\');',
        'CREATE DATABASE Filial9 ON (NAME = Filial9_data, FILENAME = \'D:\\SQL\\Data\\Filial9.mdf\', SIZE = 1GB, FILEGROWTH = 128MB) LOG ON (NAME = Filial9_log, FILENAME = \'E:\\SQL\\Log\\Filial9_log.ldf\', SIZE = 256MB, FILEGROWTH = 64MB);\n' +
          'GO\n' +
          'USE Filial9; ALTER DATABASE Filial9 SET COMPATIBILITY_LEVEL = 140; ALTER DATABASE Filial9 SET READ_COMMITTED_SNAPSHOT ON; ALTER DATABASE SCOPED CONFIGURATION SET MAXDOP = 2;\n' +
          'CREATE TABLE dbo.DbPassport (Owner nvarchar(100) NOT NULL, Purpose nvarchar(200) NOT NULL); INSERT INTO dbo.DbPassport VALUES (N\'Отдел сопровождения\', N\'Операции филиала 9\');'
      ],
      alsoOk: [
        'CREATE DATABASE Filial9 ON (NAME = Filial9_data, FILENAME = \'D:\\SQL\\Data\\Filial9.mdf\', SIZE = 1024MB, FILEGROWTH = 128MB) LOG ON (NAME = Filial9_log, FILENAME = \'E:\\SQL\\Log\\Filial9_log.ldf\', SIZE = 256MB, FILEGROWTH = 64MB);\n' +
          'GO\n' +
          'USE Filial9;\n' +
          'CREATE TABLE DbPassport (Owner nvarchar(100) NOT NULL, Purpose nvarchar(200) NOT NULL);\n' +
          'INSERT INTO DbPassport SELECT N\'Отдел сопровождения\', N\'Операции филиала 9\';\n' +
          'ALTER DATABASE CURRENT SET COMPATIBILITY_LEVEL = 150;\n' +
          'ALTER DATABASE SCOPED CONFIGURATION SET MAXDOP = 2;\n' +
          'USE master;\n' +
          'ALTER DATABASE Filial9 SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;'
      ]
    }
  ]
});
