// 결과를 확인 화면용 한국어로: "12월 25일 (금) 오후 3시"

import type { ParsedComponents, ParsedResult } from './resolve.js';
import { toWall, type TimeZone } from './tz.js';

const WD = ['일', '월', '화', '수', '목', '금', '토'];

export interface DescribeOptions {
  /** 연도 표시: 'auto'는 기준 시각과 해가 다를 때만 */
  year?: 'auto' | 'always' | 'never';
  /** 기준 시각 (연도 'auto' 판단용). 기본: 결과의 ref */
  ref?: Date;
  timezone?: TimeZone;
}

function timeText(c: ParsedComponents): string {
  const h = c.get('hour') ?? 0;
  const mi = c.get('minute') ?? 0;
  const ap = h < 12 ? '오전' : '오후';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${ap} ${h12}시${mi ? ` ${mi}분` : ''}`;
}

function dateText(c: ParsedComponents, refYear: number, year: DescribeOptions['year']): string {
  const y = c.get('year')!;
  const showYear = year === 'always' || (year !== 'never' && y !== refYear);
  return `${showYear ? `${y}년 ` : ''}${c.get('month')}월 ${c.get('day')}일 (${WD[c.get('weekday')!]})`;
}

function sameDay(a: ParsedComponents, b: ParsedComponents): boolean {
  return a.get('year') === b.get('year') && a.get('month') === b.get('month') && a.get('day') === b.get('day');
}

export function describe(r: ParsedResult | ParsedComponents, opts: DescribeOptions = {}): string {
  const result = 'start' in r ? r : null;
  const start = result ? result.start : (r as ParsedComponents);
  const end = result?.end;
  const ref = opts.ref ?? result?.ref ?? new Date();
  const refYear = toWall(ref.getTime(), opts.timezone ?? 'Asia/Seoul').y;
  const hasTime = (c: ParsedComponents) => c.isCertain('hour') || 'hour' in c.known;
  const one = (c: ParsedComponents) => dateText(c, refYear, opts.year) + (hasTime(c) ? ` ${timeText(c)}` : '');
  if (result?.recurrence?.timesPerPeriod) return result.recurrence.text; // 횟수만 있으면 첫 일정이 없다
  if (result?.recurrence) return `${result.recurrence.text} (첫 번째: ${dateText(start, refYear, opts.year)})`;
  if (!end) return one(start);
  if (sameDay(start, end) && hasTime(start) && hasTime(end)) return `${dateText(start, refYear, opts.year)} ${timeText(start)} ~ ${timeText(end)}`;
  return `${one(start)} ~ ${one(end)}`;
}
