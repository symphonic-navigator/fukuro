// Levels of difficulty and the player's own: what they mean, what may be chosen, and what is wrong with them.
import { loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { rulesContent } from '@fukuro/rules-data'
import { withGameSettings, type GameSettings } from '@fukuro/story'
import { describe, expect, it } from 'vitest'
import { levelFaults, levelGroups, levelName, levelProblem, levelRows, LevelRulesSchema, levelsIn, levelSummary, levelValues, nextOption, openStory, readChoice, settingsOfChoice, startLevel, tagOf, withOption, type LevelChoice } from '../src/index.ts'

const content = loadRules()
const usual = (said: GameSettings = {}) => openStory(content, { definitions: withGameSettings([], said) }).content.ownSettings
const rules = (said: object = {}) => LevelRulesSchema.parse(said)
const choosing = (said: object = {}, taken: LevelChoice | null = null, own: GameSettings = {}) => ({ content, rows: levelRows(content, usual(own), rules(said)), rules: rules(said), taken })
const level = (name: string): LevelChoice => ({ level: `difficulty.${name}` })
const more = (data: object) => rulesContent([...loadDefinitions(), { data, source: 'test', layer: 'a game' }])

describe('the levels of the engine', () => {
  it('are five, from the easiest to the hardest, and nothing is wrong with them', () => {
    expect(levelsIn(content).map((it) => it.name)).toEqual(['Tale', 'Gentle', 'As written', 'Cunning', 'Merciless'])
    expect(levelFaults(content)).toEqual([])
    expect(startLevel(content)).toEqual(level('as-written'))
  })
  it('make fights harder with better thinking and stricter rules, never with bigger numbers', () => {
    const { rows } = choosing()
    for (const name of ['cunning', 'merciless']) {
      const values = levelValues(rows, content, level(name))
      expect(rows.filter((row) => tagOf(row, values[row.setting]!) === 'bigger')).toEqual([])
    }
  })
  it('say in one sentence what is different', () => {
    const { rows } = choosing({}, null, { falling: 'injured' })
    const words = (name: string) => levelSummary(rows, levelValues(rows, content, level(name)))
    expect(words('as-written')).toBe('Everything as written.')
    expect(words('cunning')).toBe('1 cleverer, the rest as written.')
    expect(words('merciless')).toBe('1 cleverer and 2 stricter, the rest as written.')
  })
  it('stand under three headings', () => {
    expect(levelGroups(choosing().rows).map((it) => it.name)).toEqual(['Enemies', 'Your heroes', 'On the way'])
  })
})

describe('a level of one\'s own', () => {
  it('begins with the first change, and is the level again when all is back', () => {
    const now = choosing()
    const night = now.rows.find((it) => it.setting === 'critical-hits')!
    const own = withOption(now, level('tale'), 'critical-hits', 2)
    expect(own).toEqual({ level: 'difficulty.tale', own: { 'critical-hits': 'full' } })
    expect(levelName(content, own)).toBe('Your own')
    expect(settingsOfChoice(content, own)).toMatchObject({ 'critical-hits': 'full', 'enemy-rolls': -4 })
    expect(night.options.map((it) => it.value)).toEqual(['none', 'half', 'full'])
    expect(withOption(now, own, 'critical-hits', 0)).toEqual(level('tale'))
  })
  it('keeps to what the game lets players choose: bigger numbers only if it says so', () => {
    expect(nextOption(choosing(), level('as-written'), 'damage-to-party', 1)).toBeNull()
    expect(nextOption(choosing({ 'players-may-choose': { 'damage-to-party': [1, 2] } }), level('as-written'), 'damage-to-party', 1)).toEqual({ choice: { level: 'difficulty.as-written', own: { 'damage-to-party': 2 } } })
    expect(nextOption(choosing({ 'players-may-choose': { night: ['all'] } }), level('as-written'), 'night', 1)).toEqual({ problem: 'The game has settled this.' })
    expect(nextOption(choosing({ 'own-level': false }), level('as-written'), 'night', 1)).toEqual({ problem: 'This game offers its own levels only.' })
  })
  it('knows a value of the game that no line has', () => {
    const row = choosing({}, null, { 'enemy-hit-points': 1.2 }).rows.find((it) => it.setting === 'enemy-hit-points')!
    expect(row.options.map((it) => it.value)).toEqual([0.5, 0.75, 1, 1.2, 1.5])
    expect(row.options[row.usual]!.name).toBe('As this game has it')
  })
})

describe('in the middle of a game', () => {
  it('any level can be taken, or only easier ones, or none', () => {
    const [gentle, tale, cunning] = [level('gentle'), level('tale'), level('cunning')]
    expect(levelProblem(choosing({}, gentle), cunning)).toBeNull()
    const easier = choosing({ 'change-while-playing': 'easier' }, gentle)
    expect(levelProblem(easier, tale)).toBeNull()
    expect(levelProblem(easier, cunning)).toBe('While playing, this game only gets easier.')
    expect(levelProblem(choosing({ 'change-while-playing': 'never' }, gentle), tale)).toBe('This game keeps the level it was begun with.')
    expect(levelProblem(choosing({ 'change-while-playing': 'never' }, gentle), gentle)).toBeNull()
  })
  it('a save whose level is gone goes on with the first one', () => {
    expect(readChoice({ level: 'difficulty.gone' }, content)).toEqual(level('as-written'))
    expect(readChoice(undefined, content, rules({ start: 'gentle' }))).toEqual(level('gentle'))
    expect(readChoice({ level: 'difficulty.tale', own: { night: 'rulebook', nonsense: 3 } }, content)).toEqual({ level: 'difficulty.tale', own: { night: 'rulebook' } })
  })
})

describe('a game', () => {
  it('can bring a level, a line, and leave ours out', () => {
    const own = more({ id: 'difficulty.iron', name: 'Iron', order: 60, settings: { 'enemy-hit-points': 3 } })
    expect(levelsIn(own).at(-1)!.name).toBe('Iron')
    expect(levelRows(own, usual()).find((it) => it.setting === 'enemy-hit-points')!.options.at(-1)).toMatchObject({ value: 3, name: 'As in "Iron"', open: false })
    expect(levelsIn(more({ without: ['difficulty.*'] }))).toEqual([])
    expect(startLevel(more({ without: ['difficulty.*'] }))).toBeNull()
  })
  it('hears what is wrong', () => {
    expect(levelFaults(more({ id: 'difficulty.odd', name: 'Odd', order: 1, settings: { 'enemy-rols': 2 } })).join()).toMatch(/difficulty\.odd.*enemy-rols/)
    expect(levelFaults(content, rules({ start: 'easy' }))[0]).toMatch(/there is no level "difficulty.easy"\. There are: tale, gentle/)
    expect(levelFaults(content, rules({ 'players-may-choose': { night: ['never'], nihgt: [] } }))).toHaveLength(2)
  })
})
