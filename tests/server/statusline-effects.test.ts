// @vitest-environment node
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { STATUSLINE_SAVED, STATUSLINE_SCRIPT, statusLineCommand } from '../../src/domain/statusLine';
import { nodeEffects, SETTINGS_LOCAL } from '../../src/server/nodeEffects';
import type { Runner } from '../../src/server/runner';

const ok: Runner = { run: async () => ({ code: 0, stdout: '', stderr: '' }) };
const roots: string[] = [];
afterEach(async () => { for (const r of roots.splice(0)) await rm(r, { recursive: true, force: true }); });
const exists = (p: string) => access(p).then(() => true, () => false);

async function setup(settings?: string) {
  const root = await mkdtemp(join(tmpdir(), 'office-sl-'));
  roots.push(root);
  await mkdir(join(root, '.claude'), { recursive: true });
  if (settings !== undefined) await writeFile(join(root, SETTINGS_LOCAL), settings);
  const read = async (rel: string) => JSON.parse(await readFile(join(root, rel), 'utf8'));
  return { root, fx: nodeEffects(root, ok), read };
}
const USER = { type: 'command', command: 'my-line' };

describe('setStatusLine', () => {
  it('켜면 스크립트를 쓰고 원래 값을 보관한다', async () => {
    const { root, fx, read } = await setup(JSON.stringify({ statusLine: USER }));
    await fx.setStatusLine!(true);
    expect(await exists(join(root, STATUSLINE_SCRIPT))).toBe(true);
    expect((await read(SETTINGS_LOCAL)).statusLine.command).toBe(statusLineCommand(root));
    expect(await read(STATUSLINE_SAVED)).toEqual(USER);
  });
  it('다시 켜도 보관 값이 그대로다', async () => {
    const { fx, read } = await setup(JSON.stringify({ statusLine: USER }));
    await fx.setStatusLine!(true); await fx.setStatusLine!(true);
    expect(await read(STATUSLINE_SAVED)).toEqual(USER);
  });
  it('끄면 원래 값으로 돌아간다', async () => {
    const { fx, read } = await setup(JSON.stringify({ statusLine: USER }));
    await fx.setStatusLine!(true); await fx.setStatusLine!(false);
    expect((await read(SETTINGS_LOCAL)).statusLine).toEqual(USER);
  });
  it('그 사이 사용자가 바꿨으면 끄기가 아무것도 바꾸지 않는다', async () => {
    const { root, fx, read } = await setup(JSON.stringify({ statusLine: USER }));
    await fx.setStatusLine!(true);
    const mine = { statusLine: { type: 'command', command: 'other' } };
    await writeFile(join(root, SETTINGS_LOCAL), JSON.stringify(mine));
    await fx.setStatusLine!(false);
    expect(await read(SETTINGS_LOCAL)).toEqual(mine);
    expect(await read(STATUSLINE_SAVED)).toEqual(USER);
  });
  it('깨진 settings면 reject하고 스크립트도 만들지 않는다', async () => {
    const { root, fx } = await setup('{ nope');
    await expect(fx.setStatusLine!(true)).rejects.toThrow();
    expect(await exists(join(root, STATUSLINE_SCRIPT))).toBe(false);
    expect(await exists(join(root, STATUSLINE_SAVED))).toBe(false);
  });
});
