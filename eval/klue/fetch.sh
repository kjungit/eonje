#!/bin/sh
# KLUE (CC BY-SA 4.0, https://github.com/KLUE-benchmark/KLUE) 개체명·대화 데이터를 받는다.
# 데이터는 저장소에 넣지 않는다 (라이선스가 달라서). 기본 위치: ../data/klue
set -e
DIR="${KLUE_DIR:-$(dirname "$0")/../../../data/klue}"
mkdir -p "$DIR"
BASE=https://raw.githubusercontent.com/KLUE-benchmark/KLUE/main/klue_benchmark
for f in klue-ner-v1.1/klue-ner-v1.1_dev.tsv klue-ner-v1.1/klue-ner-v1.1_train.tsv wos-v1.1/wos-v1.1_dev.json wos-v1.1/wos-v1.1_train.json; do
  [ -f "$DIR/$(basename $f)" ] || curl -sSfL "$BASE/$f" -o "$DIR/$(basename $f)"
done
echo "받음: $DIR"
