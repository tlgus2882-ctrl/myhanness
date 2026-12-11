import { startServer } from './http';

/** 저장해 둔 포트를 다시 쓰고, 이미 쓰고 있으면 빈 포트로 넘어간다(열린 탭이 같은 주소로 다시 붙게) */
export async function startPreferring(opts: Parameters<typeof startServer>[0], port?: number) {
  try { return await startServer({ ...opts, port }); } catch (e) {
    if (port === undefined || (e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e;
    return startServer({ ...opts, port: 0 });
  }
}
