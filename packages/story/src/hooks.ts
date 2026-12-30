// Code that content can call by name. Hooks keep nothing for themselves, and say what they read and write.
import { z } from 'zod'
import type { Json } from './names.ts'
import type { Condition, Effect } from './schema.ts'

export interface HookReader<P> {
  readonly params: P
  /** The character who talks or acts. */
  readonly speaker: string
  /** The value of a state. It has to be declared in "reads", like everything below. */
  state(id: string, of?: string, toward?: string): Json
  test(condition: Condition): boolean
  /** Items of a group, or one item, that the player has right now. */
  held(id: string): string[]
  name(id: string): string
}
export interface OptionsContext<P> extends HookReader<P> {
  /** Adds an option. The key has to stay the same for the same thing, because the log remembers it. */
  offer(option: { key: string; text: string; summary?: string; effects?: Effect[]; to?: string; leave?: boolean }): void
  /** Takes an option away, by its permanent ID. Protected ones stay. */
  withdraw(option: string): void
  lock(option: string, because: string): void
}
export interface ChosenContext<P> extends HookReader<P> {
  readonly option: string
  effect(effect: Effect): void
}
export interface ReachedContext<P> extends HookReader<P> {
  /** The node of the dialogue that has just been reached. */
  readonly node: string
  /** Happens before the lines of the node are said, so their conditions see it already. */
  effect(effect: Effect): void
}
export interface ReactionContext<P> extends HookReader<P> {
  readonly reaction: string
  /** What has just happened: the latest entry of the log the condition asks for with `happened`. Null if it asks for none. */
  readonly event: Readonly<Record<string, Json>> | null
  effect(effect: Effect): void
}
export type VerdictInput = { allow: true } | { forbid: string } | { redirect: string } | { /** The player decides, and may call it off. */ ask: { text: string; yes?: string; no?: string } } | null
export interface PreflightContext<P> extends HookReader<P> {
  readonly on: string
  readonly with: string | null
  /** Where it leads, such as the scene somebody goes to. */
  readonly to: string | null
}
export interface Offer { /** Has to stay the same for the same thing: what is sold is counted by it. */ key: string; item: string; count?: number; price?: number; asks?: number; ratio?: number; as?: Record<string, Json> }
export interface StockContext<P> extends HookReader<P> {
  readonly merchant: string
  /** Puts something on the shelf. "writes" has to list the item, so that the validator knows that one can get it here. */
  offer(offer: Offer): void
  /** Takes it from the shelf: an entry by its ID, or an item. */
  withdraw(entry: string): void
  /** Other terms, for buying and for selling: an item or a group. */
  terms(of: string, terms: { price?: number; asks?: number; ratio?: number; refuses?: string }): void
}
interface Base<P extends z.ZodType> {
  name: string
  doc: string
  params: P
  /** States, items, groups, facts, options and quests it may look at. */
  reads: string[]
  writes: string[]
}
export type StoryHook<P extends z.ZodType = z.ZodType> = Base<P> & (
  | { at: 'options'; run(ctx: OptionsContext<z.infer<P>>): void }
  | { at: 'chosen'; run(ctx: ChosenContext<z.infer<P>>): void }
  | { at: 'reached'; run(ctx: ReachedContext<z.infer<P>>): void }
  | { at: 'reaction'; run(ctx: ReactionContext<z.infer<P>>): void }
  | { at: 'stock'; run(ctx: StockContext<z.infer<P>>): void }
  | { at: 'preflight'; run(ctx: PreflightContext<z.infer<P>>): VerdictInput }
)
export type AnyHook = StoryHook<any>

const NoParams = z.strictObject({})
type Input<P extends z.ZodType, At, Ctx, R> = { name: string; at: At; doc: string; params?: P; reads?: string[]; writes?: string[]; run(ctx: Ctx): R }
export function defineStoryHook<P extends z.ZodType = typeof NoParams>(hook: Input<P, 'options', OptionsContext<z.infer<P>>, void>): AnyHook
export function defineStoryHook<P extends z.ZodType = typeof NoParams>(hook: Input<P, 'chosen', ChosenContext<z.infer<P>>, void>): AnyHook
export function defineStoryHook<P extends z.ZodType = typeof NoParams>(hook: Input<P, 'reached', ReachedContext<z.infer<P>>, void>): AnyHook
export function defineStoryHook<P extends z.ZodType = typeof NoParams>(hook: Input<P, 'reaction', ReactionContext<z.infer<P>>, void>): AnyHook
export function defineStoryHook<P extends z.ZodType = typeof NoParams>(hook: Input<P, 'stock', StockContext<z.infer<P>>, void>): AnyHook
export function defineStoryHook<P extends z.ZodType = typeof NoParams>(hook: Input<P, 'preflight', PreflightContext<z.infer<P>>, VerdictInput>): AnyHook
export function defineStoryHook(hook: Input<z.ZodType, any, any, any>): AnyHook {
  return { params: NoParams, reads: [], writes: [], ...hook } as AnyHook
}
