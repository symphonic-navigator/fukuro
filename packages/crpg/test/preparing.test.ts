// Preparations: one press, and the party has its lasting spells. The times, bonuses and slots come from the rulebook.
import type { Content, GameState } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { buffIn, doDeed, fightsWorth, groundOf, holdsNow, mayPrepare, mostAtOnce, NO_PREPARATIONS, plannedOn, prepare, prepareParty, prepBoard, prepLines, prepPart, prepSums, prepWork, prepWorth, readPreparations, SceneSchema, sceneWorld, storyHost, suggestedPlan, type PrepLine, type PrepPlan, type RunDeps, type RunSettings, type StoryWorld } from '../src/index.ts'

const rules = loadRules()
/** Brana in plate, Dagna the cleric, Pell with light armor, and Iselin the wizard without any, all of level 5. */
const setup = ({ content = rules, ready = {}, prepare: said = {}, far = [] }: { content?: Content; /** What the two casters have prepared. */ ready?: Record<string, string[]>; prepare?: Partial<RunSettings['prepare']>; far?: string[] } = {}) => {
  const scene = SceneSchema.parse({ name: 'T', size: [60, 12], creatures: ['fighter', 'cleric', 'rogue', 'wizard'].map((kind, i) => ({ key: kind, hero: hero(kind, 5), at: [far.includes(kind) ? 50 : 4 + i, 4] })) })
  const deps: RunDeps = { scene, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })), content, settings: { prepare: { open: true, always: false, time: true, nights: true, long: false, first: [], ...said } } }
  const world = structuredClone(sceneWorld(deps, prepare(scene, content, { seed: 3 }))) as StoryWorld
  for (const [who, spells] of Object.entries(ready)) {
    const book = Object.values(world.game.creatures[who]!.spellbooks)[0]!
    book.prepared = spells.map((spell) => ({ spell: `action.${spell}`, level: Object.values(content.action(`action.${spell}`).spell!.lists)[0]!, used: false }))
  }
  return { deps, world, board: prepBoard(world, deps) }
}
const plan = (lines: Record<string, Partial<PrepLine>>): PrepPlan => Object.fromEntries(Object.entries(lines).map(([id, line]) => [`action.${id}`, { on: [], by: null, when: null, ...line }]))
const on = (state: GameState, feature: string) => Object.values(state.instances).filter((it) => it.feature === `feature.${feature}`).map((it) => it.bearer.id).sort()
const left = (state: GameState, feature: string, who: string) => { const end = Object.values(state.instances).find((it) => it.feature === `feature.${feature}` && it.bearer.id === who)?.ends[0]; return end?.on === 'rounds' ? end.left : end?.on }
const all = ['brana', 'dagna', 'pell', 'iselin']

describe('what there is to plan with', () => {
  it('finds what lasts and helps, by itself, and in which part it belongs', () => {
    const { board } = setup()
    const names = (part: 'day' | 'fight' | 'worst') => prepLines(board, {}, part).map((b) => b.id.replace('action.', ''))
    // An hour a level; minutes a level; a round a level.
    expect(names('day')).toEqual(['mage-armor', 'magic-vestment', 'shield-other'])
    expect(names('fight')).toEqual(expect.arrayContaining(['bless', 'shield', 'shield-of-faith', 'bulls-strength', 'mirror-image', 'divine-favor']))
    expect(names('worst')).toEqual(expect.arrayContaining(['haste', 'prayer']))
    // Neither healing nor harm.
    expect(board.buffs.map((b) => b.id).filter((id) => /cure|bane|fireball|sleep|slow|stabilize/.test(id))).toEqual([])
    expect(buffIn(board, 'action.mage-armor')!.ways[0]).toMatchObject({ who: 'iselin', rounds: 5 * 600, level: 1, casterLevel: 5 })
    expect([buffIn(board, 'action.shield')!.whom, buffIn(board, 'action.bless')!.aim, buffIn(board, 'action.haste')!.ways[0]!.count]).toEqual([['iselin'], 'all', 5])
  })
  it('counts each prepared spell by itself, and knows the ones that are not prepared today', () => {
    const { board, world, deps } = setup({ ready: { dagna: ['shield-of-faith', 'shield-of-faith', 'bless'], iselin: ['shield'] } })
    const wayOf = (id: string) => buffIn(board, `action.${id}`)!.ways[0]!
    expect(['shield-of-faith', 'bless', 'mage-armor'].map((id) => [wayOf(id).kind, wayOf(id).of])).toEqual([['prepared', 2], ['prepared', 1], ['prepared', 0]])
    world.game.creatures['dagna']!.spellbooks['class.cleric']!.prepared[0]!.used = true
    const later = prepBoard(world, deps)
    const { pool } = wayOf('shield-of-faith')
    expect([later.now[pool], later.rested[pool]]).toEqual([1, 2])
  })
  it('lets all spells of a level share the slots of whoever does not prepare', () => {
    const definitions = loadDefinitions().map((d) => { const data = d.data as { id: string; casting?: object }; return data.id === 'class.wizard' ? { ...d, data: { ...data, casting: { ...data.casting, kind: 'spontaneous', written: undefined } } } : d })
    const { world, deps } = setup({ content: rulesContent(definitions) })
    Object.assign(world.game.creatures['iselin']!.spellbooks['class.wizard']!, { known: ['action.mage-armor', 'action.shield'], prepared: [], spent: [0, 2] })
    const board = prepBoard(world, deps)
    const [armor, shield] = ['mage-armor', 'shield'].map((id) => buffIn(board, `action.${id}`)!.ways[0]!)
    expect([armor!.kind, armor!.pool === shield!.pool]).toEqual(['shared', true])
    // Three slots at level 5, one more for the ability and one for the school. Two are gone.
    expect([board.now[armor!.pool], armor!.of]).toEqual([3, 5])
    const work = prepWork(board, plan({ 'mage-armor': { on: ['iselin', 'pell', 'dagna'] }, shield: { on: ['iselin'] } }), 'fight')
    expect([work.casts.length, work.left[armor!.pool]]).toEqual([3, 0])
    expect(work.misses).toEqual([{ buff: 'action.shield', on: ['iselin'], by: ['iselin'], why: 'no such spell left' }])
  })
})

describe('what a caster can keep on one creature at a time', () => {
  // By the rulebook there is one Light for each caster: the next one ends the one before it. Dagna and Iselin both have it.
  const light = (lines: Partial<PrepLine>) => plan({ light: { when: 'day', ...lines } })
  it('is found by what the effect does, and everything else has no such limit', () => {
    const { board } = setup()
    expect(board.buffs.filter((b) => b.single).map((b) => b.id)).toEqual(['action.light'])
    expect([mostAtOnce({}, buffIn(board, 'action.light')!), mostAtOnce(light({ by: 'dagna' }), buffIn(board, 'action.light')!), mostAtOnce({}, buffIn(board, 'action.guidance')!)]).toEqual([2, 1, Infinity])
  })
  it('is never planned for more than can have it, also in an old plan', () => {
    const { board } = setup()
    const buff = buffIn(board, 'action.light')!
    expect([plannedOn(light({ on: all }), buff).length, plannedOn(light({ on: ['*'], by: 'iselin' }), buff).length, plannedOn(light({ on: ['pell'] }), buff)]).toEqual([2, 1, ['pell']])
  })
  it('comes from a different caster for each of them, and all of them keep it', () => {
    const { world, deps } = setup()
    const done = prepareParty(world, deps, light({ on: ['brana', 'pell'] }), 'day')
    expect([done.casts.map((c) => c.by).sort(), done.misses, on(done.world.game, 'light')]).toEqual([['dagna', 'iselin'], [], ['brana', 'pell']])
  })
  it('leaves the light alone that is there already, and takes the other caster', () => {
    const { world, deps } = setup()
    const first = prepareParty(world, deps, light({ on: ['brana'] }), 'day')
    const second = prepareParty(first.world, deps, light({ on: ['brana', 'pell'] }), 'day')
    expect([second.casts.length, second.casts[0]!.by !== first.casts[0]!.by, on(second.world.game, 'light')]).toEqual([1, true, ['brana', 'pell']])
  })
  it('is not kept up all the time, where it would go to and fro', () => {
    const { board } = setup({ prepare: { always: true } })
    expect([buffIn(board, 'action.light')!.always, buffIn(board, 'action.guidance')!.always]).toEqual([false, true])
  })
})

describe('what it is worth', () => {
  it('knows what is in vain, and why', () => {
    const { board } = setup()
    const armor = buffIn(board, 'action.mage-armor')!
    // Force and steel are both armor, and only the better one counts: 9 of full plate against 4.
    expect(prepWorth(board, {}, armor, 'brana')).toEqual({ gains: [], vain: true, because: 'Full Plate' })
    expect(prepWorth(board, {}, armor, 'iselin')).toEqual({ gains: [{ stat: 'ac', by: 4, type: 'armor' }], vain: false, because: null })
    // A luck bonus beside another one.
    const favor = buffIn(board, 'action.divine-favor')!
    expect(prepWorth(board, plan({ prayer: { on: all, when: 'fight' } }), favor, 'dagna')).toMatchObject({ vain: true, because: 'Prayer' })
    expect(prepWorth(board, {}, favor, 'dagna').vain).toBe(false)
    // No number, but never in vain.
    expect(prepWorth(board, {}, buffIn(board, 'action.mirror-image')!, 'iselin')).toMatchObject({ gains: [], vain: false })
  })
  it('adds up what everybody has in the end', () => {
    const { board } = setup()
    const mine = plan({ 'mage-armor': { on: ['iselin'] }, shield: { on: ['iselin'] }, 'shield-of-faith': { on: ['iselin'] }, bless: { on: all } })
    const [before, day, fight] = [prepSums(board, mine, null), prepSums(board, mine, 'day'), prepSums(board, mine, 'fight')].map((s) => s['iselin']!)
    expect([day!.ac - before!.ac, fight!.ac - before!.ac, fight!.attack - before!.attack]).toEqual([4, 4 + 4 + 2, 1])
  })
  it('suggests something that wastes nothing', () => {
    const { board } = setup()
    const usual = suggestedPlan(board)
    expect(plannedOn(usual, buffIn(board, 'action.mage-armor')!)).toEqual(['iselin'])
    expect(plannedOn(usual, buffIn(board, 'action.bless')!)).toEqual(all)
    // Whoever strikes hardest is made stronger. What also has a price is left to the player.
    expect(plannedOn(usual, buffIn(board, 'action.bulls-strength')!)).toEqual(['brana'])
    expect(usual['action.enlarge-person']).toBeUndefined()
    // Better words are no help in a fight. Whoever wants them there puts them in, or the game names them.
    expect(usual['action.enhanced-diplomacy']).toBeUndefined()
    expect(suggestedPlan(board, ['action.enhanced-diplomacy'])['action.enhanced-diplomacy']!.on).toEqual(all)
    expect(prepWork(board, usual, 'worst', { rested: true }).misses).toEqual([])
    for (const [id, line] of Object.entries(usual)) for (const who of line.on) expect([id, who, prepWorth(board, usual, buffIn(board, id)!, who).vain]).toEqual([id, who, false])
  })
})

describe('getting ready', () => {
  const mine = plan({ 'mage-armor': { on: ['iselin'] }, shield: { on: ['iselin'] }, 'shield-of-faith': { on: ['brana', 'pell'] }, bless: { on: all } })
  const ready = { dagna: ['bless', 'shield-of-faith', 'shield-of-faith'], iselin: ['mage-armor', 'shield'] }
  it('casts all at the same time, long spells first, and all are done at the same moment', () => {
    const { board } = setup({ ready })
    const { casts, rounds, misses } = prepWork(board, mine, 'fight')
    expect([rounds, misses]).toEqual([3, []])
    expect(casts.filter((c) => c.by === 'iselin').map((c) => [c.buff, c.round])).toEqual([['action.mage-armor', 1], ['action.shield', 2]])
    expect(casts.filter((c) => c.by === 'dagna').map((c) => c.round)).toEqual([0, 1, 2])
    expect(prepWork(board, mine, 'day').casts.map((c) => c.buff)).toEqual(['action.mage-armor'])
  })
  it('spends the slots, takes its time, and does nothing twice', () => {
    const { world, deps } = setup({ ready })
    const done = prepareParty(world, deps, mine, 'fight')
    const { game } = done.world
    expect([done.misses, done.casts.length, done.took]).toEqual([[], 5, 3])
    expect([on(game, 'bless'), on(game, 'shield-of-faith'), on(game, 'mage-armor'), on(game, 'shield')]).toEqual([[...all].sort(), ['brana', 'pell'], ['iselin'], ['iselin']])
    expect(game.creatures['dagna']!.spellbooks['class.cleric']!.prepared.every((p) => p.used)).toBe(true)
    // The last ones are fresh: a shield of five minutes, and an armor of five hours that is a round old.
    expect([left(game, 'shield', 'iselin'), left(game, 'mage-armor', 'iselin'), game.clock - world.game.clock]).toEqual([50, 3000 - 1, 2])
    expect(prepWork(prepBoard(done.world, deps), mine, 'fight')).toMatchObject({ casts: [], misses: [] })
    expect(world.game.creatures['dagna']!.spellbooks['class.cleric']!.prepared.some((p) => p.used)).toBe(false)
  })
  it('of the same length, what costs nothing comes first, and a round of it for everybody is not begun again', () => {
    const ready = { dagna: ['divine-favor', 'guidance', 'resistance'], iselin: [] }
    const mine = plan({ 'divine-favor': { on: ['dagna'] }, guidance: { on: all }, resistance: { on: all } })
    const { world, deps } = setup({ ready })
    const done = prepareParty(world, deps, mine, 'fight')
    // All of them last a minute, which is ten rounds.
    expect([done.took, done.casts.at(-1)!.buff, left(done.world.game, 'divine-favor', 'dagna')]).toEqual([9, 'action.divine-favor', 10])
    expect(prepWork(prepBoard(done.world, deps), mine, 'fight')).toMatchObject({ casts: [], misses: [] })
  })
  it('takes no time if the game says so', () => {
    const { world, deps } = setup({ ready, prepare: { time: false } })
    const done = prepareParty(world, deps, mine, 'fight')
    expect([done.took, done.world.game.clock]).toEqual([0, world.game.clock])
  })
  it('renews what has less than a quarter of its time left', () => {
    const { world, deps } = setup({ ready: { ...ready, iselin: ['shield', 'shield'] } })
    const once = prepareParty(world, deps, plan({ shield: { on: ['iselin'] } }), 'fight').world
    const after = (rounds: number) => { const game = structuredClone(once.game); for (const it of Object.values(game.instances)) for (const e of it.ends) if (e.on === 'rounds') e.left -= rounds; const board = prepBoard({ ...once, game }, deps); return [holdsNow(board, 'action.shield', 'iselin')?.left ?? null, prepWork(board, plan({ shield: { on: ['iselin'] } }), 'fight').casts.length] }
    expect([after(37), after(38)]).toEqual([[13, 0], [null, 1]])
  })
  it('says what was not possible, and who should have done it', () => {
    const { world, deps, board } = setup({ ready: { dagna: ['shield-of-faith'], iselin: [] }, far: ['rogue'] })
    const { misses } = prepWork(board, mine, 'fight')
    expect(misses).toEqual(expect.arrayContaining([
      { buff: 'action.mage-armor', on: ['iselin'], by: ['iselin'], why: 'not prepared' },
      { buff: 'action.shield-of-faith', on: ['pell'], by: ['dagna'], why: 'no such spell left' },
    ]))
    const away = prepareParty(world, deps, plan({ 'shield-of-faith': { on: ['pell'] } }), 'fight')
    expect([away.casts, away.misses]).toEqual([[], [{ buff: 'action.shield-of-faith', on: ['pell'], by: ['dagna'], why: 'too far away' }]])
    expect(away.world.game.creatures['dagna']!.spellbooks['class.cleric']!.prepared[0]!.used).toBe(false)
  })
  it('reaches everybody near with what spreads, and says who was not', () => {
    const { world, deps } = setup({ ready: { dagna: ['bless'], iselin: [] }, far: ['rogue'] })
    const done = prepareParty(world, deps, plan({ bless: { on: all } }), 'fight')
    expect(on(done.world.game, 'bless')).toEqual(['brana', 'dagna', 'iselin'])
    expect(done.misses).toEqual([{ buff: 'action.bless', on: ['pell'], by: ['dagna'], why: 'too far away' }])
  })
  it('lets the player choose the caster and the part', () => {
    const { board } = setup({ ready: { dagna: ['bulls-strength'], iselin: ['bulls-strength'] } })
    const by = (who: string | null) => prepWork(board, plan({ 'bulls-strength': { on: ['brana'], by: who } }), 'fight').casts.map((c) => c.by)
    expect([by('iselin'), by('dagna'), by(null).length]).toEqual([['iselin'], ['dagna'], 1])
    const moved = plan({ 'bulls-strength': { on: ['brana'], when: 'worst' } })
    expect(prepPart(moved, buffIn(board, 'action.bulls-strength')!)).toBe('worst')
    expect([prepWork(board, moved, 'fight').casts.length, prepWork(board, moved, 'worst').casts.length]).toEqual([0, 1])
  })
  it('tells for how many fights it is enough', () => {
    const { board } = setup({ ready: { dagna: ['shield-of-faith', 'shield-of-faith', 'shield-of-faith'], iselin: ['mage-armor'] } })
    expect(fightsWorth(board, plan({ 'mage-armor': { on: ['iselin'] }, 'shield-of-faith': { on: ['brana'] } }))).toBe(3)
    expect(fightsWorth(board, plan({ 'mage-armor': { on: ['iselin'] } }))).toBe(0)
  })
  it('goes on with people who are gone, and with spells nobody knows any more', () => {
    const { world, deps } = setup({ ready })
    const done = prepareParty(world, deps, plan({ 'shield-of-faith': { on: ['brana', 'somebody'], by: 'somebody' }, 'long-forgotten': { on: ['brana'] } }), 'fight')
    expect([done.casts, done.misses]).toEqual([[], [{ buff: 'action.shield-of-faith', on: ['brana'], by: [], why: 'nobody of you can cast it' }]])
  })
})

describe('what a game decides', () => {
  it('keeps it shut until the game or its story opens it', () => {
    const { world, deps } = setup()
    const shut = { ...deps, settings: {} }
    expect([mayPrepare(world, shut), mayPrepare(world, deps)]).toEqual([false, true])
    const host = storyHost(rules)
    const opened = host.apply(world, { do: 'set-preparations', with: { open: true } }, null)
    expect(mayPrepare(opened, shut)).toBe(true)
    expect(mayPrepare(host.apply(opened, { do: 'set-preparations', with: { open: false } }, null), deps)).toBe(false)
    expect(host.load(host.save(opened)).preparations).toEqual(opened.preparations)
  })
  it('lets spells of minutes hold until the next night, whoever casts them how', () => {
    const { world, deps, board } = setup({ prepare: { long: true }, ready: { dagna: ['shield-of-faith'], iselin: ['haste'] } })
    expect(prepLines(board, {}, 'day').map((b) => b.id)).toContain('action.shield-of-faith')
    const done = doDeed(world, deps, 'dagna', { kind: 'spell', book: 'class.cleric', spell: 'action.shield-of-faith', level: 1 }, ['brana'])
    if (!done.ok) throw new Error(done.because)
    expect(left(done.world.game, 'shield-of-faith', 'brana')).toBe('rest')
    expect(holdsNow(prepBoard(done.world, deps), 'action.shield-of-faith', 'brana')).toMatchObject({ left: Infinity, of: Infinity })
    // A round a level stays what it is.
    expect(buffIn(board, 'action.haste')!.ways[0]!.rounds).toBe(5)
  })
  it('reads what a save knows, also an older one', () => {
    expect(readPreparations(undefined)).toEqual(NO_PREPARATIONS)
    expect(readPreparations({ open: 'yes', nights: false, plan: { 'action.bless': { on: ['brana', 3], when: 'noon' }, broken: 7 } })).toEqual({ open: null, nights: false, plan: { 'action.bless': { on: ['brana'], by: null, when: null } } })
  })
})
