import { ROLE_KO, type Employee, type Role } from './team';

// tools를 적으면 기본 도구가 빠지므로 함께 적는다(스파이크 07)
const FULL = 'Read, Grep, Glob, Edit, Write, Bash', READ_ONLY = 'Read, Grep, Glob, Bash';
const BASE_TOOLS: Record<Role, string> = { coordinator: FULL, worker: FULL, operator: FULL, reviewer: READ_ONLY, advisor: READ_ONLY };

export const agentPath = (e: Employee) => `.claude/agents/${e.id}.md`;

export function agentMarkdown(e: Employee, limitTools: boolean): string {
  const tools = [BASE_TOOLS[e.role], ...e.tools.map(id => `mcp__${id}`)].join(', ');
  return ['---', `name: ${e.id}`, `description: ${e.name} (${ROLE_KO[e.role]}, 하네스 오피스가 만듦)`, `model: ${e.model.toLowerCase()}`,
    ...(limitTools ? [`tools: ${tools}`] : []), '---', `당신은 ${ROLE_KO[e.role]} ${e.name}입니다.`, ''].join('\n');
}
