// Which hint is due right now, and what the player has read. The hints themselves: packages/game/src/hints.ts.
import { hintFor, HINTS, type FirstHint, type HintMoment } from '@fukuro/game'
import { currentActor, look, spellbooks } from '@fukuro/rules'
import { settingsOf } from '@fukuro/crpg'
import { personOf } from '../ui/people.tsx'
import { openChapter } from './book.ts'
import type { Studio } from '../studio.ts'

export const hintsOfGame = (studio: Studio): readonly FirstHint[] => [...studio.backstage.code.hints, ...HINTS.filter((it) => !studio.backstage.code.hints.some((o) => o.id === it.id))]

export function momentsNow(studio: Studio): ReadonlySet<HintMoment> {
  const found = new Set<HintMoment>()
  const { tale, session, commander, mode } = studio
  if (mode !== 'play' || !session || openChapter(studio) !== null || studio.paused) return found
  const { state, busy, question } = session.snapshot
  const party = state.party.filter((m) => m.as !== 'reserve' && state.creatures[m.creature]).map((m) => personOf(state, m.creature))
  if (tale && !tale.fighting) {
    if (!tale.roaming || tale.aims || tale.goods || tale.night || tale.asking || tale.showing) return found
    found.add('road')
    if (tale.signs.length > 0) found.add('sign')
    if (tale.around.length > 0) found.add('around')
    if (studio.desk?.preparing.isThere) found.add('prepare')
    if (party.some((p) => p.hp <= (p.max * 2) / 3)) found.add('hurt')
  } else {
    const actor = commander?.actor ?? null
    if (busy || question || session.score.open || !state.encounter || state.encounter.winner !== null) return found
    if (party.some((p) => !p.up && !p.dead) && tale && settingsOf(tale.deps).falling !== 'dies') found.add('down')
    if (actor && currentActor(state.encounter) === actor) {
      found.add('turn')
      if (party.filter((p) => p.up).length > 1) found.add('partner')
      if (state.encounter.ended.length > 0) found.add('ended')
      if (look(state, session.content, (w) => spellbooks(w, actor).length > 0)) found.add('spells')
      if (commander?.hint()?.openings?.length) found.add('openings')
    }
  }
  if (party.some((p) => p.effects.length > 0)) found.add('effect')
  if (party.some((p) => p.level !== null)) found.add('level')
  return found
}
export const dueHint = (studio: Studio): FirstHint | null => (studio.settings.hints ? hintFor(hintsOfGame(studio), momentsNow(studio), studio.hintsRead) : null)
