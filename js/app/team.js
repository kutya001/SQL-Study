/* Сводка по группе (для преподавателя): итоги, прогресс по модулям, трудные задачи, кому нужна помощь.
   Данные — файлы прогресса учеников; ничего никуда не отправляется. */
(function (G) {
  'use strict';
  var U = G.U, h = U.h, A = G.App, I = G.Icon, P = G.Packs, S = G.Store, DAY = 864e5;
  function done(u, id) { return !!(u.items && u.items[id] && u.items[id].ok); }
  function pct(a, b) { return b ? Math.round(a * 100 / b) : 0; }
  function modPct(u, m) { var ls = m.lessons.filter(function (l) { return u.lessons && u.lessons[l.id] && u.lessons[l.id].done; }).length, hw = (m.homework || []).filter(function (t) { return done(u, t.id); }).length; return pct(ls + hw, m.lessons.length + (m.homework || []).length); }
  function lastSeen(u) { return Date.parse(u.lastSeen || u.updated || 0) || 0; }
  function csv(name, cols, rows) { U.download(name, '\uFEFF' + [cols].concat(rows).map(function (r) { return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(';'); }).join('\r\n'), 'text/csv;charset=utf-8'); }

  /* ---- расчёты: отдельно от страницы, их проверяет tools/ui-smoke.py ---- */
  var Team = G.Team = {};
  // Трудные задачи: доля решивших с первой попытки и среднее число попыток среди тех, кто пробовал
  Team.hard = function (users) {
    return G.Study.tasks(P.all()).map(function (x) {
      var n = 0, ok = 0, first = 0, tries = 0, sol = 0;
      users.forEach(function (u) { var it = u.items && u.items[x.t.id]; if (!it || !(it.tries || it.usedSolution)) return; n++; tries += it.tries || 0; if (it.ok) ok++; if (it.firstTry && !it.usedSolution) first++; if (it.usedSolution) sol++; });
      return n ? { x: x, n: n, ok: ok, first: pct(first, n), avg: Math.round(tries * 10 / n) / 10, sol: sol, bad: (n - first) / n + (n - ok) / n } : null;
    }).filter(function (r) { return r && r.first < 100; }).sort(function (a, b) { return b.bad - a.bad || b.avg - a.avg || b.n - a.n; });
  };
  // Темы: по всем задачам модуля вместе
  Team.topics = function (users, mods) {
    var all = G.Study.tasks(P.all());
    return mods.map(function (m) {
      var n = 0, first = 0, tries = 0; all.forEach(function (x) { if (x.m !== m.id) return; users.forEach(function (u) { var it = u.items && u.items[x.t.id]; if (!it || !it.tries) return; n++; tries += it.tries; if (it.firstTry && !it.usedSolution) first++; }); });
      return { m: m, n: n, first: pct(first, n), avg: n ? Math.round(tries * 10 / n) / 10 : 0 };
    });
  };
  // Кому нужна помощь: давно не заходил, застрял на задаче, часто открывает решения
  Team.stuck = function (users) {
    var tasks = {}; G.Study.tasks(P.all()).forEach(function (x) { tasks[x.t.id] = x; });
    return users.map(function (u) {
      var why = [], days = Math.floor((Date.now() - lastSeen(u)) / DAY), at = A.allLessons(A.trackModules(u)).filter(function (x) { return !(u.lessons && u.lessons[x.l.id] && u.lessons[x.l.id].done); })[0];
      if (!at) return null;
      if (days >= 7) why.push('не заходил ' + days + ' ' + U.plural(days, 'день', 'дня', 'дней'));
      Object.keys(u.items || {}).forEach(function (id) { var it = u.items[id]; if (!it.ok && it.tries >= 4 && tasks[id]) why.push('не решается «' + (tasks[id].t.title || id) + '»: попыток ' + it.tries); });
      var ok = Object.keys(u.items || {}).filter(function (id) { return u.items[id].ok && tasks[id]; }), sol = ok.filter(function (id) { return u.items[id].usedSolution; }).length;
      if (ok.length >= 10 && sol * 3 > ok.length) why.push('открывает решения в ' + pct(sol, ok.length) + '% задач');
      return why.length ? { u: u, why: why.slice(0, 4), at: at, days: days } : null;
    }).filter(Boolean).sort(function (a, b) { return b.why.length - a.why.length || b.days - a.days; });
  };

  A.route(/^#\/team$/, function (view) {
    var page = h('div.page', h('h1', 'Сводка по группе'), h('div.intro-row', h('p.muted', 'Прогресс учеников: из папки прогресса или из загруженных файлов.'), U.info('Как собрать сводку', function () {
      return h('div', h('p', 'Каждый ученик скачивает свой файл: Профиль → «Резервная копия в файл». Соберите файлы в одну папку и загрузите сюда.'), h('p', 'Если курс открыт из общей папки, ученики появятся сами. Данные остаются на вашем компьютере.'));
    })));
    view.appendChild(page);
    var holder = h('div'), tabs = h('div.chips.team-tabs', { 'data-guide': 'team-tabs' }), extra = {}, users = [], tab = 0;
    var filesInp = h('input', { type: 'file', multiple: true, accept: '.json,application/json', style: { display: 'none' } }), dirInp = h('input', { type: 'file', webkitdirectory: true, multiple: true, style: { display: 'none' } });
    async function addFiles(files) {
      var n = 0, list = Array.prototype.slice.call(files);   // копия списка: поле выбора очищается раньше, чем файлы прочитаны
      for (var i = 0; i < list.length; i++) { if (!/\.json$/i.test(list[i].name)) continue; try { var d = JSON.parse(await list[i].text()); if (d && d.id && d.items) { extra[d.id] = d; n++; } } catch (e) { } }
      U.toast('Загружено файлов прогресса: ' + n, n ? 'ok' : 'warn'); load();
    }
    filesInp.addEventListener('change', function () { addFiles(filesInp.files); filesInp.value = ''; }); dirInp.addEventListener('change', function () { addFiles(dirInp.files); dirInp.value = ''; });
    page.appendChild(h('div.row-btns', { 'data-guide': 'team-files' }, h('button.btn', { onclick: function () { filesInp.click(); } }, I('upload', 17), 'Загрузить файлы прогресса (.json)'), h('button.btn', { onclick: function () { dirInp.click(); } }, I('folder', 17), 'Выбрать папку с файлами'), filesInp, dirInp));
    page.appendChild(tabs); page.appendChild(holder);
    var VIEWS = [['Итоги', totals], ['По модулям', heat], ['Трудные задачи', hard], ['Кому помочь', stuck]];
    async function load() {
      var all = {}, add = function (u) { if (!u || !u.id) return; var c = all[u.id]; if (!c || String(u.updated || '') > String(c.updated || '')) all[u.id] = u; };
      (await S.listUsers()).forEach(add); if (S.mode !== 'fs' && S.dir) (await S.folderUsers()).forEach(add); Object.keys(extra).forEach(function (k) { add(extra[k]); });
      users = Object.keys(all).map(function (k) { return all[k]; }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
      draw();
    }
    function draw() {
      U.clear(tabs); U.clear(holder);
      if (!users.length) { holder.appendChild(h('p.muted', 'Пока нет данных. Загрузите файлы прогресса учеников.')); return; }
      VIEWS.forEach(function (v, i) { tabs.appendChild(h('button.chip' + (i === tab ? '.on' : ''), { type: 'button', 'aria-pressed': String(i === tab), onclick: function () { tab = i; draw(); } }, v[0])); });
      VIEWS[tab][1]();
    }
    // Модули, которые изучает хотя бы один ученик группы: у каждого — свои, по направлению
    var packs = P.all(), all = A.packModules(A.pack('bank'));
    function groupMods() { return all.filter(function (m) { return users.some(function (u) { return A.trackModules(u).indexOf(m) >= 0; }); }); }
    function examText(u) {
      return G.Study.kinds().map(function (k) { var b = G.Study.best(u, k); return b ? (k === 'analyst' ? '' : G.COURSE.trackById(k).title + ': ') + b.pct + '%' + (b.pass ? ' сдан' : '') : ''; }).filter(Boolean).join(', ') || '—';
    }
    function totals() {
      var tracks = users.some(function (u) { return A.trackChosen(u) && A.track(u).id !== 'analyst'; }), packTasks = function (p, u) { var ids = A.myTrainer(p, u).map(function (t) { return t.id; }); p.sets.forEach(function (s) { s.tasks.forEach(function (t) { ids.push(t.id); }); }); return ids; };
      var cols = ['Сотрудник', 'Отдел'].concat(tracks ? ['Направление'] : [], ['XP', 'Ранг', 'Решено задач', 'Уроки', 'ДЗ', 'Экзамен', 'Задачи по базам', 'Изучает базы', 'Обновлено']);
      var rows = users.map(function (u) {
        var bankMods = A.trackModules(u), lessonsAll = A.allLessons(bankMods), ld = lessonsAll.filter(function (x) { return u.lessons && u.lessons[x.l.id] && u.lessons[x.l.id].done; }).length, hw = 0, hwAll = 0, act = P.activeIds(u);
        bankMods.forEach(function (m) { (m.homework || []).forEach(function (t) { hwAll++; if (done(u, t.id)) hw++; }); });
        return [u.name, u.dept || ''].concat(tracks ? [A.track(u).title] : [], [String(u.xp || 0), A.rank(u.xp || 0).name, String((u.stats && u.stats.solved) || 0), ld + '/' + lessonsAll.length, hw + '/' + hwAll, examText(u),
          packs.map(function (p) { var ids = packTasks(p, u); return p.dbName + ' ' + ids.filter(function (id) { return done(u, id); }).length + '/' + ids.length; }).join(', '), packs.filter(function (p) { return act.indexOf(p.id) >= 0; }).map(function (p) { return p.title; }).join(', '), U.fmtDate(u.updated)]);
      });
      holder.appendChild(G.Grid.table(cols, rows, null, { max: 1000 }));
      holder.appendChild(h('div.row-btns', h('button.btn', { onclick: function () { csv('svodka_po_gruppe.csv', cols, rows); } }, 'Скачать CSV для Excel')));
    }
    function heat() {
      var bankMods = groupMods();
      holder.appendChild(h('p.muted', 'Сколько процентов уроков и домашних заданий модуля сделано. Наведите на номер, чтобы увидеть тему.'));
      var avg = bankMods.map(function (m) { var l = users.filter(function (u) { return A.trackModules(u).indexOf(m) >= 0; }); return Math.round(l.reduce(function (s, u) { return s + modPct(u, m); }, 0) / l.length); });
      function cell(v, off) { var e = h('td.th-c' + (off ? '.off' : ''), off && !v ? { title: 'Модуля нет в направлении ученика' } : {}, v ? String(v) : ''); e.style.setProperty('--v', v / 100); if (v >= 60) e.classList.add('hi'); return e; }
      holder.appendChild(h('div.team-heat', h('table', h('thead', h('tr', h('th', 'Ученик'), bankMods.map(function (m) { return h('th', { title: m.num + '. ' + m.title }, String(m.num)); }))),
        h('tbody', users.map(function (u) { return h('tr', h('th', u.name), bankMods.map(function (m) { return cell(modPct(u, m), A.trackModules(u).indexOf(m) < 0); })); }), h('tr.avg', h('th', 'В среднем'), avg.map(function (v) { return cell(v); }))))));
      holder.appendChild(h('h3', 'Какие темы даются труднее'));
      var tp = Team.topics(users, bankMods).filter(function (t) { return t.n >= 3; }).sort(function (a, b) { return a.first - b.first; });
      if (!tp.length) { holder.appendChild(h('p.muted', 'Пока мало решённых задач, чтобы сравнивать темы.')); return; }
      holder.appendChild(h('div.team-bars', tp.map(function (t) { var b = h('i'); b.style.width = t.first + '%'; return h('a.team-bar', { href: A.modHref(t.m) }, h('span.tb-n', t.m.num + '. ' + t.m.title), h('span.tb-b', b), h('span.tb-v', t.first + '%')); })));
      holder.appendChild(h('p.muted.small', 'Полоса — доля задач, решённых с первой попытки и без просмотра решения. Чем она короче, тем труднее тема.'));
    }
    function hard() {
      var l = Team.hard(users).slice(0, 30), cols = ['Задача', 'Где', 'Пробовали', 'Решили', 'С первой попытки', 'Попыток в среднем', 'Открыли решение'];
      if (!l.length) { holder.appendChild(h('p.muted', 'Трудных задач пока нет: всё решается с первой попытки.')); return; }
      holder.appendChild(h('p.muted', 'Задачи, которые группа реже всего решает с первой попытки. Их стоит разобрать вместе.'));
      holder.appendChild(h('div.lesson-list', l.slice(0, 10).map(function (r, i) { return h('a.lesson-row', { href: r.x.href }, h('span.lr-n', String(i + 1)), h('div.lr-main', h('div.lr-t', r.x.t.title || r.x.t.id), h('div.muted.small', r.x.from + ' · с первой попытки ' + r.first + '% · попыток в среднем ' + String(r.avg).replace('.', ',') + (r.n > r.ok ? ' · не решили ' + (r.n - r.ok) + ' из ' + r.n : ''))), h('span.lr-go', 'открыть')); })));
      holder.appendChild(h('div.row-btns', h('button.btn', { onclick: function () { csv('trudnye_zadachi.csv', cols, l.map(function (r) { return [r.x.t.title || r.x.t.id, r.x.from, r.n, r.ok, r.first + '%', String(r.avg).replace('.', ','), r.sol]; })); } }, 'Скачать CSV для Excel')));
    }
    function stuck() {
      var l = Team.stuck(users);
      if (!l.length) { holder.appendChild(h('div.card.pad.center.st-empty', I('check-circle', 34), h('h3', 'Все идут ровно'), h('p.muted', 'Нет тех, кто давно не заходил или застрял на задаче.'))); return; }
      holder.appendChild(h('p.muted', 'Кто не заходил неделю и дольше, застрял на задаче или часто открывает решения.'));
      holder.appendChild(h('div.team-help', l.map(function (r) { return h('div.card.pad', h('b', r.u.name), r.u.dept ? h('span.muted.small', ' · ' + r.u.dept) : null, h('ul', r.why.map(function (w) { return h('li', w); })), h('div.muted.small', 'Остановился: модуль ' + r.at.m.num + ', урок ' + (r.at.i + 1) + ' «' + r.at.l.title + '»')); })));
    }
    load();
  });
})(window);
