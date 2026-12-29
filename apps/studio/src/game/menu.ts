// The wheel of the menu: eight places that never move, so that the thumb learns them. The pages of the book stand on the same four in a fight as on the road;
// the other four are for whatever is of use there. Skills are on no wheel: they lie in the action bar, game/desk.ts.
import type { Spoke } from '@fukuro/ui'
import type { Studio } from '../studio.ts'
import { chaptersOf, goTo } from './book.ts'
import { orderItems } from './orders.ts'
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
    page('journal', 'Journal', 'scroll', 'What there is to do', tale ? null : 'Only in a story'), page('hero', 'Hero', 'person', 'Numbers and levels'),
    page('gear', 'Gear', 'bag', 'What you wear and carry'), page('skills', 'Skills', 'book', 'What you can do'),
  ]
  // A page of the game takes the place it has asked for. One in the place of ours may have another name and symbol.
  const placed = (items: MenuItem[]) => items.map((it) => {
    const more = studio.parts.find(({ page: as }) => as?.wheel?.some((place) => place === it.id))
    if (more) return page(more.id, more.page!.name, more.page!.glyph as MenuItem['glyph'], '', chaptersOf(studio).includes(more.id) ? null : 'Not now')
    const as = studio.parts.find((part) => part.id === it.id)?.page
    return as ? { ...it, name: as.name, glyph: as.glyph as MenuItem['glyph'] } : it
  })
  if (calm) return placed([
    page('map', 'Map', 'map', 'Where the quests go on', busy), ...pages, page('camp', 'Camp', 'sleep', 'Rest, and who comes along', busy),
    ...orderItems(tale, studio.desk!).filter((it) => it.id === 'sneak' || it.id === 'rounds'),
  ])
  return placed([
    { id: 'numbers', name: 'Creature', glyph: 'eye', note: pointed ? creatures[pointed]?.name ?? '' : 'The one acting', run: () => { if (studio.leave && studio.desk!.bestiary.isFoe(pointed)) return void studio.lookClosely(pointed); if (pointed) studio.inspect(pointed); studio.showSide(studio.side === 'numbers' ? null : 'numbers') } }, ...pages,
    { id: 'log', name: 'Combat log', glyph: 'word', note: 'Every roll, and why', run: () => studio.showSide(studio.side === 'log' ? null : 'log') },
    { id: 'camera', name: 'Find who acts', glyph: 'camera', run: () => { const { actor } = studio.commander!; if (actor) studio.stage?.focus(actor) } },
    { id: 'score', name: 'Score', glyph: 'notes', note: 'Write a turn, then play it', run: () => studio.session!.score.toggle() },
  ])
}
/** What the one that was picked does. */
export function pickWheel(studio: Studio, index: number | null): void {
  const desk = studio.desk!
  const { wheel } = desk
  desk.setWheel(null)
  if (!wheel || index === null) return
  if (wheel.kind === 'party') { const id = desk.party[index]; if (id) desk.select(id); return }
  if (wheel.kind === 'sets') return takeSet(studio, index)
  const item = wheel.kind === 'orders' ? studio.tale && orderItems(studio.tale, desk)[index] : menuItems(studio)[index]
  if (!item) return
  if (item.problem) desk.complain(`${item.name}: ${item.problem.toLowerCase()}.`)
  else item.run()
}
