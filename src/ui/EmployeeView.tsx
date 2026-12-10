import type { Employee, Model, Tool } from '../domain/team';

const EMOJI: Record<Employee['role'], string> = {
  coordinator: '🧑‍💼', operator: '🧑‍🔧', worker: '🧑‍💻', advisor: '🧙', reviewer: '🕵️',
};
const MODEL: Record<Model, string> = { opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku' };
const TOOL: Record<Tool, string> = { 'claude-code': 'Claude Code', codex: 'Codex' };

export function EmployeeView({ e, onOpen }: { e: Employee; onOpen: (e: Employee) => void }) {
  return (
    <button type="button" className="employee" data-testid="employee" onClick={() => onOpen(e)}>
      <span className="emoji" aria-hidden="true">{EMOJI[e.role]}</span>
      <span className="name">{e.name}</span>
      <span className="meta">{MODEL[e.model]} · {TOOL[e.tool]}</span>
      <span className="bubble">{e.status}{e.issue ? ` #${e.issue}` : ''}</span>
    </button>
  );
}
