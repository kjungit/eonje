import type { ParsedComponents, ParsedResult } from '../src/index';

const p2 = (n: number | undefined) => String(n ?? 0).padStart(2, '0');

export function fmtC(c: ParsedComponents): string {
  const d = `${c.get('year')}-${p2(c.get('month'))}-${p2(c.get('day'))}`;
  return c.isCertain('hour') ? `${d} ${p2(c.get('hour'))}:${p2(c.get('minute'))}` : d;
}

export function fmt(r: ParsedResult): string {
  const s = fmtC(r.start);
  if (!r.end) return s;
  const e = fmtC(r.end);
  if (r.start.isCertain('hour') && r.end.isCertain('hour') && s.slice(0, 10) === e.slice(0, 10)) return `${s} ~ ${e.slice(11)}`;
  return `${s} ~ ${e}`;
}
