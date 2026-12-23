import { parse } from '../src/index';
import { fmt } from '../test/helpers';
import { HOLDOUT_HARD, HOLDOUT_NEG, HOLDOUT_POS } from './holdout';

const ref = new Date('2026-12-22T10:00:00+09:00');
let ok = 0;
const lines: string[] = [];
for (const [s, exp] of HOLDOUT_POS) {
  const rs = parse(s, ref);
  const got = rs.length ? rs.map(fmt).join(' | ') : '(없음)';
  if (got === exp) ok++;
  else lines.push(`| ${s} | ${exp} | ${got} |`);
}
const fp = HOLDOUT_NEG.filter((s) => parse(s, ref).length).map((s) => `| ${s} | ${parse(s, ref).map((r) => r.text + ' → ' + fmt(r)).join(', ')} |`);
const fph = HOLDOUT_HARD.filter((s) => parse(s, ref).length).map((s) => `| ${s} | ${parse(s, ref).map((r) => r.text + ' → ' + fmt(r)).join(', ')} |`);
console.log(`따로 둔 날짜 문장 ${HOLDOUT_POS.length}개 중 맞음: ${ok} (${((ok / HOLDOUT_POS.length) * 100).toFixed(0)}%)`);
console.log(`따로 둔 날짜 없는 문장 ${HOLDOUT_NEG.length}개 중 오탐: ${fp.length}`);
console.log(`따로 둔 헷갈리는 문장 ${HOLDOUT_HARD.length}개 중 오탐: ${fph.length}`);
console.log('\n틀림:\n| 문장 | 기대 | 결과 |\n| --- | --- | --- |\n' + lines.join('\n'));
console.log('\n오탐:\n' + fp.join('\n'));
console.log('\n헷갈리는 문장 오탐:\n' + fph.join('\n'));
