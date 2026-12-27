// A story in a scene.
import { describe, expect, it } from 'vitest'
import { currentActor, look } from '@fukuro/rules'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { attackers, beginFight, endFight, groundOf, partsOfCheck, playOut, prepare, SceneSchema, sceneWorld, storyHost, visible } from '../src/index.ts'

const content = loadRules()
const scene = SceneSchema.parse({
  name: 'inn', story: 'inn', size: [12, 10], creatures: [
    { key: 'brana', hero: hero('fighter', 3), at: [2, 5] }, { key: 'pell', hero: hero('rogue', 3), at: [2, 6] },
    { key: 'host', hero: hero('cleric', 1), character: 'character.host', at: [6, 2] },
    { key: 'thug', monster: 'creature.goblin', character: 'character.thug', at: [9, 5] }, { key: 'friend', monster: 'creature.goblin', belongsTo: 'thug', at: [9, 6] },
    { key: 'late', monster: 'creature.goblin', character: 'character.late', away: true, at: [9, 7] },
  ],
})
const deps = { scene, content, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })) }
const set = () => {
  const prepared = prepare(scene, content, { seed: 4 })
  return { ...prepared, world: sceneWorld(deps, prepared) }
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
    const { world, ids } = set()
    const begun = beginFight(world, ['character.thug'], deps)
    if (!begun.ok) throw new Error(begun.reason)
    const { positions, map: battle } = begun.state.encounter!
    expect(Object.keys(positions).sort()).toEqual([ids['brana'], ids['pell'], ids['thug'], ids['friend']].sort())
    expect(positions[ids['thug']!]).toMatchObject({ x: 9, y: 5 })
    expect(battle.obstacles).toContain('6,2')
    expect(currentActor(begun.state.encounter!)).not.toBeNull()
    expect(world.game.encounter).toBeNull()
  })
  it('after a fight everybody is where it left them, and heroes who only fell get up', () => {
    const { world, ids } = set()
    const begun = beginFight(world, ['character.thug'], deps)
    if (!begun.ok) throw new Error(begun.reason)
    const fought = structuredClone(playOut(begun.state, content).state)
    expect(fought.encounter!.winner).toBe('heroes')
    const pell = ids['pell']!
    fought.creatures[pell]!.damage = look(fought, content, (w) => w.stat(pell, 'hp').total) + 3
    const after = endFight(world, fought, deps)
    expect(look(after.game, content, (w) => [w.hp(pell), w.isUp(pell)])).toEqual([1, true])
    expect(after.places[ids['brana']!]).toMatchObject({ x: fought.encounter!.positions[ids['brana']!]!.x + 0.5, y: fought.encounter!.positions[ids['brana']!]!.y + 0.5 })
    expect(after.places[ids['host']!]).toMatchObject({ x: 6.5, y: 2.5 })
    expect(Object.values(after.game.items).filter((i) => i.where.at === 'ground')).toEqual([])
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
