// A second game, quite unlike the first. It keeps the engine honest: what works here belongs to no game in particular.
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { roomOf, aidFault, rationFault, levelFaults, levelName, levelProblem, levelRows, levelsIn, levelSummary, levelValues, openStory, startLevel, act, begin, beginsAt, coins, groundBook, groundOf, holdsNow, mayPrepare, playOut, prepare, prepareParty, prepBoard, runSettingsOf, SceneSchema, sceneWorld, houseRulesOf, storyHost, storyWorld, suggestedPlan, type RunDeps, type Scene, type StoryWorld } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog } from '@fukuro/render'
import type { OpenScripts } from '@fukuro/game/scripts'
import { openCode } from '@fukuro/game'
import ownCode from './other-game/code/index.ts'
import { Combat } from '../src/game/combat.ts'
import { groundsOf } from '../src/game/grounds.ts'
import { Rising } from '../src/game/rising.ts'
import { teamLines } from '../src/game/together.ts'
import { addMonster, levelUp, petOf, rest, syncFeatures, birthright, heroKinds, makeHero, Company, groundWords, harmfulSquares, disarmOdds, addItem, container, answer, beginOnGround, change, checkContent, CORE, equip, execute, formatIssue, look, previewAid, reactionsOf, scriptedDice, whyNot, type AnyCommand, type Content, type GameState, type LevelUp } from '@fukuro/rules'
import { rulesContent, rulesPack } from '@fukuro/rules-data'
import { definitionsOf, laidDefinitions, loadDefinitions } from '@fukuro/rules-data/node'
import { withGameSettings, type CheckRequest } from '@fukuro/story'
import { loadProject } from '@fukuro/story/node'
import { openGame } from '../game-check.ts'
import { ENGINE, gameFolder, placesIn } from '../game-folder.ts'
import { mixesOf } from '../sounds-folder.ts'
import { mixOnTop } from '../src/game/place-sound.ts'
import { sceneView } from '../src/game/scene-view.ts'
import { speciesOf, Making } from '../src/game/making.ts'
import { chaptersOf } from '../src/game/chapters.ts'
import { artOf } from '../src/game/item-looks.ts'
import { lookOf, shapeOf } from '../src/game/looks.ts'
import { symbolOfAction, symbolOfClass, symbolOfEffect } from '../src/game/symbols.ts'
import { lookFaults } from '../src/look-check.ts'
import { thingsToPlace } from '../src/things.ts'
import { Library } from '../src/story/library.ts'
import { houseOf, levelRulesIn, readStories } from '../stories-folder.ts'
import { readScene } from '../src/scene-file.ts'
import { readScripts } from '../scripts-folder.ts'
import { storiesModule } from '../stories-plugin.ts'

const place = mkdtempSync(join(tmpdir(), 'fukuro-'))
const dir = join(place, 'game')
const idOf = ({ data }: { data: unknown }) => (data as { id: string }).id
const engine = loadDefinitions().map(idOf)
const own = loadDefinitions(new URL('other-game/content', import.meta.url).pathname)
let content: Content
let scripts: OpenScripts
let scene: Scene
beforeAll(() => {
  cpSync(new URL('other-game', import.meta.url), dir, { recursive: true })
  // What "pnpm install" does.
  mkdirSync(join(dir, 'node_modules/@fukuro'), { recursive: true })
  for (const [name, at] of [['stories', 'stories'], ['game', 'packages/game']] as const) symlinkSync(join(ENGINE, at), join(dir, 'node_modules/@fukuro', name))
  scripts = readScripts(join(dir, 'scripts'))
  content = rulesContent(definitionsOf(gameFolder(dir)), scripts.pack)
  const read = readScene(readFileSync(join(dir, 'scenes/first-scene.yaml'), 'utf8'), content)
  if (!read.ok) throw new Error(read.problem)
  scene = read.scene
})
afterAll(() => rmSync(place, { recursive: true, force: true }))
const problemsWith = (...more: object[]) => checkContent([CORE, rulesPack([...own, ...more.map((data) => ({ data }))]), scripts.pack]).issues.map(formatIssue).join('\n')

describe('a second game', () => {
  it('passes its checks, story and all, with nothing of the content of the engine', () => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [join(ENGINE, 'scripts/game.ts'), dir, 'check'], { encoding: 'utf8' })
    expect([status, stderr]).toEqual([0, ''])
    expect(stdout).toContain(`${own.length} definitions, all fine`)
    expect(stdout).toContain('1 of 1 playthroughs pass, no errors, 0 warnings')
  }, 60_000)
  it('says a thing of the engine anew, and gets its own', () => {
    expect(engine).toContain('item.longsword')
    expect(content.item('item.longsword').name).toBe('Boarding Sword')
    // The same on top of the rulebook, where the name is taken.
    const { definitions, covers } = laidDefinitions({ layers: [{ layer: 'Cinder Line', content: gameFolder(dir).content }] })
    expect(covers).toContainEqual({ id: 'item.longsword', by: 'Cinder Line', over: 'the rules', how: 'anew' })
    expect(rulesContent(definitions, scripts.pack).item('item.longsword').name).toBe('Boarding Sword')
  })
  it('has levels of difficulty of its own, and none of the engine', () => {
    const rules = levelRulesIn(gameFolder(dir))
    expect(levelsIn(content).map((it) => it.name)).toEqual(['Easy Shift', 'Regular Shift'])
    expect(levelFaults(content, rules)).toEqual([])
    const start = startLevel(content, rules)!
    expect(levelName(content, start)).toBe('Easy Shift')
    const usual = openStory(content, { definitions: withGameSettings([], houseOf(gameFolder(dir))) }).content.ownSettings
    const choosing = { content, rules, rows: levelRows(content, usual, rules), taken: start }
    expect(levelSummary(choosing.rows, levelValues(choosing.rows, content, start))).toBe('1 easier, the rest as written.')
    expect(levelProblem(choosing, { level: 'difficulty.regular-shift' })).toBe('While playing, this game only gets easier.')
  })
  it('fights to the end by itself, whoever wins', () => {
    const all = { ...scene, creatures: scene.creatures.map((c) => ({ ...c, controller: 'ai' as const })) }
    for (const seed of [1, 2, 3]) {
      const begun = begin(all, prepare(all, content, { seed }), content, () => ({ blocks: 'none', x: 0, y: 0 }))
      if (!begun.ok) throw new Error(begun.reason)
      const { state, events } = playOut(begun.state, content)
      expect(state.encounter!.winner).not.toBeNull()
      expect(events.some((e) => e.type === 'attack' && e.label === 'Rivet Gun')).toBe(true)
      expect(events.at(-1)!.type).toBe('combat-ended')
    }
  })
  it('has a companion of its own, that asks its master, helps them, and is not to be had again', () => {
    const { state, ids } = prepare(scene, content, { seed: 1 })
    const ada = Object.values(ids).find((id) => state.creatures[id]!.progressions[0]?.id === 'class.stoker')!
    const taught = change(state, content, (w) => { w.creature(ada).progressions[0]!.level = 3; w.creature(ada).feats.push('feature.coal-rat-friend'); w.touch(); syncFeatures(w, ada) }).state
    const rat = petOf(taught, ada, 'coal-rat')!
    expect([rat.name, rat.side, rat.skills]).toEqual(['Coal Rat', 'heroes', { engines: 3 }])
    const engines = (it: typeof state) => look(it, content, (w) => w.stat(ada, 'skill.engines').total)
    const dead = change(taught, content, (w) => { w.creature(rat.id).dead = true; w.touch() }).state
    expect(engines(taught) - engines(dead)).toBe(2)
    expect(change(dead, content, (w) => rest(w, [ada, rat.id])).state.creatures[rat.id]!.dead).toBe(true)
  })
  it('lets the player choose what its companion gets used to, and it keeps that while it grows', () => {
    const { state, ids } = prepare(scene, content, { seed: 1 })
    const ada = Object.values(ids).find((id) => state.creatures[id]!.progressions[0]?.id === 'class.stoker')!
    const at = (from: typeof state, level: number) => change(from, content, (w) => { const it = w.creature(ada); it.progressions[0]!.level = level; if (!it.feats.includes('feature.coal-rat-friend')) it.feats.push('feature.coal-rat-friend'); w.touch(); syncFeatures(w, ada) }).state
    const third = at(state, 3)
    const rat = petOf(third, ada, 'coal-rat')!.id
    const rising = (it: typeof state, up: LevelUp = {}) => new Rising(it, content, rat, up, () => {})
    expect(rising(at(state, 2)).chapters).toEqual([])
    expect(rising(third).chapters).toMatchObject([{ name: 'Habit', left: 1 }])
    const pick = { choices: { 'class.coal-rat': { habit: ['feature.bites-twice'] } } }
    expect(rising(third, pick).sheet.problem).toBeNull()
    const chosen = change(third, content, (w) => levelUp(w, rat, pick)).state
    expect([rising(chosen).chapters, petOf(at(chosen, 5), ada, 'coal-rat')!.progressions[0]!.choices]).toEqual([[], { habit: ['feature.bites-twice'] }])
  })
  it('has rules of its own house, said once for all stories', async () => {
    const { settings } = (await loadProject(join(dir, 'stories/beginning'), gameFolder(dir).settings)).content
    expect(runSettingsOf(settings)).toMatchObject({ steps: 5, fight: 120, party: null, falling: 'injured', held: 'run-on', prepare: { open: true, time: false, nights: true, long: false } })
    // What its story says itself.
    expect([settings.night, settings['who-rolls']]).toEqual(['rulebook', 'player'])
    expect(storiesModule(gameFolder(dir))).toContain('"night":"rulebook"')
    expect((await openGame(gameFolder(dir))).library.find('beginning')!.content.settings.night).toBe('rulebook')
  })
  it('has its own food and its own risk for the night, and nobody asks for that of the engine', async () => {
    const { settings } = (await loadProject(join(dir, 'stories/beginning'), gameFolder(dir).settings)).content
    expect([runSettingsOf(settings).nights, runSettingsOf((await loadProject(join(dir, 'stories/beginning'))).content.settings).nights]).toEqual([{ risk: 0.4, camps: { risk: 0.1 } }, {}])
    expect([runSettingsOf(settings).rations, rationFault(content, settings.rations), rationFault(content, 'item.trail-ration')]).toEqual(['item.shift-loaf', null, expect.stringMatching(/there is no item/)])
  })
  it('has slots, kinds of damage, coins and light of its own, and none of the coins of the rulebook', () => {
    const { state, ids } = prepare(scene, content, { seed: 1 })
    expect(Object.values(state.items).find((it) => it.base === 'item.shell-belt')!.where).toEqual({ at: 'worn', creature: ids['one'], slot: 'bandolier' })
    expect(coins(1234, content)).toBe('12 scrip 7 bits')
    expect(content.item('item.steam-lance').weapon!.types).toEqual(['steam'])
    expect(sceneView(scene, content).mood).toMatchObject({ ground: '#7a3a1c', lamps: 1 })
    expect(beginsAt(scene, content)).toBe(21)
    expect(problemsWith({ id: 'item.x', name: 'X', slot: 'bandoleer' })).toContain('did you mean "bandolier"')
  })
})

describe('its own scripts', () => {
  it('make a glove a weapon and a magic implement, and ask the story', async () => {
    expect([scripts.problems, scripts.all.map((it) => it.name)]).toEqual([[], ['charge-the-glove', 'let-the-storm-go', 'show-the-glove', 'dress-for-work', 'hide-in-steam', 'scald', 'pressure', 'blow-off', 'night-shift']])
    expect(problemsWith({ id: 'feature.x', name: 'X', kind: 'item-property', on: { 'attack.hit': { as: 'attacker', handler: 'charge-the-gloves' } } })).toContain('did you mean "charge-the-glove"')
    const ground = () => ({ blocks: 'none' as const, x: 0, y: 0 })
    const close = { ...scene, creatures: scene.creatures.map((c) => (c.key === 'hound' ? { ...c, at: [7, 8] as [number, number] } : c)) }
    const prepared = prepare(close, content, { seed: 4 })
    const { ids } = prepared
    const [ada, hound] = [ids['one']!, ids['hound']!]
    const armed = change(prepared.state, content, (w) => { for (const it of Object.values(w.state.items)) if (it.where.at === 'worn' && it.where.slot === 'main-hand') it.where = { at: 'in', container: 'bag' }; equip(w, ada, addItem(w, { item: 'item.storm-glove' }, { at: 'in', container: 'bag' }), 'main-hand') }).state
    const begun = begin(close, { ...prepared, state: armed }, content, ground)
    if (!begun.ok) throw new Error(begun.reason)
    // Ada is first, hits whatever she wants to, and the hound can take it.
    const stored = (s: GameState) => look(s, content, (w) => w.actives(ada).find((it) => it.feature.id === 'feature.stored-storm')!.instance.state['stored'])
    const go: AnyCommand = { type: 'use', actor: ada, action: 'action.let-the-storm-go', targets: [hound] }
    const ready = change(begun.state, content, (w) => { w.state.encounter!.current = w.state.encounter!.order.findIndex((o) => o.creature === ada) }).state
    expect(whyNot(ready, go, content)).toBeNull()
    expect(execute(ready, go, content)).toMatchObject({ status: 'rejected', reason: 'nothing is stored in the glove' })
    const strike = execute({ ...ready, arranged: { natural: 19, side: 'heroes', keep: false } }, { type: 'attack', actor: ada, target: hound }, content)
    if (strike.status !== 'done') throw new Error(JSON.stringify(strike))
    expect(stored(strike.state)).toBe(1)

    // Two bolts, and one more once the gatekeeper has opened the gate.
    const dice = (s: GameState) => {
      const done = execute(change(s, content, (w) => { w.actives(ada).find((it) => it.feature.id === 'feature.stored-storm')!.instance.state['stored'] = 2 }).state, go, content)
      if (done.status !== 'done') throw new Error(JSON.stringify(done))
      expect(stored(done.state)).toBe(0)
      expect(whyNot(done.state, go, content)).not.toBeNull()
      return done.events.flatMap((e) => (e.type === 'roll' && e.purpose === 'the storm' ? [e.results.length] : []))
    }
    const story = new Library((await readStories(gameFolder(dir))).folders, content, scripts.hooks).find('beginning')!
    const world = storyWorld(ready, { ids })
    const told = story.start(world, { seed: 1 }).game
    const opened = story.report(told, { world: told.world, events: [], effects: [{ set: 'state.gate-open', to: true }] }).game
    expect([ready, told.world.game, opened.world.game].map(dice)).toEqual([[2], [2], [3]])
    // Neither a save nor a copy as text has the story twice.
    expect(JSON.stringify(opened.world.game)).toBe(JSON.stringify(ready))
  })
  it('put something on somebody in the middle of a conversation, and the next line knows it', async () => {
    const story = new Library((await readStories(gameFolder(dir))).folders, content, scripts.hooks).find('beginning')!
    const talk = (glove: boolean) => {
      const { state, ids } = prepare(scene, content, { seed: 1 })
      const bag = glove ? change(state, content, (w) => { container(w, 'bag'); addItem(w, { item: 'item.storm-glove' }, { at: 'in', container: 'bag' }) }).state : state
      const world = storyWorld(bag, { ids, creatures: { 'character.gatekeeper': ids['gatekeeper']! }, here: ['character.gatekeeper'] })
      const first = story.talk(story.start(world, { seed: 1 }).game, { with: 'character.gatekeeper' })
      const asked = first.status === 'talking' ? story.choose(first.talk, 'open-up~g2b8mw') : first
      if (asked.status !== 'talking') throw new Error(asked.status)
      expect(asked.problems).toEqual([])
      return { lines: asked.talk.view.lines.length, worn: Object.values(asked.talk.draft.world.game.items).find((it) => it.base === 'item.storm-glove')?.where }
    }
    expect(talk(true)).toMatchObject({ lines: 2, worn: { at: 'worn', slot: 'main-hand' } })
    expect(talk(false)).toEqual({ lines: 1, worn: undefined })
  })
})

describe('its own fights', () => {
  it('begin with its own word, and glow in its own color when it gets bad', async () => {
    const words = (await loadProject(join(dir, 'stories/beginning'), gameFolder(dir).settings)).content.settings.combat
    expect(words).toMatchObject({ begin: 'Man the valves', won: 'Victory', edge: '#c8641e' })
    const combat = new Combat(scripts.combat, { run: (_: string, work: () => void) => work() } as never)
    const crew = (health: number, open = false) => ({ words, surprise: null, edge: null, view: { mode: 'fight' as const, round: 1, people: [{ mine: true, health }], state: (id: string) => id === 'state.gate-open' && open } as never })
    const game = {}
    expect(combat.follow(game, crew(1))).toMatchObject({ title: 'Man the valves' })
    expect(combat.edge).toEqual({ color: '#c8641e', strength: 0.55 })
    combat.follow(game, crew(0.3))
    expect(combat.edge).toEqual({ color: '#ff7a1a', strength: 0.9 })
    expect([combat.look('won', crew(1), 2).sub, combat.look('won', crew(1, true), 2).sub]).toEqual(['After 2 rounds', 'And the gate is open'])
  })
})

describe('its own reactions', () => {
  it('uses one of its own, changes one of the engine, and goes without another', () => {
    const { state: begun, ids } = prepare(scene, content, { seed: 1 })
    const ada = ids['one']!
    expect(look(begun, content, (w) => reactionsOf(w, ada)).map((r) => [r.name, r.start, r.limit])).toEqual([['Boarding strike', 'always', undefined], ['Steam Valve', 'ask', undefined]])
    const fight = begin({ ...scene, creatures: scene.creatures.map((c) => (c.key === 'hound' ? { ...c, at: [7, 8] as [number, number] } : c)) }, prepare({ ...scene, creatures: scene.creatures.map((c) => (c.key === 'hound' ? { ...c, at: [7, 8] as [number, number] } : c)) }, content, { seed: 1 }), content, () => ({ blocks: 'none', x: 0, y: 0 }))
    if (!fight.ok) throw new Error(fight.reason)
    const hound = ids['hound']!
    const turn = (id: string) => change(fight.state, content, (w) => { const e = w.state.encounter!; e.acted = [ada, hound]; e.current = e.order.findIndex((o) => o.creature === id); e.turns[id] = { ...e.turns[id], standard: 1, move: 1, swift: 1, moved: false, stepped: false, attacks: [], hits: [], started: true }; e.positions[hound] = { ...e.positions[ada]!, x: e.positions[ada]!.x + 1 } }).state
    const bite = execute({ ...turn(hound), arranged: { natural: 19, side: 'foes', keep: false }, dice: scriptedDice([19, 12]) }, { type: 'attack', actor: hound, target: ada }, content)
    if (bite.status !== 'question') throw new Error(JSON.stringify(bite).slice(0, 300))
    // d20 + 2 for Dexterity 15 or more against 9.
    expect(bite.question.offers).toMatchObject([{ who: ada, name: 'Steam Valve', left: 2, cost: 'free', roll: { goal: 9 } }])
    const gone = answer(bite.state, bite.question.options[0]!.id, content)
    if (gone.status !== 'done') throw new Error(JSON.stringify(gone).slice(0, 300))
    expect(gone.events.filter((e) => e.type === 'attack')).toMatchObject([{ outcome: 'negated' }])
    expect(whyNot(turn(ada), { type: 'ready', actor: ada, trigger: 'enemy-attacks' }, content)).toBe('cannot be readied')
    expect(problemsWith({ id: 'reaction.x', name: 'X', cue: 'x', on: 'attack.hit', handler: 'hide-in-stem' })).toContain('did you mean "hide-in-steam"')
  })
})

describe('its own trap', () => {
  it('is found and mended with a skill of its own, does what its own script says, and is ready again after a while', () => {
    const prepared = prepare(scene, content, { seed: 1 })
    const [ada, hound] = [prepared.ids['one']!, prepared.ids['hound']!]
    const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
    if (!begun.ok) throw new Error(begun.reason)
    let { state } = change(begun.state, content, (w) => { const { x, y } = w.state.encounter!.positions[hound]!; w.creature(hound).damage = -100; w.traps.lay({ id: 'valve', trap: 'trap.loose-valve', squares: [`${x},${y}`], side: 'heroes' }) })
    expect(state.secrets['valve']).toMatchObject({ skill: 'engines', dc: 12, found: null })
    expect(groundsOf(state, content).views).toEqual([])
    const blow = () => { const done = change(state, content, (w) => { w.traps.spring('valve', hound) }); state = done.state; return done.events.filter((e) => e.type === 'damage').length }
    expect([blow(), blow(), state.zones['valve']!.trap!.is]).toEqual([1, 0, 'sprung'])
    state = change(state, content, (w) => { w.traps.set('valve', 'armed') }).state
    expect(groundsOf(state, content).views).toEqual([{ look: 'soot', color: '#c8641e', squares: state.zones['valve']!.squares }])
    // The pressure is gone after the second time.
    expect(blow()).toBe(1)
    state = change(state, content, (w) => { w.traps.set('valve', 'armed') }).state
    expect(blow()).toBe(0)
    state = change(state, content, (w) => { w.traps.set('valve', 'armed') }).state
    expect(look(state, content, (w) => disarmOdds(w, ada, 'valve'))).toMatchObject({ dc: 12 })
  })
  it('is offered in the Studio, and none of the engine is', () => {
    expect(thingsToPlace({ content, catalog: new Catalog(BASE_ASSETS), story: null, level: 1 }).filter((it) => it.group === 'Traps').map((it) => it.name)).toEqual(['Loose Valve'])
  })
})

describe('its own ground', () => {
  it('is poured by its own action, remembers how long each has been in it, and answers to its own kinds of damage', () => {
    const prepared = prepare(scene, content, { seed: 1 })
    const { ids } = prepared
    const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
    if (!begun.ok) throw new Error(begun.reason)
    const [ada, hound] = [ids['one']!, ids['hound']!]
    let state = change(begun.state, content, (w) => { w.state.encounter!.current = w.state.encounter!.order.findIndex((o) => o.creature === ada); w.creature(hound).damage = -100 }).state
    const at = state.encounter!.positions[hound]!
    const ac = () => look(state, content, (w) => w.stat(hound, 'ac').total)
    const before = ac()
    const vented = execute(state, { type: 'use', actor: ada, action: 'action.vent-the-boiler', at }, content)
    if (vented.status !== 'done') throw new Error(JSON.stringify(vented))
    state = vented.state
    expect(ac()).toBe(before + 2)
    const breaths = () => look(state, content, (w) => w.ground.at(`${at.x},${at.y}`)[0]?.instance.state['$each'] as Record<string, { breaths: number }>)?.[hound]?.breaths
    expect(breaths()).toBe(1)
    // Its own script says what cannot be seen. Whoever has breathed it is warned: coming back and staying makes three.
    const words = () => look(state, content, (w) => groundWords(w, `${at.x},${at.y}`, hound).flatMap((g) => g.tells))
    const warned = () => look(state, content, (w) => [ada, hound].map((id) => harmfulSquares(w, id).size > 0))
    expect([words(), warned()]).toEqual([['1 more breath without harm'], [false, true]])
    // Two more rounds of standing still.
    const hurt: number[] = []
    for (const round of [1, 2]) {
      const next = change(state, content, (w) => { w.state.clock += round; beginOnGround(w, hound) })
      state = next.state
      hurt.push(next.events.filter((e) => e.type === 'damage').length)
    }
    expect([breaths(), hurt]).toEqual([3, [0, 1]])
    expect([words(), warned()]).toEqual([[], [false, true]])
    const dusty = change(state, content, (w) => { w.ground.lay('ground.coal-dust', ['1,9', '2,9', '3,9']); w.ground.touch({ type: 'steam', squares: ['1,9'] }) }).state
    expect(look(dusty, content, (w) => ['1,9', '2,9'].map((s) => w.ground.at(s).length))).toEqual([0, 1])
    expect(problemsWith({ id: 'ground.x', name: 'X', touched: { staem: { becomes: 'nothing' } } })).toContain('did you mean "steam"')
    // There is no water in this game, and nobody misses it.
    expect(content.ofKind('ground').map((g) => g.id).sort()).toEqual(['ground.coal-dust', 'ground.scalding-cloud', 'ground.singing-cloud'])
    // The heroes have seen both, and the book knows them. The third one they have not met.
    expect(groundBook(dusty, content).map((it) => it.name)).toEqual(['Coal Dust', 'Scalding Cloud'])
    expect(groundBook(dusty, content)[0]!.changes).toEqual([{ by: 'Fire', words: 'It is gone, all of it that hangs together. 1d6 damage to whoever is on it', to: null }, { by: 'Steam', words: 'It is gone', to: null }])
    // A version of its own, by a word of its own.
    const tuned = change(state, content, (w) => w.ground.vary([`${at.x},${at.y}`], 'tuned'))
    expect(tuned.result).toHaveLength(1)
    expect(look(tuned.state, content, (w) => [w.ground.under(hound)[0]!.ground.name, w.stat(hound, 'ac').total])).toEqual(['Singing Cloud', before + 2])
  })
})

describe('its own team skill', () => {
  it('shows on the ground and in words before anybody has moved, with nothing said to the interface', () => {
    const prepared = prepare(scene, content, { seed: 1 })
    const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
    if (!begun.ok) throw new Error(begun.reason)
    const [ada, hound] = [prepared.ids['one']!, prepared.ids['hound']!]
    let mate = ''
    const { state } = change(begun.state, content, (w) => {
      mate = addMonster(w, 'creature.soot-hound', { name: 'Clank', side: w.creature(ada).side })
      const { positions } = w.state.encounter!
      Object.assign(positions, { [ada]: { x: 1, y: 1, layer: 0 }, [hound]: { x: 5, y: 5, layer: 0 }, [mate]: { x: 6, y: 5, layer: 0 } })
      for (const id of [ada, mate]) w.applyFeature(id, 'feature.tongs', { source: id })
    })
    // Clank closes the tongs as soon as Ada stands across with something to strike with; her rivet gun does not flank.
    const company = new Company(state, content, mate)
    const words = (x: number, y: number) => teamLines(company.at({ x, y, layer: 0 }), (id) => state.creatures[id]!.name).map((l) => l.text)
    expect(words(2, 1)).toEqual(['In step with Ada: +2 Fortitude', 'Ada: In step: +2 Fortitude'])
    expect([company.kindAt({ x: 2, y: 1, layer: 0 }), company.kindAt({ x: 9, y: 9, layer: 0 })]).toEqual(['team', null])
    const both = change(state, content, (w) => { w.state.encounter!.positions[ada] = { x: 8, y: 9, layer: 0 }; const third = addMonster(w, 'creature.soot-hound', { name: 'Clunk', side: w.creature(ada).side }); w.state.encounter!.positions[third] = { x: 4, y: 5, layer: 0 }; w.applyFeature(third, 'feature.tongs', { source: third }) }).state
    expect(teamLines(new Company(both, content, mate).at(), (id) => both.creatures[id]!.name).map((l) => l.text)).toEqual(expect.arrayContaining([expect.stringMatching(/^Flanks .* with Clunk: \+2 to hit, Tongs \+4$/)]))
  })
})

describe('its own way to get ready', () => {
  it('an ability of its own, without a single spell, is planned and done with one press, and takes no time', async () => {
    const { settings } = (await loadProject(join(dir, 'stories/beginning'), gameFolder(dir).settings)).content
    const deps: RunDeps = { scene, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })), content, settings: runSettingsOf(settings) }
    const world = sceneWorld(deps, prepare(scene, content, { seed: 1 })) as StoryWorld
    expect(mayPrepare(world, deps)).toBe(true)
    const board = prepBoard(world, deps)
    expect(board.buffs.map((b) => [b.id, b.aim, b.ways.map((it) => [it.kind, it.of, it.rounds])])).toEqual([['action.oil-the-joints', 'one', [['uses', 3, 600]]]])
    const plan = suggestedPlan(board)
    const ada = board.people[0]!
    expect(plan['action.oil-the-joints']!.on).toEqual([ada])
    const done = prepareParty(world, deps, plan, 'day')
    expect([done.casts.length, done.misses, done.took, done.world.game.clock]).toEqual([1, [], 0, world.game.clock])
    const after = prepBoard(done.world, deps)
    expect([holdsNow(after, 'action.oil-the-joints', ada)?.left, after.now[after.buffs[0]!.ways[0]!.pool]]).toEqual([600, 2])
  })
})

describe('its own help with a roll', () => {
  it('is what its own people can do, and its own favours buy another roll', async () => {
    const { settings } = (await loadProject(join(dir, 'stories/beginning'), gameFolder(dir).settings)).content
    const deps: RunDeps = { scene, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })), content, settings: runSettingsOf(settings) }
    const world = sceneWorld(deps, prepare(scene, content, { seed: 1 })) as StoryWorld
    const [ada] = world.game.party.map((m) => m.creature) as [string]
    const engines: CheckRequest = { check: 'x', skill: 'engines', dc: 15, tags: [], roller: ada, against: null, one: false, twenty: false, attempt: 1, seed: null }
    const host = storyHost(content, {}, houseRulesOf([{ data: { ...settings } }]))
    const { given, offers } = host.helps!(world, engines)
    expect([given, offers.map((o) => [o.name, o.gain, o.left])]).toEqual([[], [['Oil the joints', 2, 3]]])
    const bonus = (more: Partial<CheckRequest>) => { const it = host.outlook(world, { ...engines, ...more }); return it.possible ? it.bonus : null }
    expect(bonus({ with: [offers[0]!.id] })).toBe(bonus({})! + 2)
    expect(host.again!(world, ada)).toEqual({ name: 'Favours', left: 2, most: 2 })
    // A game that says nothing has neither.
    const plain = storyHost(content, {}, houseRulesOf([{ data: { id: 'settings' } }]))
    expect([plain.helps!(world, engines).offers, plain.again!(world, ada)]).toEqual([[], null])
  })
})
describe('its own first aid', () => {
  it('is an action with a skill of its own, named in its settings', async () => {
    const { settings } = (await loadProject(join(dir, 'stories/beginning'), gameFolder(dir).settings)).content
    const { state, ids } = prepare(scene, content, { seed: 1, settings: runSettingsOf(settings) })
    expect([state.aid, aidFault(content, settings['first-aid'])]).toEqual(['action.clamp-the-leak', null])
    expect([aidFault(content, 'action.clamp-the-leek'), aidFault(content, 'action.oil-the-joints')]).toEqual([expect.stringMatching(/there is no action/), expect.stringMatching(/has no "aid"/)])
    const ada = ids['one']!
    expect(look(state, content, (w) => previewAid(w, ada, content.action('action.clamp-the-leak').aid!, ada).roll.goal)).toBe(12)
  })
})
describe('its own ground between the fights', () => {
  it('is no harm as long as its own script does none, and bad for whoever has breathed it twice', () => {
    const cloudy: Scene = SceneSchema.parse({ ...scene, walls: [], props: [], creatures: scene.creatures.filter((c) => c.key === 'one'), ground: [{ ground: 'ground.scalding-cloud', at: [7, 5.5], size: [14, 1], stays: true }] })
    const walkUp = (breaths: number, settings: RunDeps['settings'] = {}) => {
      const deps: RunDeps = { scene: cloudy, ground: groundOf(cloudy, () => ({ blocks: 'none', x: 0, y: 0 })), content, settings }
      const { ids, state } = prepare(cloudy, content, { seed: 1 })
      const ada = ids['one']!
      const world = sceneWorld(deps, { ids, state }) as StoryWorld
      for (const it of Object.values(world.game.instances)) if (it.feature === 'ground.scalding-cloud') it.state = { ...it.state, $each: { [ada]: { breaths } } }
      const order = { do: 'go' as const, who: ada, to: deps.ground.locate(6.5, 1.5, 0)! }
      const done = act(world, order, deps)
      if (!done.ok) throw new Error(done.because)
      return { perils: done.events.flatMap((e) => (e.type === 'stopped' ? e.perils.map((p) => [p.name, p.harms[ada]!.types]) : [])), through: done.world.walks[ada]?.through ?? false }
    }
    expect(walkUp(0)).toEqual({ perils: [], through: false })
    expect(walkUp(2)).toEqual({ perils: [['Scalding Cloud', ['steam']]], through: false })
    // A game where everybody has to look out for themselves.
    expect(walkUp(2, { careful: false }).perils).toEqual([])
  })
})

const paints = openCode(ownCode).grounds
describe('its own people and looks', () => {
  it('"New game" offers its own way to begin, and nothing of the engine', () => {
    const chosen = { ...scene, creatures: scene.creatures.map((c) => (c.key === 'one' ? { ...c, chosen: true } : c)) }
    const ends: (Scene | null)[] = []
    const making = new Making(chosen, { content, changed: () => {}, done: (it) => ends.push(it) })
    expect(making.kinds.map((it) => it.name)).toEqual(['Stoker'])
    // There is only one species and one class, so nobody has to choose those. Whatever the game does not have is not asked for.
    expect(making.wrong).toBe('Still open: Sex, Looks, Name, portrait, Abilities, Skills, Feats.')
    making.fate(() => 0)
    expect([making.left, making.wrong]).toEqual([0, null])
    making.begin()
    expect(ends[0]!.creatures.find((c) => c.key === 'one')!.hero).toMatchObject({ ancestry: 'ancestry.tidefolk', classes: [{ id: 'class.stoker', level: 1 }], looks: { outfit: 'leather', cloth: '#5a3a22' } })
  })
  it('a people can have ears, a tail and eyes that nobody else has, and says which of them the player chooses', () => {
    const chosen = { ...scene, creatures: scene.creatures.map((c) => (c.key === 'one' ? { ...c, chosen: { peoples: ['tidefolk', 'boiler-cats'] } } : c)) }
    const ends: (Scene | null)[] = []
    const making = new Making(chosen, { content, changed: () => {}, done: (it) => ends.push(it) })
    expect([making.growths('ears'), making.choice.looks.ears, making.theirs.looks]).toEqual([[], '', {}])
    const human = making.choice.looks.eyes
    making.people('ancestry.boiler-cats')
    expect([making.growths('ears').map((it) => it.id), making.growths('tail').map((it) => it.id)]).toEqual([['cat-folded', 'cat'], ['cat-bushy', 'cat']])
    // All of them have the same iris. Of the pupils they have two, and one of those an animal's.
    expect([making.gazes('iris').length, making.gazes('pupil').map((it) => it.id), making.choice.looks.pupil]).toEqual([0, ['cat', 'goat'], 'cat'])
    expect(making.choice.looks).toMatchObject({ ears: 'cat-folded', tail: 'cat-bushy', eyes: '#d9a02a' })
    expect(making.eyes[0]).toBe('#d9a02a')
    making.be({ ears: 'cat' })
    // Whatever somebody chose before: their people have such eyes.
    making.look({ iris: 'plain', pupil: 'goat' })
    making.fate(() => 0)
    making.begin()
    expect(ends[0]!.creatures.find((c) => c.key === 'one')!.hero!.looks).toMatchObject({ ears: 'cat', tail: 'cat-bushy', iris: 'sunburst', pupil: 'goat' })
    const { state, ids } = prepare(ends[0]!, content, { seed: 1 })
    expect(look(state, content, (w) => lookOf(w, ids['one']!))).toMatchObject({ ears: 'cat', tail: 'cat-bushy', iris: 'sunburst', pupil: 'goat' })
    making.people('ancestry.tidefolk')
    expect(making.choice.looks).toMatchObject({ ears: '', tail: '', eyes: human })
  })
  it('a people can ask something, have skin and hair of its own, and cracks in it that glow', () => {
    const clay = [
      { data: { id: 'ancestry.kiln-folk', name: 'Kiln Folk', size: 'medium', speed: 30, features: ['feature.glaze'], look: { skins: ['#6e6864', '#3f3b3a'], hairs: ['#77767a'], cracks: ['none', '#ff6a1e'], choices: { cracks: ['deep', 'fine'], eyeGlow: ['glowing', 'none'] } } } },
      { data: { id: 'feature.glaze', name: 'Glaze', kind: 'racial-trait', asks: { salt: { name: 'Salt' }, ash: { name: 'Ash' } } } },
    ]
    const more = rulesContent([...definitionsOf(gameFolder(dir)), ...clay], scripts.pack)
    const chosen = { ...scene, creatures: scene.creatures.map((c) => (c.key === 'one' ? { ...c, chosen: { peoples: ['tidefolk', 'kiln-folk'] } } : c)) }
    const making = new Making(chosen, { content: more, changed: () => {}, done: () => {} })
    const species = () => chaptersOf(making).find((it) => it.id === 'species')
    const before = making.choice.looks
    expect([before.cracks, before.crackColor, making.embers, making.asking]).toEqual(['', '', [], []])
    making.people('ancestry.kiln-folk')
    expect(species()).toMatchObject({ value: 'Kiln Folk', left: 1 })
    expect(making.asking).toEqual([{ feature: 'feature.glaze', what: null }])
    making.say('feature.glaze', 'ash')
    expect([making.asking, making.choice.traits, species()!.left]).toEqual([[{ feature: 'feature.glaze', what: 'ash' }], ['feature.glaze:ash'], 0])
    expect(making.choice.looks).toMatchObject({ skin: '#6e6864', hair: '#77767a', cracks: 'deep', crackColor: 'none', eyeGlow: 'glowing' })
    expect([making.skins, making.hairs[0], making.hairs.length > 1, making.growths('cracks').map((it) => it.id)]).toEqual([['#6e6864', '#3f3b3a'], '#77767a', true, ['deep', 'fine']])
    // Strangers are of that skin, and their eyes glow as is usual there.
    expect(making.stranger(() => 0.99)).toMatchObject({ skin: '#3f3b3a', hair: '#77767a', cracks: 'fine', crackColor: '#ff6a1e', eyeGlow: 'glowing' })
    making.be({ cracks: 'fine', crackColor: '#ff6a1e' })
    const { state, ids } = making.with()
    expect(look(state, more, (w) => lookOf(w, ids['one']!))).toMatchObject({ cracks: 'fine', crackColor: '#ff6a1e', skin: '#6e6864' })
    making.people('ancestry.tidefolk')
    expect(making.choice.looks).toMatchObject({ skin: before.skin, hair: before.hair, cracks: '', crackColor: '' })
    // Whoever leaves it to chance has said everything in the end.
    making.people('ancestry.kiln-folk')
    making.fate(() => 0)
    expect([making.birth.open, making.wrong]).toEqual([[], null])
  })
  it('subspecies stand together below their species, and one that is alone is a species itself', () => {
    const folk = (id: string, name: string, kin?: string) => ({ data: { id: `ancestry.${id}`, name, size: 'medium', speed: 30, ...(kin ? { kin } : {}) } })
    const more = rulesContent([...definitionsOf(gameFolder(dir)), folk('reed', 'Marshfolk of the Reeds', 'Marshfolk'), folk('clay', 'Clay'), folk('bog', 'Bog People', 'Marshfolk')], scripts.pack)
    const told = (...ids: string[]) => speciesOf(ids.map((id) => more.ancestry(`ancestry.${id}`))).map((it) => [it.name, ...it.kinds.map((kind) => kind.name)])
    expect(told('clay', 'reed', 'bog')).toEqual([['Clay'], ['Marshfolk', 'Of the Reeds', 'Bog People']])
    expect(told('reed', 'clay', 'bog')).toEqual([['Marshfolk', 'Of the Reeds', 'Bog People'], ['Clay']])
    expect(told('reed', 'clay')).toEqual([['Marshfolk of the Reeds'], ['Clay']])
  })
  it('a people can have eyes that glow unless somebody puts them out, and nobody takes them along to another people', () => {
    const embers = { data: { id: 'ancestry.embers', name: 'Embers', size: 'medium', speed: 30, look: { looks: { iris: 'infernal' }, choices: { pupil: ['cat'] } } } }
    const more = rulesContent([...definitionsOf(gameFolder(dir)), embers], scripts.pack)
    const chosen = { ...scene, creatures: scene.creatures.map((c) => (c.key === 'one' ? { ...c, chosen: { peoples: ['tidefolk', 'embers'] } } : c)) }
    const ends: (Scene | null)[] = []
    const making = new Making(chosen, { content: more, changed: () => {}, done: (it) => ends.push(it) })
    expect(making.choice.looks.eyeGlow).toBe('none')
    making.people('ancestry.embers')
    expect(making.choice.looks).toMatchObject({ eyeGlow: 'glowing', pupil: 'cat' })
    making.surprise(() => 0.5)
    expect(making.choice.looks.eyeGlow).toBe('glowing')
    making.people('ancestry.tidefolk')
    expect(making.choice.looks).toMatchObject({ eyeGlow: 'none', pupil: 'round' })
    // Somebody who learns anew brings the eyes of their old people along, written down as if somebody had chosen them.
    making.people('ancestry.embers')
    making.look({ iris: 'infernal', pupil: 'cat' })
    making.people('ancestry.tidefolk')
    expect(making.choice.looks).toMatchObject({ iris: 'plain', pupil: 'round' })
    making.look({ eyeGlow: 'glowing', pupil: 'star' })
    making.people('ancestry.embers')
    making.look({ eyeGlow: 'none' })
    making.fate(() => 0)
    making.look({ eyeGlow: 'none' })
    making.begin()
    expect(ends[0]!.creatures.find((c) => c.key === 'one')!.hero!.looks).toMatchObject({ iris: 'infernal', eyeGlow: 'none' })
  })
  it('has a room of its own to sound in, and says itself who makes the music step back', () => {
    const { rooms, ducking } = mixOnTop(mixesOf(placesIn(gameFolder(dir), 'sounds')))
    expect(roomOf(scene.sound?.room, rooms)).toMatchObject({ low: 5, reverb: 0.4, seconds: 2 })
    expect(Object.keys(rooms)).toContain('cave')
    expect(ducking).toMatchObject({ voices: true, by: ['steam-whistle'], up: 2, down: 0.15 })
  })
  it('strangers of such a people have them too, always the same', () => {
    const seen = (name: string, looks: Record<string, string> = {}) => {
      const { state, ids } = prepare({ ...scene, creatures: [{ ...scene.creatures[0]!, hero: { ...scene.creatures[0]!.hero!, name, ancestry: 'ancestry.boiler-cats', looks } }] }, content, { seed: 1 })
      return look(state, content, (w) => lookOf(w, ids['one']!)) as unknown as Record<string, string>
    }
    const names = Array.from({ length: 30 }, (_, i) => `Cat ${i}`)
    expect(new Set(names.map((name) => seen(name)['ears']))).toEqual(new Set(['cat-folded', 'cat']))
    expect(new Set(names.map((name) => seen(name)['pupil']))).toEqual(new Set(['cat', 'goat']))
    expect(seen('Cat 1')).toEqual(seen('Cat 1'))
    // Whoever is described in part has the rest from their people.
    expect(seen('Cat 1', { figure: 'figure.person-man', ears: 'cat' })).toMatchObject({ ears: 'cat', tail: 'cat-bushy', eyes: '#d9a02a', pupil: 'cat' })
  })
  it('the Studio offers its people, creatures and things', () => {
    const things = thingsToPlace({ content, catalog: new Catalog(BASE_ASSETS), story: null, level: 1 })
    expect(things.filter((it) => it.group === 'Heroes').map((it) => it.name)).toEqual(['Ada'])
    const without = rulesContent(definitionsOf(gameFolder(dir)).filter((it) => idOf(it) !== 'hero.ada'), scripts.pack)
    expect(thingsToPlace({ content: without, catalog: new Catalog(BASE_ASSETS), story: null, level: 1 }).filter((it) => it.group === 'Heroes').map((it) => it.name)).toEqual(['Stoker'])
  })
  it('a scene names its people, and says who there is if nobody has the name', () => {
    expect(scene.creatures[0]!.hero).toMatchObject({ name: 'Ada', classes: [{ id: 'class.stoker', level: 1 }] })
    expect(readScene('name: X\nsize: [8, 8]\ncreatures: [{ key: a, hero: fighter 1, at: [1, 1] }]', content)).toMatchObject({ ok: false, problem: expect.stringContaining('There are: ada.') })
  })
  it('a glove is a weapon in an empty hand, with its own sign, picture and glow', () => {
    expect([shapeOf('item.storm-glove', content), artOf('item.storm-glove', content), artOf('item.rivet-gun', content)]).toEqual(['nothing', 'gloves', 'light-crossbow'])
    expect(symbolOfAction(content.action('action.let-the-storm-go'), content).glyph).toBe('bolt')
    expect([symbolOfClass('class.stoker', content), symbolOfEffect('feature.stored-storm', false, content).glyph]).toEqual(['flame', 'bolt'])
    const { state, ids } = prepare(scene, content, { seed: 1 })
    expect(look(state, content, (w) => lookOf(w, ids['one']!))).toMatchObject({ asset: 'figure.person-woman', clothes: 'leather', hair: '#8a3b1c' })
    expect(look(state, content, (w) => lookOf(w, ids['hound']!))).toMatchObject({ asset: 'figure.beast', fur: '#2b2624' })
  })
  it('paints its own ground, and the smear of the engine is for whatever says nothing', () => {
    expect([openCode(ownCode).problems, paints.map((it) => it.name)]).toEqual([[], ['soot']])
    const begun = begin(scene, prepare(scene, content, { seed: 1 }), content, () => ({ blocks: 'none', x: 0, y: 0 }))
    if (!begun.ok) throw new Error(begun.reason)
    const dusty = change(begun.state, content, (w) => { w.ground.lay('ground.scalding-cloud', ['3,9']); w.ground.lay('ground.coal-dust', ['1,9', '2,9']) }).state
    // What hangs in the air is painted last.
    expect(groundsOf(dusty, content)).toEqual({ zones: [], views: [{ look: 'soot', color: '#1a1a1c', squares: ['1,9', '2,9'] }, { look: 'steam', color: '#e8c9a0', squares: ['3,9'] }] })
  })
  it('its own people is one to choose, and trades a gift for a trait of its own', () => {
    const { spec, faults } = makeHero(content, heroKinds(content)[0]!, { name: 'Ada', ancestry: 'ancestry.tidefolk', traits: ['feature.sea-legs'] })
    expect([birthright(content, 'ancestry.tidefolk', spec.traits), faults, spec.favored]).toEqual([{ freeScores: 1, bonusFeats: 0, bonusSkills: 0, features: ['feature.sea-legs'], open: [] }, [], undefined])
  })
  it('a word that nobody can draw is said, with the one that was meant', () => {
    const catalog = new Catalog(BASE_ASSETS)
    expect(lookFaults(content, catalog, [], paints)).toEqual([])
    const wrong = [
      { id: 'item.x', name: 'X', slot: 'weapon', weapon: { training: 'simple', hands: 'one', damage: '1d4', types: ['steam'], crit: [20, 2] }, look: { held: 'swrd', pictur: 'gloves' } },
      { id: 'item.y', name: 'Y', slot: 'none', look: { picture: 'glovs' } },
      { id: 'creature.x', under: 'creature.soot-hound', name: 'X', look: { asset: 'figure.beest' } },
      { id: 'feature.x', name: 'X', kind: 'feat', glyph: 'flme' },
      { id: 'ground.x', name: 'X', look: { like: 'soott', color: 'black' } },
      { id: 'ground.y', name: 'Y', look: { ends: 'burntt' } },
      { id: 'creature.y', under: 'creature.soot-hound', name: 'Y', look: { cries: { burnt: [] } } },
      { id: 'ancestry.x', name: 'X', size: 'medium', speed: 30, look: { body: { hight: 3 } } },
      { id: 'ancestry.y', name: 'Y', size: 'medium', speed: 30, look: { choices: { ears: ['cat-foldd'] }, looks: { pupil: 'cta' } } },
      { id: 'feature.y', name: 'Y', kind: 'choice', look: { choices: { scales: ['thraot'] } }, asks: { coal: { name: 'Coal', look: { looks: { scalColor: '#222222' } } } } },
    ].map((data) => ({ data }))
    const said = lookFaults(rulesContent([...definitionsOf(gameFolder(dir)), ...wrong], scripts.pack), catalog, [], paints)
    for (const [id, meant] of [['item.x: look.held', 'sword'], ['item.x: look.pictur', 'picture'], ['item.y', 'gloves'], ['creature.x', 'figure.beast'], ['feature.x: glyph', 'flame'], ['ground.x: look.like', 'soot'], ['ground.y: look.ends', 'burnt'], ['ancestry.x', 'height'], ['ancestry.y', 'cat-folded'], ['ancestry.y', 'cat'], ['feature.y: look.choices.scales', 'throat'], ['feature.y: asks.coal.look', 'scaleColor']] as const) {
      expect(said.some((it) => it.startsWith(id) && it.includes(`did you mean "${meant}"`)), `${id} in\n${said.join('\n')}`).toBe(true)
    }
    expect(said.join('\n')).toContain('creature.y: look.cries: write one or two lines')
    expect(problemsWith({ id: 'hero-kind.x', name: 'X', text: 'X.', class: 'class.stoker', scores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, freeScore: 'dex', skills: ['engins'] })).toContain('did you mean "engines"')
  })
})
