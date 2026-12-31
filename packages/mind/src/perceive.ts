// What somebody notices, and how it becomes the picture they think with. This is the only place that reads the truth.
import { change, FeatureSchema, look, seededDice, sees, space, withoutHidden, type Content, type Feature, type GameEvent, type GameState, type ItemState, type Point, type World } from '@fukuro/rules'
import { type Health, type Known, type MindState } from './state.ts'
import type { Dials } from './dials.ts'

/** How far one hears where somebody fights, in feet, and how far a call carries. */
export const EARSHOT = 60

export function healthOf(w: World, id: string): Health {
  if (!w.isUp(id)) return 'down'
  const share = w.hp(id) / Math.max(1, w.stat(id, 'hp').total)
  return share >= 1 ? 'unhurt' : share > 0.5 ? 'hurt' : share > 0.25 ? 'bleeding' : 'staggering'
}
/** Does it really have this creature before its eyes? */
export function spots(w: World, me: string, other: string): boolean {
  if (!w.state.encounter?.positions[other] || !sees(w, me, other)) return false
  if (space.lightOn(w, other) === 'dark' && w.distance(me, other) > Math.max(10, Number(w.rule(me, 'darkvision')))) return false
  return space.hasLine(space.map(w), space.squaresOf(w, me), space.squaresOf(w, other))
}
const stranger = (at: Point | null, round: number): Known => ({ at, round, by: 'sight', health: 'unhurt', lost: 0, ac: [0, 99], dealt: 0, blows: 0, casts: false, heals: false })
export const knownOf = (mind: MindState, id: string, round: number): Known => (mind.known[id] ??= stranger(null, round))

/** Looks around once. `talks` says who tells whom what they see, `sworn` whose eyes count as its own. */
export function perceive(w: World, me: string, mind: MindState, talks: (id: string) => boolean, sworn: readonly string[] = []): void {
  const encounter = w.state.encounter!
  const { round, positions } = encounter
  const others = w.present().filter((id) => id !== me && !w.isOwn(id, me))
  for (const id of Object.keys(mind.known)) if (!positions[id] || w.creature(id).dead) delete mind.known[id]
  const friends = others.length === 0 ? [] : [...new Set([...sworn, ...(talks(me) ? w.present().filter((id) => id !== me && w.isOwn(id, me) && w.isUp(id) && w.distance(me, id) <= EARSHOT && talks(id)) : [])])]
  for (const id of others) {
    if (w.creature(id).dead) continue
    const seen = spots(w, me, id)
    const by = seen ? 'sight' : w.distance(me, id) <= EARSHOT && !w.rule(id, 'invisible') ? 'sound' : friends.some((f) => spots(w, f, id)) ? 'word' : null
    if (by !== null) {
      const known = knownOf(mind, id, round)
      Object.assign(known, { at: { ...positions[id]! }, round, by })
      if (by !== 'sound') known.health = healthOf(w, id)
      continue
    }
    const known = mind.known[id]
    if (!known?.at) continue
    // It looks where it saw them last. Nobody there: it does not know where they are.
    const { at } = known
    if (space.hasLine(space.map(w), space.squaresOf(w, me), [at]) && space.distanceOf(space.map(w), space.squaresOf(w, me), [at]) <= 30) known.at = null
  }
}

/** Learns from what has just happened, as far as it saw it. Says which lessons are new. */
export function learn(w: World, me: string, mind: MindState, events: readonly GameEvent[]): { target: string; about: string }[] {
  const round = w.state.encounter?.round ?? 0
  const news: { target: string; about: string }[] = []
  const enemy = (id: string) => id !== me && w.state.creatures[id] !== undefined && !w.isOwn(id, me)
  const sight = new Map<string, boolean>()
  const watches = (id: string) => { let s = sight.get(id); if (s === undefined) sight.set(id, (s = spots(w, me, id))); return s }
  const lesson = (target: string, about: string, worked: number, failed: number) => {
    const list = (mind.learned[target] ??= [])
    let line = list.find((l) => l.about === about)
    if (!line) list.push((line = { about, worked: 0, failed: 0, round }))
    if (failed > 0.5 && line.failed <= 0.5) news.push({ target, about })
    // What works again has never been different, as far as one can tell.
    if (worked > 0.5) line.failed = 0
    line.worked += worked; line.failed += failed; line.round = round
  }
  const saved = new Set<string>()
  const struck = new Set<string>()
  for (const e of events) {
    if (e.type === 'attack' && enemy(e.target) && watches(e.target) && !e.touch) {
      const known = knownOf(mind, e.target, round)
      // Whoever sees the blow glance off knows how well it was aimed.
      if (e.outcome === 'miss' && e.natural !== 1) known.ac[0] = Math.max(known.ac[0], e.total + 1)
      else if ((e.outcome === 'hit' || e.outcome === 'critical') && e.natural !== 20) known.ac[1] = Math.min(known.ac[1], e.total)
      if (known.ac[0] > known.ac[1]) known.ac = [Math.min(...known.ac), Math.max(...known.ac)]
    } else if (e.type === 'attack' && enemy(e.attacker) && watches(e.attacker) && !struck.has(e.attacker)) {
      struck.add(e.attacker)
      knownOf(mind, e.attacker, round).blows++
    } else if (e.type === 'save' && e.success) saved.add(e.saver)
    else if (e.type === 'damage') {
      if (enemy(e.source) && !enemy(e.target) && watches(e.source)) {
        const known = knownOf(mind, e.source, round)
        known.dealt += e.taken
        if (!struck.has(e.source)) { struck.add(e.source); known.blows++ }
      }
      if (!enemy(e.target) || !watches(e.target)) continue
      knownOf(mind, e.target, round).lost += e.taken
      for (const part of e.parts) {
        // To dodge is not to be immune.
        if (part.rolled <= 0 || (saved.has(e.target) && part.taken < part.rolled)) continue
        const share = Math.min(1, part.taken / part.rolled)
        lesson(e.target, part.type, share, 1 - share)
      }
    } else if (e.type === 'immune' && enemy(e.target) && watches(e.target)) lesson(e.target, e.to, 0, 1)
    else if (e.type === 'resisted' && enemy(e.target) && watches(e.target)) lesson(e.target, 'spell', 0, 0.4)
    else if (e.type === 'heal' && enemy(e.source) && watches(e.source)) {
      const known = knownOf(mind, e.source, round)
      known.heals = true
      if (enemy(e.target)) { const other = knownOf(mind, e.target, round); other.lost = Math.max(0, other.lost - e.amount) }
    } else if (e.type === 'cast' && enemy(e.caster) && watches(e.caster)) knownOf(mind, e.caster, round).casts = true
  }
  return news
}
/** How much it still believes in something working on somebody: 1 is no doubt, 0 is never again. */
export function trust(mind: MindState, target: string, abouts: readonly string[], dials: Dials, round: number): number {
  let trust = 1
  for (const { about, worked, failed, round: when } of mind.learned[target] ?? []) {
    if (failed <= 0 || !abouts.includes(about)) continue
    const sure = Math.min(1, dials.learning * 1.25 * Math.max(1, failed) * (failed / (failed + worked)))
    // Spells run out. After some rounds it is worth another try, for those who think of it.
    const old = Math.max(0, round - when - 4) * 0.15 * dials.foresight
    trust = Math.min(trust, 1 - Math.max(0, sure - old))
  }
  return trust
}

/** What an enemy is taken for. */
export interface Guess { hp: number; full: number; ac: number; perRound: number; level: number }
export interface Imagined { state: GameState; content: Content; /** What it takes strangers for. `content` knows them already. */ looks: Feature[]; guess: Record<string, Guess> }

const HEALTH_SHARE: Record<Health, number> = { unhurt: 1, hurt: 0.75, bleeding: 0.4, staggering: 0.15, down: 0 }
/** What a creature of this level does in a usual round, in hit points. Points are shares of this. */
export const usual = (level: number): number => 2 + 2 * Math.max(1, level)

/**
 * The state somebody believes in. The own side is as it is. Of all others only what can be seen is left:
 * their looks, what they carry in their hands, what has visibly befallen them. The rest are guesses.
 */
export function imagine(truth: GameState, content: Content, me: string, mind: MindState): Imagined {
  const guess: Record<string, Guess> = {}
  const looks = new Map<string, Feature>()
  const encounter = truth.encounter!
  // Whoever fights for somebody else counts as one of theirs, and in this picture simply is.
  const sides = look(truth, content, (w) => Object.fromEntries(Object.keys(truth.creatures).map((id) => [id, w.sideOf(id)])))
  const side = sides[me]!
  const known = (id: string) => sides[id] === side || mind.known[id]?.at
  const here = Object.keys(encounter.positions).filter((id) => known(id) && !truth.creatures[id]!.dead)
  const strangers = new Set(here.filter((id) => sides[id] !== side))
  const creatures = Object.fromEntries(Object.entries(truth.creatures).filter(([id, c]) => here.includes(id) || (sides[id] === side && c.link)).map(([id, c]) => [id, c.side === sides[id] ? c : { ...c, side: sides[id]! }]))
  // What was hidden from this side is not in its picture. For the rest it needs no secrets.
  const { zones, instances } = withoutHidden(truth, side)
  const thin: GameState = {
    ...truth, zones, creatures, secrets: {}, party: [], containers: {}, pending: null, dice: seededDice(1),
    items: Object.fromEntries(Object.entries(truth.items).flatMap(([id, i]): [string, ItemState][] => {
      if ((i.where.at !== 'worn' && i.where.at !== 'carried') || !creatures[i.where.creature]) return []
      if (!strangers.has(i.where.creature)) return [[id, i]]
      return i.where.at === 'worn' ? [[id, { ...i, name: null, enhancement: 0, properties: [], masterwork: false }]] : []
    })),
    encounter: {
      ...encounter, ready: {}, coming: [],
      fixtures: Object.fromEntries(Object.entries(encounter.fixtures).filter(([, thing]) => thing.sides === null || thing.sides.includes(side))),
      // Whoever it doesn't know of is in none of the lists either.
      ...Object.fromEntries((['turns', 'opportunities', 'casting'] as const).map((k) => [k, Object.fromEntries(Object.entries(encounter[k]).filter(([id]) => here.includes(id)))])),
      ...Object.fromEntries((['unaware', 'acted', 'delaying', 'waiting', 'ended', 'gone'] as const).map((k) => [k, encounter[k].filter((id) => here.includes(id))])), positions: Object.fromEntries(here.map((id) => [id, strangers.has(id) ? { ...mind.known[id]!.at! } : encounter.positions[id]!])),
      order: encounter.order.filter((e) => here.includes(e.creature)), current: Math.max(0, encounter.order.filter((e) => here.includes(e.creature)).findIndex((e) => e.creature === me)),
    },
  }
  thin.instances = Object.fromEntries(Object.entries(instances).filter(([, i]) => {
    if (i.bearer.kind === 'item') return thin.items[i.bearer.id] !== undefined && !strangers.has((thin.items[i.bearer.id]!.where as { creature: string }).creature)
    if (i.bearer.kind !== 'creature' || !strangers.has(i.bearer.id)) return i.bearer.kind === 'zone' || creatures[i.bearer.id] !== undefined
    const c = truth.creatures[i.bearer.id]!
    // Everybody knows what a wolf is. What has befallen somebody can be seen, and what the own side has done to them.
    if (i.source === 'build') return c.definition !== null && content.creature(c.definition).features.some((f) => f.split(':')[0] === i.feature)
    return content.feature(i.feature).kind === 'condition' || sides[i.source] === side
  }))
  // How strong a stranger may be: somebody about as good as oneself, as long as nothing else has shown.
  const mine = Math.max(1, look(truth, content, (w) => w.stat(me, 'level').total))
  for (const id of strangers) {
    const c = truth.creatures[id]!
    const lore = c.definition ? content.creature(c.definition) : null
    const kept = mind.known[id]!
    const worn = Object.values(thin.items).filter((i) => i.where.at === 'worn' && i.where.creature === id).map((i) => content.item(i.base))
    const armor = worn.find((i) => i.armor && i.armor.kind !== 'shield')?.armor?.kind
    const level = lore ? Math.max(0.5, lore.cr) : mine
    const con = lore ? Math.floor(((lore.scores.con ?? 10) - 10) / 2) : 1
    const die = lore ? lore.hitDie / 2 + 0.5 : armor === 'heavy' || armor === 'medium' ? 6 : armor ? 5 : 4
    const share = HEALTH_SHARE[kept.health]
    let full = Math.max(3, (lore ? lore.hitDice : level) * (die + con) + 2)
    // It has lost that much and still stands.
    if (kept.lost > 0 && share < 1) full = Math.max(full, kept.lost / Math.max(0.15, 1 - share), kept.lost + 1)
    const seen = kept.blows > 0 ? kept.dealt / kept.blows : null
    const expected = usual(level) * (worn.some((i) => i.weapon?.hands === 'two') ? 1.2 : 1) * (kept.casts || (!armor && !lore) ? 1.2 : 1)
    const perRound = seen === null ? expected : Math.min(expected * 1.8, (expected * 2 + seen * kept.blows) / (2 + kept.blows))
    creatures[id] = {
      ...c, side: sides[id]!, progressions: [], feats: [], skills: {}, resources: {}, spellbooks: {}, abilityDamage: {}, negativeLevels: 0, temporary: 0, policies: {}, reactions: {}, damage: 0,
      scores: lore ? { ...lore.scores } : { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 },
    }
    guess[id] = { hp: Math.max(kept.health === 'down' ? 0 : 1, full * share), full, ac: 10, perRound, level }
    const feature = `feature.guess-${id.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`
    const by = lore ? 0 : level
    looks.set(feature, FeatureSchema.parse({ id: feature, name: 'as it looks', kind: 'condition', modifiers: [
      { stat: 'attack', value: Math.round(by * 0.75) + (lore ? 0 : 1) }, { stat: 'damage.weapon', value: Math.round(by / 2) }, { stat: 'save.all', value: Math.round(by / 2) }, { stat: 'ac', value: Math.round(by / 3) },
    ] }))
    thin.instances[`guess ${id}`] = { id: `guess ${id}`, feature, bearer: { kind: 'creature', id }, source: 'build', ends: [], state: {} }
  }
  const more: Content = { ...content, has: (id) => looks.has(id) || content.has(id), feature: (id) => looks.get(id) ?? content.feature(id) }
  const state = change(thin, more, (w) => {
    for (const id of strangers) {
      const g = guess[id]!
      const [low, high] = mind.known[id]!.ac
      const plain = w.stat(id, 'ac').total
      g.ac = Math.min(high, Math.max(low, plain))
      looks.get(`feature.guess-${id.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`)!.modifiers.push({ stat: 'ac', value: g.ac - plain, type: 'untyped' })
      w.touch()
      w.creature(id).damage = w.stat(id, 'hp').total - Math.round(g.hp)
    }
  }).state
  return { state, content: more, looks: [...looks.values()], guess }
}
