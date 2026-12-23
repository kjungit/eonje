import { parse, describe, occurrences } from '../src/index';
const ref = new Date('2026-12-22T10:00:00+09:00');
const cases = process.argv.slice(2);
for (const t of cases) {
  const rs = parse(t, ref);
  if (!rs.length) { console.log(`${t} → (없음)`); continue; }
  for (const r of rs) console.log(`${t} → [${r.text}] ${describe(r)}${r.role ? ' role=' + r.role : ''}${r.ambiguities.length ? ' amb=' + r.ambiguities.map(a => a.kind).join(',') : ''} ${r.tags.join(',')}${r.recurrence ? `\n    ↻ ${r.recurrence.text} | ${r.recurrence.rrule} | ${occurrences(r, { limit: 4 }).map((d) => d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })).join(' / ')}` : ''}`);
}
