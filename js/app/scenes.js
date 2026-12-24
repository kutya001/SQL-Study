/* Анимации уроков: показ (глобальный объект Scenes). Кадры строит js/app/scenekit.js по сценариям content/scenes/*.js.
   На прохождение уроков не влияют и в данные ученика ничего не пишут. */
(function (G) {
  'use strict';
  var U = G.U, h = U.h, A = G.App, I = G.Icon, K = G.SceneKit, S = G.SCENES, EASE = 'cubic-bezier(.22,.8,.26,1)';
  var SPEEDS = [[1, '1×'], [1.6, '1,6×'], [0.6, '0,6×']], speed = 0;   // скорость общая для всех сцен, до перезагрузки страницы
  function calm() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }

  /* ================= Рисуем кадр ================= */
  function long(t) { return t.length > 13 && t.indexOf(' ') > 0 ? '.long' : ''; }   // на телефоне такие ячейки переносятся по словам
  function cell(v, cls) { return h('td' + (v === 'NULL' ? '.nul' : v === '✕' || v === '?' ? '.no' : '') + long(v) + (cls || ''), v); }
  var DRAW = {
    table: function (b) {
      var hot = b.hot || [], tags = b.rows.some(function (r) { return r.tag; });
      return h('div.sc-block.sc-table' + (b.result ? '.res' : ''), h('div.sc-name', I(b.result ? 'check-circle' : 'table', 15), h('span', b.name)),
        h('div.sc-scroll', h('table', h('thead', h('tr', b.cols.map(function (c, i) { return h('th' + (hot.indexOf(i) >= 0 ? '.hot' : '') + long(c), c || '(без имени)'); }), tags ? h('th') : null)),
          h('tbody', b.rows.map(function (r) {
            return h('tr' + (r.s ? '.s-' + r.s : '') + (r.g !== undefined ? '.g' + (r.g % 6) : ''), { 'data-k': b.id + '/' + r.k, 'data-from': r.from || null, 'data-s': r.s || '' },
              r.c.map(function (v, i) { return cell(v, (hot.indexOf(i) >= 0 ? '.hot' : '') + (r.hc && r.hc.indexOf(i) >= 0 ? '.new' : '')); }), tags ? h('td.tg', r.tag || '') : null);
          })))), b.rows.length ? null : h('div.sc-empty', 'строк нет'), b.note ? h('div.sc-note', b.note) : null);
    },
    zones: function (b) {
      return h('div.sc-block.sc-zones', b.boxes.map(function (x) {
        return h('div.sc-zone' + (x.s ? '.s-' + x.s : '') + (x.g !== undefined ? '.g' + (x.g % 6) : ''), { 'data-k': b.id + '/' + x.k },
          h('div.sc-zt', h('span', x.t), x.sum !== null && x.sum !== undefined ? h('b.sc-sum', x.sum) : null),
          h('div.sc-items', x.items.map(function (i) { return h('span.sc-chip' + (i.s ? '.s-' + i.s : ''), { 'data-k': b.id + '/' + i.k, 'data-from': i.from || null }, i.t); })));
      }));
    },
    tape: function (b) {
      var wide = b.items.some(function (i) { return i.t.length > 2; });
      return h('div.sc-block.sc-tape' + (wide ? '.wide' : ''), h('div.sc-name', h('span', b.name)), h('div.sc-cells', b.items.map(function (i) { return h('span.sc-cell' + (i.s ? '.s-' + i.s : ''), { 'data-k': b.id + '/' + i.k, 'data-from': i.from || null }, h('b', i.t), wide && /^\d+$/.test(i.n) ? null : h('i', i.n)); })));
    },
    axis: function (b) {
      function x(v) { return Math.round((v - b.min) / (b.max - b.min) * 1000) / 10; }
      // подписи соседних точек не должны наезжать друг на друга: ставим их в разные ряды
      function levels(list, key) { var last = []; return list.slice().sort(function (p, q) { return key(p) - key(q); }).map(function (p) { var l = 0; while (last[l] !== undefined && x(key(p)) - last[l] < 21) l++; last[l] = x(key(p)); return [p, l]; }); }
      var pts = levels(b.pts, function (p) { return p.x; }), top = Math.max.apply(null, pts.map(function (p) { return p[1]; }).concat([0]));
      var ticks = levels(b.ticks, function (t) { return t[0]; }), low = Math.max.apply(null, ticks.map(function (t) { return t[1]; }).concat([0]));
      function edge(v) { return v < 9 ? '.le' : v > 91 ? '.re' : ''; }
      var line = h('div.sc-line', b.spans.map(function (s) { return h('div.sc-span' + (s.s ? '.s-' + s.s : ''), { 'data-k': b.id + '/' + s.k, style: { left: x(s.a) + '%', width: x(s.b) - x(s.a) + '%' } }, h('span', s.t)); }),
        ticks.map(function (t) { var v = x(t[0][0]); return h('div.sc-tick' + edge(v), { style: { left: v + '%' } }, h('span', { style: { top: 12 + t[1] * 17 + 'px' } }, t[0][1])); }),
        pts.map(function (p) { return h('div.sc-pt' + (p[0].s ? '.s-' + p[0].s : '') + edge(x(p[0].x)), { 'data-k': b.id + '/' + p[0].k, 'data-from': p[0].from || null, style: { left: x(p[0].x) + '%' } }, h('i', { style: { height: p[1] * 22 + 'px' } }), h('span', { style: { bottom: 38 + p[1] * 22 + 'px' } }, p[0].t)); }));
      line.style.marginTop = 74 + top * 22 + 'px'; line.style.marginBottom = 36 + low * 17 + 'px';
      return h('div.sc-block.sc-axis', h('div.sc-name', h('span', b.name)), line);
    },
    big: function (b) { return h('div.sc-block.sc-big' + (b.s ? '.s-' + b.s : '') + (b.t.length > 24 ? '.long' : ''), { 'data-k': b.id + '/', 'data-from': b.from || null }, b.t); }
  };
  // Широкая таблица на узком экране: немного уменьшаем шрифт, чтобы были видны все столбцы
  function fitTables(stage) {
    U.qsa('.sc-scroll', stage).forEach(function (e) { var t = e.firstChild, size = 13; while (e.scrollWidth > e.clientWidth + 1 && size > 10) { size -= 0.5; t.style.fontSize = size + 'px'; } });
    // две таблицы понятнее рядом: пробуем уместить их в одну строку
    var two = U.qsa('.sc-table', stage), list = two.map(function (b) { return U.qs('table', b); });
    if (two.length !== 2 || two[1].offsetTop < two[0].offsetTop + two[0].offsetHeight) return;
    var was = list.map(function (t) { return t.style.fontSize; });
    for (var s = 12.5; s >= 11; s -= 0.5) { list.forEach(function (t) { t.style.fontSize = s + 'px'; }); if (two[1].offsetTop < two[0].offsetTop + two[0].offsetHeight) return; }
    list.forEach(function (t, i) { t.style.fontSize = was[i]; });
  }
  // Подсветка куска запроса поверх раскраски синтаксиса
  function sqlBox(sql, hl) {
    var el = h('pre.sc-sql', { html: (G.highlightSQL ? G.highlightSQL(sql) : U.esc(sql)).replace(/\n$/, '') }), at = !hl ? -1 : Array.isArray(hl) ? hl[0] : sql.indexOf(hl);
    if (at < 0) return el;
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), list = [], n, pos = 0, end = Array.isArray(hl) ? hl[1] : at + hl.length;
    while ((n = w.nextNode())) { list.push([n, pos]); pos += n.length; }
    list.forEach(function (p) {
      var a = Math.max(at - p[1], 0), b = Math.min(end - p[1], p[0].length); if (a >= b) return;
      var r = document.createRange(), m = h('mark'); r.setStart(p[0], a); r.setEnd(p[0], b); r.surroundContents(m);
    });
    return el;
  }

  /* ================= Проигрыватель ================= */
  // kind: modules | lessons; o: { compact } — без заголовка (в окне заголовок уже есть)
  function view(kind, id, o) {
    // вместо сценария урока можно передать готовый показ: { title, params, film(p) } — так работает js/app/live.js
    var sc = kind && kind.film ? kind : S[kind][id]; if (!sc) return null; o = o || {}; id = id || 'live';
    var p = K.defaults(sc), film, at = 0, timer = null, playing = false, asking = false, solved = {}, fb = null, measured = 0;
    var params = h('div.sc-params'), code = h('div.sc-code'), say = h('div.sc-say', { 'aria-live': 'polite' }), stage = h('div.sc-stage'), dots = h('div.sc-dots'), bar = h('div.sc-bar');
    var root = h('section.sc', { tabindex: '-1', 'aria-label': 'Анимация: ' + sc.title, 'data-scene': id }, o.compact ? null : h('div.sc-head', h('span.sc-ic', I('film', 18)), h('div', h('div.sc-k', kind === 'modules' ? 'Модуль на примере из жизни' : 'Анимация к уроку'), h('h3', sc.title))), params, code, say, stage, bar);
    Object.keys(sc.params || {}).forEach(function (k) {
      var row = h('div.sc-opts', { role: 'group', 'aria-label': sc.params[k].t }, h('span.sc-pl', sc.params[k].t));
      K.options(sc.params[k]).forEach(function (x) {
        row.appendChild(h('button.sc-opt', { 'aria-pressed': String(p[k] === x[1]), onclick: function () { p[k] = x[1]; U.qsa('.sc-opt', row).forEach(function (b) { b.setAttribute('aria-pressed', 'false'); }); this.setAttribute('aria-pressed', 'true'); load(); } }, x[0]));
      });
      params.appendChild(row);
    });
    function btn(cls, icon, title, fn) { return h('button.' + cls, { title: title, 'aria-label': title, onclick: fn }, I(icon, 18)); }
    var bBack = btn('icon-btn.sc-b', 'chevron-left', 'Предыдущий кадр (стрелка влево)', function () { pause(); go(at - 1); });
    var bNext = h('button.btn.small.sc-next', { title: 'Следующий кадр (стрелка вправо)', onclick: function () { pause(); if (at >= film.frames.length - 1 && !asking) { solved = {}; go(0); } else next(); } });
    var bPlay = btn('icon-btn.sc-b', 'play', 'Смотреть подряд (пробел)', toggle);
    var bSpeed = h('button.sc-speed', { title: 'Скорость показа', onclick: function () { speed = (speed + 1) % SPEEDS.length; bSpeed.textContent = SPEEDS[speed][1]; if (playing) tick(); } }, SPEEDS[speed][1]);
    [bBack, bPlay, dots, bSpeed, bNext].forEach(function (b) { bar.appendChild(b); });

    root.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === 'ArrowRight') { pause(); if (at < film.frames.length - 1 || asking) next(); } else if (e.key === 'ArrowLeft') { pause(); go(at - 1); }
      else if (e.key === ' ' && !/BUTTON|INPUT/.test(e.target.tagName) && !e.target.hasAttribute('data-pick')) toggle(); else return;
      e.preventDefault();
    });
    function pause() { playing = false; clearTimeout(timer); buttons(); }
    function toggle() { if (playing) { pause(); return; } if (asking) return; if (at >= film.frames.length - 1) { solved = {}; go(0); } playing = true; buttons(); tick(500); }
    function tick(ms) {
      clearTimeout(timer);
      timer = setTimeout(function () { if (!root.isConnected || !playing) { playing = false; return; } next(); if (at >= film.frames.length - 1) pause(); else if (!asking) tick(); }, ms || (1500 + film.frames[at].say.length * 42) / SPEEDS[speed][0]);
    }
    function next() {
      var i = at + 1; if (asking) { reveal(null); return; }
      if (i >= film.frames.length) return;
      if (film.frames[i].ask && !solved[i]) ask(i); else go(i);
    }
    function buttons() {
      var last = at >= film.frames.length - 1;
      bBack.disabled = at === 0 && !asking; bPlay.disabled = asking;
      U.clear(bPlay); bPlay.appendChild(I(playing ? 'pause' : 'play', 18)); bPlay.title = playing ? 'Пауза (пробел)' : 'Смотреть подряд (пробел)'; bPlay.setAttribute('aria-label', bPlay.title);
      U.clear(bNext); bNext.classList.toggle('primary', !asking); (asking ? ['Показать ответ'] : last ? [I('refresh', 16), 'Сначала'] : [at ? 'Дальше' : 'Начать', I('arrow-right', 16)]).forEach(function (x) { bNext.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
      dots.classList.toggle('many', film.frames.length > 8); U.clear(dots); film.frames.forEach(function (f, i) { dots.appendChild(h('button.sc-dot' + (i === at ? '.on' : i < at ? '.past' : '') + (f.ask ? '.q' : ''), { title: 'Кадр ' + (i + 1) + ' из ' + film.frames.length, 'aria-label': 'Кадр ' + (i + 1) + ' из ' + film.frames.length, onclick: function () { pause(); fb = null; go(i); } })); });
    }
    function load() { clearTimeout(timer); playing = false; asking = false; solved = {}; fb = null; at = 0; film = sc.film ? sc.film(p) : K.build(sc, p); measure(); show(true); }
    function go(i) { if (i < 0) i = 0; if (i !== at + 1) fb = null; asking = false; root.classList.remove('asking'); at = i; show(); }
    // кнопка с фокусом могла исчезнуть или выключиться — тогда стрелки должны работать дальше
    function focused() { return root.contains(document.activeElement); }
    function refocus(had) { var a = document.activeElement; if (had && (!root.contains(a) || a.disabled)) root.focus({ preventScroll: true }); }
    /* ---- вопрос перед кадром: выбрать ответ или отметить строки ---- */
    function ask(i) {
      var q = film.frames[i].ask, f = film.frames[i], had = focused(); asking = true; playing = false; clearTimeout(timer); root.classList.add('asking');
      U.clear(code); code.appendChild(sqlBox(f.sql || film.sql, f.hl)); U.clear(say);
      say.appendChild(h('div.sc-q', h('span.sc-qi', '?'), h('b', q.q || q.pick)));
      if (q.o) {
        var list = q.o.map(function (t, n) { return [t, !n]; }).sort(function () { return Math.random() - 0.5; });
        say.appendChild(h('div.sc-ans', list.map(function (x) { return h('button.sc-an', { onclick: function () { reveal(x[1], x[1] ? 'Верно!' : 'Нет. Правильный ответ: ' + q.o[0] + '. ' + q.why); } }, x[0]); })));
      } else {
        var rows = U.qsa('.sc-block:first-child tbody tr', stage);
        rows.forEach(function (tr) {
          function flip(e) { if (e.type === 'keydown' && e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation(); var on = tr.classList.toggle('picked'); tr.setAttribute('aria-pressed', String(on)); }
          tr.classList.add('can'); tr.setAttribute('data-pick', ''); tr.setAttribute('role', 'button'); tr.setAttribute('tabindex', '0'); tr.setAttribute('aria-pressed', 'false'); tr.onclick = flip; tr.onkeydown = flip;
        });
        say.appendChild(h('div.sc-ans', h('button.btn.small.primary.sc-check', { onclick: function () {
          var right = {}, ok = 0; f.blocks[0].rows.forEach(function (r) { right[f.blocks[0].id + '/' + r.k] = r.s === 'ok'; });
          rows.forEach(function (tr) { if (tr.classList.contains('picked') === !!right[tr.getAttribute('data-k')]) ok++; });
          reveal(ok === rows.length, ok === rows.length ? 'Всё верно!' : 'Угадано строк: ' + ok + ' из ' + rows.length + '.');
        } }, 'Проверить')));
      }
      buttons(); refocus(had);
    }
    function reveal(ok, text) { solved[at + 1] = 1; fb = text ? [ok, text] : null; go(at + 1); }
    // длинный запрос прокручивается к подсвеченному месту
    function seeMark() { var p = code.firstChild, m = U.qs('mark', code); if (m && p.scrollHeight > p.clientHeight + 2) p.scrollTop = Math.max(0, m.offsetTop - p.offsetTop - 24); }
    /* ---- показ кадра ---- */
    function show(first) {
      var f = film.frames[at], had = focused();
      U.clear(code); code.appendChild(sqlBox(f.sql || film.sql, f.hl)); seeMark();
      U.clear(say); if (fb) say.appendChild(h('div.sc-fb' + (fb[0] ? '.ok' : '.bad'), I(fb[0] ? 'check-circle' : 'x-circle', 17), h('span', fb[1])));
      say.appendChild(h('p', { html: K.markup(f.say) }));
      paint(f, first); buttons(); refocus(had);
    }
    function snap() {
      var m = {}; U.qsa('[data-k]', stage).forEach(function (e) { var s = getComputedStyle(e); m[e.getAttribute('data-k')] = { r: e.getBoundingClientRect(), bg: s.backgroundColor, o: +s.opacity, fs: s.fontSize, el: e }; }); return m;
    }
    function paint(f, first) {
      var still = first || calm() || !stage.animate, old = still ? {} : snap(), base = stage.getBoundingClientRect();
      U.clear(stage); f.blocks.forEach(function (b) { stage.appendChild(DRAW[b.type](b)); });
      fitTables(stage); links(f, !still);
      if (still) return;
      var t = 620 / SPEEDS[speed][0], now = {}, n = 0;
      U.qsa('[data-k]', stage).forEach(function (e) {
        var k = e.getAttribute('data-k'), from = e.getAttribute('data-from'), was = old[k], src = was || (from ? old[from] : null), r = e.getBoundingClientRect(), st = getComputedStyle(e); now[k] = 1;
        if (src) {
          var dx = src.r.left - r.left, dy = src.r.top - r.top, a = { transform: 'translate(' + dx + 'px,' + dy + 'px)', backgroundColor: src.bg, opacity: was ? was.o : 0.15 }, b = { transform: 'translate(0,0)', backgroundColor: st.backgroundColor, opacity: +st.opacity };
          if (dx || dy || src.bg !== st.backgroundColor || !was) { if (dx || dy) e.classList.add('fly'); e.animate([a, b], { duration: t, delay: was ? 0 : Math.min(n++, 8) * 60, fill: 'backwards', easing: EASE }).onfinish = function () { e.classList.remove('fly'); }; }
        } else e.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: +st.opacity, transform: 'none' }], { duration: t * 0.7, delay: Math.min(n++, 8) * 45, fill: 'backwards', easing: 'ease-out' });
      });
      U.qsa('td.new', stage).forEach(function (e, i) { e.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: t * 0.8, delay: 120 + Math.min(i, 10) * 50, fill: 'backwards', easing: 'ease-out' }); });
      // исчезнувшие элементы тают на прежнем месте
      Object.keys(old).forEach(function (k) {
        var q = old[k]; if (now[k] || q.el.classList.contains('sc-zone')) return;
        var size = q.fs, ghost = q.el.tagName === 'TR' ? h('table.sc-ghost', { style: { fontSize: size } }, h('tbody', q.el)) : h('div.sc-ghost', q.el);
        q.el.removeAttribute('data-k'); q.el.classList.remove('can', 'picked'); if (q.el.style) { q.el.style.left = ''; }
        ghost.setAttribute('aria-hidden', 'true'); ghost.style.left = q.r.left - base.left + 'px'; ghost.style.top = q.r.top - base.top + 'px'; ghost.style.width = q.r.width + 'px'; ghost.style.height = q.r.height + 'px'; stage.appendChild(ghost);
        ghost.animate([{ opacity: q.o, transform: 'none' }, { opacity: 0, transform: 'translateX(26px) scale(.97)' }], { duration: t * 0.65, easing: 'ease-in', fill: 'forwards' }).onfinish = function () { ghost.remove(); };
      });
    }
    // Линии между строками двух таблиц: рядом — от края к краю, одна под другой — скобкой слева
    function links(f, live) {
      var o = U.qs('.sc-links', stage); if (o) o.remove();
      stack(f); if (!f.links || !f.links.length) return;
      var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), base = stage.getBoundingClientRect(), z = base.width / stage.offsetWidth || 1;   // окно открывается с увеличением — координаты приводим к обычному размеру
      svg.setAttribute('class', 'sc-links'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('width', stage.offsetWidth); svg.setAttribute('height', stage.offsetHeight);
      function box(e) { var r = e.getBoundingClientRect(); return { left: (r.left - base.left) / z, right: (r.right - base.left) / z, top: (r.top - base.top) / z, height: r.height / z }; }
      f.links.forEach(function (l, i) {
        var a = U.qs('[data-k="' + l.a + '"]', stage), b = U.qs('[data-k="' + l.b + '"]', stage); if (!a || !b) return;
        a = box(a); b = box(b);
        var ay = a.top + a.height / 2, by = b.top + b.height / 2, d, side = b.left >= a.right - 2 || a.left >= b.right - 2;
        if (side) { var r = b.left >= a.right - 2, x1 = r ? a.right : a.left, x2 = r ? b.left : b.right, m = (x1 + x2) / 2; d = 'M' + x1 + ' ' + ay + 'C' + m + ' ' + ay + ' ' + m + ' ' + by + ' ' + x2 + ' ' + by; }
        else { var ax = a.left, bx = b.left, q = Math.max(3, Math.min(ax, bx) - 8 - (i % 5) * 4); d = 'M' + ax + ' ' + ay + 'C' + q + ' ' + ay + ' ' + q + ' ' + ay + ' ' + q + ' ' + (ay + (by > ay ? 12 : -12)) + 'L' + q + ' ' + (by + (by > ay ? -12 : 12)) + 'C' + q + ' ' + by + ' ' + q + ' ' + by + ' ' + bx + ' ' + by; }
        var e = document.createElementNS(NS, 'path'); e.setAttribute('d', d); e.setAttribute('class', 'l' + (i % 6)); svg.appendChild(e);
        if (live) { var len = e.getTotalLength ? e.getTotalLength() : 400; e.animate([{ strokeDasharray: len + ' ' + len, strokeDashoffset: len, opacity: 0.2 }, { strokeDasharray: len + ' ' + len, strokeDashoffset: 0, opacity: 1 }], { duration: 480, delay: 420 + Math.min(i, 8) * 110, fill: 'backwards', easing: 'ease-out' }); }
      });
      stage.appendChild(svg);
    }
    // таблицы не поместились рядом — оставляем слева место для скобок
    function stack(f) { stage.classList.remove('stacked', 'column'); var b = U.qsa('.sc-block', stage); stage.classList.toggle('stacked', !!(f.links && f.links.length) && b.length > 1 && b.some(function (x, i) { return i && x.offsetTop >= b[i - 1].offsetTop + b[i - 1].offsetHeight; })); if (b.length > 2 && stage.classList.contains('stacked')) stage.classList.add('column'); }
    // Высота сцены и пояснения — по самому высокому кадру, чтобы кнопки не прыгали
    function measure() {
      measured = root.isConnected ? root.clientWidth : 0; if (!measured) return;
      stage.style.minHeight = say.style.minHeight = code.style.minHeight = ''; var a = 0, b = 0, c = 0;
      film.frames.forEach(function (f) { U.clear(stage); f.blocks.forEach(function (x) { stage.appendChild(DRAW[x.type](x)); }); fitTables(stage); stack(f); a = Math.max(a, stage.offsetHeight); U.clear(say); say.appendChild(h('p', { html: K.markup(f.say) })); b = Math.max(b, say.offsetHeight); U.clear(code); code.appendChild(sqlBox(f.sql || film.sql, f.hl)); c = Math.max(c, code.offsetHeight); });
      stage.style.minHeight = a + 'px'; say.style.minHeight = b + 'px'; code.style.minHeight = c + 'px';
    }
    function refit() {
      if (!root.isConnected) { if (measured) stop(); return; }
      if (root.clientWidth === measured) return;
      var q = asking; asking = false; root.classList.remove('asking'); measure(); show(true); if (q) ask(at + 1);   // вопрос на экране остаётся
    }
    var later = U.debounce(refit, 120), fit = function () { if (measured) later(); else refit(); }, ro = null;   // первый раз — сразу, как сцена попала на страницу
    function stop() { if (ro) ro.disconnect(); ro = null; window.removeEventListener('resize', fit); }
    if (window.ResizeObserver) { ro = new ResizeObserver(fit); ro.observe(root); } else window.addEventListener('resize', fit);
    load();
    root.scene = { go: function (i) { pause(); fb = null; go(i); }, next: next, load: load, fit: refit, count: function () { return film.frames.length; }, at: function () { return at; }, asking: function () { return asking; }, set: function (k, v) { p[k] = v; load(); } };
    return root;
  }

  /* ================= Где показываем ================= */
  function title(kind, id) { var s = S[kind][id]; return s ? s.title : ''; }
  function show(sc) { return open(sc); }
  function open(kind, id) {
    var v = view(kind, id, { compact: true }); if (!v) return null;
    var m = U.modal(kind.film ? kind.title : title(kind, id), v, [{ text: 'Закрыть' }]); m.el.classList.add('sc-modal'); v.scene.fit(); v.focus({ preventScroll: true });
    return m;
  }
  // На телефоне и планшете внизу уже есть панели, поэтому анимация открывается в отдельном окне
  function narrow() { return window.innerWidth < 1024; }
  function launch(kind, id, sub, guide) { return h('button.sc-card.sc-launch', { onclick: function () { open(kind, id); }, 'data-guide': guide || null }, h('span.sc-ic', I('film', 18)), h('span', h('b', title(kind, id)), h('span.muted.small', sub)), h('span.lr-go', 'смотреть')); }
  function lessonCard(l) { return !S.lessons[l.id] ? null : narrow() ? launch('lessons', l.id, 'Анимация к уроку') : view('lessons', l.id); }
  // Страница модуля: раскрыта, пока модуль не начат
  function moduleCard(m, ms) {
    if (!S.modules[m.id]) return null;
    if (narrow()) return launch('modules', m.id, 'Анимация: суть модуля на примере из жизни', 'scene-module');
    var d = h('details.sc-fold', { 'data-guide': 'scene-module' }, h('summary', h('span.sc-ic', I('film', 18)), h('span.lr-main', h('span.lr-t', title('modules', m.id)), h('span.muted.small', 'Анимация: суть модуля на примере из жизни')), h('span.sc-arrow', I('chevron-down', 18))));
    function fill() { if (d.open && !U.qs('.sc', d)) d.appendChild(view('modules', m.id, { compact: true })); }
    d.addEventListener('toggle', fill); if (!ms.pct) { d.open = true; fill(); }
    return d;
  }
  function lessonButton(l) {
    return S.lessons[l.id] ? h('button.sdot.sc-open', { title: 'Анимация к уроку: ' + title('lessons', l.id), 'aria-label': 'Анимация к уроку', 'data-guide': 'scene-btn', onclick: function () { open('lessons', l.id); } }, I('film', 16)) : null;
  }
  A.route(/^#\/anim$/, function (box) {
    var page = h('div.page'); box.appendChild(page);
    page.appendChild(h('h1', 'Анимации'));
    page.appendChild(h('p.muted.page-sub', { 'data-guide': 'anim-intro' }, 'Как работает каждая тема — по кадрам. Меняйте условия, отвечайте на вопросы, возвращайтесь назад. На прохождение уроков это не влияет.'));
    A.activePacks().forEach(function (p, pi) {
      var mods = A.myModules(p), other = A.packModules(p).filter(function (m) { return mods.indexOf(m) < 0; }); if (!mods.length) return;
      page.appendChild(h('h2.sc-pack', p.title));
      mods.forEach(function (m, i) { group(page, m, i); });
      if (other.length) {
        var more = h('details.other-mods', h('summary', h('span.om-t', h('b', 'Анимации других направлений'), h('small', 'к модулям, которых нет в вашем направлении')), I('chevron-down', 18)));
        more.addEventListener('toggle', function () { if (more.open && !more.dataset.f) { more.dataset.f = 1; other.forEach(function (m) { group(more, m, 1); }); } });
        page.appendChild(more);
      }
      function group(page, m, i) {
        function card(kind, id, sub) { return S[kind][id] ? h('button.sc-card' + (kind === 'modules' ? '.mod' : ''), { onclick: function () { open(kind, id); } }, h('span.sc-ic', I(kind === 'modules' ? 'layers' : 'film', 17)), h('span', h('b', title(kind, id)), h('span.muted.small', sub))) : null; }
        page.appendChild(h('section.sc-group', pi || i ? {} : { 'data-guide': 'anim-list' }, h('h3', 'Модуль ' + m.num + '. ' + m.title), h('div.sc-grid', card('modules', m.id, 'пример из жизни'), m.lessons.map(function (l) { return card('lessons', l.id, 'урок: ' + l.title); }))));
      }
    });
  });
  G.Scenes = { view: view, open: open, show: show, moduleCard: moduleCard, lessonCard: lessonCard, lessonButton: lessonButton, title: title };
})(window);
