/* Анимации модуля 22: хранимые процедуры (вызов и параметры, OUTPUT и RETURN, надёжный перевод денег).
   Формат кадров — в начале js/app/scenekit.js. Состояния таблиц и ответы процедур считает движок (X.work).
   Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick;
  function show(v) { return v === null || v === undefined ? 'NULL' : String(v); }
  // память скрипта или процедуры: [[имя, значение, изменилось ли]]
  function memory(X, id, name, list) { return X.t(id, name, ['Переменная', 'Значение'], list.map(function (v) { return { k: v[0], c: [v[0], show(v[1])], hc: v[2] ? [1] : null, s: v[2] ? 'hot' : '' }; })); }

  /* ==================== МОДУЛЬ ==================== */
  M.m22 = { title: 'Кофейный автомат', params: { v: P('Заказ', [['Без сахара', 'par'], ['Как обычно', 'def'], ['Забыли размер', 'miss']]) }, build: function (X) {
    var v = X.p.v, call = { par: "EXEC dbo.Кофе @Размер = N'большой', @Сахар = 0;", def: "EXEC dbo.Кофе @Размер = N'большой';", miss: 'EXEC dbo.Кофе;' }[v];
    var sql = 'CREATE PROCEDURE dbo.Кофе\n    @Размер nvarchar(20),\n    @Сахар int = 2\nAS\n    -- смолоть, сварить, налить\n\n' + call;
    var steps = ['⚙️ смолоть', '♨️ сварить', '🥤 налить'], sugar = v === 'par' ? 0 : 2;
    function z(you, box, out, hot) { return X.zones('z', [X.box('y', 'Вы', you, hot === 0 ? 'hot' : ''), X.box('a', 'Автомат — процедура', steps.map(function (t, i) { return { k: 's' + i, t: t, s: hot === 2 ? 'ok' : '' }; }).concat(box), hot === 1 || hot === 2 ? 'hot' : ''), X.box('o', 'Выдача', out, hot === 3 ? 'ok' : '')]); }
    var size = { k: 'size', t: '📏 большой' }, sg = { k: 'sugar', t: '🍬 сахар: ' + sugar }, fr = [X.f('Рецепт записан внутри автомата один раз. Вам его знать не нужно: вы нажимаете кнопку. Так работает и **процедура**.', z([], [], [], 1), { hl: 'CREATE PROCEDURE dbo.Кофе' })];
    if (v === 'miss') return { sql: sql, plain: true, frames: fr.concat([X.f('Вы нажали кнопку, но не сказали размер.', z([{ k: 'e', t: '👆 EXEC' }], [], [], 0), { hl: call.slice(0, -1) }),
      X.f('У размера **нет значения по умолчанию**. Автомат не угадывает: ошибка 201, «ожидается параметр».', z([{ k: 'e', t: '👆 EXEC' }], [], [{ k: 'x', t: '⛔ ошибка 201' }], 0), { hl: '@Размер nvarchar(20)', ask: X.ask('Что сделает автомат?', ['Откажет с ошибкой', 'Нальёт средний', 'Спросит ещё раз'], 'Обязательный параметр не передан.') }),
      X.f('Лучше понятная ошибка, чем кофе наугад. Необязательным параметр делает знак `=` в описании, как у сахара.', z([], [], [{ k: 'x', t: '⛔ ошибка 201' }], 1), { hl: '@Сахар int = 2' })]) };
    fr.push(X.f(v === 'par' ? 'Нажали кнопку и указали размер и сахар. Это **параметры**.' : 'Нажали кнопку и указали только размер. Про сахар промолчали.', z(v === 'par' ? [size, sg] : [size], [], [], 0), { hl: call.slice(0, -1) }));
    fr.push(X.f(v === 'par' ? 'Автомат взял ваши значения. Значение по умолчанию не понадобилось.' : 'Сахар вы не указали — автомат взял **значение по умолчанию**: 2.', z([], [size, sg], [], 1), { hl: v === 'par' ? '@Сахар = 0' : '@Сахар int = 2', ask: X.ask('Сколько сахара будет в стакане?', v === 'par' ? ['0', '2', 'Ошибка'] : ['2', '0', 'Ошибка'], v === 'par' ? 'Вы указали 0, а своё значение главнее.' : 'Не указали — берётся то, что стоит после знака =.') }));
    fr.push(X.f('Рецепт выполняется шаг за шагом, одинаково для всех.', z([], [size, sg], [], 2), { hl: '-- смолоть, сварить, налить' }));
    fr.push(X.f('Готово. Захотят варить иначе — рецепт поменяют в одном месте, и у всех сразу будет новый кофе.', z([], [], [{ k: 'cup', t: '☕ большой, сахар ' + sugar, s: 'ok', from: 'z/s2' }], 3), {}));
    return { sql: sql, plain: true, frames: fr };
  } };

  /* ==================== УРОКИ ==================== */
  L.m22l1 = { title: 'Вызов процедуры', params: { v: P('Вызов', [['@City = Ош', 'os'], ['Без параметра', 'all'], ['Забыли GO', 'go']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'go') {
      var bad = "CREATE PROCEDURE dbo.Hello AS\nBEGIN\n    PRINT N'Привет';\nEND;\n\nEXEC dbo.Hello;", W0 = X.work(); W0.run(bad); var r0 = W0.run('EXEC dbo.Hello;'), hi = r0.msgs.filter(function (m) { return m === 'Привет'; }).length;
      var bx = function (n) { return X.zones('z', [X.box('p', 'Тело процедуры dbo.Hello', [{ k: 'a', t: 'PRINT «Привет»', s: n ? 'ok' : '' }, { k: 'b', t: 'EXEC dbo.Hello', s: 'hot' }], 'hot'), X.box('s', 'Экран', n ? [{ k: 'm1', t: 'Привет', s: 'ok' }, { k: 'm2', t: 'Привет', s: 'ok' }].concat(n > 2 ? [{ k: 'm3', t: '… всего ' + n + ' раз' }, { k: 'm4', t: '⛔ ошибка ' + r0.err.number }] : []) : [])]); };
      return { sql: bad, plain: true, frames: [X.f('Хотели создать процедуру и тут же её вызвать. Кажется, что тело заканчивается на `END;`.', X.zones('z', [X.box('p', 'Тело процедуры dbo.Hello', [{ k: 'a', t: 'PRINT «Привет»' }], 'hot'), X.box('o', 'Отдельный вызов?', [{ k: 'b', t: 'EXEC dbo.Hello' }])]), { hl: 'END;' }),
        X.f('Но для сервера тело — это **всё до конца пакета**. Вызов тоже попал внутрь.', bx(0), { hl: 'EXEC dbo.Hello', ask: X.ask('Куда попадёт строка с EXEC?', ['Внутрь процедуры', 'Выполнится сразу', 'Пропустится'], 'Границу пакета ставит только GO, а его здесь нет.') }),
        X.f('Вызываем процедуру. Она здоровается и вызывает саму себя. Та здоровается и вызывает себя…', bx(2), { hl: 'EXEC dbo.Hello' }),
        X.f('После 32 вложенных вызовов сервер останавливает это ошибкой 217. Лечится словом **GO** перед `EXEC`.', bx(hi), { hl: 'EXEC dbo.Hello', ask: X.ask('Сколько раз появится «Привет»?', [String(hi), '1', 'Бесконечно'], 'Уровней вложенности может быть не больше 32.') })] };
    }
    var all = v === 'all', def = 'CREATE PROCEDURE dbo.FindClients\n    @City nvarchar(50) = NULL\nAS\n    SELECT LastName, City FROM Clients\n    WHERE (@City IS NULL OR City = @City);', call = all ? 'EXEC dbo.FindClients;' : "EXEC dbo.FindClients @City = N'Ош';";
    var W = X.work(); W.run(def); var res = W.run(call), src = X.src('Clients', ['LastName', 'City']), hit = function (r) { return all || r.c[1] === 'Ош'; }, keys = src.rows.filter(hit).map(function (r) { return r.k; });
    return { sql: def + '\nGO\n' + call, plain: true, frames: [
      X.f('`CREATE PROCEDURE` только **записывает** скрипт в базу. Ни одной строки пока не прочитано.', X.zones('z', [X.box('d', 'База', [{ k: 't', t: '📋 Clients' }, { k: 'p', t: '⚙️ dbo.FindClients', s: 'hot' }])]), { hl: 'CREATE PROCEDURE dbo.FindClients' }),
      X.f(all ? 'Вызов без параметра. Сработало значение по умолчанию: в `@City` лежит **NULL**.' : 'Вызов передал значение. Внутри процедуры `@City` — обычная переменная, и в ней уже «Ош».', memory(X, 'mem', 'Память процедуры', [['@City', all ? null : 'Ош', true]]), { hl: call.slice(0, -1), ask: X.ask('Что лежит в @City внутри процедуры?', all ? ['NULL', 'Пустая строка', 'Ошибка: параметр не передан'] : ['Ош', 'NULL', '@City'], all ? 'После = в описании стоит NULL.' : 'Переданное значение главнее значения по умолчанию.') }),
      X.f(all ? '`@City IS NULL` — верно для **каждой** строки. Вторая половина условия уже не важна.' : 'Первая половина условия неверна, работает вторая: остаются клиенты из Оша.', [memory(X, 'mem', 'Память процедуры', [['@City', all ? null : 'Ош']]), X.mark(src, function (r) { return { s: hit(r) ? 'ok' : 'out' }; })], { hl: all ? '@City IS NULL' : 'City = @City' }),
      X.f(all ? 'Город не указали — вернулись все. Одна процедура работает и как поиск, и как полный список.' : 'Ответ готов. Завтра понадобится Нарын — код менять не нужно, поменяется только значение в вызове.', X.t('res', 'Результат', res.cols, res.rows.map(function (c, i) { return { k: keys[i], c: c, from: 'Clients/' + keys[i] }; }), { result: true }), { hl: call.slice(0, -1) })] };
  } };

  L.m22l2 = { title: 'Как ответ попадает к вам', params: { v: P('Способ', [['OUTPUT', 'out'], ['OUTPUT забыли', 'miss'], ['RETURN', 'ret'], ['INSERT … EXEC', 'ins']]) }, build: function (X) {
    var v = X.p.v, W = X.work();
    if (v === 'ins') {
      var d1 = 'CREATE PROCEDURE dbo.Totals AS\n    SELECT City, COUNT(*) AS Cnt FROM Clients GROUP BY City;', s1 = 'INSERT INTO #t (City, Cnt)\nEXEC dbo.Totals;\n\nSELECT City, Cnt FROM #t WHERE Cnt > 1;';
      W.run(d1); var ans = W.run('EXEC dbo.Totals'), fin = W.run('CREATE TABLE #t (City nvarchar(50), Cnt int);\n' + s1), rows = function (o) { return ans.rows.map(function (r) { return Object.assign({ k: r[0], c: r }, o ? o(r) : {}); }); };
      return { sql: d1 + '\nGO\n' + s1, plain: true, frames: [X.f('Процедура выводит таблицу. Нам нужны из неё только города, где больше одного клиента.', X.t('p', 'Ответ процедуры', ans.cols, rows()), { hl: 'SELECT City, COUNT(*) AS Cnt FROM Clients GROUP BY City' }),
        X.f('Поставить `WHERE` после `EXEC` нельзя: это вызов, а не таблица. Сначала складываем ответ в подготовленную таблицу.', X.t('t', '#t', ans.cols, rows(function (r) { return { from: 'p/' + r[0], s: 'ok' }; })), { hl: 'INSERT INTO #t (City, Cnt)\nEXEC dbo.Totals', ask: X.ask('Какой должна быть таблица #t?', ['Столько же столбцов, сколько в ответе', 'Любой', 'С первичным ключом'], 'Число столбцов и типы должны подходить ответу процедуры.') }),
        X.f('Теперь это обычная таблица: фильтруйте, соединяйте, сортируйте.', X.t('t', '#t', ans.cols, rows(function (r) { return { s: +r[1] > 1 ? 'ok' : 'out' }; })), { hl: 'WHERE Cnt > 1' }),
        X.f('Чужую процедуру не переписывали, а взяли из её ответа нужное.', X.t('res', 'Результат', fin.cols, fin.rows.map(function (r) { return { k: r[0], c: r, from: 't/' + r[0] }; }), { result: true }), {})] };
    }
    if (v === 'ret') {
      var d2 = "CREATE PROCEDURE dbo.MoveTo @ID int, @City nvarchar(50) AS\n    IF NOT EXISTS (SELECT 1 FROM Clients WHERE ClientID = @ID)\n        RETURN 1;\n    UPDATE Clients SET City = @City WHERE ClientID = @ID;\n    RETURN 0;", s2 = "EXEC @Code = dbo.MoveTo 99, N'Ош';";
      W.run(d2); var code = W.run('DECLARE @Code int;\n' + s2 + '\nSELECT @Code').rows[0][0], st = [['a', 'есть ли клиент 99?'], ['b', 'RETURN 1'], ['c', 'UPDATE'], ['d', 'RETURN 0']];
      var bx = function (n) { return X.zones('z', [X.box('p', 'Процедура', st.map(function (x, i) { return { k: x[0], t: (n > 1 && i > 1 ? '✕ ' : '') + x[1], s: i < n ? 'ok' : '' }; }), 'hot')]); };
      return { sql: d2 + '\nGO\nDECLARE @Code int;\n' + s2, plain: true, frames: [X.f('Просим переписать город клиенту 99. В базе такого нет. Как процедура об этом сообщит?', [memory(X, 'me', 'Ваш скрипт', [['@Code', null]]), bx(0)], { hl: s2.slice(0, -1) }),
        X.f('Проверка: клиента нет.', [memory(X, 'me', 'Ваш скрипт', [['@Code', null]]), bx(1)], { hl: 'IF NOT EXISTS (SELECT 1 FROM Clients WHERE ClientID = @ID)' }),
        X.f('**RETURN** сразу выходит из процедуры. `UPDATE` ниже уже не выполнится.', [memory(X, 'me', 'Ваш скрипт', [['@Code', null]]), bx(2)], { hl: 'RETURN 1', ask: X.ask('Выполнится ли UPDATE?', ['Нет', 'Да', 'Да, но ничего не изменит'], 'После RETURN процедура закончена.') }),
        X.f('Число попало в вашу переменную: ' + code + ' — «клиента нет». Что значит каждый код, решаете вы, когда пишете процедуру.', [memory(X, 'me', 'Ваш скрипт', [['@Code', code, true]]), bx(2)], { hl: 'EXEC @Code = dbo.MoveTo' })] };
    }
    var ok = v === 'out', d = 'CREATE PROCEDURE dbo.CountIn\n    @City nvarchar(50),\n    @Cnt int OUTPUT\nAS\n    SELECT @Cnt = COUNT(*) FROM Clients WHERE City = @City;', call = "EXEC dbo.CountIn @City = N'Бишкек', @Cnt = @N" + (ok ? ' OUTPUT' : '') + ';';
    W.run(d); var inside = X.val("(SELECT COUNT(*) FROM Clients WHERE City = N'Бишкек')"), got = W.run('DECLARE @N int;\n' + call + '\nSELECT @N').rows[0][0];
    function two(n, c, hn, hc) { return [memory(X, 'me', 'Ваш скрипт', [['@N', n, hn]]), memory(X, 'pr', 'Процедура', [['@City', 'Бишкек'], ['@Cnt', c, hc]])]; }
    return { sql: d + '\nGO\nDECLARE @N int;\n' + call, plain: true, frames: [
      X.f('Две разные памяти: у вашего скрипта своя, у процедуры своя. В `@N` пока пусто.', memory(X, 'me', 'Ваш скрипт', [['@N', null]]), { hl: 'DECLARE @N int' }),
      X.f('Вызов. Параметр `@Cnt` живёт внутри процедуры, а `@N` — снаружи.', two(null, null), { hl: call.slice(0, -1) }),
      X.f('Процедура посчитала клиентов и положила ответ в **свою** переменную `@Cnt`.', two(null, inside, false, true), { hl: 'SELECT @Cnt = COUNT(*)' }),
      X.f(ok ? 'Слово **OUTPUT** в вызове просит вернуть значение. Оно копируется из `@Cnt` в `@N`.' : 'В вызове слова `OUTPUT` **нет**. Процедура закончилась, её память стёрлась, а `@N` никто не тронул.', two(got, inside, ok, false), { hl: '@Cnt = @N' + (ok ? ' OUTPUT' : ''), ask: X.ask('Что окажется в @N?', ok ? [got, 'NULL', '0'] : ['NULL', inside, '0'], ok ? 'OUTPUT есть и в описании, и в вызове.' : 'Без OUTPUT в вызове ответ назад не копируется.') }),
      X.f(ok ? 'Ответ у вас. OUTPUT нужен **дважды**: в описании параметра и в вызове.' : 'Ошибки при этом нет — тем и опасно. Не пришёл ответ из процедуры — первым делом ищите забытое **OUTPUT**.', memory(X, 'me', 'Ваш скрипт', [['@N', got, ok]]), { hl: '@Cnt int OUTPUT' })] };
  } };

  L.m22l3 = { title: 'Перевод между счетами', params: { v: P('Что случится', [['Всё хорошо', 'ok'], ['Не хватает денег', 'low'], ['Получателя нет', 'none'], ['Два кассира сразу', 'two']]) },
    db: { Accounts: { cols: 'AccountID int, Balance int', rows: [[101, 1000], [102, 300]], pk: 'AccountID' } }, build: function (X) {
      var v = X.p.v, W = X.work();
      function acc(rows, f) { return X.t('a', 'Accounts', ['AccountID', 'Balance'], rows.map(function (r) { return Object.assign({ k: r[0], c: r }, f && f(r) ? f(r) : {}); })); }
      function hot(id, s) { return function (r) { return r[0] === id ? { s: s || 'hot', hc: [1] } : null; }; }
      var start = W.table('Accounts').rows;
      if (v === 'two') {
        var naive = 'IF (SELECT Balance FROM Accounts\n    WHERE AccountID = 101) >= 800\n    UPDATE Accounts SET Balance -= 800\n    WHERE AccountID = 101;', safe = 'UPDATE Accounts SET Balance -= 800\nWHERE AccountID = 101 AND Balance >= 800;';
        var S1 = X.work(), one, after, t1, t2;
        S1.run('UPDATE Accounts SET Balance -= 800 WHERE AccountID = 101'); one = S1.table('Accounts').rows; S1.run('UPDATE Accounts SET Balance -= 800 WHERE AccountID = 101'); after = S1.table('Accounts').rows;
        t1 = +W.run(safe + ' SELECT @@ROWCOUNT').rows[0][0]; var mid = W.table('Accounts').rows; t2 = +W.run(safe + ' SELECT @@ROWCOUNT').rows[0][0]; var fin = W.table('Accounts').rows;
        var men = function (a, b, sa, sb) { return X.zones('z', [X.box('m1', 'Кассир 1', a ? [{ k: 'a', t: a, s: sa }] : []), X.box('m2', 'Кассир 2', b ? [{ k: 'b', t: b, s: sb }] : [])]); };
        return { sql: naive, plain: true, frames: [X.f('На счёте 1000. Два кассира в один миг снимают по 800. Каждый сначала проверяет остаток.', [acc(start), men('', '')], { hl: 'IF (SELECT Balance FROM Accounts' }),
          X.f('Оба прочитали 1000. Оба решили: «хватает».', [acc(start, hot('101')), men('вижу 1000 — хватает', 'вижу 1000 — хватает', 'ok', 'ok')], { hl: '>= 800' }),
          X.f('Первый списал 800. Второй уже проверял и **перепроверять не станет**.', [acc(one, hot('101')), men('списал 800', 'сейчас спишу', 'ok', 'hot')], { hl: 'UPDATE Accounts SET Balance -= 800' }),
          X.f('Второй тоже списал. На счёте **' + after[0][1] + '**: банк выдал деньги, которых не было.', [acc(after, hot('101')), men('списал 800', 'списал 800', 'ok', 'ok')], { hl: 'UPDATE Accounts SET Balance -= 800', ask: X.ask('Сколько станет на счёте?', [after[0][1], one[0][1], '0'], '1000 − 800 − 800.') }),
          X.f('Правильно: проверка и списание — **одна команда**. Первый списал, задето строк: ' + t1 + '.', [acc(mid, hot('101', 'ok')), men('строк: ' + t1, '', 'ok')], { sql: safe, hl: 'AND Balance >= 800' }),
          X.f('Второй ждал своей очереди, увидел ' + mid[0][1] + ' и не списал ничего: строк ' + t2 + '. По `@@ROWCOUNT = 0` процедура поймёт, что денег не хватило.', [acc(fin), men('строк: ' + t1, 'строк: ' + t2, 'ok', 'hot')], { sql: safe, hl: 'AND Balance >= 800', ask: X.ask('Сколько строк изменит команда второго кассира?', [String(t2), '1', '2'], 'Условие Balance >= 800 уже неверно.') })] };
      }
      var to = v === 'none' ? 999 : 102, sum = v === 'low' ? 5000 : 200;
      var s1 = 'UPDATE Accounts SET Balance -= @Sum\n    WHERE AccountID = @From AND Balance >= @Sum;', s2 = 'UPDATE Accounts SET Balance += @Sum\n    WHERE AccountID = @To;';
      var body = 'BEGIN TRY\n    BEGIN TRANSACTION;\n    ' + s1 + "\n    IF @@ROWCOUNT = 0 THROW 50002, N'Не хватает денег', 1;\n    " + s2 + "\n    IF @@ROWCOUNT = 0 THROW 50003, N'Нет получателя', 1;\n    COMMIT;\nEND TRY\nBEGIN CATCH\n    IF @@TRANCOUNT > 0 ROLLBACK;\n    THROW;\nEND CATCH";
      W.run('CREATE PROCEDURE dbo.Move @From int, @To int, @Sum int AS\nSET NOCOUNT ON;\n' + body);
      var res = W.run('EXEC dbo.Move 101, ' + to + ', ' + sum), end = W.table('Accounts').rows, H = X.work(); H.run('UPDATE Accounts SET Balance -= ' + sum + ' WHERE AccountID = 101 AND Balance >= ' + sum); var half = H.table('Accounts').rows;
      function side(tr, rc, msg, bad) { return X.t('s', 'Процедура', ['Что', 'Сейчас'], [['Транзакция', tr], ['@@ROWCOUNT', rc]].map(function (r) { return { k: r[0], c: r }; }).concat(msg ? [{ k: 'm', c: ['Ответ', msg], s: bad ? 'hot' : 'ok' }] : [])); }
      var ask1 = X.ask('Сколько строк изменит первый UPDATE?', v === 'low' ? ['0', '1', '2'] : ['1', '0', '2'], v === 'low' ? 'На счёте 1000, условие Balance >= 5000 неверно.' : 'Счёт 101 есть, и денег хватает.');
      var fr = [X.f('Переводим ' + sum + ' со счёта 101 на счёт ' + to + '. Транзакция открыта: дальше **всё или ничего**.', [acc(start), side('открыта', '—')], { hl: 'BEGIN TRANSACTION' }),
        X.f(v === 'low' ? 'На счёте только 1000. Условие `Balance >= @Sum` неверно, и команда не задела **ни одной** строки.' : 'Списали ' + sum + '. Задета одна строка — значит, счёт есть и денег хватило.', [acc(half, v === 'low' ? null : hot('101')), side('открыта', v === 'low' ? 0 : 1)], { hl: s1.split('\n')[1].trim().slice(0, -1), ask: ask1 })];
      if (v !== 'low') fr.push(X.f(v === 'ok' ? 'Зачислили на счёт 102. Снова задета одна строка.' : 'Счёта 999 нет: задето **0 строк**. А деньги со счёта 101 уже списаны.', [acc(v === 'ok' ? end : half, v === 'ok' ? hot('102') : null), side('открыта', v === 'ok' ? 1 : 0)], { hl: s2.split('\n')[0] }));
      if (v === 'ok') return { sql: body, plain: true, frames: fr.concat([X.f('**COMMIT** — оба изменения сохранены вместе. Блок `CATCH` не понадобился.', [acc(end, function () { return { s: 'ok' }; }), side('закрыта', 0, 'успех')], { hl: 'COMMIT', ask: X.ask('Сколько денег теперь на двух счетах вместе?', ['1300, как и было', '1100', '1500'], 'Перевод не создаёт и не теряет деньги.') })]) };
      fr.push(X.f('**THROW** вызывает нашу ошибку и передаёт управление в `CATCH`.', [acc(half), side('открыта', 0, 'ошибка ' + res.err.number, true)], { hl: 'THROW ' + res.err.number }));
      fr.push(X.f(v === 'low' ? '**ROLLBACK** закрыл транзакцию. Отменять было нечего: деньги не списались.' : '**ROLLBACK** отменил списание. На счёте 101 снова 1000.', [acc(end, v === 'low' ? null : hot('101', 'ok')), side('закрыта', 0, 'ошибка ' + res.err.number, true)], { hl: 'IF @@TRANCOUNT > 0 ROLLBACK', ask: X.ask('Сколько денег на счёте 101 после отмены?', [end[0][1], v === 'low' ? '-4000' : half[0][1], '0'], 'ROLLBACK возвращает всё к состоянию до BEGIN TRANSACTION.') }));
      fr.push(X.f('`THROW;` передал ошибку дальше. Касса покажет: «' + res.err.message + '», а база осталась целой.', [acc(end), side('закрыта', 0, 'ошибка ' + res.err.number, true)], { hl: 'THROW;\nEND CATCH' }));
      return { sql: body, plain: true, frames: fr };
    } };
})(typeof window !== 'undefined' ? window : globalThis);
