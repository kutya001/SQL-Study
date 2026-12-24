/* «Что изменилось»: показывает разницу между базой до и после скрипта (глобальный объект DbDiff).
   Разницу считает движок — T.dbDiff(до, после):
     { kind: 'table', name, state: 'new' | 'dropped' | 'changed', columns: [имена], added: [строки], deleted: [строки],
       updated: [{ before: строка, after: строка }], schema: ['+ столбец Phone nvarchar(20)', '~ …', '− …'] }
     { kind: 'view' | 'proc' | 'func' | 'trigger' | 'index' | 'schema' | 'user' | …, name, state }
   Значения в строках — готовый текст (как в таблице результата) или null. Если движок отдаёт исходные значения,
   нужны типы: columns: [{ name, type }] — тогда текст получится здесь.

   DbDiff.view(diff) — элемент страницы; DbDiff.count(diff) — сколько всего изменений (для значка на вкладке). */
(function (G) {
  'use strict';
  var U = G.U, h = U.h, I = G.Icon, T = G.TSQL, D = G.DbDiff = {};
  var KIND = {
    table: ['Таблица', 'table'], view: ['Представление', 'eye'], proc: ['Процедура', 'code'], procedure: ['Процедура', 'code'], func: ['Функция', 'puzzle'], 'function': ['Функция', 'puzzle'], trigger: ['Триггер', 'zap'],
    index: ['Индекс', 'list'], schema: ['Схема', 'folder'], user: ['Пользователь', 'user'], login: ['Имя входа', 'key'], role: ['Роль', 'users'], permission: ['Право', 'lock'],
    sequence: ['Последовательность', 'history'], synonym: ['Синоним', 'link'], type: ['Тип данных', 'sliders'], constraint: ['Ограничение', 'shield'], job: ['Задание', 'calendar'], database: ['База данных', 'database'], backup: ['Резервная копия', 'download'], statistics: ['Статистика', 'chart'],
    member: ['Участник роли', 'users'], policy: ['Политика безопасности', 'shield'], certificate: ['Сертификат', 'award'], key: ['Ключ', 'key'], credential: ['Учётные данные', 'lock'], audit: ['Аудит', 'eye'], option: ['Параметр базы', 'sliders'],
    property: ['Расширенное свойство', 'info'], partfunc: ['Функция секционирования', 'layers'], partscheme: ['Схема секционирования', 'layers']
  };
  // род слова: «таблица создана», «представление создано», «индекс создан», «учётные данные созданы»
  var GENDER = { index: 'm', trigger: 'm', user: 'm', synonym: 'm', type: 'm', view: 'n', login: 'n', permission: 'n', constraint: 'n', job: 'n', member: 'm', certificate: 'm', key: 'm', credential: 'p', audit: 'm', option: 'm', property: 'n' };
  var ADDED = { member: 1, permission: 1, property: 1 };   // это не создают, а добавляют
  var STATE = { 'new': ['создан', 'ok', 'plus'], dropped: ['удалён', 'bad', 'trash'], changed: ['изменён', 'warn', 'edit'] };
  function stateText(kind, st) { var g = GENDER[kind] || 'f', w = st === 'new' && ADDED[kind] ? 'добавлен' : (STATE[st] || STATE.changed)[0]; return g === 'm' ? w : w.replace('ён', 'ен') + (g === 'n' ? 'о' : g === 'p' ? 'ы' : 'а'); }
  function rowsN(n) { return n.toLocaleString('ru-RU') + ' ' + U.plural(n, 'строка', 'строки', 'строк'); }
  function show(v, col) {
    if (v === null || v === undefined) return null;
    if (col && col.type && typeof col.type === 'object' && T.display) { try { return T.display(v, col.type); } catch (e) { } }
    return String(v);
  }
  D.count = function (diff) {
    var n = 0;
    (diff || []).forEach(function (d) { var k = d.kind === 'table' && d.state === 'changed' ? (d.added || []).length + (d.deleted || []).length + (d.updated || []).length + (d.schema || []).length : 1; n += k || 1; });
    return n ? String(n) : null;
  };

  // Таблица изменённых строк: первый столбец — что случилось; в изменённых строках видно старое и новое значение
  var Rows = G.DataGrid.Mini.extend({
    defaults: { rowNumbers: false, reorder: false },
    formatCell: function (td, value, r, c) {
      var m = this.o.marks[r];
      if (!c) { td.className = 'dd-mark'; td.appendChild(I(m.icon, 14)); td.appendChild(h('span', value)); return; }
      if (m.was && m.was[c - 1] !== undefined) {
        td.className = 'dd-cell'; var old = m.was[c - 1];
        td.appendChild(h('s', old === null ? 'NULL' : old)); td.appendChild(document.createTextNode(' ')); td.appendChild(h('b', value === null ? 'NULL' : value));
        return;
      }
      if (value === null || value === undefined) { td.className = 'null'; td.textContent = 'NULL'; } else td.textContent = value;
    }
  });
  function grid(d) {
    var cols = (d.columns || []).map(function (c) { return typeof c === 'string' ? { name: c } : c; }), rows = [], marks = [], kinds = [], ord = cols.map(function (_, i) { return i; }), hot = {};
    var line = function (row) { return ord.map(function (i) { return show(row[i], cols[i]); }); };
    // изменённые столбцы — сразу после первого (обычно это номер строки): иначе в широкой таблице их не видно
    (d.updated || []).forEach(function (x) { var a = line(x.after), b = line(x.before); a.forEach(function (v, i) { if (v !== b[i]) hot[i] = 1; }); });
    ord.sort(function (a, b) { return (a && b ? (hot[b] || 0) - (hot[a] || 0) : 0) || a - b; });
    (d.updated || []).forEach(function (x) {
      var a = line(x.after), b = line(x.before), was = {};
      a.forEach(function (v, i) { if (v !== b[i]) was[i] = b[i]; });
      rows.push(['изменена'].concat(a)); marks.push({ icon: 'edit', cls: 'dd-upd', was: was });
    });
    (d.added || []).forEach(function (x) { rows.push([d.state === 'new' ? 'новая' : 'добавлена'].concat(line(x))); marks.push({ icon: 'plus', cls: 'dd-add' }); });
    (d.deleted || []).forEach(function (x) { rows.push(['удалена'].concat(line(x))); marks.push({ icon: 'x', cls: 'dd-del' }); });
    if (!rows.length) return null;
    kinds = ['str'].concat(ord.map(function (i) { return cols[i].type && cols[i].type.kind || null; }));
    return new Rows({ columns: ['Строка'].concat(ord.map(function (i) { return cols[i].name; })), rows: rows, kinds: kinds, marks: marks, pageSize: 100, rowClass: function (i) { return marks[i].cls; } }).el;
  }
  function badge(cls, icon, text) { return h('span.dd-b.' + cls, I(icon, 13), text); }

  D.view = function (diff) {
    var box = h('div.res-pane.dd', { 'data-guide': 'db-diff' });
    if (!diff || !diff.length) { box.appendChild(h('div.grid-empty', 'База осталась прежней.')); return box; }
    var tables = diff.filter(function (d) { return d.kind === 'table'; }), objs = diff.filter(function (d) { return d.kind !== 'table'; });
    tables.forEach(function (d) {
      var a = (d.added || []).length, x = (d.deleted || []).length, u = (d.updated || []).length, st = STATE[d.state] || STATE.changed;
      var g = grid(d);
      box.appendChild(h('section.dd-t',
        h('div.dd-h', I('table', 17), h('b', d.name),
          d.state === 'changed' ? null : badge(st[1], st[2], 'таблица ' + stateText('table', d.state)),
          u ? badge('warn', 'edit', 'изменено: ' + rowsN(u)) : null, a ? badge('ok', 'plus', (d.state === 'new' ? 'в ней ' : 'добавлено: ') + rowsN(a)) : null, x ? badge('bad', 'x', 'удалено: ' + rowsN(x)) : null),
        (d.schema || []).length ? h('ul.dd-schema', d.schema.map(function (s) { var m = /^\s*([+\-−~])\s*/.exec(s); return h('li' + (m ? m[1] === '+' ? '.ok' : m[1] === '~' ? '.warn' : '.bad' : ''), h('span.dd-s', m ? m[1] === '+' ? '+' : m[1] === '~' ? '≈' : '−' : '•'), s.replace(/^\s*[+\-−~]\s*/, '')); })) : null,
        g || (d.state === 'new' && (d.columns || []).length ? h('p.muted.small', 'Пока пустая. Столбцы: ' + d.columns.map(function (c) { return c.name || c; }).join(', ') + '.') : null)));
    });
    if (objs.length) box.appendChild(h('ul.dd-objs', objs.map(function (d) {
      var k = KIND[d.kind] || ['Объект', 'package'], st = STATE[d.state] || STATE.changed;
      var own = /ключ/.test(d.name) && d.kind === 'key';   // «Главный ключ базы» — слово «Ключ» уже в имени
      return h('li', I(k[1], 17), h('span', own ? '' : k[0] + ' ', h('b', own ? d.name.charAt(0).toUpperCase() + d.name.slice(1) : d.name)), badge(st[1], st[2], stateText(d.kind, d.state)));
    })));
    return box;
  };
})(window);
