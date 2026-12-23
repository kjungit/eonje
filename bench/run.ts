import { parse } from '../src/index';
import { CORPUS } from '../test/corpus';

const ref = new Date('2026-12-22T10:00:00+09:00');
const short = Object.values(CORPUS).flat().map(([t]) => t);
for (let i = 0; i < 200; i++) for (const t of short) parse(t, ref); // 예열

let n = 0;
let t0 = performance.now();
while (performance.now() - t0 < 1500) {
  for (const t of short) parse(t, ref);
  n += short.length;
}
const per = (performance.now() - t0) / n;
console.log(`짧은 표현 ${short.length}종 반복: 한 번에 평균 ${(per * 1000).toFixed(1)}µs (초당 약 ${Math.round(1000 / per).toLocaleString()}번)`);

for (const tz of ['Asia/Seoul', 'America/New_York']) {
  t0 = performance.now();
  let k = 0;
  while (performance.now() - t0 < 500) {
    parse('다음 주 화요일 오후 3시', { ref, timezone: tz });
    k++;
  }
  console.log(`시간대 ${tz}: 한 번에 ${(((performance.now() - t0) / k) * 1000).toFixed(1)}µs`);
}

const unit = '내일 오후 3시에 강남역에서 보고, 다음 주 금요일까지 보고서를 내야 해요. 그리고 오늘은 그냥 쉬어요. ';
for (const reps of [10, 100, 1000]) {
  const text = unit.repeat(reps);
  t0 = performance.now();
  const rs = parse(text, ref);
  console.log(`긴 글 ${text.length.toLocaleString()}자: ${(performance.now() - t0).toFixed(1)}ms, 결과 ${rs.length}개`);
}
const noise = '가나다라마바사아자차카타파하 '.repeat(5000);
t0 = performance.now();
parse(noise, ref);
console.log(`날짜 없는 글 ${noise.length.toLocaleString()}자: ${(performance.now() - t0).toFixed(1)}ms`);
