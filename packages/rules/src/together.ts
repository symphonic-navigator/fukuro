// What somebody gains because friends stand where they stand: flanking, auras, skills of a team.
// Nothing is kept in a list. The same fight is looked at twice, once with the friends far away, and the difference is the answer. docs/cookbook/add-a-team-skill.md
import { canReach, mainWeapon, partnersIn, previewAttack, profile, sees } from './combat.ts'
import { look } from './commands.ts'
import type { Content } from './content.ts'
import { hopedDice } from './dice.ts'
import { unasked } from './harm.ts'
import type { DamagePart } from './moments.ts'
import type { Feature, When } from './schema.ts'
import type { GameState, Point } from './state.ts'
import type { World } from './world.ts'

export interface Boon {
  /** Who has it. */
  who: string
  /** Against whom. Null: against everybody. */
  target: string | null
  /** The friends it takes. Each of them alone is enough, unless there is none who is. */
  with: string[]
  /** `situation/flanking`, or the id of the feature. */
  source: string
  name: string
  text: string | null
  /** What becomes better: a stat such as `attack` or `ac`. `dice` stands beside the average of what is rolled. */
  bonuses: { stat: string; value: number; dice?: string }[]
}
export interface Together {
  /** What they have themselves. */
  own: Boon[]
  /** What others have only because they stand here: friends, and enemies in the reach of what weakens them. */
  others: Boon[]
  /** Enemies who have them between each other. */
  flankedBy: string[]
}
/** What a place is good for, quickly. */
export type PlaceKind = 'flanking' | 'team'
export interface PlaceGains {
  flanking: boolean
  /** Everything else, each with who has it, against whom and how much. The same text at two places is the same gain. */
  team: string[]
}
/**
 * The sign of each place. Flanking always has one. Everything else only if most places do not have it:
 * what is there nearly everywhere says nothing about where to go.
 */
export function signsOf(places: readonly (PlaceGains | null)[]): (PlaceKind | null)[] {
  const count = new Map<string, number>()
  for (const place of places) for (const gain of place?.team ?? []) count.set(gain, (count.get(gain) ?? 0) + 1)
  return places.map((place) => (place?.flanking ? 'flanking' : place?.team.some((gain) => count.get(gain)! * 2 <= places.length) ? 'team' : null))
}

export const FLANKING = 'situation/flanking'
/** So far away that nothing reaches there. */
const FAR = 100_000
const WATCHED = ['ac', 'cmd', 'cmb', 'save.fort', 'save.ref', 'save.will'] as const
type Found = Map<string, Omit<Boon, 'with'>>

export class Company {
  readonly #state: GameState
  readonly #content: Content
  readonly #who: string
  readonly #weapon: string | undefined
  /** What the others have without this one. */
  #without = new Map<string, Found>()
  #auras: boolean | null = null

  /** `weapon`: the one it is about, otherwise the main weapon. */
  constructor(state: GameState, content: Content, who: string, weapon?: string) {
    this.#state = state
    this.#content = content
    this.#who = who
    this.#weapon = weapon
  }
  /** What it means to stand at a place, in full. Without one: where they are. */
  at(at?: Point): Together {
    const here = this.#placed(at)
    const { friends, foes, flankedBy } = look(here, this.#content, (w) => ({ ...this.#sides(w), flankedBy: this.#flankedBy(w) }))
    return { own: this.#boons(here, this.#who, friends, true), others: [...friends.flatMap((id) => this.#given(here, id, true)), ...this.#weakened(here, foes)].map((boon) => ({ ...boon, with: [this.#who] })), flankedBy }
  }
  /** Whether a place is good for anything, without saying for what. Cheap enough for many. */
  kindAt(at: Point): PlaceKind | null {
    const gains = this.gainsAt(at)
    return gains && (gains.flanking ? 'flanking' : 'team')
  }
  /** The same, with what tells one gain from another, so that places can be compared: `signsOf`. */
  gainsAt(at: Point): PlaceGains | null {
    const here = this.#placed(at)
    const { friends, foes, near } = look(here, this.#content, (w) => {
      const sides = this.#sides(w)
      return { ...sides, near: this.#hasAuras(w) || sides.foes.some((foe) => partnersIn(w, this.#who, foe).length > 0) }
    })
    // Without a reach and without a partner nothing can come of it.
    if (!near) return null
    const all: Known[] = [...this.#boons(here, this.#who, friends, false), ...friends.flatMap((id) => this.#given(here, id, false)), ...this.#weakened(here, foes)]
    if (all.length === 0) return null
    return { flanking: all.some((b) => b.source === FLANKING), team: all.filter((b) => b.source !== FLANKING).map(gainOf) }
  }

  #placed(at: Point | undefined): GameState { return at ? moved(this.#state, { [this.#who]: at }) : this.#state }
  #sides(w: World): { friends: string[]; foes: string[] } {
    const others = w.present().filter((id) => id !== this.#who && w.isUp(id) && sees(w, this.#who, id))
    return { friends: others.filter((id) => w.isAlly(this.#who, id)), foes: others.filter((id) => !w.isAlly(this.#who, id)) }
  }
  #flankedBy(w: World): string[] {
    return this.#sides(w).foes.filter((foe) => canReach(w, foe, this.#who, mainWeapon(w, foe)) === null && !profile(w, foe, mainWeapon(w, foe)).ranged && partnersIn(w, foe, this.#who).some((it) => sees(w, this.#who, it)))
  }
  #hasAuras(w: World): boolean {
    return (this.#auras ??= w.present().some((id) => w.actives(id).some((a) => a.owner === id && a.feature.aura?.radius !== undefined)))
  }
  /** What a friend has only because this one stands here. */
  #given(here: GameState, id: string, full: boolean): Known[] {
    const alone = this.#alone(id, full)
    return [...this.#found(here, id, full)].filter(([key, boon]) => better(boon, alone.get(key))).map(([key, boon]) => less(boon, alone.get(key)))
  }
  /** What this one lays upon enemies nearby. */
  #weakened(here: GameState, foes: string[]): Known[] {
    return look(here, this.#content, (w) => foes.flatMap((who) => w.actives(who).filter((a) => a.owner === this.#who && a.zone === null && a.item === null && a.instance.bearer.id === this.#who)
      .map(({ feature }) => ({ who, target: null, source: feature.id, name: feature.name, text: feature.text ?? null, bonuses: [] }))))
  }
  #alone(id: string, full: boolean): Found {
    const key = `${id} ${full}`
    const old = this.#without.get(key)
    if (old) return old
    const found = this.#found(away(this.#state, [this.#who]), id, full)
    this.#without.set(key, found)
    return found
  }
  #boons(here: GameState, who: string, friends: string[], full: boolean): Boon[] {
    if (friends.length === 0) return []
    const alone = this.#found(away(here, friends), who, full)
    const gained = [...this.#found(here, who, full)].filter(([key, boon]) => better(boon, alone.get(key)))
    if (!full || gained.length === 0) return gained.map(([, boon]) => ({ ...boon, with: [] }))
    const each = friends.map((friend) => ({ friend, has: this.#found(away(here, friends.filter((f) => f !== friend)), who, true) }))
    return gained.map(([key, boon]) => ({ ...less(boon, alone.get(key)), with: each.filter(({ has }) => { const it = has.get(key); return it !== undefined && better(it, alone.get(key)) }).map(({ friend }) => friend) }))
  }
  /** Everything that works for somebody here and that could come from where others stand. */
  #found(state: GameState, who: string, full: boolean): Found {
    const found: Found = new Map()
    const content = this.#content
    look(state, content, (w) => {
      const put = (source: string, name: string, target: string | null, stat?: string, value = 0, dice?: string) => {
        const shared = `${source} `
        const key = found.has(shared) ? shared : `${source} ${target ?? ''}`
        if (!found.has(key)) found.set(key, { who, target, source, name, text: content.has(source) && source.startsWith('feature.') ? (content.feature(source).text ?? null) : null, bonuses: [] })
        const { bonuses } = found.get(key)!
        if (stat && value !== 0 && !bonuses.some((b) => b.stat === stat)) bonuses.push({ stat, value, ...(dice ? { dice } : {}) })
      }
      for (const { feature, owner, zone } of w.actives(who)) if (owner !== who && zone === null && !onlyFlanking(feature)) put(feature.id, feature.name, null)
      for (const stat of WATCHED) for (const part of w.stat(who, stat, { tags: stat === 'ac' ? ['attack', 'melee'] : [] }).parts) if (part.counts) put(idOf(part.source), part.label, null, stat, part.value)
      const weapon = who === this.#who && this.#weapon ? this.#weapon : mainWeapon(w, who)
      if (!w.rule(who, 'can-act') || !w.rule(who, 'can-attack')) return
      for (const target of w.present()) {
        if (target === who || !w.isUp(target) || w.isAlly(who, target) || canReach(w, who, target, weapon) !== null) continue
        const { parts, tags, profile: p } = previewAttack(w, { attacker: who, target, slot: { weapon, label: 'attack', penalty: 0, offHand: false } })
        for (const part of parts) if (part.counts) put(idOf(part.source), part.label, target, 'attack', part.value)
        for (const part of w.stat(who, 'damage.weapon', { tags, target, weapon: p.ref, ability: p.ability, strength: p.strength }).parts) if (part.counts) put(idOf(part.source), part.label, target, 'damage', part.value)
        if (full) for (const extra of extraDamage(state, content, w, who, target, p.ref, tags, p.types[0] ?? 'untyped')) put(`extra/${extra.label}`, extra.label, target, 'damage', extra.value, extra.dice)
      }
    })
    return found
  }
}

/** Dice that features add to a hit, such as a sneak attack. They are found by letting them roll. */
function extraDamage(state: GameState, content: Content, w: World, who: string, target: string, weapon: string, tags: string[], type: string): { label: string; value: number; dice?: string }[] {
  if (!w.actives(who).some((a) => a.feature.on['damage.building'] !== undefined)) return []
  const first = { amount: 1, type, label: '' } as DamagePart
  const { result, events } = unasked({ ...state, dice: hopedDice(state.creatures[who]!.side, 1, 1) }, content, (inside) => inside.emit('damage.building', { source: who, target, parts: [first], tags: [...tags], weapon, critical: false }).parts)
  return result.filter((part) => part.label !== '').map(({ label, amount }) => {
    const roll = events.flatMap((e) => (e.type === 'roll' && e.purpose === label ? [e] : []))[0]
    if (!roll) return { label, value: amount }
    const [count, sides] = [roll.results.length, Number(roll.die.slice(1))]
    const more = amount - roll.results.reduce((sum, n) => sum + n, 0)
    return { label, value: Math.floor((count * (sides + 1)) / 2) + more, dice: `${count}${roll.die}${more ? `${more > 0 ? '+' : ''}${more}` : ''}` }
  })
}

/** Without the number of the instance. */
const idOf = (source: string): string => (source.startsWith('feature.') ? source.split('/')[0]! : source)
type Known = Omit<Boon, 'with'>
/** What tells one gain from another. An aura that helps to hit is the same gain with and without an enemy in reach. */
const gainOf = ({ who, target, source, bonuses }: Known): string =>
  JSON.stringify([who, target, source, bonuses.filter((b) => target !== null || (b.stat !== 'attack' && b.stat !== 'damage')).map((b) => [b.stat, b.value])])
const needsFlanking = (when: When | undefined): boolean =>
  when !== undefined && (when['partner-has'] !== undefined || when.tag === 'flanking' || (when.all?.some(needsFlanking) ?? false) || (when.any !== undefined && when.any.length > 0 && when.any.every(needsFlanking)))
/** A feature that does nothing unless its bearer flanks. To have it is no gain yet: where they flank, the blow itself tells what it adds. */
function onlyFlanking({ when, modifiers, rules, reductions, actions, features, attacks, reactions, aura, on }: Feature): boolean {
  if (needsFlanking(when)) return true
  const parts = [...modifiers, ...rules, ...Object.values(on).flat()]
  return parts.length > 0 && aura === undefined && parts.every((part) => needsFlanking(part.when)) && reductions.length + actions.length + features.length + attacks.length + reactions.length === 0
}
const more = (boon: Known, old: Known | undefined) => boon.bonuses.map((b) => ({ ...b, value: b.value - (old?.bonuses.find((o) => o.stat === b.stat)?.value ?? 0) }))
/** Something new, or more of it. What friends spoil is said by the roll itself. */
const better = (boon: Known, old: Known | undefined): boolean => (old === undefined && (boon.source.startsWith('feature.') || boon.bonuses.some((b) => b.value > 0))) || more(boon, old).some((b) => b.value > 0)
/** Only what is more than before. */
const less = <T extends Known>(boon: T, old: Known | undefined): T => ({ ...boon, bonuses: more(boon, old).filter((b) => b.value !== 0) })

const moved = (state: GameState, positions: Record<string, Point>): GameState => ({ ...state, encounter: { ...state.encounter!, positions: { ...state.encounter!.positions, ...positions } } })
const away = (state: GameState, who: string[]): GameState => {
  const { positions } = state.encounter!
  return moved(state, Object.fromEntries(who.map((id, i) => [id, { ...positions[id]!, x: FAR * (i + 1), y: FAR }])))
}
