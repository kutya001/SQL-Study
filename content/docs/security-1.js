/* Справочник, раздел «Безопасность», часть 1: логины, пользователи, роли, права.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js security */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/';
  function A(d) { d.cat = 'security'; d.link = L + d.page; delete d.page; DOCS.add(d); }
  var ST = 't-sql/statements/', SEC = 'relational-databases/security/';

  A({ id: 'security-model', order: 1, title: 'Модель безопасности: логин, пользователь, роль, право', aka: ['как устроены права', 'login и user', 'чем логин отличается от пользователя', 'дать доступ к базе', 'завести человека'],
    short: 'Кто входит на сервер, кем он становится в базе и откуда берутся его права',
    syntax: `ЛОГИН (сервер)  →  ПОЛЬЗОВАТЕЛЬ (база)  →  РОЛЬ  →  ПРАВА на схему, таблицу, процедуру

CREATE LOGIN …        -- 1. впустить на сервер
CREATE USER … FOR LOGIN …   -- 2. впустить в базу
ALTER ROLE … ADD MEMBER …   -- 3. дать роль
GRANT … ON … TO роль        -- 4. роли — права`,
    params: [
      ['Логин (login)', 'пропуск в здание: вход на сервер. Живёт в <code>master</code>'],
      ['Пользователь (user)', 'пропуск в комнату: доступ в одну базу. Живёт в самой базе, связан с логином номером SID'],
      ['Роль (role)', 'должность: права дают ей, а людей в неё добавляют'],
      ['Право (permission)', 'что можно: <code>SELECT</code>, <code>EXECUTE</code>, <code>ALTER</code>…'],
      ['Объект права (securable)', 'на что: сервер, база, схема, таблица, столбец']
    ],
    body: `<p>Право складывается из всего, что дано самому человеку и всем его ролям. Запрет <code>DENY</code> в любой из них сильнее разрешения.</p>
<p>По умолчанию нельзя ничего: логин без пользователя в базу не войдёт (ошибка 916), пользователь без прав не прочитает таблицу (ошибка 229).</p>`,
    examples: [
      { h: 'Завести кассира от начала до конца', write: true, sql: `CREATE LOGIN kassir1 WITH PASSWORD = N'Tulpan-7-Ozero', DEFAULT_DATABASE = Bank;
CREATE USER kassir1 FOR LOGIN kassir1;
CREATE ROLE Kassa;
ALTER ROLE Kassa ADD MEMBER kassir1;
GRANT SELECT ON dbo.Clients TO Kassa;
GRANT SELECT, INSERT ON dbo.Transactions TO Kassa;

EXECUTE AS LOGIN = 'kassir1';
SELECT SUSER_SNAME() AS Login, USER_NAME() AS UserInBank, IS_ROLEMEMBER('Kassa') AS InKassa;
SELECT TOP (3) LastName, City FROM dbo.Clients ORDER BY LastName;
REVERT;` },
      { h: 'Чего ему нельзя', write: true, expectError: true, setup: `CREATE USER kassir1 WITHOUT LOGIN;
GRANT SELECT ON dbo.Clients TO kassir1;`, sql: `EXECUTE AS USER = 'kassir1';
SELECT FullName, Salary FROM dbo.Employees;
REVERT;` }
    ],
    tips: ['Давайте права ролям, а не людям. Человек уволился — убрали из роли, и ничего не забыли.', 'Начинайте с минимума. Не хватило — добавите; лишнее право никто не попросит убрать.'],
    see: ['create-login', 'create-user', 'create-role', 'grant', 'security-checklist', 'err-229', 'err-916'], lesson: 'm29l1', page: SEC + 'authentication-access/getting-started-with-database-engine-permissions' });

  A({ id: 'create-login', title: 'CREATE LOGIN', aka: ['создать логин', 'вход на сервер', 'добавить пользователя Windows', 'пароль SQL', 'группа Active Directory'],
    short: 'Создаёт вход на сервер: с паролем SQL или от Windows',
    syntax: `CREATE LOGIN имя WITH PASSWORD = N'пароль' [MUST_CHANGE]
    [, SID = 0x…] [, DEFAULT_DATABASE = база] [, DEFAULT_LANGUAGE = язык]
    [, CHECK_EXPIRATION = {ON | OFF}] [, CHECK_POLICY = {ON | OFF}]

CREATE LOGIN [ДОМЕН\\имя_или_группа] FROM WINDOWS
    [WITH DEFAULT_DATABASE = база]`,
    params: [
      ['PASSWORD', 'от 8 до 128 знаков, регистр важен. Имя логина в пароль включать нельзя'],
      ['MUST_CHANGE', 'сменить пароль при первом входе. Требует <code>CHECK_POLICY</code> и <code>CHECK_EXPIRATION</code> = <code>ON</code>'],
      ['CHECK_POLICY', 'проверять пароль по правилам Windows. По умолчанию <code>ON</code>'],
      ['CHECK_EXPIRATION', 'срок действия пароля. По умолчанию <code>OFF</code>'],
      ['DEFAULT_DATABASE', 'база сразу после входа. Без неё — <code>master</code>'],
      ['SID', 'свой номер логина: нужен, когда логин переносят на другой сервер'],
      ['FROM WINDOWS', 'вход доменной учётной записи или группы без отдельного пароля']
    ],
    body: '<p>Вход Windows лучше: пароль хранит домен, увольнение сотрудника закрывает доступ само. Ещё лучше — логин для <b>группы</b> домена: кто в группе, тот и входит. Логин с паролем нужен программам и компьютерам вне домена, и работает он, только если на сервере включён смешанный режим проверки подлинности.</p>',
    examples: [
      { h: 'Логин для программы', write: true, sql: `CREATE LOGIN app_otchety WITH PASSWORD = N'Tulpan-7-Ozero', DEFAULT_DATABASE = Bank;

SELECT name, type_desc, default_database_name, is_policy_checked, is_expiration_checked
FROM sys.sql_logins
WHERE name = N'app_otchety';` },
      { h: 'Логин Windows', write: true, sql: `CREATE LOGIN [STUDENT-PC\\buhgalter] FROM WINDOWS WITH DEFAULT_DATABASE = Bank;
SELECT name, type_desc FROM sys.server_principals WHERE name LIKE N'%buhgalter';` },
      { h: 'Слабый пароль', write: true, expectError: true, sql: `CREATE LOGIN test WITH PASSWORD = N'12345';` }
    ],
    tips: ['Логин сам по себе в базу не пускает. Дальше нужен <code>CREATE USER</code>.', 'Пароль виден в тексте команды. Не храните такие скрипты в общей папке.', 'Право: <code>ALTER ANY LOGIN</code>, а с SQL Server 2022 — <code>CREATE LOGIN</code>.'],
    see: ['alter-login', 'drop-login', 'create-user', 'transfer-logins', 'login-18456-states', 'err-18456'], lesson: 'm29l1', page: ST + 'create-login-transact-sql' });

  A({ id: 'alter-login', title: 'ALTER LOGIN', aka: ['сменить пароль', 'отключить логин', 'разблокировать логин', 'UNLOCK', 'переименовать логин', 'отключить sa'],
    short: 'Меняет пароль, отключает, разблокирует, переименовывает логин',
    syntax: `ALTER LOGIN имя { ENABLE | DISABLE }
ALTER LOGIN имя WITH PASSWORD = N'новый' [OLD_PASSWORD = N'старый'] [MUST_CHANGE] [UNLOCK]
ALTER LOGIN имя WITH DEFAULT_DATABASE = база | NAME = новое_имя
    | CHECK_POLICY = {ON | OFF} | CHECK_EXPIRATION = {ON | OFF}`,
    params: [
      ['DISABLE', 'не пускать. Уже подключённых не отключает: для них есть <code>KILL</code>'],
      ['OLD_PASSWORD', 'нужен, когда человек меняет пароль сам себе'],
      ['UNLOCK', 'снять блокировку после многих неверных попыток'],
      ['NAME', 'новое имя. Права и пользователи в базах остаются']
    ],
    examples: [
      { h: 'Сотрудник ушёл в отпуск', write: true, setup: `CREATE LOGIN app_otchety WITH PASSWORD = N'Tulpan-7-Ozero';`, sql: `ALTER LOGIN app_otchety DISABLE;
SELECT name, is_disabled FROM sys.server_principals WHERE name IN (N'app_otchety', N'sa');`, note: 'Права сохранились, войти нельзя. Логин sa на учебном сервере тоже отключён — так и надо.' },
      { h: 'Новый пароль', write: true, setup: `CREATE LOGIN app_otchety WITH PASSWORD = N'Tulpan-7-Ozero';`, sql: `ALTER LOGIN app_otchety WITH PASSWORD = N'Vishnya-15-Gora' UNLOCK;
SELECT PWDCOMPARE(N'Vishnya-15-Gora', password_hash) AS NewWorks
FROM sys.sql_logins WHERE name = N'app_otchety';` }
    ],
    tips: ['Дата последнего пароля и число неверных попыток — в функции <code>LOGINPROPERTY</code>.'],
    see: ['create-login', 'drop-login', 'loginproperty', 'kill'], lesson: 'm29l1', page: ST + 'alter-login-transact-sql' });

  A({ id: 'drop-login', title: 'DROP LOGIN', aka: ['удалить логин', 'уволить сотрудника', 'удалить доступ к серверу'],
    short: 'Удаляет вход на сервер. Пользователи в базах остаются',
    syntax: 'DROP LOGIN имя',
    params: [['имя', 'логин. Если он сейчас подключён, владеет базой или заданием Agent, удалить не получится']],
    body: '<p>Пользователь в базе после этого становится «сиротой»: он есть, а войти под ним нельзя. Поэтому порядок такой: передать чужие объекты, удалить пользователей в базах, потом логин.</p>',
    examples: [
      { h: 'Правильный порядок', write: true, setup: `CREATE LOGIN app_otchety WITH PASSWORD = N'Tulpan-7-Ozero';
CREATE USER app_otchety FOR LOGIN app_otchety;`, sql: `DROP USER app_otchety;
DROP LOGIN app_otchety;
SELECT COUNT(*) AS LeftInServer FROM sys.server_principals WHERE name = N'app_otchety';` },
      { h: 'Кто останется сиротой', write: true, setup: `CREATE LOGIN app_otchety WITH PASSWORD = N'Tulpan-7-Ozero';
CREATE USER app_otchety FOR LOGIN app_otchety;`, sql: `DROP LOGIN app_otchety;
SELECT dp.name AS OrphanUser
FROM sys.database_principals dp
LEFT JOIN sys.server_principals sp ON sp.sid = dp.sid
WHERE dp.authentication_type_desc = 'INSTANCE' AND sp.sid IS NULL;` }
    ],
    see: ['orphaned-users', 'drop-user', 'alter-login'], lesson: 'm29l1', page: ST + 'drop-login-transact-sql' });

  A({ id: 'create-user', title: 'CREATE USER', aka: ['создать пользователя базы', 'дать доступ к базе', 'пользователь для логина', 'DEFAULT_SCHEMA'],
    short: 'Создаёт пользователя в текущей базе и связывает его с логином',
    syntax: `CREATE USER имя [FOR LOGIN логин] [WITH DEFAULT_SCHEMA = схема]
CREATE USER имя WITHOUT LOGIN
CREATE USER имя WITH PASSWORD = N'пароль'      -- только в автономной базе`,
    params: [
      ['FOR LOGIN', 'логин. Без этого слова берётся логин с тем же именем'],
      ['WITHOUT LOGIN', 'пользователь без входа: для проверок и подмены прав'],
      ['WITH PASSWORD', 'вход прямо в базу без логина'],
      ['DEFAULT_SCHEMA', 'где искать таблицу, если схема не указана. По умолчанию <code>dbo</code>']
    ],
    body: '<p>Команда действует в <b>текущей</b> базе: сначала <code>USE нужная_база</code>. Нужен доступ в три базы — три пользователя.</p>',
    examples: [
      { h: 'Доступ в две базы', write: true, setup: `CREATE LOGIN app_otchety WITH PASSWORD = N'Tulpan-7-Ozero';`, sql: `USE Bank;
CREATE USER app_otchety FOR LOGIN app_otchety;
ALTER ROLE db_datareader ADD MEMBER app_otchety;
USE Shop;
CREATE USER app_otchety FOR LOGIN app_otchety;
USE Bank;
SELECT name, type_desc, default_schema_name FROM sys.database_principals WHERE name = N'app_otchety';` },
      { h: 'Без пользователя в базу не пустят', write: true, expectError: true, setup: `CREATE LOGIN app_otchety WITH PASSWORD = N'Tulpan-7-Ozero';`, sql: `EXECUTE AS LOGIN = 'app_otchety';
SELECT COUNT(*) FROM Bank.dbo.Clients;
REVERT;` }
    ],
    tips: ['Пользователь, созданный в базе <code>model</code>, появится во всех новых базах. Удобно, но об этом легко забыть.', 'Право: <code>ALTER ANY USER</code> в этой базе.'],
    see: ['create-login', 'alter-user', 'users-without-login', 'contained-database', 'database-roles', 'err-15023', 'err-916'], lesson: 'm29l1', page: ST + 'create-user-transact-sql' });

  A({ id: 'alter-user', title: 'ALTER USER', aka: ['перепривязать пользователя', 'схема по умолчанию', 'переименовать пользователя', 'WITH LOGIN'],
    short: 'Связывает пользователя с другим логином, меняет имя и схему по умолчанию',
    syntax: 'ALTER USER имя WITH\n    [NAME = новое_имя] [, DEFAULT_SCHEMA = схема] [, LOGIN = логин]',
    params: [
      ['LOGIN', 'связать с этим логином. Лечит «сироту» после переноса базы'],
      ['DEFAULT_SCHEMA', 'новая схема по умолчанию'],
      ['NAME', 'новое имя. Права сохраняются']
    ],
    examples: [
      { h: 'Пользователь потерял логин', write: true, setup: `CREATE LOGIN app_otchety WITH PASSWORD = N'Tulpan-7-Ozero';
CREATE USER app_otchety FOR LOGIN app_otchety;
DROP LOGIN app_otchety;
CREATE LOGIN app_otchety WITH PASSWORD = N'Vishnya-15-Gora';`, sql: `ALTER USER app_otchety WITH LOGIN = app_otchety;
SELECT dp.name, sp.name AS LinkedLogin
FROM sys.database_principals dp
LEFT JOIN sys.server_principals sp ON sp.sid = dp.sid
WHERE dp.name = N'app_otchety';`, note: 'Имена совпадали и раньше, но номера SID были разные. Команда исправила номер.' },
      { h: 'Схема по умолчанию', write: true, setup: `CREATE USER otchet WITHOUT LOGIN;
GO
CREATE SCHEMA report;
GO
CREATE VIEW report.Branches AS SELECT BranchID, City FROM dbo.Branches;
GO
GRANT SELECT ON SCHEMA::report TO otchet;`, sql: `ALTER USER otchet WITH DEFAULT_SCHEMA = report;
SELECT name, default_schema_name FROM sys.database_principals WHERE name = N'otchet';`, note: 'Теперь его запрос FROM Branches без схемы сначала ищет report.Branches, а потом dbo.Branches.' }
    ],
    see: ['orphaned-users', 'create-user', 'drop-user'], lesson: 'm29l1', page: ST + 'alter-user-transact-sql' });

  A({ id: 'drop-user', title: 'DROP USER', aka: ['удалить пользователя базы', 'закрыть доступ к базе', 'пользователь владеет схемой'],
    short: 'Удаляет пользователя из базы',
    syntax: 'DROP USER [IF EXISTS] имя',
    params: [['IF EXISTS', 'не считать ошибкой, если его нет. С SQL Server 2016']],
    body: '<p>Пользователя, который владеет схемой, удалить нельзя (ошибка 15138). Схему передают другому командой <code>ALTER AUTHORIZATION</code>.</p>',
    examples: [
      { h: 'Мешает своя схема', write: true, expectError: true, setup: `CREATE USER otchet WITHOUT LOGIN;
GO
CREATE SCHEMA report AUTHORIZATION otchet;`, sql: 'DROP USER otchet;' },
      { h: 'Передать схему и удалить', write: true, setup: `CREATE USER otchet WITHOUT LOGIN;
GO
CREATE SCHEMA report AUTHORIZATION otchet;`, sql: `ALTER AUTHORIZATION ON SCHEMA::report TO dbo;
DROP USER otchet;
SELECT name, USER_NAME(principal_id) AS Owner FROM sys.schemas WHERE name = N'report';` }
    ],
    tips: ['Пользователь <code>guest</code> не удаляется. Закройте ему вход: <code>REVOKE CONNECT FROM guest</code>.'],
    see: ['drop-login', 'err-15138', 'sys-schemas', 'create-user'], lesson: 'm29l1', page: ST + 'drop-user-transact-sql' });

  A({ id: 'create-role', title: 'CREATE ROLE, ALTER ROLE, DROP ROLE', aka: ['создать роль', 'добавить в роль', 'убрать из роли', 'ADD MEMBER', 'sp_addrolemember', 'группа пользователей'],
    short: 'Своя роль в базе: права дают ей, а людей добавляют и убирают',
    syntax: `CREATE ROLE роль [AUTHORIZATION владелец]
ALTER ROLE роль ADD MEMBER пользователь
ALTER ROLE роль DROP MEMBER пользователь
ALTER ROLE роль WITH NAME = новое_имя
DROP ROLE [IF EXISTS] роль`,
    params: [
      ['ADD MEMBER', 'добавить пользователя или другую роль. До SQL Server 2012 — процедура <code>sp_addrolemember</code>'],
      ['DROP ROLE', 'удалить можно только пустую роль']
    ],
    examples: [
      { h: 'Роль отдела кредитов', write: true, setup: `CREATE USER aibek WITHOUT LOGIN;
CREATE USER cholpon WITHOUT LOGIN;`, sql: `CREATE ROLE Kreditnyi;
GRANT SELECT, UPDATE ON dbo.Loans TO Kreditnyi;
GRANT SELECT ON dbo.Clients TO Kreditnyi;
ALTER ROLE Kreditnyi ADD MEMBER aibek;
ALTER ROLE Kreditnyi ADD MEMBER cholpon;

SELECT r.name AS RoleName, m.name AS Member
FROM sys.database_role_members rm
JOIN sys.database_principals r ON r.principal_id = rm.role_principal_id
JOIN sys.database_principals m ON m.principal_id = rm.member_principal_id
ORDER BY RoleName, Member;` },
      { h: 'Перевели в другой отдел', write: true, setup: `CREATE USER aibek WITHOUT LOGIN;
CREATE ROLE Kreditnyi;
CREATE ROLE Kassa;
ALTER ROLE Kreditnyi ADD MEMBER aibek;`, sql: `ALTER ROLE Kreditnyi DROP MEMBER aibek;
ALTER ROLE Kassa ADD MEMBER aibek;
EXEC sp_helprolemember;` }
    ],
    tips: ['Называйте роль по работе (<code>Kassa</code>), а не по праву (<code>CanInsert</code>): работа меняется реже.', 'Роль можно вложить в роль. Больше двух уровней никто потом не распутает.'],
    see: ['database-roles', 'grant', 'server-role', 'role-functions', 'check-permissions'], lesson: 'm29l1', page: ST + 'create-role-transact-sql' });

  A({ id: 'server-role', title: 'CREATE SERVER ROLE, ALTER SERVER ROLE', aka: ['роль сервера', 'дать sysadmin', 'sp_addsrvrolemember', 'дежурный администратор'],
    short: 'Своя роль на уровне сервера и добавление логинов во встроенные',
    syntax: `CREATE SERVER ROLE роль [AUTHORIZATION владелец]
ALTER SERVER ROLE роль ADD MEMBER логин
ALTER SERVER ROLE роль DROP MEMBER логин
DROP SERVER ROLE роль`,
    params: [
      ['логин', 'в роль сервера добавляют логины, а не пользователей базы'],
      ['встроенные роли', '<code>ADD MEMBER</code> работает и с ними. Свои создавать можно с SQL Server 2012']
    ],
    examples: [
      { h: 'Дежурный: видит всё, менять не может', write: true, setup: `CREATE LOGIN dejurnyi WITH PASSWORD = N'Tulpan-7-Ozero';`, sql: `USE master;
CREATE SERVER ROLE Monitoring;
GRANT VIEW SERVER STATE TO Monitoring;
GRANT VIEW ANY DEFINITION TO Monitoring;
ALTER SERVER ROLE Monitoring ADD MEMBER dejurnyi;

EXECUTE AS LOGIN = 'dejurnyi';
SELECT COUNT(*) AS VisibleSessions FROM sys.dm_exec_sessions WHERE is_user_process = 1;
SELECT HAS_PERMS_BY_NAME(NULL, NULL, 'ALTER ANY LOGIN') AS CanManageLogins;
REVERT;`, note: 'Права сервера раздают из базы master — отсюда USE в начале. Иначе будет ошибка 4621.' },
      { h: 'Кто на сервере всесилен', sql: `SELECT m.name AS LoginName, m.type_desc, m.is_disabled
FROM sys.server_role_members rm
JOIN sys.server_principals r ON r.principal_id = rm.role_principal_id
JOIN sys.server_principals m ON m.principal_id = rm.member_principal_id
WHERE r.name = N'sysadmin'
ORDER BY m.name;`, note: 'Этот список должен помещаться на одном экране, и каждую строку вы должны уметь объяснить.' }
    ],
    see: ['server-roles', 'create-role', 'create-login', 'permissions-list'], lesson: 'm29l1', since: '2012', page: ST + 'create-server-role-transact-sql' });

  A({ id: 'database-roles', title: 'Встроенные роли базы', aka: ['db_owner', 'db_datareader', 'db_datawriter', 'db_ddladmin', 'роли базы данных', 'только чтение'],
    short: 'db_owner, db_datareader, db_datawriter и остальные: что разрешает каждая',
    syntax: 'ALTER ROLE db_datareader ADD MEMBER пользователь',
    params: [
      ['db_owner', 'в этой базе всё, вплоть до её удаления'],
      ['db_datareader', 'читать все таблицы и представления'],
      ['db_datawriter', 'вставлять, менять и удалять во всех таблицах. Чтение не входит: обычно добавляют вместе с <code>db_datareader</code>'],
      ['db_ddladmin', 'создавать, менять и удалять таблицы и программы'],
      ['db_securityadmin', 'раздавать права и состав <b>своих</b> ролей'],
      ['db_accessadmin', 'добавлять и убирать пользователей'],
      ['db_backupoperator', 'делать резервные копии (но не восстанавливать)'],
      ['db_denydatareader', 'запрет читать данные, даже если другая роль разрешает'],
      ['db_denydatawriter', 'запрет менять данные'],
      ['public', 'в ней состоят все. Права, данные ей, получит каждый']
    ],
    body: '<p>Права встроенных ролей изменить нельзя. Они годятся для быстрого старта: отчётной программе — <code>db_datareader</code>. Когда нужно «все таблицы, кроме зарплат», берут свою роль.</p><p>Процедуры ни <code>db_datareader</code>, ни <code>db_datawriter</code> запускать не разрешают: нужен отдельный <code>GRANT EXECUTE</code>.</p><div class="warn"><b>Опасные роли</b>Участники <code>db_securityadmin</code> и <code>db_ddladmin</code> могут окольным путём получить больше прав. Следите за их составом так же строго, как за <code>db_owner</code>.</div>',
    examples: [
      { h: 'Читать можно, менять нельзя', write: true, expectError: true, setup: `CREATE USER otchet WITHOUT LOGIN;
ALTER ROLE db_datareader ADD MEMBER otchet;`, sql: `EXECUTE AS USER = 'otchet';
SELECT COUNT(*) AS Clients FROM dbo.Clients;
UPDATE dbo.Clients SET City = N'Ош' WHERE ClientID = 1;
REVERT;` },
      { h: 'Чтение всего и запуск процедур', write: true, setup: 'CREATE USER otchet WITHOUT LOGIN;', sql: `ALTER ROLE db_datareader ADD MEMBER otchet;
GRANT EXECUTE TO otchet;
EXECUTE AS USER = 'otchet';
SELECT HAS_PERMS_BY_NAME('dbo.Loans', 'OBJECT', 'SELECT') AS CanRead,
    HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'EXECUTE') AS CanExec,
    HAS_PERMS_BY_NAME('dbo.Loans', 'OBJECT', 'DELETE') AS CanDelete;
REVERT;`, note: 'GRANT EXECUTE без ON действует на все процедуры базы, и на будущие тоже.' }
    ],
    see: ['create-role', 'server-roles', 'grant', 'check-permissions'], lesson: 'm29l1', page: SEC + 'authentication-access/database-level-roles' });

  A({ id: 'server-roles', title: 'Встроенные роли сервера', aka: ['sysadmin', 'securityadmin', 'dbcreator', 'processadmin', 'роли сервера', '##MS_ServerStateReader##'],
    short: 'sysadmin, securityadmin, dbcreator и остальные: что разрешает каждая',
    syntax: 'ALTER SERVER ROLE dbcreator ADD MEMBER логин',
    params: [
      ['sysadmin', 'может всё. Никакой <code>DENY</code> на неё не действует'],
      ['securityadmin', 'логины и права сервера, сброс паролей. Приравнивайте к <code>sysadmin</code>'],
      ['serveradmin', 'настройки сервера и его остановка'],
      ['processadmin', 'завершать чужие сеансы'],
      ['dbcreator', 'создавать, менять, удалять и восстанавливать любые базы'],
      ['bulkadmin', 'выполнять <code>BULK INSERT</code>'],
      ['setupadmin', 'связанные серверы'],
      ['diskadmin', 'файлы на диске'],
      ['public', 'все логины']
    ],
    body: `<p>В SQL Server 2022 появились роли поуже, с именами в решётках. Они точнее закрывают повседневные задачи:</p>
<table><tr><th>Роль</th><th>Что разрешает</th></tr>
<tr><td><code>##MS_ServerStateReader##</code></td><td>читать все представления <code>sys.dm_*</code></td></tr>
<tr><td><code>##MS_ServerStateManager##</code></td><td>то же и служебные команды вроде <code>DBCC FREEPROCCACHE</code></td></tr>
<tr><td><code>##MS_LoginManager##</code></td><td>создавать и удалять логины, но не раздавать права</td></tr>
<tr><td><code>##MS_DatabaseManager##</code></td><td>создавать базы и удалять свои</td></tr>
<tr><td><code>##MS_DatabaseConnector##</code></td><td>входить в любую базу без пользователя в ней</td></tr>
<tr><td><code>##MS_DefinitionReader##</code></td><td>видеть устройство всех объектов</td></tr></table>`,
    examples: [
      { h: 'Дать право создавать базы', write: true, setup: `CREATE LOGIN razrabotchik WITH PASSWORD = N'Tulpan-7-Ozero';`, sql: `USE master;
ALTER SERVER ROLE dbcreator ADD MEMBER razrabotchik;
EXECUTE AS LOGIN = 'razrabotchik';
SELECT IS_SRVROLEMEMBER('dbcreator') AS IsDbCreator, IS_SRVROLEMEMBER('sysadmin') AS IsSysadmin;
REVERT;` },
      { h: 'Список ролей и сколько в них людей', sql: `SELECT r.name, COUNT(rm.member_principal_id) AS Members
FROM sys.server_principals r
LEFT JOIN sys.server_role_members rm ON rm.role_principal_id = r.principal_id
WHERE r.type = 'R' AND r.is_fixed_role = 1
GROUP BY r.name
ORDER BY Members DESC, r.name;` }
    ],
    tips: ['Программе не нужен <code>sysadmin</code>. Если поставщик его требует, просите список настоящих прав.'],
    see: ['server-role', 'database-roles', 'permissions-list', 'security-checklist'], lesson: 'm29l1', page: SEC + 'authentication-access/server-level-roles' });

  A({ id: 'grant', title: 'GRANT', aka: ['дать право', 'разрешить', 'выдать доступ к таблице', 'WITH GRANT OPTION', 'право на столбец'],
    short: 'Даёт право пользователю или роли',
    syntax: `GRANT право [(столбцы)] [, …]
    [ON [класс::]объект]
    TO кому [, …]
    [WITH GRANT OPTION] [AS роль]`,
    params: [
      ['право', '<code>SELECT</code>, <code>INSERT</code>, <code>UPDATE</code>, <code>DELETE</code>, <code>EXECUTE</code>, <code>ALTER</code>, <code>VIEW DEFINITION</code>, <code>CONTROL</code>…'],
      ['(столбцы)', 'только для <code>SELECT</code>, <code>UPDATE</code>, <code>REFERENCES</code> (и <code>UNMASK</code> с SQL Server 2022)'],
      ['ON', 'таблица или процедура: <code>dbo.Loans</code>. Схема: <code>SCHEMA::report</code>. Без <code>ON</code> — вся база'],
      ['WITH GRANT OPTION', 'разрешить раздавать это право дальше'],
      ['ALL', 'устарело и даёт <b>не все</b> права. Перечисляйте']
    ],
    body: '<p><code>GRANT</code> отменяет прежний <code>DENY</code> того же права на том же объекте. Но запрет уровнем выше, например на схему, остаётся сильнее.</p>',
    examples: [
      { h: 'Таблица, столбцы, схема', write: true, setup: `CREATE ROLE Operatory;
CREATE ROLE Analitiki;`, sql: `GRANT SELECT ON dbo.Clients (ClientID, LastName, FirstName, City) TO Operatory;
GRANT SELECT, INSERT ON dbo.Transactions TO Operatory;
GRANT SELECT ON SCHEMA::dbo TO Analitiki;
EXEC sp_helprotect @username = N'Operatory';` },
      { h: 'Столбец не разрешён', write: true, expectError: true, setup: `CREATE USER operator1 WITHOUT LOGIN;
GRANT SELECT ON dbo.Clients (ClientID, LastName, City) TO operator1;`, sql: `EXECUTE AS USER = 'operator1';
SELECT LastName, Phone FROM dbo.Clients;
REVERT;` },
      { h: 'Только запуск процедуры', write: true, setup: `CREATE USER operator1 WITHOUT LOGIN;
GO
CREATE PROCEDURE dbo.ClientCity @ClientID int AS SELECT City FROM dbo.Clients WHERE ClientID = @ClientID;`, sql: `GRANT EXECUTE ON dbo.ClientCity TO operator1;
EXECUTE AS USER = 'operator1';
EXEC dbo.ClientCity 4;
SELECT HAS_PERMS_BY_NAME('dbo.Clients', 'OBJECT', 'SELECT') AS CanReadTable;
REVERT;`, note: 'Таблицу читать нельзя, а процедуру выполнить можно. Почему — в статье о цепочке владения.' }
    ],
    tips: ['Право на схему действует и на таблицы, которые появятся потом. Право на каждую таблицу по отдельности — нет.', 'Разрешений по столбцам избегайте: их трудно проверять. Обычно лучше представление с нужными столбцами.'],
    see: ['deny', 'revoke', 'permissions-list', 'schema-permissions', 'ownership-chaining', 'check-permissions'], lesson: 'm29l2', page: ST + 'grant-transact-sql' });

  A({ id: 'deny', title: 'DENY', aka: ['запретить', 'запрет сильнее разрешения', 'закрыть доступ к столбцу', 'нельзя читать'],
    short: 'Запрещает: действует сильнее любого разрешения из других ролей',
    syntax: 'DENY право [(столбцы)] [, …]\n    [ON [класс::]объект]\n    TO кому [, …]\n    [CASCADE]',
    params: [
      ['CASCADE', 'запретить и тем, кому это право передал сам пользователь'],
      ['остальное', 'как у <code>GRANT</code>']
    ],
    body: `<p>Нужен, чтобы вычесть одно из большого: «вся схема, кроме зарплат».</p>
<ul><li>На владельца объекта и на <code>sysadmin</code> запрет не действует.</li>
<li>Странность, оставленная ради совместимости: <code>DENY</code> на всю таблицу <b>не</b> перекрывает <code>GRANT</code> на отдельный столбец.</li></ul>`,
    examples: [
      { h: 'Всё, кроме зарплат', write: true, setup: 'CREATE USER analitik WITHOUT LOGIN;', sql: `GRANT SELECT ON SCHEMA::dbo TO analitik;
DENY SELECT ON dbo.Employees (Salary) TO analitik;

EXECUTE AS USER = 'analitik';
SELECT TOP (3) FullName, Position FROM dbo.Employees ORDER BY EmployeeID;
REVERT;` },
      { h: 'SELECT * теперь не пройдёт', write: true, expectError: true, setup: `CREATE USER analitik WITHOUT LOGIN;
GRANT SELECT ON SCHEMA::dbo TO analitik;
DENY SELECT ON dbo.Employees (Salary) TO analitik;`, sql: `EXECUTE AS USER = 'analitik';
SELECT * FROM dbo.Employees;
REVERT;` },
      { h: 'Запрет роли сильнее права человека', write: true, setup: `CREATE USER analitik WITHOUT LOGIN;
CREATE ROLE Stajery;
ALTER ROLE Stajery ADD MEMBER analitik;
GRANT SELECT ON dbo.Loans TO analitik;`, sql: `DENY SELECT ON dbo.Loans TO Stajery;
EXECUTE AS USER = 'analitik';
SELECT HAS_PERMS_BY_NAME('dbo.Loans', 'OBJECT', 'SELECT') AS CanRead;
REVERT;` }
    ],
    tips: ['Не дали право — этого уже достаточно, чтобы его не было. <code>DENY</code> нужен только как исключение. Много запретов — признак, что роли нарезаны неверно.', 'Снять запрет: <code>REVOKE</code>, а не <code>GRANT</code>.'],
    see: ['grant', 'revoke', 'err-229', 'check-permissions'], lesson: 'm29l2', page: ST + 'deny-transact-sql' });

  A({ id: 'revoke', title: 'REVOKE', aka: ['отобрать право', 'отменить GRANT', 'снять DENY', 'GRANT OPTION FOR'],
    short: 'Отменяет ранее данное право или ранее поставленный запрет',
    syntax: 'REVOKE [GRANT OPTION FOR] право [(столбцы)] [, …]\n    [ON [класс::]объект]\n    FROM кому [, …]\n    [CASCADE]',
    params: [
      ['GRANT OPTION FOR', 'отобрать только возможность раздавать право дальше'],
      ['CASCADE', 'отобрать и у тех, кому право передали. Обязателен, если право давалось <code>WITH GRANT OPTION</code>']
    ],
    body: '<p><code>REVOKE</code> — это «стереть запись», а не «запретить». Право может остаться у человека через роль.</p>',
    examples: [
      { h: 'Отобрали, а доступ остался', write: true, setup: `CREATE USER analitik WITHOUT LOGIN;
CREATE ROLE Analitiki;
ALTER ROLE Analitiki ADD MEMBER analitik;
GRANT SELECT ON dbo.Loans TO analitik;
GRANT SELECT ON SCHEMA::dbo TO Analitiki;`, sql: `REVOKE SELECT ON dbo.Loans FROM analitik;
EXECUTE AS USER = 'analitik';
SELECT HAS_PERMS_BY_NAME('dbo.Loans', 'OBJECT', 'SELECT') AS StillCanRead;
REVERT;`, note: 'Личное право стёрто, но роль Analitiki по-прежнему разрешает читать всю схему.' },
      { h: 'Снять запрет', write: true, setup: `CREATE USER analitik WITHOUT LOGIN;
GRANT SELECT ON SCHEMA::dbo TO analitik;
DENY SELECT ON dbo.Employees TO analitik;`, sql: `REVOKE SELECT ON dbo.Employees FROM analitik;
SELECT class_desc, permission_name, state_desc
FROM sys.database_permissions
WHERE grantee_principal_id = USER_ID(N'analitik');` }
    ],
    see: ['grant', 'deny', 'check-permissions'], lesson: 'm29l2', page: ST + 'revoke-transact-sql' });

  A({ id: 'permissions-list', title: 'Список прав: что означает каждое', aka: ['все права SQL Server', 'CONTROL', 'VIEW DEFINITION', 'VIEW SERVER STATE', 'какие права бывают', 'permissions'],
    short: 'Самые нужные права на таблицы, схему, базу и сервер',
    syntax: "SELECT permission_name\nFROM sys.fn_builtin_permissions('OBJECT')      -- 'SCHEMA', 'DATABASE', 'SERVER', …",
    params: [
      ['SELECT, INSERT, UPDATE, DELETE', 'читать и менять строки'],
      ['EXECUTE', 'запускать процедуры и скалярные функции'],
      ['REFERENCES', 'ссылаться на таблицу внешним ключом'],
      ['VIEW DEFINITION', 'видеть устройство таблиц и текст процедур'],
      ['ALTER', 'менять объект. На схеме — создавать и удалять в ней объекты (вместе с <code>CREATE TABLE</code> и подобными)'],
      ['TAKE OWNERSHIP', 'сделать себя владельцем'],
      ['CONTROL', 'всё, что можно, включая раздачу прав. По сути — владелец'],
      ['CREATE TABLE, CREATE VIEW, CREATE PROCEDURE…', 'право на базу: создавать объекты. Ещё нужен <code>ALTER</code> на схему'],
      ['BACKUP DATABASE, BACKUP LOG', 'делать копии'],
      ['CONNECT', 'входить в базу'],
      ['VIEW DATABASE STATE', 'представления <code>dm_</code> своей базы'],
      ['VIEW SERVER STATE', 'представления <code>dm_</code> всего сервера. С SQL Server 2022 разделено на <code>…PERFORMANCE STATE</code> и <code>…SECURITY STATE</code>'],
      ['ALTER ANY LOGIN, ALTER ANY DATABASE', 'управлять всеми логинами, всеми базами'],
      ['CONTROL SERVER', 'почти то же, что <code>sysadmin</code>, но подчиняется <code>DENY</code>']
    ],
    body: '<p>Права вложены друг в друга: <code>CONTROL</code> на базе включает <code>SELECT</code> на каждой таблице, а <code>SELECT</code> на схеме — чтение всех её таблиц. Поэтому давайте право на том уровне, где оно действительно нужно.</p>',
    examples: [
      { h: 'Какие права бывают у таблицы', sql: `SELECT permission_name, covering_permission_name, parent_class_desc
FROM sys.fn_builtin_permissions('OBJECT')
ORDER BY permission_name;`, note: 'covering_permission_name — более сильное право, которое включает это.' },
      { h: 'Что разрешено мне в этой базе', sql: `SELECT permission_name
FROM sys.fn_my_permissions(NULL, 'DATABASE')
ORDER BY permission_name;` }
    ],
    see: ['grant', 'check-permissions', 'database-roles', 'server-roles'], lesson: 'm29l2', page: SEC + 'permissions-database-engine' });

  A({ id: 'schema-permissions', title: 'Схемы и права', aka: ['права на схему', 'доступ к группе таблиц', 'GRANT ON SCHEMA', 'разделить базу по отделам'],
    short: 'Одно право на схему вместо права на каждую таблицу',
    syntax: 'GRANT SELECT ON SCHEMA::схема TO роль\nALTER SCHEMA новая TRANSFER старая.объект',
    params: [
      ['SCHEMA::имя', 'двойное двоеточие обязательно: так сервер понимает, что это схема, а не таблица'],
      ['TRANSFER', 'перенести таблицу в другую схему. Права, выданные на саму таблицу, при этом <b>пропадают</b>']
    ],
    body: '<p>Разложите таблицы по схемам так, как делятся права: <code>kredit</code>, <code>kassa</code>, <code>report</code>. Тогда новая таблица сразу получает нужный доступ, и никто не бегает за правами.</p>',
    examples: [
      { h: 'Отчётная схема', write: true, setup: `CREATE USER otchet WITHOUT LOGIN;`, sql: `CREATE SCHEMA report;
GO
CREATE VIEW report.LoansByCity AS
SELECT c.City, COUNT(*) AS Loans, SUM(l.Amount) AS Total
FROM dbo.Loans l JOIN dbo.Clients c ON c.ClientID = l.ClientID
GROUP BY c.City;
GO
GRANT SELECT ON SCHEMA::report TO otchet;
EXECUTE AS USER = 'otchet';
SELECT TOP (3) City, Loans, Total FROM report.LoansByCity ORDER BY Total DESC;
SELECT HAS_PERMS_BY_NAME('dbo.Loans', 'OBJECT', 'SELECT') AS CanReadLoans;
REVERT;`, note: 'Отчёт виден, сами кредиты — нет.' },
      { h: 'Перенос таблицы стирает её права', write: true, setup: `CREATE USER otchet WITHOUT LOGIN;
GRANT SELECT ON dbo.Branches TO otchet;
GO
CREATE SCHEMA spravka;`, sql: `ALTER SCHEMA spravka TRANSFER dbo.Branches;
EXECUTE AS USER = 'otchet';
SELECT ISNULL(HAS_PERMS_BY_NAME('spravka.Branches', 'OBJECT', 'SELECT'), 0) AS StillCanRead;
REVERT;` }
    ],
    tips: ['Право <code>ALTER</code> на схему опаснее, чем кажется: в чужой схеме можно создать процедуру, которая через цепочку владения прочитает данные владельца схемы.'],
    see: ['create-schema', 'alter-schema', 'grant', 'ownership-chaining', 'sys-schemas'], lesson: 'm29l2', page: ST + 'grant-schema-permissions-transact-sql' });

  A({ id: 'execute-as', title: 'EXECUTE AS и REVERT', aka: ['выполнить от имени', 'притвориться пользователем', 'проверить права пользователя', 'подмена контекста', 'impersonate'],
    short: 'Временно стать другим пользователем и вернуться обратно',
    syntax: `EXECUTE AS { USER | LOGIN } = 'имя'
    [WITH { NO REVERT | COOKIE INTO @переменная }]
…
REVERT [WITH COOKIE = @переменная]`,
    params: [
      ['USER', 'пользователь текущей базы. За её пределы не выйти: <code>USE</code> и чужие базы дадут ошибку'],
      ['LOGIN', 'логин целиком, со всеми его базами'],
      ['REVERT', 'вернуться. Сколько было <code>EXECUTE AS</code>, столько нужно и <code>REVERT</code>'],
      ['NO REVERT', 'вернуться нельзя до конца сеанса']
    ],
    body: '<p>Лучший способ проверить, что права настроены верно: не спрашивать человека «открывается?», а посмотреть его глазами. Настоящее имя входа всегда показывает <code>ORIGINAL_LOGIN()</code>.</p>',
    examples: [
      { h: 'Кто я на каждом шаге', write: true, setup: 'CREATE USER otchet WITHOUT LOGIN;', sql: `SELECT USER_NAME() AS Before;
EXECUTE AS USER = 'otchet';
SELECT USER_NAME() AS Inside, ORIGINAL_LOGIN() AS RealLogin;
REVERT;
SELECT USER_NAME() AS After;` },
      { h: 'Что видит пользователь', write: true, setup: `CREATE USER otchet WITHOUT LOGIN;
GRANT SELECT ON dbo.Branches TO otchet;`, sql: `EXECUTE AS USER = 'otchet';
SELECT name FROM sys.tables;
REVERT;`, note: 'Каталог показывает только то, на что есть права: одну таблицу из девяти.' }
    ],
    tips: ['Забыли <code>REVERT</code> — все следующие команды пойдут с чужими правами. Держите пару команд рядом.', 'Нужно право <code>IMPERSONATE</code> на этого пользователя. У <code>sysadmin</code> и <code>db_owner</code> оно есть.', 'Чтобы процедура всегда работала с правами владельца, пишут <code>WITH EXECUTE AS OWNER</code> в её заголовке.'],
    see: ['execute-as-module', 'check-permissions', 'users-without-login', 'user-name', 'suser-sname'], lesson: 'm29l2', page: ST + 'execute-as-transact-sql' });

  A({ id: 'ownership-chaining', title: 'Цепочка владения', aka: ['ownership chaining', 'процедура как дверь', 'почему процедура читает таблицу без прав', 'дать доступ только через процедуру'],
    short: 'Почему право на процедуру даёт доступ к данным, на которые прав нет',
    syntax: `пользователь → процедура (владелец dbo) → таблица (владелец dbo)
              проверяется EXECUTE       не проверяется: владелец один`,
    params: [
      ['Владелец один', 'права на таблицу не проверяются совсем, даже <code>DENY</code> не сработает'],
      ['Владельцы разные', 'цепочка рвётся, нужны права и на таблицу'],
      ['Динамический SQL', 'цепочка рвётся всегда: <code>EXEC(@sql)</code> и <code>sp_executesql</code> проверяют права вызвавшего'],
      ['Другая база', 'рвётся, пока не включён <code>DB_CHAINING</code>. Включать его не советуют'],
      ['Команды DDL', '<code>CREATE</code>, <code>ALTER</code>, <code>TRUNCATE</code> в цепочку не входят']
    ],
    body: '<p>Процедура становится единственной дверью к данным: в ней проверки, журнал и только разрешённые действия. Мимо неё в таблицу не попасть.</p>',
    examples: [
      { h: 'Таблица закрыта, процедура открыта', write: true, setup: `CREATE USER kassir1 WITHOUT LOGIN;
GO
CREATE PROCEDURE dbo.ClientBalance @ClientID int AS
SELECT AccountNumber, Currency, Balance FROM dbo.Accounts WHERE ClientID = @ClientID;`, sql: `DENY SELECT ON dbo.Accounts TO kassir1;
GRANT EXECUTE ON dbo.ClientBalance TO kassir1;
EXECUTE AS USER = 'kassir1';
EXEC dbo.ClientBalance 4;
REVERT;`, note: 'Даже DENY на таблицу не помешал: внутри процедуры права на неё не проверялись.' },
      { h: 'Динамический SQL рвёт цепочку', write: true, expectError: true, setup: `CREATE USER kassir1 WITHOUT LOGIN;
GO
CREATE PROCEDURE dbo.CountRows @t sysname AS
BEGIN
    DECLARE @sql nvarchar(300) = N'SELECT COUNT(*) AS Cnt FROM dbo.' + QUOTENAME(@t);
    EXEC sp_executesql @sql;
END;
GO
GRANT EXECUTE ON dbo.CountRows TO kassir1;`, sql: `EXECUTE AS USER = 'kassir1';
EXEC dbo.CountRows N'Clients';
REVERT;` }
    ],
    tips: ['Процедуре с динамическим SQL права дают через <code>WITH EXECUTE AS OWNER</code> или через подпись сертификатом.'],
    see: ['execute-as-module', 'grant', 'dynamic-sql', 'schema-permissions', 'create-procedure'], lesson: 'm29l3', page: 'relational-databases/tutorial-ownership-chains-and-context-switching' });

  A({ id: 'users-without-login', title: 'Пользователь без логина', aka: ['WITHOUT LOGIN', 'тестовый пользователь', 'проверить права без пароля'],
    short: 'Пользователь, под которым нельзя войти, но можно выполнить команды через EXECUTE AS',
    syntax: 'CREATE USER имя WITHOUT LOGIN',
    params: [['зачем', 'проверить роль, не заводя человеку логин; дать процедуре ограниченные права через <code>WITH EXECUTE AS \'имя\'</code>']],
    examples: [
      { h: 'Проверить роль до того, как в ней появятся люди', write: true, setup: `CREATE ROLE Operatory;
GRANT SELECT ON dbo.Clients TO Operatory;
GRANT INSERT ON dbo.Transactions TO Operatory;`, sql: `CREATE USER proverka WITHOUT LOGIN;
ALTER ROLE Operatory ADD MEMBER proverka;
EXECUTE AS USER = 'proverka';
SELECT t.name,
    HAS_PERMS_BY_NAME('dbo.' + t.name, 'OBJECT', 'SELECT') AS CanSelect,
    HAS_PERMS_BY_NAME('dbo.' + t.name, 'OBJECT', 'INSERT') AS CanInsert
FROM sys.tables t
ORDER BY t.name;
REVERT;
DROP USER proverka;`, note: 'Видны только две таблицы: остальные для этой роли не существуют.' },
      { h: 'Найти таких в базе', write: true, setup: 'CREATE USER proverka WITHOUT LOGIN;', sql: `SELECT name, create_date
FROM sys.database_principals
WHERE type = 'S' AND authentication_type_desc = 'NONE' AND principal_id > 4;` }
    ],
    tips: ['Не путайте с «сиротой»: у того логин был и потерялся, а здесь его и не должно быть.'],
    see: ['execute-as', 'create-user', 'orphaned-users', 'check-permissions'], lesson: 'm29l2', page: ST + 'create-user-transact-sql' });

  A({ id: 'orphaned-users', title: 'Потерянные пользователи', aka: ['orphaned users', 'сирота', 'после восстановления базы не войти', 'sp_change_users_login', 'SID не совпадает'],
    short: 'После переноса базы пользователь есть, а логина с его номером нет: найти и связать',
    syntax: '-- найти: пользователь базы, чей SID не найден среди логинов\n-- исправить\nALTER USER имя WITH LOGIN = логин',
    body: '<p>Пользователь и логин связаны номером SID, а не именем. Базу восстановили на другом сервере — пользователи приехали внутри неё, логины остались на старом. Даже если на новом сервере создать логин с тем же именем, номер у него будет другой.</p>',
    examples: [
      { h: 'Найти всех', write: true, setup: `CREATE LOGIN app1 WITH PASSWORD = N'Tulpan-7-Ozero';
CREATE USER app1 FOR LOGIN app1;
DROP LOGIN app1;`, sql: `SELECT dp.name, dp.type_desc, dp.sid
FROM sys.database_principals dp
LEFT JOIN sys.server_principals sp ON sp.sid = dp.sid
WHERE sp.sid IS NULL AND dp.authentication_type_desc = 'INSTANCE';` },
      { h: 'Связать с новым логином', write: true, setup: `CREATE LOGIN app1 WITH PASSWORD = N'Tulpan-7-Ozero';
CREATE USER app1 FOR LOGIN app1;
DROP LOGIN app1;`, sql: `CREATE LOGIN app1 WITH PASSWORD = N'Vishnya-15-Gora';
ALTER USER app1 WITH LOGIN = app1;
EXECUTE AS LOGIN = 'app1';
SELECT DB_NAME() AS Db, USER_NAME() AS UserName;
REVERT;` }
    ],
    tips: ['Лучше не чинить, а не ломать: перенесите логины вместе с их SID до восстановления базы.', 'Процедура <code>sp_change_users_login</code> устарела, вместо неё — <code>ALTER USER … WITH LOGIN</code>.'],
    see: ['transfer-logins', 'alter-user', 'move-database', 'restore-database'], lesson: 'm29l1', page: 'sql-server/failover-clusters/troubleshoot-orphaned-users-sql-server' });

  A({ id: 'application-role', title: 'Роль приложения', aka: ['APPLICATION ROLE', 'sp_setapprole', 'права только через программу'],
    short: 'Права, которые включает сама программа паролем; без неё у человека их нет',
    syntax: `CREATE APPLICATION ROLE роль WITH PASSWORD = N'пароль' [, DEFAULT_SCHEMA = схема]

EXEC sp_setapprole 'роль', 'пароль', @fCreateCookie = true, @cookie = @c OUTPUT
EXEC sp_unsetapprole @c`,
    params: [
      ['sp_setapprole', 'включить роль. Личные права пользователя в этой базе на время пропадают'],
      ['@cookie', 'метка, чтобы потом вернуться обратно'],
      ['sp_unsetapprole', 'вернуть прежние права']
    ],
    body: '<p>Человек входит под собой и через Excel или SSMS ничего не видит, а программа, включив роль, работает. Слабое место одно: пароль роли лежит в программе.</p>',
    examples: [
      { h: 'Включить и выключить', write: true, sql: `CREATE APPLICATION ROLE KassaApp WITH PASSWORD = N'Tulpan-7-Ozero';
GRANT SELECT ON dbo.Loans TO KassaApp;

DECLARE @c varbinary(8000);
EXEC sp_setapprole 'KassaApp', 'Tulpan-7-Ozero', @fCreateCookie = true, @cookie = @c OUTPUT;
SELECT USER_NAME() AS Now, COUNT(*) AS Loans FROM dbo.Loans;
EXEC sp_unsetapprole @c;
SELECT USER_NAME() AS Back;` },
      { h: 'Неверный пароль роли', write: true, expectError: true, setup: `CREATE APPLICATION ROLE KassaApp WITH PASSWORD = N'Tulpan-7-Ozero';`, sql: `EXEC sp_setapprole 'KassaApp', 'не тот пароль';` }
    ],
    tips: ['Пока роль включена, другие базы доступны только через <code>guest</code>. Для новых программ чаще берут логин службы и процедуры.'],
    see: ['create-role', 'ownership-chaining', 'execute-as'], lesson: 'm29l2', page: ST + 'create-application-role-transact-sql' });

  A({ id: 'check-permissions', title: 'Проверка прав', aka: ['какие у меня права', 'fn_my_permissions', 'HAS_PERMS_BY_NAME', 'кто имеет доступ к таблице', 'sp_helprotect', 'аудит прав'],
    short: 'Что можно мне, что можно другому и кому доступна таблица',
    syntax: `SELECT * FROM sys.fn_my_permissions('dbo.таблица', 'OBJECT')     -- мои права
SELECT HAS_PERMS_BY_NAME('dbo.таблица', 'OBJECT', 'SELECT')      -- 1 или 0
SELECT … FROM sys.database_permissions                          -- кто что получил
EXEC sp_helprotect 'таблица'                                    -- то же готовой справкой`,
    params: [
      ['HAS_PERMS_BY_NAME', 'итог со всеми ролями и запретами: 1 — можно, 0 — нельзя, <code>NULL</code> — ошиблись в имени права или класса'],
      ['fn_my_permissions', 'список всех действующих прав'],
      ['sys.database_permissions', 'только прямые записи <code>GRANT</code> и <code>DENY</code>, без прав из встроенных ролей'],
      ['EXECUTE AS', 'позволяет задать те же вопросы от имени другого человека']
    ],
    examples: [
      { h: 'Что можно другому пользователю', write: true, setup: `CREATE USER operator1 WITHOUT LOGIN;
CREATE ROLE Operatory;
ALTER ROLE Operatory ADD MEMBER operator1;
GRANT SELECT ON dbo.Clients TO Operatory;
GRANT INSERT ON dbo.Transactions TO operator1;`, sql: `EXECUTE AS USER = 'operator1';
SELECT DISTINCT 'Clients' AS Tbl, permission_name FROM sys.fn_my_permissions('dbo.Clients', 'OBJECT')
UNION ALL
SELECT DISTINCT 'Transactions', permission_name FROM sys.fn_my_permissions('dbo.Transactions', 'OBJECT');
REVERT;` },
      { h: 'Кто получил права в базе', write: true, setup: `CREATE USER operator1 WITHOUT LOGIN;
CREATE ROLE Operatory;
GRANT SELECT ON dbo.Clients TO Operatory;
GRANT SELECT ON SCHEMA::dbo TO operator1;
DENY SELECT ON dbo.Employees TO operator1;`, sql: `SELECT USER_NAME(p.grantee_principal_id) AS Who, p.state_desc, p.permission_name,
    p.class_desc,
    CASE p.class_desc WHEN 'OBJECT_OR_COLUMN' THEN OBJECT_NAME(p.major_id)
                      WHEN 'SCHEMA' THEN SCHEMA_NAME(p.major_id) ELSE DB_NAME() END AS OnWhat
FROM sys.database_permissions p
WHERE USER_NAME(p.grantee_principal_id) IN (N'operator1', N'Operatory')
  AND p.permission_name <> 'CONNECT'
ORDER BY Who, OnWhat;` },
      { h: 'Кому доступна таблица', write: true, setup: `CREATE ROLE Operatory;
CREATE ROLE Kreditnyi;
GRANT SELECT ON dbo.Loans TO Operatory;
GRANT SELECT, UPDATE ON dbo.Loans TO Kreditnyi;`, sql: `EXEC sp_helprotect @name = N'Loans';` }
    ],
    tips: ['К прямым правам прибавляйте состав ролей: <code>sys.database_role_members</code>. Участник <code>db_datareader</code> читает всё, хотя в <code>sys.database_permissions</code> про него ни строчки.'],
    see: ['grant', 'execute-as', 'create-role', 'security-checklist', 'role-functions'], lesson: 'm29l2', page: 'relational-databases/system-functions/sys-fn-my-permissions-transact-sql' });
})();
