export type TeamSize = 'small' | 'large';
export type Role = 'coordinator' | 'operator' | 'worker' | 'advisor' | 'reviewer';
export const ROLE_KO: Record<Role, string> = { coordinator: '코디네이터', operator: '오퍼레이터', worker: '워커', advisor: '어드바이저', reviewer: '리뷰어' };
import { workRooms, type Room, type RoomId } from './rooms';

export type Model = string;
export type Tool = string;
export type Activity = 'think' | 'read' | 'code' | 'test' | 'review' | 'ask' | 'done' | 'fail';
export const ACTIVITY_ICON: Record<Activity, string> = { think: '💡', read: '📖', code: '⌨️', test: '🧪', review: '🔍', ask: '❓', done: '✅', fail: '⚠️' };
export interface Employee {
  id: string; role: Role; name: string; model: Model; tool: Tool; status: string; issue?: number;
  home: RoomId | null; at: RoomId | null; activity: Activity | null; tools: string[]; seat?: [number, number]; leaving?: boolean; working?: boolean;
}
export interface Team { size: TeamSize; employees: Employee[] }

const emp = (id: string, role: Role, name: string, model: Model = 'sonnet'): Employee =>
  ({ id, role, name, model, tool: 'claude-code', status: '대기 중', home: null, at: null, activity: null, tools: [] });

export function createTeam(size: TeamSize): Team {
  const large = size === 'large';
  const employees: Employee[] = [
    emp('coordinator', 'coordinator', '코디네이터'),
    ...(large ? [emp('operator-a', 'operator', '오퍼레이터 A'), emp('operator-b', 'operator', '오퍼레이터 B')] : []),
    ...Array.from({ length: large ? 3 : 2 }, (_, i) => emp(`worker-${i + 1}`, 'worker', `워커 ${i + 1}`)),
    emp('advisor', 'advisor', '어드바이저', 'opus'),
    emp('reviewer-security', 'reviewer', '보안 리뷰어'),
    emp('reviewer-design', 'reviewer', '디자이너 리뷰어'),
  ];
  return { size, employees };
}

export function assignRole(team: Team, employeeId: string, change: { model?: Model; tool?: Tool }): Team {
  if (!team.employees.some(e => e.id === employeeId)) throw new Error(`없는 직원: ${employeeId}`);
  return { ...team, employees: team.employees.map(e => (e.id === employeeId ? { ...e, ...Object.fromEntries(Object.entries(change).filter(([, v]) => v !== undefined)) } : e)) };
}

const HOME: Record<string, RoomId> = { coordinator: 'ceo', advisor: 'advice', 'operator-a': 'teamA', 'operator-b': 'teamB' };

export function createStaff(size: TeamSize): Employee[] {
  return createTeam(size).employees.filter(e => e.role !== 'worker').map(e => {
    const home = HOME[e.id] ?? (e.role === 'reviewer' ? 'review' : null);
    return { ...e, tool: 'Claude Code', model: e.model === 'opus' ? 'Opus' : 'Sonnet', home, at: home };
  });
}

export function suggestRoom(role: Role, rooms: Room[], except?: Set<RoomId>): RoomId | undefined {
  const ok = workRooms(rooms, except);
  const has = (id: RoomId) => ok.some(r => r.id === id);
  const pref = role === 'reviewer' ? ['review'] : role === 'advisor' ? ['advice'] : role === 'operator' ? ['teamB', 'teamA'] : [];
  return pref.find(has) ?? ok.find(r => r.kind === 'team')?.id ?? ok[0]?.id;
}

export const canMove = (e: Employee) => e.role !== 'coordinator' && e.role !== 'worker';
export const removable = (staff: Employee[]) => staff.filter(e => canMove(e) && !e.leaving);

export const ROLE_DESC: Record<Role, string> = {
  coordinator: '내 말을 받아 직원들에게 일을 나눠 줘요', operator: '워커 여럿에게 일을 나눠 맡기고 챙겨요',
  worker: '코드를 쓰고 고쳐요. 일이 생기면 들어와요', advisor: '어려운 판단을 도와요', reviewer: '결과물을 보고 문제를 찾아요',
};
