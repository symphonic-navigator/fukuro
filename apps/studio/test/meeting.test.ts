// Enemies come in sight, time stands still, and a fight begins that says why.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { groundOf, openStory, prepare, SceneSchema } from '@fukuro/crpg'
import { Catalog, type Cue } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { withGameSettings } from '@fukuro/story'
import { expect, it, vi } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { Overture } from '../src/game/overture.ts'
import { Session } from '../src/game/session.ts'
import { taleKey } from '../src/story/keys.ts'
import type { Why } from '../src/story/meeting.ts'
import { Tale, type TaleOptions } from '../src/story/tale.ts'

const content = rulesContent(loadDefinitions())
const { footprint, land } = new Catalog(BASE_ASSETS)
const slow = { 'time-to-notice': 2.2, 'stop-for-enemies': true }
/** Two heroes, and goblins down a meadow. They look to the middle of it, so to the other side of a long one. */
function open({ settings = slow as object, away = true, goblins = [[18, 10]] as [number, number][], group = false, weapon = null as string | null, from = 4, more = {} as Partial<TaleOptions>, mira = 'fighter', level = 3, bram = null as string | null, on = null as string | null } = {}) {
  const scene = SceneSchema.parse({
    name: 'Meadow', size: [away ? 60 : 20, 20],
    creatures: [
      { key: 'mira', hero: { ...hero(mira, level, 'Mira'), ...(weapon ? { equipment: [{ item: weapon }] } : {}) }, at: [from, 10] },
      { key: 'bram', hero: { ...hero('fighter', 3, 'Bram'), ...(bram ? { equipment: [{ item: bram }] } : {}) }, at: [3, 10] },
      ...goblins.map((at, i) => ({ key: `gob${i}`, monster: 'creature.goblin', at })),
    ],
    ...(group ? { groups: [{ key: 'gang', as: 'foe', members: goblins.map((_, i) => `gob${i}`) }] } : {}),
  })
  const { ids, state } = prepare(scene, content, { seed: 5 })
  if (on) state.instances['on'] = { id: 'on', feature: on, bearer: { kind: 'creature', id: ids['mira']! }, source: ids['mira']!, ends: [], state: {} }
  const cues: Cue[] = []
  const screen = { setActors() {}, play: async (steps: Cue[][]) => { cues.push(...steps.flat()) }, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids, state } as never)
  const tale: Tale = new Tale({ story: openStory(content, { definitions: withGameSettings([], settings as never) }), scene, ids, ground: groundOf(scene, footprint, land), content, session, screen: screen as never, leader: () => ids['mira']!, changed() {}, random: () => 0.5, ...more })
  session.subscribe(() => tale.follow())
  const pass = async (seconds: number, until = () => false) => { for (let i = 0; i < seconds * 10 && !until(); i++) { tale.tick(0.1); for (let j = 0; j < 5; j++) await Promise.resolve() } }
  return { tale, session, ids, cues, pass, key: (key: string) => taleKey({} as never, tale, { key, code: '', repeat: false, shiftKey: false, target: null } as never) }
}
const go = async (t: ReturnType<typeof open>, x: number) => { await t.tale.start(); void t.tale.click(t.tale.hitAt({ x, y: 10.5, height: 0 })); await t.pass(30, () => t.tale.meeting !== null || t.tale.fighting) }

it('time stands still when enemies come in sight, once, and the walk goes on after it', async () => {
  const t = open()
  await go(t, 12.5)
  expect(t.tale.meeting).toMatchObject({ do: 'sight', foes: [t.ids['gob0']] })
  expect(t.tale.meetingWords).toMatchObject({ title: 'Goblin', lines: ['You have not been noticed', expect.stringContaining('feet away')] })
  const { x } = t.tale.places[t.ids['mira']!]!
  await t.pass(3)
  expect(t.tale.places[t.ids['mira']!]!.x).toBe(x)
  t.key('Escape')
  await t.pass(8)
  expect(t.tale.meeting).toBeNull()
  expect(t.tale.places[t.ids['mira']!]!.x).toBeGreaterThan(x + 1)
})
it('whoever sneaks up goes on tiptoe from there, and does not walk on by themselves', async () => {
  const t = open()
  await go(t, 16.5)
  t.key('Enter')
  expect([t.tale.meeting, t.tale.sneaking]).toEqual([null, true])
  const { x } = t.tale.places[t.ids['mira']!]!
  await t.pass(3)
  expect(Math.abs(t.tale.places[t.ids['mira']!]!.x - x)).toBeLessThan(1)
})
it('a player who does not want to be stopped is not', async () => {
  const t = open({ more: { stops: () => false } })
  await t.tale.start()
  await t.pass(3)
  expect(t.tale.meeting).toBeNull()
})
it('the player names who strikes first and at whom, and those who knew nothing are surprised', async () => {
  const t = open({ goblins: [[18, 10], [18, 12]] })
  await go(t, 12.5)
  t.key('x')
  expect(t.tale.meeting).toMatchObject({ do: 'strike', who: t.ids['mira'], at: t.ids['gob0'] })
  expect(t.tale.meetingWords!.title).toBe('Mira strikes first')
  expect(t.tale.meetingWords!.lines).toContain('They have noticed nothing: each of you has one action before they do, enough for one attack.')
  t.key('Tab')
  t.key('t')
  expect(t.tale.meeting).toMatchObject({ who: t.ids['bram'], at: t.ids['gob1'] })
  t.key('Enter')
  await t.pass(5, () => t.tale.fighting)
  const { encounter } = t.session.real.state
  expect(encounter).toMatchObject({ surprise: true, first: t.ids['bram'] })
  expect(t.tale.begun).toMatchObject({ how: 'strike', by: t.ids['bram'], title: 'Bram strikes first', line: 'They have noticed nothing: each of you has one action before they do, enough for one attack.' })
})
it('the player hears of the whole group before the fight, and the fight is against all of them', async () => {
  const t = open({ goblins: [[18, 10], [50, 10]], group: true })
  await go(t, 12.5)
  expect(t.tale.meeting).toMatchObject({ foes: [t.ids['gob0']] })
  expect(t.tale.meetingWords!.lines).toContain('1 more belongs to it. If one fights, all do.')
  t.key('x')
  t.key('Enter')
  await t.pass(5, () => t.tale.fighting)
  expect(Object.keys(t.session.real.state.encounter!.positions)).toContain(t.ids['gob1'])
  expect(t.tale.begun!.sub).toMatch(/feet away\. Against Goblin \(2\)$/)
})
it('the blow that begins a fight falls without a second order: a charge, a shot, and a word if it is too far', async () => {
  const strike = async (weapon: string | null, from: number) => {
    const t = open({ weapon, from })
    await t.tale.start()
    const commander = new Commander(t.session)
    const fails = vi.fn()
    t.tale.strikes = (who, at) => commander.strike(who, at, fails)
    const orders = vi.spyOn(t.session, 'order')
    void t.tale.click(t.tale.hitAt(t.tale.middleOf(t.ids['gob0']!)!))
    await t.pass(3)
    return { t, fails, orders: orders.mock.calls.map(([it]) => it as { type: string; actor?: string }) }
  }
  const near = await strike(null, 14)
  expect(near.orders[0]).toMatchObject({ type: 'charge', actor: near.t.ids['mira'], target: near.t.ids['gob0'] })
  const bow = await strike('item.longbow', 8)
  expect(bow.orders[0]).toMatchObject({ type: 'attack', actor: bow.t.ids['mira'], target: bow.t.ids['gob0'] })
  // Once, and then the others have their action.
  expect(bow.orders.filter((it) => it.actor === bow.t.ids['mira'] && it.type === 'attack')).toHaveLength(1)
  const far = await strike(null, 8)
  expect([far.orders.length, far.fails.mock.calls.length]).toEqual([0, 1])
})
/** Stands `from` squares along the meadow, with the plate for the first strike open. */
const plan = async (o: Parameters<typeof open>[0]) => {
  const t = open(o)
  const commander = new Commander(t.session)
  const fails = vi.fn()
  t.tale.strikes = (who, at, what) => commander.strike(who, at, fails, what)
  t.tale.casts = (who, what, atOnce, at) => commander.expect(who, what, atOnce, at)
  const orders = vi.spyOn(t.session, 'order')
  await t.tale.start()
  await t.pass(3, () => t.tale.meeting !== null)
  t.key('x')
  return { ...t, fails, ways: () => t.tale.plan!.ways.map((it) => it.ability.name), way: () => t.tale.plan!.way?.ability.name, orders: () => orders.mock.calls.map(([it]) => it as { type: string; actor?: string; target?: string }) }
}
it('only what works from there is offered: a charge from afar, and no blow that does not reach', async () => {
  // Four squares between them: 25 feet, and a surprised enemy can be charged as far as one walks, 30 feet.
  const t = await plan({ from: 13 })
  // A push may be the end of a charge.
  expect(t.ways()).toEqual(['Charge', 'Bull rush'])
  expect(t.tale.hint()).toMatchObject({ title: 'Charge: Goblin', chance: expect.any(Number) })
  expect(t.tale.overlays().marked).toEqual([t.ids['gob0']])
  t.key('Enter')
  await t.pass(3)
  expect([t.orders()[0], t.fails.mock.calls]).toMatchObject([{ type: 'charge', actor: t.ids['mira'], target: t.ids['gob0'] }, []])
})
it('a push from afar is the end of a charge', async () => {
  const t = await plan({ from: 13 })
  t.tale.chooseWay(t.tale.plan!.ways.find((it) => it.ability.name === 'Bull rush')!.ability.key)
  t.key('Enter')
  await t.pass(3)
  expect([t.orders()[0], t.fails.mock.calls]).toMatchObject([{ type: 'charge', push: true, actor: t.ids['mira'], target: t.ids['gob0'] }, []])
})
it('beside them it is a blow, a trip or a push, and the plate says why there is no charge', async () => {
  const t = await plan({ from: 17 })
  expect(t.ways()).not.toContain('Charge')
  expect(t.ways()).toEqual(expect.arrayContaining(['Trip', 'Bull rush']))
  expect(t.tale.plan!.way!.ability.shortcut.kind).toBe('attack')
  expect(t.tale.meetingWords!.lines.join()).toMatch(/No charge: too close/)
  t.tale.chooseWay(t.tale.plan!.ways.find((it) => it.ability.name === 'Trip')!.ability.key)
  expect(t.way()).toBe('Trip')
  t.key('ArrowLeft')
  t.key('ArrowRight')
  expect(t.way()).toBe('Trip')
  t.key('Enter')
  await t.pass(3)
  expect(t.orders()[0]).toMatchObject({ type: 'trip', actor: t.ids['mira'], target: t.ids['gob0'] })
})
it('a spell begins it as well, goes off at once, and is aimed where it catches them', async () => {
  const t = await plan({ mira: 'wizard', level: 5, from: 8, goblins: [[18, 10], [18, 12]] })
  // A blow with a staff hits less often than not: a wizard is not sent running by accident.
  expect(t.tale.plan!.way!.ability.action).not.toBeNull()
  const spell = t.tale.plan!.ways.find((it) => it.ability.shortcut.kind === 'spell')!
  t.tale.chooseWay(spell.ability.key)
  t.key('Enter')
  await t.pass(3)
  expect(t.orders()[0]).toMatchObject({ type: 'cast', actor: t.ids['mira'], spell: (spell.ability.shortcut as { spell: string }).spell })
})
it('an area is laid where it catches the one who is meant, and spares the party', async () => {
  const t = await plan({ mira: 'wizard', level: 5, from: 8 })
  const areas = t.tale.plan!.ways.filter((it) => 'at' in it.command)
  expect(areas.length).toBeGreaterThan(0)
  for (const { ability } of areas) {
    t.tale.chooseWay(ability.key)
    expect([ability.name, t.tale.hint()!.lines.join(), t.tale.hint()!.warning]).toEqual([ability.name, expect.stringContaining('Goblin'), undefined])
  }
})
it('on their guard there is a whole turn for it: one charges twice as far, and it waits for the turn', async () => {
  const t = open({ from: 6 })
  await t.tale.start()
  await t.pass(3, () => t.tale.meeting !== null)
  const gob = t.ids['gob0']!
  t.tale.game = { ...t.tale.game, world: { ...t.tale.game.world, notices: { [gob]: { [t.ids['mira']!]: { level: 'suspicious', at: t.tale.places[t.ids['mira']!]!, since: 0 } } } } }
  t.key('x')
  expect(t.tale.meetingWords!.title).toBe('Mira attacks')
  expect(t.tale.plan!.ways.map((it) => it.ability.name)).toContain('Charge')
})
it('with Rapid Shot switched on it is one shot in the surprise, and the plate says so beforehand', async () => {
  const t = await plan({ mira: 'ranger', from: 8, on: 'feature.rapid-shot-stance' })
  expect(t.tale.hint()!.lines).toContain('One attack only. All 2 take the whole turn')
  expect(t.tale.plan!.way!.ability.shortcut.kind).toBe('attack')
  t.key('Enter')
  await t.pass(3)
  expect(t.orders()[0]).toMatchObject({ type: 'attack', actor: t.ids['mira'], target: t.ids['gob0'] })
})
it('too far for a charge: they first run closer while nobody looks, and then it is one', async () => {
  const t = await plan({ from: 6 })
  const { x } = t.tale.places[t.ids['mira']!]!
  const others = t.tale.places[t.ids['bram']!]
  expect([t.ways(), t.way()]).toEqual([['Charge'], 'Charge'])
  expect(t.tale.meetingWords!.lines.join()).toMatch(/Mira first goes \d+ feet to a better place, and nobody notices it/)
  expect(t.tale.hint()).toMatchObject({ title: 'Charge: Goblin' })
  t.key('Enter')
  await t.pass(0.3)
  // Seen by the player: a run, and no jump. Nobody else moves.
  expect([t.tale.fighting, t.tale.places[t.ids['mira']!]!.x > x, t.tale.places[t.ids['bram']!]!.x]).toEqual([false, true, others!.x])
  await t.pass(6)
  const { encounter } = t.session.real.state
  expect(encounter).toMatchObject({ surprise: true, first: t.ids['mira'] })
  expect([t.orders()[0], t.fails.mock.calls]).toMatchObject([{ type: 'charge', actor: t.ids['mira'], target: t.ids['gob0'] }, []])
  expect(t.tale.game.world.march.alone).toEqual([])
})
it('if it goes wrong on the way, the party is together again and nothing is charged', async () => {
  const t = await plan({ from: 6 })
  t.key('Enter')
  await t.pass(0.2)
  void t.tale.click(t.tale.hitAt({ x: 4.5, y: 12.5, height: 0 }))
  await t.pass(1)
  expect([t.tale.fighting, t.tale.game.world.march.alone, t.orders()]).toEqual([false, [], []])
})
it('whoever can do nothing is not offered: the one with the bow begins, and there is nobody else', async () => {
  // They look at the party, and do not need long: nobody can come closer unseen.
  const quick = { ...slow, 'time-to-notice': 1.2 }
  const t = open({ away: false, goblins: [[14, 10]], from: 4, settings: quick })
  await t.tale.start()
  await t.pass(3, () => t.tale.meeting !== null)
  expect(t.tale.meeting?.do).toBe('sight')
  expect(t.tale.canStrikeFirst).toBe(false)
  t.key('x')
  expect(t.tale.meeting?.do).toBe('sight')
  const bow = open({ away: false, goblins: [[14, 10]], from: 4, settings: quick, bram: 'item.longbow' })
  await bow.tale.start()
  await bow.pass(3, () => bow.tale.meeting !== null)
  expect(bow.tale.canStrikeFirst).toBe(true)
  bow.key('x')
  expect(bow.tale.meeting).toMatchObject({ do: 'strike', who: bow.ids['bram'] })
  expect([bow.tale.otherStrikers, bow.tale.otherStruck]).toEqual([[], []])
  bow.key('Tab')
  expect(bow.tale.meeting).toMatchObject({ who: bow.ids['bram'] })
})
it('one step back leads from the blow to the choice', async () => {
  const t = open()
  await go(t, 12.5)
  t.key('x')
  t.key('Escape')
  expect(t.tale.meeting).toMatchObject({ do: 'sight' })
})
it('the eye over an enemy is closed, fills up, and the fight says who has seen whom', async () => {
  const t = open({ away: false, settings: { 'time-to-notice': 2.2 }, goblins: [[14, 10]] })
  await t.tale.start()
  expect(t.tale.eyes).toEqual([{ id: t.ids['gob0'], full: 0 }])
  await t.pass(5, () => t.tale.eyes[0]!.full > 0.2)
  expect(t.tale.eyes[0]!.full).toBeGreaterThan(0.2)
  await t.pass(30, () => t.tale.fighting)
  expect(t.tale.begun).toMatchObject({ how: 'noticed', by: t.ids['gob0'], title: 'Goblin has seen Mira', sub: expect.stringMatching(/feet away/), line: 'Nobody is surprised.' })
  expect(t.tale.eyes).toEqual([])
})
it('without the rule of the house nobody has an eye over the head, and nothing stops', async () => {
  const t = open({ settings: {} })
  await go(t, 8.5)
  expect([t.tale.eyes, t.tale.meeting, t.tale.fighting]).toEqual([[], null, false])
})
it('nobody acts while the fight begins, everybody steps onto their square, and a press goes on', async () => {
  const overture = new Overture(() => {})
  const opens = vi.fn((why: Why, at: { x: number; y: number }) => overture.begin('press', why, at))
  const t = open({ more: { opens } })
  await go(t, 12.5)
  t.tale.planStrike()
  t.tale.strikeNow()
  await t.pass(2)
  expect(opens).toHaveBeenCalledOnce()
  expect(t.session.snapshot.busy).toBe(true)
  const at = t.session.real.state.encounter!
  await t.pass(5)
  expect(t.session.real.state.encounter).toBe(at)
  expect(taleKey({ overture } as never, t.tale, { key: 'Enter', repeat: false } as never)).toBe(true)
  await t.pass(0.2)
  expect([overture.now, t.session.snapshot.busy]).toEqual([null, false])
})
it('the squares spread, the initiative falls, and by itself it is over', async () => {
  const told = vi.fn()
  const overture = new Overture(told)
  const why: Why = { how: 'story', by: null, whom: null, title: 'Combat', sub: '', line: '' }
  expect(overture.begin('none', why, { x: 0, y: 0 })).toBeNull()
  let over = false
  void overture.begin('full', why, { x: 3, y: 4 })!.then(() => { over = true })
  const first = overture.ring!.reach
  overture.tick(1)
  expect(overture.ring!.reach).toBeGreaterThan(first)
  expect(overture.now!.dice).toBe(false)
  overture.tick(1)
  expect(overture.now!.dice).toBe(true)
  overture.tick(3)
  await Promise.resolve()
  expect([overture.now, overture.ring, over]).toEqual([null, null, true])
})
