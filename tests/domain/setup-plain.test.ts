import { expect, test } from 'vitest';
import { SETUP } from '../../src/domain/setup';

const card = (s: string, c: string) => SETUP.find(x => x.id === s)!.cards.find(x => x.id === c)!;
test('선택지 설명은 쉬운 말', () => {
  expect(card('source', 'template').detail).toBe('AI 팀이 일하는 규칙 모음(하네스)을 기본값으로 바로 시작');
  expect(card('level', 'poc').detail).toBe('작게 빨리 만들어 확인해요 (처음이면 추천)');
  expect(card('level', 'poc').recommended).toBe(true);
  expect(card('level', 'enterprise').detail).toBe('오래 키울 큰 프로젝트용, 구조를 꼼꼼히 나눠요(클린 아키텍처·DDD)');
  expect(card('team-size', 'small').detail).toBe('상주 4명 + 일이 생기면 오는 워커 2명');
  expect(card('team-size', 'large').detail).toBe('상주 6명(워커 여럿을 나눠 맡는 오퍼레이터 2명 포함) + 워커 3명');
  expect(card('repo', 'private').detail).toBe('검사를 통과한 변경만 main에 합쳐요(브랜치 보호)');
  expect(card('repo', 'org').detail).toBe('여러 사람의 변경을 차례로 합쳐요(머지 큐)');
});
test('카드 id·순서는 그대로', () => {
  expect(SETUP.filter(s => ['source', 'level', 'team-size', 'repo'].includes(s.id)).map(s => s.cards.map(c => c.id))).toEqual(
    [['template', 'notion', 'file'], ['poc', 'enterprise'], ['small', 'large'], ['private', 'org']]);
});
