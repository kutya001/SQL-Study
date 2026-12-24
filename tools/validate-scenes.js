// Проверка анимаций (content/scenes/*.js): у каждого модуля и урока есть сцена, все варианты строятся,
// последний кадр совпадает с ответом движка, подсвеченный кусок есть в запросе, ключи не повторяются.
//   node tools/validate-scenes.js
const path = require('path');
const { loadAll } = require('./lib');
const root = path.resolve(__dirname, '..'), { packs } = loadAll();
require(path.join(root, 'js/app/scenekit.js'));
['modules', 'lessons-1', 'lessons-2', 'lessons-3', 'packs'].forEach(f => require(path.join(root, 'content/scenes', f + '.js')));
const K = globalThis.SceneKit, S = globalThis.SCENES, errors = [];
let scenes = 0, variants = 0, frames = 0, asks = 0;
const err = (w, m) => errors.push(w + ' — ' + m), dup = a => a.find((x, i) => a.indexOf(x) !== i), bad = x => /undefined|NaN/.test(JSON.stringify(x));
const need = { modules: [], lessons: [] };
packs.map(p => p.modules || []).concat([globalThis.COURSE.modules || []]).flat().forEach(m => { if (need.modules.includes(m.id)) return; need.modules.push(m.id); m.lessons.forEach(l => need.lessons.push(l.id)); });
const items = b => b.type === 'table' ? b.rows : b.type === 'zones' ? b.boxes.concat(b.boxes.flatMap(x => x.items)) : b.type === 'tape' ? b.items : b.type === 'axis' ? b.pts.concat(b.spans) : [{ k: '', t: b.t, from: b.from }];
const refs = f => f.blocks.flatMap(b => items(b).map(x => b.id + '/' + x.k));

function check(w, sc, p) {
  let r;
  try { r = K.build(sc, p); } catch (e) { err(w, e.stack.split('\n').slice(0, 4).join(' ')); return; }
  if (!sc.title || !r.sql || r.frames.length < 2) err(w, 'нужны название, запрос и хотя бы два кадра');
  const X = K.context(Object.assign({}, S.db, sc.db || {}), {});
  r.frames.forEach((f, i) => {
    const at = w + ', кадр ' + (i + 1), sql = f.sql || r.sql, keys = refs(f), prev = i ? refs(r.frames[i - 1]) : []; frames++;
    if (!f.say || bad(f.say)) err(at, 'пояснение: ' + f.say); else if (f.say.length > 190) err(at, 'длинное пояснение: ' + f.say.length + ' знаков');
    if (f.hl && !sql.includes(f.hl)) err(at, 'нет в запросе: ' + f.hl);
    if (f.sql && !r.plain && /^select/i.test(f.sql)) { const q = X.run(f.sql); if (q.err) err(at, q.text); }
    if (dup(keys)) err(at, 'повторяется ключ ' + dup(keys));
    f.blocks.forEach(b => {
      items(b).forEach(x => { if (bad([x.k, x.c, x.t, x.sum]) || (x.k === undefined)) err(at, 'пустое значение в ' + b.id); if (x.from && !prev.includes(b.id + '/' + x.k) && !prev.concat(keys).includes(x.from)) err(at, 'from: нет элемента ' + x.from); });
      if (b.type === 'table') b.rows.forEach(x => { if (x.c.length !== b.cols.length) err(at, 'ячеек ' + x.c.length + ', столбцов ' + b.cols.length); });
      if (b.type === 'axis') b.pts.concat().forEach(q => { if (q.x < b.min || q.x > b.max) err(at, 'точка вне линейки: ' + q.t); });
    });
    (f.links || []).forEach(l => [l.a, l.b].forEach(k => { if (!keys.includes(k)) err(at, 'линия ведёт к ' + k); }));
    if (!f.ask) return;
    asks++;
    if (!i) err(at, 'вопрос в первом кадре');
    else if (f.ask.pick) {
      const was = r.frames[i - 1].blocks[0], now = f.blocks[0];
      if (!was.rows || !now.rows || was.rows.map(x => x.k).join() !== now.rows.map(x => x.k).join()) err(at, 'строки для выбора не совпадают с предыдущим кадром');
      else if (!now.rows.some(x => x.s === 'ok' || x.s === 'out')) err(at, 'не отмечено, какие строки верные');
    } else if (!f.ask.o || f.ask.o.length < 2 || dup(f.ask.o) || bad(f.ask) || !f.ask.why) err(at, 'вопрос: ' + JSON.stringify(f.ask));
  });
  if (r.plain) return;
  const q = X.run(r.sql);
  if (!!q.err !== !!r.err) { err(w, r.err ? 'обещана ошибка, но запрос выполнился' : q.text); return; }
  if (r.err) return;
  if (r.value !== undefined && q.rows[0][0] !== r.value) err(w, 'в сцене ' + r.value + ', а запрос вернул ' + q.rows[0][0]);
  if (!r.final) return;
  const last = r.frames[r.frames.length - 1].blocks.find(b => b.result);
  if (!last) { err(w, 'в последнем кадре нет таблицы результата'); return; }
  const flat = a => { const x = a.map(c => c.join(' | ')); return (r.sorted ? x : x.sort()).join('\n'); };
  if (last.cols.join() !== q.cols.join()) err(w, 'столбцы ' + last.cols + ', а в запросе ' + q.cols);
  if (flat(last.rows.map(x => x.c)) !== flat(q.rows)) err(w, 'последний кадр не совпал с результатом запроса:\n' + flat(last.rows.map(x => x.c)) + '\n---\n' + flat(q.rows));
}
for (const kind of ['modules', 'lessons']) {
  // у новой учебной базы анимаций может ещё не быть — это не ошибка
  need[kind].forEach(id => { if (S[kind][id]) return; if (id.includes(':')) console.log('замечание', id, '— нет анимации'); else err(id, 'нет анимации'); });
  Object.keys(S[kind]).forEach(id => {
    if (!need[kind].includes(id)) err(id, 'такого id в курсе нет');
    const sc = S[kind][id]; scenes++;
    let combos = [{}];
    Object.keys(sc.params || {}).forEach(k => { combos = combos.flatMap(c => K.options(sc.params[k]).map(o => ({ ...c, [k]: o[1] }))); });
    combos.forEach(p => { variants++; check(id + (Object.keys(p).length ? ' ' + JSON.stringify(p) : ''), sc, p); });
  });
}
errors.forEach(e => console.log('ОШИБКА', e));
console.log(`Анимаций: ${scenes} (вариантов ${variants}, кадров ${frames}, вопросов ${asks}) | ошибок ${errors.length}`);
process.exit(errors.length ? 1 : 0);
