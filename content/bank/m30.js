/* Модуль 30: игры, тренажёр и экзамен. Формат — docs/КОНТЕНТ.md и начало content/games.js */
COURSE.addBank('m30', {
  games: {
    tables: {
      m30files: { cols: ['N', 'Kind', 'Made'], rows: [[1, 'полная', '00:00'], [2, 'журнал', '03:00'], [3, 'разностная', '06:00'], [4, 'журнал', '08:00'], [5, 'разностная', '10:00'], [6, 'журнал', '11:00'], [7, 'журнал', '12:00']] }
    },
    cards: [
      ['Полная копия', 'Вся база в одном файле. С неё начинается любое восстановление', 'Ксерокопия всей тетради'],
      ['Разностная копия', 'Всё, что изменилось после последней полной копии', 'Ксерокопия только исправленных страниц'],
      ['Копия журнала', 'Записи обо всех изменениях после предыдущей копии журнала', 'Очередная страница кассовой книги'],
      ['NORECOVERY', 'База ещё не готова: принесу следующий файл', 'Шкаф собирают дальше, вещи пока не кладём'],
      ['STOPAT', 'Применить журнал только до указанного времени', 'Остановить запись за минуту до аварии'],
      ['COPY_ONLY', 'Копия вне плана: на разностные не влияет', 'Копия для соседа, в свою папку её не подшиваем'],
      ['Хвост журнала', 'Изменения, которых ещё нет ни в одной копии', 'Последние чеки, не вписанные в отчёт'],
      ['RPO', 'За какое время можно потерять данные', 'Сколько минут работы готовы переделать'],
      ['RTO', 'За какое время базу надо поднять', 'Через сколько касса снова откроется']
    ],
    words: [['BACKUP', 'Команда: сделать резервную копию'], ['RESTORE', 'Команда: восстановить из файла'], ['FULL', 'Модель, при которой журнал хранится до своей копии'], ['SIMPLE', 'Модель, при которой журнал затирается сам'], ['STOPAT', 'Параметр: остановиться на указанном времени'], ['LOG', 'BACKUP … — скопировать журнал'], ['MOVE', 'Положить файлы новой базы в другое место'], ['REPLACE', 'Записать поверх существующей базы'], ['INIT', 'Начать файл копии заново'], ['RPO', 'Допустимая потеря данных, три буквы'], ['RTO', 'Допустимый простой, три буквы']],
    tasks: [
      ['build', 'Соберите команду: полная копия, файл начать заново', "BACKUP DATABASE | Bank | TO DISK = N'C:\\SQL\\Backup\\Bank.bak' | WITH | INIT", ['FROM DISK', 'DIFFERENTIAL'], 'Копию пишут TO DISK, читают FROM DISK.'],
      ['build', 'Соберите команду: внеплановая копия для программистов', "BACKUP DATABASE | Bank | TO DISK = N'\\\\nas\\dev\\Bank.bak' | WITH | COPY_ONLY", ['NORECOVERY', 'BACKUP LOG'], 'COPY_ONLY не сбивает основу для разностных копий.'],
      ['gap', 'Включите модель, в которой можно вернуться на любую минуту', 'ALTER DATABASE Bank SET {RECOVERY} {FULL}', ['SIMPLE', 'BACKUP'], 'После этого сразу нужна полная копия: с неё начинается цепочка журналов.'],
      ['gap', 'Верните базу из копии поверх испорченной', "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\b.bak'; USE {master}; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\b.bak' WITH {REPLACE}", ['Bank', 'INIT', 'COPY_ONLY'], 'Из восстанавливаемой базы нужно выйти, а REPLACE разрешает затереть текущие данные.'],
      ['res', "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\b.bak';\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\b.bak';\nSELECT MAX(position) FROM msdb.dbo.backupset;", ['1', '0'], 'INIT не написан, поэтому вторая копия дописалась в тот же файл под номером 2.'],
      ['res', "SELECT recovery_model_desc\nFROM sys.databases\nWHERE name = 'msdb';", ['FULL', 'BULK_LOGGED'], 'У msdb по умолчанию SIMPLE: вернуть её можно только на время копии.'],
      ['rows', 'Базу восстанавливают на 12:00. Какие файлы понадобятся?', 'm30files', "Kind = N'полная' OR Made >= '10:00'", 'Полная, последняя разностная и журналы после неё. Остальное уже есть внутри разностной.'],
      ['rows', 'Файл разностной копии за 10:00 не читается. Что взять, чтобы вернуться на 12:00?', 'm30files', "Kind = N'полная' OR N = 3 OR (Kind = N'журнал' AND Made > '06:00')", 'Берём предыдущую разностную и все журналы после неё подряд.'],
      ['order', 'В 14:20 испортили всю базу. Что за чем?', ['Узнать точное время ошибки', 'Скопировать хвост журнала', 'Восстановить полную копию WITH NORECOVERY', 'Применить журнал WITH STOPAT', 'Проверить данные', 'Сделать новую полную копию'], 'Хвост — раньше восстановления: RESTORE затрёт журнал.'],
      ['bug', 'Журнал не применяется: ошибка 3117. Какая строка виновата?', ['USE master;', "RESTORE DATABASE Bank FROM DISK = N'full.bak' WITH REPLACE;", "RESTORE LOG Bank FROM DISK = N'log.trn' WITH RECOVERY;"], 1, 'Нет NORECOVERY: база уже открылась, и добавить к ней журнал нельзя.'],
      ['bug', 'Каждую ночь копия читается, а утром диск почти полон. Что исправить?', ['BACKUP DATABASE Bank', "TO DISK = N'D:\\Backup\\Bank.bak'", 'WITH NOINIT, CHECKSUM;'], 2, 'NOINIT дописывает новую копию к старым. Для одного файла на каждый день нужен INIT или имя файла с датой.'],
      ['pairs', 'Соедините ошибку и причину', [['3101', 'с базой кто-то работает'], ['3117', 'базу открыли раньше времени'], ['3159', 'хвост журнала не скопирован'], ['4214', 'нет полной копии']], 'Номер ошибки почти всегда подсказывает следующий шаг.'],
      ['sort', 'Что относится к RPO, а что к RTO?', [['RPO: сколько потеряем', ['копия журнала каждые 5 минут', 'переделаем час работы']], ['RTO: сколько простоим', ['база 500 ГБ поднимается 3 часа', 'касса закрыта до обеда', 'администратор едет из дома']]], 'RPO — про данные, RTO — про время простоя.'],
      ['tf', 'Полная копия освобождает место в журнале транзакций', false, 'Журнал освобождает только BACKUP LOG (а в модели SIMPLE — сам сервер).'],
      ['tf', 'База tempdb в копировании не нуждается', true, 'Она создаётся заново при каждом запуске сервера, и BACKUP для неё запрещён.'],
      ['q', 'Моментальный снимок базы (database snapshot) — это…', ['быстрый путь назад на том же сервере', 'полноценная резервная копия', 'копия журнала', 'картинка со схемой базы'], 'Погибнет база — погибнет и снимок. Он помогает только перед рискованной правкой.']
    ]
  },
  trainer: [
    {
      id: 't30-1', level: 1, title: 'Кого не вернуть на минуту', tags: ['recovery model'], write: true,
      setup: 'ALTER DATABASE Sewing SET RECOVERY SIMPLE;\nALTER DATABASE Cargo SET RECOVERY BULK_LOGGED;',
      text: '<p>Выведите имена баз (<code>name</code> из <code>sys.databases</code>), которые работают в модели <code>SIMPLE</code>. Базу <code>tempdb</code> не показывайте.</p>',
      solution: "SELECT name\nFROM sys.databases\nWHERE recovery_model_desc = N'SIMPLE'\n  AND name <> N'tempdb';",
      check: { result: true },
      wrong: ["SELECT name FROM sys.databases WHERE recovery_model_desc = N'SIMPLE';", "SELECT name FROM sys.databases WHERE recovery_model_desc <> N'FULL' AND name <> N'tempdb';"],
      alsoOk: ['SELECT name FROM sys.databases WHERE recovery_model = 3 AND database_id <> 2;']
    },
    {
      id: 't30-2', level: 1, title: 'Разностная в полдень', tags: ['BACKUP'], write: true,
      setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nUPDATE Clients SET Phone = '+996700112233' WHERE ClientID = 2;",
      text: '<p>Ночью сделали полную копию базы <code>Bank</code>. Сейчас полдень, пора делать <b>разностную</b>. Сохраните её в <code>C:\\SQL\\Backup\\Bank_diff.bak</code>.</p>',
      solution: "BACKUP DATABASE Bank\nTO DISK = N'C:\\SQL\\Backup\\Bank_diff.bak'\nWITH DIFFERENTIAL, INIT;",
      probe: [
        { sql: 'SELECT s.type, f.physical_device_name FROM msdb.dbo.backupset s JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = s.media_set_id WHERE s.backup_set_id > 1;', msg: 'Нужна одна новая копия, разностная (I)' }
      ],
      wrong: ["BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH INIT;", "BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH INIT;"],
      alsoOk: ["BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank_diff.bak' WITH DIFFERENTIAL, COMPRESSION, CHECKSUM;"]
    },
    {
      id: 't30-3', level: 2, title: 'База застряла', tags: ['RESTORE'], write: true,
      setup: "USE master;\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE;",
      text: '<p>Коллега восстановил базу <code>Bank</code> и ушёл. Никто не может войти: ошибка 927, состояние — <code>RESTORING</code>. Вы проверили: других файлов применять не нужно. Перейдите в <code>master</code> и откройте базу.</p>',
      solution: 'USE master;\nRESTORE DATABASE Bank WITH RECOVERY;',
      probe: [
        { sql: "USE master; SELECT name, state_desc FROM sys.databases WHERE name = N'Bank';", msg: 'База всё ещё закрыта' },
        'SELECT COUNT(*) AS Cnt FROM Bank.dbo.Clients;'
      ],
      hint: 'Файл указывать не нужно: скажите серверу, что это всё.',
      wrong: ['USE master; ALTER DATABASE Bank SET MULTI_USER;', 'USE master; RESTORE DATABASE Bank WITH NORECOVERY;'],
      alsoOk: ["USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH REPLACE;"]
    },
    {
      id: 't30-4', level: 2, title: 'Вторая копия в файле', tags: ['RESTORE', 'FILE'], write: true,
      setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_week.bak' WITH INIT, NAME = N'Понедельник';\nUPDATE Clients SET Phone = '+996700112233' WHERE ClientID = 2;\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_week.bak' WITH NAME = N'Вторник';\nDELETE FROM CurrencyRates;\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_week.bak' WITH NAME = N'Среда';",
      text: '<p>Копии за неделю дописывали в один файл <code>C:\\SQL\\Backup\\Bank_week.bak</code>. В среду таблица курсов уже была пустой, а во вторник — ещё целой. Посмотрите, что лежит в файле, и верните базу <code>Bank</code> из копии с именем <b>Вторник</b>. Журнал сохранять не нужно.</p>',
      solution: "USE master;\nRESTORE HEADERONLY FROM DISK = N'C:\\SQL\\Backup\\Bank_week.bak';\n\nRESTORE DATABASE Bank\nFROM DISK = N'C:\\SQL\\Backup\\Bank_week.bak'\nWITH FILE = 2, REPLACE;",
      probe: [
        { sql: 'USE master; SELECT COUNT(*) AS Rates FROM Bank.dbo.CurrencyRates;', msg: 'Таблица курсов пустая: это копия за среду' },
        { sql: 'SELECT ClientID, Phone FROM Bank.dbo.Clients WHERE ClientID = 2;', msg: 'Телефон клиента 2 сменили между понедельником и вторником' }
      ],
      hint: 'Номер копии — столбец Position в RESTORE HEADERONLY. В RESTORE его передают через FILE = n.',
      wrong: ["USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_week.bak' WITH REPLACE;", "USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_week.bak' WITH FILE = 3, REPLACE;"]
    },
    {
      id: 't30-5', level: 3, title: 'База занята', tags: ['RESTORE', 'SINGLE_USER'], write: true,
      setup: "BACKUP DATABASE Shop TO DISK = N'C:\\SQL\\Backup\\Shop.bak' WITH INIT;\nDELETE FROM Shop.dbo.Stock;",
      text: '<p>В базе <code>Shop</code> стёрли остатки склада (<code>Stock</code>). Копия <code>C:\\SQL\\Backup\\Shop.bak</code> свежая, журнал сохранять не нужно. Но <code>RESTORE</code> отвечает ошибкой 3101: с базой работают люди. Отключите их, отменив незавершённые транзакции, верните базу из копии и снова откройте её для всех.</p>',
      solution: "USE master;\nALTER DATABASE Shop SET SINGLE_USER WITH ROLLBACK IMMEDIATE;\n\nRESTORE DATABASE Shop\nFROM DISK = N'C:\\SQL\\Backup\\Shop.bak'\nWITH REPLACE;\n\nALTER DATABASE Shop SET MULTI_USER;",
      probe: [
        { sql: 'USE master; SELECT COUNT(*) AS StockRows FROM Shop.dbo.Stock;', msg: 'Остатки склада не вернулись' },
        { sql: "SELECT user_access_desc, state_desc FROM sys.databases WHERE name = N'Shop';", msg: 'База должна быть открыта для всех' }
      ],
      hint: 'ALTER DATABASE … SET SINGLE_USER WITH ROLLBACK IMMEDIATE — до восстановления, SET MULTI_USER — после.',
      wrong: ["USE master; RESTORE DATABASE Shop FROM DISK = N'C:\\SQL\\Backup\\Shop.bak' WITH REPLACE;", 'USE master; ALTER DATABASE Shop SET SINGLE_USER WITH ROLLBACK IMMEDIATE;'],
      alsoOk: ["USE master; KILL 58; KILL 61; KILL 63; RESTORE DATABASE Shop FROM DISK = N'C:\\SQL\\Backup\\Shop.bak' WITH REPLACE;"]
    },
    {
      id: 't30-6', level: 4, title: 'Что изменилось с ночи', tags: ['RESTORE', 'MOVE', 'JOIN'], write: true,
      setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_night.bak' WITH INIT;\nUPDATE Accounts SET Balance = Balance + 1000 WHERE AccountID IN (1002, 1040, 1177);\nUPDATE Accounts SET Balance = 0 WHERE AccountID = 1006;",
      text: '<p>Клиент утверждает, что ночью остаток был другим. Поднимите ночную копию <code>C:\\SQL\\Backup\\Bank_night.bak</code> рядом, под именем <code>Bank_night</code> (файлы — <code>C:\\SQL\\Data\\Bank_night.mdf</code> и <code>C:\\SQL\\Data\\Bank_night_log.ldf</code>).</p>' +
        '<p>Затем выведите счета, у которых остаток в <code>Bank</code> сейчас отличается от ночного: <code>AccountID</code>, ночной остаток <code>Night</code>, нынешний <code>Now</code>. Базу <code>Bank_night</code> оставьте: она ещё пригодится проверке.</p>',
      solution: "USE master;\nRESTORE DATABASE Bank_night\nFROM DISK = N'C:\\SQL\\Backup\\Bank_night.bak'\nWITH MOVE N'Bank' TO N'C:\\SQL\\Data\\Bank_night.mdf',\n     MOVE N'Bank_log' TO N'C:\\SQL\\Data\\Bank_night_log.ldf';\n\nSELECT n.AccountID, o.Balance AS Night, n.Balance AS Now\nFROM Bank.dbo.Accounts n\nJOIN Bank_night.dbo.Accounts o ON o.AccountID = n.AccountID\nWHERE o.Balance <> n.Balance;",
      probe: ["USE master; SELECT name, state_desc FROM sys.databases WHERE name LIKE N'Bank%';"],
      check: { result: true, names: true },
      hint: 'Таблицы из разных баз соединяются обычным JOIN, если написать имя полностью: Bank_night.dbo.Accounts.',
      wrong: ["USE master; RESTORE DATABASE Bank_night FROM DISK = N'C:\\SQL\\Backup\\Bank_night.bak' WITH MOVE N'Bank' TO N'C:\\SQL\\Data\\Bank_night.mdf', MOVE N'Bank_log' TO N'C:\\SQL\\Data\\Bank_night_log.ldf'; SELECT n.AccountID, n.Balance AS Night, o.Balance AS Now FROM Bank.dbo.Accounts n JOIN Bank_night.dbo.Accounts o ON o.AccountID = n.AccountID WHERE o.Balance <> n.Balance;"]
    },
    {
      id: 't30-7', level: 5, title: 'Курсы стёрли, а банк работает', tags: ['STOPAT', 'MOVE', 'INSERT'], write: true,
      setup: "WAITFOR TIME '09:00';\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nWAITFOR TIME '10:40';\nINSERT INTO CurrencyRates (RateDate, Currency, Rate) VALUES ('20261102', 'USD', 87.05), ('20261102', 'EUR', 97.80), ('20261102', 'RUB', 1.098);\nWAITFOR TIME '11:00';\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_1100.trn' WITH INIT;\nWAITFOR TIME '11:20';\nDELETE FROM CurrencyRates;\nWAITFOR TIME '11:25';\nINSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate, Amount, InterestRate, TermMonths, Status, DaysOverdue)\nVALUES (7168, 45, 1, 17, '20261102', 120000, 20, 24, N'Активен', 0);\nWAITFOR TIME '11:40';",
      text: '<p>В 11:20 кто-то выполнил <code>DELETE FROM CurrencyRates</code> без условия. Банк работает дальше: в 11:25 выдали кредит 7168. Нужно вернуть в таблицу <b>все</b> курсы, включая добавленные в 10:40, и не остановить банк.</p>' +
        '<p>Есть полная копия <code>C:\\SQL\\Backup\\Bank_full.bak</code> (09:00) и копия журнала <code>C:\\SQL\\Backup\\Bank_1100.trn</code> (11:00). Сейчас 11:40. Вспомогательную базу назовите как хотите, её файлы кладите в <code>C:\\SQL\\Data\\</code>, а в конце удалите.</p>',
      solution: "USE master;\nRESTORE DATABASE Bank_tmp FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak'\nWITH MOVE N'Bank' TO N'C:\\SQL\\Data\\Bank_tmp.mdf',\n     MOVE N'Bank_log' TO N'C:\\SQL\\Data\\Bank_tmp_log.ldf',\n     NORECOVERY;\nRESTORE LOG Bank_tmp FROM DISK = N'C:\\SQL\\Backup\\Bank_1100.trn' WITH RECOVERY;\n\nINSERT INTO Bank.dbo.CurrencyRates (RateDate, Currency, Rate)\nSELECT RateDate, Currency, Rate\nFROM Bank_tmp.dbo.CurrencyRates;\n\nDROP DATABASE Bank_tmp;",
      probe: [
        { sql: 'USE master; SELECT RateDate, Currency, Rate FROM Bank.dbo.CurrencyRates;', msg: 'В таблице курсов должны быть все прежние строки и три строки от 10:40' },
        { sql: 'SELECT LoanID, Amount FROM Bank.dbo.Loans WHERE LoanID > 7166;', msg: 'Кредит, выданный в 11:25, пропал' },
        { sql: "SELECT COUNT(*) AS Extra FROM sys.databases WHERE name LIKE N'Bank[_]%';", msg: 'Вспомогательную базу нужно удалить' }
      ],
      hint: 'Подумайте, нужен ли здесь STOPAT: копия журнала сделана в 11:00, а курсы стёрли в 11:20.',
      explain: 'Копия журнала за 11:00 сделана до ошибки, и последние курсы в ней уже есть. Хвост журнала и STOPAT здесь лишние. Кроме стёртых курсов, рабочая база в порядке — её не трогаем.',
      wrong: ["USE master; RESTORE DATABASE Bank_tmp FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH MOVE N'Bank' TO N'C:\\SQL\\Data\\Bank_tmp.mdf', MOVE N'Bank_log' TO N'C:\\SQL\\Data\\Bank_tmp_log.ldf'; INSERT INTO Bank.dbo.CurrencyRates SELECT * FROM Bank_tmp.dbo.CurrencyRates; DROP DATABASE Bank_tmp;", "USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH REPLACE, NORECOVERY; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_1100.trn';"],
      alsoOk: ["USE master; DECLARE @t datetime = CONVERT(char(8), GETDATE(), 112) + ' 11:19'; BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_1140.trn'; RESTORE DATABASE B FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH MOVE N'Bank' TO N'C:\\SQL\\Data\\B.mdf', MOVE N'Bank_log' TO N'C:\\SQL\\Data\\B.ldf', NORECOVERY; RESTORE LOG B FROM DISK = N'C:\\SQL\\Backup\\Bank_1100.trn' WITH NORECOVERY; RESTORE LOG B FROM DISK = N'C:\\SQL\\Backup\\Bank_1140.trn' WITH STOPAT = @t, RECOVERY; INSERT INTO Bank.dbo.CurrencyRates SELECT * FROM B.dbo.CurrencyRates; DROP DATABASE B;"]
    }
  ],
  exam: [
    {
      id: 'ex-m30-1', pts: 2, title: 'Защитить базу перевозок', write: true,
      setup: 'ALTER DATABASE Cargo SET RECOVERY SIMPLE;',
      text: '<p>Базу <code>Cargo</code> никто никогда не копировал, и работает она в модели <code>SIMPLE</code>. Руководство хочет терять не больше 15 минут работы. Подготовьте базу и сделайте первые копии:</p>' +
        '<ol><li>включите подходящую модель восстановления;</li><li>полная копия с контрольной суммой (<code>CHECKSUM</code>) — в <code>D:\\Backup\\Cargo_full.bak</code>;</li><li>копия журнала — в <code>D:\\Backup\\Cargo_log.trn</code>.</li></ol>',
      solution: "ALTER DATABASE Cargo SET RECOVERY FULL;\n\nBACKUP DATABASE Cargo\nTO DISK = N'D:\\Backup\\Cargo_full.bak'\nWITH INIT, CHECKSUM;\n\nBACKUP LOG Cargo\nTO DISK = N'D:\\Backup\\Cargo_log.trn'\nWITH INIT;",
      probe: [
        { sql: "SELECT recovery_model_desc FROM sys.databases WHERE name = N'Cargo';", msg: 'Модель восстановления не подходит' },
        { sql: "SELECT s.type, f.physical_device_name FROM msdb.dbo.backupset s JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = s.media_set_id WHERE s.database_name = N'Cargo';", msg: 'Нужны две копии: полная и журнала' },
        { sql: "SELECT has_backup_checksums FROM msdb.dbo.backupset WHERE database_name = N'Cargo' AND type = 'D';", msg: 'Полная копия должна быть с CHECKSUM' }
      ],
      explain: '<p>Вернуться на любой момент позволяет модель <code>FULL</code>. Цепочка журналов начинается с полной копии, сделанной <b>после</b> переключения, поэтому порядок только такой. Дальше <code>BACKUP LOG</code> ставят в расписание каждые 15 минут.</p>',
      wrong: ["BACKUP DATABASE Cargo TO DISK = N'D:\\Backup\\Cargo_full.bak' WITH INIT, CHECKSUM; ALTER DATABASE Cargo SET RECOVERY FULL; BACKUP LOG Cargo TO DISK = N'D:\\Backup\\Cargo_log.trn' WITH INIT;", "ALTER DATABASE Cargo SET RECOVERY FULL; BACKUP DATABASE Cargo TO DISK = N'D:\\Backup\\Cargo_full.bak'; BACKUP LOG Cargo TO DISK = N'D:\\Backup\\Cargo_log.trn';", "BACKUP DATABASE Cargo TO DISK = N'D:\\Backup\\Cargo_full.bak' WITH INIT, CHECKSUM;"],
      alsoOk: ["USE master; ALTER DATABASE Cargo SET RECOVERY FULL; BACKUP DATABASE Cargo TO DISK = N'D:\\Backup\\Cargo_full.bak' WITH CHECKSUM, COMPRESSION, FORMAT; BACKUP LOG Cargo TO DISK = N'D:\\Backup\\Cargo_log.trn' WITH CHECKSUM;"]
    },
    {
      id: 'ex-m30-2', pts: 2, title: 'Четыре файла, один лишний', write: true,
      setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nUPDATE Clients SET Phone = '+996700000001' WHERE ClientID = 1;\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_diff1.bak' WITH INIT, DIFFERENTIAL;\nUPDATE Clients SET Phone = '+996700000002' WHERE ClientID = 2;\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_diff2.bak' WITH INIT, DIFFERENTIAL;\nUPDATE Clients SET Phone = '+996700000003' WHERE ClientID = 3;\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_log.trn' WITH INIT;\nUPDATE Accounts SET Balance = 0;",
      text: '<p>В <code>C:\\SQL\\Backup\\</code> лежат, в порядке создания: <code>Bank_full.bak</code> (полная), <code>Bank_diff1.bak</code> и <code>Bank_diff2.bak</code> (разностные), <code>Bank_log.trn</code> (журнал). После этого скрипт обнулил остатки на всех счетах, других изменений не было.</p>' +
        '<p>Верните базу <code>Bank</code> к моменту последней копии. Один из файлов не нужен — не применяйте его. Хвост журнала сохранять не требуется.</p>',
      solution: "USE master;\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE;\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_diff2.bak' WITH NORECOVERY;\nRESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_log.trn' WITH RECOVERY;",
      probe: [
        { sql: 'USE master; SELECT SUM(Balance) AS Total FROM Bank.dbo.Accounts;', msg: 'Остатки не вернулись' },
        { sql: 'SELECT ClientID, Phone FROM Bank.dbo.Clients WHERE ClientID < 5;', msg: 'Телефоны меняли между копиями: по ним видно, что какой-то файл пропущен' },
        { sql: 'SELECT restore_type, COUNT(*) AS Cnt FROM msdb.dbo.restorehistory GROUP BY restore_type;', msg: 'Применили лишний файл' }
      ],
      explain: '<p>Каждая разностная копия содержит всё с последней полной, поэтому нужна только самая свежая. Все команды, кроме последней, — с <code>NORECOVERY</code>.</p>',
      wrong: ["USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_diff1.bak' WITH NORECOVERY; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_diff2.bak' WITH NORECOVERY; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_log.trn' WITH RECOVERY;", "USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_diff2.bak' WITH RECOVERY;"],
      alsoOk: ["USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_diff2.bak' WITH NORECOVERY; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_log.trn' WITH NORECOVERY; RESTORE DATABASE Bank WITH RECOVERY;"]
    },
    {
      id: 'ex-m30-3', pts: 2, title: 'Ошибка внутри копии журнала', write: true,
      setup: "WAITFOR TIME '12:00';\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nWAITFOR TIME '14:40';\nUPDATE Clients SET Phone = '+996700112233' WHERE ClientID = 2;\nWAITFOR TIME '15:04';\nCREATE TABLE Shop.dbo.DutyLog (StopAt datetime NOT NULL);\nINSERT INTO Shop.dbo.DutyLog (StopAt) VALUES (GETDATE());\nWAITFOR TIME '15:05';\nUPDATE Employees SET Salary = 1;\nWAITFOR TIME '15:30';\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_1530.trn' WITH INIT;\nWAITFOR TIME '16:00';",
      text: '<p>В 15:05 всем сотрудникам поставили оклад 1. Есть полная копия <code>C:\\SQL\\Backup\\Bank_full.bak</code> (12:00) и копия журнала <code>C:\\SQL\\Backup\\Bank_1530.trn</code> (15:30). После 15:05 работы в базе не было, хвост журнала не нужен. Сейчас 16:00.</p>' +
        '<p>Верните базу <code>Bank</code> на <b>15:04</b>: правка телефона клиента 2, сделанная в 14:40, должна уцелеть. Дата и время последней хорошей минуты записаны в таблице <code>Shop.dbo.DutyLog</code> (одна строка, столбец <code>StopAt</code>), в переменную они уже прочитаны.</p>',
      starter: 'USE master;\nDECLARE @stop datetime = (SELECT StopAt FROM Shop.dbo.DutyLog);\n\n',
      solution: "USE master;\nDECLARE @stop datetime = (SELECT StopAt FROM Shop.dbo.DutyLog);\n\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak'\nWITH NORECOVERY, REPLACE;\nRESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_1530.trn'\nWITH STOPAT = @stop, RECOVERY;",
      probe: [
        { sql: 'USE master; SELECT EmployeeID, Salary FROM Bank.dbo.Employees;', msg: 'Оклады не те, что были в 15:04' },
        { sql: 'SELECT ClientID, Phone FROM Bank.dbo.Clients WHERE ClientID = 2;', msg: 'Правка от 14:40 потерялась' }
      ],
      hint: 'STOPAT = @stop пишется в RESTORE LOG.',
      explain: '<p>Ошибка записана внутри копии журнала, поэтому применять её целиком нельзя. <code>STOPAT</code> останавливает накат за минуту до ошибки. Полная копия — с <code>NORECOVERY</code>, иначе журнал не применится.</p>',
      wrong: ["USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_1530.trn' WITH RECOVERY;", "USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH REPLACE;"]
    },
    {
      id: 'ex-m30-4', pts: 2, title: 'Журнал без копий', write: true,
      setup: "ALTER DATABASE Sewing SET RECOVERY SIMPLE;\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH INIT;\nBACKUP DATABASE Shop TO DISK = N'C:\\SQL\\Backup\\Shop.bak' WITH INIT;\nBACKUP DATABASE Sewing TO DISK = N'C:\\SQL\\Backup\\Sewing.bak' WITH INIT;\nBACKUP DATABASE model TO DISK = N'C:\\SQL\\Backup\\model.bak' WITH INIT;\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank.trn' WITH INIT;",
      text: '<p>Найдите базы, у которых журнал может расти без конца: модель восстановления — <code>FULL</code>, а копий журнала в истории <code>msdb.dbo.backupset</code> нет <b>ни одной</b>. Выведите один столбец — имя базы.</p>',
      solution: "SELECT d.name\nFROM sys.databases d\nLEFT JOIN msdb.dbo.backupset b\n       ON b.database_name = d.name AND b.type = 'L'\nWHERE d.recovery_model_desc = N'FULL'\n  AND b.backup_set_id IS NULL;",
      check: { result: true },
      explain: '<p>Условие на вид копии стоит в <code>ON</code>: тогда базы без копий журнала останутся в результате с пустой правой частью, и их отберёт <code>IS NULL</code>. Базе в модели <code>SIMPLE</code> копия журнала не нужна: он очищается сам.</p>',
      wrong: ["SELECT d.name FROM sys.databases d LEFT JOIN msdb.dbo.backupset b ON b.database_name = d.name WHERE d.recovery_model_desc = N'FULL' AND b.backup_set_id IS NULL;", "SELECT d.name FROM sys.databases d LEFT JOIN msdb.dbo.backupset b ON b.database_name = d.name AND b.type = 'L' WHERE b.backup_set_id IS NULL;"],
      alsoOk: ["SELECT name FROM sys.databases WHERE recovery_model = 1 AND name NOT IN (SELECT database_name FROM msdb.dbo.backupset WHERE type = 'L');"]
    }
  ]
});
