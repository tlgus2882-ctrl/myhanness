import { useEffect, useState } from 'react';
import type { OfficeApi, OfficeState } from '../app/OfficeApi';
import { TopBar } from './TopBar';
import { Window } from './Window';
import { useOffice } from './useOffice';
import { OfficeView } from './OfficeView';
import type { WindowSpec } from './windows';
import './app.css';

export function App({ api }: { api: OfficeApi }) {
  const state = useOffice(api);
  const [zoom, setZoom] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [openWindow, setOpenWindow] = useState<WindowSpec | null>(null); // 한 번에 창 하나
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null);
  useEffect(() => { // Esc: 열린 창이 없을 때만 방 선택 해제 (창은 Window가 닫는다)
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !openWindow) setSelectedRoom(null); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [openWindow]);
  if (!state) return null;
  const close = () => setOpenWindow(null);
  const win = titleOf(openWindow, state);
  return (
    <>
      <TopBar api={api} state={state} zoom={zoom} setZoom={setZoom} speed={speed} setSpeed={setSpeed} onGuide={() => setOpenWindow({ kind: 'guide' })} />
      <main><OfficeView state={state} api={api} zoom={zoom} setZoom={setZoom} speed={speed} selectedRoom={selectedRoom} setSelectedRoom={setSelectedRoom} open={setOpenWindow} /></main>
      {win && <Window title={win.title} onClose={close}><p>준비 중</p></Window>}
    </>
  );
}

function titleOf(w: WindowSpec | null, s: OfficeState): { title: string } | null | undefined {
  if (!w) return null;
  if (w.kind === 'guide') return { title: '가이드' };
  if (w.kind === 'room') { const r = s.rooms.find(x => x.id === w.roomId); return r && { title: `🚪 ${r.name}` }; }
  if (w.kind === 'employee') { const e = s.staff.find(x => x.id === w.employeeId); return e && { title: e.name }; }
  const p = s.placements.find(x => x.id === w.placementId);
  return p && { title: s.tools.find(t => t.id === p.toolId)?.name ?? p.toolId };
}
