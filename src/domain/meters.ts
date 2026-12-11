export type LogKind = '결재' | '도구' | '직원' | '대화';
export interface LogEntry { at: string; kind: LogKind; text: string; id?: string; waiting?: boolean }

export function meter(used: number | null): { left: number; tone: 'ok' | 'warn' | 'bad' } | null {
  if (used === null || !Number.isFinite(used)) return null;
  const u = Math.min(100, Math.max(0, used));
  return { left: Math.round(100 - u), tone: u >= 80 ? 'bad' : u >= 70 ? 'warn' : 'ok' };
}

export const appendLog = (log: LogEntry[], e: LogEntry, cap = 500): LogEntry[] => [...log, e].slice(-cap);

export function filterLog(log: LogEntry[], kind: LogKind | '전체', query: string): LogEntry[] {
  const q = query.toLowerCase();
  return log.filter((e) => (kind === '전체' || e.kind === kind) && e.text.toLowerCase().includes(q));
}

function luminance(hex: string): number {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) throw new Error(`invalid color: ${hex}`);
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(fg: string, bg: string): number {
  const [a, b] = [luminance(fg), luminance(bg)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
