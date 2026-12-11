import { expect, test } from 'vitest';
import { activityOf, applyHook, inboxLine, MSG_ID, parseSignal, summarize, type Signal } from '../../src/domain/signals';
import { createStaff, type Employee } from '../../src/domain/team';

const hook = (o: Record<string, unknown>) => ({ kind: 'hook', session: 's1', ...o });
const ID = 'msg-' + '0'.repeat(36);

test('parseSignal: 잘못된 입력은 null', () => {
  for (const x of [null, 1, {}, { kind: 'x' }, hook({ event: 'Nope' }), hook({ event: 'Stop', session: '' }),
    hook({ event: 'Stop', session: 'a'.repeat(101) }), hook({ event: 'PreToolUse', input: { command: 1 } }),
    { kind: 'usage', fiveHour: 101, weekly: null, context: null }, { kind: 'usage', fiveHour: -1, weekly: null, context: null },
    { kind: 'usage', fiveHour: 'a', weekly: null, context: null }, { kind: 'delivered', ids: ['x'] }])
    expect(parseSignal(x)).toBeNull();
});
test('parseSignal: 정상 입력은 추가 필드를 버리고 input을 걸러 자른다', () => {
  expect(parseSignal(hook({ event: 'Stop', extra: 1 }))).toEqual({ kind: 'hook', event: 'Stop', session: 's1' });
  const s = parseSignal(hook({ event: 'PreToolUse', agentId: 'a', agentType: 'w', tool: 'Bash', input: { command: 'x'.repeat(300), other: 'y' } })) as Extract<Signal, { kind: 'hook' }>;
  expect(s.input).toEqual({ command: 'x'.repeat(200) });
  expect(s.agentId).toBe('a');
  const u = { kind: 'usage', fiveHour: 10, weekly: null, context: 100 };
  expect(parseSignal({ ...u, z: 1 })).toEqual(u);
  expect(parseSignal({ kind: 'delivered', ids: [ID], z: 1 })).toEqual({ kind: 'delivered', ids: [ID] });
  expect(MSG_ID.test(ID)).toBe(true);
});
test('summarize', () => {
  expect(summarize('Edit', { file_path: '/a/b/c.ts' })).toBe('c.ts');
  expect(summarize('Bash', { command: 'pnpm test --run' })).toBe('pnpm');
  expect(summarize('WebFetch', { url: 'https://example.com/x' })).toBe('example.com');
  expect(summarize('Grep', { pattern: 'foo' })).toBe('foo');
  expect(summarize('Edit')).toBe('');
  expect(summarize('Grep', { pattern: 'x'.repeat(200) }).length).toBeLessThanOrEqual(60);
});
test('activityOf', () => {
  for (const t of ['Read', 'Grep', 'Glob', 'WebFetch', 'WebSearch']) expect(activityOf(t)).toBe('read');
  for (const t of ['Edit', 'Write', 'NotebookEdit', 'Bash']) expect(activityOf(t)).toBe('code');
  expect(activityOf('mcp__plugin_harness-office_decision__ask_decision')).toBe('ask');
  expect(activityOf('Agent')).toBe('think');
});

const worker = { id: 'worker-1', role: 'worker', name: '워커 1', model: 'Sonnet', tool: 'Claude Code', status: '대기 중', home: null, at: null, activity: null, tools: [] } as Employee;
const staff = () => [...createStaff('small'), worker];
const h = (o: Record<string, unknown>) => parseSignal(hook(o)) as Extract<Signal, { kind: 'hook' }>;
const get = (r: { staff: Employee[] }, id: string) => r.staff.find(e => e.id === id)!;

test('applyHook: 코디네이터', () => {
  let r = applyHook(staff(), [], h({ event: 'UserPromptSubmit' }), '10:00');
  expect(get(r, 'coordinator')).toMatchObject({ status: '일하는 중', activity: 'think' });
  expect(r.busy).toEqual(['s1']);
  r = applyHook(staff(), [], h({ event: 'PreToolUse', tool: 'Edit', input: { file_path: '/x/a.ts' } }), '10:00');
  expect(get(r, 'coordinator')).toMatchObject({ status: 'Edit a.ts', activity: 'code' });
  expect(r.lines).toEqual([{ key: 'c:coordinator', line: '10:00 Edit a.ts' }]);
  for (const event of ['Stop', 'StopFailure']) {
    r = applyHook(applyHook(staff(), [], h({ event: 'UserPromptSubmit', session: 's2' }), '10:00').staff, ['s1', 's2'], h({ event }), '10:00');
    expect(r.busy).toEqual(['s2']);
    expect(get(r, 'coordinator').status).toBe('일하는 중');
    r = applyHook(r.staff, r.busy, h({ event: 'SessionEnd', session: 's2' }), '10:00');
    expect(get(r, 'coordinator')).toMatchObject({ status: '대기 중', activity: null });
  }
});
test('applyHook: 직원', () => {
  let r = applyHook(staff(), [], h({ event: 'SubagentStart', agentId: 'a1', agentType: 'worker-1' }), '10:00');
  expect(get(r, 'worker-1').status).toBe('일하는 중');
  r = applyHook(r.staff, r.busy, h({ event: 'PreToolUse', agentId: 'a1', agentType: 'worker-1', tool: 'Read', input: { file_path: '/x/f.ts' } }), '10:00');
  expect(get(r, 'worker-1').status).toBe('Read f.ts');
  expect(r.lines[0].key).toBe('c:worker-1');
  r = applyHook(r.staff, r.busy, h({ event: 'Stop', agentId: 'a1', agentType: 'worker-1' }), '10:00');
  expect(get(r, 'worker-1').status).toBe('Read f.ts');
  r = applyHook(r.staff, r.busy, h({ event: 'SubagentStop', agentId: 'a1', agentType: 'worker-1' }), '10:00');
  expect(get(r, 'worker-1')).toMatchObject({ status: '대기 중', activity: null });
});
test('applyHook: 모르는 agentType과 coordinator는 콘솔 줄만', () => {
  for (const agentType of ['general-purpose', 'coordinator']) {
    const base = { agentId: 'a2', agentType };
    const a = applyHook(staff(), [], h({ ...base, event: 'PreToolUse', tool: 'Grep', input: { pattern: 'foo' } }), '10:00');
    expect(a.staff).toEqual(staff());
    expect(a.lines).toEqual([{ key: 'c:coordinator', line: `10:00 ${agentType} 서브에이전트: Grep foo` }]);
    expect(applyHook(staff(), [], h({ ...base, event: 'SubagentStart' }), '10:00').lines[0].line).toBe(`10:00 ${agentType} 서브에이전트: 시작`);
    expect(applyHook(staff(), [], h({ ...base, event: 'SubagentStop' }), '10:00').lines[0].line).toBe(`10:00 ${agentType} 서브에이전트: 끝`);
  }
});
test('inboxLine', () => {
  expect(inboxLine(ID, 'a\r\nb\nc\td')).toBe(`${ID}\ta b c d\n`);
  expect(inboxLine(ID, 'a\nb\tc')).toBe(`${ID}\ta b c\n`);
});
