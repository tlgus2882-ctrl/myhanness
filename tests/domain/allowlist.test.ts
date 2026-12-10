import { expect, test } from 'vitest';
import { ALLOWLIST } from '../../src/domain/allowlist';

const mcps = ALLOWLIST.filter(x => x.install.via === 'mcp');
const argvOf = (id: string) => ALLOWLIST.find(x => x.id === id)!.install.argv;

test('모든 항목의 argv는 비어 있지 않다', () => {
  for (const x of ALLOWLIST) expect(x.install.argv.length).toBeGreaterThan(0);
});
test('MCP 항목은 모두 --scope local', () => {
  for (const x of mcps) expect(x.install.argv[x.install.argv.indexOf('--scope') + 1], x.id).toBe('local');
});
test('notion argv 정확히 일치', () => {
  expect(argvOf('notion')).toEqual(['claude', 'mcp', 'add', '--transport', 'http', '--scope', 'local', 'notion', 'https://mcp.notion.com/mcp']);
});
test('context7과 serena는 버전 고정', () => {
  expect(argvOf('context7').join(' ')).toMatch(/@upstash\/context7-mcp@\d+\.\d+\.\d+/);
  expect(argvOf('serena').join(' ')).toMatch(/oraios\/serena@v\d+\.\d+\.\d+/);
  for (const id of ['context7', 'serena']) expect(argvOf(id).join(' ')).not.toContain('@latest');
});
