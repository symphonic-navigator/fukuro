// The player makes a hero before the game begins. This holds what was chosen so far and gives the scene with that hero in it. No window, no camera.
import { BEARDS, CLOTHES, EAR_KINDS, EYES, heroVoices, IRIS_KINDS, PEOPLE, PERSON_HAIR, type PersonId, PUPIL_KINDS, TAIL_KINDS } from '@fukuro/assets-heroes'
import { FACES, FACIAL, readShape, withFace, withShape, writeShape, type Shape } from '@fukuro/body'
import { prepare, type Prepared, type Scene, type SceneCreature } from '@fukuro/crpg'
import type { Likeness } from '@fukuro/portraits'
import { ABILITIES, alignmentAt, bareId, birthright, beginsAt, heroKinds, makeHero, pointsFor, SCORE_COST, type Ability, type Ancestry, type Birthright, type Content, type Favor, type HeroKind, type HeroScores, type HeroSpec, isOpen, leaningShown, type Leaning, type LevelUp, type Made, type Picks, raisedAtBirth, toggleTrait, unmadeHero } from '@fukuro/rules'
import { asPeople, peopleLooks, type PeopleLooks } from './looks.ts'
import { levelSheet, openWords, type LevelSheet } from './level.ts'
import { anybody, CLOTHS, HAIRS, one, SKINS, TRIMS } from './anybody.ts'

export { CLOTHS, HAIRS, SKINS, TRIMS }
export { EYES, IRIS_KINDS, PUPIL_KINDS }
/** What grows on some peoples, and is chosen among what theirs has. */
export const GROWTHS = { ears: EAR_KINDS, tail: TAIL_KINDS } as const
export type Growth = keyof typeof GROWTHS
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
export interface Looks { figure: string; skin: string; hair: string; style: string; beard: string; eyes: string; otherEye: string; iris: string; pupil: string; /** Animal ears and a tail, for peoples that have them. */ ears: string; tail: string; outfit: string; cloth: string; trim: string; shape: string; voice: string }
type Alignment = NonNullable<HeroSpec['alignment']>
export interface Choice {
  name: string; kind: string; scores: HeroScores; freeScore: Ability; /** Only counts with a trait that raises two. */ otherScore: Ability
  ancestry: string; /** Traits instead of the usual ones of their people. */ traits: string[]; /** What the first level brings for the favored class. */ favored: Favor
  alignment: Alignment; looks: Looks; portrait: Likeness | null; /** Feats, skills and spells somebody has picked by hand. Whatever is missing here is suggested. */ picks: Picks
}
/** The pages on which something is picked, and what of it belongs there. */
export type Picking = 'feats' | 'skills' | 'spells'
const PARTS = { feats: ['feats', 'choices'], skills: ['skills'], spells: ['spells'] } as const satisfies Record<Picking, readonly (keyof Picks)[]>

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
/** The best score that is not raised yet. */
const nextBest = (scores: HeroScores, but: Ability): Ability => ABILITIES.filter((a) => a !== but).reduce((best, a) => (scores[a] > scores[best] ? a : best))

/** What a class wears to begin with. */
const worn = (kind: HeroKind, id = kind.look?.['outfit']): Pick<Looks, 'outfit' | 'cloth' | 'trim'> => {
  const outfit = OUTFITS.find((it) => it.id === id) ?? OUTFITS[0]
  return { outfit: outfit.id, cloth: typeof kind.look?.['cloth'] === 'string' ? kind.look['cloth'] : outfit.main, trim: outfit.second }
}

/** The ears and the tail that one of this people has. What they do not have is empty. */
const grown = ({ choices }: PeopleLooks, now: Partial<Record<Growth, string>> = {}): Record<Growth, string> => {
  const own = (word: Growth) => { const all = choices[word] ?? []; return all.includes(now[word] ?? '') ? now[word]! : all[0] ?? '' }
  return { ears: own('ears'), tail: own('tail') }
}
const eyesOf = ({ eyes }: PeopleLooks): string => eyes[0] ?? EYES[2]

export class Making {
  readonly key: string
  readonly kinds: HeroKind[]
  readonly peoples: Ancestry[]
  choice: Choice
  /** The camera is close to the face, or shows the whole figure. */
  near: 'body' | 'face' = 'body'
  #scene: Scene
  #content: Content
  #changed: () => void
  #done: (scene: Scene | null) => void
  #made: { key: string; made: Made } | null = null
  #sheet: { made: Made; sheet: LevelSheet } | null = null
  #shown: { choice: Choice; scene: Scene; prepared: Prepared } | null = null
  constructor(scene: Scene, { content, changed, done }: { content: Content; changed: () => void; done: (scene: Scene | null) => void }) {
    const entry = chosenIn(scene)
    if (!entry?.hero) throw new Error('nobody in this scene is made by the player')
    this.#scene = scene
    this.#content = content
    this.#changed = changed
    this.#done = done
    this.key = entry.key
    this.kinds = kindsFor(entry, heroKinds(content))
    if (this.kinds.length === 0) throw new Error('this game has no way to begin: it needs a hero-kind')
    const { hero } = entry
    this.peoples = peoplesFor(entry, content.ofKind('ancestry'))
    const people = this.peoples.find((it) => it.id === hero.ancestry) ?? this.peoples[0]!
    const kind = this.kinds.find((it) => it.class === hero.classes[0]?.id) ?? this.kinds[0]!
    const { figure: before, style, outfit, ...looks }: Partial<Looks> = hero.looks ?? {}
    const figure = FIGURES.find((it) => it.id === before) ?? FIGURES.find((it) => before && it.name.toLowerCase() === before.slice('figure.'.length)) ?? FIGURES.find((it) => it.pronoun === hero.pronoun) ?? FIGURES[0]
    this.choice = {
      name: entry.name ?? hero.name, kind: kind.id, scores: { ...kind.scores }, freeScore: kind.freeScore, otherScore: nextBest(kind.scores, kind.freeScore), ancestry: people.id, traits: [...(people.id === hero.ancestry ? hero.traits ?? [] : [])], favored: 'hp', alignment: hero.alignment ?? 'N', portrait: entry.portrait ?? null, picks: {},
      looks: { ...grown(peopleLooks(content, people.id)), figure: figure.id, skin: SKINS[1]!, hair: HAIRS[2]!, style: STYLES.some((it) => it.id === style) ? style! : PEOPLE[figure.id].hair, beard: 'none', eyes: eyesOf(peopleLooks(content, people.id)), otherEye: '', iris: 'plain', pupil: 'round', shape: writeShape(asPeople(readShape('', PEOPLE[figure.id].start), people.id, content), PEOPLE[figure.id].start), ...worn(kind, OUTFITS.find((it) => it.id === outfit)?.id), voice: heroVoices()[0] ?? '', ...Object.fromEntries(Object.entries(looks).filter(([, value]) => value)) },
    }
  }

  // ---- choosing ----

  set(part: Partial<Choice>): void {
    this.choice = { ...this.choice, ...part }
    this.#changed()
  }
  look(part: Partial<Looks>): void { this.set({ looks: { ...this.choice.looks, ...part } }) }
  figure(id: string): void {
    const next = FIGURES.find((it) => it.id === id)
    if (!next || id === this.choice.looks.figure) return
    const { looks } = this.choice
    // What makes somebody a woman or a man comes from the new figure, and so does hair that nobody has chosen.
    const { build: _build, faceBuild: _face, ...kept } = this.#changes
    this.look({ figure: id, shape: writeShape(withShape(this.#usual(next.id), kept), PEOPLE[next.id].start), ...(looks.style === PEOPLE[this.#person].hair ? { style: PEOPLE[next.id].hair } : {}), ...(next.pronoun === 'she' ? { beard: 'none' } : {}) })
  }
  get #person(): PersonId { return FIGURES.find((it) => it.id === this.choice.looks.figure)?.id ?? FIGURES[0].id }
  /** How one of this people looks before anybody touches the sliders. */
  #usual(id: PersonId, ancestry = this.choice.ancestry): Shape { return asPeople(readShape('', PEOPLE[id].start), ancestry, this.#content) }
  /** What the sliders have changed. */
  get #changes(): Record<string, number> { const usual = this.#usual(this.#person); return Object.fromEntries(Object.entries(this.shape).filter(([key, value]) => value !== usual[key])) }
  /** Where every slider stands. */
  get shape(): Shape { return readShape(this.choice.looks.shape, PEOPLE[this.#person].start) }
  set shape(shape: Shape) { this.look({ shape: writeShape(shape, PEOPLE[this.#person].start) }) }
  slide(key: string, value: number): void { this.shape = withShape(this.shape, { [key]: value }) }
  /** The faces there are for this figure, and which one it is. Null if somebody has changed it. */
  get faces(): string[] { return FACES[PEOPLE[this.#person].start].map((it) => it.name) }
  #faceCalled(name: string): Shape {
    const { start } = PEOPLE[this.#person]
    const shape = asPeople(withFace(readShape('', start), start, name), this.choice.ancestry, this.#content)
    return Object.fromEntries(FACIAL.map((key) => [key, shape[key]!]))
  }
  get face(): string | null { const { shape } = this; return this.faces.find((name) => Object.entries(this.#faceCalled(name)).every(([key, value]) => shape[key] === value)) ?? null }
  set face(name: string) { this.shape = withShape(this.shape, this.#faceCalled(name)) }
  /** Sliders back to where they began. */
  asBegun(keys: readonly string[]): void { const usual = this.#usual(this.#person); this.shape = withShape(this.shape, Object.fromEntries(keys.map((key) => [key, usual[key]]))) }
  begun(keys: readonly string[]): boolean { return keys.every((key) => !(key in this.#changes)) }
  /** Another class brings its own scores, feats, skills and spells. Clothes that nobody has touched change along. */
  kind(id: string): void {
    const [before, next] = [this.now, this.kinds.find((it) => it.id === id)]
    if (!next || before === next) return
    const { looks } = this.choice
    const [was, will] = [worn(before), worn(next)]
    const untouched = looks.cloth === was.cloth && looks.outfit === was.outfit && looks.trim === was.trim
    this.set({ kind: id, scores: { ...next.scores }, freeScore: next.freeScore, otherScore: nextBest(next.scores, next.freeScore), picks: {}, looks: { ...looks, ...(untouched ? will : {}) } })
  }
  /** Another people brings its own traits, and its own body for whatever the sliders have left alone. */
  people(id: string): void {
    if (id === this.choice.ancestry || !this.peoples.some((it) => it.id === id)) return
    const { looks } = this.choice
    const [was, will] = [this.theirs, peopleLooks(this.#content, id)]
    this.set({ ancestry: id, traits: [], looks: { ...looks, ...grown(will, looks), ...(looks.eyes === eyesOf(was) ? { eyes: eyesOf(will) } : {}), shape: writeShape(withShape(this.#usual(this.#person, id), this.#changes), PEOPLE[this.#person].start) } })
  }
  /** What their people says about how all of them look, and what there is to choose. */
  get theirs(): PeopleLooks { return peopleLooks(this.#content, this.choice.ancestry) }
  /** The ears or tails there are for this people. */
  growths(word: Growth): { id: string; name: string }[] { return (this.theirs.choices[word] ?? []).flatMap((id) => GROWTHS[word].filter((it) => it.id === id)) }
  /** Colors for the eyes: those of their people first. */
  get eyes(): string[] { return [...new Set([...this.theirs.eyes, ...EYES])] }
  /** A trait instead of others, or back to those. */
  trait(feature: string): void { this.set({ traits: toggleTrait(this.#content, this.choice.ancestry, this.choice.traits, feature) }) }
  /** One of the scores that the player may raise. The other one makes room. */
  raise(which: 'freeScore' | 'otherScore', ability: Ability): void {
    const { freeScore, otherScore } = this.choice
    this.set(ability === (which === 'freeScore' ? otherScore : freeScore) ? { freeScore: otherScore, otherScore: freeScore } : { [which]: ability })
  }
  get now(): HeroKind { return this.kinds.find((it) => it.id === this.choice.kind)! }
  /** What a hero can stand for: the leanings that decide about the alignment, as far as players see them. */
  get stands(): Leaning[] { return this.#content.leanings.filter((l) => leaningShown(l) && l.alignment.some((a) => a.at !== undefined)) }
  /** One place further along such a leaning, from its low end to its high one. It stops at the ends. */
  stand(leaning: Leaning, by: 1 | -1): void {
    const places = [...new Set([leaning.start, ...leaning.alignment.flatMap((a) => a.at ?? [])])].sort((a, b) => a - b)
    const next = places[places.indexOf(beginsAt(leaning, this.choice.alignment)) + by]
    if (next !== undefined) this.set({ alignment: alignmentAt(leaning, next, this.choice.alignment) })
  }
  /** Points that are left. */
  get left(): number { return POINTS - pointsFor(this.choice.scores) }
  canStep(ability: Ability, by: 1 | -1): boolean {
    const score = this.choice.scores[ability] + by
    return score >= LOWEST && score <= HIGHEST && POINTS - pointsFor({ ...this.choice.scores, [ability]: score }) >= 0
  }
  step(ability: Ability, by: 1 | -1): void {
    if (this.canStep(ability, by)) this.set({ scores: { ...this.choice.scores, [ability]: this.choice.scores[ability] + by } })
  }
  usual(): void { this.set({ scores: { ...this.now.scores }, freeScore: this.now.freeScore, otherScore: nextBest(this.now.scores, this.now.freeScore) }) }
  /** The next name of the list, for whoever has no idea. */
  anotherName(): void {
    const { pronoun } = FIGURES.find((it) => it.id === this.choice.looks.figure) ?? FIGURES[0]
    const names: readonly string[] = wishes(this.#entry).names ?? NAMES[pronoun]
    this.set({ name: names[(names.indexOf(this.choice.name) + 1) % names.length]! })
  }
  /** One more letter, as somebody writes who picks them one by one: large at the beginning of a word. */
  letter(c: string): void {
    const { name } = this.choice
    if (name.length < LONGEST_NAME) this.set({ name: `${name}${this.begins ? c.toUpperCase() : c.toLowerCase()}` })
  }
  erase(): void { this.set({ name: this.choice.name.slice(0, -1) }) }
  /** The next letter begins a word. */
  get begins(): boolean { return /(^|[ '-])$/.test(this.choice.name) }
  /** Other looks by chance. Name, class and scores stay. `random` gives numbers from 0 to 1. */
  surprise(random: () => number): void {
    const { start } = PEOPLE[this.#person]
    const { shape, ...looks } = anybody(start, random)
    const { choices, eyes } = this.theirs
    const other = Object.fromEntries((Object.keys(GROWTHS) as Growth[]).flatMap((word) => (choices[word]?.length ? [[word, one(choices[word], random)]] : [])))
    this.look({ ...looks, ...other, ...(eyes.length > 0 ? { eyes: one(eyes, random) } : {}), shape: writeShape(asPeople(readShape(shape, start), this.choice.ancestry, this.#content), start), outfit: one(OUTFITS, random).id, cloth: one(CLOTHS, random), trim: one(TRIMS, random) })
  }
  lookAt(near: 'body' | 'face'): void {
    if (this.near === near) return
    this.near = near
    this.#changed()
  }

  // ---- the hero ----

  get ancestry(): Ancestry { return this.#content.ancestry(this.choice.ancestry) }
  /** What their people gives them, with the traits they have chosen instead of others. */
  get birth(): Birthright { return birthright(this.#content, this.choice.ancestry, this.choice.traits) }
  /** With what the ancestry adds. */
  total(ability: Ability): number {
    return this.choice.scores[ability] + (this.ancestry.scores[ability] ?? 0) + (raisedAtBirth(this.choice, this.birth.freeScores).includes(ability) ? 2 : 0)
  }
  get #entry(): SceneCreature { return this.#scene.creatures.find((c) => c.key === this.key)! }
  get #name(): string { return this.choice.name.trim() || this.#entry.hero!.name }
  /** Finding feats and spells takes a moment, so it is done again only for another class, other scores or other picks. */
  get made(): Made {
    const { kind, scores, freeScore, otherScore, ancestry, traits, favored, alignment, picks } = this.choice
    const key = JSON.stringify([kind, scores, freeScore, otherScore, ancestry, traits, favored, alignment, picks])
    if (this.#made?.key !== key) this.#made = { key, made: makeHero(this.#content, this.now, this.#asked) }
    return this.#made.made
  }
  get #asked() {
    const { scores, freeScore, otherScore, ancestry, traits, favored, alignment, picks } = this.choice
    const { name } = this.#entry.hero!
    return { name, ancestry, alignment, scores, freeScore, favored, picks, ...(traits.length > 0 ? { traits } : {}), ...(this.birth.freeScores > 1 ? { otherScore } : {}) }
  }
  /** Why the game cannot begin like this, or null. */
  get wrong(): string | null {
    if (!this.choice.name.trim()) return 'Give your hero a name.'
    const { faults, open } = this.made
    return faults[0] ?? (this.incomplete ? `Still to choose: ${openWords(open).join(', ')}.` : null)
  }

  get incomplete(): boolean { return isOpen(this.made.open) }

  // ---- feats, skills and spells ----

  /** Everything there is to pick, and what is picked: the same sheet as for a new level. */
  get sheet(): LevelSheet {
    const { made } = this
    if (this.#sheet?.made !== made) {
      const { state, id } = unmadeHero(this.#content, this.now, this.#asked)
      this.#sheet = { made, sheet: levelSheet(state, this.#content, id, made.picks, { slots: true }) }
    }
    return this.#sheet!.sheet
  }
  /** What the class has in its hands and what it has learned, for feats that are for one weapon or one skill. */
  get things(): string[] { return [...this.now.equipment.map((it) => it.item), ...Object.keys(this.made.picks.skills ?? {})] }
  /** Other picks. Only what has changed counts as picked by hand; the rest goes on following class and scores. */
  plan(next: LevelUp): void {
    const { picks: was } = this.made
    const picks: Picks = { ...this.choice.picks }
    const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b)
    if (differs(was.feats ?? [], next.feats ?? [])) picks.feats = next.feats ?? []
    if (differs(was.skills ?? {}, next.skills ?? {})) picks.skills = next.skills ?? {}
    for (const [progression, all] of Object.entries(was.choices ?? {})) for (const choice of Object.keys(all)) {
      const now = next.choices?.[progression]?.[choice] ?? []
      if (differs(all[choice], now)) picks.choices = { ...picks.choices, [progression]: { ...picks.choices?.[progression], [choice]: now } }
    }
    for (const [book, all] of Object.entries(was.spells ?? {})) {
      const now = next.spells?.[book] ?? {}
      if (differs(all.known ?? [], now.known ?? [])) picks.spells = { ...picks.spells, [book]: { ...picks.spells?.[book], known: now.known ?? [] } }
      if (differs(all.prepared ?? [], now.prepared ?? [])) picks.spells = { ...picks.spells, [book]: { ...picks.spells?.[book], prepared: now.prepared ?? [] } }
    }
    this.set({ picks })
  }
  /** Whether everything on this page is still as suggested. */
  suggested(page: Picking): boolean { return PARTS[page].every((part) => this.choice.picks[part] === undefined) }
  /** Back to what is suggested for the class. */
  suggest(page: Picking): void { this.set({ picks: Object.fromEntries(Object.entries(this.choice.picks).filter(([part]) => !(PARTS[page] as readonly string[]).includes(part))) }) }
  /** Takes everything out, for whoever wants to pick all of it. */
  empty(page: Picking): void {
    const { choices = {}, spells = {} } = this.made.picks
    const none = <T, U>(of: Record<string, T>, value: U): Record<string, U> => Object.fromEntries(Object.keys(of).map((key) => [key, value]))
    const nothing: Picks = page === 'feats' ? { feats: [], choices: Object.fromEntries(Object.entries(choices).map(([progression, all]) => [progression, none(all, [])])) } : page === 'skills' ? { skills: {} } : { spells: none(spells, { known: [], prepared: [] }) }
    this.set({ picks: { ...this.choice.picks, ...nothing } })
  }
  /** Fills what is still open and leaves what was picked. */
  fillUp(): void {
    const { picks } = makeHero(this.#content, this.now, this.#asked, { rest: true })
    const mine = this.choice.picks
    this.set({ picks: {
      ...(mine.feats ? { feats: picks.feats ?? [] } : {}), ...(mine.skills ? { skills: picks.skills ?? {} } : {}),
      ...(mine.choices ? { choices: Object.fromEntries(Object.entries(mine.choices).map(([progression, all]) => [progression, Object.fromEntries(Object.keys(all).map((choice) => [choice, picks.choices?.[progression]?.[choice] ?? []]))])) } : {}),
      ...(mine.spells ? { spells: Object.fromEntries(Object.entries(mine.spells).map(([book, all]) => { const { known = [], prepared = [] } = picks.spells?.[book] ?? {}; return [book, { ...(all.known ? { known } : {}), ...(all.prepared ? { prepared } : {}) }] })) } : {}),
    } })
  }
  #build(): { choice: Choice; scene: Scene; prepared: Prepared } {
    if (this.#shown?.choice === this.choice) return this.#shown
    const { looks, portrait } = this.choice
    const pronoun = FIGURES.find((it) => it.id === looks.figure)?.pronoun ?? this.#entry.hero?.pronoun
    const { spec } = this.made
    const hero: HeroSpec = { ...spec, equipment: [...(wishes(this.#entry).with ?? []), ...spec.equipment ?? []], name: this.#name, ...(pronoun ? { pronoun } : {}), looks: Object.fromEntries(Object.entries({ ...looks, ...this.theirs.looks }).filter(([, value]) => value !== '')) }
    const { name: _name, portrait: _portrait, ...rest } = this.#entry
    const scene = { ...this.#scene, creatures: this.#scene.creatures.map((c) => (c.key === this.key ? { ...rest, hero, ...(portrait ? { portrait } : {}) } : c)) }
    return (this.#shown = { choice: this.choice, scene, prepared: prepare(scene, this.#content) })
  }
  /** The scene with the hero as they are now. */
  get scene(): Scene { return this.#build().scene }
  get prepared(): Prepared { return this.#build().prepared }

  // ---- the end ----

  begin(): void { if (!this.wrong) this.#done(this.scene) }
  cancel(): void { this.#done(null) }
}
