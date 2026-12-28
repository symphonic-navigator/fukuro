// How creatures look: from who they are and what they wear to the options of a figure.
import { addMonster, change, isWonOver, look, newGame, sizeOf, SPACE, type Content, type CreatureState, type GameState, type World } from '@fukuro/rules'
import { CLOTHES, isPerson, PEOPLE as FIGURES } from '@fukuro/assets-heroes'
import type { ActorView, Look } from '@fukuro/render'
import { readMoves } from '@fukuro/movement'
import { LOOKS, type Look as PaintedLook } from '@fukuro/portraits'
import { movesOf } from '../movements.ts'
import { readShape, withShape, writeShape, type Shape } from '@fukuro/body'
import { anybody, chanceFrom, CLOTHS, one, TRIMS } from './anybody.ts'

const HUMANOID = 'figure.humanoid'
/** Size of the figure as the stat block has it; growing makes it bigger. */
export const MONSTERS: Record<string, Look> = {
  'creature.goblin': { asset: HUMANOID, height: 0.66, head: 1.45, hunch: 0.5, ears: 'big', nose: 'long', skin: '#7d9444', eyes: '#ffdf4a', cloth: '#6b4a2a' },
  'creature.orc': { asset: HUMANOID, height: 1.08, bulk: 1.3, hunch: 0.25, skin: '#6f8a5b', tusks: true, cloth: '#6a4632', hair: '#181412' },
  'creature.ogre': { asset: HUMANOID, height: 1.75, bulk: 1.65, head: 0.85, hunch: 0.3, arms: 1.15, skin: '#b08a5a', cloth: '#6b5236', tusks: true },
  'creature.troll': { asset: HUMANOID, height: 1.95, bulk: 1.15, head: 0.85, hunch: 0.7, arms: 1.4, skin: '#5f8a6a', nose: 'long', ears: 'big', claws: true, eyes: '#ffb84a', cloth: '#5a4833', hair: '#26352a' },
  'creature.skeleton': { asset: HUMANOID, bones: true, skin: '#d8cfb4', eyes: '#7fe0ff' },
  'creature.zombie': { asset: HUMANOID, hunch: 0.35, bulk: 1.05, skin: '#8a9a78', eyes: '#d8d8c0', cloth: '#5d5648', hair: '#3a352c' },
  'creature.ghoul': { asset: HUMANOID, hunch: 0.75, bulk: 0.8, arms: 1.25, skin: '#8d9a86', eyes: '#d6ff6a', claws: true, cloth: '#5a5344' },
  'creature.shadow': { asset: HUMANOID, ghost: true, skin: '#1b1430', cloth: '#1b1430', eyes: '#c08bff', arms: 1.2, height: 1.1 },
  'creature.wolf': { asset: 'figure.wolf', kind: 'wolf', size: 0.55 },
  'creature.dog': { asset: 'figure.beast', kind: 'dog', size: 0.42, fur: '#8a5a34', belly: '#c9a679' },
  'creature.dire-rat': { asset: 'figure.rat', kind: 'rat', size: 0.42, fur: '#54483e' },
  'creature.fire-beetle': { asset: 'figure.beast', kind: 'beetle', size: 0.5, fur: '#5b2c18' },
  'creature.giant-spider': { asset: 'figure.spider', size: 0.7 },
  // Hell
  'creature.lemure': { asset: HUMANOID, height: 0.85, bulk: 1.7, head: 0.8, hunch: 0.9, arms: 1.2, skin: '#b98a72', cloth: '#a87862', trim: '#a87862', eyes: '#f4e6b0', claws: true },
  'creature.imp': { asset: HUMANOID, height: 0.48, head: 1.35, bulk: 0.85, skin: '#a8322a', cloth: '#3a1c1c', eyes: '#ffe04a', nose: 'long', ears: 'pointed', horns: 'small', tail: true, wings: 'bat', wingColor: '#6d1f1c' },
  'creature.cinder-imp': { asset: 'figure.imp', height: 0.7, skin: '#b8402a', cloth: '#1d1512', eyes: '#ffd23a', ears: 'pointed', horns: 'small', claws: true, head: 1.35, bulk: 0.9 },
  'creature.dretch': { asset: HUMANOID, height: 0.72, head: 1.25, bulk: 1.6, arms: 1.3, hunch: 0.6, skin: '#a9a58a', cloth: '#7d7a5e', trim: '#8d8a70', eyes: '#ff5a3a', ears: 'big', claws: true },
  'creature.hell-hound': { asset: 'figure.beast', kind: 'wolf', size: 0.6, fur: '#2a1512', belly: '#5a2016', eyes: '#ff7a2a', flames: '#ff6a1a' },
  'creature.bearded-devil': { asset: HUMANOID, height: 1.12, bulk: 1.15, skin: '#7a3a34', cloth: '#26201e', eyes: '#ffd24a', horns: 'big', tail: true, claws: true, beard: '#4f7a3a' },
  'creature.fiendish-wolf': { asset: 'figure.beast', kind: 'wolf', size: 0.55, fur: '#3a2426', belly: '#5a2c2a', eyes: '#ff4a2a' },
  'creature.bailiff': { asset: HUMANOID, height: 1.85, bulk: 1.1, skin: '#8a3b34', cloth: '#46303a', trim: '#c9a13b', robe: true, cloak: '#7a1f2c', eyes: '#ffb02a', horns: 'big', tail: true, beard: '#1a1414', weapon: 'flail', weaponGlow: '#ff7a2a', arms: 1.15 },
  // Heaven
  'creature.lantern-archon': { asset: 'figure.light', size: 0.55, color: '#ffe9a0' },
  'creature.hound-archon': { asset: HUMANOID, height: 1.12, bulk: 1.2, skin: '#c79a5a', cloth: '#e8e0cc', trim: '#c9a13b', metal: '#d9c27a', eyes: '#9fe0ff', muzzle: true, cloak: '#3f6fa8', armor: 'medium' },
  'creature.choir-voice': { asset: HUMANOID, height: 0.7, head: 1.15, skin: '#e9d3bd', cloth: '#f0ead8', trim: '#c9a13b', robe: true, hair: '#e6c26a', wings: 'feather', halo: '#ffe08a' },
  'creature.celestial-wolf': { asset: 'figure.beast', kind: 'wolf', size: 0.55, fur: '#d9dde2', belly: '#f2efe6', eyes: '#8fe0ff' },
  // Elementals
  'creature.small-air-elemental': { asset: 'figure.elemental', kind: 'air', height: 0.7 },
  'creature.medium-air-elemental': { asset: 'figure.elemental', kind: 'air', height: 1.15 },
  'creature.small-earth-elemental': { asset: 'figure.elemental', kind: 'earth', height: 0.65 },
  'creature.medium-earth-elemental': { asset: 'figure.elemental', kind: 'earth', height: 1.05 },
  'creature.small-fire-elemental': { asset: 'figure.elemental', kind: 'fire', height: 0.7 },
  'creature.medium-fire-elemental': { asset: 'figure.elemental', kind: 'fire', height: 1.15 },
  'creature.small-water-elemental': { asset: 'figure.elemental', kind: 'water', height: 0.65 },
  'creature.medium-water-elemental': { asset: 'figure.elemental', kind: 'water', height: 1.05 },
}
const CLASSES: Record<string, Partial<Look>> = {
  'class.wizard': { robe: true, hat: 'wizard', cloth: '#34489c', trim: '#d0ab4a' },
  'class.cleric': { cloth: '#dccb95', trim: '#c9a13b' },
  'class.rogue': { hat: 'hood', cloth: '#3f5a48' },
  'class.fighter': { cloth: '#8c2f2b', cloak: '#6d1f24' },
}
/** Recorded voices of creatures that come from the bestiary. */
const VOICES: Record<string, string> = { 'creature.dire-rat': 'rat' }
/** People of the engine's own scenes, by name, as the editor would write them down. Anybody can get this from a scene instead: `hero: { looks: … }`. */
export const PEOPLE: Record<string, Readonly<Record<string, string>>> = {
  Brana: { figure: 'figure.person-woman', voice: 'brana', skin: '#e0ab88', hair: '#8a3b1c', style: 'sidecut', eyes: '#6f7f8c', iris: 'ringed', outfit: 'leather', cloth: '#46302a', trim: '#a9adb3', shape: 'height 179, age 31, freckles 0.6, build 0.12, weight 0.1, muscle 1.1, shoulders 0.6, jawWidth 0.4, cheekbones 0.7, browHeight -0.3, browAngle 0.5, eyeTilt 0.4, smile -0.8, bare 0.4' },
  Hedda: { figure: 'figure.person-woman', voice: 'hedda', skin: '#f0c9a8', hair: '#b3aa98', style: 'topknot', eyes: '#5a3a20', outfit: 'traveller', cloth: '#7d3226', trim: '#3a4350', shape: 'height 170, age 56, bare 0.4, weight 0.8, bust 1, hips 0.8, muscle 0.3, faceWidth 0.4, cheeks 0.5, smile 0.5, noseWidth 0.3' },
  Iselin: { figure: 'figure.person-woman', skin: '#f0c9a8', hair: '#e2cb94', style: 'half-up', eyes: '#7b56a8', iris: 'rays', outfit: 'mage-coat', cloth: '#34489c', trim: '#d0ab4a', shape: 'height 176, weight -0.5, cheekbones 0.6, eyeTilt 0.6, faceWidth -0.4, noseLength 0.3' },
  Pell: { figure: 'figure.person-man', skin: '#c98f66', hair: '#6b3a1e', style: 'tousled', eyes: '#4f7a45', iris: 'sunburst', outfit: 'traveller', cloth: '#3f5a48', trim: '#3a3533', shape: 'height 108, legs 0.88, age 27, freckles 0.8, build 0.8, faceBuild 0.62, weight -0.1, eyeSize 0.6, cheeks 0.4, noseLength -0.4, noseTip 0.5, elfEars 0.35, earSize 0.5, smile 0.8, browAngle 0.3' },
  Dagna: { figure: 'figure.person-woman', skin: '#e0ab88', hair: '#c79a4a', style: 'topknot', eyes: '#3f73a6', iris: 'ringed', outfit: 'leather', cloth: '#5a4326', trim: '#c9a13b', shape: 'height 130, legs 0.64, age 44, bare 0.6, build 0.25, weight 1, muscle 1.2, shoulders 1, bust 0.8, hips 0.6, faceWidth 0.6, jawWidth 0.5, cheeks 0.4, noseWidth 0.5, browHeight -0.2, browAngle 0.2, smile 0.3' },
}
/** What a people changes on somebody who could be a human. All of them have the one body. A people that is missing here looks human. */
const PEOPLES: Record<string, { shape: (of: Shape) => Shape; /** How many of the men have a beard. */ beards?: number }> = {
  // Broad, with short legs. The head is large for the rest.
  'ancestry.dwarf': { shape: (of) => withShape(of, { height: of['height']! * 0.76, legs: 0.64, weight: of['weight']! * 0.5 + 0.8, muscle: of['muscle']! * 0.5 + 0.9, shoulders: of['shoulders']! * 0.5 + 0.8, faceWidth: of['faceWidth']! + 0.4, noseWidth: of['noseWidth']! + 0.5, noseLength: of['noseLength']! + 0.2, browHeight: of['browHeight']! - 0.3 }), beards: 0.9 },
  // Slight and nimble, with large eyes and ears that end in a hint of a point.
  'ancestry.halfling': { shape: (of) => withShape(of, { height: of['height']! * 0.63, legs: 0.88, weight: of['weight']! * 0.5 + 0.1, eyeSize: of['eyeSize']! + 0.3, cheeks: of['cheeks']! + 0.3, elfEars: 0.35, earSize: of['earSize']! + 0.4 }), beards: 0 },
  'ancestry.elf': { shape: (of) => withShape(of, { height: of['height']! * 1.02, elfEars: 1.1, weight: of['weight']! - 0.3 }), beards: 0 },
}
const OUTFITS: Record<string, string> = { 'class.fighter': 'leather', 'class.wizard': 'mage-coat' }
/** Somebody whom nobody has described. The name decides, so that they look the same every time, and strangers look like ordinary people. */
function stranger({ name, pronoun, ancestry }: CreatureState, main: string | undefined): Record<string, string> {
  const random = chanceFrom(name)
  const figure = (pronoun ?? one(['she', 'he'], random)) === 'he' ? 'figure.person-man' : 'figure.person-woman'
  const { start } = FIGURES[figure]
  const { shape, ...looks } = anybody(start, random, false)
  const people = PEOPLES[ancestry ?? '']
  if (people?.beards !== undefined && start === 'man') looks.beard = random() < people.beards ? 'full' : 'none'
  const outfit = CLOTHES.find((it) => it.id === OUTFITS[main ?? '']) ?? CLOTHES[0]
  return { figure, ...looks, shape: people ? writeShape(people.shape(readShape(shape, start)), start) : shape, outfit: outfit.id, ...(outfit.id === 'traveller' ? { cloth: one(CLOTHS, random), trim: one(TRIMS, random) } : { cloth: outfit.main, trim: outfit.second }) }
}
const mainOf = (creature: CreatureState) => [...creature.progressions].filter((p) => p.id.startsWith('class.')).sort((a, b) => b.level - a.level)[0]?.id
/** Everything known about how somebody looks and sounds, as the editor writes it. What they were given goes before what their name says. */
function looksFor(creature: CreatureState): Readonly<Record<string, string>> {
  if (creature.definition) return {}
  const { looks } = creature
  if (looks?.['figure']) return looks
  return { ...(PEOPLE[creature.name] ?? stranger(creature, mainOf(creature))), ...looks }
}
/** Beards and brows have the color of the hair. `moves`, wings and a tail, the eyes, `trim`, `outfit` and `shape` are for the figures that sliders can shape. */
function made(name: string, { figure, moves, wings, wingColor, tail, tailColor, skin, cloth, hair, style, beard, eyes, otherEye, iris, pupil, trim, outfit, shape }: Readonly<Record<string, string>>): Partial<Look> {
  return {
    ...(skin ? { skin } : {}), ...(cloth ? { cloth, hat: 'none', cloak: null } : {}), ...(hair ? { hair: style === 'shaved' ? null : hair } : {}), ...(style ? { style } : {}),
    ...(hair && beard && beard !== 'none' ? { beard: hair, beardStyle: beard } : {}),
    ...(isPerson(figure) ? Object.fromEntries(Object.entries({ brows: hair, eyes, otherEye, iris, pupil, trim, clothes: outfit, shape, wings, wingColor, tail, tailColor, ...movesOf(figure, name, readMoves(moves)) }).filter(([, value]) => value)) : {}),
  } as Partial<Look>
}
export const voiceOf = (creature: CreatureState | undefined): string | null => (creature && (creature.definition ? VOICES[creature.definition] : looksFor(creature)['voice'])) ?? null
const SKINS = ['#e3b38f', '#c98f66', '#8f5a3a', '#6b4129', '#f0c9a8']
const HAIRS = ['#6b3a1e', '#1f1712', '#c79a4a', '#8a3b1c', '#d9d5cc', '#3b2a1c']

/** Shapes the figures can hold, by item. What is not listed is guessed from its hands and range. */
const SHAPES: [RegExp, string][] = [
  [/greatsword|bastard/, 'greatsword'], [/falchion|scimitar|sickle/, 'falchion'], [/dagger/, 'dagger'], [/greataxe|halberd/, 'greataxe'], [/axe/, 'axe'],
  [/sword|rapier/, 'sword'], [/hammer/, 'hammer'], [/club/, 'club'], [/mace|morningstar/, 'mace'], [/flail|chain/, 'flail'], [/glaive|guisarme/, 'glaive'],
  [/spear|javelin/, 'spear'], [/staff/, 'staff'], [/crossbow/, 'crossbow'], [/bow/, 'bow'], [/sling/, 'sling'], [/fishing-rod/, 'fishing-rod'],
]
const GLOWS: Record<string, string> = { 'feature.flaming': '#ff8a3a', 'feature.frost': '#8fe0ff', 'feature.shock': '#b9a6ff', 'feature.holy': '#fff0b0', 'feature.vicious': '#ff3a5a' }

export const shapeOf = (item: string, content: Content): string => {
  const weapon = content.item(item).weapon
  return SHAPES.find(([pattern]) => pattern.test(item))?.[1] ?? (weapon?.melee ? (weapon.hands === 'two' ? 'greatsword' : 'sword') : 'bow')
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
    if (definition.armor?.kind === 'heavy') result['hat'] = 'helmet'
    if (definition.armor?.kind === 'shield') result['shield'] = /tower/.test(item.base) ? 'tower' : /heavy/.test(item.base) ? 'heater' : 'round'
    if (slot === 'cloak') result['cloak'] = '#5a2f6a'
    if (!definition.weapon) continue
    const shape = shapeOf(item.base, w.content)
    result[slot === 'main-hand' ? 'weapon' : 'offHand'] = shape
    const magic = item.properties.map((p) => GLOWS[p.split(':')[0]!]).find(Boolean) ?? (item.enhancement >= 2 ? '#7aa2ff' : undefined)
    if (slot === 'main-hand' && magic) result['weaponGlow'] = magic
  }
  return result as Partial<Look>
}

/** A version of a creature without a drawing of its own looks like its kin. */
const drawingOf = (content: Content, definition: string): Look | undefined => MONSTERS[definition] ?? content.kin(definition).map((id) => MONSTERS[id]).find((it) => it !== undefined)
/** A figure for a stat block nobody has drawn yet. */
function guess(type: string): Look {
  if (type === 'animal' || type === 'magical beast') return { asset: 'figure.beast', kind: 'wolf', size: 0.55, fur: '#7a6248' }
  if (type === 'vermin') return { asset: 'figure.spider', size: 0.7 }
  if (type === 'outsider') return { asset: HUMANOID, skin: '#9a7a8a', eyes: '#ffe08a', cloth: '#3a3444' }
  if (type === 'undead') return { asset: HUMANOID, hunch: 0.4, skin: '#93a08a', eyes: '#d6ff6a', cloth: '#4f4a40' }
  return { asset: HUMANOID, skin: '#a5836a', cloth: '#6a5a44' }
}
/** Somebody of this kind, with what they usually carry; or the one creature of that name, if there is only one. Null: they are gone. */
export function lookOfKind(content: Content, state: GameState, key: string): Look | null {
  if (!content.has(key)) return state.creatures[key] ? look(state, content, (w) => lookOf(w, key)) : null
  return change(newGame(), content, (w) => lookOf(w, addMonster(w, key))).result
}
export function lookOf(w: World, id: string): Look {
  const creature = w.creature(id)
  let base: Look
  if (creature.definition) base = { ...(drawingOf(w.content, creature.definition) ?? guess(creature.type)) }
  else {
    const seed = hash(creature.name)
    base = { asset: HUMANOID, height: 1, skin: pick(SKINS, seed), hair: pick(HAIRS, seed >> 3), ...CLASSES[mainOf(creature) ?? ''], ...made(creature.name, looksFor(creature)) }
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
  const { figure } = looksFor(creature)
  return figure ? { ...base, asset: figure } : base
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
export const postureOf = (w: World, id: string): ActorView['posture'] =>
  w.creature(id).dead ? 'dead' : !w.isUp(id) || w.has(id, 'feature.asleep') || w.has(id, 'feature.knocked-out') ? 'lying' : w.rule(id, 'prone') ? 'prone' : 'standing'
export function healthOf(w: World, id: string): number {
  const max = w.stat(id, 'hp').total
  return max <= 0 ? 0 : Math.max(0, Math.min(1, w.hp(id) / max))
}
export function actorOf(w: World, id: string, at: { x: number; y: number; layer?: number }): ActorView {
  const creature = w.creature(id)
  return {
    id, look: lookOf(w, id), at: { x: at.x, y: at.y, ...heightAt(w.state, at) }, space: SPACE[sizeOf(w, id)], color: colorOf(w, creature), label: creature.name,
    health: healthOf(w, id), posture: postureOf(w, id), faint: Boolean(w.rule(id, 'invisible')), ours: w.state.party.some((it) => it.creature === id),
  }
}
/** How high a square of the fight lies, if it does not lie on the ground. */
export function heightAt({ encounter }: GameState, { x, y, layer = 0 }: { x: number; y: number; layer?: number }): { height?: number } {
  const height = encounter?.map.heights?.[layer === 0 ? `${x},${y}` : `${x},${y},${layer}`]
  return height ? { height } : {}
}
/** Everyone in the fight, as the stage wants them. */
export const actorsOf = (state: GameState, content: Content): ActorView[] =>
  look(state, content, (w) => Object.entries(state.encounter?.positions ?? {}).map(([id, at]) => actorOf(w, id, at)))
/** What one can have painted from a portrait: the looks of every game, and those that this one gives its leanings. */
export const looksToPaint = (content: Content): PaintedLook[] =>
  [...LOOKS, ...content.leanings.flatMap((l) => l.steps.flatMap(({ look, name, paint }) => (look !== undefined && paint !== undefined ? [{ id: look, name, words: paint }] : [])))]
