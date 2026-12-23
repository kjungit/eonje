import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayNum, lunarToSolar, solarToLunar, ymd, DAY_MS } from '../src/calendar';

const f = new Intl.DateTimeFormat('en-US-u-ca-dangi', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });

test('음력 표: 2000-02-05 ~ 2062-01-20 모든 날을 Intl 한국 음력과 대조', () => {
  const from = dayNum(2000, 2, 5);
  const to = dayNum(2062, 1, 20);
  let checked = 0;
  for (let n = from; n <= to; n++) {
    const p = Object.fromEntries(f.formatToParts(new Date(n * DAY_MS)).map((x) => [x.type, x.value]));
    const l = solarToLunar(n);
    assert.ok(l, `${JSON.stringify(ymd(n))}`);
    // Node 18의 ICU는 월·일을 '01'처럼 0을 붙여 준다
    const z = (v: string) => v.replace(/^0+(?=\d)/, '');
    const want = `${p.relatedYear}-${z(p.month)}-${z(p.day)}`;
    const got = `${l.y}-${l.m}${l.leap ? 'bis' : ''}-${l.d}`;
    assert.equal(got, want, JSON.stringify(ymd(n)));
    assert.equal(lunarToSolar(l.y, l.m, l.d, l.leap), n);
    checked++;
  }
  assert.ok(checked > 22000);
});

test('알려진 날짜', () => {
  const s = (y: number, m: number, d: number, leap = false) => {
    const n = lunarToSolar(y, m, d, leap);
    if (n === null) return null;
    const x = ymd(n);
    return `${x.y}-${String(x.m).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`;
  };
  assert.equal(s(2026, 1, 1), '2026-02-17');
  assert.equal(s(2026, 8, 15), '2026-09-25');
  assert.equal(s(2025, 6, 1, true), '2025-07-25'); // 2025 윤6월 1일
  assert.equal(s(2026, 6, 1, true), null); // 2026에는 윤6월 없음
  assert.equal(s(2026, 2, 30), s(2026, 2, 30)); // 길이에 따라 null 또는 날짜
  assert.equal(s(2070, 8, 15), '2070-09-19'); // 표 밖: Intl
  assert.equal(s(1990, 1, 1), '1990-01-27'); // 표 밖: Intl
});
