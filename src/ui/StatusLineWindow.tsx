import { useState } from 'react';
import type { OfficeApi } from '../app/OfficeApi';
import { Window } from './Window';
import { RequestWindow } from './ToolWindows';

export function StatusLineWindow({ api, onClose }: { api: OfficeApi; onClose: () => void }) {
  const [on, setOn] = useState<boolean | null>(null);
  if (on !== null) return <RequestWindow key={String(on)} api={api} title="상태줄" label={on ? '상태줄 걸기' : '상태줄 끄기'} onClose={onClose} request={() => api.requestStatusLine(on)} />;
  return (
    <Window title="상태줄" onClose={onClose}>
      <p>Claude Code의 상태줄로 사용 한도를 받아요. 쓰던 상태줄은 그대로 보여요.</p>
      <div className="actions"><button onClick={() => setOn(true)}>상태줄 걸기</button><button onClick={() => setOn(false)}>상태줄 끄기</button></div>
    </Window>
  );
}
