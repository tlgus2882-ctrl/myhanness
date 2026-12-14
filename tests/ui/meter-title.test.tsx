import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { TopBar } from '../../src/ui/TopBar';
import { initialState } from '../../src/app/OfficeCore';
import { meterTitle } from '../../src/domain/usage';

it('계기판 title은 meterTitle과 같다', () => {
  const at = new Date().toISOString();
  const state = { ...initialState({ setupDone: true }), usage: { fiveHour: 10, weekly: 20, context: 30 }, usageAt: at };
  render(<TopBar api={{} as never} state={state} zoom={1} setZoom={() => {}} speed={1} setSpeed={() => {}} onGuide={() => {}} open={() => {}} />);
  for (const [label, kind, used] of [['5시간 남은 양', 'fiveHour', 10], ['주간 남은 양', 'weekly', 20], ['컨텍스트 남은 양', 'context', 30]] as const) {
    expect(screen.getByLabelText(label).getAttribute('title')).toBe(meterTitle(kind, used, at, new Date()));
  }
});
