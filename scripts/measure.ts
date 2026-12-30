// Counts what the graphics chip is asked to do in each scene, and whether anything stays behind when scenes change.
//   pnpm measure [scenes|all] [--quality=medium] [--with=lamps:5,bloom:false] [--passes] [--draw=<folder for pictures>] [--leaks] [--answer] [--costs]
// Times on a machine without a graphics chip say nothing about one that has it. Counts do.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve } from 'node:path'
import { LEVELS, ownQualityFrom, SPEND_LINES } from '../packages/render/src/spend.ts'
import { browser } from './browser.ts'

interface Count { draws: number; triangles: number }
interface Counted { frames: number; effort: number; uploads: number; passes: [string, Count][]; memory: number; textures: number }
const args = process.argv.slice(2)
const option = (name: string): string | undefined => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3)
const named = args.find((arg) => !arg.startsWith('--')) ?? 'all'
const quality = option('quality') ?? 'medium'
/** Single settings on top of the level: docs/cookbook/add-a-setting-of-quality.md */
const own = Object.fromEntries((option('with')?.split(/,(?![^[]*\])/) ?? []).map((it) => { const [id, value] = [it.slice(0, it.indexOf(':')), it.slice(it.indexOf(':') + 1)]; try { return [id, JSON.parse(value)] } catch { return [id, value] } }))
const ownQuality = ownQualityFrom({ from: quality, own })
for (const [id, value] of Object.entries(own)) {
  const line = SPEND_LINES.find((it) => it.id === id)
  if (!line?.options.some((it) => JSON.stringify(it.value) === JSON.stringify(value))) stop(line ? `"${id}" can be: ${line.options.map((it) => JSON.stringify(it.value)).join(', ')}.` : `There is no setting "${id}". There are: ${Object.keys(LEVELS.high).join(', ')}.`)
}
const pictures = option('draw')
const dist = resolve(option('dist') ?? 'apps/studio/dist')
if (!existsSync(join(dist, 'index.html'))) stop(`There is no build in ${dist}. First: pnpm --filter @fukuro/studio build`)

function stop(text: string): never {
  console.error(text)
  process.exit(1)
}
/** Runs in the page, before anything else: puts a counter in front of WebGL. Without `drawing` nothing is really drawn, which is much faster. */
const counter = (drawing: boolean) => `(() => {
  const P = WebGL2RenderingContext.prototype
  const C = globalThis.__count = { on: false, passes: new Map(), uploads: 0, textures: new Map(), buffers: new Map(), alive: {} }
  let frame = null, view = [0, 0, 0, 0], bound = {}, buffer = null, n = 0
  const ids = new WeakMap()
  const id = (it) => { if (!it) return 'screen'; if (!ids.has(it)) ids.set(it, 'target ' + ++n); return ids.get(it) }
  const before = (name, heard, skip) => { const old = P[name]; P[name] = function (...a) { heard(a); return skip ? undefined : old.apply(this, a) } }
  before('bindFramebuffer', (a) => { frame = a[1] })
  before('viewport', (a) => { view = a })
  before('bindTexture', (a) => { bound[a[0]] = a[1] })
  before('bindRenderbuffer', (a) => { buffer = a[1] })
  const draw = (mode, count, times) => {
    if (!C.on) return
    const key = id(frame) + ' ' + view[2] + 'x' + view[3]
    const pass = C.passes.get(key) ?? { draws: 0, triangles: 0 }
    C.passes.set(key, pass)
    pass.draws++
    pass.triangles += (mode === 4 ? count / 3 : mode === 5 ? count - 2 : 0) * times
  }
  before('drawElements', (a) => draw(a[0], a[1], 1), ${!drawing})
  before('drawArrays', (a) => draw(a[0], a[2], 1), ${!drawing})
  before('drawElementsInstanced', (a) => draw(a[0], a[1], a[4]), ${!drawing})
  before('drawArraysInstanced', (a) => draw(a[0], a[2], a[3]), ${!drawing})
  before('blitFramebuffer', () => {}, ${!drawing})
  before('bufferData', () => { if (C.on) C.uploads++ })
  before('bufferSubData', () => { if (C.on) C.uploads++ })
  before('texStorage2D', (a) => { C.textures.set(bound[a[0]], a[3] * a[4] * 4 * (a[1] > 1 ? 1.33 : 1)) })
  before('deleteTexture', (a) => { C.textures.delete(a[0]) })
  before('renderbufferStorageMultisample', (a) => { C.buffers.set(buffer, a[3] * a[4] * 4 * a[1]) })
  before('deleteRenderbuffer', (a) => { C.buffers.delete(a[0]) })
  for (const kind of ['Buffer', 'Texture', 'Renderbuffer', 'Framebuffer', 'VertexArray', 'Program']) {
    C.alive[kind] = 0
    before('create' + kind, () => { C.alive[kind]++ })
    before('delete' + kind, (a) => { if (a[0]) C.alive[kind]-- })
  }
})()`
/** For `--costs`: waits for the chip before and after every draw, and writes down how long it took and what kind of shader it was. */
const CLOCK = `(() => {
  const P = WebGL2RenderingContext.prototype
  const C = globalThis.__costs = { on: false, rows: new Map() }
  let frame = null, view = [0, 0, 0, 0], program = null, empty = null, n = 0
  const [ids, texts, parts, pixel] = [new WeakMap(), new WeakMap(), new WeakMap(), new Uint8Array(4)]
  const id = (it) => { if (!it) return 'screen'; if (!ids.has(it)) ids.set(it, ++n); return ids.get(it) }
  const { bindFramebuffer, readPixels } = P
  // The stage would cut a picture that takes so long into strips. As long as it does not hear that one is done, it draws them whole.
  P.clientWaitSync = () => 0x911b
  const listen = (name, heard) => { const old = P[name]; P[name] = function (...a) { heard(a); return old.apply(this, a) } }
  listen('bindFramebuffer', (a) => { if (a[0] !== 0x8ca8) frame = a[1] })
  listen('viewport', (a) => { view = a })
  listen('useProgram', (a) => { program = a[0] })
  listen('shaderSource', (a) => { texts.set(a[0], a[1]) })
  listen('attachShader', (a) => { const text = texts.get(a[1]) ?? ''; if (!text.includes('gl_Position')) parts.set(a[0], text) })
  // Reading one point is the only thing that surely waits.
  const wait = (gl) => {
    const [reading, packing] = [gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING)]
    if (!empty) {
      const old = gl.getParameter(gl.RENDERBUFFER_BINDING), point = gl.createRenderbuffer()
      empty = gl.createFramebuffer()
      gl.bindRenderbuffer(gl.RENDERBUFFER, point)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, 1, 1)
      bindFramebuffer.call(gl, gl.READ_FRAMEBUFFER, empty)
      gl.framebufferRenderbuffer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, point)
      gl.bindRenderbuffer(gl.RENDERBUFFER, old)
    }
    bindFramebuffer.call(gl, gl.READ_FRAMEBUFFER, empty)
    if (packing) gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    readPixels.call(gl, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    if (packing) gl.bindBuffer(gl.PIXEL_PACK_BUFFER, packing)
    bindFramebuffer.call(gl, gl.READ_FRAMEBUFFER, reading)
  }
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const old = P[name]
    P[name] = function (...a) {
      if (!C.on) return old.apply(this, a)
      wait(this)
      const at = performance.now()
      old.apply(this, a)
      wait(this)
      const elements = name.startsWith('drawElements'), text = parts.get(program) ?? ''
      const triangles = Math.round((elements ? a[1] * (a[4] ?? 1) : a[2] * (a[3] ?? 1)) / 3)
      const key = [id(frame), id(program), triangles].join()
      const row = C.rows.get(key) ?? { ms: 0, draws: 0, size: view[2] + 'x' + view[3], triangles, reads: (text.match(/texture(Lod|Grad|Bias)?\\s*\\(/g) ?? []).length, discard: /discard/.test(text) }
      C.rows.set(key, row)
      row.ms += performance.now() - at
      row.draws++
    }
  }
})()`
const COSTS = `(async () => {
  const C = __costs, from = studio.stage.frames
  C.rows.clear(); C.on = true
  await studio.stage.settle(4)
  C.on = false
  return { frames: studio.stage.frames - from, rows: [...C.rows.values()] }
})()`
interface Cost { ms: number; draws: number; size: string; triangles: number; reads: number; discard: boolean }
const COUNT = `(async () => {
  const C = __count, from = studio.stage.frames
  C.passes.clear(); C.uploads = 0; C.on = true
  await studio.stage.settle(12)
  C.on = false
  const sum = (map) => [...map.values()].reduce((a, b) => a + b, 0)
  return { frames: studio.stage.frames - from, effort: studio.stage.effort, uploads: C.uploads, passes: [...C.passes], memory: (sum(C.textures) + sum(C.buffers)) / 2 ** 20, textures: C.textures.size }
})()`
const open = (scene: string) => `(async () => { await studio.openScene(${JSON.stringify(scene)}); studio.play(7); await studio.stage.settle(4) })()`

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((request, response) => {
  const file = join(dist, decodeURIComponent(request.url!.split('?')[0]!).replace(/\/$/, '/index.html'))
  if (!file.startsWith(dist) || !existsSync(file)) return void response.writeHead(404).end()
  response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file))
}).listen(0, '127.0.0.1')
await new Promise((done) => server.once('listening', done))
const chrome = await browser()
const page = await chrome.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', (error) => console.error('Error in the page:', error.message))
const answer = args.includes('--answer')
const costs = args.includes('--costs')
if (!answer) await page.addInitScript(costs ? CLOCK : counter(pictures !== undefined))
await page.goto(`http://127.0.0.1:${(server.address() as { port: number }).port}/?gl`)
await page.waitForFunction('globalThis.studio?.stage', null, { timeout: 120_000 })
await page.evaluate(`studio.set({ ${ownQuality ? `quality: 'own', ownQuality: ${JSON.stringify(ownQuality)}` : `quality: ${JSON.stringify(quality)}`}, volume: 0, upscale: true })`)
const known = await page.evaluate<string[]>('Object.keys(studio.scenes)')
const scenes = named === 'all' ? known : named.split(',')
for (const scene of scenes) if (!known.includes(scene)) stop(`There is no scene "${scene}". There are: ${known.join(', ')}.`)

let failed = false
/** Presses a key a few times, and asks the browser how long it took until the interface had answered on the screen. */
const ANSWER = `(async () => {
  const [times, wait] = [[], (ms) => new Promise((done) => setTimeout(done, ms))]
  const from = [studio.stage.frames, performance.now()]
  for (let i = 0; i < 8; i++) {
    await wait(300 + i * 13)
    const at = performance.now()
    const spot = document.body.appendChild(Object.assign(document.createElement('i'), { textContent: i, style: 'position:fixed;left:0;top:0;z-index:99' }))
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    times.push(performance.now() - at)
    spot.remove()
  }
  const pace = (studio.stage.frames - from[0]) * 1000 / (performance.now() - from[1])
  return { middle: times.sort((a, b) => a - b)[4], longest: times.at(-1), pace, slices: studio.stage.sliced }
})()`
const WINDOW = `document.body.append(Object.assign(document.createElement('i'), { role: 'dialog', id: 'measured' }))`
if (answer) for (const scene of scenes) {
  await page.evaluate(open(scene))
  for (const window of [false, true]) {
    await page.evaluate(window ? WINDOW : `document.getElementById('measured')?.remove()`)
    await page.waitForTimeout(3000)
    const it = await page.evaluate<{ middle: number; longest: number; pace: number; slices: number }>(ANSWER)
    console.log(`${scene.padEnd(22)} ${quality}, ${window ? 'behind a window' : 'nothing open   '}: the interface answers in ${it.middle.toFixed(0)} ms, at most ${it.longest.toFixed(0)}; ${it.pace.toFixed(1)} pictures a second, each in ${it.slices} ${it.slices === 1 ? 'piece' : 'slices'}`)
  }
  await page.evaluate(`document.getElementById('measured')?.remove()`)
} else if (costs) for (const scene of scenes) {
  await page.evaluate(open(scene))
  await page.waitForTimeout(3000)
  const { frames, rows } = await page.evaluate<{ frames: number; rows: Cost[] }>(COSTS)
  const all = rows.reduce((sum, row) => sum + row.ms, 0)
  console.log(`${scene} ${quality}, ${(all / frames).toFixed(0)} ms a picture on this machine. Only the shares say something:`)
  for (const row of rows.sort((a, b) => b.ms - a.ms).slice(0, 16)) {
    console.log(`  ${((row.ms / all) * 100).toFixed(1).padStart(5)} %  ${row.size.padEnd(10)} ${String(row.triangles).padStart(7)} triangles, ${String(row.reads).padStart(2)} texture reads${row.discard ? ', discard' : ''}${row.draws > frames ? `, ${(row.draws / frames).toFixed(1)} times` : ''}`)
  }
} else if (args.includes('--leaks')) {
  const alive = () => page.evaluate<Record<string, number>>('({ ...__count.alive })')
  const round = async () => { for (const scene of scenes) (await page.evaluate(open(scene)), await page.waitForTimeout(300)) }
  await round()
  await round()
  const first = await alive()
  for (let i = 0; i < 4; i++) await round()
  const last = await alive()
  console.log(`After 2 rounds through ${scenes.length} scenes, and after 6:`)
  for (const kind of Object.keys(first)) {
    // A few come and go with whoever happens to be in the picture.
    const grown = last[kind]! > first[kind]! * 1.15 + 4
    failed ||= grown
    console.log(`  ${kind.padEnd(14)} ${String(first[kind]).padStart(5)} ${String(last[kind]).padStart(5)}${grown ? '   grows: something is not thrown away' : ''}`)
  }
} else for (const scene of scenes) {
  await page.evaluate(open(scene))
  await page.waitForTimeout(1500)
  const it = await page.evaluate<Counted>(COUNT)
  const each = (value: number) => (value / it.frames).toFixed(0)
  const all = (key: keyof Count) => it.passes.reduce((sum, [, pass]) => sum + pass[key], 0)
  console.log(`${scene.padEnd(22)} ${quality}: ${each(all('draws')).padStart(4)} draws, ${each(all('triangles') / 1000).padStart(5)}k triangles, ${each(it.uploads).padStart(4)} uploads, about ${it.memory.toFixed(0)} MB in ${it.textures} textures, ${it.effort.toFixed(1)} ms for scripts`)
  if (args.includes('--passes')) for (const [name, pass] of it.passes) console.log(`   ${name.padEnd(24)} ${(pass.draws / it.frames).toFixed(1).padStart(6)} draws ${(pass.triangles / it.frames / 1000).toFixed(1).padStart(8)}k triangles`)
  if (pictures !== undefined) {
    mkdirSync(pictures, { recursive: true })
    await page.screenshot({ path: join(pictures, `${scene}-${quality}.png`) })
  }
}
await chrome.close()
server.close()
process.exit(failed ? 1 : 0)
