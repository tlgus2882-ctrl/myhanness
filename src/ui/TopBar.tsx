import { useEffect, useState } from 'react';
import type { OfficeApi, OfficeState } from '../app/OfficeApi';
import type { WindowSpec } from './windows';
import { meterTitle } from '../domain/usage';
import { meter } from '../domain/meters';

const clock = () => new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });

function Meter({ icon, label, used, open, title }: { icon: string; label: string; used: number | null; open?: () => void; title: string }) {
  const m = meter(used);
  return <span title={title} className={`meter ${m?.tone ?? 'ok'}`} aria-label={label} {...(m && { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': m.left, 'aria-valuetext': `${m.left}% 남음` })}>{m ? `${icon}${m.left}%` : open ? <button aria-label="상태줄 걸기 창 열기" onClick={open}>알 수 없음</button> : '알 수 없음'}</span>;
}

interface Props { api: OfficeApi; state: OfficeState; zoom: number; setZoom: (z: number) => void; speed: number; setSpeed: (s: number) => void; onGuide: () => void; open: (w: WindowSpec) => void }

export function TopBar({ api, state, zoom, setZoom, speed, setSpeed, onGuide, open }: Props) {
  const [now, setNow] = useState(clock);
  useEffect(() => { const t = setInterval(() => setNow(clock()), 60_000); return () => clearInterval(t); }, []);
  const { usage } = state;
  const first = usage.fiveHour === null ? 'fiveHour' : usage.weekly === null ? 'weekly' : 'context'; // 알 수 없는 첫 계기판만 버튼
  const go = (k: string) => (k === first ? () => open({ kind: 'statusLine' }) : undefined);
  return (
    <header className="topbar">
      <time aria-label="지금 시각" className="clock">{now}</time>
      <span className="group">
        <button className={speed === 0 ? 'on' : ''} aria-label="일시정지" title="화면 속 걷기만 멈춰요. 일은 계속돼요" aria-pressed={speed === 0} onClick={() => setSpeed(0)}>⏸</button>
        {[1, 2, 4].map((s) => <button key={s} className={s === speed ? 'on' : ''} aria-pressed={s === speed} onClick={() => setSpeed(s)}>{s}x</button>)}
      </span>
      <Meter icon="⚡" label="5시간 남은 양" used={usage.fiveHour} title={meterTitle('fiveHour', usage.fiveHour, state.usageAt ?? null, new Date())} open={go('fiveHour')} />
      <Meter icon="🗓" label="주간 남은 양" used={usage.weekly} title={meterTitle('weekly', usage.weekly, state.usageAt ?? null, new Date())} open={go('weekly')} />
      <Meter icon="🧠" label="컨텍스트 남은 양" used={usage.context} title={meterTitle('context', usage.context, state.usageAt ?? null, new Date())} open={go('context')} />
      <span className="stages">
        {state.stages.map((s) => <span key={s} className={s === state.stage ? 'now' : ''}>{s === state.stage && state.progress !== null ? `${s} ${state.progress}%` : s}</span>)}
      </span>
      <span className="spacer" />
      <select aria-label="표시 단계" value={state.displayLevel} onChange={(e) => api.setDisplayLevel(Number(e.target.value) as 1 | 2 | 3)}>
        {state.availableLevels.map((l) => <option key={l} value={l}>{l}단계</option>)}
      </select>
      <button onClick={onGuide}>가이드</button>
      <span className="group">
        <button aria-label="축소" onClick={() => setZoom(Math.max(0.5, zoom - 0.25))}>−</button>
        <span role="status" aria-label="확대 비율">{Math.round(zoom * 100)}%</span>
        <button aria-label="확대" onClick={() => setZoom(Math.min(2, zoom + 0.25))}>＋</button>
      </span>
    </header>
  );
}
