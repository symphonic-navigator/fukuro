// What somebody may do when something happens outside of their turn: attacks of opportunity, parries, counterspells.
// What there is stands in the content, what it is set to in the state. One question holds the offers of the whole party.
import type { Content, ReactionHandler } from './content.ts'
import { hasImmediate, moveBefore, opportunitiesLeft, takeImmediate } from './combat.ts'
import { memoryOf } from './ground.ts'
import { facesOf, goodFaces, type Faces, type Roll } from './faces.ts'
import { newsOf } from './news.ts'
import { MOMENTS, type Moment, type Moments } from './moments.ts'
import type { Reaction, ReactionMode } from './schema.ts'
import type { GameState } from './state.ts'
import { QuestionSignal, RuleError, standIn, type Active, type HandlerContext, type Question, type World } from './world.ts'

/** One way to react, as a handler works it out. */
export interface Offer {
  /** Tells several ways apart, such as the id of the spell that is spent. */
  way?: string
  /** What is done, such as "Counter with Fireball". Without it: the name of the reaction. */
  name?: string
  /** What comes of it if it works, in one sentence without a full stop. */
  good: string
  /** What it takes beside the cost and the uses. Without it: the price of the reaction. */
  price?: string
  /** The d20 that decides, if one does. */
  roll?: Roll
  /** In percent, where the roll does not say it. 100: certain. Without either nobody can tell. */
  chance?: number
  /** What the `limit` is measured against. Without it the limit lets it pass. */
  weight?: number
  /** For those whom nobody plays: more than 0 is worth it. Without it, it is. */
  worth?: number
}
/** One way of one creature to react, as part of a question. `id` is the answer. */
export interface ReactionOffer {
  id: string
  who: string
  reaction: string
  way: string | null
  name: string
  good: string
  price: string | null
  cost: Reaction['cost']
  /** How many uses there are left, this one included. */
  left: number | null
  roll: { goal: number; bonus: number; faces: Faces } | null
  /** In percent. Null: nobody can tell. */
  chance: number | null
  worth: number
}
export interface ReactionContext<P = unknown> extends HandlerContext<P> {
  readonly reaction: Reaction
}
/** The one the engine itself readies, unless the command names another. */
export const READIED_ATTACK = 'reaction.readied-attack'
export interface ReactionSetting { mode?: ReactionMode | undefined; from?: number | undefined }

// ---- settings ----

/** Whether the settings for everybody count for somebody: they do for the heroes, whoever plays them. */
const ofParty = (state: GameState, id: string): boolean => state.creatures[id]?.controller === 'player' || state.party.some((m) => m.creature === id)
/** What a reaction is set to: for somebody, or with null for everybody. Their own setting first, then the one for everybody, then how it begins. */
export function reactionSetting(state: GameState, content: Content, who: string | null, id: string): { mode: ReactionMode; from: number | null; own: boolean } {
  const { start, limit } = content.reaction(id)
  const own = who === null ? {} : (state.creatures[who]?.reactions[id] ?? {})
  const all = who === null || ofParty(state, who) ? (state.reactions[id] ?? {}) : {}
  return { mode: own.mode ?? all.mode ?? start, from: limit ? (own.from ?? all.from ?? limit.start) : null, own: own.mode !== undefined || own.from !== undefined }
}
/** Sets a reaction for somebody, or with null for everybody. Without `part` they are like everybody again. It counts from now on, and never for a question that is open. */
export function setReaction(state: GameState, content: Content, who: string | null, id: string, part: ReactionSetting | null): void {
  keepSettings(state)
  const table = who === null ? state.reactions : state.creatures[who]?.reactions
  if (!table) return
  const next: ReactionSetting = part === null ? {} : { ...table[id], ...part }
  const usual = who === null ? { mode: content.reaction(id).start, from: content.reaction(id).limit?.start } : reactionSetting(state, content, ofParty(state, who!) ? null : '', id)
  // The same as usual is nothing of one's own.
  if (next.mode === usual.mode) delete next.mode
  if (next.from === (usual.from ?? undefined)) delete next.from
  if (next.mode === undefined && next.from === undefined) delete table[id]
  else table[id] = next as (typeof table)[string]
}
export type Settings = NonNullable<NonNullable<GameState['pending']>['settings']>
export const settingsOf = (state: GameState): Settings => ({
  all: structuredClone(state.reactions),
  own: Object.fromEntries(Object.entries(state.creatures).map(([id, { controller, reactions }]) => [id, { controller, reactions: structuredClone(reactions) }])),
})
/** An open command runs again under the settings it began with. Call this before they are changed, or before somebody else plays a creature. */
export function keepSettings(state: GameState): void {
  if (state.pending && !state.pending.settings) state.pending.settings = settingsOf(state)
}
export function useSettings(state: GameState, { all, own }: Settings): void {
  state.reactions = structuredClone(all)
  for (const [id, { controller, reactions }] of Object.entries(own)) if (state.creatures[id]) Object.assign(state.creatures[id], { controller, reactions: structuredClone(reactions) })
}

/** The answer of somebody nobody plays: whatever is worth most times its chance. The last option lets it happen. */
export function bestOffer({ offers = [], options }: Pick<Question, 'offers' | 'options'>): string {
  const value = (it: ReactionOffer) => (it.worth * (it.chance ?? 100)) / 100
  const best = offers.reduce<ReactionOffer | null>((a, b) => (a && value(a) >= value(b) ? a : b), null)
  return best && value(best) > 0 ? best.id : options.at(-1)!.id
}

// ---- who has which ----

interface Held { reaction: Reaction; active: Active }
/** The reactions somebody has: what everybody can do, and what their features give them. `at`: only those that answer this moment. */
function heldBy(w: World, id: string, at?: Moment): Held[] {
  const all = at ? w.content.reactionsAt(at) : w.content.ofKind('reaction')
  if (all.length === 0) return []
  return all.flatMap((reaction): Held[] => {
    const active = reaction.everyone ? standIn(reaction, id) : w.actives(id).find((it) => it.feature.reactions.includes(reaction.id) && w.holds(it.feature.when, it, {}))
    return active ? [{ reaction, active }] : []
  })
}
/** What somebody can react with, for the page where it is set. Whoever cannot cast is not told of counterspells. */
export function reactionsOf(w: World, id: string): Reaction[] {
  return heldBy(w, id).filter(({ reaction, active }) => { const { able } = handlerOf(w, reaction); return !able || able(contextOf(w, reaction, active)) }).map(({ reaction }) => reaction)
}
function handlerOf(w: World, reaction: Reaction): ReactionHandler<any, any> {
  const handler = w.content.handlers.get(reaction.handler)
  if (handler?.type !== 'reaction') throw new RuleError(`there is no handler "${reaction.handler}" for a reaction`)
  return handler
}
function contextOf(w: World, reaction: Reaction, active: Active): ReactionContext<any> {
  return w.extend<ReactionContext>({
    self: active.bearer, params: handlerOf(w, reaction).params.parse(reaction.params), reaction, feature: active.feature, instance: active.instance, item: active.item, zone: active.zone,
    value: w.valueFor((expr) => w.value(expr, active)),
    note: (text, data = {}) => w.log({ type: 'note', who: active.bearer, feature: reaction.id, text, data }),
    each: (who = active.bearer) => memoryOf(w, active.instance, who),
  })
}
/** Whether somebody has the part in a moment that a reaction asks for. */
function fits(w: World, { as }: Reaction, roles: readonly string[], event: Record<string, unknown>, id: string): boolean {
  if (as === 'anyone') return true
  const [, how, role] = /^(?:(ally|enemy) of )?(.+)$/.exec(as ?? roles[0]!)!
  const other = event[role!]
  if (typeof other !== 'string' || !w.state.creatures[other]) return false
  return how === undefined ? other === id : other !== id && w.isAlly(id, other) === (how === 'ally')
}

// ---- cost ----

/** Whether somebody can pay for it right now. */
export function canReact(w: World, id: string, { cost, uses, id: reaction }: Reaction): boolean {
  const { encounter } = w.state
  if (uses !== undefined && w.usesLeft(id, uses) < 1) return false
  if (cost === 'free') return true
  if (!encounter) return cost === 'immediate' && w.isUp(id) && w.rule(id, 'can-act')
  return cost === 'immediate' ? hasImmediate(w, id) : cost === 'opportunity' ? opportunitiesLeft(w, id) > 0 : readiedBy(w, id) === reaction && w.isUp(id) && w.rule(id, 'can-act')
}
/** What somebody waits with, or null. Older saves only knew the attack. */
export function readiedBy(w: World, id: string): string | null {
  const command = w.state.encounter?.ready[id]?.command
  return command ? String(command['reaction'] ?? READIED_ATTACK) : null
}
function payFor(w: World, id: string, { cost, uses }: Reaction): boolean {
  const { encounter } = w.state
  if (uses !== undefined && !w.spend(id, uses)) return false
  if (!encounter) return true
  if (cost === 'immediate') takeImmediate(w, id)
  if (cost === 'opportunity') encounter.opportunities[id] = (encounter.opportunities[id] ?? 0) + 1
  if (cost === 'readied') delete encounter.ready[id]
  return true
}

// ---- a moment ----

interface Able extends Held { id: string; mode: ReactionMode; from: number | null }
interface Found extends ReactionOffer { by: Able; offer: Offer; hand: 'player' | 'ai'; side: string }

/** Lets everybody react who can and wants to. What is set to always happens first, the surest first. Then whoever nobody plays decides, then the player, for all heroes at once. */
export function react(w: World, moment: Moment, event: Moments[Moment]): void {
  if (w.run.unseen || w.content.reactionsAt(moment).length === 0) return
  const facts = event as unknown as Record<string, unknown>
  const { roles } = MOMENTS[moment]
  const order = w.state.encounter?.order.map((entry) => entry.creature) ?? []
  const everybody = [...new Set([...order, ...w.present()])]
  /** Whoever has tried something, or let it pass, is done with this moment. */
  const done = new Set<string>()
  const noticed = new Set<string>()

  /** Who may, and can pay for it. */
  const able = (): Able[] => everybody.flatMap((id) => (done.has(id) || !w.state.creatures[id] || w.creature(id).dead ? [] : heldBy(w, id, moment).flatMap((held): Able[] => {
    const { reaction, active } = held
    if (!fits(w, reaction, roles, facts, id)) return []
    const { mode, from } = reactionSetting(w.state, w.content, id, reaction.id)
    if (mode === 'never' || !canReact(w, id, reaction)) return []
    const other = roles.map((role) => facts[role]).find((it): it is string => typeof it === 'string' && it !== id && w.state.creatures[it] !== undefined)
    return w.holds(reaction.when, active, { tags: (facts['tags'] as string[] | undefined) ?? [], ...(other === undefined ? {} : { target: other }) }) ? [{ ...held, id, mode, from }] : []
  })))
  const offersOf = (by: Able): Found[] => {
    const { id, reaction, active, from } = by
    const offers = onlyLooking(w, () => handlerOf(w, reaction).offer(contextOf(w, reaction, active), event, moment))
    const list: readonly Offer[] = offers === null ? [] : Array.isArray(offers) ? offers : [offers as Offer]
    const left = reaction.uses === undefined ? null : w.usesLeft(id, reaction.uses)
    return list.filter((it) => from === null || it.weight === undefined || it.weight >= from).map((offer): Found => {
      const faces = offer.roll ? facesOf(offer.roll) : ''
      return {
        by, offer, hand: w.handOf(id), side: w.sideOf(id),
        id: [id, reaction.id, ...(offer.way === undefined ? [] : [offer.way])].join('/'), who: id, reaction: reaction.id, way: offer.way ?? null, name: offer.name ?? reaction.name, good: offer.good, price: offer.price ?? reaction.price ?? null,
        cost: reaction.cost, left: left !== null && Number.isFinite(left) ? left : null,
        roll: offer.roll ? { goal: offer.roll.goal, bonus: offer.roll.bonus, faces } : null, chance: offer.chance ?? (offer.roll ? goodFaces(faces) * 5 : null), worth: offer.worth ?? 1,
      }
    })
  }
  const call = ({ reaction, active }: Held, act: (handler: ReactionHandler<any, any>, ctx: ReactionContext) => void) =>
    inside(w, `${reaction.name} (${moment})`, () => act(handlerOf(w, reaction), contextOf(w, reaction, active)))
  const attempt = ({ by, offer, who, name }: Found) => {
    const { reaction } = by
    done.add(who)
    if (!payFor(w, who, reaction)) return
    w.log({ type: 'reacted', who, reaction: reaction.id, name, cost: reaction.cost })
    call(by, (handler, ctx) => handler.run(ctx, event, offer, moment))
    if (reaction.cost === 'readied') moveBefore(w, who, String(facts[roles[0]!]))
  }
  const ask = (offers: Found[]): Found | null => {
    const first = offers[0]!
    const { prompt, about } = newsOf(w, moment, event, first.by.reaction, first.side)
    const choice = w.ask({
      kind: 'reaction', decider: first.who, prompt, about: { moment, ...about }, offers: offers.map(({ by: _b, offer: _o, hand: _h, side: _s, ...it }) => it),
      options: [...offers.map((it) => ({ id: it.id, label: `${w.name(it.who)}: ${it.name}` })), { id: 'no', label: 'Let it happen' }],
    })
    return offers.find((it) => it.id === choice) ?? null
  }

  for (;;) {
    const ready = able()
    const fresh = ready.find((it) => !noticed.has(`${it.id} ${it.reaction.id}`) && handlerOf(w, it.reaction).notice)
    if (fresh) {
      noticed.add(`${fresh.id} ${fresh.reaction.id}`)
      call(fresh, (handler, ctx) => handler.notice!(ctx, event, moment))
      continue
    }
    const found = ready.flatMap(offersOf)
    if (found.length === 0) return
    const sure = found.filter((it) => it.by.mode === 'always').sort((a, b) => (b.chance ?? 0) - (a.chance ?? 0))[0]
    if (sure) { attempt(sure); continue }
    const alone = found.find((it) => it.hand === 'ai')
    const asked = alone ? found.filter((it) => it.who === alone.who) : found.filter((it) => it.side === found[0]!.side)
    const chosen = ask(asked)
    if (chosen) { attempt(chosen); continue }
    // Letting it happen counts for everybody who was asked.
    for (const it of asked) {
      if (done.has(it.who)) continue
      done.add(it.who)
      if (handlerOf(w, it.by.reaction).passed) call(it.by, (handler, ctx) => handler.passed!(ctx, event, moment))
    }
  }
}
/** Whatever is only offered must not change anything. */
function onlyLooking<T>(w: World, read: () => T): T {
  const was = w.run.readOnly
  w.run.readOnly = true
  try { return read() } finally { w.run.readOnly = was }
}
function inside(w: World, what: string, act: () => void): void {
  const { depth } = w.run
  if (depth.length >= 32) throw new RuleError(`features keep triggering each other: ${depth.slice(-6).join(' → ')}`)
  depth.push(what)
  try {
    act()
    if (w.run.question) throw new QuestionSignal(w.run.question)
  } finally {
    depth.pop()
  }
}
