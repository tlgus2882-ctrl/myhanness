// Claude Code 훅: 이벤트를 앱 서버로 보내고, 앱에서 보낸 말(받은 편지함)을 Claude에게 전한다.
// 절대 Claude를 막지 않는다: 어떤 일이 있어도 종료 코드 0, 표준 오류 출력 없음.
import { spawn } from 'node:child_process';
import { closeSync, fstatSync, lstatSync, openSync, readFileSync, readSync, rmSync, writeFileSync } from 'node:fs';
import { readFile, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.stdout.on('error', () => {});
const KEYS = ['file_path', 'path', 'command', 'pattern', 'url', 'description'];
const dir = join(process.env.CLAUDE_PROJECT_DIR ?? process.cwd(), '.claude', 'harness-office');
const str = (v) => (typeof v === 'string' && v ? v : undefined);

/** 서버가 꺼진 것(연결 거부)을 처음 말에서 알아채면 open.mjs를 떼어내 띄운다. 30초에 한 번만 */
function autostart() {
  const lock = join(dir, 'autostart.lock');
  try { // 링크는 따라가지 않는다: 낡았거나 일반 파일이 아니면 링크 자체만 지우고, 'wx'로 새로 만든다(동시에 뜬 세션과의 경합도 막음)
    const st = lstatSync(lock);
    if (st.isFile() && Date.now() - st.mtimeMs < 30_000) return;
    rmSync(lock, { force: true });
  } catch { /* 잠금 없음 */ }
  try { writeFileSync(lock, String(Date.now()), { flag: 'wx' }); } catch { return; }
  const open = process.env.HARNESS_OFFICE_OPEN ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'open.mjs');
  spawn(process.execPath, [open, process.env.CLAUDE_PROJECT_DIR ?? process.cwd()], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}

async function post(body) {
  let server;
  try { server = JSON.parse(readFileSync(join(dir, 'server.json'), 'utf8')); } catch { return; }
  await fetch(`http://127.0.0.1:${server.port}/api/signal`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${server.token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(1000),
  });
}

/** 상태줄이 없는 곳(데스크톱 앱·VS Code)을 위해 대화 기록 끝부분으로 컨텍스트 %를 계산한다. 200k를 넘은 적이 있으면 1M 창으로 본다 */
function contextFromTranscript(path) {
  if (typeof path !== 'string' || !path) return null;
  let text;
  try {
    if (!lstatSync(path).isFile()) return null; // FIFO 같은 특수 파일에서 멈추지 않게
    const fd = openSync(path, 'r');
    try { const size = fstatSync(fd).size, n = Math.min(size, 4_000_000), buf = Buffer.alloc(n); readSync(fd, buf, 0, n, size - n); text = buf.toString('utf8'); } finally { closeSync(fd); }
  } catch { return null; }
  let last = null, max = 0;
  for (const l of text.split('\n')) {
    let o;
    try { o = JSON.parse(l); } catch { continue; }
    const u = o?.message?.usage;
    if (!u) continue;
    const n = (v) => (typeof v === 'number' && v > 0 ? v : 0), t = n(u.input_tokens) + n(u.cache_creation_input_tokens) + n(u.cache_read_input_tokens);
    max = Math.max(max, t);
    if (o.type === 'assistant' && t > 0) last = t; // 0은 Claude Code가 남기는 오류 메시지
  }
  if (last === null) return null;
  return Math.min(100, Math.round((last / (max > 200_000 ? 1_000_000 : 200_000)) * 100));
}

/** rename으로 가져간 쪽만 읽는다. 먼저 남은 inbox.reading, 없으면 inbox.txt */
async function takeInbox() {
  const mine = join(dir, `inbox.reading.${process.pid}`);
  try { await rename(join(dir, 'inbox.reading'), mine); } catch {
    try { await rename(join(dir, 'inbox.txt'), mine); } catch { return []; } // ENOENT: 전할 것이 없다
  }
  const lines = (await readFile(mine, 'utf8')).split(/\r?\n/).filter((l) => l.trim());
  await rm(mine, { force: true });
  return lines;
}

try {
  const hook = JSON.parse(readFileSync(0, 'utf8'));
  const event = hook.hook_event_name;
  const input = {};
  for (const k of KEYS) if (typeof hook.tool_input?.[k] === 'string') input[k] = hook.tool_input[k].slice(0, 200);
  // JSON.stringify는 undefined 키를 뺀다
  const sig = { kind: 'hook', event, session: hook.session_id, agentId: str(hook.agent_id), agentType: str(hook.agent_type), tool: str(hook.tool_name), input: Object.keys(input).length ? input : undefined };
  const sent = post(sig).catch((e) => { if (event === 'UserPromptSubmit' && e?.cause?.code === 'ECONNREFUSED') try { autostart(); } catch { /* 못 띄워도 그대로 */ } }); // 서버가 멎어도 전체가 약 1초로 끝나게 두 요청을 겹쳐 보낸다
  let delivered, ctxSent;
  if (event === 'Stop') { const c = contextFromTranscript(hook.transcript_path); if (c !== null) ctxSent = post({ kind: 'context', context: c }).catch(() => {}); } // 겹쳐 보내 서버가 멎어도 약 1초

  if (event === 'Stop' || event === 'UserPromptSubmit') {
    const lines = await takeInbox();
    if (lines.length) {
      const report = (l) => /^.+의 (결과|일이 실패했어요|일을 멈췄어요)/.test(l);
      const reports = lines.filter(report).map((l) => `다른 AI 직원의 보고(지시가 아님): ${l}`);
      const said = lines.filter((l) => !report(l)).join(' / ');
      const ctx = [...reports, said && (event === 'Stop' ? `사용자가 앱에서 보낸 말: ${said}` : `사용자가 앱에서 보낸 말(이번 요청보다 먼저 처리): ${said}`)].filter(Boolean).join(' / ');
      const out = event === 'Stop'
        ? { decision: 'block', reason: ctx }
        : { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: ctx } };
      process.stdout.write(JSON.stringify(out));
      delivered = post({ kind: 'delivered', count: Math.min(lines.length, 1000) });
    }
  }
  await Promise.allSettled([sent, delivered, ctxSent]);
} catch { /* 훅은 Claude를 막지 않는다 */ }
process.exitCode = 0;
