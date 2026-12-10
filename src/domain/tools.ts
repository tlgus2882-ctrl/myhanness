import type { RoomId } from './rooms';

export interface ToolEntry {
  id: string; name: string; category: 'docs' | 'chat' | 'code' | 'deploy' | 'db' | 'other';
  install: { via: 'cli' | 'mcp'; argv: string[] };
  home: RoomId; custom?: boolean; pkg?: string;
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

export function uninstallArgv(tool: ToolEntry): string[] | null {
  const { via, argv } = tool.install;
  if (via === 'mcp') return ['claude', 'mcp', 'remove', '--scope', 'local', tool.id];
  const pkg = stripVersion(tool.pkg ?? argv.at(-1) ?? '');
  switch (argv[0]) {
    case 'brew': return ['brew', 'uninstall', pkg];
    case 'npm': return ['npm', 'uninstall', '-g', pkg];
    case 'pnpm': return ['pnpm', 'remove', '-g', pkg];
    case 'pipx': return ['pipx', 'uninstall', pkg];
    default: return null;
  }
}

type Parsed = { ok: true; argv: string[]; type: 'cli' | 'mcp'; name: string; pkg: string } | { ok: false; reason: string };
const no = (reason: string): Parsed => ({ ok: false, reason });
const MCP_OPTS_WITH_VALUE = new Set(['-s', '--scope', '-t', '--transport', '-e', '--env', '-H', '--header']);
const SUBCOMMANDS: Record<string, string[]> = { brew: ['install'], npm: ['i', 'install'], pnpm: ['add', 'install'], pipx: ['install'] };

// shortcut: whitespace split only (no quoting), upgrade if quoted args are needed
export function parseInstall(cmd: string): Parsed {
  if (/[;&|`$<>\n\r]/.test(cmd)) return no('셸 기호(; & | ` $ < >)와 줄바꿈은 쓸 수 없어요');
  const argv = cmd.trim().split(/\s+/);
  const [head, sub] = argv;
  if (!['brew', 'npm', 'pnpm', 'pipx', 'claude', 'npx', 'uvx'].includes(head)) return no('brew, npm, pnpm, pipx, claude mcp add 명령만 쓸 수 있어요');
  if (head === 'npx' || head === 'uvx') return no('npx/uvx만으로는 설치가 아니에요. `claude mcp add <이름> -- npx ...` 모양으로 적어 주세요');
  if (head === 'claude') {
    if (sub !== 'mcp' || argv[2] !== 'add') return no('claude mcp add 명령만 쓸 수 있어요');
    let i = 3;
    while (i < argv.length && argv[i].startsWith('-') && argv[i] !== '--') i += MCP_OPTS_WITH_VALUE.has(argv[i]) ? 2 : 1;
    const name = argv[i];
    if (!name || name === '--') return no('MCP 서버 이름이 없어요');
    return { ok: true, argv, type: 'mcp', name, pkg: name };
  }
  if (!SUBCOMMANDS[head].includes(sub)) return no(`${head} ${SUBCOMMANDS[head][0]} 모양으로 적어 주세요`);
  const rest = argv.slice(2);
  if (head !== 'brew' && head !== 'pipx' && !rest.some(a => a === '-g' || a === '--global')) return no('전역 설치(-g)만 쓸 수 있어요');
  const pkgs = rest.filter(a => !a.startsWith('-'));
  if (pkgs.length !== 1) return no('한 번에 패키지 하나만 설치할 수 있어요');
  const pkg = stripVersion(pkgs[0]);
  return { ok: true, argv, type: 'cli', name: pkg.split('/').at(-1)!, pkg };
}
