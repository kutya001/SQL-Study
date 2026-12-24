/* Модуль 32. Автоматизация, интеграция и отказоустойчивость */
COURSE.addModule({
  id: 'm32', num: 32, part: 'dba', title: 'Автоматизация, интеграция и отказоустойчивость',
  short: 'Научить сервер работать ночью без вас, обмениваться данными с соседями и пережить поломку.',
  goal: '<p>Всё, чему вы научились, до сих пор делалось руками. Теперь отдадим это серверу: копии, проверки и обслуживание — по расписанию, письмо — если что-то не так. Потом свяжем серверы между собой, перевезём базу на новый и разберёмся, какая технология от какой беды спасает.</p>',
  read: [
    ['Документация Microsoft: процедуры SQL Server Agent', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/system-stored-procedures/sql-server-agent-stored-procedures-transact-sql'],
    ['Документация Microsoft: связанные серверы', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/linked-servers/linked-servers-database-engine'],
    ['Документация Microsoft: что нужно перенести вместе с базой', 'https://learn.microsoft.com/ru-ru/sql/relational-databases/databases/manage-metadata-when-making-a-database-available-on-another-server'],
    ['Документация Microsoft: группы доступности Always On', 'https://learn.microsoft.com/ru-ru/sql/database-engine/availability-groups/windows/overview-of-always-on-availability-groups-sql-server'],
    ['Документация Microsoft: доставка журналов', 'https://learn.microsoft.com/ru-ru/sql/database-engine/log-shipping/about-log-shipping-sql-server']
  ],
  lessons: [
    /* ==================== Урок 1 ==================== */
    {
      id: 'm32l1', title: 'SQL Server Agent: пусть работает без вас', minutes: 19,
      steps: [
        {
          t: 'text', title: 'Администратор в отпуске',
          html: '<p>Копия, которую делают руками, однажды не будет сделана: отпуск, болезнь, «забыл». Работу по расписанию выполняет <b>SQL Server Agent</b> — отдельная служба рядом с сервером. Из чего она складывается:</p>' +
            '<table><tr><th>Понятие</th><th>Что это</th><th>Пример</th></tr>' +
            '<tr><td><b>Задание</b> (job)</td><td>дело, у которого есть имя</td><td>«Ночная копия»</td></tr>' +
            '<tr><td><b>Шаг</b> (step)</td><td>одна команда внутри</td><td><code>BACKUP DATABASE …</code></td></tr>' +
            '<tr><td><b>Расписание</b> (schedule)</td><td>когда запускать</td><td>каждый день в 01:00</td></tr>' +
            '<tr><td><b>Оператор</b> (operator)</td><td>кому писать о беде</td><td>dba@bank.kg</td></tr>' +
            '<tr><td><b>Предупреждение</b> (alert)</td><td>на что реагировать самому</td><td>ошибка 9002: журнал полон</td></tr></table>' +
            '<p>Всё это хранится в базе <code>msdb</code> — вот почему её копию делают вместе с рабочими.</p>' +
            '<div class="note"><b>Где Agent есть.</b> Во всех редакциях, кроме бесплатной Express. Там расписание ведёт планировщик Windows, а скрипты запускает <code>sqlcmd</code>. И проверьте службу: после установки она часто выключена и сама не запускается.</div>'
        },
        {
          t: 'example', title: 'Создать задание', write: true,
          html: '<p>Сначала убедимся, что служба работает, затем — четыре команды:</p>',
          sql: "SELECT servicename, status_desc, startup_type_desc\nFROM sys.dm_server_services;\n\nUSE msdb;\n\nEXEC sp_add_job\n    @job_name = N'Ночная копия Bank';\n\nEXEC sp_add_jobstep\n    @job_name = N'Ночная копия Bank',\n    @step_name = N'Полная копия',\n    @database_name = N'master',\n    @command = N'BACKUP DATABASE Bank TO DISK = N''C:\\SQL\\Backup\\Bank.bak'' WITH INIT, CHECKSUM;';\n\nEXEC sp_add_jobschedule\n    @job_name = N'Ночная копия Bank',\n    @name = N'Каждый день в 01:00',\n    @freq_type = 4,              -- ежедневно\n    @freq_interval = 1,          -- каждый день\n    @active_start_time = 10000;  -- 01:00:00\n\nEXEC sp_add_jobserver\n    @job_name = N'Ночная копия Bank';\n\nEXEC sp_help_jobschedule @job_name = N'Ночная копия Bank';",
          after: '<ul><li>Команда шага — это <b>текст</b>, поэтому каждый апостроф внутри неё удвоен.</li>' +
            '<li>Время пишут числом ЧЧММСС без ведущих нулей: <code>10000</code> — это 01:00:00, <code>233000</code> — 23:30.</li>' +
            '<li><code>sp_add_jobserver</code> назначает задание этому серверу. Её забывают чаще всего, и задание молча не запускается.</li></ul>' +
            '<p>В SSMS всё то же делают мышью: Agent → Jobs → New Job. Но скрипт можно сохранить и повторить на другом сервере, а щелчки — нет.</p>'
        },
        {
          t: 'text', title: 'Как записать расписание',
          html: '<table><tr><th>Хочу</th><th><code>@freq_type</code></th><th><code>@freq_interval</code></th><th>Ещё</th></tr>' +
            '<tr><td>каждый день</td><td>4</td><td>1</td><td></td></tr>' +
            '<tr><td>по воскресеньям</td><td>8</td><td>1</td><td><code>@freq_recurrence_factor = 1</code> — каждую неделю</td></tr>' +
            '<tr><td>по будням</td><td>8</td><td>62</td><td>то же</td></tr>' +
            '<tr><td>первого числа месяца</td><td>16</td><td>1</td><td><code>@freq_recurrence_factor = 1</code> — каждый месяц</td></tr>' +
            '<tr><td>каждые 10 минут</td><td>4</td><td>1</td><td><code>@freq_subday_type = 4</code> (минуты), <code>@freq_subday_interval = 10</code></td></tr></table>' +
            '<p>Дни недели складывают, как гири: воскресенье 1, понедельник 2, вторник 4, среда 8, четверг 16, пятница 32, суббота 64. Будни — 2 + 4 + 8 + 16 + 32 = <b>62</b>.</p>' +
            '<p>Чтобы задание работало только днём, добавьте <code>@active_start_time = 80000</code> и <code>@active_end_time = 200000</code>.</p>'
        },
        {
          t: 'example', title: 'Прошла ночь', write: true,
          setup: "EXEC msdb.dbo.sp_add_job @job_name = N'Ночная копия Bank';\nEXEC msdb.dbo.sp_add_jobstep @job_name = N'Ночная копия Bank', @step_name = N'Полная копия', @database_name = N'master', @command = N'BACKUP DATABASE Bank TO DISK = N''C:\\SQL\\Backup\\Bank.bak'' WITH INIT;';\nEXEC msdb.dbo.sp_add_jobschedule @job_name = N'Ночная копия Bank', @name = N'Каждый день в 01:00', @freq_type = 4, @freq_interval = 1, @active_start_time = 10000;\nEXEC msdb.dbo.sp_add_jobserver @job_name = N'Ночная копия Bank';\nEXEC msdb.dbo.sp_add_job @job_name = N'Копия Shop';\nEXEC msdb.dbo.sp_add_jobstep @job_name = N'Копия Shop', @step_name = N'Полная копия', @database_name = N'master', @command = N'BACKUP DATABASE Shop TO DISK = N''Z:\\Shop.bak'' WITH INIT;';\nEXEC msdb.dbo.sp_add_jobschedule @job_name = N'Копия Shop', @name = N'Каждый день в 01:30', @freq_type = 4, @freq_interval = 1, @active_start_time = 13000;\nEXEC msdb.dbo.sp_add_jobserver @job_name = N'Копия Shop';",
          html: '<p>На сервере два задания: копия <code>Bank</code> в 01:00 и копия <code>Shop</code> в 01:30. Переведём часы на сутки вперёд и посмотрим, что записано в истории:</p>',
          sql: "WAITFOR DELAY '23:59:59';   -- на учебном сервере часы просто переводятся\n\nSELECT j.name, h.step_id, h.run_status, h.run_date, h.run_time, h.message\nFROM msdb.dbo.sysjobhistory h\nJOIN msdb.dbo.sysjobs j ON j.job_id = h.job_id\nORDER BY h.instance_id;",
          after: '<p><code>run_status</code>: <b>1</b> — успешно, <b>0</b> — сбой. Строка с <code>step_id = 0</code> — итог задания, остальные — шаги.</p>' +
            '<p>Копия <code>Shop</code> упала: диска <code>Z:</code> нет, причина — в <code>message</code> у шага. Утром её никто не заметит, если не смотреть нарочно. А задание, которое <b>не запустилось</b>, вообще не оставит здесь строки.</p>'
        },
        {
          t: 'text', title: 'Молчание — не признак здоровья',
          html: '<p>Задания падают тихо: кончилось место, сменили пароль, переименовали папку. О плохом сервер должен сообщать сам. Для этого нужны три настройки:</p>' +
            '<ol><li><b>Почта</b> (Database Mail): включить её в <code>sp_configure</code>, завести учётную запись и профиль.</li>' +
            '<li><b>Оператор</b> с адресом — лучше общим для отдела, а не личным.</li>' +
            '<li>У каждого важного задания — «сообщить при сбое»: <code>@notify_level_email = 2</code>.</li></ol>' +
            '<p>И ещё два правила:</p>' +
            "<ul><li><b>Владелец задания — не человек.</b> Сотрудник уволился, его учётную запись Windows удалили — и ночные копии прекратились: Agent больше не может проверить владельца. Обычно владельцем делают <code>sa</code>: <code>@owner_login_name = N'sa'</code>.</li>" +
            '<li><b>Проверять и то, чего не было.</b> Письмо придёт, если задание упало. Если выключена сама служба Agent, не придёт ничего. Поэтому утренний отчёт о копиях (модуль 30) не заменить уведомлениями.</li></ul>'
        },
        {
          t: 'example', title: 'Письмо при сбое', write: true,
          setup: "EXEC sp_configure 'show advanced options', 1; RECONFIGURE;\nEXEC sp_configure 'Database Mail XPs', 1; RECONFIGURE;\nEXEC msdb.dbo.sysmail_add_account_sp @account_name = N'Почта банка', @email_address = N'sql@bank.kg', @mailserver_name = N'smtp.bank.kg';\nEXEC msdb.dbo.sysmail_add_profile_sp @profile_name = N'DBA';\nEXEC msdb.dbo.sysmail_add_profileaccount_sp @profile_name = N'DBA', @account_name = N'Почта банка', @sequence_number = 1;\nEXEC msdb.dbo.sysmail_add_principalprofile_sp @profile_name = N'DBA', @principal_name = N'public', @is_default = 1;",
          html: '<p>Почта уже настроена: профиль <code>DBA</code>. Заводим оператора и задание, которое обязательно упадёт:</p>',
          sql: "USE msdb;\nEXEC sp_add_operator\n    @name = N'Дежурный', @email_address = N'dba@bank.kg';\n\nEXEC sp_add_job\n    @job_name = N'Копия Shop',\n    @owner_login_name = N'sa',\n    @notify_level_email = 2,     -- 1 — при успехе, 2 — при сбое, 3 — всегда\n    @notify_email_operator_name = N'Дежурный';\nEXEC sp_add_jobstep\n    @job_name = N'Копия Shop', @step_name = N'Копия',\n    @database_name = N'master',\n    @retry_attempts = 2, @retry_interval = 5,\n    @command = N'BACKUP DATABASE Shop TO DISK = N''Z:\\Shop.bak'';';\nEXEC sp_add_jobserver @job_name = N'Копия Shop';\n\nEXEC sp_start_job N'Копия Shop';\n\nSELECT recipients, subject, body FROM dbo.sysmail_allitems;",
          after: '<p><code>sp_start_job</code> запускает задание сразу, не дожидаясь расписания, — так проверяют новое задание. <code>@retry_attempts = 2</code> велит повторить шаг дважды с паузой в 5 минут: сеть моргнула — не повод будить человека.</p>' +
            '<div class="note"><b>На учебном сервере</b> письма никуда не уходят, их видно только в <code>sysmail_allitems</code>. На настоящем в свойствах Agent нужно ещё разрешить ему пользоваться почтой: Alert System → Enable mail profile, затем перезапустить службу.</div>'
        },
        {
          t: 'text', title: 'Что поставить в расписание',
          html: '<table><tr><th>Когда</th><th>Что</th><th>Откуда</th></tr>' +
            '<tr><td>каждые 5–15 минут</td><td>копия журнала</td><td>модуль 30</td></tr>' +
            '<tr><td>каждую ночь</td><td>полная или разностная копия и перенос её в другое место</td><td>модуль 30</td></tr>' +
            '<tr><td>раз в неделю</td><td><code>DBCC CHECKDB</code></td><td>модуль 31</td></tr>' +
            '<tr><td>раз в неделю</td><td>индексы, у которых это имеет смысл; статистика</td><td>модуль 31</td></tr>' +
            '<tr><td>раз в неделю</td><td><code>sp_cycle_errorlog</code>, удаление старых копий и истории</td><td></td></tr>' +
            '<tr><td>каждое утро</td><td>отчёт: у каких баз нет свежей копии, какие задания упали</td><td>модули 30 и 32</td></tr></table>' +
            '<p>Тяжёлые задания разводят по времени: перестройка индексов во время полной копии замедлит обе. И не ставьте всё на ровные часы — в 01:00 обычно просыпается весь банк.</p>'
        },
        {
          t: 'quiz', id: 'm32l1q1',
          q: '<p>Задание создано, шаг и расписание добавлены, служба Agent работает. Прошла неделя — в истории ни одного запуска. Чего, скорее всего, не хватает?</p>',
          options: ['Оператора', 'Команды sp_add_jobserver', 'Почтового профиля', 'Второго шага'],
          answer: 1,
          explain: 'Без sp_add_jobserver задание не привязано ни к одному серверу. Запуск вручную тоже не пройдёт: ошибка 14256.'
        },
        {
          t: 'quiz', id: 'm32l1q2',
          q: '<p>Что означает <code>@freq_type = 8, @freq_interval = 34, @freq_recurrence_factor = 1, @active_start_time = 83000</code>?</p>',
          options: ['Каждые 34 дня в 08:30', 'По понедельникам и пятницам в 08:30', '34 раза в неделю', 'По понедельникам и пятницам в 20:30'],
          answer: 1,
          explain: '8 — еженедельно, 34 = 2 + 32 — понедельник и пятница. 83000 читается справа: 00 секунд, 30 минут, 8 часов.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm32l1t1', title: 'Проверка базы заданием', write: true,
          text: '<p>Создайте задание <code>Проверка Bank</code> с одним шагом <code>CHECKDB</code> (имя шага). Шаг выполняется в базе <code>master</code>, его команда — <code>DBCC CHECKDB (Bank) WITH NO_INFOMSGS;</code>. Назначьте задание этому серверу и один раз запустите вручную. Расписание пока не нужно.</p>',
          solution: "USE msdb;\nEXEC sp_add_job @job_name = N'Проверка Bank';\n\nEXEC sp_add_jobstep\n    @job_name = N'Проверка Bank',\n    @step_name = N'CHECKDB',\n    @database_name = N'master',\n    @command = N'DBCC CHECKDB (Bank) WITH NO_INFOMSGS;';\n\nEXEC sp_add_jobserver @job_name = N'Проверка Bank';\n\nEXEC sp_start_job N'Проверка Bank';",
          probe: [
            { sql: 'SELECT j.name, s.step_name, s.database_name FROM msdb.dbo.sysjobs j JOIN msdb.dbo.sysjobsteps s ON s.job_id = j.job_id;', msg: 'Проверьте имя задания, имя шага и базу' },
            { sql: 'SELECT step_id, run_status FROM msdb.dbo.sysjobhistory;', msg: 'Задание должно было выполниться один раз и успешно' },
            { sql: "SELECT COUNT(*) AS NotChecked FROM sys.databases WHERE name = N'Bank' AND CAST(DATABASEPROPERTYEX(name, 'LastGoodCheckDbTime') AS datetime) = '19000101';", msg: 'Задание выполнилось, но база Bank не проверена: посмотрите на команду шага' }
          ],
          hint: 'Четыре вызова: sp_add_job, sp_add_jobstep, sp_add_jobserver, sp_start_job.',
          wrong: ["USE msdb; EXEC sp_add_job @job_name = N'Проверка Bank'; EXEC sp_add_jobstep @job_name = N'Проверка Bank', @step_name = N'CHECKDB', @database_name = N'master', @command = N'DBCC CHECKDB (Bank) WITH NO_INFOMSGS;'; EXEC sp_start_job N'Проверка Bank';", "USE msdb; EXEC sp_add_job @job_name = N'Проверка Bank'; EXEC sp_add_jobstep @job_name = N'Проверка Bank', @step_name = N'CHECKDB', @database_name = N'master', @command = N'DBCC CHECKDB (Bank) WITH NO_INFOMSGS;'; EXEC sp_add_jobserver @job_name = N'Проверка Bank';", "USE msdb; EXEC sp_add_job @job_name = N'Проверка Bank'; EXEC sp_add_jobstep @job_name = N'Проверка Bank', @step_name = N'CHECKDB', @database_name = N'master', @command = N'DBCC CHECKDB WITH NO_INFOMSGS;'; EXEC sp_add_jobserver @job_name = N'Проверка Bank'; EXEC sp_start_job N'Проверка Bank';"],
          alsoOk: ["EXEC msdb.dbo.sp_add_job @job_name = 'Проверка Bank', @owner_login_name = 'sa'; EXEC msdb.dbo.sp_add_jobstep @job_name = 'Проверка Bank', @step_id = 1, @step_name = 'CHECKDB', @subsystem = 'TSQL', @database_name = 'master', @command = 'DBCC CHECKDB (N''Bank'')'; EXEC msdb.dbo.sp_add_jobserver @job_name = 'Проверка Bank', @server_name = N'(local)'; EXEC msdb.dbo.sp_start_job @job_name = 'Проверка Bank';"]
        },
        {
          t: 'task', id: 'm32l1t2', title: 'Каждое воскресенье в три', write: true,
          setup: "EXEC msdb.dbo.sp_add_job @job_name = N'Проверка Bank';\nEXEC msdb.dbo.sp_add_jobstep @job_name = N'Проверка Bank', @step_name = N'CHECKDB', @database_name = N'master', @command = N'DBCC CHECKDB (Bank) WITH NO_INFOMSGS;';\nEXEC msdb.dbo.sp_add_jobserver @job_name = N'Проверка Bank';",
          text: '<p>Задание <code>Проверка Bank</code> уже есть, но запускается только руками. Добавьте ему расписание: <b>каждое воскресенье в 03:00</b>. Имя расписания — любое.</p>',
          solution: "EXEC msdb.dbo.sp_add_jobschedule\n    @job_name = N'Проверка Bank',\n    @name = N'Воскресенье, 03:00',\n    @freq_type = 8,\n    @freq_interval = 1,\n    @freq_recurrence_factor = 1,\n    @active_start_time = 30000;",
          probe: [
            { sql: "SELECT s.enabled, s.freq_type, s.freq_interval, s.freq_recurrence_factor, s.active_start_time FROM msdb.dbo.sysjobs j JOIN msdb.dbo.sysjobschedules js ON js.job_id = j.job_id JOIN msdb.dbo.sysschedules s ON s.schedule_id = js.schedule_id WHERE j.name = N'Проверка Bank';", msg: 'Расписание другое. Еженедельно — freq_type 8, воскресенье — 1, время — ЧЧММСС числом' }
          ],
          wrong: ["EXEC msdb.dbo.sp_add_jobschedule @job_name = N'Проверка Bank', @name = N'в', @freq_type = 4, @freq_interval = 7, @active_start_time = 30000;", "EXEC msdb.dbo.sp_add_jobschedule @job_name = N'Проверка Bank', @name = N'в', @freq_type = 8, @freq_interval = 7, @freq_recurrence_factor = 1, @active_start_time = 30000;", "EXEC msdb.dbo.sp_add_jobschedule @job_name = N'Проверка Bank', @name = N'в', @freq_type = 8, @freq_interval = 1, @freq_recurrence_factor = 1, @active_start_time = 300;"],
          alsoOk: ["USE msdb; EXEC sp_add_schedule @schedule_name = N'Вс', @freq_type = 8, @freq_interval = 1, @freq_recurrence_factor = 1, @active_start_time = 030000; EXEC sp_attach_schedule @job_name = N'Проверка Bank', @schedule_name = N'Вс';"]
        },
        {
          t: 'task', id: 'm32l1t3', title: 'Что упало ночью', write: true,
          setup: "EXEC msdb.dbo.sp_add_job @job_name = N'Копия Bank';\nEXEC msdb.dbo.sp_add_jobstep @job_name = N'Копия Bank', @step_name = N'Копия', @database_name = N'master', @command = N'BACKUP DATABASE Bank TO DISK = N''C:\\SQL\\Backup\\Bank.bak'';';\nEXEC msdb.dbo.sp_add_jobserver @job_name = N'Копия Bank';\nEXEC msdb.dbo.sp_add_job @job_name = N'Копия Shop';\nEXEC msdb.dbo.sp_add_jobstep @job_name = N'Копия Shop', @step_name = N'Копия', @database_name = N'master', @command = N'BACKUP DATABASE Shop TO DISK = N''Z:\\Shop.bak'';';\nEXEC msdb.dbo.sp_add_jobserver @job_name = N'Копия Shop';\nEXEC msdb.dbo.sp_add_job @job_name = N'Чистка выгрузки';\nEXEC msdb.dbo.sp_add_jobstep @job_name = N'Чистка выгрузки', @step_name = N'Удалить', @database_name = N'Bank', @command = N'DELETE FROM ImportRows;', @on_fail_action = 3;\nEXEC msdb.dbo.sp_add_jobstep @job_name = N'Чистка выгрузки', @step_name = N'Статистика', @database_name = N'Bank', @command = N'EXEC sp_updatestats;';\nEXEC msdb.dbo.sp_add_jobserver @job_name = N'Чистка выгрузки';\nEXEC msdb.dbo.sp_start_job N'Копия Bank';\nEXEC msdb.dbo.sp_start_job N'Копия Shop';\nEXEC msdb.dbo.sp_start_job N'Чистка выгрузки';",
          text: '<p>Утром нужно знать обо всех неудачах, в том числе внутри заданий, которые в целом закончились успешно. Выведите <b>шаги</b>, завершившиеся сбоем: имя задания <code>name</code>, имя шага <code>step_name</code> и текст ошибки <code>message</code>. Итоговые строки заданий (<code>step_id = 0</code>) не показывайте.</p>',
          solution: 'SELECT j.name, h.step_name, h.message\nFROM msdb.dbo.sysjobhistory h\nJOIN msdb.dbo.sysjobs j ON j.job_id = h.job_id\nWHERE h.run_status = 0\n  AND h.step_id > 0;',
          check: { result: true },
          wrong: ['SELECT j.name, h.step_name, h.message FROM msdb.dbo.sysjobhistory h JOIN msdb.dbo.sysjobs j ON j.job_id = h.job_id WHERE h.run_status = 0 AND h.step_id = 0;', 'SELECT j.name, h.step_name, h.message FROM msdb.dbo.sysjobhistory h JOIN msdb.dbo.sysjobs j ON j.job_id = h.job_id WHERE h.run_status = 0;'],
          alsoOk: ['USE msdb; SELECT j.name, h.step_name, h.message FROM sysjobs j JOIN sysjobhistory h ON j.job_id = h.job_id WHERE h.step_id <> 0 AND h.run_status <> 1;']
        },
        {
          t: 'quiz', id: 'm32l1t4',
          q: '<p>Ночные копии делает задание, которое создал и которым владеет сотрудник <code>BANK\\asanov</code>. Он уволился, и его учётную запись Windows удалили. Что будет с копиями?</p>',
          options: ['Ничего, задание живёт само', 'Скорее всего, прекратятся: у задания больше нет действующего владельца', 'Перейдут к другому сотруднику', 'Удалятся вместе с учётной записью'],
          answer: 1,
          explain: 'Agent проверяет владельца при каждом запуске, а Windows о нём уже не знает. Поэтому владельцем делают sa или отдельную служебную запись. Кто чем владеет, видно по owner_sid в msdb.dbo.sysjobs.'
        },
        {
          t: 'task', id: 'm32l1t5', title: 'Журнал каждые 15 минут', write: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH INIT;",
          text: '<p>Создайте задание <code>Журнал Bank</code>: один шаг копирует журнал базы <code>Bank</code> в файл <code>C:\\SQL\\Backup\\Bank.trn</code>, дописывая новую копию к прежним. Расписание — каждый день, круглые сутки, <b>каждые 15 минут</b>. Задание должно быть готово к работе: через час в истории копий появятся первые записи.</p>',
          solution: "USE msdb;\nEXEC sp_add_job @job_name = N'Журнал Bank';\n\nEXEC sp_add_jobstep\n    @job_name = N'Журнал Bank',\n    @step_name = N'BACKUP LOG',\n    @database_name = N'master',\n    @command = N'BACKUP LOG Bank TO DISK = N''C:\\SQL\\Backup\\Bank.trn'';';\n\nEXEC sp_add_jobschedule\n    @job_name = N'Журнал Bank',\n    @name = N'Каждые 15 минут',\n    @freq_type = 4,\n    @freq_interval = 1,\n    @freq_subday_type = 4,\n    @freq_subday_interval = 15;\n\nEXEC sp_add_jobserver @job_name = N'Журнал Bank';",
          probe: [
            { sql: "SELECT s.freq_type, s.freq_interval, s.freq_subday_type, s.freq_subday_interval FROM msdb.dbo.sysjobs j JOIN msdb.dbo.sysjobschedules js ON js.job_id = j.job_id JOIN msdb.dbo.sysschedules s ON s.schedule_id = js.schedule_id WHERE j.name = N'Журнал Bank';", msg: 'Проверьте расписание' },
            { sql: "WAITFOR DELAY '02:00:00'; SELECT s.type, COUNT(*) AS Cnt, MAX(s.position) AS LastPosition FROM msdb.dbo.backupset s WHERE s.type = 'L' GROUP BY s.type;", msg: 'Прошло два часа, а копий журнала в файле не столько, сколько нужно' }
          ],
          hint: 'freq_subday_type = 4 — минуты. INIT здесь не нужен: он стирал бы предыдущие копии.',
          wrong: ["USE msdb; EXEC sp_add_job @job_name = N'Журнал Bank'; EXEC sp_add_jobstep @job_name = N'Журнал Bank', @step_name = N'BACKUP LOG', @database_name = N'master', @command = N'BACKUP LOG Bank TO DISK = N''C:\\SQL\\Backup\\Bank.trn'' WITH INIT;'; EXEC sp_add_jobschedule @job_name = N'Журнал Bank', @name = N'К', @freq_type = 4, @freq_interval = 1, @freq_subday_type = 4, @freq_subday_interval = 15; EXEC sp_add_jobserver @job_name = N'Журнал Bank';", "USE msdb; EXEC sp_add_job @job_name = N'Журнал Bank'; EXEC sp_add_jobstep @job_name = N'Журнал Bank', @step_name = N'BACKUP LOG', @database_name = N'master', @command = N'BACKUP LOG Bank TO DISK = N''C:\\SQL\\Backup\\Bank.trn'';'; EXEC sp_add_jobschedule @job_name = N'Журнал Bank', @name = N'К', @freq_type = 4, @freq_interval = 1, @freq_subday_type = 8, @freq_subday_interval = 15; EXEC sp_add_jobserver @job_name = N'Журнал Bank';", "USE msdb; EXEC sp_add_job @job_name = N'Журнал Bank'; EXEC sp_add_jobstep @job_name = N'Журнал Bank', @step_name = N'BACKUP LOG', @database_name = N'master', @command = N'BACKUP LOG Bank TO DISK = N''C:\\SQL\\Backup\\Bank.trn'';'; EXEC sp_add_jobschedule @job_name = N'Журнал Bank', @name = N'К', @freq_type = 4, @freq_interval = 1, @freq_subday_type = 4, @freq_subday_interval = 15;"]
        }
      ]
    },
    /* ==================== Урок 2 ==================== */
    {
      id: 'm32l2', title: 'Обмен между серверами и переезд базы', minutes: 20,
      steps: [
        {
          t: 'text', title: 'Пять способов передать данные',
          html: '<p>Данные нужны в другом месте: отчётному серверу, филиалу, бухгалтерии. Способов много, и выбирают их по двум вопросам: <b>сколько данных</b> и <b>как свежо</b>.</p>' +
            '<table><tr><th>Способ</th><th>Когда подходит</th></tr>' +
            '<tr><td><b>Связанный сервер</b> (linked server)</td><td>заглянуть в чужую таблицу прямо из запроса, забрать немного строк</td></tr>' +
            '<tr><td><code>bcp</code> и <code>BULK INSERT</code></td><td>много строк через файл, быстро и просто</td></tr>' +
            '<tr><td><b>SSIS</b> (Integration Services)</td><td>сложная загрузка: много источников, преобразования, журнал ошибок</td></tr>' +
            '<tr><td><b>Репликация</b></td><td>часть таблиц нужна там постоянно и почти сразу</td></tr>' +
            '<tr><td><b>Копия и восстановление</b></td><td>нужна вся база целиком</td></tr></table>'
        },
        {
          t: 'example', title: 'Связанный сервер', write: true,
          html: '<p>Дадим соседнему серверу имя <code>FILIAL</code> и прочитаем с него справочник магазинов:</p>',
          sql: "EXEC sp_addlinkedserver\n    @server = N'FILIAL',            -- как будем называть\n    @srvproduct = N'',\n    @provider = N'MSOLEDBSQL',\n    @datasrc = N'SQL-KURS';         -- настоящее имя в сети\n\nSELECT name, data_source, is_linked FROM sys.servers;\n\nSELECT StoreID, StoreName, City\nFROM FILIAL.Shop.dbo.Stores;",
          after: '<p>Имя из четырёх частей: <b>сервер.база.схема.таблица</b>. Дальше с таблицей можно делать что угодно, в том числе соединять со своими.</p>' +
            '<p>На другом сервере вас тоже должны узнать. Кем представляться, задаёт <code>sp_addlinkedsrvlogin</code>. Заведите для этого отдельный логин с правом только читать: иначе каждый, кто может писать запросы у вас, получит чужие права там.</p>' +
            '<div class="note"><b>На учебном сервере</b> второго компьютера нет, поэтому <code>FILIAL</code> ссылается на этот же сервер. Команды и результат такие же, как между двумя настоящими.</div>'
        },
        {
          t: 'example', title: 'OPENQUERY: пусть работает тот сервер',
          setup: "EXEC sp_addlinkedserver @server = N'FILIAL', @srvproduct = N'', @provider = N'MSOLEDBSQL', @datasrc = N'SQL-KURS';",
          html: '<p>Сколько оплаченных заказов в базе филиала? Спросим двумя способами:</p>',
          sql: "SELECT COUNT(*) AS Paid\nFROM FILIAL.Shop.dbo.Orders\nWHERE Status = N'Оплачен';\n\nSELECT Paid\nFROM OPENQUERY(FILIAL,\n    'SELECT COUNT(*) AS Paid\n     FROM Shop.dbo.Orders\n     WHERE Status = N''Оплачен''');",
          after: '<p>Ответ один, а работа разная. Первый запрос ваш сервер может выполнить так: притащить к себе <b>все</b> строки по сети и посчитать тут. Часто он догадывается переложить работу, но с соединениями и функциями — не всегда.</p>' +
            '<p><code>OPENQUERY</code> отправляет текст запроса целиком: считает филиал, по сети едет одно число. Для больших таблиц разница — минуты против секунд.</p>' +
            '<p>Запрос внутри — строка, апострофы в ней удвоены. Подставить туда переменную нельзя.</p>'
        },
        {
          t: 'example', title: 'bcp: таблица в файл', write: true,
          setup: "EXEC sp_configure 'show advanced options', 1; RECONFIGURE;\nEXEC sp_configure 'xp_cmdshell', 1; RECONFIGURE;",
          html: '<p><code>bcp</code> — программа командной строки: выгружает таблицу или запрос в файл и загружает обратно. Обычно её запускают из окна команд. Здесь окна нет, поэтому вызовем через <code>xp_cmdshell</code>:</p>',
          sql: "EXEC xp_cmdshell 'bcp Bank.dbo.Branches out C:\\Data\\branches.txt -c -C 65001 -t; -T -S SQL-KURS';\n\nEXEC xp_cmdshell 'type C:\\Data\\branches.txt';",
          after: '<ul><li><code>out</code> — выгрузить таблицу, <code>in</code> — загрузить, <code>queryout</code> — выгрузить результат запроса.</li>' +
            '<li><code>-c</code> — текстом, <code>-C 65001</code> — в кодировке UTF-8, чтобы не испортились русские буквы, <code>-t;</code> — между столбцами точка с запятой, <code>-T</code> — войти под своей учётной записью Windows, <code>-S</code> — имя сервера.</li></ul>' +
            '<div class="warn"><b>xp_cmdshell держат выключенным</b>Она выполняет команды Windows от имени службы SQL Server — подарок для взломщика. В примере её включили заранее, в жизни вместо неё есть шаг задания Agent с типом CmdExec.</div>'
        },
        {
          t: 'example', title: 'BULK INSERT: файл в таблицу', write: true,
          html: '<p>Нацбанк прислал курсы: файл <code>C:\\Data\\rates.csv</code>, первая строка — заголовок.</p>',
          sql: "BULK INSERT CurrencyRates\nFROM 'C:\\Data\\rates.csv'\nWITH (\n    FORMAT = 'CSV',\n    FIELDTERMINATOR = ',',\n    FIRSTROW = 2          -- пропустить заголовок\n);\n\nSELECT * FROM CurrencyRates WHERE RateDate > '20261030';",
          after: '<p>Шесть строк одной командой. Путь — снова на диске <b>сервера</b>, и читает файл служба SQL Server: у неё должны быть права на папку.</p>' +
            '<p>Чужому файлу не верят: сначала его загружают в промежуточную таблицу из текстовых столбцов, проверяют и только потом переносят в рабочую.</p>'
        },
        {
          t: 'text', title: 'SSIS: когда скрипта мало',
          html: '<p>Представьте загрузку: три файла Excel, база 1С и сайт с курсами; лишнее отсеять, коды заменить, ошибки сложить отдельно, при сбое — письмо. Скриптом это писать долго, поддерживать — ещё дольше.</p>' +
            '<p><b>SQL Server Integration Services</b> — конструктор таких загрузок. В Visual Studio вы рисуете схему из блоков: источник → преобразования → получатель. Получается <b>пакет</b> (package). Его кладут на сервер, в каталог <code>SSISDB</code>, и запускают шагом задания Agent. Там же видны отчёты: сколько строк прошло и на чём упало.</p>' +
            '<ul><li>Нужна разовая загрузка одного файла — хватит <code>BULK INSERT</code> или мастера импорта в SSMS (он сам создаёт пакет SSIS).</li>' +
            '<li>Обе базы на SQL Server, и обработка простая — хватит запроса и задания.</li>' +
            '<li>Много разных источников и правил — берите SSIS.</li></ul>' +
            '<div class="note"><b>На учебном сервере</b> SSIS нет: достаточно знать, что это и когда о нём вспомнить.</div>'
        },
        {
          t: 'text', title: 'Переезд: что не поместилось в копию',
          html: '<p>Новый сервер куплен, базу восстановили из копии — и ничего не работает. Потому что рядом с базой жило много чего ещё:</p>' +
            '<table><tr><th>Что осталось на старом сервере</th><th>Где лежало</th><th>Что увидите</th></tr>' +
            '<tr><td>логины и пароли</td><td><code>master</code></td><td>пользователь в базе есть, а войти не может</td></tr>' +
            '<tr><td>задания и операторы</td><td><code>msdb</code></td><td>копии молча не делаются</td></tr>' +
            '<tr><td>связанные серверы, настройки <code>sp_configure</code></td><td><code>master</code></td><td>часть отчётов падает</td></tr>' +
            '<tr><td>сертификат шифрования</td><td><code>master</code></td><td>база не восстановится: ошибка 33111</td></tr></table>' +
            '<p>Ещё два правила. Копию <b>старой</b> версии новый сервер поднимет, наоборот — никогда. И уровень совместимости после переезда остаётся прежним: база ведёт себя по-старому, пока вы не переключите <code>COMPATIBILITY_LEVEL</code> — сознательно и после проверки.</p>' +
            '<p>Перенести можно и файлами: <code>sp_detach_db</code>, скопировать <code>.mdf</code> и <code>.ldf</code>, <code>CREATE DATABASE … FOR ATTACH</code>. Но копия безопаснее: старая база при этом продолжает работать, и есть куда вернуться.</p>'
        },
        {
          t: 'example', title: 'Потерянный пользователь', write: true,
          setup: "CREATE LOGIN kassa WITH PASSWORD = N'Tulpan-7-Ozero';\nCREATE USER kassa FOR LOGIN kassa;\nALTER ROLE db_datareader ADD MEMBER kassa;\nBACKUP DATABASE Bank TO DISK = N'\\\\nas\\move\\Bank.bak' WITH INIT, COPY_ONLY;\nDROP LOGIN kassa;\nCREATE LOGIN kassa WITH PASSWORD = N'Tulpan-7-Ozero';",
          html: '<p>Копию <code>Bank</code> привезли на новый сервер, логин <code>kassa</code> создали заново, с тем же именем и паролем. А касса не входит:</p>',
          sql: "RESTORE DATABASE Bank_new FROM DISK = N'\\\\nas\\move\\Bank.bak'\nWITH MOVE N'Bank' TO N'D:\\SQL\\Data\\Bank_new.mdf',\n     MOVE N'Bank_log' TO N'D:\\SQL\\Data\\Bank_new_log.ldf';\nGO\nUSE Bank_new;\nSELECT dp.name AS OrphanUser\nFROM sys.database_principals dp\nLEFT JOIN sys.server_principals sp ON sp.sid = dp.sid\nWHERE dp.type = 'S' AND dp.principal_id > 4 AND sp.sid IS NULL;\n\nALTER USER kassa WITH LOGIN = kassa;\n\nEXECUTE AS LOGIN = N'kassa';\nSELECT COUNT(*) AS Clients FROM dbo.Clients;\nREVERT;",
          after: '<p>Пользователя с логином связывает не имя, а внутренний номер — <b>SID</b>. У нового логина он другой, и пользователь остался без пары (orphaned user). <code>ALTER USER … WITH LOGIN</code> связывает их снова, права при этом сохраняются.</p>' +
            '<p>Уберите эту строку — касса получит ошибку 916. Чтобы проблемы не было вовсе, логины переносят скриптом вместе с SID: <code>CREATE LOGIN … WITH PASSWORD = …, SID = 0x…</code>. С логинами Windows такого не бывает: их SID хранит домен.</p>'
        },
        {
          t: 'order', id: 'm32l2q1',
          q: '<p>База переезжает на новый сервер в субботу. Расставьте шаги.</p>',
          items: ['Заранее: перенести логины, задания и связанные серверы', 'Заранее: пробный переезд и проверка программы', 'Суббота: закрыть программу и сделать последнюю копию', 'Восстановить базу на новом сервере и проверить пользователей', 'Переключить программу на новый сервер', 'Сделать копию на новом сервере, старую базу оставить выключенной'],
          explain: 'Всё, что можно сделать заранее, делают заранее. Старую базу удаляют через неделю-другую: это путь назад.'
        },
        {
          t: 'quiz', id: 'm32l2q2',
          q: '<p>Копию базы с SQL Server 2022 пытаются восстановить на SQL Server 2019. Что получится?</p>',
          options: ['Восстановится, если уровень совместимости 150', 'Ошибка: на более старую версию восстановить нельзя', 'Восстановится без новых функций', 'Восстановится, но только для чтения'],
          answer: 1,
          explain: 'Формат файлов новее, старый сервер его не знает, и уровень совместимости тут не помогает. Назад данные переносят скриптами, bcp или SSIS.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm32l2t1', title: 'Сервер магазина под рукой', write: true,
          text: '<p>Банку нужны данные магазинов. Создайте связанный сервер с именем <code>MAGAZIN</code> (источник <code>@datasrc</code> — <code>SQL-KURS</code>, поставщик — <code>MSOLEDBSQL</code>). Через него скопируйте из <code>Shop.dbo.Stores</code> столбцы <code>StoreID</code>, <code>StoreName</code>, <code>City</code> в новую таблицу <code>MagazinStores</code> базы <code>Bank</code>.</p>',
          solution: "EXEC sp_addlinkedserver\n    @server = N'MAGAZIN',\n    @srvproduct = N'',\n    @provider = N'MSOLEDBSQL',\n    @datasrc = N'SQL-KURS';\nGO\nSELECT StoreID, StoreName, City\nINTO MagazinStores\nFROM MAGAZIN.Shop.dbo.Stores;",
          probe: [
            { sql: 'SELECT name, data_source FROM sys.servers WHERE is_linked = 1;', msg: 'Связанный сервер не создан или настроен иначе' },
            'USE Bank; SELECT StoreID, StoreName, City FROM MagazinStores;'
          ],
          hint: 'SELECT … INTO создаёт таблицу из результата запроса. Между двумя командами поставьте GO.',
          wrong: ['SELECT StoreID, StoreName, City INTO MagazinStores FROM Shop.dbo.Stores;', "EXEC sp_addlinkedserver @server = N'MAGAZIN', @srvproduct = N'', @provider = N'MSOLEDBSQL', @datasrc = N'SQL-KURS';"],
          alsoOk: ["EXEC sp_addlinkedserver @server = N'MAGAZIN', @srvproduct = N'', @provider = N'MSOLEDBSQL', @datasrc = N'SQL-KURS';\nGO\nSELECT * INTO MagazinStores FROM OPENQUERY(MAGAZIN, 'SELECT StoreID, StoreName, City FROM Shop.dbo.Stores');"]
        },
        {
          t: 'quiz', id: 'm32l2t2',
          q: '<p>Нужна сумма по таблице в 200 миллионов строк на связанном сервере. Как спросить, чтобы по сети не поехала вся таблица?</p>',
          options: ['SELECT SUM(…) FROM имя из четырёх частей — всегда лучший способ', 'OPENQUERY с готовым SELECT SUM(…) внутри', 'Скопировать таблицу к себе и посчитать', 'Поставить TOP (100)'],
          answer: 1,
          explain: 'OPENQUERY выполняет текст запроса на той стороне, и возвращается одна строка. С именем из четырёх частей сервер иногда поступает так же, но не обязан.'
        },
        {
          t: 'task', id: 'm32l2t3', title: 'Клиенты из файла', write: true,
          setup: 'CREATE TABLE NewClients (\n    ClientID int NULL, LastName nvarchar(50) NULL, FirstName nvarchar(50) NULL, MiddleName nvarchar(50) NULL,\n    Gender nchar(1) NULL, BirthDate date NULL, City nvarchar(50) NULL, Phone varchar(20) NULL, Email varchar(100) NULL,\n    ClientType nvarchar(20) NULL, RegistrationDate date NULL, BranchID int NULL);',
          text: "<p>Филиал прислал файл <code>C:\\Data\\clients_new.csv</code>: первая строка — заголовок, столбцы разделены <b>точкой с запятой</b>, кодировка — UTF-8 (<code>CODEPAGE = '65001'</code>). Загрузите его в готовую промежуточную таблицу <code>NewClients</code> — столбцы в ней идут в том же порядке, что и в файле.</p>",
          solution: "BULK INSERT NewClients\nFROM 'C:\\Data\\clients_new.csv'\nWITH (\n    FORMAT = 'CSV',\n    FIELDTERMINATOR = ';',\n    FIRSTROW = 2,\n    CODEPAGE = '65001'\n);",
          probe: ['SELECT * FROM NewClients;'],
          wrong: ["BULK INSERT NewClients FROM 'C:\\Data\\clients_new.csv' WITH (FORMAT = 'CSV', FIRSTROW = 2);", "BULK INSERT NewClients FROM 'C:\\Data\\clients_new.csv' WITH (FORMAT = 'CSV', FIELDTERMINATOR = ';');", "BULK INSERT NewClients FROM 'C:\\Data\\clients_new.csv' WITH (FORMAT = 'CSV', FIELDTERMINATOR = ';', FIRSTROW = 3);"],
          alsoOk: ["BULK INSERT dbo.NewClients FROM N'C:\\Data\\clients_new.csv' WITH (FIRSTROW = 2, FIELDTERMINATOR = ';', ROWTERMINATOR = '\\n', CODEPAGE = '65001', TABLOCK);"]
        },
        {
          t: 'task', id: 'm32l2t4', title: 'Касса не входит', write: true,
          setup: "CREATE LOGIN kassa WITH PASSWORD = N'Tulpan-7-Ozero';\nCREATE LOGIN otchet WITH PASSWORD = N'Sirenj-9-Gora';\nCREATE USER kassa FOR LOGIN kassa;\nCREATE USER otchet FOR LOGIN otchet;\nALTER ROLE db_datareader ADD MEMBER kassa;\nALTER ROLE db_datareader ADD MEMBER otchet;\nDROP LOGIN kassa;\nCREATE LOGIN kassa WITH PASSWORD = N'Tulpan-7-Ozero';",
          text: '<p>После переезда базы <code>Bank</code> касса не может в неё войти: логин <code>kassa</code> на новом сервере создали заново. Пользователь <code>kassa</code> в базе есть, и права у него правильные. Свяжите пользователя с новым логином, <b>не удаляя</b> пользователя.</p>',
          solution: 'USE Bank;\nALTER USER kassa WITH LOGIN = kassa;',
          probe: [
            { sql: "USE Bank; SELECT dp.name, CASE WHEN sp.sid IS NULL THEN N'без логина' ELSE N'в порядке' END AS State FROM sys.database_principals dp LEFT JOIN sys.server_principals sp ON sp.sid = dp.sid WHERE dp.name IN (N'kassa', N'otchet');", msg: 'Пользователь всё ещё не связан с логином' },
            { sql: "SELECT r.name AS RoleName, u.name AS UserName FROM sys.database_role_members m JOIN sys.database_principals r ON r.principal_id = m.role_principal_id JOIN sys.database_principals u ON u.principal_id = m.member_principal_id WHERE u.name IN (N'kassa', N'otchet');", msg: 'Права пользователя потерялись' }
          ],
          check: { forbid: [['DROP\\s+USER', 'Пользователя не удаляйте: вместе с ним пропадут его права.']] },
          wrong: ['DROP USER kassa; CREATE USER kassa FOR LOGIN kassa;', 'ALTER USER kassa WITH LOGIN = otchet;', 'ALTER USER otchet WITH LOGIN = kassa;'],
          alsoOk: ["USE Bank; EXEC sp_change_users_login 'Update_One', 'kassa', 'kassa';"]
        },
        {
          t: 'quiz', id: 'm32l2t5',
          q: '<p>Базу перенесли с SQL Server 2016 на 2022, всё работает. Уровень совместимости остался 130. Что это значит?</p>',
          options: ['База сломана, её нужно восстановить заново', 'База ведёт себя почти как на 2016; переключать уровень — отдельное решение, после проверки запросов', 'Сервер сам поднимет уровень через месяц', 'Резервные копии делать нельзя'],
          answer: 1,
          explain: 'Так и задумано: сначала переезд, потом новое поведение. С Query Store удобно сравнить: включить его, поработать на старом уровне, переключить и посмотреть, какие запросы стали хуже.'
        }
      ]
    },
    /* ==================== Урок 3 ==================== */
    {
      id: 'm32l3', title: 'Отказоустойчивость: что от чего спасает', minutes: 19,
      steps: [
        {
          t: 'text', title: 'Три разные беды',
          html: '<p>«У нас кластер, копии не нужны». За этой фразой обычно следует грустная история. Беды бывают разные, и защита от них — тоже:</p>' +
            '<table><tr><th>Беда</th><th>Что спасает</th></tr>' +
            '<tr><td><b>Сломался сервер</b>: блок питания, память, обновление Windows</td><td>второй сервер рядом, который подхватит работу. Это <b>высокая доступность</b> (high availability)</td></tr>' +
            '<tr><td><b>Погибло здание</b>: пожар, потоп, нет связи с городом</td><td>сервер или копии в другом месте. Это <b>аварийное восстановление</b> (disaster recovery)</td></tr>' +
            '<tr><td><b>Ошибся человек</b>: <code>DELETE</code> без <code>WHERE</code></td><td>только <b>резервная копия</b></td></tr></table>' +
            '<p>Третья строка — главная. Второй сервер честно повторяет всё, что сделали на первом. Удалили таблицу — через долю секунды её нет и там.</p>'
        },
        {
          t: 'text', title: 'Четыре технологии',
          html: '<table><tr><th>Технология</th><th>Как устроена</th><th>Подхватит сама</th><th>На запасном можно читать</th></tr>' +
            '<tr><td><b>Кластер</b> (failover cluster instance)</td><td>два сервера, <b>один общий диск</b> с базами. Защищает весь экземпляр: и логины, и задания</td><td>да</td><td>нет, он пуст</td></tr>' +
            '<tr><td><b>Группа доступности</b> Always On</td><td>у каждого сервера <b>своя</b> копия баз, журнал передаётся сразу</td><td>да, при синхронной передаче</td><td>да (Enterprise)</td></tr>' +
            '<tr><td><b>Доставка журналов</b> (log shipping)</td><td>копии журнала по расписанию везут и применяют на другом сервере</td><td>нет, только руками</td><td>между применениями, в режиме <code>STANDBY</code></td></tr>' +
            '<tr><td><b>Репликация</b></td><td>передаются выбранные таблицы, строка за строкой</td><td>нет, она не для этого</td><td>да, это обычная база</td></tr></table>' +
            '<p>Слабое место кластера — общий диск: сгорит он, и второй сервер не поможет. Слабое место группы доступности — всё, что вне баз: логины и задания на второй сервер вы переносите сами.</p>' +
            '<p>Репликация — способ <b>раздать</b> данные: курсы валют — филиалам, продажи — в отчётную базу. Планом спасения она не считается.</p>'
        },
        {
          t: 'text', title: 'Группа доступности вблизи',
          html: '<p><b>Первичная реплика</b> (primary) принимает запись. <b>Вторичные</b> (secondary), до восьми, получают журнал и повторяют его. Программы подключаются не к серверу, а к <b>прослушивателю</b> (listener): это одно имя, за которым всегда стоит нынешняя первичная.</p>' +
            '<table><tr><th></th><th>Синхронная передача</th><th>Асинхронная</th></tr>' +
            '<tr><td><code>COMMIT</code> возвращается</td><td>когда вторая реплика записала журнал</td><td>сразу</td></tr>' +
            '<tr><td>Потери при аварии</td><td>нет</td><td>последние секунды</td></tr>' +
            '<tr><td>Переключение</td><td>может само</td><td>только вручную</td></tr>' +
            '<tr><td>Где ставят</td><td>в соседней стойке</td><td>в другом городе</td></tr></table>' +
            '<p>В редакции Standard есть упрощённый вариант (basic availability group): две реплики и одна база в группе, читать на второй нельзя.</p>' +
            '<p>Что нужно, чтобы база вошла в группу: модель <code>FULL</code> и хотя бы одна полная копия.</p>'
        },
        {
          t: 'example', title: 'Собрать группу', write: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH INIT;",
          html: '<p>Две реплики рядом и третья — в Оше:</p>',
          sql: "CREATE AVAILABILITY GROUP AG_Bank\nFOR DATABASE Bank\nREPLICA ON\n    N'SQL-KURS' WITH (ENDPOINT_URL = N'TCP://sql-kurs.bank.kg:5022',\n        AVAILABILITY_MODE = SYNCHRONOUS_COMMIT, FAILOVER_MODE = AUTOMATIC),\n    N'SQL-2' WITH (ENDPOINT_URL = N'TCP://sql-2.bank.kg:5022',\n        AVAILABILITY_MODE = SYNCHRONOUS_COMMIT, FAILOVER_MODE = AUTOMATIC,\n        SECONDARY_ROLE (ALLOW_CONNECTIONS = READ_ONLY)),\n    N'SQL-OSH' WITH (ENDPOINT_URL = N'TCP://sql-osh.bank.kg:5022',\n        AVAILABILITY_MODE = ASYNCHRONOUS_COMMIT, FAILOVER_MODE = MANUAL);\n\nALTER AVAILABILITY GROUP AG_Bank\nADD LISTENER N'bank-db' (WITH IP ((N'10.0.0.50', N'255.255.255.0')), PORT = 1433);\n\nSELECT r.replica_server_name, r.availability_mode_desc, r.failover_mode_desc,\n       s.role_desc, s.connected_state_desc, s.synchronization_health_desc\nFROM sys.availability_replicas r\nJOIN sys.dm_hadr_availability_replica_states s ON s.replica_id = r.replica_id;",
          after: '<div class="warn"><b>Здесь это только настройка</b>Второго и третьего сервера у учебного курса нет, поэтому две реплики значатся <code>DISCONNECTED</code>, а их здоровье — <code>NOT_HEALTHY</code>. Переключиться не на что.</div>' +
            '<p>Зато сам запрос — настоящий: с него начинают утро там, где группа есть. Хороший ответ — все <code>CONNECTED</code> и <code>HEALTHY</code>. Если вторая реплика отстала или отвалилась, вы живёте без страховки, а журнал на первой растёт и не освобождается: причина <code>AVAILABILITY_REPLICA</code>.</p>' +
            '<p>На каждом сервере до этого включают саму функцию Always On, объединяют машины в кластер Windows и создают конечные точки (endpoint) для связи.</p>'
        },
        {
          t: 'example', title: 'Доставка журналов своими руками', write: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'\\\\nas\\ship\\Bank.bak' WITH INIT;\nRESTORE DATABASE Bank_dr FROM DISK = N'\\\\nas\\ship\\Bank.bak'\nWITH MOVE N'Bank' TO N'E:\\SQL\\Data\\Bank_dr.mdf', MOVE N'Bank_log' TO N'E:\\SQL\\Data\\Bank_dr_log.ldf', STANDBY = N'E:\\SQL\\Data\\Bank_dr.undo';",
          html: '<p>А вот это работает и на одном сервере. <code>Bank_dr</code> — запасная база, восстановленная из полной копии в режиме <code>STANDBY</code>. На основной приняли правку:</p>',
          sql: "-- основной сервер\nUPDATE Bank.dbo.Clients SET Phone = '+996700112233' WHERE ClientID = 2;\nBACKUP LOG Bank TO DISK = N'\\\\nas\\ship\\Bank_1.trn' WITH INIT;\n\nSELECT Phone AS Before FROM Bank_dr.dbo.Clients WHERE ClientID = 2;\n\n-- запасной сервер: применить журнал и остаться доступным для чтения\nRESTORE LOG Bank_dr FROM DISK = N'\\\\nas\\ship\\Bank_1.trn'\nWITH STANDBY = N'E:\\SQL\\Data\\Bank_dr.undo';\n\nSELECT Phone AS After FROM Bank_dr.dbo.Clients WHERE ClientID = 2;\nSELECT name, is_read_only, is_in_standby\nFROM sys.databases WHERE name = N'Bank_dr';",
          after: '<p>Запасная база отстаёт на один интервал копирования, зато её можно читать: например, строить отчёты, не мешая кассам. <code>STANDBY</code> — середина между <code>NORECOVERY</code> (не открывать) и <code>RECOVERY</code> (открыть насовсем).</p>' +
            '<p>Доставка журналов — ровно это, только копирование и применение выполняют задания Agent на обоих серверах. Сломался основной — применяют последние журналы и открывают запасную: <code>RESTORE DATABASE Bank_dr WITH RECOVERY;</code></p>' +
            '<div class="tip"><b>Отставание бывает полезным</b>Применяйте журналы с задержкой в два часа — и получите время спохватиться: таблица, удалённая в 14:20, на запасном сервере ещё цела до 16:20.</div>'
        },
        {
          t: 'text', title: 'Как выбирать',
          html: '<p>Начинайте не с технологии, а с двух чисел из модуля 30: сколько можно потерять (RPO) и сколько простоять (RTO).</p>' +
            '<table><tr><th>Нужно</th><th>Подойдёт</th></tr>' +
            '<tr><td>потерять до 15 минут, простоять час, денег мало</td><td>доставка журналов</td></tr>' +
            '<tr><td>ничего не терять, подняться за минуту</td><td>группа доступности, синхронная реплика рядом</td></tr>' +
            '<tr><td>то же и пережить пожар в здании</td><td>группа доступности: синхронная рядом и асинхронная в другом городе</td></tr>' +
            '<tr><td>защитить весь экземпляр, общее хранилище уже есть</td><td>кластер</td></tr>' +
            '<tr><td>держать в филиале свежий справочник</td><td>репликация</td></tr>' +
            '<tr><td>вернуть удалённое вчера</td><td>резервная копия — в <b>любом</b> случае</td></tr></table>' +
            '<p>И учения. Переключение, которое ни разу не пробовали, в день аварии не сработает: забудут логин, задание, запись в программе. Переключайтесь раз в полгода, днём, предупредив людей.</p>'
        },
        {
          t: 'quiz', id: 'm32l3q1',
          q: '<p>В банке группа доступности: две синхронные реплики. В 14:20 на первичной выполнили <code>DELETE FROM Loans</code> без <code>WHERE</code>. Что на второй реплике в 14:21?</p>',
          options: ['Все кредиты на месте, можно переключаться', 'Таблица Loans тоже пустая', 'Реплика отключилась, чтобы защитить данные', 'Половина строк удалена'],
          answer: 1,
          explain: 'Реплика повторяет журнал, а удаление в нём записано. Поможет копия и STOPAT — модуль 30. Высокая доступность не заменяет резервных копий.'
        },
        {
          t: 'quiz', id: 'm32l3q2',
          q: '<p>Вторую реплику ставят в другом городе, связь — 40 мс в одну сторону. Какой режим выбрать?</p>',
          options: ['Синхронный: так надёжнее', 'Асинхронный: иначе каждый COMMIT будет ждать ответа из другого города', 'Любой, разницы нет', 'Репликацию снимками'],
          answer: 1,
          explain: 'Синхронный COMMIT ждёт, пока журнал запишут на той стороне: почти 0,1 секунды на каждую транзакцию. Касса это почувствует. Плата за асинхронный режим — возможная потеря последних секунд.'
        }
      ],
      training: [
        {
          t: 'quiz', id: 'm32l3t1',
          q: '<p>Кластер из двух серверов с общим хранилищем. От чего он <b>не</b> защищает?</p>',
          options: ['От поломки одного из серверов', 'От перезагрузки сервера ради обновлений', 'От гибели общего хранилища', 'От зависания службы SQL Server'],
          answer: 2,
          explain: 'Базы лежат на одном общем диске. Погибнет он — запускать на втором сервере нечего. Поэтому кластер часто дополняют группой доступности или доставкой журналов.'
        },
        {
          t: 'task', id: 'm32l3t2', title: 'Ещё одна база в группу', write: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'C:\\SQL\\Backup\\Bank.bak' WITH INIT;\nCREATE AVAILABILITY GROUP AG_Bank FOR DATABASE Bank REPLICA ON\nN'SQL-KURS' WITH (ENDPOINT_URL = N'TCP://sql-kurs.bank.kg:5022', AVAILABILITY_MODE = SYNCHRONOUS_COMMIT, FAILOVER_MODE = AUTOMATIC),\nN'SQL-2' WITH (ENDPOINT_URL = N'TCP://sql-2.bank.kg:5022', AVAILABILITY_MODE = SYNCHRONOUS_COMMIT, FAILOVER_MODE = AUTOMATIC);\nALTER DATABASE Shop SET RECOVERY SIMPLE;",
          text: '<p>В группу доступности <code>AG_Bank</code> нужно добавить базу <code>Shop</code>. Сервер отказывается: база работает в модели <code>SIMPLE</code>. Подготовьте её и добавьте. Копию положите в <code>C:\\SQL\\Backup\\Shop.bak</code>.</p>',
          solution: "ALTER DATABASE Shop SET RECOVERY FULL;\n\nBACKUP DATABASE Shop\nTO DISK = N'C:\\SQL\\Backup\\Shop.bak'\nWITH INIT;\n\nALTER AVAILABILITY GROUP AG_Bank ADD DATABASE Shop;",
          probe: [
            { sql: 'SELECT database_name FROM sys.availability_databases_cluster;', msg: 'Базы Shop в группе нет' },
            "SELECT recovery_model_desc FROM sys.databases WHERE name = N'Shop';"
          ],
          hint: 'Два условия: модель FULL и полная копия, сделанная после её включения.',
          wrong: ['ALTER DATABASE Shop SET RECOVERY FULL; ALTER AVAILABILITY GROUP AG_Bank ADD DATABASE Shop;', "BACKUP DATABASE Shop TO DISK = N'C:\\SQL\\Backup\\Shop.bak'; ALTER AVAILABILITY GROUP AG_Bank ADD DATABASE Shop;"],
          alsoOk: ["USE master; ALTER DATABASE Shop SET RECOVERY FULL; BACKUP DATABASE Shop TO DISK = N'C:\\SQL\\Backup\\Shop.bak'; BACKUP LOG Shop TO DISK = N'C:\\SQL\\Backup\\Shop.trn'; ALTER AVAILABILITY GROUP AG_Bank ADD DATABASE Shop;"]
        },
        {
          t: 'task', id: 'm32l3t3', title: 'Очередной журнал', write: true,
          setup: "BACKUP DATABASE Bank TO DISK = N'\\\\nas\\ship\\Bank.bak' WITH INIT;\nRESTORE DATABASE Bank_dr FROM DISK = N'\\\\nas\\ship\\Bank.bak' WITH MOVE N'Bank' TO N'E:\\SQL\\Data\\Bank_dr.mdf', MOVE N'Bank_log' TO N'E:\\SQL\\Data\\Bank_dr_log.ldf', STANDBY = N'E:\\SQL\\Data\\Bank_dr.undo';\nINSERT INTO Branches VALUES (9, N'Токмокский филиал', N'Токмок', N'ул. Ленина, 5', '20261101');",
          text: '<p>Запасная база <code>Bank_dr</code> отстала: на основной открыли филиал 9, а на ней его ещё нет. Скопируйте журнал базы <code>Bank</code> в <code>\\\\nas\\ship\\Bank_2.trn</code> и примените его к <code>Bank_dr</code> так, чтобы её по-прежнему можно было <b>читать</b> и потом применять следующие журналы. Файл отката — <code>E:\\SQL\\Data\\Bank_dr.undo</code>.</p>',
          solution: "BACKUP LOG Bank\nTO DISK = N'\\\\nas\\ship\\Bank_2.trn'\nWITH INIT;\n\nRESTORE LOG Bank_dr\nFROM DISK = N'\\\\nas\\ship\\Bank_2.trn'\nWITH STANDBY = N'E:\\SQL\\Data\\Bank_dr.undo';",
          probe: [
            { sql: 'USE master; SELECT BranchID FROM Bank_dr.dbo.Branches;', msg: 'Филиала 9 в запасной базе нет, или её нельзя прочитать' },
            { sql: "SELECT is_in_standby, state_desc FROM sys.databases WHERE name = N'Bank_dr';", msg: 'База открыта насовсем: следующий журнал к ней уже не применить' }
          ],
          wrong: ["BACKUP LOG Bank TO DISK = N'\\\\nas\\ship\\Bank_2.trn'; RESTORE LOG Bank_dr FROM DISK = N'\\\\nas\\ship\\Bank_2.trn' WITH RECOVERY;", "BACKUP LOG Bank TO DISK = N'\\\\nas\\ship\\Bank_2.trn'; RESTORE LOG Bank_dr FROM DISK = N'\\\\nas\\ship\\Bank_2.trn' WITH NORECOVERY;"]
        },
        {
          t: 'order', id: 'm32l3t4',
          q: '<p>На обоих серверах группы доступности нужно обновить Windows, не останавливая банк. Расставьте шаги.</p>',
          items: ['Убедиться, что реплики синхронизированы и копии свежие', 'Обновить и перезагрузить вторичный сервер', 'Дождаться, пока он догонит первичный', 'Переключить группу на обновлённый сервер', 'Обновить бывший первичный сервер', 'Проверить, что обе реплики снова здоровы'],
          explain: 'Обновляют всегда того, кто сейчас не работает с людьми. Простой — только секунды на переключение. Пропустить третий шаг нельзя: переключение на отставшую реплику потеряет данные.'
        },
        {
          t: 'quiz', id: 'm32l3t5',
          q: '<p>Бюджет маленький, редакция Standard, второй сервер — старый, в другом здании. Допустимо потерять 15 минут и простоять час. Что предложить?</p>',
          options: ['Кластер с общим хранилищем', 'Доставку журналов каждые 10–15 минут', 'Репликацию всех таблиц', 'Ничего: без Enterprise защита невозможна'],
          answer: 1,
          explain: 'Доставка журналов работает в Standard, не требует общего диска и терпит слабую связь. Час на ручное переключение у вас есть. А копии журнала вы и так делаете.'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm32hw1', title: 'Ночь без администратора', write: true,
      text: '<p>Создайте задание <code>Ночь: Bank</code> из двух шагов, оба — в базе <code>master</code>:</p>' +
        '<ol><li><code>Проверка</code> — <code>DBCC CHECKDB (Bank) WITH NO_INFOMSGS;</code> При успехе — перейти к следующему шагу (<code>@on_success_action = 3</code>).</li><li><code>Копия</code> — полная копия <code>Bank</code> в <code>C:\\SQL\\Backup\\Bank.bak</code>, файл каждый раз начинается заново.</li></ol>' +
        '<p>Расписание — каждый день в <b>02:30</b>. Владелец — <code>sa</code>. Задание должно запускаться само.</p>',
      solution: "USE msdb;\nEXEC sp_add_job\n    @job_name = N'Ночь: Bank',\n    @owner_login_name = N'sa';\n\nEXEC sp_add_jobstep\n    @job_name = N'Ночь: Bank',\n    @step_name = N'Проверка',\n    @database_name = N'master',\n    @command = N'DBCC CHECKDB (Bank) WITH NO_INFOMSGS;',\n    @on_success_action = 3;\n\nEXEC sp_add_jobstep\n    @job_name = N'Ночь: Bank',\n    @step_name = N'Копия',\n    @database_name = N'master',\n    @command = N'BACKUP DATABASE Bank TO DISK = N''C:\\SQL\\Backup\\Bank.bak'' WITH INIT;';\n\nEXEC sp_add_jobschedule\n    @job_name = N'Ночь: Bank',\n    @name = N'Каждый день в 02:30',\n    @freq_type = 4,\n    @freq_interval = 1,\n    @active_start_time = 23000;\n\nEXEC sp_add_jobserver @job_name = N'Ночь: Bank';",
      probe: [
        { sql: 'SELECT j.name, SUSER_SNAME(j.owner_sid) AS OwnerName, s.step_id, s.step_name, s.database_name FROM msdb.dbo.sysjobs j JOIN msdb.dbo.sysjobsteps s ON s.job_id = j.job_id;', msg: 'Проверьте задание, владельца и шаги' },
        { sql: 'SELECT s.freq_type, s.freq_interval, s.active_start_time FROM msdb.dbo.sysjobs j JOIN msdb.dbo.sysjobschedules js ON js.job_id = j.job_id JOIN msdb.dbo.sysschedules s ON s.schedule_id = js.schedule_id;', msg: 'Расписание другое' },
        { sql: "WAITFOR DELAY '23:59:59'; WAITFOR DELAY '23:59:59'; SELECT step_id, run_status, COUNT(*) AS Cnt FROM msdb.dbo.sysjobhistory GROUP BY step_id, run_status;", msg: 'Прошло двое суток, а в истории не то: какой-то шаг не выполнился' },
        { sql: 'SELECT type, MAX(position) AS LastPosition FROM msdb.dbo.backupset GROUP BY type;', msg: 'Файл копии должен каждый раз начинаться заново (INIT)' }
      ],
      hint: 'Без @on_success_action = 3 задание закончится после первого шага.',
      wrong: ["USE msdb; EXEC sp_add_job @job_name = N'Ночь: Bank', @owner_login_name = N'sa'; EXEC sp_add_jobstep @job_name = N'Ночь: Bank', @step_name = N'Проверка', @database_name = N'master', @command = N'DBCC CHECKDB (Bank) WITH NO_INFOMSGS;'; EXEC sp_add_jobstep @job_name = N'Ночь: Bank', @step_name = N'Копия', @database_name = N'master', @command = N'BACKUP DATABASE Bank TO DISK = N''C:\\SQL\\Backup\\Bank.bak'' WITH INIT;'; EXEC sp_add_jobschedule @job_name = N'Ночь: Bank', @name = N'К', @freq_type = 4, @freq_interval = 1, @active_start_time = 23000; EXEC sp_add_jobserver @job_name = N'Ночь: Bank';", "USE msdb; EXEC sp_add_job @job_name = N'Ночь: Bank', @owner_login_name = N'sa'; EXEC sp_add_jobstep @job_name = N'Ночь: Bank', @step_name = N'Проверка', @database_name = N'master', @command = N'DBCC CHECKDB (Bank) WITH NO_INFOMSGS;', @on_success_action = 3; EXEC sp_add_jobstep @job_name = N'Ночь: Bank', @step_name = N'Копия', @database_name = N'master', @command = N'BACKUP DATABASE Bank TO DISK = N''C:\\SQL\\Backup\\Bank.bak'' WITH INIT;'; EXEC sp_add_jobschedule @job_name = N'Ночь: Bank', @name = N'К', @freq_type = 4, @freq_interval = 1, @active_start_time = 230; EXEC sp_add_jobserver @job_name = N'Ночь: Bank';"]
    },
    {
      id: 'm32hw2', title: 'Утренняя сводка заданий', write: true,
      setup: "EXEC msdb.dbo.sp_add_job @job_name = N'Копия Bank';\nEXEC msdb.dbo.sp_add_jobstep @job_name = N'Копия Bank', @step_name = N'Копия', @database_name = N'master', @command = N'BACKUP DATABASE Bank TO DISK = N''C:\\SQL\\Backup\\Bank.bak'';';\nEXEC msdb.dbo.sp_add_jobserver @job_name = N'Копия Bank';\nEXEC msdb.dbo.sp_add_job @job_name = N'Копия Shop';\nEXEC msdb.dbo.sp_add_jobstep @job_name = N'Копия Shop', @step_name = N'Копия', @database_name = N'master', @command = N'BACKUP DATABASE Shop TO DISK = N''Z:\\Shop.bak'';';\nEXEC msdb.dbo.sp_add_jobserver @job_name = N'Копия Shop';\nEXEC msdb.dbo.sp_add_job @job_name = N'Проверка Cargo';\nEXEC msdb.dbo.sp_add_jobstep @job_name = N'Проверка Cargo', @step_name = N'CHECKDB', @database_name = N'master', @command = N'DBCC CHECKDB (Cargo);';\nEXEC msdb.dbo.sp_start_job N'Копия Bank';\nEXEC msdb.dbo.sp_start_job N'Копия Bank';\nEXEC msdb.dbo.sp_start_job N'Копия Shop';\nEXEC msdb.dbo.sp_start_job N'Копия Shop';\nEXEC msdb.dbo.sp_start_job N'Копия Bank';",
      text: '<p>Составьте сводку по <b>всем</b> заданиям сервера, включая те, что ни разу не запускались: имя <code>name</code>, сколько раз задание выполнилось успешно — <code>OkCnt</code>, сколько раз закончилось сбоем — <code>FailCnt</code>. Считайте только итоговые строки истории (<code>step_id = 0</code>). У задания без запусков должны стоять нули. Порядок — по имени.</p>',
      solution: 'SELECT j.name,\n       COUNT(CASE WHEN h.run_status = 1 THEN 1 END) AS OkCnt,\n       COUNT(CASE WHEN h.run_status = 0 THEN 1 END) AS FailCnt\nFROM msdb.dbo.sysjobs j\nLEFT JOIN msdb.dbo.sysjobhistory h\n       ON h.job_id = j.job_id AND h.step_id = 0\nGROUP BY j.name\nORDER BY j.name;',
      check: { result: true, names: true, order: [[0, 'asc']] },
      hint: 'COUNT(CASE WHEN условие THEN 1 END) считает только строки, где условие выполнено: в остальных CASE даёт NULL. Условие step_id = 0 поставьте в ON.',
      wrong: ['SELECT j.name, COUNT(CASE WHEN h.run_status = 1 THEN 1 END) AS OkCnt, COUNT(CASE WHEN h.run_status = 0 THEN 1 END) AS FailCnt FROM msdb.dbo.sysjobs j LEFT JOIN msdb.dbo.sysjobhistory h ON h.job_id = j.job_id GROUP BY j.name ORDER BY j.name;', 'SELECT j.name, COUNT(CASE WHEN h.run_status = 1 THEN 1 END) AS OkCnt, COUNT(CASE WHEN h.run_status = 0 THEN 1 END) AS FailCnt FROM msdb.dbo.sysjobs j JOIN msdb.dbo.sysjobhistory h ON h.job_id = j.job_id AND h.step_id = 0 GROUP BY j.name ORDER BY j.name;'],
      alsoOk: ['SELECT j.name, (SELECT COUNT(*) FROM msdb.dbo.sysjobhistory h WHERE h.job_id = j.job_id AND h.step_id = 0 AND h.run_status = 1) AS OkCnt, (SELECT COUNT(*) FROM msdb.dbo.sysjobhistory h WHERE h.job_id = j.job_id AND h.step_id = 0 AND h.run_status = 0) AS FailCnt FROM msdb.dbo.sysjobs j ORDER BY j.name;']
    },
    {
      id: 'm32hw3', title: 'Сверка с филиалом', write: true,
      setup: "EXEC sp_addlinkedserver @server = N'FILIAL', @srvproduct = N'', @provider = N'MSOLEDBSQL', @datasrc = N'SQL-KURS';\nCREATE TABLE StoresCopy (StoreID int NOT NULL PRIMARY KEY, StoreName nvarchar(100) NOT NULL, City nvarchar(50) NOT NULL);\nINSERT INTO StoresCopy (StoreID, StoreName, City) SELECT StoreID, StoreName, City FROM Shop.dbo.Stores WHERE StoreID NOT IN (3, 5);\nUPDATE StoresCopy SET City = N'Токмок' WHERE StoreID = 2;",
      text: '<p>В базе <code>Bank</code> лежит копия справочника магазинов — <code>StoresCopy</code> (<code>StoreID</code>, <code>StoreName</code>, <code>City</code>). Оригинал — на связанном сервере <code>FILIAL</code>, таблица <code>Shop.dbo.Stores</code>. Копия отстала. Приведите её в порядок: добавьте магазины, которых не хватает, и исправьте города, которые отличаются. Лишних строк в копии нет.</p>',
      solution: 'INSERT INTO StoresCopy (StoreID, StoreName, City)\nSELECT s.StoreID, s.StoreName, s.City\nFROM FILIAL.Shop.dbo.Stores s\nLEFT JOIN StoresCopy c ON c.StoreID = s.StoreID\nWHERE c.StoreID IS NULL;\n\nUPDATE c\nSET City = s.City\nFROM StoresCopy c\nJOIN FILIAL.Shop.dbo.Stores s ON s.StoreID = c.StoreID\nWHERE c.City <> s.City;',
      probe: ['SELECT * FROM StoresCopy;'],
      hint: 'Две команды: INSERT … SELECT для недостающих строк и UPDATE … FROM … JOIN для городов.',
      wrong: ['INSERT INTO StoresCopy (StoreID, StoreName, City) SELECT s.StoreID, s.StoreName, s.City FROM FILIAL.Shop.dbo.Stores s LEFT JOIN StoresCopy c ON c.StoreID = s.StoreID WHERE c.StoreID IS NULL;', 'UPDATE c SET City = s.City FROM StoresCopy c JOIN FILIAL.Shop.dbo.Stores s ON s.StoreID = c.StoreID;'],
      alsoOk: ['DELETE FROM StoresCopy; INSERT INTO StoresCopy (StoreID, StoreName, City) SELECT StoreID, StoreName, City FROM FILIAL.Shop.dbo.Stores;', "TRUNCATE TABLE StoresCopy; INSERT INTO StoresCopy SELECT * FROM OPENQUERY(FILIAL, 'SELECT StoreID, StoreName, City FROM Shop.dbo.Stores');"]
    },
    {
      id: 'm32hw4', title: 'Поставить задание на паузу', write: true,
      setup: "EXEC msdb.dbo.sp_add_job @job_name = N'Копия Bank';\nEXEC msdb.dbo.sp_add_jobstep @job_name = N'Копия Bank', @step_name = N'Копия', @database_name = N'master', @command = N'BACKUP DATABASE Bank TO DISK = N''Z:\\Bank.bak'' WITH INIT;';\nEXEC msdb.dbo.sp_add_jobserver @job_name = N'Копия Bank';\nEXEC msdb.dbo.sp_add_job @job_name = N'Перестройка индексов';\nEXEC msdb.dbo.sp_add_jobstep @job_name = N'Перестройка индексов', @step_name = N'REBUILD', @database_name = N'Bank', @command = N'ALTER INDEX ALL ON Transactions REBUILD;';\nEXEC msdb.dbo.sp_add_jobserver @job_name = N'Перестройка индексов';\nEXEC msdb.dbo.sp_start_job N'Копия Bank';",
      text: '<p>Два дела на сегодня:</p>' +
        '<ol><li>Задание <code>Копия Bank</code> падает: в шаге указан диск <code>Z:</code>, которого больше нет. Исправьте команду шага 1 (<code>sp_update_jobstep</code>): файл — <code>D:\\Backup\\Bank.bak</code>, остальное прежнее. Запустите задание и убедитесь, что копия появилась.</li>' +
        '<li>Задание <code>Перестройка индексов</code> на время квартального отчёта <b>отключите</b> (<code>@enabled = 0</code>), не удаляя.</li></ol>',
      solution: "USE msdb;\nEXEC sp_update_jobstep\n    @job_name = N'Копия Bank',\n    @step_id = 1,\n    @command = N'BACKUP DATABASE Bank TO DISK = N''D:\\Backup\\Bank.bak'' WITH INIT;';\n\nEXEC sp_start_job N'Копия Bank';\n\nEXEC sp_update_job\n    @job_name = N'Перестройка индексов',\n    @enabled = 0;",
      probe: [
        { sql: 'SELECT name, enabled FROM msdb.dbo.sysjobs;', msg: 'Отключить нужно только перестройку индексов, и не удалять её' },
        { sql: 'SELECT f.physical_device_name, s.type FROM msdb.dbo.backupset s JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = s.media_set_id;', msg: 'Копии на диске D: нет: задание не исправлено или не запущено' },
        { sql: 'SELECT step_id, run_status, COUNT(*) AS Cnt FROM msdb.dbo.sysjobhistory GROUP BY step_id, run_status;', msg: 'Копию должно сделать само задание' }
      ],
      wrong: ["BACKUP DATABASE Bank TO DISK = N'D:\\Backup\\Bank.bak' WITH INIT; EXEC msdb.dbo.sp_update_job @job_name = N'Перестройка индексов', @enabled = 0;", "USE msdb; EXEC sp_update_jobstep @job_name = N'Копия Bank', @step_id = 1, @command = N'BACKUP DATABASE Bank TO DISK = N''D:\\Backup\\Bank.bak'' WITH INIT;'; EXEC sp_start_job N'Копия Bank'; EXEC sp_delete_job @job_name = N'Перестройка индексов';"]
    },
    {
      id: 'm32hw5', title: 'Основной сервер погиб', write: true,
      setup: "BACKUP DATABASE Bank TO DISK = N'\\\\nas\\ship\\Bank.bak' WITH INIT;\nRESTORE DATABASE Bank_dr FROM DISK = N'\\\\nas\\ship\\Bank.bak' WITH MOVE N'Bank' TO N'E:\\SQL\\Data\\Bank_dr.mdf', MOVE N'Bank_log' TO N'E:\\SQL\\Data\\Bank_dr_log.ldf', STANDBY = N'E:\\SQL\\Data\\Bank_dr.undo';\nUPDATE Clients SET Phone = '+996700000001' WHERE ClientID = 1;\nBACKUP LOG Bank TO DISK = N'\\\\nas\\ship\\Bank_1.trn' WITH INIT;\nRESTORE LOG Bank_dr FROM DISK = N'\\\\nas\\ship\\Bank_1.trn' WITH STANDBY = N'E:\\SQL\\Data\\Bank_dr.undo';\nUPDATE Clients SET Phone = '+996700000002' WHERE ClientID = 2;\nBACKUP LOG Bank TO DISK = N'\\\\nas\\ship\\Bank_2.trn' WITH INIT;\nUPDATE Clients SET Phone = '+996700000003' WHERE ClientID = 3;\nBACKUP LOG Bank TO DISK = N'\\\\nas\\ship\\Bank_3.trn' WITH INIT;\nUSE master;\nALTER DATABASE Bank SET OFFLINE WITH ROLLBACK IMMEDIATE;",
      text: '<p>Основная база <code>Bank</code> недоступна и сегодня уже не вернётся. Запасная <code>Bank_dr</code> получает журналы доставкой: журнал <code>Bank_1.trn</code> уже применён, а <code>\\\\nas\\ship\\Bank_2.trn</code> и <code>\\\\nas\\ship\\Bank_3.trn</code> приехали перед самой аварией и ещё ждут.</p>' +
        '<p>Примените их по порядку и откройте <code>Bank_dr</code> для работы: в неё должно быть можно <b>писать</b>.</p>',
      solution: "USE master;\nRESTORE LOG Bank_dr FROM DISK = N'\\\\nas\\ship\\Bank_2.trn' WITH NORECOVERY;\nRESTORE LOG Bank_dr FROM DISK = N'\\\\nas\\ship\\Bank_3.trn' WITH NORECOVERY;\nRESTORE DATABASE Bank_dr WITH RECOVERY;",
      probe: [
        { sql: 'USE master; SELECT ClientID, Phone FROM Bank_dr.dbo.Clients WHERE ClientID < 5;', msg: 'Телефоны меняли между журналами: по ним видно, какой пропущен' },
        { sql: "SELECT state_desc, is_read_only, is_in_standby FROM sys.databases WHERE name = N'Bank_dr';", msg: 'База ещё не готова к записи' },
        "UPDATE Bank_dr.dbo.Clients SET Phone = '+996700000004' WHERE ClientID = 4;"
      ],
      wrong: ['USE master; RESTORE DATABASE Bank_dr WITH RECOVERY;', "USE master; RESTORE LOG Bank_dr FROM DISK = N'\\\\nas\\ship\\Bank_3.trn' WITH RECOVERY;", "USE master; RESTORE LOG Bank_dr FROM DISK = N'\\\\nas\\ship\\Bank_2.trn' WITH NORECOVERY; RESTORE LOG Bank_dr FROM DISK = N'\\\\nas\\ship\\Bank_3.trn' WITH STANDBY = N'E:\\SQL\\Data\\Bank_dr.undo';"],
      alsoOk: ["USE master; RESTORE LOG Bank_dr FROM DISK = N'\\\\nas\\ship\\Bank_2.trn' WITH STANDBY = N'E:\\SQL\\Data\\Bank_dr.undo'; RESTORE LOG Bank_dr FROM DISK = N'\\\\nas\\ship\\Bank_3.trn' WITH RECOVERY;"]
    },
    {
      id: 'm32hw6', title: 'Переезд на новый сервер', write: true,
      setup: "CREATE LOGIN kassa WITH PASSWORD = N'Tulpan-7-Ozero';\nCREATE USER kassa FOR LOGIN kassa;\nALTER ROLE db_datareader ADD MEMBER kassa;\nALTER DATABASE Bank SET COMPATIBILITY_LEVEL = 130;\nBACKUP DATABASE Bank TO DISK = N'\\\\nas\\move\\Bank.bak' WITH INIT, COPY_ONLY;\nALTER DATABASE Bank SET COMPATIBILITY_LEVEL = 160;\nDROP LOGIN kassa;\nCREATE LOGIN kassa WITH PASSWORD = N'Tulpan-7-Ozero';",
      text: '<p>Вы принимаете базу со старого сервера. Копия — <code>\\\\nas\\move\\Bank.bak</code>, логин <code>kassa</code> уже создан заново. Сделайте всё до конца:</p>' +
        '<ol><li>восстановите базу под именем <code>Bank_new</code>, файлы — <code>D:\\SQL\\Data\\Bank_new.mdf</code> и <code>D:\\SQL\\Data\\Bank_new_log.ldf</code> (логические имена — <code>Bank</code> и <code>Bank_log</code>);</li>' +
        '<li>свяжите пользователя <code>kassa</code> с логином;</li><li>поднимите уровень совместимости базы до <b>160</b>;</li>' +
        '<li>создайте задание <code>Копия Bank_new</code> (один шаг, база <code>master</code>): полная копия в <code>C:\\SQL\\Backup\\Bank_new.bak</code> с <code>INIT</code>; назначьте его серверу и запустите один раз.</li></ol>',
      solution: "USE master;\nRESTORE DATABASE Bank_new\nFROM DISK = N'\\\\nas\\move\\Bank.bak'\nWITH MOVE N'Bank' TO N'D:\\SQL\\Data\\Bank_new.mdf',\n     MOVE N'Bank_log' TO N'D:\\SQL\\Data\\Bank_new_log.ldf';\nGO\nUSE Bank_new;\nALTER USER kassa WITH LOGIN = kassa;\n\nALTER DATABASE Bank_new SET COMPATIBILITY_LEVEL = 160;\nGO\nUSE msdb;\nEXEC sp_add_job @job_name = N'Копия Bank_new';\nEXEC sp_add_jobstep\n    @job_name = N'Копия Bank_new',\n    @step_name = N'Копия',\n    @database_name = N'master',\n    @command = N'BACKUP DATABASE Bank_new TO DISK = N''C:\\SQL\\Backup\\Bank_new.bak'' WITH INIT;';\nEXEC sp_add_jobserver @job_name = N'Копия Bank_new';\nEXEC sp_start_job N'Копия Bank_new';",
      probe: [
        { sql: "USE master; SELECT name, state_desc, compatibility_level FROM sys.databases WHERE name LIKE N'Bank%';", msg: 'Проверьте новую базу и её уровень совместимости' },
        { sql: "SELECT physical_name FROM sys.master_files WHERE database_id = DB_ID(N'Bank_new');", msg: 'Файлы базы лежат не там' },
        { sql: "USE Bank_new; EXECUTE AS LOGIN = N'kassa'; SELECT COUNT(*) AS Clients FROM dbo.Clients; REVERT;", msg: 'Касса не может прочитать клиентов в Bank_new' },
        { sql: 'SELECT j.name, h.step_id, h.run_status FROM msdb.dbo.sysjobs j JOIN msdb.dbo.sysjobhistory h ON h.job_id = j.job_id;', msg: 'Задание должно один раз успешно выполниться' },
        { sql: "SELECT s.database_name, s.type, f.physical_device_name FROM msdb.dbo.backupset s JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = s.media_set_id WHERE s.database_name = N'Bank_new';", msg: 'Копии новой базы нет' }
      ],
      hint: 'Делайте по одному пункту и проверяйте. Перед USE новой базы поставьте GO.',
      wrong: ["USE master; RESTORE DATABASE Bank_new FROM DISK = N'\\\\nas\\move\\Bank.bak' WITH MOVE N'Bank' TO N'D:\\SQL\\Data\\Bank_new.mdf', MOVE N'Bank_log' TO N'D:\\SQL\\Data\\Bank_new_log.ldf'; ALTER DATABASE Bank_new SET COMPATIBILITY_LEVEL = 160;"]
    }
  ]
});
