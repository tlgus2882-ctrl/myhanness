export type WindowSpec =
  | { kind: 'inbox' } | { kind: 'log' } | { kind: 'statusLine' }
  | { kind: 'room'; roomId: string; left?: true }
  | { kind: 'employee'; employeeId: string }
  | { kind: 'furniture'; placementId: string; left?: true }
  | { kind: 'addRoom' } | { kind: 'removeRooms' } | { kind: 'addEmployee' } | { kind: 'removeEmployees'; ids?: string[] } | { kind: 'addRuntime' } | { kind: 'trustRuntime'; name: string } | { kind: 'trustGemini' }
  | { kind: 'install'; toolId: string }
  | { kind: 'customTool'; request?: string }
  | { kind: 'toolState'; toolId: string; action: 'disconnect' | 'reconnect' | 'delete' };
