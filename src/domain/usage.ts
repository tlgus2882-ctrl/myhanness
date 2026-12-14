import type { Usage } from '../app/OfficeApi';
import { meter } from './meters';

export const USAGE_FILE = '.claude/harness-office/usage.json';

const pct = (v: unknown): v is number | null => v === null || (typeof v === 'number' && v >= 0 && v <= 100);

/** 깨졌거나 모양이 틀리면 null */
export function parseUsageFile(text: string): { usage: Usage; at: string | null } | null {
  try {
    const j = JSON.parse(text);
    if (j?.version !== 1 || !pct(j.fiveHour) || !pct(j.weekly) || !pct(j.context)) return null;
    if (j.at !== null && typeof j.at !== 'string') return null;
    return { usage: { fiveHour: j.fiveHour, weekly: j.weekly, context: j.context }, at: j.at };
  } catch { return null; }
}

const NAME = { fiveHour: '5시간 사용 한도', weekly: '주간 사용 한도', context: '컨텍스트(대화 기억 공간)' } as const;
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function meterTitle(kind: keyof typeof NAME, used: number | null, at: string | null, now: Date): string {
  const m = meter(used), t = at === null ? NaN : Date.parse(at);
  if (!m) return '아직 받은 값이 없어요. 상태줄을 걸면 Claude Code가 값을 보내요';
  const stale = now.getTime() - t > 30 * 60_000 ? ' (오래된 값이에요)' : '';
  const tail = kind === 'context' ? ' · 세션마다 달라요' : '';
  return `${NAME[kind]} 중 남은 양 ${m.left}%${Number.isNaN(t) ? '' : ` · ${hhmm(new Date(t))}에 받은 값`}${tail}${stale}\n이 프로젝트에서 마지막으로 상태줄을 그린 Claude 세션이 보낸 값이에요`;
}
