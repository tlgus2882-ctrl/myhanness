import type { Decision } from '../domain/decision';
import type { LogEntry } from '../domain/meters';
import type { Room, RoomId, RoomKind } from '../domain/rooms';
import type { Runtime } from '../domain/runtimes';
import type { Employee, Role, TeamSize } from '../domain/team';
import type { Placement, ToolEntry } from '../domain/tools';

export interface Usage { fiveHour: number | null; weekly: number | null; context: number | null } // 쓴 %, null=알 수 없음
export interface Pending { approvalId: string; title: string; preview: string[]; warn?: string; confirm?: true } // "바뀔 것". confirm이면 화면이 체크를 받은 뒤에만 실행한다
export interface OfficeState {
  teamSize: TeamSize | null; rooms: Room[]; staff: Employee[];
  tools: ToolEntry[]; installed: string[]; disconnected: string[]; needsAuth: string[]; /* 저장하지 않는다 */ placements: Placement[];
  runtimes: Runtime[]; trustedRuntimes: { name: string; argv: string[] }[]; /* 이 컴퓨터에서 승인한 것. 저장하지 않는다 */ trustedGemini: string | null; /* 승인한 Gemini 설정 지문. 저장하지 않는다 */ decisions: Decision[]; setupStep: number | null; // null = 끝남
  stage: string; stages: string[]; progress: number | null; usage: Usage; usageAt?: string | null; /* 사용량을 받은 시각(ISO) */ contextAt?: string | null; /* 컨텍스트만 따로 받은 시각 */
  displayLevel: 1 | 2 | 3; availableLevels: (1 | 2 | 3)[]; log: LogEntry[];
}
/**
 * UI가 쓰는 유일한 포트. 오류는 reject된 Promise로 알린다.
 * 확인이 필요한 변경은 request* → Pending(바뀔 것 미리보기) → approve(id) 두 단계다.
 * subscribe는 현재 상태를 보내지 않는다: 호출자가 getState로 먼저 읽고,
 * push가 이미 온 뒤에 도착한 getState 결과는 무시해야 한다.
 */
export interface OfficeApi {
  getState(): Promise<OfficeState>; subscribe(fn: (s: OfficeState) => void): () => void;
  answer(decisionId: string, cardId: string): Promise<{ accepted: boolean }>;
  answerText(decisionId: string, text: string): Promise<{ accepted: boolean }>;
  sendToCoordinator(text: string): Promise<void>; // 못 전하면 reject(이유)
  // 구독하자마자 지금까지 쌓인 줄을 한 번 보낸다(subscribe와 다르다).
  watchConsole(employeeId: string, fn: (lines: string[]) => void): () => void;
  watchToolLog(toolId: string, fn: (lines: string[]) => void): () => void;
  assignRole(employeeId: string, change: { model?: string; tool?: string }): Promise<void>;
  setEmployeeTool(employeeId: string, toolId: string, allowed: boolean): Promise<void>; // limitTools 아닌 프로그램이면 reject
  moveEmployee(employeeId: string, roomId: RoomId): Promise<void>; // canMove false면 reject
  setSeat(employeeId: string, at: [number, number]): Promise<void>; // at = 책상이 있는 방 왼쪽 위 기준 칸
  addRoom(input: { name: string; kind: RoomKind; row: 0 | 1 }): Promise<RoomId>;
  resizeRoom(roomId: RoomId, size: { w?: number; h?: number }): Promise<void>;
  placeTool(toolId: string, roomId: RoomId): Promise<void>; // 연결됨만. 같은 방에 이미 있으면 reject
  movePlacement(placementId: string, at: [number, number]): Promise<void>; // at = 방 왼쪽 위 기준 칸
  unplace(placementId: string): Promise<void>;
  requestInstall(toolId: string, roomId?: RoomId): Promise<Pending>; // context7 버전 확인 불가면 reject
  requestCustomInstall(command: string): Promise<Pending>; // parseInstall 실패·이름 중복이면 reject
  requestStatusLine(on: boolean): Promise<Pending>; // 상태줄 걸기/끄기. 걸 수 없는 환경이면 reject
  requestDisconnect(toolId: string): Promise<Pending>; requestReconnect(toolId: string): Promise<Pending>;
  requestDelete(toolId: string): Promise<Pending>;
  recheckTool(toolId: string): Promise<void>; // MCP 도구의 인증 상태를 다시 읽는다. MCP가 아니면 reject
  setToolBins(toolId: string, bins: string[]): Promise<void>; // 직접 추가한 CLI의 실행 명령 이름. 아니면 reject
  requestAddEmployee(input: { role: Role; name: string; tool: string; model: string; room: RoomId }): Promise<Pending>;
  requestRemoveEmployees(ids: string[]): Promise<Pending>;
  requestAddRuntime(input: { name: string; cmd: string; signal: 'json' | 'text'; models: string }): Promise<Pending>;
  requestTrustGemini(): Promise<Pending>; // 살펴볼 설정이 없거나 막혔거나 이미 승인했으면 reject
  requestTrustRuntime(name: string): Promise<Pending>; // 없는 이름·이미 승인했으면 reject
  requestRemoveRooms(ids: RoomId[], moves: Record<string, RoomId>): Promise<Pending>;
  approve(approvalId: string): Promise<void>; // 모르는 id·재사용 id는 reject
  setDisplayLevel(level: 1 | 2 | 3): Promise<void>;
  stopWork(employeeId: string): Promise<void>; // 일하지 않는 직원이면 아무 일도 없다
}
