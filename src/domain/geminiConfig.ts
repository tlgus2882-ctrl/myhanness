export type GeminiFile = { path: string; text: string };
export type GeminiScan = { kind: 'none' } | { kind: 'blocked'; reason: string } | { kind: 'found'; fingerprint: string; files: GeminiFile[] };

const CMD_KEYS = new Set(['command', 'discoveryCommand', 'callCommand']);
const base = (p: string) => p.split('/').pop() ?? p;
const head = (text: string, n = 50) => {
  const ls = text.split('\n');
  return [...ls.slice(0, n).map(l => `  ${l}`), ...(ls.length > n ? [`  …외 ${ls.length - n}줄 더 있어요`] : [])];
};
/** JSONC → JSON: 문자열 밖의 주석과 닫기 직전 쉼표를 없앤다 */
function stripJsonc(t: string): string {
  let o = '';
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '"') {
      let j = i + 1;
      while (j < t.length && t[j] !== '"') j += t[j] === '\\' ? 2 : 1;
      o += t.slice(i, j + 1); i = j;
    } else if (c === '/' && t[i + 1] === '/') { while (i < t.length && t[i] !== '\n') i++; o += '\n'; }
    else if (c === '/' && t[i + 1] === '*') { const e = t.indexOf('*/', i + 2); i = e < 0 ? t.length : e + 1; o += ' '; }
    else o += c;
  }
  return o.replace(/,(\s*[}\]])/g, '$1');
}

/** 승인 창에 보여 줄 줄. .env 값은 어디에도 싣지 않는다. */
export function geminiPreview(files: GeminiFile[]): string[] {
  const out: string[] = [];
  for (const { path, text } of files) {
    if (base(path).toLowerCase() === '.env') {
      const keys = text.split('\n').map(l => /^\s*(?:export\s+)?([\w.-]+)\s*(?:=|:\s)/.exec(l)?.[1]).filter((k): k is string => !!k);
      out.push(`${path}: ${keys.length ? `키 ${keys.join(', ')}` : '키 없음'}`);
      continue;
    }
    if (!path.toLowerCase().endsWith('.json')) { out.push(`${path}: 다른 파일`, ...(/\.md$/i.test(path) ? [] : head(text))); continue; }
    let j: unknown;
    try { j = JSON.parse(text); } catch { try { j = JSON.parse(stripJsonc(text)); } catch { /* 아래에서 처리 */ } }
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
