// 스파이크 06 후보 2: Stop 훅. INBOX 파일에 말이 있으면 읽어 비우고 차례를 이어 가게 한다.
// INBOX 경로는 환경 변수 SPIKE_INBOX, 없으면 이 파일 옆 inbox.txt.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const inbox = process.env.SPIKE_INBOX || fileURLToPath(new URL('./inbox.txt', import.meta.url));
readFileSync(0); // 훅 입력(JSON)은 쓰지 않지만 stdin은 비운다
const text = existsSync(inbox) ? readFileSync(inbox, 'utf8').trim() : '';
if (text) {
  writeFileSync(inbox, '');
  process.stdout.write(JSON.stringify({ decision: 'block', reason: `사용자가 앱에서 보낸 말: ${text}` }));
}
