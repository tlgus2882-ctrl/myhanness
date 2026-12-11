// @vitest-environment node
import { request, type IncomingMessage } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { startServer } from '../../src/server/http';

const TOKEN = 'a'.repeat(64);
let closers: (() => Promise<void>)[] = [];
afterEach(async () => { await Promise.all(closers.map(c => c())); closers = []; });

async function boot(webRoot: string | null = null) {
  const api = new MockOfficeApi({ setupDone: true });
  const s = await startServer({ api, webRoot, token: TOKEN });
  closers.push(s.close);
  return { api, s };
}
type R = { status: number; headers: IncomingMessage['headers']; body: string };
const call = (port: number, path: string, o: { method?: string; headers?: Record<string, string>; body?: string } = {}) =>
  new Promise<R>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method: o.method ?? 'GET', headers: o.headers }, res => {
      let body = '';
      res.on('data', d => { body += d; });
      res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end(o.body);
  });
const bearer = { Authorization: `Bearer ${TOKEN}` };
const post = (port: number, body: unknown, headers: Record<string, string> = bearer) =>
  call(port, '/api/call', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const cookieOf = (r: R) => String(r.headers['set-cookie']?.[0]).split(';')[0];
const login = async (port: number, code: string) => cookieOf(await call(port, `/?code=${code}`));

function stream(port: number, path: string, headers: Record<string, string>) {
  return new Promise<{ res: IncomingMessage; text: () => string }>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, headers }, res => {
      let text = '';
      res.on('data', d => { text += d; });
      resolve({ res, text: () => text });
    });
    req.on('error', reject);
    req.end();
  });
}
const until = async (f: () => boolean) => { for (let i = 0; i < 100 && !f(); i++) await new Promise(r => setTimeout(r, 20)); };

describe('로컬 서버', () => {
  it('토큰 없이 /api/call과 /api/events는 403', async () => {
    const { s } = await boot();
    expect((await post(s.port, { method: 'getState' }, {})).status).toBe(403);
    expect((await call(s.port, '/api/events')).status).toBe(403);
  });
  it('틀린 Bearer 토큰은 403', async () => {
    const { s } = await boot();
    expect((await post(s.port, { method: 'getState' }, { Authorization: 'Bearer nope' })).status).toBe(403);
    expect((await post(s.port, { method: 'getState' }, { Authorization: `Bearer ${'b'.repeat(64)}` })).status).toBe(403);
  });
  it('남의 Origin은 403', async () => {
    const { s } = await boot();
    expect((await post(s.port, { method: 'getState' }, { ...bearer, Origin: 'http://evil.example' })).status).toBe(403);
    expect((await post(s.port, { method: 'getState' }, { ...bearer, Origin: `http://localhost:${s.port}` })).status).toBe(200);
  });
  it('바꿔치기한 Host는 403', async () => {
    const { s } = await boot();
    expect((await post(s.port, { method: 'getState' }, { ...bearer, Host: `evil.example:${s.port}` })).status).toBe(403);
    expect((await call(s.port, `/?code=${s.issueCode()}`, { headers: { Host: 'evil.example' } })).status).toBe(403);
  });
  it('일회용 코드는 쿠키로 바뀌고 두 번째는 403', async () => {
    const { s } = await boot();
    const code = s.issueCode();
    const r = await call(s.port, `/?code=${code}`);
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe('/');
    expect(String(r.headers['set-cookie'])).toMatch(/HttpOnly/);
    expect(String(r.headers['set-cookie'])).toMatch(/SameSite=Strict/);
    expect((await call(s.port, `/?code=${code}`)).status).toBe(403);
    expect((await call(s.port, '/?code=garbage')).status).toBe(403);
    expect((await post(s.port, { method: 'getState' }, { Cookie: cookieOf(r) })).status).toBe(200);
  });
  it('목록에 없는 method는 400', async () => {
    const { s } = await boot();
    for (const m of ['constructor', 'subscribe', '__proto__', 'flush']) expect((await post(s.port, { method: m })).status).toBe(400);
  });
  it('잘못된 JSON은 400, 1MB 넘는 본문은 413', async () => {
    const { s } = await boot();
    const bad = await call(s.port, '/api/call', { method: 'POST', headers: bearer, body: '{' });
    expect(bad.status).toBe(400);
    const big = await post(s.port, { method: 'getState', args: ['x'.repeat(1024 * 1024 + 1)] }).catch(() => ({ status: 413 }));
    expect(big.status).toBe(413);
  });
  it('call은 OfficeApi 결과와 오류를 그대로 돌려준다', async () => {
    const { s } = await boot();
    const ok = JSON.parse((await post(s.port, { method: 'getState' })).body);
    expect(ok.ok).toBe(true);
    expect(ok.value.rooms.length).toBeGreaterThan(0);
    const bad = JSON.parse((await post(s.port, { method: 'approve', args: ['nope'] })).body);
    expect(bad.ok).toBe(false);
    expect(bad.error).toContain('모르는 승인');
  });
  it('events는 상태가 바뀌면 state를 보낸다', async () => {
    const { api, s } = await boot();
    const cookie = await login(s.port, s.issueCode());
    const ev = await stream(s.port, '/api/events', { Cookie: cookie });
    expect(ev.res.headers['content-type']).toBe('text/event-stream');
    await api.addRoom({ name: '새방이에요', kind: 'general', row: 0 });
    await until(() => ev.text().includes('새방이에요'));
    expect(ev.text()).toContain('event: state');
    expect(ev.text()).toContain('새방이에요');
  });
  it('watch는 lines를 보낸다', async () => {
    const { s } = await boot();
    const ev = await stream(s.port, '/api/watch?kind=tool&id=github', bearer);
    await until(() => ev.text().includes('event: lines'));
    expect(ev.text()).toContain('event: lines');
    expect((await call(s.port, '/api/watch?kind=x&id=a', { headers: bearer })).status).toBe(400);
  });
  it('127.0.0.1에만 묶인다', async () => {
    const { s } = await boot();
    await expect(new Promise((res, rej) => {
      const r = request({ host: '::1', port: s.port }, res).on('error', rej);
      r.end();
    })).rejects.toThrow();
  });
  it('api/code는 Bearer로만 새 코드를 준다', async () => {
    const { s } = await boot();
    const cookie = await login(s.port, s.issueCode());
    expect((await call(s.port, '/api/code', { method: 'POST', headers: { Cookie: cookie } })).status).toBe(403);
    const r = await call(s.port, '/api/code', { method: 'POST', headers: bearer });
    expect(r.status).toBe(200);
    const cookie2 = await login(s.port, JSON.parse(r.body).code);
    expect((await call(s.port, '/api/health', { headers: { Cookie: cookie2 } })).status).toBe(200);
  });
  it('일회용 코드는 60초 뒤 만료된다', async () => {
    const { s } = await boot();
    const code = s.issueCode();
    const now = Date.now();
    const spy = (await import('vitest')).vi.spyOn(Date, 'now').mockReturnValue(now + 61_000);
    try { expect((await call(s.port, `/?code=${code}`)).status).toBe(403); } finally { spy.mockRestore(); }
  });
  it('정적 파일은 인증이 필요하고 webRoot 밖으로 나가지 않는다', async () => {
    const { mkdtemp, writeFile, mkdir } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = await mkdtemp(join(tmpdir(), 'web-'));
    await mkdir(join(dir, 'web'));
    await writeFile(join(dir, 'web', 'index.html'), '<p>office</p>');
    await writeFile(join(dir, 'secret.txt'), 'SECRET');
    const { s } = await boot(join(dir, 'web'));
    expect((await call(s.port, '/')).status).toBe(403);
    const h = { headers: bearer };
    const idx = await call(s.port, '/', h);
    expect(idx.body).toBe('<p>office</p>');
    expect(idx.headers['content-security-policy']).toBe("default-src 'self'");
    expect(idx.headers['access-control-allow-origin']).toBeUndefined();
    for (const p of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt']) {
      expect((await call(s.port, p, h)).body).not.toContain('SECRET');
    }
    expect((await call(s.port, '/some/route', h)).body).toBe('<p>office</p>');
  });
  it('close는 열린 이벤트 스트림이 있어도 끝난다', async () => {
    const { s } = await boot();
    await stream(s.port, '/api/events', bearer);
    await s.close();
  });
});
