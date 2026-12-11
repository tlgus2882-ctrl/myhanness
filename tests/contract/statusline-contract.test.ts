// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { RemoteOfficeApi } from '../../src/adapters/remote/RemoteOfficeApi';
import type { OfficeApi } from '../../src/app/OfficeApi';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { STATUSLINE_PREVIEW } from '../../src/domain/statusLine';
import { toFiles } from '../../src/domain/teamFile';
import { startServer } from '../../src/server/http';
import { loadState } from '../../src/server/loadState';
import { nodeEffects } from '../../src/server/nodeEffects';
import type { Runner } from '../../src/server/runner';

const ok: Runner = { run: async () => ({ code: 0, stdout: '', stderr: '' }) };
const TOKEN = 'c'.repeat(64);
type Made = { api: OfficeApi; cleanup: () => Promise<void> };

async function projectCore() {
  const root = await mkdtemp(join(tmpdir(), 'office-statusline-'));
  const { team, local } = toFiles({ ...initialState({ setupDone: true }), installed: ['github'] }, {});
  await mkdir(join(root, '.claude/harness-office'), { recursive: true });
  await writeFile(join(root, '.claude/harness-team.json'), JSON.stringify(team));
  await writeFile(join(root, '.claude/harness-office/local.json'), JSON.stringify(local));
  const { state, setupAnswers } = await loadState(root, ok);
  return { root, core: new OfficeCore(state, nodeEffects(root, ok), setupAnswers) };
}

const makers: Record<string, () => Promise<Made>> = {
  mock: async () => ({ api: new MockOfficeApi({ setupDone: true }), cleanup: async () => {} }),
  'core+node': async () => {
    const { root, core } = await projectCore();
    return { api: core, cleanup: async () => { await core.flush(); await rm(root, { recursive: true, force: true }); } };
  },
  remote: async () => {
    const { root, core } = await projectCore();
    const s = await startServer({ api: core, webRoot: null, token: TOKEN });
    const api = new RemoteOfficeApi({ base: `http://127.0.0.1:${s.port}`, headers: { authorization: `Bearer ${TOKEN}` }, retryMs: 20 });
    return { api, cleanup: async () => { await s.close(); await core.flush(); await rm(root, { recursive: true, force: true }); } };
  },
};

describe.each(Object.keys(makers))('requestStatusLine (%s)', name => {
  it('걸기 승인을 받고 기록에 남는다', async () => {
    const { api, cleanup } = await makers[name]();
    try {
      const p = await api.requestStatusLine(true);
      expect(p.title).toBe('상태줄 걸기');
      expect(p.preview).toEqual(STATUSLINE_PREVIEW(true));
      await api.approve(p.approvalId);
      expect((await api.getState()).log.some(l => l.text.includes('상태줄 걸기'))).toBe(true);
    } finally { await cleanup(); }
  });
  it('끄기 제목', async () => {
    const { api, cleanup } = await makers[name]();
    try {
      const p = await api.requestStatusLine(false);
      expect(p.title).toBe('상태줄 끄기');
      expect(p.preview).toEqual(STATUSLINE_PREVIEW(false));
    } finally { await cleanup(); }
  });
});
