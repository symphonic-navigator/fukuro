// The scripts of a game: code that decides something. One list for all of them, in "scripts/index.ts". It runs without a browser: in the
// page, in the worker with the minds, and in Node. So nothing here may bring React or three.js along.
import { boundsOf, declarationFaults, gameOf, paramFaults, type FightScript, type FightView, type NightScript, type NightView, type MusicMoment, type MusicScript, type Param, type Params, type ParamValues, type ScriptGame, type Span } from '@fukuro/crpg'
import { closest, defineActionHandler, defineHandler, defineReaction, layNames, MOMENTS, type ActionContext, type AnyHandler, type ContentPack, type Cover, type Duration, type HandlerContext, type Lasts, type Moment, type Moments, type Offer, type ReactionContext as RulesReaction, type Telling } from '@fukuro/rules'
import type { AnyHook, ChosenContext, HookReader, OptionsContext, PreflightContext, ReachedContext, ReactionContext, StockContext, VerdictInput } from '@fukuro/story'
import { z } from 'zod'
import type { CombatLook, CombatScene, CombatScript, LineScene, LineScript, LineValue } from './contract.ts'

type Orders = ReturnType<FightScript['orders']>
type ValueOf<P extends Param> = P['kind'] extends 'number' | 'share' ? number : P['kind'] extends 'span' ? Span : P['kind'] extends 'yes-no' ? boolean : P extends { kind: 'choice'; options: readonly (infer O)[] } ? O : string
/** What a script wants to know from whoever names it: a list as for shows, or a schema of zod for more than that. */
export type Wanted = Params | z.ZodType
export type Given<P> = P extends z.ZodType ? z.infer<P> : P extends Params ? { readonly [K in keyof P]: ValueOf<P[K]> } : never

/** What a story hook may ask. Whatever it asks, the proof of the quests knows of it. The rest of ctx.game is not there yet. */
export type HookGame = Pick<HookReader<unknown>, 'test' | 'state' | 'held' | 'name'>
type InRules<C> = C & { /** The whole game: the rules as they are now, the story as it was before this command. */ readonly game: ScriptGame }
type InStory<C> = C & { readonly game: HookGame }

const STORY = ['options', 'reached', 'chosen', 'reaction', 'stock', 'preflight'] as const
/** Kinds that are planned. A script for one of them is refused, so that nobody waits for it in vain. */
const LATER = ['world', 'rest', 'window'] as const

interface Base<At, P> { /** Unique among all scripts. Content names it. */ name: string; /** When it runs. */ at: At; /** One sentence for whoever uses it. */ doc: string; params?: P }
interface StoryBase<At, P> extends Base<At, P> { /** States, items, groups, facts, options and quests it asks for. */ reads?: string[]; /** What it changes. */ writes?: string[] }
type Contexts<P> = { options: OptionsContext<P>; reached: ReachedContext<P>; chosen: ChosenContext<P>; reaction: ReactionContext<P>; stock: StockContext<P>; preflight: PreflightContext<P> }

/** Where a script goes. */
type Made =
  | { to: 'handlers'; it: AnyHandler } | { to: 'hooks'; it: AnyHook } | { to: 'fights'; it: FightScript } | { to: 'music'; it: MusicScript } | { to: 'lines'; it: LineScript } | { to: 'combat'; it: CombatScript } | { to: 'nights'; it: NightScript }
export interface Script { name: string; at: string; doc: string; /** What it wants to know, if it says so as a list. */ params?: Params; made: Made }

const isSchema = (params: Wanted): params is z.ZodType => params instanceof z.ZodType
function typeOf(param: Param): z.ZodType {
  const { from = -Infinity, to = Infinity } = boundsOf(param)
  const number = () => { let it = z.number(); if (from !== -Infinity) it = it.min(from); if (to !== Infinity) it = it.max(to); return it }
  switch (param.kind) {
    case 'number': case 'share': return number()
    case 'span': return z.tuple([number(), number()]).refine(([a, b]) => a <= b, 'the smaller one comes first')
    case 'yes-no': return z.boolean()
    case 'choice': return z.enum([...param.options ?? []] as [string, ...string[]])
    case 'color': return z.string().regex(/^#[0-9a-f]{6}$/i, 'a color such as "#ff8c1a"')
    default: return z.string()
  }
}
const schemaOf = (params: Wanted = {}): z.ZodType => (isSchema(params) ? params
  : z.strictObject(Object.fromEntries(Object.entries(params).map(([name, it]) => { const type = typeOf(it).describe(it.doc); return [name, it.default === undefined ? type : type.default(it.default)] }))))
const listOf = (name: string, params: Wanted = {}): Params => {
  if (isSchema(params)) throw new Error(`the script "${name}" needs its params as a list, such as { rounds: { kind: 'number', doc: '…' } }`)
  return params
}

const near = (at: string): string => { const like = closest(at, [...Object.keys(MOMENTS), ...STORY, 'action', 'fight', 'music', 'line', 'combat', 'night']); return like ? ` Did you mean "${like}"?` : '' }

/** Runs when an action or a spell works, after its building blocks: `handler:` of an action. `refuses` and `lacks` say of each target why it cannot be done to them, or what it would fall short of: the interface marks the others in green. */
export function defineScript<const P extends Wanted = {}>(script: Base<'action', P> & { run(ctx: InRules<ActionContext<Given<P>>>): void; refuses?(ctx: InRules<ActionContext<Given<P>>>, target: string): string | null; lacks?(ctx: InRules<ActionContext<Given<P>>>, target: string): string | null; /** Nothing in `run` is left to a die: the interface shows 100%. */ certain?: true; /** How long the main thing it leaves behind lasts, for the card of the skill, or `rolled`: so many rounds, or hours, by these dice. */ lasts?(it: Lasts<Given<P>>): Duration | { rolled: string; of?: 'rounds' | 'hours' } | null }): Script
/** Has a say in what an enemy does: `orders:` of a fight. */
export function defineScript<const P extends Params = {}>(script: Base<'fight', P> & { run(ctx: Omit<FightView, 'with'> & { readonly params: Given<P>; readonly game: ScriptGame }): Orders }): Script
/** Chooses the music: `script:` in the music of a scene. */
export function defineScript<const P extends MusicScript['params'] = {}>(script: Base<'music', P> & { run(ctx: Omit<MusicMoment, 'params'> & { readonly params: Given<P> }): string | null }): Script
/** Gives the value of a line on a page: interface/lines.yaml. */
export function defineScript<const P extends Params = {}>(script: Base<'line', P> & { run(ctx: Omit<LineScene, 'params'> & { readonly params: Given<P> }): LineValue }): Script
/** Has a say in what the player sees when a fight begins, goes on and ends. It runs in every fight without being named, and `scripts:` under `combat` of the settings or a scene sets its params. docs/cookbook/frame-a-fight.md */
export function defineScript<const P extends Params = {}>(script: Base<'combat', P> & { run(ctx: Omit<CombatScene, 'params'> & { readonly params: Given<P> }): Partial<CombatLook> | null }): Script
/** Says who comes over the party at night: `comers:` of a territory or a scene. It gives back creatures, one entry for each, an empty list for nobody, or null for whoever would come anyway. docs/cookbook/say-how-dangerous-a-place-is.md */
export function defineScript<const P extends Params = {}>(script: Base<'night', P> & { run(ctx: Omit<NightView, 'with'> & { readonly params: Given<P>; readonly game: ScriptGame }): readonly string[] | null }): Script
/** Story hooks: `hook:` in a story. */
export function defineScript<const P extends Wanted = {}>(script: StoryBase<'preflight', P> & { run(ctx: InStory<PreflightContext<Given<P>>>): VerdictInput }): Script
export function defineScript<const At extends Exclude<(typeof STORY)[number], 'preflight'>, const P extends Wanted = {}>(script: StoryBase<At, P> & { run(ctx: InStory<Contexts<Given<P>>[At]>): void }): Script
/** Something somebody may do outside of their turn: `handler:` of a reaction. `offer` says what could be done and changes nothing, `run` does it once it is paid. docs/cookbook/add-a-reaction.md */
export function defineScript<const M extends Moment, const P extends Wanted = {}>(script: Base<M | readonly M[], P> & { offer(ctx: InRules<RulesReaction<Given<P>>>, event: Moments[M], moment: M): Offer | readonly Offer[] | null; run(ctx: InRules<RulesReaction<Given<P>>>, event: Moments[M], offer: Offer, moment: M): void }): Script
/** Runs at one or more moments of the rules: `on:` of a feature. docs/authoring/reference.md lists them. */
export function defineScript<const M extends Moment, const P extends Wanted = {}>(script: Base<M | readonly M[], P> & { run(ctx: InRules<HandlerContext<Given<P>>>, event: Moments[M], moment: M): void; /** On the ground: a few words for whoever points at it. */ tells?(view: Telling<Given<P>>): string | null }): Script
export function defineScript(script: StoryBase<string | readonly string[], Wanted> & { offer?(...args: any[]): any; tells?(...args: any[]): any; refuses?(...args: any[]): any; lacks?(...args: any[]): any; certain?: true; lasts?(...args: any[]): any; run(...args: any[]): any }): Script {
  const { name, at, doc, params, reads = [], writes = [], offer, tells, refuses, lacks, certain, lasts, run } = script
  const list = params === undefined || isSchema(params) ? undefined : params
  return { name, at: [at].flat().join(', '), doc, ...(list ? { params: list } : {}), made: make() }

  function make(): Made {
    if (at === 'action') {
      const told = (ctx: ActionContext<any>) => ctx.extend({ game: gameOf(ctx, ctx.self) } as never)
      const asked = { ...(refuses ? { refuses: (ctx: ActionContext<any>, target: string) => refuses(told(ctx), target) } : {}), ...(lacks ? { lacks: (ctx: ActionContext<any>, target: string) => lacks(told(ctx), target) } : {}), ...(certain ? { certain } : {}), ...(lasts ? { lasts } : {}) }
      return { to: 'handlers', it: { ...defineActionHandler({ name, doc, params: schemaOf(params), run: (ctx) => run(told(ctx)), ...asked }), text: [refuses, lacks, run].filter(Boolean).map(String).join('') } }
    }
    if (at === 'fight') return { to: 'fights', it: { name, doc, params: listOf(name, params), orders: ({ with: given, ...view }) => run({ ...view, params: given, game: gameOf(view.w, view.me) }) } }
    if (at === 'music') return { to: 'music', it: { name, doc, params: listOf(name, params) as MusicScript['params'], run } }
    if (at === 'line') return { to: 'lines', it: { name, doc, params: listOf(name, params), value: run } }
    if (at === 'combat') return { to: 'combat', it: { name, doc, params: listOf(name, params), look: run } }
    if (at === 'night') return { to: 'nights', it: { name, doc, params: listOf(name, params), comers: ({ with: given, ...view }) => run({ ...view, params: given, game: gameOf(view.w) }) } }
    if ((STORY as readonly unknown[]).includes(at)) {
      return { to: 'hooks', it: { name, at, doc, params: schemaOf(params), reads, writes, run: (ctx: HookReader<unknown>) => run({ ...ctx, game: { test: ctx.test, state: ctx.state, held: ctx.held, name: ctx.name } satisfies HookGame }) } as unknown as AnyHook }
    }
    const moments = [at].flat() as Moment[]
    for (const it of moments) if ((LATER as readonly string[]).includes(it)) throw new Error(`the script "${name}" is for "${it}", which the engine does not call yet`)
    for (const it of moments) if (!Object.hasOwn(MOMENTS, it)) throw new Error(`the script "${name}" is for "${it}", which is no moment.${near(it)} docs/authoring/reference.md lists them, and docs/cookbook/write-a-script.md the other kinds`)
    if (offer) {
      const told = (ctx: RulesReaction<unknown>) => ctx.extend({ game: gameOf(ctx, ctx.self) } as never)
      return { to: 'handlers', it: { ...defineReaction({ name, on: moments, doc, params: schemaOf(params), offer: (ctx, event, moment) => offer(told(ctx), event, moment), run: (ctx, event, it, moment) => run(told(ctx), event, it, moment) }), text: String(offer) + String(run) } }
    }
    return { to: 'handlers', it: { ...defineHandler({ name, on: moments, doc, params: schemaOf(params), run: (ctx, event, moment) => run(ctx.extend({ game: gameOf(ctx, ctx.self) } as never), event, moment), ...(tells ? { tells } : {}) }), text: String(run) } }
  }
}

/** All scripts of a game and its mods, sorted by who needs them. */
export interface OpenScripts {
  /** For the rules. */
  pack: ContentPack
  hooks: AnyHook[]
  fights: FightScript[]
  music: MusicScript[]
  lines: LineScript[]
  combat: CombatScript[]
  nights: NightScript[]
  all: Script[]
  covers: Cover[]
  problems: string[]
}
/** `layers`: what "scripts/index.ts" exports as "scripts", from below to above. `known`: names of the scripts of the engine, which a game may say anew. */
export function openScripts(layers: readonly { layer: string; scripts: unknown }[], known: readonly string[] = []): OpenScripts {
  const problems: string[] = []
  const things = layers.map(({ layer, scripts }) => {
    const own: Record<string, Script> = {}
    if (scripts !== undefined && !Array.isArray(scripts)) problems.push('scripts/index.ts has to export "scripts", a list of what defineScript() gives back.')
    for (const it of Array.isArray(scripts) ? scripts as Script[] : []) {
      if (!it?.made) problems.push('scripts/index.ts: something in the list "scripts" was not made with defineScript().')
      else if (Object.hasOwn(own, it.name)) problems.push(`scripts/index.ts: there are two scripts "${it.name}".`)
      else {
        own[it.name] = it
        problems.push(...declarationFaults(`scripts/index.ts: "${it.name}"`, it.params ?? {}))
      }
    }
    return { layer, things: own }
  })
  const laid = layNames<Script | null>([{ layer: 'the engine', things: Object.fromEntries(known.map((name): [string, Script | null] => [name, null])) }, ...things], 'scripts')
  const all = Object.values(laid.things).filter((it) => it !== null)
  const only = <To extends Made['to']>(to: To) => all.flatMap(({ made }) => (made.to === to ? [made.it as Extract<Made, { to: To }>['it']] : []))
  const [handlers, fights] = [only('handlers'), only('fights')]
  return {
    pack: { name: 'scripts', definitions: [], handlers, ...(handlers.length + fights.length > 0 ? { outside: true } : {}) },
    hooks: only('hooks'), fights, music: only('music'), lines: only('lines'), combat: only('combat'), nights: only('nights'), all, covers: laid.covers, problems: [...problems, ...laid.faults],
  }
}
export const NO_SCRIPTS: OpenScripts = openScripts([])
/** Mistakes in `combat: { scripts: … }` of the settings or of a scene. */
export function combatFaults(says: string, given: Readonly<Record<string, ParamValues>> | undefined, scripts: readonly CombatScript[]): string[] {
  return Object.entries(given ?? {}).flatMap(([name, values]) => {
    const script = scripts.find((it) => it.name === name)
    return script ? paramFaults(`${says}: the script "${name}"`, script.params ?? {}, values) : [`${says}: no script "${name}" frames the fights of this game. There are: ${scripts.map((it) => it.name).join(', ') || 'none'}.`]
  })
}
/** What a script must not do, by the text of its file: the same game always has to give the same answer. */
export function impurities(file: string, text: string): string[] {
  const code = text.replace(/\/\*[\s\S]*?\*\/|(^|[^:'"`])\/\/.*$/gm, '$1')
  const FORBIDDEN: [RegExp, string][] = [
    [/\bMath\.random\b/, 'Math.random(): dice are rolled with ctx.roll()'],
    [/\bDate\.now\b|\bnew Date\b|\bperformance\.now\b/, 'the clock of the computer: use ctx.game.time'],
    [/\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b/, 'the network'], [/\b(?:local|session)Storage\b|\bindexedDB\b/, 'the memory of the browser'],
    [/\bfrom\s+['"](?:react|three|@fukuro\/game\/(?:ui|view|react|three|tsl|land))/, 'things that need a browser. They belong into "code"'],
  ]
  return FORBIDDEN.flatMap(([pattern, what]) => (pattern.test(code) ? [`${file} uses ${what}.`] : []))
}
export type { FightView, HandlerContext, ActionContext, ScriptGame }
/** Who stands where, for scripts that have to look around: `sees(ctx, ctx.self, id)`, `canReach(ctx, ctx.self, id, mainWeapon(ctx, ctx.self))` is null if they can, `space.isAdjacent(space.map(ctx), space.squaresOf(ctx, a), space.squaresOf(ctx, b))`. */
export { canReach, mainWeapon, sees, space } from '@fukuro/rules'
