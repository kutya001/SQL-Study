/* «Показать в движении»: анимация запроса самого ученика (глобальный объект Live).
   Движок (tsql-exec.js, trace) запоминает, какая строка дошла до какого этапа, а здесь из этого собираются кадры
   того же вида, что в анимациях уроков (js/app/scenekit.js), — их показывает тот же проигрыватель (js/app/scenes.js).

   Live.parts(sql)       — из чего состоит запрос: CTE, подзапросы во FROM, ветки UNION, сам запрос;
   Live.film(part, exec) — кадры одной части; exec(sql, { trace, traceAt }) выполняет запрос;
   Live.steps(sql, exec) — сколько строк осталось после каждого этапа (для сравнения с эталоном);
   Live.open / Live.compare — окна.
   Сборка кадров не требует браузера: её проверяет tools/validate-scenes.js на всех эталонах курса. */
(function (G) {
  'use strict';
  var L = G.Live = {}, T = G.TSQL, SETOP = { UNION: 1, INTERSECT: 1, EXCEPT: 1 }, MAXW = 20;

  /* ================= Разбор текста ================= */
  function toks(sql) {
    var d = 0;
    return T.tokenize(sql).map(function (t) {
      var w = t.type === 'kw' || (t.type === 'id' && !t.quoted) ? String(t.value).toUpperCase() : t.type === 'op' ? t.value : '';
      if (w === ')') d--;
      var r = { w: w, pos: t.pos, d: d, type: t.type, v: t.value };
      if (w === '(') d++;
      return r;
    });
  }
  function cut(sql, a, b) { return sql.slice(a, b).replace(/[\s;]+$/, ''); }
  // Инструкции пакета: начало, конец и общие табличные выражения
  function statements(sql) {
    var t = toks(sql), out = [], cur = null, i, prev;
    function end(pos) { if (cur) { cur.b = pos; out.push(cur); } cur = null; }
    for (i = 0; i < t.length; i++) {
      var x = t[i]; prev = t[i - 1];
      if (x.type === 'eof') { end(x.pos); break; }
      if (x.d) continue;
      if (x.w === ';') { end(x.pos); continue; }
      var starts = !cur || /^(DECLARE|USE)$/.test(x.w) || (x.w === 'SET' && cur.kind !== 'select') ||
        (x.w === 'SELECT' && (cur.kind !== 'select' || (cur.sel && !(prev && (SETOP[prev.w] || prev.w === 'ALL')))));
      if (starts) { end(x.pos); cur = { a: x.pos, i: i, kind: /^(SELECT|WITH|\()$/.test(x.w) ? 'select' : 'other', sel: false, ctes: [] }; }
      if (x.w === 'SELECT') cur.sel = true;
      if (x.w === 'WITH' && i === cur.i) i = readCtes(t, i + 1, cur) - 1;
    }
    return out;
  }
  function readCtes(t, i, st) {
    if (t[i] && t[i].w === 'XMLNAMESPACES') {     // WITH XMLNAMESPACES (…) — не таблица: идёт перед каждой частью запроса
      for (st.nsA = t[i].pos, i += 2; t[i] && (t[i].w !== ')' || t[i].d); i++);
      if (t[i]) { st.nsB = t[i].pos + 1; i++; }
      if (t[i] && t[i].w === ',') i++; else { st.main = t[i] ? t[i].pos : st.a; return i; }
    }
    while (t[i] && t[i].type === 'id') {
      var c = { name: t[i].v, a: t[i].pos }; i++;
      while (t[i] && t[i].w !== 'AS') i++;
      var o = i + 1, d = t[o] ? t[o].d : 0; c.from = t[o] ? t[o].pos + 1 : 0;
      for (i = o + 1; t[i] && !(t[i].w === ')' && t[i].d === d); i++) if (t[i].type === 'id' && String(t[i].v).toLowerCase() === c.name.toLowerCase()) c.rec = true;
      if (!t[i]) break;
      c.to = t[i].pos; c.b = c.to + 1; st.ctes.push(c); i++;
      if (t[i] && t[i].w === ',') { i++; continue; }
      break;
    }
    st.main = t[i] ? t[i].pos : st.a;
    return i;
  }
  // Предложения одного SELECT (без вложенных): { SELECT: [a, b], FROM: …, joins: [[a, b]] }
  function clauses(sql) {
    var t = toks(sql), r = { joins: [] }, marks = [], inFrom = false, j = null;
    t.forEach(function (x, i) {
      if (x.type === 'eof') { marks.push(['END', x.pos]); return; }
      if (x.d) return;
      var name = x.w === 'GROUP' || x.w === 'ORDER' ? x.w + ' BY' : /^(SELECT|FROM|WHERE|HAVING|OFFSET)$/.test(x.w) ? x.w : '';
      if (name) { if (j) { j[1] = x.pos; j = null; } inFrom = name === 'FROM'; marks.push([name, x.pos]); return; }
      if (x.w === 'DISTINCT' && t[i - 1].w === 'SELECT') r.DISTINCT = [x.pos, x.pos + 8];
      if (x.w === 'TOP' && !r.TOP) { var k = i + 1, e; while (t[k] && (t[k].d || /^(\(|\)|PERCENT|WITH|TIES)$/.test(t[k].w) || (k === i + 1 && t[k].type === 'num'))) { e = t[k]; k++; } r.TOP = [x.pos, e ? e.pos + String(e.w || e.v).length : x.pos + 3]; }
      if (!inFrom) return;
      var head = /^(JOIN|INNER|LEFT|RIGHT|FULL|CROSS)$/.test(x.w) && !(t[i + 1] && t[i + 1].w === '(') && !/^(INNER|LEFT|RIGHT|FULL|CROSS|OUTER)$/.test(t[i - 1].w);
      if (!head && x.w === 'OUTER' && t[i + 1] && t[i + 1].w === 'APPLY') head = true;
      if (head || x.w === ',') { if (j) j[1] = x.pos; j = [x.w === ',' ? x.pos + 1 : x.pos, 0]; r.joins.push(j); }
    });
    var last = marks[marks.length - 1]; if (j) j[1] = last[1];
    marks.forEach(function (m, i) { if (m[0] !== 'END' && !r[m[0]]) r[m[0]] = [m[1], marks[i + 1][1]]; });
    function trim(p) { var s = sql.slice(p[0], p[1]); p[1] = p[0] + s.replace(/[\s;]+$/, '').length; p[0] += s.length - s.replace(/^\s+/, '').length; return p; }
    Object.keys(r).forEach(function (k) { if (k === 'joins') r.joins.forEach(trim); else trim(r[k]); });
    if (r.FROM && r.joins.length) r.first = trim([r.FROM[0], r.joins[0][0]]);
    r.toks = t;
    return r;
  }

  /* ================= Части запроса ================= */
  L.parts = function (sql) {
    var sts = statements(sql), selects = sts.filter(function (s) { return s.kind === 'select'; }), out = [];
    selects.forEach(function (st, n) {
      var before = sql.slice(0, st.a); if (before.trim() && !/;\s*$/.test(before)) before += ';\n';
      var tag = selects.length > 1 ? 'Запрос ' + (n + 1) + ': ' : '', heads = [];
      function pre(k) { var hs = (st.nsB ? [sql.slice(st.nsA, st.nsB)] : []).concat(heads.slice(0, k)); return before + (hs.length ? 'WITH ' + hs.join(',\n') + '\n' : ''); }
      st.ctes.forEach(function (c, k) {
        var body = cut(sql, c.from, c.to).replace(/^\s+/, '');
        heads.push(sql.slice(c.a, c.b));
        if (c.rec) out.push({ kind: 'rec', name: tag + c.name, sql: body, run: pre(k + 1) + 'SELECT * FROM ' + quote(c.name), at: n, pre: '' });
        else explode(tag + c.name, body, pre(k), n);
      });
      explode(tag + (st.ctes.length || selects.length > 1 ? 'сам запрос' : 'Весь запрос'), cut(sql, st.ctes.length || st.nsB ? st.main : st.a, st.b), pre(st.ctes.length), n);
    });
    function quote(n) { return '[' + n + ']'; }
    function explode(name, text, pre, at) {
      var t = toks(text), br = [], a = 0, ops = [], i;
      for (i = 0; i < t.length; i++) if (!t[i].d && SETOP[t[i].w]) { br.push([a, t[i].pos]); var all = t[i + 1] && t[i + 1].w === 'ALL'; ops.push(t[i].w + (all ? ' ALL' : '')); a = t[i + (all ? 2 : 1)].pos; }
      if (br.length) {
        var tail = text.length; for (i = t.length - 1; i >= 0; i--) if (!t[i].d && t[i].w === 'ORDER' && t[i].pos > a) tail = t[i].pos;
        br.push([a, tail]);
        var list = br.map(function (b) { var s = cut(text, b[0], b[1]); while (/^\([\s\S]*\)$/.test(s)) s = s.slice(1, -1).trim(); return s; });
        list.forEach(function (s, k) { explode(name + ' — ' + (k + 1) + '-я часть', s, pre, at); });
        out.push({ kind: 'set', name: name, sql: text, run: pre + text, at: at, ops: ops, list: list.map(function (s) { return pre + s; }) });
        return;
      }
      // подзапросы, которые стоят прямо во FROM: их результат — отдельная таблица
      var from = false;
      for (i = 0; i < t.length; i++) {
        if (!t[i].d && /^(FROM|WHERE|GROUP|ORDER|HAVING)$/.test(t[i].w)) from = t[i].w === 'FROM';
        if (!from || t[i].d || t[i].w !== '(' || !t[i + 1] || t[i + 1].w !== 'SELECT' || !t[i - 1] || !/^(FROM|JOIN|,)$/.test(t[i - 1].w)) continue;
        for (var e = i + 1; t[e] && !(t[e].w === ')' && !t[e].d); e++);
        if (!t[e]) break;
        var al = t[e + 1] && t[e + 1].w === 'AS' ? t[e + 2] : t[e + 1];
        explode('подзапрос' + (al && al.type === 'id' ? ' ' + al.v : ''), cut(text, t[i + 1].pos, t[e].pos), pre, at); i = e;
      }
      out.push({ kind: 'select', name: name, sql: text, run: pre + text, at: at });
    }
    return out;
  };

  /* ================= Кадры ================= */
  function show(v) { return v === null || v === undefined ? 'NULL' : (v = String(v)).length > MAXW ? v.slice(0, MAXW - 1) + '…' : v; }
  function num(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function pl(n, a, b, c) { var x = Math.abs(n) % 100, y = x % 10; return num(n) + ' ' + (x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c); }
  function rowsN(n) { return pl(n, 'строка', 'строки', 'строк'); }
  function code(s) { return '`' + String(s).replace(/`/g, '') + '`'; }
  function uniq(l) { return l.filter(function (x, i) { return l.indexOf(x) === i; }); }

  L.film = function (part, exec) {
    var r = exec(part.run, { trace: true, traceAt: part.at });
    if (r.error) return { err: r.error, sql: part.sql, frames: [{ say: 'Отдельно эту часть выполнить нельзя: ' + r.error.message, blocks: [{ type: 'big', id: 'big', t: r.error.message, s: 'out' }] }] };
    var rs = r.results[r.results.length - 1] || null;
    if (part.kind === 'set') return setFilm(part, rs, exec);
    if (part.kind === 'rec') return recFilm(part, rs);
    return selectFilm(part.sql, r.trace || [], rs);
  };
  function result(rs, n, name) {
    var c = Math.min(rs.columns.length, 6);
    return { type: 'table', id: 'res', name: name || 'Результат', result: true, cols: rs.columns.slice(0, c).map(title), rows: rs.rows.slice(0, n).map(function (x, i) { return { k: 'o' + i, c: x.slice(0, c).map(show) }; }), note: note(Math.min(n, rs.rows.length), rs.rows.length) };
  }
  function title(c) { return /Отсутствует имя/.test(c) ? '' : c; }
  function note(a, b) { return a < b ? 'показано ' + num(a) + ' из ' + num(b) : ''; }
  function setFilm(part, rs, exec) {
    var lists = part.list.map(function (q) { var x = exec(q, { traceAt: part.at }); return x.error ? null : x.results[x.results.length - 1]; }), ns = lists.map(function (x) { return x ? x.rows.length : 0; }), sum = ns.reduce(function (a, b) { return a + b; }, 0), total = rs ? rs.rows.length : 0, op = uniq(part.ops);
    var fr = [{ say: 'Сначала каждый запрос выполняется **отдельно**: ' + ns.map(num).join(' и ') + ' строк.', blocks: lists.map(function (x, i) { return x ? Object.assign(result(x, 4, 'Часть ' + (i + 1)), { id: 'p' + i, result: false }) : null; }).filter(Boolean).slice(0, 3) }];
    var say = op.length > 1 ? 'Операции выполнены по порядку. Получилось ' + rowsN(total) + '.' : op[0] === 'UNION ALL' ? '**UNION ALL** сложил списки как есть: ' + ns.map(num).join(' + ') + ' = ' + num(total) + '.' : op[0] === 'UNION' ? '**UNION** сложил списки и убрал повторы: было ' + num(sum) + ', стало ' + num(total) + '.' : op[0] === 'INTERSECT' ? '**INTERSECT** оставил только то, что есть в обоих списках: ' + rowsN(total) + '.' : '**EXCEPT** убрал из первого списка всё, что есть во втором: было ' + num(ns[0]) + ', осталось ' + num(total) + '.';
    fr.push({ say: say, hl: op.length === 1 ? op[0] : null, blocks: [result(rs || { columns: [], rows: [] }, 9)] });
    return { sql: part.sql, frames: fr, counts: ns };
  }
  function recFilm(part, rs) {
    return { sql: part.sql, frames: [{ say: 'Это **рекурсивный** запрос: он берёт свой прошлый результат и добавляет к нему новые строки.', blocks: [result(rs, 3, part.name)] }, { say: 'Когда новых строк больше нет, он останавливается. Всего получилось ' + rowsN(rs.rows.length) + '.', blocks: [result(rs, 10, part.name)] }] };
  }

  function selectFilm(sql, trace, rs) {
    var C = clauses(sql), S = {}, fr = []; trace.forEach(function (s) { S[s.stage] = s; });
    function add(say, blocks, hl, o) { fr.push(Object.assign({ say: say, blocks: [].concat(blocks), hl: hl || null }, o || {})); }
    if (!S.FROM) {
      if (rs) { add('Здесь нет `FROM`: сервер просто вычисляет выражения.', result(rs, 1), C.SELECT); add('Получилась одна строка.', result(rs, 1)); }
      else add('Этот запрос ничего не вывел: он записал значения в переменные.', { type: 'big', id: 'big', t: 'таблицы результата нет' });
      return { sql: sql, frames: fr };
    }
    var F = S.FROM, W = S.WHERE, Gr = S['GROUP BY'], after = ['SELECT', 'DISTINCT', 'ORDER BY', 'TOP', 'OFFSET / FETCH'].map(function (k) { return S[k]; }).filter(Boolean), last = after[after.length - 1], sel = S.SELECT;
    if (!sel) { add('Запрос прочитал ' + rowsN(F.total) + ' и записал значения в переменные.', { type: 'big', id: 'big', t: 'таблицы результата нет' }, C.FROM); return { sql: sql, frames: fr }; }
    var names = aliases(C), src = pickCols(C, F.cols, 5);

    /* ---- какие строки показывать: дошедшие до конца и по паре отсеянных на каждом этапе ---- */
    function posMap(st) { if (!st.map) { st.map = new Map(); st.ids.forEach(function (id, i) { st.map.set(id, i); }); } return st.map; }
    function text(id) { return sel.row(posMap(sel).get(id)).join('\u0001'); }
    var small = F.total <= 8, groups = null, rows = [], gone = function (n) { if (!W) return []; var no = [], un = []; for (var i = 0; i < W.verdict.length && (no.length < n || un.length < 1); i++) { if (W.verdict[i] === 0 && no.length < n) no.push(i); if (W.verdict[i] === 2 && un.length < 1) un.push(i); } return no.slice(0, un.length ? n - 1 || 1 : n).concat(un); };
    var kept = last.ids.slice(0, 4), cutBy = [];
    after.forEach(function (st, i) {
      if (!i || st.ids.length === after[i - 1].ids.length) return;
      var m = posMap(st), was = after[i - 1].ids, miss = was.filter(function (id) { return !m.has(id); });
      if (st.stage === 'DISTINCT') { var have = {}; kept.forEach(function (id) { have[text(id)] = 1; }); miss = miss.slice(0, 3000).filter(function (id) { return have[text(id)]; }); if (miss.length < 1) miss = was.filter(function (id) { return !m.has(id); }); }
      cutBy = cutBy.concat(miss.slice(0, 2));
    });
    if (Gr) {
      var off = S.HAVING ? Gr.members.map(function (_, i) { return i; }).filter(function (i) { return S.HAVING.ids.indexOf(i) < 0; }) : [];
      groups = uniq(kept.slice(0, off.length || cutBy.length ? 2 : 3).concat(off.slice(0, 1), cutBy.slice(0, 1)));
      if (groups.length < 3) groups = uniq(groups.concat(Gr.members.map(function (_, i) { return i; }).slice(0, 6))).slice(0, 3);
      groups.sort(function (a, b) { return a - b; });
      groups.forEach(function (g) { rows = rows.concat(Gr.members[g].slice(0, 3)); });
      rows = rows.concat(gone(2));
    } else rows = kept.concat(cutBy, gone(3));
    if (small && !Gr) rows = F.total ? Array.apply(null, { length: F.total }).map(function (_, i) { return i; }) : [];
    rows = uniq(rows).sort(function (a, b) { return a - b; });

    /* ---- соединения ---- */
    var lv = joinLevels(F, rows);
    lv.forEach(function (x, q) { add(joinSay(x.rep), x.blocks, C.joins.length === F.joins.length ? C.joins[F.joins.indexOf(x.rep)] : C.FROM, { links: x.links }); });

    /* ---- FROM и WHERE ---- */
    var heads = short(src.map(function (i) { return F.cols[i]; }));
    function table(list, o, f) { return Object.assign({ type: 'table', id: 't', name: F.joins.length ? 'После соединения' : names.first || 'FROM', cols: heads.slice(), rows: list.map(function (id) { var x = F.row(id); return Object.assign({ k: 'r' + id, c: src.map(function (i) { return show(x[i]); }) }, f ? f(id) : {}); }) }, o || {}); }
    var pv = C.FROM && /\b(UN)?PIVOT\s*\(/i.exec(sql.slice(C.FROM[0], C.FROM[1]));
    if (pv) add(pv[1] ? '**UNPIVOT** сложил столбцы обратно в строки: получилось ' + rowsN(F.total) + '.' : '**PIVOT** превратил значения в столбцы и посчитал итоги: получилось ' + rowsN(F.total) + '.', table(rows, { name: pv[1] ? 'UNPIVOT' : 'PIVOT', note: note(rows.length, F.total) }), C.FROM);
    else if (!F.total) add('Строк нет: ' + (F.joins.length ? 'соединение не нашло ни одной пары.' : 'таблица пустая.'), table([]), C.FROM);
    else add(F.joins.length ? 'После соединений — ' + rowsN(F.total) + '. Дальше запрос работает с ними.' : '**FROM** берёт все строки' + (names.first ? ' таблицы ' + code(names.first) : '') + ': ' + num(F.total) + '.', table(rows, { note: note(rows.length, F.total) }), F.joins.length ? C.FROM : C.first || C.FROM);
    var pass = rows;
    if (W) {
      var no = 0, un = 0, WORD = ['✕ нет', '✓ да', '? неизвестно'], SIGN = ['✕', '✓', '?']; W.verdict.forEach(function (v) { if (v === 0) no++; else if (v === 2) un++; });
      var parts = W.parts && W.parts.length <= 3 ? W.parts : null;
      var say = '**WHERE** проверил ' + rowsN(F.total) + ': прошли ' + num(W.total) + ', не прошли ' + num(no) + (un ? ', «неизвестно» — ' + num(un) + ' (там `NULL`)' : '') + '.';
      if (!W.total) say = '**WHERE** не пропустил **ни одной** строки. Проверьте условие' + (un ? ': у ' + num(un) + ' ответ «неизвестно» из-за `NULL`.' : '.'); else if (W.total === F.total) say = '**WHERE** пропустил все строки: условие ничего не отсекло.';
      add(say, table(rows, parts ? { cols: heads.concat(parts.map(function (p) { return show(p.text); })) } : {}, function (id) {
        var v = W.verdict[id], o = { s: v === 1 ? 'ok' : 'out', tag: WORD[v] };
        if (parts) { o.c = src.map(function (i) { return show(F.row(id)[i]); }).concat(parts.map(function (p) { return SIGN[p.test(id)]; })); o.hc = parts.map(function (_, i) { return heads.length + i; }); }
        return o;
      }), C.WHERE);
      pass = rows.filter(function (id) { return W.verdict[id] === 1; });
      if (W.total && W.total < F.total) add('Дальше идут только ' + rowsN(W.total) + '.', table(pass, { note: note(pass.length, W.total) }), C.WHERE);
    }

    /* ---- результат: ключи строк те же, поэтому они плавно переезжают ---- */
    var nc = Math.min(sel.cols.length, 6), outCols = sel.cols.slice(0, nc).map(title);
    function out(st, ids, o, f) { var m = posMap(st); return Object.assign({ type: 'table', id: Gr ? 'res' : 't', name: Gr ? 'Результат' : 'SELECT', cols: outCols.slice(), rows: ids.filter(function (id) { return m.has(id); }).sort(function (a, b) { return m.get(a) - m.get(b); }).map(function (id) { return Object.assign({ k: (Gr ? 'g' : 'r') + id, c: st.row(m.get(id)).slice(0, nc).map(show) }, f ? f(id) : {}); }) }, o || {}); }
    var alive = pass, over = C.SELECT && /\bOVER\s*\(/i.test(sql.slice(C.SELECT[0], C.SELECT[1]));
    if (Gr) {
      var gc = aggCol(C, F.cols, src), keyed = Gr.keys.length > 0, gname = function (g) { return keyed ? Gr.key(g).map(show).join(' · ') : 'вся таблица'; };
      if (keyed && pass.length) add('**GROUP BY** ищет строки с одинаковым значением ' + Gr.keys.map(code).join(', ') + ' — они одного цвета.', table(pass, {}, function (id) { for (var i = 0; i < groups.length; i++) if (Gr.members[groups[i]].indexOf(id) >= 0) return { g: i }; return { s: 'dim' }; }), C['GROUP BY']);
      var zones = function (f) { return { type: 'zones', id: 'g', boxes: groups.map(function (g, i) { var m = Gr.members[g], ex = m.filter(function (id) { return rows.indexOf(id) >= 0; }).slice(0, 3); return Object.assign({ k: 'g' + g, t: gname(g), g: i, sum: rowsN(m.length), items: ex.map(function (id) { return { k: 'g' + g + 'r' + id, t: show(F.row(id)[gc]), from: 't/r' + id }; }).concat(m.length > ex.length ? [{ k: 'g' + g + 'more', t: 'ещё ' + num(m.length - ex.length) }] : []) }, f ? f(g) : {}); }) }; };
      add(keyed ? 'Получилось ' + pl(Gr.total, 'группа', 'группы', 'групп') + (groups.length < Gr.total ? ', на экране — ' + groups.length : '') + '. Над каждой — сколько в ней строк.' : 'Функция без `GROUP BY` считает **всю таблицу** как одну группу.', zones(), C['GROUP BY'] || C.SELECT);
      if (S.HAVING) add('**HAVING** проверил группы: осталось ' + num(S.HAVING.total) + ' из ' + num(Gr.total) + '.', zones(function (g) { return { s: S.HAVING.ids.indexOf(g) >= 0 ? 'ok' : 'out' }; }), C.HAVING);
      alive = groups.filter(function (g) { return posMap(sel).has(g); });
      add(keyed ? '**SELECT**: одна группа — одна строка результата.' + (over ? ' Оконные функции посчитаны уже по группам.' : '') : 'Все строки свернулись в **одну**.', out(sel, alive, { note: note(alive.length, sel.total) }, function (g) { return { g: groups.indexOf(g), from: 'g/g' + g }; }), C.SELECT);
    } else {
      add('**SELECT** ' + (over ? 'посчитал оконные функции рядом с каждой строкой: строки не свернулись.' : 'вычислил столбцы результата.'), out(sel, alive, { note: note(alive.length, sel.total) }), C.SELECT);
    }
    after.slice(1).forEach(function (st, i) {
      var was = after[i], cutN = was.ids.length - st.ids.length, m = posMap(st), S1 = st.stage, H = { DISTINCT: C.DISTINCT, TOP: C.TOP, 'ORDER BY': C['ORDER BY'], 'OFFSET / FETCH': C.OFFSET }[S1];
      if (S1 === 'ORDER BY') { add('**ORDER BY** расставил строки по порядку.', out(st, alive, { note: note(alive.length, st.total) }), H); return; }
      if (cutN && alive.some(function (id) { return !m.has(id); })) add(S1 === 'DISTINCT' ? '**DISTINCT** нашёл повторы.' : 'Лишнее отрезаем.', out(was, alive, {}, function (id) { return m.has(id) ? { s: 'ok' } : { s: 'out', tag: S1 === 'DISTINCT' ? 'повтор' : 'отрезано' }; }), H);
      alive = alive.filter(function (id) { return m.has(id); });
      add(S1 === 'DISTINCT' ? (cutN ? '**DISTINCT** убрал повторы: было ' + num(was.ids.length) + ', стало ' + num(st.total) + '.' : '**DISTINCT** повторов не нашёл — здесь он лишний.') : S1 === 'TOP' ? '**TOP** оставил ' + num(st.total) + ' из ' + num(was.ids.length) + '.' : '**OFFSET / FETCH** взял ' + num(st.total) + ' из ' + num(was.ids.length) + '.', out(st, alive, { note: note(alive.length, st.total) }), H);
    });
    add(last.total ? 'Готово: в результате ' + rowsN(last.total) + '.' : 'Результат пустой: до конца не дошла ни одна строка.', out(last, alive, { name: 'Результат', result: true, note: note(alive.length, last.total) }));
    if (S.FOR && rs) add('**' + S.FOR.cols[0] + '** собрал ' + (last.total === 1 ? 'строку' : 'все строки') + ' в один текст: ' + rowsN(last.total) + ' → одно значение.', result(rs, 1));
    return { sql: sql, frames: fr };

    /* ---- вспомогательное ---- */
    function joinLevels(F, rows) {
      var js = F.joins || [], res = [], cur = rows.slice(), q; if (!js.length) return res;
      for (q = js.length - 1; q >= 0; q--) {
        var rep = js[q], next = js[q + 1]; if (next && rep.l.length !== next.left.n) break;   // справа — тоже соединение: по шагам не разложить
        var ks = uniq(cur).filter(function (k) { return k >= 0; }).slice(0, 5), li = uniq(ks.map(function (k) { return rep.l[k]; }).filter(function (i) { return i >= 0; }));
        var lost = lone(rep.l, rep.r, rep.left.n), lostR = lone(rep.r, rep.l, rep.right.n);
        var ls = uniq(li.concat(lost.list.slice(0, 2))).sort(byNum), ri = uniq(ks.map(function (k) { return rep.r[k]; }).filter(function (i) { return i >= 0; }));
        rep.lost = lost.n; rep.lostR = lostR.n; rep.many = lost.many;
        var rs2 = uniq(ri.concat(/APPLY/.test(rep.kind) ? [] : lostR.list.slice(0, 1))).sort(byNum);
        var lc = sideCols(rep.left.cols, rep.on.map(function (p) { return p[0]; })), rc = sideCols(rep.right.cols, rep.on.map(function (p) { return p[1]; }));
        res.unshift({ rep: rep, links: ks.filter(function (k) { return rep.l[k] >= 0 && rep.r[k] >= 0; }).map(function (k) { return { a: 'L' + q + '/' + rep.l[k], b: 'R' + q + '/' + rep.r[k] }; }),
          blocks: [side('L' + q, q ? 'Уже соединено' : side1(rep.left.cols), rep.left, ls, lc, lost.set, rep.on.map(function (p) { return p[0]; })), side('R' + q, side1(rep.right.cols), rep.right, rs2, rc, lostR.set, rep.on.map(function (p) { return p[1]; }))] });
        cur = ks.map(function (k) { return rep.l[k]; });
      }
      return res;
    }
    function byNum(a, b) { return a - b; }
    function lone(own, other, n) { var c = new Uint32Array(n), i, list = [], set = {}, k = 0, many = 0; for (i = 0; i < own.length; i++) if (own[i] >= 0 && other[i] >= 0) c[own[i]]++; for (i = 0; i < n; i++) { if (!c[i]) { k++; if (list.length < 3) { list.push(i); set[i] = 1; } } else if (c[i] > 1) many++; } return { n: k, list: list, set: set, many: many }; }
    function side1(cols) { var a = /^([^.]+)\./.exec(cols[0] || ''); return a ? names.map[a[1].toLowerCase()] || a[1] : 'Таблица'; }
    function side(id, name, tb, ids, cols, lost, on) { return { type: 'table', id: id, name: name, cols: short(cols.map(function (i) { return tb.cols[i]; })), hot: on.map(function (i) { return cols.indexOf(i); }).filter(function (i) { return i >= 0; }), rows: ids.map(function (i) { var x = tb.row(i); return { k: String(i), c: cols.map(function (j) { var v = show(x[j]); return v.length > 15 ? v.slice(0, 14).replace(/…$/, '') + '…' : v; }), s: lost[i] ? '' : 'ok', tag: lost[i] ? 'пары нет' : '' }; }), note: note(ids.length, tb.n) }; }
    function sideCols(cols, on) { return uniq(on.concat(pickCols(C, cols, 3))).slice(0, 3).sort(byNum); }
  }
  function joinSay(j) {
    var k = j.kind, n = j.l.length, a = j.left.n, b = j.right.n, many = j.many ? ' У ' + pl(j.many, 'строки', 'строк', 'строк') + ' слева несколько пар — они повторятся.' : '';
    if (k === 'CROSS') return '**Каждая с каждой**: ' + num(a) + ' × ' + num(b) + ' = ' + rowsN(n) + '.';
    if (/APPLY/.test(k)) return 'Подзапрос справа выполнен **для каждой** из ' + num(a) + ' строк слева.' + (j.lost ? ' Ничего не нашёл для ' + num(j.lost) + (k === 'CROSSAPPLY' ? ': они исчезнут.' : ': там будет `NULL`.') : '');
    var s = 'Слева ' + rowsN(a) + ', справа ' + num(b) + '. ';
    if (k === 'INNER') return s + (j.lost ? 'Без пары слева — ' + num(j.lost) + ': **JOIN** их уберёт.' : 'Пара нашлась для каждой строки слева.') + many;
    if (k === 'LEFT') return s + (j.lost ? 'Без пары слева — ' + num(j.lost) + ': **LEFT JOIN** их оставит, справа будет `NULL`.' : 'Пара нашлась для каждой строки слева.') + many;
    if (k === 'RIGHT') return s + (j.lostR ? 'Без пары справа — ' + num(j.lostR) + ': **RIGHT JOIN** их оставит.' : 'Пара нашлась для каждой строки справа.') + many;
    return s + 'Без пары слева — ' + num(j.lost) + ', справа — ' + num(j.lostR) + ': **FULL JOIN** оставит всех.' + many;
  }
  // Имена таблиц по псевдонимам: c → «Clients c»
  function aliases(C) {
    var t = C.toks, r = { map: {}, first: '' }; if (!C.FROM) return r;
    for (var i = 0; i < t.length; i++) {
      if (t[i].d || t[i].pos < C.FROM[0] || t[i].pos >= C.FROM[1] || !/^(FROM|JOIN|,|APPLY)$/.test(t[i].w)) continue;
      var k = i + 1, n = ''; if (!t[k]) break;
      if (t[k].w === '(') { n = t[k + 1] && t[k + 1].w === 'VALUES' ? 'список VALUES' : 'подзапрос'; while (t[k] && !(t[k].w === ')' && !t[k].d)) k++; k++; }
      else { var sys = /^(INFORMATION_SCHEMA|SYS)$/.test(t[k].w) ? t[k].v + '.' : ''; while (t[k] && t[k].type === 'id') { n = sys + t[k].v; k++; if (t[k] && t[k].w === '.') { k++; while (t[k] && t[k].w === '.') k++; } else break; } }
      if (t[k] && t[k].w === 'AS') k++;
      var al = t[k] && t[k].type === 'id' && !t[k].d ? t[k].v : '';
      r.map[(al || n).toLowerCase()] = al && al.toLowerCase() !== n.toLowerCase() ? n + ' ' + al : n;
      if (!r.first) r.first = /^(подзапрос|список)/.test(n) ? (al || n) : n;
    }
    return r;
  }
  function short(cols) { var n = cols.map(function (c) { return c.replace(/^[^.]*\./, ''); }); return n.map(function (x, i) { return n.indexOf(x) === n.lastIndexOf(x) ? x : cols[i]; }); }
  // Столбцы, о которых говорит запрос: сначала из WHERE и GROUP BY, потом из SELECT, ORDER BY и ON
  function pickCols(C, cols, max) {
    var t = C.toks, low = cols.map(function (c) { var p = c.toLowerCase().split('.'); return p.length > 1 ? [p[0], p.slice(1).join('.')] : ['', p[0]]; }), got = [];
    ['WHERE', 'GROUP BY', 'SELECT', 'HAVING', 'ORDER BY', 'FROM'].forEach(function (k) {
      if (!C[k]) return;
      t.forEach(function (x, i) {
        if (x.pos < C[k][0] || x.pos >= C[k][1] || x.type !== 'id' || (t[i + 1] && t[i + 1].w === '.')) return;
        var q = t[i - 1] && t[i - 1].w === '.' && t[i - 2] ? String(t[i - 2].v).toLowerCase() : '', v = String(x.v).toLowerCase();
        low.forEach(function (c, j) { if (c[1] === v && (!q || !c[0] || c[0] === q) && got.indexOf(j) < 0) got.push(j); });
      });
    });
    got = got.slice(0, max);
    for (var i = 0; i < cols.length && got.length < Math.min(max, got.length < 2 ? 3 : 2); i++) if (got.indexOf(i) < 0) got.push(i);
    return got.sort(function (a, b) { return a - b; });
  }
  // Столбец, который считает агрегатная функция: его значения лежат в «корзинах»
  function aggCol(C, cols, src) {
    var t = C.toks, i, k, names = short(cols).map(function (c) { return c.toLowerCase().replace(/^.*\./, ''); });
    for (i = 0; i < t.length; i++) if (/^(SUM|AVG|MIN|MAX|COUNT|STRING_AGG)$/.test(t[i].w) && t[i + 1] && t[i + 1].w === '(') for (k = i + 2; t[k] && t[k].d > t[i + 1].d; k++) if (t[k].type === 'id' && !(t[k + 1] && t[k + 1].w === '.')) { var j = names.indexOf(String(t[k].v).toLowerCase()); if (j >= 0) return j; }
    return src[0] || 0;
  }

  /* ================= Этапы для сравнения с эталоном ================= */
  L.steps = function (sql, exec) {
    var ps; try { ps = L.parts(sql); } catch (e) { return null; }
    var p = ps[ps.length - 1]; if (!p) return null;
    var r = exec(p.run, { trace: true, traceAt: p.at }); if (r.error || !r.results.length) return null;
    var list = [];
    if (p.kind === 'select') (r.trace || []).forEach(function (s) {
      if (s.stage === 'FROM') list.push([(s.joins || []).length ? 'FROM и JOIN' : 'FROM', s.total]);
      else if (s.stage !== 'SELECT' && s.stage !== 'ORDER BY') list.push([s.stage === 'GROUP BY' ? 'GROUP BY: групп' : s.stage, s.total]);
    });
    list.push(['Результат', r.results[r.results.length - 1].rows.length]);
    return { list: list, one: ps.length === 1, kind: p.kind };
  };

  // Показать в движении можно только чтение: скрипт, который что-то меняет или состоит из команд языка, кадрами не разобрать
  var CMD = /\b(?:INSERT|UPDATE|DELETE|MERGE|TRUNCATE|CREATE|ALTER|DROP|EXEC|EXECUTE|IF|WHILE|BEGIN|COMMIT|ROLLBACK|PRINT|GRANT|REVOKE|DENY|BACKUP|RESTORE|DBCC|KILL|CURSOR|GOTO|THROW|RAISERROR|RETURN|WAITFOR|GO)\b/i;
  L.ok = function (sql) {
    var code = G.Checker ? G.Checker.stripCode(sql) : String(sql);
    return !CMD.test(code.replace(/\[[^\]]*\]/g, ' ').replace(/\bDROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?#\w+(?:\s*,\s*#\w+)*/gi, ' '));
  };

  /* ================= Окна ================= */
  // ctx — своя база вместо учебной: { db, xo } (песочница)
  function execFor(packId, ctx) {
    var A = G.App, db = ctx && ctx.db || A.dbFor(packId), xo = ctx && ctx.xo || A.execOpts(packId), now = xo.now != null ? xo.now : T.localNow();   // одно «сейчас» на все части
    return function (sql, o) { return T.execute(sql, db, Object.assign({}, xo, { now: now, trace: false, write: false, session: null }, o)); };
  }
  L.open = function (sql, packId, ctx) {
    var U = G.U, ps, exec = execFor(packId || 'bank', ctx);
    try { ps = L.parts(sql); } catch (e) { ps = []; }
    if (!ps.length) { U.toast('Показать можно только запрос SELECT', 'warn'); return null; }
    ps = ps.slice(-10);
    var sc = { title: 'Ваш запрос по шагам', params: {}, film: function (p) { return L.film(ps[p.part === undefined ? ps.length - 1 : p.part], exec); } };
    if (ps.length > 1) sc.params.part = { t: 'Часть запроса', o: ps.map(function (x, i) { return [x.name, i]; }), def: ps.length - 1 };
    return G.Scenes.show(sc);
  };
  // Кнопка для вкладок результата
  L.button = function (sql, packId, ctx) {
    return G.U.h('button.btn.small.live-btn', { type: 'button', title: 'Показать в движении: что происходит со строками на каждом шаге вашего запроса', 'data-guide': 'live', onclick: function () { L.open(sql, packId, ctx); } }, G.Icon('film', 16), G.U.h('span.bl', 'Показать в движении'));
  };
  // «Где расхождение»: лишние и недостающие строки, число строк на каждом этапе
  L.compare = function (task, sql, packId) {
    if (task.write) return compareWrite(task, sql, packId);
    var U = G.U, h = U.h, exec = execFor(packId), mine = exec(sql), sol = exec(task.solution), Ch = G.Checker, box = h('div.live-cmp');
    if (mine.error || sol.error) return null;
    var a = Ch.lastSet(mine), b = Ch.lastSet(sol), d = a && b && a.columns.length === b.columns.length ? Ch.diff(a, b) : null, m = L.steps(sql, exec), s = L.steps(task.solution, exec);
    if (!a) box.appendChild(h('p', 'Запрос не вывел таблицу.'));
    else if (!d) box.appendChild(h('p', 'Сначала исправьте столбцы: у вас их ' + a.columns.length + ', а нужно ' + b.columns.length + '.'));
    else {
      var bit = function (title, list, cls, hint) { if (!list.length) return; box.appendChild(h('h4.' + cls, title + ': ' + num(list.length))); box.appendChild(h('p.muted.small', hint)); box.appendChild(G.Grid.table(a.columns, list.slice(0, 5), a.kinds, { max: 5 })); };
      bit('Лишние строки', d.extra, 'bad', 'Есть у вас, но в ответе их быть не должно. Найдите, какое условие должно было их отсечь.');
      bit('Не хватает строк', d.missing, 'warn', 'Должны быть в ответе, но у вас их нет. Возможно, их убрал WHERE или JOIN.');
      if (!d.extra.length && !d.missing.length) box.appendChild(h('p', 'Все строки совпадают. Проверьте порядок строк и названия столбцов.'));
    }
    if (m && s && m.kind === 'select' && s.kind === 'select') {
      var names = uniq(m.list.concat(s.list).map(function (x) { return x[0]; })), get = function (l, n) { var f = l.filter(function (x) { return x[0] === n; })[0]; return f ? f[1] : null; }, ord = ['FROM', 'FROM и JOIN', 'WHERE', 'GROUP BY: групп', 'HAVING', 'DISTINCT', 'TOP', 'OFFSET / FETCH', 'Результат'];
      names.sort(function (x, y) { return ord.indexOf(x) - ord.indexOf(y); });
      box.appendChild(h('h4', 'Сколько строк осталось после каждого шага'));
      box.appendChild(h('table.kv.live-steps', h('tr', h('th', 'Шаг'), h('th', 'У вас'), h('th', 'В решении')), names.map(function (n) { var x = get(m.list, n), y = get(s.list, n); return h('tr' + (x === y ? '' : '.diff'), h('td', n), h('td', x === null ? 'нет' : num(x)), h('td', y === null ? 'нет' : num(y))); })));
      box.appendChild(h('p.muted.small', 'Первый шаг, где числа разошлись, — место, с которого стоит начать.' + (m.one && s.one ? '' : ' Сравниваются главные запросы, без CTE и подзапросов.') + ' Решать можно по-разному, поэтому отличие — ещё не всегда ошибка.'));
    }
    var w = U.modal('Где расхождение', box, [{ text: 'Показать мой запрос в движении', onclick: function () { setTimeout(function () { L.open(sql, packId); }, 0); } }, { text: 'Закрыть', primary: true }]);
    w.el.classList.add('solid');
    return box;
  };
  // Задача на изменение: какая таблица после скрипта ученика отличается от таблицы после решения
  function compareWrite(task, sql, packId) {
    var A = G.App, U = G.U, h = U.h, Ch = G.Checker, r = Ch.check(task, sql, A.dbFor(packId), Object.assign({ diff: true }, A.execOpts(packId))), p = r.probe, box = h('div.live-cmp');
    if (!r.res || (r.res.error && !p)) return null;
    box.appendChild(h('p', r.msg));
    if (p && p.eerr) {
      box.appendChild(h('h4', 'Проверочная команда')); box.appendChild(code(p.sql));
      box.appendChild(h('p', 'После решения она заканчивается ошибкой ' + p.eerr.number + ': ', h('i', p.eerr.message)));
      box.appendChild(p.uerr ? h('p', 'После вашего скрипта — ошибкой ' + p.uerr.number + ': ', h('i', p.uerr.message)) : h('p', 'После вашего скрипта она выполняется, то есть база пропускает то, что должна запрещать.'));
    } else if (p && p.uerr) { box.appendChild(h('h4', 'Проверочный запрос')); box.appendChild(code(p.sql)); box.appendChild(G.Grid.errorBox(p.uerr)); }
    else if (p && p.user && p.exp) {
      var u = p.user, e = p.exp, name = p.name ? 'Таблица ' + p.name : 'Проверочный запрос';
      box.appendChild(h('h4', name)); box.appendChild(h('p.muted.small', 'Сравнивается ответ на один и тот же запрос после вашего скрипта и после решения:')); box.appendChild(code(p.sql));
      if (u.columns.length === e.columns.length) {
        var d = Ch.diff(u, e);
        part('Лишнее у вас', d.extra, 'bad', 'Так быть не должно: эти строки не изменены, изменены неверно или не удалены.', u);
        part('Должно быть', d.missing, 'warn', 'Такие строки есть после решения, а у вас их нет.', e);
      } else box.appendChild(h('table.kv.live-steps', h('tr', h('td', 'Столбцы у вас'), h('td', u.columns.join(', '))), h('tr', h('td', 'Столбцы в решении'), h('td', e.columns.join(', ')))));
    } else if (r.exp && (task.check || {}).result && Ch.lastSet(r.res) && Ch.lastSet(r.exp)) {
      var a = Ch.lastSet(r.res), b = Ch.lastSet(r.exp);
      if (a.columns.length === b.columns.length) { var d2 = Ch.diff(a, b); part('Лишние строки', d2.extra, 'bad', 'Есть у вас, но в результате их быть не должно.', a); part('Не хватает строк', d2.missing, 'warn', 'Должны быть в результате, но у вас их нет.', b); }
    }
    if (r.diff && r.diff.length && G.DbDiff) { box.appendChild(h('h4', 'Что изменил ваш скрипт')); box.appendChild(G.DbDiff.view(r.diff)); }
    U.modal('Где расхождение', box, [{ text: 'Закрыть', primary: true }]).el.classList.add('solid');
    return box;
    function code(s) { var c = h('pre.code'); c.innerHTML = G.highlightSQL(s); return c; }
    function part(title, list, cls, hint, rs) { if (!list.length) return; box.appendChild(h('h4.' + cls, title + ': ' + num(list.length))); box.appendChild(h('p.muted.small', hint)); box.appendChild(G.Grid.table(rs.columns, list.slice(0, 8), rs.kinds, { max: 8 })); }
  }
})(typeof window !== 'undefined' ? window : globalThis);
