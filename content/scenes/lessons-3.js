/* Анимации к урокам, модуль 15: служебные списки таблиц, PIVOT и UNPIVOT, VALUES и TRANSLATE.
   Формат кадров — в начале js/app/scenekit.js. Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var L = G.SCENES.lessons, P = G.SceneKit.pick;

  /* ==================== МОДУЛЬ 15 ==================== */
  L.m15l1 = { title: 'База рассказывает о себе', params: { v: P('Что узнаём', [['Поиск по имени', 'like'], ['Список таблиц', 't'], ['Столбцы таблицы', 'c'], ['Общий столбец', 'link'], ['Первый взгляд', 'top']]) }, build: function (X) {
    var v = X.p.v, INFO = 'INFORMATION_SCHEMA.', all = X.run('SELECT TABLE_NAME, COLUMN_NAME FROM ' + INFO + 'COLUMNS').rows, names = X.col('SELECT TABLE_NAME FROM ' + INFO + 'TABLES');
    if (v === 'top') return X.film({ t: 'Payments', top: 'TOP (3)', say: { from: 'Таблица нашлась по имени. Что внутри — пока неизвестно.', cut: '**TOP (3)** просит только первые строки. Этого хватит, чтобы понять, как выглядят данные.', top: 'Видно, где номер, где категория, а где сумма. Большую таблицу целиком читать не пришлось.', end: 'Следующий вопрос — сколько всего строк: `SELECT COUNT(*) FROM Payments`.' }, ask: { top: X.ask('Сколько строк придёт с сервера?', ['3', '7', '1'], 'TOP (3) — первые три строки из семи.') } });
    // коробка — таблица, предметы внутри — её столбцы
    function db(only, f) { return X.zones('db', names.filter(function (n) { return !only || only.indexOf(n) >= 0; }).map(function (n) { return X.box(n, '📦 ' + n, f ? all.filter(function (c) { return c[0] === n; }).map(function (c) { return { k: c.join('.'), t: c[1], s: f(c[1], n) }; }) : []); })); }
    function plain() { return ''; }
    if (v === 't') {
      var s1 = 'SELECT TABLE_NAME, TABLE_TYPE\nFROM ' + INFO + 'TABLES;';
      return { sql: s1, final: 'res', frames: [X.f('Незнакомая база — как склад с закрытыми коробками. Сколько их и как называются?', db()), X.f('Список коробок хранит сама база: **INFORMATION_SCHEMA.TABLES**. Читаем его обычным `SELECT`.', db(), { hl: 'FROM ' + INFO + 'TABLES' }),
        X.f('Одна строка списка — одна таблица. Данные самих таблиц мы не трогали.', X.res(s1, { key: function (c) { return c[0]; }, from: function (c) { return 'db/' + c[0]; } }), { hl: 'TABLE_NAME', ask: X.ask('Сколько строк будет в результате?', [String(names.length), String(all.length), '1'], 'По строке на каждую таблицу.') })] };
    }
    if (v === 'c') {
      var s2 = "SELECT COLUMN_NAME, DATA_TYPE\nFROM " + INFO + "COLUMNS\nWHERE TABLE_NAME = 'Accounts'\nORDER BY ORDINAL_POSITION;";
      return { sql: s2, final: 'res', sorted: true, frames: [X.f('Имя `Accounts` похоже на счета. Но что в этой коробке?', db()), X.f('В списке **COLUMNS** записан каждый столбец каждой таблицы. Берём строки только про `Accounts`.', db(['Accounts'], plain), { hl: "WHERE TABLE_NAME = 'Accounts'" }),
        X.f('Получился паспорт таблицы: имена столбцов и типы. `ORDER BY ORDINAL_POSITION` ставит их в том же порядке, что и в таблице.', X.res(s2, { key: function (c) { return c[0]; }, from: function (c) { return 'db/Accounts.' + c[0]; } }), { hl: 'ORDER BY ORDINAL_POSITION', ask: X.ask('Одна строка списка COLUMNS — это…', ['один столбец таблицы', 'одна таблица', 'один клиент'], 'COLUMNS описывает столбцы, а не данные.') })] };
    }
    if (v === 'link') {
      var s3 = "SELECT COLUMN_NAME FROM " + INFO + "COLUMNS WHERE TABLE_NAME = 'Clients'\nINTERSECT\nSELECT COLUMN_NAME FROM " + INFO + "COLUMNS WHERE TABLE_NAME = 'Accounts';", two = ['Clients', 'Accounts'];
      return { sql: s3, final: 'res', frames: [X.f('Две таблицы нашлись. По какому столбцу их соединить?', db(two, plain)), X.f('Ищем одинаковые имена в обеих коробках.', db(two, function (c) { return c === 'ClientID' ? 'hot' : 'dim'; }), { hl: 'INTERSECT', ask: X.ask('Какой столбец есть в обеих таблицах?', ['ClientID', 'City', 'Balance'], 'Сравните имена внутри коробок.') }),
        X.f('Общий столбец — **ClientID**. Значит, пишем `ON a.ClientID = c.ClientID`. Имя — подсказка: проверьте, что и данные совпадают.', X.res(s3, { key: function (c) { return c[0]; }, from: function (c) { return 'db/Clients.' + c[0]; } }), {})] };
    }
    var s4 = "SELECT TABLE_NAME, COLUMN_NAME\nFROM " + INFO + "COLUMNS\nWHERE COLUMN_NAME LIKE '%Client%';", hit = function (c) { return /client/i.test(c); };
    return { sql: s4, final: 'res', frames: [X.f('Нужны данные о клиентах. Открывать таблицы по одной долго: на работе их сотни.', db()), X.f('Список **COLUMNS** знает имена всех столбцов сразу.', db(null, plain), { hl: 'FROM ' + INFO + 'COLUMNS' }),
      X.f('**LIKE** проверяет имя каждого столбца: есть ли в нём `Client`.', db(null, function (c) { return hit(c) ? 'ok' : 'dim'; }), { hl: "COLUMN_NAME LIKE '%Client%'", ask: X.ask('В каких таблицах найдётся такой столбец?', ['Clients и Accounts', 'Только Clients', 'Во всех четырёх'], 'Смотрите на имена столбцов, а не таблиц.') }),
      X.f('Теперь понятно, где искать: сами клиенты — в `Clients`, их счета — в `Accounts`.', X.res(s4, { key: function (c) { return c.join('.'); }, from: function (c) { return 'db/' + c.join('.'); } }), {})] };
  } };

  L.m15l2 = { title: 'Строки становятся столбцами', db: { Sales: { cols: 'ID int, City text, Q text, Amount int', rows: [[1, 'Ош', 'Q1', 100], [2, 'Ош', 'Q2', 200], [3, 'Бишкек', 'Q1', 300], [4, 'Ош', 'Q1', 50], [5, 'Бишкек', 'Q1', 50]] }, Wide: { cols: 'City text, Q1 int, Q2 int', rows: [['Бишкек', 350, null], ['Ош', 150, 200]] } },
    params: { v: P('Запрос', [['PIVOT с SUM', 'SUM'], ['PIVOT с COUNT', 'COUNT'], ['Лишний столбец', 'extra'], ['UNPIVOT', 'un']]) }, build: function (X) {
      var v = X.p.v;
      if (v === 'un') {
        var su = 'SELECT City, Q, Amount\nFROM Wide\nUNPIVOT (Amount FOR Q IN (Q1, Q2)) AS u;', w = X.src('Wide', ['City', 'Q1', 'Q2']);
        return { sql: su, final: 'res', frames: [X.f('Широкая таблица из Excel: каждый квартал — отдельный столбец. Складывать такие столбцы неудобно.', w, { hl: 'FROM Wide' }), X.f('**UNPIVOT** берёт столбцы из списка `IN`.', X.mark(w, null, { hot: [1, 2] }), { hl: 'IN (Q1, Q2)' }),
          X.f('Каждая ячейка станет отдельной строкой. Пустая ячейка пропускается.', X.zones('c', w.rows.map(function (r) { return X.box(r.k, r.k, [1, 2].map(function (i) { return { k: r.k + i, t: 'Q' + i + ': ' + r.c[i], s: r.c[i] === 'NULL' ? 'out' : 'ok', from: 'Wide/' + r.k }; })); })), { hl: 'Amount FOR Q' }),
          X.f('Имя столбца ушло в `Q`, значение — в `Amount`. Теперь работают обычные `WHERE` и `GROUP BY`.', X.res(su, { key: function (c) { return c[0] + c[1]; }, from: function (c) { return 'c/' + c[0] + c[1].slice(1); } }), { ask: X.ask('Сколько строк получится?', ['3', '4', '2'], 'Ячеек четыре, но одна пустая: NULL в результат не попадает.') })] };
      }
      if (v === 'extra') {
        var se = 'SELECT *\nFROM Sales\nPIVOT (SUM(Amount) FOR Q IN ([Q1], [Q2])) AS p;', b = X.src('Sales'), bad = X.res(se, { key: function (c) { return c[0]; }, from: function (c) { return 'Sales/' + c[0]; } });
        return { sql: se, final: 'res', frames: [X.f('Берём таблицу целиком, вместе с номером продажи `ID`.', X.mark(b, null, { hot: [0] }), { hl: 'FROM Sales' }), X.f('PIVOT забирает `Q` и `Amount`, а группирует по **всему остальному**: по `ID` и `City`. Номер у каждой продажи свой — и группа своя.', X.mark(b, function (r, i) { return { g: i }; }, { hot: [0, 1] }), { hl: 'PIVOT (SUM(Amount) FOR Q IN ([Q1], [Q2]))' }),
          X.f('Сводной не получилось: городов два, а строк пять.', bad, { ask: X.ask('Сколько строк вернёт запрос?', ['5', '2', '1'], 'Одна строка на каждое сочетание оставшихся столбцов.') }), X.f('Поэтому сначала подзапрос только с нужными столбцами: `SELECT City, Q, Amount`. И уже к нему — PIVOT.', X.res(se, { key: function (c) { return c[0]; } }), {})] };
      }
      var sql = 'SELECT City, [Q1], [Q2]\nFROM (SELECT City, Q, Amount FROM Sales) AS s\nPIVOT (' + v + '(Amount) FOR Q IN ([Q1], [Q2])) AS p;', src = X.src('Sales', ['City', 'Q', 'Amount']), res = X.run(sql).rows, sum = v === 'SUM';
      function cell(c, q) { return res.filter(function (r) { return r[0] === c; })[0][+q[1]]; }
      function boxes(done) { return X.zones('g', ['Бишкек', 'Ош'].reduce(function (a, c) { return a.concat(['Q1', 'Q2'].map(function (q) { return { k: c + q, t: c + ' · ' + q, g: +q[1] - 1, sum: done ? cell(c, q) : null, items: src.rows.filter(function (r) { return r.c[0] === c && r.c[1] === q; }).map(function (r) { return { k: 'r' + r.k, t: r.c[2], from: 'Sales/' + r.k }; }) }; })); }, [])); }
      return { sql: sql, final: 'res', frames: [X.f('Одна строка — одна продажа. Начальник просит кварталы **в столбцах**, как в сводной Excel.', src, { hl: '(SELECT City, Q, Amount FROM Sales)' }),
        X.f('**FOR Q** — значения этого столбца станут заголовками.', X.mark(src, function (r) { return { g: +r.c[1][1] - 1 }; }, { hot: [1] }), { hl: 'FOR Q IN ([Q1], [Q2])' }),
        X.f('Оставшийся столбец `City` даёт строки. Каждая продажа идёт в свою ячейку: город и квартал.', boxes(false), { hl: 'PIVOT' }),
        X.f(sum ? 'В каждой ячейке считаем `SUM(Amount)`.' : 'В каждой ячейке считаем число продаж: `COUNT(Amount)`.', boxes(true), { hl: v + '(Amount)', ask: X.ask('Продаж в Бишкеке за Q2 не было. Что будет в этой ячейке?', sum ? ['NULL', '0', '300'] : ['0', 'NULL', '1'], sum ? 'Складывать нечего, поэтому NULL. Ноль подставляют сами: ISNULL([Q2], 0).' : 'COUNT считает строки. Нет строк — ноль.') }),
        X.f(sum ? 'Готово: город — строка, квартал — столбец. Пустую ячейку закроет `ISNULL([Q2], 0)`.' : 'Готово: город — строка, квартал — столбец, в ячейках — число продаж.', X.t('res', 'Результат', ['City', 'Q1', 'Q2'], res.map(function (r) { return { k: r[0], c: r, from: 'g/' + r[0] + 'Q1' }; }), { result: true }), { hl: 'SELECT City, [Q1], [Q2]' })] };
    } };

  L.m15l3 = { title: 'Своя таблица внутри запроса', params: { v: P('Приём', [['Справочник для JOIN', 'join'], ['Кого нет в базе', 'left'], ['TRANSLATE', 'tr']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'tr') {
      var phone = '0(55)-12', step = X.val("TRANSLATE('" + phone + "', '()-', '###')"), fin = X.val("REPLACE('" + step + "', '#', '')"), chars = function (s, f) { return { type: 'tape', id: 't', name: 'Строка', items: s.split('').map(function (t, i) { return { k: String(i), t: t, s: f(t, i) }; }).filter(function (x) { return x.s !== 'cut'; }) }; };
      var bad = function (i) { return /[()-]/.test(phone[i]); };
      return { sql: "SELECT REPLACE(\n  TRANSLATE('" + phone + "', '()-', '###'),\n  '#', '');", value: fin, frames: [X.f('В телефоне мешают скобки и дефис. Нужны только цифры.', chars(phone, function (t, i) { return bad(i) ? 'hot' : ''; }), { hl: "'" + phone + "'" }),
        X.f('**TRANSLATE** меняет символы попарно за один проход: `(` → `#`, `)` → `#`, `-` → `#`. Слева три символа, справа тоже три.', chars(step, function (t, i) { return bad(i) ? 'hot' : ''; }), { hl: "'()-', '###'", ask: X.ask('Что станет с открывающей скобкой?', ['Превратится в #', 'Исчезнет', 'Останется скобкой'], 'TRANSLATE только заменяет: удалять символы он не умеет.') }),
        X.f('Теперь весь мусор — один и тот же знак. **REPLACE** найдёт его и уберёт.', chars(step, function (t) { return t === '#' ? 'out' : 'ok'; }), { hl: "'#', ''" }),
        X.f('Остались только цифры: **' + fin + '**.', chars(step, function (t) { return t === '#' ? 'cut' : 'ok'; }), { ask: X.ask('Какой будет строка?', [fin, step, phone], 'Все решётки удалены.') })] };
    }
    if (v === 'left') {
      var sl = 'SELECT v.ID\nFROM (VALUES (101), (104), (999)) AS v(ID)\nLEFT JOIN Accounts a ON a.AccountID = v.ID\nWHERE a.AccountID IS NULL;', list = X.t('v', 'Список v', ['ID'], ['101', '104', '999'].map(function (x) { return { k: x, c: [x] }; })), acc = X.src('Accounts', ['AccountID', 'Currency', 'Balance']);
      var pair = X.run('SELECT v.ID, a.AccountID FROM (VALUES (101), (104), (999)) AS v(ID) LEFT JOIN Accounts a ON a.AccountID = v.ID').rows, mk = function (f) { return X.t('res', 'После LEFT JOIN', ['v.ID', 'a.AccountID'], pair.map(function (r) { return Object.assign({ k: r[0], c: r, from: 'v/' + r[0] }, f(r)); })); };
      return { sql: sl, final: 'res', frames: [X.f('Прислали три номера счетов. Каких из них нет в базе? Пишем список прямо в запросе.', list, { hl: '(VALUES (101), (104), (999)) AS v(ID)' }),
        X.f('Список — **слева**, таблица — справа. Ищем пару каждому номеру.', [X.mark(list, function (r) { return r.k === '999' ? { tag: 'пары нет' } : { s: 'ok' }; }), X.mark(acc, function (r) { return r.k === '101' || r.k === '104' ? { s: 'ok' } : { s: 'dim' }; })], { hl: 'LEFT JOIN Accounts a ON a.AccountID = v.ID', links: [{ a: 'v/101', b: 'Accounts/101' }, { a: 'v/104', b: 'Accounts/104' }], ask: X.ask('Какому номеру не найдётся пары?', ['999', '101', '104'], 'Счета 999 в таблице Accounts нет.') }),
        X.f('`LEFT JOIN` сохранил весь список. Где пары нет — справа `NULL`.', mk(function (r) { return r[1] === 'NULL' ? { s: 'ok' } : { s: 'out' }; }), { hl: 'WHERE a.AccountID IS NULL' }),
        X.f('Остался номер, которого нет в базе. Через `IN (101, 104, 999)` этого не узнать: он покажет только найденное.', X.res(sl, { key: function (c) { return c[0]; } }), {})] };
    }
    var sj = "SELECT c.LastName, v.Region\nFROM Clients c\nJOIN (VALUES (N'Бишкек', N'Север'),\n             (N'Ош', N'Юг')) AS v(City, Region)\n  ON v.City = c.City;", cl = X.src('Clients', ['LastName', 'City']), ref = X.t('v', 'VALUES — таблица v', ['City', 'Region'], [{ k: 'Бишкек', c: ['Бишкек', 'Север'], g: 0 }, { k: 'Ош', c: ['Ош', 'Юг'], g: 1 }]);
    var has = function (r) { return r.c[1] === 'Бишкек' ? 0 : r.c[1] === 'Ош' ? 1 : -1; }, ks = X.col("SELECT c.ClientID FROM Clients c JOIN (VALUES (N'Бишкек'), (N'Ош')) AS v(City) ON v.City = c.City");
    return { sql: sj, final: 'res', frames: [X.f('В таблице есть город, а нужен **регион**. Такого столбца в базе нет.', cl, { hl: 'FROM Clients c' }),
      X.f('Пишем справочник прямо в запросе. Имена столбцов — в скобках после `v`.', [cl, ref], { hl: 'AS v(City, Region)' }),
      X.f('Дальше это обычная таблица: соединяем по городу.', [X.mark(cl, function (r) { return has(r) < 0 ? { tag: 'пары нет' } : { g: has(r) }; }, { hot: [1] }), X.mark(ref, null, { hot: [0] })], { hl: 'ON v.City = c.City', links: cl.rows.filter(function (r) { return has(r) >= 0; }).map(function (r) { return { a: 'Clients/' + r.k, b: 'v/' + r.c[1] }; }) }),
      X.f('Регион появился у каждого, чей город есть в справочнике. Нужны и остальные — возьмите `LEFT JOIN`.', X.res(sj, { key: function (c, i) { return ks[i]; }, from: function (c, i) { return 'Clients/' + ks[i]; } }), { hl: 'v.Region', ask: X.ask('Клиентов шесть. Сколько строк в результате?', ['5', '6', '2'], 'Нарына в справочнике нет, а JOIN оставляет только пары.') })] };
  } };
})(typeof window !== 'undefined' ? window : globalThis);
