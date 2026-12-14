import { useState } from 'react';
import type { OfficeApi, OfficeState } from '../app/OfficeApi';
import { Window } from './Window';
import type { WindowSpec } from './windows';

interface Props { api: OfficeApi; state: OfficeState; onClose: () => void; open: (w: WindowSpec) => void }

export function InboxWindow({ api, state, onClose, open }: Props) {
  const d = state.decisions[0];
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({ id: '', v: '' }); // 결재마다 새로: 다른 결재의 글·알림은 보이지 않는다
  const [lateId, setLateId] = useState('');
  const [err, setErr] = useState('');
  const text = draft.id === d?.id ? draft.v : '', late = !!d && lateId === d.id;
  const setText = (v: string) => setDraft({ id: d?.id ?? '', v });
  const run = async (f: () => Promise<{ accepted: boolean }>, after?: () => void) => {
    setBusy(true); setErr('');
    try { const r = await f(); setLateId(r.accepted ? '' : d?.id ?? ''); if (r.accepted) { setText(''); after?.(); } } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  return (
    <Window title="결재함" onClose={onClose}>
      {state.setupStep !== null && <p className="note">시작 설정 {state.setupStep + 1}/6</p>}
      {err && <p role="alert" className="note">{err}</p>}
      {late && <p role="alert" className="note">이미 답했어요</p>}
      {!d ? <p>{state.setupStep === null ? '시작 설정을 마쳤어요. 결재할 것이 생기면 여기에 올라와요.' : '결재할 것이 없어요'}</p> : (
        <div key={d.id}>
          <p><b>{d.question}</b></p>
          {d.movedToChat && <p className="note">채팅에서 답하는 중이에요. 여기서 답하면 받은 편지함으로 보내요.</p>}
          {d.cards.map(c => (
            <button key={c.id} className="card" disabled={busy}
              onClick={() => run(() => api.answer(d.id, c.id), () => { if (d.toolRequest && c.id === 'add') open({ kind: 'customTool', request: d.toolRequest }); if (d.runtimeTrust && c.id === 'open') open({ kind: 'trustRuntime', name: d.runtimeTrust }); if (d.geminiTrust && c.id === 'open') open({ kind: 'trustGemini' }); })}>
              <b>{c.label}</b>{c.recommended && !d.risky && <span className="badge"> 추천</span>}
              {c.detail && <span className="detail">{c.detail}</span>}
            </button>
          ))}
          {/* 예전 카드는 글로 답해도 유지로 처리돼 답이 무시되니 입력칸을 숨긴다 */}
          {!d.legacySetup && <div className="field">
            <input aria-label="직접 답하기" value={text} onChange={e => setText(e.target.value)} />
            <button disabled={busy || !text.trim()} onClick={() => run(() => api.answerText(d.id, text.trim()))}>답 적기</button>
          </div>}
        </div>
      )}
    </Window>
  );
}
