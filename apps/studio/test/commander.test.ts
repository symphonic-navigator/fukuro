import { begin, prepare, SceneSchema, type SceneCreature } from '@fukuro/crpg'
import type { Hit } from '@fukuro/render'
import { rulesContent, rulesPack } from '@fukuro/rules-data'
import { hero, loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { buildContent, change, CORE, currentActor, defineActionHandler, hide, look, reveal, setAid, targetProblem } from '@fukuro/rules'
import { describe, expect, test } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { cuesFor } from '../src/game/cues.ts'
import { Desk } from '../src/game/desk.ts'
import { Session } from '../src/game/session.ts'
import { actorsOf } from '../src/game/looks.ts'

const content = loadRules()
/** As a game could have it: Cleave is a button of its own that is aimed, and no switch. */
const aimed = rulesContent(loadDefinitions().map((it) => { const data = it.data as { id: string }; return data.id === 'feature.cleave' ? { ...it, data: { ...data, actions: ['action.cleaving-blow'] } } : it }))
const quiet = { setActors() {}, async play() {}, skip() {} }
const at = (x: number, y: number, actor: string | null = null): Hit => ({ point: { x, y }, square: { x: Math.floor(x), y: Math.floor(y) }, actor, thing: null })
/** Everybody is played by hand, and `first` has the turn. */
async function table(first: string, creatures: Omit<SceneCreature, 'key'>[], difficult: string[] = [], content = loadRules()) {
  const scene = SceneSchema.parse({ name: 'T', size: [16, 12], difficult, creatures: creatures.map((c, i) => ({ controller: 'player', ...c, key: `k${i}` })) })
  const prepared = prepare(scene, content, { seed: 2 })
  const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const { state } = change(begun.state, content, (w) => { w.state.encounter!.acted = Object.keys(w.state.creatures) })
  const session = new Session(content, quiet, { scene, ids: prepared.ids, state })
  await session.start()
  while (currentActor(session.snapshot.state.encounter!) !== first) await session.order({ type: 'end-turn', actor: currentActor(session.snapshot.state.encounter!)! })
  return { session, commander: new Commander(session) }
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 20))

test('a click on an enemy in reach attacks, one out of reach says why, one on the ground walks', async () => {
  const { session, commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [4, 3] }, { monster: 'creature.wolf', at: [12, 9] }])
  expect(commander.intent(at(4.5, 3.5, 'orc'))).toMatchObject({ command: { type: 'attack', target: 'orc' } })
  expect(commander.intent(at(12.5, 9.5, 'wolf'))).toHaveProperty('problem')
  const hint = (commander.point(at(4.5, 3.5, 'orc')), commander.hint()!)
  // Greatsword +1 at level 3: BAB 3, Str 18 gives 4, focus 1, enhancement 1. The orc has AC 13.
  expect(hint).toMatchObject({ title: 'Greatsword: Orc', chance: 85 })
  expect(hint.sums[0]!.parts.filter((p) => p.counts).reduce((sum, p) => sum + p.value, 0)).toBe(9)
  expect(commander.intent(at(3.5, 5.5))).toMatchObject({ command: { type: 'move' } })
  commander.point(at(3.5, 5.5))
  // The first two squares are both next to the orc.
  expect(commander.overlays().risky).toEqual([0, 1])
  // One square and nothing else is a 5-foot step, by itself.
  commander.point(at(3.5, 4.5))
  expect(commander.overlays().risky).toEqual([])
  expect(commander.hint()).toMatchObject({ title: '5-foot step', lines: ['Takes no action', 'Nobody can strike, but it is all the walking of this turn'] })
  commander.click(at(4.5, 3.5, 'orc'))
  await settled()
  expect(session.snapshot.log.some((l) => l.text.startsWith('Brana') && l.text.includes('Orc'))).toBe(true)
})
test('an attack without damage says what it does instead', async () => {
  const { commander } = await table('shadow', [{ monster: 'creature.shadow', at: [3, 3] }, { hero: hero('fighter', 3), at: [4, 3] }])
  commander.point(at(4.5, 3.5, 'brana'))
  const { lines } = commander.hint()!
  expect(lines).toContain('No damage')
  expect(lines).toContain(content.feature('feature.strength-drain').text)
  expect(lines.join(' ')).not.toContain('on average')
})
test('after a 5-foot step away from an enemy the ground says why nobody walks on', async () => {
  const { session, commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [4, 3] }])
  commander.click(at(2.5, 3.5))
  await settled()
  expect(session.snapshot.state.encounter!.positions['brana']).toMatchObject({ x: 2, y: 3 })
  expect(session.snapshot.state.pending).toBeNull()
  commander.point(at(1.5, 3.5))
  expect(commander.hint()).toMatchObject({ title: 'Move', problem: 'has already taken a 5-foot step' })
})
test('where nobody could strike, the walk goes on after the first square, and says its own feet', async () => {
  const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [14, 10] }])
  commander.point(at(4.5, 4.5))
  expect(commander.hint()).toMatchObject({ title: '5-foot step', lines: ['Takes no action', 'You can walk on from there'] })
  commander.click(at(4.5, 4.5))
  await settled()
  commander.point(at(5.5, 5.5))
  expect(commander.hint()).toMatchObject({ title: 'Move 10 feet', lines: [] })
})
test('an enemy one square too far is struck after a 5-foot step, even without a move action', async () => {
  const { session, commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [5, 3] }])
  session.snapshot.state.encounter!.turns['brana']!.move = 0
  const orc = at(5.5, 3.5, 'orc')
  expect(commander.intent(orc)).toMatchObject({ command: { type: 'move', path: [{ x: 4 }] }, then: { type: 'attack' } })
  commander.point(orc)
  expect(commander.hint()!.lines[0]).toBe('5-foot step first')
})
test('a click strikes nobody who lies on the ground, unless an attack was chosen; the dead not even then', async () => {
  const { session, commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.dire-rat', at: [4, 3] }, { monster: 'creature.wolf', at: [12, 9] }])
  const rat = at(4.5, 3.5, 'dire-rat')
  const down = (dead: boolean) => session.put(change(session.snapshot.state, content, (w) => { if (dead) w.creature('dire-rat').dead = true; else w.damage({ target: 'dire-rat', source: 'brana', parts: [{ amount: w.hp('dire-rat') + 1, type: 'slashing', label: 'test' }] }) }).state)
  down(false)
  expect(session.snapshot.state.creatures['dire-rat']!.dead).toBe(false)
  const strikes = () => { const intent = commander.intent(rat); return intent !== null && 'command' in intent && intent.command.type === 'attack' }
  expect(strikes()).toBe(false)
  expect(commander.targets()).toEqual(['wolf'])
  const { weapon } = commander.options!.attacks[0]!
  commander.arm({ kind: 'attack', weapon, thrown: false })
  expect(strikes()).toBe(true)
  down(true)
  commander.arm({ kind: 'attack', weapon, thrown: false })
  expect(strikes()).toBe(false)
  commander.cancel()
  expect(strikes()).toBe(false)
})
test('a full attack goes on by clicking, attack by attack', async () => {
  const { session, commander } = await table('pell', [{ hero: hero('rogue', 3), at: [3, 3] }, { monster: 'creature.ogre', at: [4, 3] }])
  commander.arm({ kind: 'full-attack', style: commander.options!.styles.map((s) => s.id) })
  commander.click(at(4.5, 3.5, 'ogre'))
  await settled()
  expect(commander.options!.fullAttack.running).toBe(true)
  expect(commander.armed?.kind).toBe('full-attack')
  commander.click(at(4.5, 3.5, 'ogre'))
  await settled()
  // A blade in each hand: two attacks, and both are used.
  expect(commander.options!.fullAttack).toMatchObject({ running: false, problem: 'needs a whole turn' })
  expect(session.snapshot.log.filter((l) => /^Pell .*Ogre \(/.test(l.text))).toHaveLength(2)
  expect(session.snapshot.notice).toBeNull()
})
/** A blade in each hand, the first blow is struck, and two ogres stand in reach. */
async function volley() {
  const it = await table('pell', [{ hero: hero('rogue', 3), at: [3, 3] }, { monster: 'creature.ogre', at: [4, 3] }, { monster: 'creature.ogre', at: [3, 4] }, { monster: 'creature.orc', at: [12, 9] }])
  // Both hands are a switch, and no button of their own.
  expect(it.commander.kitOf('pell').filter((a) => a.shortcut.kind === 'full-attack')).toEqual([])
  await it.session.order({ type: 'use', actor: 'pell', action: 'action.two-weapons' })
  const style = it.commander.kitOf('pell').find((a) => a.shortcut.kind === 'full-attack')!
  it.commander.use(style.shortcut)
  const [first, second] = Object.keys(it.session.snapshot.state.creatures).filter((id) => id.startsWith('ogre')) as [string, string]
  it.commander.clickOn(first)
  await settled()
  return { ...it, style, first, second, blows: () => it.session.snapshot.log.filter((l) => /^Pell .*\(/.test(l.text) && /hits|misses/.test(l.text)).length }
}
test('while attacks are left it says how many, and the last one puts the aim away', async () => {
  const { commander, blows, first } = await volley()
  expect(commander.attacksLeft).toEqual({ left: 1, reach: true, asks: false })
  commander.clickOn(first)
  await settled()
  expect(blows()).toBe(2)
  expect(commander.attacksLeft).toBeNull()
  // The next click on the ground walks or does nothing, but nothing is aimed any more.
  expect(commander.armed).toBeNull()
})
test('the same style or weapon out of the bar goes on with the full attack', async () => {
  for (const pick of ['style', 'weapon', 'first weapon']) {
    const { commander, style, blows, first } = await volley()
    const slot = commander.options!.fullAttack.slots[0]!
    const ability = pick === 'style' ? style : pick === 'first weapon' ? commander.kitOf('pell').find((a) => a.shortcut.kind === 'attack' && a.shortcut.hand === 'main-hand' && !a.shortcut.thrown)! : commander.kitOf('pell').find((a) => a.shortcut.kind === 'attack' && a.weapon === slot.weapon && !a.shortcut.thrown)!
    expect(commander.use(ability.shortcut), pick).toBeNull()
    expect(commander.armed?.kind, pick).toBe('full-attack')
    commander.clickOn(first)
    await settled()
    expect(blows(), pick).toBe(2)
  }
})
test('whoever falls is not aimed at any more: the next attack is for somebody else in reach', async () => {
  const { session, commander, first, second } = await volley()
  session.put(change(session.snapshot.state, content, (w) => { w.creature(first).dead = true }).state)
  expect(commander.targets()).toEqual([second])
  expect(commander.aimsFirst()).toEqual(commander.middleOf(second))
})
test('the end of the turn asks once while somebody could still be struck', async () => {
  const { session, commander } = await volley()
  const acting = () => currentActor(session.snapshot.state.encounter!)
  commander.endTurn()
  await settled()
  expect(acting()).toBe('pell')
  expect(commander.attacksLeft?.asks).toBe(true)
  // A double click is not a yes.
  commander.endTurn()
  await settled()
  expect(acting()).toBe('pell')
  await new Promise((resolve) => setTimeout(resolve, 420))
  commander.endTurn()
  await settled()
  expect(acting()).not.toBe('pell')
})
test('without attacks left, or with nobody in reach, the turn ends at once', async () => {
  const { session, commander } = await volley()
  session.put(change(session.snapshot.state, content, (w) => { for (const id of Object.keys(w.state.creatures)) if (id.startsWith('ogre')) w.creature(id).dead = true }).state)
  expect(commander.attacksLeft).toMatchObject({ left: 1, reach: false })
  commander.endTurn()
  await settled()
  expect(currentActor(session.snapshot.state.encounter!)).not.toBe('pell')
})
test('missiles collect their targets, and the last one sends the spell', async () => {
  const { session, commander } = await table('iselin', [{ hero: hero('wizard', 3), at: [3, 3] }, { monster: 'creature.ogre', at: [8, 3] }, { monster: 'creature.orc', at: [8, 7] }])
  const spell = commander.options!.spells.find((s) => s.spell === 'action.magic-missile')!
  // Two missiles at caster level 3.
  expect(spell.count).toBe(2)
  commander.arm({ kind: 'spell', spell: spell.spell, book: spell.book, level: spell.level })
  commander.click(at(8.5, 3.5, 'ogre'))
  expect(commander.chosen).toEqual(['ogre'])
  expect(commander.cancel()).toBe(true)
  commander.click(at(8.5, 3.5, 'ogre'))
  commander.click(at(8.5, 7.5, 'orc'))
  await settled()
  const { creatures } = session.snapshot.state
  expect(creatures['ogre']!.damage).toBeGreaterThan(1)
  expect(creatures['orc']!.damage).toBeGreaterThan(1)
  expect(commander.armed).toBeNull()
})
test('an area is shown before it is cast, with everyone inside', async () => {
  const { session, commander } = await table('iselin', [{ hero: hero('wizard', 5), at: [1, 5] }, { monster: 'creature.orc', at: [10, 4] }, { monster: 'creature.orc', at: [12, 6] }])
  const spell = commander.options!.spells.find((s) => s.spell === 'action.fireball')!
  commander.arm({ kind: 'spell', spell: spell.spell, book: spell.book, level: spell.level })
  commander.point(at(11.9, 5.1))
  const { squares, marked } = commander.overlays()
  expect([...squares!.area!]).toHaveLength(44)
  expect(marked).toEqual(['orc-1', 'orc-2'])
  expect(commander.hint()!.lines).toContain('Orc 1, Orc 2')
  commander.click(at(11.9, 5.1))
  await settled()
  expect(session.snapshot.log.map((l) => l.text).join('\n')).toContain('Iselin casts Fireball on Orc 1, Orc 2.')
})
test('pointing at a place where a script says no tells why, and nothing breaks', async () => {
  // Such as ground that is blessed: on bare stone there is nothing to bless.
  const picky = buildContent([CORE, rulesPack(loadDefinitions()), {
    name: 'picky', handlers: [defineActionHandler({ name: 'picky', doc: 'Says no.', run: (ctx) => ctx.refuse('nothing lies there') })],
    definitions: [
      { id: 'feature.picky', name: 'Picky', kind: 'class-feature', actions: ['action.picky'] },
      { id: 'action.picky', name: 'Picky', target: { kind: 'burst', range: 40, size: 10 }, handler: 'picky' },
    ].map((data) => ({ data, source: 'test' })),
  }])
  const { session, commander } = await table('brana', [{ hero: hero('fighter', 1), at: [3, 3] }, { monster: 'creature.orc', at: [9, 3] }], [], picky)
  session.put(change(session.snapshot.state, picky, (w) => { w.applyFeature('brana', 'feature.picky', { source: 'brana' }) }).state)
  commander.arm({ kind: 'action', action: 'action.picky' })
  commander.point(at(6.5, 5.5))
  expect(commander.hint()).toMatchObject({ title: 'Picky', problem: 'nothing lies there' })
})
test('nothing can be ordered for the AI', async () => {
  const { session, commander } = await table('brana', [{ hero: hero('fighter', 1), at: [3, 3] }, { monster: 'creature.orc', at: [9, 3] }])
  session.setReaction('brana', 'reaction.opportunity', { mode: 'always' })
  expect(commander.actor).toBe('brana')
  expect(commander.options).not.toBeNull()
  session.close()
})
test('a click on an enemy a few steps away walks up and strikes', async () => {
  const { session, commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.ogre', at: [7, 3] }, { monster: 'creature.orc', at: [3, 5] }])
  const hit = at(7.5, 3.5, 'ogre')
  const intent = commander.intent(hit)
  expect(intent).toMatchObject({ command: { type: 'move' }, then: { type: 'attack', target: 'ogre' } })
  commander.point(hit)
  // Leaving the first square is next to nobody: the orc stands two squares away.
  const hint = commander.hint()!
  expect(hint.title).toBe('Greatsword: Ogre')
  expect(hint.chance).toBeGreaterThan(0)
  expect(session.snapshot.state.pending).toBeNull()
  expect(hint.lines[0]).toMatch(/^Walks \d+ feet first$/)
  commander.setDefensive(false)
  // An ogre reaches ten feet, so it may strike before she stands beside it. The game asks.
  expect(hint).toMatchObject({ openings: ['ogre'], warning: 'Wants a second press' })
  commander.click(hit)
  await new Promise((resolve) => setTimeout(resolve, 420))
  expect(session.snapshot.state.encounter!.positions['brana']).toMatchObject({ x: 3, y: 3 })
  commander.click(hit)
  for (let i = 0; i < 5; i++) {
    await settled()
    if (session.snapshot.question) await session.reply('no')
  }
  expect(session.snapshot.log.some((l) => /^Brana .*Ogre \(Greatsword/.test(l.text))).toBe(true)
  // Twelve squares away nobody walks up and strikes.
  const far = await table('brana', [{ hero: hero('fighter', 3), at: [1, 1] }, { monster: 'creature.ogre', at: [13, 9] }])
  expect(far.commander.intent(at(13.5, 9.5, 'ogre'))).toEqual({ problem: 'out of reach' })
})
test('Cleave walks up like any other blow, because it is a standard action', async () => {
  const { session, commander } = await table('haldor', [{ hero: hero('two-handed-fighter', 3), at: [3, 3] }, { monster: 'creature.ghoul', at: [7, 3] }], [], aimed)
  const ghoul = at(7.5, 3.5, 'ghoul')
  commander.arm({ kind: 'action', action: 'action.cleaving-blow' })
  expect(commander.intent(ghoul)).toMatchObject({ command: { type: 'move' }, then: { type: 'use', action: 'action.cleaving-blow', targets: ['ghoul'] } })
  commander.point(ghoul)
  expect(commander.hint()).toMatchObject({ title: 'Cleave: Ghoul', lines: ['Walks 15 feet first'] })
  expect(commander.overlays()).toMatchObject({ marked: ['ghoul'], path: [{}, {}, {}] })
  commander.click(ghoul)
  await settled()
  expect(session.snapshot.log.map((l) => l.text)).toContain('Haldor uses Cleave on Ghoul.')
  expect(session.snapshot.notice).toBeNull()
})
describe('trip, disarm and bull rush walk up like any other blow', () => {
  const near = (): Omit<SceneCreature, 'key'>[] => [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [7, 3] }]
  test.each([['trip', 'Trip'], ['disarm', 'Disarm'], ['bull-rush', 'Bull rush']] as const)('%s', async (kind, title) => {
    const { session, commander } = await table('brana', near())
    const orc = at(7.5, 3.5, 'orc')
    commander.arm({ kind })
    expect(commander.targets()).toEqual(['orc'])
    expect(commander.intent(orc)).toMatchObject({ command: { type: 'move' }, then: { type: kind, target: 'orc' } })
    commander.point(orc)
    // Maneuver bonus 3 + 4 against the defense of an orc: 10, base attack 1, strength 3.
    expect(commander.hint()).toMatchObject({ title: `${title}: Orc`, chance: 70, lines: ['Walks 15 feet first', '+7 against CMD 14'] })
    expect(commander.overlays()).toMatchObject({ marked: ['orc'], path: [{}, {}, {}] })
    commander.setDefensive(false)
    commander.click(orc)
    for (let i = 0; i < 5; i++) {
      await settled()
      if (session.snapshot.question) await session.reply('no')
    }
    expect(session.snapshot.state.encounter!.positions['brana']).toMatchObject({ x: 6 })
    expect(session.snapshot.notice).toBeNull()
    expect(commander.armed).toBeNull()
    expect(commander.options!.turn).toMatchObject({ move: 0, standard: 0 })
  })
  test('a bull rush at somebody too far to walk to becomes a charge that pushes, with +2', async () => {
    const { session, commander } = await table('brana', [{ hero: hero('fighter', 3), at: [1, 3] }, { monster: 'creature.orc', at: [11, 3] }])
    const orc = at(11.5, 3.5, 'orc')
    commander.arm({ kind: 'bull-rush' })
    expect(commander.targets()).toEqual(['orc'])
    expect(commander.intent(orc)).toEqual({ command: { type: 'charge', actor: 'brana', target: 'orc', push: true } })
    commander.point(orc)
    expect(commander.hint()).toMatchObject({ title: 'Charge and push: Orc', chance: 80, lines: ['+9 against CMD 14', '-2 to AC until the next turn'] })
    commander.click(orc)
    for (let i = 0; i < 5; i++) {
      await settled()
      if (session.snapshot.question) await session.reply('no')
    }
    expect(session.snapshot.state.encounter!.positions['brana']!.x).toBe(10)
  })
  test('too far away, or without a move action, it says why', async () => {
    const far = await table('brana', [{ hero: hero('fighter', 3), at: [1, 1] }, { monster: 'creature.orc', at: [13, 9] }])
    far.commander.arm({ kind: 'trip' })
    expect(far.commander.intent(at(13.5, 9.5, 'orc'))).toEqual({ problem: 'out of reach' })
    const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [9, 3] }])
    commander.click(at(5.5, 3.5))
    await settled()
    commander.arm({ kind: 'bull-rush' })
    expect(commander.intent(at(9.5, 3.5, 'orc'))).toEqual({ problem: 'out of reach, and no move action is left' })
  })
  test('nobody walks to somebody with whom it cannot work', async () => {
    const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.wolf', at: [7, 3] }])
    commander.arm({ kind: 'disarm' })
    expect(commander.intent(at(7.5, 3.5, 'wolf'))).toEqual({ problem: 'holds nothing' })
  })
  test('somebody a few steps away is offered beside the one in reach', async () => {
    const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.wolf', at: [4, 3] }, { monster: 'creature.orc', at: [3, 7] }, { monster: 'creature.ogre', at: [13, 9] }])
    commander.arm({ kind: 'trip' })
    expect(commander.targets()).toEqual(['wolf', 'orc'])
  })
})
test('somebody who walks first can still cleave whom they reach', async () => {
  const { session, commander } = await table('haldor', [{ hero: hero('two-handed-fighter', 3), at: [3, 3] }, { monster: 'creature.ghoul', at: [7, 3] }], [], aimed)
  commander.click(at(6.5, 3.5))
  await settled()
  commander.arm({ kind: 'action', action: 'action.cleaving-blow' })
  commander.click(at(7.5, 3.5, 'ghoul'))
  await settled()
  expect(session.snapshot.log.map((l) => l.text)).toContain('Haldor uses Cleave on Ghoul.')
})
test('whoever has moved and is still too far away does not walk on with the action the blow needs', async () => {
  const { session, commander } = await table('haldor', [{ hero: hero('two-handed-fighter', 3), at: [3, 3] }, { monster: 'creature.ghoul', at: [9, 3] }], [], aimed)
  const ghoul = at(9.5, 3.5, 'ghoul')
  commander.click(at(5.5, 3.5))
  await settled()
  const problem = { problem: 'out of reach, and no move action is left' }
  expect(commander.intent(ghoul)).toEqual(problem)
  commander.arm({ kind: 'action', action: 'action.cleaving-blow' })
  expect(commander.intent(ghoul)).toEqual(problem)
  commander.click(ghoul)
  await settled()
  expect(commander.options!.turn.standard).toBe(1)
  expect(session.snapshot.notice).toBeNull()
})
test('without a mouse an enemy on high ground is found, and struck, also by whoever does not know how high it is', async () => {
  const { session } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [4, 3] }])
  const state = structuredClone(session.snapshot.state)
  const { map } = state.encounter!
  map.heights = Object.fromEntries(Array.from({ length: map.width * map.height }, (_, i) => [`${i % map.width},${Math.floor(i / map.width)}`, 10]))
  const commander = new Commander(new Session(content, quiet, { scene: session.scene, ids: session.ids, state }))
  const hit = commander.hitAt({ x: 4.5, y: 3.5 })
  expect(hit).toMatchObject({ actor: 'orc', point: { x: 4.5, y: 3.5, height: 10 } })
  expect(commander.intent(hit)).toMatchObject({ command: { type: 'attack', target: 'orc' } })
})
test('difficult ground on the way is named, because it costs more than the distance', async () => {
  // The whole column is rough, so there is no way around it: three squares are 15 feet and cost 20.
  const { commander } = await table('brana', [{ hero: hero('fighter', 1), at: [3, 3] }, { monster: 'creature.wolf', at: [14, 9] }], Array.from({ length: 12 }, (_, y) => `5,${y}`))
  commander.point(at(6.5, 3.5))
  expect(commander.hint()).toMatchObject({ title: 'Move 15 feet', lines: ['Difficult ground: takes 20 feet of movement'] })
  commander.point(at(4.5, 5.5))
  expect(commander.hint()).toMatchObject({ title: 'Move 10 feet', lines: [] })
})
test('without a mouse: what stands on a place, and who can be aimed at, the nearest first', async () => {
  const { commander } = await table('iselin', [{ hero: hero('wizard', 3), at: [3, 3] }, { hero: hero('fighter', 3), at: [2, 3] }, { monster: 'creature.orc', at: [12, 7] }, { monster: 'creature.ogre', at: [8, 3] }])
  // The ogre is large: two by two squares.
  expect(commander.hitAt({ x: 9.6, y: 4.2 })).toMatchObject({ actor: 'ogre', square: { x: 9, y: 4 }, point: { x: 9.6, y: 4.2 } })
  expect(commander.hitAt({ x: 6.5, y: 3.5 }).actor).toBeNull()
  expect(commander.hitAt({ x: 99, y: 3.5 }).square).toBeNull()
  expect(commander.middleOf('ogre')).toEqual({ x: 9, y: 4 })
  expect(commander.targets()).toEqual(['ogre', 'orc'])
  const spell = commander.options!.spells.find((s) => s.spell === 'action.magic-missile')!
  commander.arm({ kind: 'spell', spell: spell.spell, book: spell.book, level: spell.level })
  // The missiles could hit the caster too, but nobody wants to be offered that.
  expect(commander.targets()).toEqual(['ogre', 'orc'])
  expect(commander.aimsAtCorner()).toBe(false)
})
test('something hidden shows on the ground only once it is found', async () => {
  const { session } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [12, 3] }])
  const door = { id: 'door', name: 'Secret door', text: 'It creaks.', at: { x: 5, y: 5, layer: 0 }, side: 'heroes', skill: 'perception', dc: 90, range: 30 }
  const show = async (found: boolean) => {
    const { state } = change(session.snapshot.state, content, (w) => { hide(w, door); if (found) reveal(w, 'door', 'brana') })
    const commander = new Commander(new Session(content, quiet, { scene: SceneSchema.parse({ name: 'T', size: [16, 12] }), ids: {}, state }))
    commander.point(at(5.5, 5.5))
    return { squares: [...commander.overlays().squares!.found!], title: commander.hint()?.title }
  }
  expect(await show(false)).toEqual({ squares: [], title: 'Move 15 feet' })
  expect(await show(true)).toEqual({ squares: ['5,5'], title: 'Secret door' })
})
test('what is found glows in the middle of its square, a trap in another color', async () => {
  const { session } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [9, 3] }])
  const found = (zones: object) => cuesFor([{ seq: 1, type: 'found', who: 'brana', secret: 'door', name: 'Secret door', at: { x: 5, y: 7, layer: 0 }, check: null }], { ...session.snapshot.state, zones } as never, content).flat().find((cue) => cue.type === 'gleam')
  expect(found({})).toMatchObject({ who: 'brana', at: { x: 5.5, y: 7.5 }, color: '#ffd98a' })
  expect(found({ door: { trap: {} } })).toMatchObject({ color: '#ff6a3c' })
})
test('the hint shows the die in its colors, for every kind of roll', async () => {
  const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [4, 3] }])
  commander.point(at(4.5, 3.5, 'orc'))
  // +9 against AC 13 needs a 4; a greatsword threatens from 19 on.
  const coats = commander.hint()!.coats!
  expect(coats.at(-1)!.faces).toBe('mmm' + 'h'.repeat(15) + 'cc')
  // Bare it needs a 13. Then come base attack 3, strength 4, focus 1 and the enhancement 1.
  expect(coats[0]!.faces.indexOf('h')).toBe(12)
  expect(coats.map((c) => c.value).sort()).toEqual([0, 1, 1, 3, 4])
  // Maneuver bonus 3 + 4 against the defense of an orc: 10, base attack 1, strength 3.
  commander.arm({ kind: 'trip' })
  commander.point(at(4.5, 3.5, 'orc'))
  expect(commander.hint()).toMatchObject({ title: 'Trip: Orc', chance: 70, lines: ['+7 against CMD 14'] })
})
test('a ray knows its chance too', async () => {
  const { commander } = await table('iselin', [{ hero: hero('wizard', 3), at: [3, 3] }, { monster: 'creature.orc', at: [8, 3] }])
  const ray = commander.kitOf('iselin').find((a) => a.name === 'Ray of Frost')!
  commander.use(ray.shortcut)
  commander.point(at(8.5, 3.5, 'orc'))
  const hint = commander.hint()!
  const bonus = hint.sums[0]!.parts.filter((p) => p.counts).reduce((sum, p) => sum + p.value, 0)
  // An orc without its armor has a touch AC of 10.
  expect(hint.lines).toContain(`Touch attack +${bonus} against AC 10`)
  expect(hint.chance).toBe(Math.min(95, (21 - (10 - bonus)) * 5))
})
test('what always arrives says 100 percent, in the hint, over the heads and in the dry run', async () => {
  const { commander } = await table('iselin', [{ hero: hero('wizard', 3), at: [3, 3] }, { monster: 'creature.orc', at: [9, 3] }])
  const missile = commander.kitOf('iselin').find((a) => a.name === 'Magic Missile')!
  commander.pointAt('orc')
  expect(commander.tryOut(missile)).toMatchObject({ chance: 100, lines: expect.arrayContaining(['Strikes without a roll']) })
  commander.use(missile.shortcut)
  commander.point(at(9.5, 3.5, 'orc'))
  expect(commander.hint()).toMatchObject({ chance: 100 })
  expect(commander.hint()!.coats).toBeUndefined()
  expect(commander.overlays().notes).toMatchObject({ orc: { text: '100%' } })
})
test('what needs no roll of its own claims no certainty where something else can stop it', async () => {
  const { session, commander } = await table('iselin', [{ hero: hero('wizard', 3), at: [3, 3] }, { monster: 'creature.orc', at: [9, 3] }])
  const missile = commander.kitOf('iselin').find((a) => a.name === 'Magic Missile')!
  const chance = () => commander.tryOut(missile)!.chance
  commander.pointAt('orc')
  const before = session.snapshot.state
  // Caster level 3 against spell resistance 15: a 12 is needed, that is 9 of 20 sides.
  session.put(change(before, content, (w) => { w.applyFeature('orc', 'feature.spell-resistance-15', { source: 'orc' }) }).state)
  expect(chance()).toBe(45)
  // The spell Shield stops the missiles, whatever the dice say.
  session.put(change(before, content, (w) => { w.applyFeature('orc', 'feature.shield', { source: 'orc' }) }).state)
  expect(commander.tryOut(missile)!.lines).toContain('Immune: magic-missile')
  expect(chance()).toBeUndefined()
  // Cast defensively it can be lost: DC 15 + 2 x 1 against caster level and Intelligence. Neither 1 nor 20 is special.
  session.put(before)
  commander.setDefensive(true)
  const bonus = look(before, content, (w) => w.stat('iselin', 'concentration', { casterLevel: 3, ability: 'int', tags: ['defensive'] })).total
  expect(bonus).toBeGreaterThan(3)
  expect(chance()).toBe((21 + bonus - 17) * 5)
})
test('a save, or a script that does not say so, is never certain', async () => {
  const { commander } = await table('dagna', CRYPT)
  const dry = (name: string, id: string) => { commander.pointAt(id); return commander.hint() && commander.tryOut(commander.kitOf('dagna').find((a) => a.name === name)!) }
  expect(dry('Cure Light Wounds', 'skeleton')!.chance).toBe(55)
  armed(commander, 'dagna', 'Cure Light Wounds')
  commander.point(at(5.5, 6.5, 'brana'))
  // A friend does not resist it.
  expect(commander.hint()).toMatchObject({ chance: 100 })
})
test('a scroll is aimed like a spell, and says how likely it is to work', async () => {
  const iselin = hero('wizard', 1)
  const { session, commander } = await table('iselin', [{ hero: { ...iselin, equipment: [...iselin.equipment!, { item: 'item.scroll-of-fireball' }] }, at: [3, 3] }, { monster: 'creature.orc', at: [12, 3] }])
  commander.arm({ kind: 'device', base: 'item.scroll-of-fireball' })
  commander.point(at(12.5, 3.5, 'orc'))
  expect(commander.hint()!.lines ?? commander.hint()).toContain('80% to make it work')
  expect(commander.intent(at(12.5, 3.5, 'orc'))).toMatchObject({ command: { type: 'use-item', actor: 'iselin' } })
  commander.click(at(12.5, 3.5, 'orc'))
  await settled()
  expect(session.snapshot.log.map((l) => l.text).join('\n')).toMatch(/Scroll of Fireball (used up|stays silent)/)
})

const armed = (commander: Commander, who: string, name: string) => { const ability = commander.kitOf(who).find((a) => a.name === name)!; commander.use(ability.shortcut); return ability }
const CRYPT: Omit<SceneCreature, 'key'>[] = [{ hero: hero('cleric', 3), at: [5, 5] }, { hero: hero('fighter', 3), at: [5, 6] }, { monster: 'creature.skeleton', at: [6, 5] }, { monster: 'creature.orc', at: [4, 4] }]
test('healing is offered to friends and to the undead it burns, and the free pointer reaches the others too', async () => {
  const { session, commander } = await table('dagna', CRYPT)
  armed(commander, 'dagna', 'Cure Light Wounds')
  expect([...commander.targets()].sort()).toEqual(['brana', 'dagna', 'skeleton'])
  expect([...commander.reachable()].sort()).toEqual(['brana', 'dagna', 'orc', 'skeleton'])
  // Nobody is wounded, so aiming begins at the skeleton.
  expect(commander.aimsFirst()).toEqual(commander.middleOf('skeleton'))
  commander.point(at(6.5, 5.5, 'skeleton'))
  const hint = commander.hint()!
  expect(hint.lines).toContain('Harms Skeleton: positive energy')
  expect(hint.warning).toBeUndefined()
  // DC 10 + 1 + 3: a dwarf with 15 + 2 in Wisdom. A skeleton has Will +2 and so fails with 11 or less.
  expect(hint.chance).toBe(55)
  expect(hint.coats!.at(-1)!.faces).toBe('h'.repeat(11) + 'm'.repeat(9))
  commander.point(at(4.5, 4.5, 'orc'))
  expect(commander.hint()!.warning).toBe('This helps Orc!')
  commander.cancel()
  session.put(change(session.snapshot.state, content, (w) => { w.damage({ target: 'brana', source: 'orc', parts: [{ amount: 9, type: 'slashing', label: 'test' }] }) }).state)
  armed(commander, 'dagna', 'Cure Light Wounds')
  expect(commander.aimsFirst()).toEqual(commander.middleOf('brana'))
})
test('what harms can be aimed at a friend, but nobody is offered that, and it is said', async () => {
  const { commander } = await table('iselin', [{ hero: hero('wizard', 3), at: [3, 3] }, { hero: hero('fighter', 3), at: [2, 3] }, { monster: 'creature.orc', at: [14, 9] }])
  armed(commander, 'iselin', 'Ray of Frost')
  // Out of range, but nobody is offered a friend instead.
  expect(commander.targets()).toEqual(['orc'])
  expect(commander.reachable()).toContain('brana')
  commander.point(at(2.5, 3.5, 'brana'))
  expect(commander.hint()!.warning).toBe('Brana is one of yours!')
  expect(commander.intent(at(2.5, 3.5, 'brana'))).toHaveProperty('command')
})
test('a dry run tells how a skill would do against whoever one has in mind, and arms nothing', async () => {
  const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [4, 3] }, { monster: 'creature.orc', at: [14, 9] }])
  const blow = commander.kitOf('brana').find((a) => a.shortcut.kind === 'attack')!
  expect(commander.tryOut(blow)).toBeNull()
  commander.point(at(4.5, 3.5, 'orc-1'))
  commander.point(null)
  expect(commander.eyed).toBe('orc-1')
  // +9 against AC 13, as in the hint of a real blow.
  expect(commander.tryOut(blow)).toMatchObject({ chance: 85 })
  expect([commander.armed, commander.hit]).toEqual([null, null])
  // Too far away now, but the number is there all the same.
  commander.eye('orc-2')
  expect(commander.tryOut(blow)).toMatchObject({ chance: 85, problem: 'out of reach, but a charge would do it' })
  // Aiming begins at the one who was meant, not at the nearest.
  commander.use(blow.shortcut)
  expect(commander.aimsFirst()).toEqual(commander.middleOf('orc-2'))
})
test('pointing at somebody is harmless while nobody has an order to give, and an enemy is kept in mind', async () => {
  const cast: Omit<SceneCreature, 'key'>[] = [{ hero: hero('fighter', 3), at: [3, 3] }, { hero: hero('rogue', 3), at: [3, 6] }, { monster: 'creature.orc', at: [8, 3] }]
  // While a walk plays.
  const { session, commander } = await table('brana', cast)
  const walk = session.order({ type: 'move', actor: 'brana', path: [{ x: 3, y: 4, layer: 0 }] })
  expect(commander.actor).toBeNull()
  for (const own of ['brana', 'pell']) commander.pointAt(own)
  expect(commander.eyed).toBeNull()
  commander.pointAt('orc')
  expect(commander.eyed).toBe('orc')
  // The picture lags behind the rules: whoever is still seen may be gone already.
  commander.point(at(9.5, 9.5, 'gone'))
  expect(commander.eyed).toBe('orc')
  await walk
  // While an enemy has the turn.
  const theirs = await table('orc', cast)
  theirs.session.put(change(theirs.session.snapshot.state, content, (w) => { w.creature('orc').controller = 'ai' }).state)
  expect(theirs.commander.actor).toBeNull()
  theirs.commander.pointAt('pell')
  expect(theirs.commander.eyed).toBeNull()
  theirs.commander.pointAt('orc')
  expect(theirs.commander.eyed).toBe('orc')
  theirs.session.close()
})
test('a charge knows its chance: two better than the blow', async () => {
  const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [8, 3] }])
  commander.arm({ kind: 'charge' })
  commander.point(at(8.5, 3.5, 'orc'))
  expect(commander.hint()).toMatchObject({ title: 'Charge: Orc', chance: 95 })
})
const works = (text: string, fate = text === '100%' ? 'sure' : 'maybe') => ({ text, fate })
/** On whom it works as the player wants it. */
const wanted = (commander: Commander) => Object.entries(commander.overlays().notes ?? {}).filter(([, it]) => it.fate && it.fate !== 'cold' && !it.bad).map(([id]) => id)
test('whoever can be charged stands on green before anybody is pointed at, with their chance and the run', async () => {
  const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [1, 5] }, { monster: 'creature.orc', at: [7, 5] }, { monster: 'creature.orc', at: [3, 9] }, { monster: 'creature.wolf', at: [15, 11] }])
  expect(commander.overlays().notes).toBeUndefined()
  commander.arm({ kind: 'charge' })
  const shown = commander.overlays()
  // The wolf is too far away: nothing over its head, because there are others.
  expect(wanted(commander)).toEqual(['orc-1', 'orc-2'])
  expect(shown.notes).toEqual({ 'orc-1': works('95%'), 'orc-2': works('95%') })
  expect(shown.runs).toMatchObject([{ from: { x: 1.5, y: 5.5 }, to: { x: 6.5 }, risky: false, faint: true }, { faint: true }])
  // The one that is pointed at stands out, with every square of the way.
  commander.pointAt('orc-1')
  const pointed = commander.overlays()
  expect(pointed.runs!.map((r) => r.faint)).toEqual([false, true])
  expect(pointed.path).toHaveLength(5)
  expect([...pointed.squares!.hover!]).toHaveLength(1)
  expect(wanted(commander)).toEqual(['orc-1', 'orc-2'])
  commander.pointAt('wolf')
  expect(commander.hint()!.problem).toMatch(/^too far to charge: \d+ feet, and 60 are possible$/)
})
/** Where the overlay says that a skill goes, as a question about one square. */
const shownRange = (commander: Commander) => { const all = new Set(commander.overlays().squares!.range ?? []); return Object.assign((x: number, y: number) => all.has(`${x},${y}`), { size: all.size }) }
test('a spell with a range shows how far it goes, and stops at walls', async () => {
  const { session, commander } = await table('iselin', [{ hero: hero('wizard', 3), at: [1, 5] }, { monster: 'creature.orc', at: [14, 10] }])
  expect(shownRange(commander).size).toBe(0)
  const ray = commander.options!.spells.find((s) => s.spell === 'action.ray-of-frost')!
  const armed = { kind: 'spell', spell: ray.spell, book: ray.book, level: ray.level } as const
  commander.arm(armed)
  // Close range at caster level 3: 25 feet and 5 more for two levels. Every second diagonal counts twice.
  const goes = shownRange(commander)
  expect([goes(7, 5), goes(8, 5), goes(5, 9), goes(6, 10)]).toEqual([true, false, true, false])
  // Nobody is there: it is the same whoever is pointed at.
  commander.pointAt('orc')
  expect(shownRange(commander).size).toBe(goes.size)
  commander.arm(null)
  expect(shownRange(commander).size).toBe(0)
  // Looking at it in the bar is enough.
  commander.looksAt = () => commander.kitOf('iselin').find((it) => it.shortcut.kind === 'spell' && it.shortcut.spell === ray.spell)!
  expect(shownRange(commander).size).toBe(goes.size)
  commander.looksAt = () => null
  const { state } = session.snapshot
  session.put({ ...state, encounter: { ...state.encounter!, map: { ...state.encounter!.map, walls: Array.from({ length: 12 }, (_, y) => `4,${y}`) } } })
  commander.arm(armed)
  const walled = shownRange(commander)
  expect([walled(3, 5), walled(4, 5), walled(5, 5)]).toEqual([true, false, false])
})
test('the squares in range are those where the rules let somebody be a target', async () => {
  const { session, commander } = await table('iselin', [{ hero: hero('wizard', 3), at: [6, 5] }, { monster: 'creature.orc', at: [14, 10] }])
  const { state } = session.snapshot
  const walls = ['8,3', '8,4', '8,5', '4,7', '5,7', '3,2']
  session.put({ ...state, encounter: { ...state.encounter!, map: { ...state.encounter!.map, walls } } })
  const ray = commander.options!.spells.find((s) => s.spell === 'action.ray-of-frost')!
  commander.arm({ kind: 'spell', spell: ray.spell, book: ray.book, level: ray.level })
  const goes = shownRange(commander)
  const now = session.snapshot.state
  for (let x = 0; x < 16; x++) for (let y = 0; y < 12; y++) {
    if (walls.includes(`${x},${y}`) || (x === 6 && y === 5)) continue
    const there = { ...now, encounter: { ...now.encounter!, positions: { ...now.encounter!.positions, orc: { x, y, layer: 0 } } } }
    const problem = look(there, content, (w) => targetProblem(w, { actor: 'iselin', action: content.action(ray.spell), casterLevel: ray.casterLevel }, 'orc'))
    expect([x, y, goes(x, y)]).toEqual([x, y, problem === null])
  }
})
test('a blade shows how far it reaches: from here, or from where one walks first', async () => {
  const { commander } = await table('haldor', [{ hero: hero('two-handed-fighter', 3), at: [3, 3] }, { monster: 'creature.ghoul', at: [7, 3] }], [], aimed)
  commander.arm({ kind: 'action', action: 'action.cleaving-blow' })
  expect([...commander.overlays().squares!.range!].sort()).toEqual(['2,2', '2,3', '2,4', '3,2', '3,3', '3,4', '4,2', '4,3', '4,4'])
  commander.pointAt('ghoul')
  const goes = shownRange(commander)
  expect([goes.size, goes(7, 3), goes(3, 3)]).toEqual([9, true, false])
  commander.arm({ kind: 'trip' })
  expect(shownRange(commander).size).toBe(9)
})
test('what reaches the whole map, or stays with whoever does it, shows no range', async () => {
  const { commander } = await table('iselin', [{ hero: hero('wizard', 5), at: [1, 5] }, { monster: 'creature.orc', at: [10, 4] }])
  const fireball = commander.options!.spells.find((s) => s.spell === 'action.fireball')!
  commander.arm({ kind: 'spell', spell: fireball.spell, book: fireball.book, level: fireball.level })
  expect(shownRange(commander).size).toBe(0)
  commander.arm({ kind: 'charge' })
  expect(shownRange(commander).size).toBe(0)
})
test('a charge that lets somebody strike on the way says so beforehand', async () => {
  const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [1, 5] }, { monster: 'creature.orc', at: [7, 5] }, { monster: 'creature.wolf', at: [3, 6] }])
  commander.arm({ kind: 'charge' })
  expect(commander.overlays()).toMatchObject({ notes: { orc: works('95% !') }, runs: [{ risky: true }] })
  commander.pointAt('orc')
  expect(commander.overlays().risky!.length).toBeGreaterThan(0)
  expect(commander.openingWords(commander.hint()!.openings!)).toBe('Wolf may strike first')
  expect(commander.overlays().notes!['wolf']!.text).toBe('Strikes first')
})
test('whoever shoots beside an enemy is told who would strike first, and so is whoever drinks there', async () => {
  const { commander } = await table('brana', [{ hero: { ...hero('fighter', 3), equipment: [{ item: 'item.shortbow' }, { item: 'item.potion-of-cure-light-wounds' }] }, at: [5, 5] }, { monster: 'creature.orc', at: [6, 5] }, { monster: 'creature.wolf', at: [12, 5] }])
  commander.pointAt('wolf')
  expect(commander.hint()!.openings).toEqual(['orc'])
  const potion = commander.kitOf('brana').find((a) => a.shortcut.kind === 'potion')!
  expect(commander.openingsOfUsing(potion)).toEqual(['orc'])
})
test('with nobody to charge it can still be chosen, and everybody says why: who is in the way, on red', async () => {
  // The hero stands in a corridor, and a friend stands in the only way.
  const walls = Array.from({ length: 16 }, (_, x) => [`${x},4`, `${x},6`]).flat()
  const { session, commander } = await table('brana', [{ hero: hero('fighter', 3), at: [1, 5] }, { hero: hero('rogue', 3), at: [4, 5] }, { monster: 'creature.orc', at: [7, 5] }])
  const { state } = session.snapshot
  session.put({ ...state, encounter: { ...state.encounter!, map: { ...state.encounter!.map, walls } } })
  const friend = Object.values(state.creatures).find((c) => c.side === 'heroes' && c.id !== 'brana')!
  const ability = commander.kitOf('brana').find((a) => a.shortcut.kind === 'charge')!
  expect(ability).toMatchObject({ problem: null, nobody: 'nobody in reach of it from here' })
  expect(commander.use(ability.shortcut)).toBeNull()
  const why = `${friend.name} is in the way`
  expect(commander.overlays()).toMatchObject({ notes: { orc: { text: why } }, runs: [] })
  commander.pointAt('orc')
  expect(commander.hint()!.problem).toBe(why)
  expect(commander.overlays()).toMatchObject({ squares: { blocked: ['4,5'] }, runs: [{ shut: true, faint: false }] })
})
test('difficult ground and too short a way are named as what spoils a charge', async () => {
  const rough = await table('brana', [{ hero: hero('fighter', 3), at: [1, 5] }, { monster: 'creature.orc', at: [7, 5] }], Array.from({ length: 12 }, (_, y) => `4,${y}`))
  rough.commander.arm({ kind: 'charge' })
  rough.commander.pointAt('orc')
  expect(rough.commander.hint()!.problem).toBe('difficult ground in the way')
  const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [1, 5] }, { monster: 'creature.orc', at: [3, 5] }])
  commander.arm({ kind: 'charge' })
  expect(commander.overlays().notes).toEqual({ orc: { text: 'too close to charge' } })
})
test('to look at a skill in the bar is enough to see on whom it works', async () => {
  const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [1, 5] }, { monster: 'creature.orc', at: [7, 5] }, { monster: 'creature.wolf', at: [15, 11] }])
  const desk = new Desk(commander)
  const slot = desk.bar('brana').findIndex((it) => it !== null && 'kind' in it && it.kind === 'charge')
  expect(slot).toBeGreaterThanOrEqual(0)
  desk.lookAt({ slot })
  expect(commander.overlays()).toMatchObject({ notes: { orc: works('95%') } })
  expect(commander.armed).toBeNull()
  desk.lookAt(null)
  expect(commander.overlays().notes).toBeUndefined()
  // The light of a controller does the same.
  desk.enterBar({ slot })
  expect(commander.overlays()).toMatchObject({ notes: { orc: works('95%') } })
})
test('a mouse that only rests on the bar hides no squares once somebody else has the turn', async () => {
  const { session, commander } = await table('brana', [{ hero: hero('fighter', 3), at: [1, 5] }, { hero: hero('rogue', 3), at: [4, 5] }, { monster: 'creature.orc', at: [15, 11] }])
  const desk = new Desk(commander)
  session.subscribe(() => desk.follow())
  const reach = () => [...(commander.overlays().squares!.reach ?? [])].length
  const slot = desk.bar('brana').findIndex((it) => it !== null && 'kind' in it && it.kind === 'charge')
  desk.lookAt({ slot })
  expect(reach()).toBe(0)
  const friend = Object.values(session.snapshot.state.creatures).find((c) => c.side === 'heroes' && c.id !== 'brana')!.id
  const { state } = session.snapshot
  const { encounter } = state
  session.put({ ...state, encounter: { ...encounter!, current: encounter!.order.findIndex((it) => it.creature === friend), turns: { ...encounter!.turns, [friend]: { ...encounter!.turns['brana']! } } } })
  expect([commander.actor, desk.selected, desk.over]).toEqual([friend, friend, null])
  expect(reach()).toBeGreaterThan(0)
})
test('squares are yellow where no action is left: walked too far, already used, or only one to begin with', async () => {
  const { session, commander } = await table('brana', [{ hero: hero('fighter', 3), at: [4, 5] }, { monster: 'creature.orc', at: [15, 11] }])
  const seen = (turn: { standard: number; move: number; attacks?: unknown[] }) => {
    const { state } = session.snapshot
    const { encounter } = state
    session.put({ ...state, encounter: { ...encounter!, turns: { ...encounter!.turns, brana: { ...encounter!.turns['brana']!, attacks: [], ...turn } as never } } })
    const { reach, far } = commander.overlays().squares!
    // Two squares away is a walk, one is a 5-foot step.
    return { walk: [...far!].includes('6,5') ? 'yellow' : [...reach!].includes('6,5') ? 'blue' : null, step: [...far!].includes('5,5') ? 'yellow' : [...reach!].includes('5,5') ? 'blue' : null, both: new Set([...reach!].length ? ['blue'] : []).size + ([...far!].length ? 1 : 0) }
  }
  expect(seen({ standard: 1, move: 1 })).toEqual({ walk: 'blue', step: 'blue', both: 2 })
  // The surprise round: one action, and the walk is it. A step costs none.
  expect(seen({ standard: 1, move: 0 })).toMatchObject({ walk: 'yellow', step: 'blue' })
  // The blow has fallen, and the move is left.
  expect(seen({ standard: 0, move: 1 })).toEqual({ walk: 'yellow', step: 'yellow', both: 1 })
  // Between two blows of a full attack a step takes nothing away.
  expect(seen({ standard: 0, move: 1, attacks: [{ weapon: commander.options!.attacks[0]!.weapon, label: 'second attack', penalty: 0, offHand: false }] })).toMatchObject({ walk: 'yellow', step: 'blue' })
  session.put({ ...session.snapshot.state })
  seen({ standard: 1, move: 1 })
  commander.arm({ kind: 'withdraw' })
  expect([...commander.overlays().squares!.reach!]).toEqual([])
})
test('Cleave is green only where it can go on to a second one, also after walking there', async () => {
  const { commander } = await table('haldor', [{ hero: hero('two-handed-fighter', 3), at: [3, 3] }, { monster: 'creature.ghoul', at: [4, 3] }, { monster: 'creature.ghoul', at: [4, 4] }, { monster: 'creature.wolf', at: [3, 1] }], [], aimed)
  commander.arm({ kind: 'action', action: 'action.cleaving-blow' })
  expect(wanted(commander)).toEqual(['ghoul-1', 'ghoul-2'])
  // It is still a blow against the wolf, and one is told what is missing.
  commander.pointAt('wolf')
  expect(commander.intent(commander.hit)).toHaveProperty('command')
  expect(commander.hint()!.warning).toBe('Only a part of it works: nobody beside them to go on to')
  const far = await table('haldor', [{ hero: hero('two-handed-fighter', 3), at: [2, 3] }, { monster: 'creature.ghoul', at: [6, 3] }, { monster: 'creature.ghoul', at: [6, 4] }, { monster: 'creature.wolf', at: [2, 7] }], [], aimed)
  far.commander.arm({ kind: 'action', action: 'action.cleaving-blow' })
  expect(wanted(far.commander)).toEqual(['ghoul-1', 'ghoul-2'])
})
test('with Cleave switched on a plain attack says that it goes on, where it can, and does it', async () => {
  const { session, commander } = await table('haldor', [{ hero: hero('two-handed-fighter', 3), at: [3, 3] }, { monster: 'creature.ghoul', at: [4, 3] }, { monster: 'creature.ghoul', at: [4, 4] }, { monster: 'creature.wolf', at: [2, 2] }])
  const goesOn = (who: string) => { commander.pointAt(who); return commander.hint()!.lines.some((l) => l.startsWith('Cleave: ')) }
  expect(['ghoul-1', 'wolf'].map(goesOn)).toEqual([false, false])
  await session.order({ type: 'use', actor: 'haldor', action: 'action.cleave', lasts: 'locked' })
  expect(['ghoul-1', 'wolf'].map(goesOn)).toEqual([true, false])
  expect(commander.hint()!.title).toBe('Greataxe: Wolf')
  commander.pointAt('ghoul-1')
  commander.click(commander.hit)
  await settled()
  expect(session.snapshot.log.map((l) => l.text)).toContain('Haldor uses Cleave on Ghoul 1.')
})
test('a trip shows whom it reaches too, without a run', async () => {
  const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [4, 3] }, { monster: 'creature.wolf', at: [12, 9] }])
  commander.arm({ kind: 'trip' })
  const { notes, runs } = commander.overlays()
  expect(Object.keys(notes!)).toEqual(['orc'])
  expect(runs).toBeUndefined()
})
test('a fireball begins where it catches the most enemies and no friend, around the one who is meant', async () => {
  const { commander } = await table('iselin', [{ hero: hero('wizard', 5), at: [1, 5] }, { hero: hero('fighter', 3), at: [6, 1] }, { monster: 'creature.orc', at: [10, 8] }, { monster: 'creature.orc', at: [12, 8] }, { monster: 'creature.ogre', at: [7, 1] }])
  armed(commander, 'iselin', 'Fireball')
  commander.point(commander.hitAt(commander.aimsFirst()!))
  expect(commander.overlays().marked).toHaveLength(2)
  expect(commander.overlays().marked).not.toContain('brana')
  expect(commander.hint()!.warning).toBeUndefined()
  commander.cancel()
  commander.eye('orc-2')
  armed(commander, 'iselin', 'Fireball')
  commander.point(commander.hitAt(commander.aimsFirst()!))
  expect(commander.overlays().marked).toEqual(['orc-1', 'orc-2'])
})
test('from left to right as the camera sees them', async () => {
  const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [5, 5] }, { monster: 'creature.orc', at: [9, 5] }, { monster: 'creature.wolf', at: [2, 5] }, { monster: 'creature.goblin', at: [6, 5] }])
  expect(commander.targetsAcross((it) => it.x)).toEqual(['wolf', 'goblin', 'orc'])
  expect(commander.targetsAcross((it) => -it.x)).toEqual(['orc', 'goblin', 'wolf'])
})
test('a step into fire says what it costs and wants a second press, and a quick double click is not one', async () => {
  const { session, commander } = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { monster: 'creature.orc', at: [12, 9] }])
  session.put(change(session.snapshot.state, content, (w) => { w.ground.lay('ground.fire', ['3,5', '4,5']) }).state)
  const fire = at(3.5, 5.5)
  commander.point(fire)
  // Fire: 1d6, 4 on average.
  expect(commander.hint()!.warning).toBe('Leads through Fire. About 4 fire damage to Brana. Wants a second press')
  expect(commander.overlays().squares!.through).toEqual(expect.arrayContaining(['3,5', '4,5']))
  // Behind it there is a way around.
  expect(commander.overlays().squares!.through).not.toContain('3,6')
  const before = session.snapshot.state
  commander.click(fire)
  commander.click(fire)
  await settled()
  expect(session.snapshot.state).toBe(before)
  expect(commander.hint()!.warning).toContain('The same once more does it')
  await new Promise((resolve) => setTimeout(resolve, 420))
  commander.click(fire)
  await settled()
  expect(session.snapshot.state.encounter!.positions['brana']).toMatchObject({ x: 3, y: 5 })
  expect(session.snapshot.state.creatures['brana']!.damage).toBeGreaterThan(0)
})
test('a spell says what it makes of the ground, and warns of what that does to friends', async () => {
  const { session, commander } = await table('iselin', [{ hero: hero('wizard', 5), at: [1, 3] }, { hero: hero('fighter', 5), at: [11, 4] }, { monster: 'creature.ogre', at: [9, 3] }])
  session.put(change(session.snapshot.state, content, (w) => { w.ground.lay('ground.water', ['9,6']); w.ground.lay('ground.oil', ['11,4', '9,3']) }).state)
  const { book, level } = commander.options!.spells.find((s) => s.spell === 'action.fireball')!
  commander.arm({ kind: 'spell', spell: 'action.fireball', book, level })
  commander.point(at(9.5, 3.5, 'ogre'))
  const hint = commander.hint()!
  expect(hint.lines).toEqual(expect.arrayContaining(['Water becomes Steam', 'Oil becomes Burning Oil', 'About 2 fire damage to Ogre']))
  // It stands in the fire and in what the fire makes of the oil. 1d3 is 2 on average.
  expect(hint.warning).toBe('And Brana! About 2 fire damage to Brana!')
})
/** Brana and Pell on two sides of an ogre that fills four squares, Pell still away. */
const pincers = () => table('pell', [{ hero: hero('fighter', 3), at: [9, 5] }, { monster: 'creature.ogre', at: [7, 5] }, { hero: hero('rogue', 3), at: [3, 5] }])
test('while choosing where to walk, the places show from which friends flank, and the card says what comes of it', async () => {
  const { commander } = await pincers()
  let places = commander.overlays().helps!
  for (let i = 0; i < 40 && places.length < 3; i++) { await settled(); places = commander.overlays().helps! }
  expect(places).toContainEqual({ kind: 'flanking', at: { x: 6.5, y: 5.5, height: 0 } })
  expect(places.every(({ at: p }) => p.x < 9)).toBe(true)
  commander.point(at(6.5, 5.5))
  const { team } = commander.hint()!
  expect(team).toEqual([
    // Level 3: 2d6.
    { kind: 'flanking', text: 'Flanks Ogre with Brana: +2 to hit, Sneak Attack +2d6' },
    { kind: 'flanking', text: 'Brana too: +2 to hit' },
  ])
  expect(commander.overlays().pairs).toMatchObject([{ from: { x: 6.5, y: 5.5 }, to: { x: 8, y: 6 }, head: true, faint: false }, { from: { x: 9.5, y: 5.5 }, to: { x: 8, y: 6 } }])
  commander.point(at(3.5, 7.5))
  expect(commander.hint()!.team).toBeUndefined()
})
test('who goes away reads what a friend loses, and whoever stands well sees it without pointing', async () => {
  const { session, commander } = await table('pell', [{ hero: hero('fighter', 3), at: [9, 5] }, { monster: 'creature.ogre', at: [7, 5] }, { hero: hero('rogue', 3), at: [6, 5] }])
  expect(commander.overlays().pairs).toMatchObject([{ faint: true, head: true }, { faint: true, head: true }])
  commander.point(at(2.5, 5.5))
  expect(commander.hint()!.team).toEqual([{ kind: 'lost', text: 'Brana no longer flanks Ogre' }])
  commander.point(at(8, 6, 'ogre'))
  expect(commander.hint()!.team).toEqual([{ kind: 'flanking', text: 'Flanks Ogre with Brana: +2 to hit, Sneak Attack +2d6' }])
  expect(actorsOf(session.snapshot.state, content).filter((a) => a.signs).map((a) => a.id)).toEqual(['ogre'])
})
test('an aura that reaches nearly every square gets no signs, and who would leave it reads so', async () => {
  const signs = async (at: [number, number]) => {
    const it = await table('pell', [{ hero: hero('fighter', 3), at }, { monster: 'creature.ogre', at: [11, 11] }, { hero: hero('rogue', 3), at: [3, 5] }])
    it.session.put(change(it.session.snapshot.state, content, (w) => { w.applyFeature('brana', 'feature.protective-ward', { source: 'brana' }) }).state)
    let helps = it.commander.overlays().helps!
    for (let i = 0; i < 40; i++) { await settled(); helps = it.commander.overlays().helps! }
    return { ...it, helps, moves: it.commander.options!.moves.length }
  }
  // Ten feet around Brana: few of the squares Pell can walk to.
  const { helps, moves, commander } = await signs([4, 5])
  expect(helps.length).toBeGreaterThan(0)
  expect(helps.length * 2).toBeLessThanOrEqual(moves)
  expect(helps.every((h) => h.kind === 'team')).toBe(true)
  commander.point(at(9.5, 5.5))
  expect(commander.hint()!.team).toEqual([{ kind: 'lost', text: expect.stringMatching(/^Loses Warded: \+\d AC/) }])
})
describe('somebody stands over a fallen friend', () => {
  const HELP = 'action.first-aid'
  /** Pell lies there, and the orc stands on the same square. */
  async function under(over: string, pell: [number, number] = [4, 3]) {
    const it = await table('brana', [{ hero: hero('fighter', 3), at: [3, 3] }, { hero: hero('rogue', 3), at: pell }, { monster: 'creature.orc', at: [9, 9] }])
    it.session.put(change(it.session.snapshot.state, content, (w) => {
      setAid(w, HELP)
      w.damage({ target: 'pell', source: 'orc', parts: [{ amount: w.hp('pell') + 1, type: 'slashing', label: 'test' }] })
      w.state.encounter!.positions[over] = { ...w.state.encounter!.positions['pell']! }
      w.touch()
    }).state)
    return it
  }
  test('first aid means the one on the ground, with the mouse and with the controller', async () => {
    const { session, commander } = await under('orc')
    const [x, y] = [4.5, 3.5]
    // The mouse finds whoever stands. What is armed after that says who is meant.
    commander.point(at(x, y, 'orc'))
    expect(commander.hit!.actor).toBe('orc')
    commander.arm({ kind: 'action', action: HELP })
    expect(commander.hint()).toMatchObject({ title: 'First Aid: Pell', chance: expect.any(Number) })
    expect(commander.overlays().marked).toEqual(['pell'])
    expect(commander.hitAt({ x, y }).actor).toBe('pell')
    expect(commander.targets()).toEqual(['pell'])
    commander.arm(null)
    expect([commander.hit!.actor, commander.hitAt({ x, y }).actor]).toEqual(['orc', 'orc'])
    commander.arm({ kind: 'action', action: HELP })
    commander.click(at(x, y, 'orc'))
    await settled()
    // The orc beside her may strike first.
    if (session.snapshot.question) await session.reply('no')
    expect(session.snapshot.log.some((l) => l.text.includes('First Aid on Pell'))).toBe(true)
  })
  test('also when the helper is the one who stands there', async () => {
    const { commander } = await under('brana')
    commander.arm({ kind: 'action', action: HELP })
    expect(commander.intent(at(4.5, 3.5, 'brana'))).toMatchObject({ command: { type: 'use', targets: ['pell'] } })
  })
  test('too far away, it says so of the friend', async () => {
    const { commander } = await under('orc', [14, 10])
    commander.arm({ kind: 'action', action: HELP })
    commander.point(at(14.5, 10.5, 'orc'))
    expect(commander.hint()).toMatchObject({ title: 'First Aid: Pell', problem: 'out of range' })
  })
  test('a name that is pressed means nobody else, and what harms goes to the enemy', async () => {
    const { commander } = await under('orc')
    commander.arm({ kind: 'action', action: HELP })
    commander.pointAt('orc')
    expect(commander.hit!.actor).toBe('orc')
    commander.arm({ kind: 'action', action: 'action.cleaving-blow' })
    if (commander.aiming()) expect(commander.intent(at(4.5, 3.5, 'pell'))).not.toHaveProperty('problem')
  })
})
test('out of reach the card says why, and the odds are still there to plan with', async () => {
  const { commander } = await table('brana', [{ hero: hero('fighter', 3), at: [1, 1] }, { monster: 'creature.orc', at: [13, 9] }])
  commander.point(at(13.5, 9.5, 'orc'))
  const hint = commander.hint()!
  // The same as beside the orc: +9 against AC 13.
  expect(hint).toMatchObject({ title: 'Greatsword: Orc', problem: 'out of reach', would: true, chance: 85 })
  expect(hint.sums).toHaveLength(2)
})
test('whoever aims a spell reads what it does: least, most, average', async () => {
  const { commander } = await table('iselin', [{ hero: hero('wizard', 5), at: [1, 5] }, { monster: 'creature.orc', at: [10, 4] }])
  const spell = commander.options!.spells.find((s) => s.spell === 'action.fireball')!
  commander.arm({ kind: 'spell', spell: spell.spell, book: spell.book, level: spell.level })
  commander.point(at(10.5, 4.5, 'orc'))
  // Five dice at level 5: 5 to 30, on average 17.5.
  expect(commander.hint()!.lines).toContain('5 to 30 damage, 17 on average, half if they save')
})
test('a song that others have to listen to is aimed, and stopped without aiming at anybody', async () => {
  const { session, commander } = await table('linnet', [{ hero: hero('bard', 1), at: [2, 3] }, { monster: 'creature.orc', at: [12, 3] }])
  const song = () => commander.kitOf('linnet').find((a) => a.action === 'action.fascinate')!
  expect(commander.aims(song())).toBe(true)
  expect(commander.use(song().shortcut)).toBeNull()
  expect(commander.aiming()?.option).toMatchObject({ kind: 'creatures', count: 1 })
  await session.order({ type: 'use', actor: 'linnet', action: 'action.fascinate', targets: ['orc'] })
  commander.arm(null)
  // With this seed the orc does not resist.
  expect(song().on).toBe(true)
  expect(commander.aims(song())).toBe(false)
  expect(commander.use(song().shortcut)).toBeNull()
  await settled()
  expect(song().on).toBe(false)
})
describe('where a song is heard', () => {
  const singing = (heroes: Omit<SceneCreature, 'key'>[] = []) => table('linnet', [{ hero: hero('bard', 5), at: [2, 3] }, { hero: hero('fighter', 3), at: [5, 3] }, { monster: 'creature.orc', at: [6, 6] }, ...heroes])
  const looking = async (action: string) => {
    const it = await singing()
    const song = () => it.commander.kitOf('linnet').find((a) => a.action === action)!
    it.commander.looksAt = song
    return { ...it, song }
  }
  test('looking at it in the bar shows the edge, and who hears it, before it begins and while it lasts', async () => {
    const { session, commander, song } = await looking('action.countersong')
    const before = commander.overlays()
    const range = [...before.squares!.range!]
    // 30 feet are six squares: from the third column to the ninth.
    expect([range.includes('8,3'), range.includes('9,3')]).toEqual([true, false])
    // The orc hears it as well, and that is a price.
    expect(before.notes).toEqual({ linnet: works('✓', 'sure'), brana: works('✓', 'sure'), orc: { text: '!', fate: 'sure', bad: true } })
    // Nothing else is in the way.
    expect(before.squares!.reach).toBeUndefined()
    await session.order({ type: 'use', actor: 'linnet', action: 'action.countersong' })
    expect(song().on).toBe(true)
    expect(commander.overlays()).toMatchObject({ notes: before.notes, squares: { range } })
  })
  test('one that goes over the whole map has no edge', async () => {
    const { commander } = await looking('action.inspire-courage')
    const { squares, notes } = commander.overlays()
    expect(squares!.range).toBeUndefined()
    expect(Object.keys(notes!).sort()).toEqual(['brana', 'linnet'])
  })
  test('while it goes on, whoever points at the singer sees it again, and only then', async () => {
    const { session, commander } = await singing()
    commander.point(at(2.5, 3.5, 'linnet'))
    expect(commander.overlays().notes).toBeUndefined()
    await session.order({ type: 'use', actor: 'linnet', action: 'action.countersong' })
    expect([...commander.overlays().squares!.range!]).toContain('8,3')
    commander.point(at(9.5, 9.5))
    expect(commander.overlays().squares!.range).toBeUndefined()
    expect(commander.overlays().notes).toBeUndefined()
  })
  test('a song that begins sends a wave to its edge, and whoever hears it flashes', async () => {
    const { session } = await singing()
    const { state } = session.snapshot
    const waves = (feature: string) => {
      const { state: after, events } = change(state, content, (w) => { w.applyFeature('linnet', feature, { source: 'linnet' }) })
      return cuesFor(events, after, content).flat().filter((cue) => cue.type === 'wave')
    }
    const [near] = waves('feature.song-against-sounds')
    expect(near).toMatchObject({ who: 'linnet', rim: true, reach: 6 })
    expect(new Set(near!.reached)).toEqual(new Set(['linnet', 'brana', 'orc']))
    // Without an edge it runs as far as somebody hears it, but at least a little way.
    expect(waves('feature.song-of-courage')).toMatchObject([{ rim: false, reach: 4, reached: ['linnet', 'brana'] }])
    expect(waves('feature.shaken')).toEqual([])
  })
})
describe('whom an area works on', () => {
  // Without Selective Channeling, or she would only heal friends.
  const priest = JSON.parse(JSON.stringify(hero('cleric', 4)).replace('feature.selective-channeling', 'feature.toughness'))
  const channel = async (action: string, creatures: Omit<SceneCreature, 'key'>[], wounded: string[] = []) => {
    const { session } = await table('dagna', [{ hero: priest, at: [5, 5] }, { hero: hero('fighter', 3), at: [6, 5] }, ...creatures])
    const { state } = change(session.snapshot.state, content, (w) => { for (const id of wounded) w.creature(id).damage = 3 })
    const hurt = new Session(content, quiet, { scene: session.scene, ids: {}, state })
    await hurt.start()
    const commander = new Commander(hurt)
    commander.looksAt = () => commander.kitOf('dagna').find((a) => a.action === action)!
    return { commander, state }
  }
  const [orc, bones] = [{ monster: 'creature.orc', at: [8, 5] }, { monster: 'creature.skeleton', at: [7, 7] }] as Omit<SceneCreature, 'key'>[]
  test('to look at it is enough: the undead within 30 feet are marked, and the living are left cold', async () => {
    const { commander } = await channel('action.channel-destruction', [orc!, bones!])
    const { squares, notes } = commander.overlays()
    // DC 13: half of her fourth level, and Charisma 13 as a dwarf. Will +2: it fails with 1 to 10. The orc is close enough, and does not care.
    expect(notes).toEqual({ skeleton: { text: '50%', fate: 'maybe' }, orc: { text: 'not undead', fate: 'cold' } })
    expect([...squares!.area!].length).toBeGreaterThan(20)
  })
  test('without any undead, the enemies say why', async () => {
    const { commander } = await channel('action.channel-destruction', [orc!])
    expect(commander.overlays().notes).toEqual({ orc: { text: 'not undead', fate: 'cold' } })
    // Nobody stands in it, so there is no ring.
    const far = await channel('action.channel-destruction', [{ monster: 'creature.skeleton', at: [15, 5] }])
    expect(far.commander.overlays().notes).toEqual({ skeleton: { text: 'too far' } })
  })
  test('healing marks the wounded, and warns of enemies who would be healed as well', async () => {
    const { commander } = await channel('action.channel-healing', [orc!, bones!], ['brana', 'orc'])
    const { squares, notes } = commander.overlays()
    // No die decides whether it works on her.
    expect(notes).toEqual({ brana: { text: '100%', fate: 'sure' }, orc: { text: '!', fate: 'sure', bad: true } })
    expect(squares!.danger).toContain('8,5')
    expect((await channel('action.channel-healing', [orc!])).commander.overlays().notes).toEqual({ brana: { text: 'unhurt', fate: 'cold' } })
  })
  test('a fireball marks enemies and friends where it would go off', async () => {
    const { commander } = await table('iselin', [{ hero: hero('wizard', 5), at: [1, 5] }, { hero: hero('fighter', 3), at: [9, 5] }, { monster: 'creature.orc', at: [10, 4] }])
    const spell = commander.options!.spells.find((s) => s.spell === 'action.fireball')!
    commander.arm({ kind: 'spell', spell: spell.spell, book: spell.book, level: spell.level })
    commander.point(at(10.5, 4.5, 'orc'))
    // Reflex +0: whatever is lower than the DC fails.
    expect(commander.overlays().notes).toEqual({ orc: { text: `${(spell.dc - 1) * 5}%`, fate: 'maybe' }, brana: { text: '!', fate: 'maybe', bad: true } })
    commander.point(at(14.5, 11.5))
    expect(commander.overlays().notes).toEqual({})
    expect(commander.hint()!.lines).toContain('Nobody there it would do anything to')
  })
})
describe('one language for all: sure, maybe, cold', () => {
  const whispering = (creatures: Omit<SceneCreature, 'key'>[]) => table('iselin', [{ hero: hero('wizard', 3), at: [3, 5] }, ...creatures])
  const arm = (commander: Commander, id: string) => { const spell = commander.options!.spells.find((s) => s.spell === id)!; commander.arm({ kind: 'spell', spell: spell.spell, book: spell.book, level: spell.level }); return spell }
  test('a whisper that only frightens weak humanoids marks those in reach whom it leaves cold, and says why', async () => {
    const { commander } = await whispering([{ monster: 'creature.orc', at: [6, 5] }, { monster: 'creature.skeleton', at: [6, 7] }, { monster: 'creature.wolf', at: [5, 3] }, { monster: 'creature.wolf', at: [15, 11] }])
    const spell = arm(commander, 'action.sotto-voce')
    // The orc has Will -1. The second wolf is out of reach, so nothing stands over it.
    expect(commander.overlays().notes).toEqual({ orc: { text: `${spell.dc * 5}%`, fate: 'maybe' }, skeleton: { text: 'not humanoid', fate: 'cold' }, 'wolf-1': { text: 'not humanoid', fate: 'cold' } })
  })
  test('what needs no roll is a full ring', async () => {
    const { commander } = await table('iselin', [{ hero: hero('wizard', 3), at: [3, 5] }, { monster: 'creature.orc', at: [6, 5] }])
    arm(commander, 'action.magic-missile')
    expect(commander.overlays().notes).toEqual({ orc: { text: '100%', fate: 'sure' } })
  })
})
