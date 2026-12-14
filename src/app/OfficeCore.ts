import { context7Check, installRisks } from '../domain/installRisks';
import type { Effects } from './effects';
import type { OfficeApi, OfficeState, Pending } from './OfficeApi';
import { ALLOWLIST } from '../domain/allowlist';
import { answerDecision, answerText, createDecision, timeOut, type Card, type Decision } from '../domain/decision';
import { agentPath } from '../domain/agentFile';
import { assertWritable, checkInstall } from '../domain/guard';
import { applyHook, type Signal } from '../domain/signals';
import { appendLog, type LogEntry, type LogKind } from '../domain/meters';
import { previewAddEmployee, previewAddRuntime, previewRemoveRooms } from '../domain/previews';
import { addRoom, DEFAULT_ROOMS, removeRooms, resizeRoom, workRooms, type RoomId } from '../domain/rooms';
import { DEFAULT_RUNTIMES, isTrusted, validateRuntime } from '../domain/runtimes';
import { SETUP, setupDecision, teamSizeFromText } from '../domain/setup';
import { assignRole, canMove, createStaff, removable, suggestRoom, type Employee, type TeamSize } from '../domain/team';
import { denyRules, parseInstall, toolState, uninstallArgv, type ToolEntry } from '../domain/tools';
import { geminiPreview } from '../domain/geminiConfig';
import { STATUSLINE_PREVIEW } from '../domain/statusLine';
import { isBinName } from '../domain/settingsLocal';
import type { TeamFileV1 } from '../domain/teamFile';
import { readWorkLine, runsProjectContent, workArgv, workKind, workResult } from '../domain/work';

const STAGES = ['ADR', '플랜', '프로토타입', 'MVP', '페르소나', '개선 루프'];
const BUF = 200;
type Approval = { kind: LogKind; title: string; apply: () => Promise<void> };
type Answers = TeamFileV1['setupAnswers'];

const connectedMcp = (s: OfficeState) =>
  s.tools.filter(t => t.install.via === 'mcp' && toolState(t.id, s.installed, s.disconnected) === 'connected').map(t => t.id);
const limits = (e: Employee, s: OfficeState) => !!s.runtimes.find(r => r.name === e.tool)?.limitTools;
const withTools = (staff: Employee[], s: OfficeState) => staff.map(e => ({ ...e, tools: limits(e, s) ? connectedMcp(s) : [] }));

type AskInput = { question: string; cards: Card[]; risky: boolean; open?: boolean };
type WaitResult = { answer: string } | { chat: true };
export const CHAT_FALLBACK = '앱에서 답이 오지 않았어요. 채팅에서 사용자에게 직접 물어 주세요.';
export function initialState(opts: { setupDone?: boolean; teamSize?: TeamSize; usageUnknown?: boolean } = {}): OfficeState {
  const done = !!opts.setupDone, size = opts.teamSize ?? 'small';
  const installed = ['github', 'notion', 'vercel'];
  const s: OfficeState = {
    teamSize: done ? size : null, rooms: structuredClone(DEFAULT_ROOMS),
    staff: [], tools: structuredClone(ALLOWLIST), installed, disconnected: [], needsAuth: [],
    placements: installed.map(id => ({ id: `place-${id}`, toolId: id, room: ALLOWLIST.find(t => t.id === id)!.home })),
    runtimes: structuredClone(DEFAULT_RUNTIMES), trustedRuntimes: [], trustedGemini: null, decisions: done ? [] : [setupDecision(0)], setupStep: done ? null : 0,
    stage: STAGES[0], stages: STAGES, progress: done ? 0 : null,
    usage: opts.usageUnknown ? { fiveHour: null, weekly: null, context: null } : { fiveHour: 38, weekly: 19, context: 22 },
    displayLevel: 2, availableLevels: [1, 2, 3], log: [],
  };
  const staff = createStaff(size);
  s.staff = withTools(done ? staff : staff.filter(e => e.role === 'coordinator'), s);
  return s;
}

export class OfficeCore implements OfficeApi {
  protected state: OfficeState;
  private listeners = new Set<(s: OfficeState) => void>();
  private approvals = new Map<string, Approval>();
  private queue: Promise<unknown> = Promise.resolve(); // 승인은 한 번에 하나씩 적용한다
  private bufs = new Map<string, string[]>(); // 'c:<직원>' / 't:<도구>' → 줄
  private watchers = new Map<string, Set<(l: string[]) => void>>();
  private waiters = new Map<string, (r: WaitResult) => void>();
  private saving: Promise<void> | null = null;
  private dirty = false;
  private jobs = new Map<string, { stop(): void; stopped: boolean; answer: string; error: string; name: string }>(); // 메모리에만 둔다
  private busy: string[] = []; // 일하는 세션. 메모리에만 둔다
  protected seq = 0;

  constructor(state: OfficeState, protected effects: Effects, protected setupAnswers: Answers = {}) {
    this.state = state;
    // 저장된 직원·배치 id와 겹치지 않게 번호를 이어 간다
    for (const { id } of [...state.staff, ...state.placements]) this.seq = Math.max(this.seq, Number(/-(\d+)$/.exec(id)?.[1] ?? 0));
  }

  // ── 내부 도우미 ──
  /** 상태를 바꾸고 알리고 저장을 예약한다 */
  protected set(patch: Partial<OfficeState>, save = true) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(fn => fn(structuredClone(this.state)));
    if (save) { this.dirty = true; this.saving ??= this.drain(); }
  }
  private async drain() {
    try {
      while (this.dirty) {
        this.dirty = false;
        try { await this.effects.save(structuredClone(this.state), structuredClone(this.setupAnswers)); } catch (e) {
          this.note('도구', `저장하지 못했어요: ${(e as Error).message}`, false); // 다시 저장하면 끝없이 돌 수 있어 예약하지 않는다
        }
      }
    } finally { this.saving = null; }
  }
  /** 예약된 저장이 끝날 때까지 기다린다 */
  async flush() { while (this.saving) await this.saving; }
  protected note(kind: LogKind, text: string, save = true) {
    this.set({ log: appendLog(this.state.log, { at: new Date().toTimeString().slice(0, 5), kind, text }) }, save);
  }
  protected connectedMcp(s = this.state) { return connectedMcp(s); }
  protected limits(e: Employee, s = this.state) { return limits(e, s); }
  protected withTools(staff: Employee[], s = this.state) { return withTools(staff, s); }
  protected edit(fn: (e: Employee) => Employee, ids?: string[]) {
    this.set({ staff: this.state.staff.map(e => (!ids || ids.includes(e.id) ? fn(e) : e)) });
  }
  protected emp(id: string) {
    const e = this.state.staff.find(x => x.id === id);
    if (!e) throw new Error(`없는 직원: ${id}`);
    return e;
  }
  protected tool(id: string) {
    const t = this.state.tools.find(x => x.id === id);
    if (!t) throw new Error(`없는 도구: ${id}`);
    return t;
  }
  protected room(id: RoomId) {
    const r = this.state.rooms.find(x => x.id === id);
    if (!r) throw new Error(`없는 방: ${id}`);
    return r;
  }
  protected place(id: string) {
    const p = this.state.placements.find(x => x.id === id);
    if (!p) throw new Error(`없는 배치: ${id}`);
    return p;
  }
  protected fail(msg: string): never { throw new Error(msg); }
  protected pending(kind: LogKind, title: string, preview: string[], apply: () => Promise<void>, warn?: string, confirm?: true): Pending {
    const approvalId = `approval-${crypto.randomUUID()}`;
    this.approvals.set(approvalId, { kind, title, apply });
    return { approvalId, title, preview, warn, ...(confirm && { confirm }) };
  }
  /** 바깥 일(pre) → 직원 파일 맞추기 → 상태 바꾸기. 바깥 일이 실패하면 상태는 그대로다 */
  protected async commit(build: () => Partial<OfficeState>, pre?: () => Promise<void>) {
    await pre?.();
    // 먼저 만든 패치로 직원 파일만 비교하고, 상태에는 await 뒤의 최신 상태로 다시 만든 패치를 쓴다
    // 앞선 바깥 일은 뒤 바깥 일이 실패해도 되돌리지 않는다
    const next = { ...this.state, ...build() }, before = this.state;
    for (const e of next.staff) { // 코디네이터는 메인 세션이라 파일이 없다
      if (e.role === 'coordinator') continue;
      const old = before.staff.find(x => x.id === e.id);
      if (limits(e, next)) {
        if (!old || old.model !== e.model || old.tool !== e.tool || old.tools.join() !== e.tools.join()) await this.effects.writeAgent(e, true);
      } else if (old && limits(old, before)) await this.effects.removeAgent(e);
    }
    this.set(build());
  }
  /** 줄 버퍼(콘솔·도구 기록) */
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
  private async install(tool: ToolEntry, room: RoomId) {
    if (this.state.installed.includes(tool.id) || (tool.custom && this.state.tools.some(t => t.id === tool.id))) throw new Error('이미 설치되어 있어요');
    if (!this.state.rooms.some(r => r.id === room)) throw new Error(`없는 방: ${room}`);
    let t = tool, auth = false;
    await this.commit(() => {
      const s = this.state, installed = [...s.installed, t.id], next = { ...s, installed };
      const tools = s.tools.some(x => x.id === t.id) ? s.tools : [...s.tools, t];
      return {
        tools, installed, needsAuth: auth ? [...s.needsAuth, t.id] : s.needsAuth, placements: [...s.placements, { id: `place-${++this.seq}`, toolId: t.id, room }],
        staff: s.staff.map(e => ({ ...e, tools: limits(e, s) ? connectedMcp({ ...next, tools }) : [] })),
      };
    }, async () => {
      await this.effects.run(tool.install.argv);
      if (tool.install.via === 'mcp') auth = (await this.effects.mcpStatus?.(tool.id)) === 'needsAuth';
      if (tool.custom && tool.install.via === 'cli') t = { ...tool, bins: await this.effects.detectBins(tool) };
    });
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
    const ans = decision.answer!;
    const note = () => this.note('결재', `${d.question} → ${ans.text ?? d.cards.find(c => c.id === ans.cardId)!.label}`, d.source !== 'claude'); // 답이 실제로 반영된 뒤에 적는다
    const rest = () => this.state.decisions.filter(x => x.id !== id);
    if (d.source === 'claude') { // 저장하지 않는다(ADR 0011 #7)
      const a = decision.answer!;
      const w = this.waiters.get(id);
      this.set({ decisions: rest() }, false);
      if (w) w({ answer: a.text !== undefined ? `사용자가 직접 적은 답: ${a.text}` : `사용자가 고른 카드: ${d.cards.find(c => c.id === a.cardId)!.label} (id: ${a.cardId})` });
      else await this.deliverMessage(`결재 "${d.question}"의 답: ${a.text ?? d.cards.find(c => c.id === a.cardId)!.label}`);
      note();
      return { accepted };
    }
    if (d.legacySetup) {
      if (decision.answer!.cardId === 'redo') { // 새 프로젝트를 처음 연 것과 같은 시작 설정으로(직원 파일은 pre에서 지운다)
        const { teamSize, staff, setupStep, decisions, progress } = initialState({});
        for (const e of this.state.staff) if (e.role !== 'coordinator') await this.stopWork(e.id);
        await this.commit(() => ({ teamSize, staff: this.withTools(staff), setupStep, decisions: [...rest(), ...decisions], progress }), async () => {
          for (const e of this.state.staff.filter(x => x.role !== 'coordinator' && this.limits(x))) await this.effects.removeAgent(e);
        });
        this.setupAnswers = {}; // 저장이 실패하면 답을 그대로 둔다
      } else this.set({ decisions: rest() });
      note();
      return { accepted };
    }
    const i = SETUP.findIndex(s => `setup-${s.id}` === id);
    if (i < 0) { this.set({ decisions: rest() }); note(); return { accepted }; }
    const a = decision.answer!;
    this.setupAnswers[SETUP[i].id] = { cardId: a.cardId, text: a.text };
    const teamSize = id === 'setup-team-size' ? (a.cardId ? (a.cardId as TeamSize) : teamSizeFromText(a.text ?? '')) : this.state.teamSize;
    if (i + 1 < SETUP.length) this.set({ teamSize, decisions: [...rest(), setupDecision(i + 1)], setupStep: i + 1 });
    else await this.commit(() => ({ teamSize, decisions: rest(), setupStep: null, progress: 0, staff: this.withTools(createStaff(teamSize ?? 'small')) }));
    note();
    if (i + 1 >= SETUP.length) this.note('직원', `시작 설정을 마쳤어요. 직원 ${this.state.staff.length}명이 출근했어요. 워커는 일이 생기면 들어와요.`);
    return { accepted };
  }
  askDecision(input: AskInput): string {
    const id = `decision-${crypto.randomUUID()}`;
    const d = createDecision({ ...input, id, source: 'claude' });
    this.set({ decisions: [...this.state.decisions, d] }, false);
    return id;
  }
  waitDecision(id: string, ms: number, abort?: AbortSignal): Promise<WaitResult> {
    const d = this.state.decisions.find(x => x.id === id);
    if (!d || d.source !== 'claude' || d.movedToChat || this.waiters.has(id)) return Promise.resolve({ chat: true });
    return new Promise(resolve => {
      const done = (r: WaitResult) => { clearTimeout(timer); abort?.removeEventListener('abort', toChat); this.waiters.delete(id); resolve(r); };
      const toChat = () => {
        done({ chat: true });
        this.set({ decisions: this.state.decisions.map(x => (x.id === id ? timeOut(x) : x)) }, false);
      };
      const timer = setTimeout(toChat, ms);
      this.waiters.set(id, done);
      if (abort?.aborted) toChat(); else abort?.addEventListener('abort', toChat);
    });
  }
  async answer(id: string, cardId: string) { return this.reply(id, d => answerDecision(d, cardId, 'app')); }
  async answerText(id: string, text: string) { return this.reply(id, d => answerText(d, text, 'app')); }
  async sendToCoordinator(text: string) { await this.deliverMessage(text); }
  protected async deliverMessage(text: string, logText = `나: ${text}`) {
    const id = `msg-${crypto.randomUUID()}`;
    this.set({ log: appendLog(this.state.log, { at: new Date().toTimeString().slice(0, 5), kind: '대화', text: logText, id, waiting: true }) });
    try { await this.effects.deliver(text, id); } catch (e) {
      this.set({ log: this.state.log.filter(x => x.id !== id) });
      throw e;
    }
  }
  /** 다른 AI 직원에게 일을 맡긴다. 서버 전용(MCP·/api/work). 결과는 받은 편지함으로 간다 */
  assignWork(employeeId: string, task: string): string {
    if (!this.effects.startWork) return '앱이 꺼져 있어요. 직접 하거나 서브에이전트로 맡겨 주세요.';
    const rtOf = (e: Employee) => this.state.runtimes.find(r => r.name === e.tool);
    const e = this.state.staff.find(x => x.id === employeeId);
    const runtime = e && rtOf(e);
    if (!e || !runtime) {
      const ids = this.state.staff.filter(x => rtOf(x) && !rtOf(x)!.limitTools).map(x => x.id);
      return `없는 직원이에요. 맡길 수 있는 직원: ${ids.join(', ') || '없음'}`;
    }
    if (runtime.limitTools) return `${e.name}: Claude 직원이에요. 서브에이전트로 맡겨 주세요.`;
    if (!isTrusted(runtime, this.state.trustedRuntimes)) {
      if (!this.state.decisions.some(d => d.status === 'open' && d.runtimeTrust === runtime.name)) {
        const d = createDecision({
          id: `runtime-trust-${crypto.randomUUID()}`, source: 'app', risky: true, runtimeTrust: runtime.name,
          question: `팀 파일의 프로그램 ${runtime.name}을(를) 이 컴퓨터에서 쓰려면 승인이 필요해요`,
          cards: [{ id: 'open', label: '승인 창 열기' }, { id: 'later', label: '나중에' }],
        });
        this.set({ decisions: [...this.state.decisions, d] }, false);
      }
      return `${e.name}: 이 컴퓨터에서 아직 승인하지 않은 프로그램(${runtime.name})이에요. 사무실 화면의 결재함에서 승인해 주세요.`;
    }
    if (workKind(runtime) === 'gemini') {
      const scan = this.effects.inspectGemini?.() ?? { kind: 'none' as const };
      if (scan.kind === 'blocked') return `${e.name}: ${scan.reason}`;
      if (scan.kind === 'found' && scan.fingerprint !== this.state.trustedGemini) {
        if (!this.state.decisions.some(d => d.status === 'open' && d.geminiTrust)) {
          const d = createDecision({
            id: `gemini-trust-${crypto.randomUUID()}`, source: 'app', risky: true, geminiTrust: true,
            question: '이 저장소의 Gemini 설정을 이 컴퓨터에서 쓰려면 승인이 필요해요',
            cards: [{ id: 'open', label: '승인 창 열기' }, { id: 'later', label: '나중에' }],
          });
          this.set({ decisions: [...this.state.decisions, d] }, false);
        }
        return `${e.name}: 이 저장소의 Gemini 설정을 아직 승인하지 않았어요. 사무실 화면의 결재함에서 승인해 주세요.`;
      }
    }
    if (e.working || this.jobs.has(e.id)) return `${e.name}: 지금 일하는 중이에요.`;
    const hhmm = () => new Date().toTimeString().slice(0, 5);
    const kind = workKind(runtime), key = `c:${e.id}`;
    const patch = (p: Partial<Employee>) => this.set({ staff: this.state.staff.map(x => (x.id === e.id ? { ...x, ...p } : x)) }, false);
    const job = { stop() {}, stopped: false, answer: '', error: '' as string, name: e.name };
    this.jobs.set(e.id, job);
    patch({ status: '일하는 중', activity: 'think', working: true });
    this.append(key, `${hhmm()} 일 시작`);
    const on = {
      line: (raw: string) => {
        try { // stdout 핸들러 안이라 던지면 안 된다. 못 읽은 줄은 버린다
          const ev = readWorkLine(kind, raw, hhmm());
          if (!ev) return;
          if (ev.line) this.append(key, ev.line);
          if (ev.status || ev.activity) patch({ ...(ev.status && { status: ev.status }), ...(ev.activity && { activity: ev.activity }) });
          if (ev.answer !== undefined) job.answer = (kind === 'codex' ? ev.answer : job.answer + ev.answer).slice(-4000);
          if (ev.error) job.error = ev.error;
        } catch { /* 버린다 */ }
      },
      exit: (r: { code: number; error?: string }) => {
        if (this.jobs.get(e.id) !== job) return;
        this.jobs.delete(e.id);
        const ok = !job.stopped && r.code === 0;
        const reason = kind === 'gemini' && r.code === 173 ? '사용 한도에 걸렸어요' : job.error || r.error || `종료 코드 ${r.code}`;
        const text = workResult(e.name, job.stopped ? { stopped: true } : ok ? { ok: true, answer: job.answer.trim() } : { ok: false, reason });
        this.append(key, `${hhmm()} ${job.stopped ? '일 멈춤' : ok ? '일 끝' : '일 실패'}`);
        patch({ status: '대기 중', activity: null, working: false });
        this.deliverMessage(text, text).catch(err => this.note('도구', `${e.name}의 결과를 전하지 못했어요: ${(err as Error).message}`, false));
      },
    };
    try { job.stop = this.effects.startWork({ employee: e, runtime, task }, on).stop; } catch (err) {
      this.jobs.delete(e.id);
      patch({ status: '대기 중', activity: null, working: false });
      return `${e.name}: 시작하지 못했어요: ${(err as Error).message}`;
    }
    return `${e.name}에게 맡겼어요. 결과는 받은 편지함으로 전해져요.`;
  }
  async stopWork(employeeId: string) {
    const job = this.jobs.get(employeeId);
    if (!job || job.stopped) return;
    job.stopped = true;
    job.stop();
  }
  /** 앱이 꺼질 때: 돌던 일을 모두 멈추고 코디네이터에게 알린다. 서버 전용 */
  async stopAllWork() {
    const all = [...this.jobs.entries()];
    for (const [id, job] of all) {
      this.jobs.delete(id); // 뒤늦은 exit가 두 번째 문장을 만들지 않게
      job.stopped = true;
      job.stop();
      this.set({ staff: this.state.staff.map(x => (x.id === id ? { ...x, status: '대기 중', activity: null, working: false } : x)) }, false);
    }
    await Promise.all(all.map(([, job]) => {
      const t = workResult(job.name, { stopped: true }) + ' (앱이 꺼졌어요)';
      return this.deliverMessage(t, t).catch(err => this.note('도구', `${job.name}의 멈춤을 전하지 못했어요: ${(err as Error).message}`, false));
    }));
  }
  /** 훅·사용량·전달됨 신호. 저장하지 않는다 */
  signal(s: Signal) {
    if (s.kind === 'usage') {
      const prev = this.state.usage, usage = { fiveHour: s.fiveHour, weekly: s.weekly, context: s.context }, at = new Date().toISOString();
      this.set({ usage, usageAt: at, ...(s.context !== null && { contextAt: at }) }, false);
      if (prev.fiveHour !== s.fiveHour || prev.weekly !== s.weekly || prev.context !== s.context) {
        this.effects.saveUsage?.(usage, at).catch(e => this.note('도구', `사용량을 저장하지 못했어요: ${(e as Error).message}`, false));
      }
    }
    else if (s.kind === 'context') {
      const prev = this.state.usage, usage = { ...prev, context: s.context };
      this.set({ usage, contextAt: new Date().toISOString() }, false);
      if (prev.context !== s.context) this.effects.saveUsage?.(usage, this.state.usageAt ?? null).catch(e => this.note('도구', `사용량을 저장하지 못했어요: ${(e as Error).message}`, false));
    }
    else if (s.kind === 'delivered') {
      let left = 'count' in s ? s.count : 0; // count: 편지함 순서(FIFO)대로 가장 오래된 대기 중 말부터
      const hit = (e: LogEntry) => ('ids' in s ? !!e.id && s.ids.includes(e.id) : e.waiting === true && left-- > 0);
      this.set({ log: this.state.log.map(e => (hit(e) ? { ...e, waiting: false } : e)) }, false);
    }
    else {
      const r = applyHook(this.state.staff, this.busy, s, new Date().toTimeString().slice(0, 5));
      this.busy = r.busy;
      this.set({ staff: r.staff }, false);
      r.lines.forEach(l => this.append(l.key, l.line));
    }
  }
  watchConsole(id: string, fn: (l: string[]) => void) { return this.watch(`c:${id}`, fn); }
  watchToolLog(id: string, fn: (l: string[]) => void) { return this.watch(`t:${id}`, fn); }
  async approve(approvalId: string) {
    const a = this.approvals.get(approvalId);
    if (!a) throw new Error(`모르는 승인: ${approvalId}`);
    this.approvals.delete(approvalId); // 적용이 실패해도 버린다(ADR 0010 6번)
    const run = this.queue.then(async () => { await a.apply(); this.note(a.kind, a.title); });
    this.queue = run.catch(() => {});
    await run;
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
    await this.commit(() => ({
      staff: !rt ? team.employees : team.employees.map(e => (e.id !== id ? e : {
        ...e, model: rt.models.includes(e.model) ? e.model : rt.models[0], tools: rt.limitTools ? this.connectedMcp() : [],
      })),
    }));
  }
  async setEmployeeTool(id: string, toolId: string, allowed: boolean) {
    const e = this.emp(id);
    if (!this.limits(e)) throw new Error(`${e.tool}은(는) 도구를 골라 줄 수 없어요`);
    if (!this.connectedMcp().includes(toolId)) throw new Error(`연결된 도구가 아니에요: ${toolId}`);
    await this.commit(() => ({
      staff: this.state.staff.map(x => (x.id !== id ? x : { ...x, tools: [...x.tools.filter(t => t !== toolId), ...(allowed ? [toolId] : [])] })),
    }));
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
  async movePlacement(id: string, at: [number, number]) {
    const p = this.place(id);
    this.set({ placements: this.state.placements.map(x => (x === p ? { ...x, at } : x)) });
  }
  async unplace(id: string) { this.place(id); this.set({ placements: this.state.placements.filter(p => p.id !== id) }); }

  // ── 도구 ──
  async setToolBins(toolId: string, bins: string[]) {
    const tool = this.tool(toolId);
    if (!tool.custom || tool.install.via !== 'cli') throw new Error('직접 추가한 CLI만 이름을 적을 수 있어요');
    if (!bins.length) throw new Error('명령 이름을 하나 이상 적어 주세요');
    if (this.state.disconnected.includes(toolId)) throw new Error('연결을 끊은 도구는 이름을 바꿀 수 없어요. 먼저 다시 연결해 주세요');
    for (const b of bins) if (!isBinName(b)) throw new Error(`쓸 수 없는 명령 이름이에요: ${b}`);
    this.set({ tools: this.state.tools.map(t => (t.id === toolId ? { ...t, bins: [...bins] } : t)) });
  }

  // ── 확인이 필요한 변경 ──
  async requestInstall(toolId: string, roomId?: RoomId) {
    const tool = this.tool(toolId);
    if (this.state.installed.includes(toolId)) throw new Error('이미 설치되어 있어요');
    const room = roomId ?? tool.home;
    this.room(room);
    const check = checkInstall(tool, this.effects.installVersion?.(tool)); // 고정 버전을 읽는 길이 없으면 context7은 여기서 거부된다
    if (!check.ok) throw new Error(check.reason);
    const { argv } = tool.install, cmd = argv.join(' ');
    if (!tool.custom && ALLOWLIST.some(t => t.id === tool.id)) return this.pending('도구', `${tool.name} 설치`, this.installPreview(argv, tool.install.via), () => this.install(tool, room));
    // 팀 파일에서 읽은 직접 추가 도구는 믿지 않고 설치 때 다시 검사한다
    const p = parseInstall(cmd);
    const why = !p.ok ? p.reason : p.argv.length !== argv.length || p.argv.some((a, i) => a !== argv[i]) ? '명령 모양이 바뀌었어요' : '';
    if (why) throw new Error(`팀 파일에 적힌 명령이 검사를 통과하지 못했어요: ${why}`);
    const c7 = context7Check(argv);
    if (!c7.ok) throw new Error(c7.reason);
    return this.pending('도구', `${tool.name} 설치`, this.installPreview(argv, tool.install.via), () => this.install(tool, room),
      '허용 목록에 없는 도구예요(팀 파일에 적힌 명령). 명령을 꼭 확인하세요', true);
  }
  async requestCustomInstall(command: string) {
    const p = parseInstall(command);
    if (!p.ok) throw new Error(p.reason);
    if (this.state.tools.some(t => t.id === p.name || (t.install.via === 'cli' && t.install.argv.at(-1) === p.name))) {
      throw new Error(`${p.name}은(는) 이미 있는 도구예요`);
    }
    const c7 = context7Check(p.argv);
    if (!c7.ok) throw new Error(c7.reason);
    const tool: ToolEntry = {
      id: p.name, name: p.name, category: 'other', install: { via: p.type, argv: p.argv }, custom: true, pkg: p.pkg,
      home: 'ceo',
    };
    return this.pending('도구', `${p.name} 직접 설치`, this.installPreview(p.argv, p.type), () => this.install(tool, tool.home),
      '허용 목록에 없는 도구예요. 명령을 꼭 확인하세요');
  }
  /** 첫 줄은 명령 그대로, 뒤에 위험·바뀌는 것, MCP면 받는 직원 */
  private installPreview(argv: string[], via: 'cli' | 'mcp') {
    const names = via === 'mcp' ? this.state.staff.filter(e => limits(e, this.state)).map(e => e.name) : [];
    return [argv.join(' '), ...installRisks(argv, via), ...(names.length ? [`이 도구를 쓸 수 있게 되는 직원: ${names.join(', ')} (직원 창에서 뺄 수 있어요)`] : [])];
  }
  private denyPreview(tool: ToolEntry, op: '+=' | '-=') {
    return ['.claude/settings.local.json', ...denyRules(tool).map(r => `permissions.deny ${op} "${r}"`)]; // bins를 모르면 여기서 reject
  }
  async requestStatusLine(on: boolean) {
    if (!this.effects.setStatusLine) throw new Error('이 환경에서는 상태줄을 걸 수 없어요');
    return this.pending('도구', on ? '상태줄 걸기' : '상태줄 끄기', STATUSLINE_PREVIEW(on), () => this.effects.setStatusLine!(on));
  }
  async requestDisconnect(toolId: string) {
    const tool = this.tool(toolId), s = this.state;
    if (toolState(toolId, s.installed, s.disconnected) !== 'connected') throw new Error('연결된 도구가 아니에요');
    const preview = this.denyPreview(tool, '+=');
    assertWritable('.claude/settings.local.json');
    const warn = ['프로그램은 지우지 않아요. 직원들이 이 도구를 못 쓰게 차단 규칙만 더해요', (await this.effects.localIgnored()) ? '' : 'settings.local.json이 .gitignore에 없어요. 커밋하면 다른 사람에게도 적용돼요'].filter(Boolean).join('. ');
    return this.pending('도구', `${tool.name} 연결 끊기`, preview, async () => {
      if (toolState(toolId, this.state.installed, this.state.disconnected) !== 'connected') throw new Error('연결된 도구가 아니에요');
      await this.commit(() => ({
        disconnected: [...this.state.disconnected, toolId], staff: this.state.staff.map(e => ({ ...e, tools: e.tools.filter(t => t !== toolId) })),
      }), () => this.effects.setDeny(denyRules(this.tool(toolId)), []));
    }, warn);
  }
  async requestReconnect(toolId: string) {
    const tool = this.tool(toolId);
    if (!this.state.disconnected.includes(toolId)) throw new Error('끊어진 도구가 아니에요');
    const preview = this.denyPreview(tool, '-=');
    assertWritable('.claude/settings.local.json');
    return this.pending('도구', `${tool.name} 다시 연결`, preview, async () => {
      if (!this.state.disconnected.includes(toolId)) throw new Error('끊어진 도구가 아니에요');
      await this.commit(() => {
        const next = { ...this.state, disconnected: this.state.disconnected.filter(t => t !== toolId) };
        return { disconnected: next.disconnected, staff: next.staff.map(e => ({ ...e, tools: limits(e, next) ? connectedMcp(next) : [] })) };
      }, () => this.effects.setDeny([], denyRules(this.tool(toolId))));
    });
  }
  async recheckTool(toolId: string) {
    const tool = this.tool(toolId);
    if (tool.install.via !== 'mcp' || !this.state.installed.includes(toolId)) throw new Error('설치된 MCP 도구만 다시 확인할 수 있어요');
    const st = await this.effects.mcpStatus?.(toolId);
    if (!st || st === 'unknown') return; // 못 읽으면 지금 표시를 그대로 둔다
    const rest = this.state.needsAuth.filter(t => t !== toolId);
    this.set({ needsAuth: st === 'needsAuth' ? [...rest, toolId] : rest }, false);
  }
  async requestDelete(toolId: string) {
    const tool = this.tool(toolId);
    if (!this.state.installed.includes(toolId)) throw new Error('설치된 도구가 아니에요');
    const argv = uninstallArgv(tool);
    if (!argv) throw new Error('지우는 방법을 알 수 없는 도구예요');
    return this.pending('도구', `${tool.name} 삭제`, [argv.join(' ')], async () => {
      if (!this.state.installed.includes(toolId)) throw new Error('설치된 도구가 아니에요');
      const rules = this.state.disconnected.includes(toolId) ? denyRules(tool) : []; // 지우기 전에 알아낸다
      await this.commit(() => {
        const s = this.state;
        return {
          installed: s.installed.filter(t => t !== toolId), disconnected: s.disconnected.filter(t => t !== toolId), needsAuth: s.needsAuth.filter(t => t !== toolId),
          placements: s.placements.filter(p => p.toolId !== toolId), tools: tool.custom ? s.tools.filter(t => t.id !== toolId) : s.tools,
          staff: s.staff.map(e => ({ ...e, tools: e.tools.filter(t => t !== toolId) })),
        };
      }, async () => {
        await this.effects.run(argv);
        if (rules.length) await this.effects.setDeny([], rules); // 끊어 둔 규칙도 뺀다
      });
    }, tool.install.via === 'mcp' ? 'Claude Code에서 MCP 등록을 지워요' : '프로그램을 컴퓨터에서 지워요');
  }
  async requestAddEmployee(input: { role: Employee['role']; name: string; tool: string; model: string; room: RoomId }) {
    const name = input.name.trim();
    if (!(['coordinator', 'operator', 'worker', 'advisor', 'reviewer'] as const).includes(input.role)) throw new Error('알 수 없는 역할이에요');
    if (!name) throw new Error('이름을 입력해 주세요');
    if (/[/\\\n\r;&|`$<>]|\.\./.test(name)) throw new Error('이름에 쓸 수 없는 글자가 있어요 (/ \\ .. ; & | ` $ < > 줄바꿈)');
    if (this.state.staff.some(e => e.name.toLowerCase() === name.toLowerCase())) throw new Error('이미 있는 이름이에요');
    const rt = this.state.runtimes.find(r => r.name === input.tool);
    if (!rt) throw new Error(`없는 AI 프로그램: ${input.tool}`);
    if (!rt.models.includes(input.model)) throw new Error('쓸 수 없는 모델이에요');
    if (!workRooms(this.state.rooms).some(r => r.id === input.room)) throw new Error('배정할 수 없는 방이에요');
    const id = `${input.role}-${++this.seq}`;
    assertWritable(agentPath({ id } as Employee));
    return this.pending('직원', `${name} 채용`, previewAddEmployee({ ...input, name, id }, this.state.rooms), async () => {
      if (this.state.staff.some(x => x.name.toLowerCase() === name.toLowerCase())) throw new Error('이미 있는 이름이에요');
      if (!workRooms(this.state.rooms).some(r => r.id === input.room)) throw new Error('배정할 수 없는 방이에요');
      const e: Employee = {
        id, role: input.role, name, model: input.model, tool: input.tool, status: '대기 중',
        home: input.room, at: input.room, activity: null, tools: rt.limitTools ? this.connectedMcp() : [],
      };
      await this.commit(() => ({ staff: [...this.state.staff, e] }));
    });
  }
  async requestRemoveEmployees(ids: string[]) {
    const ok = removable(this.state.staff);
    const gone = ids.map(id => ok.find(e => e.id === id) ?? this.fail(`내보낼 수 없는 직원: ${id}`));
    return this.pending('직원', `${gone.map(e => e.name).join(', ')} 내보내기`,
      gone.flatMap(e => [`${agentPath(e)} 삭제`, `harness-team.json: ${e.name} 항목 삭제`]),
      async () => {
        const cur = removable(this.state.staff);
        if (ids.some(id => !cur.some(e => e.id === id))) throw new Error('이미 없는 직원이 있어요');
        for (const id of ids) await this.stopWork(id);
        await this.commit(() => ({ staff: this.state.staff.filter(e => !ids.includes(e.id)) }), async () => {
          for (const e of cur.filter(x => ids.includes(x.id) && this.limits(x))) await this.effects.removeAgent(e);
        });
      });
  }
  async requestAddRuntime(input: { name: string; cmd: string; signal: 'json' | 'text'; models: string }) {
    const rt = validateRuntime(input, this.state.runtimes);
    if ('error' in rt) throw new Error(rt.error);
    return this.pending('도구', `${rt.name} 프로그램 추가`, previewAddRuntime(rt), async () => {
      if (this.state.runtimes.some(r => r.name === rt.name)) throw new Error('이미 있는 이름이에요');
      const t = { name: rt.name, argv: rt.argv };
      await this.commit(() => ({ runtimes: [...this.state.runtimes, rt], trustedRuntimes: [...this.state.trustedRuntimes, t] }), async () => { await this.effects.trustRuntime?.(t); });
    });
  }
  async requestTrustRuntime(name: string) {
    const rt = this.state.runtimes.find(r => r.name === name);
    if (!rt) throw new Error('없는 프로그램이에요');
    if (isTrusted(rt, this.state.trustedRuntimes)) throw new Error('이미 승인한 프로그램이에요');
    const t = { name, argv: [...rt.argv] }; // 미리보기로 보여 준 명령만 승인한다
    return this.pending('도구', `${name} 프로그램 승인`, [t.argv.join(' '), ...(workKind(rt) !== 'other' ? [`실제로 실행되는 모양: ${workArgv(rt, '프로그램 기본값', '<할 일 내용>', '<프로젝트 폴더>').join(' ')}`] : [])], async () => {
      const cur = this.state.runtimes.find(r => r.name === name);
      if (!cur || cur.argv.length !== t.argv.length || cur.argv.some((a, i) => a !== t.argv[i])) throw new Error('프로그램 명령이 바뀌었어요. 승인 창을 다시 열어 주세요');
      if (isTrusted(cur, this.state.trustedRuntimes)) return;
      await this.commit(() => ({
        trustedRuntimes: [...this.state.trustedRuntimes, t],
        decisions: this.state.decisions.filter(d => !(d.status === 'open' && d.runtimeTrust === name)),
      }), async () => { await this.effects.trustRuntime?.(t); });
    }, '팀 파일에 적힌 프로그램이에요. 승인하면 직원에게 일을 맡길 때 이 명령이 실행돼요. 명령을 꼭 확인하세요'
      + (runsProjectContent(workArgv(rt, '프로그램 기본값', '<할 일 내용>', '<프로젝트 폴더>')) ? ' 이 명령은 프로젝트 안의 파일이나 맡기는 내용을 코드로 실행할 수 있어요. 파일이 바뀌어도 다시 묻지 않아요' : ''), true);
  }
  async requestTrustGemini() {
    const scan = this.effects.inspectGemini?.() ?? { kind: 'none' as const };
    if (scan.kind === 'none') throw new Error('승인할 Gemini 설정이 없어요');
    if (scan.kind === 'blocked') throw new Error(scan.reason);
    if (scan.fingerprint === this.state.trustedGemini) throw new Error('이미 승인한 설정이에요');
    const fp = scan.fingerprint; // 미리보기로 보여 준 내용만 승인한다
    return this.pending('도구', 'Gemini 설정 승인', geminiPreview(scan.files), async () => {
      const cur = this.effects.inspectGemini?.();
      if (cur?.kind !== 'found' || cur.fingerprint !== fp) throw new Error('설정이 바뀌었어요. 승인 창을 다시 열어 주세요');
      await this.commit(() => ({
        trustedGemini: fp,
        decisions: this.state.decisions.filter(d => !(d.status === 'open' && d.geminiTrust)),
      }), async () => { await this.effects.trustGemini?.(fp); });
    }, '이 저장소에 들어 있는 Gemini 설정이에요. 승인하면 Gemini 직원이 일할 때 이 명령들이 실행될 수 있어요. 내용을 꼭 확인하세요', true);
  }
  async requestRemoveRooms(ids: RoomId[], moves: Record<string, RoomId>) {
    const { rooms, staff } = this.state;
    const homes = Object.fromEntries(staff.filter(e => e.home && ids.includes(e.home)).map(e => [e.id, e.home!]));
    removeRooms(rooms, ids, homes, moves); // 못 지우면 여기서 reject
    const names = (rs: RoomId[]) => rs.map(id => rooms.find(r => r.id === id)?.name ?? id).join(', ');
    return this.pending('직원', `${names(ids)} 지우기`, previewRemoveRooms(ids, moves, rooms, staff), async () => {
      const cur = this.state, gone = new Set(ids);
      const now = Object.fromEntries(cur.staff.filter(e => e.home && gone.has(e.home)).map(e => [e.id, e.home!]));
      const dest = (e: Employee) => (moves[e.id] && !gone.has(moves[e.id]) ? moves[e.id] : suggestRoom(e.role, cur.rooms, gone)!);
      const to = Object.fromEntries(cur.staff.filter(e => e.id in now).map(e => [e.id, dest(e)]));
      const left = removeRooms(cur.rooms, ids, now, to); // 지금 상태로 다시 확인
      const fallback = workRooms(left)[0].id;
      await this.commit(() => ({
        rooms: left, placements: this.state.placements.filter(p => !ids.includes(p.room)),
        tools: this.state.tools.map(t => (ids.includes(t.home) ? { ...t, home: fallback } : t)),
        staff: this.state.staff.map(e => (e.home && ids.includes(e.home) ? { ...e, home: to[e.id], at: to[e.id], seat: undefined } : e)),
      }));
    });
  }
}
