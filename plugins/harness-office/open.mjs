// 사용: node open.mjs <프로젝트 폴더> — 마지막 줄이 열 주소다.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const fail = (msg) => { console.error(msg); process.exit(1); };
const root = resolve(process.argv[2] ?? '.');
if (!existsSync(root)) fail(`프로젝트 폴더가 없어요: ${root}`);
const main = join(dirname(fileURLToPath(import.meta.url)), 'app/server/main.js');
if (!existsSync(main)) fail('앱이 들어 있지 않아요. pnpm build:plugin 으로 빌드해 주세요');

async function tryExisting() {
  try {
    const { port, token, pid } = JSON.parse(readFileSync(join(root, '.claude/harness-office/server.json'), 'utf8'));
    if (!port || !token || !pid) return null;
    process.kill(pid, 0);
    const base = `http://127.0.0.1:${port}`, headers = { Authorization: `Bearer ${token}` };
    if (!(await fetch(`${base}/api/health`, { headers, signal: AbortSignal.timeout(2000) })).ok) return null;
    const { code } = await (await fetch(`${base}/api/code`, { method: 'POST', headers, signal: AbortSignal.timeout(2000) })).json();
    return `${base}/?code=${code}`;
  } catch { return null; }
}

let url = await tryExisting(), child;
if (!url) {
  child = spawn(process.execPath, [main, '--project', root], { detached: true, stdio: 'ignore' });
  child.unref();
  for (let t = Date.now(); !url && Date.now() - t < 10000;) {
    await new Promise(r => setTimeout(r, 200));
    url = await tryExisting();
  }
}
if (!url) {
  if (child) try { process.kill(-child.pid, 'SIGKILL'); } catch { /* 이미 끝남 */ }
  fail('앱을 띄우지 못했어요');
}
console.log(url);
