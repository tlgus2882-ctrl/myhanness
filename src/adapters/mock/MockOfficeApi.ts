import type { OfficeApi, OfficeState, Pending } from '../../app/OfficeApi';
import { ALLOWLIST } from '../../domain/allowlist';
import { answerDecision, answerText, type Decision } from '../../domain/decision';
import { assertWritable, checkInstall } from '../../domain/guard';
import { appendLog, type LogKind } from '../../domain/meters';
import { addRoom, DEFAULT_ROOMS, removeRooms, resizeRoom, workRooms, type RoomId } from '../../domain/rooms';
import { DEFAULT_RUNTIMES, validateRuntime } from '../../domain/runtimes';
import { step } from './simulation';
import { SETUP, setupDecision, teamSizeFromText } from '../../domain/setup';
import {
  assignRole, canMove, createStaff, removable, suggestRoom, type Employee, type TeamSize,
} from '../../domain/team';
import { denyRule, parseInstall, toolState, uninstallArgv, type ToolEntry } from '../../domain/tools';

const STAGES = ['ADR', '플랜', '프로토타입', 'MVP', '페르소나', '개선 루프'];
const BUF = 200;
type Opts = { teamSize?: TeamSize; usageUnknown?: boolean; failSend?: boolean; setupDone?: boolean; rng?: () => number };
type Approval = { kind: LogKind; apply: () => void };

export class MockOfficeApi implements OfficeApi {
  private state: OfficeState;
  private listeners = new Set<(s: OfficeState) => void>();
  private approvals = new Map<string, Approval>();
  private bufs = new Map<string, string[]>(); // 'c:<직원>' / 't:<도구>' → 줄
  private watchers = new Map<string, Set<(l: string[]) => void>>();
  private seq = 0;
  private sim = { nextWorker: 0, nextRequest: 0 };
  /** 승인되어 "실행됐다고 치는" 명령 기록(프로토타입은 실행하지 않는다) */
  readonly ran: string[][] = [];

  constructor(private opts: Opts = {}) {
    const done = !!opts.setupDone;
    const size = opts.teamSize ?? 'small';
    const installed = ['github', 'notion', 'vercel'];
    this.state = {
      teamSize: done ? size : null, rooms: structuredClone(DEFAULT_ROOMS),
      staff: [], tools: structuredClone(ALLOWLIST), installed, disconnected: [],
      placements: installed.map(id => ({ id: `place-${id}`, toolId: id, room: ALLOWLIST.find(t => t.id === id)!.home })),
      runtimes: structuredClone(DEFAULT_RUNTIMES), decisions: done ? [] : [setupDecision(0)], setupStep: done ? null : 0,
      stage: STAGES[0], stages: STAGES, progress: done ? 0 : null,
      usage: opts.usageUnknown ? { fiveHour: null, weekly: null, context: null } : { fiveHour: 38, weekly: 19, context: 22 },
      displayLevel: 2, availableLevels: [1, 2, 3], log: [],
    };
    const staff = createStaff(size);
    this.state.staff = this.withTools(done ? staff : staff.filter(e => e.role === 'coordinator'));
  }

  // ── 내부 도우미 ──
  private set(patch: Partial<OfficeState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(fn => fn(structuredClone(this.state)));
  }
  private note(kind: LogKind, text: string) {
    this.set({ log: appendLog(this.state.log, { at: new Date().toTimeString().slice(0, 5), kind, text }) });
  }
  private connectedMcp(s = this.state) {
    return s.tools.filter(t => t.install.via === 'mcp' && toolState(t.id, s.installed, s.disconnected) === 'connected').map(t => t.id);
  }
  private limits(e: Employee) { return !!this.state.runtimes.find(r => r.name === e.tool)?.limitTools; }
  private withTools(staff: Employee[]) {
    return staff.map(e => ({ ...e, tools: this.limits(e) ? this.connectedMcp() : [] }));
  }
  private edit(fn: (e: Employee) => Employee, ids?: string[]) {
    this.set({ staff: this.state.staff.map(e => (!ids || ids.includes(e.id) ? fn(e) : e)) });
  }
  private emp(id: string) {
    const e = this.state.staff.find(x => x.id === id);
    if (!e) throw new Error(`없는 직원: ${id}`);
    return e;
  }
  private tool(id: string) {
    const t = this.state.tools.find(x => x.id === id);
    if (!t) throw new Error(`없는 도구: ${id}`);
    return t;
  }
  private room(id: RoomId) {
    const r = this.state.rooms.find(x => x.id === id);
    if (!r) throw new Error(`없는 방: ${id}`);
    return r;
  }
  private pending(kind: LogKind, title: string, preview: string[], apply: () => void, warn?: string): Pending {
    const approvalId = `approval-${++this.seq}`;
    this.approvals.set(approvalId, { kind, apply: () => { apply(); this.note(kind, title); } });
    return { approvalId, title, preview, warn };
  }
  /** Task 7이 채울 줄 버퍼 */
  protected append(key: string, line: string) {
    const lines = [...(this.bufs.get(key) ?? []), line].slice(-BUF);
    this.bufs.set(key, lines);
    this.watchers.get(key)?.forEach(fn => fn([...lines]));
  }
  private watch(key: string, fn: (l: string[]) => void) {
    const set = this.watchers.get(key) ?? this.watchers.set(key, new Set()).get(key)!;
    set.add(fn); fn([...(this.bufs.get(key) ?? [])]);
    return () => { set.delete(fn); };
  }
  private install(tool: ToolEntry, room: RoomId) {
    if (this.state.installed.includes(tool.id) || (tool.custom && this.state.tools.some(t => t.id === tool.id))) throw new Error('이미 설치되어 있어요');
    if (!this.state.rooms.some(r => r.id === room)) throw new Error(`없는 방: ${room}`);
    this.ran.push(tool.install.argv);
    const s = this.state;
    const installed = [...s.installed, tool.id];
    this.set({
      tools: s.tools.some(t => t.id === tool.id) ? s.tools : [...s.tools, tool], installed,
      placements: [...s.placements, { id: `place-${++this.seq}`, toolId: tool.id, room }],
    });
    this.edit(e => ({ ...e, tools: this.limits(e) ? this.connectedMcp() : [] }));
  }

  // ── 시뮬레이션 ──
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

  // ── 상태·결재 ──
  async getState() { return structuredClone(this.state); }
  subscribe(fn: (s: OfficeState) => void) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
  private async reply(id: string, run: (d: Decision) => { decision: Decision; accepted: boolean }) {
    const d = this.state.decisions.find(x => x.id === id);
    if (!d) return { accepted: false }; // 이미 답해서 치워진 결재
    const { decision, accepted } = run(d);
    if (!accepted) return { accepted };
    const rest = this.state.decisions.filter(x => x !== d);
    const i = SETUP.findIndex(s => `setup-${s.id}` === id);
    if (i < 0) { this.set({ decisions: rest }); return { accepted }; }
    if (id === 'setup-team-size') {
      const a = decision.answer!;
      this.state.teamSize = a.cardId ? (a.cardId as TeamSize) : teamSizeFromText(a.text ?? '');
    }
    if (i + 1 < SETUP.length) this.set({ decisions: [...rest, setupDecision(i + 1)], setupStep: i + 1 });
    else this.set({ decisions: rest, setupStep: null, progress: 0, staff: this.withTools(createStaff(this.state.teamSize ?? 'small')) });
    return { accepted };
  }
  async answer(id: string, cardId: string) { return this.reply(id, d => answerDecision(d, cardId, 'app')); }
  async answerText(id: string, text: string) { return this.reply(id, d => answerText(d, text, 'app')); }
  async sendToCoordinator(text: string) {
    if (this.opts.failSend) throw new Error('코디네이터에게 전하지 못했어요');
    this.note('대화', `나: ${text}`);
    setTimeout(() => this.note('대화', '코디네이터: 확인했어요. 바로 살펴볼게요.'), 1000);
  }
  watchConsole(id: string, fn: (l: string[]) => void) { return this.watch(`c:${id}`, fn); }
  watchToolLog(id: string, fn: (l: string[]) => void) { return this.watch(`t:${id}`, fn); }
  async approve(approvalId: string) {
    const a = this.approvals.get(approvalId);
    if (!a) throw new Error(`모르는 승인: ${approvalId}`);
    this.approvals.delete(approvalId);
    a.apply();
  }
  async setDisplayLevel(level: 1 | 2 | 3) {
    if (!this.state.availableLevels.includes(level)) throw new Error(`쓸 수 없는 단계: ${level}`);
    this.set({ displayLevel: level });
  }

  // ── 직원 ──
  async assignRole(id: string, change: { model?: string; tool?: string }) {
    this.emp(id);
    const rt = change.tool ? this.state.runtimes.find(r => r.name === change.tool) : undefined;
    if (change.tool && !rt) throw new Error(`없는 AI 프로그램: ${change.tool}`);
    const team = assignRole({ size: this.state.teamSize ?? 'small', employees: this.state.staff }, id, change);
    this.set({ staff: team.employees });
    if (rt) this.edit(e => ({
      ...e, model: rt.models.includes(e.model) ? e.model : rt.models[0], tools: rt.limitTools ? this.connectedMcp() : [],
    }), [id]);
  }
  async setEmployeeTool(id: string, toolId: string, allowed: boolean) {
    const e = this.emp(id);
    if (!this.limits(e)) throw new Error(`${e.tool}은(는) 도구를 골라 줄 수 없어요`);
    if (!this.connectedMcp().includes(toolId)) throw new Error(`연결된 도구가 아니에요: ${toolId}`);
    this.edit(x => ({ ...x, tools: [...x.tools.filter(t => t !== toolId), ...(allowed ? [toolId] : [])] }), [id]);
  }
  async moveEmployee(id: string, roomId: RoomId) {
    if (!canMove(this.emp(id))) throw new Error('이 직원은 옮길 수 없어요');
    if (!workRooms(this.state.rooms).some(r => r.id === roomId)) throw new Error('갈 수 없는 방이에요');
    this.edit(e => ({ ...e, home: roomId, at: roomId, seat: undefined }), [id]);
  }
  async setSeat(id: string, at: [number, number]) { this.emp(id); this.edit(e => ({ ...e, seat: at }), [id]); }

  // ── 방·배치 ──
  async addRoom(input: { name: string; kind: Parameters<OfficeApi['addRoom']>[0]['kind']; row: 0 | 1 }) {
    const rooms = addRoom(this.state.rooms, input);
    this.set({ rooms });
    return rooms.at(-1)!.id;
  }
  async resizeRoom(id: RoomId, size: { w?: number; h?: number }) {
    const r = this.room(id);
    this.set({ rooms: this.state.rooms.map(x => (x === r ? resizeRoom(r, size) : x)) });
  }
  async placeTool(toolId: string, roomId: RoomId) {
    this.room(roomId);
    const s = this.state;
    if (toolState(this.tool(toolId).id, s.installed, s.disconnected) !== 'connected') throw new Error('연결된 도구만 놓을 수 있어요');
    if (s.placements.some(p => p.toolId === toolId && p.room === roomId)) throw new Error('이 방에 이미 있어요');
    this.set({ placements: [...s.placements, { id: `place-${++this.seq}`, toolId, room: roomId }] });
  }
  private place(id: string) {
    const p = this.state.placements.find(x => x.id === id);
    if (!p) throw new Error(`없는 배치: ${id}`);
    return p;
  }
  async movePlacement(id: string, at: [number, number]) {
    const p = this.place(id);
    this.set({ placements: this.state.placements.map(x => (x === p ? { ...x, at } : x)) });
  }
  async unplace(id: string) { this.place(id); this.set({ placements: this.state.placements.filter(p => p.id !== id) }); }

  // ── 확인이 필요한 변경 ──
  async requestInstall(toolId: string, roomId?: RoomId) {
    const tool = this.tool(toolId);
    if (this.state.installed.includes(toolId)) throw new Error('이미 설치되어 있어요');
    const room = roomId ?? tool.home;
    this.room(room);
    const check = checkInstall(tool); // 프로토타입에는 버전 입력이 없어 context7은 여기서 거부된다
    if (!check.ok) throw new Error(check.reason);
    return this.pending('도구', `${tool.name} 설치`, [tool.install.argv.join(' ')], () => this.install(tool, room));
  }
  async requestCustomInstall(command: string) {
    const p = parseInstall(command);
    if (!p.ok) throw new Error(p.reason);
    if (this.state.tools.some(t => t.id === p.name || (t.install.via === 'cli' && t.install.argv.at(-1) === p.name))) {
      throw new Error(`${p.name}은(는) 이미 있는 도구예요`);
    }
    const tool: ToolEntry = {
      id: p.name, name: p.name, category: 'other', install: { via: p.type, argv: p.argv }, custom: true, pkg: p.pkg,
      home: suggestRoom('worker', this.state.rooms) ?? 'teamA',
    };
    return this.pending('도구', `${p.name} 직접 설치`, [p.argv.join(' ')], () => this.install(tool, tool.home),
      '허용 목록에 없는 도구예요. 명령을 꼭 확인하세요');
  }
  async requestDisconnect(toolId: string) {
    const tool = this.tool(toolId), s = this.state;
    if (toolState(toolId, s.installed, s.disconnected) !== 'connected') throw new Error('연결된 도구가 아니에요');
    const rule = denyRule(tool);
    assertWritable('.claude/settings.json');
    return this.pending('도구', `${tool.name} 연결 끊기`, ['.claude/settings.json', `permissions.deny += "${rule}"`], () => {
      if (toolState(toolId, this.state.installed, this.state.disconnected) !== 'connected') throw new Error('연결된 도구가 아니에요');
      this.set({ disconnected: [...this.state.disconnected, toolId] });
      this.edit(e => ({ ...e, tools: e.tools.filter(t => t !== toolId) }));
    });
  }
  async requestReconnect(toolId: string) {
    const tool = this.tool(toolId);
    if (!this.state.disconnected.includes(toolId)) throw new Error('끊어진 도구가 아니에요');
    assertWritable('.claude/settings.json');
    return this.pending('도구', `${tool.name} 다시 연결`, ['.claude/settings.json', `permissions.deny -= "${denyRule(tool)}"`], () => {
      if (!this.state.disconnected.includes(toolId)) throw new Error('끊어진 도구가 아니에요');
      this.set({ disconnected: this.state.disconnected.filter(t => t !== toolId) });
      this.edit(e => ({ ...e, tools: this.limits(e) ? this.connectedMcp() : [] }));
    });
  }
  async requestDelete(toolId: string) {
    const tool = this.tool(toolId);
    if (!this.state.installed.includes(toolId)) throw new Error('설치된 도구가 아니에요');
    const argv = uninstallArgv(tool);
    if (!argv) throw new Error('지우는 방법을 알 수 없는 도구예요');
    return this.pending('도구', `${tool.name} 삭제`, [argv.join(' ')], () => {
      const s = this.state;
      if (!s.installed.includes(toolId)) throw new Error('설치된 도구가 아니에요');
      this.ran.push(argv);
      this.set({
        installed: s.installed.filter(t => t !== toolId), disconnected: s.disconnected.filter(t => t !== toolId),
        placements: s.placements.filter(p => p.toolId !== toolId), tools: tool.custom ? s.tools.filter(t => t.id !== toolId) : s.tools,
      });
      this.edit(e => ({ ...e, tools: e.tools.filter(t => t !== toolId) }));
    }, '프로그램을 컴퓨터에서 지워요');
  }
  async requestAddEmployee(input: { role: Employee['role']; name: string; tool: string; model: string; room: RoomId }) {
    const name = input.name.trim();
    if (!name) throw new Error('이름을 입력해 주세요');
    if (/[/\\\n\r;&|`$<>]|\.\./.test(name)) throw new Error('이름에 쓸 수 없는 글자가 있어요 (/ \\ .. ; & | ` $ < > 줄바꿈)');
    if (this.state.staff.some(e => e.name.toLowerCase() === name.toLowerCase())) throw new Error('이미 있는 이름이에요');
    const rt = this.state.runtimes.find(r => r.name === input.tool);
    if (!rt) throw new Error(`없는 AI 프로그램: ${input.tool}`);
    if (!workRooms(this.state.rooms).some(r => r.id === input.room)) throw new Error('배정할 수 없는 방이에요');
    const file = `.claude/agents/${name}.md`;
    assertWritable(file);
    const roomName = this.room(input.room).name;
    return this.pending('직원', `${name} 채용`, [file, `---\nname: ${name}\nmodel: ${input.model}\n---`, `harness-team.json: ${name} → ${roomName}`], () => {
      if (this.state.staff.some(x => x.name.toLowerCase() === name.toLowerCase())) throw new Error('이미 있는 이름이에요');
      if (!workRooms(this.state.rooms).some(r => r.id === input.room)) throw new Error('배정할 수 없는 방이에요');
      const e: Employee = {
        id: `${input.role}-${++this.seq}`, role: input.role, name, model: input.model, tool: input.tool, status: '대기 중',
        home: input.room, at: input.room, activity: null, tools: rt.limitTools ? this.connectedMcp() : [],
      };
      this.set({ staff: [...this.state.staff, e] });
    });
  }
  async requestRemoveEmployees(ids: string[]) {
    const ok = removable(this.state.staff);
    const gone = ids.map(id => ok.find(e => e.id === id) ?? this.fail(`내보낼 수 없는 직원: ${id}`));
    return this.pending('직원', `${gone.map(e => e.name).join(', ')} 내보내기`,
      gone.flatMap(e => [`.claude/agents/${e.name}.md 삭제`, `harness-team.json: ${e.name} 항목 삭제`]),
      () => {
        if (ids.some(id => !removable(this.state.staff).some(e => e.id === id))) throw new Error('이미 없는 직원이 있어요');
        this.set({ staff: this.state.staff.filter(e => !ids.includes(e.id)) });
      });
  }
  private fail(msg: string): never { throw new Error(msg); }
  async requestAddRuntime(input: { name: string; cmd: string; signal: 'json' | 'text'; models: string }) {
    const rt = validateRuntime(input, this.state.runtimes);
    if ('error' in rt) throw new Error(rt.error);
    return this.pending('도구', `${rt.name} 프로그램 추가`, [`harness-team.json: runtimes += ${rt.name}`, `실행: ${rt.argv.join(' ')}`],
      () => {
        if (this.state.runtimes.some(r => r.name === rt.name)) throw new Error('이미 있는 이름이에요');
        this.set({ runtimes: [...this.state.runtimes, rt] });
      });
  }
  async requestRemoveRooms(ids: RoomId[], moves: Record<string, RoomId>) {
    const { rooms, staff } = this.state;
    const homes = Object.fromEntries(staff.filter(e => e.home && ids.includes(e.home)).map(e => [e.id, e.home!]));
    const left = removeRooms(rooms, ids, homes, moves); // 못 지우면 여기서 reject
    const names = (rs: RoomId[]) => rs.map(id => rooms.find(r => r.id === id)?.name ?? id).join(', ');
    return this.pending('직원', `${names(ids)} 지우기`,
      [`지울 방: ${names(ids)}`, ...Object.keys(homes).map(id => `${this.emp(id).name} → ${names([moves[id]])}`)], () => {
        const cur = this.state, gone = new Set(ids);
        const now = Object.fromEntries(cur.staff.filter(e => e.home && gone.has(e.home)).map(e => [e.id, e.home!]));
        const dest = (e: Employee) => (moves[e.id] && !gone.has(moves[e.id]) ? moves[e.id] : suggestRoom(e.role, cur.rooms, gone)!);
        const to = Object.fromEntries(cur.staff.filter(e => e.id in now).map(e => [e.id, dest(e)]));
        const rooms = removeRooms(cur.rooms, ids, now, to); // 지금 상태로 다시 확인
        const fallback = workRooms(rooms)[0].id;
        this.set({
          rooms, placements: this.state.placements.filter(p => !ids.includes(p.room)),
          tools: this.state.tools.map(t => (ids.includes(t.home) ? { ...t, home: fallback } : t)),
        });
        this.edit(e => (e.home && ids.includes(e.home) ? { ...e, home: to[e.id], at: to[e.id], seat: undefined } : e));
      });
  }
}
