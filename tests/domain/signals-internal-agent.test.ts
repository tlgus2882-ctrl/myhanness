import { expect, test } from 'vitest';
import { applyHook } from '../../src/domain/signals';
import { createStaff } from '../../src/domain/team';

// 스모크: 서브에이전트를 쓰지 않아도 agent_type 없는 SubagentStop이 온다(Claude 내부 작업)
test('agent_type 없는 서브에이전트 신호는 콘솔에 남기지 않는다', () => {
  const staff = createStaff('small');
  const r = applyHook(staff, [], { kind: 'hook', event: 'SubagentStop', session: 's1', agentId: 'a1' }, '10:00');
  expect(r.lines).toEqual([]);
  expect(r.staff).toBe(staff);
});
