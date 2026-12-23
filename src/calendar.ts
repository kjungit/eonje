// 달력 계산: 날짜를 "1970-01-01부터 며칠째"인 정수로 다룬다 (시간대·서머타임과 무관).

export const DAY_MS = 86400000;

export function dayNum(y: number, m: number, d: number): number {
  const dt = new Date(0);
  dt.setUTCFullYear(y, m - 1, d);
  return Math.round(dt.getTime() / DAY_MS);
}

export function ymd(n: number): { y: number; m: number; d: number } {
  const dt = new Date(n * DAY_MS);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

/** 0=일 1=월 ... 6=토 */
export function weekday(n: number): number {
  return (((n + 4) % 7) + 7) % 7;
}

export function daysInMonth(y: number, m: number): number {
  return ymd(dayNum(y, m + 1, 1) - 1).d;
}

export function addMonths(y: number, m: number, d: number, k: number): { y: number; m: number; d: number } {
  const idx = y * 12 + (m - 1) + k;
  const yy = Math.floor(idx / 12);
  const mm = idx - yy * 12 + 1;
  return { y: yy, m: mm, d: Math.min(d, daysInMonth(yy, mm)) };
}

// ── 음력 ──────────────────────────────────────────────────

// 2000~2061 음력 해마다 5자리 36진수: (설날이 양력 1월 21일부터 며칠째) · (윤달 번호, 없으면 0) · (달 길이 비트, 1=30일).
// scripts/gen-lunar.mjs가 Intl 한국 음력(dangi)으로 만든 값. 표 밖의 해는 Intl로 계산하고, Intl도 없으면 null.
const LUNAR_START = 2000;
const LUNAR = '166c3098vb1pu0b0uyjf039zu1he960nuqd26q3o1btjd0f2j71vhcl10jsd067a51k8tp0tsiy29i361en510kpc92145m1674l0c20d1pu1i0uylx03a221k82a0nlwl23xk51bu4q0hswm1som310jtm067dh1n23t0u5hu29idu1emn90kua31yaff13ctn09c2j1pu250uyqx03b6a1k9ea0qo8523x9h1907h0f1d91vfsm0xqr9067xl1n2kp0wgwi29jte1en1i0krx21yafr13cuu0960l1puc50xsjt03ez6';

interface LunarYear {
  start: number;
  /** 달 길이, 달 순서대로 (윤달이 있으면 그 달 바로 뒤에 윤달) */
  lens: number[];
  /** 윤달이 몇 월 뒤에 오는지 (없으면 0) */
  leap: number;
}

const yearCache = new Map<number, LunarYear | null>();
let dangi: Intl.DateTimeFormat | null | undefined;

function dangiFormat(): Intl.DateTimeFormat | null {
  if (dangi === undefined) {
    try {
      const f = new Intl.DateTimeFormat('en-US-u-ca-dangi', { timeZone: 'UTC', month: 'numeric', day: 'numeric' });
      dangi = f.resolvedOptions().calendar === 'dangi' ? f : null;
    } catch {
      dangi = null;
    }
  }
  return dangi;
}

function dangiMD(n: number): { m: string; d: number } {
  let m = '';
  let d = 0;
  for (const p of dangiFormat()!.formatToParts(new Date(n * DAY_MS))) {
    if (p.type === 'month') m = p.value;
    else if (p.type === 'day') d = +p.value;
  }
  return { m, d };
}

function lunarYear(y: number): LunarYear | null {
  const i = y - LUNAR_START;
  if (i >= 0 && (i + 1) * 5 <= LUNAR.length) {
    const v = parseInt(LUNAR.substr(i * 5, 5), 36);
    const bits = v % 8192;
    const leap = Math.floor(v / 8192) % 16;
    const off = Math.floor(v / 131072);
    const lens: number[] = [];
    for (let k = 0; k < (leap ? 13 : 12); k++) lens.push(bits & (1 << k) ? 30 : 29);
    return { start: dayNum(y, 1, 21) + off, lens, leap };
  }
  if (yearCache.has(y)) return yearCache.get(y)!;
  let info: LunarYear | null = null;
  if (dangiFormat() && y > 1000 && y < 3000) {
    let n = dayNum(y, 1, 15);
    while (!(dangiMD(n).m === '1' && dangiMD(n).d === 1)) n++;
    const start = n;
    const lens: number[] = [];
    let leap = 0;
    let cur = '1';
    let len = 0;
    for (;;) {
      const { m } = dangiMD(n);
      if (m !== cur) {
        lens.push(len);
        if (cur.endsWith('bis')) leap = parseInt(cur, 10);
        if (m === '1') break;
        cur = m;
        len = 0;
      }
      len++;
      n++;
    }
    info = { start, lens, leap };
  }
  yearCache.set(y, info);
  return info;
}

/** 그 음력 해에 윤달이 있으면 몇 월 뒤인지 (없으면 0, 모르면 null) */
export function leapMonthOf(y: number): number | null {
  const info = lunarYear(y);
  return info ? info.leap : null;
}

/** 음력 달 길이 (29 또는 30). 없는 달이면 null */
export function lunarMonthLength(y: number, m: number, leap = false): number | null {
  const info = lunarYear(y);
  if (!info || m < 1 || m > 12 || (leap && info.leap !== m)) return null;
  const idx = m - 1 + (info.leap && (m > info.leap || (leap && m === info.leap)) ? 1 : 0);
  return info.lens[idx];
}

/** 음력 → 양력 (dayNum). 없는 날이면 null */
export function lunarToSolar(y: number, m: number, d: number, leap = false): number | null {
  const info = lunarYear(y);
  const len = lunarMonthLength(y, m, leap);
  if (!info || len === null || d < 1 || d > len) return null;
  const idx = m - 1 + (info.leap && (m > info.leap || (leap && m === info.leap)) ? 1 : 0);
  let n = info.start;
  for (let k = 0; k < idx; k++) n += info.lens[k];
  return n + d - 1;
}

/** 양력(dayNum) → 음력 */
export function solarToLunar(n: number): { y: number; m: number; d: number; leap: boolean } | null {
  let y = ymd(n).y;
  let info = lunarYear(y);
  if (info && n < info.start) info = lunarYear(--y);
  if (!info) return null;
  let off = n - info.start;
  for (let k = 0; k < info.lens.length; k++) {
    if (off < info.lens[k]) {
      const leap = !!info.leap && k === info.leap;
      const m = info.leap && k >= info.leap ? k : k + 1;
      return { y, m, d: off + 1, leap };
    }
    off -= info.lens[k];
  }
  return null;
}

export type LunarKey = 'seollal' | 'buddha' | 'dano' | 'chilseok' | 'chuseok';
const LUNAR_MD: Record<LunarKey, [number, number]> = {
  seollal: [1, 1],
  buddha: [4, 8],
  dano: [5, 5],
  chilseok: [7, 7],
  chuseok: [8, 15],
};

export const LUNAR_MD_OF = (k: LunarKey): [number, number] => LUNAR_MD[k];

/** 음력 명절의 양력 날짜(dayNum) */
export function lunarHoliday(key: LunarKey, year: number): number | null {
  const [m, d] = LUNAR_MD[key];
  return lunarToSolar(year, m, d);
}

// ── 명절·기념일 ──────────────────────────────────────────

export interface HolidayDef {
  name: string;
  fixed?: [number, number];
  lunar?: LunarKey;
  offset?: number;
  /** "연휴"가 앞뒤 하루씩인 명절 */
  long?: boolean;
}

export const HOLIDAYS: Record<string, HolidayDef> = {
  newYear: { name: '신정', fixed: [1, 1] },
  seollal: { name: '설날', lunar: 'seollal', long: true },
  daeboreum: { name: '정월 대보름', lunar: 'seollal', offset: 14 },
  valentine: { name: '밸런타인데이', fixed: [2, 14] },
  samiljeol: { name: '삼일절', fixed: [3, 1] },
  white: { name: '화이트데이', fixed: [3, 14] },
  arbor: { name: '식목일', fixed: [4, 5] },
  labor: { name: '노동절', fixed: [5, 1] },
  children: { name: '어린이날', fixed: [5, 5] },
  parents: { name: '어버이날', fixed: [5, 8] },
  teachers: { name: '스승의 날', fixed: [5, 15] },
  buddha: { name: '부처님 오신 날', lunar: 'buddha' },
  dano: { name: '단오', lunar: 'dano' },
  memorial: { name: '현충일', fixed: [6, 6] },
  constitution: { name: '제헌절', fixed: [7, 17] },
  chilseok: { name: '칠석', lunar: 'chilseok' },
  liberation: { name: '광복절', fixed: [8, 15] },
  chuseok: { name: '추석', lunar: 'chuseok', long: true },
  armedForces: { name: '국군의 날', fixed: [10, 1] },
  foundation: { name: '개천절', fixed: [10, 3] },
  hangul: { name: '한글날', fixed: [10, 9] },
  halloween: { name: '핼러윈', fixed: [10, 31] },
  pepero: { name: '빼빼로데이', fixed: [11, 11] },
  christmasEve: { name: '크리스마스 이브', fixed: [12, 24] },
  christmas: { name: '크리스마스', fixed: [12, 25] },
};

export function holidayDay(key: string, year: number): number | null {
  const h = HOLIDAYS[key];
  if (!h) return null;
  if (h.fixed) return dayNum(year, h.fixed[0], h.fixed[1]);
  const n = lunarHoliday(h.lunar!, year);
  return n === null ? null : n + (h.offset || 0);
}
