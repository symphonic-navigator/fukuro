// The state of the story as plain JSON.
import { z } from 'zod'
import { FATES, QUEST_STATUS } from './schema.ts'
import type { Json } from './names.ts'

export const FORMAT_VERSION = 1

const JsonAny = z.json() as unknown as z.ZodType<Json>
export const StagedSchema = z.strictObject({ id: z.number().int(), start: z.string(), with: z.record(z.string(), JsonAny) })
export type Staged = z.infer<typeof StagedSchema>

/** Where an open dialogue goes on. */
export const OpenSchema = z.strictObject({
  dialogue: z.string(), node: z.string(), speaker: z.string(), player: z.string(),
  /** Options picked so far in this conversation. */
  picked: z.array(z.string()),
  /** Who rolled last. */
  roller: z.string().nullable(),
  /** The staged action it waits for, and where each outcome leads. */
  waiting: z.strictObject({ staged: z.number().int(), then: z.record(z.string(), z.string()) }).nullable(),
})
export type Open = z.infer<typeof OpenSchema>

/** One entry of the log. What else it holds depends on the type; see EVENTS. */
export const EventSchema = z.object({ n: z.number().int(), at: z.number(), type: z.string() }).catchall(JsonAny)
export type StoryEvent = { n: number; at: number; type: string; [field: string]: Json }

export const QuestStateSchema = z.strictObject({
  status: z.enum(QUEST_STATUS),
  /** The player has heard of it. */
  known: z.boolean(),
  stage: z.string().nullable(),
  /** Objectives that are no longer open, by the key of their ID. */
  objectives: z.record(z.string(), z.enum(['done', 'passed'])),
  outcome: z.string().nullable(),
  because: z.string().nullable(),
  /** The names the player has known it by, the one that counts last. */
  called: z.array(z.string()).default([]),
})
export type QuestState = z.infer<typeof QuestStateSchema>

export const StoryStateSchema = z.strictObject({
  formatVersion: z.literal(FORMAT_VERSION),
  contentFingerprint: z.string(),
  /** Of this playthrough. Fixed checks depend on it. */
  seed: z.number(),
  /** Owner → state → value. "world" and "party" own things too. "character.a>character.b" is what a has towards b. Only what is not at its start value. */
  values: z.record(z.string(), z.record(z.string(), JsonAny)),
  /** Owner → state → steps it stands on. Only where the value alone does not say it, because it was farther out before. */
  steps: z.record(z.string(), z.record(z.string(), z.array(z.string()))).default({}),
  /** Whoever is not listed is alive. */
  fates: z.record(z.string(), z.strictObject({ is: z.enum(FATES), at: z.number(), by: z.string().nullable(), cause: z.string().nullable() })),
  hostile: z.array(z.string()),
  quests: z.record(z.string(), QuestStateSchema),
  /** Reactions whose condition was met at the last commit. */
  held: z.array(z.string()),
  staged: z.array(StagedSchema),
  /** The staged action that is being carried out. */
  running: StagedSchema.nullable(),
  open: OpenSchema.nullable(),
  counter: z.number().int(),
  log: z.array(EventSchema),
})
export type StoryState = Omit<z.infer<typeof StoryStateSchema>, 'log'> & { log: readonly StoryEvent[] }

/** The state of the story and of the world, always from the same commit. */
export interface Game<W> { story: StoryState; world: W }

export const newStory = (fingerprint: string, seed: number): StoryState => ({
  formatVersion: FORMAT_VERSION, contentFingerprint: fingerprint, seed, values: {}, steps: {}, fates: {}, hostile: [], quests: {}, held: [], staged: [], running: null, open: null, counter: 0, log: [],
})
export const newQuest = (): QuestState => ({ status: 'unknown', known: false, stage: null, objectives: {}, outcome: null, because: null, called: [] })
