// Somebody goes up a level, on the screen on which heroes are made: chapters, what is still open, and where one goes afterwards. The plan waits on the desk until it
// is taken as one command. What there is to choose comes from the class: docs/cookbook/set-the-pace-of-levels.md.
import { ABILITY_NAMES, choiceName, levelPreview, look, openPicks, outlook, type Ability, type Content, type Favor, type GameState, type LevelUp, type OutlookStep } from '@fukuro/rules'
import { few, holdsFeats, nameIn, pickName, type Chapter, type ChapterId } from './chapters.ts'
import { addRaise, favorBefore, levelSheet, skillsAsBefore, withArchetype, withClass, withFavor, type ClassOption, type LevelSheet, type PickGroup } from './level.ts'
import type { Card, Chooser, Pressed } from './picking.ts'

const large = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`
/** The chapter of a choice that is not about feats. Two classes can have one of the same name. */
export const pickChapter = ({ shelf }: PickGroup): ChapterId => (shelf === 'feat' ? 'feats' : `pick:${shelf.progression}/${shelf.choice}`)

export class Rising implements Chooser {
  readonly known = true
  readonly fresh = false
  readonly sheet: LevelSheet
  readonly state: GameState
  readonly content: Content
  readonly id: string
  readonly picks: LevelUp
  #change: (up: LevelUp) => void
  constructor(state: GameState, content: Content, id: string, up: LevelUp, change: (up: LevelUp) => void) {
    this.state = state
    this.content = content
    this.id = id
    this.picks = up
    this.#change = change
    // Spells for the day are a matter of the page of the spells.
    this.sheet = levelSheet(state, content, id, up, { slots: false })
  }
  get stamp(): object { return this }
  get started(): boolean { return Object.keys(this.picks).length > 0 }
  /** The level they have, or will have. */
  get level(): number { return this.sheet.progress.level + (this.picks.into ? 1 : 0) }
  /** The skill points go on as before until the player spends them by hand. So they are counted again when something else brings a point more, or one less. */
  plan(next: LevelUp): void { this.#change(next.into && next.skills === this.picks.skills && this.goesOn ? this.#onward(next) : next) }

  // ---- the class ----

  /** The class of this level, or the one they have most of. */
  get cls(): ClassOption | null { return this.sheet.classes.find((it) => it.id === this.picks.into) ?? null }
  /** Takes a class. A favored one brings what it brought the level before, and the skill points go on as before. */
  rise(into: string): void {
    const next = withClass(this.picks, into)
    if (!next.into) return this.#change(next)
    const favored = favorBefore(this.state.creatures[this.id]!, into)
    this.#change(this.#onward(favored ? { ...next, favored } : next))
  }
  /** Only for a class that is new. */
  get archetypes(): ClassOption['archetypes'] { return this.cls?.archetypes ?? [] }
  /** One of them, or back. Null: the class as it is written. */
  archetype(id: string | null): void { const { archetypes: _, ...rest } = this.picks; this.plan(id === null ? rest : withArchetype(this.picks, id)) }
  get bonus(): (Chooser['bonus'] & { name: string }) | null { return this.sheet.favored }
  favor(what: Favor): void { this.plan(withFavor(this.picks, what)) }
  /** What this level of the class brings. Feats and abilities go by the level of the hero, so with several classes they are left out. */
  brings(cls: ClassOption): OutlookStep[] { return this.#steps(cls.id, this.picks.into === cls.id ? this.picks.archetypes : undefined).filter((it) => it.level === cls.level) }
  #steps(cls: string, archetypes?: string[]): OutlookStep[] {
    const mine = this.state.creatures[this.id]!.progressions.filter((it) => it.id.startsWith('class.'))
    const alone = mine.every((it) => it.id === cls)
    return outlook(this.content, cls, archetypes ?? mine.find((it) => it.id === cls)?.archetypes ?? []).filter((it) => !it.out && (alone || (it.is !== 'feat' && it.is !== 'raise')))
  }
  get ahead(): OutlookStep[] {
    const after = this.as().state.creatures[this.id]!.progressions
    const cls = after.find((it) => it.id === this.picks.into) ?? [...after].sort((a, b) => b.level - a.level)[0]
    return cls ? this.#steps(cls.id, cls.archetypes).filter((it) => it.level > cls.level && (it.is === 'feat' || it.is === 'choice')) : []
  }

  // ---- as they would be ----

  as(picks: LevelUp = this.picks): { state: GameState; id: string } { return { state: levelPreview(this.state, this.content, this.id, picks), id: this.id } }
  /** The same plan, with all skill points where they would go as before. */
  #onward({ skills: _, ...up }: LevelUp): LevelUp { return skillsAsBefore(this.state, this.content, this.id, up) }
  #goesOn: boolean | null = null
  /** The skill points are where they would go as before. */
  get goesOn(): boolean {
    const { skills = {} } = this.picks
    const usual = () => this.#onward(this.picks).skills ?? {}
    const same = (all: Record<string, number>) => Object.keys(all).length === Object.keys(skills).length && Object.entries(all).every(([id, n]) => skills[id] === n)
    return (this.#goesOn ??= same(usual()))
  }
  /** Goes on as before with all points, or gives them all back to choose by hand. */
  asBefore(on = true): void { const { skills: _, ...rest } = this.picks; this.#change(on ? this.#onward(this.picks) : rest) }
  /** Where one goes when it is taken: there is another level, there are spells to choose for the day, or neither. */
  get after(): 'level' | 'spells' | null {
    if (this.sheet.progress.ready - (this.picks.into ? 1 : 0) > 0) return 'level'
    return look(this.as().state, this.content, (w) => openPicks(w, this.id)).spells.some((it) => it.kind === 'prepared') ? 'spells' : null
  }

  // ---- chapters ----

  #chapters: Chapter[] | null = null
  /** Only what this level has. A level that waits asks for a class first. */
  get chapters(): Chapter[] {
    if (this.#chapters) return this.#chapters
    const { sheet: { classes, raises, picks, skills, spells, favored, open }, content, cls } = this
    const group = this.picks.into || classes.length > 0 ? `Level ${this.sheet.progress.level + 1}` : 'Still to choose'
    const chapter = (id: ChapterId, name: string, glyph: Chapter['glyph'], value: string | null, left: number): Chapter => ({ id, name, group, glyph, value, left })
    const names = (it: PickGroup) => it.picked.map((pick) => pickName(content, pick))
    const some = (rows: { name: string; now: number }[]) => few(rows.filter((it) => it.now > 0).map((it) => (it.now > 1 ? `${it.name} +${it.now}` : it.name)))
    const feats = picks.filter((it) => it.room > 0 && holdsFeats(it, content))
    const others = picks.filter((it) => it.room > 0 && !holdsFeats(it, content))
    return (this.#chapters = [
      ...(classes.length > 0 ? [chapter('class', 'Class', 'star', cls ? `${cls.name} ${cls.level}` : null, cls ? 0 : 1)] : []),
      ...(this.archetypes.length > 0 ? [chapter('archetype', 'Archetype', 'unravel', this.picks.archetypes?.map((it) => content.archetype(it).name).join(', ') ?? 'As written', 0)] : []),
      ...others.map((it) => chapter(pickChapter(it), this.nameOf(it).name, 'prism', few(it.picked.map((pick) => nameIn(content, pick, this.nameOf(it).name))), it.room - it.picked.length)),
      ...(raises.room > 0 ? [chapter('scores', 'Abilities', 'power', some(raises.rows.map((it) => ({ name: large(ABILITY_NAMES[it.id as Ability]), now: it.now }))), open.raises)] : []),
      ...(skills.room > 0 || favored ? [chapter('skills', 'Skills', 'search', some(skills.rows), open.skills + open.favored)] : []),
      ...(feats.length > 0 ? [chapter('feats', 'Feats', 'rise', few(feats.flatMap(names)), feats.reduce((sum, it) => sum + it.room - it.picked.length, 0))] : []),
      ...(spells.length > 0 ? [chapter('spells', 'Spells', 'book', few(spells.flatMap((it) => it.rows.filter((row) => row.now > 0).map((row) => content.action(row.id).name))), open.spells.reduce((sum, it) => sum + it.count, 0))] : []),
    ])
  }
  /** What a choice of a class or an archetype is called. */
  nameOf({ shelf }: PickGroup): { name: string; text: string } {
    if (shelf === 'feat') return { name: 'Feats', text: '' }
    const archetypes = this.as().state.creatures[this.id]!.progressions.flatMap((it) => it.archetypes)
    const it = this.content.progression(shelf.progression).choices[shelf.choice] ?? archetypes.map((a) => this.content.archetype(a).choices[shelf.choice]).find((c) => c)
    return { name: choiceName(shelf.choice, it ?? {}), text: it?.text ?? '' }
  }
}

// ---- abilities that go up ----

export const MEANS: Record<Ability, string> = { str: 'Hits harder, climbs, carries.', dex: 'Dodges, shoots, goes first.', con: 'Takes more, and tires later.', int: 'Knows more, learns more skills.', wis: 'Notices things, and is hard to fool.', cha: 'Is listened to.' }
export const raiseCards = ({ raises, open }: LevelSheet): Card[] => raises.rows.map((row) => ({ id: row.id, name: large(ABILITY_NAMES[row.id as Ability]), text: MEANS[row.id as Ability], glyph: 'power', group: 'Your abilities', tags: [], on: row.now > 0, because: null, ...(row.now > 0 && open.raises > 0 ? { more: true as const } : {}) }))
/** One more. Where nothing is left, what went into it is taken back. */
export function pressRaise(up: LevelUp, { raises, open }: LevelSheet, id: string): Pressed {
  const ability = id as Ability
  if (open.raises > 0) return { plan: addRaise(up, ability, 1) }
  const now = raises.rows.find((it) => it.id === id)?.now ?? 0
  if (now === 0) return { say: 'All points are spent. Take one back first.' }
  return { plan: Array.from({ length: now }).reduce<LevelUp>((plan) => addRaise(plan, ability, -1), up) }
}
