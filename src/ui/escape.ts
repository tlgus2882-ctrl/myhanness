import { useEffect, useRef } from 'react';

type Layer = { level: number; close: { current: () => void } };
const layers: Layer[] = [];
let listening = false;

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !layers.length || e.isComposing) return; // 한글 조합 중 Esc는 조합 취소이지 닫기가 아니다
  // 가장 높은 층, 같으면 나중에 등록된 층 하나만 닫는다
  const top = layers.reduce((a, b) => (b.level >= a.level ? b : a));
  top.close.current();
}

/** Esc는 active인 층 중 맨 위 하나만 닫는다. 층: 방 선택 1, 창 2, 가이드 단계 3, 가이드 메뉴 4. */
export function useEscape(onClose: () => void, level: number, active = true) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!active) return;
    const layer = { level, close };
    layers.push(layer);
    if (!listening) { window.addEventListener('keydown', onKey); listening = true; }
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      if (!layers.length) { window.removeEventListener('keydown', onKey); listening = false; }
    };
  }, [level, active]);
}
