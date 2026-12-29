// What the others could try for a deed on the paper: every maneuver, spell, ability and step that has to do with its target or with whoever does it.
// Whether any of it helps is not decided here. The score tries them out with the rules: score.ts, `helpers`.
import { look, optionsFor, space, type AimedOption, type Content, type GameState, type Point, type World } from '@fukuro/rules'
import type { Note } from './score.ts'

/** `actor` could do this. `state`: it is their turn. `goal`: the deed that wants help. */
export function offersOf(state: GameState, content: Content, actor: string, goal: Note['command']): Note['command'][] {
  const c = goal as Record<string, unknown> & Note['command']
  const target = Array.isArray(c['targets']) ? (c['targets'] as string[])[0] : typeof c['target'] === 'string' ? c['target'] : undefined
  if (!state.creatures[actor]) return []
  return look(state, content, (w): Note['command'][] => {
    const o = optionsFor(w, actor)
    const foe = target !== undefined && w.present().includes(target) && !w.isAlly(actor, target) ? target : null
    const at = foe === null ? null : state.encounter!.positions[foe] ?? null
    const all: Note['command'][] = []
    if (foe) for (const type of ['trip', 'disarm', 'bull-rush'] as const) if (o[type].some((t) => t.target === foe && t.problem === null)) all.push({ type, actor, target: foe } as Note['command'])
    const aimed = (option: AimedOption, make: (aim: object) => object) => {
      if (option.problem !== null || option.toggled !== null) return
      if (option.kind === 'self') all.push(make({}) as Note['command'])
      else if (option.kind === 'place') { if (at) all.push(make({ at }) as Note['command']) }
      // At whoever is struck, or at whoever strikes.
      else for (const id of new Set([...(foe ? [foe] : []), c.actor])) if (option.targets.some((t) => t.target === id && t.problem === null)) all.push(make({ targets: [id] }) as Note['command'])
    }
    for (const s of o.spells) aimed(s, (aim) => ({ type: 'cast', actor, book: s.book, spell: s.spell, level: s.level, defensive: false, ...aim }))
    for (const a of o.actions) aimed(a, (aim) => ({ type: 'use', actor, action: a.id, ...aim }))
    for (const path of foe ? behind(w, c.actor, foe, o.moves) : []) all.push({ type: 'move', actor, path } as unknown as Note['command'])
    return all
  })
}
/** The ways to the squares opposite a friend, across the enemy. The two closest to the middle of the other side are worth a try. */
function behind(w: World, friend: string, foe: string, moves: { at: Point; path: Point[]; actions: number; harmful: boolean }[]): Point[][] {
  const { positions } = w.state.encounter!
  const [from, of] = [positions[friend], positions[foe]]
  if (!from || !of) return []
  const half = (id: string) => space.sideOf(w, id) / 2
  const middle = { x: of.x + half(foe), y: of.y + half(foe) }
  const other = { x: 2 * middle.x - (from.x + half(friend)), y: 2 * middle.y - (from.y + half(friend)) }
  const far = ({ x, y }: Point) => Math.hypot(x + 0.5 - other.x, y + 0.5 - other.y)
  return moves.filter((m) => m.actions === 1 && !m.harmful && far(m.at) < 1.6).sort((a, b) => far(a.at) - far(b.at)).slice(0, 2).map((m) => m.path)
}
