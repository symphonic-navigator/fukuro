import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bytesOf, fetchFilesWith } from '@fukuro/assets-heroes'
import { build } from 'vite'
import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'
import { besideThePage, bundled, bundleOf, bundles, bundlesIn, forgetBundles } from '../bundles.ts'

const dir = mkdtempSync(join(tmpdir(), 'fukuro-lines-'))
const names = Array.from({ length: 40 }, (_, i) => `line-word-${i}~abc${100 + i}.mp3`)
names.forEach((name, i) => writeFileSync(join(dir, name), Buffer.alloc(30_000 + i, i + 1)))
writeFileSync(join(dir, 'music-hearth.mp3'), 'long')
beforeEach(forgetBundles)
afterEach(() => vi.unstubAllEnvs())
afterAll(() => rmSync(dir, { recursive: true, force: true }))

test('every line is in one bundle, and what is no line travels alone', () => {
  const bundles = bundlesIn(dir)
  // 1.2 MB, 0.4 MB each: four, because their number doubles.
  expect(bundles).toHaveLength(4)
  expect(bundles.flat().sort()).toEqual([...names].sort())
  expect(bundleOf(join(dir, 'music-hearth.mp3'))).toBeNull()
})
test('a place that takes few files gets fewer and larger bundles', () => {
  vi.stubEnv('FUKURO_BUNDLE_KB', '800')
  // 1.2 MB, 0.8 MB each.
  expect(bundlesIn(dir)).toHaveLength(2)
  expect(bundlesIn(dir).flat().sort()).toEqual([...names].sort())
  forgetBundles()
  vi.stubEnv('FUKURO_BUNDLE_KB', 'many')
  expect(() => bundlesIn(dir)).toThrow('FUKURO_BUNDLE_KB')
})
test('a built Studio has one script for each bundle, and asks it for the line', () => {
  const { transform, resolveId, load } = bundles()
  const ask = (name: string) => `() => import("./${name}?inline").then(m => m["default"])`
  const [name, music] = [names[0]!, 'music-hearth.mp3']
  const { code } = transform(`${ask(name)}, ${ask(music)}`, join(dir, 'files.ts'))!
  expect(code).toContain(ask(music))
  const script = /import\("(virtual:[^"]*)"\)\.then\(\(all\) => \(\{ default: all\.default\["([^"]*)"\] \}\)\)\.then/.exec(code)!
  expect(script[2]).toBe(name)
  const all = JSON.parse(load(resolveId(script[1]!)!)!.slice('export default '.length)) as Record<string, string>
  expect(Object.keys(all)).toEqual(bundleOf(join(dir, name))!.files)
  expect(Buffer.from(all[name]!.split(',')[1]!, 'base64')).toEqual(Buffer.alloc(30_000, 1))
  expect(transform(ask(music), join(dir, 'files.ts'))).toBeNull()
})
test('a new line changes one bundle and no other', () => {
  const before = bundlesIn(dir).map((it) => it.join())
  writeFileSync(join(dir, 'line-new~zzz999.mp3'), 'new')
  forgetBundles()
  const after = bundlesIn(dir).map((it) => it.join())
  rmSync(join(dir, 'line-new~zzz999.mp3'))
  expect(after.filter((it, i) => it !== before[i])).toHaveLength(1)
})
test('a finished game cuts its line out of the bundle, and fetches the bundle once', async () => {
  const fetched: string[] = []
  const [first] = bundlesIn(dir)
  const of = (name: string) => bundled(join(dir, name))!
  fetchFilesWith(async (name) => { fetched.push(name); return new Uint8Array(of(first![0]!).data).buffer })
  for (const name of first!) {
    const { from, to } = of(name)
    expect(new Uint8Array(await bytesOf(`file:files/lines-00.mp3#${from}-${to}`))).toEqual(new Uint8Array(Buffer.alloc(30_000 + names.indexOf(name), names.indexOf(name) + 1)))
  }
  expect(fetched).toEqual(['files/lines-00.mp3'])
})
test('a bundle that could not be fetched is asked for again', async () => {
  let calls = 0
  fetchFilesWith(async () => { if (++calls === 1) throw new Error('offline'); return new Uint8Array([1, 2, 3]).buffer })
  await expect(bytesOf('file:files/lines-01.mp3#0-2')).rejects.toThrow('offline')
  expect([...new Uint8Array(await bytesOf('file:files/lines-01.mp3#1-3'))]).toEqual([2, 3])
})
test('recordings of a built Studio lie beside the page as they are, if somebody asks for it', async () => {
  writeFileSync(join(dir, 'main.js'), `globalThis.all = [() => import("./${names[0]}?inline"), () => import("./music-hearth.mp3?inline")]`)
  const made = async () => {
    const { output } = (await build({ configFile: false, root: dir, logLevel: 'silent', plugins: [besideThePage(), bundles()], build: { write: false, rolldownOptions: { input: join(dir, 'main.js') } } })) as Extract<Awaited<ReturnType<typeof build>>, { output: unknown }>
    return { scripts: output.filter((it) => it.type === 'chunk').map((it) => it.fileName), sounds: output.filter((it) => it.fileName.endsWith('.mp3')), code: output.flatMap((it) => (it.type === 'chunk' ? [it.code] : [])).join('\n') }
  }
  const usual = await made()
  expect(usual.sounds).toEqual([])
  expect(usual.code).toContain('data:audio/mpeg;base64,')
  vi.stubEnv('FUKURO_SOUNDS_BESIDE', '1')
  const { sounds, code, scripts } = await made()
  // No script for each of them: there may be a thousand.
  expect(scripts).toHaveLength(1)
  expect(code).not.toContain('base64')
  expect(sounds).toHaveLength(2)
  const of = (start: string) => sounds.find((it) => it.fileName.startsWith(`files/${start}`)) as { fileName: string; source: Uint8Array }
  expect(Buffer.from(of('music-hearth').source).toString()).toBe('long')
  expect(code).toContain(`file:${of('music-hearth').fileName}`)
  const { data, from, to } = bundled(join(dir, names[0]!))!
  expect(Buffer.from(of('lines-').source).equals(data)).toBe(true)
  expect(code).toContain(`file:${of('lines-').fileName}#${from}-${to}`)
})
test('short sounds whose names begin with the same word travel together, long ones and those of other folders alone', async () => {
  const sounds = join(dir, 'sounds')
  mkdirSync(sounds)
  const put = (name: string, size: number, fill: number) => writeFileSync(join(sounds, name), Buffer.alloc(size, fill))
  put('step-grass-1.mp3', 900, 1); put('step-stone-1.mp3', 800, 2); put('step-march.mp3', 400_000, 3); put('owl-1.mp3', 700, 4); put('thunder.mp3', 700, 5)
  expect(bundleOf(join(sounds, 'step-stone-1.mp3'))).toEqual({ name: 'sounds-step', files: ['step-grass-1.mp3', 'step-stone-1.mp3'] })
  for (const alone of ['step-march.mp3', 'owl-1.mp3', 'thunder.mp3']) expect(bundleOf(join(sounds, alone)), alone).toBeNull()
  const { data, from, to } = bundled(join(sounds, 'step-stone-1.mp3'))!
  expect(Buffer.from(data.subarray(from, to)).equals(Buffer.alloc(800, 2))).toBe(true)
  writeFileSync(join(dir, 'step-one.mp3'), 'x'); writeFileSync(join(dir, 'step-two.mp3'), 'y')
  expect(bundleOf(join(dir, 'step-one.mp3'))).toBeNull()
  const { transform, resolveId, load } = bundles()
  const { code } = transform(`import("${join(sounds, 'step-grass-1.mp3')}?inline")`, join(dir, 'virtual.js'))!
  const script = load(resolveId(/import\("(virtual:[^"]*)"\)/.exec(code)![1]!)!)!
  expect(Object.keys(JSON.parse(script.slice('export default '.length)))).toEqual(['step-grass-1.mp3', 'step-stone-1.mp3'])
})
