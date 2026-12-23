import { parse } from '../src/index';
import { fmt } from '../test/helpers';
import { BORDERLINE, NEG_CLEAR, NEG_HARD, POS } from './sentences';

const ref = new Date('2026-12-22T10:00:00+09:00');
const show = (s: string) => {
  const rs = parse(s, ref);
  return { rs, got: rs.length ? rs.map(fmt).join(' | ') : '(없음)', texts: rs.map((r) => r.text).join(', ') };
};

let ok = 0;
const miss: string[] = [];
for (const [s, exp] of POS) {
  const { got } = show(s);
  if (got === exp) ok++;
  else miss.push(`| ${s} | ${exp} | ${got} |`);
}
const fpClear: string[] = [];
for (const s of NEG_CLEAR) {
  const { rs, got, texts } = show(s);
  if (rs.length) fpClear.push(`| ${s} | ${texts} → ${got} |`);
}
const fpHard: string[] = [];
for (const s of NEG_HARD) {
  const { rs, got, texts } = show(s);
  if (rs.length) fpHard.push(`| ${s} | ${texts} → ${got} |`);
}
const border = BORDERLINE.map((s) => {
  const { got, texts } = show(s);
  return `| ${s} | ${texts || '-'} → ${got} |`;
});

const out = [
  `날짜 문장 ${POS.length}개 중 정확히 맞음: ${ok} (${((ok / POS.length) * 100).toFixed(0)}%)`,
  `날짜 없는 문장 ${NEG_CLEAR.length}개 중 잘못 찾음: ${fpClear.length}`,
  `헷갈리는 문장 ${NEG_HARD.length}개 중 잘못 찾음: ${fpHard.length}`,
  '',
  '틀린 날짜 문장:',
  '| 문장 | 기대 | 결과 |',
  '| --- | --- | --- |',
  ...miss,
  '',
  '날짜 없는 문장 오탐:',
  ...fpClear,
  '',
  '헷갈리는 문장 오탐:',
  ...fpHard,
  '',
  '경계 사례:',
  ...border,
].join('\n');
console.log(out);
