// Выполнить скрипт на учебной базе из командной строки — удобно при составлении заданий.
//   node tools/sql.js bank "SELECT TOP 5 * FROM Clients"
//   node tools/sql.js bank --write "UPDATE Clients SET City = N'Ош' WHERE ClientID = 1; SELECT * FROM Clients WHERE ClientID = 1"
//   node tools/sql.js bank --write --diff - < скрипт.sql      --diff — показать, что изменилось в базе
//   node tools/sql.js shop -f запрос.sql
const fs = require('fs');
const { loadAll, T } = require('./lib');
const argv = process.argv.slice(2), flag = f => { const i = argv.indexOf(f); if (i < 0) return false; argv.splice(i, 1); return true; };
const write = flag('--write'), diff = flag('--diff'), [id, a, b] = argv;
if (!id || !a) { console.log('node tools/sql.js <id базы> [--write] [--diff] "скрипт"  (или -f файл.sql, или - для стандартного ввода)'); process.exit(2); }
const sql = a === '-f' ? fs.readFileSync(b, 'utf8') : a === '-' ? fs.readFileSync(0, 'utf8') : a;
const { packs, dbs } = loadAll();
const p = packs.find(x => x.id === id || x.dbName.toLowerCase() === id.toLowerCase());
if (!p) { console.log('Нет базы', id, '— есть:', packs.map(x => x.id).join(', ')); process.exit(2); }
const opts = { dbs, write }, db = write ? T.cloneDb(p.db) : p.db;
if (p.today) opts.now = p.today;   // «сегодня» базы (GETDATE) — как в курсе
const r = T.execute(sql, db, opts);
r.log.forEach(l => {
  if (l.error) { console.log('ОШИБКА ' + l.error.number + ', строка ' + l.error.line + ': ' + l.error.message); const h = T.explain(l.error); if (h) console.log('  Подсказка: ' + h); return; }
  if (l.msg !== undefined) { console.log(l.msg); return; }
  const rs = r.results[l.result]; console.log(rs.columns.join(' | '));
  rs.rows.slice(0, 50).forEach(x => console.log('  ' + x.map(v => v === null ? 'NULL' : v).join(' | ')));
  if (rs.rows.length > 50) console.log('  … ещё строк:', rs.rows.length - 50);
});
if (diff) T.dbDiff(p.db, db).forEach(d => { console.log('[' + d.kind + '] ' + d.name + ': ' + d.state + (d.schema && d.schema.length ? '\n    ' + d.schema.join('\n    ') : '')); ['added', 'deleted'].forEach(k => (d[k] || []).slice(0, 10).forEach(x => console.log('    ' + (k === 'added' ? '+ ' : '- ') + x.join(' | ')))); (d.updated || []).slice(0, 10).forEach(x => console.log('    ~ ' + x.before.join(' | ') + '\n    → ' + x.after.join(' | '))); });
process.exit(r.error ? 1 : 0);
