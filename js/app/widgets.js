/* ============================================================
   Интерактивные виджеты для уроков.
   Каждый виджет считает результат настоящим движком на мини-данных.
   ============================================================ */
(function (G) {
  'use strict';
  var U = G.U, h = U.h, T = G.TSQL, TY = T.TY;
  var W = G.Widgets = {};

  function typeOf(s) {
    var m = /^(\w+)(?:\((\d+)(?:,(\d+))?\))?$/.exec(s.trim());
    switch (m[1].toLowerCase()) {
      case 'int': return TY.int();
      case 'decimal': return TY.dec(+m[2] || 18, +m[3] || 0);
      case 'nvarchar': return TY.str(+m[2] || 50, true);
      case 'varchar': return TY.str(+m[2] || 50, false);
      case 'date': return TY.date();
      case 'datetime': return TY.datetime();
    }
    return TY.str(50, true);
  }
  function mini(tables) {
    var db = { tables: {} };
    Object.keys(tables).forEach(function (name) {
      var spec = tables[name];
      var cols = spec.cols.split(',').map(function (c) { var p = c.trim().split(/\s+/); return { name: p[0], type: typeOf(p[1]) }; });
      var rows = spec.rows.map(function (r) { return r.map(function (v, i) { if (v === null) return null; var k = cols[i].type.kind; if ((k === 'date' || k === 'datetime') && typeof v === 'string') return T.parseDateStr(v, k); return v; }); });
      db.tables[name.toLowerCase()] = { name: name, columns: cols, rows: rows };
    });
    return db;
  }
  function run(sql, db) { var r = T.execute(sql, db, {}); return r; }
  function sqlBox(sql) { var p = h('pre.code'); p.innerHTML = G.highlightSQL(sql); return p; }
  function seg(options, onPick, initial) {
    var box = h('div.seg');
    options.forEach(function (o, i) {
      var b = h('button.seg-btn' + (i === (initial || 0) ? '.active' : ''), { onclick: function () { U.qsa('.seg-btn', box).forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); onPick(o, i); } }, o.label || o);
      box.appendChild(b);
    });
    return box;
  }
  function resTable(res, opts) {
    if (res.error) return G.Grid.errorBox(res.error);
    var rs = res.results[res.results.length - 1];
    return G.Grid.table(rs.columns, rs.rows, rs.kinds, opts || {});
  }

  /* ---------------- JOIN ---------------- */
  W.joinViz = function () {
    var db = mini({
      Clients: { cols: 'ClientID int, Name nvarchar(20)', rows: [[1, 'Айбек'], [2, 'Мария'], [3, 'Иван'], [4, 'Асель']] },
      Accounts: { cols: 'AccountID int, ClientID int, Currency varchar(3)', rows: [[101, 1, 'KGS'], [102, 1, 'USD'], [103, 2, 'KGS'], [104, 5, 'EUR']] }
    });
    var info = {
      INNER: 'INNER JOIN — только пары, где ключи совпали. Иван и Асель без счетов пропали, «ничейный» счёт 104 тоже.',
      LEFT: 'LEFT JOIN — все строки ЛЕВОЙ таблицы (Clients) + совпадения справа. Где пары нет — справа NULL.',
      RIGHT: 'RIGHT JOIN — все строки ПРАВОЙ таблицы (Accounts). Счёт 104 ссылается на несуществующего клиента — слева NULL.',
      FULL: 'FULL JOIN — все строки обеих таблиц. Совпавшие склеены, остальные дополнены NULL с той стороны, где пары нет.',
      CROSS: 'CROSS JOIN — каждая строка слева с каждой строкой справа: 4 × 4 = 16 строк. Условия ON нет.',
      ANTI: 'Анти-соединение: LEFT JOIN + WHERE справа IS NULL — находим клиентов, у которых НЕТ счетов.'
    };
    var root = h('div.widget.w-join');
    var area = h('div');
    var kinds = [{ label: 'INNER', k: 'INNER' }, { label: 'LEFT', k: 'LEFT' }, { label: 'RIGHT', k: 'RIGHT' }, { label: 'FULL', k: 'FULL' }, { label: 'CROSS', k: 'CROSS' }, { label: 'LEFT + IS NULL', k: 'ANTI' }];
    root.appendChild(h('div.w-title', 'Выберите тип соединения'));
    root.appendChild(seg(kinds, function (o) { draw(o.k); }));
    root.appendChild(area);
    function draw(k) {
      U.clear(area);
      var sql = k === 'CROSS' ? 'SELECT c.ClientID, c.Name, a.AccountID, a.ClientID AS AccClientID, a.Currency\nFROM Clients c\nCROSS JOIN Accounts a;'
        : k === 'ANTI' ? 'SELECT c.ClientID, c.Name\nFROM Clients c\nLEFT JOIN Accounts a ON a.ClientID = c.ClientID\nWHERE a.AccountID IS NULL;'
          : 'SELECT c.ClientID, c.Name, a.AccountID, a.ClientID AS AccClientID, a.Currency\nFROM Clients c\n' + k + ' JOIN Accounts a ON a.ClientID = c.ClientID;';
      var res = run(sql, db);
      var rs = res.results[0];
      // какие строки исходных таблиц попали в результат
      var usedC = {}, usedA = {};
      rs.raw.forEach(function (r) { if (r[0] !== null) usedC[r[0]] = 1; if (k !== 'ANTI' && r[2] !== null) usedA[r[2]] = 1; });
      var left = G.Grid.table(['ClientID', 'Name'], db.tables.clients.rows.map(function (r) { return [String(r[0]), r[1]]; }), ['int'], { rowClass: function (i) { return usedC[db.tables.clients.rows[i][0]] ? 'hit' : 'miss'; } });
      var right = G.Grid.table(['AccountID', 'ClientID', 'Currency'], db.tables.accounts.rows.map(function (r) { return [String(r[0]), String(r[1]), r[2]]; }), ['int', 'int'], { rowClass: function (i) { return k === 'ANTI' ? 'miss' : (usedA[db.tables.accounts.rows[i][0]] ? 'hit' : 'miss'); } });
      area.appendChild(h('div.w-join-src', h('div', h('div.w-cap', 'Clients (левая)'), left), h('div.w-join-mid', k === 'CROSS' ? '×' : '⇄'), h('div', h('div.w-cap', 'Accounts (правая)'), right)));
      area.appendChild(sqlBox(sql));
      area.appendChild(h('div.w-note', info[k]));
      area.appendChild(h('div.w-cap', 'Результат: ' + rs.rows.length + ' ' + U.plural(rs.rows.length, 'строка', 'строки', 'строк')));
      area.appendChild(resTable(res));
    }
    draw('INNER');
    return root;
  };

  /* ---------------- Трёхзначная логика ---------------- */
  W.nullTruth = function () {
    var V = ['TRUE', 'FALSE', 'UNKNOWN'];
    function and(a, b) { if (a === 'FALSE' || b === 'FALSE') return 'FALSE'; if (a === 'UNKNOWN' || b === 'UNKNOWN') return 'UNKNOWN'; return 'TRUE'; }
    function or(a, b) { if (a === 'TRUE' || b === 'TRUE') return 'TRUE'; if (a === 'UNKNOWN' || b === 'UNKNOWN') return 'UNKNOWN'; return 'FALSE'; }
    function not(a) { return a === 'TRUE' ? 'FALSE' : a === 'FALSE' ? 'TRUE' : 'UNKNOWN'; }
    var root = h('div.widget.w-null');
    function tableFor(name, fn) {
      var t = h('table.truth');
      var hr = h('tr', h('th', name));
      V.forEach(function (b) { hr.appendChild(h('th', b)); });
      t.appendChild(hr);
      V.forEach(function (a) {
        var tr = h('tr', h('th', a));
        V.forEach(function (b) { var r = fn(a, b); tr.appendChild(h('td.tv-' + r.toLowerCase(), r)); });
        t.appendChild(tr);
      });
      return t;
    }
    var nt = h('table.truth', h('tr', h('th', 'A'), h('th', 'NOT A')));
    V.forEach(function (a) { var r = not(a); nt.appendChild(h('tr', h('th', a), h('td.tv-' + r.toLowerCase(), r))); });
    root.appendChild(h('div.truth-row', h('div', h('div.w-cap', 'A AND B'), tableFor('A \\ B', and)), h('div', h('div.w-cap', 'A OR B'), tableFor('A \\ B', or)), h('div', h('div.w-cap', 'NOT'), nt)));
    // интерактив: значение столбца
    var db = mini({ Clients: { cols: 'Name nvarchar(20), Phone varchar(20)', rows: [['Айбек', '+996555111'], ['Мария', null], ['Иван', '+996700222']] } });
    var conds = [
      "Phone = '+996555111'", "Phone <> '+996555111'", 'Phone = NULL', 'Phone IS NULL', 'Phone IS NOT NULL', "NOT (Phone = '+996555111')", "Phone = '+996555111' OR Phone IS NULL"
    ];
    var out = h('div');
    root.appendChild(h('div.w-title', 'Что вернёт WHERE для каждой строки?'));
    root.appendChild(seg(conds, function (c) { draw(c); }));
    root.appendChild(out);
    function draw(c) {
      U.clear(out);
      var rows = db.tables.clients.rows;
      var res = run('SELECT Name, Phone, CASE WHEN ' + c + ' THEN \'TRUE\' WHEN NOT (' + c + ') THEN \'FALSE\' ELSE \'UNKNOWN\' END AS Result FROM Clients', db);
      var rs = res.results[0];
      var t = G.Grid.table(['Name', 'Phone', 'Условие даёт', 'Строка в результате?'], rs.rows.map(function (r) { return [r[0], r[1], r[2], r[2] === 'TRUE' ? 'да' : 'нет'] ; }), null, { rowClass: function (i) { return rs.rows[i][2] === 'TRUE' ? 'hit' : 'miss'; } });
      out.appendChild(sqlBox('SELECT Name, Phone FROM Clients\nWHERE ' + c + ';'));
      out.appendChild(t);
      out.appendChild(h('div.w-note', c === 'Phone = NULL' ? 'Сравнение с NULL через = всегда даёт UNKNOWN — даже для строки, где телефона нет. Поэтому результат пуст. Правильно: IS NULL.' : (/<>|NOT/.test(c) ? 'Обратите внимание на Марию: у неё телефон NULL, условие даёт UNKNOWN, и строка не попадает в результат — ни в «равно», ни в «не равно».' : 'WHERE пропускает только строки, где условие = TRUE.')));
    }
    draw(conds[0]);
    return root;
  };

  /* ---------------- LIKE ---------------- */
  W.likeViz = function () {
    var words = ['Айбек', 'Асель', 'Иван', 'Иванов', 'Абдыкадыров', 'Мария', 'Марат', 'Нурлан', 'Азамат', 'Динара', 'Ольга', 'Ким', 'Ли', 'Б-12', 'aibek@mail.kg', '100%'];
    var db = mini({ W: { cols: 'Value nvarchar(50)', rows: words.map(function (w) { return [w]; }) } });
    var root = h('div.widget.w-like');
    var inp = h('input.inp', { value: 'А%', placeholder: 'Шаблон LIKE' });
    var list = h('div.like-list'), note = h('div.w-note');
    var presets = ['А%', '%ов', '%ар%', '_а%', 'Ив_н%', '[АИ]%', '[^А-Я]%', '___', '%[0-9]%', '%[%]%'];
    root.appendChild(h('div.w-title', 'Введите шаблон или выберите готовый'));
    root.appendChild(h('div.like-row', h('code', "WHERE Value LIKE '"), inp, h('code', "'")));
    var pr = h('div.chips');
    presets.forEach(function (p) { pr.appendChild(h('button.chip', { onclick: function () { inp.value = p; draw(); } }, p)); });
    root.appendChild(pr); root.appendChild(list); root.appendChild(note);
    function draw() {
      U.clear(list);
      var p = inp.value.replace(/'/g, "''");
      var res = run("SELECT Value FROM W WHERE Value LIKE N'" + p + "'", db);
      var hit = {};
      if (!res.error) res.results[0].rows.forEach(function (r) { hit[r[0]] = 1; });
      words.forEach(function (w) { list.appendChild(h('span.like-item' + (hit[w] ? '.hit' : ''), w)); });
      note.textContent = res.error ? res.error.message : ('Совпадений: ' + Object.keys(hit).length + ' из ' + words.length + '. %% — любое количество символов (в т.ч. ноль), _ — ровно один символ, [АИ] — один из перечисленных, [^А-Я] — любой, кроме диапазона. Регистр не важен (как в большинстве баз SQL Server).').replace('%%', '%');
    }
    inp.addEventListener('input', draw);
    draw();
    return root;
  };

  /* ---------------- Множества ---------------- */
  W.setsViz = function () {
    var db = mini({
      Jan: { cols: 'Client nvarchar(20)', rows: [['Айбек'], ['Мария'], ['Иван'], ['Асель'], ['Мария']] },
      Feb: { cols: 'Client nvarchar(20)', rows: [['Мария'], ['Асель'], ['Нурлан'], ['Динара']] }
    });
    var ops = [
      { label: 'UNION', sql: 'SELECT Client FROM Jan\nUNION\nSELECT Client FROM Feb;', zones: 'abc', note: 'Все клиенты обоих месяцев без повторов. UNION удаляет дубли (Мария была дважды в январе).' },
      { label: 'UNION ALL', sql: 'SELECT Client FROM Jan\nUNION ALL\nSELECT Client FROM Feb;', zones: 'abc', note: 'Просто склеивает строки, дубли остаются: 5 + 4 = 9 строк. Быстрее, чем UNION.' },
      { label: 'INTERSECT', sql: 'SELECT Client FROM Jan\nINTERSECT\nSELECT Client FROM Feb;', zones: 'b', note: 'Только те, кто есть в обоих месяцах — «вернувшиеся» клиенты (удержание).' },
      { label: 'Jan EXCEPT Feb', sql: 'SELECT Client FROM Jan\nEXCEPT\nSELECT Client FROM Feb;', zones: 'a', note: 'Были в январе, но не пришли в феврале — «ушедшие» (отток).' },
      { label: 'Feb EXCEPT Jan', sql: 'SELECT Client FROM Feb\nEXCEPT\nSELECT Client FROM Jan;', zones: 'c', note: 'Пришли в феврале впервые — новые клиенты. Порядок запросов в EXCEPT важен!' }
    ];
    var root = h('div.widget.w-sets'), out = h('div');
    root.appendChild(h('div.w-title', 'Январь: Айбек, Мария, Иван, Асель, Мария · Февраль: Мария, Асель, Нурлан, Динара'));
    root.appendChild(seg(ops, function (o) { draw(o); }));
    root.appendChild(out);
    function venn(z) {
      var ns = 'http://www.w3.org/2000/svg';
      var svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 300 150'); svg.setAttribute('class', 'venn');
      var mk = function (tag, at) { var e = document.createElementNS(ns, tag); for (var k in at) e.setAttribute(k, at[k]); svg.appendChild(e); return e; };
      var defs = mk('defs', {});
      var cp = document.createElementNS(ns, 'clipPath'); cp.setAttribute('id', 'vc' + (++vennId)); var cc = document.createElementNS(ns, 'circle'); cc.setAttribute('cx', 175); cc.setAttribute('cy', 75); cc.setAttribute('r', 62); cp.appendChild(cc); defs.appendChild(cp);
      var on = 'var(--primary)', off = 'var(--surface-2)';
      mk('circle', { cx: 125, cy: 75, r: 62, fill: z.indexOf('a') >= 0 ? on : off, 'fill-opacity': 0.55, stroke: 'var(--border-strong)' });
      mk('circle', { cx: 175, cy: 75, r: 62, fill: z.indexOf('c') >= 0 ? on : off, 'fill-opacity': 0.55, stroke: 'var(--border-strong)' });
      mk('circle', { cx: 125, cy: 75, r: 62, fill: z.indexOf('b') >= 0 ? on : off, 'fill-opacity': z.indexOf('b') >= 0 ? 0.9 : (z.indexOf('a') >= 0 || z.indexOf('c') >= 0 ? 0.55 : 0.55), 'clip-path': 'url(#vc' + vennId + ')', stroke: 'none' });
      var t1 = mk('text', { x: 95, y: 80, 'text-anchor': 'middle', class: 'venn-t' }); t1.textContent = 'Январь';
      var t2 = mk('text', { x: 205, y: 80, 'text-anchor': 'middle', class: 'venn-t' }); t2.textContent = 'Февраль';
      return svg;
    }
    var vennId = 0;
    function draw(o) {
      U.clear(out);
      var res = run(o.sql, db);
      out.appendChild(h('div.sets-grid', venn(o.zones), h('div', sqlBox(o.sql), resTable(res))));
      out.appendChild(h('div.w-note', o.note));
    }
    draw(ops[0]);
    return root;
  };

  /* ---------------- Окна и рамки ---------------- */
  W.windowViz = function () {
    var data = [
      [1, 'A', '2026-01', 100], [2, 'A', '2026-02', 300], [3, 'A', '2026-03', 200], [4, 'A', '2026-04', 400],
      [5, 'B', '2026-01', 500], [6, 'B', '2026-02', 100], [7, 'B', '2026-03', 100], [8, 'B', '2026-04', 300]
    ];
    var db = mini({ Sales: { cols: 'ID int, Acc varchar(5), Mon varchar(7), Amount int', rows: data } });
    var fns = [
      { label: 'SUM нарастающий', expr: 'SUM(Amount) OVER ({P}ORDER BY Mon ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)', frame: 'run', note: 'Сумма от первой строки окна до текущей — «снежный ком».' },
      { label: 'SUM всего окна', expr: 'SUM(Amount) OVER ({PX})', frame: 'all', note: 'Без ORDER BY окно — вся секция: каждая строка видит общий итог своей секции.' },
      { label: 'AVG за 3 мес.', expr: 'AVG(Amount) OVER ({P}ORDER BY Mon ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)', frame: 'r3', note: 'Скользящее среднее: текущая строка и две предыдущие. Окно «едет» вниз.' },
      { label: 'ROW_NUMBER', expr: 'ROW_NUMBER() OVER ({P}ORDER BY Amount DESC)', frame: 'none', note: 'Номер строки по убыванию суммы. При равных суммах номера всё равно разные.' },
      { label: 'RANK', expr: 'RANK() OVER ({P}ORDER BY Amount DESC)', frame: 'none', note: 'Ранг: равные суммы получают одинаковое место, следующее место пропускается.' },
      { label: 'LAG', expr: 'LAG(Amount) OVER ({P}ORDER BY Mon)', frame: 'lag', note: 'Значение из предыдущей строки окна. У первой строки предыдущей нет — NULL.' }
    ];
    var root = h('div.widget.w-win');
    var part = h('input', { type: 'checkbox', checked: true });
    var cur = fns[0], sel = 2;
    var out = h('div');
    root.appendChild(h('div.w-title', 'Выберите функцию, затем щёлкните по строке — подсветятся строки, которые она «видит»'));
    root.appendChild(seg(fns, function (o) { cur = o; draw(); }));
    root.appendChild(h('label.w-check', part, ' PARTITION BY Acc (отдельное окно для каждого счёта)'));
    part.addEventListener('change', function () { draw(); });
    root.appendChild(out);
    function frameRows(rows, i) {
      // rows: [{id, acc, mon, amount}] в порядке вывода (по Acc, Mon)
      var p = part.checked;
      var same = rows.filter(function (r) { return !p || r.acc === rows[i].acc; });
      var ordered = same.slice().sort(function (a, b) { return a.mon < b.mon ? -1 : a.mon > b.mon ? 1 : a.id - b.id; });
      var pos = ordered.indexOf(rows[i]);
      var ids = [];
      if (cur.frame === 'all') ids = ordered;
      else if (cur.frame === 'run') ids = ordered.slice(0, pos + 1);
      else if (cur.frame === 'r3') ids = ordered.slice(Math.max(0, pos - 2), pos + 1);
      else if (cur.frame === 'lag') ids = pos > 0 ? [ordered[pos - 1]] : [];
      else ids = same;
      return ids.map(function (r) { return r.id; });
    }
    function draw() {
      U.clear(out);
      var expr = cur.expr.replace('{P}', part.checked ? 'PARTITION BY Acc ' : '').replace('{PX}', part.checked ? 'PARTITION BY Acc' : '');
      var sql = 'SELECT ID, Acc, Mon, Amount,\n       ' + expr + ' AS Result\nFROM Sales\nORDER BY Acc, Mon;';
      var res = run(sql, db);
      if (res.error) { out.appendChild(G.Grid.errorBox(res.error)); return; }
      var rs = res.results[0];
      var rows = rs.raw.map(function (r) { return { id: r[0], acc: r[1], mon: r[2], amount: r[3] }; });
      if (sel >= rows.length) sel = 0;
      var fr = frameRows(rows, sel);
      var t = G.Grid.table(rs.columns, rs.rows, rs.kinds, {
        rowClass: function (i) {
          var r = rows[i];
          if (i === sel) return 'cur';
          if (fr.indexOf(r.id) >= 0) return 'hit';
          if (part.checked && r.acc !== rows[sel].acc) return 'dim';
          return '';
        }
      });
      // щелчок по строке выбирает её; номер берём из data-i — таблицу могли отсортировать или отфильтровать
      t.querySelector('tbody').addEventListener('click', function (e) {
        var tr = e.target.closest ? e.target.closest('tr') : null;
        if (tr && tr.hasAttribute('data-i')) { sel = +tr.getAttribute('data-i'); draw(); }
      });
      t.classList.add('dg-rowpick');
      out.appendChild(sqlBox(sql));
      out.appendChild(t);
      out.appendChild(h('div.w-note', cur.note + (cur.frame === 'none' ? ' Подсвечена секция, внутри которой считается номер.' : '')));
    }
    draw();
    return root;
  };

  /* ---------------- DATEDIFF ---------------- */
  W.dateDiffViz = function () {
    var root = h('div.widget.w-date');
    var a = h('input.inp', { value: '2026-01-31 23:59:59' }), b = h('input.inp', { value: '2026-02-01 00:00:01' });
    var part = h('select.inp', ['year', 'quarter', 'month', 'week', 'day', 'hour', 'minute'].map(function (p) { return h('option', { value: p }, p); }));
    part.value = 'day';
    var out = h('div');
    var presets = [
      ['Через полночь', '2026-01-31 23:59:59', '2026-02-01 00:00:01', 'day'],
      ['Новый год за 2 сек', '2025-12-31 23:59:59', '2026-01-01 00:00:01', 'year'],
      ['Почти год', '2026-01-01', '2026-12-31', 'year'],
      ['31 янв → 1 фев', '2026-01-31', '2026-02-01', 'month'],
      ['Возраст: ДР ещё не был', '1990-12-25', '2026-11-16', 'year']
    ];
    root.appendChild(h('div.w-title', 'DATEDIFF считает пересечённые границы, а не полные периоды'));
    var pr = h('div.chips');
    presets.forEach(function (p) { pr.appendChild(h('button.chip', { onclick: function () { a.value = p[1]; b.value = p[2]; part.value = p[3]; draw(); } }, p[0])); });
    root.appendChild(pr);
    root.appendChild(h('div.date-row', h('code', 'DATEDIFF('), part, h('code', ", '"), a, h('code', "', '"), b, h('code', "')")));
    root.appendChild(out);
    [a, b, part].forEach(function (x) { x.addEventListener('input', draw); x.addEventListener('change', draw); });
    function draw() {
      U.clear(out);
      var sql = "SELECT DATEDIFF(" + part.value + ", '" + a.value.replace(/'/g, '') + "', '" + b.value.replace(/'/g, '') + "') AS Result";
      var res = run(sql, mini({}));
      if (res.error) { out.appendChild(G.Grid.errorBox(res.error)); return; }
      var v = res.results[0].rows[0][0];
      var big = h('div.big-num', v);
      var expl = '';
      var ms = T.parseDateStr(b.value, 'datetime') - T.parseDateStr(a.value, 'datetime');
      var days = (ms / 86400000).toFixed(2);
      expl = 'Реально прошло ' + days + ' сут. А DATEDIFF(' + part.value + ') = ' + v + ': столько раз между датами «перелистнулся» ' + ({ year: 'год', quarter: 'квартал', month: 'месяц', week: 'воскресенье→понедельник (неделя)', day: 'день (полночь)', hour: 'час', minute: 'минута' })[part.value] + '.';
      out.appendChild(h('div.date-res', big, h('div.w-note', expl)));
      if (part.value === 'year') out.appendChild(h('div.w-note.warn', 'Поэтому возраст через DATEDIFF(year, BirthDate, GETDATE()) может быть на 1 больше, если день рождения в этом году ещё не наступил. Правильный способ — в уроке ниже.'));
    }
    draw();
    return root;
  };

  /* ---------------- BETWEEN и время ---------------- */
  W.betweenViz = function () {
    var db = mini({ Tr: { cols: 'ID int, TransDate datetime, Amount int', rows: [[1, '2026-01-01 00:00:00', 100], [2, '2026-01-15 12:30:00', 200], [3, '2026-01-31 00:00:00', 300], [4, '2026-01-31 09:15:00', 400], [5, '2026-01-31 23:59:59', 500], [6, '2026-02-01 00:00:00', 600]] } });
    var variants = [
      { label: "BETWEEN '2026-01-01' AND '2026-01-31'", w: "TransDate BETWEEN '2026-01-01' AND '2026-01-31'", note: "Ловушка! '2026-01-31' — это 31 января 00:00:00. Операции 31-го днём и вечером (ID 4 и 5) потерялись." },
      { label: "YEAR() и MONTH()", w: 'YEAR(TransDate) = 2026 AND MONTH(TransDate) = 1', note: 'Результат верный, но функция над столбцом мешает серверу использовать индекс — на больших таблицах это медленно (подробнее в модуле об оптимизации).' },
      { label: ">= и < (правильно)", w: "TransDate >= '2026-01-01' AND TransDate < '2026-02-01'", note: 'Правильный приём: «от начала периода включительно до начала следующего периода не включительно». Работает и для DATE, и для DATETIME, и быстро.' }
    ];
    var root = h('div.widget'), out = h('div');
    root.appendChild(h('div.w-title', 'Нужны все операции за январь 2026. Какой фильтр правильный?'));
    root.appendChild(seg(variants, function (v) { draw(v); }));
    root.appendChild(out);
    function draw(v) {
      U.clear(out);
      var all = run('SELECT ID, TransDate, Amount FROM Tr', db).results[0];
      var res = run('SELECT ID FROM Tr WHERE ' + v.w, db);
      var ids = {}; res.results[0].raw.forEach(function (r) { ids[r[0]] = 1; });
      var shouldBe = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 };
      out.appendChild(sqlBox('SELECT ID, TransDate, Amount\nFROM Tr\nWHERE ' + v.w + ';'));
      out.appendChild(G.Grid.table(all.columns.concat(['Попала?']), all.rows.map(function (r, i) { return r.concat([ids[all.raw[i][0]] ? 'да' : 'нет']); }), all.kinds, { rowClass: function (i) { var id = all.raw[i][0]; return ids[id] ? (shouldBe[id] ? 'hit' : 'bad') : (shouldBe[id] ? 'bad' : 'miss'); } }));
      out.appendChild(h('div.w-note', v.note));
    }
    draw(variants[0]);
    return root;
  };

  /* ---------------- GROUP BY по шагам ---------------- */
  W.groupViz = function () {
    var rows = [['Бишкек', 'Айбек', 500], ['Ош', 'Мария', 300], ['Бишкек', 'Иван', 200], ['Каракол', 'Асель', 400], ['Ош', 'Нурлан', 100], ['Бишкек', 'Динара', 300]];
    var colors = { 'Бишкек': '#2f7fe6', 'Ош': '#12b886', 'Каракол': '#f59f00' };
    var steps = [
      { t: '1. Исходные строки (после FROM и WHERE)', mode: 'raw' },
      { t: '2. GROUP BY City: у каждой строки определяем «корзину» по городу', mode: 'color' },
      { t: '3. Раскладываем строки по корзинам', mode: 'groups' },
      { t: '4. Каждая корзина сворачивается в одну строку: COUNT(*) и SUM(Amount) считаются внутри неё', mode: 'agg' }
    ];
    var i = 0;
    var root = h('div.widget.w-group'), out = h('div'), title = h('div.w-title');
    var prev = h('button.btn', { onclick: function () { if (i > 0) { i--; draw(); } } }, '← Назад');
    var next = h('button.btn.primary', { onclick: function () { if (i < steps.length - 1) { i++; draw(); } } }, 'Далее →');
    root.appendChild(sqlBox('SELECT City, COUNT(*) AS Cnt, SUM(Amount) AS Total\nFROM Sales\nGROUP BY City;'));
    root.appendChild(title); root.appendChild(out); root.appendChild(h('div.w-nav', prev, next));
    function rowEl(r, color) { return h('div.gv-row', { style: color ? { borderLeftColor: color, background: color + '18' } : {} }, h('span', r[0]), h('span', r[1]), h('span.num', String(r[2]))); }
    function draw() {
      var st = steps[i]; title.textContent = st.t; U.clear(out);
      prev.disabled = i === 0; next.disabled = i === steps.length - 1;
      if (st.mode === 'raw' || st.mode === 'color') {
        var list = h('div.gv-list', h('div.gv-row.head', h('span', 'City'), h('span', 'Name'), h('span', 'Amount')));
        rows.forEach(function (r) { list.appendChild(rowEl(r, st.mode === 'color' ? colors[r[0]] : null)); });
        out.appendChild(list);
      } else {
        var wrap = h('div.gv-groups');
        Object.keys(colors).forEach(function (c) {
          var g = rows.filter(function (r) { return r[0] === c; });
          var box = h('div.gv-box', { style: { borderColor: colors[c] } }, h('div.gv-box-h', { style: { background: colors[c] } }, c));
          if (st.mode === 'groups') g.forEach(function (r) { box.appendChild(rowEl(r, colors[c])); });
          else box.appendChild(h('div.gv-agg', h('div', 'Cnt = ', h('b', String(g.length))), h('div', 'Total = ', h('b', String(g.reduce(function (s, r) { return s + r[2]; }, 0))))));
          wrap.appendChild(box);
        });
        out.appendChild(wrap);
        if (st.mode === 'agg') out.appendChild(h('div.w-note', 'Имя (Name) вывести уже нельзя: в группе «Бишкек» три разных имени — какое из них показать? Поэтому столбец в SELECT должен быть либо в GROUP BY, либо внутри агрегатной функции.'));
      }
    }
    draw();
    return root;
  };

  /* ---------------- CASE ---------------- */
  W.caseViz = function () {
    var root = h('div.widget.w-case');
    var inp = h('input', { type: 'range', min: 0, max: 200000, step: 500, value: 25000 });
    var val = h('b'), out = h('div.case-list');
    var br = [['Amount >= 100000', 'Крупная', 100000], ['Amount >= 10000', 'Средняя', 10000], ['Amount >= 1000', 'Обычная', 1000]];
    root.appendChild(h('div.w-title', 'Двигайте ползунок: CASE проверяет условия сверху вниз и берёт ПЕРВОЕ истинное'));
    root.appendChild(h('div.case-in', 'Amount = ', val, inp));
    root.appendChild(out);
    function draw() {
      var a = +inp.value; val.textContent = a.toLocaleString('ru-RU') + ' ';
      U.clear(out);
      var fired = false;
      out.appendChild(h('div.case-line', h('code', 'CASE')));
      br.forEach(function (b) {
        var t = a >= b[2];
        var cls = fired ? 'skip' : (t ? 'fire' : 'no');
        out.appendChild(h('div.case-line.' + cls, h('code', '  WHEN ' + b[0] + " THEN '" + b[1] + "'"), h('span.case-tag', fired ? 'не проверяется' : (t ? 'TRUE → результат' : 'FALSE'))));
        if (t && !fired) fired = true;
      });
      out.appendChild(h('div.case-line.' + (fired ? 'skip' : 'fire'), h('code', "  ELSE 'Мелкая'"), h('span.case-tag', fired ? 'не нужен' : 'результат')));
      out.appendChild(h('div.case-line', h('code', 'END')));
    }
    inp.addEventListener('input', draw);
    draw();
    return root;
  };

  /* ---------------- Порядок выполнения ---------------- */
  W.execOrder = function () {
    var written = ['SELECT', 'FROM', 'JOIN … ON', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'TOP / OFFSET'];
    var exec = [['FROM', 'JOIN … ON'], ['WHERE'], ['GROUP BY'], ['HAVING'], ['SELECT'], ['ORDER BY'], ['TOP / OFFSET']];
    var notes = ['Берём таблицы и соединяем их', 'Фильтруем строки', 'Собираем группы', 'Фильтруем группы', 'Считаем столбцы и псевдонимы, оконные функции', 'Сортируем (псевдонимы уже есть!)', 'Отрезаем нужное число строк'];
    var root = h('div.widget.w-order');
    var left = h('div.eo-col', h('div.w-cap', 'Как мы ПИШЕМ'));
    written.forEach(function (w) { left.appendChild(h('div.eo-item', w)); });
    var right = h('div.eo-col', h('div.w-cap', 'Как сервер ВЫПОЛНЯЕТ'));
    exec.forEach(function (e, i) { right.appendChild(h('div.eo-item.exec', { style: { animationDelay: (i * 0.15) + 's' } }, h('span.eo-n', String(i + 1)), e.join(' + '), h('div.eo-note', notes[i]))); });
    root.appendChild(h('div.eo-grid', left, right));
    root.appendChild(h('div.w-note', 'Отсюда два главных правила: псевдоним из SELECT нельзя использовать в WHERE/GROUP BY/HAVING (их ещё нет), но можно в ORDER BY. А агрегаты (SUM, COUNT) нельзя писать в WHERE — группы появляются позже.'));
    return root;
  };

  /* ---------------- Excel ↔ SQL ---------------- */
  W.excelMap = function () {
    var rows = [
      ['Файл с листами', 'База данных с таблицами'],
      ['Лист «Клиенты»', 'Таблица Clients'],
      ['Заголовок столбца', 'Столбец (имеет имя и тип данных)'],
      ['Строка листа', 'Строка (запись)'],
      ['Скрыть столбцы', 'SELECT — перечислить нужные столбцы'],
      ['Фильтр', 'WHERE'],
      ['Сортировка', 'ORDER BY'],
      ['Удалить дубликаты', 'DISTINCT'],
      ['Сводная таблица', 'GROUP BY + SUM / COUNT'],
      ['ВПР / XLOOKUP', 'JOIN'],
      ['Формула в ячейке', 'Выражение в SELECT'],
      ['ЕСЛИ()', 'CASE WHEN'],
      ['Пустая ячейка', 'NULL (но это не ноль и не пустая строка!)']
    ];
    var t = G.Grid.table(['В Excel', 'В SQL'], rows, null, { max: 50 });
    t.classList.add('nonum');
    return h('div.widget', t);
  };

  /* ---------------- Индексы: куча, B-дерево, поиск и просмотр ----------------
     opts: { rows: 48, perPage: 4, value: 29, mode: 'seek'|'scan'|'range'|'heap', title, note } — страницы учебные: на них помещается perPage строк */
  W.indexViz = function (opts) {
    var N = Math.min(96, Math.max(12, opts.rows || 48)), P = Math.min(8, Math.max(2, opts.perPage || 4)), F = 4, mode = opts.mode || 'seek', val = opts.value || Math.round(N * 0.6), timer = null, pos = 0, path = [];
    // порядок строк в куче — «как вставляли»: перемешан, но всегда одинаково
    var heap = []; for (var i = 0; i < N; i++) heap.push(1 + (i * 29 + 7) % N); if (new Set(heap).size !== N) { heap = []; for (i = 0; i < N; i++) heap.push(i % 2 ? N - (i - 1) / 2 : i / 2 + 1); }
    function pages(l) { var r = []; for (var k = 0; k < l.length; k += P) r.push(l.slice(k, k + P)); return r; }
    var hp = pages(heap), sorted = heap.slice().sort(function (a, b) { return a - b; }), leaf = pages(sorted), mid = [], root;
    for (i = 0; i < leaf.length; i += F) mid.push({ from: i, keys: leaf.slice(i, i + F).map(function (p) { return p[0]; }) }); root = { keys: mid.map(function (m) { return m.keys[0]; }) };
    var MODES = [{ label: 'Поиск по индексу', k: 'seek' }, { label: 'Диапазон', k: 'range' }, { label: 'Просмотр индекса', k: 'scan' }, { label: 'Таблица-куча', k: 'heap' }];
    var el = h('div.widget.w-index'), stage = h('div.ix-stage'), note = h('div.w-note', { 'aria-live': 'polite' }), cnt = h('div.ix-count'), sql = h('div'), inp = h('input.inp', { type: 'number', min: 1, max: N, value: val, 'aria-label': 'Искомое значение' });
    el.appendChild(h('div.w-title', opts.title || 'Сколько страниц прочитает сервер'));
    el.appendChild(seg(MODES, function (o) { mode = o.k; start(true); }, MODES.map(function (m) { return m.k; }).indexOf(mode)));
    el.appendChild(h('div.ix-bar', h('label', 'Найти id = ', inp), h('button.btn.small.primary', { type: 'button', onclick: function () { start(true); } }, 'Показать'), h('button.btn.small', { type: 'button', onclick: function () { stop(); if (pos < path.length) { pos++; draw(); } } }, 'Шаг'), cnt));
    el.appendChild(sql); el.appendChild(stage); el.appendChild(note);
    inp.addEventListener('change', function () { val = Math.min(N, Math.max(1, Math.round(+inp.value || 1))); inp.value = val; start(true); });
    function stop() { if (timer) clearInterval(timer); timer = null; }
    // список страниц в том порядке, в каком их читает сервер
    function build() {
      if (mode === 'heap') return hp.map(function (p, k) { return { id: 'h' + k, keys: p }; });
      var mi = 0, li = 0; mid.forEach(function (m, k) { if (val >= m.keys[0]) mi = k; }); leaf.forEach(function (p, k) { if (val >= p[0]) li = k; });
      if (mode === 'scan') { mi = 0; li = 0; } var r = [{ id: 'r', keys: root.keys }, { id: 'm' + mi, keys: mid[mi].keys }], to = mode === 'seek' ? li : mode === 'scan' ? leaf.length - 1 : Math.min(leaf.length - 1, leaf.findIndex(function (p) { return p[p.length - 1] >= Math.min(N, val + 2 * P); }));
      for (var k = li; k <= to; k++) r.push({ id: 'l' + k, keys: leaf[k] }); return r;
    }
    function hitKey(k) { return mode === 'range' ? k >= val && k <= Math.min(N, val + 2 * P) : k === val; }
    function start(play) { stop(); path = build(); pos = play ? 1 : path.length; draw(); var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; if (!play || calm) { pos = path.length; draw(); return; } timer = setInterval(function () { if (!document.body.contains(el)) { stop(); return; } pos++; draw(); if (pos >= path.length) stop(); }, path.length > 6 ? 260 : 700); }
    function page(id, keys, lead) {
      var at = path.slice(0, pos).map(function (p) { return p.id; }).indexOf(id), now = at === pos - 1, isLeaf = !lead;
      return h('div.ix-page' + (at >= 0 ? '.read' : '') + (now ? '.now' : ''), { title: (lead ? 'Служебная страница индекса: первые значения страниц ниже' : 'Страница со строками') + (at >= 0 ? '. Прочитана ' + (at + 1) + '-й' : '') }, at >= 0 ? h('span.ix-n', String(at + 1)) : null, keys.map(function (k) { return h('span.ix-key' + (isLeaf && at >= 0 && hitKey(k) ? '.hit' : ''), String(k)); }));
    }
    function draw() {
      U.clear(stage); var total = mode === 'heap' ? hp.length : leaf.length + mid.length + 1, done = pos >= path.length;
      if (mode === 'heap') { stage.appendChild(h('div.ix-cap', 'Куча: строки лежат в порядке вставки')); stage.appendChild(h('div.ix-row.wrap', hp.map(function (p, k) { return page('h' + k, p); }))); }
      else {
        stage.appendChild(h('div.ix-cap', 'Корень')); stage.appendChild(h('div.ix-row', page('r', root.keys, true)));
        stage.appendChild(h('div.ix-cap', 'Промежуточный уровень')); stage.appendChild(h('div.ix-row', mid.map(function (m, k) { return page('m' + k, m.keys, true); })));
        stage.appendChild(h('div.ix-cap', 'Листья: сами строки по порядку id')); stage.appendChild(h('div.ix-row.wrap', leaf.map(function (p, k) { return page('l' + k, p); })));
      }
      U.clear(cnt); cnt.appendChild(h('b', String(Math.min(pos, path.length)))); cnt.appendChild(document.createTextNode(' ' + U.plural(Math.min(pos, path.length), 'страница прочитана', 'страницы прочитаны', 'страниц прочитано') + ' из ' + total));
      U.clear(sql); sql.appendChild(sqlBox(mode === 'range' ? 'SELECT * FROM T WHERE id BETWEEN ' + val + ' AND ' + Math.min(N, val + 2 * P) : 'SELECT * FROM T WHERE id = ' + val + (mode === 'scan' ? '  -- условие, которое мешает поиску: id + 0 = ' + val : '')));
      note.textContent = !done ? (mode === 'heap' ? 'Порядка нет: нужная строка может лежать где угодно, приходится читать страницу за страницей.' : mode === 'scan' ? 'Искать по дереву нельзя, поэтому листья читаются подряд, все до одного.' : pos === 1 ? 'Корень подсказывает, в какую страницу спуститься.' : pos === 2 ? 'Ещё один уровень — и мы на нужном листе.' : 'Дальше страницы читаются подряд, пока значения подходят.')
        : opts.note || { seek: 'Поиск (Index Seek): ' + path.length + ' страницы вместо ' + leaf.length + '. У таблицы в тысячу раз больше дерево станет выше всего на один-два уровня.', range: 'Поиск начала диапазона и чтение подряд: лишних страниц почти нет.', scan: 'Просмотр (Index Scan): прочитаны все листья. Так бывает, когда столбец в условии спрятан внутри функции или вычисления.', heap: 'Просмотр таблицы (Table Scan): прочитаны все страницы. Даже найдя строку, сервер идёт до конца: вдруг есть ещё одна.' }[mode];
    }
    start(false); return el;
  };

  /* ---------------- Два плана рядом ----------------
     opts: { pack: 'bank', setup: 'скрипт для обоих', a: { title, sql, setup }, b: { title, sql, setup }, note } — планируется последняя инструкция каждого скрипта */
  W.planCompare = function (opts) {
    var A = G.App, pack = opts.pack || 'bank', db = opts.db || A.dbFor(pack), xo = opts.db ? {} : A.execOpts(pack), PV = G.PlanView, el = h('div.widget.w-plans');
    function one(q) { var p = T.plan(q.sql, db, { dbs: xo.dbs, now: xo.now, setup: [opts.setup, q.setup].filter(Boolean).join('\nGO\n') || null }), l = p.stmts.filter(function (s) { return s.root; }), s = l[l.length - 1]; return { q: q, s: s, err: p.error || (p.stmts[0] && p.stmts[0].error), t: s ? PV.total(s) : null }; }
    var x = [one(opts.a), one(opts.b)], bad = x.filter(function (y) { return !y.s; })[0]; if (bad) return h('div.widget', G.Grid.errorBox(bad.err || { number: 0, message: 'План не построен.' }));
    var top = Math.max(1, x[0].t.reads, x[1].t.reads), win = x[0].t.reads === x[1].t.reads ? (x[0].t.cost <= x[1].t.cost * 0.98 ? 0 : x[1].t.cost <= x[0].t.cost * 0.98 ? 1 : -1) : x[0].t.reads < x[1].t.reads ? 0 : 1;
    el.appendChild(h('div.w-title', opts.title || 'Два способа — два плана'));
    if (opts.setup) el.appendChild(U.more(['Что создано заранее', 'Скрыть'], function () { return sqlBox(opts.setup); }));
    el.appendChild(h('div.pc-grid', x.map(function (y, i) {
      return h('div.pc-col' + (win === i ? '.win' : ''), h('div.pc-h', h('b', y.q.title || (i ? 'Второй' : 'Первый')), win === i ? h('span.pc-win', 'дешевле') : null), y.q.setup ? sqlBox(y.q.setup) : null, sqlBox(y.q.sql),
        h('div.pc-bar', { title: 'Логические чтения: страницы по 8 КБ' }, h('i', { style: { width: Math.max(2, 100 * y.t.reads / top) + '%' } }), h('span', PV.reads(y.t.reads))), PV.tree(y.s, { compact: true }));
    })));
    var r = Math.max(x[0].t.reads, x[1].t.reads) / Math.max(1, Math.min(x[0].t.reads, x[1].t.reads));
    el.appendChild(h('div.w-note', opts.note || (win < 0 ? 'Планы одинаковы по работе: для сервера это один и тот же запрос.' : 'Чтений меньше ' + (r >= 1.5 ? 'в ' + PV.num(Math.round(r)) + ' ' + U.plural(Math.round(r), 'раз', 'раза', 'раз') : 'ненамного') + ' — «' + (x[win].q.title || 'вариант ' + (win + 1)) + '». Нажмите на оператор, чтобы узнать, что он делает.')));
    return el;
  };

  /* ---------------- Два сеанса: блокировки и уровни изоляции ----------------
     opts: { scenario: 'dirty', scenarios: ['dirty', 'lost'], level: 'READ COMMITTED', rcsi: false, pack: 'bank', setup, custom: { title, text, a, b, order, vary, levels, rcsi } } */
  W.twoSessions = function (opts) {
    var A = G.App, db = opts.db || A.dbFor(opts.pack || 'bank'), all = T.locksScenarios, list = (opts.custom ? [opts.custom] : []).concat((opts.scenarios || (opts.scenario ? [opts.scenario] : opts.custom ? [] : Object.keys(all))).map(function (k) { return all[k]; })), cur = list[0], level = opts.level || null, rcsi = !!opts.rcsi, steps = [], at = 1;
    var el = h('div.widget.w-two'), pick = h('div'), ctl = h('div.ts-ctl'), text = h('div.ts-text'), line = h('div.ts-line', { 'aria-live': 'polite' }), locks = h('div.ts-locks'), nav = h('div.w-nav');
    el.appendChild(h('div.w-title', opts.title || 'Два сеанса работают с одной таблицей'));
    if (list.length > 1) { el.appendChild(pick); pick.appendChild(h('div.chips', list.map(function (s, i) { return h('button.chip' + (i ? '' : '.on'), { type: 'button', onclick: function () { U.qsa('.chip', pick).forEach(function (c, j) { c.classList.toggle('on', j === i); }); cur = s; level = null; rcsi = false; run(); } }, s.title); }))); }
    [text, ctl, line, nav, locks].forEach(function (x) { el.appendChild(x); });
    function run() {
      var lv = level && cur.levels.indexOf(level) >= 0 ? level : level && opts.level === level ? level : cur.levels ? cur.levels[0] : 'READ COMMITTED', v = cur.vary || ''; level = lv; U.clear(ctl); U.clear(text); text.textContent = cur.text || '';
      if (cur.levels && cur.levels.length > 1) ctl.appendChild(h('div', h('div.w-cap', 'Уровень изоляции ' + (v === 'ab' ? 'обоих сеансов' : 'сеанса ' + v.toUpperCase())), seg(cur.levels, function (o) { level = o; run(); }, Math.max(0, cur.levels.indexOf(lv)))));
      if (cur.rcsi && lv === 'READ COMMITTED') { var ch = h('input', { type: 'checkbox', checked: rcsi, onchange: function () { rcsi = ch.checked; run(); } }); ctl.appendChild(h('label.w-check', ch, ' READ_COMMITTED_SNAPSHOT ON — читать последнюю зафиксированную версию')); }
      try { steps = T.locksLab(db, { a: cur.a, b: cur.b, order: cur.order, setup: [opts.setup, cur.setup].filter(Boolean).join('\nGO\n') || null, isolationA: v.indexOf('a') >= 0 ? lv : cur.isolationA, isolationB: v.indexOf('b') >= 0 ? lv : cur.isolationB, rcsi: rcsi && lv === 'READ COMMITTED' || cur.forceRcsi }); } catch (e) { steps = []; U.clear(line); line.appendChild(G.Grid.errorBox(e)); return; }
      at = opts.open ? steps.length : 1; draw();
    }
    var ST = { ok: '', wait: 'ждёт', resumed: 'дождался', error: 'ошибка' }, AN = { dirty: 'грязное чтение', nonrepeatable: 'неповторяемое чтение', phantom: 'фантом', lost: 'потерянное обновление', deadlock: 'взаимоблокировка', conflict: 'конфликт версий' };
    function result(s) { if (s.result && s.result.rows.length && s.result.rows.length <= 5) return h('div.ts-res', s.result.columns.map(function (c, i) { return h('span', c + ' = ', h('b', s.result.rows.map(function (r) { return r[i] === null ? 'NULL' : r[i]; }).join(', '))); })); if (s.result) return h('div.ts-res', 'строк: ' + s.result.rows.length); return null; }
    function draw() {
      U.clear(line); U.clear(nav); U.clear(locks);
      steps.slice(0, at).forEach(function (s, i) {
        var waiting = s.status === 'wait' && !steps.slice(i + 1, at).some(function (x) { return x.who === s.who && (x.status === 'resumed' || x.status === 'error'); });
        line.appendChild(h('div.ts-step.' + s.who + '.st-' + s.status + (i === at - 1 ? '.now' : '') + (waiting ? '.waiting' : ''), h('div.ts-h', h('span.ts-n', String(s.n)), h('b', 'Сеанс ' + s.who.toUpperCase()), ST[s.status] ? h('span.ts-st', ST[s.status]) : null, s.anomaly ? h('span.ts-an', AN[s.anomaly]) : null), sqlBox(s.sql), result(s), s.error ? h('div.ts-err', 'Ошибка ' + s.error.number + ': ' + s.error.message) : null, s.note ? h('div.ts-note', s.note) : null));
      });
      var end = at >= steps.length; if (end && steps.waiting.length) line.appendChild(h('div.w-note.warn', 'Сеанс ' + steps.waiting.map(function (w) { return w.toUpperCase(); }).join(', ') + ' так и ждёт: второй сеанс не завершил транзакцию.'));
      nav.appendChild(h('span.ts-pos', 'Шаг ' + at + ' из ' + steps.length)); nav.appendChild(h('button.btn.small', { type: 'button', disabled: at <= 1, onclick: function () { at = Math.max(1, at - 1); draw(); } }, 'Назад')); nav.appendChild(h('button.btn.small', { type: 'button', disabled: end, onclick: function () { at = steps.length; draw(); } }, 'До конца')); nav.appendChild(h('button.btn.small.primary', { type: 'button', disabled: end, onclick: function () { at++; draw(); } }, 'Следующий шаг'));
      var s = steps[at - 1]; if (!s) return; locks.appendChild(h('div.w-cap', 'Блокировки после шага ' + at));
      if (!s.locks.length) { locks.appendChild(h('p.muted', 'Блокировок нет.')); return; }
      ['a', 'b'].forEach(function (w) { // одинаковые блокировки многих строк показываем одной записью
        var g = {}, ord = []; s.locks.filter(function (l) { return l.who === w; }).forEach(function (l) { var k = [l.state, l.mode, l.type, l.object].join('|'); if (!g[k]) { g[k] = { l: l, keys: [] }; ord.push(g[k]); } if (l.key) g[k].keys.push(l.key); }); if (!ord.length) return;
        locks.appendChild(h('div.ts-lk', h('b', 'Сеанс ' + w.toUpperCase()), ord.map(function (x) { var l = x.l, what = { TABLE: 'таблица', KEY: 'строка', RID: 'строка', RANGE: 'диапазон' }[l.type]; return h('span.ts-lock.' + l.state, { title: l.mode + ' — ' + (T.lockModes[l.mode] || '') + (x.keys.length > 1 ? '. Ключи: ' + x.keys.slice(0, 12).join(', ') + (x.keys.length > 12 ? '…' : '') : '') }, h('b', l.mode), ' ' + (x.keys.length > 1 ? U.plural(x.keys.length, 'строка', 'строки', 'строк') + ' ' + l.object + ': ' + x.keys.length : what + ' ' + l.object + (x.keys[0] ? ' ' + x.keys[0] : '')), h('i', { held: 'держит', wait: 'ждёт', passed: 'взял и снял' }[l.state])); })));
      });
    }
    run(); return el;
  };

  /* ---------------- Секции ----------------
     opts: { bounds: ['2025-07-01', …], right: true, from: '2026-01-01', to: '2026-07-01' } — таблица строится из Transactions учебного банка */
  W.partitionViz = function (opts) {
    var A = G.App, db = opts.db || A.dbFor('bank'), bounds = opts.bounds || ['2025-07-01', '2026-01-01', '2026-07-01'], right = opts.right !== false, el = h('div.widget.w-part'), out = h('div'), q = 0;
    var Q = [{ label: 'Полугодие', w: "d >= '" + (opts.from || '2026-01-01') + "' AND d < '" + (opts.to || '2026-07-01') + "'" }, { label: 'Один день', w: "d = '" + (opts.from || '2026-01-01') + "'" }, { label: 'YEAR(d) = 2026', w: 'YEAR(d) = 2026' }, { label: 'Без условия', w: '' }];
    el.appendChild(h('div.w-title', opts.title || 'Какие секции прочитает запрос')); el.appendChild(h('div.w-cap', 'Куда попадает сама граница')); el.appendChild(seg(['RANGE RIGHT', 'RANGE LEFT'], function (o, i) { right = !i; draw(); }, right ? 0 : 1));
    el.appendChild(h('div.w-cap', 'Условие запроса')); el.appendChild(seg(Q, function (o, i) { q = i; draw(); })); el.appendChild(out);
    function draw() {
      U.clear(out); var setup = 'CREATE PARTITION FUNCTION pfOps (date) AS RANGE ' + (right ? 'RIGHT' : 'LEFT') + ' FOR VALUES (' + bounds.map(function (b) { return "'" + b + "'"; }).join(', ') + ');\nCREATE PARTITION SCHEME psOps AS PARTITION pfOps ALL TO ([PRIMARY]);\nCREATE TABLE Ops (id int NOT NULL, d date NOT NULL, s money NULL, CONSTRAINT PK_Ops PRIMARY KEY (id, d)) ON psOps(d);\nINSERT INTO Ops SELECT TransactionID, CAST(TransDate AS date), Amount FROM Transactions;';
      var c = T.cloneDb(db), r = T.execute(setup, c, { write: true }), sql = 'SELECT SUM(s) FROM Ops' + (Q[q].w ? ' WHERE ' + Q[q].w : ''); if (r.error) { out.appendChild(G.Grid.errorBox(r.error)); return; }
      var t = c.tables.ops, info = T.partitionInfo(c, t), counts = T.partitionCounts(c, t), s = T.plan(sql, c, {}).stmts[0], acc = T.planFind(s.root, function (n) { return n.partitions; })[0], hit = acc ? acc.partitions.list : counts.map(function (_, i) { return i + 1; }), max = Math.max.apply(null, counts);
      out.appendChild(sqlBox(sql)); out.appendChild(h('div.pt-row', counts.map(function (n, i) { var on = hit.indexOf(i + 1) >= 0; return h('div.pt-box' + (on ? '.on' : ''), { title: on ? 'Эта секция читается' : 'Секция пропущена: подходящих строк в ней быть не может' }, h('b', 'Секция ' + (i + 1)), h('span.pt-r', info.range(i + 1).text.split(' и ').map(function (x) { return h('span', 'd ' + x); })), h('span.pt-n', G.PlanView.num(n) + ' строк'), h('i', { style: { height: Math.max(3, 46 * n / max) + 'px' } }), h('em', on ? 'читается' : 'пропущена')); })));
      out.appendChild(h('div.w-note', hit.length === counts.length ? (q === 2 ? 'Функция над столбцом секционирования: сервер не может понять, какие секции нужны, и читает все — ' + G.PlanView.reads(G.PlanView.total(s).reads) + '.' : 'Прочитаны все секции: ' + G.PlanView.reads(G.PlanView.total(s).reads) + '.') : 'Прочитано секций: ' + hit.length + ' из ' + counts.length + ', ' + G.PlanView.reads(G.PlanView.total(s).reads) + '. Остальные сервер отсёк ещё до чтения.'));
      out.appendChild(U.more(['Как создана таблица', 'Скрыть'], function () { return sqlBox(setup); }));
    }
    draw(); return el;
  };

  W.names = ['joinViz', 'nullTruth', 'likeViz', 'setsViz', 'windowViz', 'dateDiffViz', 'betweenViz', 'groupViz', 'caseViz', 'execOrder', 'excelMap', 'indexViz', 'planCompare', 'twoSessions', 'partitionViz'];
  W.render = function (name, opts) {
    if (!W[name]) return h('div.err-box', 'Виджет не найден: ' + name);
    try { return W[name](opts || {}); }
    catch (e) { console.error(e); return h('div.err-box', 'Ошибка виджета: ' + e.message); }
  };
})(window);
