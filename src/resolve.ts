// 2단계: 조각들을 표현으로 묶고, 범위를 합치고, 실제 날짜로 계산한다.

import type {
  Atom,
  ConnAtom,
  DayPart,
  DurAtom,
  TimeAtom,
} from './tokens.js';
import { addMonths, dayNum, daysInMonth, holidayDay, lunarMonthLength, lunarToSolar, solarToLunar, weekday, ymd } from './calendar.js';
import { fromWall, toWall, type TimeZone, type Wall } from './tz.js';
import { addBusinessDaysNum, isHolidayDay, nextHoliday, nextSubstitute, type HolidayOptions } from './holidays.js';
import { describeRec, expand, firstDay, icalOf, rruleOf, type Freq, type RecSpec } from './recur.js';
import { HOLIDAYS, LUNAR_MD_OF } from './calendar.js';

export type Component = 'year' | 'month' | 'day' | 'weekday' | 'hour' | 'minute' | 'second' | 'millisecond';

export type AmbiguityKind =
  | 'frequency'
  | 'meridiem'
  | 'midnight'
  | 'nightHour'
  | 'lateNight'
  | 'dawn'
  | 'nextWeekday'
  | 'sameWeekday'
  | 'weekStart'
  | 'weekend'
  | 'past'
  | 'typo'
  | 'weekdayMismatch'
  | 'lunarShortMonth'
  | 'eventRelative';

export interface Ambiguity {
  kind: AmbiguityKind;
  /** 사용자에게 그대로 보여 줄 수 있는 한국어 설명 */
  message: string;
  /** 다르게 읽을 수 있는 시각들 (시작 시각 기준) */
  alternatives: Date[];
}

export type Role = 'from' | 'until' | 'before' | 'after' | 'within';

export interface ResolvedOptions {
  ref: number;
  timezone: TimeZone;
  forward: boolean;
  meridiem: 'auto' | 'am' | 'pm' | '24h';
  nextWeekday: 'nearest' | 'nextWeek';
  weekStart: 'monday' | 'sunday';
  holidays: boolean;
  loneDayParts: boolean;
  dayParts: Record<DayPart, number>;
  holidayOpts: HolidayOptions;
  /** 사건 기준 기간의 기준 시각 ("구매" → 주문 시각) */
  anchors: Record<string, Date | number>;
  eventRelative: 'skip' | 'flag';
  holidayModifiers: 'skip' | 'keep';
  now: boolean;
  frequency: boolean;
}

export const DEFAULT_DAY_PARTS: Record<DayPart, number> = {
  dawn: 5,
  morning: 8,
  am: 9,
  lunch: 12,
  day: 13,
  pm: 15,
  evening: 18,
  night: 21,
};

// ── 결과 형식 ────────────────────────────────────────────

export class ParsedComponents {
  readonly known: Partial<Record<Component, number>>;
  readonly implied: Partial<Record<Component, number>>;
  private readonly tz!: TimeZone;

  constructor(known: Partial<Record<Component, number>>, implied: Partial<Record<Component, number>>, tz: TimeZone) {
    this.known = known;
    this.implied = implied;
    Object.defineProperty(this, 'tz', { value: tz, enumerable: false });
  }

  get(c: Component): number | undefined {
    return this.known[c] ?? this.implied[c];
  }

  /** 문장에 적혀 있던 값인가 (추정이 아닌가) */
  isCertain(c: Component): boolean {
    return c in this.known;
  }

  date(): Date {
    const g = (c: Component) => this.get(c) ?? 0;
    return new Date(
      fromWall({ y: g('year'), m: g('month'), d: g('day'), h: g('hour'), mi: g('minute'), s: g('second'), ms: g('millisecond') }, this.tz),
    );
  }

  toJSON() {
    return { known: this.known, implied: this.implied, date: this.date().toISOString() };
  }
}

export interface ParsedResult {
  /** 문장 안 시작 위치 (UTF-16) */
  index: number;
  /** 찾은 원문 */
  text: string;
  ref: Date;
  start: ParsedComponents;
  end?: ParsedComponents;
  /** "~부터"(from), "~까지"(until), "~전"(before), "~이후"(after), "~이내"(within) */
  role?: Role;
  /** 모호해서 추정한 부분. 비어 있으면 확실 */
  ambiguities: Ambiguity[];
  tags: string[];
  /** 반복 일정이면 규칙. start는 첫 번째 일정 */
  recurrence?: Recurrence;
  date(): Date;
}

// ── 내부 표현 ────────────────────────────────────────────

interface Point {
  day: number;
  min: number;
  sec: number;
  ms: number;
  known: Set<Component>;
}

interface Amb {
  kind: AmbiguityKind;
  message: string;
  alts: Point[];
}

interface Res {
  start: Point;
  end?: Point;
  amb: Amb[];
  tags: string[];
  rec?: RecSpec;
  ym?: { y: number; m: number };
  dayPart?: DayPart;
  ampm?: 'am' | 'pm';
}

interface Ctx {
  o: ResolvedOptions;
  w: Wall;
  today: number;
  nowMin: number;
}

interface Expr {
  atoms: Atom[];
  cats: string;
  s: number;
  e: number;
}

function catOf(a: Atom): string {
  switch (a.t) {
    case 'year':
      return 'Y';
    case 'month':
    case 'relMonth':
      return 'M';
    case 'day':
      return 'D';
    case 'part':
      return 'P';
    case 'ymd':
      return 'N';
    case 'relDay':
      return 'R';
    case 'relWeek':
      return 'K';
    case 'weekday':
      return 'W';
    case 'weekend':
      return 'E';
    case 'holiday':
      return 'H';
    case 'wdParen':
      return 'w';
    case 'dur':
      return a.ms ? 'U' : 'V';
    case 'dayPart':
      return 'A';
    case 'time':
      return 'T';
    case 'sameTime':
      return 'S';
    case 'now':
      return 'Z';
    case 'season':
      return 'Q';
    case 'nthWeek':
      return 'X';
    case 'edge':
      return 'G';
    case 'lunar':
      return 'L';
    case 'holidayRef':
      return 'J';
    case 'every':
      return 'F';
    case 'weekdays':
      return 'B';
    case 'count':
      return 'C';
    default:
      return '';
  }
}

const ORDER = 'YLMXDPQNRKWEBHJGVwATSZUFC';
const canon = (cats: string) => [...ORDER].filter((c) => cats.includes(c)).join('');
const TIME_CATS = /[ATSZU]/;
const BASE_SHAPES = ['', 'Y', 'M', 'D', 'HD', 'ED', 'YM', 'MD', 'YMD', 'MP', 'YMP', 'YP', 'P', 'N', 'R', 'K', 'KW', 'KE', 'E', 'W', 'H', 'YH', 'V', 'Q', 'YQ', 'MX', 'YMX', 'MXW', 'YMXW', 'YG', 'MG', 'YMG', 'HG', 'YHG', 'KG', 'EG', 'KEG', 'QG', 'YQG', 'MXG', 'YMXG', 'RV', 'LMD', 'YLMD', 'LN', 'YLN', 'J', 'HJ'];
const DATE_SHAPES: string[] = [...BASE_SHAPES];
for (const v of ['N', 'R', 'MD', 'YMD', 'D']) DATE_SHAPES.push(v + 'W', v + 'w', v + 'Ww');

// 반복("매주", "마다", "평일")이 있는 표현의 날짜 모양
const REC_SHAPES = ['W', 'E', 'B', 'D', 'MD', 'XW', 'MXW', 'H', 'LMD'];

function canAdd(ex: Expr, a: Atom): boolean {
  const c = catOf(a);
  if (!c || ex.cats.includes(c)) return false;
  // 방향 없는 기간("하루", "20년")은 다른 조각과 묶지 않는다 ("오늘 하루", "오늘20년만에")
  const dur0 = (x: Atom) => x.t === 'dur' && x.dir === 0;
  if (dur0(a) || ex.atoms.some(dur0)) return false;
  // 횟수만 있는 반복("주 3회")은 시각·요일·총횟수하고만 묶는다 ("주 2회 25일에"의 25일은 따로)
  const perF = (x: Atom) => x.t === 'every' && x.per !== undefined;
  if ((perF(a) || ex.atoms.some(perF)) && /[^ATWEBCF]/.test(ex.cats + c)) return false;
  if (c === 'C') return /[FB]/.test(ex.cats);
  const isDate = !TIME_CATS.test(c) && c !== 'F';
  if (isDate && TIME_CATS.test(ex.cats)) return false;
  const next = canon(ex.cats + c);
  if (/[ZU]/.test(next) && next.length > 1) return false;
  if (next.includes('T') && next.includes('S')) return false;
  const d = next.replace(/[ATSZUFC]/g, '');
  if (/[FB]/.test(next)) return d === '' || REC_SHAPES.some((sh) => [...d].every((ch) => sh.includes(ch)));
  return DATE_SHAPES.some((sh) => [...d].every((ch) => sh.includes(ch)));
}

const JOIN_GAP = /^[\s,]*(?:(?:에|의|쯤|경|께|즈음|인)[\s,]*)?$/;
const ADJ_GAP = /^\s*$/;

function find<K extends Atom['t']>(atoms: Atom[], t: K): Extract<Atom, { t: K }> | undefined {
  return atoms.find((a) => a.t === t) as Extract<Atom, { t: K }> | undefined;
}

const WD_NAME = ['일', '월', '화', '수', '목', '금', '토'];
const SUB_GROUP: Record<string, string> = {
  seollal: '설날', chuseok: '추석', samiljeol: '삼일절', children: '어린이날', buddha: '부처님 오신 날', liberation: '광복절',
  foundation: '개천절', hangul: '한글날', christmas: '성탄절', labor: '노동절', constitution: '제헌절',
};

// ── 계산 ─────────────────────────────────────────────────

function pointOf(t: number, c: Ctx, known: Component[]): Point {
  const w = toWall(t, c.o.timezone);
  return { day: dayNum(w.y, w.m, w.d), min: w.h * 60 + w.mi, sec: w.s, ms: w.ms, known: new Set(known) };
}

function applyDur(c: Ctx, dur: DurAtom, sign: number, base?: number): number {
  const w = base === undefined ? c.w : toWall(base, c.o.timezone);
  if (dur.biz) {
    const b = ymd(addBusinessDaysNum(dayNum(w.y, w.m, w.d), sign * dur.d, c.o.holidayOpts));
    return fromWall({ y: b.y, m: b.m, d: b.d, h: w.h, mi: w.mi, s: w.s, ms: w.ms }, c.o.timezone);
  }
  const a = addMonths(w.y, w.m, w.d, sign * (dur.y * 12 + dur.mo));
  const n = dayNum(a.y, a.m, a.d) + sign * dur.d;
  const b = ymd(n);
  return fromWall({ y: b.y, m: b.m, d: b.d, h: w.h, mi: w.mi, s: w.s, ms: w.ms }, c.o.timezone) + sign * dur.ms;
}

function hourOptions(
  T: TimeAtom,
  dp: DayPart | undefined,
  ampm: 'am' | 'pm' | undefined,
  o: ResolvedOptions,
): { cands: number[]; alts: number[]; kind?: AmbiguityKind } {
  if (T.noon) return { cands: [12], alts: [] };
  if (T.midnight) return { cands: [24], alts: [0], kind: 'midnight' };
  const h = T.h;
  if (h === 0 || h >= 13) return { cands: [h], alts: [] };
  // "03시", "05:30": 0을 붙여 쓴 24시간제는 쓴 그대로
  if (T.padded && !ampm && !dp) return { cands: [h], alts: [] };
  if (dp === 'am') ampm = ampm || 'am';
  if (dp === 'pm') ampm = ampm || 'pm';
  if (ampm === 'am') return h === 12 ? { cands: [0], alts: [12], kind: 'meridiem' } : { cands: [h], alts: [] };
  if (ampm === 'pm') return { cands: [h === 12 ? 12 : h + 12], alts: [] };
  switch (dp) {
    case 'dawn':
      return { cands: [h === 12 ? 0 : h], alts: [] };
    case 'morning':
      return { cands: [h], alts: [] };
    case 'lunch':
      return { cands: [h >= 10 ? h : h + 12], alts: [] };
    case 'day':
      return { cands: [h >= 8 ? h : h + 12], alts: [] };
    case 'evening':
      return { cands: [h === 12 ? 24 : h + 12], alts: [] };
    case 'night':
      if (h === 12) return { cands: [24], alts: [] };
      if (h <= 5) return { cands: [h + 24], alts: [h], kind: 'nightHour' };
      return { cands: [h + 12], alts: [] };
  }
  if (o.meridiem === 'am') return { cands: [h % 12], alts: [] };
  if (o.meridiem === 'pm') return { cands: [(h % 12) + 12], alts: [] };
  if (o.meridiem === '24h') return { cands: [h], alts: [] };
  // 일정 관습: 1~6시는 오후, 7~11시는 오전, 12시는 정오 (날짜가 정해진 경우).
  // 날짜가 없으면 가능한 것 중 가장 가까운 앞날을 고른다.
  if (h <= 6) return { cands: [h + 12], alts: [h], kind: 'meridiem' };
  if (h <= 11) return { cands: [h, h + 12], alts: [], kind: 'meridiem' };
  return { cands: [12, 24], alts: [], kind: 'meridiem' };
}

function hm(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mi = m % 60;
  const ap = h < 12 ? '오전' : '오후';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${ap} ${h12}시${mi ? ` ${mi}분` : ''}`;
}

function resolveExpr(ex: Expr, c: Ctx, anchorDay: number, anchorMin: number, inh?: Res): Res | null {
  const o = c.o;
  const at = ex.atoms;
  const today = c.today;
  const amb: Amb[] = [];
  const tags: string[] = [];
  const known = new Set<Component>();
  const ymdK = () => {
    known.add('year');
    known.add('month');
    known.add('day');
  };
  const ws = (n: number, start = o.weekStart) => (start === 'sunday' ? n - weekday(n) : n - ((weekday(n) + 6) % 7));
  const wo = (v: number, start = o.weekStart) => (start === 'sunday' ? v : (v + 6) % 7);
  const forward = o.forward || !!inh;

  const Z = find(at, 'now');
  const dur = find(at, 'dur');
  const T = find(at, 'time');
  const A = find(at, 'dayPart');
  const S = find(at, 'sameTime');

  // 지금
  if (Z) {
    const p = pointOf(o.ref, c, ['year', 'month', 'day', 'hour', 'minute', 'second']);
    return { start: p, amb, tags: ['now'] };
  }

  // 사건 기준 기간: "구매 후 14일 이내", "출발 3일 전" → anchors에 기준이 있으면 그것으로, 없으면 빼거나(skip) 표시(flag)
  let base: number | undefined;
  if (dur?.event) {
    const a = o.anchors[dur.event] ?? o.anchors[dur.event + '일'];
    if (a !== undefined) base = typeof a === 'number' ? a : a.getTime();
    else if (o.eventRelative === 'skip') return null;
    else amb.push({ kind: 'eventRelative', message: `"${dur.event}" 기준 기간인데 그 날짜를 몰라 지금부터로 계산했어요`, alts: [] });
    tags.push('eventRelative', `event:${dur.event}`);
  } else if (dur?.policy) {
    // "14일 이내 반품 가능": 기준(구매일)이 문장에 없는 약관 꼴
    if (o.eventRelative === 'skip') return null;
    amb.push({ kind: 'eventRelative', message: '무엇을 기준으로 한 기간인지 문장에 없어 지금부터로 계산했어요', alts: [] });
    tags.push('eventRelative');
  }

  // 기간: "30분 후", "3일 뒤", "3일 이내"
  if (dur && (dur.ms || (!T && !S)) && !A) {
    if (dur.dir === 0) return null;
    const full: Component[] = ['year', 'month', 'day', 'hour', 'minute'];
    if (dur.within) {
      const start = pointOf(base ?? o.ref, c, full);
      const end = pointOf(applyDur(c, dur, 1, base), c, dur.biz ? ['year', 'month', 'day'] : full);
      return { start, end, amb, tags: [...tags, 'duration', 'within', ...(dur.biz ? ['businessDays'] : [])] };
    }
    const t = applyDur(c, dur, dur.dir, base);
    if (dur.ms) return { start: pointOf(t, c, full), amb, tags: [...tags, 'duration'] };
    if (dur.biz) {
      const w = toWall(t, o.timezone);
      return { start: pointOf(t, c, ['year', 'month', 'day']), amb, tags: [...tags, 'duration', 'businessDays'], ym: { y: w.y, m: w.m } };
    }
    const k: Component[] = dur.d ? ['year', 'month', 'day'] : dur.mo ? ['year', 'month'] : ['year'];
    const p = pointOf(t, c, k);
    const w = toWall(t, o.timezone);
    return { start: p, amb, tags: [...tags, 'duration'], ym: { y: w.y, m: w.m } };
  }

  let day: number | undefined;
  let endDay: number | undefined;
  let fixed = false;
  let later = false;
  let refTime = false;
  let lateNight = false;
  let wValidate: number | undefined;
  let ym: { y: number; m: number } | undefined;

  const N = find(at, 'ymd');
  const H = find(at, 'holiday');
  const R = find(at, 'relDay');
  const K = find(at, 'relWeek');
  const W = find(at, 'weekday');
  const E = find(at, 'weekend');
  const Y = find(at, 'year');
  const Mo = find(at, 'month');
  const RM = find(at, 'relMonth');
  const D = find(at, 'day');
  const P = find(at, 'part');
  const wp = find(at, 'wdParen');
  const Q = find(at, 'season');
  const L = find(at, 'lunar');
  const J = find(at, 'holidayRef');
  const X = find(at, 'nthWeek');
  const yearOf = (a: NonNullable<typeof Y>) => (a.rel ? c.w.y + a.v : a.v);

  const flagPast = (lit: number, rolledTo: string) => {
    if (!inh && anchorDay - lit > 0 && anchorDay - lit <= 30) {
      amb.push({
        kind: 'past',
        message: `이미 지난 날짜라 ${rolledTo}로 읽었어요`,
        alts: [{ day: lit, min: 720, sec: 0, ms: 0, known: new Set(known) }],
      });
    }
  };

  if (J) {
    const hopts = o.holidayOpts;
    let r: { n: number; name: string } | null;
    if (J.kind === 'substitute') r = nextSubstitute(today, hopts, H ? SUB_GROUP[H.key] : undefined);
    else if (J.kind === 'next') r = nextHoliday(today, hopts);
    else r = { n: addBusinessDaysNum(today, 1, hopts), name: '영업일' };
    if (!r) return null;
    day = r.n;
    ymdK();
    fixed = true;
    tags.push(J.kind === 'nextBusiness' ? 'businessDays' : 'holiday');
    if (J.kind === 'substitute') tags.push('substitute');
  } else if (L || (Mo?.leap && D)) {
    // 음력 날짜: "음력 3월 5일", "윤6월 3일", "3월 5일(음)"
    const lm = Mo?.v ?? N?.m;
    const ld = D?.v ?? N?.d;
    if (lm === undefined || ld === undefined) return null;
    const leap = !!Mo?.leap;
    const conv = (yy: number): [number, boolean] | null => {
      const len = lunarMonthLength(yy, lm, leap);
      if (len === null) return null;
      const dd = ld === -1 ? len : Math.min(ld, len);
      const n = lunarToSolar(yy, lm, dd, leap);
      return n === null ? null : [n, ld > len];
    };
    let yy = Y ? yearOf(Y) : solarToLunar(today)?.y ?? c.w.y;
    let r = conv(yy);
    if (!Y) for (let k = 0; k < 60 && (r === null || (forward && r[0] < anchorDay)); k++) r = conv(++yy);
    if (!r) return null;
    day = r[0];
    if (r[1]) amb.push({ kind: 'lunarShortMonth', message: `음력 ${yy}년 ${leap ? '윤' : ''}${lm}월은 29일까지라 29일로 읽었어요`, alts: [{ day: day + 1, min: 720, sec: 0, ms: 0, known: new Set<Component>(['year', 'month', 'day']) }] });
    known.add('month');
    known.add('day');
    if (Y) known.add('year');
    fixed = true;
    tags.push('lunar');
  } else if (dur && !dur.ms) {
    // "3일 뒤 오후 2시"
    if (dur.dir === 0) return null;
    const t = applyDur(c, dur, dur.dir, base);
    const w = toWall(t, o.timezone);
    day = dayNum(w.y, w.m, w.d);
    ymdK();
    fixed = true;
    tags.push('duration');
  } else if (N && N.abs !== undefined) {
    return { start: pointOf(N.abs, c, ['year', 'month', 'day', 'hour', 'minute', 'second']), amb, tags: ['iso'] };
  } else if (N) {
    if (N.y) {
      day = dayNum(N.y, N.m, N.d);
      ymdK();
    } else {
      known.add('month');
      known.add('day');
      let y = inh?.ym?.y ?? c.w.y;
      let n = dayNum(y, N.m, Math.min(N.d, daysInMonth(y, N.m)));
      if (forward && n < anchorDay) {
        const lit = n;
        y++;
        n = dayNum(y, N.m, Math.min(N.d, daysInMonth(y, N.m)));
        flagPast(lit, '내년');
      }
      day = n;
    }
    fixed = true;
    if (W) wValidate = W.v;
  } else if (H && !D) {
    const span = (yy: number): [number, number] | null => {
      const n = holidayDay(H.key, yy);
      if (n === null) return null;
      if (H.long) return [n - 1, n + 1];
      const s0 = n + (H.shift || 0);
      return [s0, s0];
    };
    const y = Y ? yearOf(Y) : inh?.ym?.y ?? c.w.y;
    let sp = span(y);
    if (!sp) return null;
    if (!Y && forward && sp[1] < anchorDay) {
      sp = span(y + 1);
      if (!sp) return null;
    }
    day = sp[0];
    if (sp[1] !== sp[0]) endDay = sp[1];
    known.add('month');
    known.add('day');
    if (Y) known.add('year');
    fixed = true;
    tags.push('holiday', `holiday:${H.key}`);
  } else if (R) {
    day = today + R.v;
    ymdK();
    if (R.later) later = true;
    else fixed = true;
    if (R.typo) amb.push({ kind: 'typo', message: `"${R.typo}"를 "${R.typo.replace('래', '레')}"로 읽었어요`, alts: [] });
    if (R.v >= 1 && R.v <= 2 && c.w.h < 5) lateNight = true;
    if (W) wValidate = W.v;
    tags.push('relativeDay');
  } else if (K) {
    const base = ws(today) + 7 * K.v;
    if (W) {
      day = base + wo(W.v);
      ymdK();
      known.add('weekday');
      if (W.v === 0) {
        const other = o.weekStart === 'sunday' ? 'monday' : 'sunday';
        const alt = ws(today, other) + 7 * K.v + wo(0, other);
        if (alt !== day)
          amb.push({
            kind: 'weekStart',
            message: `한 주를 ${o.weekStart === 'sunday' ? '일' : '월'}요일부터로 보고 읽었어요`,
            alts: [{ day: alt, min: 720, sec: 0, ms: 0, known: new Set(known) }],
          });
      }
    } else if (E) {
      day = base + wo(6);
      endDay = day + 1;
      ymdK();
      tags.push('weekend');
    } else if (S) {
      day = today + 7 * K.v;
      ymdK();
    } else {
      day = base;
      endDay = base + 6;
      tags.push('week');
    }
    fixed = true;
  } else if (Q) {
    // 계절: 봄 3~5월, 여름 6~8월, 가을 9~11월, 겨울 12~2월
    const m1 = [3, 6, 9, 12][Q.v];
    const sStart = (yy: number) => dayNum(yy, m1, 1);
    const sEnd = (yy: number) => (Q.v === 3 ? dayNum(yy + 1, 2, daysInMonth(yy + 1, 2)) : dayNum(yy, m1 + 2, daysInMonth(yy, m1 + 2)));
    let yy: number;
    if (Y) yy = yearOf(Y);
    else {
      const occ = [-2, -1, 0, 1].map((k) => c.w.y + k);
      const cur = occ.find((x) => sStart(x) <= today && today <= sEnd(x));
      const upcoming = occ.find((x) => sStart(x) > today)!;
      const past = [...occ].reverse().find((x) => sEnd(x) < today)!;
      yy = Q.mod === 'last' ? past : Q.mod === 'next' ? upcoming : cur ?? upcoming;
    }
    day = sStart(yy);
    endDay = sEnd(yy);
    if (Y) known.add('year');
    fixed = true;
    tags.push('season');
  } else if (E && !D) {
    if (E.v !== undefined) day = ws(today) + 7 * E.v + wo(6);
    else {
      const wd = weekday(today);
      if (wd === 6) day = today;
      else if (wd === 0) {
        day = forward ? today + 6 : today - 1;
        amb.push({
          kind: 'weekend',
          message: forward ? '오늘이 일요일이라 다음 주말로 읽었어요' : '오늘이 일요일이라 이번 주말로 읽었어요',
          alts: [{ day: forward ? today - 1 : today + 6, min: 720, sec: 0, ms: 0, known: new Set<Component>(['year', 'month', 'day']) }],
        });
      } else day = ws(today) + wo(6);
    }
    endDay = day + 1;
    ymdK();
    fixed = true;
    tags.push('weekend');
  } else if (W && !(Y || Mo || RM || D || P)) {
    const v = W.v;
    const wdT = weekday(today);
    const coming = today + ((v - wdT + 7) % 7 || 7);
    const nextWeekDay = ws(today) + 7 + wo(v);
    switch (W.mod) {
      case 'this':
        day = ws(today) + wo(v);
        break;
      case 'last':
        day = today - ((wdT - v + 7) % 7 || 7);
        break;
      case 'coming':
        day = coming;
        break;
      case 'next':
        day = o.nextWeekday === 'nextWeek' ? nextWeekDay : coming;
        if (coming !== nextWeekDay)
          amb.push({
            kind: 'nextWeekday',
            message:
              o.nextWeekday === 'nextWeek'
                ? `"다음 ${WD_NAME[v]}요일"을 다음 주 ${WD_NAME[v]}요일로 읽었어요`
                : `"다음 ${WD_NAME[v]}요일"을 가장 가까운 ${WD_NAME[v]}요일로 읽었어요`,
            alts: [{ day: o.nextWeekday === 'nextWeek' ? coming : nextWeekDay, min: 720, sec: 0, ms: 0, known: new Set<Component>(['year', 'month', 'day']) }],
          });
        break;
      default:
        if (forward) {
          const base = inh ? anchorDay : today;
          const delta = (v - weekday(base) + 7) % 7;
          day = base + delta;
          if (!inh && delta === 0 && !T && !A)
            amb.push({
              kind: 'sameWeekday',
              message: `오늘이 ${WD_NAME[v]}요일이라 오늘로 읽었어요`,
              alts: [{ day: day + 7, min: 720, sec: 0, ms: 0, known: new Set<Component>(['year', 'month', 'day']) }],
            });
        } else day = ws(today) + wo(v);
    }
    ymdK();
    known.add('weekday');
    fixed = true;
    tags.push('weekday');
  } else if (Y || Mo || RM || D || P) {
    let y: number | undefined = Y ? yearOf(Y) : undefined;
    let m: number | undefined;
    if (Y) known.add('year');
    if (RM) {
      const a = addMonths(c.w.y, c.w.m, 1, RM.v);
      y = a.y;
      m = a.m;
      known.add('year');
      known.add('month');
    } else if (Mo) {
      m = Mo.v;
      known.add('month');
    } else if (P?.standalone === 'month') {
      y = y ?? c.w.y;
      m = c.w.m;
    }
    if (X && m !== undefined) {
      const nth = (yy: number): [number, number | undefined] | null => {
        const dim = daysInMonth(yy, m!);
        if (W) {
          let d: number;
          if (X.n > 0) {
            d = 1 + ((W.v - weekday(dayNum(yy, m!, 1)) + 7) % 7) + 7 * (X.n - 1);
            if (d > dim) return null;
          } else d = dim - ((weekday(dayNum(yy, m!, dim)) - W.v + 7) % 7);
          return [dayNum(yy, m!, d), undefined];
        }
        const pivot = X.n > 0 ? dayNum(yy, m!, 1) + 7 * (X.n - 1) : dayNum(yy, m!, dim);
        if (X.n > 0 && pivot > dayNum(yy, m!, dim)) return null;
        return [ws(pivot), ws(pivot) + 6];
      };
      let yy = y ?? c.w.y;
      let r = nth(yy);
      if (r && y === undefined && !RM && forward && (r[1] ?? r[0]) < anchorDay) r = nth(++yy);
      if (!r) return null;
      day = r[0];
      endDay = r[1];
      if (W) {
        ymdK();
        known.add('weekday');
      } else tags.push('week');
      fixed = true;
    } else if (D) {
      known.add('day');
      if (W) wValidate = W.v;
      if (m === undefined) {
        // 일만: 이번 달(범위 끝이면 앞 표현의 달)부터 앞으로
        const y0 = y ?? inh?.ym?.y ?? c.w.y;
        const m0 = inh?.ym?.m ?? c.w.m;
        if (inh?.ym) {
          known.add('month');
          if (inh.start.known.has('year')) known.add('year');
        }
        if (D.v === -1) day = dayNum(y0, m0, daysInMonth(y0, m0));
        else if (D.mod === 'last') {
          // "지난 23일": 오늘 앞의 가장 가까운 23일
          for (let k = 0; k < 14 && day === undefined; k++) {
            const a = addMonths(y0, m0, 1, -k);
            if (D.v <= daysInMonth(a.y, a.m) && dayNum(a.y, a.m, D.v) < today) day = dayNum(a.y, a.m, D.v);
          }
          if (day === undefined) return null;
        } else {
          for (let k = 0; k < 14 && day === undefined; k++) {
            const a = addMonths(y0, m0, 1, k);
            if (D.v > daysInMonth(a.y, a.m)) continue;
            const n = dayNum(a.y, a.m, D.v);
            if (!forward || Y || n >= anchorDay) {
              if (k > 0 && D.v <= daysInMonth(y0, m0)) flagPast(dayNum(y0, m0, D.v), '다음 달');
              day = n;
            }
          }
          if (day === undefined) return null;
        }
      } else {
        // 월 + 일
        const explicitYear = y !== undefined;
        let yy = y ?? inh?.ym?.y ?? c.w.y;
        const dd = D.v === -1 ? daysInMonth(yy, m) : D.v;
        if (dd > daysInMonth(yy, m)) {
          if (!(m === 2 && dd === 29)) return null;
          if (explicitYear) return null;
          while (daysInMonth(yy, 2) < 29) yy++;
        }
        let n = dayNum(yy, m, dd);
        if (!explicitYear && forward && n < anchorDay) {
          const lit = n;
          yy++;
          if (dd > daysInMonth(yy, m)) while (daysInMonth(yy, 2) < 29) yy++;
          n = dayNum(yy, m, D.v === -1 ? daysInMonth(yy, m) : dd);
          flagPast(lit, '내년');
        }
        day = n;
      }
      fixed = true;
    } else if (m !== undefined) {
      // 월 (+ 초·중순·말)
      let yy = y ?? inh?.ym?.y ?? c.w.y;
      if (y === undefined && forward && dayNum(yy, m, daysInMonth(yy, m)) < anchorDay) yy++;
      const last = daysInMonth(yy, m);
      if (P && P.standalone !== 'year') {
        const [a, b] = P.v === 'early' ? [1, 10] : P.v === 'mid' ? [11, 20] : [21, last];
        day = dayNum(yy, m, a);
        endDay = dayNum(yy, m, b);
        tags.push('partOfMonth');
      } else {
        day = dayNum(yy, m, 1);
        endDay = dayNum(yy, m, last);
        tags.push('month');
      }
      fixed = true;
    } else if (y !== undefined || P?.standalone === 'year') {
      // 연 (+ 초·말)
      const yy = y ?? c.w.y;
      if (P) {
        const [ma, mb] = P.v === 'early' ? [1, 1] : P.v === 'mid' ? [6, 8] : [12, 12];
        day = dayNum(yy, ma, 1);
        endDay = dayNum(yy, mb, daysInMonth(yy, mb));
        tags.push('partOfYear');
      } else {
        day = dayNum(yy, 1, 1);
        endDay = dayNum(yy, 12, 31);
        tags.push('year');
      }
      fixed = true;
    } else return null;
  } else if (inh) {
    // 범위 끝에 날짜가 없으면 시작 날짜를 이어받는다
    day = inh.start.day;
    for (const k of ['year', 'month', 'day'] as Component[]) if (inh.start.known.has(k)) known.add(k);
  }

  if (wp) wValidate = wp.v;
  const G = find(at, 'edge');
  if (G && day !== undefined) {
    if (G.v === 'last' && endDay !== undefined) day = endDay;
    endDay = undefined;
    ymdK();
  }

  // ── 시간 ──
  let min: number;
  let sec = 0;
  if (T) {
    const ownDate = /[YLMXDPQNRKWEHJGV]/.test(ex.cats);
    const inheritMer = !!inh && !A && !T.ampm && !ownDate && !!(inh.dayPart || inh.ampm);
    const dp = A?.v ?? (inheritMer ? inh!.dayPart : undefined);
    const ap = T.ampm ?? (inheritMer ? inh!.ampm : undefined);
    let opt = hourOptions(T, dp, ap, o);
    if (inheritMer && !T.noon && !T.midnight && T.h >= 1 && T.h <= 12) {
      // "오후 3~5시"는 17시, "오전 10시부터 12시까지"는 정오, "오후 11시부터 1시까지"는 새벽 1시
      const extra = T.h === 12 ? [12, 24] : [T.h, T.h + 12];
      opt = { cands: [...new Set([...opt.cands, ...extra])], alts: [] };
    }
    const offs = T.before ? -T.mi : T.mi;
    const toMin = (h: number) => h * 60 + offs;
    let chosen: number;
    if (day !== undefined && fixed) {
      chosen = opt.cands[0];
      min = toMin(chosen);
    } else {
      const base = later ? today : day ?? today;
      const anchorAbs = inh ? anchorDay * 1440 + anchorMin : forward || later ? today * 1440 + c.nowMin : -Infinity;
      let best = Infinity;
      chosen = opt.cands[0];
      if (anchorAbs === -Infinity) best = base * 1440 + toMin(chosen);
      else {
        for (const h of opt.cands)
          for (const k of [-1, 0, 1, 2]) {
            const abs = (base + k) * 1440 + toMin(h);
            if (abs >= anchorAbs && abs < best) {
              best = abs;
              chosen = h;
            }
          }
      }
      // best = (base + k) * 1440 + toMin(chosen) 이므로 "그날 기준 분"으로 되돌린다 (밤 1시 같은 24시 이후 값 유지)
      min = toMin(chosen);
      day = Math.round((best - min) / 1440);
    }
    known.add('hour');
    known.add('minute');
    if (T.sec !== undefined) {
      sec = T.sec;
      known.add('second');
    }
    if (opt.kind) {
      const others = [...opt.cands, ...opt.alts].filter((h) => h !== chosen);
      let message = '';
      if (opt.kind === 'meridiem')
        message = T.ampm || dp === 'am' ? '"오전 12시"를 밤 12시(0시)로 읽었어요' : `오전·오후가 없어 ${hm(toMin(chosen))}로 읽었어요`;
      else if (opt.kind === 'midnight') message = '"자정"을 그날 밤 12시(다음 날 0시)로 읽었어요';
      else if (opt.kind === 'nightHour') message = `"밤 ${T.h}시"를 다음 날 새벽 ${T.h}시로 읽었어요`;
      amb.push({
        kind: opt.kind,
        message,
        alts: others.map((h) => ({ day: day!, min: toMin(h), sec: 0, ms: 0, known: new Set(known) })),
      });
    }
  } else if (A) {
    if (day === undefined) {
      if (!o.loneDayParts) return null;
      day = today;
      ymdK();
      for (const k of ['year', 'month', 'day'] as Component[]) known.delete(k);
    }
    min = o.dayParts[A.v] * 60;
    tags.push('dayPart');
  } else if (S) {
    if (day === undefined) return null;
    min = c.w.h * 60 + c.w.mi;
    known.add('hour');
    known.add('minute');
  } else {
    if (day === undefined) return null;
    if (later) return null;
    if (refTime) {
      min = c.w.h * 60 + c.w.mi;
      sec = c.w.s;
    } else min = 720;
  }

  // "오늘 새벽 2시"를 저녁에 말하면 다가오는 새벽
  if (R && R.v === 0 && A?.v === 'dawn' && o.forward && day! * 1440 + min < today * 1440 + c.nowMin && c.w.h >= 12) {
    amb.push({ kind: 'dawn', message: '"오늘 새벽"을 다가오는 새벽(내일 새벽)으로 읽었어요', alts: [{ day: day!, min, sec, ms: 0, known: new Set(known) }] });
    day = day! + 1;
  }

  const start: Point = { day: day!, min, sec, ms: 0, known };
  if (lateNight) {
    amb.push({
      kind: 'lateNight',
      message: `자정이 지난 시각이라 "${R!.v === 1 ? '내일' : '모레'}"이 하루 앞을 뜻할 수도 있어요`,
      alts: [{ ...start, day: start.day - 1, known: new Set(known) }],
    });
  }
  if (wValidate !== undefined) {
    known.add('weekday');
    const actual = weekday(normDay(start));
    if (actual !== wValidate) {
      const d = ymd(normDay(start));
      const alt = normDay(start) + ((wValidate - actual + 7) % 7);
      amb.push({
        kind: 'weekdayMismatch',
        message: `${d.m}월 ${d.d}일은 ${WD_NAME[actual]}요일이에요 (적힌 요일: ${WD_NAME[wValidate]})`,
        alts: [{ ...start, day: alt - (normDay(start) - start.day), known: new Set(known) }],
      });
    }
  }
  let end: Point | undefined;
  if (endDay !== undefined) end = { day: endDay, min: T || A || S ? min : 720, sec: 0, ms: 0, known: new Set(known) };
  const sd = ymd(normDay(start));
  ym = { y: sd.y, m: sd.m };
  const res: Res = { start, end, amb, tags, ym };
  if (A) res.dayPart = A.v;
  else if (inh?.dayPart && T && !T.ampm) res.dayPart = inh.dayPart;
  if (T?.ampm) res.ampm = T.ampm;
  void refTime;
  return res;
}

function normDay(p: Point): number {
  return p.day + Math.floor(p.min / 1440);
}

function abs(p: Point): number {
  return p.day * 1440 + p.min;
}

function toComponents(p: Point, tz: TimeZone): ParsedComponents {
  const day = p.day + Math.floor(p.min / 1440);
  const min = ((p.min % 1440) + 1440) % 1440;
  const d = ymd(day);
  const vals: Record<Component, number> = {
    year: d.y,
    month: d.m,
    day: d.d,
    weekday: weekday(day),
    hour: Math.floor(min / 60),
    minute: min % 60,
    second: p.sec,
    millisecond: p.ms,
  };
  const known: Partial<Record<Component, number>> = {};
  const implied: Partial<Record<Component, number>> = {};
  for (const k of Object.keys(vals) as Component[]) {
    if (p.known.has(k)) known[k] = vals[k];
    else implied[k] = vals[k];
  }
  return new ParsedComponents(known, implied, tz);
}

// ── 묶기 ─────────────────────────────────────────────────

type Item = { kind: 'expr'; ex: Expr } | { kind: 'conn'; a: ConnAtom };

function group(atoms: Atom[], s: string): Item[] {
  const items: Item[] = [];
  let cur: Expr | null = null;
  for (const a of atoms) {
    if (a.t === 'conn') {
      items.push({ kind: 'conn', a });
      cur = null;
      continue;
    }
    if (cur && JOIN_GAP.test(s.slice(cur.e, a.s)) && canAdd(cur, a)) {
      cur.atoms.push(a);
      cur.cats += catOf(a);
      cur.e = a.e;
    } else {
      cur = { atoms: [a], cats: catOf(a), s: a.s, e: a.e };
      items.push({ kind: 'expr', ex: cur });
    }
  }
  return items;
}

function weak(ex: Expr, o: ResolvedOptions): boolean {
  const c = canon(ex.cats);
  if (/[FB]/.test(c)) {
    const F = find(ex.atoms, 'every');
    if (F?.per !== undefined && !/[WEB]/.test(c)) return !o.frequency; // "주 3회": 옵션으로 켤 때만
    if (F && (F.freq === 'HOURLY' || F.freq === 'MINUTELY' || F.explicit)) return false;
    if (!F) return !c.includes('T'); // "평일"은 시각이 있어야 ("평일 오전 9시")
    return !/[WEBDXHLMAT]/.test(c); // "매일", "매주 회의" 같은 빈도만은 빼기
  }
  if (c === 'C') return true;
  if (c === 'Z') return !o.now;
  const H = find(ex.atoms, 'holiday');
  if (H?.attributive && (c === 'H' || c === 'YH') && o.holidayModifiers !== 'keep') return true;
  const E = find(ex.atoms, 'weekend');
  if (E?.attributive && c === 'E') return true;
  const J = find(ex.atoms, 'holidayRef');
  if (J?.attributive && c === 'J') return true;
  if (c === 'A') return !o.loneDayParts;
  if (c === 'S' || c === 'w' || c === '' || c === 'AS') return true;
  if (c === 'R' && ex.atoms.some((a) => a.t === 'relDay' && a.later)) return true;
  const dur = find(ex.atoms, 'dur');
  if (dur && dur.dir === 0) return true;
  return false;
}

// "다음 주 화요일이나 수요일", "3월 3일, 4일": 나열된 뒤 항목이 앞의 주·달을 이어받는다
const LIST_GAP = /^\s*(?:,|또는|혹은|이나|나|와|과|랑|이랑|아니면|및|하고)?\s*,?\s*$/;

function inheritFromList(prev: Expr | null, ex: Expr, s: string): Expr {
  if (!prev || !LIST_GAP.test(s.slice(prev.e, ex.s))) return ex;
  const c = canon(ex.cats).replace(/[ATS]/g, '');
  const W = find(ex.atoms, 'weekday');
  if (c === 'W' && W && !W.mod) {
    const K = find(prev.atoms, 'relWeek');
    if (K) return { ...ex, atoms: [K, ...ex.atoms], cats: 'K' + ex.cats };
  }
  if (c === 'D') {
    const M = prev.atoms.find((a) => a.t === 'month' || a.t === 'relMonth');
    const Y = find(prev.atoms, 'year');
    if (M) {
      const add = Y ? [Y, M] : [M];
      return { ...ex, atoms: [...add, ...ex.atoms], cats: add.map(catOf).join('') + ex.cats };
    }
  }
  return ex;
}

function sameDate(a: ParsedComponents, b: ParsedComponents): boolean {
  return a.get('year') === b.get('year') && a.get('month') === b.get('month') && a.get('day') === b.get('day');
}

const ROLE: Partial<Record<ConnAtom['v'], Role>> = { from: 'from', until: 'until', after: 'after', before: 'before' };

export function resolveAll(atoms: Atom[], s: string, o: ResolvedOptions): Array<{ s: number; e: number; r: ParsedResultCore }> {
  const w = toWall(o.ref, o.timezone);
  const c: Ctx = { o, w, today: dayNum(w.y, w.m, w.d), nowMin: w.h * 60 + w.mi };
  const items = group(atoms, s);
  type Entry = { s: number; e: number; r: ParsedResultCore; ex?: Expr; res?: Res; endRes?: Point; loneWd?: number; /** 범위가 아닌 한 표현 */ one?: Expr };
  const out: Entry[] = [];
  const spans: Array<{ s: number; e: number; dur: DurAtom }> = [];
  const isRec = (ex: Expr) => /[FB]/.test(ex.cats);
  let prevEx: Expr | null = null;
  for (let k = 0; k < items.length; k++) {
    const it = items[k];
    if (it.kind !== 'expr') continue;
    const e1 = inheritFromList(prevEx, it.ex, s);
    prevEx = it.ex;
    let e2: Expr | null = null;
    let durEnd: DurAtom | null = null;
    let role: Role | undefined;
    let endPos = e1.e;
    let skip = 0;
    const c1 = items[k + 1];
    if (c1 && c1.kind === 'conn' && ADJ_GAP.test(s.slice(e1.e, c1.a.s))) {
      const n2 = items[k + 2];
      const v = c1.a.v;
      // 반복 + "월요일부터 금요일까지" → 요일 범위
      const recWdRange =
        isRec(e1) && n2 && n2.kind === 'expr' && canon(n2.ex.cats) === 'W' && (v === 'range' || v === 'from') && ADJ_GAP.test(s.slice(c1.a.e, n2.ex.s));
      if (recWdRange && n2.kind === 'expr') {
        const W1 = find(e1.atoms, 'weekday');
        const W2 = find(n2.ex.atoms, 'weekday')!;
        if (W1 && !W1.list) {
          const list: number[] = [];
          for (let d = W1.v; ; d = (d + 1) % 7) {
            list.push(d);
            if (d === W2.v || list.length > 7) break;
          }
          W1.list = list;
          const c3 = items[k + 3];
          const until = !!c3 && c3.kind === 'conn' && c3.a.v === 'until' && ADJ_GAP.test(s.slice(n2.ex.e, c3.a.s));
          endPos = n2.ex.e;
          k += until ? 3 : 2;
        }
      } else if ((v === 'range' || v === 'from' || v === 'fromIf') && n2 && n2.kind === 'expr' && !isRec(n2.ex) && ADJ_GAP.test(s.slice(c1.a.e, n2.ex.s)) && (!isRec(e1) || /^[AT]+$/.test(canon(n2.ex.cats)))) {
        const c3 = items[k + 3];
        const until = !!c3 && c3.kind === 'conn' && c3.a.v === 'until' && ADJ_GAP.test(s.slice(n2.ex.e, c3.a.s));
        const d2 = find(n2.ex.atoms, 'dur');
        if (d2 && d2.dir === 0 && n2.ex.atoms.length === 1 && v !== 'fromIf') {
          durEnd = d2;
          endPos = n2.ex.e;
          k += 2;
        } else if ((v !== 'fromIf' || until) && !find(n2.ex.atoms, 'dur') && !find(n2.ex.atoms, 'now')) {
          e2 = n2.ex;
          endPos = n2.ex.e;
          skip = until ? 3 : 2;
        }
      }
      if (!e2 && !durEnd && endPos === e1.e) {
        role = ROLE[v];
        if (role) k += 1;
      }
    }
    if (!e2 && !durEnd && weak(e1, o)) {
      const sd = find(e1.atoms, 'dur');
      if (sd?.span && e1.atoms.length === 1) spans.push({ s: e1.s, e: e1.e, dur: sd });
      continue;
    }
    const r1 = isRec(e1) ? resolveRec(e1, c) : resolveExpr(e1, c, c.today, c.nowMin);
    if (!r1) continue;
    let end = r1.end;
    const amb = r1.amb;
    const tags = [...r1.tags];
    if (e2) {
      // 시작이 시간만 있으면("9:00~18:00", "오전 9시부터 오후 6시까지") 시작 후보와 끝을 함께 맞춘다:
      // 끝이 지나지 않았고(forward) 길이가 가장 짧은 쌍, 같으면 이른 쪽.
      const starts: Point[] = [r1.start];
      const timeOnly = !/[YLMXDPQNRKWEHJGVw]/.test(e1.cats);
      const mer = r1.amb.find((a) => a.kind === 'meridiem');
      if (timeOnly) {
        if (mer) starts.push(...mer.alts);
        for (const p of [...starts]) starts.push({ ...p, day: p.day - 1, known: new Set(p.known) });
      }
      const nowAbs = c.today * 1440 + c.nowMin;
      let best: { st: Point; r2: Res; en: Point; span: number } | null = null;
      for (const st of starts) {
        const r2 = resolveExpr(e2, c, normDay(st), ((st.min % 1440) + 1440) % 1440, { ...r1, start: st });
        if (!r2) continue;
        const en = r2.end ?? r2.start;
        const span = abs(en) - abs(st);
        if (timeOnly && span < 0) continue;
        if (timeOnly && o.forward && st !== r1.start && abs(en) < nowAbs) continue;
        if (!best || (span >= 0 && (best.span < 0 || span < best.span || (span === best.span && abs(st) < abs(best.st))))) best = { st, r2, en, span };
      }
      // 끝이 시작 바로 앞 날짜라 1년 뒤로 밀린 경우("12월 25일부터 12월 24일까지")는 거꾸로 쓴 것으로 본다
      if (best && best.span > 350 * 1440 && best.span < 366 * 1440 && !find(e2.atoms, 'year') && !find(e1.atoms, 'year')) best = null;
      if (best && best.span >= 0) {
        k += skip;
        if (best.st !== r1.start) {
          if (mer) mer.alts = [r1.start, ...mer.alts.filter((p) => abs(p) % 1440 !== abs(best!.st) % 1440)];
          r1.start = best.st;
        }
        end = best.en;
        for (const a of best.r2.amb) if (a.kind !== 'meridiem' && a.kind !== 'past') amb.push(a);
        tags.push('range');
      } else {
        // 끝이 시작보다 앞이면 범위로 묶지 않고 따로 돌려준다
        endPos = e1.e;
        const c1x = items[k + 1];
        if (c1x && c1x.kind === 'conn' && ROLE[c1x.a.v]) {
          role = ROLE[c1x.a.v];
          k += 1;
        }
      }
    } else if (durEnd) {
      const st = toComponents(r1.start, o.timezone).date().getTime();
      const sw = toWall(st, o.timezone);
      const a = addMonths(sw.y, sw.m, sw.d, durEnd.y * 12 + durEnd.mo);
      // 날짜만 있는 시작 + 날 단위 기간("내일부터 3일간")은 그날을 포함해 센다 → 끝은 하루 앞
      const wholeDays = !r1.start.known.has('hour') && !durEnd.ms;
      const n = dayNum(a.y, a.m, a.d) + durEnd.d - (wholeDays ? 1 : 0);
      const b = ymd(n);
      const t = fromWall({ y: b.y, m: b.m, d: b.d, h: sw.h, mi: sw.mi, s: sw.s, ms: sw.ms }, o.timezone) + durEnd.ms;
      end = pointOf(t, c, [...r1.start.known] as Component[]);
      tags.push('range', 'duration');
    }
    if (tags.includes('within')) role = 'within';
    if (end && abs(end) < abs(r1.start) && !tags.includes('range')) end = undefined;
    const W0 = find(e1.atoms, 'weekday');
    out.push({
      ...(r1.rec ? { ex: e1, res: r1, endRes: end } : {}),
      ...(!e2 && !durEnd ? { one: e1 } : {}),
      ...(canon(e1.cats) === 'W' && W0 && !W0.mod && !W0.list && !e2 ? { loneWd: W0.v } : {}),
      s: e1.s,
      e: endPos,
      r: {
        start: toComponents(r1.start, o.timezone),
        end: end ? toComponents(end, o.timezone) : undefined,
        role,
        ambiguities: amb.map((a) => ({ kind: a.kind, message: a.message, alternatives: a.alts.map((p) => toComponents(p, o.timezone).date()) })),
        tags: [...new Set(tags)],
      },
    });
  }
  // 반복 일정의 범위: "1월 31일까지 매일", "다음 주부터 매주 월요일", "매주 월요일, 3월 말까지", "4주 동안 매일", "10번"
  const BOUND_GAP = /^\s*(?:까지|부터|에서부터|전까지)?[\s,]*$/;
  const drop = new Set<Entry>();
  for (let i = 0; i < out.length; i++) {
    const x = out[i];
    if (!x.res?.rec) continue;
    const spec = x.res.rec;
    let fromDay: number | undefined;
    let untilComp: ParsedComponents | undefined;
    let span: DurAtom | undefined;
    const live = (from: number, step: number): Entry | undefined => {
      for (let j = from + step; j >= 0 && j < out.length; j += step) if (!drop.has(out[j])) return out[j];
      return undefined;
    };
    // 뒤에 떨어져 붙은 횟수: "매일 9시와 18시 5번", "…공휴일 제외, 총 10번"
    const takeCount = () => {
      const mc = /^[\s,]*(?:총|모두|전부)?\s*(\d{1,3})\s*(?:번|회|차례)(?![차째가-힣])/.exec(s.slice(x.e));
      if (mc && !spec.count && +mc[1] >= 1) {
        spec.count = +mc[1];
        x.e += mc[0].length;
      }
    };
    // 하루 여러 번: "매일 9시와 18시", "매일 아침 8시, 저녁 8시"
    if (spec.minute !== undefined && !spec.perPeriod && !x.endRes && spec.freq !== 'HOURLY' && spec.freq !== 'MINUTELY') {
      const mins = [spec.minute];
      for (let y = live(i, 1); y; y = live(out.indexOf(y), 1)) {
        const T2 = y.one && find(y.one.atoms, 'time');
        if (!y.one || !T2 || /[^AT]/.test(y.one.cats) || y.r.end || y.r.role || y.res?.rec) break;
        if (!/^(?:에)?\s*(?:,|와|과|랑|이랑|하고|및|그리고|·|\/|&)?\s*$/.test(s.slice(x.e, y.s))) break;
        const A2 = find(y.one.atoms, 'dayPart');
        const opt = hourOptions(T2, A2?.v, T2.ampm, o);
        const toMin = (h: number) => (((h * 60 + (T2.before ? -T2.mi : T2.mi)) % 1440) + 1440) % 1440;
        let m2 = toMin(opt.cands[0]);
        // 오전·오후가 없으면 앞 시각보다 뒤인 해석을 고른다 ("오후 1시, 3시"의 3시는 오후 3시)
        if (opt.kind === 'meridiem' && !T2.ampm && !A2) {
          const later = [...opt.cands, ...opt.alts].map(toMin).filter((v) => v > mins[mins.length - 1]).sort((a, b) => a - b);
          if (later.length) m2 = later[0];
        }
        mins.push(m2);
        drop.add(y);
        x.e = y.e;
      }
      const uniq = [...new Set(mins)].sort((a, b) => a - b);
      if (uniq.length > 1) {
        spec.minutes = uniq;
        spec.minute = uniq[0];
        takeCount();
      }
    }
    // 빼는 날: "공휴일 제외", "(주말·공휴일 제외)", "공휴일 빼고 매주 월요일"
    const except = new Set<'holidays' | 'weekends'>();
    const exclude = () => {
      const eat = (a: number, b: number, words: string) => {
        for (const w of words.split(/\s*(?:과|와|및|이나|하고|,|·|\/)\s*/)) except.add(w === '주말' ? 'weekends' : 'holidays');
        for (const y of out) if (y !== x && !drop.has(y) && y.s >= a && y.e <= b) drop.add(y);
        x.s = Math.min(x.s, a);
        x.e = Math.max(x.e, b);
      };
      const m1 = EX_AFTER.exec(s.slice(x.e));
      if (m1) {
        eat(x.e + m1[0].length - m1[0].trimStart().length, x.e + m1[0].trimEnd().length, m1[1]);
        takeCount(); // "…공휴일 제외, 총 10번"
      }
      const h0 = Math.max(0, x.s - 40); // 바로 앞만 본다 (긴 글에서 느려지지 않게)
      const m0 = EX_BEFORE.exec(s.slice(h0, x.s));
      if (m0) eat(h0 + m0.index, h0 + m0.index + m0[0].trimEnd().length, m0[1]);
    };
    if (!spec.perPeriod && spec.freq !== 'HOURLY' && spec.freq !== 'MINUTELY') exclude();
    const take = (y: Entry | undefined, gap: string) => {
      if (!y || y.res?.rec || drop.has(y) || !BOUND_GAP.test(gap)) return;
      if (y.r.role === 'until') {
        untilComp = y.r.end ?? y.r.start;
      } else if (y.r.role === 'from') fromDay = toDay(y.r.start);
      else return;
      drop.add(y);
      x.s = Math.min(x.s, y.s);
      x.e = Math.max(x.e, y.e);
    };
    const before = live(i, -1);
    const after = live(i, 1);
    take(before, before ? s.slice(before.e, x.s) : '');
    take(after, after ? s.slice(x.e, after.s) : '');
    const nx = live(i, 1);
    if (!untilComp && nx && !drop.has(nx) && nx.r.role === 'until' && !nx.res?.rec && /^\s*[가-힣]{1,6}\s*,?\s*$/.test(s.slice(x.e, nx.s))) {
      const cand = nx.r.end ?? nx.r.start;
      const startMs0 = toComponents(x.res.start, o.timezone).date().getTime();
      const second = expand(spec, startMs0, o.timezone, 2)[1];
      if (second !== undefined && cand.date().getTime() >= second) {
        untilComp = cand;
        drop.add(nx);
        x.e = nx.e;
      }
    }
    for (const sp of spans) {
      if ((sp.e <= x.s && BOUND_GAP.test(s.slice(sp.e, x.s))) || (sp.s >= x.e && BOUND_GAP.test(s.slice(x.e, sp.s)))) {
        span = sp.dur;
        x.s = Math.min(x.s, sp.s);
        x.e = Math.max(x.e, sp.e);
      }
    }
    let res = x.res;
    if (fromDay !== undefined) {
      const again = resolveRec(x.ex!, c, fromDay);
      if (again) {
        const shift = again.start.day - res.start.day;
        res = again;
        if (x.endRes) x.endRes = { ...x.endRes, day: x.endRes.day + shift };
      }
    }
    if (!spec.perPeriod && spec.freq !== 'HOURLY' && spec.freq !== 'MINUTELY') exclude(); // "…3월 말까지, 공휴일 제외"
    if (except.has('weekends')) {
      // 매일·매주는 요일 규칙으로 바꿔 RRULE에도 그대로 담는다. 그 밖(매달 15일 등)은 펼칠 때 건너뛴다
      if (spec.freq === 'DAILY' && spec.interval === 1 && !spec.byDay) {
        spec.freq = 'WEEKLY';
        spec.byDay = [1, 2, 3, 4, 5].map((wd) => ({ wd }));
        except.delete('weekends');
      } else if (spec.freq === 'WEEKLY' && spec.byDay && spec.byDay.some((b) => b.wd % 6 !== 0)) {
        spec.byDay = spec.byDay.filter((b) => b.wd % 6 !== 0);
        except.delete('weekends');
      }
    }
    if (except.size) {
      spec.except = (['holidays', 'weekends'] as const).filter((e) => except.has(e));
      const noHoliday = except.has('holidays');
      const noWeekend = except.has('weekends');
      spec.skipDay = (n) => (noHoliday && isHolidayDay(n, o.holidayOpts)) || (noWeekend && weekday(n) % 6 === 0);
    }
    if (spec.minutes && fromDay === undefined) {
      // 오늘 남은 시각이 있으면 오늘부터 ("매일 9시와 18시"를 낮 12시에 말하면 오늘 18시)
      let n0 = firstDay(spec, c.today);
      let rest = n0 === c.today ? spec.minutes.filter((m) => m >= c.nowMin) : spec.minutes;
      if (n0 !== null && !rest.length) {
        n0 = firstDay(spec, c.today, true);
        rest = spec.minutes;
      }
      if (n0 !== null) res = { ...res, start: { ...res.start, day: n0, min: rest[0] } };
    } else if (spec.minutes) res = { ...res, start: { ...res.start, min: spec.minutes[0] } };
    if (spec.byDay && spec.freq === 'WEEKLY' && !spec.byDay.some((b) => b.wd === weekday(normDay(res.start)))) {
      const n1 = firstDay(spec, normDay(res.start));
      if (n1 !== null) res = { ...res, start: { ...res.start, day: n1, min: spec.minute ?? res.start.min } };
    }
    const startMs = toComponents(res.start, o.timezone).date().getTime();
    if (untilComp) {
      if (untilComp.isCertain('hour')) spec.until = untilComp.date().getTime();
      else {
        const wy = { y: untilComp.get('year')!, m: untilComp.get('month')!, d: untilComp.get('day')!, h: 23, mi: 59, s: 59, ms: 0 };
        spec.until = fromWall(wy, o.timezone);
      }
    } else if (span) {
      // "4주 동안": 첫 일정부터 그 기간 안 (끝은 포함하지 않음)
      const sw = toWall(startMs, o.timezone);
      const a = addMonths(sw.y, sw.m, sw.d, span.y * 12 + span.mo);
      const b = ymd(dayNum(a.y, a.m, a.d) + span.d);
      if (spec.minute === undefined && !span.ms) {
        const lastDay = ymd(dayNum(b.y, b.m, b.d) - 1);
        spec.until = fromWall({ y: lastDay.y, m: lastDay.m, d: lastDay.d, h: 23, mi: 59, s: 59, ms: 0 }, o.timezone);
      } else spec.until = fromWall({ y: b.y, m: b.m, d: b.d, h: sw.h, mi: sw.mi, s: sw.s, ms: 0 }, o.timezone) + span.ms - 1;
    }
    res.rec = spec;
    const allDay = spec.minute === undefined && spec.freq !== 'HOURLY' && spec.freq !== 'MINUTELY';
    const rec = buildRecurrence(spec, startMs, allDay, o.timezone);
    // 규칙의 첫날이 빠지는 날이면(공휴일) 결과의 start는 실제 첫 일정으로
    if (spec.skipDay) {
      const first = expand(spec, startMs, o.timezone, 1)[0];
      if (first !== undefined && first !== startMs) {
        const fw = toWall(first, o.timezone);
        res = { ...res, start: { ...res.start, day: dayNum(fw.y, fw.m, fw.d), min: fw.h * 60 + fw.mi } };
      }
    }
    if (x.endRes && normDay(x.endRes) === normDay(res.start) && spec.minute !== undefined) rec.text = rec.text.replace(hm(spec.minute), `${hm(spec.minute)}~${hm(x.endRes.min).replace(/^(오전|오후) /, (m0) => (hm(spec.minute!).startsWith(m0.trim()) ? '' : m0))}`);
    x.r = {
      ...x.r,
      start: toComponents(res.start, o.timezone),
      end: x.endRes ? toComponents(x.endRes, o.timezone) : undefined,
      recurrence: rec,
    };
  }
  const merged: typeof out = [];
  for (const x of out) {
    if (drop.has(x)) continue;
    const p = merged[merged.length - 1];
    // "올해 크리스마스는 금요일": 날짜 뒤에 따로 쓴 요일은 그 날짜의 확인
    if (p && x.loneWd !== undefined && !p.r.end && !p.r.recurrence && p.r.start.isCertain('day') && /^\s*(?:은|는|이|가)?\s*$/.test(s.slice(p.e, x.s))) {
      const actual = p.r.start.get('weekday')!;
      if (actual !== x.loneWd)
        p.r.ambiguities.push({
          kind: 'weekdayMismatch',
          message: `${p.r.start.get('month')}월 ${p.r.start.get('day')}일은 ${WD_NAME[actual]}요일이에요 (적힌 요일: ${WD_NAME[x.loneWd]})`,
          alternatives: [],
        });
      p.e = x.e;
      continue;
    }
    if (
      !x.r.recurrence &&
      !p?.r.recurrence &&
      p &&
      !p.r.end &&
      !x.r.end &&
      !p.r.role &&
      /^\s*[(（]?\s*$/.test(s.slice(p.e, x.s)) &&
      sameDate(p.r.start, x.r.start) &&
      !(p.r.start.isCertain('hour') && x.r.start.isCertain('hour'))
    ) {
      const main = x.r.start.isCertain('hour') ? x.r : p.r;
      merged[merged.length - 1] = {
        s: p.s,
        e: /[(（]/.test(s.slice(p.e, x.s)) && /^\s*[)）]/.test(s.slice(x.e)) ? x.e + s.slice(x.e).search(/[)）]/) + 1 : x.e,
        r: { ...main, role: x.r.role, ambiguities: [...p.r.ambiguities, ...x.r.ambiguities], tags: [...new Set([...p.r.tags, ...x.r.tags])] },
      };
    } else merged.push(x);
  }
  return merged.map(({ s: a, e: b, r }) => ({ s: a, e: b, r }));
}

function toDay(c: ParsedComponents): number {
  return dayNum(c.get('year')!, c.get('month')!, c.get('day')!);
}

export interface ParsedResultCore {
  start: ParsedComponents;
  end?: ParsedComponents;
  role?: Role;
  ambiguities: Ambiguity[];
  tags: string[];
  recurrence?: Recurrence;
}

export interface Recurrence {
  freq: Freq;
  interval: number;
  /** 'MO', '1MO'(첫째 월요일), '-1FR'(마지막 금요일) */
  byDay?: string[];
  byMonthDay?: number[];
  /** 음력 윤달은 '6L' */
  byMonth?: Array<number | string>;
  count?: number;
  until?: Date;
  /** 'dangi'면 음력 (RFC 7529 RSCALE=DANGI) */
  calendar: 'gregorian' | 'dangi';
  /** RFC 5545 RRULE 값 */
  rrule: string;
  /** DTSTART와 RRULE 두 줄 (iCalendar) */
  ical: string;
  /** 하루에 여러 번일 때의 시각들 ('09:00', '18:00'). rrule의 BYHOUR·BYMINUTE로 못 나타내는 조합이면 rrule에는 첫 시각만 있다 */
  times?: string[];
  /** 빼는 날 ("공휴일 제외", "주말 제외"). RRULE에는 없으니 occurrences()로 펼친 날짜를 쓴다 */
  except?: Array<'holidays' | 'weekends'>;
  /** 요일·날짜 없이 횟수만 ("주 3회"): freq마다 몇 번. 이때 occurrences()는 빈 배열 */
  timesPerPeriod?: number;
  /** "매주 월·수·금 오전 9시" */
  text: string;
}

// 빼는 날: "공휴일 제외", "(주말·공휴일 제외)", "공휴일 빼고 매주 월요일"
const EX_WORD = '(?:법정\\s*)?공휴일|휴일|빨간\\s*날|주말';
const EX_LIST = `((?:${EX_WORD})(?:\\s*(?:과|와|및|이나|하고|,|·|\\/)\\s*(?:${EX_WORD}))*)`;
const EX_VERB = '(?:제외(?:하고|하며|한|함)?|빼고는?|빼곤|말고|쉬고|쉼|쉽니다|쉬어요|휴무)';
const EX_AFTER = new RegExp(`^(?:에|엔|에는)?[\\s,]*[(\\[（]?\\s*(?:단\\s*,?\\s*)?${EX_LIST}\\s*(?:은|는|엔|에는|만|을|를)?\\s*${EX_VERB}\\s*[)\\]）]?`);
const EX_BEFORE = new RegExp(`${EX_LIST}\\s*(?:은|는|엔|에는|만|을|를)?\\s*${EX_VERB}\\s*,?\\s*$`);

const REC_DATA = new WeakMap<Recurrence, { spec: RecSpec; start: number; tz: TimeZone }>();

/** 반복 일정의 실제 날짜들. 기본 10개 */
export function occurrences(r: { recurrence?: Recurrence }, opts: { limit?: number; after?: Date; until?: Date } = {}): Date[] {
  const data = r.recurrence && REC_DATA.get(r.recurrence);
  if (!data) return [];
  return expand(data.spec, data.start, data.tz, opts.limit ?? 10, opts.after?.getTime(), opts.until?.getTime()).map((t) => new Date(t));
}

const DAY_CODE = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function buildRecurrence(spec: RecSpec, start: number, allDay: boolean, tz: TimeZone): Recurrence {
  const r: Recurrence = {
    freq: spec.freq,
    interval: spec.interval,
    calendar: spec.lunar ? 'dangi' : 'gregorian',
    rrule: rruleOf(spec, allDay, tz),
    ical: icalOf(spec, start, allDay, tz),
    text: describeRec(spec, tz),
  };
  if (spec.byDay) r.byDay = spec.byDay.map((b) => `${b.n ?? ''}${DAY_CODE[b.wd]}`);
  if (spec.lunar) {
    r.byMonth = [spec.lunar.leap ? `${spec.lunar.m}L` : spec.lunar.m];
    r.byMonthDay = [spec.lunar.d];
  } else {
    if (spec.byMonth) r.byMonth = spec.byMonth;
    if (spec.byMonthDay) r.byMonthDay = spec.byMonthDay;
  }
  if (spec.count) r.count = spec.count;
  if (spec.until !== undefined) r.until = new Date(spec.until);
  if (spec.minutes && spec.minutes.length > 1) r.times = spec.minutes.map((m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  if (spec.except?.length) r.except = [...spec.except];
  if (spec.perPeriod) r.timesPerPeriod = spec.perPeriod;
  REC_DATA.set(r, { spec, start, tz });
  return r;
}

/** 반복 표현 → 규칙과 첫 번째 일정 */
function resolveRec(ex: Expr, c: Ctx, fromDay?: number): Res | null {
  const o = c.o;
  const at = ex.atoms;
  const today = c.today;
  const F = find(at, 'every');
  const B = find(at, 'weekdays');
  const W = find(at, 'weekday');
  const E = find(at, 'weekend');
  const D = find(at, 'day');
  const Mo = find(at, 'month');
  const X = find(at, 'nthWeek');
  const H = find(at, 'holiday');
  const L = find(at, 'lunar');
  const T = find(at, 'time');
  const A = find(at, 'dayPart');
  const C = find(at, 'count');
  const amb: Amb[] = [];
  const freq0: Freq = F?.freq ?? (W || E || B ? 'WEEKLY' : H ? 'YEARLY' : D ? 'MONTHLY' : 'DAILY');
  const spec: RecSpec = { freq: freq0, interval: F?.interval ?? 1, weekStart: o.weekStart };
  if (F?.top) spec.top = true;
  if (C) spec.count = C.v;
  const wds = W ? W.list ?? [W.v] : E ? [6, 0] : B ? [1, 2, 3, 4, 5] : undefined;
  const per = F?.per !== undefined && !wds ? F.per : undefined;
  if (per !== undefined) spec.perPeriod = per;
  else switch (spec.freq) {
    case 'DAILY':
      if (wds) {
        spec.freq = 'WEEKLY';
        spec.byDay = wds.map((wd) => ({ wd }));
      }
      break;
    case 'WEEKLY':
      if (wds) spec.byDay = wds.map((wd) => ({ wd }));
      break;
    case 'MONTHLY':
      if (X && W) spec.byDay = [{ wd: W.v, n: X.n }];
      else if (D) spec.byMonthDay = D.list ?? [D.v];
      else if (wds) spec.byDay = wds.map((wd) => ({ wd }));
      else spec.byMonthDay = [c.w.d];
      break;
    case 'YEARLY':
      if ((L || Mo?.leap) && Mo && D) spec.lunar = { m: Mo.v, d: D.v, leap: !!Mo.leap };
      else if (H) {
        const def = HOLIDAYS[H.key];
        if (def.fixed) {
          spec.byMonth = [def.fixed[0]];
          spec.byMonthDay = [def.fixed[1] + (H.shift || 0)];
        } else {
          const [lm, ld] = LUNAR_MD_OF(def.lunar!);
          spec.lunar = { m: lm, d: ld + (def.offset || 0) + (H.shift || 0), leap: false };
        }
      } else if (Mo && X && W) {
        spec.byMonth = [Mo.v];
        spec.byDay = [{ wd: W.v, n: X.n }];
      } else if (Mo && D) {
        spec.byMonth = [Mo.v];
        spec.byMonthDay = [D.v];
      } else {
        spec.byMonth = [c.w.m];
        spec.byMonthDay = [c.w.d];
      }
      break;
  }
  const known = new Set<Component>();
  let minute: number | undefined;
  if (T) {
    const opt = hourOptions(T, A?.v, T.ampm, o);
    const h = opt.cands[0];
    minute = h * 60 + (T.before ? -T.mi : T.mi);
    known.add('hour');
    known.add('minute');
    if (opt.kind === 'meridiem' && !T.ampm)
      amb.push({ kind: 'meridiem', message: `오전·오후가 없어 ${hm(minute)}로 읽었어요`, alts: [...opt.cands, ...opt.alts].filter((x) => x !== h).map((x) => ({ day: today, min: x * 60 + T.mi, sec: 0, ms: 0, known: new Set(known) })) });
  } else if (A) minute = o.dayParts[A.v] * 60;
  if (minute !== undefined && minute >= 1440 && spec.byDay && (spec.freq === 'WEEKLY' || spec.freq === 'DAILY')) {
    // "매주 금요일 밤 1시" = 토요일 1시
    spec.byDay = spec.byDay.map((b) => ({ ...b, wd: (b.wd + 1) % 7 }));
  }
  if (minute !== undefined) minute = ((minute % 1440) + 1440) % 1440;
  spec.minute = minute;

  let start: Point;
  if (spec.freq === 'HOURLY' || spec.freq === 'MINUTELY') {
    const step = spec.interval * (spec.freq === 'HOURLY' ? 3600000 : 60000);
    let t: number;
    if (spec.top) {
      const w = c.w;
      t = fromWall({ ...w, mi: 0, s: 0, ms: 0 }, o.timezone) + 3600000;
    } else t = o.ref + step;
    start = pointOf(t, c, ['year', 'month', 'day', 'hour', 'minute']);
  } else if (per !== undefined) {
    // 요일·날짜가 없어 첫 일정을 정할 수 없다: 시작은 오늘(또는 "~부터"의 날)
    amb.push({ kind: 'frequency', message: `횟수만 있어 요일·날짜는 정하지 않았어요 (${describeRec(spec, o.timezone)})`, alts: [] });
    start = { day: fromDay ?? today, min: minute ?? 720, sec: 0, ms: 0, known };
    const pd = ymd(start.day);
    return { start, amb, tags: ['recurring', 'frequency'], rec: spec, ym: { y: pd.y, m: pd.m } };
  } else {
    const from = fromDay ?? today;
    let n = firstDay(spec, from);
    if (n !== null && n === today && fromDay === undefined && minute !== undefined && minute < c.nowMin) n = firstDay(spec, from, true);
    if (n === null) return null;
    if (spec.freq === 'WEEKLY' && !spec.byDay) spec.byDay = [{ wd: weekday(n) }];
    if (W) known.add('weekday');
    start = { day: n, min: minute ?? 720, sec: 0, ms: 0, known };
  }
  const sd = ymd(normDay(start));
  return { start, amb, tags: ['recurring'], rec: spec, ym: { y: sd.y, m: sd.m } };
}
