// @vitest-environment node
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { build } from 'vite';
import type { Employee } from '../../src/domain/team';
import type { Runtime } from '../../src/domain/runtimes';
import { startWorkProcess } from '../../src/server/work';

const FIXTURE = resolve(__dirname, '../fixtures/fake-ai.mjs');
const rt = (argv: string[] = [process.execPath, FIXTURE]): Runtime => ({ name: 'Fake', argv, models: ['x'], signal: 'json', limitTools: false });
const emp = { id: 'fake-1', name: '가짜', model: 'x', tool: 'Fake' } as unknown as Employee;

const pids: number[] = [];
const dirs: string[] = [];
afterEach(async () => {
  delete process.env.FAKE_MODE;
  for (const p of pids.splice(0)) try { process.kill(p, 'SIGKILL'); } catch { /* 이미 없음 */ }
  for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true });
});

const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const until = async (cond: () => boolean, ms = 5000) => {
  const end = Date.now() + ms;
  while (!cond()) { if (Date.now() > end) throw new Error('시간 초과'); await new Promise(r => setTimeout(r, 20)); }
};
const tmp = async () => { const d = await mkdtemp(join(tmpdir(), 'work-')); dirs.push(d); return d; };

function run(mode: string, root: string, runtime = rt()) {
  process.env.FAKE_MODE = mode;
  const lines: string[] = [];
  const exits: { code: number; error?: string }[] = [];
  const h = startWorkProcess(root, { employee: emp, runtime, task: '일' }, { line: l => lines.push(l), exit: r => exits.push(r) });
  return { lines, exits, ...h };
}

test('줄을 하나씩 넘기고 종료를 한 번 알린다', async () => {
  const r = run('lines', await tmp());
  await until(() => r.exits.length > 0);
  expect(r.lines).toEqual(['{"a":1}', '{"b":2}', '{"c":3}']);
  expect(r.exits).toEqual([{ code: 0 }]);
});

test('실패하면 표준 오류 마지막 줄을 이유로', async () => {
  const r = run('fail', await tmp());
  await until(() => r.exits.length > 0);
  expect(r.exits).toEqual([{ code: 2, error: 'boom' }]);
});

test('없는 명령이면 exit -1과 오류 메시지', async () => {
  const r = run('lines', await tmp(), rt(['/no/such/bin']));
  await until(() => r.exits.length > 0);
  expect(r.exits).toHaveLength(1);
  expect(r.exits[0].code).toBe(-1);
  expect(r.exits[0].error).toBeTruthy();
});

async function hang() {
  const r = run('hang', await tmp());
  await until(() => r.lines.some(l => l.startsWith('child ')));
  const pid = Number(r.lines[0].split(' ')[1]);
  pids.push(pid);
  return { r, pid };
}

test('stop은 손주 프로세스까지 끝낸다', async () => {
  const { r, pid } = await hang();
  expect(alive(pid)).toBe(true);
  r.stop();
  await until(() => r.exits.length > 0);
  await until(() => !alive(pid));
});

test('stop을 두 번 불러도 exit는 한 번', async () => {
  const { r } = await hang();
  r.stop(); r.stop();
  await until(() => r.exits.length > 0);
  await new Promise(res => setTimeout(res, 200));
  r.stop();
  expect(r.exits).toHaveLength(1);
});

test('에이전트 파일 본문을 프롬프트 앞에 붙인다', async () => {
  const root = await tmp();
  await mkdir(join(root, '.claude/agents'), { recursive: true });
  await writeFile(join(root, '.claude/agents/fake-1.md'), '---\nname: fake-1\n---\n당신은 가짜입니다.\n');
  const r = run('echo', root);
  await until(() => r.exits.length > 0);
  const prompt = JSON.parse(r.lines[0]) as string;
  expect(prompt).toContain('당신은 가짜입니다.');
  expect(prompt).toContain('할 일:\n일');
  expect(prompt).not.toContain('name: fake-1');
});

test('서버 프로세스가 끝나면 남은 일 그룹도 끝난다', async () => {
  const out = await tmp();
  await build({ configFile: false, logLevel: 'silent', build: { ssr: resolve(__dirname, '../../src/server/work.ts'), outDir: out, emptyOutDir: false, rollupOptions: { output: { entryFileNames: 'work.mjs', format: 'es' } } } });
  const script = join(out, 'host.mjs');
  await writeFile(script, `
    import { startWorkProcess } from './work.mjs';
    process.env.FAKE_MODE = 'hang';
    startWorkProcess(${JSON.stringify(out)}, { employee: { id: 'x', name: 'x', model: 'x' }, runtime: { argv: [process.execPath, ${JSON.stringify(FIXTURE)}] }, task: 't' },
      { line: l => { if (l.startsWith('child ')) { console.log(l); process.exit(0); } }, exit() {} });
  `);
  const host = spawn(process.execPath, [script], { stdio: ['ignore', 'pipe', 'inherit'] });
  let text = '';
  host.stdout.on('data', d => { text += d; });
  await until(() => /child \d+/.test(text));
  const pid = Number(/child (\d+)/.exec(text)![1]);
  pids.push(pid);
  await until(() => !alive(pid), 2000);
});

test('argv가 비어도 exit -1과 오류를 한 번 알린다', async () => {
  const r = run('lines', await tmp(), rt([]));
  await until(() => r.exits.length > 0);
  await new Promise(res => setTimeout(res, 100));
  expect(r.exits).toHaveLength(1);
  expect(r.exits[0].code).toBe(-1);
  expect(r.exits[0].error).toBeTruthy();
});

test('spawn이 동기로 던져도(인자에 NUL) exit -1과 오류를 한 번 알린다', async () => {
  process.env.FAKE_MODE = 'lines';
  const exits: { code: number; error?: string }[] = [];
  startWorkProcess(await tmp(), { employee: emp, runtime: rt(), task: 'a\0b' }, { line() {}, exit: r => exits.push(r) });
  await until(() => exits.length > 0);
  await new Promise(res => setTimeout(res, 100));
  expect(exits).toHaveLength(1);
  expect(exits[0].code).toBe(-1);
  expect(exits[0].error).toBeTruthy();
});
