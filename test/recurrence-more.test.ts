// 0.4: 하루 여러 번, 빼는 날("공휴일 제외"), 횟수만 있는 반복("주 3회")
import { test } from 'node:test';
import assert from 'node:assert/strict';
import rrulePkg from 'rrule';
import { describe, isHoliday, occurrences, parse } from '../src/index';
import { fmt } from './helpers';

const { RRule } = rrulePkg as unknown as typeof import('rrule');
const ref = new Date('2026-12-22T10:00:00+09:00'); // 화요일 오전 10시
const kst = (d: Date) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
const occ = (text: string, limit = 5, opts = {}) => occurrences(parse(text, { ref, ...opts })[0], { limit }).map(kst);

// [문장, 찾은 글자, 규칙 설명, RRULE, times, 첫 일정]
const MULTI: Array<[string, string, string, string, string[], string]> = [
  ['매일 9시와 18시', '매일 9시와 18시', '매일 오전 9시·오후 6시', 'FREQ=DAILY;BYHOUR=9,18;BYMINUTE=0', ['09:00', '18:00'], '2026-12-22 18:00'],
  ['매일 아침 8시, 저녁 8시에 약 먹기', '매일 아침 8시, 저녁 8시', '매일 오전 8시·오후 8시', 'FREQ=DAILY;BYHOUR=8,20;BYMINUTE=0', ['08:00', '20:00'], '2026-12-22 20:00'],
  ['매일 오전 9시, 오후 1시, 6시', '매일 오전 9시, 오후 1시, 6시', '매일 오전 9시·오후 1시·오후 6시', 'FREQ=DAILY;BYHOUR=9,13,18;BYMINUTE=0', ['09:00', '13:00', '18:00'], '2026-12-22 13:00'],
  ['매주 월요일 10시와 15시', '매주 월요일 10시와 15시', '매주 월요일 오전 10시·오후 3시', 'FREQ=WEEKLY;BYDAY=MO;BYHOUR=10,15;BYMINUTE=0', ['10:00', '15:00'], '2026-12-28 10:00'],
  ['매주 화요일 8시와 20시', '매주 화요일 8시와 20시', '매주 화요일 오전 8시·오후 8시', 'FREQ=WEEKLY;BYDAY=TU;BYHOUR=8,20;BYMINUTE=0', ['08:00', '20:00'], '2026-12-22 20:00'],
  ['매일 8시 30분, 20시 30분', '매일 8시 30분, 20시 30분', '매일 오전 8시 30분·오후 8시 30분', 'FREQ=DAILY;BYHOUR=8,20;BYMINUTE=30', ['08:30', '20:30'], '2026-12-22 20:30'],
  // 분이 달라 BYHOUR×BYMINUTE로 못 쓰는 조합: rrule에는 시각이 없고 times에 있다
  ['매일 9시와 18시 30분', '매일 9시와 18시 30분', '매일 오전 9시·오후 6시 30분', 'FREQ=DAILY', ['09:00', '18:30'], '2026-12-22 18:30'],
];

test('하루 여러 번: 시각을 한 반복으로 묶는다', () => {
  for (const [text, found, desc, rule, times, first] of MULTI) {
    const rs = parse(text, { ref });
    assert.equal(rs.length, 1, text);
    const r = rs[0];
    assert.equal(r.text, found, text);
    assert.equal(r.recurrence!.text, desc, text);
    assert.equal(r.recurrence!.rrule, rule, text);
    assert.deepEqual(r.recurrence!.times, times, text);
    assert.equal(fmt(r), first, text);
  }
});

test('하루 여러 번: 펼친 날짜가 rrule.js와 같다 (BYHOUR로 쓸 수 있는 조합)', () => {
  for (const [text, , , rule] of MULTI) {
    if (!rule.includes('BYHOUR')) continue;
    const r = parse(text, { ref })[0];
    const ours = occurrences(r, { limit: 30 }).map(kst);
    // rrule.js는 "떠 있는 시각"으로 계산하므로 한국 시각을 UTC 자리에 놓고 비교한다
    const dtstart = new Date(r.start.date().getTime() + 9 * 3600e3);
    const theirs = new RRule({ ...RRule.parseString(rule), dtstart }).all((_d, i) => i < 30).map((d) => d.toISOString().slice(0, 16).replace('T', ' '));
    assert.deepEqual(ours, theirs, text);
  }
});

test('하루 여러 번: 분이 다른 조합도 펼치면 모든 시각이 나온다', () => {
  assert.deepEqual(occ('매일 9시와 18시 30분', 4), ['2026-12-22 18:30', '2026-12-23 09:00', '2026-12-23 18:30', '2026-12-24 09:00']);
});

test('하루 여러 번: 이어 쓴 것이 아니면 묶지 않는다', () => {
  for (const text of ['매일 9시에 출근하고 6시에 퇴근', '매일 9시, 내일 3시', '매일 9시 회의는 3시로 옮김']) {
    const rs = parse(text, { ref });
    assert.equal(rs[0].recurrence!.times, undefined, text);
    assert.equal(rs[0].recurrence!.rrule, 'FREQ=DAILY', text);
  }
});

test('하루 여러 번 + 횟수: 횟수는 일정 하나하나를 센다', () => {
  const r = parse('매일 9시와 18시 5번', { ref })[0];
  assert.equal(r.recurrence!.count, 5);
  assert.deepEqual(occurrences(r, { limit: 99 }).map(kst), ['2026-12-22 18:00', '2026-12-23 09:00', '2026-12-23 18:00', '2026-12-24 09:00', '2026-12-24 18:00']);
});

// [문장, 찾은 글자, 규칙 설명, RRULE, except, 첫 일정]
const EXCEPT: Array<[string, string, string, string, string[] | undefined, string]> = [
  ['매주 금요일 오전 9시, 공휴일 제외', '매주 금요일 오전 9시, 공휴일 제외', '매주 금요일 오전 9시, 공휴일 제외', 'FREQ=WEEKLY;BYDAY=FR', ['holidays'], '2027-01-08 09:00'],
  ['평일 오전 9시 (공휴일 제외)', '평일 오전 9시 (공휴일 제외)', '평일 오전 9시, 공휴일 제외', 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', ['holidays'], '2026-12-23 09:00'],
  ['공휴일 제외하고 매주 금요일 회의', '공휴일 제외하고 매주 금요일', '매주 금요일, 공휴일 제외', 'FREQ=WEEKLY;BYDAY=FR', ['holidays'], '2027-01-08'],
  ['매주 금요일 오후 2시 공휴일은 빼고', '매주 금요일 오후 2시 공휴일은 빼고', '매주 금요일 오후 2시, 공휴일 제외', 'FREQ=WEEKLY;BYDAY=FR', ['holidays'], '2027-01-08 14:00'],
  ['격주 금요일 오후 2시 공휴일 빼고 3월 말까지', '격주 금요일 오후 2시 공휴일 빼고 3월 말', '격주 금요일 오후 2시, 2027년 3월 31일까지, 공휴일 제외', 'FREQ=WEEKLY;INTERVAL=2;WKST=MO;BYDAY=FR;UNTIL=20270331T145959Z', ['holidays'], '2027-01-08 14:00'],
  // 주말 제외는 매일·매주면 요일 규칙으로 바꿔 RRULE에 그대로 담는다
  ['매일 오전 7시 주말 제외', '매일 오전 7시 주말 제외', '평일 오전 7시', 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', undefined, '2026-12-23 07:00'],
  ['매일 오전 7시, 주말과 공휴일 제외', '매일 오전 7시, 주말과 공휴일 제외', '평일 오전 7시, 공휴일 제외', 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', ['holidays'], '2026-12-23 07:00'],
  ['매달 25일 주말 제외', '매달 25일 주말 제외', '매달 25일, 주말 제외', 'FREQ=MONTHLY;BYMONTHDAY=25', ['weekends'], '2026-12-25'],
];

test('빼는 날: "공휴일 제외", "주말 제외"', () => {
  for (const [text, found, desc, rule, except, first] of EXCEPT) {
    const rs = parse(text, { ref });
    assert.equal(rs.length, 1, text);
    const r = rs[0];
    assert.equal(r.text, found, text);
    assert.equal(r.recurrence!.text, desc, text);
    assert.equal(r.recurrence!.rrule, rule, text);
    assert.deepEqual(r.recurrence!.except, except, text);
    assert.equal(fmt(r), first, text);
  }
});

test('빼는 날: 펼친 날짜에 공휴일이 없다', () => {
  // 2026-12-25(성탄절), 2027-01-01(신정)이 금요일
  assert.deepEqual(occ('매주 금요일 오전 9시, 공휴일 제외', 3), ['2027-01-08 09:00', '2027-01-15 09:00', '2027-01-22 09:00']);
  assert.deepEqual(occ('매주 금요일 오전 9시', 3), ['2026-12-25 09:00', '2027-01-01 09:00', '2027-01-08 09:00']);
  // 평일: 12-25(금)을 건너뛴다
  assert.deepEqual(occ('평일 오전 9시 (공휴일 제외)', 4), ['2026-12-23 09:00', '2026-12-24 09:00', '2026-12-28 09:00', '2026-12-29 09:00']);
  // 1년 치를 펼쳐도 공휴일이 하나도 없다
  const year = occurrences(parse('평일 오전 9시 (공휴일 제외)', { ref })[0], { limit: 260 });
  assert.equal(year.length, 260);
  for (const d of year) assert.equal(isHoliday(d), false, kst(d));
});

test('빼는 날: 격주는 빠진 날을 건너뛸 뿐 간격이 밀리지 않는다', () => {
  // 규칙은 12-25부터 2주마다: 12-25(성탄절, 빠짐), 01-08, 01-22 …
  assert.deepEqual(occ('격주 금요일 오후 2시 공휴일 빼고', 3), ['2027-01-08 14:00', '2027-01-22 14:00', '2027-02-05 14:00']);
});

test('빼는 날: 횟수는 실제로 하는 날만 센다', () => {
  const r = parse('매주 금요일 3번, 공휴일 제외', { ref })[0];
  assert.equal(r.recurrence!.count, 3);
  assert.deepEqual(occurrences(r, { limit: 99 }).map(kst), ['2027-01-08 12:00', '2027-01-15 12:00', '2027-01-22 12:00']);
  assert.equal(parse('매일 오전 9시 공휴일 제외, 총 10번', { ref })[0].recurrence!.count, 10);
});

test('빼는 날: 더한 휴일(extraHolidays)도 뺀다', () => {
  assert.deepEqual(occ('매주 월요일 오전 9시, 공휴일 제외', 2, { extraHolidays: ['2026-12-28'] }), ['2027-01-04 09:00', '2027-01-11 09:00']);
});

test('빼는 날: 매달 25일 주말 제외', () => {
  // 2027-04-25는 일요일
  assert.deepEqual(occ('매달 25일 주말 제외', 5), ['2026-12-25 12:00', '2027-01-25 12:00', '2027-02-25 12:00', '2027-03-25 12:00', '2027-05-25 12:00']);
});

test('빼는 날: 반복이 아니면 건드리지 않는다', () => {
  assert.deepEqual(parse('공휴일 제외', { ref }), []);
  assert.equal(parse('주말 제외하고 연락 주세요', { ref })[0].recurrence, undefined);
});

// [문장, 찾은 글자, 규칙 설명, freq, 횟수]
const FREQ: Array<[string, string, string, string, number]> = [
  ['주 3회 운동', '주 3회', '주 3회', 'WEEKLY', 3],
  ['주3회 운동', '주3회', '주 3회', 'WEEKLY', 3],
  ['일주일에 세 번 수영', '일주일에 세 번', '주 3회', 'WEEKLY', 3],
  ['일주일에 한 번', '일주일에 한 번', '주 1회', 'WEEKLY', 1],
  ['매주 2회 필라테스', '매주 2회', '주 2회', 'WEEKLY', 2],
  ['월 2회 정기점검', '월 2회', '월 2회', 'MONTHLY', 2],
  ['한 달에 두 번 모임', '한 달에 두 번', '월 2회', 'MONTHLY', 2],
  ['하루 3번 약 먹기', '하루 3번', '하루 3번', 'DAILY', 3],
  ['일 2회 복용', '일 2회', '하루 2번', 'DAILY', 2],
  ['연 2회 건강검진', '연 2회', '연 2회', 'YEARLY', 2],
  ['주 2회 저녁 8시 수업', '주 2회 저녁 8시', '주 2회 오후 8시', 'WEEKLY', 2],
];

test('횟수만 있는 반복: frequency 옵션을 켜면 읽는다', () => {
  for (const [text, found, desc, freq, n] of FREQ) {
    const rs = parse(text, { ref, frequency: true });
    assert.equal(rs.length, 1, text);
    const r = rs[0];
    assert.equal(r.text, found, text);
    assert.equal(r.recurrence!.text, desc, text);
    assert.equal(r.recurrence!.freq, freq, text);
    assert.equal(r.recurrence!.timesPerPeriod, n, text);
    assert.equal(r.recurrence!.rrule, `FREQ=${freq}`, text);
    assert.deepEqual(r.tags, ['recurring', 'frequency'], text);
    assert.equal(r.ambiguities[0].kind, 'frequency', text);
    assert.deepEqual(occurrences(r), [], text); // 요일·날짜가 없어 펼칠 수 없다
    assert.equal(describe(r), desc, text);
  }
});

test('횟수만 있는 반복: 기본은 결과에서 뺀다', () => {
  for (const [text] of FREQ) assert.deepEqual(parse(text, { ref }), [], text);
});

test('횟수만 있는 반복: 요일이 있으면 보통 반복으로 (옵션과 무관)', () => {
  for (const o of [{}, { frequency: true }]) {
    const r = parse('주 3회 월수금 저녁 7시', { ref, ...o })[0];
    assert.equal(r.recurrence!.rrule, 'FREQ=WEEKLY;BYDAY=MO,WE,FR');
    assert.equal(r.recurrence!.timesPerPeriod, undefined);
    assert.equal(fmt(r), '2026-12-23 19:00');
  }
});

test('횟수만 있는 반복: 헷갈리는 말은 읽지 않는다', () => {
  for (const text of ['연석회의', '3회차 수업', '주 3회차', '이번 주 3회 남았다', '2일 3회 투여', '생일 2번']) {
    const rs = parse(text, { ref, frequency: true });
    assert.equal(rs.some((r) => r.recurrence), false, text);
  }
  // 뒤의 날짜는 따로 읽는다
  const rs = parse('주 2회 25일에 배송', { ref, frequency: true });
  assert.deepEqual(rs.map((r) => r.text), ['주 2회', '25일']);
  assert.equal(rs[1].recurrence, undefined);
});
