import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { sourceHash } from '../scripts/source-hash.mjs';

test('플러그인 안의 앱이 지금 소스로 빌드됐다', () =>
  assert.equal(readFileSync('plugins/harness-office/app/SOURCE_HASH', 'utf8').trim(), sourceHash('.'), '소스가 바뀌었어요. pnpm build:plugin 을 돌리고 커밋해 주세요.'));
test('빌드한 서버와 화면이 있다', () => {
  assert.ok(existsSync('plugins/harness-office/app/server/main.js'));
  assert.ok(existsSync('plugins/harness-office/app/web/index.html'));
});
test('마켓플레이스에 harness-office가 있고 버전이 맞다', () => {
  const m = JSON.parse(readFileSync('.claude-plugin/marketplace.json', 'utf8'));
  const p = JSON.parse(readFileSync('plugins/harness-office/.claude-plugin/plugin.json', 'utf8'));
  const e = m.plugins.find(x => x.name === 'harness-office');
  assert.equal(e.source, './plugins/harness-office');
  assert.equal(e.version, p.version);
});
test('open 명령이 있다', () => assert.match(readFileSync('plugins/harness-office/commands/open.md', 'utf8'), /open\.mjs/));
