// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const dir = join(__dirname, '../../plugins/harness-office');
it('hooks.json: 이벤트 7개, 모두 signal.mjs, timeout 5', () => {
  const h = JSON.parse(readFileSync(join(dir, 'hooks/hooks.json'), 'utf8')).hooks as Record<string, { hooks: { type: string; command: string; timeout: number }[] }[]>;
  expect(Object.keys(h).sort()).toEqual(['SessionEnd', 'Stop', 'StopFailure', 'SubagentStart', 'SubagentStop', 'UserPromptSubmit', 'PreToolUse'].sort());
  for (const g of Object.values(h)) for (const x of g.flatMap(e => e.hooks)) {
    expect(x).toEqual({ type: 'command', command: 'node "${CLAUDE_PLUGIN_ROOT}/hooks/signal.mjs"', timeout: 5 });
  }
});
it('plugin.json', () => {
  expect(JSON.parse(readFileSync(join(dir, '.claude-plugin/plugin.json'), 'utf8'))).toEqual({ name: 'harness-office', version: '0.1.0', description: '하네스 오피스 신호(훅·결재)' });
});
