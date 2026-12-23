// CommonJS(require)용 타입 선언 만들기: dist/*.d.ts를 *.d.cts로 복사하고
// 파일 사이의 './x.js' 경로를 './x.cjs'로 바꾼다 (TypeScript가 './x.d.cts'를 찾는다)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../dist/', import.meta.url);
let n = 0;
for (const name of readdirSync(dir)) {
  if (!name.endsWith('.d.ts')) continue;
  const text = readFileSync(new URL(name, dir), 'utf8').replace(/(['"]\.\/[\w-]+)\.js(['"])/g, '$1.cjs$2');
  writeFileSync(new URL(name.replace(/\.d\.ts$/, '.d.cts'), dir), text);
  n++;
}
if (!n) throw new Error('dist에 .d.ts가 없음');
console.log(`d.cts ${n}개`);
