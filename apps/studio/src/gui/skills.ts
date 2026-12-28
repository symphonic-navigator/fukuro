// The page of skills, ready to be shown: everything a hero can do, in chapters. What lies where and what is in the hand: game/desk.ts.
import { everything, keyOf, type Ability, type Group } from '@fukuro/crpg'
import type { Pages, Skill } from '@fukuro/game'
import type { GlyphName } from '@fukuro/ui'
import { carrierOf, dragged, landOn } from '../game/carry.ts'
import { symbolOf } from '../game/symbols.ts'
import type { Studio } from '../studio.ts'
import { COST, sheetOfAbility } from './facts.ts'

/** The kinds of the book. "spell" is whatever has a level. */
const KINDS: { id: Group | 'spell'; name: string; short: string; glyph: GlyphName }[] = [
  { id: 'attack', name: 'Attacks', short: 'Attacks', glyph: 'sword' }, { id: 'ability', name: 'Abilities', short: 'Abilities', glyph: 'star' }, { id: 'stance', name: 'Stances, on until switched off', short: 'Stances', glyph: 'shield' },
  { id: 'maneuver', name: 'Maneuvers', short: 'Maneuvers', glyph: 'trip' }, { id: 'tactic', name: 'Tactics', short: 'Tactics', glyph: 'hourglass' }, { id: 'potion', name: 'Potions', short: 'Potions', glyph: 'potion' }, { id: 'device', name: 'Scrolls and wands', short: 'Scrolls and wands', glyph: 'scroll' }, { id: 'spell', name: 'Spells', short: 'Spells', glyph: 'spiral' },
]
const kindOf = (a: Ability): string => (a.spell !== null ? 'spell' : a.group)
/** What belongs together, then the spells by their level. */
function chaptersOf(kit: readonly Ability[]): { title: string; abilities: Ability[] }[] {
  const spells = kit.filter((a) => a.spell !== null)
  const levels = [...new Set(spells.map((a) => a.spell!.level))].sort((a, b) => a - b)
  return [
    ...KINDS.filter((k) => k.id !== 'spell').map(({ id, name }) => ({ title: name, abilities: kit.filter((a) => kindOf(a) === id) })),
    ...levels.map((level) => ({ title: level === 0 ? 'Cantrips, as often as you like' : `Spells of level ${level}`, abilities: spells.filter((a) => a.spell!.level === level) })),
  ].filter((c) => c.abilities.length > 0)
}
export function skillsOf(studio: Studio): Pages['skills'] {
  const [desk, commander] = [studio.desk!, studio.commander!]
  const id = desk.selected!
  const { content, snapshot: { state } } = commander.session
  const kit = commander.kitOf(id)
  const there = KINDS.filter((k) => kit.some((a) => kindOf(a) === k.id))
  const kind = there.some((k) => k.id === desk.sort) ? desk.sort : null
  const { carried, light, marks } = desk
  const inBar = new Set(desk.bar(id).flatMap((it) => everything(it).map(keyOf)))
  const chapters = chaptersOf(kind ? kit.filter((a) => kindOf(a) === kind) : kit)
  const row = kit.find((a) => a.key === desk.chosen)
  const about = carried ? kit.find((a) => a.key === keyOf(everything(carried.what)[0]!)) : light ? desk.abilityAt(light) : row
  const skillOf = (a: Ability): Skill => ({ key: a.key, name: a.name, kind: kindOf(a), level: a.spell?.level ?? null, ...symbolOf(a, state, content), left: a.left, cost: COST[a.cost], inBar: inBar.has(a.key), marked: marks.includes(a.key) })
  const find = (key: string) => kit.find((a) => a.key === key)
  return {
    data: {
      chapters: chapters.map(({ title, abilities }) => ({ title, skills: abilities.map(skillOf) })), kinds: there.map((k) => ({ id: k.id, name: k.short, glyph: k.glyph })), kind, about: about ? sheetOfAbility(about, state, content, id) : null,
      first: (row && (!kind || kindOf(row) === kind) ? row : chapters[0]?.abilities[0])?.key ?? null, carrying: carried !== null, onBar: light !== null, changed: desk.isOwn(id),
      defensive: kit.some((a) => a.spell !== null) ? commander.defensive : null, dead: state.creatures[id]!.dead,
    },
    orders: {
      sort: (to) => desk.setSort(to), mark: (key, on) => desk.markSkill(key, on), reset: () => desk.reset(), done: () => desk.done(), castDefensively: (on) => commander.setDefensive(on),
      take: (key) => { const it = find(key); if (desk.carried) desk.drop(); else if (it) desk.take(desk.bundleOf(it.shortcut)) },
      drag: (key, event) => { const it = find(key); if (it && !desk.carried) carrierOf(desk).press(event, dragged(marks.flatMap((m) => find(m) ?? []), it), null, landOn(desk)) },
    },
  }
}
