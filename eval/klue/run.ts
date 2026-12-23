// KLUE 실사용 문장으로 평가 (데이터: eval/klue/fetch.sh로 받기)
//
// 1) KLUE-NER: 뉴스(wikitree)·영화 리뷰(nsmc) 문장에 사람이 붙인 날짜(DT)·시간(TI) 구간.
//    - 찾은 비율(재현율): 사람이 붙인 구간 중 eonje 결과와 한 글자라도 겹치는 비율
//    - 맞은 비율(정밀도): eonje 결과 중 사람이 붙인 구간과 겹치는 비율
//    - 구간 종류(아래 규칙, 결과를 보기 전에 정함): 기간 / 시기·연대 / 막연한 말 / 날짜·시각
// 2) KLUE-WoS: 예약 대화에서 사용자가 말한 시각·요일을 사람이 정규화한 값(18:30, 금요일)과 비교.
//
// 실행: npx tsx eval/klue/run.ts [dev|train] [--dump 파일]

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, type ParsedResult } from '../../src/index';

const DIR = process.env.KLUE_DIR ?? join(import.meta.dirname, '../../../data/klue');
const split = process.argv[2] === 'train' ? 'train' : 'dev';
const dumpAt = process.argv.indexOf('--dump');
const dump = dumpAt > 0 ? process.argv[dumpAt + 1] : null;
const ref = new Date('2026-12-22T10:00:00+09:00');
const meridiem = (process.env.MERIDIEM as 'auto' | '24h' | undefined) ?? 'auto';

// ── KLUE-NER ─────────────────────────────────────────────

interface Span {
  type: 'DT' | 'TI';
  s: number;
  e: number;
  text: string;
}
interface Sent {
  guid: string;
  source: 'wikitree' | 'nsmc';
  text: string;
  gold: Span[];
}

function loadNer(file: string): Sent[] {
  const out: Sent[] = [];
  let chars: string[] = [];
  let tags: string[] = [];
  let guid = '';
  const flush = () => {
    if (!guid) return;
    const text = chars.join('');
    const gold: Span[] = [];
    for (let i = 0; i < tags.length; i++) {
      const m = /^B-(DT|TI)$/.exec(tags[i]);
      if (!m) continue;
      let j = i + 1;
      while (j < tags.length && tags[j] === `I-${m[1]}`) j++;
      gold.push({ type: m[1] as 'DT' | 'TI', s: i, e: j, text: text.slice(i, j) });
    }
    out.push({ guid, source: guid.includes('nsmc') ? 'nsmc' : 'wikitree', text, gold });
  };
  for (const raw of readFileSync(file, 'utf8').split('\n')) {
    if (raw.startsWith('## klue-ner')) {
      flush();
      guid = raw.slice(3).split('\t')[0];
      chars = [];
      tags = [];
      continue;
    }
    if (raw.startsWith('##') || raw === '') continue;
    const k = raw.lastIndexOf('\t');
    chars.push(k >= 0 ? raw.slice(0, k) : raw);
    tags.push(k >= 0 ? raw.slice(k + 1) : 'O');
  }
  flush();
  return out;
}

// 구간 종류 (결과를 보기 전에 정한 규칙)
type Cat = 'period' | 'duration' | 'vague' | 'date' | 'time';
function category(span: Span): Cat {
  const t = span.text.replace(/\s+/g, ' ').trim();
  if (/년대|세기|시대|시절|연대|왕조|원년|초반|중반|후반|말기|초기|중기|상반기|하반기|분기/.test(t)) return 'period';
  if (/동안|간$|간\s|째|만에|만$|여\s*(?:년|개월|일)|가량|넘게|이상|이내|내내|종일|평생|일생|오래|오랜|한동안|잠시|잠깐|순간|당분간/.test(t)) return 'duration';
  if (/^(?:\d+|[한두세네다섯여섯일곱여덟아홉열]|몇|수|수십|십|여러)\s*(?:년|해|개월|달|주|주일|일|시간|분|초)$/.test(t)) return 'duration';
  if (
    !/\d/.test(t) &&
    /^(?:최근|요즘|요새|요즈음|근래|당시|그동안|그간|그때|그날|이날|당일|앞으로|지금|현재|이제|한때|과거|예전|옛날|향후|평소|이후|이전|곧|나중|조만간|언제|오늘날|최초|처음|마지막|연중|매년|매일|매주|매달|매월|해마다|날마다|그해|그 해|이번|지난번|어느 ?날|하루)/.test(t)
  )
    return 'vague';
  return span.type === 'TI' ? 'time' : 'date';
}

const overlap = (a: { s: number; e: number }, b: { s: number; e: number }) => a.s < b.e && b.s < a.e;
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '-');

function evalNer() {
  const sents = loadNer(join(DIR, `klue-ner-v1.1_${split}.tsv`));
  const byCat = new Map<string, { n: number; hit: number }>();
  const bySrc = new Map<string, { gold: number; goldHit: number; pred: number; predOk: number; inScope: number; inScopeHit: number }>();
  const misses: string[] = [];
  const fps: string[] = [];
  let t0 = performance.now();
  for (const s of sents) {
    let rs: ParsedResult[];
    try {
      rs = parse(s.text, { ref });
    } catch (err) {
      throw new Error(`${s.guid}: ${(err as Error).message}`);
    }
    const preds = rs.map((r) => ({ s: r.index, e: r.index + r.text.length, text: r.text }));
    const src = bySrc.get(s.source) ?? { gold: 0, goldHit: 0, pred: 0, predOk: 0, inScope: 0, inScopeHit: 0 };
    for (const g of s.gold) {
      const cat = category(g);
      const hit = preds.some((p) => overlap(p, g));
      const c = byCat.get(`${s.source}/${cat}`) ?? { n: 0, hit: 0 };
      c.n++;
      if (hit) c.hit++;
      byCat.set(`${s.source}/${cat}`, c);
      src.gold++;
      if (hit) src.goldHit++;
      if (cat === 'date' || cat === 'time') {
        src.inScope++;
        if (hit) src.inScopeHit++;
        else misses.push(`${s.source}\t${cat}\t${g.text}\t${s.text}`);
      }
    }
    for (const p of preds) {
      src.pred++;
      if (s.gold.some((g) => overlap(p, g))) src.predOk++;
      else fps.push(`${s.source}\t${p.text}\t${s.text}`);
    }
    bySrc.set(s.source, src);
  }
  const ms = performance.now() - t0;
  console.log(`\n## KLUE-NER ${split}: 문장 ${sents.length}개 (${ms.toFixed(0)}ms)`);
  console.log('| 출처 | 사람이 붙인 구간 | 찾음(전체) | 날짜·시각만 | 찾음(날짜·시각) | eonje 결과 | 사람 구간과 겹침(정밀도) |');
  console.log('| --- | --- | --- | --- | --- | --- | --- |');
  for (const [k, v] of bySrc)
    console.log(`| ${k} | ${v.gold} | ${pct(v.goldHit, v.gold)} | ${v.inScope} | ${pct(v.inScopeHit, v.inScope)} | ${v.pred} | ${pct(v.predOk, v.pred)} |`);
  console.log('\n| 출처/종류 | 구간 수 | 찾음 |');
  console.log('| --- | --- | --- |');
  for (const [k, v] of [...byCat].sort()) console.log(`| ${k} | ${v.n} | ${pct(v.hit, v.n)} |`);
  return { misses, fps };
}

// ── KLUE-WoS ─────────────────────────────────────────────

const TIME_SLOTS = ['식당-예약 시간', '택시-출발 시간', '택시-도착 시간', '지하철-출발 시간'];
const DAY_SLOTS = ['식당-예약 요일', '숙소-예약 요일'];
const WD = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const TIME_WORD = /\d|[한두세네섯곱덟홉열]\s*시|정오|자정/;
const DAY_WORD = /[월화수목금토일]\s*요일|[월화수목금토일]욜/;

function evalWos() {
  const dialogs = JSON.parse(readFileSync(join(DIR, `wos-v1.1_${split}.json`), 'utf8')) as Array<{
    guid: string;
    dialogue: Array<{ role: string; text: string; state?: string[] }>;
  }>;
  const time = { n: 0, exact: 0, alt: 0, none: 0 };
  const day = { n: 0, ok: 0, none: 0 };
  const misses: string[] = [];
  for (const d of dialogs) {
    let prev = new Set<string>();
    for (const turn of d.dialogue) {
      if (turn.role !== 'user' || !turn.state) continue;
      const now = new Set(turn.state);
      const added = [...now].filter((x) => !prev.has(x));
      prev = now;
      const rs = parse(turn.text, { ref, meridiem });
      for (const sv of added) {
        const k = sv.lastIndexOf('-');
        const slot = sv.slice(0, k);
        const val = sv.slice(k + 1);
        if (TIME_SLOTS.includes(slot) && /^\d\d:\d\d$/.test(val) && TIME_WORD.test(turn.text)) {
          time.n++;
          const hm = (dt: Date) => new Date(dt.getTime() + 9 * 3600e3).toISOString().slice(11, 16);
          const timed = rs.filter((r) => r.start.isCertain('hour'));
          const cands = timed.flatMap((r) => [r.start.date(), ...(r.end && r.end.isCertain('hour') ? [r.end.date()] : [])]);
          const alts = timed.flatMap((r) => r.ambiguities.flatMap((a) => a.alternatives));
          if (!timed.length) time.none++;
          if (cands.some((x) => hm(x) === val)) time.exact++;
          else if (alts.some((x) => hm(x) === val)) {
            time.alt++;
            misses.push(`시각(다른 해석에 있음)\t${val}\t${timed.map((r) => r.text + '→' + hm(r.start.date())).join(', ')}\t${turn.text}`);
          } else misses.push(`시각\t${val}\t${timed.map((r) => r.text + '→' + hm(r.start.date())).join(', ') || '-'}\t${turn.text}`);
        }
        if (DAY_SLOTS.includes(slot) && WD.includes(val) && DAY_WORD.test(turn.text)) {
          day.n++;
          const wds = rs.map((r) => r.start.get('weekday'));
          if (!rs.length) day.none++;
          if (wds.includes(WD.indexOf(val))) day.ok++;
          else misses.push(`요일\t${val}\t${rs.map((r) => r.text).join(', ') || '-'}\t${turn.text}`);
        }
      }
    }
  }
  console.log(`\n## KLUE-WoS ${split}: 대화 ${dialogs.length}개`);
  console.log('| 항목 | 경우 | 정확히 맞음 | 다른 해석까지 보면 | 못 찾음 |');
  console.log('| --- | --- | --- | --- | --- |');
  console.log(`| 예약·출발·도착 시각 | ${time.n} | ${pct(time.exact, time.n)} | ${pct(time.exact + time.alt, time.n)} | ${pct(time.none, time.n)} |`);
  console.log(`| 예약 요일 | ${day.n} | ${pct(day.ok, day.n)} | - | ${pct(day.none, day.n)} |`);
  return misses;
}

const ner = evalNer();
const wos = evalWos();
if (dump) {
  writeFileSync(dump + '.ner-miss.tsv', ner.misses.join('\n'));
  writeFileSync(dump + '.ner-fp.tsv', ner.fps.join('\n'));
  writeFileSync(dump + '.wos-miss.tsv', wos.join('\n'));
  console.log(`\n자세한 목록: ${dump}.*`);
}
