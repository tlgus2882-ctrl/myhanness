import { test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

const room = (c: HTMLElement, id: string) => c.querySelector(`[data-room="${id}"]`) as HTMLElement;
test('빈 방에만 용도 글씨, 방 창에도', async () => {
  const { container } = render(<App api={new MockOfficeApi({ setupDone: true, teamSize: 'small' })} />);
  await screen.findByRole('button', { name: /코디네이터, 코디네이터/ });
  expect(room(container, 'data')).toHaveTextContent('DB·데이터 도구를 두는 방');
  expect(room(container, 'server')).not.toHaveTextContent('배포·서버 도구를 두는 방');
  expect(room(container, 'review')).not.toHaveTextContent('리뷰어가 결과물을 검사하는 방');
  await userEvent.dblClick(room(container, 'data'));
  expect(within(screen.getByRole('dialog')).getByText('DB·데이터 도구를 두는 방')).toBeInTheDocument();
});
