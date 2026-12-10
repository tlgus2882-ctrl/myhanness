import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const doc = readFileSync('templates/HARNESS.md', 'utf8');

test('제목이 v1.3', () => assert.match(doc.split('\n')[0], /^# 내 하네스 구조 v1\.3$/));
test('시작 설정 순서', () => assert.ok(doc.includes('유형 → 수준 → 팀 규모 → 저장소')));
test('큰 구성', () => assert.ok(doc.includes('코디네이터 → 오퍼레이터 → 워커')));
test('작은 구성', () => assert.ok(doc.includes('코디네이터 → 워커')));
test('오퍼레이터는 이슈 묶음 하나', () => assert.match(doc, /오퍼레이터.*이슈 묶음 하나/));
test('어드바이저는 고를 수 있음', () => assert.doesNotMatch(doc, /어드바이저.*Opus 고정/));
test('기존 공통 deny 유지', () => {
  for (const r of ['Bash(rm -rf *)', 'Edit(.github/workflows/**)']) assert.ok(doc.includes(r), r);
});
test('테스트 보호는 deny가 아니라 훅', () => {
  assert.ok(!doc.includes('"Edit(tests/**)"'));
  assert.ok(doc.includes('protect-committed-tests.mjs'));
});
