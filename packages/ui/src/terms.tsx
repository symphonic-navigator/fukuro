/** @jsxImportSource react */
// Words of the rules inside of texts. They have a color, and whoever wants to know what they mean presses them: docs/cookbook/explain-a-word.md. What opens then: apps/studio/src/gui/Notes.tsx.
import { createContext, useContext, useMemo, type ReactNode } from 'react'

export interface Term { id: string; name: string; text: string; /** All its spellings, exactly as they stand in texts. */ words: readonly string[] }
const plain = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Finds the words that have an explanation. */
export class Glossary {
  readonly terms: readonly Term[]
  readonly #of = new Map<string, Term>()
  readonly #find: RegExp | null
  constructor(terms: readonly Term[]) {
    this.terms = [...terms].sort((a, b) => a.name.localeCompare(b.name))
    for (const term of terms) for (const word of term.words) if (!this.#of.has(word)) this.#of.set(word, term)
    // The longest first, or "Will" would be found inside of "Will save".
    const words = [...this.#of.keys()].sort((a, b) => b.length - a.length)
    this.#find = words.length === 0 ? null : new RegExp(`(?<![\\p{L}\\d-])(?:${words.map(plain).join('|')})(?![\\p{L}\\d-])`, 'gu')
  }
  term(id: string): Term | undefined { return this.terms.find((it) => it.id === id) }
  /** The text in pieces. A word is marked where it stands first, and `without` never: nobody explains a word with itself. */
  split(text: string, without: readonly string[] = []): (string | { word: string; term: Term })[] {
    if (!this.#find) return [text]
    const out: (string | { word: string; term: Term })[] = []
    const seen = new Set(without)
    let from = 0
    for (const { 0: word, index } of text.matchAll(this.#find)) {
      const term = this.#of.get(word)!
      if (seen.has(term.id)) continue
      seen.add(term.id)
      if (index > from) out.push(text.slice(from, index))
      out.push({ word, term })
      from = index + word.length
    }
    if (from < text.length) out.push(text.slice(from))
    return out
  }
  /** What a text speaks of. */
  in(text: string, without: readonly string[] = []): Term[] { return this.split(text, without).flatMap((it) => (typeof it === 'string' ? [] : [it.term])) }
}
export const Glossaries = createContext<Glossary | null>(null)

/** A text of the rules, with its words marked. They work inside of a button as well. Without a glossary around it: just the text. */
export function Told({ children, without }: { children: string; without?: readonly string[] | undefined }): ReactNode {
  const glossary = useContext(Glossaries)
  const pieces = useMemo(() => glossary?.split(children, without) ?? [children], [glossary, children, without])
  return <>{pieces.map((it, i) => (typeof it === 'string' ? it : <span key={i} className="ui-term" data-term={it.term.id}>{it.word}</span>))}</>
}
