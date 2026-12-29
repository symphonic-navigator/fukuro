// What helps with a roll in a conversation: spells, abilities and things of the party. Nobody keeps a list of them. Each is done once on a copy, and whatever makes the bonus grow helps.
// Recipe: docs/cookbook/help-with-a-roll.md.
import { checkKind, execute, isHarmful, look, onlyInFight, type Action, type Command, type Content, type GameState, type Instance, type Total } from '@fukuro/rules'
import { chanceOf, type CheckRequest, type Help, type Helps } from '@fukuro/story'
import { activeParty } from './party.ts'
import { doDeed, type DeedDeps } from './deeds.ts'
import { kit, type Ability } from './kit.ts'
import type { RunSettings } from './run.ts'
import { characterOf, commandOf, numbersOf, type StoryWorld } from './story.ts'

type Check = Pick<CheckRequest, 'skill' | 'dc' | 'tags' | 'roller' | 'against'> & Partial<CheckRequest>
interface Way { id: string; who: string; ability: Ability; action: Action; tags: string[]; cost: Help['cost']; level: number; gold: number }

// ---- what there is ----

const tagsOf = ({ group }: Ability, action: Action): string[] => [...new Set([...(group === 'spell' ? ['magic', 'spell'] : group === 'device' ? ['magic', 'device'] : [group === 'potion' ? 'potion' : 'ability']), ...(action.spell && group !== 'potion' ? [action.spell.school, ...action.spell.descriptors] : []), ...action.tags])]
/** Numbers that no check ever asks for. An effect with nothing but these needs no trying out. Everything else does, above all what has code of its own. */
const ELSEWHERE = /^(attack|damage|ac|save|speed|hp|initiative|resource)(\.|$)/
const mayMatter = (action: Action, content: Content): boolean => action.handler !== undefined || action.apply.some(({ feature: id }) => {
  const f = content.feature(id)
  return f.features.length + f.rules.length > 0 || f.aura !== undefined || Object.keys(f.on).some((moment) => !moment.startsWith('attack')) || f.modifiers.some((m) => !ELSEWHERE.test(m.stat))
})
/** Everything somebody here could do for the one who rolls. Whether it helps is not said yet. */
function waysTo(world: StoryWorld, content: Content, roller: string, kits: Map<string, Ability[]>): Way[] {
  return activeParty(world.game).filter((who) => world.places[who]).flatMap((who) => kitOf(world, content, who, kits).flatMap((ability): Way[] => {
    const { group, shortcut, action: name, problem } = ability
    // Many at once are no single help: each of them is there by itself.
    if (shortcut.kind === 'order') return []
    if (name === null || problem !== null || !['spell', 'ability', 'potion', 'device'].includes(group)) return []
    const action = content.action(name)
    // What is rolled for promises nothing.
    if (action.heal || action.damage.length > 0 || action.attack) return []
    const alone = group === 'potion' || action.target.kind === 'self'
    if ((alone && who !== roller) || action.toggle || onlyInFight(action) !== null || isHarmful(action) || !mayMatter(action, content)) return []
    const item = group === 'potion' || group === 'device'
    const gold = item && 'base' in shortcut ? content.item(shortcut.base).price ?? 0 : 0
    return [{ id: `${characterOf(world, who)} ${ability.key}`, who, ability, action, tags: tagsOf(ability, action), cost: item ? 'used' : ability.left === null ? 'free' : 'rest', level: ability.spell?.level ?? 0, gold }]
  }))
}

function kitOf(world: StoryWorld, content: Content, who: string, kits: Map<string, Ability[]>): Ability[] {
  const known = kits.get(who) ?? kit(world.game, content, who)
  kits.set(who, known)
  return known
}

// ---- trying it out ----

/** What makes two worlds the same for whoever helps. A world is never changed in place, so whatever was found out stays true, also for the next one, if only the story has gone on. */
type Same = Pick<StoryWorld, 'creatures' | 'places' | 'rounds'>
const isSame = (a: Same, b: Same) => a.creatures === b.creatures && a.places === b.places && a.rounds === b.rounds
/** Small answers. Whoever tries out a whole story comes back to the same world again and again, each time as another copy. So a world is known by what is in it. */
interface Answers extends Same { given: Map<string, string[]>; totals: Map<string, number | null> }
interface Memory { byGame: WeakMap<GameState, Answers[]>; byText: Map<string, Pick<Answers, 'given' | 'totals'>> }
const memories = new WeakMap<Content, Memory>()
const REMEMBERED = 200
function answersOf({ game, creatures, places, rounds }: StoryWorld, content: Content): Answers {
  const { byGame: answers, byText } = memories.get(content) ?? { byGame: new WeakMap(), byText: new Map() }
  memories.set(content, { byGame: answers, byText })
  const all = answers.get(game) ?? []
  answers.set(game, all)
  const old = all.find((one) => isSame(one, { creatures, places, rounds }))
  if (old) return old
  const text = JSON.stringify([game, creatures, places, rounds])
  const known = byText.get(text) ?? { given: new Map(), totals: new Map() }
  // Whatever was asked for last goes to the end, and the first one is forgotten.
  byText.delete(text)
  byText.set(text, known)
  if (byText.size > REMEMBERED) byText.delete(byText.keys().next().value!)
  const it = { creatures, places, rounds, ...known }
  all.push(it)
  return it
}
/** Copies of the world and all that was worked out with them. They are large, so only the last few stay. */
interface Known extends Same { game: GameState; content: Content; kits: Map<string, Ability[]>; ways: Map<string, Way[]>; after: Map<string, StoryWorld | string>; helps: Map<string, Helps> }
const KEPT = 6
const recent: Known[] = []
function knownOf({ game, creatures, places, rounds }: StoryWorld, content: Content): Known {
  const at = recent.findIndex((one) => one.game === game && one.content === content && isSame(one, { creatures, places, rounds }))
  const it = at < 0 ? { game, content, creatures, places, rounds, kits: new Map(), ways: new Map(), after: new Map(), helps: new Map() } : recent.splice(at, 1)[0]!
  recent.unshift(it)
  recent.length = Math.min(recent.length, KEPT)
  return it
}
/** Who talks together stands together, also where no scene says who stands where. */
function gathered(world: StoryWorld): StoryWorld {
  const lost = activeParty(world.game).filter((id) => !world.places[id])
  if (lost.length === 0 || Object.keys(world.places).length > 0) return world
  return { ...world, places: Object.fromEntries(lost.map((id) => [id, { layer: 0, x: 0, y: 0, height: 0, facing: 0 }])) }
}
interface Bench { world: StoryWorld; deps: DeedDeps; roller: string; ways: Way[]; known: Known }
function benchFor(world: StoryWorld, content: Content, prepare: RunSettings['prepare'] | undefined, roller: string): Bench {
  const known = knownOf(world, content)
  const near = gathered(world)
  const ways = known.ways.get(roller) ?? waysTo(near, content, roller, known.kits)
  known.ways.set(roller, ways)
  return { world: near, deps: { content, ...(prepare ? { settings: { prepare } } : {}) }, roller, ways, known }
}
/** The world after these deeds, one after the other, or why it cannot be. What a die has a say in is no help: nobody can promise it. */
function after({ world, deps, roller, known }: Bench, ways: readonly Way[]): StoryWorld | string {
  if (ways.length === 0) return world
  const key = JSON.stringify([roller, ...ways.map((w) => w.id)])
  const old = known.after.get(key)
  if (old !== undefined) return old
  const last = ways.at(-1)!
  const before = after({ world, deps, roller, known } as Bench, ways.slice(0, -1))
  const did = typeof before === 'string' ? before : done(before, deps, last, roller, ways.length === 1)
  known.after.set(key, did)
  return did
}
/** `first`: nothing has been done yet, so what is known about the ability still holds. */
function done(before: StoryWorld, deps: DeedDeps, { who, ability }: Way, roller: string, first = false): StoryWorld | string {
  const did = doDeed(before, deps, who, ability.shortcut, [roller], first ? ability : undefined)
  if (!did.ok) return `${before.game.creatures[who]!.name}: ${ability.name} ${did.because}.`
  return JSON.stringify(did.world.game.dice) === JSON.stringify(before.game.dice) ? did.world : `Nobody knows whether ${ability.name} works.`
}

// ---- what helps ----

const roundsOf = ({ ends }: Instance, clock: number): number => Math.min(Infinity, ...ends.map((e) => (e.on === 'rounds' ? e.left : e.on === 'clock' ? e.at - clock : Infinity)))
const spanOf = (rounds: number): string => {
  const [many, unit] = rounds >= 600 ? [Math.floor(rounds / 600), 'hour'] : rounds >= 10 ? [Math.floor(rounds / 10), 'minute'] : [rounds, 'round']
  return `for ${many} ${unit}${many === 1 ? '' : 's'}`
}
/** Rolls once on the copy to see whether it is still there. */
function lastsFor(bench: Bench, check: Check, way: Way): string {
  const { world, deps: { content }, roller } = bench
  const helped = after(bench, [way])
  if (typeof helped === 'string') return ''
  const fresh = Object.values(helped.game.instances).filter((it) => it.bearer.kind === 'creature' && it.bearer.id === roller && JSON.stringify(world.game.instances[it.id]) !== JSON.stringify(it))
  if (fresh.length === 0) return ''
  const rolled = execute(helped.game, commandOf(world, check), content)
  const left = rolled.status === 'rejected' ? fresh : fresh.filter((it) => rolled.state.instances[it.id])
  if (left.length === 0) return 'for this roll'
  const rounds = Math.min(...left.map((it) => roundsOf(it, helped.game.clock)))
  return rounds === Infinity ? (left.some((it) => it.ends.some((e) => e.on === 'rest')) ? 'until the next night' : 'for good') : spanOf(rounds)
}
/** It takes something away as well: a number of its own that is below zero, or a condition. */
function badSide(bench: Bench, way: Way): boolean {
  const { world, deps: { content }, roller } = bench
  const helped = after(bench, [way])
  if (typeof helped === 'string') return false
  return look(helped.game, content, (w) => Object.values(helped.game.instances).some((it) => {
    if (it.bearer.kind !== 'creature' || it.bearer.id !== roller || world.game.instances[it.id]) return false
    const feature = content.feature(it.feature)
    return feature.kind === 'condition' || feature.modifiers.some((m) => (typeof m.value === 'number' ? m.value : w.stat(roller, m.stat).parts.filter((p) => p.source.split('/')[0] === it.feature).reduce((sum, p) => sum + p.value, 0)) < 0)
  }))
}
const ORDER = { free: 0, rest: 1, used: 2 }
/** Nothing at all before what a night brings back, and that before what is gone for good. Then the lower spell, the cheaper thing, and whoever has more left. */
const cheaper = (a: Way, b: Way): number => ORDER[a.cost] - ORDER[b.cost] || a.level - b.level || a.gold - b.gold || (b.ability.left ?? 0) - (a.ability.left ?? 0)
const priceOf = ({ cost, level, ability: { group } }: Way): string => (cost === 'free' ? '' : group === 'spell' ? `Level ${level} spell` : group === 'device' ? 'One use' : group === 'potion' ? 'Used up' : 'One use')

const NOTHING: Helps = { given: [], offers: [], best: [], most: [] }
/** What helps with this check. `with` says what is chosen already: what that needs is not there twice. */
export function helpsWith(world: StoryWorld, content: Content, check: Check, prepare?: RunSettings['prepare']): Helps {
  const roller = rollerOf(world, check)
  if (check.help === 'none' || !world.game.creatures[roller] || !checkKind(content, check.skill)) return NOTHING
  const key = JSON.stringify([check.skill, check.dc, check.tags, roller, check.against, check.with ?? [], check.notices ?? [], check.one, check.twenty, prepare?.long])
  const { helps } = knownOf(world, content)
  const found = helps.get(key) ?? findHelps(world, content, check, roller, prepare).helps!
  helps.set(key, found)
  return found
}
/** What costs nothing alone. Every option with a roll asks for it, for everybody who could roll, so it has to be quick. */
function givenFor(world: StoryWorld, content: Content, check: Check, roller: string, prepare?: RunSettings['prepare']): string[] {
  if (!world.game.creatures[roller] || !checkKind(content, check.skill)) return []
  const key = JSON.stringify([check.skill, check.tags, roller, check.against, check.notices ?? [], prepare?.long])
  const { given } = answersOf(world, content)
  const found = given.get(key) ?? findHelps(world, content, check, roller, prepare, true).given
  given.set(key, found)
  return found
}
const rollerOf = (world: StoryWorld, check: Check): string => (commandOf(world, check) as Command & { actor: string }).actor

function findHelps(world: StoryWorld, content: Content, check: Check, roller: string, prepare?: RunSettings['prepare'], onlyFree = false): { given: string[]; helps: Helps | null } {
  const bench = benchFor(world, content, prepare, roller)
  const command = commandOf(world, check)
  const bonusIn = (game: GameState) => numbersOf(command, game, content).total
  const bonus = (list: readonly Way[]): number | null => { const it = after(bench, list); return typeof it === 'string' ? null : bonusIn(it.game) }
  const bare = bonusIn(world.game)
  const gains = new Map<Way, number>()
  for (const way of bench.ways) { if (onlyFree && way.cost !== 'free') continue; const it = bonus([way]); if (it !== null && it > bare) gains.set(way, it - bare) }
  const gain = (way: Way) => gains.get(way)!
  const noticed = (way: Way) => (check.notices ?? []).some((t) => way.tags.includes(t))
  const bad = new Map([...gains.keys()].map((way) => [way, badSide(bench, way)]))
  const open = (way: Way) => !noticed(way) && !bad.get(way)
  // Only one of them would count. What it costs must not get in the way of the answer, so the second one finds everything as it was.
  const alike = (a: Way, b: Way): boolean => {
    if (a.action.id === b.action.id) return true
    const first = after(bench, [a]) as StoryWorld
    const { creatures, items, containers } = bench.world.game
    const both = done({ ...first, game: { ...first.game, creatures, items, containers } }, bench.deps, b, roller)
    return typeof both !== 'string' && bonusIn(both.game) - bare <= Math.max(gain(a), gain(b))
  }
  const sorted = [...gains.keys()].sort((a, b) => gain(b) - gain(a) || Number(!open(a)) - Number(!open(b)) || cheaper(a, b))
  const kindsOf = (list: readonly Way[]) => list.reduce<Way[][]>((all, way) => { const kind = all.find(([first]) => alike(first!, way)); if (kind) kind.push(way); else all.push([way]); return all }, [])
  const given = kindsOf(sorted.filter((w) => w.cost === 'free' && open(w))).map(([first]) => first!)
  if (onlyFree) return { given: given.map((w) => w.id), helps: null }
  const kinds = kindsOf(sorted)
  const chosen = (check.with ?? []).flatMap((id) => sorted.find((w) => w.id === id && !given.includes(w)) ?? [])
  const works = (list: readonly Way[]) => typeof after(bench, [...given, ...list]) !== 'string'
  /** What can be offered of a kind beside these others: the first that can still be done. */
  const offer = (kind: readonly Way[], beside: readonly Way[], wanted: (w: Way) => boolean = () => true) => {
    const others = beside.filter((w) => !kind.includes(w))
    return given.includes(kind[0]!) ? undefined : kind.find((w) => !given.includes(w) && wanted(w) && works([...others, w]))
  }
  const chance = (list: readonly Way[]) => { const it = bonus([...given, ...list]); return it === null ? 0 : chanceOf({ dc: check.dc, one: check.one ?? false, twenty: check.twenty ?? false }, it) }
  const every = (wanted?: (w: Way) => boolean) => kinds.reduce<Way[]>((on, kind) => { const it = offer(kind, on, wanted); return it ? [...on, it] : on }, [])
  let best = every(open)
  // What turned out to be needless is left out again, the dearest first.
  for (const way of [...best].sort((a, b) => cheaper(b, a))) { const less = best.filter((w) => w !== way); if (chance(less) >= chance(best)) best = less }

  const show = (way: Way, kind: readonly Way[] = [way]): Help => ({
    id: way.id, name: way.ability.name, text: way.ability.text, by: way.ability.group === 'potion' ? null : characterOf(world, way.who), gain: gain(way), cost: way.cost, price: priceOf(way), left: way.ability.left, lasts: lastsFor(bench, check, way),
    tags: way.tags, noticed: noticed(way), drawback: bad.get(way)!, others: kind.filter((w) => w !== way).map((w) => ({ name: w.ability.name, by: w.ability.group === 'potion' ? null : characterOf(world, w.who), gain: gain(w) })),
  })
  // The order never depends on what is chosen, so nothing jumps under the thumb.
  const offers = kinds.flatMap((kind) => { const it = kind.find((w) => chosen.includes(w)) ?? offer(kind, chosen); return it ? [{ it, kind }] : [] }).sort((a, b) => Number(!open(a.kind[0]!)) - Number(!open(b.kind[0]!)) || cheaper(a.kind[0]!, b.kind[0]!) || gain(b.kind[0]!) - gain(a.kind[0]!))
  return { given: given.map((w) => w.id), helps: { given: given.map((w) => show(w)), offers: offers.map(({ it, kind }) => show(it, kind)), best: best.map((w) => w.id), most: every().map((w) => w.id) } }
}

/** The world with everything done that is given or chosen, before the die falls. Or why not. */
export function helped(world: StoryWorld, content: Content, check: Check, prepare?: RunSettings['prepare']): { world: StoryWorld; names: string[]; noticed: boolean } | string {
  const roller = rollerOf(world, check)
  const bench = benchFor(world, content, prepare, roller)
  const wanted = check.help === 'none' ? [] : [...givenFor(world, content, check, roller, prepare), ...(check.with ?? [])]
  const ways: Way[] = []
  for (const id of new Set(wanted)) {
    const way = bench.ways.find((w) => w.id === id)
    if (!way) return 'What was meant to help is not there any more.'
    ways.push(way)
  }
  const then = after(bench, ways)
  if (typeof then === 'string') return then
  return { world: ways.length === 0 ? world : { ...world, game: then.game, rounds: then.rounds }, names: ways.map((w) => w.ability.name), noticed: ways.some((w) => (check.notices ?? []).some((t) => w.tags.includes(t))) }
}
/** The bonus of a check with everything that is given or chosen. Null: it cannot all be done. */
export function totalWithHelp(world: StoryWorld, content: Content, check: Check, prepare?: RunSettings['prepare']): number | null {
  const { totals } = answersOf(world, content)
  const key = JSON.stringify([check.skill, check.tags, check.roller, check.against, check.help, check.with ?? [], check.notices ?? [], prepare?.long])
  const known = totals.get(key)
  if (known !== undefined) return known
  const then = helped(world, content, check, prepare)
  const total = typeof then === 'string' ? null : numbersOf(commandOf(world, check), then.world.game, content).total
  totals.set(key, total)
  return total
}
/** What the bonus of a check is made of with this help, for whoever wants to show it. */
export function partsWithHelp(world: StoryWorld, content: Content, check: Check, prepare?: RunSettings['prepare']): Total {
  const then = helped(world, content, check, prepare)
  return numbersOf(commandOf(world, check), (typeof then === 'string' ? world : then.world).game, content)
}
