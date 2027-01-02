// The page around a finished game. It keeps what has to last, fetches files, and is the only one that talks to the network. The game runs in a sandbox and asks (../wire.ts).
import { artifactKeeper } from '@fukuro/blackbox'
import { CallSchema, type Facts, type GameInfo, type Insets, type News, type Reply, type Start } from '../wire.ts'
import { onPhone } from '../phone.ts'
import { Clerk, Refusal } from './clerk.ts'
import { Installer, isSafari, thisDevice } from './install.ts'
import { Opening, patiently, readBytes, readText } from './opening.ts'
import { BrowserPainter } from './painter.ts'
import { browserStore, databaseOf, memoryStore } from './store.ts'
import { Updates } from './updates.ts'
import { Visit, watchdog, type LastWords } from './watchdog.ts'
import { allowPainting, askForKey, installGuide, make, openWindow, showProblem } from './windows.ts'
import './shell.css'

interface Manifest { game: GameInfo; code: string; style: string; /** All files of the game, with their bytes. */ files: Record<string, number>; /** Bytes of code and style. */ size: number; /** The picture of the title, if there is one. */ title: string | null; /** The page of the frame, as text. */ boot: string }
const manifest = JSON.parse(document.getElementById('game')!.textContent!) as Manifest
const { game, boot } = manifest
const opening = new Opening(manifest.size)

/** Where the notch and the bar at the bottom are. A frame cannot find that out by itself. */
function insets(): Insets {
  const it = getComputedStyle(document.getElementById('insets')!)
  const [top, right, bottom, left] = [it.paddingTop, it.paddingRight, it.paddingBottom, it.paddingLeft].map((v) => Math.round(parseFloat(v)) || 0) as [number, number, number, number]
  return { top, right, bottom, left }
}
/** Asking again would not help. */
class Gone extends Refusal {}
async function bytes(name: string): Promise<Response> {
  let response: Response
  try {
    // With cookies: a game may lie behind a login.
    response = await fetch(name, { credentials: 'same-origin' })
  } catch {
    throw new Refusal(`"${name}" cannot be fetched. Are you online?`)
  }
  if (!response.ok) throw new (response.status < 500 && response.status !== 408 && response.status !== 429 ? Gone : Refusal)(`"${name}" is not there any more (${response.status}). A new version may have come out: start anew.`)
  return response
}

function download(name: string, content: string | ArrayBuffer): void {
  const link = make('a', { href: URL.createObjectURL(new Blob([content], { type: name.endsWith('.png') ? 'image/png' : typeof content === 'string' ? 'application/json' : '' })), download: name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}
/** Asks the game to save, and waits for it, but not forever. */
let leave: () => Promise<void> = async () => {}
let gone: (() => void) | null = null
/** This page no longer counts as one that is played on. */
let ended: () => void = () => {}
/** Inside of a strange page even asking for it may fail. */
function localStorageOf(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  try {
    return localStorage
  } catch {
    return { getItem: () => null, setItem() {}, removeItem() {} }
  }
}

async function begin(): Promise<void> {
  const store = await browserStore(game.id)
  let port: MessagePort | null = null
  let playing = false
  const send = (news: News) => port?.postMessage(news)
  leave = () => new Promise((resolve) => {
    gone = resolve
    setTimeout(resolve, 2000)
    send({ news: 'leave' })
  })
  const changed = () => send({ news: 'facts', facts: facts() })
  let lasting: Facts['lasting'] = store.keeps ? 'maybe' : 'no'
  if (store.keeps) void navigator.storage?.persist?.().then((yes) => { if (yes) { lasting = 'yes'; changed() } }).catch(() => {})
  const installer = new Installer(changed)
  const updates = new Updates(changed)
  const visit = new Visit(localStorageOf(), game.id)
  const words = (await store.get('notes', 'alive')) as LastWords | undefined
  const last = visit.begin() && words ? words : null
  void store.change({ table: 'notes', key: 'alive', value: undefined })
  const dog = watchdog(databaseOf(game.id))
  ended = () => visit.end()
  function facts(): Facts {
    return { install: installer.state, update: updates.waiting, lasting, offline: updates.offline, installed: thisDevice().standalone, isolated: globalThis.crossOriginIsolated }
  }

  const painter = new BrowserPainter({
    // Inside of somebody else's page the address belongs to many games, and each of them could read what this one keeps.
    store: thisDevice().framed ? memoryStore() : store,
    fetch: (...args) => fetch(...args), allow: allowPainting, askForKey,
  })

  /** On an iPhone the game on the home screen has a store of its own, so whoever has played already takes the save along. */
  async function guide(): Promise<void> {
    const [latest] = (await store.all('about')).map(([slot, it]) => ({ slot, at: (it as { at: string }).at })).filter(({ slot }) => !slot.startsWith('older ')).sort((a, b) => (a.at < b.at ? 1 : -1))
    const text = latest && (await store.get('saves', latest.slot))
    await installGuide(game.name, isSafari(thisDevice()), typeof text === 'string' ? () => download(`${game.id}-save.json`, text) : null)
  }
  const files = new Set(Object.keys(manifest.files))
  /** A file of the game. The game hears how far it is, so that it can show it. */
  const file = (name: string): Promise<ArrayBuffer> => {
    const size = manifest.files[name]!
    const tell = (come: number) => send({ news: 'file', name, come, size })
    return patiently(async () => {
      tell(0)
      let told = performance.now()
      const all = await readBytes(await bytes(name), (come) => { if (performance.now() - told > 100) { told = performance.now(); tell(come) } })
      tell(size)
      return all
    }, (error) => error instanceof Gone, (seconds) => new Promise((go) => setTimeout(go, seconds * 1000)))
  }
  const clerk = new Clerk({
    store, files, painter, facts, log: __PLAY_LOG__ ? artifactKeeper() : null, loading: opening.figures, drawn: () => opening.end(), built: game.built, now: () => new Date().toISOString(),
    fetchFile: file,
    download,
    install: () => void (installer.state === 'guide' ? guide() : installer.prompt().then(changed)),
    update: () => updates.go(),
    restart: () => location.reload(),
    saved: () => gone?.(),
    playing(on) {
      playing = on
      if (on && !(history.state as { inside?: boolean } | null)?.inside) history.pushState({ inside: true }, '')
    },
  })
  // "Back" on a phone opens the menu of the game. From the title it leaves the page.
  addEventListener('popstate', () => {
    if (!playing) return
    history.pushState({ inside: true }, '')
    send({ news: 'back' })
  })
  addEventListener('resize', () => send({ news: 'insets', insets: insets() }))
  // A phone may end a page in the background at any time. That is no mistake.
  document.addEventListener('visibilitychange', () => { if (port) document.hidden ? visit.end() : visit.begin() })
  addEventListener('pagehide', () => { if (port) visit.end() })
  addEventListener('pageshow', (event) => { if (event.persisted && port) visit.begin() })

  const frame = make('iframe', { title: game.name, allow: 'fullscreen *; gamepad *; autoplay *; clipboard-write *; screen-wake-lock *' })
  // Never "allow-same-origin": the game could then reach the keys and take the sandbox away. Forms are only for the pages of the game itself, its policy sends none.
  frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-pointer-lock')
  const code = Promise.all([bytes(manifest.code).then((r) => readText(r, opening.heard)), bytes(manifest.style).then((r) => readText(r, opening.heard)), store.all('shelf')])
  code.catch(() => {})
  // A phone is spared the scene behind the title: many files, and a minute on a slow line. Without the picture it is built all the same.
  const still = manifest.title && onPhone() ? bytes(manifest.title).then((r) => r.blob()).catch(() => null) : null
  addEventListener('message', (event) => {
    if (event.source !== frame.contentWindow) return
    const failed: unknown = event.data?.failed
    if (typeof failed === 'string' && opening.showing) return cannotBegin(Object.assign(new Error('Something in the game itself went wrong.'), { stack: failed.slice(0, 4000) }))
    // One line for one document. Whatever the frame turns into later gets none.
    if (event.data !== 'ready' || port) return
    const line = new MessageChannel()
    port = line.port1
    line.port1.onmessage = ({ data }) => {
      const call = CallSchema.safeParse(data)
      if (!call.success) return
      const { id, ask } = call.data
      const reply = (it: Reply) => line.port1.postMessage(it, it.ok && it.value instanceof ArrayBuffer ? [it.value] : [])
      clerk.answer(ask).then((value) => reply({ id, ok: true, value }), (error: Error) => reply({ id, ok: false, problem: error.message || 'This did not work.' }))
    }
    code.then(async ([js, css, shelf]) => {
      await opening.build()
      const start: Start = { game, shelf: Object.fromEntries(shelf.map(([key, text]) => [key, String(text)])), insets: insets(), facts: facts(), webgl: new URLSearchParams(location.search).has('gl'), last, still: await still }
      frame.contentWindow!.postMessage({ js, css, start }, '*', [line.port2, dog])
    }).catch(cannotBegin)
  })
  frame.srcdoc = boot
  document.getElementById('stage')!.append(frame)
  frame.focus()
  updates.begin()
}
function cannotBegin(error: Error): void {
  opening.still(true)
  showProblem('The game cannot begin', error.message, report(error))
}
const report = (error: Error) => `${game.name} ${game.version}\n${navigator.userAgent}\n${error.message}\n${error.stack ?? ''}`

// ---- only once at a time ----

/** Two pages with the same game would overwrite each other's saves. The one that is there saves before the other one takes over. */
function alone(run: () => Promise<void>): void {
  const start = () => run().catch(cannotBegin)
  if (!navigator.locks) return void start()
  const name = `fukuro-${game.id}`
  const door = new BroadcastChannel(name)
  const taken = () => { ended(); opening.end(); document.getElementById('stage')!.replaceChildren(); void openWindow<void>(game.name, () => [make('p', {}, 'The game goes on in another window.'), make('button', { class: 'main', onclick: () => location.reload() }, 'Play here instead')], undefined) }
  const inside = () => {
    void start()
    return new Promise<void>((release) => { door.onmessage = () => void leave().then(() => { taken(); release() }) })
  }
  const knock = () => {
    door.postMessage('knock')
    // A page that does not answer any more has to give way as well.
    navigator.locks.request(name, { signal: AbortSignal.timeout(4000) }, inside).catch(() => navigator.locks.request(name, { steal: true }, inside)).catch(taken)
  }
  const ask = () => { opening.still(true); void openWindow<void>(game.name, (close) => [make('p', {}, 'The game is open in another window already.'), make('button', { class: 'main', onclick: () => close() }, 'Play here instead')], undefined).then(() => { opening.still(false); knock() }) }
  navigator.locks.request(name, { ifAvailable: true }, (lock) => (lock ? inside() : ask())).catch(taken)
}
alone(begin)
