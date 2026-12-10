import { useState } from 'react';
import type { OfficeApi, OfficeState } from '../app/OfficeApi';
import { Window } from './Window';
import type { WindowSpec } from './windows';

interface Props { api: OfficeApi; state: OfficeState; onClose: () => void; open: (w: WindowSpec) => void }

export function InboxWindow({ api, state, onClose, open }: Props) {
  const d = state.decisions[0];
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [late, setLate] = useState(false);
  const run = async (f: () => Promise<{ accepted: boolean }>, after?: () => void) => {
    setBusy(true);
    try { const r = await f(); setLate(!r.accepted); if (r.accepted) { setText(''); after?.(); } } finally { setBusy(false); }
  };
  return (
    <Window title="결재함" onClose={onClose}>
      {state.setupStep !== null && <p className="note">시작 설정 {state.setupStep + 1}/6</p>}
      {late && <p role="alert" className="note">이미 답했어요</p>}
      {!d ? <p>결재할 것이 없어요</p> : (
        <div key={d.id}>
          <p><b>{d.question}</b></p>
          {d.cards.map(c => (
            <button key={c.id} className="card" disabled={busy}
              onClick={() => run(() => api.answer(d.id, c.id), () => { if (d.toolRequest && c.label === '직접 추가 창 열기') open({ kind: 'customTool', request: d.toolRequest }); })}>
              <b>{c.label}</b>{c.recommended && !d.risky && <span className="badge"> 추천</span>}
              {c.detail && <span className="detail">{c.detail}</span>}
            </button>
          ))}
          <div className="field">
            <input aria-label="직접 답하기" value={text} onChange={e => setText(e.target.value)} />
            <button disabled={busy || !text.trim()} onClick={() => run(() => api.answerText(d.id, text.trim()))}>답 적기</button>
          </div>
        </div>
      )}
    </Window>
  );
}
