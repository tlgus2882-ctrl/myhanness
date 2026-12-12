import type { OfficeState } from '../app/OfficeApi';
import { initialState } from '../app/OfficeCore';
import { ALLOWLIST } from '../domain/allowlist';
import { withDefaultRuntimes } from '../domain/runtimes';
import { setupDecision } from '../domain/setup';
import { legacyTeamSize, LOCAL_FILE, parseLocalFile, parseTeamFile, TEAM_FILE, type TeamFileV1 } from '../domain/teamFile';
import { mcpStatusOf, type ToolEntry } from '../domain/tools';
import { ProjectFiles } from './files';
import type { Runner } from './runner';

const installedOn = async (tools: ToolEntry[], root: string, runner: Runner) => {
  const found = await Promise.all(tools.map(async t => {
    const argv = t.install.via === 'mcp' ? ['claude', 'mcp', 'get', t.id] : ['which', t.bins?.[0] ?? t.install.argv.at(-1)!];
    return (await runner.run(argv, { cwd: root })).code === 0 ? t.id : null;
  }));
  return found.filter((id): id is string => id !== null);
};

export async function loadState(root: string, runner: Runner): Promise<{ state: OfficeState; setupAnswers: TeamFileV1['setupAnswers'] }> {
  const files = new ProjectFiles(root);
  const [teamText, localText] = [await files.read(TEAM_FILE), await files.read(LOCAL_FILE)];
  const legacy = teamText === null ? null : legacyTeamSize(teamText); // 하네스 v1.2의 옛 파일: 그 규모로 설정이 끝난 새 팀
  const team = teamText === null || legacy ? null : parseTeamFile(teamText); // 깨졌으면 그대로 reject
  const local = localText === null ? null : parseLocalFile(localText);
  const base = initialState(team ? { setupDone: true } : legacy ? { setupDone: true, teamSize: legacy } : {});
  const tools = [...ALLOWLIST.map(t => structuredClone(t)), ...(team?.customTools ?? []).map(t => ({ ...t, custom: true as const }))];
  const installed = local?.installed ?? await installedOn(tools, root, runner);
  const mcp = tools.filter(t => t.install.via === 'mcp' && installed.includes(t.id));
  const needsAuth = (await Promise.all(mcp.map(async t => {
    const r = await runner.run(['claude', 'mcp', 'get', t.id], { cwd: root }).catch(() => null);
    return r?.code === 0 && mcpStatusOf(r.stdout) === 'needsAuth' ? t.id : null;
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
