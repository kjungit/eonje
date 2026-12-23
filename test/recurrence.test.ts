import { test } from 'node:test';
import assert from 'node:assert/strict';
import rrulePkg from 'rrule';
import { occurrences, parse } from '../src/index';
import { fmt } from './helpers';

const { RRule } = rrulePkg as unknown as typeof import('rrule');
const ref = new Date('2026-12-22T10:00:00+09:00');
const kst = (d: Date) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');

// [문장, 규칙 설명, RRULE, 첫 일정]
const CASES: Array<[string, string, string, string]> = [
  ['매주 월요일 오전 9시', '매주 월요일 오전 9시', 'FREQ=WEEKLY;BYDAY=MO', '2026-12-28 09:00'],
  ['매일 아침 7시', '매일 오전 7시', 'FREQ=DAILY', '2026-12-23 07:00'],
  ['매일 오후 2시', '매일 오후 2시', 'FREQ=DAILY', '2026-12-22 14:00'],
  ['매주 월수금 오후 7시', '매주 월·수·금요일 오후 7시', 'FREQ=WEEKLY;BYDAY=MO,WE,FR', '2026-12-23 19:00'],
  ['매주 월, 수, 금 오후 7시', '매주 월·수·금요일 오후 7시', 'FREQ=WEEKLY;BYDAY=MO,WE,FR', '2026-12-23 19:00'],
  ['월요일과 목요일마다', '매주 월·목요일', 'FREQ=WEEKLY;BYDAY=MO,TH', '2026-12-24'],
  ['격주 화요일', '격주 화요일', 'FREQ=WEEKLY;INTERVAL=2;WKST=MO;BYDAY=TU', '2026-12-22'],
  ['2주마다 금요일 오후 6시', '격주 금요일 오후 6시', 'FREQ=WEEKLY;INTERVAL=2;WKST=MO;BYDAY=FR', '2026-12-25 18:00'],
  ['매달 15일', '매달 15일', 'FREQ=MONTHLY;BYMONTHDAY=15', '2027-01-15'],
  ['매월 말일', '매달 말일', 'FREQ=MONTHLY;BYMONTHDAY=-1', '2026-12-31'],
  ['매달 1일과 15일', '매달 1일·15일', 'FREQ=MONTHLY;BYMONTHDAY=1,15', '2027-01-01'],
  ['매달 첫째 월요일', '매달 첫째 월요일', 'FREQ=MONTHLY;BYDAY=1MO', '2027-01-04'],
  ['매월 셋째 주 수요일 오후 2시', '매달 셋째 수요일 오후 2시', 'FREQ=MONTHLY;BYDAY=3WE', '2027-01-20 14:00'],
  ['매월 마지막 주 금요일', '매달 마지막 금요일', 'FREQ=MONTHLY;BYDAY=-1FR', '2026-12-25'],
  ['격월 10일', '격월 10일', 'FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=10', '2027-01-10'],
  ['매년 3월 1일', '매년 3월 1일', 'FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=1', '2027-03-01'],
  ['매년 크리스마스', '매년 12월 25일', 'FREQ=YEARLY;BYMONTH=12;BYMONTHDAY=25', '2026-12-25'],
  ['매년 5월 둘째 주 일요일', '매년 5월 둘째 일요일', 'FREQ=YEARLY;BYDAY=2SU;BYMONTH=5', '2027-05-09'],
  ['평일 오전 9시', '평일 오전 9시', 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', '2026-12-23 09:00'],
  ['주말마다 오전 10시', '주말마다 오전 10시', 'FREQ=WEEKLY;BYDAY=SA,SU', '2026-12-26 10:00'],
  ['매 주말', '주말마다', 'FREQ=WEEKLY;BYDAY=SA,SU', '2026-12-26'],
  ['월요일마다', '매주 월요일', 'FREQ=WEEKLY;BYDAY=MO', '2026-12-28'],
  ['아침마다', '매일 오전 8시', 'FREQ=DAILY', '2026-12-23'],
  ['3일마다', '3일마다', 'FREQ=DAILY;INTERVAL=3', '2026-12-22'],
  ['이틀마다', '격일', 'FREQ=DAILY;INTERVAL=2', '2026-12-22'],
  ['2시간마다', '2시간마다', 'FREQ=HOURLY;INTERVAL=2', '2026-12-22 12:00'],
  ['30분마다', '30분마다', 'FREQ=MINUTELY;INTERVAL=30', '2026-12-22 10:30'],
  ['매시 정각', '매시 정각', 'FREQ=HOURLY;BYMINUTE=0', '2026-12-22 11:00'],
  ['매주 월요일 10번', '매주 월요일, 10번', 'FREQ=WEEKLY;BYDAY=MO;COUNT=10', '2026-12-28'],
  ['매주 월요일 오전 9시, 3월 말까지', '매주 월요일 오전 9시, 2027년 3월 31일까지', 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20270331T145959Z', '2026-12-28 09:00'],
  ['1월 31일까지 매일 오전 8시', '매일 오전 8시, 2027년 1월 31일까지', 'FREQ=DAILY;UNTIL=20270131T145959Z', '2026-12-23 08:00'],
  ['다음 주부터 매주 월요일 오전 9시', '매주 월요일 오전 9시', 'FREQ=WEEKLY;BYDAY=MO', '2026-12-28 09:00'],
  ['3월부터 매달 1일', '매달 1일', 'FREQ=MONTHLY;BYMONTHDAY=1', '2027-03-01'],
  ['4주 동안 매주 화요일', '매주 화요일, 2027년 1월 18일까지', 'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270118', '2026-12-22'],
  ['매주 월요일부터 금요일까지', '평일', 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', '2026-12-22'],
  ['매주 화요일 오후 3시부터 5시까지', '매주 화요일 오후 3시~5시', 'FREQ=WEEKLY;BYDAY=TU', '2026-12-22 15:00 ~ 17:00'],
  ['매주 금요일 밤 1시', '매주 토요일 오전 1시', 'FREQ=WEEKLY;BYDAY=SA', '2026-12-26 01:00'],
  ['매년 추석', '매년 음력 8월 15일', 'RSCALE=DANGI;FREQ=YEARLY;BYMONTH=8;BYMONTHDAY=15', '2027-09-15'],
  ['매년 음력 3월 5일', '매년 음력 3월 5일', 'RSCALE=DANGI;FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=5', '2027-04-11'],
  ['매년 음력 2월 30일', '매년 음력 2월 30일', 'RSCALE=DANGI;FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30;SKIP=BACKWARD', '2027-04-06'],
];

test(`반복 일정 ${CASES.length}종: 설명·RRULE·첫 일정`, () => {
  const fails: string[] = [];
  for (const [t, text, rrule, first] of CASES) {
    const rs = parse(t, ref);
    const r = rs[0];
    if (rs.length !== 1 || !r.recurrence) {
      fails.push(`"${t}": 결과 ${rs.length}개, 반복 ${!!r?.recurrence}`);
      continue;
    }
    if (r.text !== t.replace(/까지$/, '')) fails.push(`"${t}": text="${r.text}"`);
    if (r.recurrence.text !== text) fails.push(`"${t}": 설명 "${r.recurrence.text}" (기대 "${text}")`);
    if (r.recurrence.rrule !== rrule) fails.push(`"${t}": ${r.recurrence.rrule} (기대 ${rrule})`);
    if (fmt(r) !== first) fails.push(`"${t}": 첫 일정 ${fmt(r)} (기대 ${first})`);
  }
  assert.deepEqual(fails, []);
});

test('양력 규칙은 rrule.js로 펼친 날짜와 같다 (각 30개)', () => {
  const fails: string[] = [];
  for (const [t] of CASES) {
    const r = parse(t, ref)[0];
    if (!r?.recurrence || r.recurrence.calendar === 'dangi') continue;
    const ours = occurrences(r, { limit: 30 }).map(kst);
    // 벽시계 시각을 UTC인 것처럼 넣어 rrule.js가 시간대 없이 펼치게 한다
    const start = new Date(r.start.date().getTime() + 9 * 3600e3);
    const rule = r.recurrence.rrule.replace(/UNTIL=(\d{8})T(\d{6})Z/, (_m, d, tm) => {
      const u = new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T${tm.slice(0, 2)}:${tm.slice(2, 4)}:${tm.slice(4)}Z`);
      return 'UNTIL=' + new Date(u.getTime() + 9 * 3600e3).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    }).replace(/UNTIL=(\d{8})(?!T)/, 'UNTIL=$1T235959Z');
    const opts = RRule.parseString(rule);
    const theirs = new RRule({ ...opts, dtstart: start }).all((_d, i) => i < 30).map((d) => d.toISOString().slice(0, 16).replace('T', ' '));
    if (ours.join() !== theirs.join()) fails.push(`"${t}" ${rule}\n  ours  ${ours.slice(0, 6).join(', ')}\n  rrule ${theirs.slice(0, 6).join(', ')}`);
  }
  assert.deepEqual(fails, []);
});

test('음력 반복: 해마다 음력 날짜가 맞다', () => {
  const r = parse('매년 음력 3월 5일', ref)[0];
  const days = occurrences(r, { limit: 5 }).map(kst);
  assert.deepEqual(days.map((d) => d.slice(0, 10)), ['2027-04-11', '2028-03-30', '2029-04-18', '2030-04-07', '2031-03-27']);
  const c = parse('매년 추석', ref)[0];
  assert.deepEqual(occurrences(c, { limit: 3 }).map((d) => kst(d).slice(0, 10)), ['2027-09-15', '2028-10-03', '2029-09-22']);
});

test('iCalendar 문자열', () => {
  const r = parse('매주 월요일 오전 9시', ref)[0];
  assert.equal(r.recurrence!.ical, 'DTSTART;TZID=Asia/Seoul:20261228T090000\nRRULE:FREQ=WEEKLY;BYDAY=MO');
  const a = parse('매달 15일', ref)[0];
  assert.equal(a.recurrence!.ical, 'DTSTART;VALUE=DATE:20270115\nRRULE:FREQ=MONTHLY;BYMONTHDAY=15');
  const u = parse('매일 오전 8시', { ref, timezone: 540 })[0];
  assert.equal(u.recurrence!.ical, 'DTSTART:20261222T230000Z\nRRULE:FREQ=DAILY');
});

test('occurrences: after·until·count', () => {
  const r = parse('매주 월요일 10번', ref)[0];
  assert.equal(occurrences(r, { limit: 100 }).length, 10);
  const d = parse('매일 오전 8시', ref)[0];
  const after = occurrences(d, { after: new Date('2027-01-10T00:00:00+09:00'), limit: 2 }).map(kst);
  assert.deepEqual(after, ['2027-01-10 08:00', '2027-01-11 08:00']);
  const until = occurrences(d, { until: new Date('2026-12-25T00:00:00+09:00'), limit: 100 }).map(kst);
  assert.deepEqual(until, ['2026-12-23 08:00', '2026-12-24 08:00']);
  assert.deepEqual(occurrences(parse('내일', ref)[0]), []);
});

test('빈도만 말한 문장은 반복 일정이 아니다', () => {
  for (const t of ['매일 운동해요', '매주 회의가 있어요', '매달 적금 넣어', '일주일에 한 번 운동해요', '평일에는 바빠요', '평일 오전', '매년 오르는 물가'])
    assert.deepEqual(parse(t, ref).map(fmt), [], t);
});
