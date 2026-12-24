// The examples in the guide for authors have to work.
import { readFileSync } from 'node:fs'
import { checkContent, CORE, formatIssue } from '@fukuro/rules'
import { expect, it } from 'vitest'
import { parse } from 'yaml'
import { rulesPack } from '../src/index.ts'
import { loadDefinitions } from '../src/node.ts'

it('the YAML examples of the guide are valid', () => {
  const guide = readFileSync(new URL('../../../docs/authoring/README.md', import.meta.url), 'utf8')
  const examples = [...guide.matchAll(/```yaml\n(.*?)```/gs)].map(([, text]) => ({ data: parse(text!) as unknown, source: 'guide' }))
  expect(examples.length).toBeGreaterThan(1)
  const courage = { data: { id: 'action.burst-of-courage', name: 'Burst of Courage', uses: 'courage', target: { kind: 'self' } } }
  expect(checkContent([CORE, rulesPack([...loadDefinitions(), ...examples, courage])]).issues.map(formatIssue)).toEqual([])
})
