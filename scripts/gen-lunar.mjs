// 2000~2061 음력 해마다 [설날 양력 위치, 달 길이(29/30), 윤달]을 Intl 한국 음력(dangi)으로 계산해 표로 만든다.
// 한 해 = 5자리 36진수: bits = (설날이 1월 21일부터 며칠째: 5비트) | (윤달 번호 0~12: 4비트) | (달 길이 13비트, 1=30일)
const f = new Intl.DateTimeFormat('en-US-u-ca-dangi', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });
if (f.resolvedOptions().calendar !== 'dangi') throw new Error('dangi 달력 없음');
const DAY = 86400000;
const parts = (t) => Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
let out = '';
for (let y = 2000; y <= 2061; y++) {
  // 설날 찾기
  let t = Date.UTC(y, 0, 21);
  while (!(parts(t).month === '1' && parts(t).day === '1')) t += DAY;
  const offset = (t - Date.UTC(y, 0, 21)) / DAY;
  const lens = [];
  let leap = 0;
  let cur = null;
  let len = 0;
  for (;;) {
    const p = parts(t);
    const key = p.month;
    if (cur === null) cur = key;
    if (key !== cur) {
      lens.push(len);
      if (cur.endsWith('bis')) leap = parseInt(cur, 10);
      if (key === '1') break;
      cur = key;
      len = 0;
    }
    len++;
    t += DAY;
  }
  if (lens.some((l) => l !== 29 && l !== 30)) throw new Error('이상한 달 길이 ' + y);
  if (lens.length !== (leap ? 13 : 12)) throw new Error('달 수 ' + y);
  let bits = 0;
  lens.forEach((l, i) => { if (l === 30) bits |= 1 << i; });
  const v = offset * 2 ** 17 + leap * 2 ** 13 + bits;
  out += v.toString(36).padStart(5, '0');
}
console.log(out);
