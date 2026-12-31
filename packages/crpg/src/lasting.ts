// What is at work on somebody, as the player reads it: what it gives, and how long it still lasts. Nothing of it is a secret.
import type { Content, Feature, Instance, World } from '@fukuro/rules'
import { untilBrief, untilWords } from './control.ts'

export interface Lasting {
  feature: string
  name: string
  text: string
  harms: boolean
  /** So bad that nobody may miss it. */
  serious: boolean
  /** Rounds until it ends by itself. Null: nobody counts them. */
  rounds: number | null
  /** How long, in a few words. */
  left: string
  /** The same in the fewest signs, to stand at its symbol: "3r", "5m", "24h". Null: there is no number to tell. */
  brief: string | null
  /** The numbers it changes right now, such as "armor class +2". */
  gives: string[]
}
export const SCORES: Readonly<Record<string, string>> = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' }
const STATS: Readonly<Record<string, string>> = {
  ac: 'armor class', attack: 'attack', 'damage.weapon': 'damage', 'damage.spell': 'spell damage', 'save.all': 'saves', 'save.fort': 'Fortitude', 'save.ref': 'Reflex', 'save.will': 'Will', 'skill.all': 'skills', speed: 'speed', hp: 'hit points', initiative: 'initiative', cmb: 'maneuvers', cmd: 'defense against maneuvers', 'spell-dc': 'the difficulty of spells', 'spell-resistance': 'spell resistance', 'fast-healing': 'fast healing', concentration: 'concentration',
}
/** What a number is called, or null: it says nothing to a player. */
export function statWords(stat: string, content: Content): string | null {
  const [kind, of = ''] = stat.split('.')
  return STATS[stat] ?? (kind === 'score' ? SCORES[of] ?? null : kind === 'ability-check' && SCORES[of] ? `${SCORES[of]} checks` : kind === 'skill' && content.has(stat) ? content.skill(stat)?.name ?? null : kind === 'resist' ? `resistance to ${content.damageType(of)?.name?.toLowerCase() ?? of}` : null)
}
const KINDS: ReadonlySet<Feature['kind']> = new Set(['condition', 'spell-effect', 'stance'])
const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`)

const GRAVE: Readonly<Record<string, (set: unknown) => boolean>> = { 'can-act': (set) => set === false, helpless: Boolean, prone: Boolean, blind: Boolean, control: Boolean }
/** Whether players have to notice it at once. A condition can say so itself, or else what it does decides. */
export const isSerious = ({ kind, serious, rules }: Pick<Feature, 'kind' | 'serious' | 'rules'>): boolean =>
  serious ?? (kind === 'condition' && rules.some(({ rule, set }) => GRAVE[rule]?.(set) ?? false))

function givenBy(w: World, id: string, { id: instance, feature }: Instance): string[] {
  const active = w.actives(id).find((a) => a.instance.id === instance)
  if (!active) return []
  const all = new Map<string, number>()
  for (const { stat, value, when } of w.content.feature(feature).modifiers) {
    const words = statWords(stat, w.content)
    // What counts only against something is in the text.
    if (words && !when) all.set(words, (all.get(words) ?? 0) + w.value(value, active))
  }
  return [...all].filter(([, by]) => by !== 0).map(([words, by]) => `${words} ${signed(by)}`)
}
/** Conditions, spells and stances on somebody. The same from two people is there once, as long as the longer one lasts. */
export function lastingOn(w: World, id: string, held: 'end' | 'run-on' = 'end'): Lasting[] {
  const found = new Map<string, Lasting>()
  for (const instance of Object.values(w.state.instances)) {
    if (instance.bearer.kind !== 'creature' || instance.bearer.id !== id || instance.source === 'build') continue
    const of = w.content.feature(instance.feature)
    const { id: feature, name, text = '', kind } = of
    if (!KINDS.has(kind)) continue
    const counted = instance.ends.flatMap((e) => (e.on === 'rounds' ? [e.left] : e.on === 'clock' ? [e.at - w.state.clock] : []))
    const rounds = counted.length > 0 ? Math.max(0, Math.min(...counted)) : null
    const old = found.get(feature)
    if (old && (old.rounds === null || (rounds !== null && rounds <= old.rounds))) continue
    found.set(feature, { feature, name, text, harms: kind === 'condition', serious: isSerious(of) && !w.creature(id).dead, rounds, left: untilWords(w, instance, held), brief: untilBrief(w, instance, held), gives: givenBy(w, id, instance) })
  }
  return [...found.values()]
}
/** All of it in one line: "Shield of Faith: armor class +2, 9 more rounds." */
export const lastingWords = ({ name, gives, left, text }: Lasting): string => `${name}: ${[...gives, left].join(', ')}.${text ? ` ${text}` : ''}`
