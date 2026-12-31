// Picking a lock. The rulebook lets everybody try as often as they like; a game can give everybody one try.
import { change, scriptedDice } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { act, bestPicker, groundOf, isUnder, prepare, SceneSchema, sceneWorld, triedLock, underSettings, usesOf, type RunSettings, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const ONCE = { tries: 'once-a-level' } as const
/** Pell and Rook are rogues, Mira has never held a lockpick. */
const play = (settings: Partial<RunSettings> = {}) => {
  const box = (key: string, y: number) => ({ kind: 'chest', key, name: 'Old box', at: [3, y], state: 'locked', dc: 25 })
  const scene = SceneSchema.parse({ name: 'locks', size: [14, 8], creatures: [{ key: 'mira', hero: hero('fighter', 1), at: [3, 6] }, { key: 'pell', hero: hero('rogue', 1), at: [2, 4] }, { key: 'rook', hero: hero('rogue', 1), at: [3, 4] }], objects: [box('box', 3.3), box('other', 5.7)] })
  const deps = { scene, content, ground: groundOf(scene, () => ({ blocks: 'none', x: 0.5, y: 0.5 })), settings }
  const { ids, state } = prepare(scene, content, { seed: 4, settings })
  const t = {
    deps, world: sceneWorld(deps, { ids, state }) as StoryWorld, mira: ids['mira']!, pell: ids['pell']!, rook: ids['rook']!,
    edit(run: Parameters<typeof change>[2]) { t.world = { ...t.world, game: change(t.world.game, content, run).state } },
    pick(who: string, natural: number, object = 'box'): string | null {
      const done = act({ ...t.world, game: { ...t.world.game, dice: scriptedDice([natural], 3) } }, { do: 'use', who, object, how: 'pick' }, deps)
      if (!done.ok) return done.because
      t.world = done.world
      return null
    },
  }
  return t
}

describe('by the rulebook', () => {
  it('a lock can be tried again and again, and nothing is kept of it', () => {
    const t = play()
    expect([t.pick(t.pell, 1), t.pick(t.pell, 1), t.world.objects['box']]).toEqual([null, null, 'locked'])
    expect([triedLock(t.world, t.deps, 'box'), t.world.game.tried]).toEqual([[], undefined])
  })
})

describe('with one try for everybody', () => {
  it('nobody tries the same lock twice, but everybody has a try, at every lock', () => {
    const t = play(ONCE)
    expect(t.pick(t.pell, 1)).toBeNull()
    expect(t.pick(t.pell, 20)).toBe('has tried it already. Another try comes with the next level')
    expect(triedLock(t.world, t.deps, 'box')).toEqual([t.pell])
    expect(t.pick(t.pell, 1, 'other')).toBeNull()
    expect(t.pick(t.rook, 20)).toBeNull()
    expect(t.world.objects['box']).toBe('closed')
  })
  it('whoever cannot do it has not used up their try', () => {
    const t = play(ONCE)
    expect(t.pick(t.mira, 20, 'other')).toBe('it takes training to pick a lock')
    expect(triedLock(t.world, t.deps, 'other')).toEqual([])
  })
  it('the best one of those who still may is sent, with their chance, until there is nobody left', () => {
    const t = play(ONCE)
    t.edit((w) => { w.creature(t.rook).skills['disable-device'] = 1; w.creature(t.pell).skills['disable-device'] = 5; w.touch() })
    const first = bestPicker(t.world, t.deps, 'box')!
    // 25 is needed: every face from 25 less the bonus up to 20 does it.
    expect([first.who, first.dc, first.chance]).toEqual([t.pell, 25, Math.min(100, Math.max(0, (21 - (25 - first.bonus)) * 5))])
    expect(t.pick(t.pell, 1)).toBeNull()
    expect(bestPicker(t.world, t.deps, 'box')!.who).toBe(t.rook)
    expect(t.pick(t.rook, 1)).toBeNull()
    expect(bestPicker(t.world, t.deps, 'box')).toBeNull()
    expect(triedLock(t.world, t.deps, 'box').sort()).toEqual([t.pell, t.rook].sort())
    // The chest itself can still be smashed.
    expect(usesOf(t.world, t.deps.scene, 'box')).toContain('smash')
  })
  it('a new level brings a new try, unless the game says once and for all', () => {
    for (const [tries, again] of [['once-a-level', true], ['once', false]] as const) {
      const t = play({ tries })
      t.pick(t.pell, 1)
      t.edit((w) => { w.creature(t.pell).progressions[0]!.level++; w.touch() })
      expect(t.pick(t.pell, 1) === null).toBe(again)
      if (!again) expect(t.pick(t.pell, 1)).toBe('has tried it already')
    }
  })
  it('holds for a running game too, and is over with the setting', () => {
    const t = play()
    const under = underSettings(t.world.game, ONCE, content)
    expect([isUnder(t.world.game, ONCE), isUnder(under, ONCE), isUnder(under, {}), underSettings(under, {}, content).tries]).toEqual([false, true, false, undefined])
  })
})
