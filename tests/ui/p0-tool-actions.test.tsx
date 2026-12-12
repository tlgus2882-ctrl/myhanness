import { expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { FurnitureWindow } from '../../src/ui/ToolWindows';
import { titleOf } from '../../src/ui/App';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';

const fx: Effects = {
  run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {},
  save: async () => {}, deliver: async () => {}, localIgnored: async () => true,
};
const show = async (toolId: string) => {
  const api = new MockOfficeApi({ setupDone: true });
  const state = await api.getState();
  render(<FurnitureWindow api={api} state={state} placementId={state.placements.find(p => p.toolId === toolId)!.id} open={() => {}} onClose={() => {}} />);
};

test('CLI 도구 가구 창이 세 버튼이 하는 일을 적는다', async () => {
  await show('github');
  expect(screen.getByText('가구만 치워요. 도구는 그대로예요')).toBeTruthy();
  expect(screen.getByText('직원들이 못 쓰게 막아요. 프로그램은 남아요')).toBeTruthy();
  expect(screen.getByText('프로그램을 지워요')).toBeTruthy();
  expect(screen.getByRole('button', { name: '삭제…' }).getAttribute('aria-describedby')).toBeTruthy();
});

test('MCP 도구는 삭제 설명이 MCP 등록을 지운다고 한다', async () => {
  await show('notion');
  expect(screen.getByText('Claude Code에서 MCP 등록을 지워요')).toBeTruthy();
});

test('결재 경고가 실제 동작과 맞다', async () => {
  const core = new OfficeCore(initialState({ setupDone: true }), fx);
  expect((await core.requestDisconnect('github')).warn).toBe('프로그램은 지우지 않아요. 직원들이 이 도구를 못 쓰게 차단 규칙만 더해요');
  expect((await core.requestDelete('github')).warn).toBe('프로그램을 컴퓨터에서 지워요');
  expect((await core.requestDelete('notion')).warn).toBe('Claude Code에서 MCP 등록을 지워요');
});

test('삭제 창 제목', async () => {
  const s = await new MockOfficeApi({ setupDone: true }).getState();
  const t = titleOf({ kind: 'toolState', toolId: 'github', action: 'delete' }, s)!.title;
  expect(t).toContain('삭제');
  expect(t).not.toContain('지우기');
});
