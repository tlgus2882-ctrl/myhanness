import { useEffect, useState } from 'react';
import type { OfficeApi, OfficeState } from '../app/OfficeApi';
import type { Decision } from '../domain/decision';
import type { Employee } from '../domain/team';
import type { FurnitureKind, RoomId } from '../domain/office';
import { EmployeeView } from './EmployeeView';
import { Room } from './Room';
import { RoleDialog } from './RoleDialog';
import { ConfirmCommand, type Pending } from './ConfirmCommand';
import { Warehouse, nameOf } from './Warehouse';
import './office.css';

const LEVELS: [1 | 2 | 3, string][] = [[1, '1 단계별'], [2, '2 행동별'], [3, '3 실시간']];
const KIND_EMOJI: Record<FurnitureKind, string> = { cabinet: '🗄️', phone: '☎️', board: '📋', rack: '🖥️', vault: '🔐', box: '📦' };

// 작은 팀은 워커 전원이 팀 A. 큰 팀은 오퍼레이터 A + 워커 1·2는 팀 A, 오퍼레이터 B + 워커 3은 팀 B.
function roomOf(e: Employee): RoomId {
  if (e.role === 'coordinator') return 'ceo';
  if (e.role === 'advisor') return 'advice';
  if (e.role === 'reviewer') return 'review';
  return e.id === 'operator-b' || e.id === 'worker-3' ? 'team-b' : 'team-a';
}

function DecisionCard({ d, api, onNotice }: { d: Decision; api: OfficeApi; onNotice: (m: string) => void }) {
  return (
    <article className="decision" aria-label={`결재: ${d.question}`}>
      <p className="question">{d.question}</p>
      {d.risky && <p className="source">출처: {d.source === 'claude' ? 'Claude' : '앱'}</p>}
      <div className="cards">
        {d.cards.map(c => (
          <button key={c.id} type="button" className="card" onClick={() => api.answer(d.id, c.id).then(r => { if (!r.accepted) onNotice('이미 답한 결재예요'); }, () => onNotice('답을 보내지 못했어요'))}>
            {c.recommended && !d.risky && <span className="badge">추천</span>}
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
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [notice, setNotice] = useState('');
  const ask = (toolId: string, remove = false) =>
    (remove ? api.requestRemove(toolId) : api.requestInstall(toolId))
      .then(r => { setNotice(''); setPending({ ...r, toolId, remove }); }, () => setNotice('명령을 준비하지 못했습니다'));
  useEffect(() => {
    let live = true, pushed = false;
    api.getState().then(x => { if (live && !pushed) setS(x); }, () => setNotice('상태를 불러오지 못했어요'));
    const off = api.subscribe(x => { pushed = true; if (live) setS(x); });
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
                disabled={!s.availableLevels.includes(lv)} onChange={() => api.setDisplayLevel(lv).catch(() => setNotice('표시 단계를 바꾸지 못했어요'))} />
              {label}{!s.availableLevels.includes(lv) && ' (곧 지원)'}
            </label>
          ))}
        </fieldset>
      </header>
      <p>{open.length ? `결재함에 답할 일이 ${open.length}건 있어요` : '결재할 일이 없어요'}</p>
      <div className="floor">
        {s.rooms.map(r => (
          <Room key={r} id={r} onDropTool={r === 'warehouse' ? undefined : t => void ask(t)}>
            {r === 'inbox' ? open.map(d => <DecisionCard key={d.id} d={d} api={api} onNotice={setNotice} />)
              : (s.team?.employees.filter(e => roomOf(e) === r) ?? []).map(e => <EmployeeView key={e.id} e={e} onOpen={x => setEditing(x.id)} />)}
            {r === 'warehouse'
              ? <Warehouse items={s.furniture.filter(f => !f.connected)} onInstall={t => void ask(t)} />
              : s.furniture.filter(f => f.room === r).map(f => (
                <span key={f.toolId} className="furniture">{KIND_EMOJI[f.kind]} {nameOf(f.toolId)}
                  <button type="button" aria-label={`${f.toolId} 빼기`} onClick={() => void ask(f.toolId, true)}>×</button>
                </span>
              ))}
          </Room>
        ))}
      </div>
      {notice && <p role="alert">{notice}</p>}
      {editing && s.team?.employees.find(e => e.id === editing) && (
        <RoleDialog e={s.team.employees.find(e => e.id === editing)!} api={api} onClose={() => setEditing(null)} />
      )}
      {pending && <ConfirmCommand p={pending} api={api} onClose={() => setPending(null)} />}
    </main>
  );
}
