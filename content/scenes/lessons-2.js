/* Анимации к урокам, модули 8–14. Помощники: X.group — строки по корзинам, X.join — пары строк, X.win — окно строка за строкой,
   X.sets — операции над списками (js/app/scenekit.js). Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var L = G.SCENES.lessons, P = G.SceneKit.pick;
  function every(rows) { return rows.map(function (_, i) { return i; }); }
  function upTo(rows, i) { return every(rows).slice(0, i + 1); }
  function plural(n) { return n === 1 ? 'строка' : n < 5 ? 'строки' : 'строк'; }

  /* ==================== МОДУЛЬ 8 ==================== */
  L.m08l1 = { title: 'Много строк → одно число', params: { a: P('Функция', ['COUNT(*)', 'COUNT(Bonus)', ['COUNT(DISTINCT)', 'COUNT(DISTINCT Dept)'], 'SUM(Bonus)', ['AVG(Bonus)', 'AVG(Bonus * 1.0)'], 'MAX(Salary)', 'MIN(Salary)']) }, build: function (X) {
    var C = { 'COUNT(*)': ['`COUNT(*)` считает **строки**. Что в них — неважно.', '4', '5'], 'COUNT(Bonus)': ['`COUNT(столбец)` считает только **непустые** значения. Ноль считается, `NULL` — нет.', '6', '3'], 'COUNT(DISTINCT Dept)': ['Считаем **разные** значения: повторы не в счёт.', '6', '3'], 'SUM(Bonus)': ['`SUM` складывает значения и пропускает `NULL`.', 'NULL', '30'], 'AVG(Bonus * 1.0)': ['`AVG` делит на число **непустых** значений: на 4, а не на 6.', '5.83', 'NULL'], 'MAX(Salary)': ['`MAX` ищет самое большое значение.', '380', '6'], 'MIN(Salary)': ['`MIN` ищет самое маленькое значение.', '0', '50'] };
    var a = X.p.a, show = ['FullName', 'Dept', 'Salary', 'Bonus'], ci = show.indexOf((/Bonus|Dept|Salary/.exec(a) || [''])[0]), b = X.src('Staff', show), v = X.val('(SELECT ' + a + ' FROM Staff)'), seen = {};
    var m = X.mark(b, function (r) {
      var q = r.c[ci]; if (ci < 0) return { s: 'ok' };
      if (q === 'NULL') return { s: 'out', tag: 'пропуск' };
      if (a.indexOf('DISTINCT') > 0) { if (seen[q]) return { s: 'out', tag: 'повтор' }; seen[q] = 1; }
      return { s: a[0] === 'M' && q !== v ? 'dim' : 'ok' };
    }, { hot: ci >= 0 ? [ci] : [] });
    return { sql: 'SELECT ' + a + '\nFROM Staff;', value: v, frames: [
      X.f('Агрегатная функция смотрит на **все строки сразу** и возвращает одно число.', b, { hl: 'FROM Staff' }),
      X.f(C[a][0], m, { hl: a }),
      X.f('Шесть строк свернулись в одну: **' + v + '**.', X.big(v, 'ok', 'Staff/1'), { hl: a, ask: X.ask('Какой будет ответ?', [v, C[a][1], C[a][2]], 'Посмотрите, какие строки участвуют.') })] };
  } };
  L.m08l2 = { title: 'Раскладываем строки по корзинам', params: { b: P('GROUP BY', ['City', 'ClientType', 'City, ClientType', ['Ошибка 8120', 'e']]) }, build: function (X) {
    var b = X.p.b, base = { t: 'Clients', show: ['LastName', 'City', 'ClientType'], agg: 'COUNT(*) AS N' };
    if (b === 'e') {
      var sql = 'SELECT City, LastName, COUNT(*) AS N\nFROM Clients\nGROUP BY City;', g = X.group(Object.assign({ by: ['City'] }, base)), by = { hl: 'GROUP BY City' };
      return { sql: sql, err: true, frames: [X.f('Группируем клиентов по городу.', g.frames[1].blocks, by), X.f('Каждому городу — своя корзина.', g.frames[2].blocks, by),
        X.f('Строка на корзину одна, а фамилий в корзине «Бишкек» три. **Какую показать?** Сервер не знает.', X.t('q', 'Что писать?', ['City', 'LastName', 'N'], [{ k: 'a', c: ['Бишкек', '???', '3'], s: 'out', from: 'g/Бишкек' }, { k: 'b', c: ['Ош', '???', '2'], s: 'out', from: 'g/Ош' }], { hot: [1] }), { hl: 'LastName' }),
        X.f('Правило: каждый столбец в `SELECT` либо стоит в **GROUP BY**, либо внутри **агрегатной функции**.', X.res(sql), { hl: 'LastName', ask: X.ask('Что сделает сервер?', ['Вернёт ошибку', 'Возьмёт первую фамилию', 'Покажет все фамилии'], 'Угадывать он не станет.') })] };
    }
    var two = b.indexOf(',') > 0;
    return X.group(Object.assign({ by: b.split(', '), say: { boxes: two ? 'Корзина — это **сочетание** города и типа. Корзин стало больше.' : 'Каждому разному значению — своя корзина.' }, ask: { groups: X.ask('Сколько получится групп?', two ? ['4', '3', '6'] : b === 'City' ? ['3', '6', '2'] : ['2', '6', '3'], 'Посчитайте разные значения (сочетания).') } }, base));
  } };
  L.m08l3 = { title: 'WHERE до групп, HAVING после', params: { h: P('Фильтр', [['WHERE', 'w'], ['HAVING', 'h'], ['Оба сразу', 'b']]) }, build: function (X) {
    var h = X.p.h;
    return X.group({ t: 'Payments', show: ['PayID', 'Category', 'Amount'], by: ['Category'], agg: 'SUM(Amount) AS Total', aggSrc: 'Amount', where: h !== 'h' ? 'Amount >= 200' : null, having: h !== 'w' ? 'SUM(Amount) >= 300' : null, order: 'Total DESC', say: { where: '**WHERE** работает первым и смотрит на **отдельные строки**. Мелкие платежи выброшены ещё до групп.', having: '**HAVING** работает после группировки и смотрит на **итог корзины**.', end: '**ORDER BY** — последним, поэтому он уже знает псевдоним `Total`.' }, ask: { having: { pick: 'Нажмите на группы, которые пройдут HAVING' } } });
  } };
  L.m08l4 = { title: 'Сводная таблица из CASE', params: { v: P('Что считаем', [['Суммы по валютам', 's'], ['Доля', 'd']]) }, build: function (X) {
    var b = X.src('Accounts'), kgs = "CASE WHEN Currency = N'KGS' THEN Balance END", usd = "CASE WHEN Currency = N'USD' THEN Balance END", col = function (e) { return X.col('SELECT ' + e + ' FROM Accounts'); };
    if (X.p.v === 's') {
      var b1 = X.add(b, 'KGS', col(kgs)), b2 = X.add(b1, 'USD', col(usd)), sql = 'SELECT ClientID,\n  SUM(' + kgs + ') AS KGS,\n  SUM(' + usd + ') AS USD\nFROM Accounts\nGROUP BY ClientID;';
      return { sql: sql, final: 'res', frames: [
        X.f('Валюты идут в столбик. Хотим развернуть их в **столбцы**, как сводная в Excel.', X.mark(b, null, { hot: [2] }), { hl: 'FROM Accounts' }),
        X.f('Первый `CASE` переносит в свой столбец только сомы. Остальное — `NULL`.', b1, { hl: kgs }),
        X.f('Второй `CASE` — только доллары.', b2, { hl: usd }),
        X.f('Группируем по клиенту: у клиента 1 две строки одного цвета.', X.mark(b2, function (r) { return { g: { 1: 0, 2: 1, 3: 2, 5: 3 }[r.c[1]] }; }, { hot: [1] }), { hl: 'GROUP BY ClientID' }),
        X.f('**SUM** сложил каждый столбец внутри группы и пропустил `NULL`. Сводная готова.', X.res(sql, { from: function (c) { return 'Accounts/' + { 1: 101, 2: 103, 3: 104, 5: 105 }[c[0]]; } }), { hl: 'SUM', ask: X.ask('Сколько строк останется?', ['4 — по числу клиентов со счетами', '5 — по числу счетов', '2 — по числу валют'], 'Одна группа — одна строка.') })] };
    }
    var fl = "CASE WHEN Currency = N'KGS' THEN 1 ELSE 0 END", e = 'CAST(100.0 * SUM(' + fl + ') / COUNT(*) AS DECIMAL(5,1))', v = X.val('(SELECT ' + e + ' FROM Accounts)'), f = X.add(b, 'Флаг', col(fl));
    return { sql: 'SELECT ' + e + ' AS Pct\nFROM Accounts;', value: v, frames: [
      X.f('Какая доля счетов — сомовые?', X.mark(b, null, { hot: [2] })), X.f('Помечаем сомовые счета единицей, остальные — нулём.', f, { hl: fl }),
      X.f('Сумма флагов — 3, всего строк — 5. `100.0` нужно, чтобы деление было дробным.', X.mark(f, function (r) { return { s: r.c[4] === '1' ? 'ok' : 'dim' }; }), { hl: '100.0' }),
      X.f('3 из 5 — это **' + v + '%**.', X.big(v, 'ok'), { hl: '/ COUNT(*)', ask: X.ask('Какая доля получится, в процентах?', [v, '3.0', '40.0'], '100 × 3 / 5.') })] };
  } };

  /* ==================== МОДУЛЬ 9 ==================== */
  L.m09l1 = { title: 'Как строки находят пару', params: { v: P('Пример', [['Счета + клиенты', 'a'], ['Платежи + счета', 'p'], ['Цепочка из трёх', 'c']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'a') return X.join({ l: 'Accounts', r: 'Clients', ls: ['AccountID', 'ClientID', 'Balance'], rs: ['ClientID', 'LastName'], on: ['ClientID', 'ClientID'], select: ['a.AccountID', 'c.LastName', 'a.Balance'], say: { from: 'В счетах есть номер клиента, но нет фамилии. Фамилия — в другой таблице. В Excel здесь помог бы ВПР.', res: 'К каждому счёту приехала фамилия. Клиентов **без счёта** в результате нет: пары не нашлось.' }, ask: { join: X.ask('Сколько счетов найдёт пару?', ['Все 5', '3', '6'], 'У каждого счёта есть свой клиент.') } });
    if (v === 'p') return X.join({ l: 'Payments', r: 'Accounts', ls: ['PayID', 'AccountID', 'Amount'], rs: ['AccountID', 'Currency'], on: ['AccountID', 'AccountID'], select: ['p.PayID', 'p.Amount', 'a.Currency'], say: { links: 'Один счёт нужен сразу нескольким платежам. Это нормально: «один ко многим».' } });
    var p = X.src('Payments', ['PayID', 'AccountID']), a = X.src('Accounts', ['AccountID', 'ClientID']), c = X.src('Clients', ['ClientID', 'LastName']), j1 = 'JOIN Accounts a ON a.AccountID = p.AccountID', j2 = 'JOIN Clients c ON c.ClientID = a.ClientID', sql = 'SELECT p.PayID, c.LastName\nFROM Payments p\n' + j1 + '\n' + j2 + ';';
    var l1 = p.rows.map(function (r) { return { a: 'Payments/' + r.k, b: 'Accounts/' + r.c[1] }; }), l2 = [[101, 1], [103, 2], [104, 3]].map(function (x) { return { a: 'Accounts/' + x[0], b: 'Clients/' + x[1] }; });
    return { sql: sql, final: 'res', frames: [X.f('Кто заплатил? В платеже фамилии нет. Дорога к ней идёт **через счёт**.', [p, a, c]), X.f('Первый `JOIN`: платёж находит свой счёт.', [X.mark(p, null, { hot: [1] }), X.mark(a, null, { hot: [0] }), c], { links: l1, hl: j1 }), X.f('Второй `JOIN`: счёт находит своего клиента.', [p, X.mark(a, null, { hot: [1] }), X.mark(c, null, { hot: [0] })], { links: l1.concat(l2), hl: j2 }), X.f('Цепочка сработала: у каждого платежа есть фамилия.', X.res(sql, { from: function (r) { return 'Payments/' + r[0]; } }), { hl: 'c.LastName' })] };
  } };
  L.m09l2 = { title: 'Кого потеряет INNER JOIN', params: { v: P('Соединение', [['INNER', 'i'], ['LEFT', 'l'], ['Чего нет', 'n'], ['Сколько счетов', 'c']]) }, build: function (X) {
    var v = X.p.v, on = 'LEFT JOIN Accounts a ON a.ClientID = c.ClientID', o = { l: 'Clients', r: 'Accounts', ls: ['ClientID', 'LastName'], rs: ['AccountID', 'ClientID', 'Balance'], on: ['ClientID', 'ClientID'], select: ['c.LastName', 'a.AccountID', 'a.Balance'], kind: v === 'i' ? 'INNER' : 'LEFT', isnull: v === 'n', say: { links: 'У Кима и Орозова счетов нет. У Асанова — сразу два.' } };
    if (v !== 'c') {
      o.say.res = v === 'i' ? 'Ким и Орозов **исчезли**: пары нет. Асанов повторился: счетов два.' : 'Все клиенты на месте. Где счёта нет, справа `NULL`.';
      if (v === 'n') o.say.end = 'Так ищут «клиентов без счёта», «товары без продаж» и всё, **чего нет**.';
      o.ask = { join: X.ask('У скольких клиентов нет ни одного счёта?', ['У двух', 'У одного', 'Таких нет'], 'Посмотрите, каких ClientID нет в правой таблице.') };
      return X.join(o);
    }
    var sql = 'SELECT c.LastName, COUNT(*) AS Stars, COUNT(a.AccountID) AS Accs\nFROM Clients c\n' + on + '\nGROUP BY c.LastName;', r = X.join(o).frames, tab = r[2].blocks[0];
    return { sql: sql, final: 'res', frames: [X.f('Сколько счетов у каждого клиента? Нужны все клиенты, поэтому `LEFT JOIN`.', r[1].blocks, { links: r[1].links, hl: on }),
      X.f('`COUNT(*)` считает **строки**. У Кима строка есть — та, что с `NULL`.', X.mark(tab, function (q) { return { s: q.c[1] === 'NULL' ? 'hot' : '' }; }), { hl: 'COUNT(*) AS Stars' }),
      X.f('`COUNT(*)` показал Киму 1, а счетов у него 0. Верно — **COUNT(a.AccountID)**: он не считает `NULL`.', X.mark(X.res(sql, { key: function (c) { return c[0]; } }), function (q) { return q.c[2] === '0' ? { s: 'hot' } : {}; }), { hl: 'COUNT(a.AccountID) AS Accs', ask: X.ask('Что покажет COUNT(*) для клиента без счетов?', ['1', '0', 'NULL'], 'LEFT JOIN оставил для него одну строку.') })] };
  } };
  L.m09l3 = { title: 'Две дорогие ловушки', db: { Limits: { cols: 'LimitID int, ClientID int, Limit int', rows: [[1, 1, 100], [2, 1, 200], [3, 2, 300]] } }, params: { v: P('Ловушка', [['Условие в WHERE', 'w'], ['Условие в ON', 'o'], ['Задвоение суммы', 'd'], ['Как исправить', 'f']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'w' || v === 'o') {
      var C = X.src('Clients', ['ClientID', 'LastName']), A = X.src('Accounts', ['AccountID', 'ClientID', 'Currency']), wh = v === 'w', cond = "a.Currency = N'USD'", on = 'LEFT JOIN Accounts a ON a.ClientID = c.ClientID', sel = 'SELECT c.LastName, a.AccountID, a.Currency\nFROM Clients c\n' + on, sql = sel + (wh ? '\nWHERE ' : '\n  AND ') + cond + ';', key = function (r) { return r[0] + r[1]; }, us = function (r) { return r.c[2] === 'USD'; };
      var ln = A.rows.filter(function (r) { return wh || us(r); }).map(function (r) { return { a: 'Clients/' + r.c[1], b: 'Accounts/' + r.k }; }), all = X.mark(X.res(sel, { key: key }), null, { name: 'После LEFT JOIN', result: false });
      var fr = [X.f('Задача: **все** клиенты и их долларовые счета, если они есть.', [C, A]), X.f(wh ? 'Сначала `LEFT JOIN` соединяет по номеру клиента.' : 'Условие стоит в **ON**: в пару берём только долларовые счета.', [C, wh ? A : X.mark(A, function (r) { return { s: us(r) ? 'ok' : 'dim' }; })], { links: ln, hl: wh ? on : 'AND ' + cond })];
      if (wh) { fr.push(X.f('Пока всё верно: все клиенты здесь.', all, { hl: 'LEFT JOIN Accounts a' })); fr.push(X.f('Но `WHERE` проверяет строки **после** соединения. `NULL` = USD — «неизвестно», и клиенты без счёта вылетели.', X.mark(all, function (r) { return { s: us(r) ? 'ok' : 'out' }; }), { hl: 'WHERE ' + cond, ask: { pick: 'Нажмите на строки, которые останутся после WHERE' } })); }
      fr.push(X.f(wh ? '`LEFT JOIN` превратился в `INNER JOIN`. Осталось 2 клиента из 6.' : 'Все 6 клиентов на месте. Нет долларового счёта — справа `NULL`. **Так правильно.**', X.res(sql, { key: key }), { hl: cond }));
      return { sql: sql, frames: fr, final: 'res' };
    }
    var a = X.src('Accounts', ['AccountID', 'ClientID', 'Balance']), l = X.src('Limits'); a.rows = a.rows.filter(function (r) { return +r.c[1] <= 2; });
    if (v === 'd') {
      var j = 'JOIN Limits l ON l.ClientID = a.ClientID', q = 'SELECT SUM(a.Balance) AS Total\nFROM Accounts a\n' + j + ';', rows = X.run('SELECT a.AccountID, l.LimitID, a.ClientID, a.Balance FROM Accounts a ' + j).rows, t = X.val('(' + q.replace(' AS Total', '').replace(';', '') + ')');
      return { sql: q, value: t, frames: [X.f('Настоящая сумма остатков: 5000 + 300 + 12000 = **17300**.', [X.mark(a, null, { hot: [2] }), l]),
        X.f('У клиента 1 два счёта **и** два лимита. Каждый счёт найдёт пару с каждым лимитом.', [a, l], { links: rows.map(function (r) { return { a: 'Accounts/' + r[0], b: 'Limits/' + r[1] }; }), hl: j }),
        X.f('2 × 2 = 4 строки. Остатки клиента 1 повторились **дважды**.', X.t('res', 'После JOIN', ['AccountID', 'LimitID', 'ClientID', 'Balance'], rows.map(function (r) { return { k: r[0] + '-' + r[1], c: r, from: 'Accounts/' + r[0], s: r[2] === '1' ? 'hot' : '' }; }), { hot: [3] }), { hl: j, ask: X.ask('Сколько строк получится у клиента 1?', ['4', '2', '1'], '2 счёта × 2 лимита.') }),
        X.f('Сумма выросла до **' + t + '** вместо 17300. Ошибки нет — просто неверное число в отчёте.', X.big(t, 'out'), { hl: 'SUM(a.Balance)' })] };
    }
    var inn = 'SELECT ClientID, SUM(Limit) AS Lim FROM Limits GROUP BY ClientID', q2 = 'WITH S AS (' + inn + ')\nSELECT a.AccountID, a.Balance, S.Lim\nFROM Accounts a\nJOIN S ON S.ClientID = a.ClientID;', s = X.q('S', 'S', 'SELECT ClientID AS k_, ClientID, SUM(Limit) AS Lim FROM Limits GROUP BY ClientID'), s0 = X.mark(s, function (r) { return { from: 'Limits/' + { 1: 1, 2: 3 }[r.k] }; });
    return { sql: q2, final: 'res', frames: [X.f('Лечение: сначала **сверните** лимиты до одной строки на клиента.', [a, X.mark(l, function (r) { return { g: +r.c[1] }; })], { hl: 'FROM Limits' }), X.f('Теперь у каждого клиента одна строка с лимитом.', [a, s0], { hl: inn }), X.f('Каждый счёт находит ровно одну пару.', [a, s], { links: a.rows.map(function (r) { return { a: 'Accounts/' + r.k, b: 'S/' + r.c[1] }; }), hl: 'JOIN S ON S.ClientID = a.ClientID' }), X.f('Строк столько же, сколько счетов. Остатки не задвоены: сумма снова 17300.', X.res(q2, { from: function (c) { return 'Accounts/' + c[0]; } }))] };
  } };
  L.m09l4 = { title: 'Сама с собой, со всеми, на дату', db: { Months: { cols: 'M int, Mon text', rows: [[1, 'янв'], [2, 'фев'], [3, 'мар']] }, Shops: { cols: 'S int, Shop text', rows: [[1, 'Чуй'], [2, 'Южный']] }, Deals: { cols: 'DealID int, D date, Usd int', rows: [[1, '2026-10-01', 10], [2, '2026-10-03', 20], [3, '2026-10-02', 5]] }, Rates: { cols: 'RateID int, D date, Rate dec(6,2)', rows: [[1, '2026-10-01', 87.4], [2, '2026-10-02', 87.5], [3, '2026-10-03', 87.9]] } }, params: { v: P('Пример', [['Сотрудник и начальник', 's'], ['Все со всеми', 'x'], ['Курс на дату', 'r']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 's') return X.join({ l: 'Staff', r: 'Staff', la: 'e', ra: 'm', ls: ['FullName', 'ManagerID'], rs: ['EmployeeID', 'FullName'], on: ['ManagerID', 'EmployeeID'], kind: 'LEFT', select: ['e.FullName', 'm.FullName AS Manager'], say: { from: 'Начальник — тоже сотрудник. Берём **одну** таблицу дважды под разными именами: `e` и `m`.', links: 'Номер начальника слева ищем среди сотрудников справа.', res: 'У Айгуль начальника нет. `LEFT JOIN` её сохранил.' }, ask: { join: X.ask('Кто начальник Данияра (ManagerID = 3)?', ['Вера', 'Айгуль', 'Бакыт'], 'Ищем EmployeeID = 3 в правой копии.') } });
    if (v === 'r') return X.join({ l: 'Deals', r: 'Rates', ls: ['D', 'Usd'], rs: ['D', 'Rate'], on: ['D', 'D'], select: ['d.D', 'd.Usd', 'r.Rate', 'd.Usd * r.Rate AS Kgs'], say: { from: 'Сделка в долларах, а курс каждый день свой. Соединяем **по дате**.', links: 'Каждая сделка берёт курс своего дня.', res: 'Сумма в сомах посчитана по курсу на дату сделки.' } });
    var s = X.src('Shops', ['Shop']), m = X.src('Months', ['Mon']), q = 'SELECT s.Shop, m.Mon\nFROM Shops s\nCROSS JOIN Months m;', ln = []; s.rows.forEach(function (a) { m.rows.forEach(function (b) { ln.push({ a: 'Shops/' + a.k, b: 'Months/' + b.k }); }); });
    return { sql: q, final: 'res', frames: [X.f('Нужна сетка отчёта: каждый магазин за каждый месяц, даже если продаж не было.', [s, m]), X.f('**CROSS JOIN** соединяет каждую строку с каждой. Условия `ON` нет.', [s, m], { links: ln, hl: 'CROSS JOIN Months m' }), X.f('2 × 3 = 6 строк. Дальше к сетке через `LEFT JOIN` подключают продажи.', X.res(q, { from: function (c) { return 'Shops/' + (c[0] === 'Чуй' ? 1 : 2); } }), { hl: 'CROSS JOIN Months m', ask: X.ask('Сколько строк получится из 2 магазинов и 3 месяцев?', ['6', '5', '3'], '2 × 3.') })] };
  } };

  /* ==================== МОДУЛЬ 10 ==================== */
  L.m10l1 = { title: 'Сначала внутренний запрос', params: { v: P('Подзапрос как', [['Значение', 'v'], ['Список', 'l'], ['Таблица', 't']]) }, build: function (X) {
    var v = X.p.v, q, f;
    if (v === 'v') {
      q = '(SELECT AVG(Amount) FROM Payments)'; var a = X.val(q);
      f = X.film({ t: 'Payments', show: ['PayID', 'Category', 'Amount'], where: 'Amount > ' + q, say: { test: 'Теперь это обычное условие: `Amount > ' + a + '`.' } });
      f.frames.splice(1, 0, X.f('Сначала выполняется запрос **в скобках**. Он вернул одно число: ' + a + '.', [f.frames[0].blocks[0], X.big(a, 'hot', 'Payments/1')], { hl: q, ask: X.ask('Что выполнится первым?', ['Запрос в скобках', 'Внешний SELECT'], 'Внешнему запросу нужен готовый ответ.') })); return f;
    }
    if (v === 'l') {
      q = "(SELECT ClientID FROM Accounts WHERE Currency = N'USD')";
      f = X.film({ t: 'Clients', show: ['ClientID', 'LastName', 'City'], where: 'ClientID IN ' + q, say: { test: 'Номер клиента есть в списке? Оставляем.' } });
      f.frames.splice(1, 0, X.f('Запрос в скобках вернул **список** клиентов с долларовым счётом.', [f.frames[0].blocks[0], X.q('L', 'Список', "SELECT AccountID, ClientID FROM Accounts WHERE Currency = N'USD'")], { hl: q })); return f;
    }
    var g = X.group({ t: 'Payments', show: ['PayID', 'AccountID', 'Amount'], by: ['AccountID'], agg: 'SUM(Amount) AS Total', aggSrc: 'Amount' }).frames, sql = 'SELECT AVG(t.Total) AS AvgTotal\nFROM (SELECT AccountID, SUM(Amount) AS Total\n      FROM Payments\n      GROUP BY AccountID) t;', r = X.run(sql).rows[0][0];
    return { sql: sql, value: r, frames: [X.f('Вопрос: сколько в среднем тратят **с одного счёта**? Нужны два шага.', g[0].blocks, { hl: 'FROM Payments' }), X.f('Внутренний запрос раскладывает платежи по счетам и считает суммы.', X.mark ? [Object.assign({}, g[3].blocks[0])] : [], { hl: 'GROUP BY AccountID' }), X.f('Его результат — **таблица**. Имени в базе у неё нет, поэтому имя `t` обязательно даёте вы.', X.mark(g[4].blocks[0], function (q) { return { from: 'g/' + q.k }; }, { name: 't', result: false }), { hl: ') t' }), X.f('Внешний запрос берёт среднее уже от этих сумм: **' + r + '**.', X.big(r, 'ok', 'res/101'), { hl: 'AVG(t.Total) AS AvgTotal', ask: X.ask('От каких чисел берётся среднее?', ['От трёх сумм по счетам', 'От семи платежей'], 'Внешний запрос видит только таблицу t.') })] };
  } };
  L.m10l2 = { title: 'Подзапрос смотрит на свою строку', params: { v: P('Пример', [['Среднее по своему счёту', 'c'], ['EXISTS', 'e'], ['NOT IN и NULL', 'n'], ['NOT EXISTS', 'x']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'c') {
      var b = X.src('Payments', ['PayID', 'AccountID', 'Amount']), rows = X.run('SELECT p.PayID, p.AccountID, p.Amount, (SELECT AVG(q.Amount) FROM Payments q WHERE q.AccountID = p.AccountID) FROM Payments p').rows, done = {}, sql = 'SELECT p.PayID, p.AccountID, p.Amount\nFROM Payments p\nWHERE p.Amount > (SELECT AVG(q.Amount)\n                  FROM Payments q\n                  WHERE q.AccountID = p.AccountID);', cols = { cols: b.cols.concat(['Среднее']) };
      var fr = [X.f('Какие платежи больше среднего **по своему** счёту? Среднее у каждой строки своё.', b, { hl: 'FROM Payments p' })];
      [0, 2, 3].forEach(function (h) { done[h] = 1; fr.push(X.f('Платёж ' + (h + 1) + ', счёт ' + rows[h][1] + '. Подзапрос берёт платежи **этого** счёта: среднее ' + rows[h][3] + '.', X.mark(b, function (r, i) { return { c: r.c.concat([done[i] ? rows[i][3] : '…']), s: i === h ? 'hot' : rows[i][1] === rows[h][1] ? 'ok' : 'dim', hc: i === h ? [3] : null }; }, cols), { hl: 'WHERE q.AccountID = p.AccountID' })); });
      fr.push(X.f('Среднее посчитано для каждой строки.', X.mark(b, function (r, i) { return { c: r.c.concat([rows[i][3]]), hc: [3] }; }, cols), { hl: '(SELECT AVG(q.Amount)' }));
      fr.push(X.f('Сравниваем каждую сумму со **своим** средним.', X.mark(b, function (r, i) { return { c: r.c.concat([rows[i][3]]), s: +rows[i][2] > +rows[i][3] ? 'ok' : 'out' }; }, cols), { hl: 'WHERE p.Amount >', ask: { pick: 'Нажмите на платежи больше среднего по своему счёту' } }));
      fr.push(X.f('Остались крупные для своего счёта платежи.', X.res(sql, { from: function (c) { return 'Payments/' + c[0]; } })));
      return { sql: sql, frames: fr, final: 'res' };
    }
    if (v === 'e') {
      var C = X.src('Clients', ['ClientID', 'LastName']), A = X.src('Accounts', ['AccountID', 'ClientID']), q = 'SELECT c.ClientID, c.LastName\nFROM Clients c\nWHERE EXISTS (SELECT 1 FROM Accounts a WHERE a.ClientID = c.ClientID);', has = X.col('SELECT ClientID FROM Accounts'), ln = A.rows.map(function (r) { return { a: 'Clients/' + r.c[1], b: 'Accounts/' + r.k }; });
      return { sql: q, final: 'res', frames: [X.f('У кого есть хотя бы один счёт? Сами счета показывать не нужно.', [C, A]),
        X.f('Асанов: первый же счёт найден — ответ «да». Второй **не ищем**.', [X.mark(C, function (r) { return r.k === '1' ? { s: 'hot' } : {}; }), X.mark(A, function (r) { return { s: r.k === '101' ? 'ok' : 'dim' }; })], { links: ln.slice(0, 1), hl: 'EXISTS' }),
        X.f('Проверяем каждого клиента: да или нет.', [X.mark(C, function (r) { return has.indexOf(r.k) >= 0 ? { s: 'ok', tag: '✓ да' } : { s: 'out', tag: '✕ нет' }; }), A], { links: ln, hl: 'WHERE a.ClientID = c.ClientID', ask: { pick: 'Нажмите на клиентов, у которых есть счёт' } }),
        X.f('Асанов в результате **один раз**, хотя счетов у него два. `JOIN` повторил бы его дважды.', X.res(q, { from: function (c) { return 'Clients/' + c[0]; } }))] };
    }
    var not = v === 'n', f = X.film({ t: 'Staff', show: ['EmployeeID', 'FullName', 'ManagerID'], where: not ? 'EmployeeID NOT IN (SELECT ManagerID FROM Staff)' : 'NOT EXISTS (SELECT 1 FROM Staff s WHERE s.ManagerID = Staff.EmployeeID)', ask: not ? { where: X.ask('Сколько строк вернёт NOT IN, если в списке есть NULL?', ['Ни одной', 'Три', 'Все шесть'], 'Сравнение с NULL даёт «неизвестно».') } : {}, say: { from: 'Кто **никем не руководит**? Их номера нет среди `ManagerID`.', test: not ? 'Номер 5 не равен неизвестному? **Неизвестно**. Из-за одного `NULL` в списке «да» не будет ни у кого.' : '**NOT EXISTS** спрашивает: есть ли подчинённые? Ответ всегда «да» или «нет». `NULL` не мешает.', where: not ? 'Пусто! Ошибки нет, поэтому ловушку легко не заметить. Берите `NOT EXISTS`.' : null, end: not ? 'Результат пустой, хотя таких сотрудников трое.' : null } });
    if (not) f.frames.splice(1, 0, X.f('Список из скобок. В нём есть `NULL`: у Айгуль нет начальника.', [f.frames[0].blocks[0], X.mark(X.q('L', 'Список', 'SELECT EmployeeID, ManagerID FROM Staff'), function (r) { return r.c[0] === 'NULL' ? { s: 'hot' } : {}; })], { hl: '(SELECT ManagerID FROM Staff)' }));
    return f;
  } };
  L.m10l3 = { title: 'Свой подзапрос для каждой строки', params: { v: P('Вариант', [['CROSS APPLY', 'CROSS'], ['OUTER APPLY', 'OUTER']]) }, build: function (X) {
    var cross = X.p.v === 'CROSS', A = X.src('Accounts', ['AccountID', 'Currency']), Q = X.src('Payments', ['PayID', 'AccountID', 'Amount']), sql = 'SELECT a.AccountID, x.Amount\nFROM Accounts a\n' + X.p.v + ' APPLY (SELECT TOP (2) p.Amount\n  FROM Payments p\n  WHERE p.AccountID = a.AccountID\n  ORDER BY p.Amount DESC) x;', all = X.run(sql).rows, got = [];
    var fr = [X.f('Нужны **две самые крупные** операции каждого счёта. Обычный `TOP` даст две на всю таблицу.', [A, Q], { hl: 'FROM Accounts a' })];
    ['101', '102', '103'].forEach(function (id) {
      var top = X.col('SELECT TOP (2) PayID FROM Payments WHERE AccountID = ' + id + ' ORDER BY Amount DESC'), none = !top.length;
      got = got.map(function (r) { return { k: r.k, c: r.c }; }).concat(all.filter(function (r) { return r[0] === id; }).map(function (r, i) { return { k: id + '-' + i, c: r, from: none ? 'Accounts/' + id : 'Payments/' + top[i] }; }));
      fr.push(X.f(none ? 'Счёт 102: операций нет. ' + (cross ? '**CROSS APPLY** такую строку выбрасывает.' : '**OUTER APPLY** оставляет её с `NULL`.') : 'Счёт ' + id + ': подзапрос выполняется **для него** и берёт две крупнейшие операции.', [X.mark(A, function (r) { return r.k === id ? { s: 'hot' } : {}; }), X.mark(Q, function (r) { return { s: top.indexOf(r.k) >= 0 ? 'ok' : r.c[1] === id ? '' : 'dim' }; }), X.t('res', 'Результат', ['AccountID', 'Amount'], got, { result: true })], { links: top.map(function (p) { return { a: 'Accounts/' + id, b: 'Payments/' + p }; }), hl: 'WHERE p.AccountID = a.AccountID', ask: none ? X.ask('Что будет со счётом 102 без операций?', cross ? ['Пропадёт из результата', 'Останется с NULL'] : ['Останется с NULL', 'Пропадёт из результата'], 'CROSS похож на INNER JOIN, OUTER — на LEFT JOIN.') : null }));
    });
    var n = {};
    fr.push(X.f('Так для каждого счёта. Топ-2 в каждой группе готов.', X.res(sql, { key: function (c) { n[c[0]] = (n[c[0]] || 0) + 1; return c[0] + '-' + (n[c[0]] - 1); } })));
    return { sql: sql, frames: fr, final: 'res' };
  } };

  /* ==================== МОДУЛЬ 11 ==================== */
  var LISTS = { Phones: { cols: 'Name text', rows: [['Асанов'], ['Ким'], ['Исаева']] }, Mails: { cols: 'Name text', rows: [['Ким'], ['Орозов'], ['Исаева']] }, September: { cols: 'Name text', rows: [['Асанов'], ['Ким'], ['Исаева'], ['Ким']] }, October: { cols: 'Name text', rows: [['Ким'], ['Исаева'], ['Орозов']] } };
  L.m11l1 = { title: 'Складываем два списка', db: LISTS, params: { o: P('Операция', ['UNION ALL', 'UNION', ['Разное число столбцов', 'e']]) }, build: function (X) {
    if (X.p.o === 'e') {
      var sql = 'SELECT ClientID, LastName FROM Clients\nUNION ALL\nSELECT EmployeeID FROM Staff;', c = X.src('Clients', ['ClientID', 'LastName']), s = X.src('Staff', ['EmployeeID']); c.rows = c.rows.slice(0, 3); s.rows = s.rows.slice(0, 3);
      return { sql: sql, err: true, frames: [X.f('Второй список встаёт **под** первым: столбец под столбцом.', [c, s]), X.f('В первом два столбца, во втором один. Под фамилии поставить нечего — сервер отвечает ошибкой.', [c, X.res(sql)], { hl: 'SELECT EmployeeID', ask: X.ask('Соединятся ли эти списки?', ['Нет, будет ошибка', 'Да, пустое место заполнит NULL'], 'Число столбцов должно совпадать.') })] };
    }
    return X.sets(X.p.o, 'Phones', 'Mails', ['Два списка контактов: из телефона и из почты.', 'Ким и Исаева есть в обоих.', X.p.o === 'UNION' ? '**UNION** склеил и убрал повторы. На это нужно время, поэтому без необходимости берите `UNION ALL`.' : '**UNION ALL** склеил всё как есть: 3 + 3.', 'Имя столбца результата взято из **первого** запроса.']);
  } };
  L.m11l2 = { title: 'Кто остался, кто ушёл', db: LISTS, params: { o: P('Вопрос', [['Остались', 'i'], ['Ушли', 'e'], ['Новые', 'n']]) }, build: function (X) {
    var o = X.p.o, a = 'Кто покупал в сентябре и кто — в октябре. Ким в сентябре приходила дважды.', b = 'Отмечены те, кто есть в обоих месяцах.';
    if (o === 'n') return X.sets('EXCEPT', 'October', 'September', [a, b, '**EXCEPT** наоборот: октябрь минус сентябрь. Это **новые** клиенты.', 'Порядок важен: `A EXCEPT B` и `B EXCEPT A` — разные вопросы.']);
    return o === 'i' ? X.sets('INTERSECT', 'September', 'October', [a, b, '**INTERSECT** — кто есть и там, и там: удержанные клиенты. Повтор Ким убран.', 'Повторы убираются сами, `DISTINCT` не нужен.']) : X.sets('EXCEPT', 'September', 'October', [a, b, '**EXCEPT** — были в сентябре, но не в октябре: ушедшие клиенты.', 'Поменяйте запросы местами — получите новых клиентов.']);
  } };

  /* ==================== МОДУЛЬ 12 ==================== */
  L.m12l1 = { title: 'Запрос по шагам', build: function (X) {
    var s1 = 'SELECT AccountID, SUM(Amount) AS Total FROM Payments GROUP BY AccountID', s2 = 'SELECT AccountID, Total FROM Totals WHERE Total >= 500', s3 = 'SELECT c.LastName, b.Total', sql = 'WITH Totals AS (\n  ' + s1 + '\n),\nBig AS (\n  ' + s2 + '\n)\n' + s3 + '\nFROM Big b\nJOIN Accounts a ON a.AccountID = b.AccountID\nJOIN Clients c ON c.ClientID = a.ClientID;';
    var g = { 101: 0, 103: 1, 104: 2 }, own = { 101: 1, 103: 3, 104: 4 }, t = X.q('Totals', 'Шаг 1: Totals', 'SELECT AccountID AS k_, AccountID, SUM(Amount) AS Total FROM Payments GROUP BY AccountID'), ok = function (r) { return +r.c[1] >= 500; };
    var big = X.mark(t, function (r) { return ok(r) ? { from: 'Totals/' + r.k } : null; }, { id: 'Big', name: 'Шаг 2: Big' });
    return { sql: sql, final: 'res', frames: [
      X.f('Кто потратил от 500? Делим задачу на шаги и даём каждому **имя**.', X.mark(X.src('Payments', ['PayID', 'AccountID', 'Amount']), function (r) { return { g: g[r.c[1]] }; }), { hl: 'WITH' }),
      X.f('Шаг 1, `Totals`: сумма по каждому счёту.', X.mark(t, function (r) { return { from: 'Payments/' + own[r.k], g: g[r.k] }; }), { hl: s1, ask: X.ask('Сколько строк будет в Totals?', ['3 — по числу счетов', '7 — по числу платежей', '1'], 'GROUP BY даёт строку на каждый счёт.') }),
      X.f('Шаг 2, `Big`: берёт результат шага 1 **по имени** и отбирает крупные.', [X.mark(t, function (r) { return { s: ok(r) ? 'ok' : 'out' }; }), big], { hl: s2 }),
      X.f('Последний `SELECT` добавляет фамилии. Читать такой запрос легко: сверху вниз.', X.res(sql, { from: function (c, i) { return 'Big/' + big.rows[i].k; } }), { hl: s3 })] };
  } };
  L.m12l2 = { title: 'Запрос, который вызывает сам себя', params: { v: P('Пример', [['Числа 1–5', 'n'], ['Календарь', 'c'], ['Дерево подчинения', 't']]) }, build: function (X) {
    var v = X.p.v, fr = [], sql, a, r, all;
    if (v === 't') {
      a = 'SELECT EmployeeID, FullName, 1 AS Lvl FROM Staff WHERE ManagerID IS NULL'; r = 'SELECT s.EmployeeID, s.FullName, t.Lvl + 1 FROM Staff s JOIN Tree t ON s.ManagerID = t.EmployeeID'; sql = 'WITH Tree AS (\n  ' + a + '\n  UNION ALL\n  ' + r + '\n)\nSELECT FullName, Lvl FROM Tree ORDER BY Lvl, FullName;'; all = X.run(sql).rows;
      var boss = {}; X.run('SELECT e.FullName, m.FullName FROM Staff e JOIN Staff m ON m.EmployeeID = e.ManagerID').rows.forEach(function (x) { boss[x[0]] = x[1]; });
      [1, 2, 3].forEach(function (l) {
        fr.push(X.f(l === 1 ? 'Начало (**якорь**): тот, у кого нет начальника. Уровень 1.' : 'Проход ' + (l - 1) + ': ищем подчинённых тех, кого нашли на прошлом проходе.', X.t('res', 'Tree', ['FullName', 'Lvl'], all.filter(function (x) { return +x[1] <= l; }).map(function (x) { var hot = +x[1] === l; return { k: x[0], c: x, s: hot ? 'hot' : '', from: hot && boss[x[0]] ? 'res/' + boss[x[0]] : null }; }), { result: true }), { hl: l === 1 ? a : r, ask: l === 2 ? X.ask('Кто появится на втором уровне?', ['Бакыт и Вера', 'Все остальные', 'Данияр и Жибек'], 'Их начальник — Айгуль.') : null }));
      });
      fr.push(X.f('Следующий проход никого не нашёл — рекурсия **остановилась**. Дерево собрано.', X.res(sql, { key: function (c) { return c[0]; } })));
      return { sql: sql, frames: fr, final: 'res', sorted: true };
    }
    var cal = v === 'c', w = cal ? "WHERE D < '20261102'" : 'WHERE N < 5', col = cal ? 'D' : 'N'; a = cal ? "SELECT CAST('20261029' AS DATE) AS D" : 'SELECT 1 AS N'; r = (cal ? 'SELECT DATEADD(day, 1, D) FROM T ' : 'SELECT N + 1 FROM T ') + w; sql = 'WITH T AS (\n  ' + a + '\n  UNION ALL\n  ' + r + '\n)\nSELECT ' + col + ' FROM T;'; all = X.run(sql).rows;
    all.forEach(function (_, i) { fr.push(X.f(i ? 'Берём прошлую строку, прибавляем ' + (cal ? 'день' : '1') + ' — новая строка.' : '**Якорь** выполняется один раз и даёт первую строку.', X.t('res', 'T', [col], all.slice(0, i + 1).map(function (c, j) { return { k: String(j), c: c, s: j === i ? 'hot' : '', from: j === i && i ? 'res/' + (i - 1) : null }; }), { result: true }), { hl: i ? r : a })); });
    fr.push(X.f('Условие `WHERE` больше не выполняется: новых строк нет, **стоп**. Без него сервер прервал бы запрос после 100 проходов.', X.res(sql), { hl: w, ask: X.ask('Что остановит рекурсию?', ['Условие WHERE', 'UNION ALL', 'Ничего'], 'Когда новых строк нет, рекурсия заканчивается.') }));
    return { sql: sql, frames: fr, final: 'res' };
  } };
  L.m12l3 = { title: 'CTE или #temp', params: { v: P('Вариант', [['#temp', 't'], ['CTE', 'c']]) }, build: function (X) {
    var tmp = X.p.v === 't', t = { k: 't', t: tmp ? '▦ #Totals' : '▤ Totals' }, r1 = { k: 'r1', t: 'крупнейший счёт' }, r2 = { k: 'r2', t: 'общая сумма' }, n1 = Object.assign({ from: 'z/t' }, r1), n2 = Object.assign({ from: 'z/t' }, r2);
    function z(work, mem, res) { return X.zones('z', [X.box('q', 'Внутри запроса', work), X.box('m', 'Склад tempdb', mem), X.box('r', 'Результаты', res, 'ok')]); }
    if (tmp) {
      var a = 'SELECT AccountID, SUM(Amount) AS Total INTO #Totals\nFROM Payments GROUP BY AccountID;', b = 'SELECT TOP (1) * FROM #Totals ORDER BY Total DESC;', c = 'SELECT SUM(Total) FROM #Totals;';
      return { sql: a + '\n' + b + '\n' + c, frames: [X.f('`SELECT … INTO #Totals` считает итоги **один раз** и кладёт их на склад.', z([], [t], []), { hl: a }), X.f('Первый запрос берёт готовую таблицу.', z([], [t], [n1]), { hl: b }), X.f('Второй запрос берёт **ту же** таблицу. Заново считать не нужно.', z([], [t], [r1, n2]), { hl: c, ask: X.ask('Доступна ли #Totals второму запросу?', ['Да', 'Нет'], 'Она живёт, пока открыто ваше подключение.') }), X.f('Закрыли окно запроса — `#Totals` исчезла сама. Берите `#temp`, когда результат нужен **несколько раз**.', z([], [], [r1, r2]))] };
    }
    var w = 'WITH Totals AS (SELECT AccountID, SUM(Amount) AS Total\n  FROM Payments GROUP BY AccountID)\n', d = 'SELECT TOP (1) * FROM Totals ORDER BY Total DESC;', e = 'SELECT SUM(Total) FROM Totals;';
    return { sql: w + d + '\n' + e, err: true, frames: [X.f('`WITH Totals` — это имя для шага. На склад ничего не кладётся.', z([t], [], []), { hl: 'WITH Totals AS' }), X.f('Первый `SELECT` сразу после `WITH` видит `Totals`.', z([t], [], [n1]), { hl: d }), X.f('Запрос закончился — и имя `Totals` **исчезло**.', z([], [], [r1])), X.f('Второй запрос его уже не знает. Для одного запроса хватит CTE, для нескольких нужен `#temp`.', [z([], [], [r1]), X.res(e)], { hl: e, ask: X.ask('Что ответит второй SELECT?', ['Ошибка: такого объекта нет', 'Общую сумму', 'NULL'], 'CTE живёт только внутри одного запроса.') })] };
  } };

  /* ==================== МОДУЛЬ 13 ==================== */
  L.m13l1 = { title: 'Итог рядом с каждой строкой', params: { v: P('Окно', [['OVER()', 'a'], ['PARTITION BY', 'p'], ['Доля, %', 'd']]) }, build: function (X) {
    var v = X.p.v, p = v === 'p';
    return X.win({ t: 'Staff', key: 'EmployeeID', show: ['FullName', 'Dept', 'Salary'], e: { a: 'SUM(Salary) OVER()', p: 'SUM(Salary) OVER(PARTITION BY Dept)', d: 'CAST(100.0 * Salary / SUM(Salary) OVER() AS DECIMAL(5,1))' }[v], as: v === 'd' ? 'Pct' : 'Total', steps: [0, 2], group: p ? 1 : undefined, gsay: '**PARTITION BY Dept** делит строки на окна. Каждый отдел — своё окно.', ghl: 'PARTITION BY Dept',
      win: function (rows, i) { return every(rows).filter(function (j) { return !p || rows[j].c[1] === rows[i].c[1]; }); }, first: '`GROUP BY` свернул бы строки. А нам нужны и люди, и общий итог.',
      say: function (r, w, x) { return '**' + r.c[0] + '**: в окне ' + w.length + ' ' + (p ? 'строки — свой отдел' : 'строк — вся таблица') + '. ' + (v === 'd' ? 'Доля: ' + r.c[2] + ' из 380 — это ' + x + '%.' : 'Сумма: ' + x + '.'); }, ask: X.ask('Сколько строк останется в результате?', ['6 — ни одна не пропадёт', '1', '2 — по отделам'], 'Окно не сворачивает строки.'), end: 'Все 6 строк на месте, и рядом с каждой — ' + { a: 'общий итог.', p: 'итог её отдела.', d: 'её доля.' }[v] });
  } };
  L.m13l2 = { title: 'Места: кто первый при ничьей', params: { f: P('Функция', [['ROW_NUMBER', 'ROW_NUMBER()'], ['RANK', 'RANK()'], ['DENSE_RANK', 'DENSE_RANK()'], 'NTILE(3)', ['Топ-1 в отделе', 'top']]) }, build: function (X) {
    var f = X.p.f;
    if (f === 'top') {
      var o = 'PARTITION BY Dept ORDER BY Salary DESC', sql = 'WITH R AS (\n  SELECT FullName, Dept, Salary,\n    ROW_NUMBER() OVER(' + o + ') AS rn\n  FROM Staff\n)\nSELECT FullName, Dept, Salary\nFROM R\nWHERE rn = 1;', n = X.q('w', 'R', 'SELECT EmployeeID, FullName, Dept, Salary, ROW_NUMBER() OVER(' + o + ') AS rn FROM Staff ORDER BY Dept, Salary DESC'), col = function (r) { return { g: r.c[1] === 'ИТ' ? 0 : 1 }; }, b = X.q('w', 'Staff', 'SELECT EmployeeID, FullName, Dept, Salary FROM Staff ORDER BY Dept, Salary DESC');
      return { sql: sql, final: 'res', frames: [X.f('Кто получает больше всех **в каждом отделе**? Делим на окна и сортируем внутри.', X.mark(b, col, { hot: [1] }), { hl: o }), X.f('Нумеруем: в каждом отделе счёт начинается заново.', X.mark(n, function (r) { return { g: col(r).g, hc: [3] }; }), { hl: 'ROW_NUMBER()' }), X.f('Оставляем только первых. Прямо в `WHERE` оконную функцию писать нельзя, поэтому нужен CTE.', X.mark(n, function (r) { return { s: r.c[3] === '1' ? 'ok' : 'out' }; }), { hl: 'WHERE rn = 1', ask: { pick: 'Нажмите на строки, которые пройдут rn = 1' } }), X.f('Лучший в каждом отделе. Так же убирают дубли: оставляют `rn = 1`.', X.res(sql))] };
    }
    var C = { 'ROW_NUMBER()': [['5', '4', '3'], '1, 2, 3, 4, 5, 6 — подряд. Кто из равных раньше — дело случая, если не добавить в `ORDER BY` второй столбец.'], 'RANK()': [['5', '4', '3'], '1, 2, 3, 3, **5**, 6 — как в спорте, с пропуском.'], 'DENSE_RANK()': [['4', '5', '3'], '1, 2, 3, 3, **4**, 5 — без пропуска.'], 'NTILE(3)': [['3', '5', '2'], 'Три группы по две строки. Удобно для «верхней трети» клиентов.'] }[f];
    return X.win({ t: 'Staff', key: 'EmployeeID', show: ['FullName', 'Salary'], e: f + ' OVER(ORDER BY Salary DESC)', as: 'Place', order: 'Salary DESC', win: upTo, first: 'Строки стоят по окладу. У Бакыта и Данияра оклад одинаковый — это ничья.', askAt: 4, ask: X.ask('Какое число получит Елена, пятая строка?', C[0], 'Вспомните, что было с ничьей.'), end: C[1], say: function (r, w, x, i) {
      var who = '**' + r.c[0] + '**';
      if (f === 'NTILE(3)') return who + ' — группа ' + x + '. Шесть строк делим на 3 равные части.';
      if (f === 'ROW_NUMBER()') return who + ' — номер ' + x + '. Номера не повторяются, даже если оклады равны.';
      if (i === 2 || i === 3) return 'Оклад 60 у двоих — у обоих место **3**.';
      if (i === 4) return f === 'RANK()' ? 'Перед ней четверо, поэтому место **5**: четвёртое пропущено.' : 'Следующее место — **4**, без пропуска.';
      return who + ' — место ' + x + '.';
    } });
  } };
  var DAYS = { cols: 'D int, Amount int', rows: [[1, 100], [2, 150], [3, 120], [4, 200], [5, 180]] };
  L.m13l3 = { title: 'Заглядываем к соседям', db: { Sales: DAYS }, params: { f: P('Функция', [['LAG', 'g'], ['LEAD', 'e'], ['Прирост', 'd'], ['FIRST_VALUE', 'f'], ['LAST_VALUE: ловушка', 'l']]) }, build: function (X) {
    var f = X.p.f, prev = function (r, i) { return i ? [i - 1] : []; }, C = {   // выражение, столбец, окно, что сказать, ответы для дня 1, вывод
      g: ['LAG(Amount) OVER(ORDER BY D)', 'Prev', prev, function (w, x) { return w ? 'берём значение строкой **выше** — ' + x + '.' : 'выше строки нет — `NULL`.'; }, ['NULL', '0', '100'], '`LAG` — предыдущая строка. Соединять таблицу саму с собой не нужно.'],
      e: ['LEAD(Amount) OVER(ORDER BY D)', 'Next', function (r, i) { return i < r.length - 1 ? [i + 1] : []; }, function (w, x) { return w ? 'берём значение строкой **ниже** — ' + x + '.' : 'ниже строки нет — `NULL`.'; }, ['150', 'NULL', '100'], '`LEAD` — следующая строка.'],
      d: ['Amount - LAG(Amount) OVER(ORDER BY D)', 'Diff', prev, function (w, x) { return w ? 'сегодня минус вчера = **' + x + '**.' : 'вчера не было — `NULL`.'; }, ['NULL', '0', '100'], 'Прирост к прошлому дню готов.'],
      f: ['FIRST_VALUE(Amount) OVER(ORDER BY D)', 'FirstDay', function () { return [0]; }, function (w, x) { return 'первое значение окна — ' + x + '.'; }, ['100', '180', 'NULL'], 'Удобно сравнивать каждый день с первым.'],
      l: ['LAST_VALUE(Amount) OVER(ORDER BY D)', 'LastDay', upTo, function (w, x) { return 'окно по умолчанию кончается **на текущей строке**. Последнее значение в нём — она сама: ' + x + '.'; }, ['100', '180', 'NULL'], 'Это вовсе не последний день! Нужна рамка `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.'] }[f];
    return X.win({ t: 'Sales', key: 'D', show: ['D', 'Amount'], e: C[0], as: C[1], order: 'D', first: 'Продажи по дням. Хочется сравнить день с соседним.', win: C[2], steps: f === 'e' ? [0, 1, 4] : [0, 1, 2], say: function (r, w, x) { return 'День ' + r.c[0] + ': ' + C[3](w.length, x); }, ask: X.ask('Что будет в новом столбце у дня 1?', C[4], 'Посмотрите, какая строка попадает в окно.'), end: C[5] });
  } };
  L.m13l4 = { title: 'Рамка едет по строкам', db: { Sales: DAYS, Pays: { cols: 'ID int, D int, Amount int', rows: [[1, 1, 100], [2, 2, 50], [3, 2, 70], [4, 3, 30]] } }, params: { f: P('Рамка', [['Нарастающий итог', 'r'], ['Среднее за 3 дня', 'm'], ['ROWS при ничьей', 'w'], ['RANGE при ничьей', 'g']]) }, build: function (X) {
    var f = X.p.f, tie = f === 'w' || f === 'g', avg = f === 'm', range = f === 'g';
    return X.win({ t: tie ? 'Pays' : 'Sales', key: tie ? 'ID' : 'D', show: ['D', 'Amount'], e: (avg ? 'AVG' : 'SUM') + '(Amount) OVER(ORDER BY D\n    ' + (range ? 'RANGE' : 'ROWS') + ' BETWEEN ' + (avg ? '2' : 'UNBOUNDED') + ' PRECEDING AND CURRENT ROW)', as: avg ? 'Avg3' : 'Running', order: 'D', first: tie ? 'В день 2 было **два** платежа. Как посчитать нарастающий итог?' : 'Рамка говорит, какие соседние строки взять в расчёт.',
      win: function (r, i) { return avg ? upTo(r, i).slice(-3) : range ? every(r).filter(function (j) { return +r[j].c[0] <= +r[i].c[0]; }) : upTo(r, i); },
      say: function (r, w, x) { return 'В рамке ' + w.length + ' ' + plural(w.length) + (range && r.c[0] === '2' ? ': `RANGE` берёт **все** строки с тем же днём' : '') + '. ' + (avg ? 'Среднее: ' : 'Сумма: ') + '**' + x + '**.'; }, askAt: 1, ask: X.ask('Что получится во второй строке?', { r: ['250', '150', '100'], m: ['125', '150', '250'], w: ['150', '220', '50'], g: ['220', '150', '50'] }[f], 'Посмотрите, какие строки попали в рамку.'),
      end: { r: 'Рамка растёт с каждой строкой — получился **нарастающий итог**.', m: 'Рамка из трёх строк **едет** вниз. Так сглаживают скачки.', w: '`ROWS` считает строки по одной: 150, потом 220.', g: '`RANGE` считает одинаковые дни вместе: у обеих строк 220. Без явной рамки сервер берёт именно `RANGE` — пишите `ROWS` сами.' }[f] });
  } };

  /* ==================== МОДУЛЬ 14 ==================== */
  L.m14l1 = { title: 'Итоги прямо в запросе', db: { Team: { cols: 'ID int, Dept text, Grade text, Salary int', rows: [[1, 'ИТ', 'Юниор', 40], [2, 'ИТ', 'Сеньор', 80], [3, 'Продажи', 'Юниор', 50], [4, 'Продажи', 'Сеньор', 90], [5, 'ИТ', 'Юниор', 60]] } }, params: { v: P('Группировка', [['GROUP BY', 'Dept, Grade'], ['ROLLUP', 'ROLLUP(Dept, Grade)'], ['CUBE', 'CUBE(Dept, Grade)'], ['GROUPING SETS', 'GROUPING SETS((Dept), ())']]) }, build: function (X) {
    var v = X.p.v, one = v.indexOf('SETS') > 0, cols = one ? ['Dept'] : ['Dept', 'Grade'], sql = 'SELECT ' + cols.join(', ') + ', SUM(Salary) AS Total\nFROM Team\nGROUP BY ' + v + ';', rows = X.run(sql).rows, shown = [], fr = [X.f('Отчёт по отделам и грейдам. Хочется сразу видеть подытоги.', X.src('Team', ['Dept', 'Grade', 'Salary']), { hl: 'FROM Team' })];
    function kind(r) { var a = r[0] === 'NULL', b = one || r[1] === 'NULL'; return a && b ? 3 : a ? 2 : b ? 1 : 0; }
    ['Обычные группы: отдел + грейд.', one ? 'Сначала итог по каждому отделу.' : 'Подытог по отделу: в столбце `Grade` стоит `NULL`, то есть «все».', 'Подытог по грейду: в столбце `Dept` стоит `NULL`.', 'Общий итог: вместо названий — `NULL`.'].forEach(function (t, n) {
      if (!rows.some(function (r) { return kind(r) === n; })) return;
      shown.push(n);
      fr.push(X.f(t, X.t('res', 'Результат', cols.concat(['Total']), rows.map(function (r, i) { return { k: String(i), c: r, s: kind(r) === n ? 'hot' : '' }; }).filter(function (r) { return shown.indexOf(kind(r.c)) >= 0; }), { result: true }), { hl: v, ask: n === 3 ? X.ask('Что будет в столбце Dept у общего итога?', ['NULL', 'Слово «Итого»', '0'], 'Подпись «Итого» добавляют сами: через GROUPING() и CASE.') : null }));
    });
    fr.push(X.f({ D: 'Только обычные группы. Подытогов нет.', R: '**ROLLUP** — подытоги по лесенке: отдел → всё.', C: '**CUBE** — подытоги по **всем** сочетаниям.', G: '**GROUPING SETS** — только те итоги, которые вы перечислили.' }[v[0]], X.res(sql), { hl: v }));
    return { sql: sql, frames: fr, final: 'res' };
  } };
  L.m14l2 = { title: 'Почему функция на столбце тормозит', params: { w: P('Условие', [['YEAR(…) = 2026', 'scan'], ['>= и <', 'seek'], ['SELECT * и TOP', 'cols']]) }, build: function (X) {
    var w = X.p.w, d = ['2024-03', '2024-09', '2025-02', '2025-11', '2026-04', '2026-10'], idx = function (f) { return X.tape('p', 'Индекс: даты стоят по порядку', d, f); }, found = function (i) { return { s: i >= 4 ? 'ok' : '' }; };
    if (w === 'scan') return { sql: 'SELECT *\nFROM Orders\nWHERE YEAR(OrderDate) = 2026', plain: true, frames: [X.f('Даты в индексе стоят по порядку, как слова в словаре.', idx()), X.f('Но в условии не дата, а `YEAR(дата)`. Такого в индексе нет: сервер считает год для **каждой** строки.', idx(function (i) { return { s: i < 3 ? 'dim' : '' }; }), { hl: 'YEAR(OrderDate)' }), X.f('Прочитано 6 строк из 6, подошли 2. Это **Scan**.', idx(function (i) { return { s: i >= 4 ? 'ok' : 'dim' }; }), { hl: 'YEAR(OrderDate) = 2026', ask: X.ask('Сколько строк прочитает сервер?', ['Все 6', 'Только 2', 'Одну'], 'Функция на столбце не даёт искать по индексу.') })] };
    if (w === 'seek') return { sql: "SELECT *\nFROM Orders\nWHERE OrderDate >= '20260101'\n  AND OrderDate < '20270101'", plain: true, frames: [X.f('Тот же вопрос, но столбец стоит **сам по себе**, без функции.', idx(), { hl: "OrderDate >= '20260101'" }), X.f('Сервер сразу прыгает к началу 2026 года. Прошлые годы он не читает.', idx(function (i) { return { s: i === 4 ? 'hot' : '' }; }), { hl: "OrderDate >= '20260101'" }), X.f('Прочитаны только 2 нужные строки. Это **Seek**: результат тот же, а чтений втрое меньше.', idx(found), { hl: "OrderDate < '20270101'", ask: X.ask('Сколько строк прочитает сервер?', ['Только 2', 'Все 6', 'Четыре'], 'По индексу сервер сразу находит начало диапазона.') })] };
    var two = X.src('Clients', ['LastName', 'City']);
    return { sql: 'SELECT TOP (3) LastName, City\nFROM Clients;', final: 'Clients', frames: [X.f('`SELECT *` везёт по сети **все** столбцы, даже ненужные: 6 строк × 6 столбцов = 36 значений.', X.src('Clients'), { sql: 'SELECT *\nFROM Clients;', hl: '*' }), X.f('Назвали только нужные столбцы: 12 значений.', two, { sql: 'SELECT LastName, City\nFROM Clients;', hl: 'LastName, City' }), X.f('А чтобы просто посмотреть на данные, добавьте `TOP`: 6 значений вместо 36.', X.mark(two, function (r, i) { return i < 3 ? {} : null; }, { result: true }), { hl: 'TOP (3)' })] };
  } };
})(typeof window !== 'undefined' ? window : globalThis);
