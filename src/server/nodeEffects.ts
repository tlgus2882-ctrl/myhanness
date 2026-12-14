import { basename } from 'node:path';
import type { Effects } from '../app/effects';
import { agentMarkdown, agentPath } from '../domain/agentFile';
import script from '../../plugins/harness-office/statusline.mjs?raw';
import { editStatusLine, STATUSLINE_SAVED, STATUSLINE_SCRIPT, statusLineCommand } from '../domain/statusLine';
import { USAGE_FILE } from '../domain/usage';
import { editDeny, isBinName } from '../domain/settingsLocal';
import { LOCAL_FILE, TEAM_FILE, toFiles } from '../domain/teamFile';
import { mcpStatusOf, type ToolEntry } from '../domain/tools';
import { ProjectFiles } from './files';
import type { Runner } from './runner';
import { startWorkProcess } from './work';
import { scanGemini } from './geminiScan';
import { pinnedVersion } from '../domain/pinnedVersion';
import { addTrusted, setGeminiTrust } from './trustFile';

export const SETTINGS_LOCAL = '.claude/settings.local.json';
export const INBOX = '.claude/harness-office/inbox.txt';
const json = (v: unknown) => JSON.stringify(v, null, 2) + '\n';

async function binsOf(tool: ToolEntry, ok: (argv: string[]) => Promise<string | null>): Promise<string[]> {
  const pkg = tool.pkg ?? tool.install.argv.at(-1) ?? '';
  switch (tool.install.argv[0]) {
    case 'npm': case 'pnpm': {
      const out = await ok(['npm', 'view', pkg, 'bin', '--json']);
      const v: unknown = out ? JSON.parse(out) : null;
      if (typeof v === 'string') return [pkg.replace(/^@[^/]+\//, '').replace(/(?<=.)@.*$/, '')];
      return v && typeof v === 'object' ? Object.keys(v) : [];
    }
    case 'brew': {
      const out = await ok(['brew', 'list', '--formula', pkg]);
      return (out ?? '').split('\n').filter(l => l.includes('/bin/')).map(l => basename(l.trim()));
    }
    case 'pipx': {
      const out = await ok(['pipx', 'list', '--json']);
      const apps = out ? JSON.parse(out).venvs?.[pkg]?.metadata?.main_package?.apps : null;
      return Array.isArray(apps) ? apps : [];
    }
    default: return [];
  }
}

export function nodeEffects(root: string, runner: Runner): Effects {
  const files = new ProjectFiles(root);
  const exec = (argv: string[]) => runner.run(argv, { cwd: root });
  return {
    async run(argv) {
      const { code, stderr } = await exec(argv);
      if (code !== 0) throw new Error(`명령이 실패했어요 (${argv.join(' ')}, 종료 코드 ${code}): ${stderr.slice(-200)}`);
    },
    async detectBins(tool) {
      try {
        const bins = await binsOf(tool, async argv => { const r = await exec(argv); return r.code === 0 ? r.stdout : null; });
        return [...new Set(bins.filter(b => typeof b === 'string' && isBinName(b)))];
      } catch { return []; }
    },
    async setDeny(add, remove) {
      await files.write(SETTINGS_LOCAL, editDeny(await files.read(SETTINGS_LOCAL), add, remove)); // 깨졌으면 여기서 reject, 쓰지 않는다
    },
    async setStatusLine(on) {
      const saved = await files.read(STATUSLINE_SAVED).then(t => (t ? JSON.parse(t) : null), () => null).catch(() => null);
      const r = editStatusLine(await files.read(SETTINGS_LOCAL), on, statusLineCommand(root), saved); // 깨졌으면 여기서 reject, 아무것도 쓰지 않는다
      if (on) await files.write(STATUSLINE_SCRIPT, script); // 이미 걸려 있어도 스크립트는 최신으로
      if (!r.changed) return;
      await files.write(SETTINGS_LOCAL, r.text);
      await files.write(STATUSLINE_SAVED, json(r.saved));
    },
    writeAgent: (e, limitTools) => files.write(agentPath(e), agentMarkdown(e, limitTools)),
    removeAgent: e => files.remove(agentPath(e)),
    async save(state, setupAnswers) {
      const { team, local } = toFiles(state, setupAnswers);
      await files.write(TEAM_FILE, json(team));
      await files.write(LOCAL_FILE, json(local));
    },
    saveUsage: (u, at) => files.write(USAGE_FILE, json({ version: 1, ...u, at })),
    trustRuntime: rt => addTrusted(root, rt),
    inspectGemini: () => scanGemini(root),
    trustGemini: fp => setGeminiTrust(root, fp),
    installVersion: t => pinnedVersion(t.install.argv),
    async mcpStatus(id) { const r = await runner.run(['claude', 'mcp', 'get', id], { cwd: root, timeoutMs: 10_000 }); return r.code === 0 ? mcpStatusOf(r.stdout) : 'unknown'; },
    startWork: (job, on) => startWorkProcess(root, job, on),
    deliver: text => files.append(INBOX, text.replace(/\r?\n/g, ' ') + '\n'),
    async localIgnored() { return (await exec(['git', 'check-ignore', '-q', SETTINGS_LOCAL])).code !== 1; }, // 1만 "무시 안 됨". 저장소가 아니면(128) true
  };
}
