import { describe, expect, test } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { ALLOWLIST } from '../../src/domain/allowlist';
import { agentMarkdown, agentPath } from '../../src/domain/agentFile';
import { previewAddEmployee, previewAddRuntime, previewRemoveRooms } from '../../src/domain/previews';
import { editDeny, isBinName } from '../../src/domain/settingsLocal';
import { parseLocalFile, parseTeamFile, toFiles } from '../../src/domain/teamFile';
import type { Employee } from '../../src/domain/team';
import { denyRules, type ToolEntry } from '../../src/domain/tools';

const by = (id: string) => ALLOWLIST.find(t => t.id === id)!;
const custom = (id: string, pkg: string, bins?: string[]): ToolEntry =>
  ({ id, name: id, category: 'other', home: 'teamA', custom: true, pkg, bins, install: { via: 'cli', argv: ['brew', 'install', id] } });

describe('denyRules', () => {
  test('직접 추가 CLI는 bins로', () => {
    expect(denyRules(custom('ripgrep', 'ripgrep', ['rg']))).toEqual(['Bash(rg *)']);
    expect(denyRules(custom('claude-code', '@anthropic-ai/claude-code', ['claude']))).toEqual(['Bash(claude *)']);
  });
  test('bins가 비면 throw', () => {
    expect(() => denyRules(custom('x', 'x', []))).toThrow('실행 명령 이름을 몰라 연결을 끊을 수 없어요. 도구 창에서 이름을 적어 주세요');
    expect(() => denyRules(custom('x', 'x'))).toThrow('실행 명령 이름을 몰라');
  });
  test('목록 안 도구', () => {
    expect(denyRules(by('github'))).toEqual(['Bash(gh *)']);
    expect(denyRules(by('notion'))).toEqual(['mcp__notion']);
  });
  test('isBinName', () => {
    expect(isBinName('rg')).toBe(true);
    expect(isBinName('a b')).toBe(false);
    expect(isBinName('-x')).toBe(false);
  });
});

describe('editDeny', () => {
  test('파일이 없으면 만든다', () => {
    const t = editDeny(null, ['Bash(gh *)'], []);
    expect(JSON.parse(t)).toEqual({ permissions: { deny: ['Bash(gh *)'] } });
    expect(t).toBe(JSON.stringify({ permissions: { deny: ['Bash(gh *)'] } }, null, 2) + '\n');
  });
  test('다른 키를 남긴다', () => {
    const src = '{"model":"x","permissions":{"allow":["Read"],"deny":["Bash(rm *)"]}}';
    const added = editDeny(src, ['Bash(gh *)', 'Bash(gh *)'], []);
    expect(JSON.parse(added).permissions.deny).toEqual(['Bash(rm *)', 'Bash(gh *)']);
    const back = JSON.parse(editDeny(added, [], ['Bash(gh *)']));
    expect(back).toEqual({ model: 'x', permissions: { allow: ['Read'], deny: ['Bash(rm *)'] } });
  });
  test('깨진 JSON·배열은 거부', () => {
    expect(() => editDeny('{nope', ['a'], [])).toThrow('settings.local.json을 읽을 수 없어 고치지 않았어요');
    expect(() => editDeny('[]', ['a'], [])).toThrow('settings.local.json을 읽을 수 없어 고치지 않았어요');
  });
});

describe('팀 파일', async () => {
  const state = await new MockOfficeApi({ setupDone: true, teamSize: 'small' }).getState();
  test('왕복', () => {
    const noisy = { ...state, staff: state.staff.map(e => ({ ...e, at: 'ceo', activity: 'code' as const, status: '일하는 중', leaving: true })) };
    const { team, local } = toFiles(noisy, {});
    const back = parseTeamFile(JSON.stringify(team));
    expect(back.rooms).toEqual(state.rooms);
    expect(back.placements).toEqual(state.placements);
    expect(back.runtimes).toEqual(state.runtimes);
    expect(back.staff.map(e => e.id)).toEqual(state.staff.map(e => e.id));
    for (const e of back.staff) {
      expect(e.at).toBe(e.home);
      expect(e).not.toHaveProperty('activity');
      expect(e).not.toHaveProperty('leaving');
      expect(e).not.toHaveProperty('status');
    }
    expect(parseLocalFile(JSON.stringify(local))).toEqual({ version: 1, installed: state.installed, disconnected: state.disconnected });
  });
  test('version 2는 거부', () => {
    const { team } = toFiles(state, {});
    expect(() => parseTeamFile(JSON.stringify({ ...team, version: 2 }))).toThrow('.claude/harness-team.json의 모양이 맞지 않아요: version');
    expect(() => parseLocalFile('{"version":1}')).toThrow('.claude/harness-office/local.json의 모양이 맞지 않아요: installed');
  });
});

describe('에이전트 파일', () => {
  const e = { id: 'reviewer-security', role: 'reviewer', name: '보안 리뷰어', model: 'Sonnet', tool: 'Claude Code', status: '', home: 'review', at: 'review', activity: null, tools: ['notion'] } as unknown as Employee;
  test('limitTools', () => {
    const md = agentMarkdown(e, true);
    expect(md).toContain('name: reviewer-security');
    expect(md).toContain('model: sonnet');
    expect(md).toContain('tools: Read, Grep, Glob, Bash, mcp__notion');
    expect(agentMarkdown(e, false)).not.toContain('tools:');
    expect(agentPath(e)).toBe('.claude/agents/reviewer-security.md');
  });
});

describe('미리보기', () => {
  test('직원 추가', () => {
    const rooms = [{ id: 'teamA', name: 'A팀', kind: 'team' as const, row: 0 as const, w: 4, h: 3 }];
    const p = previewAddEmployee({ role: 'worker', name: '민수', model: 'Sonnet', room: 'teamA', id: 'worker-9' }, rooms);
    expect(p[0]).toBe('.claude/agents/worker-9.md');
    expect(p[2]).toBe('harness-team.json: 민수 → A팀');
  });
  test('프로그램 추가', () => {
    expect(previewAddRuntime({ name: 'X', argv: ['x', '-p'], models: [], signal: 'text', limitTools: false })).toEqual(['harness-team.json: runtimes += X', '실행: x -p']);
  });
  test('방 지우기', () => {
    const rooms = [
      { id: 'a', name: 'A', kind: 'team' as const, row: 0 as const, w: 4, h: 3 },
      { id: 'b', name: 'B', kind: 'team' as const, row: 0 as const, w: 4, h: 3 },
    ];
    const staff = [{ id: 'op', role: 'operator', name: '오', model: '', tool: '', status: '', home: 'a', at: 'a', activity: null, tools: [] }] as unknown as Employee[];
    expect(previewRemoveRooms(['a'], { op: 'b' }, rooms, staff)).toEqual(['지울 방: A', '오 → B']);
  });
});
