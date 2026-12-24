/* Анимации модуля 26: JSON, XML, списки через запятую. Все значения на экране считает движок курса.
   Формат кадров — в начале js/app/scenekit.js. Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick;
  function q(s) { return "N'" + s.replace(/'/g, "''") + "'"; }
  // ключи одного объекта: [ключ, значение, вид]; вид: 4 — массив, 5 — объект
  function keys(X, json, path) { return X.run('SELECT [key], value, type FROM OPENJSON(' + q(json) + (path ? ', ' + q(path) : '') + ')').rows; }
  // то же, но вложенный объект раскрыт: client.name
  function flat(X, json) { return keys(X, json).reduce(function (l, r) { return l.concat(r[2] === '5' ? keys(X, r[1]).map(function (q) { return [r[0] + '.' + q[0], q[1], q[2]]; }) : [r]); }, []); }
  function chip(r) { return r[2] === '5' ? '📦 ' + r[0] : r[2] === '4' ? '📚 ' + r[0] : '🏷 ' + r[0] + ': ' + r[1]; }

  /* ---- Модуль: посылка с описью ---- */
  M.m26 = { title: 'Посылка с описью', params: { p: P('Что достаём', [['Имя клиента', '$.client.name'], ['Второй товар', '$.items[1]'], ['Все товары', '$.items'], ['Опечатка в пути', '$.Client.name']]) }, build: function (X) {
    var p = X.p.p, doc = '{"id":501,"client":{"name":"Асанов","phone":"0555 11"},"items":["чай","сахар","мука"]}', all = p === '$.items', fn = all ? 'JSON_QUERY' : 'JSON_VALUE', sql = 'SELECT ' + fn + "(@doc, '" + p + "');", ans = X.val(fn + '(' + q(doc) + ", '" + p + "')");
    var top = keys(X, doc).map(function (r) { return { k: 't' + r[0], t: chip(r), key: r[0] }; }), step = p.split(/\.|\[/)[1], hit = top.filter(function (t) { return t.key === step; })[0];
    function box(h) { return X.box('d', '📮 Посылка — документ, $', top.map(function (t) { return { k: t.k, t: t.t, s: h && t.key === h ? 'hot' : '' }; })); }
    var fr = [X.f('Документ JSON — это посылка. Внутри вещи с ярлыками и коробки, в которых лежат другие вещи.', X.zones('z', [box()]), { sql: '-- @doc\n' + doc }),
      X.f('Доллар `$` — вся посылка. **Путь** говорит, какую коробку открыть дальше: ищем `' + step + '`.', X.zones('z', [box(step)]), { hl: p })];
    if (!hit) {
      fr.push(X.f('Коробки `Client` нет: есть `client`, с маленькой буквы. Регистр в ключах важен, а сервер об ошибке **не скажет** — вернёт `NULL`.', X.zones('z', [box(), X.box('r', 'Ответ', [{ k: 'rv', t: ans, s: 'hot' }], 'out')]), { hl: p, ask: X.ask('Что вернёт запрос?', ['NULL', 'Асанов', 'Ошибку'], 'Путь не нашёлся, а мягкий режим молчит.') }));
      fr.push(X.f('Чтобы вместо тихого `NULL` получить ошибку, перед путём пишут `strict`.', X.zones('z', [box()]), { sql: "SELECT JSON_VALUE(@doc, 'strict $.Client.name');", hl: 'strict' }));
      return { sql: sql, plain: true, frames: fr };
    }
    var inner = keys(X, doc, '$.' + step), list = step === 'items', idx = list && !all ? p.replace(/\D/g, '') : 'name', inside = X.box('i', (list ? '📚 ' : '📦 ') + step, inner.map(function (r) { return { k: 'i' + r[0], t: list ? '[' + r[0] + '] ' + r[1] : chip(r), s: all || r[0] === idx ? 'hot' : '', from: 'z/' + hit.k }; }));
    fr.push(X.f(all ? 'Нужна вся коробка целиком, не открывая. Для куска документа есть **JSON_QUERY**.' : list ? 'Открыли список. Номера идут **с нуля**: `[0]` — первый товар, `[1]` — второй.' : 'Открыли коробку `client`. Внутри нужный ярлык — `name`.', X.zones('z', [box(step), inside]), { hl: p, ask: list && !all ? X.ask('Какой товар лежит под номером [1]?', ['сахар', 'чай', 'мука'], 'Счёт с нуля: чай — [0], сахар — [1].') : null }));
    fr.push(X.f(all ? 'Получили массив как есть. `JSON_VALUE` здесь вернул бы `NULL`: он достаёт только одно значение.' : 'Достали одно значение — это **JSON_VALUE**.', X.zones('z', [box(), X.box('r', 'Ответ', [{ k: 'rv', t: ans, s: 'ok', from: all ? 'z/' + hit.k : 'z/i' + idx }], 'ok')]), { hl: fn }));
    return { sql: sql, plain: true, frames: fr };
  } };

  L.m26l1 = { title: 'Документ становится таблицей', params: { v: P('Приём', [['OPENJSON … WITH', 'with'], ['Список внутри списка', 'nest'], ['Осмотреться без WITH', 'plain']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'plain') {
      var d = '{"id":501,"city":"Ош","vip":true,"items":["чай","мука"],"note":null}', s = "SELECT [key], value, type\nFROM OPENJSON(N'" + d + "');", rows = X.run(s).rows, NAMES = { 0: 'null', 1: 'текст', 2: 'число', 3: 'да/нет', 4: 'массив', 5: 'объект' };
      return { sql: s, final: 'res', frames: [X.f('Пришёл незнакомый документ. Что в нём есть?', X.zones('z', [X.box('d', 'Документ', rows.map(function (r) { return { k: r[0], t: r[0] + ': ' + r[1] }; }))]), { hl: d }),
        X.f('**OPENJSON** без `WITH` даёт строку на каждый ключ: имя, значение и номер вида.', X.res(s, { key: function (c) { return c[0]; }, from: function (c) { return 'z/' + c[0]; } }), { hl: 'OPENJSON', ask: X.ask('Сколько строк получится?', [String(rows.length), '1', '2'], 'По строке на каждый ключ верхнего уровня.') }),
        X.f('`type` подсказывает, что внутри: ' + rows.map(function (r) { return r[2] + ' — ' + NAMES[r[2]]; }).join(', ') + '. Дальше пишем `WITH` с нужными столбцами.', X.mark(X.res(s, { key: function (c) { return c[0]; } }), null, { hot: [2] }), { hl: 'type' })] };
    }
    if (v === 'nest') {
      var j = '[{"id":1,"items":["чай","мука"]},{"id":2,"items":["соль","чай"]},{"id":3,"items":[]}]', sn = "SELECT o.id, i.value AS item\nFROM OPENJSON(N'" + j + "')\n     WITH (id int, items nvarchar(max) AS JSON) o\nCROSS APPLY OPENJSON(o.items) i;", ords = X.run("SELECT id, items FROM OPENJSON(N'" + j + "') WITH (id int, items nvarchar(max) AS JSON)").rows, res = X.run(sn).rows;
      var left = X.t('o', 'Заказы', ['id', 'items'], ords.map(function (r) { return { k: r[0], c: r }; }));
      return { sql: sn, final: 'res', frames: [X.f('Первый `OPENJSON` дал строку на заказ. Список товаров остался **куском** — для этого `AS JSON`.', X.mark(left, null, { hot: [1] }), { hl: 'items nvarchar(max) AS JSON' }),
        X.f('**CROSS APPLY** берёт каждую строку слева и раскрывает её список.', X.zones('z', ords.map(function (r) { return X.box(r[0], 'Заказ ' + r[0], res.filter(function (x) { return x[0] === r[0]; }).map(function (x) { return { k: x.join('-'), t: x[1], from: 'o/' + r[0] }; }), r[1] === '[]' ? 'out' : ''); })), { hl: 'CROSS APPLY OPENJSON(o.items) i' }),
        X.f('Строка на каждый товар. Заказ 3 пустой и пропал — нужен и он, пишите `OUTER APPLY`.', X.res(sn, { key: function (c) { return c.join('-'); }, from: function (c) { return 'z/' + c.join('-'); } }), { ask: X.ask('Сколько строк будет в результате?', [String(res.length), String(ords.length), String(res.length + 1)], 'CROSS APPLY оставляет только те строки, для которых справа что-то нашлось.') })] };
    }
    var a = '[{"id":501,"client":{"name":"Асанов"},"sum":900},{"id":502,"client":{"name":"Ким"}},{"id":503,"client":{"name":"Орозова"},"sum":75.5}]', wth = "WITH (\n  ID   int           '$.id',\n  Name nvarchar(50)  '$.client.name',\n  Amount decimal(9,2) '$.sum')", sw = "SELECT ID, Name, Amount\nFROM OPENJSON(N'" + a.replace(/\},\{"id"/g, '},\n  {"id"') + "')\n" + wth + ';', el = keys(X, a);
    return { sql: sw, final: 'res', frames: [X.f('Сайт прислал массив: три заявки одним куском текста.', X.zones('z', el.map(function (e) { return X.box('e' + e[0], 'Элемент [' + e[0] + ']', flat(X, e[1]).map(function (r) { return { k: e[0] + r[0], t: r[0] + ': ' + r[1] }; })); })), { hl: 'OPENJSON' }),
      X.f('В `WITH` описываем столбцы: имя, тип и **путь** внутри элемента.', X.zones('z', el.map(function (e) { return X.box('e' + e[0], 'Элемент [' + e[0] + ']', flat(X, e[1]).map(function (r) { return { k: e[0] + r[0], t: r[0] + ': ' + r[1], s: 'hot' }; })); })), { hl: wth.slice(5) }),
      X.f('Один элемент массива — одна строка. У заявки 502 суммы не было, в столбце `NULL`.', X.res(sw, { key: function (c) { return c[0]; }, from: function (c) { return 'z/e' + (c[0] - 501); } }), { hl: 'SELECT ID, Name, Amount', ask: X.ask('Во второй заявке нет ключа sum. Что будет в столбце Amount?', ['NULL', '0', 'Ошибка, запрос остановится'], 'Ключ не нашёлся, а путь по умолчанию мягкий.') })] };
  } };

  L.m26l2 = { title: 'Строки складываются в документ', params: { v: P('Приём', [['Точка в псевдониме', 'dot'], ['Список внутри', 'nest'], ['Пустые значения', 'nul'], ['JSON_MODIFY', 'mod']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'mod') {
      var d0 = '{"sum":100,"docs":["паспорт"],"note":"срочно"}', steps = [["JSON_MODIFY(@j, '$.sum', 250)", '**JSON_MODIFY** меняет одно место. Сумма была 100, стала 250.', ['sum']], ["JSON_MODIFY(@j, 'append $.docs', N'договор')", 'Слово `append` перед путём дописывает элемент **в конец списка**.', ['docs']], ["JSON_MODIFY(@j, '$.note', NULL)", '`NULL` **удаляет** ключ целиком.', []]], cur = d0;
      var show = function (doc, hot) { return X.zones('z', [X.box('d', 'Документ @j', keys(X, doc).map(function (r) { return { k: r[0], t: r[0] + ': ' + r[1], s: hot && hot.indexOf(r[0]) >= 0 ? 'hot' : '' }; }))]); }, fr = [X.f('В столбце лежит JSON. Нужно поправить три места, не трогая остальное.', show(d0), { hl: 'UPDATE Requests' })], sql = 'UPDATE Requests\nSET @j = ' + steps.map(function (s) { return s[0]; }).join(';\nSET @j = ') + ';';
      steps.forEach(function (s, i) { cur = X.val(s[0].replace('@j', q(cur))); fr.push(X.f(s[1], show(cur, s[2]), { hl: s[0], ask: i === 2 ? X.ask('Передаём NULL. Что станет с ключом note?', ['Исчезнет', 'Останется со значением null', 'Станет пустой строкой'], 'В обычном режиме NULL означает «удалить ключ».') : null })); });
      fr.push(X.f('Сама таблица изменится, только если результат записать обратно: `UPDATE … SET Body = JSON_MODIFY(Body, …)`.', X.big(cur, 'ok')));
      return { sql: sql.replace('UPDATE Requests\nSET', '-- UPDATE Requests\nSET'), plain: true, frames: fr };
    }
    if (v === 'nul') {
      var base = "SELECT LastName AS name, Email AS email\nFROM Clients\nWHERE ClientID <= 2\nFOR JSON PATH", src = X.t('c', 'Clients', ['LastName', 'Email'], X.run('SELECT ClientID, LastName, Email FROM Clients WHERE ClientID <= 2').rows.map(function (r) { return { k: r[0], c: r.slice(1) }; })), j1 = X.run(base).rows[0][0], j2 = X.run(base + ', INCLUDE_NULL_VALUES').rows[0][0];
      var bx = function (j, first) { return X.zones('z', keys(X, j).map(function (e, i) { return X.box(String(i), 'Объект ' + (i + 1), keys(X, e[1]).map(function (r) { return { k: i + r[0], t: r[0] + ': ' + (r[2] === '0' ? 'null' : r[1]), s: r[2] === '0' ? 'hot' : '', from: first ? 'c/' + (i + 1) : null }; })); })); };
      return { sql: base + ';', plain: true, frames: [X.f('Два клиента. У Петровой почты нет.', src, { hl: 'FROM Clients' }),
        X.f('**FOR JSON** выбросил пустое значение вместе с ключом. У второго объекта `email` нет совсем.', bx(j1, true), { hl: 'FOR JSON PATH', ask: X.ask('Что будет с email у Петровой?', ['Ключа не будет', 'email: null', 'email: ""'], 'Пустые значения по умолчанию пропускаются.') }),
        X.f('**INCLUDE_NULL_VALUES** оставляет ключ со значением `null`. Приложению так проще.', bx(j2), { sql: base + ', INCLUDE_NULL_VALUES;', hl: 'INCLUDE_NULL_VALUES' })] };
    }
    if (v === 'nest') {
      var sn = "SELECT c.LastName AS name,\n  (SELECT a.Currency AS cur, a.Balance AS sum\n   FROM Accounts a\n   WHERE a.ClientID = c.ClientID\n   FOR JSON PATH) AS accounts\nFROM Clients c\nWHERE c.ClientID IN (1, 2)\nFOR JSON PATH;", C = X.t('Clients', 'Clients', ['ClientID', 'LastName'], X.run('SELECT ClientID, LastName FROM Clients WHERE ClientID IN (1, 2)').rows.map(function (r) { return { k: r[0], c: r }; })), A = X.t('Accounts', 'Accounts', ['ClientID', 'Currency', 'Balance'], X.run('SELECT AccountID, ClientID, Currency, Balance FROM Accounts WHERE ClientID IN (1, 2)').rows.map(function (r) { return { k: r[0], c: r.slice(1) }; })), out = X.run(sn).rows[0][0];
      return { sql: sn, value: out, frames: [X.f('Клиенты и их счета лежат в двух таблицах. Приложению нужен один документ.', [C, A], { links: A.rows.map(function (r) { return { a: 'Clients/' + r.c[0], b: 'Accounts/' + r.k }; }), hl: 'WHERE a.ClientID = c.ClientID' }),
        X.f('Подзапрос со своим `FOR JSON PATH` собирает счета **одного** клиента в список.', X.zones('z', C.rows.map(function (c) { return X.box(c.k, '👤 ' + c.c[1], A.rows.filter(function (a) { return a.c[0] === c.k; }).map(function (a) { return { k: 'a' + a.k, t: a.c[1] + ' ' + a.c[2], from: 'Accounts/' + a.k }; })); })), { hl: 'FOR JSON PATH) AS accounts', ask: X.ask('Сколько счетов попадёт в список Асанова?', ['2', '3', '1'], 'Подзапрос берёт только счета с его ClientID.') }),
        X.f('Внешний `FOR JSON PATH` складывает клиентов в общий массив. Вложенность готова.', X.big(out, 'ok'), { hl: 'FROM Clients c' })] };
    }
    var sd = "SELECT LastName AS name,\n  City AS [address.city],\n  Phone AS [address.phone]\nFROM Clients\nWHERE ClientID = 1\nFOR JSON PATH;", o = X.run(sd).rows[0][0], one = keys(X, o)[0][1];
    return { sql: sd, value: o, frames: [X.f('Одна строка таблицы, три столбца.', X.t('c', 'Clients', ['LastName', 'City', 'Phone'], [{ k: '1', c: X.run('SELECT LastName, City, Phone FROM Clients WHERE ClientID = 1').rows[0] }]), { hl: 'FROM Clients' }),
      X.f('Псевдоним становится ключом. **Точка** в псевдониме открывает вложенный объект: `address` — коробка, внутри `city` и `phone`.', X.zones('z', [X.box('o', 'Объект', keys(X, one).filter(function (r) { return r[2] !== '5'; }).map(function (r) { return { k: r[0], t: r[0] + ': ' + r[1], from: 'c/1' }; })), X.box('a', '📦 address', keys(X, one, '$.address').map(function (r) { return { k: r[0], t: r[0] + ': ' + r[1], s: 'hot', from: 'c/1' }; }))]), { hl: 'AS [address.city]', ask: X.ask('Где окажется город?', ['Внутри address', 'Рядом с name', 'В ключе «address.city»'], 'Точка в псевдониме задаёт вложенность.') }),
      X.f('Готовый текст. Квадратные скобки снаружи — потому что строк могло быть много.', X.big(o, 'ok'), { hl: 'FOR JSON PATH' })] };
  } };

  L.m26l3 = { title: 'Из текста — в строки', params: { v: P('Что разбираем', [['XML: .nodes()', 'xml'], ['Список через запятую', 'split'], ['XML с пространством имён', 'ns']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'split') {
      var txt = 'Ош, Бишкек, Нарын', s = "SELECT TRIM(value) AS City\nFROM STRING_SPLIT(N'" + txt + "', ',');", raw = X.run("SELECT value FROM STRING_SPLIT(N'" + txt + "', ',')").rows;
      return { sql: s, final: 'res', frames: [X.f('Города прислали одной строкой. Искать и соединять по такому тексту нельзя.', X.tape('t', 'Строка', txt.split(''), function (i, c) { return { n: '', t: c === ' ' ? '␣' : c, s: c === ',' ? 'hot' : '' }; }), { hl: "N'" + txt + "'" }),
        X.f('**STRING_SPLIT** режет по запятой. Пробел после неё остаётся в куске: `␣Бишкек`.', X.zones('z', [X.box('p', 'Куски', raw.map(function (r, i) { return { k: 'p' + i, t: r[0].replace(/ /g, '␣'), s: r[0][0] === ' ' ? 'hot' : '' }; }))]), { hl: "STRING_SPLIT(N'" + txt + "', ',')", ask: X.ask('Сколько кусков получится?', ['3', '2', '17'], 'Две запятые режут строку на три части.') }),
        X.f('**TRIM** убирает пробелы по краям. Теперь это обычный столбец — можно делать `JOIN`.', X.res(s, { key: function (c, i) { return 'p' + i; }, from: function (c, i) { return 'z/p' + i; } }), { hl: 'TRIM(value)' })] };
    }
    if (v === 'ns') {
      var doc = '<docs xmlns="urn:bank:pay"><sum>4500</sum></docs>', path = "'(/docs/sum)[1]', 'int'", plain = "SELECT @x.value(" + path + ');', cast = "CAST(N'" + doc + "' AS xml).value(" + path + ')', no = X.val(cast), yes = X.run("WITH XMLNAMESPACES (DEFAULT 'urn:bank:pay') SELECT " + cast).rows[0][0], full = "WITH XMLNAMESPACES (DEFAULT 'urn:bank:pay')\n" + plain;
      var z = function (h, a) { return X.zones('z', [X.box('d', 'Документ @x', [{ k: 'ns', t: 'xmlns = urn:bank:pay', s: h ? 'hot' : '' }, { k: 'r', t: '📦 docs' }, { k: 's', t: '🏷 sum: 4500', s: a === yes ? 'ok' : '' }])].concat(a ? [X.box('a', 'Ответ', [{ k: 'av', t: a, s: a === 'NULL' ? 'hot' : 'ok' }], a === 'NULL' ? 'out' : 'ok')] : [])); };
      return { sql: '-- @x\n' + doc + '\n\n' + plain, plain: true, frames: [X.f('Документ из банка. Путь к сумме написан верно.', z(), { hl: plain }),
        X.f('А ответ пустой. Из-за `xmlns` элемент зовётся не просто `sum`, а «sum из urn:bank:pay».', z(1, no), { hl: 'xmlns="urn:bank:pay"', ask: X.ask('Что вернёт запрос?', ['NULL', '4500', 'Ошибку'], 'Имя с пространством имён и имя без него — разные имена.') }),
        X.f('Называем пространство имён перед запросом — и тот же путь находит сумму.', z(0, yes), { sql: full, hl: "WITH XMLNAMESPACES (DEFAULT 'urn:bank:pay')" })] };
    }
    var x = '<registry><pay id="701"><client>Асанов</client><sum>4500</sum></pay><pay id="702"><client>Ким</client><sum>120</sum></pay></registry>', from = "FROM (SELECT CAST(N'" + x + "' AS xml) AS x) d\nCROSS APPLY d.x.nodes('/registry/pay') AS p(n)", sel = "SELECT p.n.value('@id', 'int') AS ID,\n       p.n.value('(client)[1]', 'nvarchar(50)') AS Client,\n       p.n.value('(sum)[1]', 'int') AS Amount\n", sx = sel + from + ';', rows = X.run(sx).rows;
    var disp = sel + "FROM @x.nodes('/registry/pay') AS p(n);", bx = function (hot) { return X.zones('z', rows.map(function (r) { return X.box('b' + r[0], '<pay>', [['@id', r[0]], ['client', r[1]], ['sum', r[2]]].map(function (c) { return { k: r[0] + c[0], t: c[0] + ': ' + c[1], s: hot === c[0] ? 'hot' : '' }; })); })); };
    return { sql: disp, plain: true, frames: [X.f('Реестр в XML: внутри `<registry>` лежат элементы `<pay>`.', X.zones('z', [X.box('d', '<registry>', rows.map(function (r) { return { k: 'p' + r[0], t: '<pay id="' + r[0] + '">…</pay>' }; }))]), { hl: '@x' }),
      X.f('**.nodes()** находит каждый `<pay>` и делает из него строку.', X.zones('z', rows.map(function (r) { return { k: 'b' + r[0], t: 'строка: <pay>', items: [['@id', r[0]], ['client', r[1]], ['sum', r[2]]].map(function (c) { return { k: r[0] + c[0], t: c[0] + ': ' + c[1], from: 'z/p' + r[0] }; }) }; })), { hl: ".nodes('/registry/pay')", ask: X.ask('Сколько строк даст .nodes(\'/registry/pay\')?', ['2', '1', '6'], 'По строке на каждый найденный элемент pay.') }),
      X.f('**.value()** достаёт из строки одно значение: атрибут — с `@`, элемент — по имени и с `[1]`.', bx('@id'), { hl: "p.n.value('@id', 'int') AS ID" }),
      X.f('Готова обычная таблица: её можно вставить, соединить, просуммировать.', X.t('res', 'Результат', ['ID', 'Client', 'Amount'], rows.map(function (r) { return { k: r[0], c: r, from: 'z/b' + r[0] }; }), { result: true }))] };
  } };
})(typeof window !== 'undefined' ? window : globalThis);
