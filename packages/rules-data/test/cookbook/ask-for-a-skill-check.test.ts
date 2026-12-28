// The working example behind docs/cookbook/ask-for-a-skill-check.md. The recipe quotes it, so change both together.
import { expect, it } from 'vitest'
import { answer, change, defineHandler, execute, hide, reveal, whyNot, type AnyCommand } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { rulesContent } from '../../src/index.ts'
import { hero } from '../../src/node.ts'
import { loadDefinitions, loadRules } from '../../src/node.ts'

const content = loadRules()
const start = () => {
  const t = new Table(content)
  return { t, speaker: t.hero(hero('rogue', 3)) }
}

it('from outside, as a dialogue or a quest does it', () => {
  const { t, speaker } = start()
  const { state } = t.dice(15)
  const ask: AnyCommand = { type: 'check', actor: speaker, skill: 'bluff', dc: 20, tags: ['dialogue'] }
  const problem = whyNot(state, ask, content) // null, or a sentence such as "needs training in Linguistics"
  let result = execute(state, ask, content)
  // A feature may offer to roll again. Show the question and go on with the answer.
  while (result.status === 'question') result = answer(result.state, result.question.options[0]!.id, content)
  if (result.status === 'rejected') throw new Error(result.reason)
  const check = result.events.find((e) => e.type === 'check')!
  // Keep result.state: the dice have moved on. check.success says how the story continues.
  expect(problem).toBeNull()
  // 3 ranks, class skill, charisma 12.
  expect(check).toMatchObject({ check: 'skill.bluff', total: 22, success: true })
})
it('from a handler', () => {
  const handler = defineHandler({
    name: 'stay-calm', on: 'damage.dealt', doc: 'Whoever is hurt and loses their nerve is dazed.',
    run(ctx) {
      const { success } = ctx.skillCheck(ctx.self, 'sense-motive', 12)
      if (!success) ctx.applyFeature(ctx.self, 'feature.dazed', { source: ctx.self, duration: { rounds: 1 } })
    },
  })
  const t = new Table(rulesContent(loadDefinitions(), { name: 'x', handlers: [handler], definitions: [{ data: { id: 'feature.jumpy', name: 'Jumpy', kind: 'racial-trait', on: { 'damage.dealt': { handler: 'stay-calm' } } } }] }))
  const id = t.hero({ ...hero('fighter', 3), feats: ['feature.jumpy'] })
  t.dice(2).edit((w) => w.damage({ target: id, source: id, parts: [{ amount: 1, type: 'fire', label: 'x' }] }))
  expect(t.has(id, 'feature.dazed')).toBe(true)
})
it('hiding things and showing them', () => {
  const { t, speaker } = start()
  let state = change(t.state, content, (w) => hide(w, {
    id: 'cellar-door', name: 'Cellar door', text: 'Under the carpet, of course.', at: { x: 4, y: 7, layer: 0 },
    side: 'heroes', skill: 'perception', dc: 20, range: 30,
  })).state
  expect(state.secrets['cellar-door']!.found).toBeNull()
  // Somebody has talked: no roll needed.
  state = change(state, content, (w) => reveal(w, 'cellar-door', speaker)).state
  expect(state.secrets['cellar-door']!.found).toBe(speaker)
})
