// eonje: 한국어 날짜·시간 표현 파서

import { normalizeText } from './normalize.js';
import { tokenize, type DayPart } from './tokens.js';
import {
  DEFAULT_DAY_PARTS,
  resolveAll,
  type ParsedResult,
  type ResolvedOptions,
} from './resolve.js';
import { checkTimeZone, toWall, type TimeZone } from './tz.js';
import type { HolidayOptions } from './holidays.js';

export { describe, type DescribeOptions } from './describe.js';
export { ParsedComponents, occurrences } from './resolve.js';
export type { Ambiguity, AmbiguityKind, Component, ParsedResult, Recurrence, Role } from './resolve.js';
export type { DayPart } from './tokens.js';
export type { TimeZone } from './tz.js';
export { HOLIDAYS, holidayDay } from './calendar.js';
export {
  addBusinessDays,
  fromLunar,
  isBusinessDay,
  isHoliday,
  KNOWN_EXTRA_HOLIDAYS,
  publicHolidays,
  toLunar,
  type CalendarOptions,
  type Holiday,
  type HolidayOptions,
  type LunarDate,
} from './calendar-api.js';

export const VERSION = '0.4.0';

export interface ParseOptions {
  /** 기준 시각. 기본: 지금 */
  ref?: Date | number;
  /** 결과를 계산할 시간대 (IANA 이름 또는 분 단위 오프셋). 기본: 'Asia/Seoul' — 서버 시간대와 무관 */
  timezone?: TimeZone;
  /** "금요일", "25일", "3시"를 앞으로 올 날짜로 (일정 앱 기준). 기본: true */
  forward?: boolean;
  /** 오전·오후가 없을 때: 'auto'(1~6시 오후, 7~11시 오전, 날짜 없으면 가장 가까운 앞 시각) | 'am' | 'pm' | '24h'. 기본: 'auto' */
  meridiem?: 'auto' | 'am' | 'pm' | '24h';
  /** "다음 금요일": 'nearest'(가장 가까운 금요일) | 'nextWeek'(다음 주 금요일). 기본: 'nearest' */
  nextWeekday?: 'nearest' | 'nextWeek';
  /** 한 주의 시작. 기본: 'monday' */
  weekStart?: 'monday' | 'sunday';
  /** 명절·기념일 이름 인식. 기본: true */
  holidays?: boolean;
  /** "아침에", "저녁에"처럼 때만 있는 표현도 결과로. 기본: false (오탐 방지) */
  loneDayParts?: boolean;
  /** 때만 있을 때 쓸 시각 (시). 기본: 새벽 5, 아침 8, 오전 9, 점심 12, 낮 13, 오후 15, 저녁 18, 밤 21 */
  dayParts?: Partial<Record<DayPart, number>>;
  /** 더할 휴일 (영업일 계산·"다음 공휴일"에 씀): 'YYYY-MM-DD' 또는 [날짜, 이름] */
  extraHolidays?: HolidayOptions['extraHolidays'];
  /** 확인된 선거일·임시공휴일 목록을 쓸지. 기본 true */
  knownExtraHolidays?: boolean;
  /** 사건 기준 기간("구매 후 14일 이내", "출발 3일 전")의 기준 시각. 키는 사건 낱말 ("구매", "출발") */
  anchors?: Record<string, Date | number>;
  /** 기준을 모르는 사건 기준 기간: 'skip'(빼기, 기본) | 'flag'(지금부터 계산하고 모호함 표시) */
  eventRelative?: 'skip' | 'flag';
  /** "추석 선물"처럼 명절 이름이 꾸미는 말일 때: 'skip'(빼기, 기본) | 'keep' */
  holidayModifiers?: 'skip' | 'keep';
  /** 잘 알려진 제목("내일을 향해 쏴라", "오늘의 집")과 『』「」《》〈〉<> 안은 건너뛰기. 기본 true */
  titles?: boolean;
  /** 날짜로 읽지 않을 말 (서비스 이름 등) */
  exclude?: Array<string | RegExp>;
  /** "지금", "당장"만 있는 표현도 결과로 (기준 시각). 기본 false: 실제 글에서는 "지금도", "지금까지"처럼 일정이 아닌 경우가 대부분.
   *  "지금부터 2시간"처럼 범위의 시작으로는 늘 쓴다 */
  now?: boolean;
  /** "주 3회", "일주일에 세 번", "하루 3번"처럼 횟수만 있는 반복도 결과로. 기본 false: 요일·날짜가 없어 일정을 정할 수 없고,
   *  일반 글에서는 일정이 아닌 경우가 많다. 켜면 `recurrence.timesPerPeriod`가 붙는다 */
  frequency?: boolean;
}

function resolveOptions(o: ParseOptions): ResolvedOptions {
  const ref = o.ref === undefined ? Date.now() : typeof o.ref === 'number' ? o.ref : o.ref.getTime();
  if (!Number.isFinite(ref)) throw new RangeError('ref가 올바른 시각이 아니에요');
  const timezone = o.timezone ?? 'Asia/Seoul';
  checkTimeZone(timezone);
  return {
    ref,
    timezone,
    forward: o.forward ?? true,
    meridiem: o.meridiem ?? 'auto',
    nextWeekday: o.nextWeekday ?? 'nearest',
    weekStart: o.weekStart ?? 'monday',
    holidays: o.holidays ?? true,
    loneDayParts: o.loneDayParts ?? false,
    dayParts: { ...DEFAULT_DAY_PARTS, ...o.dayParts },
    holidayOpts: { extraHolidays: o.extraHolidays, knownExtraHolidays: o.knownExtraHolidays },
    anchors: o.anchors ?? {},
    eventRelative: o.eventRelative ?? 'skip',
    holidayModifiers: o.holidayModifiers ?? 'skip',
    now: o.now ?? false,
    frequency: o.frequency ?? false,
  };
}

function args(ref?: Date | number | ParseOptions, options?: ParseOptions): ParseOptions {
  if (ref instanceof Date || typeof ref === 'number') return { ...options, ref };
  return { ...ref, ...options };
}

/**
 * 문장에서 날짜·시간 표현을 모두 찾는다.
 *
 * ```ts
 * parse('내일 오후 3시에 강남역에서 보자')
 * parse('3시에 보자', new Date('2026-12-22T10:00:00+09:00'))
 * parse('다음 금요일', { nextWeekday: 'nextWeek' })
 * ```
 */
export function parse(text: string, ref?: Date | number | ParseOptions, options?: ParseOptions): ParsedResult[] {
  if (typeof text !== 'string') throw new TypeError('text는 문자열이어야 해요');
  const po = args(ref, options);
  const o = resolveOptions(po);
  if (!text) return [];
  const { text: norm, map } = normalizeText(text);
  const atoms = tokenize(norm, { holidays: o.holidays, titles: po.titles, exclude: po.exclude, refYear: toWall(o.ref, o.timezone).y });
  if (!atoms.length) return [];
  const refDate = new Date(o.ref);
  return resolveAll(atoms, norm, o).map(({ s, e, r }) => {
    const index = map ? map[s] : s;
    const end = map ? map[e] : e;
    const result: ParsedResult = {
      index,
      text: text.slice(index, end),
      ref: refDate,
      ...r,
      date() {
        return this.start.date();
      },
    };
    if (!result.role) delete result.role;
    if (!result.end) delete result.end;
    if (!result.recurrence) delete result.recurrence;
    return result;
  });
}

/** 첫 번째 날짜·시간을 Date로. 없으면 null */
export function parseDate(text: string, ref?: Date | number | ParseOptions, options?: ParseOptions): Date | null {
  const r = parse(text, ref, options);
  return r.length ? r[0].start.date() : null;
}

/** 기본 옵션을 고정한 파서 */
export function createParser(defaults: ParseOptions = {}) {
  return {
    parse: (text: string, options?: ParseOptions) => parse(text, { ...defaults, ...options }),
    parseDate: (text: string, options?: ParseOptions) => parseDate(text, { ...defaults, ...options }),
  };
}
