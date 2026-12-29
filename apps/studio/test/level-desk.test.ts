// The page "Difficulty" of the Studio: levels side by side, what players may change, and files that say only what is different.
import { LEVEL_RULES, levelFaults, levelRulesOf, levelsIn, openStory } from '@fukuro/crpg'
import { loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { rulesContent } from '@fukuro/rules-data'
import { expect, test } from 'vitest'
import { parse, parseAllDocuments } from 'yaml'
import { LevelDesk, plainLevel, type KeptLevels, type LevelWays } from '../src/level-desk.ts'

const engine = levelsIn(loadRules()).map(plainLevel)
const GAME = 'id: tales # never change it\nname: Tales\n'
const TALE = 'difficulty.tale'
/** A game whose files lie in memory. What is written is read again from the beginning, as the Studio does. */
function shop(files: Record<string, string> = { 'game.yaml': GAME }, canWrite = true) {
  const folder = { ...files }
  let kept: KeptLevels | null = null
  const make = () => {
    const game = parse(folder['game.yaml']!) as { without?: string[]; difficulty?: object }
    const own = Object.entries(folder).filter(([path]) => path.startsWith('content/')).flatMap(([source, text]) => (parseAllDocuments(text) as { toJS(): unknown }[]).map((it) => ({ data: it.toJS(), source, layer: 'game' })))
    const content = rulesContent([...loadDefinitions(), ...(game.without ? [{ data: { without: game.without }, source: 'game', layer: 'game' }] : []), ...own])
    const ways: LevelWays = {
      canWrite, content, engine, usual: () => openStory(content, { definitions: [] }).content.ownSettings,
      list: async () => Object.keys(folder).map((path) => ({ path })),
      read: async (path) => (path in folder ? { text: folder[path]!, version: folder[path]! } : null),
      write: async (path, text, was) => {
        if ((folder[path] ?? null) !== was) return { status: 'changed', text: folder[path] ?? null, version: folder[path] ?? null }
        folder[path] = text
        return { status: 'saved', version: text }
      },
      keep: (it) => { kept = structuredClone(it) }, changed: () => {},
    }
    const rules = levelRulesOf(game.difficulty)
    expect(levelFaults(content, rules)).toEqual([])
    return new LevelDesk(ways, rules, kept)
  }
  const level = (desk: LevelDesk, id: string) => desk.levels.find((it) => it.id === id)!
  const row = (desk: LevelDesk, setting: string) => desk.rows.find((it) => it.setting === setting)!
  const optionOf = (desk: LevelDesk, setting: string, value: unknown) => row(desk, setting).options.findIndex((it) => it.value === value)
  const write = (desk: LevelDesk, id: string, setting: string, value: unknown) => desk.write(id, row(desk, setting), optionOf(desk, setting, value))
  return { folder, make, level, row, write, optionOf }
}

test('nothing is written before it is kept, and taking it back leaves nothing', async () => {
  const { make, folder, write } = shop()
  const desk = make()
  write(desk, TALE, 'enemy-rolls', -2)
  expect(desk.dirty).toBe(true)
  expect(folder).toEqual({ 'game.yaml': GAME })
  expect(make().dirty).toBe(true)
  desk.takeBack()
  expect([desk.dirty, make().dirty]).toEqual([false, false])
})
test('a level of the engine is changed by the one line that differs, and everything else stays with the engine', async () => {
  const { make, folder, write, level } = shop()
  const desk = make()
  write(desk, TALE, 'enemy-rolls', -2)
  await desk.save()
  expect(desk.news).toBe('Saved.')
  expect(folder['content/difficulties/tale.yaml']).toBe('change: difficulty.tale\nsettings: { enemy-rolls: -2 }\n')
  expect(level(make(), TALE).settings).toEqual({ ...engine.find((it) => it.id === TALE)!.settings, 'enemy-rolls': -2 })
})
test('a setting the engine says and the game does not want is taken away, and comes back', async () => {
  const { make, folder, write, level, row } = shop()
  const first = make()
  first.write(TALE, row(first, 'critical-hits'), row(first, 'critical-hits').usual)
  await first.save()
  expect(folder['content/difficulties/tale.yaml']).toMatch(/critical-hits: null/)
  const second = make()
  expect(level(second, TALE).settings).not.toHaveProperty('critical-hits')
  write(second, TALE, 'critical-hits', 'none')
  await second.save()
  expect(level(make(), TALE).settings).toEqual(engine.find((it) => it.id === TALE)!.settings)
  // Nothing is left to say about it.
  expect(folder['content/difficulties/tale.yaml']).toBe('')
})
test('a file somebody has written keeps its words', async () => {
  const path = 'content/hard.yaml'
  const { make, folder, write } = shop({ 'game.yaml': GAME, [path]: '# Ours\nid: difficulty.iron\nname: Iron # for the brave\ntext: No mercy.\norder: 60\nsettings:\n  cleverness: 2.6 # all of it\n  night: rulebook\n---\nchange: difficulty.gentle\nname: Kind\n' })
  const desk = make()
  desk.change('difficulty.iron', { text: 'None at all.' })
  write(desk, 'difficulty.iron', 'falling', 'second-time')
  desk.change('difficulty.gentle', { name: 'Mild' })
  await desk.save()
  expect(folder[path]).toBe('# Ours\nid: difficulty.iron\nname: Iron # for the brave\ntext: None at all.\norder: 60\nsettings:\n  cleverness: 2.6 # all of it\n  night: rulebook\n  falling: second-time\n---\nchange: difficulty.gentle\nname: Mild\n')
  expect(Object.keys(folder)).toHaveLength(2)
})
test('a copy stands beside the old one, and gets its id from its name when it is kept', async () => {
  const { make, folder } = shop()
  const desk = make()
  desk.add(TALE)
  expect(desk.levels.map((it) => it.name).slice(0, 3)).toEqual(['Tale', 'Tale 2', 'Gentle'])
  const copy = desk.levels[1]!
  desk.change(copy.id, { name: 'Fireside!' })
  desk.start(copy.id)
  await desk.save()
  expect((parse(folder['content/difficulties/fireside.yaml']!) as { id: string }).id).toBe('difficulty.fireside')
  expect((parse(folder['game.yaml']!) as { difficulty: object }).difficulty).toEqual({ start: 'fireside' })
  expect(make().levels[1]).toMatchObject({ id: 'difficulty.fireside', settings: engine.find((it) => it.id === TALE)!.settings })
})
test('levels change places, also when two have the same number', async () => {
  const { make } = shop()
  const desk = make()
  desk.move(TALE, 1)
  await desk.save()
  expect(make().levels.map((it) => it.name).slice(0, 2)).toEqual(['Gentle', 'Tale'])
  const { make: again } = shop({ 'game.yaml': GAME, 'content/a.yaml': 'id: difficulty.a\nname: A\norder: 10\n' })
  const twins = again()
  const names = twins.levels.map((it) => it.name)
  twins.move(twins.levels[0]!.id, 1)
  expect(twins.levels.map((it) => it.name)).toEqual([names[1], names[0], ...names.slice(2)])
})
test('a level of the engine is left out in game.yaml, and can be brought back', async () => {
  const { make, folder, write } = shop()
  const first = make()
  write(first, TALE, 'enemy-rolls', -2)
  await first.save()
  const second = make()
  second.remove(TALE)
  await second.save()
  expect(folder['game.yaml']).toBe(`${GAME}without: [difficulty.tale]\n`)
  const third = make()
  expect([third.levels.some((it) => it.id === TALE), third.missing.map((it) => it.id)]).toEqual([false, [TALE]])
  third.bringBack(TALE)
  await third.save()
  expect(folder['game.yaml']).toBe(GAME)
  expect(make().levels.map((it) => it.id)).toEqual(engine.map((it) => it.id))
})
test('one level always stays', () => {
  const desk = shop().make()
  for (const it of desk.levels) desk.remove(it.id)
  expect(desk.levels).toHaveLength(1)
})
test('what players may choose is written only where it differs from "all but bigger numbers"', async () => {
  const { make, folder, row, optionOf } = shop()
  const desk = make()
  expect(desk.rules).toEqual(LEVEL_RULES)
  const at = optionOf(desk, 'damage-to-party', 1.5)
  expect(row(desk, 'damage-to-party').options[at]!.open).toBe(false)
  desk.offer(row(desk, 'damage-to-party'), at)
  desk.direct({ 'change-while-playing': 'easier' })
  await desk.save()
  expect((parse(folder['game.yaml']!) as { difficulty: object }).difficulty).toEqual({ 'change-while-playing': 'easier', 'players-may-choose': { 'damage-to-party': [0.2, 0.4, 0.6, 0.8, 1, 1.5] } })
  const next = make()
  next.offer(row(next, 'damage-to-party'), at)
  next.direct({ 'change-while-playing': 'any' })
  await next.save()
  expect(folder['game.yaml']).toBe(GAME)
})
test('where nothing can be written, everything can still be tried', async () => {
  const { make, folder, write } = shop(undefined, false)
  const desk = make()
  write(desk, TALE, 'enemy-rolls', -2)
  await desk.save()
  expect(folder).toEqual({ 'game.yaml': GAME })
  expect(desk.dirty).toBe(true)
})
