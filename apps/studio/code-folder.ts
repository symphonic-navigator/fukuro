// The folder "code" of a game: index.ts or index.tsx, and beside it "files" with whatever it reads.
import { existsSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { modOf } from '@fukuro/rules'
import { openCode, type OpenCode } from '@fukuro/game'
import { ENGINE } from './game-folder.ts'
import { placesOf, type Where } from './layers.ts'

export const codeFile = (dir: string): string | null => ['index.tsx', 'index.ts'].map((name) => join(dir, name)).find((file) => existsSync(file)) ?? null
/** Files by the name the code uses for them, such as "textures/paper.png". */
export function filesOfCode(dir: string): Record<string, string> {
  const files = join(dir, 'files')
  if (!existsSync(files)) return {}
  return Object.fromEntries(readdirSync(files, { recursive: true, withFileTypes: true }).filter((it) => it.isFile() && !it.name.startsWith('.') && it.name !== 'README.md')
    .map((it) => join(it.parentPath, it.name)).sort().map((path) => [relative(files, path).replaceAll('\\', '/'), path]))
}
/** Runs the code outside of a browser, to see what it brings. Node alone cannot read .tsx, so Vite does it. */
export async function codeIn(where: Where): Promise<OpenCode> {
  let code: OpenCode | undefined
  for (const { layer, dir } of placesOf(where)) code = await codeOf(dir, code && { code, mod: modOf(layer) })
  return code!
}
async function codeOf(dir: string, below?: Parameters<typeof openCode>[2]): Promise<OpenCode> {
  const file = codeFile(dir)
  if (!file) return openCode(undefined, undefined, below)
  const names = new Set(Object.keys(filesOfCode(dir)))
  try {
    const { runnerImport } = await import('vite')
    const { module } = await runnerImport<{ default?: unknown }>(file, { root: join(ENGINE, 'apps/studio'), configFile: false, logLevel: 'error', resolve: { dedupe: ['react', 'react-dom'] } })
    return openCode(module.default, { has: (name) => names.has(name), file: async () => new ArrayBuffer(0) }, below)
  } catch (error) {
    const rest = openCode(undefined, undefined, below)
    return { ...rest, problems: [...rest.problems, `code/index.ts: ${(error as Error).message}`] }
  }
}
