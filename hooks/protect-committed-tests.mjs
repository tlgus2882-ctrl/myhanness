#!/usr/bin/env node
// PreToolUse 훅: 커밋된 tests/ 파일을 고치는 것만 막는다. 새 테스트 파일 작성은 허용한다.
import { execFileSync } from 'node:child_process';
import { relative, resolve } from 'node:path';

const input = JSON.parse(await new Promise((ok) => {
  let s = ''; process.stdin.on('data', (c) => (s += c)).on('end', () => ok(s));
}));
const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const target = input.tool_input?.file_path || input.tool_input?.notebook_path;
if (!target) process.exit(0);

const rel = relative(root, resolve(root, target)).split('\\').join('/');
if (!rel.startsWith('tests/')) process.exit(0);

try {
  execFileSync('git', ['ls-files', '--error-unmatch', rel], { cwd: root, stdio: 'ignore' });
} catch {
  process.exit(0); // 아직 커밋 안 된 파일은 허용
}
console.error(`커밋된 테스트(${rel})는 고칠 수 없어요. 구현을 고치거나, 테스트를 바꿔야 하면 사용자에게 넘기세요.`);
process.exit(2);
