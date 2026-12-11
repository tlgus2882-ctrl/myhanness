import { test, expect } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initialState } from '../../src/app/OfficeCore';
import { LOCAL_FILE, TEAM_FILE, toFiles } from '../../src/domain/teamFile';

let dir = '', child: ChildProcess | undefined, url = '';

test.beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'office-smoke-'));
  const { team, local } = toFiles(initialState({ setupDone: true }), {});
  await mkdir(join(dir, '.claude/harness-office'), { recursive: true });
  await writeFile(join(dir, TEAM_FILE), JSON.stringify(team));
  await writeFile(join(dir, LOCAL_FILE), JSON.stringify({ ...local, installed: [] })); // installed가 있으면 감지 명령이 돌지 않는다
  child = spawn('node', ['dist/server/main.js', '--project', dir], { stdio: ['ignore', 'pipe', 'inherit'] });
  url = await new Promise<string>((resolve, reject) => {
    let out = '';
    child!.stdout!.on('data', d => { out += d; const m = out.match(/http:\/\/127\.0\.0\.1:\d+\/\?code=\S+/); if (m) resolve(m[0]); });
    child!.once('exit', c => reject(new Error(`서버가 먼저 끝났어요(${c}): ${out}`)));
    setTimeout(() => reject(new Error(`서버 주소를 못 받았어요: ${out}`)), 15000);
  });
});

test.afterAll(async () => {
  child?.kill('SIGTERM');
  if (child && child.exitCode === null) await new Promise(r => child!.once('exit', r));
  if (dir) await rm(dir, { recursive: true, force: true });
});

test('실제 서버로 열고 방을 추가하면 팀 파일에 남는다', async ({ page }) => {
  await page.goto(url);
  const skip = page.getByRole('button', { name: '건너뛰기' });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await expect(page.getByRole('region', { name: '대표실' })).toBeVisible();
  const menu = page.getByRole('navigation', { name: '건설 메뉴' });
  await menu.getByRole('button', { name: '방', exact: true }).click();
  await menu.getByRole('button', { name: /방 추가/ }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('이름').fill('스모크방');
  await d.getByRole('button', { name: '방 추가' }).click();
  await expect(page.getByRole('region', { name: '스모크방' })).toBeVisible();
  await expect.poll(async () => readFile(join(dir, TEAM_FILE), 'utf8')).toContain('스모크방');
});
