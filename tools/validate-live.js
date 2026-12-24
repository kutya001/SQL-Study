// Проверка «Показать в движении» (js/app/live.js): для каждого эталона, примера и «неверного варианта» курса и учебных баз
// запрос делится на части, кадры строятся, а число строк в последнем кадре совпадает с ответом движка.
//   node tools/validate-live.js
const path = require('path');
const { loadAll, T, ROOT } = require('./lib');
const { packs, dbs } = loadAll();
require(path.join(ROOT, 'js/app/live.js'));
const L = globalThis.Live, errors = [];
let queries = 0, parts = 0, frames = 0;
const err = (w, m) => errors.push(w + ' — ' + m), fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

function check(where, sql, pack) {
  if (!L.ok(sql)) return;   // скрипты, которые что-то меняют, в движении не показываются
  const exec = (q, o) => T.execute(q, pack.db, Object.assign({ dbs }, o)), r0 = exec(sql);
  if (r0.error) return;   // примеры с намеренной ошибкой
  queries++;
  let ps; try { ps = L.parts(sql); } catch (e) { err(where, 'разбор: ' + e.message); return; }
  if (!ps.length) { if (r0.results.length) err(where, 'запрос не разобран на части'); return; }
  ps.forEach((p, i) => {
    const w = where + ', часть «' + p.name + '»'; parts++;
    let f; try { f = L.film(p, exec); } catch (e) { err(w, e.stack.split('\n').slice(0, 3).join(' ')); return; }
    if (f.err) { err(w, f.err.message); return; }
    f.frames.forEach((q, k) => {
      const at = w + ', кадр ' + (k + 1), keys = []; frames++;
      if (!q.say || q.say.length > 200) err(at, 'пояснение: ' + q.say);
      if (/undefined|NaN/.test(JSON.stringify(q))) err(at, 'пустое значение');
      if (Array.isArray(q.hl) && !p.sql.slice(q.hl[0], q.hl[1]).trim()) err(at, 'подсветка мимо запроса');
      q.blocks.forEach(b => {
        (b.rows || []).forEach(x => { keys.push(b.id + '/' + x.k); if (x.c.length !== b.cols.length) err(at, 'ячеек ' + x.c.length + ', столбцов ' + b.cols.length); });
        (b.boxes || []).forEach(x => { keys.push(b.id + '/' + x.k); x.items.forEach(y => keys.push(b.id + '/' + y.k)); });
        if ((b.rows || []).length > 14) err(at, 'слишком много строк: ' + b.rows.length);
      });
      const d = keys.find((x, j) => keys.indexOf(x) !== j); if (d) err(at, 'повторяется ключ ' + d);
      (q.links || []).forEach(l => { if (!keys.includes(l.a) || !keys.includes(l.b)) err(at, 'линия в пустоту'); });
    });
    const last = r0.results[r0.results.length - 1], end = f.frames[f.frames.length - 1].say;
    if (i === ps.length - 1 && p.kind === 'select' && last && /^Готово/.test(end) && !end.includes(' ' + fmt(last.rows.length) + ' ')) err(w, 'в последнем кадре «' + end + '», а запрос вернул строк: ' + last.rows.length);
  });
}
const task = (t, w, p) => { if (t.write || t.setup) return; if (t.solution) check(w + ' ' + t.id, t.solution, p); if (t.sql) check(w, t.sql, p); (t.wrong || []).concat(t.alsoOk || []).forEach((q, i) => check(w + ' ' + t.id + ', вариант ' + (i + 1), q, p)); };
packs.forEach(p => {
  p.modules.forEach(m => { m.lessons.forEach(l => l.steps.concat(l.training || []).forEach((s, i) => task(s, l.id + ' шаг ' + (i + 1), p))); (m.homework || []).forEach(t => task(t, 'ДЗ', p)); });
  p.trainer.forEach(t => task(t, 'тренажёр', p));
  p.sets.forEach(s => s.tasks.forEach(t => task(t, 'практикум', p)));
  (p.examples || []).forEach(e => task(e, 'пример «' + e.title + '»', p));
});
Object.values(globalThis.COURSE.exams).forEach(e => e.tasks.forEach(t => task(t, 'экзамен', packs[0])));
// отдельные случаи, которых в курсе нет
const bank = packs[0], ex = (q, o) => T.execute(q, bank.db, Object.assign({ dbs }, o));
[["SELECT City FROM Clients UNION ALL SELECT City FROM Branches ORDER BY City", 3], ["DECLARE @c nvarchar(50) = N'Ош'\nSELECT * FROM Clients WHERE City = @c", 1], ["WITH A AS (SELECT ClientID FROM Clients), B AS (SELECT * FROM A) SELECT COUNT(*) FROM B", 3],
  ["SELECT * INTO #t FROM Clients; SELECT COUNT(*) AS n FROM #t WHERE City = N'Ош'", 2], ["SELECT * FROM (SELECT City, COUNT(*) AS n FROM Clients GROUP BY City) t WHERE t.n > 5", 2], ["SELECT LEFT(c.LastName, 1) AS a FROM Clients c WHERE LEFT(c.City, 1) = N'О'", 1],
  ["-- SELECT в комментарии\nSELECT 'FROM (SELECT' AS s, [LastName] FROM [Clients] WHERE 1 = 0", 1]].forEach(([q, n]) => { const c = L.parts(q).length; if (c !== n) err('разбор', 'частей ' + c + ', а нужно ' + n + ': ' + q); check('отдельный случай', q, bank); });
// потери в соединении считаются верно
const film = L.film(L.parts('SELECT c.ClientID, a.AccountID FROM Clients c JOIN Accounts a ON a.ClientID = c.ClientID')[0], ex), lost = ex('SELECT COUNT(*) FROM Clients c WHERE NOT EXISTS (SELECT 1 FROM Accounts a WHERE a.ClientID = c.ClientID)').results[0].rows[0][0];
if (!film.frames[0].say.includes('Без пары слева — ' + lost + ':')) err('JOIN', 'без пары должно быть ' + lost + ': ' + film.frames[0].say);
errors.slice(0, 40).forEach(e => console.log('ОШИБКА', e));
console.log(`Запросы по шагам: запросов ${queries}, частей ${parts}, кадров ${frames} | ошибок ${errors.length}`);
process.exit(errors.length ? 1 : 0);
