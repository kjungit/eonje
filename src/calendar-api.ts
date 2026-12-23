// 날짜(Date) 단위로 쓰는 달력 도구: 공휴일, 영업일, 음력 변환

import { dayNum, lunarToSolar, solarToLunar, ymd } from './calendar.js';
import { addBusinessDaysNum, isBusinessDayNum, isHolidayDay, publicHolidays, type Holiday, type HolidayOptions } from './holidays.js';
import { fromWall, toWall, type TimeZone } from './tz.js';

export type { Holiday, HolidayOptions };
export { publicHolidays, KNOWN_EXTRA_HOLIDAYS } from './holidays.js';

export interface CalendarOptions extends HolidayOptions {
  /** 날짜를 볼 시간대. 기본 'Asia/Seoul' */
  timezone?: TimeZone;
}

function toDay(date: Date | string, tz: TimeZone): number {
  if (typeof date === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!m) throw new RangeError(`날짜 형식은 YYYY-MM-DD: ${date}`);
    return dayNum(+m[1], +m[2], +m[3]);
  }
  const w = toWall(date.getTime(), tz);
  return dayNum(w.y, w.m, w.d);
}

/** 공휴일(일요일·대체공휴일·선거일 포함)인가 */
export function isHoliday(date: Date | string, opts: CalendarOptions = {}): boolean {
  return isHolidayDay(toDay(date, opts.timezone ?? 'Asia/Seoul'), opts);
}

/** 영업일(월~금, 공휴일 아님)인가 */
export function isBusinessDay(date: Date | string, opts: CalendarOptions = {}): boolean {
  return isBusinessDayNum(toDay(date, opts.timezone ?? 'Asia/Seoul'), opts);
}

/** 영업일 n일 뒤 (음수면 앞). 시각은 그대로 둔다 */
export function addBusinessDays(date: Date, n: number, opts: CalendarOptions = {}): Date {
  const tz = opts.timezone ?? 'Asia/Seoul';
  const w = toWall(date.getTime(), tz);
  const d = ymd(addBusinessDaysNum(dayNum(w.y, w.m, w.d), n, opts));
  return new Date(fromWall({ ...w, y: d.y, m: d.m, d: d.d }, tz));
}

export interface LunarDate {
  year: number;
  month: number;
  day: number;
  /** 윤달 */
  leap: boolean;
}

/** 양력 → 음력 (2000~2061은 내장 표, 그 밖은 Intl). 계산할 수 없으면 null */
export function toLunar(date: Date | string, opts: { timezone?: TimeZone } = {}): LunarDate | null {
  const l = solarToLunar(toDay(date, opts.timezone ?? 'Asia/Seoul'));
  return l ? { year: l.y, month: l.m, day: l.d, leap: l.leap } : null;
}

/** 음력 → 양력. 그 시간대의 정오 Date. 없는 날이면 null */
export function fromLunar(year: number, month: number, day: number, opts: { leap?: boolean; timezone?: TimeZone } = {}): Date | null {
  const n = lunarToSolar(year, month, day, !!opts.leap);
  if (n === null) return null;
  const d = ymd(n);
  return new Date(fromWall({ y: d.y, m: d.m, d: d.d, h: 12, mi: 0, s: 0, ms: 0 }, opts.timezone ?? 'Asia/Seoul'));
}
