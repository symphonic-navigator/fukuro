// The working example behind docs/cookbook/add-a-skill.md. The recipe quotes it, so change both together.
import { expect, it } from 'vitest'
import { z } from 'zod'
import { defineHandler, type ContentPack } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { rulesContent } from '../../src/index.ts'
import { hero } from '../../src/node.ts'
import { FeatureId, Lasting } from '../../src/handlers/params.ts'
import { loadDefinitions } from '../../src/node.ts'

const failingHurts = defineHandler({
  name: 'failing-hurts', on: 'check.after',
  doc: 'Whoever fails the check by this much or more gets a condition.',
  params: z.strictObject({ by: z.number().int().default(5), feature: FeatureId, duration: Lasting }),
  run(ctx, event) {
    if (event.success || event.total > event.dc - ctx.params.by) return
    ctx.applyFeature(ctx.self, ctx.params.feature, { source: ctx.self, duration: ctx.params.duration })
  },
})
const dreaming = {
  id: 'skill.dreaming', name: 'Dreaming', text: 'Walk into the dreams of others. Getting out again is the hard part.', ability: 'wis', untrained: false,
  on: { 'check.after': { handler: 'failing-hurts', params: { feature: 'feature.dazed', duration: { rounds: 1 } } } },
}

const myGame: ContentPack = {
  name: 'my-game',
  without: ['skill.appraise', 'skill.profession'],
  definitions: [
    { data: dreaming },
    { data: { id: 'skill.athletics', name: 'Athletics', ability: 'str', armor: true, replaces: ['skill.climb', 'skill.swim'] } },
  ],
  handlers: [failingHurts],
}
const content = rulesContent(loadDefinitions(), myGame)

it('Dreaming needs training, and failing badly hurts', () => {
  const t = new Table(content)
  const dagna = t.hero({ ...hero('cleric', 3), skills: { dreaming: 3 } })
  const brana = t.hero(hero('fighter', 3))
  expect(t.refused({ type: 'check', actor: brana, skill: 'dreaming', dc: 10 })).toBe('needs training in Dreaming')
  // 3 ranks and wisdom 17.
  t.dice(9).do({ type: 'check', actor: dagna, skill: 'dreaming', dc: 15 })
  expect(t.happened('check')[0]).toMatchObject({ total: 15, success: true })
  t.dice(5).do({ type: 'check', actor: dagna, skill: 'dreaming', dc: 15 })
  expect(t.has(dagna, 'feature.dazed')).toBe(false)
  t.dice(4).do({ type: 'check', actor: dagna, skill: 'dreaming', dc: 15 })
  expect(t.has(dagna, 'feature.dazed')).toBe(true)
})
it('Climb has become a part of Athletics, and nobody appraises anything', () => {
  const t = new Table(content)
  const brana = t.hero(hero('fighter', 3))
  expect(t.stat(brana, 'skill.climb')).toBe(t.stat(brana, 'skill.athletics'))
  expect(t.refused({ type: 'check', actor: brana, skill: 'appraise', dc: 5 })).toBe('this game has no skill "appraise"')
})
