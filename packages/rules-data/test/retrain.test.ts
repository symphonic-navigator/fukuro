// Somebody learns everything anew at a teacher. The costs of levels are those of the rulebook.
import { describe, expect, it } from 'vitest'
import { heroKinds, makeHero, openPicks, progressOf, saveGame, loadGame, type HeroSpec, whyNot, type Making } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { loadRules } from '../src/node.ts'

const content = loadRules()
const kind = (name: string) => heroKinds(content).find((k) => k.id === `hero-kind.${name}`)!
const human: Making = { name: 'Mira', ancestry: 'ancestry.human', background: 'background.fisher', pronoun: 'she' }
const made = (name: string) => makeHero(content, kind(name), human).spec
const asked = ({ scores, freeScore, classes: [first], feats, skills, spells }: HeroSpec) => ({ into: first!.id, archetypes: first!.archetypes, choices: first!.choices, scores, freeScore, feats, skills, spells, favored: 'hp' as const })
const start = (spec: HeroSpec = made('fighter')) => { const t = new Table(content); return { t, id: t.hero(spec) } }

describe('learning everything anew', () => {
  it('makes the same hero as somebody who began like that', () => {
    const { t, id } = start()
    t.do({ type: 'retrain', actor: id, ...asked(made('wizard')) })
    const other = start(made('wizard'))
    const [mine, theirs] = [t.state.creatures[id]!, other.t.state.creatures[other.id]!]
    for (const key of ['scores', 'progressions', 'feats', 'skills', 'favored', 'spellbooks', 'background', 'pronoun', 'ancestry'] as const) expect(mine[key], key).toEqual(theirs[key])
    for (const stat of ['hp', 'save.will', 'bab']) expect(t.stat(id, stat), stat).toBe(other.t.stat(other.id, stat))
  })
  it('leaves the experience, so that every level can be taken again', () => {
    const { t, id } = start({ ...made('fighter'), classes: [{ ...made('fighter').classes[0]!, level: 3 }] })
    expect(t.state.creatures[id]!.experience).toBe(0)
    t.do({ type: 'retrain', actor: id, ...asked(made('rogue')) })
    // Level 3 costs 5000 in all.
    expect(t.look((w) => progressOf(w, id))).toMatchObject({ level: 1, experience: 5000, ready: 2 })
    t.do({ type: 'level-up', actor: id, into: 'class.rogue' })
    t.do({ type: 'level-up', actor: id, into: 'class.rogue' })
    expect(t.look((w) => progressOf(w, id))).toMatchObject({ level: 3, ready: 0 })
  })
  it('takes back what the levels have raised', () => {
    const { t, id } = start({ ...made('fighter'), classes: [{ ...made('fighter').classes[0]!, level: 4 }], raised: ['str'] })
    t.do({ type: 'retrain', actor: id, ...asked(made('fighter')) })
    const fresh = start()
    expect(t.state.creatures[id]).toMatchObject({ raised: [], scores: fresh.t.state.creatures[fresh.id]!.scores })
  })
  it('kills nobody, and leaves what they carry', () => {
    const { t, id } = start({ ...made('fighter'), classes: [{ ...made('fighter').classes[0]!, level: 5 }] })
    const things = () => Object.keys(t.state.items).length
    const before = things()
    t.edit((w) => { w.creature(id).damage = 30 })
    t.do({ type: 'retrain', actor: id, ...asked(made('wizard')) })
    expect(t.state.creatures[id]!.damage).toBe(t.stat(id, 'hp') - 1)
    expect(things()).toBe(before)
  })
  it('leaves what was copied into a book, and only there', () => {
    const { t, id } = start(made('wizard'))
    const { feats, skills, spells } = made('wizard')
    const mine = spells!['class.wizard']!.known!
    const more = content.ofKind('action').find((a) => a.spell?.lists['wizard'] === 1 && !mine.includes(a.id))!.id
    t.edit((w) => { const book = w.creature(id).spellbooks['class.wizard']!; book.copied.push(more) })
    t.do({ type: 'retrain', actor: id, ...asked(made('wizard')), feats, skills })
    expect(t.state.creatures[id]!.spellbooks['class.wizard']!.copied).toEqual([more])
    t.do({ type: 'retrain', actor: id, ...asked(made('fighter')) })
    expect(t.state.creatures[id]!.spellbooks).toEqual({})
  })
  it('may leave things open, and takes nothing that does not fit', () => {
    const { t, id } = start()
    const { feats: _, choices: __, ...rest } = asked(made('fighter'))
    expect(whyNot(t.state, { type: 'retrain', actor: id, ...rest, feats: ['feature.nobody'] }, content)).toMatch(/there is no "feature.nobody"/)
    expect(whyNot(t.state, { type: 'retrain', actor: id, ...rest, skills: { climb: 2 } }, content)).toMatch(/no more than 1/)
    expect(whyNot(t.state, { type: 'retrain', actor: id, ...rest, archetypes: ['archetype.nobody'] }, content)).toMatch(/there is no "archetype.nobody"/)
    t.do({ type: 'retrain', actor: id, ...rest })
    expect(t.look((w) => openPicks(w, id)).feats).toBeGreaterThan(0)
    const read = loadGame(saveGame(t.state), content)
    expect(read.ok).toBe(true)
  })
})
