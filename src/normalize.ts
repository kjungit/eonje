// 입력 정리: 조합형 자모(macOS NFD 등)를 완성형으로, 전각 숫자·기호를 반각으로.
// 결과 위치를 원문 위치로 되돌릴 수 있게 위치 표를 함께 만든다.

const NEEDS = /[\u1100-\u11ff\u3000\uff01-\uff5e]/;

export interface Normalized {
  text: string;
  /** map[i] = 정리된 글자 i가 시작하는 원문 위치. map[text.length] = 원문 길이 */
  map: number[] | null;
}

export function normalizeText(src: string): Normalized {
  if (!NEEDS.test(src)) return { text: src, map: null };
  let out = '';
  const map: number[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src.charCodeAt(i);
    // 초성 + 중성 (+ 종성)
    if (c >= 0x1100 && c <= 0x1112 && i + 1 < src.length) {
      const v = src.charCodeAt(i + 1);
      if (v >= 0x1161 && v <= 0x1175) {
        let code = 0xac00 + ((c - 0x1100) * 21 + (v - 0x1161)) * 28;
        let len = 2;
        const t = i + 2 < src.length ? src.charCodeAt(i + 2) : 0;
        if (t >= 0x11a8 && t <= 0x11c2) {
          code += t - 0x11a7;
          len = 3;
        }
        map.push(i);
        out += String.fromCharCode(code);
        i += len;
        continue;
      }
    }
    // 완성형(받침 없음) + 종성
    if (c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 === 0 && i + 1 < src.length) {
      const t = src.charCodeAt(i + 1);
      if (t >= 0x11a8 && t <= 0x11c2) {
        map.push(i);
        out += String.fromCharCode(c + (t - 0x11a7));
        i += 2;
        continue;
      }
    }
    map.push(i);
    if (c >= 0xff01 && c <= 0xff5e) out += String.fromCharCode(c - 0xfee0);
    else if (c === 0x3000) out += ' ';
    else out += src[i];
    i++;
  }
  map.push(src.length);
  return { text: out, map };
}
