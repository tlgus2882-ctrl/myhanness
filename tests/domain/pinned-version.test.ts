import { expect, test } from 'vitest';
import { pinnedVersion } from '../../src/domain/pinnedVersion';

test.each([
  [['context7', '--', 'npx', '-y', '@upstash/context7-mcp@4.9.8'], '4.9.8'],
  [['npx', '-y', 'pkg@1.2.3'], '1.2.3'],
  [['npx', '-y', '@scope/pkg'], undefined],
  [['npx', '-y', 'pkg'], undefined],
  [['tool', '--flag=a@b'], undefined],
  [['npx', 'a@1.0.0', 'b@2.0.0'], '2.0.0'],
])('%j -> %s', (argv, v) => { expect(pinnedVersion(argv)).toBe(v); });
