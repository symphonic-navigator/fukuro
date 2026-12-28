// A very simple mind: strike what is near, walk to what isn't, cast what hurts most, help who is badly hurt.
// It only knows chooseCommand() and decide(), so something better can take its place without touching anything else.
import {
  aimProblem, areaPreview, canReach, fullAttack, hitChance, look, mainWeapon, optionsFor, outcomeFor, parseDice, previewAttack, profile, space, threatenedSquares,
  type AnyCommand, type Content, type GameState, type Options, type Point, type Question, type SpellOption, type World,
} from '@fukuro/rules'

export function chooseCommand(state: GameState, actor: string, content: Content): AnyCommand {
  return look(state, content, (w) => think(w, actor))
}

/** For a hero who is too far away to do anything: closer to the fight, and nothing else. */
export function runUp(state: GameState, actor: string, content: Content): AnyCommand {
  return look(state, content, (w) => {
    const o = optionsFor(w, actor)
    if (o.standUp === null) return { type: 'stand-up', actor }
    return approach(w, actor, o, w.present().filter((id) => !w.isAlly(actor, id) && w.isUp(id))) ?? { type: 'end-turn', actor }
  })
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
  // What costs less than a standard action comes on top.
  const extra = [...castIdeas(w, actor, o, enemies), ...useIdeas(w, actor, o, enemies)].filter((i) => i.worth > 0).sort((a, b) => b.worth - a.worth)[0]
  if (o.turn.standard < 1 && extra) return extra.command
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
      if (o.fullAttack.problem !== null || o.fullAttack.running) continue
      for (const style of [[], ...o.styles.map((s) => [s.id])]) {
        const slots = fullAttack(w, actor, style)
        if (slots.length < 2 || slots[0]!.weapon !== attack.weapon) continue
        const worth = slots.reduce((sum, slot) => sum + (canReach(w, actor, target, slot.weapon) ? 0
          : (hitChance(w, previewAttack(w, { attacker: actor, target, slot, tags: ['full-attack'] }), actor) / 100) * Math.max(1, weaponDamage(w, actor, target, slot.weapon) * (slot.offHand ? 0.8 : 1))), 0)
        ideas.push({ command: { type: 'full-attack', actor, target, style }, worth: worth * appeal(w, target) })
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
/** A rough guess at what a friendly effect is worth to one creature. */
function boost(w: World, feature: string): number {
  const { modifiers, on } = w.content.feature(feature)
  return modifiers.filter((m) => (typeof m.value === 'number' ? m.value > 0 : !m.value.startsWith('-'))).length * 1.2 + (on['attacks.assembling'] ? 3 : 0) + (on['attack.hit'] ? 3 : 0)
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
  return threatenedSquares(w, actor).has(space.keyOf(at))
}

function ideasFor(w: World, actor: string, option: Pick<SpellOption, 'spell' | 'kind' | 'targets' | 'count' | 'casterLevel' | 'range'>, enemies: string[], command: (aim: { targets?: string[]; at?: Point }) => AnyCommand): Idea[] {
  const action = w.content.action(option.spell)
  const value = (expr: number | string | undefined, fallback: number) => (expr === undefined ? fallback : w.value(expr, undefined, { casterLevel: option.casterLevel }, actor))
  const damage = action.damage.reduce((sum, d) => sum + (d.dice ? average(d.dice) * value(d.times, 1) : 0) + value(d.bonus, 0), 0)
  // Handlers say in their params which features they hand out.
  const pool = action.handler === 'end-features' ? [] : Object.values(action.params).filter((v): v is string => typeof v === 'string' && v.startsWith('feature.')).map((feature) => ({ feature }))
  const harmful = [...action.apply.filter((a) => a.to === 'target'), ...pool]
  const odds = action.attack ? 0.7 : 1
  const strongest = typeof action.params['pool'] === 'number' ? action.params['pool'] : Infinity
  const hurt = (id: string): number => {
    if (w.stat(id, 'level').total > strongest) return 0
    const types = action.damage.map((d) => d.type)
    if (types.length > 0 && types.every((type) => w.rule(id, `immune.${type}`))) return 0
    // Fire is no weapon against somebody it heals.
    if (types.length > 0 && outcomeFor(w, actor, action, id).does === 'helps') return -damage
    const kept = harmful.filter((f) => !w.has(id, f.feature) && !w.content.feature(f.feature).tags.some((tag) => w.rule(id, `immune.${tag}`)))
    const descriptors = action.spell?.descriptors ?? []
    if (descriptors.some((d) => w.rule(id, `immune.${d}`))) return 0
    return odds * Math.min(damage * (action.save?.effect === 'half' ? 0.75 : 1), w.hp(id) + 2) + 0.5 * grip(w, kept) * (action.target.except.some((t) => w.is(id, t)) ? 0 : 1)
  }
  if (action.handler === 'strike') {
    const weapon = mainWeapon(w, actor)
    return option.targets.filter((t) => t.problem === null && enemies.includes(t.target) && w.isUp(t.target)).map(({ target }) => ({
      command: command({ targets: [target] }), worth: (hitChance(w, previewAttack(w, { attacker: actor, target, slot: { weapon, label: 'strike', penalty: 0, offHand: false } }), actor) / 100) * weaponDamage(w, actor, target, weapon) * appeal(w, target),
    }))
  }
  const offensive = damage > 0 || grip(w, harmful) > 0
  const allowed = option.targets.filter((t) => t.problem === null).map((t) => t.target)

  if (action.heal) {
    if (action.save && !action.save.harmless) return []
    if (option.kind === 'self') {
      const squares = new Set(areaPreview(w, actor, option.spell, option.casterLevel, w.state.encounter!.positions[actor]!).map((s) => space.keyOf(s)))
      const each = average(action.heal.dice) * value(action.heal.times, 1)
      const worth = w.present().filter((id) => !w.creature(id).dead && !w.is(id, action.target.except) && (action.target.who === 'anyone' || w.isAlly(actor, id)) && space.squaresOf(w, id).some((s) => squares.has(space.keyOf(s))))
        .reduce((sum, id) => sum + (w.isAlly(actor, id) ? (w.isUp(id) ? 1 : 2) : -1) * Math.min(each, w.creature(id).damage), 0)
      return [{ command: command({}), worth }]
    }
    const amount = average(action.heal.dice) * value(action.heal.times, 1) + value(action.heal.bonus, 0)
    return allowed.filter((id) => w.isAlly(actor, id) && !w.rule(id, 'heals-from-negative') && w.hp(id) < w.stat(id, 'hp').total * 0.4)
      .map((id) => ({ command: command({ targets: [id] }), worth: Math.min(amount, w.creature(id).damage) * (w.isUp(id) ? 1.2 : 2) }))
  }
  const ends = Array.isArray(action.params['features']) ? (action.params['features'] as string[]) : []
  if (ends.length > 0) {
    return allowed.filter((id) => w.isAlly(actor, id) && ends.some((f) => w.has(id, f))).map((id) => ({ command: command({ targets: [id] }), worth: 7 }))
  }
  const here = w.state.encounter!.positions[actor]!
  if (action.handler === 'summon') {
    const near = enemies.flatMap((id) => space.NEIGHBOURS.map(([dx, dy]) => ({ x: w.state.encounter!.positions[id]!.x + dx, y: w.state.encounter!.positions[id]!.y + dy, layer: 0 })))
      .find((at) => aimProblem(w, { actor, action, casterLevel: option.casterLevel }, { at }) === null)
    return near ? [{ command: command({ at: near }), worth: 5 }] : []
  }
  if (action.handler === 'stabilize') return allowed.filter((id) => w.isAlly(actor, id) && !w.creature(id).stable).map((id) => ({ command: command({ targets: [id] }), worth: 5 }))
  if (action.handler === 'call-spiritual-weapon') return allowed.filter((id) => enemies.includes(id) && !w.has(actor, 'feature.spiritual-weapon')).map((id) => ({ command: command({ targets: [id] }), worth: 7 * appeal(w, id) }))
  if (!offensive) {
    // Blessings are for the time before the blades meet.
    if (w.state.encounter!.round > 2) return []
    const gain = (id: string): number => action.apply.filter((a) => a.to === 'target' && !w.has(id, a.feature)).reduce((sum, a) => sum + boost(w, a.feature), 0)
    if (option.kind === 'self') {
      const squares = new Set(areaPreview(w, actor, option.spell, option.casterLevel, here).map((s) => space.keyOf(s)))
      const touched = action.target.kind === 'self' ? [actor] : w.present().filter((id) => w.isAlly(actor, id) && w.isUp(id) && space.squaresOf(w, id).some((s) => squares.has(space.keyOf(s))))
      return [{ command: command({}), worth: touched.reduce((sum, id) => sum + gain(id), 0) }]
    }
    if (option.kind !== 'creatures') return []
    const friends = allowed.filter((id) => w.isAlly(actor, id) && w.isUp(id) && gain(id) > 0).sort((a, b) => gain(b) - gain(a)).slice(0, option.count)
    return friends.length > 0 ? [{ command: command({ targets: friends }), worth: friends.reduce((sum, id) => sum + gain(id), 0) }] : []
  }
  if (option.kind === 'creatures') {
    if (action.shots === undefined && option.count > 1) {
      const chosen = allowed.filter((id) => enemies.includes(id)).sort((a, b) => hurt(b) - hurt(a)).slice(0, option.count)
      return chosen.length > 0 ? [{ command: command({ targets: chosen }), worth: chosen.reduce((sum, id) => sum + hurt(id), 0) }] : []
    }
    return allowed.filter((id) => enemies.includes(id)).map((id) => ({ command: command({ targets: [id] }), worth: hurt(id) * (action.shots === undefined ? 1 : option.count) * appeal(w, id) }))
  }
  const judge = (at: Point | null): number => {
    const from = w.state.encounter!.positions[actor]!
    const squares = new Set(areaPreview(w, actor, option.spell, option.casterLevel, at ?? from).map((s) => space.keyOf(s)))
    if (squares.size === 0) return 0
    // Friends weigh double, and those who are down could die from it.
    const friend = (id: string): number => (action.target.who === 'enemies' ? 0 : w.isUp(id) ? -2 * hurt(id) : damage > 0 ? -30 : -2)
    return w.present().filter((id) => !w.creature(id).dead && space.squaresOf(w, id).some((s) => squares.has(space.keyOf(s))))
      .reduce((sum, id) => sum + (enemies.includes(id) ? hurt(id) : w.isAlly(actor, id) ? friend(id) : 0), 0)
  }
  if (option.kind === 'self') return action.target.kind === 'burst' ? [{ command: command({}), worth: judge(null) }] : []
  const places = enemies.flatMap((id) => {
    const at = w.state.encounter!.positions[id]!
    return [[0, 0], [1, 0], [0, 1], [1, 1], [-1, -1], [2, 2]].map(([dx, dy]) => ({ x: at.x + dx!, y: at.y + dy!, layer: 0 }))
  }).filter((at) => aimProblem(w, { actor, action, casterLevel: option.casterLevel }, { at }) === null)
  return places.map((at) => ({ command: command({ at }), worth: judge(at) }))
}

/** Archers and casters next to an enemy step away before they act. */
function stepBack(w: World, actor: string, o: Options, best: Idea): AnyCommand | null {
  const shooting = best.command.type === 'cast' || ((best.command.type === 'attack' || best.command.type === 'full-attack') && profile(w, actor, mainWeapon(w, actor)).ranged)
  if (!shooting || o.steps.length === 0 || !inDanger(w, actor)) return null
  const threatened = threatenedSquares(w, actor)
  const safe = o.steps.find((s) => space.squaresAt(space.map(w), s, space.sideOf(w, actor)).every((q) => !threatened.has(space.keyOf(q))))
  return safe ? { type: 'step', actor, to: safe } : null
}

function approach(w: World, actor: string, o: Options, enemies: string[]): AnyCommand | null {
  if (o.moves.length === 0 || enemies.length === 0 || o.turn.moved) return null
  const p = profile(w, actor, mainWeapon(w, actor))
  const side = space.sideOf(w, actor)
  const m = space.map(w)
  const reaches = (at: Point): boolean => {
    const from = space.squaresAt(m, at, side)
    return enemies.some((id) => {
      const to = space.squaresOf(w, id)
      if (p.ranged) return space.distanceOf(m, from, to) <= p.range * 2 && space.hasLine(m, from, to)
      const reach = p.reach ?? { min: 0, max: w.stat(actor, 'reach').total }
      return space.withinReach(m, from, to, reach.max) && !(reach.min > 0 && space.isAdjacent(m, from, to))
    })
  }
  if (enemies.some((id) => canReach(w, actor, id, mainWeapon(w, actor)) === null)) return null
  const step = o.steps.find(reaches)
  if (step) return { type: 'step', actor, to: step }
  const near = o.moves.filter((move) => move.actions <= 1 && reaches(move.at)).sort((a, b) => Number(a.provokes) - Number(b.provokes) || a.cost - b.cost)[0]
  if (near) return { type: 'move', actor, path: near.path }
  // Too far for this turn: look for the way there and go as far as the legs carry.
  const goal = [...space.reachable(w, actor, 1000).values()].filter((r) => r.canStop && reaches(r.at)).sort((a, b) => a.cost - b.cost)[0]
  const stops = new Map(o.moves.map((move) => [space.keyOf(move.at), move]))
  const along = goal ? [...goal.path].reverse().map((at) => stops.get(space.keyOf(at))).find((move) => move !== undefined) : undefined
  if (along) return { type: 'move', actor, path: along.path }
  const start = w.state.encounter!.positions[actor]!
  const distance = (at: Point) => Math.min(...enemies.map((id) => space.distanceOf(m, space.squaresAt(m, at, side), space.squaresOf(w, id))))
  const closest = [...o.moves].sort((a, b) => distance(a.at) - distance(b.at) || a.cost - b.cost)[0]!
  return distance(closest.at) < distance(start) ? { type: 'move', actor, path: closest.path } : null
}
