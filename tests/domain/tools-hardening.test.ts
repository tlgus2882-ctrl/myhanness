import { expect, test } from 'vitest';
import { parseInstall, uninstallArgv } from '../../src/domain/tools';

test.each([
  'npm i -g foo --registry=https://evil', 'npm i -g foo --prefix=/x', 'pipx install ruff --pip-args=--index-url=x',
  'claude mcp add -s user linear https://mcp.linear.app', 'claude mcp add -s project linear https://x',
  'npm i -g git+https://github.com/a/b', 'npm i -g ./x', 'npm i -g https://x.com/a.tgz',
  'brew install foo)', 'brew install x & y', 'brew install x`id`', 'brew install $HOME', 'brew install x<y', 'brew install x>y',
  'brew install x\rrm', 'claude mcp add li)nk https://x',
])('%j 는 거부', cmd => expect(parseInstall(cmd).ok).toBe(false));

test('brew 버전 붙은 formula 는 @ 를 지키고 삭제도 같다', () => {
  const r = parseInstall('brew install python@3.12');
  expect(r).toMatchObject({ ok: true, pkg: 'python@3.12' });
  expect(uninstallArgv({ id: 'p', name: 'python', category: 'other', home: 'ceo', custom: true,
    install: { via: 'cli', argv: ['brew', 'install', 'python@3.12'] }, pkg: 'python@3.12' })).toEqual(['brew', 'uninstall', 'python@3.12']);
});
test('허용된 옵션은 통과', () => {
  expect(parseInstall('brew install --cask foo').ok).toBe(true);
  expect(parseInstall('claude mcp add --transport sse --scope local n https://x').ok).toBe(true);
});
