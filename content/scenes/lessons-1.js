/* Анимации к урокам, модули 1–7. Помощники: X.film — кино одной таблицы, X.calc — вычисляемый столбец,
   X.tape — строка по буквам, axis — линейка времени (js/app/scenekit.js). Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var L = G.SCENES.lessons, P = G.SceneKit.pick;

  /* ==================== МОДУЛЬ 1 ==================== */
  L.m01l1 = { title: 'Из чего состоит база', build: function (X) {
    var c = X.src('Clients', ['ClientID', 'LastName', 'City']), a = X.src('Accounts', ['AccountID', 'ClientID', 'Balance']);
    c.rows = c.rows.slice(0, 4); a.rows = a.rows.slice(0, 4);
    var pair = [X.mark(a, null, { hot: [1] }), X.mark(c, null, { hot: [0] })];
    return { sql: 'SELECT ClientID, LastName, City\nFROM Clients;', frames: [
      X.f('**Таблица** похожа на лист Excel. У неё есть имя: `Clients` — клиенты.', c, { hl: 'FROM Clients' }),
      X.f('**Столбец** хранит одно свойство: здесь — город. Тип у всего столбца один.', X.mark(c, null, { hot: [2] }), { hl: 'City' }),
      X.f('**Строка** — один объект: один клиент со всеми его свойствами.', X.mark(c, function (r) { return r.k === '2' ? { s: 'hot' } : {}; }), { ask: X.ask('Строка таблицы Clients — это…', ['Один клиент', 'Один город', 'Все клиенты сразу'], 'Одна строка — один объект.') }),
      X.f('**Первичный ключ** `ClientID` не повторяется. По нему клиента не спутать даже с однофамильцем.', X.mark(c, null, { hot: [0] }), { hl: 'ClientID' }),
      X.f('Рядом другая таблица — счета. В ней тоже есть `ClientID`: чей это счёт.', pair),
      X.f('Это **внешний ключ**: он ведёт к клиенту. У Асанова два счёта, а фамилия хранится один раз.', pair, { links: a.rows.map(function (r) { return { a: 'Accounts/' + r.k, b: 'Clients/' + r.c[1] }; }), ask: X.ask('Сколько счетов у клиента 1?', ['Два', 'Один', 'Ни одного'], 'В столбце ClientID число 1 стоит у счетов 101 и 102.') })] };
  } };
  L.m01l2 = { title: 'Как выполняется SELECT * FROM', params: { t: P('Таблица', ['Clients', 'Accounts', ['опечатка: Client', 'Client']]) }, build: function (X) {
    var t = X.p.t, names = X.zones('z', [X.box('db', 'База данных', ['Clients', 'Accounts', 'Payments', 'Staff'].map(function (n) { return { k: n, t: '▦ ' + n, s: n === t ? 'ok' : '' }; }))]), sql = 'SELECT *\nFROM ' + t + ';';
    var fr = [X.f('Сервер сначала читает **FROM** и ищет таблицу с таким именем.', names, { hl: 'FROM ' + t })];
    if (t === 'Client') { fr.push(X.f('Таблицы `Client` нет, есть `Clients`. Сервер не угадывает, а сообщает об ошибке. В ней названо имя, которое он не нашёл.', [names, X.res(sql)], { hl: 'Client' })); return { sql: sql, frames: fr, err: true }; }
    var b = X.src(t), res = X.mark(b, null, { name: 'Результат', result: true });
    fr.push(X.f('Нашёл. Берёт из неё **все строки**.', X.mark(b, function () { return { from: 'z/' + t }; }), { hl: 'FROM ' + t }));
    fr.push(X.f('Звёздочка `*` означает «все столбцы».', X.mark(b, null, { hot: b.cols.map(function (_, i) { return i; }) }), { hl: '*' }));
    fr.push(X.f('Результат готов. Сама таблица не изменилась.', res));
    fr.push(X.f('Регистр и переносы строк не важны: этот запрос вернёт то же самое.', res, { sql: 'select * from ' + t.toLowerCase() + ';', ask: X.ask('А если написать всё маленькими буквами в одну строку?', ['Тот же результат', 'Ошибка', 'Пустой результат'], 'Для SQL Server это тот же самый запрос.') }));
    return { sql: sql, frames: fr, final: t };
  } };
  L.m01l3 = { title: 'Столбцы, псевдонимы, вычисления', params: { v: P('Что пробуем', [['Два столбца', 'c'], ['Псевдоним AS', 'a'], ['Вычисление', 'x'], ['Забытая запятая', 'e']]) }, build: function (X) {
    return X.film(Object.assign({ t: 'Staff', show: ['FullName', 'Dept', 'Salary'] }, {
      c: { select: ['FullName', 'Salary'] },
      a: { select: ['FullName AS Employee', 'Salary AS Pay'], say: { select: '**AS** подписал столбцы по-своему. В самой таблице имена прежние.' } },
      x: { select: ['FullName', 'Salary * 12 AS YearPay'], say: { select: '`Salary * 12` посчитано для каждой строки, как формула, протянутая вниз.' } },
      e: { select: ['FullName Dept'], say: { pre: 'Между `FullName` и `Dept` забыли запятую. Сервер понял это по-своему.', select: 'Столбец один! Слово `Dept` стало **псевдонимом** для `FullName`. Ошибки нет, а данные не те.' } } }[X.p.v]));
  } };

  /* ==================== МОДУЛЬ 2 ==================== */
  L.m02l1 = { title: 'Как строки встают по порядку', params: { o: P('ORDER BY', ['Salary', 'Salary DESC', 'Dept, Salary DESC', 'Bonus']) }, build: function (X) {
    var o = X.p.o;
    return X.film({ t: 'Staff', show: ['FullName', 'Dept', 'Salary', 'Bonus'], order: o, say: { from: 'Без `ORDER BY` порядок строк **не гарантирован**: сегодня один, завтра другой.', order: { Salary: 'По умолчанию — по возрастанию (**ASC**): от меньшего к большему.', 'Salary DESC': '**DESC** — от большего к меньшему.', 'Dept, Salary DESC': 'Сначала по отделу. А **внутри** одного отдела — по окладу, от большего.', Bonus: '`NULL` сервер ставит **первыми** при сортировке по возрастанию. Ноль — это не `NULL`, он идёт следом.' }[o] },
      ask: { order: X.ask('Кто окажется в первой строке?', { Salary: ['Жибек, оклад 40', 'Айгуль, оклад 90', 'Бакыт, оклад 60'], 'Salary DESC': ['Айгуль, оклад 90', 'Жибек, оклад 40', 'Вера, оклад 80'], 'Dept, Salary DESC': ['Вера: ИТ, 80', 'Айгуль: Продажи, 90', 'Жибек: ИТ, 40'], Bonus: ['Кто-то с NULL', 'Жибек, премия 0', 'Айгуль, премия 20'] }[o], 'Смотрите на первый столбец в ORDER BY и на направление.') } });
  } };
  L.m02l2 = { title: 'Сколько строк отрезать', params: { v: P('Вариант', ['TOP (2)', 'TOP (3)', ['WITH TIES', 'TOP (3) WITH TIES'], ['50 PERCENT', 'TOP (50) PERCENT'], ['Страница 2', 'page']]) }, build: function (X) {
    var v = X.p.v, pg = v === 'page';
    return X.film({ t: 'Staff', show: ['FullName', 'Dept', 'Salary'], order: 'Salary DESC', top: pg ? null : v, page: pg ? [2, 2] : null, ask: { top: { pick: 'Нажмите на строки, которые останутся' } }, say: { order: 'Сначала сортировка: без неё «первые» ничего не значит.', cut: { 'TOP (2)': 'Берём первые две строки. Остальные отрезаны.', 'TOP (3)': 'На границе ничья: у Бакыта и Данияра по 60, а место одно. Кто из них попадёт — **дело случая**.', 'TOP (3) WITH TIES': '**WITH TIES** добавил и того, у кого столько же, сколько у последнего. Строк стало четыре.', 'TOP (50) PERCENT': 'Половина от шести строк — три.', page: 'Страница 2 по две строки: пропустить (2 − 1) × 2 = 2, взять 2.' }[v] } });
  } };
  L.m02l3 = { title: 'Как исчезают повторы', params: { v: P('Столбцы', ['City', 'ClientType', 'City, ClientType']) }, build: function (X) {
    var v = X.p.v;
    return X.film({ t: 'Clients', show: ['LastName', 'City', 'ClientType'], select: v.split(', '), distinct: true, say: { dup: v === 'City, ClientType' ? '**DISTINCT** сравнивает строку **целиком**: город и тип вместе. Повтор — только полное совпадение.' : 'Значение уже встречалось — строка помечена как повтор.' }, ask: { distinct: { pick: 'Нажмите на строки, которые останутся (первые из одинаковых)' } } });
  } };

  /* ==================== МОДУЛЬ 3 ==================== */
  L.m03l1 = { title: 'Условие проверяет каждую строку', params: { w: P('Условие', ['Amount > 250', 'Amount >= 250', 'Amount <> 300', "Category = N'Еда'"]) }, build: function (X) {
    var w = X.p.w;
    return X.film({ t: 'Payments', show: ['PayID', 'Category', 'Amount'], where: w, say: { test: { 'Amount > 250': 'Ровно 250 **не проходит**: 250 не больше 250.', 'Amount >= 250': 'Знак `>=` пропускает и саму границу — 250.', 'Amount <> 300': '`<>` — «не равно». Не прошла только строка с 300.', "Category = N'Еда'": "Текст сравнивается целиком и пишется в кавычках: `N'Еда'`." }[w] } });
  } };
  L.m03l2 = { title: 'AND, OR и скобки', params: { w: P('Условие', [['AND', 'and'], ['OR', 'or'], ['Без скобок', 'mix'], ['Со скобками', 'par'], ['NOT', 'not']]) }, build: function (X) {
    var ip = "ClientType = N'ИП'", osh = "City = N'Ош'", nar = "City = N'Нарын'", C = {
      and: [ip + ' AND ' + osh, [ip, osh], '**AND** — нужны **все** галочки в строке.'],
      or: [ip + ' OR ' + osh, [ip, osh], '**OR** — хватит **одной** галочки.'],
      mix: [ip + ' AND ' + osh + ' OR ' + nar, [ip, osh, nar], 'Сначала считается `AND`, потом `OR`. Поэтому Ким из Нарына прошёл, хотя он не ИП. Это частая ошибка.'],
      par: [ip + ' AND (' + osh + ' OR ' + nar + ')', [ip, osh, nar], 'Скобки считаются первыми. Теперь ИП обязателен для обоих городов.'],
      not: ["NOT City = N'Бишкек'", ["City = N'Бишкек'"], '**NOT** переворачивает ответ: «да» становится «нет».'] }[X.p.w];
    return X.film({ t: 'Clients', show: ['LastName', 'City', 'ClientType'], where: C[0], parts: C[1], say: { test: C[2] } });
  } };
  L.m03l3 = { title: 'Список и диапазон', params: { w: P('Условие', [['IN', "City IN (N'Ош', N'Нарын')"], ['NOT IN', "City NOT IN (N'Ош', N'Нарын')"], ['BETWEEN', 'ClientID BETWEEN 2 AND 4'], ['NOT BETWEEN', 'ClientID NOT BETWEEN 2 AND 4']]) }, build: function (X) {
    var w = X.p.w, no = w.indexOf('NOT') > 0, btw = w.indexOf('BETWEEN') > 0;
    var r = X.film({ t: 'Clients', show: ['ClientID', 'LastName', 'City'], where: w, say: { test: btw ? (no ? 'Прошли те, кто **вне** диапазона. Границы 2 и 4 внутри него, поэтому они отброшены.' : '**BETWEEN** включает **обе** границы: и 2, и 4 прошли.') : no ? '**NOT IN** — город не совпал ни с одним из списка.' : '**IN** — короткая запись нескольких `OR`: город есть в списке?' } });
    if (btw) r.frames.splice(2, 0, X.f('То же на числовой линейке: концы отрезка входят в диапазон.', { type: 'axis', id: 'x', name: 'ClientID', min: 0, max: 7, ticks: [], spans: [{ k: 's', a: 2, b: 4, t: 'от 2 до 4', s: 'ok' }], pts: [1, 2, 3, 4, 5, 6].map(function (n) { return { k: 'n' + n, x: n, t: String(n), s: (n >= 2 && n <= 4) !== no ? 'ok' : 'out' }; }) }, { hl: w }));
    return r;
  } };
  L.m03l4 = { title: 'Маска LIKE', params: { p: P('Маска', [["А% — начинается", 'А%'], ["%ва — кончается", '%ва'], ["%о% — содержит", '%о%'], ["_с% — вторая «с»", '_с%'], ["[А-К]% — набор", '[А-К]%']]) }, build: function (X) {
    var p = X.p.p;
    return X.film({ t: 'Clients', show: ['LastName', 'City'], where: "LastName LIKE N'" + p + "'", say: { from: '`%` — любое число любых символов. `_` — ровно один символ. `[ ]` — один символ из набора.', test: { 'А%': 'Первая буква «А», дальше что угодно. Такой поиск быстрый: сервер знает начало слова.', '%ва': 'Начало любое, в конце «ва».', '%о%': 'Буква «о» где угодно. Начало неизвестно, поэтому сервер читает **все** строки: на большой таблице это медленно.', '_с%': 'Один любой символ, затем «с», дальше что угодно.', '[А-К]%': 'Первая буква — любая от «А» до «К».' }[p] } });
  } };

  /* ==================== МОДУЛЬ 4 ==================== */
  L.m04l1 = { title: 'Почему = NULL не работает', params: { w: P('Условие', ['Bonus = NULL', 'Bonus IS NULL', 'Bonus IS NOT NULL', 'Bonus <> 20', 'Salary + Bonus > 60']) }, build: function (X) {
    var w = X.p.w;
    return X.film({ t: 'Staff', show: ['FullName', 'Salary', 'Bonus'], where: w, say: { from: '`NULL` — «значение неизвестно». Это не ноль и не пустая строка.', test: { 'Bonus = NULL': 'Равно ли неизвестному? **Неизвестно** — для каждой строки. Поэтому `= NULL` не находит ничего.', 'Bonus IS NULL': '**IS NULL** спрашивает иначе: «значение пустое?» Тут ответ всегда точный.', 'Bonus IS NOT NULL': 'Прошли все, где значение есть. Ноль — тоже значение.', 'Bonus <> 20': 'Ловушка: строки с `NULL` пропали. Не равно ли неизвестное двадцати? Неизвестно.', 'Salary + Bonus > 60': 'Любая арифметика с `NULL` даёт `NULL`. Поэтому и ответ — «неизвестно».' }[w] } });
  } };
  L.m04l2 = { title: 'Чем заменить пустоту', db: { Sales: { cols: 'ID int, Shop text, Total int, Checks int', rows: [[1, 'Чуй', 900, 3], [2, 'Ала-Тоо', 0, 0], [3, 'Южный', 500, 2]] } }, params: { f: P('Функция', [['ISNULL', 'i'], ['COALESCE', 'c'], ['Деление на ноль', 'd'], ['NULLIF', 'n']]) }, build: function (X) {
    var f = X.p.f;
    if (f === 'i') return X.calc({ t: 'Staff', show: ['FullName', 'Salary', 'Bonus'], expr: 'Salary + ISNULL(Bonus, 0)', as: 'Pay', steps: [['Где премия пустая, сумма стала бы `NULL`.', ['Bonus']]], say: '**ISNULL(Bonus, 0)**: пусто — берём 0. Теперь сумма есть у всех.' });
    if (f === 'c') return X.calc({ t: 'Clients', show: ['LastName', 'Phone', 'Email'], expr: "COALESCE(Phone, Email, N'нет связи')", as: 'Contact', steps: [['Смотрим слева направо. Сначала телефон.', ['Phone']], ['Телефона нет — берём почту.', ['Email']]], say: '**COALESCE** вернул первое непустое. Нет ничего — последнее значение из списка.' });
    if (f === 'd') return Object.assign(X.calc({ t: 'Sales', show: ['Shop', 'Total', 'Checks'], expr: 'Total / Checks', as: 'AvgCheck', steps: [['В одном магазине чеков ноль.', ['Checks']]], say: 'Делить на ноль нельзя: остановился **весь** запрос, не только эта строка.' }), { err: true });
    return X.calc({ t: 'Sales', show: ['Shop', 'Total', 'Checks'], expr: 'Total / NULLIF(Checks, 0)', as: 'AvgCheck', steps: [['**NULLIF(Checks, 0)** превращает ноль в `NULL`.', ['Checks'], 'NULLIF(Checks, 0)']], say: 'Деление на `NULL` даёт `NULL`, а не ошибку. Остальные магазины посчитаны.' });
  } };

  /* ==================== МОДУЛЬ 5 ==================== */
  L.m05l1 = { title: 'Куда делась дробная часть', db: { Nums: { cols: 'ID int, A int, B int', rows: [[1, 7, 2], [2, 9, 4], [3, 10, 5]] }, Raw: { cols: 'ID int, Txt text', rows: [[1, '15'], [2, '007'], [3, 'пять'], [4, '40']] } }, params: { e: P('Выражение', ['A / B', 'A * 1.0 / B', ['CAST AS DECIMAL', 'CAST(A AS DECIMAL(10,2)) / B'], ['ROUND', 'ROUND(A * 1.0 / B, 1)'], ['CEILING', 'CEILING(A * 1.0 / B)'], ['TRY_CAST текста', 'TRY_CAST(Txt AS INT)'], ['CAST текста', 'CAST(Txt AS INT)']]) }, build: function (X) {
    var e = X.p.e, t = e.indexOf('Txt') > 0, div = e === 'A / B';
    var r = X.calc({ t: t ? 'Raw' : 'Nums', show: t ? ['Txt'] : ['A', 'B'], expr: e, as: 'Result', from: t ? 'В столбце **текст**, даже если он похож на число.' : 'Оба столбца — целые числа, тип `INT`.', steps: t ? [] : [div ? ['Целое делим на целое. Какого типа будет ответ?', ['A', 'B']] : ['Сначала первое число становится дробным, потом делим.', ['A']]],
      say: { 'A / B': '**Целое ÷ целое = целое.** 7 / 2 дало 3: дробь отброшена, а не округлена.', 'A * 1.0 / B': 'Умножили на `1.0` — число стало дробным, и дробь сохранилась.', 'CAST(A AS DECIMAL(10,2)) / B': '**CAST** явно сменил тип до деления. Дробь сохранилась.', 'ROUND(A * 1.0 / B, 1)': '**ROUND(…, 1)** округлил до одного знака.', 'CEILING(A * 1.0 / B)': '**CEILING** — вверх до целого. Например, сколько коробок нужно.', 'TRY_CAST(Txt AS INT)': '«пять» — не число. **TRY_CAST** поставил `NULL` и пошёл дальше.', 'CAST(Txt AS INT)': '«пять» — не число. **CAST** остановил весь запрос.' }[e] });
    if (div) r.frames[2].ask = X.ask('Чему равно 7 / 2 для целых чисел?', ['3', '3.5', '4'], 'Дробная часть отбрасывается.');
    r.err = e === 'CAST(Txt AS INT)'; return r;
  } };
  L.m05l2 = { title: 'Режем строку на буквы', params: { f: P('Функция', [['LEN', 'len'], ['LEFT', 'left'], ['RIGHT', 'right'], ['SUBSTRING', 'sub'], ['CHARINDEX', 'ci'], ['REPLACE', 'rep'], ['UPPER', 'up'], ['Логин из почты', 'login']]) }, build: function (X) {
    var s = 'aidar@mail.kg', f = X.p.f, q = "'" + s + "'", C = {   // выражение, с какой клетки, по какую, пояснение, варианты ответа
      len: ['LEN(' + q + ')', 0, 13, 'Считаем все символы, вместе с `@` и точкой.', ['13', '11', '12']], left: ['LEFT(' + q + ', 5)', 0, 5, 'Берём 5 символов **слева**.', ['aidar', 'mail', 'aidar@']], right: ['RIGHT(' + q + ', 2)', 11, 13, 'Берём 2 символа **справа**.', ['kg', '.kg', 'g']],
      sub: ['SUBSTRING(' + q + ', 7, 4)', 6, 10, 'Начинаем с **7-й** клетки и берём **4** символа. Счёт идёт с единицы.', ['mail', '@mai', 'ail.']], ci: ["CHARINDEX('@', " + q + ')', 5, 6, 'Ищем `@` слева направо и возвращаем **номер** клетки.', ['6', '5', '0']], rep: ['REPLACE(' + q + ", 'mail', 'bk')", 6, 10, 'Находим все вхождения `mail`.', ['aidar@bk.kg', 'aidar@mailbk.kg', 'bk']],
      up: ['UPPER(' + q + ')', 0, 13, 'Каждую букву переводим в верхний регистр.', ['AIDAR@MAIL.KG', 'Aidar@mail.kg']], login: ['LEFT(' + q + ", CHARINDEX('@', " + q + ') - 1)', 5, 6, 'Сначала внутренняя функция: `@` стоит в клетке 6.', ['aidar', 'aidar@', 'mail.kg']] }[f];
    var v = X.val(C[0]), num = /^\d+$/.test(v), login = f === 'login', hot = function (a, b) { return X.tape('s', 'Строка', s, function (i) { return { s: i >= a && i < b ? 'ok' : 'dim' }; }); }, cut = login ? hot(0, 5) : hot(C[1], C[2]), off = login ? 0 : C[1];
    var fr = [X.f('Строка — это буквы в клетках. У каждой клетки номер, счёт с **1**.', X.tape('s', 'Строка', s)), X.f(C[3], hot(C[1], C[2]), { hl: C[0] })];
    if (login) fr.push(X.f('Собачка нам не нужна, поэтому 6 − 1 = 5. Берём 5 символов слева.', cut, { hl: '- 1' }));
    fr.push(X.f(f === 'rep' ? 'Заменили `mail` на `bk`. Всё остальное осталось как было.' : num ? 'Ответ — число **' + v + '**.' : 'Получилась новая строка. Исходная не изменилась.', [cut, num ? X.big(v, 'ok', 's/' + C[1]) : X.tape('r', 'Результат', v, function (i) { return f === 'rep' ? { s: i > 5 && i < 8 ? 'ok' : '' } : { from: 's/' + (off + i) }; })], { hl: C[0], ask: X.ask('Что получится?', C[4], 'Посчитайте клетки.') }));
    return { sql: 'SELECT ' + C[0] + ';', frames: fr, value: v };
  } };
  L.m05l3 = { title: 'Склейка и чистка', db: { People: { cols: 'ID int, LastName text, FirstName text, MiddleName text', rows: [[1, 'Асанов', 'Бакыт', 'Уланович'], [2, 'Ким', 'Ольга', null], [3, 'Исаева', 'Айгуль', 'Маратовна']] } }, params: { f: P('Способ', [['Плюс +', 'p'], ['CONCAT', 'c'], ['CONCAT_WS', 'w'], ['Чистим сумму', 'm']]) }, build: function (X) {
    var f = X.p.f;
    if (f !== 'm') {
      var r = X.calc({ t: 'People', show: ['LastName', 'FirstName', 'MiddleName'], expr: { p: "LastName + ' ' + FirstName + ' ' + MiddleName", c: "CONCAT(LastName, ' ', FirstName, ' ', MiddleName)", w: "CONCAT_WS(' ', LastName, FirstName, MiddleName)" }[f], as: 'FIO', steps: [['У Ким нет отчества: там `NULL`.', ['MiddleName']]], say: { p: '`NULL` «съел» всю строку: у Ким пропало всё ФИО.', c: '**CONCAT** считает `NULL` пустой строкой. ФИО на месте, но в конце остался лишний пробел.', w: '**CONCAT_WS** ставит разделитель сам и пропускает `NULL`. Лишнего пробела нет.' }[f] });
      r.frames[2].ask = X.ask('Что получится у Ким без отчества?', f === 'p' ? ['NULL', 'Ким Ольга'] : ['Ким Ольга', 'NULL'], f === 'p' ? 'Текст + NULL = NULL.' : 'Эта функция не боится NULL.');
      return r;
    }
    var raw = ' 1 500,50 ', e1 = "REPLACE(N'" + raw + "', ' ', '')", e2 = 'REPLACE(' + e1 + ", ',', '.')", e3 = 'TRY_CAST(' + e2 + ' AS DECIMAL(18,2))', v1 = X.val(e1), v2 = X.val(e2), v = X.val(e3), left = [];
    raw.split('').forEach(function (c, i) { if (c !== ' ') left.push(String(i)); });
    return { sql: 'SELECT ' + e3 + ';', value: v, frames: [
      X.f('Сумма пришла из Excel как текст: пробелы и запятая. Сложить такое нельзя.', X.tape('s', 'Строка', raw, function (i, t) { return t === ' ' ? { s: 'out', t: '␣' } : {}; })),
      X.f('Внутренний **REPLACE** убирает пробелы: меняет их на пустую строку.', X.tape('s', 'Строка', v1, function (i, t) { return { k: left[i], s: t === ',' ? 'out' : '' }; }), { hl: e1 }),
      X.f('Внешний **REPLACE** меняет запятую на точку: сервер понимает только точку.', X.tape('s', 'Строка', v2, function (i, t) { return { k: left[i], s: t === '.' ? 'ok' : '' }; }), { hl: "',', '.')" }),
      X.f('**TRY_CAST** превращает чистый текст в число. Теперь можно считать.', X.big(v, 'ok', 's/' + left[0]), { hl: 'TRY_CAST', ask: X.ask('Зачем TRY_CAST, а не CAST?', ['Плохое значение даст NULL, а не ошибку', 'Он быстрее', 'Он округляет'], 'В грязных данных всегда найдётся то, что не превратить в число.') })] };
  } };

  /* ==================== МОДУЛЬ 6 ==================== */
  function utc(s) { return Date.UTC(+s.slice(0, 4), s.slice(4, 6) - 1, +s.slice(6, 8)); }
  function days(a, b) { return Math.round((utc(b) - utc(a)) / 864e5); }
  function ru(s) { return s.slice(6, 8) + '.' + s.slice(4, 6) + '.' + s.slice(0, 4); }
  L.m06l1 = { title: 'Разбираем дату на части', params: { f: P('Функция', [['YEAR', 'y'], ['MONTH', 'm'], ['DAY', 'd'], ['CAST AS DATE', 'c'], ['Квартал', 'q'], ['EOMONTH', 'e'], ['Начало месяца', 'b']]) }, build: function (X) {
    var s = '2026-10-08 14:30', d = "CAST('20261008 14:30' AS DATETIME)", f = X.p.f, C = {
      y: ['YEAR(' + d + ')', 0, 4, 'Год — первые четыре цифры.', ['2026', '26', '2026-01-01']], m: ['MONTH(' + d + ')', 5, 7, 'Месяц стоит вторым.', ['10', '8', 'октябрь']], d: ['DAY(' + d + ')', 8, 10, 'День стоит третьим.', ['8', '10', '08.10']],
      c: ['CAST(' + d + ' AS DATE)', 0, 10, 'Оставляем дату, время отбрасываем.', ['2026-10-08', '14:30', '2026']], q: ['DATEPART(quarter, ' + d + ')', 5, 7, 'Кварталы — по три месяца. Месяцы 10, 11 и 12 — четвёртый.', ['4', '3', '10']],
      e: ['EOMONTH(' + d + ')', 5, 7, 'Смотрим на месяц и ищем его последний день.', ['2026-10-31', '31', '2026-11-01']], b: ['DATEFROMPARTS(YEAR(' + d + '), MONTH(' + d + '), 1)', 0, 7, 'Берём год и месяц, а день ставим 1.', ['2026-10-01', '1', '2026-01-01']] }[f], v = X.val(C[0]);
    var whole = X.tape('s', 'DATETIME', s), fr = [X.f('Дата со временем состоит из частей: год, месяц, день, часы, минуты.', whole), X.f(C[3], X.tape('s', 'DATETIME', s, function (i) { return { s: i >= C[1] && i < C[2] ? 'ok' : 'dim' }; }), { hl: C[0] })];
    if (f === 'e' || f === 'b') fr.push(X.f('На линейке месяца переходим к ' + (f === 'e' ? 'последнему' : 'первому') + ' дню.', { type: 'axis', id: 'x', name: 'Октябрь 2026', min: 0, max: 32, ticks: [[8, '8'], [15, '15'], [22, '22']], spans: [], pts: [{ k: 'a', x: 8, t: '8 окт' }, { k: 'b', x: f === 'e' ? 31 : 1, t: f === 'e' ? 'конец' : 'начало', s: 'ok' }] }, { hl: C[0] }));
    fr.push(X.f('Ответ: **' + v + '**. ' + (/^\d+$/.test(v) ? 'Это обычное число.' : 'Это дата без времени.'), [whole, X.big(v, 'ok', 's/' + C[1])], { hl: C[0], ask: X.ask('Что получится?', C[4], C[3]) }));
    return { sql: 'SELECT ' + C[0] + ';', frames: fr, value: v };
  } };
  L.m06l2 = { title: 'Двигаем и измеряем', params: { f: P('Пример', [['+10 дней', 'a'], ['31 января + 1 месяц', 'm'], ['Дни между датами', 'd'], ['Месяцы: ловушка', 'g'], ['Возраст: ловушка', 'y']]) }, build: function (X) {
    var f = X.p.f, C = { a: ['DATEADD(day, 10,', '20261008', '20261001', '20261101'], m: ['DATEADD(month, 1,', '20260131', '20260115', '20260315'], d: ['DATEDIFF(day,', '20261008', '20261001', '20261101', '20261020'], g: ['DATEDIFF(month,', '20260131', '20260115', '20260215', '20260201'], y: ['DATEDIFF(year,', '20001220', '20001201', '20010125', '20010105'] }[f];
    var add = f === 'a' || f === 'm', e = C[0] + " '" + C[1] + "'" + (add ? '' : ", '" + C[4] + "'") + ')', v = X.val(e), end = add ? v.slice(0, 10).replace(/-/g, '') : C[4], len = days(C[2], C[3]), x0 = days(C[2], C[1]), x1 = days(C[2], end);
    var ax = function (pts, sp, tk) { return { type: 'axis', id: 'x', name: 'Линейка времени', min: 0, max: len, ticks: tk || [[1, ru(C[2])], [len - 1, ru(C[3])]], pts: pts, spans: sp || [] }; }, pa = { k: 'a', x: x0, t: ru(C[1]).slice(0, 5) }, pb = { k: 'b', x: x1, t: ru(end).slice(0, 5), s: 'ok' }, sp = function (t) { return [{ k: 's', a: x0, b: x1, t: t }]; };
    var fr = [X.f(add ? 'Ставим исходную дату на линейку времени.' : 'Две даты на линейке времени. Сколько между ними?', ax(add ? [pa] : [pa, pb]))];
    if (add) pb = Object.assign({ from: 'x/a' }, pb);
    if (f === 'a') fr.push(X.f('**DATEADD** сдвинул дату на 10 дней вправо. Минус сдвинул бы влево.', ax([pa, pb], sp('+10 дней')), { hl: 'DATEADD(day, 10,', ask: X.ask('Какая дата получится?', [ru(end), '17.10.2026', '08.11.2026'], '8 + 10 = 18.') }));
    if (f === 'm') fr.push(X.f('31 февраля не бывает. Сервер берёт **последний день** месяца — ' + ru(end) + '.', ax([pa, pb], sp('+1 месяц')), { hl: 'DATEADD(month, 1,', ask: X.ask('31 января + 1 месяц = ?', ['28.02.2026', '03.03.2026', 'Ошибка'], 'Если такого дня нет, берётся последний день месяца.') }));
    if (f === 'd') fr.push(X.f('От 8 до 20 октября — ' + v + ' дней.', ax([pa, pb], sp(v + ' дней')), { hl: 'DATEDIFF(day,' }));
    if (f === 'g' || f === 'y') {
      var m = f === 'g', tk = [[days(C[2], m ? '20260201' : '20010101') - 0.5, m ? 'граница месяца' : 'граница года']];
      fr.push(X.f('**DATEDIFF** не меряет длину. Он считает, сколько **границ** ' + (m ? 'месяца' : 'года') + ' пересекли.', ax([pa, pb], [], tk), { hl: C[0] }));
      fr.push(X.f(m ? 'Прошёл **один день**, но граница пересечена — ответ ' + v + '.' : 'Ребёнку 16 дней, а ответ — ' + v + ' год. Поэтому возраст считают иначе: проверяют, был ли уже день рождения.', ax([pa, pb], sp(m ? '1 день' : '16 дней'), tk), { hl: C[0], ask: X.ask('Что вернёт ' + (m ? 'DATEDIFF(month, …)' : 'DATEDIFF(year, …)') + '?', ['1', '0'], 'Считаются пересечённые границы, а не полные периоды.') }));
    }
    fr.push(X.f('Ответ: **' + (add ? ru(end) : v) + '**.', X.big(add ? v.slice(0, 10) : v, 'ok', 'x/b')));
    return { sql: 'SELECT ' + e + ';', frames: fr, value: v };
  } };
  L.m06l3 = { title: 'Как не потерять последний день', db: { Trans: { cols: 'TransID int, TransDate datetime, Amount int', rows: [[1, '2026-09-30 18:20', 100], [2, '2026-10-01 00:00', 200], [3, '2026-10-15 12:00', 300], [4, '2026-10-31 15:40', 400], [5, '2026-11-01 00:00', 500]] } }, params: { w: P('Условие', [['BETWEEN: ловушка', 0], ['>= и <', 1], ['BETWEEN до 1 ноября', 2]]) }, build: function (X) {
    var i = X.p.w, w = ["TransDate BETWEEN '20261001' AND '20261031'", "TransDate >= '20261001' AND TransDate < '20261101'", "TransDate BETWEEN '20261001' AND '20261101'"][i], ok = X.col('SELECT TransID FROM Trans WHERE ' + w), at = [27.8, 28, 29, 30.65, 31], tx = ['30.09', '01.10', '15.10', '31.10, 15:40', '01.11'];
    // линейка условная: середина месяца сжата, чтобы были видны часы последнего дня
    function ax(sp, m) { return { type: 'axis', id: 'x', name: 'Операции. Последний день показан крупнее', min: 0, max: 100, ticks: [[12, '01.10, 00:00'], [58, '31.10, 00:00'], [88, '01.11, 00:00']], pts: [4, 12, 34, 74, 88].map(function (x, n) { return { k: 'p' + n, x: x, t: tx[n], s: m ? (ok.indexOf(String(n + 1)) >= 0 ? 'ok' : 'out') : '' }; }), spans: sp }; }
    var sp = [{ k: 's', a: 12, b: i ? 88 : 58, t: 'период', s: 'ok' }], f = X.film({ t: 'Trans', show: ['TransDate', 'Amount'], where: w });
    f.frames = [X.f('Нужны все операции за **октябрь**. У операции есть не только дата, но и время.', ax([])), X.f(i ? 'Отрезок от начала октября до начала ноября.' : "`'20261031'` без времени — это 31 октября, **00:00**. Отрезок кончается в начале дня.", ax(sp), { hl: w }),
      X.f(['Операция 31 октября в 15:40 **потерялась**: она позже полуночи.', 'Последний день вошёл целиком, а 1 ноября — нет. **Это правильный способ.**', 'Последний день вошёл, но прихватили чужую операцию: ровно 1 ноября в 00:00.'][i], ax(sp, true), { hl: w, ask: X.ask('Попадёт ли в отчёт операция 31.10 в 15:40?', i ? ['Да', 'Нет'] : ['Нет', 'Да'], 'Дата без времени — это полночь.') })].concat(f.frames.slice(-1));
    return f;
  } };

  /* ==================== МОДУЛЬ 7 ==================== */
  L.m07l1 = { title: 'CASE идёт сверху вниз', params: { o: P('Порядок условий', [['Верный', 1], ['Перепутанный', 0], ['Без ELSE', 2]]) }, build: function (X) {
    var o = X.p.o, W = o === 0 ? [[100, 'средний'], [500, 'крупный']] : [[500, 'крупный'], [100, 'средний']], ws = W.map(function (w) { return 'WHEN Amount > ' + w[0] + " THEN N'" + w[1] + "'"; }), els = "ELSE N'мелкий'", e = 'CASE\n    ' + ws.join('\n    ') + (o === 2 ? '' : '\n    ' + els) + '\n  END';
    var rows = X.run('SELECT PayID, Amount, ' + e + ' FROM Payments').rows, b = X.src('Payments', ['PayID', 'Amount']), done = {};
    var fr = [X.f('Для каждой строки `CASE` проверяет условия **сверху вниз** и останавливается на первом верном.', b, { hl: 'CASE' })];
    function tab(hot) { return X.mark(b, function (r, i) { return { c: r.c.concat([done[i] ? rows[i][2] : '…']), s: i === hot ? 'hot' : '', hc: done[i] ? [2] : null }; }, { cols: ['PayID', 'Amount', 'Size'] }); }
    [2, 4, 6].forEach(function (i, n) {   // суммы 700, 250 и 100: по одной на каждую ветку
      var a = +rows[i][1], j = 0;
      while (j < W.length && a <= W[j][0]) { fr.push(X.f('Сумма **' + a + '**. Больше ' + W[j][0] + '? Нет, идём дальше.', tab(i), { hl: ws[j] })); j++; }
      done[i] = 1;
      fr.push(X.f(j < W.length ? 'Сумма **' + a + '**. Больше ' + W[j][0] + '? **Да** → «' + W[j][1] + '». Остальные условия не проверяются.' : o === 2 ? 'Ничего не подошло, а `ELSE` нет — получаем `NULL`.' : 'Ничего не подошло → `ELSE` → «мелкий».', tab(i), { hl: ws[j] || (o === 2 ? 'END' : els), ask: n ? null : X.ask('Какую метку получит сумма 700?', o === 0 ? ['средний', 'крупный'] : ['крупный', 'средний'], 'Срабатывает первое верное условие.') }));
    });
    rows.forEach(function (_, i) { done[i] = 1; });
    fr.push(X.f(o === 0 ? '«Крупный» не достался никому: `> 100` стоит первым и забирает всё. Ставьте самое строгое условие **первым**.' : 'Готово: у каждой строки ровно одна метка.', X.mark(tab(), null, { name: 'Результат', result: true })));
    return { sql: 'SELECT PayID, Amount,\n  ' + e + ' AS Size\nFROM Payments;', frames: fr, final: 'Payments' };
  } };
  L.m07l2 = { title: 'CASE в отчётах', db: { Moves: { cols: 'MoveID int, MoveType text, Amount int, Status text', rows: [[1, 'Приход', 500, 'Закрыт'], [2, 'Расход', 200, 'Активен'], [3, 'Приход', 300, 'Просрочен'], [4, 'Расход', 400, 'Активен'], [5, 'Приход', 100, 'Закрыт']] } }, params: { f: P('Приём', [['Знак суммы', 's'], ['Своя сортировка', 'o'], ['Флаг 1/0', 'f']]) }, build: function (X) {
    var f = X.p.f, sg = f === 's';
    if (f === 'o') return X.film({ t: 'Moves', show: ['MoveID', 'Status'], select: ['MoveID', 'Status'], order: "CASE Status WHEN N'Просрочен' THEN 1 WHEN N'Активен' THEN 2 ELSE 3 END, MoveID", say: { from: 'Хотим видеть сначала просроченные, потом активные. По алфавиту так не выйдет.', pre: false, order: '`CASE` дал каждому статусу номер, и строки встали по этим номерам.' } });
    var e = sg ? "CASE WHEN MoveType = N'Расход' THEN -Amount ELSE Amount END" : 'CASE WHEN Amount >= 300 THEN 1 ELSE 0 END', b = X.src('Moves', ['MoveType', 'Amount']), n = X.add(b, sg ? 'Со знаком' : 'Флаг', X.col('SELECT ' + e + ' FROM Moves')), v = X.val('(SELECT SUM(' + e + ') FROM Moves)');
    return { sql: 'SELECT SUM(' + e + ') AS Total\nFROM Moves;', value: v, frames: [
      X.f(sg ? 'Все суммы положительные. Если сложить как есть, расход прибавится к приходу.' : 'Нужно узнать, сколько операций от 300.', X.mark(b, null, { hot: [sg ? 0 : 1] }), { hl: 'FROM Moves' }),
      X.f(sg ? 'Расход получил минус. Теперь суммы можно складывать.' : 'Подошло — 1, не подошло — 0.', n, { hl: e }),
      X.f(sg ? 'Сумма столбца — **' + v + '**: сальдо, приход минус расход.' : 'Сумма единиц — это **количество**: ' + v + '.', [n, X.big(v, 'ok')], { hl: 'SUM', ask: X.ask('Что даст SUM по новому столбцу?', sg ? [v, '1500', '900'] : [v, '1200', '5'], 'Сложите значения нового столбца.') })] };
  } };
})(typeof window !== 'undefined' ? window : globalThis);
