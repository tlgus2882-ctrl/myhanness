// Spike 8: logs one line per call to $SPIKE_LOG: {src, event, keys, shapes, env}. Values are never stored.
// Used as both a hook command (argv[2]='hook') and a statusLine command (argv[2]='statusline').
import { appendFileSync, readFileSync } from 'node:fs';

const mode = process.argv[2];
const src = process.argv[3] ?? '?';
let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch {}
const IDENTITY = ['agent_id', 'agent_type', 'session_id', 'model', 'transcript_path', 'tool_name', 'cwd'];
const shape = (v) => (typeof v !== 'string' ? typeof v : `string, ${v.length} chars`);
const shapes = Object.fromEntries(IDENTITY.filter((k) => k in input).map((k) => [k, shape(input[k])]));
const env = ['CLAUDE_PLUGIN_ROOT', 'CLAUDE_PLUGIN_DATA', 'CLAUDE_PROJECT_DIR'].filter((k) => process.env[k]);
const keys = mode === 'statusline' ? Object.keys(input.rate_limits ?? {}).map((k) => 'rate_limits.' + k).concat(Object.keys(input)) : Object.keys(input);
appendFileSync(process.env.SPIKE_LOG ?? '/dev/null', JSON.stringify({ src, mode, event: input.hook_event_name ?? null, keys, shapes, env }) + '\n');
if (mode === 'statusline') process.stdout.write(`spike-${src}`);
