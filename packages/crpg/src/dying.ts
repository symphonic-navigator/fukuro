// How it stands with somebody who lies there below 0 hit points, as the player reads it: how far from death, what the next roll can do, and who can help.
import { facesOf, goodFaces, previewBleed, type World } from '@fukuro/rules'

export interface Dying {
  hp: number
  /** So many hit points are the end, such as -14. Null: they do not die of wounds. */
  end: number | null
  /** How far they have come on the way there, 0 to 1. */
  share: number
  /** Whether it is really death that waits there. Otherwise they sink no deeper, and bleed no more. */
  deadly: boolean
  /** Bleeds no more. */
  stable: boolean
  /** Percent to stop bleeding by themselves at the start of their next turn, and the least the die has to show. Null: they are stable. */
  chance: number | null
  least: number | null
}
/** Null: they are not dying, or dead already. */
export function dyingOf(w: World, id: string): Dying | null {
  if (!w.state.creatures[id] || w.creature(id).dead || !w.has(id, 'feature.dying')) return null
  const hp = w.hp(id)
  const { stable } = w.creature(id)
  const point = w.rule(id, 'death-threshold') ? w.stat(id, 'death-point').total : null
  const good = stable ? null : goodFaces(facesOf(previewBleed(w, id).roll))
  return {
    hp, stable, end: point === null ? null : -point, share: point ? Math.max(0, Math.min(1, -hp / point)) : 0, deadly: point !== null && w.mayDie(id),
    chance: good === null ? null : good * 5, least: good === null ? null : 21 - good,
  }
}
/** A number of hit points with a proper minus. */
export const pointsOf = (n: number): string => (n < 0 ? `−${-n}` : String(n))
/** The whole of it, in short sentences. */
export function dyingWords(w: World, id: string): string {
  const dying = dyingOf(w, id)
  if (!dying) return ''
  const { hp, end, deadly, stable, chance, least } = dying
  const action = w.state.aid ? w.content.action(w.state.aid) : null
  const spares = action?.aid?.spares === true && !w.creature(id).tended && !w.mayDie(id)
  const stands = `${pointsOf(hp)} hit points${end === null ? '' : deadly ? `, dead at ${pointsOf(end)}` : ''}.`
  const fate = end === null || deadly ? '' : ` They do not die in this fight, and sink no deeper than ${pointsOf(end)}.`
  if (stable) return `${stands} Unconscious, but bleeds no more until the next wound.${fate} Healing to 0 or more wakes them.${spares ? ` ${action!.name} still spares them the injury after the fight.` : ''}`
  return `${stands} Unconscious, and loses 1 each turn.${fate} At the start of their turn a Constitution check can stop it: ${chance}%, ${least === 20 ? 'only a 20' : `${least} or more on the die`}. ${action ? `${action.name} or any healing stops it` : 'Any healing stops it'} at once.${spares ? ` ${action!.name} also spares them the injury after the fight.` : ''}`
}
