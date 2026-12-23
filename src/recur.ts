// 반복 일정: 규칙(RecSpec) → 날짜 펼치기, RFC 5545 RRULE(음력은 RFC 7529 RSCALE=DANGI), 한국어 설명

import { addMonths, dayNum, daysInMonth, lunarMonthLength, solarToLunar, weekday, ymd } from './calendar.js';
import { fromWall, toWall, type TimeZone } from './tz.js';

export type Freq = 'MINUTELY' | 'HOURLY' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface RecSpec {
  freq: Freq;
  interval: number;
  /** 요일(0=일). n이 있으면 그달(그해)의 n번째, -1은 마지막 */
  byDay?: Array<{ wd: number; n?: number }>;
  /** -1 = 말일 */
  byMonthDay?: number[];
  byMonth?: number[];
  lunar?: { m: number; d: number; leap: boolean };
  /** 하루 중 시각(분). 없으면 종일 */
  minute?: number;
  /** 하루에 여러 번일 때의 모든 시각(분, 오름차순). minute은 그중 첫 번째 */
  minutes?: number[];
  /** 요일·날짜 없이 횟수만 ("주 3회"): 주기(freq)마다 몇 번 */
  perPeriod?: number;
  /** 빼는 날 ("공휴일 제외"). RRULE로는 못 나타내서 펼칠 때만 적용 */
  except?: Array<'holidays' | 'weekends'>;
  skipDay?: (n: number) => boolean;
  /** 매시 정각 */
  top?: boolean;
  weekStart: 'monday' | 'sunday';
  count?: number;
  /** 이 시각까지 (포함, ms) */
  until?: number;
}

const DAY_CODE = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const WD_NAME = ['일', '월', '화', '수', '목', '금', '토'];
const ORD = ['', '첫째', '둘째', '셋째', '넷째', '다섯째'];

const wsOf = (n: number, s: RecSpec) => (s.weekStart === 'sunday' ? n - weekday(n) : n - ((weekday(n) + 6) % 7));

function nthWeekdayMatches(n: number, wd: number, k: number): boolean {
  if (weekday(n) !== wd) return false;
  const d = ymd(n);
  if (k > 0) return Math.ceil(d.d / 7) === k;
  return d.d + 7 > daysInMonth(d.y, d.m); // 마지막
}

function monthDayMatches(n: number, v: number): boolean {
  const d = ymd(n);
  return v === -1 ? d.d === daysInMonth(d.y, d.m) : d.d === v;
}

/** n이 규칙에 맞는 날인가 (간격은 기준일 d0에서 센다) */
export function dayMatches(s: RecSpec, n: number, d0: number): boolean {
  const I = s.interval;
  const d = ymd(n);
  const a = ymd(d0);
  switch (s.freq) {
    case 'DAILY':
      return (n - d0) % I === 0 && (!s.byDay || s.byDay.some((b) => b.wd === weekday(n)));
    case 'WEEKLY': {
      const wk = Math.round((wsOf(n, s) - wsOf(d0, s)) / 7);
      if (wk % I !== 0) return false;
      return (s.byDay ?? [{ wd: weekday(d0) }]).some((b) => b.wd === weekday(n));
    }
    case 'MONTHLY': {
      const md = d.y * 12 + d.m - (a.y * 12 + a.m);
      if (md % I !== 0) return false;
      if (s.byDay) return s.byDay.some((b) => (b.n ? nthWeekdayMatches(n, b.wd, b.n) : weekday(n) === b.wd));
      return (s.byMonthDay ?? [a.d]).some((v) => monthDayMatches(n, v));
    }
    case 'YEARLY': {
      if (s.lunar) {
        const l = solarToLunar(n);
        const l0 = solarToLunar(d0);
        if (!l || !l0 || (l.y - l0.y) % I !== 0) return false;
        if (l.m !== s.lunar.m || l.leap !== s.lunar.leap) return false;
        const len = lunarMonthLength(l.y, l.m, l.leap) ?? 30;
        return l.d === Math.min(s.lunar.d === -1 ? len : s.lunar.d, len);
      }
      if ((d.y - a.y) % I !== 0) return false;
      if (!(s.byMonth ?? [a.m]).includes(d.m)) return false;
      if (s.byDay) return s.byDay.some((b) => (b.n ? nthWeekdayMatches(n, b.wd, b.n) : weekday(n) === b.wd));
      return (s.byMonthDay ?? [a.d]).some((v) => monthDayMatches(n, v));
    }
    default:
      return false;
  }
}

/** from(포함)부터 규칙에 맞는 첫날 (간격 무시: 첫 번째 일정이 기준이 된다) */
export function firstDay(s: RecSpec, from: number, skipFrom = false): number | null {
  const one: RecSpec = { ...s, interval: 1 };
  if (s.freq === 'WEEKLY' && !s.byDay) one.byDay = [{ wd: weekday(from) }];
  for (let n = from + (skipFrom ? 1 : 0), k = 0; k < 366 * 40; n++, k++) if (dayMatches(one, n, from)) return n;
  return null;
}

/** 반복 일정의 실제 시각들 (ms). start = 첫 번째 일정 시각 */
export function expand(s: RecSpec, start: number, tz: TimeZone, limit: number, after = -Infinity, until = Infinity): number[] {
  const out: number[] = [];
  if (s.perPeriod) return out; // 횟수만 있으면 날짜를 정할 수 없다
  const end = Math.min(until, s.until ?? Infinity);
  const max = s.count ?? Infinity;
  let made = 0;
  if (s.freq === 'HOURLY' || s.freq === 'MINUTELY') {
    const step = s.interval * (s.freq === 'HOURLY' ? 3600000 : 60000);
    for (let t = start; out.length < limit && made < max && t <= end; t += step, made++) if (t >= after) out.push(t);
    return out;
  }
  const w = toWall(start, tz);
  const d0 = dayNum(w.y, w.m, w.d);
  const at = (n: number, min?: number) => {
    const d = ymd(n);
    if (min === undefined) return fromWall({ y: d.y, m: d.m, d: d.d, h: w.h, mi: w.mi, s: w.s, ms: 0 }, tz);
    return fromWall({ y: d.y, m: d.m, d: d.d, h: Math.floor(min / 60), mi: min % 60, s: 0, ms: 0 }, tz);
  };
  const spec: RecSpec = s.freq === 'WEEKLY' && !s.byDay ? { ...s, byDay: [{ wd: weekday(d0) }] } : s;
  const times: Array<number | undefined> = s.minutes && s.minutes.length > 1 ? s.minutes : [undefined];
  days: for (let n = d0, k = 0; out.length < limit && made < max && k < 366 * 200; n++, k++) {
    if (!dayMatches(spec, n, d0) || s.skipDay?.(n)) continue;
    for (const min of times) {
      const t = at(n, min);
      if (t < start) continue; // 첫날에 이미 지난 시각
      if (t > end) break days;
      if (out.length >= limit || made >= max) break days;
      made++;
      if (t >= after) out.push(t);
    }
  }
  return out;
}

// ── RRULE ────────────────────────────────────────────────

function stamp(t: number, tz: TimeZone, utc: boolean): string {
  const w = utc ? toWall(t, 0) : toWall(t, tz);
  const p = (n: number, k = 2) => String(n).padStart(k, '0');
  return `${p(w.y, 4)}${p(w.m)}${p(w.d)}T${p(w.h)}${p(w.mi)}${p(w.s)}${utc ? 'Z' : ''}`;
}

export function rruleOf(s: RecSpec, allDay: boolean, tz: TimeZone): string {
  const parts: string[] = [];
  if (s.lunar) parts.push('RSCALE=DANGI');
  parts.push(`FREQ=${s.freq}`);
  if (s.interval > 1) parts.push(`INTERVAL=${s.interval}`);
  if (s.freq === 'WEEKLY' && s.interval > 1) parts.push(`WKST=${s.weekStart === 'sunday' ? 'SU' : 'MO'}`);
  if (s.byDay) parts.push(`BYDAY=${s.byDay.map((b) => `${b.n ?? ''}${DAY_CODE[b.wd]}`).join(',')}`);
  if (s.lunar) {
    parts.push(`BYMONTH=${s.lunar.m}${s.lunar.leap ? 'L' : ''}`, `BYMONTHDAY=${s.lunar.d}`);
    if (s.lunar.d === 30 || s.lunar.d === -1) parts.push('SKIP=BACKWARD');
  } else {
    if (s.byMonth) parts.push(`BYMONTH=${s.byMonth.join(',')}`);
    if (s.byMonthDay) parts.push(`BYMONTHDAY=${s.byMonthDay.join(',')}`);
  }
  if (s.minutes && s.minutes.length > 1) {
    // BYHOUR×BYMINUTE는 모든 조합이라, 시각들이 그 조합과 같을 때만 쓴다 (9:00·18:00은 되고 9:00·18:30은 안 됨)
    const hs = [...new Set(s.minutes.map((m) => Math.floor(m / 60)))];
    const ms = [...new Set(s.minutes.map((m) => m % 60))];
    if (hs.length * ms.length === s.minutes.length) parts.push(`BYHOUR=${hs.join(',')}`, `BYMINUTE=${ms.join(',')}`);
  }
  if (s.top) parts.push('BYMINUTE=0');
  if (s.count) parts.push(`COUNT=${s.count}`);
  if (s.until !== undefined) {
    if (allDay) {
      const w = toWall(s.until, tz);
      parts.push(`UNTIL=${String(w.y).padStart(4, '0')}${String(w.m).padStart(2, '0')}${String(w.d).padStart(2, '0')}`);
    } else parts.push(`UNTIL=${stamp(s.until, tz, true)}`);
  }
  return parts.join(';');
}

export function icalOf(s: RecSpec, start: number, allDay: boolean, tz: TimeZone): string {
  let dt: string;
  if (allDay) dt = `DTSTART;VALUE=DATE:${stamp(start, tz, false).slice(0, 8)}`;
  else if (typeof tz === 'string') dt = `DTSTART;TZID=${tz}:${stamp(start, tz, false)}`;
  else dt = `DTSTART:${stamp(start, tz, true)}`;
  return `${dt}\nRRULE:${rruleOf(s, allDay, tz)}`;
}

// ── 한국어 설명 ─────────────────────────────────────────

function hmText(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const mi = min % 60;
  return `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}시${mi ? ` ${mi}분` : ''}`;
}

function daysText(byDay: Array<{ wd: number; n?: number }>): string {
  const set = byDay.map((b) => b.wd).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const key = set.join(',');
  if (key === '1,2,3,4,5') return '평일';
  if (key === '6,0') return '주말';
  if (set.length === 1) return `${WD_NAME[set[0]]}요일`;
  return set.map((d) => WD_NAME[d]).join('·') + '요일';
}

export function describeRec(s: RecSpec, tz: TimeZone): string {
  const I = s.interval;
  let t = '';
  if (s.perPeriod) {
    const k = s.perPeriod;
    t = s.freq === 'DAILY' ? `하루 ${k}번` : `${s.freq === 'WEEKLY' ? '주' : s.freq === 'MONTHLY' ? '월' : '연'} ${k}회`;
    if (s.minutes && s.minutes.length > 1) t += ' ' + s.minutes.map(hmText).join('·');
    else if (s.minute !== undefined) t += ' ' + hmText(s.minute);
    return t;
  }
  switch (s.freq) {
    case 'MINUTELY':
      t = `${I}분마다`;
      break;
    case 'HOURLY':
      t = s.top ? '매시 정각' : I > 1 ? `${I}시간마다` : '매시간';
      break;
    case 'DAILY':
      t = I === 2 ? '격일' : I > 1 ? `${I}일마다` : '매일';
      break;
    case 'WEEKLY': {
      const days = s.byDay ? daysText(s.byDay) : '';
      if (I === 1 && (days === '평일' || days === '주말')) t = days === '평일' ? '평일' : '주말마다';
      else t = `${I === 2 ? '격주' : I > 1 ? `${I}주마다` : '매주'}${days ? ' ' + days : ''}`;
      break;
    }
    case 'MONTHLY': {
      t = I === 2 ? '격월' : I > 1 ? `${I}개월마다` : '매달';
      if (s.byDay) t += ' ' + s.byDay.map((b) => `${b.n === -1 ? '마지막' : ORD[b.n ?? 0]} ${WD_NAME[b.wd]}요일`).join('·');
      else if (s.byMonthDay) t += ' ' + s.byMonthDay.map((v) => (v === -1 ? '말일' : `${v}일`)).join('·');
      break;
    }
    case 'YEARLY': {
      t = I > 1 ? `${I}년마다` : '매년';
      if (s.lunar) t += ` 음력 ${s.lunar.leap ? '윤' : ''}${s.lunar.m}월 ${s.lunar.d === -1 ? '그믐' : s.lunar.d + '일'}`;
      else {
        if (s.byMonth) t += ` ${s.byMonth.join('·')}월`;
        if (s.byDay) t += ' ' + s.byDay.map((b) => `${b.n === -1 ? '마지막' : ORD[b.n ?? 0]} ${WD_NAME[b.wd]}요일`).join('·');
        else if (s.byMonthDay) t += ' ' + s.byMonthDay.map((v) => (v === -1 ? '말일' : `${v}일`)).join('·');
      }
    }
  }
  if (s.freq !== 'HOURLY' && s.freq !== 'MINUTELY') {
    if (s.minutes && s.minutes.length > 1) t += ' ' + s.minutes.map(hmText).join('·');
    else if (s.minute !== undefined) t += ' ' + hmText(s.minute);
  }
  if (s.count) t += `, ${s.count}번`;
  if (s.until !== undefined) {
    const w = toWall(s.until, tz);
    t += `, ${w.y}년 ${w.m}월 ${w.d}일까지`;
  }
  if (s.except?.length) t += `, ${s.except.map((e) => (e === 'holidays' ? '공휴일' : '주말')).join('·')} 제외`;
  return t;
}

export { addMonths };
