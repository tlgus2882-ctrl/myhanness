import type { RoomId } from './rooms';

export interface ToolEntry {
  id: string; name: string; category: 'docs' | 'chat' | 'code' | 'deploy' | 'db' | 'other';
  install: { via: 'cli' | 'mcp'; argv: string[] };
  home: RoomId; custom?: boolean; pkg?: string; bins?: string[]; // bins: 직접 추가한 CLI의 실행 명령 이름
}
export type ToolState = 'connected' | 'disconnected' | 'uninstalled';
export interface Placement { id: string; toolId: string; room: RoomId; at?: [number, number] }

export function toolState(id: string, installed: string[], disconnected: string[]): ToolState {
  if (!installed.includes(id)) return 'uninstalled';
  return disconnected.includes(id) ? 'disconnected' : 'connected';
}

const stripVersion = (p: string) => p.replace(/(?<=.)@.*$/, ''); // keeps a leading @scope/

export function denyRule(tool: ToolEntry): string {
  if (tool.install.via === 'mcp') return `mcp__${tool.id}`;
  return `Bash(${tool.custom ? tool.name : tool.install.argv.at(-1)} *)`;
}

export function denyRules(tool: ToolEntry): string[] {
  if (tool.install.via === 'mcp') return [`mcp__${tool.id}`];
  if (!tool.custom) return [denyRule(tool)];
  if (!tool.bins?.length) throw new Error('실행 명령 이름을 몰라 연결을 끊을 수 없어요. 도구 창에서 이름을 적어 주세요');
  return tool.bins.map(b => `Bash(${b} *)`);
}

export function uninstallArgv(tool: ToolEntry): string[] | null {
  const { via, argv } = tool.install;
  if (via === 'mcp') return ['claude', 'mcp', 'remove', '--scope', 'local', tool.id];
  const raw = tool.pkg ?? argv.at(-1) ?? '';
  const pkg = argv[0] === 'npm' || argv[0] === 'pnpm' ? stripVersion(raw) : raw; // brew keeps python@3.12
  switch (argv[0]) {
    case 'brew': return ['brew', 'uninstall', pkg];
    case 'npm': return ['npm', 'uninstall', '-g', pkg];
    case 'pnpm': return ['pnpm', 'remove', '-g', pkg];
    case 'pipx': return ['pipx', 'uninstall', pkg];
    default: return null;
  }
}

import { SHELL_CHARS, SHELL_MSG } from './shell';

type Parsed = { ok: true; argv: string[]; type: 'cli' | 'mcp'; name: string; pkg: string } | { ok: false; reason: string };
const no = (reason: string): Parsed => ({ ok: false, reason });
const SUBCOMMANDS: Record<string, string[]> = { brew: ['install'], npm: ['i', 'install'], pnpm: ['add', 'install'], pipx: ['install'] };
const CLI_FLAGS: Record<string, string[]> = { brew: ['--cask'], npm: ['-g', '--global'], pnpm: ['-g', '--global'], pipx: [] };
const BREW_RE = /^@?\w[\w.-]*(\/\w[\w.-]*)*(@[\w.^~-]+)?$/; // segments start with a word char: rejects ./x
const PKG_RE = /^(@\w[\w.-]*\/)?\w[\w.-]*(@[\w.^~-]+)?$/; // npm·pnpm·pipx: owner/repo(깃허브 줄임)를 거절한다

// shortcut: whitespace split only (no quoting), upgrade if quoted args are needed
export function parseInstall(cmd: string): Parsed {
  if (SHELL_CHARS.test(cmd)) return no(SHELL_MSG);
  const argv = cmd.trim().split(/\s+/);
  const [head, sub] = argv;
  if (!['brew', 'npm', 'pnpm', 'pipx', 'claude', 'npx', 'uvx'].includes(head)) return no('brew, npm, pnpm, pipx, claude mcp add 명령만 쓸 수 있어요');
  if (head === 'npx' || head === 'uvx') return no('npx/uvx만으로는 설치가 아니에요. `claude mcp add <이름> -- npx ...` 모양으로 적어 주세요');
  if (head === 'claude') {
    if (sub !== 'mcp' || argv[2] !== 'add') return no('claude mcp add 명령만 쓸 수 있어요');
    let name: string | undefined;
    for (let i = 3; i < argv.length && argv[i] !== '--'; i++) { // options are checked wherever they appear, until the server command
      if (!argv[i].startsWith('-')) { name ??= argv[i]; continue; }
      const [flag, val] = [argv[i], argv[i + 1]];
      const okOpt = (['-t', '--transport'].includes(flag) && ['http', 'sse', 'stdio'].includes(val))
        || (['-s', '--scope'].includes(flag) && val === 'local');
      if (!okOpt) return no('MCP 옵션은 --transport(http|sse|stdio)와 --scope local만 쓸 수 있어요');
      i++;
    }
    if (!name) return no('MCP 서버 이름이 없어요');
    if (!/^[\w-]+$/.test(name)) return no('MCP 서버 이름은 영문·숫자·_·-만 쓸 수 있어요');
    return { ok: true, argv, type: 'mcp', name, pkg: name };
  }
  if (!SUBCOMMANDS[head].includes(sub)) return no(`${head} ${SUBCOMMANDS[head][0]} 모양으로 적어 주세요`);
  const rest = argv.slice(2);
  if (head !== 'brew' && head !== 'pipx' && !rest.some(a => a === '-g' || a === '--global')) return no('전역 설치(-g)만 쓸 수 있어요');
  const bad = rest.find(a => a.startsWith('-') && !CLI_FLAGS[head].includes(a));
  if (bad) return no(`허용되지 않는 옵션이에요: ${bad}`);
  const pkgs = rest.filter(a => !a.startsWith('-'));
  if (pkgs.length !== 1) return no('한 번에 패키지 하나만 설치할 수 있어요');
  if (!(head === 'brew' ? BREW_RE : PKG_RE).test(pkgs[0])) return no('패키지 이름 모양이 올바르지 않아요 (URL·경로는 쓸 수 없어요)');
  const pkg = head === 'npm' || head === 'pnpm' ? stripVersion(pkgs[0]) : pkgs[0];
  const name = pkg.split('/').at(-1)!;
  if (!/^[\w@./-]+$/.test(name) || !/^[\w@./-]+$/.test(pkg)) return no('도구 이름에 쓸 수 없는 글자가 있어요');
  return { ok: true, argv, type: 'cli', name, pkg };
}

/** `claude mcp get <id>` 출력의 Status 줄을 읽는다. 알 수 없으면 unknown(인증 필요로 잘못 보이지 않게) */
export function mcpStatusOf(stdout: string): 'connected' | 'needsAuth' | 'unknown' {
  const line = /^\s*Status:(.*)$/m.exec(stdout)?.[1] ?? '';
  return /Needs authentication/i.test(line) ? 'needsAuth' : /\bConnected\b/i.test(line) ? 'connected' : 'unknown';
}
