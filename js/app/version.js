/* Версия курса и «Что нового» (глобальный объект Version). Номер и изменения — в content/changelog.js.
   Какую версию ученик уже видел, помнит браузер (ключ sqlkurs.seenVersion); в прогресс это не пишется. */
(function (G) {
  'use strict';
  var U = G.U, h = U.h, I = G.Icon, A = G.App, LOG = G.CHANGELOG, KEY = 'sqlkurs.seenVersion';
  var cur = LOG[0].v;
  A.version = cur;
  function seen(v) { try { if (v) localStorage.setItem(KEY, v); return localStorage.getItem(KEY); } catch (e) { return cur; } }
  function day(d) { return d.split('-').reverse().join('.'); }
  function entry(r, i) {
    return h('section.ver', h('div.ver-h', h('span.badge' + (i ? '' : '.ok'), r.v), h('b', r.title), h('span.muted.small', day(r.date) + (i ? '' : ' · у вас'))),
      h('ul', r.items.map(function (t) { return h('li', t); })));
  }
  function open() {
    seen(cur); U.qsa('.ver-new').forEach(function (e) { e.remove(); });
    U.modal('Что нового', h('div.vers', LOG.map(entry)));
  }
  function link(cls) { return h('button.ver-link' + (cls || ''), { type: 'button', title: 'Что нового в этой версии', onclick: open }, 'версия ' + cur); }
  // Раздел «Помощь»: текущая версия и что в ней появилось
  function card() {
    return h('div.card.pad', { 'data-guide': 'help-version' }, h('h2', 'Версия курса'), entry(LOG[0], 0),
      h('div.row-btns', h('button.btn.small', { type: 'button', onclick: open }, I('list', 16), 'Все изменения')));
  }
  // На главной после обновления — один раз. Новичку показывать нечего: он сразу начинает с текущей версии
  function homeCard() {
    var was = seen(), u = A.user;
    if (was === cur) return null;
    if (!was && !Object.keys(u.lessons || {}).length) { seen(cur); return null; }
    var box = h('div.guide-offer.ver-new', h('div.go-ic', I('star', 22)), h('div.go-t', h('b', 'Курс обновлён до версии ' + cur), h('div.muted.small', LOG[0].title + '. Ваш прогресс на месте.')),
      h('div.row-btns', h('button.btn.primary.small', { type: 'button', onclick: open }, 'Что нового'), h('button.btn.ghost.small', { type: 'button', onclick: function () { seen(cur); box.remove(); } }, 'Понятно')));
    return box;
  }
  var foot = U.qs('#foot'); if (foot) { foot.appendChild(document.createTextNode(' · ')); foot.appendChild(link()); }
  G.Version = { current: cur, markSeen: function () { seen(cur); }, open: open, link: link, card: card, homeCard: homeCard };
})(window);
