import { useState } from 'react';
import type { OfficeApi, OfficeState } from '../app/OfficeApi';
import type { WindowSpec } from './windows';

export function ChatBar({ api, state, open }: { api: OfficeApi; state: OfficeState; open: (w: WindowSpec) => void }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    try { await api.sendToCoordinator(text.trim()); setText(''); setErr(false); } catch { setErr(true); } finally { setBusy(false); }
  };
  const face = state.staff.find(e => e.role === 'coordinator')?.name ?? '코디네이터';
  return (
    <div className="chatbar">
      <span aria-hidden="true">🧑‍💼 {face}</span>
      <input placeholder="코디네이터에게 말하기…" aria-label="코디네이터에게 말하기" value={text} onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) send(); }} />
      <button disabled={busy} onClick={send}>보내기</button>
      {err && <span role="alert" className="note">코디네이터에게 전하지 못했어요</span>}
      <span className="recent">{state.log.slice(-3).map((l, i) => <span key={i}>{l.text}</span>)}</span>
      <button onClick={() => open({ kind: 'log' })}>기록 크게 보기</button>
    </div>
  );
}
