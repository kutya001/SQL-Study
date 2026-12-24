/* Анимации модуля 28: системные базы, журнал и файл данных, рост файла, память и процессоры.
   Числа и списки берёт движок: X.work() выполняет настоящие CREATE DATABASE и sp_configure на учебном сервере сцены.
   Формат кадров — в начале js/app/scenekit.js. Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick;
  function done(sql, frames) { return { sql: sql, plain: true, frames: frames }; }
  function must(r) { if (r.err) throw new Error(r.text); return r; }

  /* ==================== Модуль: бизнес-центр ==================== */
  M.m28 = { title: 'Бизнес-центр «SQL-KURS»', params: { v: P('Что смотрим', [['Кто за что отвечает', 'who'], ['Ночной перезапуск', 'restart'], ['Новый арендатор', 'new']]) }, build: function (X) {
    var v = X.p.v, W = X.work();
    if (v === 'who') {
      var where = { a: ['master', '**master** — домовая книга: кого пускать в здание и какие базы в нём есть.', 'sys.sql_logins'], b: ['msdb', '**msdb** — журнал дежурного: задания, расписания, история копий.', 'msdb.dbo.sysjobs'], c: ['tempdb', '**tempdb** — черновики. Каждая `#таблица` лежит здесь.', '#Draft'], d: ['bank', 'А это уже рабочая база: деньги и клиенты хранятся только в ней.', 'Bank.dbo.Accounts'] };
      return done('SELECT name FROM sys.sql_logins;\nSELECT name FROM msdb.dbo.sysjobs;\nSELECT * FROM #Draft;\nSELECT Balance FROM Bank.dbo.Accounts;', X.walk([['q', 'Вопросы'], ['master', 'master'], ['msdb', 'msdb'], ['tempdb', 'tempdb'], ['bank', 'Bank — рабочая', 'ok']],
        X.items([['🔑 Кто может войти?', 'a'], ['⏰ Когда ночная копия?', 'b'], ['📝 Черновик отчёта', 'c'], ['💰 Остаток на счёте', 'd']]), function (i) { return where[i.v]; },
        { start: 'Экземпляр — это здание. Рабочие базы — арендаторы, а системные — служебные комнаты. Кто на какой вопрос ответит?', askAt: 1, ask: X.ask('Где записано время ночной копии?', ['msdb', 'master', 'tempdb'], 'Расписания и задания хранит msdb.'), end: 'Пропала `master` — здание закрыто. Пропала `msdb` — некому выполнять ночные задания. Поэтому копируют обе.' }));
    }
    if (v === 'restart') {
      var sq = 'SELECT name, create_date\nFROM sys.databases;', a = [X.box('t', 'tempdb', [{ k: 't1', t: '#Отчёт' }, { k: 't2', t: 'Расчёт аналитика' }]), X.box('b', 'Bank', [{ k: 'b1', t: '220 клиентов' }, { k: 'b2', t: 'счета' }]), X.box('s', 'msdb', [{ k: 's1', t: 'ночные задания' }])];
      return done(sq, [X.f('Вечер. В `tempdb` лежат временная таблица и расчёт, который аналитик сохранил «до понедельника».', X.zones('z', a), { hl: 'sys.databases' }),
        X.f('Ночью Windows ставит обновления. Служба SQL Server останавливается, и все сеансы обрываются.', X.zones('z', a.map(function (b) { return X.box(b.k, b.t, b.items.map(function (i) { return { k: i.k, t: i.t, s: 'dim' }; })); }))),
        X.f('Служба запустилась. Рабочие базы и `msdb` на месте, а `tempdb` создана заново — по образцу `model`. Она **пустая**.', X.zones('z', [X.box('t', 'tempdb — новая', [], 'hot'), X.box('b', 'Bank', a[1].items.map(function (i) { return { k: i.k, t: i.t, s: 'ok' }; })), X.box('s', 'msdb', [{ k: 's1', t: 'ночные задания', s: 'ok' }])]), { hl: 'create_date', ask: X.ask('Что станет с расчётом аналитика?', ['Пропадёт', 'Останется на месте', 'Переедет в Bank'], 'tempdb создаётся заново при каждом запуске, вместе со всем содержимым.') })]);
    }
    must(W.run('USE model; CREATE TABLE dbo.DbPassport (Owner nvarchar(50));')); must(W.run('ALTER DATABASE model SET RECOVERY SIMPLE;')); must(W.run('CREATE DATABASE Kassa;'));
    var tb = must(W.run("SELECT name FROM Kassa.sys.tables")).rows[0][0], rm = must(W.run("SELECT recovery_model_desc FROM sys.databases WHERE name = 'Kassa'")).rows[0][0], sn = 'CREATE DATABASE Kassa;', mod = X.box('m', 'model — образец', [{ k: 'm1', t: '📄 таблица ' + tb }, { k: 'm2', t: '⚙️ модель ' + rm }]), bank = X.box('b', 'Bank', [{ k: 'b1', t: '⚙️ модель FULL' }]);
    return done(sn, [X.f('Администратор положил в `model` таблицу-паспорт и поставил простую модель восстановления. Рабочая база `Bank` создана давно.', X.zones('z', [mod, bank])),
      X.f('**CREATE DATABASE** начинает с копии образца. Новая база получает всё, что лежало в `model`.', X.zones('z', [mod, bank, X.box('k', 'Kassa — новая', [{ k: 'k1', t: '📄 таблица ' + tb, s: 'ok', from: 'z/m1' }, { k: 'k2', t: '⚙️ модель ' + rm, s: 'ok', from: 'z/m2' }], 'hot')]), { hl: sn, ask: X.ask('Какая модель будет у Kassa?', ['SIMPLE, как у model', 'FULL, как у Bank'], 'Новая база копирует образец, а не соседей.') }),
      X.f('`Bank` не изменилась: образец действует только на базы, созданные **после** него.', X.zones('z', [mod, X.box('b', 'Bank', [{ k: 'b1', t: '⚙️ модель FULL', s: 'hot' }]), X.box('k', 'Kassa', [{ k: 'k1', t: '📄 таблица ' + tb }, { k: 'k2', t: '⚙️ модель ' + rm }])]))]);
  } };

  /* ==================== Урок 1: журнал и файл данных ==================== */
  L.m28l1 = { title: 'Сначала журнал, потом данные', params: { v: P('Что случится', [['Всё в порядке', 'ok'], ['Свет погас до COMMIT', 'before'], ['Свет погас после COMMIT', 'after'], ['Удалили .ldf', 'nolog']]) }, build: function (X) {
    var v = X.p.v, W = X.work(), sql = 'BEGIN TRANSACTION;\nUPDATE Accounts SET Balance = Balance - 1000\nWHERE AccountID = 101;\n' + (v === 'before' ? '-- здесь погас свет' : 'COMMIT;'), was = W.run('SELECT Balance FROM Accounts WHERE AccountID = 101').rows[0][0];
    must(W.run('UPDATE Accounts SET Balance = Balance - 1000 WHERE AccountID = 101')); var now = W.run('SELECT Balance FROM Accounts WHERE AccountID = 101').rows[0][0];
    function st(mem, log, dat, s) { s = s || {}; return X.zones('z', [X.box('mem', '🧠 Память', mem ? [{ k: 'p', t: 'счёт 101: ' + mem, s: s.mem || '' }] : [], s.mb), X.box('log', '📒 Bank_log.ldf', log.map(function (t, i) { return { k: 'l' + i, t: t, s: i === log.length - 1 ? s.log || '' : '' }; }), s.lb), X.box('dat', '💾 Bank.mdf', dat ? [{ k: 'd', t: 'счёт 101: ' + dat, s: s.dat || '' }] : [], s.db)]); }
    var chg = '101: ' + was + ' → ' + now, fr = [X.f('На счёте 101 лежит ' + was + '. Страница с ним прочитана с диска в **память**: сервер работает только с ней.', st(was, [], was), { hl: 'BEGIN TRANSACTION' }),
      X.f('Снимаем 1000. Меняется страница в памяти, а в **журнал** идёт запись «было — стало». Файл данных пока старый.', st(now, [chg], was, { mem: 'hot', log: 'hot' }), { hl: 'UPDATE Accounts SET Balance = Balance - 1000\nWHERE AccountID = 101', ask: X.ask('Где новый остаток появится раньше?', ['В журнале', 'В файле .mdf'], 'Правило сервера: сначала журнал, потом данные.') })];
    if (v === 'before') {
      fr.push(X.f('Погас свет. Память стёрлась. На диске остались журнал без отметки `COMMIT` и старый файл данных.', st(null, [chg], was, { mb: 'out', log: 'hot' }), { hl: '-- здесь погас свет' }));
      fr.push(X.f('При запуске сервер читает журнал: перевод **не подтверждён**, значит, его не было. На счёте снова ' + was + '.', st(was, [chg + ' — отменено'], was, { mem: 'ok', log: 'out', dat: 'ok' }), { ask: X.ask('Какой остаток увидит клиент утром?', [was, now, 'NULL'], 'Без COMMIT изменение отменяется.') }));
      return done(sql, fr);
    }
    fr.push(X.f('**COMMIT** записан в журнал, и только теперь касса получает ответ «готово». Файл данных всё ещё старый — это нормально.', st(now, [chg, 'COMMIT'], was, { log: 'ok' }), { hl: 'COMMIT;' }));
    if (v === 'ok') fr.push(X.f('Позже, в спокойную минуту, сервер запишет страницу из памяти в файл данных. Это **контрольная точка** (checkpoint).', st(now, [chg, 'COMMIT'], now, { dat: 'ok' }), { ask: X.ask('Когда касса получила ответ «готово»?', ['Когда COMMIT попал в журнал', 'Когда обновился .mdf'], 'Записать строку в журнал быстрее, чем искать место в большом файле.') }));
    else {
      fr.push(X.f(v === 'after' ? 'Погас свет, память стёрлась. В файле данных старый остаток, зато журнал помнит всё.' : 'Кто-то остановил сервер и удалил «лишний» журнал. В файле данных — старый остаток.', st(null, v === 'after' ? [chg, 'COMMIT'] : [], was, { mb: 'out', lb: v === 'after' ? 'ok' : 'out' })));
      fr.push(v === 'after' ? X.f('При запуске сервер повторяет подтверждённое по журналу. На счёте ' + now + ', деньги не потерялись.', st(now, [chg, 'COMMIT'], now, { mem: 'ok', dat: 'ok' }), { ask: X.ask('Какой остаток увидит клиент утром?', [now, was, 'Базу придётся восстанавливать'], 'COMMIT успел попасть в журнал — этого достаточно.') })
        : X.f('Повторить изменение неоткуда. Сервер видит, что база закрыта не по правилам, и может **не открыть** её. Остаётся резервная копия.', st(null, [], was, { lb: 'out', db: 'out' }), { ask: X.ask('Где искать пропавшие 1000?', ['В резервной копии журнала, если она есть', 'В tempdb', 'В model'], 'Изменение было только в памяти и в удалённом журнале.') }));
    }
    return done(sql, fr);
  } };

  /* ==================== Урок 2: рост файла ==================== */
  L.m28l2 = { title: 'Файл растёт, диск кончается', params: { v: P('Настройка', [['Рост 10%', 'pct'], ['Рост 512 МБ', 'mb'], ['Место с запасом', 'big'], ['AUTO_SHRINK', 'shr']]) }, build: function (X) {
    var v = X.p.v, W = X.work(), cmd = { pct: 'FILEGROWTH = 10%', mb: 'FILEGROWTH = 512MB', big: 'SIZE = 550GB', shr: 'FILEGROWTH = 10%' }[v];
    var sql = v === 'shr' ? 'ALTER DATABASE Cards\nSET AUTO_SHRINK ON;' : 'ALTER DATABASE Cards MODIFY FILE (\n  NAME = Cards_data,\n  ' + cmd + '\n);'; must(W.run("CREATE DATABASE Cards ON (NAME = Cards_data, FILENAME = 'D:\\SQL\\Data\\Cards.mdf', SIZE = 500GB, FILEGROWTH = 10%);")); if (v !== 'pct') must(W.run(sql));
    var q = must(W.run('SELECT size / 128 / 1024, CASE WHEN is_percent_growth = 1 THEN size / 128 / 1024 * growth / 100 ELSE growth / 128 END FROM Cards.sys.database_files WHERE file_id = 1')).rows[0], size = +q[0], step = +q[1];
    // диск 600 ГБ — 12 клеток по 50 ГБ: cells — [сколько клеток занято данными, сколько свободно внутри файла, новая порция]
    function disk(full, spare, fresh, bad) { return X.tape('d', '💽 Диск D: 600 ГБ, клетка — 50 ГБ', Array(12).join(' ').split(' ').map(function (_, i) { return i < full ? '▓' : i < full + spare ? '░' : i < full + spare + fresh ? (bad ? '✕' : '░') : '·'; }), function (i) { return { s: i < full ? 'ok' : i < full + spare ? 'hot' : i < full + spare + fresh ? (bad ? 'out' : 'hot') : 'dim' }; }); }
    var key = X.zones('k', [X.box('a', '▓ данные', [], 'ok'), X.box('b', '░ место внутри файла', [], 'hot'), X.box('c', '· свободный диск', [])]), hl = v === 'shr' ? 'AUTO_SHRINK ON' : cmd;
    if (v === 'pct') return done(sql, [X.f('Файл базы карт — ' + size + ' ГБ, и он полон. Рост стоит 10%.', [disk(10, 0, 0), key], { hl: hl }),
      X.f('Нужна одна новая строка, а сервер просит у диска сразу **' + step + ' ГБ**. Пока место выделяется, вставка может ждать.', [disk(10, 0, 1), key], { hl: hl, ask: X.ask('Сколько попросит файл в 500 ГБ с ростом 10%?', [step + ' ГБ', '10 ГБ', '64 МБ'], '10% считают от текущего размера.') }),
      X.f('Заполнилось и это. Теперь 10% — уже 55 ГБ, а на диске осталось 50. Прирост не удался, база перестала принимать строки.', [disk(11, 0, 1, true), key], { hl: hl, ask: X.ask('Хватит ли диска на следующий прирост?', ['Нет', 'Да'], 'Порция растёт вместе с файлом: 10% от 550 — это 55 ГБ.') })]);
    if (v === 'mb') return done(sql, [X.f('Тот же файл: ' + size + ' ГБ, места нет. Но порция роста теперь постоянная.', [disk(10, 0, 0), key], { hl: hl }),
      X.f('Сервер берёт **' + step + ' МБ** — на рисунке это сотая часть клетки. Пауза короткая, диск почти не заметил.', [disk(10, 0, 0), X.big('+' + step + ' МБ', 'ok'), key], { hl: hl }),
      X.f('До конца диска таких приростов около 200. Времени, чтобы увидеть тревогу и докупить место, достаточно.', [disk(11, 0, 0), key], { ask: X.ask('Чем постоянная порция лучше процентов?', ['Она не увеличивается вместе с базой', 'Она меньше занимает на диске', 'С ней файл не растёт'], 'Размер прироста известен заранее и через год будет таким же.') })]);
    if (v === 'big') return done(sql, [X.f('Администратор посчитал прирост за год и сделал файл сразу большим.', [disk(10, 0, 0), key], { hl: hl }),
      X.f('Файл — ' + size + ' ГБ, внутри есть пустое место. Новые строки ложатся в него **без пауз**.', [disk(10, 1, 0), key], { hl: hl, ask: X.ask('Сколько раз файл вырастет в рабочее время?', ['Ни разу, пока есть запас', 'При каждой вставке'], 'Рост нужен, только когда место внутри файла кончилось.') }),
      X.f('Автоматический рост остаётся включённым — на случай, если расчёт не сбудется. Это страховка, а не план.', [disk(11, 0, 0), key])]);
    return done(sql, [X.f('Из файла удалили старые операции, внутри появилось свободное место.', [disk(9, 1, 0), key], { hl: hl }),
      X.f('**AUTO_SHRINK** сам отрезает пустоту: переносит страницы из конца файла в начало. Индексы при этом перемешиваются.', [disk(9, 0, 0), key], { hl: hl }),
      X.f('Утром пришли новые операции. Места нет, и файл **снова растёт** — с паузой, в разгар работы.', [disk(9, 0, 1), key], { ask: X.ask('Что будет через неделю?', ['Сервер снова сожмёт и снова вырастит файл', 'Файл навсегда останется маленьким'], 'Сжатие и рост идут по кругу и каждый раз отнимают время.') }),
      X.f('Поэтому на рабочих базах параметр выключают, а место под рост держат заранее.', [disk(9, 1, 0), key], { sql: 'ALTER DATABASE Cards\nSET AUTO_SHRINK OFF;', hl: 'AUTO_SHRINK OFF' })]);
  } };

  /* ==================== Урок 3: память, RECONFIGURE, MAXDOP ==================== */
  L.m28l3 = { title: 'Кому сколько памяти и ядер', params: { v: P('Настройка', [['Память без предела', 'none'], ['Память 12 из 16 ГБ', 'lim'], ['Забыли RECONFIGURE', 'rec'], ['MAXDOP', 'dop']]) }, build: function (X) {
    var v = X.p.v, W = X.work(), nm = 'max server memory (MB)';
    must(W.run("EXEC sp_configure 'show advanced options', 1; RECONFIGURE;"));   // подготовка — в том же сеансе: состояние сервера живёт в нём
    function conf() { var r = must(W.run("SELECT name, value, value_in_use FROM sys.configurations WHERE name = '" + nm + "'")); return X.t('c', 'sys.configurations', r.cols, r.rows.map(function (c) { return { k: 'm', c: c }; })); }
    function mem(sqlGb, winGb, bad) { return X.tape('r', '🧠 Память сервера: 16 ГБ', Array(16).join(' ').split(' ').map(function (_, i) { return i < sqlGb ? 'S' : i < sqlGb + winGb ? 'W' : '·'; }), function (i) { return { s: i < sqlGb ? 'hot' : i < sqlGb + winGb ? (bad ? 'out' : 'ok') : 'dim' }; }); }
    if (v === 'rec') {
      var set = "EXEC sp_configure 'max server memory (MB)', 12288;", sr = set + '\nRECONFIGURE;', c0 = conf(); must(W.run(set)); var c1 = conf(); must(W.run('RECONFIGURE')); var c2 = conf();
      return done(sr, [X.f('У параметра два значения: **value** — что записано, **value_in_use** — что действует. Сейчас предела нет.', c0, { hl: set }),
        X.f('`sp_configure` поменяла только записанное. Сервер работает по-старому.', X.mark(c1, function () { return { s: 'hot', hc: [1] }; }), { hl: set, ask: X.ask('Сколько памяти может взять сервер сейчас?', ['Сколько захочет: значение ещё не включено', '12 ГБ'], 'Смотрите на value_in_use.') }),
        X.f('**RECONFIGURE** включил значение. Теперь столбцы совпадают, перезапуск не понадобился.', X.mark(c2, function () { return { s: 'ok', hc: [1, 2] }; }), { hl: 'RECONFIGURE' })]);
    }
    if (v === 'dop') {
      var cpu = must(W.run('SELECT cpu_count FROM sys.dm_os_sys_info')).rows[0][0], sd = "EXEC sp_configure 'max degree of parallelism', 4;\nRECONFIGURE;";
      var core = function (a) { return X.tape('p', '⚙️ Ядра процессора: ' + cpu, a.split(''), function (i, t) { return { s: t === 'О' ? 'hot' : t === 'К' ? 'ok' : 'dim' }; }); }, box = function (w) { return X.zones('z', [X.box('o', 'О — отчёт', [{ k: 'o1', t: 'считает год', s: 'hot' }]), X.box('k', 'К — кассы', [{ k: 'k1', t: 'чек 1', s: w }, { k: 'k2', t: 'чек 2', s: w }])]); };
      return done(sd, [X.f('MAXDOP = 0: запросу можно отдать все ядра. Бухгалтерия запускает годовой отчёт.', [core('········'), box('dim')]),
        X.f('Отчёт занял все ' + cpu + ' ядер. Кассам на их короткие запросы не осталось ничего, у окон очередь.', [core('ОООООООО'), box('out')], { ask: X.ask('Кому достанутся ядра?', ['Все — отчёту', 'Поровну всем'], 'Без предела тяжёлый запрос делится на столько потоков, сколько есть ядер.') }),
        X.f('Поставили предел: один запрос получает не больше четырёх ядер. Отчёт идёт дольше, зато кассы работают.', [core('ООООККК·'), box('ok')], { hl: "'max degree of parallelism', 4", ask: X.ask('Сколько ядер получит отчёт теперь?', ['4', '8', '1'], 'MAXDOP = 4 — предел для одного запроса.') })]);
    }
    if (v === 'none') return done('SELECT value_in_use\nFROM sys.configurations\nWHERE name = \'max server memory (MB)\';', [X.f('На сервере 16 ГБ памяти: **S** — SQL Server, **W** — Windows и её службы. Утро, памяти хватает всем.', [mem(5, 3), conf()], { hl: 'value_in_use' }),
      X.f('Отчёты читают таблицы, прочитанные страницы остаются в памяти. SQL Server занимает всё, что свободно, — так и задумано.', [mem(13, 3)]),
      X.f('Предела нет, и для Windows осталось мало. Запустился антивирус — страницы памяти уходят на диск, медленно работает **всё**.', [mem(14, 2, true)], { ask: X.ask('Почему сервер занял почти всю память?', ['Ему не поставили предел', 'В нём утечка памяти', 'Мало таблиц'], 'SQL Server берёт столько, сколько разрешили. Не разрешили ничего определённого — берёт всё.') })]);
    var sl = "EXEC sp_configure 'max server memory (MB)', 12288;\nRECONFIGURE;"; must(W.run(sl));
    return done(sl, [X.f('Три четверти от 16 ГБ — 12 ГБ, то есть 12 288 МБ. Столько разрешим серверу.', [mem(5, 3), conf()], { hl: "'max server memory (MB)', 12288" }),
      X.f('Отчёты заполнили память, но дальше 12 ГБ сервер не идёт: старые страницы уступают место новым.', [mem(12, 3)], { ask: X.ask('Что сделает сервер, когда дойдёт до предела?', ['Выбросит давно не нужные страницы', 'Остановится', 'Займёт память Windows'], 'Страницу всегда можно прочитать с диска ещё раз.') }),
      X.f('Windows, антивирус и копирование файлов получили свои 4 ГБ. Теперь смотрят, сколько остаётся свободным, и подправляют.', [mem(12, 4)])]);
  } };
})(typeof window !== 'undefined' ? window : globalThis);
