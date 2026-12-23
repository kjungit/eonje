// CHANGELOG.md에서 한 버전의 내용만 뽑아 출력한다: node scripts/release-notes.mjs 0.3.2
import { readFileSync } from 'node:fs';

const version = process.argv[2];
const log = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
const start = log.indexOf(`## ${version}\n`);
if (!version || start < 0) throw new Error(`CHANGELOG.md에 ${version} 항목이 없음`);
const next = log.indexOf('\n## ', start + 1);
const body = log.slice(log.indexOf('\n', start) + 1, next < 0 ? undefined : next).trim();
console.log(`npm: \`npm i eonje-date@${version}\`\n\n${body}`);
