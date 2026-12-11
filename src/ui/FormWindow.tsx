import { useId, useState } from 'react';
import { Window } from './Window';

export type Values = Record<string, string>;
export interface Field {
  key: string; label: string; type?: 'text' | 'select';
  options?: (v: Values) => { value: string; label: string }[];
  hint?: string; dep?: string; reset?: boolean; // dep 칸이 바뀌면 옵션을 다시 만들고, reset이면 첫 옵션으로
}
interface Props { title: string; fields: Field[]; preview: (v: Values) => string[]; okLabel: string; onOk: (v: Values) => Promise<void>; onClose: () => void; warn?: string }

const first = (f: Field, v: Values) => f.options?.(v)[0]?.value ?? '';
const initial = (fields: Field[]) => fields.reduce<Values>((v, f) => ({ ...v, [f.key]: f.type === 'select' ? first(f, v) : '' }), {});

export function FormWindow({ title, fields, preview, okLabel, onOk, onClose, warn }: Props) {
  const id = useId();
  const [v, setV] = useState<Values>(() => initial(fields));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key: string, val: string) => {
    const next = { ...v, [key]: val };
    for (const f of fields) {
      if (f.dep !== key || f.type !== 'select') continue;
      if (f.reset || !f.options?.(next).some(o => o.value === next[f.key])) next[f.key] = first(f, next);
    }
    setV(next);
  };
  const ok = async () => { setBusy(true); try { await onOk(v); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(false); } }; // 성공하면 창이 닫힌다
  return (
    <Window title={title} onClose={onClose}>
      {fields.map(f => (
        <div key={f.key} className="field">
          <label htmlFor={`${id}${f.key}`}>{f.label}</label>
          {f.type === 'select'
            ? <select id={`${id}${f.key}`} value={v[f.key]} onChange={e => set(f.key, e.target.value)}>{f.options!(v).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
            : <input id={`${id}${f.key}`} value={v[f.key]} onChange={e => set(f.key, e.target.value)} aria-describedby={f.hint ? `${id}${f.key}h` : undefined} />}
          {f.hint && <small id={`${id}${f.key}h`}> {f.hint}</small>}
        </div>
      ))}
      <section aria-label="바뀔 것"><b>바뀔 것</b><ul>{preview(v).map((l, i) => <li key={i} style={{ whiteSpace: 'pre-wrap' }}>{l}</li>)}</ul></section>
      {warn && <p className="note">{warn}</p>}
      {err && <p role="alert" className="note">{err}</p>}
      <div className="actions"><button disabled={busy} onClick={ok}>{okLabel}</button><button onClick={onClose}>취소</button></div>
    </Window>
  );
}
