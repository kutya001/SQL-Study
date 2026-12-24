/* Анимации модуля 17: загрузка через приёмную, MERGE, номера строк. Состояния таблиц считает движок (X.work).
   Формат кадров — в начале js/app/scenekit.js. Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick;
  function done(sql, frames) { return { sql: sql, plain: true, frames: frames }; }
  function has(list, k) { return list.indexOf(k) >= 0; }
  // Таблица из рабочей копии: ключ строки — первый столбец (или key), f(ячейки) — отметки строки
  function tab(X, W, name, f, o, key) { var r = W.table(name); return X.t(name, name, r.cols, r.rows.map(function (c) { return Object.assign({ k: key ? key(c) : c[0], c: c }, f ? f(c) : {}); }), o); }

  /* ==================== Модуль: склад в день приёмки ==================== */
  M.m17 = { title: 'Склад в день приёмки', params: { v: P('Что происходит', [['Проверка на входе', 'in'], ['Сверка со списком', 'cmp'], ['Ярлыки с номерами', 'num']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'in') {
      var sql = 'INSERT INTO Склад\nSELECT Товар, TRY_CAST(Вес AS int)\nFROM Приёмка\nWHERE TRY_CAST(Вес AS int) IS NOT NULL';
      return { sql: sql, plain: true, frames: X.walk([['q', 'Приёмка — сырые данные'], ['ok', 'Склад — рабочая таблица', 'ok'], ['no', 'Отложено — список ошибок', 'out']], X.items([['📦 рис, 25', 1], ['📦 чай, много', 0], ['📦 сахар, 50', 1], ['📦 соль, веса нет', 0]]), function (x) {
        return x.v ? ['ok', '**' + x.t.slice(3) + '** — вес читается, коробка едет на склад.', 'IS NOT NULL'] : ['no', '**' + x.t.slice(3) + '** — вес не прочитать. Коробку откладываем, поставщику напишут.', 'TRY_CAST(Вес AS int)'];
      }, { start: 'Фура приехала. Коробки ставят не сразу на склад, а в **приёмку**: там пока лежит всё подряд.', hl0: 'FROM Приёмка', askAt: 1, ask: X.ask('Куда поедет чай с весом «много»?', ['В отложенные', 'На склад', 'Вся фура уедет назад'], 'Одна плохая коробка не мешает принять остальные.'), end: 'На складе только проверенное, и ничего не потеряно: каждая коробка или принята, или в списке ошибок.' }) };
    }
    if (v === 'num') {
      var tk = function (list) { return X.tape('t', 'Ярлыки, которые выдал аппарат', list.map(function (x) { return x[0]; }), function (i) { return { s: list[i][1], n: list[i][2] }; }); };
      return done('CREATE TABLE Коробки (\n  Номер int IDENTITY(1,1),\n  Товар nvarchar(30)\n)', [
        X.f('Каждой коробке нужен свой номер. Если номера придумывают сами кладовщики, два человека напишут один и тот же.', X.zones('z', [X.box('a', 'Айбек', [{ k: 'a7', t: '📦 № 7', s: 'out' }]), X.box('b', 'Света', [{ k: 'b7', t: '📦 № 7', s: 'out' }])])),
        X.f('Поэтому ярлыки печатает **один аппарат**. Нажал кнопку — получил следующий номер. В таблице это `IDENTITY`.', tk([['№1', 'ok', 'рис'], ['№2', 'ok', 'сахар']]), { hl: 'IDENTITY(1,1)' }),
        X.f('Ярлык № 3 порвался. Аппарат об этом не знает и назад не отматывает.', tk([['№1', 'ok', 'рис'], ['№2', 'ok', 'сахар'], ['№3', 'out', 'порвали']])),
        X.f('Следующий номер — **4**. Номера не повторятся, но и подряд идти не обещают.', tk([['№1', 'ok', 'рис'], ['№2', 'ok', 'сахар'], ['№3', 'out', 'порвали'], ['№4', 'ok', 'мука']]), { ask: X.ask('Какой номер напечатает аппарат?', ['4', '3', '1'], 'Выданный номер назад не возвращается.') })]);
    }
    var our = [['рис', '10'], ['чай', '5'], ['соль', '7']], list = [['рис', '10'], ['чай', '8'], ['сахар', '4']], s = 'MERGE Склад AS t\nUSING Список AS s ON s.Товар = t.Товар\nWHEN MATCHED THEN UPDATE …\nWHEN NOT MATCHED BY TARGET THEN INSERT …\nWHEN NOT MATCHED BY SOURCE THEN DELETE;';
    function bx(id, t, l, f) { return X.box(id, t, l.map(function (r) { return Object.assign({ k: id + r[0], t: r[0] + ' · ' + r[1] }, f ? f(r) : {}); })); }
    return done(s, [X.f('Из офиса прислали список: что и сколько **должно** лежать на складе. Сверяем его с полками.', X.zones('z', [bx('o', 'Склад — цель (target)', our), bx('n', 'Список — источник (source)', list)]), { hl: 'USING Список AS s' }),
      X.f('Рис и чай есть и там, и там. Рис совпал, а чая должно быть 8 — **исправляем**.', X.zones('z', [bx('o', 'Склад — цель (target)', our, function (r) { return { s: r[0] === 'чай' ? 'hot' : r[0] === 'рис' ? 'ok' : '' }; }), bx('n', 'Список — источник (source)', list, function (r) { return { s: r[0] === 'сахар' ? '' : 'ok' }; })]), { hl: 'WHEN MATCHED THEN UPDATE …' }),
      X.f('Сахар есть только в списке — **добавляем** на склад.', X.zones('z', [bx('o', 'Склад — цель (target)', [['рис', '10'], ['чай', '8'], ['соль', '7'], ['сахар', '4']], function (r) { return r[0] === 'сахар' ? { s: 'ok', from: 'z/nсахар' } : {}; }), bx('n', 'Список — источник (source)', list, function (r) { return { s: r[0] === 'сахар' ? 'hot' : '' }; })]), { hl: 'WHEN NOT MATCHED BY TARGET THEN INSERT …', ask: X.ask('Что делать с сахаром?', ['Добавить на склад', 'Вычеркнуть из списка', 'Ничего'], 'Его нет в цели — значит, строка новая.') }),
      X.f('Соли в списке нет — **убираем**. Склад стал таким, как в списке.', X.zones('z', [bx('o', 'Склад — цель (target)', [['рис', '10'], ['чай', '8'], ['сахар', '4']], function () { return { s: 'ok' }; }), bx('n', 'Список — источник (source)', list), X.box('x', 'Убрано', [{ k: 'oсоль', t: 'соль · 7', s: 'out' }], 'out')]), { hl: 'WHEN NOT MATCHED BY SOURCE THEN DELETE', ask: X.ask('А что с солью?', ['Убрать: в списке её нет', 'Оставить', 'Дописать в список'], 'Нет в источнике — сработает третья ветка.') })]);
  } };

  /* ==================== Урок 1: перенос данных ==================== */
  L.m17l1 = { title: 'Дорога в рабочую таблицу', db: {
    Raw: { cols: 'Num int, Amount text, PaidOn text', rows: [[1, '1500', '2026-11-02'], [2, 'сто', '2026-11-02'], [3, '250', 'вчера'], [4, '700', '2026-11-01'], [5, null, '2026-11-02']] }, Cards: { cols: 'CardID int, Owner text, Status text', pk: 'CardID', rows: [[1, 'Асанов', 'Активна'], [2, 'Петрова', 'Закрыта'], [3, 'Ким', 'Закрыта']] },
    Ops: { cols: 'ID int, Y int', pk: 'ID', rows: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (n) { return [n, n <= 10 ? 2025 : 2026]; }) } },
    params: { v: P('Способ', [['Через приёмную', 'raw'], ['SELECT … INTO', 'into'], ['Порциями', 'batch']]) }, build: function (X) {
      var v = X.p.v, W = X.work('CREATE TABLE Paid (Num int PRIMARY KEY, Amount int NOT NULL, PaidOn date NOT NULL); CREATE TABLE Errors (Num int, Amount nvarchar(20), PaidOn nvarchar(20));');
      if (v === 'into') {
        var si = "SELECT CardID, Owner\nINTO ClosedCards\nFROM Cards\nWHERE Status = N'Закрыта';", c = tab(X, W, 'Cards', null, { note: 'ключ: CardID' }); W.run(si); var c2 = tab(X, W, 'ClosedCards', function (r) { return { s: 'ok', from: 'Cards/' + r[0] }; }, { note: 'ключа нет' }); W.run("INSERT INTO ClosedCards VALUES (2, N'Петрова')");
        var c3 = tab(X, W, 'ClosedCards', null, { note: 'ключа нет — повтор прошёл' }); c3.rows = c3.rows.map(function (r, i) { return Object.assign({}, r, { k: i < 2 ? r.k : r.k + 'b', s: r.k === '2' ? 'out' : '' }); });
        return done(si, [X.f('Есть таблица карт с первичным ключом. Таблицы `ClosedCards` ещё **не существует**.', c, { hl: 'FROM Cards' }), X.f('Сначала выполняется запрос: отобраны закрытые карты.', X.mark(c, function (r) { return r.c[2] === 'Закрыта' ? { s: 'ok' } : { s: 'out' }; }), { hl: "WHERE Status = N'Закрыта'", ask: { pick: 'Нажмите на строки, которые попадут в новую таблицу' } }),
          X.f('**INTO** создал таблицу по образцу результата — имена, типы — и сложил в неё строки.', [c, c2], { hl: 'INTO ClosedCards' }), X.f('Но правила не скопировались: ключа у новой таблицы нет, и карта 2 спокойно записалась второй раз.', c3, { sql: "INSERT INTO ClosedCards (CardID, Owner)\nVALUES (2, N'Петрова');", hl: "(2, N'Петрова')", ask: X.ask('Примет ли новая таблица карту 2 ещё раз?', ['Примет', 'Ошибка: повтор ключа'], 'SELECT … INTO не переносит ключи и ограничения.') })]);
      }
      if (v === 'batch') {
        var sb = 'WHILE @n > 0\nBEGIN\n  DELETE TOP (4) FROM Ops WHERE Y = 2025;\n  SET @n = @@ROWCOUNT;\nEND;', all = W.table('Ops').rows, total = 0, fr = [];
        var tape = function (left) { return X.tape('t', 'Ops: каждая клетка — строка', all.map(function (r) { return r[0]; }), function (i) { return { n: String(all[i][1]), s: has(left, all[i][0]) ? all[i][1] === '2026' ? 'ok' : '' : 'out' }; }); }, ids = function () { return W.table('Ops').rows.map(function (r) { return r[0]; }); };
        fr.push(X.f('Нужно удалить строки за 2025 год, их десять. Представьте, что их десять миллионов: одна команда заняла бы таблицу на час.', tape(ids()), { hl: 'WHERE Y = 2025' }));
        for (var i = 1, n = 1; n > 0; i++) {
          n = +W.run('DELETE TOP (4) FROM Ops WHERE Y = 2025; SELECT @@ROWCOUNT').rows[0][0]; total += n;
          fr.push(X.f(n ? 'Круг ' + i + ': удалено ' + n + '. ' + (n === 4 ? 'Между кругами таблица свободна, и успевают поработать другие.' : 'Больше подходящих строк не осталось.') : 'Круг ' + i + ': удалено 0. Условие цикла `@n > 0` больше не верно — он остановился сам. Всего удалено ' + total + '.', [tape(ids()), X.big('@n = ' + n, n ? 'hot' : 'ok', null, 'n')],
            { hl: n ? 'DELETE TOP (4)' : '@n > 0', ask: i === 3 ? X.ask('Сколько строк удалит третий круг?', ['2', '4', '0'], 'Было десять, два круга по четыре: осталось две.') : null }));
        }
        return done(sb, fr);
      }
      var s1 = 'INSERT INTO Paid (Num, Amount, PaidOn)\nSELECT Num, TRY_CAST(Amount AS int),\n       TRY_CAST(PaidOn AS date)\nFROM Raw\nWHERE TRY_CAST(Amount AS int) IS NOT NULL\n  AND TRY_CAST(PaidOn AS date) IS NOT NULL;', s2 = 'INSERT INTO Errors\nSELECT * FROM Raw\nWHERE TRY_CAST(Amount AS int) IS NULL\n   OR TRY_CAST(PaidOn AS date) IS NULL;', raw = tab(X, W, 'Raw'), t = X.run('SELECT Num, TRY_CAST(Amount AS int), TRY_CAST(PaidOn AS date) FROM Raw').rows;
      W.run(s1); W.run(s2); var ok = W.table('Paid').rows.map(function (r) { return r[0]; });
      return done(s1, [X.f('В приёмной всё лежит текстом, как пришло: и «сто», и «вчера». Загрузке это не помешало.', raw, { hl: 'FROM Raw' }),
        X.f('**TRY_CAST** пробует прочитать каждое значение. Не вышло — ставит `NULL` вместо ошибки.', X.mark(raw, function (r, i) { return { c: r.c.concat(t[i].slice(1)), hc: [3, 4] }; }, { cols: ['Num', 'Amount', 'PaidOn', 'как число', 'как дата'] }), { hl: 'TRY_CAST(Amount AS int),\n       TRY_CAST(PaidOn AS date)' }),
        X.f('Годятся строки, где прочиталось **и то и другое**.', X.mark(raw, function (r, i) { return { c: r.c.concat(t[i].slice(1)), s: has(ok, r.k) ? 'ok' : 'out' }; }, { cols: ['Num', 'Amount', 'PaidOn', 'как число', 'как дата'] }), { hl: 'IS NOT NULL\n  AND TRY_CAST(PaidOn AS date) IS NOT NULL', ask: { pick: 'Нажмите на строки, которые можно загрузить' } }),
        X.f('Хорошие строки — в рабочую таблицу, уже с настоящими типами.', [X.mark(raw, function (r) { return { s: has(ok, r.k) ? 'ok' : 'dim' }; }), tab(X, W, 'Paid', function (r) { return { s: 'ok', from: 'Raw/' + r[0] }; })], { hl: 'INSERT INTO Paid' }),
        X.f('Остальные — в список ошибок. Две плюс три — все пять строк на счету.', [tab(X, W, 'Paid'), tab(X, W, 'Errors', function (r) { return { s: 'out', from: 'Raw/' + r[0] }; })], { sql: s2, hl: 'INSERT INTO Errors', ask: X.ask('Сколько строк попадёт в список ошибок?', ['3', '2', '5'], 'Строка с NULL в сумме — тоже ошибка.') })]);
    } };

  /* ==================== Урок 2: MERGE ==================== */
  L.m17l2 = { title: 'MERGE разбирает строки по веткам', db: {
    Atms: { cols: 'ID int, City text, Lim int', pk: 'ID', rows: [[1, 'Бишкек', 50], [2, 'Бишкек', 40], [3, 'Ош', 40], [4, 'Ош', 30]] }, AtmsNew: { cols: 'ID int, City text, Lim int', rows: [[1, 'Бишкек', 50], [2, 'Бишкек', 60], [3, 'Ош', 45], [5, 'Нарын', 20]] } },
    params: { v: P('Источник', [['Полный список', 'all'], ['С повтором', 'dup'], ['Только Ош', 'part'], ['Пустой', 'none']]) }, build: function (X) {
      var v = X.p.v, W = X.work({ all: null, dup: "INSERT INTO AtmsNew VALUES (2, N'Бишкек', 45); DELETE FROM AtmsNew WHERE ID IN (1, 5);", part: "DELETE FROM AtmsNew WHERE City <> N'Ош';", none: 'DELETE FROM AtmsNew;' }[v]);
      var A = 'WHEN MATCHED THEN\n  UPDATE SET Lim = s.Lim', B = 'WHEN NOT MATCHED BY TARGET THEN\n  INSERT VALUES (s.ID, s.City, s.Lim)', C = 'WHEN NOT MATCHED BY SOURCE THEN\n  DELETE', sql = 'MERGE Atms AS t\nUSING AtmsNew AS s ON s.ID = t.ID\n' + A + '\n' + B + '\n' + C + ';';
      var seen = {}, sk = function (c) { seen[c[0]] = (seen[c[0]] || 0) + 1; return seen[c[0]] > 1 ? c[0] + 'b' : c[0]; }, t = tab(X, W, 'Atms', null, { name: 'Atms — цель' }), s = tab(X, W, 'AtmsNew', null, { name: 'AtmsNew — источник' }, sk), tk = t.rows.map(function (r) { return r.k; }), ids = s.rows.map(function (r) { return r.c[0]; });
      var links = s.rows.filter(function (r) { return has(tk, r.c[0]); }).map(function (r) { return { a: 'AtmsNew/' + r.k, b: 'Atms/' + r.c[0] }; });
      function mt(r) { return has(ids, r.k) ? { g: 0, tag: 'есть пара' } : { g: 1, tag: 'нет в источнике' }; }
      function ms(r) { return has(tk, r.c[0]) ? { g: 0, tag: 'есть пара' } : { g: 2, tag: 'нет в цели' }; }
      var first = X.f({ all: '`Atms` — наша таблица, `AtmsNew` — полный свежий список. Нужно, чтобы первая стала такой же.', dup: 'В свежем списке банкомат 2 записан дважды: лимит 60 и лимит 45.', part: 'Сегодня прислали банкоматы только по Ошу. Команда осталась прежней.', none: 'Загрузка файла сорвалась, и источник оказался **пустым**. Скрипт об этом не знает.' }[v], [t, s], { hl: 'USING AtmsNew AS s' });
      if (v === 'none') { W.run(sql); return done(sql, [first, X.f('Пары не нашлось ни одному банкомату. Для команды это значит: «в источнике их нет».', [X.mark(t, function () { return { s: 'hot', tag: 'нет в источнике' }; }), s], { hl: C }), X.f('Удалено всё. Перед таким `MERGE` проверяют, что источник не пуст: `IF EXISTS (SELECT 1 FROM AtmsNew)`.', [tab(X, W, 'Atms', null, { name: 'Atms — цель' }), s], { hl: C, ask: X.ask('Сколько банкоматов останется?', ['Ни одного', 'Все четыре', 'Будет ошибка'], 'Каждый попал в ветку «нет в источнике».') })]); }
      var pair = X.f(v === 'all' ? '**ON** ищет каждой строке пару по номеру. Получаются три группы строк.' : '**ON** ищет пары по номеру. Пара нашлась только одному банкомату, остальные — «нет в источнике».', [X.mark(t, mt), X.mark(s, ms)], { hl: 'ON s.ID = t.ID', links: links });
      if (v === 'dup') { var e = W.run(sql); return done(sql, [first, X.f('У банкомата 2 нашлись **две** пары. Какой лимит записать, 60 или 45?', [X.mark(t, function (r) { return r.k === '2' ? { s: 'hot' } : {}; }), X.mark(s, function (r) { return r.c[0] === '2' ? { s: 'hot' } : {}; })], { hl: 'ON s.ID = t.ID', links: links.filter(function (l) { return l.b === 'Atms/2'; }) }),
        X.f('**MERGE** не угадывает: ошибка ' + e.err.number + ', таблица прежняя. Сначала оставьте в источнике по одной строке на номер.', [tab(X, W, 'Atms', null, { name: 'Atms — цель' }), X.big('Ошибка ' + e.err.number, 'out')], { hl: A, ask: X.ask('Что сделает сервер?', ['Остановится с ошибкой', 'Возьмёт последнюю строку', 'Возьмёт больший лимит'], 'Одну строку нельзя изменить дважды за одну команду.') })]); }
      var steps = [first, pair]; W.run(sql.replace(B + '\n', '').replace('\n' + C, ''));   // только первая ветка: состояние по шагам
      var old = {}; t.rows.forEach(function (r) { old[r.k] = r.c[2]; });
      steps.push(X.f('**Есть и там, и там** — обновляем лимит.', [tab(X, W, 'Atms', function (c) { return has(ids, c[0]) ? { s: 'ok', hc: c[2] !== old[c[0]] ? [2] : null, tag: c[2] !== old[c[0]] ? old[c[0]] + ' → ' + c[2] : 'без изменений' } : {}; }, { name: 'Atms — цель' }), s], { hl: A }));
      if (v === 'all') { W.run('INSERT INTO Atms SELECT s.* FROM AtmsNew s WHERE NOT EXISTS (SELECT 1 FROM Atms t WHERE t.ID = s.ID)'); steps.push(X.f('**Есть только в источнике** — банкомат новый, добавляем.', [tab(X, W, 'Atms', function (c) { return c[0] === '5' ? { s: 'ok', from: 'AtmsNew/5' } : {}; }, { name: 'Atms — цель' }), s], { hl: B, ask: X.ask('Какой банкомат добавится?', ['5 — в Нарыне', '4 — в Оше', '2 — в Бишкеке'], 'Номера 5 в нашей таблице ещё нет.') })); }
      W.run('DELETE t FROM Atms t WHERE NOT EXISTS (SELECT 1 FROM AtmsNew s WHERE s.ID = t.ID)');
      var end = tab(X, W, 'Atms', function () { return { s: 'ok' }; }, { name: 'Atms — цель' });
      steps.push(v === 'all' ? X.f('**Есть только у нас** — удаляем. Теперь оба списка одинаковы, а таблицы сравнивали всего один раз.', [end, s], { hl: C, ask: X.ask('А какой исчезнет?', ['4 — в свежем списке его нет', '5', '1'], 'Ветка NOT MATCHED BY SOURCE — про строки, которых нет в источнике.') })
        : X.f('А вот беда: Бишкека в списке нет, и третья ветка его **удалила**. Нужно условие: `NOT MATCHED BY SOURCE AND t.City = N\'Ош\'`.', [end, s], { hl: C, ask: X.ask('Что станет с банкоматами Бишкека?', ['Удалятся', 'Останутся как были', 'Лимит станет NULL'], 'Для MERGE «нет в источнике» — это «лишние», почему бы их там ни не было.') }));
      return done(sql, steps);
    } };

  /* ==================== Урок 3: номера ==================== */
  L.m17l3 = { title: 'Кто раздаёт номера', params: { v: P('Случай', [['MAX + 1', 'max'], ['IDENTITY и дыры', 'gap'], ['Триггер и @@IDENTITY', 'trg'], ['SEQUENCE', 'seq']]) }, build: function (X) {
    var v = X.p.v, W = X.work("CREATE TABLE Orders (ID int IDENTITY(1,1) PRIMARY KEY, Client nvarchar(20)); INSERT INTO Orders (Client) VALUES (N'Асанов'), (N'Ким');\nGO\nCREATE TABLE Logs (LogID int IDENTITY(500,1), OrderID int);\nGO\nCREATE TABLE Plain (ID int PRIMARY KEY, Client nvarchar(20)); INSERT INTO Plain VALUES (1, N'Асанов'), (2, N'Ким');\nGO\nCREATE TABLE Deposits (DocNo int, Client nvarchar(20)); CREATE TABLE Credits (DocNo int, Client nvarchar(20)); CREATE SEQUENCE DocNo AS int START WITH 1001;" + (v === 'trg' ? '\nGO\nCREATE TRIGGER tr ON Orders AFTER INSERT AS INSERT INTO Logs (OrderID) SELECT ID FROM inserted;' : ''));
    function one(name, k, from) { return tab(X, W, name, function (c) { return c[0] === k ? { s: 'ok', from: from } : {}; }); }
    if (v === 'max') {
      var sm = "INSERT INTO Orders (ID, Client)\nSELECT MAX(ID) + 1, N'Петрова'\nFROM Orders;", p0 = tab(X, W, 'Plain', null, { name: 'Orders' }), nx = W.run('SELECT MAX(ID) + 1 FROM Plain').rows[0][0];
      function desk(a, b) { return X.zones('d', [X.box('a', 'Касса 1', a), X.box('b', 'Касса 2', b)]); }
      W.run('INSERT INTO Plain VALUES (' + nx + ", N'Петрова')"); var e = W.run('INSERT INTO Plain VALUES (' + nx + ", N'Орозов')");
      return done(sm, [X.f('Две кассы одновременно оформляют заказы. Номер каждая считает сама: самый большой плюс один.', [p0, desk([], [])], { hl: 'MAX(ID) + 1' }),
        X.f('Обе посмотрели в таблицу в одну и ту же секунду. Обе увидели 2 и решили, что следующий — **' + nx + '**.', [p0, desk([{ k: 'n1', t: 'Петрова: № ' + nx, s: 'hot' }], [{ k: 'n2', t: 'Орозов: № ' + nx, s: 'hot' }])], { hl: 'MAX(ID) + 1', ask: X.ask('Какой номер насчитает вторая касса?', [nx, String(+nx + 1), '1'], 'Заказ первой кассы ещё не записан, и вторая о нём не знает.') }),
        X.f('Касса 1 успела первой. Касса 2 получила ошибку ' + e.err.number + ': такой ключ уже есть. Заказ Орозова не записан.', [tab(X, W, 'Plain', function (c) { return c[0] === nx ? { s: 'ok', from: 'd/n1' } : {}; }, { name: 'Orders' }), desk([{ k: 'n1b', t: 'записано', s: 'ok' }], [{ k: 'n2', t: 'Орозов: № ' + nx, s: 'out' }])], {}),
        X.f('Поэтому номера раздаёт **сервер**: у него один счётчик, и два одинаковых он не выдаст. Дальше — о таких счётчиках.', tab(X, W, 'Plain', null, { name: 'Orders' }), { sql: 'CREATE TABLE Orders (\n  ID int IDENTITY(1,1) PRIMARY KEY,\n  Client nvarchar(20)\n);', hl: 'IDENTITY(1,1)' })]);
    }
    if (v === 'gap') {
      var g1 = "INSERT INTO Orders (Client) VALUES (N'Петрова');", g2 = "BEGIN TRANSACTION;\nINSERT INTO Orders (Client) VALUES (N'Исаева');\nROLLBACK;", o0 = tab(X, W, 'Orders'); function cnt(n, s) { return X.big('Счётчик выдал: ' + n, s, null, 'c'); }
      W.run(g1); var o1 = one('Orders', '3'); W.run('BEGIN TRANSACTION'); W.run("INSERT INTO Orders (Client) VALUES (N'Исаева')"); var o2 = tab(X, W, 'Orders', function (c) { return c[0] === '4' ? { s: 'hot', tag: 'черновик' } : {}; }); W.run('ROLLBACK'); var o3 = tab(X, W, 'Orders'); W.run("INSERT INTO Orders (Client) VALUES (N'Орозов')"); var o4 = one('Orders', '5');
      return done(g1, [X.f('У столбца `ID` включён **IDENTITY**: номера ставит счётчик таблицы. Пока он дошёл до 2.', [o0, cnt(2)], {}), X.f('Новый заказ. Столбец `ID` мы не называли — номер 3 поставил сервер.', [o1, cnt(3, 'ok')], { hl: '(Client)' }),
        X.f('Следующий заказ добавлен внутри транзакции. Номер 4 уже выдан.', [o2, cnt(4, 'hot')], { sql: g2, hl: "INSERT INTO Orders (Client) VALUES (N'Исаева')" }), X.f('Передумали. Строка исчезла, а счётчик назад **не вернулся**.', [o3, cnt(4)], { sql: g2, hl: 'ROLLBACK' }),
        X.f('Орозов получил номер 5. В таблице 3, потом сразу 5 — это не поломка: счётчик обещает новый номер, а не номера подряд.', [o4, cnt(5, 'ok')], { sql: "INSERT INTO Orders (Client) VALUES (N'Орозов');", ask: X.ask('Какой номер получит следующий заказ?', ['5', '4', '6'], 'Номер 4 потрачен, хотя строки с ним нет.') })]);
    }
    if (v === 'trg') {
      var st = "INSERT INTO Orders (Client) VALUES (N'Петрова');\n\nSELECT SCOPE_IDENTITY(), @@IDENTITY;", a0 = tab(X, W, 'Orders'), l0 = tab(X, W, 'Logs'), r = W.run(st).rows[0];
      return done(st, [X.f('На таблице заказов стоит **триггер**: каждый новый заказ он записывает в журнал `Logs`. У журнала свой счётчик, с 500.', [a0, l0], {}), X.f('Добавили заказ — он получил номер **' + r[0] + '**.', [one('Orders', r[0]), l0], { hl: 'INSERT INTO Orders (Client)' }),
        X.f('Тут же сработал триггер и добавил строку журнала. Её номер — **' + r[1] + '**, и он выдан последним.', [one('Orders', r[0]), one('Logs', r[1], 'Orders/' + r[0])], { links: [{ a: 'Orders/' + r[0], b: 'Logs/' + r[1] }] }),
        X.f('`SCOPE_IDENTITY()` помнит номер **вашей** команды, `@@IDENTITY` — просто последний. Для строк заказа нужен первый.', X.t('res', 'Результат', ['SCOPE_IDENTITY()', '@@IDENTITY'], [{ k: '0', c: r, hc: [0] }], { result: true }), { hl: 'SELECT SCOPE_IDENTITY(), @@IDENTITY', ask: X.ask('Что вернёт @@IDENTITY?', [r[1] + ' — номер из журнала', r[0] + ' — номер заказа', 'NULL'], 'Последним номер получила строка, которую добавил триггер.') })]);
    }
    var sq = "INSERT INTO Deposits VALUES (NEXT VALUE FOR DocNo, N'Асанов');\nINSERT INTO Credits VALUES (NEXT VALUE FOR DocNo, N'Ким');\nINSERT INTO Deposits VALUES (NEXT VALUE FOR DocNo, N'Петрова');", ln = sq.split('\n'), dp = ['Deposits', 'Credits', 'Deposits'], got = [];
    function dev(n) { return X.zones('m', [X.box('q', '🎫 Счётчик DocNo', [{ k: 'n' + n, t: 'следующий: ' + n, s: 'hot' }])]); }
    var f = [X.f('Вклады и кредиты лежат в разных таблицах, а номера договоров — общие. Счётчик `DocNo` стоит **отдельно**, как аппарат с талонами.', [dev(1001), tab(X, W, 'Deposits'), tab(X, W, 'Credits')], { hl: 'DocNo' })];
    ln.forEach(function (q, i) {
      W.run(q); var n = String(1001 + i); got.push(n);
      f.push(X.f(['Первый вклад взял номер **1001**.', 'Кредит — в другую таблицу, но номер берёт из **того же** счётчика: 1002.', 'Снова вклад: 1003. Номера в двух таблицах не повторяются.'][i], [dev(1002 + i), tab(X, W, 'Deposits', function (c) { return c[0] === n && dp[i] === 'Deposits' ? { s: 'ok', from: 'm/n' + n } : {}; }), tab(X, W, 'Credits', function (c) { return c[0] === n && dp[i] === 'Credits' ? { s: 'ok', from: 'm/n' + n } : {}; })], { hl: q, ask: i === 1 ? X.ask('Какой номер получит первый кредит?', ['1002', '1001', '1'], 'Счётчик один на обе таблицы.') : null }));
    });
    return done(sq, f);
  } };
})(typeof window !== 'undefined' ? window : globalThis);
