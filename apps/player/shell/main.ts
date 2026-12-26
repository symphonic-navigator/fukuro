// The page around a finished game. It keeps what has to last, fetches files, and is the only one that talks to the network. The game runs in a sandbox and asks (../wire.ts).
import { PAINTERS } from '@fukuro/portraits'
import { CallSchema, type Facts, type GameInfo, type Insets, type News, type Reply, type Start } from '../wire.ts'
import { Clerk, Refusal } from './clerk.ts'
import { Installer, isSafari, thisDevice } from './install.ts'
import { BrowserPainter } from './painter.ts'
import { browserStore, databaseOf } from './store.ts'
import { Updates } from './updates.ts'
import { watchdog } from './watchdog.ts'
import { allowPainting, askForKey, installGuide, make, openWindow, showProblem } from './windows.ts'
import './shell.css'

interface Manifest { game: GameInfo; code: string; style: string; files: string[] }
const manifest = JSON.parse(document.getElementById('game')!.textContent!) as Manifest
const boot = document.getElementById('frame')!.textContent!
const { game } = manifest

/** Where the notch and the bar at the bottom are. A frame cannot find that out by itself. */
function insets(): Insets {
  const it = getComputedStyle(document.getElementById('insets')!)
  const [top, right, bottom, left] = [it.paddingTop, it.paddingRight, it.paddingBottom, it.paddingLeft].map((v) => Math.round(parseFloat(v)) || 0) as [number, number, number, number]
  return { top, right, bottom, left }
}
async function bytes(name: string): Promise<Response> {
  let response: Response
  try {
    response = await fetch(name, { credentials: 'omit' })
  } catch {
    throw new Refusal(`"${name}" cannot be fetched. Are you online?`)
  }
  if (!response.ok) throw new Refusal(`"${name}" is not there any more (${response.status}). A new version may have come out: start anew.`)
  return response
}

async function begin(): Promise<void> {
  const store = await browserStore(game.id)
  let port: MessagePort | null = null
  let playing = false
  const send = (news: News) => port?.postMessage(news)
  const changed = () => send({ news: 'facts', facts: facts() })
  let lasting: Facts['lasting'] = store.keeps ? 'maybe' : 'no'
  if (store.keeps) void navigator.storage?.persist?.().then((yes) => { if (yes) { lasting = 'yes'; changed() } }).catch(() => {})
  const installer = new Installer(changed)
  const updates = new Updates(changed)
  const dog = watchdog(databaseOf(game.id))
  const notes = (await store.all('notes')).map(([, it]) => { const { at, text } = it as { at: string; text: string }; return `${at} ${text}` })
  void store.change({ table: 'notes', key: 'freeze', value: undefined })
  function facts(): Facts {
    return { install: installer.state, update: updates.waiting, lasting, offline: updates.offline, installed: thisDevice().standalone, notes }
  }

  const signIn = await returning(store)
  const painter = new BrowserPainter({
    store, fetch: (...args) => fetch(...args), allow: allowPainting,
    askForKey: (who, take) => askForKey(who, take, who.signIn && isSecureContext ? () => void leaveFor(who.id) : null),
  })
  if (signIn) await signIn(painter)

  const files = new Set(manifest.files)
  const clerk = new Clerk({
    store, files, painter, facts, now: () => new Date().toISOString(),
    fetchFile: async (name) => (await bytes(name)).arrayBuffer(),
    download(name, text) {
      const link = make('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name })
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
    },
    install: () => void (installer.state === 'guide' ? installGuide(game.name, isSafari(thisDevice())) : installer.prompt().then(changed)),
    update: () => updates.go(),
    sign: () => dog.sign(),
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
  document.addEventListener('visibilitychange', () => { if (document.hidden) dog.rest() })

  const frame = make('iframe', { title: game.name, allow: 'fullscreen; gamepad; autoplay; clipboard-write; screen-wake-lock' })
  // Never "allow-same-origin": the game could then reach the keys and take the sandbox away. Forms are only for the pages of the game itself, its policy sends none.
  frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-pointer-lock')
  const code = Promise.all([bytes(manifest.code).then((r) => r.text()), bytes(manifest.style).then((r) => r.text()), store.all('shelf')])
  code.catch(() => {})
  addEventListener('message', (event) => {
    // One line for one document. Whatever the frame turns into later gets none.
    if (event.source !== frame.contentWindow || event.data !== 'ready' || port) return
    const line = new MessageChannel()
    port = line.port1
    line.port1.onmessage = ({ data }) => {
      const call = CallSchema.safeParse(data)
      if (!call.success) return
      const { id, ask } = call.data
      const reply = (it: Reply) => line.port1.postMessage(it, it.ok && it.value instanceof ArrayBuffer ? [it.value] : [])
      clerk.answer(ask).then((value) => reply({ id, ok: true, value }), (error: Error) => reply({ id, ok: false, problem: error.message || 'This did not work.' }))
    }
    code.then(([js, css, shelf]) => {
      const start: Start = { game, shelf: Object.fromEntries(shelf.map(([key, text]) => [key, String(text)])), insets: insets(), facts: facts() }
      frame.contentWindow!.postMessage({ js, css, start }, '*', [line.port2])
    }, (error: Error) => showProblem('The game cannot begin', error.message, report(error)))
  })
  frame.srcdoc = boot
  document.getElementById('stage')!.append(frame)
  frame.focus()
  updates.begin()
}
const report = (error: Error) => `${game.name} ${game.version}\n${navigator.userAgent}\n${error.message}\n${error.stack ?? ''}`

// ---- signing in at a painter: away and back ----

const TRIP = `fukuro-sign-in-${game.id}`
const url64 = (data: Uint8Array) => btoa(String.fromCharCode(...data)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const here = () => `${location.origin}${location.pathname}`
async function leaveFor(id: string): Promise<void> {
  const { signIn } = PAINTERS.find((p) => p.id === id)!
  const [verifier, state] = [url64(crypto.getRandomValues(new Uint8Array(48))), url64(crypto.getRandomValues(new Uint8Array(24)))]
  const challenge = url64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  sessionStorage.setItem(TRIP, JSON.stringify({ id, verifier, state }))
  location.assign(signIn!.authorize({ callback: here(), challenge, state }))
}
/** Back from the service with a code. Says what to do with it. */
async function returning(_store: unknown): Promise<((painter: BrowserPainter) => Promise<void>) | null> {
  const query = new URLSearchParams(location.search)
  const trip = JSON.parse(sessionStorage.getItem(TRIP) ?? 'null') as { id: string; verifier: string; state: string } | null
  sessionStorage.removeItem(TRIP)
  const [code, state] = [query.get('code'), query.get('state')]
  if (!state && !code) return null
  history.replaceState(history.state, '', here())
  if (!trip || !code || state !== trip.state) return null
  return async (painter) => {
    const { host, signIn } = PAINTERS.find((p) => p.id === trip.id)!
    try {
      const { path, body } = signIn!.exchange({ code, verifier: trip.verifier })
      const response = await fetch(new URL(path, host), { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      await painter.take(trip.id, signIn!.key(await response.json()))
    } catch {
      await openWindow<void>('Not connected', (close) => [make('p', {}, 'Signing in did not work. You can try again, or use a key.'), make('button', { onclick: () => close() }, 'Close')], undefined)
    }
  }
}

// ---- only once at a time ----

/** Two pages with the same game would overwrite each other's saves. */
function alone(run: () => Promise<void>): void {
  const start = () => run().catch((error: Error) => showProblem('The game cannot begin', error.message, report(error)))
  if (!navigator.locks) return void start()
  const name = `fukuro-${game.id}`
  const forever = () => new Promise<void>(() => {})
  const taken = () => { document.getElementById('stage')!.replaceChildren(); void openWindow<void>(game.name, () => [make('p', {}, 'The game goes on in another window.'), make('button', { class: 'main', onclick: () => location.reload() }, 'Play here instead')], undefined) }
  const hold = (options: LockOptions) => navigator.locks.request(name, options, (lock) => {
    if (!lock) return ask()
    void start()
    return forever()
  }).catch(taken)
  const ask = () => { void openWindow<boolean>(game.name, (close) => [make('p', {}, 'The game is open in another window already.'), make('button', { class: 'main', onclick: () => close(true) }, 'Play here instead')], true).then(() => hold({ steal: true })) }
  void hold({ ifAvailable: true })
}
alone(begin)
