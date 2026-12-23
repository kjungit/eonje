// 시간대 변환. 서버 시간대(TZ)와 무관하게 "그 시간대의 벽시계 시각"으로 계산한다.

/** IANA 이름(예: 'Asia/Seoul') 또는 UTC 기준 분 단위 고정 오프셋(예: 540) */
export type TimeZone = string | number;

export interface Wall {
  y: number;
  m: number;
  d: number;
  h: number;
  mi: number;
  s: number;
  ms: number;
}

// 서머타임이 없는 시간대는 Intl 없이 바로 계산 (한국은 1988년 이후 서머타임 없음)
const FIXED: Record<string, number> = { 'Asia/Seoul': 540, UTC: 0, 'Etc/UTC': 0, GMT: 0, 'Etc/GMT': 0 };
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(tz, f);
  }
  return f;
}

/** 잘못된 시간대면 RangeError */
export function checkTimeZone(tz: TimeZone): void {
  if (typeof tz === 'number') {
    if (!Number.isFinite(tz) || Math.abs(tz) > 18 * 60) throw new RangeError(`잘못된 시간대 오프셋: ${tz}`);
    return;
  }
  if (FIXED[tz] === undefined) formatter(tz);
}

/** 시각 t(ms)에서 그 시간대의 UTC 오프셋(분) */
export function offsetAt(tz: TimeZone, t: number): number {
  if (typeof tz === 'number') return tz;
  const fixed = FIXED[tz];
  if (fixed !== undefined) return fixed;
  const v: Record<string, number> = {};
  for (const p of formatter(tz).formatToParts(new Date(t))) {
    if (p.type !== 'literal') v[p.type] = parseInt(p.value, 10);
  }
  const asUTC = Date.UTC(v.year, v.month - 1, v.day, v.hour === 24 ? 0 : v.hour, v.minute, v.second);
  return Math.round((asUTC - Math.floor(t / 1000) * 1000) / 60000);
}

export function toWall(t: number, tz: TimeZone): Wall {
  const d = new Date(t + offsetAt(tz, t) * 60000);
  return {
    y: d.getUTCFullYear(),
    m: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    h: d.getUTCHours(),
    mi: d.getUTCMinutes(),
    s: d.getUTCSeconds(),
    ms: d.getUTCMilliseconds(),
  };
}

function wallUTC(w: Wall): number {
  const dt = new Date(0);
  dt.setUTCFullYear(w.y, w.m - 1, w.d);
  dt.setUTCHours(w.h, w.mi, w.s, w.ms);
  return dt.getTime();
}

/** 그 시간대의 벽시계 시각 → 실제 시각(ms). 서머타임으로 없는 시각이면 바뀐 뒤 시각. */
export function fromWall(w: Wall, tz: TimeZone): number {
  const utc = wallUTC(w);
  if (typeof tz === 'number') return utc - tz * 60000;
  const fixed = FIXED[tz];
  if (fixed !== undefined) return utc - fixed * 60000;
  const o1 = offsetAt(tz, utc);
  const t1 = utc - o1 * 60000;
  const o2 = offsetAt(tz, t1);
  if (o1 === o2) return t1;
  const t2 = utc - o2 * 60000;
  if (offsetAt(tz, t2) === o2) return t2;
  return Math.max(t1, t2);
}
