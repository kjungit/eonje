import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createParser, describe, occurrences, parse, parseDate, type ParseOptions } from '../src/index';
import { fmt } from './helpers';
import { REF } from './corpus';

const ref = new Date(REF);

function check(refIso: string, rows: Array<[string, string | null, string[]?]>, opts: ParseOptions = {}) {
  const failures: string[] = [];
  for (const [text, exp, amb] of rows) {
    const rs = parse(text, { ...opts, ref: new Date(refIso) });
    const got = rs.length ? rs.map(fmt).join(' | ') : null;
    if (got !== exp) failures.push(`"${text}": ${got} (기대 ${exp})`);
    if (amb && rs[0]) {
      const k = rs[0].ambiguities.map((a) => a.kind).sort().join(',');
      if (k !== [...amb].sort().join(',')) failures.push(`"${text}": amb=[${k}] (기대 [${amb.join(',')}])`);
    }
  }
  assert.deepEqual(failures, []);
}

test('자정 지나서 (수 01:30)', () => {
  check('2026-12-23T01:30:00+09:00', [
    ['내일', '2026-12-24', ['lateNight']],
    ['내일 오후 3시', '2026-12-24 15:00', ['lateNight']],
    ['오늘', '2026-12-23', []],
    ['밤 2시', '2026-12-23 02:00', ['nightHour']],
    ['3시', '2026-12-23 15:00', ['meridiem']],
  ]);
  const r = parse('내일', new Date('2026-12-23T01:30:00+09:00'))[0];
  assert.equal(r.ambiguities[0].alternatives[0].toISOString(), '2026-12-23T03:00:00.000Z'); // 12/23 12:00 KST
});

test('저녁 (화 21:00)', () => {
  check('2026-12-22T21:00:00+09:00', [
    ['오늘 새벽 2시', '2026-12-23 02:00', ['dawn']],
    ['7시', '2026-12-23 07:00', ['meridiem']],
    ['6시', '2026-12-23 18:00', ['meridiem']],
    ['3시', '2026-12-23 15:00', ['meridiem']],
    ['12시', '2026-12-23 00:00', ['meridiem']],
    ['내일 새벽', '2026-12-23', []],
    ['오후 3시', '2026-12-23 15:00', []],
    ['자정', '2026-12-23 00:00', ['midnight']],
  ]);
});

test('일요일 (일 10:00)', () => {
  check('2026-12-27T10:00:00+09:00', [
    ['주말', '2027-01-02 ~ 2027-01-03', ['weekend']],
    ['이번 주 일요일', '2026-12-27', []],
    ['다음 주 일요일', '2027-01-03', []],
    ['다음 주 월요일', '2026-12-28', []],
    ['일요일', '2026-12-27', ['sameWeekday']],
  ]);
});

test('옵션: nextWeekday, weekStart', () => {
  check(REF, [['다음 금요일', '2027-01-01', ['nextWeekday']]], { nextWeekday: 'nextWeek' });
  check(REF, [
    ['이번 주 일요일', '2026-12-20', ['weekStart']],
    ['다음 주', '2026-12-27 ~ 2027-01-02'],
    ['이번 주말', '2026-12-26 ~ 2026-12-27'],
  ], { weekStart: 'sunday' });
});

test('옵션: forward=false (지난 일 기록용)', () => {
  check(REF, [
    ['금요일', '2026-12-25'],
    ['화요일', '2026-12-22'],
    ['월요일', '2026-12-21'],
    ['20일', '2026-12-20'],
    ['12월 20일', '2026-12-20'],
    ['3시', '2026-12-22 15:00'],
    ['9시', '2026-12-22 09:00'],
    ['오전 9시', '2026-12-22 09:00'],
    ['추석', '2026-09-25'],
  ], { forward: false });
});

test('옵션: meridiem', () => {
  check(REF, [['3시', '2026-12-23 03:00'], ['15시', '2026-12-22 15:00']], { meridiem: '24h' });
  check(REF, [['9시', '2026-12-22 21:00'], ['내일 9시', '2026-12-23 21:00']], { meridiem: 'pm' });
  check(REF, [['3시', '2026-12-23 03:00'], ['내일 3시', '2026-12-23 03:00']], { meridiem: 'am' });
});

test('옵션: 시간대 (서버 시간대와 무관)', () => {
  const la = parse('내일 오후 3시', { ref, timezone: 'America/Los_Angeles' })[0];
  // 기준 시각은 LA로 12/21 17:00 → 내일 = 12/22
  assert.equal(fmt(la), '2026-12-22 15:00');
  assert.equal(la.date().toISOString(), '2026-12-22T23:00:00.000Z');
  const seoul = parse('내일 오후 3시', { ref })[0];
  assert.equal(seoul.date().toISOString(), '2026-12-23T06:00:00.000Z');
  const fixed = parse('내일 오후 3시', { ref, timezone: 540 })[0];
  assert.equal(fixed.date().toISOString(), seoul.date().toISOString());
  const utc = parse('내일 오후 3시', { ref, timezone: 'UTC' })[0];
  assert.equal(utc.date().toISOString(), '2026-12-23T15:00:00.000Z');
  assert.throws(() => parse('내일', { timezone: 'Mars/Base' }), RangeError);
});

test('옵션: 서머타임 시간대', () => {
  // 2027-03-14 02:30은 LA에서 없는 시각 → 바뀐 뒤 시각
  const r = parse('2027년 3월 14일 오전 2시 30분', { ref, timezone: 'America/Los_Angeles' })[0];
  assert.equal(r.date().toISOString(), '2027-03-14T10:30:00.000Z');
  const r2 = parse('2027년 7월 1일 오후 3시', { ref, timezone: 'America/Los_Angeles' })[0];
  assert.equal(r2.date().toISOString(), '2027-07-01T22:00:00.000Z');
});

test('옵션: now (지금·당장)', () => {
  check(REF, [['지금', null], ['지금도 생각나', null]]);
  check(REF, [['지금', '2026-12-22 10:00'], ['지금 당장', '2026-12-22 10:00']], { now: true });
});

test('옵션: holidays, loneDayParts, dayParts', () => {
  assert.equal(parse('추석', { ref, holidays: false }).length, 0);
  check(REF, [['저녁에', '2026-12-22']], { loneDayParts: true });
  const r = parse('내일 아침', { ref, dayParts: { morning: 7 } })[0];
  assert.equal(r.start.get('hour'), 7);
  assert.equal(r.start.isCertain('hour'), false);
});

test('결과 모양 (chrono-node와 같은 꼴)', () => {
  const [r] = parse('회의는 내일 오후 3시에', ref);
  assert.equal(r.index, 4);
  assert.equal(r.text, '내일 오후 3시');
  assert.equal(r.start.get('hour'), 15);
  assert.equal(r.start.isCertain('hour'), true);
  assert.equal(r.start.isCertain('second'), false);
  assert.equal(r.start.get('weekday'), 3);
  assert.ok(r.date() instanceof Date);
  assert.equal(r.date().getTime(), r.start.date().getTime());
  assert.equal(r.ref.getTime(), ref.getTime());
  const json = JSON.parse(JSON.stringify(r));
  assert.equal(json.start.date, '2026-12-23T06:00:00.000Z');
  assert.equal(json.start.known.hour, 15);
  assert.equal('role' in r, false);
  assert.equal('end' in r, false);
});

test('날짜만이면 시간은 추정(정오)', () => {
  const [r] = parse('12월 25일', ref);
  assert.equal(r.start.isCertain('day'), true);
  assert.equal(r.start.isCertain('year'), false);
  assert.equal(r.start.isCertain('hour'), false);
  assert.equal(r.start.get('hour'), 12);
});

test('모호함: 다른 해석을 함께 준다', () => {
  const [r] = parse('3시', ref);
  assert.equal(r.ambiguities[0].kind, 'meridiem');
  assert.match(r.ambiguities[0].message, /오후 3시/);
  assert.deepEqual(r.ambiguities[0].alternatives.map((d) => d.toISOString()), ['2026-12-21T18:00:00.000Z']); // 12/22 03:00 KST
  const [n] = parse('다음 금요일', ref);
  assert.equal(n.ambiguities[0].alternatives[0].toISOString(), '2027-01-01T03:00:00.000Z');
  const [w] = parse('12월 25일(목)', ref);
  assert.match(w.ambiguities[0].message, /금요일/);
});

test('parseDate, createParser, ref 숫자', () => {
  assert.equal(parseDate('내일 오후 3시', ref)?.toISOString(), '2026-12-23T06:00:00.000Z');
  assert.equal(parseDate('안녕하세요', ref), null);
  assert.equal(parseDate('내일 오후 3시', ref.getTime())?.toISOString(), '2026-12-23T06:00:00.000Z');
  const p = createParser({ nextWeekday: 'nextWeek', ref });
  assert.equal(fmt(p.parse('다음 금요일')[0]), '2027-01-01');
  assert.equal(p.parseDate('다음 금요일', { nextWeekday: 'nearest' })?.toISOString(), '2026-12-25T03:00:00.000Z');
});

test('잘못된 입력', () => {
  assert.throws(() => parse(123 as unknown as string), TypeError);
  assert.throws(() => parse('내일', new Date(NaN)), RangeError);
  assert.deepEqual(parse('', ref), []);
});

test('describe: 확인 화면용 문장', () => {
  assert.equal(describe(parse('내일 오후 3시', ref)[0]), '12월 23일 (수) 오후 3시');
  assert.equal(describe(parse('추석 연휴', ref)[0]), '2027년 9월 14일 (화) ~ 2027년 9월 16일 (목)');
  assert.equal(describe(parse('오후 3~5시', ref)[0]), '12월 22일 (화) 오후 3시 ~ 오후 5시');
  assert.equal(describe(parse('12월 25일', ref)[0], { year: 'always' }), '2026년 12월 25일 (금)');
  assert.equal(describe(parse('내일 오후 3시 30분', ref)[0].start, { ref }), '12월 23일 (수) 오후 3시 30분');
  assert.equal(describe(parse('오늘 밤 12시', ref)[0]), '12월 23일 (수) 오전 12시');
});

test('조합형(NFD)·전각 입력', () => {
  const nfd = '회의는 내일 오후 3시에'.normalize('NFD');
  const [r] = parse(nfd, ref);
  assert.equal(r.text, nfd.slice(r.index, r.index + r.text.length));
  assert.equal(r.text.normalize('NFC'), '내일 오후 3시');
  assert.equal(r.date().toISOString(), '2026-12-23T06:00:00.000Z');
  const [f] = parse('１２월 ２５일　오후 ３시', ref);
  assert.equal(fmt(f), '2026-12-25 15:00');
  assert.equal(f.text, '１２월 ２５일　오후 ３시');
});

// 간단한 결정적 난수
function rng(seed: number) {
  return () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
}

test('아무 입력에도 멈추거나 깨지지 않는다 (무작위 5000개)', () => {
  const pieces = [
    '내일', '모레', '오늘', '어제', '오전', '오후', '저녁', '밤', '새벽', '3시', '12시', '반', '30분', '전', '후', '뒤', '부터', '까지',
    '~', '-', '/', '.', ':', ' ', '  ', '일', '월', '년', '주', '다음', '이번', '지난', '금요일', '월요일', '25일', '12월', '2026년',
    '(금)', '추석', '설', '연휴', '말', '초', '중순', '이틀', '하루', '시간', '달', '한', '두', '세', '열두', '십', '이십',
    '0', '1', '9', '24', '99', '2026', '12:30', '25:61', '가', '나', '😀', '\u1100', '\u1161', '\uff11', 'pm', 'AM', '에', '는',
    '매주', '매일', '매달', '매년', '격주', '마다', '평일', '총', '번', '회', '음력', '윤', '보름', '그믐', '영업일', '대체공휴일', '다음 공휴일', '구매 후', '출발', '『', '』', '선물', '동안', '간', '첫째', '마지막', '주', '봄', '겨울', '첫날', '2027-03-01T09:00',
  ];
  const r = rng(42);
  for (let k = 0; k < 5000; k++) {
    let s = '';
    const n = 1 + Math.floor(r() * 12);
    for (let j = 0; j < n; j++) s += pieces[Math.floor(r() * pieces.length)];
    const ms = Math.floor(r() * 4e12);
    let rs;
    try {
      rs = parse(s, { ref: ms });
    } catch (e) {
      assert.fail(`"${s}" (ref ${ms}): ${(e as Error).message}`);
    }
    for (const x of rs) {
      assert.ok(x.index >= 0 && x.index + x.text.length <= s.length, `위치: "${s}"`);
      assert.equal(s.slice(x.index, x.index + x.text.length), x.text);
      assert.ok(x.text.length > 0, `빈 결과: "${s}"`);
      assert.ok(Number.isFinite(x.start.date().getTime()), `날짜: "${s}"`);
      if (x.end) assert.ok(x.end.date().getTime() >= x.start.date().getTime(), `끝이 시작보다 앞: "${s}" → ${fmt(x)}`);
      for (const a of x.ambiguities) for (const d of a.alternatives) assert.ok(Number.isFinite(d.getTime()));
      if (x.recurrence) {
        const occ = occurrences(x, { limit: 5 });
        assert.ok(occ.length > 0, `반복 일정이 비어 있음: "${s}"`);
        for (let q = 1; q < occ.length; q++) assert.ok(occ[q] > occ[q - 1], `반복 순서: "${s}"`);
      }
    }
  }
});

test('긴 글도 선형 시간', () => {
  const unit = '내일 오후 3시에 강남역에서 보고, 다음 주 금요일까지 보고서를 내야 해요. 그리고 오늘은 그냥 쉬어요. ';
  const long = unit.repeat(200); // 약 1만 자
  const t0 = performance.now();
  const rs = parse(long, ref);
  const ms = performance.now() - t0;
  assert.equal(rs.length, 600);
  assert.ok(ms < 1500, `${ms.toFixed(0)}ms`);
});
