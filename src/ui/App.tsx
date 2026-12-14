import { useEffect, useState } from 'react';
import type { OfficeApi, OfficeState } from '../app/OfficeApi';
import { TopBar } from './TopBar';
import { useOffice } from './useOffice';
import { OfficeView } from './OfficeView';
import type { WindowSpec } from './windows';
import { BuildMenu, type Tab } from './BuildMenu';
import { AddRoom, RemoveRooms, RoomWindow } from './RoomWindows';
import { employeeTitle, AddEmployee, AddRuntime, EmployeeWindow, RemoveEmployees } from './StaffWindows';
import { CustomToolWindow, FurnitureWindow, InstallWindow, ToolStateWindow, TrustGeminiWindow, TrustRuntimeWindow } from './ToolWindows';
import { InboxWindow } from './InboxWindow';
import { ChatBar } from './ChatBar';
import { StatusLineWindow } from './StatusLineWindow';
import { LogWindow } from './LogWindow';
import { GuideMenu, GuideStep, SEEN_KEY, STEPS, type GuideState } from './Guide';
import { useEscape } from './escape';
import './app.css';

export function App({ api }: { api: OfficeApi }) {
  const state = useOffice(api);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<[number, number]>([0, 0]);
  const [speed, setSpeed] = useState(1);
  const [openWindow, setOpenWindow] = useState<WindowSpec | null>(null); // 한 번에 창 하나
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('도구');
  const [guide, setGuide] = useState<GuideState>(() => { try { return localStorage.getItem(SEEN_KEY) ? null : { tour: true, i: 0 }; } catch { return null; } }); // 저장소를 못 읽으면 본 걸로 친다
  const endGuide = () => { setGuide(null); try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* 저장 실패해도 닫힌다 */ } };
  useEscape(() => setSelectedRoom(null), 1, selectedRoom !== null); // 창·가이드가 위층이라 먼저 닫힌다
  const win = state ? titleOf(openWindow, state) : null;
  useEffect(() => { if (openWindow && win === undefined) setOpenWindow(null); }, [openWindow, win]); // 대상이 사라진 창은 닫는다
  if (!state) return null;
  const close = () => setOpenWindow(null);
  const openW = (w: WindowSpec) => { if (w.kind === 'room') setSelectedRoom(w.roomId); setOpenWindow(w); };
  const ctx = { api, state, onClose: close };
  return (
    <>
      <TopBar api={api} state={state} zoom={zoom} setZoom={setZoom} speed={speed} setSpeed={setSpeed} open={openW} onGuide={() => setGuide(g => (g === 'menu' ? null : 'menu'))} />
      {guide === 'menu' && <GuideMenu onClose={() => setGuide(null)} onPick={(i) => setGuide(i === 'all' ? { tour: true, i: 0 } : { tour: false, i })} />}
      {guide && guide !== 'menu' && <GuideStep key={`${guide.tour}${guide.i}`} i={guide.i} tour={guide.tour} onNext={() => setGuide({ tour: true, i: Math.min(guide.i + 1, STEPS.length - 1) })} onDone={endGuide} zoom={zoom} pan={pan} setupDone={state.setupStep === null} />}
      <main><OfficeView onPan={setPan} state={state} api={api} zoom={zoom} setZoom={setZoom} speed={speed} selectedRoom={selectedRoom} setSelectedRoom={setSelectedRoom} open={openW} /></main>
      <BuildMenu api={api} state={state} selectedRoom={selectedRoom} open={openW} tab={tab} setTab={setTab} />
      <ChatBar api={api} state={state} open={openW} />
      {openWindow?.kind === 'inbox' ? <InboxWindow api={api} state={state} onClose={close} open={openW} />
        : openWindow?.kind === 'log' ? <LogWindow state={state} onClose={close} />
        : openWindow?.kind === 'statusLine' ? <StatusLineWindow api={api} onClose={close} />
        : openWindow?.kind === 'room' && win ? <RoomWindow {...ctx} left={openWindow.left} roomId={openWindow.roomId} setSelected={setSelectedRoom} openTools={() => setTab('도구')} />
        : openWindow?.kind === 'addRoom' ? <AddRoom {...ctx} />
        : openWindow?.kind === 'removeRooms' ? <RemoveRooms {...ctx} />
        : openWindow?.kind === 'addEmployee' ? <AddEmployee {...ctx} />
        : openWindow?.kind === 'employee' && win ? <EmployeeWindow key={openWindow.employeeId} {...ctx} employeeId={openWindow.employeeId} open={openW} />
        : openWindow?.kind === 'removeEmployees' ? <RemoveEmployees key={(openWindow.ids ?? []).join()} {...ctx} ids={openWindow.ids} />
        : openWindow?.kind === 'addRuntime' ? <AddRuntime {...ctx} />
        : openWindow?.kind === 'trustGemini' ? <TrustGeminiWindow {...ctx} />
        : openWindow?.kind === 'trustRuntime' ? <TrustRuntimeWindow key={openWindow.name} {...ctx} name={openWindow.name} />
        : openWindow?.kind === 'furniture' && win ? <FurnitureWindow key={openWindow.placementId} {...ctx} left={openWindow.left} placementId={openWindow.placementId} open={openW} />
        : openWindow?.kind === 'install' ? <InstallWindow key={openWindow.toolId} {...ctx} toolId={openWindow.toolId} selectedRoom={selectedRoom} />
        : openWindow?.kind === 'toolState' ? <ToolStateWindow key={`${openWindow.toolId}:${openWindow.action}`} {...ctx} toolId={openWindow.toolId} action={openWindow.action} />
        : openWindow?.kind === 'customTool' ? <CustomToolWindow key={openWindow.request ?? ''} api={api} request={openWindow.request} onClose={close} />
        : null}
    </>
  );
}

export function titleOf(w: WindowSpec | null, s: OfficeState): { title: string } | null | undefined {
  if (!w) return null;
  const fixed: Partial<Record<WindowSpec['kind'], string>> = { inbox: '결재함', log: '기록', statusLine: '상태줄', removeEmployees: '직원 제거', addRuntime: '다른 AI 추가', trustRuntime: '프로그램 승인', trustGemini: 'Gemini 설정 승인', customTool: '목록에 없는 도구' };
  if (fixed[w.kind]) return { title: fixed[w.kind]! };
  if (w.kind === 'install') return { title: `${s.tools.find(t => t.id === w.toolId)?.name ?? w.toolId} 설치` };
  if (w.kind === 'toolState') return { title: `${s.tools.find(t => t.id === w.toolId)?.name ?? w.toolId} ${{ disconnect: '연결 끊기', reconnect: '다시 연결', delete: '삭제' }[w.action]}` };
  if (w.kind === 'room') { const r = s.rooms.find(x => x.id === w.roomId); return r && { title: `🚪 ${r.name}` }; }
  if (w.kind === 'employee') { const e = s.staff.find(x => x.id === w.employeeId); return e && { title: employeeTitle(e) }; }
  if (w.kind !== 'furniture') return null;
  const p = s.placements.find(x => x.id === w.placementId);
  return p && { title: s.tools.find(t => t.id === p.toolId)?.name ?? p.toolId };
}
