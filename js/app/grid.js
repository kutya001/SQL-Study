/* ============================================================
   Вывод результатов: таблицы, сообщения, ошибки, пошаговый режим
   ============================================================ */
(function (G) {
  'use strict';
  var U = G.U, h = U.h, T = G.TSQL;
  var NUMK = { int: 1, decimal: 1, float: 1, bit: 1 };
  var STAGE_INFO = {
    'FROM': 'Берём строки из таблиц, перечисленных во FROM (и соединяем их, если есть JOIN).',
    'WHERE': 'Оставляем только строки, для которых условие WHERE даёт ИСТИНУ. Ложь и «неизвестно» (NULL) отбрасываются.',
    'GROUP BY': 'Раскладываем оставшиеся строки по группам с одинаковыми значениями. Дальше каждая группа — это одна строка результата.',
    'HAVING': 'Оставляем только группы, для которых условие HAVING истинно.',
    'SELECT': 'Вычисляем столбцы результата: выражения, функции, псевдонимы (AS), оконные функции.',
    'DISTINCT': 'Убираем полностью одинаковые строки.',
    'ORDER BY': 'Сортируем готовый результат. Здесь уже можно использовать псевдонимы из SELECT.',
    'TOP': 'Отрезаем первые N строк.',
    'OFFSET / FETCH': 'Пропускаем OFFSET строк и берём следующие FETCH строк.'
  };
  var G_COLORS = ['#2f7fe6', '#12b886', '#f59f00', '#e8590c', '#15aabf', '#82c91e', '#fa5252', '#0b7285', '#c99a1a', '#64748b'];

  // Таблица результата. Это общий компонент DataGrid (js/app/datagrid.js): фильтры, сортировка,
  // выделение и копирование ячеек, перенос и ширина столбцов. opts: types, raw, rowClass(i), max, grid (свой класс).
  function table(cols, rows, kinds, opts) {
    opts = opts || {};
    var Cls = opts.grid || G.DataGrid.Mini;
    var o = { columns: cols, rows: rows, kinds: kinds || null, types: opts.types || null, raw: opts.raw || null, rowClass: opts.rowClass || null };
    if (opts.max) o.pageSize = Math.min(opts.max, 200);
    if (opts.status !== undefined) o.status = opts.status;
    return new Cls(o).el;
  }

  function errorBox(e) {
    var head = e.stop ? 'Остановлено учебным движком' : 'Сообщение ' + e.number + ', уровень ' + (e.level || 16) + ', состояние 1' + (e.line ? ', строка ' + e.line : '');   // e.stop — предел движка, номера у него нет
    var box = h('div.err-box', h('div.err-head', head), h('div.err-msg', e.message));
    var hint = T.explain(e);
    if (hint) box.appendChild(h('div.err-hint', h('b', 'Что это значит: '), hint));
    // статья справочника об этой ошибке, если она есть
    var doc = G.DOCS && G.DOCS.get('err-' + e.number);
    if (doc && location.hash !== '#/docs/' + doc.id) box.appendChild(h('a.err-doc', { href: '#/docs/' + doc.id, title: 'Статья справочника: причины и что делать' }, G.Icon('book', 15), 'Подробно об ошибке ' + e.number));
    return box;
  }
  // Все ошибки запуска: при нескольких пакетах (GO) следующие выполняются дальше, поэтому ошибок может быть несколько
  function errorsOf(res) { return res.errors && res.errors.length ? res.errors : res.error ? [res.error] : []; }

  function traceView(trace) {
    var box = h('div.trace');
    if (!trace || !trace.length) { box.appendChild(h('p.muted', 'Пошаговый режим доступен для одиночного SELECT.')); return box; }
    var chips = h('div.trace-chips'), body = h('div.trace-body');
    box.appendChild(h('p.trace-intro', 'Так SQL Server на самом деле обрабатывает ваш запрос — по шагам, не в том порядке, в каком он написан. Нажимайте на шаги:'));
    box.appendChild(chips); box.appendChild(body);
    function show(i) {
      U.qsa('.trace-chip', chips).forEach(function (c, j) { c.classList.toggle('active', i === j); });
      U.clear(body);
      var st = trace[i];
      body.appendChild(h('div.trace-desc', h('b', (i + 1) + '. ' + st.stage + ' — '), STAGE_INFO[st.stage] || ''));
      var info = 'Строк после шага: ' + st.total + (st.removed ? ' (отброшено: ' + st.removed + ')' : '');
      if (st.stage === 'GROUP BY') info = 'Групп получилось: ' + st.total;
      body.appendChild(h('div.trace-count', info));
      if (st.stage === 'GROUP BY' && st.groups) {
        var gl = h('div.trace-groups');
        st.groups.forEach(function (g, gi) {
          var col = G_COLORS[gi % G_COLORS.length];
          var card = h('details.tg', { style: { borderLeftColor: col } },
            h('summary', h('span.tg-key', { style: { background: col } }, g.key.join(' · ') || '(вся таблица)'), ' — строк: ' + g.n),
            table(st.srcCols, g.rows, null, { max: 30 }));
          gl.appendChild(card);
        });
        body.appendChild(gl);
        body.appendChild(h('p.muted', 'Раскройте группу, чтобы увидеть, какие строки в неё попали.'));
        body.appendChild(table(st.cols, st.rows, null, { max: 200 }));
      } else {
        body.appendChild(table(st.cols, st.rows, null, { max: 200 }));
        if (st.total > st.rows.length) body.appendChild(h('div.grid-more', 'Показаны первые ' + st.rows.length + ' строк.'));
      }
    }
    trace.forEach(function (st, i) {
      chips.appendChild(h('button.trace-chip', { onclick: function () { show(i); } }, h('span.tc-n', String(i + 1)), st.stage, h('span.tc-c', String(st.total))));
      if (i < trace.length - 1) chips.appendChild(h('span.trace-arrow', '→'));
    });
    show(0);
    return box;
  }

  // Полный вывод запуска: вкладки Результаты / Что изменилось / Сообщения / Пошагово.
  // res.diff (T.dbDiff) — список изменений базы: вкладка появляется, если скрипт менял данные или таблицы
  function renderRun(container, res, opts) {
    opts = opts || {};
    U.clear(container);
    var tabs = h('div.res-tabs'), panes = h('div.res-panes'), errs = errorsOf(res), diff = res.diff && G.DbDiff ? res.diff : null, traceTab = -1;
    var bar = h('div.res-bar', tabs); container.appendChild(bar); container.appendChild(panes);
    var list = [];
    function addTab(name, el, badge, tip) {
      var idx = list.length;
      var b = h('button.res-tab', { title: tip || '', onclick: function () { select(idx); } }, name, badge ? h('span.badge', badge) : null);
      tabs.appendChild(b); list.push({ b: b, el: el }); panes.appendChild(el);
    }
    function select(i) { list.forEach(function (t, j) { t.b.classList.toggle('active', i === j); t.el.style.display = i === j ? '' : 'none'; if (i === j && t.el.onshow) t.el.onshow(); }); }
    var resPane = h('div.res-pane');
    // таблицы и ошибки — в том порядке, в каком их выдал сервер (res.log)
    var log = res.log || res.messages.map(function (m) { return { msg: m }; }).concat(res.results.map(function (_, i) { return { result: i }; }), errs.map(function (e) { return { error: e }; })), nErr = 0;
    log.forEach(function (x) {
      if (x.error) { nErr++; if (errs.length > 1) resPane.appendChild(h('div.rs-title', 'Ошибка ' + nErr + ' из ' + errs.length)); resPane.appendChild(errorBox(x.error)); }
      if (x.result === undefined) return;
      var rs = res.results[x.result];
      if (res.results.length > 1) resPane.appendChild(h('div.rs-title', 'Результат ' + (x.result + 1)));
      resPane.appendChild(table(rs.columns, rs.rows, rs.kinds, { types: rs.types, raw: rs.raw, grid: G.DataGrid.Result }));
    });
    if (!res.results.length && !errs.length) resPane.appendChild(h('div.grid-empty', diff && diff.length ? 'Команды выполнены, таблицы результата у них нет. Что стало с базой — на вкладке «Что изменилось».' : 'Запрос не вернул таблицу. Смотрите вкладку «Сообщения».'));
    addTab('Результаты', resPane, res.results.length ? String(res.results[res.results.length - 1].rows.length) : null, 'Таблица результата; число — сколько строк вернул запрос');
    var changed = -1;
    if (diff && (diff.length || (res.changed && !errs.length))) { changed = list.length; addTab('Что изменилось', G.DbDiff.view(diff), G.DbDiff.count(diff), 'Что стало с базой после скрипта: строки, таблицы и другие объекты'); }
    var msg = h('div.res-pane.msgs');
    log.forEach(function (x) { if (x.error) msg.appendChild(errorBox(x.error)); else if (x.msg !== undefined) msg.appendChild(h('div.msg-line', x.msg)); });
    msg.appendChild(h('div.muted', 'Время выполнения: ' + res.timeMs + ' мс'));
    addTab('Сообщения', msg, null, 'Сообщения сервера: число строк, время выполнения, текст ошибки');
    // «Показать в движении» — анимация этого же запроса (js/app/live.js)
    if (opts.live && G.Live && !errs.length && res.results.length && !res.changed && G.Live.ok(opts.live.sql)) bar.appendChild(G.Live.button(opts.live.sql, opts.live.pack, opts.live));
    if (opts.trace && (res.trace || !res.changed)) { traceTab = list.length; addTab('Пошагово', traceView(res.trace), null, 'Как сервер выполнял запрос: FROM → WHERE → GROUP BY → SELECT → ORDER BY'); }
    // план запроса (js/app/planview.js) считается, когда вкладку откроют; в экзамене opts пустой — вкладки нет
    if ((opts.live || opts.trace) && res.plan && G.PlanView && !(errs.length && !res.results.length && !res.changed)) { addTab('План запроса', G.PlanView.pane(res), null, 'Как сервер читал таблицы: операторы плана, стоимость, логические чтения и совет об индексе'); list[list.length - 1].b.setAttribute('data-guide', 'plan'); }
    // скрипт ничего не вывел, но изменил базу — сразу показываем изменения
    select(opts.showTrace && traceTab >= 0 ? traceTab : changed >= 0 && !res.results.length && !errs.length && diff.length ? changed : 0);
    return { select: select };
  }

  G.Grid = { table: table, errorBox: errorBox, errors: errorsOf, traceView: traceView, renderRun: renderRun };
})(window);
