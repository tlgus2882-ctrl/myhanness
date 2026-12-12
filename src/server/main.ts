import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OfficeCore } from '../app/OfficeCore';
import { ProjectFiles } from './files';
import { startPreferring } from './listen';
import { loadState } from './loadState';
import { nodeEffects } from './nodeEffects';
import { spawnRunner } from './runner';

const SERVER_JSON = '.claude/harness-office/server.json';
type Info = { port?: number; token?: string; pid?: number };

const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

async function readInfo(files: ProjectFiles): Promise<Info> {
  try { return JSON.parse((await files.read(SERVER_JSON)) ?? '{}'); } catch { return {}; }
}

/** 이미 떠 있는 서버면 새 일회용 코드를 받아 온다. 아니면 null. */
async function existing(info: Info): Promise<string | null> {
  if (!info.pid || !info.port || !info.token || !alive(info.pid)) return null;
  const base = `http://127.0.0.1:${info.port}`, headers = { Authorization: `Bearer ${info.token}` };
  try {
    if (!(await fetch(`${base}/api/health`, { headers, signal: AbortSignal.timeout(2000) })).ok) return null;
    const { code } = await (await fetch(`${base}/api/code`, { method: 'POST', headers, signal: AbortSignal.timeout(2000) })).json() as { code: string };
    return `${base}/?code=${code}`;
  } catch { return null; }
}

async function main() {
  const i = process.argv.indexOf('--project');
  const root = resolve(i > 0 ? process.argv[i + 1] ?? '.' : process.env.INIT_CWD ?? '.'); // pnpm은 스크립트를 패키지 루트에서 돌린다
  const files = new ProjectFiles(root);
  const info = await readInfo(files);

  const url = await existing(info);
  if (url) { console.log(`이미 실행 중이에요: ${url}`); return; }

  const token = (/^[0-9a-f]{64}$/.test(info.token ?? '') ? info.token! : randomBytes(32).toString('hex'));
  const { state, setupAnswers, authCheck } = await loadState(root, spawnRunner);
  const api = new OfficeCore(state, nodeEffects(root, spawnRunner), setupAnswers);
  const web = resolve(dirname(fileURLToPath(import.meta.url)), '../web');
  const server = await startPreferring({ api, core: api, webRoot: existsSync(web) ? web : null, token }, info.port);

  for (const id of authCheck) api.recheckTool(id).catch(() => {}); // 느린 MCP 확인이 앱 열기를 막지 않게 서버가 뜬 뒤에 한다
  await files.write('.claude/harness-office/.gitignore', '*\n'); // 토큰이 저장소에 커밋되지 않게
  await files.write(SERVER_JSON, JSON.stringify({ port: server.port, token, pid: process.pid }), 0o600);
  console.log(`http://127.0.0.1:${server.port}/?code=${server.issueCode()}`);

  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    try {
      await api.stopAllWork().catch(() => {}); // 멈추기가 실패해도 저장은 한다
      await api.flush();
      await server.close();
    } finally {
      await files.write(SERVER_JSON, JSON.stringify({ port: server.port, token }), 0o600).catch(() => {}); // pid만 지운다
      process.exit(0);
    }
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
