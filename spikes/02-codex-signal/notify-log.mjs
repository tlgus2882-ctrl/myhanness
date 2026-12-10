// Spike 2: codex `notify` program. Codex passes the event JSON as the last argv.
// Appends {t, type, keys, shapes} to $SPIKE_LOG; values are never stored, only type/length.
import { appendFileSync } from 'node:fs';

const input = JSON.parse(process.argv.at(-1) ?? '{}');
const shape = (v) => (Array.isArray(v) ? `array, ${v.length} items` : v === null ? 'null'
  : typeof v === 'string' ? `string, ${v.length} chars` : typeof v);
const shapes = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, shape(v)]));
appendFileSync(process.env.SPIKE_LOG ?? 'notify.jsonl',
  JSON.stringify({ t: Date.now(), type: input.type, argc: process.argv.length, keys: Object.keys(input), shapes }) + '\n');
