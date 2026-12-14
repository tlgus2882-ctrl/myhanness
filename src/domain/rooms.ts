export type RoomId = string;
export type RoomKind = 'ceo' | 'inbox' | 'advice' | 'review' | 'team' | 'server' | 'data' | 'general';
export interface Room { id: RoomId; name: string; kind: RoomKind; row: 0 | 1; w: number; h: number; fixed?: boolean }
export interface Rect { x: number; y: number; w: number; h: number; door: number }

export const DEFAULT_ROOMS: Room[] = [
  { id: 'ceo', name: '대표실', kind: 'ceo', row: 0, w: 8, h: 6, fixed: true },
  { id: 'advice', name: '상담실', kind: 'advice', row: 0, w: 7, h: 6 },
  { id: 'review', name: '검수실', kind: 'review', row: 0, w: 9, h: 6 },
  { id: 'inbox', name: '결재함', kind: 'inbox', row: 0, w: 7, h: 6, fixed: true },
  { id: 'teamA', name: 'A팀', kind: 'team', row: 1, w: 12, h: 7 },
  { id: 'teamB', name: 'B팀', kind: 'team', row: 1, w: 10, h: 7 },
  { id: 'server', name: '서버실', kind: 'server', row: 1, w: 6, h: 7 },
  { id: 'data', name: '데이터실', kind: 'data', row: 1, w: 6, h: 7 },
];

const CORRIDOR_H = 2.2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function layoutRooms(rooms: Room[]) {
  const rects: Record<RoomId, Rect> = {};
  const rowRooms = (row: 0 | 1) => rooms.filter(r => r.row === row);
  const rowH = (row: 0 | 1) => Math.max(0, ...rowRooms(row).map(r => r.h));
  const corridor = { y: 1 + rowH(0) + 1, h: CORRIDOR_H };
  const bottomY = corridor.y + corridor.h + 1;
  let width = 0;
  for (const row of [0, 1] as const) {
    let x = 1;
    for (const r of rowRooms(row)) {
      const y = row === 0 ? 1 + rowH(0) - r.h : bottomY;
      rects[r.id] = { x, y, w: r.w, h: r.h, door: x + Math.floor(r.w / 2) };
      x += r.w + 1;
    }
    width = Math.max(width, x);
  }
  return { rects, corridor, width, height: bottomY + rowH(1) + 1 };
}

export function resizeRoom(room: Room, size: { w?: number; h?: number }): Room {
  return {
    ...room,
    w: clamp(size.w ?? room.w, 4, 20),
    h: clamp(size.h ?? room.h, 4, 10),
  };
}

export function addRoom(rooms: Room[], input: { name: string; kind: RoomKind; row: 0 | 1 }): Room[] {
  const name = input.name.trim();
  if (!name || name.length > 12) throw new Error('방 이름은 1~12자로 지어 주세요');
  let base = name.toLowerCase().replace(/\s+/g, '-');
  if (base in Object.prototype) base = 'room-' + base; // constructor 등이 rects[id]를 깨지 않게
  let id = base;
  for (let n = 2; rooms.some(r => r.id === id); n++) id = `${base}${n}`;
  return [...rooms, { id, name, kind: input.kind, row: input.row, w: 8, h: 6 }];
}

export function workRooms(rooms: Room[], except?: Set<RoomId>): Room[] {
  return rooms.filter(r => r.kind !== 'ceo' && r.kind !== 'inbox' && !except?.has(r.id));
}

export function removeRooms(
  rooms: Room[], ids: RoomId[], staffHomes: Record<string, RoomId>, moves: Record<string, RoomId>,
): Room[] {
  if (rooms.some(r => ids.includes(r.id) && r.fixed)) throw new Error('고정된 방은 지울 수 없어요');
  const left = workRooms(rooms, new Set(ids));
  if (!left.length) throw new Error('직원이 옮겨 갈 방이 남지 않아요');
  for (const [staff, home] of Object.entries(staffHomes)) {
    if (ids.includes(home) && !left.some(r => r.id === moves[staff])) throw new Error(`${staff}가 갈 방을 정해 주세요`);
  }
  return rooms.filter(r => !ids.includes(r.id));
}

export function route(fromRect: Rect | null, toRect: Rect, corridorMid: number, target: [number, number]): [number, number][] {
  if (fromRect && fromRect.x === toRect.x && fromRect.y === toRect.y) return [target];
  // 위 줄 방은 아랫변, 아래 줄 방은 윗변에 문이 있다
  const doorY = (r: Rect) => (r.y < corridorMid ? r.y + r.h : r.y);
  const out: [number, number][] = fromRect ? [[fromRect.door, doorY(fromRect)], [fromRect.door, corridorMid]] : [];
  return [...out, [toRect.door, corridorMid], [toRect.door, doorY(toRect)], target];
}

export function clampIn(rect: Rect, p: [number, number]): [number, number] {
  return [clamp(p[0], rect.x, rect.x + rect.w), clamp(p[1], rect.y, rect.y + rect.h)];
}

export function seatIn(rect: Rect, index: number): [number, number] {
  const cols = Math.max(1, Math.floor((rect.w - 1) / 3));
  return clampIn(rect, [rect.x + 1.5 + (index % cols) * 3, rect.y + 1.5 + Math.floor(index / cols) * 3]);
}

export const ROOM_HINT: Partial<Record<RoomKind, string>> = {
  advice: '어드바이저가 일하는 방', review: '리뷰어가 결과물을 검사하는 방', team: '워커가 일하는 방',
  server: '배포·서버 도구를 두는 방', data: 'DB·데이터 도구를 두는 방', general: '자유롭게 쓰는 방',
};
