import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addBusinessDays, fromLunar, isBusinessDay, isHoliday, parse, publicHolidays, toLunar } from '../src/index';
import { fmt } from './helpers';

const subs = (y: number) => publicHolidays(y, { knownExtraHolidays: false }).filter((h) => h.substitute).map((h) => h.date.slice(5));

test('대체공휴일: 실제 달력과 대조 (2021~2028)', () => {
  assert.deepEqual(subs(2021), ['08-16', '10-04', '10-11']);
  assert.deepEqual(subs(2022), ['09-12', '10-10']);
  assert.deepEqual(subs(2023), ['01-24', '05-29']);
  assert.deepEqual(subs(2024), ['02-12', '05-06']);
  assert.deepEqual(subs(2025), ['03-03', '05-06', '10-08']); // 어린이날=부처님 오신 날 → 하루
  assert.deepEqual(subs(2026), ['03-02', '05-25', '08-17', '10-05']); // 현충일(토)·추석(토 포함)은 없음
  assert.deepEqual(subs(2027), ['02-09', '05-03', '07-19', '08-16', '10-04', '10-11', '12-27']);
  assert.deepEqual(subs(2028), ['10-05']); // 추석 연휴와 개천절 겹침
});

test('2026년 공휴일 전체 (노동절·제헌절 포함, 지방선거)', () => {
  const list = publicHolidays(2026).map((h) => h.date.slice(5));
  assert.deepEqual(list, [
    '01-01', '02-16', '02-17', '02-18', '03-01', '03-02', '05-01', '05-05', '05-24', '05-25', '06-03', '06-06',
    '07-17', '08-15', '08-17', '09-24', '09-25', '09-26', '10-03', '10-05', '10-09', '12-25',
  ]);
  assert.equal(publicHolidays(2025).some((h) => h.date === '2025-05-01'), false); // 노동절은 2026년부터
  assert.equal(publicHolidays(2025).some((h) => h.date === '2025-07-17'), false); // 제헌절은 2008~2025 공휴일 아님
});

test('추가 휴일 옵션', () => {
  assert.equal(isHoliday('2026-12-24'), false);
  assert.equal(isHoliday('2026-12-24', { extraHolidays: ['2026-12-24'] }), true);
  assert.equal(isHoliday('2026-06-03'), true);
  assert.equal(isHoliday('2026-06-03', { knownExtraHolidays: false }), false);
});

test('영업일', () => {
  assert.equal(isBusinessDay('2026-12-25'), false);
  assert.equal(isBusinessDay('2026-12-24'), true);
  const d = addBusinessDays(new Date('2026-12-22T10:00:00+09:00'), 3);
  assert.equal(d.toISOString(), '2026-12-28T01:00:00.000Z');
  const back = addBusinessDays(new Date('2026-12-28T10:00:00+09:00'), -3);
  assert.equal(back.toISOString(), '2026-12-22T01:00:00.000Z');
});

test('음력 변환 함수', () => {
  assert.deepEqual(toLunar('2026-12-22'), { year: 2026, month: 11, day: 14, leap: false });
  assert.deepEqual(toLunar('2025-07-25'), { year: 2025, month: 6, day: 1, leap: true });
  assert.equal(fromLunar(2026, 8, 15)?.toISOString(), '2026-09-25T03:00:00.000Z');
  assert.equal(fromLunar(2026, 6, 1, { leap: true }), null);
});

test('표현: 대체공휴일·다음 공휴일·영업일', () => {
  const ref = new Date('2026-12-22T10:00:00+09:00');
  const one = (t: string, o = {}) => parse(t, { ref, ...o }).map(fmt).join(' | ');
  assert.equal(one('대체공휴일'), '2027-02-09');
  assert.equal(one('추석 대체공휴일'), '2028-10-05');
  assert.equal(parse('설 대체공휴일', ref)[0].text, '설 대체공휴일');
  assert.equal(one('다음 공휴일'), '2026-12-25');
  assert.equal(one('다음 영업일'), '2026-12-23');
  assert.equal(one('3영업일 후'), '2026-12-28');
  assert.equal(one('영업일 기준 3일 뒤'), '2026-12-28');
  assert.equal(one('영업일 기준 3일 뒤', { extraHolidays: ['2026-12-24'] }), '2026-12-29');
  assert.equal(one('영업일로 5일 뒤 오후 2시'), '2026-12-30 14:00');
  assert.equal(one('영업일 3일 이내'), '2026-12-22 10:00 ~ 2026-12-28');
});
