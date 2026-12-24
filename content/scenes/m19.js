/* Анимации модуля 19: ключи, внешние ключи, CHECK, нормализация.
   Что останется в таблицах, считает движок: X.work() выполняет настоящие INSERT, DELETE и ALTER TABLE на копии базы.
   Формат кадров — в начале js/app/scenekit.js. Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick;
  function lit(v) { return v === null ? 'NULL' : typeof v === 'number' ? String(v) : "N'" + v + "'"; }
  function show(v) { return v === null ? 'NULL' : String(v); }

  /* ---- Модуль: проходная с тремя правилами ---- */
  M.m19 = { title: 'Проходная завода', params: { r: P('Правила', [['Все три', 'all'], ['Только ключ', 'pk'], ['Только ссылка', 'fk'], ['Только CHECK', 'ck']]) }, build: function (X) {
    var r = X.p.r, PK = 'Пропуск int PRIMARY KEY', FK = 'Бригада int REFERENCES Бригады', CK = 'Возраст int CHECK (Возраст >= 18)', used = {}, on = function (k) { return r === 'all' || r === k; };
    var people = X.items([['🧑 Айбек: №5, бригада 1, 25 лет', ['Айбек', 5, 1, 25]], ['🧑 Света: №7, бригада 2, 17 лет', ['Света', 7, 2, 17]], ['🧑 Руслан: №5, бригада 1, 30 лет', ['Руслан', 5, 1, 30]], ['🧑 Адина: №9, бригада 8, 22 года', ['Адина', 9, 8, 22]], ['🧑 Тимур: №11, бригада 2, возраст не указан', ['Тимур', 11, 2, null]]]);
    return { sql: 'CREATE TABLE Цех (\n  ' + [on('pk') ? PK : 'Пропуск int', on('fk') ? FK : 'Бригада int', on('ck') ? CK : 'Возраст int'].join(',\n  ') + '\n);', plain: true, frames: X.walk([['q', 'Очередь — новые строки'], ['in', 'Цех — таблица', 'ok'], ['no', 'Не пустили', 'out']], people, function (x) {
      var v = x.v, dup = used[v[1]]; used[v[1]] = 1;
      if (on('pk') && dup) return ['no', '**' + v[0] + '**: пропуск №' + v[1] + ' уже внутри. Ключ не повторяется.', PK];
      if (on('fk') && v[2] > 2) return ['no', '**' + v[0] + '**: бригады ' + v[2] + ' нет в списке. Ссылка в никуда не проходит.', FK];
      if (on('ck') && v[3] !== null && v[3] < 18) return ['no', '**' + v[0] + '**: ' + v[3] + ' лет. Условие `CHECK` не выполнено.', CK];
      if (on('ck') && v[3] === null) return ['in', '**' + v[0] + '**: возраст неизвестен. `CHECK` отклоняет только точное «нет», поэтому проходит. Нужен возраст — пишите `NOT NULL`.', CK];
      return ['in', '**' + v[0] + '**: правила не нарушены, проходит.'];
    }, { start: 'Таблица — это цех, а ограничения — проходная. Её не обойти: и программа, и скрипт, и коллега идут через неё.', askAt: 4, ask: X.ask('У Тимура не указан возраст. Пустят?', ['Да', 'Нет'], on('ck') ? 'Ответ на «больше 18?» — «неизвестно». CHECK пропускает всё, кроме «нет».' : 'Возраст никто не проверяет.'), end: r === 'all' ? 'В таблице только строки, которые прошли все правила. Проверять их потом в каждом отчёте не нужно.' : 'Одно правило поймало свои ошибки, остальные прошли. Поэтому в таблице ставят все нужные правила сразу.' }) };
  } };

  /* ---- Вставляем строки по одной: слева очередь, справа таблица. Принята строка или нет — решает движок ---- */
  function tryRows(X, o) {
    var W = X.work(o.ddl), q = X.t('q', 'Вставляем', o.cols, o.rows.map(function (r, i) { return { k: 'r' + i, c: r.map(show) }; })), state = [], inside = [], fr = [];
    function left(hot) { return X.mark(q, function (r, i) { return state[i] ? (state[i].err ? { s: 'out', tag: 'ошибка ' + state[i].err.number } : { s: 'dim', tag: 'в таблице' }) : i === hot ? { s: 'hot' } : {}; }); }
    function right() { return X.t('t', o.name, o.cols, inside.map(function (i) { return { k: 'r' + i, c: o.rows[i].map(show), from: 'q/r' + i }; }), { hot: o.hot }); }
    fr.push(X.f(o.start, [q, right()], { hl: o.hl }));
    o.rows.forEach(function (r, i) {
      state[i] = W.run('INSERT INTO ' + o.name + ' (' + o.cols.join(', ') + ') VALUES (' + r.map(lit).join(', ') + ')'); if (!state[i].err) inside.push(i);
      fr.push(X.f(o.say[i], [left(), right()], { hl: o.hl, ask: i === o.askAt ? X.ask(o.q, state[i].err ? ['Нет', 'Да'] : ['Да', 'Нет'], o.why) : null }));
    });
    fr.push(X.f(o.end, [X.mark(right(), null, { result: true })], { hl: o.hl }));
    return { sql: o.ddl, plain: true, frames: fr };
  }

  L.m19l1 = { title: 'Кого пустит ключ', params: { v: P('Правило', [['PRIMARY KEY', 'pk'], ['Ключ из двух столбцов', 'pair'], ['UNIQUE и пустые значения', 'uq'], ['Индекс с условием', 'flt']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'pair') return tryRows(X, { name: 'Rates', cols: ['RateDate', 'Currency', 'Rate'], hot: [0, 1], hl: 'PRIMARY KEY (RateDate, Currency)', ddl: 'CREATE TABLE Rates (\n  RateDate date,\n  Currency char(3),\n  Rate decimal(9,2),\n  PRIMARY KEY (RateDate, Currency)\n);',
      rows: [['2026-10-01', 'USD', 87.5], ['2026-10-01', 'EUR', 97.1], ['2026-10-02', 'USD', 87.6], ['2026-10-01', 'USD', 99.9]], start: 'Ни дата, ни валюта по отдельности не уникальны. Ключом станет **пара**.',
      say: ['Пара «1 октября + USD» свободна. Строка вставлена.', 'Дата та же, валюта другая — пара новая. Проходит.', 'Валюта та же, дата другая — снова новая пара.', 'А такая пара уже есть. Курс другой, но в ключ он не входит, поэтому не спасает.'], askAt: 3, q: 'Пройдёт ли вторая строка про доллар на 1 октября?', why: 'Сравнивается только пара «дата + валюта».', end: 'На каждую дату у каждой валюты ровно один курс. За этим теперь следит сервер.' });
    if (v === 'uq' || v === 'flt') {
      var f = v === 'flt', ddl = 'CREATE TABLE People (\n  ID int PRIMARY KEY,\n  Email varchar(50) NULL' + (f ? '\n);\nCREATE UNIQUE INDEX UX_Email ON People (Email)\n  WHERE Email IS NOT NULL;' : ' UNIQUE\n);');
      return tryRows(X, { name: 'People', cols: ['ID', 'Email'], hot: [1], hl: f ? 'WHERE Email IS NOT NULL' : 'UNIQUE', ddl: ddl, rows: [[1, 'asan@mail.kg'], [2, null], [3, null], [4, 'asan@mail.kg']],
        start: f ? 'Почта необязательна, но чужую записать нельзя. **Уникальный индекс с условием** сравнивает только заполненные строки.' : 'Почта необязательна, на столбце обычный **UNIQUE**.',
        say: ['Адрес свободен, строка вставлена.', 'Почты нет. Пока всё хорошо.', f ? 'Второй клиент без почты. В индекс пустые строки не попадают, сравнивать не с чем — проходит.' : 'Второй клиент без почты. Для `UNIQUE` второй `NULL` — уже повтор, строка отклонена.', 'Этот адрес занят. Повтор не проходит.'], askAt: 2, q: 'В таблице уже есть строка без почты. Пройдёт ли ещё одна?', why: f ? 'Условие WHERE Email IS NOT NULL исключает пустые строки из сравнения.' : 'В SQL Server два NULL в столбце с UNIQUE считаются одинаковыми.',
        end: f ? 'Пустых сколько угодно, занятых адресов нет. То, что нужно для необязательного столбца.' : 'Для обязательных столбцов `UNIQUE` подходит. Для необязательных берут уникальный индекс с условием.' });
    }
    return tryRows(X, { name: 'Cards', cols: ['CardNo', 'AccountID'], hot: [0], hl: 'PRIMARY KEY', ddl: 'CREATE TABLE Cards (\n  CardNo int PRIMARY KEY,\n  AccountID int\n);', rows: [[501, 1001], [502, 1001], [501, 1002], [null, 1003]], start: 'Номер карты — **первичный ключ**. Вставляем строки по одной.',
      say: ['Номер 501 свободен. Строка вставлена.', 'Номер новый. Счёт повторился, но он не ключ — ему можно.', 'Номер 501 уже занят. Ошибка 2627, строка осталась за дверью.', 'Номера нет совсем. Пустота в ключе запрещена: ошибка 515.'], askAt: 1, q: 'Счёт 1001 уже есть в таблице. Пройдёт ли строка?', why: 'Уникальным должен быть только столбец-ключ.', end: 'Каждая карта — одна строка, и у каждой есть номер. Перепутать их нельзя.' });
  } };

  L.m19l2 = { title: 'Что станет с детьми', params: { v: P('Что делаем', [['Удаляем: CASCADE', 'CASCADE'], ['Удаляем: NO ACTION', 'NO ACTION'], ['Удаляем: SET NULL', 'SET NULL'], ['Вставляем сироту', 'orphan']]) }, build: function (X) {
    var v = X.p.v, act = v === 'orphan' ? 'NO ACTION' : v, ref = 'REFERENCES Requests (RequestID)' + (act === 'NO ACTION' ? '' : ' ON DELETE ' + act);
    var W = X.work("CREATE TABLE Requests (RequestID int PRIMARY KEY, Client nvarchar(20)); CREATE TABLE Docs (DocID int PRIMARY KEY, Name nvarchar(20), RequestID int NULL " + ref + "); INSERT INTO Requests VALUES (1, N'Асанов'), (2, N'Петрова'); INSERT INTO Docs VALUES (10, N'Паспорт', 1), (11, N'Паспорт', 2), (12, N'Справка', 2);");
    function tb(name, f) { var t = W.table(name); return X.mark(X.t(name, name, t.cols, t.rows.map(function (r) { return { k: r[0], c: r }; })), f || null); }
    function links() { var p = W.table('Requests').rows.map(function (r) { return r[0]; }); return W.table('Docs').rows.filter(function (r) { return p.indexOf(r[2]) >= 0; }).map(function (r) { return { a: 'Requests/' + r[2], b: 'Docs/' + r[0] }; }); }
    var head = 'ALTER TABLE Docs ADD FOREIGN KEY (RequestID)\n  REFERENCES Requests (RequestID)' + (act === 'NO ACTION' ? '' : '\n  ON DELETE ' + act) + ';\n\n', fr = [X.f('У заявки есть документы. Столбец `RequestID` в `Docs` — **внешний ключ**: он ведёт на строку в `Requests`.', [tb('Requests'), X.mark(tb('Docs'), null, { hot: [2] })], { links: links(), hl: 'REFERENCES Requests (RequestID)' })];
    if (v === 'orphan') {
      var ins = "INSERT INTO Docs VALUES (13, N'Договор', 7);", r0 = W.run(ins), n = X.t('n', 'Новая строка', ['DocID', 'Name', 'RequestID'], [{ k: '13', c: ['13', 'Договор', '7'], s: 'hot' }]);
      fr.push(X.f('Вставляем документ к заявке 7. Сервер ищет её среди заявок.', [tb('Requests'), n], { hl: ins }));
      fr.push(X.f('Заявки 7 нет. Документ стал бы **сиротой**, поэтому строка отклонена: ошибка ' + r0.err.number + '.', [tb('Requests'), X.mark(n, function () { return { s: 'out', tag: 'ошибка ' + r0.err.number }; })], { hl: ins, ask: X.ask('Что сделает сервер?', ['Отклонит строку', 'Создаст заявку 7', 'Вставит и предупредит'], 'Сервер не придумывает родителей: он только проверяет, что они есть.') }));
      fr.push(X.f('Поэтому сначала вставляют родителя, потом детей.', [tb('Requests'), tb('Docs')], { links: links() }));
      return { sql: head + ins, plain: true, frames: fr };
    }
    var del = 'DELETE FROM Requests\nWHERE RequestID = 2;', isKid = function (r) { return r.c[2] === '2'; };
    fr.push(X.f('Удаляем заявку 2. У неё два документа.', [tb('Requests', function (r) { return r.k === '2' ? { s: 'hot' } : {}; }), tb('Docs', function (r) { return isKid(r) ? { s: 'hot' } : {}; })], { links: links(), hl: del }));
    var before = tb('Docs').rows, r = W.run(del), ask = X.ask('Что станет с двумя документами заявки 2?', { CASCADE: ['Удалятся', 'Останутся без ссылки', 'Ничего: удаление отменится'], 'SET NULL': ['Останутся без ссылки', 'Удалятся', 'Ничего: удаление отменится'], 'NO ACTION': ['Ничего: удаление отменится', 'Удалятся', 'Останутся без ссылки'] }[v], 'Посмотрите, что написано после ON DELETE.' + (v === 'NO ACTION' ? ' Если ничего — действует NO ACTION.' : ''));
    if (r.err) {
      fr.push(X.f('**NO ACTION** — поведение по умолчанию. Ошибка ' + r.err.number + ': пока есть дети, родителя удалить нельзя. Обе таблицы остались прежними.', [tb('Requests', function (q) { return q.k === '2' ? { s: 'ok', tag: 'на месте' } : {}; }), tb('Docs', function (q) { return isKid(q) ? { s: 'ok', tag: 'на месте' } : {}; })], { links: links(), hl: 'REFERENCES Requests (RequestID)', ask: ask }));
      fr.push(X.f('Так и нужно для ценных данных: сервер заставил сначала решить судьбу документов.', [tb('Requests'), tb('Docs')], { links: links() }));
    } else {
      var now = {}; W.table('Docs').rows.forEach(function (q) { now[q[0]] = q; });
      if (v === 'CASCADE') fr.push(X.f('**ON DELETE CASCADE** — документы удаляются вместе с заявкой.', [tb('Requests'), X.t('Docs', 'Docs', ['DocID', 'Name', 'RequestID'], before.map(function (b) { return { k: b.k, c: b.c, s: now[b.k] ? '' : 'out', tag: now[b.k] ? '' : 'удалён' }; }))], { hl: 'ON DELETE CASCADE', ask: ask }));
      else fr.push(X.f('**ON DELETE SET NULL** — документы остались, а ссылка стала пустой.', [tb('Requests'), tb('Docs', function (q) { return q.c[2] === 'NULL' ? { s: 'hot', hc: [2] } : {}; })], { hl: 'ON DELETE SET NULL', links: links(), ask: ask }));
      fr.push(X.f(v === 'CASCADE' ? 'Удаляли одну строку, исчезли три. Сервер сообщит только об одной, поэтому каскад не ставят там, где деньги и договоры.' : 'Документы целы, но чьи они, уже не узнать. Так делают, когда запись важна и без родителя.', [tb('Requests'), tb('Docs')], { links: links() }));
    }
    return { sql: head + del, plain: true, frames: fr };
  } };

  L.m19l3 = { title: 'Проверка условия', params: { v: P('Случай', [['Да, нет, неизвестно', 'nul'], ['Два столбца', 'dates'], ['Правило выключали', 'trust']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'trust') {
      var W = X.work("CREATE TABLE Loans (LoanID int PRIMARY KEY, Amount int CONSTRAINT CK_Amount CHECK (Amount > 0)); INSERT INTO Loans VALUES (1, 500), (2, 900);");
      var t = function (f) { var q = W.table('Loans'); return X.mark(X.t('Loans', 'Loans', q.cols, q.rows.map(function (r) { return { k: r[0], c: r }; })), f || null); };
      var st = function () { var s = W.run('SELECT is_disabled, is_not_trusted FROM sys.check_constraints').rows[0]; return X.t('s', 'Правило CK_Amount', ['Включено', 'Сервер доверяет'], [{ k: 's', c: [s[0] === '0' ? 'да' : 'нет', s[1] === '0' ? 'да' : 'нет'], s: s[0] === '0' && s[1] === '0' ? 'ok' : 'hot' }]); };
      var off = 'ALTER TABLE Loans NOCHECK CONSTRAINT CK_Amount;', ins = 'INSERT INTO Loans VALUES (3, 0);', on = 'ALTER TABLE Loans CHECK CONSTRAINT CK_Amount;', fix = 'UPDATE Loans SET Amount = 700 WHERE LoanID = 3;', full = 'ALTER TABLE Loans WITH CHECK CHECK CONSTRAINT CK_Amount;', bad = function (r) { return r.c[1] === '0' ? { s: 'out', tag: 'нарушает' } : {}; };
      var fr = [X.f('Правило: сумма больше нуля. Оно включено, все строки проверены.', [t(), st()])];
      W.run(off); fr.push(X.f('Перед загрузкой правило выключили: так быстрее.', [t(), st()], { hl: off }));
      W.run(ins); fr.push(X.f('С загрузкой пришла строка с нулевой суммой. Никто её не остановил.', [t(bad), st()], { hl: ins }));
      W.run(on); fr.push(X.f('Правило включили. Но старые строки сервер **не перепроверил**: плохая строка осталась, доверия нет.', [t(bad), st()], { hl: on, ask: X.ask('Правило снова включено. Доверяет ли ему сервер?', ['Нет', 'Да'], 'CHECK CONSTRAINT только включает правило. Проверяет старые строки WITH CHECK.') }));
      var err = W.run(full).err; W.run(fix); fr.push(X.f('Проверить сразу не вышло бы: ошибка ' + err.number + '. Сначала исправляем строку.', [t(function (r) { return r.k === '3' ? { s: 'ok', tag: 'исправлено' } : {}; }), st()], { hl: fix }));
      W.run(full); fr.push(X.f('**WITH CHECK** — проверь все строки, **CHECK CONSTRAINT** — включи. Теперь доверие вернулось.', [t(), st()], { hl: full }));
      return { sql: [off, ins, on, fix, full].join('\n'), plain: true, frames: fr };
    }
    var two = v === 'dates', cond = two ? 'CloseDate >= OpenDate' : 'Amount > 0', cols = two ? ['ID', 'OpenDate', 'CloseDate'] : ['ID', 'Amount'], rows = two ? [[1, '2026-01-10', '2026-09-01'], [2, '2026-05-20', '2026-05-01'], [3, '2026-03-03', null]] : [[1, 500], [2, -100], [3, 0], [4, null]];
    var ddl = 'CREATE TABLE T (\n  ID int PRIMARY KEY,\n  ' + (two ? 'OpenDate date,\n  CloseDate date,\n  CHECK (' + cond + ')' : 'Amount int CHECK (' + cond + ')') + '\n);', W2 = X.work(ddl), base = X.t('q', 'Новые строки', cols, rows.map(function (r) { return { k: 'r' + r[0], c: r.map(show) }; }));
    var free = X.work(ddl.replace(/,\n  CHECK \(.*\)/, '').replace(/ CHECK \(.*\)/, '')); rows.forEach(function (r) { free.run('INSERT INTO T VALUES (' + r.map(lit).join(', ') + ')'); });
    var ans = free.run('SELECT CASE WHEN ' + cond + " THEN N'да' WHEN NOT (" + cond + ") THEN N'нет' ELSE N'неизвестно' END FROM T ORDER BY ID").rows.map(function (r) { return r[0]; }), ok = rows.map(function (r) { return !W2.run('INSERT INTO T VALUES (' + r.map(lit).join(', ') + ')').err; });
    var wide = X.add(base, cond, ans), fin = W2.table('T');
    return { sql: ddl, plain: true, frames: [
      X.f(two ? 'Правило о двух столбцах сразу: счёт закрывают не раньше, чем открыли.' : 'Правило: сумма больше нуля. Вставляем четыре строки по одной.', base, { hl: 'CHECK (' + cond + ')' }),
      X.f('Сервер подставляет значения строки в условие. Ответов бывает **три**, а не два.', wide, { hl: 'CHECK (' + cond + ')' }),
      X.f('`CHECK` отклоняет только «нет». «Неизвестно» он пропускает — в отличие от `WHERE`, который берёт только «да».', X.mark(wide, function (r, i) { return ok[i] ? { s: 'ok', tag: 'прошла' } : { s: 'out', tag: 'ошибка 547' }; }), { hl: 'CHECK (' + cond + ')', ask: { pick: 'Нажмите на строки, которые попадут в таблицу' } }),
      X.f(two ? 'Незакрытый счёт прошёл, и это правильно: даты закрытия ещё нет.' : 'Строка без суммы оказалась в таблице. Если пустота недопустима, пишите `Amount int NOT NULL CHECK (…)`.', X.t('t', 'T', cols, fin.rows.map(function (r) { return { k: 'r' + r[0], c: r, from: 'q/r' + r[0], s: r[r.length - 1] === 'NULL' ? 'hot' : '' }; }), { result: true }))] };
  } };

  L.m19l4 = { title: 'Лист Excel раскладывается на таблицы', db: {
    Sheet: { cols: 'OrderNo int, Supplier text, Phone text', rows: [[1, 'Канцтовары', '40-10-10'], [2, 'Тонер-Сервис', '70-70-70'], [3, 'Канцтовары', '40-10-11'], [4, 'Канцтовары', '40-10-10']] },
    Lists: { cols: 'OrderNo int, Items text', rows: [[1, 'Бумага, Ручки'], [2, 'Картридж'], [3, 'Бумага, Степлер']] },
    Lines: { cols: 'LineID int, OrderNo int, ItemID int, Qty int, ItemName text', rows: [[1, 1, 7, 10, 'Бумага'], [2, 1, 8, 50, 'Ручки'], [3, 3, 7, 4, 'Бумага']] },
    Staff2: { cols: 'EmpID int, Name text', rows: [[5, 'Асель'], [6, 'Бакыт']] }, Courses: { cols: 'CourseID int, Title text', rows: [[1, 'Касса'], [2, 'Безопасность']] }, Links: { cols: 'LinkID int, EmpID int, CourseID int', rows: [[1, 5, 1], [2, 5, 2], [3, 6, 1]] } },
    params: { v: P('Шаг', [['3НФ: телефон поставщика', '3'], ['1НФ: список в ячейке', '1'], ['2НФ: часть ключа', '2'], ['Многие ко многим', 'mm']]) }, build: function (X) {
      var v = X.p.v;
      if (v === '1') {
        var s1 = "SELECT OrderNo, TRIM(value) AS Item\nFROM Lists\nCROSS APPLY STRING_SPLIT(Items, ',');", a = X.src('Lists'), out = X.run(s1).rows, cnt = {};
        var bx = a.rows.map(function (r) { return X.box(r.k, 'Заказ ' + r.k, out.filter(function (o) { return o[0] === r.k; }).map(function (o) { return { k: o.join('-'), t: o[1], from: 'Lists/' + r.k }; })); }); out.forEach(function (o) { cnt[o[1]] = 1; });
        return { sql: s1, final: 'res', frames: [X.f('В одной ячейке — список товаров. Сколько раз заказывали бумагу? По такому столбцу не посчитать.', X.mark(a, null, { hot: [1] }), { hl: 'FROM Lists' }),
          X.f('**1НФ: в ячейке одно значение.** Режем список по запятой.', X.zones('z', bx), { hl: "STRING_SPLIT(Items, ',')" }),
          X.f('Каждый товар — своя строка. Теперь работают `WHERE`, `COUNT` и `JOIN`.', X.res(s1, { key: function (c) { return c.join('-'); }, from: function (c) { return 'z/' + c.join('-'); } }), { ask: X.ask('Сколько строк получится?', [String(out.length), String(a.rows.length), String(Object.keys(cnt).length)], 'По строке на каждый товар каждого заказа.') })] };
      }
      if (v === '2') {
        var b = X.src('Lines', ['OrderNo', 'ItemID', 'Qty', 'ItemName']), it = X.run('SELECT DISTINCT ItemID, ItemName FROM Lines ORDER BY ItemID').rows, first = {}; b.rows.forEach(function (r) { if (!first[r.c[1]]) first[r.c[1]] = r.k; });
        return { sql: 'SELECT DISTINCT ItemID, ItemName\nFROM Lines;', frames: [X.f('Строки заказов. Ключ — **пара** «заказ + товар».', X.mark(b, null, { hot: [0, 1] })),
          X.f('Спросим каждый столбец: от чего ты зависишь? Количество — от пары. Название — **только от товара**, то есть от части ключа.', X.mark(b, function (r) { return { g: +r.c[1] - 7, hc: [3] }; }, { hot: [1, 3] }), { ask: X.ask('Какой столбец стоит не на своём месте?', ['ItemName', 'Qty', 'OrderNo'], 'Название одинаково во всех заказах с этим товаром.') }),
          X.f('**2НФ: столбец зависит от всего ключа.** Название уходит в таблицу товаров, количество остаётся.', [X.mark(b, function (r) { return { c: r.c.slice(0, 3), g: +r.c[1] - 7, hc: null }; }, { name: 'OrderItems', cols: ['OrderNo', 'ItemID', 'Qty'] }), X.t('i', 'Items', ['ItemID', 'ItemName'], it.map(function (r) { return { k: r[0], c: r, g: +r[0] - 7, from: 'Lines/' + first[r[0]] }; }))], { hl: 'DISTINCT ItemID, ItemName', links: b.rows.map(function (r) { return { a: 'Lines/' + r.k, b: 'i/' + r.c[1] }; }) })] };
      }
      if (v === 'mm') {
        var e = X.src('Staff2', null, { name: 'Employees' }), c = X.src('Courses'), l = X.src('Links', ['EmpID', 'CourseID'], { name: 'EmployeeCourses' }), sq = 'SELECT s.Name, c.Title\nFROM Links l\nJOIN Staff2 s ON s.EmpID = l.EmpID\nJOIN Courses c ON c.CourseID = l.CourseID;', ln = l.rows.map(function (r) { return { a: 'Staff2/' + r.c[0], b: 'Links/' + r.k }; }).concat(l.rows.map(function (r) { return { a: 'Links/' + r.k, b: 'Courses/' + r.c[1] }; }));
        return { sql: sq, frames: [X.f('Асель прошла два курса. На курс «Касса» ходили двое. Куда записать ссылку: в сотрудника или в курс?', [e, c]),
          X.f('В одну ячейку два номера не положишь. Нужна третья таблица — **связка**: одна строка — одна пара.', [e, l, c], { links: ln, hl: 'FROM Links l', ask: X.ask('Сколько строк в связке: один сотрудник прошёл два курса, другой один?', ['3', '2', '4'], 'По строке на каждую пару «сотрудник + курс».') }),
          X.f('Ключ связки — сама пара, поэтому одинаковых строк не будет. Прочитать её помогают два `JOIN`.', X.t('res', 'Результат', ['Name', 'Title'], X.run(sq).rows.map(function (r, i) { return { k: 'x' + i, c: r, from: 'Links/' + (i + 1) }; }), { result: true }), { hl: 'JOIN Courses c ON c.CourseID = l.CourseID' })], final: 'res' };
      }
      var sh = X.src('Sheet'), names = X.col('SELECT DISTINCT Supplier FROM Sheet ORDER BY Supplier'), gi = function (r) { return { g: names.indexOf(r.c[1]) }; }, sup = X.run('SELECT ROW_NUMBER() OVER (ORDER BY Supplier) AS ID, Supplier, MIN(Phone) AS Phone, MIN(OrderNo) FROM Sheet GROUP BY Supplier').rows;
      return { sql: 'SELECT Supplier, MIN(Phone) AS Phone\nFROM Sheet\nGROUP BY Supplier;', frames: [X.f('Лист закупок: телефон поставщика вписан в каждый заказ.', sh),
        X.f('У «Канцтоваров» три строки, а телефонов **два**. Поменяли в одном месте, забыли в другом. Какой верный?', X.mark(sh, function (r) { return { g: names.indexOf(r.c[1]), hc: r.c[1] === 'Канцтовары' ? [2] : null }; }, { hot: [2] })),
        X.f('Телефон зависит от поставщика, а не от заказа. **3НФ**: такому столбцу место в таблице поставщиков.', [X.mark(sh, function (r) { return Object.assign(gi(r), { c: [r.c[0], String(names.indexOf(r.c[1]) + 1)], hc: [1] }); }, { name: 'Orders', cols: ['OrderNo', 'SupplierID'] }), X.t('s', 'Suppliers', ['ID', 'Name', 'Phone'], sup.map(function (r, i) { return { k: r[0], c: r.slice(0, 3), g: i, from: 'Sheet/' + r[3] }; }))], { hl: 'GROUP BY Supplier', links: sh.rows.map(function (r) { return { a: 'Sheet/' + r.k, b: 's/' + (names.indexOf(r.c[1]) + 1) }; }), ask: X.ask('Сколько раз теперь записан телефон «Канцтоваров»?', ['Один', 'Три', 'Ни разу'], 'Одна строка на поставщика, а заказы на неё ссылаются.') }),
        X.f('Телефон сменился — правим **одну** ячейку. Обычный `JOIN` собирает прежний лист, и номер верный во всех заказах.', [X.t('s', 'Suppliers', ['ID', 'Name', 'Phone'], sup.map(function (r, i) { return { k: r[0], c: i ? r.slice(0, 3) : [r[0], r[1], '55-00-55'], g: i, hc: i ? null : [2] }; })),
          X.t('j', 'Orders JOIN Suppliers', ['OrderNo', 'Name', 'Phone'], X.run("SELECT s.OrderNo, v.Name, v.Phone FROM Sheet s JOIN (VALUES (N'Канцтовары', '55-00-55'), (N'Тонер-Сервис', '70-70-70')) v(Name, Phone) ON v.Name = s.Supplier ORDER BY s.OrderNo").rows.map(function (r) { return { k: r[0], c: r, g: names.indexOf(r[1]), hc: r[1] === 'Канцтовары' ? [2] : null }; }))])] };
    } };
})(typeof window !== 'undefined' ? window : globalThis);
