// @vitest-environment node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { realServer, runScript, tmpProject } from './helpers';

const SCRIPT = join(__dirname, '../../plugins/harness-office/hooks/signal.mjs');
let closers: (() => Promise<void>)[] = [];
afterEach(async () => { await Promise.all(closers.map(c => c())); closers = []; });

const ev = (o: object) => JSON.stringify({ session_id: 's1', ...o });
const PRE = ev({ hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: '/a/b.ts', content: 'SECRET-IN' }, tool_response: { text: 'SECRET-OUT' } });

async function setup(on = true) {
  const p = await tmpProject();
  const srv = on ? await realServer(p) : null;
  if (srv) closers.push(srv.close);
  const run = (stdin: string) => runScript(SCRIPT, stdin, { CLAUDE_PROJECT_DIR: p });
  const dir = join(p, '.claude', 'harness-office');
  return { p, srv, run, dir, inbox: join(dir, 'inbox.txt'), reading: join(dir, 'inbox.reading') };
}
const consoleOf = (core: { watchConsole(id: string, f: (l: string[]) => void): () => void }) => {
  let out: string[] = [];
  core.watchConsole('coordinator', l => { out = l; })();
  return out;
};

describe('signal.mjs', () => {
  it('PreToolUse를 보내고 0으로 끝난다. 결과 글은 서버에 없다', async () => {
    const s = await setup();
    const r = await s.run(PRE);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe('');
    expect(consoleOf(s.srv!.core).join('\n')).toContain('Read b.ts');
    const all = JSON.stringify(await s.srv!.core.getState()) + consoleOf(s.srv!.core).join('');
    expect(all).not.toContain('SECRET');
  });

  it('Stop: 편지함 두 줄을 block으로 전하고 비우며 전달됨으로 바꾼다. 다시 Stop이면 조용하다', async () => {
    const s = await setup();
    await s.srv!.core.sendToCoordinator('첫째 말');
    await s.srv!.core.sendToCoordinator('둘째 말');
    const r = await s.run(ev({ hook_event_name: 'Stop' }));
    const out = JSON.parse(r.stdout);
    expect(out.decision).toBe('block');
    expect(out.reason).toContain('첫째 말');
    expect(out.reason).toContain('둘째 말');
    expect(existsSync(s.inbox)).toBe(false);
    expect(existsSync(s.reading)).toBe(false);
    const talk = (await s.srv!.core.getState()).log.filter(e => e.text.startsWith('나:'));
    expect(talk).toHaveLength(2);
    expect(talk.every(e => e.waiting === false)).toBe(true);
    expect((await s.run(ev({ hook_event_name: 'Stop' }))).stdout).toBe('');
  });

  it('UserPromptSubmit는 additionalContext 형식', async () => {
    const s = await setup();
    await s.srv!.core.sendToCoordinator('안녕');
    const out = JSON.parse((await s.run(ev({ hook_event_name: 'UserPromptSubmit', prompt: '비밀' }))).stdout);
    expect(out.hookSpecificOutput.hookEventName).toBe('UserPromptSubmit');
    expect(out.hookSpecificOutput.additionalContext).toContain('안녕');
  });

  it('inbox.reading이 남아 있으면 그것부터 전하고 새 inbox.txt는 그대로', async () => {
    const s = await setup();
    await writeFile(s.reading, '남은 말\n');
    await writeFile(s.inbox, '새 말\n');
    const out = JSON.parse((await s.run(ev({ hook_event_name: 'Stop' }))).stdout);
    expect(out.reason).toContain('남은 말');
    expect(out.reason).not.toContain('새 말');
    expect(await readFile(s.inbox, 'utf8')).toBe('새 말\n');
    expect(existsSync(s.reading)).toBe(false);
  });

  it('서버가 꺼져 있어도 1.5초 안에 0으로 끝나고 전달은 된다', async () => {
    const s = await setup(false);
    await mkdir(s.dir, { recursive: true });
    await writeFile(join(s.dir, 'server.json'), JSON.stringify({ port: 1, token: 'tok' }));
    await writeFile(s.inbox, '꺼진 중 말\n');
    const r = await s.run(ev({ hook_event_name: 'Stop' }));
    expect(r.code).toBe(0);
    expect(r.ms).toBeLessThan(1500);
    expect(JSON.parse(r.stdout).reason).toContain('꺼진 중 말');
  });

  it('깨진 stdin은 0, 출력 없음', async () => {
    const s = await setup();
    const r = await s.run('{깨짐');
    expect(r.code).toBe(0);
    expect(r.stdout).toBe('');
  });

  it('agentId·agentType·tool은 비면 보내지 않는다', async () => {
    const { fakeServer } = await import('./helpers');
    const p = await tmpProject();
    const f = await fakeServer(p);
    closers.push(f.close);
    await runScript(SCRIPT, ev({ hook_event_name: 'Stop', agent_id: '', agent_type: '', tool_name: '' }), { CLAUDE_PROJECT_DIR: p });
    expect(f.hits[0].body).toEqual({ kind: 'hook', event: 'Stop', session: 's1' });
    await runScript(SCRIPT, PRE, { CLAUDE_PROJECT_DIR: p });
    expect(f.hits[1].body).toEqual({ kind: 'hook', event: 'PreToolUse', session: 's1', tool: 'Read', input: { file_path: '/a/b.ts' } });
  });
});
