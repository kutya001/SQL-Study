/* Справочник, раздел «Настройка сервера», часть 1: экземпляр, версии, базы, файлы, параметры баз.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js server */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/', RD = 'relational-databases/databases/', TS = 't-sql/statements/', CW = 'database-engine/configure-windows/';
  function A(d) { d.cat = 'server'; d.link = L + d.page; delete d.page; DOCS.add(d); }

  A({ id: 'instance', order: 1, title: 'Экземпляр и службы', aka: ['instance', 'именованный экземпляр', 'SQLEXPRESS', 'служба MSSQLSERVER', 'SQL Server Browser', 'несколько серверов на одном компьютере'],
    short: 'Что такое экземпляр SQL Server и из каких служб Windows он состоит',
    syntax: `СЕРВЕР                 -- основной экземпляр (MSSQLSERVER)
СЕРВЕР\\ИМЯ             -- именованный: SRV-BANK\\TEST, PC\\SQLEXPRESS
СЕРВЕР,1433            -- по номеру порта
.   (local)   localhost   -- этот же компьютер`,
    params: [
      ['SQL Server (имя)', 'сам сервер баз данных'],
      ['SQL Server Agent (имя)', 'задания по расписанию. В Express его нет'],
      ['SQL Server Browser', 'подсказывает программам порт именованного экземпляра. Одна на компьютер'],
      ['SQL Server Launchpad, Full-text…', 'ставятся вместе с дополнительными возможностями']
    ],
    body: '<p>Экземпляр — это отдельная установка со своими базами, логинами, настройками и памятью. На одном компьютере их может быть несколько: они не видят друг друга, но делят процессор и память.</p>',
    examples: [
      { h: 'Где я нахожусь', sql: `SELECT @@SERVERNAME AS ServerName, SERVERPROPERTY('MachineName') AS Computer,
    ISNULL(SERVERPROPERTY('InstanceName'), N'основной') AS Instance, DB_NAME() AS Db;` },
      { h: 'Службы и от чьего имени они работают', sql: `SELECT servicename, startup_type_desc, status_desc, service_account, last_startup_time
FROM sys.dm_server_services;` }
    ],
    tips: ['Учётной записи службы нужен доступ к папкам копий и загрузки. «Отказано в доступе» в <code>BACKUP</code> и <code>BULK INSERT</code> — это про неё, а не про вас.', 'Два экземпляра на одном сервере — ограничьте память обоим, иначе один съест всё.'],
    see: ['server-info', 'connection-ports', 'configuration-manager', 'server-memory', 'editions'], lesson: 'm28l1', page: CW + 'database-engine-instances-sql-server' });

  A({ id: 'server-info', title: 'Паспорт сервера: версия, редакция, обновления', aka: ['узнать версию SQL Server', '@@VERSION', 'SELECT @@VERSION', 'какой сервер', 'какое накопительное обновление'],
    short: 'Один запрос, который отвечает, что за сервер перед вами',
    syntax: "SELECT @@VERSION\nSELECT SERVERPROPERTY('Edition'), SERVERPROPERTY('ProductVersion'),\n       SERVERPROPERTY('ProductUpdateLevel')",
    params: [
      ['ProductVersion', 'первое число: 13 — 2016, 14 — 2017, 15 — 2019, 16 — 2022, 17 — 2025'],
      ['ProductLevel', '<code>RTM</code> или <code>SPn</code>. С SQL Server 2017 пакетов обновления нет, всегда RTM'],
      ['ProductUpdateLevel', 'накопительное обновление: <code>CU16</code>'],
      ['EngineEdition', '2 — Standard и Web, 3 — Enterprise, Developer и Evaluation, 4 — Express, 5 — Azure SQL Database, 8 — Azure SQL Managed Instance']
    ],
    examples: [
      { h: 'Главное о сервере', sql: `SELECT SERVERPROPERTY('Edition') AS Edition, SERVERPROPERTY('ProductVersion') AS Version,
    SERVERPROPERTY('ProductUpdateLevel') AS Upd, SERVERPROPERTY('Collation') AS Collation,
    (SELECT cpu_count FROM sys.dm_os_sys_info) AS Cpu,
    (SELECT physical_memory_kb / 1048576 FROM sys.dm_os_sys_info) AS MemoryGB,
    (SELECT sqlserver_start_time FROM sys.dm_os_sys_info) AS Started;` },
      { h: 'Операционная система', sql: `SELECT host_platform, host_distribution, host_release FROM sys.dm_os_host_info;` }
    ],
    see: ['versions', 'editions', 'serverproperty', 'updates', 'dm-os-sys-info'], lesson: 'm28l1', page: 't-sql/functions/serverproperty-transact-sql' });

  A({ id: 'versions', order: 2, title: 'Версии SQL Server и сроки поддержки', aka: ['когда заканчивается поддержка', 'какая версия последняя', 'SQL Server 2016 поддержка', 'SQL Server 2025', 'что нового по версиям'],
    short: 'От 2012 до 2025: номер, уровень совместимости, до какого дня выходят исправления',
    syntax: "SELECT SERVERPROPERTY('ProductMajorVersion')     -- 16 → SQL Server 2022",
    body: `<table><tr><th>Версия</th><th>Номер</th><th>Уровень</th><th>Основная поддержка до</th><th>Расширенная до</th></tr>
<tr><td>2025</td><td>17</td><td>170</td><td>06.01.2031</td><td>06.01.2036</td></tr>
<tr><td>2022</td><td>16</td><td>160</td><td>11.01.2028</td><td>11.01.2033</td></tr>
<tr><td>2019</td><td>15</td><td>150</td><td>28.02.2025</td><td>08.01.2030</td></tr>
<tr><td>2017</td><td>14</td><td>140</td><td>11.10.2022</td><td>12.10.2027</td></tr>
<tr><td>2016</td><td>13</td><td>130</td><td>13.07.2021</td><td>14.07.2026</td></tr>
<tr><td>2014</td><td>12</td><td>120</td><td>09.07.2019</td><td>09.07.2024</td></tr>
<tr><td>2012</td><td>11</td><td>110</td><td>11.07.2017</td><td>12.07.2022</td></tr></table>
<p>Основная поддержка — исправления и новые возможности. Расширенная — только безопасность. После неё исправлений нет, кроме платных (ESU).</p>
<p><b>Что появилось:</b> 2016 — таблицы с историей, JSON, безопасность строк, Query Store; 2017 — Linux, <code>STRING_AGG</code>; 2019 — ускоренное восстановление, встраивание скалярных функций; 2022 — <code>GENERATE_SERIES</code>, <code>IS DISTINCT FROM</code>, роли сервера с узкими правами; 2025 — типы <code>json</code> и <code>vector</code>, регулярные выражения, оптимизированные блокировки.</p>`,
    examples: [{ h: 'Поддерживается ли мой сервер', sql: `SELECT v.Name, v.EndDate, DATEDIFF(month, GETDATE(), v.EndDate) AS MonthsLeft
FROM (VALUES (13, N'SQL Server 2016', '20260714'), (14, N'SQL Server 2017', '20271012'),
             (15, N'SQL Server 2019', '20300108'), (16, N'SQL Server 2022', '20330111'),
             (17, N'SQL Server 2025', '20360106')) v(Major, Name, EndDate)
WHERE v.Major = CAST(PARSENAME(CAST(SERVERPROPERTY('ProductVersion') AS varchar(30)), 4) AS int);` }],
    tips: ['Даты — из Microsoft Lifecycle, сверены в декабре 2026 года. Перед решением о покупке проверьте ещё раз: срок для 2019 уже меняли.', 'До конца расширенной поддержки меньше года — время планировать переезд, а не покупать железо под старую версию.'],
    see: ['editions', 'compatibility-level', 'upgrade', 'server-info'], lesson: 'm28l3', page: 'sql-server/end-of-support/sql-server-end-of-support-overview' });

  A({ id: 'editions', order: 3, title: 'Редакции: Enterprise, Standard, Express, Developer', aka: ['чем отличается Standard от Enterprise', 'бесплатный SQL Server', 'ограничения Express', '10 ГБ', 'Developer Edition'],
    short: 'Ограничения и возможности редакций; какая бесплатна и для чего',
    syntax: "SELECT SERVERPROPERTY('Edition')",
    body: `<table><tr><th></th><th>Enterprise</th><th>Standard</th><th>Express</th></tr>
<tr><td>Процессоры</td><td>без ограничений</td><td>4 сокета или 24 ядра (в 2025 — 32)</td><td>1 сокет или 4 ядра</td></tr>
<tr><td>Память под данные</td><td>без ограничений</td><td>128 ГБ (в 2025 — 256)</td><td>1410 МБ</td></tr>
<tr><td>Размер базы</td><td>524 ПБ</td><td>524 ПБ</td><td>10 ГБ (в 2025 — 50)</td></tr>
<tr><td>SQL Server Agent</td><td>да</td><td>да</td><td>нет</td></tr>
<tr><td>Сжатие и шифрование копий</td><td>да</td><td>да</td><td>нет</td></tr>
<tr><td>TDE</td><td>да</td><td>да (с 2019)</td><td>нет</td></tr>
<tr><td>Индексы без остановки (ONLINE)</td><td>да</td><td>нет</td><td>нет</td></tr>
<tr><td>Группы доступности</td><td>полные</td><td>базовые: 2 реплики, 1 база</td><td>нет</td></tr>
<tr><td>Отказоустойчивый кластер</td><td>до 16 узлов</td><td>2 узла</td><td>нет</td></tr></table>
<ul><li><b>Express</b> — бесплатна, в том числе для работы. Хватит магазину и небольшой программе.</li>
<li><b>Developer</b> — бесплатна, всё как в Enterprise, но <b>только</b> для разработки и тестов. В 2025 есть ещё Standard Developer: всё как в Standard.</li>
<li><b>Evaluation</b> — Enterprise на 180 дней.</li>
<li><b>Web</b> — была для хостинга, в SQL Server 2025 её больше нет.</li></ul>
<p>Числа без пометки — для SQL Server 2022.</p>`,
    examples: [{ h: 'Что использует база сверх младших редакций', noRun: true, sql: `SELECT feature_name FROM sys.dm_db_persisted_sku_features;`, note: 'Проверка перед переносом на другую редакцию: пусто — перенос возможен. Например, базу с TDE на Express не поднять.' },
      { h: 'Моя редакция', sql: `SELECT SERVERPROPERTY('Edition') AS Edition, SERVERPROPERTY('EngineEdition') AS EngineEdition;` }],
    tips: ['Программа написана на Developer, а работать будет на Standard? Проверьте на Standard: возможности Enterprise включатся молча, а на рабочем сервере их не окажется.'],
    see: ['versions', 'installation', 'availability-groups', 'tde'], lesson: 'm28l3', page: 'sql-server/editions-and-components-of-sql-server-2022' });

  A({ id: 'system-databases', title: 'Системные базы: master, model, msdb, tempdb', aka: ['зачем нужна msdb', 'что в master', 'model', 'Resource', 'служебные базы'],
    short: 'Четыре базы, без которых сервер не живёт, и что хранится в каждой',
    syntax: "SELECT name, database_id FROM sys.databases WHERE database_id <= 4",
    params: [
      ['master', 'логины, настройки, список баз, связанные серверы. Повреждена — сервер не запустится'],
      ['model', 'образец: новая база — её копия. Поменяли здесь модель восстановления — изменится у всех будущих баз'],
      ['msdb', 'задания Agent, история копий, почта, планы обслуживания'],
      ['tempdb', 'временные таблицы, сортировки, версии строк. Создаётся заново при каждом запуске'],
      ['Resource', 'скрытая, только для чтения: текст системных процедур']
    ],
    examples: [
      { h: 'Новая база наследует model', write: true, sql: `ALTER DATABASE model SET RECOVERY SIMPLE;
CREATE DATABASE Proba;
SELECT name, recovery_model_desc FROM sys.databases WHERE name IN (N'model', N'Proba');
ALTER DATABASE model SET RECOVERY FULL;
DROP DATABASE Proba;` },
      { h: 'Сколько места они занимают', sql: `SELECT DB_NAME(database_id) AS Db, SUM(size) / 128 AS SizeMB
FROM sys.master_files
WHERE database_id <= 4
GROUP BY database_id
ORDER BY database_id;`, note: 'msdb в десятки гигабайт — не чистят историю копий и писем.' }
    ],
    tips: ['Не создавайте свои таблицы в <code>master</code>. Чаще всего это случайность: забыли <code>USE</code>.', 'Копируйте <code>master</code> и <code>msdb</code> наравне с рабочими базами.'],
    see: ['backup-system-databases', 'tempdb-setup', 'create-database', 'sys-databases'], lesson: 'm28l1', page: RD + 'system-databases' });

  A({ id: 'files-and-filegroups', title: 'Файлы и файловые группы', aka: ['mdf ndf ldf', 'filegroup', 'PRIMARY', 'разложить базу по дискам', 'READ_ONLY группа', 'страница 8 КБ'],
    short: 'Из чего состоит база на диске и зачем делить её на группы файлов',
    syntax: `.mdf — основной файл данных (один)
.ndf — дополнительные файлы данных (сколько нужно)
.ldf — журнал транзакций

ALTER DATABASE база ADD FILEGROUP группа
ALTER DATABASE база ADD FILE (NAME = …, FILENAME = '…') TO FILEGROUP группа
CREATE TABLE t (…) ON группа`,
    params: [
      ['Страница', '8 КБ: наименьшая единица чтения. Восемь страниц подряд — экстент'],
      ['PRIMARY', 'группа по умолчанию, в ней системные таблицы'],
      ['несколько файлов в группе', 'заполняются поровну, пропорционально свободному месту'],
      ['READ_ONLY', 'закрыть группу для записи: старый архив копируют один раз'],
      ['журнал', 'в группы не входит, пишется последовательно. Второй файл журнала скорости не добавляет']
    ],
    examples: [
      { h: 'Архив на отдельном диске', write: true, sql: `ALTER DATABASE Bank ADD FILEGROUP Arhiv;
ALTER DATABASE Bank ADD FILE (NAME = Bank_arh, FILENAME = 'E:\\SQL\\Data\\Bank_arh.ndf',
    SIZE = 512MB, FILEGROWTH = 128MB) TO FILEGROUP Arhiv;
GO
CREATE TABLE dbo.Transactions2025 (TransactionID int NOT NULL PRIMARY KEY, TransDate datetime2 NOT NULL, Amount decimal(18, 2) NOT NULL) ON Arhiv;

SELECT g.name AS FileGroup, f.name AS FileName, f.physical_name, f.size / 128 AS SizeMB
FROM sys.filegroups g JOIN sys.database_files f ON f.data_space_id = g.data_space_id;` },
      { h: 'Что где лежит', write: true, setup: `ALTER DATABASE Bank ADD FILEGROUP Arhiv;
ALTER DATABASE Bank ADD FILE (NAME = Bank_arh, FILENAME = 'E:\\SQL\\Data\\Bank_arh.ndf') TO FILEGROUP Arhiv;
GO
CREATE TABLE dbo.Transactions2025 (TransactionID int NOT NULL PRIMARY KEY, Amount decimal(18, 2) NOT NULL) ON Arhiv;`, sql: `SELECT OBJECT_NAME(i.object_id) AS TableName, i.name AS IndexName, d.name AS FileGroup
FROM sys.indexes i
JOIN sys.data_spaces d ON d.data_space_id = i.data_space_id
JOIN sys.tables t ON t.object_id = i.object_id
ORDER BY FileGroup, TableName;` }
    ],
    tips: ['Главное разделение — данные и журнал на разных дисках. Остальное нужно большим базам.', 'Маленькой базе одного файла данных хватает.'],
    see: ['create-database', 'database-files-alter', 'partitioning', 'sys-database-files'], lesson: 'm28l2', page: RD + 'database-files-and-filegroups' });

  A({ id: 'create-database', order: 5, title: 'CREATE DATABASE', aka: ['создать базу', 'новая база', 'FILEGROWTH', 'LOG ON', 'где создать базу'],
    short: 'Создаёт базу: имя, файлы, размер, прирост, сортировка',
    syntax: `CREATE DATABASE имя
    [CONTAINMENT = PARTIAL]
    [ON PRIMARY (NAME = лог_имя, FILENAME = 'путь.mdf',
                 SIZE = 1GB, MAXSIZE = UNLIMITED, FILEGROWTH = 256MB)
        [, FILEGROUP группа (…)]
     LOG ON (NAME = лог_имя, FILENAME = 'путь.ldf', SIZE = 256MB, FILEGROWTH = 128MB)]
    [COLLATE сортировка]`,
    params: [
      ['SIZE', 'начальный размер. Задайте сразу на год вперёд: расширение файла — это пауза'],
      ['FILEGROWTH', 'прирост в мегабайтах, а не в процентах'],
      ['MAXSIZE', 'предел. Для журнала полезен: одна ошибка не съест весь диск'],
      ['COLLATE', 'сортировка базы. Для русского: <code>Cyrillic_General_CI_AS</code>'],
      ['без параметров', 'возьмёт всё из <code>model</code> и папок по умолчанию']
    ],
    examples: [
      { h: 'Коротко', write: true, sql: `CREATE DATABASE Uchet;
GO
USE Uchet;
CREATE TABLE Notes (NoteID int IDENTITY PRIMARY KEY, Txt nvarchar(200));
SELECT name, recovery_model_desc, compatibility_level FROM sys.databases WHERE name = N'Uchet';` },
      { h: 'Как для рабочего сервера', write: true, sql: `CREATE DATABASE Sklad
ON PRIMARY (NAME = Sklad, FILENAME = 'D:\\SQL\\Data\\Sklad.mdf', SIZE = 1GB, FILEGROWTH = 256MB)
LOG ON (NAME = Sklad_log, FILENAME = 'E:\\SQL\\Log\\Sklad.ldf', SIZE = 256MB, FILEGROWTH = 128MB, MAXSIZE = 20GB)
COLLATE Cyrillic_General_CI_AS;
GO
ALTER DATABASE Sklad SET RECOVERY FULL;
SELECT name, physical_name, size / 128 AS SizeMB, growth / 128 AS GrowthMB
FROM sys.master_files WHERE database_id = DB_ID(N'Sklad');` },
      { h: 'Такая уже есть', write: true, expectError: true, sql: 'CREATE DATABASE Bank;' }
    ],
    tips: ['Сразу после создания: модель восстановления, владелец (<code>ALTER AUTHORIZATION ON DATABASE::имя TO sa</code>), первая полная копия.', 'Право: <code>CREATE ANY DATABASE</code> или роль <code>dbcreator</code>.'],
    see: ['alter-database', 'database-options', 'drop-database', 'files-and-filegroups', 'err-1801'], lesson: 'm28l2', page: TS + 'create-database-transact-sql' });

  A({ id: 'alter-database', title: 'ALTER DATABASE', aka: ['изменить базу', 'переименовать базу', 'SINGLE_USER', 'WITH ROLLBACK IMMEDIATE', 'перевести в монопольный режим', 'OFFLINE'],
    short: 'Меняет базу: имя, файлы, параметры, режим доступа',
    syntax: `ALTER DATABASE база MODIFY NAME = новое_имя
ALTER DATABASE база SET параметр [ON | OFF | значение]
    [WITH { ROLLBACK IMMEDIATE | ROLLBACK AFTER n SECONDS | NO_WAIT }]
ALTER DATABASE база { ADD | REMOVE | MODIFY } { FILE | FILEGROUP } …
ALTER DATABASE CURRENT SET …          -- текущая база`,
    params: [
      ['WITH ROLLBACK IMMEDIATE', 'отключить всех сразу, отменив их транзакции. Без этого команда будет ждать'],
      ['WITH NO_WAIT', 'не ждать: занята — сразу ошибка'],
      ['SINGLE_USER', 'в базе может быть один человек'],
      ['RESTRICTED_USER', 'только администраторы и <code>db_owner</code>'],
      ['OFFLINE', 'закрыть файлы: базу нельзя читать, зато файлы можно перенести']
    ],
    examples: [
      { h: 'Работы в базе: выгнать всех и вернуть', write: true, sql: `USE master;
ALTER DATABASE Shop SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
SELECT name, user_access_desc FROM sys.databases WHERE name = N'Shop';
ALTER DATABASE Shop SET MULTI_USER;` },
      { h: 'База занята', write: true, expectError: true, sql: `USE master;
ALTER DATABASE Shop SET SINGLE_USER WITH NO_WAIT;` },
      { h: 'Переименовать', write: true, setup: 'CREATE DATABASE Uchet;', sql: `ALTER DATABASE Uchet MODIFY NAME = Buhgalteria;
SELECT name, physical_name FROM sys.master_files WHERE database_id = DB_ID(N'Buhgalteria');`, note: 'Меняется только имя базы. Файлы на диске остаются с прежними именами.' }
    ],
    tips: ['Перевели в <code>SINGLE_USER</code> и потеряли соединение — единственное место может занять программа. Держите окно открытым и верните <code>MULTI_USER</code> сразу.'],
    see: ['database-options', 'database-files-alter', 'kill', 'err-3702'], lesson: 'm28l2', page: TS + 'alter-database-transact-sql' });

  A({ id: 'database-options', title: 'Параметры базы: ALTER DATABASE … SET', aka: ['настройки базы', 'AUTO_CLOSE', 'READ_COMMITTED_SNAPSHOT', 'PAGE_VERIFY', 'AUTO_UPDATE_STATISTICS', 'READ_ONLY'],
    short: 'Таблица главных параметров: что делают и как их ставить',
    syntax: 'ALTER DATABASE база SET параметр { ON | OFF }',
    params: [
      ['RECOVERY', '<code>FULL</code> — рабочая база с копиями журнала, <code>SIMPLE</code> — тестовая и отчётная'],
      ['PAGE_VERIFY CHECKSUM', 'контрольная сумма страниц. <b>Всегда CHECKSUM</b>. У баз, пришедших со старых серверов, бывает <code>NONE</code>'],
      ['AUTO_SHRINK', '<b>OFF</b>. Всегда'],
      ['AUTO_CLOSE', '<b>OFF</b>. На Express у новых баз может быть <code>ON</code>: база закрывается после последнего пользователя и долго открывается'],
      ['AUTO_CREATE_STATISTICS, AUTO_UPDATE_STATISTICS', '<b>ON</b>'],
      ['READ_COMMITTED_SNAPSHOT', '<code>ON</code> — читатели не ждут пишущих. Хороший выбор для новых баз; нагружает tempdb'],
      ['ALLOW_SNAPSHOT_ISOLATION', 'разрешить уровень <code>SNAPSHOT</code>'],
      ['COMPATIBILITY_LEVEL', 'поведение какой версии. После обновления сервера поднимают отдельно'],
      ['QUERY_STORE', '<b>ON</b>: история запросов. С SQL Server 2022 включено у новых баз'],
      ['READ_ONLY', 'только чтение: архив'],
      ['TARGET_RECOVERY_TIME', '60 секунд: ровнее нагрузка на диск. По умолчанию у новых баз с 2016'],
      ['ACCELERATED_DATABASE_RECOVERY', 'быстрый откат и запуск. С SQL Server 2019'],
      ['DELAYED_DURABILITY', 'не ждать записи журнала: быстрее, но при сбое потеряются последние транзакции'],
      ['TRUSTWORTHY', '<b>OFF</b>: дыра в безопасности']
    ],
    examples: [
      { h: 'Проверить все базы разом', write: true, setup: 'ALTER DATABASE Cargo SET AUTO_CLOSE ON;', sql: `SELECT name, page_verify_option_desc AS PageVerify, is_auto_shrink_on AS Shrink, is_auto_close_on AS AutoClose,
    is_auto_update_stats_on AS AutoStats, is_read_committed_snapshot_on AS RCSI, is_query_store_on AS QS
FROM sys.databases
WHERE database_id > 4
ORDER BY name;` },
      { h: 'Привести базу в порядок', write: true, sql: `ALTER DATABASE Cargo SET AUTO_CLOSE OFF;
ALTER DATABASE Cargo SET PAGE_VERIFY CHECKSUM;
ALTER DATABASE Cargo SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;
ALTER DATABASE Cargo SET QUERY_STORE = ON;
SELECT is_read_committed_snapshot_on, is_query_store_on FROM sys.databases WHERE name = N'Cargo';` },
      { h: 'Архив только для чтения', write: true, expectError: true, sql: `ALTER DATABASE Cargo SET READ_ONLY WITH ROLLBACK IMMEDIATE;
UPDATE Cargo.dbo.Customers SET Phone = NULL;` }
    ],
    see: ['alter-database', 'recovery-models', 'compatibility-level', 'read-committed-snapshot', 'shrink-warning', 'sys-databases'], lesson: 'm28l2', page: TS + 'alter-database-transact-sql-set-options' });

  A({ id: 'database-files-alter', title: 'ALTER DATABASE … FILE: добавить, увеличить, перенести', aka: ['увеличить файл базы', 'изменить прирост', 'перенести файлы на другой диск', 'удалить файл базы', 'MODIFY FILE'],
    short: 'Меняет файлы базы: размер, прирост, место на диске',
    syntax: `ALTER DATABASE база ADD FILE (NAME = …, FILENAME = '…', SIZE = …) [TO FILEGROUP …]
ALTER DATABASE база ADD LOG FILE (…)
ALTER DATABASE база MODIFY FILE (NAME = лог_имя, SIZE = … | FILEGROWTH = … | MAXSIZE = … | FILENAME = '…')
ALTER DATABASE база REMOVE FILE лог_имя      -- файл должен быть пуст`,
    params: [
      ['SIZE', 'в <code>MODIFY FILE</code> только больше текущего. Уменьшает <code>DBCC SHRINKFILE</code>'],
      ['FILENAME', 'новое место заработает после закрытия и открытия базы'],
      ['менять за раз', 'одно свойство: размер — одной командой, прирост — другой']
    ],
    body: '<p>Быстрое расширение файлов данных даёт «мгновенная инициализация файлов»: право Windows «Выполнение задач по обслуживанию томов» для службы SQL Server. Проверить: столбец <code>instant_file_initialization_enabled</code> в <code>sys.dm_server_services</code>.</p>',
    examples: [
      { h: 'Разумный прирост и запас места', write: true, sql: `ALTER DATABASE Bank MODIFY FILE (NAME = Bank, SIZE = 512MB);
ALTER DATABASE Bank MODIFY FILE (NAME = Bank, FILEGROWTH = 128MB);
SELECT name, size / 128 AS SizeMB, growth / 128 AS GrowthMB FROM sys.database_files;` },
      { h: 'Перенести файлы на другой диск', write: true, sql: `USE master;
ALTER DATABASE Cargo MODIFY FILE (NAME = Cargo, FILENAME = 'D:\\SQL\\Data\\Cargo.mdf');
ALTER DATABASE Cargo SET OFFLINE WITH ROLLBACK IMMEDIATE;
-- здесь файл копируют средствами Windows
ALTER DATABASE Cargo SET ONLINE;
SELECT name, physical_name FROM sys.master_files WHERE database_id = DB_ID(N'Cargo');`, note: 'На сервере после копирования проверьте права службы на новый файл.' }
    ],
    see: ['files-and-filegroups', 'dbcc-shrinkfile', 'disk-full', 'attach-detach'], lesson: 'm28l2', page: TS + 'alter-database-transact-sql-file-and-filegroup-options' });

  A({ id: 'drop-database', title: 'DROP DATABASE', aka: ['удалить базу', 'база используется', 'ошибка 3702'],
    short: 'Удаляет базу вместе с файлами. Отменить нельзя',
    syntax: 'DROP DATABASE [IF EXISTS] база [, …]',
    params: [
      ['IF EXISTS', 'нет базы — не ошибка. С SQL Server 2016'],
      ['кто-то подключён', 'ошибка 3702. Сначала <code>SET SINGLE_USER WITH ROLLBACK IMMEDIATE</code>'],
      ['OFFLINE', 'у закрытой базы файлы на диске останутся: их удаляют руками']
    ],
    examples: [
      { h: 'Удалить наверняка', write: true, setup: 'CREATE DATABASE Uchet_old;', sql: `USE master;
BACKUP DATABASE Uchet_old TO DISK = 'C:\\SQL\\Backup\\Uchet_old_last.bak' WITH COPY_ONLY, INIT;
ALTER DATABASE Uchet_old SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
DROP DATABASE Uchet_old;
SELECT DB_ID(N'Uchet_old') AS Gone;` },
      { h: 'Стою в ней сам', write: true, expectError: true, sql: `USE Bank;
DROP DATABASE Bank;` }
    ],
    tips: ['Перед удалением переведите базу в <code>OFFLINE</code> на пару недель. Если никто не хватился — удаляйте.'],
    see: ['alter-database', 'create-database', 'err-3702', 'attach-detach'], lesson: 'm28l2', page: TS + 'drop-database-transact-sql' });

  A({ id: 'attach-detach', title: 'Отсоединить и присоединить базу', aka: ['sp_detach_db', 'FOR ATTACH', 'присоединить mdf', 'перенести файлами', 'attach'],
    short: 'Забрать файлы базы с сервера и подключить их на том же или другом',
    syntax: `EXEC sp_detach_db 'база'
CREATE DATABASE база ON (FILENAME = 'путь.mdf'), (FILENAME = 'путь.ldf') FOR ATTACH`,
    params: [
      ['sp_detach_db', 'убрать базу из списка сервера. Файлы остаются на диске'],
      ['FOR ATTACH', 'подключить по файлам'],
      ['версии', 'на более новый сервер можно, обратно — никогда: файлы обновятся']
    ],
    body: '<p>Для переноса лучше копия и восстановление: исходная база при этом продолжает работать, и есть куда вернуться. Отсоединение — для своих тестовых баз.</p>',
    examples: [
      { h: 'Туда и обратно', write: true, sql: `USE master;
EXEC sp_detach_db 'Sewing';
SELECT DB_ID(N'Sewing') AS NotHere;
CREATE DATABASE Sewing ON (FILENAME = 'C:\\SQL\\Data\\Sewing.mdf'), (FILENAME = 'C:\\SQL\\Data\\Sewing_log.ldf') FOR ATTACH;
SELECT name, state_desc FROM sys.databases WHERE name = N'Sewing';` },
      { h: 'Сначала узнать, какие файлы у базы', sql: `SELECT DB_NAME(database_id) AS Db, name, physical_name
FROM sys.master_files
WHERE database_id = DB_ID(N'Sewing');`, note: 'После отсоединения спросить будет не у кого: запишите пути заранее.' }
    ],
    tips: ['Базы из непроверенных источников не присоединяйте на рабочем сервере: внутри могут быть триггеры и процедуры с чужим кодом.', 'Базу в состоянии <code>SUSPECT</code> не отсоединяйте: обратно может не подключиться.'],
    see: ['move-database', 'restore-database', 'database-files-alter', 'corruption'], lesson: 'm28l2', page: RD + 'database-detach-and-attach-sql-server' });

  A({ id: 'compatibility-level', title: 'Уровень совместимости', aka: ['COMPATIBILITY_LEVEL', 'после обновления сервера стало медленно', 'не работает STRING_SPLIT', '130 140 150 160 170'],
    short: 'Каким правилам и какому оптимизатору следует база на новом сервере',
    syntax: 'ALTER DATABASE база SET COMPATIBILITY_LEVEL = { 100 | 110 | 120 | 130 | 140 | 150 | 160 | 170 }',
    params: [
      ['110 → 120', 'новая модель оценки числа строк (2014)'],
      ['130', '<code>STRING_SPLIT</code>, <code>OPENJSON</code>, частое обновление статистики (2016)'],
      ['140', 'адаптивные соединения в пакетном режиме (2017)'],
      ['150', 'встраивание скалярных функций, пакетный режим для обычных таблиц (2019)'],
      ['160', 'несколько планов для разных параметров (2022)'],
      ['170', 'регулярные выражения <code>REGEXP_LIKE</code> (2025)']
    ],
    body: `<p>После переноса на новый сервер база остаётся на прежнем уровне. Это нарочно: сначала переезд, потом новый оптимизатор.</p>
<ol><li>Перенесли базу, уровень не трогаем.</li><li>Включили Query Store на неделю-другую.</li><li>Подняли уровень.</li><li>Какой-то запрос стал медленнее — в Query Store закрепили прежний план и разбираемся спокойно.</li></ol>`,
    examples: [
      { h: 'Базы, отставшие от сервера', write: true, setup: 'ALTER DATABASE Shop SET COMPATIBILITY_LEVEL = 120;', sql: `SELECT d.name, d.compatibility_level, m.compatibility_level AS ServerLevel
FROM sys.databases d
CROSS JOIN (SELECT compatibility_level FROM sys.databases WHERE name = N'master') m
WHERE d.compatibility_level < m.compatibility_level;

ALTER DATABASE Shop SET COMPATIBILITY_LEVEL = 160;
SELECT name, compatibility_level FROM sys.databases WHERE name = N'Shop';` }
    ],
    tips: ['Уровень не вернёт старую версию целиком: удалённые возможности не появятся.'],
    see: ['versions', 'upgrade', 'query-store-admin', 'string-split', 'scoped-configuration'], lesson: 'm28l2', page: TS + 'alter-database-transact-sql-compatibility-level' });

  A({ id: 'scoped-configuration', title: 'ALTER DATABASE SCOPED CONFIGURATION', aka: ['настройки базы вместо сервера', 'MAXDOP для базы', 'LEGACY_CARDINALITY_ESTIMATION', 'PARAMETER_SNIFFING', 'IDENTITY_CACHE'],
    short: 'Настройки оптимизатора для одной базы, а не для всего сервера',
    syntax: `ALTER DATABASE SCOPED CONFIGURATION SET параметр = значение
ALTER DATABASE SCOPED CONFIGURATION CLEAR PROCEDURE_CACHE`,
    params: [
      ['MAXDOP', 'число процессоров на запрос в этой базе'],
      ['LEGACY_CARDINALITY_ESTIMATION', 'старая модель оценки строк, не меняя уровень совместимости'],
      ['PARAMETER_SNIFFING', 'подбирать ли план под первые параметры'],
      ['QUERY_OPTIMIZER_HOTFIXES', 'исправления оптимизатора (вместо флага 4199)'],
      ['IDENTITY_CACHE', '<code>OFF</code> — меньше дырок в номерах после сбоя. С SQL Server 2017']
    ],
    examples: [
      { h: 'Отчётной базе — меньше процессоров', write: true, sql: `ALTER DATABASE SCOPED CONFIGURATION SET MAXDOP = 2;
SELECT name, value, is_value_default
FROM sys.database_scoped_configurations
WHERE is_value_default = 0;` },
      { h: 'Посмотреть и вернуть как было', write: true, setup: 'ALTER DATABASE SCOPED CONFIGURATION SET LEGACY_CARDINALITY_ESTIMATION = ON;', sql: `SELECT name, value FROM sys.database_scoped_configurations WHERE is_value_default = 0;
ALTER DATABASE SCOPED CONFIGURATION SET LEGACY_CARDINALITY_ESTIMATION = OFF;
SELECT COUNT(*) AS Changed FROM sys.database_scoped_configurations WHERE is_value_default = 0;` }
    ],
    see: ['maxdop', 'compatibility-level', 'trace-flags', 'parameter-sniffing'], lesson: 'm28l3', since: '2016', page: TS + 'alter-database-scoped-configuration-transact-sql' });
})();
