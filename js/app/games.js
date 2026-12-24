/* Игры (глобальный объект Games): раздел #/games и сами игры #/play/….
   Содержание — content/games.js, общая логика без интерфейса — js/app/gamecore.js.

   Прогресс игр хранится отдельно от прогресса курса, в поле user.games. Уроки, задания и модули
   (user.lessons, user.items, user.modulesDone) игры НЕ читают на запись и не меняют:
     games = { v, m: { m01: { stars, plays, test, cross, crossN, cw, pairs, cards } }, seen: { idЗадания: 1 },
               miss: { idЗадания: 1 }, box: { 'm01|SELECT': [коробка, день] }, day: { d, xp, warm }, blitz, total, sound }
   Поля могут отсутствовать: у учеников, начавших до появления игр, раздел просто пустой. */
(function (G) {
  'use strict';
  var U = G.U, h = U.h, I = G.Icon, A = G.App, K = G.GameCore, D = G.GAMES || { modules: {}, tables: {} };
  var Games = G.Games = {};
  var ROUND = 8, TEST = 10, LIVES = 5, REPEAT_CAP = 40;
  var XP = { round: 20, star: 5, cards: 5, pairs: 5, cross: 25, test: 30, blitz: 5, warm: 15, miss: 5, repeat: 3 };

  /* ---------------- состояние ---------------- */
  function state() {
    var u = A.user; if (!u) return null;
    var g = u.games; if (!g || typeof g !== 'object' || Array.isArray(g)) g = u.games = { v: 1 };
    ['m', 'seen', 'miss', 'box'].forEach(function (k) { if (!g[k] || typeof g[k] !== 'object') g[k] = {}; });
    if (!g.day || g.day.d !== U.today()) g.day = { d: U.today(), xp: 0, warm: false };
    return g;
  }
  function peek() { return (A.user && A.user.games) || {}; }
  function rec(id) { var g = state(); return g.m[id] || (g.m[id] = {}); }
  Games.stats = function () {
    var m = peek().m || {}, ids = Object.keys(m), n = function (f, l) { return (l || ids).filter(function (k) { return D.modules[k] && m[k] && f(m[k]); }).length; }, my = mods().map(function (x) { return x.id; });
    return { total: peek().total || 0, blitz: peek().blitz || 0, played: n(function (r) { return r.stars > 0; }), perfect: n(function (r) { return r.stars >= 3; }), cross: n(function (r) { return r.cross; }), tests: n(function (r) { return r.test >= 80; }, my), all: my.length };
  };
  // Модули направления ученика, у которых есть игры, и все такие модули курса (играть можно в любой)
  function mods() { return A.trackModules().filter(function (m) { return D.modules[m.id]; }); }
  function allMods() { return A.packModules(A.pack('bank')).filter(function (m) { return D.modules[m.id]; }); }
  function modOf(id) { return allMods().filter(function (m) { return m.id === id; })[0]; }
  // Модули, которые ученик уже начал (для разминки и блица); первые два — всегда
  function studied() {
    var g = peek();
    var first = mods().slice(0, 2);
    return allMods().filter(function (m) { return first.indexOf(m) >= 0 || m.lessons.some(function (l) { var s = A.user.lessons[l.id]; return s && s.visited; }) || (g.m && g.m[m.id] && g.m[m.id].stars); });
  }
  function current() { var l = mods(), i = l.filter(function (m) { return !((peek().m || {})[m.id] || {}).stars; })[0]; return i || l[l.length - 1]; }
  // XP: полностью — за первое прохождение, за повторы — немного и не больше REPEAT_CAP в день
  function reward(first, amount, why) {
    var g = state(), n = amount;
    if (!first) { n = Math.max(0, Math.min(XP.repeat, REPEAT_CAP - g.day.xp)); g.day.xp += n; }
    g.total = (g.total || 0) + 1;
    if (n) A.addXP(n, why);
    A.afterProgress();
    return n;
  }
  function allTasks(ids) {
    var out = [];
    ids.forEach(function (id) { D.modules[id].tasks.forEach(function (t) { out.push({ id: K.taskId(id, t), mod: id, t: t }); }); });
    return out;
  }

  /* ---------------- мелочи ---------------- */
  function calm() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function rich(s) { return U.esc(s || '').replace(/`([^`]+)`/g, '<code>$1</code>'); }
  function txt(s) { return h('span', { html: rich(s) }); }
  function sqlEl(s, tag) { return h(tag || 'code.g-sql', { html: (G.highlightSQL ? G.highlightSQL(s) : U.esc(s)).replace(/\n$/, '') }); }
  function anim(el, frames, opts) { if (calm() || !el.animate) return null; return el.animate(frames, opts); }
  function shake(el) { anim(el, [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 320 }); }
  function pop(el) { anim(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.09)' }, { transform: 'scale(1)' }], { duration: 260 }); }
  // Плавное перемещение: запомнить места, изменить страницу, доехать до новых мест
  function flip(root, change) {
    var was = [], list = U.qsa('.g-chip', root);
    list.forEach(function (e) { was.push(e.getBoundingClientRect()); });
    change();
    list.forEach(function (e, i) {
      if (!root.contains(e)) return;
      var r = e.getBoundingClientRect(), dx = was[i].left - r.left, dy = was[i].top - r.top;
      if (dx || dy) anim(e, [{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 230, easing: 'cubic-bezier(.22,.8,.26,1)' });
    });
  }
  // Звуки — короткие ноты, без файлов; по умолчанию выключены
  var ac = null;
  function sound(kind) {
    if (!peek().sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      var seq = { ok: [660, 880], bad: [220, 180], tap: [520], win: [523, 659, 784, 1047] }[kind] || [440];
      seq.forEach(function (f, i) {
        var o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + i * 0.09;
        o.type = kind === 'bad' ? 'triangle' : 'sine'; o.frequency.value = f;
        v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.12, t + 0.015); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        o.connect(v); v.connect(ac.destination); o.start(t); o.stop(t + 0.22);
      });
    } catch (e) { }
  }
  function confetti() {
    if (calm()) return;
    var c = h('canvas.g-confetti'), x, W = c.width = window.innerWidth, H = c.height = window.innerHeight, cols = ['#2f7fe6', '#12b886', '#f59f00', '#e8590c', '#15aabf', '#82c91e'], ps = [], t0 = performance.now();
    document.body.appendChild(c); x = c.getContext('2d');
    for (var i = 0; i < 110; i++) ps.push({ x: W / 2 + (Math.random() - .5) * W * .5, y: H * .32, vx: (Math.random() - .5) * 11, vy: -Math.random() * 11 - 3, a: Math.random() * 6, s: 5 + Math.random() * 6, c: cols[i % cols.length] });
    (function step(t) {
      var k = (t - t0) / 1900;
      if (k >= 1) { c.remove(); return; }
      x.clearRect(0, 0, W, H); x.globalAlpha = k < .7 ? 1 : (1 - k) / .3;
      ps.forEach(function (p) { p.x += p.vx; p.y += p.vy; p.vy += .35; p.vx *= .985; p.a += .14; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); });
      requestAnimationFrame(step);
    })(t0);
  }
  function stars(n, size) { return h('span.g-stars', { 'aria-label': 'Звёзд: ' + (n || 0) + ' из 3' }, [1, 2, 3].map(function (i) { return h('i' + (i <= (n || 0) ? '.on' : ''), I('star', size || 16)); })); }

  /* ---------------- перетаскивание (мышь и палец); нажатие без сдвига остаётся обычным click ---------------- */
  // o.zones() — куда можно бросить; o.drop(zone, x, y) — бросили
  function drag(el, o) {
    var sx, sy, on = false, zone = null, moved = false;
    el.classList.add('g-drag');
    function over(x, y) {
      var hit = null;
      o.zones().forEach(function (z) { var r = z.getBoundingClientRect(); if (x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6) hit = z; });
      if (hit !== zone) { if (zone) zone.classList.remove('over'); zone = hit; if (zone) zone.classList.add('over'); }
    }
    el.addEventListener('pointerdown', function (e) { if (e.button || el.disabled || el.classList.contains('lock')) return; on = true; moved = false; sx = e.clientX; sy = e.clientY; try { el.setPointerCapture(e.pointerId); } catch (x) { } });   // захват сразу: при быстром движении указатель уходит с блока раньше первого события
    el.addEventListener('pointermove', function (e) {
      if (!on) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved) { if (Math.abs(dx) + Math.abs(dy) < 7) return; moved = true; el.classList.add('dragging'); }
      el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(1.5deg)';
      over(e.clientX, e.clientY);
      e.preventDefault();
    });
    function end(e, cancel) {
      if (!on) return; on = false;
      if (!moved) return;
      el.classList.remove('dragging');
      var z = zone; if (zone) zone.classList.remove('over'); zone = null;
      if (z && !cancel) { o.drop(z, e.clientX, e.clientY); el.style.transform = ''; }
      else { var t = el.style.transform; el.style.transform = ''; anim(el, [{ transform: t }, { transform: 'none' }], { duration: 200 }); }
      setTimeout(function () { moved = false; }, 0);
    }
    el.addEventListener('pointerup', function (e) { end(e); });
    el.addEventListener('pointercancel', function (e) { end(e, true); });
    el.addEventListener('click', function (e) { if (moved) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }
  function chip(label, code) { return h('button.g-chip' + (code ? '.code' : ''), { type: 'button' }, code ? sqlEl(label, 'span') : txt(label)); }

  /* ================= Задания =================
     Каждый вид: function (t, api) → { el, ready(), check() → true | false, answer (строка или элемент), solve() }.
     api.change() — ответ изменился; api.done(ok) — задание само завершилось (пары).
     solve() ставит верный ответ — этим пользуется проверка tools/ui-smoke.py. */
  var KIND = {};
  function options(list, right, api, code) {
    var pick = null, order = K.shuffle(list), box = h('div.g-opts');
    order.forEach(function (o, i) {
      box.appendChild(h('button.q-opt', { type: 'button', 'data-k': i + 1, onclick: function () { choose(i); } }, h('span.q-mark', String(i + 1)), code ? sqlEl(o, 'span') : txt(o)));
    });
    function choose(i) { pick = i; U.qsa('.q-opt', box).forEach(function (b, j) { b.classList.toggle('sel', j === i); }); sound('tap'); api.change(); }
    return {
      el: box, ready: function () { return pick !== null; }, solve: function () { choose(order.indexOf(right)); },
      check: function () {
        var ok = order[pick] === right;
        U.qsa('.q-opt', box).forEach(function (b, j) { b.disabled = true; b.classList.remove('sel'); if (order[j] === right) b.classList.add('good'); else if (j === pick) b.classList.add('bad'); });
        return ok;
      }
    };
  }
  KIND.q = function (t, api) { var o = options(t[2], t[2][0], api); o.title = t[1]; o.answer = t[2][0]; return o; };
  KIND.tf = function (t, api) {
    var o = options(['Верно', 'Неверно'], t[2] ? 'Верно' : 'Неверно', api);
    o.title = 'Верно или неверно?'; o.answer = t[2] ? 'Верно' : 'Неверно';
    o.el = h('div', h('div.g-say', txt(t[1])), o.el); return o;
  };
  KIND.res = function (t, api) {
    var right = '?', r = G.TSQL.execute(t[1], A.dbFor('bank'), A.execOpts('bank'));
    if (!r.error) right = K.show(r.results[r.results.length - 1].rows[0][0]);
    var o = options([right].concat(t[2]), right, api, false);
    o.title = 'Что вернёт запрос?'; o.answer = right;
    o.el = h('div', sqlEl(t[1], 'pre.g-code'), o.el); return o;
  };
  KIND.bug = function (t, api) {
    var pick = null, box = h('div.g-lines');
    t[2].forEach(function (s, i) { box.appendChild(h('button.g-line', { type: 'button', 'data-k': i + 1, onclick: function () { choose(i); } }, h('i', String(i + 1)), sqlEl(s, 'span'))); });
    function choose(i) { pick = i; U.qsa('.g-line', box).forEach(function (b, j) { b.classList.toggle('sel', i === j); }); sound('tap'); api.change(); }
    return {
      el: box, title: t[1], answer: 'строка ' + (t[3] + 1), ready: function () { return pick !== null; }, solve: function () { choose(t[3]); },
      check: function () { U.qsa('.g-line', box).forEach(function (b, j) { b.disabled = true; b.classList.remove('sel'); if (j === t[3]) b.classList.add('good'); else if (j === pick) b.classList.add('bad'); }); return pick === t[3]; }
    };
  };
  // Собери запрос: блоки из «кучи» — в строку
  KIND.build = function (t, api) {
    var parts = K.parts(t[2]), line = h('div.g-line-box'), pool = h('div.g-pool'), root = h('div', line, pool);
    var chips = K.mix(parts.concat(t[3] || [])).map(function (p) { var c = chip(p, true); c._v = p; return c; });
    chips.forEach(function (c) {
      pool.appendChild(c);
      c.addEventListener('click', function () { if (c.classList.contains('lock')) return; move(c, c.parentNode === pool ? line : pool); });
      drag(c, { zones: function () { return [line, pool]; }, drop: function (z, x, y) { move(c, z, z === line ? before(x, y, c) : null); } });
    });
    function before(x, y, self) {
      var kids = U.qsa('.g-chip', line).filter(function (k) { return k !== self; });
      for (var i = 0; i < kids.length; i++) { var r = kids[i].getBoundingClientRect(); if (y < r.top || (y <= r.bottom && x < r.left + r.width / 2)) return kids[i]; }
      return null;
    }
    function move(c, z, ref) { c.style.transform = ''; flip(root, function () { z.insertBefore(c, ref || null); }); sound('tap'); api.change(); }
    function values() { return U.qsa('.g-chip', line).map(function (c) { return c._v; }); }
    function rows(sql) {
      var T = G.TSQL, r, c, was;
      if (G.Live && !G.Live.ok(sql)) {   // команда меняет данные: сравниваем, что стало с копией базы
        c = G.Checker.copy(A.dbFor('bank'), A.execOpts('bank')); was = T.cloneDb(c.db);
        r = T.execute(sql, c.db, c.opts); return r.error ? null : JSON.stringify(T.dbDiff(was, c.db));
      }
      r = T.execute(sql, A.dbFor('bank'), A.execOpts('bank')); return r.error || !r.results.length ? null : JSON.stringify(r.results[r.results.length - 1].rows);
    }
    return {
      el: root, title: t[1], answer: sqlEl(parts.join(' ')), ready: function () { return values().length > 0; },
      solve: function () { chips.forEach(function (c) { pool.appendChild(c); }); parts.forEach(function (p) { line.appendChild(chips.filter(function (c) { return c._v === p && c.parentNode === pool; })[0]); }); api.change(); },
      check: function () {
        var v = values(), ok = v.join(' ') === parts.join(' ');
        // те же блоки в другом порядке, но запрос даёт тот же результат, — тоже верно
        if (!ok && v.slice().sort().join('|') === parts.slice().sort().join('|')) { var a = rows(v.join(' ')); ok = a !== null && a === rows(parts.join(' ')); }
        chips.forEach(function (c) { c.classList.add('lock'); }); line.classList.add(ok ? 'good' : 'bad');
        return ok;
      }
    };
  };
  // Вставь пропущенное
  KIND.gap = function (t, api) {
    var g = K.gaps(t[2]), code = h('div.g-code.g-gaps'), pool = h('div.g-pool'), root = h('div', code, pool), slots = [];
    g.text.forEach(function (p) { if (p === null) { var s = h('span.g-slot'); slots.push(s); code.appendChild(s); } else code.appendChild(sqlEl(p, 'span')); });
    var chips = K.mix(g.answers.concat(t[3] || [])).map(function (p) { var c = chip(p, true); c._v = p; return c; });
    function put(c, slot) {
      c.style.transform = '';
      flip(root, function () { var old = slot && slot.firstChild; if (old && old !== c) pool.appendChild(old); (slot || pool).appendChild(c); });
      sound('tap'); api.change();
    }
    chips.forEach(function (c) {
      pool.appendChild(c);
      c.addEventListener('click', function () { if (c.classList.contains('lock')) return; if (c.parentNode !== pool) put(c, null); else { var s = slots.filter(function (x) { return !x.firstChild; })[0]; if (s) put(c, s); } });
      drag(c, { zones: function () { return slots.concat([pool]); }, drop: function (z) { put(c, z === pool ? null : z); } });
    });
    return {
      el: root, title: t[1], answer: sqlEl(g.sql), ready: function () { return slots.every(function (s) { return s.firstChild; }); },
      solve: function () { slots.forEach(function (s, i) { put(chips.filter(function (c) { return c._v === g.answers[i] && c.parentNode === pool; })[0], s); }); },
      check: function () {
        var ok = true;
        slots.forEach(function (s, i) { var r = s.firstChild._v === g.answers[i]; ok = ok && r; s.classList.add(r ? 'good' : 'bad'); });
        chips.forEach(function (c) { c.classList.add('lock'); }); return ok;
      }
    };
  };
  // Отметь строки: WHERE как «турникет»
  KIND.rows = function (t, api) {
    var tb = D.tables[t[2]], r = G.TSQL.execute(K.rowsSql(tb, t[3]), A.dbFor('bank'), A.execOpts('bank'));
    var right = r.error ? [] : r.results[0].raw.map(function (x) { return Number(x[0]) === 1; }), sel = {}, touched = false;
    var body = h('div.g-rows'), info = h('div.g-rows-info');
    body.appendChild(h('div.g-row.head', { 'aria-hidden': 'true' }, h('span.g-tick'), tb.cols.map(function (c) { return h('span', c); })));
    var rows = tb.rows.map(function (row, i) {
      var b = h('button.g-row', { type: 'button', 'aria-pressed': 'false', onclick: function () { toggle(i); } }, h('span.g-tick', I('check', 14)), row.map(function (v) { return h('span' + (v === null ? '.null' : ''), v === null ? 'NULL' : v === '' ? "''" : String(v)); }));
      body.appendChild(b); return b;
    });
    function toggle(i) { sel[i] = !sel[i]; touched = true; rows[i].classList.toggle('sel', sel[i]); rows[i].setAttribute('aria-pressed', sel[i] ? 'true' : 'false'); sound('tap'); api.change(); }
    return {
      el: h('div', sqlEl('WHERE ' + t[3], 'pre.g-code'), body, info), title: t[1], answer: null, ready: function () { return touched; },
      solve: function () { right.forEach(function (x, i) { if (!!sel[i] !== x) toggle(i); }); },
      check: function () {
        var ok = true, n = 0;
        rows.forEach(function (b, i) {
          b.disabled = true; var hit = !!sel[i] === right[i]; ok = ok && hit; if (right[i]) n++;
          b.classList.remove('sel'); if (!hit) b.classList.add('wrong');
          setTimeout(function () { b.classList.add(right[i] ? 'pass' : 'out'); }, calm() ? 0 : 160 + i * 130);
        });
        info.textContent = 'WHERE пропустит строк: ' + n + ' из ' + rows.length;
        return ok;
      }
    };
  };
  // Разложи по корзинам
  function baskets(items, names, api, opt) {
    var pool = h('div.g-pool'), wrap = h('div.g-baskets'), root = h('div', pool, wrap), held = null;
    var bs = names.map(function (n) {
      var b = h('div.g-basket', { role: 'button', tabindex: '0', 'aria-label': 'Корзина: ' + n }, h('div.g-bn', txt(n), h('b.g-total')), h('div.g-bin'));
      b._n = n;
      b.addEventListener('click', function (e) { if (held && !e.target.closest('.g-chip')) place(held, b); });
      b.addEventListener('keydown', function (e) { if (e.target === b && held && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); place(held, b); } });
      wrap.appendChild(b); return b;
    });
    var chips = K.shuffle(items).map(function (it) { var c = chip(it.label, it.code); c._b = it.basket; c._it = it; return c; });
    function hold(c) { if (held) held.classList.remove('sel'); held = held === c ? null : c; if (held) held.classList.add('sel'); wrap.classList.toggle('wait', !!held); }
    function place(c, b) { c.style.transform = ''; if (held) hold(held); flip(root, function () { (b ? b.lastChild : pool).appendChild(c); }); sound('tap'); api.change(); }
    chips.forEach(function (c) {
      pool.appendChild(c);
      c.addEventListener('click', function (e) { e.stopPropagation(); if (c.classList.contains('lock')) return; if (c.parentNode !== pool) place(c, null); else hold(c); });
      drag(c, { zones: function () { return bs.concat([pool]); }, drop: function (z) { place(c, z === pool ? null : z); } });
    });
    return {
      el: root, ready: function () { return !pool.firstChild; },
      solve: function () { chips.forEach(function (c) { place(c, bs.filter(function (b) { return b._n === c._b; })[0]); }); },
      check: function () {
        var ok = true;
        chips.forEach(function (c) { var r = c.closest('.g-basket')._n === c._b; ok = ok && r; c.classList.add('lock', r ? 'good' : 'bad'); });
        if (opt && opt.after) setTimeout(function () { opt.after(bs, chips, ok); }, ok ? 250 : 900);
        return ok;
      }
    };
  }
  KIND.sort = function (t, api) {
    var items = [];
    t[2].forEach(function (b) { b[1].forEach(function (x) { items.push({ label: x, basket: b[0] }); }); });
    var o = baskets(items, t[2].map(function (b) { return b[0]; }), api);
    o.title = t[1]; o.answer = h('div', t[2].map(function (b) { return h('div', h('b', txt(b[0]), ': '), txt(b[1].join(', '))); })); return o;
  };
  // GROUP BY: строки — в корзины по ключу, затем каждая корзина сворачивается в одну строку с итогом
  KIND.group = function (t, api) {
    var tb = D.tables[t[2]], k = tb.cols.indexOf(t[3]), v = tb.cols.indexOf(t[4]), names = [], tot = {};
    var items = tb.rows.map(function (r) {
      var key = K.show(r[k]); if (names.indexOf(key) < 0) names.push(key);
      tot[key] = (tot[key] || 0) + (t[5] === 'COUNT' ? 1 : r[v]);
      return { label: tb.cols.map(function (c, i) { return K.show(r[i]); }).join(' · '), basket: key };
    });
    var o = baskets(items, names, api, { after: function (bs, chips) {
      // показать верную раскладку и посчитать итоги
      flip(o.el, function () { chips.forEach(function (c) { bs.filter(function (b) { return b._n === c._b; })[0].lastChild.appendChild(c); c.classList.remove('bad'); c.classList.add('good'); }); });
      bs.forEach(function (b) { b.classList.add('sum'); var e = U.qs('.g-total', b), n = tot[b._n], t0 = performance.now(); if (calm()) { e.textContent = n; return; } (function tick(now) { var q = Math.min(1, (now - t0) / 700); e.textContent = Math.round(n * q); if (q < 1) requestAnimationFrame(tick); else pop(e); })(t0); });
    } });
    o.title = t[1]; o.answer = names.map(function (n) { return n + ' — ' + tot[n]; }).join(', '); return o;
  };
  // Расставь по порядку: перетащить или нажать две карточки, чтобы поменять их местами
  KIND.order = function (t, api) {
    var box = h('div.g-order'), held = null, touched = false;
    var chips = K.mix(t[2]).map(function (s) { var c = chip(s); c._v = s; return c; });
    chips.forEach(function (c) {
      box.appendChild(c);
      c.addEventListener('click', function () {
        if (c.classList.contains('lock')) return;
        touched = true; api.change();
        if (!held) { held = c; c.classList.add('sel'); return; }
        var o = held; held = null; o.classList.remove('sel');
        if (o !== c) flip(box, function () { var m = document.createElement('i'); box.replaceChild(m, o); box.replaceChild(o, c); box.replaceChild(c, m); });
        sound('tap');
      });
      drag(c, { zones: function () { return [box]; }, drop: function (z, x, y) {
        var kids = U.qsa('.g-chip', box).filter(function (k) { return k !== c; }), ref = kids.filter(function (k) { var r = k.getBoundingClientRect(); return y < r.top + r.height / 2; })[0] || null;
        c.style.transform = ''; touched = true; flip(box, function () { box.insertBefore(c, ref); }); sound('tap'); api.change();
      } });
    });
    return {
      el: h('div', h('p.muted.small', 'Перетащите карточки или нажмите две, чтобы поменять их местами.'), box), title: t[1], answer: h('ol.g-ol', t[2].map(function (s) { return h('li', txt(s)); })),
      ready: function () { return touched; },
      solve: function () { touched = true; t[2].forEach(function (s) { box.appendChild(chips.filter(function (c) { return c._v === s; })[0]); }); api.change(); },
      check: function () { var ok = true; U.qsa('.g-chip', box).forEach(function (c, i) { var r = c._v === t[2][i]; ok = ok && r; c.classList.add('lock', r ? 'good' : 'bad'); }); return ok; }
    };
  };
  // Пары: нажать слева и справа или перетащить одну карточку на другую
  function pairBoard(pairs, done) {
    var L = h('div.g-col'), R = h('div.g-col'), held = null, left = pairs.length, bad = 0;
    function mk(col, text, i, side) {
      var c = chip(text); c._i = i; c._s = side; col.appendChild(c);
      c.addEventListener('click', function () { if (c.classList.contains('lock')) return; if (!held || held._s === side) { if (held) held.classList.remove('sel'); held = held === c ? null : c; if (held) c.classList.add('sel'); sound('tap'); } else { var a = held; held = null; a.classList.remove('sel'); test(a, c); } });
      drag(c, { zones: function () { return U.qsa('.g-chip:not(.lock)', side ? L : R); }, drop: function (z) { if (held) { held.classList.remove('sel'); held = null; } test(c, z); } });
      return c;
    }
    function test(a, b) {
      if (a._i === b._i) { [a, b].forEach(function (c) { c.classList.add('lock', 'good'); pop(c); }); sound('ok'); if (!--left) setTimeout(function () { done(bad); }, 350); }
      else { bad++; sound('bad'); [a, b].forEach(function (c) { c.classList.add('bad'); shake(c); setTimeout(function () { c.classList.remove('bad'); }, 420); }); }
    }
    var ls = K.shuffle(pairs.map(function (p, i) { return [p[0], i]; })).map(function (p) { return mk(L, p[0], p[1], 0); });
    var rs = K.shuffle(pairs.map(function (p, i) { return [p[1], i]; })).map(function (p) { return mk(R, p[0], p[1], 1); });
    return { el: h('div.g-pairs', L, R), solve: function () { ls.forEach(function (c) { if (!c.classList.contains('lock')) test(c, rs.filter(function (r) { return r._i === c._i; })[0]); }); } };
  }
  KIND.pairs = function (t, api) {
    var b = pairBoard(t[2], function (bad) { api.done(bad <= 1); });
    return { el: b.el, title: t[1], self: true, answer: null, ready: function () { return false; }, solve: b.solve, check: function () { return true; } };
  };

  /* ================= Каркас игры ================= */
  // Верхняя строка: закрыть, полоса прогресса, жизни или таймер, звук. Внизу — кнопка и пояснение.
  function shell(view, o) {
    var bar = h('div', { style: { width: '0%' } }), side = h('span.gp-side'), stage = h('div.gp-stage'), foot = h('div.gp-foot');
    var snd = h('button.icon-btn', { title: 'Звук', 'aria-label': 'Включить или выключить звук', onclick: function () { var g = state(); g.sound = !g.sound; A.save(); drawSnd(); sound('ok'); } });
    function drawSnd() { U.clear(snd).appendChild(I(peek().sound ? 'volume' : 'volume-off', 19)); }
    drawSnd();
    var root = h('div.page.gp', { 'data-guide': 'game' },
      h('div.gp-top', h('a.icon-btn', { href: o.back, title: 'Закончить игру', 'aria-label': 'Закончить игру' }, I('x', 20)), h('div.pbar.big.gp-bar', bar), side, snd), stage, foot);
    U.clear(view).appendChild(root);
    var key = function (e) { if (!alive()) { document.removeEventListener('keydown', key); return; } if (U.qs('.modal-ov') || U.qs('.guide') || e.ctrlKey || e.metaKey || e.altKey) return; if (sh.onkey) sh.onkey(e); };
    document.addEventListener('keydown', key);
    function alive() { return document.body.contains(root); }
    var sh = { root: root, stage: stage, foot: foot, side: side, alive: alive, onkey: null, progress: function (p) { bar.style.width = Math.round(p * 100) + '%'; } };
    return sh;
  }
  // Экран итога
  function finish(sh, o) {
    sh.onkey = null; sh.progress(1); U.clear(sh.stage); U.clear(sh.foot); sh.foot.className = 'gp-foot'; U.clear(sh.side);
    sh.stage.appendChild(h('div.gp-end', h('div.gp-badge' + (o.good ? '' : '.soft'), I(o.icon || (o.good ? 'trophy' : 'refresh'), 44)), o.stars !== undefined ? stars(o.stars, 34) : null,
      h('h1', o.title), h('p.muted', o.text), o.xp ? h('div.gp-xp', '+' + o.xp + ' XP') : null, o.extra || null,
      h('div.row-btns.center', o.again ? h('button.btn' + (o.next ? '' : '.primary') + '.lg', { onclick: o.again }, I('refresh', 18), 'Ещё раз') : null, o.next ? h('a.btn.primary.lg', { href: o.next[0] }, o.next[1]) : null, h('a.btn.ghost.lg', { href: o.back || '#/games' }, 'К играм'))));
    if (o.good) { confetti(); sound('win'); }
    window.scrollTo(0, 0);
    Games.cur = null;
  }
  var PRAISE = ['Верно!', 'Отлично!', 'Точно!', 'Так держать!', 'Именно так!'];

  /* Серия заданий: раунд, тест, разминка, работа над ошибками.
     o: { items, lives, retry (неверные вернутся в конец), quiet (без пояснений — тест), back, end(итог) } */
  function series(view, o) {
    var sh = shell(view, o), queue = o.items.slice(), total = queue.length, solved = 0, lives = o.lives || 0, bad = 0, combo = 0, log = [];
    if (!total) { finish(sh, { good: true, title: 'Здесь пусто', text: 'Заданий пока нет.', back: o.back }); return; }
    function side() {
      U.clear(sh.side);
      if (o.lives) sh.side.appendChild(h('span.gp-lives', { title: 'Осталось жизней: ' + lives, 'aria-label': 'Осталось жизней: ' + lives }, I('heart', 18), String(lives)));
      else sh.side.appendChild(h('span.gp-lives.n', (Math.min(solved + 1, total)) + '/' + total));
    }
    next();
    function next() {
      side(); sh.progress(solved / total);
      if (!queue.length) return o.end(sh, { total: total, bad: bad, log: log, ok: total - bad });
      if (o.lives && lives <= 0) return o.fail(sh);
      var it = queue.shift(), locked = false, btn, ex;
      U.clear(sh.stage); U.clear(sh.foot); sh.foot.className = 'gp-foot';
      ex = KIND[it.t[0]](it.t, { change: function () { if (btn) btn.disabled = locked || !ex.ready(); }, done: function (ok) { answer(ok); } });
      var m = modOf(it.mod);
      var card = h('div.gp-card', h('div.gp-cap', (it.again ? 'Ещё раз · ' : '') + (m ? 'Модуль ' + m.num + '. ' + m.title : '')), h('h2.gp-q', txt(ex.title)), ex.el);
      sh.stage.appendChild(card);
      anim(card, [{ opacity: 0, transform: 'translateX(36px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,.8,.26,1)' });
      btn = h('button.btn.primary.lg.gp-go', { disabled: true, onclick: go }, 'Проверить');
      if (!ex.self) sh.foot.appendChild(btn);
      function go() { if (locked) next(); else if (ex.ready()) answer(ex.check()); }
      function answer(ok) {
        if (locked) return; locked = true;
        var g = state(); log.push({ it: it, ok: ok, ex: ex });
        if (ok) { combo++; solved++; g.seen[it.id] = 1; if (o.clears || !it.again) delete g.miss[it.id]; sound('ok'); }
        else { combo = 0; if (!it.again) bad++; g.miss[it.id] = 1; sound('bad'); if (o.lives) lives--; if (o.retry) queue.push({ id: it.id, mod: it.mod, t: it.t, again: true }); else solved++; }
        A.save(); side(); sh.progress(solved / total);
        U.clear(sh.foot); btn = h('button.btn.primary.lg.gp-go', { onclick: next }, 'Дальше');
        if (!o.quiet) {
          sh.foot.className = 'gp-foot ' + (ok ? 'ok' : 'bad');
          sh.foot.appendChild(h('div.gp-fb', { role: 'status' }, h('b', I(ok ? 'check-circle' : 'x-circle', 20), ok ? PRAISE[Math.floor(Math.random() * PRAISE.length)] : 'Не совсем', ok && combo >= 3 ? h('span.gp-combo', I('flame', 14), combo + ' подряд') : null),
            !ok && ex.answer ? h('div.gp-ans', 'Верный ответ: ', typeof ex.answer === 'string' ? txt(ex.answer) : ex.answer) : null, expl(it.t) ? h('div', txt(expl(it.t))) : null));
          anim(sh.foot, [{ transform: 'translateY(24px)', opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 220 });
          if (!ok) shake(card);
        } else { sh.foot.className = 'gp-foot'; }
        sh.foot.appendChild(btn); btn.focus({ preventScroll: true });
      }
      sh.onkey = function (e) {
        if (e.key === 'Enter' && !(e.target && e.target.closest && e.target.closest('button, a, .g-basket'))) { e.preventDefault(); go(); }
        else if (!locked && /^[1-9]$/.test(e.key)) { var b = U.qs('[data-k="' + e.key + '"]', card); if (b) b.click(); }
      };
      Games.cur = { task: it, solve: ex.solve, kind: it.t[0], lives: lives };
      window.scrollTo(0, 0);
    }
  }
  function expl(t) { return { q: t[3], tf: t[3], res: t[3], build: t[4], gap: t[4], rows: t[4], sort: t[3], group: t[6], pairs: t[3], order: t[3], bug: t[4] }[t[0]] || ''; }

  /* ---------------- режимы ---------------- */
  var MODE = {};
  function backTo(id) { return id && D.modules[id] ? '#/games/' + id : '#/games'; }
  function nextAfter(id) { var l = mods(), i = l.map(function (m) { return m.id; }).indexOf(id); return l[i + 1] ? ['#/games/' + l[i + 1].id, 'Следующий модуль'] : null; }
  // Раунд: сначала новые и ошибочные задания, вперемешку по видам
  MODE.round = function (view, id) {
    var g = state(), list = K.shuffle(allTasks([id])).map(function (x) { return [g.miss[x.id] ? 0 : g.seen[x.id] ? 2 : 1, x]; }).sort(function (a, b) { return a[0] - b[0]; }).slice(0, ROUND).map(function (x) { return x[1]; });
    series(view, {
      items: K.shuffle(list), lives: LIVES, retry: true, back: backTo(id),
      fail: function (sh) { finish(sh, { good: false, icon: 'heart', title: 'Жизни закончились', text: 'Ничего страшного: ошибки запомнились и придут в следующем раунде первыми. Можно заглянуть в уроки модуля и вернуться.', again: function () { MODE.round(view, id); }, next: ['#/m/' + id, 'Открыть модуль'], back: backTo(id) }); },
      end: function (sh, r) {
        var m = rec(id), was = m.stars || 0, st = r.bad === 0 ? 3 : r.bad <= 2 ? 2 : 1;
        m.plays = (m.plays || 0) + 1; m.stars = Math.max(was, st);
        var xp = reward(!was || st > was, (was ? 0 : XP.round) + (m.stars - was) * XP.star, 'раунд «' + modOf(id).title + '»');
        if (!was) A.log('Игра: модуль ' + modOf(id).num + ' — звёзд: ' + st);
        finish(sh, { good: true, stars: st, title: st === 3 ? 'Без единой ошибки!' : 'Раунд пройден', text: r.bad ? 'Ошибок с первого раза: ' + r.bad + '. Без ошибок — три звезды.' : 'Все задания решены с первого раза.', xp: xp, again: function () { MODE.round(view, id); }, next: nextAfter(id), back: backTo(id) });
      }
    });
  };
  // Тест: одна попытка на вопрос, разбор — в конце
  MODE.test = function (view, id) {
    var list = K.shuffle(allTasks([id]).filter(function (x) { return x.t[0] !== 'pairs' && x.t[0] !== 'group'; })).slice(0, TEST);
    series(view, {
      items: list, quiet: true, back: backTo(id),
      end: function (sh, r) {
        var m = rec(id), pct = Math.round(r.ok * 100 / r.total), first = pct >= 80 && !(m.test >= 80);
        m.test = Math.max(m.test || 0, pct);
        var xp = pct >= 80 ? reward(first, XP.test, 'тест модуля сдан') : (A.afterProgress(), 0);
        if (first) A.log('Тест сдан: ' + modOf(id).title + ' — ' + pct + '%');
        var bad = r.log.filter(function (l) { return !l.ok; });
        finish(sh, {
          good: pct >= 80, icon: pct >= 80 ? 'cap' : 'refresh', title: 'Верно ' + r.ok + ' из ' + r.total + ' — ' + pct + '%', text: pct >= 80 ? 'Тест сдан.' : 'Тест считается сданным с 80%. Ниже — разбор ошибок.', xp: xp, back: backTo(id),
          again: function () { MODE.test(view, id); },
          extra: bad.length ? h('div.gp-review', h('h3', 'Разбор ошибок'), bad.map(function (l) { return h('div.gp-rv', h('b', txt(l.ex.title)), l.it.t[0] === 'res' || l.it.t[0] === 'tf' ? h('div', txt(l.it.t[1])) : l.it.t[0] === 'rows' ? sqlEl('WHERE ' + l.it.t[3]) : null, l.ex.answer ? h('div.gp-ans', 'Верный ответ: ', typeof l.ex.answer === 'string' ? txt(l.ex.answer) : l.ex.answer) : null, h('div.muted', txt(expl(l.it.t)))); })) : null
        });
      }
    });
  };
  // Разминка дня: шесть заданий из начатых модулей; набор на день один и тот же
  MODE.warm = function (view) {
    var seed = parseInt(U.today().replace(/-/g, ''), 10), list = K.shuffle(allTasks(studied().map(function (m) { return m.id; })), K.rng(seed)).slice(0, 6);
    series(view, {
      items: list, retry: true, back: '#/games',
      end: function (sh, r) {
        var g = state(), first = !g.day.warm; g.day.warm = true;
        finish(sh, { good: true, icon: 'flame', title: 'Разминка сделана', text: r.bad ? 'Ошибок с первого раза: ' + r.bad + '. Завтра будет новый набор.' : 'Чисто! Завтра будет новый набор.', xp: reward(first, XP.warm, 'разминка дня'), back: '#/games' });
      }
    });
  };
  MODE.miss = function (view) {
    var g = state(), list = allTasks(allMods().map(function (m) { return m.id; })).filter(function (x) { return g.miss[x.id]; });
    if (!list.length) { finish(shell(view, { back: '#/games' }), { good: false, icon: 'check-circle', title: 'Ошибок нет', text: 'Здесь собираются задания, в которых вы ошиблись.' }); return; }
    series(view, { items: K.shuffle(list).slice(0, ROUND), retry: true, clears: true, back: '#/games', end: function (sh) { finish(sh, { good: true, icon: 'refresh', title: 'Ошибки разобраны', text: 'Осталось в списке: ' + Object.keys(state().miss).length + '.', xp: reward(false, 0, 'работа над ошибками') }); } });
  };

  /* Карточки с повторением: «Знаю» — карточка вернётся позже (через 1, 3, 7, 16, 35 дней), «Ещё раз» — в этой же колоде */
  var STEP = [0, 1, 3, 7, 16, 35];
  function dayNum() { var d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }
  function deck(ids) { var out = []; ids.forEach(function (id) { D.modules[id].cards.forEach(function (c) { out.push({ k: id + '|' + c[0], mod: id, c: c }); }); }); return out; }
  function due() { var b = peek().box || {}, t = dayNum(); return deck(Object.keys(D.modules)).filter(function (x) { return b[x.k] && b[x.k][1] <= t; }); }
  MODE.cards = function (view, id) {
    var mix = id === 'mix', list = K.shuffle(mix ? due() : deck([id])).slice(0, 20), back = mix ? '#/games' : backTo(id), sh = shell(view, { back: back }), total = list.length, known = 0;
    if (!total) { finish(sh, { good: false, icon: 'check-circle', title: 'На сегодня карточек нет', text: 'Откройте карточки любого модуля: выученные будут возвращаться сюда для повторения.' }); return; }
    next();
    function next() {
      U.clear(sh.stage); U.clear(sh.foot); sh.progress(known / total); U.clear(sh.side).appendChild(h('span.gp-lives.n', known + '/' + total));
      if (!list.length) {
        var first = false; if (!mix) { var m = rec(id); first = !m.cards; m.cards = (m.cards || 0) + 1; }
        finish(sh, { good: true, icon: 'cards', title: 'Колода пройдена', text: 'Карточки вернутся на повторение через день, три, неделю…', xp: reward(first, XP.cards, 'карточки'), again: mix ? null : function () { MODE.cards(view, id); }, back: back }); return;
      }
      var x = list[0], open = false, sx = 0, sy = 0, dx = 0, down = false;
      var card = h('button.g-card3', { type: 'button', 'aria-label': 'Карточка: ' + x.c[0] + '. Нажмите, чтобы перевернуть' },
        h('span.g-face', h('small', modOf(x.mod).title), sqlEl(x.c[0], 'strong'), h('em', 'нажмите, чтобы перевернуть')),
        h('span.g-face.back', sqlEl(x.c[0], 'small'), h('b', x.c[1]), h('span.g-ana', I('bulb', 18), h('span', h('b', 'Представьте. '), x.c[2]))));
      sh.stage.appendChild(h('div.g-card-wrap', card));
      anim(card.parentNode, [{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 200 });
      var no = h('button.btn.lg', { disabled: true, onclick: function () { rate(false); } }, I('refresh', 18), 'Ещё раз'), yes = h('button.btn.primary.lg', { disabled: true, onclick: function () { rate(true); } }, I('check', 18), 'Знаю');
      sh.foot.appendChild(h('div.gp-two', no, yes));
      function turn() { open = !open; card.classList.toggle('open', open); no.disabled = yes.disabled = false; sound('tap'); }
      card.addEventListener('click', function () { if (Math.abs(dx) < 8) turn(); });
      card.addEventListener('pointerdown', function (e) { down = true; dx = 0; sx = e.clientX; sy = e.clientY; try { card.setPointerCapture(e.pointerId); } catch (x) { } });
      card.addEventListener('pointermove', function (e) { if (!down || no.disabled) return; dx = e.clientX - sx; if (Math.abs(dx) > 8) { card.parentNode.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 28 + 'deg)'; } });
      var up = function () { if (!down) return; down = false; if (Math.abs(dx) > 90) rate(dx > 0); else card.parentNode.style.transform = ''; };
      card.addEventListener('pointerup', up); card.addEventListener('pointercancel', function () { down = false; card.parentNode.style.transform = ''; });
      var gone = false;
      function rate(ok) {
        if (gone) return; gone = true;
        var g = state(), b = g.box[x.k] || [0, 0]; list.shift();
        if (ok) { var n = x.again ? 1 : Math.min(STEP.length - 1, b[0] + 1); g.box[x.k] = [n, dayNum() + STEP[n]]; known++; sound('ok'); }
        else { g.box[x.k] = [0, dayNum()]; x.again = true; list.push(x); }
        A.save();
        var a = anim(card.parentNode, [{ opacity: 1 }, { opacity: 0, transform: 'translateX(' + (ok ? 260 : -260) + 'px) rotate(' + (ok ? 9 : -9) + 'deg)' }], { duration: 190 });
        if (a) a.onfinish = function () { if (sh.alive()) next(); }; else next();
      }
      sh.onkey = function (e) { if (e.key === ' ' || e.key === 'ArrowUp') { if (e.target === card && e.key === ' ') return; e.preventDefault(); turn(); } else if (!no.disabled && e.key === 'ArrowRight') rate(true); else if (!no.disabled && e.key === 'ArrowLeft') rate(false); };
      Games.cur = { kind: 'cards', solve: function () { if (!open) turn(); rate(true); } };
    }
  };
  // Пары на время
  MODE.pairs = function (view, id) {
    var sh = shell(view, { back: backTo(id) }), t0 = performance.now(), n = Math.min(6, D.modules[id].cards.length), clock = h('span.gp-lives.n', '0 с');
    sh.side.appendChild(clock); sh.progress(0);
    var b = pairBoard(K.shuffle(D.modules[id].cards).slice(0, n).map(function (c) { return ['`' + c[0].replace(/`/g, '') + '`', c[1]]; }), function (bad) {
      var s = Math.round((performance.now() - t0) / 100) / 10 + bad * 2, m = rec(id), was = m.pairs, best = !was || s < was; s = Math.round(s * 10) / 10;
      m.pairs = best ? s : was; clearInterval(tm);
      finish(sh, { good: true, icon: 'zap', title: s + ' секунд', text: (best && was ? 'Новый рекорд! Было ' + was + ' с. ' : was ? 'Рекорд: ' + was + ' с. ' : '') + (bad ? 'Штраф за ошибки: ' + bad * 2 + ' с.' : 'Без ошибок.'), xp: reward(!was, XP.pairs, 'пары'), again: function () { MODE.pairs(view, id); }, back: backTo(id) });
    });
    sh.stage.appendChild(h('div.gp-card', h('div.gp-cap', modOf(id).title), h('h2.gp-q', 'Соедините пары как можно быстрее'), b.el));
    var tm = setInterval(function () { if (!sh.alive()) { clearInterval(tm); return; } clock.textContent = Math.floor((performance.now() - t0) / 1000) + ' с'; }, 250);
    Games.cur = { kind: 'pairboard', solve: b.solve };
  };
  // Блиц: 60 секунд, подходит ли объяснение к команде
  MODE.blitz = function (view) {
    var sh = shell(view, { back: '#/games' }), all = deck(studied().map(function (m) { return m.id; })), LEN = Games.blitzSec || 60, end = performance.now() + LEN * 1000, score = 0, bad = 0, right, x, over = false;
    var clock = h('span.gp-lives.n'), card = h('div.gp-card.g-blitz'); sh.side.appendChild(clock); sh.stage.appendChild(card);
    sh.foot.appendChild(h('div.gp-two', h('button.btn.lg', { onclick: function () { say(false); } }, I('x', 18), 'Не подходит'), h('button.btn.primary.lg', { onclick: function () { say(true); } }, I('check', 18), 'Подходит')));
    function ask() {
      x = all[Math.floor(Math.random() * all.length)]; right = Math.random() < .5; var o = x;
      if (!right) { var other = all.filter(function (y) { return y.c[1] !== x.c[1] && y.c[0] !== x.c[0]; }); o = other[Math.floor(Math.random() * other.length)]; }
      U.clear(card); card.appendChild(h('div.g-score', String(score))); card.appendChild(sqlEl(x.c[0], 'strong')); card.appendChild(h('p', o.c[1]));
    }
    function say(v) { if (over) return; if (v === right) { score++; sound('ok'); anim(card, [{ boxShadow: '0 0 0 4px var(--ok)' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 300 }); } else { bad++; end -= 3000; sound('bad'); shake(card); } ask(); }
    function tick() {
      if (!sh.alive()) { clearInterval(tm); return; }
      var left = Math.max(0, end - performance.now()); clock.textContent = Math.ceil(left / 1000) + ' с'; sh.progress(left / (LEN * 1000));
      if (left <= 0) { over = true; clearInterval(tm); var g = state(), was = g.blitz || 0; g.blitz = Math.max(was, score); finish(sh, { good: score > 0, icon: 'zap', title: 'Верных ответов: ' + score, text: (score > was && was ? 'Новый рекорд! Было ' + was + '. ' : was ? 'Рекорд: ' + Math.max(was, score) + '. ' : '') + 'Ошибок: ' + bad + ' (каждая забирает 3 секунды).', xp: score >= 5 ? reward(!was, XP.blitz, 'блиц') : 0, again: function () { MODE.blitz(view); } }); }
    }
    var tm = setInterval(tick, 100); ask(); tick();
    sh.onkey = function (e) { if (e.key === 'ArrowRight') say(true); else if (e.key === 'ArrowLeft') say(false); };
    Games.cur = { kind: 'blitz', solve: function () { say(right); } };
  };

  /* Кроссворд. Буквы принимаются с клавиатуры при любой раскладке (по месту клавиши) и с экранной клавиатуры.
     Незаконченный кроссворд сохраняется: user.games.m[модуль].cw = { n: номер варианта, a: { 'x,y': буква }, h: подсказок } */
  MODE.cross = function (view, id) {
    var m = rec(id), sh = shell(view, { back: backTo(id) });
    if (!m.cw) m.cw = { n: (m.crossN || 0) + 1, a: {}, h: 0 };
    var cw = m.cw, c = K.crossword(D.modules[id].words, cw.n), cells = {}, cur = null, x = 0, y = 0, d = 0, done = {};
    var grid = h('div.g-cross', { tabindex: '0', role: 'application', 'aria-label': 'Кроссворд. Стрелки — перейти, буквы — вписать', style: { gridTemplateColumns: 'repeat(' + c.w + ', 1fr)', maxWidth: c.w * 44 + 'px' } });
    for (var r = 0; r < c.h; r++) for (var q = 0; q < c.w; q++) (function (q, r) {
      var ws = c.words.filter(function (w) { return w.d ? w.x === q && r >= w.y && r < w.y + w.w.length : w.y === r && q >= w.x && q < w.x + w.w.length; });
      if (!ws.length) { grid.appendChild(h('i')); return; }
      var num = ws.filter(function (w) { return w.x === q && w.y === r; })[0];
      var el = h('div.g-cell', { onclick: function () { if (x === q && y === r && ws.length > 1) d = d ? 0 : 1; go(q, r); grid.focus({ preventScroll: true }); } }, num ? h('small', String(num.n)) : null, h('b'));
      var w0 = ws[0]; cells[q + ',' + r] = { el: el, ws: ws, ch: w0.w[w0.d ? r - w0.y : q - w0.x] }; grid.appendChild(el);
    })(q, r);
    var clue = h('div.g-clue'), lists = h('div.g-clues', [0, 1].map(function (dir) {
      return h('div', h('h4', dir ? 'По вертикали' : 'По горизонтали'), c.words.filter(function (w) { return w.d === dir; }).map(function (w) { return w.li = h('button.g-cl', { type: 'button', onclick: function () { d = dir; go(w.x, w.y); grid.focus({ preventScroll: true }); } }, h('b', w.n + '.'), ' ' + w.q + ' (' + w.w.length + ')'); }));
    }));
    var kb = h('div.g-kb', ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM<'].map(function (row) { return h('div', row.split('').map(function (k) { return h('button', { type: 'button', 'aria-label': k === '<' ? 'Стереть' : k, onclick: function () { if (k === '<') back(); else type(k); } }, k === '<' ? '⌫' : k); })); }));
    sh.stage.appendChild(h('div.gp-card', h('div.gp-cap', modOf(id).title), h('div.g-cw', h('div', grid), lists)));
    sh.foot.className = 'gp-foot cross'; sh.foot.appendChild(clue); sh.foot.appendChild(kb);
    sh.foot.appendChild(h('div.gp-two', h('button.btn', { onclick: hint, title: 'Открыть букву в выбранной клетке' }, I('bulb', 18), 'Открыть букву'), h('button.btn.ghost', { onclick: function () { U.confirm('Новый кроссворд', 'Вписанные буквы сотрутся, слова расположатся по-другому.', 'Начать новый').then(function (ok) { if (ok) { m.cw = { n: cw.n + 1, a: {}, h: 0 }; A.save(); MODE.cross(view, id); } }); } }, I('refresh', 18), 'Новый')));
    function cell(a, b) { return cells[a + ',' + b]; }
    function word() { var ws = cell(x, y).ws; return ws.filter(function (w) { return w.d === d; })[0] || ws[0]; }
    function go(a, b) {
      if (!cell(a, b)) return; x = a; y = b; cur = word(); d = cur.d;
      for (var k in cells) cells[k].el.classList.remove('in', 'cur');
      each(cur, function (cc) { cc.el.classList.add('in'); }); cell(x, y).el.classList.add('cur');
      U.clear(clue); clue.appendChild(h('b', cur.n + (cur.d ? ' ↓ ' : ' → '))); clue.appendChild(document.createTextNode(cur.q + ' (' + cur.w.length + ' ' + U.plural(cur.w.length, 'буква', 'буквы', 'букв') + ')'));
      c.words.forEach(function (w) { w.li.classList.toggle('on', w === cur); });
    }
    function each(w, f) { for (var i = 0; i < w.w.length; i++) f(cell(w.x + (w.d ? 0 : i), w.y + (w.d ? i : 0)), i); }
    function val(a, b) { return cw.a[a + ',' + b] || ''; }
    function step(n) { var a = x + (d ? 0 : n), b = y + (d ? n : 0), cc = cell(a, b); if (cc && cc.ws.indexOf(cur) >= 0) go(a, b); }
    function solvedCell(a, b) { return cell(a, b).ws.some(function (w) { return done[w.n + '-' + w.d]; }); }
    function type(l) {
      if (!cur) return;
      if (!solvedCell(x, y)) { cw.a[x + ',' + y] = l; pop(cell(x, y).el); sound('tap'); }
      var w = cur; draw(); test(w);
      if (sh.alive() && Games.cur) step(1);
    }
    function back() { if (!cur) return; if (val(x, y) && !solvedCell(x, y)) { delete cw.a[x + ',' + y]; draw(); } else { step(-1); if (!solvedCell(x, y)) { delete cw.a[x + ',' + y]; draw(); } } A.save(); }
    function hint() { if (!cur) return; if (val(x, y) !== cell(x, y).ch) { cw.h = (cw.h || 0) + 1; type(cell(x, y).ch); } else { var f = null; each(cur, function (cc, i) { var a = cur.x + (cur.d ? 0 : i), b = cur.y + (cur.d ? i : 0); if (!f && val(a, b) !== cc.ch) f = [a, b]; }); if (f) { go(f[0], f[1]); hint(); } } }
    function draw() { for (var k in cells) { var e = cells[k].el; e.lastChild.textContent = cw.a[k] || ''; } }
    function test(w) {
      var all = 0;
      c.words.forEach(function (p) {
        var full = true, ok = true; each(p, function (cc, i) { var v = val(p.x + (p.d ? 0 : i), p.y + (p.d ? i : 0)); if (!v) full = false; if (v !== cc.ch) ok = false; });
        var key = p.n + '-' + p.d;
        if (ok) { all++; if (!done[key]) { done[key] = 1; p.li.classList.add('done'); each(p, function (cc, i) { setTimeout(function () { cc.el.classList.add('good'); pop(cc.el); }, calm() ? 0 : i * 45); }); if (w) sound('ok'); } }
        else if (full && (p === w || (w && cell(x, y).ws.indexOf(p) >= 0))) { each(p, function (cc) { shake(cc.el); }); sound('bad'); }
      });
      sh.progress(all / c.words.length); U.clear(sh.side).appendChild(h('span.gp-lives.n', all + '/' + c.words.length));
      if (w && all === c.words.length) {
        var first = !m.cross; m.cross = (m.cross || 0) + 1; m.crossN = cw.n; delete m.cw; Games.cur = null; sh.onkey = null;
        if (first) A.log('Кроссворд разгадан: ' + modOf(id).title);
        var xp = reward(first, XP.cross, 'кроссворд');
        setTimeout(function () { if (sh.alive()) finish(sh, { good: true, icon: 'crossword', title: 'Кроссворд разгадан!', text: cw.h ? 'Открыто букв: ' + cw.h + '. В следующем варианте слова встанут по-другому.' : 'Без единой подсказки!', xp: xp, again: function () { MODE.cross(view, id); }, back: backTo(id) }); }, calm() ? 0 : 900);
      } else if (w) A.save();
    }
    Games.cur = { kind: 'cross', solve: function () { c.words.forEach(function (p) { if (!Games.cur) return; each(p, function (cc, i) { if (!Games.cur) return; d = p.d; go(p.x + (p.d ? 0 : i), p.y + (p.d ? i : 0)); type(cc.ch); }); }); } };
    sh.onkey = function (e) {
      if (e.target && e.target.closest && e.target.closest('button, a') && (e.key === 'Enter' || e.key === ' ')) return;
      var mv = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key], l = /^Key([A-Z])$/.exec(e.code || '');
      if (mv) { e.preventDefault(); d = mv[1] ? 1 : 0; if (cell(x + mv[0], y + mv[1])) go(x + mv[0], y + mv[1]); else go(x, y); }
      else if (e.key === 'Backspace') { e.preventDefault(); back(); }
      else if (e.key === 'Tab' && document.activeElement === grid) { var i = c.words.indexOf(cur) + (e.shiftKey ? -1 : 1), w = c.words[i]; if (w) { e.preventDefault(); d = w.d; go(w.x, w.y); } }
      else if (/^[a-z]$/i.test(e.key)) { e.preventDefault(); type(e.key.toUpperCase()); }
      else if (l) { e.preventDefault(); type(l[1]); }
    };
    draw(); d = c.words[0].d; go(c.words[0].x, c.words[0].y); test(null);
  };

  /* ================= Страницы ================= */
  A.route(/^#\/play\/([a-z]+)(?:\/([\w-]+))?$/, function (view, mode, id) {
    if (!MODE[mode] || (/^(round|test|cards|pairs|cross)$/.test(mode) && !(id && D.modules[id] && modOf(id)) && !(mode === 'cards' && id === 'mix'))) { A.go('#/games'); return; }
    MODE[mode](view, id);
  });
  function tile(o) {
    return h('a.g-tile' + (o.cls ? '.' + o.cls : ''), { href: o.href, 'data-guide': o.guide || null }, h('span.g-tic', I(o.icon, 24)), h('span.g-tt', h('b', o.title), h('small', o.text)), o.badge ? h('span.g-tb', o.badge) : null);
  }
  A.route(/^#\/games$/, function (view) {
    var g = state(), page = h('div.page'), nMiss = Object.keys(g.miss).length, nDue = due().length, cm = current(), S = Games.stats(), my = mods(), other = allMods().filter(function (m) { return my.indexOf(m) < 0; });
    view.appendChild(page);
    page.appendChild(h('div.card-head', h('h1', 'Игры'), h('span.muted', 'модулей сыграно: ' + S.played + ' из ' + Math.max(S.all, S.played) + ' · на три звезды: ' + S.perfect)));
    page.appendChild(h('div.g-tiles', { 'data-guide': 'games-daily' },
      tile({ href: '#/play/warm', icon: 'flame', title: 'Разминка дня', text: g.day.warm ? 'Сделана. Завтра — новый набор' : '6 заданий из пройденного · +' + XP.warm + ' XP', cls: g.day.warm ? 'done' : 'hot', badge: g.day.warm ? I('check', 16) : null }),
      tile({ href: '#/play/blitz', icon: 'zap', title: 'Блиц', text: g.blitz ? 'Рекорд: ' + g.blitz : '60 секунд: подходит или нет?' }),
      tile({ href: '#/play/cards/mix', icon: 'cards', title: 'Карточки на сегодня', text: nDue ? 'Пора повторить' : 'Пока нечего повторять', badge: nDue || null }),
      tile({ href: '#/play/miss', icon: 'refresh', title: 'Мои ошибки', text: nMiss ? 'Разобрать и закрыть' : 'Ошибок нет', badge: nMiss || null })));
    page.appendChild(h('h2', 'Путь по модулям'));
    page.appendChild(pathOf(my, true));
    if (other.length) {
      var more = h('details.other-mods', h('summary', h('span.om-t', h('b', 'Игры других направлений'), h('small', 'по модулям, которых нет в вашем направлении')), I('chevron-down', 18)));
      more.addEventListener('toggle', function () { if (more.open && !more.dataset.f) { more.dataset.f = 1; more.appendChild(pathOf(other)); } });
      page.appendChild(more);
    }
    function pathOf(list, main) {
    var path = h('div.g-path', main ? { 'data-guide': 'games-path' } : {});
    list.forEach(function (m, i) {
      var r = g.m[m.id] || {}, shift = [0, 1, 1.5, 1, 0, -1, -1.5, -1][i % 8];
      var node = h('a.g-node' + (r.stars ? '.done' : '') + (m === cm ? '.cur' : ''), { href: '#/games/' + m.id }, h('span.g-dot', r.stars >= 3 ? I('trophy', 26) : String(m.num)), h('span.g-nt', h('b', m.title), stars(r.stars), h('small', [r.cross ? 'кроссворд' : '', r.test >= 80 ? 'тест ' + r.test + '%' : ''].filter(Boolean).join(' · '))), m === cm ? h('span.g-here', r.stars ? 'играть' : 'начать здесь') : null);
      node.style.setProperty('--s', shift); path.appendChild(node);
    });
    return path;
    }
    page.appendChild(h('p.muted.small', 'Игры помогают запомнить и не влияют на прохождение курса: уроки и модули засчитываются отдельно. Играть можно в любой модуль. За первое прохождение XP больше, за повторы — до ' + REPEAT_CAP + ' в день.'));
  });
  A.route(/^#\/games\/([\w-]+)$/, function (view, id) {
    var m = modOf(id); if (!m) { A.go('#/games'); return; }
    var r = (state().m[id]) || {}, page = h('div.page'), dm = D.modules[id]; view.appendChild(page);
    page.appendChild(h('div.crumbs', h('a', { href: '#/games' }, 'Игры'), ' › Модуль ' + m.num));
    page.appendChild(h('div.mod-hero', h('span.mod-num.big', String(m.num)), h('div', h('h1', m.title), stars(r.stars, 22))));
    page.appendChild(h('div.g-tiles', { 'data-guide': 'games-modes' },
      tile({ href: '#/play/round/' + id, icon: 'play', title: r.stars ? 'Раунд ещё раз' : 'Играть раунд', text: ROUND + ' заданий: собрать, перетащить, угадать · ' + LIVES + ' жизней', cls: 'hot' }),
      tile({ href: '#/play/cards/' + id, icon: 'cards', title: 'Карточки', text: dm.cards.length + ' ' + U.plural(dm.cards.length, 'карточка', 'карточки', 'карточек') + ' с примерами из жизни', badge: r.cards ? I('check', 16) : null }),
      tile({ href: '#/play/pairs/' + id, icon: 'zap', title: 'Пары на время', text: r.pairs ? 'Рекорд: ' + r.pairs + ' с' : 'Команда — смысл', badge: r.pairs ? I('check', 16) : null }),
      tile({ href: '#/play/cross/' + id, icon: 'crossword', title: 'Кроссворд', text: r.cw && Object.keys(r.cw.a).length ? 'Продолжить начатый' : dm.words.length + ' слов по теме', badge: r.cross ? I('check', 16) : null }),
      tile({ href: '#/play/test/' + id, icon: 'cap', title: 'Тест', text: r.test !== undefined ? 'Лучший результат: ' + r.test + '%' : 'До ' + TEST + ' вопросов, сдан с 80%', badge: r.test >= 80 ? I('check', 16) : null })));
    page.appendChild(h('div.row-btns', h('a.btn', { href: '#/m/' + id }, I('course', 18), 'Уроки модуля'), h('a.btn.ghost', { href: '#/games' }, 'Все игры')));
  });
  // Плашка на главной и строка на странице модуля
  Games.tile = tile;
  Games.homeCard = function () {
    if (!mods().length) return null;
    var g = peek(), warm = g.day && g.day.d === U.today() && g.day.warm;
    return h('div.g-tiles.home', tile({ href: '#/play/warm', icon: 'flame', title: 'Разминка дня', text: warm ? 'Сделана. Завтра — новый набор' : '6 заданий на пару минут', cls: warm ? 'done' : 'hot', badge: warm ? I('check', 16) : null }), tile({ href: '#/games', icon: 'gamepad', title: 'Игры', text: 'Раунды, карточки, кроссворды, тесты', guide: 'home-games' }));
  };
  Games.moduleRow = function (id) {
    if (!D.modules[id]) return null;
    var r = (peek().m || {})[id] || {};
    return h('a.lesson-row.game', { href: '#/games/' + id }, h('span.lr-n', I('gamepad', 18)), h('div.lr-main', h('div.lr-t', 'Закрепить в игре'), h('div.muted.small', 'раунд, карточки, пары, кроссворд, тест — по желанию')), r.stars ? stars(r.stars) : h('span.lr-go', 'играть'));
  };
  function mark() { document.body.classList.toggle('playing', /^#\/play\//.test(location.hash) && !!A.user); if (!/^#\/play\//.test(location.hash)) Games.cur = null; }
  window.addEventListener('hashchange', mark); mark();
})(window);
