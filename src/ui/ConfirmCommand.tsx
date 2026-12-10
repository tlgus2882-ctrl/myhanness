import { useEffect, useRef, useState } from 'react';
import type { OfficeApi } from '../app/OfficeApi';
import { ALLOWLIST } from '../domain/allowlist';
import { Modal } from './Modal';

export interface Pending { approvalId: string; argv: string[]; toolId: string; remove: boolean }

export function ConfirmCommand({ p, api, onClose }: { p: Pending; api: OfficeApi; onClose: () => void }) {
  const [err, setErr] = useState('');
  const via = ALLOWLIST.find(t => t.id === p.toolId)?.install.via;
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const run = () => {
    if (busy) return Promise.resolve();
    setBusy(true);
    return api.approveInstall(p.approvalId).then(onClose, () => {
      if (alive.current) { setErr('실행하지 못했습니다'); setBusy(false); }
    });
  };
  return (
    <Modal title="실행할 명령 확인" onClose={onClose}>
      {!p.remove && <p>{via === 'cli' ? '권장: CLI' : 'MCP로 연결'}</p>}
      <code>{p.argv.join(' ')}</code>
      {err && <p role="alert">{err}</p>}
      <button type="button" disabled={busy} onClick={() => void run()}>실행</button>
      <button type="button" onClick={onClose}>취소</button>
    </Modal>
  );
}
