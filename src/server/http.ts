import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import type { OfficeApi } from '../app/OfficeApi';
import type { OfficeCore } from '../app/OfficeCore';
import { parseSignal } from '../domain/signals';

/** OfficeApi의 Promise 메서드 전부. subscribe·watch*는 SSE로 낸다. */
const CALLABLE = new Set([
  'getState', 'answer', 'answerText', 'sendToCoordinator', 'assignRole', 'setEmployeeTool', 'moveEmployee', 'setSeat',
  'addRoom', 'resizeRoom', 'placeTool', 'movePlacement', 'unplace', 'requestInstall', 'requestCustomInstall',
  'requestStatusLine', 'requestDisconnect', 'requestReconnect', 'requestDelete', 'recheckTool', 'setToolBins', 'requestAddEmployee', 'requestRemoveEmployees',
  'requestAddRuntime', 'requestTrustRuntime', 'requestTrustGemini', 'requestRemoveRooms', 'approve', 'setDisplayLevel', 'stopWork',
]);
const MAX_BODY = 1024 * 1024, CODE_TTL = 60_000, KEEPALIVE = 15_000;
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.map': 'application/json',
};

export interface ServerHandle { port: number; issueCode(): string; close(): Promise<void> }

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y); // 길이가 다르면 throw하므로 먼저 거른다
};

const str = (v: unknown, max: number) => typeof v === 'string' && v.length >= 1 && v.length <= max;
const askShape = (b: any) => // 모양만 본다. 카드 수·중복 같은 규칙은 askDecision이 던진다
  !!b && str(b.question, 500) && typeof b.risky === 'boolean' && (b.open === undefined || typeof b.open === 'boolean') && Array.isArray(b.cards) &&
  b.cards.every((c: any) => !!c && typeof c.id === 'string' && typeof c.label === 'string' &&
    (c.detail === undefined || typeof c.detail === 'string') && (c.recommended === undefined || typeof c.recommended === 'boolean'));

export async function startServer(opts: {
  api: OfficeApi; webRoot: string | null; token: string; port?: number;
  core?: Pick<OfficeCore, 'signal' | 'askDecision' | 'waitDecision' | 'assignWork'>; decisionWaitMs?: number;
}): Promise<ServerHandle> {
  const { api, token, core } = opts;
  const root = opts.webRoot && resolve(opts.webRoot);
  const codes = new Map<string, number>();
  let port = 0;

  const issueCode = () => {
    const now = Date.now();
    for (const [c, exp] of codes) if (exp <= now) codes.delete(c);
    const code = randomBytes(16).toString('hex');
    codes.set(code, now + CODE_TTL);
    return code;
  };
  const redeem = (code: string) => {
    const exp = codes.get(code);
    codes.delete(code);
    return exp !== undefined && exp > Date.now();
  };

  const send = (res: ServerResponse, status: number, body: string | Buffer, type = 'text/plain; charset=utf-8', extra: Record<string, string> = {}) => {
    res.writeHead(status, {
      'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'", ...extra,
    });
    res.end(body);
  };
  const json = (res: ServerResponse, status: number, v: unknown) => send(res, status, JSON.stringify(v), 'application/json');
  const forbid = (res: ServerResponse, msg = '접근할 수 없어요.') => send(res, 403, msg);

  const bearerOk = (req: IncomingMessage) => {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? '');
    return !!m && same(m[1], token);
  };
  const cookieOk = (req: IncomingMessage) => {
    for (const part of (req.headers.cookie ?? '').split(';')) {
      const i = part.indexOf('=');
      if (i > 0 && part.slice(0, i).trim() === 'office_token') return same(part.slice(i + 1).trim(), token);
    }
    return false;
  };
  const hostOriginOk = (req: IncomingMessage) => {
    const host = req.headers.host, origin = req.headers.origin;
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return false;
    return origin === undefined || origin === `http://127.0.0.1:${port}` || origin === `http://localhost:${port}`;
  };

  const readBody = (req: IncomingMessage, res: ServerResponse) => new Promise<string | null>(done => {
    const chunks: Buffer[] = [];
    let size = 0, over = false;
    req.on('data', (c: Buffer) => {
      if (over) return;
      size += c.length;
      if (size > MAX_BODY) {
        over = true;
        send(res, 413, '본문이 너무 커요.', 'text/plain; charset=utf-8', { Connection: 'close' });
        done(null);
      } else chunks.push(c);
    });
    req.on('end', () => { if (!over) done(Buffer.concat(chunks).toString('utf8')); });
    req.on('error', () => done(null));
  });

  const sse = (req: IncomingMessage, res: ServerResponse, subscribe: (write: (event: string, data: unknown) => void) => () => void) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'", Connection: 'keep-alive',
    });
    res.write(': ok\n\n');
    const off = subscribe((event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
    const timer = setInterval(() => res.write(': keepalive\n\n'), KEEPALIVE);
    res.on('close', () => { clearInterval(timer); off(); });
  };

  const serveStatic = async (pathname: string, res: ServerResponse) => {
    if (!root) return send(res, 404, '화면 파일이 없어요. pnpm build를 먼저 실행하세요.');
    let rel: string;
    try { rel = decodeURIComponent(pathname); } catch { return send(res, 400, '잘못된 주소예요.'); }
    if (rel.includes('\0')) return send(res, 400, '잘못된 주소예요.');
    let file = resolve(join(root, rel));
    if (file !== root && !file.startsWith(root + sep)) file = join(root, 'index.html'); // 밖으로 나가는 길은 SPA 진입점으로
    let data: Buffer;
    try { data = await readFile(file); } catch {
      file = join(root, 'index.html'); // 없는 파일·디렉터리는 SPA로
      try { data = await readFile(file); } catch { return send(res, 404, '화면 파일이 없어요.'); }
    }
    send(res, 200, data, MIME[extname(file)] ?? 'application/octet-stream');
  };

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    if (!hostOriginOk(req)) return forbid(res);
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
    const { pathname } = url, method = req.method ?? 'GET';

    if (method === 'GET' && pathname === '/' && url.searchParams.has('code')) {
      if (!redeem(url.searchParams.get('code')!)) {
        if (cookieOk(req)) return send(res, 302, '', 'text/plain; charset=utf-8', { Location: '/' }); // 이미 열려 있는 탭은 그냥 보낸다
        return forbid(res, '코드가 맞지 않거나 만료됐어요. 터미널에서 /harness-office:open을 다시 실행해 새 주소로 열어 주세요.');
      }
      return send(res, 302, '', 'text/plain; charset=utf-8', {
        Location: '/', 'Set-Cookie': `office_token=${token}; HttpOnly; SameSite=Strict; Path=/`,
      });
    }
    if (pathname === '/api/code') { // 쿠키로는 못 받는다(CSRF·XSS로 코드를 뽑지 못하게)
      if (method !== 'POST') return send(res, 405, '');
      if (!bearerOk(req)) return forbid(res);
      return json(res, 200, { code: issueCode() });
    }
    const wait = /^\/api\/decision\/([^/]+)\/wait$/.exec(pathname);
    if (pathname === '/api/signal' || pathname === '/api/decision' || pathname === '/api/work' || wait) { // 훅·MCP 전용. 브라우저(쿠키)가 위조하지 못하게 Bearer만
      if (!bearerOk(req)) return forbid(res);
      if (!core) return send(res, 404, '없는 주소예요.');
      if (wait) {
        if (method !== 'GET') return send(res, 405, '');
        let id: string;
        try { id = decodeURIComponent(wait[1]); } catch { return send(res, 400, '잘못된 주소예요.'); }
        const ac = new AbortController();
        res.on('close', () => ac.abort());
        const r = await core.waitDecision(id, opts.decisionWaitMs ?? 180_000, ac.signal);
        return res.destroyed ? undefined : json(res, 200, r);
      }
      if (method !== 'POST') return send(res, 405, '');
      const body = await readBody(req, res);
      if (body === null) return;
      let v: any;
      try { v = JSON.parse(body); } catch { return send(res, 400, 'JSON이 아니에요.'); }
      if (pathname === '/api/signal') {
        const s = parseSignal(v);
        if (!s) return send(res, 400, '신호 모양이 틀려요.');
        core.signal(s);
        return send(res, 204, '');
      }
      if (pathname === '/api/work') {
        if (!v || typeof v.employee !== 'string' || !/^[a-z0-9-]{1,40}$/.test(v.employee) || typeof v.task !== 'string' || !v.task.trim() || v.task.length > 8000)
          return send(res, 400, '직원과 할 일 모양이 틀려요.');
        return json(res, 200, { text: core.assignWork(v.employee, v.task) });
      }
      if (!askShape(v)) return send(res, 400, '결재 모양이 틀려요.');
      try { return json(res, 200, { id: core.askDecision({ question: v.question, cards: v.cards, risky: v.risky, open: v.open }) }); }
      catch (e) { return send(res, 400, e instanceof Error ? e.message : String(e)); }
    }
    if (!bearerOk(req) && !cookieOk(req)) return forbid(res, '터미널에 나온 주소로 다시 열어 주세요.');

    if (!pathname.startsWith('/api/')) {
      if (method !== 'GET' && method !== 'HEAD') return send(res, 405, '');
      return serveStatic(pathname, res);
    }
    if (pathname === '/api/health' && method === 'GET') return json(res, 200, { ok: true });
    if (pathname === '/api/events' && method === 'GET') return sse(req, res, write => api.subscribe(s => write('state', s)));
    if (pathname === '/api/watch' && method === 'GET') {
      const id = url.searchParams.get('id'), kind = url.searchParams.get('kind');
      if (!id || (kind !== 'console' && kind !== 'tool')) return send(res, 400, 'kind와 id가 필요해요.');
      return sse(req, res, write => (kind === 'console' ? api.watchConsole : api.watchToolLog).call(api, id, lines => write('lines', lines)));
    }
    if (pathname === '/api/call' && method === 'POST') {
      const body = await readBody(req, res);
      if (body === null) return;
      let call: { method?: unknown; args?: unknown };
      try { call = JSON.parse(body); } catch { return send(res, 400, 'JSON이 아니에요.'); }
      if (!call || typeof call.method !== 'string' || !CALLABLE.has(call.method)) return send(res, 400, '모르는 method예요.');
      if (call.args !== undefined && !Array.isArray(call.args)) return send(res, 400, 'args는 배열이어야 해요.');
      try {
        const value = await (api as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[call.method](...(call.args ?? []));
        return json(res, 200, { ok: true, value: value ?? null });
      } catch (e) {
        return json(res, 200, { ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    }
    send(res, 404, '없는 주소예요.');
  };

  const server = createServer((req, res) => {
    handle(req, res).catch(() => { if (!res.headersSent) send(res, 500, '서버 오류'); else res.end(); });
  });
  await new Promise<void>((ok, fail) => { server.once('error', fail); server.listen(opts.port ?? 0, '127.0.0.1', ok); });
  port = (server.address() as { port: number }).port;

  return {
    port, issueCode,
    close: () => new Promise<void>(done => { server.close(() => done()); server.closeAllConnections(); }),
  };
}
