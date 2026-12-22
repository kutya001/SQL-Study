/* Анимации к мини-курсам учебных баз. Ключ — «база:id модуля или урока». Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick;

  /* ==================== Карго-доставка ==================== */
  M['cargo:m1'] = { title: 'Путь посылки', build: function (X) {
    var B = [['a', 'Склад'], ['b', 'Рейс'], ['c', 'Город назначения'], ['d', 'Получатель']], T = ['Посылку приняли: в базе появилась строка в **отправлениях** — вес, тариф, маршрут.', 'Её загрузили в машину. **Рейс** — отдельная таблица: одна машина везёт много посылок.', 'Машина приехала — у рейса заполнилась дата прибытия. Пока она ехала, там был `NULL`.', 'Получатель забрал посылку. Каждый шаг остался в таблицах, и по ним строят отчёты.'];
    return { sql: '-- Путь одной посылки', plain: true, frames: B.map(function (_, i) { return X.f(T[i], X.zones('z', B.map(function (b, j) { return X.box(b[0], b[1], j === i ? [{ k: 'p', t: '📦 посылка' }] : [], j === i ? 'hot' : ''); })), { ask: i === 2 ? X.ask('Машина ещё едет. Что стоит в дате прибытия?', ['NULL', 'Сегодняшняя дата', '0'], 'Значение пока неизвестно.') : null }); }) };
  } };
  L['cargo:l1'] = { title: 'Сколько стоит отправка', db: { Parcels: { cols: 'ParcelID int, Kg int, PerKg int, MinPrice int', rows: [[1, 2, 50, 200], [2, 10, 50, 200], [3, 4, 50, 200], [4, 1, 120, 300], [5, 5, 120, 300]] } }, build: function (X) {
    var b = X.src('Parcels'), k = X.add(b, 'По весу', X.col('SELECT Kg * PerKg FROM Parcels')), e = 'CASE WHEN Kg * PerKg > MinPrice\n    THEN Kg * PerKg ELSE MinPrice END';
    return { sql: 'SELECT ParcelID,\n  ' + e + ' AS Price\nFROM Parcels;', frames: [
      X.f('У тарифа есть цена за килограмм и **минимальная** цена.', X.mark(b, null, { hot: [2, 3] })), X.f('Считаем цену по весу.', k, { hl: 'Kg * PerKg' }),
      X.f('Две посылки вышли дешевле минимума.', X.mark(k, function (r) { return +r.c[4] < +r.c[3] ? { s: 'hot' } : {}; }), { hl: 'Kg * PerKg > MinPrice' }),
      X.f('Берём **большее** из двух: цену по весу или минимум.', X.add(k, 'Price', X.col('SELECT ' + e + ' FROM Parcels')), { hl: e, ask: X.ask('Сколько заплатят за первую посылку: 2 кг по 50, минимум 200?', ['200', '100', '300'], '2 × 50 = 100 — меньше минимума.') })] };
  } };
  L['cargo:l2'] = { title: 'Кто приехал, а кто ещё в пути', db: { Runs: { cols: 'TripID int, DepartAt date, ArriveAt date', rows: [[1, '2026-10-01', '2026-10-03'], [2, '2026-10-02', null], [3, '2026-10-05', '2026-10-06'], [4, '2026-10-05', '2026-10-10']] } }, build: function (X) {
    var r = X.calc({ t: 'Runs', show: ['TripID', 'DepartAt', 'ArriveAt'], expr: 'DATEDIFF(day, DepartAt, ArriveAt)', as: 'Days', from: 'Рейсы: когда выехали и когда приехали.', steps: [['У рейса 2 прибытия нет: машина **в пути**.', ['ArriveAt']]], say: '`DATEDIFF` посчитал дни в дороге. У рейса 2 — `NULL`: считать пока нечего.', end: '`AVG` по этому столбцу пропустит рейсы в пути. Помните об этом, когда считаете средний срок.' });
    r.frames[2].ask = X.ask('Что получится у рейса 2, если прибытия нет?', ['NULL', '0', 'Ошибка'], 'Разность с NULL — это NULL.'); return r;
  } };

  /* ==================== Швейная фабрика ==================== */
  M['sewing:m1'] = { title: 'Контроль качества', build: function (X) {
    return { sql: 'QtyMade - QtyDefect', plain: true, frames: X.walk([['q', 'Цех: сшито'], ['ok', 'Склад: годные', 'ok'], ['no', 'Брак', 'out']], X.items([['👗 платье 1', 1], ['👗 платье 2', 0], ['👔 рубашка 1', 1], ['👔 рубашка 2', 1]]), function (x) { var n = '**' + x.t.slice(3) + '**: '; return x.v ? ['ok', n + 'контроль пройден — на склад.'] : ['no', n + 'брак.', 'QtyDefect']; }, { start: 'Бригада сшила партию. В базе это `QtyMade` — сколько сделано.', hl0: 'QtyMade', end: 'Сделано 4, брак 1, годных 4 − 1 = **3**. Именно столько можно отгрузить.', hlEnd: 'QtyMade - QtyDefect' }) };
  } };
  L['sewing:l1'] = { title: 'Выпуск и годные', db: { Models: { cols: 'ModelID int, ModelName text', rows: [[1, 'Платье'], [2, 'Рубашка'], [3, 'Пальто']] }, Output: { cols: 'OutID int, ModelID int, QtyMade int, QtyDefect int', rows: [[1, 1, 50, 2], [2, 2, 80, 5], [3, 1, 40, 0]] } }, params: { v: P('Шаг', [['Годные изделия', 'g'], ['Название модели', 'j'], ['Итог по моделям', 's']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'g') return X.calc({ t: 'Output', show: ['OutID', 'QtyMade', 'QtyDefect'], expr: 'QtyMade - QtyDefect', as: 'Good', from: 'Выпуск бригад: сколько сшили и сколько из этого брак.', steps: [['Брак нужно вычесть.', ['QtyDefect']]], say: 'Годные = сделано − брак, для каждой строки отдельно.' });
    if (v === 'j') return X.join({ l: 'Output', r: 'Models', ls: ['OutID', 'ModelID', 'QtyMade'], rs: ['ModelID', 'ModelName'], on: ['ModelID', 'ModelID'], select: ['o.OutID', 'm.ModelName', 'o.QtyMade'], say: { from: 'В выпуске только номер модели. Название — в справочнике.', res: 'Названия на месте. Пальто не шили, поэтому в результате его нет.' } });
    return X.group({ t: 'Output', show: ['OutID', 'ModelID', 'QtyMade', 'QtyDefect'], by: ['ModelID'], agg: 'SUM(QtyMade - QtyDefect) AS Good', item: function (r) { return r.c[2] + ' − ' + r.c[3]; }, say: { agg: 'В каждой корзине вычитаем брак и складываем.' }, ask: { groups: X.ask('Сколько получится строк в итоге?', ['2', '3', '1'], 'В выпуске две разные модели.') } });
  } };
  L['sewing:l2'] = { title: 'В срок или с опозданием', db: { Orders: { cols: 'OrderID int, DueDate date, ShipDate date', rows: [[1, '2026-10-10', '2026-10-09'], [2, '2026-10-10', '2026-10-13'], [3, '2026-10-20', null], [4, '2026-10-15', '2026-10-15']] } }, params: { v: P('Вопрос', [['Опоздали', 'ShipDate > DueDate'], ['Ещё не отгружены', 'ShipDate IS NULL'], ['В срок', 'ShipDate <= DueDate']]) }, build: function (X) {
    var w = X.p.v; return X.film({ t: 'Orders', show: ['OrderID', 'DueDate', 'ShipDate'], where: w, say: { from: '`DueDate` — обещали, `ShipDate` — отгрузили. `NULL` — ещё не отгружен.', test: w === 'ShipDate IS NULL' ? 'Неотгруженные ищем через `IS NULL`.' : 'Заказ 3 ещё не отгружен: сравнение с `NULL` даёт «неизвестно». Не забудьте о таких заказах в отчёте.' } });
  } };

  /* ==================== Учебный маркет ==================== */
  var SHOP = { Orders: { cols: 'OrderID int, OrderDate datetime, Status text, Discount int', rows: [[1, '2026-10-01 10:00', 'Оплачен', 0], [2, '2026-10-15 12:30', 'Отменён', 0], [3, '2026-10-31 18:00', 'Оплачен', 10], [4, '2026-11-01 09:00', 'Оплачен', 0]] }, OrderItems: { cols: 'ItemID int, OrderID int, Qty int, Price int', rows: [[1, 1, 2, 50], [2, 1, 1, 80], [3, 2, 5, 100], [4, 3, 1, 300], [5, 4, 2, 70]] } };
  M['shop:m1'] = { title: 'Что внутри чека', build: function (X) {
    var it = X.items(['🍞 хлеб × 2', '🥛 молоко × 1', '🍎 яблоки × 3']), head = [{ k: 'h', t: '🧾 чек 15, 10 октября' }];
    return { sql: 'SELECT … FROM Orders o\nJOIN OrderItems i ON i.OrderID = o.OrderID', plain: true, frames: [
      X.f('Покупатель пришёл на кассу с корзиной.', X.zones('z', [X.box('q', 'Корзина', it)])),
      X.f('Чек делится на две таблицы. **Шапка** `Orders`: кто, когда, где. Одна строка.', X.zones('z', [X.box('q', 'Корзина', it), X.box('o', 'Orders — шапка чека', head, 'hot')]), { hl: 'Orders o' }),
      X.f('**Позиции** `OrderItems`: что и сколько. Три товара — три строки, у всех номер чека 15.', X.zones('z', [X.box('o', 'Orders — шапка чека', head), X.box('i', 'OrderItems — позиции', it, 'hot')]), { hl: 'OrderItems i ON i.OrderID = o.OrderID', ask: X.ask('Сколько строк появится в OrderItems?', ['3', '1', '6'], 'Одна строка на каждый товар в чеке.') })] };
  } };
  L['shop:l1'] = { title: 'Чек и его позиции', db: SHOP, params: { v: P('Шаг', [['Соединяем', 'j'], ['Сумма позиции', 'c'], ['Сумма чека', 's']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'j') return X.join({ l: 'Orders', r: 'OrderItems', ls: ['OrderID', 'Status'], rs: ['ItemID', 'OrderID', 'Qty', 'Price'], on: ['OrderID', 'OrderID'], select: ['o.OrderID', 'o.Status', 'i.Qty', 'i.Price'], ra: 'i', say: { links: 'В чеке 1 две позиции, поэтому у него две пары.', res: 'Чек 1 стоит в двух строках: по одной на каждую позицию.' }, ask: { join: X.ask('Сколько строк даст соединение?', ['5 — по числу позиций', '4 — по числу чеков', '9'], 'У каждой позиции ровно один чек.') } });
    if (v === 'c') return X.calc({ t: 'OrderItems', show: ['OrderID', 'Qty', 'Price'], expr: 'Qty * Price', as: 'Total', say: 'Сумма позиции = количество × цена.' });
    return X.group({ t: 'OrderItems', show: ['ItemID', 'OrderID', 'Qty', 'Price'], by: ['OrderID'], agg: 'SUM(Qty * Price) AS Total', item: function (r) { return r.c[2] + ' × ' + r.c[3]; }, say: { boxes: 'Позиции одного чека собираем вместе.' } });
  } };
  L['shop:l2'] = { title: 'Выручка без ошибок', db: SHOP, build: function (X) {
    var j = 'FROM Orders o\nJOIN OrderItems i ON i.OrderID = o.OrderID', w1 = "o.Status = N'Оплачен'", w2 = "o.OrderDate >= '20261001' AND o.OrderDate < '20261101'", e = 'i.Qty * i.Price * (100 - o.Discount) / 100', core = 'SELECT SUM(' + e + ')', tail = '\n' + j + '\nWHERE ' + w1 + '\n  AND ' + w2;
    var b = X.q('w', 'Чеки с позициями', 'SELECT i.ItemID, o.OrderID, CAST(o.OrderDate AS DATE) AS OrderDate, o.Status, o.Discount, i.Qty * i.Price AS Total ' + j), v = X.val('(' + core + tail + ')'), all = X.val('(SELECT SUM(i.Qty * i.Price) ' + j + ')'), fin = X.col('SELECT ' + e + ' ' + j + ' ORDER BY i.ItemID');
    function paid(r) { return r.c[2] === 'Оплачен'; } function oct(r) { return paid(r) && r.c[1].slice(5, 7) === '10'; }
    return { sql: core + ' AS Revenue' + tail + ';', value: v, frames: [
      X.f('Выручка за октябрь. Просто сложить всё — получится **' + all + '**, и это неверно.', [b, X.big(all, 'out')], { hl: 'SUM' }),
      X.f('Ошибка 1: отменённый чек денег не принёс. Убираем.', X.mark(b, function (r) { return { s: paid(r) ? 'ok' : 'out' }; }, { hot: [2] }), { hl: w1, ask: { pick: 'Нажмите на строки оплаченных чеков' } }),
      X.f('Ошибка 2: ноябрь — другой период. А 31 октября в 18:00 должно войти.', X.mark(b, function (r) { return { s: oct(r) ? 'ok' : 'out' }; }, { hot: [1] }), { hl: w2 }),
      X.f('Ошибка 3: у чека 3 скидка 10%. Берём цену со скидкой.', X.mark(X.add(b, 'Со скидкой', fin), function (r) { return oct(r) ? {} : null; }, { hot: [3] }), { hl: e }),
      X.f('Настоящая выручка — **' + v + '**, а не ' + all + '.', X.big(v, 'ok'), { hl: 'SUM', ask: X.ask('Какой будет итог?', [v, all, '480'], '100 + 80 + 270.') })] };
  } };
})(typeof window !== 'undefined' ? window : globalThis);
