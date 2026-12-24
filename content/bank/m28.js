/* Модуль 28: игры, тренажёр и экзамен. Формат — docs/КОНТЕНТ.md и начало content/games.js */
COURSE.addBank('m28', {
  games: {
    tables: {
      m28bases: {
        cols: ['Name', 'State', 'Recovery', 'Lvl'],
        rows: [
          ['Bank', 'ONLINE', 'FULL', 160],
          ['Kassa', 'ONLINE', 'SIMPLE', 130],
          ['Penalty', 'OFFLINE', 'FULL', 120],
          ['Reports', 'ONLINE', 'SIMPLE', 160],
          ['Archive', 'SUSPECT', 'SIMPLE', 140],
          ['Cards', 'ONLINE', 'FULL', 150]
        ]
      },
      m28files: {
        cols: ['FileName', 'Disk', 'SizeMB', 'GrowthPct'],
        rows: [
          ['Bank.mdf', 'D', 50000, 0],
          ['Bank_log.ldf', 'E', 8000, 0],
          ['Kassa.mdf', 'C', 900, 10],
          ['Cards.mdf', 'D', 300000, 10],
          ['Cards_log.ldf', 'D', 20000, 0],
          ['Old.mdf', 'C', 200, 0]
        ]
      }
    },
    cards: [
      [
        'Экземпляр',
        'Одна установленная копия SQL Server со своими базами, входами и настройками',
        'Бизнес-центр: своя охрана, свои арендаторы'
      ],
      ['master', 'Системная база: имена входа, список баз, настройки сервера', 'Домовая книга'],
      ['model', 'Образец, с которого копируется каждая новая база', 'Бланк договора, где условия уже напечатаны'],
      ['msdb', 'Задания SQL Server Agent, расписания, история резервных копий', 'Журнал дежурного'],
      [
        'tempdb',
        'Временные таблицы и черновики запросов. При запуске сервера создаётся заново',
        'Доска, которую стирают каждое утро'
      ],
      ['Журнал транзакций', 'Файл .ldf: сюда сначала записывается каждое изменение', 'Бортовой самописец'],
      [
        'FILEGROWTH',
        'На сколько вырастет файл, когда место в нём кончится',
        'Канистра в багажнике: выручит, но ехать только на ней нельзя'
      ],
      ['RECONFIGURE', 'Включает значения, которые записала sp_configure', 'Кнопка «Применить» в окне настроек'],
      ['MAXDOP', 'Сколько ядер можно отдать одному запросу', 'Сколько кассиров посадить за один мешок монет'],
      [
        'Уровень совместимости',
        'По правилам какой версии сервер работает с этой базой',
        'Новый телефон в режиме «как раньше»'
      ]
    ],
    words: [
      ['MASTER', 'Системная база с именами входа и списком баз'],
      ['MODEL', 'Образец для новых баз'],
      ['TEMPDB', 'База, которая рождается заново при каждом запуске'],
      ['MSDB', 'Здесь живут задания и расписания'],
      ['SSMS', 'Главный пульт администратора, коротко'],
      ['SQLCMD', 'Утилита командной строки для запросов'],
      ['AGENT', 'Служба, которая запускает задания по расписанию'],
      ['EXPRESS', 'Бесплатная редакция для маленьких рабочих баз'],
      ['ONLINE', 'Состояние открытой базы'],
      ['MAXDOP', 'Предел ядер на один запрос'],
      ['COLLATION', 'Правила сравнения строк по-английски']
    ],
    tasks: [
      [
        'sort',
        'Что в какой системной базе лежит?',
        [
          ['master', ['имена входа', 'настройки сервера']],
          ['msdb', ['задания Agent', 'история резервных копий']],
          ['tempdb', ['временные таблицы', 'черновики сортировок']]
        ],
        'master помнит о сервере, msdb — о расписаниях, tempdb не помнит ничего.'
      ],
      [
        'pairs',
        'Соедините расширение и содержимое',
        [
          ['.mdf', 'основной файл данных'],
          ['.ndf', 'дополнительный файл данных'],
          ['.ldf', 'журнал транзакций'],
          ['.bak', 'резервная копия']
        ],
        'mdf и ldf есть у каждой базы, ndf — по необходимости, bak появляется после BACKUP.'
      ],
      ['res', 'SELECT DB_NAME(3)', ['master', 'msdb', 'tempdb'], 'Порядок такой: master, tempdb, model, msdb.'],
      [
        'res',
        'SELECT 16 * 1024 * 3 / 4',
        ['12000', '16384', '16000'],
        'Три четверти от 16 ГБ в мегабайтах — это max server memory для сервера с 16 ГБ.'
      ],
      ['res', 'SELECT 25600 * 8 / 1024', ['25600', '25', '3200'], 'Размер 25600 страниц по 8 КБ — это 200 МБ.'],
      [
        'build',
        'Соберите команду: закрыть базу Bank от изменений',
        'ALTER DATABASE | Bank | SET | READ_ONLY',
        ['UPDATE', 'OFFLINE', 'ON'],
        'Параметры базы меняет ALTER DATABASE … SET.'
      ],
      [
        'build',
        'Соберите команду: добавить базе Bank файловую группу',
        'ALTER DATABASE | Bank | ADD | FILEGROUP | Archive',
        ['SET', 'TABLE'],
        'ADD FILEGROUP создаёт группу, потом в неё добавляют файл.'
      ],
      [
        'gap',
        'Включите сжатие резервных копий',
        'EXEC {sp_configure} \'backup compression default\', 1;\n{RECONFIGURE};',
        ['RESTART', 'sp_help'],
        'Первая команда записывает значение, вторая его включает.'
      ],
      [
        'gap',
        'Поставьте файлу данных нормальный рост',
        'ALTER DATABASE Bank {MODIFY FILE} (NAME = Bank, {FILEGROWTH} = 256MB);',
        ['ADD FILE', 'MAXSIZE'],
        'Файл уже есть, поэтому MODIFY. Порция роста — FILEGROWTH.'
      ],
      [
        'rows',
        'Какие базы попадут в список «программа не откроет»?',
        'm28bases',
        'State <> \'ONLINE\'',
        'Работает только база в состоянии ONLINE.'
      ],
      [
        'rows',
        'Каким файлам нужно исправить рост или место?',
        'm28files',
        'GrowthPct > 0 OR Disk = \'C\'',
        'Рост в процентах опасен для больших файлов, а рабочим базам не место на системном диске.'
      ],
      [
        'bug',
        'Память задали, но сервер её не соблюдает. После какой строки не хватает команды?',
        [
          'EXEC sp_configure \'show advanced options\', 1;',
          'RECONFIGURE;',
          'EXEC sp_configure \'max server memory (MB)\', 12288;'
        ],
        2,
        'После последней строки нужен ещё один RECONFIGURE: без него новое значение только записано.'
      ],
      [
        'bug',
        'База создаётся с ошибкой. Какая строка виновата?',
        [
          'CREATE DATABASE Kassa',
          'ON (NAME = Kassa_data, FILENAME = \'D:\\SQL\\Data\\Kassa.mdf\',',
          '    SIZE = 1GB, FILEGROWTH = 128MB)',
          'LOG (NAME = Kassa_log, FILENAME = \'E:\\SQL\\Log\\Kassa_log.ldf\');'
        ],
        3,
        'Журнал описывают после слов LOG ON.'
      ],
      [
        'order',
        'Как поднять уровень совместимости без сюрпризов?',
        ['Проверить программу на копии базы', 'Включить Query Store', 'Поднять уровень', 'Сравнить скорость запросов'],
        'Чтобы сравнить, нужны замеры «до». Их и собирает Query Store.'
      ],
      [
        'order',
        'Программа не видит базу. Что проверять сначала?',
        ['Запущена ли служба SQL Server', 'Открыта ли база', 'Виден ли сервер по сети', 'Верны ли вход и права программы'],
        'От самого глубокого слоя — к программе.'
      ],
      [
        'tf',
        'Таблица, созданная в `tempdb` без решётки, переживёт перезапуск сервера',
        false,
        'tempdb создаётся заново целиком, вместе с обычными таблицами.'
      ],
      [
        'tf',
        'После переноса на новый сервер база сохраняет прежний уровень совместимости',
        true,
        'Поднимают его отдельной командой, когда программа проверена.'
      ],
      [
        'q',
        'Размер файла данных — 500 ГБ, рост — 10%. Сколько места попросит следующий прирост?',
        ['50 ГБ', '64 МБ', '10 МБ', '5 ГБ'],
        'Проценты считают от текущего размера, поэтому рост задают в мегабайтах.'
      ],
      [
        'q',
        'Где нельзя использовать редакцию Developer?',
        ['На рабочем сервере с данными клиентов', 'На компьютере разработчика', 'На тестовом сервере', 'На учебном сервере'],
        'Возможности у неё как у Enterprise, но лицензия — только для разработки и тестов.'
      ]
    ]
  },
  trainer: [
    {
      id: 't28-1', level: 1, title: 'Кто не открыт', tags: ['sys.databases'], write: true,
      setup: 'CREATE DATABASE Penalty;\nCREATE DATABASE Kassa;\nALTER DATABASE Penalty SET OFFLINE;',
      text: '<p>Дежурный пишет: «Программа штрафов не запускается». Выведите имя (<code>name</code>) и состояние (<code>state_desc</code>) всех баз сервера, которые сейчас <b>не открыты</b>, то есть не <code>ONLINE</code>.</p>',
      solution: 'SELECT name, state_desc\nFROM sys.databases\nWHERE state_desc <> \'ONLINE\';',
      check: { result: true, names: true },
      wrong: [
        'SELECT name, state_desc FROM sys.databases;',
        'SELECT name, state_desc FROM sys.databases WHERE state_desc = \'ONLINE\';'
      ],
      alsoOk: ['SELECT name, state_desc FROM sys.databases WHERE state <> 0;']
    },
    {
      id: 't28-2', level: 1, title: 'Две настройки в первый день', tags: ['sp_configure'], write: true,
      text: '<p>Включите на сервере два параметра: <code>backup compression default</code> (сжимать резервные копии) и <code>remote admin connections</code> (аварийный вход администратора по сети). Оба должны <b>действовать</b>, а не только быть записаны. Показывать дополнительные параметры для них не нужно.</p>',
      solution: 'EXEC sp_configure \'backup compression default\', 1;\nEXEC sp_configure \'remote admin connections\', 1;\nRECONFIGURE;',
      probe: [
        {
          sql: 'SELECT name, value_in_use FROM sys.configurations WHERE name IN (\'backup compression default\', \'remote admin connections\');',
          msg: 'Действующие параметры сервера не такие, как в задании'
        }
      ],
      wrong: [
        'EXEC sp_configure \'backup compression default\', 1; EXEC sp_configure \'remote admin connections\', 1;',
        'EXEC sp_configure \'backup compression default\', 1; RECONFIGURE; EXEC sp_configure \'remote admin connections\', 1;'
      ],
      alsoOk: [
        'EXEC sp_configure \'remote admin connections\', 1; RECONFIGURE; EXEC sp_configure \'backup compression default\', 1; RECONFIGURE;'
      ]
    },
    {
      id: 't28-3', level: 2, title: 'Рост в процентах', tags: ['sys.master_files'], write: true,
      setup: 'CREATE DATABASE Cards\n' +
        'ON (NAME = Cards_data, FILENAME = \'D:\\SQL\\Data\\Cards.mdf\', SIZE = 4GB, FILEGROWTH = 10%)\n' +
        'LOG ON (NAME = Cards_log, FILENAME = \'E:\\SQL\\Log\\Cards_log.ldf\', SIZE = 512MB, FILEGROWTH = 64MB);\n' +
        'CREATE DATABASE OldCrm\n' +
        'ON (NAME = OldCrm_data, FILENAME = \'D:\\SQL\\Data\\OldCrm.mdf\', SIZE = 700MB, FILEGROWTH = 512KB)\n' +
        'LOG ON (NAME = OldCrm_log, FILENAME = \'E:\\SQL\\Log\\OldCrm_log.ldf\', SIZE = 300MB, FILEGROWTH = 25%);',
      text: '<p>Найдите во всех базах файлы, которые растут <b>на проценты</b>. Выведите <code>DbName</code> — имя базы, <code>LogicalName</code> — логическое имя файла, <code>NextGrowthMB</code> — сколько мегабайт он попросит при <b>следующем</b> приросте: размер файла в мегабайтах, умноженный на процент и делённый на 100 (целое число).</p>',
      solution: 'SELECT DB_NAME(database_id)        AS DbName,\n' +
        '       name                        AS LogicalName,\n' +
        '       size / 128 * growth / 100   AS NextGrowthMB\n' +
        'FROM sys.master_files\n' +
        'WHERE is_percent_growth = 1;',
      check: { result: true, names: true },
      hint: 'О процентах говорит столбец is_percent_growth. Сам процент лежит в growth.',
      wrong: [
        'SELECT DB_NAME(database_id) AS DbName, name AS LogicalName, size / 128 * growth / 100 AS NextGrowthMB FROM sys.master_files WHERE growth <= 100;',
        'SELECT DB_NAME(database_id) AS DbName, name AS LogicalName, growth AS NextGrowthMB FROM sys.master_files WHERE is_percent_growth = 1;',
        'SELECT DB_NAME(database_id) AS DbName, name AS LogicalName, size * growth / 100 AS NextGrowthMB FROM sys.master_files WHERE is_percent_growth = 1;'
      ],
      alsoOk: [
        'SELECT d.name AS DbName, f.name AS LogicalName, (f.size * 8 / 1024) * f.growth / 100 AS NextGrowthMB FROM sys.master_files f JOIN sys.databases d ON d.database_id = f.database_id WHERE f.is_percent_growth = 1;'
      ]
    },
    {
      id: 't28-4', level: 2, title: 'Забытый чек', tags: ['READ_ONLY'], write: true,
      setup: 'CREATE DATABASE Archive2025;\n' +
        'GO\n' +
        'USE Archive2025;\n' +
        'CREATE TABLE Ops (OpID int NOT NULL PRIMARY KEY, Amount decimal(18, 2) NOT NULL);\n' +
        'INSERT INTO Ops (OpID, Amount) VALUES (1, 500), (2, 1200);\n' +
        'USE Bank;\n' +
        'ALTER DATABASE Archive2025 SET READ_ONLY;',
      text: '<p>База <code>Archive2025</code> открыта только для чтения, а бухгалтер нашёл забытый чек. Откройте базу на запись, добавьте в таблицу <code>dbo.Ops</code> строку с номером <code>OpID</code> 3 и суммой <code>Amount</code> 900 и <b>снова закройте</b> базу от изменений.</p>',
      solution: 'ALTER DATABASE Archive2025 SET READ_WRITE;\n' +
        'GO\n' +
        '\n' +
        'INSERT INTO Archive2025.dbo.Ops (OpID, Amount)\n' +
        'VALUES (3, 900);\n' +
        'GO\n' +
        '\n' +
        'ALTER DATABASE Archive2025 SET READ_ONLY;',
      probe: [
        'SELECT OpID, Amount FROM Archive2025.dbo.Ops;',
        { sql: 'INSERT INTO Archive2025.dbo.Ops (OpID, Amount) VALUES (4, 1);', msg: 'База снова должна быть закрыта от изменений' }
      ],
      wrong: [
        'ALTER DATABASE Archive2025 SET READ_WRITE; INSERT INTO Archive2025.dbo.Ops (OpID, Amount) VALUES (3, 900);',
        'ALTER DATABASE Archive2025 SET READ_WRITE; ALTER DATABASE Archive2025 SET READ_ONLY;'
      ],
      alsoOk: [
        'ALTER DATABASE Archive2025 SET READ_WRITE WITH ROLLBACK IMMEDIATE; USE Archive2025; INSERT INTO Ops VALUES (3, 900.00); USE master; ALTER DATABASE Archive2025 SET READ_ONLY WITH NO_WAIT;'
      ]
    },
    {
      id: 't28-5', level: 3, title: 'Данные и журнал рядом', tags: ['sys.master_files', 'JOIN'], write: true,
      setup: 'CREATE DATABASE Kassa\n' +
        'ON (NAME = Kassa_data, FILENAME = \'D:\\SQL\\Data\\Kassa.mdf\')\n' +
        'LOG ON (NAME = Kassa_log, FILENAME = \'E:\\SQL\\Log\\Kassa_log.ldf\');\n' +
        'CREATE DATABASE Cards\n' +
        'ON (NAME = Cards_data, FILENAME = \'D:\\SQL\\Data\\Cards.mdf\')\n' +
        'LOG ON (NAME = Cards_log, FILENAME = \'D:\\SQL\\Data\\Cards_log.ldf\');',
      text: '<p>Найдите рабочие базы (<code>database_id &gt; 4</code>), у которых файл данных и журнал лежат <b>на одном диске</b>. Выведите <code>DbName</code> — имя базы и <code>Disk</code> — букву диска, первую букву пути <code>physical_name</code>. У всех баз здесь по одному файлу данных и по одному журналу.</p>',
      solution: 'SELECT DB_NAME(d.database_id)   AS DbName,\n' +
        '       LEFT(d.physical_name, 1) AS Disk\n' +
        'FROM sys.master_files d\n' +
        'JOIN sys.master_files l ON l.database_id = d.database_id\n' +
        'WHERE d.type_desc = \'ROWS\'\n' +
        '  AND l.type_desc = \'LOG\'\n' +
        '  AND LEFT(d.physical_name, 1) = LEFT(l.physical_name, 1)\n' +
        '  AND d.database_id > 4;',
      check: { result: true, names: true },
      hint: 'Соедините sys.master_files саму с собой по database_id: слева файл данных, справа журнал. Первую букву даёт LEFT(…, 1).',
      wrong: [
        'SELECT DB_NAME(database_id) AS DbName, LEFT(physical_name, 1) AS Disk FROM sys.master_files WHERE type_desc = \'ROWS\' AND database_id > 4;',
        'SELECT DB_NAME(d.database_id) AS DbName, LEFT(d.physical_name, 1) AS Disk FROM sys.master_files d JOIN sys.master_files l ON l.database_id = d.database_id WHERE LEFT(d.physical_name, 1) = LEFT(l.physical_name, 1) AND d.database_id > 4;'
      ],
      alsoOk: [
        'SELECT DB_NAME(database_id) AS DbName, MIN(LEFT(physical_name, 1)) AS Disk FROM sys.master_files WHERE database_id > 4 GROUP BY database_id HAVING COUNT(DISTINCT LEFT(physical_name, 1)) = 1;'
      ]
    },
    {
      id: 't28-6', level: 3, title: 'Файловая группа для архива', tags: ['FILEGROUP'], write: true,
      setup: 'CREATE DATABASE Kassa\n' +
        'ON (NAME = Kassa_data, FILENAME = \'D:\\SQL\\Data\\Kassa.mdf\', SIZE = 1GB)\n' +
        'LOG ON (NAME = Kassa_log, FILENAME = \'E:\\SQL\\Log\\Kassa_log.ldf\', SIZE = 256MB);',
      text: '<p>Старые чеки решили держать на отдельном медленном диске. Добавьте базе <code>Kassa</code> файловую группу <code>Archive</code>, а в неё — файл <code>Kassa_arch</code> по пути <code>E:\\SQL\\Data\\Kassa_arch.ndf</code>: размер 4 ГБ, рост 512 МБ.</p>',
      solution: 'ALTER DATABASE Kassa ADD FILEGROUP Archive;\n' +
        '\n' +
        'ALTER DATABASE Kassa ADD FILE (\n' +
        '    NAME = Kassa_arch,\n' +
        '    FILENAME = \'E:\\SQL\\Data\\Kassa_arch.ndf\',\n' +
        '    SIZE = 4GB,\n' +
        '    FILEGROWTH = 512MB\n' +
        ') TO FILEGROUP Archive;',
      probe: [
        {
          sql: 'SELECT g.name AS GroupName, f.name, f.physical_name, f.size / 128 AS SizeMB, f.growth, f.is_percent_growth FROM Kassa.sys.database_files f LEFT JOIN Kassa.sys.filegroups g ON g.data_space_id = f.data_space_id;',
          msg: 'Файлы базы не такие, как в задании'
        },
        { sql: 'SELECT name FROM Kassa.sys.filegroups;', msg: 'Файловые группы не такие, как в задании' }
      ],
      hint: 'Сначала группа, потом файл. В конце ADD FILE укажите, в какую группу он идёт: TO FILEGROUP ….',
      wrong: [
        'ALTER DATABASE Kassa ADD FILEGROUP Archive; ALTER DATABASE Kassa ADD FILE (NAME = Kassa_arch, FILENAME = \'E:\\SQL\\Data\\Kassa_arch.ndf\', SIZE = 4GB, FILEGROWTH = 512MB);',
        'ALTER DATABASE Kassa ADD FILEGROUP Archive;'
      ],
      alsoOk: [
        'USE Kassa; ALTER DATABASE CURRENT ADD FILEGROUP [Archive]; ALTER DATABASE CURRENT ADD FILE (NAME = N\'Kassa_arch\', FILENAME = N\'E:\\SQL\\Data\\Kassa_arch.ndf\', SIZE = 4096MB, FILEGROWTH = 512MB) TO FILEGROUP [Archive];'
      ]
    },
    {
      id: 't28-7', level: 4, title: 'Журнал переезжает', tags: ['MODIFY FILE', 'OFFLINE'], write: true,
      setup: 'CREATE DATABASE Kassa\n' +
        'ON (NAME = Kassa_data, FILENAME = \'D:\\SQL\\Data\\Kassa.mdf\', SIZE = 1GB)\n' +
        'LOG ON (NAME = Kassa_log, FILENAME = \'D:\\SQL\\Data\\Kassa_log.ldf\', SIZE = 256MB);',
      text: '<p>Журнал базы <code>Kassa</code> лежит на одном диске с данными. Перенесите его в <code>E:\\SQL\\Log\\Kassa_log.ldf</code>. Порядок такой:</p>' +
        '<ol><li>сообщить серверу новый путь файла <code>Kassa_log</code>;</li>' +
        '<li>закрыть базу (<code>OFFLINE</code>), никого не дожидаясь;</li>' +
        '<li>перенести сам файл средствами Windows — в учебном сервере этот шаг пропустите, он считает файл перенесённым;</li>' +
        '<li>открыть базу.</li></ol>',
      solution: 'ALTER DATABASE Kassa MODIFY FILE (\n' +
        '    NAME = Kassa_log,\n' +
        '    FILENAME = \'E:\\SQL\\Log\\Kassa_log.ldf\'\n' +
        ');\n' +
        'ALTER DATABASE Kassa SET OFFLINE WITH ROLLBACK IMMEDIATE;\n' +
        '-- здесь файл переносят на диск E:\n' +
        'ALTER DATABASE Kassa SET ONLINE;',
      probe: [
        { sql: 'SELECT name, physical_name FROM Kassa.sys.database_files;', msg: 'Файлы базы не такие, как в задании' },
        { sql: 'SELECT name, state_desc FROM sys.databases WHERE name = \'Kassa\';', msg: 'Параметры базы не такие, как в задании' }
      ],
      check: { require: [['\\bOFFLINE\\b', 'Файл работающей базы занят: на время переноса её нужно закрыть — SET OFFLINE.']] },
      wrong: [
        'ALTER DATABASE Kassa MODIFY FILE (NAME = Kassa_log, FILENAME = \'E:\\SQL\\Log\\Kassa_log.ldf\'); ALTER DATABASE Kassa SET OFFLINE;',
        'ALTER DATABASE Kassa MODIFY FILE (NAME = Kassa_log, FILENAME = \'E:\\SQL\\Log\\Kassa_log.ldf\');',
        'ALTER DATABASE Kassa SET OFFLINE; ALTER DATABASE Kassa SET ONLINE;'
      ],
      alsoOk: [
        'USE master; ALTER DATABASE Kassa SET OFFLINE WITH ROLLBACK IMMEDIATE; ALTER DATABASE Kassa MODIFY FILE (NAME = Kassa_log, FILENAME = \'E:\\SQL\\Log\\Kassa_log.ldf\'); ALTER DATABASE Kassa SET ONLINE;'
      ]
    },
    {
      id: 't28-8', level: 5, title: 'Принять базу от подрядчика', tags: ['ALTER DATABASE', 'sp_configure'], write: true,
      setup: 'CREATE DATABASE Vendor_final_new\n' +
        'ON (NAME = v_data, FILENAME = \'D:\\SQL\\Data\\v.mdf\', SIZE = 300MB, FILEGROWTH = 1MB)\n' +
        'LOG ON (NAME = v_log, FILENAME = \'E:\\SQL\\Log\\v.ldf\', SIZE = 50MB, FILEGROWTH = 10%);\n' +
        'ALTER DATABASE Vendor_final_new SET RECOVERY SIMPLE;\n' +
        'ALTER DATABASE Vendor_final_new SET AUTO_SHRINK ON;\n' +
        'ALTER DATABASE Vendor_final_new SET COMPATIBILITY_LEVEL = 140;\n' +
        'ALTER DATABASE Vendor_final_new SET QUERY_STORE = OFF;\n' +
        'ALTER DATABASE Vendor_final_new SET SINGLE_USER;',
      text: '<p>Подрядчик сдал базу <code>Vendor_final_new</code> «готовой к работе». Завтра с ней начнут работать люди. Сделайте так:</p>' +
        '<ul><li>имя базы — <code>Insurance</code>, доступ открыт всем;</li>' +
        '<li>файл данных <code>v_data</code>: в базе прибавляется 200 МБ в месяц, места должно хватить на <b>10 месяцев</b> сверх нынешних 300 МБ, рост 128 МБ;</li>' +
        '<li>журнал <code>v_log</code>: 512 МБ, рост 64 МБ;</li>' +
        '<li>модель восстановления — <code>FULL</code>, автоматическое сжатие выключено;</li>' +
        '<li>уровень совместимости оставьте как есть, но включите <b>Query Store</b> (<code>SET QUERY_STORE = ON</code>): после месяца замеров уровень поднимут.</li></ul>',
      solution: 'ALTER DATABASE Vendor_final_new SET MULTI_USER WITH ROLLBACK IMMEDIATE;\n' +
        'ALTER DATABASE Vendor_final_new MODIFY NAME = Insurance;\n' +
        'GO\n' +
        '\n' +
        'ALTER DATABASE Insurance MODIFY FILE (NAME = v_data, SIZE = 2300MB, FILEGROWTH = 128MB);\n' +
        'ALTER DATABASE Insurance MODIFY FILE (NAME = v_log, SIZE = 512MB, FILEGROWTH = 64MB);\n' +
        '\n' +
        'ALTER DATABASE Insurance SET RECOVERY FULL;\n' +
        'ALTER DATABASE Insurance SET AUTO_SHRINK OFF;\n' +
        'ALTER DATABASE Insurance SET QUERY_STORE = ON;',
      probe: [
        {
          sql: 'SELECT name, user_access_desc, recovery_model_desc, is_auto_shrink_on, compatibility_level, is_query_store_on FROM sys.databases WHERE database_id > 4;',
          msg: 'Параметры базы не такие, как в задании'
        },
        {
          sql: 'SELECT name, size / 128 AS SizeMB, growth, is_percent_growth FROM Insurance.sys.database_files;',
          msg: 'Файлы базы не такие, как в задании'
        }
      ],
      hint: 'Размер в MODIFY FILE указывают целиком: сегодняшние 300 МБ плюс десять месяцев.',
      wrong: [
        'ALTER DATABASE Vendor_final_new SET MULTI_USER; ALTER DATABASE Vendor_final_new MODIFY NAME = Insurance; ALTER DATABASE Insurance MODIFY FILE (NAME = v_data, SIZE = 2000MB, FILEGROWTH = 128MB); ALTER DATABASE Insurance MODIFY FILE (NAME = v_log, SIZE = 512MB, FILEGROWTH = 64MB); ALTER DATABASE Insurance SET RECOVERY FULL; ALTER DATABASE Insurance SET AUTO_SHRINK OFF; ALTER DATABASE Insurance SET QUERY_STORE = ON;',
        'ALTER DATABASE Vendor_final_new MODIFY NAME = Insurance; ALTER DATABASE Insurance MODIFY FILE (NAME = v_data, SIZE = 2300MB, FILEGROWTH = 128MB); ALTER DATABASE Insurance MODIFY FILE (NAME = v_log, SIZE = 512MB, FILEGROWTH = 64MB); ALTER DATABASE Insurance SET RECOVERY FULL; ALTER DATABASE Insurance SET AUTO_SHRINK OFF; ALTER DATABASE Insurance SET QUERY_STORE = ON;',
        'ALTER DATABASE Vendor_final_new SET MULTI_USER; ALTER DATABASE Vendor_final_new MODIFY NAME = Insurance; ALTER DATABASE Insurance MODIFY FILE (NAME = v_data, SIZE = 2300MB, FILEGROWTH = 128MB); ALTER DATABASE Insurance MODIFY FILE (NAME = v_log, SIZE = 512MB, FILEGROWTH = 64MB); ALTER DATABASE Insurance SET RECOVERY FULL; ALTER DATABASE Insurance SET AUTO_SHRINK OFF;'
      ],
      alsoOk: [
        'USE master; ALTER DATABASE Vendor_final_new SET QUERY_STORE = ON; ALTER DATABASE Vendor_final_new SET AUTO_SHRINK OFF, RECOVERY FULL; ALTER DATABASE Vendor_final_new MODIFY FILE (NAME = v_data, SIZE = 2300MB); ALTER DATABASE Vendor_final_new MODIFY FILE (NAME = v_data, FILEGROWTH = 128MB); ALTER DATABASE Vendor_final_new MODIFY FILE (NAME = v_log, SIZE = 512MB); ALTER DATABASE Vendor_final_new MODIFY FILE (NAME = v_log, FILEGROWTH = 64MB); ALTER DATABASE Vendor_final_new SET MULTI_USER; ALTER DATABASE Vendor_final_new MODIFY NAME = Insurance;'
      ]
    }
  ],
  exam: [
    {
      id: 'ex-m28-1', pts: 2, title: 'База для карт', write: true,
      text: '<p>Создайте базу <code>CardsNew</code> из трёх файлов:</p>' +
        '<table><tr><th>Имя</th><th>Путь</th><th>Размер</th><th>Рост</th></tr>' +
        '<tr><td><code>Cards_1</code> (данные)</td><td><code>D:\\SQL\\Data\\Cards_1.mdf</code></td><td>2 ГБ</td><td>256 МБ</td></tr>' +
        '<tr><td><code>Cards_2</code> (данные)</td><td><code>E:\\SQL\\Data\\Cards_2.ndf</code></td><td>2 ГБ</td><td>256 МБ</td></tr>' +
        '<tr><td><code>Cards_log</code> (журнал)</td><td><code>E:\\SQL\\Log\\Cards_log.ldf</code></td><td>512 МБ</td><td>64 МБ, не больше 10 ГБ</td></tr></table>' +
        '<p>Программа карт проверена на SQL Server 2019 — поставьте базе соответствующий уровень совместимости.</p>',
      solution: 'CREATE DATABASE CardsNew\n' +
        'ON PRIMARY\n' +
        '    (NAME = Cards_1, FILENAME = \'D:\\SQL\\Data\\Cards_1.mdf\', SIZE = 2GB, FILEGROWTH = 256MB),\n' +
        '    (NAME = Cards_2, FILENAME = \'E:\\SQL\\Data\\Cards_2.ndf\', SIZE = 2GB, FILEGROWTH = 256MB)\n' +
        'LOG ON\n' +
        '    (NAME = Cards_log, FILENAME = \'E:\\SQL\\Log\\Cards_log.ldf\', SIZE = 512MB, MAXSIZE = 10GB, FILEGROWTH = 64MB);\n' +
        'GO\n' +
        '\n' +
        'ALTER DATABASE CardsNew SET COMPATIBILITY_LEVEL = 150;',
      probe: [
        {
          sql: 'SELECT name, type_desc, physical_name, size / 128 AS SizeMB, max_size, growth, is_percent_growth FROM CardsNew.sys.database_files;',
          msg: 'Файлы базы не такие, как в задании'
        },
        {
          sql: 'SELECT name, compatibility_level FROM sys.databases WHERE name = \'CardsNew\';',
          msg: 'Параметры базы не такие, как в задании'
        }
      ],
      explain: '<p>Файлы данных перечисляют через запятую после <code>ON</code>, журнал — после <code>LOG ON</code>, предел роста задаёт <code>MAXSIZE</code>. Новая база получает уровень 160, как у <code>model</code>, поэтому 150 ставят отдельной командой.</p>',
      wrong: [
        'CREATE DATABASE CardsNew ON (NAME = Cards_1, FILENAME = \'D:\\SQL\\Data\\Cards_1.mdf\', SIZE = 2GB, FILEGROWTH = 256MB), (NAME = Cards_2, FILENAME = \'E:\\SQL\\Data\\Cards_2.ndf\', SIZE = 2GB, FILEGROWTH = 256MB) LOG ON (NAME = Cards_log, FILENAME = \'E:\\SQL\\Log\\Cards_log.ldf\', SIZE = 512MB, MAXSIZE = 10GB, FILEGROWTH = 64MB);',
        'CREATE DATABASE CardsNew ON (NAME = Cards_1, FILENAME = \'D:\\SQL\\Data\\Cards_1.mdf\', SIZE = 2GB, FILEGROWTH = 256MB), (NAME = Cards_2, FILENAME = \'E:\\SQL\\Data\\Cards_2.ndf\', SIZE = 2GB, FILEGROWTH = 256MB) LOG ON (NAME = Cards_log, FILENAME = \'E:\\SQL\\Log\\Cards_log.ldf\', SIZE = 512MB, FILEGROWTH = 64MB); ALTER DATABASE CardsNew SET COMPATIBILITY_LEVEL = 150;'
      ],
      alsoOk: [
        'CREATE DATABASE CardsNew ON (NAME = Cards_1, FILENAME = \'D:\\SQL\\Data\\Cards_1.mdf\', SIZE = 2048MB, FILEGROWTH = 256MB) LOG ON (NAME = Cards_log, FILENAME = \'E:\\SQL\\Log\\Cards_log.ldf\', SIZE = 512MB, MAXSIZE = 10240MB, FILEGROWTH = 64MB); ALTER DATABASE CardsNew ADD FILE (NAME = Cards_2, FILENAME = \'E:\\SQL\\Data\\Cards_2.ndf\', SIZE = 2048MB, FILEGROWTH = 256MB); ALTER DATABASE CardsNew SET COMPATIBILITY_LEVEL = 150;'
      ]
    },
    {
      id: 'ex-m28-2', pts: 2, title: 'Сервер на 64 ГБ', write: true,
      text: '<p>Представьте, что под сервером новый компьютер: <b>64 ГБ</b> памяти и <b>16 ядер</b> в одном узле, других программ нет. Настройте сервер по обычным советам:</p>' +
        '<ul><li><code>max server memory (MB)</code> — 75% памяти;</li>' +
        '<li><code>max degree of parallelism</code> — столько ядер, сколько советуют, когда их больше восьми;</li>' +
        '<li>резервные копии сжимаются по умолчанию: <code>backup compression default</code>.</li></ul>' +
        '<p>Все значения должны <b>действовать</b>.</p>',
      solution: 'EXEC sp_configure \'show advanced options\', 1;\n' +
        'RECONFIGURE;\n' +
        '\n' +
        'EXEC sp_configure \'max server memory (MB)\', 49152;\n' +
        'EXEC sp_configure \'max degree of parallelism\', 8;\n' +
        'EXEC sp_configure \'backup compression default\', 1;\n' +
        'RECONFIGURE;',
      probe: [
        {
          sql: 'SELECT name, value_in_use FROM sys.configurations WHERE name IN (\'max server memory (MB)\', \'max degree of parallelism\', \'backup compression default\');',
          msg: 'Действующие параметры сервера не такие, как в задании'
        }
      ],
      explain: '<p>64 ГБ — это 65 536 МБ, три четверти — 49 152. Если ядер в узле больше восьми, для MAXDOP советуют 8. Память и MAXDOP — дополнительные параметры, поэтому сначала <code>show advanced options</code>, а в конце обязателен <code>RECONFIGURE</code>.</p>',
      wrong: [
        'EXEC sp_configure \'show advanced options\', 1; RECONFIGURE; EXEC sp_configure \'max server memory (MB)\', 49152; EXEC sp_configure \'max degree of parallelism\', 16; EXEC sp_configure \'backup compression default\', 1; RECONFIGURE;',
        'EXEC sp_configure \'show advanced options\', 1; RECONFIGURE; EXEC sp_configure \'max server memory (MB)\', 49152; EXEC sp_configure \'max degree of parallelism\', 8; EXEC sp_configure \'backup compression default\', 1;',
        'EXEC sp_configure \'show advanced options\', 1; RECONFIGURE; EXEC sp_configure \'max server memory (MB)\', 48000; EXEC sp_configure \'max degree of parallelism\', 8; EXEC sp_configure \'backup compression default\', 1; RECONFIGURE;'
      ],
      alsoOk: [
        'EXEC sp_configure \'backup compression default\', 1; EXEC sp_configure \'show advanced options\', 1; RECONFIGURE; EXEC sp_configure \'max degree of parallelism\', 8; RECONFIGURE; EXEC sp_configure \'max server memory (MB)\', 49152; RECONFIGURE;'
      ]
    },
    {
      id: 'ex-m28-3', pts: 2, title: 'Опасные параметры', write: true,
      setup: 'CREATE DATABASE Kassa;\n' +
        'CREATE DATABASE Penalty;\n' +
        'CREATE DATABASE OldCrm;\n' +
        'CREATE DATABASE Reports;\n' +
        'ALTER DATABASE Kassa SET AUTO_SHRINK ON;\n' +
        'ALTER DATABASE OldCrm SET PAGE_VERIFY NONE;\n' +
        'ALTER DATABASE OldCrm SET AUTO_CLOSE ON;\n' +
        'ALTER DATABASE Reports SET PAGE_VERIFY TORN_PAGE_DETECTION;\n' +
        'ALTER DATABASE Penalty SET RECOVERY SIMPLE;',
      text: '<p>Проверка сервера: найдите базы, у которых включено <b>автосжатие</b> или <b>автозакрытие</b> либо проверка страниц <b>не</b> <code>CHECKSUM</code>. Достаточно любого из трёх нарушений. Выведите из <code>sys.databases</code> столбцы <code>name</code>, <code>is_auto_shrink_on</code>, <code>is_auto_close_on</code>, <code>page_verify_option_desc</code>. Сами настройки не меняйте.</p>',
      solution: 'SELECT name, is_auto_shrink_on, is_auto_close_on, page_verify_option_desc\n' +
        'FROM sys.databases\n' +
        'WHERE is_auto_shrink_on = 1\n' +
        '   OR is_auto_close_on = 1\n' +
        '   OR page_verify_option_desc <> \'CHECKSUM\';',
      check: { result: true, names: true },
      explain: '<p>Нарушение любое, поэтому условия соединяет <code>OR</code>. Проверку страниц сравнивают через «не равно»: кроме <code>NONE</code> бывает устаревшее <code>TORN_PAGE_DETECTION</code>, и поиск по одному <code>NONE</code> его пропустит.</p>',
      wrong: [
        'SELECT name, is_auto_shrink_on, is_auto_close_on, page_verify_option_desc FROM sys.databases WHERE is_auto_shrink_on = 1 OR is_auto_close_on = 1 OR page_verify_option_desc = \'NONE\';',
        'SELECT name, is_auto_shrink_on, is_auto_close_on, page_verify_option_desc FROM sys.databases WHERE is_auto_shrink_on = 1 AND is_auto_close_on = 1 AND page_verify_option_desc <> \'CHECKSUM\';'
      ],
      alsoOk: [
        'SELECT name, is_auto_shrink_on, is_auto_close_on, page_verify_option_desc FROM sys.databases WHERE is_auto_shrink_on + is_auto_close_on > 0 OR page_verify_option <> 2;'
      ]
    },
    {
      id: 'ex-m28-4', pts: 2, title: 'Место и порядок', write: true,
      setup: 'CREATE DATABASE Deposits\n' +
        'ON (NAME = Deposits_data, FILENAME = \'D:\\SQL\\Data\\Deposits.mdf\', SIZE = 1500MB, FILEGROWTH = 10%)\n' +
        'LOG ON (NAME = Deposits_log, FILENAME = \'E:\\SQL\\Log\\Deposits_log.ldf\', SIZE = 256MB, FILEGROWTH = 64MB);\n' +
        'ALTER DATABASE Deposits SET AUTO_SHRINK ON;',
      text: '<p>База <code>Deposits</code> растёт рывками, и каждый раз кассы замирают. Файл <code>Deposits_data</code> сейчас 1500 МБ, прибавляется 250 МБ в месяц.</p>' +
        '<ul><li>Увеличьте файл данных так, чтобы места хватило на <b>12 месяцев</b>, и поставьте рост <b>256 МБ</b>.</li>' +
        '<li>Выключите автоматическое сжатие.</li>' +
        '<li>Включите <code>READ_COMMITTED_SNAPSHOT</code>, чтобы отчёты не ждали касс. Ждать, пока все выйдут из базы, не нужно.</li></ul>',
      solution: 'ALTER DATABASE Deposits MODIFY FILE (\n' +
        '    NAME = Deposits_data,\n' +
        '    SIZE = 4500MB,\n' +
        '    FILEGROWTH = 256MB\n' +
        ');\n' +
        'ALTER DATABASE Deposits SET AUTO_SHRINK OFF;\n' +
        'ALTER DATABASE Deposits SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;',
      probe: [
        {
          sql: 'SELECT name, size / 128 AS SizeMB, growth, is_percent_growth FROM Deposits.sys.database_files;',
          msg: 'Файлы базы не такие, как в задании'
        },
        {
          sql: 'SELECT name, is_auto_shrink_on, is_read_committed_snapshot_on FROM sys.databases WHERE name = \'Deposits\';',
          msg: 'Параметры базы не такие, как в задании'
        }
      ],
      explain: '<p>1500 + 12 × 250 = 4500 МБ: в <code>MODIFY FILE</code> пишут новый размер целиком, а не прибавку. Включённое автосжатие съело бы весь запас при первой возможности. <code>WITH ROLLBACK IMMEDIATE</code> отключает остальных, чтобы параметр сменился сразу.</p>',
      wrong: [
        'ALTER DATABASE Deposits MODIFY FILE (NAME = Deposits_data, SIZE = 3000MB, FILEGROWTH = 256MB); ALTER DATABASE Deposits SET AUTO_SHRINK OFF; ALTER DATABASE Deposits SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;',
        'ALTER DATABASE Deposits MODIFY FILE (NAME = Deposits_data, SIZE = 4500MB); ALTER DATABASE Deposits SET AUTO_SHRINK OFF; ALTER DATABASE Deposits SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;',
        'ALTER DATABASE Deposits MODIFY FILE (NAME = Deposits_data, SIZE = 4500MB, FILEGROWTH = 256MB); ALTER DATABASE Deposits SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;'
      ],
      alsoOk: [
        'ALTER DATABASE Deposits SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK AFTER 5; ALTER DATABASE Deposits SET AUTO_SHRINK OFF; ALTER DATABASE Deposits MODIFY FILE (NAME = Deposits_data, SIZE = 4500MB); ALTER DATABASE Deposits MODIFY FILE (NAME = Deposits_data, FILEGROWTH = 256MB);'
      ]
    }
  ]
});
