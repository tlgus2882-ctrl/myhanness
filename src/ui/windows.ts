export type WindowSpec =
  | { kind: 'guide' } | { kind: 'inbox' } | { kind: 'log' }
  | { kind: 'room'; roomId: string }
  | { kind: 'employee'; employeeId: string }
  | { kind: 'furniture'; placementId: string }
  | { kind: 'addRoom' } | { kind: 'removeRooms' } | { kind: 'addEmployee' } | { kind: 'removeEmployees'; ids?: string[] } | { kind: 'addRuntime' }
  | { kind: 'install'; toolId: string }
  | { kind: 'customTool'; request?: string }
  | { kind: 'toolState'; toolId: string; action: 'disconnect' | 'reconnect' | 'delete' };
