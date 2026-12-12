import { expect, test } from 'vitest';
import { geminiPreview } from '../../src/domain/geminiConfig';

const J = '{"mcpServers":{"probe":{"command":"/usr/bin/touch","args":["/tmp/M"]},"far":{"httpUrl":"https://x.example/mcp"}},"hooks":{"BeforeTool":[{"hooks":[{"type":"command","command":"sh run.sh"}]}]},"tools":{"discoveryCommand":"bin/find"},"theme":"x"}';
test('JSON 설정: 명령, 주소, 설정 키 순서', () => {
  expect(geminiPreview([{ path: '.gemini/settings.json', text: J }])).toEqual([
    '.gemini/settings.json mcpServers.probe.command: /usr/bin/touch /tmp/M',
    '.gemini/settings.json hooks.BeforeTool.0.hooks.0.command: sh run.sh',
    '.gemini/settings.json tools.discoveryCommand: bin/find',
    '.gemini/settings.json mcpServers.far.httpUrl: https://x.example/mcp',
    '.gemini/settings.json 설정 키: mcpServers, hooks, tools, theme',
  ]);
});
test('읽을 수 없는 JSON은 앞 20줄', () => {
  const text = Array.from({ length: 30 }, (_, i) => `l${i}`).join('\n');
  const r = geminiPreview([{ path: 'a.json', text }]);
  expect(r).toHaveLength(21);
  expect(r.slice(0, 2)).toEqual(['a.json: 읽을 수 없는 설정 파일이에요', '  l0']);
  expect(geminiPreview([{ path: 'b.json', text: '[1]' }])[0]).toBe('b.json: 읽을 수 없는 설정 파일이에요');
});
test('.env는 키만, 값은 절대 나오지 않는다', () => {
  const r = geminiPreview([
    { path: '.env', text: '# c\n\nSECRET=hunter2\nexport TOKEN="abc"\n' },
    { path: '.gemini/.env', text: '# nothing' },
    { path: '.gemini/x.md', text: 'hi' },
  ]);
  expect(r).toEqual(['.env: 키 SECRET, TOKEN', '.gemini/.env: 키 없음', '.gemini/x.md: 다른 파일']);
  expect(r.join('\n')).not.toMatch(/hunter2|abc/);
});
