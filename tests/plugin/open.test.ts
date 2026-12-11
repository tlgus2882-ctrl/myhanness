// @vitest-environment node
import { spawn } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { tmpProject } from './helpers';

const OPEN = join(__dirname, '../../plugins/harness-office/open.mjs');
const run = (arg: string) => new Promise<{ code: number; out: string }>((resolve) => {
  const c = spawn(process.execPath, [OPEN, arg], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  c.stdout.on('data', (d) => { out += d; });
  c.stderr.on('data', (d) => { out += d; });
  c.on('close', (code) => resolve({ code: code ?? -1, out }));
});
let project = '';
afterEach(async () => {
  if (!project) return;
  try {
    const { pid } = JSON.parse(await readFile(join(project, '.claude/harness-office/server.json'), 'utf8'));
    if (pid) process.kill(pid, 'SIGTERM');
  } catch { /* 서버가 뜨지 않았다 */ }
  project = '';
});

it('처음이면 서버를 분리 실행하고 주소를 찍는다, 두 번째는 같은 서버의 새 주소', async () => {
  project = await tmpProject();
  const re = /^http:\/\/127\.0\.0\.1:(\d+)\/\?code=([0-9a-f]+)$/;
  const a = await run(project);
  expect(a.code).toBe(0);
  const ma = a.out.trim().split('\n').at(-1)!.match(re);
  expect(ma).not.toBeNull();
  const { pid } = JSON.parse(await readFile(join(project, '.claude/harness-office/server.json'), 'utf8'));
  expect(() => process.kill(pid, 0)).not.toThrow();
  const b = await run(project);
  expect(b.code).toBe(0);
  const mb = b.out.trim().split('\n').at(-1)!.match(re);
  expect(mb![1]).toBe(ma![1]);
  expect(mb![2]).not.toBe(ma![2]);
}, 30000);

it('프로젝트 폴더가 없으면 종료 코드 1', async () => {
  const r = await run(join(await tmpProject(), 'nope'));
  expect(r.code).toBe(1);
  expect(r.out.trim().split('\n')).toHaveLength(1);
});
