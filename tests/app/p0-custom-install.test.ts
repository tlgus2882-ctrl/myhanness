import { expect, test } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';

const fx: Effects = {
  run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {},
  save: async () => {}, deliver: async () => {}, localIgnored: async () => true,
};
// 팀 파일에서 읽은 것처럼 custom 도구를 상태에 직접 넣는다
const withCustom = (argv: string[]) => {
  const s = initialState({ setupDone: true });
  s.tools.push({ id: 'foo', name: 'foo', category: 'other', install: { via: 'cli', argv }, custom: true, pkg: 'foo', home: 'teamA', bins: [] });
  return new OfficeCore(s, fx);
};
const REJECT = '팀 파일에 적힌 명령이 검사를 통과하지 못했어요';

test.each([['허용 밖 프로그램', ['touch', 'x']], ['셸 기호', ['npm', 'i', '-g', 'a;b']]])('%s는 설치 결재가 만들어지지 않는다', async (_n, argv) => {
  await expect(withCustom(argv).requestInstall('foo')).rejects.toThrow(REJECT);
});

test('parseInstall이 argv를 바꾸면 거절한다', async () => {
  await expect(withCustom(['npm', 'install', '-g', 'cowsay@1', '--', 'x']).requestInstall('foo')).rejects.toThrow(REJECT);
});

test('통과한 직접 추가 도구는 경고와 confirm이 붙는다', async () => {
  const p = await withCustom(['npm', 'i', '-g', 'cowsay']).requestInstall('foo');
  expect(p.warn).toBe('허용 목록에 없는 도구예요(팀 파일에 적힌 명령). 명령을 꼭 확인하세요');
  expect(p.confirm).toBe(true);
});

test('허용 목록 도구에는 confirm이 없다', async () => {
  const p = await new OfficeCore(initialState({ setupDone: true }), fx).requestInstall('slack');
  expect(p.confirm).toBeUndefined();
});

test.each([[['npm', 'i', '-g', 'cowsay ']], [['npm', 'i -g', 'cowsay']]])('띄어쓰기가 낀 argv %j는 모양이 바뀌었다며 거절한다', async argv => {
  await expect(withCustom(argv).requestInstall('foo')).rejects.toThrow('명령 모양이 바뀌었어요');
});

test('custom 표시가 없어도 허용 목록 밖 도구는 다시 검사한다', async () => {
  const s = initialState({ setupDone: true });
  s.tools.push({ id: 'x', name: 'x', category: 'other', install: { via: 'cli', argv: ['touch', 'x'] }, home: 'ceo' });
  await expect(new OfficeCore(s, fx).requestInstall('x')).rejects.toThrow(REJECT);
  s.tools.at(-1)!.install.argv = ['npm', 'i', '-g', 'cowsay'];
  expect((await new OfficeCore(s, fx).requestInstall('x')).confirm).toBe(true);
});
