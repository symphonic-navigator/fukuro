// How many things in the bag, or on the other side, would make somebody better: the number at each face.
// Everything is tried on for everybody, so it is done a little at a time, between two frames.
import { stacksOf } from '@fukuro/crpg'
import { BAG, itemsIn, keeperOf } from '@fukuro/rules'
import { useEffect, useState } from 'react'
import type { Studio } from '../studio.ts'
import { fitFor, likeOf, showsFit } from './things.ts'

/** So long it may keep the picture waiting, in milliseconds. */
const SLICE = 5
/** What there is to try on, as questions that are answered one by one. Null: this page has no such numbers. */
export function questionsOf(studio: Studio): (() => string | null)[] | null {
  const { desk, tale } = studio
  const session = studio.session
  const goods = tale?.goods ?? null
  if (!desk || !session || !showsFit(studio) || (desk.page !== 'gear' && !goods)) return null
  const { content, snapshot: { state } } = session
  const things = goods
    ? goods.lines('there').map(({ spec: { item, ...rest }, items, key }) => ({ like: { base: item, ...rest }, id: items[0] ?? null, key }))
    : stacksOf(tale?.goodsDeps ?? { content }, itemsIn(state, BAG), (it) => keeperOf(state, it.id)).filter((it) => !it.keeper).map(({ items, key }) => ({ like: likeOf(state.items[items[0]!]!), id: items[0]!, key }))
  // Whoever the page is about comes first: most of it is known already.
  const party = [...desk.party].sort((a, b) => Number(b === desk.selected) - Number(a === desk.selected))
  return party.flatMap((who) => things.map(({ like, id, key }) => () => { const fit = fitFor(state, content, who, like, id, key); return fit?.level === 'good' && !fit.has ? who : null }))
}
export function useWaiting(studio: Studio): Readonly<Record<string, number>> {
  const [counts, setCounts] = useState<Readonly<Record<string, number>>>({})
  const state = studio.session?.snapshot.state
  const about = studio.tale?.goods ?? studio.desk?.page
  useEffect(() => {
    const questions = questionsOf(studio)
    if (!questions) return setCounts({})
    const found: Record<string, number> = {}
    let timer: ReturnType<typeof setTimeout>
    let at = 0
    const go = () => {
      const began = performance.now()
      while (at < questions.length && performance.now() - began < SLICE) { const who = questions[at++]!(); if (who) found[who] = (found[who] ?? 0) + 1 }
      if (at < questions.length) timer = setTimeout(go, 16)
      else setCounts(found)
    }
    timer = setTimeout(go, 60)
    return () => clearTimeout(timer)
  }, [studio, state, about])
  return counts
}
