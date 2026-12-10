import type { Decision } from '../domain/decision';
import type { Furniture, RoomId } from '../domain/office';
import type { Model, Team, Tool } from '../domain/team';

export interface OfficeState {
  team: Team | null; rooms: RoomId[]; furniture: Furniture[]; decisions: Decision[];
  stage: string; stages: string[]; displayLevel: 1 | 2 | 3; availableLevels: (1 | 2 | 3)[];
}
/**
 * UI가 쓰는 유일한 포트. 오류는 reject된 Promise로 알린다.
 * 어댑터가 가드 규칙(checkInstall / assertWritable / mergeDeny)을 직접 적용하며,
 * 설치 검사에 걸리면 requestInstall이 그 이유(reason)로 reject한다.
 * subscribe는 현재 상태를 보내지 않는다: 호출자가 getState로 먼저 읽고,
 * push가 이미 온 뒤에 도착한 getState 결과는 무시해야 한다.
 */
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
