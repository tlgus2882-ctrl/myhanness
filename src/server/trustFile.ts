import { randomUUID } from 'node:crypto';
import { mkdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

type Trust = { name: string; argv: string[] };
export const trustPath = () => process.env.HARNESS_OFFICE_TRUST || join(homedir(), '.harness-office', 'trust.json');
const key = (root: string) => realpath(root).catch(() => resolve(root));
const isTrust = (t: unknown): t is Trust => !!t && typeof t === 'object' && typeof (t as Trust).name === 'string' && Array.isArray((t as Trust).argv) && (t as Trust).argv.every(a => typeof a === 'string');

async function readAll(): Promise<Record<string, unknown>> {
  try { const v = JSON.parse(await readFile(trustPath(), 'utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
}
const entries = (all: Record<string, unknown>, k: string): Trust[] => {
  const p = all.projects && typeof all.projects === 'object' ? (all.projects as Record<string, { runtimes?: unknown }>)[k] : undefined;
  return Array.isArray(p?.runtimes) ? p.runtimes.filter(isTrust) : [];
};

export async function readTrusted(root: string): Promise<Trust[]> { return entries(await readAll(), await key(root)); }

export async function addTrusted(root: string, rt: Trust): Promise<void> {
  const [all, k] = [await readAll(), await key(root)];
  const cur = entries(all, k);
  if (cur.some(t => t.name === rt.name && t.argv.join('\0') === rt.argv.join('\0'))) return;
  const projects = { ...(all.projects && typeof all.projects === 'object' ? all.projects : {}), [k]: { runtimes: [...cur, { name: rt.name, argv: rt.argv }] } };
  const path = trustPath(), tmp = `${path}.${process.pid}.${randomUUID()}.tmp`;
  await mkdir(dirname(path), { recursive: true });
  await writeFile(tmp, JSON.stringify({ ...all, version: 1, projects }, null, 2) + '\n').catch(async e => { await rm(tmp, { force: true }); throw e; });
  await rename(tmp, path).catch(async e => { await rm(tmp, { force: true }); throw e; });
}
