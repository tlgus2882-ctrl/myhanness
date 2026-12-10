export type TeamSize = 'small' | 'large';
export type Role = 'coordinator' | 'operator' | 'worker' | 'advisor' | 'reviewer';
export type Model = 'opus' | 'sonnet' | 'haiku';
export type Tool = 'claude-code' | 'codex';
export interface Employee { id: string; role: Role; name: string; model: Model; tool: Tool; status: string; issue?: number }
export interface Team { size: TeamSize; employees: Employee[] }

const emp = (id: string, role: Role, name: string, model: Model = 'sonnet'): Employee =>
  ({ id, role, name, model, tool: 'claude-code', status: '대기 중' });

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
