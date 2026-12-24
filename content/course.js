/* ============================================================
   НАСТРОЙКИ КУРСА
   Здесь можно:
   - включить последовательное открытие модулей (lockModules);
   - поменять начисление XP;
   - добавить/убрать модуль: впишите имя файла в moduleFiles
     и положите файл в папку content/modules;
   - добавить файл справочника: впишите его в docFiles
     и положите в папку content/docs.
   Направления обучения и вопросы опроса — в content/tracks.js.
   ============================================================ */
window.COURSE = {
  title: 'SELECT с нуля',
  subtitle: 'Курс и справочник по Microsoft SQL Server: чтение и изменение данных, разработка баз, администрирование. Опрос подберёт направление под вашу работу.',

  config: {
    lockModules: false,          // true — модуль открывается после уроков предыдущего
    solutionAfterTries: 3,       // после скольких неудачных проверок подсвечивать кнопку «Решение»
    xp: {
      quiz: 5,                   // верный ответ на вопрос
      task: 10,                  // задача в уроке
      hw: 25,                    // задача домашнего задания
      lesson: 20,                // бонус за пройденный урок
      module: 100,               // бонус за завершённый модуль
      trainer: [10, 15, 20, 30, 40] // задача тренажёра по уровням 1–5
    }
  },

  // Порядок подключения файлов модулей (папка content/modules)
  moduleFiles: [
    'm01-vvedenie.js', 'm02-sortirovka.js', 'm03-where.js', 'm04-null.js', 'm05-tipy-stroki.js', 'm06-daty.js', 'm07-case.js',
    'm08-gruppirovka.js', 'm09-join.js', 'm10-podzaprosy.js', 'm11-mnozhestva.js', 'm12-cte-temp.js', 'm13-okna.js',
    'm14-otchety.js', 'm15-baza-pivot.js', 'm16-dml.js', 'm17-zagruzka.js', 'm18-tablicy.js', 'm19-klyuchi.js',
    'm20-predstavleniya.js', 'm21-programmirovanie.js', 'm22-procedury.js', 'm23-funkcii-triggery.js', 'm24-tranzakcii.js',
    'm25-indeksy.js', 'm26-json-xml.js', 'm27-osobye-tablicy.js', 'm28-server.js', 'm29-bezopasnost.js', 'm30-kopii.js',
    'm31-obsluzhivanie.js', 'm32-avtomatizaciya.js'
  ],

  // Файлы справочника (папка content/docs); _docs.js с разделами подключается сам, первым
  docFiles: [
    'samples.js', 'select-1.js', 'select-2.js', 'select-3.js', 'functions-1.js', 'functions-2.js', 'functions-3.js',
    'functions-4.js', 'types.js', 'dml.js', 'ddl.js', 'tsql.js', 'objects.js', 'transactions.js', 'performance.js',
    'json-xml.js', 'catalog-1.js', 'catalog-2.js', 'catalog-3.js', 'catalog-4.js', 'security-1.js', 'security-2.js', 'backup.js',
    'maintenance-1.js', 'maintenance-2.js', 'server-1.js', 'server-2.js', 'agent.js', 'ha.js', 'errors-1.js', 'errors-2.js',
    'errors-3.js', 'errors-4.js'
  ],

  // Части курса: по ним модули сгруппированы на главной, в тренажёре и в играх.
  // Часть модуля — поле part; у первых модулей его нет: m01–m14 — основа, дополнительные (extra) — «Дополнительно»
  parts: [
    { id: 'base', title: 'Основа', short: 'чтение данных' },
    { id: 'more', title: 'Дополнительно', short: 'незнакомая база и сводные таблицы' },
    { id: 'dev', title: 'Разработка', short: 'изменение данных, таблицы, программы' },
    { id: 'dba', title: 'Администрирование', short: 'сервер, доступы, копии' }
  ],
  partOf: function (m) { return m && m.part || (m && m.extra ? 'more' : 'base'); },

  modules: [],
  addModule: function (m) { this.modules.push(m); },
  moduleById: function (id) { return this.modules.filter(function (m) { return m.id === id; })[0] || null; },

  // Экзамены по частям курса. analyst — это COURSE.exam (content/exam.js); dev и dba наполняют файлы content/bank.
  // per — сколько задач каждого модуля попадает в вариант (у analyst вторую задачу дают модули из extra)
  exams: {
    dev: { minutes: 90, pass: 70, per: 1, extra: [], tasks: [] },
    dba: { minutes: 60, pass: 70, per: 2, extra: [], tasks: [] }
  },

  // Наполнение модуля: игры, тренажёр, экзамен. Вызывается из content/bank/<модуль>.js
  //   COURSE.addBank('m16', { games: { cards, words, tasks }, trainer: [ … ], exam: [ … ] });
  // Задачам дописываются m (модуль) и part (часть) — по ним тренажёр отбирает задачи направления.
  addBank: function (id, bank) {
    var m = this.moduleById(id), num = +String(id).slice(1), part = m ? this.partOf(m) : num >= 28 ? 'dba' : num >= 16 ? 'dev' : 'base';
    var own = function (t) { t.m = id; t.part = part; return t; };
    if (bank.games) {
      var g = typeof window !== 'undefined' ? window : globalThis;
      if (!g.GAMES) g.GAMES = { tables: {}, modules: {} };
      g.GAMES.modules[id] = bank.games;
      // свои таблицы для заданий rows и group: имя таблицы — любое, ещё не занятое
      for (var k in bank.games.tables || {}) g.GAMES.tables[k] = bank.games.tables[k];
    }
    if (bank.trainer) this.trainer.add(bank.trainer.map(own));
    if (bank.exam) { var ex = this.exams[part === 'dba' ? 'dba' : 'dev']; ex.tasks = ex.tasks.concat(bank.exam.map(own)); }
  },

  trainer: {
    levels: [
      { name: 'Разминка', desc: 'SELECT, WHERE, ORDER BY, TOP' },
      { name: 'Базовый', desc: 'Функции, NULL, даты, CASE' },
      { name: 'Средний', desc: 'Группировка и соединения' },
      { name: 'Продвинутый', desc: 'Подзапросы, CTE, множества' },
      { name: 'Эксперт', desc: 'Оконные функции и сложные отчёты' }
    ],
    tasks: [],
    add: function (list) { this.tasks = this.tasks.concat(list); }
  },

  // Примеры для песочницы, которые меняют базу (к ним добавляются примеры самой базы). Выполняются на копии
  sandbox: [
    { pack: 'bank', title: 'Изменить данные: поднять оклады', sql: "-- Сначала посмотреть, кого заденет изменение\nSELECT EmployeeID, FullName, Salary FROM Employees WHERE BranchID = 1;\n\nUPDATE Employees\nSET Salary = Salary * 1.10\nWHERE BranchID = 1;\n\nSELECT EmployeeID, FullName, Salary FROM Employees WHERE BranchID = 1;" },
    { pack: 'bank', title: 'Создать свою таблицу', sql: "CREATE TABLE Notes (\n    NoteID int IDENTITY(1,1) PRIMARY KEY,\n    ClientID int NOT NULL,\n    NoteText nvarchar(200) NOT NULL,\n    CreatedAt datetime2 NOT NULL DEFAULT SYSDATETIME()\n);\nGO\nINSERT INTO Notes (ClientID, NoteText)\nVALUES (1, N'Просил перезвонить'), (2, N'Меняет телефон');\n\nSELECT * FROM Notes;" },
    { pack: 'bank', title: 'Удалить и передумать: транзакция', sql: "BEGIN TRANSACTION;\n\nDELETE FROM CurrencyRates;\nSELECT COUNT(*) AS LeftRows FROM CurrencyRates;\n\nROLLBACK;   -- отменить всё, что было после BEGIN\nSELECT COUNT(*) AS LeftRows FROM CurrencyRates;" }
  ],

  achievements: [
    { id: 'first_run', icon: '🚀', title: 'Первый запрос', desc: 'Выполнить свой первый запрос', test: function (s) { return s.runs >= 1; } },
    { id: 'first_task', icon: '✅', title: 'Первое решение', desc: 'Решить первую задачу', test: function (s) { return s.solved >= 1; } },
    { id: 'solved25', icon: '🧩', title: 'Набираю обороты', desc: 'Решить 25 задач', test: function (s) { return s.solved >= 25; } },
    { id: 'solved100', icon: '🏋️', title: 'Сотня', desc: 'Решить 100 задач', test: function (s) { return s.solved >= 100; } },
    { id: 'clean5', icon: '🎯', title: 'Снайпер', desc: '5 задач подряд с первой попытки', test: function (s) { return s.firstTryStreak >= 5; } },
    { id: 'persist', icon: '💪', title: 'Работа над ошибками', desc: 'Решить задачу после трёх и более неудачных попыток', test: function (s) { return s.persist; } },
    { id: 'streak3', icon: '🔥', title: 'Три дня подряд', desc: 'Заниматься 3 дня подряд', test: function (s) { return s.streak >= 3; } },
    { id: 'streak7', icon: '📅', title: 'Неделя без пропусков', desc: 'Заниматься 7 дней подряд', test: function (s) { return s.streak >= 7; } },
    { id: 'mod1', icon: '🌱', title: 'Первые шаги', desc: 'Завершить модуль 1', test: function (s) { return s.modDone(1); } },
    { id: 'mod8', icon: '📊', title: 'Сводные таблицы', desc: 'Завершить модуль о группировке', test: function (s) { return s.modDone(8); } },
    { id: 'mod9', icon: '🔗', title: 'Мастер соединений', desc: 'Завершить модуль о JOIN', test: function (s) { return s.modDone(9); } },
    { id: 'mod13', icon: '🪟', title: 'Оконный мастер', desc: 'Завершить модуль об оконных функциях', test: function (s) { return s.modDone(13); } },
    { id: 'half', icon: '⛰️', title: 'Половина пути', desc: 'Завершить половину модулей своего направления', test: function (s) { return s.modulesDone >= Math.ceil(s.modulesAll / 2); } },
    { id: 'grad', icon: '🎓', title: 'Выпускник', desc: 'Завершить все модули своего направления', test: function (s) { return s.modulesDone >= s.modulesAll; } },
    { id: 'hw_all', icon: '📚', title: 'Отличник', desc: 'Решить все домашние задания', test: function (s) { return s.hwAll > 0 && s.hwDone >= s.hwAll; } },
    { id: 'tr10', icon: '🏃', title: 'Тренируюсь', desc: 'Решить 10 задач тренажёра', test: function (s) { return s.trainer >= 10; } },
    { id: 'tr_l5', icon: '🧠', title: 'Эксперт', desc: 'Решить 5 задач тренажёра уровня «Эксперт»', test: function (s) { return s.trainerLevel(5) >= 5; } },
    { id: 'tr_all', icon: '🏆', title: 'Чемпион тренажёра', desc: 'Решить все задачи тренажёра', test: function (s) { return s.trainerAll > 0 && s.trainer >= s.trainerAll; } },
    { id: 'sandbox20', icon: '🔬', title: 'Исследователь', desc: 'Выполнить 20 запросов в песочнице', test: function (s) { return s.sandboxRuns >= 20; } },
    { id: 'xp1000', icon: '⭐', title: 'Тысяча очков', desc: 'Набрать 1000 XP', test: function (s) { return s.xp >= 1000; } },
    { id: 'repeat25', icon: '🔁', title: 'Крепкая память', desc: 'Решить 25 задач на повторении', test: function (s) { return s.study.repeat >= 25; } },
    { id: 'exam_pass', icon: '🏅', title: 'Экзамен сдан', desc: 'Сдать итоговый экзамен', test: function (s) { return s.study.passed; } },
    { id: 'game1', icon: '🎮', title: 'Игрок', desc: 'Пройти первый игровой раунд', test: function (s) { return s.games.played >= 1; } },
    { id: 'game_stars', icon: '✨', title: 'Чистая игра', desc: 'Пройти 5 модулей в играх на три звезды', test: function (s) { return s.games.perfect >= 5; } },
    { id: 'game_cross', icon: '🔤', title: 'Кроссвордист', desc: 'Разгадать 3 кроссворда разных модулей', test: function (s) { return s.games.cross >= 3; } },
    { id: 'game_blitz', icon: '⚡', title: 'Молния', desc: 'Дать 20 верных ответов в блице', test: function (s) { return s.games.blitz >= 20; } },
    { id: 'game_tests', icon: '📝', title: 'Все тесты', desc: 'Сдать тесты всех модулей', test: function (s) { return s.games.all > 0 && s.games.tests >= s.games.all; } },
    { id: 'first_write', icon: '✏️', title: 'Рука не дрогнула', desc: 'Впервые изменить данные в копии базы', test: function (s) { return s.writes >= 1; } },
    { id: 'first_table', icon: '🧱', title: 'Своя таблица', desc: 'Создать в песочнице свою таблицу', test: function (s) { return s.ownTables >= 1; } },
    { id: 'track_dev', icon: '🛠️', title: 'Разработчик баз данных', desc: 'Завершить все модули направления «Разработчик баз данных»', test: function (s) { return s.trackDone('dev'); } },
    { id: 'track_dba', icon: '🛡️', title: 'Администратор', desc: 'Завершить все модули направления «Администратор»', test: function (s) { return s.trackDone('dba'); } },
    { id: 'track_master', icon: '👑', title: 'SQL-мастер', desc: 'Завершить все модули курса', test: function (s) { return s.trackDone('master'); } },
    { id: 'exams_all', icon: '📜', title: 'Три экзамена', desc: 'Сдать экзамены аналитика, разработчика и администратора', test: function (s) { return s.study.kinds.analyst && s.study.kinds.dev && s.study.kinds.dba; } }
  ]
};
