/* Анимации модуля 20: представления, временные объекты, схемы и синонимы.
   Состояния таблиц считает движок: X.work() выполняет настоящие команды на копии базы.
   Формат кадров — в начале js/app/scenekit.js. Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick, T = G.TSQL;
  // таблица на экране из ответа движка; ключ строки — первый столбец
  function tb(X, id, name, r, f, o) { return X.mark(X.t(id, name, r.cols, r.rows.map(function (c) { return { k: c[0], c: c }; })), f || null, o); }

  /* ---- Модуль: витрина и фотография ---- */
  M.m20 = { title: 'Витрина и фотография', params: { v: P('Что ставим', [['Представление — витрина', 'view'], ['#таблица — фотография', 'temp']]) }, build: function (X) {
    var view = X.p.v === 'view', icon = { 'Хлеб': '🍞', 'Молоко': '🥛', 'Сыр': '🧀', 'Мёд': '🍯' }, make = view ? "CREATE VIEW Витрина AS\nSELECT Товар FROM Склад\nWHERE Осталось > 0;" : "SELECT Товар INTO #Фото\nFROM Склад\nWHERE Осталось > 0;", read = 'SELECT Товар FROM ' + (view ? 'Витрина' : '#Фото') + ';', name = view ? '🪟 Витрина — окно на склад' : '📷 Фото на 9:00';
    var W = X.work("CREATE TABLE Склад (Товар nvarchar(20) PRIMARY KEY, Осталось int); INSERT INTO Склад VALUES (N'Хлеб', 3), (N'Молоко', 0), (N'Сыр', 5), (N'Мёд', 2);");
    function stock(hot) { return X.box('s', 'Склад — таблица', W.run('SELECT Товар, Осталось FROM Склад').rows.map(function (r) { return { k: 's' + r[0], t: icon[r[0]] + ' ' + r[0] + ': ' + r[1], s: hot && hot.indexOf(r[0]) >= 0 ? 'hot' : r[1] === '0' ? 'out' : '' }; })); }
    function shown(q) { return X.box('w', name, W.run(read).rows.map(function (r) { return { k: 'w' + r[0], t: icon[r[0]] + ' ' + r[0], s: q && q.indexOf(r[0]) >= 0 ? 'hot' : '', from: 'z/s' + r[0] }; }), view ? 'ok' : 'hot'); }
    var fr = [X.f('На складе четыре товара. Покупателю нужно видеть только то, что есть в наличии.', X.zones('z', [stock()]))];
    W.run(make);
    fr.push(X.f(view ? 'Делаем **витрину**: окно, через которое видно склад. Само окно ничего не хранит.' : 'Делаем **фотографию** полок: строки скопированы и лежат отдельно.', X.zones('z', [stock(), shown()]), { hl: make.split('\n')[0] }));
    W.run("UPDATE Склад SET Осталось = 0 WHERE Товар = N'Хлеб'; UPDATE Склад SET Осталось = 10 WHERE Товар = N'Молоко';");
    fr.push(X.f('Прошёл час. Хлеб раскупили, молоко привезли. На складе всё поменялось.', X.zones('z', [stock(['Хлеб', 'Молоко']), X.box('w', name, [], view ? 'ok' : 'hot')]), { hl: 'FROM Склад' }));
    fr.push(X.f(view ? 'Смотрим в витрину: сервер снова выполнил запрос к складу. Хлеба уже нет, молоко есть.' : 'Смотрим на фотографию: на ней всё ещё хлеб, а молока нет. Она помнит то, что было в 9:00.', X.zones('z', [stock(['Хлеб', 'Молоко']), shown(['Хлеб', 'Молоко'])]), { sql: make + '\n\n' + read, hl: read, ask: X.ask('Что мы увидим?', view ? ['Молоко есть, хлеба нет', 'Хлеб есть, молока нет'] : ['Хлеб есть, молока нет', 'Молоко есть, хлеба нет'], view ? 'Представление каждый раз читает таблицу заново.' : 'Временная таблица хранит скопированные строки.') }));
    fr.push(X.f(view ? 'Витрина нужна, когда важны **свежие** данные и одно правило на всех.' : 'Фотография нужна, когда результат считали долго и он понадобится **несколько раз**.', X.zones('z', [stock(), shown()])));
    return { sql: make, plain: true, frames: fr };
  } };

  L.m20l1 = { title: 'Окно в таблицу', params: { v: P('Что смотрим', [['Данные всегда свежие', 'fresh'], ['UPDATE через представление', 'upd'], ['WITH CHECK OPTION', 'chk'], ['SELECT * внутри', 'star']]) }, build: function (X) {
    var v = X.p.v, W = X.work("CREATE TABLE People (ID int PRIMARY KEY, Name nvarchar(20), City nvarchar(20)); INSERT INTO People VALUES (1, N'Асанов', N'Бишкек'), (2, N'Петрова', N'Ош'), (3, N'Токтоев', N'Бишкек'), (5, N'Исаева', N'Ош');");
    if (v === 'star') {
      var mk = 'CREATE VIEW vPeople AS\nSELECT * FROM People;', add = 'ALTER TABLE People ADD Phone varchar(20);', ref = "EXEC sp_refreshview 'vPeople';", base = function (h) { return tb(X, 'b', 'People', W.table('People'), null, h ? { hot: [3] } : {}); }, see = function (h) { return tb(X, 'w', 'vPeople', W.table('vPeople'), null, h ? { hot: [3] } : {}); };
      W.run(mk); var f = [X.f('Внутри представления звёздочка. Сервер записал: столбцы `ID`, `Name`, `City`.', [base(), see()], { hl: 'SELECT * FROM People' })];
      W.run(add); f.push(X.f('В таблицу добавили столбец `Phone`. В представлении его **нет**: список столбцов запомнен при создании.', [base(1), see()], { hl: add, ask: X.ask('Появится ли Phone в представлении?', ['Нет', 'Да'], 'Звёздочка раскрылась один раз, когда представление создавали.') }));
      W.run(ref); f.push(X.f('**sp_refreshview** перечитывает список. Надёжнее сразу перечислить столбцы по именам.', [base(1), see(1)], { hl: ref }));
      return { sql: mk + '\nGO\n' + add + '\nGO\n' + ref, plain: true, frames: f };
    }
    var chk = v === 'chk', make = "CREATE VIEW vOsh AS\nSELECT ID, Name, City FROM People\nWHERE City = N'Ош'" + (chk ? '\nWITH CHECK OPTION' : '') + ';';
    function look(f, g) { var r = W.table('vOsh'); return [tb(X, 'b', 'People — таблица', W.table('People'), f), tb(X, 'w', 'vOsh — представление', r, g || function (q) { return { from: 'b/' + q.k }; }, { result: true })]; }
    function links() { return W.table('vOsh').rows.map(function (r) { return { a: 'b/' + r[0], b: 'w/' + r[0] }; }); }
    var fr = [X.f('Таблица клиентов. Ошскому филиалу нужны только свои.', tb(X, 'b', 'People — таблица', W.table('People')), { hl: 'FROM People' })];
    W.run(make);
    fr.push(X.f('**Представление** — это запрос с именем. Каждая его строка — это строка таблицы, а не копия.', look(function (r) { return r.c[2] === 'Ош' ? { s: 'ok' } : { s: 'dim' }; }), { links: links(), hl: "WHERE City = N'Ош'" }));
    var cmd = { fresh: "UPDATE People SET City = N'Ош' WHERE ID = 3;", upd: "UPDATE vOsh SET Name = N'Исакова' WHERE ID = 5;", chk: "UPDATE vOsh SET City = N'Нарын' WHERE ID = 5;" }[v], id = v === 'fresh' ? '3' : '5', r = W.run(cmd), full = make + '\nGO\n' + cmd;
    if (v === 'fresh') fr.push(X.f('Токтоев переехал в Ош. Представление мы не трогали, а он в нём уже есть: запрос выполнился заново.', look(function (q) { return q.k === id ? { s: 'hot' } : {}; }), { sql: full, hl: cmd, links: links(), ask: X.ask('Токтоев переехал. Появится ли он в представлении?', ['Да, сразу', 'Нет, нужно создать его заново', 'Да, но только завтра'], 'Представление не хранит строк, поэтому и устареть не может.') }));
    else if (v === 'upd') fr.push(X.f('Меняем фамилию **через представление** — и она меняется в таблице. Других строк, кроме табличных, просто нет.', look(function (q) { return q.k === id ? { s: 'hot', hc: [1] } : {}; }, function (q) { return q.k === id ? { s: 'hot', hc: [1] } : {}; }), { sql: full, hl: cmd, links: links(), ask: X.ask('Где изменится фамилия?', ['В таблице People', 'Только в представлении', 'Нигде: будет ошибка'], 'Представление показывает строки таблицы, своих у него нет.') }));
    else fr.push(X.f('После правки строка перестала бы подходить под `WHERE`. **WITH CHECK OPTION** не разрешает: ошибка ' + r.err.number + '.', look(function (q) { return q.k === id ? { s: 'ok', tag: 'осталась' } : {}; }, function (q) { return q.k === id ? { s: 'out', tag: 'ошибка ' + r.err.number } : {}; }), { sql: full, hl: 'WITH CHECK OPTION', links: links(), ask: X.ask('Меняем Исаевой город на Нарын через представление «Ош». Что будет?', ['Ошибка, город останется', 'Город сменится, строка исчезнет из представления'], 'Для этого и дописали WITH CHECK OPTION.') }));
    fr.push(X.f({ fresh: 'Правило «кто считается ошским клиентом» записано в одном месте. Все отчёты берут его отсюда.', upd: 'Менять можно, если каждая строка представления — одна строка таблицы. С `GROUP BY` или `DISTINCT` будет ошибка 4406.', chk: 'Без этой строчки клиент уехал бы в Нарын и пропал из окна филиала.' }[v], look(), { links: links() }));
    return { sql: make, plain: true, frames: fr };
  } };

  L.m20l2 = { title: 'Сколько живёт временная таблица', params: { v: P('Что случилось', [['Прошли GO', 'go'], ['ROLLBACK', 'rb'], ['Второе окно', 'two']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'rb') {
      var W = X.work(), body = "CREATE TABLE #Log (Msg nvarchar(20));\nDECLARE @Log TABLE (Msg nvarchar(20));\n\nBEGIN TRAN;\nINSERT INTO #Log VALUES (N'шаг 1');\nINSERT INTO @Log VALUES (N'шаг 1');\n", cnt = "SELECT (SELECT COUNT(*) FROM #Log), (SELECT COUNT(*) FROM @Log);", a = X.work().run(body + cnt + ' ROLLBACK;').rows[0], b = W.run(body + 'ROLLBACK;\n' + cnt).rows[0];
      var pair = function (n, f) { return [X.t('t', '#Log — временная таблица', ['Msg'], n[0] === '1' ? [{ k: '1', c: ['шаг 1'], s: f ? 'hot' : '' }] : []), X.t('v', '@Log — табличная переменная', ['Msg'], n[1] === '1' ? [{ k: '1', c: ['шаг 1'], s: f ? 'hot' : '' }] : [])]; };
      return { sql: body + 'ROLLBACK;', plain: true, frames: [X.f('Два журнала: временная таблица и табличная переменная. Пока пустые.', pair(['0', '0']), { hl: 'CREATE TABLE #Log' }),
        X.f('Внутри транзакции пишем в оба по одной строке.', pair(a, 1), { hl: 'BEGIN TRAN;' }),
        X.f('**ROLLBACK** отменил изменения в `#Log`. А `@Log` откат не касается: строка на месте.', pair(b), { hl: 'ROLLBACK;', ask: X.ask('Транзакцию отменили. Где строка останется?', ['Только в @Log', 'Только в #Log', 'В обоих', 'Нигде'], 'Табличная переменная не участвует в откате.') }),
        X.f('Поэтому журнал «что успели сделать до ошибки» ведут в табличной переменной.', pair(b))] };
    }
    if (v === 'two') {
      var W2 = X.work('CREATE TABLE Common (N int);'), S2 = T.newSession(W2.db, { write: true }), run2 = function (q) { return T.execute(q, W2.db, { session: S2 }); };
      W2.run('CREATE TABLE #Report (N int); INSERT INTO #Report VALUES (100);'); var no = run2('SELECT N FROM #Report').error; run2('CREATE TABLE #Report (N int); INSERT INTO #Report VALUES (7);');
      var n1 = W2.run('SELECT N FROM #Report').rows[0][0], n2 = run2('SELECT N FROM #Report').results[0].rows[0][0], z = function (p, q, h) { return X.zones('z', [X.box('a', '🖥 Окно Асель', p, h === 1 ? 'hot' : ''), X.box('b', '🖥 Окно Бакыта', q, h === 2 ? 'hot' : '')]); }, one = { k: 'r1', t: '#Report: ' + n1 };
      return { sql: 'CREATE TABLE #Report (N int);\nINSERT INTO #Report VALUES (…);\nSELECT N FROM #Report;', plain: true, frames: [X.f('Асель создала `#Report` в своём окне SSMS. Окно запроса — это отдельный **сеанс**.', z([one], [], 1), { hl: 'CREATE TABLE #Report (N int);' }),
        X.f('Бакыт в своём окне её не видит: ошибка ' + no.number + ', такого объекта нет.', z([one], [{ k: 'e', t: '✕ ошибка ' + no.number, s: 'out' }], 2), { hl: 'SELECT N FROM #Report;', ask: X.ask('Прочитает ли Бакыт таблицу Асель?', ['Нет', 'Да'], 'Таблица с одной решёткой видна только сеансу, который её создал.') }),
        X.f('Он может создать свою `#Report` — и они не помешают друг другу. У каждого свои строки.', z([one], [{ k: 'r2', t: '#Report: ' + n2 }], 2), { hl: 'INSERT INTO #Report VALUES (…);' }),
        X.f('Закрыли окно — таблица удалилась сама. А `##Report` с двумя решётками была бы одна на всех.', z([], [{ k: 'r2', t: '#Report: ' + n2 }]))] };
    }
    // что доживёт: команды идут в одном сеансе, каждый вызов W3.run — отдельный пакет
    var W3 = X.work(), alive = {}, pack = 'WITH c AS (SELECT 1 AS n) SELECT n FROM c;\nDECLARE @t TABLE (n int);\nCREATE TABLE #t (n int);\nCREATE TABLE T (n int);\n', names = ['CTE c', '@t', '#t', 'T'], q = ['SELECT * FROM c', 'SELECT * FROM @t', 'SELECT * FROM #t', 'SELECT * FROM T'];
    alive.next = q.map(function (s) { return !X.work().run(pack + s).err; }); W3.run(pack); alive.go = q.map(function (s) { return !W3.run(s).err; }); var S4 = T.newSession(W3.db, { write: true }); alive.win = q.map(function (s) { return !T.execute(s, W3.db, { session: S4 }).error; });
    var head = { next: 'Следующая команда', go: 'После GO', win: 'Другое окно' }, tab = function (ks) { return X.t('t', 'Кто ещё жив', ['Объект'].concat(ks.map(function (k) { return head[k]; })), names.map(function (n, i) { var last = ks[ks.length - 1]; return { k: 'o' + i, c: [n].concat(ks.map(function (k) { return alive[k][i] ? '✓' : '✕'; })), hc: ks.length ? [ks.length] : null, s: last ? (alive[last][i] ? 'ok' : 'out') : '' }; })); };
    return { sql: pack + 'GO', plain: true, frames: [X.f('Четыре способа сохранить промежуточный результат. Кто сколько проживёт?', tab([]), { hl: 'WITH c AS (SELECT 1 AS n) SELECT n FROM c;' }),
      X.f('Уже следующая команда не видит **CTE**: он жил только внутри своего запроса.', tab(['next']), { hl: 'DECLARE @t TABLE (n int);' }),
      X.f('**GO** закончил пакет. Табличная переменная исчезла вместе с ним, `#t` осталась.', tab(['next', 'go']), { hl: 'GO', ask: X.ask('Кто переживёт GO?', ['#t и обычная таблица', 'Все, кроме CTE', 'Только обычная таблица'], '@t — переменная, а переменные живут до конца пакета.') }),
      X.f('В другом окне видна только обычная таблица. `#t` принадлежит одному сеансу и исчезнет, когда вы закроете окно.', tab(['next', 'go', 'win']))] };
  } };

  L.m20l3 = { title: 'Адреса и ярлыки', params: { v: P('Что смотрим', [['Синоним', 'syn'], ['Схемы', 'sch']]) }, build: function (X) {
    if (X.p.v === 'syn') {
      var W = X.work("CREATE TABLE Ops2025 (N int, Amount int); CREATE TABLE Ops2026 (N int, Amount int); INSERT INTO Ops2025 VALUES (1, 500), (2, 900); INSERT INTO Ops2026 VALUES (1, 70);"), one = 'CREATE SYNONYM CurrentOps FOR Ops2025;', two = 'DROP SYNONYM CurrentOps;\nCREATE SYNONYM CurrentOps FOR Ops2026;', sel = 'SELECT SUM(Amount) FROM CurrentOps;';
      var a = tb(X, 'a', 'Ops2025', W.table('Ops2025')), b = tb(X, 'b', 'Ops2026', W.table('Ops2026')), lab = function (t) { return X.t('s', 'Ярлык', ['CurrentOps указывает на'], [{ k: 's', c: [t], s: 'hot' }]); }, base = function () { return W.run('SELECT base_object_name FROM sys.synonyms').rows[0][0].replace(/[\[\]]/g, '').replace(/^dbo\./, ''); };
      W.run(one); var t1 = base(), s1 = W.run(sel).rows[0][0]; W.run(two); var t2 = base(), s2 = W.run(sel).rows[0][0], sql = one + '\n' + sel + '\n\n' + two + '\n' + sel;
      return { sql: sql, plain: true, frames: [X.f('Операции каждого года лежат в своей таблице. Программа хочет просто «текущие операции».', [a, b]),
        X.f('**Синоним** — ярлык. Программа читает `CurrentOps`, а попадает в `' + t1 + '`: сумма ' + s1 + '.', [a, lab(t1), b], { hl: one, links: a.rows.map(function (r) { return { a: 's/s', b: 'a/' + r.k }; }) }),
        X.f('Наступил новый год. Ярлык удалили и создали заново — теперь он ведёт в `' + t2 + '`.', [a, lab(t2), b], { hl: two, links: b.rows.map(function (r) { return { a: 's/s', b: 'b/' + r.k }; }) }),
        X.f('Запрос программы не изменился ни на букву, а сумма другая: **' + s2 + '**.', [a, lab(t2), b], { sql: two + '\n' + sel, hl: sel, links: b.rows.map(function (r) { return { a: 's/s', b: 'b/' + r.k }; }), ask: X.ask('Что вернёт тот же SELECT теперь?', [s2, s1, 'Ошибку'], 'Синоним подставляет другое имя таблицы, запрос менять не нужно.') })] };
    }
    var Q = X.work('CREATE TABLE Loans (N int); CREATE TABLE LoansOld (N int); CREATE TABLE repTotals (N int); CREATE TABLE tmpImport (N int);'), mk = ['archive', 'report', 'staging'], cr = mk.map(function (s) { return 'CREATE SCHEMA ' + s + ';\nGO'; }).join('\n'), mv = ['ALTER SCHEMA archive TRANSFER dbo.LoansOld;', 'ALTER SCHEMA report TRANSFER dbo.repTotals;', 'ALTER SCHEMA staging TRANSFER dbo.tmpImport;'];
    var where = function (hot) { var r = Q.run('SELECT TABLE_NAME, TABLE_SCHEMA FROM INFORMATION_SCHEMA.TABLES').rows, sc = Q.run("SELECT name FROM sys.schemas WHERE name IN ('dbo', 'archive', 'report', 'staging')").rows.map(function (x) { return x[0]; }), ic = { dbo: '🏢', archive: '🗄', report: '📊', staging: '📥' }, ours = ['Loans', 'LoansOld', 'repTotals', 'tmpImport']; return X.zones('z', ['dbo'].concat(mk).filter(function (s) { return sc.indexOf(s) >= 0; }).map(function (s) { return X.box(s, ic[s] + ' ' + s, r.filter(function (t) { return t[1] === s && ours.indexOf(t[0]) >= 0; }).map(function (t) { return { k: t[0], t: t[0], s: t[0] === hot ? 'hot' : '' }; })); })); };
    var fr = [X.f('Всё лежит в одной куче `dbo`: рабочие таблицы, архив, отчёты, черновики загрузки.', where())];
    mk.forEach(function (s) { Q.run('CREATE SCHEMA ' + s); }); fr.push(X.f('**Схема** — отдел внутри базы. Создаём три новых.', where(), { hl: 'CREATE SCHEMA archive;' }));
    Q.run(mv[0]); fr.push(X.f('**TRANSFER** переносит таблицу в другую схему. Строки не копируются, меняется только адрес: теперь это `archive.LoansOld`.', where('LoansOld'), { hl: mv[0], ask: X.ask('Как теперь прочитать LoansOld?', ['SELECT * FROM archive.LoansOld', 'SELECT * FROM dbo.LoansOld', 'Никак, таблица удалена'], 'Полное имя — схема, точка, имя таблицы.') }));
    Q.run(mv[1]); Q.run(mv[2]); fr.push(X.f('По имени сразу видно, что это: `staging.tmpImport` — сырая загрузка, `report.repTotals` — отчёты. И права удобно выдавать на целый отдел.', where(), { hl: mv[2] }));
    return { sql: cr + '\n\n' + mv.join('\n'), plain: true, frames: fr };
  } };
})(typeof window !== 'undefined' ? window : globalThis);
