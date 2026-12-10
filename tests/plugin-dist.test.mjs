import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const skill = readFileSync('skills/my-harness/SKILL.md', 'utf8');
const setup = skill.slice(skill.indexOf('## 3. 시작 설정'), skill.indexOf('## 4.'));
const doc = readFileSync('templates/HARNESS.md', 'utf8');

test('플러그인이 보호 훅을 동봉한다', () => assert.ok(existsSync('hooks/protect-committed-tests.mjs')));
test('스킬이 훅 복사를 안내한다', () => assert.ok(setup.includes('hooks/protect-committed-tests.mjs')));
test('하네스 원본 노트 폴백이 없다', () => assert.ok(!skill.includes('하네스 원본 노트')));
test('8장은 작성자 예시로 표시', () => assert.match(doc, /^## 8\. .*작성자 예시/m));
test('plugin.json에 repository', () =>
  assert.equal(JSON.parse(readFileSync('.claude-plugin/plugin.json', 'utf8')).repository, 'https://github.com/tlgus2882-ctrl/myhanness'));
