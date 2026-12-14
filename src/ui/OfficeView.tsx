import { ROLE_KO } from '../domain/team';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { OfficeApi, OfficeState } from '../app/OfficeApi';
import { clampIn, layoutRooms, seatIn, ROOM_HINT, type Rect } from '../domain/rooms';
import { toolState } from '../domain/tools';
import { useLeavers } from './useLeavers';
import { CELL, Item, Sprite } from './Sprite';
import type { WindowSpec } from './windows';

interface Props {
  onPan?: (pan: P) => void;
  state: OfficeState; api: OfficeApi; zoom: number; setZoom: (z: number) => void; speed: number;
  selectedRoom: string | null; setSelectedRoom: (id: string | null) => void; open: (w: WindowSpec) => void;
}
type P = [number, number];
const clampZoom = (z: number) => Math.min(2, Math.max(0.5, z));
const pressable = (t: EventTarget | null) => t instanceof Element && t.matches('button, a[href], select, summary, [role=button], input[type=checkbox], input[type=radio]');
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** 오른쪽 절반에서 누르면 창을 왼쪽에 띄워 누른 곳을 가리지 않는다 */
const onRight = (e: { clientX: number }) => e.clientX > window.innerWidth / 2;

export function OfficeView({ state, api, zoom, setZoom, onPan, speed, selectedRoom, setSelectedRoom, open }: Props) {
  const lay = useMemo(() => layoutRooms(state.rooms), [state.rooms]);
  const { rects, corridor } = lay, mid = corridor.y + corridor.h / 2;
  const box = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState<P>([0, 0]);
  useEffect(() => { onPan?.(pan); }, [pan, onPan]); // 가이드 스포트라이트가 이동을 따라가게
  const zoomRef = useRef(zoom); zoomRef.current = zoom;
  const viaTab = useRef(false); // 마지막 입력이 Tab 키면 키보드 사용자: 스페이스바는 포커스된 조작 요소를 누른다(다시 그려져도 유지)

  useEffect(() => { // 스페이스바: 50%로 사무실 전체를 가운데에
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Tab') viaTab.current = true;
      if (e.key !== ' ' || typing(e.target) || (viaTab.current && pressable(e.target)) || (e.target instanceof Element && e.target.closest('[role=dialog],[role=menu]'))) return;
      e.preventDefault(); // 포커스된 버튼이 같이 눌리지 않게
      const r = box.current?.getBoundingClientRect();
      setZoom(0.5);
      setPan([((r?.width ?? 0) - lay.width * CELL * 0.5) / 2, ((r?.height ?? 0) - lay.height * CELL * 0.5) / 2]);
    };
    const ptr = () => { viaTab.current = false; };
    window.addEventListener('keydown', h); window.addEventListener('pointerdown', ptr, true);
    return () => { window.removeEventListener('keydown', h); window.removeEventListener('pointerdown', ptr, true); };
  }, [lay, setZoom]);

  const floorDown = (e: React.PointerEvent) => { // 빈 바닥 끌기 = 이동, 그냥 누르기 = 선택 해제
    if (e.target !== e.currentTarget && !(e.target as HTMLElement).classList.contains('world')) return;
    const [sx, sy, p0] = [e.clientX, e.clientY, pan];
    let moved = false;
    const move = (ev: PointerEvent) => { moved ||= Math.hypot(ev.clientX - sx, ev.clientY - sy) >= 3; if (moved) setPan([p0[0] + ev.clientX - sx, p0[1] + ev.clientY - sy]); };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); if (!moved) setSelectedRoom(null); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };

  const byAt = (room: string) => state.staff.filter(e => e.at === room);
  const byHome = (room: string) => state.staff.filter(e => e.home === room);
  // seat·at은 방 왼쪽 위 기준 칸. 방이 바뀌어도 방 안에 남도록 그릴 때 더하고 자른다
  const abs = (rect: Rect, [x, y]: P): P => clampIn(rect, [rect.x + x, rect.y + y]);
  const rel = (rect: Rect, p: P): P => [p[0] - rect.x, p[1] - rect.y];
  const deskP = (e: Employee2, rect: Rect): P => e.seat ? abs(rect, e.seat) : seatIn(rect, byHome(e.home!).indexOf(e));
  const doorY = (r: Rect) => (r.y < mid ? r.y + r.h : r.y);
  const stand = (e: Employee2): P => {
    const r = rects[e.at!];
    if (e.leaving) return [r.door, doorY(r)];
    return e.at === e.home ? deskP(e, r) : seatIn(r, byAt(e.at!).indexOf(e));
  };
  const { leavers, gone } = useLeavers(state.staff, rects);
  const desked = state.staff.filter(e => e.home && rects[e.home]);
  const nameOf = (id: string) => state.tools.find(t => t.id === id)?.name ?? id;

  return (
    <div ref={box} className="office" onWheel={(e) => setZoom(clampZoom(zoomRef.current * (e.deltaY < 0 ? 1.1 : 1 / 1.1)))} onPointerDown={floorDown}>
      <div className="world" style={{ width: lay.width * CELL, height: lay.height * CELL, transform: `translate(${pan[0]}px, ${pan[1]}px) scale(${zoom})` }}>
        {state.rooms.map(room => {
          const r = rects[room.id];
          return (
            <section key={room.id} aria-label={room.name} data-room={room.id} className={`room ${room.kind}${selectedRoom === room.id ? ' sel' : ''}`}
              style={{ left: r.x * CELL, top: r.y * CELL, width: r.w * CELL, height: r.h * CELL }} tabIndex={0}
              onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); setSelectedRoom(room.id); } }}
              onClick={() => setSelectedRoom(selectedRoom === room.id ? null : room.id)}
              onDoubleClick={(e) => { setSelectedRoom(room.id); open({ kind: 'room', roomId: room.id, ...(onRight(e) && { left: true as const }) }); }}>
              <span className="room-name">{room.name}</span>
              {ROOM_HINT[room.kind] && r.w >= 4 && r.h >= 3 && !state.staff.some(e => e.home === room.id) && !state.placements.some(x => x.room === room.id) && <span className="room-hint" aria-hidden="true">{ROOM_HINT[room.kind]}</span>}
              {room.kind === 'inbox' && (
                <button className="mailbox" onClick={(e) => { e.stopPropagation(); open({ kind: 'inbox' }); }} onDoubleClick={(e) => e.stopPropagation()}>
                  📮 결재함, 결재 {state.decisions.length}건{state.decisions.length > 0 && <span className="badge-n" aria-hidden="true">{state.decisions.length}</span>}
                </button>
              )}
              <span className="door" style={{ left: (r.door - r.x) * CELL - CELL / 2, [r.y < mid ? 'bottom' : 'top']: -3 }} />
            </section>
          );
        })}
        {desked.map(e => (
          <Item key={`desk-${e.id}`} className={`desk${e.role === 'coordinator' ? ' coordinator' : ''}`} label={`책상 (${ROLE_KO[e.role]}${desked.filter(o => o.role === e.role).length > 1 ? ` ${desked.filter(o => o.role === e.role).indexOf(e) + 1}` : ''})`} p={deskP(e, rects[e.home!])} rect={rects[e.home!]} zoom={zoom}
            onDrop={(p) => api.setSeat(e.id, rel(rects[e.home!], p))}>{e.role === 'coordinator' ? <span className="nameplate">코디네이터</span> : <span />}</Item>
        ))}
        {state.placements.filter(p => rects[p.room]).map(pl => {
          const r = rects[pl.room], off = toolState(pl.toolId, state.installed, state.disconnected) !== 'connected';
          const idx = state.placements.filter(x => x.room === pl.room).indexOf(pl);
          return (
            <Item key={pl.id} className={`furniture${off ? ' off' : ''}`} label={`${nameOf(pl.toolId)} 가구, ${off ? '연결 안 됨' : state.needsAuth.includes(pl.toolId) ? '인증 필요' : '연결됨'}`}
              p={pl.at ? abs(r, pl.at) : [r.x + r.w - 1.5 - (idx % 3) * 1.6, r.y + r.h - 1.2 - Math.floor(idx / 3) * 1.4]} rect={r} zoom={zoom}
              onClick={(e) => open({ kind: 'furniture', placementId: pl.id, ...(onRight(e) && { left: true as const }) })} onDrop={(p) => api.movePlacement(pl.id, rel(r, p))}>
              {nameOf(pl.toolId)}{off ? ' (연결 안 됨)' : ''}
            </Item>
          );
        })}
        {[...state.staff, ...leavers].filter(e => e.at && rects[e.at]).map(e => (
          <Sprite key={e.id} e={e} p={stand(e)} rects={rects} mid={mid} speed={speed} level={state.displayLevel}
            onClick={leavers.includes(e) ? undefined : () => open({ kind: 'employee', employeeId: e.id })} onGone={() => gone(e.id)} />
        ))}
      </div>
    </div>
  );
}
type Employee2 = OfficeState['staff'][number];
