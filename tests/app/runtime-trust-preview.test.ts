import { expect, test } from 'vitest';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import type { Effects } from '../../src/app/effects';

const effects = { run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {}, save: async () => {}, deliver: async () => {}, localIgnored: async () => true } as Effects;
const coreWith = (name: string, argv: string[]) => new OfficeCore({ ...initialState({ setupDone: true }), runtimes: [{ name, argv, models: ['m'], signal: 'json' as const, limitTools: false }] }, effects);

test('codex 이름 프로그램은 실제 실행 모양을 둘째 줄로 보여 준다', async () => {
  const p = await coreWith('MyCodex', ['codex', 'exec']).requestTrustRuntime('MyCodex');
  expect(p.preview).toHaveLength(2);
  expect(p.preview[0]).toBe('codex exec');
  expect(p.preview[1]).toContain('--json');
  expect(p.preview[1]).toContain('<할 일 내용>');
});
test('일반 프로그램은 한 줄', async () => {
  expect((await coreWith('MyCli', ['mycli', '--run']).requestTrustRuntime('MyCli')).preview).toEqual(['mycli --run']);
});
