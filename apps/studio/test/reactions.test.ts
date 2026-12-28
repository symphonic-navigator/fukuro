// Reactions as the window in the fight and the page of settings need them: orders, words, and marks on the table.
import { begin, prepare, SceneSchema, type SceneCreature } from '@fukuro/crpg'
import type { Cue } from '@fukuro/render'
import { currentActor, type AnyCommand, type HeroSpec } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { Desk } from '../src/game/desk.ts'
import { costOfOffer, nextMode } from '../src/game/reacting.ts'
import { Session } from '../src/game/session.ts'
import { reactionsSheet } from '../src/gui/reactions.ts'
import type { Studio } from '../src/studio.ts'

const content = loadRules()
const WIZARD = 'class.wizard'
function wizard(name: string, level: number, prepared: [string, number][]): HeroSpec {
  const spec = hero('wizard', level, name)
  return { ...spec, spells: { [WIZARD]: { ...spec.spells![WIZARD], prepared: prepared.map(([spell, at]) => ({ spell: `action.${spell}`, level: at })) } } }
}
const CREATURES = [
  { hero: wizard('Aldric', 7, [['fireball', 3], ['dispel-magic', 3]]), at: [2, 2] }, { hero: hero('fighter', 5, 'Brana'), at: [4, 2] }, { hero: wizard('Bailiff', 6, [['fireball', 3], ['fireball', 3]]), at: [13, 2], side: 'monsters' },
] as unknown as Omit<SceneCreature, 'key'>[]
/** Everybody is played by hand. The bailiff has the turn, in the second round: before their first turn nobody has immediate actions. */
async function table() {
  const scene = SceneSchema.parse({ name: 'T', size: [16, 12], creatures: CREATURES.map((c, i) => ({ controller: 'player', ...c, key: `k${i}` })) })
  const prepared = prepare(scene, content, { seed: 3 })
  const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const cues: Cue[] = []
  const session = new Session(content, { setActors() {}, async play(steps) { cues.push(...steps.flat()) }, skip() {} }, { scene, ids: prepared.ids, state: begun.state })
  await session.start()
  while (session.snapshot.state.encounter!.round < 2 || currentActor(session.snapshot.state.encounter!) !== 'bailiff') await session.order({ type: 'end-turn', actor: currentActor(session.snapshot.state.encounter!)! })
  const commander = new Commander(session)
  const desk = new Desk(commander)
  const fireball = () => session.order({ type: 'cast', actor: 'bailiff', book: WIZARD, spell: 'action.fireball', level: 3, defensive: false, at: { x: 3, y: 2, layer: 0 } } as AnyCommand)
  const sheet = () => reactionsSheet({ session, commander, desk } as unknown as Studio)
  return { session, commander, desk, cues, fireball, sheet }
}

test('the fight waits with everything the window shows, and the marks lie on all it is about', async () => {
  const { session, commander, cues, fireball } = await table()
  await fireball()
  const { question } = session.snapshot
  expect(question!.prompt).toBe('Bailiff casts Fireball')
  expect(question!.offers!.map((it) => [it.name, it.chance, costOfOffer(it)])).toEqual([
    ['Counter with Fireball', 100, 'Fireball of level 3, 1 left, and the next swift action'], ['Counter with Dispel Magic', 55, 'Dispel Magic of level 3, 1 left, and the next swift action'],
  ])
  commander.consider('aldric')
  expect(commander.overlays()).toMatchObject({ active: 'aldric', marked: ['bailiff', 'aldric', 'brana'] })
  await session.reply(question!.options[0]!.id)
  expect(cues.some((c) => c.type === 'projectile' && c.from === 'aldric' && c.to === 'bailiff')).toBe(true)
  expect(cues.some((c) => c.type === 'burst')).toBe(false)
  expect(session.snapshot.log.map((l) => l.text)).toEqual(expect.arrayContaining(['Aldric reacts: Counter with Fireball.', 'Fireball of Bailiff is gone before it is there.']))
  session.close()
})
test('the page sets everybody or one hero, and says who has something of their own', async () => {
  const { session, desk, sheet } = await table()
  desk.open('reactions')
  sheet().orders.about(null)
  expect(sheet().data).toMatchObject({ who: null, name: 'Everybody' })
  const counter = () => sheet().data.reactions.find((it) => it.id === 'reaction.counterspell')!
  expect(counter()).toMatchObject({ mode: 'ask', limit: { name: 'Against', value: 'level 1 and up' }, own: false, apart: [], costs: 'The spell you spend, and the next swift action' })
  sheet().orders.turnLimit('reaction.counterspell', 1)
  sheet().orders.about('aldric')
  expect(counter()).toMatchObject({ own: false, limit: { value: 'level 2 and up' } })
  sheet().orders.set('reaction.counterspell', 'always')
  expect(counter()).toMatchObject({ mode: 'always', own: true, usual: 'Ask, against level 2 and up' })
  // Whoever cannot cast is not told of counterspells.
  sheet().orders.turnWho(1)
  expect(sheet().data).toMatchObject({ who: 'brana' })
  expect(counter()).toBeUndefined()
  sheet().orders.about(null)
  expect(counter().apart).toEqual([{ id: 'aldric', name: 'Aldric', words: 'Always, against level 2 and up' }])
  sheet().orders.about('aldric')
  sheet().orders.reset('reaction.counterspell')
  expect(counter()).toMatchObject({ mode: 'ask', own: false })
  session.close()
})
test('what is set to always happens without a question', async () => {
  const { session, fireball } = await table()
  session.setReaction('aldric', 'reaction.counterspell', { mode: 'always' })
  await fireball()
  expect(session.snapshot.question).toBeNull()
  expect(session.snapshot.log.map((l) => l.text)).toContain('Fireball of Bailiff is gone before it is there.')
  session.close()
})
test('the modes go around', () => {
  expect([nextMode('never'), nextMode('ask'), nextMode('always'), nextMode('never', -1)]).toEqual(['ask', 'always', 'never', 'always'])
})
