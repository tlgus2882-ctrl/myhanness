import type { Runtime } from './runtimes';
import type { Activity } from './team';

export type WorkKind = 'codex' | 'gemini' | 'other';
export type WorkEvent = { line?: string; status?: string; activity?: Activity; answer?: string; error?: string };

const DEFAULT_MODEL = '프로그램 기본값';
const last = (p: string) => p.split(/[\\/]/).pop() ?? p;

export function workKind(rt: Runtime): WorkKind {
  const bin = last(rt.argv[0] ?? '');
  return bin === 'codex' ? 'codex' : bin === 'gemini' ? 'gemini' : 'other';
}

export function workArgv(rt: Runtime, model: string, prompt: string, root: string): string[] {
  if (prompt.startsWith('-')) prompt = ` ${prompt}`; // CLI가 옵션으로 읽지 않게
  const m = model === DEFAULT_MODEL ? [] : ['-m', model];
  const kind = workKind(rt);
  if (kind === 'codex') return [...rt.argv, '--json', '--skip-git-repo-check', '-s', 'workspace-write', '-C', root, ...m, prompt];
  if (kind === 'gemini') return [...rt.argv, '-o', 'stream-json', '--approval-mode', 'auto_edit', '--skip-trust', ...m, '-p', prompt];
  return [...rt.argv, prompt];
}

export const workPrompt = (agentBody: string | null, task: string) => agentBody ? `${agentBody.trim()}\n\n할 일:\n${task}` : task;

const obj = (raw: string): Record<string, any> | null => {
  try { const v = JSON.parse(raw); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
};

const geminiActivity = (tool: string): Activity =>
  /write|edit|replace|shell/.test(tool) ? 'code' : /read|search|glob|list|grep/.test(tool) ? 'read' : 'think';

export function readWorkLine(kind: WorkKind, raw: string, now: string): WorkEvent | null {
  if (kind === 'other') {
    const t = raw.trim();
    return t ? { line: `${now} ${t.slice(0, 60)}`, answer: `${t}\n` } : null;
  }
  const j = obj(raw);
  if (!j) return null;
  if (kind === 'codex') {
    const item = j.item;
    if (j.type === 'item.started' && item?.type === 'command_execution' && typeof item.command === 'string')
      return { line: `${now} 명령 실행: ${item.command.slice(0, 60)}`, status: '명령 실행 중', activity: 'code' };
    if (j.type === 'item.completed' && item?.type === 'agent_message' && typeof item.text === 'string')
      return { status: '생각 중', activity: 'think', answer: item.text };
    return null;
  }
  if (j.type === 'tool_use' && typeof j.tool_name === 'string') {
    const p = j.parameters?.file_path ?? j.parameters?.path;
    const s = typeof p === 'string' && p ? `${j.tool_name} ${last(p)}` : j.tool_name;
    return { line: `${now} ${s}`, status: s, activity: geminiActivity(j.tool_name) };
  }
  if (j.type === 'message' && j.role === 'assistant' && typeof j.content === 'string') return { answer: j.content };
  if (j.type === 'result' && j.status === 'error') return { error: String(j.error?.message ?? '알 수 없는 오류') };
  return null;
}

export function workResult(name: string, r: { ok: true; answer: string } | { ok: false; reason: string } | { stopped: true }): string {
  const s = 'stopped' in r ? `${name}의 일을 멈췄어요` : r.ok ? `${name}의 결과: ${r.answer}` : `${name}의 일이 실패했어요: ${r.reason}`;
  return s.replace(/[\r\n\t]+/g, ' ').slice(0, 4000);
}

const RUNNERS = new Set(['sh', 'bash', 'zsh', 'fish', 'node', 'python', 'python3', 'ruby', 'perl', 'deno', 'bun']);
/** 명령이 프로젝트 안의 파일이나 맡긴 내용을 코드로 실행할 수 있는 모양이면 true */
export const runsProjectContent = (argv: string[]): boolean =>
  argv.slice(1).some(a => a.startsWith('./') || a.startsWith('../')) ||
  (!!argv[0]?.includes('/') && !argv[0].startsWith('/')) ||
  (RUNNERS.has(last(argv[0] ?? '')) && argv.slice(1).some(a => a === '-c' || a === '-e' || a === '--eval' || a === '-m' || a.includes('/') || /\.(js|mjs|cjs|ts|sh|py|rb|pl)$/.test(a))) ||
  ['npx', 'pnpx', 'make'].includes(last(argv[0] ?? '')) ||
  (['npm', 'pnpm', 'yarn'].includes(last(argv[0] ?? '')) && ['run', 'exec', 'test', 'start', 'x', 'dlx'].includes(argv[1] ?? ''));
