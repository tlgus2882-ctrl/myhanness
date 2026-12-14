import { useState } from 'react';
import type { OfficeApi, OfficeState } from '../app/OfficeApi';
import type { WindowSpec } from './windows';

export function ChatBar({ api, state, open }: { api: OfficeApi; state: OfficeState; open: (w: WindowSpec) => void }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [idle, setIdle] = useState(false);
  const send = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    try { const wasIdle = state.staff.find(e => e.role === 'coordinator')?.status === '대기 중';
      await api.sendToCoordinator(text.trim()); setIdle(wasIdle); setText(''); setErr(false); } catch { setErr(true); } finally { setBusy(false); }
  };
  const face = state.staff.find(e => e.role === 'coordinator')?.name ?? '코디네이터';
  return (
    <div className="chatbar">
      <span aria-hidden="true">🧑‍💼 {face}</span>
      <input placeholder="코디네이터에게 말하기…" aria-label="코디네이터에게 말하기" value={text} onChange={e => { setText(e.target.value); setErr(false); }}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) send(); }} />
      <button disabled={busy} onClick={send}>보내기</button>
      {err && <span role="alert" className="note">코디네이터에게 전하지 못했어요</span>}
      {idle && state.staff.find(e => e.role === 'coordinator')?.status === '대기 중' && <span className="note">대표 세션이 지금 쉬고 있어요. 다음에 터미널에서 말을 걸면 이 말을 함께 전할게요.</span>}
      <span className="recent">{state.log.slice(-3).map((l, i) => <span key={i} title={l.text}>{l.text}{l.waiting !== undefined && <small> {l.waiting ? '대기 중' : '전달됨'}</small>}</span>)}</span>
      <button onClick={() => open({ kind: 'log' })}>기록 크게 보기</button>
    </div>
  );
}
