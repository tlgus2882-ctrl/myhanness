// @vitest-environment node
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { loadState } from '../../src/server/loadState';
import { USAGE_FILE } from '../../src/domain/usage';

const roots: string[] = [];
afterEach(async () => { for (const r of roots.splice(0)) await rm(r, { recursive: true, force: true }); });
const run = async () => ({ code: 0, stdout: '', stderr: '' });
async function load(text?: string) {
  const root = await mkdtemp(join(tmpdir(), 'usage-')); roots.push(root);
  if (text !== undefined) { await mkdir(join(root, '.claude/harness-office'), { recursive: true }); await writeFile(join(root, USAGE_FILE), text); }
  return (await loadState(root, { run })).state;
}
it('usage.json을 읽는다', async () => { const s = await load(JSON.stringify({ version: 1, fiveHour: 5, weekly: null, context: 9, at: '2026-12-14T00:00:00.000Z' })); expect(s.usage).toEqual({ fiveHour: 5, weekly: null, context: 9 }); expect(s.usageAt).toBe('2026-12-14T00:00:00.000Z'); });
it('깨졌으면 모두 null', async () => expect((await load('{')).usage).toEqual({ fiveHour: null, weekly: null, context: null }));
