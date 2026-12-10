import { expect, test } from 'vitest';
import { parseInstall } from '../../src/domain/tools';

test.each([
  'claude mcp add n https://x -s user', 'claude mcp add n https://x --scope user', 'claude mcp add n -e K=v https://x',
])('%s 는 거부', cmd => expect(parseInstall(cmd).ok).toBe(false));
test('-- 뒤 서버 명령의 옵션은 그대로 둔다', () => {
  expect(parseInstall('claude mcp add n -- npx -y -s user foo').ok).toBe(true);
  expect(parseInstall('claude mcp add n https://x -s local')).toMatchObject({ ok: true, name: 'n' });
});
