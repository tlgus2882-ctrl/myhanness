import { expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Window } from '../../src/ui/Window';

test('입력칸이 있으면 입력칸으로', () => {
  render(<Window title="t" onClose={() => {}}><button>a</button><input aria-label="in" /></Window>);
  expect(document.activeElement).toBe(screen.getByLabelText('in'));
});
test('입력칸이 없으면 닫기 아닌 첫 버튼', () => {
  render(<Window title="t" onClose={() => {}}><button>확인</button><button>취소</button></Window>);
  expect(document.activeElement).toBe(screen.getByRole('button', { name: '확인' }));
});
test('아무것도 없으면 창 자체', () => {
  render(<Window title="t" onClose={() => {}}><p>x</p></Window>);
  expect(document.activeElement).toBe(screen.getByRole('dialog'));
});
test('닫으면 이전 포커스로 돌아온다', () => {
  const b = document.createElement('button'); document.body.append(b); b.focus();
  const r = render(<Window title="t" onClose={() => {}}><input /></Window>);
  r.unmount();
  expect(document.activeElement).toBe(b);
  b.remove();
});
test('이전 포커스 요소가 사라져도 오류 없이 넘어간다', () => {
  const b = document.createElement('button'); document.body.append(b); b.focus();
  const r = render(<Window title="t" onClose={() => {}}><input /></Window>);
  b.remove();
  expect(() => r.unmount()).not.toThrow();
});
