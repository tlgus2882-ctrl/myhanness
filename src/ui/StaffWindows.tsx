import type { OfficeApi, OfficeState } from '../app/OfficeApi';
import { workRooms } from '../domain/rooms';
import { suggestRoom, type Role } from '../domain/team';
import { FormWindow, type Field } from './FormWindow';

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
      preview={v => [`${v.name || '(이름 없음)'} (${ROLE_LABEL[v.role as Role]}) · ${v.tool} / ${v.model} · ${roomName(v.room)}`]}
      onOk={async v => { const p = await api.requestAddEmployee({ role: v.role as Role, name: v.name, tool: v.tool, model: v.model, room: v.room }); await api.approve(p.approvalId); onClose(); }} />
  );
}
