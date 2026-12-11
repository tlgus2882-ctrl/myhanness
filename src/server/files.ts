import { appendFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { assertWritable } from '../domain/guard';

let seq = 0;

export class ProjectFiles {
  constructor(private root: string) {}
  private abs(rel: string) { return join(this.root, rel); }

  async read(rel: string): Promise<string | null> {
    try { return await readFile(this.abs(rel), 'utf8'); } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }
  async write(rel: string, text: string, mode?: number): Promise<void> {
    assertWritable(rel);
    const path = this.abs(rel), tmp = `${path}.${process.pid}.${++seq}.tmp`;
    await mkdir(dirname(path), { recursive: true });
    try {
      await writeFile(tmp, text, { mode });
      await rename(tmp, path);
    } catch (e) { await rm(tmp, { force: true }); throw e; }
  }
  async append(rel: string, text: string): Promise<void> {
    assertWritable(rel);
    await mkdir(dirname(this.abs(rel)), { recursive: true });
    await appendFile(this.abs(rel), text);
  }
  async remove(rel: string): Promise<void> {
    assertWritable(rel);
    await rm(this.abs(rel), { force: true });
  }
}
