import { useState } from 'react';
import type { OfficeApi, OfficeState } from '../app/OfficeApi';
import { workRooms, ROOM_HINT, type RoomKind } from '../domain/rooms';
import { suggestRoom } from '../domain/team';
import { FormWindow } from './FormWindow';
import { previewRemoveRooms } from '../domain/previews';
import { Window } from './Window';

interface Ctx { api: OfficeApi; state: OfficeState; onClose: () => void }
const kinds: [RoomKind, string][] = [['general', '일반'], ['team', '팀'], ['server', '서버'], ['data', '데이터'], ['review', '검수'], ['advice', '상담']];

export function RoomWindow({ api, state, roomId, setSelected, openTools, onClose, left }: Ctx & { left?: boolean; roomId: string; setSelected: (id: string | null) => void; openTools: () => void }) {
  const room = state.rooms.find(r => r.id === roomId);
  const [err, setErr] = useState('');
  if (!room) return null;
  const size = (s: { w?: number; h?: number }) => api.resizeRoom(roomId, s).catch(e => setErr(String(e.message ?? e)));
  const staff = state.staff.filter(e => e.home === roomId).length, furn = state.placements.filter(p => p.room === roomId).length;
  return (
    <Window title={`🚪 ${room.name}`} onClose={onClose} left={left}>
      {ROOM_HINT[room.kind] && !staff && !furn && <p>{ROOM_HINT[room.kind]}</p>}
      <p>직원 {staff}명 · 가구 {furn}개</p>
      {([['가로', 'w', '4~20'], ['세로', 'h', '4~10']] as const).map(([name, k, range]) => (
        <div key={k} className="field">
          <span>{name} {room[k]} ({range})</span>
          <button aria-label={`${name} 줄이기`} onClick={() => size({ [k]: room[k] - 1 })}>−</button>
          <button aria-label={`${name} 늘리기`} onClick={() => size({ [k]: room[k] + 1 })}>＋</button>
        </div>
      ))}
      <p>{room.w}×{room.h}</p>
      {err && <p role="alert" className="note">{err}</p>}
      <div className="actions">
        <button onClick={() => { openTools(); onClose(); }}>도구 탭 열기</button>
        <button onClick={() => { setSelected(null); onClose(); }}>선택 해제</button>
      </div>
    </Window>
  );
}

export function AddRoom({ api, onClose }: Pick<Ctx, 'api' | 'onClose'>) {
  const kindName = (k: string) => kinds.find(x => x[0] === k)?.[1];
  return (
    <FormWindow title="방 추가" okLabel="방 추가" onClose={onClose}
      fields={[
        { key: 'name', label: '이름' },
        { key: 'kind', label: '종류', type: 'select', options: () => kinds.map(([value, label]) => ({ value, label })) },
        { key: 'row', label: '줄', type: 'select', options: () => [{ value: '0', label: '위 줄' }, { value: '1', label: '아래 줄' }] },
      ]}
      preview={v => [`새 방: ${v.name || '(이름 없음)'} · ${kindName(v.kind)} · ${v.row === '0' ? '위 줄' : '아래 줄'} · 8×6`]}
      onOk={async v => { await api.addRoom({ name: v.name, kind: v.kind as RoomKind, row: v.row === '0' ? 0 : 1 }); onClose(); }} />
  );
}

export function RemoveRooms({ api, state, onClose }: Ctx) {
  const [picked, setPicked] = useState<string[]>([]);
  const [step, setStep] = useState(1);
  const [moves, setMoves] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const removable = state.rooms.filter(r => !r.fixed && r.kind !== 'ceo' && r.kind !== 'inbox');
  const gone = new Set(picked), left = workRooms(state.rooms, gone);
  const hasStaff = (id: string) => state.staff.filter(e => e.home === id).length;
  const movers = state.staff.filter(e => e.home && gone.has(e.home));
  const next = () => {
    if (!picked.length) return setErr('지울 방을 골라 주세요');
    if (!left.length) return setErr('직원이 옮겨 갈 방이 남지 않아요. 모든 일하는 방을 지울 수는 없어요');
    setErr(''); setMoves(Object.fromEntries(movers.map(e => [e.id, suggestRoom(e.role, state.rooms, gone)!]))); setStep(2);
  };
  const ok = async () => { setBusy(true); try { const p = await api.requestRemoveRooms(picked, moves); await api.approve(p.approvalId); onClose(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(false); } };
  return (
    <Window title="방 제거" onClose={onClose}>
      {step === 1 ? <>
        {removable.map(r => (
          <label key={r.id} className="field"><input type="checkbox" checked={gone.has(r.id)} onChange={e => setPicked(e.target.checked ? [...picked, r.id] : picked.filter(x => x !== r.id))} />
            {r.name}{hasStaff(r.id) ? ` · 직원 ${hasStaff(r.id)}명 (다음 단계에서 갈 방을 정해요)` : ''}</label>
        ))}
        {err && <p role="alert" className="note">{err}</p>}
        <div className="actions"><button onClick={next}>선택한 방 제거</button><button onClick={onClose}>취소</button></div>
      </> : <>
        <b>정말 지울까요?</b>
        <section aria-label="바뀔 것"><b>바뀔 것</b><ul>{previewRemoveRooms(picked, moves, state.rooms, state.staff).map((l, i) => <li key={i}>{l}</li>)}</ul></section>
        <p>치워질 가구 {state.placements.filter(p => gone.has(p.room)).length}개</p>
        {movers.length > 0 && <p>직원 {movers.length}명은 어디로 갈까요?</p>}
        {movers.map(e => (
          <div key={e.id} className="field"><span>{e.name}</span>
            <select aria-label={`${e.name}이 갈 방`} value={moves[e.id]} onChange={ev => setMoves({ ...moves, [e.id]: ev.target.value })}>{left.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
        ))}
        {err && <p role="alert" className="note">{err}</p>}
        <div className="actions"><button disabled={busy} onClick={ok}>{movers.length ? '직원 옮기고 지우기' : '지우기'}</button><button onClick={onClose}>취소</button></div>
      </>}
    </Window>
  );
}
