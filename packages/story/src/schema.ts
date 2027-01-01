// The shape of all content. The prefix of the ID says what kind of definition it is.
import { z } from 'zod'
import { closest, KINDS, type Json, type Kind } from './names.ts'

const idOf = (...kinds: Kind[]) => z.string().regex(new RegExp(`^(${kinds.join('|')})\\.[a-z0-9][a-z0-9-]*$`), `must look like ${kinds.map((k) => `${k}.some-name`).join(' or ')}`)
/** An ID inside a definition. The stamp is checked elsewhere, because "pnpm story stamp" adds it. */
const Inner = z.string().regex(/^[a-z0-9][a-z0-9-]*(~[a-z0-9]{6})?$/, 'must look like some-name, with a stamp such as ~k7f2qd added by "pnpm story stamp"')
const JsonValue: z.ZodType<Json> = z.lazy(() => z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(JsonValue), z.record(z.string(), JsonValue)]))
const Params = z.record(z.string(), JsonValue)

/** Who is meant. "speaker" is the character of the player who talks, never the one they talk to. */
export const SUBJECTS = ['speaker', 'roller', 'main', 'anyone', 'everyone', 'owner', 'player'] as const
const Subject = z.string().regex(/^(speaker|roller|main|anyone|everyone|owner|player|(character|group)\.[a-z0-9][a-z0-9-]*)$/, `must be one of ${SUBJECTS.join(', ')}, or a character or group`)
const DurationSchema = z.strictObject({ seconds: z.number().optional(), minutes: z.number().optional(), hours: z.number().optional(), days: z.number().optional() })
export type Duration = z.infer<typeof DurationSchema>
export const secondsOf = (d: Duration): number => (d.seconds ?? 0) + 60 * (d.minutes ?? 0) + 3600 * (d.hours ?? 0) + 86400 * (d.days ?? 0)

export const FATES = ['alive', 'unconscious', 'dead', 'departed'] as const
export type FateName = (typeof FATES)[number]
export const QUEST_STATUS = ['unknown', 'active', 'completed', 'failed', 'abandoned', 'missed'] as const
export type QuestStatus = (typeof QUEST_STATUS)[number]

/** Reads an object by its first word: { state: … }, { held: … }. Says what is allowed if none fits. */
function byHead<T>(what: string, heads: () => Record<string, z.ZodType>): z.ZodType<T> {
  return z.unknown().transform((value, ctx): any => {
    const all = heads()
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      ctx.addIssue({ code: 'custom', message: `must be ${what} such as { ${Object.keys(all)[0]}: … }` })
      return z.NEVER
    }
    const head = Object.keys(all).find((h) => h in value)
    if (head === undefined) {
      const guess = Object.keys(value).map((key) => closest(key, Object.keys(all))).find((g) => g !== undefined)
      ctx.addIssue({ code: 'custom', message: `is not ${what}.${guess ? ` Did you mean "${guess}"?` : ''} Possible: ${Object.keys(all).join(', ')}` })
      return z.NEVER
    }
    const result = all[head]!.safeParse(value)
    if (result.success) return result.data
    for (const issue of result.error.issues) ctx.addIssue({ code: 'custom', message: issue.message, path: issue.path })
    return z.NEVER
  }) as unknown as z.ZodType<T>
}

// ---- conditions ----

export interface Test { is?: Json | undefined; 'at-least'?: number | undefined; 'at-most'?: number | undefined; includes?: string | undefined; step?: string | undefined }
export interface EventQuery { happened: string; with?: Record<string, Json> | undefined }
export type Condition =
  | { all: Condition[] } | { any: Condition[] } | { none: Condition[] } | { count: Condition[]; 'at-least': number }
  | ({ state: string; of?: string | undefined; toward?: string | undefined } & Test)
  | ({ fact: string; of: string } & Test)
  | { held: string | string[]; 'at-least'?: number | undefined }
  | { obtained: string | string[]; 'at-least'?: number | undefined }
  | { option: string; was: 'chosen' | 'refused' | 'never-offered' }
  | (EventQuery & { before?: EventQuery | undefined; 'at-least'?: number | undefined })
  | { since: string | EventQuery; 'at-least': Duration }
  | { quest: string; is?: QuestStatus | QuestStatus[] | undefined; outcome?: string | undefined }
  | { objective: string; is: 'open' | 'done' | 'passed' }
  | { fate: string; is: FateName | FateName[] }
  | { hostile: string } | { 'in-party': string } | { here: string }

const TestShape = { is: JsonValue.optional(), 'at-least': z.number().optional(), 'at-most': z.number().optional(), includes: z.string().optional() }
const Query = z.strictObject({ happened: z.string(), with: Params.optional() })
const Things = z.union([idOf('item', 'group'), z.array(idOf('item', 'group')).min(1)])
export const CONDITIONS: Record<string, { doc: string; example: string; schema: z.ZodType }> = {
  all: { doc: 'Every part is met.', example: '{ all: [{ held: item.key }, { here: character.guard }] }', schema: z.strictObject({ all: z.lazy(() => z.array(ConditionSchema)) }) },
  any: { doc: 'At least one part is met.', example: '{ any: [{ held: item.key }, { held: item.crowbar }] }', schema: z.strictObject({ any: z.lazy(() => z.array(ConditionSchema)) }) },
  none: { doc: 'No part is met.', example: '{ none: [{ hostile: character.guard }] }', schema: z.strictObject({ none: z.lazy(() => z.array(ConditionSchema)) }) },
  count: { doc: 'At least so many parts are met.', example: '{ count: [{ held: item.a }, { held: item.b }, { held: item.c }], at-least: 2 }', schema: z.strictObject({ count: z.lazy(() => z.array(ConditionSchema)), 'at-least': z.number().int().min(1) }) },
  state: { doc: 'A declared or derived state. A flag needs nothing else. States of characters, factions and players need "of", those from one to another "toward" as well. "step" asks for a step on a number.', example: '{ state: state.rapport, of: speaker, step: friend }', schema: z.strictObject({ state: idOf('state'), of: Subject.optional(), toward: Subject.optional(), step: z.string().optional(), ...TestShape }) },
  fact: { doc: 'Something the game knows about a character, such as level or class.', example: '{ fact: level, of: main, at-least: 3 }', schema: z.strictObject({ fact: z.string(), of: Subject, ...TestShape }) },
  held: { doc: 'The player has it right now: carried, stored or worn.', example: '{ held: item.key }', schema: z.strictObject({ held: Things, 'at-least': z.number().int().min(1).optional() }) },
  obtained: { doc: 'The player has ever had it. A number asks for the most ever held of each at one time.', example: '{ obtained: group.keys, at-least: 2 }', schema: z.strictObject({ obtained: Things, 'at-least': z.number().int().min(1).optional() }) },
  option: { doc: 'What was said. "refused": could be picked, and never was. "never-offered": also if it was only shown locked.', example: '{ option: say-hello~k7f2qd, was: refused }', schema: z.strictObject({ option: Inner, was: z.enum(['chosen', 'refused', 'never-offered']) }) },
  quest: { doc: 'The status of a quest, or how it ended.', example: '{ quest: quest.lost-key, is: active }', schema: z.strictObject({ quest: idOf('quest'), is: z.union([z.enum(QUEST_STATUS), z.array(z.enum(QUEST_STATUS))]).optional(), outcome: Inner.optional() }) },
  objective: { doc: 'One objective. "passed": the quest went on without it.', example: '{ objective: find-key~n2c8xt, is: done }', schema: z.strictObject({ objective: Inner, is: z.enum(['open', 'done', 'passed']) }) },
  fate: { doc: 'What became of a character.', example: '{ fate: character.guard, is: dead }', schema: z.strictObject({ fate: idOf('character'), is: z.union([z.enum(FATES), z.array(z.enum(FATES))]) }) },
  hostile: { doc: 'The character is hostile to the party.', example: '{ hostile: character.guard }', schema: z.strictObject({ hostile: idOf('character') }) },
  'in-party': { doc: 'The character travels with the party.', example: '{ in-party: character.friend }', schema: z.strictObject({ 'in-party': idOf('character') }) },
  here: { doc: 'The character is on the spot, alive and awake.', example: '{ here: character.guard }', schema: z.strictObject({ here: idOf('character') }) },
  since: { doc: 'So much time has passed since something happened last, or since a state of the kind "time".', example: '{ since: { happened: entered, with: { place: place.crypt } }, at-least: { days: 3 } }', schema: z.strictObject({ since: z.union([idOf('state'), Query]), 'at-least': DurationSchema }) },
  happened: { doc: 'Anything in the log. "before": the first time came before the first time of something else.', example: '{ happened: entered, with: { place: place.crypt }, before: { happened: entered, with: { place: place.tower } } }', schema: z.strictObject({ happened: z.string(), with: Params.optional(), before: Query.optional(), 'at-least': z.number().int().min(1).optional() }) },
}
export const ConditionSchema: z.ZodType<Condition> = byHead<Condition>('a condition', () => Object.fromEntries(Object.entries(CONDITIONS).map(([k, v]) => [k, v.schema])))

// ---- effects ----

export const QUEST_DEEDS = ['start', 'complete', 'fail', 'abandon', 'reveal', 'reopen'] as const
export type Effect =
  | { set: string; of?: string | undefined; toward?: string | undefined; to: Json }
  | { change: string; of?: string | undefined; toward?: string | undefined; by: number }
  | { add: string; of?: string | undefined; toward?: string | undefined; value: string }
  | { remove: string; of?: string | undefined; toward?: string | undefined; value: string }
  | { give: string; count: number } | { take: string; count: number }
  | { fate: string; becomes: FateName }
  | { hostile: string } | { calm: string }
  | { quest: string; do: (typeof QUEST_DEEDS)[number]; outcome?: string | undefined; because?: string | undefined }
  | { objective: string; do: 'complete' }
  | { deed: string }
  | { say: string }
  | { start: string; with: Record<string, Json> }
  | { do: string; with: Record<string, Json> }

export const EFFECTS: Record<string, { doc: string; example: string; schema: z.ZodType }> = {
  set: { doc: 'Sets a state. A state of the kind "time" takes "now".', example: '{ set: state.gate-open, to: true }', schema: z.strictObject({ set: idOf('state'), of: Subject.optional(), toward: Subject.optional(), to: JsonValue }) },
  change: { doc: 'Changes a number. It stays in its range. "toward" belongs to states from one to another: { change: state.approval, of: character.friend, toward: main, by: 5 }.', example: '{ change: state.rapport, of: speaker, by: -1 }', schema: z.strictObject({ change: idOf('state'), of: Subject.optional(), toward: Subject.optional(), by: z.number() }) },
  add: { doc: 'Puts something into a set.', example: '{ add: state.knows-secret, value: character.friend }', schema: z.strictObject({ add: idOf('state'), of: Subject.optional(), toward: Subject.optional(), value: z.string() }) },
  remove: { doc: 'Takes something out of a set.', example: '{ remove: state.knows-secret, value: character.friend }', schema: z.strictObject({ remove: idOf('state'), of: Subject.optional(), toward: Subject.optional(), value: z.string() }) },
  give: { doc: 'The player gets an item.', example: '{ give: item.key }', schema: z.strictObject({ give: idOf('item'), count: z.number().int().min(1).default(1) }) },
  take: { doc: 'The player loses an item: carried first, then stored, then worn. A group takes whatever fits.', example: '{ take: item.key }', schema: z.strictObject({ take: idOf('item', 'group'), count: z.number().int().min(1).default(1) }) },
  fate: { doc: 'What becomes of a character. Whoever cannot be killed falls unconscious instead.', example: '{ fate: character.guard, becomes: departed }', schema: z.strictObject({ fate: idOf('character'), becomes: z.enum(FATES) }) },
  hostile: { doc: 'A character or a group turns against the party.', example: '{ hostile: group.guards }', schema: z.strictObject({ hostile: idOf('character', 'group') }) },
  calm: { doc: 'A character or a group makes peace.', example: '{ calm: group.guards }', schema: z.strictObject({ calm: idOf('character', 'group') }) },
  quest: { doc: 'Starts or ends a quest, or lets the player hear of it ("reveal").', example: '{ quest: quest.lost-key, do: start }', schema: z.strictObject({ quest: idOf('quest'), do: z.enum(QUEST_DEEDS), outcome: Inner.optional(), because: z.string().optional() }) },
  objective: { doc: 'Marks an objective as done.', example: '{ objective: find-key~n2c8xt, do: complete }', schema: z.strictObject({ objective: Inner, do: z.literal('complete') }) },
  deed: { doc: 'A deed of the game, from "deeds" in the settings. Everybody who is there and minds it is moved. Options say it shorter with "deeds".', example: '{ deed: mercy }', schema: z.strictObject({ deed: z.string() }) },
  say: { doc: 'Somebody says something in passing, over their head and without a conversation: a bark.', example: '{ say: bark.at-the-pond }', schema: z.strictObject({ say: idOf('bark') }) },
  start: { doc: 'A dialogue, or an action of the game such as a fight. It waits until the commit is over.', example: '{ start: fight, with: { against: group.guards } }', schema: z.strictObject({ start: z.string(), with: Params.default({}) }) },
  do: { doc: 'An effect that the game adds.', example: '{ do: advance-clock, with: { hours: 8 } }', schema: z.strictObject({ do: z.string(), with: Params.default({}) }) },
}
export const EffectSchema: z.ZodType<Effect> = byHead<Effect>('an effect', () => Object.fromEntries(Object.entries(EFFECTS).map(([k, v]) => [k, v.schema])))
const Effects = z.array(EffectSchema).default([])

// ---- definitions ----

const Common = {
  /** What it is, in plain words. Log, validator and search use it. */
  summary: z.string().min(1),
  /** Earlier IDs of the same thing, so that old saves still fit. */
  was: z.array(z.string()).default([]),
  /** The content is only planned. What is missing in it is a note, not an error. */
  'not-built-yet': z.boolean().default(false),
}
export const OWNERS = ['world', 'party', 'faction', 'character', 'player', 'pair'] as const
export const STATE_KINDS = ['flag', 'number', 'stage', 'set', 'time'] as const
const StepSchema = z.strictObject({ id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'must look like some-name'), name: z.string(), from: z.number(), until: z.number() })
export type StepDef = z.infer<typeof StepSchema>
export const SHOW_PLACES = ['after-answer', 'beside-answers', 'talk', 'sheet', 'page'] as const
export type ShowPlace = (typeof SHOW_PLACES)[number]
export const SHOW_WAYS = ['number', 'step', 'reaction', 'face'] as const
export type ShowWay = (typeof SHOW_WAYS)[number]
const ShowSchema = z.strictObject({ at: z.enum(SHOW_PLACES), as: z.enum(SHOW_WAYS).optional(), when: z.literal('learned').optional() })
const PretendSchema = z.strictObject({ of: Subject.optional(), toward: Subject.optional(), 'at-least': z.number().optional(), 'at-most': z.number().optional() })
export const StateSchema = z.strictObject({
  id: idOf('state'), ...Common,
  /** How the player's explanation calls it. */
  name: z.string().optional(),
  /** Who has it: one for the world or the party, or one per faction, character or player, or one for each pair: what somebody has towards somebody else. */
  owner: z.enum(OWNERS),
  kind: z.enum(STATE_KINDS).default('flag'),
  /** Numbers stay inside. */
  range: z.tuple([z.number(), z.number()]).optional(),
  /** The stages of a stage, or everything a set may hold. */
  values: z.array(z.string()).optional(),
  /** What it is in the beginning. Without it: false, 0, the first stage, an empty set. */
  start: JsonValue.optional(),
  /** For pairs that begin somewhere else. */
  starts: z.array(z.strictObject({ of: Subject, toward: Subject, is: JsonValue })).default([]),
  /** Steps on a number: reached at `from`, kept until the value is back beyond `until`. `from` above `until` leads up, below it down. Conditions ask for them with `step`, and the event `step` tells when one is reached or left. */
  steps: z.array(StepSchema).default([]),
  /** What players read while the value is on none of its steps. */
  between: z.string().optional(),
  /** Where players see the number, and how. Without it they never do. `after-answer`: a message once it has moved. `beside-answers`: a face before the choice, with `when: learned` only for deeds the player has seen that person mind. `talk`: under the portrait. `sheet`: the page of a hero. `page`: the page about people. */
  show: z.array(ShowSchema).default([]),
  /** What players are made to believe in its place. The truth goes on counting. */
  pretends: z.array(PretendSchema).default([]),
  /** Which way is the good one, for colors and arrows. */
  better: z.enum(['higher', 'lower', 'neither']).default('higher'),
  /** What players read with `as: reaction` once it has gone up, after the name of whose it is, such as "likes that". */
  rises: z.string().optional(),
  /** And once it has gone down. */
  falls: z.string().optional(),
  /** Makes it a derived state: always worked out, never stored. */
  when: ConditionSchema.optional(),
  /** Players don't see that it matters. They read the hint instead. */
  secret: z.boolean().default(false),
  /** What players read in its place. */
  hint: z.string().default('Something is missing.'),
})
export type StateDef = z.infer<typeof StateSchema>

/** Told by the narrator. Once written, a line serves for all rolls. */
const StepsInSchema = z.array(z.strictObject({ id: Inner, text: z.string(), /** Skills or kinds of skills, such as "talking" or "knowledge". Without it: wherever none is made for the skill. */ for: z.array(z.string()).min(1).optional() })).default([])
export type StepsIn = z.infer<typeof StepsInSchema>
export const CharacterSchema = z.strictObject({
  id: idOf('character'), ...Common, name: z.string(),
  groups: z.array(idOf('group')).default([]),
  /** Without it, the setting npcs-killable decides. */
  killable: z.boolean().optional(),
  /** State → deed → by how much it moves them, such as { state.approval: { mercy: 6, theft: -8 } }. The state is a number of characters, or one from them to somebody else. */
  minds: z.record(idOf('state'), z.record(z.string(), z.number())).default({}),
  /** What begins when somebody talks to them. */
  dialogue: idOf('dialogue').optional(),
  /** What the narrator tells when they roll in a conversation in place of whoever talks, such as "Ann steps in to help.". It goes before the setting steps-in, which serves for everybody. */
  'steps-in': StepsInSchema,
})
export type CharacterDef = z.infer<typeof CharacterSchema>
/** What a group thinks of the party or of another group. The game decides what that means in a fight. */
export const StanceSchema = z.enum(['ally', 'neutral', 'foe', 'extreme'])
export const GroupSchema = z.strictObject({ id: idOf('group'), ...Common, name: z.string(), /** Its members take offence for each other. Without it, the setting aggro decides. */ aggro: z.boolean().optional(), /** What they think of the party, if nothing has happened yet. */ as: StanceSchema.optional(), /** And of other groups. */ toward: z.record(idOf('group'), StanceSchema).optional() })
export type GroupDef = z.infer<typeof GroupSchema>
export const ItemSchema = z.strictObject({
  id: idOf('item'), ...Common, name: z.string(), groups: z.array(idOf('group')).default([]),
  /** Must not get lost: only an effect takes it away. */
  story: z.boolean().default(false),
  /** For the game, in the coin its prices are in. Without it nobody buys or sells it, unless a merchant names a price. */
  price: z.number().min(0).optional(),
  /** For the game. */
  weight: z.number().min(0).optional(),
  /** For the game. It belongs to something in the world, such as a key. "one": to one thing, which uses it up. "many": it stays, for the next lock. No merchant buys either of them. */
  fits: z.enum(['one', 'many']).optional(),
  /** For the game. It is only there to be sold: in the bag it is for sale by itself, and merchants pay all it is worth. It needs a price. */
  goods: z.boolean().default(false),
  /** A quest item. The game shows it with a mark, in a category of its own, and it must not get lost, as with "story". "may-go": it is marked, but the player may sell it or leave it lying. Without it, what is "story: true" is a quest item, and so is what the rules call one. False: it is none, whatever they say. */
  quest: z.union([z.boolean(), z.literal('may-go')]).optional(),
  /** For the game. Something to read, such as a letter: the summary is what stands on it, unless the rules have the item too. The party finds it in the library and not in the bag. */
  note: z.boolean().default(false),
  /** Ways to get it in the world, other than by an effect. The simulation uses them. */
  sources: z.array(z.strictObject({ where: z.string(), when: ConditionSchema.optional(), again: z.boolean().default(false) })).default([]),
})
export type ItemDef = z.infer<typeof ItemSchema>
/** Whether only an effect may take it away. */
export const mustStay = (item: Pick<ItemDef, 'story' | 'quest'> | undefined): boolean => item !== undefined && (item.story || item.quest === true)
/** Whether players see it as a quest item. */
export const isQuestItem = (item: Pick<ItemDef, 'story' | 'quest'> | undefined): boolean => item !== undefined && Boolean(item.quest ?? item.story)
export const PlaceSchema = z.strictObject({ id: idOf('place'), ...Common, name: z.string(), /** When it can be entered at all; for the simulation. */ when: ConditionSchema.optional() })
export type PlaceDef = z.infer<typeof PlaceSchema>

const HookUse = z.strictObject({ hook: z.string(), params: Params.default({}) })
export type HookUse = z.infer<typeof HookUse>
/** Tells what happens, in the middle of a conversation. Nobody says it. */
export const NARRATOR = 'narrator'
const Voice = z.string().regex(/^(narrator|character\.[a-z0-9][a-z0-9-]*)$/, 'must look like character.some-name, or be narrator')
/** The first of these that is given says it; undefined if it is told, not said. */
export const saidBy = (...voices: (string | undefined)[]): string | undefined => {
  const voice = voices.find((v) => v !== undefined)
  return voice === NARRATOR ? undefined : voice
}
/** Whoever does something on their own account, while the hero talks. */
const Doer = z.string().regex(/^(speaker|character\.[a-z0-9][a-z0-9-]*)$/, 'must look like character.some-name, or be speaker')
/** A movement of the game: only for the eyes, never for the state. By its name alone whoever says the line does it; otherwise it says who does what. */
const GestureSchema = z.union([z.string().min(1), z.record(Doer, z.string().min(1))])
/** Everybody who is there: a mood that lies over all of them. */
export const EVERYONE = 'everyone'
/** The mood that takes a mood back: the face they have by themselves. */
export const OWN = 'own'
/** A face of the game: only for the eyes, never for the state. By its name alone whoever says the line makes it; otherwise it says who makes which. It stays until another one, or the end of the conversation. */
const MoodSchema = z.union([z.string().min(1), z.record(z.string().regex(/^(everyone|speaker|character\.[a-z0-9][a-z0-9-]*)$/, 'must look like character.some-name, or be speaker or everyone'), z.string().min(1))])
const LineSchema = z.strictObject({ id: Inner, voice: Voice.optional(), text: z.string(), /** After a roll that anybody may make: this line is right whoever has rolled, so the check does not warn about it. */ 'whoever-rolled': z.boolean().optional(), /** What somebody does while it is said, such as a curtsy. */ gesture: GestureSchema.optional(), /** The face they make, on portraits. */ mood: MoodSchema.optional(), when: ConditionSchema.optional() })
export type Line = z.infer<typeof LineSchema>
/** Who does what, or makes which face. `voice`: who says it. Nothing, if nobody says it and nobody else is named. */
export const doersOf = (gesture: Line['gesture'], voice: string | null | undefined): Record<string, string> =>
  typeof gesture !== 'string' ? gesture ?? {} : voice ? { [voice]: gesture } : {}
export const CheckSchema = z.strictObject({
  /** A word of the game. Of a list, whoever rolls takes the one they are best at. */
  skill: z.union([z.string(), z.array(z.string()).min(2)]), dc: z.number(), tags: z.array(z.string()).default([]),
  /** The node it goes on with. */
  success: z.string(),
  /** The node it goes on with. A failure has to lead somewhere too. */
  failure: z.string(),
  /** The node it goes on with after a natural 20, which then always succeeds. Without it, a 20 is only a high roll. */
  'critical-success': z.string().optional(),
  /** The node it goes on with after a natural 1, which then always fails. Without it, a 1 is only a low roll. */
  'critical-failure': z.string().optional(),
  /** Who rolls. Without it, the setting who-rolls decides. */
  who: z.enum(['main', 'speaker', 'best', 'player', 'by-skill']).optional(),
  /** What a success is worth to the game, such as in experience. 1 is the usual, 0 nothing. */
  worth: z.number().min(0).default(1),
  /** Whether spells, things and companions can help with it, if the game has that at all. */
  help: z.enum(['all', 'none']).default('all'),
  /** What the player reads if nothing can help. */
  'why-no-help': z.string().optional(),
  /** Tags of helps that somebody on the other side notices, such as "magic". They are marked, and never chosen by themselves. The log then says `noticed: true`. */
  notices: z.array(z.string()).default([]),
  /** Whether a failure can be rolled again, if the game has that at all. */
  again: z.boolean().default(true),
})
export type CheckDef = z.infer<typeof CheckSchema>
export const UNAVAILABLE = ['hide', 'grey', 'explain'] as const
export const OptionSchema = z.strictObject({
  id: Inner, text: z.string(),
  /** Needed for options with effects or a check. */
  summary: z.string().optional(),
  when: ConditionSchema.optional(),
  /** What happens to it while its condition is not met: hidden, shown grey, or grey with the reason. Without it, the setting unavailable-options decides. */
  unavailable: z.enum(UNAVAILABLE).optional(),
  /** A word shown with the option, such as "Lawful". */
  label: z.string().optional(),
  /** Whether the hero says it aloud, so that it can be recorded. Without it: yes in a conversation with a person, no at a thing, where options are deeds. */
  aloud: z.boolean().optional(),
  /** Can be picked once per conversation, or once in the whole game. Without it: options with a check once ever, others as often as one likes. */
  once: z.enum(['talk', 'ever', 'no']).optional(),
  check: CheckSchema.optional(),
  effects: Effects, hooks: z.array(HookUse).default([]),
  /** What kind of deed it is, in the words of the game: "deeds" in the settings. Everybody who is there and minds it is moved. */
  deeds: z.array(z.string()).optional(),
  /** The node that comes next, by its name, or end. */
  to: z.string().optional(),
  /** Outcome of the staged action → where the dialogue goes on. */
  then: z.record(z.string(), z.string()).optional(),
  /** Ends the dialogue. The engine protects it. */
  leave: z.boolean().default(false),
  /** No contribution can change it. */
  protected: z.boolean().default(false),
})
export type OptionDef = z.infer<typeof OptionSchema>
export const COMING_BACK = ['again', 'quiet'] as const
export const NodeSchema = z.strictObject({
  id: Inner, /** Contributions find it by them. */ tags: z.array(z.string()).default([]),
  /** What is said. Use lines if it depends, or if several people talk. */
  text: z.string().optional(), lines: z.array(LineSchema).default([]), /** Who says it, if it is not the voice of the dialogue. `narrator` if nobody says it: it is told. */ voice: Voice.optional(),
  /** What somebody does while `text` is said. */
  gesture: GestureSchema.optional(),
  /** The face somebody makes from here on, on portraits. */
  mood: MoodSchema.optional(),
  /** What happens when the node is entered. */
  effects: Effects, options: z.array(OptionSchema).default([]), hooks: z.array(HookUse).default([]),
  to: z.string().optional(),
  /** Overrules the setting `coming-back` here: `again` for what has to be heard every time, such as a countdown. */
  'coming-back': z.enum(COMING_BACK).optional(),
  /** Everything before this node is committed when it is entered. */
  commit: z.boolean().default(false),
})
export type NodeDef = z.infer<typeof NodeSchema>
export const DialogueSchema = z.strictObject({
  id: idOf('dialogue'), ...Common,
  /** Who talks to the player. Lines can have other voices, or `voice: narrator`. */
  voice: idOf('character').optional(),
  /** Contributions find it by them. */
  tags: z.array(z.string()).default([]),
  /** It is about a lamp, a lever or a notice board, not with a person. The player can turn to it at any time. */
  thing: z.boolean().default(false),
  /** Who hears what is done here, characters or groups. Without it, everybody on the spot. */
  hears: z.array(idOf('character', 'group')).optional(),
  /**
   * Somebody comes up with it by themselves, once. From the moment `when` is met the voice of the dialogue wants to talk, and that is not forgotten
   * if `when` is not met any more. It waits until the player has listened, or until `until` is met: then the story has overtaken it. When the party
   * rests, one such dialogue begins by itself, `at` the evening before the sleep or the morning after it. Of several, the one with the highest
   * `urgent` comes first, then whoever has waited longest. The others show a sign, and begin when the player talks to them. `with`: who has to be
   * there as well. `only-at-rest`: nobody hears of it on the road, only on the page Camp and at a rest.
   */
  'wants-to-talk': z.strictObject({
    when: ConditionSchema, until: ConditionSchema.optional(), at: z.enum(['evening', 'morning']).default('evening'),
    urgent: z.number().default(0), with: z.array(idOf('character')).default([]), 'only-at-rest': z.boolean().default(false),
  }).optional(),
  /**
   * There is something to say: whoever says it has a speech bubble over their head, so that the player finds them. It is there while `when` is met,
   * until `until` is met. Both only read the story, such as how a quest stands, and nothing is written down. So the bubble is back if the story goes
   * back, and a talk that has settled nothing leaves it there. Without `when` it is there from the beginning. `over`: over whose heads, if it is not
   * only the voice of the dialogue. Nothing begins by itself: for that there is `wants-to-talk`.
   */
  'speech-bubble': z.strictObject({ when: ConditionSchema.optional(), until: ConditionSchema.optional(), over: z.array(idOf('character')).min(1).optional() })
    .refine((b) => b.when !== undefined || b.until !== undefined, 'needs "when" or "until", otherwise it never goes away').optional(),
  /** The nodes it can begin with. The first whose condition is met. */
  start: z.array(z.strictObject({ to: z.string(), when: ConditionSchema.optional() })).min(1),
  /** What else happens when somebody walks away early. */
  early: z.strictObject({ effects: Effects }).default({ effects: [] }),
  nodes: z.array(NodeSchema).min(1),
  /** Options that no longer exist. Old saves and conditions may still name them. */
  retired: z.array(Inner).default([]),
})
export type DialogueDef = z.infer<typeof DialogueSchema>

const Branch = z.strictObject({ stage: z.string().optional(), outcome: z.string().optional(), when: ConditionSchema.optional() }).refine((b) => (b.stage === undefined) !== (b.outcome === undefined), 'needs either a stage or an outcome')
const Goal = z.union([z.string().min(1).transform((at): { at: string; when?: z.output<typeof ConditionSchema> | undefined } => ({ at })), z.strictObject({ at: z.string().min(1), when: ConditionSchema.optional() })])
export const ObjectiveSchema = z.strictObject({
  id: Inner, text: z.string(), done: ConditionSchema,
  /** The stage is done without it. */
  optional: z.boolean().default(false),
  /** Shown in the journal only once it is done. */
  hidden: z.boolean().default(false),
  /** Checked anew at every commit, until its stage is closed. */
  'must-hold': z.boolean().default(false),
  /**
   * Where the player finds it: on the map, and by the arrow for the quest they follow. IDs of characters, places or dialogues of the story, or the key of
   * something in a scene, "scene/key" if it is in another one. Several, if any of them will do. With `when`
   * it counts only while that is met, for a way that is still shut. Without it nobody is shown the way.
   */
  where: z.union([Goal.transform((it) => [it]), z.array(Goal).min(1)]).optional(),
})
export type ObjectiveDef = z.infer<typeof ObjectiveSchema>
export const StageSchema = z.strictObject({
  id: Inner, /** What the journal says at this point. */ journal: z.string().default(''), objectives: z.array(ObjectiveSchema).min(1),
  /** Where the quest goes when the stage is done. The first that fits; without it the next stage. */
  then: z.union([Branch.transform((b) => [b]), z.array(Branch)]).optional(),
})
export type StageDef = z.infer<typeof StageSchema>
const Warning = z.union([z.string(), z.literal(false)])
export const LockOutSchema = z.strictObject({ id: Inner, when: ConditionSchema, /** What the journal says. */ because: z.string(), /** Is the player told beforehand? */ warned: z.boolean().default(false),
  /** What the game says when the party is about to do something that would make this happen, such as leaving a place. Without it, it names the quest. false: it says nothing, and the player finds out. */
  warning: Warning.optional(),
  /** What else happens then, such as somebody travelling on. */
  effects: Effects,
})
export type LockOutDef = z.infer<typeof LockOutSchema>
export const QuestSchema = z.strictObject({
  id: idOf('quest'), ...Common, name: z.string(),
  /**
   * Other names, for a quest that turns out to be about something else. The first whose condition is met counts, otherwise `name`. When it changes, the
   * player is told, and the journal says what it was called before.
   */
  names: z.array(z.strictObject({ name: z.string(), when: ConditionSchema })).default([]),
  /**
   * The quest this one is a part of. The journal shows it there, and whoever follows the main quest is led to the open goals of its parts.
   * A part begins by itself only while the main quest is running, and is over with it. The main quest does not wait for its parts, unless an objective asks for them.
   */
  'part-of': idOf('quest').optional(),
  /** Must stay possible, whoever dies. The validator insists. */
  main: z.boolean().default(false),
  /** surprise: shows itself when it is completed. secret: only when an effect reveals it. */
  visibility: z.enum(['normal', 'surprise', 'secret']).default('normal'),
  /**
   * For a quest at the end of a long story. Its proof begins where these playthroughs end, and not at the beginning of the game: one for each state of the world
   * that makes a difference to it. How the player gets there is proven by the quests before it. Changes nothing in the game.
   */
  'proof-begins-after': z.array(idOf('playthrough')).default([]),
  /** The quest begins by itself. Otherwise an effect starts it. */
  start: ConditionSchema.optional(),
  /** Characters it cannot do without. Dead, departed or hostile ends the quest, unless there is another way. */
  needs: z.array(z.strictObject({ character: idOf('character'), because: z.string().optional(), otherwise: z.string().optional(), 'even-if': z.array(z.enum(['hostile'])).default([]) })).default([]),
  stages: z.array(StageSchema).min(1),
  /** The ways it can end. */
  outcomes: z.array(z.strictObject({ id: Inner, text: z.string().default(''), status: z.enum(['completed', 'failed']).default('completed'), effects: Effects, /** For a failure, as at a lock-out: what the game says before a step that leads to it. false: nothing. */ warning: Warning.optional(), /** What it is worth to the game, such as in experience. 1 is the usual, 0 nothing. */ worth: z.number().min(0).default(1) })).min(1),
  'lock-outs': z.array(LockOutSchema).default([]),
  /** An effect may open it again after its end. */
  reopens: z.boolean().default(false),
  /** Whether the journal lists it if it was missed. Without it, the setting missed-quests decides. */
  missed: z.enum(['known', 'all', 'none']).optional(),
})
export type QuestDef = z.infer<typeof QuestSchema>
export const ReactionSchema = z.strictObject({ id: idOf('reaction'), ...Common, when: ConditionSchema, effects: Effects, /** Code that decides what happens, after the effects. */ hooks: z.array(HookUse).default([]), /** Only the first time in the whole game. */ once: z.boolean().default(false), /** Every time something the condition asks for with `happened` happens, as long as the rest of it is met. Not only when it becomes true. */ again: z.boolean().default(false) })
export type ReactionDef = z.infer<typeof ReactionSchema>

const BarkVoice = z.string().regex(/^(speaker|main|character\.[a-z0-9][a-z0-9-]*)$/, 'must look like character.some-name, or be speaker or main')
export const BARK_PICKS = ['first', 'in-turn', 'all'] as const
export const BarkSchema = z.strictObject({
  id: idOf('bark'), ...Common,
  /** Who says it. `speaker` is whoever of the party goes first, or talks right now. `main` is always the hero of the player. */
  voice: BarkVoice.default('speaker'),
  /** Of the lines whose condition is met and whose speaker is there: the first one, another one each time, or all of them as a short exchange. */
  pick: z.enum(BARK_PICKS).default('first'),
  lines: z.array(z.strictObject({ id: Inner, /** Who says this one, if it is somebody else. */ voice: BarkVoice.optional(), text: z.string(), /** After a roll that anybody may make: this line is right whoever has rolled, so the check does not warn about it. */ 'whoever-rolled': z.boolean().optional(), /** Seconds of silence before it, when it follows another line: for whoever lets the end of a sentence wait. */ pause: z.number().min(0).max(10).optional(), /** What somebody does while it is said, such as a curtsy. */ gesture: GestureSchema.optional(), when: ConditionSchema.optional() })).min(1),
})
export type BarkDef = z.infer<typeof BarkSchema>

/** A question before something happens. */
export const AskSchema = z.strictObject({ text: z.string(), /** The answer that goes on with it. */ yes: z.string().default('Go on'), /** The answer that calls it off. */ no: z.string().default('Turn back') })
export type Ask = z.infer<typeof AskSchema>
export const ContributionSchema = z.strictObject({
  id: idOf('contribution'), ...Common,
  when: ConditionSchema.optional(),
  /** Where the options go: one node, or every node (or dialogue) with a tag. */
  to: z.union([z.strictObject({ node: Inner }), z.strictObject({ tag: z.string() })]).optional(),
  /** The highest has the last word. */
  priority: z.number().default(0),
  /** What is said there as well, after the lines of the node. */
  lines: z.array(LineSchema).default([]),
  /** New options. They come before the way out. */
  add: z.array(OptionSchema).default([]),
  remove: z.array(Inner).default([]),
  lock: z.array(z.strictObject({ option: Inner, because: z.string() })).default([]),
  reword: z.array(z.strictObject({ option: Inner, text: z.string() })).default([]),
  replace: z.array(z.strictObject({ option: Inner, by: OptionSchema })).default([]),
  /** New nodes, for its own options to lead to. */
  nodes: z.array(NodeSchema).default([]),
  hooks: z.array(HookUse).default([]),
  /** Decides whether an interaction may happen: one of allow, forbid (with the reason), redirect (to another dialogue) and hook. */
  preflight: z.strictObject({
    on: z.string(),
    /** Whom or what it is about. Without it, everything. */
    with: z.string().optional(),
    allow: z.literal(true).optional(), forbid: z.string().optional(), redirect: idOf('dialogue').optional(), hook: HookUse.optional(),
    /** Asks the player first. "no" calls it off. */
    ask: AskSchema.optional(),
    /** Also applies when the engine itself would refuse. */
    'even-if': z.array(z.enum(['dead', 'unconscious', 'departed', 'hostile', 'away'])).default([]),
  }).optional(),
})
export type ContributionDef = z.infer<typeof ContributionSchema>

// ---- trade ----

const Terms = {
  /** The price is so many times the worth. */
  asks: z.number().min(0).optional(),
  /** What the merchant pays, as a share of what the same merchant would ask. */
  ratio: z.number().min(0).optional(),
}
export const StockSchema = z.strictObject({
  id: Inner, item: idOf('item'),
  /** How many there are. Without it there is no end. */
  count: z.number().int().min(1).optional(),
  /** In place of what it is worth. */
  price: z.number().min(0).optional(),
  ...Terms,
  /** Only on the shelf while this is met. */
  when: ConditionSchema.optional(),
  /** For the game: what is special about this one, such as { enhancement: 1 }. */
  as: Params.optional(),
})
export type StockDef = z.infer<typeof StockSchema>
export const ArticleSchema = z.strictObject({
  /** An item, or a group of them. */
  of: idOf('item', 'group'),
  /** In place of what it is worth. */
  price: z.number().min(0).optional(),
  ...Terms,
  /** The merchant does not buy it, and says why. */
  refuses: z.string().optional(),
  /** Only while this is met. */
  when: ConditionSchema.optional(),
})
export type ArticleDef = z.infer<typeof ArticleSchema>
export const MerchantSchema = z.strictObject({
  id: idOf('merchant'), ...Common,
  /** What the shop is called. Without it, the name of the character. */
  name: z.string().optional(),
  /** Who sells. Whoever is dead, gone or hostile does not. Without it nobody has to be there. */
  character: idOf('character').optional(),
  ...Terms,
  /** What the merchant pays for things that are only there to be sold, as a share of what they are worth. */
  goods: z.number().min(0).optional(),
  /** What is on the shelf. */
  stock: z.array(StockSchema).default([]),
  /** Other terms for single items and groups, also for what the merchant only buys. The last one that fits has the last word, but an entry in the stock knows better. */
  articles: z.array(ArticleSchema).default([]),
  /** The shelves are full again after so much time. */
  restock: DurationSchema.optional(),
  /** Code that has its say each time before the shop opens. */
  hooks: z.array(HookUse).default([]),
})
export type MerchantDef = z.infer<typeof MerchantSchema>

// ---- tests as content ----

export const PlayStepSchema = z.union([
  z.strictObject({ talk: z.union([idOf('character'), idOf('dialogue')]), by: z.string().optional(), choose: z.array(z.string()).default([]), rolls: z.array(z.number().int()).default([]), /** Before each of these rolls everything is done that helps. */ helped: z.boolean().optional() }),
  z.strictObject({ get: idOf('item'), count: z.number().int().default(1), into: z.enum(['carried', 'stored', 'equipped']).default('carried') }),
  z.strictObject({ lose: idOf('item'), count: z.number().int().default(1) }),
  z.strictObject({ kill: idOf('character'), seen: z.boolean().default(true) }),
  z.strictObject({ attack: idOf('character'), seen: z.boolean().default(true) }),
  z.strictObject({ enter: idOf('place') }),
  z.strictObject({ wait: DurationSchema }),
  /** The action that waits, such as a fight, ends like this. "choose" goes on with the conversation it interrupted. */
  z.strictObject({ finish: z.string(), outcome: z.string(), dead: z.array(idOf('character')).default([]), choose: z.array(z.string()).default([]), rolls: z.array(z.number().int()).default([]), /** Before each of these rolls everything is done that helps. */ helped: z.boolean().optional() }),
  z.strictObject({ report: z.string(), with: Params.default({}) }),
  z.strictObject({ reload: z.literal(true) }),
  z.strictObject({ expect: z.array(ConditionSchema).min(1) }),
  z.strictObject({ given: idOf('state'), of: z.string().optional(), toward: z.string().optional(), is: JsonValue }),
  /** An effect of the game, as if the story had done it: it puts the world where it is needed. */
  z.strictObject({ do: z.string(), with: Params.default({}) }),
])
export type PlayStep = z.infer<typeof PlayStepSchema>
export const PlaythroughSchema = z.strictObject({
  id: idOf('playthrough'), ...Common, /** One of the casts of the settings. Without it, the first. */ cast: z.string().optional(), seed: z.number().int().default(1),
  do: z.array(PlayStepSchema).default([]), expect: z.array(ConditionSchema).default([]),
})
export type PlaythroughDef = z.infer<typeof PlaythroughSchema>

const NightRules = {
  risk: z.number().min(0).max(1).optional(), supplies: z.union([z.boolean(), z.number().int().min(1)]).optional(),
  boon: z.union([z.literal('none'), z.strictObject({ feature: z.string(), hours: z.number().positive().default(24) })]).optional(),
  experience: z.enum(['once-a-level', 'always', 'never']).optional(),
}
/** What the player sees of it that a fight begins, goes on and ends. An empty text shows nothing. */
export const CombatSchema = z.strictObject({
  begin: z.string(),
  /** Instead of `begin`, when a fight begins with enemies who have noticed nothing. */
  surprise: z.string(),
  won: z.string(), fled: z.string(), parted: z.string(),
  /** The beginning says why there is a fight, who began it and who is surprised, and time stands still for it as long as the player likes. Off: only the words above. */
  reason: z.boolean(),
  /** Words say that an enemy has been slain, and that one of the party is dying or dead. */
  fallen: z.boolean(),
  /** Critical hits land in slow motion, with the camera around them, as the player has chosen. */
  criticals: z.boolean(),
  /** After a won fight its best moments are shown again, and then who has done what. "bosses": by itself if a boss has fallen. After the others a small sign leads there, and goes away by itself. "always": by itself after each. "asked": only the sign. "off": never. */
  replay: z.enum(['off', 'bosses', 'always', 'asked']),
  /** The color around the edge of the picture during the fight, such as "#8c1414", or "none". */
  edge: z.union([z.literal('none'), z.string().regex(/^#[0-9a-f]{6}$/i, 'a color such as "#8c1414", or "none"')]),
  /** How strong it is, 0 to 1. */
  strength: z.number().min(0).max(1),
  /** What the scripts that frame a fight want to know: the name of the script, then its params. */
  scripts: z.record(z.string(), z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.tuple([z.number(), z.number()])]))).optional(),
})
export type CombatWords = z.infer<typeof CombatSchema>
/** What one sees between lying down and getting up. */
const DREAM = { seconds: 4, colors: ['#6a3fd4', '#1fa58c', '#e0884a'] }
const DreamSchema = z.union([z.literal('none'), z.strictObject({
  seconds: z.number().min(0).max(30).default(DREAM.seconds),
  colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/i, 'a color such as "#6a3fd4"')).length(3).default(DREAM.colors),
})]).default(DREAM)
export type DreamLook = z.infer<typeof DreamSchema>
const COMBAT: CombatWords = { begin: 'Combat', surprise: 'Surprise!', won: 'Victory', fled: 'You got away', parted: 'They have lost sight of you', reason: true, fallen: true, criticals: true, replay: 'off', edge: '#8c1414', strength: 0.55 }
export const SettingsSchema = z.strictObject({
  id: z.literal('settings'),
  /** Characters may say otherwise for themselves. */
  'npcs-killable': z.boolean().default(true),
  /** For the game: what becomes of those of the party who fall in a fight. "dies": as in the rulebook, below zero. "second-time": they get up after it with an injury, and falling again before the next rest is the end. "injured": they always get up again, and only the story lets them die. "unhurt": without an injury. Whoever only fell and lives gets up injured with "dies" too. */
  falling: z.enum(['unhurt', 'injured', 'second-time', 'dies']).default('dies'),
  /** For the game: what becomes of enemies at 0 hit points. "rulebook": they are disabled, then lie there bleeding, and die at minus their Constitution. "dies": they are dead at once. Whoever fights on below zero, or cannot die, still does so. */
  'enemies-falling': z.enum(['rulebook', 'dies']).default('rulebook'),
  /** For the game: what the end of a turn means for heroes who act one after another. "final": over is over. "can-go-on": as long as only heroes have acted since, the player can go back to a turn that was ended, and do with it what was left. */
  'ended-turns': z.enum(['final', 'can-go-on']).default('final'),
  /** For the game: how the party notices hidden things in passing. "every-10-feet": whoever sees the place rolls, and again with every 10 feet they get nearer; every 10 feet make it harder by 1. "once-a-level": as soon as one of them sees the place everybody close by rolls, once for each thing and again after a new level, and the distance does not count. */
  noticing: z.enum(['every-10-feet', 'once-a-level']).default('every-10-feet'),
  /** For the game: whether hidden things are noticed in passing through an open door or a window, too. Off: whoever is in a house notices only what is in there, and whoever is outside nothing in a house. What a house is follows from the roofs of the scene or its landscape. Traps are seen all the same. Walls are never looked through. */
  'noticing-through-doors': z.boolean().default(true),
  /** For the game: how often everybody may try the same lock or trap. "rulebook": a lock again and again, a trap until it goes off. "once-a-level": one try, and another one after a new level. "once": one try, for good. Whoever has not tried yet always may. */
  tries: z.enum(['rulebook', 'once-a-level', 'once']).default('rulebook'),
  /** For the game: how everybody can keep a dying friend from bleeding to death in a fight, without magic. "rulebook": a check with Heal against 15. "none": only magic helps. Or an action of the game with `aid`, such as action.field-surgery. */
  'first-aid': z.union([z.enum(['rulebook', 'none']), z.string().regex(/^action\./)]).default('rulebook'),
  /** For the game: how clever enemies are, as a factor on what is clever in them. 0.35 is dull, 1 as they are made, 2.6 nearly perfect. What they want stays the same. */
  cleverness: z.number().min(0).max(5).default(1),
  /** For the game: whether enemies use spells and abilities with the tag "nasty". */
  tricks: z.boolean().default(true),
  /** For the game: added to attacks, armor class, saves and maneuvers of all enemies, such as -2. */
  'enemy-rolls': z.number().int().min(-20).max(20).default(0),
  /** For the game: factor on the hit points of all enemies, such as 0.75. */
  'enemy-hit-points': z.number().positive().max(10).default(1),
  /** For the game: whether those come too whom a scene has marked with "reinforcement". */
  reinforcements: z.boolean().default(false),
  /** For the game: factor on every damage the party takes: from enemies, traps, falls and their own fire. */
  'damage-to-party': z.number().positive().max(10).default(1),
  /** For the game: critical hits on the party: "none" is an ordinary hit, "half" is half of what they add. */
  'critical-hits': z.enum(['none', 'half', 'full']).default('full'),
  /** For the game: after a streak of bad rolls the next ones are kinder, for everybody. */
  'karmic-dice': z.boolean().default(false),
  /** For the game: whether people go around ground that would hurt them, and stop in front of it if there is no way around, until the player sends them through. */
  careful: z.boolean().default(true),
  /** For the game: sleep, paralysis, webs and whatever else holds somebody of the party ends with the fight, or runs on until its time is over. What takes away their will, such as fear or charm, always ends with it. */
  held: z.enum(['end', 'run-on']).default('run-on'),
  /** Options whose condition is not met: hidden, grey, or grey with the reason. */
  'unavailable-options': z.enum(UNAVAILABLE).default('explain'),
  /** Shows the label of an option. */
  'show-reasons': z.boolean().default(true),
  /** For the game: who of the party does the talking. "leader": whoever goes first. "main": always the main character, whoever goes first, and the others help. If they have been left in another scene, nobody begins a conversation there; what the story begins by itself is answered by whoever is there. */
  'who-talks': z.enum(['leader', 'main']).default('leader'),
  /** In checks: the main character, whoever talks, the best of the party, or whom the player picks. "by-skill": whoever talks rolls for skills with the tag "talking", and the best of the party who is there for all others. */
  'who-rolls': z.enum(['main', 'speaker', 'best', 'player', 'by-skill']).default('best'),
  /** For the game: what the narrator tells when somebody else rolls in place of whoever talks, such as "Your companion steps in to help.". It serves for everybody who has no line of their own, see `steps-in` of a character. */
  'steps-in': StepsInSchema,
  'show-difficulty': z.boolean().default(true),
  'show-chance': z.boolean().default(true),
  /** For the game: whether the bag, a chest and a shop show what suits a hero and what does not: signs on the things, a sentence on the card, and at each face how much there is for them. The filters "Wearable" and "Usables" are there either way. */
  'show-fit': z.boolean().default(true),
  /** fixed: the same check gives the same result after loading. */
  dice: z.enum(['fixed', 'fresh']).default('fixed'),
  /** For the game: before a roll the player sees what could help with it, such as a spell of a companion, and switches it on. What costs nothing helps by itself. */
  'help-with-rolls': z.boolean().default(false),
  /** For the game: points that buy another roll after a failure in a conversation, and the second roll counts. "name": what they are called. "most": how many one can have. "begin": how many everybody has at level 1. "each-level": how many come with every level after it. "shared": the party has them together, by the level of the main character. The effect "reroll-point" gives more. */
  rerolls: z.union([z.literal('none'), z.strictObject({ name: z.string().default('Hero points'), most: z.number().int().min(1).default(3), begin: z.number().int().min(0).default(1), 'each-level': z.number().int().min(0).default(1), shared: z.boolean().default(false) })]).default('none'),
  /** Witnesses of an attack take offence for members of their groups. */
  aggro: z.boolean().default(true),
  /** After that they wake up by themselves. */
  'unconscious-for': DurationSchema.default({ hours: 8 }),
  /** Which missed quests the journal lists. */
  'missed-quests': z.enum(['known', 'all', 'none']).default('known'),
  /** What merchants ask and pay, if they say nothing else: "asks" is a factor on the worth, "ratio" the share of their own price that they pay, and "goods" the same for what is only there to be sold (`goods: true` on the item). */
  trade: z.strictObject({ asks: z.number().min(0).default(1), ratio: z.number().min(0).default(0.5), goods: z.number().min(0).default(1) }).default({ asks: 1, ratio: 0.5, goods: 1 }),
  /** For the game: how likely something in a chest breaks if the chest is smashed open, 0 to 1. A chest, and a single thing in it, can say otherwise. */
  breakage: z.number().min(0).max(1).default(0.35),
  /** For the game: whether the party can carry only so much. */
  'bag-limit': z.boolean().default(true),
  /** For the game: what a night gives back. "all" is everything, "rulebook" 1 hit point per level. */
  night: z.enum(['all', 'rulebook']).default('all'),
  /** For the game: what one sees between lying down and getting up. The picture goes dark, a pattern goes by for so many "seconds" in three "colors", and the picture comes back. Whoever plays can skip it. 0 seconds: only the dark. "none": the morning is there at once. */
  dream: DreamSchema,
  /** For the game: what everybody who comes along eats in a night, such as item.trail-ration, one each from the bag. Whoever gets none sleeps, but gets nothing back. Those at home and animals find something by themselves, and a night that the story orders costs nothing. "none": nobody has to eat. */
  rations: z.union([z.literal('none'), idOf('item')]).default('none'),
  /** For the game: what its nights are like, if a scene, a part of it or a camp says nothing else. "risk": how likely the party is attacked, 0 to 1. Only the scene says who comes: with "raiders", or with a danger and tags. "supplies": there is something to eat, always or for so many nights. "boon": a feature everybody gets from a whole night, for so many hours. "experience": what heroes learn from beating those who come: "once-a-level" (without a word) counts for each hero once at each level in each territory, "always" like any other fight, "never" not at all. "camps": the same, only for resting places. Nobody comes there unless it is said here or further up. */
  nights: z.strictObject({ ...NightRules, camps: z.strictObject(NightRules).optional() }).default({}),
  /** For the game: where the party can rest, and where the player chooses who comes along. A scene can say otherwise. */
  rest: z.enum(['anywhere', 'camps', 'nowhere']).default('anywhere'),
  swap: z.enum(['anywhere', 'camps', 'nowhere']).default('camps'),
  /** For the game: how many of those who want to talk ("wants-to-talk" of a dialogue) begin by themselves during one rest. The others show a sign. 0: all of them wait until the player talks to them. */
  'scenes-at-rest': z.number().int().min(0).default(1),
  /** For the game: whether it warns before the party leaves a place, sleeps or parts with somebody, if a quest would fail by that. */
  'warn-of-failing': z.boolean().default(true),
  /** For the game: the first day of a hero whom the player has made. "prepare": the story begins, and then the page of the spells opens for whoever prepares some. "ready": what suits the class is prepared already. */
  'first-day': z.enum(['prepare', 'ready']).default('prepare'),
  /** For the game: mythic paths. They cannot be chosen yet. "announced": the screen on which a hero is made has a place for them that says so. */
  mythic: z.enum(['none', 'announced']).default('none'),
  /** For the game: where the look shows that a story gives the interface with "set-interface". "everywhere": from then on, wherever they go. "at-home": only in scenes with that look as their "interface-at-home", and everywhere once a hero who comes along has a mythic tier. Until then the other places keep the look of the game. */
  'told-interface': z.enum(['everywhere', 'at-home']).default('everywhere'),
  /** For the game: how many come along at once, or "any" for as many as there are. Pets do not count. */
  'party-size': z.union([z.number().int().min(1), z.literal('any')]).default(6),
  /** For the game: how many sets of weapons and shields every hero can have ready and change as a whole. 1: none, only what they hold. */
  'weapon-sets': z.number().int().min(1).max(8).default(4),
  /** For the game: simple creatures of one kind roll initiative once, and act one after another. Large fights go faster that way. */
  'shared-initiative': z.boolean().default(false),
  /** For the game: how much every hero sees of what goes on in the heads of enemies. 0: nothing. 1: what they are up to, and against whom. A scene can say otherwise, and heroes can see more by themselves. */
  'mind-reading': z.number().int().min(0).max(1).default(0),
  /** For the game: how clearly the party sees places that are good for something. A scene can say otherwise. */
  'show-places': z.enum(['clear', 'faint', 'off']).default('faint'),
  /** For the game: the party casts its lasting spells on everybody with one press, by a plan of the player. "open": the player has it from the beginning; otherwise the story can open it with "set-preparations". "all-the-time": what costs nothing, such as a cantrip that helps, can be switched on for each hero, and is then cast anew by itself outside of fights, with or without "open". "takes-time": the rounds it takes go by. "after-a-night": the player may let the part for the day be done by itself in the morning. "until-night": what somebody casts on the road and lasts for minutes a level holds until the next night. "begins-with": what is in the plan before the player has changed it, by the IDs of the abilities, on whom it helps; or "suggestion", everything that helps. */
  preparations: z.strictObject({ open: z.boolean().default(false), 'all-the-time': z.boolean().default(true), 'takes-time': z.boolean().default(true), 'after-a-night': z.boolean().default(true), 'until-night': z.boolean().default(false), 'begins-with': z.union([z.literal('suggestion'), z.array(z.string())]).default([]) }).default({ open: false, 'all-the-time': true, 'takes-time': true, 'after-a-night': true, 'until-night': false, 'begins-with': [] }),
  /** For the game: how far one sees somebody who does not hide, in feet. */
  sight: z.number().min(0).default(60),
  /** For the game: outside of a fight a guard has a back, and does not see whoever is behind it. */
  backs: z.boolean().default(true),
  /** For the game: how many seconds enemies far away have to look at somebody until they are sure of them. An eye over their head fills up meanwhile, and at half of it they come to look. From 10 to 30 feet it takes half as long, and closer they know at once. 0: they always know at once, as in the rulebook. */
  'time-to-notice': z.number().min(0).max(30).default(0),
  /** For the game: time stops when enemies come in sight who have noticed nothing yet, once for each group, and the player chooses: sneak up, strike first, or walk on. Every player can switch it off. */
  'stop-for-enemies': z.boolean().default(false),
  /** For the game: from how far away one hears a fight, somebody who walks and somebody who sneaks, in feet along the ways. */
  noise: z.strictObject({ fight: z.number().min(0).default(120), steps: z.number().min(0).default(15), sneaking: z.number().min(0).default(30) }).default({ fight: 120, steps: 15, sneaking: 30 }),
  /** For the game: from how far away those who lie in wait jump out, in feet. */
  ambush: z.number().min(0).default(25),
  /** For the game: nobody rests while an enemy is this close, in feet. */
  calm: z.number().min(0).default(60),
  /** For the game: what becomes of heroes on the ground when the others flee: carried off with an injury, captured, or dead. */
  'left-behind': z.enum(['carried', 'captured', 'dead']).default('carried'),
  /** For the game: how the party gets at what lies around. "opens-after-a-fight": what everybody just beaten had with them, and what was dropped, shows in one window as soon as a fight is won. Without it a message only says what lies there. "together": looking through somebody fallen opens all others in sight this close to them too, in feet. Chests always open one by one. */
  loot: z.strictObject({ 'opens-after-a-fight': z.boolean().default(false), together: z.number().min(0).default(10) }).default({ 'opens-after-a-fight': false, together: 10 }),
  /** For the game: what pops up when a fight begins ("begin"), when it begins with enemies who have noticed nothing ("surprise") and when it ends ("won", "fled", "parted"), whether the beginning says why and time stands still for it ("reason"), whether words say who has fallen ("fallen"), whether critical hits land in slow motion ("criticals"), when a won fight is shown again with who has done what ("replay": "off", "bosses", "always" or "asked"), and the color around the edge of the picture meanwhile ("edge", or "none", and its "strength" from 0 to 1). An empty text shows nothing. A scene can say otherwise. */
  combat: z.strictObject({ begin: CombatSchema.shape.begin.default(COMBAT.begin), surprise: CombatSchema.shape.surprise.default(COMBAT.surprise), won: CombatSchema.shape.won.default(COMBAT.won), fled: CombatSchema.shape.fled.default(COMBAT.fled), parted: CombatSchema.shape.parted.default(COMBAT.parted), reason: CombatSchema.shape.reason.default(COMBAT.reason), fallen: CombatSchema.shape.fallen.default(COMBAT.fallen), criticals: CombatSchema.shape.criticals.default(COMBAT.criticals), replay: CombatSchema.shape.replay.default(COMBAT.replay), edge: CombatSchema.shape.edge.default(COMBAT.edge), strength: CombatSchema.shape.strength.default(COMBAT.strength), scripts: CombatSchema.shape.scripts }).default(COMBAT),
  /** For the game: the acts of the story in their order, with their names, such as { prologue: Prologue, war: The Long War }. The game begins in the first one, and the effect "begin-act" begins another. The library keeps what the party finds to read under the act it was found in. Without acts it is one list. */
  acts: z.record(z.string().regex(/^[a-z][a-z0-9-]*$/, 'An act needs an id of small letters, digits and hyphens that begins with a letter, such as prologue.'), z.string().min(1)).default({}),
  /** Deeds that people can mind, with their names, such as { mercy: Mercy }. Options and effects name them, characters mind them. */
  deeds: z.record(z.string(), z.string()).default({}),
  /** What is said when a conversation comes back to answers it has offered before: all of it "again", or only what was not said yet in this conversation ("quiet"). A node can say otherwise. */
  'coming-back': z.enum(COMING_BACK).default('again'),
  /** To whom people hold a deed against: always the main character, or whoever of the party has done it. */
  blame: z.enum(['main', 'doer']).default('main'),
  /** Contribution → priority. Overrules what the contribution says itself. */
  priorities: z.record(z.string(), z.number()).default({}),
  /** A module that exports "host" and "casts". Without it the reference host is used. */
  host: z.string().optional(),
  /** For the reference host: the words of the game, and the parties the simulation plays with. */
  vocabulary: Params.optional(),
  casts: z.record(z.string(), Params).optional(),
})
export type Settings = z.infer<typeof SettingsSchema>

/** What a game can say for all of its stories, under "settings" in game.yaml. What only makes sense for one story is not in it. */
const { id: _id, host: _host, vocabulary: _vocabulary, casts: _casts, priorities: _priorities, ...ofGame } = SettingsSchema.shape
const OfGameSchema = z.strictObject(ofGame)
export type GameSettings = z.input<typeof OfGameSchema>
/** Only what was said, without the defaults: a story may still say otherwise, and the engine fills in the rest. */
export const GameSettingsSchema = z.unknown().transform((said, ctx): GameSettings => {
  const read = OfGameSchema.safeParse(said)
  for (const issue of read.error?.issues ?? []) ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message })
  return said as GameSettings
})

export type Definition = StateDef | CharacterDef | GroupDef | ItemDef | PlaceDef | DialogueDef | QuestDef | ReactionDef | BarkDef | ContributionDef | MerchantDef | PlaythroughDef
export const SCHEMAS: Record<Kind, z.ZodType> = {
  state: StateSchema, character: CharacterSchema, group: GroupSchema, item: ItemSchema, place: PlaceSchema, dialogue: DialogueSchema,
  quest: QuestSchema, reaction: ReactionSchema, bark: BarkSchema, contribution: ContributionSchema, merchant: MerchantSchema, playthrough: PlaythroughSchema,
}
export const isKind = (text: string): text is Kind => (KINDS as readonly string[]).includes(text)
