import { expect, test } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('처음엔 시작 설정 1/6과 코디네이터만', async () => {
  const s = await new MockOfficeApi().getState();
  expect(s.setupStep).toBe(0); expect(s.staff.map(e => e.role)).toEqual(['coordinator']);
  expect(s.decisions[0].id).toBe('setup-source');
});
test('시작 설정 6개를 답하면 팀이 들어오고 ADR 단계', async () => {
  const api = new MockOfficeApi();
  for (const id of ['source', 'type', 'level']) await api.answer(`setup-${id}`, (await api.getState()).decisions[0].cards[0].id);
  await api.answerText('setup-team-size', '큰 팀');
  await api.answer('setup-repo', (await api.getState()).decisions[0].cards[0].id);
  await api.answerText('setup-why', '진행 상황을 한눈에');
  const s = await api.getState();
  expect([s.setupStep, s.teamSize, s.stage]).toEqual([null, 'large', 'ADR']);
  expect(s.staff.filter(e => e.role === 'operator')).toHaveLength(2);
  expect(s.progress).toBe(0);
});
test('열린 질문에 카드로 답하면 거부, 늦은 답은 accepted false', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  await expect(api.answer('setup-why', 'x')).resolves.toEqual({ accepted: false });
  const o = new MockOfficeApi();
  for (const id of ['source', 'type', 'level', 'team-size', 'repo']) await o.answer(`setup-${id}`, (await o.getState()).decisions[0].cards[0].id);
  await expect(o.answer('setup-why', 'x')).rejects.toThrow();
});
test('연결 끊기 → 다시 연결은 설치를 건드리지 않는다', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  const p = await api.requestDisconnect('github');
  expect(p.preview.join('\n')).toContain('Bash(gh *)');
  await api.approve(p.approvalId);
  let s = await api.getState(); expect([s.installed.includes('github'), s.disconnected]).toEqual([true, ['github']]);
  await api.approve((await api.requestReconnect('github')).approvalId);
  s = await api.getState(); expect(s.disconnected).toEqual([]); expect(api.ran).toEqual([]);
});
test('삭제는 명령을 남기고 배치·직원 허용을 뺀다, 직접 추가한 도구는 목록에서도', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  await api.approve((await api.requestCustomInstall('brew install ripgrep')).approvalId);
  await api.approve((await api.requestDelete('ripgrep')).approvalId);
  const s = await api.getState();
  expect(s.tools.some(t => t.id === 'ripgrep')).toBe(false);
  expect(api.ran.at(-1)).toEqual(['brew', 'uninstall', 'ripgrep']);
});
test('이미 있는 이름의 직접 추가는 거부', async () => {
  await expect(new MockOfficeApi({ setupDone: true }).requestCustomInstall('brew install gh')).rejects.toThrow(/이미/);
});
test('방 제거는 직원을 옮기고 지운다', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small' });
  const p = await api.requestRemoveRooms(['review'], { 'reviewer-security': 'teamA', 'reviewer-design': 'teamA' });
  await api.approve(p.approvalId);
  const s = await api.getState();
  expect(s.rooms.some(r => r.id === 'review')).toBe(false);
  expect(s.staff.filter(e => e.role === 'reviewer').map(e => e.home)).toEqual(['teamA', 'teamA']);
});
test('모르는 값은 null, 보내기 실패는 reject', async () => {
  const api = new MockOfficeApi({ usageUnknown: true, failSend: true });
  expect((await api.getState()).usage).toEqual({ fiveHour: null, weekly: null, context: null });
  await expect(api.sendToCoordinator('안녕')).rejects.toThrow();
});
test('approve는 모르는 id와 재사용 id를 거부', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  await expect(api.approve('nope')).rejects.toThrow();
  const { approvalId } = await api.requestInstall('slack');
  await api.approve(approvalId); await expect(api.approve(approvalId)).rejects.toThrow();
});
test('Codex 직원은 도구 토글을 거부', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  await api.assignRole('advisor', { tool: 'Codex' });
  await expect(api.setEmployeeTool('advisor', 'notion', false)).rejects.toThrow();
});
test('getState는 복사본, context7 설치는 버전 확인 불가로 거부', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  (await api.getState()).installed.push('x');
  expect((await api.getState()).installed).toEqual(['github', 'notion', 'vercel']);
  await expect(api.requestInstall('context7')).rejects.toThrow();
});
