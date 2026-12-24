/* Анимации модуля 25: страницы, B-дерево, указатель, план. Порядок строк в индексах и выбор плана считает движок
   (X.work, X.run, TSQL.plan), здесь — только порядок показа. Формат кадров — в начале js/app/scenekit.js. Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick;
  function done(sql, frames) { return { sql: sql, plain: true, frames: frames }; }
  function has(l, x) { return l.indexOf(x) >= 0; }
  function chunk(l, n) { var r = []; for (var i = 0; i < l.length; i += n) r.push(l.slice(i, i + n)); return r; }
  function pages(n) { var a = n % 10, b = n % 100; return n + ' ' + (b > 10 && b < 20 ? 'страниц' : a === 1 ? 'страница' : a > 1 && a < 5 ? 'страницы' : 'страниц'); }

  /* ==================== Модуль: телефонная книга ==================== */
  M.m25 = { title: 'Телефонная книга', db: { Book: { cols: 'Name text, Phone text', rows: [['Абаев', '0555 10'], ['Осмонов', '0700 66'], ['Бекова', '0777 31'], ['Ким', '0550 48'], ['Асанов', '0700 21'], ['Петрова', '0555 90'], ['Дуйшеев', '0772 05'], ['Токтоев', '0550 77'], ['Исаева', '0777 62']] } },
    params: { v: P('Что ищем', [['Кима по фамилии', 'seek'], ['Чей это номер', 'scan'], ['Номер с указателем', 'nc'], ['Все телефоны', 'all']]) }, build: function (X) {
      var v = X.p.v, book = chunk(X.run('SELECT Name, Phone FROM Book ORDER BY Name').rows, 3), ix = chunk(X.run('SELECT Phone, Name FROM Book ORDER BY Phone').rows, 5), want = X.run("SELECT Phone FROM Book WHERE Name = N'Ким'").rows[0][0];
      function open(read, hit, more) { return X.zones('b', book.map(function (p, i) { return X.box('p' + i, 'Стр. ' + (i + 1) + ': ' + p[0][0][0] + '–' + p[p.length - 1][0][0], p.map(function (r) { return { k: r[0], t: has(read, i) ? r[0] + ' ' + r[1] : r[0][0] + '…', s: r[0] === hit && has(read, i) ? 'ok' : has(read, i) ? '' : 'dim' }; }), has(read, i) ? 'hot' : ''); }).concat(more || [])); }
      var sql = { seek: "SELECT Phone FROM Book\nWHERE Name = N'Ким';", scan: "SELECT Name FROM Book\nWHERE Phone = '" + want + "';", nc: "CREATE INDEX IX_Phone ON Book (Phone);\n\nSELECT Name FROM Book\nWHERE Phone = '" + want + "';", all: 'SELECT Name, Phone FROM Book;' }[v];
      if (v === 'seek') return done(sql, [X.f('Телефонная книга — таблица, разложенная по фамилии. Страницы закрыты: чтобы узнать, что на них, нужно открыть.', open([], ''), { hl: 'FROM Book' }),
        X.f('«К» — это середина. Открываем **одну** страницу, и Ким на ней.', open([1], 'Ким'), { hl: "WHERE Name = N'Ким'", ask: X.ask('Сколько страниц придётся открыть?', ['Одну', 'Все три', 'Две'], 'Книга по алфавиту: видно, где искать.') }),
        X.f('Прочитано страниц: **1 из 3**. Такой поиск называется **Seek**. В книге на тысячу страниц их тоже было бы всего несколько.', open([1], 'Ким'))]);
      if (v === 'all') return done(sql, [X.f('Теперь нужны телефоны всех.', open([], ''), { hl: 'SELECT Name, Phone' }), X.f('Читаем книгу целиком. Это **Scan**, и здесь он — правильное решение: нужны все строки.', open([0, 1, 2], ''), { ask: X.ask('Поможет ли здесь указатель?', ['Нет: читать всё равно всё', 'Да, станет быстрее'], 'Индекс помогает, когда нужна малая часть.') })]);
      if (v === 'scan') return done(sql, [X.f('Звонок с номера **' + want + '**. Чей он? Книга та же, вопрос другой.', open([], ''), { hl: "WHERE Phone = '" + want + "'" }),
        X.f('По алфавиту номера не лежат. Открываем первую страницу — нет.', open([0], '')), X.f('Вторая — нашли Кима. Но сервер не остановится: вдруг этот номер записан ещё у кого-то.', open([0, 1], 'Ким'), { ask: X.ask('Можно ли теперь закрыть книгу?', ['Нет: такой номер может быть ещё у кого-то', 'Да, ответ найден'], 'Никто не обещал, что номера не повторяются.') }),
        X.f('Прочитаны **все 3 страницы** ради одной строки. Это **Scan** — просмотр подряд.', open([0, 1, 2], 'Ким'))]);
      function index(s, hit) { return X.box('ix', '📑 Указатель по номеру', ix[0].map(function (r) { return { k: 'i' + r[0], t: r[0] + ' → ' + r[1], s: r[0] === hit ? 'ok' : '' }; }).concat([{ k: 'more', t: '…', s: 'dim' }]), s); }
      return done(sql, [X.f('Делаем **указатель**: только номера по порядку и фамилия — «адрес» в книге. Он тонкий, вся книга в нём не нужна.', open([], '', [index('hot')]), { hl: 'CREATE INDEX IX_Phone ON Book (Phone)' }),
        X.f('Ищем в указателе: номера упорядочены, нужный находится сразу. Рядом — адрес: Ким.', open([], '', [index('hot', want)]), { hl: "WHERE Phone = '" + want + "'" }),
        X.f('По адресу открываем одну страницу книги. Указатель и страница — вместо всей книги.', open([1], 'Ким', [index('', want)]), { links: [{ a: 'b/i' + want, b: 'b/Ким' }], ask: X.ask('Зачем ещё открывать книгу?', ['Там остальные сведения о человеке', 'Проверить указатель'], 'В указателе только номер и адрес.') }),
        X.f('Но теперь каждого нового абонента придётся записывать **дважды**: в книгу и в указатель. Поэтому указатель делают под частый вопрос.', open([], '', [index('')]))]);
    } };

  /* ==================== Урок 1: спуск по дереву ==================== */
  L.m25l1 = { title: 'Спуск по дереву', db: { Ops: { cols: 'ID int, Amount int', rows: [7, 2, 15, 11, 4, 9, 1, 13, 6, 3, 12, 8, 16, 5, 14, 10].map(function (n) { return [n, n * 10]; }) } },
    params: { v: P('Запрос', [['Одна строка', 'seek'], ['Диапазон', 'range'], ['Без подсказки в дереве', 'scan'], ['Та же строка в куче', 'heap']]) }, build: function (X) {
      var v = X.p.v, sorted = X.col('SELECT ID FROM Ops ORDER BY ID').map(Number), leaf = chunk(sorted, 4), mid = chunk(leaf.map(function (p, i) { return { from: p[0], i: i }; }), 2), want = { seek: [11], range: [8, 9, 10, 11], scan: [11], heap: [11] }[v];
      var where = v === 'range' ? 'WHERE ID BETWEEN 8 AND 11' : v === 'scan' ? 'WHERE Amount = 110' : 'WHERE ID = 11', sql = (v === 'heap' ? '-- таблица без индексов\n' : 'CREATE CLUSTERED INDEX CIX ON Ops (ID);\n\n') + 'SELECT * FROM Ops\n' + where + ';';
      function node(k, t, items, state) { return X.box(k, t, items.map(function (i) { return Object.assign({}, i, { s: state === 'dim' ? 'dim' : i.s }); }), state === 'now' ? 'hot' : ''); }
      if (v === 'heap') {
        var raw = chunk(X.col('SELECT ID FROM Ops').map(Number), 4);
        var show = function (n) { return X.zones('h', raw.map(function (p, i) { return node('p' + i, 'Страница ' + (i + 1), p.map(function (x) { return { k: 'r' + x, t: String(x), s: x === 11 && i < n ? 'ok' : '' }; }), i === n - 1 ? 'now' : i < n ? '' : 'dim'); })); };
        return done(sql, [X.f('**Куча**: строки лежат там, где нашлось место. Никакого порядка и никаких указателей.', show(0), { hl: '-- таблица без индексов' }), X.f('Открываем первую страницу — нашли номер 11. Но кто обещал, что строка с таким номером одна?', show(1), { hl: where }),
          X.f('Идём дальше: вторая страница, третья…', show(2), { ask: X.ask('Остановится ли сервер?', ['Нет, прочитает всё до конца', 'Да, строка найдена'], 'Без уникального ключа он не знает, что других таких нет.') }), X.f('Прочитаны **все ' + pages(raw.length) + '**. Будет в таблице тысяча страниц — прочитает тысячу, а в дереве хватило бы трёх-четырёх.', show(raw.length))]);
      }
      // read — какие страницы уже прочитаны, now — какая читается сейчас
      function tree(read, now) {
        function st(k) { return k === now ? 'now' : has(read, k) ? '' : 'dim'; }
        return [X.zones('t', [node('r', 'Корень', mid.map(function (m, i) { return { k: 'to' + i, t: 'от ' + m[0].from + ' ↓', s: has(read.concat(now), 'm' + i) ? 'ok' : '' }; }), st('r'))]),
          X.zones('m', mid.map(function (m, i) { return node('m' + i, 'Указатели', m.map(function (q) { return { k: 'q' + q.i, t: 'от ' + q.from + ' ↓', s: has(read.concat(now), 'l' + q.i) ? 'ok' : '' }; }), st('m' + i)); })),
          X.zones('l', leaf.map(function (p, i) { return node('l' + i, 'Лист ' + (i + 1), p.map(function (x) { return { k: 'r' + x, t: String(x), s: has(want, x) && (has(read, 'l' + i) || now === 'l' + i) ? 'ok' : '' }; }), st('l' + i)); }))];
      }
      if (v === 'scan') {
        var all = leaf.map(function (_, i) { return 'l' + i; });
        return done(sql, [X.f('Дерево построено по `ID`. А спрашивают сумму: `Amount = 110`.', tree([], ''), { hl: where }), X.f('Корень знает только номера. Про суммы дерево ничего не подскажет.', tree([], 'r'), { hl: 'ON Ops (ID)', ask: X.ask('Куда спускаться за суммой 110?', ['Неизвестно: придётся смотреть все листья', 'В лист 3', 'В лист 1'], 'Порядок по одному столбцу не говорит о другом.') }),
          X.f('Остаётся прочитать все листья подряд. Это **Clustered Index Scan**: индекс есть, а толку для этого вопроса нет.', tree(all, 'l3'))]);
      }
      var target = Math.floor((want[0] - 1) / 4), mi = Math.floor(target / 2), last = Math.floor((want[want.length - 1] - 1) / 4), fr = [
        X.f('Внизу — листья: сами строки по порядку, по четыре на странице. Выше — страницы-указатели. На настоящей странице их сотни.', tree([], ''), { hl: 'CREATE CLUSTERED INDEX CIX ON Ops (ID)' }),
        X.f('Поиск всегда начинается с **корня**. Ищем ' + want[0] + ': это «от ' + mid[mi][0].from + '».', tree([], 'r'), { hl: where }),
        X.f('Средний уровень уточняет: номер ' + want[0] + ' — на листе, который начинается с ' + leaf[target][0] + '.', tree(['r'], 'm' + mi)),
        X.f(v === 'range' ? '**Лист**. Здесь начало диапазона, номер 8. Чтобы его найти, хватило трёх страниц.' : '**Лист**. Нужная строка здесь. Прочитано страниц: **3**, остальные даже не открывали.', tree(['r', 'm' + mi], 'l' + target), { ask: X.ask(v === 'range' ? 'Сколько страниц нужно, чтобы найти начало диапазона?' : 'Сколько страниц прочитает сервер?', ['3', '4', '7'], 'По одной на каждом уровне.') })];
      if (v === 'range') { fr.push(X.f('Дальше к корню возвращаться не нужно: листья связаны между собой, следующий читается сразу.', tree(['r', 'm' + mi, 'l' + target], 'l' + last), { hl: 'BETWEEN 8 AND 11' })); }
      else fr.push(X.f('Строк станет в тысячу раз больше — добавится один-два уровня, а не тысяча чтений.', tree(['r', 'm' + mi, 'l' + target], '')));
      return done(sql, fr);
    } };

  /* ==================== Урок 2: указатель и таблица ==================== */
  L.m25l2 = { title: 'Указатель и походы в таблицу', db: { Ops: { cols: 'ID int, AccID int, Day text, Amount int', pk: 'ID', rows: [[1, 12, '03.10', 500], [2, 15, '04.10', 90], [3, 11, '05.10', 300], [4, 12, '07.10', 40], [5, 15, '08.10', 700], [6, 12, '09.10', 250], [7, 11, '12.10', 60]] } },
    params: { v: P('Индекс', [['Только ключ', 'key'], ['С INCLUDE', 'inc'], ['Сначала дата', 'order'], ['Цена вставки', 'ins']]) }, build: function (X) {
      var v = X.p.v, W = X.work(), t = X.src('Ops', ['ID', 'AccID', 'Day', 'Amount']), ask = 'SELECT Day, Amount FROM Ops\nWHERE AccID = 12;';
      function ix(cols, order) { return X.q('ix', 'Индекс', 'SELECT ID, ' + cols.join(', ') + ', ID FROM Ops ORDER BY ' + order); }
      var ids = X.col('SELECT ID FROM Ops WHERE AccID = 12'), ddl = 'CREATE INDEX IX ON Ops (AccID)', hit = function (r) { return has(ids, r.k) ? { s: 'ok' } : { s: 'dim' }; };
      if (v === 'ins') {
        var s = 'INSERT INTO Ops (ID, AccID, Day, Amount)\nVALUES (8, 12, N\'13.10\', 120);', a = ix(['AccID'], 'AccID, ID'), b = X.mark(X.q('ix2', 'Индекс по дате', 'SELECT ID, Day, ID FROM Ops ORDER BY Day'), null); a.name = 'Индекс по счёту';
        var fr = [X.f('У таблицы два индекса: по счёту и по дате. Каждый — отдельная маленькая таблица в своём порядке.', [t, a, b], { hl: 'INSERT INTO Ops' })]; W.run(s);
        var r = W.table('Ops'), nt = X.t('Ops', 'Ops', r.cols, r.rows.map(function (c) { return { k: c[0], c: c, s: c[0] === '8' ? 'hot' : '' }; })), q1 = W.run('SELECT AccID, ID FROM Ops ORDER BY AccID, ID'), q2 = W.run('SELECT Day, ID FROM Ops ORDER BY Day');
        function mk(id, name, q) { return X.t(id, name, q.cols, q.rows.map(function (c) { return { k: c[1], c: c, s: c[1] === '8' ? 'hot' : '', from: c[1] === '8' ? 'Ops/8' : null }; })); }
        fr.push(X.f('Новая операция записана в таблицу. Работа окончена?', [nt, a, b])); fr.push(X.f('Нет: её нужно вставить и в индекс по счёту — точно **на своё место**, между счетами 12 и 15.', [nt, mk('ix', 'Индекс по счёту', q1), b], { ask: X.ask('Сколько всего мест нужно обновить?', ['Три: таблицу и оба индекса', 'Одно', 'Два'], 'Каждый индекс хранит свою запись о строке.') }));
        fr.push(X.f('И в индекс по дате. Одна вставка — **три записи**. С десятью индексами их будет одиннадцать.', [nt, mk('ix', 'Индекс по счёту', q1), mk('ix2', 'Индекс по дате', q2)])); return done(s, fr);
      }
      if (v === 'order') {
        var o = ix(['Day', 'AccID', 'Amount'], 'Day, AccID'), dd = 'CREATE INDEX IX ON Ops (Day, AccID) INCLUDE (Amount)', q = "SELECT Day, Amount FROM Ops\nWHERE AccID = 12 AND Day >= N'05.10';", from = X.col("SELECT ID FROM Ops WHERE Day >= N'05.10'"), ok = X.col("SELECT ID FROM Ops WHERE AccID = 12 AND Day >= N'05.10'");
        var good = X.q('ix', 'Индекс', 'SELECT ID, AccID, Day, Amount, ID FROM Ops ORDER BY AccID, Day'), g2 = 'CREATE INDEX IX ON Ops (AccID, Day) INCLUDE (Amount)';
        return done(dd + ';\n\n' + q, [X.f('Индекс разложен сначала **по дате**, а внутри даты — по счёту.', o, { hl: '(Day, AccID)' }), X.f('Начало периода находится сразу. Но дальше идут операции **всех** счетов вперемешку.', X.mark(o, function (r) { return has(from, r.k) ? { s: 'hot' } : { s: 'dim' }; }), { hl: "Day >= N'05.10'" }),
          X.f('Прочитано строк: ' + from.length + ', подошло: ' + ok.length + '. На большой таблице лишними будут почти все.', X.mark(o, function (r) { return has(ok, r.k) ? { s: 'ok' } : has(from, r.k) ? { s: 'out' } : { s: 'dim' }; }), { hl: 'AccID = 12', ask: { pick: 'Нажмите на строки, которые попадут в ответ' } }),
          X.f('Поменяем столбцы местами: сначала **счёт**, потом дата. Операции счёта 12 теперь рядом и по порядку.', X.mark(good, function (r) { return has(ok, r.k) ? { s: 'ok' } : { s: 'dim' }; }), { sql: g2 + ';\n\n' + q, hl: '(AccID, Day)', ask: X.ask('Какой столбец поставить первым?', ['AccID: его сравнивают на равенство', 'Day: он в условии с диапазоном'], 'Сначала равенство, потом диапазон.') })]);
      }
      var inc = v === 'inc', i = inc ? ix(['AccID', 'Day', 'Amount'], 'AccID, ID') : ix(['AccID'], 'AccID, ID'), d = ddl + (inc ? '\nINCLUDE (Day, Amount)' : ''), f = [X.f(inc ? 'Индекс упорядочен по счёту, а дата и сумма **лежат рядом**. Последний столбец — адрес строки.' : 'Индекс — два столбца: счёт и адрес строки, `ID`. Он упорядочен по счёту.', [i, t], { hl: d }),
        X.f('Счета по порядку, поэтому все операции счёта 12 — подряд. **Index Seek** нашёл их сразу.', [X.mark(i, hit), t], { hl: 'WHERE AccID = 12', ask: { pick: 'Нажмите на строки индекса, которые найдёт поиск' } })];
      if (inc) f.push(X.f('Всё, что просили, уже здесь. В таблицу идти незачем: индекс **покрывает** запрос.', [X.mark(i, hit, { hot: [1, 2] }), X.mark(t, function () { return { s: 'dim' }; })], { hl: 'SELECT Day, Amount', ask: X.ask('Сколько раз придётся обратиться к таблице?', ['Ни разу', 'Три раза', 'Один раз'], 'Дата и сумма лежат прямо в индексе.') }));
      else {
        f.push(X.f('Но просили дату и сумму, а в индексе их нет. За каждой строкой — отдельный поход в таблицу: **Key Lookup**.', [X.mark(i, hit), X.mark(t, hit)], { hl: 'SELECT Day, Amount', links: ids.map(function (k) { return { a: 'ix/' + k, b: 'Ops/' + k }; }), ask: X.ask('Сколько будет походов?', [String(ids.length), '1', '7'], 'По одному на каждую найденную строку.') }));
        f.push(X.f('Три похода — недорого. Но если найдётся три тысячи строк, серверу дешевле прочитать таблицу подряд. Тогда он от индекса откажется.', [X.mark(i, hit), X.mark(t, hit)]));
      }
      return done(d + ';\n\n' + ask, f);
    } };

  /* ==================== Урок 3: как проверяется условие ==================== */
  L.m25l3 = { title: 'Что видит сервер в условии', db: { Ops: { cols: 'ID int, Day date, Sum_ int', pk: 'ID', rows: [[1, '2025-11-20', 40], [2, '2025-12-15', 90], [3, '2026-01-10', 70], [4, '2026-03-05', 25], [5, '2026-08-17', 60], [6, '2027-01-04', 35]] }, Names: { cols: 'ID int, Name text', pk: 'ID', rows: [[1, 'Абаев'], [2, 'Асанов'], [3, 'Асылбеков'], [4, 'Ким'], [5, 'Кимов'], [6, 'Орозов']] } },
    params: { v: P('Условие', [['YEAR(Day) = 2026', 'func'], ['Диапазон дат', 'range'], ["LIKE N'%ов'", 'tail'], ["LIKE N'Ас%'", 'head']]) }, build: function (X) {
      var v = X.p.v, day = v === 'func' || v === 'range', b = day ? X.q('ix', 'Индекс по Day', 'SELECT ID, Day FROM Ops ORDER BY Day') : X.q('ix', 'Индекс по Name', 'SELECT ID, Name FROM Names ORDER BY Name');
      var w = { func: 'YEAR(Day) = 2026', range: "Day >= '20260101' AND Day < '20270101'", tail: "Name LIKE N'%ов'", head: "Name LIKE N'Ас%'" }[v], tb = day ? 'Ops' : 'Names', sql = 'CREATE INDEX IX ON ' + tb + (day ? ' (Day)' : ' (Name)') + ';\n\nSELECT ' + (day ? 'Day' : 'Name') + ' FROM ' + tb + '\nWHERE ' + w + ';', ok = X.col('SELECT ID FROM ' + tb + ' WHERE ' + w);
      var W = X.work('CREATE INDEX IX ON Ops (Day); CREATE INDEX IXN ON Names (Name)'), op = G.TSQL.plan('SELECT ' + (day ? 'Day' : 'Name') + ' FROM ' + tb + ' WHERE ' + w, W.db, { now: G.SceneKit.NOW }).stmts[0].root.op, seek = /Seek/.test(op), n = ok.length; op = seek ? 'Index Seek' : 'Index Scan';   // таблица крошечная, поэтому показываем только способ: поиск или просмотр
      function res(r) { return has(ok, r.k) ? { s: 'ok' } : { s: 'out' }; }
      var fr = [X.f(day ? 'Индекс упорядочен по дате. Нужны операции 2026 года.' : 'Индекс упорядочен по фамилии, как телефонная книга.', b, { hl: 'CREATE INDEX IX' })];
      if (v === 'func') {
        var y = X.col('SELECT YEAR(Day) FROM Ops ORDER BY Day'); fr.push(X.f('В условии не дата, а **результат функции**. В индексе его нет — значит, нужно посчитать для каждой строки.', X.add(b, 'YEAR(Day)', y), { hl: w }));
        fr.push(X.f('Посчитали шесть раз, сравнили шесть раз. Подошло ' + n + '. В плане — **' + op + '**.', X.mark(X.add(b, 'YEAR(Day)', y), res), { hl: w, ask: X.ask('Сколько строк прочитает сервер?', ['Все 6', String(n), '1'], 'Пока не посчитаешь год, не узнаешь, подходит ли строка.') }));
        fr.push(X.f('То же условие без функции: `Day >= \'20260101\' AND Day < \'20270101\'`. Включите соседний вариант и сравните.', X.mark(b, res), {}));
      } else if (v === 'range') {
        fr.push(X.f('Столбец стоит один, а границы известны заранее. Сервер спускается по дереву к **началу 2026 года**.', X.mark(b, function (r) { return r.k === ok[0] ? { s: 'hot', tag: 'начало' } : { s: 'dim' }; }), { hl: "Day >= '20260101'", ask: X.ask('С какой строки начнёт читать сервер?', ['С первой операции 2026 года', 'С самой первой строки', 'С последней'], 'Дерево ведёт сразу к нужному месту.') }));
        fr.push(X.f('Читает подряд, пока даты подходят. Дошёл до 2027 года — остановился. В плане — **' + op + '**.', X.mark(b, function (r) { return has(ok, r.k) ? { s: 'ok' } : { s: 'dim' }; }), { hl: "Day < '20270101'" }));
      } else if (v === 'head') {
        fr.push(X.f('Начало слова известно: «Ас». В книге такие фамилии стоят рядом. Это тот же диапазон, только букв.', X.mark(b, function (r) { return has(ok, r.k) ? { s: 'ok' } : { s: 'dim' }; }), { hl: w, ask: { pick: 'Нажмите на строки, которые прочитает сервер' } }));
        fr.push(X.f('Прочитано ровно столько, сколько подошло: ' + n + '. В плане — **' + op + '**.', X.mark(b, function (r) { return has(ok, r.k) ? { s: 'ok' } : { s: 'dim' }; })));
      } else {
        fr.push(X.f('Известен только **конец** слова. Но книга разложена по первым буквам, а не по последним.', X.mark(b, null, { hot: [0] }), { hl: w }));
        fr.push(X.f('Фамилии на «-ов» разбросаны по всей книге. Прочитаны все строки, в плане — **' + op + '**.', X.mark(b, res), { hl: w, ask: X.ask('Поможет ли здесь индекс найти место?', ['Нет, придётся прочитать его целиком', 'Да, сразу попадём на «-ов»'], 'По концу слова в книге ничего не упорядочено.') }));
        fr.push(X.f('Чтение индекса целиком всё же легче, чем чтение таблицы: в индексе только фамилии. Но это просмотр, а не поиск.', X.mark(b, res)));
      }
      if (seek !== (v === 'range' || v === 'head')) throw new Error('план не тот: ' + op);
      return done(sql, fr);
    } };

  /* ==================== Урок 4: догадка оптимизатора ==================== */
  L.m25l4 = { title: 'Догадка и действительность', params: { v: P('Статистика', [['Точная, строк мало', 'few'], ['Точная, строк много', 'many'], ['Устарела', 'old'], ['Обновили', 'fresh']]) }, build: function (X) {
    // Небольшая копия рабочей таблицы: 2000 операций, по статусам. Число чтений считает план движка
    var v = X.p.v, W = X.work("CREATE TABLE Pay (ID int NOT NULL PRIMARY KEY, Status nvarchar(20) NOT NULL, Note char(300) NOT NULL DEFAULT 'x'); WITH n AS (SELECT 1 AS i UNION ALL SELECT i + 1 FROM n WHERE i < 2000) INSERT INTO Pay (ID, Status) SELECT i, CASE WHEN i <= 12 THEN N'Новый' ELSE N'Готов' END FROM n OPTION (MAXRECURSION 0); CREATE INDEX IX_Status ON Pay (Status)");
    var T = G.TSQL, st = v === 'few' || v === 'old' || v === 'fresh' ? 'Новый' : 'Готов', sql = 'SELECT *\nFROM Pay\nWHERE Status = N\'' + st + '\';', q = 'SELECT * FROM Pay WHERE Status = N\'' + st + '\'';
    function counts(id, name) { var r = W.run('SELECT Status, COUNT(*) AS Cnt FROM Pay GROUP BY Status ORDER BY Status DESC'); return X.t(id, name, ['Status', 'Cnt'], r.rows.map(function (c) { return { k: c[0], c: c }; })); }
    function cost(hint) { var s = T.plan(q.replace('Pay WHERE', 'Pay' + hint + ' WHERE'), W.db, { now: G.SceneKit.NOW }).stmts[0]; return { op: /Lookup/.test(T.planLine(s.root)) ? 'Index Seek + Key Lookup' : s.root.op, reads: s.tables[0].reads, rows: s.root.rows }; }
    var ST = counts('st', '📊 Статистика: что сервер помнит'), auto = cost(''), seek = cost(' WITH (INDEX(IX_Status))'), scan = cost(' WITH (INDEX(1))');
    function roads(pick, bad) { return X.zones('p', [X.box('seek', 'Дорога 1: по индексу', [{ k: 's', t: 'Index Seek + Key Lookup' }, { k: 'sr', t: pages(seek.reads) }], pick === 'seek' ? (bad ? 'out' : 'ok') : ''), X.box('scan', 'Дорога 2: всё подряд', [{ k: 'c', t: 'Clustered Index Scan' }, { k: 'cr', t: pages(scan.reads) }], pick === 'scan' ? (bad ? 'out' : 'ok') : '')]); }
    function mark(b, s) { return X.mark(b, function (r) { return r.k === st ? { s: s || 'hot' } : {}; }); }
    if (v === 'few' || v === 'many') {
      var best = seek.reads < scan.reads ? 'seek' : 'scan'; if ((auto.op === 'Index Seek + Key Lookup' ? 'seek' : 'scan') !== best) throw new Error('движок выбрал ' + auto.op);
      return done(sql, [X.f('Запрос ещё не выполнялся. Сервер выбирает дорогу и заглядывает в **статистику**.', ST, { hl: "WHERE Status = N'" + st + "'" }), X.f('Догадка: найдётся ' + auto.rows + ' строк' + (v === 'few' ? '' : ' — почти вся таблица') + '.', mark(ST)),
        X.f('Он прикидывает цену обеих дорог: сколько страниц прочитает каждая.', [mark(ST), roads()], { hl: 'SELECT *' }),
        X.f(v === 'few' ? 'Двенадцать строк проще достать поштучно. Выбран **поиск по индексу**.' : 'Почти две тысячи походов в таблицу — это тысячи чтений. Проще прочитать всё подряд: выбран **просмотр**, хотя индекс есть.', [mark(ST, 'ok'), roads(best)], { ask: X.ask('Какую дорогу выберет сервер?', best === 'seek' ? ['По индексу', 'Всё подряд'] : ['Всё подряд', 'По индексу'], 'Он сравнивает число чтений, а не наличие индекса.') })]);
    }
    var was = ST; W.run("UPDATE Pay SET Status = N'Новый' WHERE ID <= 1500"); seek = cost(' WITH (INDEX(IX_Status))'); scan = cost(' WITH (INDEX(1))'); var now = counts('now', 'Pay: что в таблице на самом деле');
    if (v === 'old') return done(sql, [X.f('Вчера новых платежей было 12. Так записано в **статистике**.', was, { hl: "WHERE Status = N'Новый'" }), X.f('Ночью загрузили данные: теперь их 1500. Статистика об этом **ещё не знает**.', [mark(was, 'out'), mark(now)]),
      X.f('Сервер верит статистике, ждёт 12 строк и идёт по индексу. А строк 1500, и за каждой — поход в таблицу.', [mark(was, 'out'), roads('seek', true)], { hl: 'SELECT *', ask: X.ask('Какую дорогу он выберет?', ['По индексу: думает, что строк 12', 'Всё подряд: строк 1500'], 'Настоящего числа до выполнения он не знает.') }),
      X.f('Прочитано ' + pages(seek.reads) + ' вместо ' + scan.reads + '. В плане это видно так: **ожидалось 12, пришло 1500**. Запрос не менялся, а стал медленным.', [mark(now), roads('seek', true)])]);
    return done('UPDATE STATISTICS Pay;\n\n' + sql, [X.f('Статистика отстала: в ней 12 новых платежей, а в таблице их 1500.', [mark(was, 'out'), mark(now)], { hl: "WHERE Status = N'Новый'" }),
      X.f('**UPDATE STATISTICS** — сервер заново просмотрел значения и записал, как они распределены.', [mark(counts('st', '📊 Статистика: что сервер помнит'), 'ok'), mark(now)], { hl: 'UPDATE STATISTICS Pay' }),
      X.f('Теперь догадка верная, и выбрана другая дорога: ' + pages(scan.reads) + ' вместо ' + seek.reads + '. Ни запрос, ни индексы не менялись.', [mark(counts('st', '📊 Статистика: что сервер помнит'), 'ok'), roads('scan')], { ask: X.ask('Какую дорогу сервер выберет теперь?', ['Всё подряд', 'По индексу'], '1500 походов в таблицу дороже одного просмотра.') })]);
  } };
})(typeof window !== 'undefined' ? window : globalThis);
