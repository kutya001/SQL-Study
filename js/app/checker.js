/* ============================================================
   Проверка заданий: сравнение результата ученика с эталоном.
   Обычная задача — сравниваются таблицы результата.
   Задача на изменение (write: true) — скрипт ученика и эталон
   выполняются каждый на своей копии базы, а потом одинаковые
   проверочные запросы (probe) сравнивают, что получилось.
   ============================================================ */
(function (G) {
  'use strict';
  var C = G.Checker = {};
  var T = G.TSQL;
  var NUM = { int: 1, decimal: 1, float: 1, bit: 1 };

  C.lastSet = function (res) { return res && res.results && res.results.length ? res.results[res.results.length - 1] : null; };

  // убрать комментарии и строки, чтобы искать ключевые слова в коде
  C.stripCode = function (sql) {
    // за один проход: «--» внутри строки — это текст, а апостроф внутри комментария — не начало строки
    return String(sql || '').replace(/N?'(?:[^']|'')*'|--[^\n]*|\/\*[\s\S]*?\*\//g, function (m) { return m[0] === "'" || m[1] === "'" ? "''" : ' '; });
  };

  function norm(v, kind, disp, text) {
    if (v === null || v === undefined) return '∅';
    if (text && !NUM[kind]) return 's' + String(disp);
    if (NUM[kind]) return 'n' + (Math.round(Number(v) * 1e6) / 1e6);
    if (kind === 'date' || kind === 'datetime' || kind === 'time') return 'd' + v;
    if (typeof disp === 'string' && /^-?\d+(\.\d+)?$/.test(disp.trim())) return 'n' + (Math.round(parseFloat(disp) * 1e6) / 1e6);
    return 's' + String(disp);
  }
  // Число, записанное текстом, равно числу: '15' и 15. Но если в столбце эталона есть текст с нулём впереди
  // (телефон, код, счёт), столбец сравнивается как текст: '0555' и '555' — разные значения
  function textCols(exp) {
    return exp.kinds.map(function (k, j) { return !NUM[k] && !/^(date|datetime|time)$/.test(k) && exp.rows.some(function (r) { return typeof r[j] === 'string' && /^\s*-?0\d+(\.\d+)?\s*$/.test(r[j]); }); });
  }
  function rowKeys(rs, text) {
    return rs.raw.map(function (r, i) {
      return r.map(function (v, j) { return norm(v, rs.kinds[j], rs.rows[i][j], text[j]); });
    });
  }
  function showRow(rs, i) {
    return '(' + rs.rows[i].map(function (v) { return v === null ? 'NULL' : v; }).join(', ') + ')';
  }

  // Какие строки лишние и каких не хватает (для окна «Где расхождение»)
  C.diff = function (user, exp) {
    function key(r) { return r.join('\u0001'); }
    var tx = textCols(exp), uk = rowKeys(user, tx).map(key), ek = rowKeys(exp, tx).map(key), c = {}, out = { extra: [], missing: [] };
    ek.forEach(function (k) { c[k] = (c[k] || 0) + 1; });
    uk.forEach(function (k, i) { if (c[k]) c[k]--; else out.extra.push(user.rows[i]); });
    c = {}; uk.forEach(function (k) { c[k] = (c[k] || 0) + 1; });
    ek.forEach(function (k, i) { if (c[k]) c[k]--; else out.missing.push(exp.rows[i]); });
    return out;
  };

  C.compare = function (user, exp, spec) {
    spec = spec || {};
    if (!user) return { ok: false, msg: 'Запрос не вернул таблицу результатов. Нужен SELECT, который выводит данные.' };
    if (user.columns.length !== exp.columns.length) {
      return { ok: false, msg: 'В вашем результате столбцов: ' + user.columns.length + ', а нужно: ' + exp.columns.length + '. Ожидаемые столбцы: ' + exp.columns.join(', ') + '.' };
    }
    if (user.rows.length !== exp.rows.length) {
      var more = user.rows.length > exp.rows.length;
      return {
        ok: false, msg: 'Получено строк: ' + user.rows.length + ', ожидается: ' + exp.rows.length + '. ' +
          (more ? 'Похоже, в результат попали лишние строки — проверьте условия фильтра, соединения или дубли.' : 'Похоже, часть строк потерялась — возможно, фильтр слишком строгий или соединение отбрасывает строки.')
      };
    }
    var tx = textCols(exp), uk = rowKeys(user, tx), ek = rowKeys(exp, tx);
    var us = uk.map(function (r) { return r.join('\u0001'); }), es = ek.map(function (r) { return r.join('\u0001'); });
    // сравнение как мультимножеств
    var cnt = {};
    es.forEach(function (k) { cnt[k] = (cnt[k] || 0) + 1; });
    var extra = -1;
    for (var i = 0; i < us.length; i++) { if (cnt[us[i]]) cnt[us[i]]--; else if (extra < 0) extra = i; }
    if (extra >= 0) {
      var missing = -1;
      var cnt2 = {}; us.forEach(function (k) { cnt2[k] = (cnt2[k] || 0) + 1; });
      for (var j = 0; j < es.length; j++) { if (cnt2[es[j]]) cnt2[es[j]]--; else { missing = j; break; } }
      var msg = 'Количество строк совпадает, но значения отличаются.';
      var trimKey = function (arr) { return arr.map(function (k) { return k.replace(/^s\s+|\s+$/g, function (m) { return m[0] === 's' ? 's' : ''; }); }).join('\u0001'); };
      var tset = {}; ek.forEach(function (r) { var k = trimKey(r); tset[k] = (tset[k] || 0) + 1; });
      var onlySpaces = uk.every(function (r) { var k = trimKey(r); if (tset[k]) { tset[k]--; return true; } return false; });
      if (onlySpaces) return { ok: false, msg: 'Почти верно: значения отличаются только лишними пробелами в начале или конце текста (в таблице их не видно). Например, при склейке с NULL-значением может остаться «висящий» пробел.' };
      if (missing >= 0) msg += ' Например, ожидалась строка ' + showRow(exp, missing) + ', а у вас есть ' + showRow(user, extra) + '.';
      msg += ' Проверьте формулы, порядок столбцов, округление и фильтры.';
      return { ok: false, msg: msg };
    }
    // порядок строк
    if (spec.ordered) {
      for (var k = 0; k < us.length; k++) if (us[k] !== es[k]) return { ok: false, msg: 'Строки верные, но порядок другой. Проверьте ORDER BY (направление ASC/DESC и порядок столбцов сортировки).' };
    } else if (spec.order) {
      for (var r = 1; r < user.raw.length; r++) {
        for (var q = 0; q < spec.order.length; q++) {
          var ci = spec.order[q][0], desc = spec.order[q][1] === 'desc';
          var a = user.raw[r - 1][ci], b = user.raw[r][ci], c;
          if (a === null && b === null) c = 0; else if (a === null) c = -1; else if (b === null) c = 1;
          else c = T.cmpVal(a, b, NUM[user.kinds[ci]] ? 'num' : user.kinds[ci]);
          if (desc) c = -c;
          if (c < 0) break;
          if (c > 0) return { ok: false, msg: 'Строки верные, но они отсортированы не так, как просили. Нужна сортировка: ' + spec.order.map(function (o) { return exp.columns[o[0]] + (o[1] === 'desc' ? ' по убыванию' : ' по возрастанию'); }).join(', затем ') + '.' };
        }
      }
    }
    if (spec.names) {
      for (var n = 0; n < exp.columns.length; n++) {
        if (String(user.columns[n]).toLowerCase() !== String(exp.columns[n]).toLowerCase()) {
          return { ok: false, msg: 'Данные верные, но названия столбцов должны быть: ' + exp.columns.join(', ') + '. Задайте их через AS.' };
        }
      }
    }
    return { ok: true, msg: 'Верно!' };
  };

  /* ---------------- Копия базы ----------------
     Всё, что меняет данные, выполняется на копии: исходная база остаётся нетронутой. Остальные базы сеанса движок
     копирует сам при первом изменении (запрос может писать в Shop.dbo.Orders). setup — подготовка до ответа ученика.
     Возвращает { db, opts, error }: opts — параметры для T.execute. */
  C.copy = function (db, opts, setup) {
    opts = opts || {};
    var o = {}, dbs = {}, k, copy = T.cloneDb(db);
    for (k in opts) if (k !== 'session') o[k] = opts[k];
    if (o.now == null) o.now = T.localNow();
    for (k in opts.dbs || {}) dbs[k] = opts.dbs[k] === db ? copy : opts.dbs[k];
    if (copy.name) dbs[copy.name.toLowerCase()] = copy;
    o.dbs = dbs; o.write = true;
    var r = { db: copy, opts: o, error: null };
    if (setup) {
      var s = T.execute(setup, copy, plain(o));
      if (s.error) r.error = s.error;
      o.dbs = s.session.dbs;
      if (s.session.server) o.server = s.session.server;   // логины, настройки сервера, задания, копии — их создал setup
    }
    return r;
  };
  // Параметры без пошаговой записи; was — прошлый запуск: базы и состояние сервера остаются такими, какими он их оставил
  function plain(o, was) { var x = {}, k; for (k in o) if (k !== 'trace') x[k] = o[k]; if (was) { x.dbs = was.dbs; if (was.server) x.server = was.server; } return x; }

  /* ---------------- Задачи на изменение: сравнение состояния базы ---------------- */
  // Имя таблицы, о которой спрашивает проверочный запрос: первая после FROM
  C.probeTable = function (sql) {
    var m = /\b(?:FROM|INTO|UPDATE)\s+((?:\[[^\]]+\]|[\wА-Яа-яЁё#@]+)(?:\s*\.\s*(?:\[[^\]]+\]|[\wА-Яа-яЁё#@]*))*)/i.exec(C.stripCode(sql));
    return m ? m[1].replace(/[\[\]\s]/g, '').replace(/^dbo\./i, '') : '';
  };
  // Проверка вызывает процедуру или функцию ученика — тогда сравнивается ответ, а не таблица базы
  C.isCall = function (sql) { return /\bEXEC(UTE)?\b|\bdbo\s*\.\s*[\wА-Яа-яЁё]+\s*\(/i.test(C.stripCode(sql).replace(/\bINSERT\s+INTO\s+dbo\s*\./gi, '')); };
  function short(sql) { sql = String(sql).replace(/\s+/g, ' ').replace(/;\s*$/, '').trim(); return sql.length > 90 ? sql.slice(0, 88) + '…' : sql; }
  function lines(n) { var a = n % 100, b = n % 10; return n + ' ' + (a > 10 && a < 20 ? 'строк' : b === 1 ? 'строка' : b > 1 && b < 5 ? 'строки' : 'строк'); }
  function rowText(r) { return '(' + r.map(function (v) { return v === null || v === undefined ? 'NULL' : v; }).join(', ') + ')'; }
  // Лишняя и недостающая строки, больше всего похожие друг на друга: обычно это одна и та же строка до исправления
  function nearest(d) {
    var best = null;
    d.missing.slice(0, 40).forEach(function (m) { d.extra.slice(0, 40).forEach(function (x) {
      var n = 0; m.forEach(function (v, i) { if (v === x[i]) n += i ? 1 : 1.5; });
      if (!best || n > best.n) best = { n: n, m: m, x: x };
    }); });
    return best && best.n > 0 ? best : null;
  }
  // Сообщение о том, чем отличается таблица у ученика от таблицы у эталона; пусто — одинаковые
  C.stateDiff = function (user, exp, name, spec) {
    var svc = /^(INFORMATION_SCHEMA|sys)\./i.test(name || '');
    var head = spec && C.isCall(spec.sql) ? 'Проверочный вызов вернул другую таблицу: ' : svc || !name ? 'После вашего скрипта база устроена не так, как нужно: ' : 'Таблица ' + name + ' после вашего скрипта отличается: ';
    if (!user) return head + 'проверочный запрос ничего не вернул.';
    if (user.columns.length !== exp.columns.length) return head + 'столбцов ' + user.columns.length + ', а должно быть ' + exp.columns.length + ' (' + exp.columns.join(', ') + ').';
    for (var i = 0; i < exp.columns.length; i++) if (String(user.columns[i]).toLowerCase() !== String(exp.columns[i]).toLowerCase()) return head + 'столбец ' + (i + 1) + ' называется ' + user.columns[i] + ', а должен называться ' + exp.columns[i] + '.';
    var d = C.diff(user, exp), n = nearest(d);
    if (user.rows.length !== exp.rows.length) {
      var more = user.rows.length > exp.rows.length, ex = more ? d.extra[0] : d.missing[0];
      return head + (user.rows.length ? 'в ней ' + lines(user.rows.length) + ', а должно быть ' + exp.rows.length : 'она пустая, а должно быть ' + lines(exp.rows.length)) + '.' + (ex ? (more ? ' Лишняя строка, например: ' : ' Не хватает, например: ') + rowText(ex) + '.' : '');
    }
    if (d.extra.length || d.missing.length) {
      return head + 'не совпадает строк: ' + d.missing.length + '.' + (n ? ' Например, у вас ' + rowText(n.x) + ', а должно быть ' + rowText(n.m) + '.' : d.missing.length ? ' Например, должна быть строка ' + rowText(d.missing[0]) + '.' : '');
    }
    if (spec && spec.ordered && user.rows.some(function (r, k) { return r.join('\u0001') !== exp.rows[k].join('\u0001'); })) return head + 'строки идут в другом порядке.';
    return '';
  };

  // Проверки probe: одинаковые запросы к базе ученика и к базе эталона. null — всё совпало
  function runProbes(task, u, e, ures, eres) {
    var list = [].concat(task.probe || []), ud = ures.session, ed = eres.session;
    for (var i = 0; i < list.length; i++) {
      // каждый проверочный запрос — отдельный запуск: он видит то, что осталось в базе, а не временные таблицы ученика
      var p = typeof list[i] === 'string' ? { sql: list[i] } : list[i], a = T.execute(p.sql, u.db, plain(u.opts, ud)), b = T.execute(p.sql, e.db, plain(e.opts, ed));
      ud = a.session; ed = b.session;
      var name = C.probeTable(p.sql), out = { n: i, sql: p.sql, name: name, user: C.lastSet(a), exp: C.lastSet(b), uerr: a.error || null, eerr: b.error || null }, msg = '';
      if (b.error) {
        if (!a.error) msg = 'Команда «' + short(p.sql) + '» должна закончиться ошибкой ' + b.error.number + ', а у вас она выполнилась.';
        else if (a.error.number !== b.error.number) msg = 'Команда «' + short(p.sql) + '» должна закончиться ошибкой ' + b.error.number + ', а у вас ошибка ' + a.error.number + ': ' + a.error.message;
      } else if (a.error) {
        msg = a.error.number === 208 && name && !C.isCall(p.sql) ? 'После вашего скрипта в базе нет таблицы ' + name + ' — проверьте имя и что она создана.' : 'После вашего скрипта команда «' + short(p.sql) + '» не выполняется: ' + a.error.message;
      } else if (out.exp) msg = C.stateDiff(out.user, out.exp, name, p);
      if (msg) { out.msg = p.msg ? p.msg.replace(/[.!]?\s*$/, '. ') + msg : msg; return out; }
    }
    return null;
  }

  // Задача write: ученик и эталон работают каждый на своей копии базы, потом сравнивается, что получилось.
  // opts.diff — вернуть ещё и список изменений ученика (для блока «Что изменилось»)
  function checkWrite(task, sql, db, opts, code) {
    var spec = task.check || {}, i, o = {}, k;
    for (k in opts) if (k !== 'diff') o[k] = opts[k];
    var u = C.copy(db, o, task.setup), e = C.copy(db, o, task.setup);
    if (u.error) return { ok: false, msg: 'Внутренняя ошибка подготовки задачи: ' + u.error.message };
    delete e.opts.trace;
    var before = T.cloneDb(u.db), was = T.cloneDb(e.db);
    var ures = T.execute(sql, u.db, u.opts), r = { ok: false, res: ures, write: true };
    var diff = T.dbDiff(before, u.db); if (opts.diff) r.diff = diff;
    if (ures.error && !spec.error) { r.msg = 'Скрипт завершился ошибкой — исправьте её и проверьте снова.'; return r; }
    if (spec.require) for (i = 0; i < spec.require.length; i++) if (!new RegExp(spec.require[i][0], 'i').test(code)) { r.msg = spec.require[i][1]; return r; }
    if (spec.forbid) for (i = 0; i < spec.forbid.length; i++) if (new RegExp(spec.forbid[i][0], 'i').test(code)) { r.msg = spec.forbid[i][1]; return r; }
    var eres = T.execute(task.solution, e.db, e.opts);
    if (eres.error && !spec.error) { r.msg = 'Внутренняя ошибка эталона: ' + eres.error.message; return r; }
    r.exp = eres;
    if (spec.error) {
      if (!eres.error) { r.msg = 'Внутренняя ошибка эталона: он должен заканчиваться ошибкой.'; return r; }
      if (!ures.error) { r.msg = 'Скрипт должен закончиться ошибкой ' + eres.error.number + ', а он выполнился.'; return r; }
      if (ures.error.number !== eres.error.number) { r.msg = 'Скрипт должен закончиться ошибкой ' + eres.error.number + ', а у вас ошибка ' + ures.error.number + '.'; return r; }
    }
    if (ures.openTran && !eres.openTran) { r.msg = 'Транзакция осталась открытой: после BEGIN TRANSACTION нет COMMIT, поэтому сервер отменил все изменения.'; return r; }
    // до проверочных запросов: они сами могут менять базу
    if (!diff.length && T.dbDiff(was, e.db).length) { r.msg = 'Скрипт выполнился, но в базе ничего не изменилось. Проверьте условие WHERE и что команда действительно меняет данные.'; return r; }
    if (spec.result) {
      var c = C.compare(C.lastSet(ures), C.lastSet(eres), spec);
      if (!c.ok) { r.msg = C.lastSet(ures) ? 'Таблица результата не та. ' + c.msg : 'Скрипт должен ещё и вывести таблицу результата.'; return r; }
    }
    var p = runProbes(task, u, e, ures, eres);
    if (p) { r.msg = p.msg; r.probe = p; return r; }
    r.ok = true; r.msg = 'Верно!';
    return r;
  }

  // Что получится после эталона (кнопка «Ожидаемый результат»): { items: [{ name, rs } | { sql, error }], result, diff }
  C.expected = function (task, db, opts) {
    var e = C.copy(db, opts, task.setup), before = T.cloneDb(e.db), res = T.execute(task.solution, e.db, e.opts), out = { items: [], result: (task.check || {}).result ? C.lastSet(res) : null, error: res.error, diff: T.dbDiff(before, e.db) }, was = res.session;
    [].concat(task.probe || []).forEach(function (x) {
      var p = typeof x === 'string' ? { sql: x } : x, r = T.execute(p.sql, e.db, plain(e.opts, was)); was = r.session;
      if (r.error) out.items.push({ sql: p.sql, error: r.error, msg: p.msg }); else if (C.lastSet(r)) out.items.push({ sql: p.sql, name: C.probeTable(p.sql), rs: C.lastSet(r), msg: p.msg });
    });
    return out;
  };

  // Полная проверка задания
  C.check = function (task, sql, db, opts) {
    opts = opts || {};
    var spec = task.check || {};
    var code = C.stripCode(sql);
    if (!code.trim()) return { ok: false, msg: 'Сначала напишите запрос.' };
    // одно и то же «сейчас» для запроса ученика и эталона: иначе GETDATE() в двух запусках различается
    if (opts.now == null && T.localNow) { var o2 = {}; for (var k in opts) o2[k] = opts[k]; o2.now = T.localNow(); opts = o2; }
    if (task.write) return checkWrite(task, sql, db, opts, code);
    var ures = T.execute(sql, db, opts);
    if (ures.error) return { ok: false, msg: 'Запрос завершился ошибкой — исправьте её и проверьте снова.', res: ures };
    var i;
    if (spec.require) for (i = 0; i < spec.require.length; i++) {
      if (!new RegExp(spec.require[i][0], 'i').test(code)) return { ok: false, msg: spec.require[i][1], res: ures };
    }
    if (spec.forbid) for (i = 0; i < spec.forbid.length; i++) {
      if (new RegExp(spec.forbid[i][0], 'i').test(code)) return { ok: false, msg: spec.forbid[i][1], res: ures };
    }
    var eres = T.execute(task.solution, db, opts);
    if (eres.error) return { ok: false, msg: 'Внутренняя ошибка эталона: ' + eres.error.message, res: ures };
    var r = C.compare(C.lastSet(ures), C.lastSet(eres), spec);
    r.res = ures; r.exp = eres;
    return r;
  };
})(typeof window !== 'undefined' ? window : globalThis);
