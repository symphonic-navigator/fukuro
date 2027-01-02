// Packs the folder of a game into a folder of static files that anybody can put online: the shell, the game as one script, and its files.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { rulesData } from '@fukuro/rules-data/vite'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { build as bundle, type InlineConfig, type Plugin } from 'vite'
import { bundled, forgetBundles } from '../studio/bundles.ts'
import { gameCode } from '../studio/code-plugin.ts'
import { ENGINE, placesIn, type GameFolder } from '../studio/game-folder.ts'
import { game as gameModule } from '../studio/game-plugin.ts'
import { looks } from '../studio/interface-plugin.ts'
import { asText, readLight } from '../studio/lighter.ts'
import { maps } from '../studio/maps-plugin.ts'
import { movements } from '../studio/movements-plugin.ts'
import { music } from '../studio/music-plugin.ts'
import { sounds } from '../studio/sounds-plugin.ts'
import { scenes } from '../studio/scenes-plugin.ts'
import { forWorker, gameScripts } from '../studio/scripts-plugin.ts'
import { stories } from '../studio/stories-plugin.ts'
import { drawIcon, sizeOf } from './icon.ts'
import { allLicenses, importsOf } from './licenses.ts'
import type { GameInfo } from './wire.ts'

const HERE = import.meta.dirname
const hash = (...parts: (string | Uint8Array)[]): string => { const sum = createHash('sha256'); for (const part of parts) sum.update(part); return sum.digest('hex').slice(0, 10) }
export type Files = Map<string, string | Uint8Array>

/** Kinds of files that every place on the web knows. Some give nothing else to visitors, although whoever put it there sees it. */
const KNOWN = new Set(['.mp3', '.ogg', '.wav', '.webm', '.mp4', '.webp', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.woff', '.woff2', '.ttf', '.otf', '.json', '.txt', '.csv'])
/** The name and the content that a file travels with. What not everybody knows, such as a model, becomes text in a JSON file (read by `bytesOf` in assets/heroes/src/files.ts). */
export function forTheWeb(path: string, data: Uint8Array): { name: string; data: string | Uint8Array } {
  const ending = extname(path)
  const name = `files/${basename(path, ending).replace(/[^\w-]/g, '-')}-${hash(data)}${ending}`
  return KNOWN.has(ending.toLowerCase()) ? { name, data } : { name: `${name}.base64.json`, data: JSON.stringify({ file: basename(path), packed: asText(data) }) }
}
/** Models and recordings lie beside the page and not inside of the script. The game gets their names and asks the shell for them. */
function beside(files: Files): Plugin {
  const MEDIA = /(?<!\.css)\?inline$/
  return {
    name: 'fukuro-beside',
    enforce: 'pre',
    buildStart: forgetBundles,
    async resolveId(id, from) {
      if (!MEDIA.test(id)) return null
      const found = await this.resolve(id.slice(0, -'?inline'.length), from, { skipSelf: true })
      return found && `\0beside:${found.id}.js`
    },
    async load(id) {
      if (!id.startsWith('\0beside:')) return null
      const path = id.slice('\0beside:'.length, -'.js'.length)
      const bundle = bundled(path)
      if (bundle) {
        // Recordings one after the other are a recording again.
        const name = `files/${bundle.name}-${hash(bundle.data)}.mp3`
        files.set(name, bundle.data)
        return `export default ${JSON.stringify(`file:${name}#${bundle.from}-${bundle.to}`)}`
      }
      const { name, data } = forTheWeb(path, await readLight(path))
      files.set(name, data)
      return `export default ${JSON.stringify(`file:${name}`)}`
    },
  }
}
/** One script and one style, whatever they are made of. */
async function oneScript(entry: string, plugins: InlineConfig['plugins'], worker: () => Plugin[] = () => []): Promise<{ js: string; css: string; /** What went into it. */ from: string[] }> {
  const made = await bundle({
    configFile: false, root: HERE, base: './', logLevel: 'warn', publicDir: false, plugins: plugins ?? [], worker: { plugins: worker },
    define: { 'process.env.NODE_ENV': '"production"', __ENGINE__: JSON.stringify(engineVersion()), __PLAY_LOG__: String(process.env.FUKURO_PLAY_LOG === '1') },
    resolve: { dedupe: ['react', 'react-dom', 'three'] },
    build: { write: false, target: 'es2022', assetsInlineLimit: Number.MAX_SAFE_INTEGER, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 1e6, rolldownOptions: { input: join(HERE, entry), output: { format: 'es', codeSplitting: false,
      // As in the Studio: reports say where something went wrong.
      minify: { compress: { keepNames: { function: true, class: true } }, mangle: false, codegen: { removeWhitespace: true } } } } },
  })
  const parts = (Array.isArray(made) ? made : [made]).flatMap((it) => ('output' in it ? it.output : []))
  const scripts = parts.filter((it) => it.type === 'chunk')
  const css = parts.flatMap((it) => (it.type === 'asset' && it.fileName.endsWith('.css') ? [String(it.source)] : [])).join('\n')
  const strays = parts.filter((it) => it.type === 'asset' && !it.fileName.endsWith('.css'))
  if (scripts.length !== 1 || strays.length > 0) throw new Error(`The game has to be one script, but there are ${parts.map((it) => it.fileName).join(', ')}.`)
  return { js: scripts[0]!.code, css, from: scripts[0]!.moduleIds }
}
function engineVersion(): string {
  try {
    return execFileSync('git', ['-C', ENGINE, 'rev-parse', '--short=8', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return 'unknown'
  }
}
const escaped = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
/** The policy of the shell. The frame takes it over as well, so whatever the frame needs has to be allowed here too. `frame-src 'none'` keeps the frame from going anywhere else and taking data along. */
const policy = (boot: string): string => [
  "default-src 'none'", `script-src 'self' blob: 'sha256-${boot}'`, "style-src 'self' 'unsafe-inline'", "img-src 'self' blob: data:", 'media-src blob: data:', 'font-src data:',
  // Painters, and the addresses some of them answer with.
  "connect-src 'self' https: blob: data:", "worker-src 'self' blob:", "manifest-src 'self'", "frame-src 'none'", "form-action 'none'", "base-uri 'none'",
].join('; ')

export interface Built { files: Files; game: GameInfo; /** Bytes of what is fetched before the title shows. */ first: number }
export async function pack(open: GameFolder): Promise<Built> {
  const files: Files = new Map()
  const media: Files = new Map()
  const frame = await oneScript('frame/main.tsx', [beside(media), react(), tailwind(), gameModule(open), rulesData(open), scenes(open.scenes, placesIn(open, 'scenes'), true), stories(open), music(open.music, placesIn(open, 'music')), sounds(placesIn(open, 'sounds')), movements(open.movements, placesIn(open, 'movements')), maps(placesIn(open, 'maps')), looks(placesIn(open, 'looks')), gameScripts(placesIn(open, 'scripts')), gameCode(placesIn(open, 'code'))], () => forWorker(open))
  const shell = await oneScript('shell/main.ts', [])
  const add = (name: string, data: string | Uint8Array): string => { files.set(name, data); return name }
  const named = (name: string, data: string | Uint8Array): string => add(name.replace('*', hash(data)), data)

  const code = named('game-*.js', frame.js)
  const style = named('game-*.css', frame.css)
  const shellCode = named('shell-*.js', shell.js)
  const shellStyle = named('shell-*.css', shell.css)
  const own = join(open.dir, 'icon.png')
  const icons = existsSync(own)
    ? [readFileSync(own)].map((data) => { const size = sizeOf(data); if (!size || size[0] !== size[1] || size[0] < 192) throw new Error(`${own}: a square PNG with at least 192, better 512 pixels a side.`); return { size: size[0], file: named('icon-*.png', data) } })
    : [512, 192, 180].map((size) => ({ size, file: named('icon-*.png', drawIcon(open.id, size)) }))
  for (const [name, data] of media) add(name, data)
  const licenses = named('licenses-*.txt', allLicenses(open, [...frame.from, ...shell.from, ...importsOf(join(HERE, 'frame/style.css'))]))
  const [picture, ...others] = ['webp', 'jpg', 'png'].map((ending) => join(open.dir, `title.${ending}`)).filter(existsSync)
  if (others.length > 0) throw new Error(`${open.dir}: only one picture of the title is needed, but there are ${others.length + 1}.`)
  const still = picture && readFileSync(picture)
  // It is there so that nobody has to wait.
  if (still && still.length > 600_000) throw new Error(`${picture}: ${(still.length / 1e6).toFixed(1)} MB is too much for what has to show at once. 0.6 MB at most, better 0.2.`)
  const title = still ? named(`title-*${extname(picture)}`, still) : null

  const engine = engineVersion()
  const game: GameInfo = { id: open.id, name: open.name, version: open.version, engine, built: hash(frame.js, frame.css, ...media.keys()), licenses }
  const script = readFileSync(join(HERE, 'frame/boot.js'), 'utf8').trim()
  const sum = createHash('sha256').update(script).digest('base64')
  const boot = readFileSync(join(HERE, 'frame/boot.html'), 'utf8').replace('__BOOT__', () => sum).replace('__SCRIPT__', () => script)
  const manifest = add('manifest.webmanifest', JSON.stringify({
    // Several games may lie at one address. Each is an app of its own.
    id: `./?game=${open.id}`, name: open.name, short_name: open.name, start_url: './', scope: './', display: 'fullscreen', display_override: ['fullscreen', 'standalone'], orientation: 'landscape', background_color: '#17100f', theme_color: '#17100f',
    icons: icons.map(({ size, file }) => ({ src: file, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any' })),
  }, null, 2))
  add('index.html', `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy(sum)}">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#17100f">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>${escaped(open.name)}</title>
<link rel="manifest" href="${manifest}">
<link rel="icon" href="${icons.at(-1)!.file}">
<link rel="apple-touch-icon" href="${icons.at(-1)!.file}">
<link rel="stylesheet" href="${shellStyle}">
</head>
<body>
<div id="stage"></div>
<div id="opening">
${title ? `<img src="${title}" alt="" fetchpriority="high">` : `<h1>${escaped(open.name)}</h1>`}
<div id="waiting"><p id="step" role="status">Loading the game</p><div id="progress" role="progressbar" aria-label="Loading ${escaped(open.name)}"><b></b><i></i></div></div>
</div>
<div id="insets"></div>
<script type="application/json" id="game">${JSON.stringify({ game, code, style, title, files: Object.fromEntries([...media.keys(), licenses].map((name) => [name, Buffer.byteLength(files.get(name)!)])), size: Buffer.byteLength(frame.js) + Buffer.byteLength(frame.css), boot }).replaceAll('<', '\\u003c')}</script>
<script type="module" src="${shellCode}"></script>
</body>
</html>
`)
  const core = ['./', shellCode, shellStyle, code, style, manifest, ...icons.map((it) => it.file), ...(title ? [title] : [])]
  const list = (names: string[]) => names.map((name) => JSON.stringify(name)).join(', ')
  add('sw.js', readFileSync(join(HERE, 'sw.js'), 'utf8').replace('__VERSION__', hash(...[...files.keys()], String(files.get('index.html')))).replace('__PREFIX__', `fukuro|${open.id}|`).replace("'__CORE__'", () => list(core)).replace("'__REST__'", () => list([...media.keys(), licenses])))
  return { files, game, first: [code, style, shellCode, shellStyle, 'index.html', ...(title ? [title] : [])].reduce((sum, name) => sum + Buffer.byteLength(files.get(name)!), 0) }
}
/** Writes the player anew. Only a folder that is empty or holds a player is touched. */
export function write({ files }: Pick<Built, 'files'>, to: string): void {
  if (existsSync(to) && !existsSync(join(to, 'sw.js')) && readdirSync(to).length > 0) throw new Error(`${to} is something else than a player. It stays as it is.`)
  rmSync(to, { recursive: true, force: true })
  for (const [name, data] of files) {
    mkdirSync(dirname(join(to, name)), { recursive: true })
    writeFileSync(join(to, name), data)
  }
}
