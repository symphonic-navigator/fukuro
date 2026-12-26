// Walking without a fight, and a story in a scene.
import { describe, expect, it } from 'vitest'
import { currentActor, look, type BattleMap } from '@fukuro/rules'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { attackers, beginFight, closedSquares, endFight, freeNear, partsOfCheck, playOut, prepare, reachable, SceneSchema, scenePlaces, sceneWorld, squaresApart, storyHost, visible, walkTogether, wayTo } from '../src/index.ts'

const map = (rows: string[]): BattleMap => {
  const find = (sign: string) => rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === sign ? [`${x},${y}`] : [])))
  return { width: rows[0]!.length, height: rows.length, walls: find('#'), obstacles: find('t'), difficult: find('~') } as BattleMap
}

describe('walking without a fight', () => {
  it('goes around a wall and squeezes through no corner', () => {
    const house = map(['.....', '.##..', '..#..', '.....'])
    const way = wayTo(reachable(house, { x: 1, y: 2 }, closedSquares(house)), { x: 3, y: 1 })
    expect(way.at(-1)).toEqual({ x: 3, y: 1 })
    expect(way).not.toContainEqual({ x: 2, y: 2 })
    // From 1,2 down to 1,3, along to 3,3, up to 3,1: nothing shorter goes around both corners.
    expect(way).toHaveLength(5)
  })
  it('prefers a longer way over rough ground', () => {
    const bog = map(['.....', '.~~~.', '.....'])
    expect(wayTo(reachable(bog, { x: 0, y: 1 }, new Set()), { x: 4, y: 1 }).some((s) => s.y === 1 && s.x > 0 && s.x < 4)).toBe(false)
  })
  it('the first one stops where talking is possible, the others stand around, nobody twice in one place', () => {
    const room = map(['........', '........', '........', '........'])
    const walks = walkTogether(room, [{ id: 'a', at: { x: 0, y: 0 } }, { id: 'b', at: { x: 0, y: 1 } }, { id: 'c', at: { x: 0, y: 2 } }], { x: 6, y: 1 }, { others: [{ x: 6, y: 1 }], within: 1 })!
    expect(squaresApart(walks[0]!.to, { x: 6, y: 1 })).toBe(1)
    expect(new Set(walks.map((w) => `${w.to.x},${w.to.y}`)).size).toBe(3)
    expect(walks.every((w) => squaresApart(w.to, walks[0]!.to) <= 2)).toBe(true)
  })
  it('talks across a counter, but not through a wall into another room', () => {
    const bar = map(['.....', 'ttttt', '.....', '.....', '.....'])
    // The long counter below: the goal stands behind it, and one can walk around it. Nobody does.
    const counter = { width: 9, height: 7, walls: [], obstacles: ['1,2', '2,2', '3,2', '4,2'], difficult: [] }
    const across = walkTogether(counter, [{ id: 'a', at: { x: 3, y: 6 } }], { x: 3, y: 1 }, { others: [{ x: 3, y: 1 }], within: 1 })![0]!
    expect(across.to).toEqual({ x: 3, y: 3 })
    expect(walkTogether({ ...counter, walls: counter.obstacles, obstacles: [] }, [{ id: 'a', at: { x: 3, y: 6 } }], { x: 3, y: 1 }, { others: [{ x: 3, y: 1 }], within: 1 })![0]!.to.y).toBeLessThan(3)
    expect(walkTogether(bar, [{ id: 'a', at: { x: 0, y: 4 } }], { x: 2, y: 0 }, { others: [{ x: 2, y: 0 }], within: 1 })![0]!.to.y).toBe(2)
    const house = map(['..#.....', '..#.....', '..#.....'])
    expect(walkTogether(house, [{ id: 'a', at: { x: 0, y: 0 } }], { x: 7, y: 0 }, { within: 1 })).toBeNull()
  })
  it('finds the closest free square', () => {
    expect(freeNear(map(['t..', '...']), { x: 0, y: 0 }, [{ x: 1, y: 0 }])).toEqual({ x: 0, y: 1 })
  })
})

const content = loadRules()
const scene = SceneSchema.parse({
  name: 'inn', story: 'inn', size: [12, 10], creatures: [
    { key: 'brana', hero: hero('fighter', 3), at: [2, 5] }, { key: 'pell', hero: hero('rogue', 3), at: [2, 6] },
    { key: 'host', hero: hero('cleric', 1), character: 'character.host', at: [6, 2] },
    { key: 'thug', monster: 'creature.goblin', character: 'character.thug', at: [9, 5] }, { key: 'friend', monster: 'creature.goblin', belongsTo: 'thug', at: [9, 6] },
    { key: 'late', monster: 'creature.goblin', character: 'character.late', away: true, at: [9, 7] },
  ],
})
const field: BattleMap = map(Array.from({ length: 10 }, () => '............'))
const set = () => {
  const prepared = prepare(scene, content, { seed: 4 })
  return { ...prepared, world: sceneWorld(scene, prepared), places: scenePlaces(scene, prepared.ids, field) }
}

describe('a story in a scene', () => {
  it('whoever has a part in it takes no side, and who comes later is not there', () => {
    const { world, ids } = set()
    expect(world.here).toEqual(['character.host', 'character.thug'])
    expect(world.game.party.map((m) => m.creature)).toEqual([ids['brana'], ids['pell']])
    expect(world.game.creatures[ids['host']!]!.side).toBe('bystanders')
    expect(visible(world)).toEqual([ids['brana'], ids['pell'], ids['host'], ids['thug'], ids['friend']])
  })
  it('a fight begins where everybody stands; friends of the enemy join, and the others stand in the way', () => {
    const { world, places, ids } = set()
    const begun = beginFight(world, ['character.thug'], places, field, content)
    if (!begun.ok) throw new Error(begun.reason)
    const { positions, map: battle } = begun.state.encounter!
    expect(Object.keys(positions).sort()).toEqual([ids['brana'], ids['pell'], ids['thug'], ids['friend']].sort())
    expect(positions[ids['thug']!]).toMatchObject({ x: 9, y: 5 })
    expect(battle.obstacles).toContain('6,2')
    expect(currentActor(begun.state.encounter!)).not.toBeNull()
    expect(world.game.encounter).toBeNull()
  })
  it('after a fight everybody is where it left them, and heroes who only fell get up', () => {
    const { world, places, ids } = set()
    const begun = beginFight(world, ['character.thug'], places, field, content)
    if (!begun.ok) throw new Error(begun.reason)
    const fought = structuredClone(playOut(begun.state, content).state)
    expect(fought.encounter!.winner).toBe('heroes')
    const pell = ids['pell']!
    fought.creatures[pell]!.damage = look(fought, content, (w) => w.stat(pell, 'hp').total) + 3
    const after = endFight(fought, places, content)
    expect(look(after.state, content, (w) => [w.hp(pell), w.isUp(pell)])).toEqual([1, true])
    expect(after.places[ids['brana']!]).toEqual({ x: fought.encounter!.positions[ids['brana']!]!.x, y: fought.encounter!.positions[ids['brana']!]!.y })
    expect(after.places[ids['host']!]).toEqual({ x: 6, y: 2 })
    expect(Object.values(after.state.items).filter((i) => i.where.at === 'ground')).toEqual([])
  })
  it('only those attack who are hostile, awake and here', () => {
    const { world } = set()
    expect(attackers(world, ['character.host', 'character.late', 'character.thug'], { 'character.host': {} })).toEqual(['character.thug'])
  })
  it('whoever cannot die lies there unconscious, even if the rules killed them', () => {
    const { world, ids } = set()
    const dead = { ...world, game: structuredClone(world.game) }
    Object.assign(dead.game.creatures[ids['host']!]!, { dead: true, damage: 60 })
    const { game } = storyHost(content).setFate(dead, 'character.host', 'unconscious')
    expect(look(game, content, (w) => [w.creature(ids['host']!).dead, w.isUp(ids['host']!), w.hp(ids['host']!)])).toEqual([false, false, -1])
  })
  it('shows what a check is made of', () => {
    // Pell, rogue 3: 3 ranks in Bluff, +3 as a class skill, Charisma +1.
    const { world, ids } = set()
    const sum = partsOfCheck(world, content, { skill: 'bluff', dc: 14, tags: [], roller: ids['pell']!, against: 'character.host' })
    expect(sum.total).toBe(7)
    expect(sum.parts.filter((p) => p.counts).map((p) => p.value).sort()).toEqual([1, 3, 3])
  })
})
