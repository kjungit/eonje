# KLUE 실사용 문장 평가

데이터: [KLUE](https://github.com/KLUE-benchmark/KLUE) (Creative Commons BY-SA 4.0).
라이선스가 이 저장소(MIT)와 달라서 **데이터는 넣지 않는다.** `fetch.sh`가 받아 온다.

```sh
sh eval/klue/fetch.sh            # ../data/klue 로 받음 (KLUE_DIR로 바꿀 수 있음)
npx tsx eval/klue/run.ts dev     # 검증 세트
npx tsx eval/klue/run.ts train   # 학습 세트 (고칠 때 본 세트)
MERIDIEM=24h npx tsx eval/klue/run.ts dev   # 예약 대화를 "쓴 숫자 그대로"로 읽으면
```

- `dev-first-run.txt`: 고치기 전 검증 세트 첫 측정
- `dev-after-fix.txt`: 학습 세트만 보고 고친 뒤 검증 세트 측정 (공식 결과)
- `dev-after-dev-analysis.txt`: 검증 세트에서 남은 놓침을 본 뒤 한 번 더 고친 결과 (참고용, 검증 세트를 본 뒤라 낙관적)
