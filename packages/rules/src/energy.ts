// The energy of spells: somebody in whose blood there is fire makes fire of frost. See the rule energy-of-spells.
import type { Content } from './content.ts'
import type { Action } from './schema.ts'
import type { World } from './world.ts'

/** Spell → energy → the spell with it. Asked for with every look at what a spell would do, so it is kept. */
const turned = new WeakMap<Action, Map<string, Action>>()
/** A spell with other energy: its damage, and the words that say what it is. What does no damage by energy stays as it is. */
export function withEnergy(content: Content, action: Action, energy: string | undefined): Action {
  if (!energy || !action.spell || !action.spell.descriptors.concat(action.damage.map((d) => d.type)).some((it) => it !== energy && content.damageType(it)?.energy)) return action
  let kept = turned.get(action)
  if (!kept) turned.set(action, (kept = new Map()))
  let other = kept.get(energy)
  if (!other) {
    const as = (type: string) => (content.damageType(type)?.energy ? energy : type)
    kept.set(energy, (other = { ...action, damage: action.damage.map((d) => ({ ...d, type: as(d.type) })), spell: { ...action.spell, descriptors: [...new Set(action.spell.descriptors.map(as))] } }))
  }
  return other
}
/** A spell or ability as this one does it. */
export const asDoneBy = (w: World, who: string, action: Action): Action => (action.spell ? withEnergy(w.content, action, energyOf(w, who)) : action)
/** The same by its name. */
export const actionBy = (w: World, who: string, id: string): Action => asDoneBy(w, who, w.content.action(id))
/** What somebody turns the energy of their spells into, or '' if they leave it alone. */
export const energyOf = (w: World, who: string): string => String(w.rule(who, 'energy-of-spells'))
