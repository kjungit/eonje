// 1단계: 문장에서 날짜·시간 조각(atom)을 찾는다.
// 각 조각은 작은 정규식 하나가 맡고, 같은 자리에서는 가장 긴 조각을 고른다.

import { NATIVE, NATIVE_RE, parseSino, readNumber, type NumKind } from './numbers.js';
import { daysInMonth } from './calendar.js';

export type DayPart = 'dawn' | 'morning' | 'am' | 'lunch' | 'day' | 'pm' | 'evening' | 'night';

type Pos = { s: number; e: number };
export type YearAtom = Pos & { t: 'year'; v: number; rel: boolean };
export type MonthAtom = Pos & { t: 'month'; v: number; leap?: boolean };
export type RelMonthAtom = Pos & { t: 'relMonth'; v: number };
export type DayAtom = Pos & { t: 'day'; v: number; list?: number[]; mod?: 'last' | 'coming' };
export type PartAtom = Pos & { t: 'part'; v: 'early' | 'mid' | 'late'; standalone?: 'month' | 'year' };
export type RelDayAtom = Pos & { t: 'relDay'; v: number; typo?: string; later?: boolean };
export type RelWeekAtom = Pos & { t: 'relWeek'; v: number };
export type WeekdayAtom = Pos & { t: 'weekday'; v: number; mod?: 'this' | 'next' | 'coming' | 'last'; list?: number[] };
export type WdParenAtom = Pos & { t: 'wdParen'; v: number };
export type WeekendAtom = Pos & { t: 'weekend'; v?: number; attributive?: boolean };
export type YmdAtom = Pos & { t: 'ymd'; y?: number; m: number; d: number; abs?: number };
export type DayPartAtom = Pos & { t: 'dayPart'; v: DayPart };
export type TimeAtom = Pos & {
  t: 'time';
  h: number;
  mi: number;
  sec?: number;
  minuteGiven: boolean;
  ampm?: 'am' | 'pm';
  /** "03시", "05:30"처럼 0을 붙여 쓴 24시간제 */
  padded?: boolean;
  before?: boolean;
  noon?: boolean;
  midnight?: boolean;
};
export type DurAtom = Pos & { t: 'dur'; y: number; mo: number; d: number; ms: number; dir: 1 | -1 | 0; within?: boolean; biz?: boolean; event?: string; span?: boolean; policy?: boolean };
export type NowAtom = Pos & { t: 'now' };
export type SameTimeAtom = Pos & { t: 'sameTime' };
export type HolidayAtom = Pos & { t: 'holiday'; key: string; shift?: number; long?: boolean; attributive?: boolean };
export type ConnAtom = Pos & { t: 'conn'; v: 'from' | 'fromIf' | 'until' | 'range' | 'after' | 'before' };
export type SeasonAtom = Pos & { t: 'season'; v: 0 | 1 | 2 | 3; mod?: 'this' | 'next' | 'last' };
export type NthWeekAtom = Pos & { t: 'nthWeek'; n: number };
export type EdgeAtom = Pos & { t: 'edge'; v: 'first' | 'last' };
export type LunarAtom = Pos & { t: 'lunar' };
export type HolidayRefAtom = Pos & { t: 'holidayRef'; kind: 'substitute' | 'next' | 'nextBusiness'; attributive?: boolean };
export type Freq = 'MINUTELY' | 'HOURLY' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
export type EveryAtom = Pos & { t: 'every'; freq?: Freq; interval: number; top?: boolean; explicit?: boolean; /** 주기마다 몇 번 ("주 3회"): 요일·날짜 없음 */ per?: number };
export type WeekdaysAtom = Pos & { t: 'weekdays' };
export type CountAtom = Pos & { t: 'count'; v: number };

export type Atom =
  | YearAtom
  | MonthAtom
  | RelMonthAtom
  | DayAtom
  | PartAtom
  | RelDayAtom
  | RelWeekAtom
  | WeekdayAtom
  | WdParenAtom
  | WeekendAtom
  | YmdAtom
  | DayPartAtom
  | TimeAtom
  | DurAtom
  | NowAtom
  | SameTimeAtom
  | HolidayAtom
  | ConnAtom
  | SeasonAtom
  | NthWeekAtom
  | EdgeAtom
  | LunarAtom
  | HolidayRefAtom
  | EveryAtom
  | WeekdaysAtom
  | CountAtom;

interface Match {
  e: number;
  atoms: Atom[];
  /** 뒤에 오는 말을 따지지 않음 ("20년전영화"처럼 붙여 쓴 "전") */
  loose?: boolean;
}
type Matcher = (s: string, i: number, prev: Atom | null) => Match | null;

const re = (src: string, flags = '') => new RegExp(src, 'y' + flags);
function run(r: RegExp, s: string, i: number): RegExpExecArray | null {
  r.lastIndex = i;
  return r.exec(s);
}

export function isHangul(ch: string | undefined): boolean {
  if (!ch) return false;
  const c = ch.charCodeAt(0);
  return c >= 0xac00 && c <= 0xd7a3;
}
const WORD = /[가-힣A-Za-z0-9]/;

// 날짜 표현 뒤에 붙어도 되는 말(조사 등)의 첫머리. "오늘날", "3시리즈"처럼 단어 일부인 경우를 걸러낸다.
const PARTICLE = re(
  '(?:에서|에는|에도|에|엔|까지|까진|부터|보다|밖에|쯤|즈음|즘|경|께|무렵|정각|정도|이후|이전|이내|전|후|뒤|이|으로|로|은|는|도|의|가|을|를|만|나|랑|와|과|하고|넘|안|내|중|요|야|인데|인가|인지|인게|인걸|인거|인줄|인듯|인(?=\\s*(?:\\d|지난|오는|이번|다음|올해|지난해|오늘|내일|어제))|입니|입죠|예요|예정|였|마다|라도|처럼|라|란|씩|따라|꺼|껀|으루|루|고(?![가-힣])|구요|면(?![가-힣])|이면|라서|니까|라고|다(?=[\\s.,!?]|$))',
);

/** 문맥 없이 볼 때 뒤에 와도 되는가: 끝, 한글 아님, 조사 */
function okAfterSimple(s: string, e: number): boolean {
  return e >= s.length || !isHangul(s[e]) || run(PARTICLE, s, e) !== null;
}

const WD: Record<string, number> = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 };

// ── 상대 날짜 ─────────────────────────────────────────────

const TIMEISH =
  '(?:오전|오후|아침|점심|저녁|밤|새벽|낮|정오|자정|\\d|한\\s*시|두\\s*시|세\\s*시|네\\s*시|다섯|여섯|일곱|여덟|아홉|열\\s*시|열한|열두)';
const REL_DAY: Array<[string, number, ('typo' | 'cond' | 'later')?]> = [
  ['내일\\s*모레', 2],
  ['낼\\s*모레', 2],
  ['내일\\s*모래', 2, 'typo'],
  ['낼\\s*모래', 2, 'typo'],
  ['그글피', 4],
  ['그끄저께', -3],
  ['그끄제', -3],
  ['엊그저께', -2],
  ['엊그제', -2],
  ['그저께', -2],
  ['그제(?!야|서야)', -2],
  ['어저께', -1],
  ['어제(?!오늘)', -1],
  ['오늘', 0],
  ['금일', 0],
  ['내일', 1],
  ['명일', 1],
  ['낼', 1, 'cond'],
  ['모레', 2],
  ['모래', 2, 'typo'],
  ['글피', 3],
  ['이따가', 0, 'later'],
  ['이따', 0, 'later'],
];
const REL_DAY_RE = REL_DAY.map(([src, v, flag]) => {
  let look = '';
  if (flag === 'typo') look = `(?=\\s*(?:${TIMEISH}|까지|부터|쯤))`;
  if (flag === 'cond') look = `(?=\\s*(?:${TIMEISH}|까지|부터|쯤|봐|보자|봬|뵈|만나|만날|은|도|이나|이면))`;
  return { r: re(`(?:${src})${look}`), v, flag };
});

const mRelDay: Matcher = (s, i) => {
  let best: Match | null = null;
  for (const { r, v, flag } of REL_DAY_RE) {
    const m = run(r, s, i);
    if (m && (!best || i + m[0].length > best.e)) {
      const a: RelDayAtom = { t: 'relDay', v, s: i, e: i + m[0].length };
      if (flag === 'typo') a.typo = m[0];
      if (flag === 'later') a.later = true;
      best = { e: a.e, atoms: [a] };
    }
  }
  return best;
};

// ── 연도 ──────────────────────────────────────────────────

const rYear4 = re('(\\d{4})\\s*(?:학)?년(?:도|생(?:인|이)?)?');
// 단위 없는 네 자리 연도 ("2014 브라질 월드컵", "1978에"): 뒤가 수량 단위가 아닐 때만
const rYearBare = re(
  '((?:19|20)\\d\\d)(?![\\d.,:/\\-])(?=$|[\\s)\\]\'"’”!?…~]|에|부터|까지|의|년|도(?![가-힣]))' +
    // 뒤가 수량 단위면 연도가 아님 ("2000 명", "1999 달러"). 단위 뒤에는 조사나 한글 아닌 글자가 온다 ("2018 평창"은 연도)
    '(?!\\s*(?:명|원|개|대|건|곳|점|위|등|달러|만|억|천|kg|km|m|%|번|회|호|층|가구|세대|마리|권|편|장|병|잔|그릇|시간|분|초|일|월|년|정도|가량|여|넘게|이상|이하|미만|초과|배|평|톤|리터|미터|원어치|년도)(?=[이가은는을를의도만에과와씩]|[^가-힣]|$))(?!\\s*(?:대\\s*\\d|:\\s*\\d))',
);
const rYear2do = re('(\\d{2})\\s*(?:학)?년도');
const rYear2 = re('(\\d{2})\\s*년(?:생)?(?=\\s*(?:\\d{1,2}\\s*월|봄|여름|가을|겨울|초|말|생))|(\\d{2})\\s*년생');
const rYearSino = re('([일이삼사오육칠팔구십백천]{3,8})\\s*년(?:도)?');
const rYearRel = re('(올해|금년|내년|명년|내후년|재재작년|재작년|작년|지난\\s*해)');
const rYearOl = re('올(?=\\s*(?:\\d{1,2}\\s*월|추석|설|크리스마스|성탄절|연말|연초|봄|여름|가을|겨울))');
const YEAR_REL: Record<string, number> = { 올해: 0, 금년: 0, 내년: 1, 명년: 1, 내후년: 2, 작년: -1, 재작년: -2, 재재작년: -3 };

const mYear: Matcher = (s, i) => {
  let m = run(rYear4, s, i);
  if (m) {
    const v = +m[1];
    if (v >= 1000 && v <= 2999) return { e: i + m[0].length, atoms: [{ t: 'year', v, rel: false, s: i, e: i + m[0].length }] };
    return null;
  }
  m = run(rYear2, s, i) || run(rYear2do, s, i);
  if (m) {
    // 두 자리 연도: 지금부터 10년 뒤까지는 20xx, 그 앞은 19xx ("98년도" = 1998)
    const yy = +(m[1] ?? m[2]);
    const cy = refYear % 100;
    const base = refYear - cy;
    const v = yy <= cy + 10 ? base + yy : base - 100 + yy;
    return { e: i + m[0].length, atoms: [{ t: 'year', v, rel: false, s: i, e: i + m[0].length }] };
  }
  m = run(rYearSino, s, i);
  if (m) {
    const v = parseSino(m[1]);
    if (v !== null && v >= 1900 && v <= 2199) return { e: i + m[0].length, atoms: [{ t: 'year', v, rel: false, s: i, e: i + m[0].length }] };
  }
  m = run(rYearBare, s, i);
  if (m && (i === 0 || !/[\d.\-/:]/.test(s[i - 1]))) {
    const v = +m[1];
    return { e: i + 4, atoms: [{ t: 'year', v, rel: false, s: i, e: i + 4 }] };
  }
  m = run(rYearRel, s, i);
  if (m) {
    const key = m[1].replace(/\s+/g, '');
    const v = key === '지난해' ? -1 : YEAR_REL[key];
    return { e: i + m[0].length, atoms: [{ t: 'year', v, rel: true, s: i, e: i + m[0].length }] };
  }
  m = run(rYearOl, s, i);
  if (m) return { e: i + 1, atoms: [{ t: 'year', v: 0, rel: true, s: i, e: i + 1 }] };
  return null;
};

// ── 월 ────────────────────────────────────────────────────

const rMonth = re('(윤\\s*)?(\\d{1,2})\\s*월(?:달)?(?!\\s*(?:요일|욜))');
const SINO_MONTH: Record<string, number> = {
  일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 유: 6, 육: 6, 칠: 7, 팔: 8, 구: 9, 시: 10, 십: 10, 십일: 11, 십이: 12,
};
const rMonthSino = re(
  '(윤\\s*)?(십일|십이|일|이|삼|사|오|유|육|칠|팔|구|시|십)\\s*월(?:달)?(?!\\s*(?:요일|욜))' +
    '(?=\\s*(?:\\d|[일이삼사오육칠팔구십]{1,4}\\s*일|초|중순|하순|말|첫|둘째|셋째|넷째|마지막|보름|초하루|그믐)|(?:에|부터|까지|쯤|엔|은|는|도|이나|달)|\\s*$|[^가-힣\\s])',
);

const mMonth: Matcher = (s, i) => {
  let m = run(rMonth, s, i);
  if (m) {
    const v = +m[2];
    if (v < 1 || v > 12) return null;
    const a: MonthAtom = { t: 'month', v, s: i, e: i + m[0].length };
    if (m[1]) a.leap = true;
    return { e: a.e, atoms: [a] };
  }
  m = run(rMonthSino, s, i);
  if (m) {
    const a: MonthAtom = { t: 'month', v: SINO_MONTH[m[2]], s: i, e: i + m[0].length };
    if (m[1]) a.leap = true;
    return { e: a.e, atoms: [a] };
  }
  return null;
};

const rRelMonth = re('(이번|요번|이|다음|담|다다음|다담|지난|저번|지지난|저저번)\\s*달(?![력빛])|(이달|금월|당월|익월|전월|내달|차월)');
const REL_MONTH: Record<string, number> = {
  이번: 0, 요번: 0, 이: 0, 다음: 1, 담: 1, 다다음: 2, 다담: 2, 지난: -1, 저번: -1, 지지난: -2, 저저번: -2, 전: -1,
  이달: 0, 금월: 0, 당월: 0, 익월: 1, 전월: -1, 내달: 1, 차월: 1,
};
const mRelMonth: Matcher = (s, i) => {
  const m = run(rRelMonth, s, i);
  if (!m) return null;
  return { e: i + m[0].length, atoms: [{ t: 'relMonth', v: REL_MONTH[m[1] || m[2]], s: i, e: i + m[0].length }] };
};

// ── 일 ────────────────────────────────────────────────────

const DAY_NOT =
  '(?!\\s*(?:요일|간(?![가-힣])|째|동안|치(?![가-힣])|씩|만에|만이|때(?![가-힣])|정도\\s*(?:걸|소요)|이내|안에|내에|내로|후(?![가-힣])|후에|뒤(?![가-힣])|뒤에|전(?![가-힣])|전에|전까지))(?!\\s*\\d+\\s*(?:식|회|번|잔|개|알|병|끼|시간|km|킬로|권|편|장|명|팩|포|봉|kg|g|L))(?!\\s*(?:무료|체험|챌린지|완성|과정|코스|플랜|연속|근무|출근|휴무|간격|환불|보장|보증|반품|교환|기한|유효|소요|가량))';
const rDay = re(`(?:(지난|오는|다가오는|돌아오는)\\s*)?(\\d{1,2})\\s*일${DAY_NOT}`);
const rDayWord = re('(보름|초하루|그믐)(?:날)?');
const rDaySino = re(`([일이삼사오육칠팔구십]{1,4})\\s*일${DAY_NOT}`);

const rDayList = re('(\\d{1,2})\\s*일((?:\\s*(?:,|과|와|및|하고|이랑|랑)\\s*\\d{1,2}\\s*일)+)');
const PER_WEEK = /(?:^|[^가-힣])(?:주|매주|일주일에|한\s*주에|월|매월|한\s*달에)\s*$/;
const mDay: Matcher = (s, i, prev) => {
  if (PER_WEEK.test(s.slice(Math.max(0, i - 6), i)) && !(prev && prev.t === 'month')) return null;
  if (!prev && eventBefore(s, i, lastAtomEnd)) return null;
  // 거절된 숫자 범위("3~4일 걸려요")의 뒤쪽 숫자만 따로 날짜로 읽지 않는다
  if (!prev && /\d\s*[~〜～\-–]\s*$/.test(s.slice(Math.max(0, i - 4), i))) return null;
  if (prev && prev.t === 'every') {
    const l = run(rDayList, s, i);
    if (l) {
      const list = [+l[1], ...[...l[2].matchAll(/\d{1,2}/g)].map((x) => +x[0])];
      if (list.every((v) => v >= 1 && v <= 31)) return { e: i + l[0].length, atoms: [{ t: 'day', v: list[0], list, s: i, e: i + l[0].length }] };
    }
  }
  let m = run(rDay, s, i);
  if (m) {
    const v = +m[2];
    if (v < 1 || v > 31) return null;
    const a: DayAtom = { t: 'day', v, s: i, e: i + m[0].length };
    if (m[1]) a.mod = m[1] === '지난' ? 'last' : 'coming';
    return { e: a.e, atoms: [a] };
  }
  // 한자어 일("이십오일")과 보름·초하루·그믐은 월 바로 뒤에서만
  if (prev && prev.t === 'month') {
    const w = run(rDayWord, s, i);
    if (w) return { e: i + w[0].length, atoms: [{ t: 'day', v: w[1] === '보름' ? 15 : w[1].startsWith('초하루') ? 1 : -1, s: i, e: i + w[0].length }] };
    m = run(rDaySino, s, i);
    if (m) {
      const v = parseSino(m[1]);
      if (v !== null && v >= 1 && v <= 31) return { e: i + m[0].length, atoms: [{ t: 'day', v, s: i, e: i + m[0].length }] };
    }
  }
  return null;
};

// ── 월초·중순·월말·연말 ───────────────────────────────────

const rPartCtx = re('(초순|상순|중순|하순|말일|초|말)');
const rPartAlone = re('(월초|월중순|월말일|월말|말일|연초|연말|년초|년말)');
const PART: Record<string, PartAtom['v'] | 'last'> = {
  초순: 'early', 상순: 'early', 초: 'early', 중순: 'mid', 하순: 'late', 말: 'late', 말일: 'last',
};

const mPart: Matcher = (s, i, prev) => {
  if (prev && (prev.t === 'month' || prev.t === 'relMonth' || prev.t === 'year')) {
    const m = run(rPartCtx, s, i);
    if (m) {
      const e = i + m[0].length;
      const p = PART[m[1]];
      if (p === 'last') return prev.t === 'year' ? null : { e, atoms: [{ t: 'day', v: -1, s: i, e }] };
      return { e, atoms: [{ t: 'part', v: p, s: i, e }] };
    }
  }
  const m = run(rPartAlone, s, i);
  if (!m) return null;
  const e = i + m[0].length;
  const w = m[1];
  if (w === '말일' || w === '월말일') return { e, atoms: [{ t: 'day', v: -1, s: i, e }] };
  const unit = w[0] === '월' ? 'month' : 'year';
  const v = /초/.test(w) ? 'early' : /중순/.test(w) ? 'mid' : 'late';
  return { e, atoms: [{ t: 'part', v, standalone: unit, s: i, e }] };
};

// ── 주·요일·주말 ─────────────────────────────────────────

const rRelWeek = re('(이번|요번|다음\\s*다음|다다음|다담|다음|담|지지난|저저번|지난|저번|전전)\\s*주(?!일|간|년|차|식|소|기|말)');
const REL_WEEK: Record<string, number> = {
  이번: 0, 요번: 0, 다음: 1, 담: 1, 다다음: 2, 다담: 2, 다음다음: 2, 지난: -1, 저번: -1, 지지난: -2, 저저번: -2, 전전: -2,
};
const mRelWeek: Matcher = (s, i) => {
  const m = run(rRelWeek, s, i);
  if (!m) return null;
  return { e: i + m[0].length, atoms: [{ t: 'relWeek', v: REL_WEEK[m[1].replace(/\s+/g, '')], s: i, e: i + m[0].length }] };
};

const rWeekday = re('(?:(다음|담|오는|돌아오는|다가오는|지난|저번|이번|요번)\\s*)?([월화수목금토일])\\s*(?:요일|욜)(?:날)?');
const WD_MOD: Record<string, WeekdayAtom['mod']> = {
  다음: 'next', 담: 'next', 오는: 'coming', 돌아오는: 'coming', 다가오는: 'coming', 지난: 'last', 저번: 'last', 이번: 'this', 요번: 'this',
};
const rWdRange = re('([월화수목금토일](?:요일|욜)?)\\s*([~〜～\\-–])\\s*([월화수목금토일](?:요일|욜)?)');
const rWdParen = re('[(（]\\s*([월화수목금토일])(?:요일)?\\s*[)）]');

const LIST_SEP = re('\\s*(?:[,·ㆍ/]|이랑|와|과|랑|및|하고)?\\s*');
/** "월수금", "월·수·금", "월요일과 목요일" → 요일 목록 (2개 이상) */
function weekdayList(s: string, i: number, needYoil: boolean): { e: number; days: number[] } | null {
  const days: number[] = [];
  let j = i;
  let end = i;
  let allYoil = true;
  for (;;) {
    const ch = s[j];
    if (!(ch in WD)) break;
    let k = j + 1;
    let yoil = false;
    if (s.startsWith('요일', k)) {
      k += 2;
      yoil = true;
    } else if (s[k] === '욜') {
      k += 1;
      yoil = true;
    }
    if (!yoil) {
      allYoil = false;
      // 낱글자 요일 뒤에 다른 한글이 붙으면 요일이 아님 ("월요일 화이팅")
      if (isHangul(s[k]) && !(s[k] in WD) && !/^(?:와|과|랑|이랑|및|하고|마다)/.test(s.slice(k))) break;
    }
    days.push(WD[ch]);
    end = k;
    if (days.length >= 14) break;
    const sep = run(LIST_SEP, s, k)!;
    if (!(s[k + sep[0].length] in WD)) break;
    j = k + sep[0].length;
  }
  if (days.length < 2 || (needYoil && !allYoil)) return null;
  return { e: end, days };
}

const mWeekday: Matcher = (s, i, prev) => {
  if (prev && prev.t === 'every') {
    const l = weekdayList(s, i, false);
    if (l) return { e: l.e, atoms: [{ t: 'weekday', v: l.days[0], list: l.days, s: i, e: l.e }] };
  } else {
    const l = weekdayList(s, i, false);
    if (l && s.startsWith('마다', l.e)) return { e: l.e, atoms: [{ t: 'weekday', v: l.days[0], list: l.days, s: i, e: l.e }] };
  }
  let m = run(rWeekday, s, i);
  if (m) {
    const a: WeekdayAtom = { t: 'weekday', v: WD[m[2]], s: i, e: i + m[0].length };
    if (m[1]) a.mod = WD_MOD[m[1]];
    return { e: a.e, atoms: [a] };
  }
  m = run(rWdRange, s, i);
  if (m) {
    const e = i + m[0].length;
    const a1 = i + m[1].length;
    const b0 = e - m[3].length;
    return {
      e,
      atoms: [
        { t: 'weekday', v: WD[m[1][0]], s: i, e: a1 },
        { t: 'conn', v: 'range', s: a1, e: b0 },
        { t: 'weekday', v: WD[m[3][0]], s: b0, e },
      ],
    };
  }
  if (prev) {
    m = run(rWdParen, s, i);
    if (m) return { e: i + m[0].length, atoms: [{ t: 'wdParen', v: WD[m[1]], s: i, e: i + m[0].length }] };
  }
  return null;
};

// "주말 요금", "주말 드라마"처럼 꾸미는 말
const WEEKEND_ATTR = re('\\s*(?:요금|가격|할증|운임|특가|할인|메뉴|드라마|예능|프로그램|알바|아르바이트|부부|농장|근무자|영업시간|운영시간|시간표|요율|정책|한정|수당|특근)(?![가-힣])');
const rWeekend = re('(?:(이번|요번|다음|담|다다음|지난|저번)\\s*)?주말');
const mWeekend: Matcher = (s, i) => {
  const m = run(rWeekend, s, i);
  if (!m) return null;
  const a: WeekendAtom = { t: 'weekend', s: i, e: i + m[0].length };
  if (m[1]) a.v = REL_WEEK[m[1]];
  else if (run(WEEKEND_ATTR, s, a.e)) a.attributive = true;
  return { e: a.e, atoms: [a] };
};

// ── 숫자 날짜 ────────────────────────────────────────────

const rISO = re('(\\d{4})-(\\d{2})-(\\d{2})[T ](\\d{2}):(\\d{2})(?::(\\d{2}))?(\\.\\d{1,9})?(Z|z|[+-]\\d{2}:?\\d{2})?(?!\\d)');
const rYMD = re('(\\d{4})\\s*([-./])\\s*(\\d{1,2})\\s*\\2\\s*(\\d{1,2})(?!\\d)(?:\\s*\\.(?!\\d))?');
const rYYMMDD = re('(\\d{2})\\.(\\d{2})\\.(\\d{2})(?![\\d.])');
const NOT_UNIT = '(?!\\s*(?:컵|개|인분|스푼|큰술|작은술|티스푼|%|배|정도|씩|만큼|이상|이하|확률|등분|조각|쪽|페이지|cup|tsp|tbsp))';
const rMD = re(`(\\d{1,2})\\s*/\\s*(\\d{1,2})(?![\\d/])${NOT_UNIT}`);
const MD_DOT_LOOK =
  '(?=\\s*(?:[(（]\\s*[월화수목금토일]|오전|오후|아침|점심|저녁|밤|새벽|\\d{1,2}\\s*(?::\\d|시)|[~〜～\\-–]|까지|부터))';
const FRACTION_OK = re(`\\s*(?:[(（]|[~〜～\\-–]|오전|오후|아침|점심|저녁|밤|새벽|\\d{1,2}\\s*(?::\\d|시)|까지|부터|에(?![가-힣])|에\\s)`);
const rMDdot = re(`(\\d{1,2})\\.\\s?(\\d{1,2})\\.?(?!\\d)${MD_DOT_LOOK}`);

function validMD(m: number, d: number, y?: number): boolean {
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= (y ? daysInMonth(y, m) : m === 2 ? 29 : daysInMonth(2001, m));
}

const mYmd: Matcher = (s, i, prev) => {
  if (i > 0 && /[./\d]/.test(s[i - 1])) return null;
  const iso = run(rISO, s, i);
  if (iso) {
    const [, y, mo, d, h, mi, sec, frac, z] = iso;
    if (!validMD(+mo, +d, +y) || +h > 23 || +mi > 59 || (sec && +sec > 59)) return null;
    const e = i + iso[0].length;
    if (z) {
      const abs = Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${sec || '00'}${frac || ''}${z === 'Z' || z === 'z' ? 'Z' : z.length === 5 ? z.slice(0, 3) + ':' + z.slice(3) : z}`);
      if (!Number.isFinite(abs)) return null;
      return { e, atoms: [{ t: 'ymd', y: +y, m: +mo, d: +d, abs, s: i, e }] };
    }
    const t0 = i + 10;
    const a: TimeAtom = { t: 'time', h: +h, mi: +mi, minuteGiven: true, s: t0, e };
    if (sec) a.sec = +sec;
    return { e, atoms: [{ t: 'ymd', y: +y, m: +mo, d: +d, s: i, e: t0 }, a] };
  }
  let m = run(rYMD, s, i);
  if (m) {
    const y = +m[1], mo = +m[3], d = +m[4];
    if (y >= 1900 && y <= 2199 && validMD(mo, d, y)) return { e: i + m[0].length, atoms: [{ t: 'ymd', y, m: mo, d, s: i, e: i + m[0].length }] };
    return null;
  }
  m = run(rYYMMDD, s, i);
  if (m) {
    const y = 2000 + +m[1], mo = +m[2], d = +m[3];
    if (validMD(mo, d, y)) return { e: i + m[0].length, atoms: [{ t: 'ymd', y, m: mo, d, s: i, e: i + m[0].length }] };
    return null;
  }
  m = run(rMD, s, i) || run(rMDdot, s, i);
  if (m) {
    const mo = +m[1], d = +m[2];
    // "3/4 지점"처럼 분수로 보이면 날짜 문맥(시간·범위·조사·글 끝·앞의 "~")이 있을 때만
    const endAt = i + m[0].length;
    const fractionLike = m[0].includes('/') && mo < d && d <= 9;
    if (fractionLike && !(prev && prev.t === 'conn') && !/^\s*$/.test(s.slice(endAt)) && !run(FRACTION_OK, s, endAt)) return null;
    if (validMD(mo, d)) return { e: i + m[0].length, atoms: [{ t: 'ymd', m: mo, d, s: i, e: i + m[0].length }] };
  }
  return null;
};

// "25~27일", "3~5시"
const rNumRange = re('(\\d{1,2})\\s*([~〜～\\-–])\\s*(\\d{1,2})\\s*(일|시)(?!간)(?!\\s*(?:소요|정도|걸|이내|안에|내에|내로|간|동안|만에|째|씩|가량|이상|이하|밖에))');
const mNumRange: Matcher = (s, i) => {
  if (i > 0 && /[\d./]/.test(s[i - 1])) return null;
  const m = run(rNumRange, s, i);
  if (!m) return null;
  const a = +m[1], b = +m[3];
  const e = i + m[0].length;
  const e1 = i + m[1].length;
  const b0 = e1 + run(re('\\s*[~〜～\\-–]\\s*'), s, e1)![0].length;
  if (m[4] === '일') {
    if (a < 1 || a > 31 || b < 1 || b > 31) return null;
    return { e, atoms: [{ t: 'day', v: a, s: i, e: e1 }, { t: 'conn', v: 'range', s: e1, e: b0 }, { t: 'day', v: b, s: b0, e }] };
  }
  if (a > 24 || b > 24) return null;
  return {
    e,
    atoms: [
      { t: 'time', h: a, mi: 0, minuteGiven: false, s: i, e: e1 },
      { t: 'conn', v: 'range', s: e1, e: b0 },
      { t: 'time', h: b, mi: 0, minuteGiven: false, s: b0, e },
    ],
  };
};

// ── 계절 ("내년 봄", "이번 겨울") ─────────────────────────

const rSeason = re('(?:(이번|다음|다가오는|돌아오는|지난|저번)\\s*)?(봄|여름|가을|겨울)');
const SEASON: Record<string, SeasonAtom['v']> = { 봄: 0, 여름: 1, 가을: 2, 겨울: 3 };
const SEASON_MOD: Record<string, SeasonAtom['mod']> = { 이번: 'this', 다음: 'next', 다가오는: 'next', 돌아오는: 'next', 지난: 'last', 저번: 'last' };
const mSeason: Matcher = (s, i, prev) => {
  const m = run(rSeason, s, i);
  if (!m) return null;
  // 앞에 연도도 꾸밈말도 없으면 그냥 낱말 ("봄 노래")
  if (!m[1] && !(prev && prev.t === 'year')) return null;
  const a: SeasonAtom = { t: 'season', v: SEASON[m[2]], s: i, e: i + m[0].length };
  if (m[1]) a.mod = SEASON_MOD[m[1]];
  return { e: a.e, atoms: [a] };
};

// ── N째 주 ("1월 셋째 주", "다음 달 첫째 주 월요일") ────────

const rNthWeek = re('(첫째|첫|둘째|두째|셋째|세째|넷째|네째|다섯째|마지막|막)\\s*주(?:차)?|(\\d)\\s*주차');
const NTH: Record<string, number> = { 첫째: 1, 첫: 1, 둘째: 2, 두째: 2, 셋째: 3, 세째: 3, 넷째: 4, 네째: 4, 다섯째: 5, 마지막: -1, 막: -1 };
const rNthNoWeek = re('(첫째|첫|둘째|두째|셋째|세째|넷째|네째|다섯째|마지막|막)\\s*(?=[월화수목금토일]\\s*(?:요일|욜))');
const mNthWeek: Matcher = (s, i, prev) => {
  if (!prev || (prev.t !== 'month' && prev.t !== 'relMonth' && !(prev.t === 'every' && (prev.freq === 'MONTHLY' || prev.freq === 'YEARLY')))) return null;
  const m = run(rNthWeek, s, i) || run(rNthNoWeek, s, i);
  if (!m) return null;
  const n = m[1] ? NTH[m[1]] : +m[2];
  if (!n || n > 5) return null;
  return { e: i + m[0].length, atoms: [{ t: 'nthWeek', n, s: i, e: i + m[0].length }] };
};

// ── 첫날·마지막 날 ("올해 마지막 날", "설 연휴 첫날") ──────

const rEdge = re('(첫\\s*날|마지막\\s*날|끝\\s*날|막\\s*날)');
const mEdge: Matcher = (s, i, prev) => {
  if (!prev || !/^(year|month|relMonth|holiday|relWeek|weekend|season)$/.test(prev.t)) return null;
  const m = run(rEdge, s, i);
  if (!m) return null;
  return { e: i + m[0].length, atoms: [{ t: 'edge', v: m[1][0] === '첫' ? 'first' : 'last', s: i, e: i + m[0].length }] };
};

// ── 음력 ("음력 3월 5일", "3월 5일(음)") ───────────────────

const rLunar = re('음력');
const rLunarParen = re('[(（]\\s*음(?:력)?\\s*[)）]');
const mLunar: Matcher = (s, i, prev) => {
  let m = run(rLunar, s, i);
  if (m) return { e: i + 2, atoms: [{ t: 'lunar', s: i, e: i + 2 }] };
  if (prev && (prev.t === 'day' || prev.t === 'ymd')) {
    m = run(rLunarParen, s, i);
    if (m) return { e: i + m[0].length, atoms: [{ t: 'lunar', s: i, e: i + m[0].length }] };
  }
  return null;
};

// ── 대체공휴일·다음 공휴일·다음 영업일 ─────────────────────

const HOLIDAY_REF_ATTR = re('\\s*(?:제도|요건|기준|적용|규정|대상|여부|지정|법|확대|도입|논의|신설|폐지|정책)(?![가-힣])');
const rHolidayRef = re('(대체\\s*공휴일|대체\\s*휴일|대체\\s*휴무일?)|(?:다음|담)\\s*(공휴일|휴일|빨간\\s*날)|(?:다음|익)\\s*(영업일)');
const mHolidayRef: Matcher = (s, i) => {
  const m = run(rHolidayRef, s, i);
  if (!m) return null;
  const kind = m[1] ? 'substitute' : m[2] ? 'next' : 'nextBusiness';
  const a: HolidayRefAtom = { t: 'holidayRef', kind, s: i, e: i + m[0].length };
  if (run(HOLIDAY_REF_ATTR, s, a.e)) a.attributive = true;
  return { e: a.e, atoms: [a] };
};

// ── 반복 ("매주 월요일", "격주", "3일마다", "월요일마다", "평일", "10번") ──

const rEveryPre = re('매\\s*(?=[월화수목금토일]\\s*(?:요일|욜)|주말|평일)');
const rEveryWord = re('(매일|매주(?!말)|매달|매월(?!\\s*(?:요일|욜))|매년|매해|매시간|매시(?:\\s*정각)?|매\\s*정시|매분|격일|격주|격월|격년)');
const rEveryN = re(
  `(?:매\\s*)?(\\d{1,5}|${NATIVE_RE}|[일이삼사오육칠팔구십]{1,6}?)\\s*(분|시간|일|주일|주|개월|달|년|해)\\s*(마다|에\\s*(?:한|1)\\s*(?:번|차례))`,
);
const rEveryNPre = re('매\\s*(\\d{1,5})\\s*(분|시간|일|주일|주|개월|달|년|해)(?!\\s*(?:마다|에))');
const rEveryDayWord = re('(하루|이틀|사흘|나흘|닷새|열흘|보름)\\s*(?:마다|에\\s*(?:한|1)\\s*(?:번|차례))');
const EVERY_UNIT: Record<string, Freq> = { 분: 'MINUTELY', 시간: 'HOURLY', 일: 'DAILY', 주일: 'WEEKLY', 주: 'WEEKLY', 개월: 'MONTHLY', 달: 'MONTHLY', 년: 'YEARLY', 해: 'YEARLY' };
const EVERY_WORD: Record<string, [Freq, number, boolean?]> = {
  매일: ['DAILY', 1], 매주: ['WEEKLY', 1], 매달: ['MONTHLY', 1], 매월: ['MONTHLY', 1], 매년: ['YEARLY', 1], 매해: ['YEARLY', 1],
  매시간: ['HOURLY', 1, true], 매시: ['HOURLY', 1, true], 매분: ['MINUTELY', 1], 격일: ['DAILY', 2], 격주: ['WEEKLY', 2], 격월: ['MONTHLY', 2], 격년: ['YEARLY', 2],
};
const DAY_WORD_N: Record<string, number> = { 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 열흘: 10, 보름: 15 };
const rMaeda = re('마다');
const rWeekdays = re('평일');
const rCount = re(`(\\d{1,5}|${NATIVE_RE}|[일이삼사오육칠팔구십]{1,6}?)\\s*(번|회|차례)(?:만)?`);
const rCountTotal = re(`(?:총|모두|전부)\\s*(\\d{1,5}|${NATIVE_RE}|[일이삼사오육칠팔구십]{1,6}?)\\s*(번|회|차례)`);

// 횟수만 있는 반복: "주 3회", "일주일에 세 번", "월 2회", "하루 3번", "연 2회"
const rPer = re(
  `(매주|일주일에|1주일에|한\\s*주에|1주에|주|매달|매월|한\\s*달에|1개월에|월|매일|하루에|하루|1일에|일|매년|1년에|일\\s*년에|한\\s*해에|연|년)\\s*(\\d{1,2}|${NATIVE_RE})\\s*(번|회|차례)(?:씩)?(?=이상|이하|정도|쯤|가량|[은는이가을를도만에]|[^가-힣]|$)`,
);
const PER_FREQ = (w: string): Freq => (/주/.test(w) ? 'WEEKLY' : /달|월/.test(w) ? 'MONTHLY' : /년|해|연/.test(w) ? 'YEARLY' : 'DAILY');

const mEvery: Matcher = (s, i, prev) => {
  if (prev && /^(weekday|weekend|weekdays|dayPart|time|day|holiday)$/.test(prev.t) && prev.e === i && run(rMaeda, s, i))
    return { e: i + 2, atoms: [{ t: 'every', interval: 1, s: i, e: i + 2 }] };
  let m = run(rPer, s, i);
  // 한 글자짜리("주", "월", "일", "연", "년")는 앞이 글자·숫자면 다른 낱말의 끝 ("이번 주 3회", "2일 3회")
  // 한 글자 + 고유어 수는 띄어 썼을 때만 ("주 세 번"은 되고 "연석회의"는 아님)
  if (m && m[1].length === 1 && !/\d/.test(m[2]) && !/\s/.test(s[i + 1] ?? '')) m = null;
  if (m && !(m[1].length === 1 && i > 0 && /[가-힣0-9A-Za-z]/.test(s[i - 1])) && !(m[1].length === 1 && /(?:이번|다음|지난|저번|담|요번)\s*$/.test(s.slice(Math.max(0, i - 4), i)))) {
    const n = readNumber(m[2]);
    if (n && Number.isInteger(n.v) && n.v >= 1 && n.v <= 99)
      return { e: i + m[0].length, atoms: [{ t: 'every', freq: PER_FREQ(m[1]), interval: 1, per: n.v, s: i, e: i + m[0].length }] };
  }
  m = run(rEveryN, s, i);
  if (m) {
    const n = readNumber(m[1]);
    if (!n || n.v < 1 || !Number.isInteger(n.v)) return null;
    const a: EveryAtom = { t: 'every', freq: EVERY_UNIT[m[2]], interval: n.v, s: i, e: i + m[0].length };
    if (m[3] === '마다') a.explicit = true;
    else if (n.v === 1) a.per = 1; // "일주일에 한 번"
    return { e: a.e, atoms: [a] };
  }
  m = run(rEveryDayWord, s, i);
  if (m) {
    const a: EveryAtom = { t: 'every', freq: 'DAILY', interval: DAY_WORD_N[m[1]], s: i, e: i + m[0].length };
    if (m[0].endsWith('마다')) a.explicit = true;
    return { e: a.e, atoms: [a] };
  }
  m = run(rEveryNPre, s, i);
  if (m) return { e: i + m[0].length, atoms: [{ t: 'every', freq: EVERY_UNIT[m[2]], interval: +m[1], explicit: true, s: i, e: i + m[0].length }] };
  m = run(rEveryWord, s, i);
  if (m) {
    const [freq, interval, top] = EVERY_WORD[m[1].startsWith('매시') && m[1] !== '매시간' ? '매시' : /^매\s*정시$/.test(m[1]) ? '매시' : m[1]];
    const a: EveryAtom = { t: 'every', freq, interval, s: i, e: i + m[0].length };
    if (top) a.top = true;
    return { e: a.e, atoms: [a] };
  }
  m = run(rEveryPre, s, i);
  if (m) return { e: i + m[0].length, atoms: [{ t: 'every', freq: 'WEEKLY', interval: 1, s: i, e: i + m[0].length }] };
  m = run(rWeekdays, s, i);
  if (m) return { e: i + 2, atoms: [{ t: 'weekdays', s: i, e: i + 2 }] };
  m = run(rCountTotal, s, i);
  if (m) {
    const n = readNumber(m[1]);
    if (n && Number.isInteger(n.v) && n.v >= 1 && n.v <= 999) return { e: i + m[0].length, atoms: [{ t: 'count', v: n.v, s: i, e: i + m[0].length }] };
  }
  if (prev) {
    m = run(rCount, s, i);
    if (m) {
      const n = readNumber(m[1]);
      if (n && Number.isInteger(n.v) && n.v >= 1 && n.v <= 999) return { e: i + m[0].length, atoms: [{ t: 'count', v: n.v, s: i, e: i + m[0].length }] };
    }
  }
  return null;
};

// ── 하루 중 때 ───────────────────────────────────────────

const rDayPart = re('(새벽|아침|오전|점심|낮|오후|저녁|한밤중|한밤|밤중|밤)(?:때|녘)?');
const DAY_PART: Record<string, DayPart> = {
  새벽: 'dawn', 아침: 'morning', 오전: 'am', 점심: 'lunch', 낮: 'day', 오후: 'pm', 저녁: 'evening', 한밤중: 'night', 한밤: 'night', 밤중: 'night', 밤: 'night',
};
const mDayPart: Matcher = (s, i) => {
  const m = run(rDayPart, s, i);
  if (!m) return null;
  return { e: i + m[0].length, atoms: [{ t: 'dayPart', v: DAY_PART[m[1]], s: i, e: i + m[0].length }] };
};

// ── 시각 ─────────────────────────────────────────────────

const rClock = re('(\\d{1,2}):(\\d{2})(?::(\\d{2}))?(?!\\d)');
const rHour = re(`(\\d{1,2}|${NATIVE_RE}|영)\\s*시(?!간)`);
const rMinDigit = re('\\s*(\\d{1,2})\\s*분');
const rMinSino = re('\\s*([일이삼사오육칠팔구십]{1,3})\\s*분');
const rHalf = re('\\s*(반|정각)');
const rMinBare = re('(?:(\\d{2})(?!\\d)(?!\\s*(?:명|개|원|번|회|분|초|층|호|살|세|대|인분|인|kg|km|%|일|시|년|월))|\\s(\\d{2})(?=\\s*(?:에|까지|부터|쯤|으로|로|이요|요)(?![가-힣])|\\s*$))');
const rClockUnit = re('\\s*(?:분|시)(?!간)');
const rSec = re('\\s*(\\d{1,2})\\s*초');
const rBefore = re('\\s*전');
const rAmpmPre = re('(a\\.?m\\.?|p\\.?m\\.?)\\s*', 'i');
const rAmpmPost = re('\\s*(a\\.?m\\.?|p\\.?m\\.?)(?![a-z])', 'i');
const rNoon = re('(정오|자정)(?!\\s*(?:작용|능력|효과|기능|노력|결의|선언|운동))');
const NOT_TIME_AFTER = re('\\s*방향');
const NOT_24 = re('\\s+(?!까지|부터|전|이후|이전|정각|쯤|경)[가-힣]|(?:편의점|영업|운영|상담|콜센터|약국|병원|사우나|찜질방|매장|마트|센터)');

function ampmOf(x: string): 'am' | 'pm' {
  return x[0].toLowerCase() === 'a' ? 'am' : 'pm';
}

const mTime: Matcher = (s, i) => {
  let m = run(rNoon, s, i);
  if (m) {
    const e = i + m[0].length;
    const a: TimeAtom =
      m[1] === '정오'
        ? { t: 'time', h: 12, mi: 0, minuteGiven: true, noon: true, s: i, e }
        : { t: 'time', h: 24, mi: 0, minuteGiven: true, midnight: true, s: i, e };
    return { e, atoms: [a] };
  }
  let j = i;
  let ampm: 'am' | 'pm' | undefined;
  m = run(rAmpmPre, s, j);
  if (m) {
    ampm = ampmOf(m[1]);
    j += m[0].length;
  }
  let h: number;
  let mi = 0;
  let sec: number | undefined;
  let minuteGiven = false;
  let before = false;
  let padded = false;
  let clock = false;
  m = run(rClock, s, j);
  if (m) {
    h = +m[1];
    mi = +m[2];
    if (m[3] !== undefined) sec = +m[3];
    if (h > 24 || mi > 59 || (sec !== undefined && sec > 59)) return null;
    minuteGiven = true;
    padded = /^0\d$/.test(m[1]);
    j += m[0].length;
    // "14:20분", "14:00시" (단위를 겹쳐 씀)
    const u = run(rClockUnit, s, j);
    if (u && okAfterSimple(s, j + u[0].length)) j += u[0].length;
    clock = true;
  } else {
    m = run(rHour, s, j);
    if (!m) {
      if (ampm) return null;
      // "3pm"
      const d = run(re('(\\d{1,2})(?::(\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?)(?![a-z])', 'i'), s, j);
      if (!d || +d[1] > 12 || +d[1] < 1 || (d[2] && +d[2] > 59)) return null;
      const e = j + d[0].length;
      return { e, atoms: [{ t: 'time', h: +d[1], mi: d[2] ? +d[2] : 0, minuteGiven: !!d[2], ampm: ampmOf(d[3]), s: i, e }] };
    }
    const word = m[1];
    if (/^0\d$/.test(word)) padded = true;
    if (/^\d+$/.test(word)) h = +word;
    else if (word === '영') h = 0;
    else {
      h = NATIVE[word];
      if (h === undefined || h > 12) return null;
      // "한시도 쉬지 않고"
      if (word === '한' && s[j + m[0].length] === '도') return null;
    }
    if (h > 24) return null;
    j += m[0].length;
    // 분
    let mm = run(rMinDigit, s, j);
    let mv: number | null = null;
    if (mm) mv = +mm[1];
    else if ((mm = run(rMinSino, s, j))) mv = parseSino(mm[1]);
    // 분 없이 붙여 쓴 두 자리: 10시02에, 17시30에
    else if ((mm = run(rMinBare, s, j))) mv = +(mm[1] ?? mm[2]);
    if (mm && mv !== null && mv <= 59 && okAfterSimple(s, j + mm[0].length)) {
      mi = mv;
      minuteGiven = true;
      j += mm[0].length;
      const sc = run(rSec, s, j);
      if (sc && +sc[1] <= 59 && okAfterSimple(s, j + sc[0].length)) {
        sec = +sc[1];
        j += sc[0].length;
      }
      // "3시 10분 전" = 2시 50분
      const b = run(rBefore, s, j);
      if (b && mi > 0 && okAfterSimple(s, j + b[0].length) && !/^(?:전화|전부|전체|전에\s*(?:없|있))/.test(s.slice(j + b[0].length - 1))) {
        before = true;
        j += b[0].length;
      }
    } else {
      const hf = run(rHalf, s, j);
      if (hf && okAfterSimple(s, j + hf[0].length)) {
        if (hf[1] === '반') mi = 30;
        minuteGiven = true;
        j += hf[0].length;
      }
    }
  }
  if (run(NOT_TIME_AFTER, s, j) || (h === 24 && !minuteGiven && run(NOT_24, s, j))) return null;
  if (!ampm) {
    const p = run(rAmpmPost, s, j);
    if (p) {
      ampm = ampmOf(p[1]);
      j += p[0].length;
    }
  }
  const a: TimeAtom = { t: 'time', h, mi, minuteGiven, s: i, e: j };
  if (padded) a.padded = true;
  if (clock && !ampm && isHangul(s[j])) {
    if (sec !== undefined) a.sec = sec;
    if (before) a.before = true;
    return { e: j, atoms: [a], loose: true };
  }
  if (sec !== undefined) a.sec = sec;
  if (ampm) a.ampm = ampm;
  if (before) a.before = true;
  return { e: j, atoms: [a] };
};

// ── 기간 ("3일 후", "1시간 반 뒤", "이틀 전") ─────────────

const rDurPart = re(`(\\d{1,7}(?:\\.\\d{1,3})?|${NATIVE_RE}|반|[영일이삼사오육칠팔구십백천]{1,8}?)\\s*(개월|주일|시간|영업일|년|해|달|주|일|분|초)`);
const rBizPrefix = re('영업일\\s*(?:기준\\s*(?:으로)?|로)?\\s*');
const rDurWord = re('(하루|이틀|사흘|나흘|닷새|엿새|이레|여드레|아흐레|열흘|보름|일주일|이주일|반년)');
const DUR_WORD: Record<string, [number, number]> = {
  하루: [0, 1], 이틀: [0, 2], 사흘: [0, 3], 나흘: [0, 4], 닷새: [0, 5], 엿새: [0, 6], 이레: [0, 7], 여드레: [0, 8], 아흐레: [0, 9],
  열흘: [0, 10], 보름: [0, 15], 일주일: [0, 7], 이주일: [0, 14], 반년: [6, 0],
};
const UNIT_OK: Record<string, NumKind[]> = {
  년: ['digit', 'sino', 'half'],
  해: ['native', 'digit'],
  개월: ['digit', 'sino'],
  달: ['native', 'digit'],
  주일: ['digit', 'sino', 'native'],
  주: ['digit', 'sino', 'native'],
  일: ['digit', 'sino'],
  시간: ['digit', 'native', 'half'],
  영업일: ['digit', 'sino'],
  분: ['digit', 'sino'],
  초: ['digit', 'sino'],
};
const rHalfAfter = re('\\s*반');
const rSpan = re('\\s*(동안|간)');
// "전" 다음 글자로 낱말이 되는 경우 (전화, 전체, 전국 …)
const NOT_JEON = /^전(?:화|체|부|국|문|쟁|시|자|략|통|기|반|망|세|공|학|원|설|성|용|달|송|환|개|투|력|교|역|진|처|남|북|주|라|철|등|류|파|염|제|후|면|직|입|담|번|과|날|야|당|년|월|일|래|형|례|혀|해|하)/;
// "구매 후 14일 이내", "결제일로부터 7일", "수령 기준 3일" (조사 꼴): 앞 낱말이 기준이 되는 사건
const EVENT_PARTICLE = /([가-힣]{1,8}?)\s*(로부터|으로부터|부터|이후|후|뒤|기준으로|기준)\s*$/;
// "출발 3일 전", "회의 30분 전" (조사 없이): 아래 낱말일 때만
const EVENT_NOUNS =
  '출발|도착|마감|시험|회의|미팅|수업|강의|공연|경기|식사|결혼식|행사|출국|입국|이사|수술|면접|개강|종강|방학|졸업|입학|오픈|출시|개봉|시작|종료|퇴근|출근|발표|제출|접수|예약|체크인|체크아웃|탑승|이륙|착륙|출산|생일|기념일|약속|주문|결제|구매|수령|배송|가입|계약|만료|입사|퇴사|투약|복용|식후|식전|취침|기상';
const EVENT_BARE = new RegExp(`(?:^|[^가-힣])(${EVENT_NOUNS})\\s*$`);
const NOT_EVENT = /^(?:그럼|그러면|그리고|그래서|근데|그런데|하지만|아마|약|대략|딱|정확히|앞으로|이제|지금|그냥|다시|또|우리|저|나|제가|내가|너|저희|바로|벌써|이미|아직|꼭|좀|최소|최대|늦어도|빨라도|적어도|대충|거의|정말|진짜|일단|보통|항상|요|네|응|만약|만일|한|몇)$/;
const POLICY_AFTER = re('\\s*(?:반품|교환|환불|취소|청약\\s*철회|철회|신청|접수|사용|보관|유효|무료\\s*반품)');

/** 기간 앞이 "다른 사건"이면 그 이름. 날짜 조각 바로 뒤(prevEnd)면 사건이 아님 ("내일부터 3일간") */
function eventBefore(s: string, i: number, prevEnd: number): { name: string; after: boolean } | null {
  const before = s.slice(Math.max(0, i - 16), i);
  const m = EVENT_PARTICLE.exec(before);
  if (m) {
    const wordStart = i - before.length + m.index;
    if (prevEnd >= wordStart && prevEnd > 0) return null;
    const word = m[1];
    if (word === '그' || word === '그때' || word === '그날') return { name: word, after: true };
    if (NOT_EVENT.test(word)) return null;
    return { name: word.replace(/(일|날)$/, '') || word, after: true };
  }
  const b = EVENT_BARE.exec(before);
  if (b) {
    const wordStart = i - before.length + b.index + (b[0].length - b[0].trimStart().length) ;
    if (prevEnd >= wordStart && prevEnd > 0) return null;
    return { name: b[1], after: b[1] !== '식전' };
  }
  return null;
}

const rDir = re('\\s*(이따가|이따|있다가|지나서|지나고|이내|안으로|안에|내에|내로|내(?![가-힣])|후|뒤|전)');

const mDuration: Matcher = (s, i, prev) => {
  let j = i;
  let y = 0, mo = 0, d = 0, ms = 0;
  let parts = 0;
  let biz = false;
  const bp = run(rBizPrefix, s, j);
  if (bp && run(rDurPart, s, j + bp[0].length)?.[2] === '일') {
    biz = true;
    j += bp[0].length;
  }
  const w = biz ? null : run(rDurWord, s, j);
  if (w) {
    [mo, d] = DUR_WORD[w[1]];
    j += w[0].length;
    parts++;
  }
  while (parts < 5) {
    const k = parts === 0 ? j : j + (run(re('\\s*'), s, j)?.[0].length ?? 0);
    const m = run(rDurPart, s, k);
    if (!m) break;
    const n = readNumber(m[1]);
    const unit = m[2];
    if (!n || !UNIT_OK[unit].includes(n.kind)) break;
    let v = n.v;
    let e = k + m[0].length;
    const hf = run(rHalfAfter, s, e);
    if (hf && n.kind !== 'half' && okAfterSimple(s, e + hf[0].length)) {
      v += 0.5;
      e += hf[0].length;
    }
    switch (unit) {
      case '년':
      case '해':
        if (Number.isInteger(v)) y += v;
        else mo += Math.round(v * 12);
        break;
      case '개월':
      case '달':
        if (Number.isInteger(v)) mo += v;
        else {
          mo += Math.floor(v);
          d += 15;
        }
        break;
      case '주':
      case '주일':
        d += Math.round(v * 7);
        break;
      case '일':
        if (Number.isInteger(v)) d += v;
        else ms += v * 86400000;
        break;
      case '영업일':
        if (parts || !Number.isInteger(v)) return null;
        d += v;
        biz = true;
        break;
      case '시간':
        ms += v * 3600000;
        break;
      case '분':
        ms += v * 60000;
        break;
      case '초':
        ms += v * 1000;
        break;
    }
    j = e;
    parts++;
  }
  if (!parts) return null;
  let dir: 1 | -1 | 0 = 0;
  let within = false;
  let span = false;
  let compactJeon = false;
  const sp = run(rSpan, s, j);
  if (sp && okAfterSimple(s, j + sp[0].length)) {
    span = true;
    j += sp[0].length;
  }
  const dm = span ? null : run(rDir, s, j);
  compactJeon = !!dm && dm[1] === '전' && !/^\s/.test(dm[0]) && isHangul(s[j + dm[0].length]) && !NOT_JEON.test(s.slice(j + dm[0].length - 1, j + dm[0].length + 2));
  if (dm && (okAfterSimple(s, j + dm[0].length) || compactJeon)) {
    const word = dm[1];
    if (word === '전') dir = -1;
    else dir = 1;
    if (/^(이내|안으로|안에|내에|내로|내)$/.test(word)) within = true;
    j += dm[0].length;
  }
  if (biz && (y || mo || ms)) return null;
  const ev = eventBefore(s, i, prev ? prev.e : lastAtomEnd);
  if (ev && dir === 0 && !span) dir = ev.after ? 1 : -1;
  const a: DurAtom = { t: 'dur', y, mo, d, ms, dir, s: i, e: j };
  if (ev) a.event = ev.name;
  if ((within || dir) && run(POLICY_AFTER, s, j)) a.policy = true;
  if (within) a.within = true;
  if (biz) a.biz = true;
  if (span) a.span = true;
  if (compactJeon && dir === -1) return { e: j, atoms: [a], loose: true };
  return { e: j, atoms: [a] };
};

// ── 지금·이 시간 ─────────────────────────────────────────

const rNow = re('(지금\\s*당장|지금\\s*바로|지금|당장)');
const rSame = re('(이\\s*시간|이\\s*시각|이맘때|같은\\s*시간)');
const mNow: Matcher = (s, i) => {
  let m = run(rNow, s, i);
  if (m) return { e: i + m[0].length, atoms: [{ t: 'now', s: i, e: i + m[0].length }] };
  m = run(rSame, s, i);
  if (m) return { e: i + m[0].length, atoms: [{ t: 'sameTime', s: i, e: i + m[0].length }] };
  return null;
};

// ── 명절·기념일 ──────────────────────────────────────────

const HOLIDAY_NAMES: Array<[string, string]> = [
  ['설\\s*날', 'seollal'],
  ['구정', 'seollal'],
  ['설(?=\\s*(?:연휴|명절|전날|당일|다음\\s*날|이튿날|대체)|에|엔|까지|부터|때|쯤|이후|이전|이면)', 'seollal'],
  ['신정', 'newYear'],
  ['새해\\s*첫\\s*날', 'newYear'],
  ['정월\\s*대보름', 'daeboreum'],
  ['대보름', 'daeboreum'],
  ['삼일절', 'samiljeol'],
  ['3\\s*[.·ㆍ・]?\\s*1\\s*절', 'samiljeol'],
  ['식목일', 'arbor'],
  ['부처님\\s*오신\\s*날', 'buddha'],
  ['석가\\s*탄신일', 'buddha'],
  ['사월\\s*초파일', 'buddha'],
  ['초파일', 'buddha'],
  ['어린이\\s*날', 'children'],
  ['어버이\\s*날', 'parents'],
  ['스승의\\s*날', 'teachers'],
  ['단오', 'dano'],
  ['현충일', 'memorial'],
  ['제헌절', 'constitution'],
  ['칠석', 'chilseok'],
  ['광복절', 'liberation'],
  ['추석', 'chuseok'],
  ['한가위', 'chuseok'],
  ['국군의\\s*날', 'armedForces'],
  ['개천절', 'foundation'],
  ['한글\\s*날', 'hangul'],
  ['할로윈(?:\\s*데이)?', 'halloween'],
  ['핼러윈(?:\\s*데이)?', 'halloween'],
  ['빼빼로\\s*데이', 'pepero'],
  ['크리스마스\\s*이브', 'christmasEve'],
  ['성탄절\\s*이브', 'christmasEve'],
  ['크리스마스', 'christmas'],
  ['성탄절', 'christmas'],
  ['성탄일', 'christmas'],
  ['발렌타인\\s*데이', 'valentine'],
  ['밸런타인\\s*데이', 'valentine'],
  ['화이트\\s*데이', 'white'],
  ['근로자의\\s*날', 'labor'],
  ['노동절', 'labor'],
];
const HOLIDAY_RE = HOLIDAY_NAMES.map(([src, key]) => ({ r: re(src), key }));
const rHolSuffix = re('\\s*(연휴|전날|당일|다음\\s*날|이튿날)');
const LONG = new Set(['seollal', 'chuseok']);
// 명절 이름이 물건·행사를 꾸미는 말 ("추석 선물", "크리스마스 트리")
const HOLIDAY_ATTR = re(
  '\\s*(?:명절\\s*)?(?:선물|세트|트리|카드|케이크|코스튬|분장|장식|캐롤|캐럴|노래|특선|특집|특별\\s*방송|특가|세일|할인|상여금|보너스|분위기|대목|용품|한정판|에디션|굿즈|음식|요리|영화|스웨터|리스|오너먼트|양말|시즌|맞이|기념품|송편|떡국|이벤트|프로모션|메뉴|한정|광고|매출|특수|차례상|상차림|인사|덕담|용돈|세뱃돈|선물세트)(?![가-힣])|\\s*(?:명절\\s*)?(?:선물|세트|트리|카드|케이크|장식|음식|메뉴|이벤트|특가|세일)(?=[을를이가은는도만에의로])',
);

function mHoliday(s: string, i: number): Match | null {
  let best: { e: number; key: string } | null = null;
  for (const { r, key } of HOLIDAY_RE) {
    const m = run(r, s, i);
    if (m && (!best || i + m[0].length > best.e)) best = { e: i + m[0].length, key };
  }
  if (!best) return null;
  const a: HolidayAtom = { t: 'holiday', key: best.key, s: i, e: best.e };
  const sf = run(rHolSuffix, s, best.e);
  if (sf && okAfterSimple(s, best.e + sf[0].length)) {
    const w = sf[1].replace(/\s+/g, '');
    if (w === '연휴') {
      if (LONG.has(best.key)) {
        a.long = true;
        a.e += sf[0].length;
      }
    } else {
      a.shift = w === '전날' ? -1 : w === '당일' ? 0 : 1;
      a.e += sf[0].length;
    }
  }
  if (run(HOLIDAY_ATTR, s, a.e)) a.attributive = true;
  return { e: a.e, atoms: [a] };
}

// ── 이어 주는 말 ("부터", "까지", "~") ────────────────────

const rConn = re('(에서부터|부터|에서|전까지|까지|[~〜～]|[-–—]|이후|이전|넘어서|넘어|후|전)');
const CONN: Record<string, ConnAtom['v']> = {
  에서부터: 'from', 부터: 'from', 에서: 'fromIf', 전까지: 'before', 까지: 'until', 이후: 'after', 넘어서: 'after', 넘어: 'after', 후: 'after',
  이전: 'before', 전: 'before',
};
const mConn: Matcher = (s, i, prev) => {
  if (!prev || prev.t === 'conn') return null;
  const m = run(rConn, s, i);
  if (!m) return null;
  const v = CONN[m[1]] || 'range';
  // "~", "-"는 기호라 뒤가 무엇이든 되지만, 말은 조사 검사를 따른다
  return { e: i + m[0].length, atoms: [{ t: 'conn', v, s: i, e: i + m[0].length }] };
};

// ── 모으기 ───────────────────────────────────────────────

export interface TokenizeOptions {
  holidays: boolean;
  /** 내장 고유명사 목록과 『』「」《》〈〉<> 안을 건너뛸지 */
  titles?: boolean;
  /** 더 건너뛸 말 (문자열 또는 정규식) */
  exclude?: Array<string | RegExp>;
  /** 두 자리 연도("98년도")를 풀 때 기준이 되는 해 */
  refYear?: number;
}

let refYear = 2026;

// 날짜 낱말이 들어간 잘 알려진 제목·이름 (날짜로 읽지 않음)
const TITLES = [
  '오늘의\\s*집', '오늘의\\s*유머', '오늘의\\s*운세', '내일을\\s*향해\\s*쏴라', '정오의\\s*데이트', '정오의\\s*희망곡', '두\\s*시의\\s*데이트', '2시의\\s*데이트',
  '내일은\\s*실험왕', '내일의\\s*죠', '내일도\\s*칸타빌레', '내일\\s*그대와', '일요일\\s*일요일\\s*밤에', '토요일\\s*토요일은\\s*즐거워', '토요일\\s*밤의\\s*열기',
  '6시\\s*내\\s*고향', '9시\\s*뉴스', '8시\\s*뉴스', '12월의\\s*열대야', '시월애', '오월의\\s*청춘', '어제\\s*그리고\\s*오늘', '오늘부터\\s*우리는', '모래시계',
];
const TITLE_RE = new RegExp(TITLES.join('|'), 'g');
const BRACKETS = /『[^』\n]{1,60}』|「[^」\n]{1,60}」|《[^》\n]{1,60}》|〈[^〉\n]{1,60}〉|<[^<>\n]{1,60}>/g;

function masks(s: string, o: TokenizeOptions): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const add = (r: RegExp) => {
    r.lastIndex = 0;
    for (let m = r.exec(s); m; m = r.exec(s)) {
      if (m[0].length) out.push([m.index, m.index + m[0].length]);
      else r.lastIndex++;
    }
  };
  if (o.titles !== false) {
    add(TITLE_RE);
    add(BRACKETS);
  }
  for (const x of o.exclude ?? []) {
    if (typeof x === 'string') {
      if (!x) continue;
      for (let k = s.indexOf(x); k >= 0; k = s.indexOf(x, k + x.length)) out.push([k, k + x.length]);
    } else add(new RegExp(x.source, x.flags.includes('g') ? x.flags : x.flags + 'g'));
  }
  return out;
}

// 기간 앞 사건 판단용: 지금 토큰화 중인 문장에서 마지막 조각의 끝
let lastAtomEnd = -1;

function matchersFor(o: TokenizeOptions): Matcher[] {
  // 길이가 같으면 앞의 것이 이긴다 (예: "3일"은 기간보다 날짜)
  const list: Matcher[] = [mYmd, mNumRange, mYear, mMonth, mRelMonth, mDay, mPart, mNthWeek, mRelWeek, mWeekend, mWeekday, mRelDay, mSeason, mEdge, mLunar, mHolidayRef, mEvery, mDayPart, mTime, mDuration, mNow, mConn];
  if (o.holidays) list.unshift(mHoliday);
  return list;
}

const cache = new Map<boolean, Matcher[]>();

export function tokenize(s: string, o: TokenizeOptions): Atom[] {
  let matchers = cache.get(o.holidays);
  if (!matchers) {
    matchers = matchersFor(o);
    cache.set(o.holidays, matchers);
  }
  void 0;
  const anyAt = (e: number, prev: Atom): boolean => {
    for (const m of matchers!) if (m !== mConn && m(s, e, prev)) return true;
    return mConn(s, e, prev) !== null;
  };
  const okFollow = (e: number, last: Atom): boolean => okAfterSimple(s, e) || anyAt(e, last);

  const out: Atom[] = [];
  let i = 0;
  let lastEnd = -1;
  lastAtomEnd = -1;
  refYear = o.refYear ?? new Date().getFullYear();
  const masked = masks(s, o);
  const inMask = (a: number, b: number) => masked.some(([x, y]) => a < y && b > x);
  while (i < s.length) {
    const mk = masked.find(([x, y]) => i >= x && i < y);
    if (mk) {
      i = mk[1];
      continue;
    }
    const ch = s[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\u00a0') {
      i++;
      continue;
    }
    if (i > 0 && i !== lastEnd && WORD.test(s[i - 1]) && !(/[A-Za-z]/.test(s[i - 1]) && isHangul(ch))) {
      i++;
      continue;
    }
    const last = out.length ? out[out.length - 1] : null;
    const prev = last && /^\s*$/.test(s.slice(last.e, i)) ? last : null;
    let best: Match | null = null;
    for (const m of matchers) {
      const r = m(s, i, prev);
      if (r && r.e > i && (!best || r.e > best.e) && !inMask(i, r.e) && (r.loose || okFollow(r.e, r.atoms[r.atoms.length - 1]))) best = r;
    }
    if (best) {
      for (const a of best.atoms) out.push(a);
      i = best.e;
      lastEnd = i;
      lastAtomEnd = i;
    } else i++;
  }
  return out;
}
