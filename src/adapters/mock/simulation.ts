import type { OfficeState } from '../../app/OfficeApi';
import { createDecision } from '../../domain/decision';
import { workRooms, type RoomId } from '../../domain/rooms';
import { ACTIVITY_ICON, type Activity, type Employee } from '../../domain/team';

/**
 * rng 값 구간 (tick 한 번에 위에서 아래 순서로 값을 하나씩 쓴다)
 *  1. 워커 입장: 워커 0명이면 무조건, 3명 미만이면 r < 0.5
 *  2. 워커마다(일하는 중일 때):  r < 0.12 일 끝(done) · < 0.25 상담 방으로 · < 0.35 리뷰 방으로
 *                               ≥ 0.8 이고 자리 밖이면 제자리로 · 그 밖은 think/read/code/test 중 고름
 *  3. 직원 활동: r < 0.5 이면 일 없는 직원 하나(다음 r로 고름)의 활동을 바꾸고 콘솔 줄을 더함
 *  4. 도구 기록: r < 0.3 이면 연결된 도구 하나(다음 r로 고름)에 기록
 *  5. 도구 요청: r > 0.9 이고 열린 도구 요청이 없고 일하는 워커가 있으면 결재를 올림
 */
export interface Ctx { rng: () => number; minutes: number; nextWorker: number; nextRequest: number; mcp: string[]; limitTools: boolean }
export interface Step { patch: Partial<OfficeState>; lines: [key: string, line: string][]; nextWorker: number; nextRequest: number }

const WORK: Activity[] = ['think', 'read', 'code', 'test'];
const LABEL: Record<Activity, string> = { think: '생각', read: '읽기', code: '코딩', test: '테스트', review: '리뷰', ask: '질문', done: '완료', fail: '문제' };
const TOOLS_ASKED = ['ripgrep', 'jq', 'fd'];

export function step(s: OfficeState, c: Ctx): Step {
  const r = c.rng, lines: Step['lines'] = [];
  let staff = s.staff.filter(e => !e.leaving), progress = s.progress, decisions = s.decisions;
  let { nextWorker, nextRequest } = c;
  const rooms = workRooms(s.rooms);
  // 방문 중인 방이 지워졌으면 집으로(집도 없으면 첫 일하는 방)
  const has = (id: RoomId | null) => !!id && s.rooms.some(x => x.id === id);
  staff = staff.map(e => (e.at && !has(e.at) ? { ...e, at: has(e.home) ? e.home : rooms[0]?.id ?? null } : e));
  const put = (e: Employee, text: string) => lines.push([`c:${e.id}`, text]);
  const edit = (id: string, f: Partial<Employee>) => { staff = staff.map(e => (e.id === id ? { ...e, ...f } : e)); };
  const roomOf = (role: Employee['role']): RoomId => staff.find(e => e.role === role && e.at && rooms.some(x => x.id === e.at))?.at ?? 'ceo';

  // 1. 입장
  const workers = () => staff.filter(e => e.role === 'worker');
  const homes = rooms.filter(x => x.kind === 'team'), homeIds = (homes.length ? homes : rooms.filter(x => x.id !== 'ceo' && x.id !== 'inbox'));
  if (workers().length < 3 && homeIds.length && (workers().length === 0 || r() < 0.5)) {
    const n = ++nextWorker, home = homeIds[n % homeIds.length].id;
    staff = [...staff, { id: `worker-${n}`, role: 'worker', name: `워커 ${n}`, tool: 'Claude Code', model: 'Sonnet', status: '대기 중', home, at: home, activity: 'think', tools: c.limitTools ? c.mcp : [] }];
  }

  // 2. 워커 일과
  const asked = decisions.some(d => d.toolRequest && d.status === 'open');
  for (const w of workers()) {
    if (w.activity === 'done') { edit(w.id, { leaving: true, at: w.home }); continue; }
    if (w.activity === 'ask') { if (!asked) edit(w.id, { activity: 'think' }); continue; }
    const v = r(), home = w.at === w.home;
    if (v < 0.12) {
      edit(w.id, { activity: 'done', at: w.home });
      if (progress !== null) progress = Math.min(100, progress + 10);
      put(w, `단계 완료: ${s.stage}`);
    } else if (v < 0.25 && home) { edit(w.id, { at: roomOf('advisor'), activity: 'think' }); put(w, '이슈 상담하러 이동'); }
    else if (v < 0.35 && home) { edit(w.id, { at: roomOf('reviewer'), activity: 'review' }); put(w, '이슈 리뷰 요청'); }
    else if (v >= 0.8 && !home) edit(w.id, { at: w.home, activity: 'code' });
    else { const a = WORK[Math.floor(v * 10) % WORK.length]; edit(w.id, { activity: a }); put(w, `${ACTIVITY_ICON[a]} ${LABEL[a]} 중`); }
  }

  // 3. 일 없는 직원 활동
  if (r() < 0.5) {
    const idle = staff.filter(e => e.role !== 'worker' && e.role !== 'coordinator' && (e.activity === null || WORK.includes(e.activity)));
    if (idle.length) {
      const e = idle[Math.floor(r() * idle.length) % idle.length], a = WORK[Math.floor(r() * 4) % 4];
      edit(e.id, { activity: a });
      put(e, `${ACTIVITY_ICON[a]} ${LABEL[a]} 중`);
      put(e, `단계: ${s.stage}`);
    }
  }

  // 4. 도구 기록
  if (r() < 0.3 && c.mcp.length) lines.push([`t:${c.mcp[Math.floor(r() * c.mcp.length) % c.mcp.length]}`, `호출 ${new Date().toTimeString().slice(0, 8)}`]);

  // 5. 도구 요청
  const first = workers().find(w => !w.leaving && w.activity !== 'done');
  if (r() > 0.9 && first && !decisions.some(d => d.toolRequest && d.status === 'open')) {
    const tool = TOOLS_ASKED[nextRequest % TOOLS_ASKED.length];
    decisions = [...decisions, createDecision({
      id: `tool-request-${++nextRequest}`, question: `${first.name}가 목록에 없는 도구 ${tool}이(가) 필요하대요`, risky: true, source: 'claude', toolRequest: tool,
      cards: [{ id: 'add', label: '직접 추가 창 열기' }, { id: 'deny', label: '안 써요' }],
    })];
    edit(first.id, { activity: 'ask' });
  }

  const inc = Math.max(1, Math.ceil(c.minutes / 30)), up = (v: number | null) => (v === null ? null : Math.min(100, v + inc));
  const usage = { fiveHour: up(s.usage.fiveHour), weekly: up(s.usage.weekly), context: up(s.usage.context) };
  const keep = ([k, l]: [string, string]) => !k.startsWith('c:') || s.displayLevel !== 1 || /이슈|단계/.test(l);
  return { patch: { staff, progress, decisions, usage }, lines: lines.filter(keep), nextWorker, nextRequest };
}
