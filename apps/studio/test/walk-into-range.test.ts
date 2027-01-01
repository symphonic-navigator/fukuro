// Whoever is too far away for a skill walks as far as it takes, and the player sees it all beforehand.
import { begin, prepare, SceneSchema, type SceneCreature } from '@fukuro/crpg'
import type { Hit } from '@fukuro/render'
import { change, currentActor } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { describe, expect, test } from 'vitest'
import { Commander, type Armed } from '../src/game/commander.ts'
import { Session } from '../src/game/session.ts'

const content = loadRules()
const quiet = { setActors() {}, async play() {}, skip() {} }
const at = (x: number, y: number, actor: string | null = null): Hit => ({ point: { x, y }, square: { x: Math.floor(x), y: Math.floor(y) }, actor, thing: null })
/** Everybody is played by hand, and `first` has the turn. */
async function table(first: string, creatures: Omit<SceneCreature, 'key'>[], walls: string[] = []) {
  const scene = SceneSchema.parse({ name: 'T', size: [30, 12], creatures: creatures.map((c, i) => ({ controller: 'player', ...c, key: `k${i}` })) })
  const prepared = prepare(scene, content, { seed: 2 })
  const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const { state } = change(begun.state, content, (w) => {
    w.state.encounter!.acted = Object.keys(w.state.creatures)
    w.state.encounter!.map = { ...w.state.encounter!.map, walls }
  })
  const session = new Session(content, quiet, { scene, ids: prepared.ids, state })
  await session.start()
  while (currentActor(session.snapshot.state.encounter!) !== first) await session.order({ type: 'end-turn', actor: currentActor(session.snapshot.state.encounter!)! })
  const commander = new Commander(session)
  const spell = (id: string): void => { const it = commander.options!.spells.find((s) => s.spell === id)!; commander.arm({ kind: 'spell', spell: it.spell, book: it.book, level: it.level }) }
  const click = async (hit: Hit) => {
    commander.click(hit)
    for (let i = 0; i < 6; i++) {
      await new Promise((resolve) => setTimeout(resolve, 20))
      if (session.snapshot.question) await session.reply('no')
    }
  }
  return { session, commander, spell, click, place: (id: string) => session.snapshot.state.encounter!.positions[id]!, log: () => session.snapshot.log.map((l) => l.text).join('\n'), turn: (edit: { move?: number; standard?: number }) => Object.assign(session.snapshot.state.encounter!.turns[first]!, edit) }
}
/** A wall from the top down to this row. */
const wall = (x: number, to: number): string[] => Array.from({ length: to + 1 }, (_, y) => `${x},${y}`)
const spear: Armed = { kind: 'attack', weapon: '', thrown: true }

describe('a spell at one enemy', () => {
  // Ray of Frost goes 30 feet at caster level 3, and the orc is 45 feet away.
  const far = () => table('iselin', [{ hero: hero('wizard', 3), at: [1, 3] }, { monster: 'creature.orc', at: [10, 3] }])
  test('goes as far as it takes and no step more, and shows it before', async () => {
    const { commander, spell, click, place, log } = await far()
    spell('action.ray-of-frost')
    expect(commander.targets()).toEqual(['orc'])
    expect(commander.overlays().notes!['orc']).toMatchObject({ fate: 'maybe' })
    commander.pointAt('orc')
    expect(commander.intent(commander.hit)).toMatchObject({ command: { type: 'move', path: [{}, {}, { x: 4 }] }, then: { type: 'cast', spell: 'action.ray-of-frost', targets: ['orc'] } })
    const hint = commander.hint()!
    expect(hint).toMatchObject({ title: 'Ray of Frost: Orc', lines: expect.arrayContaining(['Walks 15 feet first']) })
    expect(hint.chance).toBeGreaterThan(0)
    const shown = commander.overlays()
    expect(shown).toMatchObject({ marked: ['orc'], path: [{}, {}, { x: 4.5 }] })
    // The line on the ground says how far it goes from there.
    const range = [...shown.squares!.range!]
    expect([range.includes('10,3'), range.includes('11,3')]).toEqual([true, false])
    await click(at(10.5, 3.5, 'orc'))
    expect(place('iselin')).toMatchObject({ x: 4 })
    expect(log()).toContain('Iselin casts Ray of Frost on Orc')
  })
  test('does not walk with the action the spell needs, and says why', async () => {
    const { commander, spell, turn } = await far()
    turn({ move: 0 })
    spell('action.ray-of-frost')
    expect(commander.intent(at(10.5, 3.5, 'orc'))).toEqual({ problem: 'out of range, and no move action is left' })
  })
  test('does not walk if even a whole move is not enough', async () => {
    const { commander, spell } = await table('iselin', [{ hero: hero('wizard', 3), at: [1, 3] }, { monster: 'creature.orc', at: [25, 3] }])
    spell('action.ray-of-frost')
    expect(commander.intent(at(25.5, 3.5, 'orc'))).toEqual({ problem: 'out of range' })
  })
  test('walks around a corner that is in the way', async () => {
    const { commander, spell, click, log } = await table('iselin', [{ hero: hero('wizard', 3), at: [3, 3] }, { monster: 'creature.orc', at: [7, 3] }], wall(5, 4))
    spell('action.ray-of-frost')
    expect(commander.intent(at(7.5, 3.5, 'orc'))).toMatchObject({ command: { type: 'move' }, then: { type: 'cast' } })
    await click(at(7.5, 3.5, 'orc'))
    expect(log()).toContain('Iselin casts Ray of Frost on Orc')
  })
  test('takes the longer way to a square beside nobody', async () => {
    // Three squares are enough, but the wolf stands beside the third one.
    const { commander, spell } = await table('iselin', [{ hero: hero('wizard', 3), at: [1, 3] }, { monster: 'creature.orc', at: [10, 3] }, { monster: 'creature.wolf', at: [4, 2] }])
    spell('action.ray-of-frost')
    commander.pointAt('orc')
    const { path } = (commander.intent(commander.hit) as { command: { path: { x: number; y: number }[] } }).command
    const end = path.at(-1)!
    expect(Math.max(Math.abs(end.x - 4), Math.abs(end.y - 2))).toBeGreaterThan(1)
    expect(commander.overlays().strikes ?? []).toEqual([])
  })
})
test('a touch goes to the friend who needs it', async () => {
  const { session, commander, spell, click, log } = await table('dagna', [{ hero: hero('cleric', 3), at: [3, 3] }, { hero: hero('fighter', 3), at: [7, 3] }, { monster: 'creature.orc', at: [20, 9] }])
  session.put(change(session.snapshot.state, content, (w) => { w.creature('brana').damage = 10 }).state)
  spell('action.cure-light-wounds')
  expect(commander.targets()[0]).toBe('dagna')
  expect(commander.targets()).toContain('brana')
  await click(at(7.5, 3.5, 'brana'))
  expect(log()).toContain('Dagna casts Cure Light Wounds on Brana')
})
describe('several targets', () => {
  const two = (b: [number, number]) => table('iselin', [{ hero: hero('wizard', 3), at: [3, 3] }, { monster: 'creature.orc', at: [7, 3] }, { monster: 'creature.wolf', at: b }], wall(5, 4))
  test('are all reached from where they go', async () => {
    const { commander, spell, click, log } = await two([8, 2])
    spell('action.magic-missile')
    commander.pointAt('orc')
    expect(commander.intent(commander.hit)).toMatchObject({ choose: 'orc', way: { type: 'move' } })
    expect(commander.overlays().path!.length).toBeGreaterThan(0)
    await click(at(7.5, 3.5, 'orc'))
    expect(commander.chosen).toEqual(['orc'])
    await click(at(8.5, 2.5, 'wolf'))
    expect(log()).toContain('Iselin casts Magic Missile on Orc, Wolf')
  })
  test('can be fewer: the first one is enough to send it off', async () => {
    const { commander, spell, click, log } = await two([8, 2])
    spell('action.magic-missile')
    await click(at(7.5, 3.5, 'orc'))
    commander.confirm()
    await click(at(0.5, 11.5))
    expect(log()).toContain('Iselin casts Magic Missile on Orc')
  })
})
describe('an area', () => {
  test('that begins too far away is carried there', async () => {
    // A web goes 130 feet at caster level 3. From x = 1 to x = 29 it is 140.
    const { commander, spell, click, place, log } = await table('iselin', [{ hero: hero('wizard', 3), at: [0, 3] }, { monster: 'creature.orc', at: [29, 3] }])
    spell('action.web')
    const hit = at(29, 4)
    expect(commander.intent(hit)).toMatchObject({ command: { type: 'move' }, then: { type: 'cast', at: { x: 29, y: 4 } } })
    commander.point(hit)
    expect(commander.hint()!.problem).toBeUndefined()
    expect(commander.hint()!.lines[0]).toMatch(/^(Walks \d+ feet|5-foot step) first$/)
    expect([...commander.overlays().squares!.area!].length).toBeGreaterThan(0)
    expect(commander.aimsFirst()!.x).toBeGreaterThan(24)
    await click(hit)
    expect(place('iselin').x).toBeGreaterThan(0)
    expect(log()).toContain('Iselin casts Web')
  })
  test('in front of whoever makes it: a cone goes near enough to the enemy one points at', async () => {
    const { commander, spell, click, log } = await table('iselin', [{ hero: hero('wizard', 3), at: [3, 3] }, { monster: 'creature.orc', at: [9, 3] }])
    spell('action.burning-hands')
    commander.pointAt('orc')
    expect(commander.intent(commander.hit)).toMatchObject({ command: { type: 'move' }, then: { type: 'cast' } })
    expect(commander.overlays()).toMatchObject({ marked: ['orc'] })
    expect([...commander.overlays().squares!.area!]).toContain('9,3')
    await click(at(9.5, 3.5, 'orc'))
    expect(log()).toContain('Iselin casts Burning Hands on Orc')
  })
  test('and not so that it burns a friend, if there is another way', async () => {
    const { commander, spell } = await table('iselin', [{ hero: hero('wizard', 3), at: [3, 3] }, { hero: hero('fighter', 3), at: [8, 3] }, { monster: 'creature.orc', at: [9, 3] }])
    spell('action.burning-hands')
    commander.pointAt('orc')
    expect(commander.overlays()).toMatchObject({ marked: ['orc'] })
  })
  test('a cone at the bare ground goes off where they stand', async () => {
    const { commander, spell } = await table('iselin', [{ hero: hero('wizard', 3), at: [3, 3] }, { monster: 'creature.orc', at: [9, 3] }])
    spell('action.burning-hands')
    expect(commander.intent(at(8.5, 3.5))).toMatchObject({ command: { type: 'cast' } })
  })
})
describe('shots', () => {
  const bow = () => ({ ...hero('fighter', 3), equipment: [{ item: 'item.shortbow' }] })
  /** Point-Blank Shot, switched on. */
  const nearer = (session: Session) => session.order({ type: 'use', actor: 'brana', action: 'action.point-blank-shot' })
  const marksman = () => ({ ...bow(), feats: ['feature.point-blank-shot'] })
  test('walk out from behind a wall', async () => {
    const { commander, click, log } = await table('brana', [{ hero: bow(), at: [3, 3] }, { monster: 'creature.orc', at: [9, 3] }], wall(5, 4))
    expect(commander.intent(at(9.5, 3.5, 'orc'))).toMatchObject({ command: { type: 'move' }, then: { type: 'attack', target: 'orc' } })
    await click(at(9.5, 3.5, 'orc'))
    expect(log()).toMatch(/Brana .*Orc \(Shortbow/)
  })
  test('and throws go as near as the weapon flies', async () => {
    // A dagger flies 50 feet at most, and the orc is 60 away.
    const { commander, place, click } = await table('brana', [{ hero: { ...hero('fighter', 3), equipment: [{ item: 'item.dagger' }] }, at: [1, 3] }, { monster: 'creature.orc', at: [13, 3] }])
    commander.arm({ ...spear, weapon: commander.options!.attacks.find((a) => a.thrown)!.weapon } as Armed)
    expect(commander.intent(at(13.5, 3.5, 'orc'))).toMatchObject({ command: { type: 'move' }, then: { type: 'attack', thrown: true } })
    await click(at(13.5, 3.5, 'orc'))
    expect(place('brana')).toMatchObject({ x: 3 })
  })
  test('can be wanted nearer than they have to be', async () => {
    const { commander, session } = await table('brana', [{ hero: marksman(), at: [1, 3] }, { monster: 'creature.orc', at: [11, 3] }])
    const orc = at(11.5, 3.5, 'orc')
    expect(commander.intent(orc)).toMatchObject({ command: { type: 'attack' } })
    await nearer(session)
    expect(commander.intent(orc)).toMatchObject({ command: { type: 'move', path: [{}, {}, {}, { x: 5 }] }, then: { type: 'attack' } })
    // For a full attack it is a step at most, and it does not get that near.
    commander.arm({ kind: 'full-attack', style: [] })
    expect(commander.intent(orc)).toMatchObject({ command: { type: 'full-attack' } })
  })
  test('but only as a wish: not past anybody, and not without the time for it', async () => {
    const { commander, session, turn } = await table('brana', [{ hero: marksman(), at: [1, 3] }, { monster: 'creature.orc', at: [11, 3] }, { monster: 'creature.wolf', at: [2, 3] }])
    await nearer(session)
    const orc = at(11.5, 3.5, 'orc')
    expect(commander.intent(orc)).toMatchObject({ command: { type: 'attack', target: 'orc' } })
    turn({ move: 0 })
    expect(commander.intent(orc)).toMatchObject({ command: { type: 'attack', target: 'orc' } })
  })
})
describe('with Rapid Shot switched on, a plain attack', () => {
  const archer = () => ({ ...hero('fighter', 3), scores: { str: 10, dex: 16, con: 10, int: 10, wis: 10, cha: 10 }, equipment: [{ item: 'item.shortbow' }], feats: ['feature.point-blank-shot', 'feature.rapid-shot'] })
  const orc = at(7.5, 3.5, 'orc')
  const ready = async () => {
    const t = await table('brana', [{ hero: archer(), at: [1, 3] }, { monster: 'creature.ogre', at: [20, 9] }, { monster: 'creature.orc', at: [7, 3] }])
    expect(t.commander.intent(orc)).toMatchObject({ command: { type: 'attack' } })
    await t.session.order({ type: 'use', actor: 'brana', action: 'action.rapid-shot' })
    return t
  }
  test('looses both arrows while the whole turn is there, one press each', async () => {
    const { commander, click, session } = await ready()
    expect(commander.intent(orc)).toMatchObject({ command: { type: 'full-attack', target: 'orc' } })
    commander.pointAt('orc')
    expect(commander.hint()!.lines.join()).toMatch(/2 attacks/)
    const bow = commander.kitOf('brana').find((a) => a.shortcut.kind === 'attack')!
    expect(bow.text).toMatch(/^All 2 attacks if the whole turn is still there/)
    commander.use(bow.shortcut)
    await click(orc)
    expect(commander.attacksLeft?.left).toBe(1)
    await click(at(20.5, 9.5, 'ogre'))
    expect(session.snapshot.log.filter((l) => /^Brana .*(Orc|Ogre) \(/.test(l.text))).toHaveLength(2)
    expect([commander.armed, commander.attacksLeft]).toEqual([null, null])
  })
  test('is one shot without the penalty when there is no time for more, and says so', async () => {
    const { commander, turn } = await ready()
    turn({ move: 0 })
    expect(commander.intent(orc)).toMatchObject({ command: { type: 'attack', target: 'orc' } })
    commander.pointAt('orc')
    const hint = commander.hint()!
    expect(hint.lines).toContain('One attack only. All 2 take the whole turn')
    expect(hint.sums![0]!.parts.map((it) => it.label)).not.toContain('Rapid Shot')
  })
})
test('with Cleave switched on, a plain attack goes to where the blow goes on to somebody else', async () => {
  const cleaver = { ...hero('fighter', 3), equipment: [{ item: 'item.greatsword' }], feats: ['feature.power-attack', 'feature.cleave'] }
  const { commander, session } = await table('brana', [{ hero: cleaver, at: [3, 1] }, { monster: 'creature.orc', at: [5, 5] }, { monster: 'creature.wolf', at: [5, 6] }])
  const end = () => { const it = commander.intent(at(5.5, 5.5, 'orc')); return it && 'command' in it && it.command.type === 'move' ? [it.command.path.at(-1)!.y, it.then?.type] : it }
  expect(end()).toEqual([4, 'attack'])
  await session.order({ type: 'use', actor: 'brana', action: 'action.cleave' })
  expect(end()).toEqual([5, 'attack'])
})
test('a full attack takes the 5-foot step it needs, and no walk', async () => {
  const { commander, click, session } = await table('pell', [{ hero: hero('rogue', 3), at: [3, 3] }, { monster: 'creature.ogre', at: [5, 3] }, { monster: 'creature.orc', at: [3, 9] }])
  const style = commander.options!.styles.map((s) => s.id)
  commander.arm({ kind: 'full-attack', style })
  expect(commander.intent(at(3.5, 9.5, 'orc'))).toEqual({ problem: 'out of reach' })
  expect(commander.intent(at(5.5, 3.5, 'ogre'))).toMatchObject({ command: { type: 'move', path: [{ x: 4 }] }, then: { type: 'full-attack', target: 'ogre' } })
  await click(at(5.5, 3.5, 'ogre'))
  expect(session.snapshot.log.filter((l) => /^Pell .*Ogre \(/.test(l.text))).toHaveLength(1)
  // The second blade is still to come.
  expect(commander.armed?.kind).toBe('full-attack')
})
describe('whoever may strike on the way', () => {
  const past = () => table('brana', [{ hero: hero('fighter', 3), at: [1, 5] }, { monster: 'creature.orc', at: [7, 5] }, { monster: 'creature.wolf', at: [3, 6] }])
  test('has an arrow to the place where they would strike, with the chance, on a charge', async () => {
    const { commander } = await past()
    commander.arm({ kind: 'charge' })
    commander.pointAt('orc')
    const { strikes } = commander.overlays()
    // The wolf stands at 3,6. The first square beside it on the way is 2,5.
    expect(strikes).toMatchObject([{ from: { x: 3.5, y: 6.5 }, to: { x: 2.5, y: 5.5 }, text: expect.stringMatching(/^\d+%$/) }])
  })
  test('and on a plain walk', async () => {
    const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [4, 3] }])
    commander.point(at(3.5, 7.5))
    expect(commander.overlays().strikes).toMatchObject([{ from: { x: 4.5, y: 3.5 }, to: { x: 3.5, y: 3.5 } }])
    // A 5-foot step gives nobody the chance.
    commander.point(at(2.5, 3.5))
    expect(commander.overlays().strikes ?? []).toEqual([])
  })
})

describe('no line of effect', () => {
  test('to the place of an area: the hero goes to where there is one', async () => {
    const { commander, spell, click, log } = await table('iselin', [{ hero: hero('wizard', 3), at: [3, 3] }, { monster: 'creature.orc', at: [8, 3] }], wall(5, 4))
    spell('action.web')
    expect(commander.intent(at(8, 4))).toMatchObject({ command: { type: 'move' }, then: { type: 'cast', at: { x: 8, y: 4 } } })
    await click(at(8, 4))
    expect(log()).toContain('Iselin casts Web')
  })
})

describe('the yes to a walk', () => {
  const orc = at(10.5, 3.5, 'orc')
  const later = () => new Promise((resolve) => setTimeout(resolve, 420))
  const far = (more: Omit<SceneCreature, 'key'>[] = [], walls: string[] = []) => table('iselin', [{ hero: hero('wizard', 3), at: [1, 3] }, { monster: 'creature.orc', at: [10, 3] }, ...more], walls)
  test('is a second press, if the player wants to be asked', async () => {
    const { commander, spell, click, place, log } = await far()
    commander.confirms = 'always'
    spell('action.ray-of-frost')
    commander.point(orc)
    expect(commander.hint()).toMatchObject({ lines: expect.arrayContaining(['Walks 15 feet first', 'Wants a second press']) })
    expect(commander.hint()!.warning).toBeUndefined()
    expect(commander.waitsForYes).toBeNull()
    await click(orc)
    expect(place('iselin')).toMatchObject({ x: 1 })
    expect(commander.waitsForYes).toEqual({ danger: false, why: 'Walks 15 feet first', deed: 'to do it', by: 'place' })
    // Wherever the pointer is then, the way stays in sight.
    commander.point(null)
    expect(commander.overlays().path).toMatchObject([{}, {}, { x: 4.5 }])
    await click(orc)
    expect(log()).toContain('Iselin casts Ray of Frost on Orc')
    expect(commander.waitsForYes).toBeNull()
  })
  test('may be a double click, because nothing can go wrong', async () => {
    const { commander, spell, click, log } = await far()
    commander.confirms = 'always'
    spell('action.ray-of-frost')
    commander.click(orc)
    await click(orc)
    expect(log()).toContain('Iselin casts Ray of Frost on Orc')
  })
  test('is taken back by whoever turns to something else', async () => {
    const { commander, spell, click, place } = await far([{ monster: 'creature.wolf', at: [10, 8] }])
    commander.confirms = 'always'
    spell('action.ray-of-frost')
    await click(orc)
    commander.pointAt('wolf')
    expect(commander.waitsForYes).toBeNull()
    await click(orc)
    expect(place('iselin')).toMatchObject({ x: 1 })
    expect(commander.cancel()).toBe(true)
    expect([commander.waitsForYes, commander.armed?.kind]).toEqual([null, 'spell'])
  })
  test('is not wanted where nobody has to walk, nor for a plain blow', async () => {
    const near = await table('iselin', [{ hero: hero('wizard', 3), at: [6, 3] }, { monster: 'creature.orc', at: [10, 3] }])
    near.commander.confirms = 'always'
    near.spell('action.ray-of-frost')
    await near.click(orc)
    expect(near.log()).toContain('Iselin casts Ray of Frost on Orc')
    const { commander, click, place } = await table('brana', [{ hero: hero('fighter', 3), at: [7, 3] }, { monster: 'creature.orc', at: [10, 3] }])
    commander.confirms = 'always'
    await click(orc)
    expect(place('brana')).toMatchObject({ x: 9 })
  })
  test('is not wanted in the score, where it can be taken back', async () => {
    const { session, commander, spell, click } = await far([{ monster: 'creature.wolf', at: [2, 2] }])
    commander.confirms = 'always'
    session.score.begin()
    spell('action.ray-of-frost')
    await click(orc)
    expect(commander.waitsForYes).toBeNull()
    expect(session.score.notes.map((n) => n.note.command.type)).toEqual(['move', 'cast'])
  })
  // The wolf stands beside her.
  const beset = () => far([{ monster: 'creature.wolf', at: [2, 2] }])
  test('is always wanted if somebody may strike on the way', async () => {
    const { commander, spell, click, place } = await beset()
    spell('action.ray-of-frost')
    commander.point(orc)
    expect(commander.hint()).toMatchObject({ openings: ['wolf'], warning: 'Wants a second press' })
    commander.click(orc)
    await click(orc)
    // The second half of a double click has read nothing yet.
    expect(place('iselin')).toMatchObject({ x: 1 })
    expect(commander.waitsForYes).toMatchObject({ danger: true, why: 'Wolf may strike first' })
    await later()
    await click(orc)
    expect(place('iselin').x).toBeGreaterThan(1)
  })
  test('for a plain blow too', async () => {
    const { commander, click, place } = await table('brana', [{ hero: hero('fighter', 3), at: [1, 3] }, { monster: 'creature.orc', at: [6, 3] }, { monster: 'creature.wolf', at: [2, 2] }])
    const there = at(6.5, 3.5, 'orc')
    await click(there)
    expect(place('brana')).toMatchObject({ x: 1 })
    expect(commander.waitsForYes?.why).toBe('Wolf may strike first')
    await later()
    await click(there)
    expect(place('brana')).toMatchObject({ x: 5 })
  })
  test('and through fire, also for a spell that is sent off with fewer targets', async () => {
    const { session, commander, spell, place, click } = await table('iselin', [{ hero: hero('wizard', 3), at: [3, 3] }, { monster: 'creature.orc', at: [7, 3] }, { monster: 'creature.wolf', at: [8, 2] }], wall(5, 4))
    session.put(change(session.snapshot.state, content, (w) => { w.ground.lay('ground.fire', Array.from({ length: 30 }, (_, x) => [`${x},4`, `${x},5`]).flat()) }).state)
    spell('action.magic-missile')
    await click(at(7.5, 3.5, 'orc'))
    expect(commander.chosen).toEqual(['orc'])
    commander.confirm()
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(place('iselin')).toMatchObject({ x: 3, y: 3 })
    expect(commander.waitsForYes).toMatchObject({ danger: true, by: 'button', why: expect.stringContaining('Leads through Fire') })
    await later()
    commander.confirm()
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(place('iselin').y).toBeGreaterThan(3)
  })
})
