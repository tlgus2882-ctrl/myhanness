import { expect, test } from 'vitest';
import { mcpStatusOf } from '../../src/domain/tools';

test.each([
  ['notion:\n  Scope: Local\n  Status: ! Needs authentication\n', 'needsAuth'],
  ['  Status: ✔ Connected', 'connected'],
  ['', 'unknown'],
  ['No MCP server named x', 'unknown'],
])('mcpStatusOf(%j) → %s', (out, want) => { expect(mcpStatusOf(out)).toBe(want); });
