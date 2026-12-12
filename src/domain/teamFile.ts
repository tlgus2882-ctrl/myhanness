import type { OfficeState } from '../app/OfficeApi';
import type { Room } from './rooms';
import type { Runtime } from './runtimes';
import type { Employee, TeamSize } from './team';
import type { Placement, ToolEntry } from './tools';

export const TEAM_FILE = '.claude/harness-team.json';
export const LOCAL_FILE = '.claude/harness-office/local.json';

export interface TeamFileV1 {
  version: 1; teamSize: TeamSize | null; setupStep: number | null;
  setupAnswers: Record<string, { cardId?: string; text?: string }>;
  rooms: Room[]; staff: Employee[]; placements: Placement[]; runtimes: Runtime[]; customTools: ToolEntry[]; displayLevel: 1 | 2 | 3;
}
export interface LocalFileV1 { version: 1; installed: string[]; disconnected: string[] }

export function toFiles(state: OfficeState, setupAnswers: TeamFileV1['setupAnswers']): { team: TeamFileV1; local: LocalFileV1 } {
  const staff = state.staff.map(({ activity: _a, status: _s, at: _at, leaving: _l, working: _w, ...e }) => ({ ...e, at: e.home }) as Employee) // activity·status는 저장하지 않아 읽을 때 채운다;
  return {
    team: {
      version: 1, teamSize: state.teamSize, setupStep: state.setupStep, setupAnswers, rooms: state.rooms, staff,
      placements: state.placements, runtimes: state.runtimes, customTools: state.tools.filter(t => t.custom), displayLevel: state.displayLevel,
    },
    local: { version: 1, installed: state.installed, disconnected: state.disconnected },
  };
}

const bad = (file: string, key: string): never => { throw new Error(`${file}의 모양이 맞지 않아요: ${key}`); };
function read(file: string, text: string, shape: Record<string, (v: unknown) => boolean>): Record<string, unknown> {
  let v: unknown;
  try { v = JSON.parse(text); } catch { return bad(file, 'JSON'); }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return bad(file, 'JSON');
  const o = v as Record<string, unknown>;
  if (o.version !== 1) bad(file, 'version');
  for (const [k, ok] of Object.entries(shape)) if (!ok(o[k])) bad(file, k);
  return o;
}
const arr = (v: unknown) => Array.isArray(v);
const strs = (v: unknown) => arr(v) && (v as unknown[]).every(x => typeof x === 'string');
const obj = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);

export function parseTeamFile(text: string): TeamFileV1 {
  return read(TEAM_FILE, text, {
    teamSize: v => v === null || v === 'small' || v === 'large',
    setupStep: v => v === null || typeof v === 'number',
    setupAnswers: obj, rooms: arr, staff: arr, placements: arr, runtimes: arr,
    customTools: v => arr(v) && (v as unknown[]).every(t => obj(t) && typeof (t as any).id === 'string' && obj((t as any).install) && strs((t as any).install.argv)),
    displayLevel: v => v === 1 || v === 2 || v === 3,
  }) as unknown as TeamFileV1;
}

/** 하네스 v1.2가 만든 옛 팀 파일 `{ "teamSize": … }`이면 그 규모를, 아니면 null을 준다. */
export function legacyTeamSize(text: string): TeamSize | null {
  try {
    const o = JSON.parse(text);
    return o && typeof o === 'object' && !('version' in o) && (o.teamSize === 'small' || o.teamSize === 'large') ? o.teamSize : null;
  } catch { return null; }
}

export function parseLocalFile(text: string): LocalFileV1 {
  return read(LOCAL_FILE, text, { installed: strs, disconnected: strs }) as unknown as LocalFileV1;
}
