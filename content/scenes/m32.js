/* Анимации модуля 32: автоматизация, обмен между серверами, отказоустойчивость. Задания, историю, письма и запасную базу даёт движок (X.work);
   второй и третий сервер показаны условно. Формат кадров — в начале js/app/scenekit.js. Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick;
  function done(sql, frames) { return { sql: sql, plain: true, frames: frames }; }
  function must(r, what) { if (r.err) throw new Error((what || 'сцена m32') + ': ' + r.err.message); return r; }

  /* ==================== Модуль: ночная смена ==================== */
  M.m32 = { title: 'Ночная смена', params: { v: P('Как прошла ночь', [['Всё по листку', 'ok'], ['Замок заело', 'fail'], ['Листок не отдали', 'forgot'], ['Сторож не вышел', 'off']]) }, build: function (X) {
    var v = X.p.v, sql = "EXEC sp_add_job @job_name = N'Ночь';\nEXEC sp_add_jobstep @job_name = N'Ночь', @command = N'BACKUP DATABASE …';\nEXEC sp_add_jobschedule @job_name = N'Ночь', @active_start_time = 10000;\nEXEC sp_add_jobserver @job_name = N'Ночь';";
    var given = v !== 'forgot', works = v !== 'off' && given;
    function night(now, mark) { return { type: 'axis', id: 'x', name: 'Ночь', min: 21, max: 33, ticks: [[21, '21:00'], [25, '01:00'], [27, '03:00'], [32, '08:00']], spans: [], pts: [{ k: 'a', x: 25, t: 'закрыть сейф', s: mark && mark[0] }, { k: 'b', x: 27, t: 'обойти склад', s: mark && mark[1] }, { k: 'now', x: now, t: '🕐', s: 'hot' }].map(function (p) { p.s = p.s || ''; return p; }) }; }
    function rooms(list, book, desk, s) {
      s = s || {};
      return X.zones('z', [X.box('boss', '🪑 Стол начальника', (desk || []).map(function (t, i) { return { k: 'd' + i, t: t, s: s.desk || '' }; }).concat(list === 'boss' ? [{ k: 'sheet', t: '📋 Листок: что и во сколько' }] : []), s.desk),
        X.box('guard', v === 'off' && s.off ? '💤 Сторож: не вышел' : '💂 Сторож', list === 'guard' ? [{ k: 'sheet', t: '📋 Листок: что и во сколько' }] : [], s.guard),
        X.box('book', '📔 Журнал смены', book.map(function (r, i) { return { k: 'b' + i, t: r[0], s: r[1] }; }), s.book)]);
    }
    var fr = [X.f('Вечер. Начальник пишет **листок**: какие дела сделать ночью и во сколько. Сам он уходит домой.', [night(21), rooms('boss', [])], { hl: '@active_start_time = 10000' })];
    if (given) fr.push(X.f('Листок отдан **сторожу**. На сервере эту работу делает служба SQL Server Agent, а листок — это задание с шагами и расписанием.', [night(22), rooms('guard', [], [], { guard: 'hot' })], { hl: 'sp_add_jobserver' }));
    else fr.push(X.f('Листок написан, но **остался на столе**. Сторож на месте, только о делах он ничего не знает.', [night(22), rooms('boss', [], [], { desk: 'out' })], { hl: "sp_add_jobserver @job_name = N'Ночь'", ask: X.ask('Что сделает сторож ночью?', ['Ничего: листка у него нет', 'Все дела из листка', 'Позвонит начальнику'], 'Команда sp_add_jobserver и есть «отдать листок».') }));
    if (v === 'off') {
      fr.push(X.f('А сторож **не вышел на работу**. Час ночи, три часа — дела не сделаны, и записывать это некому.', [night(28, ['out', 'out']), rooms('guard', [], [], { guard: 'out', off: 1 })], { sql: 'SELECT servicename, status_desc\nFROM sys.dm_server_services;', hl: 'status_desc' }));
      fr.push(X.f('Утром на столе пусто. Ни журнала, ни письма: сообщить о пропуске должен был тот же сторож.', [night(32, ['out', 'out']), rooms('guard', [], ['писем нет'], { guard: 'out', desk: 'out', off: 1 })], { sql: 'SELECT servicename, status_desc\nFROM sys.dm_server_services;', hl: 'sys.dm_server_services', ask: X.ask('Как узнать, что дела не сделаны?', ['Самому проверить: есть ли свежая копия', 'Подождать письма', 'Никак'], 'Молчание — не признак порядка. Свежесть копий проверяют отдельно.') }));
      return done(sql, fr);
    }
    if (!works) {
      fr.push(X.f('Утро. Журнал пуст, на столе всё тот же листок. Ошибки тоже нет: **никто даже не пробовал**.', [night(32, ['out', 'out']), rooms('boss', [], [], { desk: 'out', book: 'out' })], { hl: 'sp_add_jobserver' }));
      return done(sql, fr);
    }
    fr.push(X.f('01:00 — сейф закрыт, в журнале запись. Никто сторожа не будил и не напоминал.', [night(25, ['ok']), rooms('guard', [['01:00 сейф — сделано', 'ok']])], { hl: "@command = N'BACKUP DATABASE …'" }));
    if (v === 'fail') {
      fr.push(X.f('03:00 — замок склада заело. Сторож записал и это: **неудача — тоже запись**.', [night(27, ['ok', 'out']), rooms('guard', [['01:00 сейф — сделано', 'ok'], ['03:00 склад — не открылся', 'out']])], { sql: 'SELECT step_name, run_status, message\nFROM msdb.dbo.sysjobhistory;', hl: 'run_status' }));
      fr.push(X.f('И позвонил дежурному, потому что в листке был номер. На сервере это оператор и «сообщить при сбое».', [night(28, ['ok', 'out']), rooms('guard', [['01:00 сейф — сделано', 'ok'], ['03:00 склад — не открылся', 'out']], ['✉️ склад не открылся'], { desk: 'hot' })], { sql: "EXEC sp_update_job @job_name = N'Ночь',\n    @notify_level_email = 2,\n    @notify_email_operator_name = N'Дежурный';", hl: '@notify_level_email = 2', ask: X.ask('А если бы номера в листке не было?', ['О замке узнали бы, только открыв журнал', 'Сторож всё равно позвонил бы', 'Склад открылся бы сам'], 'Без оператора сбой останется строкой в истории.') }));
    } else fr.push(X.f('Утро. Оба дела сделаны, в журнале две строки. Начальник тратит на проверку минуту, а не ночь.', [night(32, ['ok', 'ok']), rooms('guard', [['01:00 сейф — сделано', 'ok'], ['03:00 склад — сделано', 'ok']], [], { book: 'ok' })], { sql: 'SELECT step_name, run_status, message\nFROM msdb.dbo.sysjobhistory;', hl: 'msdb.dbo.sysjobhistory', ask: X.ask('Что начальнику осталось делать утром?', ['Заглянуть в журнал', 'Повторить дела самому', 'Ничего и никогда'], 'Работу сделали за него, но проверить её всё равно нужно.') }));
    return done(sql, fr);
  } };

  /* ==================== Урок 1: задание по частям ==================== */
  L.m32l1 = { title: 'Из чего складывается задание', params: { v: P('Случай', [['Собрали и запустили', 'ok'], ['Забыли последнюю команду', 'server'], ['Копия упала', 'fail'], ['Шаг 1 упал, а шаг 2?', 'steps']]) }, build: function (X) {
    var v = X.p.v, W = X.work(), J = "N'Ночная копия'", file = v === 'fail' ? 'Z:\\Demo.bak' : 'C:\\SQL\\Backup\\Demo.bak';
    function run(q) { return must(W.run(q), q.slice(0, 60)); }
    function hist() { return run('SELECT instance_id, step_id, step_name, run_status FROM msdb.dbo.sysjobhistory ORDER BY instance_id').rows; }
    function table(rows) { return X.t('h', 'msdb.dbo.sysjobhistory: что было', ['step_id', 'step_name', 'run_status'], rows.map(function (r) { return { k: r[0], c: [r[1], r[1] === '0' ? '(итог задания)' : r[2], r[3]], s: r[3] === '1' ? 'ok' : 'out', tag: r[3] === '1' ? 'успешно' : 'сбой' }; })); }
    var STEPS = ["EXEC sp_add_job\n    @job_name = " + J + ';', "EXEC sp_add_jobstep\n    @job_name = " + J + ",\n    @command = N'BACKUP DATABASE Bank TO DISK = N''" + file.replace('Demo', 'Bank') + "'';';", 'EXEC sp_add_jobschedule\n    @job_name = ' + J + ', @name = N\'Ночью\',\n    @freq_type = 4, @freq_interval = 1,\n    @active_start_time = 10000;', 'EXEC sp_add_jobserver\n    @job_name = ' + J + ';'];
    function parts(n, s) { return X.zones('z', [X.box('job', 'Задание «Ночная копия»', [{ k: 'step', t: '1. BACKUP DATABASE' }, { k: 'sched', t: '🕐 каждый день, 01:00' }].slice(0, Math.max(0, n - 1)), s || (n < 4 ? 'hot' : '')), X.box('agent', '⚙️ SQL Server Agent', n > 3 ? [{ k: 'link', t: '📋 Ночная копия', s: 'ok' }] : [], n > 3 ? 'ok' : '', n > 3 ? 'знает о задании' : 'о задании не знает')]); }

    if (v === 'steps') {
      var make = function (name, act) { run("USE msdb; EXEC sp_add_job @job_name = N'" + name + "'; EXEC sp_add_jobstep @job_name = N'" + name + "', @step_name = N'Чистка', @database_name = N'Demo', @command = N'DELETE FROM NoSuchTable;'" + (act ? ', @on_fail_action = 3' : '') + "; EXEC sp_add_jobstep @job_name = N'" + name + "', @step_name = N'Копия', @database_name = N'master', @command = N'BACKUP DATABASE Demo TO DISK = N''C:\\SQL\\Backup\\Demo.bak'';'; EXEC sp_add_jobserver @job_name = N'" + name + "'; EXEC sp_start_job N'" + name + "';"); };
      make('A'); var h1 = hist(), n1 = h1.length; make('B', true); var h2 = hist().slice(n1), A = "EXEC sp_add_jobstep\n    @job_name = N'Ночь', @step_name = N'Чистка',\n    @command = N'DELETE FROM OldRows;'";
      if (h1.some(function (r) { return r[1] === '2'; }) || !h2.some(function (r) { return r[1] === '2' && r[3] === '1'; })) throw new Error('шаги выполнились не так, как рассказывает сцена');
      var two = function (a, b) { return X.zones('z', [X.box('s1', 'Шаг 1', [{ k: 'c1', t: 'Чистка', s: a }], a), X.box('s2', 'Шаг 2', [{ k: 'c2', t: 'Копия', s: b }], b)]); }, ln = [{ a: 'z/s1', b: 'z/s2' }];
      return done(A + ';', [X.f('В задании два шага: сначала чистка, потом резервная копия.', two('', ''), { links: ln }),
        X.f('Ночью чистка **упала**: таблицу кто-то переименовал.', two('out', ''), { links: ln, hl: 'DELETE FROM OldRows' }),
        X.f('По умолчанию сбой шага **останавливает всё задание**. Копии в эту ночь нет — из-за чистки.', [two('out', 'out'), table(h1)], { ask: X.ask('Выполнится ли шаг 2?', ['Нет, задание остановится', 'Да, шаги независимы'], 'Обычная реакция на сбой — выйти с ошибкой.') }),
        X.f('С `@on_fail_action = 3` задание **идёт дальше**. Но итог теперь «успешно», и сбой чистки виден только в строке шага.', [two('out', 'ok'), table(h2)], { sql: A + ',\n    @on_fail_action = 3;   -- дальше, несмотря на сбой', hl: '@on_fail_action = 3', links: ln, ask: X.ask('Каким будет итог всего задания?', ['Успешно', 'Сбой'], 'Итог задания берётся по последнему шагу. Поэтому утром смотрят и на шаги.') })]);
    }

    if (v === 'fail') run("EXEC sp_configure 'show advanced options', 1; RECONFIGURE; EXEC sp_configure 'Database Mail XPs', 1; RECONFIGURE; EXEC msdb.dbo.sysmail_add_account_sp @account_name = N'П', @email_address = N'sql@bank.kg', @mailserver_name = N'smtp.bank.kg'; EXEC msdb.dbo.sysmail_add_profile_sp @profile_name = N'DBA'; EXEC msdb.dbo.sysmail_add_profileaccount_sp @profile_name = N'DBA', @account_name = N'П', @sequence_number = 1; EXEC msdb.dbo.sysmail_add_principalprofile_sp @profile_name = N'DBA', @principal_name = N'public', @is_default = 1; EXEC msdb.dbo.sp_add_operator @name = N'Дежурный', @email_address = N'dba@bank.kg';");
    run('USE msdb; EXEC sp_add_job @job_name = ' + J + (v === 'fail' ? ", @notify_level_email = 2, @notify_email_operator_name = N'Дежурный'" : '') + '; EXEC sp_add_jobstep @job_name = ' + J + ", @step_name = N'Копия', @database_name = N'master', @command = N'BACKUP DATABASE Demo TO DISK = N''" + file + "'';'; EXEC sp_add_jobschedule @job_name = " + J + ", @name = N'Ночью', @freq_type = 4, @freq_interval = 1, @active_start_time = 10000;");
    if (v !== 'server') run('EXEC msdb.dbo.sp_add_jobserver @job_name = ' + J + ';');
    run("WAITFOR DELAY '23:59:59'");
    var h = hist(), upto = function (n) { return STEPS.slice(0, n).join('\n\n'); };
    var fr = [X.f('**Задание** — это пока только имя. Делать ему нечего.', parts(1), { sql: upto(1), hl: 'sp_add_job' }),
      X.f('**Шаг** — команда, которую нужно выполнить. Шагов может быть несколько.', parts(2), { sql: upto(2), hl: 'sp_add_jobstep' }),
      X.f('**Расписание** — когда. Каждый день (`4`), в 01:00:00 — это число 10000.', parts(3), { sql: upto(3), hl: '@active_start_time = 10000' })];
    if (v === 'server') {
      if (h.length) throw new Error('задание без сервера не должно запускаться');
      fr.push(X.f('На этом остановились. Ошибок не было, задание видно в списке. Но служба о нём **не знает**.', parts(3, 'out'), { sql: upto(3), ask: X.ask('Запустится ли копия в 01:00?', ['Нет', 'Да, расписание же есть'], 'Не хватает sp_add_jobserver: задание не назначено ни одному серверу.') }));
      fr.push(X.f('Прошли сутки. В истории **ни одной строки** — ни успеха, ни сбоя. Поэтому проверяют и то, чего не было.', [parts(3, 'out'), table(h), X.big('в истории пусто', 'out')], { sql: 'SELECT step_id, step_name, run_status\nFROM msdb.dbo.sysjobhistory;', hl: 'msdb.dbo.sysjobhistory' }));
      fr.push(X.f('Одна команда — и задание назначено. Следующей ночью копия будет.', parts(4), { sql: upto(4), hl: 'sp_add_jobserver' }));
      return done(upto(4), fr);
    }
    fr.push(X.f('Последняя команда **назначает** задание серверу. Теперь служба о нём знает и посмотрит на часы сама.', parts(4), { sql: upto(4), hl: 'sp_add_jobserver', ask: X.ask('Чего ещё не хватает, чтобы задание запустилось?', ['Назначить его серверу', 'Перезапустить сервер', 'Ничего'], 'Без sp_add_jobserver задание просто лежит в msdb.') }));
    if (v === 'ok') fr.push(X.f('Прошла ночь. В истории две строки: шаг и **итог задания** (`step_id = 0`). `run_status = 1` — успешно.', [parts(4), table(h)], { sql: 'SELECT step_id, step_name, run_status\nFROM msdb.dbo.sysjobhistory;', hl: 'run_status' }));
    else {
      var mail = run('SELECT recipients, subject FROM msdb.dbo.sysmail_allitems').rows; if (mail.length !== 1) throw new Error('ожидалось одно письмо');
      fr.push(X.f('Прошла ночь. Диска `Z:` на сервере нет — шаг упал, а за ним и всё задание: `run_status = 0`.', [parts(4), table(h)], { sql: 'SELECT step_id, step_name, run_status\nFROM msdb.dbo.sysjobhistory;', hl: 'run_status' }));
      fr.push(X.f('Заданию указали оператора и `@notify_level_email = 2`, поэтому письмо уже у дежурного. Копию успеют сделать до открытия.', [table(h), X.t('m', 'Письмо', ['Кому', 'Тема'], [{ k: 'm', c: [mail[0][0], mail[0][1].replace(/ на \\\\.*$/, '')], s: 'hot' }])], { sql: 'EXEC sp_update_job\n    @job_name = ' + J + ",\n    @notify_level_email = 2,\n    @notify_email_operator_name = N'Дежурный';", hl: '@notify_level_email = 2', ask: X.ask('Когда придёт письмо при значении 2?', ['Только при сбое', 'Только при успехе', 'Всегда'], '1 — при успехе, 2 — при сбое, 3 — в любом случае.') }));
    }
    return done(upto(4), fr);
  } };

  /* ==================== Урок 2: дорога между серверами ==================== */
  L.m32l2 = { title: 'Дорога между серверами', params: { v: P('Что везём', [['Имя из четырёх частей', 'four'], ['OPENQUERY', 'open'], ['Потерянный пользователь', 'orphan'], ['Переезд базы', 'move']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'four' || v === 'open') {
      var rows = X.run('SELECT PayID, Category, Amount FROM Payments').rows, sum = X.val("(SELECT SUM(Amount) FROM Payments WHERE Category = N'Еда')"), open = v === 'open';
      var item = function (r, s, from) { return { k: 'p' + r[0], t: r[1] + ' · ' + r[2], s: s || '', from: from }; }, food = function (r) { return r[1] === 'Еда' ? 'ok' : 'out'; };
      var sql = open ? "SELECT Total\nFROM OPENQUERY(FILIAL,\n    'SELECT SUM(Amount) AS Total\n     FROM Demo.dbo.Payments\n     WHERE Category = N''Еда''');" : "SELECT SUM(Amount) AS Total\nFROM FILIAL.Demo.dbo.Payments\nWHERE Category = N'Еда';";
      var z = function (there, road, here, s) { return X.zones('z', [X.box('there', '🖥 FILIAL', there, s === 'there' ? 'hot' : ''), X.box('road', '🛣 Сеть', road, road.length > 1 ? 'out' : road.length ? 'ok' : '', road.length ? (road.length > 1 ? 'строк: ' + road.length : 'одно число') : ''), X.box('here', '💻 Наш сервер', here, s === 'here' ? 'hot' : '')]); };
      var fr = [X.f('Таблица платежей — в филиале, вопрос — у нас: сколько потратили на еду? Обращаемся через **связанный сервер** `FILIAL`.', z(rows.map(function (r) { return item(r); }), [], []), { hl: 'FILIAL' })];
      if (open) {
        fr.push(X.f('**OPENQUERY** отправляет туда текст запроса целиком. Отбирает и считает филиал.', z(rows.map(function (r) { return item(r, food(r)); }), [], [], 'there'), { hl: "WHERE Category = N''Еда''" }));
        fr.push(X.f('По дороге едет **одно число**. Неважно, семь строк в таблице или семь миллионов.', z(rows.map(function (r) { return item(r); }), [{ k: 'sum', t: 'Total · ' + sum, s: 'ok', from: 'z/there' }], []), { hl: 'OPENQUERY', ask: X.ask('Что поедет по сети?', ['Одна строка с суммой', 'Все семь строк', 'Три строки про еду'], 'Сумму посчитали на той стороне.') }));
        fr.push(X.f('Ответ на месте. Плата за скорость: запрос внутри — просто строка, и переменную туда не подставить.', z(rows.map(function (r) { return item(r); }), [], [{ k: 'sum', t: 'Total · ' + sum, s: 'ok' }], 'here')));
      } else {
        fr.push(X.f('Наш сервер разбирает запрос сам. В худшем случае он просит у филиала **все строки**, а отбирать собирается у себя.', z([], rows.map(function (r) { return item(r); }), []), { hl: 'FROM FILIAL.Demo.dbo.Payments', ask: X.ask('Сколько строк поедет в худшем случае?', ['Все семь', 'Три, про еду', 'Одна сумма'], 'С простыми условиями сервер часто догадывается отдать работу филиалу, но не обязан.') }));
        fr.push(X.f('Строки приехали, лишние отброшены уже здесь. Семь — не страшно. А если их двести миллионов?', z([], [], rows.map(function (r) { return item(r, food(r)); }), 'here'), { hl: "WHERE Category = N'Еда'" }));
        fr.push(X.f('Ответ верный, только дорога вышла длинной. Для маленьких справочников так удобно, для больших таблиц берите OPENQUERY.', X.zones('z', [X.box('there', '🖥 FILIAL', []), X.box('road', '🛣 Сеть', []), X.box('here', '💻 Наш сервер', [{ k: 'sum', t: 'Total · ' + sum, s: 'ok' }], 'ok')]), { hl: 'SUM(Amount) AS Total' }));
      }
      return done(sql, fr);
    }
    if (v === 'orphan') {
      var W = X.work(), Q = 'SELECT dp.name\nFROM sys.database_principals dp\nLEFT JOIN sys.server_principals sp ON sp.sid = dp.sid\nWHERE dp.type = \'S\' AND dp.principal_id > 4\n  AND sp.sid IS NULL;';
      must(W.run("CREATE LOGIN kassa WITH PASSWORD = N'Tulpan-7-Ozero'; CREATE USER kassa FOR LOGIN kassa; DROP LOGIN kassa; CREATE LOGIN kassa WITH PASSWORD = N'Tulpan-7-Ozero';"));
      var lost = must(W.run(Q)).rows; if (lost.length !== 1 || lost[0][0] !== 'kassa') throw new Error('kassa должна быть без логина');
      must(W.run('ALTER USER kassa WITH LOGIN = kassa')); if (must(W.run(Q)).rows.length) throw new Error('после ALTER USER потерянных быть не должно');
      var pair = function (login, user, s) { return X.zones('z', [X.box('srv', '🖥 Сервер: логины (master)', [{ k: 'login', t: 'kassa' }, { k: 'lsid', t: 'SID …' + login, s: s }]), X.box('db', '🗄 База: пользователи', [{ k: 'user', t: 'kassa' }, { k: 'usid', t: 'SID …' + user, s: s }, { k: 'role', t: 'может читать таблицы' }])]); }, ln = [{ a: 'z/srv', b: 'z/db' }];
      return done(Q + '\n\nALTER USER kassa WITH LOGIN = kassa;', [
        X.f('Старый сервер. Логин пускает **на сервер**, пользователь — **в базу**. Связывает их не имя, а внутренний номер — SID.', pair('A1', 'A1', 'ok'), { links: ln }),
        X.f('База переехала вместе с пользователем. Логин на новом сервере создали заново — и он получил **другой номер**.', pair('F7', 'A1', 'out'), { ask: X.ask('Имя и пароль те же. Войдёт ли касса в базу?', ['Нет: номера разные', 'Да: имя совпадает'], 'Сервер сравнивает SID, а не имена.') }),
        X.f('Запрос находит таких: пользователь есть, а логина с его номером нет. Это **потерянный пользователь**.', [pair('F7', 'A1', 'out'), X.t('q', 'Кто потерялся', ['name'], lost.map(function (r) { return { k: r[0], c: r, s: 'hot' }; }))], { hl: 'AND sp.sid IS NULL' }),
        X.f('**ALTER USER** записал пользователю новый номер. Права остались: пользователя не удаляли и не создавали заново.', pair('F7', 'F7', 'ok'), { links: ln, hl: 'ALTER USER kassa WITH LOGIN = kassa', ask: X.ask('Почему не проще удалить пользователя и создать?', ['Пропадут его права', 'Нельзя создать с тем же именем'], 'Права выданы пользователю и исчезнут вместе с ним.') })]);
    }
    var IN = [['t', '📄 таблицы'], ['p', '⚙️ процедуры'], ['u', '👤 пользователи']], OUT = [['l', '🔑 логины', 'master'], ['j', '🕐 задания', 'msdb'], ['s', '🔗 связанные серверы', 'master']];
    var items = function (a, s) { return a.map(function (r) { return { k: r[0], t: r[1], s: s || '' }; }); }, copyOf = function (a, s) { return a.map(function (r) { return { k: 'n' + r[0], t: r[1], s: s, from: 'z/' + r[0] }; }); };
    var srv = function (nIn, nOut, s) { return X.zones('z', [X.box('bank', 'Старый: база Bank', items(IN)), X.box('sys', 'Старый: master и msdb', items(OUT), s && !nOut.length ? 'out' : ''), X.box('new', '🆕 Новый сервер', nIn.concat(nOut), nOut.length ? 'ok' : nIn.length ? 'hot' : '')]); }, S1 = "RESTORE DATABASE Bank\nFROM DISK = N'\\\\nas\\move\\Bank.bak'\nWITH MOVE …;";
    return done(S1, [X.f('База живёт не одна. Рядом с ней, в системных базах, лежит всё, что нужно для её работы.', srv([], [])),
      X.f('Копию восстановили на новом сервере. Приехало то, что было **внутри** базы.', srv(copyOf(IN, 'ok'), []), { hl: 'RESTORE DATABASE Bank', ask: X.ask('Что приедет вместе с копией базы?', ['Таблицы, процедуры и пользователи', 'Ещё и логины с заданиями', 'Только таблицы'], 'Логины лежат в master, задания — в msdb, это другие базы.') }),
      X.f('А это осталось: никто не может войти, ночные копии не делаются, отчёт из филиала падает.', srv(items(IN).map(function (r) { r.k = 'n' + r.k; return r; }), [], 1)),
      X.f('Логины, задания и связанные серверы переносят **скриптами**, и лучше заранее. Список составляют до переезда, а не после.', srv(items(IN).map(function (r) { r.k = 'n' + r.k; return r; }), copyOf(OUT, 'ok')), { sql: S1 + "\n\nCREATE LOGIN kassa WITH PASSWORD = …, SID = 0x…;\nEXEC msdb.dbo.sp_add_job …;\nEXEC sp_addlinkedserver …;", hl: 'SID = 0x…' })]);
  } };

  /* ==================== Урок 3: что от чего спасает ==================== */
  L.m32l3 = { title: 'Беда и запасной сервер', params: { v: P('Что случилось', [['Сгорел блок питания', 'server'], ['Пожар в здании', 'site'], ['DELETE без WHERE', 'human'], ['Доставка журналов', 'ship']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'ship') {
      var W = X.work(), run = function (q) { return must(W.run(q), q.slice(0, 50)); }, U = "N'E:\\SQL\\Data\\Demo_dr.undo'";
      var read = function (db) { return run('SELECT EmployeeID, FullName, Salary FROM ' + db + '.dbo.Staff WHERE EmployeeID <= 3').rows; };
      ['KILL 58', 'KILL 61', 'KILL 63'].forEach(function (q) { W.run(q); });
      run("BACKUP DATABASE Demo TO DISK = N'\\\\nas\\ship\\Demo.bak' WITH INIT"); var F = run("SELECT name, type FROM Demo.sys.database_files").rows;
      run("RESTORE DATABASE Demo_dr FROM DISK = N'\\\\nas\\ship\\Demo.bak' WITH " + F.map(function (r) { return 'MOVE N\'' + r[0] + "' TO N'E:\\SQL\\Data\\Demo_dr" + (r[1] === '1' ? '_log.ldf' : '.mdf') + "'"; }).join(', ') + ', STANDBY = ' + U);
      var A0 = read('Demo'), B0 = read('Demo_dr'); run('UPDATE Demo.dbo.Staff SET Salary = 95 WHERE EmployeeID = 1'); var A1 = read('Demo'), B1 = read('Demo_dr');
      run("BACKUP LOG Demo TO DISK = N'\\\\nas\\ship\\1.trn'"); run("RESTORE LOG Demo_dr FROM DISK = N'\\\\nas\\ship\\1.trn' WITH STANDBY = " + U); var B2 = read('Demo_dr');
      run('UPDATE Demo.dbo.Staff SET Salary = 70 WHERE EmployeeID = 2'); var A3 = read('Demo'); run('RESTORE DATABASE Demo_dr WITH RECOVERY'); var B4 = read('Demo_dr');
      if (B2[0][2] !== '95' || B4[1][2] !== '60') throw new Error('доставка журналов: ' + JSON.stringify([B2, B4]));
      var tb = function (id, name, rows, hot, s) { return X.t(id, name, ['FullName', 'Salary'], rows.map(function (r) { return { k: r[0], c: r.slice(1), hc: hot === r[0] ? [1] : [], s: hot === r[0] ? s : '' }; })); }, MAIN = 'Основная база', DR = 'Запасная база (STANDBY, можно читать)';
      var S = "BACKUP LOG Bank\nTO DISK = N'\\\\nas\\ship\\1.trn';\n\nRESTORE LOG Bank_dr\nFROM DISK = N'\\\\nas\\ship\\1.trn'\nWITH STANDBY = N'E:\\SQL\\Data\\Bank_dr.undo';";
      return done(S, [X.f('Два сервера. Запасную базу восстановили из полной копии, пока они одинаковы.', [tb('a', MAIN, A0), tb('b', DR, B0)]),
        X.f('14:05. На основной изменили зарплату. Запасная **об этом не знает**: между ними нет постоянной связи.', [tb('a', MAIN, A1, '1', 'hot'), tb('b', DR, B1, '1', '')]),
        X.f('14:15. Задание Agent скопировало журнал, другое применило его на запасном сервере. Базы снова одинаковы.', [tb('a', MAIN, A1, '1', ''), tb('b', DR, B2, '1', 'ok')], { hl: 'WITH STANDBY' }),
        X.f('14:20 — ещё одна правка. 14:25 — **основной сервер погиб**, следующая копия журнала сделана не была.', [tb('a', MAIN + ': погибла', A3, '2', 'out'), tb('b', DR, B2, '2', '')], { ask: X.ask('Какая зарплата будет на запасном сервере после его открытия?', ['Старая, 60', 'Новая, 70'], 'Правка 14:20 не попала ни в одну копию журнала.') }),
        X.f('Запасную базу открывают **руками**. Потеряно то, что сделали после последнего журнала: до 15 минут работы.', tb('b', 'Бывшая запасная, теперь рабочая', B4, '2', 'hot'), { sql: 'RESTORE DATABASE Bank_dr\nWITH RECOVERY;', hl: 'WITH RECOVERY' })]);
    }
    var human = v === 'human', site = v === 'site', AG = "CREATE AVAILABILITY GROUP AG_Bank FOR DATABASE Bank\nREPLICA ON\n  N'SQL-1' WITH (AVAILABILITY_MODE = SYNCHRONOUS_COMMIT, …),\n  N'SQL-2' WITH (AVAILABILITY_MODE = SYNCHRONOUS_COMMIT, …),\n  N'SQL-OSH' WITH (AVAILABILITY_MODE = ASYNCHRONOUS_COMMIT, …);";
    var OPS = ['перевод 500', 'взнос 2 000', 'платёж 150'];
    // Три реплики: сколько операций есть у каждой, состояние; who — за кем стоит прослушиватель
    var reps = function (n, st, who, gone) { return X.zones('z', [['a', '🖥 SQL-1 · Бишкек'], ['b', '🖥 SQL-2 · Бишкек'], ['c', '🖥 SQL-OSH · Ош']].map(function (r, i) { return X.box(r[0], (who === i ? '📞 ' : '') + r[1], gone && !st[i] ? [{ k: r[0] + 'x', t: 'таблица пуста', s: 'out' }] : OPS.slice(0, n[i]).map(function (t, j) { return { k: r[0] + j, t: t, s: j === 2 && !gone ? 'hot' : '' }; }), st[i], !n[i] ? 'не отвечает' : who === i ? 'первичная' : i === 2 ? 'асинхронная' : 'синхронная'); })); };
    var fr = [X.f('Группа доступности: три сервера, у каждого **своя** копия базы. Программы подключаются по имени `bank-db`, а оно ведёт к первичной 📞.', reps([2, 2, 2], ['hot', '', ''], 0), { hl: 'AVAILABILITY GROUP' })];
    if (human) {
      var D = 'DELETE FROM Payments;';
      fr.push(X.f('Кто-то выполнил `DELETE` и забыл `WHERE`. Для сервера это обычная команда, никакой поломки.', X.zones('z', [X.box('a', '📞 🖥 SQL-1 · Бишкек', [{ k: 'ax', t: 'таблица пуста', s: 'out' }], 'out'), X.box('b', '🖥 SQL-2 · Бишкек', [{ k: 'b0', t: OPS[0] }, { k: 'b1', t: OPS[1] }]), X.box('c', '🖥 SQL-OSH · Ош', [{ k: 'c0', t: OPS[0] }, { k: 'c1', t: OPS[1] }])]), { sql: D, hl: 'DELETE' }));
      fr.push(X.f('Доля секунды — и реплики **честно повторили** удаление. Все три копии одинаковы и одинаково пусты.', X.zones('z', ['a', 'b', 'c'].map(function (k, i) { return X.box(k, (i ? '' : '📞 ') + '🖥 ' + ['SQL-1 · Бишкек', 'SQL-2 · Бишкек', 'SQL-OSH · Ош'][i], [{ k: k + 'x', t: 'таблица пуста', s: 'out' }], 'out'); })), { sql: D, ask: X.ask('Переключимся на вторую реплику — данные вернутся?', ['Нет, там тоже пусто', 'Да, для этого она и нужна'], 'Реплика повторяет всё, в том числе ошибки.') }));
      fr.push(X.f('Спасает только **резервная копия**: восстановить рядом базу на минуту раньше и забрать строки. Реплики её не заменяют.', X.zones('z', [X.box('bak', '💾 Копия и журналы', [{ k: 'k0', t: OPS[0], s: 'ok' }, { k: 'k1', t: OPS[1], s: 'ok' }], 'ok'), X.box('a', '📞 🖥 SQL-1 · Бишкек', [{ k: 'a0', t: OPS[0], s: 'ok', from: 'z/k0' }, { k: 'a1', t: OPS[1], s: 'ok', from: 'z/k1' }], 'ok')]), { sql: "RESTORE LOG Bank_copy FROM DISK = N'…'\nWITH STOPAT = N'2026-10-31 14:19', RECOVERY;", hl: 'STOPAT' }));
      return done(AG, fr);
    }
    fr.push(X.f('Новый платёж. `COMMIT` ждёт, пока его запишет **синхронная** SQL-2. Ош получит чуть позже: ждать его никто не стал.', reps([3, 3, 2], ['hot', 'ok', ''], 0), { hl: 'ASYNCHRONOUS_COMMIT', ask: X.ask('Кого ждёт COMMIT на первичной?', ['Только SQL-2', 'Обе реплики', 'Никого'], 'Синхронную ждут, асинхронную — нет.') }));
    if (site) {
      fr.push(X.f('Пожар в Бишкеке. Погибли **оба** сервера в стойке. Остался Ош — и там нет последнего платежа.', reps([3, 3, 2], ['out', 'out', 'hot'], 0), { ask: X.ask('Переключится ли Ош сам?', ['Нет, решает человек', 'Да, за секунды'], 'При асинхронной передаче возможны потери, поэтому решение оставляют людям.') }));
      fr.push(X.f('Администратор переключает **вручную**, соглашаясь потерять последние секунды. Банк работает, один платёж придётся ввести заново.', reps([0, 0, 2], ['out', 'out', 'ok'], 2), { sql: 'ALTER AVAILABILITY GROUP AG_Bank\nFORCE_FAILOVER_ALLOW_DATA_LOSS;', hl: 'ALLOW_DATA_LOSS' }));
    } else {
      fr.push(X.f('Блок питания SQL-1 сгорел. На SQL-2 есть **всё до последней операции**: без неё `COMMIT` не вернулся бы.', reps([3, 3, 3], ['out', 'ok', ''], 0), { ask: X.ask('Сколько операций потеряно?', ['Ни одной', 'Последняя', 'Все за сегодня'], 'Синхронная реплика записала журнал раньше, чем клиент увидел «готово».') }));
      fr.push(X.f('Через несколько секунд SQL-2 стал первичным, и `bank-db` ведёт к нему. Настройки программ менять не нужно.', reps([0, 3, 3], ['out', 'ok', ''], 1), { sql: AG + "\n\nALTER AVAILABILITY GROUP AG_Bank\nADD LISTENER N'bank-db' (…);", hl: "LISTENER N'bank-db'" }));
    }
    return done(AG, fr);
  } };
})(typeof window !== 'undefined' ? window : globalThis);
