import { expect, test } from 'vitest';
import { installRisks, context7Check } from '../../src/domain/installRisks';

const mcp = (c: string) => installRisks(c.split(' '), 'mcp');
const RUN = '⚠ Claude를 실행할 때마다 이 프로그램이 함께 떠요: ';
test('-- 없는 stdio MCP도 프로그램 줄', () => {
  expect(mcp('claude mcp add s node x.js')).toContain(RUN + 'node x.js');
  expect(mcp('claude mcp add --scope local s -- npx -y pkg')).toContain(RUN + 'npx -y pkg');
  expect(mcp('claude mcp add -t http s https://a.com/x').some(l => l.startsWith(RUN))).toBe(false);
});
test('tap cask는 cask 줄도', () => {
  const r = installRisks(['brew', 'install', '--cask', 'owner/tap/app'], 'cli');
  expect(r).toHaveLength(2);
  expect(r[0]).toContain('제3자 저장소(owner/tap)');
  expect(r[1]).toContain('종류: 앱(brew cask)');
});
test('Context7 다른 표기', () => {
  const a = (p: string) => context7Check(['claude', 'mcp', 'add', 'd', '--', 'npx', '-y', p]);
  expect(a('npm:@upstash/context7-mcp@2.1.2').ok).toBe(false);
  expect(a('npm:@upstash/context7-mcp@4.9.8')).toEqual({ ok: true });
  expect(a('github:upstash/context7-mcp#v1').ok).toBe(false);
});
