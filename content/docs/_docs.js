/* Справочник по Microsoft SQL Server: разделы и сборка статей (глобальный объект DOCS).
   Статьи лежат в соседних файлах (список — docFiles в content/course.js), страницы рисует js/app/docs.js.

   DOCS.add({
     id: 'create-table',              // адрес статьи #/docs/create-table; не меняется. Ошибки — err-547
     cat: 'ddl',                      // раздел из списка ниже
     title: 'CREATE TABLE',
     aka: ['создать таблицу'],        // другими словами: по ним тоже находит поиск
     short: 'Создаёт таблицу',        // одна строка для списка
     syntax: 'CREATE TABLE …',        // показывается с подсветкой
     params: [['IDENTITY(1,1)', 'автонумерация']],
     body: '<p>…</p>',                // пояснение: те же правила разметки, что в уроках (docs/КОНТЕНТ.md)
     examples: [{ h: 'Заголовок', sql: '…', note: '…',
                  write: true,        // пример меняет данные или таблицы
                  setup: '…',         // что выполнить до примера
                  expectError: true,  // пример нарочно заканчивается ошибкой
                  noRun: true,        // в учебном движке не выполняется: показываем только текст
                  pack: 'shop' }],    // база; без поля — Bank
     tips: ['…'],                     // советы и частые ошибки
     see: ['alter-table'],            // id других статей
     lesson: 'm18l1',                 // урок, где тема разбирается подробно
     since: '2016',                   // с какой версии SQL Server
     link: 'https://learn.microsoft.com/ru-ru/sql/…'
   });
   Примеры выполняются на копии базы, поэтому портить нечего.
   Проверка: node tools/validate-docs.js */
(function (G) {
  'use strict';
  var D = G.DOCS = { list: [], byId: {} };
  // roles — кому раздел нужен в первую очередь (направления из content/tracks.js)
  D.cats = [
    { id: 'select', icon: 'search', title: 'Запросы SELECT', short: 'выбрать, отобрать, соединить, сгруппировать', roles: ['analyst', 'dev', 'dba'] },
    { id: 'functions', icon: 'puzzle', title: 'Функции', short: 'текст, даты, числа, итоги, окна', roles: ['analyst', 'dev'] },
    { id: 'types', icon: 'sliders', title: 'Типы данных', short: 'числа, строки, даты и их границы', roles: ['analyst', 'dev'] },
    { id: 'dml', icon: 'edit', title: 'Изменение данных', short: 'INSERT, UPDATE, DELETE, MERGE', roles: ['dev', 'dba'] },
    { id: 'ddl', icon: 'table', title: 'Таблицы и ключи', short: 'создать, изменить, удалить, связать', roles: ['dev', 'dba'] },
    { id: 'tsql', icon: 'code', title: 'Язык T-SQL', short: 'переменные, условия, циклы, обработка ошибок', roles: ['dev', 'dba'] },
    { id: 'objects', icon: 'layers', title: 'Программы в базе', short: 'представления, процедуры, функции, триггеры', roles: ['dev'] },
    { id: 'transactions', icon: 'refresh', title: 'Транзакции и блокировки', short: 'всё или ничего, кто кого ждёт', roles: ['dev', 'dba'] },
    { id: 'performance', icon: 'zap', title: 'Индексы и скорость', short: 'индексы, планы, статистика', roles: ['dev', 'dba'] },
    { id: 'json-xml', icon: 'package', title: 'JSON и XML', short: 'обмен данными с программами', roles: ['dev'] },
    { id: 'catalog', icon: 'list', title: 'Служебные представления', short: 'что есть в базе и чем занят сервер', roles: ['analyst', 'dev', 'dba'] },
    { id: 'security', icon: 'lock', title: 'Безопасность', short: 'входы, пользователи, роли, права', roles: ['dba'] },
    { id: 'backup', icon: 'download', title: 'Резервные копии', short: 'сделать копию и восстановиться', roles: ['dba'] },
    { id: 'maintenance', icon: 'shield', title: 'Обслуживание', short: 'проверка целостности, индексы, место', roles: ['dba'] },
    { id: 'server', icon: 'database', title: 'Настройка сервера', short: 'память, файлы, параметры баз', roles: ['dba'] },
    { id: 'agent', icon: 'calendar', title: 'Задания и интеграция', short: 'работа по расписанию, связь с другими системами', roles: ['dba'] },
    { id: 'ha', icon: 'heart', title: 'Отказоустойчивость', short: 'чтобы сбой сервера не остановил работу', roles: ['dba'] },
    { id: 'errors', icon: 'alert', title: 'Ошибки по номерам', short: 'что значит сообщение и что делать', roles: ['analyst', 'dev', 'dba'] }
  ];
  D.cat = function (id) { return D.cats.filter(function (c) { return c.id === id; })[0] || null; };
  D.get = function (id) { return Object.prototype.hasOwnProperty.call(D.byId, id) ? D.byId[id] : null; };
  // Одна статья или список. Повтор id — ошибка: её покажет проверка, а в курсе останется первая статья
  D.dups = [];
  D.add = function (d) {
    if (Array.isArray(d)) { d.forEach(D.add); return; }
    if (D.get(d.id)) { D.dups.push(d.id); return; }
    D.list.push(d); D.byId[d.id] = d;
  };
  // Статьи раздела: SELECT и CREATE TABLE — по алфавиту, ошибки — по номерам
  D.inCat = function (id) {
    return D.list.filter(function (d) { return d.cat === id; }).sort(function (a, b) {
      if (id === 'errors') return parseInt(a.id.slice(4), 10) - parseInt(b.id.slice(4), 10);
      return (a.order || 99) - (b.order || 99) || a.title.localeCompare(b.title, 'ru');
    });
  };

  // Поиск: каждое слово запроса должно найтись в названии, синонимах, описании или тексте статьи
  function norm(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е'); }
  function plain(s) { return String(s || '').replace(/<[^>]*>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
  D.text = function (d) { return plain([d.short, d.body, (d.tips || []).join(' '), (d.params || []).map(function (p) { return p.join(' '); }).join(' ')].join(' ')); };
  D.find = function (q) {
    var words = norm(q).split(/\s+/).filter(Boolean).map(function (w) { return /^[а-я]{5,}$/.test(w) ? w.slice(0, Math.max(4, w.length - 2)) : w; });
    if (!words.length) return D.list.slice();
    var full = norm(q).trim();
    return D.list.map(function (d) {
      if (!d._s) Object.defineProperty(d, '_s', { value: { t: norm(d.title), a: norm((d.aka || []).join(' · ')), s: norm(d.short), b: norm(D.text(d)) } });
      var x = d._s, score = x.t === full ? 40 : 0;
      for (var i = 0; i < words.length; i++) {
        var w = words[i], p = x.t.indexOf(w), n = p === 0 ? 14 : p > 0 ? 9 : 0;
        if (x.a.indexOf(w) >= 0) n += 7;
        if (x.s.indexOf(w) >= 0) n += 4;
        if (x.b.indexOf(w) >= 0) n += 1;
        if (!n) return null;
        score += n;
      }
      return { d: d, s: score };
    }).filter(Boolean).sort(function (a, b) { return b.s - a.s; }).map(function (r) { return r.d; });
  };
})(typeof window !== 'undefined' ? window : globalThis);
