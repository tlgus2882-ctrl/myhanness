export type Channel = 'app' | 'chat';
export interface Card { id: string; label: string; detail?: string; recommended?: boolean }
export interface Decision {
  id: string; question: string; cards: Card[]; risky: boolean; source: 'claude' | 'app';
  status: 'open' | 'answered'; movedToChat: boolean; open?: boolean; toolRequest?: string; runtimeTrust?: string; geminiTrust?: boolean; legacySetup?: boolean;
  answer?: { cardId?: string; text?: string; via: Channel };
}

export function createDecision(input: Omit<Decision, 'status' | 'movedToChat' | 'answer'>): Decision {
  const { cards } = input;
  if (input.open ? cards.length !== 0 : cards.length < 2 || cards.length > 4) throw new Error('카드는 2~4장이어야 합니다(열린 질문은 0장)');
  if (new Set(cards.map(c => c.id)).size !== cards.length) throw new Error('카드 id가 중복되었습니다');
  if (input.risky && cards.some(c => c.recommended)) throw new Error('위험한 결재에는 추천 표시를 붙일 수 없습니다');
  return { ...input, cards: cards.map(c => ({ ...c })), status: 'open', movedToChat: false };
}

export function answerDecision(d: Decision, cardId: string, via: Channel): { decision: Decision; accepted: boolean } {
  if (!d.cards.some(c => c.id === cardId)) throw new Error(`없는 카드입니다: ${cardId}`);
  if (d.status === 'answered') return { decision: { ...d }, accepted: false };
  return { decision: { ...d, status: 'answered', answer: { cardId, via } }, accepted: true };
}

export function timeOut(d: Decision): Decision {
  return d.status === 'answered' ? { ...d } : { ...d, movedToChat: true };
}

export function answerText(d: Decision, text: string, via: Channel): { decision: Decision; accepted: boolean } {
  const t = text.trim();
  if (!t) throw new Error('답이 비어 있습니다');
  if (d.status === 'answered') return { decision: { ...d }, accepted: false };
  return { decision: { ...d, status: 'answered', answer: { text: t, via } }, accepted: true };
}
