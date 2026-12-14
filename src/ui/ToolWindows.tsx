import { useEffect, useRef, useState } from 'react';
import type { OfficeApi, OfficeState, Pending } from '../app/OfficeApi';
import { parseInstall, toolState } from '../domain/tools';
import { Window } from './Window';
import { THEME } from './theme';

interface Ctx { api: OfficeApi; state: OfficeState; onClose: () => void }
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const preStyle = { color: THEME.ink, background: THEME.paper, padding: 6, whiteSpace: 'pre-wrap' } as const;

/** 확인 버튼 하나 + 취소. 끝날 때까지 버튼을 잠근다 (실패하면 다시 풀린다). */
export function Confirm({ label, run, onClose, disabled, retry }: { label: string; run: () => Promise<void>; onClose: () => void; disabled?: boolean; retry?: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => { setBusy(true); try { await run(); onClose(); } catch (e) { setErr(msg(e)); setBusy(false); } };
  // 실패한 승인은 버려졌으니 같은 승인으로 다시 누르지 않고 새로 요청한다
  const again = async () => { setBusy(true); setErr(''); try { await retry!(); } catch (e) { setErr(msg(e)); setBusy(false); } };
  return (
    <>
      {err && <p role="alert" className="note">{err}</p>}
      <div className="actions">{retry && err ? <button disabled={busy} onClick={again}>다시 요청</button> : <button disabled={busy || disabled} onClick={go}>{label}</button>}<button onClick={onClose}>취소</button></div>
    </>
  );
}

function PendingView({ p }: { p: Pending }) {
  return <><pre style={preStyle}>{p.preview.join('\n')}</pre>{p.warn && <p className="note">{p.warn}</p>}</>;
}

/** confirm 결재는 체크 전엔 실행이 잠긴다. approvalId로 key를 걸어 다시 요청하면 체크도 처음부터다 */
function PendingConfirm({ p, ...rest }: { p: Pending; label: string; run: () => Promise<void>; onClose: () => void; retry: () => Promise<void> }) {
  const [checked, setChecked] = useState(false);
  return <>
    {p.confirm && <label><input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} /> 명령을 직접 확인했어요</label>}
    <Confirm {...rest} disabled={!!p.confirm && !checked} />
  </>;
}

/** 요청(request)을 열 때 한 번 보내고, 미리보기를 보여 준 뒤 확인하면 approve 한다. */
export function RequestWindow({ api, title, request, label, onClose, intro }: { api: OfficeApi; title: string; request: () => Promise<Pending>; label: string; onClose: () => void; intro?: React.ReactNode }) {
  const [p, setP] = useState<Pending | null>(null);
  const [err, setErr] = useState('');
  const req = useRef(request); req.current = request;
  useEffect(() => { let live = true; req.current().then(x => live && setP(x), e => live && setErr(msg(e))); return () => { live = false; }; }, []);
  return (
    <Window title={title} onClose={onClose} focusKey={p?.approvalId ?? err} focusDialog={!!(p || err)}>
      {intro}
      {p && <PendingView p={p} />}
      {err && <p role="alert" className="note">{err}</p>}
      {p ? <PendingConfirm key={p.approvalId} p={p} label={label} run={() => api.approve(p.approvalId)} onClose={onClose} retry={async () => setP(await req.current())} />
        : <div className="actions"><button onClick={onClose}>{err ? '닫기' : '취소'}</button></div>}
    </Window>
  );
}

const nameOf = (s: OfficeState, id: string) => s.tools.find(t => t.id === id)?.name ?? id;

export function InstallWindow({ api, state, toolId, selectedRoom, onClose }: Ctx & { toolId: string; selectedRoom: string | null }) {
  const room = selectedRoom && (state.rooms.find(r => r.id === selectedRoom)?.name ?? selectedRoom);
  return <RequestWindow api={api} title={`${nameOf(state, toolId)} 설치`} label="실행" onClose={onClose} intro={room && <p className="note">놓을 방: {room} (창을 연 뒤 고른 방은 반영되지 않아요)</p>} request={() => api.requestInstall(toolId, selectedRoom ?? undefined)} />;
}

export function TrustGeminiWindow({ api, onClose }: Ctx) {
  return <RequestWindow api={api} title="Gemini 설정 승인" label="실행" onClose={onClose} request={() => api.requestTrustGemini()} />;
}
export function TrustRuntimeWindow({ api, name, onClose }: Ctx & { name: string }) {
  return <RequestWindow api={api} title="프로그램 승인" label="실행" onClose={onClose} request={() => api.requestTrustRuntime(name)} />;
}

const STATE = { disconnect: ['연결 끊기', 'requestDisconnect'], reconnect: ['다시 연결', 'requestReconnect'], delete: ['삭제', 'requestDelete'] } as const;
export function ToolStateWindow({ api, state, toolId, action, onClose }: Ctx & { toolId: string; action: keyof typeof STATE }) {
  const [label, fn] = STATE[action];
  return <RequestWindow api={api} title={`${nameOf(state, toolId)} ${label}`} label={label} onClose={onClose} request={() => api[fn](toolId)} />;
}

export function FurnitureWindow({ api, state, placementId, open, onClose, left }: Ctx & { left?: boolean; placementId: string; open: (w: { kind: 'toolState'; toolId: string; action: 'disconnect' | 'reconnect' | 'delete' }) => void }) {
  const pl = state.placements.find(p => p.id === placementId);
  const [lines, setLines] = useState<string[]>([]);
  const toolId = pl?.toolId, level = state.displayLevel;
  useEffect(() => { if (!toolId || level < 2) return; return api.watchToolLog(toolId, setLines); }, [api, toolId, level]);
  const [busy, setBusy] = useState(false);
  const [bin, setBin] = useState('');
  const [binErr, setBinErr] = useState('');
  const [unplaceErr, setUnplaceErr] = useState('');
  const [rechecking, setRechecking] = useState(false);
  const [recheckErr, setRecheckErr] = useState(false);
  if (!pl) return null;
  const tool = state.tools.find(t => t.id === pl.toolId);
  const on = toolState(pl.toolId, state.installed, state.disconnected) === 'connected';
  const auth = state.needsAuth.includes(pl.toolId);
  const name = nameOf(state, pl.toolId), room = state.rooms.find(r => r.id === pl.room)?.name ?? pl.room;
  const go = (action: 'disconnect' | 'reconnect' | 'delete') => open({ kind: 'toolState', toolId: pl.toolId, action });
  return (
    <Window title={`🪑 ${name} · ${room}`} onClose={onClose} left={left}>
      <p>지금: {on && auth ? '인증 필요' : on ? '연결됨' : '연결 안 됨'}</p>
      {on && auth && <>
        <p className="note">Claude Code에서 /mcp를 열어 로그인하세요</p>
        <button disabled={rechecking} onClick={() => { setRechecking(true); setRecheckErr(false); api.recheckTool(pl.toolId).catch(() => setRecheckErr(true)).finally(() => setRechecking(false)); }}>다시 확인</button>
        {recheckErr && <p role="alert" className="note">상태를 확인하지 못했어요</p>}
      </>}
      <div role="log" aria-label="기록">
        {level < 2 ? <p>표시 단계 2 이상에서 보여요</p> : lines.length ? lines.map((l, i) => <div key={i}>{l}</div>) : <p>아직 기록이 없어요</p>}
      </div>
      {tool?.custom && tool.install.via === 'cli' && !tool.bins?.length && <>
        <p className="note">실행 명령 이름을 알아내지 못했어요. 이름을 적어야 연결 끊기를 쓸 수 있어요</p>
        <div className="field"><label htmlFor="bin-name">실행 명령 이름</label><input id="bin-name" value={bin} onChange={e => setBin(e.target.value)} />
          <button disabled={!bin.trim()} onClick={() => api.setToolBins(tool.id, bin.trim().split(/[\s,]+/)).then(() => setBinErr(''), e => setBinErr(msg(e)))}>이름 저장</button></div>
        {binErr && <p role="alert" className="note">{binErr}</p>}
      </>}
      <div className="actions">
        <button aria-describedby="fx-unplace" disabled={busy} onClick={async () => { setBusy(true); setUnplaceErr(''); try { await api.unplace(pl.id); onClose(); } catch (e) { setUnplaceErr(msg(e)); setBusy(false); } }}>이 자리에서 치우기</button>
        <button aria-describedby="fx-toggle" onClick={() => go(on ? 'disconnect' : 'reconnect')}>{on ? '연결 끊기…' : '다시 연결…'}</button>
        <button aria-describedby="fx-delete" onClick={() => go('delete')}>삭제…</button>
      </div>
      {unplaceErr && <p role="alert" className="note">{unplaceErr}</p>}
      <p id="fx-unplace" className="note">가구만 치워요. 도구는 그대로예요</p>
      <p id="fx-toggle" className="note">{on ? '직원들이 못 쓰게 막아요. 프로그램은 남아요' : '직원들이 다시 쓸 수 있게 차단 규칙을 빼요'}</p>
      <p id="fx-delete" className="note">{tool?.install.via === 'mcp' ? 'Claude Code에서 MCP 등록을 지워요' : '프로그램을 지워요'}</p>
    </Window>
  );
}

export function CustomToolWindow({ api, request, onClose }: Pick<Ctx, 'api' | 'onClose'> & { request?: string }) {
  const [cmd, setCmd] = useState('');
  const [tried, setTried] = useState(false);
  const [step, setStep] = useState(0);
  const [checked, setChecked] = useState(false);
  const parsed = parseInstall(cmd);
  const err = !parsed.ok && (tried || cmd.trim()) ? parsed.reason : '';
  const title = step === 0 || !parsed.ok ? '목록에 없는 도구 직접 추가' : `${parsed.name} 직접 추가 (${step}/2)`;
  return (
    <Window title={title} onClose={onClose}>
      {step === 0 && <>
        {request && <p>직원이 요청한 도구: {request}</p>}
        <div className="field"><label htmlFor="custom-cmd">설치 명령</label><input id="custom-cmd" value={cmd} onChange={e => { setCmd(e.target.value); setChecked(false); }} /></div>
        <section aria-label="명령에서 읽은 것"><b>명령에서 읽은 것 (바꿀 수 없어요)</b>
          {parsed.ok ? <ul><li>이름: {parsed.name}</li><li>종류: {parsed.type}</li><li>패키지: {parsed.pkg}</li></ul> : <p>(아직 읽을 수 없어요)</p>}
        </section>
        {err && <p role="alert" className="note">{err}</p>}
        <div className="actions"><button onClick={() => { setTried(true); if (parsed.ok) setStep(1); }}>다음: 명령 확인</button><button onClick={onClose}>취소</button></div>
      </>}
      {step === 1 && <>
        <p className="note">이 명령은 내 컴퓨터에서 그대로 실행돼요. 어떤 프로그램을 설치하는지 직접 확인하세요.</p>
        <pre style={preStyle}>{cmd}</pre>
        <label><input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} /> 명령을 직접 확인했어요</label>
        <div className="actions"><button disabled={!checked} onClick={() => setStep(2)}>다음</button><button onClick={() => { setChecked(false); setStep(0); }}>이전</button><button onClick={onClose}>취소</button></div>
      </>}
      {step === 2 && <>
        <p>다음 명령을 실행해 설치해요.</p>
        <pre style={preStyle}>{cmd}</pre>
        <Confirm label="실행" onClose={onClose} run={async () => { const p = await api.requestCustomInstall(cmd); await api.approve(p.approvalId); }} />
      </>}
    </Window>
  );
}
