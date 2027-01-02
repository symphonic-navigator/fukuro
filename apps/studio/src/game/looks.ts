// How creatures look: from who they are and what they wear to the options of a figure.
import { madeOf } from './noises.ts'
import { addMonster, canReach, change, depthOf, isWonOver, look, mainWeapon, newGame, partnersIn, profile, sees, sizeOf, space, SPACE, type Content, type CreatureState, type GameState, type Point, type World } from '@fukuro/rules'
import { CLOTHES, isPerson, PEOPLE as FIGURES } from '@fukuro/assets-heroes'
import { shownDepth, type ActorView, type CarriedLight, type Look } from '@fukuro/render'
import { dyingOf, lastingOn, pointsOf } from '@fukuro/crpg'
import { readMoves } from '@fukuro/movement'
import { LOOKS, type Look as PaintedLook } from '@fukuro/portraits'
import { movesOf } from '../movements.ts'
import { readShape, withShape, writeShape, type Shape } from '@fukuro/body'
import { anybody, chanceFrom, CLOTHS, one, TRIMS } from './anybody.ts'

const HUMANOID = 'figure.humanoid'
/** What a definition says about its look. docs/cookbook/say-what-things-look-like.md has the words. */
const lookIn = (content: Content, id: string | null | undefined): Readonly<Record<string, unknown>> => (id ? (content.find(id) as { look?: Record<string, unknown> } | undefined)?.look : undefined) ?? NOTHING
const NOTHING = Object.freeze({})
const PEOPLE = new WeakMap<Content, ReadonlyMap<string, Readonly<Record<string, string>>>>()
/** Ready-made people, by name, as the editor would write them down. Anybody can get this from a scene instead: `hero: { looks: … }`. */
export function peopleIn(content: Content): ReadonlyMap<string, Readonly<Record<string, string>>> {
  if (!PEOPLE.has(content)) PEOPLE.set(content, new Map(content.ofKind('hero').flatMap((it) => (it.looks ? [[it.name, it.looks] as const] : []))))
  return PEOPLE.get(content)!
}
type Change = number | { times?: number; plus?: number }
/** What a people changes on somebody who could be a human. All of them have the one body. */
const bodyOf = (body: Readonly<Record<string, Change>>, of: Shape): Shape =>
  withShape(of, Object.fromEntries(Object.entries(body).map(([slider, by]) => [slider, typeof by === 'number' ? by : of[slider]! * (by.times ?? 1) + (by.plus ?? 0)])))
/** The same body as one of this people would have it. */
export function asPeople(shape: Shape, ancestry: string | null, content: Content): Shape {
  const { body } = lookIn(content, ancestry) as { body?: Record<string, Change> }
  return body ? bodyOf(body, shape) : shape
}
/** The colors a people comes in, the usual one first. `cracks`: what glows in those of their skin, or `none`. */
const HUES = ['eyes', 'skins', 'hairs', 'cracks'] as const
/** What a people says about how all of them look: `looks` are the same for everybody, such as a cat's pupils, and of each list in `choices` everybody has one, the first unless somebody chooses. The rest are colors. */
export interface PeopleLooks { looks: Readonly<Record<string, string>>; choices: Readonly<Partial<Record<'ears' | 'tail' | 'iris' | 'pupil' | 'eyeGlow' | 'scales' | 'cracks', readonly string[]>>>; eyes: readonly string[]; skins: readonly string[]; hairs: readonly string[]; cracks: readonly string[] }
export function peopleLooks(content: Content, ancestry: string | null | undefined): PeopleLooks {
  const { looks = {}, choices = {}, eyes = [], skins = [], hairs = [], cracks = [] } = lookIn(content, ancestry) as Partial<PeopleLooks>
  return { looks, choices, eyes, skins, hairs, cracks }
}
/** What a figure calls these colors. */
const DYES = { eyes: 'eyes', skins: 'skin', hairs: 'hair', cracks: 'crackColor' } as const
/** One color of each list that a people has. */
export const dyesOf = (theirs: PeopleLooks, pick: (all: readonly string[]) => string = (all) => all[0]!): Partial<Record<(typeof DYES)[keyof typeof DYES], string>> => Object.fromEntries(HUES.flatMap((hue) => (theirs[hue].length > 0 ? [[DYES[hue], pick(theirs[hue])]] : [])))
/** What the features of somebody say about how they look, in the same words as a people: scales from the blood of a dragon, claws for a while. What a feature is for can say it too, `asks.<word>.look`. Of two that say something about the same, the first counts. */
export function featureLooks(w: World, id: string): PeopleLooks {
  let [looks, choices]: [PeopleLooks['looks'], PeopleLooks['choices']] = [{}, {}]
  for (const { feature, instance } of w.actives(id)) {
    const { choice } = instance.state
    for (const said of [feature.look, typeof choice === 'string' ? feature.asks?.[choice]?.look : undefined] as (Partial<PeopleLooks> | undefined)[]) if (said) { looks = { ...said.looks, ...looks }; choices = { ...said.choices, ...choices } }
  }
  return { looks, choices, eyes: [], skins: [], hairs: [], cracks: [] }
}
/** What a painter has to know about a people: what it says itself, or else its name. */
export const paintedAs = (content: Content, ancestry: string): string => { const { painted } = lookIn(content, ancestry); return typeof painted === 'string' ? painted : content.ancestry(ancestry).name }
const firstOf = ({ choices }: PeopleLooks): Record<string, string> => Object.fromEntries(Object.entries(choices).flatMap(([word, all]) => (all?.[0] ? [[word, all[0]] as const] : [])))
/** Somebody whom nobody has described. The name decides, so that they look the same every time, and strangers look like ordinary people. */
function stranger({ name, pronoun, ancestry }: CreatureState, main: string | undefined, content: Content): Record<string, string> {
  const random = chanceFrom(name)
  const figure = (pronoun ?? one(['she', 'he'], random)) === 'he' ? 'figure.person-man' : 'figure.person-woman'
  const { start } = FIGURES[figure]
  const { shape, ...looks } = anybody(start, random, false)
  const people = lookIn(content, ancestry) as { /** How many of the men have a beard. */ beards?: number }
  if (people.beards !== undefined && start === 'man') looks.beard = random() < people.beards ? 'full' : 'none'
  const theirs = peopleLooks(content, ancestry)
  Object.assign(looks, dyesOf(theirs, (all) => one(all, random)))
  const grown = Object.fromEntries(Object.entries(theirs.choices).flatMap(([word, all]) => (all?.length ? [[word, word === 'eyeGlow' ? all[0]! : one(all, random)] as const] : [])))
  const outfit = CLOTHES.find((it) => it.id === lookIn(content, main)['outfit']) ?? CLOTHES[0]
  return { figure, ...looks, ...grown, shape: writeShape(asPeople(readShape(shape, start), ancestry, content), start), outfit: outfit.id, ...(outfit.id === 'traveller' ? { cloth: one(CLOTHS, random), trim: one(TRIMS, random) } : { cloth: outfit.main, trim: outfit.second }) }
}
const mainOf = (creature: CreatureState) => [...creature.progressions].filter((p) => p.id.startsWith('class.')).sort((a, b) => b.level - a.level)[0]?.id
/** Everything known about how somebody looks and sounds, as the editor writes it. What they were given goes before what their name says. */
function looksFor(creature: CreatureState, content: Content): Readonly<Record<string, string>> {
  if (creature.definition) return {}
  const { looks } = creature
  // What all of their people have comes first, and whoever says something else about somebody means it.
  const theirs = peopleLooks(content, creature.ancestry)
  if (looks?.['figure']) return { ...firstOf(theirs), ...dyesOf(theirs), ...theirs.looks, ...looks }
  return { ...(peopleIn(content).get(creature.name) ?? stranger(creature, mainOf(creature), content)), ...theirs.looks, ...looks }
}
/** Beards and brows have the color of the hair. `moves`, wings, a tail and animal ears, the eyes, `trim`, `outfit` and `shape` are for the figures that sliders can shape. */
function made(name: string, { figure, moves, wings, wingColor, tail, tailColor, ears, skin, cloth, hair, style, beard, eyes, otherEye, iris, pupil, eyeGlow, scales, scaleColor, scaleSheen, cracks, crackColor, claws, trim, outfit, shape }: Readonly<Record<string, string>>): Partial<Look> {
  return {
    ...(skin ? { skin } : {}), ...(cloth ? { cloth, hat: 'none', cloak: null } : {}), ...(hair ? { hair: style === 'shaved' ? null : hair } : {}), ...(style ? { style } : {}),
    ...(hair && beard && beard !== 'none' ? { beard: hair, beardStyle: beard } : {}),
    ...(isPerson(figure) ? Object.fromEntries(Object.entries({ brows: hair, eyes, otherEye, iris, pupil, eyeGlow, scales, scaleColor, scaleSheen, cracks, crackColor, claws, trim, clothes: outfit, shape, wings, wingColor, tail, tailColor, ears, ...movesOf(figure, name, readMoves(moves)) }).filter(([, value]) => value)) : {}),
  } as Partial<Look>
}
export function voiceOf(creature: CreatureState | undefined, content: Content): string | null {
  const voice = creature && (creature.definition ? lookIn(content, creature.definition)['voice'] : looksFor(creature, content)['voice'])
  return typeof voice === 'string' ? voice : null
}
const SKINS = ['#e3b38f', '#c98f66', '#8f5a3a', '#6b4129', '#f0c9a8']
const HAIRS = ['#6b3a1e', '#1f1712', '#c79a4a', '#8a3b1c', '#d9d5cc', '#3b2a1c']

/** What a figure holds for this weapon. What does not say so is guessed from its hands and range. */
export function shapeOf(item: string, content: Content): string {
  const { weapon, look } = content.item(item)
  return typeof look?.['held'] === 'string' ? look['held'] : weapon?.melee ? (weapon.hands === 'two' ? 'greatsword' : 'sword') : 'bow'
}

/** A number that depends only on the text, to give every hero a face of their own. */
function hash(text: string): number {
  let h = 7
  for (const char of text) h = (h * 31 + char.codePointAt(0)!) >>> 0
  return h
}
const pick = <T>(list: T[], n: number): T => list[n % list.length]!

function gear(w: World, creature: CreatureState): Partial<Look> {
  const result: Record<string, unknown> = { weapon: null, offHand: null, shield: null, armor: 'none' }
  for (const item of w.worn(creature.id)) {
    if (item.where.at !== 'worn') continue
    const definition = w.content.item(item.base)
    const { slot } = item.where
    if (definition.armor && definition.armor.kind !== 'shield') result['armor'] = definition.armor.kind
    // What clinks with every step.
    if (definition.armor && definition.armor.kind !== 'shield') { const made = madeOf(item.base, w.content); if (made !== 'leather') result['gear'] = made }
    if (definition.armor?.kind === 'heavy') result['hat'] = 'helmet'
    if (definition.armor?.kind === 'shield') result['shield'] = definition.look?.['held'] ?? 'round'
    if (slot === 'cloak') result['cloak'] = '#5a2f6a'
    if (!definition.weapon || !w.rule(creature.id, 'holds-weapons')) continue
    const shape = shapeOf(item.base, w.content)
    if (shape === 'nothing') continue
    result[slot === 'main-hand' ? 'weapon' : 'offHand'] = shape
    const magic = item.properties.map((p) => lookIn(w.content, p.split(':')[0])['glow']).find(Boolean) ?? (item.enhancement >= 2 ? '#7aa2ff' : undefined)
    if (slot === 'main-hand' && magic) result['weaponGlow'] = magic
  }
  return result as Partial<Look>
}

const isDrawn = (look: Record<string, unknown> | undefined): look is Look => typeof look?.['asset'] === 'string'
/** A creature without a drawing of its own looks like its kin. */
function drawingOf(content: Content, definition: string): Look | undefined {
  const look = [definition, ...content.kin(definition)].map((id) => content.creature(id).look).find(isDrawn)
  if (!look) return undefined
  const { voice: _, cries: _c, ...figure } = look
  return figure as Look
}
/** A figure for a stat block nobody has drawn yet. */
function guess(type: string): Look {
  if (type === 'animal' || type === 'magical beast') return { asset: 'figure.beast', kind: 'wolf', size: 0.55, fur: '#7a6248', steps: 'paws' }
  if (type === 'vermin') return { asset: 'figure.spider', size: 0.7, steps: 'skitter' }
  if (type === 'outsider') return { asset: HUMANOID, skin: '#9a7a8a', eyes: '#ffe08a', cloth: '#3a3444' }
  if (type === 'undead') return { asset: HUMANOID, hunch: 0.4, skin: '#93a08a', eyes: '#d6ff6a', cloth: '#4f4a40' }
  return { asset: HUMANOID, skin: '#a5836a', cloth: '#6a5a44' }
}
/** Somebody of this kind, with what they usually carry; or the one creature of that name, if there is only one. Null: they are gone. */
export function lookOfKind(content: Content, state: GameState, key: string): Look | null {
  if (!content.has(key)) return state.creatures[key] ? look(state, content, (w) => lookOf(w, key)) : null
  return change(newGame(), content, (w) => lookOf(w, addMonster(w, key))).result
}
/** What a class wears, on figures without sliders. */
const clothesOf = (content: Content, main: string | undefined): Partial<Look> => { const { outfit: _, ...clothes } = lookIn(content, main); return clothes }
export function lookOf(w: World, id: string): Look {
  const creature = w.creature(id)
  let base: Look
  if (creature.definition) base = { ...(drawingOf(w.content, creature.definition) ?? guess(creature.type)) }
  else {
    const seed = hash(creature.name)
    const grown = featureLooks(w, id)
    base = { asset: HUMANOID, height: 1, skin: pick(SKINS, seed), hair: pick(HAIRS, seed >> 3), ...clothesOf(w.content, mainOf(creature)), ...made(creature.name, { ...firstOf(grown), ...grown.looks, ...looksFor(creature, w.content) }) }
  }
  if (base.asset === HUMANOID) {
    const worn = gear(w, creature)
    // What the drawing holds stays there, unless the creature wears something else.
    base = { ...base, ...Object.fromEntries(Object.entries(worn).filter(([key, value]) => value !== null && !(value === 'none' && key in base))), ...(base['hat'] === 'wizard' ? { hat: 'wizard' } : {}) }
  }
  const natural = creature.definition ? w.content.creature(creature.definition).size : creature.size
  const steps = SIZE_ORDER.indexOf(sizeOf(w, id)) - SIZE_ORDER.indexOf(natural)
  if (steps !== 0) {
    const key = base.asset === HUMANOID || base.asset === 'figure.elemental' ? 'height' : 'size'
    base[key] = Number(base[key] ?? (key === 'height' ? 1 : 0.55)) * 1.65 ** steps
  }
  if (!('steps' in base) && SIZE_ORDER.indexOf(sizeOf(w, id)) >= SIZE_ORDER.indexOf('large')) base['steps'] = 'heavy'
  for (const { feature, bearer } of Object.values(w.state.instances)) {
    if (bearer.kind !== 'creature' || bearer.id !== id) continue
    const counts = lookIn(w.content, feature)['counts']
    if (typeof counts === 'string') base[counts] = Number(base[counts] ?? 0) + 1
  }
  const { figure } = looksFor(creature, w.content)
  return figure ? { ...base, asset: figure } : base
}
/** The light somebody carries, by the rule `sheds-light`. The first feature that says so with a color in its `look` gives it its own. */
export function lightCarriedBy(w: World, id: string): CarriedLight | null {
  const feet = w.creature(id).dead ? 0 : Number(w.rule(id, 'sheds-light'))
  if (feet <= 0) return null
  const color = w.actives(id).filter((it) => it.feature.rules.some((r) => r.rule === 'sheds-light')).map((it) => lookIn(w.content, it.feature.id)['light']).find((it) => typeof it === 'string')
  return { feet, ...(color ? { color } : {}) } as CarriedLight
}
const SIZE_ORDER = ['fine', 'diminutive', 'tiny', 'small', 'medium', 'large', 'huge', 'gargantuan', 'colossal']

export const SIDE_COLORS = { heroes: '#46b8a6', pet: '#8fd0ff', monsters: '#e0523f', bystanders: '#d9b45f', friends: '#9ad46a', /** Against everybody. */ berserk: '#c77dff' }
/** Friends of the party, also for a while: a truce, a faction that helps. */
export function isFriend(w: World, id: string): boolean {
  const hero = w.state.party.map((m) => m.creature).find((it) => w.state.encounter?.positions[it])
  return hero !== undefined && w.creature(id).side !== w.creature(hero).side && w.state.encounter!.positions[id] !== undefined && w.isAlly(hero, id)
}
export function colorOf(w: World, creature: CreatureState): string {
  // The colour says on whose side somebody is now, not where they belong.
  const control = w.controlOf(creature.id)
  if (control?.kind === 'berserk') return SIDE_COLORS.berserk
  if (isWonOver(w, creature.id, 'heroes')) return SIDE_COLORS.friends
  if (control?.kind === 'serves' && w.sideOf(creature.id) !== creature.side) return SIDE_COLORS.monsters
  if (creature.side === 'heroes') return creature.link ? SIDE_COLORS.pet : SIDE_COLORS.heroes
  if (isFriend(w, creature.id)) return SIDE_COLORS.friends
  return creature.side === 'bystanders' ? SIDE_COLORS.bystanders : SIDE_COLORS.monsters
}
/** How whoever dies there ends, by the word `ends` of the ground that lies under one of these squares. */
export function endOn({ zones, instances }: Pick<GameState, 'zones' | 'instances'>, content: Content, squares: readonly string[]): 'burnt' | null {
  for (const zone of Object.values(zones)) {
    const ground = instances[`${zone.id}/effect`]?.feature
    if (ground?.startsWith('ground.') && zone.squares.some((it) => squares.includes(it)) && lookIn(content, ground)['ends'] === 'burnt') return 'burnt'
  }
  return null
}
/** What is left of somebody, if it is not a body. `squares`: where they lie. */
export const remainsOf = (w: World, id: string, squares: readonly string[]): Pick<ActorView, 'remains'> => (w.creature(id).dead && endOn(w.state, w.content, squares) === 'burnt' ? { remains: 'ashes' } : {})
/** What somebody shouts who burns, and what their ashes have to say: `cries: { burnt: [...] }` in the look of a creature. */
export function criesOf(creature: CreatureState, content: Content): readonly [string, string?] | null {
  const { cries } = lookIn(content, creature.definition) as { cries?: { burnt?: readonly [string, string?] } }
  return cries?.burnt ?? null
}
export const postureOf = (w: World, id: string): ActorView['posture'] =>
  w.creature(id).dead ? 'dead' : w.gaveUp(id) ? 'sitting' : !w.isUp(id) || w.has(id, 'feature.asleep') || w.has(id, 'feature.knocked-out') ? 'lying' : w.rule(id, 'prone') ? 'prone' : 'standing'
export function healthOf(w: World, id: string): number {
  const max = w.stat(id, 'hp').total
  return max <= 0 ? 0 : Math.max(0, Math.min(1, w.hp(id) / max))
}
/** Stands above whoever has enemies on two sides. */
const FLANKED = '›‹'
const isFlanked = (w: World, id: string): boolean => w.state.encounter?.positions[id] !== undefined && w.state.encounter.winner === null && w.isUp(id)
  && w.present().some((foe) => foe !== id && w.isUp(foe) && !w.isAlly(foe, id) && sees(w, id, foe) && canReach(w, foe, id, mainWeapon(w, foe)) === null && !profile(w, foe, mainWeapon(w, foe)).ranged && partnersIn(w, foe, id).some((it) => sees(w, id, it)))
/** Whoever fights against the party. */
export const isAgainst = (w: World, creature: CreatureState): boolean => { const color = colorOf(w, creature); return color === SIDE_COLORS.monsters || color === SIDE_COLORS.berserk }
/** How far it is to death for one of ours, and what the next roll can do. How it stands with an enemy is nothing one sees. */
function dyingView(w: World, id: string): Pick<ActorView, 'dying'> {
  if (!w.state.encounter?.positions[id] || w.state.encounter.winner !== null || isAgainst(w, w.creature(id))) return {}
  const dying = dyingOf(w, id)
  if (!dying) return {}
  const { hp, end, share, stable, deadly, chance } = dying
  return { dying: { share, stable, deadly, text: end === null ? pointsOf(hp) : `${pointsOf(hp)} / ${pointsOf(end)}`, hope: stable ? 'Stable' : `${chance}% to stabilize` } }
}
/** What is serious on whoever fights, three at most. Whoever is dying needs no other word, and whoever bleeds no more is in no hurry. */
function statesOf(w: World, id: string): string[] {
  if (!w.state.encounter?.positions[id] || w.state.encounter.winner !== null) return []
  const all = lastingOn(w, id).filter((it) => it.serious).map((it) => it.feature)
  if (all.includes('feature.dying') && w.creature(id).stable) return []
  return (all.includes('feature.dying') ? ['feature.dying'] : all).slice(0, 3).map((it) => w.content.feature(it).name)
}
export function actorOf(w: World, id: string, at: Omit<Point, 'layer'> & { layer?: number }): ActorView {
  const creature = w.creature(id)
  const states = statesOf(w, id)
  return {
    id, look: lookOf(w, id), at: { ...downAt(w.state, at), ...heightAt(w.state, at) }, space: SPACE[sizeOf(w, id)], color: colorOf(w, creature), label: creature.name,
    health: healthOf(w, id), posture: postureOf(w, id), faint: Boolean(w.rule(id, 'invisible')), ours: w.state.party.some((it) => it.creature === id), against: isAgainst(w, creature),
    light: lightCarriedBy(w, id), ...(w.state.encounter?.positions[id] ? remainsOf(w, id, space.squaresOf(w, id).map(space.keyOf)) : {}), ...(isFlanked(w, id) ? { signs: [FLANKED] } : {}), ...(states.length > 0 ? { states } : {}), ...dyingView(w, id),
  }
}
/** How high a square of the fight lies, if it does not lie on the ground. */
export function heightAt({ encounter }: GameState, { x, y, layer = 0 }: { x: number; y: number; layer?: number }): { height?: number } {
  const height = encounter?.map.heights?.[layer === 0 ? `${x},${y}` : `${x},${y},${layer}`]
  return height ? { height } : {}
}
/** How far below the edge of a pit somebody is drawn. All of a deep pit is not shown, so whoever has climbed half of it is halfway up what is. */
export function downAt({ instances, zones }: GameState, { x, y, down }: Pick<Point, 'x' | 'y' | 'down'>): { x: number; y: number; down?: number; hangs?: boolean } {
  if (!down) return { x, y }
  const instance = instances[`${down.in}/effect`]
  const depth = Math.max(down.feet, instance ? depthOf({ instance }) : 0)
  const shown = (down.feet / depth) * shownDepth(depth)
  // Whoever climbs is at the wall next to their square, if there is one.
  const inside = new Set(zones[down.in]?.squares.map((it) => it.split(',').slice(0, 2).join(',')))
  const wall = down.feet < depth && inside.size > 0 ? ([[0, -1], [-1, 0], [1, 0], [0, 1]] as const).find(([dx, dy]) => !inside.has(`${x + dx},${y + dy}`)) : undefined
  return wall ? { x: x + wall[0] * 0.27, y: y + wall[1] * 0.27, down: shown, hangs: true } : { x, y, down: shown }
}
/** Everyone in the fight, as the stage wants them. */
export const actorsOf = (state: GameState, content: Content): ActorView[] =>
  look(state, content, (w) => Object.entries(state.encounter?.positions ?? {}).map(([id, at]) => actorOf(w, id, at)))
/** What one can have painted from a portrait: the looks of every game, and those that this one gives its leanings. */
export const looksToPaint = (content: Content): PaintedLook[] =>
  [...LOOKS, ...content.leanings.flatMap((l) => l.steps.flatMap(({ look, name, paint }) => (look !== undefined && paint !== undefined ? [{ id: look, name, words: paint }] : [])))]
