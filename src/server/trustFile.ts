import { randomUUID } from 'node:crypto';
import { mkdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';

type Trust = { name: string; argv: string[] };
const defaultPath = () => join(homedir(), '.harness-office', 'trust.json');
export const trustPath = () => { const e = process.env.HARNESS_OFFICE_TRUST; return e && isAbsolute(e) ? e : defaultPath(); };
const key = (root: string) => realpath(root).catch(() => resolve(root));
const isTrust = (t: unknown): t is Trust => !!t && typeof t === 'object' && typeof (t as Trust).name === 'string' && Array.isArray((t as Trust).argv) && (t as Trust).argv.every(a => typeof a === 'string');

/** corrupt: 파일은 있는데 읽을 수 없는 내용 */
async function readAll(path: string): Promise<{ all: Record<string, unknown>; corrupt: boolean }> {
  let text: string;
  try { text = await readFile(path, 'utf8'); } catch { return { all: {}, corrupt: false }; }
  try { const v = JSON.parse(text); if (v && typeof v === 'object' && !Array.isArray(v)) return { all: v, corrupt: false }; } catch { /* 아래에서 깨진 파일로 본다 */ }
  return { all: {}, corrupt: true };
}
const entries = (all: Record<string, unknown>, k: string): Trust[] => {
  const p = all.projects && typeof all.projects === 'object' ? (all.projects as Record<string, { runtimes?: unknown }>)[k] : undefined;
  return Array.isArray(p?.runtimes) ? p.runtimes.filter(isTrust) : [];
};

export async function readTrusted(root: string): Promise<Trust[]> { return entries((await readAll(trustPath())).all, await key(root)); }

export async function addTrusted(root: string, rt: Trust): Promise<void> {
  const path = trustPath(), [{ all, corrupt }, k] = [await readAll(path), await key(root)];
  const cur = entries(all, k);
  if (cur.some(t => t.name === rt.name && t.argv.join('\0') === rt.argv.join('\0'))) return;
  const projects = { ...(all.projects && typeof all.projects === 'object' ? all.projects : {}), [k]: { runtimes: [...cur, { name: rt.name, argv: rt.argv }] } };
  const tmp = `${path}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await mkdir(dirname(path), { recursive: true });
    if (corrupt) await rename(path, `${path}.broken-${Date.now()}`); // 다른 프로젝트 기록을 되살릴 수 있게 남긴다
    await writeFile(tmp, JSON.stringify({ ...all, version: 1, projects }, null, 2) + '\n');
    await rename(tmp, path);
  } catch {
    await rm(tmp, { force: true }).catch(() => {});
    throw new Error(`이 컴퓨터에 승인 기록을 쓰지 못했어요(${path}). 폴더 권한을 확인해 주세요`);
  }
}
