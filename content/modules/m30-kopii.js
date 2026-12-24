/* Модуль 30. Резервные копии и восстановление */
COURSE.addModule({
  id: 'm30', num: 30, part: 'dba', title: 'Резервные копии и восстановление',
  short: 'Сделать копию, которой можно доверять, и вернуть базу — целиком, на нужную минуту или одну таблицу.',
  goal: '<p>Восстановить базу — главное, чего ждут от администратора. Остальное простят, это — нет. Здесь вы сделаете копии трёх видов, испортите данные и вернёте их: целиком, на минуту до ошибки, рядом под другим именем. В конце составите план копирования и проведёте учения.</p>',
  read: [
    ['Документация Microsoft: резервное копирование и восстановление', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/backup-restore/back-up-and-restore-of-sql-server-databases'],
    ['Документация Microsoft: модели восстановления', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/backup-restore/recovery-models-sql-server'],
    ['Документация Microsoft: BACKUP', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/backup-transact-sql'],
    ['Документация Microsoft: RESTORE', 'https://learn.microsoft.com/ru-ru/sql/t-sql/statements/restore-statements-transact-sql'],
    ['Документация Microsoft: копия заключительного фрагмента журнала', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/backup-restore/tail-log-backups-sql-server']
  ],
  lessons: [
    /* ==================== Урок 1 ==================== */
    {
      id: 'm30l1', title: 'Журнал и три вида копий', minutes: 17,
      steps: [
        {
          t: 'text', title: 'Вторник, 14:20',
          html: '<p>Сотрудник готовил отчёт и удалил таблицу с курсами валют. Думал, что работает на тестовом сервере, а был на рабочем. Транзакция уже завершена, <code>ROLLBACK</code> не поможет. Выручит только <b>резервная копия</b> (backup) — файл, из которого базу собирают заново.</p>' +
            '<p>Диски ломаются, люди ошибаются, вирусы шифруют файлы. Поэтому вопрос не «случится ли», а другой:</p>' +
            '<ul><li>сколько данных пропадёт;</li><li>сколько времени банк простоит.</li></ul>' +
            '<p>Оба ответа зависят от того, какие копии сделаны <b>заранее</b>.</p>' +
            '<div class="note"><b>Как устроены примеры.</b> Копии и восстановление здесь работают по-настоящему: испортили данные — вернули их из файла. Файлы лежат на учебном диске и живут, пока выполняется один запуск. Поэтому «сделали копию — испортили — восстановили» мы пишем одним скриптом.</div>'
        },
        {
          t: 'example', title: 'Полная копия', write: true,
          sql: "BACKUP DATABASE Bank\nTO DISK = N'C:\\SQL\\Backup\\Bank_full.bak'\nWITH INIT, COMPRESSION, CHECKSUM, STATS = 25;",
          after: '<p>Одна команда — и вся база лежит в файле. Пока копия делается, люди продолжают работать.</p>' +
            '<ul><li><code>INIT</code> — начать файл заново. Без него новая копия <b>допишется</b> к старым в тот же файл, и он будет расти.</li>' +
            '<li><code>COMPRESSION</code> — сжать: файл меньше, запись обычно быстрее, но процессор занят сильнее.</li>' +
            '<li><code>CHECKSUM</code> — проверить страницы при чтении и записать контрольную сумму копии.</li>' +
            '<li><code>STATS = 25</code> — сообщать о ходе работы каждые 25%.</li></ul>' +
            '<p>Путь <code>C:\\SQL\\Backup\\</code> — это папка <b>сервера</b>, а не вашего компьютера. На этом спотыкаются все, кто делает копию впервые.</p>'
        },
        {
          t: 'text', title: 'Журнал и три вида копий',
          html: '<p>У базы два рода файлов. В файле данных (<code>.mdf</code>) лежат таблицы. В <b>журнале транзакций</b> (transaction log, <code>.ldf</code>) — запись о каждом изменении. Кассир делает так же: сначала вписывает операцию в кассовую книгу, потом кладёт деньги в ящик. Сломался ящик — по книге всё можно повторить.</p>' +
            '<table><tr><th>Копия</th><th>Команда</th><th>Что внутри</th></tr>' +
            '<tr><td><b>Полная</b> (full)</td><td><code>BACKUP DATABASE</code></td><td>вся база</td></tr>' +
            '<tr><td><b>Разностная</b> (differential)</td><td><code>BACKUP DATABASE … WITH DIFFERENTIAL</code></td><td>всё, что изменилось <b>после последней полной</b></td></tr>' +
            '<tr><td><b>Журнала</b> (log)</td><td><code>BACKUP LOG</code></td><td>записи журнала <b>после предыдущей копии журнала</b></td></tr></table>' +
            '<p>Полная — основа, без неё остальные бесполезны. Разностные не продолжают друг друга: каждая содержит всё с последней полной, поэтому нужна только <b>самая свежая</b>. А копии журнала — звенья цепочки: пропало одно — дальше него не пройти.</p>'
        },
        {
          t: 'example', title: 'Все три подряд', write: true,
          html: '<p>Между копиями меняем по одному телефону. Потом смотрим в историю: сервер записывает каждую копию в базу <code>msdb</code>.</p>',
          sql: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\n\nUPDATE Clients SET Phone = '+996700112233' WHERE ClientID = 2;\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH INIT, DIFFERENTIAL;\n\nUPDATE Clients SET Phone = '+996555445566' WHERE ClientID = 3;\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_log.trn' WITH INIT;\n\nSELECT type, backup_size / 1024 AS SizeKB, backup_finish_date\nFROM msdb.dbo.backupset\nWHERE database_name = N'Bank';",
          after: '<p>В столбце <code>type</code>: <b>D</b> — полная, <b>I</b> — разностная, <b>L</b> — журнал. Легко перепутать: D — это database, а не differential.</p>' +
            '<p>Разностная и журнал меньше полной. На учебной базе разница невелика, а на базе в 500 ГБ полная копия идёт часами, журнал же — секунды. Поэтому журнал копируют хоть каждые 5 минут.</p>' +
            '<p>Уберите слово <code>DIFFERENTIAL</code> — получите вторую полную копию.</p>'
        },
        {
          t: 'text', title: 'Модель восстановления',
          html: '<p>Сколько хранить журнал, решает настройка базы — <b>модель восстановления</b> (recovery model).</p>' +
            '<table><tr><th>Модель</th><th>Что с журналом</th><th>Что можно вернуть</th></tr>' +
            '<tr><td><code>SIMPLE</code></td><td>старые записи сервер затирает сам, <code>BACKUP LOG</code> запрещён</td><td>только состояние на момент полной или разностной копии</td></tr>' +
            '<tr><td><code>FULL</code></td><td>записи хранятся, пока их не скопирует <code>BACKUP LOG</code></td><td>любой момент времени</td></tr>' +
            '<tr><td><code>BULK_LOGGED</code></td><td>как <code>FULL</code>, но массовые загрузки записаны кратко</td><td>конец любой копии. Если в копии журнала была массовая загрузка, момент внутри неё не выбрать</td></tr></table>' +
            '<p>Рабочей базе банка нужна <code>FULL</code>. Тестовой, которую не жалко, хватит <code>SIMPLE</code>.</p>' +
            '<pre class="sql">ALTER DATABASE Bank SET RECOVERY FULL;</pre>' +
            '<div class="warn"><b>Переключили на FULL — сразу сделайте полную копию</b>Цепочка журналов начинается с неё. До первой полной копии <code>BACKUP LOG</code> закончится ошибкой 4214, а журнал будет вести себя как в <code>SIMPLE</code>.</div>'
        },
        {
          t: 'example', title: 'Какая модель у баз на сервере',
          sql: 'SELECT name, recovery_model_desc, log_reuse_wait_desc\nFROM sys.databases\nORDER BY name;',
          after: '<p>Первый запрос на незнакомом сервере. Рабочая база в <code>SIMPLE</code> — повод спросить: владелец знает, что потеряет всё после ночной копии?</p>' +
            '<p><code>log_reuse_wait_desc</code> отвечает, почему журнал не освобождается. <code>NOTHING</code> — ничто не мешает, <code>LOG_BACKUP</code> — ждёт копии журнала.</p>'
        },
        {
          t: 'example', title: 'Закончилось место: виноват журнал', write: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nUPDATE Transactions SET Description = N'Проверено';\nUPDATE Transactions SET Description = N'Проверено повторно';",
          html: '<p>Полную копию делают каждую ночь, а журнал — «зачем, есть же полная». Сегодня дважды обновили все операции, и файл журнала вырос с 8 до 72 МБ. Попробуем освободить его полной копией:</p>',
          sql: "SELECT log_reuse_wait_desc FROM sys.databases WHERE name = N'Bank';\nSELECT CAST(total_log_size_in_bytes / 1048576.0 AS decimal(9, 1)) AS FileMB,\n       used_log_space_in_bytes / 1024 AS UsedKB\nFROM sys.dm_db_log_space_usage;\n\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nSELECT used_log_space_in_bytes / 1024 AS AfterFull FROM sys.dm_db_log_space_usage;\n\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_log.trn' WITH INIT;\nSELECT used_log_space_in_bytes / 1024 AS AfterLog FROM sys.dm_db_log_space_usage;",
          after: '<p>Полная копия журнал <b>не очищает</b>, его освобождает только <code>BACKUP LOG</code>. Модель <code>FULL</code> без копий журнала — частая причина «внезапно» кончившегося диска: файл растёт месяцами.</p>' +
            '<p>Освободилось место <b>внутри</b> файла. Сам файл остался 72 МБ: новые записи займут пустое место, и расти он перестанет. Как уменьшить файл и когда это нужно — в модуле 31.</p>'
        },
        {
          t: 'quiz', id: 'm30l1q1',
          q: '<p>Полную копию сделали в воскресенье, разностные — в понедельник, вторник и среду ночью. Что лежит в копии за среду?</p>',
          options: ['Изменения за вторник и среду', 'Только изменения после копии вторника', 'Все изменения с воскресенья', 'Вся база целиком'],
          answer: 2,
          explain: 'Разностная копия всегда считается от последней полной. Поэтому для восстановления хватит воскресной полной и одной разностной — за среду.'
        },
        {
          t: 'quiz', id: 'm30l1q2',
          q: '<p>База в модели <code>FULL</code>, полная копия — каждую ночь, копий журнала нет. Диск с файлом <code>.ldf</code> почти полон. Что сделать сначала?</p>',
          options: ['Сделать ещё одну полную копию', 'Удалить файл .ldf и перезапустить сервер', 'Выполнить BACKUP LOG и поставить его в расписание', 'Удалить старые операции из таблиц'],
          answer: 2,
          explain: 'Место в журнале освобождает только копия журнала. Удалять .ldf нельзя: база может не открыться. А удаление строк само запишется в журнал и займёт ещё больше места.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm30l1t1', title: 'Копия перед обновлением', write: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_before.bak' WITH NAME = N'Прошлое обновление';",
          text: '<p>Вечером обновляют программу банка. Сделайте <b>полную</b> копию базы <code>Bank</code> в файл <code>C:\\SQL\\Backup\\Bank_before.bak</code>. В нём лежит копия с прошлого обновления, она больше не нужна: файл начните заново. Попросите сервер посчитать контрольную сумму (<code>CHECKSUM</code>).</p>',
          solution: "BACKUP DATABASE Bank\nTO DISK = N'C:\\SQL\\Backup\\Bank_before.bak'\nWITH INIT, CHECKSUM;",
          probe: [
            { sql: 'SELECT s.database_name, s.type, s.position, s.has_backup_checksums, f.physical_device_name FROM msdb.dbo.backupset s JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = s.media_set_id WHERE s.backup_set_id > 1;', msg: 'Последняя запись в истории копий другая. type: D — полная, I — разностная; position — номер копии в файле' }
          ],
          hint: 'Два параметра после WITH через запятую: «начать файл заново» и «контрольная сумма».',
          wrong: ["BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_before.bak' WITH CHECKSUM;", "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_before.bak' WITH INIT;", "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_before.bak' WITH INIT, CHECKSUM, DIFFERENTIAL;"],
          alsoOk: ["BACKUP DATABASE [Bank] TO DISK = 'C:\\SQL\\Backup\\Bank_before.bak' WITH FORMAT, CHECKSUM, COMPRESSION, NAME = N'Перед обновлением', STATS = 10;"]
        },
        {
          t: 'quiz', id: 'm30l1t2',
          q: '<p>База в модели <code>SIMPLE</code>, полная копия — каждую ночь в 01:00. В 17:00 сгорел диск. Что удастся вернуть?</p>',
          options: ['Всё до 17:00', 'Состояние на 01:00, день работы пропал', 'Ничего: в SIMPLE копии не делаются', 'Всё до последнего BACKUP LOG'],
          answer: 1,
          explain: 'В SIMPLE журнал копировать нельзя, поэтому между полными копиями вернуть нечего. Полные и разностные копии в этой модели делаются как обычно.'
        },
        {
          t: 'task', id: 'm30l1t3', title: 'Освободить журнал', write: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nUPDATE Transactions SET Description = N'Проверено';\nUPDATE Transactions SET Description = N'Проверено повторно';",
          text: '<p>Пришло предупреждение: журнал базы <code>Bank</code> вырос в девять раз и съедает диск. Полная копия сегодня уже есть. Освободите место внутри журнала правильным способом: скопируйте его в файл <code>C:\\SQL\\Backup\\Bank_log.trn</code>. Модель восстановления не меняйте.</p>',
          solution: "BACKUP LOG Bank\nTO DISK = N'C:\\SQL\\Backup\\Bank_log.trn';",
          probe: [
            { sql: "SELECT type, recovery_model FROM msdb.dbo.backupset WHERE database_name = N'Bank' AND backup_set_id > 1;", msg: 'В истории копий нет того, что нужно' },
            { sql: "SELECT recovery_model_desc FROM sys.databases WHERE name = N'Bank';", msg: 'Модель восстановления менять не просили' },
            { sql: 'USE Bank; SELECT COUNT(*) AS LogIsFull FROM sys.dm_db_log_space_usage WHERE used_log_space_in_bytes > 2000000;', msg: 'Журнал всё ещё заполнен' }
          ],
          wrong: ["BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;", 'ALTER DATABASE Bank SET RECOVERY SIMPLE;'],
          alsoOk: ["BACKUP LOG Bank TO DISK = 'C:\\SQL\\Backup\\Bank_log.trn' WITH INIT, COMPRESSION, CHECKSUM;"]
        },
        {
          t: 'task', id: 'm30l1t4', title: 'Включить полную модель', write: true,
          setup: 'ALTER DATABASE Bank SET RECOVERY SIMPLE;',
          text: '<p>Базу <code>Bank</code> когда-то перевели в <code>SIMPLE</code>, и вернуть её можно только на время ночной копии. Сделайте так, чтобы годился любой момент:</p>' +
            '<ol><li>включите модель <code>FULL</code>;</li><li>начните цепочку: полная копия в <code>C:\\SQL\\Backup\\Bank_full.bak</code>;</li><li>сделайте первую копию журнала в <code>C:\\SQL\\Backup\\Bank_log.trn</code>.</li></ol>',
          solution: "ALTER DATABASE Bank SET RECOVERY FULL;\n\nBACKUP DATABASE Bank\nTO DISK = N'C:\\SQL\\Backup\\Bank_full.bak'\nWITH INIT;\n\nBACKUP LOG Bank\nTO DISK = N'C:\\SQL\\Backup\\Bank_log.trn'\nWITH INIT;",
          probe: [
            { sql: "SELECT recovery_model_desc FROM sys.databases WHERE name = N'Bank';", msg: 'Проверьте модель восстановления' },
            { sql: "SELECT type, recovery_model FROM msdb.dbo.backupset WHERE database_name = N'Bank';", msg: 'Нужны две копии: полная (D) и журнала (L), обе — уже в модели FULL' }
          ],
          hint: 'Порядок важен: журнал не скопировать, пока нет полной копии, сделанной в модели FULL.',
          wrong: ["ALTER DATABASE Bank SET RECOVERY FULL; BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_log.trn';", "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak'; ALTER DATABASE Bank SET RECOVERY FULL; BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_log.trn';", "ALTER DATABASE Bank SET RECOVERY FULL; BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak';"],
          alsoOk: ["USE master; ALTER DATABASE Bank SET RECOVERY FULL WITH NO_WAIT; BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH FORMAT, CHECKSUM; BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_log.trn';"]
        },
        {
          t: 'quiz', id: 'm30l1t5',
          q: '<p>Копии журнала делали каждый час: в 9:00, 10:00, 11:00 и 12:00. Файл за 10:00 случайно удалили, других копий после ночной полной нет. До какого времени можно восстановить базу?</p>',
          options: ['До 9:00', 'До 12:00, просто без изменений с 9:00 до 10:00', 'До 11:00', 'Ни до какого: все копии журнала пропали'],
          answer: 0,
          explain: 'Копии журнала применяют подряд. После разрыва сервер откажется применять следующую: ошибка 4305. Разностная копия, сделанная позже разрыва, спасла бы: она заменяет все журналы до неё.'
        }
      ]
    },
    /* ==================== Урок 2 ==================== */
    {
      id: 'm30l2', title: 'RESTORE: вернуть базу', minutes: 20,
      steps: [
        {
          t: 'example', title: 'Испортили и вернули', write: true,
          html: '<p>Начнём с самого простого: копия есть, данные пропали.</p>',
          sql: "USE master;\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH INIT;\n\nDELETE FROM Bank.dbo.CurrencyRates;\nSELECT COUNT(*) AS AfterDelete FROM Bank.dbo.CurrencyRates;\n\nRESTORE DATABASE Bank\nFROM DISK = N'C:\\SQL\\Backup\\Bank.bak'\nWITH REPLACE;\nSELECT COUNT(*) AS AfterRestore FROM Bank.dbo.CurrencyRates;",
          after: '<p>Все 1434 курса на месте. Две детали, без которых команда не пройдёт:</p>' +
            '<ul><li><code>USE master</code> — нельзя восстанавливать базу, в которой вы сами сидите (ошибка 3102). Другие люди тоже должны из неё выйти (3101).</li>' +
            '<li><code>REPLACE</code> — «затри то, что есть сейчас». Без него сервер напомнит, что последние изменения никуда не скопированы (ошибка 3159). Уберите слово и посмотрите.</li></ul>' +
            '<p>База вернулась <b>целиком</b> к минуте копии. Пропала не только ошибка, но и всё полезное, что внесли после неё.</p>'
        },
        {
          t: 'text', title: 'Сборка из нескольких файлов',
          html: '<p>Чтобы потерять меньше, базу собирают по частям, от старого к новому:</p>' +
            '<ol><li>последняя <b>полная</b> копия;</li><li>последняя <b>разностная</b>, если есть;</li><li>все копии <b>журнала</b> после неё — подряд, без пропусков.</li></ol>' +
            '<p>После каждой команды сервер спрашивает: это всё или будет ещё? Ответ — в параметре:</p>' +
            '<table><tr><th>Параметр</th><th>Что значит</th><th>База после команды</th></tr>' +
            '<tr><td><code>NORECOVERY</code></td><td>не открывай, несу следующий файл</td><td><code>RESTORING</code> — войти нельзя</td></tr>' +
            '<tr><td><code>RECOVERY</code></td><td>это последний, открывай. Действует, если ничего не написать</td><td><code>ONLINE</code> — можно работать</td></tr></table>' +
            '<p>Открыли раньше времени — добавить следующий файл уже нельзя, начинайте с полной копии. Поэтому опытные пишут <code>NORECOVERY</code> <b>везде</b>, а в конце — отдельную команду:</p>' +
            '<pre class="sql">RESTORE DATABASE Bank WITH RECOVERY;</pre>'
        },
        {
          t: 'example', title: 'Полная, разностная, журнал', write: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nINSERT INTO Branches VALUES (9, N'Токмокский филиал', N'Токмок', N'ул. Ленина, 5', '20261101');\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_log1.trn' WITH INIT;\nINSERT INTO Branches VALUES (10, N'Кантский филиал', N'Кант', N'ул. Гагарина, 12', '20261102');\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH INIT, DIFFERENTIAL;\nINSERT INTO Branches VALUES (11, N'Баткенский филиал', N'Баткен', N'ул. Файзуллаева, 3', '20261103');\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_log2.trn' WITH INIT;\nDELETE FROM CurrencyRates;",
          html: '<p>Уже сделаны: полная копия, журнал 1, разностная, журнал 2. Между ними открывали по филиалу: 9, 10, 11. Потом стёрли курсы валют.</p>',
          sql: "USE master;\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE;\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH NORECOVERY;\nRESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_log2.trn' WITH NORECOVERY;\nRESTORE DATABASE Bank WITH RECOVERY;\n\nSELECT BranchID, BranchName FROM Bank.dbo.Branches WHERE BranchID > 8;\nSELECT COUNT(*) AS Rates FROM Bank.dbo.CurrencyRates;",
          after: '<p>Все три филиала и курсы на месте. Журнал 1 не понадобился: его изменения уже есть в разностной копии. Подставьте его вместо второго — сервер скажет, что этот файл «слишком рано» (ошибка 4326).</p>' +
            '<p>Уберите строку с разностной копией — журнал 2 окажется «слишком поздно» (4305). Тогда понадобятся оба журнала: первый, за ним второй.</p>'
        },
        {
          t: 'example', title: 'Забыли NORECOVERY', write: true, expectError: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_log.trn' WITH INIT;",
          sql: "USE master;\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH REPLACE;\nRESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_log.trn';",
          after: '<p>Первая команда открыла базу, и для второй уже «нет файлов, готовых к накату» — ошибка 3117. Накат (roll forward) — это повторение изменений из журнала. Добавьте <code>NORECOVERY</code> в первую команду.</p>'
        },
        {
          t: 'example', title: 'Что лежит в файле',
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH INIT, CHECKSUM, NAME = N'Bank, ночь на вторник';\nUPDATE Clients SET Phone = '+996700112233' WHERE ClientID = 2;\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH DIFFERENTIAL, CHECKSUM, NAME = N'Bank, вторник, 13:00';",
          html: '<p>Вам дали файл <code>Bank.bak</code>. Прежде чем восстанавливать, спросите его самого:</p>',
          sql: "RESTORE HEADERONLY FROM DISK = N'C:\\SQL\\Backup\\Bank.bak';\nRESTORE FILELISTONLY FROM DISK = N'C:\\SQL\\Backup\\Bank.bak';\nRESTORE VERIFYONLY FROM DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH CHECKSUM;",
          after: '<ul><li><b>HEADERONLY</b> — какие копии внутри. Смотрите <code>BackupName</code>, <code>BackupType</code> (1 — полная, 2 — журнал, 5 — разностная), <code>Position</code>, <code>DatabaseName</code>, <code>BackupFinishDate</code>. Здесь копий две; вторую берут так: <code>WITH FILE = 2</code>.</li>' +
            '<li><b>FILELISTONLY</b> — из каких файлов состоит база и где они лежали. <code>LogicalName</code> скоро понадобится.</li>' +
            '<li><b>VERIFYONLY</b> — читается ли файл целиком. Данные внутри он не проверяет. Полностью уверенным можно быть только после пробного восстановления.</li></ul>'
        },
        {
          t: 'text', title: 'Порядок действий: «в 14:20 удалили таблицу»',
          html: '<p>Главное — не хвататься сразу за <code>RESTORE</code>. Каждая поспешная команда может отнять то, что ещё можно спасти.</p>' +
            '<ol><li><b>Выяснить</b>, что удалили и когда. Точную минуту знает тот, кто ошибся. Не ругайте его: он нужен вам честным.</li>' +
            '<li><b>Скопировать хвост журнала</b> (tail-log backup) — изменения, которых ещё нет ни в одной копии. Без него операции с последней копии до 14:20 пропадут.</li>' +
            '<li><b>Решить, как возвращать.</b> Пропала одна таблица, остальные работают — восстановить базу <b>рядом</b>, под другим именем, и перенести таблицу. Испорчено всё — возвращать базу целиком.</li>' +
            '<li><b>Собрать</b> копии и остановиться за минуту до беды.</li>' +
            '<li><b>Проверить</b> данные, пустить людей и сделать новую полную копию.</li></ol>' +
            '<p>Останавливает накат параметр <code>STOPAT</code>: «применяй журнал только до этого времени». Работает он с копией <b>журнала</b>, поэтому без модели <code>FULL</code> ничего не выйдет.</p>'
        },
        {
          t: 'example', title: 'Вернуть базу на 14:19', write: true,
          setup: "WAITFOR TIME '13:00';\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nWAITFOR TIME '14:05';\nINSERT INTO Branches VALUES (9, N'Токмокский филиал', N'Токмок', N'ул. Ленина, 5', '20261101');\nWAITFOR TIME '14:20';\nDROP TABLE CurrencyRates;\nWAITFOR TIME '14:30';",
          html: '<p>Полная копия сделана в 13:00. В 14:05 открыли филиал 9. В 14:20 удалили таблицу курсов. Сейчас 14:30.</p>',
          sql: "USE master;\nDECLARE @stop datetime = CONVERT(char(8), GETDATE(), 112) + ' 14:19';\n\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_tail.trn' WITH INIT, NORECOVERY;\n\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY;\nRESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_tail.trn' WITH STOPAT = @stop, RECOVERY;\n\nSELECT COUNT(*) AS Rates FROM Bank.dbo.CurrencyRates;\nSELECT BranchID, BranchName FROM Bank.dbo.Branches WHERE BranchID = 9;",
          after: '<p>Курсы вернулись, и филиал, открытый после полной копии, тоже: его принёс хвост журнала.</p>' +
            '<ul><li><code>NORECOVERY</code> в <code>BACKUP LOG</code> сразу закрывает базу: после хвоста никто ничего не добавит. Поэтому <code>REPLACE</code> дальше не нужен.</li>' +
            "<li>В примере дата нужна сегодняшняя, поэтому её собирает выражение: <code>CONVERT(char(8), GETDATE(), 112)</code> даёт дату без разделителей, например <code>20261103</code>. На работе вы напишете прямо: <code>STOPAT = '20261103 14:19'</code>.</li></ul>" +
            '<p>Замените 14:19 на 14:25 — таблицы снова не будет: вы честно вернулись в момент, когда её уже удалили.</p>'
        },
        {
          t: 'example', title: 'Вернуть одну таблицу, не трогая остальное', write: true,
          setup: "WAITFOR TIME '13:00';\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nWAITFOR TIME '14:20';\nDROP TABLE CurrencyRates;\nWAITFOR TIME '14:25';\nINSERT INTO Branches VALUES (9, N'Токмокский филиал', N'Токмок', N'ул. Ленина, 5', '20261101');\nWAITFOR TIME '14:30';",
          html: '<p>Беда та же, но после неё банк продолжал работать: в 14:25 открыли филиал. Откатывать всю базу жалко. Соберём её <b>рядом</b>, под именем <code>Bank_1419</code>:</p>',
          sql: "USE master;\nDECLARE @stop datetime = CONVERT(char(8), GETDATE(), 112) + ' 14:19';\n\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_log.trn' WITH INIT;\n\nRESTORE DATABASE Bank_1419 FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak'\nWITH MOVE N'Bank' TO N'C:\\SQL\\Data\\Bank_1419.mdf',\n     MOVE N'Bank_log' TO N'C:\\SQL\\Data\\Bank_1419_log.ldf',\n     NORECOVERY;\nRESTORE LOG Bank_1419 FROM DISK = N'C:\\SQL\\Backup\\Bank_log.trn'\nWITH STOPAT = @stop, RECOVERY;\n\nSELECT * INTO Bank.dbo.CurrencyRates FROM Bank_1419.dbo.CurrencyRates;\nDROP DATABASE Bank_1419;\n\nSELECT COUNT(*) AS Rates FROM Bank.dbo.CurrencyRates;\nSELECT BranchID, BranchName FROM Bank.dbo.Branches WHERE BranchID = 9;",
          after: '<p>Таблица вернулась, филиал на месте, люди не прерывались. <code>MOVE</code> говорит, куда положить файлы новой базы: старые места заняты самой <code>Bank</code>. Имена слева — те самые <code>LogicalName</code> из <code>FILELISTONLY</code>.</p>' +
            '<p>Уберите <code>MOVE</code> — увидите ошибку 1834: файл занят.</p>' +
            '<div class="warn"><b>SELECT … INTO переносит только строки</b>Ключи, индексы и права таблицы придётся создать заново: их скрипт возьмите из восстановленной базы, пока её не удалили.</div>'
        },
        {
          t: 'order', id: 'm30l2q1',
          q: '<p>В 11:40 программа испортила остатки на <b>всех</b> счетах. Есть ночная полная копия и копии журнала каждый час. Расставьте действия.</p>',
          items: ['Выяснить точное время: 11:40', 'BACKUP LOG … WITH NORECOVERY — сохранить хвост журнала и закрыть базу', 'RESTORE DATABASE из полной копии WITH NORECOVERY', 'RESTORE LOG — все часовые журналы WITH NORECOVERY', 'RESTORE LOG — хвост WITH STOPAT = 11:39, RECOVERY', 'Проверить данные и сделать новую полную копию'],
          explain: 'Хвост — раньше любого RESTORE: восстановление затрёт журнал. Журналы идут по порядку, момент остановки попадает в последний из них.'
        },
        {
          t: 'quiz', id: 'm30l2q2',
          q: '<p>База не открывается: ошибка 927, в списке баз у неё «Восстановление…» (Restoring). Вчера коллега применил к ней все нужные копии и ушёл домой. Что делать?</p>',
          options: ['Удалить базу и начать заново', 'RESTORE DATABASE Bank WITH RECOVERY;', 'Перезапустить сервер', 'Сделать BACKUP DATABASE'],
          answer: 1,
          explain: 'Последняя команда была с NORECOVERY, и сервер ждёт следующий файл. Файлов больше нет — скажите ему об этом. Перезапуск не поможет: база останется в том же состоянии.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm30l2t1', title: 'Обнулились остатки', write: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_night.bak' WITH INIT;\nUPDATE Accounts SET Balance = 0;",
          text: '<p>Ночью сделали полную копию <code>C:\\SQL\\Backup\\Bank_night.bak</code>, а утром до открытия банка скрипт обнулил остатки на всех счетах. Других изменений после копии не было. Верните базу <code>Bank</code> из копии. Журнал сохранять не нужно.</p>',
          solution: "USE master;\nRESTORE DATABASE Bank\nFROM DISK = N'C:\\SQL\\Backup\\Bank_night.bak'\nWITH REPLACE;",
          probe: [{ sql: 'USE master; SELECT AccountID, Balance FROM Bank.dbo.Accounts;', msg: 'Остатки не вернулись' }, 'SELECT COUNT(*) AS Cnt FROM Bank.dbo.Clients;'],
          hint: 'Сначала выйдите из базы Bank, потом восстановите её поверх текущей.',
          wrong: ["RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_night.bak' WITH REPLACE;", "USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_night.bak';", "USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_night.bak' WITH REPLACE, NORECOVERY;"],
          alsoOk: ["USE master; ALTER DATABASE Bank SET SINGLE_USER WITH ROLLBACK IMMEDIATE; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_night.bak' WITH REPLACE, RECOVERY, STATS = 10; ALTER DATABASE Bank SET MULTI_USER;", "USE master; BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\tail.trn' WITH NORECOVERY; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_night.bak';"]
        },
        {
          t: 'quiz', id: 'm30l2t2',
          q: '<p>Нужно применить полную копию, разностную и два журнала. В скольких командах должен стоять <code>NORECOVERY</code>, если отдельной команды <code>RESTORE DATABASE … WITH RECOVERY</code> в конце нет?</p>',
          options: ['В одной — первой', 'В двух', 'В трёх — во всех, кроме последней', 'Во всех четырёх'],
          answer: 2,
          explain: 'Каждая команда, после которой будет ещё файл, пишется с NORECOVERY. Последний журнал открывает базу. Если написать NORECOVERY и в нём, понадобится пятая команда — RESTORE DATABASE … WITH RECOVERY.'
        },
        {
          t: 'task', id: 'm30l2t3', title: 'Полная и разностная', write: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nUPDATE Clients SET Phone = '+996700112233' WHERE ClientID = 2;\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH INIT, DIFFERENTIAL;\nDELETE FROM CurrencyRates;",
          text: '<p>В полночь сделали полную копию <code>C:\\SQL\\Backup\\Bank_full.bak</code>, в полдень — разностную <code>C:\\SQL\\Backup\\Bank_diff.bak</code>. После обеда стёрли курсы валют. Верните базу <code>Bank</code> в состояние на полдень: новый телефон клиента 2 должен сохраниться. Всё, что было после полудня, не нужно.</p>',
          solution: "USE master;\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak'\nWITH NORECOVERY, REPLACE;\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_diff.bak'\nWITH RECOVERY;",
          probe: [
            { sql: 'USE master; SELECT COUNT(*) AS Rates FROM Bank.dbo.CurrencyRates;', msg: 'Курсы валют не вернулись' },
            { sql: 'SELECT ClientID, Phone FROM Bank.dbo.Clients;', msg: 'Телефон клиента 2 меняли между двумя копиями' }
          ],
          hint: 'После первой команды база должна ждать второй файл.',
          wrong: ["USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH REPLACE;", "USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH REPLACE; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_diff.bak';", "USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH REPLACE, NORECOVERY; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH NORECOVERY;"],
          alsoOk: ["USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH REPLACE, NORECOVERY; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH NORECOVERY; RESTORE DATABASE Bank WITH RECOVERY;"]
        },
        {
          t: 'order', id: 'm30l2t4',
          q: '<p>Диск сгорел в среду в 10:40. Есть полная копия за воскресенье, разностные за понедельник и вторник, копии журнала в среду в 9:00 и 10:00. Какие файлы и в каком порядке применить? Лишних в списке нет.</p>',
          items: ['Полная за воскресенье', 'Разностная за вторник', 'Журнал за 9:00', 'Журнал за 10:00'],
          explain: 'Разностная за понедельник не нужна: вторничная содержит всё с воскресенья. Работа с 10:00 до 10:40 спасётся, только если уцелел файл .ldf и удастся снять хвост журнала.'
        },
        {
          t: 'task', id: 'm30l2t5', title: 'Стёрли телефоны', write: true,
          setup: "WAITFOR TIME '10:00';\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nWAITFOR TIME '11:05';\nUPDATE Clients SET Phone = '+996700112233' WHERE ClientID = 2;\nWAITFOR TIME '11:30';\nUPDATE Clients SET Phone = NULL;\nWAITFOR TIME '11:45';",
          text: '<p>В 11:30 обновление без <code>WHERE</code> стёрло телефоны всех клиентов. Полная копия <code>C:\\SQL\\Backup\\Bank_full.bak</code> сделана в 10:00. В 11:05 клиент 2 сменил номер, и эту правку терять нельзя. Верните базу <code>Bank</code> на <b>11:29</b>. Хвост журнала сохраните в <code>C:\\SQL\\Backup\\Bank_tail.trn</code>. Нужное время уже в переменной <code>@stop</code>.</p>',
          starter: "USE master;\nDECLARE @stop datetime = CONVERT(char(8), GETDATE(), 112) + ' 11:29';\n\n-- 1. хвост журнала\n-- 2. полная копия\n-- 3. журнал до @stop\n",
          solution: "USE master;\nDECLARE @stop datetime = CONVERT(char(8), GETDATE(), 112) + ' 11:29';\n\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_tail.trn'\nWITH INIT, NORECOVERY;\n\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak'\nWITH NORECOVERY;\n\nRESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_tail.trn'\nWITH STOPAT = @stop, RECOVERY;",
          probe: [{ sql: 'USE master; SELECT ClientID, Phone FROM Bank.dbo.Clients;', msg: 'Телефоны не те, что были в 11:29' }],
          hint: 'STOPAT пишется в RESTORE LOG. Не закрывайте пакет словом GO: переменная живёт только внутри него.',
          wrong: ["USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH REPLACE;", "USE master; BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_tail.trn' WITH NORECOVERY; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_tail.trn' WITH RECOVERY;"],
          alsoOk: ["USE master; DECLARE @t datetime = CONVERT(char(8), GETDATE(), 112) + ' 11:29'; BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_tail.trn'; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_tail.trn' WITH NORECOVERY, STOPAT = @t; RESTORE DATABASE Bank WITH RECOVERY;"]
        }
      ]
    },
    /* ==================== Урок 3 ==================== */
    {
      id: 'm30l3', title: 'План: чтобы копии спасли', minutes: 17,
      steps: [
        {
          t: 'text', title: 'Два числа, которые называет не администратор',
          html: '<p>«Делайте копии почаще» — не план. План начинается с двух вопросов к руководству:</p>' +
            '<table><tr><th>Вопрос</th><th>Название</th><th>От чего зависит</th></tr>' +
            '<tr><td>За какое время можно <b>потерять данные</b>?</td><td><b>RPO</b> — recovery point objective</td><td>как часто копируют журнал</td></tr>' +
            '<tr><td>За какое время базу надо <b>поднять</b>?</td><td><b>RTO</b> — recovery time objective</td><td>размер базы, число файлов в цепочке, скорость дисков, тренировка</td></tr></table>' +
            '<p>Копия журнала раз в 15 минут — потеряете не больше 15 минут работы. Согласны на сутки — хватит одной ночной копии и модели <code>SIMPLE</code>.</p>' +
            '<table><tr><th>База</th><th>RPO</th><th>RTO</th><th>Расписание</th></tr>' +
            '<tr><td>Платежи банка</td><td>5 минут</td><td>1 час</td><td>полная ночью, разностная каждые 4 часа, журнал каждые 5 минут</td></tr>' +
            '<tr><td>Кадры</td><td>1 час</td><td>полдня</td><td>полная ночью, журнал каждый час</td></tr>' +
            '<tr><td>Тестовая</td><td>сутки</td><td>«когда-нибудь»</td><td><code>SIMPLE</code>, полная раз в неделю</td></tr></table>' +
            '<p>Разностные копии нужны не для RPO, а для RTO: вместо сотни файлов журнала за сутки — одна разностная и несколько последних.</p>'
        },
        {
          t: 'text', title: 'Правило 3-2-1',
          html: '<p>Копия на том же диске, что и база, сгорит вместе с ней. Вирус-шифровальщик дотянется и до сетевой папки, куда у сервера есть доступ. Отсюда старое правило:</p>' +
            '<ul><li><b>3</b> экземпляра данных: сама база и две копии;</li><li><b>2</b> разных носителя: диск сервера и отдельное хранилище;</li><li><b>1</b> — в другом месте: другое здание, облако, съёмный диск в сейфе. Лучше такая, которую нельзя изменить по сети.</li></ul>' +
            '<p>Копировать нужно не только рабочие базы:</p>' +
            '<table><tr><th>Системная база</th><th>Что в ней</th><th>Копия</th></tr>' +
            '<tr><td><code>master</code></td><td>логины, настройки сервера, список баз</td><td>нужна, только полная</td></tr>' +
            '<tr><td><code>msdb</code></td><td>задания, расписания, история копий</td><td>нужна</td></tr>' +
            '<tr><td><code>model</code></td><td>образец для новых баз</td><td>если вы её меняли</td></tr>' +
            '<tr><td><code>tempdb</code></td><td>временное</td><td>нельзя и незачем: создаётся при каждом запуске</td></tr></table>' +
            '<div class="warn"><b>Сертификат и ключ</b>База зашифрована (TDE) или копия сделана с <code>ENCRYPTION</code> — без сертификата и его закрытого ключа её не восстановит никто. Копию сертификата (<code>BACKUP CERTIFICATE</code>) храните отдельно от копий базы.</div>'
        },
        {
          t: 'example', title: 'У какой базы нет копии',
          setup: "BACKUP DATABASE Shop TO DISK = N'C:\\SQL\\Backup\\Shop.bak' WITH INIT;\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH INIT;\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank.trn' WITH INIT;\nBACKUP DATABASE master TO DISK = N'C:\\SQL\\Backup\\master.bak' WITH INIT;",
          html: '<p>Запрос, с которого начинают утро. Список всех баз соединяем с историей копий; <code>LEFT JOIN</code> оставит и те, которых в истории нет:</p>',
          sql: "SELECT d.name, d.recovery_model_desc,\n       MAX(CASE WHEN b.type = 'D' THEN b.backup_finish_date END) AS LastFull,\n       MAX(CASE WHEN b.type = 'L' THEN b.backup_finish_date END) AS LastLog\nFROM sys.databases d\nLEFT JOIN msdb.dbo.backupset b ON b.database_name = d.name\nWHERE d.name <> N'tempdb'\nGROUP BY d.name, d.recovery_model_desc\nORDER BY LastFull, d.name;",
          after: '<p><code>NULL</code> в <code>LastFull</code> — копии нет вообще: <code>Cargo</code>, <code>Sewing</code> и даже <code>msdb</code> с заданиями не защищены. <code>NULL</code> в <code>LastLog</code> при модели <code>FULL</code>, как у <code>Shop</code>, — растущий журнал и потеря целого дня.</p>' +
            '<p><code>CASE WHEN … THEN … END</code> здесь оставляет дату только нужного вида копии, для остальных даёт <code>NULL</code>, а <code>MAX</code> пустые значения пропускает.</p>'
        },
        {
          t: 'example', title: 'Копия для программистов сломала цепочку', write: true, expectError: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;",
          html: '<p>Ночью сделана полная копия. Днём программисты попросили свежую базу, и вы сняли для них ещё одну. Вечером — плановая разностная. А потом авария, и файла программистов у вас уже нет:</p>',
          sql: "BACKUP DATABASE Bank TO DISK = N'\\\\nas\\dev\\Bank_for_dev.bak' WITH INIT;\n\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH INIT, DIFFERENTIAL;\n\nUSE master;\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE;\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH RECOVERY;",
          after: '<p>Ошибка 3136: разностная опирается на <b>последнюю полную</b>, а последней стала копия программистов. Допишите в первую команду <code>COPY_ONLY</code> — «копия сама по себе, в план не вмешивается» — и восстановление пройдёт.</p>' +
            '<p>Правило простое: всё, что делается не по расписанию, — с <code>COPY_ONLY</code>.</p>'
        },
        {
          t: 'example', title: 'Снимок перед рискованной правкой', write: true,
          html: '<p>Вечером обновляют программу, и если что-то пойдёт не так, вернуться надо за минуты. Для этого есть <b>моментальный снимок</b> (database snapshot):</p>',
          sql: "CREATE DATABASE Bank_snap\nON (NAME = N'Bank', FILENAME = N'C:\\SQL\\Data\\Bank_snap.ss')\nAS SNAPSHOT OF Bank;\n\nUPDATE Bank.dbo.LoanProducts SET MinRate = 0;   -- обновление пошло не так\n\nUSE master;\nRESTORE DATABASE Bank FROM DATABASE_SNAPSHOT = N'Bank_snap';\nDROP DATABASE Bank_snap;\n\nSELECT ProductName, MinRate FROM Bank.dbo.LoanProducts;",
          after: '<p>Снимок появляется почти мгновенно: копируются только страницы, которые потом изменятся. Его можно и просто читать, как обычную базу: <code>SELECT … FROM Bank_snap.dbo.Clients</code>.</p>' +
            '<p>Но это <b>не резервная копия</b>. Снимок лежит на том же сервере и берёт неизменившиеся страницы из самой базы: погибнет она — погибнет и он. А возврат к снимку рвёт цепочку журналов, поэтому после него нужна новая полная копия.</p>'
        },
        {
          t: 'example', title: 'Учебная тревога', write: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT, CHECKSUM;",
          html: '<p>Копия, которую ни разу не восстанавливали, — это надежда, а не защита. Раз в месяц ночную копию поднимают под другим именем и проверяют:</p>',
          sql: "USE master;\nRESTORE VERIFYONLY FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH CHECKSUM;\n\nRESTORE DATABASE Bank_check FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak'\nWITH MOVE N'Bank' TO N'D:\\SQL\\Data\\Bank_check.mdf',\n     MOVE N'Bank_log' TO N'D:\\SQL\\Data\\Bank_check_log.ldf';\n\nDBCC CHECKDB (Bank_check) WITH NO_INFOMSGS;\n\nSELECT COUNT(*) AS Cnt, MAX(TransDate) AS LastOperation\nFROM Bank_check.dbo.Transactions;\n\nDROP DATABASE Bank_check;",
          after: '<p>Четыре проверки: файл читается, база поднимается, повреждений нет (<code>CHECKDB</code> разберём в модуле 31), последняя операция — вчерашняя, а не прошлогодняя.</p>' +
            '<p>Засеките время: это и есть ваше настоящее RTO. И пусть восстанавливает не автор инструкции, а его сменщик — так находят шаги, которые «и так понятны».</p>' +
            '<div class="note"><b>На учебном сервере</b> повреждений не бывает, поэтому <code>CHECKDB</code> и <code>VERIFYONLY</code> здесь всегда довольны.</div>'
        },
        {
          t: 'quiz', id: 'm30l3q1',
          q: '<p>Руководство согласно потерять не больше 10 минут работы. База — 300 ГБ, модель <code>FULL</code>. Какой план подходит?</p>',
          options: ['Полная копия каждые 10 минут', 'Полная ночью, журнал каждые 10 минут', 'Полная ночью, разностная каждый час', 'Модель SIMPLE и разностная каждые 10 минут'],
          answer: 1,
          explain: 'RPO держат копии журнала: они маленькие и быстрые. Полная копия 300 ГБ за 10 минут просто не успеет сделаться.'
        },
        {
          t: 'quiz', id: 'm30l3q2',
          q: '<p>Что из этого доказывает, что из копии можно восстановиться?</p>',
          options: ['Задание копирования закончилось без ошибок', 'RESTORE VERIFYONLY сообщил, что набор допустим', 'Файл есть, и размер похож на вчерашний', 'Базу подняли на тестовом сервере, проверили CHECKDB и данные'],
          answer: 3,
          explain: 'Остальные признаки полезны, но косвенные. VERIFYONLY проверяет, что файл полный и читается, но не устройство данных внутри.'
        }
      ],
      training: [
        {
          t: 'quiz', id: 'm30l3t1',
          q: '<p>Копия журнала — каждые 15 минут, файлы пишутся на тот же диск, где лежит база. Диск сгорел. Какой оказалась потеря?</p>',
          options: ['Не больше 15 минут', 'Всё после последней копии, увезённой с этого диска', 'Ничего не потеряно', 'Только открытые транзакции'],
          answer: 1,
          explain: 'Расписание обещало 15 минут, но файлы погибли вместе с базой. Копию надо сразу писать или переносить на другое устройство.'
        },
        {
          t: 'task', id: 'm30l3t2', title: 'База для программистов', write: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;",
          text: '<p>Программисты просят свежую копию базы <code>Bank</code> посреди дня. Сделайте её в файл <code>\\\\nas\\dev\\Bank_dev.bak</code> так, чтобы вечерняя разностная копия по-прежнему опиралась на ночную полную.</p>',
          solution: "BACKUP DATABASE Bank\nTO DISK = N'\\\\nas\\dev\\Bank_dev.bak'\nWITH COPY_ONLY, INIT;",
          probe: [
            { sql: 'SELECT s.type, s.is_copy_only, f.physical_device_name FROM msdb.dbo.backupset s JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = s.media_set_id WHERE s.backup_set_id > 1;', msg: 'Копия должна быть полной, лежать в указанном файле и не влиять на план (is_copy_only = 1)' }
          ],
          wrong: ["BACKUP DATABASE Bank TO DISK = N'\\\\nas\\dev\\Bank_dev.bak' WITH INIT;", "BACKUP DATABASE Bank TO DISK = N'\\\\nas\\dev\\Bank_dev.bak' WITH DIFFERENTIAL;"],
          alsoOk: ["BACKUP DATABASE Bank TO DISK = N'\\\\nas\\dev\\Bank_dev.bak' WITH COPY_ONLY, COMPRESSION, FORMAT;"]
        },
        {
          t: 'task', id: 'm30l3t3', title: 'Незащищённые базы', write: true,
          setup: "BACKUP DATABASE Shop TO DISK = N'C:\\SQL\\Backup\\Shop.bak' WITH INIT;\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH INIT;\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank.trn' WITH INIT;\nBACKUP DATABASE msdb TO DISK = N'C:\\SQL\\Backup\\msdb.bak' WITH INIT;",
          text: '<p>Выведите имена баз сервера (<code>name</code> из <code>sys.databases</code>), у которых в истории <code>msdb.dbo.backupset</code> нет <b>ни одной полной</b> копии. Базу <code>tempdb</code> в список не включайте.</p>',
          solution: "SELECT d.name\nFROM sys.databases d\nLEFT JOIN msdb.dbo.backupset b\n       ON b.database_name = d.name AND b.type = 'D'\nWHERE b.backup_set_id IS NULL\n  AND d.name <> N'tempdb';",
          check: { result: true },
          hint: 'LEFT JOIN с условием на имя базы и вид копии, потом оставить строки без пары: IS NULL.',
          wrong: ["SELECT d.name FROM sys.databases d LEFT JOIN msdb.dbo.backupset b ON b.database_name = d.name AND b.type = 'D' WHERE b.backup_set_id IS NULL;", "SELECT d.name FROM sys.databases d LEFT JOIN msdb.dbo.backupset b ON b.database_name = d.name WHERE b.type = 'D' AND b.backup_set_id IS NULL AND d.name <> 'tempdb';"],
          alsoOk: ["SELECT name FROM sys.databases WHERE name <> 'tempdb' AND name NOT IN (SELECT database_name FROM msdb.dbo.backupset WHERE type = 'D');", "SELECT name FROM sys.databases d WHERE d.database_id <> 2 AND NOT EXISTS (SELECT 1 FROM msdb.dbo.backupset b WHERE b.database_name = d.name AND b.type = 'D');"]
        },
        {
          t: 'task', id: 'm30l3t4', title: 'Системные базы', write: true,
          text: '<p>На сервер добавили логины и настроили задания. Сделайте полные копии двух системных баз, где всё это хранится, в файлы <code>C:\\SQL\\Backup\\master.bak</code> и <code>C:\\SQL\\Backup\\msdb.bak</code>.</p>',
          solution: "BACKUP DATABASE master TO DISK = N'C:\\SQL\\Backup\\master.bak' WITH INIT;\nBACKUP DATABASE msdb TO DISK = N'C:\\SQL\\Backup\\msdb.bak' WITH INIT;",
          probe: ['SELECT s.database_name, s.type, f.physical_device_name FROM msdb.dbo.backupset s JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = s.media_set_id;'],
          wrong: ["BACKUP DATABASE master TO DISK = N'C:\\SQL\\Backup\\master.bak'; BACKUP DATABASE model TO DISK = N'C:\\SQL\\Backup\\msdb.bak';", "BACKUP DATABASE master TO DISK = N'C:\\SQL\\Backup\\master.bak';"],
          alsoOk: ["USE master; BACKUP DATABASE msdb TO DISK = N'C:\\SQL\\Backup\\msdb.bak'; BACKUP DATABASE master TO DISK = N'C:\\SQL\\Backup\\master.bak' WITH FORMAT, CHECKSUM;"]
        },
        {
          t: 'order', id: 'm30l3t5',
          q: '<p>Сервер погиб целиком. Уцелели копии всех баз и сертификат TDE. На новой машине уже установлен SQL Server той же версии. Расставьте шаги.</p>',
          items: ['Восстановить master: вернутся логины и настройки', 'Восстановить msdb: вернутся задания и история копий', 'Проверить, что сертификат TDE на месте, или загрузить его из файла', 'Восстановить рабочие базы, начиная с самой важной', 'Проверить данные и только потом пустить людей'],
          explain: 'master — первым: остальное опирается на него. Для этого сервер запускают в однопользовательском режиме. Зашифрованные базы без сертификата не откроются, поэтому он раньше рабочих баз.'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm30hw1', title: 'Ночная копия по правилам', write: true,
      text: '<p>Подготовьте команды для ночного задания. База <code>Bank</code>, полная копия в сетевую папку <code>\\\\nas\\backup\\Bank_full.bak</code>: файл начинать заново, со сжатием (<code>COMPRESSION</code>) и контрольной суммой (<code>CHECKSUM</code>). Второй командой проверьте, что файл читается.</p>',
      solution: "BACKUP DATABASE Bank\nTO DISK = N'\\\\nas\\backup\\Bank_full.bak'\nWITH INIT, COMPRESSION, CHECKSUM;\n\nRESTORE VERIFYONLY\nFROM DISK = N'\\\\nas\\backup\\Bank_full.bak'\nWITH CHECKSUM;",
      probe: [
        { sql: 'SELECT s.type, s.has_backup_checksums, f.physical_device_name FROM msdb.dbo.backupset s JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = s.media_set_id;', msg: 'Проверьте вид копии, контрольную сумму и путь' },
        { sql: 'SELECT COUNT(*) AS Compressed FROM msdb.dbo.backupset WHERE compressed_backup_size < backup_size;', msg: 'Копия должна быть сжатой' }
      ],
      check: { require: [['VERIFYONLY', 'Второй командой проверьте файл: RESTORE VERIFYONLY.'], ['\\bINIT\\b|\\bFORMAT\\b', 'Файл нужно начинать заново — параметр INIT.']] },
      wrong: ["BACKUP DATABASE Bank TO DISK = N'\\\\nas\\backup\\Bank_full.bak' WITH INIT, CHECKSUM; RESTORE VERIFYONLY FROM DISK = N'\\\\nas\\backup\\Bank_full.bak';", "BACKUP DATABASE Bank TO DISK = N'\\\\nas\\backup\\Bank_full.bak' WITH INIT, COMPRESSION, CHECKSUM;", "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT, COMPRESSION, CHECKSUM; RESTORE VERIFYONLY FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak';"],
      alsoOk: ["BACKUP DATABASE Bank TO DISK = N'\\\\nas\\backup\\Bank_full.bak' WITH CHECKSUM, FORMAT, COMPRESSION, STATS = 5; RESTORE VERIFYONLY FROM DISK = N'\\\\nas\\backup\\Bank_full.bak';"]
    },
    {
      id: 'm30hw2', title: 'Утренний отчёт о копиях', write: true,
      setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH INIT;\nBACKUP DATABASE Shop TO DISK = N'C:\\SQL\\Backup\\Shop.bak' WITH INIT;\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank.trn' WITH INIT;\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank.trn';\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH INIT, DIFFERENTIAL;\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank.trn';\nBACKUP LOG Shop TO DISK = N'C:\\SQL\\Backup\\Shop.trn' WITH INIT;",
      text: '<p>По истории <code>msdb.dbo.backupset</code> посчитайте, сколько копий каждого вида сделано у каждой базы. Столбцы: <code>database_name</code>, <code>type</code>, число копий <code>Cnt</code>. Сортировка: по имени базы, внутри — по <code>type</code>.</p>',
      solution: 'SELECT database_name, type, COUNT(*) AS Cnt\nFROM msdb.dbo.backupset\nGROUP BY database_name, type\nORDER BY database_name, type;',
      check: { result: true, names: true, order: [[0, 'asc'], [1, 'asc']] },
      wrong: ['SELECT database_name, type, COUNT(*) AS Cnt FROM msdb.dbo.backupset GROUP BY database_name, type ORDER BY Cnt;', 'SELECT database_name, COUNT(*) AS Cnt FROM msdb.dbo.backupset GROUP BY database_name ORDER BY database_name;'],
      alsoOk: ['SELECT b.database_name, b.type, COUNT(b.backup_set_id) AS Cnt FROM msdb..backupset b GROUP BY b.type, b.database_name ORDER BY 1, 2;']
    },
    {
      id: 'm30hw3', title: 'Тестовая база из копии', write: true,
      setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;",
      text: '<p>Из копии <code>C:\\SQL\\Backup\\Bank_full.bak</code> разверните рядом базу <code>Bank_test</code>. Её файлы положите на диск D:</p>' +
        '<ul><li>данные — <code>D:\\SQL\\Data\\Bank_test.mdf</code>;</li><li>журнал — <code>D:\\SQL\\Data\\Bank_test_log.ldf</code>.</li></ul>' +
        '<p>Логические имена файлов в копии — <code>Bank</code> и <code>Bank_log</code>. Потом переведите <code>Bank_test</code> в модель <code>SIMPLE</code>: копировать её журнал никто не будет. Рабочая <code>Bank</code> измениться не должна.</p>',
      solution: "USE master;\nRESTORE DATABASE Bank_test\nFROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak'\nWITH MOVE N'Bank' TO N'D:\\SQL\\Data\\Bank_test.mdf',\n     MOVE N'Bank_log' TO N'D:\\SQL\\Data\\Bank_test_log.ldf';\n\nALTER DATABASE Bank_test SET RECOVERY SIMPLE;",
      probe: [
        { sql: "USE master; SELECT name, state_desc, recovery_model_desc FROM sys.databases WHERE name LIKE N'Bank%';", msg: 'Проверьте список баз, их состояние и модель восстановления' },
        "SELECT physical_name FROM sys.master_files WHERE physical_name LIKE N'%Bank%';",
        'SELECT COUNT(*) AS Cnt FROM Bank_test.dbo.Clients;'
      ],
      hint: 'WITH MOVE … TO …, MOVE … TO …. Слева — логическое имя, справа — новый путь.',
      wrong: ["USE master; RESTORE DATABASE Bank_test FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak';", "USE master; RESTORE DATABASE Bank_test FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH MOVE N'Bank' TO N'D:\\SQL\\Data\\Bank_test.mdf', MOVE N'Bank_log' TO N'D:\\SQL\\Data\\Bank_test_log.ldf'; ALTER DATABASE Bank SET RECOVERY SIMPLE;"],
      alsoOk: ["RESTORE DATABASE Bank_test FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH RECOVERY, MOVE 'Bank_log' TO 'D:\\SQL\\Data\\Bank_test_log.ldf', MOVE 'Bank' TO 'D:\\SQL\\Data\\Bank_test.mdf'; ALTER DATABASE Bank_test SET RECOVERY SIMPLE;"]
    },
    {
      id: 'm30hw4', title: 'Цепочка из пяти файлов', write: true,
      setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nUPDATE Clients SET Phone = '+996700000001' WHERE ClientID = 1;\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_09.trn' WITH INIT;\nUPDATE Clients SET Phone = '+996700000002' WHERE ClientID = 2;\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH INIT, DIFFERENTIAL;\nUPDATE Clients SET Phone = '+996700000003' WHERE ClientID = 3;\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_12.trn' WITH INIT;\nUPDATE Clients SET Phone = '+996700000004' WHERE ClientID = 4;\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_15.trn' WITH INIT;\nDROP TABLE CurrencyRates;",
      text: '<p>В папке <code>C:\\SQL\\Backup\\</code> пять файлов, в порядке создания:</p>' +
        '<table><tr><th>Файл</th><th>Копия</th></tr><tr><td><code>Bank_full.bak</code></td><td>полная, 00:00</td></tr><tr><td><code>Bank_09.trn</code></td><td>журнал, 09:00</td></tr><tr><td><code>Bank_diff.bak</code></td><td>разностная, 11:00</td></tr><tr><td><code>Bank_12.trn</code></td><td>журнал, 12:00</td></tr><tr><td><code>Bank_15.trn</code></td><td>журнал, 15:00</td></tr></table>' +
        '<p>В 15:10 удалили таблицу <code>CurrencyRates</code>. После 15:00 полезных изменений не было, хвост журнала не нужен. Восстановите базу <code>Bank</code> на 15:00, потратив <b>как можно меньше файлов</b>.</p>',
      solution: "USE master;\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE;\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH NORECOVERY;\nRESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_12.trn' WITH NORECOVERY;\nRESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_15.trn' WITH RECOVERY;",
      probe: [
        { sql: 'USE master; SELECT ClientID, Phone FROM Bank.dbo.Clients WHERE ClientID < 10;', msg: 'Телефоны клиентов 1–4 меняли между копиями — по ним видно, какой файл пропущен' },
        'SELECT COUNT(*) AS Rates FROM Bank.dbo.CurrencyRates;',
        { sql: 'SELECT restore_type, COUNT(*) AS Cnt FROM msdb.dbo.restorehistory GROUP BY restore_type;', msg: 'Файлов можно было применить меньше: разностная копия заменяет все журналы до неё' }
      ],
      hint: 'Полная, разностная и журналы, которые новее разностной.',
      wrong: ["USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_09.trn' WITH NORECOVERY; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_12.trn' WITH NORECOVERY; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_15.trn' WITH RECOVERY;", "USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH NORECOVERY; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_12.trn' WITH RECOVERY;"],
      alsoOk: ["USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_diff.bak' WITH NORECOVERY; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_12.trn' WITH NORECOVERY; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_15.trn' WITH NORECOVERY; RESTORE DATABASE Bank WITH RECOVERY;"]
    },
    {
      id: 'm30hw5', title: 'Вернуть удалённые кредиты', write: true,
      setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nDELETE FROM Loans WHERE Status = N'Просрочен';\nINSERT INTO Loans (LoanID, ClientID, ProductID, EmployeeID, IssueDate, Amount, InterestRate, TermMonths, Status, DaysOverdue)\nVALUES (7168, 45, 1, 17, '20261102', 120000, 20, 24, N'Активен', 0);",
      text: "<p>Ночью сделали полную копию <code>C:\\SQL\\Backup\\Bank_full.bak</code>. Утром из <code>Loans</code> удалили все просроченные кредиты (<code>Status = N'Просрочен'</code>), а после этого выдали новый — 7168. Терять его нельзя.</p>" +
        '<p>Поднимите копию рядом под именем <code>Bank_old</code> (файлы — <code>C:\\SQL\\Data\\Bank_old.mdf</code> и <code>C:\\SQL\\Data\\Bank_old_log.ldf</code>), верните в <code>Bank.dbo.Loans</code> удалённые строки и удалите <code>Bank_old</code>.</p>',
      solution: "USE master;\nRESTORE DATABASE Bank_old\nFROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak'\nWITH MOVE N'Bank' TO N'C:\\SQL\\Data\\Bank_old.mdf',\n     MOVE N'Bank_log' TO N'C:\\SQL\\Data\\Bank_old_log.ldf';\n\nINSERT INTO Bank.dbo.Loans\nSELECT *\nFROM Bank_old.dbo.Loans\nWHERE Status = N'Просрочен';\n\nDROP DATABASE Bank_old;",
      probe: [
        { sql: 'USE master; SELECT LoanID, ClientID, Amount, Status, DaysOverdue FROM Bank.dbo.Loans;', msg: 'В Loans должны быть и возвращённые кредиты, и новый 7168' },
        { sql: "SELECT name FROM sys.databases WHERE name LIKE N'Bank%';", msg: 'Временную базу Bank_old нужно удалить' }
      ],
      hint: 'INSERT … SELECT работает и между базами: Bank_old.dbo.Loans.',
      wrong: ["USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH REPLACE;", "USE master; RESTORE DATABASE Bank_old FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH MOVE N'Bank' TO N'C:\\SQL\\Data\\Bank_old.mdf', MOVE N'Bank_log' TO N'C:\\SQL\\Data\\Bank_old_log.ldf'; INSERT INTO Bank.dbo.Loans SELECT * FROM Bank_old.dbo.Loans WHERE Status = N'Просрочен';"],
      alsoOk: ["USE master; RESTORE DATABASE Bank_old FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH MOVE N'Bank' TO N'C:\\SQL\\Data\\Bank_old.mdf', MOVE N'Bank_log' TO N'C:\\SQL\\Data\\Bank_old_log.ldf'; INSERT INTO Bank.dbo.Loans SELECT o.* FROM Bank_old.dbo.Loans o LEFT JOIN Bank.dbo.Loans l ON l.LoanID = o.LoanID WHERE l.LoanID IS NULL; DROP DATABASE Bank_old;"]
    },
    {
      id: 'm30hw6', title: 'Полный разбор: 14:20', write: true,
      setup: "WAITFOR TIME '08:00';\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH INIT;\nWAITFOR TIME '13:10';\nUPDATE Clients SET Phone = '+996700112233' WHERE ClientID = 2;\nWAITFOR TIME '14:00';\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_1400.trn' WITH INIT;\nWAITFOR TIME '14:12';\nINSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status)\nVALUES (510217, 1002, '20261102 14:12', 15000, N'Пополнение', N'Касса', N'Проведена');\nWAITFOR TIME '14:20';\nUPDATE Accounts SET Balance = 0;\nDROP TABLE CurrencyRates;\nWAITFOR TIME '14:31';",
      text: '<p>Сейчас 14:31. В 14:20 ошибочный скрипт обнулил все остатки и удалил таблицу <code>CurrencyRates</code>. Банк остановлен, новых операций нет. Что есть в <code>C:\\SQL\\Backup\\</code>:</p>' +
        '<ul><li><code>Bank_full.bak</code> — полная, 08:00;</li><li><code>Bank_1400.trn</code> — копия журнала, 14:00.</li></ul>' +
        '<p>В 14:12 касса провела пополнение — его нужно сохранить. Сделайте всё по порядку:</p>' +
        '<ol><li>сохраните хвост журнала в <code>C:\\SQL\\Backup\\Bank_tail.trn</code>;</li><li>верните базу <code>Bank</code> на <b>14:19</b>;</li><li>сделайте новую полную копию в <code>C:\\SQL\\Backup\\Bank_after.bak</code>.</li></ol>' +
        "<p>Время остановки соберите так же, как в уроке: <code>CONVERT(char(8), GETDATE(), 112) + ' 14:19'</code>.</p>",
      solution: "USE master;\nDECLARE @stop datetime = CONVERT(char(8), GETDATE(), 112) + ' 14:19';\n\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_tail.trn' WITH INIT, NORECOVERY;\n\nRESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY;\nRESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_1400.trn' WITH NORECOVERY;\nRESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_tail.trn' WITH STOPAT = @stop, RECOVERY;\n\nBACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_after.bak' WITH INIT;",
      probe: [
        { sql: 'USE master; SELECT COUNT(*) AS ZeroBalances, SUM(Balance) AS Total FROM Bank.dbo.Accounts;', msg: 'Остатки должны быть такими, как в 14:19' },
        'SELECT COUNT(*) AS Rates FROM Bank.dbo.CurrencyRates;',
        { sql: 'SELECT TransactionID, Amount FROM Bank.dbo.Transactions WHERE TransactionID > 510215;', msg: 'Пополнение, проведённое в 14:12, потерялось' },
        { sql: 'SELECT ClientID, Phone FROM Bank.dbo.Clients WHERE ClientID = 2;', msg: 'Правка 13:10 лежит в копии журнала за 14:00' },
        { sql: "SELECT COUNT(*) AS NewFull FROM msdb.dbo.backupset s JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = s.media_set_id WHERE s.type = 'D' AND f.physical_device_name = N'C:\\SQL\\Backup\\Bank_after.bak';", msg: 'После восстановления сделайте новую полную копию' }
      ],
      hint: 'Хвост журнала — до любого RESTORE. Полная и журнал за 14:00 — с NORECOVERY, STOPAT — в хвосте.',
      wrong: ["USE master; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_1400.trn' WITH RECOVERY; BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_after.bak';", "USE master; BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_tail.trn' WITH NORECOVERY; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_1400.trn' WITH NORECOVERY; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_tail.trn' WITH RECOVERY; BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_after.bak';"],
      alsoOk: ["USE master; DECLARE @s datetime = CONVERT(char(8), GETDATE(), 112) + ' 14:19:30'; BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank_tail.trn'; RESTORE DATABASE Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_full.bak' WITH NORECOVERY, REPLACE; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_1400.trn' WITH NORECOVERY, STOPAT = @s; RESTORE LOG Bank FROM DISK = N'C:\\SQL\\Backup\\Bank_tail.trn' WITH NORECOVERY, STOPAT = @s; RESTORE DATABASE Bank WITH RECOVERY; BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank_after.bak' WITH CHECKSUM;"]
    }
  ]
});
