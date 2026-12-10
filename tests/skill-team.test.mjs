import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const skill = readFileSync('skills/my-harness/SKILL.md', 'utf8');
const setup = skill.slice(skill.indexOf('## 3. 시작 설정'), skill.indexOf('## 4.'));

test('질문 순서', () => {
  const at = (w) => setup.indexOf(w);
  assert.ok(at('프로젝트 유형') < at('**수준**') && at('**수준**') < at('**팀 규모**') && at('**팀 규모**') < at('**저장소'));
});
test('추천 기준을 보여 준다', () => assert.ok(setup.includes('이슈 묶음이 동시에 2개 이상')));
test('수준과 따로 묻는다', () => assert.ok(setup.includes('수준과 따로')));
test('팀 파일에 적는다', () => assert.ok(setup.includes('.claude/harness-team.json')));
