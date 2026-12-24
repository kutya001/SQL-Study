/* Справочник, раздел «Резервные копии»: BACKUP, RESTORE, модели восстановления, сценарии.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js backup */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/', BR = 'relational-databases/backup-restore/', TS = 't-sql/statements/';
  function A(d) { d.cat = 'backup'; d.link = L + d.page; delete d.page; DOCS.add(d); }

  A({ id: 'recovery-models', order: 1, title: 'Модели восстановления: FULL, SIMPLE, BULK_LOGGED', aka: ['recovery model', 'полная или простая модель', 'почему растёт журнал', 'SET RECOVERY'],
    short: 'Решают, можно ли вернуться на любую минуту и кто чистит журнал транзакций',
    syntax: 'ALTER DATABASE база SET RECOVERY { FULL | SIMPLE | BULK_LOGGED }\n\nSELECT name, recovery_model_desc FROM sys.databases',
    params: [
      ['FULL', 'журнал хранит всё до копии журнала. Можно вернуться на любую минуту. <b>Обязательны копии журнала</b>, иначе он займёт весь диск'],
      ['SIMPLE', 'сервер сам освобождает журнал после контрольной точки. Вернуться можно только на момент полной или разностной копии'],
      ['BULK_LOGGED', 'как FULL, но массовые загрузки пишутся в журнал коротко. Если такая загрузка попала в копию журнала, на минуту внутри этой копии не вернуться']
    ],
    body: `<p>Вопрос, который всё решает: <b>сколько работы не жалко потерять?</b> Если «ни минуты» — FULL и копии журнала каждые 10–15 минут. Если «вчерашнего вечера хватит» — SIMPLE и ночная копия.</p>
<p>После перехода с SIMPLE на FULL цепочка начинается не сразу: сначала нужна полная или разностная копия. До неё копия журнала даст ошибку 4214.</p>`,
    examples: [
      { h: 'Какие модели у баз', sql: `SELECT name, recovery_model_desc, log_reuse_wait_desc
FROM sys.databases
ORDER BY database_id;` },
      { h: 'FULL без полной копии — ещё не FULL', write: true, expectError: true, sql: `ALTER DATABASE Bank SET RECOVERY SIMPLE;
ALTER DATABASE Bank SET RECOVERY FULL;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\Bank_log.trn';` }
    ],
    tips: ['Модель FULL «на всякий случай», но без копий журнала — худший выбор: журнал растёт, а пользы нет.', 'Новая база берёт модель у <code>model</code>. На учебных и тестовых базах ставьте SIMPLE.'],
    see: ['backup-log', 'backup-database', 'log-full', 'backup-plan', 'err-4214'], lesson: 'm30l1', page: BR + 'recovery-models-sql-server' });

  A({ id: 'backup-database', order: 2, title: 'BACKUP DATABASE', aka: ['сделать резервную копию', 'бэкап', 'полная копия', 'сохранить базу', '.bak'],
    short: 'Делает полную копию базы; база при этом работает',
    syntax: `BACKUP DATABASE база
    TO DISK = 'путь.bak' [, DISK = 'путь2.bak' …]
    [WITH [DIFFERENTIAL] [, COPY_ONLY] [, INIT | NOINIT] [, FORMAT]
          [, COMPRESSION] [, CHECKSUM] [, STATS = 10]
          [, NAME = N'…'] [, DESCRIPTION = N'…']]`,
    params: [
      ['TO DISK', 'путь <b>на сервере</b>, а не на вашем компьютере. Сетевая папка: <code>\\\\srv\\backup\\…</code>; доступ нужен учётной записи службы SQL Server'],
      ['INIT', 'переписать файл. По умолчанию <code>NOINIT</code>: копия <b>дописывается</b> в конец, и файл растёт'],
      ['COMPRESSION', 'сжать'],
      ['CHECKSUM', 'проверять страницы при чтении и записать контрольную сумму копии'],
      ['COPY_ONLY', 'копия «для себя», которая не сбивает расписание'],
      ['STATS = 10', 'печатать ход каждые 10%']
    ],
    body: '<p>В копию попадают все данные и часть журнала, нужная, чтобы база была целой на момент <b>окончания</b> копирования. Людей отключать не надо.</p><p>Полная копия <b>не</b> освобождает журнал транзакций. Для этого есть <code>BACKUP LOG</code>.</p>',
    examples: [
      { h: 'Обычная полная копия', write: true, sql: `BACKUP DATABASE Bank
TO DISK = 'C:\\SQL\\Backup\\Bank_full.bak'
WITH INIT, COMPRESSION, CHECKSUM, STATS = 25, NAME = N'Bank: полная';` },
      { h: 'Имя файла с датой', write: true, sql: `DECLARE @file nvarchar(260) =
    N'C:\\SQL\\Backup\\Bank_' + CONVERT(char(8), GETDATE(), 112) + N'.bak';
BACKUP DATABASE Bank TO DISK = @file WITH INIT, COMPRESSION, CHECKSUM;

SELECT TOP (1) b.database_name, b.type, f.physical_device_name
FROM msdb.dbo.backupset b
JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = b.media_set_id
ORDER BY b.backup_set_id DESC;` },
      { h: 'Папки нет — копии нет', write: true, expectError: true, sql: `BACKUP DATABASE Bank TO DISK = 'Z:\\Backup\\Bank.bak';` }
    ],
    tips: ['Одна копия — один файл. Десять копий, дописанных в один файл, потеряются вместе с ним.', 'Копия на том же диске, что и база, не спасёт от поломки диска.', 'Право: роль <code>db_backupoperator</code>, <code>db_owner</code> или <code>sysadmin</code>.'],
    see: ['backup-log', 'differential-backup', 'restore-database', 'restore-verifyonly', 'backup-plan', 'err-3201'], lesson: 'm30l1', page: TS + 'backup-transact-sql' });

  A({ id: 'backup-log', order: 3, title: 'BACKUP LOG', aka: ['копия журнала', 'резервная копия журнала транзакций', '.trn', 'очистить журнал', 'усечение журнала'],
    short: 'Сохраняет журнал транзакций и освобождает в нём место',
    syntax: `BACKUP LOG база TO DISK = 'путь.trn'
    [WITH INIT [, COMPRESSION] [, CHECKSUM]
          [, NORECOVERY] [, NO_TRUNCATE] [, COPY_ONLY]]`,
    params: [
      ['условие 1', 'модель FULL или BULK_LOGGED. При SIMPLE — ошибка 4208'],
      ['условие 2', 'раньше была хотя бы одна полная копия, иначе 4214'],
      ['NORECOVERY', 'сохранить хвост и перевести базу в состояние восстановления — перед <code>RESTORE</code>'],
      ['NO_TRUNCATE', 'сохранить журнал повреждённой базы, ничего в нём не освобождая']
    ],
    body: '<p>Каждая копия журнала содержит всё с момента предыдущей. Вместе они образуют цепочку: потерялось одно звено — дальше него не восстановиться.</p><p>Место освобождается <b>внутри</b> файла журнала, сам файл не уменьшается. И не нужно: завтра он понадобится снова.</p>',
    examples: [
      { h: 'Полная копия, работа, копия журнала', write: true, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
UPDATE dbo.Transactions SET Description = Description + N' ';
SELECT used_log_space_in_percent AS BeforeBackup FROM sys.dm_db_log_space_usage;

BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\Bank_1000.trn' WITH INIT;
SELECT used_log_space_in_percent AS AfterBackup FROM sys.dm_db_log_space_usage;` },
      { h: 'При модели SIMPLE нельзя', write: true, expectError: true, sql: `ALTER DATABASE Bank SET RECOVERY SIMPLE;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\Bank.trn';` }
    ],
    tips: ['Промежуток между копиями журнала — это и есть потеря при аварии. Раз в час — до часа работы.', 'Копия журнала маленькая и быстрая. Делать её каждые 15 минут дешевле, чем раз в сутки.'],
    see: ['recovery-models', 'restore-log', 'tail-log', 'stopat', 'log-full', 'dbcc-sqlperf'], lesson: 'm30l1', page: BR + 'transaction-log-backups-sql-server' });

  A({ id: 'differential-backup', order: 4, title: 'Разностная копия: WITH DIFFERENTIAL', aka: ['дифференциальная копия', 'differential backup', 'копия изменений', 'быстрая копия'],
    short: 'Копирует только то, что изменилось после последней полной копии',
    syntax: "BACKUP DATABASE база TO DISK = 'путь_diff.bak'\n    WITH DIFFERENTIAL [, INIT, COMPRESSION, CHECKSUM]",
    params: [
      ['база копии', 'последняя обычная полная копия. Копия с <code>COPY_ONLY</code> базой не считается'],
      ['размер', 'растёт день ото дня: каждая разностная содержит <b>все</b> изменения после полной, а не после вчерашней'],
      ['восстановление', 'полная + <b>одна последняя</b> разностная + журналы после неё']
    ],
    body: '<p>Обычное расписание: полная копия в воскресенье, разностная каждую ночь, журнал каждые 15 минут. В четверг для восстановления понадобятся три вида файлов, а не сто копий журнала.</p>',
    examples: [
      { h: 'Сравнить размеры', write: true, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;
UPDATE dbo.Clients SET City = N'Ош' WHERE ClientID <= 5;
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_diff.bak' WITH DIFFERENTIAL, INIT;

SELECT CASE type WHEN 'D' THEN N'полная' WHEN 'I' THEN N'разностная' ELSE N'журнал' END AS Kind,
    CAST(backup_size / 1048576.0 AS decimal(8, 2)) AS SizeMB
FROM msdb.dbo.backupset
ORDER BY backup_set_id;` },
      { h: 'Без полной копии нельзя', write: true, expectError: true, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_diff.bak' WITH DIFFERENTIAL;` }
    ],
    tips: ['Кто-то сделал «быстренько копию для себя» без <code>COPY_ONLY</code> — и ваши разностные копии теперь считаются от неё. Файл он удалил — восстановиться не из чего.'],
    see: ['backup-database', 'copy-only', 'restore-database', 'backup-plan'], lesson: 'm30l1', page: BR + 'differential-backups-sql-server' });

  A({ id: 'copy-only', title: 'COPY_ONLY', aka: ['копия для разработчиков', 'копия вне расписания', 'не сбить цепочку копий'],
    short: 'Копия вне расписания: не мешает разностным копиям и цепочке журналов',
    syntax: "BACKUP DATABASE база TO DISK = 'путь.bak' WITH COPY_ONLY\nBACKUP LOG база TO DISK = 'путь.trn' WITH COPY_ONLY",
    params: [
      ['полная копия', 'не становится базой для разностных'],
      ['копия журнала', 'не освобождает журнал и не входит в цепочку']
    ],
    examples: [
      { h: 'Разностная копия не заметила чужую полную', write: true, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\dlya_testa.bak' WITH COPY_ONLY, INIT;
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_diff.bak' WITH DIFFERENTIAL, INIT;

SELECT f.physical_device_name, b.type, b.is_copy_only,
    IIF(b.differential_base_lsn = (SELECT TOP (1) first_lsn FROM msdb.dbo.backupset WHERE is_copy_only = 0 AND type = 'D' ORDER BY backup_set_id),
        N'от плановой полной', N'') AS Base
FROM msdb.dbo.backupset b
JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = b.media_set_id
ORDER BY b.backup_set_id;` },
      { h: 'Без COPY_ONLY всё иначе', write: true, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\dlya_testa.bak' WITH INIT;              -- забыли COPY_ONLY
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_diff.bak' WITH DIFFERENTIAL, INIT;

SELECT f.physical_device_name AS DiffIsBasedOn
FROM msdb.dbo.backupset d
JOIN msdb.dbo.backupset b ON b.first_lsn = d.differential_base_lsn AND b.type = 'D'
JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = b.media_set_id
WHERE d.type = 'I';`, note: 'Плановая разностная копия теперь опирается на файл, который завтра удалят.' }
    ],
    tips: ['Просят копию «посмотреть» — всегда с <code>COPY_ONLY</code>.'],
    see: ['differential-backup', 'backup-database', 'scenario-test-copy'], lesson: 'm30l1', page: BR + 'copy-only-backups-sql-server' });

  A({ id: 'backup-compression-checksum', title: 'COMPRESSION и CHECKSUM', aka: ['сжать копию', 'контрольная сумма копии', 'compressed_backup_size', 'ZSTD', 'проверить страницы при копировании'],
    short: 'Сжимает копию и проверяет страницы, пока копирует',
    syntax: `BACKUP DATABASE база TO DISK = '…' WITH COMPRESSION, CHECKSUM
BACKUP DATABASE база TO DISK = '…' WITH COMPRESSION (ALGORITHM = ZSTD)   -- SQL Server 2025

-- включить для всех копий сервера
EXEC sp_configure 'backup compression default', 1; RECONFIGURE;
EXEC sp_configure 'backup checksum default', 1; RECONFIGURE;`,
    params: [
      ['COMPRESSION', 'файл обычно в несколько раз меньше и пишется быстрее, но занимает процессор. Редакции Standard и Enterprise; восстановить сжатую копию можно на любой'],
      ['CHECKSUM', 'при копировании сверяет контрольные суммы страниц. Нашёл испорченную — копирование остановится с ошибкой, и вы узнаете об этом сегодня, а не в день аварии'],
      ['ALGORITHM = ZSTD', 'новый алгоритм: быстрее и плотнее. С SQL Server 2025']
    ],
    examples: [
      { h: 'Во сколько раз сжалось', write: true, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_plain.bak' WITH INIT, NO_COMPRESSION;
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_zip.bak' WITH INIT, COMPRESSION, CHECKSUM;

SELECT backup_size / 1024 AS SizeKB, compressed_backup_size / 1024 AS OnDiskKB,
    CAST(backup_size / compressed_backup_size AS decimal(4, 1)) AS Ratio, has_backup_checksums
FROM msdb.dbo.backupset
ORDER BY backup_set_id;` },
      { h: 'Включить по умолчанию', write: true, sql: `EXEC sp_configure 'backup compression default', 1;
EXEC sp_configure 'backup checksum default', 1;
RECONFIGURE;
SELECT name, value_in_use FROM sys.configurations WHERE name LIKE 'backup c%default';` }
    ],
    tips: ['Почти не сжимается? Скорее всего, внутри уже сжатые картинки или файлы.'],
    see: ['backup-database', 'restore-verifyonly', 'sp-configure', 'dbcc-checkdb'], lesson: 'm30l1', page: BR + 'backup-compression-sql-server' });

  A({ id: 'backup-files', title: 'INIT, FORMAT, несколько файлов, устройства', aka: ['файл копии растёт', 'NOINIT', 'разделить копию на части', 'sp_addumpdevice', 'FILE = 2', 'набор носителей'],
    short: 'Переписывать файл или дописывать; как разложить копию по нескольким файлам',
    syntax: `WITH NOINIT                 -- дописать в конец файла (по умолчанию)
WITH INIT                   -- переписать копии в файле
WITH FORMAT                 -- начать файл заново, забыв прежний набор

BACKUP DATABASE база TO DISK = 'a.bak', DISK = 'b.bak'      -- части одной копии, до 64
EXEC sp_addumpdevice 'disk', 'BankBackup', 'C:\\SQL\\Backup\\Bank.bak'   -- имя вместо пути`,
    params: [
      ['Position', 'номер копии внутри файла. Восстановить вторую: <code>WITH FILE = 2</code>'],
      ['несколько файлов', 'пишутся одновременно — быстрее. Но без любой части копия бесполезна'],
      ['MIRROR TO', 'вторая такая же копия на другом диске. Только Enterprise']
    ],
    examples: [
      { h: 'Две копии в одном файле', write: true, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT, NAME = N'утро';
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH NOINIT, NAME = N'вечер';
SELECT name, position, backup_finish_date FROM msdb.dbo.backupset ORDER BY backup_set_id;` },
      { h: 'Копия из двух частей', write: true, sql: `BACKUP DATABASE Bank
TO DISK = 'C:\\SQL\\Backup\\Bank_1of2.bak', DISK = 'D:\\Backup\\Bank_2of2.bak'
WITH FORMAT, INIT;
RESTORE VERIFYONLY FROM DISK = 'C:\\SQL\\Backup\\Bank_1of2.bak', DISK = 'D:\\Backup\\Bank_2of2.bak';` },
      { h: 'Одной части мало', write: true, expectError: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_1of2.bak', DISK = 'D:\\Backup\\Bank_2of2.bak' WITH FORMAT, INIT;`, sql: `RESTORE VERIFYONLY FROM DISK = 'C:\\SQL\\Backup\\Bank_1of2.bak';` }
    ],
    see: ['backup-database', 'restore-headeronly', 'err-3241'], lesson: 'm30l1', page: BR + 'media-sets-media-families-and-backup-sets-sql-server' });

  A({ id: 'backup-encryption', title: 'Шифрование копии: WITH ENCRYPTION', aka: ['зашифровать бэкап', 'пароль на копию', 'украли бэкап'],
    short: 'Шифрует файл копии сертификатом: без него копию не прочитать',
    syntax: `BACKUP DATABASE база TO DISK = '…'
    WITH ENCRYPTION (ALGORITHM = AES_256, SERVER CERTIFICATE = сертификат)`,
    params: [
      ['ALGORITHM', '<code>AES_128</code>, <code>AES_192</code>, <code>AES_256</code>'],
      ['SERVER CERTIFICATE', 'сертификат из <code>master</code>'],
      ['ограничения', 'с SQL Server 2014, редакции Standard и Enterprise. Дописать такую копию в старый файл нельзя']
    ],
    body: '<p>Копия — это вся база в одном файле, и носят её на дисках и в облако. Незашифрованный файл <code>.bak</code> прочитает любой, у кого есть SQL Server: пароля сервера он не спросит.</p>',
    examples: [
      { h: 'Зашифровать копию', write: true, setup: `USE master;
CREATE MASTER KEY ENCRYPTION BY PASSWORD = N'Tulpan-7-Ozero';
CREATE CERTIFICATE BackupCert WITH SUBJECT = N'Шифрование копий';
BACKUP CERTIFICATE BackupCert TO FILE = 'C:\\SQL\\Backup\\BackupCert.cer' WITH PRIVATE KEY (FILE = 'C:\\SQL\\Backup\\BackupCert.pvk', ENCRYPTION BY PASSWORD = N'Vishnya-15-Gora');`, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_secret.bak'
WITH FORMAT, INIT, COMPRESSION,
     ENCRYPTION (ALGORITHM = AES_256, SERVER CERTIFICATE = BackupCert);

SELECT database_name, key_algorithm, encryptor_type FROM msdb.dbo.backupset;` },
      { h: 'На сервере без сертификата', write: true, expectError: true, setup: `USE master;
CREATE MASTER KEY ENCRYPTION BY PASSWORD = N'Tulpan-7-Ozero';
CREATE CERTIFICATE BackupCert WITH SUBJECT = N'Шифрование копий';
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_secret.bak' WITH FORMAT, ENCRYPTION (ALGORITHM = AES_256, SERVER CERTIFICATE = BackupCert);
DROP CERTIFICATE BackupCert;`, sql: `RESTORE DATABASE Bank_new FROM DISK = 'C:\\SQL\\Backup\\Bank_secret.bak'
WITH MOVE 'Bank' TO 'C:\\SQL\\Data\\Bank_new.mdf', MOVE 'Bank_log' TO 'C:\\SQL\\Data\\Bank_new.ldf';` }
    ],
    tips: ['Сертификат с закрытым ключом сохраните в другом месте — не рядом с копиями. Без него копию не откроет никто, и вы тоже.', 'Сжимайте вместе с шифрованием: сервер сначала сжимает, потом шифрует.'],
    see: ['create-certificate', 'tde', 'backup-database', 'rule-3-2-1'], lesson: 'm30l3', since: '2014', page: BR + 'backup-encryption' });

  A({ id: 'backup-to-url', title: 'BACKUP TO URL — копия в облако', aka: ['бэкап в Azure', 'копия в S3', 'хранить копии вне офиса'],
    short: 'Пишет копию прямо в облачное хранилище Azure или S3',
    syntax: `CREATE CREDENTIAL [https://account.blob.core.windows.net/container]
    WITH IDENTITY = 'SHARED ACCESS SIGNATURE', SECRET = 'sv=…'
BACKUP DATABASE база TO URL = 'https://account.blob.core.windows.net/container/Bank.bak'
    WITH COMPRESSION, CHECKSUM`,
    params: [
      ['Azure Blob Storage', 'с SQL Server 2012 SP1 CU2'],
      ["URL = 's3://…'", 'хранилища, совместимые с S3. С SQL Server 2022'],
      ['CREDENTIAL', 'ключ доступа к хранилищу; имя должно совпадать с адресом контейнера']
    ],
    body: '<p>Самый простой способ держать копию вне здания. Скорость упирается в канал: копию в 500 ГБ через офисный интернет сутки не выгрузить и, что важнее, сутки не скачать обратно.</p>',
    examples: [{ h: 'Копия в Azure', noRun: true, sql: `CREATE CREDENTIAL [https://bankbackup.blob.core.windows.net/sql]
WITH IDENTITY = 'SHARED ACCESS SIGNATURE', SECRET = '<ключ без вопросительного знака в начале>';

BACKUP DATABASE Bank
TO URL = 'https://bankbackup.blob.core.windows.net/sql/Bank_20260315.bak'
WITH COMPRESSION, CHECKSUM, FORMAT, STATS = 5;` }],
    tips: ['Данные клиентов за границей — это ещё и вопрос закона. Уточните у юристов до первой копии, а не после, и шифруйте файл.'],
    see: ['backup-encryption', 'rule-3-2-1', 'backup-files'], lesson: 'm30l3', page: BR + 'sql-server-backup-to-url' });

  A({ id: 'restore-database', order: 6, title: 'RESTORE DATABASE', aka: ['восстановить базу', 'вернуть базу из копии', 'развернуть бэкап', 'WITH REPLACE', 'WITH RECOVERY'],
    short: 'Восстанавливает базу из полной и разностной копии',
    syntax: `RESTORE DATABASE база FROM DISK = 'путь.bak'
    [WITH [FILE = n,] [MOVE 'логическое_имя' TO 'путь', …]
          [REPLACE,] [RECOVERY | NORECOVERY | STANDBY = 'файл',]
          [STATS = 10]]

RESTORE DATABASE база WITH RECOVERY      -- открыть базу после NORECOVERY`,
    params: [
      ['RECOVERY', 'по умолчанию: закончить и открыть базу. После этого добавить ещё копии <b>нельзя</b>'],
      ['NORECOVERY', 'ждать следующую копию. База в состоянии <code>RESTORING</code>'],
      ['STANDBY', 'ждать следующую копию, но дать читать'],
      ['REPLACE', 'переписать существующую базу, даже если это другая база или не сохранён хвост журнала. Последняя страховка снята'],
      ['MOVE', 'положить файлы в другое место']
    ],
    body: '<p>Команду выполняют из <code>master</code>, и никто не должен быть подключён к базе (иначе ошибка 3101). Всё, что произошло после копии, исчезнет — поэтому сначала сохраняют хвост журнала.</p>',
    examples: [
      { h: 'Испортили — вернули', write: true, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT, CHECKSUM;
DELETE FROM Bank.dbo.CurrencyRates;
GO
USE master;
RESTORE DATABASE Bank FROM DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH REPLACE;
SELECT COUNT(*) AS Rates FROM Bank.dbo.CurrencyRates;` },
      { h: 'Полная и разностная', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;
UPDATE dbo.Clients SET City = N'Балыкчы' WHERE ClientID = 1;
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_diff.bak' WITH INIT, DIFFERENTIAL;`, sql: `USE master;
RESTORE DATABASE Bank FROM DISK = 'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE;
RESTORE DATABASE Bank FROM DISK = 'C:\\SQL\\Backup\\Bank_diff.bak' WITH RECOVERY;
SELECT City FROM Bank.dbo.Clients WHERE ClientID = 1;` },
      { h: 'Без REPLACE сервер напомнит о хвосте', write: true, expectError: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
UPDATE dbo.Clients SET City = N'Балыкчы' WHERE ClientID = 1;`, sql: `USE master;
RESTORE DATABASE Bank FROM DISK = 'C:\\SQL\\Backup\\Bank.bak';` }
    ],
    tips: ['Не уверены — восстановите рядом под другим именем и сравните. Рабочую базу перезаписывают последней.', 'Копию с новой версии на старую не восстановить: с 2022 на 2019 — нельзя, наоборот — можно.', 'После переноса на другой сервер проверьте потерянных пользователей.'],
    see: ['norecovery', 'restore-move', 'restore-log', 'tail-log', 'orphaned-users', 'err-3154', 'err-3013'], lesson: 'm30l2', page: TS + 'restore-statements-transact-sql' });

  A({ id: 'restore-log', order: 7, title: 'RESTORE LOG', aka: ['применить журнал', 'накатить копии журнала', 'цепочка журналов', 'LSN'],
    short: 'Применяет копии журнала по порядку к базе в состоянии RESTORING',
    syntax: "RESTORE LOG база FROM DISK = 'путь.trn'\n    WITH { NORECOVERY | RECOVERY } [, STOPAT = 'дата_время']",
    params: [
      ['порядок', 'строго по очереди, от копии, сделанной сразу после полной (или разностной), до последней'],
      ['пропустили одну', 'ошибка 4305: копия слишком новая'],
      ['взяли старую', 'ошибка 4326: копия слишком старая, её просто пропускают']
    ],
    examples: [
      { h: 'Полная и два журнала', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
UPDATE dbo.Clients SET City = N'Каинды' WHERE ClientID = 1;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\log1.trn' WITH INIT;
UPDATE dbo.Clients SET City = N'Балыкчы' WHERE ClientID = 1;
USE master;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\log2.trn' WITH INIT, NORECOVERY;`, sql: `USE master;
RESTORE DATABASE Bank FROM DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH NORECOVERY;
RESTORE LOG Bank FROM DISK = 'C:\\SQL\\Backup\\log1.trn' WITH NORECOVERY;
RESTORE LOG Bank FROM DISK = 'C:\\SQL\\Backup\\log2.trn' WITH RECOVERY;
SELECT City FROM Bank.dbo.Clients WHERE ClientID = 1;` },
      { h: 'Пропустили первый журнал', write: true, expectError: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
UPDATE dbo.Clients SET City = N'Каинды' WHERE ClientID = 1;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\log1.trn' WITH INIT;
UPDATE dbo.Clients SET City = N'Балыкчы' WHERE ClientID = 1;
USE master;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\log2.trn' WITH INIT, NORECOVERY;`, sql: `USE master;
RESTORE DATABASE Bank FROM DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH NORECOVERY;
RESTORE LOG Bank FROM DISK = 'C:\\SQL\\Backup\\log2.trn' WITH NORECOVERY;` }
    ],
    tips: ['Порядок и имена файлов возьмите из <code>msdb.dbo.backupset</code> по столбцам <code>first_lsn</code> и <code>last_lsn</code>: последний номер одной копии равен первому номеру следующей.'],
    see: ['backup-log', 'norecovery', 'stopat', 'backup-history', 'err-4305'], lesson: 'm30l2', page: BR + 'apply-transaction-log-backups-sql-server' });

  A({ id: 'norecovery', title: 'RECOVERY, NORECOVERY, STANDBY', aka: ['база в состоянии RESTORING', 'Восстановление…', 'база зависла в restoring', 'открыть базу после восстановления'],
    short: 'Закончить восстановление или ждать следующую копию',
    syntax: `RESTORE … WITH NORECOVERY            -- жду ещё копии, база закрыта
RESTORE … WITH STANDBY = 'undo.bak'  -- жду ещё копии, но читать можно
RESTORE … WITH RECOVERY              -- всё, открыть базу (по умолчанию)

RESTORE DATABASE база WITH RECOVERY  -- открыть, ничего не добавляя`,
    params: [
      ['NORECOVERY', 'незавершённые транзакции не отменяются: их может завершить следующая копия'],
      ['RECOVERY', 'незавершённые транзакции отменяются, база открывается. Дорога назад закрыта'],
      ['STANDBY', 'отменённое складывается в отдельный файл, чтобы потом вернуть']
    ],
    body: '<p>База с пометкой «Восстановление…» в SSMS не сломана: она ждёт. Копий больше нет — откройте её командой <code>RESTORE DATABASE … WITH RECOVERY</code> без <code>FROM</code>.</p><p>Правило: все команды, кроме последней, с <code>NORECOVERY</code>. А ещё лучше — вообще все, и отдельной строкой открыть базу. Тогда забытая копия не заставит начинать сначала.</p>',
    examples: [
      { h: 'Ждёт и открывается', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;`, sql: `USE master;
RESTORE DATABASE Bank FROM DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH NORECOVERY, REPLACE;
SELECT name, state_desc FROM sys.databases WHERE name = N'Bank';

RESTORE DATABASE Bank WITH RECOVERY;
SELECT name, state_desc FROM sys.databases WHERE name = N'Bank';` },
      { h: 'После RECOVERY добавить нельзя', write: true, expectError: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\log1.trn' WITH INIT;`, sql: `USE master;
RESTORE DATABASE Bank FROM DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH REPLACE;
RESTORE LOG Bank FROM DISK = 'C:\\SQL\\Backup\\log1.trn';` }
    ],
    see: ['restore-database', 'restore-log', 'sys-databases', 'log-shipping'], lesson: 'm30l2', page: BR + 'restore-and-recovery-overview-sql-server' });

  A({ id: 'stopat', title: 'STOPAT — вернуться на минуту', aka: ['восстановление на момент времени', 'point in time restore', 'вернуть базу на 14:30', 'STOPATMARK'],
    short: 'Восстанавливает базу такой, какой она была в указанную минуту',
    syntax: "RESTORE LOG база FROM DISK = 'путь.trn'\n    WITH STOPAT = '2026-03-15T14:29:00' [, RECOVERY | NORECOVERY]",
    params: [
      ['STOPAT', 'дата и время по часам сервера. Транзакции, завершённые позже, не попадут'],
      ['модель', 'нужна FULL и копии журнала. В копии журнала с массовой загрузкой (BULK_LOGGED) не сработает'],
      ['время вне журнала', 'база останется в состоянии <code>RESTORING</code> и будет ждать следующую копию']
    ],
    body: '<p>Пишите <code>STOPAT</code> во <b>всех</b> командах <code>RESTORE LOG</code>, а не только в последней. Тогда не важно, в каком именно файле оказалась нужная минута.</p>',
    examples: [
      { h: 'За минуту до ошибки', write: true, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
WAITFOR DELAY '00:05:00';
DECLARE @good datetime = GETDATE();          -- пока всё хорошо
WAITFOR DELAY '00:05:00';
DELETE FROM Bank.dbo.CurrencyRates;          -- ошибка
WAITFOR DELAY '00:05:00';

USE master;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\tail.trn' WITH INIT, NORECOVERY;
RESTORE DATABASE Bank FROM DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH NORECOVERY;
RESTORE LOG Bank FROM DISK = 'C:\\SQL\\Backup\\tail.trn' WITH STOPAT = @good, RECOVERY;
SELECT COUNT(*) AS RatesAreBack FROM Bank.dbo.CurrencyRates;` },
      { h: 'Подсмотреть, прежде чем открыть базу', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
DELETE FROM Bank.dbo.CurrencyRates WHERE Currency = 'USD';
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\log1.trn' WITH INIT;`, sql: `RESTORE DATABASE Bank_look FROM DISK = 'C:\\SQL\\Backup\\Bank.bak'
WITH MOVE 'Bank' TO 'C:\\SQL\\Data\\l.mdf', MOVE 'Bank_log' TO 'C:\\SQL\\Data\\l.ldf',
     STANDBY = 'C:\\SQL\\Backup\\undo.bak';
SELECT COUNT(*) AS UsdBefore FROM Bank_look.dbo.CurrencyRates WHERE Currency = 'USD';

RESTORE LOG Bank_look FROM DISK = 'C:\\SQL\\Backup\\log1.trn' WITH STANDBY = 'C:\\SQL\\Backup\\undo.bak';
SELECT COUNT(*) AS UsdAfter FROM Bank_look.dbo.CurrencyRates WHERE Currency = 'USD';`, note: 'STANDBY даёт читать между шагами: видно, в какой копии журнала пропали данные.' }
    ],
    tips: ['Не знаете точную минуту — восстановите рядом под другим именем с <code>STANDBY</code>, посмотрите данные, продвиньтесь ещё немного.', 'Вместе с ошибкой пропадёт и вся хорошая работа после неё. Часто лучше восстановить копию рядом и вернуть только одну таблицу.'],
    see: ['scenario-wrong-delete', 'restore-log', 'tail-log', 'recovery-models'], lesson: 'm30l2', page: BR + 'restore-a-sql-server-database-to-a-point-in-time-full-recovery-model' });

  A({ id: 'restore-move', title: 'RESTORE … WITH MOVE', aka: ['восстановить под другим именем', 'файлы базы в другую папку', 'копия рядом с рабочей базой', 'ошибка 3156 1834'],
    short: 'Восстанавливает базу под другим именем и кладёт файлы в другое место',
    syntax: `RESTORE DATABASE новое_имя FROM DISK = 'путь.bak'
    WITH MOVE 'логическое_имя_данных' TO 'путь.mdf',
         MOVE 'логическое_имя_журнала' TO 'путь.ldf'`,
    params: [
      ['логическое имя', 'имя файла внутри базы, а не на диске. Узнать: <code>RESTORE FILELISTONLY</code>'],
      ['когда нужен', 'на диске занято прежнее место или на новом сервере нет такой папки']
    ],
    examples: [
      { h: 'Копия рядом с рабочей базой', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;`, sql: `RESTORE FILELISTONLY FROM DISK = 'C:\\SQL\\Backup\\Bank.bak';

RESTORE DATABASE Bank_test FROM DISK = 'C:\\SQL\\Backup\\Bank.bak'
WITH MOVE 'Bank'     TO 'C:\\SQL\\Data\\Bank_test.mdf',
     MOVE 'Bank_log' TO 'C:\\SQL\\Data\\Bank_test_log.ldf';

SELECT name, physical_name FROM sys.master_files WHERE database_id = DB_ID(N'Bank_test');` },
      { h: 'Без MOVE файлы заняты', write: true, expectError: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;`, sql: `RESTORE DATABASE Bank_test FROM DISK = 'C:\\SQL\\Backup\\Bank.bak';` }
    ],
    see: ['restore-headeronly', 'restore-database', 'scenario-test-copy', 'move-database'], lesson: 'm30l2', page: BR + 'restore-a-database-to-a-new-location-sql-server' });

  A({ id: 'restore-headeronly', title: 'RESTORE HEADERONLY, FILELISTONLY, LABELONLY', aka: ['что внутри копии', 'посмотреть содержимое bak', 'какая база в файле', 'логические имена файлов'],
    short: 'Показывает, что лежит в файле копии, ничего не восстанавливая',
    syntax: "RESTORE HEADERONLY   FROM DISK = 'путь.bak'                 -- какие копии внутри\nRESTORE FILELISTONLY FROM DISK = 'путь.bak' [WITH FILE = n]  -- файлы базы\nRESTORE LABELONLY    FROM DISK = 'путь.bak'                 -- носитель: сколько частей",
    params: [
      ['BackupType', '1 — полная, 2 — журнал, 5 — разностная'],
      ['Position', 'номер копии в файле, для <code>WITH FILE = n</code>'],
      ['DatabaseName, BackupStartDate', 'чья копия и когда сделана'],
      ['LogicalName, PhysicalName', 'имена для <code>MOVE</code> и прежние пути'],
      ['Size', 'сколько места понадобится — в байтах, даже если копия сжата']
    ],
    examples: [
      { h: 'Незнакомый файл', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\unknown.bak' WITH INIT, NAME = N'полная';
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\unknown.bak' WITH NOINIT, NAME = N'журнал';`, sql: `RESTORE HEADERONLY FROM DISK = 'C:\\SQL\\Backup\\unknown.bak';
RESTORE FILELISTONLY FROM DISK = 'C:\\SQL\\Backup\\unknown.bak';` },
      { h: 'Из скольких частей копия', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\p1.bak', DISK = 'C:\\SQL\\Backup\\p2.bak' WITH FORMAT, INIT;`, sql: `SELECT TOP (1) WITH TIES b.database_name, b.backup_finish_date, f.family_sequence_number AS Part, f.physical_device_name
FROM msdb.dbo.backupset b
JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = b.media_set_id
ORDER BY b.backup_set_id DESC;`, note: 'Для восстановления нужны все части. То же число показывает RESTORE LABELONLY в столбце FamilyCount.' }
    ],
    tips: ['Проверьте <code>Size</code> до восстановления: сжатая копия в 20 ГБ может развернуться в 200.'],
    see: ['restore-move', 'restore-verifyonly', 'backup-files', 'backup-history'], lesson: 'm30l2', page: TS + 'restore-statements-headeronly-transact-sql' });

  A({ id: 'restore-verifyonly', title: 'RESTORE VERIFYONLY', aka: ['проверить копию', 'целая ли копия', 'проверка бэкапа'],
    short: 'Проверяет, что копию можно прочитать целиком; базу не восстанавливает',
    syntax: "RESTORE VERIFYONLY FROM DISK = 'путь.bak' [WITH CHECKSUM]",
    params: [
      ['проверяет', 'что набор полный, файл читается, заголовки страниц на месте, хватает места на диске'],
      ['WITH CHECKSUM', 'сверяет контрольные суммы. Копия должна быть сделана с <code>CHECKSUM</code>'],
      ['не проверяет', 'правильность самих данных в базе']
    ],
    body: '<div class="warn"><b>«Допустим» ещё не значит «восстановится»</b>Настоящая проверка одна: восстановить копию на другом сервере и выполнить там <code>DBCC CHECKDB</code>.</div>',
    examples: [
      { h: 'Проверить сразу после копирования', write: true, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT, CHECKSUM;
RESTORE VERIFYONLY FROM DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH CHECKSUM;` },
      { h: 'Файл есть, но это не копия', write: true, expectError: true, setup: `CREATE MASTER KEY ENCRYPTION BY PASSWORD = N'Tulpan-7-Ozero';
CREATE CERTIFICATE AppCert WITH SUBJECT = N'Сертификат';
BACKUP CERTIFICATE AppCert TO FILE = 'C:\\SQL\\Backup\\AppCert.cer';`, sql: `RESTORE VERIFYONLY FROM DISK = 'C:\\SQL\\Backup\\AppCert.cer';` }
    ],
    see: ['backup-compression-checksum', 'restore-drill', 'dbcc-checkdb', 'err-3241'], lesson: 'm30l2', page: TS + 'restore-statements-verifyonly-transact-sql' });

  A({ id: 'tail-log', title: 'Хвост журнала', aka: ['tail-log backup', 'последние минуты перед аварией', 'NO_TRUNCATE', 'ошибка 3159'],
    short: 'Последняя копия журнала перед восстановлением: спасает работу после предыдущей копии',
    syntax: `BACKUP LOG база TO DISK = 'tail.trn' WITH NORECOVERY       -- база жива, сейчас буду восстанавливать
BACKUP LOG база TO DISK = 'tail.trn' WITH NO_TRUNCATE      -- файлы данных потеряны, журнал цел
BACKUP LOG база TO DISK = 'tail.trn' WITH CONTINUE_AFTER_ERROR   -- журнал повреждён, крайний случай`,
    params: [
      ['NORECOVERY', 'после копии база закрывается, чтобы никто не успел ничего дописать'],
      ['NO_TRUNCATE', 'работает, даже если файл данных пропал'],
      ['CONTINUE_AFTER_ERROR', 'копировать, несмотря на испорченные места']
    ],
    body: '<p>Диск с данными умер в 14:50, последняя копия журнала была в 14:45. Пять минут работы ещё лежат в файле журнала. <b>Первое действие при аварии — снять хвост</b>, а не бежать за вчерашней копией.</p>',
    examples: [
      { h: 'Ни одной потерянной операции', write: true, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
UPDATE dbo.Accounts SET Balance = Balance + 1000 WHERE AccountID = 1001;   -- работа после копии
SELECT Balance AS BeforeCrash FROM dbo.Accounts WHERE AccountID = 1001;
GO
USE master;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\tail.trn' WITH INIT, NORECOVERY;
RESTORE DATABASE Bank FROM DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH NORECOVERY;
RESTORE LOG Bank FROM DISK = 'C:\\SQL\\Backup\\tail.trn' WITH RECOVERY;
SELECT Balance AS AfterRestore FROM Bank.dbo.Accounts WHERE AccountID = 1001;` },
      { h: 'Файл данных пропал, журнал цел', noRun: true, sql: `USE master;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\tail.trn' WITH NO_TRUNCATE, INIT;`, note: 'Сработает, даже если база не открывается: читается только файл журнала.' }
    ],
    see: ['backup-log', 'restore-log', 'scenario-lost-disk', 'norecovery'], lesson: 'm30l2', page: BR + 'tail-log-backups-sql-server' });

  A({ id: 'backup-history', title: 'История копий: msdb.dbo.backupset', aka: ['когда последний бэкап', 'какие базы без копий', 'список копий', 'restorehistory', 'backupmediafamily'],
    short: 'Когда, что и куда копировали; у каких баз копий давно нет',
    syntax: `msdb.dbo.backupset           -- копии: база, вид, время, размер
msdb.dbo.backupmediafamily   -- пути к файлам
msdb.dbo.restorehistory      -- что и когда восстанавливали
EXEC msdb.dbo.sp_delete_backuphistory @oldest_date = '20250101'`,
    params: [
      ['type', '<code>D</code> — полная, <code>I</code> — разностная, <code>L</code> — журнал'],
      ['backup_finish_date', 'когда закончилась'],
      ['backup_size, compressed_backup_size', 'размер до и после сжатия, в байтах'],
      ['first_lsn, last_lsn', 'звенья цепочки журналов'],
      ['recovery_model', 'модель на момент копии']
    ],
    body: '<p>История записывается на том сервере, где делали копию. Файл потом могли удалить — здесь об этом не узнать.</p>',
    examples: [
      { h: 'Базы, у которых копия старше суток или её нет', write: true, setup: `BACKUP DATABASE Shop TO DISK = 'C:\\SQL\\Backup\\Shop.bak' WITH INIT;`, sql: `SELECT d.name, d.recovery_model_desc,
    MAX(IIF(b.type = 'D', b.backup_finish_date, NULL)) AS LastFull,
    MAX(IIF(b.type = 'L', b.backup_finish_date, NULL)) AS LastLog
FROM sys.databases d
LEFT JOIN msdb.dbo.backupset b ON b.database_name = d.name
WHERE d.name <> N'tempdb'
GROUP BY d.name, d.recovery_model_desc
HAVING ISNULL(MAX(IIF(b.type = 'D', b.backup_finish_date, NULL)), '19000101') < DATEADD(day, -1, GETDATE())
ORDER BY d.name;`, note: 'Повесьте этот запрос на ежедневное письмо. Он важнее графиков загрузки процессора.' },
      { h: 'Последние копии базы и файлы', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT, COMPRESSION;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\Bank_1.trn' WITH INIT;`, sql: `SELECT b.type, b.backup_finish_date, b.compressed_backup_size / 1024 AS KB, f.physical_device_name
FROM msdb.dbo.backupset b
JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = b.media_set_id
WHERE b.database_name = N'Bank'
ORDER BY b.backup_finish_date DESC;` }
    ],
    tips: ['На сервере с сотнями баз и частыми копиями журнала история за годы раздувает msdb. Чистите её раз в месяц.'],
    see: ['backup-database', 'restore-log', 'sp-send-dbmail', 'backup-plan'], lesson: 'm30l3', page: BR + 'backup-history-and-header-information-sql-server' });

  A({ id: 'backup-system-databases', title: 'Копии системных баз', aka: ['копия master', 'копия msdb', 'восстановить master', 'что копировать на сервере'],
    short: 'master и msdb копируют обязательно; tempdb — нельзя и не нужно',
    syntax: "BACKUP DATABASE master TO DISK = '…'\nBACKUP DATABASE msdb   TO DISK = '…'",
    params: [
      ['master', 'логины, настройки, связанные серверы. Копия после каждого изменения и по расписанию. Только полная'],
      ['msdb', 'задания Agent, расписания, история копий, почта. Каждый день'],
      ['model', 'образец новых баз. После изменения'],
      ['tempdb', 'создаётся заново при каждом запуске. <code>BACKUP</code> для неё запрещён'],
      ['Resource', 'скрытая, только код самого сервера. Командой не копируется']
    ],
    examples: [
      { h: 'Скопировать нужное', write: true, sql: `BACKUP DATABASE master TO DISK = 'C:\\SQL\\Backup\\master.bak' WITH INIT, CHECKSUM;
BACKUP DATABASE msdb   TO DISK = 'C:\\SQL\\Backup\\msdb.bak'   WITH INIT, CHECKSUM;
BACKUP DATABASE model  TO DISK = 'C:\\SQL\\Backup\\model.bak'  WITH INIT, CHECKSUM;
SELECT database_name, type, backup_finish_date FROM msdb.dbo.backupset ORDER BY backup_set_id;` },
      { h: 'Восстановить master', noRun: true, sql: `-- 1. Остановить службу и запустить в однопользовательском режиме:
--      net start MSSQLSERVER /mSQLCMD
-- 2. Подключиться через sqlcmd -E и выполнить:
RESTORE DATABASE master FROM DISK = 'C:\\SQL\\Backup\\master.bak' WITH REPLACE;
-- 3. Служба остановится сама. Запустить её обычным образом.`, note: 'Версия, редакция и обновления сервера должны быть теми же, что у копии.' }
    ],
    tips: ['Самая частая находка после аварии: базы восстановили, а логинов и заданий нет, потому что <code>master</code> и <code>msdb</code> никто не копировал.'],
    see: ['system-databases', 'transfer-logins', 'backup-plan'], lesson: 'm30l3', page: BR + 'back-up-and-restore-of-system-databases-sql-server' });

  A({ id: 'database-snapshot', title: 'Снимок базы: AS SNAPSHOT OF', aka: ['database snapshot', 'моментальный снимок', 'откатить обновление', 'снимок перед обновлением'],
    short: 'Мгновенный «замерший» вид базы: сравнить, вернуть строки или всю базу',
    syntax: `CREATE DATABASE имя_снимка ON
    (NAME = логическое_имя_файла_данных, FILENAME = 'путь.ss')
AS SNAPSHOT OF база

RESTORE DATABASE база FROM DATABASE_SNAPSHOT = 'имя_снимка'
DROP DATABASE имя_снимка`,
    params: [
      ['NAME', 'логическое имя каждого файла <b>данных</b> исходной базы. Журнал не указывают'],
      ['место', 'сначала почти ноль. В файл попадают прежние страницы по мере изменений в базе'],
      ['возврат', 'только если снимок один: остальные надо удалить']
    ],
    body: '<p>Создаётся за секунды даже для терабайта. Идеален перед обновлением программы: не понравилось — вернули.</p><div class="warn"><b>Снимок — не резервная копия</b>Он живёт на том же сервере и без исходной базы не работает. Диск сгорел — сгорели оба.</div>',
    examples: [
      { h: 'Перед опасной правкой', write: true, sql: `CREATE DATABASE Bank_before ON (NAME = Bank, FILENAME = 'C:\\SQL\\Data\\Bank_before.ss')
AS SNAPSHOT OF Bank;
GO
UPDATE dbo.Clients SET City = N'Бишкек';              -- забыли WHERE
SELECT COUNT(*) AS Damaged
FROM dbo.Clients c JOIN Bank_before.dbo.Clients s ON s.ClientID = c.ClientID
WHERE c.City <> s.City;

UPDATE c SET City = s.City
FROM dbo.Clients c JOIN Bank_before.dbo.Clients s ON s.ClientID = c.ClientID
WHERE c.City <> s.City;` },
      { h: 'Вернуть всю базу', write: true, setup: `CREATE DATABASE Bank_before ON (NAME = Bank, FILENAME = 'C:\\SQL\\Data\\Bank_before.ss') AS SNAPSHOT OF Bank;
GO
DELETE FROM dbo.CurrencyRates;`, sql: `USE master;
RESTORE DATABASE Bank FROM DATABASE_SNAPSHOT = 'Bank_before';
SELECT COUNT(*) AS Rates FROM Bank.dbo.CurrencyRates;
DROP DATABASE Bank_before;` }
    ],
    tips: ['Не забывайте удалять. Старый снимок замедляет запись: каждая первая правка страницы копирует её в снимок.', 'Во всех редакциях — с SQL Server 2016 SP1, раньше только Enterprise.'],
    see: ['backup-database', 'scenario-wrong-delete', 'create-database', 'sys-databases'], lesson: 'm30l3', page: 'relational-databases/databases/database-snapshots-sql-server' });

  A({ id: 'page-restore', title: 'RESTORE … PAGE — восстановить одну страницу', aka: ['починить страницу', 'повреждена одна страница', 'suspect_pages'],
    short: 'Заменяет только испорченные страницы из копии, не трогая остальную базу',
    syntax: `RESTORE DATABASE база PAGE = '1:57, 1:202' FROM DISK = 'полная.bak' WITH NORECOVERY
RESTORE LOG база FROM DISK = '….trn' WITH NORECOVERY      -- все журналы после копии
BACKUP LOG база TO DISK = 'новый.trn'
RESTORE LOG база FROM DISK = 'новый.trn' WITH RECOVERY`,
    params: [
      ['PAGE', 'номер файла и страницы. Их называет ошибка 824, <code>DBCC CHECKDB</code> и таблица <code>msdb.dbo.suspect_pages</code>'],
      ['условия', 'модель FULL или BULK_LOGGED и целая цепочка журналов'],
      ['редакции', 'без остановки базы — Enterprise, в остальных база на это время недоступна']
    ],
    body: '<p>База в терабайт, а испорчено 8 КБ: полное восстановление займёт часы, это — минуты.</p>',
    examples: [{ h: 'Какие страницы испорчены и как заменить', noRun: true, sql: `SELECT DB_NAME(database_id) AS Db, file_id, page_id, event_type, error_count, last_update_date
FROM msdb.dbo.suspect_pages;

RESTORE DATABASE Bank PAGE = '1:57' FROM DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH NORECOVERY;
RESTORE LOG Bank FROM DISK = 'C:\\SQL\\Backup\\Bank_1.trn' WITH NORECOVERY;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\Bank_2.trn';
RESTORE LOG Bank FROM DISK = 'C:\\SQL\\Backup\\Bank_2.trn' WITH RECOVERY;`, note: 'В учебном движке повреждений страниц нет, поэтому команда только показана.' }],
    see: ['corruption', 'dbcc-checkdb', 'err-824', 'restore-log'], lesson: 'm31l2', page: BR + 'restore-pages-sql-server' });

  A({ id: 'backup-plan', order: 8, title: 'План резервного копирования', aka: ['расписание копий', 'как часто делать бэкап', 'стратегия резервного копирования', 'сколько хранить копии'],
    short: 'От вопроса «сколько не жалко потерять» — к расписанию, хранению и проверке',
    syntax: `1. Сколько минут работы можно потерять (RPO) → как часто копировать журнал
2. За сколько надо подняться (RTO)          → где лежат копии и как быстро они читаются
3. Сколько хранить                          → по закону и по здравому смыслу
4. Кто узнает, что копия не сделалась       → письмо, а не «посмотрим потом»
5. Когда последний раз восстанавливали      → проверка по расписанию`,
    body: `<table><tr><th>База</th><th>Модель</th><th>Полная</th><th>Разностная</th><th>Журнал</th><th>Потеря</th></tr>
<tr><td>Операции банка</td><td>FULL</td><td>воскресенье, ночь</td><td>каждую ночь</td><td>каждые 10–15 минут</td><td>до 15 минут</td></tr>
<tr><td>Склад, магазин</td><td>FULL</td><td>каждую ночь</td><td>—</td><td>каждый час днём</td><td>до часа</td></tr>
<tr><td>Отчётная, загружается заново</td><td>SIMPLE</td><td>раз в неделю</td><td>каждую ночь</td><td>—</td><td>сутки</td></tr>
<tr><td>Тестовая</td><td>SIMPLE</td><td>по желанию</td><td>—</td><td>—</td><td>не жалко</td></tr></table>
<p>Хранение, с которого можно начать: копии журнала — две недели, ежедневные — месяц, по одной на конец месяца — год и дольше, если требует закон.</p>`,
    examples: [
      { h: 'Ночное задание для всех баз', write: true, sql: `DECLARE @name sysname, @sql nvarchar(max);
DECLARE c CURSOR LOCAL FAST_FORWARD FOR
    SELECT name FROM sys.databases WHERE state_desc = 'ONLINE' AND name <> N'tempdb';
OPEN c;
FETCH NEXT FROM c INTO @name;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @sql = N'BACKUP DATABASE ' + QUOTENAME(@name) + N' TO DISK = N''C:\\SQL\\Backup\\' + @name + N'_'
        + CONVERT(nchar(8), GETDATE(), 112) + N'.bak'' WITH INIT, COMPRESSION, CHECKSUM;';
    EXEC sp_executesql @sql;
    FETCH NEXT FROM c INTO @name;
END;
CLOSE c; DEALLOCATE c;

SELECT database_name, compressed_backup_size / 1024 AS KB FROM msdb.dbo.backupset ORDER BY database_name;`, note: 'Основа для шага задания Agent. На практике берут проверенные готовые скрипты, например Ola Hallengren, и настраивают под себя.' },
      { h: 'Соблюдается ли план', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
WAITFOR DELAY '02:00:00';`, sql: `SELECT d.name,
    CASE WHEN f.Last IS NULL THEN N'НЕТ ПОЛНОЙ КОПИИ'
         WHEN f.Last < DATEADD(day, -7, GETDATE()) THEN N'полная старше недели'
         WHEN d.recovery_model_desc = 'FULL' AND ISNULL(l.Last, '19000101') < DATEADD(minute, -60, GETDATE()) THEN N'журнал не копировали больше часа'
         ELSE N'в порядке' END AS State
FROM sys.databases d
OUTER APPLY (SELECT MAX(backup_finish_date) AS Last FROM msdb.dbo.backupset WHERE database_name = d.name AND type = 'D') f
OUTER APPLY (SELECT MAX(backup_finish_date) AS Last FROM msdb.dbo.backupset WHERE database_name = d.name AND type = 'L') l
WHERE d.database_id > 4
ORDER BY d.name;` }
    ],
    tips: ['Старые копии удаляют только после того, как новая проверена.', 'План — это бумага с телефоном дежурного, путями к копиям и паролями в сейфе. В аварию интернета и вики может не быть.'],
    see: ['rpo-rto', 'rule-3-2-1', 'restore-drill', 'backup-history', 'sp-add-job', 'backup-system-databases'], lesson: 'm30l3', page: BR + 'back-up-and-restore-of-sql-server-databases' });

  A({ id: 'rule-3-2-1', title: 'Правило 3-2-1', aka: ['где хранить копии', 'три копии два носителя', 'шифровальщик', 'защита от вируса-вымогателя'],
    short: 'Три копии, на двух разных носителях, одна — вне здания',
    syntax: `3 — рабочая база + две копии
2 — на разных носителях: диск сервера и отдельное хранилище
1 — вне здания: другой офис, облако, вынесенный диск`,
    params: [
      ['Диск сервера', 'быстро вернуть случайно удалённое. Не спасёт, если умер сервер'],
      ['Сетевое хранилище', 'спасёт от смерти сервера. Не спасёт от пожара и от вируса с правами администратора'],
      ['Вне здания', 'спасёт почти от всего. Восстанавливать дольше'],
      ['Ещё одно условие', 'хотя бы одну копию нельзя изменить с рабочего сервера: только дописать или только прочитать']
    ],
    body: '<p>Вирус-шифровальщик первым делом ищет папку с копиями. Если сервер может их удалить, это сделает и вирус. Пусть копии забирает другая машина под своей учётной записью.</p>',
    examples: [
      { h: 'Копия сразу в два места', write: true, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT, COMPRESSION, CHECKSUM;
BACKUP DATABASE Bank TO DISK = '\\\\nas\\backup\\Bank.bak' WITH INIT, COMPRESSION, CHECKSUM, COPY_ONLY;

SELECT f.physical_device_name, b.is_copy_only, b.backup_finish_date
FROM msdb.dbo.backupset b
JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = b.media_set_id
ORDER BY b.backup_set_id;`, note: 'Проще и быстрее скопировать готовый файл шагом задания: тогда база читается один раз.' },
      { h: 'Куда на самом деле пишутся копии', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
BACKUP DATABASE Shop TO DISK = 'C:\\SQL\\Backup\\Shop.bak' WITH INIT;`, sql: `SELECT LEFT(f.physical_device_name, 2) AS Place, COUNT(*) AS Backups, COUNT(DISTINCT b.database_name) AS Dbs
FROM msdb.dbo.backupset b
JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = b.media_set_id
GROUP BY LEFT(f.physical_device_name, 2);`, note: 'Всё на одном диске C: — правило не выполнено: сломается диск, и копий тоже нет.' }
    ],
    see: ['backup-plan', 'backup-encryption', 'backup-to-url', 'dr-plan'], lesson: 'm30l3', page: BR + 'back-up-and-restore-of-sql-server-databases' });

  A({ id: 'restore-drill', title: 'Учебная тревога: проверить восстановление', aka: ['проверка копий', 'тестовое восстановление', 'восстановится ли бэкап', 'учения'],
    short: 'Раз в месяц восстановить копию на другом сервере, проверить и засечь время',
    syntax: `1. Взять последнюю копию из хранилища, а не с сервера
2. RESTORE … WITH MOVE под другим именем
3. DBCC CHECKDB
4. Сверить контрольные цифры
5. Записать, сколько заняло времени`,
    body: '<p>Копия, которую ни разу не восстанавливали, — это надежда, а не копия. Заодно узнаете настоящее время простоя: оно почти всегда больше, чем обещали.</p>',
    examples: [
      { h: 'Вся проверка одним скриптом', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT, CHECKSUM;`, sql: `DECLARE @start datetime2 = SYSDATETIME();

RESTORE DATABASE Bank_check FROM DISK = 'C:\\SQL\\Backup\\Bank.bak'
WITH MOVE 'Bank' TO 'C:\\SQL\\Data\\Bank_check.mdf',
     MOVE 'Bank_log' TO 'C:\\SQL\\Data\\Bank_check.ldf', REPLACE;

DBCC CHECKDB (Bank_check) WITH NO_INFOMSGS;

SELECT N'счета' AS What, (SELECT COUNT(*) FROM Bank.dbo.Accounts) AS Work, (SELECT COUNT(*) FROM Bank_check.dbo.Accounts) AS Restored
UNION ALL
SELECT N'операции', (SELECT COUNT(*) FROM Bank.dbo.Transactions), (SELECT COUNT(*) FROM Bank_check.dbo.Transactions);

SELECT DATEDIFF(second, @start, SYSDATETIME()) AS Seconds;
DROP DATABASE Bank_check;` },
      { h: 'Когда восстанавливали последний раз', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
RESTORE DATABASE Bank_check FROM DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH MOVE 'Bank' TO 'C:\\SQL\\Data\\b.mdf', MOVE 'Bank_log' TO 'C:\\SQL\\Data\\b.ldf';`, sql: `SELECT TOP (5) r.destination_database_name, b.database_name AS FromDb, r.restore_date, b.backup_finish_date
FROM msdb.dbo.restorehistory r
JOIN msdb.dbo.backupset b ON b.backup_set_id = r.backup_set_id
ORDER BY r.restore_date DESC;` }
    ],
    tips: ['Поручите проверку тому, кто копии не настраивал. Он найдёт всё, что не записано.'],
    see: ['restore-verifyonly', 'restore-move', 'dbcc-checkdb', 'backup-plan'], lesson: 'm30l3', page: BR + 'restore-and-recovery-overview-sql-server' });

  A({ id: 'scenario-wrong-delete', order: 20, title: 'Сценарий: удалили не то', aka: ['DELETE без WHERE', 'UPDATE без WHERE', 'вернуть удалённые строки', 'случайно удалили таблицу'],
    short: 'По шагам: остановить потерю, восстановить копию рядом, вернуть только нужные строки',
    syntax: `1. Транзакция ещё открыта → ROLLBACK, и всё
2. Записать точное время ошибки, попросить людей не работать с таблицей
3. BACKUP LOG — сохранить журнал
4. RESTORE … AS другая база, STOPAT = за минуту до ошибки
5. INSERT … SELECT: вернуть пропавшие строки
6. Проверить и удалить временную базу`,
    body: '<p>Рабочую базу не трогаем: откатить её на 14:29 — значит потерять и всё, что люди сделали после. Восстанавливаем рядом и переносим только пропавшее.</p>',
    examples: [
      { h: 'Весь путь', write: true, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;      -- ночная копия
WAITFOR DELAY '01:00:00';
DECLARE @before datetime = GETDATE();
WAITFOR DELAY '00:01:00';
DELETE FROM dbo.CurrencyRates WHERE Currency = 'USD';                    -- ошибка
WAITFOR DELAY '00:10:00';

BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\Bank_after.trn' WITH INIT;    -- база работает дальше

RESTORE DATABASE Bank_old FROM DISK = 'C:\\SQL\\Backup\\Bank.bak'
WITH MOVE 'Bank' TO 'C:\\SQL\\Data\\Bank_old.mdf', MOVE 'Bank_log' TO 'C:\\SQL\\Data\\Bank_old.ldf', NORECOVERY;
RESTORE LOG Bank_old FROM DISK = 'C:\\SQL\\Backup\\Bank_after.trn' WITH STOPAT = @before, RECOVERY;

INSERT INTO Bank.dbo.CurrencyRates (RateDate, Currency, Rate)
SELECT o.RateDate, o.Currency, o.Rate
FROM Bank_old.dbo.CurrencyRates o
WHERE NOT EXISTS (SELECT 1 FROM Bank.dbo.CurrencyRates c
                  WHERE c.RateDate = o.RateDate AND c.Currency = o.Currency);

SELECT Currency, COUNT(*) AS Rates FROM Bank.dbo.CurrencyRates GROUP BY Currency;
DROP DATABASE Bank_old;` }
    ],
    tips: ['Модель SIMPLE? Восстановите рядом последнюю полную копию и верните то, что в ней было. Остальное — вручную.', 'Привычка, которая избавляет от этого сценария: сначала <code>BEGIN TRAN</code>, потом <code>DELETE</code>, проверка, и только потом <code>COMMIT</code>.'],
    see: ['stopat', 'restore-move', 'database-snapshot', 'delete', 'safe-change'], lesson: 'm30l2', page: BR + 'restore-a-sql-server-database-to-a-point-in-time-full-recovery-model' });

  A({ id: 'scenario-lost-disk', order: 21, title: 'Сценарий: погиб диск или сервер', aka: ['сгорел сервер', 'пропал файл mdf', 'база suspect', 'поднять базу на другом сервере'],
    short: 'По шагам: хвост журнала, полная, разностная, журналы, проверка, логины',
    syntax: `1. Жив ли диск с журналом? → BACKUP LOG … WITH NO_TRUNCATE
2. RESTORE DATABASE полная     WITH NORECOVERY, MOVE …
3. RESTORE DATABASE разностная WITH NORECOVERY     (последняя)
4. RESTORE LOG … WITH NORECOVERY                   (все после неё, по порядку)
5. RESTORE LOG хвост WITH RECOVERY
6. DBCC CHECKDB, логины, задания, строка подключения`,
    body: '<p>Спешка в этот момент дороже минут. Напишите список файлов по порядку, сверьте с <code>msdb.dbo.backupset</code> и только потом начинайте.</p>',
    examples: [
      { h: 'Полная, разностная, журнал, хвост', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\1_full.bak' WITH INIT;
UPDATE dbo.Clients SET City = N'Каинды' WHERE ClientID = 1;
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\2_diff.bak' WITH INIT, DIFFERENTIAL;
UPDATE dbo.Clients SET City = N'Каинды' WHERE ClientID = 2;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\3_log.trn' WITH INIT;
UPDATE dbo.Clients SET City = N'Каинды' WHERE ClientID = 3;`, sql: `USE master;
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\4_tail.trn' WITH INIT, NORECOVERY;

RESTORE DATABASE Bank FROM DISK = 'C:\\SQL\\Backup\\1_full.bak' WITH NORECOVERY;
RESTORE DATABASE Bank FROM DISK = 'C:\\SQL\\Backup\\2_diff.bak' WITH NORECOVERY;
RESTORE LOG Bank FROM DISK = 'C:\\SQL\\Backup\\3_log.trn'  WITH NORECOVERY;
RESTORE LOG Bank FROM DISK = 'C:\\SQL\\Backup\\4_tail.trn' WITH NORECOVERY;
RESTORE DATABASE Bank WITH RECOVERY;

SELECT ClientID, City FROM Bank.dbo.Clients WHERE ClientID <= 3 ORDER BY ClientID;
DBCC CHECKDB (Bank) WITH NO_INFOMSGS;` }
    ],
    tips: ['Поднимаете на другом сервере — перенесите логины, задания Agent и связанные серверы. Они лежат не в вашей базе, а в <code>master</code> и <code>msdb</code>.'],
    see: ['tail-log', 'restore-database', 'transfer-logins', 'dr-plan', 'dbcc-checkdb'], lesson: 'm30l2', page: BR + 'restore-database-to-point-of-failure-full-recovery' });

  A({ id: 'scenario-test-copy', order: 22, title: 'Сценарий: копия рабочей базы для тестов', aka: ['тестовая база из рабочей', 'обезличить данные', 'обновить тестовый сервер'],
    short: 'Восстановить под другим именем, скрыть личные данные, уменьшить журнал',
    syntax: `BACKUP … WITH COPY_ONLY
RESTORE DATABASE Bank_test … WITH MOVE …, REPLACE
ALTER DATABASE Bank_test SET RECOVERY SIMPLE
UPDATE … -- обезличить телефоны, фамилии, номера`,
    body: '<p>На тестовом сервере прав у всех больше, а порядка меньше. Настоящие телефоны и паспорта туда попадать не должны: обезличивайте <b>до</b> того, как пустите людей.</p>',
    examples: [
      { h: 'Копия без личных данных', write: true, sql: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\for_test.bak' WITH COPY_ONLY, INIT, COMPRESSION;

RESTORE DATABASE Bank_test FROM DISK = 'C:\\SQL\\Backup\\for_test.bak'
WITH MOVE 'Bank' TO 'C:\\SQL\\Data\\Bank_test.mdf',
     MOVE 'Bank_log' TO 'C:\\SQL\\Data\\Bank_test.ldf', REPLACE;
ALTER DATABASE Bank_test SET RECOVERY SIMPLE;
GO
USE Bank_test;
UPDATE dbo.Clients
SET LastName = CONCAT(N'Клиент', ClientID), Phone = CONCAT('+996000', 100000 + ClientID),
    Email = IIF(Email IS NULL, NULL, CONCAT('test', ClientID, '@example.com'));

SELECT TOP (3) ClientID, LastName, Phone, Email FROM dbo.Clients ORDER BY ClientID;` }
    ],
    see: ['copy-only', 'restore-move', 'dynamic-data-masking', 'orphaned-users'], lesson: 'm30l2', page: BR + 'restore-a-database-to-a-new-location-sql-server' });
})();
