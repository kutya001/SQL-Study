/* Анимации модуля 16: INSERT, UPDATE, DELETE, безопасная правка. Данные меняет движок (X.work), здесь — только порядок показа.
   Формат кадров — в начале js/app/scenekit.js. Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick;
  // Таблица, какой она стала в рабочей копии W; ключ строки — первый столбец, f(ячейки) — отметки строки
  function tab(X, W, name, f, o) {
    var r = W.table(name), t = X.t(name, name, r.cols, r.rows.map(function (c) { return Object.assign({ k: c[0], c: c }, f ? f(c) : {}); }), o);
    return t;
  }
  function done(sql, frames) { return { sql: sql, plain: true, frames: frames }; }
  function has(list, k) { return list.indexOf(k) >= 0; }

  /* ==================== Модуль: ценники на полке ==================== */
  M.m16 = { title: 'Ценники на полке', db: { Полка: { cols: 'Товар text, Цена int', pk: 'Товар', rows: [['Молоко', 95], ['Хлеб', 35], ['Сахар', 110], ['Чай', 180]] } },
    params: { v: P('Что делаем', [['Новый ценник', 'upd'], ['Новый товар', 'ins'], ['Снять с полки', 'del'], ['Забыли WHERE', 'all']]) }, build: function (X) {
      var v = X.p.v, W = X.work(), pic = { Молоко: '🥛', Хлеб: '🍞', Сахар: '🍚', Чай: '🍵', Рис: '🌾' };
      function shelf(f, more) { return X.zones('z', [X.box('p', 'Полка — таблица', W.table('Полка').rows.map(function (r) { return Object.assign({ k: r[0], t: pic[r[0]] + ' ' + r[0] + ' · ' + r[1] }, f ? f(r) : {}); }))].concat(more || [])); }
      function only(k, s) { return function (r) { return { s: r[0] === k ? s : '' }; }; }
      var sql = { upd: "UPDATE Полка\nSET Цена = 105\nWHERE Товар = N'Молоко';", ins: "INSERT INTO Полка (Товар, Цена)\nVALUES (N'Рис', 120);", del: "DELETE FROM Полка\nWHERE Товар = N'Сахар';", all: 'UPDATE Полка\nSET Цена = 105;' }[v];
      var fr = [X.f('Полка в магазине — это **таблица**. Товар с ценником — строка. До сих пор мы только смотрели на полку, теперь будем её менять.', shelf())];
      if (v === 'ins') {
        fr.push(X.f('**INSERT** — новый товар. В руках коробка с готовым ценником: название и цена.', shelf(null, [X.box('h', 'В руках', [{ k: 'n', t: '🌾 Рис · 120' }], 'hot')]), { hl: "(N'Рис', 120)" }));
        W.run(sql);
        fr.push(X.f('Товар встал на полку. Остальные ценники никто не трогал.', shelf(function (r) { return r[0] === 'Рис' ? { s: 'ok', from: 'z/n' } : {}; }), { hl: 'INSERT INTO Полка', ask: X.ask('Что станет с остальными товарами?', ['Ничего', 'Сдвинутся по цене', 'Цены обнулятся'], 'INSERT только добавляет строки.') }));
      } else if (v === 'del') {
        fr.push(X.f('**DELETE** — снять товар с полки. Правило **WHERE** говорит, какой именно.', shelf(only('Сахар', 'hot')), { hl: "WHERE Товар = N'Сахар'" }));
        W.run(sql);
        fr.push(X.f('Сахара нет вместе с ценником: строка удалена целиком. Стереть только цену — это уже работа для `UPDATE`.', shelf(null, [X.box('x', 'Убрано', [{ k: 'gone', t: '🍚 Сахар · 110', s: 'out', from: 'z/Сахар' }], 'out')]), { hl: 'DELETE FROM Полка', ask: X.ask('Сколько товаров останется на полке?', ['3', '4', '0'], 'Правилу подошёл только один.') }));
      } else {
        fr.push(v === 'upd' ? X.f('Молоко подорожало. **WHERE** — какой ценник менять. Подходит один.', shelf(only('Молоко', 'hot')), { hl: "WHERE Товар = N'Молоко'" })
          : X.f('Молоко подорожало до 105. Продавец сказал помощнику: «Поставь цену 105». И **не сказал, где**.', shelf(function () { return { s: 'hot' }; }), { hl: 'SET Цена = 105' }));
        W.run(sql);
        fr.push(v === 'upd' ? X.f('**UPDATE** заклеил один ценник. Старая цена нигде не осталась.', shelf(only('Молоко', 'ok')), { hl: 'SET Цена = 105', ask: X.ask('Сколько ценников изменится?', ['Один', 'Все', 'Ни одного'], 'Только тот, что назван в WHERE.') })
          : X.f('Теперь вся полка по 105: и хлеб, и чай. Помощник сделал ровно то, что просили. Сервер тоже не переспросит.', shelf(function () { return { s: 'out' }; }), { ask: X.ask('Сколько ценников изменится?', ['Все четыре', 'Один', 'Спросит, какой'], 'Условия нет — команда касается каждой строки.') }));
      }
      return done(sql, fr);
    } };

  /* ==================== Урок 1: INSERT ==================== */
  L.m16l1 = { title: 'Как строка попадает в таблицу', db: { Cards: { cols: 'CardID int, Owner text, Status text', pk: 'CardID', rows: [[1, 'Асанов', 'Активна'], [2, 'Петрова', 'Активна'], [3, 'Ким', 'Закрыта']] } },
    params: { v: P('Вставка', [['Одна строка', 'one'], ['Ошибка в одной из двух', 'bad'], ['Чего не назвали', 'def'], ['INSERT … SELECT', 'sel']]) }, build: function (X) {
      var v = X.p.v, W = X.work("CREATE TABLE Requests (ID int IDENTITY(1,1) PRIMARY KEY, Topic nvarchar(50) NOT NULL, Status nvarchar(20) NOT NULL DEFAULT N'Новая', Note nvarchar(50) NULL); INSERT INTO Requests (Topic) VALUES (N'Справка'); CREATE TABLE Calls (ClientID int PRIMARY KEY, Phone nvarchar(50));");
      function vals(cols, rows, f) { return X.t('v', 'VALUES — что кладём', cols, rows.map(function (c, i) { return Object.assign({ k: 'n' + i, c: c }, f ? f(i) : {}); })); }
      if (v === 'sel') {
        var ss = "INSERT INTO Calls (ClientID, Phone)\nSELECT ClientID, Phone\nFROM Clients\nWHERE City = N'Бишкек'\n  AND Phone IS NOT NULL;", c = X.src('Clients', ['LastName', 'City', 'Phone']), ok = X.col("SELECT ClientID FROM Clients WHERE City = N'Бишкек' AND Phone IS NOT NULL"), f1 = tab(X, W, 'Calls');
        W.run(ss);
        return done(ss, [X.f('Нужен список на обзвон. Писать `VALUES` для каждого клиента долго, а строки в базе уже есть.', [c, f1], { hl: 'INSERT INTO Calls (ClientID, Phone)' }),
          X.f('Сначала выполняется **SELECT**. Он отобрал клиентов из Бишкека, у которых есть телефон.', [X.mark(c, function (r) { return has(ok, r.k) ? { s: 'ok' } : { s: 'out' }; }), f1], { hl: "SELECT ClientID, Phone\nFROM Clients\nWHERE City = N'Бишкек'\n  AND Phone IS NOT NULL", ask: { pick: 'Нажмите на строки, которые попадут в список' } }),
          X.f('Всё, что вернул запрос, **INSERT** положил в таблицу `Calls`. Клиенты остались на месте: их скопировали, а не перенесли.', [X.mark(c, null), tab(X, W, 'Calls', function (r) { return { s: 'ok', from: 'Clients/' + r[0] }; })], { hl: 'INSERT INTO Calls (ClientID, Phone)' })]);
      }
      if (v === 'def') {
        var sd = "INSERT INTO Requests (Topic)\nVALUES (N'Жалоба');", b = tab(X, W, 'Requests'), one = vals(['Topic'], [['Жалоба']]); W.run(sd);
        var a = tab(X, W, 'Requests', function (r) { return r[1] === 'Жалоба' ? { s: 'hot', from: 'v/n0', hc: [1] } : {}; });
        function part(n) { return X.mark(a, function (r) { return r.c[1] === 'Жалоба' ? { s: 'hot', hc: [0, 2, 3].slice(0, n), c: r.c.map(function (x, i) { return i === 1 || has([0, 2, 3].slice(0, n), i) ? x : '…'; }) } : {}; }); }
        return done(sd, [X.f('В таблице обращений четыре столбца, а мы назвали только один: тему.', [b, one], { hl: '(Topic)' }),
          X.f('Тема легла на своё место. Остальное сервер заполняет сам.', part(0), { hl: "VALUES (N'Жалоба')" }),
          X.f('Номер даёт счётчик **IDENTITY**: был 1, станет 2.', part(1)),
          X.f('У статуса есть **DEFAULT** — значение по умолчанию «Новая».', part(2), { ask: X.ask('Что окажется в столбце Status?', ['Новая', 'NULL', 'Пустая строка'], 'У столбца задано значение по умолчанию. Такое же стоит у первой заявки.') }),
          X.f('У примечания значения по умолчанию нет, но `NULL` разрешён. Был бы запрещён — вышла бы ошибка 515.', part(3), { ask: X.ask('А в столбце Note?', ['NULL', '0', 'Ошибка'], 'Нет ни значения, ни DEFAULT — остаётся NULL.') })]);
      }
      var two = v === 'bad', sql = "INSERT INTO Cards (CardID, Owner, Status)\nVALUES (4, N'Исаева', N'Активна')" + (two ? ",\n       (2, N'Орозов', N'Активна');" : ';'), rows = [['4', 'Исаева', 'Активна'], ['2', 'Орозов', 'Активна']].slice(0, two ? 2 : 1), was = tab(X, W, 'Cards');
      var r = W.run(sql), now = tab(X, W, 'Cards', function (c) { return c[0] === '4' ? { s: 'ok', from: 'v/n0' } : {}; });
      var cols = ['CardID', 'Owner', 'Status'], fr = [X.f('Таблица карт: три строки. Номер `CardID` не должен повторяться — это первичный ключ.', was, { hl: 'INSERT INTO Cards (CardID, Owner, Status)' }),
        X.f(two ? 'В `VALUES` две строки. Каждая — в своих скобках.' : 'В `VALUES` — новая строка. Первое значение пойдёт в первый названный столбец, второе — во второй.', [was, vals(cols, rows)], { hl: "(4, N'Исаева', N'Активна')" })];
      if (!two) {
        fr.push(X.f('Сервер проверил: номер 4 свободен, обязательные столбцы заполнены. Строка добавлена.', now, { ask: X.ask('Сколько строк станет в таблице?', ['4', '3', '1'], 'Было три, добавилась одна.') }));
        return done(sql, fr);
      }
      fr.push(X.f('Проверка ключа: номер 4 свободен, а номер 2 уже занят Петровой.', [X.mark(was, function (q) { return q.k === '2' ? { s: 'hot' } : {}; }), vals(cols, rows, function (i) { return i ? { s: 'out', tag: 'занят' } : { s: 'ok', tag: 'свободен' }; })], { hl: "(2, N'Орозов', N'Активна')", links: [{ a: 'v/n1', b: 'Cards/2' }] }));
      fr.push(X.f('Не добавилась **ни одна**: команда выполняется целиком или никак. Ошибка ' + r.err.number + ' называет номер, который повторился.', [now, X.big('Ошибка ' + r.err.number + ': ключ (2) уже есть', 'out')], { ask: X.ask('Сколько строк добавится?', ['Ни одной', 'Одна — та, что без ошибки', 'Две'], 'Одна плохая строка отменяет всю команду.') }));
      return done(sql, fr);
    } };

  /* ==================== Урок 2: UPDATE ==================== */
  L.m16l2 = { title: 'Что меняет UPDATE', db: { NewPay: { cols: 'ID int, Pay int', pk: 'ID', rows: [[2, 65], [5, 58]] }, Rates: { cols: 'ID int, MinRate int, MaxRate int', pk: 'ID', rows: [[1, 24, 18], [2, 10, 14]] } },
    params: { v: P('Команда', [['С условием', 'w'], ['CASE', 'case'], ['Из другой таблицы', 'join'], ['Обмен столбцов', 'swap']]) }, build: function (X) {
      var v = X.p.v, W = X.work('ALTER TABLE Staff DROP COLUMN Bonus; ALTER TABLE Staff DROP COLUMN ManagerID;');
      var sql = { w: "UPDATE Staff\nSET Salary = Salary + 10\nWHERE Dept = N'ИТ';", case: "UPDATE Staff\nSET Salary = CASE\n  WHEN Salary < 60 THEN Salary + 20\n  WHEN Salary < 90 THEN Salary + 10\n  ELSE Salary\nEND;", join: 'UPDATE s\nSET Salary = n.Pay\nFROM Staff s\nJOIN NewPay n ON n.ID = s.EmployeeID;', swap: 'UPDATE Rates\nSET MinRate = MaxRate,\n    MaxRate = MinRate\nWHERE ID = 1;' }[v];
      var name = v === 'swap' ? 'Rates' : 'Staff', b = tab(X, W, name), list = v === 'join' ? tab(X, W, 'NewPay') : null; W.run(sql);
      var old = {}; b.rows.forEach(function (r) { old[r.k] = r.c; });
      var a = tab(X, W, name, function (c) { var h = []; c.forEach(function (x, i) { if (x !== old[c[0]][i]) h.push(i); }); return h.length ? { s: 'ok', hc: h, tag: h.map(function (i) { return old[c[0]][i]; }).join(' и ') + ' → ' + h.map(function (i) { return c[i]; }).join(' и ') } : {}; });
      var hit = a.rows.filter(function (r) { return r.s; }).map(function (r) { return r.k; });
      if (v === 'swap') return done(sql, [X.f('Ставки занесли наоборот: минимум 24, максимум 18. Их нужно поменять местами.', X.mark(b, function (r) { return r.k === '1' ? { s: 'hot', hc: [1, 2] } : {}; }), { hl: 'WHERE ID = 1' }),
        X.f('Сервер сначала **запоминает старую строку** и считает по ней обе формулы: `MinRate` = 18, `MaxRate` = 24.', [X.mark(b, function (r) { return r.k === '1' ? { s: 'hot', hc: [1, 2] } : {}; }), X.zones('n', [X.box('new', 'Новые значения по старой строке', [{ k: 'm1', t: 'MinRate = 18' }, { k: 'm2', t: 'MaxRate = 24' }], 'hot')])], { hl: 'SET MinRate = MaxRate,\n    MaxRate = MinRate' }),
        X.f('И только потом записывает оба значения сразу. Временная «третья» переменная не нужна.', a, { ask: X.ask('Что окажется в MaxRate?', ['24 — старый минимум', '18 — ведь MinRate уже стал 18', 'NULL'], 'Все формулы SET берут значения до изменения.') })]);
      if (v === 'join') return done(sql, [X.f('Пришёл приказ: новые оклады двух сотрудников лежат в отдельной таблице `NewPay`.', [b, list], { hl: 'JOIN NewPay n' }),
        X.f('**JOIN** находит каждому номеру из приказа своего сотрудника.', [X.mark(b, function (r) { return has(hit, r.k) ? { s: 'ok' } : { s: 'dim' }; }), X.mark(list, function () { return { s: 'ok' }; })], { hl: 'ON n.ID = s.EmployeeID', links: hit.map(function (k) { return { a: 'NewPay/' + k, b: 'Staff/' + k }; }) }),
        X.f('Новый оклад взят из пары. Кому пары не нашлось, того команда не заметила.', a, { hl: 'SET Salary = n.Pay', ask: X.ask('Сколько сотрудников изменится?', ['Двое', 'Все шестеро', 'Никто: нет WHERE'], 'Условием здесь служит соединение.') })]);
      if (v === 'case') return done(sql, [X.f('Повышение зависит от оклада: маленький поднимают сильнее, большой не трогают.', b, { hl: 'UPDATE Staff' }),
        X.f('Каждая строка идёт по веткам **CASE** сверху вниз и берёт первую подходящую.', X.mark(b, function (r) { var s = +r.c[3]; return { g: s < 60 ? 0 : s < 90 ? 1 : 2, tag: s < 60 ? '+20' : s < 90 ? '+10' : 'как было' }; }, { hot: [3] }), { hl: 'WHEN Salary < 60 THEN Salary + 20' }),
        X.f('**ELSE Salary** — «остальным оставить». Без него у Айгуль вместо оклада был бы `NULL`.', a, { hl: 'ELSE Salary', ask: X.ask('Каким станет оклад Айгуль, если убрать ELSE?', ['NULL', '90', '100'], 'Ни одна ветка не подошла — CASE возвращает NULL.') })]);
      return done(sql, [X.f('Отделу ИТ поднимают оклад на 10. Таблица до изменения:', b, { hl: 'UPDATE Staff' }),
        X.f('**WHERE** отобрал строки, как в обычном `SELECT`. Остальные команда не тронет.', X.mark(b, function (r) { return has(hit, r.k) ? { s: 'ok' } : { s: 'out' }; }), { hl: "WHERE Dept = N'ИТ'", ask: { pick: 'Нажмите на строки, которые изменятся' } }),
        X.f('У отобранных строк посчитано новое значение: старое плюс 10.', a, { hl: 'SET Salary = Salary + 10' }),
        X.f('Старых окладов в таблице больше нет. Поэтому сначала смотрят `SELECT` с тем же `WHERE`, а потом меняют.', X.mark(a, function () { return { s: '', tag: '' }; }), { sql: "SELECT *\nFROM Staff\nWHERE Dept = N'ИТ';", hl: "WHERE Dept = N'ИТ'" })]);
    } };

  /* ==================== Урок 3: DELETE и TRUNCATE ==================== */
  L.m16l3 = { title: 'Кто уйдёт, а кого не отпустят', db: {
    Owners: { cols: 'ID int, Name text', pk: 'ID', rows: [[1, 'Асанов'], [2, 'Петрова'], [3, 'Ким']] }, Accs: { cols: 'AccID int, OwnerID int, Balance int', pk: 'AccID', fk: { OwnerID: 'Owners.ID' }, rows: [[101, 1, 5000], [102, 1, 300], [103, 2, 1200]] },
    Mail: { cols: 'N int, Phone text, AddedOn text', rows: [[1, '0555 11', '1 сен'], [2, '0700 22', '3 сен'], [3, '0555 11', '10 окт'], [4, '0555 11', '25 окт'], [5, '0777 33', '11 окт']] } },
    params: { v: P('Случай', [['Внешний ключ не пускает', 'fk'], ['Правильный порядок', 'order'], ['DELETE и TRUNCATE', 'trunc'], ['Убрать повторы', 'dup']]) }, build: function (X) {
      var v = X.p.v, W = X.work('CREATE TABLE Queue (Num int IDENTITY(1,1), Service nvarchar(20)); INSERT INTO Queue (Service) VALUES (N\'Касса\'), (N\'Карты\'), (N\'Кредиты\');');
      if (v === 'dup') {
        var sq = 'WITH Numbered AS (\n  SELECT *, ROW_NUMBER() OVER (\n    PARTITION BY Phone ORDER BY N DESC) AS rn\n  FROM Mail\n)\nDELETE FROM Numbered\nWHERE rn > 1;', m = tab(X, W, 'Mail'), ph = [], num = X.run('SELECT N, ROW_NUMBER() OVER (PARTITION BY Phone ORDER BY N DESC) AS rn FROM Mail ORDER BY Phone, N DESC'), rn = {};
        num.rows.forEach(function (r) { rn[r[0]] = r[1]; }); m.rows.forEach(function (r) { if (!has(ph, r.c[1])) ph.push(r.c[1]); });
        var col = function (r) { return { g: ph.indexOf(r.c[1]) }; }, sorted = X.mark(m, col); sorted.rows = num.rows.map(function (q) { return sorted.rows.filter(function (r) { return r.k === q[0]; })[0]; });
        var nb = X.mark(sorted, function (r) { return { c: r.c.concat([rn[r.k]]), hc: [3] }; }, { cols: m.cols.concat(['rn']) }); W.run(sq);
        return done(sq, [X.f('Один телефон записан трижды. Удалить по `Phone` нельзя: исчезнут все три строки, а одна нужна.', X.mark(m, null, { hot: [1] }), { hl: 'FROM Mail' }),
          X.f('**PARTITION BY Phone** собирает строки с одинаковым телефоном в группы. Внутри группы новые записи стоят первыми.', sorted, { hl: 'PARTITION BY Phone ORDER BY N DESC' }),
          X.f('**ROW_NUMBER** нумерует строки в каждой группе заново: 1, 2, 3.', nb, { hl: 'ROW_NUMBER()' }),
          X.f('Номер 1 — самая свежая запись, она остаётся. Всё, что больше единицы, — повторы.', X.mark(nb, function (r) { return +r.c[3] > 1 ? { s: 'out' } : { s: 'ok' }; }), { hl: 'WHERE rn > 1', ask: X.ask('Сколько строк удалится?', ['2', '3', '4'], 'Номер больше единицы получили две строки.') }),
          X.f('Удаляли из CTE, а строки исчезли из таблицы `Mail`: CTE — это окно в неё.', tab(X, W, 'Mail'), { hl: 'DELETE FROM Numbered' })]);
      }
      if (v === 'trunc') {
        var s1 = "DELETE FROM Queue;\nINSERT INTO Queue (Service) VALUES (N'Касса');", s2 = "TRUNCATE TABLE Queue;\nINSERT INTO Queue (Service) VALUES (N'Касса');", q0 = tab(X, W, 'Queue'); W.run('DELETE FROM Queue'); var q1 = tab(X, W, 'Queue'); W.run("INSERT INTO Queue (Service) VALUES (N'Касса')"); var q2 = tab(X, W, 'Queue', function () { return { s: 'hot', hc: [0] }; });
        W.run('TRUNCATE TABLE Queue'); var q3 = tab(X, W, 'Queue'); W.run("INSERT INTO Queue (Service) VALUES (N'Касса')"); var q4 = tab(X, W, 'Queue', function () { return { s: 'ok', hc: [0] }; });
        return done(s1, [X.f('Талоны электронной очереди. Номер ставит счётчик, сейчас он дошёл до 3.', q0), X.f('**DELETE** без условия вычёркивает строки одну за другой. Таблица пустая, но счётчик помнит, где остановился.', q1, { hl: 'DELETE FROM Queue' }),
          X.f('Первый утренний талон получил номер **' + q2.rows[0].c[0] + '**.', q2, { hl: 'INSERT INTO Queue', ask: X.ask('Какой номер получит новый талон?', ['4', '1', '0'], 'DELETE не сбрасывает счётчик.') }),
          X.f('**TRUNCATE** не ходит по строкам: он освобождает место целиком и возвращает счётчик к началу.', q3, { sql: s2, hl: 'TRUNCATE TABLE Queue' }),
          X.f('Теперь первый талон — номер **' + q4.rows[0].c[0] + '**.', q4, { sql: s2, hl: 'INSERT INTO Queue', ask: X.ask('А теперь?', ['1', '5', '4'], 'После TRUNCATE счёт начинается заново.') })]);
      }
      var o = tab(X, W, 'Owners'), a = tab(X, W, 'Accs'), ln = [{ a: 'Accs/101', b: 'Owners/1' }, { a: 'Accs/102', b: 'Owners/1' }], hot = function (r) { return r.k === '1' ? { s: 'hot' } : {}; };
      if (v === 'fk') {
        var sf = 'DELETE FROM Owners\nWHERE ID = 1;', e = W.run(sf);
        return done(sf, [X.f('Удаляем клиента Асанова.', [X.mark(o, hot), a], { hl: 'WHERE ID = 1' }), X.f('Сервер смотрит, кто на него ссылается. В столбце `OwnerID` число 1 стоит у двух счетов.', [X.mark(o, hot), X.mark(a, function (r) { return r.c[1] === '1' ? { s: 'hot' } : {}; }, { hot: [1] })], { links: ln }),
          X.f('Если удалить клиента, его счета останутся ничьими. **Внешний ключ** этого не допускает: ошибка ' + e.err.number + ', все строки на месте.', [tab(X, W, 'Owners'), tab(X, W, 'Accs'), X.big('Ошибка ' + e.err.number + ': мешают строки Accs', 'out')], { ask: X.ask('Что сделает сервер?', ['Откажется удалять', 'Удалит и клиента, и счета', 'Удалит клиента, счета оставит'], 'Счёт без владельца — противоречие, и база его не пускает.') })]);
      }
      var so = 'DELETE FROM Accs\nWHERE OwnerID = 1;\n\nDELETE FROM Owners\nWHERE ID = 1;', fr = [X.f('Клиента держат два счёта. Значит, начинаем со счетов — с тех, кто **ссылается**.', [o, X.mark(a, function (r) { return r.c[1] === '1' ? { s: 'hot' } : {}; })], { links: ln })];
      W.run('DELETE FROM Accs WHERE OwnerID = 1'); fr.push(X.f('Счета удалены. На клиента больше никто не ссылается.', [X.mark(o, hot), tab(X, W, 'Accs')], { hl: 'DELETE FROM Accs\nWHERE OwnerID = 1', ask: X.ask('Что удалить первым?', ['Счета', 'Клиента'], 'Сначала тех, кто ссылается, потом того, на кого ссылаются.') }));
      W.run('DELETE FROM Owners WHERE ID = 1'); fr.push(X.f('Теперь клиент удаляется спокойно. Добавляют в обратном порядке: сначала клиент, потом его счета.', [tab(X, W, 'Owners'), tab(X, W, 'Accs')], { hl: 'DELETE FROM Owners\nWHERE ID = 1' }));
      return done(so, fr);
    } };

  /* ==================== Урок 4: безопасная правка ==================== */
  L.m16l4 = { title: 'Черновик, который можно отменить', params: { v: P('Чем закончим', [['ROLLBACK', 'rb'], ['COMMIT', 'cm'], ['Проверка @@ROWCOUNT', 'rc'], ['OUTPUT', 'out']]) }, build: function (X) {
    var v = X.p.v, W = X.work('ALTER TABLE Staff DROP COLUMN Bonus; ALTER TABLE Staff DROP COLUMN ManagerID; DELETE FROM Staff WHERE EmployeeID > 4;'), b = tab(X, W, 'Staff'), old = {}; b.rows.forEach(function (r) { old[r.k] = r.c[3]; });
    function mark(c) { return c[3] !== old[c[0]] ? { s: 'hot', hc: [3], tag: old[c[0]] + ' → ' + c[3] } : {}; }
    function note(t, s) { return X.zones('d', [X.box('d', '📝 Транзакция', t.map(function (x, i) { return { k: 's' + i, t: x }; }), s)]); }
    if (v === 'out') {
      var so = "UPDATE Staff\nSET Salary = Salary + 15\nOUTPUT deleted.FullName,\n       deleted.Salary AS Was,\n       inserted.Salary AS Now\nWHERE Dept = N'ИТ';", r = W.run(so), a = tab(X, W, 'Staff', mark), up = a.rows.filter(function (q) { return q.s; });
      return done(so, [X.f('Команда `UPDATE` обычно говорит только число: «затронуто строк: 2». А какие именно?', b, { hl: 'UPDATE Staff' }),
        X.f('Во время изменения у каждой строки есть две версии: **deleted** — до, **inserted** — после.', [X.t('del', 'deleted — было', ['FullName', 'Salary'], up.map(function (q) { return { k: q.k, c: [q.c[1], old[q.k]], from: 'Staff/' + q.k }; })), X.t('ins', 'inserted — стало', ['FullName', 'Salary'], up.map(function (q) { return { k: q.k, c: [q.c[1], q.c[3]], s: 'ok', from: 'Staff/' + q.k }; }))], { hl: 'deleted.Salary AS Was,\n       inserted.Salary AS Now' }),
        X.f('**OUTPUT** собирает из них отчёт. Отдельный `SELECT` не нужен, и ни одна изменённая строка не потеряется.', X.t('res', 'Результат', r.cols, r.rows.map(function (c, i) { return { k: up[i].k, c: c, from: 'del/' + up[i].k }; }), { result: true }), { hl: 'OUTPUT', ask: X.ask('Где искать оклад, который был до правки?', ['deleted.Salary', 'inserted.Salary', 'Нигде: он уже перезаписан'], 'deleted — строка до изменения, inserted — после.') })]);
    }
    if (v === 'rc') {
      var sr = "BEGIN TRANSACTION;\n\nUPDATE Staff SET Salary = 99\nWHERE Dept = N'Продажи';\n\nIF @@ROWCOUNT = 1 COMMIT;\nELSE ROLLBACK;", fr = [X.f('Нужно поправить оклад одному человеку. Скрипт заранее знает: строка должна быть **одна**.', b, { hl: '@@ROWCOUNT = 1' })];
      W.run('BEGIN TRANSACTION'); var n = W.run("UPDATE Staff SET Salary = 99 WHERE Dept = N'Продажи'; SELECT @@ROWCOUNT").rows[0][0];
      fr.push(X.f('Команда выполнена, но в отделе продаж двое. **@@ROWCOUNT** = ' + n + '.', [tab(X, W, 'Staff', mark), note(['UPDATE: строк ' + n], 'hot')], { hl: "UPDATE Staff SET Salary = 99\nWHERE Dept = N'Продажи'" })); W.run('ROLLBACK');
      fr.push(X.f('Два — не один, поэтому сработал **ROLLBACK**. Оклады прежние, а вы видите, что условие написано неточно.', [tab(X, W, 'Staff'), note(['отменено'], 'out')], { hl: 'ELSE ROLLBACK', ask: X.ask('Что сделает скрипт?', ['Отменит изменения', 'Сохранит изменения', 'Спросит у вас'], 'Условие «ровно одна строка» не выполнено.') }));
      return done(sr, fr);
    }
    var rb = v === 'rb', end = rb ? 'ROLLBACK;' : 'COMMIT;', sql = 'BEGIN TRANSACTION;\n\nUPDATE Staff\nSET Salary = 100;\n\n' + end, f = [X.f('**BEGIN TRANSACTION** — начали черновик. Пока это только обещание, что изменения можно отменить.', [b, note([], 'hot')], { hl: 'BEGIN TRANSACTION' })];
    W.run('BEGIN TRANSACTION'); W.run('UPDATE Staff SET Salary = 100');
    f.push(X.f(rb ? 'Забыли `WHERE`: оклад 100 получили все. Но черновик ещё открыт, сервер помнит прежние значения.' : 'Всем поставили оклад 100, как и просили. Пока это черновик: сервер помнит прежние значения.', [tab(X, W, 'Staff', mark), note(['UPDATE: строк 4'], 'hot')], { hl: 'UPDATE Staff\nSET Salary = 100' }));
    W.run(end);
    f.push(rb ? X.f('**ROLLBACK** — черновик порван. Все четыре оклада вернулись.', [tab(X, W, 'Staff', function () { return { s: 'ok' }; }), note(['отменено'], 'out')], { hl: end, ask: X.ask('Какими станут оклады после ROLLBACK?', ['Прежними: 90, 60, 80, 60', 'Останутся 100', 'NULL'], 'ROLLBACK возвращает всё к моменту BEGIN TRANSACTION.') })
      : X.f('**COMMIT** — черновик подписан. Прежних значений больше нет, и `ROLLBACK` теперь ничего не вернёт.', [tab(X, W, 'Staff', function () { return { s: 'ok' }; }), note(['сохранено'], 'ok')], { hl: end, ask: X.ask('Можно ли отменить изменения после COMMIT?', ['Нет, они сохранены', 'Да, командой ROLLBACK'], 'Отменить можно только открытый черновик.') }));
    return done(sql, f);
  } };
})(typeof window !== 'undefined' ? window : globalThis);
