import { BAD } from './settingsLocal';

export const STATUSLINE_SCRIPT = '.claude/harness-office/statusline.mjs';
export const STATUSLINE_SAVED = '.claude/harness-office/statusline.json';

export const isOurs = (v: unknown): boolean =>
  !!v && typeof v === 'object' && typeof (v as { command?: unknown }).command === 'string'
  && (v as { command: string }).command.includes('harness-office/statusline.mjs');

export const statusLineCommand = (projectDir: string): string =>
  `node ${JSON.stringify(projectDir + '/' + STATUSLINE_SCRIPT)}`;

export function editStatusLine(text: string | null, on: boolean, command: string, saved: unknown):
  { text: string; saved: unknown; changed: boolean } {
  let root: Record<string, unknown> = {};
  if (text !== null) {
    let v: unknown;
    try { v = JSON.parse(text); } catch { throw new Error(BAD); }
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(BAD);
    root = v as Record<string, unknown>;
  }
  const cur = root.statusLine;
  const out = (o: Record<string, unknown>) => JSON.stringify(o, null, 2) + '\n';
  // changed=false이면 호출자는 파일을 쓰지 않는다 (text가 null이던 경우 '')
  if (on ? isOurs(cur) : !isOurs(cur)) return { text: text ?? '', saved, changed: false };
  if (on) return { text: out({ ...root, statusLine: { type: 'command', command } }), saved: cur ?? null, changed: true };
  const { statusLine: _drop, ...rest } = root;
  const back = saved && typeof saved === 'object' ? { ...rest, statusLine: saved } : rest;
  return { text: out(back), saved: null, changed: true };
}

export const STATUSLINE_PREVIEW = (on: boolean): string[] => on
  ? [
    '.claude/settings.local.json의 statusLine을 하네스 오피스 스크립트로 바꿔요',
    '.claude/harness-office/statusline.mjs를 만들어요',
    '쓰던 statusLine이 있으면 그 출력이 그대로 보여요',
  ]
  : ['.claude/settings.local.json의 statusLine을 원래대로 되돌려요'];
