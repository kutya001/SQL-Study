/* Список файлов курса и порядок их подключения (глобальный объект COURSE_FILES).
   Один на всех: им пользуются загрузчик в index.html и все проверки (tools/lib.js), поэтому
   браузер и проверки всегда видят одно и то же. Новый файл приложения — впишите сюда,
   новый файл движка — в js/engine/files.js (ENGINE_FILES).

   «?» в начале — необязательный файл: если его нет, курс работает дальше.
   Модули, справочник и наполнение модулей здесь не перечисляются: их список собирается
   из COURSE.moduleFiles и COURSE.docFiles (content/course.js).

   У модуля с номером больше 15 к content/modules/m16-….js добавляются
     content/bank/m16.js    — игры, задачи тренажёра и экзамена (COURSE.addBank);
     content/scenes/m16.js  — анимации модуля и его уроков. */
(function (G) {
  'use strict';
  var F = G.COURSE_FILES = {};

  F.engine = G.ENGINE_FILES;
  F.app = [
    'util', 'icons', 'bg', 'storage', 'registry', 'editor', 'datagrid', 'grid', 'dbdiff', 'planview', 'checker', 'live', 'widgets', 'app', 'version',
    'schemapanel', 'erd', 'pages', 'sandbox', 'docs', 'packpages', 'gamecore', 'games', 'scenes', 'study', 'team', 'tracks', 'pwa', 'guide'
  ].map(function (n) { return 'js/app/' + n + '.js'; });

  // Модули, у которых своё наполнение лежит в отдельных файлах: ['m16', 'm17', …]
  F.ownIds = function (C) {
    return C.moduleFiles.map(function (f) { var m = /^(m(\d+))-/.exec(f); return m && +m[2] > 15 ? m[1] : null; }).filter(Boolean);
  };
  F.modules = function (C) { return C.moduleFiles.map(function (f) { return 'content/modules/' + f; }); };
  F.bank = function (C) { return F.ownIds(C).map(function (id) { return 'content/bank/' + id + '.js'; }); };
  F.docs = function (C) { return ['content/docs/_docs.js'].concat((C.docFiles || []).map(function (f) { return 'content/docs/' + f; })); };
  F.scenes = function (C) {
    return ['modules', 'lessons-1', 'lessons-2', 'lessons-3', 'packs'].concat(F.ownIds(C)).map(function (n) { return 'content/scenes/' + n + '.js'; });
  };
  // Содержание курса без анимаций: уроки, задачи, экзамены, игры, направления, справочник
  F.content = function (C) {
    return F.modules(C).concat(['trainer', 'exam', 'cheatsheet', 'guide', 'games', 'changelog', 'tracks'].map(function (n) { return 'content/' + n + '.js'; }), F.bank(C), F.docs(C));
  };
  // Всё по порядку — для браузера (content/course.js, js/engine/files.js и этот файл уже подключены)
  F.all = function (C) {
    return F.engine.concat(F.content(C), ['js/app/scenekit.js'], F.scenes(C), ['?schemas/index.js'], F.app);
  };
})(typeof window !== 'undefined' ? window : globalThis);
