import { useState } from 'react';
import type { OfficeApi, OfficeState } from '../app/OfficeApi';
import { toolState } from '../domain/tools';
import type { WindowSpec } from './windows';

export type Tab = '도구' | '방' | '직원';
interface Props { api: OfficeApi; state: OfficeState; selectedRoom: string | null; open: (w: WindowSpec) => void; tab: Tab; setTab: (t: Tab) => void }

export function BuildMenu({ api, state, selectedRoom, open, tab, setTab }: Props) {
  const [note, setNote] = useState('');
  const room = state.rooms.find(r => r.id === selectedRoom);
  const chip = (label: string, onClick: () => void, cls = '') => <button key={label} className={`chip ${cls}`} onClick={onClick}>{label}</button>;
  const of = (s: string) => state.tools.filter(t => toolState(t.id, state.installed, state.disconnected) === s);
  const place = async (toolId: string) => {
    if (!room) return setNote('먼저 사무실에서 방을 누르세요');
    if (state.placements.some(p => p.toolId === toolId && p.room === room.id)) return setNote('이미 이 방에 있어요');
    try { await api.placeTool(toolId, room.id); setNote(''); } catch (e) { setNote(e instanceof Error ? e.message : String(e)); }
  };
  const col = (title: string, items: React.ReactNode) => <div className="col"><small>{title}</small><div className="chips">{items}</div></div>;
  return (
    <nav aria-label="건설 메뉴" className="build">
      <div className="tabs">{(['도구', '방', '직원'] as const).map(t => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === '도구' && <div className="cols">
        <p className="hint">{room ? `고른 방: ${room.name} · 도구를 누르면 여기에 놓여요` : '먼저 사무실에서 방을 누르세요'}{note && <b role="status"> {note}</b>}</p>
        {col('연결됨', of('connected').map(t => chip(`📋 ${t.name}${state.needsAuth.includes(t.id) ? ' · 인증 필요' : ''}`, () => place(t.id))))}
        {col('연결 안 됨 · 누르면 다시 연결', of('disconnected').map(t => chip(`🔌 ${t.name} · 다시 연결`, () => open({ kind: 'toolState', toolId: t.id, action: 'reconnect' }), 'off')))}
        {col('미설치 · 누르면 설치 확인 후 연결됨으로', [...of('uninstalled').map(t => chip(`⬇️ ${t.name}`, () => open({ kind: 'install', toolId: t.id }), 'off')), chip('＋ 목록에 없는 도구', () => open({ kind: 'customTool' }), 'add')])}
      </div>}
      {tab === '방' && <div className="chips">
        {([[0, '위 줄'], [1, '아래 줄']] as const).map(([row, label]) => <span key={row} className="chips"><small>{label}</small>{state.rooms.filter(r => r.row === row).map(r => chip(`${r.name} ${r.w}×${r.h}`, () => open({ kind: 'room', roomId: r.id })))}</span>)}
        {chip('＋ 방 추가', () => open({ kind: 'addRoom' }), 'add')}{chip('－ 방 제거', () => open({ kind: 'removeRooms' }), 'rm')}
      </div>}
      {tab === '직원' && <div className="chips">
        {state.staff.map(e => chip(e.name, () => open({ kind: 'employee', employeeId: e.id })))}
        <span className="chip static">워커 · 일이 생기면 저절로 들어와요</span>
        {chip('＋ 직원 추가', () => open({ kind: 'addEmployee' }), 'add')}{chip('－ 직원 제거', () => open({ kind: 'removeEmployees' }), 'rm')}{chip('＋ 다른 AI 추가', () => open({ kind: 'addRuntime' }), 'add')}
      </div>}
    </nav>
  );
}
