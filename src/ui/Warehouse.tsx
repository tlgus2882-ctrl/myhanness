import type { Furniture } from '../domain/office';

const LABEL: Record<string, string> = {
  github: 'GitHub', vercel: 'Vercel', supabase: 'Supabase', notion: 'Notion', slack: 'Slack', context7: 'Context7', serena: 'Serena',
};

export function Warehouse({ items, onInstall }: { items: Furniture[]; onInstall: (toolId: string) => void }) {
  return (
    <>
      {items.map(f => (
        <button key={f.toolId} type="button" className="furniture" draggable
          onDragStart={e => e.dataTransfer.setData('text/plain', f.toolId)} onClick={() => onInstall(f.toolId)}>
          {LABEL[f.toolId] ?? f.toolId} 들이기
        </button>
      ))}
      <button type="button" disabled>직접 추가</button>
    </>
  );
}
