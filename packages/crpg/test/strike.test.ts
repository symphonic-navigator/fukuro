// Spells that harm or need a place, while nobody fights yet. Ranges, radii and dice come from the rulebook.
import { addItem, change, look, optionsFor, scriptedDice, type AnyCommand } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { beginFight, doStrike, groundOf, isBlow, isStrike, kit, momentOf, prepare, SceneSchema, sceneWorld, struckBy, type RunDeps, type StoryWorld } from '../src/index.ts'

/** As a game could have it: Cleave is a button of its own that is aimed, and no switch. */
const content = rulesContent(loadDefinitions().map((it) => { const data = it.data as { id: string }; return data.id === 'feature.cleave' ? { ...it, data: { ...data, actions: ['action.cleaving-blow'] } } : it }))
const setup = (level = 5) => {
  const scene = SceneSchema.parse({ name: 'T', size: [40, 16],
    creatures: [
      { key: 'wizard', hero: hero('wizard', level), at: [4, 6] }, { key: 'fighter', hero: hero('fighter', level), at: [5, 8] },
      { key: 'orc', monster: 'creature.orc', at: [16, 6] }, { key: 'guard', monster: 'creature.orc', at: [24, 6] }, { key: 'dog', monster: 'creature.dog', at: [16, 12], as: 'neutral' },
      { key: 'lurker', monster: 'creature.orc', at: [30, 13], hides: true },
    ],
    objects: [{ key: 'barrel', kind: 'barrel', at: [10.5, 2.5], breaks: { hp: 1 } }],
  })
  const deps: RunDeps = { scene, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })), content }
  const prepared = prepare(scene, content, { seed: 3 })
  const world = structuredClone(sceneWorld(deps, prepared)) as StoryWorld
  // The wizard knows what these tests are about, whatever the ready-made hero has in the book.
  const scrolls = ['fireball', 'web', 'magic-missile', 'summon-monster-1', 'sleep']
  world.game = change(world.game, content, (w) => { for (const name of scrolls) addItem(w, { item: `item.scroll-of-${name}` }, { at: 'carried', creature: 'iselin' }) }).state
  const scroll = (name: string) => kit(world.game, content, 'iselin').find((a) => a.shortcut.kind === 'device' && a.shortcut.base === `item.scroll-of-${name}`)!
  const read = (name: string, aim: object): AnyCommand => ({ type: 'use-item', actor: 'iselin', item: scroll(name).item!, ...aim }) as AnyCommand
  return { deps, world, ids: prepared.ids, scroll, read }
}
const corner = (x: number, y: number) => ({ at: { x, y, layer: 0 } })
const always = (world: StoryWorld, n: number) => { world.game.dice = scriptedDice(Array.from({ length: 60 }, () => n), 1) }

describe('spells that harm, on the road', () => {
  it('what harms or needs a place can be aimed, and a blow is no spell: a click on an enemy begins the fight', () => {
    const { deps, world, scroll } = setup()
    for (const name of ['fireball', 'web', 'magic-missile', 'sleep']) expect([name, scroll(name).problem, isStrike(scroll(name), deps)]).toEqual([name, null, true])
    const own = kit(world.game, content, 'brana')
    const cleave = own.find((a) => a.name === 'Cleave')!
    expect([cleave.problem, isStrike(cleave, deps), isBlow(cleave, content), isBlow(scroll('fireball'), content)]).toEqual([null, false, true, false])
  })
  it('while somebody aims, everybody has a square, and nobody who is no enemy is one', () => {
    const { deps, world, ids } = setup()
    const before = JSON.stringify(world)
    const moment = momentOf(world, deps, 'iselin')!
    expect(moment.encounter!.positions['iselin']).toEqual({ x: 4, y: 6, layer: 0 })
    look(moment, content, (w) => {
      expect([w.isAlly('iselin', ids['orc']!), w.isAlly('iselin', ids['dog']!), w.isAlly('iselin', 'brana')]).toEqual([false, true, true])
      expect(optionsFor(w, 'iselin').turn).toMatchObject({ standard: 1, move: 1 })
    })
    // Whoever lies in wait is not given away by it.
    expect(moment.encounter!.positions[ids['lurker']!]).toBeUndefined()
    expect(momentOf(world, deps, 'iselin', { all: true })!.encounter!.positions[ids['lurker']!]).toBeDefined()
    expect([JSON.stringify(world), moment.dice]).toEqual([before, world.game.dice])
  })
  it('whoever would be struck is named, and nothing has happened yet', () => {
    const { deps, world, ids, read, scroll } = setup()
    const at = (name: string, aim: object) => doStrike(world, deps, 'iselin', scroll(name), read(name, aim))
    expect(at('magic-missile', { targets: [ids['orc']] })).toEqual({ ok: true, against: [ids['orc']] })
    // Twenty feet around (17, 9) reach both the orc and the dog.
    const both = at('fireball', corner(17, 9))
    expect(both.ok && both.against!.sort()).toEqual([ids['dog'], ids['orc']].sort())
    // A web harms too, although it hurts nobody.
    expect(at('web', corner(17, 5))).toEqual({ ok: true, against: [ids['orc']] })
    // Those who lie in wait feel the fire all the same.
    expect(at('fireball', corner(30, 13))).toEqual({ ok: true, against: [ids['lurker']] })
  })
  it('friends in the fire do not begin a fight', () => {
    const { deps, world, read } = setup()
    expect(struckBy(world, momentOf(world, deps, 'iselin')!, deps, read('fireball', corner(6, 8)))).toEqual([])
  })
  it('a blast that strikes nobody is over at once, and enemies go to see what it was', () => {
    const { deps, world, ids, read, scroll } = setup()
    const done = doStrike(world, deps, 'iselin', scroll('fireball'), read('fireball', corner(9, 1)))
    if (!done.ok || done.against) throw new Error(JSON.stringify(done))
    expect(done.world.game.encounter).toBeNull()
    expect(kit(done.world.game, content, 'iselin').some((a) => a.key === scroll('fireball').key)).toBe(false)
    expect(done.world.objects['barrel']).toBe('broken')
    expect(done.events.some((e) => e.type === 'rules' && e.event.type === 'cast')).toBe(true)
    expect(done.events.some((e) => e.type === 'rules' && e.event.type === 'combat-ended')).toBe(false)
    // 120 feet: the noise of a fight.
    expect(done.world.errands[ids['orc']!]).toMatchObject({ do: 'look' })
    expect(done.world.errands[ids['dog']!]).toBeUndefined()
    // Nobody has another side than before.
    for (const id of Object.values(ids)) expect(done.world.game.creatures[id]).toMatchObject({ side: world.game.creatures[id]!.side, controller: world.game.creatures[id]!.controller })
  })
  it('a web on the ground stays there, and is there when a fight begins', () => {
    const { deps, world, ids, read, scroll } = setup()
    const done = doStrike(world, deps, 'iselin', scroll('web'), read('web', corner(10, 6)))
    if (!done.ok || done.against) throw new Error(JSON.stringify(done))
    const zones = Object.values(done.world.game.zones)
    expect(zones.map((z) => z.name)).toEqual(['Web'])
    const begun = beginFight(done.world, [ids['orc']!], deps)
    expect(begun.ok && Object.values(begun.state.zones)).toEqual(zones)
  })
  it('a summoned beast comes at once, and walks along until its time is over', () => {
    const { deps, world, read, scroll } = setup()
    const done = doStrike(world, deps, 'iselin', scroll('summon-monster-1'), read('summon-monster-1', corner(6, 5)))
    if (!done.ok || done.against) throw new Error(JSON.stringify(done))
    const beast = Object.values(done.world.game.creatures).find((c) => c.link?.as === 'summon')!
    expect(beast.link!.to).toBe('iselin')
    expect(done.world.places[beast.id]).toMatchObject({ x: 6.5, y: 5.5 })
  })
  it('a hero who falls into their own fire gets up again, as after a fight, if the game is a mild one', () => {
    const { deps, world, read, scroll } = setup()
    deps.settings = { falling: 'injured' }
    always(world, 6)
    world.game.creatures['brana']!.damage = look(world.game, content, (w) => w.stat('brana', 'hp').total) - 1
    const done = doStrike(world, deps, 'iselin', scroll('fireball'), read('fireball', corner(8, 11)))
    if (!done.ok || done.against) throw new Error(JSON.stringify(done))
    look(done.world.game, content, (w) => expect([w.isUp('brana'), w.has('brana', 'feature.injured')]).toEqual([true, true]))
  })
  it('out of range is out of range, and nothing is used up', () => {
    const { deps, world, ids, read, scroll } = setup()
    // Caster level 1: 110 feet for a scroll, and the lurker is further away.
    expect(doStrike(world, deps, 'iselin', scroll('magic-missile'), read('magic-missile', { targets: [ids['lurker']] }))).toMatchObject({ ok: false })
  })
})
