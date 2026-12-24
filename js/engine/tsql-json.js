/* ============================================================
   Учебный движок T-SQL. Часть 5: JSON и XML, двоичные и особые типы,
   недостающие функции SQL Server
   ------------------------------------------------------------
   Файл дополняет движок через точки расширения (они объявлены в tsql-core.js):
     T.xkinds — виды типов: binary, xml, xmlnode, json, variant, dto (datetimeoffset)
     T.EXPR   — узлы выражений: методы XML, AT TIME ZONE, IS DISTINCT FROM, сдвиги
     T.TVF    — табличные функции: OPENJSON, STRING_SPLIT, REGEXP_…, nodes()
     T.XAGG   — агрегаты: APPROX_COUNT_DISTINCT, CHECKSUM_AGG, JSON_ARRAYAGG…
   Новый синтаксис добавлен обёртками вокруг методов T.Parser.prototype.
   Значения в строках таблиц:
     binary — строка, где каждый символ — один байт (код 0–255); xml, json — текст;
     variant — объект Variant { t: тип, v: значение }; dto — объект Dto { u: мс UTC, o: смещение в минутах };
     xmlnode — узел разобранного XML (столбец метода nodes()).
   ============================================================ */
(function (G) {
  'use strict';
  var T = G.TSQL, X = T._j, P = T.Parser.prototype;
  var err = T.err, TY = T.TY, K = T.xkinds, FN = T.FN, def = T.defFn, val = X.val, BOOL = X.BOOL;
  var strFn = T.argHelpers.strFn, numFn = T.argHelpers.numFn, intFn = T.argHelpers.intFn, dateFn = T.argHelpers.dateFn;
  var DAY = 86400000, D1900 = T.mkDate(1900, 1, 1), D0001 = T.mkDate(1, 1, 1);
  var NVMAX = TY.str(-1, true), VMAX = TY.str(-1, false);

  function copy(o, add) { var r = Object.create(null), k; for (k in o) r[k] = o[k]; for (k in add) r[k] = add[k]; return r; }
  function hint(e, text) { e.hintText = text; return e; }
  // Кэш разобранных значений: повторный разбор одного и того же текста — самая дорогая часть запросов к JSON и XML
  function memo(limit, make) {
    var m = new Map();
    return function (k, a) { var r = m.get(k); if (r === undefined) { r = make(k, a); if (m.size >= limit) m.clear(); m.set(k, r); } return r; };
  }
  function constStr(node, what) {
    while (node && node.type === 'paren') node = node.expr;
    if (node && node.type === 'lit' && typeof node.value === 'string') return node.value;
    throw what;
  }
  function badArg(t, i, name, line) { return err(8116, 'Тип данных аргумента ' + T.typeName(t) + ' недопустим для аргумента ' + i + ' функции ' + name + '.', line); }

  /* ================= Байты ================= */
  // Кодировка varchar — Windows-1251, как у сортировки Cyrillic_General_CI_AS; nvarchar — UTF-16 (младший байт первым)
  var CP = 'ЂЃ‚ѓ„…†‡€‰Љ‹ЊЌЋЏђ‘’“”•–—\u0098™љ›њќћџ\u00a0ЎўЈ¤Ґ¦§Ё©Є«¬\u00ad®Ї°±Ііґµ¶·ё№є»јЅѕї';
  function ch(n) { return String.fromCharCode(n); }
  function toCp(s) {
    var r = ''; s = T.toVarchar(s);
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i), p; r += c < 128 ? s[i] : c >= 0x410 && c <= 0x44F ? ch(c - 0x350) : (p = CP.indexOf(s[i])) >= 0 ? ch(128 + p) : '?'; }
    return r;
  }
  function fromCp(b) {
    var r = '';
    for (var i = 0; i < b.length; i++) { var c = b.charCodeAt(i); r += c < 128 ? b[i] : c >= 0xC0 ? ch(c + 0x350) : CP[c - 128]; }
    return r;
  }
  function toU16(s) { var r = ''; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); r += ch(c & 255) + ch(c >> 8); } return r; }
  function fromU16(b) { var r = ''; for (var i = 0; i < b.length; i += 2) r += ch(b.charCodeAt(i) + (i + 1 < b.length ? b.charCodeAt(i + 1) * 256 : 0)); return r; }
  function toU8(s) { return unescape(encodeURIComponent(s)); }
  function hex(b) { var r = ''; for (var i = 0; i < b.length; i++) { var c = b.charCodeAt(i); r += (c < 16 ? '0' : '') + c.toString(16); } return r.toUpperCase(); }
  function unhex(s) { var r = ''; if (s.length % 2) s = '0' + s; for (var i = 0; i < s.length; i += 2) r += ch(parseInt(s.substr(i, 2), 16)); return r; }
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function b64(b) {
    var r = '';
    for (var i = 0; i < b.length; i += 3) {
      var n = b.length - i, x = b.charCodeAt(i) << 16 | (n > 1 ? b.charCodeAt(i + 1) << 8 : 0) | (n > 2 ? b.charCodeAt(i + 2) : 0);
      r += B64[x >> 18] + B64[x >> 12 & 63] + (n > 1 ? B64[x >> 6 & 63] : '=') + (n > 2 ? B64[x & 63] : '=');
    }
    return r;
  }
  function unb64(s) {
    s = s.replace(/[\s=]/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (/[^A-Za-z0-9+\/]/.test(s) || s.length % 4 === 1) return null;
    var r = '', buf = 0, bits = 0;
    for (var i = 0; i < s.length; i++) { buf = (buf << 6 | B64.indexOf(s[i])) & 0xFFFFFF; bits += 6; if (bits >= 8) { bits -= 8; r += ch(buf >> bits & 255); } }
    return r;
  }
  function beBytes(n, size) {     // целое → байты, старший первым (дополнительный код)
    var r = '';
    if (size > 6) { var x = BigInt.asUintN(size * 8, BigInt(Math.trunc(n))).toString(16); while (x.length < size * 2) x = '0' + x; return unhex(x); }
    if (n < 0) n += Math.pow(2, size * 8);
    for (var i = 0; i < size; i++) { r = ch(n % 256) + r; n = Math.floor(n / 256); }
    return r;
  }
  function leBytes(n, size) { return beBytes(n, size).split('').reverse().join(''); }
  function beInt(b, signed) { var n = 0; for (var i = 0; i < b.length; i++) n = n * 256 + b.charCodeAt(i); return signed && b.length && b.charCodeAt(0) > 127 ? n - Math.pow(256, b.length) : n; }
  function leInt(b) { return beInt(b.split('').reverse().join('')); }
  var INTSIZE = { tinyint: 1, smallint: 2, int: 4, bigint: 8 };
  function timeTicks(ms, s) { return Math.round(ms * Math.pow(10, s - 3)); }
  // Значение SQL → байты, как их хранит CAST(… AS varbinary)
  function toBytes(v, t) {
    var p;
    switch (t.kind) {
      case 'binary': return v;
      case 'str': return t.n ? toU16(v) : toCp(v);
      case 'int': return beBytes(v, INTSIZE[t.sub || 'int']);
      case 'bit': return ch(v ? 1 : 0);
      case 'guid': p = v.replace(/-/g, ''); return unhex(p.slice(0, 8)).split('').reverse().join('') + unhex(p.slice(8, 12)).split('').reverse().join('') + unhex(p.slice(12, 16)).split('').reverse().join('') + unhex(p.slice(16));
      case 'decimal':
        if (t.nm === 'money') return beBytes(Math.round(v * 10000), 8);
        p = BigInt(T.display(Math.abs(v), t).replace('.', '')).toString(16); while (p.length < 8 || p.length % 8) p = '0' + p;
        return ch(t.p) + ch(t.s) + ch(0) + ch(v < 0 ? 0 : 1) + unhex(p).split('').reverse().join('');
      case 'float': { var dv = new DataView(new ArrayBuffer(8)), r = '', n = t.nm === 'real' ? 4 : 8; if (n === 4) dv.setFloat32(0, v); else dv.setFloat64(0, v); for (var i = 0; i < n; i++) r += ch(dv.getUint8(i)); return r; }
      case 'date': return leBytes(Math.round((v - D0001) / DAY), 3);
      case 'time': return ch(t.s) + leBytes(timeTicks(v - D1900, t.s), 5);
      case 'datetime':
        p = Math.floor((v - D1900) / DAY);
        if (t.sub === 'datetime2') return ch(t.s) + leBytes(timeTicks(v - D1900 - p * DAY, t.s), 5) + leBytes(p + Math.round((D1900 - D0001) / DAY), 3);
        if (t.sub === 'smalldatetime') return beBytes(p, 2) + beBytes(Math.round((v - D1900 - p * DAY) / 60000), 2);
        return beBytes(p, 4) + beBytes(Math.round((v - D1900 - p * DAY) * 0.3), 4);
      case 'variant': return toBytes(v.v, v.t);
      case 'xml': case 'json': return toU16(v);
      default: return toCp(T.display(v, t));
    }
  }

  /* ================= Новые виды типов ================= */
  T.PREC.binary = 0.5; T.PREC.json = 2.5; T.PREC.dto = 10; T.PREC.xml = 11; T.PREC.variant = 12; T.PREC.xmlnode = 13;
  TY.binary = function (len, fix) { return { kind: 'binary', len: len == null ? 30 : len, fix: !!fix }; };
  T.rowversion = function (n) { return beBytes(n, 8); };       // номер версии строки → значение столбца rowversion
  TY.rowversion = function () { return { kind: 'binary', len: 8, fix: true, nm: 'timestamp' }; };
  TY.xml = function () { return { kind: 'xml' }; };
  TY.json = function () { return { kind: 'json' }; };
  TY.variant = function () { return { kind: 'variant' }; };
  TY.datetime2 = function (s) { return { kind: 'datetime', sub: 'datetime2', s: s == null ? 7 : s }; };
  TY.dto = function (s) { return { kind: 'dto', s: s == null ? 7 : s }; };

  function Variant(t, v) { this.t = t; this.v = v; }
  Variant.prototype.toString = function () { return T.isNum(this.t) ? String(Number(this.v)) : T.lowerKey(T.display(this.v, this.t)); };
  Variant.prototype.valueOf = function () { return T.isNum(this.t) || T.isDateT(this.t) ? Number(this.v) : this.toString(); };
  function Dto(u, o) { this.u = u; this.o = o; }
  Dto.prototype.valueOf = function () { return this.u; };
  Dto.prototype.toString = function () { return 'dto' + this.u; };
  T.Variant = Variant; T.Dto = Dto;

  function offStr(o) { var a = Math.abs(o); return (o < 0 ? '-' : '+') + T.p2(Math.floor(a / 60)) + ':' + T.p2(a % 60); }
  var MAXDT = Date.UTC(9999, 11, 31, 23, 59, 59, 999);
  T.fmtDT = function (v, t) {
    var s = T.fmtDateTime(v);
    if (t.sub === 'smalldatetime' || t.s === 0) return s.slice(0, 19);
    if (v === MAXDT) return s.slice(0, 20) + '9999999'.slice(0, t.s);     // конец времён: доли секунды здесь хранятся до миллисекунд, а у сервера их семь знаков
    return s.slice(0, 20) + (s.slice(20) + '0000').slice(0, t.s);
  };
  function noCompareErr(num, text) { return function (line) { return err(num, text, line); }; }
  K.binary = {
    name: function (t) { return t.nm || (t.fix ? 'binary' : 'varbinary'); },
    full: function (t) { return t.nm ? t.nm : (t.fix ? 'binary(' : 'varbinary(') + (t.len < 0 ? 'max' : t.len) + ')'; },
    display: function (v) { return '0x' + hex(v); },
    join: function (a, b) { return TY.binary(a.len < 0 || b.len < 0 ? -1 : Math.max(a.len, b.len), a.fix && b.fix && a.len === b.len); },
    cmpFn: function (f) { return function (ctx) { var v = f(ctx); return v === null ? null : v.replace(/\0+$/, ''); }; },       // нули в конце на сравнение не влияют
    bytes: function (t) { return t.nm === 'image' ? 16 : t.len; }, charLen: function (t) { return t.nm === 'timestamp' ? null : t.nm === 'image' ? 2147483647 : t.len; }
  };
  K.xml = {
    name: function () { return 'xml'; }, display: String, bytes: function () { return -1; }, charLen: function () { return -1; },
    noCompare: function (line, list) {
      var o = (list || []).filter(function (a) { return a.type.kind !== 'xml' && a.type.kind !== 'null'; })[0];
      return o ? err(402, 'Типы данных xml и ' + T.typeName(o.type) + ' несовместимы в операторе equal to.', line) : err(305, 'Тип данных xml нельзя сравнивать или сортировать, кроме как с помощью оператора IS NULL.', line);
    }
  };
  K.xmlnode = {
    name: function () { return 'xml'; }, display: function (v) { return xser(v); }, bytes: function () { return -1; },
    noCompare: noCompareErr(493, 'Столбец, возвращённый методом nodes(), нельзя использовать напрямую. Его можно использовать только с одним из четырёх методов типа данных xml: exist(), nodes(), query(), value() — или в проверках IS NULL и IS NOT NULL.')
  };
  K.json = {
    name: function () { return 'json'; }, display: String, bytes: function () { return -1; },
    noCompare: noCompareErr(13636, 'Тип данных JSON нельзя сравнивать или сортировать, кроме как с помощью оператора IS NULL.')
  };
  K.variant = { name: function () { return 'sql_variant'; }, display: function (v) { return T.display(v.v, v.t); }, bytes: function () { return 8016; } };
  K.dto = {
    name: function () { return 'datetimeoffset'; }, full: function (t) { return 'datetimeoffset(' + t.s + ')'; },
    display: function (v, t) { return T.fmtDT(v.u + v.o * 60000, t) + ' ' + offStr(v.o); },
    join: function (a, b) { return a.s >= b.s ? a : b; }, bytes: function (t) { return t.s < 3 ? 8 : t.s < 5 ? 9 : 10; }
  };

  /* ---------- преобразования ---------- */
  function convert(v, from, to, opts) { return T.convert(v, from, to, opts); }
  function no529(from, to) { return err(529, 'Явное преобразование из типа данных ' + T.typeName(from) + ' в ' + T.typeName(to) + ' не разрешено.'); }
  function bad241() { return err(241, 'Ошибка преобразования даты или времени из символьной строки.'); }
  // Строка → datetime2 / datetimeoffset: в конце может стоять смещение (Z, +06:00)
  function parseDto(s, opts) {
    var m = /^(.*?\d)\s*(?:([Zz])|([+-])(\d{1,2}):(\d{2}))$/.exec(String(s).trim()), o = 0;
    if (m && /:\d/.test(m[1])) { if (m[3]) o = (m[3] === '-' ? -1 : 1) * (+m[4] * 60 + +m[5]); s = m[1]; if (Math.abs(o) > 840) throw bad241(); } else m = null;
    try { return { local: T.parseDateStr(s, 'datetime2', opts && opts.settings, opts && opts.style), o: o, has: !!m }; }
    catch (e) { throw e.number === 242 ? bad241() : e; }
  }
  function roundMs(v, s) { var q = s < 3 ? Math.pow(10, 3 - s) : 1; return Math.min(MAXDT, Math.round(v / q) * q); }
  // … → datetime2(n) и smalldatetime
  T.convertDT = function (v, from, to, opts) {
    var r, dt2 = to.sub === 'datetime2';
    if (from.kind === 'str') { r = dt2 ? parseDto(v, opts).local : T.parseDateStr(v, 'datetime', opts.settings, opts.style); }
    else if (dt2 && T.isNum(from)) throw no529(from, to);
    else r = from.kind === 'datetime' || from.kind === 'date' ? v : convert(v, from, TY.datetime(), opts);
    if (dt2) return roundMs(r, to.s);
    r = Math.round(r / 60000) * 60000;
    if (r < D1900 || r > T.mkDate(2079, 6, 6, 23, 59)) throw err(242, 'Преобразование типа данных ' + T.typeName(from) + ' в тип данных smalldatetime привело к выходу значения за пределы диапазона.');
    return r;
  };
  T.dt2str = function (v, from, style) {
    var iso = T.fmtDT(v, from);
    if (style == null || style === 121 || style === 21 || style === 25) return iso;
    if (style === 126 || style === 127) return iso.replace(' ', 'T').replace(/\.0*$/, '');
    return T.dateToStyle(v, 'datetime', style);
  };
  function pad(s, n, c, left) { while (s.length < n) s = left ? c + s : s + c; return s; }
  function badBin(from, to) { return hint(err(8114, 'Ошибка при преобразовании типа данных ' + T.typeName(from) + ' к ' + T.typeName(to) + '.'), from.kind === 'str' ? 'Стиль 1 ждёт текст вида 0x4A6F, стиль 2 — то же без 0x: только цифры и буквы A–F, их число чётное. Без стиля в байты превращаются сами символы.' : 'Эти байты не похожи на значение такого типа.'); }
  T.convertX = function (v, from, to, opts) {
    var f = from.kind, t = to.kind, s;
    if (f === t && (f === 'xml' || f === 'json')) return v;
    if (t === 'variant') { if (f === 'xml' || f === 'json') throw no529(from, to); return f === 'variant' ? v : new Variant(from.kind === 'str' && from.len < 0 ? TY.str(from.n ? 4000 : 8000, from.n) : from, v); }
    if (f === 'variant') return convert(v.v, v.t, to, opts);
    if (f === 'xmlnode') throw K.xmlnode.noCompare();
    if (t === 'binary') {
      if (f === 'str' && (opts.style === 1 || opts.style === 2)) {
        s = v.trim(); if (opts.style === 1) { if (!/^0x/i.test(s)) throw badBin(from, to); s = s.slice(2); }
        if (s.length % 2 || /[^0-9a-f]/i.test(s)) throw badBin(from, to);
        s = unhex(s);
      } else if (f === 'str' && opts.style) throw err(9809, 'Стиль ' + opts.style + ' не поддерживается для преобразований из ' + T.typeName(from) + ' в ' + T.typeName(to) + '.');
      else s = toBytes(v, from);
      if (to.len >= 0 && s.length > to.len) s = f === 'int' || f === 'bit' ? s.slice(-to.len) : s.slice(0, to.len);
      return to.fix ? pad(s, to.len, '\0', f === 'int' || f === 'bit' || f === 'decimal') : s;
    }
    if (f === 'binary') switch (t) {
      case 'str':
        if (opts.style === 1 || opts.style === 2) s = (opts.style === 1 ? '0x' : '') + hex(v); else s = to.n ? fromU16(v) : fromCp(v);
        return to.len >= 0 ? s.slice(0, to.len) : s;
      case 'int': s = INTSIZE[to.sub || 'int']; return beInt(pad(v.slice(-s), s, '\0', true), to.sub !== 'tinyint');
      case 'bit': return /[^\0]/.test(v) ? 1 : 0;
      case 'guid': if (v.length < 16) throw err(8169, 'Ошибка преобразования двоичной строки в uniqueidentifier.'); s = hex(v.slice(0, 4).split('').reverse().join('') + v.slice(4, 6).split('').reverse().join('') + v.slice(6, 8).split('').reverse().join('') + v.slice(8, 16)); return s.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
      case 'decimal': if (v.length < 8 || v.charCodeAt(0) > 38) throw badBin(from, to); s = leInt(v.slice(4)) / Math.pow(10, v.charCodeAt(1)); return convert(v.charCodeAt(3) ? s : -s, TY.dec(38, v.charCodeAt(1)), to, opts);
      case 'date': return D0001 + leInt(v.slice(0, 3)) * DAY;
      case 'datetime': if (to.sub) throw badBin(from, to); s = pad(v.slice(-8), 8, '\0', true); return D1900 + beInt(s.slice(0, 4), true) * DAY + Math.round(beInt(s.slice(4)) / 0.3);
      case 'xml': return xcanon(v.slice(0, 2) === '\xFF\xFE' ? fromU16(v.slice(2)) : decodeURIComponent(escape(v)), opts.style, false);
      default: throw no529(from, to);
    }
    if (t === 'xml') { if (f !== 'str') throw no529(from, to); if (opts.style != null && !/^[0-3]$/.test(opts.style)) throw err(6358, opts.style + ' не является допустимым номером стиля при преобразовании в XML.'); return xcanon(v, opts.style, from.n); }
    if (t === 'json') { if (f !== 'str') throw no529(from, to); return jcompact(v, jparse(v, true)); }
    if (f === 'xml' || f === 'json') {
      if (t !== 'str') throw no529(from, to);
      if (to.len >= 0 && v.length > to.len) throw f === 'xml' ? err(6354, 'Размер целевой строки недостаточен для представления экземпляра XML.') : err(13639, 'Размер целевой строки недостаточен для представления экземпляра JSON.');
      return v;
    }
    // datetimeoffset
    if (t === 'dto') {
      if (f === 'dto') return new Dto(roundMs(v.u, to.s), v.o);
      if (f === 'str') { s = parseDto(v, opts); return new Dto(roundMs(s.local - s.o * 60000, to.s), s.o); }
      if (T.isDateT(from)) return new Dto(roundMs(v, to.s), 0);
      throw no529(from, to);
    }
    if (f === 'dto') {
      var loc = v.u + v.o * 60000;
      if (t === 'str') { s = opts.style == null || opts.style === 121 ? K.dto.display(v, from) : opts.style === 126 ? T.fmtDT(loc, from).replace(' ', 'T').replace(/\.0*$/, '') + offStr(v.o) : opts.style === 127 ? T.fmtDT(v.u, from).replace(' ', 'T').replace(/\.0*$/, '') + 'Z' : T.dateToStyle(loc, 'datetime', opts.style); return to.len >= 0 ? s.slice(0, to.len) : s; }
      if (T.isDateT(to)) return convert(opts.style === 1 ? v.u : loc, TY.datetime2(from.s), to, opts);
      throw no529(from, to);
    }
    throw no529(from, to);
  };
  function no257(from, to) {
    return hint(err(257, 'Неявное преобразование из типа данных ' + T.typeName(from) + ' в ' + T.typeName(to) + ' не допускается. Чтобы выполнить этот запрос, используйте функцию CONVERT.'),
      'SQL Server не превращает ' + T.typeName(from) + ' в ' + T.typeName(to) + ' сам. Напишите преобразование явно: CAST(значение AS ' + T.typeFull(to) + ').');
  }
  T.implicitX = function (from, to) {
    var f = from.kind, t = to.kind;
    if (f === 'xmlnode' || t === 'xmlnode') throw K.xmlnode.noCompare();
    if (t === 'variant') return f !== 'xml' && f !== 'json';
    if (f === 'variant') throw no257(from, to);
    if (t === 'xml') return f === 'str' || f === 'binary';
    if (f === 'xml') { if (t === 'str' || t === 'binary') throw no257(from, to); return false; }
    if (t === 'json' || f === 'json') return f === 'str' || t === 'str';
    if (t === 'binary') { if (f === 'str' || f === 'date' || f === 'time' || f === 'dto' || from.sub === 'datetime2') throw no257(from, to); return true; }
    if (f === 'binary') return t !== 'float' && t !== 'dto' && t !== 'date' && t !== 'time' && !to.sub;
    return f === 'str' || t === 'str' || T.isDateT(from) || T.isDateT(to);      // datetimeoffset
  };
  // Операторы + - * / … для новых типов и денег; null — обычные правила
  T.arithX = function (n, C, L, R, lt, rt) {
    var op = n.op, lk = lt.kind, rk = rt.kind, xk = K[lk] ? lt : K[rk] ? rt : null, lf = L.fn, rf = R.fn;
    function clash(num) { return num === 206 ? err(206, 'Конфликт типов операндов: ' + T.typeName(lt) + ' несовместим с ' + T.typeName(rt), n.line) : err(402, 'Типы данных ' + T.typeName(lt) + ' и ' + T.typeName(rt) + ' несовместимы в операторе ' + ({ '+': 'add', '-': 'subtract', '*': 'multiply', '/': 'divide', '%': 'modulo' }[op] || op) + '.', n.line); }
    if (lk === 'binary' && rk === 'binary') {
      if (op !== '+') throw err(8117, 'Тип данных операнда ' + T.typeName(lt) + ' недопустим для оператора ' + op + '.', n.line);
      return { type: TY.binary(lt.len < 0 || rt.len < 0 ? -1 : Math.min(8000, lt.len + rt.len)), fn: function (ctx) { var a = lf(ctx), b = rf(ctx); return a === null || b === null ? null : a + b; } };
    }
    if (lk === 'binary' || rk === 'binary') {
      var other = lk === 'binary' ? rt : lt;
      if (other.kind !== 'int' && other.kind !== 'bit') throw clash(402);
      return X.val({ type: 'bin', op: op, line: n.line, left: lk === 'binary' ? { type: 'cast', expr: n.left, dtype: other.kind === 'bit' ? TY.int() : other } : n.left, right: rk === 'binary' ? { type: 'cast', expr: n.right, dtype: other.kind === 'bit' ? TY.int() : other } : n.right }, C);
    }
    if (xk) {
      if (xk.kind === 'variant') throw no257(xk, lk === 'variant' ? rt : lt);
      if (xk.kind === 'dto') throw clash(206);
      throw err(K[lk] && K[rk] ? 8117 : 402, K[lk] && K[rk] ? 'Тип данных операнда ' + T.typeName(xk) + ' недопустим для оператора ' + op + '.' : clash(402).message, n.line);
    }
    if (lt.sub === 'datetime2' || rt.sub === 'datetime2') {
      var o = lt.sub === 'datetime2' ? rt : lt;
      throw hint(o.sub === 'datetime2' ? err(8117, 'Тип данных операнда datetime2 недопустим для оператора ' + (op === '+' ? 'add' : 'subtract') + '.', n.line) : T.isNum(o) ? clash(206) : clash(402), 'К типу datetime2 нельзя прибавить число знаком +. Сдвиг считает DATEADD(day, 1, d), разницу — DATEDIFF.');
    }
    // деньги: результат остаётся money с четырьмя знаками
    var lm = lt.nm === 'money' || lt.nm === 'smallmoney', rm = rt.nm === 'money' || rt.nm === 'smallmoney';
    if ((lm && (rm || rk === 'int' || rk === 'bit')) || (rm && (lk === 'int' || lk === 'bit'))) {
      var mt = copy(TY.dec(19, 4), { nm: 'money' });
      return {
        type: mt, fn: function (ctx) {
          var a = lf(ctx), b = rf(ctx); if (a === null || b === null) return null;
          if ((op === '/' || op === '%') && b === 0 && T.softMath(C.session, 'Обнаружено деление на ноль.')) return null;
          if ((op === '/' || op === '%') && b === 0) throw err(8134, 'Обнаружена ошибка: деление на ноль.', n.line);
          var r = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : op === '/' ? a / b : a % b;
          return op === '/' ? T.truncTo(r, 4) : T.roundHalfAway(r, 4);
        }
      };
    }
    return null;
  };
  // Проверка столбцов SELECT: что нельзя вывести, сортировать, группировать
  T.checkCols = function (items, orderSpecs, core, keys) {
    items.forEach(function (it) { if (it.type.kind === 'xmlnode') throw err(493, 'Столбец "' + (it.name || '') + '", возвращённый методом nodes(), нельзя использовать напрямую. Его можно использовать только с одним из четырёх методов типа данных xml: exist(), nodes(), query(), value() — или в проверках IS NULL и IS NOT NULL.', core.line); });
    if (core.distinct) items.forEach(function (it) { if (K[it.type.kind] && K[it.type.kind].noCompare) throw err(421, 'Тип данных ' + T.typeName(it.type) + ' нельзя выбрать с ключевым словом DISTINCT, так как его значения нельзя сравнивать.', core.line); });
    (orderSpecs || []).forEach(function (s) { if (K[s.kind] && K[s.kind].noCompare) throw K[s.kind].noCompare(core.line); });
    keys.forEach(function (k) { if (K[k.type.kind] && K[k.type.kind].noCompare) throw err(249, 'Тип "' + T.typeName(k.type) + '" не поддерживает сравнение. Его нельзя использовать в предложении GROUP BY.', core.line); });
  };

  /* ================= Разбор: типы и новый синтаксис ================= */
  // Обернуть метод анализатора: свой разбор первым, иначе — прежний
  function wrap(name, fn) { var base = P[name]; P[name] = function (a, b) { return fn.call(this, base, a, b); }; }
  function notHere(what, more) { return function (n) { return hint(err(50000, what + ' есть в SQL Server, но в учебном движке не поддерживается.', n && n.line), more || 'Учебный движок работает прямо в браузере и повторяет не все возможности сервера.'); }; }
  function sysId(t) { return t.type === 'id' ? t.value.toUpperCase() : t.type === 'kw' ? t.value : ''; }

  P.typeArgs = function () {
    var a = [];
    if (this.acceptOp('(')) {
      do { var t = this.next(); if (t.type === 'num') a.push(t.value); else if (sysId(t) === 'MAX') a.push(-1); else throw this.fail(t); } while (this.acceptOp(','));
      this.expectOp(')');
    }
    return a;
  };
  function fracScale(a, name, line) {
    if (a.length && !(a[0] >= 0 && a[0] <= 7)) throw err(1002, 'Строка ' + line + ': указан недопустимый масштаб ' + a[0] + '. У ' + name + ' после секунды может быть от 0 до 7 знаков.', line);
    return a.length ? a[0] : 7;
  }
  var NAMED = { MONEY: 'money', SMALLMONEY: 'smallmoney', REAL: 'real', CHAR: 'char', NCHAR: 'nchar', TEXT: 'text', NTEXT: 'ntext' };
  wrap('parseDataType', function (base, isDeclare) {
    var t = this.peek(), name = sysId(t), a, r;
    if (name === 'SYS' && this.isOp('.', 1)) { this.i += 2; t = this.peek(); name = sysId(t); }
    switch (name) {
      case 'BINARY': case 'VARBINARY':
        this.i++; a = this.typeArgs();
        if (a.length && (a[0] < -1 || a[0] === 0 || a[0] > 8000 || (a[0] < 0 && name === 'BINARY'))) throw err(131, 'Размер (' + a[0] + '), заданный для типа "' + name.toLowerCase() + '", превышает максимально допустимый для любых типов данных (8000).', t.line);
        return TY.binary(a.length ? a[0] : isDeclare ? 1 : 30, name === 'BINARY');
      case 'IMAGE': this.i++; return copy(TY.binary(-1), { nm: 'image' });
      case 'ROWVERSION': case 'TIMESTAMP': this.i++; return TY.rowversion();
      case 'XML': this.i++; if (this.isOp('(')) throw notHere('Типизированный XML — xml(коллекция схем) —', 'Объявите столбец или переменную просто типом XML.')(t); return TY.xml();
      case 'JSON': this.i++; return TY.json();
      case 'SQL_VARIANT': this.i++; return TY.variant();
      case 'SYSNAME': this.i++; return TY.str(128, true);
      case 'DATETIME2': this.i++; return TY.datetime2(fracScale(this.typeArgs(), name, t.line));
      case 'DATETIMEOFFSET': this.i++; return TY.dto(fracScale(this.typeArgs(), name, t.line));
      case 'SMALLDATETIME': this.i++; return { kind: 'datetime', sub: 'smalldatetime' };
      case 'DOUBLE': if (sysId(this.peek(1)) === 'PRECISION') { this.i += 2; return TY.float(); } break;
      case 'HIERARCHYID': case 'GEOGRAPHY': case 'GEOMETRY': case 'VECTOR': throw notHere('Тип ' + name, 'Для дерева подойдёт столбец со ссылкой на родителя и рекурсивный CTE, для координат — два столбца DECIMAL(9,6).')(t);
    }
    r = base.call(this, isDeclare);
    if (t.type === 'id' && NAMED[name]) { r.nm = NAMED[name]; if (r.nm === 'text' || r.nm === 'ntext') r.len = -1; }
    return r;
  });

  var NILADIC = { CURRENT_DATE: 1, CURRENT_USER: 1, SESSION_USER: 1, SYSTEM_USER: 1, USER: 1 };
  wrap('parsePrimary', function (base) {
    var t = this.peek();
    if (t.type === 'bin') { this.i++; var b = unhex(t.value); return { type: 'lit', value: b, ltype: TY.binary(Math.max(1, b.length)), line: t.line }; }
    if (t.type === 'kw' && NILADIC[t.value] && FN[t.value]) { this.i++; return { type: 'func', name: t.value, args: [], line: t.line }; }
    // столбец.value(…), t.c.query(…): метод XML, а не функция схемы (dbo.value(…) остаётся функцией)
    if (t.type === 'id' && this.isOp('.', 1)) {
      for (var k = 0, parts = []; this.peek(k).type === 'id' && this.isOp('.', k + 1); k += 2) parts.push(this.peek(k).value);
      if (this.peek(k).type === 'id' && XMETHODS[this.peek(k).value] && this.isOp('(', k + 1) && !(k === 2 && /^dbo$/i.test(t.value))) { this.i += k + 1; return this.xmlMethod({ type: 'col', parts: parts, line: t.line }, this.peek(-1).value, t.line); }
    }
    return base.call(this);
  });

  // После выражения: методы XML (.value(), .query()…) и AT TIME ZONE
  var XMETHODS = copy({ value: 2, query: 1, exist: 1, nodes: 1, modify: 1 });
  P.xmlMethod = function (target, name, line) {
    this.expectOp('(');
    var args = [];
    if (!this.isOp(')')) do { args.push(this.parseExpr()); } while (this.acceptOp(','));
    this.expectOp(')');
    var m = { type: 'xmlm', target: target, method: name, args: args, ns: this.xmlns || null, line: line, cols: [] }, q = args[0] && args[0].value;
    // sql:column("t.c") внутри строки — тоже обращение к столбцу: движок должен знать о нём
    if (typeof q === 'string') q.replace(/sql:column\s*\(\s*["']([^"']+)["']\s*\)/g, function (_, c) { m.cols.push({ type: 'col', parts: c.split('.').map(function (x) { return x.replace(/^\[|\]$/g, ''); }), line: line }); });
    return m;
  };
  wrap('parsePostfix', function (base) {
    var e = base.call(this), t;
    while (true) {
      t = this.peek();
      if (this.isOp('.') && this.peek(1).type === 'id' && XMETHODS[this.peek(1).value] && this.isOp('(', 2)) { this.i++; e = this.xmlMethod(e, this.next().value, t.line); }
      else if (this.isWord('AT') && this.isWord('TIME', 1) && this.isWord('ZONE', 2)) { this.i += 3; e = { type: 'attz', expr: e, zone: base.call(this), line: t.line }; }
      else return e;
    }
  });
  // Сдвиг битов: a << 2, a >> 1 (SQL Server 2022)
  wrap('parseAdd', function (base) {
    var e = base.call(this), t, c;
    while ((t = this.peek()).type === 'op' && (t.value === '<' || t.value === '>') && (c = this.peek(1)).type === 'op' && c.value === t.value && c.pos === t.pos + 1) {
      this.i += 2;
      e = { type: 'func', name: t.value === '<' ? 'LEFT_SHIFT' : 'RIGHT_SHIFT', args: [e, base.call(this)], line: t.line };
    }
    return e;
  });

  P.nullClause = function (dflt) {     // NULL ON NULL | ABSENT ON NULL
    var absent = this.isWord('ABSENT');
    if ((absent || this.isKw('NULL')) && this.isKw('ON', 1) && this.isKw('NULL', 2)) { this.i += 3; return absent ? 'absent' : 'null'; }
    return dflt;
  };
  P.returning = function () { if (this.acceptWord('RETURNING')) return this.parseDataType(false); return null; };
  wrap('parseFunc', function (base) {
    var t = this.peek(), name = T.intern(sysId(t)), f = { type: 'func', name: name, args: [], line: t.line }, w, x;
    var self = this;
    function open() { self.i++; self.expectOp('('); }
    switch (name) {
      case 'TRIM':
        open(); w = sysId(this.peek());
        if (/^(LEADING|TRAILING|BOTH)$/.test(w) && !this.isOp(')', 1) && !this.isOp('.', 1) && !this.isOp('(', 1)) { this.i++; f.side = w; }
        f.args.push(this.parseExpr());
        if (this.acceptKw('FROM')) f.args.push(this.parseExpr()); else if (f.side) throw this.fail();
        this.expectOp(')'); return f;
      case 'PARSE': case 'TRY_PARSE':
        open(); f.args.push(this.parseExpr()); this.expectKw('AS'); f.dtype = this.parseDataType(false);
        if (this.acceptWord('USING')) f.args.push(this.parseExpr());
        this.expectOp(')'); return f;
      case 'ISJSON':
        open(); f.args.push(this.parseExpr());
        if (this.acceptOp(',')) { x = this.next(); f.want = sysId(x); if (!/^(VALUE|ARRAY|OBJECT|SCALAR)$/.test(f.want)) throw err(1023, 'Недопустимый параметр 2, указанный для isjson.', x.line); }
        this.expectOp(')'); return f;
      case 'JSON_VALUE': case 'JSON_QUERY':
        open(); do { f.args.push(this.parseExpr()); } while (this.acceptOp(','));
        if (name === 'JSON_VALUE') f.dtype = this.returning();
        else if (this.isKw('WITH') && this.isWord('ARRAY', 1) && this.isWord('WRAPPER', 2)) { this.i += 3; f.wrapper = true; }
        this.expectOp(')'); return f;
      case 'JSON_ARRAY': case 'JSON_OBJECT': case 'JSON_ARRAYAGG': case 'JSON_OBJECTAGG': {
        open(); var obj = /OBJECT/.test(name), agg = /AGG$/.test(name);
        if (!this.isOp(')') && !(this.isKw('NULL') && this.isKw('ON', 1)) && !this.isWord('ABSENT')) do {
          f.args.push(this.parseExpr());
          if (obj) { if (!this.acceptOp(':')) throw hint(this.fail(), 'Ключ и значение разделяют двоеточием: JSON_OBJECT(\'name\': LastName, \'id\': ClientID).'); f.args.push(this.parseExpr()); }
        } while (this.acceptOp(','));
        if (agg && !obj && this.isKw('ORDER')) { this.i++; this.expectKw('BY'); f.withinGroup = this.parseOrderList(); }
        f.nulls = this.nullClause(obj ? 'null' : 'absent'); f.returning = this.returning();
        this.expectOp(')'); return f;
      }
    }
    f = base.call(this);
    // FIRST_VALUE(x) IGNORE NULLS OVER (…)
    if ((this.isWord('IGNORE') || this.isWord('RESPECT')) && this.isWord('NULLS', 1)) {
      if (!/^(FIRST_VALUE|LAST_VALUE|LAG|LEAD)$/.test(f.name)) throw this.fail();
      f.ignoreNulls = sysId(this.next()) === 'IGNORE'; this.i++;
      this.expectKw('OVER'); f.over = this.parseOver();
    }
    return f;
  });

  // Прочитать кусок текста так, будто на месте i стоит другое слово. Потом слово возвращается: инструкцию могут разбирать дважды
  P.withToken = function (i, tok, read) {
    var was = this.toks[i]; this.toks[i] = tok;
    try { return read.call(this); } finally { this.toks[i] = was; }
  };

  /* ---------- именованные окна: OVER w, OVER (w …), WINDOW w AS (…) ---------- */
  wrap('parseOver', function (base) {
    var t = this.peek(), w, refs = this.winRefs || (this.winRefs = []);
    if (t.type === 'id') { this.i++; w = { partition: null, order: null, frame: null, ref: t.value, line: t.line }; refs.push(w); return w; }
    var n = this.peek(1);
    if (this.isOp('(') && n.type === 'id' && !/^(PARTITION|ROWS|RANGE|GROUPS)$/i.test(n.value)) {
      w = this.withToken(++this.i, t, function () { return base.call(this); });       // имя базового окна снято, дальше — обычный OVER (…)
      w.ref = n.value; w.line = n.line; refs.push(w); return w;
    }
    return base.call(this);
  });
  function resolveWins(refs, wins) {
    function apply(w, seen) {
      if (!w.ref) return w;
      var l = w.ref.toLowerCase(), d = wins && wins[l];
      if (!d) throw hint(err(5362, 'Окно "' + w.ref + '" не определено.', w.line), 'Именованное окно описывают в конце запроса, после HAVING и перед ORDER BY: WINDOW ' + w.ref + ' AS (PARTITION BY … ORDER BY …).');
      if (seen[l]) throw err(5365, 'Циклические ссылки в предложении WINDOW не допускаются.', w.line);
      seen[l] = 1; apply(d, seen);
      w.ref = null;
      ['partition', 'order', 'frame'].forEach(function (k) {
        if (d[k] && w[k]) throw w.isDef ? err(5367, 'Описание окна, заданное в одном окне, нельзя переопределить в другом.', w.line) : err(4123, 'Элемент окна в предложении OVER не может быть одновременно указан в предложении WINDOW.', w.line);
        if (!w[k]) w[k] = d[k];
      });
      return w;
    }
    refs.forEach(function (w) { apply(w, {}); });
  }
  wrap('parseCore', function (base) {
    var outer = this.winRefs; this.winRefs = [];
    var c = base.call(this), wins = null;
    if (this.isWord('WINDOW')) {
      this.i++; wins = {};
      do {
        var nm = this.ident(), l = nm.value.toLowerCase();
        if (wins[l]) throw err(16211, 'Имя окна в предложении WINDOW не может повторяться.', nm.line);
        this.expectKw('AS'); if (!this.isOp('(')) throw this.fail();
        wins[l] = this.parseOver(); wins[l].line = nm.line; wins[l].isDef = true;
      } while (this.acceptOp(','));
    }
    resolveWins(this.winRefs, wins); this.winRefs = outer;
    c.windows = wins;
    return c;
  });
  wrap('parseAlias', function (base) { return this.isWord('WINDOW') && this.peek(1).type === 'id' && this.isKw('AS', 2) ? null : base.call(this); });

  /* ---------- запрос целиком: WITH XMLNAMESPACES, FOR JSON, FOR XML ---------- */
  // XMLNAMESPACES ('адрес' AS p, DEFAULT 'адрес'): пространства имён видны всей инструкции (this.xmlns)
  function readNs(p) {
    var ns = copy(p.xmlns || {}); p.i += 2; p.expectOp('(');
    do {
      var d = p.acceptKw('DEFAULT'), u = p.next(); if (u.type !== 'str') throw p.fail(u);
      if (d) ns[''] = u.value; else { p.expectKw('AS'); ns[p.ident().value] = u.value; }
    } while (p.acceptOp(','));
    p.expectOp(')'); p.xmlns = ns;
  }
  // После XMLNAMESPACES через запятую могут идти обычные CTE: запятая читается как WITH
  function afterNs(p, read) { var t = p.peek(); return p.isOp(',') ? p.withToken(p.i, { type: 'kw', value: 'WITH', line: t.line, pos: t.pos }, read) : null; }
  wrap('parseQuery', function (base, top) {
    var outerNs = this.xmlns, outerRefs = this.winRefs, q = null, read = function () { return base.call(this, top); };
    this.winRefs = [];
    if (this.isKw('WITH') && this.isWord('XMLNAMESPACES', 1)) { readNs(this); q = afterNs(this, read); }
    if (!q) q = read.call(this);
    resolveWins(this.winRefs, q.body.type === 'core' ? q.body.windows : null); this.winRefs = outerRefs;
    if (this.isKw('FOR') && (this.isWord('JSON', 1) || this.isWord('XML', 1))) { var f = this.parseForClause(); q[f.json ? 'forJson' : 'forXml'] = f; }
    else if (this.isKw('FOR') && this.isKw('BROWSE', 1)) this.i += 2;
    this.xmlns = outerNs;
    return q;
  });
  // WITH XMLNAMESPACES перед INSERT, UPDATE, DELETE (tsql-script.js читает WITH сам)
  if (P.parseWith) wrap('parseWith', function (base) {
    if (!this.isWord('XMLNAMESPACES', 1)) return base.call(this);
    readNs(this); return afterNs(this, function () { return base.call(this); }) || [];
  });
  wrap('parseStatement', function (base, first) { var ns = this.xmlns; try { return base.call(this, first); } finally { this.xmlns = ns; } });
  P.parseForClause = function () {
    var t = this.next(), f = { json: this.isWord('JSON'), line: t.line, ns: this.xmlns || null }, w, o, self = this;
    this.i++;
    function nameArg(dflt) { if (!self.acceptOp('(')) return dflt; var s = self.next(); if (s.type !== 'str') throw self.fail(s); self.expectOp(')'); return s.value; }
    o = this.next(); f.mode = sysId(o);
    if (f.json ? !/^(PATH|AUTO)$/.test(f.mode) : !/^(PATH|AUTO|RAW|EXPLICIT)$/.test(f.mode)) throw hint(this.fail(o), f.json ? 'У FOR JSON два режима: FOR JSON PATH и FOR JSON AUTO.' : 'У FOR XML режимы RAW, AUTO, PATH и EXPLICIT.');
    if (f.mode === 'EXPLICIT') throw notHere('Режим FOR XML EXPLICIT', 'Любую структуру, которую строит EXPLICIT, можно получить через FOR XML PATH: вложенность задают имена столбцов вида \'Клиент/@id\'.')(o);
    if (!f.json && f.mode !== 'AUTO') f.row = nameArg('row');
    while (this.acceptOp(',')) {
      o = this.next(); w = sysId(o);
      if (w === 'ROOT') f.root = nameArg('root');
      else if (f.json && w === 'INCLUDE_NULL_VALUES') f.nulls = true;
      else if (f.json && w === 'WITHOUT_ARRAY_WRAPPER') f.bare = true;
      else if (!f.json && w === 'TYPE') f.type = true;
      else if (!f.json && w === 'ELEMENTS') { f.elements = true; if (this.acceptWord('XSINIL')) f.nulls = true; else this.acceptWord('ABSENT'); }
      else if (!f.json && w === 'BINARY') this.expectWord('BASE64');
      else if (!f.json && (w === 'XMLDATA' || w === 'XMLSCHEMA')) throw notHere('Параметр ' + w)(o);
      else throw this.fail(o);
    }
    if (f.json && f.root != null && f.bare) throw err(13620, 'Параметры ROOT и WITHOUT_ARRAY_WRAPPER нельзя использовать вместе в FOR JSON. Удалите один из них.', f.line);
    if (!f.json && f.root === '') throw err(6861, 'В FOR XML нельзя указать пустое имя корневого тега.', f.line);
    return f;
  };

  /* ---------- табличные функции во FROM ---------- */
  var TVF = { OPENJSON: [1, 2], STRING_SPLIT: [2, 3], REGEXP_MATCHES: [2, 3], REGEXP_SPLIT_TO_TABLE: [2, 3] };
  wrap('parseTablePrimary', function (base) {
    var t = this.peek(), name = t.type === 'id' ? t.value.toUpperCase() : '', n, k, target;
    if (TVF[name] && !t.quoted && this.isOp('(', 1)) {
      this.i += 2; n = { type: 'tvf', name: name, args: [], line: t.line };
      if (!this.isOp(')')) do { n.args.push(this.parseExpr()); } while (this.acceptOp(','));
      this.expectOp(')');
      if (n.args.length < TVF[name][0] || n.args.length > TVF[name][1]) throw err(174, 'Функции ' + name.toLowerCase() + ' требуется ' + (TVF[name][0] === TVF[name][1] ? TVF[name][0] : 'от ' + TVF[name][0] + ' до ' + TVF[name][1]) + ' аргументов.', t.line);
      if (name === 'OPENJSON' && this.isKw('WITH') && this.isOp('(', 1)) n.with = this.parseJsonSchema();
      n.alias = this.parseAlias() || t.value;
      if (this.isOp('(')) n.cols = this.parseNameList();
      return n;
    }
    // @x.nodes('…') AS t(c), столбец.nodes('…') AS t(c)
    if (t.type === 'var' && this.isOp('.', 1) && this.peek(2).type === 'id' && this.peek(2).value === 'nodes' && this.isOp('(', 3)) { this.i += 3; target = { type: 'var', name: t.value, line: t.line }; }
    else if (t.type === 'id') {
      for (k = 0; this.peek(k).type === 'id' && this.isOp('.', k + 1); k += 2);
      if (k && this.peek(k).type === 'id' && this.peek(k).value === 'nodes' && this.isOp('(', k + 1)) {
        target = { type: 'col', parts: [], line: t.line };
        for (n = 0; n < k; n += 2) target.parts.push(this.peek(n).value);
        this.i += k + 1;
      }
    }
    if (!target) return base.call(this);
    n = this.xmlMethod(target, 'nodes', t.line);
    var al = this.parseAlias();
    if (!al || !this.isOp('(')) throw hint(this.fail(), 'Результату nodes() нужны имя таблицы и имя столбца: @x.nodes(\'/a/b\') AS t(c).');
    var cols = this.parseNameList();
    if (cols.length !== 1) throw err(8159, 'В "' + al + '" меньше столбцов, чем указано в списке столбцов.', t.line);
    return { type: 'tvf', name: 'nodes()', node: n, args: [], alias: al, col: cols[0], line: t.line };
  });
  P.parseJsonSchema = function () {
    var list = [], self = this; this.i += 2;
    do {
      var nm = this.ident(), c = { name: nm.value, line: nm.line, type: this.parseDataType(true), path: null, json: false };
      if (this.peek().type === 'str') c.path = this.next().value;
      if (this.isKw('AS') && this.isWord('JSON', 1)) { this.i += 2; c.json = true; }
      if (c.json && !(c.type.kind === 'json' || (c.type.kind === 'str' && c.type.n && c.type.len < 0))) throw hint(err(13618, 'Параметр AS JSON в предложении WITH можно указать только для столбца типа nvarchar(max).', c.line), 'Вложенный объект или массив возвращается текстом любой длины: ' + c.name + ' NVARCHAR(MAX) AS JSON.');
      if (c.type.kind === 'variant' || c.type.nm === 'text' || c.type.nm === 'ntext' || c.type.nm === 'image') throw err(13614, 'Типы TEXT, NTEXT, SQL_VARIANT и IMAGE нельзя использовать как типы столбцов в функции OPENJSON с явной схемой.', c.line);
      list.push(c);
    } while (self.acceptOp(','));
    this.expectOp(')');
    return list;
  };

  /* ================= JSON: разбор текста и путей ================= */
  // Узел: { t: 'o' объект | 'a' массив | 's' строка | 'n' число | 'b' true/false | 'z' null, a, b — границы в тексте,
  //         c — для объекта [{ k: ключ, a: начало ключа, n: узел }], для массива [узлы], v — значение }
  function badJson(s, p) { return hint(err(13609, 'Текст JSON неправильно отформатирован. Обнаружен непредвиденный символ "' + (p < s.length ? s[p] : '.') + '" в позиции ' + Math.min(p, s.length) + '.'), p >= s.length ? 'Текст JSON оборвался: не закрыта скобка или кавычка.' : 'Позиции считаются с нуля. Ключи и строки в JSON пишут в двойных кавычках, после последнего элемента запятой нет, true, false и null — маленькими буквами.'); }
  var JESC = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
  function jparse(s, any) {
    var root = jdoc(s);
    if (root.bad != null) throw badJson(s, root.bad);
    if (!any && root.t !== 'o' && root.t !== 'a') throw badJson(s, root.a);
    return root;
  }
  var jdoc = memo(500, function (s) {
    var i = 0, n = s.length;
    function ws() { while (i < n && (s[i] === ' ' || s[i] === '\n' || s[i] === '\r' || s[i] === '\t')) i++; }
    function str() {
      if (s[i] !== '"') throw i;
      var r = '', st = ++i;
      while (true) {
        if (i >= n) throw n;
        var c = s[i];
        if (c === '"') { r += s.slice(st, i++); return r; }
        if (c < ' ') throw i;
        if (c === '\\') {
          r += s.slice(st, i); c = s[++i];
          if (c === 'u') { var h = s.substr(i + 1, 4); if (!/^[0-9a-f]{4}$/i.test(h)) throw i; r += ch(parseInt(h, 16)); i += 5; }
          else if (JESC[c] !== undefined) { r += JESC[c]; i++; }
          else throw i;
          st = i; continue;
        }
        i++;
      }
    }
    function value(depth) {
      if (depth > 128) throw i;
      ws(); var a = i, c = s[i], m, list;
      if (c === '{') {
        list = []; i++; ws();
        if (s[i] === '}') { i++; return { t: 'o', a: a, b: i, c: list }; }
        while (true) {
          ws(); var ka = i, k = str(); ws(); if (s[i] !== ':') throw i; i++;
          list.push({ k: k, a: ka, n: value(depth + 1) }); ws();
          if (s[i] === ',') { i++; continue; }
          if (s[i] !== '}') throw i;
          i++; return { t: 'o', a: a, b: i, c: list };
        }
      }
      if (c === '[') {
        list = []; i++; ws();
        if (s[i] === ']') { i++; return { t: 'a', a: a, b: i, c: list }; }
        while (true) {
          list.push(value(depth + 1)); ws();
          if (s[i] === ',') { i++; continue; }
          if (s[i] !== ']') throw i;
          i++; return { t: 'a', a: a, b: i, c: list };
        }
      }
      if (c === '"') { m = str(); return { t: 's', a: a, b: i, v: m }; }
      if ((m = /^-?\d+(\.\d+)?([eE][+-]?\d+)?/.exec(s.substr(i, 400)))) { i += m[0].length; return { t: 'n', a: a, b: i, v: m[0] }; }
      if ((m = /^(true|false|null)/.exec(s.substr(i, 5)))) { i += m[0].length; return { t: m[0] === 'null' ? 'z' : 'b', a: a, b: i, v: m[0] }; }
      throw i;
    }
    try { var r = value(0); ws(); if (i < n) throw i; return r; }
    catch (e) { if (typeof e !== 'number') throw e; return { bad: e }; }
  });
  function jraw(s, n) { return s.slice(n.a, n.b); }
  function jstr(s) {
    return '"' + s.replace(/["\\\/\u0000-\u001f]/g, function (c) { var i = '"\\/\b\f\n\r\t'.indexOf(c); return i >= 0 ? '\\' + '"\\/bfnrt'[i] : '\\u00' + (c < '\x10' ? '0' : '') + c.charCodeAt(0).toString(16); }) + '"';
  }
  function jcompact(s, n) {
    if (n.t === 'o') return '{' + n.c.map(function (x) { return jstr(x.k).replace(/\\\//g, '/') + ':' + jcompact(s, x.n); }).join(',') + '}';
    if (n.t === 'a') return '[' + n.c.map(function (x) { return jcompact(s, x); }).join(',') + ']';
    return jraw(s, n);
  }

  // Путь: [append] [lax|strict] $.ключ."ключ в кавычках"[0][*]
  var jpath = memo(500, function (p) {
    var i = 0, m, r = { strict: false, append: false, steps: [], wild: false };
    function bad() { return hint(err(13607, 'Путь JSON неправильно отформатирован. Обнаружен непредвиденный символ "' + (i < p.length ? p[i] : '.') + '" в позиции ' + i + '.'), 'Путь начинается с $: \'$.client.phones[0]\'. Ключ с пробелом, точкой или дефисом берут в двойные кавычки: \'$."first name"\'. Перед $ можно указать lax или strict.'); }
    function sp() { while (/\s/.test(p[i] || '')) i++; }
    sp();
    if ((m = /^append\s+/i.exec(p.slice(i)))) { r.append = true; i += m[0].length; }
    if ((m = /^(lax|strict)\s+/i.exec(p.slice(i)))) { r.strict = m[1].toLowerCase() === 'strict'; i += m[0].length; }
    if (p[i] !== '$') throw bad();
    i++;
    while (true) {
      sp(); if (i >= p.length) break;
      if (p[i] === '.') {
        i++; sp();
        if (p[i] === '"') { m = /^"((?:[^"\\]|\\.)*)"/.exec(p.slice(i)); if (!m) { i = p.length; throw bad(); } r.steps.push({ k: jparse('[' + m[0] + ']').c[0].v }); i += m[0].length; }
        else if ((m = /^[A-Za-z0-9_@#\u0080-\uffff][\w$@#\u0080-\uffff]*/.exec(p.slice(i)))) { r.steps.push({ k: m[0] }); i += m[0].length; }
        else throw bad();
      } else if (p[i] === '[') {
        if ((m = /^\[\s*(\d+)\s*\]/.exec(p.slice(i)))) { r.steps.push({ i: +m[1] }); i += m[0].length; }
        else if ((m = /^\[\s*(\*|(?:\d+|last)(?:\s+to\s+(?:\d+|last))?(?:\s*,\s*(?:\d+|last)(?:\s+to\s+(?:\d+|last))?)*)\s*\]/.exec(p.slice(i)))) { r.steps.push({ w: m[1] }); r.wild = true; i += m[0].length; }
        else { i++; throw bad(); }
      } else throw bad();
    }
    return r;
  });
  function jstep(n, s) {
    var i;
    if (s.k !== undefined) { if (n.t === 'o') for (i = 0; i < n.c.length; i++) if (n.c[i].k === s.k) return n.c[i].n; return null; }
    return n.t === 'a' && s.i < n.c.length ? n.c[s.i] : null;
  }
  function jfind(n, steps, upto) { for (var i = 0; n && i < (upto === undefined ? steps.length : upto); i++) n = jstep(n, steps[i]); return n || null; }
  function jfindAll(n, steps) {
    var list = [n];
    steps.forEach(function (s) {
      var next = [];
      list.forEach(function (x) {
        if (!s.w) { var y = jstep(x, s); if (y) next.push(y); return; }
        if (x.t !== 'a') return;
        if (s.w === '*') { next = next.concat(x.c); return; }
        s.w.split(',').forEach(function (r) {
          var ab = r.trim().split(/\s+to\s+/).map(function (q) { return q === 'last' ? x.c.length - 1 : +q; });
          for (var i = ab[0]; i <= (ab.length > 1 ? ab[1] : ab[0]); i++) if (x.c[i]) next.push(x.c[i]);
        });
      });
      list = next;
    });
    return list;
  }
  function noProp() { return hint(err(13608, 'Свойство не найдено по указанному пути JSON.'), 'Путь записан в строгом режиме (strict). Проверьте имя ключа: регистр букв важен. В обычном режиме (lax) вместо ошибки будет NULL.'); }
  function wildErr(name) { return err(13660, 'Функция ' + name + ' не поддерживает расширенные обращения к элементам массива ([*], диапазоны, last).'); }
  // Скалярное значение по пути (JSON_VALUE, столбцы OPENJSON): текст или null
  function jscalar(root, path, max) {
    var n = jfind(root, path.steps);
    if (!n) { if (path.strict) throw noProp(); return null; }
    if (n.t === 'o' || n.t === 'a') { if (path.strict) throw hint(err(13623, 'Скалярное значение не найдено по указанному пути JSON.'), 'По этому пути лежит объект или массив — его возвращает JSON_QUERY.'); return null; }
    if (n.t === 'z') return null;
    if (max >= 0 && n.v.length > max) { if (path.strict) throw err(13625, 'Строковое значение по указанному пути JSON будет усечено.'); return null; }
    return n.v;
  }
  function jfragment(s, root, path) {
    var n = jfind(root, path.steps);
    if (!n) { if (path.strict) throw noProp(); return null; }
    if (n.t !== 'o' && n.t !== 'a') { if (path.strict) throw hint(err(13624, 'Объект или массив не найден по указанному пути JSON.'), 'По этому пути лежит одно значение — его возвращает JSON_VALUE.'); return null; }
    return jraw(s, n);
  }

  /* ---------- функции JSON ---------- */
  // Первый аргумент — текст (varchar, nvarchar, json)
  function jarg(a, name, line) {
    var k = a.type.kind;
    if (k !== 'str' && k !== 'json' && k !== 'null' && k !== 'variant') throw badArg(a.type, 1, name.toLowerCase(), line);
    return strFn(a);
  }
  def('ISJSON', 1, 1, function (a, n) {
    var f = strFn(a[0]), want = n.want;
    return {
      type: TY.int(), fn: function (ctx) {
        var s = f(ctx); if (s === null) return null;
        var r = jdoc(s), t = r.t; if (r.bad != null) return 0;
        return (!want ? t === 'o' || t === 'a' : want === 'VALUE' ? true : want === 'ARRAY' ? t === 'a' : want === 'OBJECT' ? t === 'o' : t === 's' || t === 'n') ? 1 : 0;
      }
    };
  });
  def('JSON_VALUE', 2, 2, function (a, n, C) {
    var j = jarg(a[0], n.name, n.line), p = strFn(a[1]), to = n.dtype, sess = C.session;
    return {
      type: to || TY.str(4000, true), fn: function (ctx) {
        var s = j(ctx), path = p(ctx); if (s === null || path === null) return null;
        path = jpath(path); if (path.wild) throw wildErr('JSON_VALUE');
        var v = jscalar(jparse(s), path, 4000);
        return to && v !== null ? convert(v, NVMAX, to, { settings: sess.settings }) : v;
      }
    };
  });
  def('JSON_QUERY', 1, 2, function (a, n) {
    var j = jarg(a[0], n.name, n.line), p = a[1] ? strFn(a[1]) : null, wrapper = n.wrapper;
    return {
      type: NVMAX, json: true, fn: function (ctx) {
        var s = j(ctx), path = p ? p(ctx) : '$'; if (s === null || path === null) return null;
        path = jpath(path);
        if (wrapper) { var l = jfindAll(jparse(s), path.steps); return l.length ? '[' + l.map(function (x) { return jraw(s, x); }).join(',') + ']' : null; }
        if (path.wild) throw wildErr('JSON_QUERY');
        return path.steps.length ? jfragment(s, jparse(s), path) : (jparse(s), s);
      }
    };
  });
  def('JSON_PATH_EXISTS', 2, 2, function (a, n) {
    var j = jarg(a[0], n.name, n.line), p = strFn(a[1]);
    return { type: TY.int(), fn: function (ctx) { var s = j(ctx), path = p(ctx); if (s === null || path === null) return null; var r = jdoc(s); return r.bad == null && jfindAll(r, jpath(path).steps).length ? 1 : 0; } };
  });
  def('JSON_CONTAINS', 2, 4, function (a, n) {
    var j = jarg(a[0], n.name, n.line), v = a[1].fn, vt = a[1].type, p = a[2] ? strFn(a[2]) : null, m = a[3] ? intFn(a[3]) : null;
    return {
      type: TY.int(), fn: function (ctx) {
        var s = j(ctx), x = v(ctx), path = p ? p(ctx) : '$', like = m ? m(ctx) : 0; if (s === null || x === null || path === null) return null;
        var list = jfindAll(jparse(s), jpath(path).steps); if (!list.length) return null;
        list = list.reduce(function (r, y) { return r.concat(y.t === 'a' ? y.c : [y]); }, []);
        return list.some(function (y) { return vt.kind === 'bit' ? y.t === 'b' && y.v === (x ? 'true' : 'false') : T.isNum(vt) ? y.t === 'n' && Number(y.v) === Number(x) : y.t === 's' && (like ? T.likeToRegex(String(x)).test(y.v) : y.v === String(x)); }) ? 1 : 0;
      }
    };
  });
  // Значение SQL → текст JSON (правила FOR JSON); raw — уже готовый JSON
  function trimFrac(s) { return s.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''); }
  function isoDate(v, t) {
    if (t.kind === 'date') return T.fmtDate(v);
    if (t.kind === 'time') return trimFrac(T.display(v, t));
    if (t.kind === 'dto') return isoDate(v.u + v.o * 60000, TY.datetime2(t.s)) + (v.o ? offStr(v.o) : 'Z');
    var s = T.fmtDateTime(v).replace(' ', 'T'); return t.sub === 'datetime2' ? trimFrac(s) : s.replace(/\.000$/, '');
  }
  function sciFloat(v, t) { return v.toExponential(t.nm === 'real' ? 7 : 15).replace(/e([+-])(\d)$/, 'e$100$2').replace(/e([+-])(\d\d)$/, 'e$10$2'); }
  function jval(v, t, raw) {
    if (v === null) return 'null';
    if (raw) return String(v);
    switch (t.kind) {
      case 'int': return String(v);
      case 'bit': return v ? 'true' : 'false';
      case 'decimal': return T.display(v, t);
      case 'float': return sciFloat(v, t);
      case 'date': case 'time': case 'datetime': case 'dto': return '"' + isoDate(v, t) + '"';
      case 'binary': return '"' + b64(v) + '"';
      case 'json': return v;
      case 'variant': return jval(v.v, v.t);
      default: return jstr(T.display(v, t));
    }
  }
  function returningType(n) { if (n.returning && n.returning.kind !== 'json') throw err(102, 'Неправильный синтаксис около конструкции "RETURNING".', n.line); return n.returning || NVMAX; }
  def('JSON_ARRAY', 0, 1000, function (a, n) {
    var keep = n.nulls === 'null';
    return { type: returningType(n), json: true, fn: function (ctx) { var r = []; a.forEach(function (x) { var v = x.fn(ctx); if (v !== null || keep) r.push(jval(v, x.type, x.json)); }); return '[' + r.join(',') + ']'; } };
  });
  def('JSON_OBJECT', 0, 2000, function (a, n) {
    var keep = n.nulls !== 'absent', keys = a.filter(function (_, i) { return i % 2 === 0; }).map(strFn);
    return {
      type: returningType(n), json: true, fn: function (ctx) {
        var r = []; keys.forEach(function (kf, i) { var k = kf(ctx), x = a[i * 2 + 1], v = x.fn(ctx); if (k === null) throw err(13638, 'Имя свойства в функции JSON_OBJECT не может быть NULL.', n.line); if (v !== null || keep) r.push(jstr(k) + ':' + jval(v, x.type, x.json)); });
        return '{' + r.join(',') + '}';
      }
    };
  });
  var MODIFY_OK = { str: 1, int: 1, bit: 1, decimal: 1, float: 1, 'null': 1, json: 1 };
  def('JSON_MODIFY', 3, 3, function (a, n) {
    var j = jarg(a[0], n.name, n.line), p = strFn(a[1]), nv = a[2];
    if (!MODIFY_OK[nv.type.kind]) throw hint(badArg(nv.type, 3, 'json_modify', n.line), 'Дату или другой тип сначала превратите в текст: CONVERT(varchar(10), GETDATE(), 23).');
    return { type: NVMAX, json: true, fn: function (ctx) { var s = j(ctx), path = p(ctx); if (s === null || path === null) return null; var v = nv.fn(ctx); return jmodify(s, jpath(path), v === null ? null : jval(v, nv.type, nv.json)); } };
  });
  function jmodify(s, path, v) {
    var root = jparse(s), st = path.steps, last = st[st.length - 1], node = jfind(root, st), parent = st.length ? jfind(root, st, st.length - 1) : null, i, c;
    function put(a, b, text) { return s.slice(0, a) + text + s.slice(b); }
    function insert(box, text) { return box.c.length ? put(end(box), end(box), ',' + text) : put(box.a + 1, box.b - 1, text); }
    function end(box) { var x = box.c[box.c.length - 1]; return box.t === 'o' ? x.n.b : x.b; }
    if (path.wild || (!st.length && !path.append)) throw hint(err(13619, 'В аргументе 2 функции JSON_MODIFY указан неподдерживаемый путь JSON.'), 'JSON_MODIFY меняет одно свойство: укажите путь к нему, например \'$.phone\'. Заменить весь документ можно обычным присваиванием.');
    if (path.append) {
      if (node && node.t === 'a') return insert(node, v === null ? 'null' : v);
      if (node) { if (path.strict) throw err(13621, 'Массив не найден по указанному пути JSON.'); return s; }
      if (path.strict) throw noProp();
      return parent && parent.t === 'o' && last.k !== undefined ? insert(parent, jstr(last.k) + ':[' + (v === null ? 'null' : v) + ']') : s;
    }
    if (!node) {
      if (path.strict) throw noProp();
      return v !== null && parent && parent.t === 'o' && last.k !== undefined ? insert(parent, jstr(last.k) + ':' + v) : s;
    }
    if (v !== null || path.strict || parent.t === 'a') return put(node.a, node.b, v === null ? 'null' : v);
    // lax и NULL: ключ удаляется вместе со своей запятой
    c = parent.c; for (i = 0; c[i].n !== node; i++);
    return i < c.length - 1 ? put(c[i].a, c[i + 1].a, '') : i ? put(c[i - 1].n.b, node.b, '') : put(c[i].a, node.b, '');
  }
  T.jsonModify = function (s, path, jsonText) { return jmodify(s, jpath(path), jsonText); };

  /* ---------- OPENJSON ---------- */
  function rowsource(node, parentScope, env, clause) { return { scope: parentScope || new X.Scope([], null), mode: 'row', session: env.session, env: env, clause: clause || 'FROM', allowWin: false }; }
  function makeCols(node, list) {
    var names = X.namesFor(list.map(function (c) { return { name: c[0] }; }), node.cols, node.alias, node.line);
    return list.map(function (c, i) { return X.mkCol(names[i], c[1], node.alias); });
  }
  var JTYPE = { z: 0, s: 1, n: 2, b: 3, a: 4, o: 5 };
  T.TVF.OPENJSON = function (node, env, parentScope) {
    var C = rowsource(node, parentScope, env), args = node.args.map(function (x) { return val(x, C); }), sf = jarg(args[0], 'openjson', node.line), pf = args[1] ? strFn(args[1]) : null, sess = env.session;
    var sch = node.with && node.with.map(function (c) {
      return { name: c.name, type: c.type, json: c.json, line: c.line, path: c.path === '$.sql:identity()' ? null : c.path === null ? { steps: [{ k: c.name }], strict: false } : jpath(c.path) };
    });
    function open(ctx) {
      var s = sf(ctx), p = pf ? pf(ctx) : '$'; if (s === null || p === null) return null;
      p = jpath(p); if (p.wild) throw wildErr('OPENJSON');
      var n = jfind(jparse(s), p.steps);
      if (!n) { if (p.strict) throw noProp(); return null; }
      if (n.t !== 'o' && n.t !== 'a') { if (p.strict) throw err(13611, 'Значение, на которое ссылается путь JSON, не является массивом или объектом и не может быть открыто с помощью OPENJSON.', node.line); return null; }
      return { s: s, n: n };
    }
    if (!sch) return {
      cols: makeCols(node, [['key', TY.str(4000, true)], ['value', NVMAX], ['type', TY.int('tinyint')]]), run: function (ctx) {
        var d = open(ctx); if (!d) return [];
        return d.n.c.map(function (x, i) { var n = d.n.t === 'o' ? x.n : x; X.tick(sess); return [d.n.t === 'o' ? x.k : String(i), n.t === 'z' ? null : n.v !== undefined ? n.v : jraw(d.s, n), JTYPE[n.t]]; });
      }
    };
    return {
      cols: makeCols(node, sch.map(function (c) { return [c.name, c.type]; })), run: function (ctx) {
        var d = open(ctx); if (!d) return [];
        return (d.n.t === 'a' ? d.n.c : [d.n]).map(function (el, i) {
          X.tick(sess);
          return sch.map(function (c) {
            if (!c.path) return i;
            if (c.json) return jfragment(d.s, el, c.path);
            var v = jscalar(el, c.path, c.type.kind === 'str' ? c.type.len : -1);
            if (v === null) return null;
            if (c.type.kind === 'binary') { v = unb64(v); if (v === null) throw err(13612, 'Не удаётся преобразовать строковое значение из текста JSON в двоичное: оно не закодировано в Base64.', c.line); return v; }
            if ((c.type.kind === 'int' || c.type.kind === 'decimal') && /^-?[\d.]+[eE]/.test(v)) return convert(Number(v), TY.float(), c.type, {});
            return convert(v, NVMAX, c.type, { settings: sess.settings });
          });
        });
      }
    };
  };

  /* ================= XML: разбор и запись ================= */
  // Узел: { t: 'r' корень | 'e' элемент | 'a' атрибут | 't' текст | 'c' комментарий | 'p' инструкция, n: имя с префиксом, l: имя без префикса,
  //         u: пространство имён, v: текст, at: [атрибуты], c: [дети], p: родитель, o: порядок в документе }
  var XERR = {
    9400: 'непредвиденный конец ввода', 9402: 'невозможно переключить кодировку', 9410: 'ожидается пробел', 9411: 'ожидается точка с запятой', 9412: 'ожидается ">"', 9413: 'ожидается строковый литерал', 9414: 'ожидается знак равенства',
    9415: 'проверка правильности: в значении атрибута не может быть "<"', 9420: 'недопустимый символ XML', 9421: 'недопустимый символ в имени', 9422: 'неправильный синтаксис документа', 9436: 'конечный тег не соответствует начальному', 9437: 'повторяющийся атрибут',
    9438: 'объявление xml находится не в начале текста', 9448: 'проверка правильности: необъявленная сущность', 9455: 'недопустимый символ в полном имени', 9459: 'необъявленный префикс'
  };
  var XHINT = { 9436: 'Каждый открытый тег закрывают в обратном порядке: <a><b></b></a>. Регистр букв в именах важен.', 9400: 'Какой-то тег не закрыт.', 9402: 'Кодировка в объявлении <?xml …?> не совпадает с типом строки: для N\'…\' это UTF-16, для \'…\' — UTF-8 или windows-1251.', 9421: 'Символ < в тексте пишут как &lt;, а & — как &amp;.', 9413: 'Значение атрибута берут в кавычки: <a id="1">.', 9411: 'Символ & в тексте пишут как &amp;.' };
  // Номер o у каждого узла свой: по нему узлы сортируются в порядке документа и различаются в кэше подзапросов
  function XNode(o) { for (var k in o) this[k] = o[k]; this.o = ++order; }
  XNode.prototype.toString = function () { return 'узел' + this.o; };
  var ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }, order = 0;
  var NAME0 = /[A-Za-z_:\u00c0-\uffff]/, NAMEC = /[\w:.\-\u00b7-\uffff]/;
  function xparse(s, keep, isN) {
    var i = 0, n = s.length, root = new XNode({ t: 'r', c: [], at: [], p: null, ns: { xml: 'http://www.w3.org/XML/1998/namespace' } }), cur = root, txt = null, m;
    function bad(num, at) {
      var p = Math.min(at === undefined ? i : at, n - 1), pre = s.slice(0, p + 1).split('\n'), last = pre[pre.length - 1];
      return hint(err(num, 'Синтаксический анализ XML: строка ' + pre.length + ', символ ' + Math.max(1, last.length) + ', ' + XERR[num] + '.'), XHINT[num] || '');
    }
    function text(v, cdata) { if (!v) return; if (txt) { txt.v += v; txt.cd = txt.cd || cdata; } else { txt = new XNode({ t: 't', v: v, p: cur, cd: cdata }); cur.c.push(txt); } }
    function flush() { if (txt && !txt.cd && !keep && !cur.keep && /^\s*$/.test(txt.v)) cur.c.pop(); txt = null; }       // пробелы между тегами не хранятся
    function name() { var a = i; if (i >= n) throw bad(9400); if (!NAME0.test(s[i])) throw bad(9421); while (i < n && NAMEC.test(s[i])) i++; return s.slice(a, i); }
    function ent(end) {      // текст до символа end с заменой сущностей
      var r = '', a = i, e;
      while (i < n && s[i] !== end) {
        if (s[i] === '<' && end !== '<') throw bad(9415);
        if (s[i] === '&') {
          r += s.slice(a, i); e = /^&(#x[0-9a-fA-F]+|#\d+|[A-Za-z_][\w.\-]*);/.exec(s.slice(i, i + 40));
          if (!e) { i++; if (i < n && NAME0.test(s[i])) { while (i < n && NAMEC.test(s[i])) i++; throw bad(9411); } throw bad(9421); }
          if (e[1][0] === '#') r += String.fromCodePoint(e[1][1] === 'x' ? parseInt(e[1].slice(2), 16) : +e[1].slice(1));
          else { if (!ENT[e[1]]) { i += e[0].length - 1; throw bad(9448); } r += ENT[e[1]]; }
          i += e[0].length; a = i; continue;
        }
        if (s[i] < ' ' && s[i] !== '\n' && s[i] !== '\t' && s[i] !== '\r') throw bad(9420);
        i++;
      }
      return (r + s.slice(a, i)).replace(/\r\n?/g, '\n');
    }
    function ns(node, nm, attr) {
      var q = nm.split(':'); if (q.length > 2 || (q.length === 2 && (!q[0] || !q[1]))) throw bad(9455);
      node.n = nm; node.l = q[q.length - 1];
      if (q.length === 1) { node.u = attr ? '' : node.ns[''] || ''; return; }
      var u = (attr ? node.p : node).ns[q[0]]; if (u === undefined) throw bad(9459); node.u = u;
    }
    while (i < n) {
      if (s[i] !== '<') { text(ent('<')); continue; }
      if (s.substr(i, 4) === '<!--') { flush(); m = s.indexOf('-->', i + 4); if (m < 0) { i = n; throw bad(9400); } cur.c.push(new XNode({ t: 'c', v: s.slice(i + 4, m), p: cur })); i = m + 3; continue; }
      if (s.substr(i, 9) === '<![CDATA[') { m = s.indexOf(']]>', i); if (m < 0) { i = n; throw bad(9400); } text(s.slice(i + 9, m), true); i = m + 3; continue; }
      if (s[i + 1] === '!') throw err(6359, 'Синтаксический анализ XML с внутренними подмножествами DTD не допускается. Чтобы включить ограниченную поддержку внутренних подмножеств DTD, используйте CONVERT с параметром стиля 2.');
      flush();
      if (s[i + 1] === '?') {
        m = s.indexOf('?>', i); if (m < 0) { i = n; throw bad(9400); }
        var pi = /^(\S+)\s*([\s\S]*)$/.exec(s.slice(i + 2, m)) || [0, '', ''];
        if (pi[1].toLowerCase() === 'xml') {
          if (i) { i += 5; throw bad(9438); }
          var enc = /encoding\s*=\s*["']([^"']+)["']/.exec(pi[2]);
          if (enc && isN != null && /^(utf-16|ucs-2|unicode)$/i.test(enc[1]) !== isN) { i = m - 1; throw bad(9402); }
        } else cur.c.push(new XNode({ t: 'p', n: pi[1], v: pi[2], p: cur }));
        i = m + 2; continue;
      }
      if (s[i + 1] === '/') {
        i += 2; m = name(); if (cur === root || m !== cur.n) throw bad(9436);
        while (/\s/.test(s[i] || '')) i++;
        if (i >= n) throw bad(9400); if (s[i] !== '>') throw bad(9412);
        i++; cur = cur.p; continue;
      }
      i++;
      var el = new XNode({ t: 'e', c: [], at: [], p: cur, ns: cur.ns, keep: cur.keep }), nm = name(), seen = {}, a, q, defs = null, closed = false;
      while (true) {
        var had = i; while (/\s/.test(s[i] || '')) i++;
        if (i >= n) throw bad(9400);
        if (s[i] === '>') { i++; break; }
        if (s[i] === '/') { i++; if (i >= n) throw bad(9400); if (s[i] !== '>') throw bad(9412); i++; closed = true; break; }
        if (had === i) throw bad(NAMEC.test(s[i]) ? 9410 : 9455);
        a = new XNode({ t: 'a', p: el }); m = name(); if (seen[m]) throw bad(9437); seen[m] = 1;
        while (/\s/.test(s[i] || '')) i++;
        if (s[i] !== '=') throw bad(i >= n ? 9400 : 9414);
        i++; while (/\s/.test(s[i] || '')) i++;
        q = s[i]; if (q !== '"' && q !== "'") throw bad(i >= n ? 9400 : 9413);
        i++; a.n = m; a.v = ent(q).replace(/[\n\t]/g, ' '); if (i >= n) throw bad(9400); i++;
        if (m === 'xmlns' || m.indexOf('xmlns:') === 0) { defs = defs || copy(el.ns); defs[m === 'xmlns' ? '' : m.slice(6)] = a.v; el.ns = defs; a.xmlns = true; }
        if (m === 'xml:space') el.keep = a.v === 'preserve';
        el.at.push(a);
      }
      ns(el, nm); el.at.forEach(function (x) { if (!x.xmlns) ns(x, x.n, true); });
      cur.c.push(el);
      if (!closed) cur = el;
    }
    flush();
    if (cur !== root) { i = n; throw bad(9400); }
    return root;
  }
  function xesc(s, attr) { return attr ? s.replace(/[&<>"\n\r\t]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\n': '&#x0A;', '\r': '&#x0D;', '\t': '&#x09;' }[c]; }) : s.replace(/[&<>\r]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\r': '&#x0D;' }[c]; }); }
  function xser(x) {
    switch (x.t) {
      case 'r': return x.c.map(xser).join('');
      case 't': return xesc(x.v);
      case 'c': return '<!--' + x.v + '-->';
      case 'p': return '<?' + x.n + (x.v ? ' ' + x.v : '') + '?>';
      case 'a': return x.v;
    }
    return '<' + x.n + x.at.map(function (a) { return ' ' + a.n + '="' + xesc(a.v, true) + '"'; }).join('') + (x.c.length ? '>' + x.c.map(xser).join('') + '</' + x.n + '>' : '/>');
  }
  // Элемент, взятый из середины документа, уносит с собой объявления пространств имён, которые в нём использованы
  function xserTop(x) {
    if (x.t !== 'e') return xser(x);
    var need = {}, own = {}, add = '';
    (function walk(e) { if (e.t !== 'e') return; [e].concat(e.at).forEach(function (z) { if (z.xmlns) return; var q = z.n.indexOf(':'); if (q > 0 || z.t === 'e') { var p = q > 0 ? z.n.slice(0, q) : ''; if (z.u && p !== 'xml') need[p] = z.u; } }); e.c.forEach(walk); })(x);
    x.at.forEach(function (a) { if (a.xmlns) own[a.n === 'xmlns' ? '' : a.n.slice(6)] = 1; });
    Object.keys(need).forEach(function (p) { if (!own[p]) add += ' xmlns' + (p ? ':' + p : '') + '="' + xesc(need[p], true) + '"'; });
    return add ? '<' + x.n + add + xser(x).slice(x.n.length + 1) : xser(x);
  }
  var xdoc = memo(300, function (s) { return xparse(s, true); });       // значение типа xml → дерево
  function xcanon(s, style, isN) { return xser(xparse(s, +style === 1 || +style === 3, isN)); }
  function xtext(x) { return x.t === 'e' || x.t === 'r' ? x.c.map(function (y) { return y.t === 'c' || y.t === 'p' ? '' : xtext(y); }).join('') : x.v; }

  /* ================= XQuery: разбор ================= */
  // Подмножество: пути (/, //, ., .., @, *, оси), предикаты, сравнения, арифметика, and/or, if, for … where … order by … return,
  // some/every, функции, sql:variable, sql:column, создание элементов
  var XFUN = {
    count: [1, 1], sum: [1, 1], avg: [1, 1], min: [1, 1], max: [1, 1], not: [1, 1], empty: [1, 1], exists: [1, 1], data: [1, 1], 'distinct-values': [1, 1], string: [0, 1], number: [0, 1], concat: [2, 99], contains: [2, 2], substring: [2, 3],
    'string-length': [0, 1], 'lower-case': [1, 1], 'upper-case': [1, 1], 'local-name': [0, 1], 'namespace-uri': [0, 1], position: [0, 0], last: [0, 0], 'true': [0, 0], 'false': [0, 0], floor: [1, 1], ceiling: [1, 1], round: [1, 1]
  };
  function xq(src, method, ns, where) {
    var i = 0, pre = 'XQuery [' + where + method + '()]: ', nsMap = copy({ xs: 'xs', fn: 'fn', sql: 'sql', xdt: 'xdt', xml: 'http://www.w3.org/XML/1998/namespace' }, ns || {});
    function fail(num, text, h) { var e = err(num, pre + text); return h ? hint(e, h) : e; }
    function ws() { while (true) { var m = /^\s+/.exec(src.slice(i)); if (m) i += m[0].length; if (src.substr(i, 2) !== '(:') return; var e = src.indexOf(':)', i); i = e < 0 ? src.length : e + 2; } }
    function near() { ws(); return src.slice(i, i + 12).split(/\s/)[0] || '<eof>'; }
    function syntax() { return fail(2209, 'Синтаксическая ошибка около конструкции "' + near() + '".', 'Проверьте запрос внутри апострофов: скобки, кавычки вокруг значений и косые черты в пути.'); }
    function op(s) { ws(); if (src.substr(i, s.length) !== s) return false; i += s.length; return true; }
    function word(w) { ws(); var m = /^[A-Za-z][\w\-]*/.exec(src.slice(i)); if (!m || m[0] !== w || src[i + w.length] === ':') return false; i += w.length; return true; }
    function peekWord(w, then) { var s = i, r = word(w) && (!then || then()); i = s; return r; }
    function need(s) { if (!op(s)) throw syntax(); }
    function needWord(s) { if (!word(s)) throw syntax(); }
    function str() { ws(); var q = src[i]; if (q !== '"' && q !== "'") return null; var r = '', s = i + 1; while (true) { var e = src.indexOf(q, s); if (e < 0) throw fail(2274, 'Незавершённая строковая константа (начинается в строке 1).'); r += src.slice(s, e); if (src[e + 1] === q) { r += q; s = e + 2; continue; } i = e + 1; break; } return r.replace(/&(\w+);/g, function (a, b) { return ENT[b] || a; }); }
    function qname() { ws(); var m = /^(?:([A-Za-z_\u00c0-\uffff][\w.\-\u00b7-\uffff]*|\*):(?!:))?([A-Za-z_\u00c0-\uffff][\w.\-\u00b7-\uffff]*|\*)/.exec(src.slice(i)); if (!m) return null; i += m[0].length; return { p: m[1] || '', l: m[2] }; }
    function uri(p) { if (nsMap[p] === undefined) throw fail(2229, 'Имя "' + p + '" не обозначает пространство имён.', 'Префикс объявляют перед путём: declare namespace ' + p + '="адрес"; — или один раз на весь запрос: WITH XMLNAMESPACES (\'адрес\' AS ' + p + ').'); return nsMap[p]; }
    function seq() { var l = [single()]; while (op(',')) l.push(single()); return l.length === 1 ? l[0] : { x: 'seq', l: l }; }
    function varName() { need('$'); var q = qname(); if (!q) throw syntax(); return q.l; }
    function single() {
      var n, c;
      if (peekWord('for', function () { return op('$'); }) || peekWord('let', function () { return op('$'); })) {
        n = { x: 'flwor', cl: [], where: null, order: null };
        while (true) {
          if (word('for')) { do { c = { v: varName(), at: null, one: true }; if (word('at')) c.at = varName(); needWord('in'); c.e = single(); n.cl.push(c); } while (op(',')); }
          else if (word('let')) { do { c = { v: varName() }; need(':='); c.e = single(); n.cl.push(c); } while (op(',')); }
          else break;
        }
        if (word('where')) n.where = single();
        if (word('order')) { needWord('by'); n.order = []; do { c = { e: single(), desc: false }; if (word('descending')) c.desc = true; else word('ascending'); n.order.push(c); } while (op(',')); }
        needWord('return'); n.ret = single(); return n;
      }
      if (peekWord('if', function () { return op('('); })) { word('if'); need('('); n = { x: 'if', c: seq() }; need(')'); needWord('then'); n.a = single(); needWord('else'); n.b = single(); return n; }
      if (peekWord('some', function () { return op('$'); }) || peekWord('every', function () { return op('$'); })) { n = { x: 'quant', every: !word('some') && word('every'), v: varName() }; needWord('in'); n.e = single(); needWord('satisfies'); n.c = single(); return n; }
      return or();
    }
    function or() { var l = and(); while (word('or')) l = { x: 'or', a: l, b: and() }; return l; }
    function and() { var l = cmp(); while (word('and')) l = { x: 'and', a: l, b: cmp() }; return l; }
    var VOP = { eq: '=', ne: '!=', lt: '<', le: '<=', gt: '>', ge: '>=' };
    function cmp() {
      var l = add(), m; ws();
      if ((m = /^(<=|>=|!=|=|<(?![<\w\/])|>(?!>))/.exec(src.slice(i)))) { i += m[0].length; return { x: 'cmp', op: m[0], a: l, b: add() }; }
      if ((m = /^(eq|ne|lt|le|gt|ge)(?![\w\-:.])/.exec(src.slice(i)))) { i += 2; var r = add(); [l, r].forEach(function (e) { if (!isOne(e)) throw singleton(m[0]); }); return { x: 'cmp', op: VOP[m[0]], a: l, b: r }; }
      return l;
    }
    function add() { var l = mul(); while (true) { ws(); var c = src[i]; if (c !== '+' && c !== '-') return l; i++; l = { x: 'ar', op: c, a: l, b: mul() }; } }
    function mul() { var l = un(), m; while (true) { ws(); if ((m = /^(\*|div(?![\w\-])|mod(?![\w\-])|idiv(?![\w\-]))/.exec(src.slice(i)))) { i += m[0].length; l = { x: 'ar', op: m[0], a: l, b: un() }; } else return l; } }
    function un() { var neg = false; while (true) { if (op('-')) neg = !neg; else if (!op('+')) break; } var e = cast(); return neg ? { x: 'ar', op: '-', a: { x: 'num', v: 0 }, b: e } : e; }
    function cast() {
      var e = path(), t;
      if (peekWord('cast')) { word('cast'); needWord('as'); t = qname(); if (!t) throw syntax(); if (!op('?')) throw fail(9301, 'В этой версии сервера конструкция "cast as <тип>" недоступна. Используйте синтаксис "cast as <тип> ?".'); return { x: 'cast', to: t.l, e: e }; }
      return e;
    }
    function path() {
      var steps = [], n = null, abs = false; ws();
      if (src[i] === '/') { abs = true; if (src[i + 1] === '/') steps.push({ ax: 'desc-self', k: 'node', pr: [] }), i += 2; else { i++; ws(); if (!/[\w@.*$(\u00c0-\uffff]/.test(src[i] || '')) return { x: 'path', abs: true, st: [] }; } }
      n = step(!abs);
      if (n.x && !abs) { ws(); if (src[i] !== '/') return n; }
      steps.push(n);
      while (true) { ws(); if (src[i] !== '/') break; if (src[i + 1] === '/') { steps.push({ ax: 'desc-self', k: 'node', pr: [] }); i += 2; } else i++; steps.push(step(false)); }
      return { x: 'path', abs: abs, st: steps };
    }
    function preds(n) { while (op('[')) { n.pr.push(seq()); need(']'); } return n; }
    // шаг пути { ax: ось, k: вид узла, l, u: имя } или обычное выражение { x: … } с предикатами
    function step(first) {
      var m, q, e, s; ws();
      if (src.substr(i, 2) === '..') { i += 2; return preds({ ax: 'parent', k: 'node', pr: [] }); }
      if (src[i] === '.' && !/\d/.test(src[i + 1] || '')) { i++; return preds({ ax: 'self', k: 'node', pr: [] }); }
      if (src[i] === '@') { i++; return test('attr'); }
      if ((m = /^(child|descendant|descendant-or-self|self|parent|attribute)::/.exec(src.slice(i)))) { i += m[0].length; return test({ attribute: 'attr', descendant: 'desc', 'descendant-or-self': 'desc-self' }[m[1]] || m[1]); }
      if ((m = /^([\w\-]+)::/.exec(src.slice(i)))) throw fail(2392, '"' + m[1] + '::" — недопустимая ось.');
      if ((m = /^(text|node|comment|processing-instruction|element|attribute)\s*\(/.exec(src.slice(i)))) return test(m[1] === 'attribute' ? 'attr' : 'child');
      e = first || src[i] === '(' || src[i] === '$' ? primary() : null;
      if (e) { s = { x: 'filter', e: e, pr: [] }; preds(s); return s.pr.length ? s : e; }
      s = i; q = qname(); if (q && op('(')) { i = s; e = primary(); if (e) return e; } i = s;
      return test('child');
    }
    function test(ax) {
      var m, q; ws();
      if ((m = /^(text|node|comment|processing-instruction|element|attribute)\s*\(\s*([^)]*)\)/.exec(src.slice(i)))) { i += m[0].length; return preds({ ax: ax, k: m[1] === 'processing-instruction' ? 'pi' : m[1] === 'element' || m[1] === 'attribute' ? 'name' : m[1], l: /^(element|attribute)$/.test(m[1]) ? m[2].trim() || '*' : null, u: '*', pr: [] }); }
      q = qname(); if (!q) throw fail(2256, 'Синтаксическая ошибка около конструкции "' + near() + '", ожидается проверка узла.');
      return preds({ ax: ax, k: 'name', l: q.l, u: q.p === '*' ? '*' : q.p ? uri(q.p) : q.l === '*' ? '*' : ax === 'attr' ? '' : nsMap[''] || '', pr: [] });
    }
    function primary() {
      var m, q, s, a; ws();
      if ((m = str()) !== null) return { x: 'str', v: m };
      if ((m = /^(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i)))) { i += m[0].length; return { x: 'num', v: parseFloat(m[0]) }; }
      if (src[i] === '$') return { x: 'var', n: varName() };
      if (src[i] === '(') { i++; if (op(')')) return { x: 'seq', l: [] }; a = seq(); need(')'); return { x: 'par', e: a }; }
      if (src[i] === '<' && NAME0.test(src[i + 1] || '')) return ctor();
      s = i; q = qname(); if (!q || !op('(')) { i = s; return null; }
      a = []; if (!op(')')) { do { a.push(single()); } while (op(',')); need(')'); }
      if (q.p === 'sql') {
        if ((q.l !== 'variable' && q.l !== 'column') || !a[0] || a[0].x !== 'str') throw fail(2225, 'Ожидается строковый литерал.', 'Имя пишут в двойных кавычках: sql:variable("@id"), sql:column("t.ClientID").');
        return { x: 'sql', k: q.l, n: a[0].v };
      }
      if (q.p === 'xs' || q.p === 'xdt') { if (a.length !== 1) throw fail(2236, 'Недостаточно фактических аргументов в вызове функции "' + q.l + '".'); return { x: 'cast', to: q.l, e: a[0] }; }
      if (!XFUN[q.l] || (q.p && q.p !== 'fn')) throw fail(q.p ? 2395 : 2394, 'Функции "' + (q.p ? q.p + ':' : '') + q.l + '()" не существует.', 'В SQL Server есть count, sum, avg, min, max, contains, concat, substring, string-length, upper-case, lower-case, not, empty, data, string, number, position, last.');
      if (a.length < XFUN[q.l][0]) throw fail(2236, 'Недостаточно фактических аргументов в вызове функции "' + q.l + '".');
      if (a.length > XFUN[q.l][1]) throw fail(2238, 'Слишком много аргументов в вызове функции "' + q.l + '()".');
      if (/^(string|number|concat|contains|substring|string-length|lower-case|upper-case)$/.test(q.l)) a.forEach(function (e) { if (!isOne(e)) throw singleton(q.l + '()'); });
      return { x: 'fn', n: q.l, a: a };
    }
    // <товар id="{@id}">текст { выражение } <b/></товар>
    function ctor() {
      i++; var m = /^[\w:.\-\u00b7-\uffff]+/.exec(src.slice(i)), n = { x: 'elem', n: m[0], at: [], c: [] }, q, parts, s = '';
      i += m[0].length;
      function value(end) { parts = []; var t = ''; while (src[i] !== end) { if (i >= src.length) throw syntax(); if (src[i] === '{' && src[i + 1] !== '{') { if (t) parts.push(t); t = ''; i++; parts.push(seq()); need('}'); continue; } if (src[i] === '{' || (src[i] === '}' && src[i + 1] === '}')) i++; t += src[i++]; } if (t) parts.push(t); i++; return parts; }
      while (true) {
        ws(); if (op('/>')) return n; if (op('>')) break;
        m = /^[\w:.\-\u00b7-\uffff]+/.exec(src.slice(i)); if (!m) throw syntax();
        i += m[0].length; need('='); ws(); q = src[i++]; if (q !== '"' && q !== "'") throw syntax();
        n.at.push({ n: m[0], v: value(q) });
      }
      function flush() { if (/\S/.test(s)) n.c.push({ x: 'txt', v: s.replace(/&(\w+);/g, function (a, b) { return ENT[b] || a; }) }); s = ''; }
      while (true) {
        if (i >= src.length) throw fail(2267, 'Ожидается конечный тег "' + n.n + '".');
        if (src.substr(i, 2) === '</') { flush(); i += 2; m = /^[\w:.\-\u00b7-\uffff]+/.exec(src.slice(i)); if (!m || m[0] !== n.n) throw fail(2323, 'Конечный тег "' + (m ? m[0] : '') + '" не соответствует открывающему тегу "' + n.n + '".'); i += m[0].length; need('>'); return n; }
        if (src[i] === '<') { flush(); n.c.push(ctor()); continue; }
        if (src[i] === '{' && src[i + 1] !== '{') { flush(); i++; n.c.push(seq()); need('}'); continue; }
        if (src[i] === '{' || (src[i] === '}' && src[i + 1] === '}')) i++;
        s += src[i++];
      }
    }
    function singleton(what) { return fail(2389, '"' + what + '" требует одноэлементного множества (или пустой последовательности); найден операнд типа "xdt:untypedAtomic *".', 'Сервер не уверен, что путь вернёт ровно одно значение. Возьмите весь путь в скобки и добавьте [1]: (/путь/к/элементу)[1].'); }
    function lastOne(pr) { return pr.some(function (e) { return e.x === 'num' || (e.x === 'fn' && e.n === 'last'); }); }
    // статическая проверка «не больше одного значения», как в SQL Server
    function isOne(e) {
      switch (e.x) {
        case 'path': return e.st.every(function (s) { return s.x ? isOne(s) : s.ax === 'desc-self' || s.ax === 'desc' ? false : s.ax === 'self' || s.ax === 'parent' || (s.ax === 'attr' && s.l !== '*') || lastOne(s.pr); });
        case 'filter': return lastOne(e.pr) || isOne(e.e);
        case 'par': return isOne(e.e);
        case 'seq': return e.l.length === 0;
        case 'fn': return e.n !== 'data' && e.n !== 'distinct-values' ? true : isOne(e.a[0]);
        case 'if': return isOne(e.a) && isOne(e.b);
        case 'flwor': return false;
      }
      return true;
    }
    // пролог: declare namespace p="…"; declare default element namespace "…";
    while (peekWord('declare')) {
      word('declare');
      if (word('default')) { needWord('element'); needWord('namespace'); nsMap[''] = str(); }
      else { needWord('namespace'); var q = qname(); need('='); nsMap[q ? q.l : ''] = str(); }
      need(';');
    }
    ws(); if (i >= src.length) throw syntax();
    var ast = seq(); ws();
    if (i < src.length) throw fail(2370, 'В конце выражения XQuery ожидалось отсутствие токенов. Найдено "' + near() + '".');
    if (method === 'value' && !isOne(ast)) throw singleton('value()');
    return { ast: ast, fail: fail };
  }

  /* ================= XQuery: вычисление ================= */
  function xnum(v) { return typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 1 : 0) : /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/.test(v) ? parseFloat(v) : NaN; }
  function xatom(x) { return typeof x === 'object' ? xtext(x) : x; }
  function xstr(v) { v = xatom(v); return typeof v === 'number' ? T.display(v, TY.float()) : String(v); }
  function xbool(l) { if (!l.length) return false; var a = l[0]; return typeof a === 'object' ? true : typeof a === 'string' ? a !== '' : typeof a === 'number' ? a !== 0 && a === a : a; }
  function xcmp(op, a, b) {
    if (typeof a === 'number' || typeof b === 'number') { a = xnum(a); b = xnum(b); if (a !== a || b !== b) return false; }
    else if (typeof a === 'boolean' || typeof b === 'boolean') { a = a === true || a === 'true' || a === '1'; b = b === true || b === 'true' || b === '1'; }
    return op === '=' ? a === b : op === '!=' ? a !== b : op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b;
  }
  function axis(x, ax) {
    if (typeof x !== 'object') return [];
    if (ax === 'child') return x.c || [];
    if (ax === 'attr') return (x.at || []).filter(function (a) { return !a.xmlns; });
    if (ax === 'self') return [x];
    if (ax === 'parent') return x.p ? [x.p] : [];
    var out = ax === 'desc-self' ? [x] : [];
    (function walk(y) { (y.c || []).forEach(function (z) { out.push(z); walk(z); }); })(x);
    return out;
  }
  function xmatch(x, s) {
    switch (s.k) {
      case 'name': return (x.t === 'e' || x.t === 'a') && (s.l === '*' || x.l === s.l) && (s.u === '*' || x.u === s.u);
      case 'text': return x.t === 't'; case 'comment': return x.t === 'c'; case 'pi': return x.t === 'p';
    }
    return true;
  }
  function xfilter(list, pr, E) {
    pr.forEach(function (p) {
      var n = list.length;
      list = list.filter(function (x, i) { var r = xev(p, copy(E, { it: x, pos: i + 1, last: n })); return r.length === 1 && typeof r[0] === 'number' ? r[0] === i + 1 : xbool(r); });
    });
    return list;
  }
  function xev(e, E) {
    var a, b, l, r;
    switch (e.x) {
      case 'str': case 'num': return [e.v];
      case 'txt': return [e.v];
      case 'par': return xev(e.e, E);
      case 'seq': return e.l.reduce(function (o, y) { return o.concat(xev(y, E)); }, []);
      case 'var': if (!(e.n in E.v)) throw E.fail(2227, 'Переменная "' + e.n + '" не найдена в области, в которой на неё ссылаются.'); return E.v[e.n];
      case 'sql': a = E.sql(e); return a === null ? [] : [a];
      case 'filter': return xfilter(xev(e.e, E), e.pr, E);
      case 'path':
        l = [E.it]; if (e.abs) { a = E.it; while (a.p) a = a.p; l = [a]; }
        e.st.forEach(function (s) {
          var out = [], seen = null;
          l.forEach(function (x) {
            var c = s.x ? xev(s, copy(E, { it: x })) : xfilter(axis(x, s.ax).filter(function (y) { return xmatch(y, s); }), s.pr, E);
            for (var i = 0; i < c.length; i++) out.push(c[i]);
          });
          if (l.length > 1 && out.length && typeof out[0] === 'object') { seen = new Set(); out = out.filter(function (x) { if (seen.has(x)) return false; seen.add(x); return true; }).sort(function (x, y) { return x.o - y.o; }); }
          l = out;
        });
        return l;
      case 'or': return [xbool(xev(e.a, E)) || xbool(xev(e.b, E))];
      case 'and': return [xbool(xev(e.a, E)) && xbool(xev(e.b, E))];
      case 'cmp': a = xev(e.a, E).map(xatom); b = xev(e.b, E).map(xatom); return [a.some(function (x) { return b.some(function (y) { return xcmp(e.op, x, y); }); })];
      case 'ar':
        a = xev(e.a, E); b = xev(e.b, E); if (!a.length || !b.length) return [];
        a = xnum(xatom(a[0])); b = xnum(xatom(b[0])); r = e.op === '+' ? a + b : e.op === '-' ? a - b : e.op === '*' ? a * b : e.op === 'div' ? a / b : e.op === 'mod' ? a % b : Math.trunc(a / b);
        return r !== r || !isFinite(r) ? [] : [parseFloat(r.toPrecision(15))];
      case 'if': return xev(xbool(xev(e.c, E)) ? e.a : e.b, E);
      case 'quant': l = xev(e.e, E); r = function (x) { var v = copy(E.v); v[e.v] = [x]; return xbool(xev(e.c, copy(E, { v: v }))); }; return [e.every ? l.every(r) : l.some(r)];
      case 'cast':
        a = xev(e.e, E); if (!a.length) return []; a = xatom(a[0]);
        switch (e.to) {
          case 'string': case 'date': case 'dateTime': case 'time': case 'untypedAtomic': case 'token': case 'normalizedString': return [xstr(a).trim()];
          case 'boolean': return [a === true || a === 1 || a === 'true' || a === '1'];
          case 'integer': case 'int': case 'long': case 'short': case 'byte': a = xnum(a); return a !== a ? [] : [Math.trunc(a)];
          default: a = xnum(a); return a !== a ? [] : [a];
        }
      case 'fn': return xfn(e, E);
      case 'flwor': return flwor(e, E);
      case 'elem': return [build(e, E)];
    }
    return [];
  }
  function flwor(e, E) {
    var rows = [];
    (function go(i, E2) {
      if (i === e.cl.length) { if (!e.where || xbool(xev(e.where, E2))) rows.push(E2); return; }
      var c = e.cl[i], l = xev(c.e, E2), v;
      if (!c.one) { v = copy(E2.v); v[c.v] = l; go(i + 1, copy(E2, { v: v })); return; }
      l.forEach(function (x, n) { v = copy(E2.v); v[c.v] = [x]; if (c.at) v[c.at] = [n + 1]; go(i + 1, copy(E2, { v: v })); });
    })(0, E);
    if (e.order) {
      rows = rows.map(function (r, i) { return { r: r, i: i, k: e.order.map(function (o) { var x = xev(o.e, r); return x.length ? xatom(x[0]) : null; }) }; });
      rows.sort(function (p, q) { for (var i = 0; i < e.order.length; i++) { var x = p.k[i], y = q.k[i], c = x === y ? 0 : x === null ? -1 : y === null ? 1 : xcmp('<', x, y) ? -1 : xcmp('>', x, y) ? 1 : 0; if (c) return e.order[i].desc ? -c : c; } return p.i - q.i; });
      rows = rows.map(function (x) { return x.r; });
    }
    return rows.reduce(function (o, r) { return o.concat(xev(e.ret, r)); }, []);
  }
  function clone(x, p) { var y = new XNode(copy(x, { p: p })); if (x.at) y.at = x.at.map(function (a) { return clone(a, y); }); if (x.c) y.c = x.c.map(function (a) { return clone(a, y); }); return y; }
  function build(e, E) {
    var el = new XNode({ t: 'e', n: e.n, l: e.n.split(':').pop(), u: '', p: null, ns: {}, at: [], c: [] });
    e.at.forEach(function (a) { el.at.push(new XNode({ t: 'a', n: a.n, l: a.n.split(':').pop(), u: '', p: el, xmlns: /^xmlns/.test(a.n), v: a.v.map(function (p) { return typeof p === 'string' ? p : xev(p, E).map(xstr).join(' '); }).join('') })); });
    e.c.forEach(function (c) {
      var atoms = [];
      function flush() { if (atoms.length) { var last = el.c[el.c.length - 1], s = atoms.join(' '); if (last && last.t === 't') last.v += s; else el.c.push(new XNode({ t: 't', v: s, p: el })); } atoms = []; }
      xev(c, E).forEach(function (x) {
        if (typeof x !== 'object') { atoms.push(xstr(x)); return; }
        flush(); var y = clone(x, el); if (y.t === 'a') { if (el.c.length) throw E.fail(2396, 'Атрибут не может находиться вне элемента.'); el.at.push(y); } else if (y.t === 'r') el.c = el.c.concat(y.c); else el.c.push(y);
      });
      flush();
    });
    return el;
  }
  function xfn(e, E) {
    var a = e.a.map(function (x) { return xev(x, E); }), l = a[0], n, s, r;
    function s1(k) { return a[k] ? (a[k].length ? xstr(a[k][0]) : '') : xstr(E.it); }
    function nums() { return l.map(function (x) { return xnum(xatom(x)); }).filter(function (x) { return x === x; }); }
    switch (e.n) {
      case 'count': return [l.length];
      case 'empty': return [!l.length]; case 'exists': return [l.length > 0];
      case 'not': return [!xbool(l)];
      case 'true': return [true]; case 'false': return [false];
      case 'position': return [E.pos]; case 'last': return [E.last];
      case 'data': return l.map(xatom);
      case 'distinct-values': return l.map(xatom).filter(function (x, i, z) { return z.indexOf(x) === i; });
      case 'sum': return [parseFloat(nums().reduce(function (x, y) { return x + y; }, 0).toPrecision(15))];
      case 'avg': n = nums(); return n.length ? [parseFloat((n.reduce(function (x, y) { return x + y; }, 0) / n.length).toPrecision(15))] : [];
      case 'min': case 'max':
        if (!l.length) return [];
        n = nums(); if (n.length === l.length) return [Math[e.n].apply(null, n)];
        return [l.map(xstr).reduce(function (x, y) { return (e.n === 'min') === (y < x) ? y : x; })];
      case 'string': return [s1(0)];
      case 'number': n = xnum(xatom(a[0] ? (l.length ? l[0] : '') : E.it)); return n !== n ? [] : [n];
      case 'concat': return [a.map(function (_, i) { return s1(i); }).join('')];
      case 'contains': return [s1(0).indexOf(s1(1)) >= 0];
      case 'substring': s = s1(0); n = Math.round(xnum(xatom(a[1][0]))); r = a[2] ? n + Math.round(xnum(xatom(a[2][0]))) : Infinity; return [s.split('').filter(function (_, i) { return i + 1 >= n && i + 1 < r; }).join('')];
      case 'string-length': return [s1(0).length];
      case 'upper-case': return [s1(0).toUpperCase()]; case 'lower-case': return [s1(0).toLowerCase()];
      case 'local-name': case 'namespace-uri': s = a[0] ? l[0] : E.it; return [s && typeof s === 'object' ? (e.n === 'local-name' ? s.l : s.u) || '' : ''];
      case 'floor': case 'ceiling': case 'round': if (!l.length) return []; n = xnum(xatom(l[0])); return n !== n ? [] : [{ floor: Math.floor, ceiling: Math.ceil, round: Math.round }[e.n](n)];
    }
    return [];
  }

  /* ---------- методы типа xml ---------- */
  // Скомпилировать вызов: { ty: тип источника, run(ctx) → список узлов и значений или null }
  function xcompile(n, C) {
    var tg = val(n.target, C), k = tg.type.kind, m = n.method, need = XMETHODS[m];
    if (k !== 'xml' && k !== 'xmlnode' && k !== 'null') throw hint(err(258, 'Не удаётся вызвать методы для ' + T.typeName(tg.type) + '.', n.line), 'Методы .value(), .query(), .exist(), .nodes() есть только у типа xml. Преобразуйте значение: CAST(столбец AS XML).');
    if (m === 'modify') throw hint(err(8137, 'Неправильное использование метода "modify" типа данных xml. В этом контексте ожидается метод, не изменяющий данные.', n.line), 'Метод modify() меняет значение, поэтому стоит только в SET @x.modify(…) и UPDATE … SET столбец.modify(…). В учебном движке он не поддерживается.');
    if (n.args.length !== need) throw err(174, 'Методу ' + m + ' требуется аргументов: ' + need + '.', n.line);
    var where = n.target.type === 'col' ? n.target.parts.join('.') + '.' : '';
    function lit(i) { return constStr(n.args[i], hint(err(8172, 'Аргумент ' + (i + 1) + ' метода "' + m + '" типа данных XML должен быть строковым литералом.', n.line), 'Запрос XQuery — всегда строка в апострофах, переменную сюда подставить нельзя. Значение передают через sql:variable("@имя").')); }
    var q; try { q = xq(lit(0), m, n.ns, where); } catch (e) { if (!e.line) e.line = n.line; throw e; }
    var refs = {}, vars = C.session.vars;
    function sqlRef(e) {
      if (refs[e.k + e.n]) return refs[e.k + e.n];
      var c = e.k === 'variable' ? val({ type: 'var', name: e.n, line: n.line }, C) : val({ type: 'col', parts: e.n.split('.').map(function (x) { return x.replace(/^\[|\]$/g, ''); }), line: n.line }, C), t = c.type;
      return (refs[e.k + e.n] = function (ctx) { var v = c.fn(ctx); return v === null ? null : T.isNum(t) && t.kind !== 'bit' ? Number(v) : t.kind === 'bit' ? !!v : T.isDateT(t) ? isoDate(v, t) : T.display(v, t); });
    }
    (function scan(o) { if (!o || typeof o !== 'object') return; if (o.x === 'sql') sqlRef(o); Object.keys(o).forEach(function (z) { scan(o[z]); }); })(q.ast);       // ошибки в именах — сразу
    return {
      lit: lit, fail: q.fail, vars: vars, run: function (ctx) {
        var v = tg.fn(ctx); if (v === null) return null;
        return xev(q.ast, { it: typeof v === 'string' ? xdoc(v) : v, pos: 1, last: 1, v: {}, fail: q.fail, sql: function (e) { return refs[e.k + e.n](ctx); } });
      }
    };
  }
  T.EXPR.xmlm = function (n, C) {
    if (C.clause === 'GROUP BY') throw hint(err(4148, 'Методы XML не допускаются в предложении GROUP BY.', n.line), 'Достаньте значение в подзапросе и группируйте уже по нему: FROM (SELECT x.value(…) AS v FROM …) t GROUP BY v.');
    var x = xcompile(n, C), to, sess = C.session;
    switch (n.method) {
      case 'exist': return { type: TY.bit(), fn: function (ctx) { var r = x.run(ctx); return r === null ? null : r.length ? 1 : 0; } };
      case 'value':
        try { to = T.typeFromString(x.lit(1)); } catch (e) { e.line = n.line; throw e; }
        if (/^(xml|variant|json)$/.test(to.kind) || /^(text|ntext|image)$/.test(to.nm || '')) throw err(9500, 'Тип данных "' + T.typeName(to) + '", используемый в методе VALUE, недопустим.', n.line);
        return {
          type: to, fn: function (ctx) {
            var r = x.run(ctx); if (!r || !r.length) return null;
            var v = xatom(r[0]); if (to.kind === 'binary') return unb64(xstr(v));
            if (typeof v === 'number') return convert(v, TY.float(), to, { settings: sess.settings });
            return convert(T.isNum(to) || T.isDateT(to) ? xstr(v).trim() : xstr(v), NVMAX, to, { settings: sess.settings });
          }
        };
      case 'query':
        return {
          type: TY.xml(), fn: function (ctx) {
            var r = x.run(ctx), prev = false; if (r === null) return null;
            return r.map(function (y) { var node = typeof y === 'object', s; if (node && y.t === 'a') throw x.fail(2396, 'Атрибут не может находиться вне элемента.'); s = node ? xserTop(y) : (prev ? ' ' : '') + xesc(xstr(y)); prev = !node; return s; }).join('');
          }
        };
    }
    throw hint(err(102, 'Неправильный синтаксис около конструкции "nodes".', n.line), 'Метод nodes() превращает XML в строки, поэтому стоит во FROM: FROM @x.nodes(\'/a/b\') AS t(c) или CROSS APPLY t.x.nodes(…) AS n(c).');
  };
  T.TVF['nodes()'] = function (node, env, parentScope) {
    var x = xcompile(node.node, rowsource(node, parentScope, env)), sess = env.session;
    return {
      cols: [X.mkCol(node.col, { kind: 'xmlnode' }, node.alias)], run: function (ctx) {
        var r = x.run(ctx); if (!r) return [];
        return r.map(function (y) { X.tick(sess); if (typeof y !== 'object') throw x.fail(2374, 'Для nodes() требуется узел или набор узлов.'); return [y]; });
      }
    };
  };

  /* ================= FOR JSON и FOR XML ================= */
  var GUIDNAME = { json: 'JSON_F52E2B61-18A1-11d1-B105-00805F49916B', xml: 'XML_F52E2B61-18A1-11d1-B105-00805F49916B' };
  T.forClause = function (q, env, parentScope, opts) {
    var f = q.forJson || q.forXml, core = q.body.type === 'core' ? q.body : null, what = f.json ? 'FOR JSON' : 'FOR XML', num = f.json ? 13602 : 6819;
    if (core && core.into) throw err(num, 'Предложение ' + what + ' не допускается в инструкции SELECT INTO.', f.line);
    if (core && core.items.some(function (i) { return i.type === 'assign'; })) throw hint(err(num, 'Предложение ' + what + ' не допускается в инструкции ASSIGNMENT.', f.line), 'Чтобы сохранить результат в переменную, возьмите весь запрос в скобки: SET @j = (SELECT … ' + what + ' PATH);');
    if (f.mode === 'AUTO' && !(core && core.from)) throw err(f.json ? 13600 : 6800, f.json ? 'Для FOR JSON AUTO требуется по меньшей мере одна таблица для создания объектов JSON. Используйте FOR JSON PATH или добавьте предложение FROM с именем таблицы.' : 'Для FOR XML AUTO требуется по меньшей мере одна таблица для создания тегов XML. Используйте FOR XML RAW или добавьте предложение FROM с именем таблицы.', f.line);
    var plan = X.compileQuery(copy(q, { forJson: null, forXml: null }), env, parentScope, { traceTop: opts.traceTop, stmt: opts.stmt });
    var cols = plan.cols.map(function (c, i) {
      var it = plan.cols.items && plan.cols.items[i], m = it && /^@0:(\d+)$/.exec(it.rk), s = m && plan.cols.from[+m[1]];
      return { i: i, name: c.name || '', type: c.type, raw: !!(it && it.json), src: s ? s.adisp : null };
    });
    var make = f.json ? jsonMaker(f, cols) : xmlMaker(f, cols), type = !f.json && f.type ? TY.xml() : NVMAX;
    return {
      cols: [{ name: opts.inner ? null : GUIDNAME[f.json ? 'json' : 'xml'], type: type }], json: f.json && !f.bare, run: function (ctx, trace) {
        var rows = plan.run(ctx, trace); if (!rows.length) return [];
        if (T.maskOut) rows = T.maskOut(plan.cols, rows);     // MASKED: в текст попадают маски
        var s = make(rows); if (type.kind === 'xml') s = xser(xparse(s, true));
        if (trace) trace.push({ stage: 'FOR', cols: [what], rows: [[s]], total: 1 });
        return [[s]];
      }
    };
  };
  // Вызывают SELECT и INSERT … SELECT (tsql-run.js, tsql-dml.js). Текст уже собран в compileQuery — одинаково для запроса, подзапроса,
  // представления и процедуры, поэтому здесь строки проходят как есть
  T.formatFor = function (query, cols, rows) { return { cols: cols, rows: rows }; };
  // Уровни AUTO: каждая таблица, чей столбец встретился в SELECT, — новый уровень вложенности; вычисляемые столбцы — на текущем уровне
  function autoLevels(cols) {
    var lv = [], at = {}, cur = 0, first = cols.filter(function (c) { return c.src; })[0];
    lv.push({ name: first ? first.src : 'row', cols: [] }); if (first) at[first.src.toLowerCase()] = 0;
    cols.forEach(function (c) {
      if (c.src) { var l = c.src.toLowerCase(); if (!(l in at)) { at[l] = lv.length; lv.push({ name: c.src, cols: [] }); } cur = at[l]; }
      else cur = lv.length - 1;
      lv[cur].cols.push(c);
    });
    return lv;
  }
  // Строки → дерево: пока значения внешнего уровня не изменились, новые строки добавляются внутрь того же объекта
  function autoTree(lv, rows) {
    var root = { kids: [] }, open = [], prev = null;
    rows.forEach(function (r) {
      var keys = lv.map(function (l) { return l.cols.map(function (c) { return r[c.i] === null ? '\u0000' : T.keyOf(r[c.i], 'x') ; }).join('\u0001'); }), k = 0;
      while (prev && k < lv.length - 1 && keys[k] === prev[k]) k++;
      for (; k < lv.length; k++) { var n = { r: r, kids: [] }; (k ? open[k - 1] : root).kids.push(n); open[k] = n; }
      prev = keys;
    });
    return root.kids;
  }
  function jsonMaker(f, cols) {
    var wrapRows = function (list) { var s = f.bare ? list.join(',') : '[' + list.join(',') + ']'; return f.root != null ? '{' + jstr(f.root) + ':' + s + '}' : s; };
    cols.forEach(function (c) { if (!c.name) throw hint(err(13605, 'Выражения столбцов и источники данных без имён или псевдонимов нельзя отформатировать как текст JSON с помощью предложения FOR JSON. Добавьте псевдоним для безымянного столбца или таблицы.', f.line), 'Имя столбца становится ключом JSON, поэтому каждому вычисляемому столбцу нужно имя: COUNT(*) AS cnt.'); });
    function conflict(c) { return hint(err(13601, 'Свойство "' + c.name + '" невозможно создать в выходных данных JSON из-за конфликта с другим именем столбца или псевдонимом. FOR JSON PATH требует, чтобы выражения столбцов были упорядочены по путям документа JSON, указанным в псевдонимах.', f.line), 'Столбцы одного вложенного объекта (\'client.id\', \'client.name\') должны стоять в SELECT подряд, а имена — не повторяться.'); }
    if (f.mode === 'AUTO') {
      var lv = autoLevels(cols);
      lv.forEach(function (l, k) { var seen = {}; l.cols.forEach(function (c) { if (seen[c.name]) throw conflict(c); seen[c.name] = 1; }); if (lv[k + 1] && seen[lv[k + 1].name]) throw conflict({ name: lv[k + 1].name }); });
      var obj = function (n, k) {
        var p = []; lv[k].cols.forEach(function (c) { var v = n.r[c.i]; if (v !== null || f.nulls) p.push(jstr(c.name) + ':' + jval(v, c.type, c.raw)); });
        if (k + 1 < lv.length) p.push(jstr(lv[k + 1].name) + ':[' + n.kids.map(function (x) { return obj(x, k + 1); }).join(',') + ']');
        return '{' + p.join(',') + '}';
      };
      return function (rows) { return wrapRows(autoTree(lv, rows).map(function (n) { return obj(n, 0); })); };
    }
    // PATH: точка в имени создаёт вложенный объект
    var tree = [];
    cols.forEach(function (c) {
      var parts = c.name.split('.'), box = tree;
      if (parts.indexOf('') >= 0) throw err(13603, 'Свойство "' + c.name + '" невозможно создать в выходных данных JSON из-за недопустимого символа в имени столбца или псевдониме. Имя, которое содержит "..", начинается с "." или заканчивается на ".", не допускается в запросе с предложением FOR JSON.', f.line);
      parts.forEach(function (p, i) {
        var last = box[box.length - 1], leaf = i === parts.length - 1, same = box.filter(function (x) { return x.k === p; })[0];
        if (same && (leaf || same.col || same !== last)) throw conflict(c);
        if (!same) box.push(same = leaf ? { k: p, col: c } : { k: p, box: [] });
        box = same.box;
      });
    });
    function body(box, r) {
      var p = [];
      box.forEach(function (x) {
        if (x.col) { var v = r[x.col.i]; if (v !== null || f.nulls) p.push(jstr(x.k) + ':' + jval(v, x.col.type, x.col.raw)); return; }
        var s = body(x.box, r); if (s !== '{}') p.push(jstr(x.k) + ':' + s);
      });
      return '{' + p.join(',') + '}';
    }
    return function (rows) { return wrapRows(rows.map(function (r) { return body(tree, r); })); };
  }

  function xname(s) {       // имя столбца → имя тега: пробел и другие недопустимые символы — _x0020_
    var r = '';
    for (var i = 0; i < s.length; i++) { var c = s[i]; r += (i ? NAMEC : NAME0).test(c) ? c : '_x' + pad(c.charCodeAt(0).toString(16).toUpperCase(), 4, '0', true) + '_'; }
    return r;
  }
  function badTag(s, num, text) { var i = /^[A-Za-z_\u00c0-\uffff]/.test(s) ? s.search(/[^\w:.\-\u00b7-\uffff]/) : 0; if (i >= 0) throw err(num, text + '; "' + s[i] + '" (0x' + pad(s.charCodeAt(i).toString(16).toUpperCase(), 4, '0', true) + ') — первый ошибочный символ.'); }
  function xval(v, t, name) {     // значение SQL → текст XML
    var s;
    switch (t.kind) {
      case 'bit': return v ? '1' : '0';
      case 'float': return sciFloat(v, t);
      case 'date': case 'time': case 'datetime': case 'dto': return isoDate(v, t);
      case 'binary': return b64(v);
      case 'variant': return xval(v.v, v.t, name);
    }
    s = T.display(v, t); var bad = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.exec(s);
    if (bad) throw err(6841, 'FOR XML не удалось сериализовать данные для узла "' + (name || 'NoName') + '", так как он содержит символ (0x' + pad(bad[0].charCodeAt(0).toString(16).toUpperCase(), 4, '0', true) + '), недопустимый в XML. Чтобы извлечь эти данные с помощью FOR XML, преобразуйте их в тип binary, varbinary или image и используйте директиву BINARY BASE64.');
    return s;
  }
  function xmlMaker(f, cols) {
    if (f.row) badTag(f.row, 6856, 'Имя тега строки FOR XML содержит недопустимый идентификатор XML');
    if (f.root) badTag(f.root, 6857, 'Имя корневого тега FOR XML содержит недопустимый идентификатор XML');
    var top = f.ns ? Object.keys(f.ns).map(function (p) { return ' xmlns' + (p ? ':' + p : '') + '="' + xesc(f.ns[p], true) + '"'; }).join('') : '';
    if (f.nulls) top += ' xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"';
    var isX = cols.map(function (c) { return c.type.kind === 'xml'; });
    function el(n, at, body, deep) { return '<' + n + (deep || f.root != null ? '' : top) + at + (body === null ? '/>' : '>' + body + '</' + n + '>'); }
    function inner(c, r) { return isX[c.i] ? r[c.i] : xesc(xval(r[c.i], c.type, c.name)); }
    function finish(s) { return f.root != null ? '<' + f.root + top + '>' + s + '</' + f.root + '>' : s; }
    // содержимое тега в режимах RAW и AUTO: столбцы — атрибуты или (ELEMENTS) вложенные теги
    function flat(list) {
      var seen = {}; list.forEach(function (c) {
        if (!c.name) throw hint(err(6809, 'Таблицы без имени нельзя использовать в качестве идентификаторов XML, а столбцы без имени — в качестве имён атрибутов. Присвойте имена таблицам и столбцам с помощью AS в инструкции SELECT.', f.line), 'Дайте вычисляемому столбцу имя через AS или используйте FOR XML PATH: там безымянный столбец становится текстом.');
        if (!f.elements && !isX[c.i]) { if (seen[c.name]) throw err(6810, 'Имя столбца "' + c.name + '" повторяется. Один и тот же атрибут нельзя создать несколько раз в одном теге XML.', f.line); seen[c.name] = 1; }
      });
      return function (r) {
        var at = '', body = '';
        list.forEach(function (c) {
          var v = r[c.i], n = xname(c.name);
          if (v === null) { if (f.nulls) body += '<' + n + ' xsi:nil="true"/>'; return; }
          if (f.elements || isX[c.i]) body += '<' + n + '>' + inner(c, r) + '</' + n + '>'; else at += ' ' + n + '="' + xesc(xval(v, c.type, c.name), true) + '"';
        });
        return { at: at, body: body };
      };
    }
    if (f.mode === 'RAW') { if (!f.row) { if (!f.elements) throw rowTag(); } var one = flat(cols); return function (rows) { return finish(rows.map(function (r) { var x = one(r); return f.row ? el(f.row, x.at, x.body || null) : x.body; }).join('')); }; }
    if (f.mode === 'AUTO') {
      var lv = autoLevels(cols), fs = lv.map(function (l) { return flat(l.cols); });
      var node = function (n, k) { var x = fs[k](n.r), kids = n.kids.map(function (y) { return node(y, k + 1); }).join(''); return el(xname(lv[k].name), x.at, x.body + kids || null, k); };
      return function (rows) { return finish(autoTree(lv, rows).map(function (n) { return node(n, 0); }).join('')); };
    }
    // PATH: имя столбца — путь: 'a/b', '@id', 'a/@id', 'text()', 'data()', 'comment()', '*'; безымянный столбец — просто текст
    var plan = cols.map(function (c) {
      var nm = c.name, seg, last, d = { c: c, path: [], kind: 'el' };
      if (!nm || nm === '*' || nm === 'node()') { d.kind = 'in'; return d; }
      if (/^\/|\/$|\/\//.test(nm)) throw err(6849, 'Ошибка FOR XML PATH в столбце "' + nm + '": "//", а также начальная и конечная "/" не допускаются в простых выражениях пути.', f.line);
      seg = nm.split('/'); last = seg[seg.length - 1];
      if (last[0] === '@') { d.kind = 'at'; d.n = xname(last.slice(1)); seg.pop(); if (isX[c.i]) throw err(6851, 'Столбец "' + nm + '" имеет недопустимый тип данных для сериализации XML в виде атрибутов в FOR XML PATH.', f.line); }
      else if (/^(text\(\)|data\(\)|node\(\)|\*|comment\(\))$/.test(last)) { d.kind = { 'text()': 'in', 'data()': 'data', 'comment()': 'comment' }[last] || 'in'; seg.pop(); }
      else if (/^processing-instruction\(.+\)$/.test(last)) { d.kind = 'pi'; d.n = last.slice(23, -1); seg.pop(); }
      if (d.kind === 'at' && !seg.length && !f.row) throw rowTag();
      seg.concat(d.kind === 'at' ? [d.n] : []).forEach(function (x) { var p = x.split(':'); if (p.length > 1 && p[0] !== 'xml' && !(f.ns && f.ns[p[0]])) throw hint(err(6846, 'Отсутствует объявление префикса пространства имён XML "' + p[0] + '" для FOR XML, имя столбца "' + nm + '".', f.line), 'Префикс объявляют перед запросом: WITH XMLNAMESPACES (\'адрес\' AS ' + p[0] + ') SELECT …'); });
      seg.forEach(function (x) { badTag(x, 6850, 'Имя столбца "' + nm + '" содержит недопустимый идентификатор XML, требуемый FOR XML'); });
      d.path = seg; return d;
    });
    function rowTag() { return hint(err(6864, 'Пропуск тега строки (пустое имя тега строки) нельзя использовать при сериализации FOR XML в виде атрибутов.', f.line), 'Атрибуту нужен тег, к которому он относится. Уберите @ из имени или задайте имя тега строки: PATH(\'client\').'); }
    // атрибут должен стоять раньше содержимого своего тега
    (function () {
      var open = [], filled = [false];
      plan.forEach(function (d) {
        var k = 0; while (k < open.length && k < d.path.length && open[k] === d.path[k]) k++;
        open = d.path.slice(); filled = filled.slice(0, k + 1);
        if (d.kind === 'at' && filled[d.path.length]) throw hint(err(6852, 'Столбец с атрибутом "' + d.c.name + '" не должен следовать за одноуровневым элементом, не являющимся атрибутом, в иерархии XML в FOR XML PATH.', f.line), 'Столбцы с @ поставьте в SELECT раньше остальных столбцов того же тега.');
        for (var i = 0; i < d.path.length; i++) filled[i] = true;
        if (d.kind !== 'at') filled[d.path.length] = true; else if (filled[d.path.length] === undefined) filled[d.path.length] = false;
      });
    })();
    return function (rows) {
      return finish(rows.map(function (r) {
        var root = { at: '', body: '', any: false, data: false }, open = [];
        function close(k) { while (open.length > k) { var x = open.pop(), p = open.length ? open[open.length - 1].box : root; p.body += '<' + x.n + x.box.at + (x.box.any ? '>' + x.box.body + '</' + x.n + '>' : '/>'); p.any = true; p.data = false; } }
        plan.forEach(function (d) {
          var v = r[d.c.i], k = 0; while (k < open.length && k < d.path.length && open[k].n === d.path[k]) k++;
          close(k);
          if (v === null) {
            if (f.nulls && d.kind === 'el') { for (; k < d.path.length - 1; k++) open.push({ n: d.path[k], box: { at: '', body: '', any: false } }); var q = open.length ? open[open.length - 1].box : root; q.body += '<' + d.path[d.path.length - 1] + ' xsi:nil="true"/>'; q.any = true; }
            return;
          }
          for (; k < d.path.length; k++) open.push({ n: d.path[k], box: { at: '', body: '', any: false } });
          var b = open.length ? open[open.length - 1].box : root, s = d.kind === 'at' ? '' : inner(d.c, r);
          if (d.kind === 'at') { b.at += ' ' + d.n + '="' + xesc(xval(v, d.c.type, d.c.name), true) + '"'; return; }
          b.body += d.kind === 'comment' ? '<!--' + xval(v, d.c.type) + '-->' : d.kind === 'pi' ? '<?' + d.n + ' ' + xval(v, d.c.type) + '?>' : (d.kind === 'data' && b.data ? ' ' : '') + s;
          b.any = true; b.data = d.kind === 'data';
        });
        close(0);
        return f.row ? el(f.row, root.at, root.any ? root.body : null) : root.body;
      }).join(''));
    };
  }

  /* ================= Недостающие функции ================= */
  function redef(names, min, max, compile) { def(names, min, max, compile); }       // заменяет прежнее упрощённое определение
  function addFn(names, min, max, compile) { names.split(',').forEach(function (n) { if (!FN[n]) def(n, min, max, compile); }); }       // только если функции ещё нет
  function str1(a, t, f) { var s = strFn(a); return { type: t, fn: function (ctx) { var x = s(ctx); return x === null ? null : f(x); } }; }
  function sType(a) { return a.type.kind === 'str' ? TY.str(a.type.len, a.type.n) : TY.str(30, false); }

  /* ---------- строки ---------- */
  function trimmer(side, a, chars) {
    var s = strFn(a), c = chars ? strFn(chars) : null;
    return {
      type: sType(a), fn: function (ctx) {
        var x = s(ctx), set = c ? c(ctx) : ' ', i = 0, j; if (x === null || set === null) return null;
        j = x.length; set = set.toLowerCase();
        if (side !== 'TRAILING') while (i < j && set.indexOf(x[i].toLowerCase()) >= 0) i++;
        if (side !== 'LEADING') while (j > i && set.indexOf(x[j - 1].toLowerCase()) >= 0) j--;
        return x.slice(i, j);
      }
    };
  }
  redef('TRIM', 1, 2, function (a, n) { return a[1] ? trimmer(n.side || 'BOTH', a[1], a[0]) : trimmer('BOTH', a[0]); });
  redef('LTRIM', 1, 2, function (a) { return trimmer('LEADING', a[0], a[1]); });
  redef('RTRIM', 1, 2, function (a) { return trimmer('TRAILING', a[0], a[1]); });
  redef('ASCII', 1, 1, function (a) { return str1(a[0], TY.int(), function (x) { return x === '' ? null : toCp(x[0]).charCodeAt(0); }); });
  redef('CHAR', 1, 1, function (a) { var f = intFn(a[0]); return { type: copy(TY.str(1), { nm: 'char' }), fn: function (ctx) { var k = f(ctx); return k === null || k < 0 || k > 255 ? null : fromCp(ch(k)); } }; });
  redef('NCHAR', 1, 1, function (a) { var f = intFn(a[0]); return { type: copy(TY.str(1, true), { nm: 'nchar' }), fn: function (ctx) { var k = f(ctx); return k === null || k < 0 || k > 65535 ? null : ch(k); } }; });
  redef('QUOTENAME', 1, 2, function (a) {
    var s = strFn(a[0]), q = a[1] ? strFn(a[1]) : null, PAIR = { '[': '[]', ']': '[]', "'": "''", '"': '""', '(': '()', ')': '()', '<': '<>', '>': '<>', '{': '{}', '}': '{}', '`': '``' };
    return { type: TY.str(258, true), fn: function (ctx) { var x = s(ctx), c = q ? q(ctx) : '['; if (x === null || c === null || x.length > 128 || !PAIR[c[0]]) return null; var p = PAIR[c[0]]; return p[0] + x.split(p[1]).join(p[1] + p[1]) + p[1]; } };
  });
  def('PARSENAME', 2, 2, function (a) {
    var s = strFn(a[0]), p = intFn(a[1]);
    return {
      type: TY.str(128, true), fn: function (ctx) {
        var x = s(ctx), k = p(ctx); if (x === null || k === null || k < 1 || k > 4) return null;
        var l = [], re = /\s*(?:\[((?:[^\]]|\]\])*)\]|"((?:[^"]|"")*)"|([^.\[\]"]*))\s*(\.|$)/y, m, end = 0;
        while (end < x.length || (l.length && x[end - 1] === '.')) { re.lastIndex = end; m = re.exec(x); if (!m) return null; l.push(m[1] !== undefined ? m[1].replace(/]]/g, ']') : m[2] !== undefined ? m[2].replace(/""/g, '"') : m[3].trim()); end = re.lastIndex; if (!m[4]) break; }
        return l.length > 4 || !l[l.length - 1] ? null : l[l.length - k] || null;
      }
    };
  });
  var SDX = { B: 1, F: 1, P: 1, V: 1, C: 2, G: 2, J: 2, K: 2, Q: 2, S: 2, X: 2, Z: 2, D: 3, T: 3, L: 4, M: 5, N: 5, R: 6 };
  function soundex(s) {
    s = s.toUpperCase(); if (!/^[A-Z]/.test(s)) return '0000';
    var r = s[0], last = SDX[s[0]];
    for (var i = 1; i < s.length && r.length < 4; i++) { if (!/[A-Z]/.test(s[i])) break; var c = SDX[s[i]]; if (c && c !== last) r += c; if (s[i] !== 'H' && s[i] !== 'W') last = c; }
    return pad(r, 4, '0');
  }
  def('SOUNDEX', 1, 1, function (a) { return str1(a[0], TY.str(4), soundex); });
  def('DIFFERENCE', 2, 2, function (a) { var s = strFn(a[0]), q = strFn(a[1]); return { type: TY.int(), fn: function (ctx) { var x = s(ctx), y = q(ctx), k = 0; if (x === null || y === null) return null; x = soundex(x); y = soundex(y); for (var i = 0; i < 4; i++) if (x[i] === y[i]) k++; return k; } }; });
  def('STR', 1, 3, function (a) {
    var f = numFn(a[0]), l = a[1] ? intFn(a[1]) : null, d = a[2] ? intFn(a[2]) : null, node = a[1] && a[1].isConst ? a[1].fn() : 10;
    return {
      type: TY.str(Math.max(1, node || 10)), fn: function (ctx) {
        var v = f(ctx), len = l ? l(ctx) : 10, dec = d ? d(ctx) : 0; if (v === null || len === null || dec === null || len < 0 || dec < 0) return null;
        dec = Math.min(dec, 16); var s = T.roundHalfAway(Number(v), dec).toFixed(dec), whole = s.split('.')[0];
        if (whole.length > len) return pad('', len, '*');
        if (s.length > len) s = len - whole.length - 1 > 0 ? T.roundHalfAway(Number(v), len - whole.length - 1).toFixed(len - whole.length - 1) : T.roundHalfAway(Number(v), 0).toFixed(0);
        return pad(s, len, ' ', true);
      }
    };
  });
  def('STRING_ESCAPE', 2, 2, function (a, n) {
    var s = strFn(a[0]), k = strFn(a[1]);
    return { type: NVMAX, fn: function (ctx) { var x = s(ctx), t = k(ctx); if (x === null || t === null) return null; if (t.toLowerCase() !== 'json') throw err(1023, 'Недопустимый параметр 2, указанный для string_escape.', n.line); return jstr(x).slice(1, -1); } };
  });
  def('UNISTR', 1, 2, function (a, n) {
    var s = strFn(a[0]), e = a[1] ? strFn(a[1]) : null;
    return {
      type: TY.str(-1, true), fn: function (ctx) {
        var x = s(ctx), c = e ? e(ctx) : '\\'; if (x === null) return null; var q = c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return x.replace(new RegExp(q + '(?:' + q + '|\\+([0-9a-fA-F]{6})|([0-9a-fA-F]{4})|)', 'g'), function (m, l, h) { if (l || h) return String.fromCodePoint(parseInt(l || h, 16)); if (m.length > 1) return c; throw err(9841, 'Во входных данных указана недопустимая escape-последовательность Юникода. Escape-последовательности указываются в виде \\XXXX или \\+XXXXXX, где X — шестнадцатеричная цифра.', n.line); });
      }
    };
  });
  addFn('EDIT_DISTANCE,EDIT_DISTANCE_SIMILARITY', 2, 3, function (a, n) {
    var s = strFn(a[0]), q = strFn(a[1]), sim = /SIM/.test(n.name), mx = a[2] ? intFn(a[2]) : null;
    return { type: TY.int(), fn: function (ctx) { var x = s(ctx), y = q(ctx), m = mx ? mx(ctx) : null; if (x === null || y === null) return null; var d = editDist(x.toLowerCase(), y.toLowerCase()), l = Math.max(x.length, y.length); return sim ? (l ? Math.round((1 - d / l) * 100) : 100) : m !== null && m >= 0 && d > m ? m : d; } };
  });
  function editDist(a, b) {      // Дамерау — Левенштейн: вставка, удаление, замена, перестановка соседних букв
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; for (j = 1; j <= b.length; j++) { d[i][j] = i ? Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : j; if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } }
    return d[a.length][b.length];
  }
  addFn('JARO_WINKLER_DISTANCE,JARO_WINKLER_SIMILARITY', 2, 2, function (a, n) {
    var s = strFn(a[0]), q = strFn(a[1]), sim = /SIM/.test(n.name);
    return { type: sim ? TY.int() : TY.float(), fn: function (ctx) { var x = s(ctx), y = q(ctx); if (x === null || y === null) return null; var r = jaro(x.toLowerCase(), y.toLowerCase()); return sim ? Math.round(r * 100) : parseFloat((1 - r).toPrecision(15)); } };
  });
  function jaro(a, b) {
    if (a === b) return 1; if (!a.length || !b.length) return 0;
    var w = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1), A = [], B = [], m = 0, t = 0, k = 0, i, j;
    for (i = 0; i < a.length; i++) for (j = Math.max(0, i - w); j <= Math.min(b.length - 1, i + w); j++) if (!B[j] && a[i] === b[j]) { A[i] = B[j] = 1; m++; break; }
    if (!m) return 0;
    for (i = 0, j = 0; i < a.length; i++) if (A[i]) { while (!B[j]) j++; if (a[i] !== b[j]) t++; j++; }
    var r = (m / a.length + m / b.length + (m - t / 2) / m) / 3; while (k < 4 && a[k] && a[k] === b[k]) k++;
    return r + k * 0.1 * (1 - r);
  }
  addFn('BASE64_ENCODE', 1, 2, function (a, n) { var f = a[0].fn, u = a[1] ? intFn(a[1]) : null; if (a[0].type.kind !== 'binary' && a[0].type.kind !== 'null') throw badArg(a[0].type, 1, 'base64_encode', n.line); return { type: VMAX, fn: function (ctx) { var v = f(ctx); if (v === null) return null; v = b64(v); return u && u(ctx) ? v.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : v; } }; });
  addFn('BASE64_DECODE', 1, 1, function (a, n) { return str1(a[0], TY.binary(8000), function (x) { x = unb64(x); if (x === null) throw err(9833, 'Недопустимые данные для символов в кодировке Base64.', n.line); return x; }); });

  /* ---------- регулярные выражения (SQL Server 2025) ---------- */
  var rx = memo(300, function (key) {
    var i = key.indexOf('\u0001'), fl = key.slice(0, i), p = key.slice(i + 1), f = 'gu', m, last = 'c';
    fl.split('').forEach(function (c) { if ('icms'.indexOf(c) < 0) throw err(19300, 'Указан недопустимый флаг регулярного выражения "' + c + '". Допустимы i, c, m, s.'); if (c === 'i' || c === 'c') last = c; else if (f.indexOf(c) < 0) f += c; });
    if ((m = /^\(\?([ims]+)\)/.exec(p))) { p = p.slice(m[0].length); m[1].split('').forEach(function (c) { if (c === 'i') last = 'i'; else if (f.indexOf(c) < 0) f += c; }); }
    if (last === 'i') f += 'i';
    p = p.replace(/\[:(alpha|digit|alnum|space|upper|lower|punct|word):\]/g, function (_, c) { return { alpha: 'A-Za-z', digit: '0-9', alnum: 'A-Za-z0-9', space: '\\s', upper: 'A-Z', lower: 'a-z', punct: '!-\\/:-@\\[-`{-~', word: '\\w' }[c]; }).replace(/\(\?P</g, '(?<');
    try { return new RegExp(p, f); } catch (e) { try { return new RegExp(p, f.replace('u', '')); } catch (e2) { throw hint(err(19300, 'Указан недопустимый шаблон "' + p + '". При вычислении шаблона возникла ошибка.'), 'Проверьте скобки и экранирование: точку, скобки и плюс как обычные знаки пишут с обратной косой чертой: \\. \\( \\+'); } }
  });
  function rmatch(s, p, fl, start) { var re = rx(String(fl || '').toLowerCase() + '\u0001' + p), out = [], m; re.lastIndex = (start || 1) - 1; if (re.lastIndex > s.length) return out; while ((m = re.exec(s))) { out.push(m); if (!m[0]) re.lastIndex++; if (re.lastIndex > s.length) break; } return out; }
  // Порядок аргументов у каждой функции свой: at — номера для start, occurrence, flags…
  function regexFn(name, min, max, type, at, run) {
    addFn(name, min, max, function (a, n) {
      var s = strFn(a[0]), p = strFn(a[1]), o = {};
      Object.keys(at).forEach(function (k) { if (a[at[k]]) o[k] = k === 'flags' || k === 'by' ? strFn(a[at[k]]) : intFn(a[at[k]]); });
      return {
        type: type(a), fn: function (ctx) {
          var x = s(ctx), q = p(ctx), v = {}, k; if (x === null || q === null) return null;
          for (k in o) { v[k] = o[k](ctx); if (v[k] === null) return null; }
          if (v.start !== undefined && v.start < 1) throw err(19301, 'Значение "start" должно быть больше или равно 1, а в функции "' + name.toLowerCase() + '" указано "' + v.start + '".', n.line);
          return run(x, q, v);
        }
      };
    });
  }
  regexFn('REGEXP_LIKE', 2, 3, function () { return BOOL; }, { flags: 2 }, function (s, p, v) { return rmatch(s, p, v.flags).length > 0; });
  regexFn('REGEXP_COUNT', 2, 4, function () { return TY.int(); }, { start: 2, flags: 3 }, function (s, p, v) { return rmatch(s, p, v.flags, v.start).length; });
  regexFn('REGEXP_SUBSTR', 2, 6, function (a) { return sType(a[0]); }, { start: 2, occ: 3, flags: 4, group: 5 }, function (s, p, v) { var m = rmatch(s, p, v.flags, v.start)[(v.occ || 1) - 1]; return m ? (m[v.group || 0] === undefined ? null : m[v.group || 0]) : null; });
  regexFn('REGEXP_INSTR', 2, 7, function () { return TY.int(); }, { start: 2, occ: 3, ret: 4, flags: 5, group: 6 }, function (s, p, v) { var m = rmatch(s, p, v.flags, v.start)[(v.occ || 1) - 1], g = v.group || 0; if (!m || m[g] === undefined) return 0; var at = m.index + (g ? m[0].indexOf(m[g]) : 0) + 1; return v.ret ? at + m[g].length : at; });
  regexFn('REGEXP_REPLACE', 2, 6, function (a) { return TY.str(a[0].type.len < 0 ? -1 : a[0].type.n ? 4000 : 8000, a[0].type.n); }, { by: 2, start: 3, occ: 4, flags: 5 }, function (s, p, v) {
    var list = rmatch(s, p, v.flags, v.start), r = '', pos = 0;
    if (v.occ) list = list[v.occ - 1] ? [list[v.occ - 1]] : [];
    list.forEach(function (m) { r += s.slice(pos, m.index) + (v.by || '').replace(/\\([1-9&\\])|&/g, function (x, c) { return !c ? m[0] : c === '&' || c === '\\' ? c : m[+c] || ''; }); pos = m.index + m[0].length; });
    return r + s.slice(pos);
  });
  ['REGEXP_MATCHES', 'REGEXP_SPLIT_TO_TABLE'].forEach(function (name) {
    T.TVF[name] = function (node, env, parentScope) {
      var C = rowsource(node, parentScope, env), a = node.args.map(function (x) { return val(x, C); }), s = strFn(a[0]), p = strFn(a[1]), fl = a[2] ? strFn(a[2]) : null, all = name === 'REGEXP_MATCHES', st = sType(a[0]);
      return {
        cols: makeCols(node, all ? [['match_id', TY.int('bigint')], ['start_position', TY.int()], ['end_position', TY.int()], ['match_value', st], ['substring_matches', TY.json()]] : [['value', st], ['ordinal', TY.int('bigint')]]), run: function (ctx) {
          var x = s(ctx), q = p(ctx); if (x === null || q === null) return [];
          var l = rmatch(x, q, fl ? fl(ctx) : '');
          if (all) return l.map(function (m, i) { return [i + 1, m.index + 1, m.index + m[0].length, m[0], '[' + m.slice(1).map(function (g) { return g === undefined ? 'null' : '{"value":' + jstr(g) + ',"start":' + (m.index + m[0].indexOf(g) + 1) + ',"length":' + g.length + '}'; }).join(',') + ']']; });
          var pos = 0, out = []; l.forEach(function (m) { out.push(x.slice(pos, m.index)); pos = m.index + m[0].length; }); out.push(x.slice(pos));
          return out.map(function (y, i) { return [y, i + 1]; });
        }
      };
    };
  });
  T.TVF.STRING_SPLIT = function (node, env, parentScope) {
    var C = rowsource(node, parentScope, env), a = node.args.map(function (x) { return val(x, C); }), s = strFn(a[0]), sep = strFn(a[1]), ord = false;
    if (a[2]) { if (!a[2].isConst) throw err(8748, 'Аргумент enable_ordinal функции string_split поддерживает только константные значения (не переменные и не столбцы).', node.line); ord = a[2].fn(); if (ord !== null && ord !== 0 && ord !== 1) throw err(4199, 'Недопустимое значение аргумента ' + ord + ' для аргумента 3 функции string_split.', node.line); }
    var t = a[0].type, vt = t.kind === 'str' ? TY.str(t.len, t.n || (a[1].type.kind === 'str' && a[1].type.n)) : TY.str(4000, true), list = [['value', vt]]; if (ord) list.push(['ordinal', TY.int('bigint')]);
    return {
      cols: makeCols(node, list), run: function (ctx) {
        var x = s(ctx), q = sep(ctx); if (x === null) return [];
        if (q === null || q.length !== 1) throw hint(err(214, 'Процедура ожидает параметр "separator" типа "nchar(1)/nvarchar(1)".', node.line), 'Разделитель STRING_SPLIT — ровно один символ. Если в списке «, », разделяйте по запятой, а пробелы уберите через TRIM(value).');
        return x.split(q).map(function (y, i) { return ord ? [y, i + 1] : [y]; });
      }
    };
  };

  /* ---------- числа и биты ---------- */
  function flt(names, f, check) { def(names, 1, 1, function (a, n) { var g = numFn(a[0]); return { type: TY.float(), fn: function (ctx) { var v = g(ctx); if (v === null) return null; if (check && !check(Number(v))) throw err(3623, 'Произошла недопустимая операция с плавающей запятой.', n.line); return f(Number(v)); } }; }); }
  flt('SIN', Math.sin); flt('COS', Math.cos); flt('TAN', Math.tan); flt('ATAN', Math.atan);
  flt('COT', function (x) { return 1 / Math.tan(x); }, function (x) { return x !== 0; });
  flt('ASIN', Math.asin, function (x) { return Math.abs(x) <= 1; }); flt('ACOS', Math.acos, function (x) { return Math.abs(x) <= 1; });
  def('ATN2', 2, 2, function (a) { var f = numFn(a[0]), g = numFn(a[1]); return { type: TY.float(), fn: function (ctx) { var x = f(ctx), y = g(ctx); return x === null || y === null ? null : Math.atan2(x, y); } }; });
  def('DEGREES,RADIANS', 1, 1, function (a, n) {
    var f = numFn(a[0]), k = n.name === 'DEGREES' ? 180 / Math.PI : Math.PI / 180, t = a[0].type.kind === 'int' ? a[0].type : a[0].type.kind === 'decimal' ? TY.dec(38, 18) : TY.float();
    return { type: t, fn: function (ctx) { var v = f(ctx); return v === null ? null : t.kind === 'int' ? Math.trunc(v * k) : v * k; } };
  });
  // RAND: тот же генератор, что в SQL Server, поэтому RAND(100) даёт настоящее 0.715436657367485.
  // Значение вычисляется один раз на запрос: SELECT RAND() FROM t — одно число во всех строках
  function randStep(st) { var m1 = 2147483563, m2 = 2147483399; st.a = Number(BigInt(st.a) * BigInt(40014) % BigInt(m1)); st.b = Number(BigInt(st.b) * BigInt(40692) % BigInt(m2)); var z = st.a - st.b; if (z < 1) z += m1 - 1; return z * 4.656613e-10; }
  redef('RAND', 0, 1, function (a, n, C) {
    var sess = C.session, seed = a[0] ? intFn(a[0]) : null, once = null, perRow = a[0] && !a[0].isConst;
    return {
      type: TY.float(), fn: function (ctx) {
        if (once !== null && !perRow) return once;
        var s = seed ? seed(ctx) : null;
        if (s !== null) sess.rnd = { a: Math.abs(s) || 12345, b: 67890 };
        if (!sess.rnd) sess.rnd = { a: 1 + Math.floor(Math.random() * 2147483000), b: 1 + Math.floor(Math.random() * 2147483000) };
        return (once = parseFloat(randStep(sess.rnd).toPrecision(15)));
      }
    };
  });
  function bits(a, i, name, line) { var t = a.type; if (t.kind !== 'int' && t.kind !== 'binary' && t.kind !== 'bit') throw badArg(t, i, name, line); return t; }
  function big(b) { return BigInt('0x' + (hex(b) || '0')); }
  function unbig(x, t, n) { var h = BigInt.asUintN(n * 8, x).toString(16); h = unhex(pad(h, n * 2, '0', true)); return t.kind === 'binary' ? h : convert(h, TY.binary(n), t, {}); }
  def('BIT_COUNT', 1, 1, function (a, n) { var t = bits(a[0], 1, 'bit_count', n.line), f = a[0].fn; return { type: TY.int('bigint'), fn: function (ctx) { var v = f(ctx); return v === null ? null : big(toBytes(v, t)).toString(2).replace(/0/g, '').length; } }; });
  def('LEFT_SHIFT,RIGHT_SHIFT', 2, 2, function (a, n) {
    var t = bits(a[0], 1, n.name.toLowerCase(), n.line), f = a[0].fn, g = intFn(a[1]), left = n.name === 'LEFT_SHIFT';
    return { type: t, fn: function (ctx) { var v = f(ctx), k = g(ctx); if (v === null || k === null) return null; var b = toBytes(v, t), x = big(b); if (!left) k = -k; return unbig(Math.abs(k) >= b.length * 8 ? BigInt(0) : k >= 0 ? x << BigInt(k) : x >> BigInt(-k), t, b.length); } };
  });
  def('GET_BIT,SET_BIT', 2, 3, function (a, n) {
    var get = n.name === 'GET_BIT', t = bits(a[0], 1, n.name.toLowerCase(), n.line), f = a[0].fn, g = intFn(a[1]), s = a[2] ? intFn(a[2]) : null;
    if (get && s) throw err(174, 'Функции get_bit требуется 2 аргументов.', n.line);
    return {
      type: get ? TY.bit() : t, fn: function (ctx) {
        var v = f(ctx), k = g(ctx), on = s ? s(ctx) : 1; if (v === null || k === null || on === null) return null;
        var b = toBytes(v, t), x = big(b); if (k < 0 || k >= b.length * 8) throw err(9838, 'Параметр 2 в функции "' + n.name.toLowerCase() + '" вне допустимого диапазона от 0 до ' + (b.length * 8 - 1) + '.', n.line);
        if (get) return Number((x >> BigInt(k)) & BigInt(1));
        if (on !== 0 && on !== 1) throw err(9839, 'Параметр 3 в функции "set_bit" должен быть равен 0 или 1.', n.line);
        var one = BigInt(1) << BigInt(k); return unbig(on ? x | one : (x | one) ^ one, t, b.length);
      }
    };
  });

  /* ---------- размер значения, контрольные суммы, хеши ---------- */
  function dataLen(v, t) {
    switch (t.kind) {
      case 'str': return t.n ? v.length * 2 : v.length;
      case 'int': return INTSIZE[t.sub || 'int'];
      case 'decimal': return t.nm === 'money' ? 8 : t.nm === 'smallmoney' ? 4 : t.p < 10 ? 5 : t.p < 20 ? 9 : t.p < 29 ? 13 : 17;
      case 'float': return t.nm === 'real' ? 4 : 8;
      case 'bit': return 1; case 'date': return 3; case 'guid': return 16; case 'binary': return v.length;
      case 'time': return t.s < 3 ? 3 : t.s < 5 ? 4 : 5;
      case 'datetime': return t.sub === 'smalldatetime' ? 4 : t.sub ? (t.s < 3 ? 6 : t.s < 5 ? 7 : 8) : 8;
      case 'dto': return t.s < 3 ? 8 : t.s < 5 ? 9 : 10;
      case 'variant': return dataLen(v.v, v.t);
      case 'xml': case 'json': return v.length * 2;
    }
    return T.display(v, t).length;
  }
  redef('DATALENGTH', 1, 1, function (a) { var f = a[0].fn, t = a[0].type; return { type: t.kind === 'str' && t.len < 0 || t.kind === 'binary' && t.len < 0 ? TY.int('bigint') : TY.int(), fn: function (ctx) { var v = f(ctx); return v === null ? null : dataLen(v, t); } }; });
  function rol4(h) { return (h << 4 | h >>> 28) | 0; }
  redef('CHECKSUM,BINARY_CHECKSUM', 1, 2000, function (a, n) {
    var ci = n.name === 'CHECKSUM';
    a.forEach(function (x, i) { if (K[x.type.kind] && K[x.type.kind].noCompare) throw badArg(x.type, i + 1, n.name.toLowerCase(), n.line); });
    return {
      type: TY.int(), fn: function (ctx) {
        var h = 0;
        a.forEach(function (x, i) {
          var v = x.fn(ctx), t = x.type, p = 0; if (v === null) p = 2147483647;
          else if (t.kind === 'int' && t.sub !== 'bigint') p = v | 0;
          else { var b = t.kind === 'str' ? (t.n ? toU16 : toCp)(ci ? T.lowerKey(v) : v.replace(/ +$/, '')) : toBytes(v, t); for (var k = 0; k < b.length; k++) p = rol4(p) ^ b.charCodeAt(k); }
          h = i ? rol4(h) ^ p : p;
        });
        return h;
      }
    };
  });
  FN.CHECKSUM.star = FN.BINARY_CHECKSUM.star = true;

  // SHA-2: постоянные — дробные части корней простых чисел, поэтому таблицы строятся, а не переписываются
  var sha2 = null;
  function sha2tables() {
    if (sha2) return sha2;
    var B = BigInt, pr = [], n = 2; while (pr.length < 80) { if (pr.every(function (p) { return n % p; })) pr.push(n); n++; }
    function root(p, k) { var x = B(p) << B(64 * k), r = B(1) << B(70), q; while (true) { q = k === 2 ? (r + x / r) / B(2) : (B(2) * r + x / (r * r)) / B(3); if (q >= r) return BigInt.asUintN(64, r); r = q; } }
    var K64 = pr.map(function (p) { return root(p, 3); }), H64 = pr.slice(0, 8).map(function (p) { return root(p, 2); });
    return (sha2 = { K: K64, H: H64, K32: K64.slice(0, 64).map(function (x) { return Number(x >> B(32)) | 0; }), H32: H64.map(function (x) { return Number(x >> B(32)) | 0; }) });
  }
  function words(b, le) {       // дополнение до 64 байт и разбивка на 32-битные слова
    var l = b.length, w = [], n = ((l + 8 >> 6) + 1) * 16, i; for (i = 0; i < n; i++) w[i] = 0;
    for (i = 0; i <= l; i++) w[i >> 2] |= (i < l ? b.charCodeAt(i) : 128) << (le ? i % 4 : 3 - i % 4) * 8;
    w[le ? n - 2 : n - 1] = l * 8 | 0; w[le ? n - 1 : n - 2] = Math.floor(l / 536870912); return w;
  }
  function out32(h, le) { return h.map(function (x) { var s = ch(x >>> 24) + ch(x >>> 16 & 255) + ch(x >>> 8 & 255) + ch(x & 255); return le ? s.split('').reverse().join('') : s; }).join(''); }
  function rot(x, n) { return x << n | x >>> 32 - n; }
  function md5(b) {
    var w = words(b, true), h = [1732584193, -271733879, -1732584194, 271733878], S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    for (var j = 0; j < w.length; j += 16) {
      var a = h[0], c = h[1], d = h[2], e = h[3];
      for (var i = 0; i < 64; i++) {
        var r = i >> 4, f = r === 0 ? c & d | ~c & e : r === 1 ? c & e | d & ~e : r === 2 ? c ^ d ^ e : d ^ (c | ~e), g = [i, 5 * i + 1, 3 * i + 5, 7 * i][r] % 16;
        var t = a + f + Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) + w[j + g] | 0; a = e; e = d; d = c; c = c + rot(t, S[r * 4 + i % 4]) | 0;
      }
      h = [h[0] + a | 0, h[1] + c | 0, h[2] + d | 0, h[3] + e | 0];
    }
    return out32(h, true);
  }
  function sha1(b) {
    var w0 = words(b), h = [1732584193, -271733879, -1732584194, 271733878, -1009589776];
    for (var j = 0; j < w0.length; j += 16) {
      var w = w0.slice(j, j + 16), a = h.slice(), i, t;
      for (i = 16; i < 80; i++) w[i] = rot(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
      for (i = 0; i < 80; i++) { t = rot(a[0], 5) + (i < 20 ? (a[1] & a[2] | ~a[1] & a[3]) + 1518500249 : i < 40 ? (a[1] ^ a[2] ^ a[3]) + 1859775393 : i < 60 ? (a[1] & a[2] | a[1] & a[3] | a[2] & a[3]) - 1894007588 : (a[1] ^ a[2] ^ a[3]) - 899497514) + a[4] + w[i] | 0; a = [t, a[0], rot(a[1], 30), a[2], a[3]]; }
      h = h.map(function (x, k) { return x + a[k] | 0; });
    }
    return out32(h);
  }
  function sha256(b) {
    var tb = sha2tables(), w0 = words(b), h = tb.H32.slice();
    for (var j = 0; j < w0.length; j += 16) {
      var w = w0.slice(j, j + 16), a = h.slice(), i, s0, s1, t1, t2;
      for (i = 16; i < 64; i++) { s0 = rot(w[i - 15], 25) ^ rot(w[i - 15], 14) ^ w[i - 15] >>> 3; s1 = rot(w[i - 2], 15) ^ rot(w[i - 2], 13) ^ w[i - 2] >>> 10; w[i] = w[i - 16] + s0 + w[i - 7] + s1 | 0; }
      for (i = 0; i < 64; i++) {
        t1 = a[7] + (rot(a[4], 26) ^ rot(a[4], 21) ^ rot(a[4], 7)) + (a[4] & a[5] ^ ~a[4] & a[6]) + tb.K32[i] + w[i] | 0; t2 = (rot(a[0], 30) ^ rot(a[0], 19) ^ rot(a[0], 10)) + (a[0] & a[1] ^ a[0] & a[2] ^ a[1] & a[2]) | 0;
        a = [t1 + t2 | 0, a[0], a[1], a[2], a[3] + t1 | 0, a[4], a[5], a[6]];
      }
      h = h.map(function (x, k) { return x + a[k] | 0; });
    }
    return out32(h);
  }
  function sha512(b) {
    var B = BigInt, tb = sha2tables(), h = tb.H.slice(), M = function (x) { return BigInt.asUintN(64, x); }, R = function (x, n) { return M(x >> B(n) | x << B(64 - n)); };
    var l = b.length; b += '\x80'; while (b.length % 128 !== 112) b += '\0'; b += pad(beBytes(l * 8, 8), 16, '\0', true);
    for (var j = 0; j < b.length; j += 128) {
      var w = [], a = h.slice(), i, t1, t2; for (i = 0; i < 16; i++) w[i] = big(b.substr(j + i * 8, 8));
      for (i = 16; i < 80; i++) w[i] = M(w[i - 16] + (R(w[i - 15], 1) ^ R(w[i - 15], 8) ^ w[i - 15] >> B(7)) + w[i - 7] + (R(w[i - 2], 19) ^ R(w[i - 2], 61) ^ w[i - 2] >> B(6)));
      for (i = 0; i < 80; i++) {
        t1 = M(a[7] + (R(a[4], 14) ^ R(a[4], 18) ^ R(a[4], 41)) + (a[4] & a[5] ^ M(~a[4]) & a[6]) + tb.K[i] + w[i]); t2 = M((R(a[0], 28) ^ R(a[0], 34) ^ R(a[0], 39)) + (a[0] & a[1] ^ a[0] & a[2] ^ a[1] & a[2]));
        a = [M(t1 + t2), a[0], a[1], a[2], M(a[3] + t1), a[4], a[5], a[6]];
      }
      h = h.map(function (x, k) { return M(x + a[k]); });
    }
    return h.map(function (x) { return unhex(pad(x.toString(16), 16, '0', true)); }).join('');
  }
  var HASH = { MD5: md5, SHA: sha1, SHA1: sha1, SHA2_256: sha256, SHA2_512: sha512 };
  T.hash = HASH; T.bytes = { of: toBytes, hex: hex, unhex: unhex, base64: b64, unbase64: unb64, utf8: toU8 };
  def('HASHBYTES', 2, 2, function (a, n) {
    var alg = strFn(a[0]), f = a[1].fn, t = a[1].type;
    if (!/^(str|binary|null|variant)$/.test(t.kind)) throw hint(badArg(t, 2, 'hashbytes', n.line), 'HASHBYTES принимает только текст и двоичные данные. Число или дату сначала превратите в текст: CONVERT(varchar(20), AccountID).');
    return { type: TY.binary(8000), fn: function (ctx) { var k = alg(ctx), v = f(ctx); if (k === null || v === null) return null; k = k.toUpperCase(); if (/^MD[24]$/.test(k)) throw notHere('Алгоритм ' + k, 'MD2 и MD4 устарели. Используйте SHA2_256 или SHA2_512.')(n); return HASH[k] ? HASH[k](toBytes(v, t)) : null; } };
  });
  function randBytes(k) { var r = ''; while (k-- > 0) r += ch(Math.floor(Math.random() * 256)); return r; }
  def('CRYPT_GEN_RANDOM', 1, 2, function (a) { var f = intFn(a[0]); return { type: TY.binary(8000), fn: function (ctx) { var k = f(ctx); return k === null || k < 1 || k > 8000 ? null : randBytes(k); } }; });
  // Хеш пароля — как у имён входа: 0x0200, соль 4 байта, SHA-512 от пароля (UTF-16) и соли
  T.pwdHash = function (p, salt) { salt = salt || randBytes(4); return '\x02\0' + salt + sha512(toU16(p) + salt); };
  addFn('PWDENCRYPT', 1, 1, function (a) { return str1(a[0], TY.binary(128), function (x) { return T.pwdHash(x); }); });
  addFn('PWDCOMPARE', 2, 3, function (a) { var p = strFn(a[0]), h = a[1].fn; return { type: TY.int(), fn: function (ctx) { var x = p(ctx), y = h(ctx); return x === null || y === null ? null : T.pwdHash(x, y.slice(2, 6)) === y ? 1 : 0; } }; });
  // Шифр по фразе — учебный (ключ из SHA-256): расшифровать можно только той же фразой, иначе NULL
  function phraseKey(p, iv, n) { var r = '', i = 0; while (r.length < n) r += sha256(toU16(p) + iv + ch(i++ & 255)); return r; }
  function xor(a, b) { var r = ''; for (var i = 0; i < a.length; i++) r += ch(a.charCodeAt(i) ^ b.charCodeAt(i)); return r; }
  addFn('ENCRYPTBYPASSPHRASE', 2, 4, function (a) { var p = strFn(a[0]), f = a[1].fn, t = a[1].type; return { type: TY.binary(8000), fn: function (ctx) { var k = p(ctx), v = f(ctx); if (k === null || v === null) return null; v = toBytes(v, t); var iv = randBytes(8), d = sha256(v).slice(0, 4) + v; return '\x02\0\0\0' + iv + xor(d, phraseKey(k, iv, d.length)); } }; });
  addFn('DECRYPTBYPASSPHRASE', 2, 4, function (a) { var p = strFn(a[0]), f = a[1].fn, t = a[1].type; return { type: TY.binary(8000), fn: function (ctx) { var k = p(ctx), v = f(ctx); if (k === null || v === null) return null; v = toBytes(v, t); var iv = v.slice(4, 12), d = v.slice(12); d = xor(d, phraseKey(k, iv, d.length)); return sha256(d.slice(4)).slice(0, 4) === d.slice(0, 4) ? d.slice(4) : null; } }; });

  /* ---------- дата и время ---------- */
  T.DATEPARTS.microsecond = T.DATEPARTS.mcs = 'microsecond'; T.DATEPARTS.nanosecond = T.DATEPARTS.ns = 'nanosecond'; T.DATEPARTS.tzoffset = T.DATEPARTS.tz = 'tzoffset';
  T.DATEPART_FUNCS.DATE_BUCKET = 1;
  // Прежние функции с новыми типами: тип результата тот же, что у аргумента (datetime2, smalldatetime, datetimeoffset)
  ['DATEADD', 'DATETRUNC'].forEach(function (name) {
    var base = FN[name].compile, k = name === 'DATEADD' ? 1 : 0;
    FN[name].compile = function (a, n, C) {
      var t = a[k].type, r = base(a, n, C), f = a[k].fn, g = r.fn;
      if (t.kind === 'dto') return { type: t, fn: function (ctx) { var v = g(ctx); return v === null ? null : new Dto(v - f(ctx).o * 60000, f(ctx).o); } };
      if (t.kind === 'datetime' && t.sub) { r.type = t; if (t.sub === 'smalldatetime') r.fn = function (ctx) { var v = g(ctx); return v === null ? null : Math.round(v / 60000) * 60000; }; }
      return r;
    };
  });
  ['DATEPART', 'DATENAME'].forEach(function (name) {
    var base = FN[name].compile;
    FN[name].compile = function (a, n, C) {
      if (n.datepart !== 'tzoffset') return base(a, n, C);
      var t = a[0].type, f = a[0].fn; if (t.kind !== 'dto' && t.sub !== 'datetime2') throw err(9810, 'Тип данных ' + T.typeName(t) + ' не поддерживает часть даты tzoffset в функции ' + name.toLowerCase() + '.', n.line);
      return name === 'DATEPART' ? { type: TY.int(), fn: function (ctx) { var v = f(ctx); return v === null ? null : v.o || 0; } } : { type: TY.str(30, true), fn: function (ctx) { var v = f(ctx); return v === null ? null : offStr(v.o || 0); } };
    };
  });
  (function () {
    var base = FN.DATEDIFF.compile;
    def('DATEDIFF_BIG', 2, 2, function (a, n, C) { var r = base(a, n, C); r.type = TY.int('bigint'); return r; });
    def('DATEDIFF', 2, 2, function (a, n, C) {
      var r = base(a, n, C), g = r.fn;
      r.fn = function (ctx) { var v = g(ctx); if (v > 2147483647 || v < -2147483648) throw hint(err(535, 'Функция datediff вызвала переполнение. Число частей даты, разделяющих два экземпляра даты/времени, слишком велико. Попробуйте использовать функцию datediff с менее точной частью даты.', n.line), 'Для секунд и долей секунды на больших промежутках есть DATEDIFF_BIG.'); return v; };
      return r;
    });
    var fmt = FN.FORMAT.compile;
    FN.FORMAT.compile = function (a, n, C) {
      if (a[0].type.kind === 'variant') { var vv = a[0].fn; return { type: TY.str(4000, true), fn: function (ctx) { var x = vv(ctx); return x === null ? null : fmt([{ type: x.t, fn: function () { return x.v; } }].concat(a.slice(1)), n, C).fn(ctx); } }; }
      if (K[a[0].type.kind] && a[0].type.kind !== 'dto') throw badArg(a[0].type, 1, 'format', n.line);
      if (a[0].type.kind === 'dto') { var f = a[0].fn; a = [{ type: TY.datetime(), fn: function (ctx) { var v = f(ctx); return v === null ? null : v.u + v.o * 60000; } }].concat(a.slice(1)); }
      return fmt(a, n, C);
    };
  })();
  function nowFn(names, type, get) { redef(names, 0, 0, function (a, n, C) { var s = C.session; return { type: type, fn: function () { return get(s); } }; }); }
  nowFn('SYSDATETIME', TY.datetime2(), function (s) { return s.now; });
  nowFn('SYSUTCDATETIME', TY.datetime2(), function (s) { return s.nowUtc; });
  nowFn('SYSDATETIMEOFFSET', TY.dto(), function (s) { return new Dto(s.nowUtc, Math.round((s.now - s.nowUtc) / 60000)); });
  nowFn('CURRENT_DATE', TY.date(), function (s) { return Math.floor(s.now / DAY) * DAY; });
  nowFn('CURRENT_TIMEZONE', TY.str(128, true), function () { return '(UTC+06:00) Бишкек'; });
  nowFn('CURRENT_TIMEZONE_ID', TY.str(128), function () { return 'Central Asia Standard Time'; });

  function parts(name, count, tname, type, make) {
    redef(name, count, count, function (a, n) {
      var fs = a.map(intFn), sc = null, t = type();
      if (/DATETIME2|OFFSET|^TIME/.test(name)) { var last = a[count - 1]; if (!last.isConst || last.fn() === null) throw err(10760, 'Недопустимый аргумент масштаба. Допустимые выражения для аргумента масштаба типа данных ' + tname + ' — целочисленные константы и выражения с целочисленными константами.', n.line); sc = last.fn(); if (sc < 0 || sc > 7) throw err(10760, 'Недопустимый аргумент масштаба для типа данных ' + tname + '.', n.line); t.s = sc; }
      return {
        type: t, fn: function (ctx) {
          var v = fs.map(function (f) { return f(ctx); }); if (v.some(function (x) { return x === null; })) return null;
          var r = make(v, sc); if (r === null) throw err(289, 'Не удается создать тип данных ' + tname + ': некоторые аргументы имеют недопустимые значения.', n.line);
          return r;
        }
      };
    });
  }
  function dt(y, m, d, h, mi, s, ms, from) { return m < 1 || m > 12 || d < 1 || y < from || y > 9999 || d > T.daysInMonth(y, m) || h < 0 || h > 23 || mi < 0 || mi > 59 || s < 0 || s > 59 || ms < 0 || ms > 999 ? null : T.mkDate(y, m, d, h, mi, s, Math.floor(ms)); }
  function frac(f, sc) { return sc ? (f >= Math.pow(10, sc) ? -1 : f * Math.pow(10, 3 - sc)) : f === 0 ? 0 : -1; }
  parts('DATETIMEFROMPARTS', 7, 'datetime', TY.datetime, function (v) { return dt(v[0], v[1], v[2], v[3], v[4], v[5], v[6], 1753); });
  parts('SMALLDATETIMEFROMPARTS', 5, 'smalldatetime', function () { return { kind: 'datetime', sub: 'smalldatetime' }; }, function (v) { return v[0] > 2079 ? null : dt(v[0], v[1], v[2], v[3], v[4], 0, 0, 1900); });
  parts('DATETIME2FROMPARTS', 8, 'datetime2', TY.datetime2, function (v, sc) { return dt(v[0], v[1], v[2], v[3], v[4], v[5], frac(v[6], sc), 1); });
  parts('TIMEFROMPARTS', 5, 'time', TY.time, function (v, sc) { return dt(1900, 1, 1, v[0], v[1], v[2], frac(v[3], sc), 1); });
  parts('DATETIMEOFFSETFROMPARTS', 10, 'datetimeoffset', TY.dto, function (v, sc) { var o = v[7] * 60 + v[8], r = dt(v[0], v[1], v[2], v[3], v[4], v[5], frac(v[6], sc), 1); return r === null || Math.abs(o) > 840 || Math.abs(v[8]) > 59 || v[7] * v[8] < 0 ? null : new Dto(r - o * 60000, o); });

  def('DATE_BUCKET', 2, 3, function (a, n, C) {
    var t = a[1].type, num = intFn(a[0]), f, o, part = n.datepart;
    if (!T.isDateT(t) && t.kind !== 'dto') throw hint(badArg(t, 3, 'date_bucket', n.line), 'Дату передают типом даты, а не строкой: CAST(\'20260315\' AS date).');
    if (!/^(year|quarter|month|week|day|hour|minute|second|millisecond)$/.test(part)) throw err(9810, 'Тип данных ' + T.typeName(t) + ' не поддерживает часть даты ' + part + ' в функции date_bucket.', n.line);
    if (/^(hour|minute|second|millisecond)$/.test(part) ? t.kind === 'date' : t.kind === 'time') throw err(9810, 'Тип данных ' + T.typeName(t) + ' не поддерживает часть даты ' + part + ' в функции date_bucket.', n.line);
    f = dateFn(a[1], C, 'datetime'); o = a[2] ? dateFn(a[2], C, 'datetime') : function () { return D1900; };
    var step = { week: 7 * DAY, day: DAY, hour: 3600000, minute: 60000, second: 1000, millisecond: 1 }[part], months = { year: 12, quarter: 3, month: 1 }[part];
    return {
      type: t, fn: function (ctx) {
        var k = num(ctx), v = f(ctx), z = o(ctx), r; if (k === null || v === null || z === null) return null;
        if (k <= 0) throw err(9834, 'В функцию date_bucket передано недопустимое значение ширины контейнера. Допускаются только положительные значения.', n.line);
        if (step) r = z + Math.floor((v - z) / (step * k)) * step * k;
        else { var q = Math.floor(T.dateDiff('month', z, v) / (months * k)); r = T.addMonths(z, q * months * k); if (r > v) r = T.addMonths(z, (q - 1) * months * k); }
        if (t.kind === 'dto') { var off = a[1].fn(ctx).o; return new Dto(r - off * 60000, off); }
        return r;
      }
    };
  });

  /* ---------- часовые пояса ---------- */
  // Имя пояса в SQL Server (Windows) → пояс IANA и смещение на случай, если браузер его не знает
  var ZONES = {
    'UTC': ['UTC', 0], 'GMT Standard Time': ['Europe/London', 0], 'W. Europe Standard Time': ['Europe/Berlin', 60], 'Central Europe Standard Time': ['Europe/Budapest', 60], 'Central European Standard Time': ['Europe/Warsaw', 60], 'Romance Standard Time': ['Europe/Paris', 60],
    'E. Europe Standard Time': ['Europe/Chisinau', 120], 'FLE Standard Time': ['Europe/Kiev', 120], 'GTB Standard Time': ['Europe/Bucharest', 120], 'Israel Standard Time': ['Asia/Jerusalem', 120], 'Egypt Standard Time': ['Africa/Cairo', 120], 'Kaliningrad Standard Time': ['Europe/Kaliningrad', 120],
    'Turkey Standard Time': ['Europe/Istanbul', 180], 'Belarus Standard Time': ['Europe/Minsk', 180], 'Russian Standard Time': ['Europe/Moscow', 180], 'Arab Standard Time': ['Asia/Riyadh', 180], 'Iran Standard Time': ['Asia/Tehran', 210], 'Arabian Standard Time': ['Asia/Dubai', 240], 'Azerbaijan Standard Time': ['Asia/Baku', 240], 'Caucasus Standard Time': ['Asia/Yerevan', 240], 'Georgian Standard Time': ['Asia/Tbilisi', 240], 'Russia Time Zone 3': ['Europe/Samara', 240],
    'West Asia Standard Time': ['Asia/Tashkent', 300], 'Ekaterinburg Standard Time': ['Asia/Yekaterinburg', 300], 'Pakistan Standard Time': ['Asia/Karachi', 300], 'Qyzylorda Standard Time': ['Asia/Qyzylorda', 300], 'India Standard Time': ['Asia/Kolkata', 330], 'Nepal Standard Time': ['Asia/Kathmandu', 345], 'Central Asia Standard Time': ['Asia/Bishkek', 360], 'Bangladesh Standard Time': ['Asia/Dhaka', 360], 'Omsk Standard Time': ['Asia/Omsk', 360],
    'SE Asia Standard Time': ['Asia/Bangkok', 420], 'N. Central Asia Standard Time': ['Asia/Novosibirsk', 420], 'North Asia Standard Time': ['Asia/Krasnoyarsk', 420], 'China Standard Time': ['Asia/Shanghai', 480], 'North Asia East Standard Time': ['Asia/Irkutsk', 480], 'Singapore Standard Time': ['Asia/Singapore', 480], 'Tokyo Standard Time': ['Asia/Tokyo', 540], 'Korea Standard Time': ['Asia/Seoul', 540], 'Yakutsk Standard Time': ['Asia/Yakutsk', 540], 'AUS Eastern Standard Time': ['Australia/Sydney', 600], 'Vladivostok Standard Time': ['Asia/Vladivostok', 600], 'New Zealand Standard Time': ['Pacific/Auckland', 720],
    'E. South America Standard Time': ['America/Sao_Paulo', -180], 'Atlantic Standard Time': ['America/Halifax', -240], 'Eastern Standard Time': ['America/New_York', -300], 'Central Standard Time': ['America/Chicago', -360], 'Mountain Standard Time': ['America/Denver', -420], 'Pacific Standard Time': ['America/Los_Angeles', -480], 'Alaskan Standard Time': ['America/Anchorage', -540], 'Hawaiian Standard Time': ['Pacific/Honolulu', -600]
  };
  var zoneOf = memo(100, function (name) {
    var l = name.trim().toLowerCase(), k = Object.keys(ZONES).filter(function (z) { return z.toLowerCase() === l; })[0]; if (!k) return null;
    var z = ZONES[k], f = null; try { f = new Intl.DateTimeFormat('en-US', { timeZone: z[0], hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); } catch (e) { f = null; }
    return { name: k, off: function (u) { if (!f) return z[1]; var p = {}; f.formatToParts(new Date(u)).forEach(function (x) { p[x.type] = +x.value; }); return Math.round((T.mkDate(p.year, p.month, p.day, p.hour, p.minute, p.second) - Math.floor(u / 1000) * 1000) / 60000); } };
  });
  T.timeZones = function (utc) { return Object.keys(ZONES).sort().map(function (k) { var z = zoneOf(k), o = z.off(utc); return { name: k, offset: offStr(o), dst: o > ZONES[k][1] ? 1 : 0 }; }); };       // для sys.time_zone_info
  T.EXPR.attz = function (n, C) {
    var a = val(n.expr, C), z = strFn(val(n.zone, C)), t = a.type;
    if (t.kind !== 'dto' && t.kind !== 'datetime') throw hint(err(8116, 'Тип данных аргумента ' + T.typeName(t) + ' недопустим для аргумента 1 функции AT TIME ZONE.', n.line), 'AT TIME ZONE работает с datetime, datetime2, smalldatetime и datetimeoffset. Дату приведите: CAST(d AS datetime2).');
    return {
      type: TY.dto(t.kind === 'dto' ? t.s : t.sub === 'datetime2' ? t.s : t.sub ? 0 : 3), fn: function (ctx) {
        var v = a.fn(ctx), name = z(ctx); if (v === null || name === null) return null;
        var zone = zoneOf(name); if (!zone) throw hint(err(9820, 'Недопустимый параметр часового пояса "' + name + '", указанный в предложении AT TIME ZONE.', n.line), 'Имена поясов — как в Windows: \'UTC\', \'Central Asia Standard Time\' (Бишкек), \'Russian Standard Time\' (Москва), \'West Asia Standard Time\' (Ташкент).');
        if (t.kind === 'dto') return new Dto(v.u, zone.off(v.u));
        var o = zone.off(v - zone.off(v) * 60000); return new Dto(v - o * 60000, o);
      }
    };
  };
  function offArg(a, name, line) {
    var t = a.type, f = a.fn;
    if (t.kind === 'int') return function (ctx) { var v = f(ctx); if (v !== null && Math.abs(v) > 840) throw err(9812, 'Часовой пояс, указанный для встроенной функции ' + name + ', недопустим.', line); return v; };
    var s = strFn(a);
    return function (ctx) { var v = s(ctx); if (v === null) return null; var m = /^\s*([+-])(\d{1,2}):(\d{2})\s*$/.exec(v), o = m && (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]); if (!m || Math.abs(o) > 840) throw err(9812, 'Часовой пояс, указанный для встроенной функции ' + name + ', недопустим.', line); return o; };
  }
  function asDto(a, C) { var t = a.type, to = TY.dto(t.kind === 'dto' || t.sub === 'datetime2' ? t.s : 7), s = C.session; return { type: to, fn: function (ctx) { var v = a.fn(ctx); return v === null ? null : convert(v, t, to, { settings: s.settings }); } }; }
  def('SWITCHOFFSET', 2, 2, function (a, n, C) { var d = asDto(a[0], C), o = offArg(a[1], 'switchoffset', n.line); return { type: d.type, fn: function (ctx) { var v = d.fn(ctx), k = o(ctx); return v === null || k === null ? null : new Dto(v.u, k); } }; });
  def('TODATETIMEOFFSET', 2, 2, function (a, n, C) { var d = asDto(a[0], C), o = offArg(a[1], 'todatetimeoffset', n.line); return { type: d.type, fn: function (ctx) { var v = d.fn(ctx), k = o(ctx); return v === null || k === null ? null : new Dto(v.u + v.o * 60000 - k * 60000, k); } }; });

  /* ---------- PARSE ---------- */
  var CULTURE = { 'ru-ru': ['dmy', ' ', ','], 'ky-kg': ['dmy', ' ', ','], 'kk-kz': ['dmy', ' ', ','], 'de-de': ['dmy', '.', ','], 'fr-fr': ['dmy', ' ', ','], 'en-gb': ['dmy', ',', '.'], 'en-us': ['mdy', ',', '.'], 'ja-jp': ['ymd', ',', '.'], 'zh-cn': ['ymd', ',', '.'] };
  redef('PARSE,TRY_PARSE', 1, 2, function (a, n, C) {
    var s = strFn(a[0]), cf = a[1] ? strFn(a[1]) : null, to = n.dtype, sess = C.session, soft = n.name === 'TRY_PARSE';
    if (!(T.isNum(to) && to.kind !== 'bit') && !T.isDateT(to) && to.kind !== 'dto') throw hint(err(10761, 'Недопустимый тип данных ' + T.typeName(to) + ' в функции ' + n.name + '.', n.line), 'PARSE превращает строку только в число или дату. Для остальных типов есть CAST и CONVERT.');
    return {
      type: to, fn: function (ctx) {
        var x = s(ctx), cn = cf ? cf(ctx) : sess.settings.language === 'russian' ? 'ru-RU' : 'en-US', c; if (x === null || cn === null) return null;
        c = CULTURE[cn.toLowerCase()]; if (!c) throw err(9818, 'Параметр языка и региональных параметров "' + cn + '", указанный в вызове функции, не поддерживается.', n.line);
        try {
          var y = x.trim();
          if (T.isNum(to)) {
            y = y.replace(/\s|[$€£¥₽]|сом|KGS|USD/g, ''); if (c[1] !== ' ') y = y.split(c[1]).join(''); y = y.replace(c[2], '.');
            if (/^\(.*\)$/.test(y)) y = '-' + y.slice(1, -1);
            if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(y)) throw bad241();
            return to.kind === 'float' ? parseFloat(y) : convert(y, NVMAX, to.kind === 'int' ? TY.dec(38, 0) : to, {});
          }
          return convert(textDate(y), NVMAX, to, { settings: copy(sess.settings, { dateformat: c[0] }) });
        } catch (e) { if (soft) return null; throw err(9819, 'Ошибка при преобразовании строкового значения "' + x + '" в тип данных ' + T.typeName(to) + ' с использованием языка и региональных параметров "' + cn + '".', n.line); }
      }
    };
  });
  function textDate(s) {        // «Понедельник, 13 декабря 2026 г.», «December 13, 2026» → 20261213
    var N = T.names, m = /^(?:[^\d\s,]+,\s*)?(\d{1,2})\s+([^\d\s.,]+)[.,]?\s+(\d{4})(?:\s*г\.?)?(\s+[\d:. APMapm]+)?$/.exec(s), t;
    if (!m) { m = /^(?:[^\d\s,]+,\s*)?([^\d\s.,]+)[.]?\s+(\d{1,2}),?\s+(\d{4})(\s+[\d:. APMapm]+)?$/.exec(s); if (m) m = [m[0], m[2], m[1], m[3], m[4]]; }
    if (!m) return s;
    t = m[2].toLowerCase();
    for (var i = 0; i < 12; i++) if ([N.MONTH_EN[i], N.MON_EN[i], N.MONTH_RU[i], N.MONTH_RU_GEN[i], N.MON_RU[i]].some(function (x) { return x.toLowerCase() === t; })) return m[3] + T.p2(i + 1) + T.p2(+m[1]) + (m[4] || '');
    return s;
  }

  /* ---------- сравнение без NULL ---------- */
  T.EXPR.isdist = function (n, C) {
    var L = val(n.left, C), R = val(n.right, C), nl = L.type.kind === 'null' || R.type.kind === 'null', co = nl ? null : X.coerce([L, R], C, n.line), f = nl ? L.fn : co.fns[0], g = nl ? R.fn : co.fns[1], same = !!n.not, cf = co && X.comparer(co.kind);
    return { type: BOOL, fn: function (ctx) { var x = f(ctx), y = g(ctx), eq = x === null || y === null ? x === y : cf(x, y) === 0; return eq === same; } };
  };

  /* ---------- сведения о сервере и типах ---------- */
  function fixed(v, t) { return { type: t, fn: function () { return v; } }; }
  var SYSN = TY.str(128, true);
  // Кто выполняет запрос — без скобок: CURRENT_USER, SYSTEM_USER… Имена берутся у функций из tsql-ddl.js
  [['SYSTEM_USER', 'SUSER_SNAME'], ['CURRENT_USER', 'USER_NAME'], ['SESSION_USER', 'USER_NAME'], ['USER', 'USER_NAME']].forEach(function (p) { if (FN[p[1]]) addFn(p[0], 0, 0, function (a, n, C) { return FN[p[1]].compile([], n, C); }); });
  addFn('HOST_ID', 0, 0, function () { return fixed('4242', TY.str(10)); });
  addFn('GETANSINULL', 0, 1, function () { return fixed(1, TY.int()); });
  var SRV = { PRODUCTVERSION: '16.0.4165.4', PRODUCTMAJORVERSION: '16', PRODUCTMINORVERSION: '0', PRODUCTLEVEL: 'RTM', EDITION: 'Учебный движок SQL-Study', ENGINEEDITION: 3, SERVERNAME: 'SQL-KURS', MACHINENAME: 'SQL-KURS', COLLATION: 'Cyrillic_General_CI_AS', ISCLUSTERED: 0, ISINTEGRATEDSECURITYONLY: 0, ISFULLTEXTINSTALLED: 0, ISHADRENABLED: 0, ISSINGLEUSER: 0, LCID: 1049 };
  addFn('SERVERPROPERTY', 1, 1, function (a) { var f = strFn(a[0]); return { type: TY.variant(), fn: function (ctx) { var k = f(ctx), v = k === null ? undefined : SRV[k.toUpperCase()]; return v === undefined ? null : new Variant(typeof v === 'number' ? TY.int() : SYSN, v); } }; });
  // Размеры и точность типа — для sys.columns и INFORMATION_SCHEMA.COLUMNS (T.declaredType, tsql-catalog.js)
  T.typeInfo = function (t) {
    var k = t.kind, i = INTSIZE[t.sub || 'int'], x = K[k], dt2 = t.sub === 'datetime2', frac = t.s < 3 ? 0 : t.s < 5 ? 1 : 2;
    var prec = k === 'decimal' ? t.p : k === 'int' ? { 1: 3, 2: 5, 4: 10, 8: 19 }[i] : k === 'float' ? (t.nm ? 24 : 53) : null;
    return {
      name: k === 'decimal' ? t.nm || 'decimal' : T.typeName(t), len: k === 'str' ? t.len : x && x.charLen ? x.charLen(t) : null,
      bytes: k === 'str' ? (t.len < 0 ? -1 : t.len * (t.n ? 2 : 1)) : x ? x.bytes(t) : k === 'time' ? 3 + frac : dt2 ? 6 + frac : dataLen('', t),
      prec: prec, scale: k === 'decimal' ? t.s : k === 'int' ? 0 : null,
      sysPrec: prec || (k === 'dto' || dt2 ? (dt2 ? 19 : 26) + (t.s ? t.s + 1 : 0) : k === 'time' ? 8 + (t.s ? t.s + 1 : 0) : t.sub === 'smalldatetime' ? 16 : { datetime: 23, date: 10, bit: 1 }[k] || 0),
      sysScale: k === 'decimal' || k === 'time' || k === 'dto' || dt2 ? t.s : k === 'datetime' && !t.sub ? 3 : 0
    };
  };
  if (T.declaredType) (function (base) {       // tsql-catalog.js: описание столбца с новым типом
    T.declaredType = function (c) {
      var d = base(c), t = c.type, i;
      if (!K[t.kind] && t.kind !== 'time' && !(t.kind === 'datetime' && t.sub) && !(t.kind === 'decimal' && t.nm)) return d;
      i = T.typeInfo(t); i.name = t.nm === 'timestamp' || !d.name ? i.name : d.name; return i;
    };
    var text = T.declText;
    T.declText = function (c) { return K[c.type.kind] || c.type.sub === 'datetime2' ? T.typeFull(c.type) : text(c); };
  })(T.declaredType);
  if (T.TYPE_ID) T.TYPE_ID.json = 244;
  def('SQL_VARIANT_PROPERTY', 2, 2, function (a, n) {
    var f = a[0].fn, t0 = a[0].type, p = strFn(a[1]);
    return {
      type: TY.variant(), fn: function (ctx) {
        var v = f(ctx), k = p(ctx), t = t0; if (v === null || k === null) return null; if (t.kind === 'variant') { t = v.t; v = v.v; }
        function int(x) { return x === null ? null : new Variant(TY.int(), x); }
        switch (k.toLowerCase()) {
          case 'basetype': return new Variant(SYSN, T.typeName(t));
          case 'precision': return int(t.kind === 'decimal' ? t.p : t.kind === 'int' ? { tinyint: 3, smallint: 5, int: 10, bigint: 19 }[t.sub || 'int'] : { float: 53, date: 10, time: 16, bit: 1 }[t.kind] || (t.kind === 'datetime' ? (t.sub === 'datetime2' ? 20 + t.s : t.sub ? 16 : 23) : 0));
          case 'scale': return int(t.kind === 'decimal' || t.kind === 'time' || t.kind === 'dto' || t.sub === 'datetime2' ? t.s : t.kind === 'datetime' && !t.sub ? 3 : 0);
          case 'maxlength': return int(t.kind === 'str' ? (t.n ? t.len * 2 : t.len) : t.kind === 'binary' ? t.len : dataLen(v, t));
          case 'totalbytes': return int(dataLen(v, t) + (t.kind === 'str' ? 8 : t.kind === 'decimal' || t.kind === 'binary' ? 4 : 2));
          case 'collation': return t.kind === 'str' ? new Variant(SYSN, 'Cyrillic_General_CI_AS') : null;
        }
        return null;
      }
    };
  });
  [['@@MAX_PRECISION', 38, TY.int('tinyint')], ['@@TEXTSIZE', 2147483647, TY.int()], ['@@TIMETICKS', 31250, TY.int()], ['@@REMSERVER', null, SYSN],
    ['@@CONNECTIONS', 1, TY.int()], ['@@CPU_BUSY', 1, TY.int()], ['@@IDLE', 1000, TY.int()], ['@@IO_BUSY', 1, TY.int()], ['@@PACK_RECEIVED', 10, TY.int()], ['@@PACK_SENT', 10, TY.int()], ['@@PACKET_ERRORS', 0, TY.int()], ['@@TOTAL_ERRORS', 0, TY.int()], ['@@TOTAL_READ', 0, TY.int()], ['@@TOTAL_WRITE', 0, TY.int()]].forEach(function (p) { T.SYSVARS[p[0]] = function () { return fixed(p[1], p[2]); }; });
  T.SYSVARS['@@DBTS'] = function (S) { return { type: TY.binary(8), fn: function () { return T.rowversion(S.db.rowver || 2000); } }; };
  // Есть в SQL Server, но браузеру не под силу: понятная ошибка вместо «нет такой функции»
  'COMPRESS DECOMPRESS ENCRYPTBYKEY DECRYPTBYKEY ENCRYPTBYCERT DECRYPTBYCERT ENCRYPTBYASYMKEY DECRYPTBYASYMKEY DECRYPTBYKEYAUTOCERT DECRYPTBYKEYAUTOASYMKEY SIGNBYCERT SIGNBYASYMKEY VERIFYSIGNEDBYCERT VERIFYSIGNEDBYASYMKEY CERTENCODED CERTPRIVATEKEY CERTPROPERTY CERT_ID ASYMKEY_ID ASYMKEYPROPERTY KEY_ID KEY_GUID KEY_NAME SYMKEYPROPERTY VECTOR_DISTANCE VECTOR_NORM VECTOR_NORMALIZE VECTORPROPERTY VECTOR_SEARCH AI_GENERATE_EMBEDDINGS AI_GENERATE_CHUNKS OPENXML OPENROWSET OPENQUERY OPENDATASOURCE COLLATIONPROPERTY TERTIARY_WEIGHTS CONNECTIONPROPERTY TEXTPTR TEXTVALID GET_FILESTREAM_TRANSACTION_CONTEXT ASSEMBLYPROPERTY'.split(' ').forEach(function (k) { T.NOFN[k] = notHere('Функция ' + k); });

  /* ================= Агрегаты ================= */
  function sumLike(t, line, name) { if (!T.isNum(t) || t.kind === 'bit') throw err(8117, 'Тип данных операнда ' + T.typeName(t) + ' недопустим для оператора ' + name.toLowerCase() + '.', line); return t; }
  T.XAGG.APPROX_COUNT_DISTINCT = { type: function () { return TY.int('bigint'); }, calc: function (v, t, kind) { var s = new Set(); v.forEach(function (x) { s.add(T.keyOf(x, kind)); }); return s.size; } };
  T.XAGG.CHECKSUM_AGG = { over: true, type: function (t, line, name) { if (t.kind !== 'int') throw err(8117, 'Тип данных операнда ' + T.typeName(t) + ' недопустим для оператора ' + name.toLowerCase() + '.', line); return TY.int(); }, calc: function (v) { return v.length ? v.reduce(function (a, b) { return a ^ b; }, 0) : null; } };
  T.XAGG.PRODUCT = { over: true, type: function (t, line, name) { t = sumLike(t, line, name); return t.kind === 'decimal' ? TY.dec(38, t.s) : t.kind === 'float' ? TY.float() : t.sub === 'bigint' ? TY.int('bigint') : TY.int(); }, calc: function (v, t) { if (!v.length) return null; var r = v.reduce(function (a, b) { return a * b; }, 1); if (t.kind === 'int' && t.sub !== 'bigint' && Math.abs(r) > 2147483647) throw err(8115, 'Ошибка арифметического переполнения при преобразовании выражения к типу данных int.'); return t.kind === 'decimal' ? T.roundHalfAway(r, t.s) : r; } };
  // APPROX_PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY x) — здесь считается точно
  ['APPROX_PERCENTILE_CONT', 'APPROX_PERCENTILE_DISC'].forEach(function (name) {
    T.XAGG[name] = {
      type: function (t) { return t; }, prepare: function (d, n, C) {
        if (n.args.length !== 1) throw err(174, 'Функции ' + name.toLowerCase() + ' требуется 1 аргументов.', n.line);
        if (!n.withinGroup || n.withinGroup.length !== 1) throw err(10754, 'Функция "' + name.toLowerCase() + '" должна иметь предложение WITHIN GROUP.', n.line);
        var p = val(n.args[0], C), o = val(n.withinGroup[0].expr, C), desc = n.withinGroup[0].desc, cont = /CONT$/.test(name); sumLike(o.type, n.line, name);
        d.type = cont ? TY.float() : o.type;
        d.compute = function (rows, rc) {
          var v = []; rows.forEach(function (r) { rc.row = r; var x = o.fn(rc); if (x !== null) v.push(Number(x)); }); if (!v.length) return null;
          v.sort(function (a, b) { return desc ? b - a : a - b; }); var q = p.fn(rc); if (q === null || q < 0 || q > 1) throw err(10761, 'Значение процентиля должно быть в диапазоне от 0 до 1.', n.line);
          if (!cont) return v[Math.max(0, Math.ceil(q * v.length - 1e-12) - 1)];
          var i = q * (v.length - 1), lo = Math.floor(i); return lo === i ? v[lo] : v[lo] + (v[lo + 1] - v[lo]) * (i - lo);
        };
      }
    };
  });
  ['JSON_ARRAYAGG', 'JSON_OBJECTAGG'].forEach(function (name) {
    var obj = name === 'JSON_OBJECTAGG';
    T.XAGG[name] = {
      type: function (t) { return t; }, prepare: function (d, n, C) {
        if (n.args.length !== (obj ? 2 : 1)) throw err(174, 'Функции ' + name.toLowerCase() + ' требуется 1 аргументов.', n.line);
        var k = obj ? strFn(val(n.args[0], C)) : null, v = val(n.args[obj ? 1 : 0], C), keep = n.nulls === 'null', ord = (n.withinGroup || []).map(function (o) { var c = val(o.expr, C); return { fn: c.fn, kind: X.kOf(c, C, n.line), desc: o.desc }; });
        d.type = returningType(n); d.json = true;
        d.compute = function (rows, rc) {
          var out = [];
          if (ord.length) rows = rows.map(function (r, i) { rc.row = r; return { r: r, i: i, k: ord.map(function (o) { return o.fn(rc); }) }; }).sort(function (a, b) { for (var q = 0; q < ord.length; q++) { var x = a.k[q], y = b.k[q], c = x === null ? (y === null ? 0 : -1) : y === null ? 1 : T.cmpVal(x, y, ord[q].kind); if (c) return ord[q].desc ? -c : c; } return a.i - b.i; }).map(function (x) { return x.r; });
          rows.forEach(function (r) { rc.row = r; var x = v.fn(rc), key; if (x === null && !keep) return; if (obj) { key = k(rc); if (key === null) throw err(13638, 'Имя свойства в функции JSON_OBJECTAGG не может быть NULL.', n.line); } out.push((obj ? jstr(key) + ':' : '') + jval(x, v.type, v.json)); });
          return obj ? '{' + out.join(',') + '}' : '[' + out.join(',') + ']';
        };
      }
    };
  });
  Object.keys(T.XAGG).forEach(function (k) { T.AGG[k] = 1; });

  /* ================= Подсказки к новым ошибкам ================= */
  var explain = T.explain, HINTS = {
    305: 'XML нельзя сравнивать, сортировать и группировать целиком. Достаньте нужное значение: x.value(\'(/путь)[1]\', \'nvarchar(50)\') — или приведите к тексту: CAST(x AS nvarchar(max)).', 421: 'Уберите DISTINCT или приведите столбец к тексту: CAST(x AS nvarchar(max)).', 249: 'Приведите столбец к тексту: GROUP BY CAST(x AS nvarchar(max)).',
    493: 'Столбец nodes() — это указатель на узел, а не значение. Возьмите из него данные: c.value(\'@id\', \'int\') или c.query(\'.\').', 13636: 'JSON целиком не сравнивают. Достаньте значение: JSON_VALUE(j, \'$.id\').',
    9809: 'Для двоичных данных в CONVERT есть стили 0 (символы как байты), 1 (текст вида 0x4A6F) и 2 (то же без 0x).', 9438: 'Объявление <?xml …?> должно стоять самым первым, без пробелов и переводов строки перед ним.', 6354: 'Увеличьте длину: CAST(x AS nvarchar(max)).',
    4123: 'Если окно описано в WINDOW, в OVER можно добавить только то, чего в нём нет.', 6810: 'Дайте столбцам разные имена через AS или добавьте ELEMENTS.', 13608: 'Проверьте имя ключа: регистр букв важен.', 9812: 'Смещение пишут строкой \'+06:00\' или числом минут: 360.'
  };
  T.explain = function (e) { return explain(e) || (e && HINTS[e.number]) || ''; };
})(typeof window !== 'undefined' ? window : globalThis);
