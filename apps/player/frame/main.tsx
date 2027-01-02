// The page inside the sandbox: the play of the Studio with the menus of a finished game around it. Whatever lasts goes through the link to the shell.
import { setUiScale } from '@fukuro/ui'
import { fetchFilesWith, heardOf } from '@fukuro/assets-heroes'
import { PlayLog, watchPage } from '@fukuro/blackbox'
import { createRoot } from 'react-dom/client'
import { z } from 'zod'
import { useDesk } from '../../studio/src/painter.ts'
import { useDownload, useRestart, useShelf } from '../../studio/src/storage.ts'
import { followLook } from '../../studio/src/gui/look.ts'
import { followPlay } from '../../studio/src/play-log.ts'
import { content, drawing, PAGE, Studio } from '../../studio/src/studio.ts'
import { Net } from '../../studio/src/ui/Reports.tsx'
import type { Facts, Insets } from '../wire.ts'
import { wakeSound } from '../../studio/src/sound.ts'
import { FirstPress } from './first-press.ts'
import { phoneTakesWholeScreen } from './whole-screen.ts'
import { begun, Link } from './link.ts'
import { notesIn } from './notes.ts'
import { Player } from './player.ts'
import { OwnScreens } from './screens.ts'
import { tableOf } from './table.ts'
import { Screens } from './Screens.tsx'
import './style.css'

// The policy of this page forbids programs made from text, so nobody need try.
z.config({ jitless: true })
const { start, port, dog } = begun
const link = new Link(port)
const shelf = new Map(Object.entries(start.shelf))
const kept = { get: (key: string) => shelf.get(key) ?? null, set: (key: string, text: string) => { shelf.set(key, text); link.tell({ do: 'shelf', key, text }) } }
useShelf(kept)
useRestart(() => link.tell({ do: 'restart' }))
fetchFilesWith((name) => link.ask<ArrayBuffer>({ do: 'file', name }).catch((error: unknown) => { console.warn(`The file "${name}" did not come:`, error); throw error }))
useDownload((name, content) => void (typeof content === 'string' ? Promise.resolve(content) : content.arrayBuffer()).then((it) => link.tell({ do: 'download', name: name.replace(/[^\w .()-]/g, '-').slice(0, 120), content: it })))
useDesk({
  ask: (method, painter, what, body) => what === 'paint'
    ? link.ask({ do: 'paint', painter, order: body as { model: string; words: string } })
    : link.ask({ do: 'painter', painter, what: what === 'check' ? 'check' : method === 'DELETE' ? 'disconnect' : 'state' }),
  connect: (painter) => link.ask({ do: 'painter', painter, what: 'connect' }),
})
drawing.webgl = start.webgl

const studio = new Studio({
  notes: notesIn(kept, (word) => dog.postMessage(word), start.last),
  about: () => {
    const { lasting, offline, installed, isolated } = around.facts
    return { version: start.game.version, engine: start.game.engine, build: start.game.built, menu: player.page ?? undefined, saves: `${player.saves.length}, kept ${lasting === 'yes' ? 'for good' : lasting === 'maybe' ? 'as long as the browser likes' : 'until the page is closed'}`, app: `${installed ? 'on the home screen' : 'in the browser'}${offline ? ', stored for playing offline' : ''}${isolated ? ', isolated' : ''}` }
  },
})
setUiScale(studio.settings.size)
followLook(studio)
if (__PLAY_LOG__) followPlay(studio, studio.log = new PlayLog({ id: PAGE, now: () => performance.now(), date: () => new Date(), about: () => studio.about(), keep: (table, id, sheet) => link.ask({ do: 'log', table, id, sheet }) }), content)
await watchPage(studio.recorder, PAGE)
/** What the menus show beside the game itself. */
export interface Around { link: Link; facts: Facts; subscribe(listener: () => void): () => void; version(): number }
let version = 0
const listeners = new Set<() => void>()
const changed = () => { version++; for (const listener of listeners) listener() }
const around: Around = { link, facts: start.facts, subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener) }, version: () => version }

let told = false
const player: Player = new Player(tableOf(studio, { intro: () => own.between('intro'), over: () => own.between('game-over'), clear: () => own.clear() }), {
  list: () => link.ask({ do: 'saves.list' }), read: (slot, older) => link.ask({ do: 'saves.read', slot, ...(older ? { older } : {}) }),
  write: (slot, about, text) => link.ask({ do: 'saves.write', slot, about, text }), drop: (slot) => link.ask({ do: 'saves.drop', slot }),
}, start.game.version, () => {
  if (player.playing !== told) link.tell({ do: 'playing', on: told = player.playing })
  own.follow()
  changed()
})
const own = new OwnScreens(studio.backstage.screens, player)
own.outside = { install: () => around.facts.install !== 'none', update: () => around.facts.update, tell: (what) => link.tell({ do: what }) }
own.still = start.still && URL.createObjectURL(start.still)
studio.backstage.hands = own
studio.leave = () => void player.leave()
// The graphics chip is gone, and the page may follow it.
studio.rescue = () => { void player.auto(); return around.facts.lasting !== 'no' }
/** Windows that are no page of the menus, such as the reports, lie above them. */
function closeExtra(): boolean {
  const top = [...document.querySelectorAll('dialog[open]')].at(-1)
  if (!top || top.matches('[data-page]')) return false
  ;(top as HTMLDialogElement).close()
  return true
}
studio.menu = { get showing() { return player.pages.length > 0 || own.showing }, toggle: () => player.toggle(), saves: () => player.open('saves'), back: () => (closeExtra() ? undefined : studio.choosingNow ? studio.choosingNow.leave() : studio.making ? studio.making.cancel() : own.showing && player.pages.length <= 1 ? own.back() : player.back()) }

const fit = ({ top, right, bottom, left }: Insets) => { for (const [side, n] of Object.entries({ top, right, bottom, left })) document.documentElement.style.setProperty(`--inset-${side}`, `calc(${n}px / var(--ui-scale, 1))`) }
fit(start.insets)
link.listen((news) => {
  if (news.news === 'back') { if (studio.choosingNow) studio.choosingNow.leave(); else if (studio.making) studio.making.cancel(); else player.back() }
  else if (news.news === 'insets') fit(news.insets)
  else if (news.news === 'file') heardOf(news.name, news.come, news.size)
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
  player.tick(1)
}, 1000)

phoneTakesWholeScreen()
const first = new FirstPress(wakeSound, changed, (text) => studio.say(text))
const asked = first.begin(studio.settings.volume > 0)
await studio.start({ all: (table) => link.ask({ do: 'store.all', table }), put: (table, key, value) => link.ask({ do: 'store.put', table, key, value }), drop: (table, key) => link.ask({ do: 'store.drop', table, key }) })
await player.refresh()
await asked
own.follow()
Object.assign(globalThis, { studio, player })
createRoot(document.getElementById('root')!).render(<Net recorder={studio.recorder}><Screens studio={studio} player={player} around={around} game={start.game} first={first} /></Net>)
// Until then the page around it shows the picture of the title, and how far it is.
void studio.arrival.settle((share) => link.tell({ do: 'loading', share })).then(() => {
  link.tell({ do: 'drawn' })
  if (!player.playing) studio.bringStart()
})
