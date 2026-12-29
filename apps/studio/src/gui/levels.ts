// What the page of the levels of difficulty shows and does.
import type { LevelExample, Pages } from '@fukuro/game'
import { duelUnder, levelGroups, levelName, levelProblem, levelsIn, levelSummary, levelValues, rivalFor, runSettingsOf, settingsOfChoice, tagOf, type Duel } from '@fukuro/crpg'
import { look } from '@fukuro/rules'
import { settingsUnder } from '@fukuro/story'
import { OWN, type Leveling } from '../game/leveling.ts'
import type { Studio } from '../studio.ts'

const percent = (n: number): string => `${n} %`
/** Who shows what the numbers do: one of the party, or before the game whoever will be in it. */
function exampleOf(studio: Studio, { choice, choosing: { content, rules } }: Leveling): LevelExample | null {
  const { state, heroes } = studio.shownWith()
  const settings = studio.usualSettings()
  const hero = heroes.find((id) => state.creatures[id] && !state.creatures[id]!.dead)
  if (hero === undefined) return null
  const foe = rules.example ?? rivalFor(content, look(state, content, (w) => w.stat(hero, 'level').total))
  if (foe === null) return null
  const under = (said: ReturnType<typeof settingsOfChoice>): Duel => duelUnder(state, content, hero, foe, runSettingsOf(said ? settingsUnder(settings, said) : settings))
  const [now, usual] = [under(settingsOfChoice(content, choice)), under(null)]
  const { name } = state.creatures[hero]!
  const row = (words: string, of: (it: Duel) => string) => ({ name: words, value: of(now), usual: of(usual) })
  return {
    hero: { id: hero, name }, foe: { key: foe, name: now.name },
    rows: [
      row(`${now.name} hits ${name}`, (it) => percent(it.hits)), row('With one blow', (it) => String(it.damage)), row('Critical', (it) => (it.critical === null ? 'never' : String(it.critical))),
      row(`${name} hits back`, (it) => percent(it.hit)), row(`Hit points of ${now.name}`, (it) => String(it.hp)),
    ],
  }
}
/** Working it out takes a moment, and most of the time nothing has changed. */
const seen = new WeakMap<Leveling, { choice: object; example: LevelExample | null }>()
export function levelsSheet(studio: Studio): Pages['difficulty'] {
  const page = studio.leveling!
  const { choice, choosing, at } = page
  const { content, rows, rules, taken } = choosing
  const values = levelValues(rows, content, choice)
  const base = levelValues(rows, content, { level: choice.level })
  const levels = levelsIn(content)
  const now = levels.find((it) => it.id === choice.level)
  if (seen.get(page)?.choice !== choice) seen.set(page, { choice, example: exampleOf(studio, page) })
  const note = (id: string, playing: boolean) => (playing ? 'You play this now' : '')
  const own = page.own
  return {
    data: {
      running: taken !== null, current: page.current, problem: page.problem, text: choice.own ? '' : now?.text ?? '', summary: levelSummary(rows, values), from: choice.own ? now?.name ?? null : null,
      levels: [
        ...levels.map((it) => ({ id: it.id, name: it.name, note: note(it.id, taken?.level === it.id && !taken.own), on: at === it.id, own: false, problem: levelProblem(choosing, { level: it.id }) })),
        ...(rules['own-level'] || taken?.own ? [{ id: OWN, name: 'Your own', note: note(OWN, taken?.own !== undefined && own === taken) || (own ? `From ${levelName(content, { level: own.level })}` : 'Change anything'), on: at === OWN, own: true, problem: own && levelProblem(choosing, own) }] : []),
      ],
      bigger: rows.filter((row) => tagOf(row, values[row.setting]!) === 'bigger').map((row) => row.name),
      groups: levelGroups(rows).map(({ name, rows: lines }) => ({ name, rows: lines.map((row) => {
        const i = values[row.setting]!
        const { value: _, name: shown, text } = row.options[i]!
        const before = base[row.setting]!
        const open = row.options.flatMap((it, k) => (it.open ? [k] : []))
        return { id: row.setting, name: row.name, value: shown, text, tag: tagOf(row, i), was: before === i ? null : row.options[before]!.name, least: !open.some((k) => k < i), most: !open.some((k) => k > i), settled: !rules['own-level'] || open.length < 2 }
      }) })),
      example: seen.get(page)!.example,
    },
    orders: { look: (id) => page.look(id), turn: (setting, by) => page.turn(setting, by), undo: (setting) => page.undo(setting), undoAll: () => page.undoAll(), take: () => page.take(), leave: () => page.leave() },
  }
}
