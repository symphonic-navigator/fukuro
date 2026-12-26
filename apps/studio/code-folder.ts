// The folder "code" of a game: index.ts or index.tsx, and beside it "files" with whatever it reads.
import { existsSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { openCode, type OpenCode } from '@fukuro/game'
import { ENGINE } from './game-folder.ts'

export const codeFile = (dir: string): string | null => ['index.tsx', 'index.ts'].map((name) => join(dir, name)).find((file) => existsSync(file)) ?? null
/** Files by the name the code uses for them, such as "textures/paper.png". */
export function filesOfCode(dir: string): Record<string, string> {
  const files = join(dir, 'files')
  if (!existsSync(files)) return {}
  return Object.fromEntries(readdirSync(files, { recursive: true, withFileTypes: true }).filter((it) => it.isFile() && !it.name.startsWith('.') && it.name !== 'README.md')
    .map((it) => join(it.parentPath, it.name)).sort().map((path) => [relative(files, path).replaceAll('\\', '/'), path]))
}
/** Runs the code outside of a browser, to see what it brings. Node alone cannot read .tsx, so Vite does it. */
export async function codeIn(dir: string): Promise<OpenCode> {
  const file = codeFile(dir)
  if (!file) return openCode(undefined)
  const names = new Set(Object.keys(filesOfCode(dir)))
  try {
    const { runnerImport } = await import('vite')
    const { module } = await runnerImport<{ default?: unknown }>(file, { root: join(ENGINE, 'apps/studio'), configFile: false, logLevel: 'error', resolve: { dedupe: ['react', 'react-dom'] } })
    return openCode(module.default, { has: (name) => names.has(name), file: async () => new ArrayBuffer(0) })
  } catch (error) {
    return { ...openCode(undefined), problems: [`code/index.ts: ${(error as Error).message}`] }
  }
}
