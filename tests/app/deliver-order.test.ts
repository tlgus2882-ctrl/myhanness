import { expect, it } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';

const fx = (deliver: Effects['deliver']): Effects => ({ run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {}, save: async () => {}, deliver, localIgnored: async () => true });
const chat = (c: OfficeCore) => c.getState().then(s => s.log.filter(e => e.kind === '대화'));

it('deliver 안에서 전달됨 신호가 와도 전달됨으로 끝난다', async () => {
  let core!: OfficeCore;
  core = new OfficeCore(initialState({ setupDone: true }), fx(async () => { core.signal({ kind: 'delivered', count: 1 }); }));
  await core.sendToCoordinator('안녕');
  expect((await chat(core))[0].waiting).toBe(false);
});

it('deliver가 실패하면 기록을 남기지 않고 다시 던진다', async () => {
  const core = new OfficeCore(initialState({ setupDone: true }), fx(async () => { throw new Error('x'); }));
  await expect(core.sendToCoordinator('안녕')).rejects.toThrow('x');
  expect(await chat(core)).toHaveLength(0);
});
