// The player makes a hero before the game begins. This holds what was chosen so far and gives the scene with that hero in it. No window, no camera.
// Nothing is chosen at first. Whatever nobody has said yet has a value to draw and to count with, but it is still open: `choice.said` knows the difference.
// What there is to decide, chapter by chapter: chapters.ts.
import { BEARDS, CLOTHES, CRACK_KINDS, EAR_KINDS, EYES, GLOW_KINDS, glowOf, heroVoices, IRIS_KINDS, PEOPLE, PERSON_HAIR, type PersonId, PUPIL_KINDS, SCALE_KINDS, TAIL_KINDS } from '@fukuro/assets-heroes'
import { FACES, FACIAL, readShape, withFace, withShape, writeShape, type Shape } from '@fukuro/body'
import { prepare, type Prepared, type Scene, type SceneCreature } from '@fukuro/crpg'
import type { Likeness } from '@fukuro/portraits'
import { ABILITIES, addHero, alignmentAt, change, bareId, birthright, heroKinds, lastingPicks, makeHero, pointsFor, SCORE_COST, type Ability, type Ancestry, type Archetype, type Background, type Birthright, type Content, type Favor, type HeroKind, type HeroScores, type HeroSpec, isOpen, leaningShown, outlook, type OutlookStep, type GameState, type Leaning, type LevelUp, type Made, newGame, type OpenPicks, type Picks, raisedAtBirth, sayTrait, splitChoice, suited, toggleTrait, unmadeHero } from '@fukuro/rules'
import { asPeople, dyesOf, featureLooks, peopleLooks, type PeopleLooks } from './looks.ts'
import { levelSheet, type LevelSheet } from './level.ts'
import { anybody, CLOTHS, HAIRS, one, SCALES, SKINS, TRIMS } from './anybody.ts'
import { chaptersOf } from './chapters.ts'
import type { Again } from './anew.ts'
import type { Chooser } from './picking.ts'

export { CLOTHS, HAIRS, SCALES, SKINS, TRIMS }
export { EYES, IRIS_KINDS, PUPIL_KINDS }
/** What is there on some peoples, and is chosen among what theirs has. */
export const GROWTHS = { ears: EAR_KINDS, tail: TAIL_KINDS, cracks: CRACK_KINDS } as const
export type Growth = keyof typeof GROWTHS
/** How the eyes are drawn. */
const GAZES = { iris: IRIS_KINDS, pupil: PUPIL_KINDS, eyeGlow: GLOW_KINDS } as const
export type Gaze = keyof typeof GAZES
/** How old a hero is whom chance makes. The slider goes further. */
export const HERO_AGES = [25, 35] as const
/** What there is to wear. Its colors are where it begins. */
export const OUTFITS = CLOTHES
/** The pronouns belong to the figure: nobody chooses them on their own. */
export const FIGURES = [{ id: 'figure.person-woman', name: 'Woman', pronoun: 'she' }, { id: 'figure.person-man', name: 'Man', pronoun: 'he' }] as const satisfies readonly { id: PersonId; name: string; pronoun: string }[]
export const STYLES = [...PERSON_HAIR.map(({ id, name }) => ({ id, name })), { id: 'shaved', name: 'Shaved' }]
export const BEARD_STYLES = [{ id: 'none', name: 'No beard' }, ...BEARDS.map(({ id, name }) => ({ id, name }))]
/** What a hero can be called by somebody who has no idea yet. A scene can bring its own: `chosen: { names: [...] }`. */
export const NAMES = { she: ['Marit', 'Ilse', 'Thea', 'Runa', 'Edda', 'Wilma', 'Hedwig', 'Alva'], he: ['Anselm', 'Jorin', 'Veit', 'Korbin', 'Hauke', 'Ruben', 'Falk', 'Emil'] } as const
/** Points for the scores of a hero, as in the usual rules for heroic adventures. */
export const POINTS = 20
export const [LOWEST, HIGHEST] = [Math.min(...Object.keys(SCORE_COST).map(Number)), Math.max(...Object.keys(SCORE_COST).map(Number))]
export const LONGEST_NAME = 24

/** `eyes` is the color of both, unless `otherEye` says something else about the right one. `shape` is one line, such as "height 172, weight 0.35", with whatever the sliders have changed. */
export interface Looks { figure: string; skin: string; hair: string; style: string; beard: string; eyes: string; otherEye: string; iris: string; pupil: string; /** Whether the eyes glow: `none` or `glowing`. */ eyeGlow: string; /** Animal ears and a tail, for peoples that have them. */ ears: string; tail: string; /** Where scales grow and their color, for those who have them. Empty: as their blood says. */ scales: string; scaleColor: string; /** How the skin has cracked, and what glows there. `none`: nothing. Empty for those who have no cracks. */ cracks: string; crackColor: string; outfit: string; cloth: string; trim: string; shape: string; voice: string }
export type Alignment = NonNullable<HeroSpec['alignment']>
/** What somebody says about their hero. The scores, the name and whatever is picked from a list speak for themselves. */
export type Said = 'species' | 'sex' | 'looks' | 'background' | 'stands' | 'class' | 'archetype' | 'freeScore' | 'otherScore' | 'favored'
export interface Choice {
  said: readonly Said[]
  /** Empty: still open. */
  name: string; kind: string; archetypes: string[]; scores: HeroScores; freeScore: Ability; /** Only counts with a trait that raises two. */ otherScore: Ability
  ancestry: string; /** Traits instead of the usual ones of their species. */ traits: string[]; background: string | null; /** What the first level brings for the favored class. */ favored: Favor | null
  alignment: Alignment; looks: Looks; portrait: Likeness | null; /** Feats, skills and spells somebody has picked. */ picks: Picks
}
/** Where everybody begins. */
const EVEN = Object.fromEntries(ABILITIES.map((a) => [a, 10])) as HeroScores
/** So many steps can be taken back. */
const STEPS = 60
/** Nobody has said yet what they look like: they are of clay, and in the dark as long as nobody has said a word. */
const CLAY = { scales: 'none', cracks: 'none', skin: '#8d8781', hair: '#6d6863', eyes: '#8d8781', otherEye: '', cloth: '#77716b', trim: '#8a847d' }
const DARK = { scales: 'none', cracks: 'none', skin: '#0d1517', hair: '#0a1113', eyes: '#0d1517', otherEye: '', cloth: '#0b1315', trim: '#0f191b' }

/** The hero of this scene whom the player makes, if there is one. */
export const chosenIn = (scene: Scene): SceneCreature | null => scene.creatures.find((c) => c.hero && c.chosen) ?? null
/** What the scene says about them: which ways to begin, and what they carry in any case. */
const wishes = ({ chosen }: SceneCreature) => (Array.isArray(chosen) ? { kinds: chosen, peoples: undefined, names: undefined, with: undefined } : typeof chosen === 'object' ? chosen : { kinds: undefined, peoples: undefined, names: undefined, with: undefined })
export function kindsFor(entry: SceneCreature, all: readonly HeroKind[]): HeroKind[] {
  const { kinds = [] } = wishes(entry)
  const some = all.filter((kind) => kinds.includes(bareId(kind.id)))
  // Names that nobody knows allow everything, rather than nothing.
  return some.length > 0 ? some : [...all]
}

/** The peoples to choose from: those the scene names, or only that of its hero. */
export function peoplesFor(entry: SceneCreature, all: readonly Ancestry[]): Ancestry[] {
  const { peoples = [] } = wishes(entry)
  const some = peoples.flatMap((name) => all.filter((it) => bareId(it.id) === name))
  return some.length > 0 ? some : all.filter((it) => it.id === entry.hero!.ancestry)
}
/** A species to choose. `kinds`: its subspecies, by the names they have below it. Without any it is `people` itself. */
export interface Species { name: string; people: Ancestry; kinds: { id: string; name: string; text: string }[] }
/** Subspecies of one species come together, where the first of them stands. One that is alone is a species like any other. */
export function speciesOf(peoples: readonly Ancestry[]): Species[] {
  return peoples.flatMap((people, i): Species[] => {
    const all = people.kin === undefined ? [people] : peoples.filter((it) => it.kin === people.kin)
    if (all.length === 1) return [{ name: people.name, people, kinds: [] }]
    if (peoples.indexOf(all[0]!) !== i) return []
    return [{ name: people.kin!, people, kinds: all.map(({ id, name, kin, text = '' }) => ({ id, name: below(name, kin!), text })) }]
  })
}
/** "Marshfolk of the Reeds" is called "Of the Reeds" below "Marshfolk". */
function below(name: string, kin: string): string {
  const rest = name.startsWith(`${kin} `) ? name.slice(kin.length + 1).trim() : name
  return `${rest.charAt(0).toUpperCase()}${rest.slice(1)}`
}
/** The best score that is not raised yet. */
const nextBest = (scores: HeroScores, but: Ability): Ability => ABILITIES.filter((a) => a !== but).reduce((best, a) => (scores[a] > scores[best] ? a : best))

/** What a class wears to begin with. */
const worn = (kind: HeroKind, id = kind.look?.['outfit']): Pick<Looks, 'outfit' | 'cloth' | 'trim'> => {
  const outfit = OUTFITS.find((it) => it.id === id) ?? OUTFITS[0]
  return { outfit: outfit.id, cloth: typeof kind.look?.['cloth'] === 'string' ? kind.look['cloth'] : outfit.main, trim: outfit.second }
}

/** Whether the eyes of this people glow as long as nobody says otherwise. */
const usualGlow = ({ looks, choices }: PeopleLooks): string => glowOf({ iris: looks['iris'] ?? choices.iris?.[0], eyeGlow: looks['eyeGlow'] ?? choices.eyeGlow?.[0] })
/** What the eyes of somebody are like of whose people nothing is known. */
const ORDINARY = { iris: 'plain', pupil: 'round' } as const
/** The ears, the tail and the eyes that one of this people has. What they do not have is empty. `was`: the people they were of before. */
const grown = (will: PeopleLooks, now: Partial<Looks> = {}, was?: PeopleLooks): Pick<Looks, Growth | 'eyeGlow'> & Partial<Pick<Looks, Gaze>> => {
  const { choices } = will
  const own = (word: Growth) => { const all = choices[word] ?? []; return all.includes(now[word] ?? '') ? now[word]! : all[0] ?? '' }
  const gaze = (['iris', 'pupil'] as const).flatMap((word) => {
    const all = choices[word]
    if (all?.length) return all.includes(now[word] ?? '') ? [] : [[word, all[0]!]]
    // Eyes that came with a people stay with it. Those that somebody has chosen stay as they are.
    const left = now[word] === (was?.looks[word] ?? was?.choices[word]?.[0]) || GAZES[word].some((it) => it.id === now[word] && it.theirs)
    return now[word] && left ? [[word, ORDINARY[word]]] : []
  })
  const kept = now.eyeGlow && was && now.eyeGlow !== usualGlow(was) && (choices.eyeGlow?.includes(now.eyeGlow) ?? true)
  return { ears: own('ears'), tail: own('tail'), cracks: own('cracks'), ...Object.fromEntries(gaze), eyeGlow: kept ? now.eyeGlow! : usualGlow(will) }
}
/** Looks from before the glow of the eyes was a choice of its own. */
const settled = <T extends Partial<Looks>>(looks: T): T => (looks.iris && !looks.eyeGlow ? { ...looks, eyeGlow: glowOf(looks), ...(looks.iris === 'glowing' ? { iris: 'plain' } : {}) } : looks)
/** Only what somebody has said. */
const bare = (looks: object): Record<string, string> => Object.fromEntries(Object.entries(looks).filter(([, value]) => value !== ''))
const eyesOf = ({ eyes }: PeopleLooks): string => eyes[0] ?? EYES[2]
/** The skin, the hair and the glow in the cracks that one of this people has. What fits stays, and what came with the people before goes with it. */
const dyed = (will: PeopleLooks, now: Partial<Looks> = {}, was?: PeopleLooks): Pick<Looks, 'skin' | 'hair' | 'crackColor'> => {
  const own = (word: 'skin' | 'hair' | 'crackColor', hue: 'skins' | 'hairs' | 'cracks', usual: string) => {
    const mine = now[word]
    if (will[hue].length > 0) return mine && will[hue].includes(mine) ? mine : will[hue][0]!
    return mine && !was?.[hue].includes(mine) ? mine : usual
  }
  return { skin: own('skin', 'skins', SKINS[1]!), hair: own('hair', 'hairs', HAIRS[2]!), crackColor: will.choices.cracks?.length ? own('crackColor', 'cracks', 'none') : '' }
}

export interface MakingDeps {
  content: Content; changed: () => void; done: (scene: Scene | null) => void
  /** Somebody who was left half done. */
  from?: Choice | null
  /** The day begins on the road, so the player prepares it. Without that it is prepared for them, because the scene begins with a fight. */
  daybreak?: boolean
  /** The game has mythic paths in mind. They cannot be chosen yet; their place is shown. */
  mythic?: boolean
  /** They have been playing for a while and learn everything anew: who they are stays. */
  again?: Again | null
}
interface Shown { choice: Choice; tried: Partial<Choice> | null; scene: Scene; prepared: Prepared }
export class Making implements Chooser {
  readonly fresh = true
  readonly key: string
  readonly mythic: boolean
  readonly again: Again | null
  readonly content: Content
  readonly kinds: HeroKind[]
  readonly peoples: Ancestry[]
  choice: Choice
  /** The camera is close to the face, or shows the whole figure. */
  near: 'body' | 'face' = 'body'
  #scene: Scene
  #changed: () => void
  #done: (scene: Scene | null) => void
  #daybreak: boolean
  #first: Choice
  #before: Choice[] = []
  /** The slider that was moved last: all of its small steps are one step back. */
  #same = ''
  /** What somebody is only looking at. */
  #tried: Partial<Choice> | null = null
  #made = new Map<string, Made>()
  #blood = new WeakMap<Made, readonly string[]>()
  #sheet: { made: Made; sheet: LevelSheet } | null = null
  #shown: Shown | null = null
  constructor(scene: Scene, { content, changed, done, from = null, daybreak = true, mythic = false, again = null }: MakingDeps) {
    const entry = chosenIn(scene)
    if (!entry?.hero) throw new Error('nobody in this scene is made by the player')
    this.#scene = scene
    this.content = content
    this.#changed = changed
    this.#done = done
    this.#daybreak = daybreak
    this.mythic = mythic
    this.again = again
    this.key = entry.key
    this.kinds = kindsFor(entry, heroKinds(content))
    if (this.kinds.length === 0) throw new Error('this game has no way to begin: it needs a hero-kind')
    const { hero } = entry
    this.peoples = peoplesFor(entry, content.ofKind('ancestry'))
    const people = this.peoples.find((it) => it.id === hero.ancestry) ?? this.peoples[0]!
    const kind = this.kinds.find((it) => it.class === hero.classes[0]?.id) ?? this.kinds[0]!
    const { figure: before, style, outfit, ...looks }: Partial<Looks> = settled(hero.looks ?? {})
    const figure = FIGURES.find((it) => it.id === before) ?? FIGURES.find((it) => before && it.name.toLowerCase() === before.slice('figure.'.length)) ?? FIGURES.find((it) => it.pronoun === hero.pronoun) ?? FIGURES[0]
    // Where there is only one, nobody has to choose.
    const said: Said[] = [...(this.peoples.length === 1 ? ['species' as const] : []), ...(this.kinds.length === 1 ? ['class' as const] : [])]
    this.#first = {
      said, name: '', kind: kind.id, archetypes: [], scores: { ...EVEN }, freeScore: kind.freeScore, otherScore: nextBest(kind.scores, kind.freeScore), ancestry: people.id, traits: [], background: null, favored: null, alignment: hero.alignment ?? 'N', portrait: null, picks: {},
      looks: { figure: figure.id, ...dyed(peopleLooks(content, people.id)), style: STYLES.some((it) => it.id === style) ? style! : PEOPLE[figure.id].hair, beard: 'none', eyes: eyesOf(peopleLooks(content, people.id)), otherEye: '', iris: 'plain', pupil: 'round', scales: '', scaleColor: '', ...grown(peopleLooks(content, people.id)), shape: writeShape(asPeople(readShape('', PEOPLE[figure.id].start), people.id, content), PEOPLE[figure.id].start), ...worn(kind, OUTFITS.find((it) => it.id === outfit)?.id), voice: heroVoices()[0] ?? '', ...Object.fromEntries(Object.entries(looks).filter(([, value]) => value)) },
    }
    if (again) {
      const { name, traits = [], background = null, looks: mine = {} } = hero
      const { looks: usual } = this.#first
      const kept = Object.fromEntries(Object.entries(settled(mine)).filter(([key]) => key in usual)) as Partial<Looks>
      this.#first = { ...this.#first, said: [...new Set([...said, 'species', 'sex', 'looks', 'background', 'stands'] as const)], name, traits, background, portrait: entry.portrait ?? null, looks: { ...usual, ...kept, figure: usual.figure } }
    }
    this.choice = from ? { ...from, looks: settled(from.looks) } : this.#first
  }

  // ---- choosing ----

  /** `same`: one of many small steps, such as those of a slider. All of them are one step back. */
  set(part: Partial<Choice>, same = ''): void { this.#go({ ...this.choice, ...part }, same) }
  #go(choice: Choice, same = ''): void {
    if (same === '' || same !== this.#same) this.#before = [...this.#before.slice(1 - STEPS), this.choice]
    this.#same = same
    this.#tried = null
    this.choice = choice
    this.#changed()
  }
  get canUndo(): boolean { return this.#before.length > 0 }
  undo(): void {
    const before = this.#before.at(-1)
    if (!before) return
    this.#before = this.#before.slice(0, -1)
    this.#same = ''
    this.#tried = null
    this.choice = before
    this.#changed()
  }
  /** Nobody again. */
  anew(): void { this.#go(this.#first) }
  get untouched(): boolean { return this.choice === this.#first }
  has(...what: Said[]): boolean { return what.every((it) => this.choice.said.includes(it)) }
  #and(...what: Said[]): Pick<Choice, 'said'> { return { said: [...new Set([...this.choice.said, ...what])] } }
  /** Species and class are known: only then the rules can say how much there is to pick. */
  get known(): boolean { return this.has('species', 'class') }
  look(part: Partial<Looks>, same = ''): void { this.set({ looks: { ...this.choice.looks, ...part } }, same) }
  figure(id: string): void { this.set({ ...this.#as(id), ...this.#and('sex') }) }
  #as(id: string): Partial<Choice> {
    const next = FIGURES.find((it) => it.id === id)
    const { looks } = this.choice
    if (!next || id === looks.figure) return {}
    // What makes somebody a woman or a man comes from the new figure, and so does hair that nobody has chosen.
    const { build: _build, faceBuild: _face, ...kept } = this.#changes
    return { looks: { ...looks, figure: id, shape: writeShape(withShape(this.#usual(next.id), kept), PEOPLE[next.id].start), ...(looks.style === PEOPLE[this.#person].hair ? { style: PEOPLE[next.id].hair } : {}), ...(next.pronoun === 'she' ? { beard: 'none' } : {}) } }
  }
  get #person(): PersonId { return FIGURES.find((it) => it.id === this.choice.looks.figure)?.id ?? FIGURES[0].id }
  /** How one of this people looks before anybody touches the sliders. */
  #usual(id: PersonId, ancestry = this.choice.ancestry): Shape { return asPeople(readShape('', PEOPLE[id].start), ancestry, this.content) }
  /** What the sliders have changed. */
  get #changes(): Record<string, number> { const usual = this.#usual(this.#person); return Object.fromEntries(Object.entries(this.shape).filter(([key, value]) => value !== usual[key])) }
  /** Where every slider stands. */
  get shape(): Shape { return readShape(this.choice.looks.shape, PEOPLE[this.#person].start) }
  set shape(shape: Shape) { this.look({ shape: writeShape(shape, PEOPLE[this.#person].start) }) }
  slide(key: string, value: number): void { this.look({ shape: writeShape(withShape(this.shape, { [key]: value }), PEOPLE[this.#person].start) }, `slide ${key}`) }
  /** Several at once. */
  slides(to: Shape): void { this.shape = withShape(this.shape, to) }
  /** The faces there are for this figure, and which one it is. Null if somebody has changed it. */
  get faces(): string[] { return FACES[PEOPLE[this.#person].start].map((it) => it.name) }
  #faceCalled(name: string): Shape {
    const { start } = PEOPLE[this.#person]
    const shape = asPeople(withFace(readShape('', start), start, name), this.choice.ancestry, this.content)
    return Object.fromEntries(FACIAL.map((key) => [key, shape[key]!]))
  }
  get face(): string | null { const { shape } = this; return this.faces.find((name) => Object.entries(this.#faceCalled(name)).every(([key, value]) => shape[key] === value)) ?? null }
  set face(name: string) { this.shape = withShape(this.shape, this.#faceCalled(name)) }
  /** Sliders back to where they began. */
  asBegun(keys: readonly string[]): void { const usual = this.#usual(this.#person); this.shape = withShape(this.shape, Object.fromEntries(keys.map((key) => [key, usual[key]]))) }
  begun(keys: readonly string[]): boolean { return keys.every((key) => !(key in this.#changes)) }
  /** Another class: what is picked for the class itself is open again, and what does not fit any more falls out. Clothes that nobody has touched change along. */
  kind(id: string): void {
    if (id === this.choice.kind && this.has('class')) return
    const { feats, skills } = this.choice.picks
    this.set({ ...this.#in(id), archetypes: [], picks: { ...(feats ? { feats } : {}), ...(skills ? { skills } : {}) }, said: [...new Set([...this.choice.said.filter((it) => it !== 'archetype'), 'class' as const])] })
  }
  #in(id: string): Partial<Choice> {
    const [before, next] = [this.now, this.kinds.find((it) => it.id === id)]
    if (!next) return {}
    const { looks, said } = this.choice
    const [was, will] = [worn(before), worn(next)]
    const untouched = looks.cloth === was.cloth && looks.outfit === was.outfit && looks.trim === was.trim
    return { kind: id, ...(said.includes('freeScore') ? {} : { freeScore: next.freeScore, otherScore: nextBest(next.scores, next.freeScore) }), looks: { ...looks, ...(untouched && !this.again ? will : {}) } }
  }
  /** The archetypes of the class. */
  get archetypes(): Archetype[] { return this.content.ofKind('archetype').filter((it) => it.of === this.now.class) }
  /** One of them, or the class as it is written. */
  archetype(id: string | null): void {
    const archetypes = id ? [id] : []
    const { scores, freeScore } = suited(this.content, this.kinds.find((it) => it.id === this.choice.kind)!, archetypes)
    this.set({ archetypes, ...(this.choice.said.includes('freeScore') ? {} : { freeScore, otherScore: nextBest(scores, freeScore) }), ...this.#and('archetype') })
  }
  get backgrounds(): Background[] { return this.content.ofKind('background').sort((a, b) => a.order - b.order) }
  background(id: string): void { this.set({ background: id, ...this.#and('background') }) }
  /** What the first level brings for the favored class. */
  favor(what: Favor): void { this.set({ favored: what, ...this.#and('favored') }) }
  /** Another species brings its own traits, and its own body for whatever the sliders have left alone. */
  people(id: string): void {
    if (!this.peoples.some((it) => it.id === id) || (id === this.choice.ancestry && this.has('species'))) return
    this.set({ ...this.#born(id), ...this.#and('species') })
  }
  #born(id: string): Partial<Choice> {
    if (id === this.choice.ancestry) return {}
    const { looks } = this.choice
    const [was, will] = [this.theirs, peopleLooks(this.content, id)]
    return { ancestry: id, traits: [], looks: { ...looks, ...grown(will, looks, was), ...dyed(will, looks, was), ...(looks.eyes === eyesOf(was) ? { eyes: eyesOf(will) } : {}), shape: writeShape(withShape(this.#usual(this.#person, id), this.#changes), PEOPLE[this.#person].start) } }
  }
  /** Tries something on without choosing it. Nothing: back to what is chosen. */
  try(what: 'species' | 'sex' | 'class' | null, id = ''): void {
    const part = what === 'species' ? this.#born(id) : what === 'sex' ? this.#as(id) : what === 'class' ? this.#in(id) : null
    const tried = part && { ...part, ...this.#and(what!) }
    if (JSON.stringify(tried) === JSON.stringify(this.#tried)) return
    this.#tried = tried
    this.#changed()
  }
  /** What their people says about how all of them look, and what there is to choose. */
  get theirs(): PeopleLooks { return peopleLooks(this.content, this.choice.ancestry) }
  /** The ears or tails there are for this people. */
  growths(word: Growth): { id: string; name: string }[] { return (this.theirs.choices[word] ?? []).flatMap((id) => GROWTHS[word].filter((it) => it.id === id)) }
  /** What an iris or a pupil of this people can be like. Nothing: all of them have the same. A people that says nothing has everything but what is left to those that name it. */
  gazes(word: Gaze): { id: string; name: string }[] {
    const { looks, choices } = this.theirs
    if (looks[word] !== undefined) return []
    return GAZES[word].filter((it) => choices[word]?.includes(it.id) ?? !it.theirs)
  }
  /** Where scales can grow on them, the usual place first. Nothing: neither their people nor anything they have picked says that they have any. */
  get scales(): { id: string; name: string }[] { const all = this.#scalesOf(this.choice); return all.length > 0 ? [...all, 'none'].flatMap((id) => SCALE_KINDS.filter((it) => it.id === id)) : [] }
  /** The place of the scales as they are now, whoever has chosen it. */
  get scaled(): string { const all = this.scales; return (all.find((it) => it.id === this.choice.looks.scales) ?? all[0])?.id ?? '' }
  #scalesOf(choice: Choice): string[] {
    const made = this.madeOf(choice)
    if (!this.#blood.has(made)) this.#blood.set(made, change(newGame({ fingerprint: this.content.fingerprint }), this.content, (w) => featureLooks(w, addHero(w, made.spec))).result.choices.scales ?? [])
    return [...new Set([...peopleLooks(this.content, choice.ancestry).choices.scales ?? [], ...this.#blood.get(made)!])].filter((it) => it !== 'none')
  }
  /** Scales that somebody has chosen go when the blood goes that brought them. */
  #scaly<T extends object>(choice: Choice, looks: T): T { const { scales, scaleColor } = looks as Partial<Looks>; return (scales || scaleColor) && this.#scalesOf(choice).length === 0 ? { ...looks, scales: '', scaleColor: '' } : looks }
  /** Colors for the eyes: those of their people first. */
  get eyes(): string[] { return [...new Set([...this.theirs.eyes, ...EYES])] }
  /** Those for the skin. A people that has its own has no others. */
  get skins(): readonly string[] { const { skins } = this.theirs; return skins.length > 0 ? skins : SKINS }
  get hairs(): string[] { return [...new Set([...this.theirs.hairs, ...HAIRS])] }
  /** What can glow in the cracks of their skin. */
  get embers(): readonly string[] { return this.theirs.cracks }
  /** Traits that ask what they are for, and what was said. Null: nothing yet. */
  get asking(): { feature: string; what: string | null }[] { const { features, open } = this.birth; return features.map(splitChoice).filter(([feature]) => this.content.feature(feature).asks).map(([feature, what]) => ({ feature, what: open.includes(feature) ? null : what })) }
  say(feature: string, what: string): void { this.set({ traits: sayTrait(this.content, this.choice.ancestry, this.choice.traits, feature, what) }) }
  /** A trait instead of others, or back to those. */
  trait(feature: string): void { this.set({ traits: toggleTrait(this.content, this.choice.ancestry, this.choice.traits, feature) }) }
  /** The scores that are raised by birth and by choice, as far as somebody has said which. */
  get gifted(): Ability[] { return (['freeScore', 'otherScore'] as const).slice(0, this.birth.freeScores).filter((it) => this.has(it)).map((it) => this.choice[it]) }
  /** Raises this score, or takes that back. Where all are given away, the last one goes there. */
  gift(ability: Ability): void {
    const places = (['freeScore', 'otherScore'] as const).slice(0, this.birth.freeScores)
    if (places.length === 0) return
    const mine = places.find((it) => this.has(it) && this.choice[it] === ability)
    if (mine) return this.set({ said: this.choice.said.filter((it) => it !== mine) })
    const place = places.find((it) => !this.has(it)) ?? places.at(-1)!
    const other = place === 'freeScore' ? 'otherScore' : 'freeScore'
    // Two places never hold the same score, not even as long as one of them is open.
    this.set({ [place]: ability, ...(this.choice[other] === ability ? { [other]: this.choice[place] } : {}), ...this.#and(place) })
  }
  /** What they are, with what suits it. */
  get now(): HeroKind { return suited(this.content, this.kinds.find((it) => it.id === this.choice.kind)!, this.choice.archetypes) }
  /** What a hero can stand for: the leanings that decide about the alignment, as far as players see them. */
  get stands(): Leaning[] { return this.content.leanings.filter((l) => leaningShown(l) && l.alignment.some((a) => a.at !== undefined)) }
  /** Everything one can stand for: a row for each place of the first leaning, a column for each of the second, the high ends first. */
  get compass(): Alignment[][] {
    const [first, second] = this.stands
    const places = (leaning: Leaning) => [...new Set([leaning.start, ...leaning.alignment.flatMap((a) => a.at ?? [])])].sort((a, b) => b - a)
    if (!first) return []
    return places(first).map((up) => { const row = alignmentAt(first, up, 'N'); return second ? places(second).map((at) => alignmentAt(second, at, row)) : [row] })
  }
  align(alignment: Alignment): void { this.set({ alignment, ...this.#and('stands') }) }
  /** Points that are left. */
  get left(): number { return POINTS - pointsFor(this.choice.scores) }
  canStep(ability: Ability, by: 1 | -1): boolean {
    const score = this.choice.scores[ability] + by
    return score >= LOWEST && score <= HIGHEST && POINTS - pointsFor({ ...this.choice.scores, [ability]: score }) >= 0
  }
  step(ability: Ability, by: 1 | -1): void {
    if (this.canStep(ability, by)) this.set({ scores: { ...this.choice.scores, [ability]: this.choice.scores[ability] + by } }, `score ${ability}`)
  }
  /** What one more point in it costs. Null: it is as high as it can be bought. */
  priceOf(ability: Ability): number | null { const now = this.choice.scores[ability]; return now >= HIGHEST ? null : SCORE_COST[now + 1]! - SCORE_COST[now]! }
  /** The next name of the list, for whoever has no idea. */
  anotherName(): void {
    const { pronoun } = FIGURES.find((it) => it.id === this.choice.looks.figure) ?? FIGURES[0]
    const names: readonly string[] = wishes(this.#entry).names ?? NAMES[pronoun]
    this.set({ name: names[(names.indexOf(this.choice.name) + 1) % names.length]! }, 'name')
  }
  /** One more letter, as somebody writes who picks them one by one: large at the beginning of a word. */
  letter(c: string): void {
    const { name } = this.choice
    if (name.length < LONGEST_NAME) this.set({ name: `${name}${this.begins ? c.toUpperCase() : c.toLowerCase()}` }, 'name')
  }
  erase(): void { this.set({ name: this.choice.name.slice(0, -1) }, 'name') }
  /** The next letter begins a word. */
  get begins(): boolean { return /(^|[ '-])$/.test(this.choice.name) }
  /** Somebody of this species whom one could be. The clothes stay those of the class. `random` gives numbers from 0 to 1. */
  stranger(random: () => number, odd = false): Partial<Looks> {
    const { start } = PEOPLE[this.#person]
    const { shape, ...looks } = anybody(start, random, odd, HERO_AGES)
    const { choices } = this.theirs
    const other = Object.fromEntries(([...Object.keys(GROWTHS), ...Object.keys(GAZES)] as (Growth | Gaze)[]).flatMap((word) => (word !== 'eyeGlow' && choices[word]?.length ? [[word, one(choices[word], random)]] : [])))
    return { ...looks, eyeGlow: usualGlow(this.theirs), ...other, ...dyesOf(this.theirs, (all) => one(all, random)), shape: writeShape(asPeople(readShape(shape, start), this.choice.ancestry, this.content), start) }
  }
  /** Takes these looks: from now on they are somebody. */
  be(looks: Partial<Looks>): void { this.set({ looks: { ...this.choice.looks, ...looks }, ...this.#and('looks') }) }
  /** Other looks by chance, clothes too. Name, class and scores stay. */
  surprise(random: () => number): void { this.be({ ...this.stranger(random, true), outfit: one(OUTFITS, random).id, cloth: one(CLOTHS, random), trim: one(TRIMS, random) }) }
  lookAt(near: 'body' | 'face'): void {
    if (this.near === near) return
    this.near = near
    this.#changed()
  }

  // ---- the hero ----

  get ancestry(): Ancestry { return this.content.ancestry(this.choice.ancestry) }
  /** What their people gives them, with the traits they have chosen instead of others. */
  get birth(): Birthright { return birthright(this.content, this.choice.ancestry, this.choice.traits) }
  /** With what the ancestry adds. */
  total(ability: Ability): number {
    return this.choice.scores[ability] + (this.ancestry.scores[ability] ?? 0) + (this.gifted.includes(ability) ? 2 : 0)
  }
  get #entry(): SceneCreature { return this.#scene.creatures.find((c) => c.key === this.key)! }
  /** The hero as far as they are said. Working one out takes a moment, so those of the last steps are remembered. */
  get made(): Made { return this.madeOf(this.choice) }
  /** Somebody else in their place, to see what one more choice would bring. */
  madeOf(choice: Choice): Made {
    const { kind, archetypes, scores, freeScore, otherScore, ancestry, traits, background, favored, alignment, picks, said } = choice
    const key = JSON.stringify([kind, archetypes, scores, freeScore, otherScore, ancestry, traits, background, favored, alignment, picks, said.filter((it) => it === 'freeScore' || it === 'otherScore')])
    const known = this.#made.get(key)
    if (known) return known
    const made = makeHero(this.content, this.kinds.find((it) => it.id === kind)!, this.#asked(choice))
    if (this.#made.size > 80) this.#made.delete(this.#made.keys().next().value!)
    this.#made.set(key, made)
    return made
  }
  #asked(choice: Choice) {
    const { scores, freeScore, otherScore, ancestry, traits, favored, alignment, background, archetypes, said } = choice
    const free = birthright(this.content, ancestry, traits).freeScores
    // The rules always raise a score. As long as nobody has said which, that is taken off again.
    const open = raisedAtBirth(choice, free).filter((_, i) => !said.includes(i === 0 ? 'freeScore' : 'otherScore'))
    const mine = { ...scores }
    for (const a of open) mine[a] -= 2
    return {
      name: this.#entry.hero!.name, ancestry, alignment, scores: mine, freeScore, favored, archetypes, picks: this.#explicit(choice), ...(background ? { background } : {}), ...(traits.length > 0 ? { traits } : {}), ...(free > 1 ? { otherScore } : {}),
    }
  }
  /** Everything as it was picked, and nothing where nobody has picked: the rules would fill the rest with what suits the class. */
  #explicit({ kind, archetypes, picks }: Choice): Picks {
    const { class: cls } = this.kinds.find((it) => it.id === kind)!
    const choices = [this.content.progression(cls), ...archetypes.map((it) => this.content.archetype(it))].flatMap((it) => Object.keys(it.choices))
    return {
      feats: picks.feats ?? [], skills: picks.skills ?? {}, choices: { ...picks.choices, [cls]: { ...Object.fromEntries(choices.map((it) => [it, []])), ...picks.choices?.[cls] } },
      spells: { ...picks.spells, [cls]: { known: picks.spells?.[cls]?.known ?? [], ...(this.#daybreak ? { prepared: [] } : {}) } },
    }
  }
  /** What the lists leave open. What is prepared for a day belongs to that day, and has its own page in the game. */
  get open(): OpenPicks { return lastingPicks(this.made.open) }
  /** Why the game cannot begin like this, or null. */
  get wrong(): string | null {
    const open = chaptersOf(this).filter((it) => it.left > 0)
    return open.length > 0 ? `Still open: ${open.map((it) => it.name).join(', ')}.` : this.made.faults[0] ?? null
  }
  get incomplete(): boolean { return !this.known || isOpen(this.open) }

  // ---- feats, skills and spells ----

  /** Everything there is to pick, and what is picked: the same sheet as for a new level. */
  get sheet(): LevelSheet {
    const { made } = this
    if (this.#sheet?.made !== made) {
      const { state, id } = unmadeHero(this.content, this.now, this.#asked(this.choice))
      this.#sheet = { made, sheet: levelSheet(state, this.content, id, made.picks) }
    }
    return this.#sheet!.sheet
  }
  /** What the class has in its hands and what it has learned, for feats that are for one weapon or one skill. */
  get things(): string[] { return [...this.#gear(this.now.equipment).map((it) => it.item), ...Object.keys(this.made.picks.skills ?? {})] }
  /** What they wear and hold: that of the class, or for somebody who learns anew what they have already. */
  #gear(ofClass: HeroSpec['equipment'] = [], choice = this.choice): NonNullable<HeroSpec['equipment']> { return !this.again || (this.again.newGear && choice.said.includes('class')) ? ofClass : this.again.equipment }
  get picks(): LevelUp { return this.made.picks }
  get stamp(): Choice { return this.choice }
  get bonus(): Chooser['bonus'] { return this.ancestry.favoredClasses > 0 ? { picked: this.has('favored') ? this.choice.favored : null } : null }
  get ahead(): OutlookStep[] { return this.has('class') ? outlook(this.content, this.now.class, this.choice.archetypes).filter((it) => it.level > 1 && !it.out && (it.is === 'feat' || it.is === 'choice')) : [] }
  as(picks?: LevelUp): { state: GameState; id: string } { const { state, ids } = this.with(picks ? { picks } : {}); return { state, id: ids[this.key]! } }
  /** Other picks. */
  plan(next: LevelUp): void { this.set({ picks: this.#picksOf(next) }) }
  #picksOf({ feats = [], skills = {}, choices = {}, spells = {} }: Picks): Picks {
    return { feats, skills, choices, spells: Object.fromEntries(Object.entries(spells).map(([book, { known = [] }]) => [book, { known }])) }
  }
  /** Fills whatever is open and leaves what is chosen. Species, class and looks come by chance; scores, feats, skills and spells are what suits the class. */
  fate(random: () => number): void {
    const before = this.choice
    const steps = [...this.#before.slice(1 - STEPS), before]
    const changed = this.#changed
    // Many steps, and one step back.
    this.#changed = () => {}
    if (!this.has('species')) this.people(one(this.peoples, random).id)
    for (const { feature, what } of this.asking) if (what === null) this.say(feature, one(Object.keys(this.content.feature(feature).asks!), random))
    if (!this.has('sex')) this.figure(one(FIGURES, random).id)
    if (!this.has('class')) this.kind(one(this.kinds, random).id)
    if (!this.has('archetype')) this.archetype(one([null, ...this.archetypes.map((it) => it.id)], random))
    if (!this.has('background') && this.backgrounds.length > 0) this.background(one(this.backgrounds, random).id)
    if (!this.has('stands') && this.stands.length > 0) this.align(one(this.compass.flat(), random))
    if (!this.has('looks')) this.be(this.stranger(random))
    if (!this.has('favored')) this.favor('hp')
    if (!this.choice.name.trim()) for (let i = Math.floor(random() * 8); i >= 0; i--) this.anotherName()
    const { scores, freeScore } = this.now
    if (pointsFor(this.choice.scores) === 0) this.set({ scores: { ...scores } })
    // What is left goes where the class needs it most.
    for (const a of [...ABILITIES].sort((x, y) => scores[y] - scores[x])) while (this.canStep(a, 1)) this.step(a, 1)
    if (!this.has('freeScore')) this.set({ freeScore, ...(this.choice.otherScore === freeScore ? { otherScore: this.choice.freeScore } : {}), ...this.#and('freeScore') })
    if (!this.has('otherScore')) this.set({ otherScore: nextBest(this.choice.scores, this.choice.freeScore), ...this.#and('otherScore') })
    this.set({ picks: this.#picksOf(makeHero(this.content, this.now, this.#asked(this.choice), { rest: true }).picks) })
    this.#changed = changed
    this.#before = steps
    this.#same = ''
    changed()
  }
  /** How much somebody has said about the figure: it is a shadow, then of clay, then a person. */
  get stage(): 'shadow' | 'clay' | 'person' { return this.has('looks') ? 'person' : ['species', 'sex', 'class'].some((it) => this.choice.said.includes(it as Said)) && !this.untouched ? 'clay' : 'shadow' }
  #build(): Shown {
    if (this.#shown?.choice === this.choice && this.#shown.tried === this.#tried) return this.#shown
    const choice = { ...this.choice, ...this.#tried }
    const hides: Partial<Looks> = this.has('looks') ? {} : this.stage === 'shadow' && !this.#tried ? DARK : { ...CLAY, ...(choice.said.includes('class') ? { cloth: choice.looks.cloth, trim: choice.looks.trim } : {}) }
    const scene = this.#sceneOf({ ...choice, looks: { ...choice.looks, ...hides } })
    return (this.#shown = { choice: this.choice, tried: this.#tried, scene, prepared: prepare(scene, this.content) })
  }
  #sceneOf(choice: Choice): Scene {
    // Who has been there before looks as before, whatever they learn.
    if (this.again && !this.again.everything) {
      const { looks, pronoun, name } = this.#entry.hero!
      const hero: HeroSpec = { ...this.madeOf(choice).spec, equipment: this.#gear(this.madeOf(choice).spec.equipment, choice), name, ...(pronoun ? { pronoun } : {}), ...(looks ? { looks: bare(this.#scaly(choice, looks)) } : {}) }
      return { ...this.#scene, creatures: this.#scene.creatures.map((c) => (c.key === this.key ? { ...c, hero } : c)) }
    }
    const { looks, portrait } = choice
    const pronoun = FIGURES.find((it) => it.id === looks.figure)?.pronoun ?? this.#entry.hero?.pronoun
    const { spec } = this.madeOf(choice)
    const hero: HeroSpec = { ...spec, equipment: this.again ? this.#gear(spec.equipment, choice) : [...(wishes(this.#entry).with ?? []), ...spec.equipment ?? []], name: choice.name.trim() || this.#entry.hero!.name, ...(pronoun ? { pronoun } : {}), looks: bare({ ...this.#unasked, ...this.#scaly(choice, looks), ...peopleLooks(this.content, choice.ancestry).looks }) }
    const { name: _name, portrait: _portrait, ...rest } = this.#entry
    return { ...this.#scene, creatures: this.#scene.creatures.map((c) => (c.key === this.key ? { ...rest, hero, ...(portrait ? { portrait } : {}) } : c)) }
  }
  /** What somebody who learns anew has in their looks and no page asks about. */
  get #unasked(): Record<string, string> { const { looks } = this.choice; return this.again ? Object.fromEntries(Object.entries(this.#entry.hero!.looks ?? {}).filter(([key]) => !(key in looks))) : {} }
  /** The scene with the hero as they are now, or as they would be with what is tried on. */
  get scene(): Scene { return this.#build().scene }
  get prepared(): Prepared { return this.#build().prepared }
  /** The hero alone, as chosen, or with something else: for a picture of somebody one could be, and for what one more choice would bring. */
  with(part: Partial<Choice> = {}): Prepared {
    const scene = this.#sceneOf({ ...this.choice, ...part })
    return prepare({ ...scene, creatures: scene.creatures.filter((c) => c.key === this.key) }, this.content)
  }

  // ---- the end ----

  begin(): void { if (!this.wrong) this.#done(this.#sceneOf(this.choice)) }
  cancel(): void { this.#done(null) }
}
