/* Анимации модуля 30: резервные копии и восстановление. Базу по-настоящему копирует, портит и возвращает движок (X.work),
   здесь — порядок показа. Формат кадров — в начале js/app/scenekit.js. Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick;
  function done(sql, frames) { return { sql: sql, plain: true, frames: frames }; }
  function chips(list, s) { return list.map(function (x) { return typeof x === 'string' ? { k: x, t: x, s: s || '' } : x; }); }

  /* ==================== Модуль: тетрадь и сейф ==================== */
  M.m30 = { title: 'Кассовая тетрадь и сейф', params: { v: P('Что в сейфе', [['Ксерокс раз в сутки', 'full'], ['Ксерокс и чеки', 'log'], ['Копия в том же ящике', 'same'], ['Ничего', 'none']]) }, build: function (X) {
    var v = X.p.v, ops = [['o1', '09:10 Асанов +500'], ['o2', '10:30 Ким −200'], ['o3', '12:45 Исаева +900'], ['o4', '14:15 Орозов +100']];
    var sql = { none: '-- копий нет', full: "BACKUP DATABASE Bank\nTO DISK = N'\\\\nas\\backup\\Bank.bak';", log: "BACKUP DATABASE Bank\nTO DISK = N'\\\\nas\\backup\\Bank.bak';\n\nBACKUP LOG Bank\nTO DISK = N'\\\\nas\\backup\\Bank.trn';", same: "BACKUP DATABASE Bank\nTO DISK = N'D:\\Data\\Bank.bak';\n-- база лежит там же: D:\\Data\\Bank.mdf" }[v];
    function book(list, s, is) { return X.box('b', '📒 Тетрадь — база', list.map(function (x) { return { k: x[0], t: x[1], s: is || '', from: x[2] }; }), s); }
    function safe(list, s, is) { return X.box('s', v === 'same' ? '🗄 Тот же ящик' : '🔒 Сейф — копии', list.map(function (x) { return { k: x[0], t: x[1], s: is || '', from: x[2] }; }), s); }
    var night = ['n', 'Всё до полуночи'], all = [night].concat(ops), copy = v === 'none' ? [] : [['cn', '📄 Всё до полуночи', 'z/n']];
    var fr = [X.f('В тетрадь записывают каждую операцию кассы. Это наша **база**. Рядом — ' + (v === 'same' ? 'место, куда решили складывать копии.' : 'сейф для копий.'), X.zones('z', [book([night]), safe([])]))];
    fr.push(X.f(v === 'none' ? '«Копии сделаем, когда будет время». Рабочий день начался.' : v === 'same' ? 'Ночью тетрадь отксерили. Копию положили **в тот же ящик**: так ближе.' : 'Ночью тетрадь отксерили и убрали в сейф. Это **полная копия**.', X.zones('z', [book([night]), safe(copy)]), v === 'none' ? null : { hl: 'BACKUP DATABASE Bank' }));
    var logs = v === 'log' ? [['c1', '🧾 чеки до 11:00', 'z/o2'], ['c2', '🧾 чеки до 14:00', 'z/o3']] : [];
    fr.push(X.f(v === 'log' ? 'Днём записей прибавилось. Каждые три часа чеки складывают в сейф: это **копии журнала**.' : 'Днём в тетради прибавилось четыре записи. В сейф их никто не относил.', X.zones('z', [book(all), safe(copy.concat(logs))]), v === 'log' ? { hl: 'BACKUP LOG Bank' } : null));
    fr.push(X.f(v === 'same' ? '14:20. Пожар в шкафу. Сгорел ящик — и тетрадь, и копия вместе с ней.' : '14:20. На тетрадь вылили кофе, ни одной страницы не прочитать. Сейф цел.', X.zones('z', [book(all, 'out', 'out'), safe(copy.concat(logs), v === 'same' ? 'out' : '', v === 'same' ? 'out' : '')])));
    var ask = { none: X.ask('Что удастся вернуть?', ['Ничего', 'Вчерашние записи', 'Всё'], 'Сейф пуст, восстанавливать не из чего.'), same: X.ask('Что удастся вернуть?', ['Ничего', 'Всё до полуночи', 'Всё'], 'Копия погибла вместе с базой.'), full: X.ask('Сколько сегодняшних записей вернётся?', ['Ни одной', 'Четыре', 'Три'], 'Копия сделана в полночь, про сегодня в ней ничего нет.'), log: X.ask('Какая запись потеряется?', ['14:15 Орозов', 'Все сегодняшние', 'Никакая'], 'Последние чеки убрали в сейф в 14:00.') }[v];
    if (v === 'none' || v === 'same') fr.push(X.f(v === 'none' ? 'Новая тетрадь пуста. Базу наполняют заново — по бумагам и по памяти, если получится.' : 'Копия рядом с базой защищает от ошибки человека, но не от беды с диском. Одна копия должна лежать **в другом месте**.', X.zones('z', [book([], 'out'), safe([])]), { ask: ask }));
    else fr.push(X.f(v === 'full' ? 'Вернулось всё до полуночи. Сегодняшний день пропал: столько и теряют, копируя раз в сутки.' : 'По ксерокопии и чекам тетрадь собрали почти до минуты. Пропала одна запись — после 14:00.', X.zones('z', [book([['n', 'Всё до полуночи', 'z/cn']].concat(v === 'log' ? [['o1', ops[0][1], 'z/c1'], ['o2', ops[1][1], 'z/c1'], ['o3', ops[2][1], 'z/c2']] : []), 'ok'), safe(copy.concat(logs)), X.box('l', 'Потеряно', (v === 'full' ? ops : [ops[3]]).map(function (x) { return { k: 'l' + x[0], t: x[1], s: 'out', from: 'z/' + x[0] }; }), 'out')]), { ask: ask }));
    return done(sql, fr);
  } };

  /* ==================== Урок 1: что попадает в каждую копию ==================== */
  L.m30l1 = { title: 'Что попадает в каждую копию', params: { v: P('Вид копии', [['Разностная', 'diff'], ['Журнал', 'log'], ['Полная', 'full'], ['Модель SIMPLE', 'simple']]) }, build: function (X) {
    var v = X.p.v, CH = [['a', 'А', 4], ['b', 'Б', 9], ['c', 'В', 15], ['d', 'Г', 21.5]];
    function axis(spans, hot, crash) { return { type: 'axis', id: 'x', name: 'Сутки. Точки — изменения в базе', min: 0, max: 24, ticks: [[0, '00:00'], [12, '12:00'], [20, '20:00']].concat(crash ? [[23, '23:00']] : []), spans: spans || [], pts: CH.map(function (c) { return { k: c[0], x: c[2], t: c[1], s: hot && hot.indexOf(c[0]) >= 0 ? 'ok' : crash && c[0] === 'd' ? 'out' : '' }; }) }; }
    function file(k, name, list, s) { return X.box(k, name, list.map(function (c) { return c === 'база' ? { k: k + '0', t: 'вся база' } : { k: k + c, t: CH.filter(function (q) { return q[0] === c; })[0][1], from: 'x/' + c }; }), s); }
    var full = file('f0', '00:00 полная', ['база']), Z = function (l) { return X.zones('z', l); };
    var fr = [X.f('В полночь сделали полную копию. За день базу изменили четыре раза: А, Б, В и Г.', [axis(), Z([full])], { hl: 'BACKUP DATABASE Bank' })], S0 = "BACKUP DATABASE Bank TO DISK = N'full.bak';\n\n";
    if (v === 'diff') return done(S0 + "BACKUP DATABASE Bank TO DISK = N'diff.bak'\nWITH DIFFERENTIAL;", fr.concat([
      X.f('В 12:00 — **разностная**: всё, что изменилось после полной. Это А и Б.', [axis([{ k: 's', a: 0, b: 12, t: 'после полной', s: 'ok' }], ['a', 'b']), Z([full, file('f1', '12:00 разностная', ['a', 'b'], 'ok')])], { hl: 'WITH DIFFERENTIAL' }),
      X.f('В 20:00 — ещё одна. Отсчёт **снова от полной**, поэтому А и Б попали и в неё.', [axis([{ k: 's', a: 0, b: 20, t: 'снова от полной', s: 'ok' }], ['a', 'b', 'c']), Z([full, file('f1', '12:00 разностная', ['a', 'b']), file('f2', '20:00 разностная', ['a', 'b', 'c'], 'ok')])], { hl: 'WITH DIFFERENTIAL', ask: X.ask('Что окажется во второй разностной?', ['А, Б и В', 'Только В', 'Вся база'], 'Разностные копии всегда считаются от последней полной.') }),
      X.f('Авария в 23:00. Нужны два файла: полная и **последняя** разностная. Первая разностная уже не нужна. Изменение Г потеряно.', [axis([], ['a', 'b', 'c'], true), Z([X.box('f0', full.t, full.items, 'ok'), file('f1', '12:00 разностная', ['a', 'b'], 'out'), file('f2', '20:00 разностная', ['a', 'b', 'c'], 'ok')])], { ask: X.ask('Сколько файлов понадобится?', ['Два', 'Три', 'Один'], 'Полная и последняя разностная.') })]));
    if (v === 'log') return done(S0 + "BACKUP LOG Bank TO DISK = N'log.trn';", fr.concat([
      X.f('В 12:00 — **копия журнала**: записи с прошлой копии. Это А и Б. Скопированное место в журнале освободилось.', [axis([{ k: 's', a: 0, b: 12, t: 'журнал 1', s: 'ok' }], ['a', 'b']), Z([full, file('f1', '12:00 журнал', ['a', 'b'], 'ok')])], { hl: 'BACKUP LOG Bank' }),
      X.f('В 20:00 — следующая. Отсчёт идёт **от предыдущей копии журнала**, поэтому внутри только В.', [axis([{ k: 's', a: 12, b: 20, t: 'журнал 2', s: 'ok' }], ['c']), Z([full, file('f1', '12:00 журнал', ['a', 'b']), file('f2', '20:00 журнал', ['c'], 'ok')])], { hl: 'BACKUP LOG Bank', ask: X.ask('Что окажется во второй копии журнала?', ['Только В', 'А, Б и В', 'Вся база'], 'Каждая копия журнала начинается там, где закончилась прошлая.') }),
      X.f('Авария в 23:00. Нужны **все** файлы подряд. Потеряется журнал за 12:00 — бесполезен станет и тот, что за 20:00.', [axis([], ['a', 'b', 'c'], true), Z([X.box('f0', full.t, full.items, 'ok'), file('f1', '12:00 журнал', ['a', 'b'], 'ok'), file('f2', '20:00 журнал', ['c'], 'ok')])], { ask: X.ask('Какие файлы понадобятся?', ['Все три', 'Полная и последний журнал', 'Только журналы'], 'Журналы — звенья цепочки, пропускать нельзя.') })]));
    if (v === 'full') return done(S0 + "BACKUP DATABASE Bank TO DISK = N'full2.bak';", fr.concat([
      X.f('В 12:00 — ещё одна **полная**. В ней вся база заново, вместе с А и Б.', [axis([], ['a', 'b']), Z([full, file('f1', '12:00 полная', ['база', 'a', 'b'], 'ok')])], { hl: "N'full2.bak'" }),
      X.f('В 20:00 — третья. Каждый раз сервер читает и пишет **всё**. База в 500 ГБ — это часы работы дисков.', [axis([], ['a', 'b', 'c']), Z([full, file('f1', '12:00 полная', ['база', 'a', 'b']), file('f2', '20:00 полная', ['база', 'a', 'b', 'c'], 'ok')])], { ask: X.ask('Почему не делать полную копию каждый час?', ['Она долгая и занимает много места', 'Сервер запрещает чаще раза в сутки', 'Она стирает журнал'], 'Запрета нет, но на большой базе копия просто не успеет закончиться.') }),
      X.f('Зато восстановление самое простое: одного файла достаточно. Поэтому полную делают реже, а промежутки закрывают журналом.', [axis([], ['a', 'b', 'c'], true), Z([X.box('f0', full.t, full.items, 'dim'), file('f1', '12:00 полная', ['база', 'a', 'b'], 'dim'), file('f2', '20:00 полная', ['база', 'a', 'b', 'c'], 'ok')])])]));
    var W = X.work(), e; W.run('ALTER DATABASE Demo SET RECOVERY SIMPLE'); W.run("BACKUP DATABASE Demo TO DISK = N'C:\\SQL\\Backup\\d.bak'"); e = W.run("BACKUP LOG Demo TO DISK = N'C:\\SQL\\Backup\\d.trn'").err;
    function ldf(list, s) { return X.box('j', 'Журнал (.ldf)', list.map(function (c) { return { k: 'j' + c, t: CH.filter(function (q) { return q[0] === c; })[0][1], from: 'x/' + c }; }), s); }
    return done("ALTER DATABASE Bank SET RECOVERY SIMPLE;\nBACKUP DATABASE Bank TO DISK = N'full.bak';\n\nBACKUP LOG Bank TO DISK = N'log.trn';", [
      X.f('Модель **SIMPLE**. В полночь сделали полную копию, потом базу изменили: А и Б записаны в журнал.', [axis(), Z([full, ldf(['a', 'b'])])], { hl: 'SET RECOVERY SIMPLE' }),
      X.f('Изменения дошли до файла данных — и сервер **сам затёр** записи: в этой модели они больше не нужны.', [axis(), Z([full, ldf([], 'out')])], { hl: 'SET RECOVERY SIMPLE' }),
      X.f('Копировать нечего: `BACKUP LOG` заканчивается ошибкой ' + e.number + '.', [axis(), Z([full, ldf([], 'out')]), X.big('Ошибка ' + e.number + ': модель SIMPLE', 'out')], { hl: 'BACKUP LOG Bank', ask: X.ask('Что ответит сервер на BACKUP LOG?', ['Ошибка: в SIMPLE это запрещено', 'Сделает пустой файл', 'Сделает обычную копию журнала'], 'Журнала с начала дня уже нет.') }),
      X.f('Авария в 23:00. Вернуть можно только полночь: А, Б, В и Г потеряны. Для тестовой базы это нормально, для платежей — нет.', [{ type: 'axis', id: 'x', name: 'Сутки. Точки — изменения в базе', min: 0, max: 24, ticks: [[0, '00:00'], [23, '23:00']], spans: [{ k: 's', a: 0, b: 23, t: 'потеряно', s: 'out' }], pts: CH.map(function (c) { return { k: c[0], x: c[2], t: c[1], s: 'out' }; }) }, Z([X.box('f0', full.t, full.items, 'ok')])], { ask: X.ask('На какой момент можно вернуться?', ['Только на 00:00', 'На 23:00', 'На любой'], 'Есть одна полная копия и ни одной копии журнала.') })]);
  } };

  /* ==================== Урок 2: сборка базы ==================== */
  L.m30l2 = { title: 'Сборка базы из файлов', db: { Accs: { cols: 'AccountID int, Owner text, Balance int', pk: 'AccountID', rows: [[101, 'Асанов', 5000], [102, 'Петрова', 1200], [103, 'Ким', 800]] } },
    params: { v: P('Что делаем', [['Все копии подряд', 'chain'], ['Остановиться на 14:19', 'stop'], ['Забыли NORECOVERY', 'forgot'], ['Пропустили файл', 'gap']]) }, build: function (X) {
      var v = X.p.v, D = 'C:\\SQL\\Backup\\', F = { full: ['09:00 полная', 'full.bak'], l1: ['12:00 журнал', 'log1.trn'], l2: ['14:00 журнал', 'log2.trn'], tail: ['14:30 хвост', 'tail.trn'] };
      // Рабочий день в базе Demo: копии и правки между ними. Возвращает сеанс, в котором всё это уже случилось
      function day() {
        var W = X.work(); W.stop = null;
        ['KILL 58', 'KILL 61', 'KILL 63', 'USE master', "BACKUP DATABASE Demo TO DISK = N'" + D + "full.bak'", "WAITFOR TIME '11:00'", 'UPDATE Demo.dbo.Accs SET Balance = 7000 WHERE AccountID = 101', "WAITFOR TIME '12:00'", "BACKUP LOG Demo TO DISK = N'" + D + "log1.trn'",
          "WAITFOR TIME '13:00'", 'UPDATE Demo.dbo.Accs SET Balance = 1500 WHERE AccountID = 102', "WAITFOR TIME '14:00'", "BACKUP LOG Demo TO DISK = N'" + D + "log2.trn'", "WAITFOR TIME '14:10'", 'UPDATE Demo.dbo.Accs SET Balance = 900 WHERE AccountID = 103', "WAITFOR TIME '14:20'", 'UPDATE Demo.dbo.Accs SET Balance = 0', "WAITFOR TIME '14:30'", "BACKUP LOG Demo TO DISK = N'" + D + "tail.trn' WITH NORECOVERY"].forEach(function (q) { var r = W.run(q); if (r.err && !/^KILL/.test(q)) throw new Error(q + ': ' + r.text); });
        return W;
      }
      function cmd(k, how) { return 'RESTORE ' + (k === 'full' ? 'DATABASE' : 'LOG') + " Demo FROM DISK = N'" + D + F[k][1] + "' WITH " + how; }
      // Что внутри базы после этих команд: собираем её отдельно и открываем
      function rows(list, f) { var W = day(), r; list.forEach(function (c) { W.run(c); }); W.run('RESTORE DATABASE Demo WITH RECOVERY'); r = W.table('Demo.dbo.Accs'); return X.t('Accs', f.name, r.cols, r.rows.map(function (c) { return Object.assign({ k: c[0], c: c }, f.row ? f.row(c) : {}); }), f.note ? { note: f.note } : null); }
      function files(used, now, bad) { return X.zones('z', [X.box('f', 'Файлы', Object.keys(F).filter(function (k) { return v === 'stop' || k !== 'tail'; }).map(function (k) { return { k: k, t: F[k][0] + (k === bad ? v === 'gap' ? ' — потерян' : ' — не подошёл' : ''), s: k === bad ? 'out' : k === now ? 'hot' : used.indexOf(k) >= 0 ? 'ok' : '' }; }))]); }
      var stop = "CONVERT(char(8), GETDATE(), 112) + ' 14:19'", NR = 'NORECOVERY', sql, fr, closed = { name: 'Accs — база закрыта', note: 'состояние RESTORING: войти нельзя' };
      function hot(i, val) { return function (c) { return c[0] === i ? { s: 'ok', hc: [2], tag: val } : {}; }; }
      if (v === 'forgot') {
        sql = "RESTORE DATABASE Demo FROM DISK = N'full.bak'\nWITH REPLACE;\n\nRESTORE LOG Demo FROM DISK = N'log1.trn';"; var W1 = day(); W1.run(cmd('full', 'REPLACE')); var e1 = W1.run(cmd('l1', 'RECOVERY')).errs[0];
        return done(sql, [X.f('Есть полная копия и журналы. Полную восстанавливают первой.', [files([], 'full')], { hl: 'RESTORE DATABASE Demo' }),
          X.f('Слова `NORECOVERY` нет, а по умолчанию действует **RECOVERY**: «это всё, открывай». База открылась на 09:00.', [files(['full']), rows([cmd('full', NR)], { name: 'Accs — база открыта' })], { hl: 'WITH REPLACE' }),
          X.f('Теперь журнал не применить: ошибка ' + e1.number + '. Открытая база живёт своей жизнью, старые записи к ней не приклеить.', [files(['full'], null, 'l1'), X.big('Ошибка ' + e1.number + ': нет файлов, готовых к накату', 'out')], { hl: 'RESTORE LOG Demo', ask: X.ask('Применится ли журнал?', ['Нет, база уже открыта', 'Да, если поспешить', 'Да, но только наполовину'], 'К открытой базе копии журнала не добавляют.') }),
          X.f('Выход один — начать с полной копии заново, теперь с `NORECOVERY`. Последним отдельным шагом базу открывают.', [files([], 'full')], { sql: "RESTORE DATABASE Demo FROM DISK = N'full.bak'\nWITH NORECOVERY, REPLACE;\n\nRESTORE LOG Demo FROM DISK = N'log1.trn'\nWITH NORECOVERY;\n\nRESTORE DATABASE Demo WITH RECOVERY;", hl: 'WITH NORECOVERY, REPLACE' })]);
      }
      if (v === 'gap') {
        sql = "RESTORE DATABASE Demo FROM DISK = N'full.bak'\nWITH NORECOVERY;\n\nRESTORE LOG Demo FROM DISK = N'log2.trn'\nWITH NORECOVERY;"; var W2 = day(); W2.run(cmd('full', NR)); var e2 = W2.run(cmd('l2', NR)).errs[0];
        return done(sql, [X.f('Файл журнала за 12:00 потеряли. Остались полная копия и журнал за 14:00.', [files([], null, 'l1')], { hl: "N'log2.trn'" }),
          X.f('Полная применилась: в базе то, что было в 09:00. Она ждёт следующий файл.', [files(['full'], null, 'l1'), rows([cmd('full', NR)], closed)], { hl: 'RESTORE DATABASE Demo' }),
          X.f('Журнал за 14:00 начинается с 12:00, а база остановилась на 09:00. Между ними дыра — ошибка ' + e2.number + ': «слишком поздно».', [files(['full'], 'l2', 'l1'), X.big('Ошибка ' + e2.number + ': пропущено звено', 'out')], { hl: "N'log2.trn'", ask: X.ask('Можно ли перескочить через потерянный журнал?', ['Нельзя', 'Можно, пропадут только правки до 12:00'], 'Журнал — список правок подряд. Без середины сервер не знает, к чему применять остальное.') }),
          X.f('Дальше 09:00 не уйти. Спасла бы разностная копия, сделанная после 12:00: она заменяет все журналы до неё.', [files(['full'], null, 'l1'), rows([cmd('full', NR)], { name: 'Accs — открыли как есть', note: 'всё после 09:00 потеряно' })], { sql: 'RESTORE DATABASE Demo WITH RECOVERY;', hl: 'WITH RECOVERY' })]);
      }
      var list = [cmd('full', NR), cmd('l1', NR), cmd('l2', NR)], s0 = "RESTORE DATABASE Demo FROM DISK = N'full.bak'\nWITH NORECOVERY;\nRESTORE LOG Demo FROM DISK = N'log1.trn'\nWITH NORECOVERY;\nRESTORE LOG Demo FROM DISK = N'log2.trn'\nWITH NORECOVERY;\n";
      sql = v === 'chain' ? s0 + 'RESTORE DATABASE Demo WITH RECOVERY;' : s0 + "RESTORE LOG Demo FROM DISK = N'tail.trn'\nWITH STOPAT = '20261102 14:19', RECOVERY;";
      fr = [X.f(v === 'stop' ? 'В 14:20 всем счетам записали ноль. Хвост журнала сохранён. Собираем базу по порядку, начиная с полной копии.' : 'База погибла. Осталась полная копия и два журнала. Собираем от старого к новому.', files([], null)),
        X.f('**Полная** копия: база такая, какой была в 09:00. `NORECOVERY` — «не открывай, будет ещё».', [files(['full'], 'full'), rows(list.slice(0, 1), closed)], { hl: "N'full.bak'\nWITH NORECOVERY" }),
        X.f('Журнал за 12:00 повторил правку Асанова. База по-прежнему закрыта.', [files(['full'], 'l1'), rows(list.slice(0, 2), Object.assign({ row: hot('101', '5000 → 7000') }, closed))], { hl: "N'log1.trn'" }),
        X.f('Журнал за 14:00 повторил правку Петровой.', [files(['full', 'l1'], 'l2'), rows(list, Object.assign({ row: hot('102', '1200 → 1500') }, closed))], { hl: "N'log2.trn'" })];
      if (v === 'chain') fr.push(X.f('**RECOVERY** — «это всё». База открылась на 14:00: сюда успел последний журнал.', [files(['full', 'l1', 'l2']), rows(list, { name: 'Accs — база открыта' })], { hl: 'WITH RECOVERY', ask: X.ask('Когда люди смогут войти в базу?', ['После команды WITH RECOVERY', 'После каждой команды', 'Сразу после полной копии'], 'Пока стоит NORECOVERY, база в состоянии RESTORING.') }));
      else fr.push(X.f('В хвосте и полезная правка в 14:10, и ошибка в 14:20. **STOPAT** остановил накат в 14:19: Ким получил свои 900, нулей нет.', [files(['full', 'l1', 'l2'], 'tail'), rows(list.concat("DECLARE @t datetime = " + stop + '; ' + cmd('tail', 'STOPAT = @t, RECOVERY')), { name: 'Accs — база открыта', row: hot('103', '800 → 900') })], { hl: "WITH STOPAT = '20261102 14:19', RECOVERY", ask: X.ask('Какими станут остатки, если применить хвост без STOPAT?', ['Все нули', 'Как в 14:19', 'Как в 09:00'], 'Хвост честно повторит и ошибку: UPDATE в 14:20 тоже записан в журнал.') }));
      return done(sql, fr);
    } };

  /* ==================== Урок 3: сколько потеряем ==================== */
  L.m30l3 = { title: 'Сколько потеряем', params: { v: P('План', [['Копия раз в сутки', 'day'], ['Журнал каждый час', 'hour'], ['Журнал каждые 10 минут', 'min'], ['Правило 3-2-1', 'rule']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'rule') {
      var place = [['d', '💽 Диск сервера', 'база'], ['n', '🗄 Хранилище в здании', 'копия 1'], ['c', '☁ Другое место', 'копия 2']];
      var show = function (bad) { return X.zones('z', place.map(function (p) { var b = bad.indexOf(p[0]) >= 0; return X.box(p[0], p[1], [{ k: p[0] + 'i', t: p[2], s: b ? 'out' : 'ok' }], b ? 'out' : ''); })); };
      return done("BACKUP DATABASE Bank TO DISK = N'\\\\nas\\backup\\Bank.bak'\nWITH INIT, CHECKSUM;\n-- и ночью — перенос копии в другое место", [
        X.f('**3** экземпляра данных, **2** разных носителя, **1** — в другом месте. Проверим правило бедами.', show([]), { hl: "N'\\\\nas\\backup\\Bank.bak'" }),
        X.f('Сгорел диск сервера. Берём копию из хранилища — это рядом и быстро.', show(['d']), { ask: X.ask('Сгорел диск сервера. Что осталось?', ['Обе копии', 'Только дальняя', 'Ничего'], 'Копии лежат на других устройствах.') }),
        X.f('Вирус зашифровал всё, куда дотянулся по сети: и сервер, и хранилище. Выручает копия, до которой у сервера нет доступа.', show(['d', 'n']), { ask: X.ask('Почему хранилище не спасло?', ['Сервер может в него писать, значит, может и вирус', 'Вирус стирает только большие файлы'], 'Права у вируса те же, что у учётной записи, под которой он запущен.') }),
        X.f('Пожар в здании — то же самое: спасает только другое место. Без третьей копии банк начинал бы с чистого листа.', show(['d', 'n']))]);
    }
    var mins = { day: 1060, hour: 40, min: 10 }[v], from = { day: 0, hour: 14, min: 17 }[v], to = { day: 24, hour: 19, min: 18 }[v], last = { day: 0, hour: 17, min: 17.5 }[v], crash = 17 + 40 / 60;
    var tick = { day: [[0, '00:00']], hour: [[14, '14:00'], [15, '15:00'], [16, '16:00'], [17, '17:00']], min: [[17, '17:00'], [17 + 1 / 6, '17:10'], [17 + 2 / 6, '17:20'], [17.5, '17:30']] }[v];
    var lost = X.val("DATEDIFF(minute, '" + { day: '00:00', hour: '17:00', min: '17:30' }[v] + "', '17:40')"); if (+lost !== mins) throw new Error('минуты: ' + lost);
    var text = { day: '17 часов 40 минут', hour: '40 минут', min: '10 минут' }[v], sql = v === 'day' ? "-- 00:00, раз в сутки\nBACKUP DATABASE Bank TO DISK = N'full.bak';" : "-- 00:00, раз в сутки\nBACKUP DATABASE Bank TO DISK = N'full.bak';\n\n-- каждые 4 часа\nBACKUP DATABASE Bank TO DISK = N'diff.bak'\nWITH DIFFERENTIAL;\n\n-- каждые " + (v === 'hour' ? '60' : '10') + " минут\nBACKUP LOG Bank TO DISK = N'log.trn';";
    function axis(spans, pts) { return { type: 'axis', id: 'x', name: v === 'day' ? 'Сутки' : v === 'hour' ? 'С 14:00 до 19:00. Отметки — копии' : 'С 17:00 до 18:00. Отметки — копии', min: from, max: to, ticks: tick, spans: spans, pts: pts }; }
    var boom = { k: 'boom', x: crash, t: '💥 17:40', s: 'out' }, fr = [X.f(v === 'day' ? 'План: полная копия каждую ночь, больше ничего.' : 'План: ночью полная, каждые 4 часа разностная, а журнал — каждые ' + (v === 'hour' ? '60' : '10') + ' минут. Смотрим на последние копии.', axis([], []), { hl: v === 'day' ? 'BACKUP DATABASE Bank' : 'BACKUP LOG Bank' }),
      X.f('17:40. Сервер погиб вместе с журналом. Вернуться можно к последней копии, которая уже лежит в другом месте.', axis([], [boom]))];
    fr.push(X.f('Потеряно: **' + text + '** работы. Больше промежутка между копиями не потеряешь — это и есть **RPO** плана.', axis([{ k: 's', a: last, b: crash, t: 'потеряно', s: 'out' }], [boom]), { ask: X.ask('Сколько работы пропадёт?', [text].concat(['17 часов 40 минут', '40 минут', '10 минут'].filter(function (t) { return t !== text; })), 'Считаем от последней копии до аварии.') }));
    if (v === 'day') fr.push(X.f('Зато файл один, собирать нечего. Время подъёма — **RTO** — зависит только от размера базы и скорости дисков.', X.zones('z', [X.box('f', 'Файлы для сборки', [{ k: 'f1', t: '00:00 полная', s: 'ok' }], '', '1')])));
    else {
      var n = v === 'hour' ? 17 : 105, m = v === 'hour' ? 1 : 9;
      fr.push(X.f('Без разностной пришлось бы применить полную и ' + n + ' журналов. С разностной от 16:00 файлов ' + (m + 2) + ': **RTO** становится меньше.', X.zones('z', [X.box('a', 'Без разностной', [{ k: 'a1', t: '00:00 полная' }, { k: 'a2', t: 'журналы: ' + n }], 'out', String(n + 1)), X.box('b', 'С разностной', [{ k: 'b1', t: '00:00 полная', s: 'ok' }, { k: 'b2', t: '16:00 разностная', s: 'ok' }, { k: 'b3', t: 'журналы: ' + m, s: 'ok' }], 'ok', String(m + 2))]), { hl: 'WITH DIFFERENTIAL', ask: X.ask('Зачем в плане разностные копии, если журнал и так всё хранит?', ['Чтобы применять меньше файлов', 'Чтобы меньше терять', 'Чтобы журнал не рос'], 'Потери определяет журнал, а разностная сокращает сборку.') }));
    }
    return done(sql, fr);
  } };
})(typeof window !== 'undefined' ? window : globalThis);
