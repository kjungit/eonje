import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/index';
import { CORPUS, REF } from './corpus';
import { fmt } from './helpers';

let total = 0;
for (const [group, cases] of Object.entries(CORPUS)) {
  test(`표현 목록: ${group} (${cases.length})`, () => {
    const failures: string[] = [];
    for (const [text, exp, extra = {}] of cases) {
      total++;
      const rs = parse(text, new Date(REF));
      const got = rs.length ? rs.map(fmt).join(' | ') : null;
      const problems: string[] = [];
      if (exp === null) {
        if (rs.length) problems.push(`없어야 하는데 찾음: ${got} [${rs.map((r) => r.text).join(', ')}]`);
      } else {
        const want = extra.count ?? 1;
        if (rs.length !== want) problems.push(`결과 ${rs.length}개 (기대 ${want}개): ${got}`);
        else if (got !== exp) problems.push(`${got} (기대 ${exp})`);
        const r = rs[0];
        if (r) {
          if (extra.role !== undefined && r.role !== extra.role) problems.push(`role=${r.role} (기대 ${extra.role})`);
          if (extra.text !== undefined && r.text !== extra.text) problems.push(`text="${r.text}" (기대 "${extra.text}")`);
          if (extra.amb !== undefined) {
            const kinds = r.ambiguities.map((a) => a.kind).sort().join(',');
            if (kinds !== [...extra.amb].sort().join(',')) problems.push(`amb=[${kinds}] (기대 [${extra.amb.join(',')}])`);
          }
          if (extra.role === undefined && r.role && !extra.count) problems.push(`예상 못 한 role=${r.role}`);
        }
      }
      if (problems.length) failures.push(`"${text}": ${problems.join('; ')}`);
    }
    assert.deepEqual(failures, []);
  });
}

test('표현 목록 크기', () => {
  assert.ok(total >= 300, `표현 ${total}개`);
});
