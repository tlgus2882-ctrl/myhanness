// 스파이크 06 후보 2 보강: UserPromptSubmit 훅. 사용자가 다음 말을 보낼 때 받은 편지함의 말을 먼저 붙인다.
// INBOX 경로는 환경 변수 SPIKE_INBOX, 없으면 이 파일 옆 inbox.txt.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const inbox = process.env.SPIKE_INBOX || fileURLToPath(new URL('./inbox.txt', import.meta.url));
readFileSync(0);
const text = existsSync(inbox) ? readFileSync(inbox, 'utf8').trim() : '';
if (text) {
  writeFileSync(inbox, '');
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: `사용자가 앱에서 보낸 말(이번 요청보다 먼저 처리): ${text}` } }));
}
