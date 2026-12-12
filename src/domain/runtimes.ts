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

/** 기본 프로그램 이름 흉내(대소문자·앞뒤 공백 무시) */
export const isDefaultLookalike = (name: string): boolean => DEFAULT_RUNTIMES.some(d => d.name.toLowerCase() === name.trim().toLowerCase());

export function validateRuntime(input: { name: string; cmd: string; signal: 'json' | 'text'; models: string }, existing: Runtime[]): Runtime | { error: string } {
  const name = input.name.trim(), cmd = input.cmd.trim();
  if (!name || !cmd) return { error: '이름과 명령을 입력해 주세요' };
  if (existing.some(r => r.name === name)) return { error: '이미 있는 이름이에요' };
  if (isDefaultLookalike(name)) return { error: '기본 프로그램과 겹치는 이름이에요' };
  if (SHELL_CHARS.test(cmd)) return { error: SHELL_MSG };
  const models = input.models.split(',').map(m => m.trim()).filter(Boolean);
  // shortcut: 공백으로만 나눈다(따옴표 처리 없음), 따옴표 든 인자가 필요해지면 바꾼다
  return { name, argv: cmd.split(/\s+/), models: models.length ? models : [DEFAULT_MODEL], signal: input.signal, limitTools: false };
}

type Trust = { name: string; argv: string[] };
/** 기본 프로그램 그대로이거나, 이 컴퓨터에서 name·argv가 모두 같게 승인한 것만 true */
export const isTrusted = (rt: Runtime, trusted: Trust[]): boolean =>
  [...DEFAULT_RUNTIMES, ...trusted].some(t => t.name === rt.name && t.argv.length === rt.argv.length && t.argv.every((a, i) => a === rt.argv[i]));

const strs = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === 'string');
/** 팀 파일의 실행 프로그램: 모양이 깨진 항목·검사 실패·기본 이름 흉내(대소문자·공백 무시)는 버린다 */
export function teamRuntimes(raw: unknown): Runtime[] {
  if (!Array.isArray(raw)) return [];
  const out: Runtime[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const { name, argv, models, signal } = r as Record<string, unknown>;
    if (typeof name !== 'string' || !strs(argv) || !strs(models) || (signal !== 'json' && signal !== 'text')) continue;
    const v = validateRuntime({ name, cmd: argv.join(' '), signal, models: models.join(',') }, out);
    if ('error' in v) continue;
    out.push(v);
  }
  return out;
}
