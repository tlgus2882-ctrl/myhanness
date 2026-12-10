import type { TeamSize } from './team';

export type RoomId = 'ceo' | 'advice' | 'review' | 'team-a' | 'team-b' | 'inbox' | 'server' | 'data' | 'warehouse';
export type FurnitureKind = 'cabinet' | 'phone' | 'board' | 'rack' | 'vault' | 'box';
export interface ToolEntry {
  id: string; name: string; category: 'docs' | 'chat' | 'code' | 'deploy' | 'db' | 'other';
  install: { via: 'cli' | 'mcp'; argv: string[] };
}
export interface Furniture { toolId: string; kind: FurnitureKind; room: RoomId; connected: boolean }

const BY_CATEGORY: Record<ToolEntry['category'], [FurnitureKind, RoomId]> = {
  docs: ['cabinet', 'ceo'], chat: ['phone', 'ceo'], code: ['board', 'team-a'],
  deploy: ['rack', 'server'], db: ['vault', 'data'], other: ['box', 'ceo'],
};

export function furnitureFor(tool: ToolEntry, connected: boolean): Furniture {
  const [kind, room] = BY_CATEGORY[tool.category];
  return { toolId: tool.id, kind, room: connected ? room : 'warehouse', connected };
}

export function roomsFor(size: TeamSize): RoomId[] {
  const base: RoomId[] = ['ceo', 'advice', 'review', 'team-a', 'inbox', 'server', 'data', 'warehouse'];
  return size === 'large' ? [...base.slice(0, 4), 'team-b', ...base.slice(4)] : base;
}
