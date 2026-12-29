// Gathering: heroes whose turns are torn apart by enemies wait for the last of them, and act together from then on.
// The rules know this as acting later. Here is only the plan: who waits, for whom, and who acts first because of it.
import { currentActor, look, together, type AnyCommand, type Content, type GameState } from '@fukuro/rules'

export interface Gathering {
  /** Everybody acts right after this one, who comes last. */
  at: string
  /** Who waits, in the order of their turns. */
  waits: string[]
  /** Enemies and others who act before that. */
  first: string[]
  /** Heroes who have acted this round, so they can't wait any more. */
  late: string[]
}
/** Has somebody done something in this turn that can't be put off? Whoever has not begun still can. */
function mayWait({ encounter }: GameState, id: string): boolean {
  if (currentActor(encounter!) !== id && !encounter!.waiting.includes(id)) return true
  const turn = encounter!.turns[id]
  return turn !== undefined && turn.standard >= 1 && !turn.moved && !turn.stepped
}
/** The best way to bring everybody together who still acts this round. Null: nobody is torn apart from here on, or nobody can wait. */
export function gathering(state: GameState, content: Content): Gathering | null {
  const { encounter, creatures } = state
  const actor = encounter && encounter.winner === null ? currentActor(encounter) : null
  if (!encounter || !actor) return null
  return look(state, content, (w) => {
    const there = (id: string) => creatures[id] !== undefined && w.isUp(id) && !(encounter.surprise && encounter.unaware.includes(id))
    const acts = (id: string) => there(id) && w.rule(id, 'can-act')
    const ours = (id: string) => w.sideOf(id) === w.sideOf(actor) && w.handOf(id) === w.handOf(actor)
    const order = encounter.order.map((e) => e.creature)
    const still = order.slice(encounter.current).filter((id) => ours(id) && acts(id))
    const at = still.at(-1)
    if (at === undefined || together(w).includes(at)) return null
    // Those right in front of the last one act together with them anyway.
    const last = order.indexOf(at)
    let begins = last
    while (begins > encounter.current && (ours(order[begins - 1]!) || !there(order[begins - 1]!))) begins--
    const waits = still.filter((id) => order.indexOf(id) < begins && mayWait(state, id))
    if (waits.length === 0) return null
    return {
      at, waits, first: order.slice(encounter.current, last).filter((id) => !ours(id) && there(id)),
      late: order.slice(0, begins).filter((id) => ours(id) && acts(id) && !waits.includes(id)),
    }
  })
}
/** What the plan asks for now that one of ours has the turn: somebody waits, everybody is together, or it can't be done any more. Null: somebody has something else to do first. */
export function gather(state: GameState, content: Content, { at, waits }: Pick<Gathering, 'at' | 'waits'>): AnyCommand | 'together' | 'over' | null {
  const { encounter } = state
  const actor = encounter && encounter.winner === null ? currentActor(encounter) : null
  if (!encounter || !actor) return 'over'
  return look(state, content, (w) => {
    const group = together(w)
    if (group.includes(at)) return 'together'
    const later = encounter.order.slice(encounter.current + 1).some((e) => e.creature === at)
    if (!later || !state.creatures[at] || !w.isUp(at) || !w.rule(at, 'can-act') || w.handOf(at) !== w.handOf(actor)) return 'over'
    const next = group.find((id) => waits.includes(id) && mayWait(state, id) && w.rule(id, 'can-act'))
    if (next === undefined) return null
    return next === actor ? { type: 'delay', actor, after: at } : { type: 'switch', actor, to: next }
  })
}
