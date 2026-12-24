/* Анимации модуля 23: функции (скалярные, табличные, APPLY) и триггеры (AFTER, INSTEAD OF, триггер базы).
   Формат кадров — в начале js/app/scenekit.js. Ответы функций, строки inserted и deleted, журналы считает движок (X.work).
   Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick;
  function rowsOf(list, f) { return list.map(function (r, i) { return Object.assign({ k: r[0], c: r }, f && f(r, i) ? f(r, i) : {}); }); }

  /* ==================== МОДУЛЬ ==================== */
  M.m23 = { title: 'Калькулятор, датчик и вахтёр', params: { v: P('Кто работает', [['Калькулятор — функция', 'func'], ['Датчик — триггер AFTER', 'trig'], ['Вахтёр — INSTEAD OF', 'inst']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'func') {
      var fee = function (s) { return X.val(s + ' / 100'); };
      return { sql: 'SELECT Сумма, dbo.Комиссия(Сумма)\nFROM Переводы', plain: true, frames: X.walk([['q', 'Переводы'], ['c', '🧮 Калькулятор', 'hot'], ['o', 'Отчёт', 'ok']], X.items([['1000', 1000], ['2500', 2500], ['400', 400]]).reduce(function (a, x) { return a.concat([{ k: x.k, t: x.t, v: x.v }]); }, []), function (x) {
        x.t = x.t + ' → ' + fee(x.v); return ['o', 'Сумма ' + x.v + ' зашла в калькулятор, вышла комиссия **' + fee(x.v) + '**. Сам перевод при этом не изменился.'];
      }, { start: '**Функция** — кнопка на калькуляторе: ввели число, получили ответ. Формула внутри одна на всех.', hl0: 'dbo.Комиссия(Сумма)', hl: 'dbo.Комиссия(Сумма)', askAt: 1, ask: X.ask('Комиссия — 1%. Сколько выйдет с 2500?', [fee(2500), '250', '2.5'], '2500 / 100.'), end: 'Три строки — три нажатия. На миллионе строк нажатий будет миллион, и об этом стоит помнить.' }) };
    }
    if (v === 'trig') {
      var log = [], z = function (door, hot) { return X.zones('z', [X.box('d', 'Дверь склада', door, hot === 0 ? 'hot' : ''), X.box('s', '📷 Датчик', [{ k: 'cam', t: hot === 1 ? '🔴 пишет' : '🟢 ждёт', s: hot === 1 ? 'hot' : '' }], hot === 1 ? 'hot' : ''), X.box('l', 'Журнал', log.map(function (t, i) { return { k: 'l' + i, t: t, s: 'ok' }; }), 'ok')]); };
      var f1 = X.f('На двери склада стоит датчик. Никто его не включает: он срабатывает **сам**, когда дверь открывают.', z([{ k: 'a', t: '🚪 закрыта' }]), { hl: 'AFTER UPDATE' });
      var f2 = X.f('Айбек вынес три коробки за один раз.', z([{ k: 'a', t: '🚪 открыта' }, { k: 'b', t: '📦📦📦 Айбек' }], 0), { hl: 'ON Склад' });
      log.push('Айбек: 3 коробки');
      var f3 = X.f('Датчик сработал **один раз** и записал сразу все три коробки. Один выход — одна запись о нём.', z([{ k: 'a', t: '🚪 открыта' }], 1), { hl: 'FROM inserted', ask: X.ask('Сколько раз сработает датчик?', ['Один', 'Три — по числу коробок', 'Ни разу'], 'Дверь открыли один раз. Так и триггер: один раз на команду.') });
      var f4 = X.f('Айбек мог забыть расписаться, а датчик не забудет. Поэтому журнал изменений поручают **триггеру**.', z([{ k: 'a', t: '🚪 закрыта' }]), {});
      return { sql: 'CREATE TRIGGER Датчик\nON Склад AFTER UPDATE AS\n    INSERT INTO Журнал\n    SELECT … FROM inserted', plain: true, frames: [f1, f2, f3, f4] };
    }
    var w = function (a, b, c, d) { return X.zones('z', [X.box('p', 'Просьба', a, a.length ? 'hot' : ''), X.box('g', '💂 Вахтёр', b, b.length ? 'hot' : ''), X.box('t', 'Мусор', c, 'out'), X.box('k', 'Кладовка', d, d.length ? 'ok' : '')]); }, ch = [{ k: 'ch', t: '🪑 старый стул' }];
    return { sql: 'CREATE TRIGGER Вахтёр\nON Мебель INSTEAD OF DELETE AS\n    UPDATE Мебель SET Списано = 1 …', plain: true, frames: [
      X.f('Стул просят выбросить. Но на нём инвентарный номер, и в документах он ещё числится.', w(ch, [], [], []), { hl: 'ON Мебель' }),
      X.f('Вахтёр останавливает у двери: «Выбрасывать нельзя». Просьбу он выполняет **по-своему**.', w([], ch, [], []), { hl: 'INSTEAD OF DELETE' }),
      X.f('Стул уехал в кладовку с пометкой «списано». В мусор ничего не попало.', w([], [], [], [{ k: 'ch', t: '🪑 старый стул · списано', s: 'ok' }]), { hl: 'UPDATE Мебель SET Списано = 1', ask: X.ask('Где окажется стул?', ['В кладовке', 'В мусоре', 'И там, и там'], 'INSTEAD OF — «вместо»: само удаление не выполняется.') }),
      X.f('Так работает **INSTEAD OF**: просили `DELETE`, а выполнился код триггера.', w([], [], [], [{ k: 'ch', t: '🪑 старый стул · списано', s: 'ok' }]), {})] };
  } };

  /* ==================== УРОКИ ==================== */
  L.m23l1 = { title: 'Функция считает по одной строке', params: { v: P('Что внутри', [['Формула', 'calc'], ['Запрос в функции', 'query'], ['Одно соединение', 'join']]) }, build: function (X) {
    var v = X.p.v, W = X.work(), three = 'ClientID <= 4';
    if (v === 'calc') {
      var df = 'CREATE FUNCTION dbo.Fee (@Sum int) RETURNS int AS\nBEGIN\n    RETURN @Sum / 100;\nEND;', q1 = 'SELECT AccountID, Balance, dbo.Fee(Balance) AS Fee\nFROM Accounts;';
      W.run(df); var rs = W.run(q1), fr1 = [X.f('Функция `dbo.Fee` считает один процент. Таблиц внутри нет, только формула.', X.t('a', 'Accounts', ['AccountID', 'Balance'], rowsOf(rs.rows.map(function (r) { return r.slice(0, 2); }))), { hl: 'RETURN @Sum / 100' })];
      [0, 1].forEach(function (i) { fr1.push(X.f((i ? 'Следующая строка — новый вызов: ' : 'Первая строка: значение `Balance` попало в `@Sum`. ') + rs.rows[i][1] + ' / 100 = **' + rs.rows[i][2] + '**.', X.t('a', 'Accounts', rs.cols, rowsOf(rs.rows, function (r, j) { return { c: r.slice(0, 2).concat(j <= i ? r[2] : '…'), s: j === i ? 'hot' : '', hc: j === i ? [2] : null }; })), { hl: 'dbo.Fee(Balance)', ask: i ? X.ask('Сколько раз сервер вызовет функцию на пяти строках?', ['5', '1', '2'], 'По одному вызову на строку.') : null })); });
      fr1.push(X.f('Ответ готов. Деление — дело мгновенное, такая функция не мешает.', X.t('a', 'Результат', rs.cols, rowsOf(rs.rows), { result: true }), { hl: q1.split('\n')[0] }));
      return { sql: df + '\nGO\n' + q1, plain: true, frames: fr1 };
    }
    var cl = X.q('Clients', 'Clients', 'SELECT ClientID, ClientID, LastName FROM Clients WHERE ' + three), ac = X.src('Accounts', ['AccountID', 'ClientID']), cnt = function (n, s) { return X.big('чтений Accounts: ' + n, s || (n ? 'hot' : ''), null, 'n'); };
    if (v === 'join') {
      var qj = 'SELECT c.ClientID, c.LastName, COUNT(a.AccountID) AS Cnt\nFROM Clients c\nLEFT JOIN Accounts a ON a.ClientID = c.ClientID\nWHERE c.' + three + '\nGROUP BY c.ClientID, c.LastName;', rj = X.run(qj);
      return { sql: qj, final: 'res', frames: [X.f('Тот же отчёт без функции: сколько счетов у каждого клиента.', [cl, ac, cnt(0)], { hl: 'FROM Clients c' }),
        X.f('Сервер читает `Accounts` **один раз** и сразу раскладывает все счета по клиентам.', [X.mark(cl, null, { hot: [0] }), X.mark(ac, function (r) { return +r.c[1] <= 4 ? { s: 'ok' } : { s: 'dim' }; }, { hot: [1] }), cnt(1, 'ok')], { hl: 'LEFT JOIN Accounts a ON a.ClientID = c.ClientID', links: ac.rows.filter(function (r) { return +r.c[1] <= 4; }).map(function (r) { return { a: 'Clients/' + r.c[1], b: 'Accounts/' + r.k }; }) }),
        X.f('Результат тот же, а таблицу прочитали один раз — хоть для четырёх клиентов, хоть для миллиона.', [X.t('res', 'Результат', rj.cols, rj.rows.map(function (r) { return { k: r[0], c: r, from: 'Clients/' + r[0] }; }), { result: true }), cnt(1, 'ok')], { hl: 'COUNT(a.AccountID)', ask: X.ask('Клиентов стало миллион. Сколько раз сервер прочитает Accounts при соединении?', ['Один', 'Миллион', 'Четыре'], 'Соединение работает сразу со всеми строками.') })] };
    }
    var dq = 'CREATE FUNCTION dbo.Cnt (@ID int) RETURNS int AS\nBEGIN\n    RETURN (SELECT COUNT(*) FROM Accounts WHERE ClientID = @ID);\nEND;', q2 = 'SELECT ClientID, LastName, dbo.Cnt(ClientID) AS Cnt\nFROM Clients\nWHERE ' + three + ';';
    W.run(dq); var r2 = W.run(q2), fr = [X.f('Внутри этой функции — **запрос к таблице**. Снаружи этого не видно.', [cl, ac, cnt(0)], { hl: 'SELECT COUNT(*) FROM Accounts WHERE ClientID = @ID' })];
    r2.rows.forEach(function (row, i) { fr.push(X.f('**' + row[1] + '**: функция просмотрела `Accounts` и нашла ' + row[2] + '.' + (i === 0 ? ' Это первое чтение таблицы.' : i === r2.rows.length - 1 ? ' Чтений столько же, сколько клиентов.' : ' Таблицу читаем **заново**.'), [X.t('Clients', 'Clients', ['ClientID', 'LastName', 'Cnt'], rowsOf(r2.rows, function (r, j) { return { c: r.slice(0, 2).concat(j <= i ? r[2] : '…'), s: j === i ? 'hot' : '', hc: j === i ? [2] : null }; })), X.mark(ac, function (r) { return r.c[1] === row[0] ? { s: 'ok' } : { s: 'dim' }; }), cnt(i + 1)], { hl: 'dbo.Cnt(ClientID)', ask: i === 1 ? X.ask('Сколько всего раз сервер прочитает Accounts?', ['4', '1', '2'], 'По разу на каждого клиента, а их четыре.') : null })); });
    fr.push(X.f('Ответ верный, но цена — отдельный запрос на **каждую** строку. Сравните с вариантом «Одно соединение».', [X.t('Clients', 'Результат', r2.cols, rowsOf(r2.rows), { result: true }), cnt(r2.rows.length, 'out')], { hl: 'FROM Clients' }));
    return { sql: dq + '\nGO\n' + q2, plain: true, frames: fr };
  } };

  L.m23l2 = { title: 'APPLY: вызвать для каждой строки', params: { k: P('Вид', [['OUTER APPLY', 'OUTER'], ['CROSS APPLY', 'CROSS']]) }, build: function (X) {
    var outer = X.p.k === 'OUTER', W = X.work(), df = 'CREATE FUNCTION dbo.Top2 (@Acc int)\nRETURNS TABLE AS RETURN (\n    SELECT TOP (2) PayID, Amount FROM Payments\n    WHERE AccountID = @Acc ORDER BY Amount DESC\n);', q = 'SELECT a.AccountID, x.Amount\nFROM Accounts a\n' + X.p.k + ' APPLY dbo.Top2(a.AccountID) x;';
    W.run(df); var acc = X.src('Accounts', ['AccountID', 'Currency']), out = [], fr = [X.f('Нужны две самые крупные оплаты **каждого** счёта. Функция `dbo.Top2` умеет находить их для одного.', acc, { hl: 'CREATE FUNCTION dbo.Top2 (@Acc int)' })];
    function res(o) { return X.t('r', o ? 'Результат' : 'Собираем ответ', ['AccountID', 'Amount'], out.slice(), o ? { result: true } : {}); }
    acc.rows.forEach(function (a, i) {
      var got = W.run('SELECT PayID, Amount FROM dbo.Top2(' + a.k + ')').rows, fn = X.t('f', 'dbo.Top2(' + a.k + ')', ['PayID', 'Amount'], got.map(function (r) { return { k: r[0], c: r, s: 'ok' }; }));
      got.forEach(function (r) { out.push({ k: a.k + '-' + r[0], c: [a.k, r[1]], from: 'Accounts/' + a.k }); });
      if (!got.length && outer) out.push({ k: a.k + '-0', c: [a.k, 'NULL'], s: 'hot', from: 'Accounts/' + a.k });
      fr.push(X.f(got.length ? 'Строка ' + a.k + ': вызываем функцию с **этим** номером. ' + (got.length === 1 ? 'Нашлась одна оплата.' : 'Две строки ответа — две строки результата.') : 'Счёт ' + a.k + ': оплат не было, функция вернула пусто. ' + (outer ? '**OUTER** сохраняет строку и ставит `NULL`.' : '**CROSS** выбрасывает такую строку.'), [X.mark(acc, function (r, j) { return j === i ? { s: 'hot' } : j < i ? { s: 'dim' } : {}; }), fn, res()], { hl: X.p.k + ' APPLY dbo.Top2(a.AccountID)', ask: i === 1 ? X.ask('По счёту 102 оплат нет. Что станет с этой строкой?', outer ? ['Останется с NULL', 'Исчезнет', 'Будет ошибка'] : ['Исчезнет', 'Останется с NULL', 'Будет ошибка'], outer ? 'OUTER APPLY ведёт себя как LEFT JOIN.' : 'CROSS APPLY ведёт себя как обычный JOIN.') : null }));
    });
    out.forEach(function (r) { delete r.from; });
    var chk = W.run(q).rows.length; if (chk !== out.length) throw new Error('сцена m23l2: строк ' + out.length + ', а запрос вернул ' + chk);
    fr.push(X.f(outer ? 'Все счета на месте, у каждого не больше двух оплат. Обычный `TOP (2)` дал бы две строки на всех.' : 'Остались только счета с оплатами. Нужны все — замените `CROSS` на **OUTER**.', res(true), { hl: 'SELECT a.AccountID, x.Amount' }));
    return { sql: df + '\nGO\n' + q, plain: true, frames: fr };
  } };

  L.m23l3 = { title: 'Что лежит в inserted и deleted', params: { v: P('Команда', [['UPDATE', 'upd'], ['INSERT', 'ins'], ['DELETE', 'del'], ['Ошибка: переменная', 'bad'], ['Запрет', 'stop']]) },
    db: { Staff: { cols: 'ID int, Name text, Salary int', rows: [[1, 'Айгуль', 90], [2, 'Бакыт', 60], [3, 'Вера', 80]], pk: 'ID' }, Log: { cols: 'ID int, Was int, Now int', rows: [] }, Seen: { cols: 'T text, ID int, Name text, Salary int', rows: [] } }, build: function (X) {
      var v = X.p.v, cmd = { upd: 'UPDATE Staff SET Salary = Salary + 10\nWHERE ID IN (1, 2);', ins: "INSERT INTO Staff VALUES (4, N'Данияр', 50),\n                         (5, N'Елена', 70);", del: 'DELETE FROM Staff WHERE ID IN (2, 3);' }[v] || 'UPDATE Staff SET Salary = Salary + 10\nWHERE ID IN (1, 2);';
      if (v === 'stop') cmd = 'UPDATE Staff SET Salary = Salary - 65\nWHERE ID IN (1, 2);';
      var good = 'INSERT INTO Log (ID, Was, Now)\n    SELECT ISNULL(i.ID, d.ID), d.Salary, i.Salary\n    FROM inserted i FULL JOIN deleted d ON d.ID = i.ID;';
      var body = v === 'bad' ? 'DECLARE @ID int;\n    SELECT @ID = ID FROM inserted;\n    INSERT INTO Log (ID) VALUES (@ID);' : v === 'stop' ? "IF EXISTS (SELECT * FROM inserted WHERE Salary < 0)\n        THROW 50001, N'Оклад меньше нуля', 1;" : good;
      var trg = 'CREATE TRIGGER tr ON Staff\nAFTER INSERT, UPDATE, DELETE AS\n    ' + body, W = X.work(), S = X.work();
      // что увидит триггер: отдельная копия, где он просто запоминает обе таблицы
      S.run("CREATE TRIGGER spy ON Staff AFTER INSERT, UPDATE, DELETE AS INSERT INTO Seen SELECT N'i', ID, Name, Salary FROM inserted UNION ALL SELECT N'd', ID, Name, Salary FROM deleted"); S.run(cmd);
      var seen = S.table('Seen').rows, mid = S.table('Staff').rows, start = X.work().table('Staff').rows, I = seen.filter(function (r) { return r[0] === 'i'; }), D = seen.filter(function (r) { return r[0] === 'd'; });
      W.run(trg); var r = W.run(cmd), end = W.table('Staff').rows, log = W.table('Log'), touched = I.concat(D).map(function (x) { return x[1]; });
      function staff(rows, s) { return X.t('s', 'Staff', ['ID', 'Name', 'Salary'], rowsOf(rows, function (x) { return s && touched.indexOf(x[0]) >= 0 ? { s: s, hc: v === 'ins' ? null : [2] } : null; })); }
      function pseudo(id, name, list, from, mark) { return X.t(id, name, ['ID', 'Name', 'Salary'], list.map(function (x) { return { k: x[1], c: x.slice(1), s: mark ? mark(x) : id === 'd' ? 'out' : 'ok', from: from && from(x) }; })); }
      function both(mark) { return [pseudo('d', 'deleted — было', D), pseudo('i', 'inserted — стало', I, null, mark)]; }
      function logT(rows, cols) { return X.t('l', 'Log — журнал', cols, rows.map(function (x) { return { k: x[0], c: x, s: 'ok', from: (I.length ? 'i/' : 'd/') + x[0] }; })); }
      var fr = [X.f('На таблице стоит триггер. Пока ничего не происходит: он ждёт команду.', staff(start), { hl: 'CREATE TRIGGER tr ON Staff' }),
        X.f({ ins: 'Команда добавила **две** строки сразу.', del: 'Команда удалила **две** строки сразу.' }[v] || 'Команда изменила **две** строки сразу.', staff(mid, 'hot'), { hl: cmd.split('\n')[0].replace(/,$/, '') }),
        X.f({ ins: 'Триггер запустился один раз. Новые строки — в **inserted**, а `deleted` пуста: раньше их не было.', del: 'Триггер запустился один раз. Удалённые строки — в **deleted**, а `inserted` пуста: «после» у них нет.' }[v] || 'Триггер запустился **один раз**. В `deleted` — строки до команды, в `inserted` — те же строки после.', both(), { hl: v === 'del' ? 'deleted' : 'inserted', ask: X.ask('Сколько раз сработает триггер, если изменены две строки?', ['Один', 'Два', 'Три'], 'Один раз на команду, сколько бы строк она ни задела.') })];
      if (v === 'bad') return { sql: trg + '\nGO\n' + cmd, plain: true, frames: fr.concat([
        X.f('Строк две, а переменная вмещает **одно** значение. В `@ID` осталось последнее: ' + log.rows[0][0] + '.', both(function (x) { return x[1] === log.rows[0][0] ? 'ok' : 'out'; }), { hl: 'SELECT @ID = ID FROM inserted' }),
        X.f('В журнале одна запись вместо двух. **Ошибки нет** — поэтому пропажу заметят не скоро.', [staff(end, 'hot'), logT(log.rows.map(function (x) { return [x[0]]; }), ['ID'])], { hl: 'INSERT INTO Log (ID) VALUES (@ID)', ask: X.ask('Сколько строк попадёт в журнал?', ['1', '2', '0'], 'Одна переменная — одна вставка.') }),
        X.f('Правильно: `INSERT INTO Log SELECT … FROM inserted`. Такая команда перенесёт все строки, сколько бы их ни было.', logT(log.rows.map(function (x) { return [x[0]]; }), ['ID']), {})]) };
      if (v === 'stop') return { sql: trg + '\nGO\n' + cmd, plain: true, frames: fr.concat([
        X.f('Проверка смотрит на **все** строки `inserted`. У одной оклад меньше нуля — этого достаточно.', both(function (x) { return +x[3] < 0 ? 'out' : 'ok'; }), { hl: 'IF EXISTS (SELECT * FROM inserted WHERE Salary < 0)' }),
        X.f('`THROW` отменил **всю** команду. Оклад Айгуль тоже вернулся, хотя с ним было всё в порядке.', [staff(end, 'ok'), X.big('ошибка ' + r.err.number + ': ' + r.err.message, 'out')], { hl: 'THROW 50001', ask: X.ask('Что станет с окладом Айгуль?', ['Вернётся к ' + start[0][2], 'Останется ' + mid[0][2], 'Станет 0'], 'Команда проходит целиком или не проходит совсем.') })]) };
      return { sql: trg + '\nGO\n' + cmd, plain: true, frames: fr.concat([
        X.f({ ins: 'Журнал получил обе строки. Старого оклада нет — там `NULL`.', del: 'Журнал получил обе строки. Нового оклада нет — там `NULL`.' }[v] || 'Строки «было» и «стало» соединили по `ID`. В журнале оба изменения, со старым и новым окладом.', [both()[0], both()[1], logT(log.rows, log.cols)], { hl: 'INSERT INTO Log (ID, Was, Now)', ask: X.ask('Сколько строк появится в журнале?', [String(log.rows.length), '1', String(log.rows.length + 2)], 'INSERT … SELECT переносит все строки сразу.') }),
        X.f('Тот, кто выполнял команду, о журнале мог и не знать. Триггер сработал сам.', [staff(end), X.t('l', 'Log — журнал', log.cols, log.rows.map(function (x) { return { k: x[0], c: x }; }))], {})]) };
    } };

  L.m23l4 = { title: 'Перехватить команду', params: { v: P('Триггер', [['INSTEAD OF DELETE', 'inst'], ['AFTER DELETE', 'after'], ['Триггер базы', 'ddl']]) },
    db: { Products: { cols: 'ID int, Name text, Hidden int', rows: [[1, 'Ипотека', 0], [2, 'Автокредит', 0], [3, 'Микрокредит', 0]], pk: 'ID' }, Bin: { cols: 'ID int, Name text', rows: [] } }, build: function (X) {
      var v = X.p.v, W = X.work();
      function prod(f) { var t = W.table('Products'); return X.t('p', 'Products', t.cols, rowsOf(t.rows, f)); }
      if (v === 'ddl') {
        var sd = "CREATE TRIGGER trNoDrop\nON DATABASE FOR DROP_TABLE AS\n    THROW 50002, N'Таблицы не удаляем', 1;\nGO\nDROP TABLE Products;";
        W.run(sd.split('\nGO\n')[0]); var err = W.run('DROP TABLE Products').err, left = W.table('Products').rows.length;
        var db = function (a, s, g, h) { return X.zones('z', [X.box('c', 'Команда', a), X.box('g', '🛡️ trNoDrop', g, g.length ? 'hot' : ''), X.box('d', 'База', [{ k: 'p', t: '📋 Products', s: s }, { k: 'b', t: '📋 Bin' }], h)]); };
        return { sql: sd, plain: true, frames: [X.f('Этот триггер стоит не у таблицы, а у **всей базы**. Он ждёт события `DROP_TABLE`.', db([], '', [], ''), { hl: 'ON DATABASE FOR DROP_TABLE' }),
          X.f('Кто-то удаляет таблицу. Событие произошло — триггер проснулся.', db([{ k: 'x', t: 'DROP TABLE Products', s: 'hot' }], 'hot', [], ''), { hl: 'DROP TABLE Products' }),
          X.f('`THROW` отменил команду. Таблица на месте, строк в ней по-прежнему ' + left + '.', db([], 'ok', [{ k: 'x', t: '⛔ ошибка ' + err.number }], 'ok'), { hl: 'THROW 50002', ask: X.ask('Что станет с таблицей?', ['Останется', 'Удалится', 'Останется, но пустой'], 'Триггер работает в той же транзакции, и отмена возвращает всё.') }),
          X.f('Создавать и менять таблицы можно и дальше: на эти события триггер не подписан.', db([], '', [], 'ok'), { hl: 'DROP_TABLE' })] };
      }
      var inst = v === 'inst', body = inst ? 'UPDATE p SET Hidden = 1\n    FROM Products p JOIN deleted d ON d.ID = p.ID;' : 'INSERT INTO Bin (ID, Name)\n    SELECT ID, Name FROM deleted;', cmd = 'DELETE FROM Products WHERE ID IN (1, 2);', trg = 'CREATE TRIGGER tr ON Products\n' + (inst ? 'INSTEAD OF' : 'AFTER') + ' DELETE AS\n    ' + body, hit = function (r) { return r[0] === '1' || r[0] === '2'; };
      var st = prod(), del = st.rows.filter(function (r) { return hit(r.c); }).map(function (r) { return { k: r.k, c: r.c, s: 'out', from: 'p/' + r.k }; }), ask0 = prod(function (r) { return hit(r) ? { s: 'hot' } : null; });
      W.run(trg); W.run(cmd); var fin = prod(function (r) { return inst && hit(r) ? { s: 'ok', hc: [2] } : null; }), bin = W.table('Bin');
      var fr = [X.f(inst ? 'Продукты устарели, но на них ссылаются старые кредиты. Удалять строки нельзя, а команду уже отправили.' : 'Удаляем два продукта. Триггер `AFTER` должен сохранить копию.', ask0, { hl: cmd.slice(0, -1) }),
        X.f(inst ? '**INSTEAD OF** перехватил команду. В `deleted` — строки, которые **собирались** удалить. Таблица ещё не тронута.' : '**AFTER** работает, когда строк в таблице уже нет. Но они есть в `deleted`.', inst ? [st, X.t('d', 'deleted', st.cols, del)] : [fin, X.t('d', 'deleted', st.cols, del.map(function (r) { return { k: r.k, c: r.c, s: 'out' }; }))], { hl: (inst ? 'INSTEAD OF' : 'AFTER') + ' DELETE', ask: X.ask('Есть ли строки 1 и 2 в таблице в этот момент?', inst ? ['Да', 'Нет'] : ['Нет', 'Да'], inst ? 'Команда не выполнялась, вместо неё работает триггер.' : 'AFTER запускается после изменения.') })];
      if (inst) fr.push(X.f('Код триггера ставит пометку `Hidden = 1`. Строка осталась, и ссылки на неё целы.', [fin, X.t('d', 'deleted', st.cols, del.map(function (r) { return { k: r.k, c: r.c, s: 'out' }; }))], { hl: 'UPDATE p SET Hidden = 1' }), X.f('Просили удалить — получили пометку. Удобно, но предупредите коллег: `DELETE` здесь работает **не так, как написано**.', fin, { hl: cmd.slice(0, -1), ask: X.ask('Сколько строк осталось в таблице?', ['3', '1', '2'], 'Само удаление не выполнялось.') }));
      else fr.push(X.f('Триггер переложил копии в `Bin`. Удаление состоялось, но вернуть строки теперь есть откуда.', [fin, X.t('b', 'Bin — корзина', bin.cols, bin.rows.map(function (r) { return { k: r[0], c: r, s: 'ok', from: 'd/' + r[0] }; }))], { hl: 'INSERT INTO Bin (ID, Name)' }), X.f('Разница простая: **AFTER** добавляет что-то к команде, **INSTEAD OF** заменяет её.', [fin, X.t('b', 'Bin — корзина', bin.cols, bin.rows.map(function (r) { return { k: r[0], c: r }; }))], {}));
      return { sql: trg + '\nGO\n' + cmd, plain: true, frames: fr };
    } };
})(typeof window !== 'undefined' ? window : globalThis);
