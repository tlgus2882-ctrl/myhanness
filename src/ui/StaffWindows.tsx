import { useEffect, useState } from 'react';
import type { OfficeApi, OfficeState, Pending } from '../app/OfficeApi';
import { toolState } from '../domain/tools';
import { Window } from './Window';
import { Confirm } from './ToolWindows';
import { THEME } from './theme';
import type { WindowSpec } from './windows';
import { workRooms } from '../domain/rooms';
import { canMove, removable, suggestRoom, ROLE_DESC, ROLE_KO, type Role } from '../domain/team';
import { FormWindow, type Field } from './FormWindow';
import { previewAddEmployee, previewAddRuntime } from '../domain/previews';

const ADD = '__add';
export const ROLE_LABEL: Partial<Record<Role, string>> = { reviewer: '리뷰어', advisor: '어드바이저', operator: '오퍼레이터' };

export function AddEmployee({ api, state, onClose }: { api: OfficeApi; state: OfficeState; onClose: () => void }) {
  const roomOptions = (v: Record<string, string>) => {
    const sug = suggestRoom(v.role as Role, state.rooms);
    const rooms = workRooms(state.rooms).map(r => ({ value: r.id, label: r.id === sug ? `${r.name} (역할에 맞는 방)` : r.name }));
    return [...rooms.filter(r => r.value === sug), ...rooms.filter(r => r.value !== sug)];
  };
  const fields: Field[] = [
    { key: 'role', label: '역할', type: 'select', options: () => Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label: label! })) },
    { key: 'name', label: '이름' },
    { key: 'tool', label: 'AI 프로그램', type: 'select', options: () => state.runtimes.map(r => ({ value: r.name, label: r.name })) },
    { key: 'model', label: 'AI 모델', type: 'select', dep: 'tool', reset: true, options: v => (state.runtimes.find(r => r.name === v.tool)?.models ?? []).map(m => ({ value: m, label: m })) },
    { key: 'room', label: '들어갈 방', type: 'select', dep: 'role', reset: true, options: roomOptions },
  ];
  const roomName = (id: string) => state.rooms.find(r => r.id === id)?.name ?? id;
  return (
    <FormWindow title="직원 추가" fields={fields} okLabel="직원 추가" onClose={onClose}
      preview={v => [`${v.name || '(이름 없음)'} (${ROLE_LABEL[v.role as Role]}) · ${v.tool} / ${v.model} · ${roomName(v.room)}`, ...previewAddEmployee({ role: v.role as Role, name: v.name, model: v.model, room: v.room, id: '(새 id)' }, state.rooms)]}
      onOk={async v => { const p = await api.requestAddEmployee({ role: v.role as Role, name: v.name, tool: v.tool, model: v.model, room: v.room }); await api.approve(p.approvalId); onClose(); }} />
  );
}

export { ROLE_KO };
export const employeeTitle = (e: { name: string; role: Role }) => e.name === ROLE_KO[e.role] ? e.name : `${e.name} · ${ROLE_KO[e.role]}`;

export function AddRuntime({ api, onClose }: { api: OfficeApi; onClose: () => void }) {
  const fields: Field[] = [
    { key: 'name', label: '이름' },
    { key: 'cmd', label: '명령', hint: '대화 없이 한 번 실행하는 명령' },
    { key: 'signal', label: '진행 신호', type: 'select', options: () => [{ value: 'json', label: 'json' }, { value: 'text', label: 'text' }] },
    { key: 'models', label: '모델', hint: '쉼표로 구분, 비워도 돼요' },
  ];
  return (
    <FormWindow title="다른 AI 추가" fields={fields} okLabel="확인" onClose={onClose} warn="로그인과 API 키는 그 프로그램에서 직접 설정해요 · 대화 없이 그 프로그램의 기본 권한으로 돌아요"
      preview={v => [`${v.name || '(이름 없음)'} · ${v.cmd || '(명령 없음)'} · 진행 신호 ${v.signal}`, ...previewAddRuntime({ name: v.name || '(이름 없음)', argv: (v.cmd.trim() || '(명령 없음)').split(/\s+/), models: [], signal: v.signal as 'json' | 'text', limitTools: false })]}
      onOk={async v => { const p = await api.requestAddRuntime({ name: v.name, cmd: v.cmd, signal: v.signal as 'json' | 'text', models: v.models }); await api.approve(p.approvalId); onClose(); }} />
  );
}

export function EmployeeWindow({ api, state, employeeId, open, onClose }: { api: OfficeApi; state: OfficeState; employeeId: string; open: (w: WindowSpec) => void; onClose: () => void }) {
  const e = state.staff.find(x => x.id === employeeId);
  const [lines, setLines] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [applying, setApplying] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => api.watchConsole(employeeId, setLines), [api, employeeId]);
  if (!e) return null;
  const run = (p: Promise<void>) => p.then(() => setErr(''), x => setErr(x instanceof Error ? x.message : String(x)));
  const lock = (p: Promise<void>) => { setBusy(true); return run(p).finally(() => setBusy(false)); }; // 방·프로그램·모델은 한 번에 하나만 바꾼다
  const setTool = (toolId: string, on: boolean) => {
    setApplying(a => [...a, toolId]);
    void run(api.setEmployeeTool(e.id, toolId, on)).finally(() => setApplying(a => a.filter(i => i !== toolId)));
  };
  const rt = state.runtimes.find(r => r.name === e.tool);
  const group = (st: 'connected' | 'disconnected' | 'uninstalled') => state.tools.filter(t => toolState(t.id, state.installed, state.disconnected) === st);
  const noLimit = rt && !rt.limitTools;
  const pickTool = (name: string) => {
    if (name === ADD) return open({ kind: 'addRuntime' });
    void lock(api.assignRole(e.id, { tool: name, model: state.runtimes.find(r => r.name === name)?.models[0] }));
  };
  return (
    <Window title={employeeTitle(e)} onClose={onClose}>
      <p>{ROLE_DESC[e.role]}</p>
      <p>지금: {e.status}{e.working && <> <button onClick={() => void run(api.stopWork(e.id))}>일 멈추기</button></>}</p>
      {canMove(e)
        ? <div className="field"><label htmlFor="emp-room">일하는 방</label>
          <select id="emp-room" value={e.home ?? ''} disabled={busy} onChange={x => void lock(api.moveEmployee(e.id, x.target.value))}>
            {e.home === null && <option value="">(없음)</option>}
            {workRooms(state.rooms).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select></div>
        : <p>{e.role === 'coordinator' ? '코디네이터는 대표실에서 일해요' : '워커는 일이 끝나면 떠나서 방을 옮기지 않아요'}</p>}
      <b>어떤 AI로 일할까요</b>
      <div className="field"><label htmlFor="emp-tool">AI 프로그램</label>
        <select id="emp-tool" value={e.tool} disabled={busy} onChange={x => pickTool(x.target.value)}>
          {state.runtimes.map(r => <option key={r.name} value={r.name}>{r.name}</option>)}<option value={ADD}>＋ 다른 AI 추가…</option>
        </select></div>
      <div className="field"><label htmlFor="emp-model">AI 모델</label>
        <select id="emp-model" value={e.model} disabled={busy} onChange={x => void lock(api.assignRole(e.id, { model: x.target.value }))}>
          {(rt?.models ?? [e.model]).map(m => <option key={m} value={m}>{m}</option>)}
        </select></div>
      {err && <p role="alert" className="note">{err}</p>}
      <section aria-label="쓸 수 있는 도구 (MCP·CLI)"><b>쓸 수 있는 도구 (MCP·CLI)</b>
        {!noLimit && <p className="note">모든 직원은 기본으로 Read·Grep·Glob·Bash를 써요(리뷰어 포함). 코드 직원은 Edit·Write도 써요</p>}
        <p>연결됨</p>
        {noLimit && <p className="note">{e.tool}는 직원별 도구 제한을 지원하지 않아요</p>}
        {group('connected').map(t => t.install.via === 'mcp'
          ? <div key={t.id}><label><input type="checkbox" disabled={noLimit || applying.includes(t.id)} checked={e.tools.includes(t.id)} onChange={x => setTool(t.id, x.target.checked)} /> {t.name}</label>{applying.includes(t.id) && <span className="note" role="status"> 적용 중…</span>}</div>
          : <div key={t.id}>{t.name} · Bash로 사용</div>)}
        <p>연결 안 됨</p>
        {group('disconnected').map(t => <div key={t.id}>{t.name} <button onClick={() => open({ kind: 'toolState', toolId: t.id, action: 'reconnect' })}>다시 연결</button></div>)}
        <p>미설치</p>
        {group('uninstalled').map(t => <div key={t.id}>{t.name} <button onClick={() => open({ kind: 'install', toolId: t.id })}>설치하기</button></div>)}
      </section>
      <div role="log" aria-label="콘솔" style={{ color: THEME.overlayText, background: THEME.meterBg, padding: 6, maxHeight: 120, overflow: 'auto' }}>
        {lines.map((l, i) => <div key={i}>{l}</div>)}
      </div>
      {removable([e]).length > 0 && <div className="actions"><button onClick={() => open({ kind: 'removeEmployees', ids: [e.id] })}>이 직원 내보내기…</button></div>}
    </Window>
  );
}

export function RemoveEmployees({ api, state, ids, onClose }: { api: OfficeApi; state: OfficeState; ids?: string[]; onClose: () => void }) {
  const [sel, setSel] = useState<string[]>(ids ?? []);
  const [p, setP] = useState<Pending | null>(null);
  const [err, setErr] = useState('');
  const ask = (list: string[]) => api.requestRemoveEmployees(list).then(setP, x => setErr(x instanceof Error ? x.message : String(x)));
  useEffect(() => { if (ids) void ask(ids); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!p) return (
    <Window title="직원 제거" onClose={onClose}>
      {removable(state.staff).map(e => (
        <div key={e.id}><label><input type="checkbox" checked={sel.includes(e.id)} onChange={x => setSel(s => x.target.checked ? [...s, e.id] : s.filter(i => i !== e.id))} /> {e.name} ({ROLE_KO[e.role]})</label></div>
      ))}
      {err && <p role="alert" className="note">{err}</p>}
      <div className="actions"><button disabled={!sel.length} onClick={() => void ask(sel)}>선택한 직원 제거</button><button onClick={onClose}>취소</button></div>
    </Window>
  );
  const gone = state.staff.filter(e => sel.includes(e.id));
  const left = state.staff.filter(e => !sel.includes(e.id));
  const working = gone.filter(e => e.activity !== null && e.activity !== 'done' && e.activity !== 'fail');
  return (
    <Window title="직원 제거" onClose={onClose}>
      <b>정말 내보낼까요?</b>
      <p>지울 파일</p><pre style={{ color: THEME.ink, background: THEME.paper, padding: 6, whiteSpace: 'pre-wrap' }}>{p.preview.join('\n')}</pre>
      {working.length > 0 && <p className="note">{working.map(e => e.name).join(', ')}: 지금 일하는 중이에요. 내보내면 하던 일이 멈춰요</p>}
      {!left.some(e => e.role === 'reviewer') && gone.some(e => e.role === 'reviewer') && <p>리뷰 요청은 코디네이터가 받아요</p>}
      {!left.some(e => e.role === 'advisor') && gone.some(e => e.role === 'advisor') && <p>상담 요청은 코디네이터가 받아요</p>}
      {p.warn && <p className="note">{p.warn}</p>}
      <Confirm key={p.approvalId} label="내보내기" run={() => api.approve(p.approvalId)} onClose={onClose} retry={() => api.requestRemoveEmployees(sel).then(setP)} />
    </Window>
  );
}
