// 재검토에서 찾은 문제
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/index';
import { fmt } from './helpers';

const ref = new Date('2026-12-22T10:00:00+09:00');
const one = (t: string, r: Date = ref) => parse(t, r).map(fmt).join(' | ') || null;

test('같은 글자를 길게 반복한 입력에도 느려지지 않는다', () => {
  const inputs = ['일'.repeat(20000), '1'.repeat(20000), '이십'.repeat(10000) + '일', '월화수목금토일'.repeat(3000), '3시 '.repeat(5000), '1~'.repeat(10000), '『'.repeat(20000), '구매 후 '.repeat(4000) + '3일', '3일 전'.repeat(5000), '십'.repeat(20000) + '년', '매 '.repeat(10000), '삼'.repeat(20000) + '월'];
  for (const s of inputs) {
    const t0 = performance.now();
    parse(s, ref);
    const ms = performance.now() - t0;
    assert.ok(ms < 1500, `${s.slice(0, 6)}… ${s.length}자: ${ms.toFixed(0)}ms`);
  }
});

test('연도: 1900년 앞·2200년 뒤도 "년"이 붙으면 그대로', () => {
  assert.equal(one('1899년 1월 1일'), '1899-01-01');
  assert.equal(one('1392년'), '1392-01-01 ~ 1392-12-31');
  assert.equal(one('2200년 3월 1일'), '2200-03-01');
});

test('두 자리 연도는 기준 시각의 해로 푼다 (실제 시계와 무관)', () => {
  assert.equal(one('98년도'), '1998-01-01 ~ 1998-12-31');
  assert.equal(one('30년도'), '2030-01-01 ~ 2030-12-31');
  assert.equal(one('40년도'), '1940-01-01 ~ 1940-12-31');
  assert.equal(one('40년도', new Date('2035-06-01T10:00:00+09:00')), '2040-01-01 ~ 2040-12-31');
});

test('거꾸로 쓴 범위가 1년 뒤로 밀려 묶이지 않는다', () => {
  assert.equal(one('12월 25일부터 12월 24일까지'), '2026-12-25 | 2026-12-24');
  assert.equal(one('12월 30일부터 1월 3일까지'), '2026-12-30 ~ 2027-01-03');
});

test('괄호로 같은 날을 다시 쓴 것은 하나로', () => {
  const [r, ...rest] = parse('금요일(25일) 오후에 봐요', ref);
  assert.equal(rest.length, 0);
  assert.equal(r.text, '금요일(25일)');
  assert.equal(fmt(r), '2026-12-25');
});
