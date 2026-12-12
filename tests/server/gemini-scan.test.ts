// @vitest-environment node
import { chmodSync, mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { scanGemini } from '../../src/server/geminiScan';

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'gscan-')); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });
const w = (p: string, t: string | Buffer) => { mkdirSync(join(dir, p, '..'), { recursive: true }); writeFileSync(join(dir, p), t); };
const BIG = '이 저장소의 Gemini 설정이 너무 커서 확인할 수 없어요(파일 200개, 파일당 1MB까지).';
const fp = () => { const s = scanGemini(dir); if (s.kind !== 'found') throw new Error(s.kind); return s.fingerprint; };

test('빈 폴더는 none', () => { expect(scanGemini(dir)).toEqual({ kind: 'none' }); });
test('.env만', () => {
  w('.env', 'A=1');
  expect(scanGemini(dir)).toMatchObject({ kind: 'found', files: [{ path: '.env', text: 'A=1' }] });
});
test('경로 순과 64자 지문', () => {
  w('.gemini/settings.json', '{}'); w('.gemini/commands/a.toml', 'x'); w('.env', 'A=1');
  const s = scanGemini(dir);
  expect(s.kind === 'found' && s.files.map(f => f.path)).toEqual(['.env', '.gemini/commands/a.toml', '.gemini/settings.json']);
  expect(s.kind === 'found' && s.fingerprint).toMatch(/^[0-9a-f]{64}$/);
});
test('지문은 내용·추가·이름에 따라 바뀐다', () => {
  w('.gemini/a', 'one'); const a = fp();
  expect(fp()).toBe(a);
  w('.gemini/a', 'onf'); const b = fp(); expect(b).not.toBe(a);
  w('.gemini/c', 'z'); const c = fp(); expect(c).not.toBe(b);
  rmSync(join(dir, '.gemini/c')); renameSync(join(dir, '.gemini/a'), join(dir, '.gemini/b'));
  expect(fp()).not.toBe(b);
});
test('파일 201개·1MB 초과는 blocked', () => {
  for (let i = 0; i < 201; i++) w(`.gemini/f${i}`, 'x');
  expect(scanGemini(dir)).toEqual({ kind: 'blocked', reason: BIG });
  rmSync(join(dir, '.gemini'), { recursive: true });
  w('.gemini/big', Buffer.alloc(1048577));
  expect(scanGemini(dir)).toEqual({ kind: 'blocked', reason: BIG });
  w('.gemini/big', Buffer.alloc(1048576));
  expect(scanGemini(dir).kind).toBe('found');
});
test('자기 자신을 가리키는 링크는 끝나고 blocked', () => {
  mkdirSync(join(dir, '.gemini')); symlinkSync(join(dir, '.gemini'), join(dir, '.gemini/loop'));
  expect(scanGemini(dir)).toEqual({ kind: 'blocked', reason: BIG });
});
test.skipIf(process.getuid?.() === 0)('못 읽는 파일', () => {
  w('.gemini/settings.json', '{}'); chmodSync(join(dir, '.gemini/settings.json'), 0);
  expect(scanGemini(dir)).toEqual({ kind: 'blocked', reason: '이 저장소의 Gemini 설정 파일을 읽지 못했어요(.gemini/settings.json).' });
});
