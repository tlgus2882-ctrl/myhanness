import { agentPath } from './agentFile';
import type { Room, RoomId } from './rooms';
import type { Runtime } from './runtimes';
import type { Employee, Role } from './team';

export function previewAddEmployee(input: { role: Role; name: string; model: string; room: RoomId; id: string }, rooms: Room[]): string[] {
  const roomName = rooms.find(r => r.id === input.room)?.name ?? input.room;
  return [agentPath({ id: input.id } as Employee), `---\nname: ${input.id}\nmodel: ${input.model}\n---`, `harness-team.json: ${input.name} → ${roomName}`];
}

export const previewAddRuntime = (rt: Runtime): string[] => [`harness-team.json: runtimes += ${rt.name}`, `실행: ${rt.argv.join(' ')}`];

export function previewRemoveRooms(ids: RoomId[], moves: Record<string, RoomId>, rooms: Room[], staff: Employee[]): string[] {
  const names = (rs: RoomId[]) => rs.map(id => rooms.find(r => r.id === id)?.name ?? id).join(', ');
  const moved = staff.filter(e => e.home && ids.includes(e.home));
  return [`지울 방: ${names(ids)}`, ...moved.map(e => `${e.name} → ${names([moves[e.id]])}`)];
}
