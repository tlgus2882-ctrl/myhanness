import { useState } from 'react';
import type { OfficeState } from '../app/OfficeApi';
import { filterLog } from '../domain/meters';
import { Window } from './Window';

const KINDS = ['전체', '결재', '도구', '직원', '대화'] as const;

export function LogWindow({ state, onClose }: { state: OfficeState; onClose: () => void }) {
  const [kind, setKind] = useState<(typeof KINDS)[number]>('전체');
  const [q, setQ] = useState('');
  return (
    <Window title="기록" onClose={onClose}>
      <div className="actions">{KINDS.map(k => <button key={k} aria-pressed={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k}</button>)}</div>
      <div className="field"><input aria-label="기록 검색" value={q} onChange={e => setQ(e.target.value)} /></div>
      <ul>{filterLog(state.log, kind, q).map((l, i) => <li key={i}>[{l.kind}] {l.text}{l.waiting !== undefined && ` ${l.waiting ? '대기 중' : '전달됨'}`}</li>)}</ul>
    </Window>
  );
}
