// Проверка справочника (content/docs/*.js): формат статей, ссылки между ними и на уроки, примеры выполняются,
// адреса документации Microsoft похожи на настоящие (а если рядом лежит её копия — страница существует).
//   node tools/validate-docs.js            — всё
//   node tools/validate-docs.js ddl        — один раздел или одна статья (id)
//   SQLDOCS=/путь/к/sql-docs/docs          — где лежит копия https://github.com/MicrosoftDocs/sql-docs (по умолчанию /tmp/sqldocs/repo/docs)
const fs = require('fs'), path = require('path');
const { T, C, loose, loadAll } = require('./lib');
const D = globalThis.DOCS, Ch = globalThis.Checker, only = process.argv[2];
const { packs, dbs } = loadAll(), errors = [], warns = [];
const err = (w, m) => errors.push(w + ' — ' + m), warn = (w, m) => warns.push(w + ' — ' + m);
const FIELDS = ['id', 'cat', 'order', 'title', 'aka', 'short', 'syntax', 'params', 'body', 'examples', 'tips', 'see', 'lesson', 'since', 'link'];
const EX = ['h', 'sql', 'note', 'write', 'setup', 'expectError', 'noRun', 'pack'];
const lessons = new Set(C.modules.flatMap(m => m.lessons.map(l => l.id)));
const planned = id => { const m = /^(m\d\d)l\d$/.exec(id); return !!m && C.tracks.some(t => t.modules.includes(m[1])) && !C.modules.some(x => x.id === m[1]); };   // модуль есть в направлениях, но ещё не написан
const mirror = process.env.SQLDOCS || '/tmp/sqldocs/repo/docs', haveMirror = fs.existsSync(mirror);
let examples = 0, run = 0, links = 0, checked = 0;

// разметка: парные теги, без сценариев
function html(w, s) {
  if (s === undefined) return;
  if (typeof s !== 'string') return err(w, 'ожидался текст');
  if (/<script|onclick=|javascript:/i.test(s)) err(w, 'в тексте недопустимая разметка');
  const st = [];
  for (const m of s.matchAll(/<(\/?)([a-z][a-z0-9]*)\b[^>]*?(\/?)>/gi)) { const t = m[2].toLowerCase(); if (m[3] || t === 'br' || t === 'hr') continue; if (!m[1]) st.push(t); else if (st.pop() !== t) return err(w, 'не сходятся теги рядом с ' + m[0]); }
  if (st.length) err(w, 'не закрыт тег <' + st.pop() + '>');
}
function example(e, w, d) {
  examples++;
  Object.keys(e).forEach(k => { if (!EX.includes(k)) err(w, 'неизвестное поле примера: ' + k); });
  if (!e.sql || !String(e.sql).trim()) return err(w, 'нет sql');
  if (!e.h) err(w, 'нет заголовка h');
  html(w, e.note);
  if (e.noRun) { if (e.setup || e.expectError) err(w, 'noRun не сочетается с setup и expectError'); return; }
  const p = packs.find(x => x.id === (e.pack || 'bank'));
  if (!p) return err(w, 'нет такой базы: ' + e.pack);
  run++;
  const c = Ch.copy(p.db, { dbs, now: p.today }, e.setup);
  if (c.error) return err(w, 'setup: ошибка ' + c.error.number + ': ' + c.error.message);
  const r = T.execute(e.sql, c.db, c.opts);
  if (e.expectError) { if (!r.error) err(w, 'ожидалась ошибка, но пример выполнился'); else if (d.cat === 'errors' && r.error.number !== +d.id.slice(4)) err(w, 'ожидалась ошибка ' + d.id.slice(4) + ', а получилась ' + r.error.number + ': ' + r.error.message); }
  else if (r.error) err(w, 'ошибка ' + r.error.number + ': ' + r.error.message);
  if (r.changed && !e.write) err(w, 'пример меняет базу — поставьте write: true');
}
loose.filter(f => /docs/.test(f)).forEach(f => warn('файл не подключён', 'впишите в content/course.js: ' + f));
if (only && !D.cat(only) && !D.get(only)) err(only, 'нет такого раздела или статьи');
D.dups.forEach(id => err(id, 'такая статья уже есть (id повторяется)'));
D.list.forEach(d => {
  if (only && d.cat !== only && d.id !== only) return;
  const w = 'статья ' + d.id;
  Object.keys(d).forEach(k => { if (!FIELDS.includes(k)) err(w, 'неизвестное поле ' + k); });
  if (!/^[a-z0-9][a-z0-9-]*$/.test(d.id || '')) err(w, 'id — латиница, цифры и дефис');
  if (!D.cat(d.cat)) err(w, 'нет такого раздела: ' + d.cat);
  if (d.cat === 'errors' && !/^err-\d+$/.test(d.id)) err(w, 'id ошибки — err-номер');
  ['title', 'short'].forEach(k => { if (!d[k] || !String(d[k]).trim()) err(w, 'нет ' + k); });
  if (d.short && d.short.length > 130) warn(w, 'short длиннее 130 знаков: в списке не поместится');
  if (!d.syntax && !d.body) err(w, 'нужны syntax или body');
  ['aka', 'params', 'examples', 'tips', 'see'].forEach(k => { if (d[k] !== undefined && !Array.isArray(d[k])) err(w, k + ' — это список'); });
  (d.params || []).forEach((p, i) => { if (!Array.isArray(p) || p.length !== 2 || !p[0] || !p[1]) err(w, 'params[' + i + ']: нужны имя и пояснение'); else html(w + ', params[' + i + ']', p[1]); });
  html(w + ', body', d.body); (d.tips || []).forEach((t, i) => html(w + ', tips[' + i + ']', t));
  (d.see || []).forEach(id => { if (!D.get(id)) err(w, 'see: нет статьи ' + id); if (id === d.id) err(w, 'see ссылается на саму статью'); });
  if (d.lesson && !lessons.has(d.lesson)) (planned(d.lesson) ? warn : err)(w, 'lesson: нет урока ' + d.lesson);
  if (d.link) {
    links++;
    const m = /^https:\/\/learn\.microsoft\.com\/ru-ru\/(sql\/)?([\w/.-]+)(\?[\w=&.-]+)?(#[\w-]+)?$/.exec(d.link);
    if (!m) err(w, 'link должен начинаться с https://learn.microsoft.com/ru-ru/');
    else if (/\.md$|\/$/.test(m[2])) err(w, 'link: адрес без .md и без / на конце');
    else if (m[1] && haveMirror && fs.existsSync(path.join(mirror, m[2].split('/')[0]))) { checked++; if (!fs.existsSync(path.join(mirror, m[2] + '.md')) && !fs.existsSync(path.join(mirror, m[2], 'index.md')) && !fs.existsSync(path.join(mirror, m[2] + '.yml'))) err(w, 'link: такой страницы нет: ' + m[2]); }
  } else warn(w, 'нет link на документацию Microsoft');
  if (!(d.examples || []).length) warn(w, 'нет примеров');
  (d.examples || []).forEach((e, i) => example(e, w + ', пример ' + (i + 1), d));
});
warns.forEach(x => console.log('  замечание:', x));
errors.forEach(x => console.log('  ОШИБКА:', x));
console.log('Справочник: статей ' + D.list.length + ', разделов ' + D.cats.filter(c => D.inCat(c.id).length).length + ' из ' + D.cats.length + ', примеров ' + examples + ' (выполнено ' + run + '), ссылок ' + links + (haveMirror ? ' (сверено с копией документации: ' + checked + ')' : ''));
console.log('Ошибок: ' + errors.length + ' Предупреждений: ' + warns.length);
process.exit(errors.length ? 1 : 0);
