/* Вкладка «План запроса» (глобальный объект PlanView): дерево операторов, стоимость, чтения, предупреждения, совет об индексе.
   Сам план строит движок (js/engine/tsql-plan.js); здесь только показ.

     PlanView.pane(res)        — содержимое вкладки результата; план считается при первом показе (res.plan())
     PlanView.view(plan, opts) — план целиком: переключатель инструкций, итоги, дерево. opts.pane — вкладка (кнопка «Вставить»)
     PlanView.tree(stmt, opts) — одно дерево. opts: { compact, onPick(узел) }
     PlanView.total(stmt)      — { reads, rows, cost } для сравнения
   Дерево растёт вправо, как в SSMS: слева итог, строки приходят справа. Не помещается (телефон, узкая колонка) — растёт вниз. */
(function (G) {
  'use strict';
  var U = G.U, h = U.h, T = G.TSQL, PV = G.PlanView = {};
  var ICON = { seek: 'search', scan: 'list', lookup: 'key', join: 'link', sort: 'filter', agg: 'layers', change: 'edit', spool: 'database', other: 'code' };
  function group(n) {
    if (/Lookup/.test(n.op)) return 'lookup'; if (/Seek/.test(n.op)) return 'seek'; if (/Scan$/.test(n.op) && n.op !== 'Constant Scan' || n.op === 'System View') return 'scan';
    if (/Nested Loops|Merge Join/.test(n.op) || (n.op === 'Hash Match' && /Join/.test(n.logical))) return 'join'; if (/Sort/.test(n.op)) return 'sort'; if (/Aggregate|Hash Match|Segment|Sequence|Window/.test(n.op)) return 'agg';
    if (/Insert|Update|Delete|Merge/.test(n.op)) return 'change'; if (/Spool/.test(n.op)) return 'spool'; return 'other';
  }
  function num(v) { return Number(v).toLocaleString('ru-RU', { maximumFractionDigits: v < 10 ? 2 : 0 }); }
  function rowsWord(n) { return num(n) + ' ' + U.plural(Math.round(n), 'строка', 'строки', 'строк'); }
  function readsWord(n) { return num(n) + ' ' + U.plural(n, 'чтение', 'чтения', 'чтений'); }
  PV.reads = readsWord; PV.num = num;
  function costText(c) { return c < 0.001 ? '< 0,001' : Number(c).toLocaleString('ru-RU', { maximumSignificantDigits: 3 }); }
  PV.total = function (s) { var r = 0; if (s.root) T.planFind(s.root, function (n) { r += n.reads + (n.work ? n.work.reads : 0); return false; }); return { reads: r, rows: s.root ? s.root.rows : 0, cost: s.totalCost }; };
  function help(op) { return T.planHelp[op] || { title: op, text: '', tip: '' }; }

  /* ---------------- Карточка оператора ---------------- */
  function card(n, pick) {
    var g = group(n), w = n.warnings.length, off = n.leaf && Math.max(n.estRows, n.rows) >= 20 && (n.estRows / Math.max(1, n.rows) >= 3 || n.rows / n.estRows >= 3), H = help(n.op);
    var b = h('button.pv-card.pv-' + g, { type: 'button', title: H.title + '. Нажмите, чтобы узнать подробнее', onclick: function () { pick(n, b); } },
      h('span.pv-top', h('span.pv-ic', G.Icon ? G.Icon(ICON[g], 16) : ''), h('span.pv-op', n.op), w ? h('span.pv-warn', { 'aria-label': 'Предупреждений: ' + w }, '!') : null),
      h('span.pv-ru', H.title + (n.logical !== n.op && T.planLogical[n.logical] && !/Aggregate/.test(n.op) ? ' · ' + T.planLogical[n.logical] : '')),
      n.object ? h('span.pv-obj', n.object + (n.index ? ' · ' + n.index : '')) : null,
      h('span.pv-cost', { title: 'Доля в оценке стоимости запроса' }, h('i', { style: { width: Math.max(2, Math.min(100, n.pct)) + '%' } }), h('b', n.pct + ' %')),
      h('span.pv-nums', h('span' + (off ? '.off' : ''), rowsWord(n.rows)), n.reads ? h('span.pv-rd', readsWord(n.reads)) : null, n.execs > 1 ? h('span', '× ' + num(n.execs)) : null));
    return b;
  }
  function pipe(n) { return Math.max(2, Math.min(9, 2 + Math.round(Math.log(n.rows + 1) / Math.LN10 * 1.8))); }   // чем больше строк, тем толще линия
  function branch(n, pick, cards) {
    var c = card(n, pick), el = h('div.pv-node', c); cards.push({ n: n, el: c });
    if (n.children.length) el.appendChild(h('div.pv-kids', n.children.map(function (k) { return h('div.pv-kid', h('span.pv-line', { title: rowsWord(k.rows), 'aria-hidden': 'true' }), branch(k, pick, cards)); })));
    return el;
  }
  function setWidths(n, el) { // толщина линий: стиль с переменной U.h не ставит
    var kids = el.querySelector(':scope > .pv-kids'); if (!kids) return; Array.prototype.forEach.call(kids.children, function (k, i) { k.style.setProperty('--pv-w', pipe(n.children[i]) + 'px'); setWidths(n.children[i], k.querySelector(':scope > .pv-node')); });
  }

  /* ---------------- Подробности оператора ---------------- */
  function kv(l) { return h('dl.pv-kv', l.filter(function (x) { return x[1] !== '' && x[1] !== null && x[1] !== undefined; }).map(function (x) { return [h('dt', x[0]), h('dd' + (x[2] ? '.' + x[2] : ''), x[1])]; })); }
  PV.details = function (n) {
    var H = help(n.op), p = n.partitions;
    return h('div.pv-det', h('div.pv-det-h', h('b', n.op), ' — ' + H.title.charAt(0).toLowerCase() + H.title.slice(1)), h('p', H.text), H.tip ? h('p.pv-tip', H.tip) : null,
      n.warnings.map(function (w) { return h('div.pv-w', h('span.pv-warn', '!'), h('span', w.text)); }),
      kv([
        ['Объект', n.object ? n.object + (n.index ? ', индекс ' + n.index : '') : ''], ['Поиск', n.seek, 'code'], ['Условие', n.predicate, 'code'], ['Что делает', n.detail], ['Секции', p ? 'прочитано ' + p.count + ' из ' + p.total + ' (номера: ' + (p.list.join(', ') || 'ни одной') + ')' : ''],
        ['Строк на выходе', num(n.rows) + (n.estRows ? ' (ожидалось ' + num(n.estRows) + ')' : '')], ['Прочитано строк', n.rowsRead === null ? '' : num(n.rowsRead)], ['Запусков', n.execs > 1 ? num(n.execs) : ''], ['Логических чтений', n.reads ? num(n.reads) : ''], ['Временная таблица', n.work ? readsWord(n.work.reads) + ' в tempdb' : ''],
        ['Стоимость', n.pct + ' % (' + costText(n.cost) + ')'], ['Столбцы', n.output && n.output.length ? n.output.join(', ') : ''], ['Заодно изменены индексы', n.maintains && n.maintains.length ? n.maintains.join(', ') : '']
      ]));
  };

  /* ---------------- Дерево и итоги ---------------- */
  PV.tree = function (s, o) {
    o = o || {}; var cards = [], det = h('div.pv-info'), cur = null;
    function pick(n, b) { cards.forEach(function (c) { c.el.classList.toggle('on', c.el === b && cur !== n); c.el.setAttribute('aria-pressed', c.el === b && cur !== n ? 'true' : 'false'); }); U.clear(det); cur = cur === n ? null : n; if (cur) { det.appendChild(PV.details(n)); if (o.onPick) o.onPick(n); } }
    var root = branch(s.root, pick, cards), box = h('div.pv-tree' + (o.compact ? '.compact' : ''), h('div.pv-start', h('span', s.kind || 'SELECT')), root); setWidths(s.root, root);
    var wrap = h('div.pv-wrap', h('div.pv-scroll', { tabindex: 0, role: 'group', 'aria-label': 'Дерево плана' }, box), det);
    // не помещается по ширине — дерево сверху вниз
    var need = 86 + depth(s.root) * 246; function fit() { if (wrap.clientWidth) wrap.classList.toggle('vert', need > wrap.clientWidth); }
    if (window.ResizeObserver) new ResizeObserver(fit).observe(wrap); else setTimeout(fit, 0); return wrap;
  };
  function depth(n) { return 1 + n.children.reduce(function (m, c) { return Math.max(m, depth(c)); }, 0); }
  function summary(s) {
    var t = PV.total(s), w = T.planFind(s.root, function (n) { return n.warnings.length; }).length;
    return h('div.pv-sum', stat(num(t.reads), U.plural(t.reads, 'логическое чтение', 'логических чтения', 'логических чтений'), 'Сколько страниц по 8 КБ прочитано из памяти. Главная мера работы запроса'), stat(costText(t.cost), 'оценка стоимости', 'Условные единицы оптимизатора: по ним он сравнивает варианты плана'), stat(num(t.rows), U.plural(t.rows, 'строка', 'строки', 'строк') + ' в итоге'), w ? stat(String(w), U.plural(w, 'предупреждение', 'предупреждения', 'предупреждений'), 'Нажмите на оператор со знаком «!»', 'warn') : null);
  }
  function stat(v, name, tip, cls) { return h('div.pv-stat' + (cls ? '.' + cls : ''), { title: tip || '' }, h('b', v), h('span', name)); }
  function code(sql) { var p = h('pre.code'); p.innerHTML = G.highlightSQL(sql); return p; }
  PV.code = code;

  // Редактор, к которому относится вкладка: ближайший перед ней
  function editorFor(el) { var all = U.qsa('.ed-ta'), r = null; all.forEach(function (t) { if (el.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_PRECEDING) r = t; }); return r || all[0] || null; }
  function insert(el, sql) {
    var ta = editorFor(el); if (!ta) { U.copy(sql); return; }
    ta.value = sql + '\n\n' + ta.value; ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); ta.scrollIntoView({ block: 'center', behavior: 'smooth' }); U.toast('Команда добавлена в начало скрипта. Выполните его и сравните план', 'ok');
  }
  function less(k) { return k < 5 ? (Math.round(k * 10) / 10).toLocaleString('ru-RU') + ' раза' : num(Math.round(k)) + ' ' + U.plural(Math.round(k), 'раз', 'раза', 'раз'); }
  function advice(s, i, o) {
    if (!s.missingIndex) return null;
    var out = h('div.pv-after'), box = h('div.pv-miss', h('div.pv-miss-h', G.Icon ? G.Icon('bulb', 18) : null, h('b', 'Не хватает индекса'), h('span', 'план стал бы дешевле примерно на ' + s.missingImpact + ' %')), code(s.missingIndex),
      h('div.row-btns.small-gap',
        o.again ? h('button.btn.small', { type: 'button', title: 'Построить план так, будто этот индекс уже есть. База не меняется', onclick: function () {
          var p = o.again(s.missingIndex), n = p.stmts[i]; U.clear(out); if (!n || !n.root) { out.appendChild(h('p.muted', 'Не получилось построить план с индексом.')); return; }
          var a = PV.total(s), b = PV.total(n); out.appendChild(h('div.pv-cmp', h('span', 'Было ', h('b', readsWord(a.reads))), h('span', 'с индексом ', h('b', readsWord(b.reads))), a.reads > b.reads && b.reads ? h('span.good', 'в ' + less(a.reads / b.reads) + ' меньше') : null)); out.appendChild(PV.tree(n));
        } }, 'Проверить') : null,
        o.write ? h('button.btn.small.primary', { type: 'button', title: 'Добавить CREATE INDEX в начало скрипта', onclick: function () { insert(box, s.missingIndex); } }, 'Вставить') : h('button.btn.small', { type: 'button', onclick: function () { U.copy(s.missingIndex); } }, 'Скопировать')),
      out);
    return box;
  }
  PV.view = function (plan, o) {
    o = o || {}; var list = plan.stmts.filter(function (s) { return s.root || s.error; }), box = h('div.pv'), body = h('div');
    if (!list.length) { box.appendChild(h('p.muted', plan.error ? 'План не построен: ' + plan.error.message : 'Для этих команд плана нет. Он строится для SELECT, INSERT, UPDATE, DELETE и MERGE.')); return box; }
    function show(i) {
      var s = list[i], idx = plan.stmts.indexOf(s); U.clear(body); U.qsa('.pv-pick .chip', box).forEach(function (c, j) { c.classList.toggle('on', i === j); });
      if (s.error) { body.appendChild(G.Grid.errorBox(s.error)); return; }
      if (list.length > 1) body.appendChild(code(s.sql)); body.appendChild(summary(s)); body.appendChild(PV.tree(s));
      body.appendChild(h('p.muted.pv-hint', 'Строки идут по стрелкам: от таблиц к результату. Проценты — оценка сервера, строки и чтения — подсчитаны по таблицам учебной базы. Нажмите на оператор, чтобы узнать, что он делает.'));
      var a = advice(s, idx, o); if (a) body.appendChild(a);
    }
    if (list.length > 1) box.appendChild(h('div.chips.pv-pick', list.map(function (s, i) { return h('button.chip', { type: 'button', title: s.sql.slice(0, 200), onclick: function () { show(i); } }, (i + 1) + '. ' + s.kind + (s.root && s.root.object ? ' ' + s.root.object : '')); })));
    box.appendChild(body); show(0); return box;
  };
  // Вкладка результата. Считается, только когда её открыли
  PV.pane = function (res) {
    var el = h('div.res-pane.pv-pane'), done = false;
    el.onshow = function () {
      if (done) return; done = true; var p; try { p = res.plan(); } catch (e) { console.error(e); el.appendChild(h('p.muted', 'План построить не удалось.')); return; }
      el.appendChild(PV.view(p, { write: res.canWrite, again: function (setup) { return res.plan(setup); } }));
    };
    return el;
  };
})(window);
