/* Справочник, раздел «Отказоустойчивость»: Always On, доставка журналов, репликация, план восстановления.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js ha */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/', AG = 'database-engine/availability-groups/windows/', FC = 'sql-server/failover-clusters/windows/';
  function A(d) { d.cat = 'ha'; d.link = L + d.page; delete d.page; DOCS.add(d); }
  // Группа доступности из двух реплик — одинаковая подготовка для нескольких примеров
  var MAKE = `CREATE ENDPOINT Hadr_endpoint STATE = STARTED
    AS TCP (LISTENER_PORT = 5022) FOR DATABASE_MIRRORING (ROLE = ALL);
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;

CREATE AVAILABILITY GROUP AG_Bank
WITH (DB_FAILOVER = ON, AUTOMATED_BACKUP_PREFERENCE = SECONDARY)
FOR DATABASE Bank
REPLICA ON
    N'SQL-KURS' WITH (ENDPOINT_URL = N'TCP://sql-kurs.bank.local:5022',
        AVAILABILITY_MODE = SYNCHRONOUS_COMMIT, FAILOVER_MODE = AUTOMATIC, SEEDING_MODE = AUTOMATIC),
    N'SQL-REZERV' WITH (ENDPOINT_URL = N'TCP://sql-rezerv.bank.local:5022',
        AVAILABILITY_MODE = SYNCHRONOUS_COMMIT, FAILOVER_MODE = AUTOMATIC, SEEDING_MODE = AUTOMATIC,
        SECONDARY_ROLE (ALLOW_CONNECTIONS = READ_ONLY));`;

  A({ id: 'rpo-rto', order: 1, title: 'RPO и RTO', aka: ['сколько данных можно потерять', 'сколько времени можно стоять', 'допустимый простой', 'доступность 99,9', 'девятки'],
    short: 'Два числа, с которых начинается любой план: сколько потерять и сколько стоять',
    syntax: `RPO (recovery point objective) — сколько минут работы можно потерять
RTO (recovery time objective)  — за сколько минут всё должно заработать`,
    params: [
      ['RPO 0', 'не терять ничего: синхронная реплика'],
      ['RPO 15 минут', 'копии журнала каждые 15 минут'],
      ['RPO сутки', 'ночная полная копия'],
      ['RTO секунды', 'автоматическое переключение: группа доступности или кластер'],
      ['RTO час', 'готовый запасной сервер и доставка журналов'],
      ['RTO сутки', 'восстановление из копии на новую машину']
    ],
    body: `<table><tr><th>Доступность</th><th>Простой за год</th></tr>
<tr><td>99%</td><td>3 дня 15 часов</td></tr><tr><td>99,9%</td><td>8 часов 45 минут</td></tr>
<tr><td>99,99%</td><td>52 минуты</td></tr><tr><td>99,999%</td><td>5 минут</td></tr></table>
<p>Числа называет не администратор, а хозяин бизнеса — вместе с ценой. «Ничего и никогда» стоит в десятки раз дороже, чем «пятнадцать минут и час». Обычно после этого разговора требования становятся скромнее.</p>`,
    examples: [
      { h: 'Какой RPO у меня на самом деле', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
WAITFOR DELAY '03:00:00';
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\Bank.trn' WITH INIT;
WAITFOR DELAY '00:40:00';`, sql: `SELECT d.name, d.recovery_model_desc, MAX(b.backup_finish_date) AS LastBackup,
    DATEDIFF(minute, MAX(b.backup_finish_date), GETDATE()) AS WillLoseMin
FROM sys.databases d
LEFT JOIN msdb.dbo.backupset b ON b.database_name = d.name AND b.type IN ('D', 'I', 'L')
WHERE d.database_id > 4
GROUP BY d.name, d.recovery_model_desc
ORDER BY WillLoseMin DESC, d.name;`, note: 'Столько работы пропадёт, если диск умрёт прямо сейчас. NULL — пропадёт всё.' }
    ],
    see: ['choose-ha', 'backup-plan', 'dr-plan', 'always-on'], lesson: 'm32l3', page: 'database-engine/sql-server-business-continuity-dr' });

  A({ id: 'choose-ha', order: 2, title: 'Что выбрать: сравнение решений', aka: ['кластер или группа доступности', 'log shipping или Always On', 'какую отказоустойчивость выбрать', 'что от чего спасает'],
    short: 'Таблица: какое решение от чего спасает, сколько теряет и чего требует',
    body: `<table><tr><th></th><th>Группа доступности</th><th>Кластер (FCI)</th><th>Доставка журналов</th><th>Копии</th></tr>
<tr><td>Защищает</td><td>выбранные базы</td><td>весь экземпляр</td><td>одну базу</td><td>одну базу</td></tr>
<tr><td>Умер сервер</td><td>да</td><td>да</td><td>да</td><td>да, долго</td></tr>
<tr><td>Умер диск с базой</td><td>да</td><td><b>нет</b>: диск общий</td><td>да</td><td>да</td></tr>
<tr><td>Стёрли таблицу по ошибке</td><td><b>нет</b>: сотрёт и там</td><td><b>нет</b></td><td>да, если копия с задержкой</td><td>да</td></tr>
<tr><td>Потеря данных</td><td>0 при синхронной</td><td>0</td><td>минуты</td><td>с последней копии</td></tr>
<tr><td>Переключение</td><td>само, секунды</td><td>само, минуты</td><td>вручную</td><td>вручную</td></tr>
<tr><td>Чтение с запасного</td><td>да (Enterprise)</td><td>нет</td><td>между загрузками</td><td>нет</td></tr>
<tr><td>Редакция</td><td>Enterprise; базовая — Standard</td><td>Standard (2 узла)</td><td>Standard</td><td>любая</td></tr></table>
<p><b>Копии нужны при любом выборе.</b> Реплика не вернёт удалённое по ошибке: удаление повторится и на ней.</p>
<p>Типичный набор для банка: группа доступности в одном зале (0 потерь, автоматически) + асинхронная реплика в другом городе + копии вне обоих зданий.</p>`,
    examples: [{ h: 'Что уже включено на сервере', sql: `SELECT SERVERPROPERTY('IsClustered') AS FailoverCluster,
    SERVERPROPERTY('IsHadrEnabled') AS AlwaysOnEnabled,
    (SELECT COUNT(*) FROM sys.availability_groups) AS AvailabilityGroups,
    (SELECT COUNT(*) FROM msdb.dbo.log_shipping_primary_databases) AS LogShipping;` }],
    see: ['rpo-rto', 'availability-groups', 'failover-cluster', 'log-shipping', 'replication', 'backup-plan'], lesson: 'm32l3', page: 'database-engine/sql-server-business-continuity-dr' });

  A({ id: 'always-on', order: 3, title: 'Always On: что под этим именем', aka: ['AlwaysOn', 'HADR', 'группы доступности и кластер', 'WSFC'],
    short: 'Общее имя двух разных технологий: группы доступности и экземпляр отказоустойчивого кластера',
    syntax: `Always On
├── Availability Groups (AG)          — копии баз на разных серверах
└── Failover Cluster Instances (FCI)  — один экземпляр на общем диске, несколько узлов
Обе — поверх кластера Windows (WSFC); в Linux — поверх Pacemaker`,
    params: [
      ['Узел', 'сервер — участник кластера'],
      ['Реплика', 'экземпляр SQL Server, где лежит копия баз группы'],
      ['Главная (primary)', 'реплика, где идёт запись. Одна'],
      ['Вторичная (secondary)', 'принимает изменения. До восьми'],
      ['Кворум', 'большинство голосов узлов: без него кластер останавливается, чтобы не появилось двух главных'],
      ['Слушатель', 'имя, по которому программы находят главную реплику']
    ],
    body: '<p>Можно и вместе: реплика группы сама бывает экземпляром кластера. Но начинать лучше с одного.</p>',
    examples: [{ h: 'Включён ли Always On', sql: `SELECT SERVERPROPERTY('IsHadrEnabled') AS Enabled,
    SERVERPROPERTY('HadrManagerStatus') AS ManagerStatus;`, note: 'Включают в SQL Server Configuration Manager: свойства службы → «Группы доступности Always On», потом перезапуск.' }],
    see: ['availability-groups', 'failover-cluster', 'cluster-quorum', 'choose-ha'], lesson: 'm32l3', since: '2012', page: AG + 'overview-of-always-on-availability-groups-sql-server' });

  A({ id: 'availability-groups', order: 4, title: 'Группы доступности: CREATE AVAILABILITY GROUP', aka: ['Availability Group', 'AG', 'синхронная реплика', 'SYNCHRONOUS_COMMIT', 'SEEDING_MODE', 'базовая группа доступности'],
    short: 'Держит одинаковые копии баз на нескольких серверах и переключается между ними',
    syntax: `CREATE ENDPOINT Hadr_endpoint STATE = STARTED
    AS TCP (LISTENER_PORT = 5022) FOR DATABASE_MIRRORING (ROLE = ALL)      -- на каждом сервере

CREATE AVAILABILITY GROUP группа [WITH (BASIC | CONTAINED, DB_FAILOVER = ON)]
FOR DATABASE база [, …]
REPLICA ON N'СЕРВЕР1' WITH (ENDPOINT_URL = N'TCP://сервер1:5022',
    AVAILABILITY_MODE = { SYNCHRONOUS_COMMIT | ASYNCHRONOUS_COMMIT },
    FAILOVER_MODE = { AUTOMATIC | MANUAL }, SEEDING_MODE = AUTOMATIC) [, …]

ALTER AVAILABILITY GROUP группа JOIN                                      -- на вторичной
ALTER AVAILABILITY GROUP группа GRANT CREATE ANY DATABASE                 -- там же, для автозаполнения`,
    params: [
      ['SYNCHRONOUS_COMMIT', '<code>COMMIT</code> ждёт, пока вторичная запишет журнал. Без потерь, но медленнее на время дороги по сети. Для одного здания'],
      ['ASYNCHRONOUS_COMMIT', 'не ждёт. Для другого города; возможна потеря последних секунд'],
      ['FAILOVER_MODE = AUTOMATIC', 'переключится сама. Только для синхронных'],
      ['SEEDING_MODE = AUTOMATIC', 'копию базы перешлёт сама. С SQL Server 2016'],
      ['сколько', '1 главная + до 8 вторичных; синхронных вместе с главной — до 5 (с SQL Server 2019)'],
      ['BASIC', 'редакция Standard: 2 реплики, 1 база, без чтения со вторичной']
    ],
    body: '<p>Условия: модель <code>FULL</code>, есть полная копия, <code>AUTO_CLOSE</code> выключен, одинаковая сортировка серверов, кластер Windows под ними. Пути к файлам лучше сделать одинаковыми.</p><div class="warn"><b>Не едет вместе с базой</b>Логины, задания Agent, связанные серверы, параметры — всё это надо самим держать одинаковым на всех репликах. Исключение — автономная группа (<code>CONTAINED</code>, с SQL Server 2022).</div>',
    examples: [
      { h: 'Группа из двух серверов', write: true, sql: `USE master;
` + MAKE + `
GO
SELECT r.replica_server_name, r.availability_mode_desc, r.failover_mode_desc, r.seeding_mode_desc
FROM sys.availability_replicas r;`, note: 'Второго сервера в курсе нет: записывается только настройка, данные никуда не идут.' },
      { h: 'Модель не та', write: true, expectError: true, sql: `USE master;
ALTER DATABASE Shop SET RECOVERY SIMPLE;
CREATE AVAILABILITY GROUP AG_Shop FOR DATABASE Shop
REPLICA ON N'SQL-KURS' WITH (ENDPOINT_URL = N'TCP://sql-kurs.bank.local:5022',
    AVAILABILITY_MODE = SYNCHRONOUS_COMMIT, FAILOVER_MODE = MANUAL);` }
    ],
    tips: ['Группа доступности — не копия: ошибочный <code>DELETE</code> окажется на всех репликах через миллисекунды.', 'Долгая синхронная реплика тормозит <b>запись</b> на главной. Смотрите ожидание <code>HADR_SYNC_COMMIT</code>.'],
    see: ['ag-listener', 'ag-failover', 'ag-health', 'readable-secondary', 'ag-variants', 'transfer-logins'], lesson: 'm32l3', since: '2012', page: AG + 'creation-and-configuration-of-availability-groups-sql-server' });

  A({ id: 'ag-listener', title: 'Слушатель группы доступности', aka: ['availability group listener', 'имя для подключения', 'MultiSubnetFailover', 'строка подключения Always On'],
    short: 'Сетевое имя, которое всегда ведёт на главную реплику',
    syntax: `ALTER AVAILABILITY GROUP группа
    ADD LISTENER N'имя' (WITH IP ((N'192.168.10.50', N'255.255.255.0')), PORT = 1433)

Server=tcp:bank-sql,1433;Database=Bank;MultiSubnetFailover=True;…`,
    params: [
      ['имя', 'его пишут в строках подключения вместо имени сервера. После переключения ничего менять не надо'],
      ['PORT', '1433 — тогда порт можно не указывать'],
      ['MultiSubnetFailover=True', 'быстрее найти новый главный. Включайте всегда'],
      ['ApplicationIntent=ReadOnly', 'отправить на читаемую вторичную (если настроена маршрутизация)']
    ],
    body: '<p>Открытые соединения при переключении рвутся: программа должна уметь переподключиться и повторить операцию.</p>',
    examples: [
      { h: 'Добавить слушателя', write: true, setup: 'USE master;\n' + MAKE, sql: `USE master;
ALTER AVAILABILITY GROUP AG_Bank
    ADD LISTENER N'bank-sql' (WITH IP ((N'192.168.10.50', N'255.255.255.0')), PORT = 1433);
SELECT g.name AS AgName, l.dns_name, l.port
FROM sys.availability_group_listeners l
JOIN sys.availability_groups g ON g.group_id = l.group_id;` },
      { h: 'Строки подключения', noRun: true, sql: `-- запись: всегда главная реплика
Server=tcp:bank-sql,1433;Database=Bank;Integrated Security=True;MultiSubnetFailover=True;Encrypt=True

-- отчёты: читаемая вторичная
Server=tcp:bank-sql,1433;Database=Bank;Integrated Security=True;MultiSubnetFailover=True;ApplicationIntent=ReadOnly;Encrypt=True` }
    ],
    tips: ['Программа подключается прямо к серверу, а не к слушателю, — группа доступности для неё бесполезна. Проверьте все строки подключения.'],
    see: ['availability-groups', 'readable-secondary', 'connection-ports'], lesson: 'm32l3', since: '2012', page: AG + 'availability-group-listener-overview' });

  A({ id: 'ag-failover', title: 'Переключение реплик (failover)', aka: ['переключить на резервный сервер', 'ALTER AVAILABILITY GROUP FAILOVER', 'FORCE_FAILOVER_ALLOW_DATA_LOSS', 'плановое переключение'],
    short: 'Плановое, автоматическое и принудительное: команды и цена',
    syntax: `-- выполняют на той вторичной, которая станет главной
ALTER AVAILABILITY GROUP группа FAILOVER                           -- без потерь
ALTER AVAILABILITY GROUP группа FORCE_FAILOVER_ALLOW_DATA_LOSS     -- авария, возможны потери
ALTER DATABASE база SET HADR RESUME                                -- после принудительного на прежних репликах`,
    params: [
      ['Автоматическое', 'главная не отвечает, а синхронная вторичная была <code>SYNCHRONIZED</code>. Секунды'],
      ['Плановое', 'перед обновлением: та же синхронная реплика, без потерь'],
      ['Принудительное', 'главный зал погиб, осталась асинхронная. Пропадут последние неотправленные изменения']
    ],
    body: '<p>Порядок обновления без простоя: обновить вторичную → переключиться на неё → обновить бывшую главную → при желании вернуться.</p>',
    examples: [
      { h: 'Готова ли вторичная к переключению', write: true, setup: 'USE master;\n' + MAKE, sql: `SELECT r.replica_server_name, DB_NAME(d.database_id) AS Db, d.synchronization_state_desc,
    IIF(d.synchronization_state_desc = 'SYNCHRONIZED', N'можно без потерь', N'нельзя') AS CanFailover
FROM sys.dm_hadr_database_replica_states d
JOIN sys.availability_replicas r ON r.replica_id = d.replica_id;` },
      { h: 'На главной команда не сработает', write: true, expectError: true, setup: 'USE master;\n' + MAKE, sql: 'ALTER AVAILABILITY GROUP AG_Bank FAILOVER;' }
    ],
    tips: ['Проводите плановое переключение раз в квартал. Найдёте забытый логин и задание до аварии, а не во время неё.', 'Задания Agent есть на всех репликах, а работать должны на одной. В начале шага: <code>IF sys.fn_hadr_is_primary_replica(N\'Bank\') = 1</code>.'],
    see: ['ag-health', 'availability-groups', 'dr-plan', 'updates'], lesson: 'm32l3', since: '2012', page: AG + 'failover-and-failover-modes-always-on-availability-groups' });

  A({ id: 'ag-health', title: 'Проверка состояния группы доступности', aka: ['синхронизируется ли реплика', 'отставание реплики', 'NOT SYNCHRONIZING', 'панель мониторинга Always On'],
    short: 'Кто главный, синхронны ли базы, сколько ещё не отправлено',
    syntax: `sys.dm_hadr_availability_replica_states   -- роль и связь
sys.dm_hadr_database_replica_states       -- базы: состояние и очереди
SSMS → группа доступности → «Показать панель мониторинга»`,
    params: [
      ['SYNCHRONIZED', 'всё на месте, можно переключаться без потерь'],
      ['SYNCHRONIZING', 'для асинхронной — норма, для синхронной — догоняет'],
      ['NOT SYNCHRONIZING', 'обмен стоит: сеть, служба, место на диске или <code>SUSPEND</code>'],
      ['log_send_queue_size', 'КБ журнала, ещё не отправленные: возможная потеря'],
      ['redo_queue_size', 'КБ, полученные, но не применённые: сколько ждать после переключения']
    ],
    examples: [
      { h: 'Одним запросом', write: true, setup: 'USE master;\n' + MAKE, sql: `SELECT r.replica_server_name, s.role_desc, s.connected_state_desc,
    DB_NAME(d.database_id) AS Db, d.synchronization_state_desc,
    d.log_send_queue_size AS SendKB, d.redo_queue_size AS RedoKB
FROM sys.availability_replicas r
JOIN sys.dm_hadr_availability_replica_states s ON s.replica_id = r.replica_id
LEFT JOIN sys.dm_hadr_database_replica_states d ON d.replica_id = r.replica_id
ORDER BY s.role_desc;`, note: 'Второй сервер учебный и не отвечает — так выглядит потерянная связь.' }
    ],
    tips: ['Реплика стоит — на главной растёт журнал: его нельзя освободить, пока реплика не заберёт. <code>log_reuse_wait_desc</code> покажет <code>AVAILABILITY_REPLICA</code>.', 'Запрос выполняйте на главной: на вторичной видна только она сама.'],
    see: ['dm-hadr', 'ag-failover', 'log-full', 'alerts'], lesson: 'm32l3', since: '2012', page: AG + 'monitor-availability-groups-transact-sql' });

  A({ id: 'readable-secondary', title: 'Чтение со вторичной реплики', aka: ['отчёты с резервного сервера', 'ApplicationIntent=ReadOnly', 'read-only routing', 'разгрузить основной сервер'],
    short: 'Отправить отчёты и копии на вторичную реплику, чтобы не мешать работе',
    syntax: `ALTER AVAILABILITY GROUP группа MODIFY REPLICA ON N'СЕРВЕР2'
    WITH (SECONDARY_ROLE (ALLOW_CONNECTIONS = READ_ONLY,
                          READ_ONLY_ROUTING_URL = N'TCP://сервер2:1433'))
ALTER AVAILABILITY GROUP группа MODIFY REPLICA ON N'СЕРВЕР1'
    WITH (PRIMARY_ROLE (READ_ONLY_ROUTING_LIST = (N'СЕРВЕР2')))`,
    params: [
      ['ALLOW_CONNECTIONS', '<code>NO</code>, <code>READ_ONLY</code> (только с <code>ApplicationIntent=ReadOnly</code>), <code>ALL</code>'],
      ['маршрутизация', 'слушатель сам отправит читателей на вторичную, если в строке есть <code>ApplicationIntent=ReadOnly</code> и указана база'],
      ['копии', 'на вторичной можно <code>BACKUP LOG</code> и полную с <code>COPY_ONLY</code>. С SQL Server 2025 — и обычные'],
      ['редакция', 'Enterprise']
    ],
    body: '<p>Данные отстают на секунды, при синхронном режиме — тоже: журнал записан, но ещё не применён. Чтение идёт по версиям строк и запись не блокирует. За это платит главная: к изменённым строкам добавляется 14 байт.</p>',
    examples: [
      { h: 'Разрешить чтение', write: true, setup: 'USE master;\n' + MAKE, sql: `SELECT replica_server_name, secondary_role_allow_connections_desc
FROM sys.availability_replicas;` },
      { h: 'Подключиться к читаемой реплике', noRun: true, sql: `sqlcmd -S bank-sql -d Bank -E -K ReadOnly -Q "SELECT @@SERVERNAME, DATABASEPROPERTYEX('Bank', 'Updateability')"`, note: 'Должно вернуться имя второго сервера и READ_ONLY.' }
    ],
    tips: ['Реплика, занятая отчётами, при аварии станет главной. Хватит ли ей сил на всё сразу?', 'Лицензия: запасной сервер, который только ждёт, обычно включён в Software Assurance, а читаемый — нет.'],
    see: ['ag-listener', 'availability-groups', 'copy-only'], lesson: 'm32l3', since: '2012', page: AG + 'active-secondaries-readable-secondary-replicas-always-on-availability-groups' });

  A({ id: 'ag-variants', title: 'Автономные и распределённые группы', aka: ['contained availability group', 'distributed availability group', 'группа между дата-центрами', 'логины в группе доступности'],
    short: 'Группа со своими логинами и заданиями; группа из двух групп',
    syntax: `CREATE AVAILABILITY GROUP группа WITH (CONTAINED) FOR DATABASE … REPLICA ON …

CREATE AVAILABILITY GROUP группа WITH (DISTRIBUTED)
    AVAILABILITY GROUP ON N'AG1' WITH (LISTENER_URL = …), N'AG2' WITH (LISTENER_URL = …)`,
    params: [
      ['CONTAINED', 'внутри группы свои master и msdb: логины и задания переезжают вместе с ней. С SQL Server 2022'],
      ['DISTRIBUTED', 'связывает две группы в разных кластерах: другой город, переезд на новую версию без остановки. С SQL Server 2016'],
      ['BASIC', 'урезанная группа редакции Standard'],
      ['CLUSTER_TYPE = NONE', 'только раздача чтения, без кластера и автоматического переключения. С SQL Server 2017']
    ],
    body: '<p>Автономная группа решает самую частую беду: переключились, а программа не может войти — на новой главной нет её логина. Логин и задание создают, подключившись к <b>слушателю</b>, а не к серверу.</p>',
    examples: [{ h: 'Автономная группа', noRun: true, sql: `CREATE AVAILABILITY GROUP AG_Bank
WITH (CONTAINED, DB_FAILOVER = ON)
FOR DATABASE Bank
REPLICA ON
    N'SRV1' WITH (ENDPOINT_URL = N'TCP://srv1:5022', AVAILABILITY_MODE = SYNCHRONOUS_COMMIT,
                  FAILOVER_MODE = AUTOMATIC, SEEDING_MODE = AUTOMATIC),
    N'SRV2' WITH (ENDPOINT_URL = N'TCP://srv2:5022', AVAILABILITY_MODE = SYNCHRONOUS_COMMIT,
                  FAILOVER_MODE = AUTOMATIC, SEEDING_MODE = AUTOMATIC);` }],
    see: ['availability-groups', 'transfer-logins', 'contained-database', 'editions'], lesson: 'm32l3', since: '2016', page: AG + 'contained-availability-groups-overview' });

  A({ id: 'failover-cluster', title: 'Экземпляр отказоустойчивого кластера (FCI)', aka: ['failover cluster instance', 'кластер SQL Server', 'общий диск', 'узел кластера', 'SAN'],
    short: 'Один экземпляр на общем диске: сломался узел — служба запускается на другом',
    syntax: `setup.exe → «Новая установка отказоустойчивого кластера SQL Server» на первом узле
setup.exe → «Добавить узел» на остальных
SELECT SERVERPROPERTY('IsClustered'), SERVERPROPERTY('ComputerNamePhysicalNetBIOS')`,
    params: [
      ['защищает', 'от поломки сервера и Windows, помогает при обновлениях'],
      ['не защищает', 'от поломки общего диска: копия базы одна'],
      ['переключение', 'служба останавливается и запускается на другом узле: обычно минуты, пока база восстановится'],
      ['что переезжает', '<b>всё</b>: логины, задания, все базы — это тот же самый экземпляр'],
      ['узлов', 'Standard — 2, Enterprise — до 16']
    ],
    examples: [
      { h: 'На каком узле сейчас работает', sql: `SELECT SERVERPROPERTY('IsClustered') AS IsClustered,
    SERVERPROPERTY('ComputerNamePhysicalNetBIOS') AS CurrentNode;` },
      { h: 'Узлы кластера', noRun: true, sql: `SELECT NodeName, status_description, is_current_owner
FROM sys.dm_os_cluster_nodes;` }
    ],
    tips: ['Боитесь за диск — добавьте вторую площадку: реплику группы доступности или доставку журналов.'],
    see: ['always-on', 'cluster-quorum', 'choose-ha', 'availability-groups'], lesson: 'm32l3', page: FC + 'always-on-failover-cluster-instances-sql-server' });

  A({ id: 'cluster-quorum', title: 'Кворум кластера', aka: ['quorum', 'свидетель', 'witness', 'кластер остановился', 'split brain', 'ForceQuorum'],
    short: 'Правило большинства: почему два узла без свидетеля — плохая идея',
    syntax: `голосов всего: узлы + свидетель → нужно больше половины
SELECT quorum_type_desc, quorum_state_desc FROM sys.dm_hadr_cluster`,
    params: [
      ['3 голоса', 'можно потерять один'],
      ['2 узла + свидетель', 'то же самое без третьего сервера. Свидетель — папка на другом сервере, диск или облако'],
      ['свидетель', 'не должен стоять на одном из узлов'],
      ['потеряли большинство', 'кластер останавливается целиком, даже если живой узел исправен']
    ],
    body: '<p>Связь между залами оборвалась, оба зала живы. Без правила большинства каждый решил бы, что главный он, и данные разошлись бы. Поэтому сторона, у которой голосов меньше, выключается.</p>',
    examples: [{ h: 'Состояние кворума', noRun: true, sql: `SELECT cluster_name, quorum_type_desc, quorum_state_desc FROM sys.dm_hadr_cluster;
SELECT member_name, member_type_desc, member_state_desc, number_of_quorum_votes
FROM sys.dm_hadr_cluster_members;`, note: 'На учебном сервере кластера нет: результат пустой.' }],
    tips: ['Главный зал погиб, в резервном меньшинство голосов — кластер там сам не запустится. Нужен принудительный кворум (<code>Start-ClusterNode -ForceQuorum</code>). Запишите команду в план заранее.'],
    see: ['always-on', 'failover-cluster', 'dr-plan'], lesson: 'm32l3', page: FC + 'wsfc-quorum-modes-and-voting-configuration-sql-server' });

  A({ id: 'log-shipping', title: 'Доставка журналов (log shipping)', aka: ['log shipping', 'резервный сервер с задержкой', 'sp_add_log_shipping_primary_database', 'STANDBY копия'],
    short: 'Копии журнала сами переезжают на другой сервер и там восстанавливаются',
    syntax: `SSMS → свойства базы → «Доставка журналов транзакций»

главный:   задание BACKUP LOG каждые n минут → общая папка
запасной:  задание «скопировать» → задание RESTORE LOG … WITH NORECOVERY | STANDBY [с задержкой]`,
    params: [
      ['модель', 'FULL или BULK_LOGGED'],
      ['задержка', '«не восстанавливать моложе 4 часов» — страховка от ошибочного <code>DELETE</code>'],
      ['STANDBY', 'базу можно читать между загрузками. На время загрузки читателей отключают'],
      ['переключение', 'вручную: докатить последние копии, <code>RESTORE DATABASE … WITH RECOVERY</code>, поменять строку подключения'],
      ['редакции', 'Standard и Enterprise (и Web до 2022)']
    ],
    body: '<p>Старо, просто, надёжно. Кластер не нужен, серверы могут стоять в разных городах и доменах. Отличный второй рубеж рядом с группой доступности.</p>',
    examples: [
      { h: 'Настроить главный сервер', write: true, sql: `DECLARE @job uniqueidentifier, @id uniqueidentifier;
EXEC msdb.dbo.sp_add_log_shipping_primary_database
    @database = N'Bank', @backup_directory = N'C:\\SQL\\Backup\\LS', @backup_share = N'\\\\SQL-KURS\\LS',
    @backup_job_name = N'LSBackup_Bank', @backup_retention_period = 4320,
    @backup_threshold = 60, @threshold_alert_enabled = 1, @history_retention_period = 5760,
    @backup_job_id = @job OUTPUT, @primary_id = @id OUTPUT;
SELECT primary_database, backup_share, backup_retention_period FROM msdb.dbo.log_shipping_primary_databases;`, note: 'Время — в минутах: 4320 — трое суток. Удобнее мастер SSMS, а этот скрипт он умеет показать.' },
      { h: 'То же самое руками', write: true, sql: `USE master;
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
RESTORE DATABASE Bank_rezerv FROM DISK = 'C:\\SQL\\Backup\\Bank.bak'
WITH MOVE 'Bank' TO 'D:\\SQL\\Data\\Bank_r.mdf', MOVE 'Bank_log' TO 'D:\\SQL\\Data\\Bank_r.ldf', NORECOVERY;

UPDATE Bank.dbo.Clients SET City = N'Каинды' WHERE ClientID = 1;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\ls1.trn' WITH INIT;
RESTORE LOG Bank_rezerv FROM DISK = 'C:\\SQL\\Backup\\ls1.trn' WITH STANDBY = 'C:\\SQL\\Backup\\undo.bak';
SELECT City FROM Bank_rezerv.dbo.Clients WHERE ClientID = 1;` }
    ],
    tips: ['Включили доставку — уберите прежнее задание <code>BACKUP LOG</code>. Два задания разорвут цепочку на две половины.'],
    see: ['backup-log', 'norecovery', 'choose-ha', 'rpo-rto', 'sql-server-agent'], lesson: 'm32l3', page: 'database-engine/log-shipping/about-log-shipping-sql-server' });

  A({ id: 'replication', title: 'Репликация', aka: ['репликация транзакций', 'издатель подписчик', 'публикация', 'sp_addpublication', 'синхронизировать таблицы', 'snapshot replication'],
    short: 'Раздаёт выбранные таблицы другим базам: издатель, распространитель, подписчики',
    syntax: `Издатель (Publisher) → Распространитель (Distributor) → Подписчик (Subscriber)
публикация = набор статей (таблиц, представлений, процедур)

EXEC sp_replicationdboption @dbname = N'Bank', @optname = N'publish', @value = N'true'
EXEC sp_addpublication …;  EXEC sp_addarticle …;  EXEC sp_addsubscription …`,
    params: [
      ['Моментальных снимков', 'раз в сутки переслать таблицу целиком. Для справочников'],
      ['Транзакционная', 'изменения идут потоком, отставание — секунды. Для отчётной базы'],
      ['Слиянием', 'меняют с обеих сторон, потом сводят. Для выездных сотрудников без связи'],
      ['Одноранговая', 'все серверы равны. Только Enterprise'],
      ['условие', 'у таблицы должен быть первичный ключ (для транзакционной)']
    ],
    body: '<p>Это раздача данных, а не отказоустойчивость: переезжают отдельные таблицы, без всего остального. На подписчике можно сделать свои индексы для отчётов — этим репликация и хороша.</p>',
    examples: [
      { h: 'Опубликовать таблицу', write: true, sql: `EXEC sp_replicationdboption @dbname = N'Bank', @optname = N'publish', @value = N'true';
EXEC sp_addpublication @publication = N'Spravochniki', @repl_freq = N'continuous', @status = N'active';
EXEC sp_addarticle @publication = N'Spravochniki', @article = N'Clients',
    @source_owner = N'dbo', @source_object = N'Clients';
EXEC sp_addsubscription @publication = N'Spravochniki', @subscriber = N'SQL-OTCHET',
    @destination_db = N'BankReport', @subscription_type = N'Push';
EXEC sp_helppublication;
EXEC sp_helparticle @publication = N'Spravochniki';`, note: 'Записывается только настройка: второго сервера в курсе нет. На практике всё это делает мастер в SSMS.' },
      { h: 'Какие базы и таблицы уже публикуются', write: true, setup: `EXEC sp_replicationdboption @dbname = N'Bank', @optname = N'publish', @value = N'true';`, sql: `SELECT name, is_published, is_distributor
FROM sys.databases
WHERE is_published = 1 OR is_distributor = 1;` }
    ],
    tips: ['Подписчик отстал или отключён — журнал издателя растёт с причиной <code>REPLICATION</code>.', 'Опубликованную таблицу не удалить и не всякий столбец изменить. Проверяйте перед обновлением программы.'],
    see: ['choose-ha', 'readable-secondary', 'log-full', 'ssis'], lesson: 'm32l3', page: 'relational-databases/replication/sql-server-replication' });

  A({ id: 'database-mirroring', title: 'Зеркалирование баз (устарело)', aka: ['database mirroring', 'SET PARTNER', 'зеркало базы', 'principal mirror witness'],
    short: 'Предшественник групп доступности. В новых системах не использовать',
    syntax: `ALTER DATABASE база SET PARTNER = 'TCP://сервер:5022'
ALTER DATABASE база SET PARTNER FAILOVER
ALTER DATABASE база SET PARTNER OFF`,
    params: [
      ['Основной и зеркальный', 'одна база, два сервера'],
      ['Следящий сервер', 'нужен для автоматического переключения'],
      ['замена', 'группа доступности; в Standard — базовая группа']
    ],
    body: '<p>Microsoft объявила зеркалирование устаревшим и советует группы доступности. Команды пока работают, поэтому на старых серверах вы его встретите. Зеркало читать нельзя — только через снимок базы.</p>',
    examples: [{ h: 'Есть ли зеркалируемые базы', noRun: true, sql: `SELECT DB_NAME(database_id) AS Db, mirroring_role_desc, mirroring_state_desc, mirroring_partner_instance
FROM sys.database_mirroring
WHERE mirroring_guid IS NOT NULL;` }],
    see: ['availability-groups', 'choose-ha', 'database-snapshot'], lesson: 'm32l3', page: 'database-engine/database-mirroring/database-mirroring-sql-server' });

  A({ id: 'dr-plan', order: 5, title: 'План аварийного восстановления', aka: ['disaster recovery', 'что делать при аварии', 'инструкция на случай сбоя', 'учения', 'катастрофоустойчивость'],
    short: 'Что записать заранее, чтобы ночью действовать по списку, а не по памяти',
    syntax: `Сбой → оценить (10 минут) → решить: чинить или переключаться → действовать по списку → проверить → сообщить`,
    body: `<p><b>Что должно быть на бумаге</b> — вики в аварию тоже может лежать:</p>
<ol><li>Кого разбудить и кто имеет право решить «переключаемся».</li>
<li>Список баз по важности, с RPO и RTO.</li>
<li>Где копии, где ключи и сертификаты, кто знает пароли от сейфа.</li>
<li>Пошаговые команды для каждого случая: удалили данные, умер диск, умер сервер, сгорел зал, вирус-шифровальщик.</li>
<li>Как проверить, что всё работает: контрольные суммы, пробная операция.</li>
<li>Как вернуться обратно.</li></ol>
<table><tr><th>Случай</th><th>Первое действие</th></tr>
<tr><td>Удалили данные</td><td>записать время, восстановить копию рядом</td></tr>
<tr><td>Умер диск</td><td>хвост журнала, потом восстановление</td></tr>
<tr><td>Умер сервер</td><td>переключение реплики или восстановление на запасном</td></tr>
<tr><td>Сгорел зал</td><td>принудительное переключение на другую площадку</td></tr>
<tr><td>Шифровальщик</td><td>отключить от сети всё. Восстанавливать только на чистую систему и из копии, до которой вирус не дотянулся</td></tr></table>`,
    examples: [
      { h: 'Лист контроля после восстановления', sql: `SELECT N'базы не ONLINE' AS CheckName, COUNT(*) AS Problems FROM sys.databases WHERE state_desc <> 'ONLINE'
UNION ALL
SELECT N'потерянные пользователи', COUNT(*) FROM sys.database_principals dp
WHERE dp.authentication_type_desc = 'INSTANCE' AND NOT EXISTS (SELECT 1 FROM sys.server_principals sp WHERE sp.sid = dp.sid)
UNION ALL
SELECT N'отключённые задания', COUNT(*) FROM msdb.dbo.sysjobs WHERE enabled = 0
UNION ALL
SELECT N'базы без полной копии', COUNT(*) FROM sys.databases d
WHERE d.name <> N'tempdb' AND NOT EXISTS (SELECT 1 FROM msdb.dbo.backupset b WHERE b.database_name = d.name AND b.type = 'D');`, note: 'Последняя строка — не мелочь: сразу после восстановления нужна новая полная копия.' }
    ],
    tips: ['Проведите учения: выключите сервер в субботу утром и засеките время. План, который не проверяли, — сочинение.', 'Дайте прочитать план новичку. Где он остановится с вопросом — там дыра.'],
    see: ['rpo-rto', 'choose-ha', 'backup-plan', 'rule-3-2-1', 'scenario-lost-disk', 'ag-failover', 'restore-drill'], lesson: 'm32l3', page: 'database-engine/sql-server-business-continuity-dr' });
})();
