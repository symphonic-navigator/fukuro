// The recipes in docs/cookbook have to work: agents copy them without asking.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { checkContent, CORE, formatIssue } from '@fukuro/rules'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { rulesPack } from '../src/index.ts'
import { CONTENT_DIR, loadDefinitions } from '../src/node.ts'

const root = new URL('../../../', import.meta.url)
const folder = new URL('docs/cookbook/', root)
const read = (name: string) => readFileSync(new URL(name, folder), 'utf8')
const recipes = readdirSync(folder).filter((name) => name.endsWith('.md') && name !== 'README.md')
/** Takes the indentation of the first line off all lines. */
const flat = (text: string) => {
  const lines = text.split('\n')
  const depth = /^ */.exec(lines[0]!)![0].length
  return lines.map((line) => line.slice(Math.min(depth, /^ */.exec(line)![0].length))).join('\n').trim()
}
const blocks = (text: string) => [...text.matchAll(/(?:<!-- (from|story): (\S+) -->\n)?^ *```(\w+)\n([\s\S]*?)^ *```$/gm)].map(([, how, where, language, code]) => ({ from: how === 'from' ? where : undefined, story: how === 'story' ? where : undefined, language, code: flat(code!) }))

describe.each(recipes)('%s', (name) => {
  const text = read(name)
  it('has the headings of a recipe, in order, and a line in the index', () => {
    const headings = [...text.replaceAll(/^ *```[\s\S]*?^ *```$/gm, '').matchAll(/^#+ .*$/gm)].map(([line]) => line)
    expect(headings[0]).toMatch(/^# /)
    expect(headings.slice(1)).toEqual(['## Files', '## Steps', '## Check', '## Pitfalls'])
    expect(read('README.md')).toContain(`](${name})`)
  })
  it('quotes code that is really there', () => {
    for (const { from, code } of blocks(text)) {
      if (!from) continue
      const file = readFileSync(new URL(from, root), 'utf8')
      const lines = file.split('\n')
      // The same lines somewhere in the file, however far they are indented there.
      const count = code.split('\n').length
      const there = lines.some((_, i) => flat(lines.slice(i, i + count).join('\n')) === code)
      expect(there, `${from} does not contain:\n${code}`).toBe(true)
    }
  })
  it('links to files that exist', () => {
    for (const [, target] of text.matchAll(/\]\(([^)#]+)[^)]*\)/g)) if (!target!.startsWith('http')) expect(existsSync(new URL(target!, folder)), target).toBe(true)
  })
})
it('the rulebook stands on its own, without the demo game', () => {
  expect(checkContent([CORE, rulesPack(loadDefinitions(CONTENT_DIR))]).issues.map(formatIssue)).toEqual([])
})
it('changes in the recipes fit what they change', () => {
  const changes = recipes.flatMap((name) => blocks(read(name)).filter((b) => b.language === 'yaml' && /^change: (?!character)/m.test(b.code)).map((b) => ({ data: parse(b.code) as unknown, source: name, layer: 'a game' })))
  expect(changes.length).toBeGreaterThan(0)
  expect(checkContent([CORE, rulesPack([...loadDefinitions(), ...changes])]).issues.map(formatIssue)).toEqual([])
})
it('the content in the recipes is valid', () => {
  const examples = recipes.flatMap((name) => blocks(read(name)).filter((b) => b.language === 'yaml' && !b.story && b.code.startsWith('id:')).map((b) => ({ data: parse(b.code) as unknown, source: name })))
  expect(examples.length).toBeGreaterThan(2)
  expect(checkContent([CORE, rulesPack([...loadDefinitions(), ...examples])]).issues.map(formatIssue)).toEqual([])
})
