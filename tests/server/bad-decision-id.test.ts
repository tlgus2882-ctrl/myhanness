// @vitest-environment node
import { expect, it } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { startServer } from '../../src/server/http';

it('잘못된 퍼센트 인코딩 결재 id는 400', async () => {
  const core = new MockOfficeApi({ setupDone: true });
  const s = await startServer({ api: core, core, webRoot: null, token: 'd'.repeat(64) });
  const r = await fetch(`http://127.0.0.1:${s.port}/api/decision/%E0%A4%A/wait`, { headers: { authorization: `Bearer ${'d'.repeat(64)}` } });
  await s.close();
  expect(r.status).toBe(400);
  expect(await r.text()).toBe('잘못된 주소예요.');
});
