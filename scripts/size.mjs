import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { buildSync } from 'esbuild';
const r = buildSync({ entryPoints: ['src/index.ts'], bundle: true, minify: true, format: 'esm', target: 'es2019', charset: 'utf8', write: false });
const code = r.outputFiles[0].contents;
console.log(`minified ${(code.length / 1024).toFixed(1)}KB, gzip ${(gzipSync(code).length / 1024).toFixed(1)}KB`);
void readFileSync;
