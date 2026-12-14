import type { Activity, Employee } from './team';

export type HookEvent = 'UserPromptSubmit' | 'PreToolUse' | 'SubagentStart' | 'SubagentStop' | 'Stop' | 'StopFailure' | 'SessionEnd';
export type Signal =
  | { kind: 'hook'; event: HookEvent; session: string; agentId?: string; agentType?: string; tool?: string; input?: Record<string, string> }
  | { kind: 'usage'; fiveHour: number | null; weekly: number | null; context: number | null }
  | { kind: 'context'; context: number } // 상태줄이 없을 때 Stop 훅이 대화 기록으로 계산한 값
  | { kind: 'delivered'; ids: string[] }
  | { kind: 'delivered'; count: number };
type Hook = Extract<Signal, { kind: 'hook' }>;

export const MSG_ID = /^msg-[0-9a-f-]{36}$/;
const EVENTS: HookEvent[] = ['UserPromptSubmit', 'PreToolUse', 'SubagentStart', 'SubagentStop', 'Stop', 'StopFailure', 'SessionEnd'];
const INPUT_KEYS = ['file_path', 'path', 'command', 'pattern', 'url', 'description'];
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const pct = (v: unknown) => v === null || (typeof v === 'number' && v >= 0 && v <= 100);

export function parseSignal(x: unknown): Signal | null {
  if (!isObj(x)) return null;
  if (x.kind === 'usage') {
    const { fiveHour, weekly, context } = x;
    return pct(fiveHour) && pct(weekly) && pct(context) ? { kind: 'usage', fiveHour, weekly, context } as Signal : null;
  }
  if (x.kind === 'context') return typeof x.context === 'number' && x.context >= 0 && x.context <= 100 ? { kind: 'context', context: x.context } : null;
  if (x.kind === 'delivered' && x.ids === undefined) {
    return typeof x.count === 'number' && Number.isInteger(x.count) && x.count >= 1 && x.count <= 1000 ? { kind: 'delivered', count: x.count } : null;
  }
  if (x.kind === 'delivered') {
    return Array.isArray(x.ids) && x.ids.every(i => typeof i === 'string' && MSG_ID.test(i)) ? { kind: 'delivered', ids: x.ids } : null;
  }
  if (x.kind !== 'hook' || !EVENTS.includes(x.event as HookEvent)) return null;
  if (typeof x.session !== 'string' || !x.session || x.session.length > 100) return null;
  const s: Hook = { kind: 'hook', event: x.event as HookEvent, session: x.session };
  for (const k of ['agentId', 'agentType', 'tool'] as const) if (typeof x[k] === 'string') s[k] = x[k];
  if (x.input !== undefined) {
    if (!isObj(x.input)) return null;
    const input: Record<string, string> = {};
    for (const [k, v] of Object.entries(x.input)) {
      if (typeof v !== 'string') return null;
      if (INPUT_KEYS.includes(k)) input[k] = v.slice(0, 200);
    }
    s.input = input;
  }
  return s;
}

export function summarize(_tool: string, input?: Record<string, string>): string {
  if (!input) return '';
  const first = (k: string) => input[k];
  let r = '';
  if (first('file_path') || first('path')) r = (first('file_path') || first('path')).split('/').filter(Boolean).pop() ?? '';
  else if (first('command')) r = first('command').trim().split(/\s+/).find(t => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(t)) ?? '';
  else if (first('url')) { try { r = new URL(first('url')).hostname; } catch { r = ''; } }
  else r = first('pattern') ?? first('description') ?? '';
  return r.slice(0, 60);
}

export function activityOf(tool: string): Activity {
  if (['Read', 'Grep', 'Glob', 'WebFetch', 'WebSearch'].includes(tool)) return 'read';
  if (['Edit', 'Write', 'NotebookEdit', 'Bash'].includes(tool)) return 'code';
  if (tool === 'mcp__plugin_harness-office_decision__ask_decision') return 'ask';
  return 'think';
}

export function applyHook(staff: Employee[], busy: string[], s: Hook, now: string) {
  const lines: { key: string; line: string }[] = [];
  const set = (id: string, p: Partial<Employee>) => staff.map(e => (e.id === id ? { ...e, ...p } : e));
  const label = s.tool ? `${s.tool} ${summarize(s.tool, s.input)}`.trim() : '';
  const sub = s.agentId !== undefined || s.event === 'SubagentStart' || s.event === 'SubagentStop';
  if (!sub) {
    if (s.event === 'UserPromptSubmit') return { staff: set('coordinator', { status: '일하는 중', activity: 'think' }), busy: busy.includes(s.session) ? busy : [...busy, s.session], lines };
    if (s.event === 'PreToolUse' && s.tool) {
      lines.push({ key: 'c:coordinator', line: `${now} ${label}` });
      return { staff: set('coordinator', { status: label, activity: activityOf(s.tool) }), busy, lines };
    }
    if (s.event === 'Stop' || s.event === 'StopFailure' || s.event === 'SessionEnd') {
      const rest = busy.filter(b => b !== s.session);
      return { staff: rest.length ? staff : set('coordinator', { status: '대기 중', activity: null }), busy: rest, lines };
    }
    return { staff, busy, lines };
  }
  const emp = s.agentType && s.agentType !== 'coordinator' ? staff.find(e => e.id === s.agentType) : undefined;
  if (!emp) {
    const what = s.event === 'SubagentStart' ? '시작' : s.event === 'SubagentStop' ? '끝' : s.event === 'PreToolUse' ? label : '';
    // agent_type 없는 신호는 Claude 내부 작업이라 남기지 않는다(스모크에서 확인)
    if (what && s.agentType) lines.push({ key: 'c:coordinator', line: `${now} ${s.agentType} 서브에이전트: ${what}` });
    return { staff, busy, lines };
  }
  if (s.event === 'SubagentStart') return { staff: set(emp.id, { status: '일하는 중', activity: 'think' }), busy, lines };
  if (s.event === 'SubagentStop') return { staff: set(emp.id, { status: '대기 중', activity: null }), busy, lines };
  if (s.event === 'PreToolUse' && s.tool) {
    lines.push({ key: `c:${emp.id}`, line: `${now} ${label}` });
    return { staff: set(emp.id, { status: label, activity: activityOf(s.tool) }), busy, lines };
  }
  return { staff, busy, lines };
}

// 받은 편지함은 평문 줄이다(커밋된 node-effects 테스트). 이 함수는 쓰지 않는다 — 최종 정리에서 지운다.
export const inboxLine = (id: string, text: string) => `${id}\t${text.replace(/\r\n|\n|\t/g, ' ')}\n`;
