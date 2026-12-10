import { useState } from 'react';
import type { OfficeApi } from '../app/OfficeApi';
import { TopBar } from './TopBar';
import { Window } from './Window';
import { useOffice } from './useOffice';
import './app.css';

export function App({ api }: { api: OfficeApi }) {
  const state = useOffice(api);
  const [zoom, setZoom] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [openWindow, setOpenWindow] = useState<string | null>(null); // 한 번에 창 하나
  if (!state) return null;
  return (
    <>
      <TopBar api={api} state={state} zoom={zoom} setZoom={setZoom} speed={speed} setSpeed={setSpeed} onGuide={() => setOpenWindow('guide')} />
      <main />
      {openWindow === 'guide' && <Window title="가이드" onClose={() => setOpenWindow(null)}><p>준비 중</p></Window>}
    </>
  );
}
