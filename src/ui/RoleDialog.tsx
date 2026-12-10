import { useState } from 'react';
import type { OfficeApi } from '../app/OfficeApi';
import type { Employee, Model, Tool } from '../domain/team';
import { Modal } from './Modal';

export function RoleDialog({ e, api, onClose }: { e: Employee; api: OfficeApi; onClose: () => void }) {
  const [model, setModel] = useState<Model>(e.model);
  const [tool, setTool] = useState<Tool>(e.tool);
  const [err, setErr] = useState('');
  const save = () => api.assignRole(e.id, { model, tool }).then(onClose, () => setErr('저장하지 못했습니다'));
  return (
    <Modal title={`${e.name} 역할 지정`} onClose={onClose}>
      <label>모델
        <select value={model} onChange={x => setModel(x.target.value as Model)}>
          <option value="opus">Opus</option><option value="sonnet">Sonnet</option><option value="haiku">Haiku</option>
        </select>
      </label>
      <label>도구
        <select value={tool} onChange={x => setTool(x.target.value as Tool)}>
          <option value="claude-code">Claude Code</option><option value="codex">Codex</option>
        </select>
      </label>
      {err && <p role="alert">{err}</p>}
      <button type="button" onClick={() => void save()}>저장</button>
      <button type="button" onClick={onClose}>취소</button>
    </Modal>
  );
}
