/* Модуль 31. Обслуживание и мониторинг */
COURSE.addModule({
  id: 'm31', num: 31, part: 'dba', title: 'Обслуживание и мониторинг',
  short: 'Держать базу в порядке, замечать беду раньше людей и спокойно разбираться, когда «всё тормозит».',
  goal: '<p>Копии сделаны, теперь — ежедневная работа. Вы научитесь ухаживать за индексами и статистикой, проверять целостность базы, освобождать место, находить того, кто всех задерживает, и узнавать, что происходило вчера. В конце — порядок действий на случай звонка «ничего не работает».</p>',
  read: [
    ['Документация Microsoft: обслуживание индексов', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/indexes/reorganize-and-rebuild-indexes'],
    ['Документация Microsoft: DBCC CHECKDB', 'https://learn.microsoft.com/ru-ru/sql/t-sql/database-console-commands/dbcc-checkdb-transact-sql'],
    ['Документация Microsoft: журнал транзакций переполнен (ошибка 9002)', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/logs/troubleshoot-a-full-transaction-log-sql-server-error-9002'],
    ['Документация Microsoft: хранилище запросов (Query Store)', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/performance/monitoring-performance-by-using-the-query-store'],
    ['Документация Microsoft: расширенные события', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/extended-events/extended-events']
  ],
  lessons: [
    /* ==================== Урок 1 ==================== */
    {
      id: 'm31l1', title: 'Уход за индексами и статистикой', minutes: 16,
      steps: [
        {
          t: 'text', title: 'Тетрадь, в которую вклеивают листы',
          html: '<p>Представьте алфавитную тетрадь с телефонами. Страница на «К» заполнена, а нужно вписать ещё одного Касымова. Вы вклеиваете новый лист в конец тетради и переносите на него половину страницы. Сделайте так сто раз — и чтобы прочитать всех на «К», придётся листать туда-сюда, а половина страниц стоит полупустой.</p>' +
            '<p>С индексом происходит то же самое: полная страница делится надвое (page split). Через месяц у него два недостатка:</p>' +
            '<ul><li>страницы лежат <b>не по порядку</b> — это фрагментация, столбец <code>avg_fragmentation_in_percent</code>;</li>' +
            '<li>страницы <b>заполнены не до конца</b> — столбец <code>avg_page_space_used_in_percent</code>. Тех же строк в них меньше, читать приходится больше.</li></ul>' +
            '<p>Поиску одной строки это почти не мешает. Страдают запросы, которые читают индекс подряд большими кусками. На дисках SSD порядок страниц значит гораздо меньше, чем раньше, а вот полупустые страницы дороги на любых: они занимают память.</p>'
        },
        {
          t: 'example', title: 'Измерить, прежде чем чинить',
          sql: "SELECT OBJECT_NAME(s.object_id) AS TableName, i.name AS IndexName,\n       s.avg_fragmentation_in_percent AS Frag,\n       s.avg_page_space_used_in_percent AS Fullness,\n       s.page_count\nFROM sys.dm_db_index_physical_stats(DB_ID(N'Bank'), NULL, NULL, NULL, 'SAMPLED') s\nJOIN sys.indexes i ON i.object_id = s.object_id\n                  AND i.index_id = s.index_id\nWHERE s.page_count > 1\nORDER BY s.page_count DESC;",
          after: '<p>Функция берёт номер базы, а дальше — таблицу, индекс и секцию; <code>NULL</code> значит «все». Последний параметр — насколько подробно смотреть: <code>LIMITED</code> быстрее всех, но заполненность страниц показывают только <code>SAMPLED</code> и <code>DETAILED</code>.</p>' +
            '<p>Смотрите на <code>page_count</code>. Таблица в 2–5 страниц читается одним движением, сколько бы процентов рядом ни стояло. Обычно индексы меньше 1000 страниц не трогают вовсе. У учебной базы таких и нет, поэтому тренируемся на <code>Transactions</code>.</p>'
        },
        {
          t: 'text', title: 'REORGANIZE или REBUILD',
          html: '<table><tr><th></th><th><code>ALTER INDEX … REORGANIZE</code></th><th><code>ALTER INDEX … REBUILD</code></th></tr>' +
            '<tr><td>Что делает</td><td>понемногу переставляет страницы нижнего уровня</td><td>строит индекс заново</td></tr>' +
            '<tr><td>Мешает людям</td><td>нет, таблица доступна</td><td>да, таблица закрыта. <code>WITH (ONLINE = ON)</code> почти снимает помеху, но только в Enterprise и Developer</td></tr>' +
            '<tr><td>Если прервать</td><td>сделанное останется</td><td>всё откатится (кроме режима <code>RESUMABLE</code>)</td></tr>' +
            '<tr><td>Статистика индекса</td><td><b>не</b> обновляется</td><td>обновляется по всем строкам</td></tr>' +
            '<tr><td>Место</td><td>почти не нужно</td><td>нужно на вторую копию индекса и в журнале</td></tr></table>' +
            '<p>В старых инструкциях вы встретите правило: до 5% не трогать, от 5 до 30% — <code>REORGANIZE</code>, выше — <code>REBUILD</code>. Как отправная точка оно годится. Но сейчас Microsoft советует сначала проверить, станет ли запросам лучше: часто после <code>REBUILD</code> всё ускоряется не из-за порядка страниц, а из-за <b>свежей статистики</b>. Её можно обновить отдельно — быстрее и никому не мешая.</p>'
        },
        {
          t: 'example', title: 'Испортить и починить', write: true,
          html: '<p>Создадим индекс по категории, а потом заполним пустые категории: больше половины строк в индексе переедет на новые места.</p>',
          sql: "CREATE INDEX IX_Transactions_Category ON Transactions (Category);\n\nUPDATE Transactions SET Category = N'Прочее' WHERE Category IS NULL;\n\nSELECT avg_fragmentation_in_percent AS AfterUpdate\nFROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'Transactions'), NULL, NULL, 'LIMITED') s\nJOIN sys.indexes i ON i.object_id = s.object_id AND i.index_id = s.index_id\nWHERE i.name = N'IX_Transactions_Category';\n\nALTER INDEX IX_Transactions_Category ON Transactions REORGANIZE;\n\nSELECT avg_fragmentation_in_percent AS AfterReorganize\nFROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'Transactions'), NULL, NULL, 'LIMITED') s\nJOIN sys.indexes i ON i.object_id = s.object_id AND i.index_id = s.index_id\nWHERE i.name = N'IX_Transactions_Category';",
          after: '<p>Новый индекс был идеален, после правок в нём около 40% беспорядка, после <code>REORGANIZE</code> — 2%. Замените слово на <code>REBUILD</code> — станет ровно ноль.</p>' +
            '<p>Все индексы таблицы сразу: <code>ALTER INDEX ALL ON Transactions REBUILD;</code></p>' +
            '<div class="tip"><b>Готовые скрипты</b>Писать такое обслуживание с нуля незачем. В мире SQL Server почти стандартом стали бесплатные процедуры Ола Халленгрена (Ola Hallengren): они сами выбирают способ, пишут журнал и ставятся в расписание.</div>'
        },
        {
          t: 'text', title: 'Статистика стареет незаметно',
          html: '<p>По статистике сервер прикидывает, сколько строк вернёт условие, и выбирает план (модуль 25). Обновляет он её сам — когда накопится достаточно изменений:</p>' +
            '<table><tr><th>Строк в таблице</th><th>Обновится примерно после</th></tr>' +
            '<tr><td>10 тысяч</td><td>2,5 тысячи изменений</td></tr><tr><td>1 миллион</td><td>32 тысяч</td></tr><tr><td>100 миллионов</td><td>316 тысяч</td></tr></table>' +
            '<p>Обычно этого хватает. Не хватает в двух случаях: загрузили новый день — а статистика о нём ещё не знает, и запрос «за сегодня» получает план «там пусто»; или сервер посмотрел на малую долю строк и ошибся. Тогда обновляют сами:</p>' +
            '<pre class="sql">UPDATE STATISTICS Transactions;                 -- по выборке\nUPDATE STATISTICS Transactions WITH FULLSCAN;   -- по всем строкам\nEXEC sp_updatestats;                            -- вся база, где были изменения</pre>' +
            '<div class="note"><b>Старый уровень совместимости.</b> Ниже 130 действует прежнее правило: 20% изменённых строк. На таблице в 100 миллионов это 20 миллионов изменений — статистика может не обновляться месяцами.</div>'
        },
        {
          t: 'example', title: 'Насколько устарела', write: true,
          html: '<p>Ночью загрузили 3000 операций. Что статистика знает о них утром?</p>',
          setup: 'INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status)\nSELECT TOP (3000) TransactionID + 20000, AccountID, DATEADD(day, 3, TransDate), Amount, TransType, Channel, Status\nFROM Transactions\nORDER BY TransactionID DESC;',
          sql: "SELECT s.name, p.last_updated, p.rows, p.modification_counter\nFROM sys.stats s\nCROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) p\nWHERE s.object_id = OBJECT_ID(N'Transactions');\n\nUPDATE STATISTICS Transactions WITH FULLSCAN;\n\nSELECT s.name, p.last_updated, p.rows, p.modification_counter\nFROM sys.stats s\nCROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) p\nWHERE s.object_id = OBJECT_ID(N'Transactions');",
          after: '<p><code>modification_counter</code> — сколько изменений случилось после обновления. Было 3000, стало 0, а <code>rows</code> догнал настоящее число строк.</p>' +
            '<p><code>CROSS APPLY</code> вызывает функцию для каждой строки слева: одна статистика — один вызов. Этой записью вы будете пользоваться часто: так же к запросу подставляют его текст.</p>'
        },
        {
          t: 'quiz', id: 'm31l1q1',
          q: '<p>В ночном задании сначала идёт <code>ALTER INDEX ALL … REBUILD</code>, а следом <code>UPDATE STATISTICS … WITH SAMPLE 10 PERCENT</code> по той же таблице. Что здесь не так?</p>',
          options: ['Ничего, порядок правильный', 'REBUILD уже собрал статистику индексов по всем строкам, а вторая команда заменила её худшей', 'После REBUILD статистика удаляется', 'SAMPLE работает только до REBUILD'],
          answer: 1,
          explain: 'REBUILD читает все строки, поэтому статистика индексов получается полной. Обновлять после него стоит только статистику обычных столбцов: UPDATE STATISTICS таблица WITH COLUMNS.'
        },
        {
          t: 'quiz', id: 'm31l1q2',
          q: '<p>У справочника валют 8 страниц и фрагментация 87%. Что делать?</p>',
          options: ['REBUILD: больше 30%', 'REORGANIZE каждую ночь', 'Ничего', 'Удалить индекс'],
          answer: 2,
          explain: 'Восемь страниц сервер держит в памяти и читает мгновенно. На таких маленьких индексах процент скачет сам по себе и после REBUILD может не измениться.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm31l1t1', title: 'Перестроить один индекс', write: true,
          setup: "CREATE INDEX IX_Transactions_Channel ON Transactions (Channel);\nCREATE INDEX IX_Transactions_Category ON Transactions (Category);\nUPDATE Transactions SET Category = N'Прочее' WHERE Category IS NULL;\nUPDATE TOP (700) Transactions SET Channel = N'Касса' WHERE Channel = N'Банкомат';",
          text: '<p>После ночной правки индекс <code>IX_Transactions_Category</code> на таблице <code>Transactions</code> сильно фрагментирован. Постройте его <b>заново</b>. Остальные индексы таблицы не трогайте: днём каждая лишняя минута дорога.</p>',
          solution: 'ALTER INDEX IX_Transactions_Category ON Transactions REBUILD;',
          probe: [
            { sql: "SELECT i.name, CASE WHEN s.avg_fragmentation_in_percent = 0 THEN N'построен заново' ELSE N'не тронут' END AS State FROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'Transactions'), NULL, NULL, 'LIMITED') s JOIN sys.indexes i ON i.object_id = s.object_id AND i.index_id = s.index_id;", msg: 'Перестроен должен быть один индекс — IX_Transactions_Category' }
          ],
          wrong: ['ALTER INDEX ALL ON Transactions REBUILD;', 'ALTER INDEX IX_Transactions_Category ON Transactions REORGANIZE;', 'ALTER INDEX IX_Transactions_Channel ON Transactions REBUILD;'],
          alsoOk: ['ALTER INDEX IX_Transactions_Category ON dbo.Transactions REBUILD WITH (ONLINE = ON);', 'CREATE INDEX IX_Transactions_Category ON Transactions (Category) WITH (DROP_EXISTING = ON);']
        },
        {
          t: 'quiz', id: 'm31l1t2',
          q: '<p>Рабочий день, таблица на 50 миллионов строк, редакция Standard. Индекс фрагментирован на 45%, жалоб на скорость нет. Как поступить?</p>',
          options: ['Сейчас же выполнить REBUILD', 'Дождаться ночи, а днём, если очень нужно, — REORGANIZE', 'Выполнить REBUILD WITH (ONLINE = ON)', 'Удалить индекс и создать снова'],
          answer: 1,
          explain: 'В Standard REBUILD закроет таблицу, а ONLINE = ON там недоступен. REORGANIZE никого не остановит. Да и спешить некуда: жалоб нет.'
        },
        {
          t: 'task', id: 'm31l1t3', title: 'Крупные и неухоженные', write: true,
          setup: "CREATE INDEX IX_Transactions_Channel ON Transactions (Channel);\nCREATE INDEX IX_Transactions_Category ON Transactions (Category);\nUPDATE Transactions SET Category = N'Прочее' WHERE Category IS NULL;\nALTER INDEX IX_Transactions_Channel ON Transactions REBUILD;",
          text: "<p>Составьте список на ночное обслуживание базы <code>Bank</code>: имя индекса (<code>name</code> из <code>sys.indexes</code>) и <code>avg_fragmentation_in_percent</code> для индексов, у которых <b>больше 20 страниц</b> и фрагментация <b>выше 30%</b>. Режим функции — <code>'LIMITED'</code>.</p>",
          solution: "SELECT i.name, s.avg_fragmentation_in_percent\nFROM sys.dm_db_index_physical_stats(DB_ID(N'Bank'), NULL, NULL, NULL, 'LIMITED') s\nJOIN sys.indexes i ON i.object_id = s.object_id\n                  AND i.index_id = s.index_id\nWHERE s.page_count > 20\n  AND s.avg_fragmentation_in_percent > 30;",
          check: { result: true },
          hint: 'Номер индекса index_id повторяется в разных таблицах, поэтому соединять нужно по двум столбцам.',
          wrong: ["SELECT i.name, s.avg_fragmentation_in_percent FROM sys.dm_db_index_physical_stats(DB_ID(N'Bank'), NULL, NULL, NULL, 'LIMITED') s JOIN sys.indexes i ON i.object_id = s.object_id AND i.index_id = s.index_id WHERE s.page_count > 20;", "SELECT i.name, s.avg_fragmentation_in_percent FROM sys.dm_db_index_physical_stats(DB_ID(N'Bank'), NULL, NULL, NULL, 'LIMITED') s JOIN sys.indexes i ON i.index_id = s.index_id WHERE s.page_count > 20 AND s.avg_fragmentation_in_percent > 30;"],
          alsoOk: ["SELECT i.name, s.avg_fragmentation_in_percent FROM sys.indexes i CROSS APPLY sys.dm_db_index_physical_stats(DB_ID(), i.object_id, i.index_id, NULL, 'LIMITED') s WHERE s.page_count > 20 AND s.avg_fragmentation_in_percent > 30;"]
        },
        {
          t: 'task', id: 'm31l1t4', title: 'Освежить статистику', write: true,
          setup: "UPDATE Accounts SET Balance = Balance + 100 WHERE Currency = 'KGS';\nUPDATE Clients SET City = N'Ош' WHERE City = N'Каракол';",
          text: '<p>После массовой правки обновите статистику таблицы <code>Accounts</code>, прочитав <b>все</b> строки. Индексы не перестраивайте, другие таблицы не трогайте.</p>',
          solution: 'UPDATE STATISTICS Accounts WITH FULLSCAN;',
          probe: [
            { sql: "USE Bank; SELECT OBJECT_NAME(s.object_id) AS TableName, s.name, CASE WHEN p.modification_counter = 0 THEN N'свежая' ELSE N'устарела' END AS State FROM sys.stats s CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) p WHERE s.object_id IN (OBJECT_ID(N'Accounts'), OBJECT_ID(N'Clients')) AND s.name LIKE N'PK%';", msg: 'Свежей должна стать статистика Accounts, и только она' }
          ],
          check: { forbid: [['\\bREBUILD\\b', 'Индексы перестраивать не просили — хватит UPDATE STATISTICS.'], ['\\bSAMPLE\\b', 'Нужно прочитать все строки: WITH FULLSCAN.']], require: [['\\bFULLSCAN\\b|100\\s+PERCENT', 'Прочитайте все строки: WITH FULLSCAN.']] },
          wrong: ['UPDATE STATISTICS Clients WITH FULLSCAN;', 'EXEC sp_updatestats;', 'UPDATE STATISTICS Accounts;'],
          alsoOk: ['UPDATE STATISTICS dbo.Accounts PK_Accounts WITH FULLSCAN;']
        },
        {
          t: 'quiz', id: 'm31l1t5',
          q: '<p>Утром отчёт «за сегодня» идёт 10 минут вместо секунды, а «за вчера» — быстро. Операции за сегодня загрузили час назад. С чего начать?</p>',
          options: ['Перезапустить сервер', 'Обновить статистику таблицы операций', 'Перестроить все индексы базы', 'Увеличить память'],
          answer: 1,
          explain: 'Статистика ещё не знает о сегодняшних датах: сервер ждёт почти ноль строк и берёт план для пустоты. Обновление занимает минуты и никому не мешает.'
        }
      ]
    },
    /* ==================== Урок 2 ==================== */
    {
      id: 'm31l2', title: 'Целостность базы и место на диске', minutes: 19,
      steps: [
        {
          t: 'text', title: '«База не открывается»',
          html: '<p>Первый вопрос — не «как починить», а «в каком она состоянии». Его показывает <code>state_desc</code> в <code>sys.databases</code>:</p>' +
            '<table><tr><th>Состояние</th><th>Что это</th><th>Что делать</th></tr>' +
            '<tr><td><code>OFFLINE</code></td><td>её выключил человек</td><td>узнать кто и зачем, потом <code>SET ONLINE</code></td></tr>' +
            '<tr><td><code>RESTORING</code></td><td>ждёт следующую копию</td><td>модуль 30: докатить копии или <code>WITH RECOVERY</code></td></tr>' +
            '<tr><td><code>RECOVERING</code></td><td>сервер запустился и доделывает журнал</td><td>ждать. Сколько осталось, написано в журнале ошибок</td></tr>' +
            '<tr><td><code>RECOVERY_PENDING</code></td><td>не хватает файла, места или прав на папку</td><td>вернуть файл, освободить диск, потом <code>SET ONLINE</code></td></tr>' +
            '<tr><td><code>SUSPECT</code></td><td>файлы, похоже, повреждены</td><td>готовиться к восстановлению из копии</td></tr>' +
            '<tr><td><code>EMERGENCY</code></td><td>аварийный режим, только чтение и только для администраторов</td><td>так спасают данные, если копии нет</td></tr></table>' +
            '<div class="warn"><b>Чего не делать</b>Не удаляйте файл <code>.ldf</code> «чтобы создался новый», не отсоединяйте базу в <code>SUSPECT</code> (обратно она может не присоединиться) и не перезапускайте сервер по кругу. Сначала прочитайте журнал ошибок: причина почти всегда там.</div>'
        },
        {
          t: 'example', title: 'Кто не в строю', write: true,
          setup: 'USE master;\nALTER DATABASE Sewing SET OFFLINE WITH ROLLBACK IMMEDIATE;',
          html: '<p>Утром не открывается программа швейного цеха:</p>',
          sql: "SELECT name, state_desc, user_access_desc\nFROM sys.databases\nWHERE state_desc <> N'ONLINE' OR user_access_desc <> N'MULTI_USER';\n\nEXEC sp_readerrorlog 0, 1, N'Sewing';\n\nALTER DATABASE Sewing SET ONLINE;\n\nSELECT name, state_desc FROM sys.databases WHERE name = N'Sewing';",
          after: '<p>Состояние <code>OFFLINE</code> само не появляется — базу выключили командой. Когда именно, видно в журнале ошибок: запись <code>Setting database option OFFLINE to ON</code>. Включить базу просто, но сначала спросите: возможно, коллега в эту минуту переносит файлы.</p>' +
            '<p><code>sp_readerrorlog</code> ищет в журнале ошибок: первый параметр — номер журнала (0 — текущий), второй — 1 (журнал сервера), третий — искомое слово.</p>'
        },
        {
          t: 'text', title: 'Повреждение, о котором никто не знает',
          html: '<p>Диск может вернуть не те байты, что на него записали. Сервер заметит это по контрольной сумме страницы — но только когда страницу <b>прочитают</b>. Договоры пятилетней давности не читают годами. Всё это время повреждение спокойно уезжает в каждую резервную копию.</p>' +
            '<p>Поэтому базу регулярно читают целиком:</p>' +
            '<pre class="sql">DBCC CHECKDB (Bank) WITH NO_INFOMSGS;                  -- полная проверка\nDBCC CHECKDB (Bank) WITH PHYSICAL_ONLY, NO_INFOMSGS;   -- быстрая, для больших баз</pre>' +
            '<ul><li>Полную проверку делайте не реже, чем <b>истекает срок ваших копий</b>. Храните копии две недели — проверяйте каждую неделю: тогда хотя бы одна копия будет заведомо целой.</li>' +
            '<li>Проверка нагружает диски — её место ночью. Проверять можно и на другом сервере, на восстановленной копии: заодно и учения.</li></ul>'
        },
        {
          t: 'example', title: 'Проверить базу',
          sql: "SELECT DATABASEPROPERTYEX(N'Bank', 'LastGoodCheckDbTime') AS Before;\n\nDBCC CHECKDB (Bank) WITH NO_INFOMSGS;\n\nSELECT DATABASEPROPERTYEX(N'Bank', 'LastGoodCheckDbTime') AS After;",
          after: '<p>С <code>NO_INFOMSGS</code> хорошая новость — это тишина: команда молчит, если ошибок нет. Уберите параметр и увидите отчёт по каждой таблице.</p>' +
            '<p><code>LastGoodCheckDbTime</code> — когда базу последний раз проверили <b>и не нашли ошибок</b>. 1900 год означает «никогда».</p>' +
            '<div class="note"><b>На учебном сервере</b> повреждений не бывает, поэтому дальше — порядок действий без примера. Прочитайте его сейчас, а не в ту ночь, когда он понадобится.</div>'
        },
        {
          t: 'text', title: 'CHECKDB нашёл ошибки',
          html: '<ol><li><b>Не чинить сразу.</b> Сохраните вывод целиком: в нём номера объектов (<code>object ID</code>), индексов (<code>index ID</code>) и страниц.</li>' +
            '<li><b>Сохранить то, что есть</b>: хвост журнала (<code>BACKUP LOG</code>), а если базу можно остановить — и копию самих файлов.</li>' +
            '<li><b>Понять, что повреждено.</b> Индекс с номером больше 1 — некластеризованный: его данные есть в таблице, достаточно удалить и создать заново. Номер 0 или 1 — это сама таблица.</li>' +
            '<li><b>Восстановить из копии</b> сделанной до повреждения, с журналами. Если испорчено несколько страниц, можно вернуть только их (<code>RESTORE … PAGE</code>).</li>' +
            '<li><b>Только если копии нет</b> — <code>REPAIR_ALLOW_DATA_LOSS</code>. Название честное: сервер просто выбросит повреждённые страницы вместе с данными, не глядя на внешние ключи.</li>' +
            '<li><b>Найти причину.</b> Сама база не портится: проверьте диски, контроллер, их драйверы. Иначе через неделю всё повторится.</li></ol>'
        },
        {
          t: 'order', id: 'm31l2q1',
          q: '<p>Ночная проверка сообщила о повреждении таблицы <code>Accounts</code> (index ID 1). Копии за две недели есть. Расставьте действия.</p>',
          items: ['Сохранить полный вывод CHECKDB', 'Скопировать хвост журнала', 'Поднять последнюю копию рядом и проверить её через CHECKDB', 'Восстановить базу из целой копии и журналов', 'Проверить диски сервера'],
          explain: 'Копию сначала проверяют: повреждение могло попасть и в неё, тогда нужна более старая. REPAIR здесь не нужен вовсе — копии есть.'
        },
        {
          t: 'example', title: 'Закончилось место: журнал', write: true, expectError: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH INIT;\nALTER DATABASE Bank MODIFY FILE (NAME = N'Bank_log', MAXSIZE = 12MB);\nUPDATE Transactions SET Description = N'Проверка 1';\nUPDATE Transactions SET Description = N'Проверка 2';",
          html: '<p>Файлу журнала запретили расти больше 12 МБ. Касса проводит очередную правку:</p>',
          sql: "UPDATE Transactions SET Description = N'Проверка 3';\nGO\nSELECT log_reuse_wait_desc FROM sys.databases WHERE name = N'Bank';\n\nBACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank.trn' WITH INIT;\n\nUPDATE Transactions SET Description = N'Проверка 3';",
          after: '<p>Ошибка 9002: журнал заполнен, писать некуда, база принимает только чтение. Причину сервер назвал сам — в <code>log_reuse_wait_desc</code>:</p>' +
            '<table><tr><th>Причина</th><th>Что делать</th></tr><tr><td><code>LOG_BACKUP</code></td><td>скопировать журнал и починить расписание копий</td></tr>' +
            '<tr><td><code>ACTIVE_TRANSACTION</code></td><td>найти открытую транзакцию: <code>DBCC OPENTRAN</code></td></tr>' +
            '<tr><td><code>AVAILABILITY_REPLICA</code>, <code>REPLICATION</code></td><td>другой сервер не забирает изменения — чинить связь</td></tr></table>' +
            '<p>Если полон сам диск, а копию журнала положить некуда, пишите её на другой диск или в сетевую папку. На худой конец временно добавьте базе второй файл журнала на свободном диске.</p>'
        },
        {
          t: 'example', title: 'SHRINK: чем платят за сжатие', write: true,
          html: '<p>«Файл базы большой, давайте сожмём» — плохая привычка. Посмотрите на порядок страниц до и после:</p>',
          sql: "SELECT avg_fragmentation_in_percent AS Before\nFROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'Transactions'), 1, NULL, 'LIMITED');\n\nDBCC SHRINKFILE (Bank, 5);\n\nSELECT avg_fragmentation_in_percent AS After\nFROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'Transactions'), 1, NULL, 'LIMITED');",
          after: '<p>Сжатие берёт страницы с конца файла и раскладывает по пустым местам в начале — индексы перемешаны. А завтра базе снова нужно место, и файл снова растёт.</p>' +
            '<ul><li><b>Можно</b> один раз — после того, как удалили большой архив и место точно не понадобится. Потом перестройте индексы.</li>' +
            '<li><b>Можно</b> сжать журнал, который раздулся из-за забытых копий: сначала <code>BACKUP LOG</code>, затем <code>DBCC SHRINKFILE (Bank_log, 64)</code>. Размер — в мегабайтах.</li>' +
            '<li><b>Нельзя</b> по расписанию. Параметр <code>AUTO_SHRINK</code> должен быть выключен всегда.</li></ul>'
        },
        {
          t: 'quiz', id: 'm31l2q2',
          q: '<p>Журнал базы заполнен, <code>log_reuse_wait_desc</code> = <code>ACTIVE_TRANSACTION</code>. Коллега уже дважды сделал <code>BACKUP LOG</code>, не помогло. Почему?</p>',
          options: ['Нужна полная копия', 'Кто-то держит открытую транзакцию, и журнал с её начала освобождать нельзя', 'Нужно сжать файл журнала', 'Копия журнала повреждена'],
          answer: 1,
          explain: 'Записи с начала самой старой открытой транзакции нужны на случай её отката. DBCC OPENTRAN покажет сеанс, дальше — завершить транзакцию или KILL.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm31l2t1', title: 'Вернуть в строй', write: true,
          setup: 'USE master;\nALTER DATABASE Cargo SET OFFLINE WITH ROLLBACK IMMEDIATE;\nALTER DATABASE Sewing SET RESTRICTED_USER WITH ROLLBACK IMMEDIATE;',
          text: '<p>После ночных работ две базы забыли вернуть: <code>Cargo</code> выключена (<code>OFFLINE</code>), а в <code>Sewing</code> пускают только администраторов (<code>RESTRICTED_USER</code>). Верните обе в обычное состояние: включены и открыты для всех.</p>',
          solution: 'ALTER DATABASE Cargo SET ONLINE;\nALTER DATABASE Sewing SET MULTI_USER;',
          probe: [{ sql: 'SELECT name, state_desc, user_access_desc FROM sys.databases;', msg: 'Не все базы в обычном состоянии' }],
          wrong: ['ALTER DATABASE Cargo SET ONLINE;', 'ALTER DATABASE Cargo SET MULTI_USER;'],
          alsoOk: ['USE master; ALTER DATABASE Sewing SET MULTI_USER WITH ROLLBACK IMMEDIATE; ALTER DATABASE Cargo SET ONLINE;']
        },
        {
          t: 'quiz', id: 'm31l2t2',
          q: '<p>Копии хранят 14 дней, а <code>CHECKDB</code> запускают раз в квартал. Чем это грозит?</p>',
          options: ['Ничем, CHECKSUM всё найдёт', 'К моменту находки повреждение окажется во всех хранящихся копиях', 'CHECKDB замедлит работу', 'Копии перестанут создаваться'],
          answer: 1,
          explain: 'Повреждение могло появиться месяц назад, а самой старой копии две недели. Проверка должна быть чаще, чем истекает срок копий.'
        },
        {
          t: 'task', id: 'm31l2t3', title: 'Раздувшийся журнал', write: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH INIT;\nUPDATE Transactions SET Description = N'Проверка 1';\nUPDATE Transactions SET Description = N'Проверка 2';",
          text: '<p>Копии журнала забыли включить, и файл <code>Bank_log</code> вырос до 72 МБ. Скопируйте журнал в <code>C:\\SQL\\Backup\\Bank.trn</code>, а потом один раз сожмите файл журнала до <b>16 МБ</b>. Модель восстановления не меняйте, файл данных не трогайте.</p>',
          solution: "BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank.trn' WITH INIT;\n\nDBCC SHRINKFILE (Bank_log, 16);",
          probe: [
            { sql: 'USE Bank; SELECT name, size * 8 / 1024 AS SizeMB FROM sys.database_files;', msg: 'Размеры файлов не те' },
            { sql: 'SELECT type FROM msdb.dbo.backupset WHERE backup_set_id > 1;', msg: 'Сначала нужна копия журнала (L)' },
            "SELECT recovery_model_desc FROM sys.databases WHERE name = N'Bank';"
          ],
          wrong: ["BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank.trn' WITH INIT;", 'DBCC SHRINKFILE (Bank_log, 16);', "BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank.trn' WITH INIT; DBCC SHRINKDATABASE (Bank);"],
          alsoOk: ["USE Bank; BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank.trn'; DBCC SHRINKFILE (N'Bank_log', 16) WITH NO_INFOMSGS;"]
        },
        {
          t: 'task', id: 'm31l2t4', title: 'Кого никогда не проверяли', write: true,
          setup: 'DBCC CHECKDB (Bank) WITH NO_INFOMSGS;\nDBCC CHECKDB (master) WITH NO_INFOMSGS;\nDBCC CHECKDB (Shop) WITH NO_INFOMSGS;',
          text: "<p>Найдите базы, которые ещё ни разу не проходили <code>DBCC CHECKDB</code>. Выведите только имя базы. Время последней удачной проверки — <code>CAST(DATABASEPROPERTYEX(name, 'LastGoodCheckDbTime') AS datetime)</code>, для непроверенной базы это 1 января 1900 года. Приведение к <code>datetime</code> обязательно: сама функция возвращает тип <code>sql_variant</code>, и со строкой он не сравнится. Базу <code>tempdb</code> не показывайте: она создаётся заново при каждом запуске.</p>",
          solution: "SELECT name\nFROM sys.databases\nWHERE CAST(DATABASEPROPERTYEX(name, 'LastGoodCheckDbTime') AS datetime) = '19000101'\n  AND name <> N'tempdb';",
          check: { result: true },
          wrong: ["SELECT name FROM sys.databases WHERE DATABASEPROPERTYEX(name, 'LastGoodCheckDbTime') IS NULL;", "SELECT name FROM sys.databases WHERE CAST(DATABASEPROPERTYEX(name, 'LastGoodCheckDbTime') AS datetime) > '19000101';", "SELECT name FROM sys.databases WHERE CAST(DATABASEPROPERTYEX(name, 'LastGoodCheckDbTime') AS datetime) = '19000101';"],
          alsoOk: ["SELECT name FROM sys.databases WHERE CAST(DATABASEPROPERTYEX(name, 'LastGoodCheckDbTime') AS datetime) < '20000101' AND database_id <> 2;"]
        },
        {
          t: 'quiz', id: 'm31l2t5',
          q: '<p>После сбоя питания база в состоянии <code>RECOVERY_PENDING</code>. В журнале ошибок: «не удаётся открыть файл D:\\Data\\Bank_2.ndf, операционная система: файл не найден». Что делать?</p>',
          options: ['REPAIR_ALLOW_DATA_LOSS', 'Удалить базу и создать новую', 'Проверить, подключён ли диск D:, вернуть файл на место и выполнить SET ONLINE', 'Сразу восстановить из ночной копии'],
          answer: 2,
          explain: 'База цела, серверу просто не хватает файла: диск мог не подключиться после сбоя. Восстановление из копии понадобится, только если файл действительно потерян.'
        }
      ]
    },
    /* ==================== Урок 3 ==================== */
    {
      id: 'm31l3', title: 'Что происходит прямо сейчас', minutes: 18,
      steps: [
        {
          t: 'text', title: '«У нас всё висит»',
          html: '<p>Звонит магазин: отчёт по заказам не открывается десять минут. Процессор сервера при этом почти не занят. Так бывает, когда запрос не работает, а <b>ждёт</b>. Ждать он может:</p>' +
            '<ul><li>чужую <b>блокировку</b> — кто-то держит нужные строки;</li><li><b>диск</b> или память;</li><li>свою очередь к <b>процессору</b>;</li><li>программу на той стороне, которая не забирает результат.</li></ul>' +
            '<p>Два слова, которые понадобятся сразу. <b>Сеанс</b> (session) — подключение: открытое окно запросов, касса, веб-сайт. <b>Запрос</b> (request) — то, что сеанс выполняет в эту секунду. Подключённых могут быть сотни, а запросов — три.</p>' +
            '<p>На учебном сервере, кроме вас, работают ещё четверо. Познакомимся.</p>'
        },
        {
          t: 'example', title: 'Кто подключён',
          sql: 'SELECT session_id, login_name, host_name, program_name,\n       status, open_transaction_count\nFROM sys.dm_exec_sessions\nWHERE is_user_process = 1;',
          after: '<p>Вы — номер 57, его же возвращает <code>@@SPID</code>. <code>sleeping</code> — сеанс подключён, но молчит. <code>running</code> — его запрос ещё не закончен: работает или чего-то ждёт.</p>' +
            '<p>Обратите внимание на 58: он <b>спит</b>, но <code>open_transaction_count</code> = 1. Касса начала транзакцию и не закончила её.</p>' +
            '<p>Старая привычная замена этому запросу — <code>EXEC sp_who2;</code>. Она короче, но её вывод нельзя отфильтровать.</p>'
        },
        {
          t: 'example', title: 'Кто чего ждёт',
          sql: 'SELECT r.session_id, r.blocking_session_id, r.wait_type,\n       r.wait_time / 1000 AS WaitSec, r.command, t.text\nFROM sys.dm_exec_requests r\nCROSS APPLY sys.dm_exec_sql_text(r.sql_handle) t\nWHERE r.session_id <> @@SPID;',
          after: '<p>Главный запрос дежурного, держите его под рукой. Читаем: 61 ждёт сеанс 58 уже девять минут, 63 ждёт сеанс 61. Самого 58 в списке нет: он сейчас ничего не выполняет.</p>' +
            '<p><code>LCK_M_S</code> — ожидание общей блокировки: запрос хотел прочитать строку. Функция <code>sys.dm_exec_sql_text</code> по метке <code>sql_handle</code> возвращает текст запроса.</p>'
        },
        {
          t: 'widget', title: 'Как рождается очередь', w: 'twoSessions',
          html: '<p>Та же история вблизи, на двух сеансах. Пройдите по шагам и посмотрите, на каком из них встал отчёт.</p>',
          opts: {
            custom: { title: 'Касса ушла на обед', text: 'Касса изменила остаток и не закончила транзакцию. Отчёт считает сумму по всем счетам.', a: ['BEGIN TRAN', 'UPDATE Accounts SET Balance = Balance - 500 WHERE AccountID = 1002', 'COMMIT'], b: ['SELECT SUM(Balance) AS Total FROM Accounts'], order: ['a', 'a', 'b', 'a'], vary: 'b', levels: ['READ COMMITTED', 'READ UNCOMMITTED', 'SNAPSHOT'] }
          },
          after: '<p>Отчёт ничего не меняет, но ждать всё равно вынужден. Поменяйте ему уровень изоляции: <code>SNAPSHOT</code> не ждёт и не врёт (модуль 24).</p>'
        },
        {
          t: 'text', title: 'Найти голову цепочки',
          html: '<p>Блокировки выстраиваются в очередь: 63 → 61 → 58. Бороться с хвостом бесполезно. Снимете 61 — следующий отчёт встанет на то же место. Нужна <b>голова</b> (head blocker) — тот, кто держит других, но сам никого не ждёт.</p>' +
            '<p>Прежде чем снимать, узнайте о нём три вещи:</p>' +
            '<ul><li><b>кто это</b> — логин, компьютер, программа;</li><li><b>что делает</b> — последняя команда;</li><li><b>давно ли</b> — время начала транзакции.</li></ul>' +
            '<p>И позвоните. Возможно, человек просто забыл нажать «Сохранить». <code>KILL</code> отменит его работу, и лучше, чтобы об этом он узнал от вас.</p>'
        },
        {
          t: 'example', title: 'Голова и её последняя команда',
          sql: 'SELECT s.session_id, s.login_name, s.host_name, s.program_name,\n       s.status, s.open_transaction_count, b.event_info\nFROM sys.dm_exec_sessions s\nCROSS APPLY sys.dm_exec_input_buffer(s.session_id, NULL) b\nWHERE s.session_id IN (SELECT blocking_session_id FROM sys.dm_exec_requests)\n  AND s.session_id NOT IN (SELECT session_id FROM sys.dm_exec_requests\n                           WHERE blocking_session_id <> 0);',
          after: '<p>Первое условие — «кого-то держит», второе — «сам никого не ждёт». Остался 58: касса <code>KASSA-03</code>, программа «Касса магазина», <code>BEGIN TRANSACTION</code>, один <code>UPDATE</code> — и тишина.</p>' +
            '<p><code>sys.dm_exec_input_buffer</code> показывает последнюю команду, которую прислал сеанс, даже если он уже спит. Короче, но для одного сеанса: <code>DBCC INPUTBUFFER(58);</code></p>'
        },
        {
          t: 'example', title: 'KILL', write: true,
          html: '<p>В кассу дозвонились: программа зависла, компьютер перезагружают. Можно снимать.</p>',
          sql: 'KILL 58;\n\nSELECT session_id, blocking_session_id, wait_type\nFROM sys.dm_exec_requests\nWHERE session_id > 50;\n\nSELECT session_id, status\nFROM sys.dm_exec_sessions\nWHERE is_user_process = 1;',
          after: '<p>Транзакция кассы откатилась, а 61 и 63 сразу закончили работу. Одна команда вместо трёх.</p>' +
            '<div class="warn"><b>KILL — не выключатель</b>Сервер обязан <b>отменить</b> всё, что сеанс успел изменить. Обновление шло час — отмена может идти столько же, и строки всё это время заняты. Ход отката покажет <code>KILL 58 WITH STATUSONLY</code>. Перезапуск сервера не ускорит дело: откат продолжится после запуска.</div>'
        },
        {
          t: 'text', title: 'Блокировок нет, а медленно',
          html: '<p>Тогда смотрят на <code>wait_type</code> у самых долгих запросов. Названий сотни, на практике хватает десятка:</p>' +
            '<table><tr><th>Ожидание</th><th>Чего ждут</th><th>Куда смотреть</th></tr>' +
            '<tr><td><code>LCK_M_…</code></td><td>чужую блокировку</td><td>голова цепочки</td></tr>' +
            '<tr><td><code>PAGEIOLATCH_…</code></td><td>чтения страницы с диска</td><td>какие запросы читают лишнее; хватает ли памяти; потом диски</td></tr>' +
            '<tr><td><code>WRITELOG</code></td><td>записи в журнал</td><td>диск с <code>.ldf</code>; программа, которая делает <code>COMMIT</code> на каждую строку</td></tr>' +
            '<tr><td><code>SOS_SCHEDULER_YIELD</code></td><td>процессор</td><td>запросы с большими просмотрами</td></tr>' +
            '<tr><td><code>CXPACKET</code>, <code>CXCONSUMER</code></td><td>частей параллельного запроса</td><td>само по себе не беда; настройки MAXDOP и порога (модуль 28)</td></tr>' +
            '<tr><td><code>RESOURCE_SEMAPHORE</code></td><td>память для сортировок и соединений</td><td>тяжёлые запросы, старая статистика</td></tr>' +
            '<tr><td><code>ASYNC_NETWORK_IO</code></td><td>пока программа заберёт строки</td><td>сервер ни при чём: программа тянет лишнее или читает медленно</td></tr></table>' +
            '<p>Общая картина с момента запуска сервера — в <code>sys.dm_os_wait_stats</code>. Там много служебных ожиданий со словом <code>SLEEP</code>: это сервер отдыхает, их не считают.</p>'
        },
        {
          t: 'quiz', id: 'm31l3q1',
          q: '<p>Сеанс 80 ждёт 75, сеанс 75 ждёт 62, сеанс 90 ждёт 62. Кого проверять первым?</p>',
          options: ['80 — он в самом конце', '75 — он посередине', '62 — он держит всех и сам никого не ждёт', '90 — он ждёт дольше'],
          answer: 2,
          explain: 'Голова цепочки — 62. Освободится он — двинутся и 75, и 90, а за 75 — и 80.'
        },
        {
          t: 'quiz', id: 'm31l3q2',
          q: '<p>У долгого отчёта <code>wait_type</code> = <code>ASYNC_NETWORK_IO</code>, блокировок нет. Где искать причину?</p>',
          options: ['В диске с базой', 'В программе, которая медленно забирает строки', 'В нехватке индекса', 'В журнале транзакций'],
          answer: 1,
          explain: 'Сервер уже готов отдать строки, а получатель не успевает: тянет миллион строк в таблицу на экране или обрабатывает их по одной.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm31l3t1', title: 'Кто кого держит',
          text: '<p>Выведите все запросы, которые прямо сейчас ждут чужую блокировку: <code>session_id</code>, <code>blocking_session_id</code>, <code>wait_type</code>. Источник — <code>sys.dm_exec_requests</code>.</p>',
          solution: 'SELECT session_id, blocking_session_id, wait_type\nFROM sys.dm_exec_requests\nWHERE blocking_session_id <> 0;',
          hint: 'Кто никого не ждёт, у того blocking_session_id равен 0.',
          wrong: ['SELECT session_id, blocking_session_id, wait_type FROM sys.dm_exec_requests WHERE blocking_session_id IS NOT NULL;', 'SELECT session_id, blocking_session_id, wait_type FROM sys.dm_exec_requests WHERE blocking_session_id = 58;'],
          alsoOk: ["SELECT session_id, blocking_session_id, wait_type FROM sys.dm_exec_requests WHERE wait_type LIKE 'LCK%';"]
        },
        {
          t: 'task', id: 'm31l3t2', title: 'Забытые транзакции',
          text: "<p>Самые опасные сеансы — те, что <b>ничего не делают</b> (<code>status = 'sleeping'</code>), но держат открытую транзакцию. Найдите их в <code>sys.dm_exec_sessions</code>: <code>session_id</code>, <code>login_name</code>, <code>host_name</code>.</p>",
          solution: "SELECT session_id, login_name, host_name\nFROM sys.dm_exec_sessions\nWHERE status = 'sleeping'\n  AND open_transaction_count > 0;",
          wrong: ['SELECT session_id, login_name, host_name FROM sys.dm_exec_sessions WHERE open_transaction_count > 0;', "SELECT session_id, login_name, host_name FROM sys.dm_exec_sessions WHERE status = 'sleeping' AND is_user_process = 1;"],
          alsoOk: ["SELECT s.session_id, s.login_name, s.host_name FROM sys.dm_exec_sessions s JOIN sys.dm_tran_session_transactions t ON t.session_id = s.session_id WHERE s.status = 'sleeping';"]
        },
        {
          t: 'task', id: 'm31l3t3', title: 'Освободить магазин', write: true,
          text: '<p>Отчёт по заказам магазина стоит уже девять минут, за ним очередь. Найдите сеанс, из-за которого ждут все остальные, и завершите <b>только его</b>. Чужую работу без нужды не прерывайте.</p>',
          solution: 'KILL 58;',
          probe: [
            { sql: 'SELECT session_id FROM sys.dm_exec_sessions WHERE is_user_process = 1;', msg: 'Завершён не тот сеанс или лишние' },
            { sql: 'SELECT COUNT(*) AS Waiting FROM sys.dm_exec_requests WHERE blocking_session_id <> 0;', msg: 'Очередь не рассосалась' }
          ],
          hint: 'Запрос из урока покажет, кто кого ждёт. Голова сама никого не ждёт.',
          wrong: ['KILL 61;', 'KILL 58; KILL 61; KILL 63;', 'KILL 63;']
        },
        {
          t: 'quiz', id: 'm31l3t4',
          q: '<p>Большой <code>DELETE</code> шёл 40 минут, вы сняли его через <code>KILL</code>. Прошло пять минут, а таблица всё ещё занята. Что происходит?</p>',
          options: ['KILL не сработал, нужно повторить', 'Сервер отменяет сделанное, нужно ждать', 'Сеанс перезапустился сам', 'Нужно перезапустить сервер'],
          answer: 1,
          explain: 'Откат идёт примерно столько же, сколько шла сама работа, иногда дольше. KILL … WITH STATUSONLY покажет, сколько осталось. Перезапуск только отложит откат: база будет закрыта, пока он не закончится.'
        },
        {
          t: 'task', id: 'm31l3t5', title: 'Чего ждал сервер',
          text: '<p>Из <code>sys.dm_os_wait_stats</code> выведите <b>пять</b> видов ожиданий с наибольшим <code>wait_time_ms</code>: столбцы <code>wait_type</code> и <code>wait_time_ms</code>, от большего к меньшему. Служебные не считайте: отбросьте всё, где в названии есть <code>SLEEP</code> или <code>XE_</code>.</p>',
          solution: "SELECT TOP (5) wait_type, wait_time_ms\nFROM sys.dm_os_wait_stats\nWHERE wait_type NOT LIKE '%SLEEP%'\n  AND wait_type NOT LIKE '%XE[_]%'\nORDER BY wait_time_ms DESC;",
          check: { order: [[1, 'desc']] },
          hint: 'В LIKE подчёркивание означает «любой символ». Здесь это не помешает, но точнее писать [_].',
          wrong: ['SELECT TOP (5) wait_type, wait_time_ms FROM sys.dm_os_wait_stats ORDER BY wait_time_ms DESC;', "SELECT TOP (5) wait_type, wait_time_ms FROM sys.dm_os_wait_stats WHERE wait_type NOT LIKE '%SLEEP%' AND wait_type NOT LIKE '%XE_%' ORDER BY wait_time_ms;"],
          alsoOk: ["SELECT TOP (5) wait_type, wait_time_ms FROM sys.dm_os_wait_stats WHERE NOT (wait_type LIKE '%SLEEP%' OR wait_type LIKE '%XE_%') ORDER BY wait_time_ms DESC;"]
        }
      ]
    },
    /* ==================== Урок 4 ==================== */
    {
      id: 'm31l4', title: 'Что было вчера и порядок разбора', minutes: 19,
      steps: [
        {
          t: 'text', title: '«Вчера в три часа всё стояло»',
          html: '<p>Представления из прошлого урока показывают только <b>сейчас</b>. Вчерашние блокировки растаяли, а после перезапуска сервера пропадает и накопленное. Чтобы ответить на вопрос о вчерашнем дне, записывать нужно заранее:</p>' +
            '<table><tr><th>Где смотреть</th><th>Что там</th><th>Сколько живёт</th></tr>' +
            '<tr><td><code>sys.dm_exec_query_stats</code></td><td>самые тяжёлые запросы</td><td>пока план в памяти</td></tr>' +
            '<tr><td><b>Query Store</b></td><td>запросы, их планы и время по часам</td><td>в самой базе, по умолчанию 30 дней</td></tr>' +
            '<tr><td><b>Журнал ошибок</b> (error log)</td><td>запуски, копии, неудачные входы, сбои</td><td>текущий и ещё шесть прошлых</td></tr>' +
            '<tr><td><b>Расширенные события</b> (Extended Events)</td><td>то, что вы попросили записать</td><td>в файлах, сколько настроите</td></tr>' +
            '<tr><td>История заданий Agent</td><td>что и когда запускалось ночью</td><td>в <code>msdb</code>, модуль 32</td></tr></table>'
        },
        {
          t: 'example', title: 'Самые прожорливые запросы',
          html: '<p>Сначала немного поработаем, потом спросим сервер, что обошлось дороже всего:</p>',
          sql: "SELECT SUM(Amount) FROM Transactions WHERE AccountID = 1005;\nSELECT SUM(Amount) FROM Transactions WHERE AccountID = 1005;\nSELECT COUNT(*) FROM Clients WHERE City = N'Ош';\n\nSELECT TOP (3) q.execution_count,\n       q.total_logical_reads,\n       q.total_logical_reads / q.execution_count AS AvgReads,\n       t.text\nFROM sys.dm_exec_query_stats q\nCROSS APPLY sys.dm_exec_sql_text(q.sql_handle) t\nORDER BY q.total_logical_reads DESC;",
          after: '<p>Сортировка по сумме, а не по среднему — нарочно. Запрос на 180 чтений, который выполняется тысячу раз в минуту, нагружает сервер сильнее, чем ночной отчёт на миллион.</p>' +
            '<p>Для процессора сортируйте по <code>total_worker_time</code> (в микросекундах).</p>'
        },
        {
          t: 'text', title: 'Query Store — видеорегистратор базы',
          html: '<p><b>Хранилище запросов</b> (Query Store, с версии 2016) записывает в саму базу каждый заметный запрос: текст, план, число запусков, время и чтения — отдельно за каждый час. Перезапуск ему не страшен.</p>' +
            '<pre class="sql">ALTER DATABASE Bank SET QUERY_STORE = ON (\n    OPERATION_MODE = READ_WRITE,\n    MAX_STORAGE_SIZE_MB = 1000);</pre>' +
            '<p>В новых базах SQL Server 2022 он включён сразу. В базах, которые пришли со старых серверов, остаётся как был — обычно выключен. Включите его на всех рабочих базах <b>до</b> беды.</p>' +
            '<p>Главный вопрос, на который он отвечает: «Вчера запрос работал секунду, сегодня минуту — что изменилось?» Чаще всего изменился <b>план</b>. Старый хороший план можно вернуть временно, командой <code>sp_query_store_force_plan</code>, а потом спокойно искать причину. В SSMS для этого есть готовый отчёт Regressed Queries.</p>'
        },
        {
          t: 'example', title: 'Запрос стал в 60 раз дороже',
          setup: "ALTER DATABASE Bank SET QUERY_STORE = ON;\nCREATE INDEX IX_Transactions_AccountID ON Transactions (AccountID) INCLUDE (Amount);\nGO\nSELECT SUM(Amount) FROM Transactions WHERE AccountID = 1005;\nGO 3\nSELECT COUNT(*) FROM sys.query_store_runtime_stats;\nDROP INDEX IX_Transactions_AccountID ON Transactions;\nWAITFOR DELAY '03:00:00';",
          html: '<p>Утром запрос остатка работал быстро. Днём кто-то удалил «лишний» индекс. Запускаем тот же запрос и смотрим его историю:</p>',
          sql: "SELECT SUM(Amount) FROM Transactions WHERE AccountID = 1005;\n\nSELECT t.query_sql_text, r.count_executions,\n       r.min_logical_io_reads AS MinReads,\n       r.max_logical_io_reads AS MaxReads,\n       r.last_logical_io_reads AS LastReads\nFROM sys.query_store_query_text t\nJOIN sys.query_store_query q ON q.query_text_id = t.query_text_id\nJOIN sys.query_store_plan p ON p.query_id = q.query_id\nJOIN sys.query_store_runtime_stats r ON r.plan_id = p.plan_id\nWHERE t.query_sql_text LIKE N'%AccountID = 1005%'\n  AND t.query_sql_text NOT LIKE N'%query_store%';",
          after: '<p>Один и тот же текст: лучший запуск — 3 чтения, последний — 181. Данные те же, значит, изменился способ их искать.</p>' +
            '<p>Четыре таблицы соединяются по цепочке: текст → запрос → план → статистика запусков.</p>' +
            '<div class="note"><b>Упрощение.</b> На учебном сервере у запроса всегда одна строка плана. На настоящем вы увидели бы два плана с разными <code>plan_id</code>: быстрый до удаления индекса и медленный после.</div>'
        },
        {
          t: 'example', title: 'Журнал ошибок', write: true,
          html: '<p>Название обманчивое: ошибок там немного, это дневник сервера. Читать его начинают в первую очередь.</p>',
          sql: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH INIT;\n\nEXEC sp_readerrorlog 0, 1, N'Login failed';\nEXEC sp_readerrorlog 0, 1, N'backed up';",
          after: '<p>Кто-то с адреса 192.168.10.77 пытался войти под <code>sa</code> и не угадал пароль. Одна попытка — опечатка, тысяча за ночь — подбор пароля.</p>' +
            '<p>Уберите третий параметр — увидите журнал целиком: запуск сервера, порт, какие базы поднялись. Новый файл начинается при каждом запуске. Если сервер не перезапускают месяцами, журнал разрастается; раз в неделю его закрывают командой <code>EXEC sp_cycle_errorlog;</code></p>'
        },
        {
          t: 'example', title: 'Ловушка для медленных запросов', write: true,
          html: '<p>Расширенные события — это запись по заказу. Попросим сохранять в файл каждый запрос, который прочитал больше 100 страниц:</p>',
          sql: "CREATE EVENT SESSION HeavyQueries ON SERVER\nADD EVENT sqlserver.sql_statement_completed (\n    ACTION (sqlserver.username, sqlserver.client_app_name)\n    WHERE logical_reads > 100)\nADD TARGET package0.event_file (SET filename = N'C:\\SQL\\Log\\Heavy.xel')\nWITH (STARTUP_STATE = ON);\n\nALTER EVENT SESSION HeavyQueries ON SERVER STATE = START;\nGO\nSELECT COUNT(*) FROM Branches;\nSELECT MAX(Amount) FROM Transactions;\nGO\nSELECT object_name, timestamp_utc, event_data\nFROM sys.fn_xe_file_target_read_file(N'C:\\SQL\\Log\\Heavy*.xel', NULL, NULL, NULL);",
          after: '<p>В файл попал только второй запрос. Событие (<code>EVENT</code>) — что ловим, <code>ACTION</code> — что приписать, <code>WHERE</code> — какие брать, <code>TARGET</code> — куда писать. <code>STARTUP_STATE = ON</code> включит запись и после перезапуска.</p>' +
            '<p>Данные лежат в формате XML; в SSMS тот же файл открывается двойным щелчком, удобной таблицей. Условие всегда ставьте строгое: ловить <b>все</b> запросы на рабочем сервере — самому стать причиной тормозов.</p>' +
            '<div class="tip"><b>Один сеанс уже идёт</b><code>system_health</code> включён на каждом сервере с установки. В нём ищут вчерашние взаимоблокировки: событие <code>xml_deadlock_report</code>.</div>'
        },
        {
          t: 'text', title: 'Порядок разбора «всё тормозит»',
          html: '<ol><li><b>Уточнить.</b> У всех или у одного? Что именно медленно? С какого времени? Что меняли накануне?</li>' +
            '<li><b>Жив ли сервер.</b> Состояние баз, место на дисках, последние записи журнала ошибок.</li>' +
            '<li><b>Есть ли очередь.</b> <code>sys.dm_exec_requests</code>: кто кого ждёт. Есть цепочка — искать голову.</li>' +
            '<li><b>Очереди нет — чем заняты.</b> Вид ожидания у долгих запросов. Не идёт ли в рабочее время копия, <code>CHECKDB</code> или перестройка индексов.</li>' +
            '<li><b>Один запрос или все.</b> Один — его план, статистика, индекс (модуль 25), история в Query Store. Все сразу — память, диск, процессор, соседи по виртуальной машине.</li>' +
            '<li><b>Исправить одним малым действием</b> и проверить, помогло ли. Пять изменений сразу ничему не научат.</li>' +
            '<li><b>Записать</b>: что было, что помогло, что сделать, чтобы не повторилось.</li></ol>' +
            '<div class="warn"><b>Перезапуск — не лечение</b>Он стирает улики: планы, ожидания, цепочку блокировок. Базы открываются заново, память пуста, первые полчаса всё ещё медленнее. А причина останется на месте.</div>'
        },
        {
          t: 'order', id: 'm31l4q1',
          q: '<p>9:10, звонит контакт-центр: «карточки клиентов не открываются». Расставьте действия.</p>',
          items: ['Спросить: у всех ли, с какого времени, что менялось', 'Посмотреть состояние баз и место на дисках', 'Проверить, кто кого ждёт', 'Найти голову цепочки и позвонить её хозяину', 'Снять сеанс и убедиться, что карточки открылись', 'Записать, что случилось, и поправить программу, которая забыла COMMIT'],
          explain: 'От общего к частному: сначала — жив ли сервер, потом — очередь, потом — виновник. Последний шаг пропускают чаще всего, и в понедельник всё повторяется.'
        },
        {
          t: 'quiz', id: 'm31l4q2',
          q: '<p>Вчера в 15:00 запрос выписки замедлился в сто раз, ночью сервер перезагрузили. Где искать, что случилось?</p>',
          options: ['В sys.dm_exec_query_stats', 'В sys.dm_exec_requests', 'В Query Store базы', 'В sys.dm_os_wait_stats'],
          answer: 2,
          explain: 'Остальные представления живут в памяти и после перезагрузки начались с нуля. Query Store хранится в базе и помнит каждый час.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm31l4t1', title: 'Включить запись', write: true,
          setup: 'ALTER DATABASE Bank SET QUERY_STORE = OFF;\nALTER DATABASE Shop SET QUERY_STORE = OFF;',
          text: '<p>Включите Query Store в базах <code>Bank</code> и <code>Shop</code>. Для <code>Bank</code> отведите под него 500 МБ (<code>MAX_STORAGE_SIZE_MB</code>).</p>',
          solution: 'ALTER DATABASE Bank SET QUERY_STORE = ON (MAX_STORAGE_SIZE_MB = 500);\nALTER DATABASE Shop SET QUERY_STORE = ON;',
          probe: [
            { sql: "SELECT name, is_query_store_on FROM sys.databases WHERE name IN (N'Bank', N'Shop');", msg: 'Хранилище включено не везде' },
            { sql: 'USE Bank; SELECT max_storage_size_mb, actual_state_desc FROM sys.database_query_store_options;', msg: 'Проверьте предел размера и режим' }
          ],
          wrong: ['ALTER DATABASE Bank SET QUERY_STORE = ON; ALTER DATABASE Shop SET QUERY_STORE = ON;', 'ALTER DATABASE Bank SET QUERY_STORE = ON (MAX_STORAGE_SIZE_MB = 500);'],
          alsoOk: ['ALTER DATABASE Shop SET QUERY_STORE = ON (OPERATION_MODE = READ_WRITE); ALTER DATABASE Bank SET QUERY_STORE = ON (OPERATION_MODE = READ_WRITE, MAX_STORAGE_SIZE_MB = 500);']
        },
        {
          t: 'task', id: 'm31l4t2', title: 'Кто ломится в дверь',
          text: '<p>Служба безопасности спрашивает, были ли неудачные попытки входа. Найдите в <b>текущем</b> журнале ошибок сервера записи со словами <b>Login failed</b>.</p>',
          solution: "EXEC sp_readerrorlog 0, 1, N'Login failed';",
          hint: 'Параметры: номер журнала, вид журнала (1 — сервер, 2 — Agent), искомый текст.',
          wrong: ['EXEC sp_readerrorlog;', "EXEC sp_readerrorlog 0, 1, N'Login succeeded';"],
          alsoOk: ["EXEC xp_readerrorlog 0, 1, N'Login failed';"]
        },
        {
          t: 'task', id: 'm31l4t3', title: 'Самый дорогой запрос утра', write: true,
          setup: "DBCC FREEPROCCACHE;\nGO\nSELECT COUNT(*) FROM Transactions WHERE Status = N'Отклонена';\nGO 5\nSELECT MAX(Balance) FROM Accounts;\nGO 20\nSELECT c.LastName, a.Balance FROM Clients c JOIN Accounts a ON a.ClientID = c.ClientID WHERE c.City = N'Ош';\nGO 3",
          text: '<p>Найдите запрос, который с утра прочитал больше всего страниц <b>в сумме</b> за все запуски. Источник — <code>sys.dm_exec_query_stats</code>, текст — <code>sys.dm_exec_sql_text(sql_handle)</code>. Выведите одну строку: <code>execution_count</code> и <code>text</code>.</p>',
          solution: 'SELECT TOP (1) q.execution_count, t.text\nFROM sys.dm_exec_query_stats q\nCROSS APPLY sys.dm_exec_sql_text(q.sql_handle) t\nORDER BY q.total_logical_reads DESC;',
          check: { result: true },
          wrong: ['SELECT TOP (1) q.execution_count, t.text FROM sys.dm_exec_query_stats q CROSS APPLY sys.dm_exec_sql_text(q.sql_handle) t ORDER BY q.execution_count DESC;', 'SELECT TOP (1) q.execution_count, t.text FROM sys.dm_exec_query_stats q CROSS APPLY sys.dm_exec_sql_text(q.sql_handle) t ORDER BY q.total_logical_reads;']
        },
        {
          t: 'quiz', id: 'm31l4t4',
          q: '<p>Нужно узнать, какие запросы идут дольше 5 секунд, не перегрузив рабочий сервер. Что выбрать?</p>',
          options: ['Записывать все запросы подряд, потом отобрать', 'Сеанс расширенных событий с условием на длительность', 'Перезапускать сервер каждую ночь', 'Каждую минуту выполнять EXEC sp_who2'],
          answer: 1,
          explain: 'Условие WHERE проверяется до записи, поэтому лишнее не собирается. Длительность события sql_statement_completed измеряется в микросекундах: 5 секунд — это 5000000.'
        },
        {
          t: 'order', id: 'm31l4t5',
          q: '<p>Отчёт, который шёл минуту, сегодня идёт час. Блокировок нет, остальные запросы работают как обычно. Что делать, по порядку?</p>',
          items: ['Посмотреть в Query Store, менялся ли план', 'Проверить статистику таблиц отчёта и их индексы', 'Обновить устаревшую статистику', 'Запустить отчёт и сравнить чтения', 'Записать причину'],
          explain: 'Беда с одним запросом — смотрим на запрос, а не на сервер. Если план испортился, а отчёт нужен срочно, прежний план можно временно закрепить.'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm31hw1', title: 'Ночное обслуживание индексов', write: true,
      setup: "CREATE INDEX IX_Transactions_Channel ON Transactions (Channel);\nCREATE INDEX IX_Transactions_Category ON Transactions (Category);\nCREATE INDEX IX_Transactions_Status ON Transactions (Status);\nUPDATE Transactions SET Category = N'Прочее' WHERE Category IS NULL;\nALTER INDEX IX_Transactions_Channel ON Transactions REBUILD;\nUPDATE TOP (700) Transactions SET Channel = N'Касса' WHERE Channel = N'Банкомат';\nALTER INDEX PK_Transactions ON Transactions REBUILD;",
      text: '<p>Измерьте фрагментацию индексов таблицы <code>Transactions</code> и обслужите их по правилу: до 5% — не трогать, от 5 до 30% — <code>REORGANIZE</code>, выше 30% — <code>REBUILD</code>. Команды можно написать отдельно для каждого индекса.</p>',
      solution: "SELECT i.name, s.avg_fragmentation_in_percent\nFROM sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'Transactions'), NULL, NULL, 'LIMITED') s\nJOIN sys.indexes i ON i.object_id = s.object_id AND i.index_id = s.index_id;\n\nALTER INDEX IX_Transactions_Channel ON Transactions REORGANIZE;\nALTER INDEX IX_Transactions_Category ON Transactions REBUILD;\n-- PK_Transactions и IX_Transactions_Status — 0%, их не трогаем",
      probe: [
        { sql: "SELECT i.name, CASE WHEN s.avg_fragmentation_in_percent = 0 THEN N'построен заново' WHEN s.avg_fragmentation_in_percent < 5 THEN N'упорядочен' ELSE N'не обслужен' END AS State FROM sys.dm_db_index_physical_stats(DB_ID(N'Bank'), OBJECT_ID(N'Bank.dbo.Transactions'), NULL, NULL, 'LIMITED') s JOIN Bank.sys.indexes i ON i.object_id = s.object_id AND i.index_id = s.index_id;", msg: 'Способ обслуживания какого-то индекса не соответствует правилу' }
      ],
      hint: 'Сначала один SELECT, потом решение по каждой строке.',
      wrong: ['ALTER INDEX ALL ON Transactions REBUILD;', 'ALTER INDEX ALL ON Transactions REORGANIZE;', 'ALTER INDEX IX_Transactions_Category ON Transactions REBUILD;']
    },
    {
      id: 'm31hw2', title: 'Программа выдаёт 9002', write: true,
      setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH INIT;\nALTER DATABASE Bank MODIFY FILE (NAME = N'Bank_log', MAXSIZE = 12MB);\nUPDATE Transactions SET Description = N'Проверка 1';\nUPDATE Transactions SET Description = N'Проверка 2';",
      text: '<p>Касса не проводит операции: ошибка 9002, журнал базы <code>Bank</code> заполнен. Верните работу:</p>' +
        "<ol><li>освободите журнал: копия в <code>C:\\SQL\\Backup\\Bank.trn</code>;</li><li>поднимите предел файла <code>Bank_log</code> до 1 ГБ (<code>MAXSIZE = 1024MB</code>), чтобы был запас;</li><li>убедитесь, что запись идёт: поставьте всем операциям <code>Description = N'Проверка 3'</code>.</li></ol>",
      solution: "BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank.trn' WITH INIT;\n\nALTER DATABASE Bank\nMODIFY FILE (NAME = N'Bank_log', MAXSIZE = 1024MB);\n\nUPDATE Transactions SET Description = N'Проверка 3';",
      probe: [
        { sql: 'USE Bank; SELECT Description, COUNT(*) AS Cnt FROM Transactions GROUP BY Description;', msg: 'Операции не обновились' },
        { sql: 'SELECT name, max_size FROM sys.database_files;', msg: 'Проверьте предел файла журнала' },
        'SELECT type FROM msdb.dbo.backupset WHERE backup_set_id > 1;',
        "SELECT recovery_model_desc FROM sys.databases WHERE name = N'Bank';"
      ],
      wrong: ["ALTER DATABASE Bank SET RECOVERY SIMPLE; UPDATE Transactions SET Description = N'Проверка 3';", "UPDATE Transactions SET Description = N'Проверка 3';", "BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank.trn'; UPDATE Transactions SET Description = N'Проверка 3';"],
      alsoOk: ["ALTER DATABASE Bank MODIFY FILE (NAME = Bank_log, MAXSIZE = 1GB); BACKUP LOG Bank TO DISK = N'C:\\SQL\\Backup\\Bank.trn'; UPDATE Transactions SET Description = N'Проверка 3';"]
    },
    {
      id: 'm31hw3', title: 'Донесение дежурного',
      text: '<p>Подготовьте запрос для дежурного: кто сейчас ждёт блокировку, кто его держит и с какого компьютера. Столбцы: <code>Waiter</code> — номер ждущего сеанса, <code>WaitSec</code> — сколько <b>секунд</b> он ждёт (<code>wait_time</code> — в миллисекундах, делите на 1000), <code>Blocker</code> — номер держащего, <code>BlockerHost</code> — его компьютер (<code>host_name</code>). Дольше ждущие — первыми.</p>',
      solution: 'SELECT r.session_id AS Waiter,\n       r.wait_time / 1000 AS WaitSec,\n       r.blocking_session_id AS Blocker,\n       b.host_name AS BlockerHost\nFROM sys.dm_exec_requests r\nJOIN sys.dm_exec_sessions b ON b.session_id = r.blocking_session_id\nORDER BY r.wait_time DESC;',
      check: { names: true, order: [[1, 'desc']] },
      hint: 'Запросы — в dm_exec_requests, компьютеры — в dm_exec_sessions. Соединять их нужно по номеру того, кто держит.',
      wrong: ['SELECT r.session_id AS Waiter, r.wait_time / 1000 AS WaitSec, r.blocking_session_id AS Blocker, b.host_name AS BlockerHost FROM sys.dm_exec_requests r JOIN sys.dm_exec_sessions b ON b.session_id = r.session_id WHERE r.blocking_session_id <> 0 ORDER BY r.wait_time DESC;', 'SELECT r.session_id AS Waiter, r.wait_time AS WaitSec, r.blocking_session_id AS Blocker, b.host_name AS BlockerHost FROM sys.dm_exec_requests r JOIN sys.dm_exec_sessions b ON b.session_id = r.blocking_session_id ORDER BY r.wait_time DESC;'],
      alsoOk: ['SELECT w.session_id AS Waiter, w.wait_duration_ms / 1000 AS WaitSec, w.blocking_session_id AS Blocker, s.host_name AS BlockerHost FROM sys.dm_os_waiting_tasks w JOIN sys.dm_exec_sessions s ON s.session_id = w.blocking_session_id ORDER BY WaitSec DESC;']
    },
    {
      id: 'm31hw4', title: 'Проверка перед копией', write: true,
      setup: 'ALTER DATABASE Shop SET AUTO_SHRINK ON;',
      text: '<p>На базе <code>Shop</code> висит чужая настройка: сжатие по расписанию (<code>AUTO_SHRINK</code>). Наведите порядок:</p>' +
        '<ol><li>выключите <code>AUTO_SHRINK</code>;</li><li>проверьте целостность <code>Shop</code> полной проверкой;</li><li>только после этого сделайте полную копию в <code>C:\\SQL\\Backup\\Shop.bak</code>.</li></ol>',
      solution: "ALTER DATABASE Shop SET AUTO_SHRINK OFF;\n\nDBCC CHECKDB (Shop) WITH NO_INFOMSGS;\n\nBACKUP DATABASE Shop\nTO DISK = N'C:\\SQL\\Backup\\Shop.bak'\nWITH INIT, CHECKSUM;",
      probe: [
        { sql: "SELECT is_auto_shrink_on FROM sys.databases WHERE name = N'Shop';", msg: 'AUTO_SHRINK всё ещё включён' },
        { sql: "SELECT COUNT(*) AS NotChecked FROM sys.databases WHERE name = N'Shop' AND CAST(DATABASEPROPERTYEX(name, 'LastGoodCheckDbTime') AS datetime) = '19000101';", msg: 'База Shop не проверена' },
        'SELECT database_name, type FROM msdb.dbo.backupset;',
        { sql: "SELECT COUNT(*) AS CheckedBeforeBackup FROM msdb.dbo.backupset WHERE backup_start_date >= CAST(DATABASEPROPERTYEX(N'Shop', 'LastGoodCheckDbTime') AS datetime);", msg: 'Проверка должна идти до копии' }
      ],
      wrong: ["ALTER DATABASE Shop SET AUTO_SHRINK OFF; BACKUP DATABASE Shop TO DISK = N'C:\\SQL\\Backup\\Shop.bak';", "DBCC CHECKDB (Shop) WITH NO_INFOMSGS; BACKUP DATABASE Shop TO DISK = N'C:\\SQL\\Backup\\Shop.bak';", "ALTER DATABASE Shop SET AUTO_SHRINK OFF; BACKUP DATABASE Shop TO DISK = N'C:\\SQL\\Backup\\Shop.bak'; DBCC CHECKDB (Shop);"],
      alsoOk: ["DBCC CHECKDB (N'Shop'); ALTER DATABASE Shop SET AUTO_SHRINK OFF WITH NO_WAIT; BACKUP DATABASE Shop TO DISK = N'C:\\SQL\\Backup\\Shop.bak' WITH FORMAT;"]
    },
    {
      id: 'm31hw5', title: 'Ловушка для долгих запросов', write: true,
      text: '<p>Программисты спорят, какой запрос тормозит. Поставьте сеанс расширенных событий <code>SlowSql</code>:</p>' +
        '<ul><li>событие — <code>sqlserver.sql_statement_completed</code>, только запросы дольше <b>2 секунд</b> (<code>duration</code> измеряется в микросекундах);</li><li>к каждому событию приписать <code>sqlserver.sql_text</code> и <code>sqlserver.username</code>;</li><li>писать в файл (<code>package0.event_file</code>) <code>C:\\SQL\\Log\\SlowSql.xel</code>;</li><li>запись должна начаться сейчас и включаться сама после перезапуска сервера.</li></ul>',
      solution: "CREATE EVENT SESSION SlowSql ON SERVER\nADD EVENT sqlserver.sql_statement_completed (\n    ACTION (sqlserver.sql_text, sqlserver.username)\n    WHERE duration > 2000000)\nADD TARGET package0.event_file (SET filename = N'C:\\SQL\\Log\\SlowSql.xel')\nWITH (STARTUP_STATE = ON);\n\nALTER EVENT SESSION SlowSql ON SERVER STATE = START;",
      probe: [
        { sql: "SELECT name, startup_state FROM sys.server_event_sessions WHERE name = N'SlowSql';", msg: 'Нет сеанса SlowSql или он не включится сам после перезапуска' },
        { sql: "SELECT name FROM sys.dm_xe_sessions WHERE name = N'SlowSql';", msg: 'Сеанс создан, но запись не идёт: его нужно запустить' },
        { sql: "SELECT e.name, REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(e.predicate, '(', ''), ')', ''), '[', ''), ']', ''), ' ', '') AS Predicate FROM sys.server_event_session_events e JOIN sys.server_event_sessions s ON s.event_session_id = e.event_session_id WHERE s.name = N'SlowSql';", msg: 'Проверьте событие и условие: duration > 2000000' },
        "SELECT a.name FROM sys.server_event_session_actions a JOIN sys.server_event_sessions s ON s.event_session_id = a.event_session_id WHERE s.name = N'SlowSql';",
        "SELECT t.name FROM sys.server_event_session_targets t JOIN sys.server_event_sessions s ON s.event_session_id = t.event_session_id WHERE s.name = N'SlowSql';"
      ],
      hint: 'Две команды: CREATE EVENT SESSION … и ALTER EVENT SESSION … STATE = START.',
      wrong: ["CREATE EVENT SESSION SlowSql ON SERVER ADD EVENT sqlserver.sql_statement_completed (ACTION (sqlserver.sql_text, sqlserver.username) WHERE duration > 2000000) ADD TARGET package0.event_file (SET filename = N'C:\\SQL\\Log\\SlowSql.xel') WITH (STARTUP_STATE = ON);", "CREATE EVENT SESSION SlowSql ON SERVER ADD EVENT sqlserver.sql_statement_completed (ACTION (sqlserver.sql_text, sqlserver.username) WHERE duration > 2000) ADD TARGET package0.event_file (SET filename = N'C:\\SQL\\Log\\SlowSql.xel') WITH (STARTUP_STATE = ON); ALTER EVENT SESSION SlowSql ON SERVER STATE = START;"],
      alsoOk: ["CREATE EVENT SESSION [SlowSql] ON SERVER ADD EVENT sqlserver.sql_statement_completed (ACTION (sqlserver.username, sqlserver.sql_text) WHERE ([duration] > (2000000))) ADD TARGET package0.event_file (SET filename = 'C:\\SQL\\Log\\SlowSql.xel', max_file_size = 50) WITH (MAX_MEMORY = 4096 KB, STARTUP_STATE = ON); ALTER EVENT SESSION [SlowSql] ON SERVER STATE = START;"]
    },
    {
      id: 'm31hw6', title: 'Понедельник, 9:15', write: true,
      setup: 'USE Bank;\nCREATE INDEX IX_Transactions_AccountID ON Transactions (AccountID) INCLUDE (Amount);\nDROP INDEX IX_Transactions_AccountID ON Transactions;\nINSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status)\nSELECT TOP (3000) TransactionID + 20000, AccountID, DATEADD(day, 3, TransDate), Amount, TransType, Channel, Status\nFROM Transactions\nORDER BY TransactionID DESC;',
      text: '<p>Два звонка сразу. Магазин: «отчёт по заказам висит». Банк: «остаток по счёту считается долго». Разберитесь с обоими.</p>' +
        '<ol><li>В магазине — очередь блокировок. Найдите её голову и завершите <b>только</b> этот сеанс.</li>' +
        '<li>В банке за выходные загрузили 3000 операций, а в пятницу кто-то удалил индекс. Создайте на <code>Transactions</code> индекс <code>IX_Transactions_AccountID</code> по <code>AccountID</code> с включённым столбцом <code>Amount</code> (<code>INCLUDE</code>).</li>' +
        '<li>Обновите статистику таблицы <code>Transactions</code>.</li></ol>',
      solution: 'KILL 58;\n\nCREATE INDEX IX_Transactions_AccountID\nON Transactions (AccountID)\nINCLUDE (Amount);\n\nUPDATE STATISTICS Transactions;',
      probe: [
        { sql: 'SELECT session_id FROM sys.dm_exec_sessions WHERE is_user_process = 1;', msg: 'Завершён не тот сеанс, лишние или ни одного' },
        { sql: 'SET SHOWPLAN_TEXT ON;\nGO\nSELECT SUM(Amount) FROM Bank.dbo.Transactions WHERE AccountID = 1005;\nGO\nSET SHOWPLAN_TEXT OFF;', msg: 'Запрос остатка всё ещё читает таблицу целиком' },
        { sql: "USE Bank; SELECT s.name, CASE WHEN p.modification_counter = 0 THEN N'свежая' ELSE N'устарела' END AS State FROM sys.stats s CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) p WHERE s.object_id = OBJECT_ID(N'Transactions') AND s.name IN (N'PK_Transactions', N'IX_Transactions_AccountID');", msg: 'Статистика таблицы не обновлена' }
      ],
      hint: 'Все три команды вы уже писали. Голову цепочки покажет запрос из третьего урока.',
      wrong: ['KILL 61; CREATE INDEX IX_Transactions_AccountID ON Transactions (AccountID) INCLUDE (Amount); UPDATE STATISTICS Transactions;', 'KILL 58; CREATE INDEX IX_Transactions_AccountID ON Transactions (AccountID) INCLUDE (Amount);', 'KILL 58; CREATE INDEX IX_Transactions_AccountID ON Transactions (Amount) INCLUDE (AccountID); UPDATE STATISTICS Transactions;'],
      alsoOk: ['UPDATE STATISTICS Transactions WITH FULLSCAN; CREATE NONCLUSTERED INDEX IX_Transactions_AccountID ON dbo.Transactions (AccountID) INCLUDE (Amount) WITH (ONLINE = ON); KILL 58;']
    }
  ]
});
