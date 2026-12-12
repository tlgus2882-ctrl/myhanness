// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import type { Effects } from '../../src/app/effects';
import { toFiles } from '../../src/domain/teamFile';
import { loadState } from '../../src/server/loadState';
import { addTrusted } from '../../src/server/trustFile';

const noRun = { run: async () => ({ code: 1, stdout: '', stderr: '' }) };
let dir: string, prev: string | undefined;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'trust-')); prev = process.env.HARNESS_OFFICE_TRUST; process.env.HARNESS_OFFICE_TRUST = join(dir, 'trust.json'); });
afterEach(async () => { if (prev === undefined) delete process.env.HARNESS_OFFICE_TRUST; else process.env.HARNESS_OFFICE_TRUST = prev; await rm(dir, { recursive: true, force: true }); });

const mine = { name: 'Mine', argv: ['mine', '-x'], models: ['m'], signal: 'json', limitTools: false };
async function project(runtimes: unknown[]) {
  const root = await mkdtemp(join(dir, 'p-'));
  await mkdir(join(root, '.claude'), { recursive: true });
  const { team } = toFiles(initialState({ setupDone: true, teamSize: 'small' }), {});
  await writeFile(join(root, '.claude/harness-team.json'), JSON.stringify({ ...team, runtimes }));
  return root;
}

test('팀 파일·local.json에 미리 넣은 승인은 무시하고 홈 파일 내용만 쓴다', async () => {
  const root = await project([mine]);
  await writeFile(join(root, '.claude/harness-local.json'), JSON.stringify({ version: 1, installed: null, disconnected: [], trustedRuntimes: [{ name: 'Mine', argv: ['mine', '-x'] }] }));
  expect((await loadState(root, noRun)).state.trustedRuntimes).toEqual([]);
  await addTrusted(root, { name: 'Mine', argv: ['mine', '-x'] });
  expect((await loadState(root, noRun)).state.trustedRuntimes).toEqual([{ name: 'Mine', argv: ['mine', '-x'] }]);
});

test('깨진 runtimes 항목이 있어도 loadState가 던지지 않는다', async () => {
  const root = await project([null, 3, { name: 'x', argv: 'y' }, mine]);
  const { state } = await loadState(root, noRun);
  expect(state.runtimes.map(r => r.name)).toContain('Mine');
});

test('toFiles 결과에 trustedRuntimes가 없다', () => {
  const s = { ...initialState({ setupDone: true }), trustedRuntimes: [{ name: 'M', argv: ['m'] }] };
  const f = toFiles(s, {});
  expect(JSON.stringify(f)).not.toContain('trustedRuntimes');
});

test('프로그램 추가를 승인하면 trustedRuntimes에 들어가고 trustRuntime이 불린다', async () => {
  const trusted: unknown[] = [];
  const effects = { run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {}, save: async () => {}, deliver: async () => {}, localIgnored: async () => true, trustRuntime: async (r: unknown) => { trusted.push(r); } } as Effects;
  const core = new OfficeCore(initialState({ setupDone: true }), effects);
  const p = await core.requestAddRuntime({ name: 'Mine', cmd: 'mine -x', signal: 'json', models: '' });
  await core.approve(p.approvalId);
  expect(trusted).toEqual([{ name: 'Mine', argv: ['mine', '-x'] }]);
  expect((await core.getState()).trustedRuntimes).toEqual([{ name: 'Mine', argv: ['mine', '-x'] }]);
});
