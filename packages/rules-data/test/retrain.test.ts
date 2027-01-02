// Somebody learns everything anew at a teacher. The costs of levels are those of the rulebook.
import { describe, expect, it } from 'vitest'
import { giveItem, heroKinds, makeHero, openPicks, progressOf, saveGame, loadGame, type HeroSpec, whyNot, type Making } from '@fukuro/rules'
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
  it('leaves who they are alone, unless that is said too: then they are as if they had begun like that', () => {
    const { t, id } = start()
    const other: Making = { name: 'Borin', ancestry: 'ancestry.dwarf', background: 'background.hunter', pronoun: 'he', alignment: 'LG' }
    const { spec } = makeHero(content, kind('cleric'), other)
    t.do({ type: 'retrain', actor: id, ...asked(spec), person: { name: 'Borin', ancestry: 'ancestry.dwarf', background: 'background.hunter', pronoun: 'he', alignment: 'LG', looks: { hair: '#aa3300' } } })
    const fresh = start(spec)
    const [mine, theirs] = [t.state.creatures[id]!, fresh.t.state.creatures[fresh.id]!]
    for (const key of ['name', 'scores', 'ancestry', 'type', 'subtypes', 'size', 'traits', 'background', 'pronoun', 'alignment', 'progressions', 'feats', 'skills'] as const) expect(mine[key], key).toEqual(theirs[key])
    expect(mine.looks).toEqual({ hair: '#aa3300' })
    for (const feature of ['feature.darkvision', 'feature.hunter', 'feature.fisher']) expect(t.look((w) => w.has(id, feature)), feature).toBe(fresh.t.look((w) => w.has(fresh.id, feature)))
    expect(t.stat(id, 'hp')).toBe(fresh.t.stat(fresh.id, 'hp'))
    expect(loadGame(saveGame(t.state), content).ok).toBe(true)
  })
  it('somebody else stands for something else: where they say so, what they have done counts no more', () => {
    const { t, id } = start({ ...made('fighter'), alignment: 'LG', leanings: { 'leaning.good-and-evil': 80 } })
    const who = { name: 'Mira', ancestry: 'ancestry.human', background: 'background.fisher' }
    t.do({ type: 'retrain', actor: id, ...asked(made('fighter')), person: { ...who, alignment: 'LG' } })
    expect(t.state.creatures[id]!.leanings['leaning.good-and-evil']?.value).toBe(80)
    t.do({ type: 'retrain', actor: id, ...asked(made('fighter')), person: { ...who, alignment: 'CE' } })
    expect(t.state.creatures[id]).toMatchObject({ alignment: 'CE', leanings: {} })
  })
  it('a species, a trait or a background that is not there changes nothing', () => {
    const { t, id } = start()
    const why = (person: object) => whyNot(t.state, { type: 'retrain', actor: id, ...asked(made('fighter')), person: { name: 'Mira', ancestry: 'ancestry.human', ...person } }, content)
    expect(why({ ancestry: 'ancestry.nobody' })).toMatch(/there is no "ancestry.nobody"/)
    expect(why({ background: 'background.nobody' })).toMatch(/there is no "background.nobody"/)
    expect(why({ ancestry: 'ancestry.dwarf', traits: ['feature.dual-talent'] })).toMatch(/no trait of the Dwarf people/)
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
  it('gives them the things of their new class, if that is asked for: what they wore and held is gone', () => {
    const { t, id } = start()
    const potion = t.edit((w) => giveItem(w, id, { item: 'item.potion-of-cure-light-wounds' }))
    const ranger = made('ranger')
    t.do({ type: 'retrain', actor: id, ...asked(ranger), equipment: ranger.equipment! })
    const other = start(made('ranger'))
    const worn = (it: typeof other) => it.t.look((w) => Object.fromEntries(w.worn(it.id).map((i) => [i.where.at === 'worn' ? i.where.slot : '', i.base])))
    expect(worn({ t, id })).toEqual(worn(other))
    const bases = (it: typeof other) => Object.values(it.t.state.items).map((i) => i.base).sort()
    // The shortbow was neither worn nor held.
    expect(bases({ t, id })).toEqual([...bases(other), 'item.shortbow', 'item.potion-of-cure-light-wounds'].sort())
    expect(t.state.items[potion]).toBeDefined()
    const sets = (it: typeof other) => it.t.state.creatures[it.id]!.sets?.list.map((set) => Object.fromEntries(Object.entries(set).map(([slot, item]) => [slot, it.t.state.items[item]?.base])))
    expect(sets({ t, id })).toEqual(sets(other))
    expect(whyNot(t.state, { type: 'retrain', actor: id, ...asked(ranger), equipment: [{ item: 'item.nobody' }] }, content)).toMatch(/there is no "item.nobody"/)
    expect(loadGame(saveGame(t.state), content).ok).toBe(true)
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
