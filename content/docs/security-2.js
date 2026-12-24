/* Справочник, раздел «Безопасность», часть 2: маски, строки, шифрование, аудит, инъекции, чек-лист.
   Формат описан в _docs.js. Проверка: node tools/validate-docs.js security */
(function () {
  'use strict';
  var L = 'https://learn.microsoft.com/ru-ru/sql/';
  function A(d) { d.cat = 'security'; d.link = L + d.page; delete d.page; DOCS.add(d); }
  var ST = 't-sql/statements/', SEC = 'relational-databases/security/';

  A({ id: 'authentication-modes', title: 'Режимы проверки подлинности', aka: ['Windows Authentication', 'смешанный режим', 'Mixed Mode', 'как войти по паролю', 'включить sa', 'проверка подлинности SQL Server'],
    short: 'Вход Windows или логин с паролем: что включено на сервере и как поменять',
    syntax: `-- какой режим сейчас: 1 — только Windows, 0 — смешанный
SELECT SERVERPROPERTY('IsIntegratedSecurityOnly')

-- поменять: SSMS → свойства сервера → «Безопасность», потом перезапустить службу`,
    params: [
      ['Только Windows', 'войти можно учётной записью компьютера или домена. Логины с паролем есть, но не работают (ошибка 18456, состояние 58)'],
      ['Смешанный режим', 'работают оба способа'],
      ['sa', 'встроенный администратор с паролем. При режиме «только Windows» отключён с установки']
    ],
    body: '<p>Режим выбирают при установке и меняют в свойствах сервера. Командой T-SQL он не переключается, и без перезапуска службы новый режим не заработает.</p>',
    examples: [
      { h: 'Как вошёл я и какой режим на сервере', sql: `SELECT SERVERPROPERTY('IsIntegratedSecurityOnly') AS WindowsOnly,
    SUSER_SNAME() AS Login,
    (SELECT auth_scheme FROM sys.dm_exec_connections WHERE session_id = @@SPID) AS Scheme;` },
      { h: 'Логины с паролем: включены ли', sql: `SELECT name, is_disabled, is_policy_checked
FROM sys.sql_logins
ORDER BY name;` }
    ],
    tips: ['Имя <code>sa</code> знает каждый, кто подбирает пароли. Держите его отключённым, а администраторам дайте личные логины Windows.'],
    see: ['create-login', 'login-18456-states', 'security-checklist', 'serverproperty'], lesson: 'm29l1', page: SEC + 'choose-an-authentication-mode' });

  A({ id: 'dynamic-data-masking', title: 'Маскирование данных', aka: ['dynamic data masking', 'скрыть телефон', 'MASKED WITH', 'UNMASK', 'звёздочки вместо номера', 'ADD MASKED'],
    short: 'Показывает часть значения вместо целого тем, у кого нет права UNMASK',
    syntax: `столбец тип MASKED WITH (FUNCTION = 'функция')          -- в CREATE TABLE

ALTER TABLE t ALTER COLUMN столбец ADD MASKED WITH (FUNCTION = 'функция')
ALTER TABLE t ALTER COLUMN столбец DROP MASKED

GRANT UNMASK [ON таблица [(столбец)]] TO кому`,
    params: [
      ["default()", 'всё целиком: <code>xxxx</code> для текста, 0 для чисел, 1900-01-01 для дат'],
      ["email()", 'первая буква и <code>XXX@XXXX.com</code>'],
      ["partial(2, \"***\", 1)", 'первые 2 знака, звёздочки, последний 1'],
      ["random(1, 100)", 'случайное число из диапазона'],
      ["datetime(\"Y\")", 'прячет часть даты. С SQL Server 2022'],
      ['UNMASK', 'видеть настоящие значения. С SQL Server 2022 можно дать на схему, таблицу или столбец, раньше — только на всю базу']
    ],
    body: `<p>В таблице лежат настоящие данные, меняется только то, что видно в ответе. Программа переделки не требует.</p>
<div class="warn"><b>Это не защита от любопытных</b>Условие <code>WHERE</code> работает с настоящими значениями. Человек с правом писать свои запросы подберёт зарплату за двадцать попыток. Маска спасает от случайного взгляда и от копирования экрана, а не от того, кто ищет.</div>`,
    examples: [
      { h: 'Оператор видит только хвост номера', write: true, setup: `CREATE USER operator1 WITHOUT LOGIN;
GRANT SELECT ON dbo.Clients TO operator1;`, sql: `ALTER TABLE dbo.Clients ALTER COLUMN Phone ADD MASKED WITH (FUNCTION = 'partial(4, "*****", 2)');
ALTER TABLE dbo.Clients ALTER COLUMN Email ADD MASKED WITH (FUNCTION = 'email()');

EXECUTE AS USER = 'operator1';
SELECT TOP (4) LastName, Phone, Email FROM dbo.Clients WHERE Email IS NOT NULL ORDER BY ClientID;
REVERT;` },
      { h: 'Маска не мешает подобрать значение', write: true, setup: `CREATE USER operator1 WITHOUT LOGIN;
GRANT SELECT ON dbo.Employees TO operator1;
ALTER TABLE dbo.Employees ALTER COLUMN Salary ADD MASKED WITH (FUNCTION = 'default()');`, sql: `EXECUTE AS USER = 'operator1';
SELECT FullName, Salary
FROM dbo.Employees
WHERE Salary BETWEEN 300000 AND 500000;
REVERT;`, note: 'Зарплата показана нулём, но список людей с такой зарплатой уже известен.' },
      { h: 'Какие столбцы закрыты и кому открыть', write: true, setup: `CREATE USER kontrol WITHOUT LOGIN;
GRANT SELECT ON dbo.Clients TO kontrol;
ALTER TABLE dbo.Clients ALTER COLUMN Phone ADD MASKED WITH (FUNCTION = 'default()');`, sql: `SELECT OBJECT_NAME(object_id) AS TableName, name, masking_function
FROM sys.masked_columns;
GRANT UNMASK ON dbo.Clients (Phone) TO kontrol;
EXECUTE AS USER = 'kontrol';
SELECT TOP (2) LastName, Phone FROM dbo.Clients ORDER BY ClientID;
REVERT;` }
    ],
    tips: ['Администратор и <code>db_owner</code> всегда видят данные без маски. Проверяйте через <code>EXECUTE AS</code>.', 'При копировании <code>INSERT … SELECT</code> без права <code>UNMASK</code> в новую таблицу попадут маски, а не данные.'],
    see: ['security-policy', 'always-encrypted', 'grant', 'execute-as'], lesson: 'm29l3', since: '2016', page: SEC + 'dynamic-data-masking' });

  A({ id: 'security-policy', title: 'CREATE SECURITY POLICY', aka: ['безопасность строк', 'row-level security', 'RLS', 'каждый видит свои строки', 'филиал видит только своих клиентов', 'FILTER PREDICATE'],
    short: 'Каждый видит и меняет только свои строки — правило внутри базы',
    syntax: `CREATE FUNCTION схема.fn (@столбец тип) RETURNS TABLE
WITH SCHEMABINDING AS RETURN SELECT 1 AS ok WHERE условие;

CREATE SECURITY POLICY схема.имя
    ADD FILTER PREDICATE схема.fn(столбец) ON таблица,
    ADD BLOCK PREDICATE схема.fn(столбец) ON таблица [AFTER INSERT | AFTER UPDATE | BEFORE UPDATE | BEFORE DELETE]
    WITH (STATE = ON);`,
    params: [
      ['функция', 'встроенная табличная, с <code>SCHEMABINDING</code>. Вернула строку — доступ есть, пусто — нет'],
      ['FILTER', 'молча убирает чужие строки из <code>SELECT</code>, <code>UPDATE</code>, <code>DELETE</code>'],
      ['BLOCK', 'не даёт записать чужую строку: ошибка 33504'],
      ['STATE = OFF', 'выключить правило, не удаляя']
    ],
    body: '<p>Правило действует на всех, даже на <code>dbo</code>, поэтому исключение для администратора пишут в самой функции. Кто пришёл, узнают через <code>USER_NAME()</code>, <code>IS_MEMBER()</code> или через <code>SESSION_CONTEXT</code>, если программа входит одним логином на всех.</p>',
    examples: [
      { h: 'Филиал видит своих клиентов', write: true, setup: `CREATE USER filial2 WITHOUT LOGIN;
GRANT SELECT, UPDATE ON dbo.Clients TO filial2;`, sql: `CREATE SCHEMA sec;
GO
CREATE FUNCTION sec.fnBranch (@BranchID int) RETURNS TABLE
WITH SCHEMABINDING
AS RETURN
    SELECT 1 AS ok
    WHERE @BranchID = CAST(SESSION_CONTEXT(N'BranchID') AS int) OR IS_MEMBER('db_owner') = 1;
GO
CREATE SECURITY POLICY sec.ClientsPolicy
    ADD FILTER PREDICATE sec.fnBranch(BranchID) ON dbo.Clients,
    ADD BLOCK PREDICATE sec.fnBranch(BranchID) ON dbo.Clients AFTER UPDATE
    WITH (STATE = ON);
GO
EXEC sp_set_session_context N'BranchID', 2;
EXECUTE AS USER = 'filial2';
SELECT BranchID, COUNT(*) AS Clients FROM dbo.Clients GROUP BY BranchID;
REVERT;
SELECT COUNT(*) AS AllClients FROM dbo.Clients;` },
      { h: 'Передать клиента другому филиалу нельзя', write: true, expectError: true, setup: `CREATE USER filial2 WITHOUT LOGIN;
GRANT SELECT, UPDATE ON dbo.Clients TO filial2;
GO
CREATE SCHEMA sec;
GO
CREATE FUNCTION sec.fnBranch (@BranchID int) RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS ok WHERE @BranchID = 2 OR IS_MEMBER('db_owner') = 1;
GO
CREATE SECURITY POLICY sec.ClientsPolicy
    ADD FILTER PREDICATE sec.fnBranch(BranchID) ON dbo.Clients,
    ADD BLOCK PREDICATE sec.fnBranch(BranchID) ON dbo.Clients AFTER UPDATE;`, sql: `EXECUTE AS USER = 'filial2';
UPDATE dbo.Clients SET BranchID = 5
WHERE ClientID = (SELECT MIN(ClientID) FROM dbo.Clients);
REVERT;` },
      { h: 'Какие правила есть', write: true, setup: `CREATE FUNCTION dbo.fnAll (@x int) RETURNS TABLE WITH SCHEMABINDING AS RETURN SELECT 1 AS ok WHERE @x > 0;
GO
CREATE SECURITY POLICY dbo.LoansPolicy ADD FILTER PREDICATE dbo.fnAll(LoanID) ON dbo.Loans WITH (STATE = OFF);`, sql: `SELECT p.name, p.is_enabled, OBJECT_NAME(d.target_object_id) AS TableName, d.predicate_type_desc
FROM sys.security_policies p
JOIN sys.security_predicates d ON d.object_id = p.object_id;` }
    ],
    tips: ['Отчёт «потерял» строки, а запрос верный — проверьте <code>sys.security_policies</code>.', 'Функция выполняется для каждой строки. Делайте её простой и держите индекс по столбцу условия.'],
    see: ['session-context', 'dynamic-data-masking', 'inline-table-function', 'execute-as'], lesson: 'm29l3', since: '2016', page: SEC + 'row-level-security' });

  A({ id: 'encryption-keys', title: 'Ключи и сертификаты: кто кого защищает', aka: ['иерархия шифрования', 'master key', 'главный ключ базы', 'service master key', 'сертификат SQL Server'],
    short: 'Лестница ключей: главный ключ службы → главный ключ базы → сертификат → ключ данных',
    syntax: `Windows (DPAPI) → SERVICE MASTER KEY   -- один на сервер, создаётся при установке
    → DATABASE MASTER KEY              -- CREATE MASTER KEY
        → CERTIFICATE | ASYMMETRIC KEY -- CREATE CERTIFICATE
            → SYMMETRIC KEY            -- им шифруют данные`,
    params: [
      ['SERVICE MASTER KEY', 'корень всего. Резервная копия: <code>BACKUP SERVICE MASTER KEY</code>'],
      ['MASTER KEY', 'главный ключ базы. Защищён паролем и ключом службы, поэтому открывается сам'],
      ['CERTIFICATE', 'пара «открытый и закрытый ключ» с именем и сроком. Защищает симметричные ключи, TDE, копии'],
      ['SYMMETRIC KEY', 'быстрый ключ для самих данных: <code>AES_256</code>']
    ],
    body: '<p>Каждая ступень зашифрована предыдущей. Потеряли верхнюю — потеряли всё, что ниже. Поэтому копии ключей и сертификатов хранят отдельно от копий базы, а пароли от них — отдельно от самих файлов.</p>',
    examples: [
      { h: 'Построить лестницу в базе', write: true, sql: `CREATE MASTER KEY ENCRYPTION BY PASSWORD = N'Tulpan-7-Ozero';
CREATE CERTIFICATE PassportCert WITH SUBJECT = N'Паспортные данные клиентов', EXPIRY_DATE = '20301231';
CREATE SYMMETRIC KEY PassportKey WITH ALGORITHM = AES_256 ENCRYPTION BY CERTIFICATE PassportCert;

SELECT name, algorithm_desc, key_length FROM sys.symmetric_keys;
SELECT name, subject, expiry_date, pvt_key_encryption_type_desc FROM sys.certificates;` },
      { h: 'Сохранить сертификат', write: true, setup: `CREATE MASTER KEY ENCRYPTION BY PASSWORD = N'Tulpan-7-Ozero';
CREATE CERTIFICATE PassportCert WITH SUBJECT = N'Паспортные данные';`, sql: `BACKUP CERTIFICATE PassportCert TO FILE = 'C:\\SQL\\Backup\\PassportCert.cer'
    WITH PRIVATE KEY (FILE = 'C:\\SQL\\Backup\\PassportCert.pvk',
                      ENCRYPTION BY PASSWORD = N'Vishnya-15-Gora');
SELECT name, pvt_key_last_backup_date FROM sys.certificates;`, note: 'Без файла .pvk и его пароля сертификат бесполезен.' }
    ],
    tips: ['Проверьте, у каких сертификатов нет копии: <code>pvt_key_last_backup_date IS NULL</code>.'],
    see: ['column-encryption', 'tde', 'create-certificate', 'backup-encryption'], lesson: 'm29l4', page: SEC + 'encryption/encryption-hierarchy' });

  A({ id: 'create-certificate', title: 'CREATE CERTIFICATE, BACKUP CERTIFICATE', aka: ['создать сертификат', 'перенести сертификат', 'восстановить сертификат', 'FROM FILE'],
    short: 'Создаёт сертификат в базе, сохраняет его в файл и загружает на другом сервере',
    syntax: `CREATE CERTIFICATE имя WITH SUBJECT = N'описание' [, EXPIRY_DATE = 'дата']

BACKUP CERTIFICATE имя TO FILE = 'путь.cer'
    WITH PRIVATE KEY (FILE = 'путь.pvk', ENCRYPTION BY PASSWORD = N'пароль')

CREATE CERTIFICATE имя FROM FILE = 'путь.cer'
    WITH PRIVATE KEY (FILE = 'путь.pvk', DECRYPTION BY PASSWORD = N'пароль')`,
    params: [
      ['SUBJECT', 'описание для людей'],
      ['EXPIRY_DATE', 'срок. Без него — год. Для TDE и шифрования данных сервер срок не проверяет'],
      ['PRIVATE KEY', 'закрытый ключ: без него расшифровать ничего нельзя'],
      ['ENCRYPTION BY PASSWORD', 'пароль, которым зашифрован файл <code>.pvk</code>']
    ],
    examples: [
      { h: 'Сертификат для TDE: создать и сохранить', write: true, sql: `USE master;
CREATE MASTER KEY ENCRYPTION BY PASSWORD = N'Tulpan-7-Ozero';
CREATE CERTIFICATE TdeCert WITH SUBJECT = N'TDE учебных баз';
BACKUP CERTIFICATE TdeCert TO FILE = 'C:\\SQL\\Backup\\TdeCert.cer'
    WITH PRIVATE KEY (FILE = 'C:\\SQL\\Backup\\TdeCert.pvk', ENCRYPTION BY PASSWORD = N'Vishnya-15-Gora');
SELECT name, subject, pvt_key_encryption_type_desc FROM sys.certificates WHERE name = N'TdeCert';` },
      { h: 'Загрузить на другом сервере', noRun: true, sql: `USE master;
CREATE MASTER KEY ENCRYPTION BY PASSWORD = N'другой-пароль-этого-сервера';
CREATE CERTIFICATE TdeCert FROM FILE = 'D:\\Keys\\TdeCert.cer'
    WITH PRIVATE KEY (FILE = 'D:\\Keys\\TdeCert.pvk', DECRYPTION BY PASSWORD = N'Vishnya-15-Gora');`, note: 'После этого на новом сервере восстановится копия базы, зашифрованной TDE.' }
    ],
    see: ['encryption-keys', 'tde', 'backup-encryption'], lesson: 'm29l4', page: ST + 'create-certificate-transact-sql' });

  A({ id: 'column-encryption', title: 'Шифрование столбца: ENCRYPTBYKEY', aka: ['зашифровать столбец', 'ENCRYPTBYKEY', 'DECRYPTBYKEY', 'OPEN SYMMETRIC KEY', 'зашифровать паспорт'],
    short: 'Хранит паспорт или номер карты зашифрованным; читает только тот, кто открыл ключ',
    syntax: `OPEN SYMMETRIC KEY ключ DECRYPTION BY CERTIFICATE сертификат
ENCRYPTBYKEY(KEY_GUID('ключ'), значение)      -- varbinary
DECRYPTBYKEY(столбец)                         -- varbinary, нужен CONVERT в исходный тип
CLOSE SYMMETRIC KEY ключ`,
    params: [
      ['столбец', 'тип <code>varbinary</code>, с запасом: результат длиннее исходного текста'],
      ['CONVERT', 'в тот же тип, что шифровали. <code>nvarchar</code>, прочитанный как <code>varchar</code>, превратится в мусор'],
      ['ключ закрыт', 'расшифровка вернёт <code>NULL</code>, а не ошибку']
    ],
    body: '<p>Одно и то же значение каждый раз шифруется по-разному, поэтому искать по зашифрованному столбцу и ставить на него индекс бесполезно. Для поиска рядом хранят, например, последние четыре цифры.</p><p>Администратор сервера открыть ключ может. Нужна защита и от него — это <b>Always Encrypted</b>.</p>',
    examples: [
      { h: 'Записать и прочитать', write: true, setup: `CREATE MASTER KEY ENCRYPTION BY PASSWORD = N'Tulpan-7-Ozero';
CREATE CERTIFICATE PassportCert WITH SUBJECT = N'Паспортные данные';
CREATE SYMMETRIC KEY PassportKey WITH ALGORITHM = AES_256 ENCRYPTION BY CERTIFICATE PassportCert;
CREATE TABLE ClientDocs (ClientID int NOT NULL PRIMARY KEY, Passport varbinary(256) NOT NULL);`, sql: `OPEN SYMMETRIC KEY PassportKey DECRYPTION BY CERTIFICATE PassportCert;
INSERT INTO ClientDocs (ClientID, Passport)
VALUES (4, ENCRYPTBYKEY(KEY_GUID('PassportKey'), N'ID1234567'));

SELECT ClientID, Passport, CONVERT(nvarchar(20), DECRYPTBYKEY(Passport)) AS Opened FROM ClientDocs;
CLOSE SYMMETRIC KEY PassportKey;

SELECT ClientID, CONVERT(nvarchar(20), DECRYPTBYKEY(Passport)) AS AfterClose FROM ClientDocs;` },
      { h: 'Без ключей, одной фразой', sql: `DECLARE @secret varbinary(256) = ENCRYPTBYPASSPHRASE(N'фраза, которую знают двое', N'ID1234567');
SELECT CONVERT(nvarchar(20), DECRYPTBYPASSPHRASE(N'фраза, которую знают двое', @secret)) AS Opened,
    CONVERT(nvarchar(20), DECRYPTBYPASSPHRASE(N'другая фраза', @secret)) AS WrongPhrase;` }
    ],
    tips: ['Ключ открыт до конца сеанса. Закрывайте его в той же процедуре.', 'Для быстрой защиты одной фразой есть <code>ENCRYPTBYPASSPHRASE</code>, но фразу негде спрятать.'],
    see: ['encryption-keys', 'always-encrypted', 'encryptbypassphrase', 'hashbytes'], lesson: 'm29l4', page: SEC + 'encryption/encrypt-a-column-of-data' });

  A({ id: 'tde', title: 'TDE — шифрование файлов базы', aka: ['transparent data encryption', 'прозрачное шифрование', 'зашифровать базу', 'SET ENCRYPTION ON', 'украли диск'],
    short: 'Шифрует файлы базы и копии на диске; для запросов ничего не меняется',
    syntax: `-- в master: главный ключ и сертификат
CREATE MASTER KEY ENCRYPTION BY PASSWORD = N'…'
CREATE CERTIFICATE TdeCert WITH SUBJECT = N'…'
-- в своей базе
CREATE DATABASE ENCRYPTION KEY WITH ALGORITHM = AES_256
    ENCRYPTION BY SERVER CERTIFICATE TdeCert
ALTER DATABASE база SET ENCRYPTION ON`,
    params: [
      ['защищает', 'украденный диск, скопированный файл <code>.mdf</code>, резервную копию'],
      ['не защищает', 'от того, кто вошёл в базу с правами: он читает как обычно. И от перехвата в сети — для этого TLS'],
      ['tempdb', 'шифруется сама, как только на сервере зашифрована хоть одна база'],
      ['редакции', 'Enterprise, а с SQL Server 2019 и Standard'],
      ['encryption_state', '0 — нет ключа, 1 — не зашифрована, 2 — идёт шифрование, 3 — зашифрована, 5 — идёт расшифровка']
    ],
    body: '<div class="warn"><b>Сначала копия сертификата, потом шифрование</b>Копия зашифрованной базы восстановится только там, где есть этот сертификат. Сервер сгорел, а сертификат не сохранён — базу не вернёт никто.</div>',
    examples: [
      { h: 'Включить TDE', write: true, sql: `USE master;
CREATE MASTER KEY ENCRYPTION BY PASSWORD = N'Tulpan-7-Ozero';
CREATE CERTIFICATE TdeCert WITH SUBJECT = N'TDE учебных баз';
BACKUP CERTIFICATE TdeCert TO FILE = 'C:\\SQL\\Backup\\TdeCert.cer'
    WITH PRIVATE KEY (FILE = 'C:\\SQL\\Backup\\TdeCert.pvk', ENCRYPTION BY PASSWORD = N'Vishnya-15-Gora');
GO
USE Bank;
CREATE DATABASE ENCRYPTION KEY WITH ALGORITHM = AES_256 ENCRYPTION BY SERVER CERTIFICATE TdeCert;
ALTER DATABASE Bank SET ENCRYPTION ON;

SELECT DB_NAME(database_id) AS Db, encryption_state_desc, key_algorithm, key_length
FROM sys.dm_database_encryption_keys;`, note: 'В учебном движке шифрование условное. На сервере большая база шифруется в фоне, ход виден в percent_complete.' },
      { h: 'Какие базы зашифрованы', sql: `SELECT name, is_encrypted
FROM sys.databases
WHERE database_id > 4
ORDER BY name;` }
    ],
    tips: ['Выключили TDE — сертификат не удаляйте: он нужен старым копиям и части журнала.'],
    see: ['create-certificate', 'encryption-keys', 'backup-encryption', 'always-encrypted', 'editions'], lesson: 'm29l4', page: SEC + 'encryption/transparent-data-encryption' });

  A({ id: 'always-encrypted', title: 'Always Encrypted', aka: ['шифрование на стороне программы', 'администратор не видит данные', 'COLUMN MASTER KEY', 'COLUMN ENCRYPTION KEY', 'ENCRYPTED WITH'],
    short: 'Данные шифрует и расшифровывает программа; сервер и его администратор видят только шифр',
    syntax: `столбец тип [COLLATE Latin1_General_BIN2] ENCRYPTED WITH (
    COLUMN_ENCRYPTION_KEY = ключ,
    ENCRYPTION_TYPE = { DETERMINISTIC | RANDOMIZED },
    ALGORITHM = 'AEAD_AES_256_CBC_HMAC_SHA_256')

-- в строке подключения программы
Column Encryption Setting=Enabled`,
    params: [
      ['DETERMINISTIC', 'одинаковое значение — одинаковый шифр. Можно искать по равенству, соединять, группировать. У текста нужна сортировка <code>BIN2</code>'],
      ['RANDOMIZED', 'каждый раз по-разному. Надёжнее, но искать нельзя'],
      ['COLUMN MASTER KEY', 'главный ключ. Лежит <b>вне</b> сервера: в хранилище сертификатов Windows или Azure Key Vault'],
      ['COLUMN ENCRYPTION KEY', 'ключ столбца, зашифрованный главным'],
      ['защищённые анклавы', 'с SQL Server 2019: позволяют сравнивать и искать по шаблону внутри защищённой памяти']
    ],
    body: '<p>Нужен драйвер, который это умеет, и передача значений параметрами. <code>WHERE Pin = \'1234\'</code> из обычного запроса не сработает: сервер не знает, как зашифровать «1234».</p><p>Проще всего включить через мастер в SSMS: правая кнопка на таблице → «Шифрование столбцов».</p>',
    examples: [
      { h: 'Таблица с зашифрованным ИНН', noRun: true, sql: `CREATE COLUMN MASTER KEY CmkBank
WITH (KEY_STORE_PROVIDER_NAME = N'MSSQL_CERTIFICATE_STORE',
      KEY_PATH = N'CurrentUser/My/BBF037EC4A133ADCA89FFAEC16CA5BFA8878FB94');

-- ENCRYPTED_VALUE создаёт SSMS или PowerShell
CREATE COLUMN ENCRYPTION KEY CekBank
WITH VALUES (COLUMN_MASTER_KEY = CmkBank, ALGORITHM = 'RSA_OAEP', ENCRYPTED_VALUE = 0x01700000016C…);

CREATE TABLE dbo.ClientSecrets (
    ClientID int NOT NULL PRIMARY KEY,
    Inn char(14) COLLATE Latin1_General_BIN2
        ENCRYPTED WITH (COLUMN_ENCRYPTION_KEY = CekBank, ENCRYPTION_TYPE = DETERMINISTIC,
                        ALGORITHM = 'AEAD_AES_256_CBC_HMAC_SHA_256') NOT NULL);` },
      { h: 'Какие столбцы уже зашифрованы', sql: `SELECT OBJECT_NAME(object_id) AS TableName, name, encryption_type_desc
FROM sys.columns
WHERE encryption_type IS NOT NULL;`, note: 'В учебной базе таких нет: результат пустой.' }
    ],
    tips: ['Потеряли главный ключ — данные не вернуть. Копия ключа важнее копии базы.', 'Отчёты и сортировки по таким столбцам на сервере не сделать. Решайте до проектирования, а не после.'],
    see: ['column-encryption', 'tde', 'dynamic-data-masking', 'encryption-keys'], lesson: 'm29l4', since: '2016', page: SEC + 'encryption/always-encrypted-database-engine' });

  A({ id: 'tls', title: 'TLS — шифрование соединения', aka: ['Encrypt=True', 'TrustServerCertificate', 'цепочка сертификатов не доверена', 'Force Encryption', 'сертификат не доверенный', 'шифрование трафика'],
    short: 'Защищает данные и пароль в сети между программой и сервером',
    syntax: `-- строка подключения
Server=SRV-BANK;Database=Bank;Encrypt=Mandatory;TrustServerCertificate=False;

-- проверить на сервере
SELECT encrypt_option FROM sys.dm_exec_connections WHERE session_id = @@SPID`,
    params: [
      ['Encrypt', '<code>Optional</code>, <code>Mandatory</code>, <code>Strict</code>. Новые драйверы (ODBC 18, OLE DB 19, SSMS 20) шифруют по умолчанию'],
      ['TrustServerCertificate', '<code>True</code> — не проверять, чей сертификат. Годится для своего компьютера, не для банка'],
      ['Force Encryption', 'настройка сервера: пускать только с шифрованием'],
      ['Strict', 'TDS 8.0 и TLS 1.3. С SQL Server 2022']
    ],
    body: `<p>Частая история: обновили SSMS или драйвер, и подключение падает со словами «цепочка сертификатов выпущена центром сертификации, не имеющим доверия». Раньше программа молча работала без шифрования, а теперь проверяет сертификат сервера.</p>
<ol><li>Правильно: установить на сервер сертификат, которому доверяют компьютеры сети, и выбрать его в SQL Server Configuration Manager.</li>
<li>Временно, на своём компьютере: галочка «Доверять сертификату сервера».</li></ol>`,
    examples: [
      { h: 'Кто подключён без шифрования', sql: `SELECT c.encrypt_option, COUNT(*) AS Connections
FROM sys.dm_exec_connections c
GROUP BY c.encrypt_option;` },
      { h: 'Моё соединение', sql: `SELECT encrypt_option, net_transport, auth_scheme
FROM sys.dm_exec_connections
WHERE session_id = @@SPID;` }
    ],
    see: ['dm-exec-connections', 'connection-ports', 'configuration-manager', 'tde'], lesson: 'm29l4', page: 'database-engine/configure-windows/configure-sql-server-encryption' });

  A({ id: 'server-audit', title: 'Аудит: SERVER AUDIT', aka: ['кто смотрел таблицу', 'журнал доступа', 'кто удалил', 'DATABASE AUDIT SPECIFICATION', 'fn_get_audit_file'],
    short: 'Записывает в файл, кто и какой командой обращался к данным',
    syntax: `CREATE SERVER AUDIT имя
    TO { FILE (FILEPATH = 'папка' [, MAXSIZE = 100 MB] [, MAX_ROLLOVER_FILES = 20]) | APPLICATION_LOG | SECURITY_LOG }
    [WITH (ON_FAILURE = { CONTINUE | SHUTDOWN | FAIL_OPERATION })]
ALTER SERVER AUDIT имя WITH (STATE = ON)

CREATE DATABASE AUDIT SPECIFICATION имя FOR SERVER AUDIT аудит
    ADD (SELECT, UPDATE ON dbo.таблица BY public) WITH (STATE = ON)

CREATE SERVER AUDIT SPECIFICATION имя FOR SERVER AUDIT аудит
    ADD (FAILED_LOGIN_GROUP) WITH (STATE = ON)`,
    params: [
      ['SERVER AUDIT', 'куда писать. Создают в <code>master</code>, после создания он выключен'],
      ['DATABASE AUDIT SPECIFICATION', 'что писать в одной базе: действия и таблицы'],
      ['SERVER AUDIT SPECIFICATION', 'что писать по серверу: входы, изменение ролей'],
      ['BY public', 'следить за всеми'],
      ['ON_FAILURE = SHUTDOWN', 'нет места под аудит — остановить сервер. Только если этого требует закон']
    ],
    body: '<p>Триггер видит только изменения. Аудит видит и <code>SELECT</code> — то есть того, кто <b>смотрел</b>. Включать на все таблицы не стоит: журнал разрастётся, и нужное в нём не найти.</p>',
    examples: [
      { h: 'Кто смотрит зарплаты', write: true, sql: `USE master;
CREATE SERVER AUDIT AuditHR TO FILE (FILEPATH = 'C:\\SQL\\Audit\\');
ALTER SERVER AUDIT AuditHR WITH (STATE = ON);
USE Bank;
CREATE DATABASE AUDIT SPECIFICATION AuditSalary FOR SERVER AUDIT AuditHR
    ADD (SELECT, UPDATE ON dbo.Employees BY public) WITH (STATE = ON);

SELECT TOP (1) FullName, Salary FROM dbo.Employees ORDER BY Salary DESC;

SELECT event_time, action_id, server_principal_name, object_name, statement
FROM sys.fn_get_audit_file('C:\\SQL\\Audit\\*.sqlaudit', DEFAULT, DEFAULT);`, note: 'action_id: SL — SELECT, UP — UPDATE, IN — INSERT, DL — DELETE, EX — EXECUTE. Время — по Гринвичу.' },
      { h: 'Неудачные входы на сервер', write: true, sql: `USE master;
CREATE SERVER AUDIT AuditLogins TO FILE (FILEPATH = 'C:\\SQL\\Audit\\');
CREATE SERVER AUDIT SPECIFICATION FailedLogins FOR SERVER AUDIT AuditLogins
    ADD (FAILED_LOGIN_GROUP), ADD (SERVER_ROLE_MEMBER_CHANGE_GROUP) WITH (STATE = ON);
ALTER SERVER AUDIT AuditLogins WITH (STATE = ON);
SELECT name, is_state_enabled FROM sys.server_audits;`, note: 'На учебном сервере такие события не возникают, но настраивается всё так же.' }
    ],
    tips: ['Аудит серверного уровня есть во всех редакциях, уровня базы — во всех с SQL Server 2016 SP1.', 'Папку с аудитом закройте от администраторов базы: журнал, который может стереть нарушитель, ничего не доказывает.'],
    see: ['trigger-after', 'security-checklist', 'extended-events', 'error-log'], lesson: 'm29l4', page: SEC + 'auditing/sql-server-audit-database-engine' });

  A({ id: 'sql-injection', title: 'SQL-инъекция', aka: ['внедрение SQL', 'SQL injection', 'взлом через поле ввода', "' OR 1=1 --", 'защита от инъекций'],
    short: 'Чужой текст становится частью команды: как это происходит и как не допустить',
    syntax: `-- опасно: текст пользователя склеивается с командой
SET @sql = N'SELECT … WHERE LastName = N''' + @input + N''''

-- безопасно: значение передаётся параметром
EXEC sp_executesql N'SELECT … WHERE LastName = @p', N'@p nvarchar(50)', @p = @input`,
    params: [
      ['Параметры', 'главное средство. Значение никогда не разбирается как команда'],
      ['QUOTENAME', 'для имён таблиц и столбцов: параметром их не передать'],
      ['Список разрешённых', 'имя столбца для сортировки сверяйте со списком, а не вставляйте как есть'],
      ['Минимум прав', 'программа без права <code>DROP</code> ничего и не удалит'],
      ['Отдельный логин', 'не <code>sa</code> и не <code>db_owner</code>']
    ],
    body: '<p>Замена кавычек на двойные кажется защитой, но обходится: не везде есть кавычки. Надёжны только параметры.</p>',
    examples: [
      { h: 'Как ломают', sql: `DECLARE @input nvarchar(100) = N'x'' OR 1 = 1 --';
DECLARE @sql nvarchar(max) =
    N'SELECT COUNT(*) AS Found FROM dbo.Clients WHERE LastName = N''' + @input + N'''';
PRINT @sql;
EXEC (@sql);`, note: 'Клиента с такой фамилией нет, а запрос вернул всех. Вместо OR 1 = 1 там могло быть что угодно.' },
      { h: 'Тот же ввод параметром', sql: `DECLARE @input nvarchar(100) = N'x'' OR 1 = 1 --';
EXEC sp_executesql
    N'SELECT COUNT(*) AS Found FROM dbo.Clients WHERE LastName = @name',
    N'@name nvarchar(100)', @name = @input;` },
      { h: 'Имя столбца из рук пользователя', sql: `DECLARE @sort sysname = N'City; DROP TABLE Clients';
IF @sort NOT IN (N'LastName', N'City', N'RegistrationDate') SET @sort = N'LastName';
DECLARE @sql nvarchar(max) =
    N'SELECT TOP (3) LastName, City FROM dbo.Clients ORDER BY ' + QUOTENAME(@sort) + N', ClientID;';
EXEC sp_executesql @sql;` }
    ],
    tips: ['Найти подозрительные места: <code>sys.sql_modules</code>, где есть <code>EXEC (</code> и склейка с переменной.'],
    see: ['sp-executesql', 'dynamic-sql', 'quotename', 'ownership-chaining'], lesson: 'm21l4', page: SEC + 'sql-injection' });

  A({ id: 'contained-database', title: 'Автономная база', aka: ['contained database', 'пользователь с паролем без логина', 'CONTAINMENT = PARTIAL', 'перенести базу вместе с пользователями'],
    short: 'База, пользователи которой входят прямо в неё, без логинов сервера',
    syntax: `EXEC sp_configure 'contained database authentication', 1; RECONFIGURE;
CREATE DATABASE база CONTAINMENT = PARTIAL
ALTER DATABASE база SET CONTAINMENT = PARTIAL

CREATE USER имя WITH PASSWORD = N'пароль'       -- внутри этой базы`,
    params: [
      ['PARTIAL', 'единственный вид: полной автономности нет'],
      ['вход', 'в строке подключения обязательно укажите базу: <code>Database=…</code>. Без неё сервер ищет логин и отвечает 18456'],
      ['перенос', 'копию восстановили на другом сервере — пользователи работают сразу']
    ],
    examples: [
      { h: 'База со своим пользователем', write: true, sql: `EXEC sp_configure 'contained database authentication', 1;
RECONFIGURE;
GO
CREATE DATABASE SiteOrders CONTAINMENT = PARTIAL;
GO
USE SiteOrders;
CREATE USER webapp WITH PASSWORD = N'Tulpan-7-Ozero';
SELECT name, authentication_type_desc FROM sys.database_principals WHERE name = N'webapp';` },
      { h: 'В обычной базе так нельзя', write: true, expectError: true, sql: `CREATE USER webapp WITH PASSWORD = N'Tulpan-7-Ozero';` }
    ],
    tips: ['Кто может создавать пользователей в такой базе, тот фактически пускает людей на сервер. Учтите это, раздавая <code>db_accessadmin</code>.'],
    see: ['create-user', 'orphaned-users', 'move-database', 'sp-configure'], lesson: 'm29l1', since: '2012', page: 'relational-databases/databases/contained-databases' });

  A({ id: 'security-checklist', order: 90, title: 'Безопасность: чек-лист сервера', aka: ['проверить безопасность сервера', 'аудит настроек', 'что закрыть в первую очередь', 'hardening'],
    short: 'Десять проверок, которые закрывают большинство дыр, — с запросами',
    body: '<p>Пройдите по списку сверху вниз. Проверки ниже собраны в один запрос, остальное — по ссылкам.</p>',
    params: [
      ['1. sa', 'отключён, пароль длинный'],
      ['2. sysadmin', 'в роли только те, кого можете назвать по имени'],
      ['3. Программы', 'у каждой свой логин, без <code>sysadmin</code> и <code>db_owner</code>'],
      ['4. Пароли', '<code>CHECK_POLICY = ON</code>, нет паролей, равных имени'],
      ['5. public и guest', 'ничего лишнего'],
      ['6. Опасные параметры', '<code>xp_cmdshell</code>, <code>Ole Automation Procedures</code>, <code>Ad Hoc Distributed Queries</code> выключены'],
      ['7. TRUSTWORTHY', 'выключен у всех баз, кроме msdb'],
      ['8. Копии', 'зашифрованы и лежат там, куда нет доступа с сервера на запись'],
      ['9. Обновления', 'сервер получает исправления'],
      ['10. Соединение', 'шифруется, порт не открыт в интернет']
    ],
    examples: [
      { h: 'Проверка одним запросом', write: true, setup: `EXEC sp_configure 'show advanced options', 1;
RECONFIGURE;
EXEC sp_configure 'xp_cmdshell', 1;
RECONFIGURE;
ALTER DATABASE Shop SET TRUSTWORTHY ON;
CREATE LOGIN oldapp WITH PASSWORD = N'oldapp', CHECK_POLICY = OFF;`, sql: `SELECT N'sa включён' AS Problem, name AS Item FROM sys.sql_logins WHERE sid = 0x01 AND is_disabled = 0
UNION ALL
SELECT N'политика паролей выключена', name FROM sys.sql_logins WHERE is_policy_checked = 0
UNION ALL
SELECT N'пароль совпадает с именем', name FROM sys.sql_logins WHERE PWDCOMPARE(name, password_hash) = 1
UNION ALL
SELECT N'включён опасный параметр', name FROM sys.configurations
WHERE name IN ('xp_cmdshell', 'Ole Automation Procedures', 'Ad Hoc Distributed Queries', 'clr enabled')
  AND CAST(value_in_use AS int) = 1
UNION ALL
SELECT N'TRUSTWORTHY включён', name FROM sys.databases WHERE is_trustworthy_on = 1 AND name <> N'msdb';`, note: 'Настройку, логин и параметр базы испортили нарочно — запрос нашёл все.' },
      { h: 'Права, данные всем', sql: `SELECT p.permission_name, p.state_desc, p.class_desc, OBJECT_NAME(p.major_id) AS OnWhat
FROM sys.database_permissions p
WHERE p.grantee_principal_id = DATABASE_PRINCIPAL_ID(N'public') AND p.major_id >= 0;` }
    ],
    tips: ['Повторяйте раз в квартал и после каждого ухода администратора.'],
    see: ['server-roles', 'authentication-modes', 'xp-cmdshell', 'server-audit', 'backup-encryption', 'check-permissions'], lesson: 'm29l4', page: SEC + 'sql-server-security-best-practices' });
})();
