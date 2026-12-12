import { expect, test } from 'vitest';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import type { Effects } from '../../src/app/effects';
import { DEFAULT_RUNTIMES, teamRuntimes, validateRuntime } from '../../src/domain/runtimes';
import { runsProjectContent } from '../../src/domain/work';

const mk = (name: string) => ({ name, cmd: 'x -y', signal: 'json' as const, models: '' });
test('기본 이름 흉내는 추가 단계에서 막는다', () => {
  for (const n of ['codex', ' Gemini ', 'CLAUDE CODE']) expect(validateRuntime(mk(n), [])).toEqual({ error: '기본 프로그램과 겹치는 이름이에요' });
  expect(validateRuntime(mk('Codex'), DEFAULT_RUNTIMES)).toEqual({ error: '이미 있는 이름이에요' });
  expect(validateRuntime(mk('Gemini CLI'), [])).toHaveProperty('argv');
});
test('팀 파일의 같은 이름은 뒤의 것을 버린다', () => {
  const r = (argv: string[]) => ({ name: 'A', argv, models: ['m'], signal: 'json' });
  expect(teamRuntimes([r(['a']), r(['b'])]).map(x => x.argv)).toEqual([['a']]);
});
test('runsProjectContent', () => {
  const t: [string[], boolean][] = [
    [['mycli', '--run', 'x'], false], [['./run.sh', 'x'], true], [['tool', '../x'], true], [['bin/tool', 'x'], true], [['/usr/bin/tool', 'x'], false],
    [['bash', '-c', 'x'], true], [['/bin/sh', '-c', 'x'], true], [['node', '--eval', 'x'], true], [['python3', '-e', 'x'], true],
    [['bash', 'x'], false], [['mycli', '-c', 'x'], false], [['-c'], false],
  ];
  for (const [a, want] of t) expect(runsProjectContent(a), a.join(' ')).toBe(want);
});
const effects = { run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {}, save: async () => {}, deliver: async () => {}, localIgnored: async () => true } as Effects;
const coreWith = (argv: string[]) => new OfficeCore({ ...initialState({ setupDone: true }), runtimes: [{ name: 'My', argv, models: ['m'], signal: 'json' as const, limitTools: false }] }, effects);
const BASE = '팀 파일에 적힌 프로그램이에요. 승인하면 직원에게 일을 맡길 때 이 명령이 실행돼요. 명령을 꼭 확인하세요';
test('승인 창 경고: 프로젝트 내용을 실행할 수 있으면 덧붙인다', async () => {
  expect((await coreWith(['bash', '-c']).requestTrustRuntime('My')).warn).toBe(`${BASE} 이 명령은 프로젝트 안의 파일이나 맡기는 내용을 코드로 실행할 수 있어요. 파일이 바뀌어도 다시 묻지 않아요`);
  expect((await coreWith(['mycli']).requestTrustRuntime('My')).warn).toBe(BASE);
});
