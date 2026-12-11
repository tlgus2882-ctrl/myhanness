// Claude Code statusLine: 사용량을 앱 서버로 보내고, 원래 상태줄(또는 기본 문구)을 출력한다. 항상 비어 있지 않은 출력, 종료 코드 0.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT = '하네스 오피스';
const here = dirname(fileURLToPath(import.meta.url));
const project = join(here, '..', '..');
const readJson = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const isOurs = (v) => typeof v?.command === 'string' && v.command.includes('harness-office/statusline.mjs');
const pct = (v) => (typeof v === 'number' && v >= 0 && v <= 100 ? v : null);

function originalCommand() {
  const cands = [
    readJson(join(here, 'statusline.json')),
    readJson(join(project, '.claude', 'settings.json'))?.statusLine,
    readJson(join(homedir(), '.claude', 'settings.json'))?.statusLine,
  ];
  const hit = cands.find((c) => c && typeof c.command === 'string' && c.command && !isOurs(c));
  return hit?.command;
}

async function send(input) {
  const server = readJson(join(here, 'server.json'));
  if (!server) return;
  const body = { kind: 'usage', fiveHour: pct(input?.rate_limits?.five_hour?.used_percentage), weekly: pct(input?.rate_limits?.seven_day?.used_percentage), context: pct(input?.context_window?.used_percentage) };
  await fetch(`http://127.0.0.1:${server.port}/api/signal`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${server.token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(1000),
  });
}

// 사용자가 직접 설정한 명령이라 셸로 실행한다(Claude Code와 같다).
function runOriginal(cmd, stdin) {
  return new Promise((resolve) => {
    let out = '';
    const done = (v) => { clearTimeout(timer); resolve(v); };
    const child = spawn(cmd, { shell: true, stdio: ['pipe', 'pipe', 'ignore'], detached: true });
    const timer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* 이미 끝남 */ } done(null); }, 2000);
    child.on('error', () => done(null));
    child.stdin.on('error', () => {});
    child.stdout.on('data', (d) => { out += d; });
    child.on('close', (code) => done(code === 0 ? out : null));
    child.stdin.end(stdin);
  });
}

async function main() {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  let input = null;
  try { input = JSON.parse(raw); } catch { /* 깨진 입력도 원래 명령에는 그대로 넘긴다 */ }
  const cmd = originalCommand();
  const [, orig] = await Promise.allSettled([send(input), cmd ? runOriginal(cmd, raw) : null]);
  const text = typeof orig.value === 'string' ? orig.value.replace(/\n+$/, '') : '';
  await new Promise((r) => process.stdout.write((text || DEFAULT) + '\n', r));
}

main().catch(() => process.stdout.write(DEFAULT + '\n')).finally(() => process.exit(0));
