// Conditions and effects as forms to fill in: which kinds there are, what they begin with, and what one can choose.
import { ConditionSchema, EffectSchema, type Condition, type Effect, type StateDef } from '@fukuro/story'
import { parse } from 'yaml'
import type { Known } from './quests.ts'
import { flowText } from './yaml-edit.ts'

type Raw = Record<string, any>
/** Stands for a flag that is only made when the change is written. */
export const NEW_FLAG = 'state.new-flag-to-be-named'

export const CONDITION_FORMS = {
  state: 'Something is so', option: 'Somebody has said', talk: 'They have talked with', obtained: 'They have found', held: 'They carry', entered: 'They have been at', fate: 'What became of', hostile: 'Is hostile', here: 'Is here', 'in-party': 'Travels along', quest: 'Another quest', objective: 'An objective',
  all: 'All of these', any: 'One of these', none: 'None of these', text: 'Anything else, as text',
} as const
export type ConditionForm = keyof typeof CONDITION_FORMS
export const EFFECT_FORMS = { set: 'Something is so now', change: 'A number changes', give: 'They get', take: 'They lose', quest: 'A quest', fate: 'What becomes of', hostile: 'Turns against them', calm: 'Makes peace', text: 'Anything else, as text' } as const
export type EffectForm = keyof typeof EFFECT_FORMS
export const isMany = (form: ConditionForm): form is 'all' | 'any' | 'none' => form === 'all' || form === 'any' || form === 'none'

const only = (it: Raw, ...keys: string[]) => Object.keys(it).every((key) => keys.includes(key))
export function formOf(condition: Condition): ConditionForm {
  const it = condition as Raw
  for (const form of ['all', 'any', 'none'] as const) if (form in it) return form
  if ('state' in it && !Array.isArray(it['is']) && ['is', 'at-least', 'at-most', 'includes'].filter((key) => key in it).length < 2) return 'state'
  if ('option' in it) return 'option'
  if (it['happened'] === 'talk' && only(it, 'happened', 'with') && it['with'] && only(it['with'], 'dialogue')) return 'talk'
  if (it['happened'] === 'entered' && only(it, 'happened', 'with') && it['with'] && only(it['with'], 'place')) return 'entered'
  if (('held' in it && typeof it['held'] === 'string') || ('obtained' in it && typeof it['obtained'] === 'string')) return 'held' in it ? 'held' : 'obtained'
  if (('quest' in it || 'fate' in it) && !Array.isArray(it['is'])) return 'quest' in it ? 'quest' : 'fate'
  for (const form of ['objective', 'hostile', 'here', 'in-party'] as const) if (form in it) return form
  return 'text'
}
export function effectFormOf(effect: Effect): EffectForm {
  const it = effect as Raw
  for (const form of ['set', 'change', 'give', 'take', 'quest', 'fate', 'hostile', 'calm'] as const) if (form in it) return form
  return 'text'
}

const kindOfState = (state: Partial<StateDef> | undefined) => (state?.when ? 'flag' : state?.kind ?? 'flag')
/** The first thing one can ask about a state. */
export function testOf(id: string, known: Known): Condition {
  const state = known.states.get(id)
  const of = state?.owner === 'character' ? { of: 'anyone' } : state?.owner === 'player' ? { of: 'player' } : state?.owner === 'faction' ? { of: known.things.group[0]?.id ?? 'group.somebody' } : {}
  const kind = kindOfState(state)
  return { state: id, ...of, ...(kind === 'number' ? { 'at-least': 1 } : kind === 'stage' ? { is: state?.values?.[0] ?? '' } : kind === 'set' ? { includes: state?.values?.[0] ?? '' } : {}) }
}
export function settingOf(id: string, known: Known): Effect {
  const state = known.states.get(id)
  const kind = kindOfState(state)
  const of = state?.owner === 'character' ? { of: 'main' } : state?.owner === 'player' ? { of: 'player' } : state?.owner === 'faction' ? { of: known.things.group[0]?.id ?? 'group.somebody' } : {}
  return kind === 'number' ? { change: id, ...of, by: 1 } : { set: id, ...of, to: kind === 'stage' ? state?.values?.[0] ?? '' : kind === 'time' ? 'now' : kind === 'set' ? [] : true }
}
/** States that can be asked for: a moment in time is no yes or no. */
export const asked = (known: Known) => known.things.state.filter(({ id }) => known.states.get(id)?.kind !== 'time')
/** States that somebody can set: not those that are worked out. */
export const settable = (known: Known, number: boolean) => known.things.state.filter(({ id }) => { const state = known.states.get(id); return !state?.when && state?.kind !== 'set' && (state?.kind === 'number') === number })

/** Null: the story has nothing of the kind yet. */
export function firstOf(form: ConditionForm, known: Known, old: Condition | null = null): Condition | null {
  const { things } = known
  const one = (list: readonly { id: string }[], make: (id: string) => Condition) => (list[0] ? make(list[0].id) : null)
  switch (form) {
    case 'all': case 'any': case 'none': {
      const parts = old && isMany(formOf(old)) ? (Object.values(old)[0] as Condition[]) : old ? [old] : []
      return { [form]: parts } as Condition
    }
    case 'state': return one(asked(known), (id) => testOf(id, known)) ?? { state: NEW_FLAG }
    case 'option': return one(known.options, (option) => ({ option, was: 'chosen' }))
    case 'talk': return one(things.dialogue, (dialogue) => ({ happened: 'talk', with: { dialogue } }))
    case 'entered': return one(things.place, (place) => ({ happened: 'entered', with: { place } }))
    case 'held': return one(things.item, (held) => ({ held }))
    case 'obtained': return one(things.item, (obtained) => ({ obtained }))
    case 'quest': return one(things.quest, (quest) => ({ quest, is: 'completed' }))
    case 'objective': return one(known.objectives, (objective) => ({ objective, is: 'done' }))
    case 'fate': return one(things.character, (fate) => ({ fate, is: 'dead' }))
    case 'hostile': return one(things.character, (hostile) => ({ hostile }))
    case 'here': return one(things.character, (here) => ({ here }))
    case 'in-party': return one(things.character, (id) => ({ 'in-party': id }))
    case 'text': return old
  }
}
export function firstEffect(form: EffectForm, known: Known, old: Effect | null = null): Effect | null {
  const { things } = known
  const one = (list: readonly { id: string }[], make: (id: string) => Effect) => (list[0] ? make(list[0].id) : null)
  switch (form) {
    case 'set': return one(settable(known, false), (id) => settingOf(id, known)) ?? { set: NEW_FLAG, to: true }
    case 'change': return one(settable(known, true), (id) => settingOf(id, known))
    case 'give': return one(things.item, (give) => ({ give, count: 1 }))
    case 'take': return one(things.item, (take) => ({ take, count: 1 }))
    case 'quest': return one(things.quest, (quest) => ({ quest, do: 'start' }))
    case 'fate': return one(things.character, (fate) => ({ fate, becomes: 'departed' }))
    case 'hostile': return one(things.character, (hostile) => ({ hostile }))
    case 'calm': return one(things.character, (calm) => ({ calm }))
    case 'text': return old
  }
}

/** What somebody has typed, or why it cannot be read. */
export function readPhrase<T extends 'condition' | 'effect'>(what: T, text: string): { value: T extends 'condition' ? Condition : Effect } | { fault: string } {
  let raw: unknown
  try { raw = parse(text) } catch (error) { return { fault: (error as Error).message.split('\n')[0]! } }
  const read = (what === 'condition' ? ConditionSchema : EffectSchema).safeParse(raw)
  // As it was typed: without what the schema fills in.
  return read.success ? { value: raw as never } : { fault: read.error.issues.map((it) => [it.path.join('.'), it.message].filter(Boolean).join(': ')).join('; ') }
}
export const phraseText = (value: Condition | Effect): string => flowText(value)
/** Without what goes without saying. */
export function trimmed(effect: Effect): Effect {
  const it = { ...effect } as Raw
  if (it['count'] === 1) delete it['count']
  if (it['with'] && Object.keys(it['with']).length === 0) delete it['with']
  return it as Effect
}
/** Puts a real flag where the page has left a place for one. */
export const named = <T>(value: T, id: string): T => JSON.parse(JSON.stringify(value).replaceAll(NEW_FLAG, id)) as T
