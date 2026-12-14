// @vitest-environment node
import { writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { fakeServer, runScript, tmpProject } from './helpers';

const HOOK = join(__dirname, '../../plugins/harness-office/hooks/signal.mjs');
const line = (type: string, t: number) => JSON.stringify({ type, message: { usage: { input_tokens: t, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } } });

it('서버가 응답하지 않아도 컨텍스트를 보내는 Stop 훅은 1.5초 안에 끝난다', async () => {
  const p = await tmpProject(), t = join(p, 't.jsonl');
  await writeFile(t, line('assistant', 50_000) + '\n');
  const srv = createServer(() => { /* 끝내지 않는다 */ });
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r));
  await writeFile(join(p, '.claude', 'harness-office', 'server.json'), JSON.stringify({ port: (srv.address() as AddressInfo).port, token: 'tok' }));
  const r = await runScript(HOOK, JSON.stringify({ session_id: 's', hook_event_name: 'Stop', transcript_path: t }), { CLAUDE_PROJECT_DIR: p });
  srv.closeAllConnections(); srv.close();
  expect(r.code).toBe(0);
  expect(r.ms).toBeLessThan(1500);
});
it('토큰이 0인 assistant 기록(오류 메시지)은 건너뛴다', async () => {
  const p = await tmpProject(), f = await fakeServer(p), t = join(p, 't.jsonl');
  await writeFile(t, [line('assistant', 50_000), line('assistant', 0)].join('\n') + '\n');
  await runScript(HOOK, JSON.stringify({ session_id: 's', hook_event_name: 'Stop', transcript_path: t }), { CLAUDE_PROJECT_DIR: p });
  await f.close();
  expect(f.hits.map(h => h.body)).toContainEqual({ kind: 'context', context: 25 });
});
it('일반 파일이 아니면 읽지 않는다', async () => {
  const p = await tmpProject(), f = await fakeServer(p);
  const r = await runScript(HOOK, JSON.stringify({ session_id: 's', hook_event_name: 'Stop', transcript_path: p }), { CLAUDE_PROJECT_DIR: p });
  await f.close();
  expect(r.code).toBe(0);
  expect(f.hits.some(h => (h.body as { kind: string }).kind === 'context')).toBe(false);
});
