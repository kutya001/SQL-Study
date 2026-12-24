/* Справочник, раздел «Настройка сервера», часть 2: параметры, память, tempdb, инструменты, подключение, установка.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js server */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/', CW = 'database-engine/configure-windows/', IW = 'database-engine/install-windows/';
  function A(d) { d.cat = 'server'; d.link = d.link || L + d.page; delete d.page; DOCS.add(d); }

  A({ id: 'sp-configure', order: 6, title: 'sp_configure и RECONFIGURE', aka: ['настройки сервера', 'show advanced options', 'изменить параметр сервера', 'ошибка 15123', 'какие параметры менять'],
    short: 'Показывает и меняет параметры сервера; главные — с рекомендациями',
    syntax: `EXEC sp_configure                              -- все обычные параметры
EXEC sp_configure 'show advanced options', 1; RECONFIGURE;   -- показать и остальные
EXEC sp_configure 'параметр', значение; RECONFIGURE;`,
    params: [
      ['max server memory (MB)', '<b>задать обязательно</b>: по умолчанию сервер может занять всё'],
      ['max degree of parallelism', '8 или меньше: см. статью MAXDOP'],
      ['cost threshold for parallelism', 'поднять с 5: часто начинают с 50 и смотрят на нагрузку'],
      ['optimize for ad hoc workloads', '1, если память забита одноразовыми планами'],
      ['backup compression default, backup checksum default', '1'],
      ['remote admin connections', '1: аварийный вход с другого компьютера'],
      ['blocked process threshold (s)', '15–20: ловить долгие блокировки'],
      ['xp_cmdshell, Ole Automation Procedures', '0'],
      ['priority boost, lightweight pooling', '0. Не трогать, что бы ни писали в старых статьях']
    ],
    body: '<p>Без <code>RECONFIGURE</code> новое значение только записано, но не действует: столбцы <code>config_value</code> и <code>run_value</code> различаются. Большинство параметров после него работают сразу, некоторые — после перезапуска службы (<code>is_dynamic = 0</code> в <code>sys.configurations</code>).</p>',
    examples: [
      { h: 'Посмотреть и поменять', write: true, sql: `EXEC sp_configure 'show advanced options', 1;
RECONFIGURE;
EXEC sp_configure 'cost threshold for parallelism', 50;
EXEC sp_configure 'cost threshold for parallelism';      -- ещё не действует
RECONFIGURE;
EXEC sp_configure 'cost threshold for parallelism';` },
      { h: 'Дополнительный параметр скрыт', write: true, expectError: true, sql: "EXEC sp_configure 'max server memory (MB)', 12288;" }
    ],
    tips: ['<code>RECONFIGURE</code> применит <b>все</b> записанные изменения, в том числе чужие. Сначала посмотрите, что ждёт своей очереди.', 'Запишите прежнее значение, дату и причину. Через год никто не вспомнит.'],
    see: ['sys-configurations', 'server-memory', 'maxdop', 'xp-cmdshell', 'err-15281'], lesson: 'm28l3', page: 'relational-databases/system-stored-procedures/sp-configure-transact-sql' });

  A({ id: 'server-memory', title: 'Память: max server memory', aka: ['SQL Server съел всю память', 'сколько памяти дать', 'min server memory', 'утечка памяти'],
    short: 'Сколько памяти разрешить серверу и почему он занимает всё, что дали',
    syntax: "EXEC sp_configure 'max server memory (MB)', 12288; RECONFIGURE;",
    params: [
      ['max server memory', 'верхняя граница. По умолчанию её нет: 2 147 483 647 МБ'],
      ['min server memory', 'ниже этого сервер память не отдаст. Нужен, когда экземпляров несколько'],
      ['сколько ставить', 'Microsoft советует 75% памяти, не занятой другими программами. С запасом для Windows: 16 ГБ → 12 ГБ']
    ],
    body: '<p>SQL Server держит прочитанные страницы в памяти, чтобы не ходить на диск, и сам её не возвращает. Это не утечка, а задумка. Но если границы нет, страдает Windows, а за ней и сам SQL Server.</p>',
    examples: [
      { h: 'Поставить 75% памяти', write: true, sql: `EXEC sp_configure 'show advanced options', 1;
RECONFIGURE;
DECLARE @mb int = (SELECT physical_memory_kb / 1024 * 3 / 4 FROM sys.dm_os_sys_info);
EXEC sp_configure 'max server memory (MB)', @mb;
RECONFIGURE;
SELECT name, value_in_use FROM sys.configurations WHERE name = 'max server memory (MB)';` },
      { h: 'Хватает ли памяти', sql: `SELECT counter_name, cntr_value
FROM sys.dm_os_performance_counters
WHERE counter_name IN ('Page life expectancy', 'Memory Grants Pending', 'Total Server Memory (KB)', 'Target Server Memory (KB)');`, note: 'Memory Grants Pending больше нуля — запросы стоят в очереди за памятью.' }
    ],
    tips: ['Не ставьте слишком мало: при 128 МБ сервер может не запуститься. Спасёт запуск с параметром <code>-f</code>.', 'Рядом работают отчёты, 1С или вторая база — вычтите и их память.'],
    see: ['sp-configure', 'dm-os-sys-info', 'dm-os-performance-counters', 'editions'], lesson: 'm28l3', page: CW + 'server-memory-server-configuration-options' });

  A({ id: 'maxdop', title: 'MAXDOP и порог параллелизма', aka: ['max degree of parallelism', 'cost threshold for parallelism', 'CXPACKET', 'сколько процессоров на запрос', 'параллельный запрос'],
    short: 'Сколько процессоров может занять один запрос и с какой стоимости он это делает',
    syntax: `EXEC sp_configure 'max degree of parallelism', 8
EXEC sp_configure 'cost threshold for parallelism', 50
RECONFIGURE

SELECT … OPTION (MAXDOP 1)                               -- для одного запроса
ALTER DATABASE SCOPED CONFIGURATION SET MAXDOP = 4       -- для одной базы`,
    params: [
      ['0', 'по умолчанию: можно занять все процессоры (до 64). Один отчёт останавливает всех'],
      ['до 8 процессоров', 'не больше их числа'],
      ['больше 8', '8. На больших серверах с узлами NUMA — половина процессоров узла, но не больше 16'],
      ['cost threshold', 'оценка стоимости, с которой запрос делят на потоки. Значение 5 осталось с девяностых: Microsoft называет его отправной точкой, а не советом']
    ],
    body: '<p>Параллельность помогает большим отчётам и мешает тысячам мелких запросов. Начните с 8 и 50, неделю смотрите, правьте небольшими шагами.</p>',
    examples: [
      { h: 'Поставить и проверить', write: true, sql: `EXEC sp_configure 'show advanced options', 1;
RECONFIGURE;
EXEC sp_configure 'max degree of parallelism', 8;
EXEC sp_configure 'cost threshold for parallelism', 50;
RECONFIGURE;
SELECT name, value_in_use FROM sys.configurations
WHERE name IN ('max degree of parallelism', 'cost threshold for parallelism');` },
      { h: 'Отдельный запрос в один поток', sql: `SELECT Category, SUM(Amount) AS Total
FROM Transactions
GROUP BY Category
ORDER BY Total DESC
OPTION (MAXDOP 1);` }
    ],
    tips: ['Ожидание <code>CXPACKET</code> само по себе не ошибка. Ставить MAXDOP = 1 всему серверу, чтобы его не видеть, — плохая идея.', 'С SQL Server 2019 установщик сам предлагает значение MAXDOP.'],
    see: ['sp-configure', 'scoped-configuration', 'query-hints', 'dm-os-wait-stats'], lesson: 'm28l3', page: CW + 'configure-the-max-degree-of-parallelism-server-configuration-option' });

  A({ id: 'tempdb-setup', title: 'Настройка tempdb', aka: ['сколько файлов tempdb', 'перенести tempdb', 'tempdb переполнена', 'PAGELATCH', 'tempdb на быстрый диск'],
    short: 'Сколько файлов, какого размера и где держать временную базу',
    syntax: `ALTER DATABASE tempdb MODIFY FILE (NAME = tempdev, SIZE = 1GB, FILEGROWTH = 64MB)
ALTER DATABASE tempdb ADD FILE (NAME = temp2, FILENAME = 'T:\\tempdb\\temp2.ndf', SIZE = 1GB, FILEGROWTH = 64MB)
ALTER DATABASE tempdb MODIFY FILE (NAME = tempdev, FILENAME = 'T:\\tempdb\\tempdb.mdf')   -- после перезапуска`,
    params: [
      ['число файлов', 'по числу процессоров, но не больше 8. Не хватило — добавляют по 4'],
      ['размер', 'у всех файлов <b>одинаковый</b> и одинаковый прирост'],
      ['место', 'самый быстрый диск. Потерять её не страшно: создаётся заново'],
      ['размер заранее', 'после перезапуска tempdb возвращается к начальному размеру и растёт снова. Задайте нужный сразу'],
      ['журнал', 'один файл']
    ],
    body: '<p>В tempdb живут временные таблицы, сортировки, которым не хватило памяти, и версии строк для RCSI. Она одна на весь сервер, поэтому тяжёлый отчёт в одной базе мешает всем.</p>',
    examples: [
      { h: 'Четыре одинаковых файла', write: true, sql: `ALTER DATABASE tempdb MODIFY FILE (NAME = tempdev, SIZE = 256MB, FILEGROWTH = 64MB);
ALTER DATABASE tempdb ADD FILE (NAME = temp2, FILENAME = 'D:\\tempdb\\temp2.ndf', SIZE = 256MB, FILEGROWTH = 64MB);
ALTER DATABASE tempdb ADD FILE (NAME = temp3, FILENAME = 'D:\\tempdb\\temp3.ndf', SIZE = 256MB, FILEGROWTH = 64MB);
ALTER DATABASE tempdb ADD FILE (NAME = temp4, FILENAME = 'D:\\tempdb\\temp4.ndf', SIZE = 256MB, FILEGROWTH = 64MB);
SELECT name, size / 128 AS SizeMB, growth / 128 AS GrowthMB, physical_name
FROM tempdb.sys.database_files WHERE type_desc = 'ROWS';` },
      { h: 'Чем она занята', sql: `SELECT SUM(user_object_reserved_page_count) / 128.0 AS TempTablesMB,
    SUM(internal_object_reserved_page_count) / 128.0 AS SortsMB,
    SUM(version_store_reserved_page_count) / 128.0 AS VersionsMB,
    SUM(unallocated_extent_page_count) / 128.0 AS FreeMB
FROM tempdb.sys.dm_db_file_space_usage;` }
    ],
    tips: ['С SQL Server 2016 установщик создаёт несколько файлов сам, а флаги 1117 и 1118 не нужны.', 'С SQL Server 2025 tempdb можно ограничить для группы пользователей через Resource Governor.'],
    see: ['tempdb', 'dm-db-file-space-usage', 'temp-tables', 'system-databases', 'files-and-filegroups'], lesson: 'm28l3', page: 'relational-databases/databases/tempdb-database' });

  A({ id: 'server-collation', title: 'Сортировка сервера и базы (COLLATE)', aka: ['collation сервера', 'Cyrillic_General_CI_AS', 'конфликт сортировок', 'cannot resolve the collation conflict', 'сменить сортировку базы'],
    short: 'Какая сортировка у сервера, базы и столбца и почему они должны совпадать',
    syntax: `SELECT SERVERPROPERTY('Collation')                       -- сервер (и tempdb)
SELECT DATABASEPROPERTYEX('Bank', 'Collation')           -- база
ALTER DATABASE база COLLATE Cyrillic_General_CI_AS       -- сменить у базы`,
    params: [
      ['CI / CS', 'регистр не важен / важен'],
      ['AS / AI', 'ё и е разные / одинаковые'],
      ['_100_ … _SC', 'новая версия правил и поддержка всех символов'],
      ['_UTF8', '<code>varchar</code> хранит любой язык. С SQL Server 2019'],
      ['сервер', 'выбирают при установке. Менять потом — по сути переустановка']
    ],
    body: '<p>Временные таблицы берут сортировку <b>tempdb</b>, то есть сервера. Если у базы она другая, соединение <code>#таблицы</code> с обычной даст ошибку 468. Выход — <code>COLLATE DATABASE_DEFAULT</code> у текстовых столбцов временной таблицы.</p><p>Команда <code>ALTER DATABASE … COLLATE</code> меняет только умолчание для новых столбцов. Готовые остаются прежними: каждый правят через <code>ALTER COLUMN</code>.</p>',
    examples: [
      { h: 'Совпадают ли сортировки', sql: `SELECT name, collation_name,
    IIF(collation_name = CAST(SERVERPROPERTY('Collation') AS nvarchar(128)), N'как у сервера', N'ДРУГАЯ') AS VsServer
FROM sys.databases
WHERE database_id > 4;` },
      { h: 'Столбцы с чужой сортировкой', write: true, setup: 'CREATE TABLE Import (Code varchar(20) COLLATE Latin1_General_BIN2, Title nvarchar(50));', sql: `SELECT OBJECT_NAME(c.object_id) AS TableName, c.name, c.collation_name
FROM sys.columns c
JOIN sys.tables t ON t.object_id = c.object_id
WHERE c.collation_name <> CAST(DATABASEPROPERTYEX(DB_NAME(), 'Collation') AS nvarchar(128));` },
      { h: 'Список русских сортировок', sql: `SELECT name, description
FROM sys.fn_helpcollations()
WHERE name LIKE 'Cyrillic_General%';` }
    ],
    see: ['collation', 'collate', 'err-468', 'installation'], lesson: 'm28l2', page: 'relational-databases/collations/set-or-change-the-server-collation' });

  A({ id: 'sqlcmd', title: 'sqlcmd', aka: ['командная строка SQL Server', 'запустить скрипт из bat', 'выполнить .sql файл', 'sqlcmd -S -E -Q', 'переменные sqlcmd'],
    short: 'Выполняет запросы и файлы .sql из командной строки',
    syntax: `sqlcmd -S сервер -d база { -E | -U логин } { -Q "запрос" | -i файл.sql } [-o результат.txt]
       [-s ";" -W -h -1] [-v имя="значение"] [-b] [-C]`,
    params: [
      ['-S', 'сервер: <code>SRV-BANK</code>, <code>PC\\SQLEXPRESS</code>, <code>tcp:SRV-BANK,1433</code>'],
      ['-E', 'вход Windows'],
      ['-U', 'логин. Пароль спросит сам. Не пишите его через <code>-P</code> в файле'],
      ['-Q', 'выполнить и выйти. Маленькая <code>-q</code> — выполнить и остаться'],
      ['-i, -o', 'файл с запросом и файл для результата'],
      ['-v имя="…"', 'переменная: в скрипте <code>$(имя)</code>'],
      ['-b', 'при ошибке вернуть код 1: нужен, чтобы задание узнало о неудаче'],
      ['-s ";" -W -h -1', 'вывод через точку с запятой, без лишних пробелов и заголовка'],
      ['-C', 'доверять сертификату сервера: новые версии шифруют соединение'],
      ['-A', 'аварийное подключение администратора']
    ],
    examples: [
      { h: 'Частые вызовы', noRun: true, sql: `-- проверить связь
sqlcmd -S SRV-BANK -E -Q "SELECT @@SERVERNAME, GETDATE()"

-- выполнить скрипт, остановиться на ошибке, сохранить вывод
sqlcmd -S SRV-BANK -d Bank -E -b -i C:\\Scripts\\update.sql -o C:\\Scripts\\update.log

-- выгрузить в CSV (русские буквы — в Юникоде)
sqlcmd -S SRV-BANK -d Bank -E -s ";" -W -u -Q "SET NOCOUNT ON; SELECT ClientID, LastName, City FROM dbo.Clients" -o clients.csv` },
      { h: 'Скрипт с переменными', noRun: true, sql: `-- файл backup.sql
BACKUP DATABASE [$(db)] TO DISK = N'$(dir)\\$(db).bak' WITH INIT, COMPRESSION, CHECKSUM;
GO

-- запуск
sqlcmd -S SRV-BANK -E -b -i backup.sql -v db="Bank" dir="D:\\Backup"`, note: 'Те же переменные понимает SSMS в режиме SQLCMD (меню «Запрос»).' }
    ],
    tips: ['В Express нет Agent. Копии по расписанию делают так: Планировщик заданий Windows + sqlcmd.', 'Есть новая версия на Go: <code>winget install sqlcmd</code>. Умеет поднять сервер в контейнере одной командой.'],
    see: ['ssms', 'bcp', 'dedicated-admin-connection', 'powershell', 'go'], lesson: 'm28l1', page: 'tools/sqlcmd/sqlcmd-utility' });

  A({ id: 'ssms', title: 'SQL Server Management Studio (SSMS)', aka: ['Management Studio', 'горячие клавиши SSMS', 'скачать SSMS', 'обозреватель объектов', 'VS Code mssql'],
    short: 'Главная программа администратора: что где находится и клавиши, которые экономят время',
    syntax: 'Файл → Подключить обозреватель объектов → сервер, проверка подлинности → Соединить',
    params: [
      ['F5', 'выполнить (или только выделенное)'],
      ['Ctrl+M', 'показывать действительный план'],
      ['Ctrl+L', 'предполагаемый план без выполнения'],
      ['Alt+F1', '<code>sp_help</code> для выделенного имени'],
      ['Ctrl+1, Ctrl+2', '<code>sp_who</code>, <code>sp_lock</code>'],
      ['Ctrl+K, Ctrl+C / Ctrl+U', 'закомментировать / раскомментировать'],
      ['Alt + мышь', 'выделить столбик текста'],
      ['Ctrl+R', 'убрать или показать результаты'],
      ['Ctrl+Shift+U / L', 'в верхний / нижний регистр']
    ],
    body: `<p>Бесплатна, ставится отдельно от сервера и подходит ко всем его поддерживаемым версиям. Работает только в Windows. В Linux и macOS берут Visual Studio Code с расширением <b>MSSQL</b>. Azure Data Studio закрыта: с 28 февраля 2026 года исправлений для неё нет.</p>
<p>Полезное, о чём забывают: «Создать скрипт» в правой кнопке; отчёты по базе (правая кнопка → «Отчёты»); монитор активности; зарегистрированные серверы — запрос сразу на нескольких.</p>`,
    examples: [
      { h: 'Проверить, куда подключено это окно', sql: `SELECT @@SERVERNAME AS ServerName, DB_NAME() AS Db, SUSER_SNAME() AS Login, @@SPID AS Session;`, note: 'Привычка на всю жизнь: прежде чем менять данные, посмотреть, тот ли это сервер.' }
    ],
    tips: ['Покрасьте строку состояния рабочего сервера в красный. Однажды это спасёт от запуска тестового скрипта не там.', 'Конструктор таблиц для большой таблицы создаёт её заново и переливает данные. Меняйте столбцы командой <code>ALTER TABLE</code>.'],
    see: ['sqlcmd', 'sp-help', 'execution-plan', 'connection-ports'], lesson: 'm28l1', link: 'https://learn.microsoft.com/ru-ru/ssms/sql-server-management-studio-ssms' });

  A({ id: 'configuration-manager', title: 'SQL Server Configuration Manager', aka: ['включить TCP/IP', 'сменить учётную запись службы', 'параметры запуска', 'SQLServerManager16.msc', 'псевдоним сервера'],
    short: 'Службы, протоколы, порт, сертификат и параметры запуска',
    syntax: `Win+R → SQLServerManager16.msc      -- 16 — SQL Server 2022, 17 — 2025, 15 — 2019, 14 — 2017, 13 — 2016`,
    params: [
      ['Службы SQL Server', 'запуск, остановка, учётная запись. Меняйте её <b>здесь</b>, а не в «Службах» Windows: иначе не настроятся права'],
      ['Протоколы экземпляра', 'включить TCP/IP, задать порт (вкладка «IP-адреса», раздел IPAll)'],
      ['Параметры запуска', '<code>-T3226</code> — флаг трассировки, <code>-m</code> — однопользовательский режим, <code>-f</code> — минимальная настройка'],
      ['Сертификат', 'вкладка «Сертификат» в свойствах протоколов: для TLS']
    ],
    body: '<p>После любого изменения службу перезапускают — отсюда же. Программа ставится вместе с сервером, и в меню «Пуск» её часто не найти: помогает команда выше.</p>',
    examples: [{ h: 'Какой порт получился', sql: `SELECT name, port, state_desc FROM sys.tcp_endpoints;
SELECT DISTINCT local_net_address, local_tcp_port
FROM sys.dm_exec_connections
WHERE local_tcp_port IS NOT NULL;` }],
    tips: ['В Express TCP/IP после установки обычно выключен. «Локально работает, по сети нет» — смотрите сюда.'],
    see: ['connection-ports', 'tls', 'trace-flags', 'instance'], lesson: 'm28l1', page: 'tools/configuration-manager/sql-server-configuration-manager' });

  A({ id: 'connection-ports', title: 'Подключение и порты', aka: ['порт 1433', 'не подключается по сети', 'брандмауэр SQL Server', 'строка подключения', '1434', 'открыть порт'],
    short: 'Что должно быть открыто и включено, чтобы программа увидела сервер',
    syntax: `Server=SRV-BANK;Database=Bank;Integrated Security=True;Encrypt=True
Server=tcp:SRV-BANK,1433;Database=Bank;User ID=app;Password=…;Encrypt=True`,
    params: [
      ['TCP 1433', 'основной экземпляр'],
      ['случайный TCP', 'именованный экземпляр. Задайте ему постоянный порт в Configuration Manager'],
      ['UDP 1434', 'SQL Server Browser: сообщает порт именованного экземпляра'],
      ['TCP 5022', 'обычно его берут для групп доступности'],
      ['TCP 1434', 'аварийное подключение администратора']
    ],
    body: `<p>Проверяйте снизу вверх:</p>
<ol><li>служба запущена;</li><li>TCP/IP включён;</li><li>порт открыт в брандмауэре сервера;</li><li>компьютер видит порт: <code>Test-NetConnection SRV-BANK -Port 1433</code>;</li><li>имя, база и способ входа в строке подключения верны.</li></ol>`,
    examples: [
      { h: 'Как подключены люди', sql: `SELECT s.session_id, s.host_name, c.net_transport, c.client_net_address, c.local_tcp_port
FROM sys.dm_exec_connections c
JOIN sys.dm_exec_sessions s ON s.session_id = c.session_id;` },
      { h: 'Проверка порта и правило брандмауэра', noRun: true, sql: `# PowerShell, на компьютере пользователя
Test-NetConnection SRV-BANK -Port 1433

# PowerShell, на сервере, от администратора
New-NetFirewallRule -DisplayName "SQL Server" -Direction Inbound -Protocol TCP -LocalPort 1433 -Action Allow` }
    ],
    tips: ['Не открывайте 1433 в интернет. Подбор пароля к <code>sa</code> начнётся в тот же день. Нужен доступ извне — VPN.', 'Ошибка до входа (53, 26, 10061) — сеть. Ошибка 18456 — сеть уже в порядке, дело в логине.'],
    see: ['err-53', 'login-18456-states', 'tls', 'configuration-manager', 'dm-exec-connections'], lesson: 'm28l1', page: CW + 'configure-a-windows-firewall-for-database-engine-access' });

  A({ id: 'login-18456-states', title: 'Ошибка 18456 по состояниям: что делать', aka: ['Login failed for user', 'state 38', 'state 8', 'state 58', 'не могу войти на сервер'],
    short: 'Номер состояния из журнала ошибок → причина → действие',
    syntax: "EXEC sp_readerrorlog 0, 1, N'Login failed'      -- настоящая причина видна только на сервере",
    params: [
      ['1', 'подробностей нет: так видит ошибку пользователь. Смотрите журнал сервера'],
      ['2, 5', 'такого логина нет. Опечатка, другой сервер или логин не перенесли → <code>CREATE LOGIN</code>'],
      ['6', 'имя Windows ввели в режиме «проверка SQL Server» → выбрать проверку Windows'],
      ['7', 'логин отключён, и пароль неверный → <code>ALTER LOGIN … ENABLE</code> и новый пароль'],
      ['8, 9', 'неверный пароль → сменить: <code>ALTER LOGIN … WITH PASSWORD</code>'],
      ['11, 12', 'логин верный, но входить ему нельзя → право <code>CONNECT SQL</code>, членство в группе Windows'],
      ['18', 'пароль нужно сменить при входе'],
      ['38, 46', 'нет такой базы или нет доступа к ней → проверить <code>Database=</code> и базу по умолчанию'],
      ['58', 'сервер принимает только вход Windows → включить смешанный режим'],
      ['62', 'вход Windows в автономную базу: SID не совпал'],
      ['122–124', 'пустое имя или пароль']
    ],
    body: '<p>Состояние пишется в журнале строкой выше: <code>Error: 18456, Severity: 14, State: 8.</code> Рядом — IP компьютера, с которого пытались войти.</p>',
    examples: [
      { h: 'Кто не смог войти', sql: `EXEC sp_readerrorlog 0, 1, N'18456';
EXEC sp_readerrorlog 0, 1, N'Login failed';` },
      { h: 'Проверить логин', write: true, setup: `CREATE LOGIN aigul WITH PASSWORD = N'Tulpan-7-Ozero', DEFAULT_DATABASE = Bank;
ALTER LOGIN aigul DISABLE;`, sql: `SELECT name, type_desc, is_disabled, default_database_name,
    IIF(DB_ID(default_database_name) IS NULL, N'базы нет', N'база есть') AS DefaultDb,
    LOGINPROPERTY(name, 'IsLocked') AS Locked
FROM sys.server_principals
WHERE name = N'aigul';` }
    ],
    tips: ['Десятки неудачных входов <code>sa</code> с одного адреса — подбор пароля. Закройте адрес в брандмауэре и отключите <code>sa</code>.', 'Логин верный, но не открывается база — это уже ошибка 4060.'],
    see: ['err-18456', 'err-4060', 'err-18452', 'authentication-modes', 'alter-login', 'error-log'], lesson: 'm29l1', page: 'relational-databases/errors-events/mssqlserver-18456-database-engine-error' });

  A({ id: 'dedicated-admin-connection', title: 'Аварийное подключение администратора (DAC)', aka: ['DAC', 'admin:', 'сервер не отвечает', 'sqlcmd -A', 'dedicated administrator connection'],
    short: 'Запасной вход, который работает, когда сервер уже никого не пускает',
    syntax: 'sqlcmd -S СЕРВЕР -A -E\nSSMS: окно запроса → имя сервера  admin:СЕРВЕР',
    params: [
      ['сколько', 'одно подключение на весь сервер, только для <code>sysadmin</code>'],
      ['по сети', 'по умолчанию нельзя: включают параметр <code>remote admin connections</code>'],
      ['Express', 'только с флагом трассировки 7806']
    ],
    body: '<p>Для него держится отдельный поток и немного памяти. Тяжёлых запросов через него не запускают: посмотреть <code>sys.dm_exec_requests</code>, выполнить <code>KILL</code> — и выйти.</p>',
    examples: [
      { h: 'Включить заранее', write: true, sql: `EXEC sp_configure 'remote admin connections', 1;
RECONFIGURE;
SELECT name, value_in_use FROM sys.configurations WHERE name = 'remote admin connections';` },
      { h: 'Войти и снять виновника', noRun: true, sql: `sqlcmd -S SRV-BANK -A -E
1> SELECT session_id, blocking_session_id, wait_type FROM sys.dm_exec_requests WHERE blocking_session_id <> 0;
2> GO
1> KILL 58;
2> GO
1> EXIT` }
    ],
    tips: ['В SSMS подключайте им именно <b>окно запроса</b>, а не обозреватель объектов: тому нужно несколько соединений, а DAC даёт одно.'],
    see: ['sqlcmd', 'everything-slow', 'kill', 'sp-configure'], lesson: 'm31l3', page: CW + 'diagnostic-connection-for-database-administrators' });

  A({ id: 'installation', title: 'Установка SQL Server', aka: ['установить SQL Server', 'что выбрать при установке', 'системные требования', 'setup.exe', 'скачать SQL Server бесплатно'],
    short: 'Что выбрать на каждом шаге установщика и что сделать сразу после',
    syntax: `setup.exe /Q /ACTION=Install /FEATURES=SQLENGINE /INSTANCENAME=MSSQLSERVER
    /SQLSYSADMINACCOUNTS="BANK\\dba" /SQLCOLLATION=Cyrillic_General_CI_AS
    /TCPENABLED=1 /IACCEPTSQLSERVERLICENSETERMS`,
    params: [
      ['Компоненты', 'только «Службы ядра СУБД». Лишнее — лишние службы и дыры'],
      ['Экземпляр', 'основной, если он на компьютере один'],
      ['Сортировка', '<code>Cyrillic_General_CI_AS</code> — или та, что требует программа. Потом не поменять'],
      ['Проверка подлинности', 'Windows. Смешанный режим — если он действительно нужен'],
      ['Администраторы', 'группа домена, а не один человек'],
      ['Каталоги данных', 'данные, журнал, tempdb и копии — на разных дисках, не на C:'],
      ['Память и MAXDOP', 'установщик (с 2019) предложит значения — примите их'],
      ['Мгновенная инициализация файлов', 'поставить галочку']
    ],
    body: `<p><b>Требования SQL Server 2022:</b> Windows Server 2016 или Windows 10 1607 и новее, 64 бита, от 6 ГБ на диске, память от 1 ГБ (Express — 512 МБ). Для настоящей работы — от 16 ГБ. SQL Server 2025 требует Windows Server 2019 или Windows 10 и новее.</p>
<p><b>Сразу после установки:</b> накопительное обновление → <code>max server memory</code> → MAXDOP и порог → <code>backup compression default</code> → задания копий и <code>CHECKDB</code> → оператор и письма → копия <code>master</code>.</p>`,
    examples: [
      { h: 'Проверить, что всё настроено', sql: `SELECT name, value_in_use,
    CASE WHEN name = 'max server memory (MB)' AND CAST(value_in_use AS bigint) = 2147483647 THEN N'НЕ ЗАДАНО'
         WHEN name = 'cost threshold for parallelism' AND CAST(value_in_use AS int) = 5 THEN N'по умолчанию'
         WHEN name = 'max degree of parallelism' AND CAST(value_in_use AS int) = 0 THEN N'по умолчанию'
         WHEN name = 'backup compression default' AND CAST(value_in_use AS int) = 0 THEN N'выключено'
         ELSE N'настроено' END AS State
FROM sys.configurations
WHERE name IN ('max server memory (MB)', 'cost threshold for parallelism', 'max degree of parallelism', 'backup compression default');` }
    ],
    tips: ['Для учёбы дома берите Developer: бесплатна и умеет всё.', 'Установщик оставляет файл <code>ConfigurationFile.ini</code>: с ним второй сервер ставится точно так же.'],
    see: ['editions', 'server-memory', 'maxdop', 'tempdb-setup', 'updates', 'server-collation'], lesson: 'm28l3', page: IW + 'install-sql-server' });

  A({ id: 'updates', title: 'Обновления: CU и GDR', aka: ['накопительное обновление', 'cumulative update', 'service pack', 'как обновить SQL Server', 'патч безопасности'],
    short: 'Какие бывают исправления и как их ставить без сюрпризов',
    syntax: "SELECT SERVERPROPERTY('ProductVersion'), SERVERPROPERTY('ProductUpdateLevel'), SERVERPROPERTY('ProductUpdateReference')",
    params: [
      ['CU', 'накопительное обновление: все исправления с выхода версии. Достаточно поставить последнее'],
      ['GDR', 'только безопасность и самое важное'],
      ['SP', 'пакеты обновления. С SQL Server 2017 их больше не выпускают'],
      ['время простоя', 'служба перезапустится: от нескольких минут']
    ],
    body: '<ol><li>Прочитать описание: известные проблемы.</li><li>Поставить на тестовый сервер, проверить программу.</li><li>Копии всех баз, включая системные.</li><li>Обновить рабочий сервер в окно обслуживания.</li><li>Проверить версию и журнал ошибок.</li></ol><p>В группе доступности сначала обновляют вторичную реплику, переключаются на неё, потом обновляют бывшую главную.</p>',
    examples: [{ h: 'Что стоит сейчас', sql: `SELECT SERVERPROPERTY('ProductVersion') AS Build, SERVERPROPERTY('ProductUpdateLevel') AS Level;` }],
    tips: ['Не гонитесь за обновлением в день выхода и не отставайте на годы. Разумно: раз в квартал, а исправления безопасности — сразу после проверки.'],
    see: ['versions', 'upgrade', 'server-info', 'ag-failover'], lesson: 'm28l3', page: IW + 'install-sql-server-servicing-updates' });

  A({ id: 'upgrade', title: 'Переход на новую версию', aka: ['миграция на SQL Server 2022', 'обновить версию SQL Server', 'side-by-side', 'переезд на новый сервер'],
    short: 'Два способа перейти на новую версию и список того, что перенести',
    syntax: `Рядом (рекомендуется):  новый сервер → копия и восстановление → переключить программу
На месте:               setup.exe → «Обновление» — быстро, но без пути назад`,
    params: [
      ['Базы', 'копия → <code>RESTORE</code>. Базы, начиная с SQL Server 2008, принимают и 2022'],
      ['Логины', 'с их SID и паролями: статья «Перенос логинов»'],
      ['Задания Agent, операторы, почта', 'из <code>msdb</code>: скриптом'],
      ['Связанные серверы, настройки', '<code>sys.servers</code>, <code>sys.configurations</code>'],
      ['Сертификаты', 'если база или копии зашифрованы'],
      ['Уровень совместимости', 'оставить прежним, поднять позже']
    ],
    body: `<ol><li>За месяц: Query Store на старом сервере (с 2016), помощник по миграции в SSMS ищет несовместимости.</li>
<li>Пробный перенос на тестовый сервер, проверка программы.</li>
<li>В день переезда: остановить программу, снять хвост журнала с <code>NORECOVERY</code>, восстановить на новом.</li>
<li>Обновить статистику, проверить потерянных пользователей, сделать полную копию.</li>
<li>Через две недели поднять уровень совместимости.</li></ol>`,
    examples: [
      { h: 'После восстановления на новом сервере', write: true, setup: 'ALTER DATABASE Bank SET COMPATIBILITY_LEVEL = 130;', sql: `DBCC CHECKDB (Bank) WITH NO_INFOMSGS, DATA_PURITY;
SELECT dp.name AS LostUser
FROM sys.database_principals dp LEFT JOIN sys.server_principals sp ON sp.sid = dp.sid
WHERE sp.sid IS NULL AND dp.authentication_type_desc = 'INSTANCE';
SELECT name, compatibility_level, is_query_store_on FROM sys.databases WHERE name = N'Bank';` }
    ],
    tips: ['Обратной дороги с новой версии нет: копия с 2022 на 2019 не восстановится. Держите старый сервер выключенным, но целым, хотя бы месяц.'],
    see: ['versions', 'compatibility-level', 'transfer-logins', 'move-database', 'query-store-admin', 'orphaned-users'], lesson: 'm28l3', page: IW + 'upgrade-sql-server' });

  A({ id: 'linux-containers', title: 'SQL Server в Linux и контейнерах', aka: ['Docker SQL Server', 'mssql/server', 'mssql-conf', 'SQL Server Ubuntu', 'запустить SQL Server в докере'],
    short: 'Тот же движок в Linux и Docker: как запустить и чего нет',
    syntax: `docker run -e "ACCEPT_EULA=Y" -e "MSSQL_SA_PASSWORD=<пароль>" -p 1433:1433 \\
    -v sqldata:/var/opt/mssql --name sql1 -d mcr.microsoft.com/mssql/server:2022-latest`,
    params: [
      ['с версии', 'SQL Server 2017'],
      ['системы', 'Red Hat, SUSE, Ubuntu'],
      ['настройки', 'утилита <code>mssql-conf</code> вместо Configuration Manager'],
      ['чего нет', 'именованных экземпляров, репликации слиянием, шагов Agent для CmdExec и SSIS, FILESTREAM'],
      ['-v sqldata:…', 'том для данных. Без него базы пропадут вместе с контейнером']
    ],
    body: '<p>T-SQL тот же. Пути выглядят как <code>/var/opt/mssql/data</code>. Контейнер — самый быстрый способ получить чистый сервер для проверки: минута на запуск, секунда на удаление. По умолчанию запускается редакция Developer: для работы укажите свою через <code>MSSQL_PID</code>.</p>',
    examples: [
      { h: 'На чём работает этот сервер', sql: `SELECT host_platform, host_distribution, host_release
FROM sys.dm_os_host_info;` },
      { h: 'Запустить, подключиться, удалить', noRun: true, sql: `docker run -e "ACCEPT_EULA=Y" -e "MSSQL_SA_PASSWORD=Tulpan-7-Ozero" -p 1433:1433 --name sql1 -d mcr.microsoft.com/mssql/server:2022-latest
sqlcmd -S localhost -U sa -C -Q "SELECT @@VERSION"
docker rm -f sql1` }
    ],
    see: ['installation', 'sqlcmd', 'editions'], lesson: 'm28l3', since: '2017', page: 'linux/sql-server-linux-overview' });

  A({ id: 'azure-sql', title: 'Azure SQL: чем отличается', aka: ['SQL Server в облаке', 'Azure SQL Database', 'Managed Instance', 'облачная база'],
    short: 'Три варианта SQL Server в облаке Microsoft и чего в них нет',
    syntax: "SELECT SERVERPROPERTY('EngineEdition')     -- 5 — Azure SQL Database, 8 — Managed Instance",
    body: `<table><tr><th></th><th>Azure SQL Database</th><th>Managed Instance</th><th>SQL Server на машине Azure</th></tr>
<tr><td>Что это</td><td>одна база как услуга</td><td>почти целый сервер как услуга</td><td>обычный SQL Server</td></tr>
<tr><td>Обновления и копии</td><td>делает Microsoft</td><td>делает Microsoft</td><td>делаете вы</td></tr>
<tr><td>SQL Server Agent</td><td>нет (есть Elastic Jobs)</td><td>да</td><td>да</td></tr>
<tr><td><code>USE</code> и запросы в другую базу</td><td>нет</td><td>да</td><td>да</td></tr>
<tr><td><code>BACKUP</code> в свой файл</td><td>нет</td><td>только <code>COPY_ONLY</code> в облако</td><td>да</td></tr>
<tr><td>Связанные серверы</td><td>нет</td><td>да</td><td>да</td></tr></table>
<p>T-SQL почти одинаков, поэтому всё, что вы знаете о запросах, таблицах и процедурах, пригодится.</p>`,
    examples: [{ h: 'Где я', sql: `SELECT CASE CAST(SERVERPROPERTY('EngineEdition') AS int)
         WHEN 5 THEN N'Azure SQL Database' WHEN 8 THEN N'Azure SQL Managed Instance'
         ELSE N'обычный SQL Server' END AS WhereAmI;` }],
    tips: ['Плата идёт каждый час, даже ночью. Посчитайте за год и сравните со своим сервером.', 'Данные клиентов за рубежом — вопрос к юристам, а не к администратору.'],
    see: ['editions', 'backup-to-url', 'sql-server-agent'], lesson: 'm28l3', link: 'https://learn.microsoft.com/ru-ru/azure/azure-sql/database/features-comparison' });

  A({ id: 'resource-governor', title: 'Resource Governor', aka: ['ограничить нагрузку отчётов', 'распределить процессор', 'WORKLOAD GROUP', 'RESOURCE POOL', 'лимит памяти на запрос'],
    short: 'Делит процессор, память и диск между группами пользователей',
    syntax: `CREATE RESOURCE POOL пул WITH (MAX_CPU_PERCENT = 30, MAX_MEMORY_PERCENT = 40)
CREATE WORKLOAD GROUP группа WITH (MAX_DOP = 2) USING пул
CREATE FUNCTION dbo.fnRG() RETURNS sysname WITH SCHEMABINDING AS …      -- кого в какую группу
ALTER RESOURCE GOVERNOR WITH (CLASSIFIER_FUNCTION = dbo.fnRG)
ALTER RESOURCE GOVERNOR RECONFIGURE`,
    params: [
      ['MAX_CPU_PERCENT', 'предел, когда процессора не хватает всем. Свободный процессор пул займёт и сверх него'],
      ['CAP_CPU_PERCENT', 'жёсткий предел. С SQL Server 2012'],
      ['классификатор', 'функция в <code>master</code>: по имени входа или программы называет группу. Выполняется при каждом подключении'],
      ['редакции', 'Enterprise; с SQL Server 2025 и Standard']
    ],
    examples: [
      { h: 'Отчётам — не больше трети процессора', write: true, sql: `USE master;
CREATE RESOURCE POOL ReportPool WITH (MAX_CPU_PERCENT = 30, MAX_MEMORY_PERCENT = 40);
CREATE WORKLOAD GROUP ReportGroup WITH (MAX_DOP = 2) USING ReportPool;
GO
CREATE FUNCTION dbo.fnClassifier() RETURNS sysname WITH SCHEMABINDING
AS
BEGIN
    RETURN IIF(APP_NAME() LIKE N'%Отчёт%', N'ReportGroup', N'default');
END;
GO
ALTER RESOURCE GOVERNOR WITH (CLASSIFIER_FUNCTION = dbo.fnClassifier);
ALTER RESOURCE GOVERNOR RECONFIGURE;
SELECT p.name AS Pool, g.name AS WorkGroup, p.max_cpu_percent, g.max_dop
FROM sys.resource_governor_workload_groups g
JOIN sys.resource_governor_resource_pools p ON p.pool_id = g.pool_id;`, note: 'В учебном движке группы создаются, но нагрузку не ограничивают.' }
    ],
    tips: ['Ошибка в классификаторе не пустит никого. Проверяйте функцию отдельно и держите под рукой аварийное подключение: оно его обходит.'],
    see: ['maxdop', 'dedicated-admin-connection', 'editions', 'host-name'], lesson: 'm28l3', page: 'relational-databases/resource-governor/resource-governor' });
})();
