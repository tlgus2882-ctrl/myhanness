export const isBinName = (s: string) => /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(s);

export const BAD = 'settings.local.json을 읽을 수 없어 고치지 않았어요';

export function editDeny(text: string | null, add: string[], remove: string[]): string {
  let root: Record<string, unknown> = {};
  if (text !== null) {
    let v: unknown;
    try { v = JSON.parse(text); } catch { throw new Error(BAD); }
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(BAD);
    root = v as Record<string, unknown>;
  }
  const perms = root.permissions;
  if (perms !== undefined && (!perms || typeof perms !== 'object' || Array.isArray(perms))) throw new Error(BAD);
  const p = (perms ?? {}) as Record<string, unknown>;
  if (p.deny !== undefined && !Array.isArray(p.deny)) throw new Error(BAD);
  const deny = ((p.deny ?? []) as unknown[]).filter(r => !remove.includes(r as string));
  for (const r of add) if (!deny.includes(r)) deny.push(r);
  return JSON.stringify({ ...root, permissions: { ...p, deny } }, null, 2) + '\n';
}
