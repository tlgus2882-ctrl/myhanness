// @vitest-environment node
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { realServer, runScript, tmpProject } from './helpers';

const SCRIPT = join(__dirname, '../../plugins/harness-office/hooks/signal.mjs');
let closers: (() => Promise<void>)[] = [];
afterEach(async () => { await Promise.all(closers.map(c => c())); closers = []; });

it('훅 둘이 동시에 Stop이어도 편지함은 한 번만 전해진다', async () => {
  const p = await tmpProject();
  const srv = await realServer(p);
  closers.push(srv.close);
  await srv.core.sendToCoordinator('첫째');
  await srv.core.sendToCoordinator('둘째');
  const stop = JSON.stringify({ session_id: 's1', hook_event_name: 'Stop' });
  const rs = await Promise.all([1, 2].map(() => runScript(SCRIPT, stop, { CLAUDE_PROJECT_DIR: p })));
  const outs = rs.map(r => r.stdout).filter(Boolean);
  expect(outs).toHaveLength(1);
  expect(outs[0]).toContain('첫째');
  expect(outs[0]).toContain('둘째');
  const log = (await srv.core.getState()).log.filter(e => e.kind === '대화');
  expect(log.filter(e => e.waiting)).toHaveLength(0);
});
