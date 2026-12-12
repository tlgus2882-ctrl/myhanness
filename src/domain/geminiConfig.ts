export type GeminiFile = { path: string; text: string };
export type GeminiScan = { kind: 'none' } | { kind: 'blocked'; reason: string } | { kind: 'found'; fingerprint: string; files: GeminiFile[] };

const CMD_KEYS = new Set(['command', 'discoveryCommand', 'callCommand']);
const base = (p: string) => p.split('/').pop() ?? p;

/** 승인 창에 보여 줄 줄. .env 값은 어디에도 싣지 않는다. */
export function geminiPreview(files: GeminiFile[]): string[] {
  const out: string[] = [];
  for (const { path, text } of files) {
    if (base(path) === '.env') {
      const keys = text.split('\n').map(l => /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(l)?.[1]).filter((k): k is string => !!k);
      out.push(`${path}: ${keys.length ? `키 ${keys.join(', ')}` : '키 없음'}`);
      continue;
    }
    if (!path.endsWith('.json')) { out.push(`${path}: 다른 파일`); continue; }
    let j: unknown;
    try { j = JSON.parse(text); } catch { /* 아래에서 처리 */ }
    if (!j || typeof j !== 'object' || Array.isArray(j)) {
      out.push(`${path}: 읽을 수 없는 설정 파일이에요`, ...text.split('\n').slice(0, 20).map(l => `  ${l}`));
      continue;
    }
    const cmds: string[] = [], urls: string[] = [];
    const walk = (v: unknown, p: string[]) => {
      if (!v || typeof v !== 'object') return;
      for (const [k, x] of Object.entries(v)) {
        const q = [...p, k], dot = q.join('.');
        if (typeof x === 'string' && CMD_KEYS.has(k)) {
          const args = k === 'command' && Array.isArray((v as { args?: unknown }).args) ? (v as { args: unknown[] }).args.map(String) : [];
          cmds.push(`${path} ${dot}: ${[x, ...args].join(' ')}`);
        } else if (typeof x === 'string' && p[0] === 'mcpServers' && p.length === 2 && (k === 'url' || k === 'httpUrl')) urls.push(`${path} ${dot}: ${x}`);
        else walk(x, q);
      }
    };
    walk(j, []);
    out.push(...cmds, ...urls, `${path} 설정 키: ${Object.keys(j).join(', ')}`);
  }
  return out;
}
