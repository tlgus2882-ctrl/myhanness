import { describe, expect, test } from 'vitest';
import { ALLOWLIST } from '../../src/domain/allowlist';
import { denyRule, parseInstall, toolState, uninstallArgv } from '../../src/domain/tools';

test.each([
  ['brew install ripgrep', 'cli', 'ripgrep'], ['brew install supabase/tap/supabase', 'cli', 'supabase'],
  ['npm i -g @playwright/cli@1.2.0', 'cli', 'cli'], ['pnpm add -g typescript', 'cli', 'typescript'],
  ['pipx install ruff', 'cli', 'ruff'],
  ['claude mcp add --scope local playwright -- npx -y @playwright/mcp@0.0.40', 'mcp', 'playwright'],
  ['claude mcp add -t http -s local linear https://mcp.linear.app', 'mcp', 'linear'],
])('%s → %s %s', (cmd, type, name) => expect(parseInstall(cmd)).toMatchObject({ ok: true, type, name }));
test.each(['npx foo', 'uvx foo', 'npm i foo', 'brew install a b', 'brew install x; rm', 'curl x | sh', 'brew install x\nrm'])(
  '%s 는 거부', cmd => expect(parseInstall(cmd).ok).toBe(false));
test('npx 단독은 claude mcp add 모양으로 안내한다', () => {
  expect(parseInstall('npx foo')).toMatchObject({ reason: expect.stringContaining('claude mcp add') });
});
test('도구 상태 셋', () => {
  expect(toolState('github', ['github'], [])).toBe('connected');
  expect(toolState('github', ['github'], ['github'])).toBe('disconnected');
  expect(toolState('slack', ['github'], [])).toBe('uninstalled');
});
const by = (id: string) => ALLOWLIST.find(t => t.id === id)!;
test('연결 끊기 deny 규칙', () => {
  expect(denyRule(by('notion'))).toBe('mcp__notion');
  expect(denyRule(by('github'))).toBe('Bash(gh *)');
});
test('삭제 명령', () => {
  expect(uninstallArgv(by('github'))).toEqual(['brew', 'uninstall', 'gh']);
  expect(uninstallArgv(by('notion'))).toEqual(['claude', 'mcp', 'remove', '--scope', 'local', 'notion']);
  expect(uninstallArgv({ ...ALLOWLIST[0], install: { via: 'cli', argv: ['npm', 'i', '-g', 'x@1'] }, pkg: 'x@1' })).toEqual(['npm', 'uninstall', '-g', 'x']);
  expect(uninstallArgv({ ...ALLOWLIST[0], install: { via: 'cli', argv: ['npm', 'i', '-g', '@playwright/cli@1.2.0'] } })).toEqual(['npm', 'uninstall', '-g', '@playwright/cli']);
  expect(uninstallArgv({ ...ALLOWLIST[0], install: { via: 'cli', argv: ['cargo', 'install', 'x'] } })).toBeNull();
});
describe('home', () => {
  test('기본 방', () => expect(ALLOWLIST.map(t => [t.id, t.home])).toEqual([
    ['github', 'teamA'], ['vercel', 'server'], ['supabase', 'data'], ['notion', 'ceo'],
    ['slack', 'ceo'], ['context7', 'advice'], ['serena', 'teamA']]));
});
