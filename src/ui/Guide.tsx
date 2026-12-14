import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { useEscape } from './escape';

export const SEEN_KEY = 'harness.guide.seen';
export const STEPS: { name: string; text: string; target: string }[] = [
  { name: '결재함', target: '.mailbox', text: '처음에는 여기서 시작 설정(질문 6개)부터 해요. 결재 1건을 눌러 보세요. 직원이 "이거 해도 될까요?" 하고 물어보는 곳이에요. 결재 건수가 쌓이면 여기를 눌러 허락하거나 거절하세요.' },
  { name: '직원', target: '[data-testid="employee"]', text: '일하는 AI예요. 누르면 이름·역할·하는 일을 볼 수 있고, 여기서 일을 시키거나 내보낼 수도 있어요.' },
  { name: '가구', target: '[aria-label*=" 가구"]', text: '방에 놓인 가구는 연결한 도구예요. 켜져 있으면 밝게, 꺼져 있으면 어둡게 보여요. 눌러서 연결을 관리하세요.' },
  { name: '건설 메뉴', target: 'nav[aria-label="건설 메뉴"]', text: '아래 메뉴에서 방·직원·도구를 늘려요. 방을 먼저 고르고 도구를 설치하면 그 방에 놓여요.' },
  { name: '재화', target: '.meter', text: '⚡5시간·🗓주간 사용 한도와 🧠컨텍스트가 얼마나 남았는지예요. 70%를 넘게 쓰면 노랑, 80%면 빨강이 돼요.' },
  { name: '진행 단계', target: '.stages', text: '지금 일이 어느 단계인지 보여줘요. 파란 칸이 현재 단계이고, 알 수 있을 때만 진행률(%)도 같이 나와요.' },
  { name: '코디네이터와 대화', target: 'input[aria-label="코디네이터에게 말하기"]', text: '아래 입력창에 하고 싶은 일을 적으면 코디네이터가 직원들에게 나눠 줘요.' },
  { name: '확대·축소', target: '[aria-label="확대 비율"]', text: '위쪽 ＋/−로 사무실을 확대·축소해요. 빈 곳에서 스페이스바를 누르면 50%로 전체가 보이고, 방을 두 번 누르면 방 크기 창이 열려요.' },
];
export type GuideState = null | 'menu' | { tour: true; i: number } | { tour: false; i: number };

export function GuideMenu({ onPick, onClose }: { onPick: (i: number | 'all') => void; onClose: () => void }) {
  useEscape(onClose, 4);
  return (
    <div className="guide-menu" role="menu" aria-label="가이드 메뉴">
      <button role="menuitem" onClick={() => onPick('all')}>처음부터 둘러보기</button>
      {STEPS.map((s, i) => <button key={s.name} role="menuitem" onClick={() => onPick(i)}>{s.name}</button>)}
    </div>
  );
}

const SETUP_LEAD = '처음에는 여기서 시작 설정(질문 6개)부터 해요. ';
/** 여러 대상을 모두 감싸는 사각형. 없으면 undefined */
export function unionRect(rs: DOMRect[]): DOMRect | undefined {
  if (!rs.length) return undefined;
  const l = Math.min(...rs.map(r => r.left)), t = Math.min(...rs.map(r => r.top));
  const r = Math.max(...rs.map(r => r.left + r.width)), b = Math.max(...rs.map(r => r.top + r.height));
  return new DOMRect(l, t, r - l, b - t);
}

export function GuideStep({ i, tour, onNext, onDone, zoom, pan, setupDone }: { i: number; tour: boolean; onNext: () => void; onDone: () => void; zoom?: number; pan?: readonly number[]; setupDone?: boolean }) {
  const s = STEPS[i];
  const text = i === 0 && setupDone ? s.text.replace(SETUP_LEAD, '') : s.text;
  const [rect, setRect] = useState<DOMRect>();
  const primary = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { // 대상이 없으면 스포트라이트 없이 글만
    const measure = () => setRect(unionRect([...document.querySelectorAll(s.target)].map(e => e.getBoundingClientRect())));
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [s.target, zoom, pan]);
  useEffect(() => { primary.current?.focus(); }, []);
  useEscape(onDone, 3);
  const last = i === STEPS.length - 1;
  const trap = (e: React.KeyboardEvent<HTMLElement>) => { // Tab이 창 밖으로 새지 않게 첫·끝 버튼에서 되돌린다
    if (e.key !== 'Tab') return;
    const b = e.currentTarget.querySelectorAll('button'), [first, end] = [b[0], b[b.length - 1]];
    const out = e.shiftKey ? e.target === first : e.target === end;
    if (out) { e.preventDefault(); (e.shiftKey ? end : first).focus(); }
  };
  return (
    <>
      {rect && <div className="guide-spot" style={{ left: rect.left - 4, top: rect.top - 4, width: rect.width + 8, height: rect.height + 8 }} />}
      <div className={rect && rect.top > window.innerHeight / 2 ? 'guide-box top' : 'guide-box'} role="dialog" onKeyDown={trap} aria-label={tour ? `가이드 ${i + 1}/${STEPS.length} · ${s.name}` : `가이드 · ${s.name}`}>
        <b>{tour ? `${i + 1}/${STEPS.length} · ` : ''}{s.name}</b>
        <p>{text}</p>
        <div className="guide-btns">
          {tour ? <>
            {!last && <button onClick={onDone}>건너뛰기</button>}
            <button ref={primary} className="on" onClick={last ? onDone : onNext}>{last ? '끝' : '다음'}</button>
          </> : <button ref={primary} className="on" onClick={onDone}>닫기</button>}
        </div>
      </div>
    </>
  );
}
