// A very simple mind: strike what is near, walk to what isn't, cast what hurts most, help who is badly hurt.
// It only knows chooseCommand() and decide(), so something better can take its place without touching anything else.
import {
  aimProblem, areaPreview, canReach, look, mainWeapon, optionsFor, parseDice, profile, space, threatenedSquares,
  type AnyCommand, type Content, type GameState, type Options, type Point, type Question, type SpellOption, type World,
} from '@fukuro/rules'

export function chooseCommand(state: GameState, actor: string, content: Content): AnyCommand {
  return look(state, content, (w) => think(w, actor))
}

/** Answers a question for a creature the AI plays. */
export function decide(question: Question, state: GameState, content: Content): string {
  const has = (id: string) => question.options.some((o) => o.id === id)
  if (question.kind === 'opportunity' && has('no')) {
    // Not worth it if it can hardly hit.
    return Number(question.about['chance'] ?? 100) >= 5 ? 'yes' : 'no'
  }
  if (has('yes')) return 'yes'
  // Among creatures: the one closest to falling.
  const creatures = question.options.filter((o) => state.creatures[o.id])
  if (creatures.length > 0) return look(state, content, (w) => creatures.map((o) => o.id).sort((a, b) => w.hp(a) - w.hp(b) || (a < b ? -1 : 1))[0]!)
  return question.options[0]!.id
}

interface Idea { command: AnyCommand; worth: number }

function think(w: World, actor: string): AnyCommand {
  const o = optionsFor(w, actor)
  const enemies = w.present().filter((id) => !w.isAlly(actor, id) && w.isUp(id))
  const endTurn: AnyCommand = { type: 'end-turn', actor }

  if (o.standUp === null) return { type: 'stand-up', actor }
  if (o.fullAttack.running && o.fullAttack.problem === null) {
    const again = continueAttack(w, actor, o)
    if (again) return again
  }
  const free = o.actions.find((a) => a.id === 'action.break-free' && a.problem === null)
  if (free) return { type: 'use', actor, action: free.id }
  if (o.turn.standard >= 1) {
    const ideas = [...castIdeas(w, actor, o, enemies), ...useIdeas(w, actor, o, enemies), ...attackIdeas(w, actor, o)]
    const best = ideas.filter((i) => i.worth > 0).sort((a, b) => b.worth - a.worth)[0]
    if (best) {
      const back = stepBack(w, actor, o, best)
      return back ?? best.command
    }
    const charge = o.charge.find((t) => t.problem === null)
    if (charge) return { type: 'charge', actor, target: charge.target }
  }
  // A caster who has just cast stays away from the blades.
  if (o.turn.standard < 1 && o.spells.some((s) => s.level > 0 && s.left > 0)) return endTurn
  return approach(w, actor, o, enemies) ?? endTurn
}

const average = (dice: string): number => {
  const { count, sides, bonus } = parseDice(dice)
  return (count * (sides + 1)) / 2 + bonus
}
/** Weak targets first, as long as the chance to hit is similar. Those who cannot act, sleepers above all, can wait. */
const appeal = (w: World, id: string): number => (w.rule(id, 'can-act') ? 1 : 0.4) * (1 + 1 / Math.max(1, w.hp(id)))

function weaponDamage(w: World, actor: string, target: string, weapon: string): number {
  const p = profile(w, actor, weapon)
  return p.dice === '0' ? 4 : average(p.dice) + w.stat(actor, 'damage.weapon', { tags: p.tags, target, weapon, ability: p.ability, strength: p.strength }).total
}
function continueAttack(w: World, actor: string, o: Options): AnyCommand | null {
  for (const [index, slot] of o.fullAttack.slots.entries()) {
    const targets = o.fullAttack.targets.filter((t) => w.isUp(t) && canReach(w, actor, t, slot.weapon) === null)
    if (targets.length > 0) return { type: 'full-attack', actor, target: targets.sort((a, b) => w.hp(a) - w.hp(b))[0]!, index }
  }
  return null
}
function attackIdeas(w: World, actor: string, o: Options): Idea[] {
  const ideas: Idea[] = []
  for (const attack of o.attacks) {
    if (attack.problem || attack.thrown) continue
    for (const { target, problem, chance } of attack.targets) {
      if (problem || !w.isUp(target)) continue
      const each = ((chance ?? 0) / 100) * Math.max(1, weaponDamage(w, actor, target, attack.weapon)) * appeal(w, target)
      ideas.push({ command: { type: 'attack', actor, target, weapon: attack.weapon }, worth: each })
      if (o.fullAttack.problem === null && !o.fullAttack.running && o.fullAttack.slots.length > 1 && o.fullAttack.slots[0]!.weapon === attack.weapon) {
        ideas.push({ command: { type: 'full-attack', actor, target }, worth: each * 1.6 })
      }
    }
  }
  return ideas
}

/** What an effect is worth when it lands, in hit points: only a rough guess from what the feature does. */
function grip(w: World, features: { feature: string }[]): number {
  let worth = 0
  for (const { feature } of features) {
    const { rules, modifiers } = w.content.feature(feature)
    if (rules.some((r) => r.rule === 'can-act' && r.set === false)) worth += 14
    else if (rules.some((r) => ['can-attack', 'can-move', 'single-action', 'move-only'].includes(r.rule))) worth += 7
    else worth += Math.min(4, modifiers.filter((m) => typeof m.value === 'number' && m.value < 0).length * 1.5)
  }
  return worth
}
function castIdeas(w: World, actor: string, o: Options, enemies: string[]): Idea[] {
  return o.spells.filter((s) => s.problem === null).flatMap((spell) => ideasFor(w, actor, spell, enemies, (aim) => ({
    type: 'cast', actor, book: spell.book, spell: spell.spell, level: spell.level, defensive: inDanger(w, actor), ...aim,
  }))).map((idea) => ({ ...idea, worth: idea.worth * (inDanger(w, actor) ? 0.7 : 1) }))
}
function useIdeas(w: World, actor: string, o: Options, enemies: string[]): Idea[] {
  return o.actions.filter((a) => a.problem === null && a.cost !== 'free' && a.toggled === null)
    .flatMap((action) => ideasFor(w, actor, { ...action, spell: action.id, casterLevel: w.stat(actor, 'level').total }, enemies, (aim) => ({ type: 'use', actor, action: action.id, ...aim })))
}
const inDanger = (w: World, actor: string): boolean => {
  const at = w.state.encounter!.positions[actor]!
  return threatenedSquares(w, actor).has(space.key(at.x, at.y))
}

function ideasFor(w: World, actor: string, option: Pick<SpellOption, 'spell' | 'kind' | 'targets' | 'count' | 'casterLevel' | 'range'>, enemies: string[], command: (aim: { targets?: string[]; at?: Point }) => AnyCommand): Idea[] {
  const action = w.content.action(option.spell)
  const value = (expr: number | string | undefined, fallback: number) => (expr === undefined ? fallback : w.value(expr, undefined, { casterLevel: option.casterLevel }, actor))
  const damage = action.damage.reduce((sum, d) => sum + (d.dice ? average(d.dice) * value(d.times, 1) : 0) + value(d.bonus, 0), 0)
  const pool = typeof action.params['feature'] === 'string' ? [{ feature: action.params['feature'] }] : []
  const harmful = [...action.apply.filter((a) => a.to === 'target'), ...pool]
  const odds = action.attack ? 0.7 : 1
  const hurt = (id: string): number => {
    const types = action.damage.map((d) => d.type)
    if (types.length > 0 && types.every((type) => w.rule(id, `immune.${type}`))) return 0
    const kept = harmful.filter((f) => !w.has(id, f.feature) && !w.content.feature(f.feature).tags.some((tag) => w.rule(id, `immune.${tag}`)))
    const descriptors = action.spell?.descriptors ?? []
    if (descriptors.some((d) => w.rule(id, `immune.${d}`))) return 0
    return odds * Math.min(damage * (action.save?.effect === 'half' ? 0.75 : 1), w.hp(id) + 2) + 0.5 * grip(w, kept) * (action.target.except.some((t) => w.is(id, t)) ? 0 : 1)
  }
  const offensive = damage > 0 || grip(w, harmful) > 0
  const allowed = option.targets.filter((t) => t.problem === null).map((t) => t.target)

  if (action.heal) {
    if (action.save && !action.save.harmless) return []
    const amount = average(action.heal.dice) * value(action.heal.times, 1) + value(action.heal.bonus, 0)
    return allowed.filter((id) => w.isAlly(actor, id) && !w.rule(id, 'heals-from-negative') && w.hp(id) < w.stat(id, 'hp').total * 0.4)
      .map((id) => ({ command: command({ targets: [id] }), worth: Math.min(amount, w.creature(id).damage) * (w.isUp(id) ? 1.2 : 2) }))
  }
  const ends = Array.isArray(action.params['features']) ? (action.params['features'] as string[]) : []
  if (ends.length > 0) {
    return allowed.filter((id) => w.isAlly(actor, id) && ends.some((f) => w.has(id, f))).map((id) => ({ command: command({ targets: [id] }), worth: 7 }))
  }
  if (!offensive) return []
  if (option.kind === 'creatures') {
    if (action.shots === undefined && option.count > 1) {
      const chosen = allowed.filter((id) => enemies.includes(id)).sort((a, b) => hurt(b) - hurt(a)).slice(0, option.count)
      return chosen.length > 0 ? [{ command: command({ targets: chosen }), worth: chosen.reduce((sum, id) => sum + hurt(id), 0) }] : []
    }
    return allowed.filter((id) => enemies.includes(id)).map((id) => ({ command: command({ targets: [id] }), worth: hurt(id) * (action.shots === undefined ? 1 : option.count) * appeal(w, id) }))
  }
  const judge = (at: Point | null): number => {
    const from = w.state.encounter!.positions[actor]!
    const squares = new Set(areaPreview(w, actor, option.spell, option.casterLevel, at ?? from).map((s) => space.key(s.x, s.y)))
    if (squares.size === 0) return 0
    // Friends weigh double, and those who are down could die from it.
    const friend = (id: string): number => (action.target.who === 'enemies' ? 0 : w.isUp(id) ? -2 * hurt(id) : damage > 0 ? -30 : -2)
    return w.present().filter((id) => !w.creature(id).dead && space.squaresOf(w, id).some((s) => squares.has(space.key(s.x, s.y))))
      .reduce((sum, id) => sum + (enemies.includes(id) ? hurt(id) : w.isAlly(actor, id) ? friend(id) : 0), 0)
  }
  if (option.kind === 'self') return action.target.kind === 'burst' ? [{ command: command({}), worth: judge(null) }] : []
  const places = enemies.flatMap((id) => {
    const at = w.state.encounter!.positions[id]!
    return [[0, 0], [1, 0], [0, 1], [1, 1], [-1, -1], [2, 2]].map(([dx, dy]) => ({ x: at.x + dx!, y: at.y + dy!, elevation: 0 }))
  }).filter((at) => aimProblem(w, { actor, action, casterLevel: option.casterLevel }, { at }) === null)
  return places.map((at) => ({ command: command({ at }), worth: judge(at) }))
}

/** Archers and casters next to an enemy step away before they act. */
function stepBack(w: World, actor: string, o: Options, best: Idea): AnyCommand | null {
  const shooting = best.command.type === 'cast' || ((best.command.type === 'attack' || best.command.type === 'full-attack') && profile(w, actor, mainWeapon(w, actor)).ranged)
  if (!shooting || o.steps.length === 0 || !inDanger(w, actor)) return null
  const threatened = threatenedSquares(w, actor)
  const safe = o.steps.find((s) => space.squaresAt(s, space.sideOf(w, actor)).every((q) => !threatened.has(space.key(q.x, q.y))))
  return safe ? { type: 'step', actor, to: safe } : null
}

function approach(w: World, actor: string, o: Options, enemies: string[]): AnyCommand | null {
  if (o.moves.length === 0 || enemies.length === 0 || o.turn.moved) return null
  const p = profile(w, actor, mainWeapon(w, actor))
  const side = space.sideOf(w, actor)
  const m = space.map(w)
  const reaches = (at: Point): boolean => {
    const from = space.squaresAt(at, side)
    return enemies.some((id) => {
      const to = space.squaresOf(w, id)
      if (p.ranged) return space.distanceOf(from, to) <= p.range * 2 && space.hasLine(m, from, to)
      const reach = p.reach ?? { min: 0, max: w.stat(actor, 'reach').total }
      return space.withinReach(from, to, reach.max) && !(reach.min > 0 && space.isAdjacent(from, to))
    })
  }
  if (enemies.some((id) => canReach(w, actor, id, mainWeapon(w, actor)) === null)) return null
  const near = o.moves.filter((move) => move.actions <= 1 && reaches(move.at)).sort((a, b) => Number(a.provokes) - Number(b.provokes) || a.cost - b.cost)[0]
  if (near) return { type: 'move', actor, path: near.path }
  // Too far for this turn: look for the way there and go as far as the legs carry.
  const goal = [...space.reachable(w, actor, 1000).values()].filter((r) => r.canStop && reaches(r.at)).sort((a, b) => a.cost - b.cost)[0]
  const stops = new Map(o.moves.map((move) => [space.key(move.at.x, move.at.y), move]))
  const along = goal ? [...goal.path].reverse().map((at) => stops.get(space.key(at.x, at.y))).find((move) => move !== undefined) : undefined
  if (along) return { type: 'move', actor, path: along.path }
  const start = w.state.encounter!.positions[actor]!
  const distance = (at: Point) => Math.min(...enemies.map((id) => space.distanceOf(space.squaresAt(at, side), space.squaresOf(w, id))))
  const closest = [...o.moves].sort((a, b) => distance(a.at) - distance(b.at) || a.cost - b.cost)[0]!
  return distance(closest.at) < distance(start) ? { type: 'move', actor, path: closest.path } : null
}
