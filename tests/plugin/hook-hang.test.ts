// @vitest-environment node
import { writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { runScript, tmpProject } from './helpers';

it('서버가 응답하지 않아도 Stop 훅은 1.5초 안에 0으로 끝나고 block을 낸다', async () => {
  const p = await tmpProject();
  const srv = createServer(() => { /* 끝내지 않는다 */ });
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r));
  const dir = join(p, '.claude', 'harness-office');
  await writeFile(join(dir, 'server.json'), JSON.stringify({ port: (srv.address() as AddressInfo).port, token: 'tok' }));
  await writeFile(join(dir, 'inbox.txt'), '하나\n둘\n');
  const r = await runScript(join(__dirname, '../../plugins/harness-office/hooks/signal.mjs'), JSON.stringify({ session_id: 's', hook_event_name: 'Stop' }), { CLAUDE_PROJECT_DIR: p });
  srv.closeAllConnections(); srv.close();
  expect(r.code).toBe(0);
  expect(r.ms).toBeLessThan(1500);
  expect(JSON.parse(r.stdout).decision).toBe('block');
});
