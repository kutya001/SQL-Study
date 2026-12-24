/* Справочник: страницы #/docs (разделы, поиск, список статей), #/docs/<id> (статья) и #/cheat (шпаргалка).
   Статьи — content/docs/*.js (объект DOCS), шпаргалка — content/cheatsheet.js. */
(function (G) {
  'use strict';
  var U = G.U, h = U.h, I = G.Icon, A = G.App, C = G.COURSE, D = G.DOCS || { list: [], cats: [], get: function () { return null; }, inCat: function () { return []; }, find: function () { return []; }, cat: function () { return null; } }, Docs = G.Docs = {};
  var st = { q: '', cat: '', role: '' };   // отбор на странице справочника — помнится, пока курс открыт
  function pl(n, a, b, c) { return n + ' ' + U.plural(n, a, b, c); }
  function code(sql) { var p = h('pre.code'); p.innerHTML = G.highlightSQL(sql); return p; }
  // Образец команды: [необязательная часть] в квадратных скобках — это не имя в скобках, поэтому слова внутри тоже подсвечиваем
  function syntax(s) {
    var p = h('pre.code');
    p.innerHTML = G.highlightSQL(s.replace(/\[/g, '\u0001').replace(/\]/g, '\u0002')).replace(/\u0001/g, '<span class="doc-opt">[</span>').replace(/\u0002/g, '<span class="doc-opt">]</span>');
    return p;
  }
  function copyBtn(text) {
    return h('button.btn.small.ghost', { type: 'button', title: 'Скопировать — вставьте в песочницу или SSMS', onclick: function () { U.copy(text).then(function (ok) { if (ok) U.toast('Скопировано', 'ok', 1200); else U.toast('Не удалось скопировать — выделите текст примера и нажмите Ctrl+C', 'warn', 4500); }); } }, 'Копировать');
  }
  // Переключатель «Статьи / Шпаргалка» — на обеих страницах справочника
  function tabs(cur) {
    return h('div.docs-tabs', { 'data-guide': 'docs-tabs', role: 'navigation', 'aria-label': 'Справочник' }, [['docs', '#/docs', 'book', 'Статьи'], ['cheat', '#/cheat', 'list', 'Шпаргалка']].map(function (x) {
      return h('a.chip' + (x[0] === cur ? '.on' : ''), { href: x[1], 'aria-current': x[0] === cur ? 'page' : null }, I(x[2], 15), x[3]);
    }));
  }
  function row(d, showCat) {
    var c = D.cat(d.cat);
    return h('a.doc-row', { href: '#/docs/' + d.id }, h('b' + (/[а-яё]/i.test(d.title) ? '' : '.mono'), d.title), h('span', d.short), showCat && c ? h('small', c.title) : null);
  }

  /* ================= Список ================= */
  A.route(/^#\/docs$/, function (view) {
    var page = h('div.page.docs'); view.appendChild(page);
    var roles = C.tracks.filter(function (t) { return t.exam; }), body = h('div'), cats = h('div.doc-cats', { 'data-guide': 'docs-cats' });
    page.appendChild(h('div.card-head', h('h1', 'Справочник'), tabs('docs')));
    page.appendChild(h('p.muted.page-sub', 'Команды, функции, типы, служебные представления и ошибки Microsoft SQL Server: ' + pl(D.list.length, 'статья', 'статьи', 'статей') + '. Примеры выполняются прямо на странице.'));
    var inp = h('input.inp.docs-inp', { type: 'search', placeholder: 'Команда, функция, номер ошибки или своими словами', 'aria-label': 'Поиск по справочнику', autocomplete: 'off', spellcheck: 'false', value: st.q });
    inp.addEventListener('input', U.debounce(function () { st.q = inp.value; draw(); }, 120));
    inp.addEventListener('keydown', function (e) { if (e.key !== 'Enter') return; var a = U.qs('.doc-row', body); if (a && st.q.trim()) location.hash = a.getAttribute('href'); });
    page.appendChild(h('div.docs-find', { 'data-guide': 'docs-search' }, I('search', 18), inp));
    var seg = h('div.chips.docs-roles', { 'data-guide': 'docs-roles', role: 'group', 'aria-label': 'Для кого' });
    page.appendChild(seg); page.appendChild(cats); page.appendChild(body);
    draw();
    function pick(id) { st.cat = st.cat === id ? '' : id; draw(); window.scrollTo(0, 0); }
    function forRole(c) { return !st.role || (c.roles || []).indexOf(st.role) >= 0; }
    function draw() {
      var q = st.q.trim(), found = q ? D.find(q) : null, list = D.cats.filter(function (c) { return forRole(c) && D.inCat(c.id).length; });
      if (st.cat && !list.some(function (c) { return c.id === st.cat; })) st.cat = '';
      U.clear(seg); U.clear(cats); U.clear(body);
      [{ id: '', title: 'Всё' }].concat(roles).forEach(function (t) { seg.appendChild(h('button.chip' + (st.role === t.id ? '.on' : ''), { type: 'button', 'aria-pressed': String(st.role === t.id), title: t.id ? 'Разделы, которые нужны в первую очередь: ' + t.title.toLowerCase() : 'Все разделы', onclick: function () { st.role = t.id; draw(); } }, t.icon ? I(t.icon, 15) : null, t.id === 'dev' ? 'Разработчик' : t.title)); });
      if (st.cat) seg.appendChild(h('button.chip.cmd-reset', { type: 'button', title: 'Показать все разделы', onclick: function () { pick(st.cat); } }, I('x', 14), D.cat(st.cat).title));
      if (found) {
        found = found.filter(function (d) { var c = D.cat(d.cat); return (!st.cat || d.cat === st.cat) && (!c || forRole(c)); });
        if (!found.length) { body.appendChild(h('div.card.pad', h('b', 'Ничего не нашлось'), h('p.muted', 'Попробуйте другое слово или его часть' + (st.role || st.cat ? ', уберите отбор' : '') + '. Поиск по урокам и задачам — ', h('button.ver-link', { type: 'button', onclick: function () { G.Study.search(); } }, 'в общем поиске'), '.'))); return; }
        body.appendChild(h('div.doc-list', found.slice(0, 60).map(function (d) { return row(d, true); })));
        if (found.length > 60) body.appendChild(h('p.muted.small', 'Показаны первые 60 из ' + found.length + '. Уточните запрос.'));
        return;
      }
      if (st.cat) {
        var c = D.cat(st.cat);
        body.appendChild(h('div.part-h', h('h2', c.title), h('span.muted.small', c.short)));
        body.appendChild(h('div.doc-list', D.inCat(c.id).map(function (d) { return row(d); })));
        return;
      }
      list.forEach(function (c) { cats.appendChild(h('button.doc-cat', { type: 'button', onclick: function () { pick(c.id); } }, h('span.g-tic', I(c.icon, 20)), h('span.g-tt', h('b', c.title), h('small', c.short)), h('span.chip-n', String(D.inCat(c.id).length)))); });
      if (!list.length) body.appendChild(h('p.muted', 'Здесь пока пусто.'));
    }
  });

  /* ================= Статья ================= */
  A.route(/^#\/docs\/([\w-]+)$/, function (view, id) {
    var d = D.get(id); if (!d) { U.toast('Такой статьи в справочнике нет', 'warn'); A.go('#/docs'); return; }
    var c = D.cat(d.cat), page = h('div.page.docs.doc'), isErr = d.cat === 'errors', les = d.lesson && lessonOf(d.lesson); view.appendChild(page);
    page.appendChild(h('div.crumbs', h('a', { href: '#/docs' }, 'Справочник'), ' › ', c ? h('a', { href: '#/docs', onclick: function () { st.cat = c.id; st.q = ''; st.role = ''; } }, c.title) : null));
    page.appendChild(h('h1' + (/[а-яё]/i.test(d.title) ? '' : '.mono'), d.title));
    page.appendChild(h('p.doc-lead', d.short));
    if (d.since || (d.aka || []).length) page.appendChild(h('div.doc-meta', d.since ? h('span.tag', 'с версии SQL Server ' + d.since) : null, (d.aka || []).map(function (a) { return h('span.tag', a); })));
    if (d.syntax) page.appendChild(h('section.card.pad', { 'data-guide': 'doc-syntax' }, h('div.ci-h', h('h3', isErr ? 'Как выглядит сообщение' : 'Как пишется'), isErr ? null : copyBtn(d.syntax)), isErr ? h('pre.code.doc-msg', d.syntax) : syntax(d.syntax),
      (d.params || []).length ? h('table.doc-params', d.params.map(function (p) { return h('tr', h('th', isErr ? p[0] : h('code', p[0])), h('td', { html: p[1] })); })) : null));
    if (d.body) page.appendChild(h('section.card.pad', A.richHtml(d.body)));
    (d.examples || []).forEach(function (e, i) {
      var box = h('section.card.pad.doc-ex', i ? {} : { 'data-guide': 'doc-example' }, h('div.ci-h', h('h3', e.h || 'Пример'), e.noRun ? copyBtn(e.sql) : null));
      if (e.noRun) { box.appendChild(code(e.sql)); box.appendChild(h('p.muted.small', 'Только для чтения: в учебном движке эта команда не выполняется.')); if (e.note) box.appendChild(A.richHtml('<p>' + e.note + '</p>')); }
      else {
        if (e.setup) box.appendChild(U.more(['Что подготовлено заранее', 'Скрыть подготовку'], function () { return code(e.setup); }));
        box.appendChild(A.exampleBox({ sql: e.sql, pack: e.pack || 'bank', write: e.write, setup: e.setup, after: e.note ? '<p>' + e.note + '</p>' : '' }));
      }
      page.appendChild(box);
    });
    if ((d.tips || []).length) page.appendChild(h('section.card.pad.doc-tips', h('h3', I('bulb', 18), 'Полезно знать'), h('ul', d.tips.map(function (t) { return h('li', { html: t }); }))));
    var see = (d.see || []).map(D.get).filter(Boolean);
    page.appendChild(h('section.card.pad', { 'data-guide': 'doc-links' }, h('h3', 'Куда дальше'),
      see.length ? h('div.chips', see.map(function (x) { return h('a.chip', { href: '#/docs/' + x.id, title: x.short }, x.title); })) : null,
      h('div.row-btns', les ? h('a.btn', { href: A.lessonHref(les.m, les.i) }, I('course', 17), 'Урок: ' + les.l.title) : null,
        d.link ? h('a.btn.ghost', { href: d.link, target: '_blank', rel: 'noopener', title: 'Официальная документация, откроется в новой вкладке' }, I('external', 17), 'Документация Microsoft') : null)));
    var near = c ? D.inCat(c.id) : [], k = near.indexOf(d);
    if (near.length > 1) page.appendChild(h('div.lesson-nav', k > 0 ? h('a.btn', { href: '#/docs/' + near[k - 1].id }, I('arrow-left', 18), near[k - 1].title) : h('span'), k < near.length - 1 ? h('a.btn', { href: '#/docs/' + near[k + 1].id }, near[k + 1].title, I('arrow-right', 18)) : h('span')));
  });
  function lessonOf(id) { return A.allLessons(A.allModules()).filter(function (x) { return x.l.id === id; })[0] || null; }

  /* ================= Шпаргалка ================= */
  A.route(/^#\/cheat$/, function (view) {
    var page = h('div.page'); view.appendChild(page);
    page.appendChild(h('div.card-head', h('h1', 'Шпаргалка'), tabs('cheat')));
    page.appendChild(h('p.muted', 'Коротко по темам: запросы SELECT. Примеры написаны для базы Bank (Учебный банк). Нажмите «Копировать», чтобы вставить пример в песочницу или SSMS.'));
    var toc = h('div.chips', { 'data-guide': 'cheat-toc' }); page.appendChild(toc);
    (G.CHEAT || []).forEach(function (sec, i) {
      var id = 'cs' + i;
      toc.appendChild(h('a.chip', { href: '#/cheat', onclick: function (e) { e.preventDefault(); U.qs('#' + id).scrollIntoView({ behavior: 'smooth' }); } }, sec.title));
      var card = h('div.card.pad.cheat#' + id, h('h2', sec.title));
      sec.items.forEach(function (it) {
        var b = copyBtn(it.sql); b.setAttribute('data-guide', 'cheat-copy');
        card.appendChild(h('div.cheat-item', h('div.ci-h', h('b', it.h), b), code(it.sql), it.note ? A.richHtml(it.note) : null));
      });
      page.appendChild(card);
    });
  });

  // Для общего поиска (js/app/study.js)
  Docs.search = function () { return D.list.map(function (d) { var c = D.cat(d.cat); return { title: d.title, sub: (c ? c.title : 'справочник') + ((d.aka || []).length ? ' · ' + d.aka.slice(0, 3).join(', ') : ''), text: D.text(d), href: '#/docs/' + d.id }; }); };
})(window);
