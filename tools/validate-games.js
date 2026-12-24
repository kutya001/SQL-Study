// Проверка игр (content/games.js): все запросы выполняются, у вопросов есть верный ответ, кроссворды собираются.
//   node tools/validate-games.js
const path = require('path');
const { loadAll, T } = require('./lib');
const root = path.resolve(__dirname, '..');
const { packs, dbs } = loadAll();
require(path.join(root, 'content/games.js'));
require(path.join(root, 'js/app/gamecore.js'));
const GM = globalThis.GAMES, K = globalThis.GameCore;
const bank = packs.find(p => p.id === 'bank');
const errors = []; let tasks = 0, words = 0, cards = 0;
const err = (w, m) => errors.push(w + ' — ' + m);
// команды, которые меняют данные (модули разработчика и администратора), выполняются на копии базы
const run = sql => { const c = globalThis.Checker.copy(bank.db, { dbs, now: bank.today }), r = T.execute(sql, c.db, c.opts); if (r.error) throw new Error(r.error.message); return r.results[r.results.length - 1]; };
const scalar = sql => K.show(run(sql).rows[0][0]);
const uniq = a => new Set(a).size === a.length;
const ids = Object.keys(GM.modules), main = (globalThis.COURSE.modules.length ? globalThis.COURSE.modules : bank.modules || []).map(m => m.id);
main.forEach(id => { if (!GM.modules[id]) err(id, 'нет игр для модуля'); });
ids.forEach(id => { if (main.length && !main.includes(id)) err(id, 'такого модуля в курсе нет'); });
const seen = new Set();
ids.forEach(id => {
  const m = GM.modules[id];
  m.cards.forEach((c, i) => { cards++; if (c.length !== 3 || c.some(x => !x)) err(id + ', карточка ' + (i + 1), 'нужны лицо, объяснение и аналогия'); });
  if (!uniq(m.cards.map(c => c[0]))) err(id, 'карточки повторяются');
  m.words.forEach(w => { words++; if (!/^[A-Z]{2,10}$/.test(w[0])) err(id + ', слово ' + w[0], 'только латиница, 2–10 букв'); if (!w[1]) err(id + ', слово ' + w[0], 'нет вопроса'); if (w[1].toUpperCase().split(/[^A-Z]+/).includes(w[0])) err(id + ', слово ' + w[0], 'вопрос содержит ответ'); });
  for (let seed = 1; seed <= 5; seed++) {
    const c = K.crossword(m.words, seed);
    if (c.words.length < Math.min(6, m.words.length)) err(id + ', кроссворд', 'собралось слов: ' + c.words.length + ' (вариант ' + seed + ')');
    if (!uniq(c.words.map(w => w.n + '-' + w.d)) || !uniq(c.words.flatMap(w => [...w.w].map((_, i) => [w.x + (w.d ? 0 : i), w.y + (w.d ? i : 0), w.d].join())))) err(id + ', кроссворд', 'слова лежат друг на друге (вариант ' + seed + ')');
    if (c.w > 12 || c.h > 14) err(id + ', кроссворд', 'не помещается на экран телефона: ' + c.w + '×' + c.h);
  }
  m.tasks.forEach((t, i) => {
    tasks++; const w = id + ', задание ' + (i + 1) + ' (' + t[0] + ')';
    const key = K.taskId(id, t); if (seen.has(key)) err(w, 'повторяется'); seen.add(key);
    try {
      if (t[0] === 'q') { if (t[2].length < 2 || !uniq(t[2])) err(w, 'нужно не меньше двух разных вариантов'); }
      else if (t[0] === 'tf') { if (typeof t[2] !== 'boolean') err(w, 'ответ — true или false'); }
      else if (t[0] === 'res') { const r = scalar(t[1]); if (t[2].includes(r)) err(w, 'среди неверных есть верный ответ: ' + r); if (!uniq(t[2])) err(w, 'варианты повторяются'); }
      else if (t[0] === 'build') { const p = K.parts(t[2]); run(p.join(' ')); if (p.length < 3) err(w, 'мало блоков'); t[3].forEach(x => { if (p.includes(x)) err(w, 'лишний блок совпадает с нужным: ' + x); }); }
      else if (t[0] === 'gap') { const g = K.gaps(t[2]); if (!g.answers.length) err(w, 'нет пропусков'); run(g.sql); t[3].forEach(x => { if (g.answers.includes(x)) err(w, 'лишнее слово совпадает с ответом: ' + x); }); }
      else if (t[0] === 'rows') { const tb = GM.tables[t[2]]; const r = run(K.rowsSql(tb, t[3])).raw; const n = r.filter(x => x[0] === 1).length; if (!n || n === tb.rows.length) err(w, 'условие подходит всем или никому'); }
      else if (t[0] === 'sort') { if (t[2].length < 2) err(w, 'нужно две корзины'); if (!uniq(t[2].flatMap(b => b[1]))) err(w, 'элементы повторяются'); }
      else if (t[0] === 'group') { const tb = GM.tables[t[2]]; if (!tb.cols.includes(t[3]) || !tb.cols.includes(t[4])) err(w, 'нет такого столбца'); }
      else if (t[0] === 'pairs') { if (t[2].length < 4 || t[2].length > 5) err(w, '4–5 пар'); if (!uniq(t[2].map(p => p[0])) || !uniq(t[2].map(p => p[1]))) err(w, 'пары неоднозначны'); }
      else if (t[0] === 'order') { if (t[2].length < 3 || !uniq(t[2])) err(w, 'нужно три и больше разных элементов'); }
      else if (t[0] === 'bug') { if (!(t[3] >= 0 && t[3] < t[2].length)) err(w, 'нет строки с таким номером'); if (!t[4]) err(w, 'нет пояснения'); }
      else err(w, 'неизвестный вид');
    } catch (e) { err(w, e.message); }
  });
  if (m.tasks.length < 10) err(id, 'заданий меньше десяти');
});
console.log('Игры: модулей ' + ids.length + ', заданий ' + tasks + ', карточек ' + cards + ', слов кроссвордов ' + words);
errors.forEach(e => console.log('  ОШИБКА:', e));
console.log('Ошибок: ' + errors.length);
process.exit(errors.length ? 1 : 0);
