export type WindowSpec =
  | { kind: 'guide' }
  | { kind: 'room'; roomId: string }
  | { kind: 'employee'; employeeId: string }
  | { kind: 'furniture'; placementId: string };
