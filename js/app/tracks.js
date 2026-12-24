/* Направления обучения: опрос #/survey, выбор вручную #/survey/pick, карточки на главной и в профиле (объект Tracks).
   Тексты и правила подбора — content/tracks.js.
     user.track = { id: направление, goal, level, min: ответы опроса, start: с какого модуля начать, at }
   Поля может не быть — тогда направление analyst. Выбор направления не меняет ни одной отметки о пройденном. */
(function (G) {
  'use strict';
  var U = G.U, h = U.h, I = G.Icon, A = G.App, C = G.COURSE, Tr = G.Tracks = {};
  function pl(n, a, b, c) { return n + ' ' + U.plural(n, a, b, c); }

  // Записать выбор. answers — ответы опроса; без них (выбор вручную) прежние ответы остаются
  Tr.set = function (id, answers) {
    var u = A.user, old = u.track && typeof u.track === 'object' ? u.track : {}, a = answers || old, t = C.trackById(id);
    u.track = { id: t.id, goal: a.goal || null, level: a.level || null, min: a.min || null, start: C.trackStart(t.id, a.level), at: new Date().toISOString() };
    if (old.id !== t.id) { A.log('Направление: ' + t.title); u.settings.trainerPart = null; }
    A.checkAchievements(); A.save(); A.renderTop();
  };

  // Сколько займёт направление: уроки, мини-тренировки и домашние задания, начиная с модуля start
  function load(id, start) {
    var ids = C.trackById(id).modules, from = start ? +start.slice(1) : 1, mods = A.packModules(A.pack('bank')).filter(function (m) { return ids.indexOf(m.id) >= 0; }), r = { mods: ids.length, lessons: 0, min: 0 };
    mods.forEach(function (m) {
      r.lessons += m.lessons.length;
      if (m.num < from) return;
      m.lessons.forEach(function (l) { r.min += (l.minutes || 15) + (l.training || []).length * 2; });
      r.min += (m.homework || []).length * 6;
    });
    return r;
  }
  function term(id, start, perDay) {
    var days = Math.ceil(load(id, start).min / perDay), w = Math.round(days / 7), mon = Math.round(days / 30);
    return days < 12 ? pl(days, 'день', 'дня', 'дней') : w < 9 ? pl(w, 'неделя', 'недели', 'недель') : pl(mon, 'месяц', 'месяца', 'месяцев');
  }
  function startModule(id, level) { return A.module(C.trackStart(id, level)); }

  // Карточка направления: кто это, чем занят, сколько модулей
  function card(t, o) {
    var l = load(t.id);
    return h((o.href ? 'a' : 'button') + '.tr-card' + (o.on ? '.on' : ''), { type: o.href ? null : 'button', 'data-track': t.id, onclick: o.onclick, 'aria-pressed': o.href ? null : String(!!o.on) },
      h('span.tr-top', h('span.g-tic', I(t.icon, 24)), h('span.g-tt', h('b', t.title), h('small', t.short)), o.mark ? h('span.badge.ok', o.mark) : null),
      h('span.tr-who', t.who), h('span.tr-desc', t.desc),
      h('span.tr-n', pl(l.mods, 'модуль', 'модуля', 'модулей') + (l.lessons ? ' · ' + pl(l.lessons, 'урок', 'урока', 'уроков') : '')));
  }

  /* ================= Опрос ================= */
  var ans = null;   // ответы текущего прохождения
  A.route(/^#\/survey$/, function (view) {
    var page = h('div.page.survey'), Q = C.survey, step = 0; view.appendChild(page);
    ans = {};
    draw();
    function skip() { if (!A.trackChosen()) Tr.set('analyst', { goal: null }); A.go('#/home'); }
    function draw() {
      U.clear(page); window.scrollTo(0, 0);
      var q = Q[step];
      page.appendChild(h('div.sv-bar', { 'data-guide': 'survey-progress' }, h('span.sv-n', 'Вопрос ' + (step + 1) + ' из ' + Q.length), h('div.sv-dots', { 'aria-hidden': 'true' }, Q.map(function (_, i) { return h('i' + (i <= step ? '.on' : '')); })),
        h('button.btn.small.ghost', { type: 'button', title: A.trackChosen() ? 'Вернуться без изменений' : 'Учиться по направлению «Аналитик»; выбрать другое можно позже в профиле', 'data-guide': 'survey-skip', onclick: skip }, A.trackChosen() ? 'Отмена' : 'Пропустить')));
      if (!step && !A.trackChosen()) page.appendChild(h('p.sv-hello', Object.keys(A.user.lessons).length ? 'Курс стал больше. Три вопроса — и подскажем, что вам подойдёт.' : 'Здравствуйте, ' + A.user.name.split(' ').slice(-1)[0] + '! Три коротких вопроса — и подберём программу под вас.'));
      var box = h('div.sv-box', h('h1', q.q), h('p.muted', q.note)), list = h('div.sv-opts', { role: 'group', 'aria-label': q.q, 'data-guide': 'survey-options' });
      q.options.forEach(function (o) {
        list.appendChild(h('button.sv-opt' + (ans[q.id] === o.v ? '.on' : ''), { type: 'button', 'data-v': o.v, onclick: function () { ans[q.id] = o.v; if (step < Q.length - 1) { step++; draw(); } else result(); } }, h('span.sv-t', h('b', o.t), h('small', o.d)), I('chevron-right', 20)));
      });
      box.appendChild(list); page.appendChild(box);
      if (step) page.appendChild(h('div.row-btns', h('button.btn', { type: 'button', onclick: function () { step--; draw(); } }, I('arrow-left', 18), 'Назад')));
      var f = U.qs('.sv-opt.on', list) || U.qs('.sv-opt', list); if (f && step) f.focus({ preventScroll: true });
    }
    function result(pick) {
      var r = C.surveyResult(ans), id = pick || r.track, t = C.trackById(id), own = id === r.track, st = own ? r.start : C.trackStart(id, ans.level), m = A.module(st) || startModule(id, 'zero'), per = +ans.min || 20;
      U.clear(page); window.scrollTo(0, 0);
      page.appendChild(h('div.sv-bar', h('span.sv-n', own ? 'Готово: вот что вам подойдёт' : 'Вы выбрали другое направление'), h('div.sv-dots', { 'aria-hidden': 'true' }, Q.map(function () { return h('i.on'); }))));
      page.appendChild(h('section.card.pad.sv-res', { 'data-guide': 'survey-result' },
        h('div.sv-head', h('span.g-tic.lg', I(t.icon, 30)), h('div', h('span.muted.small', 'Направление'), h('h1', t.title), h('div', t.short))),
        h('p.sv-why', own ? r.why : t.desc),
        h('div.sv-cols',
          h('div', h('h3', 'Кто это'), h('p', t.who)),
          h('div', h('h3', 'Что вы будете уметь'), h('ul.sv-can', t.can.map(function (x) { return h('li', I('check', 16), h('span', x)); })))),
        h('div.sv-facts', fact('layers', pl(t.modules.length, 'модуль', 'модуля', 'модулей')), fact('clock', 'примерно ' + term(id, st, per) + ', если заниматься ' + (per >= 60 ? 'час' : per + ' минут') + ' в день'), fact('award', t.exam ? 'экзамен и сертификат в конце' : 'три экзамена и сертификат мастера')),
        h('div.row-btns', h('button.btn.primary.lg', { type: 'button', 'data-guide': 'survey-start', onclick: function () { Tr.set(id, ans); var i = m ? A.lessonHref(m, 0) : '#/home'; A.go(i); U.toast('Направление: <b>' + U.esc(t.title) + '</b>. Сменить можно в профиле.', 'ok', 4500); } }, I('play', 18), m ? 'Начать с модуля ' + m.num + '. ' + m.title : 'Начать'),
          h('button.btn.lg', { type: 'button', onclick: function () { Tr.set(id, ans); A.go('#/home'); } }, 'Сначала осмотрюсь'))));
      var others = C.tracks.filter(function (x) { return x.id !== id; });
      page.appendChild(h('h2.sv-more', 'Хочу другое направление'));
      page.appendChild(h('div.tr-grid.list', { 'data-guide': 'survey-others' }, others.map(function (x) { return card(x, { mark: x.id === r.track ? 'советуем' : null, onclick: function () { result(x.id); } }); })));
      page.appendChild(h('div.row-btns', h('button.btn.ghost', { type: 'button', onclick: function () { step = 0; draw(); } }, I('refresh', 17), 'Ответить заново')));
    }
    function fact(ic, text) { return h('span', I(ic, 17), text); }
  });

  // Выбор вручную: все направления сразу. Нажатие сразу меняет направление — пройденное остаётся
  A.route(/^#\/survey\/pick$/, function (view) {
    var page = h('div.page.survey.wide-s'), cur = A.track().id; view.appendChild(page);
    page.appendChild(h('h1', 'Направление обучения'));
    page.appendChild(h('p.muted.page-sub', 'Направление решает, какие модули показывать на главной, в тренажёре и играх. Прогресс у всех направлений общий: при смене ничего не теряется.'));
    page.appendChild(h('div.tr-grid', { 'data-guide': 'track-cards' }, C.tracks.map(function (t) {
      return card(t, { on: t.id === cur, mark: t.id === cur ? (A.trackChosen() ? 'сейчас' : 'вы учитесь здесь') : null, onclick: function () { Tr.set(t.id); A.go('#/home'); U.toast('Направление: <b>' + U.esc(t.title) + '</b>', 'ok', 3000); } });
    })));
    page.appendChild(h('div.row-btns', h('a.btn', { href: '#/survey' }, I('help', 17), 'Не знаю, помогите выбрать'), h('a.btn.ghost', { href: '#/profile' }, 'Назад в профиль')));
  });

  /* ================= Главная и профиль ================= */
  // Тем, кто учился раньше и направления не выбирал: один раз, пока не закроют
  Tr.homeCard = function () {
    var u = A.user; if (A.trackChosen(u) || u.settings.trackOffer || !C.modules.some(function (m) { return C.trackById('analyst').modules.indexOf(m.id) < 0 && C.trackById('master').modules.indexOf(m.id) >= 0; })) return null;
    var box = h('div.guide-offer.track-offer', { 'data-guide': 'track-offer' }, h('div.go-ic', I('cap', 22)),
      h('div.go-t', h('b', 'Курс стал больше: выберите направление'), h('div.muted.small', 'Появились разработка баз и администрирование. Три вопроса — и мы подскажем, что подойдёт. Ваш прогресс останется, а если ничего не выбирать, всё будет как раньше.')),
      h('div.row-btns', h('a.btn.primary.small', { href: '#/survey' }, 'Выбрать'), h('button.btn.ghost.small', { type: 'button', title: 'Больше не показывать. Выбрать направление можно в профиле', onclick: function () { u.settings.trackOffer = new Date().toISOString(); A.save(); box.remove(); } }, 'Не сейчас')));
    return box;
  };
  Tr.profileCard = function () {
    var t = A.track(), mods = A.trackModules(), done = mods.filter(function (m) { return A.user.modulesDone[m.id]; }).length;
    return h('div.card.pad', { 'data-guide': 'prof-track' }, h('h3', 'Направление'),
      h('div.tr-now', h('span.g-tic', I(t.icon, 24)), h('div', h('b', t.title), h('div.muted.small', t.short), h('div.small', 'Пройдено модулей: ' + done + ' из ' + mods.length))),
      h('div.row-btns', h('a.btn', { href: '#/survey/pick' }, I('cap', 18), 'Сменить направление'), h('a.btn.ghost', { href: '#/survey' }, 'Пройти опрос' + (A.trackChosen() ? ' заново' : ''))));
  };
})(window);
