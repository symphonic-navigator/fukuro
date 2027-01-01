// The page of a hero, ready to be shown: the numbers, what they are made of, and who decides in a fight.
import type { Hero, Pages } from '@fukuro/game'
import { LONGEST_NAME, look, progressOf, type Content, type CreatureState, type GameState } from '@fukuro/rules'
import { nextChoice } from '../game/level.ts'
import { numbersOf, signed, type Figure, type Numbers } from '../game/numbers.ts'
import type { Studio } from '../studio.ts'
import { regardsAt } from './regards.ts'
import { goingAlong } from '../game/rises.ts'
import { growthOf } from './screen.ts'

const count = (n: number): string => n.toLocaleString('en')
/** What somebody is and has learned, in words. */
export function whatOf(state: GameState, content: Content, id: string): { classes: string; kin: string } {
  const creature = state.creatures[id]!
  return {
    classes: creature.progressions.filter((p) => p.id.startsWith('class.')).map((p) => `${content.progression(p.id).name} ${p.level}`).join(', '),
    kin: creature.ancestry ? content.ancestry(creature.ancestry).name : creature.definition ? content.creature(creature.definition).type : '',
  }
}
/** Whom somebody belongs to: animals, familiars, whoever has been summoned. */
export function masterOf({ creatures }: Pick<GameState, 'creatures'>, id: string): { id: string; name: string } | null {
  const master = creatures[creatures[id]?.link?.to ?? '']
  return master ? { id: master.id, name: master.name } : null
}
/** Who belongs to somebody and is alive. */
export const companionsWith = ({ creatures }: Pick<GameState, 'creatures'>, id: string): CreatureState[] => Object.values(creatures).filter((it) => it.link?.to === id && !it.dead)
/** How far it is to the next level. Null: goes up no levels. */
export function progressFor(state: GameState, content: Content, id: string): Pages['hero']['data']['progress'] {
  // A companion goes up with its master.
  if (state.creatures[id]!.link) return null
  const { level, experience, from, next, ready } = look(state, content, (w) => progressOf(w, id))
  if (level === 0) return null
  return { level, words: next === null ? 'the highest there is' : `${count(experience)} of ${count(next)}`, share: next === null ? 1 : Math.min(1, (experience - from) / Math.max(1, next - from)), ready }
}
/** The numbers are only counted again when something has changed. */
const known = new WeakMap<GameState, Map<string, Numbers>>()
export function numbersFor(state: GameState, id: string, content: Content): Numbers {
  let all = known.get(state)
  if (!all) known.set(state, (all = new Map()))
  let numbers = all.get(id)
  if (!numbers) all.set(id, (numbers = numbersOf(state, id, content)))
  return numbers
}
const figureOf = ({ key, name, value, text, parts, note, dim }: Figure): Pages['hero']['data']['main'][number] => ({
  id: key, name, value, text, note: note ?? null, dim: dim ?? false, parts: parts.filter((it) => it.value !== 0).map((it) => ({ name: it.label, kind: it.type === 'untyped' ? null : it.type, value: signed(it.value), counts: it.counts })),
})
export function heroPageOf(studio: Studio, hero: Hero): Pages['hero'] {
  const { desk: open, session: running, tale } = studio
  const [desk, session] = [open!, running!]
  const { content, snapshot: { shown } } = session
  const { id } = hero
  const creature = shown.creatures[id]!
  const n = numbersFor(shown, id, content)
  const [main, scores, skills] = [n.main.map(figureOf), n.scores.map(figureOf), n.skills.map(figureOf)]
  const master = goingAlong(shown, content).get(id)
  const choosing = creature.link?.by === undefined ? null : look(shown, content, (w) => growthOf(w, id))
  return {
    data: {
      hero, acting: n.acting, main, scores, skills, about: [...main, ...scores, ...skills].find((it) => it.id === desk.chosen) ?? main[0]!, progress: progressFor(shown, content, id),
      effects: hero.effects.map((it) => ({ ...it, text: n.effects.find((e) => e.name === it.name)?.text ?? null })), abilities: n.traits,
      leanings: n.leanings, regards: tale ? regardsAt(tale, 'sheet', id) : [],
      computer: creature.controller === 'ai', naming: creature.link?.by === undefined || shown.encounter ? null : { longest: LONGEST_NAME },
      choosing, goesUpWith: master ? { id: master, name: shown.creatures[master]!.name } : null,
      grows: creature.link?.by === undefined ? null : { next: nextChoice(shown, content, id) },
      companions: companionsWith(shown, id).map((it) => { const { classes, kin } = whatOf(shown, content, it.id); return { id: it.id, name: it.name, what: [classes, kin].filter(Boolean).join(', ') } }),
    },
    orders: {
      name: (name) => { if (name.trim() !== '') studio.dress({ type: 'name', actor: id, name: name.trim() }) },
      leaveToComputer: (on) => session.setController(id, on ? 'ai' : 'player'),
      openLevels: () => { if (master && !choosing) desk.select(master); desk.open('level') }, openReactions: () => desk.open('reactions'), openPortrait: () => desk.open('portrait'),
      show: (other) => { if (desk.party.includes(other)) desk.select(other) },
    },
  }
}
