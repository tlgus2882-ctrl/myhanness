import { ALLOWLIST } from '../domain/allowlist';
import type { Furniture } from '../domain/office';

export const nameOf = (toolId: string) => ALLOWLIST.find(t => t.id === toolId)?.name ?? toolId;

export function Warehouse({ items, onInstall }: { items: Furniture[]; onInstall: (toolId: string) => void }) {
  return (
    <>
      {items.map(f => (
        <button key={f.toolId} type="button" className="furniture" draggable
          onDragStart={e => e.dataTransfer.setData('text/plain', f.toolId)} onClick={() => onInstall(f.toolId)}>
          {nameOf(f.toolId)} 들이기
        </button>
      ))}
      <button type="button" disabled>직접 추가</button>
    </>
  );
}
