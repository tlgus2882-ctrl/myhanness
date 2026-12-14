// @vitest-environment node
import { request } from 'node:http';
import { afterEach, expect, it } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { startServer } from '../../src/server/http';

let closers: (() => Promise<void>)[] = [];
afterEach(async () => { await Promise.all(closers.map(c => c())); closers = []; });

it('틀린 코드는 403과 다시 여는 방법을 안내한다', async () => {
  const s = await startServer({ api: new MockOfficeApi({ setupDone: true }), webRoot: null, token: 'a'.repeat(64) });
  closers.push(s.close);
  const r = await new Promise<{ status: number; body: string }>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: s.port, path: '/?code=x' }, res => {
      let body = ''; res.on('data', d => { body += d; });
      res.on('end', () => resolve({ status: res.statusCode!, body }));
    });
    req.on('error', reject); req.end();
  });
  expect(r.status).toBe(403);
  expect(r.body).toContain('코드가 맞지 않거나 만료됐어요. 터미널에서 /harness-office:open을 다시 실행해 새 주소로 열어 주세요.');
});
