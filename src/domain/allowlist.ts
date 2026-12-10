import type { ToolEntry } from './office';

const cli = (id: string, name: string, category: ToolEntry['category']): ToolEntry =>
  ({ id, name, category, install: { via: 'cli', argv: ['brew', 'install', id === 'github' ? 'gh' : id] } });
const mcp = (id: string, name: string, category: ToolEntry['category'], rest: string[]): ToolEntry =>
  ({ id, name, category, install: { via: 'mcp', argv: ['claude', 'mcp', 'add', '--scope', 'local', ...rest] } });

export const ALLOWLIST: ToolEntry[] = [
  cli('github', 'GitHub', 'code'), cli('vercel', 'Vercel', 'deploy'), cli('supabase', 'Supabase', 'db'),
  { id: 'notion', name: 'Notion', category: 'docs', install: { via: 'mcp',
    argv: ['claude', 'mcp', 'add', '--transport', 'http', '--scope', 'local', 'notion', 'https://mcp.notion.com/mcp'] } },
  // argv unverified: slack and serena registration forms
  mcp('slack', 'Slack', 'chat', ['--transport', 'http', 'slack', 'https://mcp.slack.com/mcp']),
  mcp('context7', 'Context7', 'docs', ['context7', '--', 'npx', '-y', '@upstash/context7-mcp@4.9.8']),
  mcp('serena', 'Serena', 'code', ['serena', '--', 'uvx', '--from', 'git+https://github.com/oraios/serena@v2.1.0', 'serena', 'start-mcp-server']),
];
