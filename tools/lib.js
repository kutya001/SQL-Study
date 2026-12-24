// Общий загрузчик для инструментов: движок T-SQL, курс, справочник и учебные базы — так же, как в браузере.
// Запуск из любой папки: пути считаются от корня репозитория.
globalThis.window = globalThis;
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
// Список файлов — общий с браузером (js/files.js): движок, модули, наполнение модулей, экзамены, справочник
const load = list => [].concat(list).forEach(f => {
  const p = path.join(ROOT, f.replace(/^\?/, ''));
  if (f[0] === '?' && !fs.existsSync(p)) return;   // необязательного файла может не быть
  if (!fs.existsSync(p)) { console.log('ОШИБКА: нет файла ' + f + ' (он указан в content/course.js, js/files.js или js/engine/files.js)'); process.on('exit', () => { process.exitCode = 1; }); return; }
  require(p);
});
load(['content/course.js', 'js/engine/files.js', 'js/files.js']);
const C = globalThis.COURSE, FILES = globalThis.COURSE_FILES;
load(FILES.engine);
// Автору: файлы модулей и справочника, которых ещё нет в moduleFiles и docFiles, проверяются тоже (в браузере их не будет, пока не впишете)
const loose = [];
const extra = (dir, list, ok) => fs.existsSync(path.join(ROOT, dir)) ? fs.readdirSync(path.join(ROOT, dir)).filter(f => ok.test(f) && !list.includes(f)).sort() : [];
extra('content/modules', C.moduleFiles, /^m\d+-.*\.js$/).forEach(f => { loose.push('content/modules/' + f + ' → moduleFiles'); C.moduleFiles.push(f); });
extra('content/docs', C.docFiles, /^[^_].*\.js$/).forEach(f => { loose.push('content/docs/' + f + ' → docFiles'); C.docFiles.push(f); });
load(FILES.content(C));
globalThis.Store = { readSchemas: async () => [], localPacks: async () => ({}) };
load(['js/app/checker.js', 'js/app/registry.js']);
const PF = globalThis.PackFormat, R = globalThis.Packs, T = globalThis.TSQL;

// Все файлы папки базы: { 'schema.json': '...', 'data/Orders.csv': '...' }
function readTree(dir, prefix = '', out = {}) {
  for (const n of fs.readdirSync(dir).sort()) {
    if (n[0] === '.') continue;
    const p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) readTree(p, prefix + n + '/', out);
    else if (/\.(json|csv|txt|md)$/i.test(n)) out[prefix + n] = fs.readFileSync(p, 'utf8');
  }
  return out;
}
// Список баз в schemas/ в том виде, в каком их читает курс
function listSchemaDirs(opts = {}) {
  const sdir = path.join(ROOT, 'schemas'), list = [];
  for (const n of fs.readdirSync(sdir).sort()) {
    if ((n[0] === '_' && !opts.includeHidden) || n[0] === '.') continue;
    const p = path.join(sdir, n);
    if (fs.statSync(p).isDirectory()) list.push({ name: n, kind: 'dir', files: readTree(p) });
    else if (/\.json$/i.test(n)) list.push({ name: n.replace(/\.json$/i, ''), kind: 'file', files: { 'schema.json': fs.readFileSync(p, 'utf8') } });
  }
  return list;
}
// Загрузить одну базу из папки
function loadPack(dir) {
  dir = path.resolve(dir);
  return R.fromFiles(path.basename(dir), readTree(dir), 'folder');
}
// Встроенный банк + все базы из schemas/ (с собранными таблицами)
function loadAll(opts = {}) {
  const packs = [PF.builtinBank(C)], failed = [];
  const ids = { bank: 'встроенная', 'db:bank': 'встроенная' };
  for (const x of listSchemaDirs(opts)) {
    let p;
    try { p = R.fromFiles(x.name, x.files, x.kind === 'file' ? 'file' : 'folder'); }
    catch (e) { failed.push(x.name + ': ' + e.message); continue; }
    // как в курсе: базы с одинаковым id или именем базы (dbName) не подключаются дважды
    if (ids[p.id]) { failed.push(x.name + ': id «' + p.id + '» уже занят (' + ids[p.id] + ')'); continue; }
    if (ids['db:' + p.dbName.toLowerCase()]) { failed.push(x.name + ': имя базы «' + p.dbName + '» уже занято (' + ids['db:' + p.dbName.toLowerCase()] + ')'); continue; }
    ids[p.id] = ids['db:' + p.dbName.toLowerCase()] = 'schemas/' + x.name;
    packs.push(p);
  }
  const dbs = {};
  packs.forEach(p => { PF.getDb(p); dbs[p.dbName.toLowerCase()] = p.db; });
  return { packs, dbs, failed };
}
module.exports = { loose, ROOT, C, PF, R, T, FILES, load, readTree, listSchemaDirs, loadPack, loadAll };
