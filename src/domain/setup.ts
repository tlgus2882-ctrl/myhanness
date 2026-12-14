import { createDecision, type Card, type Decision } from './decision';
import type { TeamSize } from './team';

export const SETUP: { id: string; question: string; cards: Card[]; open?: boolean }[] = [
  { id: 'source', question: '하네스를 어디서 불러올까요?', cards: [
    { id: 'template', label: '템플릿으로 시작', detail: 'AI 팀이 일하는 규칙 모음(하네스)을 기본값으로 바로 시작', recommended: true },
    { id: 'notion', label: '내 노션 연결', detail: '노션의 내 하네스 페이지' },
    { id: 'file', label: 'HARNESS.md 지정', detail: '프로젝트 안 파일' }] },
  { id: 'type', question: '어떤 프로젝트인가요?', cards: [
    { id: 'web-app', label: '웹·앱', detail: 'UI + Mock API 프로토타입, Playwright 스모크', recommended: true },
    { id: 'new-type', label: '새 유형 만들기', detail: '웹·앱 블록과 같은 항목으로 새로' }] },
  { id: 'level', question: '어느 수준으로 만들까요?', cards: [
    { id: 'poc', label: 'PoC', detail: '작게 빨리 만들어 확인해요 (처음이면 추천)', recommended: true },
    { id: 'enterprise', label: '엔터프라이즈', detail: '오래 키울 큰 프로젝트용, 구조를 꼼꼼히 나눠요(클린 아키텍처·DDD)' }] },
  { id: 'team-size', question: '팀 규모를 골라 주세요', cards: [
    { id: 'small', label: '작은 구성', detail: '상주 4명 + 일이 생기면 오는 워커 2명', recommended: true },
    { id: 'large', label: '큰 구성', detail: '상주 6명(워커 여럿을 나눠 맡는 오퍼레이터 2명 포함) + 워커 3명' }] },
  { id: 'repo', question: '저장소와 머지 방식은요?', cards: [
    { id: 'private', label: '개인 비공개 · 브랜치 보호', detail: '검사를 통과한 변경만 main에 합쳐요(브랜치 보호)', recommended: true },
    { id: 'org', label: '조직 공개 · 머지 큐', detail: '여러 사람의 변경을 차례로 합쳐요(머지 큐)' }] },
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

export function legacySetupDecision(size: TeamSize): Decision {
  return createDecision({ id: 'legacy-setup', question: `이전 하네스 설정(${size === 'large' ? '큰' : '작은'} 구성)으로 시작 설정을 건너뛰었어요`, cards: [
    { id: 'keep', label: '그대로 쓰기' },
    { id: 'redo', label: '시작 설정 다시 하기', detail: '질문 6개를 처음부터 답해요. 지금 직원은 다시 만들어져요' }], risky: false, source: 'app', legacySetup: true });
}
