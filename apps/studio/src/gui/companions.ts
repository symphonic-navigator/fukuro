// The page about people, ready to be shown: what they think of the player and of each other, and why. Only what the story shows for "page" gets here.
import type { Acquaintance, Hero, Pages } from '@fukuro/game'
import { fateOf, type Regard as Known } from '@fukuro/story'
import { signed } from '@fukuro/ui'
import { knownTo, namedBy, wayShown } from '../story/shown.ts'
import type { Studio } from '../studio.ts'
import { regardFor } from './regards.ts'

/** So many memories of one person. Older ones are only in the number. */
const MOST = 40
const FATES = { alive: null, unconscious: null, dead: 'Dead', departed: 'Gone' } as const

export function companionsOf({ tale: open }: Pick<Studio, 'tale'>, party: readonly Hero[]): Pages['companions'] {
  const tale = open!
  const { story, now } = tale
  const { content } = story
  const { main } = story.host.party(now.world)
  const keys = knownTo(tale)
  const values = content.all('state').filter((def) => def.kind === 'number' && (def.owner === 'pair' || def.owner === 'character') && wayShown(story, def.id, 'page'))
  const isOf = (id: string) => values.some((def) => def.id === id)
  const moves = story.moves(now).filter((m) => isOf(m.state)).reverse()
  // Whoever is only told how somebody has reacted does not learn where they stand.
  const toPage = (it: Known) => { const it_ = regardFor(it); return it.as === 'reaction' ? { ...it_, step: null, good: null } : it_ }
  const personOf = (key: string): Acquaintance => {
    const id = tale.creatureOf(key)
    const hero = party.find((it) => it.id === id)
    const minds = content.find('character', key)?.minds ?? {}
    const toward = (it: string | null) => (it === main ? null : it)
    const about = (other: string) => story.regards(now, 'page', key, other).filter((it) => isOf(it.state))
    const regards = [...about(main), ...keys.filter((it) => it !== key).flatMap((it) => about(it).filter((r) => r.toward !== null))]
    const own = moves.filter((m) => m.of === key)
    const memories = own.slice(0, MOST).map((m) => {
      const def = content.find('state', m.state)!
      return {
        value: m.state, toward: toward(m.toward), by: wayShown(story, m.state, 'page') === 'number' ? signed(m.by) : null, good: m.good,
        text: m.because ?? 'Something that happened.',
        deeds: m.deeds.map((deed) => ({ name: content.settings.deeds[deed] ?? deed, good: def.better === 'neither' ? null : ((minds[m.state]?.[deed] ?? 0) > 0) === (def.better === 'higher') })),
      }
    })
    // What was there before anything happened, so that the numbers add up.
    const before = regards.flatMap(({ state, toward: other, as, value, good }) => {
      const rest = value - own.filter((m) => m.state === state && m.toward === other).reduce((sum, m) => sum + m.by, 0)
      return as === 'number' && rest !== 0 && own.length <= MOST ? [{ value: state, toward: toward(other), by: signed(rest), good: good === null ? null : rest > 0 === (content.find('state', state)!.better === 'higher'), text: 'From before.', deeds: [] }] : []
    })
    return {
      key, id, name: namedBy(tale, key), line: hero ? [hero.kin, hero.classes].filter(Boolean).join(', ') : '', mine: hero !== undefined, gone: FATES[fateOf(now.story, key)],
      regards: regards.map((it) => ({ value: it.state, toward: toward(it.toward), now: toPage(it) })),
      learned: story.learned(now, key).filter((it) => isOf(it.state)).map(({ state, name, good }) => ({ value: state, name, good })),
      memories: [...memories, ...before],
    }
  }
  return {
    data: {
      you: { id: tale.creatureOf(main) ?? main, name: namedBy(tale, main) },
      values: values.map((def) => ({ id: def.id, name: def.name ?? def.id })),
      shared: story.regards(now, 'page', main).filter((it) => it.of === null && it.as !== 'reaction').map(regardFor),
      people: keys.map(personOf),
    },
    orders: {},
  }
}
