import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { scanGemini } from '../../src/server/geminiScan';

const mk = (f: Record<string, string | Buffer>) => {
  const d = mkdtempSync(join(tmpdir(), 'gc-'));
  for (const [k, v] of Object.entries(f)) { mkdirSync(join(d, k, '..'), { recursive: true }); writeFileSync(join(d, k), v); }
  return d;
};
test('NUL이 든 파일 내용으로 지문을 겹치게 만들 수 없다', () => {
  const j = '{"a":1}';
  const A = mk({ '.env': `X\0.gemini/settings.json\0${j}` });
  const B = mk({ '.env': 'X', '.gemini/settings.json': j });
  const a = scanGemini(A), b = scanGemini(B);
  expect(a.kind === 'found' && b.kind === 'found' && a.fingerprint !== b.fingerprint).toBe(true);
});
test('전체 5MB를 넘으면 막는다', () => {
  const big = Buffer.alloc(1048576, 'a');
  const r = scanGemini(mk(Object.fromEntries([1, 2, 3, 4, 5, 6].map(i => [`.gemini/f${i}.txt`, big]))));
  expect(r.kind).toBe('blocked');
});
