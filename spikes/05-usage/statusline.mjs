// 스파이크 05: statusLine 입력 JSON의 키(점 경로)와 값의 형태만 남긴다. 값은 적지 않는다.
import { appendFileSync } from 'node:fs';
const out = process.env.SPIKE_OUT ?? new URL('./statusline.jsonl', import.meta.url).pathname;
let raw = '';
process.stdin.on('data', d => (raw += d));
process.stdin.on('end', () => {
  const shape = {};
  const walk = (v, p) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) for (const k of Object.keys(v)) walk(v[k], p ? `${p}.${k}` : k);
    else shape[p] = Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;
  };
  try { walk(JSON.parse(raw), ''); } catch { shape['(parse error)'] = 'string'; }
  appendFileSync(out, JSON.stringify({ at: new Date().toISOString(), shape }) + '\n');
  console.log('ok');
});
