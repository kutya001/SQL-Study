/* Анимации модуля 29: вход и пользователь, права, строки и маски, шифрование и инъекция.
   Кого пустить и что показать, решает движок: X.work() создаёт входы, роли и политики на учебном сервере сцены.
   Формат кадров — в начале js/app/scenekit.js. Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick, PW = "WITH PASSWORD = N'Tulpan-7-Ozero'";
  function done(sql, frames) { return { sql: sql, plain: true, frames: frames }; }
  function must(r) { if (r.err) throw new Error(r.text); return r; }
  // Выполнить запрос от чужого имени и вернуться к себе; ответ — как у W.run
  function as(W, kind, who, sql) { must(W.run('EXECUTE AS ' + kind + " = '" + who + "'")); var r = W.run(sql); must(W.run('REVERT; USE Demo;')); return r; }
  function tab(X, id, name, r, key, f, o) { return X.t(id, name, r.cols, r.rows.map(function (c) { return Object.assign({ k: String(key(c)), c: c }, f ? f(c) : {}); }), o); }

  /* ==================== Модуль: проходная ==================== */
  M.m29 = { title: 'Проходная банка', params: { v: P('Что смотрим', [['Пропуск и ключ', 'door'], ['Зачем роли', 'role'], ['Минимум прав', 'least']]) }, build: function (X) {
    var v = X.p.v, W = X.work();
    if (v === 'door') {
      must(W.run('CREATE LOGIN aida ' + PW + '; CREATE USER aida FOR LOGIN aida; CREATE LOGIN bakyt ' + PW + ';')); must(W.run('USE master'));
      function enter(n) { must(W.run("EXECUTE AS LOGIN = '" + n + "'")); var r = W.run('USE Demo;'); must(W.run('REVERT; USE master;')); return r.err ? r.err.number : 0; }
      var e = { aida: enter('aida'), bakyt: enter('bakyt') };
      return done('CREATE LOGIN aida …;\nCREATE USER aida FOR LOGIN aida;\n\nCREATE LOGIN bakyt …;', X.walk([['s', 'Улица'], ['h', 'Здание — сервер'], ['o', 'Офис — база Bank', 'ok'], ['n', 'Не пустили', 'out']], X.items([['👩 Аида', 'aida'], ['👨 Бакыт', 'bakyt'], ['🕶️ Незнакомец', 'x'], ['👮 Администратор', 'adm']]), function (i) {
        if (i.v === 'aida') return ['o', '**Аида**: есть и пропуск (`LOGIN`), и ключ от офиса (`USER`). Она внутри.', 'CREATE USER aida FOR LOGIN aida'];
        if (i.v === 'bakyt') return ['h', '**Бакыт**: пропуск есть, в здание вошёл. Ключа от офиса ему не сделали: ошибка ' + e.bakyt + '.', 'CREATE LOGIN bakyt …'];
        if (i.v === 'x') return ['n', '**Незнакомец**: пропуска нет, охрана разворачивает его на входе. Ошибка 18456 — вход не выполнен.'];
        return ['o', '**Администратор** (роль `sysadmin`) проходит всюду: в каждой базе он — владелец, `dbo`.'];
      }, { start: 'На входе в здание проверяют **пропуск**, у офиса — **ключ**. Это две разные проверки.', askAt: 1, ask: X.ask('У Бакыта есть только имя входа. Куда он попадёт?', ['На сервер, но не в базу', 'Сразу в базу', 'Никуда'], 'LOGIN пускает на сервер, а в базу — USER.'), end: 'Не пускает в базу — проверьте, что сделаны оба шага: `CREATE LOGIN` на сервере и `CREATE USER` в базе.' }));
    }
    if (v === 'role') {
      var ppl = [{ k: 'a', t: '👩 Аида' }, { k: 'b', t: '👨 Бакыт' }, { k: 'c', t: '👩 Нургуль' }], r1 = ['📖 Clients', '📖 Transactions', '✍️ Transactions'].map(function (t, i) { return { k: 'r' + i, t: t }; });
      return done('CREATE ROLE Cashiers;\nGRANT SELECT ON dbo.Clients TO Cashiers;\nGRANT SELECT, INSERT ON dbo.Transactions TO Cashiers;\nALTER ROLE Cashiers ADD MEMBER aida;', [X.f('Три кассира, каждому нужны три права. Если выдавать лично, получится девять записей. А через месяц придёт четвёртый.', X.zones('z', [X.box('p', 'Люди', ppl), X.box('r', 'Права', r1)])),
        X.f('Права кладём в **роль** — один раз.', X.zones('z', [X.box('p', 'Люди', ppl), X.box('role', 'Роль Cashiers', r1, 'hot')]), { hl: 'GRANT SELECT, INSERT ON dbo.Transactions TO Cashiers;' }),
        X.f('Людей включаем в роль, и права достаются им сразу все.', X.zones('z', [X.box('role', 'Роль Cashiers', r1.concat(ppl.map(function (x) { return { k: x.k, t: x.t, s: 'ok' }; })), 'ok')]), { hl: 'ALTER ROLE Cashiers ADD MEMBER aida;', ask: X.ask('Пришёл четвёртый кассир. Сколько команд понадобится?', ['Одна: ADD MEMBER', 'Три: по одной на право', 'Нужно создать новую роль'], 'Права уже лежат в роли.') }),
        X.f('Нургуль перешла в бухгалтерию. Вынули её из роли — и права кассира исчезли. Искать и забирать по одному не нужно.', X.zones('z', [X.box('role', 'Роль Cashiers', r1.concat(ppl.slice(0, 2)), 'ok'), X.box('o', 'Ушла из роли', [ppl[2]])]))]);
    }
    must(W.run("CREATE USER app WITHOUT LOGIN; CREATE USER big WITHOUT LOGIN; GRANT SELECT ON Clients TO app; GRANT SELECT, INSERT ON Payments TO app; ALTER ROLE db_owner ADD MEMBER big;"));
    var all = W.run('SELECT name FROM sys.tables ORDER BY name').rows.map(function (r) { return r[0]; }), few = as(W, 'USER', 'app', 'SELECT name FROM sys.tables ORDER BY name').rows.map(function (r) { return r[0]; }), many = as(W, 'USER', 'big', 'SELECT name FROM sys.tables ORDER BY name').rows.map(function (r) { return r[0]; });
    function safe(open, s, thief) { return X.zones('z', [X.box('t', thief ? '🕶️ Таблицы базы у вора' : 'Таблицы базы', all.map(function (n) { return { k: n, t: (open.indexOf(n) >= 0 ? '🔓 ' : '🔒 ') + n, s: open.indexOf(n) >= 0 ? s : 'dim' }; }), thief ? 'out' : '')]); }
    return done('ALTER ROLE db_owner ADD MEMBER app_kassa;\n-- или\nGRANT SELECT ON dbo.Clients TO app_kassa;\nGRANT SELECT, INSERT ON dbo.Payments TO app_kassa;', [X.f('Программе касс нужны клиенты и платежи. Подрядчик просит `db_owner`: «так проще».', safe([], '')),
      X.f('Дали `db_owner`. Касса работает. Открыто при этом всё: и оклады, и счета, и право удалить базу.', safe(many, 'hot'), { hl: 'ALTER ROLE db_owner ADD MEMBER app_kassa;' }),
      X.f('Пароль программы украли. Теперь у вора те же права, что были у неё.', safe(many, 'hot', true), { ask: X.ask('Что сможет вор?', ['Всё, что могла программа', 'Только читать клиентов', 'Ничего без администратора'], 'Сервер не отличает программу от того, кто вошёл под её именем.') }),
      X.f('С узкими правами вор увидит две таблицы из ' + all.length + '. Неприятно, но это не вся база.', safe(few, 'hot', true), { hl: 'GRANT SELECT ON dbo.Clients TO app_kassa;\nGRANT SELECT, INSERT ON dbo.Payments TO app_kassa;' })]);
  } };

  /* ==================== Урок 1: вход, пользователь, SID ==================== */
  L.m29l1 = { title: 'Две записи и один номер', params: { v: P('Случай', [['Всё настроено', 'ok'], ['Забыли CREATE USER', 'nouser'], ['Нет прав', 'norole'], ['Базу перенесли', 'orphan']]) }, build: function (X) {
    var v = X.p.v, W = X.work(), LG = 'CREATE LOGIN aida ' + PW + ';', US = 'CREATE USER aida FOR LOGIN aida;', RL = 'ALTER ROLE db_datareader ADD MEMBER aida;', FIX = 'ALTER USER aida WITH LOGIN = aida;';
    function logins(f) { var r = W.run("SELECT name, sid FROM sys.sql_logins WHERE name = 'aida'"); return tab(X, 'l', 'master: входы', { cols: ['name', 'sid'], rows: r.rows.map(function (c) { return [c[0], c[1].slice(2, 6)]; }) }, function (c) { return c[0]; }, f); }
    function users(f) { var r = W.run("SELECT name, sid FROM sys.database_principals WHERE name = 'aida'"); return tab(X, 'u', 'Bank: люди', { cols: ['name', 'sid'], rows: r.rows.map(function (c) { return [c[0], c[1].slice(2, 6)]; }) }, function (c) { return c[0]; }, f); }
    var ln = [{ a: 'l/aida', b: 'u/aida' }], ok = function () { return { s: 'ok' }; }, hot = function () { return { s: 'hot' }; };
    function read() { must(W.run('USE master')); must(W.run("EXECUTE AS LOGIN = 'aida'")); var r = W.run('USE Demo; SELECT COUNT(*) FROM Clients;'); must(W.run('REVERT; USE Demo;')); return r; }
    var fr = [X.f('Сначала имя входа. Сервер выдаёт ему длинный номер — **SID** (на рисунке — первые знаки). По нему, а не по имени, он узнаёт людей.', (must(W.run(LG)), [logins(hot)]), { hl: LG })], r;
    if (v === 'nouser') {
      r = read();
      fr.push(X.f('Аида входит на сервер и открывает базу. Сервер ищет в базе пользователя с таким же SID.', [logins(hot), users()]));
      fr.push(X.f('Список пуст: пользователя не создали. Ошибка ' + r.err.number + '. Пароль тут ни при чём.', [logins(), users(), X.big('Ошибка ' + r.err.number, 'out')], { ask: X.ask('Что ответит сервер?', ['Не пустит в базу', 'Создаст пользователя сам', 'Попросит другой пароль'], 'Без записи в базе сервер не знает, что Аиде здесь можно.') }));
      must(W.run(US)); fr.push(X.f('Одна команда в нужной базе — и пара сложилась.', [logins(ok), users(ok)], { hl: US, links: ln })); return done(LG + '\n\n' + US, fr);
    }
    must(W.run(US)); fr.push(X.f('Потом пользователь в базе. Он запоминает тот же SID: так две записи связаны.', [logins(ok), users(ok)], { hl: US, links: ln }));
    if (v === 'norole') {
      r = read(); fr.push(X.f('В базу Аида вошла. Просит список клиентов — ошибка ' + r.err.number + ': войти не значит получить права.', [logins(), users(), X.big('Ошибка ' + r.err.number + ': нет права SELECT', 'out')], { ask: X.ask('Увидит ли Аида клиентов?', ['Нет: прав ей не давали', 'Да: она же вошла'], 'Новый пользователь не может читать ни одной таблицы.') }));
      must(W.run(RL)); r = must(read()); fr.push(X.f('Включили в роль, и тот же запрос вернул клиентов: ' + r.rows[0][0] + '.', [logins(ok), users(ok), X.big('Клиентов: ' + r.rows[0][0], 'ok')], { hl: RL, links: ln })); return done(LG + '\n' + US + '\n\n' + RL, fr);
    }
    must(W.run(RL));
    if (v === 'ok') { r = must(read()); fr.push(X.f('Роль даёт право читать. Аида видит клиентов: ' + r.rows[0][0] + '. Вход, пользователь, права — три звена на месте.', [logins(ok), users(ok), X.big('Клиентов: ' + r.rows[0][0], 'ok')], { hl: RL, links: ln, ask: X.ask('Чего не хватит, если убрать последнюю команду?', ['Прав на таблицы', 'Имени входа', 'Пароля'], 'Войти получится, а прочитать — нет.') })); return done(LG + '\n' + US + '\n' + RL, fr); }
    must(W.run('DROP LOGIN aida')); must(W.run('CREATE LOGIN aida ' + PW)); r = read();
    fr.push(X.f('Базу восстановили на **новом** сервере и создали там вход с тем же именем. Имена совпали, а номера — нет.', [logins(hot), users(hot)], { ask: X.ask('Пустит ли сервер Аиду в базу?', ['Нет: SID другой', 'Да: имя то же'], 'Новому имени входа сервер выдал новый SID.') }));
    fr.push(X.f('Пользователь **потерялся**: ошибка ' + r.err.number + '. Удалять его не нужно, иначе пропадут роли и права.', [logins(), users(function () { return { s: 'out' }; }), X.big('Ошибка ' + r.err.number, 'out')]));
    must(W.run(FIX)); must(read()); fr.push(X.f('Команда переписала SID у пользователя. Аида снова входит, права на месте.', [logins(ok), users(ok)], { hl: FIX, links: ln }));
    return done(LG + '\n' + US + '\n\n-- после переезда базы\n' + FIX, fr);
  } };

  /* ==================== Урок 2: как складываются права ==================== */
  L.m29l2 = { title: 'Охранник читает список', params: { v: P('Записи', [['Есть GRANT', 'grant'], ['GRANT и DENY', 'deny'], ['После REVOKE', 'revoke'], ['Записей нет', 'none']]) }, build: function (X) {
    var v = X.p.v, W = X.work(), G1 = 'GRANT SELECT ON dbo.Staff TO Analysts;', D1 = 'DENY SELECT ON dbo.Staff TO Interns;', R1 = 'REVOKE SELECT ON dbo.Staff FROM Interns;', G2 = 'GRANT SELECT ON dbo.Staff TO timur;';
    must(W.run('CREATE ROLE Analysts; CREATE ROLE Interns; CREATE USER timur WITHOUT LOGIN; ALTER ROLE Analysts ADD MEMBER timur; ALTER ROLE Interns ADD MEMBER timur;'));
    function list(f) { var r = W.run("SELECT pr.name AS Кому, p.state_desc AS Запись, p.permission_name AS Право FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id WHERE p.major_id = OBJECT_ID('dbo.Staff') ORDER BY pr.name"); return tab(X, 'p', 'Список: таблица Staff', r, function (c) { return c[0]; }, f); }
    var who = X.zones('w', [X.box('t', '👤 Тимур', [{ k: 'a', t: 'роль Analysts' }, { k: 'i', t: 'роль Interns' }])]), mark = function (c) { return { s: c[1] === 'DENY' ? 'hot' : 'ok' }; };
    function verdict() { var r = as(W, 'USER', 'timur', 'SELECT COUNT(*) FROM dbo.Staff'); return r.err ? X.big('Нельзя: ошибка ' + r.err.number, 'out') : X.big('Можно: строк ' + r.rows[0][0], 'ok'); }
    var ask = 'Откроется ли Тимуру таблица Staff?', first = X.f('Тимур открывает таблицу `Staff`. Охранник собирает записи о нём самом **и обо всех его ролях**.', [who, (v !== 'none' && must(W.run(G1)), v === 'grant' && must(W.run(G2)), (v === 'deny' || v === 'revoke') && must(W.run(D1 + G2)), list())]);
    if (v === 'none') return done('SELECT * FROM dbo.Staff;', [first, X.f('Ни одной записи. Никто не запрещал, но никто и не разрешал. Для сервера это значит **нельзя**.', [who, list(), verdict()], { ask: X.ask(ask, ['Нет', 'Да'], 'Без разрешения доступа нет.') }),
      X.f('Поэтому запрещать всё подряд не нужно: достаточно не выдавать лишнего.', [who, X.big('Нет записи — нет доступа', 'hot')])]);
    if (v === 'grant') return done(G1 + '\n' + G2, [first, X.f('Обе записи — разрешения. Хватило бы и одной.', [who, list(mark), verdict()], { hl: G1, ask: X.ask(ask, ['Да', 'Нет'], 'Есть GRANT, запретов нет.') }),
      X.f('Личная запись здесь лишняя: перейдёт Тимур в другой отдел — роль у него заберут, а про неё забудут.', [who, list(function (c) { return c[0] === 'timur' ? { s: 'hot' } : {}; })], { hl: G2 })]);
    var fr = [first, X.f('Два разрешения против одного запрета. Счёт не важен: **любой DENY побеждает**.', [who, list(mark), verdict()], { hl: D1, ask: X.ask(ask, ['Нет', 'Да: разрешений больше'], 'Запрет сильнее, откуда бы он ни пришёл.') })];
    if (v === 'deny') { fr.push(X.f('Ещё одно личное разрешение тоже не поможет. Нужно убрать запрет или вывести Тимура из роли `Interns`.', [who, list(function (c) { return c[1] === 'DENY' ? { s: 'hot' } : { s: 'dim' }; })])); return done(G1 + '\n' + G2 + '\n' + D1, fr); }
    must(W.run(R1)); fr.push(X.f('**REVOKE** стёр строку с запретом. Остались разрешения.', [who, list(mark)], { hl: R1 }));
    fr.push(X.f('Та же таблица, тот же Тимур — теперь можно.', [who, list(mark), verdict()], { hl: R1, ask: X.ask(ask, ['Да', 'Нет: REVOKE — это тоже запрет'], 'REVOKE ничего не запрещает, он только убирает запись.') }));
    return done(G1 + '\n' + G2 + '\n' + D1 + '\n\n' + R1, fr);
  } };

  /* ==================== Урок 3: окно, строки, маски ==================== */
  L.m29l3 = { title: 'Один запрос — разные ответы', params: { v: P('Средство', [['Политика на строки', 'rls'], ['Маска', 'mask'], ['Подбор под маской', 'guess'], ['Процедура', 'proc']]) }, build: function (X) {
    var v = X.p.v, W = X.work(), Q = 'SELECT LastName, City, Phone\nFROM Clients;', src = X.src('Clients', ['LastName', 'City', 'Phone']);
    must(W.run('CREATE USER op_osh WITHOUT LOGIN;'));
    function seen(r, f) { return X.t('res', 'Видит оператор', r.cols.slice(1), r.rows.map(function (c) { return Object.assign({ k: c[0], c: c.slice(1), from: 'Clients/' + c[0] }, f ? f(c) : {}); }), { result: true }); }
    if (v === 'rls') {
      must(W.run('GRANT SELECT ON dbo.Clients TO op_osh;'));
      must(W.run("CREATE FUNCTION dbo.fn_City (@City nvarchar(50)) RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS ok WHERE USER_NAME() = N'dbo' OR @City = N'Ош';")); must(W.run('CREATE SECURITY POLICY dbo.P ADD FILTER PREDICATE dbo.fn_City(City) ON dbo.Clients WITH (STATE = ON);'));
      var r1 = must(as(W, 'USER', 'op_osh', 'SELECT ClientID, LastName, City, Phone FROM Clients')), keep = r1.rows.map(function (c) { return c[0]; }), adm = must(W.run('SELECT COUNT(*) FROM Clients')).rows[0][0], pol = 'CREATE SECURITY POLICY sec.ClientsPolicy\n  ADD FILTER PREDICATE sec.fn_City(City) ON dbo.Clients\n  WITH (STATE = ON);';
      return done(pol + '\n\n' + Q, [X.f('Оператор Ошского филиала открывает таблицу клиентов. Без политики видны все города.', src, { hl: Q }),
        X.f('**Политика** приложила к каждой строке условие «город — Ош». Сервер проверяет его сам, в запросе его нет.', X.mark(src, function (r) { return { s: keep.indexOf(r.k) >= 0 ? 'ok' : 'out' }; }, { hot: [1] }), { hl: 'ADD FILTER PREDICATE sec.fn_City(City) ON dbo.Clients', ask: { pick: 'Нажмите на строки, которые увидит оператор Оша' } }),
        X.f('Ответ пришёл без ошибки, просто короче. Программа не узнает, что ей показали не всё.', seen(r1), { hl: Q }),
        X.f('Администратор тем же запросом получил строк: ' + adm + '. Но только потому, что в функции разрешено владельцу `dbo`.', X.mark(src, function () { return { s: 'ok' }; }), { hl: Q, ask: X.ask('Что увидел бы администратор без этого разрешения?', ['Пустую таблицу', 'Все строки', 'Ошибку 229'], 'Фильтр действует на всех, даже на владельца базы.') })]);
    }
    if (v === 'proc') {
      must(W.run('CREATE PROCEDURE dbo.GetClient @ID int AS SELECT LastName, City FROM dbo.Clients WHERE ClientID = @ID;')); must(W.run('GRANT EXECUTE ON dbo.GetClient TO op_osh;'));
      var e = as(W, 'USER', 'op_osh', 'SELECT * FROM Clients'), card = must(as(W, 'USER', 'op_osh', 'EXEC dbo.GetClient @ID = 2')), dim = X.mark(src, function () { return { s: 'dim' }; });
      return done('GRANT EXECUTE ON dbo.GetClient TO op_osh;\n\nSELECT * FROM Clients;\nEXEC dbo.GetClient @ID = 2;', [X.f('Таблица — хранилище. Прав на неё у оператора нет, есть только право вызвать процедуру.', dim, { hl: 'GRANT EXECUTE ON dbo.GetClient TO op_osh;' }),
        X.f('Пробует зайти в хранилище сам — ошибка ' + e.err.number + '.', [dim, X.big('Ошибка ' + e.err.number + ': нет права SELECT', 'out')], { hl: 'SELECT * FROM Clients;' }),
        X.f('Просит через окно. Процедура сходила в таблицу и вынесла одну строку. Телефон она не показывает.', [X.mark(src, function (r) { return { s: r.k === '2' ? 'ok' : 'dim' }; }), X.t('res', 'Вынесли из окна', card.cols, card.rows.map(function (c) { return { k: '2', c: c, s: 'ok', from: 'Clients/2' }; }), { result: true })], { hl: 'EXEC dbo.GetClient @ID = 2;', ask: X.ask('Почему процедура смогла прочитать таблицу?', ['У неё и у таблицы один владелец', 'Процедурам можно всё', 'Оператор — администратор'], 'Это цепочка владения: владелец сам выставил таблицу за окно.') })]);
    }
    must(W.run('GRANT SELECT ON dbo.Clients TO op_osh; GRANT SELECT ON dbo.Staff TO op_osh;'));
    if (v === 'mask') {
      var MK = "ALTER TABLE Clients ALTER COLUMN Phone\n  ADD MASKED WITH (FUNCTION = 'partial(2,\"***\",2)');"; must(W.run(MK));
      var r2 = must(as(W, 'USER', 'op_osh', 'SELECT ClientID, LastName, City, Phone FROM Clients'));
      return done(MK + '\n\n' + Q, [X.f('В таблице лежат настоящие телефоны. Оператору нужны последние цифры — сверить с клиентом.', X.mark(src, null, { hot: [2] }), { hl: Q }),
        X.f('Маску вешают на столбец. Данные в таблице **не меняются**.', X.mark(src, null, { hot: [2] }), { hl: "ADD MASKED WITH (FUNCTION = 'partial(2,\"***\",2)')" }),
        X.f('Оператор получил две первые и две последние цифры. Пустой телефон так и остался `NULL`.', seen(r2, function (c) { return c[3] === 'NULL' ? {} : { hc: [2], s: 'ok' }; }), { hl: Q, ask: X.ask('Что теперь хранится в таблице?', ['Настоящие номера', 'Номера со звёздочками', 'Зашифрованные номера'], 'Маска работает только при показе ответа.') }),
        X.f('Администратор и те, кому дали право `UNMASK`, видят номера целиком.', src, { sql: 'GRANT UNMASK TO Compliance;\n\n' + Q, hl: 'GRANT UNMASK TO Compliance;' })]);
    }
    var MS = "ALTER TABLE Staff ALTER COLUMN Salary\n  ADD MASKED WITH (FUNCTION = 'default()');", q3 = 'SELECT FullName, Salary\nFROM Staff\nWHERE Salary BETWEEN 85 AND 95;'; must(W.run(MS));
    var all = must(as(W, 'USER', 'op_osh', 'SELECT EmployeeID, FullName, Salary FROM Staff')), got = must(as(W, 'USER', 'op_osh', 'SELECT EmployeeID, FullName, Salary FROM Staff WHERE Salary BETWEEN 85 AND 95')), id = function (r) { return r.rows.map(function (c) { return c[0]; }); }, st = X.t('s', 'Что видит стажёр', all.cols.slice(1), all.rows.map(function (c) { return { k: c[0], c: c.slice(1) }; }));
    return done(MS + '\n\n' + q3, [X.f('Оклады закрыты полной маской: стажёр видит нули.', X.mark(st, null, { hot: [1] }), { hl: "'default()'" }),
      X.f('Он пишет условие: оклад от 85 до 95. Сервер сравнивает **настоящие** числа, а не нули.', X.mark(st, function (r) { return { s: id(got).indexOf(r.k) >= 0 ? 'ok' : 'out' }; }), { hl: 'WHERE Salary BETWEEN 85 AND 95', ask: X.ask('Сколько строк вернёт запрос?', [String(got.rows.length), '0: там же нули', String(all.rows.length)], 'Условие проверяется до того, как маска закроет ответ.') }),
      X.f('Теперь стажёр знает, что у Айгуль около 90. Сузит границы ещё два раза — узнает точно.', X.t('s', 'Ответ', got.cols.slice(1), got.rows.map(function (c) { return { k: c[0], c: c.slice(1), s: 'hot' }; }), { result: true }), { hl: 'FROM Staff\nWHERE Salary BETWEEN 85 AND 95' }),
      X.f('От подбора спасает не маска, а отсутствие права: без `SELECT` на столбец условие тоже не выполнится.', X.big('DENY SELECT ON Staff (Salary)', 'ok'), { sql: 'DENY SELECT ON dbo.Staff (Salary) TO intern;', hl: 'DENY SELECT ON dbo.Staff (Salary)' })]);
  } };

  /* ==================== Урок 4: ключи и инъекция ==================== */
  L.m29l4 = { title: 'Замки и отмычки', params: { v: P('Случай', [['TDE: матрёшка ключей', 'tde'], ['Украли копию базы', 'thief'], ['Инъекция', 'inj'], ['Параметр', 'par']]) }, build: function (X) {
    var v = X.p.v, W = X.work();
    if (v === 'inj' || v === 'par') {
      var input = "x' UNION ALL SELECT FullName, Salary FROM Staff --", bad = "DECLARE @City nvarchar(100) = N'" + input.replace(/'/g, "''") + "'; DECLARE @s nvarchar(max) = N'SELECT LastName, City FROM Clients WHERE City = N''' + @City + N''''; EXEC (@s);", good = "DECLARE @City nvarchar(100) = N'" + input.replace(/'/g, "''") + "'; SELECT LastName, City FROM Clients WHERE City = @City;", r = must(W.run(v === 'inj' ? bad : good)), norm = must(W.run("SELECT LastName, City FROM Clients WHERE City = N'Ош'"));
      var field = function (t, s) { return X.zones('f', [X.box('i', '⌨️ Поле «Город»', [{ k: 't', t: t, s: s }])]); }, show = function (q, s) { return X.t('res', 'На экране', ['LastName', 'City'], q.rows.map(function (c, i) { return { k: 'r' + i, c: c, s: s }; }), { result: true }); };
      if (v === 'inj') return done("SELECT LastName, City FROM Clients\nWHERE City = N'x' UNION ALL\nSELECT FullName, Salary FROM Staff --'", [X.f('Программа берёт текст из поля и **вклеивает** его в запрос между кавычками. Ввели «Ош» — получили клиентов Оша.', [field('Ош', 'ok'), show(norm)], { sql: "SELECT LastName, City FROM Clients\nWHERE City = N'Ош'", hl: "N'Ош'" }),
        X.f('Кто-то ввёл вместо города кусок SQL. Первая же кавычка в нём **закрыла** строку, а дальше пошла чужая команда.', field(input, 'hot'), { hl: 'UNION ALL\nSELECT FullName, Salary FROM Staff' }),
        X.f('Сервер честно выполнил запрос. На экране поиска клиентов — фамилии сотрудников и оклады.', [field(input, 'hot'), show(r, 'hot')], { hl: 'SELECT FullName, Salary FROM Staff', ask: X.ask('Что покажет экран?', ['Оклады сотрудников', 'Сообщение об ошибке', 'Клиентов из города «x»'], 'Текст пользователя стал частью команды.') }),
        X.f('Вторая линия обороны — права. Если программе не дали `SELECT` на `Staff`, вместо окладов придёт ошибка 229.', X.big('Нет права — нет утечки', 'ok'))]);
      return done('SELECT LastName, City FROM Clients\nWHERE City = @City;', [X.f('Правильная программа отдаёт значение **отдельно** от запроса. В тексте запроса на его месте параметр.', field('Ош', 'ok'), { hl: '@City' }),
        X.f('Ввели тот же кусок SQL. Для сервера это просто строка символов — очень странное название города.', field(input, 'hot'), { hl: 'WHERE City = @City' }),
        X.f('Такого города нет, строк нет. Команда не изменилась: параметр не может стать её частью.', [field(input, 'dim'), show(r)], { hl: '@City', ask: X.ask('Сколько строк вернёт запрос?', [String(r.rows.length), '6', '12'], 'Сервер ищет город с таким именем и не находит.') })]);
    }
    must(W.run('USE master; CREATE MASTER KEY ENCRYPTION BY PASSWORD = N\'Gory-2026-Sneg!\'; CREATE CERTIFICATE BankTde WITH SUBJECT = N\'TDE\';')); must(W.run('USE Demo; CREATE DATABASE ENCRYPTION KEY WITH ALGORITHM = AES_256 ENCRYPTION BY SERVER CERTIFICATE BankTde; ALTER DATABASE Demo SET ENCRYPTION ON;'));
    var state = must(W.run("SELECT encryption_state_desc FROM sys.dm_database_encryption_keys WHERE DB_NAME(database_id) = 'Demo'")).rows[0][0], S = ['CREATE MASTER KEY ENCRYPTION BY PASSWORD = …;', 'CREATE CERTIFICATE BankTde …;', 'CREATE DATABASE ENCRYPTION KEY …;', 'ALTER DATABASE Bank SET ENCRYPTION ON;'], sql = S.join('\n');
    var parts = [['mk', '🗝️ Главный ключ', 'master'], ['ct', '📜 Сертификат BankTde', 'master'], ['dk', '🔑 Ключ шифрования базы', 'Bank'], ['db', '🔒 Bank.mdf, .ldf, копии', 'Bank']];
    function chain(n, s) { return X.zones('z', [X.box('m', 'База master', parts.slice(0, Math.min(n, 2)).map(function (p, i) { return { k: p[0], t: p[1], s: i === n - 1 ? 'hot' : '' }; })), X.box('b', 'База Bank', parts.slice(2, Math.max(n, 2)).map(function (p, i) { return { k: p[0], t: p[1], s: i + 2 === n - 1 ? s || 'hot' : '' }; }))]); }
    if (v === 'tde') return done(sql, [X.f('Файлы закроет один ключ. Но сам ключ тоже нужно запереть — иначе вор унесёт его вместе с файлами.', chain(0)), X.f('**Главный ключ** в `master` заперт паролем и ключом самого сервера.', chain(1), { hl: S[0] }), X.f('Он запирает **сертификат**.', chain(2), { hl: S[1] }),
      X.f('Сертификат запирает **ключ шифрования базы**. Этот ключ лежит внутри самой базы.', chain(3), { hl: S[2], ask: X.ask('Чем заперт ключ шифрования базы?', ['Сертификатом', 'Паролем пользователя', 'Ничем'], 'Каждый следующий ключ закрыт предыдущим.') }), X.f('Включили — и сервер шифрует каждую страницу по дороге на диск. Состояние: `' + state + '`. Запросы работают как раньше.', chain(4, 'ok'), { hl: S[3] })]);
    var bk = function (s, cert, cs) { return X.zones('z', [X.box('v', '🕶️ У вора', [{ k: 'bak', t: '💾 Bank.bak', s: s }]), X.box('srv', '🖥️ Чужой сервер', [], ''), X.box('own', '🏦 В банке', [{ k: 'cert', t: '📜 сертификат', s: cs || '' }].slice(0, cert ? 1 : 0))]); };
    return done("RESTORE DATABASE Bank\nFROM DISK = 'C:\\Temp\\Bank.bak';", [X.f('Копию базы забыли на флешке. Она зашифрована тем же ключом, что и база.', bk('', true)),
      X.f('Вор восстанавливает её у себя. Его сервер просит сертификат `BankTde`, а он остался в `master` банка.', X.zones('z', [X.box('v', '🕶️ У вора', []), X.box('srv', '🖥️ Чужой сервер', [{ k: 'bak', t: '💾 Bank.bak', s: 'out' }], 'out'), X.box('own', '🏦 В банке', [{ k: 'cert', t: '📜 сертификат', s: 'ok' }])]), { hl: 'RESTORE DATABASE Bank', ask: X.ask('Что получит вор?', ['Ошибку 33111', 'Базу целиком', 'Базу без паролей'], 'Без сертификата ключ базы не открыть.') }),
      X.f('Но и банк окажется на месте вора, если сервер сгорит, а сертификат никто не сохранил.', X.zones('z', [X.box('srv', '🖥️ Новый сервер банка', [{ k: 'bak', t: '💾 Bank.bak', s: 'out' }], 'out'), X.box('own', '🔥 Старый сервер', [{ k: 'cert', t: '📜 сертификат', s: 'out' }], 'out')])),
      X.f('Поэтому копию сертификата делают сразу и хранят отдельно от копий базы.', X.zones('z', [X.box('srv', '🖥️ Новый сервер банка', [{ k: 'bak', t: '💾 Bank.bak', s: 'ok' }, { k: 'cert', t: '📜 сертификат из сейфа', s: 'ok' }], 'ok')]), { sql: "BACKUP CERTIFICATE BankTde\nTO FILE = 'E:\\Safe\\BankTde.cer'\nWITH PRIVATE KEY (…);", hl: 'BACKUP CERTIFICATE BankTde' })]);
  } };
})(typeof window !== 'undefined' ? window : globalThis);
