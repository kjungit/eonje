// 관공서 공휴일과 대체공휴일 (「관공서의 공휴일에 관한 규정」 기준, 2026년 개정 반영)
//
// - 설날·추석 연휴: 일요일이나 다른 공휴일과 겹치면, 연휴 다음 첫 비공휴일이 대체공휴일 (2014~)
// - 어린이날(2014~), 국경일인 삼일절·광복절·개천절·한글날(2021-08~), 부처님오신날·성탄절(2023-05~),
//   노동절·제헌절(2026~): 토요일·일요일이나 다른 공휴일과 겹치면 다음 첫 비공휴일
// - 신정, 현충일, 선거일: 대체공휴일 없음
// - 노동절은 2026년부터 공휴일. 제헌절은 2007년까지와 2026년부터 공휴일. 한글날은 2013년부터. 식목일은 2005년까지.
// - 선거일·임시공휴일은 미리 알 수 없어 아래 목록(확인된 것) + extraHolidays 옵션으로 받는다.

import { dayNum, lunarHoliday, weekday, ymd } from './calendar.js';

export interface Holiday {
  /** YYYY-MM-DD */
  date: string;
  name: string;
  /** 대체공휴일이면 true */
  substitute?: boolean;
  /** 선거일·임시공휴일 등 목록이나 옵션으로 더한 날 */
  extra?: boolean;
}

/** 확인된 선거일·임시공휴일 (2014~2026). 새로 정해지면 extraHolidays 옵션으로 더한다. */
export const KNOWN_EXTRA_HOLIDAYS: Array<[string, string]> = [
  ['2014-06-04', '지방선거'],
  ['2015-08-14', '임시공휴일'],
  ['2016-04-13', '국회의원 선거'],
  ['2016-05-06', '임시공휴일'],
  ['2017-05-09', '대통령 선거'],
  ['2017-10-02', '임시공휴일'],
  ['2018-06-13', '지방선거'],
  ['2020-04-15', '국회의원 선거'],
  ['2020-08-17', '임시공휴일'],
  ['2022-03-09', '대통령 선거'],
  ['2022-06-01', '지방선거'],
  ['2023-10-02', '임시공휴일'],
  ['2024-04-10', '국회의원 선거'],
  ['2024-10-01', '임시공휴일'],
  ['2025-01-27', '임시공휴일'],
  ['2025-06-03', '대통령 선거'],
  ['2026-06-03', '지방선거'],
];

type SubRule = 'none' | 'sunday' | 'weekend';

interface Base {
  n: number;
  name: string;
  group: string;
  rule: SubRule;
}

const iso = (n: number) => {
  const d = ymd(n);
  return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
};

function baseHolidays(y: number): Base[] {
  const out: Base[] = [];
  const fixed = (m: number, d: number, name: string, rule: SubRule) => out.push({ n: dayNum(y, m, d), name, group: name, rule });
  fixed(1, 1, '신정', 'none');
  const seol = lunarHoliday('seollal', y);
  if (seol !== null) {
    const rule: SubRule = y >= 2014 ? 'sunday' : 'none';
    out.push({ n: seol - 1, name: '설날 전날', group: '설날', rule }, { n: seol, name: '설날', group: '설날', rule }, { n: seol + 1, name: '설날 다음 날', group: '설날', rule });
  }
  fixed(3, 1, '삼일절', y >= 2022 ? 'weekend' : 'none');
  if (y <= 2005) fixed(4, 5, '식목일', 'none');
  if (y >= 2026) fixed(5, 1, '노동절', 'weekend');
  fixed(5, 5, '어린이날', y >= 2014 ? 'weekend' : 'none');
  const buddha = lunarHoliday('buddha', y);
  if (buddha !== null) out.push({ n: buddha, name: '부처님 오신 날', group: '부처님 오신 날', rule: y >= 2023 ? 'weekend' : 'none' });
  fixed(6, 6, '현충일', 'none');
  if (y <= 2007 || y >= 2026) fixed(7, 17, '제헌절', y >= 2026 ? 'weekend' : 'none');
  fixed(8, 15, '광복절', y >= 2021 ? 'weekend' : 'none');
  const chu = lunarHoliday('chuseok', y);
  if (chu !== null) {
    const rule: SubRule = y >= 2014 ? 'sunday' : 'none';
    out.push({ n: chu - 1, name: '추석 전날', group: '추석', rule }, { n: chu, name: '추석', group: '추석', rule }, { n: chu + 1, name: '추석 다음 날', group: '추석', rule });
  }
  fixed(10, 3, '개천절', y >= 2021 ? 'weekend' : 'none');
  if (y <= 1990 || y >= 2013) fixed(10, 9, '한글날', y >= 2021 ? 'weekend' : 'none');
  fixed(12, 25, '성탄절', y >= 2023 ? 'weekend' : 'none');
  return out;
}

export interface HolidayOptions {
  /** 더할 휴일 (선거일·임시공휴일·회사 휴무일): 'YYYY-MM-DD' 또는 [날짜, 이름] */
  extraHolidays?: Array<string | [string, string]>;
  /** 확인된 선거일·임시공휴일 목록을 쓸지. 기본 true */
  knownExtraHolidays?: boolean;
}

const cache = new Map<number, Holiday[]>();

/** 그해 관공서 공휴일 (일요일 제외), 날짜 순 */
export function publicHolidays(year: number, opts: HolidayOptions = {}): Holiday[] {
  let list = cache.get(year);
  if (!list) {
    list = computeYear(year);
    cache.set(year, list);
  }
  const extra: Array<[string, string]> = [];
  if (opts.knownExtraHolidays !== false) for (const e of KNOWN_EXTRA_HOLIDAYS) if (e[0].startsWith(String(year))) extra.push(e);
  for (const e of opts.extraHolidays ?? []) {
    const [d, name] = typeof e === 'string' ? [e, '휴일'] : e;
    if (d.startsWith(String(year))) extra.push([d, name]);
  }
  if (!extra.length) return list;
  const have = new Set(list.map((h) => h.date));
  const out = [...list];
  for (const [d, name] of extra) if (!have.has(d)) {
    out.push({ date: d, name, extra: true });
    have.add(d);
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

function computeYear(y: number): Holiday[] {
  const base = baseHolidays(y);
  // 이웃 해의 연휴가 해를 넘는 경우도 "이미 쉬는 날"로 본다
  const taken = new Set<number>();
  for (const b of [...baseHolidays(y - 1), ...base, ...baseHolidays(y + 1)]) taken.add(b.n);
  const nextFree = (n: number) => {
    let k = n + 1;
    while (taken.has(k) || weekday(k) === 0 || weekday(k) === 6) k++;
    return k;
  };
  const groupEnd = new Map<string, number>();
  for (const b of base) groupEnd.set(b.group, Math.max(groupEnd.get(b.group) ?? -Infinity, b.n));

  // 날마다: 잃은 공휴일 수 = 일요일이면 전부, 토요일이면 토요일 보전 대상 수, 평일이면 (겹친 수 - 1)
  const byDay = new Map<number, Base[]>();
  for (const b of base) byDay.set(b.n, [...(byDay.get(b.n) ?? []), b]);
  const grants: Array<{ anchor: number; group: string }> = [];
  for (const [n, hs] of byDay) {
    const wd = weekday(n);
    const eligible = hs.filter((b) => (wd === 6 ? b.rule === 'weekend' : b.rule !== 'none'));
    const lost = wd === 0 ? hs.length : wd === 6 ? eligible.length : hs.length - 1;
    for (let k = 0; k < Math.min(lost, eligible.length); k++) grants.push({ anchor: groupEnd.get(eligible[k].group)!, group: eligible[k].group });
  }
  grants.sort((a, b) => a.anchor - b.anchor);
  const out: Holiday[] = base.map((b) => ({ date: iso(b.n), name: b.name }));
  for (const g of grants) {
    const s0 = nextFree(g.anchor);
    taken.add(s0);
    out.push({ date: iso(s0), name: `대체공휴일(${g.group})`, substitute: true });
  }
  return out.filter((h) => h.date.startsWith(String(y))).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

const setCache = new Map<string, Set<number>>();

function offSet(y: number, opts: HolidayOptions): Set<number> {
  const key = `${y}|${opts.knownExtraHolidays !== false}|${JSON.stringify(opts.extraHolidays ?? [])}`;
  let s = setCache.get(key);
  if (!s) {
    s = new Set<number>();
    for (const h of publicHolidays(y, opts)) {
      const [yy, mm, dd] = h.date.split('-').map(Number);
      s.add(dayNum(yy, mm, dd));
    }
    if (setCache.size > 200) setCache.clear();
    setCache.set(key, s);
  }
  return s;
}

/** 공휴일(일요일 포함)인가 */
export function isHolidayDay(n: number, opts: HolidayOptions = {}): boolean {
  return weekday(n) === 0 || offSet(ymd(n).y, opts).has(n);
}

/** 영업일(월~금, 공휴일 아님)인가 */
export function isBusinessDayNum(n: number, opts: HolidayOptions = {}): boolean {
  const wd = weekday(n);
  return wd !== 0 && wd !== 6 && !offSet(ymd(n).y, opts).has(n);
}

/** n에서 영업일 k일 뒤(k<0이면 앞). n 자신은 세지 않는다 */
export function addBusinessDaysNum(n: number, k: number, opts: HolidayOptions = {}): number {
  const step = k < 0 ? -1 : 1;
  let left = Math.abs(k);
  let x = n;
  while (left > 0) {
    x += step;
    if (isBusinessDayNum(x, opts)) left--;
  }
  return x;
}

/** n 이후(n 포함 여부는 inclusive) 첫 대체공휴일. group을 주면 그 명절의 대체공휴일만 */
export function nextSubstitute(n: number, opts: HolidayOptions = {}, group?: string, inclusive = true): { n: number; name: string } | null {
  for (let y = ymd(n).y; y <= ymd(n).y + 8; y++) {
    for (const h of publicHolidays(y, opts)) {
      if (!h.substitute || (group && !h.name.includes(group))) continue;
      const [yy, mm, dd] = h.date.split('-').map(Number);
      const hn = dayNum(yy, mm, dd);
      if (hn > n || (inclusive && hn === n)) return { n: hn, name: h.name };
    }
  }
  return null;
}

/** n 이후 첫 공휴일 (일요일 제외) */
export function nextHoliday(n: number, opts: HolidayOptions = {}): { n: number; name: string } | null {
  for (let y = ymd(n).y; y <= ymd(n).y + 2; y++) {
    for (const h of publicHolidays(y, opts)) {
      const [yy, mm, dd] = h.date.split('-').map(Number);
      const hn = dayNum(yy, mm, dd);
      if (hn > n) return { n: hn, name: h.name };
    }
  }
  return null;
}
