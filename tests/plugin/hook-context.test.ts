import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fakeServer, runScript, tmpProject } from './helpers';

const HOOK = join(process.cwd(), 'plugins/harness-office/hooks/signal.mjs');
const line = (type: string, tokens: number) => JSON.stringify({ type, message: { usage: { input_tokens: tokens - 1000, cache_creation_input_tokens: 0, cache_read_input_tokens: 1000, output_tokens: 50 } } });

describe('Stop 훅은 대화 기록으로 컨텍스트 값을 보낸다 (상태줄이 없는 데스크톱 앱용)', () => {
  const run = async (lines: string[] | null, event = 'Stop') => {
    const p = await tmpProject(), f = await fakeServer(p), t = join(p, 'transcript.jsonl');
    if (lines) await writeFile(t, lines.join('\n') + '\n');
    const r = await runScript(HOOK, JSON.stringify({ hook_event_name: event, session_id: 's', transcript_path: t }), { CLAUDE_PROJECT_DIR: p });
    await f.close();
    return { r, bodies: f.hits.map(h => h.body) };
  };
  it('200k 이하는 200k 기준', async () => {
    const { r, bodies } = await run([line('user', 1), line('assistant', 50_000)]);
    expect(r.code).toBe(0);
    expect(bodies).toContainEqual({ kind: 'context', context: 25 });
  });
  it('200k를 넘은 적이 있으면 1M 기준, 마지막 assistant 값', async () => {
    const { bodies } = await run([line('assistant', 300_000), 'not json', line('assistant', 260_000)]);
    expect(bodies).toContainEqual({ kind: 'context', context: 26 });
  });
  it('기록이 없거나 assistant 값이 없으면 보내지 않는다', async () => {
    expect((await run(null)).bodies.some((b) => (b as { kind: string }).kind === 'context')).toBe(false);
    expect((await run([line('user', 10)])).bodies.some((b) => (b as { kind: string }).kind === 'context')).toBe(false);
  });
  it('Stop이 아니면 보내지 않는다', async () => {
    expect((await run([line('assistant', 50_000)], 'PreToolUse')).bodies.some((b) => (b as { kind: string }).kind === 'context')).toBe(false);
  });
});
