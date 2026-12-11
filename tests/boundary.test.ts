import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return files(p)
    return /\.tsx?$/.test(e.name) ? [p] : []
  })

const offenders = (dirs: string[], pattern: RegExp) =>
  dirs.flatMap(files).filter((f) => pattern.test(readFileSync(f, 'utf8')))

describe('서버 경계', () => {
  it('브라우저 쪽 코드는 node: 모듈을 쓰지 않는다', () => {
    const dirs = ['src/domain', 'src/app', 'src/ui', 'src/adapters']
    expect(offenders(dirs, /(from|import)\s*['"]node:|require\(\s*['"]node:/)).toEqual([])
  })

  it('src/server 밖에서는 src/server를 import하지 않는다', () => {
    const dirs = readdirSync('src', { withFileTypes: true })
      .filter((e) => e.isDirectory() && e.name !== 'server')
      .map((e) => join('src', e.name))
    const rootFiles = readdirSync('src').filter((n) => /\.tsx?$/.test(n)).map((n) => join('src', n))
    const bad = [...offenders(dirs, /from\s+['"][^'"]*\/server(\/|['"])/), ...rootFiles.filter((f) => /from\s+['"][^'"]*\/server(\/|['"])/.test(readFileSync(f, 'utf8')))]
    expect(bad).toEqual([])
  })
})
