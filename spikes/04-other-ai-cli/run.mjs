// 스파이크 04: gemini를 셸 없이 인자 배열로 띄우고, 출력 줄이 언제 나오는지와 줄의 모양(키)만 적는다.
// 사용법: node run.mjs <작업 폴더> <text|json|stream-json>
import { spawn } from 'node:child_process';

const [cwd, fmt] = process.argv.slice(2);
const prompt = 'hello.txt 파일을 만들고 그 안에 "hi"라고 써라. 그다음 "완료"라고만 답해라.';
const c = spawn('gemini', ['-p', prompt, '-o', fmt, '--approval-mode', 'auto_edit', '--skip-trust', ...(process.env.GMODEL ? ['-m', process.env.GMODEL] : [])], { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
const t0 = Date.now();
const at = () => ((Date.now() - t0) / 1000).toFixed(1);
// 값은 버리고 키와 타입만 남긴다 (사용량 숫자 등은 적지 않는다).
const shape = (v, d = 0) => v === null ? 'null' : Array.isArray(v) ? `[${v.length ? shape(v[0], d + 1) : ''}]`
  : typeof v === 'object' ? (d > 2 ? '{…}' : `{${Object.entries(v).map(([k, x]) => `${k}:${shape(x, d + 1)}`).join(',')}}`) : typeof v;
let buf = '';
c.stdout.on('data', (d) => {
  buf += d; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1);
    if (!line.trim()) continue;
    let e; try { e = JSON.parse(line); } catch { console.log(`[${at()}s] TEXT ${line.slice(0, 100)}`); continue; }
    const tag = e.type ? `type=${e.type}${e.tool_name ? ` tool=${e.tool_name}` : ''}${e.role ? ` role=${e.role}` : ''}` : '';
    console.log(`[${at()}s] JSON ${tag} ${shape(e).slice(0, 300)}`);
  }
});
c.stderr.on('data', (d) => process.stderr.write(`[${at()}s] ERR ${String(d).slice(0, 200)}\n`));
c.on('exit', (code) => {
  if (buf.trim()) { try { console.log(`[${at()}s] JSON(end) ${shape(JSON.parse(buf)).slice(0, 600)}`); } catch { console.log(`[${at()}s] TEXT(end) ${buf.slice(0, 200)}`); } }
  console.log(`[${at()}s] EXIT ${code}`);
});
