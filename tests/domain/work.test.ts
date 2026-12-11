import { expect, test } from 'vitest';
import { readWorkLine, workArgv, workKind, workPrompt, workResult } from '../../src/domain/work';

const codex = { name: 'Codex', argv: ['codex', 'exec'], models: ['프로그램 기본값'], signal: 'json' as const, limitTools: false };
const gemini = { name: 'Gemini', argv: ['gemini'], models: ['프로그램 기본값'], signal: 'json' as const, limitTools: false };
const other = { name: 'My', argv: ['/usr/local/bin/myai', '--once'], models: ['x'], signal: 'text' as const, limitTools: false };

test('런타임 종류', () => {
  expect(workKind(codex)).toBe('codex');
  expect(workKind({ ...gemini, argv: ['/opt/bin/gemini'] })).toBe('gemini');
  expect(workKind(other)).toBe('other');
});

test('실행 명령', () => {
  expect(workArgv(codex, '프로그램 기본값', 'P', '/r')).toEqual(['codex', 'exec', '--json', '--skip-git-repo-check', '-s', 'workspace-write', '-C', '/r', 'P']);
  expect(workArgv(codex, 'gpt-x', 'P', '/r')).toEqual(['codex', 'exec', '--json', '--skip-git-repo-check', '-s', 'workspace-write', '-C', '/r', '-m', 'gpt-x', 'P']);
  expect(workArgv(gemini, 'g-1', 'P', '/r')).toEqual(['gemini', '-o', 'stream-json', '--approval-mode', 'auto_edit', '--skip-trust', '-m', 'g-1', '-p', 'P']);
  expect(workArgv(other, 'x', 'P', '/r')).toEqual(['/usr/local/bin/myai', '--once', 'P']);
});

test('프롬프트', () => {
  expect(workPrompt('당신은 워커 1입니다.\n', '고쳐 줘')).toBe('당신은 워커 1입니다.\n\n할 일:\n고쳐 줘');
  expect(workPrompt(null, '고쳐 줘')).toBe('고쳐 줘');
});

test('codex 줄 번역', () => {
  expect(readWorkLine('codex', JSON.stringify({ type: 'item.started', item: { type: 'command_execution', command: 'bash -lc "npm test --silent && echo done"' } }), '10:00'))
    .toEqual({ line: '10:00 명령 실행: bash -lc "npm test --silent && echo done"', status: '명령 실행 중', activity: 'code' });
  expect(readWorkLine('codex', JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: '다 했어요' } }), '10:00'))
    .toEqual({ status: '생각 중', activity: 'think', answer: '다 했어요' });
  expect(readWorkLine('codex', JSON.stringify({ type: 'turn.completed', usage: {} }), '10:00')).toBeNull();
  expect(readWorkLine('codex', 'not json', '10:00')).toBeNull();
  expect(readWorkLine('codex', '[1,2]', '10:00')).toBeNull();
});

test('codex 명령 요약은 60자', () => {
  const r = readWorkLine('codex', JSON.stringify({ type: 'item.started', item: { type: 'command_execution', command: 'x'.repeat(200) } }), '10:00');
  expect(r!.line!.length).toBeLessThanOrEqual('10:00 명령 실행: '.length + 60);
});

test('gemini 줄 번역', () => {
  expect(readWorkLine('gemini', JSON.stringify({ type: 'tool_use', tool_name: 'write_file', parameters: { file_path: '/r/src/a.ts', content: '비밀' } }), '10:00'))
    .toEqual({ line: '10:00 write_file a.ts', status: 'write_file a.ts', activity: 'code' });
  expect(readWorkLine('gemini', JSON.stringify({ type: 'tool_use', tool_name: 'read_file', parameters: { file_path: '/r/b.md' } }), '10:00'))
    .toEqual({ line: '10:00 read_file b.md', status: 'read_file b.md', activity: 'read' });
  expect(readWorkLine('gemini', JSON.stringify({ type: 'message', role: 'assistant', content: '완', delta: true }), '10:00')).toEqual({ answer: '완' });
  expect(readWorkLine('gemini', JSON.stringify({ type: 'message', role: 'user', content: '프롬프트' }), '10:00')).toBeNull();
  expect(readWorkLine('gemini', JSON.stringify({ type: 'result', status: 'error', error: { type: 'x', message: 'quota' } }), '10:00')).toEqual({ error: 'quota' });
});

test('그 밖의 프로그램은 줄을 그대로 콘솔에, 답에도 쌓는다', () => {
  expect(readWorkLine('other', '진행 50%', '10:00')).toEqual({ line: '10:00 진행 50%', answer: '진행 50%\n' });
  expect(readWorkLine('other', '   ', '10:00')).toBeNull();
});

test('결과 문장', () => {
  expect(workResult('워커 1', { ok: true, answer: '줄1\n줄2\t끝' })).toBe('워커 1의 결과: 줄1 줄2 끝');
  expect(workResult('워커 1', { ok: false, reason: '종료 코드 2' })).toBe('워커 1의 일이 실패했어요: 종료 코드 2');
  expect(workResult('워커 1', { stopped: true })).toBe('워커 1의 일을 멈췄어요');
  expect(workResult('워커 1', { ok: true, answer: 'a'.repeat(9000) }).length).toBe(4000);
});
