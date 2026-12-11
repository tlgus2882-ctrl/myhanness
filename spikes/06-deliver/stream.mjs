// 스파이크 06 후보 1: 앱이 띄운 claude -p 세션에 stream-json으로 말을 더 넣는다.
// 사용법: node stream.mjs   (claude가 PATH에 있어야 함)
// 1) 첫 말(Bash로 sleep 8) → 2) 3초 뒤 작업 중에 둘째 말 → 3) 첫 결과 뒤 쉬는 중에 셋째 말
import { spawn } from 'node:child_process';

const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
  '--model', 'haiku', '--no-session-persistence', '--strict-mcp-config', '--setting-sources', '',
  '--allowedTools', 'Bash(sleep *)'];
const c = spawn('claude', args, { stdio: ['pipe', 'pipe', 'inherit'] });
const t0 = Date.now();
const at = () => ((Date.now() - t0) / 1000).toFixed(1);
const send = (text) => { console.log(`[${at()}s] SEND ${text}`); c.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: text } }) + '\n'); };

let results = 0, buf = '';
c.stdout.on('data', (d) => {
  buf += d; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1);
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e.type === 'assistant') for (const b of e.message.content) {
      if (b.type === 'text') console.log(`[${at()}s] TEXT ${b.text.slice(0, 120)}`);
      if (b.type === 'tool_use') console.log(`[${at()}s] TOOL ${b.name}`);
    }
    if (e.type === 'result') {
      results++; console.log(`[${at()}s] RESULT #${results} subtype=${e.subtype}`);
      if (results === 1) setTimeout(() => send('셋째 말: "CHERRY"라고만 답해.'), 5000);
      if (results >= 3 || (results === 2 && sawThird)) c.stdin.end();
    }
  }
});
let sawThird = false;
send('Bash로 `sleep 8`을 실행하고, 끝나면 "첫째 끝"이라고만 답해.');
setTimeout(() => send('둘째 말: 지금 하던 일과 별개로 "BANANA"라고도 답해.'), Number(process.env.SECOND_AT || 3000));
setTimeout(() => { sawThird = true; }, 9000);
c.on('exit', (code) => console.log(`[${at()}s] EXIT ${code}`));
setTimeout(() => c.kill(), 120000);
