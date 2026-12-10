import { useEffect, useState } from 'react';
import type { OfficeApi, OfficeState } from '../app/OfficeApi';
import type { Decision } from '../domain/decision';
import type { Employee } from '../domain/team';
import type { RoomId } from '../domain/office';
import { EmployeeView } from './EmployeeView';
import { Room } from './Room';
import './office.css';

const LEVELS: [1 | 2 | 3, string][] = [[1, '1 단계별'], [2, '2 행동별'], [3, '3 실시간']];
const KIND_EMOJI = { cabinet: '🗄️', phone: '☎️', board: '📋', rack: '🖥️', vault: '🔐', box: '📦' };

// 작은 팀은 워커 전원이 팀 A. 큰 팀은 오퍼레이터 A + 워커 1·2는 팀 A, 오퍼레이터 B + 워커 3은 팀 B.
function roomOf(e: Employee): RoomId {
  if (e.role === 'coordinator') return 'ceo';
  if (e.role === 'advisor') return 'advice';
  if (e.role === 'reviewer') return 'review';
  return e.id === 'operator-b' || e.id === 'worker-3' ? 'team-b' : 'team-a';
}

function DecisionCard({ d, api }: { d: Decision; api: OfficeApi }) {
  return (
    <article className="decision" aria-label={`결재: ${d.question}`}>
      <p className="question">{d.question}</p>
      {d.risky && <p className="source">출처: {d.source === 'claude' ? 'Claude' : '앱'}</p>}
      <div className="cards">
        {d.cards.map(c => (
          <button key={c.id} type="button" className="card" onClick={() => void api.answer(d.id, c.id)}>
            {c.recommended && <span className="badge">추천</span>}
            <strong>{c.label}</strong>
            {c.detail && <small>{c.detail}</small>}
          </button>
        ))}
      </div>
    </article>
  );
}

export function Office({ api }: { api: OfficeApi }) {
  const [s, setS] = useState<OfficeState | null>(null);
  useEffect(() => {
    let live = true;
    void api.getState().then(x => live && setS(x));
    const off = api.subscribe(x => live && setS(x));
    return () => { live = false; off(); };
  }, [api]);
  if (!s) return <p>불러오는 중…</p>;
  const open = s.decisions.filter(d => d.status === 'open');
  return (
    <main className="office">
      <header className="topbar">
        <div className="title">myhanness · {s.team ? (s.team.size === 'large' ? '큰 구성' : '작은 구성') : '구성 미정'} · 단계: {s.stage}</div>
        <ol className="stages" aria-label="진행 단계">
          {s.stages.map(st => (
            <li key={st} className={st === s.stage ? 'current' : ''} aria-current={st === s.stage ? 'step' : undefined}>{st}</li>
          ))}
        </ol>
        <fieldset className="levels">
          <legend>표시 단계</legend>
          {LEVELS.map(([lv, label]) => (
            <label key={lv}>
              <input type="radio" name="level" checked={s.displayLevel === lv}
                disabled={!s.availableLevels.includes(lv)} onChange={() => void api.setDisplayLevel(lv)} />
              {label}
            </label>
          ))}
        </fieldset>
      </header>
      <div className="floor">
        {s.rooms.map(r => (
          <Room key={r} id={r}>
            {r === 'inbox' ? open.map(d => <DecisionCard key={d.id} d={d} api={api} />)
              : (s.team?.employees.filter(e => roomOf(e) === r) ?? []).map(e => <EmployeeView key={e.id} e={e} />)}
            {s.furniture.filter(f => f.room === r).map(f => (
              <span key={f.toolId} className="furniture">{KIND_EMOJI[f.kind]} {f.toolId}</span>
            ))}
          </Room>
        ))}
      </div>
    </main>
  );
}
