/* Анимации модуля 21: программирование на T-SQL (переменные, IF, WHILE, TRY … CATCH, курсор, динамический SQL).
   Формат кадров — в начале js/app/scenekit.js. Состояния таблиц и значения переменных считает движок (X.run, X.work).
   Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick;
  // таблица «Память скрипта»: [[имя, значение, изменилось ли]]
  function memory(X, list) { return X.t('mem', 'Память скрипта', ['Переменная', 'Значение'], list.map(function (v) { return { k: v[0], c: [v[0], X_show(v[1])], hc: v[2] ? [1] : null, s: v[2] ? 'hot' : '' }; })); }
  function X_show(v) { return v === null || v === undefined ? 'NULL' : String(v); }

  /* ==================== МОДУЛЬ ==================== */
  M.m21 = { title: 'Помощник с инструкцией', params: { v: P('Чему учим', [['Повторять: WHILE', 'while'], ['Выбирать: IF', 'if'], ['План Б: TRY', 'try']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'if') return { sql: "IF @Soil = N'сухая'\n    -- полить\nELSE\n    -- пропустить", plain: true, frames: X.walk([['q', 'Подоконник'], ['y', 'Полить', 'ok'], ['n', 'Пропустить', 'out']], X.items([['🌵 сухая', 1], ['🌹 влажная', 0], ['🌿 сухая', 1], ['🌸 влажная', 0]]), function (x) {
      return x.v ? ['y', 'Земля сухая — условие верно. Выполняется команда под **IF**.', "IF @Soil = N'сухая'"] : ['n', 'Земля влажная — условие неверно. Выполняется команда под **ELSE**.', 'ELSE'];
    }, { start: 'Вы уезжаете и оставляете записку: «Если земля сухая — полить, иначе — пропустить». Помощник смотрит на каждый горшок.', askAt: 1, ask: X.ask('У розы земля влажная. Что сделает помощник?', ['Пропустит', 'Польёт', 'Ничего не поймёт'], 'Условие неверно, значит работает ELSE.'), end: 'Для каждого горшка выполнилась **одна** ветка. Думать за помощника больше не нужно: решение записано в инструкции.' }) };
    if (v === 'try') {
      var step = ['📋 взять лейку', '🚰 набрать воды', '🌹 полить цветы', '🧹 убрать лейку'];
      var z = function (done, bad, plan) { return X.zones('z', [X.box('t', 'План А — TRY', step.map(function (t, i) { return { k: 's' + i, t: (bad && i > done ? '✕ ' : '') + t }; }).filter(function (x, i) { return i >= done && !(bad && i === done); })), X.box('d', 'Сделано', step.slice(0, done).map(function (t, i) { return { k: 's' + i, t: t, s: 'ok' }; }), 'ok'), X.box('c', 'План Б — CATCH', (bad ? [{ k: 's' + done, t: '✕ ' + step[done], s: 'out' }] : []).concat(plan ? [{ k: 'p', t: '📞 позвонить хозяину', s: 'hot' }] : [{ k: 'p', t: '📞 позвонить хозяину' }]), bad ? 'hot' : '')]); };
      return { sql: 'BEGIN TRY\n    -- взять лейку, набрать воды, полить, убрать\nEND TRY\nBEGIN CATCH\n    -- позвонить хозяину\nEND CATCH', plain: true, frames: [
        X.f('В записке есть основной план и приписка: «Если что-то не выйдет — позвони».', z(0)),
        X.f('Первый шаг удался. Идём по списку дальше.', z(1), { hl: 'BEGIN TRY' }),
        X.f('Кран сломан, воды нет. Это **ошибка**: остальные шаги плана А теряют смысл.', z(1, true), { hl: 'BEGIN CATCH', ask: X.ask('Что помощник сделает дальше?', ['Перейдёт к плану Б', 'Польёт цветы без воды', 'Начнёт план А сначала'], 'После ошибки остаток TRY пропускается.') }),
        X.f('Помощник переходит к плану Б и звонит. Поливать и убирать он уже не пробует.', z(1, true, true), { hl: '-- позвонить хозяину' }),
        X.f('Без плана Б помощник или бросил бы всё, или сделал вид, что полил. Хороший скрипт о неудаче **сообщает**.', z(1, true, true), { hl: 'END CATCH' })] };
    }
    var pots = ['🌵 кактус', '🌹 роза', '🌿 папоротник', '🌸 орхидея'], water = 3, fr = [];
    var w = function (n) { return [memory(X, [['@Water', water - n, n > 0]]), X.zones('z', [X.box('q', 'Ждут воды', pots.map(function (t, i) { return { k: 'p' + i, t: t }; }).slice(n)), X.box('d', 'Политы', pots.slice(0, n).map(function (t, i) { return { k: 'p' + i, t: t, s: 'ok' }; }), 'ok')])]; };
    fr.push(X.f('В лейке три литра. Число записано на листке — это **переменная** `@Water`. На каждый цветок уходит литр.', w(0), { hl: 'DECLARE @Water int = 3' }));
    for (var n = 1; n <= water; n++) fr.push(X.f(n === 1 ? 'Вода есть — поливаем и исправляем число на листке. Теперь там 2.' : 'Снова проверка: вода есть? Да. Поливаем, на листке ' + (water - n) + '.', w(n), { hl: n === 1 ? 'SET @Water -= 1' : 'WHILE @Water > 0', ask: n === 1 ? X.ask('Сколько цветов успеет полить помощник?', ['3', '4', '2'], 'По литру на цветок, а литров три.') : null }));
    fr.push(X.f('Проверка: воды 0, условие **неверно**. Цикл закончен, хотя орхидея ещё ждёт. Кругов ровно столько, сколько раз условие было верным.', w(water), { hl: 'WHILE @Water > 0' }));
    return { sql: 'DECLARE @Water int = 3;\nWHILE @Water > 0\nBEGIN\n    -- полить следующий цветок\n    SET @Water -= 1;\nEND', plain: true, frames: fr };
  } };

  /* ==================== УРОКИ ==================== */
  L.m21l1 = { title: 'Что лежит в переменной', params: { v: P('Что смотрим', [['Цикл WHILE', 'while'], ['IF без BEGIN', 'bare'], ['IF с BEGIN … END', 'block'], ['SELECT или SET', 'set']]) },
    db: { Rates: { cols: 'Currency text, Rate int', rows: [['USD', 87], ['EUR', 97]] } }, build: function (X) {
      var v = X.p.v;
      if (v === 'set') {
        var ss = "DECLARE @Rate int = 1;\nSELECT @Rate = Rate FROM Rates WHERE Currency = 'CNY';\nSELECT @Rate AS A;\nSET @Rate = (SELECT Rate FROM Rates WHERE Currency = 'CNY');\nSELECT @Rate AS B;";
        var one = X.run(ss.split('\n').slice(0, 3).join('\n')).rows[0][0], two = X.run(ss).rows[0][0], src = X.q('Rates', 'Rates', 'SELECT Currency, Currency, Rate FROM Rates'), none = X.mark(src, function () { return { s: 'dim' }; });
        return { sql: ss, frames: [X.f('В переменной лежит 1. Ищем курс юаня, но в таблице его нет.', [memory(X, [['@Rate', 1]]), src], { hl: 'DECLARE @Rate int = 1' }),
          X.f('`SELECT @Rate = …` не нашёл строк и **ничего не сделал**. В переменной осталось старое число.', [memory(X, [['@Rate', one]]), none], { hl: 'SELECT @Rate = Rate FROM Rates', ask: X.ask('Что окажется в @Rate?', [one, 'NULL', '0'], 'Нет строк — нечего и присваивать.') }),
          X.f('`SET` взял результат подзапроса. Строк нет, значит результат — `NULL`.', [memory(X, [['@Rate', two, true]]), none], { hl: "SET @Rate = (SELECT Rate FROM Rates WHERE Currency = 'CNY')", ask: X.ask('А теперь?', [two, one, 'Ошибка'], 'Подзапрос без строк даёт NULL.') }),
          X.f('`NULL` виден сразу, а чужое старое число — нет. Поэтому одно значение берите через **SET**.', [memory(X, [['@Rate', two]])], { hl: 'SELECT @Rate AS B' })] };
      }
      if (v !== 'while') {
        var blk = v === 'block', body = blk ? "BEGIN\n    PRINT N'Много';\n    PRINT N'Проверьте список';\nEND" : "    PRINT N'Много';\n    PRINT N'Проверьте список';", sb = 'DECLARE @Cnt int = 5;\nIF @Cnt > 10\n' + body;
        var out = X.work().run(sb).msgs.filter(function (m) { return !/^Команды выполнены/.test(m); }), cmd = [{ k: 'a', t: 'PRINT «Много»' }, { k: 'b', t: 'PRINT «Проверьте список»' }];
        var zz = function (f, scr) { return X.zones('z', [X.box('i', 'Подчиняются IF', cmd.filter(function (c) { return blk || c.k === 'a'; }).map(function (c) { return { k: c.k, t: (f(c.k) === 'out' ? '✕ ' : '') + c.t, s: f(c.k) }; }), 'hot'), X.box('n', 'Выполняются всегда', cmd.filter(function (c) { return !blk && c.k === 'b'; }).map(function (c) { return { k: c.k, t: c.t, s: f(c.k) }; })), X.box('s', 'Экран', scr.map(function (t, i) { return { k: 'm' + i, t: t, s: 'ok', from: 'z/b' }; }), 'ok')]); };
        var no = function () { return ''; };
        return { sql: sb, plain: true, frames: [
          X.f(blk ? '**BEGIN … END** собрали две команды в одну. Теперь обе подчиняются условию.' : 'Отступы одинаковые, но `IF` управляет только **одной** командой — ближайшей. Вторая ему не подчиняется.', [memory(X, [['@Cnt', 5]]), zz(no, [])], { hl: blk ? 'BEGIN' : "PRINT N'Много'" }),
          X.f('Проверяем условие: 5 больше 10? Нет. Всё, что подчиняется `IF`, пропускаем.', [memory(X, [['@Cnt', 5]]), zz(function (k) { return blk || k === 'a' ? 'out' : ''; }, [])], { hl: 'IF @Cnt > 10' }),
          X.f(blk ? 'На экране пусто: обе команды пропущены, как и задумано.' : 'Вторая команда всё равно выполнилась. На экране совет проверить список, которого нет.', [memory(X, [['@Cnt', 5]]), zz(function (k) { return blk || k === 'a' ? 'out' : 'ok'; }, out)], { hl: "PRINT N'Проверьте список'", ask: X.ask('Что появится на экране?', blk ? ['Ничего', '«Проверьте список»', 'Обе строки'] : ['«Проверьте список»', 'Ничего', 'Обе строки'], blk ? 'Обе команды внутри BEGIN … END.' : 'Под условием только первая команда.') }),
          X.f(blk ? 'Привычка, которая экономит нервы: ставить `BEGIN … END` даже вокруг одной команды.' : 'На месте `PRINT` мог стоять `DELETE`. Поэтому `BEGIN … END` ставят даже вокруг одной команды.', [zz(function (k) { return blk || k === 'a' ? 'out' : 'ok'; }, out)], {})] };
      }
      var sw = 'DECLARE @Sum int = 1000, @Month int = 0;\nWHILE @Sum < 1300\nBEGIN\n    SET @Sum = @Sum + 100;\n    SET @Month = @Month + 1;\nEND\nSELECT @Month AS Months, @Sum AS Total;';
      // те же команды, но каждый круг записан в таблицу — отсюда значения для кадров
      var log = X.run(sw.replace('DECLARE @Sum', 'DECLARE @l TABLE (M int, S int); DECLARE @Sum').replace('\nEND', '\n INSERT INTO @l VALUES (@Month, @Sum);\nEND').replace(/SELECT @Month[\s\S]*/, 'SELECT M, S FROM @l ORDER BY M;')).rows, fr = [];
      var tape = function (n) { return X.tape('k', 'Круги цикла', log.slice(0, n).map(function (r) { return r[1]; }), function (i) { return { s: i === n - 1 ? 'hot' : 'ok', n: 'круг ' + (i + 1) }; }); };
      fr.push(X.f('На вкладе 1000, каждый месяц добавляем 100. Сколько месяцев до 1300? Начальные значения положили в переменные.', memory(X, [['@Sum', 1000], ['@Month', 0]]), { hl: 'DECLARE @Sum int = 1000, @Month int = 0' }));
      log.forEach(function (r, i) { var was = i ? log[i - 1][1] : '1000'; fr.push(X.f('Проверка: ' + was + ' меньше 1300 — **да**. Выполняем круг: в `@Sum` теперь ' + r[1] + ', в `@Month` — ' + r[0] + '.', [memory(X, [['@Sum', r[1], true], ['@Month', r[0], true]]), tape(i + 1)], { hl: i ? 'WHILE @Sum < 1300' : 'SET @Sum = @Sum + 100', ask: i === 1 ? X.ask('Сколько всего будет кругов?', [String(log.length), String(log.length + 1), String(log.length - 1)], 'Считайте, на каком круге сумма станет 1300.') : null })); });
      fr.push(X.f('Проверка: 1300 меньше 1300 — **нет**. Цикл закончен. Условие проверяют перед каждым кругом, поэтому лишнего круга не было.', [memory(X, [['@Sum', log[log.length - 1][1]], ['@Month', log[log.length - 1][0]]]), tape(log.length)], { hl: 'WHILE @Sum < 1300' }));
      fr.push(X.f('После цикла в переменных остались последние значения. Их и выводим.', X.res(sw), { hl: 'SELECT @Month AS Months, @Sum AS Total' }));
      return { sql: sw, frames: fr, final: 'res' };
    } };

  L.m21l2 = { title: 'Путь ошибки', params: { v: P('Что случилось', [['Ошибка на втором шаге', 'err'], ['Ошибок нет', 'ok'], ['Пустой CATCH', 'empty'], ['С транзакцией', 'tran']]) },
    db: { Accounts: { cols: 'AccountID int, Balance int', rows: [[101, 5000], [104, 800]], pk: 'AccountID' }, Log: { cols: 'ID int, Note text', rows: [[1, 'старая запись']], pk: 'ID' } }, build: function (X) {
      var v = X.p.v, tran = v === 'tran', id = v === 'ok' ? 2 : 1, catchBody = v === 'empty' ? '    -- пусто' : tran ? '    ROLLBACK;\n    PRINT ERROR_MESSAGE();' : '    PRINT ERROR_MESSAGE();';
      var s1 = 'UPDATE Accounts SET Balance -= 1000 WHERE AccountID = 101;', s2 = "INSERT INTO Log VALUES (" + id + ", N'списание');", s3 = "PRINT N'Готово';";
      var sql = 'BEGIN TRY\n' + (tran ? '    BEGIN TRAN;\n' : '') + '    ' + s1 + '\n    ' + s2 + '\n' + (tran ? '    COMMIT;\n' : '') + '    ' + s3 + '\nEND TRY\nBEGIN CATCH\n' + catchBody + '\nEND CATCH';
      var W = X.work(), W1 = X.work(); W1.run((tran ? 'BEGIN TRAN; ' : '') + s1);
      var full = W.run(sql), before = acc(X.work()), mid = acc(W1), after = acc(W), bad = v !== 'ok', msg = full.msgs.filter(function (m) { return !/затронуто/.test(m); });
      function acc(w) { return w.table('Accounts').rows; }
      function tbl(rows, hot) { return X.t('a', 'Accounts', ['AccountID', 'Balance'], rows.map(function (r) { return { k: r[0], c: r, s: hot && r[0] === '101' ? hot : '', hc: hot && r[0] === '101' ? [1] : null }; })); }
      function z(at, cat, scr) {
        var t = [['s1', '1. списать 1000'], ['s2', '2. записать в Log'], ['s3', '3. «Готово»']];
        return X.zones('z', [X.box('t', 'TRY', t.map(function (x, i) { var no = i >= at && bad && at === 1 && cat; return { k: x[0], t: (no ? '✕ ' : '') + x[1], s: i < at ? 'ok' : no ? 'out' : '' }; }), cat ? '' : 'hot'),
          X.box('c', 'CATCH', v === 'empty' ? [] : (tran ? [{ k: 'r', t: 'ROLLBACK', s: cat > 1 ? 'ok' : '' }] : []).concat([{ k: 'p', t: 'сообщить об ошибке', s: cat > 1 ? 'ok' : '' }]), cat ? 'hot' : ''),
          X.box('e', 'Экран', scr.map(function (m, i) { return { k: 'm' + i, t: m.length > 46 ? m.slice(0, 44) + '…' : m, s: bad ? 'out' : 'ok' }; }))]);
      }
      var fr = [X.f(tran ? 'Те же шаги, но внутри **транзакции**: `BEGIN TRAN` в начале, `COMMIT` в конце, `ROLLBACK` в плане Б.' : 'План А — в блоке **TRY**, план Б — в блоке **CATCH**. Начинаем с плана А.', [tbl(before), z(0, 0, [])], { hl: tran ? 'BEGIN TRAN' : 'BEGIN TRY' }),
        X.f('Шаг 1 удался: со счёта 101 списана тысяча.', [tbl(mid, 'hot'), z(1, 0, [])], { hl: s1.slice(0, -1) })];
      if (!bad) return { sql: sql, plain: true, frames: fr.concat([X.f('Шаги 2 и 3 тоже прошли. Ошибок не было.', [tbl(after), z(3, 0, msg)], { hl: s3 }),
        X.f('Блок **CATCH** пропущен целиком. Скрипт продолжается с команды после `END CATCH`.', [tbl(after), z(3, 0, msg)], { hl: 'END CATCH', ask: X.ask('Что будет с командами в CATCH?', ['Не выполнятся', 'Выполнятся в конце', 'Выполнятся первыми'], 'План Б нужен, только если план А сорвался.') })]) };
      fr.push(X.f('Шаг 2: запись с номером 1 в `Log` уже есть. **Ошибка.** Остаток TRY пропускаем, «Готово» не напечатается.', [tbl(mid), z(1, 1, [])], { hl: s2.slice(0, -1), ask: X.ask('Куда пойдёт скрипт после ошибки?', ['В CATCH', 'К шагу 3', 'В начало TRY'], 'Первая же ошибка переводит в CATCH.') }));
      if (tran) fr.push(X.f('`ROLLBACK` отменил всё после `BEGIN TRAN`. Тысяча вернулась на счёт.', [tbl(after, 'ok'), z(1, 2, msg)], { hl: 'ROLLBACK', ask: X.ask('Сколько станет на счёте 101?', ['5000', '4000', '0'], 'Откат возвращает всё, как было до транзакции.') }), X.f('Списание и запись — вместе или никак. А об ошибке мы всё равно узнали.', [tbl(after), z(1, 2, msg)], { hl: 'PRINT ERROR_MESSAGE()' }));
      else if (v === 'empty') fr.push(X.f('План Б пуст. Экран чистый, скрипт «успешно» завершён — а деньги списаны, и записи о них нет.', [tbl(after, 'hot'), z(1, 2, msg)], { hl: '-- пусто', ask: X.ask('Что увидит человек на экране?', ['Ничего', 'Текст ошибки', '«Готово»'], 'Пойманная ошибка сама на экран не выводится.') }), X.f('Хуже ошибки только ошибка, о которой не знают. Минимум для `CATCH` — команда **THROW;**.', [tbl(after), z(1, 2, msg)], { hl: 'BEGIN CATCH' }));
      else fr.push(X.f('План Б сообщил, что произошло. Но посмотрите на счёт: тысяча списана и **не вернулась**.', [tbl(after, 'hot'), z(1, 2, msg)], { hl: 'PRINT ERROR_MESSAGE()', ask: X.ask('Вернётся ли тысяча на счёт сама?', ['Нет', 'Да', 'Только после GO'], 'TRY … CATCH ловит ошибку, но сделанного не отменяет.') }), X.f('Чтобы шаги отменялись вместе, их берут в транзакцию. Выберите вариант «С транзакцией».', [tbl(after), z(1, 2, msg)], {}));
      return { sql: sql, plain: true, frames: fr };
    } };

  L.m21l3 = { title: 'Закладка идёт по строкам', params: { v: P('Способ', [['Курсор по шагам', 'cur'], ['Одна команда', 'set'], ['Забыли FETCH', 'loop']]) },
    db: { Staff: { cols: 'ID int, Name text, Salary int', rows: [[1, 'Айгуль', 90], [2, 'Бакыт', 60], [3, 'Вера', 80], [4, 'Данияр', 50]] } }, build: function (X) {
      var v = X.p.v, W = X.work(), rows = W.table('Staff').rows, up = 'UPDATE Staff SET Salary = Salary + 10 WHERE ID = ';
      function tbl(f) { var now = W.table('Staff').rows; return X.t('s', 'Staff', ['ID', 'Name', 'Salary'], now.map(function (r, i) { return Object.assign({ k: r[0], c: r }, f ? f(i) : {}); })); }
      if (v === 'set') {
        var so = 'UPDATE Staff\nSET Salary = Salary + 10;', f0 = tbl(); W.run(so);
        return { sql: so, plain: true, frames: [X.f('Та же задача: прибавить каждому 10. Никакой закладки — сервер видит **всю таблицу сразу**.', [f0, X.big('команд: 0', '', null, 'n')], { hl: 'UPDATE Staff' }),
          X.f('Одна команда — и готово. Строки меняются вместе.', [tbl(function () { return { s: 'ok', hc: [2] }; }), X.big('команд: 1', 'ok', null, 'n')], { hl: 'SET Salary = Salary + 10', ask: X.ask('Сколько команд понадобится на миллион строк?', ['Одна', 'Миллион', 'Тысяча'], 'UPDATE обрабатывает сразу все строки.') }),
          X.f('Сравните с курсором: там команд столько, сколько строк. На четырёх незаметно, на миллионе — часы.', [tbl(), X.big('команд: 1', 'ok', null, 'n')], {})] };
      }
      var sc = 'OPEN c;\nFETCH NEXT FROM c INTO @ID;\nWHILE @@FETCH_STATUS = 0\nBEGIN\n    ' + up + '@ID;' + (v === 'loop' ? '\nEND' : '\n    FETCH NEXT FROM c INTO @ID;\nEND\nCLOSE c; DEALLOCATE c;');
      function mem(id, st, hot) { return memory(X, [['@ID', id, hot], ['@@FETCH_STATUS', st, hot]]); }
      function n(k) { return X.big('команд UPDATE: ' + k, k ? 'hot' : '', null, 'n'); }
      function mark(i) { return function (j) { return j === i ? { s: 'hot', tag: '🔖' } : j < i ? { s: 'ok' } : {}; }; }
      var fr = [X.f('Курсор открыт. Закладка стоит **перед** первой строкой, в переменной пока пусто.', [tbl(), mem(null, '—'), n(0)], { hl: 'OPEN c' }),
        X.f('Первый `FETCH` ставит закладку на первую строку и кладёт её номер в `@ID`.', [tbl(mark(0)), mem(rows[0][0], 0, true), n(0)], { hl: 'FETCH NEXT FROM c INTO @ID' })];
      if (v === 'loop') {
        [1, 2, 3].forEach(function (k) { W.run(up + rows[0][0]); fr.push(X.f(['Меняем строку под закладкой и возвращаемся к проверке.', 'Закладку никто не сдвинул. Статус всё ещё 0, и мы меняем **ту же самую** строку.', 'И ещё раз. Цикл не кончится никогда, а оклад Айгуль растёт с каждым кругом.'][k - 1], [tbl(mark(0)), mem(rows[0][0], 0), n(k)], { hl: k === 1 ? up + '@ID' : 'WHILE @@FETCH_STATUS = 0', ask: k === 2 ? X.ask('Чью строку изменит второй круг?', ['Айгуль', 'Бакыта', 'Всех'], 'Внутри цикла нет FETCH, закладка стоит на месте.') : null })); });
        fr.push(X.f('Второй **FETCH** должен стоять последней командой внутри цикла. Забыть его — самая частая ошибка с курсорами.', [tbl(mark(0)), mem(rows[0][0], 0), n(3)], { hl: 'END' }));
        return { sql: sc, plain: true, frames: fr };
      }
      rows.forEach(function (r, i) {
        W.run(up + r[0]);
        var last = i === rows.length - 1;
        fr.push(X.f(last ? 'Изменили последнюю строку. `FETCH` пробует шагнуть дальше, а строк больше нет: статус **−1**.' : '**' + r[1] + '**: прибавили 10. Второй `FETCH` сдвинул закладку на следующую строку.', [tbl(last ? function () { return { s: 'ok' }; } : mark(i + 1)), mem(last ? r[0] : rows[i + 1][0], last ? -1 : 0, true), n(i + 1)], { hl: last ? 'WHILE @@FETCH_STATUS = 0' : up + '@ID', ask: i === 1 ? X.ask('Сколько всего команд UPDATE выполнится?', [String(rows.length), '1', String(rows.length + 1)], 'По одной на каждую строку.') : null }));
      });
      fr.push(X.f('Статус не 0 — цикл закончен. Закрываем курсор. Четыре строки — **четыре команды**.', [tbl(), mem(rows[rows.length - 1][0], -1), n(rows.length)], { hl: 'CLOSE c; DEALLOCATE c' }));
      return { sql: sc, plain: true, frames: fr };
    } };

  L.m21l4 = { title: 'Запрос из кусочков', params: { v: P('Что подставляем', [['Имя таблицы', 'name'], ['Фамилия склейкой', 'glue'], ['Инъекция', 'inj'], ['Параметр', 'par']]) }, build: function (X) {
    var v = X.p.v;
    function tape(list) { return { type: 'tape', id: 't', name: 'Текст запроса', items: list.map(function (x) { return { k: x[0], t: x[1], n: x[2] || '', s: x[3] || '' }; }) }; }
    if (v === 'name') {
      var sn = "DECLARE @Table sysname = N'Accounts';\nDECLARE @sql nvarchar(max) =\n    N'SELECT COUNT(*) AS Cnt FROM ' + QUOTENAME(@Table);\nEXEC sp_executesql @sql;", q = X.val("QUOTENAME(N'Accounts')"), made = 'SELECT COUNT(*) AS Cnt FROM ' + q;
      return { sql: sn, final: 'res', frames: [X.f('Имя таблицы приходит в переменной. Напрямую `FROM @Table` не сработает: переменная — это значение, а не имя.', memory(X, [['@Table', 'Accounts']]), { hl: "@Table sysname = N'Accounts'" }),
        X.f('Поэтому запрос собирают как текст: слева постоянная часть, справа — имя.', tape([['a', 'SELECT COUNT(*) AS Cnt FROM', 'постоянная часть'], ['b', 'Accounts', 'из переменной', 'hot']]), { hl: "N'SELECT COUNT(*) AS Cnt FROM ' + QUOTENAME(@Table)" }),
        X.f('**QUOTENAME** взял имя в квадратные скобки. Теперь не страшны пробелы и дефисы внутри.', tape([['a', 'SELECT COUNT(*) AS Cnt FROM', 'постоянная часть'], ['b', q, 'имя в скобках', 'ok']]), { hl: 'QUOTENAME(@Table)', ask: X.ask('Что вернёт QUOTENAME для имени Accounts?', [q, "'Accounts'", '(Accounts)'], 'Имена объектов берут в квадратные скобки.') }),
        X.f('Получился обычный запрос. **sp_executesql** выполняет его как отдельный пакет.', X.big(made, 'ok'), { hl: 'EXEC sp_executesql @sql' }),
        X.f('Ответ такой же, как если бы вы написали запрос руками.', X.res(sn), {})] };
    }
    var name = v === 'inj' ? "x' OR 1=1 --" : 'Ким', lit = "N'" + name.replace(/'/g, "''") + "'", all = X.run('SELECT ClientID FROM Clients').rows.length;
    if (v === 'par') {
      var bad = "x' OR 1=1 --", sp = "DECLARE @Name nvarchar(50) = N'x'' OR 1=1 --';\nEXEC sp_executesql\n    N'SELECT LastName FROM Clients WHERE LastName = @n',\n    N'@n nvarchar(50)', @n = @Name;";
      return { sql: sp, final: 'res', frames: [X.f('В поле ввели хитрый текст. На этот раз мы ничего не склеиваем.', memory(X, [['@Name', bad]]), { hl: "@Name nvarchar(50) = N'x'' OR 1=1 --'" }),
        X.f('В тексте запроса стоит **@n**. Значение едет рядом, отдельным грузом.', [tape([['a', 'SELECT LastName FROM Clients WHERE LastName ='], ['b', '@n', '', 'ok']]), memory(X, [['@n', bad]])], { hl: "N'SELECT LastName FROM Clients WHERE LastName = @n'" }),
        X.f('Сервер ищет человека, у которого фамилия целиком такая. Командой этот текст стать не может.', [X.src('Clients', ['LastName', 'City'])], { hl: '@n = @Name', ask: X.ask('Сколько клиентов найдётся?', ['0', String(all), '1'], 'Клиента с фамилией «x\' OR 1=1 --» нет.') }),
        X.f('Не нашлось никого, и это верный ответ. Всё, что ввёл человек, передают **параметром**.', X.res(sp), {})] };
    }
    var sg = 'DECLARE @Name nvarchar(50) = ' + lit + ";\nDECLARE @sql nvarchar(max) =\n    N'SELECT LastName FROM Clients WHERE LastName = N''' + @Name + N'''';\nEXEC sp_executesql @sql;", inj = v === 'inj', made2 = "SELECT LastName FROM Clients WHERE LastName = N'" + name + "'", res = X.run(sg).rows.length;
    return { sql: sg, final: 'res', frames: [X.f(inj ? 'Кто-то ввёл в поле «Фамилия» странный текст с апострофом.' : 'Посетитель ввёл в поле «Фамилия» — Ким.', memory(X, [['@Name', name]]), { hl: '@Name nvarchar(50) = ' + lit }),
      X.f('Программа приклеивает его между апострофами.', tape([['a', "… WHERE LastName = N'"], ['b', name, 'из поля', 'hot'], ['c', "'"]]), { hl: "+ @Name +" }),
      X.f(inj ? 'Первый апостроф **закрыл** строку. `OR 1=1` стало частью условия, а `--` спрятал остаток.' : 'Вышло то, что задумано: поиск одной фамилии.', X.big(made2, inj ? 'out' : 'ok'), { hl: 'EXEC sp_executesql @sql', ask: inj ? X.ask('Кого вернёт такой запрос?', ['Всех клиентов', 'Никого', 'Клиента с фамилией x'], 'Условие OR 1=1 верно для любой строки.') : X.ask('Сколько человек найдётся?', [String(res), String(all), '0'], 'Ким в таблице один.') }),
      X.f(inj ? 'Посторонний увидел **всех клиентов** (' + res + '). А мог бы дописать и `DELETE`. Это SQL-инъекция.' : 'Всё хорошо, пока люди вводят фамилии. Посмотрите вариант «Инъекция».', X.res(sg), {})] };
  } };
})(typeof window !== 'undefined' ? window : globalThis);
