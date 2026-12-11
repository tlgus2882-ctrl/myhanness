import { expect, test } from 'vitest';
import { workArgv } from '../../src/domain/work';

test.each([['codex'], ['gemini'], ['other']])('%s: -로 시작하는 프롬프트는 앞에 공백', bin => {
  const a = workArgv({ name: 'x', argv: [bin] } as any, '프로그램 기본값', '--help', '/r');
  expect(a.at(-1)).toBe(' --help');
});
