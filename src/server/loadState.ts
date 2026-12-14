import type { Runtime } from '../domain/runtimes';
import type { OfficeState } from '../app/OfficeApi';
import { initialState } from '../app/OfficeCore';
import { ALLOWLIST } from '../domain/allowlist';
import { isBinName } from '../domain/settingsLocal';
import { teamRuntimes, withDefaultRuntimes } from '../domain/runtimes';
import { legacySetupDecision, setupDecision } from '../domain/setup';
import { legacyTeamSize, LOCAL_FILE, parseLocalFile, parseTeamFile, TEAM_FILE, type TeamFileV1 } from '../domain/teamFile';
import { mcpStatusOf, parseInstall, type ToolEntry } from '../domain/tools';
import { parseUsageFile, USAGE_FILE } from '../domain/usage';
import { ProjectFiles } from './files';
import { readGeminiTrust, readTrusted } from './trustFile';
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

const usageOf = (text: string | null) => { const p = parseUsageFile(text ?? ''); return p ? { usage: p.usage, usageAt: p.at } : { usage: { fiveHour: null, weekly: null, context: null } }; };

const CATEGORIES = ['docs', 'chat', 'code', 'deploy', 'db', 'other'];

/** 팀 파일의 직접 추가 도구는 직접 추가할 때와 같은 검사를 거쳐 다시 만든다. 통과 못 하면 버린다 */
export function normalizeCustomTools(raw: ToolEntry[], rooms: { id: string }[]): { tools: ToolEntry[]; inert: Set<string> } {
  const out: ToolEntry[] = [], inert = new Set<string>();
  const dflt = (t: ToolEntry) => ({ category: CATEGORIES.includes(t.category) ? t.category : 'other' as const, home: rooms.some(r => r.id === t.home) ? t.home : 'ceo' as const });
  for (const t of raw) {
    const argv = t.install.argv, p = parseInstall(argv.join(' '));
    if (!p.ok || p.argv.length !== argv.length || p.argv.some((a, i) => a !== argv[i])) {
      // 검사를 못 통과한 항목은 설치할 수 없는 껍데기로만 남긴다(설치 요청에서 이유를 보여 준다)
      if (!/^[\w-]+$/.test(t.id) || ALLOWLIST.some(a => a.id === t.id) || out.some(o => o.id === t.id)) continue;
      out.push({ id: t.id, name: typeof t.name === 'string' ? t.name : t.id, install: { via: 'cli', argv }, custom: true, ...dflt(t) });
      inert.add(t.id);
      continue;
    }
    if (ALLOWLIST.some(a => a.id === p.name) || out.some(o => o.id === p.name)) continue;
    const bins = Array.isArray(t.bins) && t.bins.every(b => typeof b === 'string' && isBinName(b)) ? t.bins : undefined;
    out.push({
      id: p.name, name: p.name, install: { via: p.type, argv: p.argv }, pkg: p.pkg, custom: true,
      ...dflt(t), ...(bins?.length ? { bins } : {}),
    });
  }
  return { tools: out, inert };
}

export async function loadState(root: string, runner: Runner): Promise<{ state: OfficeState; setupAnswers: TeamFileV1['setupAnswers']; authCheck: string[] }> {
  const files = new ProjectFiles(root);
  const [teamText, localText] = [await files.read(TEAM_FILE), await files.read(LOCAL_FILE)];
  const legacy = teamText === null ? null : legacyTeamSize(teamText); // 하네스 v1.2의 옛 파일: 그 규모로 설정이 끝난 새 팀
  const team = teamText === null || legacy ? null : parseTeamFile(teamText); // 깨졌으면 그대로 reject
  const local = localText === null ? null : parseLocalFile(localText);
  const base = initialState(team ? { setupDone: true } : legacy ? { setupDone: true, teamSize: legacy } : {});
  const custom = normalizeCustomTools(team?.customTools ?? [], team?.rooms ?? []);
  const tools = [...ALLOWLIST.map(t => structuredClone(t)), ...custom.tools];
  const real = (id: string) => !custom.inert.has(id); // 검사를 못 통과한 항목은 설치된 것으로 치지 않는다
  const detected = local?.installed ? null : await installedOn(tools.filter(t => real(t.id)), root, runner);
  const installed = (local?.installed ?? detected!.map(f => f.id)).filter(real);
  const mcp = tools.filter(t => t.install.via === 'mcp' && installed.includes(t.id));
  // 처음 열 때는 설치 확인에서 읽은 출력을 재사용하고, 로컬 파일이 있으면 서버가 뜬 뒤 따로 확인한다(authCheck)
  const needsAuth = detected ? mcp.filter(t => { const out = detected.find(f => f.id === t.id)?.out; return out && mcpStatusOf(out) === 'needsAuth'; }).map(t => t.id) : [];
  const state: OfficeState = {
    ...base, trustedRuntimes: await readTrusted(root), trustedGemini: await readGeminiTrust(root), tools, installed, needsAuth, disconnected: (local?.disconnected ?? []).filter(real), ...usageOf(await files.read(USAGE_FILE)),
    placements: team ? team.placements.filter(p => real(p.toolId)) : base.placements.filter(p => installed.includes(p.toolId)),
  };
  if (team) {
    Object.assign(state, {
      teamSize: team.teamSize, rooms: team.rooms, runtimes: withDefaultRuntimes(teamRuntimes(team.runtimes)), displayLevel: team.displayLevel, setupStep: team.setupStep,
      decisions: team.setupStep === null ? [] : [setupDecision(team.setupStep)], progress: team.setupStep === null ? 0 : null,
      staff: team.staff.map(e => ({ ...e, status: '대기 중', activity: null, at: e.home, working: false })),
    });
  }
  if (legacy) state.decisions = [legacySetupDecision(legacy)];
  return { state, setupAnswers: team?.setupAnswers ?? {}, authCheck: detected ? [] : mcp.map(t => t.id) };
}
