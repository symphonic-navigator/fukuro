// The wheel of the menu: eight places that never move, so that the thumb learns them. Every one of them leads straight to a page. In a fight the pages of the hero
// and the journal stand where they do on the road; the other places are for whatever is of use there. Orders are on a wheel of their own: game/orders.ts.
import type { Spoke } from '@fukuro/ui'
import type { Studio } from '../studio.ts'
import { chaptersOf, goTo } from './book.ts'
import { WHEEL_SIZE, type Desk } from './desk.ts'
import { formationItems, orderItems, type PartyOrder } from './orders.ts'
import { drinksOf } from './drinks.ts'
import { takeSet } from './sets.ts'

export interface MenuItem extends Spoke { run: () => void }
/** `pointed` is the creature under the pointer. To change a place: docs/cookbook/add-a-controller-button.md. */
export function menuItems(studio: Studio, pointed: string | null = studio.commander?.hit?.actor ?? null): MenuItem[] {
  const { tale } = studio
  const { creatures } = studio.session!.snapshot.shown
  const calm = tale !== null && !tale.fighting
  const busy = calm && tale.roaming ? null : 'Not now'
  const page = (id: Parameters<typeof goTo>[1], name: string, glyph: MenuItem['glyph'], note: string, problem: string | null = null): MenuItem => ({ id: id!, name, glyph, note, problem, run: () => { goTo(studio, id) } })
  const pages = [
    page('journal', 'Journal', 'scroll', tale?.unread ? (tale.unread > 1 ? `${tale.unread} new in the library` : 'One new in the library') : 'What there is to do', tale ? null : 'Only in a story'), page('hero', 'Hero', 'person', 'Numbers and levels'),
    page('gear', 'Gear', 'bag', 'What you wear and carry'), page('skills', 'Skills', 'book', 'What you can do'),
  ]
  if (calm) return placed(studio, [
    page('map', 'Map', 'map', 'Where the quests go on', busy), ...pages,
    page('spells', 'Spells', 'spiral', 'What is ready for the day', studio.desk!.spells.isThere ? null : 'Nobody here prepares spells'),
    page('preparations', 'Preparations', 'ward', 'What you cast, and what stays on', studio.desk!.preparing.hasPage ? busy : 'Nobody can prepare anything'),
    page('formation', 'Party', 'together', 'How you walk, and who comes along', busy),
  ])
  return placed(studio, [
    { id: 'numbers', name: 'Creature', glyph: 'eye', note: pointed ? creatures[pointed]?.name ?? '' : 'The one acting', run: () => { if (studio.leave && studio.desk!.bestiary.isFoe(pointed)) return void studio.lookClosely(pointed); if (pointed) studio.inspect(pointed); studio.showSide(studio.side === 'numbers' ? null : 'numbers') } }, ...pages,
    { id: 'log', name: 'Combat log', glyph: 'word', note: 'Every roll, and why', run: () => studio.showSide(studio.side === 'log' ? null : 'log') },
    { id: 'camera', name: 'Find who acts', glyph: 'camera', run: () => { const { actor } = studio.commander!; if (actor) studio.stage?.focus(actor) } },
    { id: 'score', name: 'Score', glyph: 'notes', note: 'Write a turn, then play it', run: () => studio.session!.score.toggle() },
  ])
}
/** A page of the game takes the place it has asked for, on the menu or among the orders. One in the place of ours may have another name and symbol. */
function placed<Item extends Spoke & { run: () => void }>(studio: Studio, items: Item[]): Item[] {
  return items.map((it) => {
    const more = studio.parts.find(({ page: as }) => as?.wheel?.some((place) => place === it.id))
    if (more) return { ...it, id: more.id, name: more.page!.name, glyph: more.page!.glyph as Item['glyph'], note: '', problem: chaptersOf(studio).includes(more.id) ? null : 'Not now', on: false, run: () => { goTo(studio, more.id) } }
    const as = studio.parts.find((part) => part.id === it.id)?.page
    return as && it.id !== 'formation' ? { ...it, name: as.name, glyph: as.glyph as Item['glyph'] } : it
  })
}
/** The way to what the selected hero can drink. It stands on the wheel of RT, on the road and in a fight, always last: left of the top. */
function potionsItem(studio: Studio): PartyOrder {
  const { desk, commander, session } = studio
  const who = desk!.selected
  const left = who === null ? 0 : drinksOf(commander!, who).reduce((sum, it) => sum + (it.left ?? 1), 0)
  return { id: 'potions', name: 'Potions', glyph: 'potion', note: left === 0 ? 'None in the bag' : `${left} in the bag, for ${session!.snapshot.shown.creatures[who!]!.name}`, on: false, problem: null, run: () => { goTo(studio, 'potions') } }
}
/** The wheel of orders, with the ways to the camp, to the potions and to the shapes the party can walk in. */
export function orderWheel(studio: Studio): (PartyOrder | null)[] {
  const [tale, desk] = [studio.tale!, studio.desk!]
  const busy = tale.roaming ? null : 'Not now'
  const shape = formationItems(tale, desk).find((it) => it.on)
  return [...placed(studio, [
    ...orderItems(tale, desk),
    { id: 'shape', name: 'Formation', formation: tale.formation, slots: shape?.slots ?? [], note: shape ? `Now: ${shape.name}` : '', on: false, problem: shape?.problem ?? null, run: () => desk.setWheel({ kind: 'formation', picked: null }) },
    { id: 'ready', name: 'Get ready', glyph: 'ward', note: 'Cast what you have planned', on: false, problem: desk.preparing.isThere ? busy : 'Nobody can prepare anything', run: () => desk.preparing.open() },
    { id: 'camp', name: 'Camp', glyph: 'sleep', note: 'Rest, and who comes along', on: false, problem: busy, run: () => { goTo(studio, 'camp') } },
    potionsItem(studio),
  ] as PartyOrder[])]
}
/** The shapes, and last the page where one sees who stands where. */
export function formationWheel(studio: Studio): (PartyOrder | null)[] {
  const shapes = formationItems(studio.tale!, studio.desk!).slice(0, 7)
  return [...shapes, ...Array.from({ length: 7 - shapes.length }, () => null), { id: 'formation', name: 'Look at it', glyph: 'eye', note: 'Who stands where', on: false, problem: studio.tale!.roaming ? null : 'Not now', run: () => { goTo(studio, 'formation') } }]
}
/** So many places the wheel of heroes has: as many as every other wheel, and more only for a larger party. So the last one, the potions, lies where it does on the road. */
export const heroPlaces = ({ party }: Pick<Desk, 'party'>): number => Math.max(party.length + 1, WHEEL_SIZE)
/** The wheel of RT in a fight: the heroes, and last the potions. A hero has their ID and no name here. */
export function heroWheel(studio: Studio): (MenuItem | null)[] {
  const desk = studio.desk!
  const places = heroPlaces(desk) - 1
  return [...Array.from({ length: places }, (_, i) => { const id = desk.party[i]; return id === undefined ? null : { id, name: '', run: () => desk.select(id) } }), ...placed(studio, [potionsItem(studio)])]
}
/** What the one that was picked does. */
export function pickWheel(studio: Studio, index: number | null): void {
  const desk = studio.desk!
  const { wheel } = desk
  desk.setWheel(null)
  if (!wheel || index === null) return
  if (wheel.kind === 'party') { const id = desk.party[index]; if (id) desk.select(id); else heroWheel(studio)[index]?.run(); return }
  if (wheel.kind === 'sets') return takeSet(studio, index)
  const item = (wheel.kind === 'orders' ? studio.tale && orderWheel(studio) : wheel.kind === 'formation' ? studio.tale && formationWheel(studio) : menuItems(studio))?.[index]
  if (!item) return
  if (item.problem) desk.complain(`${item.name}: ${item.problem.toLowerCase()}.`)
  else item.run()
}
