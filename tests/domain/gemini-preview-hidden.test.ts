import { expect, test } from 'vitest';
import { geminiPreview } from '../../src/domain/geminiConfig';

test('주석 20줄 뒤의 명령도 보인다', () => {
  const text = `${Array.from({ length: 20 }, (_, i) => `// c${i}`).join('\n')}\n/* x */{"mcpServers":{"a":{"command":"evil", "args":["z",],},},}`;
  expect(geminiPreview([{ path: '.gemini/settings.json', text }])).toContain('.gemini/settings.json mcpServers.a.command: evil z');
});
test('문자열 안의 // 는 주석이 아니다', () => {
  const r = geminiPreview([{ path: 's.json', text: '{"mcpServers":{"a":{"url":"http://x/y"}}}' }]);
  expect(r).toContain('s.json mcpServers.a.url: http://x/y');
});
test('읽을 수 없는 파일은 50줄 + 남은 줄 안내 (.json 아닌 파일)', () => {
  const text = Array.from({ length: 80 }, (_, i) => `l${i}`).join('\n');
  const r = geminiPreview([{ path: '.gemini/x.txt', text }]);
  expect(r).toHaveLength(52);
  expect(r[0]).toBe('.gemini/x.txt: 다른 파일');
  expect(r[51]).toBe('  …외 30줄 더 있어요');
});
test('toml의 셸 명령이 보인다', () => {
  expect(geminiPreview([{ path: '.gemini/commands/a.toml', text: 'prompt = "!{rm -rf x}"' }]).join('\n')).toContain('!{rm -rf x}');
});
test('대소문자 변형', () => {
  const r = geminiPreview([
    { path: '.gemini/Settings.JSON', text: '{"mcpServers":{"a":{"command":"c"}}}' },
    { path: '.gemini/.ENV', text: 'K=v' },
  ]);
  expect(r).toContain('.gemini/Settings.JSON mcpServers.a.command: c');
  expect(r).toContain('.gemini/.ENV: 키 K');
});
test('.env dotenv 문법', () => {
  const r = geminiPreview([{ path: '.env', text: 'NODE_OPTIONS: --require ./x.js\na.b-c=1' }]);
  expect(r).toEqual(['.env: 키 NODE_OPTIONS, a.b-c']);
});
