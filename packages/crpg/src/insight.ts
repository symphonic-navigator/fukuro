// What the heroes can read in the heads of others: whether at all, and in which words. It reads intentions and changes nothing.
// A sentence is made of parts. Whoever wants another language exchanges the texts.
import type { Intention, Minds } from '@fukuro/mind'
import { look, profile, SIZES, sizeOf, sees, weaponsOf, type Content, type GameState, type World } from '@fukuro/rules'
import type { SceneTable } from './minds.ts'
import { SETTINGS, type RunDeps } from './run.ts'
import { HEROES } from './sides.ts'

/** A thought by its key, with what goes into the gaps. `deed` is the name of a spell or ability as the content has it. */
export interface Sentence { say: ThoughtKey; whom?: WhomKey; deed?: string; thing?: string }
export interface Reading {
  /** Null: silence. There is nobody in there. */
  now: Sentence | null
  /** What it had in mind before it thought better of it. */
  old: Sentence | null
}
/** Everything somebody can have in mind. {whom}, {deed} and {thing} are filled in. */
export const THOUGHTS = {
  smash: 'Smash {whom}!', shoot: 'Shoot {whom}!', charge: 'Run {whom} down!', close: 'Get to {whom}!', seek: 'Where is {whom}?',
  deed: '{deed}!', 'deed-on': '{deed} on {whom}!', 'deed-self': '{deed}, for me!', drink: 'My {deed}, quick!',
  operate: 'The {thing}!', break: 'Break the {thing}!', 'go-thing': 'To the {thing}!',
  defend: 'Keep my guard up.', back: 'Back a little.', flee: 'Away from here!', come: 'I have to go there.', aside: 'Not {whom}.', wait: 'Wait…', nothing: 'Hm.',
} as const
export type ThoughtKey = keyof typeof THOUGHTS
/** How somebody thinks of somebody else, whose name it does not know. */
export const WHOM = {
  small: 'the small one', big: 'the big one', caster: 'the one with the magic', healer: 'the one who heals', armored: 'the one in iron', archer: 'the one who shoots',
  hurt: 'the one who bleeds', near: 'the one in front of me', someone: 'that one', friend: 'my friend', me: 'me',
} as const
export type WhomKey = keyof typeof WHOM
export const sentenceText = (it: Sentence, thoughts: Readonly<Record<ThoughtKey, string>> = THOUGHTS, whom: Readonly<Record<WhomKey, string>> = WHOM): string => {
  const text = thoughts[it.say].replace('{whom}', it.whom ? whom[it.whom] : '').replace('{deed}', it.deed ?? '').replace('{thing}', (it.thing ?? '').toLowerCase())
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** What makes somebody stand out among the enemies of this one. The first that fits nobody else. */
function whomOf(w: World, me: string, target: string, mind: Minds['by'][string]): WhomKey {
  if (target === me) return 'me'
  if (w.isAlly(me, target)) return 'friend'
  const all = w.present().filter((id) => !w.isAlly(me, id) && w.isUp(id) && (id === target || mind.known[id]))
  const size = (id: string) => SIZES.indexOf(sizeOf(w, id))
  const ranged = (id: string) => weaponsOf(w, id).some((weapon) => profile(w, id, weapon).ranged)
  const armored = (id: string) => Object.values(w.state.items).some((i) => i.where.at === 'worn' && i.where.creature === id && i.where.slot === 'armor' && w.content.item(i.base).armor?.kind === 'heavy')
  const known = (id: string) => mind.known[id]
  const marks: [WhomKey, (id: string) => boolean][] = [
    ['healer', (id) => known(id)?.heals === true], ['caster', (id) => known(id)?.casts === true],
    ['small', (id) => size(id) < Math.max(...all.map(size))], ['big', (id) => size(id) > Math.min(...all.map(size))],
    ['armored', armored], ['archer', ranged], ['hurt', (id) => ['bleeding', 'staggering', 'down'].includes(known(id)?.health ?? '')],
    ['near', (id) => w.distance(me, id) <= 5],
  ]
  return marks.find(([, fits]) => fits(target) && all.filter(fits).length === 1)?.[0] ?? 'someone'
}
/** An intention in the parts of a sentence. */
export function sentenceOf(w: World, me: string, { what }: Pick<Intention, 'what'>, mind: Minds['by'][string]): Sentence {
  const target = what.target !== undefined && w.state.creatures[what.target] ? what.target : undefined
  const whom = target === undefined ? {} : { whom: whomOf(w, me, target, mind) }
  const thing = { thing: w.state.encounter?.fixtures[what.thing ?? '']?.name ?? what.label }
  switch (what.kind) {
    case 'attack': case 'full-attack': return { say: what.key.startsWith('strike') && weaponsOf(w, me).some((id) => { const p = profile(w, me, id); return p.ranged && what.label.startsWith(p.name) }) ? 'shoot' : 'smash', whom: 'someone', ...whom }
    case 'charge': return { say: 'charge', whom: 'someone', ...whom }
    case 'cast': case 'use': return { say: target === undefined ? 'deed' : target === me ? 'deed-self' : 'deed-on', deed: what.label, ...whom }
    case 'item': return { say: 'drink', deed: what.label }
    case 'operate': return { say: 'operate', ...thing }
    case 'smash': return { say: 'break', ...thing }
    case 'defend': return { say: 'defend' }
    case 'go': return what.key === 'flee' ? { say: 'flee' } : what.key === 'come' ? { say: 'come' } : what.key === 'stand-aside' ? { say: 'aside', whom: 'friend' } : what.key === 'retreat' ? { say: 'back' } : what.thing !== undefined ? { say: 'go-thing', ...thing } : what.key.startsWith('seek') ? { say: 'seek', whom: 'someone', ...whom } : target !== undefined ? { say: 'close', ...whom } : { say: 'nothing' }
    default: return { say: 'wait' }
  }
}
/** How much this hero sees: what the scene or the story gives everybody, and what they can do by themselves. */
export const readingOf = (w: World, hero: string, { scene, settings }: Pick<RunDeps, 'scene' | 'settings'>): number => (scene['mind-reading'] ?? settings?.reading ?? SETTINGS.reading) + w.stat(hero, 'mind-reading').total
/** What the party reads right now, by creature. Whoever nobody sees keeps their thoughts to themselves. */
export function readings(state: GameState, minds: Minds, dropped: Readonly<Record<string, Intention>>, table: SceneTable, deps: Pick<RunDeps, 'scene' | 'settings'> & { content: Content }): Record<string, Reading> {
  if (!state.encounter || state.encounter.winner !== null) return {}
  return look(state, deps.content, (w) => {
    const readers = w.present().filter((id) => w.sideOf(id) === HEROES && w.isUp(id) && readingOf(w, id, deps) >= 1)
    if (readers.length === 0) return {}
    return Object.fromEntries(w.present().flatMap((id): [string, Reading][] => {
      const mind = minds.by[id]
      if (!mind || w.sideOf(id) === HEROES || w.handOf(id) !== 'ai' || !w.isUp(id) || !readers.some((r) => sees(w, r, id))) return []
      if (!table.dials(w, id).readable) return [[id, { now: null, old: null }]]
      const [now, old] = [mind.intention, dropped[id]].map((it) => (it ? sentenceOf(w, id, it, mind) : null)) as [Sentence | null, Sentence | null]
      return [[id, { now: now ?? { say: 'nothing' }, old: old && JSON.stringify(old) !== JSON.stringify(now) ? old : null }]]
    }))
  })
}
