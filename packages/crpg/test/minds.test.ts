// The minds of a scene: what the scene says about them, what one hears of them, what is left when somebody gets away, and who is cleverer.
import { DIFFICULTIES, makeUpMinds, type Table } from '@fukuro/mind'
import { change, currentActor, execute, itemsIn, look } from '@fukuro/rules'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { afterFight, begin, beginFight, describeSaid, endFight, groundOf, mannerFaults, plainTable, playOut, prepare, readMinds, runaways, SceneSchema, sceneWorld, tableOf, type RunDeps, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const nothing = () => ({ blocks: 'none' as const, x: 0, y: 0 })
const mira = (at: [number, number]) => ({ key: 'mira', hero: hero('fighter', 3), at })

describe('what a scene says about minds', () => {
  const scene = SceneSchema.parse({
    name: 'test', size: [20, 20],
    creatures: [mira([2, 2]), { key: 'old', monster: 'creature.orc', name: 'Old Scar', at: [8, 2], values: { courage: 0.9 } }, { key: 'young', monster: 'creature.orc', at: [9, 2] }, { key: 'mad', monster: 'creature.orc', at: [9, 4], kind: 'kind.goblin', pinned: ['temperature'] }],
    groups: [{ key: 'gang', as: 'foe', members: ['old', 'young'], leader: 'old', traits: ['trait.coward'] }],
  })
  const { state, ids } = prepare(scene, content)
  const read = (key: string, difficulty?: (typeof DIFFICULTIES)['hard']) => look(state, content, (w) => tableOf(scene, ids, content, difficulty).explain(w, ids[key]!))
  it('counts from the stat block over the group to the creature itself, and says where a value comes from', () => {
    expect(read('young')['courage']).toMatchObject({ value: 0.15 })
    expect(read('old')['courage']).toMatchObject({ value: 0.9, from: [{ from: 'engine' }, { from: 'kind.humanoid' }, { from: 'creature.orc' }, { from: 'trait.coward', value: 0.15 }, { from: 'Old Scar', value: 0.9 }] })
    expect(read('mira')['begs']!.value).toBe(false)
  })
  it('a scene can put somebody under another kind, and pin what it wants to keep', () => {
    expect(read('mad', DIFFICULTIES.hard as never)['temperature']).toMatchObject({ value: 0.45, pinned: 'mad' })
    expect(read('mad', DIFFICULTIES.hard as never)['focus']!.value).toBeGreaterThan(read('mad')['focus']!.value as number)
  })
  it('the difficulty is about the enemies, not about friends', () => {
    expect(read('mira', DIFFICULTIES.easy as never)['focus']!.value).toBe(read('mira')['focus']!.value)
  })
  it('says what cannot be right', () => {
    const wrong = SceneSchema.parse({ name: 'x', size: [9, 9], creatures: [{ ...mira([1, 1]), kind: 'kind.elf-queen', values: { corage: 1 } }, { key: 'o', monster: 'creature.orc', at: [3, 3], values: { courage: 4 }, traits: ['trait.no'], pinned: ['what'] }] })
    expect(mannerFaults(scene, content)).toEqual([])
    expect(mannerFaults(wrong, content).map((f) => f.slice(0, 60))).toEqual([
      expect.stringContaining('Creature "mira": there is no "kind.elf-queen"'), expect.stringContaining('there is no dial "corage"'),
      expect.stringContaining('there is no "trait.no"'), expect.stringContaining('"courage" goes from 0 to 1'), expect.stringContaining('no dial "what" to pin'),
    ])
  })
  it('warns of somebody a quest wants dead who could run away', () => {
    const thief = (more: object) => SceneSchema.parse({ name: 'x', size: [9, 9], creatures: [mira([1, 1]), { key: 'thief', monster: 'creature.goblin', at: [5, 5], character: 'character.thief', side: 'monsters', ...more }] })
    const quest = (is: unknown) => [{ id: 'quest.q', stages: [{ done: { all: [{ fate: 'character.thief', is }] } }] }]
    expect(runaways(thief({}), content, quest('dead'))).toEqual([expect.stringContaining('"thief" can run away, but quest.q wants character.thief dead')])
    expect(runaways(thief({}), content, quest(['dead', 'departed']))).toEqual([])
    expect(runaways(thief({ values: { flees: false, begs: false } }), content, quest('dead'))).toEqual([])
  })
  it('minds are saved as they are; what nobody can read is left out', () => {
    const begun = begin(scene, prepare(scene, content), content, nothing)
    if (!begun.ok) throw new Error(begun.reason)
    const { minds, said } = makeUpMinds(begun.state, tableOf(scene, ids, content), (id) => id !== ids['mira'], 3)
    expect(readMinds(JSON.parse(JSON.stringify(minds)))).toEqual(minds)
    expect(readMinds({ by: 3 })).toBe(null)
    expect(readMinds(undefined)).toBe(null)
    expect(said).toEqual([])
  })
  it('one hears what they shout, if one is near', () => {
    const begun = begin(scene, prepare(scene, content), content, nothing)
    if (!begun.ok) throw new Error(begun.reason)
    const said = [{ who: ids['old']!, what: 'target' as const, target: ids['mira']! }, { who: ids['young']!, what: 'lesson' as const, about: 'fire', target: ids['mira']! }, { who: ids['young']!, what: 'changes-mind' as const }]
    expect(describeSaid(said, begun.state, content).map((l) => l.text)).toEqual(['Old Scar shouts: “Get Brana!”', 'Orc 1 shouts: “Fire can\'t hurt Brana!”'])
    const far = structuredClone(begun.state)
    far.encounter!.positions[ids['old']!] = { x: 19, y: 19, layer: 0 }
    expect(describeSaid(said.slice(0, 1), far, content)).toEqual([])
  })
})

describe('whoever gets away', () => {
  const fight = () => {
    const scene = SceneSchema.parse({ name: 'test', size: [40, 12], creatures: [mira([4, 5]), { key: 'thief', monster: 'creature.goblin', at: [6, 5], character: 'character.thief', side: 'monsters', loot: [{ item: 'item.dagger', name: 'The Letter Knife' }] }, { key: 'other', monster: 'creature.goblin', at: [8, 5] }] })
    const deps: RunDeps = { scene, ground: groundOf(scene, nothing), content, matters: (item) => item === 'item.dagger' }
    const { state, ids } = prepare(scene, content, { seed: 3 })
    const world: StoryWorld = { ...sceneWorld(deps, { state, ids }), creatures: { 'character.thief': ids['thief']! } }
    const begun = beginFight(world, [ids['thief']!, ids['other']!], deps)
    if (!begun.ok) throw new Error(begun.reason)
    return { deps, ids, world: begun.world, state: begun.state }
  }
  it('is gone for good, the story hears of it, and what it needs lies on the ground', () => {
    const { deps, ids, world, state: start } = fight()
    let state = change(start, content, (w) => { w.state.encounter!.positions[ids['thief']!] = { x: 30, y: 5, layer: 0 }; w.touch() }).state
    const run = (command: Parameters<typeof execute>[1]) => { const r = execute(state, command, content); if (r.status !== 'done') throw new Error(JSON.stringify(r)); state = r.state }
    while (currentActor(state.encounter!) !== ids['thief']) run({ type: 'end-turn', actor: currentActor(state.encounter!)! })
    run({ type: 'escape', actor: ids['thief']! })
    state = change(state, content, (w) => { w.damage({ target: ids['other']!, source: ids['mira']!, parts: [{ amount: 99, type: 'slashing', label: 'x' }] }) }).state
    while (state.encounter!.winner === null) run({ type: 'end-turn', actor: currentActor(state.encounter!)! })
    // Driven off is beaten.
    expect(state.encounter!.winner).toBe('heroes')
    const ended = endFight(world, state, deps)
    expect(ended.places[ids['thief']!]).toBeUndefined()
    expect(ended.errands[ids['thief']!]).toBeUndefined()
    const knife = Object.values(ended.game.items).find((i) => i.name === 'The Letter Knife')!
    expect(knife.where.at).toBe('in')
    expect(Object.keys(ended.piles).some((id) => itemsIn(ended.game, id).some((i) => i.id === knife.id))).toBe(true)
    expect(afterFight(world, ended.game, content).events).toMatchObject([{ type: 'fate', character: 'character.thief', is: 'departed' }, { outcome: 'won' }])
  })
})

describe('the proof', () => {
  /** The same team on both sides, each side once with the better head. */
  const wins = (team: string[], better: (heroes: boolean) => { table: Table; simple?: (id: string, side: string) => boolean }, runs: number): number => {
    const entry = (n: string, i: number, red: boolean) => ({ key: `${red ? 'r' : 'b'}${i}`, name: `${red ? 'Red' : 'Blue'} ${i}`, hero: hero(n.split(':')[0]!, Number(n.split(':')[1])), at: [red ? 16 : 7, 7 + i * 2], side: red ? 'monsters' : 'heroes', controller: 'ai' })
    const scene = SceneSchema.parse({ name: 'proof', size: [24, 20], creatures: [...team.map((n, i) => entry(n, i, false)), ...team.map((n, i) => entry(n, i, true))] })
    let won = 0
    for (let i = 0; i < runs; i++) for (const side of ['heroes', 'monsters']) {
      const begun = begin(scene, prepare(scene, content, { seed: 100 + i }), content, nothing)
      if (!begun.ok) throw new Error(begun.reason)
      const { table, simple } = better(side === 'heroes')
      if (playOut(begun.state, content, { table, ...(simple ? { simple: (id) => simple(id, begun.state.creatures[id]?.side ?? '') } : {}) }).winner === side) won++
    }
    return won
  }
  const clever = { from: 'proof', manners: { kind: 'kind.hero', traits: ['trait.cunning'], values: { flees: false, begs: false } } }
  it('the new mind beats the old one with the same numbers', () => {
    const table = plainTable(content, { extras: () => [clever] })
    // 16 of 20 or more come from pure luck once in 170 tries.
    expect(wins(['rogue:3', 'rogue:3', 'rogue:3'], (heroes) => ({ table, simple: (_id, side) => (side === 'heroes') !== heroes }), 10)).toBeGreaterThanOrEqual(16)
  }, 60_000)
  it('who thinks better wins more often with the same numbers', () => {
    const [high, low] = [plainTable(content, { extras: () => [clever] }), plainTable(content, { extras: () => [{ from: 'proof', manners: { traits: ['trait.mindless'], pinned: [] } }] })]
    expect(wins(['rogue:3', 'rogue:3', 'rogue:3'], (heroes) => ({ table: { content, dials: (w, id) => ((w.creature(id).side === 'heroes') === heroes ? high : low).dials(w, id) } }), 10)).toBeGreaterThanOrEqual(15)
  }, 60_000)
})
