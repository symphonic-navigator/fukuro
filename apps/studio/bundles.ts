// Spoken lines are many and small. A story of three hours has thousands, and some places that take a game allow only a few hundred files. So they travel in bundles, and so do short sounds such as steps and blows.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import type { Plugin } from 'vite'

const LINE = /^line-.*\.mp3$/
/** Bytes a bundle has at most, on average. It is fetched as a whole before its first line is heard. Larger ones make fewer files: `FUKURO_BUNDLE_KB`. */
const room = (): number => {
  const asked = Number(process.env.FUKURO_BUNDLE_KB ?? 400)
  if (!(asked > 0)) throw new Error('FUKURO_BUNDLE_KB has to be a number of kilobytes, like 800')
  return asked * 1000
}
const known = new Map<string, string[][]>()
const families = new Map<string, string[]>()

/** The lines of a folder, sorted into bundles by their names alone: a new line changes one bundle and leaves the others as they are. */
export function bundlesIn(dir: string): string[][] {
  let bundles = known.get(dir)
  if (!bundles) {
    const names = readdirSync(dir).filter((name) => LINE.test(name)).sort()
    const size = names.reduce((sum, name) => sum + statSync(join(dir, name)).size, 0)
    const most = room()
    let count = 1
    while (count * most < size) count *= 2
    bundles = Array.from({ length: count }, () => [])
    for (const name of names) bundles[createHash('sha256').update(name).digest().readUInt32BE(0) % count]!.push(name)
    known.set(dir, bundles)
  }
  return bundles
}
/** Sounds whose names begin with the same word: all steps, all blows. Long ones travel alone, because nobody wants to wait for a whole rain before the first thunder. */
const SHORT = 150_000
function familyOf(path: string): { name: string; files: string[] } | null {
  const [dir, file] = [dirname(path), basename(path)]
  const word = /^([^-]+)-.*\.mp3$/.exec(file)?.[1]
  if (!word || basename(dir) !== 'sounds') return null
  const key = `${dir}/${word}`
  let files = families.get(key)
  if (!files) families.set(key, files = readdirSync(dir).filter((it) => it.startsWith(`${word}-`) && it.endsWith('.mp3') && statSync(join(dir, it)).size <= SHORT).sort())
  return files.length > 1 && files.includes(file) ? { name: `sounds-${word}`, files } : null
}
/** The bundle a file belongs to, or null if it travels alone. */
export function bundleOf(path: string): { name: string; files: string[] } | null {
  if (!LINE.test(basename(path))) return familyOf(path)
  const at = bundlesIn(dirname(path)).findIndex((names) => names.includes(basename(path)))
  return at < 0 ? null : { name: `lines-${String(at).padStart(2, '0')}`, files: bundlesIn(dirname(path))[at]! }
}
/** All of a bundle in one piece, and from where to where this file lies in it. */
export function bundled(path: string): { name: string; data: Uint8Array; from: number; to: number } | null {
  const bundle = bundleOf(path)
  if (!bundle) return null
  const parts = bundle.files.map((name) => readFileSync(join(dirname(path), name)))
  const at = bundle.files.indexOf(basename(path))
  const from = parts.slice(0, at).reduce((sum, it) => sum + it.length, 0)
  return { name: bundle.name, data: Buffer.concat(parts), from, to: from + parts[at]!.length }
}
/** Forgets what lies where. For a program that runs on while files come and go. */
export const forgetBundles = (): void => { known.clear(); families.clear() }
const ID = 'virtual:recordings/'
/** The same for a build of the Studio, where files travel as text inside of scripts: one script for each bundle. */
export function bundles(): { name: string; apply: 'build'; enforce: 'post'; buildStart: () => void; transform: (code: string, id: string) => { code: string; map: null } | null; resolveId: (id: string) => string | undefined; load: (id: string) => string | undefined } {
  return {
    name: 'fukuro-bundles', apply: 'build', enforce: 'post', buildStart: forgetBundles,
    transform(code, id) {
      if (soundsBeside() || !code.includes('.mp3?inline')) return null
      const own = code.replace(RECORDING, (ask, _, path: string) => {
        const file = resolve(dirname(id.replace(/\?.*$/, '')), path)
        const bundle = existsSync(file) && bundleOf(file)
        return bundle ? `import(${JSON.stringify(`${ID}${dirname(file)}/${bundle.name}`)}).then((all) => ({ default: all.default[${JSON.stringify(basename(file))}] }))` : ask
      })
      return own === code ? null : { code: own, map: null }
    },
    resolveId: (id) => (id.startsWith(ID) ? `\0${id}` : undefined),
    load(id) {
      if (!id.startsWith(`\0${ID}`)) return undefined
      const path = id.slice(ID.length + 1)
      const [dir, name] = [dirname(path), basename(path)]
      const files = name.startsWith('lines-') ? bundlesIn(dir)[Number(name.slice('lines-'.length))]! : families.get(`${dir}/${name.slice('sounds-'.length)}`)!
      return `export default ${JSON.stringify(Object.fromEntries(files.map((file) => [file, `data:audio/mpeg;base64,${readFileSync(join(dir, file)).toString('base64')}`])))}`
    },
  }
}
/** Whether recordings of a built Studio lie beside the page as they are. As text they are a third larger, and some places that take a page have a limit. Such a page has to be fetched from somewhere: opened as a file it is silent. */
const soundsBeside = (): boolean => process.env.FUKURO_SOUNDS_BESIDE === '1'
const RECORDING = /import\((["'])([^"']*\.mp3)\?inline\1\)/g
/** Lays them there. Whoever asks for one gets its address at once, which `bytesOf` in assets/heroes/src/files.ts reads. What belongs into a bundle stays in it. */
export function besideThePage(): Plugin {
  return {
    name: 'fukuro-sounds-beside', apply: (_, { command }) => command === 'build' && soundsBeside(), enforce: 'post', buildStart: forgetBundles,
    transform(code, id) {
      if (!code.includes('.mp3?inline')) return null
      const own = code.replace(RECORDING, (ask, _, asked: string) => {
        const path = resolve(dirname(id.replace(/\?.*$/, '')), asked)
        if (!existsSync(path)) return ask
        const bundle = bundled(path)
        const data = bundle?.data ?? readFileSync(path)
        const name = (bundle?.name ?? basename(path, '.mp3')).replace(/[^\w-]/g, '-')
        const fileName = `files/${name}-${createHash('sha256').update(data).digest('hex').slice(0, 10)}.mp3`
        this.emitFile({ type: 'asset', fileName, source: data })
        return `Promise.resolve({ default: ${JSON.stringify(`file:${fileName}${bundle ? `#${bundle.from}-${bundle.to}` : ''}`)} })`
      })
      return own === code ? null : { code: own, map: null }
    },
  }
}
