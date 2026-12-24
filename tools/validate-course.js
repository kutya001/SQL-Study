// Проверка контента курса: все примеры и эталоны выполняются, id уникальны, ответы корректны
//   node tools/validate-course.js        — весь курс
//   node tools/validate-course.js m16    — один модуль (вместе с его тренажёром и экзаменом)
const { C: COURSE, T, ROOT, loose, loadAll } = require('./lib');
const Ch = globalThis.Checker, only = process.argv[2];
// Банк с ключами и связями, а рядом остальные учебные базы — как в курсе: от них зависят sys.databases и чужие сеансы
const { packs, dbs } = loadAll(), bank = packs.find(p => p.id === 'bank'), db = bank.db, O = { dbs, now: bank.today };
let errors = 0, warns = 0, count = { ex: 0, task: 0, quiz: 0, write: 0 };
const ids = {};
function E(where, msg) { errors++; console.log('ОШИБКА', where, '—', msg); }
function W(where, msg) { warns++; console.log('внимание', where, '—', msg); }
loose.filter(f => /modules/.test(f)).forEach(f => W('файл не подключён', 'впишите в content/course.js: ' + f));
function uid(id, where) { if (!id) return E(where, 'нет id'); if (ids[id]) E(where, 'повтор id ' + id + ' (уже в ' + ids[id] + ')'); ids[id] = where; }
// Пример: write — на копии базы, setup — подготовка перед ним
function runExample(s, where) {
  if (s.write || s.setup) {
    const c = Ch.copy(db, O, s.setup), was = T.dbDiff && s.write ? T.cloneDb(c.db) : null;
    if (c.error) return E(where, 'setup: ошибка SQL ' + c.error.number + ': ' + c.error.message);
    const r = T.execute(s.sql, c.db, c.opts);
    if (s.expectError) { if (!r.error) W(where, 'ожидалась ошибка, но пример выполнился'); return; }
    if (r.error) return E(where, 'SQL ошибка ' + r.error.number + ': ' + r.error.message + '\n' + s.sql);
    if (r.changed && !s.write) E(where, 'пример меняет базу — нужен write: true');
    if (was && !r.changed && !T.dbDiff(was, c.db).length) W(where, 'write: true, но пример ничего не меняет');
    return;
  }
  runOk(s.sql, where, s.expectError);
}
// Задача на изменение: setup без ошибок, эталон что-то меняет и проходит сам себя, wrong — не проходят, alsoOk — проходят
function checkWriteTask(t, where) {
  count.write++;
  const spec = t.check || {}, probes = [].concat(t.probe || []);
  if (!probes.length && !spec.result) E(where, 'нечего сравнивать: нужны probe или check.result');
  probes.forEach((p, i) => { if (!(typeof p === 'string' ? p : p && p.sql)) E(where, 'probe №' + (i + 1) + ': нет запроса'); });
  const c = Ch.copy(db, O, t.setup);
  if (c.error) return E(where, 'setup: ошибка SQL ' + c.error.number + ': ' + c.error.message);
  const was = T.dbDiff ? T.cloneDb(c.db) : null, r = T.execute(t.solution, c.db, c.opts);
  if (r.error && !spec.error) return E(where + ' [эталон]', 'SQL ошибка ' + r.error.number + ': ' + r.error.message + '\n' + t.solution);
  // логины, настройки сервера, новые базы, копии и задания в dbDiff не видны — их замечает probe
  // (а чтение после setup менять базу и не должно)
  if (was && !T.dbDiff(was, c.db).length && !spec.error && !(t.setup && spec.result) && (!probes.length || Ch.check(t, 'SELECT 1 AS n;', db, O).ok)) (spec.result ? W : E)(where, 'эталон ничего не меняет в базе');
  const self = Ch.check(t, t.solution, db, O);
  if (!self.ok) return E(where, 'эталон не проходит сам себя: ' + self.msg);
  probeErrors(t, c, r, where);
  if (!spec.error && Ch.check(t, "SELECT 1 AS n;", db, O).ok) E(where, 'проверка принимает скрипт, который ничего не делает');
  if (!t.wrong || !t.wrong.length) W(where, 'нет ни одного неверного варианта wrong');
  variants(t, where);
}
// Проверочный запрос, который падает и на эталоне, сравнивает только номер ошибки. Нарочно так проверяют ограничения,
// права и триггеры; любая другая ошибка — скорее всего опечатка в самом probe. Нужна такая ошибка — { sql, error: true }
const PLANNED = new Set([229, 230, 262, 297, 300, 334, 515, 544, 547, 550, 916, 1205, 2601, 2627, 2628, 3609, 3906, 3930, 8152, 13535, 13537, 13599, 15151, 15247, 33504]);
function probeErrors(t, c, r, where) {
  let s = r.session;
  [].concat(t.probe || []).forEach((p, i) => {
    if (typeof p === 'string') p = { sql: p };
    const x = T.execute(p.sql, c.db, { ...c.opts, dbs: s.dbs, server: s.server }); s = x.session;
    if (x.error && !p.error && x.error.number < 50000 && !PLANNED.has(x.error.number)) W(where, 'probe №' + (i + 1) + ' заканчивается ошибкой ' + x.error.number + ': ' + x.error.message + ' Если так и задумано — { sql, error: true }');
    if (!x.error && p.error) E(where, 'probe №' + (i + 1) + ': error: true, но запрос выполнился');
  });
}
function variants(t, where) {
  (t.wrong || []).forEach((w, i) => { if (Ch.check(t, w, db, O).ok) E(where, 'неверный вариант №' + (i + 1) + ' принимается проверкой: ' + w); });
  (t.alsoOk || []).forEach((w, i) => { const x = Ch.check(t, w, db, O); if (!x.ok) E(where, 'верный вариант №' + (i + 1) + ' НЕ принимается: ' + x.msg + '\n' + w); });
}
function runOk(sql, where, expectError) {
  const r = T.execute(sql, db, O);
  if (expectError) { if (!r.error) W(where, 'ожидалась ошибка, но запрос выполнился'); return r; }
  if (r.error) E(where, 'SQL ошибка ' + r.error.number + ': ' + r.error.message + '\n' + sql);
  return r;
}
function checkTask(t, where) {
  count.task++;
  uid(t.id, where);
  if (!t.text) E(where, 'нет текста');
  if (!t.solution) return E(where, 'нет решения');
  if (t.write) return checkWriteTask(t, where);
  if (t.setup || t.probe) return E(where, 'setup и probe работают только вместе с write: true');
  const r = runOk(t.solution, where + ' [эталон]');
  if (r.error) return;
  const rs = Ch.lastSet(r);
  if (!rs) return E(where, 'эталон не возвращает таблицу');
  if (!rs.rows.length && !t.allowEmpty) W(where, 'эталон возвращает 0 строк');
  const c = Ch.compare(rs, rs, t.check || {});
  if (!c.ok) E(where, 'эталон не проходит сам себя: ' + c.msg);
  if (t.check && t.check.order) {
    const ord = Ch.compare(rs, rs, { order: t.check.order });
    if (!ord.ok) E(where, 'эталон не отсортирован по check.order');
  }
  // имена столбцов эталона должны быть заданы
  rs.columns.forEach((cname, i) => { if (cname === '(Отсутствует имя столбца)' && t.check && t.check.names) E(where, 'нет имени столбца ' + (i + 1)); });
  variants(t, where);   // неверные варианты не должны проходить, верные — должны
}
function checkQuiz(q, where) {
  count.quiz++;
  uid(q.id, where);
  if (!q.q) E(where, 'нет вопроса');
  if (q.t === 'order') { if (!q.items || q.items.length < 2) E(where, 'мало элементов'); return; }
  if (!q.options || q.options.length < 2) return E(where, 'мало вариантов');
  const ans = Array.isArray(q.answer) ? q.answer : [q.answer];
  ans.forEach(a => { if (typeof a !== 'number' || a < 0 || a >= q.options.length) E(where, 'ответ вне диапазона'); });
  if (!q.explain) W(where, 'нет пояснения');
}
// Банк задач экзамена: analyst — content/exam.js, dev и dba — content/bank/<модуль>.js
function checkExam(ex, kind) {
  const name = kind === 'analyst' ? 'экзамен' : 'экзамен ' + kind;
  if (!ex || !Array.isArray(ex.tasks)) return E(name, 'нет банка задач');
  const extra = ex.extra || [], byMod = {};
  if (!(ex.minutes > 0)) E(name, 'не задано время minutes');
  if (!(ex.pass > 0 && ex.pass <= 100)) E(name, 'pass — процент от 1 до 100');
  extra.forEach(id => { if (!COURSE.moduleById(id)) E(name, 'в extra нет такого модуля: ' + id); });
  ex.tasks.forEach(t => {
    byMod[t.m] = (byMod[t.m] || 0) + 1;
    if (only && t.m !== only) return;
    const w = name + ' ' + t.id;
    checkTask(t, w);
    if (!COURSE.moduleById(t.m)) E(w, 'нет такого модуля: ' + t.m);
    if (String(t.id).indexOf('ex-' + t.m + '-') !== 0) E(w, 'id должен начинаться с ex-' + t.m + '-');
    if (!Number.isInteger(t.pts) || t.pts < 1 || t.pts > 3) E(w, 'pts — баллы от 1 до 3');
    if (!t.title) E(w, 'нет названия');
    if (!t.explain) E(w, 'нет разбора explain');
    if (!t.wrong || !t.wrong.length) E(w, 'нет типичной ошибки wrong');
    if (/GETDATE|SYSDATETIME|CURRENT_TIMESTAMP/i.test(t.solution)) E(w, 'эталон зависит от сегодняшней даты');
  });
  COURSE.modules.filter(m => kind === 'analyst' ? ['base', 'more'].includes(COURSE.partOf(m)) : COURSE.partOf(m) === kind).forEach(m => {
    const need = extra.indexOf(m.id) >= 0 ? 5 : 3, n = byMod[m.id] || 0;
    if ((!only || m.id === only) && !(ex.skip || []).includes(m.id) && n < need) E(name, m.id + ': задач ' + n + ', нужно не меньше ' + need);
  });
}
// Направления и опрос (content/tracks.js)
function checkTracks() {
  const icons = require('fs').readFileSync(ROOT + '/js/app/icons.js', 'utf8'), seen = {}, parts = COURSE.parts.map(p => p.id);
  COURSE.tracks.forEach(t => {
    const w = 'направление ' + t.id;
    if (seen[t.id]) E(w, 'id повторяется'); seen[t.id] = 1;
    ['title', 'short', 'who', 'desc'].forEach(k => { if (!t[k]) E(w, 'нет ' + k); });
    if (!Array.isArray(t.can) || t.can.length < 3) E(w, 'can — список из трёх и больше умений');
    if (!new RegExp("(^|[\\s{,])'?" + t.icon + "'?:\\s*'<").test(icons)) E(w, 'нет значка ' + t.icon);
    if (new Set(t.modules).size !== t.modules.length || t.modules.slice().sort().join() !== t.modules.join()) E(w, 'модули повторяются или идут не по порядку');
    if (t.exam && !COURSE.exams[t.exam]) E(w, 'нет экзамена ' + t.exam);
  });
  ['analyst', 'dev', 'dba', 'master'].forEach(id => { if (!seen[id]) E('направления', 'нет направления ' + id); });
  const all = COURSE.trackById('master').modules;
  COURSE.modules.forEach(m => {
    if (!all.includes(m.id)) W(m.id, 'модуля нет в направлении master (content/tracks.js): он будет виден всем');
    if (!parts.includes(COURSE.partOf(m))) E(m.id, 'неизвестная часть part: ' + m.part);
    if (m.num > 15 && !m.part) E(m.id, "нет поля part: 'dev' или 'dba'");
  });
  const missing = all.filter(id => !COURSE.moduleById(id)); if (missing.length && !only) W('направления', 'модулей ещё нет: ' + missing.join(', '));
  // любое сочетание ответов приводит к направлению и модулю из него
  const combos = COURSE.survey.reduce((l, q) => { if (!q.q || !q.options || q.options.length < 2) E('опрос ' + q.id, 'нужны вопрос и варианты'); return l.flatMap(a => q.options.map(o => ({ ...a, [q.id]: o.v }))); }, [{}]);
  combos.concat({}).forEach(a => { const r = COURSE.surveyResult(a), t = COURSE.tracks.find(x => x.id === r.track); if (!t || !t.modules.includes(r.start) || !r.why) E('опрос', 'нет ответа для ' + JSON.stringify(a)); });
  if (COURSE.trackById('analyst').modules.join() !== 'm01,m02,m03,m04,m05,m06,m07,m08,m09,m10,m11,m12,m13,m14,m15') E('направление analyst', 'состав менять нельзя: по нему учатся те, кто направления не выбирал');
}
const mods = COURSE.modules.slice().sort((a, b) => a.num - b.num);
if (only && !COURSE.moduleById(only)) E(only, 'нет такого модуля');
mods.forEach(m => {
  if (only && m.id !== only) return;
  uid(m.id, 'module ' + m.num);
  m.lessons.forEach((l, li) => {
    const lw = m.id + ' урок ' + (li + 1);
    uid(l.id, lw);
    l.steps.forEach((s, si) => {
      const w = lw + ' шаг ' + (si + 1) + ' (' + s.t + ')';
      if (s.t === 'example') { count.ex++; runExample(s, w); }
      else if (s.t === 'task') checkTask(s, w);
      else if (s.t === 'quiz' || s.t === 'order') checkQuiz(s, w);
      else if (s.t === 'widget') { if (!s.w) E(w, 'нет виджета'); }
      else if (s.t !== 'text') E(w, 'неизвестный тип шага');
    });
    if (!l.training || !l.training.length) W(lw, 'нет мини-тренировки');
    (l.training || []).forEach((s, si) => {
      const w = lw + ' тренировка ' + (si + 1);
      if (s.t === 'task') checkTask(s, w); else checkQuiz(s, w);
    });
  });
  (m.homework || []).forEach((t, i) => checkTask(t, m.id + ' ДЗ ' + (i + 1)));
  if (!m.homework || m.homework.length < 3) W(m.id, 'мало ДЗ');
});
(COURSE.trainer.tasks || []).forEach(t => { if (only && t.m !== only) return; checkTask(t, 'тренажёр ' + t.id); if (!(t.level >= 1 && t.level <= 5)) E('тренажёр ' + t.id, 'нет уровня'); });
mods.filter(m => m.num > 15 && (!only || m.id === only)).forEach(m => { const n = COURSE.trainer.tasks.filter(t => t.m === m.id).length; if (n < 6) W(m.id, 'задач тренажёра ' + n + ', нужно не меньше шести'); });
if (!only) {
  (globalThis.CHEAT || []).forEach((sec, i) => sec.items.forEach((it, j) => { if (!it.noRun) runOk(it.sql, 'шпаргалка ' + sec.title + ' #' + (j + 1)); }));
  (COURSE.sandbox || []).forEach(x => runExample({ sql: x.sql, write: true }, 'пример песочницы «' + x.title + '»'));
}
['analyst', 'dev', 'dba'].forEach(k => checkExam(COURSE.exams[k], k));
checkTracks();
// Копия базы должна быть независимой в обе стороны: на этом держатся проверка задач и песочница
{
  const a = T.cloneDb(db), n = x => T.execute('SELECT COUNT(*) FROM Clients', x, {}).results[0].rows[0][0], n0 = n(db), b = T.cloneDb(a);
  T.execute('DELETE FROM Clients WHERE ClientID > 0', b, { write: true }); if (n(a) !== n0 || n(db) !== n0) E('движок', 'изменение копии видно в исходной базе');
  T.execute("UPDATE Clients SET City = N'?'", a, { write: true }); const c = T.cloneDb(a); T.execute("UPDATE Clients SET City = N'!'", a, { write: true });
  if (T.execute("SELECT COUNT(*) FROM Clients WHERE City = N'?'", c, {}).results[0].rows[0][0] !== n0) E('движок', 'cloneDb: изменение базы, с которой сняли копию, видно в копии');
}
console.log('\nМодулей:', mods.length, '| примеров:', count.ex, '| задач:', count.task, count.write ? '(на изменение: ' + count.write + ')' : '', '| вопросов:', count.quiz, '| тренажёр:', COURSE.trainer.tasks.length, '| экзамен:', ['analyst', 'dev', 'dba'].map(k => COURSE.exams[k].tasks.length).join(' + '));
console.log('Ошибок:', errors, 'Предупреждений:', warns);
process.exit(errors ? 1 : 0);
