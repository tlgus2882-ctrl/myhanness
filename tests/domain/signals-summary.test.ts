import { expect, test } from 'vitest';
import { summarize } from '../../src/domain/signals';

test('명령 앞의 NAME=값은 건너뛴다', () => {
  expect(summarize('Bash', { command: 'API_KEY=x FOO=y pnpm test' })).toBe('pnpm');
});
test('주소가 아니면 빈 글이다. 원문을 보이지 않는다', () => {
  expect(summarize('WebFetch', { url: 'not a url' })).toBe('');
  expect(summarize('WebFetch', { url: 'https://a.com/x?k=1' })).toBe('a.com');
});
