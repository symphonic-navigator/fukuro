// The recipes for stories have to work: agents copy them without asking.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkStory, createStory, readContent, StoryContent } from '../src/index.ts'
import { loadProject, parseDefinitions, readFiles, stamp } from '../src/node.ts'

const cookbook = new URL('../../../docs/cookbook/', import.meta.url).pathname
const folder = new URL('../examples/tavern', import.meta.url).pathname
/** Mistakes that a recipe makes on purpose. */
const ON_PURPOSE: Record<string, string[]> = { 'change-a-dialogue-from-outside.md': ['protected'] }
/** What the reader is told to take away. */
const MISTAKE = /^reword:\n {2}- .*good-night.*\n/m

const recipes = readdirSync(cookbook).flatMap((name) => {
  const text = readFileSync(cookbook + name, 'utf8')
  const blocks = [...text.matchAll(/^( *)<!-- story: tavern -->\n *```yaml\n([\s\S]*?)^ *```$/gm)].map(([, indent, code]) => code!.split('\n').map((l) => l.slice(indent!.length)).join('\n'))
  if (blocks.length === 0) return []
  return [{ title: name, name, blocks }, ...(name in ON_PURPOSE ? [{ title: `${name}, corrected`, name, blocks: blocks.map((b) => b.replace(MISTAKE, '')) }] : [])]
})
describe('recipes for stories', () => {
  it('are there', () => expect(recipes.length).toBeGreaterThan(4))
  it.each(recipes)('$title works', async ({ title, name, blocks }) => {
    const project = await loadProject(folder)
    // The biggest quest of the tavern stays out: it is checked elsewhere, and would only take time here.
    const files = stamp([...readFiles(folder).filter((f) => !f.path.endsWith('lucky-bell.yaml')), { path: name, text: blocks.join('---\n') }])
    const mine = parseDefinitions(files.at(-1)!.text, name)
    const ids = new Set(mine.map((d) => (d.data as { id: string }).id))
    const others = files.slice(0, -1).flatMap((f) => parseDefinitions(f.text, f.path)).filter((d) => !ids.has((d.data as { id: string }).id))
    // People from the recipe are there, too.
    const people = [...ids].filter((id) => id.startsWith('character.'))
    const casts = Object.fromEntries(Object.entries(project.casts).slice(0, 1).map(([cast, world]) => [cast, { ...world, here: [...world.here, ...people] }]))
    const { content, problems } = readContent({ definitions: [...others, ...mine], vocabulary: project.host.vocabulary, hooks: [...project.content.hooks.values()] })
    expect(problems).toEqual([])
    const report = checkStory(content, { host: project.host, casts, budget: { situations: 6000, steps: 60_000 } })
    const wrong = report.problems.filter((p) => p.severity === 'error' || (p.file === name && p.code !== 'never-reached'))
    expect([...new Set(wrong.map((p) => p.code))], JSON.stringify(wrong, null, 1)).toEqual((title === name && ON_PURPOSE[name]) || [])
  }, 30_000)
  it('the loop of a game in start-a-story.md runs', async () => {
    const { content, host, casts } = await loadProject(folder)
    const story = createStory({ content, host })
    let { game } = story.start(casts['gruff'], { seed: 7 })
    let step = story.talk(game, { with: 'character.innkeeper' })
    while (step.status === 'talking') {
      const { lines, options } = step.talk.view // show these
      const picked = options.findLast((o) => o.state === 'open')! // the player decides
      step = story.choose(step.talk, picked.id)
    }
    if (step.status === 'ended' || step.status === 'paused') game = step.commit.game
    // Paused, or after any commit: is there something to do, such as a fight?
    const next = story.next(game)
    const save = story.save(game) // at any time; a conversation that is still open starts again
    expect([content instanceof StoryContent, next.action, story.load(save).game]).toEqual([true, null, game])
  })
})
