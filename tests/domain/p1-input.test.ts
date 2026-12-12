import { describe, expect, it } from 'vitest';
import { parseInstall } from '../../src/domain/tools';
import { validateRuntime } from '../../src/domain/runtimes';
import { addRoom, DEFAULT_ROOMS, layoutRooms } from '../../src/domain/rooms';

describe('#12 입력 검사', () => {
  it.each(['npm i -g owner/repo', 'pnpm add -g a/b', 'pipx install a/b', 'npm i -g foo\\bar'])('거절: %s', cmd => {
    expect(parseInstall(cmd).ok).toBe(false);
  });
  it.each([['npm i -g @scope/name@1.2.0', 'name'], ['brew install owner/tap/name', 'name'], ['pipx install ruff', 'ruff']])('통과: %s', (cmd, name) => {
    const r = parseInstall(cmd);
    expect(r.ok && r.name).toBe(name);
  });
  it('런타임 명령의 역슬래시를 거절한다', () => {
    const r = validateRuntime({ name: 'x', cmd: 'x \\ y', signal: 'text', models: '' }, []);
    expect(r).toHaveProperty('error');
    expect((r as { error: string }).error).toContain('\\');
  });
  it.each(['constructor', '__proto__'])('예약어 방 이름 %s', name => {
    const rooms = addRoom(DEFAULT_ROOMS, { name, kind: 'general', row: 1 });
    const room = rooms.at(-1)!;
    expect(room.id).toBe(`room-${name}`);
    expect(room.name).toBe(name);
    expect(layoutRooms(rooms).rects[room.id]).toBeDefined();
  });
});
