import { parse } from '../src/index';
import { fmt } from '../test/helpers';
import { HOLDOUT2_NEG, HOLDOUT2_POS } from './holdout2';

const ref = new Date('2026-12-22T10:00:00+09:00');
const show = (s: string) => {
  const rs = parse(s, ref);
  return rs.length ? rs.map((r) => fmt(r) + (r.recurrence ? ' ↻ ' + r.recurrence.rrule : '')).join(' | ') : '(없음)';
};
let ok = 0;
const miss: string[] = [];
for (const [s, exp] of HOLDOUT2_POS) {
  const got = show(s);
  if (got === exp) ok++;
  else miss.push(`| ${s} | ${exp} | ${got} |`);
}
const fp = HOLDOUT2_NEG.map((s) => [s, show(s)]).filter(([, g]) => g !== '(없음)');
console.log(`두 번째 따로 둔 문장 ${HOLDOUT2_POS.length}개 중 맞음: ${ok} (${((ok / HOLDOUT2_POS.length) * 100).toFixed(0)}%)`);
console.log(`날짜 없는 문장 ${HOLDOUT2_NEG.length}개 중 오탐: ${fp.length}`);
console.log('\n틀림:\n| 문장 | 기대 | 결과 |\n| --- | --- | --- |\n' + miss.join('\n'));
console.log('\n오탐:\n' + fp.map(([s, g]) => `| ${s} | ${g} |`).join('\n'));
