/* Модуль 29: игры, тренажёр и экзамен. Формат — docs/КОНТЕНТ.md и начало content/games.js */
COURSE.addBank('m29', {
  games: {
    tables: {
      m29perms: {
        cols: ['Who', 'Kind', 'State', 'Perm'],
        rows: [
          ['Cashiers', 'роль', 'GRANT', 'SELECT'],
          ['timur', 'пользователь', 'GRANT', 'SELECT'],
          ['Analysts', 'роль', 'DENY', 'SELECT'],
          ['vendor', 'пользователь', 'GRANT', 'CONTROL'],
          ['HrDept', 'роль', 'GRANT', 'UPDATE'],
          ['public', 'роль', 'GRANT', 'SELECT']
        ]
      },
      m29logins: {
        cols: ['Login', 'Kind', 'IsDisabled', 'PolicyOn'],
        rows: [
          ['sa', 'SQL', 1, 1],
          ['old_app', 'SQL', 0, 0],
          ['app_web', 'SQL', 0, 1],
          ['BANK\\report', 'WINDOWS', 0, null],
          ['petrov', 'SQL', 1, 0],
          ['test', 'SQL', 0, 0]
        ]
      }
    },
    cards: [
      ['Имя входа (login)', 'Пускает на сервер, хранится в master', 'Пропуск в бизнес-центр'],
      ['Пользователь (user)', 'Пускает в одну базу и получает в ней права', 'Ключ от одного офиса'],
      ['Роль', 'Набор прав, который выдают сразу многим', 'Должность в штатном расписании'],
      ['GRANT', 'Разрешает действие', 'Вписать в список «пускать»'],
      ['DENY', 'Запрещает действие и побеждает любое разрешение', 'Чёрный список у охранника'],
      ['REVOKE', 'Стирает запись: и разрешение, и запрет', 'Вычеркнуть строку из списка'],
      ['EXECUTE AS', 'Временно работать с чужими правами', 'Примерить чужой пропуск на проходной'],
      ['Политика безопасности', 'Сервер сам прячет чужие строки таблицы', 'Почтальон отдаёт только ваши письма'],
      ['Маска', 'Меняет значение в ответе, а в таблице оставляет как есть', 'Звёздочки на чеке вместо номера карты'],
      ['TDE', 'Шифрует файлы базы, журнал и резервные копии на диске', 'Сейф, без ключа — просто железо']
    ],
    words: [
      ['LOGIN', 'Пропуск на сервер по-английски'],
      ['ROLE', 'Ей выдают права вместо отдельных людей'],
      ['GRANT', 'Разрешить'],
      ['DENY', 'Запретить так, что не поможет ни одно разрешение'],
      ['REVOKE', 'Стереть запись о праве'],
      ['REVERT', 'Вернуться к своему имени после EXECUTE AS'],
      ['PUBLIC', 'Роль, в которой состоят все'],
      ['SCHEMA', 'Право на неё действует на все таблицы внутри'],
      ['AUDIT', 'Записывает, кто и что делал'],
      ['UNMASK', 'Право видеть настоящие значения под звёздочками'],
      ['POLICY', 'SECURITY …: прячет чужие строки']
    ],
    tasks: [
      [
        'sort',
        'Где это живёт?',
        [
          ['На сервере', ['имя входа', 'роль sysadmin', 'пароль']],
          ['Внутри базы', ['пользователь', 'роль db_datareader', 'право на таблицу']]
        ],
        'Сервер решает, пускать ли в здание, база — что можно в офисе.'
      ],
      [
        'pairs',
        'Соедините угрозу и защиту',
        [
          ['украли диск с базой', 'TDE'],
          ['подслушали сеть', 'TLS'],
          ['оператор видит чужой филиал', 'политика на строки'],
          ['непонятно, кто смотрел оклады', 'аудит']
        ],
        'Один замок от всех бед не спасает, поэтому их несколько.'
      ],
      [
        'build',
        'Соберите команду: всем разрешено читать курсы валют',
        'GRANT | SELECT | ON | dbo.CurrencyRates | TO | public',
        ['FROM', 'REVOKE', 'WITH'],
        'Что — на что — кому.'
      ],
      [
        'build',
        'Соберите команду: имя входа для программы касс',
        'CREATE LOGIN | app_kassa | WITH | PASSWORD = | N\'Tulpan-7-Ozero\'',
        ['CREATE USER', 'FOR'],
        'CREATE USER понадобится потом, уже внутри базы.'
      ],
      [
        'gap',
        'Уберите у роли public право читать сотрудников',
        '{REVOKE} SELECT {ON} dbo.Employees {FROM} public;',
        ['DELETE', 'INTO'],
        'REVOKE забирает у кого-то, поэтому дальше FROM.'
      ],
      [
        'gap',
        'Закройте аналитикам один столбец',
        'CREATE ROLE Analysts;\n{DENY} SELECT ON dbo.Employees {(Salary)} {TO} Analysts;',
        ['GRANT', 'FROM', '[Salary]'],
        'Столбец указывают в круглых скобках после таблицы.'
      ],
      [
        'res',
        'SELECT HAS_PERMS_BY_NAME(\'dbo.Clients\', \'OBJECT\', \'DELETE\')',
        ['0', 'NULL', 'DELETE'],
        'Вы на учебном сервере администратор, вам можно всё. Поэтому права проверяют от чужого имени.'
      ],
      [
        'res',
        'SELECT USER_NAME()',
        ['student', 'sa', 'public'],
        'Администратор сервера входит в любую базу как её владелец — dbo.'
      ],
      [
        'rows',
        'Банк выдаёт права только ролям. Какие записи нарушают правило?',
        'm29perms',
        'Kind = \'пользователь\'',
        'Личные права забывают забрать, когда человек меняет должность.'
      ],
      [
        'rows',
        'Какие входы нужно закрыть или исправить первыми: работают, а пароль не проверяется?',
        'm29logins',
        'Kind = \'SQL\' AND IsDisabled = 0 AND PolicyOn = 0',
        'Отключённые входы подождут, а эти открыты прямо сейчас.'
      ],
      [
        'bug',
        'Аида получила ошибку 916. Какой строки не хватает после второй?',
        [
          'CREATE LOGIN op_aida WITH PASSWORD = N\'Tulpan-7-Ozero\';',
          'USE Bank;',
          'ALTER ROLE db_datareader ADD MEMBER op_aida;'
        ],
        1,
        'После USE Bank нужен CREATE USER op_aida FOR LOGIN op_aida: без пользователя в базе роль выдавать некому.'
      ],
      [
        'bug',
        'Оклады закрыли, а Тимур их видит. Какая строка мешает?',
        [
          'CREATE ROLE Analysts;',
          'ALTER ROLE Analysts ADD MEMBER timur;',
          'ALTER ROLE db_datareader ADD MEMBER Analysts;',
          'REVOKE SELECT ON dbo.Employees FROM Analysts;'
        ],
        2,
        'db_datareader открывает все таблицы. REVOKE стирает только личную запись роли Analysts и чужое право не трогает.'
      ],
      [
        'order',
        'Сотрудник увольняется. Что за чем?',
        ['Отключить имя входа', 'Найти его задания и отчёты', 'Передать их другому', 'Удалить пользователя и вход'],
        'Сначала дверь, потом вещи.'
      ],
      [
        'order',
        'Как включают TDE?',
        [
          'Главный ключ в master',
          'Сертификат в master',
          'Копия сертификата в файл',
          'Ключ шифрования в базе',
          'SET ENCRYPTION ON'
        ],
        'Каждый следующий ключ заперт предыдущим.'
      ],
      ['tf', 'Личный `GRANT` сильнее, чем `DENY` у роли', false, 'Любой DENY побеждает, откуда бы он ни пришёл.'],
      [
        'tf',
        'По маске можно вычислить настоящий оклад, если разрешено писать свои запросы',
        true,
        'WHERE сравнивает настоящие значения. Маска защищает от взгляда, а не от подбора.'
      ],
      [
        'tf',
        'TDE не даст сотруднику с правом SELECT прочитать таблицу',
        false,
        'Для того, кому чтение разрешено, сервер всё расшифровывает.'
      ],
      [
        'q',
        'У Аиды есть `EXECUTE` на процедуру, а прав на таблицу нет. Процедура читает таблицу того же владельца. Что будет?',
        ['Процедура отработает', 'Ошибка 229', 'Пустой ответ', 'Сервер попросит пароль'],
        'Это цепочка владения: владелец сам выставил таблицу за окно.'
      ],
      [
        'q',
        'Программе касс нужно читать клиентов и добавлять операции. Какие права дать?',
        ['Роль с SELECT на Clients и INSERT на Transactions', 'db_owner', 'sysadmin', 'db_datareader и db_datawriter'],
        'Минимум прав: украденный пароль программы не откроет лишнего.'
      ]
    ]
  },
  trainer: [
    {
      id: 't29-1', level: 1, title: 'Роль для поддержки', tags: ['ROLE', 'GRANT'], write: true,
      setup: 'CREATE USER sup1 WITHOUT LOGIN;\nCREATE USER sup2 WITHOUT LOGIN;',
      text: '<p>В поддержке два новых человека, пользователи <code>sup1</code> и <code>sup2</code> уже созданы. Заведите роль <code>Support</code>, включите в неё обоих и разрешите роли читать <code>Clients</code> и <code>Branches</code>.</p>',
      solution: 'CREATE ROLE Support;\n' +
        'ALTER ROLE Support ADD MEMBER sup1;\n' +
        'ALTER ROLE Support ADD MEMBER sup2;\n' +
        '\n' +
        'GRANT SELECT ON dbo.Clients TO Support;\n' +
        'GRANT SELECT ON dbo.Branches TO Support;',
      probe: [
        { sql: 'EXECUTE AS USER = \'sup1\'; SELECT name FROM sys.tables; REVERT;', msg: 'sup1 должен видеть две таблицы' },
        { sql: 'EXECUTE AS USER = \'sup2\'; SELECT name FROM sys.tables; REVERT;', msg: 'sup2 должен видеть две таблицы' },
        {
          sql: 'SELECT permission_name FROM sys.database_permissions WHERE grantee_principal_id IN (USER_ID(\'sup1\'), USER_ID(\'sup2\'));',
          msg: 'Права нужно выдать роли'
        }
      ],
      wrong: [
        'CREATE ROLE Support; ALTER ROLE Support ADD MEMBER sup1; GRANT SELECT ON dbo.Clients TO Support; GRANT SELECT ON dbo.Branches TO Support;',
        'CREATE ROLE Support; ALTER ROLE Support ADD MEMBER sup1; ALTER ROLE Support ADD MEMBER sup2; GRANT SELECT ON SCHEMA::dbo TO Support;'
      ],
      alsoOk: [
        'CREATE ROLE Support; GRANT SELECT ON Branches TO Support; GRANT SELECT ON Clients TO Support; EXEC sp_addrolemember \'Support\', \'sup1\'; EXEC sp_addrolemember \'Support\', \'sup2\';'
      ]
    },
    {
      id: 't29-2', level: 2, title: 'Наблюдатель за сервером', tags: ['LOGIN', 'права сервера'], write: true,
      text: '<p>Программа мониторинга смотрит на нагрузку сервера, данные банка ей не нужны. Создайте имя входа <code>mon_app</code> (пароль придумайте) и дайте ему одно право сервера — <code>VIEW SERVER STATE</code>. Пользователя в базе <code>Bank</code> не создавайте.</p>' +
        '<p>Права сервера выдают из базы <code>master</code>.</p>',
      solution: 'USE master;\nCREATE LOGIN mon_app WITH PASSWORD = N\'Glaz-Orla-2026\';\nGRANT VIEW SERVER STATE TO mon_app;',
      probe: [
        {
          sql: 'SELECT pr.name, p.state_desc, p.permission_name FROM sys.server_permissions p JOIN sys.server_principals pr ON pr.principal_id = p.grantee_principal_id WHERE pr.name = \'mon_app\';',
          msg: 'Права сервера у mon_app не те'
        },
        {
          sql: 'USE master; EXECUTE AS LOGIN = \'mon_app\'; SELECT IS_SRVROLEMEMBER(\'sysadmin\') AS IsAdmin, HAS_DBACCESS(\'Bank\') AS CanOpenBank; REVERT;',
          msg: 'Программа не должна быть администратором и открывать Bank'
        }
      ],
      wrong: [
        'CREATE LOGIN mon_app WITH PASSWORD = N\'Glaz-Orla-2026\'; ALTER SERVER ROLE sysadmin ADD MEMBER mon_app;',
        'USE master; CREATE LOGIN mon_app WITH PASSWORD = N\'Glaz-Orla-2026\';',
        'CREATE LOGIN mon_app WITH PASSWORD = N\'Glaz-Orla-2026\'; CREATE USER mon_app FOR LOGIN mon_app; USE master; GRANT VIEW SERVER STATE TO mon_app;'
      ],
      alsoOk: [
        'CREATE LOGIN mon_app WITH PASSWORD = \'Abcdef_12345\', CHECK_POLICY = ON; USE master; GRANT VIEW SERVER STATE TO [mon_app];'
      ]
    },
    {
      id: 't29-3', level: 2, title: 'Слабые входы', tags: ['sys.sql_logins'], write: true,
      setup: 'ALTER LOGIN sa ENABLE;\n' +
        'CREATE LOGIN app_web WITH PASSWORD = N\'Tulpan-7-Ozero\';\n' +
        'CREATE LOGIN old_app WITH PASSWORD = N\'12345\', CHECK_POLICY = OFF;\n' +
        'CREATE LOGIN test WITH PASSWORD = N\'test\', CHECK_POLICY = OFF;\n' +
        'CREATE LOGIN petrov WITH PASSWORD = N\'1\', CHECK_POLICY = OFF;\n' +
        'ALTER LOGIN petrov DISABLE;',
      text: '<p>Выведите имена входа SQL Server (<code>name</code>), которые <b>включены</b> и при этом нарушают хотя бы одно правило:</p>' +
        '<ul><li>это <code>sa</code> — он должен быть отключён;</li>' +
        '<li>у входа выключена проверка пароля (<code>is_policy_checked = 0</code>).</li></ul>' +
        '<p>Всё нужное есть в <code>sys.sql_logins</code>.</p>',
      solution: 'SELECT name\n' +
        'FROM sys.sql_logins\n' +
        'WHERE is_disabled = 0\n' +
        '  AND (name = \'sa\' OR is_policy_checked = 0);',
      check: { result: true, names: true },
      hint: 'Два условия через OR возьмите в скобки: включён И (sa ИЛИ без проверки).',
      wrong: [
        'SELECT name FROM sys.sql_logins WHERE is_disabled = 0 AND name = \'sa\' OR is_policy_checked = 0;',
        'SELECT name FROM sys.sql_logins WHERE is_disabled = 0 AND is_policy_checked = 0;',
        'SELECT name FROM sys.sql_logins WHERE is_disabled = 0;'
      ],
      alsoOk: [
        'SELECT name FROM sys.sql_logins WHERE is_disabled = 0 AND name = \'sa\' UNION SELECT name FROM sys.sql_logins WHERE is_disabled = 0 AND is_policy_checked = 0;'
      ]
    },
    {
      id: 't29-4', level: 2, title: 'Открыто всем', tags: ['REVOKE', 'public'], write: true,
      setup: 'CREATE USER hr1 WITHOUT LOGIN;\n' +
        'CREATE USER kas1 WITHOUT LOGIN;\n' +
        'CREATE ROLE HrDept;\n' +
        'ALTER ROLE HrDept ADD MEMBER hr1;\n' +
        'GRANT SELECT ON dbo.Employees TO public;\n' +
        'GRANT SELECT ON dbo.Branches TO public;',
      text: '<p>Кто-то выдал право читать <code>Employees</code> роли <code>public</code>, и оклады видит вся база. Исправьте: читать <code>Employees</code> должна только роль <code>HrDept</code> (она уже есть). Доступ всех к <code>Branches</code> оставьте. Запреты <code>DENY</code> не используйте: они закроют таблицу и кадрам.</p>',
      solution: 'REVOKE SELECT ON dbo.Employees FROM public;\nGRANT SELECT ON dbo.Employees TO HrDept;',
      probe: [
        { sql: 'EXECUTE AS USER = \'kas1\'; SELECT name FROM sys.tables; REVERT;', msg: 'Кассир должен видеть только Branches' },
        { sql: 'EXECUTE AS USER = \'hr1\'; SELECT COUNT(*) AS Cnt FROM Employees; REVERT;', msg: 'Кадры должны читать сотрудников' }
      ],
      wrong: [
        'DENY SELECT ON dbo.Employees TO public; GRANT SELECT ON dbo.Employees TO HrDept;',
        'REVOKE SELECT ON dbo.Employees FROM public;',
        'GRANT SELECT ON dbo.Employees TO HrDept;'
      ],
      alsoOk: ['GRANT SELECT ON OBJECT::dbo.Employees TO HrDept; REVOKE SELECT ON OBJECT::dbo.Employees TO public CASCADE;']
    },
    {
      id: 't29-5', level: 3, title: 'Колл-центр', tags: ['права на столбцы'], write: true,
      setup: 'CREATE ROLE CallCenter;\nCREATE USER call1 WITHOUT LOGIN;\nALTER ROLE CallCenter ADD MEMBER call1;',
      text: '<p>Роль <code>CallCenter</code> обзванивает клиентов. В таблице <code>Clients</code> ей можно:</p>' +
        '<ul><li>читать <code>ClientID</code>, <code>LastName</code>, <code>FirstName</code>, <code>Phone</code>, <code>Email</code>;</li>' +
        '<li>менять <code>Phone</code> и <code>Email</code>.</li></ul>' +
        '<p>Дату рождения, город и остальное показывать нельзя. Выдайте права на столбцы, без <code>DENY</code>.</p>',
      solution: 'GRANT SELECT ON dbo.Clients (ClientID, LastName, FirstName, Phone, Email) TO CallCenter;\nGRANT UPDATE ON dbo.Clients (Phone, Email) TO CallCenter;',
      probe: [
        {
          sql: 'EXECUTE AS USER = \'call1\'; UPDATE Clients SET Phone = \'+996555000003\', Email = \'new@mail.kg\' WHERE ClientID = 3; SELECT ClientID, LastName, FirstName, Phone, Email FROM Clients WHERE ClientID <= 5; REVERT;',
          msg: 'Колл-центр должен читать пять столбцов и менять два'
        },
        { sql: 'EXECUTE AS USER = \'call1\'; SELECT BirthDate FROM Clients;', msg: 'Дату рождения показывать нельзя' },
        { sql: 'EXECUTE AS USER = \'call1\'; UPDATE Clients SET LastName = N\'?\' WHERE ClientID = 3;', msg: 'Фамилию менять нельзя' }
      ],
      wrong: [
        'GRANT SELECT ON dbo.Clients TO CallCenter; GRANT UPDATE ON dbo.Clients (Phone, Email) TO CallCenter;',
        'GRANT UPDATE ON dbo.Clients (Phone, Email) TO CallCenter;',
        'GRANT SELECT, UPDATE ON dbo.Clients (ClientID, LastName, FirstName, Phone, Email) TO CallCenter;'
      ],
      alsoOk: [
        'GRANT SELECT (ClientID, LastName, FirstName, Phone, Email), UPDATE (Phone, Email) ON OBJECT::dbo.Clients TO CallCenter;'
      ]
    },
    {
      id: 't29-6', level: 3, title: 'Кому можно всё', tags: ['sys.server_role_members', 'JOIN'], write: true,
      setup: 'CREATE LOGIN old_app WITH PASSWORD = N\'Tulpan-7-Ozero\';\n' +
        'CREATE LOGIN petrov WITH PASSWORD = N\'Tulpan-8-Ozero\';\n' +
        'CREATE LOGIN backup_op WITH PASSWORD = N\'Tulpan-9-Ozero\';\n' +
        'CREATE LOGIN [BANK\\dba_users] FROM WINDOWS;\n' +
        'ALTER SERVER ROLE sysadmin ADD MEMBER old_app;\n' +
        'ALTER SERVER ROLE sysadmin ADD MEMBER petrov;\n' +
        'ALTER SERVER ROLE sysadmin ADD MEMBER [BANK\\dba_users];\n' +
        'ALTER SERVER ROLE dbcreator ADD MEMBER backup_op;\n' +
        'ALTER LOGIN petrov DISABLE;',
      text: '<p>Выведите <b>действующих</b> администраторов сервера: участников роли <code>sysadmin</code>, которые не отключены. Служебные входы, чьё имя начинается с <code>NT SERVICE</code>, не нужны. Столбцы: <code>MemberName</code> — имя, <code>TypeDesc</code> — вид входа (<code>type_desc</code>).</p>',
      solution: 'SELECT m.name AS MemberName, m.type_desc AS TypeDesc\n' +
        'FROM sys.server_role_members x\n' +
        'JOIN sys.server_principals r ON r.principal_id = x.role_principal_id\n' +
        'JOIN sys.server_principals m ON m.principal_id = x.member_principal_id\n' +
        'WHERE r.name = \'sysadmin\'\n' +
        '  AND m.is_disabled = 0\n' +
        '  AND m.name NOT LIKE \'NT SERVICE%\';',
      check: { result: true, names: true },
      hint: 'sys.server_principals нужна дважды: для имени роли и для имени участника.',
      wrong: [
        'SELECT m.name AS MemberName, m.type_desc AS TypeDesc FROM sys.server_role_members x JOIN sys.server_principals r ON r.principal_id = x.role_principal_id JOIN sys.server_principals m ON m.principal_id = x.member_principal_id WHERE m.is_disabled = 0 AND m.name NOT LIKE \'NT SERVICE%\';',
        'SELECT m.name AS MemberName, m.type_desc AS TypeDesc FROM sys.server_role_members x JOIN sys.server_principals r ON r.principal_id = x.role_principal_id JOIN sys.server_principals m ON m.principal_id = x.member_principal_id WHERE r.name = \'sysadmin\' AND m.name NOT LIKE \'NT SERVICE%\';'
      ],
      alsoOk: [
        'SELECT name AS MemberName, type_desc AS TypeDesc FROM sys.server_principals WHERE IS_SRVROLEMEMBER(\'sysadmin\', name) = 1 AND is_disabled = 0 AND name NOT LIKE \'NT SERVICE%\';'
      ]
    },
    {
      id: 't29-7', level: 4, title: 'Витрина для подрядчика', tags: ['SCHEMA', 'цепочка владения'], write: true,
      setup: 'CREATE SCHEMA rep;\n' +
        'GO\n' +
        'CREATE VIEW rep.BranchTotals AS\n' +
        'SELECT b.BranchName, COUNT(*) AS ClientsCnt\n' +
        'FROM dbo.Clients c\n' +
        'JOIN dbo.Branches b ON b.BranchID = c.BranchID\n' +
        'GROUP BY b.BranchName;\n' +
        'GO\n' +
        'CREATE VIEW rep.LoansByStatus AS\n' +
        'SELECT Status, COUNT(*) AS LoansCnt FROM dbo.Loans GROUP BY Status;\n' +
        'GO\n' +
        'CREATE USER ext1 WITHOUT LOGIN;\n' +
        'CREATE USER ext2 WITHOUT LOGIN;\n' +
        'ALTER ROLE db_datareader ADD MEMBER ext1;\n' +
        'ALTER ROLE db_datareader ADD MEMBER ext2;',
      text: '<p>Подрядчикам <code>ext1</code> и <code>ext2</code> нужны только готовые итоги. Для них сделали представления (сохранённые запросы, которые читаются как таблицы) в схеме <code>rep</code>. Но пользователей по привычке включили в <code>db_datareader</code>, и они видят всё.</p>' +
        '<ol><li>Исключите обоих из <code>db_datareader</code>.</li>' +
        '<li>Создайте роль <code>Contractors</code>, включите их в неё и дайте роли читать <b>всю схему</b> <code>rep</code>: новые представления должны открываться сами.</li></ol>',
      solution: 'ALTER ROLE db_datareader DROP MEMBER ext1;\n' +
        'ALTER ROLE db_datareader DROP MEMBER ext2;\n' +
        '\n' +
        'CREATE ROLE Contractors;\n' +
        'ALTER ROLE Contractors ADD MEMBER ext1;\n' +
        'ALTER ROLE Contractors ADD MEMBER ext2;\n' +
        '\n' +
        'GRANT SELECT ON SCHEMA::rep TO Contractors;',
      probe: [
        { sql: 'EXECUTE AS USER = \'ext1\'; SELECT * FROM rep.BranchTotals; REVERT;', msg: 'Итоги должны открываться' },
        { sql: 'EXECUTE AS USER = \'ext1\'; SELECT COUNT(*) AS Cnt FROM dbo.Clients;', msg: 'Таблица клиентов должна быть закрыта' },
        { sql: 'EXECUTE AS USER = \'ext2\'; SELECT COUNT(*) AS Cnt FROM dbo.Accounts;', msg: 'ext2 тоже не должен видеть таблицы' },
        {
          sql: 'CREATE VIEW rep.NewOne AS SELECT COUNT(*) AS Cnt FROM dbo.Accounts;\nGO\nEXECUTE AS USER = \'ext2\'; SELECT Cnt FROM rep.NewOne; REVERT;',
          msg: 'Новое представление в схеме rep должно открыться само'
        }
      ],
      wrong: [
        'CREATE ROLE Contractors; ALTER ROLE Contractors ADD MEMBER ext1; ALTER ROLE Contractors ADD MEMBER ext2; GRANT SELECT ON SCHEMA::rep TO Contractors;',
        'ALTER ROLE db_datareader DROP MEMBER ext1; ALTER ROLE db_datareader DROP MEMBER ext2; CREATE ROLE Contractors; ALTER ROLE Contractors ADD MEMBER ext1; ALTER ROLE Contractors ADD MEMBER ext2; GRANT SELECT ON rep.BranchTotals TO Contractors; GRANT SELECT ON rep.LoansByStatus TO Contractors;',
        'ALTER ROLE db_datareader DROP MEMBER ext1; ALTER ROLE db_datareader DROP MEMBER ext2; CREATE ROLE Contractors; ALTER ROLE Contractors ADD MEMBER ext1; ALTER ROLE Contractors ADD MEMBER ext2; GRANT SELECT ON SCHEMA::rep TO Contractors; GRANT SELECT ON SCHEMA::dbo TO Contractors;'
      ],
      alsoOk: [
        'EXEC sp_droprolemember \'db_datareader\', \'ext1\'; EXEC sp_droprolemember \'db_datareader\', \'ext2\'; CREATE ROLE Contractors; GRANT SELECT ON SCHEMA::rep TO Contractors; EXEC sp_addrolemember \'Contractors\', \'ext1\'; EXEC sp_addrolemember \'Contractors\', \'ext2\';'
      ]
    },
    {
      id: 't29-8', level: 5, title: 'Оклады под присмотром', tags: ['маска', 'UNMASK', 'аудит'], write: true,
      setup: 'CREATE ROLE HrDept;\n' +
        'CREATE ROLE Directors;\n' +
        'CREATE USER hr1 WITHOUT LOGIN;\n' +
        'CREATE USER dir1 WITHOUT LOGIN;\n' +
        'CREATE USER kas1 WITHOUT LOGIN;\n' +
        'ALTER ROLE HrDept ADD MEMBER hr1;\n' +
        'ALTER ROLE Directors ADD MEMBER dir1;\n' +
        'USE master;\n' +
        'CREATE SERVER AUDIT BankAudit TO FILE (FILEPATH = \'C:\\SQL\\Audit\\\');\n' +
        'ALTER SERVER AUDIT BankAudit WITH (STATE = ON);',
      text: '<p>Правила для таблицы <code>Employees</code>:</p>' +
        '<ul><li>роли <code>HrDept</code> и <code>Directors</code> читают таблицу, остальные — нет;</li>' +
        '<li>столбец <code>Salary</code> закрыт маской <code>default()</code>;</li>' +
        '<li>кадры (<code>HrDept</code>) видят настоящие оклады, директора — маску; право видеть под маской выдайте <b>только на столбец</b> <code>Salary</code>;</li>' +
        '<li>каждое чтение таблицы записывается: спецификация <code>WatchSalary</code> для аудита <code>BankAudit</code> (он уже работает), действие <code>SELECT</code>, все пользователи.</li></ul>',
      solution: 'GRANT SELECT ON dbo.Employees TO HrDept;\n' +
        'GRANT SELECT ON dbo.Employees TO Directors;\n' +
        '\n' +
        'ALTER TABLE dbo.Employees ALTER COLUMN Salary\n' +
        '    ADD MASKED WITH (FUNCTION = \'default()\');\n' +
        'GRANT UNMASK ON dbo.Employees (Salary) TO HrDept;\n' +
        '\n' +
        'CREATE DATABASE AUDIT SPECIFICATION WatchSalary\n' +
        'FOR SERVER AUDIT BankAudit\n' +
        'ADD (SELECT ON dbo.Employees BY public)\n' +
        'WITH (STATE = ON);',
      probe: [
        {
          sql: 'EXECUTE AS USER = \'hr1\'; SELECT EmployeeID, Salary FROM Employees; REVERT;',
          msg: 'Кадры должны видеть настоящие оклады'
        },
        { sql: 'EXECUTE AS USER = \'dir1\'; SELECT EmployeeID, Salary FROM Employees; REVERT;', msg: 'Директора должны видеть маску' },
        {
          sql: 'SELECT action_id, database_principal_name, object_name FROM sys.fn_get_audit_file(\'C:\\SQL\\Audit\\*.sqlaudit\', DEFAULT, DEFAULT);',
          msg: 'Оба чтения должны попасть в журнал аудита'
        },
        {
          sql: 'SELECT p.class_desc, OBJECT_NAME(p.major_id) AS ObjectName, CASE WHEN p.minor_id > 0 THEN 1 ELSE 0 END AS OnColumn FROM sys.database_permissions p WHERE p.permission_name = \'UNMASK\';',
          msg: 'UNMASK нужно выдать на столбец'
        },
        { sql: 'EXECUTE AS USER = \'kas1\'; SELECT COUNT(*) AS Cnt FROM Employees;', msg: 'Остальным таблица закрыта' }
      ],
      hint: 'Четыре темы урока подряд: GRANT, маска, UNMASK на столбец, спецификация аудита.',
      wrong: [
        'GRANT SELECT ON dbo.Employees TO HrDept; GRANT SELECT ON dbo.Employees TO Directors; ALTER TABLE dbo.Employees ALTER COLUMN Salary ADD MASKED WITH (FUNCTION = \'default()\'); GRANT UNMASK TO HrDept; CREATE DATABASE AUDIT SPECIFICATION WatchSalary FOR SERVER AUDIT BankAudit ADD (SELECT ON dbo.Employees BY public) WITH (STATE = ON);',
        'GRANT SELECT ON dbo.Employees TO HrDept; GRANT SELECT ON dbo.Employees TO Directors; ALTER TABLE dbo.Employees ALTER COLUMN Salary ADD MASKED WITH (FUNCTION = \'default()\'); GRANT UNMASK ON dbo.Employees (Salary) TO HrDept; CREATE DATABASE AUDIT SPECIFICATION WatchSalary FOR SERVER AUDIT BankAudit ADD (SELECT ON dbo.Employees BY public);',
        'GRANT SELECT ON dbo.Employees TO HrDept; DENY SELECT ON dbo.Employees (Salary) TO Directors; GRANT SELECT ON dbo.Employees TO Directors; CREATE DATABASE AUDIT SPECIFICATION WatchSalary FOR SERVER AUDIT BankAudit ADD (SELECT ON dbo.Employees BY public) WITH (STATE = ON);'
      ],
      alsoOk: [
        'CREATE DATABASE AUDIT SPECIFICATION WatchSalary FOR SERVER AUDIT BankAudit ADD (SELECT ON OBJECT::dbo.Employees BY public) WITH (STATE = OFF); ALTER DATABASE AUDIT SPECIFICATION WatchSalary WITH (STATE = ON); ALTER TABLE Employees ALTER COLUMN Salary ADD MASKED WITH (FUNCTION = \'default()\'); GRANT SELECT ON Employees TO HrDept, Directors; GRANT UNMASK ON Employees(Salary) TO HrDept;'
      ]
    }
  ],
  exam: [
    {
      id: 'ex-m29-1', pts: 2, title: 'Вход для программы карт', write: true,
      text: '<p>Новая программа карт подключается к серверу со своим паролем. Настройте ей доступ:</p>' +
        '<ul><li>имя входа <code>app_cards</code>, база по умолчанию <code>Bank</code>, пароль придумайте;</li>' +
        '<li>пользователь <code>app_cards</code> в базе <code>Bank</code>;</li>' +
        '<li>роль <code>CardsApp</code>, в которую он входит: читать <code>Accounts</code>, читать и добавлять строки в <code>Transactions</code>.</li></ul>' +
        '<p>Ничего лишнего программа уметь не должна. Права выдайте роли.</p>',
      solution: 'CREATE LOGIN app_cards WITH PASSWORD = N\'Karta-Mira-2026\', DEFAULT_DATABASE = Bank;\n' +
        'GO\n' +
        '\n' +
        'CREATE USER app_cards FOR LOGIN app_cards;\n' +
        'CREATE ROLE CardsApp;\n' +
        'ALTER ROLE CardsApp ADD MEMBER app_cards;\n' +
        '\n' +
        'GRANT SELECT ON dbo.Accounts TO CardsApp;\n' +
        'GRANT SELECT, INSERT ON dbo.Transactions TO CardsApp;',
      probe: [
        {
          sql: 'SELECT name, default_database_name, is_disabled FROM sys.sql_logins WHERE name = \'app_cards\';',
          msg: 'Имена входа не такие, как в задании'
        },
        {
          sql: 'EXECUTE AS LOGIN = \'app_cards\'; SELECT name FROM sys.tables; REVERT;',
          msg: 'Программа должна видеть ровно две таблицы'
        },
        {
          sql: 'EXECUTE AS LOGIN = \'app_cards\'; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status) VALUES (510217, 1002, \'20261102 11:30\', 50, N\'Комиссия\', N\'Терминал\', N\'Проведена\'); SELECT COUNT(*) AS Cnt FROM Transactions; REVERT;',
          msg: 'Программа должна добавлять операции'
        },
        {
          sql: 'EXECUTE AS LOGIN = \'app_cards\'; DELETE FROM Transactions WHERE TransactionID = 510217;',
          msg: 'Удалять операции нельзя'
        },
        {
          sql: 'SELECT permission_name FROM sys.database_permissions WHERE grantee_principal_id = USER_ID(\'app_cards\');',
          msg: 'Права нужно выдать роли, а не пользователю'
        }
      ],
      explain: '<p>Доступ собирается из четырёх звеньев: имя входа пускает на сервер, пользователь — в базу, роль хранит права, членство связывает их. Готовые <code>db_datareader</code> и <code>db_datawriter</code> открыли бы программе все таблицы, включая оклады.</p>',
      wrong: [
        'CREATE LOGIN app_cards WITH PASSWORD = N\'Karta-Mira-2026\', DEFAULT_DATABASE = Bank; CREATE USER app_cards FOR LOGIN app_cards; CREATE ROLE CardsApp; ALTER ROLE CardsApp ADD MEMBER app_cards; ALTER ROLE db_datareader ADD MEMBER CardsApp; ALTER ROLE db_datawriter ADD MEMBER CardsApp;',
        'CREATE LOGIN app_cards WITH PASSWORD = N\'Karta-Mira-2026\', DEFAULT_DATABASE = Bank; CREATE USER app_cards FOR LOGIN app_cards; GRANT SELECT ON dbo.Accounts TO app_cards; GRANT SELECT, INSERT ON dbo.Transactions TO app_cards;',
        'CREATE LOGIN app_cards WITH PASSWORD = N\'Karta-Mira-2026\', DEFAULT_DATABASE = Bank; CREATE USER app_cards FOR LOGIN app_cards; CREATE ROLE CardsApp; GRANT SELECT ON dbo.Accounts TO CardsApp; GRANT SELECT, INSERT ON dbo.Transactions TO CardsApp;'
      ],
      alsoOk: [
        'USE master; CREATE LOGIN [app_cards] WITH PASSWORD = \'Qazwsx_98765\', DEFAULT_DATABASE = [Bank], CHECK_POLICY = ON; USE Bank; CREATE ROLE CardsApp; GRANT INSERT ON Transactions TO CardsApp; GRANT SELECT ON Transactions TO CardsApp; GRANT SELECT ON Accounts TO CardsApp; CREATE USER app_cards; EXEC sp_addrolemember \'CardsApp\', \'app_cards\';'
      ]
    },
    {
      id: 'ex-m29-2', pts: 2, title: 'Аналитики без лишнего', write: true,
      setup: 'CREATE ROLE Analysts;\n' +
        'CREATE USER timur WITHOUT LOGIN;\n' +
        'CREATE USER anna WITHOUT LOGIN;\n' +
        'ALTER ROLE Analysts ADD MEMBER timur;\n' +
        'ALTER ROLE Analysts ADD MEMBER anna;\n' +
        'ALTER ROLE db_owner ADD MEMBER timur;\n' +
        'DENY SELECT ON dbo.Loans TO anna;',
      text: '<p>Роль <code>Analysts</code> пока пустая: Тимур работает через <code>db_owner</code>, а у Анны остался старый личный запрет на <code>Loans</code>. Приведите всё к одному правилу: аналитики читают <b>всю</b> схему <code>dbo</code>, кроме столбцов <code>Phone</code> и <code>Email</code> таблицы <code>Clients</code>, и ничего не меняют. Лишнее членство и личный запрет уберите, новые права выдавайте только роли.</p>',
      solution: 'ALTER ROLE db_owner DROP MEMBER timur;\n' +
        'REVOKE SELECT ON dbo.Loans TO anna;\n' +
        '\n' +
        'GRANT SELECT ON SCHEMA::dbo TO Analysts;\n' +
        'DENY SELECT ON dbo.Clients (Phone, Email) TO Analysts;',
      probe: [
        {
          sql: 'EXECUTE AS USER = \'timur\'; SELECT ClientID, LastName FROM Clients; REVERT;',
          msg: 'Клиенты без телефона и почты должны читаться'
        },
        { sql: 'EXECUTE AS USER = \'anna\'; SELECT COUNT(*) AS Cnt FROM Loans; REVERT;', msg: 'Анна должна читать кредиты' },
        { sql: 'EXECUTE AS USER = \'timur\'; SELECT Phone FROM Clients;', msg: 'Телефоны должны быть закрыты' },
        { sql: 'EXECUTE AS USER = \'anna\'; SELECT Email FROM Clients;', msg: 'Почта должна быть закрыта' },
        { sql: 'EXECUTE AS USER = \'timur\'; DELETE FROM ImportRaw;', msg: 'Менять данные аналитикам нельзя' },
        {
          sql: 'SELECT pr.name, p.state_desc, p.permission_name FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id WHERE pr.name IN (\'timur\', \'anna\') AND p.permission_name <> \'CONNECT\';',
          msg: 'Личных записей у Тимура и Анны быть не должно'
        }
      ],
      explain: '<p>Право на схему сразу открывает все таблицы, а <code>DENY</code> на столбцы закрывает два из них. Личный запрет снимает <code>REVOKE</code>: новый <code>GRANT</code> Анне оставил бы личную запись. Пока Тимур в <code>db_owner</code>, он может менять данные, что бы ни было написано у роли.</p>',
      wrong: [
        'REVOKE SELECT ON dbo.Loans TO anna; GRANT SELECT ON SCHEMA::dbo TO Analysts; DENY SELECT ON dbo.Clients (Phone, Email) TO Analysts;',
        'ALTER ROLE db_owner DROP MEMBER timur; GRANT SELECT ON dbo.Loans TO anna; GRANT SELECT ON SCHEMA::dbo TO Analysts; DENY SELECT ON dbo.Clients (Phone, Email) TO Analysts;',
        'ALTER ROLE db_owner DROP MEMBER timur; REVOKE SELECT ON dbo.Loans TO anna; GRANT SELECT ON SCHEMA::dbo TO Analysts; DENY SELECT ON dbo.Clients TO Analysts;'
      ],
      alsoOk: [
        'REVOKE SELECT ON OBJECT::dbo.Loans FROM anna; EXEC sp_droprolemember \'db_owner\', \'timur\'; ALTER ROLE db_datareader ADD MEMBER Analysts; DENY SELECT (Email, Phone) ON dbo.Clients TO Analysts;'
      ]
    },
    {
      id: 'ex-m29-3', pts: 2, title: 'Кто может тронуть деньги', write: true,
      setup: 'CREATE ROLE Cashiers;\n' +
        'CREATE ROLE Auditors;\n' +
        'CREATE USER vendor WITHOUT LOGIN;\n' +
        'CREATE USER aida WITHOUT LOGIN;\n' +
        'GRANT SELECT, INSERT ON dbo.Transactions TO Cashiers;\n' +
        'GRANT SELECT ON dbo.Accounts TO Cashiers;\n' +
        'GRANT SELECT ON dbo.Accounts TO Auditors;\n' +
        'GRANT UPDATE, DELETE ON dbo.Accounts TO vendor;\n' +
        'DENY UPDATE ON dbo.Accounts TO aida;\n' +
        'GRANT UPDATE ON dbo.Clients TO aida;',
      text: '<p>Проверка спрашивает: кому выдано право <b>менять</b> таблицы <code>Accounts</code> и <code>Transactions</code>? По <code>sys.database_permissions</code> и <code>sys.database_principals</code> выведите записи, где право <code>INSERT</code>, <code>UPDATE</code> или <code>DELETE</code> на одну из этих двух таблиц <b>разрешено</b>. Столбцы: <code>Who</code> — имя роли или пользователя, <code>PermissionName</code>, <code>TableName</code> — имя таблицы (<code>OBJECT_NAME(major_id)</code>).</p>',
      solution: 'SELECT pr.name AS Who,\n' +
        '       p.permission_name AS PermissionName,\n' +
        '       OBJECT_NAME(p.major_id) AS TableName\n' +
        'FROM sys.database_permissions p\n' +
        'JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id\n' +
        'WHERE p.state_desc = \'GRANT\'\n' +
        '  AND p.permission_name IN (\'INSERT\', \'UPDATE\', \'DELETE\')\n' +
        '  AND p.major_id IN (OBJECT_ID(\'dbo.Accounts\'), OBJECT_ID(\'dbo.Transactions\'));',
      check: { result: true, names: true },
      explain: '<p>Каждая запись о праве хранит, кому (<code>grantee_principal_id</code>), что и на какой объект (<code>major_id</code>). Без условия на <code>state_desc</code> в список попал бы запрет Аиды, а он означает обратное.</p>',
      wrong: [
        'SELECT pr.name AS Who, p.permission_name AS PermissionName, OBJECT_NAME(p.major_id) AS TableName FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id WHERE p.permission_name IN (\'INSERT\', \'UPDATE\', \'DELETE\') AND p.major_id IN (OBJECT_ID(\'dbo.Accounts\'), OBJECT_ID(\'dbo.Transactions\'));',
        'SELECT pr.name AS Who, p.permission_name AS PermissionName, OBJECT_NAME(p.major_id) AS TableName FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id WHERE p.state_desc = \'GRANT\' AND p.permission_name IN (\'INSERT\', \'UPDATE\', \'DELETE\');',
        'SELECT pr.name AS Who, p.permission_name AS PermissionName, OBJECT_NAME(p.major_id) AS TableName FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id WHERE p.state_desc = \'GRANT\' AND p.major_id IN (OBJECT_ID(\'dbo.Accounts\'), OBJECT_ID(\'dbo.Transactions\'));'
      ],
      alsoOk: [
        'SELECT USER_NAME(p.grantee_principal_id) AS Who, p.permission_name AS PermissionName, OBJECT_NAME(p.major_id) AS TableName FROM sys.database_permissions p WHERE p.state <> \'D\' AND p.permission_name <> \'SELECT\' AND OBJECT_NAME(p.major_id) IN (\'Accounts\', \'Transactions\');'
      ]
    },
    {
      id: 'ex-m29-4', pts: 2, title: 'Операторы филиалов', write: true,
      setup: 'CREATE SCHEMA sec;\n' +
        'GO\n' +
        'CREATE TABLE sec.UserBranch (UserName sysname NOT NULL, BranchID int NOT NULL);\n' +
        'INSERT INTO sec.UserBranch (UserName, BranchID) VALUES (N\'op_osh\', 4), (N\'op_talas\', 8);\n' +
        'CREATE ROLE Operators;\n' +
        'CREATE USER op_osh WITHOUT LOGIN;\n' +
        'CREATE USER op_talas WITHOUT LOGIN;\n' +
        'ALTER ROLE Operators ADD MEMBER op_osh;\n' +
        'ALTER ROLE Operators ADD MEMBER op_talas;\n' +
        'GRANT SELECT ON dbo.Clients TO Operators;\n' +
        'GO\n' +
        'CREATE FUNCTION sec.fn_Branch (@BranchID int)\n' +
        'RETURNS TABLE\n' +
        'WITH SCHEMABINDING\n' +
        'AS\n' +
        'RETURN SELECT 1 AS Allowed\n' +
        '       WHERE USER_NAME() = N\'dbo\'\n' +
        '          OR EXISTS (SELECT 1 FROM sec.UserBranch u\n' +
        '                     WHERE u.UserName = USER_NAME() AND u.BranchID = @BranchID);',
      text: '<p>Операторы (роль <code>Operators</code>) читают таблицу <code>Clients</code>. Сделайте так:</p>' +
        '<ul><li>каждый видит клиентов <b>только своего филиала</b>. Функция-условие <code>sec.fn_Branch(@BranchID)</code> готова; создайте включённую политику <code>sec.ClientsPolicy</code>, которая прячет чужие строки;</li>' +
        '<li>дата рождения <code>BirthDate</code> закрыта полной маской <code>default()</code>;</li>' +
        '<li>телефон <code>Phone</code> показан так: первые четыре символа, шесть звёздочек, последние три.</li></ul>',
      solution: 'CREATE SECURITY POLICY sec.ClientsPolicy\n' +
        '    ADD FILTER PREDICATE sec.fn_Branch(BranchID) ON dbo.Clients\n' +
        'WITH (STATE = ON);\n' +
        'GO\n' +
        '\n' +
        'ALTER TABLE dbo.Clients ALTER COLUMN BirthDate\n' +
        '    ADD MASKED WITH (FUNCTION = \'default()\');\n' +
        'ALTER TABLE dbo.Clients ALTER COLUMN Phone\n' +
        '    ADD MASKED WITH (FUNCTION = \'partial(4, "******", 3)\');',
      probe: [
        {
          sql: 'EXECUTE AS USER = \'op_talas\'; SELECT ClientID, BranchID, BirthDate, Phone FROM Clients; REVERT;',
          msg: 'Оператор Таласа должен видеть только свой филиал и маски'
        },
        {
          sql: 'EXECUTE AS USER = \'op_osh\'; SELECT COUNT(*) AS Cnt, MIN(BranchID) AS MinBranch, MAX(BranchID) AS MaxBranch FROM Clients; REVERT;',
          msg: 'Оператор Оша должен видеть только филиал 4'
        },
        { sql: 'SELECT COUNT(*) AS Cnt FROM Clients;', msg: 'Администратор должен видеть всех' }
      ],
      explain: '<p>Политика решает, какие <b>строки</b> увидит человек, маска — в каком виде он увидит <b>столбец</b>. Вместе они дают оператору ровно его клиентов и ровно столько сведений, сколько нужно для звонка. Программу менять не пришлось: <code>SELECT</code> остался прежним.</p>',
      wrong: [
        'ALTER TABLE dbo.Clients ALTER COLUMN BirthDate ADD MASKED WITH (FUNCTION = \'default()\'); ALTER TABLE dbo.Clients ALTER COLUMN Phone ADD MASKED WITH (FUNCTION = \'partial(4, "******", 3)\');',
        'CREATE SECURITY POLICY sec.ClientsPolicy ADD FILTER PREDICATE sec.fn_Branch(BranchID) ON dbo.Clients WITH (STATE = OFF);\n' +
          'GO\n' +
          'ALTER TABLE dbo.Clients ALTER COLUMN BirthDate ADD MASKED WITH (FUNCTION = \'default()\'); ALTER TABLE dbo.Clients ALTER COLUMN Phone ADD MASKED WITH (FUNCTION = \'partial(4, "******", 3)\');',
        'CREATE SECURITY POLICY sec.ClientsPolicy ADD FILTER PREDICATE sec.fn_Branch(BranchID) ON dbo.Clients WITH (STATE = ON);\n' +
          'GO\n' +
          'ALTER TABLE dbo.Clients ALTER COLUMN BirthDate ADD MASKED WITH (FUNCTION = \'default()\'); ALTER TABLE dbo.Clients ALTER COLUMN Phone ADD MASKED WITH (FUNCTION = \'partial(3, "******", 4)\');'
      ],
      alsoOk: [
        'ALTER TABLE Clients ALTER COLUMN Phone ADD MASKED WITH (FUNCTION = \'partial(4,"******",3)\'); ALTER TABLE Clients ALTER COLUMN BirthDate ADD MASKED WITH (FUNCTION = \'default()\');\n' +
          'GO\n' +
          'CREATE SECURITY POLICY sec.ClientsPolicy ADD FILTER PREDICATE sec.fn_Branch(BranchID) ON dbo.Clients, ADD BLOCK PREDICATE sec.fn_Branch(BranchID) ON dbo.Clients;'
      ]
    }
  ]
});
