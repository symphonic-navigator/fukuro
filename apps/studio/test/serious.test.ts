// What is serious stands over the head and is called out in red, but only on our own side.
import { begin, prepare, SceneSchema } from '@fukuro/crpg'
import { buildContent, change, CORE, look } from '@fukuro/rules'
import { pack } from '@fukuro/rules/testing'
import { rulesPack } from '@fukuro/rules-data'
import { hero, loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { expect, it } from 'vitest'
import { cuesFor } from '../src/game/cues.ts'
import { actorOf } from '../src/game/looks.ts'

const content = loadRules()
const scene = SceneSchema.parse({ name: 'Yard', size: [12, 12], creatures: [{ key: 'mira', hero: hero('cleric', 1, 'Mira'), at: [2, 2] }, { key: 'pell', hero: hero('rogue', 1, 'Pell'), at: [3, 2] }, { key: 'rat', monster: 'creature.dire-rat', at: [8, 8] }] })
const prepared = prepare(scene, content, { seed: 4 })
const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
if (!begun.ok) throw new Error(begun.reason)
const [{ state }, { ids }] = [begun, prepared]
const hit = (key: string, ...features: string[]) => change(state, content, (w) => { for (const it of features) w.applyFeature(ids[key]!, it, { source: ids[key]! }) })
const over = (key: string, ...features: string[]) => look(hit(key, ...features).state, content, (w) => actorOf(w, ids[key]!, { x: 1, y: 1 }).states)
const called = (key: string, feature: string) => { const { state: after, events } = hit(key, feature); return cuesFor(events, after, content).flat().flatMap((c) => (c.type === 'text' ? [[c.text, c.tone]] : [])) }

it('stands over the head as long as it lasts, and nothing mild does', () => {
  expect(over('mira', 'feature.prone', 'feature.burning')).toEqual(['Prone', 'Burning'])
  expect(over('mira', 'feature.shaken')).toBeUndefined()
  expect(over('rat', 'feature.held')).toEqual(['Held'])
})
it('says only that somebody is dying, not also that they lie there', () => {
  expect(over('mira', 'feature.prone', 'feature.dying')).toEqual(['Dying'])
})
const lying = (key: string, below: number, more: (w: Parameters<Parameters<typeof change>[2]>[0]) => void = () => {}, from = state) => {
  const { state: after } = change(from, content, (w) => { w.damage({ target: ids[key]!, source: ids['rat']!, parts: [{ amount: w.hp(ids[key]!) + below, type: 'fire', label: 'test' }] }); more(w) })
  return look(after, content, (w) => ({ view: actorOf(w, ids[key]!, { x: 1, y: 1 }), end: -w.stat(ids[key]!, 'death-point').total }))
}
it('shows at one of ours how far it is to death, and the chance of the next roll', () => {
  const { view, end } = lying('mira', 5)
  expect(view.states).toEqual(['Dying'])
  expect(view.dying).toMatchObject({ text: `−5 / −${-end}`, share: 5 / -end, stable: false, deadly: true })
  expect(view.dying!.hope).toMatch(/^\d+% to stabilize$/)
  expect(lying('mira', 5, () => {}, { ...state, encounter: { ...state.encounter!, partyCanDie: false } }).view.dying!.deadly).toBe(false)
})
it('does not warn of somebody who bleeds no more, and says so', () => {
  const { view } = lying('mira', 5, (w) => { w.creature(ids['mira']!).stable = true })
  expect([view.states, view.dying!.hope]).toEqual([undefined, 'Stable'])
})
it('is a warning on us, and good news on an enemy', () => {
  expect(called('mira', 'feature.prone')).toEqual([['Prone', 'grave']])
  expect(called('rat', 'feature.prone')).toEqual([['prone', 'good']])
  expect(called('mira', 'feature.shaken')).toEqual([['shaken', 'info']])
})

const shown = (work: Parameters<typeof change>[2], from = state) => { const { state: after, events } = change(from, content, work); return cuesFor(events, after, content).flat() }
const hurt = (key: string, amount: number) => shown((w) => { w.damage({ target: ids[key]!, source: ids[key === 'rat' ? 'mira' : 'rat']!, parts: [{ amount, type: 'slashing', label: 'test' }] }) })
it('damage is red on us, and pale on others', () => {
  const tone = (key: string) => hurt(key, 1).flatMap((c) => (c.type === 'text' ? [c.tone] : []))
  expect([tone('mira'), tone('rat')]).toEqual([['harm'], ['dealt']])
})
it('a hero who goes down is a moment of its own, once for all who fall together, and an ordinary enemy is none', () => {
  const moments = (cues: ReturnType<typeof shown>) => cues.flatMap((c) => (c.type === 'moment' ? [[c.kind, c.title]] : []))
  expect(moments(hurt('mira', 12))).toEqual([['fell', 'Mira goes down']])
  expect(moments(hurt('rat', 200))).toEqual([])
  const both = shown((w) => { for (const key of ['mira', 'pell']) w.damage({ target: ids[key]!, source: ids['rat']!, parts: [{ amount: 12, type: 'fire', label: 'test' }] }) })
  expect(moments(both)).toEqual([['fell', 'Mira and Pell go down']])
})
it('a boss falls slowly, with its whole name', () => {
  const boss = buildContent([CORE, rulesPack(loadDefinitions()), pack('samples', [{ ...content.creature('creature.dire-rat'), id: 'creature.rat-king', name: 'The King of Rats', boss: true }])])
  const { state: after, events } = change({ ...state, creatures: { ...state.creatures, [ids['rat']!]: { ...state.creatures[ids['rat']!]!, definition: 'creature.rat-king' } } }, boss, (w) => { w.damage({ target: ids['rat']!, source: ids['mira']!, parts: [{ amount: 200, type: 'slashing', label: 'test' }] }) })
  expect(cuesFor(events, after, boss).flat().find((c) => c.type === 'moment')).toMatchObject({ kind: 'boss', title: 'The King of Rats', slow: 0.25 })
  // It has its own words already.
  expect(cuesFor(events, after, boss).flat().some((c) => c.type === 'fate')).toBe(false)
})
it('a lost spell is called by its name', () => {
  const cues = shown((w) => { w.log({ type: 'note', who: ids['mira']!, feature: 'action.bless', text: 'is lost', data: { lost: true } }) })
  expect(cues).toContainEqual({ type: 'text', who: ids['mira'], text: 'Bless lost', tone: 'grave' })
})

const fates = (cues: ReturnType<typeof shown>) => cues.flatMap((c) => (c.type === 'fate' ? [[c.kind, c.title, c.text]] : []))
it('says who has slain an enemy, once for all who fall together', () => {
  expect(fates(hurt('rat', 200))).toEqual([['slain', 'Mira has slain', 'Dire Rat']])
  expect(fates(hurt('rat', 1))).toEqual([])
})
it('says sadly that one of us is dying or dead', () => {
  expect(fates(hurt('mira', 12))).toEqual([['lost', '', 'Mira is dying']])
  expect(fates(shown((w) => { w.kill(ids['mira']!, ids['rat']!) }, { ...state, encounter: { ...state.encounter!, partyCanDie: true } }))).toEqual([['lost', '', 'Mira is dead']])
  const both = shown((w) => { for (const key of ['mira', 'pell']) w.damage({ target: ids[key]!, source: ids['rat']!, parts: [{ amount: 12, type: 'fire', label: 'test' }] }) })
  expect(fates(both)).toEqual([['lost', '', 'Mira and Pell are dying']])
})
it('those words come after everybody has seen the fall', () => {
  const kinds = hurt('mira', 12).map((c) => c.type)
  expect(kinds.indexOf('fate')).toBeGreaterThan(kinds.indexOf('moment'))
})

it('a critical hit is staged: where the blow goes, or the arrow, and only near by when somebody runs past', () => {
  const attack = (more: object) => ({ seq: 1, type: 'attack', attacker: ids['mira']!, target: ids['rat']!, weapon: 'none', label: '', ranged: false, opportunity: false, outcome: 'critical', ...more }) as never
  const staged = (more: object, how = {}) => cuesFor([attack(more)], state, content, how).flat().flatMap((c) => ((c.type === 'strike' || c.type === 'projectile') && c.staged ? [[c.type, c.staged]] : []))
  expect(staged({})).toEqual([['strike', 'usual']])
  expect(staged({ ranged: true })).toEqual([['projectile', 'usual']])
  expect(staged({ opportunity: true })).toEqual([['strike', 'near']])
  expect(staged({ outcome: 'hit' })).toEqual([])
  const slow = { seconds: 5, after: 1, turn: 300, close: 5, tilt: 10 }
  expect(staged({ opportunity: true }, { critical: slow })).toEqual([['strike', slow]])
})
