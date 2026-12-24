/* Порядок файлов движка — общий для index.html и инструментов tools/. «?» в начале — файла может не быть */
(function (G) {
  G.ENGINE_FILES = ['core', 'parser', 'funcs', 'exec', 'catalog', 'script', 'run', 'dml', 'ddl', 'json', '?admin', '?partition', '?plan', '?locks'].map(function (n) { return (n[0] === '?' ? '?' : '') + 'js/engine/tsql-' + n.replace('?', '') + '.js'; })
    .concat(['js/engine/bankdb.js', 'js/engine/packs.js']);
})(typeof window !== 'undefined' ? window : globalThis);
