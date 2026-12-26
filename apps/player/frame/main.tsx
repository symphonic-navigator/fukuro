// The page inside the sandbox: the play of the Studio with the menus of a finished game around it. Whatever lasts goes through the link to the shell.
import { fetchFilesWith } from '@fukuro/assets-heroes'
import { createRoot } from 'react-dom/client'
import { z } from 'zod'
import { useDesk } from '../../studio/src/painter.ts'
import { useDownload, useShelf } from '../../studio/src/storage.ts'
import { drawing, Studio } from '../../studio/src/studio.ts'
import type { Facts, Insets } from '../wire.ts'
import { begun, Link } from './link.ts'
import { Player } from './player.ts'
import { OwnScreens } from './screens.ts'
import { tableOf } from './table.ts'
import { Screens } from './Screens.tsx'
import './style.css'

// The policy of this page forbids programs made from text, so nobody need try.
z.config({ jitless: true })
const { start, port } = begun
const link = new Link(port)
const shelf = new Map(Object.entries(start.shelf))
useShelf({ get: (key) => shelf.get(key) ?? null, set: (key, text) => { shelf.set(key, text); link.tell({ do: 'shelf', key, text }) } })
fetchFilesWith((name) => link.ask({ do: 'file', name }))
useDownload((name, content) => void (typeof content === 'string' ? Promise.resolve(content) : content.arrayBuffer()).then((it) => link.tell({ do: 'download', name: name.replace(/[^\w .()-]/g, '-').slice(0, 120), content: it })))
useDesk({
  ask: (method, painter, what, body) => what === 'paint'
    ? link.ask({ do: 'paint', painter, order: body as { model: string; words: string } })
    : link.ask({ do: 'painter', painter, what: what === 'check' ? 'check' : method === 'DELETE' ? 'disconnect' : 'state' }),
  connect: (painter) => link.ask({ do: 'painter', painter, what: 'connect' }),
})
drawing.webgl = start.webgl

const studio = new Studio()
/** What the menus show beside the game itself. */
export interface Around { link: Link; facts: Facts; subscribe(listener: () => void): () => void; version(): number }
let version = 0
const listeners = new Set<() => void>()
const changed = () => { version++; for (const listener of listeners) listener() }
const around: Around = { link, facts: start.facts, subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener) }, version: () => version }

let told = false
const player: Player = new Player(tableOf(studio, { intro: () => own.between('intro'), over: () => own.between('game-over') }), {
  list: () => link.ask({ do: 'saves.list' }), read: (slot, older) => link.ask({ do: 'saves.read', slot, ...(older ? { older } : {}) }),
  write: (slot, about, text) => link.ask({ do: 'saves.write', slot, about, text }), drop: (slot) => link.ask({ do: 'saves.drop', slot }),
}, start.game.version, () => {
  if (player.playing !== told) link.tell({ do: 'playing', on: told = player.playing })
  own.follow()
  changed()
})
const own = new OwnScreens(studio.backstage.screens, player)
studio.backstage.hands = own
studio.leave = () => void player.leave()
studio.menu = { get showing() { return player.pages.length > 0 || own.showing }, toggle: () => player.toggle(), back: () => (own.showing && player.pages.length <= 1 ? own.back() : player.back()) }

const fit = ({ top, right, bottom, left }: Insets) => { for (const [side, n] of Object.entries({ top, right, bottom, left })) document.documentElement.style.setProperty(`--inset-${side}`, `${n}px`) }
fit(start.insets)
link.listen((news) => {
  if (news.news === 'back') player.back()
  else if (news.news === 'insets') fit(news.insets)
  else if (news.news === 'leave') void player.hide(true).finally(() => link.tell({ do: 'saved' }))
  else {
    around.facts = news.facts
    changed()
  }
})
document.addEventListener('visibilitychange', () => void player.hide(document.hidden))
addEventListener('keydown', (event) => {
  if (event.key === 'F5') void player.quickSave()
  else if (event.key === 'Escape' && own.showing && !document.querySelector('dialog[open]')) own.back()
  else if (event.key === 'F9') { if (!player.pages.length || player.page === 'title') player.quickLoad() }
  else return
  // F5 would load the page anew.
  event.preventDefault()
})
setInterval(() => {
  if (document.hidden) return
  link.tell({ do: 'sign' })
  player.tick(1)
}, 1000)

await studio.start({ all: (table) => link.ask({ do: 'store.all', table }), put: (table, key, value) => link.ask({ do: 'store.put', table, key, value }), drop: (table, key) => link.ask({ do: 'store.drop', table, key }) })
await player.refresh()
own.follow()
Object.assign(globalThis, { studio, player })
createRoot(document.getElementById('root')!).render(<Screens studio={studio} player={player} around={around} game={start.game} />)
link.tell({ do: 'sign' })
