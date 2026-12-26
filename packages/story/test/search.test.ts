// The chunker for the semantic search reads lines instead of YAML. Here it has to agree with the real reader.
import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { parseDefinitions, readFiles } from '../src/node.ts'

const root = new URL('../../../', import.meta.url).pathname
interface Chunk { path: string, anchor: string, embed: string, line: number, error?: string }
interface Definition { id: string, summary?: string, nodes?: { id: string, text?: string, lines?: { text: string }[] }[] }
const chunk = (files: { path: string, content: string }[]) => execFileSync('python3', [`${root}.shiori/chunkers/story.py`], { input: files.map((f) => JSON.stringify(f)).join('\n'), encoding: 'utf8' }).split('\n').filter(Boolean).map((l) => JSON.parse(l) as Chunk)

describe.each(['stories/tavern', 'packages/story/examples/tavern', 'packages/story/examples/greenhouse'])('the search finds everything in %s', (folder) => {
  const files = readFiles(root + folder)
  const definitions = files.flatMap((f) => parseDefinitions(f.text, f.path)).map((d) => d.data as Definition).filter((d) => d.id !== 'settings' && !d.id.startsWith('playthrough.'))
  const chunks = chunk(files.map((f) => ({ path: f.path, content: f.text })))
  it('has every definition and every node', () => {
    expect(chunks.map((c) => c.anchor).sort()).toEqual(definitions.flatMap((d) => [d.id, ...(d.nodes ?? []).map((n) => `${d.id}/${n.id}`)]).sort())
  })
  it('compares the whole summary and everything that is said', () => {
    const embed = new Map(chunks.map((c) => [c.anchor, c.embed]))
    for (const d of definitions) {
      if (d.summary) expect(embed.get(d.id)).toContain(d.summary)
      for (const n of d.nodes ?? []) for (const text of [n.text, ...(n.lines ?? []).map((l) => l.text)]) if (text) expect(embed.get(`${d.id}/${n.id}`)).toContain(text)
    }
  })
  it('names the right line', () => {
    for (const c of chunks) expect(files.find((f) => f.path === c.path)!.text.split('\n')[c.line - 1]).toContain(c.anchor.split('/').at(-1))
  })
})
it('refuses text over several lines instead of losing it', () => {
  expect(chunk([{ path: 'a.yaml', content: 'id: item.a\nsummary: >\n  Long.\n' }])[0]!.error).toMatch(/one line/)
})
