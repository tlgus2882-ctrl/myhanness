import type { Decision } from '../domain/decision';
import type { Furniture, RoomId } from '../domain/office';
import type { Model, Team, Tool } from '../domain/team';

export interface OfficeState {
  team: Team | null; rooms: RoomId[]; furniture: Furniture[]; decisions: Decision[];
  stage: string; stages: string[]; displayLevel: 1 | 2 | 3; availableLevels: (1 | 2 | 3)[];
}
export interface OfficeApi {
  getState(): Promise<OfficeState>;
  subscribe(fn: (s: OfficeState) => void): () => void;
  answer(decisionId: string, cardId: string): Promise<{ accepted: boolean }>;
  assignRole(employeeId: string, change: { model?: Model; tool?: Tool }): Promise<void>;
  requestInstall(toolId: string): Promise<{ approvalId: string; argv: string[] }>;
  approveInstall(approvalId: string): Promise<void>; // 모르는 approvalId면 reject
  requestRemove(toolId: string): Promise<{ approvalId: string; argv: string[] }>;
  setDisplayLevel(level: 1 | 2 | 3): Promise<void>; // availableLevels 밖이면 reject
}
