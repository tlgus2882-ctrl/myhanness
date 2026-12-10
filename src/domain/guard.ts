import type { ToolEntry } from './office';

export function mergeDeny(current: string[], proposed: string[]): string[] {
  const missing = current.filter(c => !proposed.includes(c));
  if (missing.length) throw new Error(`deny 항목은 지울 수 없습니다: ${missing.join(', ')}`);
  return [...new Set([...current, ...proposed])];
}

// Hand-written posix normalizer (domain must not import node:path). Throws on absolute or escaping paths.
function normalize(path: string): string[] {
  const p = path.replace(/\\/g, '/');
  if (p.startsWith('/') || /^[a-zA-Z]:/.test(p)) throw new Error(`절대 경로는 쓸 수 없습니다: ${path}`);
  const out: string[] = [];
  for (const seg of p.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (!out.pop()) throw new Error(`프로젝트 밖 경로는 쓸 수 없습니다: ${path}`);
    } else out.push(seg);
  }
  return out;
}

export function assertWritable(path: string): void {
  const segs = normalize(path).map(s => s.toLowerCase()); // case-insensitive: macOS/Windows filesystems
  const [a, b] = segs;
  const isEnv = segs.some(s => s.startsWith('.env') && s !== '.env.example'); // any segment, over-blocks e.g. .environment.ts
  if ((a === '.github' && b === 'workflows') || a === 'secrets' || isEnv) {
    throw new Error(`쓰기 금지 경로입니다: ${path}`);
  }
}

const CONTEXT7_PATCHED_AFTER = [2, 1, 2];

export function checkInstall(tool: ToolEntry, version?: string): { ok: true } | { ok: false; reason: string } {
  if (tool.id !== 'context7') return { ok: true };
  const m = /^[vV]?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+].*)?$/.exec((version ?? '').trim());
  if (!m) return { ok: false, reason: `Context7 버전을 확인할 수 없어 설치하지 않습니다 (${version || '없음'})` };
  const v = [m[1], m[2], m[3]].map(x => Number(x ?? 0));
  for (let i = 0; i < 3; i++) {
    const d = v[i] - CONTEXT7_PATCHED_AFTER[i];
    if (d > 0) return { ok: true };
    if (d < 0) break;
  }
  return { ok: false, reason: `Context7 ${version} 이하는 CVE-2026-75130 취약 버전이라 설치할 수 없습니다 (2.1.3 이상 필요)` };
}
