// What stands in brackets behind a feat or a feature: what it comes to for this hero. And what a level, or a point more, makes of those they have already.
// It is read from the rules, see comesTo there: docs/cookbook/say-what-a-feature-comes-to.md
import { comesTo, comesToWords, look, type ComesTo, type Content, type GameState } from '@fukuro/rules'

/** Null: it is the same for everybody. */
export const bracketsOf = (state: GameState, content: Content, id: string, pick: string): string | null => look(state, content, (w) => comesToWords(comesTo(w, id, pick)))

export interface Grown { name: string; from: string; to: string }
/** What they have before and after, and what is another number then. */
export function grown(before: GameState, after: GameState, id: string, content: Content): Grown[] {
  const read = (state: GameState) => look(state, content, (w) => {
    const all = new Map<string, { name: string; list: ComesTo[] }>()
    for (const { owner, instance, feature } of w.actives(id)) {
      if (owner !== id || instance.source !== 'build') continue
      const { choice } = instance.state
      const pick = typeof choice === 'string' ? `${feature.id}:${choice}` : feature.id
      if (!all.has(pick)) all.set(pick, { name: feature.name, list: comesTo(w, id, pick) })
    }
    return all
  })
  const [old, now] = [read(before), read(after)]
  return [...now].flatMap(([pick, { name, list }]) => list.flatMap((it) => {
    const was = old.get(pick)?.list.find((one) => one.what === it.what && one.when === it.when)
    return was && was.value !== it.value ? [{ name: `${[name, it.when].filter(Boolean).join(', ')}: ${it.what}`, from: was.value, to: it.value }] : []
  }))
}
