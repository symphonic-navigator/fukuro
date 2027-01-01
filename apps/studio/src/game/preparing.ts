// Preparations: what the buttons of the plan do, and taking changes back. What a plan is and what comes of it: packages/crpg/src/preparing.ts. Doing it in the story: story/ready.ts.
import { buffIn, DAY, EVERYBODY, HOUR, MINUTE, mostAtOnce, plannedOn, prepLine, prepLines, prepPart, PREP_PARTS, prepWork, prepWorth, usualPart, type PrepBoard, type PrepBuff, type PrepLine, type PrepPart, type PrepPlan, type Preparations } from '@fukuro/crpg'
import { listed } from '../story/peril.ts'
import type { Desk } from './desk.ts'

export const PART_NAMES: Record<PrepPart, string> = { always: 'All the time', day: 'For the day', fight: 'Before a fight', worst: 'For the worst' }
/** Whether this part or one before it has anything in it that somebody has to cast. */
export const isPlanned = (board: PrepBoard, plan: PrepPlan, part: PrepPart): boolean => PREP_PARTS.slice(1, PREP_PARTS.indexOf(part) + 1).some((p) => prepLines(board, plan, p).some((b) => plannedOn(plan, b).length > 0))
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
/** So many castings in words. In a game without spells they are abilities. */
export const countedIn = ({ buffs }: PrepBoard, n: number): string => (buffs.some((b) => b.ways.some((w) => w.kind !== 'uses')) ? many(n, 'spell') : n === 1 ? '1 ability' : `${n} abilities`)
/** Rounds in words. */
export function lengthOf(rounds: number): string {
  if (rounds === Infinity) return 'until the night'
  if (rounds >= DAY) return many(Math.floor(rounds / DAY), 'day')
  if (rounds >= HOUR) return many(Math.floor(rounds / HOUR), 'hour')
  return rounds >= MINUTE ? many(Math.floor(rounds / MINUTE), 'minute') : many(rounds, 'round')
}
/** Whether all of these are switched on for all of them. */
export const isKeptOn = (plan: PrepPlan, buffs: readonly PrepBuff[], on: readonly string[] | typeof EVERYBODY): boolean =>
  buffs.length > 0 && buffs.every((b) => (on === EVERYBODY ? prepLine(plan, b.id).on.includes(EVERYBODY) || b.whom.every((p) => plannedOn(plan, b).includes(p)) : on.every((p) => !b.whom.includes(p) || plannedOn(plan, b).includes(p))))
/** The plan with little blessings switched on or off. For everybody means also for whoever comes along later. */
export const withKept = (plan: PrepPlan, buffs: readonly PrepBuff[], who: readonly string[] | typeof EVERYBODY, on: boolean): PrepPlan => ({ ...plan, ...Object.fromEntries(buffs.map((b) => {
  const line = prepLine(plan, b.id)
  if (who === EVERYBODY || b.aim === 'all') return [b.id, { ...line, on: on ? [EVERYBODY] : [] }]
  if (on) return [b.id, line.on.includes(EVERYBODY) ? line : { ...line, on: [...new Set([...line.on, ...who.filter((p) => b.whom.includes(p))])] }]
  return [b.id, { ...line, on: (line.on.includes(EVERYBODY) ? b.whom : line.on).filter((p) => !who.includes(p)) }]
})) })
/** How many can have it at once, in a sentence. */
export const atOnceWords = (plan: PrepPlan, buff: PrepBuff): string => { const most = mostAtOnce(plan, buff); return most === 1 ? 'It can be on one of you at a time.' : `It can be on ${most} of you at a time, one for each who casts it.` }
/** What the desk needs of the story for it. */
export interface PrepRoad {
  readonly may: boolean
  /** Somebody of the party has something to prepare. */
  readonly useful: boolean
  /** Somebody has a little blessing that can be kept up all the time. */
  readonly keeps: boolean
  readonly open: boolean
  readonly board: PrepBoard
  readonly plan: PrepPlan
  /** What would help most. */
  readonly suggestion: PrepPlan
  readonly kept: Preparations
  readonly settings: { always: boolean; nights: boolean; time: boolean }
  readonly missed: readonly { buff: string; on: string[]; by: string[]; why: string }[]
  readonly canTakeBack: boolean
  keep(part: Partial<Preparations>): void
  show(on: boolean): void
  prepare(part: PrepPart): Promise<void>
  takeBack(): void
  forgetMissed(): void
}
/** More steps back than anybody remembers. */
const STEPS = 60

export class PrepDesk {
  said: { text: string; key: number } | null = null
  /** What the card is about to do. */
  pick: PrepPart = 'day'
  #desk: Desk
  #changed: () => void
  /** Null is what the game begins with. */
  #steps: (PrepPlan | null)[] = []
  constructor(desk: Desk, changed: () => void) {
    this.#desk = desk
    this.#changed = changed
  }
  /** Null: there is no story, or the game has not opened it, and there are no little blessings to keep up either. */
  get road(): PrepRoad | null { const road = this.#desk.road?.ready; return road && (road.may || road.keeps) ? road : null }
  /** The game has it, and somebody of the party has something to prepare: the card, and getting ready. */
  get isThere(): boolean { return this.road?.useful === true }
  /** There is something for the page. */
  get hasPage(): boolean { return this.isThere || this.road?.keeps === true }
  say(text: string): void {
    this.said = { text, key: (this.said?.key ?? 0) + 1 }
    this.#changed()
  }
  #nameOf(buff: PrepBuff): string { return this.road!.board.content.action(buff.id).name }

  // ---- the plan ----

  #set(plan: PrepPlan | null): void {
    // What was said belongs to the change before this one.
    this.said = null
    const road = this.road!
    this.#steps = [...this.#steps.slice(1 - STEPS), road.kept.plan]
    road.keep({ plan })
  }
  #change(buff: PrepBuff, part: Partial<PrepLine>): void {
    const { plan } = this.road!
    this.#set({ ...plan, [buff.id]: { ...prepLine(plan, buff.id), ...part } })
  }
  #find(id: string): PrepBuff | undefined { const road = this.road; return road ? buffIn(road.board, id) : undefined }
  /** This one, for this hero. What reaches everybody is for all of them or for nobody. */
  toggle(id: string, who: string): void {
    const buff = this.#find(id)
    if (!buff) return
    if (this.#isKept(buff) && buff.whom.includes(who)) return this.#keep([buff], [who])
    const on = plannedOn(this.road!.plan, buff)
    if (buff.aim === 'all') return this.#change(buff, { on: on.length > 0 ? [] : [...buff.whom] })
    if (!buff.whom.includes(who)) return this.say(buff.aim === 'self' ? `${this.#nameOf(buff)} only works on whoever casts it.` : `${this.#nameOf(buff)} does not work there.`)
    if (on.includes(who) || !buff.single) return this.#change(buff, { on: on.includes(who) ? on.filter((it) => it !== who) : [...on, who] })
    // A choice: with one more than can have it at once, whoever was chosen first goes without.
    const { plan, board } = this.road!
    const before = prepLine(plan, id).on.filter((it) => on.includes(it))
    const now = [...before, who].slice(-mostAtOnce(plan, buff))
    const gone = before.filter((it) => !now.includes(it)).map((it) => board.calm.creatures[it]!.name)
    this.#change(buff, { on: now })
    if (gone.length > 0) this.say(`${this.#nameOf(buff)} goes from ${listed(gone)} to ${board.calm.creatures[who]!.name}. ${atOnceWords(plan, buff)}`)
  }
  /** Everybody it is good for, or nobody. */
  toggleAll(id: string): void {
    const buff = this.#find(id)
    if (!buff) return
    if (this.#isKept(buff)) return this.#keep([buff], EVERYBODY)
    if (buff.aim === 'all') return this.toggle(id, '')
    const { board, plan } = this.road!
    const on = plannedOn(plan, buff)
    const good = buff.whom.filter((who) => !prepWorth(board, plan, buff, who).vain)
    if (buff.single && good.length > mostAtOnce(plan, buff)) return on.length > 0 ? this.#change(buff, { on: [] }) : this.say(`${atOnceWords(plan, buff)} Choose who gets it.`)
    if (good.length === 0 && on.length === 0) return this.say(`${this.#nameOf(buff)} would be in vain for everybody.`)
    this.#change(buff, { on: good.some((who) => !on.includes(who)) ? good : [] })
  }
  #isKept(buff: PrepBuff): boolean { return prepPart(this.road!.plan, buff) === 'always' }
  /** All little blessings for everybody, or none at all. */
  toggleKept(): void { const { board, plan } = this.road!; this.#keep(prepLines(board, plan, 'always'), EVERYBODY) }
  #keep(buffs: readonly PrepBuff[], on: readonly string[] | typeof EVERYBODY): void {
    const { plan } = this.road!
    this.#set(withKept(plan, buffs, on, !isKeptOn(plan, buffs, on)))
  }
  /** Who can be told to cast it. Null: whoever is best. */
  casters(buff: PrepBuff): (string | null)[] { return buff.aim === 'self' || buff.ways.length < 2 ? [null] : [null, ...new Set(buff.ways.map((w) => w.who))] }
  turnCaster(id: string, by: 1 | -1): void {
    const buff = this.#find(id)
    if (!buff) return
    const { board, plan } = this.road!
    const list = this.casters(buff)
    if (list.length < 2) return this.say(buff.aim === 'self' ? 'Everybody casts this for themselves.' : `Only ${board.calm.creatures[buff.ways[0]!.who]!.name} can cast it.`)
    this.#change(buff, { by: list[(list.indexOf(prepLine(plan, id).by) + by + list.length) % list.length]! })
  }
  /** For the day, before a fight, or for the worst. The light goes along. */
  turnPart(id: string, by: 1 | -1): void {
    const buff = this.#find(id)
    if (!buff) return
    if (!this.road!.may) return
    const parts = PREP_PARTS.filter((p) => p !== 'always' || buff.always)
    const part = parts[(parts.indexOf(prepPart(this.road!.plan, buff)) + by + parts.length) % parts.length]!
    this.#change(buff, { when: part === usualPart(buff) ? null : part })
    this.say(`${this.#nameOf(buff)}: ${PART_NAMES[part].toLowerCase()}.`)
  }
  suggest(): void {
    const { road } = this
    if (!road) return
    if (this.isSuggested) return this.say('This is the suggestion already.')
    this.#set(road.suggestion)
    this.say('Everything that helps. Undo brings yours back.')
  }
  /** The plan casts just what would be suggested. */
  get isSuggested(): boolean {
    const { road } = this
    if (!road) return false
    const said = (plan: PrepPlan) => JSON.stringify(Object.entries(plan).filter(([, l]) => l.on.length > 0).map(([id, l]) => [id, [...l.on].sort(), l.by, l.when]).sort(([a], [b]) => (a! < b! ? -1 : 1)))
    return said(road.plan) === said(road.suggestion)
  }
  setNights(on: boolean): void { this.road?.keep({ nights: on }) }
  get canUndo(): boolean { return this.#steps.length > 0 }
  undo(): void {
    if (!this.road || !this.canUndo) return this.say('There is nothing to undo.')
    const plan = this.#steps.at(-1)!
    this.#steps = this.#steps.slice(0, -1)
    this.said = null
    this.road.keep({ plan })
  }

  // ---- getting ready ----

  /** The card. The light is on the first part that lacks something. */
  open(): void {
    const { road } = this
    if (!road) return
    road.show(true)
    if (!road.open) return
    this.said = null
    this.pick = PREP_PARTS.find((part) => part !== 'always' && prepWork(road.board, road.plan, part).casts.length > 0) ?? 'fight'
    this.#desk.choose(this.pick)
  }
  close(): void { this.road?.show(false) }
  prepare(part: PrepPart): void {
    this.#desk.close()
    void this.road?.prepare(part)
  }
}
