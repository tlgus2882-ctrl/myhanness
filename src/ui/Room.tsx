import type { ReactNode } from 'react';
import type { RoomId } from '../domain/office';

export const ROOM_TITLE: Record<RoomId, string> = {
  ceo: '코디네이터실', advice: '자문실', review: '리뷰실', 'team-a': '팀 A', 'team-b': '팀 B',
  inbox: '결재함', server: '서버실', data: '자료실', warehouse: '창고',
};

export function Room({ id, children }: { id: RoomId; children: ReactNode }) {
  return (
    <section className={`room room-${id}`} aria-label={ROOM_TITLE[id]}>
      <h2>{ROOM_TITLE[id]}</h2>
      {children}
    </section>
  );
}
