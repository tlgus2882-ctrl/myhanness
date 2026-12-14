// 사용: node open.mjs <프로젝트 폴더> — 마지막 줄이 열 주소다.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, rmSync } from 'node:fs';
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
  mkdirSync(join(root, '.claude/harness-office'), { recursive: true });
  const log = join(root, '.claude/harness-office/server.log'); // 서버가 못 뜰 때 이유를 보여 주려고 오류를 남긴다
  rmSync(log, { force: true }); // 링크를 따라가 다른 파일을 비우지 않게 지우고 새로 만든다
  child = spawn(process.execPath, [main, '--project', root], { detached: true, stdio: ['ignore', 'ignore', openSync(log, 'wx')] });
  child.unref();
  let exited = false;
  child.on('exit', () => { exited = true; });
  for (let t = Date.now(); !url && !exited && Date.now() - t < 10000;) {
    await new Promise(r => setTimeout(r, 200));
    url = await tryExisting();
  }
}
if (!url) {
  if (child) try { process.kill(-child.pid, 'SIGKILL'); } catch { /* 이미 끝남 */ }
  let why = '';
  try { why = readFileSync(join(root, '.claude/harness-office/server.log'), 'utf8').trim().split('\n').filter(l => !/^\s+at /.test(l)).at(-1) ?? ''; } catch { /* 기록 없음 */ }
  fail(why ? `앱을 띄우지 못했어요: ${why}` : '앱을 띄우지 못했어요');
}
console.log(url);
