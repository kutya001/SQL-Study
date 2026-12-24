/* Модуль 29. Безопасность: вход, роли, права, строки и маски, шифрование, аудит */
COURSE.addModule({
  id: 'm29', num: 29, part: 'dba', title: 'Безопасность',
  short: 'Кого пускать на сервер, что ему разрешить, как скрыть лишнее и узнать, кто смотрел оклады.',
  goal: '<p>Данные банка интересны многим: конкуренту, обиженному сотруднику, вирусу, который шифрует диски. Но чаще их теряют без злодеев: всем раздали права «чтобы работало». В этом модуле научимся пускать людей на сервер, давать им ровно то, что нужно для работы, прятать лишнее и видеть, кто что делал.</p>' +
    '<p>Права на учебном сервере настоящие: вы будете смотреть на базу глазами кассира и аналитика и получать настоящие отказы. А шифрование условное, и об этом в уроке сказано отдельно.</p>',
  read: [
    [
      'Документация Microsoft: начало работы с разрешениями',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/security/authentication-access/getting-started-with-database-engine-permissions'
    ],
    [
      'Документация Microsoft: роли уровня базы данных',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/security/authentication-access/database-level-roles'
    ],
    [
      'Документация Microsoft: безопасность на уровне строк',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/security/row-level-security'
    ],
    [
      'Документация Microsoft: прозрачное шифрование данных',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/security/encryption/transparent-data-encryption'
    ],
    [
      'Документация Microsoft: рекомендации по безопасности',
      'https://learn.microsoft.com/ru-ru/sql/relational-databases/security/sql-server-security-best-practices'
    ]
  ],
  lessons: [
    {
      id: 'm29l1', title: 'Кто вошёл: имя входа, пользователь, роль', minutes: 18,
      steps: [
        {
          t: 'text', title: 'Пятница, последний рабочий день',
          html: '<p>Сотрудник уволился в пятницу. В понедельник его отчёт по-прежнему ходит в базу под его именем, а пароль знает половина отдела. Чтобы такого не было, разберёмся, как сервер решает, кого пускать.</p>' +
            '<p>Проверок две, как в бизнес-центре: пропуск на входе и ключ от офиса.</p>' +
            '<table><tr><th></th><th>Имя входа (login)</th><th>Пользователь (user)</th></tr>' +
            '<tr><td>Образ</td><td>пропуск в здание</td><td>ключ от одного офиса</td></tr>' +
            '<tr><td>Где хранится</td><td>на сервере, в базе <code>master</code></td><td>внутри рабочей базы</td></tr>' +
            '<tr><td>На что отвечает</td><td>кто это?</td><td>что ему здесь можно?</td></tr>' +
            '<tr><td>Команда</td><td><code>CREATE LOGIN</code></td><td><code>CREATE USER … FOR LOGIN …</code></td></tr></table>' +
            '<p>Имена входа бывают двух видов:</p>' +
            '<ul><li><b>Windows.</b> Учётная запись <code>[BANK\\timur]</code> или целая группа <code>[BANK\\report_users]</code>. Пароль проверяет Windows, сервер его не знает. Учётную запись отключили — доступ пропал везде сразу. Где возможно, выбирают этот вариант.</li>' +
            '<li><b>SQL Server.</b> Имя и пароль хранит сам сервер, причём вместо пароля — его хеш. Такой вход нужен программам и тем, кого нет в домене.</li></ul>'
        },
        {
          t: 'example', title: 'Пустить новых людей', write: true,
          sql: '-- пропуск на сервер\n' +
            'CREATE LOGIN op_aida WITH PASSWORD = N\'Tulpan-7-Ozero\', DEFAULT_DATABASE = Bank;\n' +
            'CREATE LOGIN [BANK\\report_users] FROM WINDOWS WITH DEFAULT_DATABASE = Bank;\n' +
            'GO\n' +
            '\n' +
            '-- ключ от базы Bank\n' +
            'USE Bank;\n' +
            'CREATE USER op_aida FOR LOGIN op_aida;\n' +
            'CREATE USER ReportUsers FOR LOGIN [BANK\\report_users];\n' +
            'GO\n' +
            '\n' +
            'SELECT u.name AS UserName, l.name AS LoginName, l.type_desc\n' +
            'FROM sys.database_principals u\n' +
            'JOIN sys.server_principals l ON l.sid = u.sid;',
          after: '<p>Один вход <code>[BANK\\report_users]</code> пускает весь отдел отчётов: кто состоит в группе Windows, решает уже администратор домена. Имена входа и пользователя совпадать не обязаны, связь держится на скрытом номере — SID.</p>' +
            '<p>Строка с <code>dbo</code> — это вы. Администратор сервера входит в любую базу как её владелец.</p>' +
            '<p>Поставьте пароль <code>N\'123\'</code>: придёт ошибка 15116. Сервер проверяет пароли по правилам Windows. Проверку можно выключить параметром <code>CHECK_POLICY = OFF</code>, но хорошей причины для этого почти никогда нет.</p>'
        },
        {
          t: 'example', title: 'Пропуск есть, ключа нет', write: true, expectError: true,
          html: '<p>Аиде сделали имя входа, а про базу забыли. Посмотрим её глазами: команда <code>EXECUTE AS</code> надевает на вас чужие права, и пароль для этого не нужен.</p>',
          sql: 'CREATE LOGIN op_aida WITH PASSWORD = N\'Tulpan-7-Ozero\';\n' +
            'GO\n' +
            '\n' +
            'USE master;\n' +
            'EXECUTE AS LOGIN = \'op_aida\';     -- дальше работаем как она\n' +
            'SELECT SUSER_SNAME() AS WhoAmI;\n' +
            'USE Bank;',
          after: '<p>На сервер Аида вошла, а в базу — нет: ошибка 916. Лечится командой <code>CREATE USER op_aida FOR LOGIN op_aida</code> в базе <code>Bank</code>.</p>' +
            '<p><code>EXECUTE AS LOGIN</code> показывает, что увидит человек при входе на сервер, <code>EXECUTE AS USER</code> — что он может внутри текущей базы. Вернуться к себе — <code>REVERT</code>. Так проверяют права до того, как позвонит пользователь.</p>'
        },
        {
          t: 'text', title: 'Права дают роли, а не человеку',
          html: '<p>Права можно выдать лично Аиде. Потом Бакыту. Потом Аида перейдёт в другой отдел… Через год никто не скажет, кому что разрешено. Поэтому права дают <b>роли</b> (role), а людей включают в роль — как должность в штатном расписании.</p>' +
            '<p>Готовые роли есть в каждой базе:</p><table><tr><th>Роль</th><th>Что даёт</th></tr>' +
            '<tr><td><code>db_datareader</code></td><td>читать все таблицы</td></tr>' +
            '<tr><td><code>db_datawriter</code></td><td>добавлять, менять и удалять строки во всех таблицах</td></tr>' +
            '<tr><td><code>db_ddladmin</code></td><td>создавать и менять таблицы, процедуры</td></tr>' +
            '<tr><td><code>db_backupoperator</code></td><td>делать резервные копии базы</td></tr>' +
            '<tr><td><code>db_owner</code></td><td>всё в этой базе, даже удалить её</td></tr></table>' +
            '<p>Свои роли есть и у сервера. Главная — <code>sysadmin</code>: её участнику можно всё, и запреты на него не действуют.</p>' +
            '<div class="key"><b>Минимум прав (least privilege)</b>Человеку и программе дают только то, без чего работа не идёт. Человек ошибся, пароль украли, программу взломали — ущерб не выйдет за границы разрешённого.</div>'
        },
        {
          t: 'example', title: 'Аналитик только читает', write: true, expectError: true,
          sql: 'CREATE USER timur WITHOUT LOGIN;\n' +
            'ALTER ROLE db_datareader ADD MEMBER timur;\n' +
            'GO\n' +
            '\n' +
            'EXECUTE AS USER = \'timur\';\n' +
            'SELECT COUNT(*) AS ClientsCnt FROM Clients;\n' +
            'DELETE FROM Clients WHERE ClientID = 1;',
          after: '<p>Прочитать можно, удалить — ошибка 229: права <code>DELETE</code> нет.</p>' +
            '<p><code>WITHOUT LOGIN</code> создаёт пользователя без имени входа. Войти под ним снаружи нельзя, зато на нём удобно проверять права. Дальше в модуле так и будем делать.</p>' +
            '<p>Роль <code>db_datareader</code> открывает <b>все</b> таблицы, в том числе оклады в <code>Employees</code>. Аналитику это часто лишнее. Как собрать роль с точным набором прав — в следующем уроке.</p>'
        },
        {
          t: 'example', title: 'Кто в каких ролях', write: true,
          sql: 'CREATE USER aida WITHOUT LOGIN;\n' +
            'CREATE USER bakyt WITHOUT LOGIN;\n' +
            'CREATE USER timur WITHOUT LOGIN;\n' +
            '\n' +
            'CREATE ROLE Cashiers;\n' +
            'ALTER ROLE Cashiers ADD MEMBER aida;\n' +
            'ALTER ROLE Cashiers ADD MEMBER bakyt;\n' +
            'ALTER ROLE db_datareader ADD MEMBER timur;\n' +
            '\n' +
            'SELECT r.name AS RoleName, m.name AS MemberName\n' +
            'FROM sys.database_role_members x\n' +
            'JOIN sys.database_principals r ON r.principal_id = x.role_principal_id\n' +
            'JOIN sys.database_principals m ON m.principal_id = x.member_principal_id\n' +
            'ORDER BY RoleName, MemberName;',
          after: '<p>Сохраните последний запрос: с него начинается любой разбор «почему он это видит». Таблица <code>sys.database_principals</code> входит в него дважды — один раз ищем имя роли, второй раз имя участника.</p>' +
            '<p>Для ролей сервера то же самое лежит в <code>sys.server_role_members</code> и <code>sys.server_principals</code>.</p>'
        },
        {
          t: 'text', title: 'Уволился, переехал, потерялся',
          html: '<p>Когда человек уходит, вход сначала <b>отключают</b>, а не удаляют:</p>' +
            '<pre class="sql">ALTER LOGIN op_aida DISABLE;</pre>' +
            '<p>Доступ закрыт в ту же минуту, а всё, что от этого имени работало, видно и поправимо: задания, отчёты, базы, которыми человек владел. Через месяц удаляют пользователя в каждой базе (<code>DROP USER</code>) и сам вход (<code>DROP LOGIN</code>).</p>' +
            '<p>Если удалить только имя входа, пользователь в базе останется без пропуска. Это <b>потерянный пользователь</b> (orphaned user). Чаще он появляется иначе: базу восстановили на другом сервере. Пользователи приехали вместе с базой, а имена входа остались на старом месте. Создать вход с тем же именем мало: номер SID у него другой. Их нужно связать заново:</p>' +
            '<pre class="sql">ALTER USER op_aida WITH LOGIN = op_aida;</pre>'
        },
        {
          t: 'example', title: 'Найти и вернуть потерянного', write: true,
          setup: 'CREATE LOGIN op_aida WITH PASSWORD = N\'Tulpan-7-Ozero\';\n' +
            'CREATE USER op_aida FOR LOGIN op_aida;\n' +
            'DROP LOGIN op_aida;\n' +
            'CREATE LOGIN op_aida WITH PASSWORD = N\'Reka-5-Kamen!\';',
          html: '<p>Базу восстановили из копии, имя входа <code>op_aida</code> создали заново. Аида жалуется, что её не пускает.</p>',
          sql: 'SELECT u.name AS LostUser\n' +
            'FROM sys.database_principals u\n' +
            'LEFT JOIN sys.server_principals l ON l.sid = u.sid\n' +
            'WHERE u.authentication_type_desc = \'INSTANCE\'   -- те, кому нужно имя входа\n' +
            '  AND l.sid IS NULL;\n' +
            '\n' +
            'ALTER USER op_aida WITH LOGIN = op_aida;\n' +
            '\n' +
            'EXECUTE AS LOGIN = \'op_aida\';\n' +
            'SELECT USER_NAME() AS UserInBank;\n' +
            'REVERT;',
          after: '<p>Соединение идёт по <code>sid</code>, поэтому одинаковые имена нас не обманули: пары не нашлось. После <code>ALTER USER</code> Аида входит, и все её роли и права на месте. Удалять и создавать пользователя заново не пришлось.</p>'
        },
        {
          t: 'quiz', id: 'm29l1q1',
          q: '<p>Аида подключилась к серверу, но на <code>USE Bank</code> получила ошибку 916. Что нужно сделать?</p>',
          options: [
            'Сменить ей пароль',
            'Создать для её имени входа пользователя в базе Bank',
            'Добавить её в роль sysadmin',
            'Перезапустить сервер'
          ],
          answer: 1,
          explain: 'Пропуск в здание есть, ключа от офиса нет. Роль sysadmin тоже пустила бы её, но заодно во все базы и с любыми правами.'
        },
        {
          t: 'quiz', id: 'm29l1q2',
          q: '<p>Подрядчик просит для программы касс роль <code>db_owner</code>: «У всех клиентов так, иначе не заработает». Что ответить?</p>',
          options: [
            'Дать: подрядчику виднее',
            'Дать sysadmin, чтобы точно хватило',
            'Дать db_datareader и db_datawriter и забыть',
            'Попросить список таблиц и действий и собрать роль под них'
          ],
          answer: 3,
          explain: 'Взломают программу — взломщик получит её права. С db_owner он сможет удалить базу, с узкой ролью — только то, что умела касса.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm29l1t1', title: 'Новый операционист', write: true,
          text: '<p>В банк пришёл Бакыт. Создайте:</p>' +
            '<ol><li>имя входа <code>op_bakyt</code> с базой по умолчанию <code>Bank</code>; пароль придумайте сами, лишь бы он прошёл проверку: не короче 8 символов, большие и маленькие буквы, цифры;</li>' +
            '<li>пользователя <code>op_bakyt</code> в базе <code>Bank</code> для этого входа;</li>' +
            '<li>членство в готовой роли <code>db_datareader</code>.</li></ol>',
          solution: 'CREATE LOGIN op_bakyt WITH PASSWORD = N\'Issyk-Kul-2026\', DEFAULT_DATABASE = Bank;\n' +
            'GO\n' +
            '\n' +
            'CREATE USER op_bakyt FOR LOGIN op_bakyt;\n' +
            'ALTER ROLE db_datareader ADD MEMBER op_bakyt;',
          probe: [
            {
              sql: 'SELECT name, default_database_name, is_disabled FROM sys.sql_logins WHERE name = \'op_bakyt\';',
              msg: 'Имена входа не такие, как в задании'
            },
            {
              sql: 'EXECUTE AS LOGIN = \'op_bakyt\'; SELECT USER_NAME() AS UserInBank, COUNT(*) AS ClientsCnt FROM Clients; REVERT;',
              msg: 'Бакыт должен войти в базу и прочитать клиентов'
            },
            { sql: 'EXECUTE AS LOGIN = \'op_bakyt\'; DELETE FROM ImportRaw;', msg: 'Менять данные Бакыту нельзя' }
          ],
          hint: 'Три команды: CREATE LOGIN, CREATE USER … FOR LOGIN …, ALTER ROLE … ADD MEMBER ….',
          wrong: [
            'CREATE LOGIN op_bakyt WITH PASSWORD = N\'Issyk-Kul-2026\', DEFAULT_DATABASE = Bank; ALTER SERVER ROLE sysadmin ADD MEMBER op_bakyt;',
            'CREATE LOGIN op_bakyt WITH PASSWORD = N\'Issyk-Kul-2026\', DEFAULT_DATABASE = Bank; CREATE USER op_bakyt FOR LOGIN op_bakyt;',
            'CREATE LOGIN op_bakyt WITH PASSWORD = N\'Issyk-Kul-2026\'; CREATE USER op_bakyt FOR LOGIN op_bakyt; ALTER ROLE db_datareader ADD MEMBER op_bakyt;'
          ],
          alsoOk: [
            'USE master; CREATE LOGIN op_bakyt WITH PASSWORD = \'Qwerty_12345\' MUST_CHANGE, DEFAULT_DATABASE = [Bank], CHECK_EXPIRATION = ON; USE Bank; CREATE USER op_bakyt; EXEC sp_addrolemember \'db_datareader\', \'op_bakyt\';'
          ]
        },
        {
          t: 'quiz', id: 'm29l1t2',
          q: '<p>Отдел отчётов — двенадцать человек, у всех учётные записи в домене. Каждый месяц кто-то приходит и уходит. Как удобнее пускать их на сервер?</p>',
          options: [
            'Двенадцать имён входа SQL с паролями',
            'Одно общее имя входа SQL на весь отдел',
            'Одно имя входа для группы Windows',
            'Роль sysadmin для начальника отдела'
          ],
          answer: 2,
          explain: 'Состав группы ведёт администратор домена, на сервере ничего менять не надо. А общий пароль на двенадцать человек не оставляет шансов узнать, кто именно удалил строки.'
        },
        {
          t: 'task', id: 'm29l1t3', title: 'Закрыть вход', write: true,
          setup: 'CREATE LOGIN op_aida WITH PASSWORD = N\'Tulpan-7-Ozero\';\n' +
            'CREATE USER op_aida FOR LOGIN op_aida;\n' +
            'ALTER ROLE db_datareader ADD MEMBER op_aida;\n' +
            'ALTER ROLE db_datawriter ADD MEMBER op_aida;',
          text: '<p>Аида увольняется сегодня. Под её именем ещё работает отчёт, разбираться с ним будут на следующей неделе. Закройте ей <b>вход на сервер</b> прямо сейчас, но ничего не удаляйте. Заодно исключите пользователя <code>op_aida</code> из роли <code>db_datawriter</code>.</p>',
          solution: 'ALTER LOGIN op_aida DISABLE;\nALTER ROLE db_datawriter DROP MEMBER op_aida;',
          probe: [
            { sql: 'SELECT name, is_disabled FROM sys.sql_logins WHERE name = \'op_aida\';', msg: 'Имена входа не такие, как в задании' },
            {
              sql: 'SELECT r.name AS RoleName, m.name AS MemberName FROM sys.database_role_members x JOIN sys.database_principals r ON r.principal_id = x.role_principal_id JOIN sys.database_principals m ON m.principal_id = x.member_principal_id;',
              msg: 'Состав ролей не такой, как в задании'
            }
          ],
          wrong: [
            'DROP LOGIN op_aida; ALTER ROLE db_datawriter DROP MEMBER op_aida;',
            'ALTER ROLE db_datawriter DROP MEMBER op_aida;',
            'ALTER LOGIN op_aida DISABLE; DROP USER op_aida;'
          ],
          alsoOk: ['EXEC sp_droprolemember \'db_datawriter\', \'op_aida\'; ALTER LOGIN op_aida DISABLE;']
        },
        {
          t: 'task', id: 'm29l1t4', title: 'Кому можно слишком много', write: true,
          setup: 'CREATE USER aida WITHOUT LOGIN;\n' +
            'CREATE USER timur WITHOUT LOGIN;\n' +
            'CREATE USER vendor WITHOUT LOGIN;\n' +
            'CREATE USER nurgul WITHOUT LOGIN;\n' +
            'ALTER ROLE db_datareader ADD MEMBER aida;\n' +
            'ALTER ROLE db_owner ADD MEMBER vendor;\n' +
            'ALTER ROLE db_owner ADD MEMBER timur;\n' +
            'ALTER ROLE db_ddladmin ADD MEMBER nurgul;',
          text: '<p>Проверяем базу <code>Bank</code>. Выведите всех, кто состоит в ролях <code>db_owner</code> и <code>db_ddladmin</code>, кроме самого владельца <code>dbo</code>. Столбцы: <code>RoleName</code> — роль, <code>MemberName</code> — участник.</p>',
          solution: 'SELECT r.name AS RoleName, m.name AS MemberName\n' +
            'FROM sys.database_role_members x\n' +
            'JOIN sys.database_principals r ON r.principal_id = x.role_principal_id\n' +
            'JOIN sys.database_principals m ON m.principal_id = x.member_principal_id\n' +
            'WHERE r.name IN (\'db_owner\', \'db_ddladmin\')\n' +
            '  AND m.name <> \'dbo\';',
          check: { result: true, names: true },
          hint: 'Запрос из урока и WHERE по именам ролей.',
          wrong: [
            'SELECT r.name AS RoleName, m.name AS MemberName FROM sys.database_role_members x JOIN sys.database_principals r ON r.principal_id = x.role_principal_id JOIN sys.database_principals m ON m.principal_id = x.member_principal_id;',
            'SELECT r.name AS RoleName, m.name AS MemberName FROM sys.database_role_members x JOIN sys.database_principals r ON r.principal_id = x.member_principal_id JOIN sys.database_principals m ON m.principal_id = x.role_principal_id WHERE m.name IN (\'db_owner\', \'db_ddladmin\') AND r.name <> \'dbo\';'
          ],
          alsoOk: [
            'SELECT USER_NAME(role_principal_id) AS RoleName, USER_NAME(member_principal_id) AS MemberName FROM sys.database_role_members WHERE USER_NAME(role_principal_id) IN (\'db_owner\', \'db_ddladmin\') AND member_principal_id <> 1;'
          ]
        },
        {
          t: 'order', id: 'm29l1t5',
          q: '<p>Программист, который вёл половину отчётов, увольняется. Расставьте шаги.</p>',
          items: [
            'Отключить имя входа: ALTER LOGIN … DISABLE',
            'Найти, что работает от его имени: задания, отчёты, базы во владении',
            'Передать всё это другому владельцу',
            'Удалить пользователя в каждой базе: DROP USER',
            'Удалить имя входа: DROP LOGIN'
          ],
          explain: 'Сначала закрываем дверь, потом разбираем вещи. Если начать с DROP LOGIN, в базах останутся потерянные пользователи, а ночные отчёты сломаются без предупреждения.'
        }
      ]
    },
    {
      id: 'm29l2', title: 'Права: GRANT, DENY, REVOKE', minutes: 19,
      steps: [
        {
          t: 'text', title: 'Три слова и одно правило',
          html: '<pre class="sql">GRANT  SELECT ON dbo.Clients TO   Cashiers;   -- разрешить\nDENY   SELECT ON dbo.Clients TO   Cashiers;   -- запретить\nREVOKE SELECT ON dbo.Clients FROM Cashiers;   -- убрать запись</pre>' +
            '<p>Представьте список у охранника. <code>GRANT</code> вписывает «пускать», <code>DENY</code> — «не пускать», <code>REVOKE</code> стирает строку: ни того ни другого. Дальше охранник рассуждает так:</p>' +
            '<ol><li>есть хоть один запрет — нельзя, сколько бы разрешений ни было;</li>' +
            '<li>запретов нет, а разрешение есть — можно;</li><li>нет ничего — нельзя.</li></ol>' +
            '<p>Он смотрит на все строки сразу: и на личные, и на строки каждой роли, в которой человек состоит. Владельца базы и участников <code>sysadmin</code> охранник не проверяет.</p>' +
            '<table><tr><th>Право</th><th>Что разрешает</th></tr>' +
            '<tr><td><code>SELECT</code>, <code>INSERT</code>, <code>UPDATE</code>, <code>DELETE</code></td><td>работать со строками</td></tr>' +
            '<tr><td><code>EXECUTE</code></td><td>вызывать процедуры</td></tr>' +
            '<tr><td><code>ALTER</code></td><td>менять устройство таблицы или процедуры</td></tr>' +
            '<tr><td><code>VIEW DEFINITION</code></td><td>читать код процедур и представлений</td></tr>' +
            '<tr><td><code>CONTROL</code></td><td>всё, что можно делать с этим объектом</td></tr></table>'
        },
        {
          t: 'example', title: 'Роль кассира', write: true, expectError: true,
          sql: 'CREATE ROLE Cashiers;\n' +
            'CREATE USER aida WITHOUT LOGIN;\n' +
            'ALTER ROLE Cashiers ADD MEMBER aida;\n' +
            '\n' +
            'GRANT SELECT ON dbo.Clients TO Cashiers;\n' +
            'GRANT SELECT, INSERT ON dbo.Transactions TO Cashiers;\n' +
            'GO\n' +
            '\n' +
            'EXECUTE AS USER = \'aida\';\n' +
            'SELECT name FROM sys.tables;\n' +
            'SELECT COUNT(*) AS Ops FROM Transactions;\n' +
            '\n' +
            'UPDATE Transactions\n' +
            'SET Amount = 0\n' +
            'WHERE TransactionID = 510216;',
          after: '<p>Аида видит две таблицы из девяти: остальных для неё как будто нет. Провести операцию она может, исправить проведённую — нет, ошибка 229. Так и задумано: ошибку в кассе исправляют обратной операцией, а не правкой старой.</p>' +
            '<p>Права выданы роли. Придёт новый кассир — понадобится одна команда <code>ALTER ROLE Cashiers ADD MEMBER …</code>.</p>'
        },
        {
          t: 'example', title: 'Запрет сильнее разрешения', write: true, expectError: true,
          html: '<p>Аналитикам нужны все таблицы, кроме окладов. Право на схему <code>SCHEMA::dbo</code> действует сразу на все таблицы в ней, даже на те, которые создадут завтра.</p>',
          sql: 'CREATE ROLE Analysts;\n' +
            'CREATE USER timur WITHOUT LOGIN;\n' +
            'ALTER ROLE Analysts ADD MEMBER timur;\n' +
            '\n' +
            'GRANT SELECT ON SCHEMA::dbo TO Analysts;\n' +
            'DENY  SELECT ON dbo.Employees TO Analysts;\n' +
            'GRANT SELECT ON dbo.Employees TO timur;     -- «ну мне-то можно»\n' +
            'GO\n' +
            '\n' +
            'EXECUTE AS USER = \'timur\';\n' +
            'SELECT COUNT(*) AS Loans FROM Loans;\n' +
            'SELECT COUNT(*) AS Staff FROM Employees;',
          after: '<p>Личное разрешение не помогло: одна запись <code>DENY</code> перекрыла оба <code>GRANT</code>. Это удобно, когда нужно закрыть одну таблицу из сотни.</p>' +
            '<p>И это же опасно. <code>DENY … TO public</code> закроет таблицу всем, кроме администраторов: в роли <code>public</code> состоит каждый пользователь базы. А через год никто не вспомнит, почему у человека «есть права, но не работает». Поэтому в обычной жизни обходятся без <code>DENY</code>: просто не выдают лишнего.</p>'
        },
        {
          t: 'example', title: 'REVOKE — это не запрет', write: true,
          setup: 'CREATE ROLE Cashiers;\n' +
            'CREATE ROLE Managers;\n' +
            'CREATE USER aida WITHOUT LOGIN;\n' +
            'GRANT SELECT ON dbo.Clients TO Cashiers;\n' +
            'GRANT SELECT ON dbo.Clients TO Managers;\n' +
            'ALTER ROLE Cashiers ADD MEMBER aida;\n' +
            'ALTER ROLE Managers ADD MEMBER aida;',
          html: '<p>Аида состоит в двух ролях, <code>Cashiers</code> и <code>Managers</code>, и обе читают клиентов. У кассиров это право забирают.</p>',
          sql: 'REVOKE SELECT ON dbo.Clients FROM Cashiers;\n' +
            'GO\n' +
            '\n' +
            'EXECUTE AS USER = \'aida\';\n' +
            'SELECT COUNT(*) AS StillVisible FROM Clients;\n' +
            'REVERT;\n' +
            '\n' +
            'SELECT pr.name AS Who, p.state_desc, p.permission_name,\n' +
            '       OBJECT_NAME(p.major_id) AS ObjectName\n' +
            'FROM sys.database_permissions p\n' +
            'JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id\n' +
            'WHERE p.major_id = OBJECT_ID(\'dbo.Clients\');',
          after: '<p>Аида по-прежнему видит клиентов: осталась вторая роль. <code>REVOKE</code> только стирает строку в списке. Точно так же он стирает и <code>DENY</code>.</p>' +
            '<p>Нижняя таблица — тот самый список у охранника: кому, что и на какой объект. Представление <code>sys.database_permissions</code> хранит все записи базы. Объект там записан номером: <code>OBJECT_ID</code> узнаёт номер по имени, <code>OBJECT_NAME</code> — имя по номеру.</p>'
        },
        {
          t: 'text', title: 'На каком этаже выдавать',
          html: '<table><tr><th>Уровень</th><th>Пример</th></tr>' +
            '<tr><td>Сервер (из базы <code>master</code>)</td><td><code>GRANT VIEW SERVER STATE TO mon_app;</code></td></tr>' +
            '<tr><td>База</td><td><code>GRANT CREATE TABLE TO Devs;</code></td></tr>' +
            '<tr><td>Схема</td><td><code>GRANT SELECT ON SCHEMA::hr TO HrUsers;</code></td></tr>' +
            '<tr><td>Таблица, процедура</td><td><code>GRANT EXECUTE ON dbo.GetClient TO Cashiers;</code></td></tr>' +
            '<tr><td>Столбцы</td><td><code>GRANT SELECT ON dbo.Employees (FullName, Position) TO Reception;</code></td></tr></table>' +
            '<p>Право действует на всё, что ниже: разрешение на схему — это разрешение на каждую её таблицу. Поэтому удобно заранее разложить таблицы по схемам: кадры — в <code>hr</code>, кредиты — в <code>loans</code>. Тогда вместо сотни команд хватит пяти.</p>' +
            '<div class="note"><b>Странное исключение.</b> <code>DENY</code> на всю таблицу не перекрывает <code>GRANT</code> на отдельный столбец. Microsoft сохраняет это ради старых программ и обещает убрать. Не смешивайте то и другое на одной таблице.</div>'
        },
        {
          t: 'example', title: 'Справочник без окладов', write: true, expectError: true,
          html: '<p>Приёмной нужен список сотрудников с должностями. Оклады — нет.</p>',
          sql: 'CREATE USER reception WITHOUT LOGIN;\n' +
            'GRANT SELECT ON dbo.Employees (FullName, Position, BranchID) TO reception;\n' +
            'GO\n' +
            '\n' +
            'EXECUTE AS USER = \'reception\';\n' +
            'SELECT FullName, Position\n' +
            'FROM Employees\n' +
            'WHERE BranchID = 4;\n' +
            '\n' +
            'SELECT * FROM Employees;',
          after: '<p>Первый запрос прошёл, второй — ошибка 230: сервер называет столбец, на который нет прав. Звёздочка берёт все столбцы, поэтому программа, которая пишет <code>SELECT *</code>, под такими правами сломается.</p>' +
            '<p>Так можно выдать <code>SELECT</code> и <code>UPDATE</code>. <code>INSERT</code> и <code>DELETE</code> работают со строкой целиком, для столбцов их нет.</p>'
        },
        {
          t: 'example', title: 'Что мне можно?',
          setup: 'CREATE ROLE Cashiers;\n' +
            'CREATE USER aida WITHOUT LOGIN;\n' +
            'ALTER ROLE Cashiers ADD MEMBER aida;\n' +
            'GRANT SELECT ON dbo.Clients TO Cashiers;\n' +
            'GRANT SELECT, INSERT ON dbo.Transactions TO Cashiers;',
          html: '<p>«Не работает» по телефону — не диагноз. Спросим у сервера, что разрешено Аиде.</p>',
          sql: 'EXECUTE AS USER = \'aida\';\n' +
            '\n' +
            'SELECT permission_name\n' +
            'FROM fn_my_permissions(\'dbo.Transactions\', \'OBJECT\')\n' +
            'WHERE subentity_name = \'\';\n' +
            '\n' +
            'SELECT HAS_PERMS_BY_NAME(\'dbo.Transactions\', \'OBJECT\', \'INSERT\') AS CanInsert,\n' +
            '       HAS_PERMS_BY_NAME(\'dbo.Transactions\', \'OBJECT\', \'DELETE\') AS CanDelete,\n' +
            '       IS_ROLEMEMBER(\'Cashiers\') AS IsCashier;\n' +
            '\n' +
            'REVERT;',
          after: '<p><code>fn_my_permissions</code> перечисляет действующие права — уже с учётом всех ролей и запретов. <code>HAS_PERMS_BY_NAME</code> отвечает на один вопрос: 1 — можно, 0 — нельзя. Условие <code>subentity_name = \'\'</code> оставляет права на таблицу целиком, без перечня столбцов.</p>'
        },
        {
          t: 'text', title: 'План прав на одном листе',
          html: '<p>Права начинают не с команд, а с таблицы. Слева — работа, сверху — данные:</p>' +
            '<table><tr><th>Роль</th><th>Clients</th><th>Accounts</th><th>Transactions</th><th>Employees</th></tr>' +
            '<tr><td>Кассиры</td><td>читать</td><td>читать</td><td>читать, добавлять</td><td>—</td></tr>' +
            '<tr><td>Аналитики</td><td>читать</td><td>читать</td><td>читать</td><td>—</td></tr>' +
            '<tr><td>Кадры</td><td>—</td><td>—</td><td>—</td><td>читать, добавлять, менять</td></tr></table>' +
            '<ol><li>Запишите, какая работа делается в базе, а не какие есть люди.</li>' +
            '<li>Заполните таблицу вместе с начальниками отделов. Прочерк — тоже ответ.</li>' +
            '<li>Превратите её в скрипт: роль, <code>GRANT</code>, участники.</li>' +
            '<li>Проверьте каждую роль через <code>EXECUTE AS</code>: и то, что должно работать, и то, что не должно.</li>' +
            '<li>Храните скрипт. Восстановите базу или заведёте новую — права вернутся за минуту.</li></ol>' +
            '<p>Цепочка целиком: человек → группа Windows → имя входа → пользователь → роль → право. Меняется обычно только первое звено.</p>'
        },
        {
          t: 'quiz', id: 'm29l2q1',
          q: '<p>У роли <code>Analysts</code> есть <code>GRANT SELECT ON SCHEMA::dbo</code>. У роли <code>Interns</code> — <code>DENY SELECT ON dbo.Accounts</code>. Стажёр состоит в обеих. Что он увидит в <code>Accounts</code>?</p>',
          options: ['Все строки: право на схему выше', 'Ничего: ошибка 229', 'Пустую таблицу', 'Только свои счета'],
          answer: 1,
          explain: 'Записи складываются со всех ролей, и любой DENY побеждает. Пустой таблицы не бывает: сервер прямо говорит, что права нет.'
        },
        {
          t: 'quiz', id: 'm29l2q2',
          q: '<p>Пользователю когда-то написали <code>DENY SELECT ON dbo.Loans TO timur</code>. Теперь доступ нужен, а роль Тимура читает всю схему. Что выполнить?</p>',
          options: [
            '<code>REVOKE SELECT ON dbo.Loans TO timur</code>',
            '<code>DROP DENY ON dbo.Loans</code>',
            '<code>ALTER ROLE db_owner ADD MEMBER timur</code>',
            '<code>DENY SELECT ON dbo.Loans TO public</code>'
          ],
          answer: 0,
          explain: 'REVOKE стирает запись о запрете, и снова действует право роли. Даже db_owner не поможет, пока личный DENY на месте.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm29l2t1', title: 'Кредитный отдел', write: true,
          setup: 'CREATE USER bermet WITHOUT LOGIN;',
          text: '<p>Создайте роль <code>CreditDept</code> и включите в неё пользователя <code>bermet</code>. Роли разрешите:</p>' +
            '<ul><li>читать <code>Clients</code>, <code>LoanProducts</code> и <code>Loans</code>;</li>' +
            '<li>добавлять и менять строки в <code>Loans</code>.</li></ul>' +
            '<p>Больше ничего: ни удаления, ни других таблиц.</p>',
          solution: 'CREATE ROLE CreditDept;\n' +
            'ALTER ROLE CreditDept ADD MEMBER bermet;\n' +
            '\n' +
            'GRANT SELECT ON dbo.Clients TO CreditDept;\n' +
            'GRANT SELECT ON dbo.LoanProducts TO CreditDept;\n' +
            'GRANT SELECT, INSERT, UPDATE ON dbo.Loans TO CreditDept;',
          probe: [
            { sql: 'EXECUTE AS USER = \'bermet\'; SELECT name FROM sys.tables; REVERT;', msg: 'Бермет должна видеть ровно три таблицы' },
            {
              sql: 'EXECUTE AS USER = \'bermet\'; SELECT HAS_PERMS_BY_NAME(\'dbo.Loans\', \'OBJECT\', \'SELECT\') AS CanSelect, HAS_PERMS_BY_NAME(\'dbo.Loans\', \'OBJECT\', \'INSERT\') AS CanInsert, HAS_PERMS_BY_NAME(\'dbo.Loans\', \'OBJECT\', \'UPDATE\') AS CanUpdate, HAS_PERMS_BY_NAME(\'dbo.Loans\', \'OBJECT\', \'DELETE\') AS CanDelete, HAS_PERMS_BY_NAME(\'dbo.Clients\', \'OBJECT\', \'UPDATE\') AS CanEditClients; REVERT;',
              msg: 'Права на Loans и Clients не те'
            },
            {
              sql: 'SELECT pr.name AS Who, p.permission_name FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id WHERE pr.name = \'bermet\';',
              msg: 'Права нужно выдать роли, а не лично Бермет'
            }
          ],
          hint: 'Несколько прав перечисляют через запятую: GRANT SELECT, INSERT, UPDATE ON … TO ….',
          wrong: [
            'CREATE ROLE CreditDept; ALTER ROLE CreditDept ADD MEMBER bermet; GRANT SELECT ON SCHEMA::dbo TO CreditDept; GRANT INSERT, UPDATE ON dbo.Loans TO CreditDept;',
            'CREATE ROLE CreditDept; ALTER ROLE CreditDept ADD MEMBER bermet; GRANT SELECT ON dbo.Clients TO bermet; GRANT SELECT ON dbo.LoanProducts TO bermet; GRANT SELECT, INSERT, UPDATE ON dbo.Loans TO bermet;',
            'CREATE ROLE CreditDept; GRANT SELECT ON dbo.Clients TO CreditDept; GRANT SELECT ON dbo.LoanProducts TO CreditDept; GRANT SELECT, INSERT, UPDATE ON dbo.Loans TO CreditDept;'
          ],
          alsoOk: [
            'CREATE ROLE CreditDept AUTHORIZATION dbo; GRANT SELECT ON Loans TO CreditDept; GRANT INSERT ON Loans TO CreditDept; GRANT UPDATE ON Loans TO CreditDept; GRANT SELECT ON OBJECT::dbo.Clients TO CreditDept; GRANT SELECT ON OBJECT::dbo.LoanProducts TO CreditDept; ALTER ROLE CreditDept ADD MEMBER bermet;'
          ]
        },
        {
          t: 'quiz', id: 'm29l2t2',
          q: '<p>Кассиру выдали только <code>GRANT DELETE ON dbo.ImportRaw</code>. Что произойдёт с командой <code>DELETE FROM ImportRaw WHERE RowID = 3;</code>?</p>',
          options: [
            'Строка удалится',
            'Удалятся все строки',
            'Команда удалит строку, но не покажет её',
            'Ошибка 229: чтобы проверить условие, нужно ещё право SELECT'
          ],
          answer: 3,
          explain: 'WHERE читает столбец RowID, а права на чтение нет. DELETE без условия прошёл бы. Поэтому право менять строки обычно выдают вместе с SELECT.'
        },
        {
          t: 'task', id: 'm29l2t3', title: 'Всё, кроме окладов', write: true,
          setup: 'CREATE ROLE Analysts;\n' +
            'CREATE USER timur WITHOUT LOGIN;\n' +
            'ALTER ROLE Analysts ADD MEMBER timur;\n' +
            'GRANT SELECT ON SCHEMA::dbo TO Analysts;',
          text: '<p>Роль <code>Analysts</code> читает всю схему <code>dbo</code>. Список сотрудников аналитикам нужен, а <b>оклады</b> — нет. Одной командой запретите роли читать столбец <code>Salary</code> таблицы <code>Employees</code>. Остальные столбцы и таблицы должны остаться доступны.</p>',
          solution: 'DENY SELECT ON dbo.Employees (Salary) TO Analysts;',
          probe: [
            { sql: 'EXECUTE AS USER = \'timur\'; SELECT Salary FROM Employees;', msg: 'Оклады Тимур видеть не должен' },
            {
              sql: 'EXECUTE AS USER = \'timur\'; SELECT EmployeeID, FullName, Position FROM Employees; REVERT;',
              msg: 'Остальные столбцы Employees должны читаться'
            },
            {
              sql: 'EXECUTE AS USER = \'timur\'; SELECT COUNT(*) AS Cnt FROM Accounts; REVERT;',
              msg: 'Другие таблицы должны остаться доступны'
            }
          ],
          hint: 'Столбец указывают в скобках после имени таблицы.',
          wrong: [
            'DENY SELECT ON dbo.Employees TO Analysts;',
            'REVOKE SELECT ON SCHEMA::dbo FROM Analysts;',
            'REVOKE SELECT ON dbo.Employees (Salary) FROM Analysts;'
          ],
          alsoOk: ['DENY SELECT (Salary) ON OBJECT::dbo.Employees TO Analysts;']
        },
        {
          t: 'task', id: 'm29l2t4', title: 'Снять старый запрет', write: true,
          setup: 'CREATE ROLE Accounting;\n' +
            'CREATE USER nurgul WITHOUT LOGIN;\n' +
            'ALTER ROLE Accounting ADD MEMBER nurgul;\n' +
            'GRANT SELECT ON dbo.Accounts TO Accounting;\n' +
            'GRANT SELECT ON dbo.Transactions TO Accounting;\n' +
            'DENY SELECT ON dbo.Accounts TO nurgul;',
          text: '<p>Нургуль перешла в бухгалтерию и состоит в роли <code>Accounting</code>, но таблицу <code>Accounts</code> открыть не может: на ней висит личный запрет с прошлой работы. Верните ей доступ так, чтобы у пользователя <code>nurgul</code> <b>не осталось личных записей</b> о таблицах: пусть действуют только права роли.</p>',
          solution: 'REVOKE SELECT ON dbo.Accounts TO nurgul;',
          probe: [
            { sql: 'EXECUTE AS USER = \'nurgul\'; SELECT COUNT(*) AS Cnt FROM Accounts; REVERT;', msg: 'Нургуль должна читать счета' },
            {
              sql: 'SELECT p.state_desc, p.permission_name FROM sys.database_permissions p WHERE p.grantee_principal_id = USER_ID(\'nurgul\') AND p.permission_name <> \'CONNECT\';',
              msg: 'Личных записей у Нургуль быть не должно'
            }
          ],
          hint: 'Какая из трёх команд стирает запись, не добавляя новой?',
          wrong: [
            'GRANT SELECT ON dbo.Accounts TO nurgul;',
            'GRANT SELECT ON dbo.Accounts TO Accounting;',
            'ALTER ROLE db_datareader ADD MEMBER nurgul;'
          ],
          alsoOk: ['REVOKE SELECT ON OBJECT::dbo.Accounts FROM nurgul;']
        },
        {
          t: 'task', id: 'm29l2t5', title: 'Кто добрался до сотрудников', write: true,
          setup: 'CREATE USER aida WITHOUT LOGIN;\n' +
            'CREATE USER vendor WITHOUT LOGIN;\n' +
            'CREATE ROLE HrUsers;\n' +
            'CREATE ROLE Analysts;\n' +
            'GRANT SELECT, UPDATE ON dbo.Employees TO HrUsers;\n' +
            'DENY SELECT ON dbo.Employees TO Analysts;\n' +
            'GRANT SELECT ON dbo.Employees TO vendor;\n' +
            'GRANT SELECT ON dbo.Clients TO aida;',
          text: '<p>По представлениям <code>sys.database_permissions</code> и <code>sys.database_principals</code> выведите все записи о таблице <code>dbo.Employees</code>: <code>Who</code> — имя роли или пользователя, <code>StateDesc</code> — разрешено или запрещено (<code>state_desc</code>), <code>PermissionName</code> — какое право (<code>permission_name</code>).</p>',
          solution: 'SELECT pr.name AS Who,\n' +
            '       p.state_desc AS StateDesc,\n' +
            '       p.permission_name AS PermissionName\n' +
            'FROM sys.database_permissions p\n' +
            'JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id\n' +
            'WHERE p.major_id = OBJECT_ID(\'dbo.Employees\');',
          check: { result: true, names: true },
          hint: 'Номер таблицы лежит в major_id. Узнать номер по имени: OBJECT_ID(\'dbo.Employees\').',
          wrong: [
            'SELECT pr.name AS Who, p.state_desc AS StateDesc, p.permission_name AS PermissionName FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id;',
            'SELECT pr.name AS Who, p.state_desc AS StateDesc, p.permission_name AS PermissionName FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantor_principal_id WHERE p.major_id = OBJECT_ID(\'dbo.Employees\');'
          ],
          alsoOk: [
            'SELECT USER_NAME(grantee_principal_id) AS Who, state_desc AS StateDesc, permission_name AS PermissionName FROM sys.database_permissions WHERE class_desc = \'OBJECT_OR_COLUMN\' AND OBJECT_NAME(major_id) = \'Employees\';'
          ]
        }
      ]
    },
    {
      id: 'm29l3', title: 'Процедура как дверь, строки и маски', minutes: 20,
      steps: [
        {
          t: 'text', title: 'Кассовое окно',
          html: '<p>Клиент банка не ходит в хранилище. Он подходит к окну, называет номер счёта и получает ответ. Базу можно устроить так же: таблицы закрыты, а наружу выведено окно — <b>хранимая процедура</b> (stored procedure). Это готовый запрос с именем и параметрами, который лежит в базе и вызывается командой <code>EXEC</code>. Писать процедуры учит модуль 22, а администратору важно знать, как выдавать на них права.</p>' +
            '<p>Кассиру дают только право <code>EXECUTE</code> на процедуру. Прав на таблицу у него нет, но процедура таблицу читает. Почему сервер это позволяет? У процедуры и таблицы <b>один владелец</b>. Раз владелец сам положил таблицу за окно, сервер не проверяет её отдельно. Это называется <b>цепочкой владения</b> (ownership chain).</p>' +
            '<ul><li>Точно так же работают представления и функции.</li>' +
            '<li>Права на таблицу по цепочке не проверяются совсем, поэтому не сработает и <code>DENY</code> на неё.</li>' +
            '<li>Цепочка рвётся, если у таблицы другой владелец.</li>' +
            '<li>Рвётся она и тогда, когда процедура собирает текст запроса на ходу (<code>EXEC (@sql)</code>). Для такого текста права проверяются как обычно. Тогда процедуре дописывают <code>WITH EXECUTE AS OWNER</code> — «работай от имени владельца».</li></ul>'
        },
        {
          t: 'example', title: 'В таблицу нельзя, в окно можно', write: true, expectError: true,
          sql: 'CREATE PROCEDURE dbo.GetClientCard\n' +
            '    @ClientID int\n' +
            'AS\n' +
            'SELECT ClientID, LastName, FirstName, City\n' +
            'FROM dbo.Clients\n' +
            'WHERE ClientID = @ClientID;\n' +
            'GO\n' +
            '\n' +
            'CREATE USER aida WITHOUT LOGIN;\n' +
            'GRANT EXECUTE ON dbo.GetClientCard TO aida;\n' +
            'GO\n' +
            '\n' +
            'EXECUTE AS USER = \'aida\';\n' +
            'EXEC dbo.GetClientCard @ClientID = 5;\n' +
            'SELECT * FROM dbo.Clients;',
          after: '<p>Через окно Аида получила карточку одного клиента. Выгрузить всю таблицу она не может: ошибка 229. А ещё не увидела телефон и дату рождения, потому что процедура их не показывает.</p>' +
            '<p>Заодно процедура ставит вежливые границы: по одному клиенту за раз. Украсть базу по одной карточке намного труднее, чем одной командой.</p>'
        },
        {
          t: 'text', title: 'Каждому — свои строки',
          html: '<p>Операторы филиалов работают в одной таблице <code>Clients</code>, но Оше незачем видеть клиентов Нарына. Права на таблицу и столбцы тут бессильны: нужны права <b>на строки</b>. Для этого есть безопасность на уровне строк (row-level security, RLS). В ней две части:</p>' +
            '<ol><li><b>Функция-условие.</b> Получает значение из строки, например номер филиала, и отвечает: вернула строчку — можно, не вернула — нельзя.</li>' +
            '<li><b>Политика безопасности</b> (security policy). Привязывает функцию к таблице. С этого момента сервер сам дописывает условие к каждому запросу.</li></ol>' +
            '<table><tr><th>Вид условия</th><th>Что делает</th></tr>' +
            '<tr><td><code>FILTER</code></td><td>молча прячет чужие строки при чтении, изменении и удалении</td></tr>' +
            '<tr><td><code>BLOCK</code></td><td>не даёт записать чужую строку: ошибка 33504</td></tr></table>' +
            '<p>Программу переписывать не нужно. Запрос <code>SELECT * FROM Clients</code> остаётся тем же, просто ответ у каждого свой.</p>' +
            '<div class="warn"><b>Политика действует на всех, даже на администратора</b>Если в функции не сказано, что владельцу <code>dbo</code> можно всё, он увидит пустую таблицу. А заметить фильтр по ответу нельзя: ошибки нет, строк просто меньше.</div>'
        },
        {
          t: 'example', title: 'Филиал видит своих клиентов', write: true,
          html: '<p>Кто какой филиал ведёт, записано в таблице <code>sec.UserBranch</code>. Функция пропускает строку, если там есть (<code>EXISTS</code>) пара «этот пользователь — этот филиал».</p>',
          sql: 'CREATE SCHEMA sec;\n' +
            'GO\n' +
            'CREATE USER op_osh WITHOUT LOGIN;\n' +
            'GRANT SELECT, UPDATE ON dbo.Clients TO op_osh;\n' +
            '\n' +
            'CREATE TABLE sec.UserBranch (UserName sysname NOT NULL, BranchID int NOT NULL);\n' +
            'INSERT INTO sec.UserBranch (UserName, BranchID) VALUES (N\'op_osh\', 4);\n' +
            'GO\n' +
            '\n' +
            'CREATE FUNCTION sec.fn_Branch (@BranchID int)\n' +
            'RETURNS TABLE\n' +
            'WITH SCHEMABINDING\n' +
            'AS\n' +
            'RETURN SELECT 1 AS Allowed\n' +
            '       WHERE USER_NAME() = N\'dbo\'\n' +
            '          OR EXISTS (SELECT 1 FROM sec.UserBranch u\n' +
            '                     WHERE u.UserName = USER_NAME() AND u.BranchID = @BranchID);\n' +
            'GO\n' +
            '\n' +
            'CREATE SECURITY POLICY sec.ClientsByBranch\n' +
            '    ADD FILTER PREDICATE sec.fn_Branch(BranchID) ON dbo.Clients,\n' +
            '    ADD BLOCK PREDICATE sec.fn_Branch(BranchID) ON dbo.Clients\n' +
            'WITH (STATE = ON);\n' +
            'GO\n' +
            '\n' +
            'SELECT COUNT(*) AS AdminSees FROM Clients;\n' +
            '\n' +
            'EXECUTE AS USER = \'op_osh\';\n' +
            'SELECT BranchID, COUNT(*) AS OperatorSees FROM Clients GROUP BY BranchID;\n' +
            'REVERT;',
          after: '<p>Один и тот же запрос дал администратору 220 клиентов, а оператору Оша — только своих. Попробуйте от имени <code>op_osh</code> перевести клиента 2 в другой филиал: <code>UPDATE Clients SET BranchID = 1 WHERE ClientID = 2</code>. Условие <code>BLOCK</code> вернёт ошибку 33504.</p>' +
            '<p>Функцию и таблицу держат в отдельной схеме <code>sec</code>, куда у обычных людей нет прав: кто может вписать себя в <code>UserBranch</code>, тот сам выдаст себе любой филиал. <code>SCHEMABINDING</code> не даёт изменить таблицу, на которую смотрит функция, а <code>sysname</code> — готовый тип для имён, то же, что <code>nvarchar(128)</code>.</p>'
        },
        {
          t: 'example', title: 'Маска: показать, но не всё', write: true,
          html: '<p>Поддержке нужно сверить телефон по последним цифрам, а целиком он ни к чему. <b>Динамическая маска</b> (dynamic data masking) меняет то, что показано в ответе. В таблице остаются настоящие значения.</p>',
          sql: 'ALTER TABLE Clients ALTER COLUMN Phone\n' +
            '    ADD MASKED WITH (FUNCTION = \'partial(4, "*******", 2)\');\n' +
            'ALTER TABLE Clients ALTER COLUMN Email\n' +
            '    ADD MASKED WITH (FUNCTION = \'email()\');\n' +
            'ALTER TABLE Clients ALTER COLUMN BirthDate\n' +
            '    ADD MASKED WITH (FUNCTION = \'default()\');\n' +
            '\n' +
            'CREATE USER support WITHOUT LOGIN;\n' +
            'GRANT SELECT ON dbo.Clients TO support;\n' +
            'GO\n' +
            '\n' +
            'EXECUTE AS USER = \'support\';\n' +
            'SELECT TOP (3) LastName, Phone, Email, BirthDate\n' +
            'FROM Clients\n' +
            'WHERE Email IS NOT NULL\n' +
            'ORDER BY ClientID;\n' +
            'REVERT;',
          after: '<ul><li><code>partial(4, "*******", 2)</code> — первые четыре символа, звёздочки, последние два;</li>' +
            '<li><code>email()</code> — первая буква и заглушка;</li>' +
            '<li><code>default()</code> — всё скрыто: дата 1900-01-01, у чисел 0, у текста xxxx.</li></ul>' +
            '<p>Уберите строку <code>EXECUTE AS</code> — увидите настоящие данные. Администратору и тем, кому выдали право <code>UNMASK</code>, маска не мешает. С версии 2022 его можно выдать на один столбец: <code>GRANT UNMASK ON dbo.Clients(Phone) TO …</code>.</p>'
        },
        {
          t: 'example', title: 'Маска — не сейф', write: true,
          html: '<p>Оклады закрыли маской, а стажёру дали писать любые запросы.</p>',
          sql: 'ALTER TABLE Employees ALTER COLUMN Salary\n' +
            '    ADD MASKED WITH (FUNCTION = \'default()\');\n' +
            'CREATE USER intern WITHOUT LOGIN;\n' +
            'GRANT SELECT ON dbo.Employees TO intern;\n' +
            'GO\n' +
            '\n' +
            'EXECUTE AS USER = \'intern\';\n' +
            'SELECT FullName, Salary\n' +
            'FROM Employees\n' +
            'WHERE Salary BETWEEN 200000 AND 300000;\n' +
            'REVERT;',
          after: '<p>Столбец показывает нули, но <code>WHERE</code> сравнивает <b>настоящие</b> значения. Стажёр уже знает, у кого оклад от 200 до 300 тысяч. Ещё несколько запросов с другими границами — и он узнает точную сумму.</p>' +
            '<p>Маска спасает от случайного взгляда: экран оператора, отчёт, снимок экрана. От человека, который пишет запросы сам, спасает только отсутствие права: <code>DENY SELECT ON dbo.Employees (Salary)</code>.</p>'
        },
        {
          t: 'text', title: 'Что выбрать',
          html: '<table><tr><th>Задача</th><th>Средство</th></tr>' +
            '<tr><td>Сотруднику не нужна таблица или столбец</td><td>не выдавать право, в крайнем случае <code>DENY</code></td></tr>' +
            '<tr><td>Нужно действие, а не доступ к таблице</td><td>процедура и <code>EXECUTE</code></td></tr>' +
            '<tr><td>Нужен отчёт с итогами, но не строки</td><td>представление в отдельной схеме</td></tr>' +
            '<tr><td>Каждый работает со своей частью строк</td><td>политика безопасности (RLS)</td></tr>' +
            '<tr><td>Значение нужно узнать, но не прочитать целиком</td><td>маска</td></tr>' +
            '<tr><td>Значение не должен прочитать даже администратор</td><td>шифрование столбца — Always Encrypted, следующий урок</td></tr></table>' +
            '<p>Средства складываются: у оператора филиала могут быть и своя роль, и политика на строки, и маска на телефон.</p>'
        },
        {
          t: 'quiz', id: 'm29l3q1',
          q: '<p>У Тимура стоит <code>DENY SELECT ON dbo.Clients</code>. Ему выдали <code>EXECUTE</code> на процедуру <code>dbo.GetClientCard</code>, которая читает эту таблицу. У процедуры и таблицы один владелец. Что вернёт вызов?</p>',
          options: ['Ошибку 229: DENY сильнее', 'Карточку клиента', 'Пустую таблицу', 'Карточку со звёздочками'],
          answer: 1,
          explain: 'По цепочке владения права на таблицу не проверяются вовсе, поэтому и DENY никто не смотрит. Выдавая EXECUTE, думайте о том, что именно показывает процедура.'
        },
        {
          t: 'quiz', id: 'm29l3q2',
          q: '<p>После включения политики безопасности отчёт администратора показал ноль клиентов. Ошибки нет. Что вероятнее всего?</p>',
          options: ['Таблицу очистили', 'Политика удалила чужие строки', 'Сервер перезапустили', 'Функция-условие не пропускает dbo'],
          answer: 3,
          explain: 'FILTER молча прячет строки, и на администратора он тоже действует. Строки целы: выключите политику через WITH (STATE = OFF) и проверьте.'
        }
      ],
      training: [
        {
          t: 'task', id: 'm29l3t1', title: 'Только через окно', write: true,
          setup: 'CREATE PROCEDURE dbo.GetBalance\n' +
            '    @AccountID int\n' +
            'AS\n' +
            'SELECT AccountID, Currency, Balance\n' +
            'FROM dbo.Accounts\n' +
            'WHERE AccountID = @AccountID;\n' +
            'GO\n' +
            'CREATE ROLE Cashiers;\n' +
            'CREATE USER aida WITHOUT LOGIN;\n' +
            'ALTER ROLE Cashiers ADD MEMBER aida;\n' +
            'GRANT SELECT ON dbo.Accounts TO Cashiers;',
          text: '<p>Кассиры читают таблицу <code>Accounts</code> напрямую и видят остатки всех клиентов. Для работы им хватает процедуры <code>dbo.GetBalance</code>, она уже создана. Оставьте роли <code>Cashiers</code> <b>только</b> право вызывать процедуру, а право читать таблицу <b>отзовите</b>.</p>',
          solution: 'REVOKE SELECT ON dbo.Accounts FROM Cashiers;\nGRANT EXECUTE ON dbo.GetBalance TO Cashiers;',
          probe: [
            { sql: 'EXECUTE AS USER = \'aida\'; EXEC dbo.GetBalance @AccountID = 1005; REVERT;', msg: 'Процедура должна работать' },
            { sql: 'EXECUTE AS USER = \'aida\'; SELECT COUNT(*) AS Cnt FROM Accounts;', msg: 'Таблица должна быть закрыта' },
            {
              sql: 'SELECT p.state_desc, p.permission_name, OBJECT_NAME(p.major_id) AS ObjectName FROM sys.database_permissions p WHERE p.grantee_principal_id = USER_ID(\'Cashiers\');',
              msg: 'У роли должна остаться одна запись: EXECUTE на процедуру'
            }
          ],
          wrong: [
            'GRANT EXECUTE ON dbo.GetBalance TO Cashiers;',
            'REVOKE SELECT ON dbo.Accounts FROM Cashiers; GRANT EXECUTE ON dbo.GetBalance TO aida;',
            'REVOKE SELECT ON dbo.Accounts FROM Cashiers;'
          ],
          alsoOk: ['GRANT EXECUTE ON OBJECT::dbo.GetBalance TO Cashiers; REVOKE SELECT ON OBJECT::dbo.Accounts TO Cashiers;']
        },
        {
          t: 'quiz', id: 'm29l3t2',
          q: '<p>Процедура <code>dbo.Report</code> читает таблицу <code>sales.Orders</code>. Схемой <code>sales</code> владеет другой пользователь. У Тимура есть только <code>EXECUTE</code> на процедуру. Что будет при вызове?</p>',
          options: [
            'Отчёт выполнится: право EXECUTE есть',
            'Отчёт выполнится, но без сумм',
            'Ошибка 229 на таблице sales.Orders',
            'Сервер сменит владельца таблицы'
          ],
          answer: 2,
          explain: 'Владельцы разные — цепочка порвалась, и сервер проверяет права Тимура на таблицу. Поможет одно из двух: общий владелец схем или WITH EXECUTE AS OWNER с правами у владельца процедуры.'
        },
        {
          t: 'task', id: 'm29l3t3', title: 'Маски для поддержки', write: true,
          setup: 'CREATE ROLE Support;\n' +
            'CREATE ROLE Compliance;\n' +
            'CREATE USER sup1 WITHOUT LOGIN;\n' +
            'CREATE USER chk1 WITHOUT LOGIN;\n' +
            'ALTER ROLE Support ADD MEMBER sup1;\n' +
            'ALTER ROLE Compliance ADD MEMBER chk1;\n' +
            'GRANT SELECT ON dbo.Clients TO Support;\n' +
            'GRANT SELECT ON dbo.Clients TO Compliance;',
          text: '<p>Роли <code>Support</code> и <code>Compliance</code> читают таблицу <code>Clients</code>. Поставьте маски:</p>' +
            '<ul><li>на <code>Phone</code> — видны только <b>две последние</b> цифры, перед ними восемь звёздочек;</li>' +
            '<li>на <code>Email</code> — готовая маска для почты.</li></ul>' +
            '<p>Контролёрам (<code>Compliance</code>) дайте право видеть настоящие значения во всей базе.</p>',
          solution: 'ALTER TABLE Clients ALTER COLUMN Phone\n' +
            '    ADD MASKED WITH (FUNCTION = \'partial(0, "********", 2)\');\n' +
            'ALTER TABLE Clients ALTER COLUMN Email\n' +
            '    ADD MASKED WITH (FUNCTION = \'email()\');\n' +
            '\n' +
            'GRANT UNMASK TO Compliance;',
          probe: [
            {
              sql: 'EXECUTE AS USER = \'sup1\'; SELECT ClientID, Phone, Email FROM Clients WHERE ClientID <= 20; REVERT;',
              msg: 'Поддержка должна видеть маски'
            },
            {
              sql: 'EXECUTE AS USER = \'chk1\'; SELECT ClientID, Phone, Email FROM Clients WHERE ClientID <= 20; REVERT;',
              msg: 'Контролёр должен видеть настоящие значения'
            }
          ],
          hint: 'В partial три части: сколько символов показать в начале, чем закрыть середину, сколько показать в конце. Право видеть под маской называется UNMASK.',
          wrong: [
            'ALTER TABLE Clients ALTER COLUMN Phone ADD MASKED WITH (FUNCTION = \'default()\'); ALTER TABLE Clients ALTER COLUMN Email ADD MASKED WITH (FUNCTION = \'email()\'); GRANT UNMASK TO Compliance;',
            'ALTER TABLE Clients ALTER COLUMN Phone ADD MASKED WITH (FUNCTION = \'partial(0, "********", 2)\'); ALTER TABLE Clients ALTER COLUMN Email ADD MASKED WITH (FUNCTION = \'email()\');',
            'ALTER TABLE Clients ALTER COLUMN Phone ADD MASKED WITH (FUNCTION = \'partial(0, "********", 2)\'); ALTER TABLE Clients ALTER COLUMN Email ADD MASKED WITH (FUNCTION = \'email()\'); GRANT UNMASK TO Compliance; GRANT UNMASK TO Support;'
          ],
          alsoOk: [
            'GRANT UNMASK ON SCHEMA::dbo TO Compliance; ALTER TABLE dbo.Clients ALTER COLUMN Email ADD MASKED WITH (FUNCTION = \'email()\'); ALTER TABLE dbo.Clients ALTER COLUMN Phone ADD MASKED WITH (FUNCTION = \'partial(0,"********",2)\');'
          ]
        },
        {
          t: 'task', id: 'm29l3t4', title: 'Директор видит своих', write: true,
          setup: 'CREATE SCHEMA sec;\n' +
            'GO\n' +
            'CREATE TABLE sec.UserBranch (UserName sysname NOT NULL, BranchID int NOT NULL);\n' +
            'INSERT INTO sec.UserBranch (UserName, BranchID) VALUES (N\'dir_osh\', 4), (N\'dir_naryn\', 7);\n' +
            'CREATE USER dir_osh WITHOUT LOGIN;\n' +
            'CREATE USER dir_naryn WITHOUT LOGIN;\n' +
            'GRANT SELECT ON dbo.Employees TO dir_osh;\n' +
            'GRANT SELECT ON dbo.Employees TO dir_naryn;\n' +
            'GO\n' +
            'CREATE FUNCTION sec.fn_Branch (@BranchID int)\n' +
            'RETURNS TABLE\n' +
            'WITH SCHEMABINDING\n' +
            'AS\n' +
            'RETURN SELECT 1 AS Allowed\n' +
            '       WHERE USER_NAME() = N\'dbo\'\n' +
            '          OR EXISTS (SELECT 1 FROM sec.UserBranch u\n' +
            '                     WHERE u.UserName = USER_NAME() AND u.BranchID = @BranchID);',
          text: '<p>Директора филиалов читают таблицу <code>Employees</code> целиком, с окладами всех филиалов. Функция-условие <code>sec.fn_Branch(@BranchID)</code> уже готова, она такая же, как в уроке. Создайте политику <code>sec.StaffByBranch</code>, которая <b>прячет</b> (<code>FILTER</code>) строки чужих филиалов таблицы <code>dbo.Employees</code>, и включите её.</p>',
          solution: 'CREATE SECURITY POLICY sec.StaffByBranch\n    ADD FILTER PREDICATE sec.fn_Branch(BranchID) ON dbo.Employees\nWITH (STATE = ON);',
          probe: [
            {
              sql: 'EXECUTE AS USER = \'dir_osh\'; SELECT EmployeeID, BranchID FROM Employees; REVERT;',
              msg: 'Директор Ошского филиала должен видеть только филиал 4'
            },
            {
              sql: 'EXECUTE AS USER = \'dir_naryn\'; SELECT EmployeeID, BranchID FROM Employees; REVERT;',
              msg: 'Директор Нарынского филиала должен видеть только филиал 7'
            },
            { sql: 'SELECT COUNT(*) AS Cnt FROM Employees;', msg: 'Администратор должен видеть всех' },
            { sql: 'SELECT name, is_enabled FROM sys.security_policies;', msg: 'Политика безопасности не такая, как в задании' }
          ],
          hint: 'CREATE SECURITY POLICY … ADD FILTER PREDICATE функция(столбец) ON таблица WITH (STATE = ON).',
          wrong: [
            'CREATE SECURITY POLICY sec.StaffByBranch ADD FILTER PREDICATE sec.fn_Branch(BranchID) ON dbo.Employees WITH (STATE = OFF);',
            'CREATE SECURITY POLICY sec.StaffByBranch ADD FILTER PREDICATE sec.fn_Branch(EmployeeID) ON dbo.Employees WITH (STATE = ON);',
            'CREATE SECURITY POLICY sec.StaffByBranch ADD BLOCK PREDICATE sec.fn_Branch(BranchID) ON dbo.Employees WITH (STATE = ON);'
          ],
          alsoOk: [
            'CREATE SECURITY POLICY sec.StaffByBranch ADD FILTER PREDICATE sec.fn_Branch(BranchID) ON dbo.Employees;',
            'CREATE SECURITY POLICY sec.StaffByBranch ADD FILTER PREDICATE sec.fn_Branch(BranchID) ON dbo.Employees WITH (STATE = OFF); ALTER SECURITY POLICY sec.StaffByBranch WITH (STATE = ON);'
          ]
        },
        {
          t: 'quiz', id: 'm29l3t5',
          q: '<p>Аналитикам нужны суммы остатков по филиалам. Отдельные счета им показывать нельзя, запросы они пишут сами. Что подойдёт?</p>',
          options: [
            'Маска на столбец Balance',
            'Представление с итогами в схеме rep и право SELECT только на неё',
            'Роль db_datareader и просьба не смотреть лишнего',
            'GRANT SELECT на Accounts и DENY на столбец ClientID'
          ],
          answer: 1,
          explain: 'Представление читает таблицу по цепочке владения, а аналитик видит только итоги. С маской суммы обратились бы в ноль, а отдельные остатки всё равно можно было бы угадать через WHERE.'
        }
      ]
    },
    {
      id: 'm29l4', title: 'Шифрование, аудит и чек-лист', minutes: 21,
      steps: [
        {
          t: 'text', title: 'От чего какой замок',
          html: '<p>«У нас всё зашифровано» ничего не говорит, пока не ясно, от кого. Сначала угроза, потом замок:</p>' +
            '<table><tr><th>Что случилось</th><th>Что поможет</th></tr>' +
            '<tr><td>Украли диск или файл резервной копии</td><td><b>TDE</b> (transparent data encryption) — шифрует файлы базы, журнал и копии</td></tr>' +
            '<tr><td>Подслушивают сеть между программой и сервером</td><td><b>TLS</b> — шифрует соединение</td></tr>' +
            '<tr><td>Любопытный администратор читает номера карт</td><td><b>Always Encrypted</b> — шифрует столбец ещё в программе, сервер ключа не знает</td></tr>' +
            '<tr><td>Кто-то смотрел оклады, но кто?</td><td><b>аудит</b> (audit) — записывает обращения</td></tr>' +
            '<tr><td>В поле «Город» ввели кусок SQL</td><td>параметры вместо склейки текста и минимум прав у программы</td></tr></table>' +
            '<p>TDE не спасёт от сотрудника с правом <code>SELECT</code>: для него сервер всё расшифрует. TLS не спасёт от украденного диска. Поэтому замков несколько.</p>'
        },
        {
          t: 'example', title: 'TDE: зашифровать файлы базы', write: true,
          html: '<p>Ключи лежат друг в друге, как матрёшка: главный ключ базы <code>master</code> защищает сертификат, сертификат — ключ шифрования базы, а тот шифрует файлы.</p>' +
            '<div class="note"><b>На учебном сервере шифрование условное.</b> Команды, порядок и ошибки настоящие, состояние базы меняется, а файлов, которые можно зашифровать, здесь нет.</div>',
          sql: 'USE master;\n' +
            'CREATE MASTER KEY ENCRYPTION BY PASSWORD = N\'Gory-2026-Sneg!\';\n' +
            'CREATE CERTIFICATE BankTde WITH SUBJECT = N\'TDE для базы Bank\';\n' +
            '\n' +
            '-- сразу копия сертификата: без неё базу на другом сервере не открыть\n' +
            'BACKUP CERTIFICATE BankTde\n' +
            'TO FILE = \'C:\\SQL\\Backup\\BankTde.cer\'\n' +
            'WITH PRIVATE KEY (FILE = \'C:\\SQL\\Backup\\BankTde.pvk\',\n' +
            '                  ENCRYPTION BY PASSWORD = N\'Kljuch-Ot-Sejfa-9\');\n' +
            'GO\n' +
            '\n' +
            'USE Bank;\n' +
            'CREATE DATABASE ENCRYPTION KEY\n' +
            'WITH ALGORITHM = AES_256\n' +
            'ENCRYPTION BY SERVER CERTIFICATE BankTde;\n' +
            '\n' +
            'ALTER DATABASE Bank SET ENCRYPTION ON;\n' +
            '\n' +
            'SELECT DB_NAME(database_id) AS DbName, encryption_state_desc, key_algorithm, key_length\n' +
            'FROM sys.dm_database_encryption_keys;',
          after: '<p>Программы ничего не заметили: страницы шифруются при записи на диск и расшифровываются при чтении в память. Вместе с <code>Bank</code> зашифрована и <code>tempdb</code>, ведь туда попадают куски тех же данных.</p>' +
            '<p>На рабочей базе в сотни гигабайт шифрование идёт в фоне несколько часов: состояние будет <code>ENCRYPTION_IN_PROGRESS</code>. TDE есть в редакции Enterprise, а с версии 2019 и в Standard.</p>' +
            '<div class="warn"><b>Нет сертификата — нет базы</b>Сервер сгорел, копия базы цела, а сертификата в ней нет. Восстановление остановится на ошибке 33111. Файлы <code>.cer</code> и <code>.pvk</code> и пароль к ним держат отдельно от копий базы.</div>'
        },
        {
          t: 'text', title: 'Что не видит TDE: столбцы и сеть',
          html: '<p><b>Always Encrypted</b> шифрует выбранные столбцы на стороне программы. На сервер приезжает уже шифр, ключ хранится отдельно от него: в хранилище сертификатов Windows или в Azure Key Vault. Администратор базы увидит бессмысленный набор байтов. Плата за это — сервер не может с таким столбцом работать: сортировать, искать по части, складывать. Поэтому так закрывают номера карт и паспортов, а не суммы. Настраивают это мастером SSMS вместе с разработчиками. В курсе мы ограничимся идеей.</p>' +
            '<p><b>TLS</b> защищает дорогу. Посмотреть, зашифрованы ли соединения, можно запросом:</p>' +
            '<pre class="sql">SELECT session_id, encrypt_option, net_transport, client_net_address\nFROM sys.dm_exec_connections;</pre>' +
            '<p>Без настройки сервер подписывает соединение сертификатом, который сделал себе сам. Новые драйверы и <code>sqlcmd</code> такому не верят, и подключение заканчивается ошибкой о цепочке сертификатов. Дальше два пути:</p>' +
            '<ul><li>правильный — поставить серверу сертификат, которому доверяют компьютеры банка (Configuration Manager, протоколы экземпляра);</li>' +
            '<li>быстрый — сказать клиенту «верь любому»: <code>sqlcmd -C</code> или <code>TrustServerCertificate=True</code> в строке подключения. Данные зашифрованы, но подставной сервер вы не отличите от настоящего. Для учебного компьютера сойдёт, для банка — нет.</li></ul>'
        },
        {
          t: 'example', title: 'Аудит: кто смотрел оклады', write: true, expectError: true,
          html: '<p>Аудит состоит из двух частей: <b>куда писать</b> (server audit) и <b>что записывать</b> (audit specification). Начиная с версии 2016 SP1 он работает во всех редакциях.</p>',
          sql: 'USE master;\n' +
            'CREATE SERVER AUDIT BankAudit\n' +
            'TO FILE (FILEPATH = \'C:\\SQL\\Audit\\\', MAXSIZE = 100MB, MAX_ROLLOVER_FILES = 20);\n' +
            'ALTER SERVER AUDIT BankAudit WITH (STATE = ON);\n' +
            'GO\n' +
            '\n' +
            'USE Bank;\n' +
            'CREATE DATABASE AUDIT SPECIFICATION WatchSalary\n' +
            'FOR SERVER AUDIT BankAudit\n' +
            'ADD (SELECT, UPDATE ON dbo.Employees BY public)\n' +
            'WITH (STATE = ON);\n' +
            '\n' +
            'CREATE USER intern WITHOUT LOGIN;\n' +
            'GRANT SELECT ON dbo.Employees TO intern;\n' +
            'GO\n' +
            '\n' +
            'EXECUTE AS USER = \'intern\';\n' +
            'SELECT FullName, Salary FROM Employees WHERE Salary > 300000;\n' +
            'GO\n' +
            'UPDATE Employees SET Salary = 1 WHERE EmployeeID = 1;\n' +
            'GO\n' +
            'REVERT;\n' +
            '\n' +
            'SELECT event_time, action_id, succeeded, database_principal_name, statement\n' +
            'FROM sys.fn_get_audit_file(\'C:\\SQL\\Audit\\*.sqlaudit\', DEFAULT, DEFAULT);',
          after: '<p>В журнал попали оба обращения стажёра: чтение (<code>SL</code>) удалось, изменение (<code>UP</code>) — нет, <code>succeeded = 0</code>. Неудачные попытки часто интереснее удачных. Виден и текст запроса.</p>' +
            '<p><code>event_time</code> записан по Гринвичу: к нему прибавляют шесть часов, чтобы получить время Бишкека.</p>' +
            '<p><code>BY public</code> — следить за всеми. Записывать всё подряд не стоит: выберите несколько важных таблиц, неудачные входы (<code>FAILED_LOGIN_GROUP</code>) и смену прав. И кладите файлы туда, где проверяемый администратор не сможет их стереть. Папку на рабочем сервере создают заранее, сам он её не заведёт.</p>'
        },
        {
          t: 'example', title: 'Чем опасна склейка запроса',
          html: '<p>Программа берёт город из поля на экране и <b>вклеивает</b> его в текст запроса. Кто-то вместо города вводит кусок SQL. Это называется SQL-инъекцией (SQL injection).</p>' +
            '<p>В примере содержимое поля лежит в переменной <code>@City</code>. <code>UNION ALL</code> приклеивает к ответу строки второго запроса, а <code>--</code> превращает остаток команды в комментарий.</p>',
          sql: '-- что ввели в поле «Город»\n' +
            'DECLARE @City nvarchar(200) = N\'x\'\' UNION ALL\n' +
            '    SELECT EmployeeID, CONCAT(FullName, N\'\': \'\', Salary) FROM Employees --\';\n' +
            '\n' +
            '-- плохо: текст пользователя стал частью команды\n' +
            'DECLARE @Sql nvarchar(max) =\n' +
            '    N\'SELECT ClientID, LastName FROM Clients WHERE City = N\'\'\' + @City + N\'\'\'\';\n' +
            'EXEC (@Sql);\n' +
            '\n' +
            '-- хорошо: значение передано параметром\n' +
            'EXEC sp_executesql\n' +
            '    N\'SELECT ClientID, LastName FROM Clients WHERE City = @c\',\n' +
            '    N\'@c nvarchar(200)\',\n' +
            '    @c = @City;',
          after: '<p>Первый запрос вместо клиентов показал оклады всего банка. Второй честно поискал город со странным названием и ничего не нашёл.</p>' +
            '<p>Исправляет это программист: параметры вместо склейки. Но администратор решает, <b>какой будет цена ошибки</b>. Если программе касс не выдано право на <code>Employees</code>, инъекция вернёт 229. Если программа входит как <code>sysadmin</code> и включён <code>xp_cmdshell</code>, через то же поле можно выполнить команду Windows.</p>'
        },
        {
          t: 'text', title: 'Чек-лист безопасности',
          html: '<table><tr><th>Что проверить</th><th>Как должно быть</th></tr>' +
            '<tr><td>Имя входа <code>sa</code></td><td>отключено</td></tr>' +
            '<tr><td>Кто в <code>sysadmin</code></td><td>два-три администратора поимённо, ни одной программы</td></tr>' +
            '<tr><td>Входы SQL</td><td>их мало, у всех включена проверка пароля</td></tr>' +
            '<tr><td>Программы</td><td>у каждой своё имя входа и своя роль, а не <code>db_owner</code></td></tr>' +
            '<tr><td>Права людей</td><td>выданы ролям, личных записей нет</td></tr>' +
            '<tr><td><code>xp_cmdshell</code></td><td>выключен</td></tr>' +
            '<tr><td>Сеть</td><td>порт открыт только нужным компьютерам, из интернета сервер не виден, соединения шифруются</td></tr>' +
            '<tr><td>Обновления</td><td>накопительное обновление не старше полугода</td></tr>' +
            '<tr><td>Копии</td><td>зашифрованы, лежат отдельно, сертификат сохранён</td></tr>' +
            '<tr><td>Аудит</td><td>пишет неудачные входы, смену прав, важные таблицы — и его кто-то читает</td></tr></table>' +
            '<p>Последняя строка важнее, чем кажется. Журнал, который никто не открывает, поможет только следователю. Назначьте день: раз в месяц пройти список и посмотреть записи.</p>'
        },
        {
          t: 'example', title: 'Осмотр сервера за минуту',
          setup: 'ALTER LOGIN sa ENABLE;\n' +
            'CREATE LOGIN old_app WITH PASSWORD = N\'12345\', CHECK_POLICY = OFF;\n' +
            'ALTER SERVER ROLE sysadmin ADD MEMBER old_app;\n' +
            'EXEC sp_configure \'show advanced options\', 1;\n' +
            'RECONFIGURE;\n' +
            'EXEC sp_configure \'xp_cmdshell\', 1;\n' +
            'RECONFIGURE;',
          sql: '-- кому можно всё\n' +
            'SELECT m.name AS SysadminMember, m.type_desc, m.is_disabled\n' +
            'FROM sys.server_role_members x\n' +
            'JOIN sys.server_principals r ON r.principal_id = x.role_principal_id\n' +
            'JOIN sys.server_principals m ON m.principal_id = x.member_principal_id\n' +
            'WHERE r.name = \'sysadmin\'\n' +
            '  AND m.name NOT LIKE \'NT SERVICE%\';\n' +
            '\n' +
            '-- входы SQL: действуют ли и проверяется ли пароль\n' +
            'SELECT name, is_disabled, is_policy_checked\n' +
            'FROM sys.sql_logins;\n' +
            '\n' +
            '-- лишние возможности сервера\n' +
            'SELECT name, value_in_use\n' +
            'FROM sys.configurations\n' +
            'WHERE name IN (\'xp_cmdshell\', \'Ole Automation Procedures\', \'clr enabled\');',
          after: '<p>Находок три, и вместе они складываются в одну дыру. Программа <code>old_app</code> с паролем «12345» может всё, вход <code>sa</code> открыт, а <code>xp_cmdshell</code> позволяет выполнять команды Windows. Кто подберёт пароль, получит не базу, а весь компьютер.</p>'
        },
        {
          t: 'quiz', id: 'm29l4q1',
          q: '<p>База зашифрована с помощью TDE. Сервер сгорел, резервная копия базы цела, а сертификат никто не сохранил. Что будет при восстановлении на новом сервере?</p>',
          options: [
            'Копия восстановится, но данные будут в звёздочках',
            'Копию не удастся восстановить: ошибка 33111',
            'Сервер создаст новый сертификат сам',
            'Достаточно ввести пароль администратора'
          ],
          answer: 1,
          explain: 'Копия зашифрована тем же ключом, а ключ заперт сертификатом. Поэтому копию сертификата делают сразу после его создания и хранят отдельно.'
        },
        {
          t: 'quiz', id: 'm29l4q2',
          q: '<p>Кассир с правом <code>SELECT</code> на <code>Clients</code> выгрузил таблицу на флешку. База зашифрована TDE, соединение — TLS. Что из этого помогло бы?</p>',
          options: [
            'TDE: файлы же зашифрованы',
            'TLS: он перехватит выгрузку',
            'Ничего из двух. Помогли бы узкие права и аудит',
            'Оба вместе'
          ],
          answer: 2,
          explain: 'Для того, кому чтение разрешено, сервер расшифровывает всё. От своих защищают права, процедура-окно, а аудит покажет, кто и когда выгружал.'
        }
      ],
      training: [
        {
          t: 'quiz', id: 'm29l4t1',
          q: '<p>Номера паспортов не должен увидеть никто, кроме программы кадров, даже администратор сервера. Искать по ним нужно только по точному совпадению. Что подойдёт?</p>',
          options: ['TDE', 'Маска на столбец', 'Always Encrypted', 'DENY SELECT для роли sysadmin'],
          answer: 2,
          explain: 'Ключ Always Encrypted остаётся у программы, поэтому сервер хранит только шифр; точный поиск возможен при детерминированном шифровании. TDE и маска администратора не останавливают, а запреты на sysadmin не действуют.'
        },
        {
          t: 'task', id: 'm29l4t2', title: 'Зашифровать базу карт', write: true,
          setup: 'CREATE DATABASE Cards;\n' +
            'GO\n' +
            'USE master;\n' +
            'CREATE MASTER KEY ENCRYPTION BY PASSWORD = N\'Gory-2026-Sneg!\';',
          text: '<p>Базу <code>Cards</code> нужно зашифровать целиком. Главный ключ в <code>master</code> уже создан. Остальное за вами:</p>' +
            '<ol><li>в <code>master</code> создайте сертификат <code>CardsTde</code>;</li>' +
            '<li>сохраните его копию вместе с закрытым ключом: <code>C:\\SQL\\Backup\\CardsTde.cer</code> и <code>C:\\SQL\\Backup\\CardsTde.pvk</code>, пароль придумайте сами;</li>' +
            '<li>в <code>Cards</code> создайте ключ шифрования <code>AES_256</code>, защищённый этим сертификатом;</li>' +
            '<li>включите шифрование.</li></ol>',
          solution: 'USE master;\n' +
            'CREATE CERTIFICATE CardsTde WITH SUBJECT = N\'TDE для базы Cards\';\n' +
            '\n' +
            'BACKUP CERTIFICATE CardsTde\n' +
            'TO FILE = \'C:\\SQL\\Backup\\CardsTde.cer\'\n' +
            'WITH PRIVATE KEY (FILE = \'C:\\SQL\\Backup\\CardsTde.pvk\',\n' +
            '                  ENCRYPTION BY PASSWORD = N\'Kljuch-Ot-Sejfa-9\');\n' +
            'GO\n' +
            '\n' +
            'USE Cards;\n' +
            'CREATE DATABASE ENCRYPTION KEY\n' +
            'WITH ALGORITHM = AES_256\n' +
            'ENCRYPTION BY SERVER CERTIFICATE CardsTde;\n' +
            '\n' +
            'ALTER DATABASE Cards SET ENCRYPTION ON;',
          probe: [
            {
              sql: 'SELECT name, CASE WHEN pvt_key_last_backup_date IS NULL THEN N\'копии нет\' ELSE N\'сохранён\' END AS CertBackup FROM master.sys.certificates WHERE name = \'CardsTde\';',
              msg: 'Сертификат не такой, как в задании'
            },
            {
              sql: 'SELECT DB_NAME(database_id) AS DbName, encryption_state_desc, key_algorithm, key_length, encryptor_type FROM sys.dm_database_encryption_keys;',
              msg: 'Шифрование базы настроено не так, как в задании'
            },
            { sql: 'SELECT name, is_encrypted FROM sys.databases WHERE database_id > 4;', msg: 'Параметры базы не такие, как в задании' }
          ],
          hint: 'Порядок как в уроке, только без CREATE MASTER KEY. Перед ключом шифрования нужен USE Cards.',
          wrong: [
            'USE master; CREATE CERTIFICATE CardsTde WITH SUBJECT = N\'x\'; USE Cards; CREATE DATABASE ENCRYPTION KEY WITH ALGORITHM = AES_256 ENCRYPTION BY SERVER CERTIFICATE CardsTde; ALTER DATABASE Cards SET ENCRYPTION ON;',
            'USE master; CREATE CERTIFICATE CardsTde WITH SUBJECT = N\'x\'; BACKUP CERTIFICATE CardsTde TO FILE = \'C:\\SQL\\Backup\\CardsTde.cer\' WITH PRIVATE KEY (FILE = \'C:\\SQL\\Backup\\CardsTde.pvk\', ENCRYPTION BY PASSWORD = N\'Kljuch-9-Sejf\'); USE Cards; CREATE DATABASE ENCRYPTION KEY WITH ALGORITHM = AES_256 ENCRYPTION BY SERVER CERTIFICATE CardsTde;'
          ],
          alsoOk: [
            'USE master; CREATE CERTIFICATE CardsTde WITH SUBJECT = N\'Карты\', EXPIRY_DATE = \'20301231\'; USE Cards; CREATE DATABASE ENCRYPTION KEY WITH ALGORITHM = AES_256 ENCRYPTION BY SERVER CERTIFICATE CardsTde; USE master; ALTER DATABASE Cards SET ENCRYPTION ON; BACKUP CERTIFICATE CardsTde TO FILE = \'C:\\SQL\\Backup\\CardsTde.cer\' WITH PRIVATE KEY (FILE = \'C:\\SQL\\Backup\\CardsTde.pvk\', ENCRYPTION BY PASSWORD = \'Abc_12345678\');'
          ]
        },
        {
          t: 'task', id: 'm29l4t3', title: 'Следить за остатками', write: true,
          setup: 'USE master;\n' +
            'CREATE SERVER AUDIT BankAudit\n' +
            'TO FILE (FILEPATH = \'C:\\SQL\\Audit\\\');\n' +
            'ALTER SERVER AUDIT BankAudit WITH (STATE = ON);\n' +
            'USE Bank;\n' +
            'CREATE USER aida WITHOUT LOGIN;\n' +
            'GRANT SELECT, UPDATE ON dbo.Accounts TO aida;',
          text: '<p>Кто-то правит остатки в <code>Accounts</code> мимо программы. Аудит сервера <code>BankAudit</code> уже создан и включён. Создайте в базе <code>Bank</code> спецификацию аудита <code>WatchBalance</code>, которая записывает <code>UPDATE</code> и <code>DELETE</code> таблицы <code>dbo.Accounts</code> <b>всеми</b> пользователями, и сразу включите её. Чтение записывать не нужно.</p>',
          solution: 'CREATE DATABASE AUDIT SPECIFICATION WatchBalance\n' +
            'FOR SERVER AUDIT BankAudit\n' +
            'ADD (UPDATE, DELETE ON dbo.Accounts BY public)\n' +
            'WITH (STATE = ON);',
          probe: [
            {
              sql: 'SELECT s.name, s.is_state_enabled, d.audit_action_name, OBJECT_NAME(d.major_id) AS ObjectName FROM sys.database_audit_specifications s JOIN sys.database_audit_specification_details d ON d.database_specification_id = s.database_specification_id;',
              msg: 'Спецификация аудита не такая, как в задании'
            },
            {
              sql: 'EXECUTE AS USER = \'aida\'; SELECT COUNT(*) AS Cnt FROM Accounts; UPDATE Accounts SET Balance = Balance + 1 WHERE AccountID = 1001; REVERT; SELECT action_id, database_principal_name, object_name FROM sys.fn_get_audit_file(\'C:\\SQL\\Audit\\*.sqlaudit\', DEFAULT, DEFAULT);',
              msg: 'В журнал должно попасть изменение, но не чтение'
            }
          ],
          hint: 'ADD (действия ON таблица BY public). Спецификация базы называется DATABASE AUDIT SPECIFICATION.',
          wrong: [
            'CREATE DATABASE AUDIT SPECIFICATION WatchBalance FOR SERVER AUDIT BankAudit ADD (UPDATE, DELETE ON dbo.Accounts BY public);',
            'CREATE DATABASE AUDIT SPECIFICATION WatchBalance FOR SERVER AUDIT BankAudit ADD (SELECT, UPDATE, DELETE ON dbo.Accounts BY public) WITH (STATE = ON);',
            'CREATE DATABASE AUDIT SPECIFICATION WatchBalance FOR SERVER AUDIT BankAudit ADD (UPDATE ON dbo.Accounts BY public) WITH (STATE = ON);'
          ],
          alsoOk: [
            'CREATE DATABASE AUDIT SPECIFICATION WatchBalance FOR SERVER AUDIT BankAudit ADD (DELETE ON dbo.Accounts BY public), ADD (UPDATE ON dbo.Accounts BY public) WITH (STATE = OFF); ALTER DATABASE AUDIT SPECIFICATION WatchBalance WITH (STATE = ON);'
          ]
        },
        {
          t: 'task', id: 'm29l4t4', title: 'Закрыть три дыры', write: true,
          setup: 'ALTER LOGIN sa ENABLE;\n' +
            'CREATE LOGIN old_app WITH PASSWORD = N\'12345\', CHECK_POLICY = OFF;\n' +
            'CREATE USER old_app FOR LOGIN old_app;\n' +
            'ALTER SERVER ROLE sysadmin ADD MEMBER old_app;\n' +
            'EXEC sp_configure \'show advanced options\', 1;\n' +
            'RECONFIGURE;\n' +
            'EXEC sp_configure \'xp_cmdshell\', 1;\n' +
            'RECONFIGURE;',
          text: '<p>Проверка нашла на сервере три нарушения. Исправьте:</p><ul><li>отключите имя входа <code>sa</code>;</li>' +
            '<li>выключите <code>xp_cmdshell</code>, причём так, чтобы это уже действовало;</li>' +
            '<li>исключите программу <code>old_app</code> из роли <code>sysadmin</code>. Ей нужно только читать данные: включите её пользователя в роль <code>db_datareader</code> базы <code>Bank</code>.</li></ul>',
          solution: 'ALTER LOGIN sa DISABLE;\n' +
            '\n' +
            'EXEC sp_configure \'xp_cmdshell\', 0;\n' +
            'RECONFIGURE;\n' +
            '\n' +
            'ALTER SERVER ROLE sysadmin DROP MEMBER old_app;\n' +
            'ALTER ROLE db_datareader ADD MEMBER old_app;',
          probe: [
            { sql: 'SELECT name, is_disabled FROM sys.sql_logins;', msg: 'Имена входа не такие, как в задании' },
            {
              sql: 'SELECT name, value_in_use FROM sys.configurations WHERE name = \'xp_cmdshell\';',
              msg: 'Действующие параметры сервера не такие, как в задании'
            },
            {
              sql: 'EXECUTE AS LOGIN = \'old_app\'; SELECT IS_SRVROLEMEMBER(\'sysadmin\') AS IsAdmin, COUNT(*) AS ClientsCnt FROM Clients; REVERT;',
              msg: 'Программа должна читать данные, но не быть администратором'
            },
            { sql: 'EXECUTE AS LOGIN = \'old_app\'; DELETE FROM ImportRaw;', msg: 'Менять данные программе нельзя' }
          ],
          wrong: [
            'ALTER LOGIN sa DISABLE; EXEC sp_configure \'xp_cmdshell\', 0; ALTER SERVER ROLE sysadmin DROP MEMBER old_app; ALTER ROLE db_datareader ADD MEMBER old_app;',
            'ALTER LOGIN sa DISABLE; EXEC sp_configure \'xp_cmdshell\', 0; RECONFIGURE; ALTER ROLE db_datareader ADD MEMBER old_app;',
            'ALTER LOGIN sa DISABLE; EXEC sp_configure \'xp_cmdshell\', 0; RECONFIGURE; ALTER LOGIN old_app DISABLE; ALTER SERVER ROLE sysadmin DROP MEMBER old_app; ALTER ROLE db_datareader ADD MEMBER old_app;'
          ],
          alsoOk: [
            'EXEC sp_dropsrvrolemember \'old_app\', \'sysadmin\'; EXEC sp_addrolemember \'db_datareader\', \'old_app\'; EXEC sp_configure \'xp_cmdshell\', 0; RECONFIGURE; ALTER LOGIN [sa] DISABLE;'
          ]
        },
        {
          t: 'order', id: 'm29l4t5',
          q: '<p>Расставьте шаги включения TDE.</p>',
          items: [
            'Создать главный ключ в базе master',
            'Создать в master сертификат',
            'Сохранить копию сертификата с закрытым ключом',
            'Создать ключ шифрования в рабочей базе',
            'Включить шифрование: SET ENCRYPTION ON',
            'Проверить, что копия базы восстанавливается на другом сервере'
          ],
          explain: 'Каждый следующий ключ заперт предыдущим. Копию сертификата делают до включения: после пожара её сделать уже не из чего.'
        }
      ]
    }
  ],
  homework: [
    {
      id: 'm29hw1', title: 'Отдел кадров под ключ', write: true,
      setup: 'CREATE USER hr_test WITHOUT LOGIN;',
      text: '<p>Отдел кадров переезжает в базу <code>Bank</code>. Все сотрудники отдела состоят в группе Windows <code>BANK\\hr_users</code>.</p>' +
        '<ol><li>Пустите группу на сервер, база по умолчанию — <code>Bank</code>, и создайте для неё пользователя <code>HrGroup</code>.</li>' +
        '<li>Создайте роль <code>HrDept</code>. Она читает, добавляет и меняет строки в <code>Employees</code> и читает <code>Branches</code>. Удалять ничего нельзя.</li>' +
        '<li>Включите в роль группу <code>HrGroup</code> и проверочного пользователя <code>hr_test</code>, он уже есть.</li></ol>',
      solution: 'CREATE LOGIN [BANK\\hr_users] FROM WINDOWS WITH DEFAULT_DATABASE = Bank;\n' +
        'GO\n' +
        '\n' +
        'CREATE USER HrGroup FOR LOGIN [BANK\\hr_users];\n' +
        'CREATE ROLE HrDept;\n' +
        '\n' +
        'GRANT SELECT, INSERT, UPDATE ON dbo.Employees TO HrDept;\n' +
        'GRANT SELECT ON dbo.Branches TO HrDept;\n' +
        '\n' +
        'ALTER ROLE HrDept ADD MEMBER HrGroup;\n' +
        'ALTER ROLE HrDept ADD MEMBER hr_test;',
      probe: [
        {
          sql: 'SELECT name, type_desc, default_database_name FROM sys.server_principals WHERE name LIKE \'BANK%\';',
          msg: 'Имена входа не такие, как в задании'
        },
        {
          sql: 'SELECT u.name AS UserName, l.name AS LoginName FROM sys.database_principals u JOIN sys.server_principals l ON l.sid = u.sid WHERE u.name <> \'dbo\';',
          msg: 'Пользователи и имена входа связаны не так, как в задании'
        },
        {
          sql: 'SELECT r.name AS RoleName, m.name AS MemberName FROM sys.database_role_members x JOIN sys.database_principals r ON r.principal_id = x.role_principal_id JOIN sys.database_principals m ON m.principal_id = x.member_principal_id WHERE m.name <> \'dbo\';',
          msg: 'Состав ролей не такой, как в задании'
        },
        {
          sql: 'EXECUTE AS USER = \'hr_test\'; UPDATE Employees SET Salary = Salary + 1 WHERE EmployeeID = 13; SELECT name FROM sys.tables; REVERT;',
          msg: 'Кадры должны менять Employees и видеть только две таблицы'
        },
        { sql: 'EXECUTE AS USER = \'hr_test\'; DELETE FROM Employees WHERE EmployeeID = 31;', msg: 'Удалять сотрудников нельзя' }
      ],
      hint: 'Имя с обратной чертой берут в квадратные скобки: [BANK\\hr_users].',
      wrong: [
        'CREATE LOGIN [BANK\\hr_users] FROM WINDOWS WITH DEFAULT_DATABASE = Bank; CREATE USER HrGroup FOR LOGIN [BANK\\hr_users]; CREATE ROLE HrDept; GRANT SELECT, INSERT, UPDATE, DELETE ON dbo.Employees TO HrDept; GRANT SELECT ON dbo.Branches TO HrDept; ALTER ROLE HrDept ADD MEMBER HrGroup; ALTER ROLE HrDept ADD MEMBER hr_test;',
        'CREATE LOGIN [BANK\\hr_users] FROM WINDOWS WITH DEFAULT_DATABASE = Bank; CREATE ROLE HrDept; GRANT SELECT, INSERT, UPDATE ON dbo.Employees TO HrDept; GRANT SELECT ON dbo.Branches TO HrDept; ALTER ROLE HrDept ADD MEMBER hr_test;'
      ],
      alsoOk: [
        'CREATE LOGIN [BANK\\hr_users] FROM WINDOWS WITH DEFAULT_DATABASE = [Bank]; CREATE USER [HrGroup] FOR LOGIN [BANK\\hr_users]; CREATE ROLE HrDept; EXEC sp_addrolemember \'HrDept\', \'HrGroup\'; EXEC sp_addrolemember \'HrDept\', \'hr_test\'; GRANT SELECT ON Branches TO HrDept; GRANT SELECT ON Employees TO HrDept; GRANT INSERT, UPDATE ON Employees TO HrDept;'
      ]
    },
    {
      id: 'm29hw2', title: 'После переезда', write: true,
      setup: 'CREATE LOGIN op_aida WITH PASSWORD = N\'Tulpan-7-Ozero\';\n' +
        'CREATE LOGIN app_kassa WITH PASSWORD = N\'Tulpan-8-Ozero\';\n' +
        'CREATE LOGIN petrov_old WITH PASSWORD = N\'Tulpan-9-Ozero\';\n' +
        'CREATE USER op_aida FOR LOGIN op_aida;\n' +
        'CREATE USER app_kassa FOR LOGIN app_kassa;\n' +
        'CREATE USER petrov_old FOR LOGIN petrov_old;\n' +
        'ALTER ROLE db_datareader ADD MEMBER op_aida;\n' +
        'ALTER ROLE db_datareader ADD MEMBER app_kassa;\n' +
        'DROP LOGIN op_aida;\n' +
        'DROP LOGIN app_kassa;\n' +
        'DROP LOGIN petrov_old;\n' +
        'CREATE LOGIN op_aida WITH PASSWORD = N\'Reka-5-Kamen!\';',
      text: '<p>Базу <code>Bank</code> восстановили на новом сервере. Аида и программа касс не могут войти. Имя входа <code>op_aida</code> на новом сервере уже создали, а <code>app_kassa</code> — нет.</p>' +
        '<ul><li>Свяжите пользователя <code>op_aida</code> с именем входа.</li>' +
        '<li>Создайте имя входа <code>app_kassa</code> (пароль придумайте) и свяжите с ним пользователя <code>app_kassa</code>. Роли у него должны сохраниться.</li>' +
        '<li>Петров уволился ещё в прошлом году: удалите пользователя <code>petrov_old</code>.</li></ul>',
      solution: 'ALTER USER op_aida WITH LOGIN = op_aida;\n' +
        '\n' +
        'CREATE LOGIN app_kassa WITH PASSWORD = N\'Kassa-Osh-2026\';\n' +
        'ALTER USER app_kassa WITH LOGIN = app_kassa;\n' +
        '\n' +
        'DROP USER petrov_old;',
      probe: [
        {
          sql: 'SELECT u.name AS UserName, l.name AS LoginName FROM sys.database_principals u LEFT JOIN sys.server_principals l ON l.sid = u.sid WHERE u.authentication_type_desc = \'INSTANCE\' AND u.name <> \'dbo\';',
          msg: 'Пользователи и имена входа связаны не так, как в задании'
        },
        {
          sql: 'EXECUTE AS LOGIN = \'app_kassa\'; SELECT USER_NAME() AS UserName, COUNT(*) AS Cnt FROM Clients; REVERT;',
          msg: 'Программа касс должна войти и прочитать клиентов'
        },
        {
          sql: 'EXECUTE AS LOGIN = \'op_aida\'; SELECT USER_NAME() AS UserName, COUNT(*) AS Cnt FROM Clients; REVERT;',
          msg: 'Аида должна войти и прочитать клиентов'
        }
      ],
      hint: 'Пользователи с ролями уже есть в базе, их не нужно создавать заново: достаточно ALTER USER … WITH LOGIN = ….',
      wrong: [
        'ALTER USER op_aida WITH LOGIN = op_aida; CREATE LOGIN app_kassa WITH PASSWORD = N\'Kassa-Osh-2026\'; DROP USER petrov_old;',
        'DROP USER op_aida; CREATE USER op_aida FOR LOGIN op_aida; CREATE LOGIN app_kassa WITH PASSWORD = N\'Kassa-Osh-2026\'; ALTER USER app_kassa WITH LOGIN = app_kassa; DROP USER petrov_old;'
      ],
      alsoOk: [
        'DROP USER petrov_old; CREATE LOGIN app_kassa WITH PASSWORD = N\'Kassa-Osh-2026\'; EXEC sp_change_users_login \'Update_One\', \'app_kassa\', \'app_kassa\'; EXEC sp_change_users_login \'Update_One\', \'op_aida\', \'op_aida\';'
      ]
    },
    {
      id: 'm29hw3', title: 'План прав — в скрипт', write: true,
      setup: 'CREATE USER kas1 WITHOUT LOGIN;\nCREATE USER aud1 WITHOUT LOGIN;',
      text: '<p>Начальники отделов утвердили таблицу:</p>' +
        '<table><tr><th>Роль</th><th>Clients</th><th>Accounts</th><th>Transactions</th><th>Остальное в dbo</th></tr>' +
        '<tr><td><code>Cashiers</code></td><td>читать; менять только <code>Phone</code> и <code>Email</code></td><td>читать</td><td>читать, добавлять</td><td>—</td></tr>' +
        '<tr><td><code>Auditors</code></td><td>читать</td><td>читать</td><td>читать</td><td>читать</td></tr></table>' +
        '<p>Создайте обе роли, выдайте права и включите <code>kas1</code> в <code>Cashiers</code>, <code>aud1</code> — в <code>Auditors</code>. Аудиторам нужны и таблицы, которых ещё нет: дайте им право на всю схему.</p>',
      solution: 'CREATE ROLE Cashiers;\n' +
        'CREATE ROLE Auditors;\n' +
        'ALTER ROLE Cashiers ADD MEMBER kas1;\n' +
        'ALTER ROLE Auditors ADD MEMBER aud1;\n' +
        '\n' +
        'GRANT SELECT ON dbo.Clients TO Cashiers;\n' +
        'GRANT UPDATE ON dbo.Clients (Phone, Email) TO Cashiers;\n' +
        'GRANT SELECT ON dbo.Accounts TO Cashiers;\n' +
        'GRANT SELECT, INSERT ON dbo.Transactions TO Cashiers;\n' +
        '\n' +
        'GRANT SELECT ON SCHEMA::dbo TO Auditors;',
      probe: [
        {
          sql: 'EXECUTE AS USER = \'kas1\'; UPDATE Clients SET Phone = \'+996555000001\' WHERE ClientID = 3; SELECT name FROM sys.tables; REVERT;',
          msg: 'Кассир должен менять телефон и видеть три таблицы'
        },
        {
          sql: 'EXECUTE AS USER = \'kas1\'; UPDATE Clients SET LastName = N\'?\' WHERE ClientID = 3;',
          msg: 'Фамилию кассир менять не должен'
        },
        {
          sql: 'EXECUTE AS USER = \'kas1\'; SELECT HAS_PERMS_BY_NAME(\'dbo.Transactions\', \'OBJECT\', \'INSERT\') AS CanInsert, HAS_PERMS_BY_NAME(\'dbo.Transactions\', \'OBJECT\', \'UPDATE\') AS CanUpdate, HAS_PERMS_BY_NAME(\'dbo.Accounts\', \'OBJECT\', \'UPDATE\') AS CanEditAccounts; REVERT;',
          msg: 'Права кассира на Transactions или Accounts не те'
        },
        {
          sql: 'CREATE TABLE dbo.NewReport (ID int NOT NULL);\n' +
            'GO\n' +
            'EXECUTE AS USER = \'aud1\'; SELECT COUNT(*) AS Cnt FROM NewReport; SELECT COUNT(*) AS Cnt FROM Loans; REVERT;',
          msg: 'Аудитор должен читать и новые таблицы'
        },
        { sql: 'EXECUTE AS USER = \'aud1\'; DELETE FROM ImportRaw;', msg: 'Менять данные аудитору нельзя' }
      ],
      hint: 'UPDATE по столбцам: GRANT UPDATE ON таблица (столбец, столбец) TO роль. Право на схему: ON SCHEMA::dbo.',
      wrong: [
        'CREATE ROLE Cashiers; CREATE ROLE Auditors; ALTER ROLE Cashiers ADD MEMBER kas1; ALTER ROLE Auditors ADD MEMBER aud1; GRANT SELECT, UPDATE ON dbo.Clients TO Cashiers; GRANT SELECT ON dbo.Accounts TO Cashiers; GRANT SELECT, INSERT ON dbo.Transactions TO Cashiers; GRANT SELECT ON SCHEMA::dbo TO Auditors;',
        'CREATE ROLE Cashiers; CREATE ROLE Auditors; ALTER ROLE Cashiers ADD MEMBER kas1; ALTER ROLE Auditors ADD MEMBER aud1; GRANT SELECT ON dbo.Clients TO Cashiers; GRANT UPDATE ON dbo.Clients (Phone, Email) TO Cashiers; GRANT SELECT ON dbo.Accounts TO Cashiers; GRANT SELECT, INSERT ON dbo.Transactions TO Cashiers; GRANT SELECT ON dbo.Clients TO Auditors; GRANT SELECT ON dbo.Accounts TO Auditors; GRANT SELECT ON dbo.Transactions TO Auditors; GRANT SELECT ON dbo.Loans TO Auditors;'
      ],
      alsoOk: [
        'CREATE ROLE Cashiers; CREATE ROLE Auditors; GRANT SELECT ON Clients TO Cashiers; GRANT UPDATE (Email, Phone) ON Clients TO Cashiers; GRANT SELECT ON Accounts TO Cashiers; GRANT SELECT ON Transactions TO Cashiers; GRANT INSERT ON Transactions TO Cashiers; ALTER ROLE db_datareader ADD MEMBER Auditors; ALTER ROLE Cashiers ADD MEMBER kas1; ALTER ROLE Auditors ADD MEMBER aud1;'
      ]
    },
    {
      id: 'm29hw4', title: 'Права, выданные лично', write: true,
      setup: 'CREATE USER aida WITHOUT LOGIN;\n' +
        'CREATE USER timur WITHOUT LOGIN;\n' +
        'CREATE USER vendor WITHOUT LOGIN;\n' +
        'CREATE ROLE Cashiers;\n' +
        'CREATE ROLE Analysts;\n' +
        'ALTER ROLE Cashiers ADD MEMBER aida;\n' +
        'GRANT SELECT ON dbo.Clients TO Cashiers;\n' +
        'GRANT SELECT ON SCHEMA::dbo TO Analysts;\n' +
        'GRANT SELECT ON dbo.Loans TO aida;\n' +
        'DENY SELECT ON dbo.Employees TO timur;\n' +
        'GRANT UPDATE ON dbo.Accounts TO vendor;\n' +
        'GRANT EXECUTE TO vendor;',
      text: '<p>По правилам банка права выдают только ролям. Найдите нарушения: все записи <code>sys.database_permissions</code>, где право стоит у <b>пользователя</b>, а не у роли. Право <code>CONNECT</code> есть у каждого — его пропустите. Выведите <code>Who</code> — имя пользователя, <code>StateDesc</code> — <code>state_desc</code>, <code>PermissionName</code> — <code>permission_name</code>, <code>ClassDesc</code> — на чём стоит право (<code>class_desc</code>).</p>' +
        '<p>У ролей в <code>sys.database_principals</code> столбец <code>type</code> равен <code>\'R\'</code>.</p>',
      solution: 'SELECT pr.name AS Who,\n' +
        '       p.state_desc AS StateDesc,\n' +
        '       p.permission_name AS PermissionName,\n' +
        '       p.class_desc AS ClassDesc\n' +
        'FROM sys.database_permissions p\n' +
        'JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id\n' +
        'WHERE pr.type <> \'R\'\n' +
        '  AND p.permission_name <> \'CONNECT\';',
      check: { result: true, names: true },
      hint: 'Соедините два представления по grantee_principal_id и отбросьте роли и CONNECT.',
      wrong: [
        'SELECT pr.name AS Who, p.state_desc AS StateDesc, p.permission_name AS PermissionName, p.class_desc AS ClassDesc FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id WHERE p.permission_name <> \'CONNECT\';',
        'SELECT pr.name AS Who, p.state_desc AS StateDesc, p.permission_name AS PermissionName, p.class_desc AS ClassDesc FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id WHERE pr.type <> \'R\' AND p.permission_name <> \'CONNECT\' AND p.state_desc = \'GRANT\';',
        'SELECT pr.name AS Who, p.state_desc AS StateDesc, p.permission_name AS PermissionName, p.class_desc AS ClassDesc FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id WHERE pr.type <> \'R\';'
      ],
      alsoOk: [
        'SELECT USER_NAME(p.grantee_principal_id) AS Who, p.state_desc AS StateDesc, p.permission_name AS PermissionName, p.class_desc AS ClassDesc FROM sys.database_permissions p JOIN sys.database_principals pr ON pr.principal_id = p.grantee_principal_id WHERE pr.type IN (\'S\', \'U\', \'G\') AND NOT (p.permission_name = \'CONNECT\');'
      ]
    },
    {
      id: 'm29hw5', title: 'Интернет-банк отдельно', write: true,
      setup: 'CREATE SCHEMA sec;\n' +
        'GO\n' +
        'CREATE ROLE Ebank;\n' +
        'CREATE USER web1 WITHOUT LOGIN;\n' +
        'CREATE USER kas1 WITHOUT LOGIN;\n' +
        'ALTER ROLE Ebank ADD MEMBER web1;\n' +
        'GRANT SELECT, INSERT ON dbo.Transactions TO Ebank;\n' +
        'GRANT SELECT ON dbo.Transactions TO kas1;',
      text: '<p>Подрядчик обслуживает интернет-банк. Его люди состоят в роли <code>Ebank</code> и должны видеть в <code>Transactions</code> только операции с каналом <code>Channel = N\'Интернет-банк\'</code>. На остальных ограничение не действует. Схема <code>sec</code> уже есть.</p>' +
        '<ol><li>Создайте функцию <code>sec.fn_Channel(@Channel nvarchar(50))</code> по образцу из урока. Она возвращает строку, если канал — <b>Интернет-банк</b> <b>или</b> пользователь <b>не</b> состоит в роли: <code>IS_ROLEMEMBER(N\'Ebank\') = 0</code>.</li>' +
        '<li>Создайте включённую политику <code>sec.OpsByChannel</code>: чужие операции не видны (<code>FILTER</code>), и добавить операцию по чужому каналу нельзя (<code>BLOCK … AFTER INSERT</code>).</li></ol>',
      solution: 'CREATE FUNCTION sec.fn_Channel (@Channel nvarchar(50))\n' +
        'RETURNS TABLE\n' +
        'WITH SCHEMABINDING\n' +
        'AS\n' +
        'RETURN SELECT 1 AS Allowed\n' +
        '       WHERE @Channel = N\'Интернет-банк\'\n' +
        '          OR IS_ROLEMEMBER(N\'Ebank\') = 0;\n' +
        'GO\n' +
        '\n' +
        'CREATE SECURITY POLICY sec.OpsByChannel\n' +
        '    ADD FILTER PREDICATE sec.fn_Channel(Channel) ON dbo.Transactions,\n' +
        '    ADD BLOCK PREDICATE sec.fn_Channel(Channel) ON dbo.Transactions AFTER INSERT\n' +
        'WITH (STATE = ON);',
      probe: [
        {
          sql: 'EXECUTE AS USER = \'web1\'; SELECT Channel, COUNT(*) AS Cnt FROM Transactions GROUP BY Channel; REVERT;',
          msg: 'Подрядчик должен видеть только интернет-банк'
        },
        {
          sql: 'EXECUTE AS USER = \'kas1\'; SELECT Channel, COUNT(*) AS Cnt FROM Transactions GROUP BY Channel; REVERT;',
          msg: 'Кассир не в роли Ebank и должен видеть все каналы'
        },
        {
          sql: 'EXECUTE AS USER = \'web1\'; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status) VALUES (510217, 1002, \'20261102 11:30\', 50, N\'Комиссия\', N\'Касса\', N\'Проведена\');',
          msg: 'Операцию по чужому каналу подрядчик добавить не должен'
        },
        {
          sql: 'EXECUTE AS USER = \'web1\'; INSERT INTO Transactions (TransactionID, AccountID, TransDate, Amount, TransType, Channel, Status) VALUES (510217, 1002, \'20261102 11:30\', 50, N\'Комиссия\', N\'Интернет-банк\', N\'Проведена\'); REVERT; SELECT COUNT(*) AS Cnt FROM Transactions;',
          msg: 'По своему каналу добавлять можно, а администратор видит всё'
        }
      ],
      hint: 'Функция — это RETURN SELECT 1 AS Allowed WHERE условие OR условие. Не забудьте WITH SCHEMABINDING.',
      wrong: [
        'CREATE FUNCTION sec.fn_Channel (@Channel nvarchar(50)) RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS Allowed WHERE @Channel = N\'Интернет-банк\';\n' +
          'GO\n' +
          'CREATE SECURITY POLICY sec.OpsByChannel ADD FILTER PREDICATE sec.fn_Channel(Channel) ON dbo.Transactions, ADD BLOCK PREDICATE sec.fn_Channel(Channel) ON dbo.Transactions AFTER INSERT WITH (STATE = ON);',
        'CREATE FUNCTION sec.fn_Channel (@Channel nvarchar(50)) RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS Allowed WHERE @Channel = N\'Интернет-банк\' OR IS_ROLEMEMBER(N\'Ebank\') = 0;\n' +
          'GO\n' +
          'CREATE SECURITY POLICY sec.OpsByChannel ADD FILTER PREDICATE sec.fn_Channel(Channel) ON dbo.Transactions WITH (STATE = ON);'
      ],
      alsoOk: [
        'CREATE OR ALTER FUNCTION sec.fn_Channel (@Channel nvarchar(50)) RETURNS TABLE WITH SCHEMABINDING AS RETURN (SELECT 1 AS ok WHERE IS_ROLEMEMBER(\'Ebank\') = 0 OR @Channel LIKE N\'Интернет-банк\');\n' +
          'GO\n' +
          'CREATE SECURITY POLICY sec.OpsByChannel ADD FILTER PREDICATE sec.fn_Channel(Channel) ON dbo.Transactions, ADD BLOCK PREDICATE sec.fn_Channel(Channel) ON dbo.Transactions;'
      ]
    },
    {
      id: 'm29hw6', title: 'Принять базу с замечаниями', write: true,
      setup: 'CREATE LOGIN old_admin WITH PASSWORD = N\'Tulpan-7-Ozero\';\n' +
        'CREATE USER old_admin FOR LOGIN old_admin;\n' +
        'ALTER ROLE db_owner ADD MEMBER old_admin;\n' +
        'CREATE LOGIN app_web WITH PASSWORD = N\'Tulpan-8-Ozero\';\n' +
        'CREATE USER app_web FOR LOGIN app_web;\n' +
        'ALTER ROLE db_owner ADD MEMBER app_web;\n' +
        'GRANT SELECT ON dbo.Employees TO public;\n' +
        'USE master;\n' +
        'CREATE SERVER AUDIT BankAudit TO FILE (FILEPATH = \'C:\\SQL\\Audit\\\');\n' +
        'ALTER SERVER AUDIT BankAudit WITH (STATE = ON);',
      text: '<p>Вы принимаете базу <code>Bank</code> у прошлого администратора. Проверка нашла пять замечаний. Исправьте все:</p>' +
        '<ol><li>имя входа <code>old_admin</code> ещё работает: <b>отключите</b> его, но не удаляйте;</li>' +
        '<li>сайт входит как <code>app_web</code> с ролью <code>db_owner</code>: исключите его из этой роли;</li>' +
        '<li>сайту нужно только читать <code>Branches</code> и <code>CurrencyRates</code>: создайте роль <code>WebSite</code> с этими правами и включите в неё <code>app_web</code>;</li>' +
        '<li>оклады может прочитать любой: отзовите право <code>SELECT</code> на <code>Employees</code> у роли <code>public</code>;</li>' +
        '<li>включите запись обращений: спецификация аудита <code>WatchStaff</code> для <code>SELECT</code> и <code>UPDATE</code> таблицы <code>dbo.Employees</code> всеми пользователями. Аудит <code>BankAudit</code> уже работает.</li></ol>',
      solution: 'ALTER LOGIN old_admin DISABLE;\n' +
        '\n' +
        'ALTER ROLE db_owner DROP MEMBER app_web;\n' +
        '\n' +
        'CREATE ROLE WebSite;\n' +
        'GRANT SELECT ON dbo.Branches TO WebSite;\n' +
        'GRANT SELECT ON dbo.CurrencyRates TO WebSite;\n' +
        'ALTER ROLE WebSite ADD MEMBER app_web;\n' +
        '\n' +
        'REVOKE SELECT ON dbo.Employees FROM public;\n' +
        '\n' +
        'CREATE DATABASE AUDIT SPECIFICATION WatchStaff\n' +
        'FOR SERVER AUDIT BankAudit\n' +
        'ADD (SELECT, UPDATE ON dbo.Employees BY public)\n' +
        'WITH (STATE = ON);',
      probe: [
        { sql: 'SELECT name, is_disabled FROM sys.sql_logins;', msg: 'Имена входа не такие, как в задании' },
        {
          sql: 'EXECUTE AS LOGIN = \'app_web\'; SELECT name FROM sys.tables; REVERT;',
          msg: 'Сайт должен видеть только Branches и CurrencyRates'
        },
        {
          sql: 'SELECT r.name AS RoleName, m.name AS MemberName FROM sys.database_role_members x JOIN sys.database_principals r ON r.principal_id = x.role_principal_id JOIN sys.database_principals m ON m.principal_id = x.member_principal_id WHERE m.name = \'app_web\';',
          msg: 'Состав ролей не такой, как в задании'
        },
        {
          sql: 'SELECT s.name, s.is_state_enabled, d.audit_action_name, OBJECT_NAME(d.major_id) AS ObjectName FROM sys.database_audit_specifications s JOIN sys.database_audit_specification_details d ON d.database_specification_id = s.database_specification_id;',
          msg: 'Спецификация аудита не такая, как в задании'
        },
        { sql: 'EXECUTE AS LOGIN = \'app_web\'; SELECT Salary FROM Employees;', msg: 'Оклады сайту видеть нельзя' }
      ],
      hint: 'Пять независимых шагов. После каждого можно проверить себя через EXECUTE AS … и REVERT.',
      wrong: [
        'ALTER LOGIN old_admin DISABLE; ALTER ROLE db_owner DROP MEMBER app_web; CREATE ROLE WebSite; GRANT SELECT ON dbo.Branches TO WebSite; GRANT SELECT ON dbo.CurrencyRates TO WebSite; ALTER ROLE WebSite ADD MEMBER app_web; CREATE DATABASE AUDIT SPECIFICATION WatchStaff FOR SERVER AUDIT BankAudit ADD (SELECT, UPDATE ON dbo.Employees BY public) WITH (STATE = ON);',
        'ALTER LOGIN old_admin DISABLE; CREATE ROLE WebSite; GRANT SELECT ON dbo.Branches TO WebSite; GRANT SELECT ON dbo.CurrencyRates TO WebSite; ALTER ROLE WebSite ADD MEMBER app_web; REVOKE SELECT ON dbo.Employees FROM public; CREATE DATABASE AUDIT SPECIFICATION WatchStaff FOR SERVER AUDIT BankAudit ADD (SELECT, UPDATE ON dbo.Employees BY public) WITH (STATE = ON);'
      ],
      alsoOk: [
        'CREATE DATABASE AUDIT SPECIFICATION WatchStaff FOR SERVER AUDIT BankAudit ADD (SELECT ON dbo.Employees BY public), ADD (UPDATE ON dbo.Employees BY public) WITH (STATE = ON); REVOKE SELECT ON OBJECT::dbo.Employees TO public; EXEC sp_droprolemember \'db_owner\', \'app_web\'; CREATE ROLE WebSite; EXEC sp_addrolemember \'WebSite\', \'app_web\'; GRANT SELECT ON CurrencyRates TO WebSite; GRANT SELECT ON Branches TO WebSite; ALTER LOGIN old_admin DISABLE;'
      ]
    }
  ]
});
