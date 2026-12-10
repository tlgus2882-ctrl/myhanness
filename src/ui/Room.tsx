import type { ReactNode } from 'react';
import type { RoomId } from '../domain/office';

export const ROOM_TITLE: Record<RoomId, string> = {
  ceo: '대표실', advice: '상담실', review: '검수실', 'team-a': 'A팀', 'team-b': 'B팀',
  inbox: '결재함', server: '서버실', data: '데이터실', warehouse: '창고',
};

export function Room({ id, children, onDropTool }: { id: RoomId; children: ReactNode; onDropTool?: (toolId: string) => void }) {
  return (
    <section className={`room room-${id}`} aria-label={ROOM_TITLE[id]}
      onDragOver={e => e.preventDefault()}
      onDrop={e => { const t = e.dataTransfer.getData('text/plain'); if (t) onDropTool?.(t); }}>
      <h2>{ROOM_TITLE[id]}</h2>
      {children}
    </section>
  );
}
