import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const walk = (root, dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap(e => {
  const rel = `${dir}/${e.name}`;
  return e.isDirectory() ? walk(root, rel) : [rel];
});

/** 앱 소스가 바뀌었는지 알아보는 해시. 경로는 정렬한 posix 상대 경로. */
export function sourceHash(root) {
  const files = [...walk(root, 'src').sort(), 'index.html', 'vite.config.ts', 'package.json', 'pnpm-lock.yaml', 'plugins/harness-office/statusline.mjs'];
  const h = createHash('sha256');
  for (const f of files) h.update(f).update('\0').update(readFileSync(join(root, f))).update('\0');
  return h.digest('hex');
}
