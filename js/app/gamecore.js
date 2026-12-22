/* Общая логика игр без интерфейса (глобальный объект GameCore): разбор заданий, перемешивание, сборка кроссворда.
   Работает и в браузере, и в Node (tools/validate-games.js). */
(function (G) {
  'use strict';
  var K = G.GameCore = {};
  // Генератор случайных чисел с начальным значением: один и тот же вариант кроссворда собирается одинаково
  K.rng = function (seed) {
    var a = (seed * 2654435761) >>> 0;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };
  K.shuffle = function (list, rnd) {
    rnd = rnd || Math.random;
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  };
  // Перемешать так, чтобы порядок точно отличался от верного
  K.mix = function (list) { for (var n = 0; n < 12; n++) { var a = K.shuffle(list); if (list.length < 2 || a.some(function (x, i) { return x !== list[i]; })) return a; } return list.slice().reverse(); };
  // Постоянное имя задания — по его тексту: порядок заданий в файле можно менять
  K.taskId = function (mod, t) {
    var s = t[0] + '|' + t[1] + '|' + JSON.stringify(t[2]) + (typeof t[3] === 'string' ? t[3] : ''), x = 5381;
    for (var i = 0; i < s.length; i++) x = ((x * 33) ^ s.charCodeAt(i)) >>> 0;
    return mod + ':' + x.toString(36);
  };
  K.parts = function (s) { return s.split(' | '); };
  K.gaps = function (s) {
    var answers = [], text = [];
    s.split(/(\{[^}]*\})/).forEach(function (p) { if (/^\{/.test(p)) { answers.push(p.slice(1, -1)); text.push(null); } else if (p) text.push(p); });
    return { answers: answers, text: text, sql: s.replace(/[{}]/g, '') };
  };
  function lit(v) { return v === null ? 'NULL' : typeof v === 'number' ? String(v) : "N'" + String(v).replace(/'/g, "''") + "'"; }
  // Запрос, который для каждой строки мини-таблицы отвечает: прошла условие (1) или нет (0)
  K.rowsSql = function (tb, cond) {
    var src = tb.rows.map(function (r, i) { return 'SELECT ' + i + ' AS rn_, ' + r.map(function (v, c) { return (tb.cols[c] === 'PayDate' ? 'CAST(' + lit(v) + ' AS datetime)' : lit(v)) + ' AS ' + tb.cols[c]; }).join(', '); }).join(' UNION ALL ');
    return 'SELECT CASE WHEN ' + cond + ' THEN 1 ELSE 0 END AS ok_ FROM (' + src + ') t ORDER BY rn_';
  };
  K.show = function (v) { return v === null || v === undefined ? 'NULL' : String(v); };

  /* Кроссворд: перебираем порядок слов и берём вариант, где поместилось больше слов.
     Возвращает { w, h, words: [{ w: слово, q: вопрос, x, y, d: 0 — по горизонтали | 1 — по вертикали, n: номер }] } */
  K.crossword = function (list, seed) {
    var rnd = K.rng(seed || 1), best = null, MW = 12, MH = 14;
    for (var a = 0; a < 80; a++) {
      var r = attempt(a ? K.shuffle(list, rnd) : list.slice().sort(function (p, q) { return q[0].length - p[0].length; }));
      var score = r.words.length * 100 + r.cross * 6 - r.w * r.h * 0.2;
      if (!best || score > best.score) { best = r; best.score = score; }
    }
    // номера: сверху вниз, слева направо; общий у двух слов с одной начальной клеткой
    var n = 0, nums = {};
    best.words.sort(function (p, q) { return p.y - q.y || p.x - q.x || p.d - q.d; });
    best.words.forEach(function (w) { var k = w.x + ',' + w.y; if (!nums[k]) nums[k] = ++n; w.n = nums[k]; });
    return best;
    function attempt(ws) {
      var grid = {}, dir = {}, placed = [], cross = 0, x0 = 0, y0 = 0, x1 = 0, y1 = 0;
      function at(x, y) { return grid[x + ',' + y]; }
      function put(item, x, y, d) {
        for (var i = 0; i < item[0].length; i++) { var k = (x + (d ? 0 : i)) + ',' + (y + (d ? i : 0)); grid[k] = item[0][i]; dir[k + '/' + d] = 1; }
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + (d ? 0 : item[0].length - 1)); y1 = Math.max(y1, y + (d ? item[0].length - 1 : 0));
        placed.push({ w: item[0], q: item[1], x: x, y: y, d: d });
      }
      function fits(word, x, y, d) {
        var ex = x + (d ? 0 : word.length - 1), ey = y + (d ? word.length - 1 : 0), hits = 0;
        if (Math.max(x1, ex) - Math.min(x0, x) >= MW || Math.max(y1, ey) - Math.min(y0, y) >= MH) return 0;
        if (at(x - (d ? 0 : 1), y - (d ? 1 : 0)) || at(ex + (d ? 0 : 1), ey + (d ? 1 : 0))) return 0;
        for (var i = 0; i < word.length; i++) {
          var cx = x + (d ? 0 : i), cy = y + (d ? i : 0), c = at(cx, cy);
          if (c) { if (c !== word[i] || dir[cx + ',' + cy + '/' + d]) return 0; hits++; }   // и не ложиться вдоль друг друга: NULL внутри NULLIF
          else if (at(cx + (d ? 1 : 0), cy + (d ? 0 : 1)) || at(cx - (d ? 1 : 0), cy - (d ? 0 : 1))) return 0;   // слова не должны касаться боками
        }
        return hits === word.length ? 0 : hits;
      }
      var queue = ws.slice(), tries = 0;
      put(queue.shift(), 0, 0, ws[0][0].length > MW ? 1 : 0);
      while (queue.length && tries < queue.length) {
        var it = queue.shift(), opts = [];
        placed.forEach(function (p) {
          for (var i = 0; i < p.w.length; i++) for (var j = 0; j < it[0].length; j++) if (p.w[i] === it[0][j]) {
            var d = p.d ? 0 : 1, x = p.x + (p.d ? 0 : i) - (d ? 0 : j), y = p.y + (p.d ? i : 0) - (d ? j : 0), k = fits(it[0], x, y, d);
            if (k) opts.push([k * 10 + rnd(), x, y, d, k]);
          }
        });
        if (opts.length) { opts.sort(function (p, q) { return q[0] - p[0]; }); put(it, opts[0][1], opts[0][2], opts[0][3]); cross += opts[0][4]; tries = 0; }
        else { queue.push(it); tries++; }
      }
      placed.forEach(function (p) { p.x -= x0; p.y -= y0; });
      return { w: x1 - x0 + 1, h: y1 - y0 + 1, words: placed, cross: cross };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
