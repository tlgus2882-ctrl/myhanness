import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { GeminiFile, GeminiScan } from '../domain/geminiConfig';

const MAX_FILES = 200, MAX_BYTES = 1048576, MAX_DEPTH = 5, MAX_TOTAL = 5242880;
const TOO_BIG = '이 저장소의 Gemini 설정이 너무 커서 확인할 수 없어요(파일 200개, 파일당 1MB까지).';
class Stop extends Error {}

/** 저장소의 .env와 .gemini/ 아래를 동기로 읽어 지문과 내용을 돌려준다 */
export function scanGemini(root: string): GeminiScan {
  const files: { path: string; bytes: Buffer }[] = [];
  let total = 0;
  const add = (rel: string) => {
    if (files.length >= MAX_FILES) throw new Stop(TOO_BIG);
    try {
      const abs = join(root, rel);
      if (statSync(abs).size > MAX_BYTES) throw new Stop(TOO_BIG);
      const bytes = readFileSync(abs);
      if ((total += bytes.length) > MAX_TOTAL) throw new Stop(TOO_BIG);
      files.push({ path: rel, bytes });
    } catch (e) { throw e instanceof Stop ? e : new Stop(`이 저장소의 Gemini 설정 파일을 읽지 못했어요(${rel}).`); }
  };
  const kind = (rel: string) => { try { const s = statSync(join(root, rel)); return s.isDirectory() ? 'dir' : s.isFile() ? 'file' : null; } catch { return null; } };
  const walk = (rel: string, depth: number) => {
    if (depth > MAX_DEPTH) throw new Stop(TOO_BIG);
    let names: string[];
    try { names = readdirSync(join(root, rel)); } catch { throw new Stop(`이 저장소의 Gemini 설정 파일을 읽지 못했어요(${rel}).`); }
    for (const n of names) { const p = `${rel}/${n}`, k = kind(p); if (k === 'dir') walk(p, depth + 1); else if (k === 'file') add(p); }
  };
  try {
    if (kind('.env') === 'file') add('.env');
    if (kind('.gemini') === 'dir') walk('.gemini', 1);
  } catch (e) { if (e instanceof Stop) return { kind: 'blocked', reason: e.message }; throw e; }
  if (!files.length) return { kind: 'none' };
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const h = createHash('sha256');
  for (const f of files) h.update(`${f.path}\0${f.bytes.length}\0`).update(f.bytes);
  return { kind: 'found', fingerprint: h.digest('hex'), files: files.map((f): GeminiFile => ({ path: f.path, text: f.bytes.toString('utf8') })) };
}
