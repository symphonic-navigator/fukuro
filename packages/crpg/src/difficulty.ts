// Levels of difficulty, and the one a player puts together. A level is content: a name, and settings that lie above those of the game.
// Tags, sentences and what a player may choose are derived from it. docs/cookbook/make-a-level-of-difficulty.md
import { addMonster, averageHit, change, hitChance, look, mainWeapon, previewAttack, setCount, SETS, type Content, type DifficultyDef, type DifficultyRow, type GameState } from '@fukuro/rules'
import { GameSettingsSchema, type GameSettings } from '@fukuro/story'
import { z } from 'zod'
import { SETTINGS, type RunSettings } from './run.ts'
import { bendOdds } from './scene.ts'
import { aidFault, rationFault } from './story.ts'

const PREFIX = 'difficulty.'
const full = (id: string): string => (id.startsWith(PREFIX) ? id : PREFIX + id)
const ValueSchema = z.union([z.string(), z.number(), z.boolean()])
export type LevelValue = z.infer<typeof ValueSchema>
/** What a game says about its levels: "difficulty" in game.yaml. The levels themselves are content. */
export const LevelRulesSchema = z.strictObject({
  /** The level that is chosen until somebody chooses another: as-written, or your own. */
  start: z.string().transform(full).optional(),
  /** Players may put together a level of their own. */
  'own-level': z.boolean().default(true),
  /** After the game has begun: any level, only easier ones, or never. */
  'change-while-playing': z.enum(['any', 'easier', 'never']).default('any'),
  /** The creature that shows what a level does. Without it: one that suits the party. */
  example: z.string().optional(),
  /** Setting → the values that a player may choose for a level of their own. Without a line: everything but bigger numbers. */
  'players-may-choose': z.record(z.string(), z.array(ValueSchema)).default({}),
})
export type LevelRules = z.infer<typeof LevelRulesSchema>
export const LEVEL_RULES: LevelRules = LevelRulesSchema.parse({})
export type SaidLevelRules = z.input<typeof LevelRulesSchema>
/** Only what was said, without the defaults: a mod may still say otherwise. */
export const SaidLevelRulesSchema = z.unknown().transform((said, ctx): SaidLevelRules => {
  for (const issue of LevelRulesSchema.safeParse(said).error?.issues ?? []) ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message })
  return said as SaidLevelRules
})
/** The rules of a game with those of its mods above them, from below to above. */
export const levelRulesOf = (...said: readonly (SaidLevelRules | undefined)[]): LevelRules =>
  LevelRulesSchema.parse({ ...Object.assign({}, ...said), 'players-may-choose': Object.assign({}, ...said.map((it) => it?.['players-may-choose'])) })

/** What a game is played with: a level, and what the player has changed about it. With `own` it is the player's own level. */
export interface LevelChoice { level: string; own?: Record<string, LevelValue> }
export const LevelChoiceSchema = z.object({ level: z.string(), own: z.record(z.string(), ValueSchema).optional() })

export const levelsIn = (content: Content): DifficultyDef[] => content.ofKind('difficulty').sort((a, b) => a.order - b.order)
/** The level a game begins with: the one it names, otherwise the first that changes nothing, otherwise the first. Null: the game has no levels. */
export function startLevel(content: Content, rules: LevelRules = LEVEL_RULES): LevelChoice | null {
  const all = levelsIn(content)
  const it = all.find((l) => l.id === rules.start) ?? all.find((l) => Object.keys(l.settings).length === 0) ?? all[0]
  return it ? { level: it.id } : null
}
/** A choice from a save as it can be played now. A level that is gone becomes the first one, and settings that are gone are left out. */
export function readChoice(raw: unknown, content: Content, rules: LevelRules = LEVEL_RULES): LevelChoice | null {
  const read = LevelChoiceSchema.safeParse(raw)
  if (!read.success || !content.has(read.data.level)) return startLevel(content, rules)
  const own = Object.entries(read.data.own ?? {}).filter(([key, value]) => GameSettingsSchema.safeParse({ [key]: value }).success)
  return { level: read.data.level, ...(own.length > 0 ? { own: Object.fromEntries(own) } : {}) }
}
/** The settings that a choice lays above those of the game. Null: none. */
export function settingsOfChoice(content: Content, choice: LevelChoice | null): GameSettings | null {
  const level = choice && levelsIn(content).find((l) => l.id === choice.level)
  if (!level) return null
  const said = { ...level.settings, ...choice.own }
  return Object.keys(said).length > 0 ? (said as GameSettings) : null
}

// ---- the lines of the page ----

export type LevelTag = 'easier' | DifficultyRow['beyond']
export interface LevelOption { value: LevelValue; name: string; text: string; /** Whether a player may choose it. */ open: boolean }
/** One line: a setting, and what there is to choose from the easiest to the hardest. */
export interface LevelRow extends Pick<DifficultyRow, 'id' | 'name' | 'group' | 'setting' | 'beyond'> { options: LevelOption[]; /** How the game was written. */ usual: number }
/** `usual`: the settings of the game or of its story, without any level. */
export function levelRows(content: Content, usual: object, rules: LevelRules = LEVEL_RULES): LevelRow[] {
  const settings = usual as Readonly<Record<string, unknown>>
  return content.ofKind('difficulty-row').sort((a, b) => a.order - b.order).filter((row) => settings[row.setting] !== undefined).map((row) => {
    const options = row.options.map((it) => ({ ...it, open: true }))
    const add = (value: LevelValue, name: string): void => {
      if (options.some((it) => it.value === value)) return
      // A number goes where it belongs between the others. For anything else nobody knows, so it is the last one.
      const numbers = options.map((it) => it.value)
      const up = (numbers[1] as number) > (numbers[0] as number)
      const at = typeof value === 'number' ? options.findIndex((it) => (up ? (it.value as number) > value : (it.value as number) < value)) : -1
      options.splice(at < 0 ? options.length : at, 0, { value, name, text: '', open: true })
    }
    add(settings[row.setting] as LevelValue, 'As this game has it')
    for (const level of levelsIn(content)) if (row.setting in level.settings) add(level.settings[row.setting] as LevelValue, `As in "${level.name}"`)
    const at = options.findIndex((it) => it.value === settings[row.setting])
    const allowed = rules['players-may-choose'][row.setting]
    options.forEach((it, i) => { it.open = allowed ? allowed.includes(it.value) : row.beyond !== 'bigger' || i <= at })
    return { id: row.id, name: row.name, group: row.group, setting: row.setting, beyond: row.beyond, options, usual: at }
  })
}
const groupOrder = (rows: readonly LevelRow[]): string[] => [...new Set(rows.map((row) => row.group))]
/** The headings with their lines. Groups come in the order in which `order` first names them. */
export const levelGroups = (rows: readonly LevelRow[]): { name: string; rows: LevelRow[] }[] => groupOrder(rows).map((name) => ({ name, rows: rows.filter((row) => row.group === name) }))
/** Which option each line has under a choice, by its setting. */
export function levelValues(rows: readonly LevelRow[], content: Content, choice: LevelChoice): Record<string, number> {
  const said = (settingsOfChoice(content, choice) ?? {}) as Readonly<Record<string, unknown>>
  return Object.fromEntries(rows.map((row) => {
    const at = row.setting in said ? row.options.findIndex((it) => it.value === said[row.setting]) : row.usual
    return [row.setting, at < 0 ? row.usual : at]
  }))
}
export const tagOf = (row: LevelRow, at: number): LevelTag | null => (at < row.usual ? 'easier' : at > row.usual ? row.beyond : null)
const list = (words: string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)
const TAGS: readonly [LevelTag, string][] = [['easier', 'easier'], ['cleverer', 'cleverer'], ['stricter', 'stricter'], ['bigger', 'with bigger numbers']]
/** The sentence below a level. Nobody writes it, so it is always true. */
export function levelSummary(rows: readonly LevelRow[], values: Readonly<Record<string, number>>): string {
  const tags = rows.map((row) => tagOf(row, values[row.setting]!))
  const parts = TAGS.map(([tag, words]) => [tags.filter((it) => it === tag).length, words] as const).filter(([n]) => n > 0).map(([n, words]) => `${n} ${words}`)
  return parts.length > 0 ? `${list(parts)}, the rest as written.` : 'Everything as written.'
}

// ---- choosing ----

/** What everything that is chosen depends on. `taken`: what the running game is played with. Null: it has not begun. */
export interface Choosing { content: Content; rows: readonly LevelRow[]; rules: LevelRules; taken: LevelChoice | null }
/** Why this cannot be played now, or null. */
export function levelProblem({ content, rows, rules, taken }: Choosing, choice: LevelChoice): string | null {
  if (choice.own && !rules['own-level'] && !(taken?.own && sameLevel(taken, choice))) return 'This game offers its own levels only.'
  if (!taken || sameLevel(taken, choice)) return null
  if (rules['change-while-playing'] === 'never') return 'This game keeps the level it was begun with.'
  if (rules['change-while-playing'] === 'any') return null
  const [now, next] = [levelValues(rows, content, taken), levelValues(rows, content, choice)]
  return rows.some((row) => next[row.setting]! > now[row.setting]!) ? 'While playing, this game only gets easier.' : null
}
export const sameLevel = (a: LevelChoice, b: LevelChoice): boolean => {
  const [mine, others] = [a.own ?? {}, b.own ?? {}]
  return a.level === b.level && Object.keys(mine).length === Object.keys(others).length && Object.entries(mine).every(([key, value]) => others[key] === value)
}
/** One line set to another option. That makes it the player's own level. With everything back as it was, it is the level again. */
export function withOption({ content, rows }: Pick<Choosing, 'content' | 'rows'>, choice: LevelChoice, setting: string, option: number): LevelChoice {
  const row = rows.find((it) => it.setting === setting)
  const to = row?.options[option]
  if (!row || !to) return choice
  const { [setting]: _, ...others } = choice.own ?? {}
  const own = levelValues([row], content, { level: choice.level })[setting] === option ? others : { ...others, [setting]: to.value }
  return { level: choice.level, ...(Object.keys(own).length > 0 ? { own } : {}) }
}
/** The next option a player may choose in this direction, or why there is none. */
export function nextOption(choosing: Choosing, choice: LevelChoice, setting: string, by: 1 | -1): { choice: LevelChoice } | { problem: string } | null {
  const row = choosing.rows.find((it) => it.setting === setting)
  if (!row) return null
  if (!choosing.rules['own-level']) return { problem: 'This game offers its own levels only.' }
  const now = levelValues([row], choosing.content, choice)[setting]!
  const open = row.options.flatMap((it, i) => (it.open ? [i] : []))
  const to = by > 0 ? open.find((i) => i > now) : open.findLast((i) => i < now)
  if (to === undefined) return open.length < 2 ? { problem: 'The game has settled this.' } : null
  const next = withOption(choosing, choice, setting, to)
  const problem = levelProblem(choosing, next)
  return problem === null ? { choice: next } : { problem }
}
export const levelName = (content: Content, choice: LevelChoice | null): string => (!choice ? '' : choice.own ? 'Your own' : levelsIn(content).find((l) => l.id === choice.level)?.name ?? '')

/** Whether a state is as these settings want it, so that nobody bends it twice. */
export function isUnder(state: GameState, { odds, karmic = false, falling, goOn, sets = SETS, aid = SETTINGS.aid, foesDie = false, noticing = SETTINGS.noticing, tries = SETTINGS.tries }: Partial<RunSettings>): boolean {
  const now = state.odds
  if (setCount(state) !== sets || (state.aid ?? null) !== aid || (state.foesDie !== undefined) !== foesDie || (state.noticing ?? SETTINGS.noticing) !== noticing || (state.tries ?? SETTINGS.tries) !== tries) return false
  if (state.encounter?.winner === null && falling && state.encounter.partyCanDie !== (falling === 'dies')) return false
  if (state.encounter?.winner === null && goOn !== undefined && state.encounter.goOn !== goOn) return false
  const dice = state.dice.kind === 'karmic' ? karmic : state.dice.kind !== 'seeded' || !karmic
  return dice && (now?.rolls ?? 0) === (odds?.rolls ?? 0) && (now?.toughness ?? 1) === (odds?.toughness ?? 1) && (now?.damage ?? 1) === (odds?.damage ?? 1) && (now?.criticals ?? 'full') === (odds?.criticals ?? 'full')
}

// ---- an example ----

/** What one enemy and one hero make of each other: percent, hit points, and null for a critical hit there never is. */
export interface Duel { foe: string; name: string; hits: number; damage: number; critical: number | null; hit: number; hp: number }
/** The strongest of those that suit a hero of this level and strike. */
export function rivalFor(content: Content, level: number): string | null {
  const far = (cr: number) => Math.max(1, Math.abs(cr - level))
  return content.ofKind('creature').filter((it) => it.attacks.length > 0 || it.equipment.length > 0).sort((a, b) => far(a.cr) - far(b.cr) || (b.scores.str ?? 0) - (a.scores.str ?? 0) || a.id.localeCompare(b.id))[0]?.id ?? null
}
/** The two against each other under these settings. Nothing of it happens. */
export function duelUnder(state: GameState, content: Content, hero: string, foe: string, settings: Partial<RunSettings>): Duel {
  let id = ''
  const { state: met } = change({ ...state, encounter: null, pending: null }, content, (w) => { id = addMonster(w, foe, { side: 'monsters' }); bendOdds(w, settings) })
  return look(met, content, (w) => {
    const strike = (attacker: string, target: string) => previewAttack(w, { attacker, target, slot: { weapon: mainWeapon(w, attacker), label: 'attack', penalty: 0, offHand: false } })
    const [blow, back] = [strike(id, hero), strike(hero, id)]
    const average = averageHit(w, id, hero, blow)
    const felt = (n: number) => Math.max(1, Math.floor(n * (met.odds?.damage ?? 1) + 1e-9))
    const share = { none: 0, half: 0.5, full: 1 }[met.odds?.criticals ?? 'full']
    return {
      foe, name: content.creature(foe).name, hits: hitChance(w, blow, id), damage: felt(average), critical: share === 0 ? null : felt(average * (1 + (blow.profile.crit[1] - 1) * share)),
      hit: hitChance(w, back, hero), hp: w.stat(id, 'hp').total,
    }
  })
}

// ---- mistakes ----

/** Everything that is wrong with the levels of a game, one sentence each. */
export function levelFaults(content: Content, rules: LevelRules = LEVEL_RULES): string[] {
  const faults: string[] = []
  const wrong = (where: string, said: unknown) => { for (const issue of GameSettingsSchema.safeParse(said).error?.issues ?? []) faults.push(`${where}${issue.path.length > 0 ? ` → ${issue.path.join('.')}` : ''}: ${issue.message}`) }
  const levels = levelsIn(content)
  const rows = content.ofKind('difficulty-row')
  for (const level of levels) {
    wrong(level.id, level.settings)
    const aid = aidFault(content, level.settings['first-aid'])
    if (aid) faults.push(`${level.id} → first-aid: ${aid}`)
    const food = rationFault(content, level.settings['rations'])
    if (food) faults.push(`${level.id} → rations: ${food}`)
  }
  for (const row of rows) {
    for (const { value } of row.options) wrong(row.id, { [row.setting]: value })
    const twin = rows.find((it) => it !== row && it.setting === row.setting)
    if (twin && twin.id > row.id) faults.push(`${row.id}: "${row.setting}" has a line already, ${twin.id}.`)
  }
  if (rules.start !== undefined && !levels.some((it) => it.id === rules.start)) faults.push(`game.yaml → difficulty.start: there is no level "${rules.start}". There are: ${levels.map((it) => it.id.slice(PREFIX.length)).join(', ') || 'none'}.`)
  if (rules.example !== undefined && !content.has(rules.example)) faults.push(`game.yaml → difficulty.example: there is no creature "${rules.example}".`)
  for (const [setting, values] of Object.entries(rules['players-may-choose'])) {
    const row = rows.find((it) => it.setting === setting)
    if (!row) faults.push(`game.yaml → difficulty.players-may-choose: no line of the page has the setting "${setting}". There are: ${rows.map((it) => it.setting).join(', ') || 'none'}.`)
    else for (const value of values) if (!row.options.some((it) => it.value === value)) faults.push(`game.yaml → difficulty.players-may-choose.${setting}: ${JSON.stringify(value)} is no option of ${row.id}.`)
  }
  return faults
}
