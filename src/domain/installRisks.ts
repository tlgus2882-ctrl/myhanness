import { checkInstall } from './guard';
import type { ToolEntry } from './tools';
import { pinnedVersion } from './pinnedVersion';

const CASK = '종류: 앱(brew cask) — 앱을 설치하고 설치 스크립트가 관리자 권한을 요청할 수 있어요';

/** 설치 명령(argv)이 컴퓨터에 하는 일 중 위험·종류 줄. 받는 직원 줄은 상태가 필요해서 OfficeCore가 붙인다. */
export function installRisks(argv: string[], via: 'cli' | 'mcp'): string[] {
  if (via === 'mcp') {
    const sep = argv.indexOf('--'), head = sep < 0 ? argv : argv.slice(0, sep);
    const t = head.findIndex(a => a === '-t' || a === '--transport');
    const transport = t < 0 ? undefined : head[t + 1];
    const out: string[] = [];
    const pos: string[] = []; // claude mcp add 뒤 위치 인자: 첫 번째는 이름, 나머지는 `--` 없이도 실행할 프로그램
    for (let i = 3; i < head.length; i++) { if (/^(-t|--transport|-s|--scope)$/.test(head[i])) i++; else if (!head[i].startsWith('-')) pos.push(head[i]); }
    const program = transport === 'http' || transport === 'sse' ? [] : [...pos.slice(1), ...(sep < 0 ? [] : argv.slice(sep + 1))];
    if (program.length) out.push(`⚠ Claude를 실행할 때마다 이 프로그램이 함께 떠요: ${program.join(' ')}`);
    if (transport === 'http' || transport === 'sse') {
      let host = '알 수 없음';
      try { host = new URL(argv.find(a => /^https?:\/\//.test(a)) ?? '').host || host; } catch { /* 못 읽으면 알 수 없음 */ }
      out.push(`외부 서버: ${host}`, '설치 뒤 로그인(인증)이 필요할 수 있어요');
    }
    return [...out, '바뀌는 것: ~/.claude.json의 이 프로젝트 항목에 MCP 서버를 더해요'];
  }
  const [mgr, , ...rest] = argv, pkg = rest.find(a => !a.startsWith('-')) ?? '';
  if (mgr === 'brew') {
    const parts = pkg.split('/');
    if (parts.length === 3) return [`⚠ 제3자 저장소(${parts[0]}/${parts[1]})를 자동으로 추가해요. 그 저장소의 설치 코드가 이 컴퓨터에서 실행돼요`, ...(rest.includes('--cask') ? [CASK] : [])]; // 비-cask tap은 커밋된 테스트가 tap 줄만 고정
    return [rest.includes('--cask') ? CASK : '종류: 명령줄 도구(brew)'];
  }
  if (mgr === 'pipx') return ['종류: 명령줄 도구(pipx)'];
  return ['⚠ 패키지의 설치 스크립트(postinstall 등)가 이 컴퓨터에서 실행될 수 있어요'];
}

/** 이름이 달라도 @upstash/context7-mcp 패키지를 쓰면 Context7 CVE 규칙을 적용한다. */
export function context7Check(argv: string[]): { ok: true } | { ok: false; reason: string } {
  const bad = argv.map(a => a.replace(/^--?[\w-]+=/, '').replace(/^npm:/, '')).filter(a => a !== 'context7-mcp' && a.includes('context7-mcp'))
    .map(p => checkInstall({ id: 'context7' } as ToolEntry, pinnedVersion([p]))).find(r => !r.ok);
  return bad ?? { ok: true };
}
