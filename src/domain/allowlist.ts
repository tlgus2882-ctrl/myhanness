import type { ToolEntry } from './tools';

const cli = (id: string, name: string, category: ToolEntry['category'], home: ToolEntry['home']): ToolEntry =>
  ({ id, name, category, home, install: { via: 'cli', argv: ['brew', 'install', id === 'github' ? 'gh' : id] } });
const mcp = (id: string, name: string, category: ToolEntry['category'], home: ToolEntry['home'], rest: string[]): ToolEntry =>
  ({ id, name, category, home, install: { via: 'mcp', argv: ['claude', 'mcp', 'add', '--scope', 'local', ...rest] } });

export const ALLOWLIST: ToolEntry[] = [
  cli('github', 'GitHub', 'code', 'teamA'), cli('vercel', 'Vercel', 'deploy', 'server'), cli('supabase', 'Supabase', 'db', 'data'),
  { id: 'notion', name: 'Notion', category: 'docs', home: 'ceo', install: { via: 'mcp',
    argv: ['claude', 'mcp', 'add', '--transport', 'http', '--scope', 'local', 'notion', 'https://mcp.notion.com/mcp'] } },
  // argv unverified: slack and serena registration forms
  mcp('slack', 'Slack', 'chat', 'ceo', ['--transport', 'http', 'slack', 'https://mcp.slack.com/mcp']),
  mcp('context7', 'Context7', 'docs', 'advice', ['context7', '--', 'npx', '-y', '@upstash/context7-mcp@4.9.8']),
  mcp('serena', 'Serena', 'code', 'teamA', ['serena', '--', 'uvx', '--from', 'git+https://github.com/oraios/serena@v2.1.0', 'serena', 'start-mcp-server']),
];
