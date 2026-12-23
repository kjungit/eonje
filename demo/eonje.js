var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// src/normalize.ts
var NEEDS = /[\u1100-\u11ff\u3000\uff01-\uff5e]/;
function normalizeText(src) {
  if (!NEEDS.test(src)) return { text: src, map: null };
  let out = "";
  const map = [];
  let i = 0;
  while (i < src.length) {
    const c = src.charCodeAt(i);
    if (c >= 4352 && c <= 4370 && i + 1 < src.length) {
      const v = src.charCodeAt(i + 1);
      if (v >= 4449 && v <= 4469) {
        let code = 44032 + ((c - 4352) * 21 + (v - 4449)) * 28;
        let len = 2;
        const t = i + 2 < src.length ? src.charCodeAt(i + 2) : 0;
        if (t >= 4520 && t <= 4546) {
          code += t - 4519;
          len = 3;
        }
        map.push(i);
        out += String.fromCharCode(code);
        i += len;
        continue;
      }
    }
    if (c >= 44032 && c <= 55203 && (c - 44032) % 28 === 0 && i + 1 < src.length) {
      const t = src.charCodeAt(i + 1);
      if (t >= 4520 && t <= 4546) {
        map.push(i);
        out += String.fromCharCode(c + (t - 4519));
        i += 2;
        continue;
      }
    }
    map.push(i);
    if (c >= 65281 && c <= 65374) out += String.fromCharCode(c - 65248);
    else if (c === 12288) out += " ";
    else out += src[i];
    i++;
  }
  map.push(src.length);
  return { text: out, map };
}

// src/numbers.ts
var SINO_DIGIT = { 영: 0, 공: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 };
var SINO_UNIT = { 십: 10, 백: 100, 천: 1e3 };
function parseSino(s) {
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
var NATIVE = {
  한: 1,
  하나: 1,
  두: 2,
  둘: 2,
  세: 3,
  셋: 3,
  석: 3,
  네: 4,
  넷: 4,
  넉: 4,
  다섯: 5,
  여섯: 6,
  일곱: 7,
  여덟: 8,
  아홉: 9,
  열: 10,
  열한: 11,
  열하나: 11,
  열두: 12,
  열둘: 12,
  스무: 20,
  스물: 20
};
var NATIVE_RE = "열한|열두|열하나|열둘|열|한|하나|두|둘|세|셋|석|네|넷|넉|다섯|여섯|일곱|여덟|아홉|스무|스물";
function readNumber(s) {
  if (/^\d+(\.\d+)?$/.test(s)) return { v: parseFloat(s), kind: "digit" };
  if (s === "반") return { v: 0.5, kind: "half" };
  if (s in NATIVE) return { v: NATIVE[s], kind: "native" };
  const v = parseSino(s);
  return v === null ? null : { v, kind: "sino" };
}

// src/calendar.ts
var DAY_MS = 864e5;
function dayNum(y, m, d) {
  const dt = /* @__PURE__ */ new Date(0);
  dt.setUTCFullYear(y, m - 1, d);
  return Math.round(dt.getTime() / DAY_MS);
}
function ymd(n) {
  const dt = new Date(n * DAY_MS);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}
function weekday(n) {
  return ((n + 4) % 7 + 7) % 7;
}
function daysInMonth(y, m) {
  return ymd(dayNum(y, m + 1, 1) - 1).d;
}
function addMonths(y, m, d, k) {
  const idx = y * 12 + (m - 1) + k;
  const yy = Math.floor(idx / 12);
  const mm = idx - yy * 12 + 1;
  return { y: yy, m: mm, d: Math.min(d, daysInMonth(yy, mm)) };
}
var LUNAR_START = 2e3;
var LUNAR = "166c3098vb1pu0b0uyjf039zu1he960nuqd26q3o1btjd0f2j71vhcl10jsd067a51k8tp0tsiy29i361en510kpc92145m1674l0c20d1pu1i0uylx03a221k82a0nlwl23xk51bu4q0hswm1som310jtm067dh1n23t0u5hu29idu1emn90kua31yaff13ctn09c2j1pu250uyqx03b6a1k9ea0qo8523x9h1907h0f1d91vfsm0xqr9067xl1n2kp0wgwi29jte1en1i0krx21yafr13cuu0960l1puc50xsjt03ez6";
var yearCache = /* @__PURE__ */ new Map();
var dangi;
function dangiFormat() {
  if (dangi === void 0) {
    try {
      const f = new Intl.DateTimeFormat("en-US-u-ca-dangi", { timeZone: "UTC", month: "numeric", day: "numeric" });
      dangi = f.resolvedOptions().calendar === "dangi" ? f : null;
    } catch {
      dangi = null;
    }
  }
  return dangi;
}
function dangiMD(n) {
  let m = "";
  let d = 0;
  for (const p of dangiFormat().formatToParts(new Date(n * DAY_MS))) {
    if (p.type === "month") m = p.value;
    else if (p.type === "day") d = +p.value;
  }
  return { m, d };
}
function lunarYear(y) {
  const i = y - LUNAR_START;
  if (i >= 0 && (i + 1) * 5 <= LUNAR.length) {
    const v = parseInt(LUNAR.substr(i * 5, 5), 36);
    const bits = v % 8192;
    const leap = Math.floor(v / 8192) % 16;
    const off = Math.floor(v / 131072);
    const lens = [];
    for (let k = 0; k < (leap ? 13 : 12); k++) lens.push(bits & 1 << k ? 30 : 29);
    return { start: dayNum(y, 1, 21) + off, lens, leap };
  }
  if (yearCache.has(y)) return yearCache.get(y);
  let info = null;
  if (dangiFormat() && y > 1e3 && y < 3e3) {
    let n = dayNum(y, 1, 15);
    while (!(dangiMD(n).m === "1" && dangiMD(n).d === 1)) n++;
    const start = n;
    const lens = [];
    let leap = 0;
    let cur = "1";
    let len = 0;
    for (; ; ) {
      const { m } = dangiMD(n);
      if (m !== cur) {
        lens.push(len);
        if (cur.endsWith("bis")) leap = parseInt(cur, 10);
        if (m === "1") break;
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
function lunarMonthLength(y, m, leap = false) {
  const info = lunarYear(y);
  if (!info || m < 1 || m > 12 || leap && info.leap !== m) return null;
  const idx = m - 1 + (info.leap && (m > info.leap || leap && m === info.leap) ? 1 : 0);
  return info.lens[idx];
}
function lunarToSolar(y, m, d, leap = false) {
  const info = lunarYear(y);
  const len = lunarMonthLength(y, m, leap);
  if (!info || len === null || d < 1 || d > len) return null;
  const idx = m - 1 + (info.leap && (m > info.leap || leap && m === info.leap) ? 1 : 0);
  let n = info.start;
  for (let k = 0; k < idx; k++) n += info.lens[k];
  return n + d - 1;
}
function solarToLunar(n) {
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
var LUNAR_MD = {
  seollal: [1, 1],
  buddha: [4, 8],
  dano: [5, 5],
  chilseok: [7, 7],
  chuseok: [8, 15]
};
var LUNAR_MD_OF = (k) => LUNAR_MD[k];
function lunarHoliday(key, year) {
  const [m, d] = LUNAR_MD[key];
  return lunarToSolar(year, m, d);
}
var HOLIDAYS = {
  newYear: { name: "신정", fixed: [1, 1] },
  seollal: { name: "설날", lunar: "seollal", long: true },
  daeboreum: { name: "정월 대보름", lunar: "seollal", offset: 14 },
  valentine: { name: "밸런타인데이", fixed: [2, 14] },
  samiljeol: { name: "삼일절", fixed: [3, 1] },
  white: { name: "화이트데이", fixed: [3, 14] },
  arbor: { name: "식목일", fixed: [4, 5] },
  labor: { name: "노동절", fixed: [5, 1] },
  children: { name: "어린이날", fixed: [5, 5] },
  parents: { name: "어버이날", fixed: [5, 8] },
  teachers: { name: "스승의 날", fixed: [5, 15] },
  buddha: { name: "부처님 오신 날", lunar: "buddha" },
  dano: { name: "단오", lunar: "dano" },
  memorial: { name: "현충일", fixed: [6, 6] },
  constitution: { name: "제헌절", fixed: [7, 17] },
  chilseok: { name: "칠석", lunar: "chilseok" },
  liberation: { name: "광복절", fixed: [8, 15] },
  chuseok: { name: "추석", lunar: "chuseok", long: true },
  armedForces: { name: "국군의 날", fixed: [10, 1] },
  foundation: { name: "개천절", fixed: [10, 3] },
  hangul: { name: "한글날", fixed: [10, 9] },
  halloween: { name: "핼러윈", fixed: [10, 31] },
  pepero: { name: "빼빼로데이", fixed: [11, 11] },
  christmasEve: { name: "크리스마스 이브", fixed: [12, 24] },
  christmas: { name: "크리스마스", fixed: [12, 25] }
};
function holidayDay(key, year) {
  const h = HOLIDAYS[key];
  if (!h) return null;
  if (h.fixed) return dayNum(year, h.fixed[0], h.fixed[1]);
  const n = lunarHoliday(h.lunar, year);
  return n === null ? null : n + (h.offset || 0);
}

// src/tokens.ts
var re = (src, flags = "") => new RegExp(src, "y" + flags);
function run(r, s, i) {
  r.lastIndex = i;
  return r.exec(s);
}
function isHangul(ch) {
  if (!ch) return false;
  const c = ch.charCodeAt(0);
  return c >= 44032 && c <= 55203;
}
var WORD = /[가-힣A-Za-z0-9]/;
var PARTICLE = re(
  "(?:에서|에는|에도|에|엔|까지|까진|부터|보다|밖에|쯤|즈음|즘|경|께|무렵|정각|정도|이후|이전|이내|전|후|뒤|이|으로|로|은|는|도|의|가|을|를|만|나|랑|와|과|하고|넘|안|내|중|요|야|인데|인가|인지|인게|인걸|인거|인줄|인듯|인(?=\\s*(?:\\d|지난|오는|이번|다음|올해|지난해|오늘|내일|어제))|입니|입죠|예요|예정|였|마다|라도|처럼|라|란|씩|따라|꺼|껀|으루|루|고(?![가-힣])|구요|면(?![가-힣])|이면|라서|니까|라고|다(?=[\\s.,!?]|$))"
);
function okAfterSimple(s, e) {
  return e >= s.length || !isHangul(s[e]) || run(PARTICLE, s, e) !== null;
}
var WD = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 };
var TIMEISH = "(?:오전|오후|아침|점심|저녁|밤|새벽|낮|정오|자정|\\d|한\\s*시|두\\s*시|세\\s*시|네\\s*시|다섯|여섯|일곱|여덟|아홉|열\\s*시|열한|열두)";
var REL_DAY = [
  ["내일\\s*모레", 2],
  ["낼\\s*모레", 2],
  ["내일\\s*모래", 2, "typo"],
  ["낼\\s*모래", 2, "typo"],
  ["그글피", 4],
  ["그끄저께", -3],
  ["그끄제", -3],
  ["엊그저께", -2],
  ["엊그제", -2],
  ["그저께", -2],
  ["그제(?!야|서야)", -2],
  ["어저께", -1],
  ["어제(?!오늘)", -1],
  ["오늘", 0],
  ["금일", 0],
  ["내일", 1],
  ["명일", 1],
  ["낼", 1, "cond"],
  ["모레", 2],
  ["모래", 2, "typo"],
  ["글피", 3],
  ["이따가", 0, "later"],
  ["이따", 0, "later"]
];
var REL_DAY_RE = REL_DAY.map(([src, v, flag]) => {
  let look = "";
  if (flag === "typo") look = `(?=\\s*(?:${TIMEISH}|까지|부터|쯤))`;
  if (flag === "cond") look = `(?=\\s*(?:${TIMEISH}|까지|부터|쯤|봐|보자|봬|뵈|만나|만날|은|도|이나|이면))`;
  return { r: re(`(?:${src})${look}`), v, flag };
});
var mRelDay = (s, i) => {
  let best = null;
  for (const { r, v, flag } of REL_DAY_RE) {
    const m = run(r, s, i);
    if (m && (!best || i + m[0].length > best.e)) {
      const a = { t: "relDay", v, s: i, e: i + m[0].length };
      if (flag === "typo") a.typo = m[0];
      if (flag === "later") a.later = true;
      best = { e: a.e, atoms: [a] };
    }
  }
  return best;
};
var rYear4 = re("(\\d{4})\\s*(?:학)?년(?:도|생(?:인|이)?)?");
var rYearBare = re(
  `((?:19|20)\\d\\d)(?![\\d.,:/\\-])(?=$|[\\s)\\]'"’”!?…~]|에|부터|까지|의|년|도(?![가-힣]))(?!\\s*(?:명|원|개|대|건|곳|점|위|등|달러|만|억|천|kg|km|m|%|번|회|호|층|가구|세대|마리|권|편|장|병|잔|그릇|시간|분|초|일|월|년|정도|가량|여|넘게|이상|이하|미만|초과|배|평|톤|리터|미터|원어치|년도)(?=[이가은는을를의도만에과와씩]|[^가-힣]|$))(?!\\s*(?:대\\s*\\d|:\\s*\\d))`
);
var rYear2do = re("(\\d{2})\\s*(?:학)?년도");
var rYear2 = re("(\\d{2})\\s*년(?:생)?(?=\\s*(?:\\d{1,2}\\s*월|봄|여름|가을|겨울|초|말|생))|(\\d{2})\\s*년생");
var rYearSino = re("([일이삼사오육칠팔구십백천]{3,8})\\s*년(?:도)?");
var rYearRel = re("(올해|금년|내년|명년|내후년|재재작년|재작년|작년|지난\\s*해)");
var rYearOl = re("올(?=\\s*(?:\\d{1,2}\\s*월|추석|설|크리스마스|성탄절|연말|연초|봄|여름|가을|겨울))");
var YEAR_REL = { 올해: 0, 금년: 0, 내년: 1, 명년: 1, 내후년: 2, 작년: -1, 재작년: -2, 재재작년: -3 };
var mYear = (s, i) => {
  var _a;
  let m = run(rYear4, s, i);
  if (m) {
    const v = +m[1];
    if (v >= 1e3 && v <= 2999) return { e: i + m[0].length, atoms: [{ t: "year", v, rel: false, s: i, e: i + m[0].length }] };
    return null;
  }
  m = run(rYear2, s, i) || run(rYear2do, s, i);
  if (m) {
    const yy = +((_a = m[1]) != null ? _a : m[2]);
    const cy = refYear % 100;
    const base = refYear - cy;
    const v = yy <= cy + 10 ? base + yy : base - 100 + yy;
    return { e: i + m[0].length, atoms: [{ t: "year", v, rel: false, s: i, e: i + m[0].length }] };
  }
  m = run(rYearSino, s, i);
  if (m) {
    const v = parseSino(m[1]);
    if (v !== null && v >= 1900 && v <= 2199) return { e: i + m[0].length, atoms: [{ t: "year", v, rel: false, s: i, e: i + m[0].length }] };
  }
  m = run(rYearBare, s, i);
  if (m && (i === 0 || !/[\d.\-/:]/.test(s[i - 1]))) {
    const v = +m[1];
    return { e: i + 4, atoms: [{ t: "year", v, rel: false, s: i, e: i + 4 }] };
  }
  m = run(rYearRel, s, i);
  if (m) {
    const key = m[1].replace(/\s+/g, "");
    const v = key === "지난해" ? -1 : YEAR_REL[key];
    return { e: i + m[0].length, atoms: [{ t: "year", v, rel: true, s: i, e: i + m[0].length }] };
  }
  m = run(rYearOl, s, i);
  if (m) return { e: i + 1, atoms: [{ t: "year", v: 0, rel: true, s: i, e: i + 1 }] };
  return null;
};
var rMonth = re("(윤\\s*)?(\\d{1,2})\\s*월(?:달)?(?!\\s*(?:요일|욜))");
var SINO_MONTH = {
  일: 1,
  이: 2,
  삼: 3,
  사: 4,
  오: 5,
  유: 6,
  육: 6,
  칠: 7,
  팔: 8,
  구: 9,
  시: 10,
  십: 10,
  십일: 11,
  십이: 12
};
var rMonthSino = re(
  "(윤\\s*)?(십일|십이|일|이|삼|사|오|유|육|칠|팔|구|시|십)\\s*월(?:달)?(?!\\s*(?:요일|욜))(?=\\s*(?:\\d|[일이삼사오육칠팔구십]{1,4}\\s*일|초|중순|하순|말|첫|둘째|셋째|넷째|마지막|보름|초하루|그믐)|(?:에|부터|까지|쯤|엔|은|는|도|이나|달)|\\s*$|[^가-힣\\s])"
);
var mMonth = (s, i) => {
  let m = run(rMonth, s, i);
  if (m) {
    const v = +m[2];
    if (v < 1 || v > 12) return null;
    const a = { t: "month", v, s: i, e: i + m[0].length };
    if (m[1]) a.leap = true;
    return { e: a.e, atoms: [a] };
  }
  m = run(rMonthSino, s, i);
  if (m) {
    const a = { t: "month", v: SINO_MONTH[m[2]], s: i, e: i + m[0].length };
    if (m[1]) a.leap = true;
    return { e: a.e, atoms: [a] };
  }
  return null;
};
var rRelMonth = re("(이번|요번|이|다음|담|다다음|다담|지난|저번|지지난|저저번)\\s*달(?![력빛])|(이달|금월|당월|익월|전월|내달|차월)");
var REL_MONTH = {
  이번: 0,
  요번: 0,
  이: 0,
  다음: 1,
  담: 1,
  다다음: 2,
  다담: 2,
  지난: -1,
  저번: -1,
  지지난: -2,
  저저번: -2,
  전: -1,
  이달: 0,
  금월: 0,
  당월: 0,
  익월: 1,
  전월: -1,
  내달: 1,
  차월: 1
};
var mRelMonth = (s, i) => {
  const m = run(rRelMonth, s, i);
  if (!m) return null;
  return { e: i + m[0].length, atoms: [{ t: "relMonth", v: REL_MONTH[m[1] || m[2]], s: i, e: i + m[0].length }] };
};
var DAY_NOT = "(?!\\s*(?:요일|간(?![가-힣])|째|동안|치(?![가-힣])|씩|만에|만이|때(?![가-힣])|정도\\s*(?:걸|소요)|이내|안에|내에|내로|후(?![가-힣])|후에|뒤(?![가-힣])|뒤에|전(?![가-힣])|전에|전까지))(?!\\s*\\d+\\s*(?:식|회|번|잔|개|알|병|끼|시간|km|킬로|권|편|장|명|팩|포|봉|kg|g|L))(?!\\s*(?:무료|체험|챌린지|완성|과정|코스|플랜|연속|근무|출근|휴무|간격|환불|보장|보증|반품|교환|기한|유효|소요|가량))";
var rDay = re(`(?:(지난|오는|다가오는|돌아오는)\\s*)?(\\d{1,2})\\s*일${DAY_NOT}`);
var rDayWord = re("(보름|초하루|그믐)(?:날)?");
var rDaySino = re(`([일이삼사오육칠팔구십]{1,4})\\s*일${DAY_NOT}`);
var rDayList = re("(\\d{1,2})\\s*일((?:\\s*(?:,|과|와|및|하고|이랑|랑)\\s*\\d{1,2}\\s*일)+)");
var PER_WEEK = /(?:^|[^가-힣])(?:주|매주|일주일에|한\s*주에|월|매월|한\s*달에)\s*$/;
var mDay = (s, i, prev) => {
  if (PER_WEEK.test(s.slice(Math.max(0, i - 6), i)) && !(prev && prev.t === "month")) return null;
  if (!prev && eventBefore(s, i, lastAtomEnd)) return null;
  if (!prev && /\d\s*[~〜～\-–]\s*$/.test(s.slice(Math.max(0, i - 4), i))) return null;
  if (prev && prev.t === "every") {
    const l = run(rDayList, s, i);
    if (l) {
      const list = [+l[1], ...[...l[2].matchAll(/\d{1,2}/g)].map((x) => +x[0])];
      if (list.every((v) => v >= 1 && v <= 31)) return { e: i + l[0].length, atoms: [{ t: "day", v: list[0], list, s: i, e: i + l[0].length }] };
    }
  }
  let m = run(rDay, s, i);
  if (m) {
    const v = +m[2];
    if (v < 1 || v > 31) return null;
    const a = { t: "day", v, s: i, e: i + m[0].length };
    if (m[1]) a.mod = m[1] === "지난" ? "last" : "coming";
    return { e: a.e, atoms: [a] };
  }
  if (prev && prev.t === "month") {
    const w = run(rDayWord, s, i);
    if (w) return { e: i + w[0].length, atoms: [{ t: "day", v: w[1] === "보름" ? 15 : w[1].startsWith("초하루") ? 1 : -1, s: i, e: i + w[0].length }] };
    m = run(rDaySino, s, i);
    if (m) {
      const v = parseSino(m[1]);
      if (v !== null && v >= 1 && v <= 31) return { e: i + m[0].length, atoms: [{ t: "day", v, s: i, e: i + m[0].length }] };
    }
  }
  return null;
};
var rPartCtx = re("(초순|상순|중순|하순|말일|초|말)");
var rPartAlone = re("(월초|월중순|월말일|월말|말일|연초|연말|년초|년말)");
var PART = {
  초순: "early",
  상순: "early",
  초: "early",
  중순: "mid",
  하순: "late",
  말: "late",
  말일: "last"
};
var mPart = (s, i, prev) => {
  if (prev && (prev.t === "month" || prev.t === "relMonth" || prev.t === "year")) {
    const m2 = run(rPartCtx, s, i);
    if (m2) {
      const e2 = i + m2[0].length;
      const p = PART[m2[1]];
      if (p === "last") return prev.t === "year" ? null : { e: e2, atoms: [{ t: "day", v: -1, s: i, e: e2 }] };
      return { e: e2, atoms: [{ t: "part", v: p, s: i, e: e2 }] };
    }
  }
  const m = run(rPartAlone, s, i);
  if (!m) return null;
  const e = i + m[0].length;
  const w = m[1];
  if (w === "말일" || w === "월말일") return { e, atoms: [{ t: "day", v: -1, s: i, e }] };
  const unit = w[0] === "월" ? "month" : "year";
  const v = /초/.test(w) ? "early" : /중순/.test(w) ? "mid" : "late";
  return { e, atoms: [{ t: "part", v, standalone: unit, s: i, e }] };
};
var rRelWeek = re("(이번|요번|다음\\s*다음|다다음|다담|다음|담|지지난|저저번|지난|저번|전전)\\s*주(?!일|간|년|차|식|소|기|말)");
var REL_WEEK = {
  이번: 0,
  요번: 0,
  다음: 1,
  담: 1,
  다다음: 2,
  다담: 2,
  다음다음: 2,
  지난: -1,
  저번: -1,
  지지난: -2,
  저저번: -2,
  전전: -2
};
var mRelWeek = (s, i) => {
  const m = run(rRelWeek, s, i);
  if (!m) return null;
  return { e: i + m[0].length, atoms: [{ t: "relWeek", v: REL_WEEK[m[1].replace(/\s+/g, "")], s: i, e: i + m[0].length }] };
};
var rWeekday = re("(?:(다음|담|오는|돌아오는|다가오는|지난|저번|이번|요번)\\s*)?([월화수목금토일])\\s*(?:요일|욜)(?:날)?");
var WD_MOD = {
  다음: "next",
  담: "next",
  오는: "coming",
  돌아오는: "coming",
  다가오는: "coming",
  지난: "last",
  저번: "last",
  이번: "this",
  요번: "this"
};
var rWdRange = re("([월화수목금토일](?:요일|욜)?)\\s*([~〜～\\-–])\\s*([월화수목금토일](?:요일|욜)?)");
var rWdParen = re("[(（]\\s*([월화수목금토일])(?:요일)?\\s*[)）]");
var LIST_SEP = re("\\s*(?:[,·ㆍ/]|이랑|와|과|랑|및|하고)?\\s*");
function weekdayList(s, i, needYoil) {
  const days = [];
  let j = i;
  let end = i;
  let allYoil = true;
  for (; ; ) {
    const ch = s[j];
    if (!(ch in WD)) break;
    let k = j + 1;
    let yoil = false;
    if (s.startsWith("요일", k)) {
      k += 2;
      yoil = true;
    } else if (s[k] === "욜") {
      k += 1;
      yoil = true;
    }
    if (!yoil) {
      allYoil = false;
      if (isHangul(s[k]) && !(s[k] in WD) && !/^(?:와|과|랑|이랑|및|하고|마다)/.test(s.slice(k))) break;
    }
    days.push(WD[ch]);
    end = k;
    if (days.length >= 14) break;
    const sep = run(LIST_SEP, s, k);
    if (!(s[k + sep[0].length] in WD)) break;
    j = k + sep[0].length;
  }
  if (days.length < 2 || needYoil && !allYoil) return null;
  return { e: end, days };
}
var mWeekday = (s, i, prev) => {
  if (prev && prev.t === "every") {
    const l = weekdayList(s, i, false);
    if (l) return { e: l.e, atoms: [{ t: "weekday", v: l.days[0], list: l.days, s: i, e: l.e }] };
  } else {
    const l = weekdayList(s, i, false);
    if (l && s.startsWith("마다", l.e)) return { e: l.e, atoms: [{ t: "weekday", v: l.days[0], list: l.days, s: i, e: l.e }] };
  }
  let m = run(rWeekday, s, i);
  if (m) {
    const a = { t: "weekday", v: WD[m[2]], s: i, e: i + m[0].length };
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
        { t: "weekday", v: WD[m[1][0]], s: i, e: a1 },
        { t: "conn", v: "range", s: a1, e: b0 },
        { t: "weekday", v: WD[m[3][0]], s: b0, e }
      ]
    };
  }
  if (prev) {
    m = run(rWdParen, s, i);
    if (m) return { e: i + m[0].length, atoms: [{ t: "wdParen", v: WD[m[1]], s: i, e: i + m[0].length }] };
  }
  return null;
};
var WEEKEND_ATTR = re("\\s*(?:요금|가격|할증|운임|특가|할인|메뉴|드라마|예능|프로그램|알바|아르바이트|부부|농장|근무자|영업시간|운영시간|시간표|요율|정책|한정|수당|특근)(?![가-힣])");
var rWeekend = re("(?:(이번|요번|다음|담|다다음|지난|저번)\\s*)?주말");
var mWeekend = (s, i) => {
  const m = run(rWeekend, s, i);
  if (!m) return null;
  const a = { t: "weekend", s: i, e: i + m[0].length };
  if (m[1]) a.v = REL_WEEK[m[1]];
  else if (run(WEEKEND_ATTR, s, a.e)) a.attributive = true;
  return { e: a.e, atoms: [a] };
};
var rISO = re("(\\d{4})-(\\d{2})-(\\d{2})[T ](\\d{2}):(\\d{2})(?::(\\d{2}))?(\\.\\d{1,9})?(Z|z|[+-]\\d{2}:?\\d{2})?(?!\\d)");
var rYMD = re("(\\d{4})\\s*([-./])\\s*(\\d{1,2})\\s*\\2\\s*(\\d{1,2})(?!\\d)(?:\\s*\\.(?!\\d))?");
var rYYMMDD = re("(\\d{2})\\.(\\d{2})\\.(\\d{2})(?![\\d.])");
var NOT_UNIT = "(?!\\s*(?:컵|개|인분|스푼|큰술|작은술|티스푼|%|배|정도|씩|만큼|이상|이하|확률|등분|조각|쪽|페이지|cup|tsp|tbsp))";
var rMD = re(`(\\d{1,2})\\s*/\\s*(\\d{1,2})(?![\\d/])${NOT_UNIT}`);
var MD_DOT_LOOK = "(?=\\s*(?:[(（]\\s*[월화수목금토일]|오전|오후|아침|점심|저녁|밤|새벽|\\d{1,2}\\s*(?::\\d|시)|[~〜～\\-–]|까지|부터))";
var FRACTION_OK = re(`\\s*(?:[(（]|[~〜～\\-–]|오전|오후|아침|점심|저녁|밤|새벽|\\d{1,2}\\s*(?::\\d|시)|까지|부터|에(?![가-힣])|에\\s)`);
var rMDdot = re(`(\\d{1,2})\\.\\s?(\\d{1,2})\\.?(?!\\d)${MD_DOT_LOOK}`);
function validMD(m, d, y) {
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= (y ? daysInMonth(y, m) : m === 2 ? 29 : daysInMonth(2001, m));
}
var mYmd = (s, i, prev) => {
  if (i > 0 && /[./\d]/.test(s[i - 1])) return null;
  const iso2 = run(rISO, s, i);
  if (iso2) {
    const [, y, mo, d, h, mi, sec, frac, z] = iso2;
    if (!validMD(+mo, +d, +y) || +h > 23 || +mi > 59 || sec && +sec > 59) return null;
    const e = i + iso2[0].length;
    if (z) {
      const abs2 = Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${sec || "00"}${frac || ""}${z === "Z" || z === "z" ? "Z" : z.length === 5 ? z.slice(0, 3) + ":" + z.slice(3) : z}`);
      if (!Number.isFinite(abs2)) return null;
      return { e, atoms: [{ t: "ymd", y: +y, m: +mo, d: +d, abs: abs2, s: i, e }] };
    }
    const t0 = i + 10;
    const a = { t: "time", h: +h, mi: +mi, minuteGiven: true, s: t0, e };
    if (sec) a.sec = +sec;
    return { e, atoms: [{ t: "ymd", y: +y, m: +mo, d: +d, s: i, e: t0 }, a] };
  }
  let m = run(rYMD, s, i);
  if (m) {
    const y = +m[1], mo = +m[3], d = +m[4];
    if (y >= 1900 && y <= 2199 && validMD(mo, d, y)) return { e: i + m[0].length, atoms: [{ t: "ymd", y, m: mo, d, s: i, e: i + m[0].length }] };
    return null;
  }
  m = run(rYYMMDD, s, i);
  if (m) {
    const y = 2e3 + +m[1], mo = +m[2], d = +m[3];
    if (validMD(mo, d, y)) return { e: i + m[0].length, atoms: [{ t: "ymd", y, m: mo, d, s: i, e: i + m[0].length }] };
    return null;
  }
  m = run(rMD, s, i) || run(rMDdot, s, i);
  if (m) {
    const mo = +m[1], d = +m[2];
    const endAt = i + m[0].length;
    const fractionLike = m[0].includes("/") && mo < d && d <= 9;
    if (fractionLike && !(prev && prev.t === "conn") && !/^\s*$/.test(s.slice(endAt)) && !run(FRACTION_OK, s, endAt)) return null;
    if (validMD(mo, d)) return { e: i + m[0].length, atoms: [{ t: "ymd", m: mo, d, s: i, e: i + m[0].length }] };
  }
  return null;
};
var rNumRange = re("(\\d{1,2})\\s*([~〜～\\-–])\\s*(\\d{1,2})\\s*(일|시)(?!간)(?!\\s*(?:소요|정도|걸|이내|안에|내에|내로|간|동안|만에|째|씩|가량|이상|이하|밖에))");
var mNumRange = (s, i) => {
  if (i > 0 && /[\d./]/.test(s[i - 1])) return null;
  const m = run(rNumRange, s, i);
  if (!m) return null;
  const a = +m[1], b = +m[3];
  const e = i + m[0].length;
  const e1 = i + m[1].length;
  const b0 = e1 + run(re("\\s*[~〜～\\-–]\\s*"), s, e1)[0].length;
  if (m[4] === "일") {
    if (a < 1 || a > 31 || b < 1 || b > 31) return null;
    return { e, atoms: [{ t: "day", v: a, s: i, e: e1 }, { t: "conn", v: "range", s: e1, e: b0 }, { t: "day", v: b, s: b0, e }] };
  }
  if (a > 24 || b > 24) return null;
  return {
    e,
    atoms: [
      { t: "time", h: a, mi: 0, minuteGiven: false, s: i, e: e1 },
      { t: "conn", v: "range", s: e1, e: b0 },
      { t: "time", h: b, mi: 0, minuteGiven: false, s: b0, e }
    ]
  };
};
var rSeason = re("(?:(이번|다음|다가오는|돌아오는|지난|저번)\\s*)?(봄|여름|가을|겨울)");
var SEASON = { 봄: 0, 여름: 1, 가을: 2, 겨울: 3 };
var SEASON_MOD = { 이번: "this", 다음: "next", 다가오는: "next", 돌아오는: "next", 지난: "last", 저번: "last" };
var mSeason = (s, i, prev) => {
  const m = run(rSeason, s, i);
  if (!m) return null;
  if (!m[1] && !(prev && prev.t === "year")) return null;
  const a = { t: "season", v: SEASON[m[2]], s: i, e: i + m[0].length };
  if (m[1]) a.mod = SEASON_MOD[m[1]];
  return { e: a.e, atoms: [a] };
};
var rNthWeek = re("(첫째|첫|둘째|두째|셋째|세째|넷째|네째|다섯째|마지막|막)\\s*주(?:차)?|(\\d)\\s*주차");
var NTH = { 첫째: 1, 첫: 1, 둘째: 2, 두째: 2, 셋째: 3, 세째: 3, 넷째: 4, 네째: 4, 다섯째: 5, 마지막: -1, 막: -1 };
var rNthNoWeek = re("(첫째|첫|둘째|두째|셋째|세째|넷째|네째|다섯째|마지막|막)\\s*(?=[월화수목금토일]\\s*(?:요일|욜))");
var mNthWeek = (s, i, prev) => {
  if (!prev || prev.t !== "month" && prev.t !== "relMonth" && !(prev.t === "every" && (prev.freq === "MONTHLY" || prev.freq === "YEARLY"))) return null;
  const m = run(rNthWeek, s, i) || run(rNthNoWeek, s, i);
  if (!m) return null;
  const n = m[1] ? NTH[m[1]] : +m[2];
  if (!n || n > 5) return null;
  return { e: i + m[0].length, atoms: [{ t: "nthWeek", n, s: i, e: i + m[0].length }] };
};
var rEdge = re("(첫\\s*날|마지막\\s*날|끝\\s*날|막\\s*날)");
var mEdge = (s, i, prev) => {
  if (!prev || !/^(year|month|relMonth|holiday|relWeek|weekend|season)$/.test(prev.t)) return null;
  const m = run(rEdge, s, i);
  if (!m) return null;
  return { e: i + m[0].length, atoms: [{ t: "edge", v: m[1][0] === "첫" ? "first" : "last", s: i, e: i + m[0].length }] };
};
var rLunar = re("음력");
var rLunarParen = re("[(（]\\s*음(?:력)?\\s*[)）]");
var mLunar = (s, i, prev) => {
  let m = run(rLunar, s, i);
  if (m) return { e: i + 2, atoms: [{ t: "lunar", s: i, e: i + 2 }] };
  if (prev && (prev.t === "day" || prev.t === "ymd")) {
    m = run(rLunarParen, s, i);
    if (m) return { e: i + m[0].length, atoms: [{ t: "lunar", s: i, e: i + m[0].length }] };
  }
  return null;
};
var HOLIDAY_REF_ATTR = re("\\s*(?:제도|요건|기준|적용|규정|대상|여부|지정|법|확대|도입|논의|신설|폐지|정책)(?![가-힣])");
var rHolidayRef = re("(대체\\s*공휴일|대체\\s*휴일|대체\\s*휴무일?)|(?:다음|담)\\s*(공휴일|휴일|빨간\\s*날)|(?:다음|익)\\s*(영업일)");
var mHolidayRef = (s, i) => {
  const m = run(rHolidayRef, s, i);
  if (!m) return null;
  const kind = m[1] ? "substitute" : m[2] ? "next" : "nextBusiness";
  const a = { t: "holidayRef", kind, s: i, e: i + m[0].length };
  if (run(HOLIDAY_REF_ATTR, s, a.e)) a.attributive = true;
  return { e: a.e, atoms: [a] };
};
var rEveryPre = re("매\\s*(?=[월화수목금토일]\\s*(?:요일|욜)|주말|평일)");
var rEveryWord = re("(매일|매주(?!말)|매달|매월(?!\\s*(?:요일|욜))|매년|매해|매시간|매시(?:\\s*정각)?|매\\s*정시|매분|격일|격주|격월|격년)");
var rEveryN = re(
  `(?:매\\s*)?(\\d{1,5}|${NATIVE_RE}|[일이삼사오육칠팔구십]{1,6}?)\\s*(분|시간|일|주일|주|개월|달|년|해)\\s*(마다|에\\s*(?:한|1)\\s*(?:번|차례))`
);
var rEveryNPre = re("매\\s*(\\d{1,5})\\s*(분|시간|일|주일|주|개월|달|년|해)(?!\\s*(?:마다|에))");
var rEveryDayWord = re("(하루|이틀|사흘|나흘|닷새|열흘|보름)\\s*(?:마다|에\\s*(?:한|1)\\s*(?:번|차례))");
var EVERY_UNIT = { 분: "MINUTELY", 시간: "HOURLY", 일: "DAILY", 주일: "WEEKLY", 주: "WEEKLY", 개월: "MONTHLY", 달: "MONTHLY", 년: "YEARLY", 해: "YEARLY" };
var EVERY_WORD = {
  매일: ["DAILY", 1],
  매주: ["WEEKLY", 1],
  매달: ["MONTHLY", 1],
  매월: ["MONTHLY", 1],
  매년: ["YEARLY", 1],
  매해: ["YEARLY", 1],
  매시간: ["HOURLY", 1, true],
  매시: ["HOURLY", 1, true],
  매분: ["MINUTELY", 1],
  격일: ["DAILY", 2],
  격주: ["WEEKLY", 2],
  격월: ["MONTHLY", 2],
  격년: ["YEARLY", 2]
};
var DAY_WORD_N = { 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 열흘: 10, 보름: 15 };
var rMaeda = re("마다");
var rWeekdays = re("평일");
var rCount = re(`(\\d{1,5}|${NATIVE_RE}|[일이삼사오육칠팔구십]{1,6}?)\\s*(번|회|차례)(?:만)?`);
var rCountTotal = re(`(?:총|모두|전부)\\s*(\\d{1,5}|${NATIVE_RE}|[일이삼사오육칠팔구십]{1,6}?)\\s*(번|회|차례)`);
var mEvery = (s, i, prev) => {
  if (prev && /^(weekday|weekend|weekdays|dayPart|time|day|holiday)$/.test(prev.t) && prev.e === i && run(rMaeda, s, i))
    return { e: i + 2, atoms: [{ t: "every", interval: 1, s: i, e: i + 2 }] };
  let m = run(rEveryN, s, i);
  if (m) {
    const n = readNumber(m[1]);
    if (!n || n.v < 1 || !Number.isInteger(n.v)) return null;
    const a = { t: "every", freq: EVERY_UNIT[m[2]], interval: n.v, s: i, e: i + m[0].length };
    if (m[3] === "마다") a.explicit = true;
    return { e: a.e, atoms: [a] };
  }
  m = run(rEveryDayWord, s, i);
  if (m) {
    const a = { t: "every", freq: "DAILY", interval: DAY_WORD_N[m[1]], s: i, e: i + m[0].length };
    if (m[0].endsWith("마다")) a.explicit = true;
    return { e: a.e, atoms: [a] };
  }
  m = run(rEveryNPre, s, i);
  if (m) return { e: i + m[0].length, atoms: [{ t: "every", freq: EVERY_UNIT[m[2]], interval: +m[1], explicit: true, s: i, e: i + m[0].length }] };
  m = run(rEveryWord, s, i);
  if (m) {
    const [freq, interval, top] = EVERY_WORD[m[1].startsWith("매시") && m[1] !== "매시간" ? "매시" : /^매\s*정시$/.test(m[1]) ? "매시" : m[1]];
    const a = { t: "every", freq, interval, s: i, e: i + m[0].length };
    if (top) a.top = true;
    return { e: a.e, atoms: [a] };
  }
  m = run(rEveryPre, s, i);
  if (m) return { e: i + m[0].length, atoms: [{ t: "every", freq: "WEEKLY", interval: 1, s: i, e: i + m[0].length }] };
  m = run(rWeekdays, s, i);
  if (m) return { e: i + 2, atoms: [{ t: "weekdays", s: i, e: i + 2 }] };
  m = run(rCountTotal, s, i);
  if (m) {
    const n = readNumber(m[1]);
    if (n && Number.isInteger(n.v) && n.v >= 1 && n.v <= 999) return { e: i + m[0].length, atoms: [{ t: "count", v: n.v, s: i, e: i + m[0].length }] };
  }
  if (prev) {
    m = run(rCount, s, i);
    if (m) {
      const n = readNumber(m[1]);
      if (n && Number.isInteger(n.v) && n.v >= 1 && n.v <= 999) return { e: i + m[0].length, atoms: [{ t: "count", v: n.v, s: i, e: i + m[0].length }] };
    }
  }
  return null;
};
var rDayPart = re("(새벽|아침|오전|점심|낮|오후|저녁|한밤중|한밤|밤중|밤)(?:때|녘)?");
var DAY_PART = {
  새벽: "dawn",
  아침: "morning",
  오전: "am",
  점심: "lunch",
  낮: "day",
  오후: "pm",
  저녁: "evening",
  한밤중: "night",
  한밤: "night",
  밤중: "night",
  밤: "night"
};
var mDayPart = (s, i) => {
  const m = run(rDayPart, s, i);
  if (!m) return null;
  return { e: i + m[0].length, atoms: [{ t: "dayPart", v: DAY_PART[m[1]], s: i, e: i + m[0].length }] };
};
var rClock = re("(\\d{1,2}):(\\d{2})(?::(\\d{2}))?(?!\\d)");
var rHour = re(`(\\d{1,2}|${NATIVE_RE}|영)\\s*시(?!간)`);
var rMinDigit = re("\\s*(\\d{1,2})\\s*분");
var rMinSino = re("\\s*([일이삼사오육칠팔구십]{1,3})\\s*분");
var rHalf = re("\\s*(반|정각)");
var rMinBare = re("(?:(\\d{2})(?!\\d)(?!\\s*(?:명|개|원|번|회|분|초|층|호|살|세|대|인분|인|kg|km|%|일|시|년|월))|\\s(\\d{2})(?=\\s*(?:에|까지|부터|쯤|으로|로|이요|요)(?![가-힣])|\\s*$))");
var rClockUnit = re("\\s*(?:분|시)(?!간)");
var rSec = re("\\s*(\\d{1,2})\\s*초");
var rBefore = re("\\s*전");
var rAmpmPre = re("(a\\.?m\\.?|p\\.?m\\.?)\\s*", "i");
var rAmpmPost = re("\\s*(a\\.?m\\.?|p\\.?m\\.?)(?![a-z])", "i");
var rNoon = re("(정오|자정)(?!\\s*(?:작용|능력|효과|기능|노력|결의|선언|운동))");
var NOT_TIME_AFTER = re("\\s*방향");
var NOT_24 = re("\\s+(?!까지|부터|전|이후|이전|정각|쯤|경)[가-힣]|(?:편의점|영업|운영|상담|콜센터|약국|병원|사우나|찜질방|매장|마트|센터)");
function ampmOf(x) {
  return x[0].toLowerCase() === "a" ? "am" : "pm";
}
var mTime = (s, i) => {
  var _a;
  let m = run(rNoon, s, i);
  if (m) {
    const e = i + m[0].length;
    const a2 = m[1] === "정오" ? { t: "time", h: 12, mi: 0, minuteGiven: true, noon: true, s: i, e } : { t: "time", h: 24, mi: 0, minuteGiven: true, midnight: true, s: i, e };
    return { e, atoms: [a2] };
  }
  let j = i;
  let ampm;
  m = run(rAmpmPre, s, j);
  if (m) {
    ampm = ampmOf(m[1]);
    j += m[0].length;
  }
  let h;
  let mi = 0;
  let sec;
  let minuteGiven = false;
  let before = false;
  let padded = false;
  let clock = false;
  m = run(rClock, s, j);
  if (m) {
    h = +m[1];
    mi = +m[2];
    if (m[3] !== void 0) sec = +m[3];
    if (h > 24 || mi > 59 || sec !== void 0 && sec > 59) return null;
    minuteGiven = true;
    padded = /^0\d$/.test(m[1]);
    j += m[0].length;
    const u = run(rClockUnit, s, j);
    if (u && okAfterSimple(s, j + u[0].length)) j += u[0].length;
    clock = true;
  } else {
    m = run(rHour, s, j);
    if (!m) {
      if (ampm) return null;
      const d = run(re("(\\d{1,2})(?::(\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?)(?![a-z])", "i"), s, j);
      if (!d || +d[1] > 12 || +d[1] < 1 || d[2] && +d[2] > 59) return null;
      const e = j + d[0].length;
      return { e, atoms: [{ t: "time", h: +d[1], mi: d[2] ? +d[2] : 0, minuteGiven: !!d[2], ampm: ampmOf(d[3]), s: i, e }] };
    }
    const word = m[1];
    if (/^0\d$/.test(word)) padded = true;
    if (/^\d+$/.test(word)) h = +word;
    else if (word === "영") h = 0;
    else {
      h = NATIVE[word];
      if (h === void 0 || h > 12) return null;
      if (word === "한" && s[j + m[0].length] === "도") return null;
    }
    if (h > 24) return null;
    j += m[0].length;
    let mm = run(rMinDigit, s, j);
    let mv = null;
    if (mm) mv = +mm[1];
    else if (mm = run(rMinSino, s, j)) mv = parseSino(mm[1]);
    else if (mm = run(rMinBare, s, j)) mv = +((_a = mm[1]) != null ? _a : mm[2]);
    if (mm && mv !== null && mv <= 59 && okAfterSimple(s, j + mm[0].length)) {
      mi = mv;
      minuteGiven = true;
      j += mm[0].length;
      const sc = run(rSec, s, j);
      if (sc && +sc[1] <= 59 && okAfterSimple(s, j + sc[0].length)) {
        sec = +sc[1];
        j += sc[0].length;
      }
      const b = run(rBefore, s, j);
      if (b && mi > 0 && okAfterSimple(s, j + b[0].length) && !/^(?:전화|전부|전체|전에\s*(?:없|있))/.test(s.slice(j + b[0].length - 1))) {
        before = true;
        j += b[0].length;
      }
    } else {
      const hf = run(rHalf, s, j);
      if (hf && okAfterSimple(s, j + hf[0].length)) {
        if (hf[1] === "반") mi = 30;
        minuteGiven = true;
        j += hf[0].length;
      }
    }
  }
  if (run(NOT_TIME_AFTER, s, j) || h === 24 && !minuteGiven && run(NOT_24, s, j)) return null;
  if (!ampm) {
    const p = run(rAmpmPost, s, j);
    if (p) {
      ampm = ampmOf(p[1]);
      j += p[0].length;
    }
  }
  const a = { t: "time", h, mi, minuteGiven, s: i, e: j };
  if (padded) a.padded = true;
  if (clock && !ampm && isHangul(s[j])) {
    if (sec !== void 0) a.sec = sec;
    if (before) a.before = true;
    return { e: j, atoms: [a], loose: true };
  }
  if (sec !== void 0) a.sec = sec;
  if (ampm) a.ampm = ampm;
  if (before) a.before = true;
  return { e: j, atoms: [a] };
};
var rDurPart = re(`(\\d{1,7}(?:\\.\\d{1,3})?|${NATIVE_RE}|반|[영일이삼사오육칠팔구십백천]{1,8}?)\\s*(개월|주일|시간|영업일|년|해|달|주|일|분|초)`);
var rBizPrefix = re("영업일\\s*(?:기준\\s*(?:으로)?|로)?\\s*");
var rDurWord = re("(하루|이틀|사흘|나흘|닷새|엿새|이레|여드레|아흐레|열흘|보름|일주일|이주일|반년)");
var DUR_WORD = {
  하루: [0, 1],
  이틀: [0, 2],
  사흘: [0, 3],
  나흘: [0, 4],
  닷새: [0, 5],
  엿새: [0, 6],
  이레: [0, 7],
  여드레: [0, 8],
  아흐레: [0, 9],
  열흘: [0, 10],
  보름: [0, 15],
  일주일: [0, 7],
  이주일: [0, 14],
  반년: [6, 0]
};
var UNIT_OK = {
  년: ["digit", "sino", "half"],
  해: ["native", "digit"],
  개월: ["digit", "sino"],
  달: ["native", "digit"],
  주일: ["digit", "sino", "native"],
  주: ["digit", "sino", "native"],
  일: ["digit", "sino"],
  시간: ["digit", "native", "half"],
  영업일: ["digit", "sino"],
  분: ["digit", "sino"],
  초: ["digit", "sino"]
};
var rHalfAfter = re("\\s*반");
var rSpan = re("\\s*(동안|간)");
var NOT_JEON = /^전(?:화|체|부|국|문|쟁|시|자|략|통|기|반|망|세|공|학|원|설|성|용|달|송|환|개|투|력|교|역|진|처|남|북|주|라|철|등|류|파|염|제|후|면|직|입|담|번|과|날|야|당|년|월|일|래|형|례|혀|해|하)/;
var EVENT_PARTICLE = /([가-힣]{1,8}?)\s*(로부터|으로부터|부터|이후|후|뒤|기준으로|기준)\s*$/;
var EVENT_NOUNS = "출발|도착|마감|시험|회의|미팅|수업|강의|공연|경기|식사|결혼식|행사|출국|입국|이사|수술|면접|개강|종강|방학|졸업|입학|오픈|출시|개봉|시작|종료|퇴근|출근|발표|제출|접수|예약|체크인|체크아웃|탑승|이륙|착륙|출산|생일|기념일|약속|주문|결제|구매|수령|배송|가입|계약|만료|입사|퇴사|투약|복용|식후|식전|취침|기상";
var EVENT_BARE = new RegExp(`(?:^|[^가-힣])(${EVENT_NOUNS})\\s*$`);
var NOT_EVENT = /^(?:그럼|그러면|그리고|그래서|근데|그런데|하지만|아마|약|대략|딱|정확히|앞으로|이제|지금|그냥|다시|또|우리|저|나|제가|내가|너|저희|바로|벌써|이미|아직|꼭|좀|최소|최대|늦어도|빨라도|적어도|대충|거의|정말|진짜|일단|보통|항상|요|네|응|만약|만일|한|몇)$/;
var POLICY_AFTER = re("\\s*(?:반품|교환|환불|취소|청약\\s*철회|철회|신청|접수|사용|보관|유효|무료\\s*반품)");
function eventBefore(s, i, prevEnd) {
  const before = s.slice(Math.max(0, i - 16), i);
  const m = EVENT_PARTICLE.exec(before);
  if (m) {
    const wordStart = i - before.length + m.index;
    if (prevEnd >= wordStart && prevEnd > 0) return null;
    const word = m[1];
    if (word === "그" || word === "그때" || word === "그날") return { name: word, after: true };
    if (NOT_EVENT.test(word)) return null;
    return { name: word.replace(/(일|날)$/, "") || word, after: true };
  }
  const b = EVENT_BARE.exec(before);
  if (b) {
    const wordStart = i - before.length + b.index + (b[0].length - b[0].trimStart().length);
    if (prevEnd >= wordStart && prevEnd > 0) return null;
    return { name: b[1], after: b[1] !== "식전" };
  }
  return null;
}
var rDir = re("\\s*(이따가|이따|있다가|지나서|지나고|이내|안으로|안에|내에|내로|내(?![가-힣])|후|뒤|전)");
var mDuration = (s, i, prev) => {
  var _a, _b, _c;
  let j = i;
  let y = 0, mo = 0, d = 0, ms = 0;
  let parts = 0;
  let biz = false;
  const bp = run(rBizPrefix, s, j);
  if (bp && ((_a = run(rDurPart, s, j + bp[0].length)) == null ? void 0 : _a[2]) === "일") {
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
    const k = parts === 0 ? j : j + ((_c = (_b = run(re("\\s*"), s, j)) == null ? void 0 : _b[0].length) != null ? _c : 0);
    const m = run(rDurPart, s, k);
    if (!m) break;
    const n = readNumber(m[1]);
    const unit = m[2];
    if (!n || !UNIT_OK[unit].includes(n.kind)) break;
    let v = n.v;
    let e = k + m[0].length;
    const hf = run(rHalfAfter, s, e);
    if (hf && n.kind !== "half" && okAfterSimple(s, e + hf[0].length)) {
      v += 0.5;
      e += hf[0].length;
    }
    switch (unit) {
      case "년":
      case "해":
        if (Number.isInteger(v)) y += v;
        else mo += Math.round(v * 12);
        break;
      case "개월":
      case "달":
        if (Number.isInteger(v)) mo += v;
        else {
          mo += Math.floor(v);
          d += 15;
        }
        break;
      case "주":
      case "주일":
        d += Math.round(v * 7);
        break;
      case "일":
        if (Number.isInteger(v)) d += v;
        else ms += v * 864e5;
        break;
      case "영업일":
        if (parts || !Number.isInteger(v)) return null;
        d += v;
        biz = true;
        break;
      case "시간":
        ms += v * 36e5;
        break;
      case "분":
        ms += v * 6e4;
        break;
      case "초":
        ms += v * 1e3;
        break;
    }
    j = e;
    parts++;
  }
  if (!parts) return null;
  let dir = 0;
  let within = false;
  let span = false;
  let compactJeon = false;
  const sp = run(rSpan, s, j);
  if (sp && okAfterSimple(s, j + sp[0].length)) {
    span = true;
    j += sp[0].length;
  }
  const dm = span ? null : run(rDir, s, j);
  compactJeon = !!dm && dm[1] === "전" && !/^\s/.test(dm[0]) && isHangul(s[j + dm[0].length]) && !NOT_JEON.test(s.slice(j + dm[0].length - 1, j + dm[0].length + 2));
  if (dm && (okAfterSimple(s, j + dm[0].length) || compactJeon)) {
    const word = dm[1];
    if (word === "전") dir = -1;
    else dir = 1;
    if (/^(이내|안으로|안에|내에|내로|내)$/.test(word)) within = true;
    j += dm[0].length;
  }
  if (biz && (y || mo || ms)) return null;
  const ev = eventBefore(s, i, prev ? prev.e : lastAtomEnd);
  if (ev && dir === 0 && !span) dir = ev.after ? 1 : -1;
  const a = { t: "dur", y, mo, d, ms, dir, s: i, e: j };
  if (ev) a.event = ev.name;
  if ((within || dir) && run(POLICY_AFTER, s, j)) a.policy = true;
  if (within) a.within = true;
  if (biz) a.biz = true;
  if (span) a.span = true;
  if (compactJeon && dir === -1) return { e: j, atoms: [a], loose: true };
  return { e: j, atoms: [a] };
};
var rNow = re("(지금\\s*당장|지금\\s*바로|지금|당장)");
var rSame = re("(이\\s*시간|이\\s*시각|이맘때|같은\\s*시간)");
var mNow = (s, i) => {
  let m = run(rNow, s, i);
  if (m) return { e: i + m[0].length, atoms: [{ t: "now", s: i, e: i + m[0].length }] };
  m = run(rSame, s, i);
  if (m) return { e: i + m[0].length, atoms: [{ t: "sameTime", s: i, e: i + m[0].length }] };
  return null;
};
var HOLIDAY_NAMES = [
  ["설\\s*날", "seollal"],
  ["구정", "seollal"],
  ["설(?=\\s*(?:연휴|명절|전날|당일|다음\\s*날|이튿날|대체)|에|엔|까지|부터|때|쯤|이후|이전|이면)", "seollal"],
  ["신정", "newYear"],
  ["새해\\s*첫\\s*날", "newYear"],
  ["정월\\s*대보름", "daeboreum"],
  ["대보름", "daeboreum"],
  ["삼일절", "samiljeol"],
  ["3\\s*[.·ㆍ・]?\\s*1\\s*절", "samiljeol"],
  ["식목일", "arbor"],
  ["부처님\\s*오신\\s*날", "buddha"],
  ["석가\\s*탄신일", "buddha"],
  ["사월\\s*초파일", "buddha"],
  ["초파일", "buddha"],
  ["어린이\\s*날", "children"],
  ["어버이\\s*날", "parents"],
  ["스승의\\s*날", "teachers"],
  ["단오", "dano"],
  ["현충일", "memorial"],
  ["제헌절", "constitution"],
  ["칠석", "chilseok"],
  ["광복절", "liberation"],
  ["추석", "chuseok"],
  ["한가위", "chuseok"],
  ["국군의\\s*날", "armedForces"],
  ["개천절", "foundation"],
  ["한글\\s*날", "hangul"],
  ["할로윈(?:\\s*데이)?", "halloween"],
  ["핼러윈(?:\\s*데이)?", "halloween"],
  ["빼빼로\\s*데이", "pepero"],
  ["크리스마스\\s*이브", "christmasEve"],
  ["성탄절\\s*이브", "christmasEve"],
  ["크리스마스", "christmas"],
  ["성탄절", "christmas"],
  ["성탄일", "christmas"],
  ["발렌타인\\s*데이", "valentine"],
  ["밸런타인\\s*데이", "valentine"],
  ["화이트\\s*데이", "white"],
  ["근로자의\\s*날", "labor"],
  ["노동절", "labor"]
];
var HOLIDAY_RE = HOLIDAY_NAMES.map(([src, key]) => ({ r: re(src), key }));
var rHolSuffix = re("\\s*(연휴|전날|당일|다음\\s*날|이튿날)");
var LONG = /* @__PURE__ */ new Set(["seollal", "chuseok"]);
var HOLIDAY_ATTR = re(
  "\\s*(?:명절\\s*)?(?:선물|세트|트리|카드|케이크|코스튬|분장|장식|캐롤|캐럴|노래|특선|특집|특별\\s*방송|특가|세일|할인|상여금|보너스|분위기|대목|용품|한정판|에디션|굿즈|음식|요리|영화|스웨터|리스|오너먼트|양말|시즌|맞이|기념품|송편|떡국|이벤트|프로모션|메뉴|한정|광고|매출|특수|차례상|상차림|인사|덕담|용돈|세뱃돈|선물세트)(?![가-힣])|\\s*(?:명절\\s*)?(?:선물|세트|트리|카드|케이크|장식|음식|메뉴|이벤트|특가|세일)(?=[을를이가은는도만에의로])"
);
function mHoliday(s, i) {
  let best = null;
  for (const { r, key } of HOLIDAY_RE) {
    const m = run(r, s, i);
    if (m && (!best || i + m[0].length > best.e)) best = { e: i + m[0].length, key };
  }
  if (!best) return null;
  const a = { t: "holiday", key: best.key, s: i, e: best.e };
  const sf = run(rHolSuffix, s, best.e);
  if (sf && okAfterSimple(s, best.e + sf[0].length)) {
    const w = sf[1].replace(/\s+/g, "");
    if (w === "연휴") {
      if (LONG.has(best.key)) {
        a.long = true;
        a.e += sf[0].length;
      }
    } else {
      a.shift = w === "전날" ? -1 : w === "당일" ? 0 : 1;
      a.e += sf[0].length;
    }
  }
  if (run(HOLIDAY_ATTR, s, a.e)) a.attributive = true;
  return { e: a.e, atoms: [a] };
}
var rConn = re("(에서부터|부터|에서|전까지|까지|[~〜～]|[-–—]|이후|이전|넘어서|넘어|후|전)");
var CONN = {
  에서부터: "from",
  부터: "from",
  에서: "fromIf",
  전까지: "before",
  까지: "until",
  이후: "after",
  넘어서: "after",
  넘어: "after",
  후: "after",
  이전: "before",
  전: "before"
};
var mConn = (s, i, prev) => {
  if (!prev || prev.t === "conn") return null;
  const m = run(rConn, s, i);
  if (!m) return null;
  const v = CONN[m[1]] || "range";
  return { e: i + m[0].length, atoms: [{ t: "conn", v, s: i, e: i + m[0].length }] };
};
var refYear = 2026;
var TITLES = [
  "오늘의\\s*집",
  "오늘의\\s*유머",
  "오늘의\\s*운세",
  "내일을\\s*향해\\s*쏴라",
  "정오의\\s*데이트",
  "정오의\\s*희망곡",
  "두\\s*시의\\s*데이트",
  "2시의\\s*데이트",
  "내일은\\s*실험왕",
  "내일의\\s*죠",
  "내일도\\s*칸타빌레",
  "내일\\s*그대와",
  "일요일\\s*일요일\\s*밤에",
  "토요일\\s*토요일은\\s*즐거워",
  "토요일\\s*밤의\\s*열기",
  "6시\\s*내\\s*고향",
  "9시\\s*뉴스",
  "8시\\s*뉴스",
  "12월의\\s*열대야",
  "시월애",
  "오월의\\s*청춘",
  "어제\\s*그리고\\s*오늘",
  "오늘부터\\s*우리는",
  "모래시계"
];
var TITLE_RE = new RegExp(TITLES.join("|"), "g");
var BRACKETS = /『[^』\n]{1,60}』|「[^」\n]{1,60}」|《[^》\n]{1,60}》|〈[^〉\n]{1,60}〉|<[^<>\n]{1,60}>/g;
function masks(s, o) {
  var _a;
  const out = [];
  const add = (r) => {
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
  for (const x of (_a = o.exclude) != null ? _a : []) {
    if (typeof x === "string") {
      if (!x) continue;
      for (let k = s.indexOf(x); k >= 0; k = s.indexOf(x, k + x.length)) out.push([k, k + x.length]);
    } else add(new RegExp(x.source, x.flags.includes("g") ? x.flags : x.flags + "g"));
  }
  return out;
}
var lastAtomEnd = -1;
function matchersFor(o) {
  const list = [mYmd, mNumRange, mYear, mMonth, mRelMonth, mDay, mPart, mNthWeek, mRelWeek, mWeekend, mWeekday, mRelDay, mSeason, mEdge, mLunar, mHolidayRef, mEvery, mDayPart, mTime, mDuration, mNow, mConn];
  if (o.holidays) list.unshift(mHoliday);
  return list;
}
var cache = /* @__PURE__ */ new Map();
function tokenize(s, o) {
  var _a;
  let matchers = cache.get(o.holidays);
  if (!matchers) {
    matchers = matchersFor(o);
    cache.set(o.holidays, matchers);
  }
  const anyAt = (e, prev) => {
    for (const m of matchers) if (m !== mConn && m(s, e, prev)) return true;
    return mConn(s, e, prev) !== null;
  };
  const okFollow = (e, last) => okAfterSimple(s, e) || anyAt(e, last);
  const out = [];
  let i = 0;
  let lastEnd = -1;
  lastAtomEnd = -1;
  refYear = (_a = o.refYear) != null ? _a : (/* @__PURE__ */ new Date()).getFullYear();
  const masked = masks(s, o);
  const inMask = (a, b) => masked.some(([x, y]) => a < y && b > x);
  while (i < s.length) {
    const mk = masked.find(([x, y]) => i >= x && i < y);
    if (mk) {
      i = mk[1];
      continue;
    }
    const ch = s[i];
    if (ch === " " || ch === "	" || ch === "\n" || ch === "\r" || ch === " ") {
      i++;
      continue;
    }
    if (i > 0 && i !== lastEnd && WORD.test(s[i - 1]) && !(/[A-Za-z]/.test(s[i - 1]) && isHangul(ch))) {
      i++;
      continue;
    }
    const last = out.length ? out[out.length - 1] : null;
    const prev = last && /^\s*$/.test(s.slice(last.e, i)) ? last : null;
    let best = null;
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

// src/tz.ts
var FIXED = { "Asia/Seoul": 540, UTC: 0, "Etc/UTC": 0, GMT: 0, "Etc/GMT": 0 };
var formatters = /* @__PURE__ */ new Map();
function formatter(tz) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric"
    });
    formatters.set(tz, f);
  }
  return f;
}
function checkTimeZone(tz) {
  if (typeof tz === "number") {
    if (!Number.isFinite(tz) || Math.abs(tz) > 18 * 60) throw new RangeError(`잘못된 시간대 오프셋: ${tz}`);
    return;
  }
  if (FIXED[tz] === void 0) formatter(tz);
}
function offsetAt(tz, t) {
  if (typeof tz === "number") return tz;
  const fixed = FIXED[tz];
  if (fixed !== void 0) return fixed;
  const v = {};
  for (const p of formatter(tz).formatToParts(new Date(t))) {
    if (p.type !== "literal") v[p.type] = parseInt(p.value, 10);
  }
  const asUTC = Date.UTC(v.year, v.month - 1, v.day, v.hour === 24 ? 0 : v.hour, v.minute, v.second);
  return Math.round((asUTC - Math.floor(t / 1e3) * 1e3) / 6e4);
}
function toWall(t, tz) {
  const d = new Date(t + offsetAt(tz, t) * 6e4);
  return {
    y: d.getUTCFullYear(),
    m: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    h: d.getUTCHours(),
    mi: d.getUTCMinutes(),
    s: d.getUTCSeconds(),
    ms: d.getUTCMilliseconds()
  };
}
function wallUTC(w) {
  const dt = /* @__PURE__ */ new Date(0);
  dt.setUTCFullYear(w.y, w.m - 1, w.d);
  dt.setUTCHours(w.h, w.mi, w.s, w.ms);
  return dt.getTime();
}
function fromWall(w, tz) {
  const utc = wallUTC(w);
  if (typeof tz === "number") return utc - tz * 6e4;
  const fixed = FIXED[tz];
  if (fixed !== void 0) return utc - fixed * 6e4;
  const o1 = offsetAt(tz, utc);
  const t1 = utc - o1 * 6e4;
  const o2 = offsetAt(tz, t1);
  if (o1 === o2) return t1;
  const t2 = utc - o2 * 6e4;
  if (offsetAt(tz, t2) === o2) return t2;
  return Math.max(t1, t2);
}

// src/holidays.ts
var KNOWN_EXTRA_HOLIDAYS = [
  ["2014-06-04", "지방선거"],
  ["2015-08-14", "임시공휴일"],
  ["2016-04-13", "국회의원 선거"],
  ["2016-05-06", "임시공휴일"],
  ["2017-05-09", "대통령 선거"],
  ["2017-10-02", "임시공휴일"],
  ["2018-06-13", "지방선거"],
  ["2020-04-15", "국회의원 선거"],
  ["2020-08-17", "임시공휴일"],
  ["2022-03-09", "대통령 선거"],
  ["2022-06-01", "지방선거"],
  ["2023-10-02", "임시공휴일"],
  ["2024-04-10", "국회의원 선거"],
  ["2024-10-01", "임시공휴일"],
  ["2025-01-27", "임시공휴일"],
  ["2025-06-03", "대통령 선거"],
  ["2026-06-03", "지방선거"]
];
var iso = (n) => {
  const d = ymd(n);
  return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
};
function baseHolidays(y) {
  const out = [];
  const fixed = (m, d, name, rule) => out.push({ n: dayNum(y, m, d), name, group: name, rule });
  fixed(1, 1, "신정", "none");
  const seol = lunarHoliday("seollal", y);
  if (seol !== null) {
    const rule = y >= 2014 ? "sunday" : "none";
    out.push({ n: seol - 1, name: "설날 전날", group: "설날", rule }, { n: seol, name: "설날", group: "설날", rule }, { n: seol + 1, name: "설날 다음 날", group: "설날", rule });
  }
  fixed(3, 1, "삼일절", y >= 2022 ? "weekend" : "none");
  if (y <= 2005) fixed(4, 5, "식목일", "none");
  if (y >= 2026) fixed(5, 1, "노동절", "weekend");
  fixed(5, 5, "어린이날", y >= 2014 ? "weekend" : "none");
  const buddha = lunarHoliday("buddha", y);
  if (buddha !== null) out.push({ n: buddha, name: "부처님 오신 날", group: "부처님 오신 날", rule: y >= 2023 ? "weekend" : "none" });
  fixed(6, 6, "현충일", "none");
  if (y <= 2007 || y >= 2026) fixed(7, 17, "제헌절", y >= 2026 ? "weekend" : "none");
  fixed(8, 15, "광복절", y >= 2021 ? "weekend" : "none");
  const chu = lunarHoliday("chuseok", y);
  if (chu !== null) {
    const rule = y >= 2014 ? "sunday" : "none";
    out.push({ n: chu - 1, name: "추석 전날", group: "추석", rule }, { n: chu, name: "추석", group: "추석", rule }, { n: chu + 1, name: "추석 다음 날", group: "추석", rule });
  }
  fixed(10, 3, "개천절", y >= 2021 ? "weekend" : "none");
  if (y <= 1990 || y >= 2013) fixed(10, 9, "한글날", y >= 2021 ? "weekend" : "none");
  fixed(12, 25, "성탄절", y >= 2023 ? "weekend" : "none");
  return out;
}
var cache2 = /* @__PURE__ */ new Map();
function publicHolidays(year, opts = {}) {
  var _a;
  let list = cache2.get(year);
  if (!list) {
    list = computeYear(year);
    cache2.set(year, list);
  }
  const extra = [];
  if (opts.knownExtraHolidays !== false) {
    for (const e of KNOWN_EXTRA_HOLIDAYS) if (e[0].startsWith(String(year))) extra.push(e);
  }
  for (const e of (_a = opts.extraHolidays) != null ? _a : []) {
    const [d, name] = typeof e === "string" ? [e, "휴일"] : e;
    if (d.startsWith(String(year))) extra.push([d, name]);
  }
  if (!extra.length) return list;
  const have = new Set(list.map((h) => h.date));
  const out = [...list];
  for (const [d, name] of extra) if (!have.has(d)) {
    out.push({ date: d, name, extra: true });
    have.add(d);
  }
  return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}
function computeYear(y) {
  var _a, _b;
  const base = baseHolidays(y);
  const taken = /* @__PURE__ */ new Set();
  for (const b of [...baseHolidays(y - 1), ...base, ...baseHolidays(y + 1)]) taken.add(b.n);
  const nextFree = (n) => {
    let k = n + 1;
    while (taken.has(k) || weekday(k) === 0 || weekday(k) === 6) k++;
    return k;
  };
  const groupEnd = /* @__PURE__ */ new Map();
  for (const b of base) groupEnd.set(b.group, Math.max((_a = groupEnd.get(b.group)) != null ? _a : -Infinity, b.n));
  const byDay = /* @__PURE__ */ new Map();
  for (const b of base) byDay.set(b.n, [...(_b = byDay.get(b.n)) != null ? _b : [], b]);
  const grants = [];
  for (const [n, hs] of byDay) {
    const wd = weekday(n);
    const eligible = hs.filter((b) => wd === 6 ? b.rule === "weekend" : b.rule !== "none");
    const lost = wd === 0 ? hs.length : wd === 6 ? eligible.length : hs.length - 1;
    for (let k = 0; k < Math.min(lost, eligible.length); k++) grants.push({ anchor: groupEnd.get(eligible[k].group), group: eligible[k].group });
  }
  grants.sort((a, b) => a.anchor - b.anchor);
  const out = base.map((b) => ({ date: iso(b.n), name: b.name }));
  for (const g of grants) {
    const s0 = nextFree(g.anchor);
    taken.add(s0);
    out.push({ date: iso(s0), name: `대체공휴일(${g.group})`, substitute: true });
  }
  return out.filter((h) => h.date.startsWith(String(y))).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}
var setCache = /* @__PURE__ */ new Map();
function offSet(y, opts) {
  var _a;
  const key = `${y}|${opts.knownExtraHolidays !== false}|${JSON.stringify((_a = opts.extraHolidays) != null ? _a : [])}`;
  let s = setCache.get(key);
  if (!s) {
    s = /* @__PURE__ */ new Set();
    for (const h of publicHolidays(y, opts)) {
      const [yy, mm, dd] = h.date.split("-").map(Number);
      s.add(dayNum(yy, mm, dd));
    }
    if (setCache.size > 200) setCache.clear();
    setCache.set(key, s);
  }
  return s;
}
function isHolidayDay(n, opts = {}) {
  return weekday(n) === 0 || offSet(ymd(n).y, opts).has(n);
}
function isBusinessDayNum(n, opts = {}) {
  const wd = weekday(n);
  return wd !== 0 && wd !== 6 && !offSet(ymd(n).y, opts).has(n);
}
function addBusinessDaysNum(n, k, opts = {}) {
  const step = k < 0 ? -1 : 1;
  let left = Math.abs(k);
  let x = n;
  while (left > 0) {
    x += step;
    if (isBusinessDayNum(x, opts)) left--;
  }
  return x;
}
function nextSubstitute(n, opts = {}, group2, inclusive = true) {
  for (let y = ymd(n).y; y <= ymd(n).y + 8; y++) {
    for (const h of publicHolidays(y, opts)) {
      if (!h.substitute || group2 && !h.name.includes(group2)) continue;
      const [yy, mm, dd] = h.date.split("-").map(Number);
      const hn = dayNum(yy, mm, dd);
      if (hn > n || inclusive && hn === n) return { n: hn, name: h.name };
    }
  }
  return null;
}
function nextHoliday(n, opts = {}) {
  for (let y = ymd(n).y; y <= ymd(n).y + 2; y++) {
    for (const h of publicHolidays(y, opts)) {
      const [yy, mm, dd] = h.date.split("-").map(Number);
      const hn = dayNum(yy, mm, dd);
      if (hn > n) return { n: hn, name: h.name };
    }
  }
  return null;
}

// src/recur.ts
var DAY_CODE = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
var WD_NAME = ["일", "월", "화", "수", "목", "금", "토"];
var ORD = ["", "첫째", "둘째", "셋째", "넷째", "다섯째"];
var wsOf = (n, s) => s.weekStart === "sunday" ? n - weekday(n) : n - (weekday(n) + 6) % 7;
function nthWeekdayMatches(n, wd, k) {
  if (weekday(n) !== wd) return false;
  const d = ymd(n);
  if (k > 0) return Math.ceil(d.d / 7) === k;
  return d.d + 7 > daysInMonth(d.y, d.m);
}
function monthDayMatches(n, v) {
  const d = ymd(n);
  return v === -1 ? d.d === daysInMonth(d.y, d.m) : d.d === v;
}
function dayMatches(s, n, d0) {
  var _a, _b, _c, _d, _e;
  const I = s.interval;
  const d = ymd(n);
  const a = ymd(d0);
  switch (s.freq) {
    case "DAILY":
      return (n - d0) % I === 0 && (!s.byDay || s.byDay.some((b) => b.wd === weekday(n)));
    case "WEEKLY": {
      const wk = Math.round((wsOf(n, s) - wsOf(d0, s)) / 7);
      if (wk % I !== 0) return false;
      return ((_a = s.byDay) != null ? _a : [{ wd: weekday(d0) }]).some((b) => b.wd === weekday(n));
    }
    case "MONTHLY": {
      const md = d.y * 12 + d.m - (a.y * 12 + a.m);
      if (md % I !== 0) return false;
      if (s.byDay) return s.byDay.some((b) => b.n ? nthWeekdayMatches(n, b.wd, b.n) : weekday(n) === b.wd);
      return ((_b = s.byMonthDay) != null ? _b : [a.d]).some((v) => monthDayMatches(n, v));
    }
    case "YEARLY": {
      if (s.lunar) {
        const l = solarToLunar(n);
        const l0 = solarToLunar(d0);
        if (!l || !l0 || (l.y - l0.y) % I !== 0) return false;
        if (l.m !== s.lunar.m || l.leap !== s.lunar.leap) return false;
        const len = (_c = lunarMonthLength(l.y, l.m, l.leap)) != null ? _c : 30;
        return l.d === Math.min(s.lunar.d === -1 ? len : s.lunar.d, len);
      }
      if ((d.y - a.y) % I !== 0) return false;
      if (!((_d = s.byMonth) != null ? _d : [a.m]).includes(d.m)) return false;
      if (s.byDay) return s.byDay.some((b) => b.n ? nthWeekdayMatches(n, b.wd, b.n) : weekday(n) === b.wd);
      return ((_e = s.byMonthDay) != null ? _e : [a.d]).some((v) => monthDayMatches(n, v));
    }
    default:
      return false;
  }
}
function firstDay(s, from, skipFrom = false) {
  const one = { ...s, interval: 1 };
  if (s.freq === "WEEKLY" && !s.byDay) one.byDay = [{ wd: weekday(from) }];
  for (let n = from + (skipFrom ? 1 : 0), k = 0; k < 366 * 40; n++, k++) if (dayMatches(one, n, from)) return n;
  return null;
}
function expand(s, start, tz, limit, after = -Infinity, until = Infinity) {
  var _a, _b;
  const out = [];
  const end = Math.min(until, (_a = s.until) != null ? _a : Infinity);
  const max = (_b = s.count) != null ? _b : Infinity;
  let made = 0;
  if (s.freq === "HOURLY" || s.freq === "MINUTELY") {
    const step = s.interval * (s.freq === "HOURLY" ? 36e5 : 6e4);
    for (let t = start; out.length < limit && made < max && t <= end; t += step, made++) if (t >= after) out.push(t);
    return out;
  }
  const w = toWall(start, tz);
  const d0 = dayNum(w.y, w.m, w.d);
  const at = (n) => {
    const d = ymd(n);
    return fromWall({ y: d.y, m: d.m, d: d.d, h: w.h, mi: w.mi, s: w.s, ms: 0 }, tz);
  };
  const spec = s.freq === "WEEKLY" && !s.byDay ? { ...s, byDay: [{ wd: weekday(d0) }] } : s;
  for (let n = d0, k = 0; out.length < limit && made < max && k < 366 * 200; n++, k++) {
    if (!dayMatches(spec, n, d0)) continue;
    const t = at(n);
    if (t > end) break;
    made++;
    if (t >= after) out.push(t);
  }
  return out;
}
function stamp(t, tz, utc) {
  const w = utc ? toWall(t, 0) : toWall(t, tz);
  const p = (n, k = 2) => String(n).padStart(k, "0");
  return `${p(w.y, 4)}${p(w.m)}${p(w.d)}T${p(w.h)}${p(w.mi)}${p(w.s)}${utc ? "Z" : ""}`;
}
function rruleOf(s, allDay, tz) {
  const parts = [];
  if (s.lunar) parts.push("RSCALE=DANGI");
  parts.push(`FREQ=${s.freq}`);
  if (s.interval > 1) parts.push(`INTERVAL=${s.interval}`);
  if (s.freq === "WEEKLY" && s.interval > 1) parts.push(`WKST=${s.weekStart === "sunday" ? "SU" : "MO"}`);
  if (s.byDay) parts.push(`BYDAY=${s.byDay.map((b) => {
    var _a;
    return `${(_a = b.n) != null ? _a : ""}${DAY_CODE[b.wd]}`;
  }).join(",")}`);
  if (s.lunar) {
    parts.push(`BYMONTH=${s.lunar.m}${s.lunar.leap ? "L" : ""}`, `BYMONTHDAY=${s.lunar.d}`);
    if (s.lunar.d === 30 || s.lunar.d === -1) parts.push("SKIP=BACKWARD");
  } else {
    if (s.byMonth) parts.push(`BYMONTH=${s.byMonth.join(",")}`);
    if (s.byMonthDay) parts.push(`BYMONTHDAY=${s.byMonthDay.join(",")}`);
  }
  if (s.top) parts.push("BYMINUTE=0");
  if (s.count) parts.push(`COUNT=${s.count}`);
  if (s.until !== void 0) {
    if (allDay) {
      const w = toWall(s.until, tz);
      parts.push(`UNTIL=${String(w.y).padStart(4, "0")}${String(w.m).padStart(2, "0")}${String(w.d).padStart(2, "0")}`);
    } else parts.push(`UNTIL=${stamp(s.until, tz, true)}`);
  }
  return parts.join(";");
}
function icalOf(s, start, allDay, tz) {
  let dt;
  if (allDay) dt = `DTSTART;VALUE=DATE:${stamp(start, tz, false).slice(0, 8)}`;
  else if (typeof tz === "string") dt = `DTSTART;TZID=${tz}:${stamp(start, tz, false)}`;
  else dt = `DTSTART:${stamp(start, tz, true)}`;
  return `${dt}
RRULE:${rruleOf(s, allDay, tz)}`;
}
function hmText(min) {
  const h = Math.floor(min / 60) % 24;
  const mi = min % 60;
  return `${h < 12 ? "오전" : "오후"} ${h % 12 === 0 ? 12 : h % 12}시${mi ? ` ${mi}분` : ""}`;
}
function daysText(byDay) {
  const set = byDay.map((b) => b.wd).sort((a, b) => (a + 6) % 7 - (b + 6) % 7);
  const key = set.join(",");
  if (key === "1,2,3,4,5") return "평일";
  if (key === "6,0") return "주말";
  if (set.length === 1) return `${WD_NAME[set[0]]}요일`;
  return set.map((d) => WD_NAME[d]).join("·") + "요일";
}
function describeRec(s, tz) {
  const I = s.interval;
  let t = "";
  switch (s.freq) {
    case "MINUTELY":
      t = `${I}분마다`;
      break;
    case "HOURLY":
      t = s.top ? "매시 정각" : I > 1 ? `${I}시간마다` : "매시간";
      break;
    case "DAILY":
      t = I === 2 ? "격일" : I > 1 ? `${I}일마다` : "매일";
      break;
    case "WEEKLY": {
      const days = s.byDay ? daysText(s.byDay) : "";
      if (I === 1 && (days === "평일" || days === "주말")) t = days === "평일" ? "평일" : "주말마다";
      else t = `${I === 2 ? "격주" : I > 1 ? `${I}주마다` : "매주"}${days ? " " + days : ""}`;
      break;
    }
    case "MONTHLY": {
      t = I === 2 ? "격월" : I > 1 ? `${I}개월마다` : "매달";
      if (s.byDay) t += " " + s.byDay.map((b) => {
        var _a;
        return `${b.n === -1 ? "마지막" : ORD[(_a = b.n) != null ? _a : 0]} ${WD_NAME[b.wd]}요일`;
      }).join("·");
      else if (s.byMonthDay) t += " " + s.byMonthDay.map((v) => v === -1 ? "말일" : `${v}일`).join("·");
      break;
    }
    case "YEARLY": {
      t = I > 1 ? `${I}년마다` : "매년";
      if (s.lunar) t += ` 음력 ${s.lunar.leap ? "윤" : ""}${s.lunar.m}월 ${s.lunar.d === -1 ? "그믐" : s.lunar.d + "일"}`;
      else {
        if (s.byMonth) t += ` ${s.byMonth.join("·")}월`;
        if (s.byDay) t += " " + s.byDay.map((b) => {
          var _a;
          return `${b.n === -1 ? "마지막" : ORD[(_a = b.n) != null ? _a : 0]} ${WD_NAME[b.wd]}요일`;
        }).join("·");
        else if (s.byMonthDay) t += " " + s.byMonthDay.map((v) => v === -1 ? "말일" : `${v}일`).join("·");
      }
    }
  }
  if (s.minute !== void 0 && s.freq !== "HOURLY" && s.freq !== "MINUTELY") t += " " + hmText(s.minute);
  if (s.count) t += `, ${s.count}번`;
  if (s.until !== void 0) {
    const w = toWall(s.until, tz);
    t += `, ${w.y}년 ${w.m}월 ${w.d}일까지`;
  }
  return t;
}

// src/resolve.ts
var DEFAULT_DAY_PARTS = {
  dawn: 5,
  morning: 8,
  am: 9,
  lunch: 12,
  day: 13,
  pm: 15,
  evening: 18,
  night: 21
};
var ParsedComponents = class {
  constructor(known, implied, tz) {
    __publicField(this, "known");
    __publicField(this, "implied");
    __publicField(this, "tz");
    this.known = known;
    this.implied = implied;
    Object.defineProperty(this, "tz", { value: tz, enumerable: false });
  }
  get(c) {
    var _a;
    return (_a = this.known[c]) != null ? _a : this.implied[c];
  }
  /** 문장에 적혀 있던 값인가 (추정이 아닌가) */
  isCertain(c) {
    return c in this.known;
  }
  date() {
    const g = (c) => {
      var _a;
      return (_a = this.get(c)) != null ? _a : 0;
    };
    return new Date(
      fromWall({ y: g("year"), m: g("month"), d: g("day"), h: g("hour"), mi: g("minute"), s: g("second"), ms: g("millisecond") }, this.tz)
    );
  }
  toJSON() {
    return { known: this.known, implied: this.implied, date: this.date().toISOString() };
  }
};
function catOf(a) {
  switch (a.t) {
    case "year":
      return "Y";
    case "month":
    case "relMonth":
      return "M";
    case "day":
      return "D";
    case "part":
      return "P";
    case "ymd":
      return "N";
    case "relDay":
      return "R";
    case "relWeek":
      return "K";
    case "weekday":
      return "W";
    case "weekend":
      return "E";
    case "holiday":
      return "H";
    case "wdParen":
      return "w";
    case "dur":
      return a.ms ? "U" : "V";
    case "dayPart":
      return "A";
    case "time":
      return "T";
    case "sameTime":
      return "S";
    case "now":
      return "Z";
    case "season":
      return "Q";
    case "nthWeek":
      return "X";
    case "edge":
      return "G";
    case "lunar":
      return "L";
    case "holidayRef":
      return "J";
    case "every":
      return "F";
    case "weekdays":
      return "B";
    case "count":
      return "C";
    default:
      return "";
  }
}
var ORDER = "YLMXDPQNRKWEBHJGVwATSZUFC";
var canon = (cats) => [...ORDER].filter((c) => cats.includes(c)).join("");
var TIME_CATS = /[ATSZU]/;
var BASE_SHAPES = ["", "Y", "M", "D", "HD", "ED", "YM", "MD", "YMD", "MP", "YMP", "YP", "P", "N", "R", "K", "KW", "KE", "E", "W", "H", "YH", "V", "Q", "YQ", "MX", "YMX", "MXW", "YMXW", "YG", "MG", "YMG", "HG", "YHG", "KG", "EG", "KEG", "QG", "YQG", "MXG", "YMXG", "RV", "LMD", "YLMD", "LN", "YLN", "J", "HJ"];
var DATE_SHAPES = [...BASE_SHAPES];
for (const v of ["N", "R", "MD", "YMD", "D"]) DATE_SHAPES.push(v + "W", v + "w", v + "Ww");
var REC_SHAPES = ["W", "E", "B", "D", "MD", "XW", "MXW", "H", "LMD"];
function canAdd(ex, a) {
  const c = catOf(a);
  if (!c || ex.cats.includes(c)) return false;
  const dur0 = (x) => x.t === "dur" && x.dir === 0;
  if (dur0(a) || ex.atoms.some(dur0)) return false;
  if (c === "C") return /[FB]/.test(ex.cats);
  const isDate = !TIME_CATS.test(c) && c !== "F";
  if (isDate && TIME_CATS.test(ex.cats)) return false;
  const next = canon(ex.cats + c);
  if (/[ZU]/.test(next) && next.length > 1) return false;
  if (next.includes("T") && next.includes("S")) return false;
  const d = next.replace(/[ATSZUFC]/g, "");
  if (/[FB]/.test(next)) return d === "" || REC_SHAPES.some((sh) => [...d].every((ch) => sh.includes(ch)));
  return DATE_SHAPES.some((sh) => [...d].every((ch) => sh.includes(ch)));
}
var JOIN_GAP = /^[\s,]*(?:(?:에|의|쯤|경|께|즈음|인)[\s,]*)?$/;
var ADJ_GAP = /^\s*$/;
function find(atoms, t) {
  return atoms.find((a) => a.t === t);
}
var WD_NAME2 = ["일", "월", "화", "수", "목", "금", "토"];
var SUB_GROUP = {
  seollal: "설날",
  chuseok: "추석",
  samiljeol: "삼일절",
  children: "어린이날",
  buddha: "부처님 오신 날",
  liberation: "광복절",
  foundation: "개천절",
  hangul: "한글날",
  christmas: "성탄절",
  labor: "노동절",
  constitution: "제헌절"
};
function pointOf(t, c, known) {
  const w = toWall(t, c.o.timezone);
  return { day: dayNum(w.y, w.m, w.d), min: w.h * 60 + w.mi, sec: w.s, ms: w.ms, known: new Set(known) };
}
function applyDur(c, dur, sign, base) {
  const w = base === void 0 ? c.w : toWall(base, c.o.timezone);
  if (dur.biz) {
    const b2 = ymd(addBusinessDaysNum(dayNum(w.y, w.m, w.d), sign * dur.d, c.o.holidayOpts));
    return fromWall({ y: b2.y, m: b2.m, d: b2.d, h: w.h, mi: w.mi, s: w.s, ms: w.ms }, c.o.timezone);
  }
  const a = addMonths(w.y, w.m, w.d, sign * (dur.y * 12 + dur.mo));
  const n = dayNum(a.y, a.m, a.d) + sign * dur.d;
  const b = ymd(n);
  return fromWall({ y: b.y, m: b.m, d: b.d, h: w.h, mi: w.mi, s: w.s, ms: w.ms }, c.o.timezone) + sign * dur.ms;
}
function hourOptions(T, dp, ampm, o) {
  if (T.noon) return { cands: [12], alts: [] };
  if (T.midnight) return { cands: [24], alts: [0], kind: "midnight" };
  const h = T.h;
  if (h === 0 || h >= 13) return { cands: [h], alts: [] };
  if (T.padded && !ampm && !dp) return { cands: [h], alts: [] };
  if (dp === "am") ampm = ampm || "am";
  if (dp === "pm") ampm = ampm || "pm";
  if (ampm === "am") return h === 12 ? { cands: [0], alts: [12], kind: "meridiem" } : { cands: [h], alts: [] };
  if (ampm === "pm") return { cands: [h === 12 ? 12 : h + 12], alts: [] };
  switch (dp) {
    case "dawn":
      return { cands: [h === 12 ? 0 : h], alts: [] };
    case "morning":
      return { cands: [h], alts: [] };
    case "lunch":
      return { cands: [h >= 10 ? h : h + 12], alts: [] };
    case "day":
      return { cands: [h >= 8 ? h : h + 12], alts: [] };
    case "evening":
      return { cands: [h === 12 ? 24 : h + 12], alts: [] };
    case "night":
      if (h === 12) return { cands: [24], alts: [] };
      if (h <= 5) return { cands: [h + 24], alts: [h], kind: "nightHour" };
      return { cands: [h + 12], alts: [] };
  }
  if (o.meridiem === "am") return { cands: [h % 12], alts: [] };
  if (o.meridiem === "pm") return { cands: [h % 12 + 12], alts: [] };
  if (o.meridiem === "24h") return { cands: [h], alts: [] };
  if (h <= 6) return { cands: [h + 12], alts: [h], kind: "meridiem" };
  if (h <= 11) return { cands: [h, h + 12], alts: [], kind: "meridiem" };
  return { cands: [12, 24], alts: [], kind: "meridiem" };
}
function hm(min) {
  const m = (min % 1440 + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mi = m % 60;
  const ap = h < 12 ? "오전" : "오후";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${ap} ${h12}시${mi ? ` ${mi}분` : ""}`;
}
function resolveExpr(ex, c, anchorDay, anchorMin, inh) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t;
  const o = c.o;
  const at = ex.atoms;
  const today = c.today;
  const amb = [];
  const tags = [];
  const known = /* @__PURE__ */ new Set();
  const ymdK = () => {
    known.add("year");
    known.add("month");
    known.add("day");
  };
  const ws = (n, start2 = o.weekStart) => start2 === "sunday" ? n - weekday(n) : n - (weekday(n) + 6) % 7;
  const wo = (v, start2 = o.weekStart) => start2 === "sunday" ? v : (v + 6) % 7;
  const forward = o.forward || !!inh;
  const Z = find(at, "now");
  const dur = find(at, "dur");
  const T = find(at, "time");
  const A = find(at, "dayPart");
  const S = find(at, "sameTime");
  if (Z) {
    const p = pointOf(o.ref, c, ["year", "month", "day", "hour", "minute", "second"]);
    return { start: p, amb, tags: ["now"] };
  }
  let base;
  if (dur == null ? void 0 : dur.event) {
    const a = (_a = o.anchors[dur.event]) != null ? _a : o.anchors[dur.event + "일"];
    if (a !== void 0) base = typeof a === "number" ? a : a.getTime();
    else if (o.eventRelative === "skip") return null;
    else amb.push({ kind: "eventRelative", message: `"${dur.event}" 기준 기간인데 그 날짜를 몰라 지금부터로 계산했어요`, alts: [] });
    tags.push("eventRelative", `event:${dur.event}`);
  } else if (dur == null ? void 0 : dur.policy) {
    if (o.eventRelative === "skip") return null;
    amb.push({ kind: "eventRelative", message: "무엇을 기준으로 한 기간인지 문장에 없어 지금부터로 계산했어요", alts: [] });
    tags.push("eventRelative");
  }
  if (dur && (dur.ms || !T && !S) && !A) {
    if (dur.dir === 0) return null;
    const full = ["year", "month", "day", "hour", "minute"];
    if (dur.within) {
      const start2 = pointOf(base != null ? base : o.ref, c, full);
      const end2 = pointOf(applyDur(c, dur, 1, base), c, dur.biz ? ["year", "month", "day"] : full);
      return { start: start2, end: end2, amb, tags: [...tags, "duration", "within", ...dur.biz ? ["businessDays"] : []] };
    }
    const t = applyDur(c, dur, dur.dir, base);
    if (dur.ms) return { start: pointOf(t, c, full), amb, tags: [...tags, "duration"] };
    if (dur.biz) {
      const w2 = toWall(t, o.timezone);
      return { start: pointOf(t, c, ["year", "month", "day"]), amb, tags: [...tags, "duration", "businessDays"], ym: { y: w2.y, m: w2.m } };
    }
    const k = dur.d ? ["year", "month", "day"] : dur.mo ? ["year", "month"] : ["year"];
    const p = pointOf(t, c, k);
    const w = toWall(t, o.timezone);
    return { start: p, amb, tags: [...tags, "duration"], ym: { y: w.y, m: w.m } };
  }
  let day;
  let endDay;
  let fixed = false;
  let later = false;
  let refTime = false;
  let lateNight = false;
  let wValidate;
  let ym;
  const N = find(at, "ymd");
  const H = find(at, "holiday");
  const R = find(at, "relDay");
  const K = find(at, "relWeek");
  const W = find(at, "weekday");
  const E = find(at, "weekend");
  const Y = find(at, "year");
  const Mo = find(at, "month");
  const RM = find(at, "relMonth");
  const D = find(at, "day");
  const P = find(at, "part");
  const wp = find(at, "wdParen");
  const Q = find(at, "season");
  const L = find(at, "lunar");
  const J = find(at, "holidayRef");
  const X = find(at, "nthWeek");
  const yearOf = (a) => a.rel ? c.w.y + a.v : a.v;
  const flagPast = (lit, rolledTo) => {
    if (!inh && anchorDay - lit > 0 && anchorDay - lit <= 30) {
      amb.push({
        kind: "past",
        message: `이미 지난 날짜라 ${rolledTo}로 읽었어요`,
        alts: [{ day: lit, min: 720, sec: 0, ms: 0, known: new Set(known) }]
      });
    }
  };
  if (J) {
    const hopts = o.holidayOpts;
    let r;
    if (J.kind === "substitute") r = nextSubstitute(today, hopts, H ? SUB_GROUP[H.key] : void 0);
    else if (J.kind === "next") r = nextHoliday(today, hopts);
    else r = { n: addBusinessDaysNum(today, 1, hopts), name: "영업일" };
    if (!r) return null;
    day = r.n;
    ymdK();
    fixed = true;
    tags.push(J.kind === "nextBusiness" ? "businessDays" : "holiday");
    if (J.kind === "substitute") tags.push("substitute");
  } else if (L || (Mo == null ? void 0 : Mo.leap) && D) {
    const lm = (_b = Mo == null ? void 0 : Mo.v) != null ? _b : N == null ? void 0 : N.m;
    const ld = (_c = D == null ? void 0 : D.v) != null ? _c : N == null ? void 0 : N.d;
    if (lm === void 0 || ld === void 0) return null;
    const leap = !!(Mo == null ? void 0 : Mo.leap);
    const conv = (yy2) => {
      const len = lunarMonthLength(yy2, lm, leap);
      if (len === null) return null;
      const dd = ld === -1 ? len : Math.min(ld, len);
      const n = lunarToSolar(yy2, lm, dd, leap);
      return n === null ? null : [n, ld > len];
    };
    let yy = Y ? yearOf(Y) : (_e = (_d = solarToLunar(today)) == null ? void 0 : _d.y) != null ? _e : c.w.y;
    let r = conv(yy);
    if (!Y) for (let k = 0; k < 60 && (r === null || forward && r[0] < anchorDay); k++) r = conv(++yy);
    if (!r) return null;
    day = r[0];
    if (r[1]) amb.push({ kind: "lunarShortMonth", message: `음력 ${yy}년 ${leap ? "윤" : ""}${lm}월은 29일까지라 29일로 읽었어요`, alts: [{ day: day + 1, min: 720, sec: 0, ms: 0, known: /* @__PURE__ */ new Set(["year", "month", "day"]) }] });
    known.add("month");
    known.add("day");
    if (Y) known.add("year");
    fixed = true;
    tags.push("lunar");
  } else if (dur && !dur.ms) {
    if (dur.dir === 0) return null;
    const t = applyDur(c, dur, dur.dir, base);
    const w = toWall(t, o.timezone);
    day = dayNum(w.y, w.m, w.d);
    ymdK();
    fixed = true;
    tags.push("duration");
  } else if (N && N.abs !== void 0) {
    return { start: pointOf(N.abs, c, ["year", "month", "day", "hour", "minute", "second"]), amb, tags: ["iso"] };
  } else if (N) {
    if (N.y) {
      day = dayNum(N.y, N.m, N.d);
      ymdK();
    } else {
      known.add("month");
      known.add("day");
      let y = (_g = (_f = inh == null ? void 0 : inh.ym) == null ? void 0 : _f.y) != null ? _g : c.w.y;
      let n = dayNum(y, N.m, Math.min(N.d, daysInMonth(y, N.m)));
      if (forward && n < anchorDay) {
        const lit = n;
        y++;
        n = dayNum(y, N.m, Math.min(N.d, daysInMonth(y, N.m)));
        flagPast(lit, "내년");
      }
      day = n;
    }
    fixed = true;
    if (W) wValidate = W.v;
  } else if (H && !D) {
    const span = (yy) => {
      const n = holidayDay(H.key, yy);
      if (n === null) return null;
      if (H.long) return [n - 1, n + 1];
      const s0 = n + (H.shift || 0);
      return [s0, s0];
    };
    const y = Y ? yearOf(Y) : (_i = (_h = inh == null ? void 0 : inh.ym) == null ? void 0 : _h.y) != null ? _i : c.w.y;
    let sp = span(y);
    if (!sp) return null;
    if (!Y && forward && sp[1] < anchorDay) {
      sp = span(y + 1);
      if (!sp) return null;
    }
    day = sp[0];
    if (sp[1] !== sp[0]) endDay = sp[1];
    known.add("month");
    known.add("day");
    if (Y) known.add("year");
    fixed = true;
    tags.push("holiday", `holiday:${H.key}`);
  } else if (R) {
    day = today + R.v;
    ymdK();
    if (R.later) later = true;
    else fixed = true;
    if (R.typo) amb.push({ kind: "typo", message: `"${R.typo}"를 "${R.typo.replace("래", "레")}"로 읽었어요`, alts: [] });
    if (R.v >= 1 && R.v <= 2 && c.w.h < 5) lateNight = true;
    if (W) wValidate = W.v;
    tags.push("relativeDay");
  } else if (K) {
    const base2 = ws(today) + 7 * K.v;
    if (W) {
      day = base2 + wo(W.v);
      ymdK();
      known.add("weekday");
      if (W.v === 0) {
        const other = o.weekStart === "sunday" ? "monday" : "sunday";
        const alt = ws(today, other) + 7 * K.v + wo(0, other);
        if (alt !== day)
          amb.push({
            kind: "weekStart",
            message: `한 주를 ${o.weekStart === "sunday" ? "일" : "월"}요일부터로 보고 읽었어요`,
            alts: [{ day: alt, min: 720, sec: 0, ms: 0, known: new Set(known) }]
          });
      }
    } else if (E) {
      day = base2 + wo(6);
      endDay = day + 1;
      ymdK();
      tags.push("weekend");
    } else if (S) {
      day = today + 7 * K.v;
      ymdK();
    } else {
      day = base2;
      endDay = base2 + 6;
      tags.push("week");
    }
    fixed = true;
  } else if (Q) {
    const m1 = [3, 6, 9, 12][Q.v];
    const sStart = (yy2) => dayNum(yy2, m1, 1);
    const sEnd = (yy2) => Q.v === 3 ? dayNum(yy2 + 1, 2, daysInMonth(yy2 + 1, 2)) : dayNum(yy2, m1 + 2, daysInMonth(yy2, m1 + 2));
    let yy;
    if (Y) yy = yearOf(Y);
    else {
      const occ = [-2, -1, 0, 1].map((k) => c.w.y + k);
      const cur = occ.find((x) => sStart(x) <= today && today <= sEnd(x));
      const upcoming = occ.find((x) => sStart(x) > today);
      const past = [...occ].reverse().find((x) => sEnd(x) < today);
      yy = Q.mod === "last" ? past : Q.mod === "next" ? upcoming : cur != null ? cur : upcoming;
    }
    day = sStart(yy);
    endDay = sEnd(yy);
    if (Y) known.add("year");
    fixed = true;
    tags.push("season");
  } else if (E && !D) {
    if (E.v !== void 0) day = ws(today) + 7 * E.v + wo(6);
    else {
      const wd = weekday(today);
      if (wd === 6) day = today;
      else if (wd === 0) {
        day = forward ? today + 6 : today - 1;
        amb.push({
          kind: "weekend",
          message: forward ? "오늘이 일요일이라 다음 주말로 읽었어요" : "오늘이 일요일이라 이번 주말로 읽었어요",
          alts: [{ day: forward ? today - 1 : today + 6, min: 720, sec: 0, ms: 0, known: /* @__PURE__ */ new Set(["year", "month", "day"]) }]
        });
      } else day = ws(today) + wo(6);
    }
    endDay = day + 1;
    ymdK();
    fixed = true;
    tags.push("weekend");
  } else if (W && !(Y || Mo || RM || D || P)) {
    const v = W.v;
    const wdT = weekday(today);
    const coming = today + ((v - wdT + 7) % 7 || 7);
    const nextWeekDay = ws(today) + 7 + wo(v);
    switch (W.mod) {
      case "this":
        day = ws(today) + wo(v);
        break;
      case "last":
        day = today - ((wdT - v + 7) % 7 || 7);
        break;
      case "coming":
        day = coming;
        break;
      case "next":
        day = o.nextWeekday === "nextWeek" ? nextWeekDay : coming;
        if (coming !== nextWeekDay)
          amb.push({
            kind: "nextWeekday",
            message: o.nextWeekday === "nextWeek" ? `"다음 ${WD_NAME2[v]}요일"을 다음 주 ${WD_NAME2[v]}요일로 읽었어요` : `"다음 ${WD_NAME2[v]}요일"을 가장 가까운 ${WD_NAME2[v]}요일로 읽었어요`,
            alts: [{ day: o.nextWeekday === "nextWeek" ? coming : nextWeekDay, min: 720, sec: 0, ms: 0, known: /* @__PURE__ */ new Set(["year", "month", "day"]) }]
          });
        break;
      default:
        if (forward) {
          const base2 = inh ? anchorDay : today;
          const delta = (v - weekday(base2) + 7) % 7;
          day = base2 + delta;
          if (!inh && delta === 0 && !T && !A)
            amb.push({
              kind: "sameWeekday",
              message: `오늘이 ${WD_NAME2[v]}요일이라 오늘로 읽었어요`,
              alts: [{ day: day + 7, min: 720, sec: 0, ms: 0, known: /* @__PURE__ */ new Set(["year", "month", "day"]) }]
            });
        } else day = ws(today) + wo(v);
    }
    ymdK();
    known.add("weekday");
    fixed = true;
    tags.push("weekday");
  } else if (Y || Mo || RM || D || P) {
    let y = Y ? yearOf(Y) : void 0;
    let m;
    if (Y) known.add("year");
    if (RM) {
      const a = addMonths(c.w.y, c.w.m, 1, RM.v);
      y = a.y;
      m = a.m;
      known.add("year");
      known.add("month");
    } else if (Mo) {
      m = Mo.v;
      known.add("month");
    } else if ((P == null ? void 0 : P.standalone) === "month") {
      y = y != null ? y : c.w.y;
      m = c.w.m;
    }
    if (X && m !== void 0) {
      const nth = (yy2) => {
        const dim = daysInMonth(yy2, m);
        if (W) {
          let d;
          if (X.n > 0) {
            d = 1 + (W.v - weekday(dayNum(yy2, m, 1)) + 7) % 7 + 7 * (X.n - 1);
            if (d > dim) return null;
          } else d = dim - (weekday(dayNum(yy2, m, dim)) - W.v + 7) % 7;
          return [dayNum(yy2, m, d), void 0];
        }
        const pivot = X.n > 0 ? dayNum(yy2, m, 1) + 7 * (X.n - 1) : dayNum(yy2, m, dim);
        if (X.n > 0 && pivot > dayNum(yy2, m, dim)) return null;
        return [ws(pivot), ws(pivot) + 6];
      };
      let yy = y != null ? y : c.w.y;
      let r = nth(yy);
      if (r && y === void 0 && !RM && forward && ((_j = r[1]) != null ? _j : r[0]) < anchorDay) r = nth(++yy);
      if (!r) return null;
      day = r[0];
      endDay = r[1];
      if (W) {
        ymdK();
        known.add("weekday");
      } else tags.push("week");
      fixed = true;
    } else if (D) {
      known.add("day");
      if (W) wValidate = W.v;
      if (m === void 0) {
        const y0 = (_l = y != null ? y : (_k = inh == null ? void 0 : inh.ym) == null ? void 0 : _k.y) != null ? _l : c.w.y;
        const m0 = (_n = (_m = inh == null ? void 0 : inh.ym) == null ? void 0 : _m.m) != null ? _n : c.w.m;
        if (inh == null ? void 0 : inh.ym) {
          known.add("month");
          if (inh.start.known.has("year")) known.add("year");
        }
        if (D.v === -1) day = dayNum(y0, m0, daysInMonth(y0, m0));
        else if (D.mod === "last") {
          for (let k = 0; k < 14 && day === void 0; k++) {
            const a = addMonths(y0, m0, 1, -k);
            if (D.v <= daysInMonth(a.y, a.m) && dayNum(a.y, a.m, D.v) < today) day = dayNum(a.y, a.m, D.v);
          }
          if (day === void 0) return null;
        } else {
          for (let k = 0; k < 14 && day === void 0; k++) {
            const a = addMonths(y0, m0, 1, k);
            if (D.v > daysInMonth(a.y, a.m)) continue;
            const n = dayNum(a.y, a.m, D.v);
            if (!forward || Y || n >= anchorDay) {
              if (k > 0 && D.v <= daysInMonth(y0, m0)) flagPast(dayNum(y0, m0, D.v), "다음 달");
              day = n;
            }
          }
          if (day === void 0) return null;
        }
      } else {
        const explicitYear = y !== void 0;
        let yy = (_p = y != null ? y : (_o = inh == null ? void 0 : inh.ym) == null ? void 0 : _o.y) != null ? _p : c.w.y;
        const dd = D.v === -1 ? daysInMonth(yy, m) : D.v;
        if (dd > daysInMonth(yy, m)) {
          if (!(m === 2 && dd === 29)) return null;
          if (explicitYear) return null;
          while (daysInMonth(yy, 2) < 29) yy++;
        }
        let n = dayNum(yy, m, dd);
        if (!explicitYear && forward && n < anchorDay) {
          const lit = n;
          yy++;
          if (dd > daysInMonth(yy, m)) while (daysInMonth(yy, 2) < 29) yy++;
          n = dayNum(yy, m, D.v === -1 ? daysInMonth(yy, m) : dd);
          flagPast(lit, "내년");
        }
        day = n;
      }
      fixed = true;
    } else if (m !== void 0) {
      let yy = (_r = y != null ? y : (_q = inh == null ? void 0 : inh.ym) == null ? void 0 : _q.y) != null ? _r : c.w.y;
      if (y === void 0 && forward && dayNum(yy, m, daysInMonth(yy, m)) < anchorDay) yy++;
      const last = daysInMonth(yy, m);
      if (P && P.standalone !== "year") {
        const [a, b] = P.v === "early" ? [1, 10] : P.v === "mid" ? [11, 20] : [21, last];
        day = dayNum(yy, m, a);
        endDay = dayNum(yy, m, b);
        tags.push("partOfMonth");
      } else {
        day = dayNum(yy, m, 1);
        endDay = dayNum(yy, m, last);
        tags.push("month");
      }
      fixed = true;
    } else if (y !== void 0 || (P == null ? void 0 : P.standalone) === "year") {
      const yy = y != null ? y : c.w.y;
      if (P) {
        const [ma, mb] = P.v === "early" ? [1, 1] : P.v === "mid" ? [6, 8] : [12, 12];
        day = dayNum(yy, ma, 1);
        endDay = dayNum(yy, mb, daysInMonth(yy, mb));
        tags.push("partOfYear");
      } else {
        day = dayNum(yy, 1, 1);
        endDay = dayNum(yy, 12, 31);
        tags.push("year");
      }
      fixed = true;
    } else return null;
  } else if (inh) {
    day = inh.start.day;
    for (const k of ["year", "month", "day"]) if (inh.start.known.has(k)) known.add(k);
  }
  if (wp) wValidate = wp.v;
  const G = find(at, "edge");
  if (G && day !== void 0) {
    if (G.v === "last" && endDay !== void 0) day = endDay;
    endDay = void 0;
    ymdK();
  }
  let min;
  let sec = 0;
  if (T) {
    const ownDate = /[YLMXDPQNRKWEHJGV]/.test(ex.cats);
    const inheritMer = !!inh && !A && !T.ampm && !ownDate && !!(inh.dayPart || inh.ampm);
    const dp = (_s = A == null ? void 0 : A.v) != null ? _s : inheritMer ? inh.dayPart : void 0;
    const ap = (_t = T.ampm) != null ? _t : inheritMer ? inh.ampm : void 0;
    let opt = hourOptions(T, dp, ap, o);
    if (inheritMer && !T.noon && !T.midnight && T.h >= 1 && T.h <= 12) {
      const extra = T.h === 12 ? [12, 24] : [T.h, T.h + 12];
      opt = { cands: [.../* @__PURE__ */ new Set([...opt.cands, ...extra])], alts: [] };
    }
    const offs = T.before ? -T.mi : T.mi;
    const toMin = (h) => h * 60 + offs;
    let chosen;
    if (day !== void 0 && fixed) {
      chosen = opt.cands[0];
      min = toMin(chosen);
    } else {
      const base2 = later ? today : day != null ? day : today;
      const anchorAbs = inh ? anchorDay * 1440 + anchorMin : forward || later ? today * 1440 + c.nowMin : -Infinity;
      let best = Infinity;
      chosen = opt.cands[0];
      if (anchorAbs === -Infinity) best = base2 * 1440 + toMin(chosen);
      else {
        for (const h of opt.cands)
          for (const k of [-1, 0, 1, 2]) {
            const abs2 = (base2 + k) * 1440 + toMin(h);
            if (abs2 >= anchorAbs && abs2 < best) {
              best = abs2;
              chosen = h;
            }
          }
      }
      min = toMin(chosen);
      day = Math.round((best - min) / 1440);
    }
    known.add("hour");
    known.add("minute");
    if (T.sec !== void 0) {
      sec = T.sec;
      known.add("second");
    }
    if (opt.kind) {
      const others = [...opt.cands, ...opt.alts].filter((h) => h !== chosen);
      let message = "";
      if (opt.kind === "meridiem")
        message = T.ampm || dp === "am" ? '"오전 12시"를 밤 12시(0시)로 읽었어요' : `오전·오후가 없어 ${hm(toMin(chosen))}로 읽었어요`;
      else if (opt.kind === "midnight") message = '"자정"을 그날 밤 12시(다음 날 0시)로 읽었어요';
      else if (opt.kind === "nightHour") message = `"밤 ${T.h}시"를 다음 날 새벽 ${T.h}시로 읽었어요`;
      amb.push({
        kind: opt.kind,
        message,
        alts: others.map((h) => ({ day, min: toMin(h), sec: 0, ms: 0, known: new Set(known) }))
      });
    }
  } else if (A) {
    if (day === void 0) {
      if (!o.loneDayParts) return null;
      day = today;
      ymdK();
      for (const k of ["year", "month", "day"]) known.delete(k);
    }
    min = o.dayParts[A.v] * 60;
    tags.push("dayPart");
  } else if (S) {
    if (day === void 0) return null;
    min = c.w.h * 60 + c.w.mi;
    known.add("hour");
    known.add("minute");
  } else {
    if (day === void 0) return null;
    if (later) return null;
    if (refTime) {
      min = c.w.h * 60 + c.w.mi;
      sec = c.w.s;
    } else min = 720;
  }
  if (R && R.v === 0 && (A == null ? void 0 : A.v) === "dawn" && o.forward && day * 1440 + min < today * 1440 + c.nowMin && c.w.h >= 12) {
    amb.push({ kind: "dawn", message: '"오늘 새벽"을 다가오는 새벽(내일 새벽)으로 읽었어요', alts: [{ day, min, sec, ms: 0, known: new Set(known) }] });
    day = day + 1;
  }
  const start = { day, min, sec, ms: 0, known };
  if (lateNight) {
    amb.push({
      kind: "lateNight",
      message: `자정이 지난 시각이라 "${R.v === 1 ? "내일" : "모레"}"이 하루 앞을 뜻할 수도 있어요`,
      alts: [{ ...start, day: start.day - 1, known: new Set(known) }]
    });
  }
  if (wValidate !== void 0) {
    known.add("weekday");
    const actual = weekday(normDay(start));
    if (actual !== wValidate) {
      const d = ymd(normDay(start));
      const alt = normDay(start) + (wValidate - actual + 7) % 7;
      amb.push({
        kind: "weekdayMismatch",
        message: `${d.m}월 ${d.d}일은 ${WD_NAME2[actual]}요일이에요 (적힌 요일: ${WD_NAME2[wValidate]})`,
        alts: [{ ...start, day: alt - (normDay(start) - start.day), known: new Set(known) }]
      });
    }
  }
  let end;
  if (endDay !== void 0) end = { day: endDay, min: T || A || S ? min : 720, sec: 0, ms: 0, known: new Set(known) };
  const sd = ymd(normDay(start));
  ym = { y: sd.y, m: sd.m };
  const res = { start, end, amb, tags, ym };
  if (A) res.dayPart = A.v;
  else if ((inh == null ? void 0 : inh.dayPart) && T && !T.ampm) res.dayPart = inh.dayPart;
  if (T == null ? void 0 : T.ampm) res.ampm = T.ampm;
  void refTime;
  return res;
}
function normDay(p) {
  return p.day + Math.floor(p.min / 1440);
}
function abs(p) {
  return p.day * 1440 + p.min;
}
function toComponents(p, tz) {
  const day = p.day + Math.floor(p.min / 1440);
  const min = (p.min % 1440 + 1440) % 1440;
  const d = ymd(day);
  const vals = {
    year: d.y,
    month: d.m,
    day: d.d,
    weekday: weekday(day),
    hour: Math.floor(min / 60),
    minute: min % 60,
    second: p.sec,
    millisecond: p.ms
  };
  const known = {};
  const implied = {};
  for (const k of Object.keys(vals)) {
    if (p.known.has(k)) known[k] = vals[k];
    else implied[k] = vals[k];
  }
  return new ParsedComponents(known, implied, tz);
}
function group(atoms, s) {
  const items = [];
  let cur = null;
  for (const a of atoms) {
    if (a.t === "conn") {
      items.push({ kind: "conn", a });
      cur = null;
      continue;
    }
    if (cur && JOIN_GAP.test(s.slice(cur.e, a.s)) && canAdd(cur, a)) {
      cur.atoms.push(a);
      cur.cats += catOf(a);
      cur.e = a.e;
    } else {
      cur = { atoms: [a], cats: catOf(a), s: a.s, e: a.e };
      items.push({ kind: "expr", ex: cur });
    }
  }
  return items;
}
function weak(ex, o) {
  const c = canon(ex.cats);
  if (/[FB]/.test(c)) {
    const F = find(ex.atoms, "every");
    if (F && (F.freq === "HOURLY" || F.freq === "MINUTELY" || F.explicit)) return false;
    if (!F) return !c.includes("T");
    return !/[WEBDXHLMAT]/.test(c);
  }
  if (c === "C") return true;
  if (c === "Z") return !o.now;
  const H = find(ex.atoms, "holiday");
  if ((H == null ? void 0 : H.attributive) && (c === "H" || c === "YH") && o.holidayModifiers !== "keep") return true;
  const E = find(ex.atoms, "weekend");
  if ((E == null ? void 0 : E.attributive) && c === "E") return true;
  const J = find(ex.atoms, "holidayRef");
  if ((J == null ? void 0 : J.attributive) && c === "J") return true;
  if (c === "A") return !o.loneDayParts;
  if (c === "S" || c === "w" || c === "" || c === "AS") return true;
  if (c === "R" && ex.atoms.some((a) => a.t === "relDay" && a.later)) return true;
  const dur = find(ex.atoms, "dur");
  if (dur && dur.dir === 0) return true;
  return false;
}
var LIST_GAP = /^\s*(?:,|또는|혹은|이나|나|와|과|랑|이랑|아니면|및|하고)?\s*,?\s*$/;
function inheritFromList(prev, ex, s) {
  if (!prev || !LIST_GAP.test(s.slice(prev.e, ex.s))) return ex;
  const c = canon(ex.cats).replace(/[ATS]/g, "");
  const W = find(ex.atoms, "weekday");
  if (c === "W" && W && !W.mod) {
    const K = find(prev.atoms, "relWeek");
    if (K) return { ...ex, atoms: [K, ...ex.atoms], cats: "K" + ex.cats };
  }
  if (c === "D") {
    const M = prev.atoms.find((a) => a.t === "month" || a.t === "relMonth");
    const Y = find(prev.atoms, "year");
    if (M) {
      const add = Y ? [Y, M] : [M];
      return { ...ex, atoms: [...add, ...ex.atoms], cats: add.map(catOf).join("") + ex.cats };
    }
  }
  return ex;
}
function sameDate(a, b) {
  return a.get("year") === b.get("year") && a.get("month") === b.get("month") && a.get("day") === b.get("day");
}
var ROLE = { from: "from", until: "until", after: "after", before: "before" };
function resolveAll(atoms, s, o) {
  var _a, _b, _c, _d;
  const w = toWall(o.ref, o.timezone);
  const c = { o, w, today: dayNum(w.y, w.m, w.d), nowMin: w.h * 60 + w.mi };
  const items = group(atoms, s);
  const out = [];
  const spans = [];
  const isRec = (ex) => /[FB]/.test(ex.cats);
  let prevEx = null;
  for (let k = 0; k < items.length; k++) {
    const it = items[k];
    if (it.kind !== "expr") continue;
    const e1 = inheritFromList(prevEx, it.ex, s);
    prevEx = it.ex;
    let e2 = null;
    let durEnd = null;
    let role;
    let endPos = e1.e;
    let skip = 0;
    const c1 = items[k + 1];
    if (c1 && c1.kind === "conn" && ADJ_GAP.test(s.slice(e1.e, c1.a.s))) {
      const n2 = items[k + 2];
      const v = c1.a.v;
      const recWdRange = isRec(e1) && n2 && n2.kind === "expr" && canon(n2.ex.cats) === "W" && (v === "range" || v === "from") && ADJ_GAP.test(s.slice(c1.a.e, n2.ex.s));
      if (recWdRange && n2.kind === "expr") {
        const W1 = find(e1.atoms, "weekday");
        const W2 = find(n2.ex.atoms, "weekday");
        if (W1 && !W1.list) {
          const list = [];
          for (let d = W1.v; ; d = (d + 1) % 7) {
            list.push(d);
            if (d === W2.v || list.length > 7) break;
          }
          W1.list = list;
          const c3 = items[k + 3];
          const until = !!c3 && c3.kind === "conn" && c3.a.v === "until" && ADJ_GAP.test(s.slice(n2.ex.e, c3.a.s));
          endPos = n2.ex.e;
          k += until ? 3 : 2;
        }
      } else if ((v === "range" || v === "from" || v === "fromIf") && n2 && n2.kind === "expr" && !isRec(n2.ex) && ADJ_GAP.test(s.slice(c1.a.e, n2.ex.s)) && (!isRec(e1) || /^[AT]+$/.test(canon(n2.ex.cats)))) {
        const c3 = items[k + 3];
        const until = !!c3 && c3.kind === "conn" && c3.a.v === "until" && ADJ_GAP.test(s.slice(n2.ex.e, c3.a.s));
        const d2 = find(n2.ex.atoms, "dur");
        if (d2 && d2.dir === 0 && n2.ex.atoms.length === 1 && v !== "fromIf") {
          durEnd = d2;
          endPos = n2.ex.e;
          k += 2;
        } else if ((v !== "fromIf" || until) && !find(n2.ex.atoms, "dur") && !find(n2.ex.atoms, "now")) {
          e2 = n2.ex;
          endPos = n2.ex.e;
          skip = until ? 3 : 2;
        }
      }
      if (!e2 && !durEnd && endPos === e1.e) {
        role = ROLE[v];
        if (role) k += 1;
      }
    }
    if (!e2 && !durEnd && weak(e1, o)) {
      const sd = find(e1.atoms, "dur");
      if ((sd == null ? void 0 : sd.span) && e1.atoms.length === 1) spans.push({ s: e1.s, e: e1.e, dur: sd });
      continue;
    }
    const r1 = isRec(e1) ? resolveRec(e1, c) : resolveExpr(e1, c, c.today, c.nowMin);
    if (!r1) continue;
    let end = r1.end;
    const amb = r1.amb;
    const tags = [...r1.tags];
    if (e2) {
      const starts = [r1.start];
      const timeOnly = !/[YLMXDPQNRKWEHJGVw]/.test(e1.cats);
      const mer = r1.amb.find((a) => a.kind === "meridiem");
      if (timeOnly) {
        if (mer) starts.push(...mer.alts);
        for (const p of [...starts]) starts.push({ ...p, day: p.day - 1, known: new Set(p.known) });
      }
      const nowAbs = c.today * 1440 + c.nowMin;
      let best = null;
      for (const st of starts) {
        const r2 = resolveExpr(e2, c, normDay(st), (st.min % 1440 + 1440) % 1440, { ...r1, start: st });
        if (!r2) continue;
        const en = (_a = r2.end) != null ? _a : r2.start;
        const span = abs(en) - abs(st);
        if (timeOnly && span < 0) continue;
        if (timeOnly && o.forward && st !== r1.start && abs(en) < nowAbs) continue;
        if (!best || span >= 0 && (best.span < 0 || span < best.span || span === best.span && abs(st) < abs(best.st))) best = { st, r2, en, span };
      }
      if (best && best.span > 350 * 1440 && best.span < 366 * 1440 && !find(e2.atoms, "year") && !find(e1.atoms, "year")) best = null;
      if (best && best.span >= 0) {
        k += skip;
        if (best.st !== r1.start) {
          if (mer) mer.alts = [r1.start, ...mer.alts.filter((p) => abs(p) % 1440 !== abs(best.st) % 1440)];
          r1.start = best.st;
        }
        end = best.en;
        for (const a of best.r2.amb) if (a.kind !== "meridiem" && a.kind !== "past") amb.push(a);
        tags.push("range");
      } else {
        endPos = e1.e;
        const c1x = items[k + 1];
        if (c1x && c1x.kind === "conn" && ROLE[c1x.a.v]) {
          role = ROLE[c1x.a.v];
          k += 1;
        }
      }
    } else if (durEnd) {
      const st = toComponents(r1.start, o.timezone).date().getTime();
      const sw = toWall(st, o.timezone);
      const a = addMonths(sw.y, sw.m, sw.d, durEnd.y * 12 + durEnd.mo);
      const wholeDays = !r1.start.known.has("hour") && !durEnd.ms;
      const n = dayNum(a.y, a.m, a.d) + durEnd.d - (wholeDays ? 1 : 0);
      const b = ymd(n);
      const t = fromWall({ y: b.y, m: b.m, d: b.d, h: sw.h, mi: sw.mi, s: sw.s, ms: sw.ms }, o.timezone) + durEnd.ms;
      end = pointOf(t, c, [...r1.start.known]);
      tags.push("range", "duration");
    }
    if (tags.includes("within")) role = "within";
    if (end && abs(end) < abs(r1.start) && !tags.includes("range")) end = void 0;
    const W0 = find(e1.atoms, "weekday");
    out.push({
      ...r1.rec ? { ex: e1, res: r1, endRes: end } : {},
      ...canon(e1.cats) === "W" && W0 && !W0.mod && !W0.list && !e2 ? { loneWd: W0.v } : {},
      s: e1.s,
      e: endPos,
      r: {
        start: toComponents(r1.start, o.timezone),
        end: end ? toComponents(end, o.timezone) : void 0,
        role,
        ambiguities: amb.map((a) => ({ kind: a.kind, message: a.message, alternatives: a.alts.map((p) => toComponents(p, o.timezone).date()) })),
        tags: [...new Set(tags)]
      }
    });
  }
  const BOUND_GAP = /^\s*(?:까지|부터|에서부터|전까지)?[\s,]*$/;
  const drop = /* @__PURE__ */ new Set();
  for (let i = 0; i < out.length; i++) {
    const x = out[i];
    if (!((_b = x.res) == null ? void 0 : _b.rec)) continue;
    const spec = x.res.rec;
    let fromDay;
    let untilComp;
    let span;
    const take = (y, gap) => {
      var _a2, _b2;
      if (!y || ((_a2 = y.res) == null ? void 0 : _a2.rec) || drop.has(y) || !BOUND_GAP.test(gap)) return;
      if (y.r.role === "until") {
        untilComp = (_b2 = y.r.end) != null ? _b2 : y.r.start;
      } else if (y.r.role === "from") fromDay = toDay(y.r.start);
      else return;
      drop.add(y);
      x.s = Math.min(x.s, y.s);
      x.e = Math.max(x.e, y.e);
    };
    take(out[i - 1], out[i - 1] ? s.slice(out[i - 1].e, x.s) : "");
    take(out[i + 1], out[i + 1] ? s.slice(x.e, out[i + 1].s) : "");
    const nx = out[i + 1];
    if (!untilComp && nx && !drop.has(nx) && nx.r.role === "until" && !((_c = nx.res) == null ? void 0 : _c.rec) && /^\s*[가-힣]{1,6}\s*,?\s*$/.test(s.slice(x.e, nx.s))) {
      const cand = (_d = nx.r.end) != null ? _d : nx.r.start;
      const startMs0 = toComponents(x.res.start, o.timezone).date().getTime();
      const second = expand(spec, startMs0, o.timezone, 2)[1];
      if (second !== void 0 && cand.date().getTime() >= second) {
        untilComp = cand;
        drop.add(nx);
        x.e = nx.e;
      }
    }
    for (const sp of spans) {
      if (sp.e <= x.s && BOUND_GAP.test(s.slice(sp.e, x.s)) || sp.s >= x.e && BOUND_GAP.test(s.slice(x.e, sp.s))) {
        span = sp.dur;
        x.s = Math.min(x.s, sp.s);
        x.e = Math.max(x.e, sp.e);
      }
    }
    let res = x.res;
    if (fromDay !== void 0) {
      const again = resolveRec(x.ex, c, fromDay);
      if (again) {
        const shift = again.start.day - res.start.day;
        res = again;
        if (x.endRes) x.endRes = { ...x.endRes, day: x.endRes.day + shift };
      }
    }
    const startMs = toComponents(res.start, o.timezone).date().getTime();
    if (untilComp) {
      if (untilComp.isCertain("hour")) spec.until = untilComp.date().getTime();
      else {
        const wy = { y: untilComp.get("year"), m: untilComp.get("month"), d: untilComp.get("day"), h: 23, mi: 59, s: 59, ms: 0 };
        spec.until = fromWall(wy, o.timezone);
      }
    } else if (span) {
      const sw = toWall(startMs, o.timezone);
      const a = addMonths(sw.y, sw.m, sw.d, span.y * 12 + span.mo);
      const b = ymd(dayNum(a.y, a.m, a.d) + span.d);
      if (spec.minute === void 0 && !span.ms) {
        const lastDay = ymd(dayNum(b.y, b.m, b.d) - 1);
        spec.until = fromWall({ y: lastDay.y, m: lastDay.m, d: lastDay.d, h: 23, mi: 59, s: 59, ms: 0 }, o.timezone);
      } else spec.until = fromWall({ y: b.y, m: b.m, d: b.d, h: sw.h, mi: sw.mi, s: sw.s, ms: 0 }, o.timezone) + span.ms - 1;
    }
    res.rec = spec;
    const allDay = spec.minute === void 0 && spec.freq !== "HOURLY" && spec.freq !== "MINUTELY";
    const rec = buildRecurrence(spec, startMs, allDay, o.timezone);
    if (x.endRes && normDay(x.endRes) === normDay(res.start) && spec.minute !== void 0) rec.text = rec.text.replace(hm(spec.minute), `${hm(spec.minute)}~${hm(x.endRes.min).replace(/^(오전|오후) /, (m0) => hm(spec.minute).startsWith(m0.trim()) ? "" : m0)}`);
    x.r = {
      ...x.r,
      start: toComponents(res.start, o.timezone),
      end: x.endRes ? toComponents(x.endRes, o.timezone) : void 0,
      recurrence: rec
    };
  }
  const merged = [];
  for (const x of out) {
    if (drop.has(x)) continue;
    const p = merged[merged.length - 1];
    if (p && x.loneWd !== void 0 && !p.r.end && !p.r.recurrence && p.r.start.isCertain("day") && /^\s*(?:은|는|이|가)?\s*$/.test(s.slice(p.e, x.s))) {
      const actual = p.r.start.get("weekday");
      if (actual !== x.loneWd)
        p.r.ambiguities.push({
          kind: "weekdayMismatch",
          message: `${p.r.start.get("month")}월 ${p.r.start.get("day")}일은 ${WD_NAME2[actual]}요일이에요 (적힌 요일: ${WD_NAME2[x.loneWd]})`,
          alternatives: []
        });
      p.e = x.e;
      continue;
    }
    if (!x.r.recurrence && !(p == null ? void 0 : p.r.recurrence) && p && !p.r.end && !x.r.end && !p.r.role && /^\s*[(（]?\s*$/.test(s.slice(p.e, x.s)) && sameDate(p.r.start, x.r.start) && !(p.r.start.isCertain("hour") && x.r.start.isCertain("hour"))) {
      const main = x.r.start.isCertain("hour") ? x.r : p.r;
      merged[merged.length - 1] = {
        s: p.s,
        e: /[(（]/.test(s.slice(p.e, x.s)) && /^\s*[)）]/.test(s.slice(x.e)) ? x.e + s.slice(x.e).search(/[)）]/) + 1 : x.e,
        r: { ...main, role: x.r.role, ambiguities: [...p.r.ambiguities, ...x.r.ambiguities], tags: [.../* @__PURE__ */ new Set([...p.r.tags, ...x.r.tags])] }
      };
    } else merged.push(x);
  }
  return merged.map(({ s: a, e: b, r }) => ({ s: a, e: b, r }));
}
function toDay(c) {
  return dayNum(c.get("year"), c.get("month"), c.get("day"));
}
var REC_DATA = /* @__PURE__ */ new WeakMap();
function occurrences(r, opts = {}) {
  var _a, _b, _c;
  const data = r.recurrence && REC_DATA.get(r.recurrence);
  if (!data) return [];
  return expand(data.spec, data.start, data.tz, (_a = opts.limit) != null ? _a : 10, (_b = opts.after) == null ? void 0 : _b.getTime(), (_c = opts.until) == null ? void 0 : _c.getTime()).map((t) => new Date(t));
}
var DAY_CODE2 = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
function buildRecurrence(spec, start, allDay, tz) {
  const r = {
    freq: spec.freq,
    interval: spec.interval,
    calendar: spec.lunar ? "dangi" : "gregorian",
    rrule: rruleOf(spec, allDay, tz),
    ical: icalOf(spec, start, allDay, tz),
    text: describeRec(spec, tz)
  };
  if (spec.byDay) r.byDay = spec.byDay.map((b) => {
    var _a;
    return `${(_a = b.n) != null ? _a : ""}${DAY_CODE2[b.wd]}`;
  });
  if (spec.lunar) {
    r.byMonth = [spec.lunar.leap ? `${spec.lunar.m}L` : spec.lunar.m];
    r.byMonthDay = [spec.lunar.d];
  } else {
    if (spec.byMonth) r.byMonth = spec.byMonth;
    if (spec.byMonthDay) r.byMonthDay = spec.byMonthDay;
  }
  if (spec.count) r.count = spec.count;
  if (spec.until !== void 0) r.until = new Date(spec.until);
  REC_DATA.set(r, { spec, start, tz });
  return r;
}
function resolveRec(ex, c, fromDay) {
  var _a, _b, _c, _d;
  const o = c.o;
  const at = ex.atoms;
  const today = c.today;
  const F = find(at, "every");
  const B = find(at, "weekdays");
  const W = find(at, "weekday");
  const E = find(at, "weekend");
  const D = find(at, "day");
  const Mo = find(at, "month");
  const X = find(at, "nthWeek");
  const H = find(at, "holiday");
  const L = find(at, "lunar");
  const T = find(at, "time");
  const A = find(at, "dayPart");
  const C = find(at, "count");
  const amb = [];
  const freq0 = (_a = F == null ? void 0 : F.freq) != null ? _a : W || E || B ? "WEEKLY" : H ? "YEARLY" : D ? "MONTHLY" : "DAILY";
  const spec = { freq: freq0, interval: (_b = F == null ? void 0 : F.interval) != null ? _b : 1, weekStart: o.weekStart };
  if (F == null ? void 0 : F.top) spec.top = true;
  if (C) spec.count = C.v;
  const wds = W ? (_c = W.list) != null ? _c : [W.v] : E ? [6, 0] : B ? [1, 2, 3, 4, 5] : void 0;
  switch (spec.freq) {
    case "DAILY":
      if (wds) {
        spec.freq = "WEEKLY";
        spec.byDay = wds.map((wd) => ({ wd }));
      }
      break;
    case "WEEKLY":
      if (wds) spec.byDay = wds.map((wd) => ({ wd }));
      break;
    case "MONTHLY":
      if (X && W) spec.byDay = [{ wd: W.v, n: X.n }];
      else if (D) spec.byMonthDay = (_d = D.list) != null ? _d : [D.v];
      else if (wds) spec.byDay = wds.map((wd) => ({ wd }));
      else spec.byMonthDay = [c.w.d];
      break;
    case "YEARLY":
      if ((L || (Mo == null ? void 0 : Mo.leap)) && Mo && D) spec.lunar = { m: Mo.v, d: D.v, leap: !!Mo.leap };
      else if (H) {
        const def = HOLIDAYS[H.key];
        if (def.fixed) {
          spec.byMonth = [def.fixed[0]];
          spec.byMonthDay = [def.fixed[1] + (H.shift || 0)];
        } else {
          const [lm, ld] = LUNAR_MD_OF(def.lunar);
          spec.lunar = { m: lm, d: ld + (def.offset || 0) + (H.shift || 0), leap: false };
        }
      } else if (Mo && X && W) {
        spec.byMonth = [Mo.v];
        spec.byDay = [{ wd: W.v, n: X.n }];
      } else if (Mo && D) {
        spec.byMonth = [Mo.v];
        spec.byMonthDay = [D.v];
      } else {
        spec.byMonth = [c.w.m];
        spec.byMonthDay = [c.w.d];
      }
      break;
  }
  const known = /* @__PURE__ */ new Set();
  let minute;
  if (T) {
    const opt = hourOptions(T, A == null ? void 0 : A.v, T.ampm, o);
    const h = opt.cands[0];
    minute = h * 60 + (T.before ? -T.mi : T.mi);
    known.add("hour");
    known.add("minute");
    if (opt.kind === "meridiem" && !T.ampm)
      amb.push({ kind: "meridiem", message: `오전·오후가 없어 ${hm(minute)}로 읽었어요`, alts: [...opt.cands, ...opt.alts].filter((x) => x !== h).map((x) => ({ day: today, min: x * 60 + T.mi, sec: 0, ms: 0, known: new Set(known) })) });
  } else if (A) minute = o.dayParts[A.v] * 60;
  if (minute !== void 0 && minute >= 1440 && spec.byDay && (spec.freq === "WEEKLY" || spec.freq === "DAILY")) {
    spec.byDay = spec.byDay.map((b) => ({ ...b, wd: (b.wd + 1) % 7 }));
  }
  if (minute !== void 0) minute = (minute % 1440 + 1440) % 1440;
  spec.minute = minute;
  let start;
  if (spec.freq === "HOURLY" || spec.freq === "MINUTELY") {
    const step = spec.interval * (spec.freq === "HOURLY" ? 36e5 : 6e4);
    let t;
    if (spec.top) {
      const w = c.w;
      t = fromWall({ ...w, mi: 0, s: 0, ms: 0 }, o.timezone) + 36e5;
    } else t = o.ref + step;
    start = pointOf(t, c, ["year", "month", "day", "hour", "minute"]);
  } else {
    const from = fromDay != null ? fromDay : today;
    let n = firstDay(spec, from);
    if (n !== null && n === today && fromDay === void 0 && minute !== void 0 && minute < c.nowMin) n = firstDay(spec, from, true);
    if (n === null) return null;
    if (spec.freq === "WEEKLY" && !spec.byDay) spec.byDay = [{ wd: weekday(n) }];
    if (W) known.add("weekday");
    start = { day: n, min: minute != null ? minute : 720, sec: 0, ms: 0, known };
  }
  const sd = ymd(normDay(start));
  return { start, amb, tags: ["recurring"], rec: spec, ym: { y: sd.y, m: sd.m } };
}

// src/describe.ts
var WD2 = ["일", "월", "화", "수", "목", "금", "토"];
function timeText(c) {
  var _a, _b;
  const h = (_a = c.get("hour")) != null ? _a : 0;
  const mi = (_b = c.get("minute")) != null ? _b : 0;
  const ap = h < 12 ? "오전" : "오후";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${ap} ${h12}시${mi ? ` ${mi}분` : ""}`;
}
function dateText(c, refYear2, year) {
  const y = c.get("year");
  const showYear = year === "always" || year !== "never" && y !== refYear2;
  return `${showYear ? `${y}년 ` : ""}${c.get("month")}월 ${c.get("day")}일 (${WD2[c.get("weekday")]})`;
}
function sameDay(a, b) {
  return a.get("year") === b.get("year") && a.get("month") === b.get("month") && a.get("day") === b.get("day");
}
function describe(r, opts = {}) {
  var _a, _b, _c;
  const result = "start" in r ? r : null;
  const start = result ? result.start : r;
  const end = result == null ? void 0 : result.end;
  const ref = (_b = (_a = opts.ref) != null ? _a : result == null ? void 0 : result.ref) != null ? _b : /* @__PURE__ */ new Date();
  const refYear2 = toWall(ref.getTime(), (_c = opts.timezone) != null ? _c : "Asia/Seoul").y;
  const hasTime = (c) => c.isCertain("hour") || "hour" in c.known;
  const one = (c) => dateText(c, refYear2, opts.year) + (hasTime(c) ? ` ${timeText(c)}` : "");
  if (result == null ? void 0 : result.recurrence) return `${result.recurrence.text} (첫 번째: ${dateText(start, refYear2, opts.year)})`;
  if (!end) return one(start);
  if (sameDay(start, end) && hasTime(start) && hasTime(end)) return `${dateText(start, refYear2, opts.year)} ${timeText(start)} ~ ${timeText(end)}`;
  return `${one(start)} ~ ${one(end)}`;
}

// src/calendar-api.ts
function toDay2(date, tz) {
  if (typeof date === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!m) throw new RangeError(`날짜 형식은 YYYY-MM-DD: ${date}`);
    return dayNum(+m[1], +m[2], +m[3]);
  }
  const w = toWall(date.getTime(), tz);
  return dayNum(w.y, w.m, w.d);
}
function isHoliday(date, opts = {}) {
  var _a;
  return isHolidayDay(toDay2(date, (_a = opts.timezone) != null ? _a : "Asia/Seoul"), opts);
}
function isBusinessDay(date, opts = {}) {
  var _a;
  return isBusinessDayNum(toDay2(date, (_a = opts.timezone) != null ? _a : "Asia/Seoul"), opts);
}
function addBusinessDays(date, n, opts = {}) {
  var _a;
  const tz = (_a = opts.timezone) != null ? _a : "Asia/Seoul";
  const w = toWall(date.getTime(), tz);
  const d = ymd(addBusinessDaysNum(dayNum(w.y, w.m, w.d), n, opts));
  return new Date(fromWall({ ...w, y: d.y, m: d.m, d: d.d }, tz));
}
function toLunar(date, opts = {}) {
  var _a;
  const l = solarToLunar(toDay2(date, (_a = opts.timezone) != null ? _a : "Asia/Seoul"));
  return l ? { year: l.y, month: l.m, day: l.d, leap: l.leap } : null;
}
function fromLunar(year, month, day, opts = {}) {
  var _a;
  const n = lunarToSolar(year, month, day, !!opts.leap);
  if (n === null) return null;
  const d = ymd(n);
  return new Date(fromWall({ y: d.y, m: d.m, d: d.d, h: 12, mi: 0, s: 0, ms: 0 }, (_a = opts.timezone) != null ? _a : "Asia/Seoul"));
}

// src/index.ts
var VERSION = "0.3.1";
function resolveOptions(o) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k;
  const ref = o.ref === void 0 ? Date.now() : typeof o.ref === "number" ? o.ref : o.ref.getTime();
  if (!Number.isFinite(ref)) throw new RangeError("ref가 올바른 시각이 아니에요");
  const timezone = (_a = o.timezone) != null ? _a : "Asia/Seoul";
  checkTimeZone(timezone);
  return {
    ref,
    timezone,
    forward: (_b = o.forward) != null ? _b : true,
    meridiem: (_c = o.meridiem) != null ? _c : "auto",
    nextWeekday: (_d = o.nextWeekday) != null ? _d : "nearest",
    weekStart: (_e = o.weekStart) != null ? _e : "monday",
    holidays: (_f = o.holidays) != null ? _f : true,
    loneDayParts: (_g = o.loneDayParts) != null ? _g : false,
    dayParts: { ...DEFAULT_DAY_PARTS, ...o.dayParts },
    holidayOpts: { extraHolidays: o.extraHolidays, knownExtraHolidays: o.knownExtraHolidays },
    anchors: (_h = o.anchors) != null ? _h : {},
    eventRelative: (_i = o.eventRelative) != null ? _i : "skip",
    holidayModifiers: (_j = o.holidayModifiers) != null ? _j : "skip",
    now: (_k = o.now) != null ? _k : false
  };
}
function args(ref, options) {
  if (ref instanceof Date || typeof ref === "number") return { ...options, ref };
  return { ...ref, ...options };
}
function parse(text, ref, options) {
  if (typeof text !== "string") throw new TypeError("text는 문자열이어야 해요");
  const po = args(ref, options);
  const o = resolveOptions(po);
  if (!text) return [];
  const { text: norm, map } = normalizeText(text);
  const atoms = tokenize(norm, { holidays: o.holidays, titles: po.titles, exclude: po.exclude, refYear: toWall(o.ref, o.timezone).y });
  if (!atoms.length) return [];
  const refDate = new Date(o.ref);
  return resolveAll(atoms, norm, o).map(({ s, e, r }) => {
    const index = map ? map[s] : s;
    const end = map ? map[e] : e;
    const result = {
      index,
      text: text.slice(index, end),
      ref: refDate,
      ...r,
      date() {
        return this.start.date();
      }
    };
    if (!result.role) delete result.role;
    if (!result.end) delete result.end;
    if (!result.recurrence) delete result.recurrence;
    return result;
  });
}
function parseDate(text, ref, options) {
  const r = parse(text, ref, options);
  return r.length ? r[0].start.date() : null;
}
function createParser(defaults = {}) {
  return {
    parse: (text, options) => parse(text, { ...defaults, ...options }),
    parseDate: (text, options) => parseDate(text, { ...defaults, ...options })
  };
}
export {
  HOLIDAYS,
  KNOWN_EXTRA_HOLIDAYS,
  ParsedComponents,
  VERSION,
  addBusinessDays,
  createParser,
  describe,
  fromLunar,
  holidayDay,
  isBusinessDay,
  isHoliday,
  occurrences,
  parse,
  parseDate,
  publicHolidays,
  toLunar
};
