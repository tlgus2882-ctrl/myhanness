#!/usr/bin/env node
// shortcut: 창 크기를 추정한다(200k, 넘었으면 1M), HARNESS_CONTEXT_WINDOW로 바로잡는다 — Claude Code가 훅에 창 크기를 주면 그걸 쓴다
// Stop 훅(인자 없음): 작업 끝에 컨텍스트를 점검한다. 70%면 묻고, 80%면 자동 compact 기준값을 낮춘다.
// PostCompact 훅(인자 restore): 낮춘 기준값을 원래대로 되돌린다.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const KEY = 'CLAUDE_AUTOCOMPACT_PCT_OVERRIDE';

export function readUsage(lines) {
  let last = null, max = 0;
  for (const l of lines) {
    let o;
    try { o = JSON.parse(l); } catch { continue; }
    const u = o?.message?.usage;
    if (!u) continue;
    const t = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    max = Math.max(max, t);
    if (o.type === 'assistant') last = t;
  }
  return last === null ? null : { tokens: last, maxTokens: max };
}

export function contextPercent(usage, windowOverride) {
  const w = windowOverride > 0 ? windowOverride : usage.maxTokens > 200000 ? 1000000 : 200000;
  return (usage.tokens / w) * 100;
}

export function decide(pct, state) {
  if (pct < 70) return { action: 'none' };
  if (pct < 80) return state.asked ? { action: 'none' } : { action: 'ask' };
  if (state.overrideSet) return { action: 'none' };
  return { action: 'compact', override: Math.max(1, Math.floor(pct) - 1) };
}

export function applyOverride(settings, value) {
  const previous = settings.env?.[KEY] ?? null;
  return { settings: { ...settings, env: { ...settings.env, [KEY]: String(value) } }, previous };
}

export function restoreOverride(settings, previous) {
  const env = { ...settings.env };
  if (previous === null) delete env[KEY]; else env[KEY] = previous;
  const { env: _, ...rest } = settings;
  return Object.keys(env).length ? { ...rest, env } : rest;
}

async function main() {
  const input = JSON.parse(await new Promise((ok) => {
    let s = ''; process.stdin.on('data', (c) => (s += c)).on('end', () => ok(s));
  }));
  if (input.stop_hook_active) return;
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const statePath = join(root, '.claude/harness-office/context-state.json');
  const settingsPath = join(root, '.claude/settings.local.json');
  const readJson = (p, d) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return d; } };
  const writeJson = (p, o) => { mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, JSON.stringify(o, null, 2) + '\n'); };
  // 없으면 {}, 깨졌으면 null — 깨진 파일은 덮어쓰지 않는다
  const readSettings = () => { try { return JSON.parse(readFileSync(settingsPath, 'utf8')); } catch (e) { return e.code === 'ENOENT' ? {} : null; } };
  const restore = (prev) => { const cur = readSettings(); if (cur) writeJson(settingsPath, restoreOverride(cur, prev ?? null)); };
  let state = readJson(statePath, {});

  if (process.argv[2] === 'restore') {
    if (state.overrideSet) restore(state.previous);
    rmSync(statePath, { force: true });
    return;
  }

  if (state.sessionId !== input.session_id) {
    if (state.overrideSet) restore(state.previous); // 지난 세션이 compact 없이 끝나 남은 값
    state = { sessionId: input.session_id, asked: false, overrideSet: false, previous: null };
    writeJson(statePath, state);
  }
  const usage = readUsage(readFileSync(input.transcript_path, 'utf8').split('\n'));
  if (!usage) return;
  const pct = contextPercent(usage, Number(process.env.HARNESS_CONTEXT_WINDOW));
  const d = decide(pct, state);
  const n = Math.floor(pct);
  if (d.action === 'ask') {
    writeJson(statePath, { ...state, asked: true });
    console.log(JSON.stringify({ decision: 'block', reason: `컨텍스트가 약 ${n}% 찼어요. 사용자에게 지금 /compact 하기를 권하고, 할지 물어보세요.` }));
  } else if (d.action === 'compact') {
    const cur = readSettings();
    if (!cur) return;
    const r = applyOverride(cur, d.override);
    writeJson(settingsPath, r.settings);
    writeJson(statePath, { ...state, overrideSet: true, previous: r.previous });
    console.log(JSON.stringify({ decision: 'block', reason: `컨텍스트가 약 ${n}% 찼어요. 다음 요청에서 자동 compact가 돌도록 기준값을 낮췄어요. 사용자에게 한 줄로 알리세요.` }));
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await main(); } catch { /* 훅 오류로 작업을 막지 않는다 */ }
  process.exit(0);
}
