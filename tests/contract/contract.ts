import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OfficeApi } from '../../src/app/OfficeApi';

type Made = { api: OfficeApi; cleanup(): Promise<void> };

/** 시작 상태: 시작 설정 끝, github 설치됨 */
export function officeContract(name: string, make: () => Promise<Made>): void {
  describe(`OfficeApi 계약: ${name}`, () => {
    const made: Made[] = [];
    const mk = async () => { const m = await make(); made.push(m); return m.api; };
    afterEach(async () => { for (const m of made.splice(0)) await m.cleanup(); });

    it('subscribe는 지금 상태를 바로 보내지 않는다', async () => {
      const api = await mk(), fn = vi.fn();
      const off = api.subscribe(fn);
      expect(fn).toHaveBeenCalledTimes(0);
      off();
    });
    it('watchConsole은 구독하자마자 지금 버퍼를 보낸다', async () => {
      const api = await mk(), fn = vi.fn();
      const off = api.watchConsole('worker-1', fn);
      expect(fn.mock.calls[0][0]).toEqual([]);
      off();
    });
    it('모르는 승인 id는 거절', async () => {
      await expect((await mk()).approve('nope')).rejects.toThrow(/모르는 승인/);
    });
    it('같은 승인은 두 번 못 쓴다', async () => {
      const api = await mk();
      const p = await api.requestDisconnect('github');
      await api.approve(p.approvalId);
      await expect(api.approve(p.approvalId)).rejects.toThrow(/모르는 승인/);
    });
    it('적용이 실패한 승인은 버려진다', async () => {
      const api = await mk();
      const p1 = await api.requestDisconnect('github'), p2 = await api.requestDisconnect('github');
      await api.approve(p1.approvalId);
      await expect(api.approve(p2.approvalId)).rejects.toThrow(/연결된 도구가 아니에요/);
      await expect(api.approve(p2.approvalId)).rejects.toThrow(/모르는 승인/);
    });
    it('연결 끊기 미리보기는 settings.local.json과 규칙을 보인다', async () => {
      const p = await (await mk()).requestDisconnect('github');
      const text = p.preview.join('\n');
      expect(text).toContain('.claude/settings.local.json');
      expect(text).toContain('Bash(gh *)');
    });
    it('setToolBins: 목록 안 도구는 거절', async () => {
      await expect((await mk()).setToolBins('github', ['gh'])).rejects.toThrow('직접 추가한 CLI만 이름을 적을 수 있어요');
    });
  });
}
