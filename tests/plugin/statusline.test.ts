// @vitest-environment node
import { execSync } from 'node:child_process';
import { copyFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fakeServer, runScript, tmpProject } from './helpers';

const SRC = join(__dirname, '../../plugins/harness-office/statusline.mjs');
const INPUT = JSON.stringify({ rate_limits: { five_hour: { used_percentage: 30, resets_at: 1 }, seven_day: { used_percentage: 5, resets_at: 2 } }, context_window: { used_percentage: 12 } });
let closers: (() => Promise<void>)[] = [];
afterEach(async () => { await Promise.all(closers.map(c => c())); closers = []; });

async function setup(opts: { orig?: unknown; proj?: unknown; user?: unknown; server?: boolean } = {}) {
  const p = await tmpProject();
  const dir = join(p, '.claude', 'harness-office');
  const file = join(dir, 'statusline.mjs');
  await copyFile(SRC, file);
  const home = await tmpProject();
  const w = (f: string, v: unknown) => writeFile(f, JSON.stringify(v));
  if (opts.orig) await w(join(dir, 'statusline.json'), opts.orig);
  if (opts.proj) await w(join(p, '.claude', 'settings.json'), { statusLine: opts.proj });
  if (opts.user) await w(join(home, '.claude', 'settings.json'), { statusLine: opts.user });
  const server = opts.server === false ? null : await fakeServer(p);
  if (server) closers.push(server.close);
  const run = (stdin = INPUT) => runScript(file, stdin, { HOME: home });
  return { server, run, dir, p, home };
}
const cmd = (command: string) => ({ type: 'command', command });

describe('statusline.mjs', () => {
  it('사용량을 서버로 보낸다', async () => {
    const s = await setup();
    await s.run();
    expect(s.server!.hits).toEqual([{ path: '/api/signal', auth: 'Bearer tok', body: { kind: 'usage', fiveHour: 30, weekly: 5, context: 12 } }]);
  });
  it('rate_limits가 없으면 null', async () => {
    const s = await setup();
    await s.run('{"context_window":{"used_percentage":12}}');
    expect(s.server!.hits[0].body).toEqual({ kind: 'usage', fiveHour: null, weekly: null, context: 12 });
  });
  it('원래 명령이 없으면 기본 문구', async () => {
    const r = await (await setup()).run();
    expect(r.stdout).toBe('하네스 오피스\n'); expect(r.code).toBe(0);
  });
  it('보관된 명령에 입력을 넘긴다', async () => {
    const r = await (await setup({ orig: cmd('cat') })).run();
    expect(r.stdout.trim()).toBe(INPUT);
  });
  it('보관 파일이 없으면 프로젝트 설정', async () => {
    expect((await (await setup({ proj: cmd('echo proj') })).run()).stdout).toBe('proj\n');
  });
  it('보관 값이 우리 스크립트면 건너뛰고 프로젝트 설정', async () => {
    const r = await (await setup({ orig: cmd('node /x/harness-office/statusline.mjs'), proj: cmd('echo proj') })).run();
    expect(r.stdout).toBe('proj\n');
  });
  it('사용자 설정이 마지막 순서', async () => {
    expect((await (await setup({ user: cmd('echo user') })).run()).stdout).toBe('user\n');
    expect((await (await setup({ proj: cmd('echo proj'), user: cmd('echo user') })).run()).stdout).toBe('proj\n');
  });
  it('원래 명령이 느리면 2.5초 안에 기본 문구', async () => {
    const r = await (await setup({ orig: cmd('sleep 5') })).run();
    expect(r.stdout).toBe('하네스 오피스\n'); expect(r.code).toBe(0); expect(r.ms).toBeLessThan(2500);
  });
  it('원래 명령이 실패하면 기본 문구', async () => {
    expect((await (await setup({ orig: cmd('exit 3') })).run()).stdout).toBe('하네스 오피스\n');
  });
  it('서버가 꺼져도 원래 출력이 나오고 빨리 끝난다', async () => {
    const s = await setup({ orig: cmd('echo orig') });
    await s.server!.close();
    const r = await s.run();
    expect(r.stdout).toBe('orig\n'); expect(r.ms).toBeLessThan(1500);
  });
  it('server.json이 없어도 0으로 끝난다', async () => {
    const r = await (await setup({ server: false, orig: cmd('echo orig') })).run('not json');
    expect(r.stdout).toBe('orig\n'); expect(r.code).toBe(0);
  });
  it('타임아웃되면 원래 명령의 자식 프로세스도 남기지 않는다', async () => {
    const r = await (await setup({ orig: cmd('sleep 7.31; echo x') })).run();
    expect(r.stdout).toBe('하네스 오피스\n'); expect(r.ms).toBeLessThan(2500);
    await new Promise(res => setTimeout(res, 200));
    expect(execSync('pgrep -f "sleep 7[.]31" || true').toString().trim()).toBe('');
  });
  it('여러 줄 출력을 그대로 낸다', async () => {
    expect((await (await setup({ orig: cmd("printf 'a\\nb\\n'") })).run()).stdout).toBe('a\nb\n');
  });
});
