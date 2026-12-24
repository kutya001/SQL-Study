/* Повторение, экзамен с сертификатом, поиск по курсу и «Сообщить об ошибке» (глобальный объект Study).
   Повторение пишет только в user.repeat, экзамен — только в user.exam: уроки, задания и модули они не меняют.
     user.repeat = { box: { idЗадачи: [сколько раз подряд решена, 'ГГГГ-ММ-ДД' следующего показа] }, day: { d, ids, ok: { id: 1 } }, total }
     user.exam   = { cur: { at, ids, sql: { id: запрос }, i, kind }, list: [{ at, sec, pts, max, pct, pass, ids, ok: { id: 1 }, sql, kind }], xp, xps: { вид: 1 } }
   Экзаменов три: analyst (content/exam.js), dev и dba (их задачи — в content/bank/<модуль>.js). kind — какой сдавали;
   поля нет — analyst: так записаны попытки, сделанные до появления направлений. */
(function (G) {
  'use strict';
  var U = G.U, h = U.h, A = G.App, I = G.Icon, C = G.COURSE, P = G.Packs, St = G.Study = {};
  var STEPS = [3, 7, 16, 35, 90], PER_DAY = 5, REPEAT_XP = 5, EXAM_XP = 200;
  function plus(n, from) { var d = from ? new Date(from) : new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function pl(n, a, b, c) { return n + ' ' + U.plural(n, a, b, c); }
  function plain(html) { return String(html || '').replace(/<[^>]*>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }

  /* ================= Все задачи курса ================= */
  // [{ t: задача, from: откуда, href, m: id модуля }] — уроки, тренировки, ДЗ, тренажёр, практикум
  St.tasks = function (packs) {
    var out = [];
    (packs || A.activePacks()).forEach(function (p) {
      A.packModules(p).forEach(function (m) {   // все модули, а не только направления: решённое в любом из них возвращается на повторение
        m.lessons.forEach(function (l, i) {
          l.steps.forEach(function (s, k) { if (s.t === 'task') out.push({ t: s, from: 'модуль ' + m.num + ', урок ' + (i + 1), href: A.lessonHref(m, i, k), m: m.id }); });
          (l.training || []).forEach(function (s) { if (s.t === 'task') out.push({ t: s, from: 'модуль ' + m.num + ', урок ' + (i + 1), href: A.lessonHref(m, i, l.steps.length), m: m.id }); });
        });
        (m.homework || []).forEach(function (t) { out.push({ t: t, from: 'домашнее задание ' + m.num, href: '#/hw/' + encodeURIComponent(m.id), m: m.id }); });
      });
      p.trainer.forEach(function (t) { out.push({ t: t, from: 'тренажёр', href: '#/t/' + encodeURIComponent(t.id) }); });
      p.sets.forEach(function (s) { s.tasks.forEach(function (t) { out.push({ t: t, from: s.title, href: '#/set/' + encodeURIComponent(s.id) }); }); });
    });
    return out;
  };

  /* ================= Повторение ================= */
  function rep() {
    var u = A.user, r = u.repeat && typeof u.repeat === 'object' ? u.repeat : (u.repeat = {});
    if (!r.box || typeof r.box !== 'object') r.box = {};
    r.total = r.total || 0;
    return r;
  }
  // Что пора повторить: решённое больше двух дней назад; труднее далось — раньше вернётся
  function due(box) {
    var today = U.today(), u = A.user;
    return St.tasks().map(function (x) {
      var it = u.items[x.t.id]; if (!it || !it.ok || !it.at) return null;
      var b = box[x.t.id], next = b ? b[1] : plus(2, it.at); if (next > today) return null;
      x.score = (it.usedSolution ? 3 : 0) + (it.firstTry ? 0 : 2) + Math.min(3, (it.tries || 1) / 3) + (b && !b[0] ? 3 : 0) + Math.min(4, (Date.parse(today) - Date.parse(next)) / 864e5 / 10) + Math.random();
      return x;
    }).filter(Boolean).sort(function (a, b) { return b.score - a.score; });
  }
  function dayList(make) {
    var u = A.user, r = u.repeat || {}, d = r.day && r.day.d === U.today() ? r.day : null;
    if (d) return d;
    var list = due(r.box || {}).slice(0, PER_DAY).map(function (x) { return x.t.id; });
    d = { d: U.today(), ids: list, ok: {} };
    if (make && list.length) { rep().day = d; A.save(); }
    return d;
  }
  St.repeatLeft = function () { var d = dayList(false); return { all: d.ids.length, left: d.ids.filter(function (id) { return !d.ok[id]; }).length }; };
  A.route(/^#\/repeat$/, function (view) {
    var page = h('div.page.task-page'), d = dayList(true), r = rep(), byId = {}, cur = 0; view.appendChild(page);
    St.tasks(P.all()).forEach(function (x) { byId[x.t.id] = x; });
    var ids = d.ids.filter(function (id) { return byId[id]; });
    page.appendChild(h('h1', 'Повторение'));
    page.appendChild(h('p.muted.page-sub', { 'data-guide': 'repeat-intro' }, 'Задачи, которые вы уже решали. Чем увереннее решаете, тем реже задача возвращается. На прохождение уроков это не влияет.'));
    if (!ids.length) {
      var next = Object.keys(A.user.items).filter(function (id) { return byId[id] && A.user.items[id].ok && A.user.items[id].at; }).map(function (id) { return r.box[id] ? r.box[id][1] : plus(2, A.user.items[id].at); }).sort()[0];
      page.appendChild(h('div.card.pad.center.st-empty', { 'data-guide': 'repeat-list' }, I('check-circle', 34), h('h3', 'На сегодня повторять нечего'),
        h('p.muted', next ? 'Следующие задачи вернутся ' + next.split('-').reverse().join('.') + '.' : 'Решите несколько задач в уроках или тренажёре — через два дня они появятся здесь.'), h('a.btn.primary', { href: '#/trainer' }, 'В тренажёр')));
      return;
    }
    while (cur < ids.length - 1 && d.ok[ids[cur]]) cur++;
    var dots = h('div.steps-dots', { 'data-guide': 'repeat-list' }), body = h('div'), nav = h('div.lesson-nav'); page.appendChild(dots); page.appendChild(body); page.appendChild(nav);
    function bar() {
      U.clear(dots);
      ids.forEach(function (id, i) { dots.appendChild(h('button.sdot' + (i === cur ? '.active' : '') + (d.ok[id] ? '.past' : ''), { title: byId[id].t.title || 'Задача ' + (i + 1), onclick: function () { cur = i; draw(); } }, d.ok[id] ? I('check', 15) : String(i + 1))); });
      U.clear(nav);
      var left = ids.filter(function (id) { return !d.ok[id]; }).length;
      nav.appendChild(cur ? h('button.btn', { onclick: function () { cur--; draw(); } }, I('arrow-left', 18), 'Назад') : h('span'));
      nav.appendChild(h('span.muted.step-of', left ? 'Осталось: ' + left : 'На сегодня всё'));
      nav.appendChild(cur < ids.length - 1 ? h('button.btn.primary', { onclick: function () { cur++; draw(); } }, 'Дальше', I('arrow-right', 18)) : h('a.btn.primary', { href: '#/home' }, 'На главную'));
    }
    function draw() {
      var x = byId[ids[cur]], id = x.t.id, it = A.user.items[id] || {}; U.clear(body);
      body.appendChild(h('p.muted.small', 'Из раздела: ', h('a', { href: x.href }, x.from), it.firstTry ? '' : ' · в прошлый раз решилась не сразу'));
      body.appendChild(A.taskBox(x.t, { tag: 'Повторение', title: x.t.title, minLines: 5, showPack: x.t.pack && x.t.pack !== 'bank', hold: {
        check: function (ok, helped, tries) {
          if (!ok || d.ok[id]) return;
          var n = r.box[id] ? r.box[id][0] : 0, clean = !helped && tries <= 2;
          n = clean ? Math.min(n + 1, STEPS.length) : 0;
          r.box[id] = [n, plus(clean ? STEPS[n - 1] : 2)]; d.ok[id] = 1; r.total++;
          A.addXP(REPEAT_XP, 'за повторение'); A.checkAchievements(); A.save(); bar();
          if (ids.every(function (q) { return d.ok[q]; })) U.toast('Повторение на сегодня сделано', 'ok');
        }
      } }));
      bar(); window.scrollTo(0, 0);
    }
    draw();
  });

  /* ================= Экзамен ================= */
  var KINDS = ['analyst', 'dev', 'dba'];
  // Экзамен по виду; null — задач для него ещё нет
  function exam(kind) { var e = C.exams[kind || 'analyst']; return e && e.tasks && e.tasks.length ? e : null; }
  St.kinds = function () { return KINDS.filter(exam); };
  function kindTitle(k) { return C.trackById(k).title; }
  function ex() { var u = A.user, e = u.exam && typeof u.exam === 'object' ? u.exam : (u.exam = {}); if (!Array.isArray(e.list)) e.list = []; return e; }
  function exById(id) { var t = null; KINDS.forEach(function (k) { var e = exam(k); if (e && !t) t = e.tasks.filter(function (x) { return x.id === id; })[0]; }); return t; }
  function leftSec(cur) { return Math.round((Date.parse(cur.at) + (exam(cur.kind) || C.exam).minutes * 60000 - Date.now()) / 1000); }
  function clock(s) { s = Math.max(0, s); var m = Math.floor(s / 60); return m + ':' + ('0' + s % 60).slice(-2); }
  // Лучшая попытка; kind — вид экзамена, без него — из всех
  St.best = function (u, kind) {
    var l = u && u.exam && Array.isArray(u.exam.list) ? u.exam.list : [];
    return l.reduce(function (b, x) { return (kind && (x.kind || 'analyst') !== kind) || (b && x.pct <= b.pct) ? b : x; }, null);
  };
  // Какой экзамен предложить первым: свой у направления, у мастера — первый несданный
  St.myKind = function () {
    var t = A.track().exam, list = St.kinds();
    if (t && exam(t)) return t;
    return (!t && list.filter(function (k) { var b = St.best(A.user, k); return !(b && b.pass); })[0]) || list[0] || 'analyst';
  };
  // Вариант: по задаче из каждого модуля (per — сколько) и вторая — из extra; задачи прошлой попытки по возможности не повторяются
  function variant(EX, prev) {
    var used = {}, out = []; (prev || []).forEach(function (id) { used[id] = 1; });
    var mods = EX.tasks.map(function (t) { return t.m; }).filter(function (m, i, l) { return l.indexOf(m) === i; });
    function take(m) {
      var all = EX.tasks.filter(function (t) { return t.m === m && out.indexOf(t.id) < 0; }), fresh = all.filter(function (t) { return !used[t.id]; }), l = fresh.length ? fresh : all;
      if (l.length) out.push(l[Math.floor(Math.random() * l.length)].id);
    }
    mods.forEach(function (m) { for (var i = 0; i < (EX.per || 1); i++) take(m); if ((EX.extra || []).indexOf(m) >= 0) take(m); });
    return out;
  }
  St.finish = function () {
    var e = ex(), cur = e.cur; if (!cur) return null;
    var kind = cur.kind || 'analyst', EX = exam(kind) || C.exam, db = A.dbFor('bank'), xo = A.execOpts('bank'), res = { at: cur.at, sec: Math.min(EX.minutes * 60, Math.round((Date.now() - Date.parse(cur.at)) / 1000)), pts: 0, max: 0, ids: cur.ids, ok: {}, sql: cur.sql };
    if (kind !== 'analyst') res.kind = kind;
    cur.ids.forEach(function (id) {
      var t = exById(id); if (!t) return; res.max += t.pts;
      var sql = cur.sql[id] || '';
      if (sql.trim() && G.Checker.check(t, sql, db, xo).ok) { res.ok[id] = 1; res.pts += t.pts; }
    });
    res.pct = res.max ? Math.round(res.pts * 100 / res.max) : 0; res.pass = res.pct >= EX.pass;
    e.list.push(res);
    // храним десять последних попыток, но лучшую по каждому экзамену не выбрасываем: на ней держится сертификат
    while (e.list.length > 10) {
      var keep = KINDS.map(function (k) { return St.best(A.user, k); }), i = 0;
      while (i < e.list.length - 1 && keep.indexOf(e.list[i]) >= 0) i++;
      e.list.splice(i, 1);
    }
    delete e.cur;
    A.log((kind === 'analyst' ? 'Экзамен: ' : 'Экзамен «' + kindTitle(kind) + '»: ') + res.pct + '%' + (res.pass ? ' — сдан' : ''));
    if (res.pass && kind === 'analyst' && !e.xp) { e.xp = EXAM_XP; A.addXP(EXAM_XP, 'за экзамен'); }
    if (res.pass && kind !== 'analyst' && !(e.xps && e.xps[kind])) { (e.xps || (e.xps = {}))[kind] = 1; A.addXP(EXAM_XP, 'за экзамен'); }
    A.checkAchievements(); A.save();
    return res;
  };
  var timer = 0;
  A.route(/^#\/exam(?:\/(analyst|dev|dba))?$/, function (view, want) {
    var page = h('div.page.task-page'), e = ex(); view.appendChild(page); clearInterval(timer);
    if (e.cur && leftSec(e.cur) <= 0) { St.finish(); U.toast('Время экзамена вышло — ответы проверены', 'warn', 5000); A.go('#/exam/' + e.list.length); return; }
    if (e.cur) run(page, e); else intro(page, e, want && exam(want) ? want : St.myKind());
  });
  function passed(k) { var b = St.best(A.user, k); return b && b.pass ? b : null; }
  // Сданы все три экзамена: сертификат «SQL-мастер» — по сумме лучших попыток
  St.master = function () {
    var l = KINDS.map(passed); if (!l.every(Boolean)) return null;
    var pts = 0, max = 0; l.forEach(function (x) { pts += x.pts; max += x.max; });
    return { kind: 'master', pts: pts, max: max, pct: Math.round(pts * 100 / max), pass: true, at: l.map(function (x) { return x.at; }).sort().pop() };
  };
  function intro(page, e, kind) {
    var EX = exam(kind), list = St.kinds(), own = kind === 'analyst';
    var mods = A.packModules(A.pack('bank')).filter(function (m) { return EX.tasks.some(function (t) { return t.m === m.id; }); }), done = mods.filter(function (m) { return A.moduleState(m).lessonsDone === m.lessons.length; }).length, best = St.best(A.user, kind), n = variant(EX).length, master = St.master();
    page.appendChild(h('h1', 'Итоговый экзамен'));
    if (list.length > 1) page.appendChild(h('div.ex-kinds', { 'data-guide': 'exam-kinds', role: 'group', 'aria-label': 'Какой экзамен' }, list.map(function (k) {
      var t = C.trackById(k), b = St.best(A.user, k);
      return h('a.ex-kind' + (k === kind ? '.on' : ''), { href: '#/exam/' + k, 'aria-current': k === kind ? 'true' : null }, h('span.g-tic', I(b && b.pass ? 'check' : t.icon, 20)), h('span.g-tt', h('b', t.title), h('small', b ? (b.pass ? 'сдан на ' : 'лучший результат ') + b.pct + '%' : 'ещё не сдавали')));
    })));
    if (master) page.appendChild(h('div.card.pad.ex-master', h('span.g-tic', I('trophy', 24)), h('div', h('b', 'Сданы все три экзамена'), h('div.muted.small', 'Вы — SQL-мастер: чтение данных, разработка и администрирование.')), h('button.btn.primary', { type: 'button', onclick: function () { St.certificate(master); } }, I('award', 18), 'Сертификат SQL-мастера')));
    page.appendChild(h('div.card.pad.ex-intro', { 'data-guide': 'exam-intro' },
      h('div.ex-facts', fact('list', pl(n, 'задача', 'задачи', 'задач'), own ? (list.length > 1 ? 'о чтении данных' : 'по всем темам курса') : mods.length > 1 ? 'модули ' + mods[0].num + '–' + mods[mods.length - 1].num : 'по темам направления'), fact('clock', EX.minutes + ' минут', 'таймер не останавливается'), fact('target', EX.pass + '% баллов', 'нужно, чтобы сдать'), fact('award', 'Сертификат', 'с именем и результатом')),
      h('ul', h('li', 'Запросы можно выполнять сколько угодно раз. Подсказок, решений и проверки во время экзамена нет.'), h('li', 'Ответы сохраняются сами. Если закрыть страницу, можно вернуться, но время продолжает идти.'), h('li', 'Сложные задачи стоят дороже: от 1 до 3 баллов. Разбор — после завершения.'), h('li', 'Не сдали — попробуйте снова: вариант будет другим.')),
      done < mods.length ? U.note('warn', 'info', h('b', 'Пройдено модулей: ' + done + ' из ' + mods.length), h('div.small.muted', 'Экзамен открыт, но в нём будут задачи и из непройденных тем.')) : null,
      h('div.row-btns', h('button.btn.primary.lg', { 'data-guide': 'exam-start', onclick: function () {
        U.confirm('Начать экзамен?', 'Таймер на ' + EX.minutes + ' минут запустится сразу.', 'Начать').then(function (ok) {
          if (!ok) return;
          var prev = e.list.filter(function (x) { return (x.kind || 'analyst') === kind; }).pop();
          e.cur = { at: new Date().toISOString(), ids: variant(EX, prev ? prev.ids : []), sql: {}, i: 0 }; if (!own) e.cur.kind = kind;
          A.save(); A.go('#/exam');
        });
      } }, I('play', 18), 'Начать экзамен'), best && best.pass ? h('button.btn', { onclick: function () { St.certificate(best); } }, I('award', 18), 'Мой сертификат') : null)));
    if (e.list.length) {
      var box = h('div.card.pad', h('h3', 'Мои попытки'));
      e.list.slice().reverse().forEach(function (x, k) { box.appendChild(h('a.lesson-row' + (x.pass ? '.done' : ''), { href: '#/exam/' + (e.list.length - k) }, h('span.lr-n', x.pass ? I('check', 18) : I('x', 18)), h('div.lr-main', h('div.lr-t', x.pct + '% — ' + (x.pass ? 'сдан' : 'не сдан')), h('div.muted.small', (list.length > 1 ? kindTitle(x.kind || 'analyst') + ' · ' : '') + U.fmtDate(x.at) + ' · баллов ' + x.pts + ' из ' + x.max)), h('span.lr-go', 'разбор'))); });
      page.appendChild(box);
    }
    function fact(ic, a, b) { return h('div.ex-fact', I(ic, 22), h('b', a), h('span.muted.small', b)); }
  }
  function run(page, e) {
    var cur = e.cur, i = Math.min(cur.i || 0, cur.ids.length - 1), clk = h('span.ex-clock', clock(leftSec(cur))), dots = h('div.steps-dots'), body = h('div'), nav = h('div.lesson-nav');
    page.appendChild(h('div.ex-bar', h('b', cur.kind ? 'Экзамен: ' + kindTitle(cur.kind).toLowerCase() : 'Экзамен'), h('span.ex-time', I('clock', 17), clk), h('button.btn.small', { onclick: finish }, 'Завершить')));
    page.appendChild(dots); page.appendChild(body); page.appendChild(nav);
    timer = setInterval(function () {
      if (!page.isConnected || !A.user || !e.cur) { clearInterval(timer); return; }
      var s = leftSec(cur); clk.textContent = clock(s); clk.parentNode.classList.toggle('hot', s < 300);
      if (s <= 0) { clearInterval(timer); A.dispatch(); }
    }, 1000);
    function has(id) { return !!(cur.sql[id] || '').trim(); }
    function bar() { U.clear(dots); cur.ids.forEach(function (id, k) { dots.appendChild(h('button.sdot' + (k === i ? '.active' : '') + (has(id) ? '.past' : ''), { title: 'Задача ' + (k + 1) + (has(id) ? ': ответ есть' : ': ответа нет'), onclick: function () { i = k; draw(); } }, String(k + 1))); }); }
    function draw() {
      var id = cur.ids[i], t = exById(id); cur.i = i; A.save(); U.clear(body); U.clear(nav);
      if (t) body.appendChild(A.taskBox(t, { tag: 'Задача ' + (i + 1) + ' из ' + cur.ids.length, title: t.title + ' · ' + pl(t.pts, 'балл', 'балла', 'баллов'), minLines: 6, hold: { exam: true, value: cur.sql[id] || '', save: function (sql) { if (e.cur !== cur) return; var was = has(id); cur.sql[id] = sql; A.save(); if (was !== has(id)) bar(); } } }));
      nav.appendChild(i ? h('button.btn', { onclick: function () { i--; draw(); } }, I('arrow-left', 18), 'Назад') : h('span'));
      nav.appendChild(i < cur.ids.length - 1 ? h('button.btn.primary', { onclick: function () { i++; draw(); } }, 'Дальше', I('arrow-right', 18)) : h('button.btn.primary', { onclick: finish }, 'Завершить экзамен'));
      bar(); window.scrollTo(0, 0);
    }
    async function finish() {
      await new Promise(function (r) { setTimeout(r, 850); });   // последний ответ успевает сохраниться (редактор пишет с задержкой)
      var empty = cur.ids.filter(function (id) { return !has(id); }).length;
      if (!await U.confirm('Завершить экзамен?', (empty ? 'Без ответа: ' + pl(empty, 'задача', 'задачи', 'задач') + '. ' : 'Ответы есть на все задачи. ') + 'Изменить их после завершения нельзя.', 'Завершить')) return;
      if (e.cur !== cur) return;
      clearInterval(timer); St.finish(); A.go('#/exam/' + e.list.length);
    }
    draw();
  }
  A.route(/^#\/exam\/(\d+)$/, function (view, n) {
    var e = ex(), r = e.list[n - 1]; if (!r) { A.go('#/exam'); return; }
    var EX = exam(r.kind) || C.exam;
    var page = h('div.page'); view.appendChild(page);
    page.appendChild(h('div.crumbs', h('a', { href: '#/exam' + (r.kind ? '/' + r.kind : '') }, 'Экзамен'), r.kind ? ' › ' + kindTitle(r.kind) : null, ' › Попытка от ' + U.fmtDate(r.at)));
    page.appendChild(h('div.card.pad.ex-res' + (r.pass ? '.pass' : ''), h('div.ex-pct', r.pct + '%'), h('div', h('h1', r.pass ? 'Экзамен сдан' : 'Пока не сдан'), h('p.muted', 'Баллов: ' + r.pts + ' из ' + r.max + ' · время: ' + pl(Math.max(1, Math.round(r.sec / 60)), 'минута', 'минуты', 'минут') + (r.pass ? '' : ' · нужно ' + EX.pass + '%')),
      h('div.row-btns', r.pass ? h('button.btn.primary', { onclick: function () { St.certificate(r); } }, I('award', 18), 'Сертификат') : null, h('a.btn' + (r.pass ? '' : '.primary'), { href: '#/exam' + (r.kind ? '/' + r.kind : '') }, r.pass ? 'К экзамену' : 'Попробовать снова')))));
    var weak = {}; r.ids.forEach(function (id) { var t = exById(id); if (t && !r.ok[id]) weak[t.m] = 1; });
    var wl = Object.keys(weak).map(A.module).filter(Boolean);
    if (wl.length) page.appendChild(h('div.card.pad', h('h3', 'Что повторить'), h('div.chips', wl.map(function (m) { return h('a.chip', { href: A.modHref(m) }, m.num + '. ' + m.title); }))));
    page.appendChild(h('h2', 'Разбор'));
    r.ids.forEach(function (id, k) {
      var t = exById(id); if (!t) return; var ok = !!r.ok[id], sql = (r.sql && r.sql[id] || '').trim();
      var d = h('details.ex-task' + (ok ? '.ok' : '.bad'), h('summary', I(ok ? 'check-circle' : 'x-circle', 19), h('span', (k + 1) + '. ' + t.title), h('span.muted.small', (ok ? t.pts : 0) + ' из ' + t.pts)));
      d.addEventListener('toggle', function () {
        if (!d.open || d.dataset.f) return; d.dataset.f = 1;
        function code(s) { var p = h('pre.code'); p.innerHTML = G.highlightSQL(s); return p; }
        d.appendChild(h('div.ex-in', A.richHtml(t.text), h('h4', 'Ваш ответ'), sql ? code(sql) : h('p.muted', 'Ответа нет.'),
          sql && !ok ? h('div.row-btns.small-gap', h('button.btn.small', { onclick: function () { if (!G.Live.compare(t, sql, 'bank')) { var x = t.write ? A.runCopy(sql, { pack: 'bank', setup: t.setup }) : G.TSQL.execute(sql, A.dbFor('bank'), A.execOpts('bank')); U.modal('Ошибка в запросе', x.error ? G.Grid.errorBox(x.error) : h('p', 'Сравнить не удалось.')); } } }, I('search', 16), 'Где расхождение')) : null,
          h('h4', 'Решение'), code(t.solution), t.explain ? A.richHtml(t.explain) : null));
      });
      page.appendChild(d);
    });
  });

  /* ---------------- Сертификат ---------------- */
  // Что написать под названием курса: по виду экзамена
  var CERT = {
    analyst: ['о сдаче итогового экзамена', 'успешно сдал(а) экзамен курса', 'T-SQL для аналитиков: от первого запроса до оконных функций'],
    dev: ['о сдаче экзамена разработчика', 'успешно сдал(а) экзамен курса', 'Разработчик баз данных Microsoft SQL Server'],
    dba: ['о сдаче экзамена администратора', 'успешно сдал(а) экзамен курса', 'Администратор Microsoft SQL Server'],
    master: ['SQL-мастер', 'успешно сдал(а) все три экзамена курса', 'Аналитик · Разработчик баз данных · Администратор Microsoft SQL Server']
  };
  function draw(name, r) {
    var W3 = CERT[r.kind || 'analyst'] || CERT.analyst;
    var c = document.createElement('canvas'), W = c.width = 1754, H = c.height = 1240, x = c.getContext('2d'), mid = W / 2, font = getComputedStyle(document.body).fontFamily || 'sans-serif';
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
    var g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1f6fe0'); g.addColorStop(1, '#0fa3b8');
    x.fillStyle = g; x.fillRect(0, 0, W, 26); x.fillRect(0, H - 26, W, 26);
    x.strokeStyle = '#cfdcec'; x.lineWidth = 3; x.strokeRect(62, 86, W - 124, H - 172);
    function t(s, y, size, color, weight) { x.font = (weight || 400) + ' ' + size + 'px ' + font; while (x.measureText(s).width > W - 240 && size > 26) { size -= 2; x.font = (weight || 400) + ' ' + size + 'px ' + font; } x.fillStyle = color; x.textAlign = 'center'; x.fillText(s, mid, y); }
    t('СЕРТИФИКАТ', 250, 84, '#1c4f9c', 800); if (r.kind === 'master') t(W3[0], 325, 54, '#0a7d8c', 750); else t(W3[0], 310, 34, '#5b6b80');
    t(name, r.kind === 'master' ? 510 : 500, 88, '#14202e', 750); x.fillStyle = '#0fa3b8'; x.fillRect(mid - 150, 540, 300, 5);
    t(W3[1], 630, 34, '#5b6b80'); t('«' + C.title + '»', 712, 60, '#14202e', 700); t(W3[2], 768, r.kind ? 36 : 32, r.kind ? '#1c4f9c' : '#5b6b80', r.kind ? 650 : 400);
    t('Результат: ' + r.pct + '%  ·  ' + r.pts + ' из ' + r.max + ' баллов', 890, 44, '#0a7d56', 700);
    x.textAlign = 'left'; x.font = '400 28px ' + font; x.fillStyle = '#5b6b80'; x.fillText('Дата: ' + U.fmtDate(r.at).slice(0, 10), 130, 1070); x.fillText('Номер: ' + number(name, r), 130, 1112);
    x.textAlign = 'right'; x.fillText('Автор курса: Омуралиев Кутман', W - 130, 1070); x.fillText('kutya001.github.io/SQL-Study', W - 130, 1112);
    return c;
  }
  function number(name, r) { return 'SQL-' + r.at.slice(0, 10).replace(/-/g, '') + '-' + U.sha256(name + '|' + r.at + '|' + r.pct).slice(0, 6).toUpperCase(); }
  St.certificate = function (r) {
    var inp = h('input.inp', { value: A.user.name, maxlength: 60, 'aria-label': 'Имя в сертификате' }), img = h('img.cert-img', { alt: 'Сертификат' });
    function paint() { img.src = draw(inp.value.trim() || A.user.name, r).toDataURL('image/png'); }
    inp.addEventListener('input', U.debounce(paint, 250)); paint();
    var m = U.modal('Сертификат', h('div', h('label.cert-name', h('span.muted.small', 'Имя в сертификате'), inp), img), [
      { text: 'Распечатать', onclick: function () { paint(); St.print(img.src); return false; } },
      { text: 'Скачать картинкой', primary: true, onclick: function () { paint(); var a = h('a', { href: img.src, download: 'sertifikat_select_s_nulya' + (r.kind ? '_' + r.kind : '') + '.png' }); document.body.appendChild(a); a.click(); a.remove(); return false; } }]);
    m.el.classList.add('cert-modal', 'solid');
  };
  St.print = function (src) {
    var old = U.qs('.cert-sheet'); if (old) old.remove();
    var im = h('img', { alt: '' }), sheet = h('div.cert-sheet', im); document.body.appendChild(sheet); document.body.classList.add('cert-print');
    function clean() { document.body.classList.remove('cert-print'); sheet.remove(); window.removeEventListener('afterprint', clean); }
    window.addEventListener('afterprint', clean); im.onload = function () { window.print(); }; im.src = src;
  };

  /* ================= Плитки на главной ================= */
  St.homeTiles = function (box) {
    if (!G.Games || !G.Games.tile) return;
    var r = St.repeatLeft(), e = A.user.exam || {}, kind = St.myKind(), best = St.best(A.user, kind);
    if (r.all) box.appendChild(G.Games.tile({ href: '#/repeat', icon: 'refresh', title: 'Повторение', guide: 'home-repeat', text: r.left ? pl(r.left, 'задача', 'задачи', 'задач') + ' из пройденного' : 'На сегодня сделано', cls: r.left ? '' : 'done', badge: r.left ? null : I('check', 16) }));
    if (exam(kind)) box.appendChild(G.Games.tile({ href: '#/exam', icon: 'award', title: 'Экзамен', guide: 'home-exam', text: e.cur ? 'Идёт: осталось ' + clock(leftSec(e.cur)) : best ? 'Лучший результат: ' + best.pct + '%' :  (kind === 'analyst' ? 'Задачи по всему курсу и сертификат' : kindTitle(kind) + ': задачи и сертификат'), cls: best && best.pass ? 'done' : e.cur ? 'hot' : '', badge: best && best.pass ? I('check', 16) : null }));
  };
  St.stats = function () {
    var u = A.user, b = St.best(u), k = {}; KINDS.forEach(function (x) { k[x] = !!passed(x); });
    return { repeat: u.repeat && u.repeat.total || 0, exam: b ? b.pct : 0, passed: k.analyst || k.dev || k.dba, kinds: k };
  };

  /* ================= Поиск по курсу ================= */
  var index = null, indexFor = '';
  function norm(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е'); }
  // слова запроса; у русских отбрасываем окончание: «последний» находит и «последнего»
  function query(q) { return norm(q).split(/\s+/).filter(Boolean).map(function (w) { return /^[а-я]{5,}$/.test(w) ? w.slice(0, Math.max(4, w.length - 2)) : w; }); }
  function build() {
    // ищем по всем модулям выбранных баз, даже если их нет в направлении ученика, и по всему справочнику
    var out = [], packs = A.activePacks(); indexFor = packs.map(function (p) { return p.id; }).join();
    function add(type, icon, title, sub, text, href, go) { out.push({ type: type, icon: icon, title: title, sub: sub, text: plain(text), href: href, go: go, nt: norm(title), nx: norm(plain(text)) }); }
    packs.forEach(function (p) {
      var many = packs.length > 1 ? p.title + ' · ' : '';
      A.packModules(p).forEach(function (m) {
        add('Уроки', 'layers', 'Модуль ' + m.num + '. ' + m.title, many + 'модуль', (m.short || '') + ' ' + (m.goal || ''), A.modHref(m));
        m.lessons.forEach(function (l, i) {
          l.steps.forEach(function (s, k) { add('Уроки', 'course', l.title, many + 'модуль ' + m.num + ', урок ' + (i + 1) + ', шаг ' + (k + 1) + (s.title ? ' — ' + s.title : ''), [s.title, s.html, s.after, s.t === 'example' ? s.sql : ''].join(' '), A.lessonHref(m, i, k)); out[out.length - 1].one = l.id; });
          if (G.Scenes && G.Scenes.title('lessons', l.id)) add('Анимации', 'film', G.Scenes.title('lessons', l.id), many + 'к уроку «' + l.title + '»', l.title, null, function () { G.Scenes.open('lessons', l.id); });
        });
      });
      p.tables.forEach(function (t) { add('Таблицы', 'table', t.name, 'база ' + p.dbName, (t.title || '') + ': ' + t.cols.map(function (c) { return c[0] + (c[2] ? ' — ' + c[2] : ''); }).join(', '), '#/schema/' + p.id); });
    });
    if (G.Docs) G.Docs.search().forEach(function (d) { add('Справочник', 'book', d.title, d.sub, d.text, d.href); out[out.length - 1].nt += ' ' + norm(d.sub); });
    (G.CHEAT || []).forEach(function (sec, i) { sec.items.forEach(function (it) { add('Справочник', 'list', it.h, 'шпаргалка: ' + sec.title, it.sql + ' ' + (it.note || ''), null, function () { A.go('#/cheat'); setTimeout(function () { var e = U.qs('#cs' + i); if (e) e.scrollIntoView(); }, 150); }); }); });
    St.tasks().forEach(function (x) { if (x.t.title) add('Задачи', 'edit', x.t.title, x.from + (A.isDone(x.t.id) ? ' · решена' : ''), plain(x.t.text) + ' ' + (x.t.tags || []).join(' '), x.href); });
    ((G.GUIDE && G.GUIDE.help && G.GUIDE.help.faq) || []).forEach(function (q) { add('Помощь', 'help', q[0], 'частые вопросы', q[1], '#/help'); });
    return out;
  }
  St.find = function (q) {
    var words = query(q); if (!words.length) return [];
    if (!index || indexFor !== A.activePacks().map(function (p) { return p.id; }).join()) index = build();
    var seen = {};
    return index.map(function (x) {
      var s = 0;
      for (var i = 0; i < words.length; i++) { var a = x.nt.indexOf(words[i]), b = x.nx.indexOf(words[i]); if (a < 0 && b < 0) return null; s += a === 0 ? 12 : a > 0 ? 8 : 0; if (b >= 0) s += /[a-zа-я0-9_]/.test(x.nx[b - 1] || ' ') ? 1 : 3; }
      return { x: x, s: s };
    }).filter(Boolean).sort(function (a, b) { return b.s - a.s; }).filter(function (r) { if (!r.x.one) return true; if (seen[r.x.one]) return false; return (seen[r.x.one] = 1); }).map(function (r) { return r.x; });
  };
  function mark(s, words) {
    var out = h('span'), low = norm(s), i = 0;
    while (i < s.length) {
      var best = -1, len = 0; words.forEach(function (w) { var k = low.indexOf(w, i); if (k >= 0 && (best < 0 || k < best)) { best = k; len = w.length; } });
      if (best < 0) { out.appendChild(document.createTextNode(s.slice(i))); break; }
      out.appendChild(document.createTextNode(s.slice(i, best))); out.appendChild(h('mark', s.substr(best, len))); i = best + len;
    }
    return out;
  }
  function snippet(x, words) { var p = -1; words.forEach(function (w) { var k = x.nx.indexOf(w); if (k >= 0 && (p < 0 || k < p)) p = k; }); if (p < 0) return x.text.slice(0, 90); var a = Math.max(0, p - 34); return (a ? '…' : '') + x.text.slice(a, a + 110) + (a + 110 < x.text.length ? '…' : ''); }
  St.search = function () {
    if (!A.user || U.qs('.search-modal')) return;
    var inp = h('input.inp.search-inp', { type: 'search', placeholder: 'Например: COALESCE, последний день месяца', 'aria-label': 'Поиск по курсу', autocomplete: 'off', spellcheck: 'false' }), list = h('div.search-list'), at = -1, full = {};
    var m = U.modal('Поиск по курсу', h('div', inp, list), [{ text: 'Закрыть' }]); m.el.classList.add('search-modal', 'solid');
    function rows() { return U.qsa('.search-row', list); }
    function hint() { list.appendChild(h('div.search-hint', h('p.muted.small', 'Ищет по урокам, анимациям, справочнику, задачам и таблицам.'), h('div.chips', ['LEFT JOIN', 'NULL', 'EOMONTH', 'дубли', 'нарастающий итог'].map(function (w) { return h('button.chip', { type: 'button', onclick: function () { inp.value = w; full = {}; draw(); inp.focus(); } }, w); })))); }
    function draw() {
      U.clear(list); at = -1; var q = inp.value.trim(), words = query(q); if (q.length < 2) { hint(); return; }
      var res = St.find(q), by = {}; res.forEach(function (x) { (by[x.type] = by[x.type] || []).push(x); });
      if (!res.length) { list.appendChild(h('div.search-hint', h('p', 'Ничего не нашлось. Попробуйте другое слово или его часть.'))); return; }
      ['Уроки', 'Анимации', 'Справочник', 'Задачи', 'Таблицы', 'Помощь'].forEach(function (type) {
        var l = by[type]; if (!l) return; var n = full[type] ? 40 : 4;
        list.appendChild(h('div.search-cap', type, h('span', String(l.length))));
        l.slice(0, n).forEach(function (x) { list.appendChild(h('button.search-row', { type: 'button', onclick: function () { m.close(); if (x.go) x.go(); else A.go(x.href); } }, h('span.sr-ic', I(x.icon, 18)), h('span.sr-t', h('b', mark(x.title, words)), h('small', x.sub), x.text ? h('small.sr-x', mark(snippet(x, words), words)) : null))); });
        if (l.length > n) list.appendChild(h('button.search-more', { type: 'button', onclick: function () { full[type] = 1; draw(); } }, 'Показать ещё ' + Math.min(36, l.length - n)));
      });
    }
    function move(d) { var r = rows(); if (!r.length) return; at = (at + d + r.length) % r.length; r.forEach(function (e, i) { e.classList.toggle('on', i === at); }); r[at].scrollIntoView({ block: 'nearest' }); }
    inp.addEventListener('input', U.debounce(function () { full = {}; draw(); }, 120));
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'ArrowDown') move(1); else if (ev.key === 'ArrowUp') move(-1); else if (ev.key === 'Enter') { var r = rows(); if (r.length) r[Math.max(0, at)].click(); } else return; ev.preventDefault(); });
    draw(); setTimeout(function () { inp.focus(); }, 30);
  };
  document.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.code === 'KeyK' || e.key === 'k')) { if (!A.user || U.qs('.modal-ov')) return; e.preventDefault(); St.search(); } });

  /* ================= Сообщить об ошибке ================= */
  St.REPO = 'https://github.com/kutya001/SQL-Study';
  // ctx: { task, title, sql } — о чём сообщение; имя ученика и прогресс в текст не попадают
  St.report = function (ctx) {
    ctx = ctx || {};
    var kinds = ['Ошибка в задаче', 'Непонятно написано', 'Что-то не работает', 'Идея'], kind = ctx.task ? 0 : 2, ta = h('textarea.inp.rep-t', { rows: 5, placeholder: 'Что не так? Что вы ожидали увидеть?', 'aria-label': 'Описание' }), withSql = h('input', { type: 'checkbox', checked: true }), seg = h('div.chips');
    kinds.forEach(function (k, i) { seg.appendChild(h('button.chip' + (i === kind ? '.on' : ''), { type: 'button', onclick: function () { kind = i; U.qsa('.chip', seg).forEach(function (b, j) { b.classList.toggle('on', j === i); }); } }, k)); });
    function text() {
      var br = (navigator.userAgent.match(/(Edg|OPR|Firefox|Chrome|Version)\/[\d.]+/g) || []).slice(0, 2).join(' ');
      return [ta.value.trim() || '(без описания)', '', '— — —', ctx.task ? 'Задача: ' + ctx.task + (ctx.title ? ' «' + ctx.title + '»' : '') : 'Страница: ' + (location.hash || '#/home'), 'Версия курса: ' + A.version, 'Браузер: ' + br].concat(ctx.sql && withSql.checked ? ['', 'Запрос:', '```sql', ctx.sql.slice(0, 2500), '```'] : []).join('\n');
    }
    var w = U.modal('Сообщить об ошибке', h('div', seg, ta, ctx.sql ? h('label.check', withSql, ' Приложить мой запрос') : null, h('p.muted.small', 'На GitHub нужна учётная запись, и сообщение там видно всем. Другой способ — скопировать текст и отправить преподавателю. Ваше имя и прогресс в текст не попадают.')), [
      { text: 'Скопировать текст', onclick: function () { U.copy(kinds[kind] + '\n\n' + text()).then(function (ok) { U.toast(ok ? 'Текст скопирован' : 'Скопировать не удалось', ok ? 'ok' : 'warn'); }); return false; } },
      { text: 'Открыть на GitHub', primary: true, onclick: function () { window.open(St.REPO + '/issues/new?title=' + encodeURIComponent(kinds[kind] + (ctx.task ? ': ' + ctx.task : '')) + '&body=' + encodeURIComponent(text()), '_blank', 'noopener'); return false; } }]);
    w.el.classList.add('solid'); setTimeout(function () { ta.focus(); }, 30);
  };
  var foot = U.qs('#foot');
  if (foot) { foot.appendChild(document.createTextNode(' · ')); foot.appendChild(h('button.ver-link', { type: 'button', title: 'Написать об ошибке или предложить идею', onclick: function () { St.report(); } }, 'сообщить об ошибке')); }
})(window);
