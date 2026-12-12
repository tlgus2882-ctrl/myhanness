import { SHELL_CHARS, SHELL_MSG } from './shell';
const DEFAULT_MODEL = '프로그램 기본값';
export interface Runtime { name: string; argv: string[]; models: string[]; signal: 'json' | 'text'; limitTools: boolean }

export const DEFAULT_RUNTIMES: Runtime[] = [
  { name: 'Claude Code', argv: ['claude', '-p'], models: ['Sonnet', 'Opus', 'Haiku'], signal: 'json', limitTools: true },
  { name: 'Codex', argv: ['codex', 'exec'], models: [DEFAULT_MODEL], signal: 'json', limitTools: false },
  { name: 'Gemini', argv: ['gemini'], models: [DEFAULT_MODEL], signal: 'json', limitTools: false },
];

export const withDefaultRuntimes = (saved: Runtime[]): Runtime[] =>
  [...saved, ...DEFAULT_RUNTIMES.filter(d => !saved.some(r => r.name === d.name))];

export function validateRuntime(input: { name: string; cmd: string; signal: 'json' | 'text'; models: string }, existing: Runtime[]): Runtime | { error: string } {
  const name = input.name.trim(), cmd = input.cmd.trim();
  if (!name || !cmd) return { error: '이름과 명령을 입력해 주세요' };
  if (existing.some(r => r.name === name)) return { error: '이미 있는 이름이에요' };
  if (SHELL_CHARS.test(cmd)) return { error: SHELL_MSG };
  const models = input.models.split(',').map(m => m.trim()).filter(Boolean);
  // shortcut: 공백으로만 나눈다(따옴표 처리 없음), 따옴표 든 인자가 필요해지면 바꾼다
  return { name, argv: cmd.split(/\s+/), models: models.length ? models : [DEFAULT_MODEL], signal: input.signal, limitTools: false };
}
