// v0.2에서 푼 한계: 음력 입력, 사건 기준 기간, 고유명사, 명절 꾸밈말, 기간 범위
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/index';
import { fmt } from './helpers';

const ref = new Date('2026-12-22T10:00:00+09:00');
const one = (t: string, o = {}) => parse(t, { ref, ...o }).map(fmt).join(' | ') || null;

test('음력 날짜 입력', () => {
  const rows: Array<[string, string | null]> = [
    ['음력 3월 5일', '2027-04-11'],
    ['음력 8월 15일', '2027-09-15'],
    ['음력 1월 1일', '2027-02-07'],
    ['음력 12월 그믐', '2027-02-06'],
    ['음력 8월 보름', '2027-09-15'],
    ['음력 1월 초하루', '2027-02-07'],
    ['2027년 음력 3월 5일', '2027-04-11'],
    ['내년 음력 3월 5일', '2027-04-11'],
    ['3월 5일(음)', '2027-04-11'],
    ['3월 5일(음력)', '2027-04-11'],
    ['음력 3/5', '2027-04-11'],
    ['윤6월 3일', '2036-07-25'],
    ['음력 윤6월 3일', '2036-07-25'],
    ['내 생일은 음력 11월 3일이야', '2027-11-30'],
    ['음력 11월 20일', '2026-12-28'],
    ['음력 3월 5일 오후 2시', '2027-04-11 14:00'],
  ];
  assert.deepEqual(rows.filter(([t, e]) => one(t) !== e).map(([t, e]) => `${t}: ${one(t)} (기대 ${e})`), []);
  // 짧은 달의 30일 → 29일로 + 모호함
  const r = parse('음력 2월 30일', { ref: new Date('2026-01-10T10:00:00+09:00') })[0];
  assert.equal(fmt(r), '2026-04-16');
  assert.equal(r.ambiguities[0].kind, 'lunarShortMonth');
  assert.ok(r.tags.includes('lunar'));
});

test('사건 기준 기간: 기준을 모르면 빼고, anchors가 있으면 그 기준으로', () => {
  for (const t of ['구매 후 14일 이내 반품 가능', '결제일로부터 7일 이내', '출발 3일 전에 알려줘', '회의 30분 전', '그로부터 3일 후', '식후 30분', '구매 후 7일', '가입 후 30일 동안 무료', '수령 기준 3일 안에'])
    assert.equal(one(t), null, t);
  // 날짜 조각 뒤면 사건이 아님
  assert.equal(one('내일부터 3일간'), '2026-12-23 ~ 2026-12-25');
  assert.equal(one('3일 후에 봐'), '2026-12-25');
  assert.equal(one('그럼 3일 후에 봐'), '2026-12-25');
  const bought = new Date('2026-12-20T15:00:00+09:00');
  assert.equal(one('구매 후 14일 이내 반품', { anchors: { 구매: bought } }), '2026-12-20 15:00 ~ 2027-01-03 15:00');
  assert.equal(one('결제일로부터 7일 이내', { anchors: { 결제: bought } }), '2026-12-20 15:00 ~ 2026-12-27 15:00');
  assert.equal(one('출발 3일 전', { anchors: { 출발: new Date('2027-01-10T09:00:00+09:00') } }), '2027-01-07');
  assert.equal(one('구매 후 3영업일 이내', { anchors: { 구매: bought } }), '2026-12-20 15:00 ~ 2026-12-23');
  const f = parse('출발 3일 전', { ref, eventRelative: 'flag' })[0];
  assert.equal(f.ambiguities[0].kind, 'eventRelative');
  assert.ok(f.tags.includes('event:출발'));
  // 기준이 문장에 없는 약관 꼴("14일 이내 반품 가능")도 기본은 빼고, flag면 지금부터 계산하고 표시
  assert.equal(one('14일 이내 반품 가능'), null);
  const p = parse('14일 이내 반품 가능', { ref, eventRelative: 'flag' })[0];
  assert.equal(p.ambiguities[0].kind, 'eventRelative');
  assert.equal(one('3일 이내 제출'), '2026-12-22 10:00 ~ 2026-12-25 10:00');
});

test('고유명사·제목·괄호·exclude', () => {
  for (const t of ['내일을 향해 쏴라', '오늘의 집 앱', '정오의 데이트 듣는 중', '『내일 3시』 읽었어', '「오늘」이라는 노래', '<모레> 봤어', '6시 내고향', '9시 뉴스 봤어?'])
    assert.equal(one(t), null, t);
  assert.equal(one('『내일』', { titles: false }), '2026-12-23');
  assert.equal(one('내일 배송 상품', { exclude: ['내일 배송'] }), null);
  assert.equal(one('로켓 내일 도착', { exclude: [/로켓\s*내일/] }), null);
  assert.equal(one('오늘의 집에서 내일 3시에 보자'), '2026-12-23 15:00');
});

test('명절 이름이 꾸미는 말이면 날짜가 아님', () => {
  for (const t of ['추석 선물 뭐 사지', '크리스마스 트리 샀어', '설 명절 선물 세트', '할로윈 코스튬', '어린이날 선물', '크리스마스 케이크 예약', '추석 특선 영화', '설 인사 드려요'])
    assert.equal(one(t), null, t);
  for (const [t, e] of [['크리스마스 이브 파티', '2026-12-24'], ['추석에 선물 보내', '2027-09-15'], ['설 연휴 기차표', '2027-02-06 ~ 2027-02-08'], ['크리스마스에 트리 보러 가자', '2026-12-25']])
    assert.equal(one(t), e, t);
  assert.equal(one('추석 선물', { holidayModifiers: 'keep' }), '2027-09-15');
});

test('날 단위 기간 범위는 시작일을 포함해 센다', () => {
  assert.equal(one('내일부터 3일간'), '2026-12-23 ~ 2026-12-25');
  assert.equal(one('1월 3일부터 일주일간'), '2027-01-03 ~ 2027-01-09');
  assert.equal(one('3월부터 3개월간'), '2027-03-01 ~ 2027-05-31');
  assert.equal(one('3시부터 2시간'), '2026-12-22 15:00 ~ 17:00');
});
