/* Справочник, раздел «Обслуживание», часть 1: целостность, место, индексы, статистика.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js maintenance */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/', DB = 't-sql/database-console-commands/', RD = 'relational-databases/';
  function A(d) { d.cat = 'maintenance'; d.link = L + d.page; delete d.page; DOCS.add(d); }

  A({ id: 'dbcc', order: 1, title: 'DBCC: обзор команд', aka: ['консольные команды', 'database console commands', 'DBCC HELP', 'какие бывают DBCC'],
    short: 'Семейство служебных команд: проверить, починить, показать, очистить',
    syntax: "DBCC команда [(аргументы)] [WITH NO_INFOMSGS, …]\nDBCC HELP ('команда')      -- подсказка по синтаксису\nDBCC HELP ('?')            -- список команд",
    params: [
      ['Проверка', '<code>CHECKDB</code>, <code>CHECKTABLE</code>, <code>CHECKALLOC</code>, <code>CHECKCATALOG</code>, <code>CHECKCONSTRAINTS</code>'],
      ['Место', '<code>SHRINKFILE</code>, <code>SHRINKDATABASE</code>, <code>UPDATEUSAGE</code>, <code>SQLPERF(LOGSPACE)</code>'],
      ['Статистика и номера', '<code>SHOW_STATISTICS</code>, <code>CHECKIDENT</code>'],
      ['Память', '<code>FREEPROCCACHE</code>, <code>DROPCLEANBUFFERS</code>'],
      ['Наблюдение', '<code>OPENTRAN</code>, <code>INPUTBUFFER</code>, <code>TRACESTATUS</code>, <code>USEROPTIONS</code>'],
      ['WITH NO_INFOMSGS', 'печатать только ошибки']
    ],
    body: '<p>Старые <code>DBCC DBREINDEX</code>, <code>INDEXDEFRAG</code> и <code>SHOWCONTIG</code> заменены на <code>ALTER INDEX</code> и <code>sys.dm_db_index_physical_stats</code>. В чужих скриптах 2000-х годов вы их ещё встретите.</p>',
    examples: [
      { h: 'Настройки моего сеанса', sql: 'DBCC USEROPTIONS;' },
      { h: 'Что прислал последним чужой сеанс', sql: 'DBCC INPUTBUFFER (58);' }
    ],
    see: ['dbcc-checkdb', 'dbcc-shrinkfile', 'dbcc-checkident', 'dbcc-sqlperf', 'dbcc-opentran'], lesson: 'm31l2', page: DB + 'dbcc-transact-sql' });

  A({ id: 'dbcc-checkdb', order: 2, title: 'DBCC CHECKDB', aka: ['проверка целостности базы', 'повреждение базы', 'corruption check', 'PHYSICAL_ONLY', 'проверить базу'],
    short: 'Проверяет, что все страницы, индексы и связи внутри базы целы',
    syntax: `DBCC CHECKDB [(база [, NOINDEX | REPAIR_REBUILD | REPAIR_ALLOW_DATA_LOSS])]
    [WITH NO_INFOMSGS [, ALL_ERRORMSGS] [, PHYSICAL_ONLY]
          [, EXTENDED_LOGICAL_CHECKS] [, DATA_PURITY] [, TABLOCK]
          [, ESTIMATEONLY] [, MAXDOP = n]]`,
    params: [
      ['NO_INFOMSGS', 'не печатать «имеется … строк». Нет ошибок — нет вывода'],
      ['PHYSICAL_ONLY', 'только страницы и контрольные суммы. В разы быстрее: для большой базы — каждый день, а полная проверка — раз в неделю'],
      ['ESTIMATEONLY', 'не проверять, а сказать, сколько нужно места в tempdb'],
      ['REPAIR_REBUILD', 'починить то, что можно без потерь (некластеризованные индексы)'],
      ['REPAIR_ALLOW_DATA_LOSS', 'починить, <b>выбросив</b> испорченное. Последнее средство, когда копий нет'],
      ['MAXDOP', 'сколько процессоров занять. С SQL Server 2014 SP2']
    ],
    body: '<p>Внутри — <code>CHECKALLOC</code>, <code>CHECKTABLE</code> по каждой таблице и <code>CHECKCATALOG</code>. База при этом работает: проверка идёт по внутреннему снимку. Но диск и процессор она нагружает сильно, поэтому запускают ночью.</p><p>Зачем, если всё работает? Испорченная страница может лежать в редко читаемом месяце. Без проверки она попадёт во все копии, и к моменту, когда её заметят, целой копии уже не останется.</p>',
    examples: [
      { h: 'Для задания Agent: молчит, если всё хорошо', sql: `DBCC CHECKDB (Bank) WITH NO_INFOMSGS, ALL_ERRORMSGS;
PRINT N'Проверка закончена';` },
      { h: 'Одна строка итога в журнале ошибок', sql: `DBCC CHECKDB (Bank) WITH PHYSICAL_ONLY, NO_INFOMSGS;
EXEC sp_readerrorlog 0, 1, N'CHECKDB';`, note: 'Каждая проверка оставляет запись. Так находят, когда база последний раз была точно цела.' }
    ],
    tips: ['Ставьте проверку <b>перед</b> полной копией: тогда копия точно хорошая.', 'Нет времени на рабочем сервере — проверяйте восстановленную копию на другом. Заодно проверите и копию.', 'Ошибки нашлись — не спешите чинить, читайте статью о повреждениях.'],
    see: ['corruption', 'dbcc-checktable', 'restore-drill', 'backup-compression-checksum', 'err-824'], lesson: 'm31l2', page: DB + 'dbcc-checkdb-transact-sql' });

  A({ id: 'dbcc-checktable', title: 'DBCC CHECKTABLE, CHECKALLOC, CHECKCATALOG, CHECKFILEGROUP', aka: ['проверить одну таблицу', 'проверка по частям', 'проверить большую базу'],
    short: 'Части CHECKDB по отдельности: одна таблица, размещение, каталог, файловая группа',
    syntax: `DBCC CHECKTABLE ('схема.таблица' [, NOINDEX]) [WITH …]   -- одна таблица и её индексы
DBCC CHECKALLOC [(база)]                                  -- учёт страниц на диске
DBCC CHECKCATALOG [(база)]                                -- согласованность каталога
DBCC CHECKFILEGROUP [(файловая_группа)]                    -- таблицы одной файловой группы`,
    params: [['когда', 'база слишком велика, чтобы проверить её за ночь: проверяют частями по дням недели']],
    examples: [
      { h: 'Одна таблица', sql: `DBCC CHECKTABLE ('dbo.Transactions') WITH NO_INFOMSGS;
DBCC CHECKTABLE ('dbo.Clients');` },
      { h: 'Самые важные таблицы по очереди', sql: `DECLARE @t nvarchar(300);
DECLARE c CURSOR LOCAL FAST_FORWARD FOR
    SELECT QUOTENAME(SCHEMA_NAME(schema_id)) + N'.' + QUOTENAME(name)
    FROM sys.tables WHERE name IN (N'Accounts', N'Transactions', N'Loans');
OPEN c; FETCH NEXT FROM c INTO @t;
WHILE @@FETCH_STATUS = 0
BEGIN
    DBCC CHECKTABLE (@t) WITH NO_INFOMSGS;
    PRINT N'Проверена ' + @t;
    FETCH NEXT FROM c INTO @t;
END;
CLOSE c; DEALLOCATE c;` }
    ],
    see: ['dbcc-checkdb', 'dbcc-checkconstraints', 'corruption'], lesson: 'm31l2', page: DB + 'dbcc-checktable-transact-sql' });

  A({ id: 'dbcc-checkconstraints', title: 'DBCC CHECKCONSTRAINTS', aka: ['найти строки, нарушающие ограничения', 'недоверенные ключи проверить', 'строки без родителя'],
    short: 'Находит строки, которые нарушают внешние ключи и проверки CHECK',
    syntax: "DBCC CHECKCONSTRAINTS [('таблица' | 'ограничение')]\n    [WITH ALL_CONSTRAINTS | ALL_ERRORMSGS]",
    params: [
      ['без аргумента', 'все включённые ограничения базы'],
      ['ALL_CONSTRAINTS', 'и отключённые тоже']
    ],
    body: '<p>Нужна после загрузки с отключёнными ограничениями: показывает сами нарушения, а не просто «нельзя включить». <code>DBCC CHECKDB</code> этого <b>не</b> проверяет: для него строка без родителя — нормальная строка.</p>',
    examples: [
      { h: 'Что загрузили мимо внешнего ключа', write: true, setup: `ALTER TABLE Loans NOCHECK CONSTRAINT FK_Loans_Clients;
UPDATE Loans SET ClientID = 9999 WHERE LoanID = (SELECT MIN(LoanID) FROM Loans);`, sql: `DBCC CHECKCONSTRAINTS ('dbo.Loans') WITH ALL_CONSTRAINTS;`, note: 'Три столбца: таблица, ограничение и условие, по которому найдёте строку.' },
      { h: 'Нарушений нет', write: true, setup: 'ALTER TABLE Loans WITH NOCHECK ADD CONSTRAINT CK_Loans_Term CHECK (TermMonths <= 360);', sql: `DBCC CHECKCONSTRAINTS (N'dbo.Loans');`, note: 'Пустой результат — ограничение можно сделать доверенным: ALTER TABLE … WITH CHECK CHECK CONSTRAINT.' }
    ],
    see: ['disable-constraint', 'sys-foreign-keys', 'err-547', 'dbcc-checkdb'], lesson: 'm19l3', page: DB + 'dbcc-checkconstraints-transact-sql' });

  A({ id: 'corruption', order: 3, title: 'База повреждена: что делать', aka: ['ошибка 823 824 825', 'suspect', 'REPAIR_ALLOW_DATA_LOSS', 'CHECKDB нашёл ошибки', 'recovery pending'],
    short: 'Порядок действий, когда CHECKDB нашёл ошибки или база SUSPECT',
    syntax: `1. Не перезапускать сервер, не отсоединять базу, не чинить «на удачу»
2. Сохранить хвост журнала: BACKUP LOG … WITH NO_TRUNCATE
3. Прочитать ошибки: DBCC CHECKDB (база) WITH NO_INFOMSGS, ALL_ERRORMSGS
4. Восстановить из копии рядом, проверить её CHECKDB
5. Найти причину: диск, контроллер, память — иначе повторится`,
    params: [
      ['Испорчен некластеризованный индекс', '<code>index_id</code> в сообщении больше 1. Удалить и создать заново: данные целы'],
      ['Испорчено несколько страниц', 'восстановить страницы из копии (<code>RESTORE … PAGE</code>)'],
      ['Испорчена таблица', 'восстановить копию рядом и перенести таблицу'],
      ['Копий нет', 'выгрузить всё, что читается, в новую базу. <code>REPAIR_ALLOW_DATA_LOSS</code> — в самом конце'],
      ['823', 'диск не смог прочитать'],
      ['824', 'прочитал, но контрольная сумма не сошлась'],
      ['825', 'прочитал со второй-четвёртой попытки: предупреждение о скорой смерти диска']
    ],
    body: '<div class="warn"><b>Не отсоединяйте базу в состоянии SUSPECT</b>Обратно она может уже не присоединиться. Пока база на сервере, у вас есть варианты.</div><p><code>REPAIR_ALLOW_DATA_LOSS</code> не «лечит», а вырезает: пропасть могут целые страницы строк, и связи между таблицами после этого надо проверять самим. Microsoft рекомендует восстановление из копии как основной способ.</p>',
    examples: [{ h: 'Крайний случай, когда копий нет', noRun: true, sql: `ALTER DATABASE Bank SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
BEGIN TRANSACTION;
DBCC CHECKDB (Bank, REPAIR_ALLOW_DATA_LOSS) WITH NO_INFOMSGS;
-- посмотреть, что пропало; не устраивает — ROLLBACK
COMMIT;
ALTER DATABASE Bank SET MULTI_USER;
DBCC CHECKCONSTRAINTS WITH ALL_CONSTRAINTS;`, note: 'Сначала скопируйте файлы базы целиком в другое место. База не открывается — ALTER DATABASE Bank SET EMERGENCY даст хотя бы прочитать и выгрузить данные. В учебном движке повреждений нет.' },
      { h: 'Когда база последний раз была точно цела', sql: `DBCC CHECKDB (Bank) WITH NO_INFOMSGS;
SELECT DATABASEPROPERTYEX(N'Bank', 'LastGoodCheckDbTime') AS LastGoodCheck;`, note: 'Копия, сделанная раньше этого времени, целая. Свойство есть с SQL Server 2016 SP2.' }
    ],
    tips: ['Настройте предупреждения Agent на ошибки 823, 824, 825 и уровни 19–25. Узнать о порче в тот же день — уже половина спасения.'],
    see: ['dbcc-checkdb', 'page-restore', 'err-824', 'alerts', 'restore-database', 'tail-log'], lesson: 'm31l2', page: RD + 'errors-events/mssqlserver-824-database-engine-error' });

  A({ id: 'dbcc-shrinkfile', title: 'DBCC SHRINKFILE', aka: ['сжать файл', 'уменьшить журнал', 'уменьшить ldf', 'вернуть место на диск', 'TRUNCATEONLY', 'EMPTYFILE'],
    short: 'Уменьшает один файл базы до указанного размера',
    syntax: `DBCC SHRINKFILE (логическое_имя [, размер_МБ] [, TRUNCATEONLY | NOTRUNCATE])
DBCC SHRINKFILE (логическое_имя, EMPTYFILE)      -- перенести всё в другие файлы группы`,
    params: [
      ['размер_МБ', 'до скольких мегабайт. Меньше, чем занято, не получится'],
      ['TRUNCATEONLY', 'отрезать только свободный хвост, ничего не перемещая. Индексы не страдают'],
      ['EMPTYFILE', 'освободить файл перед удалением (<code>ALTER DATABASE … REMOVE FILE</code>)']
    ],
    body: '<p>Для журнала — нормальная <b>разовая</b> операция после аварийного роста. Для файла данных — почти всегда вред: читайте «Почему не надо сжимать базу».</p>',
    examples: [
      { h: 'Вернуть журналу обычный размер', write: true, setup: `BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT;
UPDATE Transactions SET Description = REPLICATE(N'x', 100);
UPDATE Transactions SET Description = REPLICATE(N'y', 100);`, sql: `SELECT name, size / 128 AS SizeMB FROM sys.database_files WHERE type_desc = 'LOG';
BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\Bank.trn' WITH INIT;
DBCC SHRINKFILE (Bank_log, 8);
SELECT name, size / 128 AS SizeMB FROM sys.database_files WHERE type_desc = 'LOG';` },
      { h: 'Освободить файл и удалить его', write: true, setup: `ALTER DATABASE Bank ADD FILE (NAME = Bank2, FILENAME = 'D:\\SQL\\Data\\Bank2.ndf', SIZE = 64MB);`, sql: `DBCC SHRINKFILE (Bank2, EMPTYFILE);
ALTER DATABASE Bank REMOVE FILE Bank2;
SELECT name FROM sys.database_files;` }
    ],
    tips: ['Журнал не уменьшается? Активна его последняя часть. Сделайте копию журнала ещё раз и повторите.', 'Уменьшили, а завтра он опять такой же — значит, столько ему и нужно. Оставьте в покое.'],
    see: ['shrink-warning', 'log-full', 'dbcc-sqlperf', 'database-files-alter'], lesson: 'm31l2', page: DB + 'dbcc-shrinkfile-transact-sql' });

  A({ id: 'shrink-warning', title: 'SHRINK: почему не надо сжимать базу', aka: ['DBCC SHRINKDATABASE', 'AUTO_SHRINK', 'уменьшить базу', 'фрагментация после сжатия'],
    short: 'Сжатие файла данных рвёт индексы, а место всё равно понадобится снова',
    syntax: `DBCC SHRINKDATABASE (база [, свободный_процент])       -- все файлы
ALTER DATABASE база SET AUTO_SHRINK OFF                 -- должно быть выключено`,
    body: `<p>Сжатие берёт страницы с конца файла и кладёт на первые свободные места в начале. Порядок страниц в индексах становится случайным: фрагментация взлетает почти до 100%.</p>
<p>Дальше обычно запускают перестройку индексов, ей нужно место — и файл вырастает снова. Круг замкнулся, диск работал зря.</p>
<p><b>Когда можно:</b> удалили навсегда большой кусок данных, место нужно соседям, и расти обратно база не будет. Тогда один раз: <code>SHRINKFILE</code>, потом <code>REORGANIZE</code>.</p>`,
    examples: [
      { h: 'Что происходит с индексами', write: true, sql: `ALTER INDEX PK_Transactions ON dbo.Transactions REBUILD;
SELECT N'до сжатия' AS Moment, avg_fragmentation_in_percent AS Fragm
FROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'dbo.Transactions'), 1, NULL, 'LIMITED');

DBCC SHRINKDATABASE (Bank) WITH NO_INFOMSGS;
SELECT N'после сжатия' AS Moment, avg_fragmentation_in_percent AS Fragm
FROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'dbo.Transactions'), 1, NULL, 'LIMITED');` },
      { h: 'Где включено автосжатие', write: true, setup: 'ALTER DATABASE Sewing SET AUTO_SHRINK ON;', sql: `SELECT name FROM sys.databases WHERE is_auto_shrink_on = 1;
ALTER DATABASE Sewing SET AUTO_SHRINK OFF;` }
    ],
    tips: ['Пустое место внутри файла — не потеря, а запас. База берёт его без расширения файла, и это быстрее.'],
    see: ['dbcc-shrinkfile', 'index-reorganize', 'disk-full', 'database-options'], lesson: 'm31l2', page: DB + 'dbcc-shrinkdatabase-transact-sql' });

  A({ id: 'index-rebuild', title: 'ALTER INDEX … REBUILD', aka: ['перестроить индекс', 'ребилд', 'ONLINE = ON', 'RESUMABLE', 'FILLFACTOR', 'дефрагментация'],
    short: 'Создаёт индекс заново: убирает фрагментацию, обновляет его статистику',
    syntax: `ALTER INDEX { имя | ALL } ON таблица REBUILD
    [PARTITION = n]
    [WITH (FILLFACTOR = 90, ONLINE = ON, MAXDOP = 2, SORT_IN_TEMPDB = ON,
           DATA_COMPRESSION = PAGE, RESUMABLE = ON, MAX_DURATION = 60 MINUTES)]`,
    params: [
      ['ONLINE = ON', 'не закрывать таблицу. Только Enterprise (и Developer)'],
      ['без ONLINE', 'таблица закрыта до конца перестройки'],
      ['RESUMABLE = ON', 'можно остановить и продолжить завтра. С SQL Server 2017, вместе с <code>ONLINE</code>'],
      ['FILLFACTOR', 'оставить на страницах свободное место. Без явной причины не трогайте: 100 — правильно'],
      ['место', 'нужно примерно столько же, сколько занимает индекс']
    ],
    body: '<p>Заодно обновляет статистику этого индекса с полным чтением. Обычно именно это, а не фрагментация, и ускоряет запросы после ночного обслуживания.</p>',
    examples: [
      { h: 'Перестроить самый рваный', write: true, sql: `SELECT i.name, CAST(s.avg_fragmentation_in_percent AS int) AS Fragm, s.page_count
FROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'dbo.Transactions'), NULL, NULL, 'LIMITED') s
JOIN sys.indexes i ON i.object_id = s.object_id AND i.index_id = s.index_id;

ALTER INDEX PK_Transactions ON dbo.Transactions REBUILD;

SELECT CAST(avg_fragmentation_in_percent AS int) AS Fragm
FROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'dbo.Transactions'), 1, NULL, 'LIMITED');` },
      { h: 'Перестроить таблицу со сжатием страниц', write: true, sql: `ALTER TABLE dbo.Transactions REBUILD WITH (DATA_COMPRESSION = PAGE);
SELECT data_compression_desc, rows FROM sys.partitions WHERE object_id = OBJECT_ID(N'dbo.Transactions');`, note: 'ALTER TABLE … REBUILD перестраивает саму таблицу — кучу или кластеризованный индекс.' }
    ],
    tips: ['В модели FULL перестройка целиком пишется в журнал. Копируйте его чаще в эту ночь.', 'После <code>REBUILD</code> отдельно обновлять статистику этого индекса не нужно: выборка сделает её хуже.'],
    see: ['index-reorganize', 'index-maintenance', 'alter-index', 'fill-factor', 'dm-db-index-physical-stats'], lesson: 'm31l1', page: RD + 'indexes/reorganize-and-rebuild-indexes' });

  A({ id: 'index-reorganize', title: 'ALTER INDEX … REORGANIZE', aka: ['реорганизовать индекс', 'дефрагментация без остановки', 'REBUILD или REORGANIZE'],
    short: 'Приводит в порядок страницы индекса на месте; таблица остаётся доступной',
    syntax: 'ALTER INDEX { имя | ALL } ON таблица REORGANIZE\n    [PARTITION = n] [WITH (LOB_COMPACTION = ON)]',
    params: [
      ['доступность', 'таблица работает во всех редакциях'],
      ['прервать', 'можно в любой момент, сделанное останется'],
      ['статистика', '<b>не</b> обновляется — сделайте это отдельно'],
      ['columnstore', 'удаляет помеченные строки и склеивает мелкие группы']
    ],
    body: `<table><tr><th></th><th>REBUILD</th><th>REORGANIZE</th></tr>
<tr><td>Что делает</td><td>создаёт индекс заново</td><td>переставляет страницы</td></tr>
<tr><td>Таблица доступна</td><td>только с ONLINE (Enterprise)</td><td>всегда</td></tr>
<tr><td>Статистика</td><td>обновляется</td><td>нет</td></tr>
<tr><td>Прервали</td><td>всё откатится (кроме RESUMABLE)</td><td>сделанное сохранится</td></tr>
<tr><td>Лишнее место</td><td>нужно</td><td>почти нет</td></tr></table>`,
    examples: [
      { h: 'Реорганизация и статистика', write: true, sql: `ALTER INDEX ALL ON dbo.Loans REORGANIZE;
UPDATE STATISTICS dbo.Loans;
SELECT i.name, CAST(s.avg_fragmentation_in_percent AS decimal(5, 1)) AS Fragm
FROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'dbo.Loans'), NULL, NULL, 'LIMITED') s
JOIN sys.indexes i ON i.object_id = s.object_id AND i.index_id = s.index_id;` },
      { h: 'REORGANIZE и REBUILD рядом', write: true, sql: `ALTER INDEX PK_Transactions ON dbo.Transactions REORGANIZE;
SELECT N'REORGANIZE' AS Method, avg_fragmentation_in_percent AS Fragm
FROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'dbo.Transactions'), 1, NULL, 'LIMITED');
ALTER INDEX PK_Transactions ON dbo.Transactions REBUILD;
SELECT N'REBUILD' AS Method, avg_fragmentation_in_percent AS Fragm
FROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'dbo.Transactions'), 1, NULL, 'LIMITED');` }
    ],
    see: ['index-rebuild', 'index-maintenance', 'update-statistics', 'columnstore-index'], lesson: 'm31l1', page: RD + 'indexes/reorganize-and-rebuild-indexes' });

  A({ id: 'index-maintenance', title: 'Когда обслуживать индексы', aka: ['5 и 30 процентов', 'порог фрагментации', 'надо ли перестраивать индексы', 'ночное обслуживание'],
    short: 'Какие индексы трогать, какие нет, и почему статистика важнее фрагментации',
    syntax: `меньше 1000 страниц          → не трогать
фрагментация до 5%            → не трогать
от 5 до 30%                   → REORGANIZE
больше 30%                    → REBUILD
-- известные пороги, с которых начинают; дальше решают по замерам`,
    body: `<p>Фрагментация мешает, когда индекс читают <b>подряд</b> большими кусками с обычного диска. На быстрых SSD и при поиске по одной строке разницы почти нет. Microsoft сейчас советует не держаться за круглые пороги, а измерить: ускорились ли запросы после обслуживания.</p>
<p>Важнее заполненность страниц (<code>avg_page_space_used_in_percent</code>): полупустые страницы занимают вдвое больше памяти.</p>`,
    examples: [
      { h: 'Составить список работ', write: true, setup: `CREATE INDEX IX_Tr_Account ON Transactions (AccountID);
CREATE INDEX IX_Tr_Date ON Transactions (TransDate) INCLUDE (Amount);
UPDATE Transactions SET TransDate = DATEADD(minute, 1, TransDate) WHERE TransactionID % 3 = 0;`, sql: `SELECT i.name AS IndexName, s.page_count,
    CAST(s.avg_fragmentation_in_percent AS decimal(5, 1)) AS Fragm,
    CASE WHEN s.avg_fragmentation_in_percent < 5 THEN N'не трогать'
         WHEN s.avg_fragmentation_in_percent <= 30 THEN 'ALTER INDEX ' + QUOTENAME(i.name) + ' ON dbo.' + QUOTENAME(OBJECT_NAME(i.object_id)) + ' REORGANIZE;'
         ELSE 'ALTER INDEX ' + QUOTENAME(i.name) + ' ON dbo.' + QUOTENAME(OBJECT_NAME(i.object_id)) + ' REBUILD;' END AS Todo
FROM sys.dm_db_index_physical_stats(DB_ID(), NULL, NULL, NULL, 'LIMITED') s
JOIN sys.indexes i ON i.object_id = s.object_id AND i.index_id = s.index_id
WHERE i.index_id > 0 AND s.page_count > 10       -- на рабочей базе — 1000
ORDER BY Fragm DESC;` }
    ],
    tips: ['Не хватает ночи — откажитесь от перестройки, но не от статистики.', 'Готовые скрипты Ola Hallengren делают ровно это и учитывают десятки мелочей. Свой писать незачем.'],
    see: ['index-rebuild', 'index-reorganize', 'index-fragmentation', 'update-statistics', 'maintenance-plan'], lesson: 'm31l1', page: RD + 'indexes/reorganize-and-rebuild-indexes' });

  A({ id: 'update-statistics', title: 'UPDATE STATISTICS, sp_updatestats', aka: ['обновить статистику', 'FULLSCAN', 'запрос стал медленным после загрузки', 'sp_updatestats'],
    short: 'Обновляет статистику, чтобы сервер верно оценивал число строк',
    syntax: `UPDATE STATISTICS таблица [имя_статистики | имя_индекса]
    [WITH FULLSCAN | SAMPLE n PERCENT | RESAMPLE [, NORECOMPUTE] [, COLUMNS | INDEX]]

EXEC sp_updatestats        -- все таблицы базы, где что-то изменилось`,
    params: [
      ['без WITH', 'сервер сам выберет размер выборки'],
      ['FULLSCAN', 'прочитать все строки: точно, но долго'],
      ['SAMPLE', 'часть строк'],
      ['NORECOMPUTE', 'больше не обновлять автоматически. Почти никогда не нужно']
    ],
    body: `<p>Сервер обновляет статистику и сам, когда накопится достаточно изменений. С SQL Server 2016 (уровень совместимости 130) порог для больших таблиц — квадратный корень из «1000 × число строк»: для двух миллионов строк это около 45 тысяч изменений. Раньше было 20% таблицы, то есть 400 тысяч.</p>
<p>Вручную обновляют после большой загрузки и ночью по расписанию.</p>`,
    examples: [
      { h: 'После загрузки', write: true, setup: `CREATE STATISTICS st_Status ON Loans (Status);
UPDATE Loans SET Status = N'Закрыт' WHERE Status = N'Активен' AND LoanID % 2 = 0;`, sql: `SELECT s.name, p.last_updated, p.rows, p.rows_sampled, p.modification_counter
FROM sys.stats s CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) p
WHERE s.object_id = OBJECT_ID(N'dbo.Loans') AND s.name = N'st_Status';

UPDATE STATISTICS dbo.Loans st_Status WITH FULLSCAN;

SELECT p.modification_counter, p.rows_sampled
FROM sys.stats s CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) p
WHERE s.object_id = OBJECT_ID(N'dbo.Loans') AND s.name = N'st_Status';` },
      { h: 'Насколько она свежая', sql: `SELECT OBJECT_NAME(s.object_id) AS TableName, s.name, p.last_updated, p.modification_counter
FROM sys.stats s
JOIN sys.tables t ON t.object_id = s.object_id
CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) p
ORDER BY p.modification_counter DESC, TableName;` }
    ],
    tips: ['Обновление заставляет сервер заново строить планы. Каждые пять минут — уже вред.', '«Вчера работало за секунду, сегодня за час» — первым делом проверьте дату статистики.'],
    see: ['statistics', 'create-statistics', 'dbcc-show-statistics', 'sys-stats', 'index-maintenance'], lesson: 'm31l1', page: 't-sql/statements/update-statistics-transact-sql' });

  A({ id: 'create-statistics', title: 'CREATE STATISTICS, DROP STATISTICS', aka: ['создать статистику', 'статистика по двум столбцам', 'фильтрованная статистика'],
    short: 'Создаёт статистику по столбцам вручную',
    syntax: `CREATE STATISTICS имя ON таблица (столбец [, …])
    [WHERE условие]
    [WITH FULLSCAN | SAMPLE n PERCENT [, NORECOMPUTE] [, INCREMENTAL = ON]]
DROP STATISTICS таблица.имя`,
    params: [
      ['один столбец', 'обычно не нужно: сервер создаст сам при первом запросе (<code>AUTO_CREATE_STATISTICS</code>)'],
      ['несколько столбцов', 'когда они связаны: город и область. Сам сервер такую не создаёт'],
      ['WHERE', 'статистика по части строк: точнее для редких значений']
    ],
    examples: [
      { h: 'Связанные столбцы', write: true, sql: `CREATE STATISTICS st_City_Type ON dbo.Clients (City, ClientType) WITH FULLSCAN;
DBCC SHOW_STATISTICS ('dbo.Clients', st_City_Type) WITH DENSITY_VECTOR;
DROP STATISTICS dbo.Clients.st_City_Type;`, note: 'Плотность для пары столбцов: единица, делённая на число разных сочетаний.' },
      { h: 'Статистика по редким строкам', write: true, sql: `CREATE STATISTICS st_Overdue ON dbo.Loans (DaysOverdue) WHERE DaysOverdue > 0 WITH FULLSCAN;
SELECT name, has_filter, filter_definition FROM sys.stats WHERE name = N'st_Overdue';` }
    ],
    see: ['update-statistics', 'dbcc-show-statistics', 'sys-stats', 'statistics'], lesson: 'm25l4', page: 't-sql/statements/create-statistics-transact-sql' });

  A({ id: 'dbcc-show-statistics', title: 'DBCC SHOW_STATISTICS', aka: ['посмотреть статистику', 'гистограмма', 'EQ_ROWS', 'почему сервер ошибся в оценке'],
    short: 'Показывает, что сервер знает о значениях столбца: сколько строк, как распределены',
    syntax: "DBCC SHOW_STATISTICS ('таблица', имя_статистики_или_индекса)\n    [WITH STAT_HEADER | DENSITY_VECTOR | HISTOGRAM]",
    params: [
      ['Updated, Rows, Rows Sampled', 'когда обновлена и сколько строк прочитали'],
      ['All density', '1 делить на число разных значений. Чем меньше, тем полезнее индекс'],
      ['RANGE_HI_KEY', 'верхнее значение шага гистограммы. Шагов не больше 200'],
      ['EQ_ROWS', 'сколько строк равно этому значению'],
      ['RANGE_ROWS', 'сколько строк между соседними шагами']
    ],
    body: '<p>Гистограмма есть только по <b>первому</b> столбцу. Оценка в плане сильно расходится с фактом — ищите своё значение здесь.</p>',
    examples: [
      { h: 'Как сервер видит города', write: true, sql: `CREATE STATISTICS st_City ON dbo.Clients (City) WITH FULLSCAN;
DBCC SHOW_STATISTICS ('dbo.Clients', st_City) WITH HISTOGRAM;` },
      { h: 'То же через представление — можно фильтровать', write: true, setup: 'CREATE STATISTICS st_City ON dbo.Clients (City) WITH FULLSCAN;', sql: `SELECT h.range_high_key, h.equal_rows
FROM sys.stats s
CROSS APPLY sys.dm_db_stats_histogram(s.object_id, s.stats_id) h
WHERE s.name = N'st_City' AND h.equal_rows > 10
ORDER BY h.equal_rows DESC;`, note: 'Представление появилось в SQL Server 2016 SP1 CU2.' }
    ],
    see: ['statistics', 'update-statistics', 'execution-plan', 'parameter-sniffing'], lesson: 'm25l4', page: DB + 'dbcc-show-statistics-transact-sql' });

  A({ id: 'dbcc-checkident', title: 'DBCC CHECKIDENT', aka: ['сбросить IDENTITY', 'начать нумерацию с 1', 'RESEED', 'автонумерация заново', 'дыры в номерах'],
    short: 'Показывает и меняет текущий номер автонумерации',
    syntax: `DBCC CHECKIDENT ('таблица', NORESEED)          -- только показать
DBCC CHECKIDENT ('таблица')                     -- поднять до максимума, если отстал
DBCC CHECKIDENT ('таблица', RESEED, число)      -- поставить своё`,
    params: [
      ['NORESEED', 'ничего не менять'],
      ['RESEED, n', 'если строки в таблице когда-то были и их удалили <code>DELETE</code>, следующий номер — <b>n + шаг</b>. Если таблица новая или очищена <code>TRUNCATE</code> — ровно <b>n</b>']
    ],
    examples: [
      { h: 'После DELETE нумерация продолжается', write: true, setup: `CREATE TABLE Queue (TicketID int IDENTITY(1, 1) PRIMARY KEY, Who nvarchar(30));
INSERT INTO Queue (Who) VALUES (N'Айгуль'), (N'Бакыт'), (N'Виктор');
DELETE FROM Queue;`, sql: `DBCC CHECKIDENT ('dbo.Queue', NORESEED);
DBCC CHECKIDENT ('dbo.Queue', RESEED, 0);
INSERT INTO Queue (Who) VALUES (N'Гульнара');
SELECT * FROM Queue;` },
      { h: 'Опасно: номер меньше занятых', write: true, expectError: true, setup: `CREATE TABLE Queue (TicketID int IDENTITY(1, 1) PRIMARY KEY, Who nvarchar(30));
INSERT INTO Queue (Who) VALUES (N'Айгуль'), (N'Бакыт'), (N'Виктор');`, sql: `DBCC CHECKIDENT ('dbo.Queue', RESEED, 1);
INSERT INTO Queue (Who) VALUES (N'Гульнара');` }
    ],
    tips: ['Дырки в номерах — это нормально, «закрывать» их не нужно. Нужна сплошная нумерация документов — ведите её отдельно.', '<code>TRUNCATE TABLE</code> сбрасывает номер сам.'],
    see: ['identity', 'truncate-table', 'ident-current', 'sys-identity-columns'], lesson: 'm17l3', page: DB + 'dbcc-checkident-transact-sql' });
})();
