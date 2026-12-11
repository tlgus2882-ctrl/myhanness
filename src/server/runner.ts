import { spawn } from 'node:child_process';

export interface Runner {
  run(argv: string[], opts: { cwd: string; timeoutMs?: number }): Promise<{ code: number; stdout: string; stderr: string }>;
}

export const spawnRunner: Runner = {
  run: (argv, { cwd, timeoutMs = 300000 }) => new Promise(resolve => {
    let stdout = '', stderr = '', done = false;
    const finish = (code: number) => { if (!done) { done = true; clearTimeout(timer); resolve({ code, stdout, stderr }); } };
    const child = spawn(argv[0], argv.slice(1), { cwd, shell: false });
    const timer = setTimeout(() => { child.kill(); finish(-1); }, timeoutMs);
    child.stdout.on('data', d => { stdout += d; });
    child.stderr.on('data', d => { stderr += d; });
    child.on('error', e => { stderr += e.message; finish(-1); }); // 명령이 없으면 error로 온다
    child.on('close', code => finish(code ?? -1));
  }),
};
