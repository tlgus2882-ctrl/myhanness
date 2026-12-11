// @vitest-environment node
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { tmpProject } from './helpers';

const OPEN = join(__dirname, '../../plugins/harness-office/open.mjs');

it('서버가 시작하다 꺼지면 기다리지 않고 그 이유를 함께 보여 준다', async () => {
  const project = await tmpProject();
  await mkdir(join(project, '.claude'), { recursive: true });
  await writeFile(join(project, '.claude/harness-team.json'), '{}');
  const t = Date.now();
  const r = await new Promise<{ code: number; err: string }>((resolve) => {
    const c = spawn(process.execPath, [OPEN, project], { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    c.stderr.on('data', (d) => { err += d; });
    c.on('close', (code) => resolve({ code: code ?? -1, err }));
  });
  expect(r.code).toBe(1);
  expect(r.err).toContain('앱을 띄우지 못했어요');
  expect(r.err).toContain('모양이 맞지 않아요: version');
  expect(Date.now() - t).toBeLessThan(8000);
}, 20000);
