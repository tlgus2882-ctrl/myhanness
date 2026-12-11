import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { sourceHash } from './source-hash.mjs';

const app = 'plugins/harness-office/app';
rmSync(app, { recursive: true, force: true });
mkdirSync(app, { recursive: true });
cpSync('dist/web', `${app}/web`, { recursive: true });
cpSync('dist/server', `${app}/server`, { recursive: true });
writeFileSync(`${app}/SOURCE_HASH`, `${sourceHash('.')}\n`);
