import { expect, test } from 'vitest';
import { runsProjectContent } from '../../src/domain/work';

test('넓힌 경고', () => {
  for (const c of ['node scripts/x.js', 'bash tools/run.sh', 'python x.py', 'python3 -m pkg', 'deno run.ts', 'npm run build', 'pnpm exec tool', 'yarn test', 'npx tool', 'pnpx tool', 'make', 'make all', '/usr/bin/node a/b.mjs'])
    expect(runsProjectContent(c.split(' ')), c).toBe(true);
  for (const c of ['mycli --run x', 'bash x', 'npm --version', 'node --version', 'gemini -p x', 'codex exec x'])
    expect(runsProjectContent(c.split(' ')), c).toBe(false);
});
