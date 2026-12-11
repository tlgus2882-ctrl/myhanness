import { spawn } from 'node:child_process';
import { agentPath } from '../domain/agentFile';
import type { Runtime } from '../domain/runtimes';
import type { Employee } from '../domain/team';
import { workArgv, workPrompt } from '../domain/work';
import { ProjectFiles } from './files';

export interface WorkJob { employee: Employee; runtime: Runtime; task: string }
export interface WorkHandlers { line(raw: string): void; exit(r: { code: number; error?: string }): void }

const groups = new Set<number>(); // 서버가 꺼질 때 고아가 남지 않게
process.once('exit', () => { for (const pid of groups) try { process.kill(-pid, 'SIGKILL'); } catch { /* 이미 끝남 */ } });

const killGroup = (pid: number, sig: NodeJS.Signals) => { try { process.kill(-pid, sig); } catch { /* 이미 끝남 */ } };
const body = (md: string | null) => md === null ? null : md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');

export function startWorkProcess(root: string, job: WorkJob, on: WorkHandlers): { stop(): void } {
  let child: ReturnType<typeof spawn> | null = null;
  let stopped = false, done = false;
  const finish = (r: { code: number; error?: string }) => { if (!done) { done = true; on.exit(r); } };

  const launch = async () => {
    const md = await new ProjectFiles(root).read(agentPath(job.employee)).catch(() => null);
    const argv = workArgv(job.runtime, job.employee.model, workPrompt(body(md), job.task), root);
    if (stopped) return finish({ code: -1 });
    const c = child = spawn(argv[0], argv.slice(1), { cwd: root, shell: false, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    if (c.pid) groups.add(c.pid);
    let buf = '', err = '';
    c.stdout!.setEncoding('utf8').on('data', (d: string) => {
      buf += d;
      const parts = buf.split('\n');
      buf = parts.pop()!;
      for (const p of parts) on.line(p.replace(/\r$/, ''));
      if (buf.length > 65536) { on.line(buf); buf = ''; } // 줄바꿈 없는 폭주 출력
    });
    c.stderr!.setEncoding('utf8').on('data', (d: string) => { err = (err + d).slice(-2000); });
    c.on('error', e => finish({ code: -1, error: e.message }));
    c.on('close', code => {
      if (c.pid) groups.delete(c.pid);
      if (buf) on.line(buf);
      finish(code === 0 ? { code } : { code: code ?? -1, ...(err.trim() ? { error: err.trim().split('\n').filter(l => l.trim()).at(-1)!.trim().slice(0, 200) } : {}) });
    });
  };
  launch().catch(e => finish({ code: -1, error: String(e?.message ?? e).slice(0, 200) })); // spawn·argv 조립이 던져도 exit는 한 번 간다

  return {
    stop() {
      stopped = true;
      const pid = child?.pid;
      if (!pid || done) return;
      killGroup(pid, 'SIGTERM');
      setTimeout(() => killGroup(pid, 'SIGKILL'), 2000).unref(); // 리더가 먼저 죽어도 SIGTERM을 무시하는 손주를 잡는다
    },
  };
}
