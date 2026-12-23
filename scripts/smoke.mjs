// 빌드 결과물을 ESM·CJS로 각각 불러 실제로 동작하는지 확인
import { createRequire } from 'node:module';
const ref = new Date('2026-12-22T10:00:00+09:00');
const esm = await import('../dist/index.js');
const cjs = createRequire(import.meta.url)('../dist/index.cjs');
for (const [name, lib] of [['esm', esm], ['cjs', cjs]]) {
  const r = lib.parse('내일 오후 3시에 보자', ref)[0];
  if (r.date().toISOString() !== '2026-12-23T06:00:00.000Z') throw new Error(name + ' 결과가 다름');
  if (lib.describe(r) !== '12월 23일 (수) 오후 3시') throw new Error(name + ' describe');
  const rec = lib.parse('매주 월요일 오전 9시', ref)[0];
  if (rec.recurrence.rrule !== 'FREQ=WEEKLY;BYDAY=MO' || lib.occurrences(rec, { limit: 3 }).length !== 3) throw new Error(name + ' 반복');
  if (lib.fromLunar(2026, 8, 15).toISOString() !== '2026-09-25T03:00:00.000Z') throw new Error(name + ' 음력');
  if (!lib.isHoliday('2026-10-05')) throw new Error(name + ' 대체공휴일');
  if (lib.parse('지금도 생각나', ref).length !== 0 || lib.parse('05:30에 예약', ref)[0].start.get('hour') !== 5) throw new Error(name + ' v0.3');
  console.log(name, 'ok', lib.VERSION);
}
