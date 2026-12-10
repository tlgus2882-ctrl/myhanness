import { createDecision, type Card, type Decision } from './decision';
import type { TeamSize } from './team';

export const SETUP: { id: string; question: string; cards: Card[]; open?: boolean }[] = [
  { id: 'source', question: '하네스를 어디서 불러올까요?', cards: [
    { id: 'template', label: '템플릿으로 시작', detail: '기본 하네스로 바로 시작', recommended: true },
    { id: 'notion', label: '내 노션 연결', detail: '노션의 내 하네스 페이지' },
    { id: 'file', label: 'HARNESS.md 지정', detail: '프로젝트 안 파일' }] },
  { id: 'type', question: '어떤 프로젝트인가요?', cards: [
    { id: 'web-app', label: '웹·앱', detail: 'UI + Mock API 프로토타입, Playwright 스모크', recommended: true },
    { id: 'new-type', label: '새 유형 만들기', detail: '웹·앱 블록과 같은 항목으로 새로' }] },
  { id: 'level', question: '어느 수준으로 만들까요?', cards: [
    { id: 'poc', label: 'PoC', detail: '최소 기능, 빠르게 확인' },
    { id: 'enterprise', label: '엔터프라이즈', detail: '클린 아키텍처, DDD' }] },
  { id: 'team-size', question: '팀 규모를 골라 주세요', cards: [
    { id: 'small', label: '작은 구성', detail: '직원 6명', recommended: true },
    { id: 'large', label: '큰 구성', detail: '직원 9명, 오퍼레이터 포함' }] },
  { id: 'repo', question: '저장소와 머지 방식은요?', cards: [
    { id: 'private', label: '개인 비공개 · 브랜치 보호', detail: 'PR 체크 통과 + 최신 상태 필수', recommended: true },
    { id: 'org', label: '조직 공개 · 머지 큐', detail: '여러 사람이 함께 머지' }] },
  { id: 'why', question: '무엇을 만들고 싶나요? 왜 만들고 싶은지도 알려 주세요', cards: [], open: true },
];

export function setupDecision(step: number): Decision {
  const s = SETUP[step];
  if (!s) throw new Error(`없는 설정 단계입니다: ${step}`);
  return createDecision({ id: `setup-${s.id}`, question: s.question, cards: s.cards, open: s.open, risky: false, source: 'app' });
}

export function teamSizeFromText(text: string): TeamSize {
  return /큰|크게|large/i.test(text) ? 'large' : 'small';
}
