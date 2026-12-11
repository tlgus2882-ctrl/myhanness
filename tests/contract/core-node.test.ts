// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { toFiles } from '../../src/domain/teamFile';
import { loadState } from '../../src/server/loadState';
import { nodeEffects } from '../../src/server/nodeEffects';
import type { Runner } from '../../src/server/runner';
import { officeContract } from './contract';

const ok: Runner = { run: async () => ({ code: 0, stdout: '', stderr: '' }) };

officeContract('core+node', async () => {
  const root = await mkdtemp(join(tmpdir(), 'office-contract-'));
  const { team, local } = toFiles({ ...initialState({ setupDone: true }), installed: ['github'] }, {});
  await mkdir(join(root, '.claude/harness-office'), { recursive: true });
  await writeFile(join(root, '.claude/harness-team.json'), JSON.stringify(team));
  await writeFile(join(root, '.claude/harness-office/local.json'), JSON.stringify(local));
  const { state, setupAnswers } = await loadState(root, ok);
  const api = new OfficeCore(state, nodeEffects(root, ok), setupAnswers);
  return { api, cleanup: async () => { await api.flush(); await rm(root, { recursive: true, force: true }); } };
});
