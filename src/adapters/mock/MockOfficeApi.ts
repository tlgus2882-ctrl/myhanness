import type { OfficeApi, OfficeState } from '../../app/OfficeApi';
import { ALLOWLIST } from '../../domain/allowlist';
import { checkInstall } from '../../domain/guard';
import { answerDecision, createDecision, type Decision } from '../../domain/decision';
import { furnitureFor, roomsFor } from '../../domain/office';
import { assignRole, createTeam, type TeamSize } from '../../domain/team';

const TEAM_SIZE_ID = 'team-size';
const STAGES = ['ADR', '플랜', '프로토타입', 'MVP', '페르소나', '개선 루프'];

export class MockOfficeApi implements OfficeApi {
  private state: OfficeState;
  private listeners = new Set<(s: OfficeState) => void>();
  private approvals = new Map<string, { toolId: string; connect: boolean; argv: string[] }>();
  private seq = 0;
  /** 승인된 명령 기록(프로토타입은 실행하지 않는다) */
  readonly log: string[][] = [];

  constructor(opts: { teamSize?: TeamSize; extraDecision?: Partial<Decision> } = {}) {
    const decisions: Decision[] = [];
    if (!opts.teamSize) {
      decisions.push(createDecision({
        id: TEAM_SIZE_ID, question: '팀 규모를 골라 주세요', risky: false, source: 'app',
        cards: [
          { id: 'small', label: '작은 구성', detail: `직원 ${createTeam('small').employees.length}명`, recommended: true },
          { id: 'large', label: '큰 구성', detail: `직원 ${createTeam('large').employees.length}명, 오퍼레이터 포함` },
        ],
      }));
    }
    if (opts.extraDecision) {
      decisions.push(createDecision({
        id: 'extra', question: '추가 결재', risky: false, source: 'claude',
        cards: [{ id: 'yes', label: '승인' }, { id: 'no', label: '거절' }],
        ...opts.extraDecision,
      }));
    }
    const team = opts.teamSize ? createTeam(opts.teamSize) : null;
    this.state = {
      team, rooms: roomsFor(opts.teamSize ?? 'small'),
      furniture: ALLOWLIST.map(t => furnitureFor(t, false)),
      decisions, stage: STAGES[0], stages: STAGES, displayLevel: 1, availableLevels: [1],
    };
  }

  private set(patch: Partial<OfficeState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(fn => fn(this.state));
  }
  async getState() { return this.state; }
  subscribe(fn: (s: OfficeState) => void) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
  async answer(decisionId: string, cardId: string) {
    const d = this.state.decisions.find(x => x.id === decisionId);
    if (!d) throw new Error(`없는 결재: ${decisionId}`);
    const { decision, accepted } = answerDecision(d, cardId, 'app');
    const patch: Partial<OfficeState> = { decisions: this.state.decisions.map(x => (x === d ? decision : x)) };
    if (accepted && decisionId === TEAM_SIZE_ID) {
      patch.team = createTeam(cardId as TeamSize);
      patch.rooms = roomsFor(cardId as TeamSize);
    }
    this.set(patch);
    return { accepted };
  }
  async assignRole(employeeId: string, change: Parameters<OfficeApi['assignRole']>[1]) {
    if (!this.state.team) throw new Error('팀이 아직 없습니다');
    this.set({ team: assignRole(this.state.team, employeeId, change) });
  }
  private request(toolId: string, connect: boolean) {
    const tool = ALLOWLIST.find(t => t.id === toolId);
    if (!tool) return Promise.reject(new Error(`허용 목록에 없는 도구: ${toolId}`));
    // 프로토타입에는 버전 입력이 없어 context7은 여기서 거부된다
    const check = connect ? checkInstall(tool) : { ok: true as const };
    if (!check.ok) return Promise.reject(new Error(check.reason));
    const approvalId = `approval-${++this.seq}`;
    const argv = connect ? tool.install.argv
      : tool.install.via === 'mcp' ? ['claude', 'mcp', 'remove', '--scope', 'local', tool.id] : ['brew', 'uninstall', tool.id];
    this.approvals.set(approvalId, { toolId, connect, argv });
    return Promise.resolve({ approvalId, argv });
  }
  requestInstall(toolId: string) { return this.request(toolId, true); }
  requestRemove(toolId: string) { return this.request(toolId, false); }
  async approveInstall(approvalId: string) {
    const a = this.approvals.get(approvalId);
    if (!a) throw new Error(`모르는 승인: ${approvalId}`);
    this.approvals.delete(approvalId);
    const tool = ALLOWLIST.find(t => t.id === a.toolId)!;
    this.log.push(a.argv); // 기록만 한다
    this.set({ furniture: this.state.furniture.map(f => (f.toolId === a.toolId ? furnitureFor(tool, a.connect) : f)) });
  }
  async setDisplayLevel(level: 1 | 2 | 3) {
    if (!this.state.availableLevels.includes(level)) throw new Error(`쓸 수 없는 단계: ${level}`);
    this.set({ displayLevel: level });
  }
}
