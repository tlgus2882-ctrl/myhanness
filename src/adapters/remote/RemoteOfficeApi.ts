import type { Pending, OfficeApi, OfficeState } from '../../app/OfficeApi';
import type { RoomId } from '../../domain/rooms';

const DENIED = '서버 주소가 바뀌었어요. 터미널의 새 주소로 다시 열어 주세요';

type Opts = { base?: string; fetch?: typeof fetch; headers?: Record<string, string>; retryMs?: number };

/** 브라우저(웹 API만)에서 서버(src/server/http.ts)를 부르는 OfficeApi. */
export class RemoteOfficeApi implements OfficeApi {
  private base: string; private f: typeof fetch; private headers: Record<string, string>; private retryMs: number;
  private subs = new Set<(s: OfficeState) => void>();
  private stop: (() => void) | null = null;
  private pushes = 0; // SSE로 받은 상태 수(늦게 온 getState가 더 새 상태를 덮지 않게)
  private last: OfficeState | null = null; // 마지막으로 본 상태(서버가 막을 때 안내 줄을 얹을 바탕)

  constructor(o: Opts = {}) {
    this.base = o.base ?? ''; this.headers = o.headers ?? {}; this.retryMs = o.retryMs ?? 1000;
    this.f = o.fetch ?? ((...a) => fetch(...a)); // 바로 넘기면 window 밖에서 불려 Illegal invocation이 난다
  }

  private async call<T>(method: string, ...args: unknown[]): Promise<T> {
    const r = await this.f(`${this.base}/api/call`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...this.headers }, body: JSON.stringify({ method, args }),
    });
    if (!r.ok) throw new Error(`서버가 거절했어요 (${r.status})`);
    const j = await r.json() as { ok: true; value: T } | { ok: false; error: string };
    if (!j.ok) throw new Error(j.error);
    return j.value;
  }

  /** SSE를 fetch 본문 스트림으로 읽는다. 끊기면 retryMs 뒤 다시 열고, 401·403이면 멈춘다. 반환값은 닫기. */
  private open(path: string, onEvent: (event: string, data: unknown) => void, onReopen?: () => void, onDenied?: () => void) {
    const ac = new AbortController();
    const wait = () => new Promise<void>(done => {
      const t = setTimeout(done, this.retryMs);
      ac.signal.addEventListener('abort', () => { clearTimeout(t); done(); }, { once: true });
    });
    (async () => {
      for (let retry = false; !ac.signal.aborted; retry = true) {
        try {
          const r = await this.f(`${this.base}${path}`, { headers: this.headers, signal: ac.signal });
          if (r.status === 401 || r.status === 403) return onDenied?.();
          if (r.ok && r.body) {
            if (retry) onReopen?.();
            await this.read(r.body, onEvent);
          }
        } catch { /* 끊김: 아래에서 다시 연다 */ }
        await wait();
      }
    })();
    return () => ac.abort();
  }

  private async read(body: ReadableStream<Uint8Array>, onEvent: (event: string, data: unknown) => void) {
    const reader = body.getReader(), dec = new TextDecoder();
    let buf = '', event = 'message', data: string[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).replace(/\r$/, ''); buf = buf.slice(nl + 1);
        if (line === '') {
          if (data.length) { try { onEvent(event, JSON.parse(data.join('\n'))); } catch { /* 깨진 줄은 버린다 */ } }
          event = 'message'; data = [];
        } else if (line.startsWith(':')) { /* keepalive */ }
        else if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
      }
    }
  }

  private push(s: OfficeState) { this.pushes++; this.last = s; for (const fn of [...this.subs]) fn(s); }

  async getState() { const s = await this.call<OfficeState>('getState'); this.last = s; return s; }

  subscribe(fn: (s: OfficeState) => void) {
    this.subs.add(fn);
    if (!this.stop) {
      this.getState().catch(() => {}); // 상태를 미리 알아 둔다(구독자에게는 보내지 않는다)
      this.stop = this.open('/api/events',
        (e, d) => { if (e === 'state') this.push(d as OfficeState); },
        () => { const n = this.pushes; this.call<OfficeState>('getState').then(s => { if (this.pushes === n) this.push(s); }, () => {}); }, // 끊긴 동안 놓친 변경을 채운다
        () => {
          if (!this.last) return;
          const at = new Date().toTimeString().slice(0, 5);
          this.push({ ...this.last, log: [...this.last.log, { at, kind: '대화', text: DENIED }] });
        });
    }
    return () => {
      this.subs.delete(fn);
      if (!this.subs.size) { this.stop?.(); this.stop = null; }
    };
  }

  private watch(kind: 'console' | 'tool', id: string, fn: (lines: string[]) => void) {
    fn([]); // 서버의 첫 줄이 오기 전에도 "지금 버퍼"를 한 번 보낸다
    return this.open(`/api/watch?kind=${kind}&id=${encodeURIComponent(id)}`, (e, d) => { if (e === 'lines') fn(d as string[]); });
  }
  watchConsole(employeeId: string, fn: (lines: string[]) => void) { return this.watch('console', employeeId, fn); }
  watchToolLog(toolId: string, fn: (lines: string[]) => void) { return this.watch('tool', toolId, fn); }

  answer(decisionId: string, cardId: string) { return this.call<{ accepted: boolean }>('answer', decisionId, cardId); }
  answerText(decisionId: string, text: string) { return this.call<{ accepted: boolean }>('answerText', decisionId, text); }
  sendToCoordinator(text: string) { return this.call<void>('sendToCoordinator', text); }
  assignRole(employeeId: string, change: { model?: string; tool?: string }) { return this.call<void>('assignRole', employeeId, change); }
  setEmployeeTool(employeeId: string, toolId: string, allowed: boolean) { return this.call<void>('setEmployeeTool', employeeId, toolId, allowed); }
  moveEmployee(employeeId: string, roomId: RoomId) { return this.call<void>('moveEmployee', employeeId, roomId); }
  setSeat(employeeId: string, at: [number, number]) { return this.call<void>('setSeat', employeeId, at); }
  addRoom(input: Parameters<OfficeApi['addRoom']>[0]) { return this.call<RoomId>('addRoom', input); }
  resizeRoom(roomId: RoomId, size: { w?: number; h?: number }) { return this.call<void>('resizeRoom', roomId, size); }
  placeTool(toolId: string, roomId: RoomId) { return this.call<void>('placeTool', toolId, roomId); }
  movePlacement(placementId: string, at: [number, number]) { return this.call<void>('movePlacement', placementId, at); }
  unplace(placementId: string) { return this.call<void>('unplace', placementId); }
  requestInstall(toolId: string, roomId?: RoomId) { return this.call<Pending>('requestInstall', toolId, roomId); }
  requestCustomInstall(command: string) { return this.call<Pending>('requestCustomInstall', command); }
  requestStatusLine(on: boolean) { return this.call<Pending>('requestStatusLine', on); }
  requestDisconnect(toolId: string) { return this.call<Pending>('requestDisconnect', toolId); }
  requestReconnect(toolId: string) { return this.call<Pending>('requestReconnect', toolId); }
  requestDelete(toolId: string) { return this.call<Pending>('requestDelete', toolId); }
  recheckTool(toolId: string) { return this.call<void>('recheckTool', toolId); }
  setToolBins(toolId: string, bins: string[]) { return this.call<void>('setToolBins', toolId, bins); }
  requestAddEmployee(input: Parameters<OfficeApi['requestAddEmployee']>[0]) { return this.call<Pending>('requestAddEmployee', input); }
  requestRemoveEmployees(ids: string[]) { return this.call<Pending>('requestRemoveEmployees', ids); }
  requestTrustGemini() { return this.call<Pending>('requestTrustGemini'); }
  requestTrustRuntime(name: string) { return this.call<Pending>('requestTrustRuntime', name); }
  requestAddRuntime(input: Parameters<OfficeApi['requestAddRuntime']>[0]) { return this.call<Pending>('requestAddRuntime', input); }
  requestRemoveRooms(ids: RoomId[], moves: Record<string, RoomId>) { return this.call<Pending>('requestRemoveRooms', ids, moves); }
  approve(approvalId: string) { return this.call<void>('approve', approvalId); }
  setDisplayLevel(level: 1 | 2 | 3) { return this.call<void>('setDisplayLevel', level); }
  stopWork(employeeId: string) { return this.call<void>('stopWork', employeeId); }
}
