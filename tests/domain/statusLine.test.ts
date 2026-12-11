import { describe, expect, it } from 'vitest';
import { editStatusLine, isOurs, statusLineCommand, STATUSLINE_PREVIEW } from '../../src/domain/statusLine';
import { BAD } from '../../src/domain/settingsLocal';

const CMD = 'node "/p/.claude/harness-office/statusline.mjs"';
const ours = { type: 'command', command: CMD };
const j = (o: unknown) => JSON.stringify(o, null, 2) + '\n';

describe('statusLine', () => {
  it('켜기: 파일이 없으면 만든다', () => {
    const r = editStatusLine(null, true, CMD, null);
    expect(JSON.parse(r.text)).toEqual({ statusLine: ours });
    expect(r.saved).toBeNull();
    expect(r.changed).toBe(true);
  });
  it('켜기: 사용자 statusLine을 saved로 넘기고 다른 키는 둔다', () => {
    const mine = { type: 'command', command: 'my.sh' };
    const r = editStatusLine(j({ statusLine: mine, permissions: { deny: ['x'] } }), true, CMD, null);
    expect(JSON.parse(r.text)).toEqual({ statusLine: ours, permissions: { deny: ['x'] } });
    expect(r.saved).toEqual(mine);
    expect(r.changed).toBe(true);
  });
  it('켜기: 이미 우리 것이면 그대로', () => {
    const t = j({ statusLine: ours });
    const saved = { type: 'command', command: 'old' };
    const r = editStatusLine(t, true, CMD, saved);
    expect(r).toEqual({ text: t, saved, changed: false });
  });
  it('끄기: saved 객체로 되돌린다', () => {
    const mine = { type: 'command', command: 'my.sh' };
    const r = editStatusLine(j({ statusLine: ours, a: 1 }), false, CMD, mine);
    expect(JSON.parse(r.text)).toEqual({ statusLine: mine, a: 1 });
    expect(r.saved).toBeNull();
    expect(r.changed).toBe(true);
  });
  it('끄기: saved가 null이면 키를 지운다', () => {
    const r = editStatusLine(j({ statusLine: ours, a: 1 }), false, CMD, null);
    expect(JSON.parse(r.text)).toEqual({ a: 1 });
    expect(r.saved).toBeNull();
    expect(r.changed).toBe(true);
  });
  it('끄기: 우리 것이 아니면 건드리지 않는다', () => {
    const t = j({ statusLine: { type: 'command', command: 'my.sh' } });
    const r = editStatusLine(t, false, CMD, null);
    expect(r.text).toBe(t);
    expect(r.changed).toBe(false);
  });
  it('깨진 JSON/비객체는 editDeny와 같은 오류', () => {
    expect(() => editStatusLine('{', true, CMD, null)).toThrow(BAD);
    expect(() => editStatusLine('[]', false, CMD, null)).toThrow(BAD);
    expect(() => editStatusLine('null', true, CMD, null)).toThrow(BAD);
  });
  it('isOurs', () => {
    expect(isOurs(ours)).toBe(true);
    expect(isOurs({ command: 1 })).toBe(false);
    expect(isOurs(null)).toBe(false);
    expect(isOurs('harness-office/statusline.mjs')).toBe(false);
  });
  it('command와 preview', () => {
    expect(statusLineCommand('/p q')).toBe('node "/p q/.claude/harness-office/statusline.mjs"');
    expect(STATUSLINE_PREVIEW(true)).toEqual([
      '.claude/settings.local.json의 statusLine을 하네스 오피스 스크립트로 바꿔요',
      '.claude/harness-office/statusline.mjs를 만들어요',
      '쓰던 statusLine이 있으면 그 출력이 그대로 보여요',
    ]);
    expect(STATUSLINE_PREVIEW(false)).toEqual(['.claude/settings.local.json의 statusLine을 원래대로 되돌려요']);
  });
});
