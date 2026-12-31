// Who is not their own master, as the player reads it: what they do, what has done it to them, and how long it lasts.
import { look, type Content, type Control, type ControlKind, type GameState, type Instance, type World } from '@fukuro/rules'
import { endsWithFight } from './party.ts'

export interface Plight {
  /** Null: nobody steers them, but every turn may bring something else. */
  kind: ControlKind | null
  /** The condition, such as Frightened, and what its text says. */
  name: string
  text: string
  feature: string
  /** Who has caused it. Null: nobody but themselves. */
  by: string | null
  /** What they do, in a few words. */
  does: string
  /** How long, in a few words. */
  left: string
}
/** What somebody in the grip of something does. {by} is whoever has caused it. */
export const PLIGHTS: Readonly<Record<ControlKind | 'confused', string>> = {
  flees: 'Runs away', comes: 'Comes to {by}', berserk: 'Strikes at whoever is closest', serves: 'Fights for {by}', befriended: 'Takes {by} for a friend', confused: 'Does something else every turn',
}
/** The tag of conditions that roll anew every turn what somebody does. */
const CONFUSION = 'confusion'
/** Rounds in a minute. More than that is longer than any fight. */
const LONG = 10

/** Who steers somebody right now: usually whoever plays them, but not while something else has got hold of them. */
export const steeredBy = (state: GameState, content: Content, id: string): 'player' | 'ai' => (state.creatures[id] ? look(state, content, (w) => w.handOf(id)) : 'ai')

/** Rounds as a number and the largest unit that still says enough: up to twenty rounds, up to a hundred minutes, then hours. */
function spanOf(rounds: number): [many: number, unit: 'round' | 'minute' | 'hour'] {
  if (rounds <= LONG * 2) return [Math.max(1, rounds), 'round']
  const minutes = Math.round(rounds / LONG)
  return minutes < 100 ? [minutes, 'minute'] : [Math.round(minutes / 60), 'hour']
}
/** Such as "24 hours". */
export function howLong(rounds: number): string {
  const [many, unit] = spanOf(rounds)
  return `${many} ${unit}${many === 1 ? '' : 's'}`
}
/** The rounds until something ends by itself. Infinity: nobody counts them, or the fight ends it before. */
function countedFor(w: World, { ends, feature }: Pick<Instance, 'ends' | 'feature'>, held: 'end' | 'run-on'): { rounds: number; over: boolean } {
  const rounds = Math.min(...ends.flatMap((e) => (e.on === 'rounds' ? [e.left] : e.on === 'clock' ? [e.at - w.state.clock] : [])))
  const over = w.state.encounter !== null && (ends.some((e) => e.on === 'combat-end') || endsWithFight(w, feature, held))
  return { rounds: rounds > LONG && over ? Infinity : rounds, over }
}
/** The same as `untilWords` in the fewest signs, to stand at a symbol: "3r", "5m", "24h". Null: there is no number to tell. */
export function untilBrief(w: World, instance: Pick<Instance, 'ends' | 'feature'>, held: 'end' | 'run-on' = 'end'): string | null {
  const { rounds } = countedFor(w, instance, held)
  if (rounds === Infinity) return null
  const [many, unit] = spanOf(rounds)
  return `${many}${unit[0]}`
}
/** How long something lasts, as the player reads it. `held`: whether what holds somebody ends with the fight, see the settings of a scene. */
export function untilWords(w: World, { ends, feature }: Pick<Instance, 'ends' | 'feature'>, held: 'end' | 'run-on' = 'end'): string {
  const { rounds, over } = countedFor(w, { ends, feature }, held)
  if (rounds < Infinity) {
    const [many, unit] = spanOf(rounds)
    return many === 1 ? `one more ${unit}` : `${many} more ${unit}s`
  }
  if (over) return 'until the fight ends'
  const focus = ends.find((e) => e.on === 'concentration')
  if (focus) return `as long as ${w.name(focus.creature)} concentrates`
  return ends.some((e) => e.on === 'rest') ? 'until the next rest' : w.content.feature(feature).tags.includes('lasting') ? 'for good' : 'until something ends it'
}
/** What has got hold of somebody, or null if they are their own master. */
export function plightOf(w: World, id: string, held: 'end' | 'run-on' = 'end'): Plight | null {
  if (!w.isUp(id)) return null
  const control: Control | null = w.controlOf(id)
  const instances = Object.values(w.state.instances)
  const instance = control ? w.state.instances[control.instance] : instances.find((i) => i.bearer.kind === 'creature' && i.bearer.id === id && w.content.feature(i.feature).tags.includes(CONFUSION))
  if (!instance) return null
  // One bad turn of somebody confused is a part of the whole.
  const { tags } = w.content.feature(instance.feature)
  const whole = (tags.includes(CONFUSION) && instances.filter((i) => i.bearer.id === id && w.content.feature(i.feature).tags.includes(CONFUSION)).sort((a, b) => Number(w.content.feature(b.feature).on['turn.started'] !== undefined) - Number(w.content.feature(a.feature).on['turn.started'] !== undefined))[0]) || instance
  const { name, text = '' } = w.content.feature(whole.feature)
  const by = w.state.creatures[whole.source] && whole.source !== id ? whole.source : null
  const who = control && control.by !== id ? w.name(control.by) : by === null ? 'somebody' : w.name(by)
  const kind = control?.kind ?? null
  return { kind, name, text, feature: whole.feature, by, does: PLIGHTS[kind ?? 'confused'].replace('{by}', who), left: untilWords(w, whole, held) }
}
/** The same in one line: "Frightened by the ogre: runs away, 3 more rounds." */
export const plightWords = (w: World, { name, by, does, left }: Plight): string => `${name}${by === null ? '' : ` by ${w.name(by)}`}: ${does.charAt(0).toLowerCase()}${does.slice(1)}, ${left}.`
