import type { Effects } from '../../app/effects';
import { initialState, OfficeCore } from '../../app/OfficeCore';
import type { TeamSize } from '../../domain/team';
import { step } from './simulation';

type Opts = { teamSize?: TeamSize; usageUnknown?: boolean; failSend?: boolean; setupDone?: boolean; rng?: () => number };

const mockEffects = (ran: string[][]): Effects => ({
  run: async argv => { ran.push(argv); },
  detectBins: async tool => [tool.name],
  setDeny: async () => {}, setStatusLine: async () => {}, writeAgent: async () => {}, removeAgent: async () => {},
  save: async () => {}, deliver: async () => {}, trustRuntime: async () => {}, localIgnored: async () => true,
});

export class MockOfficeApi extends OfficeCore {
  /** 승인되어 "실행됐다고 치는" 명령 기록(프로토타입은 실행하지 않는다) */
  readonly ran: string[][];
  private sim = { nextWorker: 0, nextRequest: 0 };
  private opts: Opts;

  constructor(opts: Opts = {}) {
    const ran: string[][] = [];
    super(initialState(opts), mockEffects(ran));
    this.ran = ran;
    this.opts = opts;
  }

  /** 시작 설정이 끝난 뒤에만 한 걸음 진행한다 */
  tick(minutes: number) {
    if (this.state.setupStep !== null || this.state.teamSize === null) return;
    const rng = this.opts.rng ?? Math.random;
    const r = step(this.state, { rng, minutes, ...this.sim, mcp: this.connectedMcp(), limitTools: !!this.state.runtimes.find(r => r.name === 'Claude Code')?.limitTools });
    this.sim = { nextWorker: r.nextWorker, nextRequest: r.nextRequest };
    this.set(r.patch);
    for (const [key, line] of r.lines) this.append(key, line);
  }
  start() {
    const id = setInterval(() => this.tick(1), 2000);
    return () => clearInterval(id);
  }

  async sendToCoordinator(text: string) {
    if (this.opts.failSend) throw new Error('코디네이터에게 전하지 못했어요');
    await super.sendToCoordinator(text);
    setTimeout(() => this.note('대화', '코디네이터: 확인했어요. 바로 살펴볼게요.'), 1000);
  }
}
