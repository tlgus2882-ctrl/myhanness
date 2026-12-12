import type { OfficeState } from '../app/OfficeApi';
import { initialState } from '../app/OfficeCore';
import { ALLOWLIST } from '../domain/allowlist';
import { withDefaultRuntimes } from '../domain/runtimes';
import { setupDecision } from '../domain/setup';
import { legacyTeamSize, LOCAL_FILE, parseLocalFile, parseTeamFile, TEAM_FILE, type TeamFileV1 } from '../domain/teamFile';
import { mcpStatusOf, type ToolEntry } from '../domain/tools';
import { ProjectFiles } from './files';
import type { Runner } from './runner';

const MCP_TIMEOUT = 10_000; // 멈춘 상태 확인이 앱 열기를 오래 막지 않게

const mcpGet = (id: string, root: string, runner: Runner) =>
  runner.run(['claude', 'mcp', 'get', id], { cwd: root, timeoutMs: MCP_TIMEOUT }).catch(() => ({ code: -1, stdout: '', stderr: '' }));

/** 설치 여부와, MCP는 이때 읽은 출력(상태 확인에 다시 쓴다) */
const installedOn = async (tools: ToolEntry[], root: string, runner: Runner) => {
  const found = await Promise.all(tools.map(async t => {
    if (t.install.via === 'mcp') { const r = await mcpGet(t.id, root, runner); return { id: t.id, ok: r.code === 0, out: r.stdout }; }
    return { id: t.id, ok: (await runner.run(['which', t.bins?.[0] ?? t.install.argv.at(-1)!], { cwd: root })).code === 0, out: undefined };
  }));
  return found.filter(f => f.ok);
};

export async function loadState(root: string, runner: Runner): Promise<{ state: OfficeState; setupAnswers: TeamFileV1['setupAnswers'] }> {
  const files = new ProjectFiles(root);
  const [teamText, localText] = [await files.read(TEAM_FILE), await files.read(LOCAL_FILE)];
  const legacy = teamText === null ? null : legacyTeamSize(teamText); // 하네스 v1.2의 옛 파일: 그 규모로 설정이 끝난 새 팀
  const team = teamText === null || legacy ? null : parseTeamFile(teamText); // 깨졌으면 그대로 reject
  const local = localText === null ? null : parseLocalFile(localText);
  const base = initialState(team ? { setupDone: true } : legacy ? { setupDone: true, teamSize: legacy } : {});
  const tools = [...ALLOWLIST.map(t => structuredClone(t)), ...(team?.customTools ?? []).map(t => ({ ...t, custom: true as const }))];
  const detected = local?.installed ? null : await installedOn(tools, root, runner);
  const installed = local?.installed ?? detected!.map(f => f.id);
  const mcp = tools.filter(t => t.install.via === 'mcp' && installed.includes(t.id));
  const needsAuth = (await Promise.all(mcp.map(async t => {
    const out = detected ? detected.find(f => f.id === t.id)?.out : (await mcpGet(t.id, root, runner)).stdout; // 로컬 파일이 있을 때만 따로 묻는다
    return out && mcpStatusOf(out) === 'needsAuth' ? t.id : null;
  }))).filter((id): id is string => id !== null);
  const state: OfficeState = {
    ...base, tools, installed, needsAuth, disconnected: local?.disconnected ?? [], usage: { fiveHour: null, weekly: null, context: null },
    placements: team ? team.placements : base.placements.filter(p => installed.includes(p.toolId)),
  };
  if (team) {
    Object.assign(state, {
      teamSize: team.teamSize, rooms: team.rooms, runtimes: withDefaultRuntimes(team.runtimes), displayLevel: team.displayLevel, setupStep: team.setupStep,
      decisions: team.setupStep === null ? [] : [setupDecision(team.setupStep)], progress: team.setupStep === null ? 0 : null,
      staff: team.staff.map(e => ({ ...e, status: '대기 중', activity: null, at: e.home, working: false })),
    });
  }
  return { state, setupAnswers: team?.setupAnswers ?? {} };
}
