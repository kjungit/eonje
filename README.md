# eonje (언제)

[![npm](https://img.shields.io/npm/v/eonje-date?color=5eead4&label=npm)](https://www.npmjs.com/package/eonje-date)
[![downloads](https://img.shields.io/npm/dm/eonje-date?color=5eead4)](https://www.npmjs.com/package/eonje-date)
[![ci](https://github.com/kjungit/eonje/actions/workflows/ci.yml/badge.svg)](https://github.com/kjungit/eonje/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/eonje-date?color=5eead4)](LICENSE)

한국어 문장에서 날짜·시간 표현을 찾아 실제 날짜로 바꾸는 라이브러리. 의존성 없음, TypeScript.

**[직접 입력해 보기 → eonje-eta.vercel.app](https://eonje-eta.vercel.app)**

```ts
import { parse, parseDate, describe, occurrences } from 'eonje-date';

parseDate('내일 오후 3시');            // Date

const [r] = parse('다음 주 화요일까지 보고서 제출해 주세요');
r.text;            // '다음 주 화요일'
r.role;            // 'until'
describe(r);       // '12월 29일 (화)'

const [t] = parse('3시에 보자');
t.start.get('hour');              // 15
t.ambiguities[0].message;         // '오전·오후가 없어 오후 3시로 읽었어요'
t.ambiguities[0].alternatives;    // [오전 3시 Date]

const [w] = parse('매주 월수금 오후 7시');
w.recurrence.rrule;               // 'FREQ=WEEKLY;BYDAY=MO,WE,FR'
occurrences(w, { limit: 3 });     // 다음 세 번의 Date

parseDate('음력 3월 5일');          // 다가오는 음력 3월 5일의 양력 Date
parseDate('3영업일 후');            // 주말·공휴일·대체공휴일을 건너뛴 날
```

> English: Korean natural-language date/time parser ("내일 오후 3시", "다음 주 금요일", "25일부터 27일까지", "추석 연휴"). Zero dependencies. chrono-node–compatible result shape plus Korean-specific `ambiguities`. Defaults to Asia/Seoul regardless of server TZ.

## 왜 필요한가

- 영어권 표준인 [chrono-node](https://github.com/wanasit/chrono)에는 한국어가 없다 (2.10.3 기준: ar, de, en, es, fi, fr, id, it, ja, nl, pt, ru, sv, uk, vi, zh).
- 직접 만들면 아래 함정을 하나씩 밟는다. 이 라이브러리는 이것들을 처리하고 표현 약 600개와 실사용 문장(KLUE)으로 테스트한다.

| 함정 | 예 | eonje |
| --- | --- | --- |
| 서버 시간대 | 서버가 UTC면 "내일 오전 9시"가 9시간 어긋남 | 기본 Asia/Seoul. 서버 TZ와 무관 (UTC·LA·인도·채텀에서 같은 결과 확인) |
| 오전·오후 생략 | "3시에 보자" | 오후 3시로 읽고 **모호하다고 알려 줌** + 다른 해석. "03시", "05:30"처럼 0을 붙이면 24시간제 그대로 |
| 밤 12시·자정 | "오늘 밤 12시" | 다음 날 0시 |
| 밤 1시 | "금요일 밤 1시" | 토요일 1시 + 모호함 표시 |
| 자정 넘어 "내일" | 새벽 1시 반에 "내일" | 달력대로 읽고 "하루 앞일 수도" 표시 |
| 주 계산 | "이번 주 일요일" | 월요일 시작 (옵션) + 모호함 표시 |
| 고유어·한자어 숫자 | "열두 시 반", "세 시 십오 분", "십이월 이십오일" | 지원 |
| "3시 10분 전" | 2시 50분 | 지원 |
| 구어·흔한 오타 | 낼, 담주, 담달, 토욜, 모래(→모레) | 지원 (모래는 시간·까지·부터가 붙을 때만, 오타 표시) |
| 음력 | 설날, 추석, "음력 3월 5일", "윤6월 3일", "3월 5일(음)" | 2000~2061년 음력 표 내장(모든 날 Intl과 대조) + 그 밖은 Intl |
| 반복 일정 | "매주 월수금 오후 7시", "격주 화요일", "매달 첫째 월요일", "매년 음력 3월 5일" | RRULE(RFC 5545, 음력은 RFC 7529) + 실제 날짜 펼치기 |
| 공휴일 | 대체공휴일, 노동절·제헌절(2026~), 선거일 | 「관공서의 공휴일에 관한 규정」대로 계산, "3영업일 후" |
| 다른 사건 기준 | "구매 후 14일 이내", "출발 3일 전" | 지금 기준으로 계산하지 않음. 기준을 주면(`anchors`) 그것으로 |
| 범위 | "오후 3~5시", "9:00~18:00", "밤 11시부터 새벽 2시까지" | 시작·끝을 함께 맞춤 |
| 날짜가 아닌 말 | 모래 놀이, 오늘날, 3시리즈, 한시도, 주말농장, 3/4 지점, 10초 만에, 추석 선물, 주말 요금, 내일을 향해 쏴라, 『내일』 | 걸러냄 |

## 설치

```sh
npm i eonje-date
```

npm 패키지 이름은 `eonje-date`다 (`eonje`는 npm의 이름 유사도 규칙으로 쓸 수 없다).

ESM·CommonJS 둘 다, Node 18+ 와 브라우저. 타입 선언 포함.

## API

### `parse(text, ref?, options?) → ParsedResult[]`

문장 속 날짜·시간 표현을 모두 찾는다. `ref`는 기준 시각(Date·숫자) 또는 옵션 객체.

```ts
interface ParsedResult {
  index: number;            // 원문 위치
  text: string;             // 찾은 원문 ("까지" 같은 조사는 빼고)
  ref: Date;
  start: ParsedComponents;
  end?: ParsedComponents;   // 범위 ("25일부터 27일까지", "다음 주", "추석 연휴")
  role?: 'from' | 'until' | 'before' | 'after' | 'within';  // ~부터, ~까지, ~전, ~이후, ~이내
  ambiguities: Ambiguity[]; // 비어 있으면 확실
  tags: string[];           // 'relativeDay', 'weekday', 'holiday', 'holiday:chuseok', 'range', 'duration', 'now' …
  date(): Date;
}

class ParsedComponents {
  known;    // 문장에 적힌 값 { year, month, day, weekday, hour, minute, second }
  implied;  // 추정한 값
  get(c): number | undefined;
  isCertain(c): boolean;    // 예: isCertain('hour')가 false면 "하루 종일" 일정으로
  date(): Date;
}

interface Ambiguity {
  kind: 'frequency' | 'meridiem' | 'midnight' | 'nightHour' | 'lateNight' | 'dawn' | 'nextWeekday'
      | 'sameWeekday' | 'weekStart' | 'weekend' | 'past' | 'typo' | 'weekdayMismatch';
  message: string;          // 사용자에게 바로 보여 줄 수 있는 한국어
  alternatives: Date[];     // 다른 해석
}
```

결과 모양은 chrono-node와 같다 (`index`, `text`, `start.get()`, `isCertain()`, `date()`). 날짜만 있으면 시간은 정오로 추정한다 (chrono-node와 같음, `isCertain('hour') === false`).

### `parseDate(text, ref?, options?) → Date | null`

첫 번째 결과의 시작 시각.

### `describe(result, options?) → string`

확인 화면용 한국어: `'12월 23일 (수) 오후 3시'`, `'12월 22일 (화) 오후 3시 ~ 오후 5시'`. 기준 시각과 해가 다르면 연도를 붙인다.

### `createParser(defaults)`

옵션을 고정한 `{ parse, parseDate }`.

### 반복 일정: `result.recurrence`, `occurrences(result, { limit?, after?, until? })`

반복 표현이면 `start`는 첫 번째 일정이고 `recurrence`가 붙는다.

```ts
const [r] = parse('매주 월요일 오전 9시, 3월 말까지');
r.recurrence;
// {
//   freq: 'WEEKLY', interval: 1, byDay: ['MO'], until: Date, calendar: 'gregorian',
//   rrule: 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20270331T145959Z',
//   ical: 'DTSTART;TZID=Asia/Seoul:20261228T090000\nRRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20270331T145959Z',
//   text: '매주 월요일 오전 9시, 2027년 3월 31일까지',
// }
occurrences(r, { limit: 5 });   // Date[]
```

| 표현 | RRULE |
| --- | --- |
| 매일 아침 7시, 아침마다 | `FREQ=DAILY` |
| 매주 월요일, 월요일마다, 매주 월수금, 월요일과 목요일마다 | `FREQ=WEEKLY;BYDAY=…` |
| 평일 오전 9시, 주말마다, 매주 월요일부터 금요일까지 | `BYDAY=MO,TU,WE,TH,FR` / `SA,SU` |
| 격주 화요일, 2주마다, 3일마다, 이틀마다, 격월 | `INTERVAL=n` |
| 매달 15일, 매월 말일, 매달 1일과 15일 | `FREQ=MONTHLY;BYMONTHDAY=…` (말일은 -1) |
| 매달 첫째 월요일, 매월 마지막 주 금요일 | `BYDAY=1MO`, `-1FR` |
| 매년 3월 1일, 매년 크리스마스, 매년 5월 둘째 주 일요일 | `FREQ=YEARLY;…` |
| 매년 추석, 매년 음력 3월 5일 | `RSCALE=DANGI;FREQ=YEARLY;BYMONTH=…` (RFC 7529) |
| 2시간마다, 30분마다, 매시 정각 | `FREQ=HOURLY` / `MINUTELY` |
| 매일 9시와 18시, 매일 아침 8시·저녁 8시, 매주 월요일 10시와 15시 | `BYHOUR=9,18;BYMINUTE=0` + `times` |
| …공휴일 제외, (공휴일 제외), 공휴일 빼고, 주말 제외 | `except: ['holidays']` (RRULE에는 없음. `occurrences()`가 건너뜀) |
| 주 3회, 일주일에 세 번, 월 2회, 하루 3번 (`frequency: true`일 때만) | `FREQ=WEEKLY` + `timesPerPeriod: 3` |
| …10번, 총 5회 / …3월 말까지, 1월 31일까지 매일… / 4주 동안 매주… / 다음 주부터 매주… | `COUNT` / `UNTIL` / 시작일 |

양력 규칙은 rrule.js로 펼친 날짜와 같은지 테스트한다. 음력 규칙(RSCALE)을 모르는 캘린더 앱이 많으니, 그런 곳에는 `occurrences()`로 펼친 날짜를 넣는다.

RRULE로 다 나타낼 수 없는 경우가 셋 있다. 이때는 아래 필드와 `occurrences()`를 쓴다.

```ts
const [a] = parse('매일 9시와 18시 30분');      // 분이 다른 시각들
a.recurrence.times;                             // ['09:00', '18:30'] (rrule에는 시각이 없다)

const [b] = parse('매주 금요일 오전 9시, 공휴일 제외');
b.recurrence.except;                            // ['holidays']
occurrences(b, { limit: 3 });                   // 성탄절·신정을 건너뛴 금요일들

const [c] = parse('주 3회 운동', { frequency: true });
c.recurrence.timesPerPeriod;                    // 3 (freq: 'WEEKLY'). 요일이 없어 occurrences(c)는 []
```

"매일 운동해요"처럼 빈도만 말한 문장은 반복 일정으로 잡지 않는다. "주 3회", "일주일에 한 번"처럼 횟수만 있는 말은 `frequency: true`로 켤 때만 읽는다.

### 달력 도구

```ts
publicHolidays(2027);            // [{ date: '2027-01-01', name: '신정' }, …, { date: '2027-02-09', name: '대체공휴일(설날)', substitute: true }, …]
isHoliday('2026-10-05');         // true (개천절 대체공휴일)
isBusinessDay('2026-12-24');     // true
addBusinessDays(new Date(), 3);  // 영업일 3일 뒤
toLunar('2026-12-22');           // { year: 2026, month: 11, day: 14, leap: false }
fromLunar(2026, 8, 15);          // 2026-09-25 정오 (서울)
```

공휴일 규칙 (2026년 개정 반영): 설·추석 연휴는 일요일이나 다른 공휴일과 겹치면, 어린이날·국경일·부처님 오신 날·성탄절·노동절·제헌절은 토요일까지 겹치면 다음 첫 평일이 대체공휴일. 신정·현충일·선거일은 대체공휴일 없음. 선거일·임시공휴일은 2014~2026년 확인된 것만 들어 있으니, 새로 정해지면 `extraHolidays`로 더한다.

## 옵션

| 옵션 | 기본값 | 설명 |
| --- | --- | --- |
| `ref` | 지금 | 기준 시각 |
| `timezone` | `'Asia/Seoul'` | IANA 이름 또는 분 단위 오프셋 (`540`) |
| `forward` | `true` | "금요일", "25일", "3시"를 앞으로 올 날짜로 (일정 앱). 지난 일 기록에는 `false` |
| `meridiem` | `'auto'` | 오전·오후 생략 시: `'auto'` / `'am'` / `'pm'` / `'24h'` |
| `nextWeekday` | `'nearest'` | "다음 금요일": 가장 가까운 금요일 / `'nextWeek'` 다음 주 금요일 |
| `weekStart` | `'monday'` | 주의 시작 |
| `holidays` | `true` | 명절·기념일 이름 인식 |
| `loneDayParts` | `false` | "저녁에"처럼 때만 있는 표현도 결과로 (기본은 오탐 방지로 끔) |
| `dayParts` | 새벽 5, 아침 8, 오전 9, 점심 12, 낮 13, 오후 15, 저녁 18, 밤 21 | 때만 있을 때 쓸 시각 |
| `anchors` | 없음 | 사건 기준 기간의 기준 시각: `{ 구매: orderDate }` → "구매 후 14일 이내"를 그 기준으로 |
| `eventRelative` | `'skip'` | 기준을 모르는 사건 기준 기간: `'skip'`(빼기) / `'flag'`(지금부터 계산 + 모호함 표시) |
| `holidayModifiers` | `'skip'` | "추석 선물"처럼 명절 이름이 꾸미는 말일 때 / `'keep'` |
| `titles` | `true` | 잘 알려진 제목·이름("내일을 향해 쏴라", "오늘의 집", "6시 내고향")과 『』「」《》〈〉<> 안은 건너뛰기 |
| `exclude` | 없음 | 날짜로 읽지 않을 말 (`['내일 배송', /로켓\s*내일/]`) |
| `extraHolidays` | 없음 | 더할 휴일 `'YYYY-MM-DD'` 또는 `[날짜, 이름]` (영업일·"다음 공휴일"에 씀) |
| `knownExtraHolidays` | `true` | 확인된 선거일·임시공휴일(2014~2026) 쓰기 |
| `frequency` | `false` | "주 3회", "일주일에 세 번", "하루 3번"처럼 횟수만 있는 반복도 결과로 (`recurrence.timesPerPeriod`). 요일·날짜가 없고 일반 글에서는 일정이 아닌 경우가 많아 기본은 뺌 |
| `now` | `false` | "지금", "당장"만 있는 표현도 결과로. 실제 글에서는 "지금도", "지금까지"처럼 일정이 아닌 경우가 대부분이라 기본은 뺌 ("지금부터 2시간"은 늘 범위로) |

**오전·오후 `'auto'` 규칙**: 날짜가 있으면 1~6시는 오후, 7~11시는 오전, 12시는 정오. 날짜가 없으면 가능한 해석(1~6시는 오후만, 7~11시는 오전·오후, 12시는 정오·자정) 중 기준 시각 이후 가장 가까운 것. 어느 쪽이든 `ambiguities`에 다른 해석이 들어간다.

## 지원하는 표현

- **상대 날짜**: 오늘, 내일, 낼, 모레, 내일모레, 글피, 그글피, 어제, 그제, 그저께, 엊그제, 그끄저께, 금일, 명일, 이따
- **기간**: N분·시간·일·주·개월·달·년 후·뒤·전·있다가·이내, 하루·이틀·사흘·…·열흘·보름, 일주일, 1시간 반, 두 달 반
- **요일·주**: (이번·다음·담·다다음·지난·저번) 주 + 요일, 다음·오는·지난 + 요일, 토욜, 주말, 월~금, (금)
- **달·해**: 12월, 이번·다음·지난 달, 담달, 초·중순·말·말일, 월초·월말, 연초·연말, 올해·내년·작년, N째 주(+요일), N주차, 첫날·마지막 날, 계절(내년 봄·이번 겨울)
- **절대 날짜**: 2026년 12월 25일, 12/25, 12.25(금), 2026-12-25, 2026. 12. 25., 26.12.25, ISO 8601, 십이월 이십오일, 지난 15일, 오는 28일, 금요일인 25일
- **연도**: 2027년, 98년도, 2027학년도, 1990년생, 97년 가을, 맨 네 자리("2018 평창 동계올림픽", 뒤가 단위면 아님)
- **시간**: 오전·오후·아침·점심·낮·저녁·밤·새벽 + N시 N분·반·정각, 15:30, 3pm, PM 3시, 정오, 자정, 세 시 반, 열두 시, 3시 10분 전, 이 시간, 14:20분, 10시02, 17시30. 0을 붙인 시각(03시, 05:30)은 24시간제로 쓴 그대로
- **범위**: ~부터 ~까지, ~에서 ~까지, ~, 25~27일, 오후 3~5시, 3시부터 2시간
- **명절·기념일**: 설날(설·구정)·추석(한가위)·부처님 오신 날·정월 대보름·단오·칠석(음력), 신정·삼일절·어린이날·어버이날·현충일·광복절·개천절·한글날·크리스마스 등. 연휴·전날·다음 날·당일·첫날·마지막 날
- **음력**: 음력 3월 5일, 윤6월 3일, 3월 5일(음), 음력 8월 보름, 음력 12월 그믐, 음력 3/5 (그달이 29일까지면 29일로 + 모호함 표시)
- **공휴일·영업일**: 대체공휴일, 추석 대체공휴일, 다음 공휴일, 다음 영업일, 3영업일 후, 영업일 기준 5일 이내
- **반복**: 위 표 참고
- **사건 기준 기간**: 구매 후 14일 이내, 결제일로부터 7일, 출발 3일 전, 회의 30분 전 → 기본은 결과에서 빼고, `anchors`로 기준을 주면 계산
- **문장 속**: 조사(에, 까지, 부터, 은, 이나 …)를 떼고 위치를 돌려줌. 나열("다음 주 화요일이나 수요일")은 앞의 주·달을 이어받음

## 남은 한계

- 선거일·임시공휴일은 미리 알 수 없다: 2026년까지 확인된 것만 내장, 이후는 `extraHolidays`로
- 음력 표는 2000~2061년. 그 밖은 Intl 한국 음력이 있는 환경(Node, 최신 브라우저)에서만
- 반복: "매일 9시부터 2시간마다"처럼 범위와 간격을 함께 쓴 것, "첫째·셋째 주만" 같은 조건은 아직. 횟수만 있는 "주 3회"는 요일을 정할 수 없어 횟수만 돌려준다
- 단독으로 쓴 "12.25", "3.1"은 소수와 구분할 수 없어 날짜로 읽지 않는다 ("12.25(금)", "12.25 오후 3시", "12/25"는 읽음)
- 고유명사는 내장 목록(20여 개)과 괄호, `exclude`로만 거른다. 처음 보는 제목 속 "내일"은 날짜로 읽는다
- 사건 기준 기간은 조사 꼴("~후", "~로부터", "~기준")과 사건 낱말 목록으로 알아본다

## 품질

- **실사용 문장 (KLUE, 사람이 쓰고 사람이 표시)**: 검증 세트에서 고치기 전 → 학습 세트만 보고 고친 뒤
  - 뉴스: 날짜·시각 74.8% → 77.8% 찾음, 정밀도 97.6% → 98.5%
  - 영화 리뷰: 날짜·시각 49.8% → 59.1% 찾음, 정밀도 70.4% → 94.5%
  - 예약 대화 시각: 정확히 70.8% → 81.7% (다른 해석까지 99.4%; 나머지는 "5시"를 05:00으로 적는 주석 관례), 요일 99.1%
  - 다루지 않는 것(기간·"이날 오후"·"전날"·경기 시간 등)과 남은 놓침은 [docs/evaluation.md](docs/evaluation.md)
- 표현 약 600개 테스트, 무작위 입력 5,000개 (멈춤·위치·끝<시작·반복 순서 검사), 서버 시간대 4종
- 음력 표: 2000~2061년 모든 날(2만 2천여 일)을 Intl 한국 음력과 대조
- 대체공휴일: 2021~2028년 실제 달력과 대조. 반복 일정: 양력 규칙 37종을 rrule.js와 30번씩 대조
- 직접 쓴 따로 둔 문장 첫 측정: v0.1 세트 정답 93%·오탐 5/52, v0.2 세트(새 기능) 정답 91%·오탐 5/47
- gzip 약 31KB, 짧은 표현 약 24µs, 뉴스·리뷰 5,000문장 0.5초

## 개발

```sh
npm test          # 테스트
npm run test:tz   # 서버 시간대 바꿔서 테스트
npm run eval      # 평가 문장
npm run bench     # 속도
npm run build && npm run smoke
```

구조: [docs/design.md](docs/design.md). MIT.
