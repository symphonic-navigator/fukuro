// The plan for preparing and the card that gets the party ready, as data for their pages. What the buttons do: game/preparing.ts. The rules: packages/crpg/src/preparing.ts.
import { buffIn, fightsWorth, holdsNow, MANY_FIGHTS, plannedOn, prepAhead, prepLine, prepLines, prepPart, PREP_PARTS, prepSums, prepWork, prepWorth, type PrepBoard, type PrepBuff, type PrepGain, type PrepPart, type PrepPlan, type PrepSums, type PrepWay, type PrepWork } from '@fukuro/crpg'
import type { Pages, PrepAbout, PrepMissing, PrepRow, PrepSupply } from '@fukuro/game'
import type { Content } from '@fukuro/rules'
import { signed } from '@fukuro/ui'
import { goTo } from '../game/book.ts'
import { countedIn, lengthOf, PART_NAMES } from '../game/preparing.ts'
import { symbolOfAction } from '../game/symbols.ts'
import type { Studio } from '../studio.ts'

const SCORES: Record<string, string> = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' }
const STATS: Record<string, string> = {
  ac: 'armor class', attack: 'attack', 'damage.weapon': 'damage', 'damage.spell': 'spell damage', 'save.all': 'saves', 'save.fort': 'Fortitude', 'save.ref': 'Reflex', 'save.will': 'Will', 'skill.all': 'skills', speed: 'speed', hp: 'hit points', initiative: 'initiative', cmb: 'maneuvers', cmd: 'defense against maneuvers', 'spell-dc': 'the difficulty of spells', 'spell-resistance': 'spell resistance', 'fast-healing': 'fast healing', concentration: 'concentration',
}
/** What a number is called, or null: it says nothing to a player. */
function statWords(stat: string, content: Content): string | null {
  const [kind, of = ''] = stat.split('.')
  return STATS[stat] ?? (kind === 'score' ? SCORES[of] ?? null : kind === 'ability-check' && SCORES[of] ? `${SCORES[of]} checks` : kind === 'skill' && content.has(stat) ? content.skill(stat)?.name ?? null : kind === 'resist' ? `resistance to ${content.damageType(of)?.name?.toLowerCase() ?? of}` : null)
}
const effectOf = (gains: readonly PrepGain[], content: Content): string => gains.flatMap((g) => { const words = statWords(g.stat, content); return words ? [`${words} ${signed(g.by)}`] : [] }).join(', ')
const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)
const signOf = (content: Content, id: string) => ({ id, name: content.action(id).name, ...symbolOfAction(content.action(id), content) })

/** What the plan is on a rested day. It is asked for with every picture of the page, so it is kept until board or plan are others. */
let kept: { board: PrepBoard; plan: PrepPlan; all: PrepWork; fights: number } | null = null
function dayOf(board: PrepBoard, plan: PrepPlan): { all: PrepWork; fights: number } {
  if (kept?.plan !== plan || (kept.board !== board && (kept.board.buffs !== board.buffs || kept.board.rested !== board.rested))) kept = { board, plan, all: prepWork(board, plan, 'worst', { rested: true }), fights: fightsWorth(board, plan) }
  return kept
}
/** Whose spells a line is about: the one who is looked at, the chosen one, whoever casts it by this plan, or whoever has most left. */
function wayOf(plan: PrepPlan, all: PrepWork, buff: PrepBuff, looked: string | null): PrepWay {
  const find = (who: string | null | undefined) => buff.ways.find((w) => w.who === who)
  return (buff.aim === 'self' ? find(looked) : undefined) ?? find(prepLine(plan, buff.id).by) ?? find(all.casts.find((c) => c.buff === buff.id)?.by) ?? [...buff.ways].sort((a, b) => (all.left[a.pool] === all.left[b.pool] ? 0 : all.left[b.pool]! - all.left[a.pool]!))[0]!
}

export function preparationsOf(studio: Studio): Pages['preparations'] {
  const desk = studio.desk!
  const { preparing } = desk
  const road = preparing.road!
  const { board, plan, settings, kept: own } = road
  const { content, people, calm } = board
  const nameOf = (id: string) => calm.creatures[id]!.name
  const { all, fights } = dayOf(board, plan)
  const parts = PREP_PARTS.map((id) => ({ id, buffs: prepLines(board, plan, id) }))
  const keys = parts.flatMap(({ buffs }) => buffs.flatMap((b) => (b.aim === 'all' ? [`${b.id} *`] : people.map((p) => `${b.id} ${p}`))))
  // A line that has gone to another part, or lost its hero, keeps the light as long as it is there.
  const [chosen, whom] = (desk.chosen ?? '').split(' ')
  const now = desk.chosen === 'nights' && settings.nights ? 'nights' : keys.includes(desk.chosen ?? '') ? desk.chosen! : keys.find((k) => k.startsWith(`${chosen} `)) ?? (settings.nights && keys.length === 0 ? 'nights' : keys[0] ?? null)
  const at = now === null || now === 'nights' ? undefined : buffIn(board, now.split(' ')[0]!)
  const who = at && at.aim !== 'all' ? now!.split(' ')[1]! : people.includes(whom ?? '') ? whom! : people.includes(desk.selected!) ? desk.selected! : people[0]!
  const part: PrepPart = at ? prepPart(plan, at) : 'day'
  const missOf = (id: string) => all.misses.find((m) => m.buff === id)
  const supplyOf = (way: PrepWay, lacks = 0): PrepSupply => ({ kind: way.kind, who: way.who, name: nameOf(way.who), level: way.level, left: all.left[way.pool]!, of: board.rested[way.pool]!, lacks, pool: way.pool })
  const rowOf = (buff: PrepBuff): PrepRow => {
    const { id, aim, whom: can } = buff
    const on = plannedOn(plan, buff)
    const short = missOf(id)?.on ?? []
    const way = wayOf(plan, all, buff, at === buff ? who : null)
    const cell = (person: string, group: readonly string[]) => {
      const planned = group.some((p) => on.includes(p))
      const works = group.map((p) => holdsNow(board, id, p) ?? null)
      const running = works.every((it) => it !== null) ? works[0]! : null
      const vain = group.every((p) => !can.includes(p) || prepWorth(board, plan, buff, p).vain)
      const no = planned && group.some((p) => short.includes(p))
      return {
        who: person, can: group.some((p) => can.includes(p)), on: planned, vain, short: no, left: running && (running.left === Infinity ? 1 : Math.min(1, running.left / running.of)),
        words: no ? 'nothing left for it' : planned ? (vain ? 'planned, in vain' : running ? `in place, ${lengthOf(running.left)}${running.left === Infinity ? '' : ' left'}` : 'planned') : vain ? 'would be in vain' : 'not planned',
      }
    }
    return { ...signOf(content, id), aim, lasts: lengthOf(way.rounds), planned: on.length > 0, supply: supplyOf(way, aim === 'all' ? Math.min(1, short.length) : aim === 'several' ? Math.ceil(short.length / way.count) : short.length), cells: aim === 'all' ? [cell('*', people)] : people.map((p) => cell(p, [p])) }
  }
  const plain = prepSums(board, plan, null)
  const then = prepSums(board, plan, part)
  const about = (buff: PrepBuff): PrepAbout => {
    const { id, aim, ways, whom: can } = buff
    const { gains, vain, because } = prepWorth(board, plan, buff, who)
    const works = can.includes(who)
    const way = wayOf(plan, all, buff, who)
    const supply = supplyOf(way)
    const today = board.now[way.pool]!
    const casts = [...new Set(all.casts.filter((c) => c.buff === id).map((c) => nameOf(c.by)))]
    const line = prepLine(plan, id)
    const usedBy = (p: PrepPart) => all.casts.filter((c) => { const b = buffIn(board, c.buff)!; return prepPart(plan, b) === p && c.by === way.who && b.ways.find((w) => w.who === c.by)!.pool === way.pool }).length
    const goes = ([['day', 'for the day'], ['fight', 'for each fight'], ['worst', 'for the worst']] as const).filter(([p]) => usedBy(p) > 0).map(([p, words]) => `${usedBy(p)} ${words}`)
    const has = supply.kind === 'prepared' ? `has prepared it ${times(supply.of)}` : supply.kind === 'uses' ? `can do it ${times(supply.of)} a day` : `can cast ${count(supply.of, 'spell')} of level ${supply.level} a day, whichever they are`
    const spells = supply.kind === 'cantrip' ? 'It is never used up.' : supply.kind === 'prepared' && supply.of === 0 ? `${supply.name} has not prepared it. That is done on the page for spells.` : `${supply.name} ${has}: ${[...goes, `${supply.left || 'none'} free`].join(', ')}.${today < supply.of ? ` Left today: ${today || 'none'}.` : ''}`
    const effect = effectOf(gains, content)
    return {
      ...signOf(content, id), text: content.action(id).text ?? '', who: aim === 'all' ? null : who, whose: aim === 'all' ? 'For all of you' : nameOf(who),
      effect: !works ? (aim === 'self' ? 'cannot cast it, and it only works on the caster' : 'it does not work here') : vain ? `in vain${because ? `. ${because} does as much or more` : ''}` : effect || 'it helps in its own way', good: works && !vain,
      by: line.by, byWords: line.by ? nameOf(line.by) : casts.join(', ') || (aim === 'self' ? 'each for themselves' : 'whoever can'), canTurnCaster: preparing.casters(buff).length > 1, when: PART_NAMES[prepPart(plan, buff)],
      supplies: ways.length > 1 ? [...new Map(ways.map((w) => [w.who, supplyOf(w)])).values()] : [], spells, problem: missOf(id) ? `${upper(missOf(id)!.why)}.` : null,
      sums: ([['ac', 'Armor class'], ['attack', 'Attack'], ['fort', 'Fortitude'], ['ref', 'Reflex'], ['will', 'Will']] as [keyof PrepSums, string][]).map(([key, name]) => ({ name, from: plain[who]![key], to: then[who]![key] })),
    }
  }
  return {
    data: {
      people: people.map((id) => ({ id, name: nameOf(id), from: plain[id]!.ac, to: then[id]!.ac })),
      parts: parts.map(({ id, buffs }) => {
        const ids = new Set(buffs.map((b) => b.id))
        const casts = all.casts.filter((c) => ids.has(c.buff)).length
        const short = all.misses.filter((m) => ids.has(m.buff)).length
        return { id, name: PART_NAMES[id], rows: buffs.map(rowOf), casts, counted: countedIn(board, casts), short, fights: id !== 'fight' || casts === 0 || short > 0 ? null : fights >= MANY_FIGHTS ? `${MANY_FIGHTS} fights and more` : count(fights, 'fight') }
      }),
      part, nights: settings.nights ? own.nights : null, now, about: at ? about(at) : null, suggested: own.plan === null, canUndo: preparing.canUndo, said: preparing.said,
    },
    orders: {
      toggle: (id, person) => preparing.toggle(id, person), toggleAll: (id) => preparing.toggleAll(id), turnCaster: (id, by) => preparing.turnCaster(id, by), turnPart: (id, by) => preparing.turnPart(id, by),
      setNights: (on) => preparing.setNights(on), suggest: () => preparing.suggest(), undo: () => preparing.undo(), prepare: (id) => preparing.prepare(partOf(id)),
    },
  }
}
const partOf = (id: string): PrepPart => PREP_PARTS.find((it) => it === id) ?? 'fight'

// ---- getting ready ----

/** How it stands with a part: what is missing, or how long it still holds. */
export function standOf(board: PrepBoard, plan: PrepPlan, part: PrepPart): { words: string; whole: boolean; work: PrepWork } {
  const work = prepWork(board, plan, part)
  const ids = new Set(prepLines(board, plan, part).map((b) => b.id))
  const own = work.casts.filter((c) => ids.has(c.buff)).length
  const there = [...ids].flatMap((id) => plannedOn(plan, buffIn(board, id)!).flatMap((p) => { const it = board.running[id]?.[p]; return it ? [it.left] : [] }))
  const filled = [...ids].some((id) => plannedOn(plan, buffIn(board, id)!).length > 0)
  const first = Math.min(...there)
  const words = !filled ? 'Nothing planned' : own > 0 ? `${there.length > 0 ? `${countedIn(board, own)} missing` : 'Not cast yet'}` : work.misses.some((m) => ids.has(m.buff)) ? 'Not all of it is possible' : `In place, ${lengthOf(first)}${first === Infinity ? '' : ' left'}`
  return { words, whole: filled && work.casts.length === 0 && work.misses.length === 0, work }
}
export function missingOf(board: PrepBoard, misses: readonly { buff: string; on: string[]; why: string }[]): PrepMissing[] {
  return misses.map(({ buff, on, why }) => ({ name: board.content.action(buff).name, whom: on.length === board.people.length && on.length > 1 ? 'all of you' : on.map((id) => board.calm.creatures[id]?.name ?? id).join(', '), why }))
}
/** The parts one can get ready for. The last one only if something is in it. */
export const partsReady = (board: PrepBoard, plan: PrepPlan): PrepPart[] => PREP_PARTS.filter((part) => part !== 'worst' || prepLines(board, plan, part).some((b) => plannedOn(plan, b).length > 0))
export function readyOf(studio: Studio): Pages['ready'] {
  const desk = studio.desk!
  const { preparing } = desk
  const road = preparing.road!
  const { board, plan, settings } = road
  const { content, people, calm } = board
  const parts = partsReady(board, plan)
  const now = parts.find((it) => it === desk.chosen) ?? parts.find((it) => it === preparing.pick) ?? parts[0]!
  const stands = parts.map((id) => ({ id, ...standOf(board, plan, id) }))
  const { work } = stands.find((it) => it.id === now)!
  const ahead = prepAhead(studio.session!.snapshot.state, board, work.casts)
  return {
    data: {
      parts: stands.map(({ id, words, whole, work: { casts, rounds } }) => ({ id, name: PART_NAMES[id], words, whole, casts: casts.length, counted: countedIn(board, casts.length), takes: settings.time && casts.length > 0 ? lengthOf(rounds) : null })),
      now,
      people: people.map((id) => ({ id, name: calm.creatures[id]!.name, ...ahead[id]! })),
      casters: people.filter((id) => work.casts.some((c) => c.by === id)).map((id) => {
        const mine = work.casts.filter((c) => c.by === id).map((c) => c.buff)
        return { id, name: calm.creatures[id]!.name, spells: [...new Set(mine)].map((spell) => ({ ...signOf(content, spell), count: mine.filter((it) => it === spell).length })) }
      }),
      missing: missingOf(board, work.misses), canTakeBack: road.canTakeBack,
    },
    orders: { prepare: (id) => preparing.prepare(partOf(id)), plan: () => { road.show(false); goTo(studio, 'preparations') }, takeBack: () => road.takeBack(), close: () => preparing.close() },
  }
}
