// The wheel of pages and panels. An entry here is on the wheel of the controller; nothing else has to know.
import type { GlyphName } from '@fukuro/ui'
import type { Studio } from '../studio.ts'

const ONLY_IN_FIGHTS = new Set(['numbers', 'log', 'camera', 'score', 'grid'])
export interface MenuItem { id: string; name: string; glyph: GlyphName; note?: string; run: () => void }
/** `pointed` is the creature under the pointer. */
export function menuItems(studio: Studio, pointed: string | null = studio.commander?.hit?.actor ?? null): MenuItem[] {
  const desk = studio.desk!
  const { creatures } = studio.session!.snapshot.shown
  const { tale } = studio
  const story: MenuItem[] = tale ? [{ id: 'journal', name: 'Journal', glyph: 'scroll', run: () => tale.showJournal(true) }] : []
  if (tale && !tale.fighting) story.push({ id: 'map', name: 'Map', glyph: 'map', note: 'Places, and where the quests go on', run: () => tale.showMap(true) })
  if (tale && !tale.fighting) story.push({ id: 'bag', name: 'Bag', glyph: 'bag', note: 'What everybody shares', run: () => tale.showBag(true) })
  if (tale && !tale.fighting) story.push({ id: 'company', name: 'Company', glyph: 'hourglass', note: 'Rest, and who comes along', run: () => tale.showCompany(true) })
  if (tale && !tale.fighting) story.push({ id: 'attack', name: 'Attack', glyph: 'duel', note: 'Then point at somebody', run: () => tale.arm() })
  const items: MenuItem[] = [
    { id: 'skills', name: 'Skills', glyph: 'fist', run: () => desk.open('skills') },
    { id: 'spells', name: 'Spells', glyph: 'book', run: () => desk.open('spells') },
    { id: 'hero', name: 'Hero', glyph: 'person', run: () => desk.open('hero') },
    { id: 'level', name: 'Level', glyph: 'grow', run: () => desk.open('level') },
    { id: 'gear', name: 'Gear', glyph: 'armor', run: () => desk.open('gear') },
    { id: 'score', name: 'Score', glyph: 'notes', note: 'Write a turn', run: () => studio.session!.score.toggle() },
    { id: 'numbers', name: 'Creature', glyph: 'eye', note: pointed ? creatures[pointed]?.name ?? '' : 'The one acting', run: () => { if (pointed) studio.inspect(pointed); studio.showSide(studio.side === 'numbers' ? null : 'numbers') } },
    { id: 'log', name: 'Combat log', glyph: 'scroll', run: () => studio.showSide(studio.side === 'log' ? null : 'log') },
    { id: 'camera', name: 'Find the acting one', glyph: 'camera', run: () => { const { actor } = studio.commander!; if (actor) studio.stage?.focus(actor) } },
    { id: 'grid', name: 'Grid', glyph: 'web', note: studio.settings.showGrid ? 'On' : 'Off', run: () => studio.set({ showGrid: !studio.settings.showGrid }) },
  ]
  // Between the fights the button for the help opens the map.
  if (tale && !tale.fighting && studio.leave === null) items.push({ id: 'help', name: 'Help', glyph: 'word', run: () => document.querySelector<HTMLElement>('[data-pad=help]')?.click() })
  return [...story, ...(tale && !tale.fighting ? items.filter((it) => !ONLY_IN_FIGHTS.has(it.id)) : items)]
}
