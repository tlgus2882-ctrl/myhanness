import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { mkdtemp, readFile, symlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { runScript, tmpProject } from './helpers';

const HOOK = join(process.cwd(), 'plugins/harness-office/hooks/signal.mjs');
const prompt = JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: 's' });

it('잠금 파일이 링크여도 가리키는 파일을 덮어쓰지 않는다', async () => {
  const p = await tmpProject();
  const dir = await mkdtemp(join(tmpdir(), 'ho-victim-'));
  const victim = join(dir, 'victim.txt');
  await writeFile(victim, 'KEEP');
  const old = new Date(Date.now() - 60_000);
  await utimes(victim, old, old); // 낡은 대상이면 예전 코드가 덮어썼다
  await symlink(victim, join(p, '.claude', 'harness-office', 'autostart.lock'));
  const fake = join(dir, 'open.mjs');
  await writeFile(fake, '');
  const srv = createServer();
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const port = (srv.address() as AddressInfo).port;
  await new Promise<void>((r) => srv.close(() => r()));
  await writeFile(join(p, '.claude', 'harness-office', 'server.json'), JSON.stringify({ port, token: 't' }));
  const r = await runScript(HOOK, prompt, { CLAUDE_PROJECT_DIR: p, HARNESS_OFFICE_OPEN: fake });
  expect(r.code).toBe(0);
  await new Promise((x) => setTimeout(x, 300));
  expect(await readFile(victim, 'utf8')).toBe('KEEP');
});
