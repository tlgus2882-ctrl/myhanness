import { expect, test } from 'vitest';
import { context7Check, installRisks } from '../../src/domain/installRisks';

const r = (c: string, v: 'cli' | 'mcp' = 'cli') => installRisks(c.split(' '), v);
test('brew tap·cask·일반', () => {
  expect(r('brew install owner/tap/pkg')).toEqual(['⚠ 제3자 저장소(owner/tap)를 자동으로 추가해요. 그 저장소의 설치 코드가 이 컴퓨터에서 실행돼요']);
  expect(r('brew install --cask foo')).toEqual(['종류: 앱(brew cask) — 앱을 설치하고 설치 스크립트가 관리자 권한을 요청할 수 있어요']);
  expect(r('brew install foo')).toEqual(['종류: 명령줄 도구(brew)']);
  expect(r('brew install a/b')).toEqual(['종류: 명령줄 도구(brew)']);
});
test('npm·pnpm·pipx', () => {
  for (const c of ['npm i -g x', 'pnpm add -g x']) expect(r(c)).toEqual(['⚠ 패키지의 설치 스크립트(postinstall 등)가 이 컴퓨터에서 실행될 수 있어요']);
  expect(r('pipx install x')).toEqual(['종류: 명령줄 도구(pipx)']);
});
test('MCP stdio·http·URL 없음', () => {
  expect(r('claude mcp add s -- bash -c x', 'mcp')).toEqual(['⚠ Claude를 실행할 때마다 이 프로그램이 함께 떠요: bash -c x', '바뀌는 것: ~/.claude.json의 이 프로젝트 항목에 MCP 서버를 더해요']);
  expect(r('claude mcp add --transport http s https://ex.com/mcp', 'mcp')).toEqual(['외부 서버: ex.com', '설치 뒤 로그인(인증)이 필요할 수 있어요', '바뀌는 것: ~/.claude.json의 이 프로젝트 항목에 MCP 서버를 더해요']);
  expect(r('claude mcp add -t sse s', 'mcp')[0]).toBe('외부 서버: 알 수 없음');
  expect(r('claude mcp add -t sse s https://', 'mcp')[0]).toBe('외부 서버: 알 수 없음');
});
const c7 = (v: string) => ['claude', 'mcp', 'add', 'd', '--', 'npx', '-y', `@upstash/context7-mcp${v}`];
test('context7Check', () => {
  const bad = context7Check(c7('@2.1.2'));
  expect(bad.ok).toBe(false);
  expect(!bad.ok && bad.reason).toContain('CVE-2026-75130');
  expect(context7Check(c7('@4.9.8'))).toEqual({ ok: true });
  expect(context7Check(c7('')).ok).toBe(false);
  expect(context7Check(c7('@latest')).ok).toBe(false);
  expect(context7Check(['claude', 'mcp', 'add', 'x', '--', 'npx', 'foo'])).toEqual({ ok: true });
});
