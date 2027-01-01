import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bytesOf, fetchFilesWith } from '@fukuro/assets-heroes'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { idOf, newGame } from '../../../scripts/new-game.ts'
import { ENGINE, gameFolder } from '../../studio/game-folder.ts'
import { forTheWeb, pack, write, type Built } from '../build.ts'
import { drawIcon, sizeOf } from '../icon.ts'

const place = mkdtempSync(join(tmpdir(), 'fukuro-'))
const game = join(place, 'game')
let built: Built
const text = (name: string) => String(built.files.get(name))
const manifest = () => JSON.parse(/<script type="application\/json" id="game">(.*?)<\/script>/.exec(text('index.html'))![1]!)
beforeAll(async () => {
  mkdirSync(game)
  writeFileSync(join(game, 'README.md'), 'Mine')
  newGame(game, 'The Göbel & <Sons>')
  // What "pnpm install" does.
  mkdirSync(join(game, 'node_modules/@fukuro'), { recursive: true })
  for (const [name, to] of Object.entries({ crpg: 'packages/crpg', game: 'packages/game', rules: 'packages/rules', story: 'packages/story', stories: 'stories' })) symlinkSync(join(ENGINE, to), join(game, 'node_modules/@fukuro', name), 'dir')
  cpSync(join(ENGINE, 'interface/console'), join(game, 'interface/console'), { recursive: true })
  writeFileSync(join(game, 'interface/console/letters.woff2'), 'no font, but bytes of its own')
  writeFileSync(join(game, 'interface/console/look.yaml'), 'name: Console\nfonts: { title: letters.woff2 }\n')
  built = await pack(gameFolder(game))
}, 120_000)
afterAll(() => rmSync(place, { recursive: true, force: true }))

test('a new game keeps what is there, passes its checks, and is not written twice', () => {
  expect(readFileSync(join(game, 'README.md'), 'utf8')).toBe('Mine')
  expect(existsSync(join(game, '.gitignore'))).toBe(true)
  expect(gameFolder(game)).toMatchObject({ id: 'the-gobel-sons', name: 'The Göbel & <Sons>', version: '0.1.0', start: 'first-scene' })
  expect(readFileSync(join(game, 'package.json'), 'utf8')).not.toMatch(/__[A-Z]+__/)
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(ENGINE, 'scripts/game.ts'), game, 'check'], { encoding: 'utf8' })
  expect([status, stderr]).toEqual([0, ''])
  expect(stdout).toContain('no errors, 0 warnings')
  expect(() => newGame(game, 'Again')).toThrow(/is a game already/)
  expect(() => newGame(join(ENGINE, 'elsewhere/inside'), 'Inside')).toThrow(/outside of the engine/)
}, 60_000)
test('an ID can be made from any name with letters', () => {
  expect(['Brână’s Ferry', '  42! '].map(idOf)).toEqual(['branas-ferry', '42'])
})
test('the player is one script, one style, and names that change with what is in them', () => {
  const names = [...built.files.keys()]
  expect(names.filter((name) => /^game-.*\.js$/.test(name))).toHaveLength(1)
  for (const name of names) if (!['index.html', 'sw.js'].includes(name)) expect(name).toMatch(/-[0-9a-f]{10}(\.\w+)+$|^manifest\.webmanifest$/)
  const { code, style, files } = manifest()
  for (const name of [code, style, ...Object.keys(files)]) expect(names).toContain(name)
  // The bar needs to know how much there is.
  for (const [name, size] of Object.entries(files)) expect(size, name).toBe(Buffer.byteLength(built.files.get(name)!))
})
test('what not every place on the web gives to visitors travels as text, and comes back as it was', async () => {
  const bytes = Uint8Array.from({ length: 1000 }, (_, i) => i % 256)
  for (const [path, name] of [['a/man.glb', 'man'], ['a/person-wavy.body', 'person-wavy']] as const) {
    const packed = forTheWeb(path, bytes)
    expect(packed.name).toMatch(new RegExp(`^files/${name}-[0-9a-f]{10}\\.\\w+\\.base64\\.json$`))
    fetchFilesWith(async () => new TextEncoder().encode(String(packed.data)).buffer)
    expect(new Uint8Array(await bytesOf(`file:${packed.name}`))).toEqual(bytes)
  }
  expect(forTheWeb('a/music-hearth.mp3', bytes)).toEqual({ name: expect.stringMatching(/^files\/music-hearth-[0-9a-f]{10}\.mp3$/), data: bytes })
  for (const name of built.files.keys()) expect(name).toMatch(/\.(html|css|js|json|webmanifest|txt|png|jpe?g|webp|svg|woff2?|mp3)$/)
})
test('the look a game brings lies beside the page as files, so that it costs nothing until it shows', () => {
  const names = [...built.files.keys()]
  for (const part of ['big', 'small', 'plank', 'slot', 'wheel', 'rule', 'cloth']) expect(names.filter((name) => new RegExp(`^files/${part}-[0-9a-f]{10}\\.svg$`).test(name))).toHaveLength(1)
  expect(names.some((name) => /^files\/letters-[0-9a-f]{10}\.woff2$/.test(name))).toBe(true)
})
test('the page allows nothing it does not need', () => {
  const page = text('index.html')
  const policy = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(page)![1]!
  expect(policy).toContain("default-src 'none'")
  expect(policy).toContain("frame-src 'none'")
  expect(policy).not.toMatch(/unsafe-eval|script-src[^;]*unsafe-inline/)
  // The frame must not reach the network at all.
  const boot: string = manifest().boot
  expect(/connect-src ([^;]*)/.exec(boot)![1]).toBe('blob: data:')
  expect(page).toContain('<title>The Göbel &amp; &lt;Sons></title>')
  // No address of somebody else in what the browser loads by itself.
  expect(page).not.toMatch(/(src|href)="(https?:)?\/\//)
  expect(String(text(manifest().style))).not.toMatch(/url\(["']?https?:/)
})
test('until the game has drawn itself there is its name, or its picture, and a sign that something goes on', async () => {
  const page = text('index.html')
  expect(page).toContain('<h1>The Göbel &amp; &lt;Sons></h1>')
  expect(page).toContain('role="progressbar"')
  const { code, style, size } = manifest()
  expect(size).toBe(Buffer.byteLength(text(code)) + Buffer.byteLength(text(style)))
  const own = join(game, 'title.jpg')
  try {
    writeFileSync(own, 'a picture')
    const { files } = await pack(gameFolder(game))
    const name = /<img src="(title-[0-9a-f]{10}\.jpg)"/.exec(String(files.get('index.html')))![1]!
    expect(String(files.get(name))).toBe('a picture')
    // Among the files that are there from the first visit on, and not only later.
    expect(/const \[CORE, REST\] = \[\[([^\]]*)/.exec(String(files.get('sw.js')))![1]).toContain(name)
    expect(String(files.get('index.html'))).not.toContain('<h1>')
    writeFileSync(own, new Uint8Array(700_000))
    await expect(pack(gameFolder(game))).rejects.toThrow(/too much for what has to show at once/)
  } finally { rmSync(own) }
}, 120_000)
test('all licenses go along: those of the game, the engine, the rules, the fonts and every library in it', async () => {
  const licenses = async (): Promise<string> => { const { files, game: about } = await pack(gameFolder(game)); expect(about.licenses).toMatch(/^licenses-[0-9a-f]{10}\.txt$/); return String(files.get(about.licenses)) }
  const plain = text(built.game.licenses)
  expect(Object.keys(manifest().files)).toContain(built.game.licenses)
  for (const words of ['Mozilla Public License Version 2.0', 'https://github.com/symphonic-navigator/fukuro', 'OPEN GAME LICENSE Version 1.0a', 'SIL OPEN FONT LICENSE']) expect(plain.toLowerCase()).toContain(words.toLowerCase())
  for (const library of ['three', 'react', 'react-dom', 'zod', '@fontsource/alegreya-sans', '@fontsource/grenze-gotisch', 'tailwindcss']) expect(plain).toMatch(new RegExp(`^${library} \\d[^\\n]*\\(`, 'm'))
  expect(plain).not.toContain('@fukuro/')
  mkdirSync(join(game, 'licenses'))
  writeFileSync(join(game, 'licenses/2-music.txt'), 'Ask the band.')
  writeFileSync(join(game, 'licenses/1-story-and-dialogues.txt'), 'Share alike.')
  writeFileSync(join(game, 'licenses/notes.md'), 'Not for players.')
  const own = await licenses()
  expect(own.indexOf('The Göbel & <Sons>: story and dialogues')).toBeLessThan(own.indexOf('The Göbel & <Sons>: music'))
  expect(own).toContain('Ask the band.')
  expect(own).not.toContain('Not for players.')
}, 120_000)
test('the frame never gets the origin of the page', () => {
  const shell = text([...built.files.keys()].find((name) => /^shell-.*\.js$/.test(name))!)
  const allowed = [...shell.matchAll(/["'`](allow-scripts[^"'`]*)["'`]/g)].map(([, it]) => it)
  expect(allowed).toEqual(['allow-scripts allow-forms allow-pointer-lock'])
})
test('the worker knows every file, so that everything is there without a network', () => {
  const worker = text('sw.js')
  for (const name of built.files.keys()) if (!['index.html', 'sw.js'].includes(name)) expect(worker).toContain(`"${name}"`)
  expect(worker).not.toMatch(/__[A-Z]+__/)
  expect(worker).toContain('fukuro|the-gobel-sons|')
})
test('for the home screen there is a picture, drawn if the game has none', () => {
  const it = JSON.parse(text('manifest.webmanifest'))
  expect(it).toMatchObject({ name: 'The Göbel & <Sons>', start_url: './', orientation: 'landscape' })
  for (const { src, sizes } of it.icons) expect(sizeOf(Buffer.from(built.files.get(src) as Uint8Array))!.join('x')).toBe(sizes)
  expect(drawIcon('one', 64)).not.toEqual(drawIcon('two', 64))
})
test('writes only over a player', () => {
  const to = join(place, 'player')
  write(built, to)
  write(built, to)
  expect(existsSync(join(to, 'index.html'))).toBe(true)
  expect(() => write(built, game)).toThrow(/something else than a player/)
  expect(existsSync(join(game, 'game.yaml'))).toBe(true)
})
