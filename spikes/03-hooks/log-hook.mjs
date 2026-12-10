// Spike 3: hook logger. Appends one line per hook call to $SPIKE_LOG: {event, keys, shapes}.
// Values are never stored; `shapes` only describes the type/length of a few identity-ish fields.
import { appendFileSync, readFileSync } from 'node:fs';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const IDENTITY = ['agent_id', 'agent_type', 'subagent_type', 'session_id', 'model', 'transcript_path', 'agent_transcript_path', 'tool_name', 'tool_use_id', 'permission_mode', 'cwd'];
const shape = (v) => (typeof v !== 'string' ? typeof v
  : `string, ${v.length} chars${/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v) ? ', uuid-like' : ''}`);
const shapes = Object.fromEntries(IDENTITY.filter((k) => k in input).map((k) => [k, shape(input[k])]));
appendFileSync(process.env.SPIKE_LOG ?? 'hooks.jsonl', JSON.stringify({ event: input.hook_event_name, keys: Object.keys(input), shapes }) + '\n');
