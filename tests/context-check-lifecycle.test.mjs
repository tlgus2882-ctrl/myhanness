import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const K = 'CLAUDE_AUTOCOMPACT_PCT_OVERRIDE';
function setup(pctTokens = 170000) {
  const dir = mkdtempSync(join(tmpdir(), 'ctxl-'));
  mkdirSync(join(dir, '.claude/harness-office'), { recursive: true });
  const tp = join(dir, 't.jsonl');
  writeFileSync(tp, JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: pctTokens } } }) + '\n');
  const run = (args, input) => spawnSync('node', ['hooks/context-check.mjs', ...args], {
    input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
  });
  return { dir, tp, run, sp: join(dir, '.claude/settings.local.json'), st: join(dir, '.claude/harness-office/context-state.json') };
}

test('다른 세션이면 남은 override를 먼저 되돌린다', () => {
  const { tp, run, sp, st } = setup(10000);
  writeFileSync(sp, JSON.stringify({ x: 1, env: { [K]: '84' } }));
  writeFileSync(st, JSON.stringify({ sessionId: 'old', asked: false, overrideSet: true, previous: null }));
  const r = run([], { session_id: 'new', transcript_path: tp });
  assert.equal(r.status, 0);
  assert.deepEqual(JSON.parse(readFileSync(sp, 'utf8')), { x: 1 });
  assert.equal(JSON.parse(readFileSync(st, 'utf8')).overrideSet, false);
});

test('restore는 asked만 있어도 상태를 지우고 설정은 건드리지 않는다', () => {
  const { tp, run, sp, st } = setup();
  const body = JSON.stringify({ env: { [K]: '90' } });
  writeFileSync(sp, body);
  writeFileSync(st, JSON.stringify({ sessionId: 's', asked: true, overrideSet: false, previous: null }));
  const r = run(['restore'], { session_id: 's', transcript_path: tp });
  assert.equal(r.status, 0);
  assert.equal(existsSync(st), false);
  assert.equal(readFileSync(sp, 'utf8'), body);
});

test('깨진 settings.local.json은 덮어쓰지 않는다', () => {
  const { tp, run, sp } = setup();
  writeFileSync(sp, '{깨진');
  const r = run([], { session_id: 's', transcript_path: tp });
  assert.equal(r.status, 0);
  assert.equal(readFileSync(sp, 'utf8'), '{깨진');
});
