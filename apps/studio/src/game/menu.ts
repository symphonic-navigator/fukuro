// The wheel of the menu: eight places that never move, so that the thumb learns them. The pages of the book stand on the same four in a fight as on the road;
// the other four are for whatever is of use there. The wheel of skills is beside it, and it is the first eight slots of the bar.
import type { Ability } from '@fukuro/crpg'
import type { GameState } from '@fukuro/rules'
import type { Spoke } from '@fukuro/ui'
import { content, type Studio } from '../studio.ts'
import { goTo } from './book.ts'
import { WHEEL_SIZE } from './desk.ts'
import { symbolOf } from './symbols.ts'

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
  if (calm) return [
    page('map', 'Map', 'map', 'Where the quests go on', busy), ...pages, page('camp', 'Camp', 'sleep', 'Rest, and who comes along', busy),
    { id: 'sneak', name: tale.sneaking ? 'Walk upright' : 'Sneak', glyph: 'unseen', note: tale.sneaking ? 'Everybody, at full pace' : 'Everybody on tiptoe', problem: busy, run: () => tale.sneak() },
    { id: 'rounds', name: tale.inRounds ? 'Time runs again' : 'Round by round', glyph: 'hourglass', note: tale.inRounds ? 'No more rounds' : 'Six seconds at a time', problem: busy, run: () => tale.setRounds() },
  ]
  return [
    { id: 'numbers', name: 'Creature', glyph: 'eye', note: pointed ? creatures[pointed]?.name ?? '' : 'The one acting', run: () => { if (pointed) studio.inspect(pointed); studio.showSide(studio.side === 'numbers' ? null : 'numbers') } }, ...pages,
    { id: 'log', name: 'Combat log', glyph: 'word', note: 'Every roll, and why', run: () => studio.showSide(studio.side === 'log' ? null : 'log') },
    { id: 'camera', name: 'Find who acts', glyph: 'camera', run: () => { const { actor } = studio.commander!; if (actor) studio.stage?.focus(actor) } },
    { id: 'score', name: 'Score', glyph: 'notes', note: 'Write a turn, then play it', run: () => studio.session!.score.toggle() },
  ]
}
/** A skill as one place of a wheel. */
export const spokeOf = (a: Ability | null, state: GameState): Spoke | null => a && { id: a.key, name: a.name, ...symbolOf(a, state, content), problem: a.problem, note: a.left === null ? undefined : `${a.left} left` }
/** What lies on the wheel of skills of whoever is selected. */
export function skillItems(studio: Studio): (Spoke | null)[] {
  const desk = studio.desk!
  if (!desk.selected) return []
  const { state } = studio.session!.snapshot
  return desk.slots(desk.selected).slice(0, WHEEL_SIZE).map((a) => spokeOf(a, state))
}
/** What the one that was picked does. */
export function pickWheel(studio: Studio, index: number | null): void {
  const desk = studio.desk!
  const { wheel } = desk
  desk.setWheel(null)
  if (!wheel || index === null) return
  if (wheel.kind === 'skills') return void desk.use(index)
  if (wheel.kind === 'party') { const id = desk.party[index]; if (id) desk.select(id); return }
  const item = menuItems(studio)[index]
  if (!item) return
  if (item.problem) desk.complain(`${item.name}: ${item.problem.toLowerCase()}.`)
  else item.run()
}
