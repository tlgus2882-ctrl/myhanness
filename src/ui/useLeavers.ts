import { useState } from 'react';
import type { Employee } from '../domain/team';

/** 방금 목록에서 빠진 직원을 문으로 걸어 나가는 동안만 따로 들고 있다(화면 전용, 저장 안 함) */
export function useLeavers(staff: Employee[], rects?: Record<string, unknown>): { leavers: Employee[]; gone: (id: string) => void } {
  const [prev, setPrev] = useState(staff);
  const [leavers, setLeavers] = useState<Employee[]>([]);
  if (prev !== staff) { // 렌더 중에 바꿔야 스프라이트가 한 번도 사라지지 않고 이어서 걷는다
    const ids = new Set(staff.map(e => e.id));
    const out = prev.filter(e => !ids.has(e.id) && !e.leaving && !leavers.some(l => l.id === e.id)).map((e): Employee => ({ ...e, leaving: true, at: e.home ?? e.at, activity: null })).filter(e => !rects || (e.at && rects[e.at])); // 그릴 방이 없으면 걸어 나갈 곳도 없어 gone이 안 불리니 처음부터 뺀다
    setPrev(staff);
    setLeavers([...leavers.filter(l => !ids.has(l.id)), ...out]);
  }
  return { leavers, gone: (id) => setLeavers(l => l.filter(x => x.id !== id)) };
}
