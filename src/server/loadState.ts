import type { Runtime } from '../domain/runtimes';
import type { OfficeState } from '../app/OfficeApi';
import { initialState } from '../app/OfficeCore';
import { ALLOWLIST } from '../domain/allowlist';
import { isBinName } from '../domain/settingsLocal';
import { validateRuntime, DEFAULT_RUNTIMES, withDefaultRuntimes } from '../domain/runtimes';
import { setupDecision } from '../domain/setup';
import { legacyTeamSize, LOCAL_FILE, parseLocalFile, parseTeamFile, TEAM_FILE, type TeamFileV1 } from '../domain/teamFile';
import { mcpStatusOf, parseInstall, type ToolEntry } from '../domain/tools';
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

const CATEGORIES = ['docs', 'chat', 'code', 'deploy', 'db', 'other'];

/** 팀 파일의 직접 추가 도구는 직접 추가할 때와 같은 검사를 거쳐 다시 만든다. 통과 못 하면 버린다 */
export function normalizeCustomTools(raw: ToolEntry[], rooms: { id: string }[]): ToolEntry[] {
  const out: ToolEntry[] = [];
  for (const t of raw) {
    const argv = t.install.argv, p = parseInstall(argv.join(' '));
    if (!p.ok || p.argv.length !== argv.length || p.argv.some((a, i) => a !== argv[i])) continue;
    if (ALLOWLIST.some(a => a.id === p.name) || out.some(o => o.id === p.name)) continue;
    const bins = Array.isArray(t.bins) && t.bins.every(b => typeof b === 'string' && isBinName(b)) ? t.bins : undefined;
    out.push({
      id: p.name, name: p.name, install: { via: p.type, argv: p.argv }, pkg: p.pkg, custom: true,
      category: CATEGORIES.includes(t.category) ? t.category : 'other',
      home: rooms.some(r => r.id === t.home) ? t.home : 'ceo', ...(bins?.length ? { bins } : {}),
    });
  }
  return out;
}

/** 팀 파일의 실행 프로그램: 검사를 통과 못 하거나 기본 프로그램 이름을 가로채면 버린다 */
const safeRuntimes = (rts: Runtime[]) => rts.filter(r => {
  const v = validateRuntime({ name: r.name, cmd: r.argv.join(' '), signal: r.signal, models: r.models.join(',') }, []);
  return !('error' in v) && !DEFAULT_RUNTIMES.some(d => d.name === v.name);
});

export async function loadState(root: string, runner: Runner): Promise<{ state: OfficeState; setupAnswers: TeamFileV1['setupAnswers']; authCheck: string[] }> {
  const files = new ProjectFiles(root);
  const [teamText, localText] = [await files.read(TEAM_FILE), await files.read(LOCAL_FILE)];
  const legacy = teamText === null ? null : legacyTeamSize(teamText); // 하네스 v1.2의 옛 파일: 그 규모로 설정이 끝난 새 팀
  const team = teamText === null || legacy ? null : parseTeamFile(teamText); // 깨졌으면 그대로 reject
  const local = localText === null ? null : parseLocalFile(localText);
  const base = initialState(team ? { setupDone: true } : legacy ? { setupDone: true, teamSize: legacy } : {});
  const tools = [...ALLOWLIST.map(t => structuredClone(t)), ...normalizeCustomTools(team?.customTools ?? [], team?.rooms ?? [])];
  const detected = local?.installed ? null : await installedOn(tools, root, runner);
  const installed = local?.installed ?? detected!.map(f => f.id);
  const mcp = tools.filter(t => t.install.via === 'mcp' && installed.includes(t.id));
  // 처음 열 때는 설치 확인에서 읽은 출력을 재사용하고, 로컬 파일이 있으면 서버가 뜬 뒤 따로 확인한다(authCheck)
  const needsAuth = detected ? mcp.filter(t => { const out = detected.find(f => f.id === t.id)?.out; return out && mcpStatusOf(out) === 'needsAuth'; }).map(t => t.id) : [];
  const state: OfficeState = {
    ...base, tools, installed, needsAuth, disconnected: local?.disconnected ?? [], usage: { fiveHour: null, weekly: null, context: null },
    placements: team ? team.placements : base.placements.filter(p => installed.includes(p.toolId)),
  };
  if (team) {
    Object.assign(state, {
      teamSize: team.teamSize, rooms: team.rooms, runtimes: withDefaultRuntimes(safeRuntimes(team.runtimes)), displayLevel: team.displayLevel, setupStep: team.setupStep,
      decisions: team.setupStep === null ? [] : [setupDecision(team.setupStep)], progress: team.setupStep === null ? 0 : null,
      staff: team.staff.map(e => ({ ...e, status: '대기 중', activity: null, at: e.home, working: false })),
    });
  }
  return { state, setupAnswers: team?.setupAnswers ?? {}, authCheck: detected ? [] : mcp.map(t => t.id) };
}
