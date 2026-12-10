import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const skill = readFileSync('skills/my-harness/SKILL.md', 'utf8');

test('개인 노션 ID가 없다', () => assert.ok(!skill.includes('4297f950258f8171aacacc13a9dcbdfb')));
test('프로젝트 출처 설정을 먼저 본다', () =>
  assert.ok(skill.indexOf('.claude/harness-source.json') < skill.indexOf('~/.claude/harness-source.json')));
test('출처가 없으면 템플릿을 제안한다', () => assert.match(skill, /templates\/HARNESS\.md/));
test('노션 실패 시 로컬 파일 순서', () => assert.match(skill, /HARNESS\.md.*docs\/HARNESS\.md.*~\/\.claude\/HARNESS\.md/s));
test('기억으로 채우지 않는다', () => assert.ok(skill.includes('기억이나 추측으로 하네스 내용을 채우지 않는다')));
