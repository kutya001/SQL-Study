/* Анимации модуля 31: обслуживание и мониторинг. Очередь сеансов и ошибки даёт движок (X.work), раскладка страниц показана условно.
   Формат кадров — в начале js/app/scenekit.js. Проверка: node tools/validate-scenes.js */
(function (G) {
  'use strict';
  var M = G.SCENES.modules, L = G.SCENES.lessons, P = G.SceneKit.pick;
  function done(sql, frames) { return { sql: sql, plain: true, frames: frames }; }

  /* ==================== Модуль: обход дежурного ==================== */
  M.m31 = { title: 'Обход дежурного', params: { v: P('Что сегодня', [['Затор в коридоре', 'block'], ['Склад полон', 'space'], ['Завал в картотеке', 'frag'], ['Всё спокойно', 'ok']]) }, build: function (X) {
    var v = X.p.v, ROOM = [['arch', '📔 Вахтенный журнал', 'записей о сбоях нет'], ['space', '📦 Склад', 'полки свободны на треть'], ['block', '🚪 Коридор', 'люди проходят'], ['frag', '🗃 Картотека', 'карточки по порядку']];
    var BAD = { space: ['забит до потолка', 'вывезли, полки свободны'], block: ['один встал, за ним двое', 'коридор свободен'], frag: ['карточки вперемешку', 'карточки по порядку'] };
    var CMD = { arch: 'EXEC sp_readerrorlog;', space: 'SELECT name, log_reuse_wait_desc FROM sys.databases;', block: 'SELECT session_id, blocking_session_id FROM sys.dm_exec_requests;', frag: "SELECT * FROM sys.dm_db_index_physical_stats(DB_ID(), NULL, NULL, NULL, 'LIMITED');" };
    var FIX = { space: "BACKUP LOG Bank TO DISK = N'D:\\Backup\\Bank.trn';", block: 'KILL 58;', frag: 'ALTER INDEX ALL ON Transactions REBUILD;' }, sql = ROOM.map(function (r) { return CMD[r[0]]; }).join('\n') + (FIX[v] ? '\n\n' + FIX[v] : '');
    function rooms(n, fixed) { return X.zones('z', ROOM.map(function (r, i) { var bad = r[0] === v; return X.box(r[0], r[1], i >= n ? [] : [{ k: r[0] + 'i', t: bad ? BAD[v][fixed ? 1 : 0] : r[2], s: bad && !fixed ? 'out' : 'ok' }], bad && i < n && !fixed ? 'out' : i === n - 1 && !fixed ? 'hot' : ''); })); }
    var SAY = { arch: 'Сначала **журнал**: что записали ночью? Сбои, неудачные входы, не сделанные копии.', space: 'Потом **склад**: хватает ли места на дисках и в журнале базы.', block: 'Дальше **коридор**: не стоит ли кто-нибудь поперёк, пока остальные ждут.', frag: 'И наконец **картотека**: в порядке ли индексы. Это не срочно, поэтому в конце.' };
    var fr = [X.f('У дежурного каждое утро один и тот же обход. Четыре места, один порядок — ничего не забудешь.', rooms(0))];
    ROOM.forEach(function (r, i) { fr.push(X.f(SAY[r[0]], rooms(i + 1), { hl: CMD[r[0]] })); });
    if (v === 'ok') { fr.push(X.f('Всё спокойно. Обход занял пять минут, зато вы знаете, как выглядит **обычный** день. Без этого не заметить необычный.', rooms(4, true), { ask: X.ask('Зачем обходить, если никто не жалуется?', ['Чтобы знать, как выглядит норма', 'Незачем, ждём звонка'], 'Беду видно только на фоне обычного дня.') })); return done(sql, fr); }
    var ask = { block: X.ask('Кого просить отойти?', ['Того, кто встал первым', 'Последнего в очереди', 'Всех сразу'], 'Освободит дорогу первый — остальные пройдут сами.'), space: X.ask('Что освободит место в журнале базы?', ['Копия журнала', 'Перезапуск сервера', 'Полная копия базы'], 'В модели FULL журнал отпускает записи только после BACKUP LOG.'), frag: X.ask('Когда приводить картотеку в порядок?', ['Ночью, когда пусто', 'Прямо сейчас, при посетителях'], 'REBUILD закрывает таблицу, днём это затор.') }[v];
    fr.push(X.f({ block: 'Затор устроил один человек. Попросили отойти **его** — и двое позади прошли сами.', space: 'На складе лежало то, что давно пора вывезти. Скопировали журнал — полки свободны.', frag: 'Карточки разложили ночью, когда посетителей нет. Днём на это время пришлось бы закрыть зал.' }[v], rooms(4, true), { hl: FIX[v], ask: ask }));
    return done(sql, fr);
  } };

  /* ==================== Урок 1: страницы индекса ==================== */
  L.m31l1 = { title: 'Как портится и чинится индекс', params: { v: P('Что делаем', [['Вставка в полную страницу', 'split'], ['REORGANIZE', 'reorg'], ['REBUILD', 'rebuild'], ['Статистика устарела', 'stat']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'stat') {
      var sql0 = "SELECT SUM(Amount) FROM Transactions\nWHERE TransDate >= '20261102';\n\nUPDATE STATISTICS Transactions;";
      var st = function (d, n, s) { return X.t('st', 'Статистика: что знает сервер', ['Последняя дата', 'Строк за неё'], [{ k: 's', c: [d, n], s: s || '' }]); }, tb = function (more) { return X.t('t', 'Таблица: что есть на самом деле', ['Дата', 'Операций'], [{ k: '30', c: ['30.10', '3 100'] }].concat(more ? [{ k: '02', c: ['02.11', '3 000'], s: 'hot' }] : [])); };
      return done(sql0, [X.f('Сервер не пересчитывает строки перед каждым запросом. Он смотрит в **статистику** — записку о том, что лежит в таблице.', [tb(false), st('30.10', '3 100')]),
        X.f('Ночью загрузили операции за 2 ноября. Таблица выросла, а записка осталась старой.', [tb(true), st('30.10', '3 100')]),
        X.f('Запрос «за 2 ноября». По записке таких дат нет, и сервер ждёт **одну строку**. План — для одной строки.', [tb(true), st('30.10', '3 100', 'out'), X.big('ждёт 1 строку, а их 3 000', 'out')], { hl: "WHERE TransDate >= '20261102'", ask: X.ask('Сколько строк ожидает сервер?', ['Почти ноль', '3 000', '6 100'], 'Он судит по статистике, а в ней 2 ноября ещё нет.') }),
        X.f('**UPDATE STATISTICS** переписал записку. Следующий запрос получит план для трёх тысяч строк — и пойдёт быстро.', [tb(true), st('02.11', '3 000', 'ok'), X.big('ждёт 3 000 строк — столько и есть', 'ok')], { hl: 'UPDATE STATISTICS Transactions' })]);
    }
    // Страницы: номер места в файле и записи. Логический порядок — по алфавиту
    function page(k, n, list, s, hot, turn) { return X.box(k, 'Место ' + n + (turn ? ' · читаем ' + turn + '-м' : ''), list.map(function (t) { return { k: t, t: t, s: t === hot ? 'hot' : '' }; }), s, list.length + ' из 4'); }
    var A = ['Абаев', 'Бакиров', 'Волков', 'Дуйшеев'], B = ['Ибраев', 'Исаков', 'Касымов', 'Ли'], C = ['Мамытов', 'Орлов', 'Пак', 'Рысбеков'];
    var good = X.zones('z', [page('a', 1, A), page('b', 2, B), page('c', 3, C)]), half = function (t) { return X.zones('z', [page('a', 1, A, '', null, t && 1), page('b', 2, ['Ибраев', 'Исаков'], 'hot', null, t && 2), page('c', 3, C, '', null, t && 4), page('d', 4, ['Касымов', 'Ким', 'Ли'], 'hot', 'Ким', t && 3)]); }, split = half(0), jump = half(1);
    if (v === 'split') return done("INSERT INTO Clients (LastName, …)\nVALUES (N'Ким', …);", [
      X.f('Индекс по фамилии. Страницы полны и лежат **по порядку**: читать всех подряд — одно движение по диску.', good),
      X.f('Нужно вписать Кима. Его место — между Касымовым и Ли, а на странице ни одной свободной строки.', [X.zones('z', [page('a', 1, A), page('b', 2, B, 'hot'), page('c', 3, C)]), X.zones('n', [X.box('new', 'Новая запись', [{ k: 'Ким', t: 'Ким', s: 'hot' }], 'hot')])], { hl: "(N'Ким', …)" }),
      X.f('Страница **делится надвое** (page split). Вторая половина уезжает на свободное место — в конец файла.', split, { ask: X.ask('Куда ляжет новая страница?', ['В конец файла, на свободное место', 'Рядом, а остальные подвинутся', 'Сервер откажет: места нет'], 'Двигать весь файл ради одной строки слишком дорого.') }),
      X.f('Теперь читать по алфавиту — это места 1, 2, 4, 3: прыжок туда и обратно. А две страницы стоят полупустыми.', jump)]);
    var sql = v === 'reorg' ? 'ALTER INDEX IX_LastName ON Clients REORGANIZE;' : 'ALTER INDEX IX_LastName ON Clients REBUILD;', all = ['Абаев', 'Бакиров', 'Волков', 'Дуйшеев', 'Ибраев', 'Исаков', 'Касымов', 'Ким', 'Ли', 'Мамытов', 'Орлов', 'Пак', 'Рысбеков'];
    if (v === 'reorg') return done(sql, [X.f('Индекс после сотни вставок: порядок сбит, страницы 2 и 4 полупусты.', jump),
      X.f('**REORGANIZE** берёт по две соседние страницы и меняет их местами. Остальная таблица всё это время доступна.', X.zones('z', [page('a', 1, A), page('b', 2, ['Ибраев', 'Исаков']), page('d', 3, ['Касымов', 'Ким', 'Ли'], 'ok'), page('c', 4, C, 'ok')]), { hl: 'REORGANIZE' }),
      X.f('И уплотняет: записи перебираются вперёд, лишнее место освобождается. Работу можно прервать — сделанное останется.', X.zones('z', [page('a', 1, all.slice(0, 4)), page('b', 2, all.slice(4, 8), 'ok'), page('d', 3, all.slice(8, 12), 'ok'), page('c', 4, all.slice(12), 'ok')]), { ask: X.ask('Что станет с сотрудниками, которые сейчас работают с таблицей?', ['Ничего, они продолжат работать', 'Будут ждать до конца', 'Их отключат'], 'REORGANIZE держит блокировки лишь на пару страниц за раз.') }),
      X.f('Порядок восстановлен. **Статистика при этом не обновилась** — для неё нужна отдельная команда.', X.zones('z', [page('a', 1, all.slice(0, 4)), page('b', 2, all.slice(4, 8)), page('d', 3, all.slice(8, 12)), page('c', 4, all.slice(12))]))]);
    function fresh(n) { return [0, 1, 2, 3].map(function (i) { return X.box('n' + i, 'Новое место ' + (i + 1), n ? all.slice(i * 4, i * 4 + 4).map(function (t) { return { k: 'n' + t, t: t, from: n === 1 ? 'z/' + t : null }; }) : [], n ? 'ok' : ''); }); }
    return done(sql, [X.f('Тот же испорченный индекс: читать приходится места 1, 2, 4, 3.', jump),
      X.f('**REBUILD** не чинит старое, а пишет новую копию рядом: по порядку и плотно. Место нужно на обе сразу.', [split, X.zones('w', fresh(1))], { hl: 'REBUILD', ask: X.ask('Почему во время REBUILD нужно много свободного места?', ['Старый и новый индекс живут одновременно', 'Индекс становится вдвое больше навсегда'], 'Старый удаляют, только когда готов новый.') }),
      X.f('Старые страницы отдали обратно. Заодно сервер прочитал все строки, и **статистика индекса стала свежей**.', X.zones('w', fresh(2))),
      X.f('Цена: пока шла работа, таблица была **закрыта**. В редакции Enterprise это обходят параметром `ONLINE = ON`, в остальных — работают ночью.', X.zones('w', fresh(2)), { sql: 'ALTER INDEX IX_LastName ON Clients\nREBUILD WITH (ONLINE = ON);', hl: 'ONLINE = ON' })]);
  } };

  /* ==================== Урок 2: повреждение, место ==================== */
  L.m31l2 = { title: 'Повреждение, журнал и сжатие', params: { v: P('Случай', [['CHECKDB раз в неделю', 'week'], ['CHECKDB раз в квартал', 'quarter'], ['Журнал заполнен', 'log'], ['Сжать файл', 'shrink']]) }, build: function (X) {
    var v = X.p.v;
    if (v === 'log') {
      var W = X.work(), er; ["KILL 58", "KILL 61", "KILL 63", "BACKUP DATABASE Demo TO DISK = N'C:\\SQL\\Backup\\d.bak'", 'CREATE TABLE Big (ID int PRIMARY KEY, T nchar(2000))', "INSERT INTO Big SELECT TOP (4) EmployeeID, N'x' FROM Staff", 'ALTER DATABASE Demo MODIFY FILE (NAME = N\'Demo_log\', MAXSIZE = 8MB)'].forEach(function (q) { W.run(q); });
      for (var i = 0; i < 400 && !er; i++) er = W.run("UPDATE Big SET T = N'" + i + "'").err;
      if (!er || er.number !== 9002) throw new Error('ожидалась ошибка 9002');
      var why = W.run("SELECT log_reuse_wait_desc FROM sys.databases WHERE name = N'Demo'").rows[0][0];
      var tape = function (n, lost) { return X.tape('t', 'Файл журнала: восемь частей', ['1', '2', '3', '4', '5', '6', '7', '8'], function (j) { return { t: lost && j < 7 ? '·' : j < n ? '■' : '·', s: lost && j < 7 ? 'ok' : j < n ? (n === 8 ? 'out' : 'hot') : '', n: j < n ? (lost && j < 7 ? 'свободна' : 'занята') : 'свободна' }; }); };
      return done("UPDATE Transactions SET Description = N'Проверено';\n\nBACKUP LOG Bank TO DISK = N'D:\\Backup\\Bank.trn';", [
        X.f('Журнал поделён на части. Каждое изменение дописывается в следующую свободную.', tape(3), { hl: 'UPDATE Transactions' }),
        X.f('В модели `FULL` заполненную часть нельзя занять снова, пока её не скопировали. Копий никто не делал.', tape(6)),
        X.f('Место кончилось, а расти файлу запрещено. Ошибка **' + er.number + '**: база читает, но не пишет. Причину сервер называет сам: `' + why + '`.', [tape(8), X.big('Ошибка ' + er.number + ': ' + why, 'out')], { hl: 'UPDATE Transactions', ask: X.ask('Что можно делать с базой, пока журнал полон?', ['Только читать', 'Всё, но медленно', 'Ничего, она закрыта'], 'Любое изменение сначала записывается в журнал, а писать некуда.') }),
        X.f('**BACKUP LOG** — и скопированные части снова свободны. Размер файла не изменился, но место внутри есть.', tape(8, true), { hl: 'BACKUP LOG Bank' })]);
    }
    if (v === 'shrink') {
      var f = function (list, hot) { return X.tape('t', 'Файл данных: страницы одного индекса', list, function (j, t) { return { k: t === '·' ? 'e' + j : 'p' + t, s: t === '·' ? '' : t === hot ? 'hot' : hot === 'all' ? 'ok' : '', n: 'место ' + (j + 1) }; }); };
      return done('DBCC SHRINKFILE (Bank, 5);', [X.f('Пять страниц индекса лежат по порядку. Между ними пустые места: старые строки удалили.', f(['1', '·', '2', '·', '3', '4', '5']), { hl: 'DBCC SHRINKFILE' }),
        X.f('Сжатие берёт **последнюю** страницу и кладёт в первое свободное место.', f(['1', '5', '2', '·', '3', '4', '·'], '5')),
        X.f('Потом следующую с конца. Хвост файла пуст, его можно отрезать.', f(['1', '5', '2', '4', '3', '·', '·'], '4'), { ask: X.ask('Куда попадёт страница 4?', ['На место 4, в пустое', 'Останется на месте 6', 'Встанет после третьей'], 'Сжатие заполняет дыры и о порядке не думает.') }),
        X.f('Файл стал короче, а читать теперь нужно так: 1, 5, 2, 4, 3. Порядок сломан почти весь. А завтра базе снова понадобится место.', f(['1', '5', '2', '4', '3'], 'all'), { hl: 'DBCC SHRINKFILE (Bank, 5)' })]);
    }
    var wk = v === 'week', end = wk ? 14 : 28, from = wk ? 0 : 14, ticks = wk ? [[0, 'день 0'], [7, 'проверка'], [14, 'проверка']] : [[0, 'день 0'], [28, 'проверка']];
    function ax(spans, pts) { return { type: 'axis', id: 'x', name: 'Копия каждую ночь, хранится 14 дней', min: 0, max: 30, ticks: ticks, spans: spans || [], pts: pts || [] }; }
    var bad = { k: 'bad', x: 10, t: '💥 день 10', s: 'out' }, sql = 'DBCC CHECKDB (Bank) WITH NO_INFOMSGS;';
    return done(sql, [X.f(wk ? 'Копии каждую ночь хранят 14 дней. Проверка `CHECKDB` — раз в неделю.' : 'Копии каждую ночь хранят 14 дней. Проверка `CHECKDB` — раз в квартал: «и так всё работает».', ax()),
      X.f('День 10. Диск испортил страницу с договорами 2019 года. Их никто не читает — и **никто не замечает**.', ax([], [bad])),
      X.f('Копии делаются дальше. В каждую следующую уезжает и испорченная страница.', ax([{ k: 's', a: 10, b: end, t: 'копии с повреждением', s: 'out' }], [bad])),
      X.f(wk ? 'День 14: проверка прочитала базу целиком и нашла ошибку. Копии с 1-го по 9-й день целы — есть откуда восстановить.' : 'День 28: проверка нашла ошибку. Но копии старше 14 дней уже удалены, а все оставшиеся сделаны **после** повреждения.', ax([wk ? { k: 'g', a: 0, b: 10, t: 'целые копии', s: 'ok' } : { k: 'g', a: from, b: end, t: 'все копии — с повреждением', s: 'out' }], [bad, { k: 'chk', x: end, t: '🔍 день ' + end, s: wk ? 'ok' : 'out' }]), { hl: 'DBCC CHECKDB (Bank)', ask: X.ask('Найдётся ли целая копия?', wk ? ['Да, сделанная до 10-го дня', 'Нет, все испорчены'] : ['Нет, все хранящиеся сделаны позже', 'Да, самая свежая', 'Да, самая старая'], wk ? 'Повреждению четыре дня, а копии хранят четырнадцать.' : 'Самой старой копии 14 дней, а повреждению — 18.') }),
      X.f(wk ? 'Правило: проверять чаще, чем истекает срок копий. Тогда целая копия найдётся всегда.' : 'Осталось только `REPAIR_ALLOW_DATA_LOSS` — выбросить повреждённое вместе с данными. Проверяйте чаще, чем удаляете копии.', X.big(wk ? 'проверка раз в 7 дней, копии хранятся 14' : 'проверка раз в 90 дней, копии хранятся 14', wk ? 'ok' : 'out'), { hl: 'DBCC CHECKDB' })]);
  } };

  /* ==================== Урок 3: цепочка блокировок ==================== */
  L.m31l3 = { title: 'Цепочка блокировок', params: { v: P('Кого снимаем', [['Голову: 58', 'head'], ['Середину: 61', 'mid'], ['Кто не виноват', 'sleep'], ['Долгий DELETE', 'roll']]) }, build: function (X) {
    var v = X.p.v, W = X.work(), NAME = { 57: 'вы', 58: 'касса', 61: 'отчёт', 63: 'обслуживание', 65: 'склад' };
    function reqs() { return W.run('SELECT session_id, blocking_session_id, wait_type FROM sys.dm_exec_requests WHERE session_id > 57').rows; }
    function sess() { return W.run('SELECT session_id, status, open_transaction_count FROM sys.dm_exec_sessions WHERE is_user_process = 1 AND session_id > 57').rows; }
    function table(rows, f) { return X.t('r', 'sys.dm_exec_requests: кто сейчас работает', ['session_id', 'blocking_session_id', 'wait_type'], rows.map(function (r) { return Object.assign({ k: r[0], c: r }, f ? f(r) : {}); })); }
    function people(list, f) { return X.zones('p', list.map(function (r) { return X.box('b' + r[0], r[0] + ' · ' + NAME[r[0]], [{ k: 'i' + r[0], t: r[1] === 'sleeping' ? 'спит' : 'ждёт', s: '' }].concat(r[2] > 0 ? [{ k: 't' + r[0], t: 'транзакция открыта' }] : []), f ? f(r) : ''); })); }
    function links(rows) { return rows.filter(function (r) { return r[1] !== '0'; }).map(function (r) { return { a: 'p/b' + r[0], b: 'p/b' + r[1] }; }); }
    if (v === 'roll') {
      var bar = function (n, back) { return X.tape('t', 'DELETE: сделано из десяти миллионов строк', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], function (j) { return { t: j < n ? '■' : '·', s: j < n ? (back ? 'hot' : 'out') : back ? 'ok' : '', n: ' ' }; }); };
      return done('KILL 70;\n\nKILL 70 WITH STATUSONLY;', [X.f('Большое удаление идёт 40 минут и держит таблицу. Сделано восемь миллионов из десяти.', bar(8)),
        X.f('**KILL**. Но сервер не может просто бросить начатое: транзакция не завершена, значит, всё удалённое нужно **вернуть**.', bar(8, true), { hl: 'KILL 70;', ask: X.ask('Когда освободится таблица?', ['Когда сервер вернёт все строки', 'Сразу после KILL', 'После перезапуска сервера'], 'Атомарность: незавершённой транзакции как будто не было.') }),
        X.f('Откат идёт примерно столько же, сколько шла работа. Ход показывает `STATUSONLY`.', bar(4, true), { hl: 'WITH STATUSONLY' }),
        X.f('Иногда выгоднее дождаться конца, чем отменять. А удалять по 10 миллионов строк за раз не нужно вовсе — делите на порции.', bar(0, true))]);
    }
    var r0 = reqs(), s0 = sess(), sql = 'SELECT session_id, blocking_session_id, wait_type\nFROM sys.dm_exec_requests\nWHERE blocking_session_id <> 0;', kill = v === 'mid' ? 'KILL 61;' : 'KILL 58;';
    var fr = [X.f('Магазин жалуется: отчёт висит. Смотрим, какие запросы сейчас выполняются — и чего ждут.', table(r0), { hl: 'sys.dm_exec_requests' }),
      X.f('63 ждёт 61, а 61 ждёт 58. Линии соединяют ждущего с тем, кто держит.', [people(s0), table(r0, function () { return { hc: [1] }; })], { hl: 'blocking_session_id', links: links(r0) })];
    if (v === 'sleep') {
      fr.push(X.f('Сеанс 58 **спит**, запроса у него нет — поэтому в списке запросов его не видно. Но транзакция открыта, и строка занята.', [people(s0, function (r) { return r[0] === '58' ? 'hot' : ''; }), table(r0)], { links: links(r0), ask: X.ask('Почему 58 нет в dm_exec_requests?', ['Он сейчас ничего не выполняет', 'Он уже отключился', 'У него нет прав'], 'В этом представлении только идущие запросы. Подключённых ищут в dm_exec_sessions.') }));
      fr.push(X.f('Сеанс 65 тоже спит, но транзакции у него нет. Он никому не мешает: спящих подключений у сервера всегда много.', [people(s0, function (r) { return r[0] === '65' ? 'ok' : r[0] === '58' ? 'out' : ''; })], { sql: "SELECT session_id\nFROM sys.dm_exec_sessions\nWHERE status = 'sleeping'\n  AND open_transaction_count > 0;", hl: 'open_transaction_count > 0', links: links(r0), ask: X.ask('Кто из спящих опасен?', ['58: у него открытая транзакция', '65: он спит дольше', 'Оба'], 'Мешает не сон, а незакрытая транзакция.') }));
      return done(sql, fr);
    }
    W.run(kill); var r1 = reqs(), s1 = sess();
    if (v === 'mid') {
      fr.push(X.f('Сняли отчёт, раз на него жалуются. Но обслуживание **всё равно ждёт** — теперь прямо 58.', [people(s1, function (r) { return r[0] === '58' ? 'out' : ''; }), table(r1)], { sql: sql + '\n\n' + kill, hl: kill, links: links(r1), ask: X.ask('Освободится ли таблица?', ['Нет, её держит 58', 'Да'], 'Отчёт сам был жертвой, а не причиной.') }));
      W.run('KILL 58'); fr.push(X.f('Отчёт запустят снова, и он встанет туда же. Помогло только завершение **головы** цепочки.', [people(sess()), table(reqs())], { sql: sql + '\n\nKILL 61;\nKILL 58;', hl: 'KILL 58;' }));
    } else {
      fr.push(X.f('58 никого не ждёт, а его ждут все. Это **голова** цепочки: касса начала транзакцию и пропала.', [people(s0, function (r) { return r[0] === '58' ? 'out' : ''; }), table(r0)], { links: links(r0), ask: X.ask('Кто голова цепочки?', ['58', '61', '63'], 'Голова держит других, но сама никого не ждёт.') }));
      fr.push(X.f('Одна команда — и список ожидающих пуст. Отчёт и обслуживание закончили работу сами.', [people(s1, function () { return 'ok'; }), table(r1)], { sql: sql + '\n\n' + kill, hl: kill, ask: X.ask('Сколько запросов останутся ждать?', ['Ни одного', 'Один', 'Два'], 'Они ждали только эту строку.') }));
    }
    return done(sql, fr);
  } };

  /* ==================== Урок 4: где осталась запись ==================== */
  L.m31l4 = { title: 'Где осталась запись', params: { v: P('Вопрос', [['Что тормозило вчера', 'qs'], ['Кто подбирал пароль', 'err'], ['Что висит сейчас', 'now'], ['Записать на будущее', 'xe']]) }, build: function (X) {
    var v = X.p.v, SRC = [['mem', '🧠 Память: dm_exec_…'], ['qs', '🎥 Query Store'], ['err', '📔 Журнал ошибок'], ['xe', '🪤 Расширенные события']];
    function ax(n, now) { return { type: 'axis', id: 'x', name: 'Вчера и сегодня', min: 0, max: 34, ticks: [[0, 'вчера, 00:00'], [24, 'сегодня, 00:00']], spans: [], pts: [{ k: 'slow', x: 15, t: '🐢 выписка', s: n ? 'hot' : '' }, { k: 'boot', x: 26, t: 'перезапуск', s: '' }, { k: 'now', x: 33, t: 'сейчас', s: now || '' }] }; }
    function src(have, state) { return X.zones('z', SRC.map(function (s) { return X.box(s[0], s[1], (have[s[0]] || []).map(function (t, i) { return { k: s[0] + i, t: t, s: (state || {})[s[0]] || '' }; }), (state || {})[s[0]] === 'ok' ? 'ok' : (state || {})[s[0]] === 'out' ? 'out' : ''); })); }
    var day = { mem: ['выписка: 181 чтение', 'очередь к кассе'], qs: ['выписка утром: 3 чтения', 'выписка в 15:00: 181'], err: ['копия в 01:00', 'неудачный вход sa'] }, after = { mem: [], qs: day.qs, err: day.err.concat(['запуск сервера']) };
    var SQL = { qs: 'SELECT t.query_sql_text, r.min_logical_io_reads, r.max_logical_io_reads\nFROM sys.query_store_query_text t\nJOIN sys.query_store_query q ON q.query_text_id = t.query_text_id\nJOIN sys.query_store_plan p ON p.query_id = q.query_id\nJOIN sys.query_store_runtime_stats r ON r.plan_id = p.plan_id;', err: "EXEC sp_readerrorlog 0, 1, N'Login failed';", now: 'SELECT session_id, blocking_session_id, wait_type\nFROM sys.dm_exec_requests;', xe: "CREATE EVENT SESSION Slow ON SERVER\nADD EVENT sqlserver.sql_statement_completed (\n    WHERE duration > 5000000)\nADD TARGET package0.event_file (SET filename = N'Slow.xel')\nWITH (STARTUP_STATE = ON);" }[v];
    var fr = [X.f('Вчера в 15:00 выписка стала медленной. Следы остались в разных местах.', [ax(1), src(day)]),
      X.f('Ночью сервер перезапустили. Всё, что жило **в памяти**, исчезло. Записанное на диск — на месте.', [ax(1), src(after, { mem: 'out' })], { ask: X.ask('Что пропадёт после перезапуска?', ['То, что хранилось в памяти', 'Всё', 'Ничего'], 'Представления sys.dm_… начинают счёт заново.') })];
    if (v === 'qs') fr.push(X.f('**Query Store** лежит в самой базе и помнит каждый час. Утром запрос читал 3 страницы, в 15:00 — уже 181: план стал другим.', [ax(1), src(after, { qs: 'ok' })], { hl: 'sys.query_store_runtime_stats', ask: X.ask('Где искать вчерашнее замедление запроса?', ['Query Store', 'sys.dm_exec_query_stats', 'Журнал ошибок'], 'Второе живёт в памяти, а в журнале ошибок медленных запросов нет.') }));
    else if (v === 'err') {
      var w = X.work(), n = w.run("EXEC sp_readerrorlog 0, 1, N'Login failed'").rows.length; if (!n) throw new Error('в журнале нет неудачного входа');
      fr.push(X.f('**Журнал ошибок** — файл. После запуска начался новый, вчерашний стал архивом под номером 1. Ищем в обоих.', [ax(0), src(after, { err: 'ok' })], { sql: "EXEC sp_readerrorlog 0, 1, N'Login failed';\nEXEC sp_readerrorlog 1, 1, N'Login failed';", hl: "sp_readerrorlog 1, 1, N'Login failed'", ask: X.ask('Под каким номером искать вчерашний журнал?', ['1', '0', '7'], '0 — текущий, 1 — предыдущий. По умолчанию хранится шесть архивов.') }));
    } else if (v === 'now') fr.push(X.f('А на вопрос «что висит **сейчас**» отвечает только память: `sys.dm_exec_requests`. Поэтому сначала смотрят её и лишь потом решают, перезапускать ли сервер.', [ax(0, 'hot'), src({ mem: ['отчёт ждёт 58'], qs: after.qs, err: after.err }, { mem: 'ok' })], { hl: 'sys.dm_exec_requests', ask: X.ask('Почему нельзя начинать с перезапуска?', ['Пропадут следы: кто кого держал', 'Перезапуск запрещён', 'База удалится'], 'После запуска узнать причину будет не по чему.') }));
    else fr.push(X.f('Чтобы завтра не гадать, ставят **ловушку**: писать в файл запросы дольше 5 секунд. Условие строгое, иначе ловушка сама нагрузит сервер.', [ax(0), src(Object.assign({}, after, { xe: ['отчёт: 7 с', 'выгрузка: 12 с'] }), { xe: 'ok' })], { hl: 'WHERE duration > 5000000', ask: X.ask('Зачем условие WHERE?', ['Чтобы не записывать каждый запрос', 'Без него команда не выполнится'], 'Запись всех запросов рабочего сервера обходится дорого.') }));
    return done(SQL, fr);
  } };
})(typeof window !== 'undefined' ? window : globalThis);
