import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readUsage, contextPercent, decide, applyOverride, restoreOverride } from '../hooks/context-check.mjs';

const line = (o) => JSON.stringify(o);
const asst = (i, c, r) => line({ type: 'assistant', message: { usage: { input_tokens: i, cache_creation_input_tokens: c, cache_read_input_tokens: r } } });

test('readUsage: 마지막 assistant 합, 깨진 줄 건너뜀, 최댓값', () => {
  const u = readUsage([asst(1, 2, 3), '{깨짐', line({ type: 'user' }), asst(10, 20, 30), asst(1, 1, 1)]);
  assert.deepEqual(u, { tokens: 3, maxTokens: 60 });
});
test('readUsage: usage 없으면 null', () => assert.equal(readUsage(['x', line({ type: 'user' })]), null));

test('contextPercent', () => {
  assert.equal(contextPercent({ tokens: 100000, maxTokens: 150000 }), 50);
  assert.equal(contextPercent({ tokens: 100000, maxTokens: 250000 }), 10);
  assert.equal(contextPercent({ tokens: 100000, maxTokens: 250000 }, 100000), 100);
});

test('decide', () => {
  assert.deepEqual(decide(69.9, {}), { action: 'none' });
  assert.deepEqual(decide(70, {}), { action: 'ask' });
  assert.deepEqual(decide(70, { asked: true }), { action: 'none' });
  assert.deepEqual(decide(80, {}), { action: 'compact', override: 79 });
  assert.deepEqual(decide(85.4, {}), { action: 'compact', override: 84 });
  assert.deepEqual(decide(80, { overrideSet: true }), { action: 'none' });
  assert.deepEqual(decide(1.5, {}), { action: 'none' });
});

test('applyOverride/restoreOverride', () => {
  const a = applyOverride({ x: 1, env: { A: 'b', CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: '90' } }, 84);
  assert.equal(a.previous, '90');
  assert.deepEqual(a.settings, { x: 1, env: { A: 'b', CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: '84' } });
  assert.deepEqual(restoreOverride(a.settings, '90').env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE, '90');
  const b = applyOverride({ x: 1 }, 5);
  assert.equal(b.previous, null);
  assert.deepEqual(restoreOverride(b.settings, null), { x: 1 });
  assert.deepEqual(restoreOverride({ x: 1, env: { A: 'b', CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: '5' } }, null), { x: 1, env: { A: 'b' } });
});

test('통합: 85%면 override 84, restore로 제거, stop_hook_active면 무출력', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ctx-'));
  mkdirSync(join(dir, '.claude'));
  const tp = join(dir, 't.jsonl');
  writeFileSync(tp, asst(100000, 50000, 20000) + '\n');
  const run = (args, input) => spawnSync('node', ['hooks/context-check.mjs', ...args], {
    input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
  });
  const base = { session_id: 's1', transcript_path: tp, cwd: dir };
  const r = run([], base);
  assert.equal(JSON.parse(r.stdout).decision, 'block');
  const sp = join(dir, '.claude/settings.local.json');
  assert.equal(JSON.parse(readFileSync(sp, 'utf8')).env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE, '84');
  assert.equal(run([], { ...base, stop_hook_active: true }).stdout, '');
  run(['restore'], base);
  assert.equal(JSON.parse(readFileSync(sp, 'utf8')).env, undefined);
});
