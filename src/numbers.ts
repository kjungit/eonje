// 한국어 수: 한자어(일·이·삼…, 이십오, 이천이십육)와 고유어(한·두·세…, 열두).

const SINO_DIGIT: Record<string, number> = { 영: 0, 공: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 };
const SINO_UNIT: Record<string, number> = { 십: 10, 백: 100, 천: 1000 };

/** 한자어 수 "이십오" → 25. 형식이 틀리면 null */
export function parseSino(s: string): number | null {
  let total = 0;
  let cur = -1;
  let lastUnit = Infinity;
  for (const ch of s) {
    if (ch in SINO_DIGIT) {
      if (cur >= 0) return null;
      cur = SINO_DIGIT[ch];
    } else if (ch in SINO_UNIT) {
      const u = SINO_UNIT[ch];
      if (u >= lastUnit || cur === 0) return null;
      total += (cur < 0 ? 1 : cur) * u;
      lastUnit = u;
      cur = -1;
    } else return null;
  }
  if (cur < 0 && lastUnit === Infinity) return null;
  return total + (cur < 0 ? 0 : cur);
}

export const NATIVE: Record<string, number> = {
  한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 석: 3, 네: 4, 넷: 4, 넉: 4,
  다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열한: 11, 열하나: 11, 열두: 12, 열둘: 12, 스무: 20, 스물: 20,
};

export const NATIVE_RE = '열한|열두|열하나|열둘|열|한|하나|두|둘|세|셋|석|네|넷|넉|다섯|여섯|일곱|여덟|아홉|스무|스물';
export const SINO_RE = '[영공일이삼사오육륙칠팔구십백천]+';

export type NumKind = 'digit' | 'native' | 'sino' | 'half';

export function readNumber(s: string): { v: number; kind: NumKind } | null {
  if (/^\d+(\.\d+)?$/.test(s)) return { v: parseFloat(s), kind: 'digit' };
  if (s === '반') return { v: 0.5, kind: 'half' };
  if (s in NATIVE) return { v: NATIVE[s], kind: 'native' };
  const v = parseSino(s);
  return v === null ? null : { v, kind: 'sino' };
}
