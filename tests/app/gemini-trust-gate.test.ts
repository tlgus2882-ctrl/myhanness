import { beforeEach, expect, test } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { geminiPreview, type GeminiScan } from '../../src/domain/geminiConfig';
import { createStaff } from '../../src/domain/team';

let started: unknown[], trusted: string[], scan: GeminiScan, inspected: number;
const worker = (id: string, name: string, tool: string) =>
  ({ id, role: 'worker', name, tool, model: '프로그램 기본값', status: '대기 중', home: null, at: null, activity: null, tools: [] }) as any;
const files = [{ path: '.gemini/settings.json', text: '{"mcpServers":{"a":{"command":"node","args":["x.js"]}}}' }];
const found = (fingerprint: string): GeminiScan => ({ kind: 'found', fingerprint, files });
const mk = (trustedGemini: string | null = null) => {
  const fx: Effects = {
    run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {},
    save: async () => {}, localIgnored: async () => true, deliver: async () => {},
    startWork: (job: any) => { started.push(job); return { stop() {} }; },
    inspectGemini: () => { inspected++; return scan; },
    trustGemini: async fp => { trusted.push(fp); },
  };
  const s = initialState({ setupDone: true });
  s.trustedGemini = trustedGemini;
  s.staff = [...createStaff('small'), worker('g', '제미', 'Gemini'), worker('c', '코덱', 'Codex')];
  return new OfficeCore(s, fx);
};
const DENY = '제미: 이 저장소의 Gemini 설정을 아직 승인하지 않았어요. 사무실 화면의 결재함에서 승인해 주세요.';
let core: OfficeCore;
beforeEach(() => { started = []; trusted = []; inspected = 0; scan = { kind: 'none' }; core = mk(); });

test('설정이 없는 저장소는 그대로 맡겨진다', async () => {
  expect(core.assignWork('g', 'a')).toBe('제미에게 맡겼어요. 결과는 받은 편지함으로 전해져요.');
  expect(started).toHaveLength(1);
  expect((await core.getState()).decisions).toHaveLength(0);
});
test('승인 안 된 설정은 거절하고 카드를 하나만 올린다', async () => {
  scan = found('A');
  expect(core.assignWork('g', 'a')).toBe(DENY);
  expect(core.assignWork('g', 'a')).toBe(DENY);
  expect(started).toEqual([]);
  const { decisions } = await core.getState();
  expect(decisions).toHaveLength(1);
  expect(decisions[0]).toMatchObject({
    question: '이 저장소의 Gemini 설정을 이 컴퓨터에서 쓰려면 승인이 필요해요', risky: true, source: 'app', geminiTrust: true,
    cards: [{ label: '승인 창 열기' }, { label: '나중에' }],
  });
});
test('같은 지문이면 맡겨지고, 바뀌면 다시 거절', () => {
  core = mk('A'); scan = found('A');
  expect(core.assignWork('g', 'a')).toContain('맡겼어요');
  scan = found('B');
  core = mk('A');
  expect(core.assignWork('g', 'a')).toBe(DENY);
});
test('blocked는 이유를 돌려주고 카드 없이 막는다', async () => {
  scan = { kind: 'blocked', reason: '너무 커요' };
  expect(core.assignWork('g', 'a')).toBe('제미: 너무 커요');
  expect(started).toEqual([]);
  expect((await core.getState()).decisions).toHaveLength(0);
});
test('Codex 직원은 검사하지 않는다', () => {
  scan = found('A');
  expect(core.assignWork('c', 'a')).toContain('맡겼어요');
  expect(inspected).toBe(0);
});
test('승인하면 지문이 기록되고 카드가 사라진다', async () => {
  scan = found('A'); core.assignWork('g', 'a');
  const p = await core.requestTrustGemini();
  expect(p).toMatchObject({
    title: 'Gemini 설정 승인', preview: geminiPreview(files), confirm: true,
    warn: '이 저장소에 들어 있는 Gemini 설정이에요. 승인하면 Gemini 직원이 일할 때 이 명령들이 실행될 수 있어요. 내용을 꼭 확인하세요',
  });
  await core.approve(p.approvalId);
  expect(trusted).toEqual(['A']);
  const st = await core.getState();
  expect(st.trustedGemini).toBe('A');
  expect(st.decisions.filter(d => d.status === 'open' && d.geminiTrust)).toHaveLength(0);
});
test('미리보기 뒤 설정이 바뀌면 승인되지 않는다', async () => {
  scan = found('A');
  const p = await core.requestTrustGemini();
  scan = found('B');
  await expect(core.approve(p.approvalId)).rejects.toThrow('설정이 바뀌었어요. 승인 창을 다시 열어 주세요');
  expect(trusted).toEqual([]);
});
test('요청이 거절되는 경우', async () => {
  await expect(core.requestTrustGemini()).rejects.toThrow('승인할 Gemini 설정이 없어요');
  scan = { kind: 'blocked', reason: '막혔어요' };
  await expect(core.requestTrustGemini()).rejects.toThrow('막혔어요');
  scan = found('A'); core = mk('A');
  await expect(core.requestTrustGemini()).rejects.toThrow('이미 승인한 설정이에요');
});
