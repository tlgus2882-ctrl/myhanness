// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RemoteOfficeApi } from '../../src/adapters/remote/RemoteOfficeApi';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { toFiles } from '../../src/domain/teamFile';
import { startServer } from '../../src/server/http';
import { loadState } from '../../src/server/loadState';
import { nodeEffects } from '../../src/server/nodeEffects';
import type { Runner } from '../../src/server/runner';
import { officeContract } from './contract';

const ok: Runner = { run: async () => ({ code: 0, stdout: '', stderr: '' }) };
const TOKEN = 'b'.repeat(64);

officeContract('remote', async () => {
  const root = await mkdtemp(join(tmpdir(), 'office-remote-'));
  const { team, local } = toFiles({ ...initialState({ setupDone: true }), installed: ['github'] }, {});
  await mkdir(join(root, '.claude/harness-office'), { recursive: true });
  await writeFile(join(root, '.claude/harness-team.json'), JSON.stringify(team));
  await writeFile(join(root, '.claude/harness-office/local.json'), JSON.stringify(local));
  const { state, setupAnswers } = await loadState(root, ok);
  const core = new OfficeCore(state, nodeEffects(root, ok), setupAnswers);
  const s = await startServer({ api: core, webRoot: null, token: TOKEN });
  const api = new RemoteOfficeApi({ base: `http://127.0.0.1:${s.port}`, headers: { authorization: `Bearer ${TOKEN}` }, retryMs: 20 });
  return { api, cleanup: async () => { await s.close(); await core.flush(); await rm(root, { recursive: true, force: true }); } };
});
