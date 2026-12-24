/* Справочник, раздел «Задания и интеграция»: SQL Server Agent, почта, связанные серверы, обмен файлами, перенос.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js agent */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/', SP = 'relational-databases/system-stored-procedures/', RD = 'relational-databases/';
  function A(d) { d.cat = 'agent'; d.link = d.link || L + d.page; delete d.page; DOCS.add(d); }
  // Почта: включить и настроить профиль — одинаковая подготовка для нескольких примеров
  var MAIL = `EXEC sp_configure 'show advanced options', 1;
RECONFIGURE;
EXEC sp_configure 'Database Mail XPs', 1;
RECONFIGURE;
EXEC msdb.dbo.sysmail_add_account_sp @account_name = N'Сервер', @email_address = N'sql@bank.example', @mailserver_name = N'smtp.bank.example';
EXEC msdb.dbo.sysmail_add_profile_sp @profile_name = N'Основной';
EXEC msdb.dbo.sysmail_add_profileaccount_sp @profile_name = N'Основной', @account_name = N'Сервер', @sequence_number = 1;`;
  var JOB = `EXEC msdb.dbo.sp_add_job @job_name = N'Ночная копия Bank';
EXEC msdb.dbo.sp_add_jobstep @job_name = N'Ночная копия Bank', @step_name = N'Копия', @database_name = N'master',
    @command = N'BACKUP DATABASE Bank TO DISK = ''C:\\SQL\\Backup\\Bank.bak'' WITH INIT;';
EXEC msdb.dbo.sp_add_jobserver @job_name = N'Ночная копия Bank';`;

  A({ id: 'sql-server-agent', order: 1, title: 'SQL Server Agent: обзор', aka: ['агент', 'планировщик SQL Server', 'задания по расписанию', 'job', 'автоматизация'],
    short: 'Служба, которая выполняет задания по расписанию и сообщает о сбоях',
    syntax: `Задание (job)  = шаги + расписание + кому сообщить
Шаг (step)     = T-SQL, PowerShell, CmdExec, пакет SSIS
Оператор       = человек с адресом почты
Предупреждение = «случилась ошибка N» → письмо и ответное задание`,
    params: [
      ['где лежит', 'база <code>msdb</code>: <code>sysjobs</code>, <code>sysjobsteps</code>, <code>sysjobhistory</code>, <code>sysschedules</code>, <code>sysoperators</code>'],
      ['процедуры', 'вызывайте с полным именем: <code>EXEC msdb.dbo.sp_add_job</code>'],
      ['роли в msdb', '<code>SQLAgentUserRole</code> — свои задания, <code>SQLAgentReaderRole</code> — видеть все, <code>SQLAgentOperatorRole</code> — ещё и запускать'],
      ['редакции', 'в Express Agent нет: замена — Планировщик Windows и <code>sqlcmd</code>']
    ],
    body: '<p>В SSMS всё это в папке «Агент SQL Server». Удобно создать задание мышкой, а потом «Создать скрипт» — и хранить его вместе с остальным кодом.</p>',
    examples: [
      { h: 'Работает ли Agent', sql: `SELECT servicename, status_desc, startup_type_desc
FROM sys.dm_server_services
WHERE servicename LIKE N'SQL Server Agent%';` },
      { h: 'Все задания, когда были и когда будут', write: true, setup: JOB + `
EXEC msdb.dbo.sp_add_jobschedule @job_name = N'Ночная копия Bank', @name = N'Каждую ночь', @freq_type = 4, @freq_interval = 1, @active_start_time = 230000;
EXEC msdb.dbo.sp_start_job @job_name = N'Ночная копия Bank';`, sql: `SELECT j.name, j.enabled,
    CASE s.last_run_outcome WHEN 1 THEN N'успех' WHEN 0 THEN N'ОШИБКА' ELSE N'не запускалось' END AS LastResult,
    sch.next_run_date, sch.next_run_time
FROM msdb.dbo.sysjobs j
LEFT JOIN msdb.dbo.sysjobservers s ON s.job_id = j.job_id
LEFT JOIN msdb.dbo.sysjobschedules sch ON sch.job_id = j.job_id;` }
    ],
    tips: ['Владельцем задания сделайте <code>sa</code> (он может быть отключён). Задание, записанное на уволенного сотрудника, однажды перестанет запускаться.'],
    see: ['sp-add-job', 'job-schedules', 'job-history', 'agent-operators', 'alerts', 'maintenance-plan'], lesson: 'm32l1', link: 'https://learn.microsoft.com/ru-ru/ssms/agent/sql-server-agent' });

  A({ id: 'sp-add-job', order: 2, title: 'sp_add_job: создать задание', aka: ['создать задание агента', 'sp_add_jobserver', 'sp_delete_job', 'задание по расписанию скриптом', 'ночное задание'],
    short: 'Создаёт задание: четыре вызова — задание, шаг, расписание, сервер',
    syntax: `EXEC msdb.dbo.sp_add_job       @job_name = N'…' [, @description, @owner_login_name, @enabled,
                               @notify_level_email = 2, @notify_email_operator_name = N'…']
EXEC msdb.dbo.sp_add_jobstep   @job_name = N'…', @step_name = N'…', @command = N'…', @database_name = N'…'
EXEC msdb.dbo.sp_add_jobschedule @job_name = N'…', @name = N'…', @freq_type = 4, @freq_interval = 1, @active_start_time = 230000
EXEC msdb.dbo.sp_add_jobserver @job_name = N'…'          -- без этого не запустится: ошибка 14256

EXEC msdb.dbo.sp_update_job    @job_name = N'…', @enabled = 0
EXEC msdb.dbo.sp_delete_job    @job_name = N'…'`,
    params: [
      ['@notify_level_email', 'когда писать: 0 — никогда, 1 — при успехе, 2 — <b>при ошибке</b>, 3 — всегда'],
      ['@owner_login_name', 'владелец. По умолчанию — кто создал'],
      ['sp_add_jobserver', 'привязать к серверу. Самый забываемый вызов']
    ],
    examples: [
      { h: 'Копия каждую ночь в 23:00', write: true, sql: `USE msdb;
EXEC sp_add_job @job_name = N'Ночная копия Bank', @description = N'Полная копия и проверка';
EXEC sp_add_jobstep @job_name = N'Ночная копия Bank', @step_name = N'Копия', @database_name = N'master',
    @command = N'BACKUP DATABASE Bank TO DISK = ''C:\\SQL\\Backup\\Bank.bak'' WITH INIT, CHECKSUM;',
    @on_success_action = 3;                      -- перейти к следующему шагу
EXEC sp_add_jobstep @job_name = N'Ночная копия Bank', @step_name = N'Проверка', @database_name = N'master',
    @command = N'RESTORE VERIFYONLY FROM DISK = ''C:\\SQL\\Backup\\Bank.bak'' WITH CHECKSUM;';
EXEC sp_add_jobschedule @job_name = N'Ночная копия Bank', @name = N'Каждую ночь в 23',
    @freq_type = 4, @freq_interval = 1, @active_start_time = 230000;
EXEC sp_add_jobserver @job_name = N'Ночная копия Bank';

WAITFOR DELAY '23:59:00';                        -- на учебном сервере проходит ночь
SELECT h.step_id, h.step_name, h.run_time, h.run_status FROM dbo.sysjobhistory h ORDER BY h.instance_id;` },
      { h: 'Забыли sp_add_jobserver', write: true, expectError: true, sql: `EXEC msdb.dbo.sp_add_job @job_name = N'Проба';
EXEC msdb.dbo.sp_add_jobstep @job_name = N'Проба', @step_name = N'1', @command = N'SELECT 1';
EXEC msdb.dbo.sp_start_job @job_name = N'Проба';` }
    ],
    see: ['sp-add-jobstep', 'job-schedules', 'job-control', 'job-history', 'backup-plan'], lesson: 'm32l1', page: SP + 'sp-add-job-transact-sql' });

  A({ id: 'sp-add-jobstep', title: 'sp_add_jobstep: шаги задания', aka: ['шаг задания', 'подсистема PowerShell CmdExec', '@on_success_action', 'повторить при ошибке', 'прокси'],
    short: 'Добавляет шаг: что выполнить, сколько раз повторить, куда идти дальше',
    syntax: `EXEC msdb.dbo.sp_add_jobstep @job_name = N'…', @step_name = N'…',
    @subsystem = N'TSQL', @database_name = N'Bank', @command = N'…',
    @retry_attempts = 3, @retry_interval = 5,
    @on_success_action = 3, @on_fail_action = 2`,
    params: [
      ['@subsystem', '<code>TSQL</code>, <code>PowerShell</code>, <code>CmdExec</code>, <code>SSIS</code>'],
      ['@on_success_action', '1 — закончить с успехом (по умолчанию), 2 — закончить с ошибкой, 3 — следующий шаг, 4 — шаг с номером <code>@on_success_step_id</code>'],
      ['@on_fail_action', 'то же для ошибки, по умолчанию 2'],
      ['@retry_attempts, @retry_interval', 'сколько повторов и через сколько минут'],
      ['@proxy_name', 'от чьего имени запускать программы Windows'],
      ['@output_file_name', 'файл для вывода: сообщения в истории обрезаются']
    ],
    body: '<div class="warn"><b>По умолчанию задание кончается на первом шаге</b>Добавили второй, а он не выполняется? У первого <code>@on_success_action</code> остался 1.</div>',
    examples: [
      { h: 'Ошибка первого шага не мешает второму', write: true, sql: `USE msdb;
EXEC sp_add_job @job_name = N'Обслуживание';
EXEC sp_add_jobstep @job_name = N'Обслуживание', @step_name = N'Курсы', @database_name = N'Bank',
    @command = N'INSERT INTO dbo.NoSuchTable VALUES (1);', @on_success_action = 3, @on_fail_action = 3;
EXEC sp_add_jobstep @job_name = N'Обслуживание', @step_name = N'Статистика', @database_name = N'Bank',
    @command = N'UPDATE STATISTICS dbo.Loans;';
EXEC sp_add_jobserver @job_name = N'Обслуживание';
EXEC sp_start_job @job_name = N'Обслуживание';

SELECT step_id, step_name, run_status, LEFT(message, 120) AS Message
FROM dbo.sysjobhistory ORDER BY instance_id;`, note: 'Первый шаг упал, второй выполнился — и всё задание считается успешным. Поэтому смотрите историю шагов, а не только итог.' },
      { h: 'Три попытки с паузой', write: true, sql: `USE msdb;
EXEC sp_add_job @job_name = N'Курсы НБКР';
EXEC sp_add_jobstep @job_name = N'Курсы НБКР', @step_name = N'Загрузка', @database_name = N'Bank',
    @command = N'BULK INSERT dbo.CurrencyRates FROM ''C:\\Data\\net_faila.csv'';',
    @retry_attempts = 2, @retry_interval = 5;
EXEC sp_add_jobserver @job_name = N'Курсы НБКР';
EXEC sp_start_job @job_name = N'Курсы НБКР';
WAITFOR DELAY '00:15:00';
SELECT step_id, run_status, retries_attempted, run_time FROM dbo.sysjobhistory ORDER BY instance_id;`, note: 'run_status = 2 — неудачная попытка, за которой будет повтор.' }
    ],
    tips: ['Шаг T-SQL падает и на ошибке, пойманной без повторного <code>THROW</code>? Нет: проглоченная в <code>CATCH</code> ошибка — это успех. Всегда заканчивайте <code>CATCH</code> командой <code>THROW</code>.'],
    see: ['sp-add-job', 'job-history', 'powershell', 'try-catch', 'xp-cmdshell'], lesson: 'm32l1', page: SP + 'sp-add-jobstep-transact-sql' });

  A({ id: 'job-schedules', title: 'Расписания: sp_add_schedule', aka: ['freq_type', 'каждые 15 минут', 'каждый понедельник', 'последний день месяца', 'sp_attach_schedule', 'расписание задания'],
    short: 'Когда запускать: коды частоты и готовые примеры',
    syntax: `EXEC msdb.dbo.sp_add_schedule @schedule_name = N'…', @freq_type = …, @freq_interval = …,
    @freq_subday_type = …, @freq_subday_interval = …, @freq_recurrence_factor = …,
    @active_start_time = ЧЧММСС, @active_end_time = ЧЧММСС
EXEC msdb.dbo.sp_attach_schedule @job_name = N'…', @schedule_name = N'…'`,
    params: [
      ['@freq_type', '1 — один раз, 4 — ежедневно, 8 — еженедельно, 16 — ежемесячно, 32 — ежемесячно «второй вторник», 64 — при запуске Agent, 128 — при простое'],
      ['@freq_interval', 'для 4 — каждые n дней; для 8 — сумма дней недели; для 16 — число месяца'],
      ['дни недели', '1 — воскресенье, 2 — понедельник, 4 — вторник, 8 — среда, 16 — четверг, 32 — пятница, 64 — суббота. Пн–пт: 62'],
      ['@freq_subday_type', '1 — в указанное время, 4 — каждые n минут, 8 — каждые n часов'],
      ['@freq_recurrence_factor', 'каждые n недель или месяцев. Для 8, 16 и 32 обязателен'],
      ['@active_start_time', 'число <code>230000</code> — это 23:00:00']
    ],
    examples: [
      { h: 'Три частых расписания', write: true, sql: `USE msdb;
-- журнал: каждые 15 минут с 8 до 20
EXEC sp_add_schedule @schedule_name = N'Каждые 15 минут', @freq_type = 4, @freq_interval = 1,
    @freq_subday_type = 4, @freq_subday_interval = 15, @active_start_time = 80000, @active_end_time = 200000;
-- отчёт: по рабочим дням в 7:30
EXEC sp_add_schedule @schedule_name = N'Рабочие дни 7:30', @freq_type = 8, @freq_interval = 62,
    @freq_recurrence_factor = 1, @active_start_time = 73000;
-- архив: первого числа в 2:00
EXEC sp_add_schedule @schedule_name = N'Первого числа', @freq_type = 16, @freq_interval = 1,
    @freq_recurrence_factor = 1, @active_start_time = 20000;

SELECT name, freq_type, freq_interval, freq_subday_type, freq_subday_interval, active_start_time
FROM dbo.sysschedules
WHERE name IN (N'Каждые 15 минут', N'Рабочие дни 7:30', N'Первого числа');` },
      { h: 'Прочитать расписание словами', write: true, setup: `EXEC msdb.dbo.sp_add_schedule @schedule_name = N'Каждые 15 минут', @freq_type = 4, @freq_interval = 1, @freq_subday_type = 4, @freq_subday_interval = 15, @active_start_time = 80000;
EXEC msdb.dbo.sp_add_schedule @schedule_name = N'По субботам', @freq_type = 8, @freq_interval = 64, @freq_recurrence_factor = 1, @active_start_time = 30000;`, sql: `SELECT name,
    CASE freq_type WHEN 1 THEN N'один раз' WHEN 4 THEN N'каждый день' WHEN 8 THEN N'по дням недели'
                   WHEN 16 THEN N'каждый месяц' WHEN 64 THEN N'при запуске' ELSE N'другое' END AS Kind,
    CASE freq_subday_type WHEN 4 THEN CONCAT(N'каждые ', freq_subday_interval, N' мин')
                          WHEN 8 THEN CONCAT(N'каждые ', freq_subday_interval, N' ч') ELSE N'один раз в день' END AS Repeats,
    STUFF(STUFF(RIGHT(CONCAT('000000', active_start_time), 6), 5, 0, ':'), 3, 0, ':') AS StartsAt
FROM msdb.dbo.sysschedules
WHERE name IN (N'Каждые 15 минут', N'По субботам');` }
    ],
    tips: ['Одно расписание можно подключить к нескольким заданиям. Поменяете — изменится у всех.', 'Не ставьте всё на полночь: десять заданий в 00:00 мешают друг другу. Разнесите.'],
    see: ['sp-add-job', 'job-control', 'job-history'], lesson: 'm32l1', page: SP + 'sp-add-schedule-transact-sql' });

  A({ id: 'job-control', title: 'Запустить, остановить, отключить задание', aka: ['sp_start_job', 'sp_stop_job', 'sp_update_job', 'запустить задание вручную', 'какие задания выполняются'],
    short: 'Ручное управление заданиями и список тех, что идут сейчас',
    syntax: `EXEC msdb.dbo.sp_start_job  @job_name = N'…' [, @step_name = N'…']
EXEC msdb.dbo.sp_stop_job   @job_name = N'…'
EXEC msdb.dbo.sp_update_job @job_name = N'…', @enabled = 0
EXEC msdb.dbo.sp_help_job   @execution_status = 1      -- кто выполняется`,
    params: [
      ['sp_start_job', 'ставит в очередь и <b>сразу возвращает управление</b>: задание работает отдельно, окончания не ждёт'],
      ['@step_name', 'начать с этого шага'],
      ['@enabled = 0', 'расписание не сработает, но вручную запустить можно']
    ],
    examples: [
      { h: 'Запустить и узнать итог', write: true, setup: JOB, sql: `EXEC msdb.dbo.sp_start_job @job_name = N'Ночная копия Bank';
WAITFOR DELAY '00:00:10';
SELECT j.name, a.start_execution_date, a.stop_execution_date, s.last_run_outcome
FROM msdb.dbo.sysjobs j
JOIN msdb.dbo.sysjobactivity a ON a.job_id = j.job_id
JOIN msdb.dbo.sysjobservers s ON s.job_id = j.job_id;` },
      { h: 'Отключить на время работ', write: true, setup: JOB, sql: `EXEC msdb.dbo.sp_update_job @job_name = N'Ночная копия Bank', @enabled = 0;
SELECT name, enabled FROM msdb.dbo.sysjobs WHERE enabled = 0;` }
    ],
    tips: ['Отключили на вечер — запишите. Копия, которую «временно» отключили полгода назад, — классика.'],
    see: ['sp-add-job', 'job-history', 'job-schedules'], lesson: 'm32l1', page: SP + 'sp-start-job-transact-sql' });

  A({ id: 'job-history', title: 'История заданий: sysjobhistory', aka: ['почему упало задание', 'run_status', 'run_duration', 'sp_help_jobhistory', 'упавшие задания', 'sp_purge_jobhistory'],
    short: 'Что выполнилось, что упало, сколько длилось и с каким сообщением',
    syntax: `SELECT … FROM msdb.dbo.sysjobhistory h JOIN msdb.dbo.sysjobs j ON j.job_id = h.job_id
EXEC msdb.dbo.sp_help_jobhistory @job_name = N'…', @mode = N'FULL'
EXEC msdb.dbo.sp_purge_jobhistory [@job_name = N'…'] [, @oldest_date = '20260101']`,
    params: [
      ['step_id', '0 — итог задания, 1 и дальше — шаги'],
      ['run_status', '0 — ошибка, 1 — успех, 2 — повтор, 3 — отменено, 4 — выполняется'],
      ['run_date, run_time', 'числа <code>20260315</code> и <code>230000</code>. В дату их превращает <code>msdb.dbo.agent_datetime(run_date, run_time)</code>'],
      ['run_duration', 'число ЧЧММСС, а не секунды: <code>130</code> — это 1 минута 30 секунд'],
      ['message', 'текст. Причина ошибки — в строке шага, а не в строке с номером 0']
    ],
    examples: [
      { h: 'Что упало за сутки', write: true, setup: `EXEC msdb.dbo.sp_add_job @job_name = N'Загрузка курсов';
EXEC msdb.dbo.sp_add_jobstep @job_name = N'Загрузка курсов', @step_name = N'Файл', @database_name = N'Bank', @command = N'BULK INSERT dbo.CurrencyRates FROM ''C:\\Data\\no_file.csv'';';
EXEC msdb.dbo.sp_add_jobserver @job_name = N'Загрузка курсов';
EXEC msdb.dbo.sp_start_job @job_name = N'Загрузка курсов';`, sql: `SELECT j.name, h.step_name, msdb.dbo.agent_datetime(h.run_date, h.run_time) AS StartedAt,
    LEFT(h.message, 150) AS Message
FROM msdb.dbo.sysjobhistory h
JOIN msdb.dbo.sysjobs j ON j.job_id = h.job_id
WHERE h.run_status = 0 AND h.step_id > 0
  AND msdb.dbo.agent_datetime(h.run_date, h.run_time) > DATEADD(day, -1, GETDATE())
ORDER BY StartedAt DESC;` },
      { h: 'Длительность в секундах', write: true, setup: JOB + "\nEXEC msdb.dbo.sp_start_job @job_name = N'Ночная копия Bank';", sql: `SELECT j.name, h.run_duration,
    h.run_duration / 10000 * 3600 + h.run_duration / 100 % 100 * 60 + h.run_duration % 100 AS Seconds
FROM msdb.dbo.sysjobhistory h
JOIN msdb.dbo.sysjobs j ON j.job_id = h.job_id
WHERE h.step_id = 0;` }
    ],
    tips: ['По умолчанию Agent хранит всего 1000 строк истории и не больше 100 на задание. Задание «каждую минуту» вытеснит всех остальных. Поднимите пределы в свойствах Agent.'],
    see: ['sp-add-job', 'maintenance-plan', 'alerts', 'error-log'], lesson: 'm32l1', page: RD + 'system-tables/dbo-sysjobhistory-transact-sql' });

  A({ id: 'agent-operators', title: 'Операторы: sp_add_operator', aka: ['кому писать о сбое', 'письмо при ошибке задания', 'дежурный', 'sp_notify_operator'],
    short: 'Человек или группа, которым Agent пишет о сбоях',
    syntax: `EXEC msdb.dbo.sp_add_operator @name = N'…', @email_address = N'a@bank.example;b@bank.example'
EXEC msdb.dbo.sp_update_job @job_name = N'…', @notify_level_email = 2, @notify_email_operator_name = N'…'`,
    params: [
      ['@email_address', 'адрес группы рассылки лучше адреса человека: люди уходят в отпуск'],
      ['@notify_level_email = 2', 'только при ошибке. Ежедневное «всё хорошо» через неделю перестают читать']
    ],
    body: '<p>Чтобы письма дошли, Agent должен знать профиль почты: свойства Agent → «Система предупреждений» → включить профиль. После этого службу Agent перезапускают.</p>',
    examples: [
      { h: 'Письмо о сбое ночной копии', write: true, setup: MAIL + `
EXEC msdb.dbo.sysmail_add_principalprofile_sp @profile_name = N'Основной', @principal_name = N'public', @is_default = 1;
EXEC msdb.dbo.sp_add_job @job_name = N'Ночная копия';
EXEC msdb.dbo.sp_add_jobstep @job_name = N'Ночная копия', @step_name = N'Копия', @command = N'BACKUP DATABASE Bank TO DISK = ''Z:\\нет\\Bank.bak'';';
EXEC msdb.dbo.sp_add_jobserver @job_name = N'Ночная копия';`, sql: `EXEC msdb.dbo.sp_add_operator @name = N'Дежурный', @email_address = N'dba@bank.example';
EXEC msdb.dbo.sp_update_job @job_name = N'Ночная копия',
    @notify_level_email = 2, @notify_email_operator_name = N'Дежурный';
EXEC msdb.dbo.sp_start_job @job_name = N'Ночная копия';

SELECT recipients, subject, sent_status FROM msdb.dbo.sysmail_allitems;` },
      { h: 'Задания, о сбое которых никто не узнает', write: true, setup: `EXEC msdb.dbo.sp_add_job @job_name = N'Ночная копия';
EXEC msdb.dbo.sp_add_job @job_name = N'Проверка базы';
EXEC msdb.dbo.sp_add_operator @name = N'Дежурный', @email_address = N'dba@bank.example';
EXEC msdb.dbo.sp_update_job @job_name = N'Проверка базы', @notify_level_email = 2, @notify_email_operator_name = N'Дежурный';`, sql: `SELECT name
FROM msdb.dbo.sysjobs
WHERE enabled = 1 AND notify_level_email = 0;` }
    ],
    see: ['alerts', 'database-mail', 'sp-add-job'], lesson: 'm32l1', page: SP + 'sp-add-operator-transact-sql' });

  A({ id: 'alerts', title: 'Предупреждения: sp_add_alert', aka: ['alert', 'письмо при ошибке 824', 'уровень серьёзности 19 25', 'предупреждение о полном журнале'],
    short: 'Реакция на ошибку сервера: письмо и ответное задание',
    syntax: `EXEC msdb.dbo.sp_add_alert @name = N'…', { @message_id = 824 | @severity = 20 },
    @delay_between_responses = 300, @include_event_description_in = 1 [, @job_name = N'…']
EXEC msdb.dbo.sp_add_notification @alert_name = N'…', @operator_name = N'…', @notification_method = 1`,
    params: [
      ['@message_id', 'номер ошибки. Тогда <code>@severity</code> = 0'],
      ['@severity', 'уровень: 17 — кончились ресурсы, 19–25 — тяжёлые. Уровни 20 и выше обрывают соединение'],
      ['@delay_between_responses', 'секунд между письмами, иначе придёт тысяча'],
      ['@notification_method', '1 — почта'],
      ['условие', 'ошибка должна попасть в журнал: тяжёлые попадают сами, свои — через <code>WITH LOG</code>']
    ],
    examples: [
      { h: 'Обязательный набор', write: true, setup: MAIL + "\nEXEC msdb.dbo.sp_add_operator @name = N'Дежурный', @email_address = N'dba@bank.example';", sql: `USE msdb;
DECLARE @n int = 823, @name nvarchar(50);
WHILE @n <= 825                               -- повреждение страниц
BEGIN
    SET @name = CONCAT(N'Ошибка ', @n);
    EXEC sp_add_alert @name = @name, @message_id = @n, @delay_between_responses = 60, @include_event_description_in = 1;
    EXEC sp_add_notification @alert_name = @name, @operator_name = N'Дежурный', @notification_method = 1;
    SET @n += 1;
END;
EXEC sp_add_alert @name = N'Серьёзность 19', @severity = 19, @delay_between_responses = 60, @include_event_description_in = 1;
EXEC sp_add_notification @alert_name = N'Серьёзность 19', @operator_name = N'Дежурный', @notification_method = 1;
-- … и так же 20–25

SELECT name, message_id, severity, delay_between_responses, has_notification FROM dbo.sysalerts;` },
      { h: 'Своё событие', write: true, expectError: true, setup: MAIL + `
EXEC msdb.dbo.sysmail_add_principalprofile_sp @profile_name = N'Основной', @principal_name = N'public', @is_default = 1;
EXEC msdb.dbo.sp_add_operator @name = N'Дежурный', @email_address = N'dba@bank.example';
EXEC msdb.dbo.sp_add_alert @name = N'Серьёзность 17', @severity = 17, @include_event_description_in = 1;
EXEC msdb.dbo.sp_add_notification @alert_name = N'Серьёзность 17', @operator_name = N'Дежурный', @notification_method = 1;`, sql: `RAISERROR (N'На диске D осталось 5 ГБ', 17, 1) WITH LOG;
GO
SELECT recipients, subject, body FROM msdb.dbo.sysmail_allitems;` }
    ],
    see: ['agent-operators', 'corruption', 'error-log', 'raiserror'], lesson: 'm32l1', page: SP + 'sp-add-alert-transact-sql' });

  A({ id: 'database-mail', title: 'Database Mail: настройка почты', aka: ['почта SQL Server', 'sysmail_add_account_sp', 'профиль почты', 'отправка писем с сервера', 'письма не уходят'],
    short: 'Учётная запись, профиль и проверка, почему письмо не ушло',
    syntax: `EXEC sp_configure 'Database Mail XPs', 1; RECONFIGURE;

EXEC msdb.dbo.sysmail_add_account_sp        -- откуда: адрес, SMTP-сервер, порт, логин
EXEC msdb.dbo.sysmail_add_profile_sp        -- профиль: набор учётных записей
EXEC msdb.dbo.sysmail_add_profileaccount_sp -- связать
EXEC msdb.dbo.sysmail_add_principalprofile_sp   -- кому разрешён профиль`,
    params: [
      ['учётная запись', '<code>@mailserver_name</code>, <code>@port</code> (25 или 587), <code>@enable_ssl</code>, <code>@username</code>, <code>@password</code>'],
      ['профиль', 'имя, которое указывают при отправке. Две учётные записи в профиле — запасная сработает, если первая недоступна'],
      ['sysmail_allitems', 'все письма и их состояние: <code>sent</code>, <code>unsent</code>, <code>retrying</code>, <code>failed</code>'],
      ['sysmail_event_log', 'почему не ушло'],
      ['права', 'роль <code>DatabaseMailUserRole</code> в msdb']
    ],
    body: '<p>В SSMS есть мастер: «Управление» → «Компонент Database Mail». Письма отправляет отдельная программа, поэтому запрос не ждёт почтовый сервер.</p>',
    examples: [
      { h: 'Настроить скриптом', write: true, sql: MAIL + `

SELECT p.name AS Profile, a.name AS Account, a.email_address
FROM msdb.dbo.sysmail_profile p CROSS JOIN msdb.dbo.sysmail_account a;` },
      { h: 'Дошли ли письма', write: true, setup: MAIL + "\nEXEC msdb.dbo.sp_send_dbmail @profile_name = N'Основной', @recipients = N'dba@bank.example', @subject = N'Проверка', @body = N'Почта работает';", sql: `SELECT mailitem_id, recipients, subject, sent_status, sent_date
FROM msdb.dbo.sysmail_allitems
ORDER BY mailitem_id DESC;
SELECT log_date, event_type, description FROM msdb.dbo.sysmail_event_log ORDER BY log_id DESC;`, note: 'На учебном сервере письма никуда не уходят, только записываются.' }
    ],
    tips: ['Письмо «sent», а человек его не видит — ищите в спаме и спросите администратора почты: сервер письмо отдал.'],
    see: ['sp-send-dbmail', 'agent-operators', 'err-15281'], lesson: 'm32l1', page: RD + 'database-mail/database-mail' });

  A({ id: 'sp-send-dbmail', title: 'sp_send_dbmail', aka: ['отправить письмо из SQL', 'отчёт на почту', 'письмо с таблицей HTML', 'вложить результат запроса', 'отправить csv'],
    short: 'Отправляет письмо: текст, таблицу HTML или результат запроса во вложении',
    syntax: `EXEC msdb.dbo.sp_send_dbmail
    @profile_name = N'…', @recipients = N'a@…;b@…' [, @copy_recipients = N'…'],
    @subject = N'…', @body = N'…' [, @body_format = 'HTML'] [, @importance = 'High']
    [, @file_attachments = N'C:\\файл.pdf']
    [, @query = N'SELECT …', @execute_query_database = N'…',
       @attach_query_result_as_file = 1, @query_attachment_filename = N'отчёт.csv',
       @query_result_separator = N';', @query_result_no_padding = 1]`,
    params: [
      ['@recipients', 'адреса через точку с запятой'],
      ['@body_format', '<code>TEXT</code> или <code>HTML</code>'],
      ['@query', 'выполняется в отдельном сеансе: временные таблицы вашего он не видит'],
      ['@file_attachments', 'файл на <b>сервере</b>. Предел размера по умолчанию — 1 МБ']
    ],
    examples: [
      { h: 'Результат запроса вложением', write: true, setup: MAIL, sql: `EXEC msdb.dbo.sp_send_dbmail
    @profile_name = N'Основной', @recipients = N'kredit@bank.example',
    @subject = N'Просроченные кредиты', @body = N'Список во вложении.',
    @query = N'SET NOCOUNT ON; SELECT TOP (5) LoanID, ClientID, Amount, DaysOverdue FROM Bank.dbo.Loans WHERE Status = N''Просрочен'' ORDER BY DaysOverdue DESC;',
    @attach_query_result_as_file = 1, @query_attachment_filename = N'overdue.csv',
    @query_result_separator = N';', @query_result_no_padding = 1;
SELECT subject, sent_status FROM msdb.dbo.sysmail_allitems;` },
      { h: 'Таблица в теле письма', write: true, setup: MAIL, sql: `DECLARE @html nvarchar(max) =
    N'<h3>Клиенты по городам</h3><table border="1" cellpadding="4"><tr><th>Город</th><th>Клиентов</th></tr>'
    + CAST((SELECT TOP (3) td = City, '', td = COUNT(*)
            FROM dbo.Clients GROUP BY City ORDER BY COUNT(*) DESC
            FOR XML PATH('tr'), TYPE) AS nvarchar(max)) + N'</table>';

EXEC msdb.dbo.sp_send_dbmail @profile_name = N'Основной', @recipients = N'boss@bank.example',
    @subject = N'Сводка', @body = @html, @body_format = 'HTML';
SELECT body FROM msdb.dbo.sysmail_allitems;` }
    ],
    tips: ['Не вызывайте из триггера: ошибка почты отменит изменение данных. Пишите в таблицу-очередь, а письма пусть шлёт задание.', 'Личные данные клиентов в обычном письме — утечка. Пришлите ссылку на отчёт.'],
    see: ['database-mail', 'agent-operators', 'for-xml-path'], lesson: 'm32l1', page: SP + 'sp-send-dbmail-transact-sql' });

  /* ---------- Связь с другими серверами ---------- */
  A({ id: 'linked-servers', order: 20, title: 'Связанные серверы: sp_addlinkedserver', aka: ['linked server', 'подключить другой сервер', 'запрос к другому серверу', 'MSOLEDBSQL', 'sp_addlinkedsrvlogin'],
    short: 'Подключает другой сервер, чтобы обращаться к нему прямо из запроса',
    syntax: `EXEC sp_addlinkedserver @server = N'FILIAL', @srvproduct = N'',
    @provider = N'MSOLEDBSQL', @datasrc = N'SRV-FILIAL,1433' [, @provstr = N'encrypt=mandatory']
EXEC sp_addlinkedsrvlogin @rmtsrvname = N'FILIAL', @useself = N'False',
    @locallogin = NULL, @rmtuser = N'reader', @rmtpassword = N'…'
EXEC sp_serveroption N'FILIAL', 'rpc out', 'true'      -- разрешить вызов процедур
EXEC sp_dropserver N'FILIAL', 'droplogins'`,
    params: [
      ['@server', 'имя, которое будет в запросах'],
      ['@provider', '<code>MSOLEDBSQL</code>. С SQL Server 2022 указывать обязательно; старый <code>SQLNCLI</code> больше не ставится'],
      ['@datasrc', 'настоящий адрес'],
      ['@provstr', 'с SQL Server 2025 здесь нужно явно задать <code>encrypt</code>'],
      ['sp_addlinkedsrvlogin', 'под кем входить на той стороне']
    ],
    body: '<p>Есть и для других источников: Oracle, файлы, Excel — через своего поставщика OLE DB.</p><p>Вход «от моего имени» через два сервера подряд работает только с Kerberos. Без него на той стороне появится <code>ANONYMOUS LOGON</code> и ошибка 18456.</p>',
    examples: [
      { h: 'Подключить и проверить', write: true, sql: `EXEC sp_addlinkedserver @server = N'FILIAL', @srvproduct = N'', @provider = N'MSOLEDBSQL', @datasrc = N'SQL-KURS';
EXEC sp_testlinkedserver N'FILIAL';
SELECT name, provider, data_source, is_linked FROM sys.servers;
SELECT TOP (3) LastName, City FROM FILIAL.Bank.dbo.Clients ORDER BY ClientID;`, note: 'На учебном сервере работает связь только с самим собой.' },
      { h: 'Сервер недоступен', write: true, expectError: true, sql: `EXEC sp_addlinkedserver @server = N'SKLAD2', @srvproduct = N'', @provider = N'MSOLEDBSQL', @datasrc = N'SRV-SKLAD';
SELECT * FROM SKLAD2.Sklad.dbo.Goods;` }
    ],
    tips: ['На той стороне заведите логин только для чтения. Связанный сервер с <code>sa</code> — открытая дверь: взломали один, получили оба.', 'Для регулярного обмена связанный сервер — плохой фундамент. Упал он — упали и ваши отчёты.'],
    see: ['four-part-names', 'openquery', 'err-7202', 'err-7391', 'ssis'], lesson: 'm32l2', page: RD + 'linked-servers/linked-servers-database-engine' });

  A({ id: 'four-part-names', title: 'Имя из четырёх частей и EXEC … AT', aka: ['сервер.база.схема.таблица', 'запрос на удалённом сервере', 'медленный linked server', 'EXEC AT'],
    short: 'Обратиться к таблице или выполнить команду на связанном сервере',
    syntax: `SELECT … FROM СЕРВЕР.База.схема.таблица
EXEC СЕРВЕР.База.схема.процедура @параметр = …
EXEC (N'любая команда ?', @значение) AT СЕРВЕР
SELECT … FROM OPENQUERY(СЕРВЕР, 'запрос')`,
    params: [
      ['имя из четырёх частей', 'просто, но условия и соединения могут выполниться <b>у вас</b>: сервер притащит всю чужую таблицу'],
      ['OPENQUERY', 'запрос целиком выполнится там, сюда приедет только ответ'],
      ['EXEC … AT', 'команда выполнится там. Знаки <code>?</code> — параметры. Нужен <code>rpc out</code>'],
      ['запись в две базы сразу', 'требует координатора распределённых транзакций (MSDTC)']
    ],
    examples: [
      { h: 'Три способа спросить одно и то же', write: true, setup: `EXEC sp_addlinkedserver @server = N'FILIAL', @srvproduct = N'', @provider = N'MSOLEDBSQL', @datasrc = N'SQL-KURS';
EXEC sp_serveroption N'FILIAL', 'rpc out', 'true';`, sql: `SELECT COUNT(*) AS Osh FROM FILIAL.Bank.dbo.Clients WHERE City = N'Ош';

SELECT * FROM OPENQUERY(FILIAL, 'SELECT COUNT(*) AS Osh FROM Bank.dbo.Clients WHERE City = N''Ош''');

EXEC (N'SELECT COUNT(*) AS Osh FROM Bank.dbo.Clients WHERE City = N''Ош''') AT FILIAL;` },
      { h: 'Вызвать процедуру на той стороне', write: true, setup: `EXEC sp_addlinkedserver @server = N'FILIAL', @srvproduct = N'', @provider = N'MSOLEDBSQL', @datasrc = N'SQL-KURS';
EXEC sp_serveroption N'FILIAL', 'rpc out', 'true';
GO
CREATE PROCEDURE dbo.ClientCity @ClientID int AS SELECT City FROM dbo.Clients WHERE ClientID = @ClientID;`, sql: 'EXEC FILIAL.Bank.dbo.ClientCity @ClientID = 4;' }
    ],
    tips: ['Соединяете большую чужую таблицу со своей? Сначала <code>INSERT INTO #t SELECT … FROM OPENQUERY(…)</code> только нужных строк, потом соединение у себя.'],
    see: ['linked-servers', 'openquery', 'err-7391'], lesson: 'm32l2', page: RD + 'linked-servers/linked-servers-openquery-openrowset-exec-at' });

  /* ---------- Файлы и перенос ---------- */
  A({ id: 'bcp', order: 30, title: 'bcp — выгрузка и загрузка файлов', aka: ['выгрузить таблицу в файл', 'queryout', 'bcp in out', 'быстрая загрузка', 'экспорт в csv'],
    short: 'Утилита командной строки: таблица или запрос ↔ файл, миллионы строк за минуты',
    syntax: `bcp База.схема.таблица out файл.csv -S сервер -T -c -t; -C 65001
bcp "SELECT …"        queryout файл.csv -S сервер -T -c -t; -C 65001
bcp База.схема.таблица in  файл.csv -S сервер -T -c -t; -C 65001 -F 2 -b 10000 -e ошибки.txt`,
    params: [
      ['out, queryout, in', 'таблица в файл, запрос в файл, файл в таблицу'],
      ['-S, -T, -U', 'сервер; вход Windows; логин'],
      ['-c, -w, -n', 'текст; текст в Юникоде; внутренний формат (между серверами SQL — самый быстрый)'],
      ['-t; -r\\n', 'разделитель столбцов и строк'],
      ['-C 65001', 'UTF-8. Без него русские буквы испортятся'],
      ['-F 2', 'начать со второй строки: пропустить заголовок'],
      ['-b 10000', 'фиксировать порциями'],
      ['-e файл', 'куда писать строки, которые не загрузились'],
      ['-E', 'сохранить значения IDENTITY из файла'],
      ['-u', 'доверять сертификату сервера (новые версии)']
    ],
    body: '<p>Заголовков столбцов <code>bcp</code> не выгружает. Нужны — склейте: <code>queryout</code> с <code>UNION ALL</code> строки заголовков или берите мастер экспорта.</p>',
    examples: [
      { h: 'Выгрузить запрос', write: true, setup: "EXEC sp_configure 'show advanced options', 1; RECONFIGURE;\nEXEC sp_configure 'xp_cmdshell', 1; RECONFIGURE;", sql: `EXEC xp_cmdshell 'bcp "SELECT ClientID, LastName, City FROM Bank.dbo.Clients WHERE City = N''Нарын''" queryout C:\\Data\\naryn.csv -S SQL-KURS -T -c -t; -C 65001';
EXEC xp_cmdshell 'type C:\\Data\\naryn.csv';`, note: 'Обычно bcp запускают из командной строки или шага Agent, а не через xp_cmdshell.' },
      { h: 'Перелить таблицу между серверами', noRun: true, sql: `bcp Bank.dbo.Transactions out tr.dat -S SRV1 -T -n
bcp Bank.dbo.Transactions in  tr.dat -S SRV2 -T -n -b 50000 -h "TABLOCK"`, note: 'Таблица на втором сервере уже должна быть создана.' }
    ],
    tips: ['Загружаете файл один раз и он лежит на сервере — проще <code>BULK INSERT</code>. Файл на вашем компьютере — <code>bcp</code>: он читает его сам.'],
    see: ['bulk-insert', 'openrowset-bulk', 'xp-cmdshell', 'export-import', 'sqlcmd'], lesson: 'm32l2', page: 'tools/bcp/bcp-utility' });

  A({ id: 'xp-cmdshell', title: 'xp_cmdshell', aka: ['выполнить команду Windows', 'запустить программу из SQL', 'ошибка 15281', 'dir из SQL'],
    short: 'Выполняет команду Windows от имени службы SQL Server. По умолчанию выключен',
    syntax: `EXEC sp_configure 'show advanced options', 1; RECONFIGURE;
EXEC sp_configure 'xp_cmdshell', 1; RECONFIGURE;

EXEC xp_cmdshell 'команда' [, no_output]`,
    params: [
      ['от чьего имени', 'учётная запись службы SQL Server. Для не-администраторов — прокси <code>##xp_cmdshell_proxy_account##</code>'],
      ['ответ', 'таблица с одним столбцом <code>output</code>'],
      ['код возврата', '0 — успех, 1 — ошибка: <code>EXEC @r = xp_cmdshell …</code>']
    ],
    body: '<div class="warn"><b>Держите выключенным</b>Включённый <code>xp_cmdshell</code> превращает любую дыру в программе в доступ ко всему серверу Windows. Почти всё, ради чего его включают, делает шаг Agent (CmdExec, PowerShell).</div>',
    examples: [
      { h: 'По умолчанию закрыт', write: true, expectError: true, sql: "EXEC xp_cmdshell 'dir C:\\Data';" },
      { h: 'Включить, выполнить, выключить', write: true, sql: `EXEC sp_configure 'show advanced options', 1; RECONFIGURE;
EXEC sp_configure 'xp_cmdshell', 1; RECONFIGURE;
EXEC xp_cmdshell 'dir C:\\Data';
EXEC sp_configure 'xp_cmdshell', 0; RECONFIGURE;` },
      { h: 'Есть ли файл — без xp_cmdshell', sql: `EXEC xp_fileexist 'C:\\Data\\rates.csv';
SELECT file_or_directory_name, size_in_bytes
FROM sys.dm_os_enumerate_filesystem('C:\\Data', '*.csv');`, note: 'Функция dm_os_enumerate_filesystem появилась в SQL Server 2017.' }
    ],
    see: ['sp-add-jobstep', 'bcp', 'err-15281', 'security-checklist'], lesson: 'm32l2', page: SP + 'xp-cmdshell-transact-sql' });

  A({ id: 'ssis', title: 'SSIS — Integration Services', aka: ['пакет SSIS', 'dtsx', 'ETL', 'загрузка данных из разных источников', 'SSISDB', 'Data Flow'],
    short: 'Визуальный конструктор загрузок: источники, преобразования, приёмники',
    syntax: `Visual Studio + расширение SQL Server Integration Services Projects → пакет .dtsx
→ развернуть в каталог SSISDB → запускать шагом Agent`,
    params: [
      ['Поток управления', 'что за чем: скачать файл, очистить таблицу, загрузить, отправить письмо'],
      ['Поток данных', 'строки: источник → преобразования → приёмник'],
      ['SSISDB', 'каталог на сервере: версии, параметры, журналы запусков'],
      ['редакции', 'Standard и выше; в Express нет']
    ],
    body: `<p><b>Когда брать:</b> источников несколько и они разные (Excel, Oracle, файлы, веб), строки надо чистить и раскладывать, нужен журнал каждого запуска.</p>
<p><b>Когда не нужно:</b> переложить таблицу из одной базы в другую на том же сервере. Обычный <code>INSERT … SELECT</code> в задании проще и быстрее.</p>`,
    examples: [{ h: 'Запустить пакет из T-SQL', noRun: true, sql: `DECLARE @id bigint;
EXEC SSISDB.catalog.create_execution @folder_name = N'Bank', @project_name = N'Zagruzki',
    @package_name = N'Kursy.dtsx', @execution_id = @id OUTPUT;
EXEC SSISDB.catalog.start_execution @id;

SELECT execution_id, package_name, status, start_time, end_time      -- 7 — успех, 4 — ошибка
FROM SSISDB.catalog.executions ORDER BY execution_id DESC;` }],
    tips: ['Соседи по задаче: Azure Data Factory в облаке, Python с pandas, обычные процедуры. Выбирайте то, что сможет починить ваш коллега в ваш отпуск.'],
    see: ['export-import', 'bulk-insert', 'sp-add-jobstep', 'linked-servers'], lesson: 'm32l2', page: 'integration-services/sql-server-integration-services' });

  A({ id: 'export-import', title: 'Экспорт и импорт: что выбрать', aka: ['мастер импорта и экспорта', 'загрузить Excel в SQL', 'выгрузить в Excel', 'BACPAC', 'сгенерировать скрипты'],
    short: 'Семь способов переложить данные и подсказка, какой подойдёт',
    syntax: 'SSMS → правая кнопка на базе → Задачи → «Импортировать данные» | «Импортировать неструктурированный файл» | «Сформировать скрипты»',
    body: `<table><tr><th>Задача</th><th>Способ</th></tr>
<tr><td>Разово загрузить CSV</td><td>мастер «Импортировать неструктурированный файл»: сам угадает типы</td></tr>
<tr><td>Разово загрузить Excel</td><td>сохранить как CSV — и предыдущий способ</td></tr>
<tr><td>Загружать файл каждый день</td><td><code>BULK INSERT</code> в задании Agent</td></tr>
<tr><td>Миллионы строк между серверами</td><td><code>bcp</code> во внутреннем формате</td></tr>
<tr><td>Вся база на другой сервер</td><td><code>BACKUP</code> и <code>RESTORE</code></td></tr>
<tr><td>Структура и немного данных</td><td>«Сформировать скрипты» (в дополнительных настройках — «Схема и данные»)</td></tr>
<tr><td>Много разных источников</td><td>SSIS</td></tr></table>
<p>Грузите сначала в промежуточную таблицу, где все столбцы — текст. Там проверяйте и чистите, потом переносите в рабочую. Одна кривая дата тогда не остановит всё.</p>`,
    examples: [
      { h: 'Файл → промежуточная → рабочая', write: true, sql: `CREATE TABLE #raw (Dt nvarchar(50), Cur nvarchar(50), Rate nvarchar(50));
BULK INSERT #raw FROM 'C:\\Data\\rates.csv' WITH (FORMAT = 'CSV', FIRSTROW = 2, CODEPAGE = '65001');

INSERT INTO dbo.CurrencyRates (RateDate, Currency, Rate)
SELECT TRY_CAST(r.Dt AS date), LEFT(r.Cur, 3), TRY_CAST(r.Rate AS decimal(10, 4))
FROM #raw r
WHERE TRY_CAST(r.Dt AS date) IS NOT NULL AND TRY_CAST(r.Rate AS decimal(10, 4)) IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM dbo.CurrencyRates c WHERE c.RateDate = TRY_CAST(r.Dt AS date) AND c.Currency = r.Cur);

SELECT TOP (3) * FROM dbo.CurrencyRates ORDER BY RateDate DESC;
SELECT * FROM #raw WHERE TRY_CAST(Dt AS date) IS NULL OR TRY_CAST(Rate AS decimal(10, 4)) IS NULL;`, note: 'Последний запрос — брак: его отдают тому, кто прислал файл.' }
    ],
    see: ['bulk-insert', 'bcp', 'ssis', 'move-database', 'try-cast'], lesson: 'm32l2', page: RD + 'import-export/overview-import-export' });

  A({ id: 'move-database', order: 40, title: 'Перенести базу на другой сервер', aka: ['скопировать базу', 'переезд базы', 'что не переезжает с базой', 'перенос базы между серверами'],
    short: 'Копия и восстановление — и список того, что лежит вне базы',
    syntax: `1. BACKUP DATABASE … WITH COPY_ONLY, COMPRESSION, CHECKSUM
2. скопировать файл
3. RESTORE DATABASE … WITH MOVE …
4. логины, задания, связанные серверы, параметры
5. CHECKDB, статистика, владелец, потерянные пользователи`,
    params: [
      ['Логины', '<code>master</code>: перенести с SID'],
      ['Задания, операторы, предупреждения', '<code>msdb</code>: «Создать скрипт» в SSMS'],
      ['Связанные серверы', 'создать заново: пароли не выгружаются'],
      ['Настройки сервера', 'сверить <code>sys.configurations</code>'],
      ['Сертификат', 'если включён TDE или шифрование копий'],
      ['Свои сообщения об ошибках', '<code>sp_addmessage</code> живёт в <code>master</code>'],
      ['Версия', 'только на такую же или новее']
    ],
    examples: [
      { h: 'После восстановления', write: true, setup: `CREATE LOGIN app1 WITH PASSWORD = N'Tulpan-7-Ozero';
CREATE USER app1 FOR LOGIN app1;
BACKUP DATABASE Bank TO DISK = 'C:\\SQL\\Backup\\Bank.bak' WITH INIT, COPY_ONLY;
DROP LOGIN app1;`, sql: `RESTORE DATABASE Bank_new FROM DISK = 'C:\\SQL\\Backup\\Bank.bak'
WITH MOVE 'Bank' TO 'D:\\SQL\\Data\\Bank_new.mdf', MOVE 'Bank_log' TO 'E:\\SQL\\Log\\Bank_new.ldf';
GO
ALTER AUTHORIZATION ON DATABASE::Bank_new TO sa;
DBCC CHECKDB (Bank_new) WITH NO_INFOMSGS;
SELECT dp.name AS LostUser
FROM Bank_new.sys.database_principals dp
LEFT JOIN sys.server_principals sp ON sp.sid = dp.sid
WHERE dp.authentication_type_desc = 'INSTANCE' AND sp.sid IS NULL;`, note: 'Пользователь приехал вместе с базой, а логина на «новом» сервере нет.' },
      { h: 'Что ещё надо забрать с сервера', write: true, setup: `EXEC msdb.dbo.sp_add_job @job_name = N'Ночная копия';
EXEC sp_addlinkedserver @server = N'FILIAL', @srvproduct = N'', @provider = N'MSOLEDBSQL', @datasrc = N'SQL-KURS';
CREATE LOGIN app1 WITH PASSWORD = N'Tulpan-7-Ozero';`, sql: `SELECT N'логин' AS What, name FROM sys.server_principals WHERE type IN ('S', 'U', 'G') AND name NOT LIKE N'NT %' AND name NOT LIKE N'##%'
UNION ALL SELECT N'задание', name FROM msdb.dbo.sysjobs
UNION ALL SELECT N'связанный сервер', name FROM sys.servers WHERE is_linked = 1
UNION ALL SELECT N'зашифрованная база', name FROM sys.databases WHERE is_encrypted = 1;` }
    ],
    tips: ['Простой нужен маленький? Восстановите полную копию заранее с <code>NORECOVERY</code>, а в час переезда докатите журналы и хвост: останется минута вместо часа.'],
    see: ['restore-move', 'transfer-logins', 'orphaned-users', 'upgrade', 'log-shipping'], lesson: 'm32l2', page: RD + 'databases/manage-metadata-when-making-a-database-available-on-another-server' });

  A({ id: 'transfer-logins', title: 'Перенести логины с паролями', aka: ['sp_help_revlogin', 'скопировать логины', 'SID логина', 'HASHED', 'перенос логинов между серверами'],
    short: 'Создать на новом сервере те же логины с тем же SID и паролем',
    syntax: `CREATE LOGIN имя WITH PASSWORD = 0x0200… HASHED, SID = 0x…, CHECK_POLICY = OFF
CREATE LOGIN [ДОМЕН\\имя] FROM WINDOWS`,
    params: [
      ['HASHED', 'вместо пароля дан его хеш: сам пароль знать не нужно'],
      ['SID', 'тот же номер — и пользователи баз «узнают» логин сами'],
      ['логины Windows', 'SID выдаёт домен, он одинаков везде: достаточно создать']
    ],
    body: '<p>Готовая процедура Microsoft — <code>sp_help_revlogin</code>: она печатает такие команды для всех логинов. Её нет на сервере, текст берут со страницы поддержки Microsoft. В PowerShell то же делает <code>Copy-DbaLogin</code> из модуля dbatools.</p>',
    examples: [
      { h: 'Собрать скрипт самому', write: true, setup: `CREATE LOGIN app1 WITH PASSWORD = N'Tulpan-7-Ozero', DEFAULT_DATABASE = Bank;`, sql: `SELECT N'CREATE LOGIN ' + QUOTENAME(name) + N' WITH PASSWORD = '
    + CONVERT(nvarchar(300), CAST(password_hash AS varbinary(256)), 1) + N' HASHED, SID = '
    + CONVERT(nvarchar(100), CAST(sid AS varbinary(85)), 1)
    + N', DEFAULT_DATABASE = ' + QUOTENAME(default_database_name)
    + N', CHECK_POLICY = ' + IIF(is_policy_checked = 1, N'ON', N'OFF') + N';' AS Script
FROM sys.sql_logins
WHERE name NOT IN (N'sa') AND name NOT LIKE N'##%';`, note: 'Скрипт содержит хеши паролей. Храните его как пароль и удалите после переноса.' },
      { h: 'Тот же SID — пользователь не потеряется', write: true, setup: `CREATE LOGIN app1 WITH PASSWORD = N'Tulpan-7-Ozero', SID = 0x5BB0D0E7B0F94C4D8E1A2B3C4D5E6F70;
CREATE USER app1 FOR LOGIN app1;
DROP LOGIN app1;`, sql: `CREATE LOGIN app1 WITH PASSWORD = N'Tulpan-7-Ozero', SID = 0x5BB0D0E7B0F94C4D8E1A2B3C4D5E6F70;
SELECT dp.name, IIF(sp.sid IS NULL, N'потерян', N'связан') AS State
FROM sys.database_principals dp
LEFT JOIN sys.server_principals sp ON sp.sid = dp.sid
WHERE dp.name = N'app1';` }
    ],
    tips: ['Роли сервера и права логинов тоже перенесите: <code>sys.server_role_members</code>, <code>sys.server_permissions</code>.'],
    see: ['create-login', 'orphaned-users', 'move-database', 'powershell'], lesson: 'm32l2', page: 'sql-server/failover-clusters/management-of-logins-and-jobs-after-role-switching-sql-server' });

  A({ id: 'powershell', title: 'PowerShell для SQL Server', aka: ['Invoke-Sqlcmd', 'SqlServer module', 'dbatools', 'запрос на многих серверах'],
    short: 'Модули SqlServer и dbatools: копии, логины и запросы сразу на многих серверах',
    syntax: `Install-Module SqlServer            # модуль Microsoft
Invoke-Sqlcmd -ServerInstance SRV -Database Bank -Query "SELECT …" -TrustServerCertificate
Backup-SqlDatabase -ServerInstance SRV -Database Bank -BackupFile "D:\\Bank.bak"

Install-Module dbatools             # модуль сообщества, больше 500 команд`,
    params: [
      ['Invoke-Sqlcmd', 'выполнить запрос; ответ — объекты PowerShell, их легко отдать в <code>Export-Csv</code>'],
      ['Backup-SqlDatabase, Restore-SqlDatabase', 'копия и восстановление'],
      ['Copy-DbaLogin, Copy-DbaAgentJob, Start-DbaMigration', 'dbatools: перенести логины, задания, весь сервер'],
      ['Test-DbaLastBackup', 'dbatools: восстановить последнюю копию и проверить её']
    ],
    examples: [
      { h: 'Обойти все серверы', noRun: true, sql: `# когда была последняя копия на каждом сервере
$servers = Get-Content C:\\Scripts\\servers.txt
foreach ($s in $servers) {
    Invoke-Sqlcmd -ServerInstance $s -TrustServerCertificate -Query "
        SELECT @@SERVERNAME AS Srv, d.name, MAX(b.backup_finish_date) AS LastBackup
        FROM sys.databases d
        LEFT JOIN msdb.dbo.backupset b ON b.database_name = d.name AND b.type = 'D'
        WHERE d.name <> 'tempdb' GROUP BY d.name" |
    Export-Csv C:\\Reports\\backups.csv -Append -NoTypeInformation -Encoding UTF8
}` },
      { h: 'Запрос в файл для Excel', noRun: true, sql: `Invoke-Sqlcmd -ServerInstance SRV-BANK -Database Bank -TrustServerCertificate \`
    -Query "SELECT ClientID, LastName, City FROM dbo.Clients" |
  Export-Csv C:\\Reports\\clients.csv -Delimiter ";" -Encoding UTF8 -NoTypeInformation` }
    ],
    tips: ['В задании Agent выбирайте шаг PowerShell или CmdExec с <code>powershell.exe -File …</code>: второй предсказуемее.'],
    see: ['sqlcmd', 'transfer-logins', 'sp-add-jobstep', 'restore-drill'], lesson: 'm32l2', link: 'https://learn.microsoft.com/ru-ru/powershell/sql-server/sql-server-powershell' });
})();
