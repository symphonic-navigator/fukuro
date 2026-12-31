// Which skills are the same thing in several strengths, such as three spells that heal, and how strong each is among them.
// Everything follows from what a skill does, what it is called and which sign it has. Nobody writes down a strength. Recipe: docs/cookbook/add-a-symbol.md.
import { parseDice, type Action, type Content } from '@fukuro/rules'
import { wordsOf } from './bars.ts'

/** Spells by the lowest level at which somebody learns them, the rest by their dice. */
function mightOf({ spell, heal, damage }: Action): number {
  if (spell) return Math.min(...Object.values(spell.lists))
  return [heal, ...damage].reduce((sum, it) => { if (!it?.dice) return sum; const { count, sides, bonus } = parseDice(it.dice); return sum + count * (sides + 1) / 2 + bonus }, 0)
}
/** What it does, without how much, how far and to how many. */
const formOf = ({ glyph, damage, heal, attack, shots, handler, toggle, spell }: Action): string =>
  JSON.stringify([glyph, damage.map((d) => d.type), heal !== undefined, attack !== undefined, shots !== undefined, handler, toggle, spell?.school])
/** What it does to somebody whom it takes in full. Null: it leaves nothing, or a script knows. */
function effectOf({ apply, params }: Action): string | null {
  if (typeof params['feature'] === 'string') return params['feature']
  const all = apply.filter((a) => a.save !== 'succeeded').map((a) => a.feature).sort()
  return all.length > 0 ? all.join(' ') : null
}

const known = new WeakMap<Content, Map<string, number>>()
function strengths(content: Content): Map<string, number> {
  const was = known.get(content)
  if (was) return was
  const piles = new Map<string, { common: string[]; effect: string | null; of: Action[] }[]>()
  for (const action of content.ofKind('action').filter((a) => a.glyph !== undefined && Number.isFinite(mightOf(a))).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const form = formOf(action)
    const some = piles.get(form) ?? []
    piles.set(form, some)
    const [mine, effect] = [wordsOf(action.name), effectOf(action)]
    // The same effect. Where there is none to compare, a word in common.
    const pile = some.find((it) => it.effect === effect && (effect !== null || it.common.some((w) => mine.includes(w))))
    if (pile) { pile.of.push(action); pile.common = pile.common.filter((w) => mine.includes(w)) } else some.push({ common: mine, effect, of: [action] })
  }
  const found = new Map<string, number>()
  for (const { of } of [...piles.values()].flat()) {
    const steps = [...new Set(of.map(mightOf))].sort((a, b) => a - b)
    if (steps.length > 1) for (const action of of) found.set(action.id, steps.indexOf(mightOf(action)) + 1)
  }
  known.set(content, found)
  return found
}
/** 1 for the weakest of its kind. Null: there is only one strength of it. The same for everybody, whatever they have learned. */
export const strengthOf = (action: string, content: Content): number | null => strengths(content).get(action) ?? null
