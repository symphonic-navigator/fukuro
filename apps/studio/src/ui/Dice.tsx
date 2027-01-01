// The painted die: in the hint before a roll, and on the table when it falls.
import { tells, type Coat } from '@fukuro/crpg'
import { goodFaces } from '@fukuro/rules'
import { Die, FaceBand, Percent, solid, toUi, uiHeight, uiWidth, unitSize } from '@fukuro/ui'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { asideFor, SLIP } from '../game/dice-place.ts'
import { falls, type Falling } from '../game/tray.ts'
import type { Studio } from '../studio.ts'
import { signed } from './parts.tsx'

/** Puts one coat after the other on the die, so that everybody sees what each bonus is worth. */
export function CoatedDie({ coats, chance, certain = false }: { coats: Coat[]; /** Whatever is critical here needs no second roll, and somebody else says so. */ certain?: boolean; /** Percent, if more than the die has a say. */ chance?: number | undefined }) {
  const key = JSON.stringify(coats)
  const [{ of, at }, set] = useState({ of: key, at: 0 })
  const now = of === key ? Math.min(at, coats.length - 1) : 0
  useEffect(() => {
    // The first look is for the bare die, then it goes quickly.
    if (of !== key) return set({ of: key, at: 0 })
    if (now >= coats.length - 1) return
    const timer = setTimeout(() => set({ of: key, at: now + 1 }), now === 0 ? 260 : 210)
    return () => clearTimeout(timer)
  }, [key, of, now, coats.length])
  const coat = coats[now]!
  const more = now > 0 ? goodFaces(coat.faces) - goodFaces(coats[now - 1]!.faces) : 0
  const done = now === coats.length - 1
  return (
    <div className="g-odds-side">
      <div className="g-odds">
        <Die faces={coat.faces} size={Math.round((chance === undefined ? 4.6 : 5.2) * unitSize())} />
        <p>{done
          ? <><b>{chance === undefined ? `${goodFaces(coat.faces)} of 20` : `${chance}%`}</b><span>{chance === undefined ? 'sides are yours' : `${goodFaces(coat.faces)} of 20 sides are yours`}</span>{!certain && coat.faces.includes('c') && <span className="crit">{coat.faces.replaceAll(/[^c]/g, '').length} may be critical</span>}</>
          : <><b>{coat.label} {signed(coat.value)}</b><span className="g-soft">{now === 0 ? 'before any bonus' : more === 0 ? 'paints nothing' : `${more > 0 ? 'paints' : 'takes'} ${Math.abs(more)} ${Math.abs(more) === 1 ? 'side' : 'sides'}`}</span></>}</p>
      </div>
      <FaceBand faces={coat.faces} />
    </div>
  )
}

/** The same place for what needs no die to strike. Less than 100 is what stops it on the way, and the lines beside it say what. */
export const SureChance = ({ chance }: { chance: number }) => <div className="g-odds"><p><b>{chance}%</b><span>{chance === 100 ? 'Always works' : 'Works if it gets through'}</span></p></div>

/** More dice than these are no picture any more. The slip has them all. */
const MOST = 20
interface Thrown { key: string; sides: number; value: number; seconds: number }
/** How large each of them is, and how wide a row. */
function rowOf(count: number, size: number): { each: number; wide: number } {
  const each = Math.round(size * (count > 8 ? 0.36 : count > 4 ? 0.46 : 0.6))
  return { each, wide: Math.min(count, count > 8 ? 5 : 4) * (each + 4) }
}
/** The dice for the damage, in rows, with a word below them: nobody has to guess which die is for what. */
function Pool({ dice, size, from, word, wasted }: { dice: readonly Thrown[]; size: number; from: { x: number; y: number }; word: string; /** It has missed: they do not count. */ wasted: boolean }) {
  const { each, wide } = rowOf(dice.length, size)
  return (
    <div className="pool" data-wasted={wasted || undefined}>
      <span style={{ width: wide }}>
        {dice.map(({ key, sides, value, seconds }, i) => <Die key={key} sides={sides} value={value} size={each} fall={{ from: { x: from.x * (1 + 0.06 * (i % 3)), y: from.y }, seconds }} />)}
      </span>
      <b className="die-word">{word}</b>
    </div>
  )
}

/** Below this height of the window two slips are all there is room for. */
const LOW = 560
/** Below the order of turns. */
const TOP = 160
/** Where the die comes to lie: at the right side of a wide window, otherwise beside whom it is about, but never under the panels. The slips lie on its far side, or at the top where the window is narrow. */
function placeFor(studio: Studio, die: Falling, lane: number, second: boolean) {
  // The log beside the table takes its part of it.
  const taken = studio.side !== null && uiWidth() >= 900 ? 28 * unitSize() : 0
  const [wide, h] = [uiWidth() - taken, uiHeight()]
  const size = Math.round(Math.max(92, Math.min(150, Math.min(wide, h) * 0.17)))
  // My dice come from my hand at the lower edge, those of the others from beyond the table.
  const mine = studio.session?.snapshot.shown.creatures[die.who]?.side === 'heroes'
  const fromHand = (x: number, y: number, left: number) => ({ x: (wide / 2 - x) * 0.7 - left * 120, y: mine ? h - y + size : -y - size })
  const roomy = (w: number) => w >= 2.2 * size + 1.5 * SLIP.width
  const corner = document.querySelector('.g-minimap')?.getBoundingClientRect()
  const aside = asideFor({ width: uiWidth(), height: h, taken, top: studio.leave ? 0 : 60, unit: unitSize(), size, map: corner?.width ? { left: toUi(corner.left), bottom: toUi(corner.bottom) } : null, fight: !studio.tale || studio.tale.fighting }, lane, studio.tray.lanes.length)
  if (aside) return { ...aside, w: wide, h, size, left: 1, narrow: false, aside: true, from: fromHand(aside.x, aside.y, 1) }
  // The small map keeps its corner, unless so little would be left that the slips had to go to the top.
  const w = corner?.width && roomy(toUi(corner.left) - 8) ? Math.min(wide, toUi(corner.left) - 8) : wide
  const narrow = !roomy(w)
  const seen = studio.stage?.screen(die.target ?? die.who)
  const about = seen ? { x: toUi(seen.x), y: toUi(seen.y) } : { x: w / 2, y: h * 0.4 }
  // Several at once lie on both sides, then in rows.
  const beyond = narrow ? size : size * 0.6 + SLIP.width + 12
  // Beside the small map there may be no room without covering them.
  const other = about.x > wide * 0.6 || (w < wide && about.x + size * 0.9 > w - beyond)
  const left = (other ? -1 : 1) * (lane % 2 ? -1 : 1)
  const x = Math.max(left < 0 ? beyond : size, Math.min(w - (left > 0 ? beyond : size), about.x + left * size * 1.25))
  // A second pair of dice lies below the first one, and has a slip of its own.
  const y = Math.max(narrow ? TOP + SLIP.height * (second ? 2 : 1) + size * 0.6 : size * 0.6 + 60, Math.min(h - 270 - size * (second ? 1.3 : 0.6), about.y + (Math.floor(lane / 2) * 1.35 - 0.35) * size))
  return { x, y, w, h, size, left, narrow, aside: false, from: fromHand(x, y, left) }
}
export function DiceTray({ studio }: { studio: Studio }) {
  return studio.tray.lanes.map((throws, lane) => {
    // What follows from a die lies beside it. The next d20 has a place of its own.
    const last = throws.findLast((t) => falls(t) && !t.together)
    return <Lane key={last?.id ?? `told-${lane}`} studio={studio} throws={throws} die={last ?? null} lane={lane} />
  })
}
function Lane({ studio, throws, die, lane }: { studio: Studio; throws: readonly Falling[]; die: Falling | null; lane: number }) {
  // What fell together with it.
  const beside = die ? throws[throws.indexOf(die) + 1] : undefined
  const percent = beside?.together && beside.percent ? beside : undefined
  // The camera may move on; the die stays where it fell.
  const { x, y, w, h, size, left, narrow, aside: atSide, from } = useRef(placeFor(studio, die ?? throws[0]!, lane, percent !== undefined)).current
  const names = studio.session!.snapshot.shown.creatures
  // A die that lay there already when the table was laid does not fall again.
  const lay = useRef(new Set(throws.flatMap((t) => (t.lies && !(tells(t) && performance.now() - (t.since ?? 0) < t.seconds * 1000) ? [t.id] : [])))).current
  const fallOf = (t: Falling) => ({ from, seconds: lay.has(t.id) ? 0 : t.seconds })
  // The dice for the damage lie under the d20 they belong to, or above it where the panels begin. A second d20 for a critical hit belongs to the same blow.
  const at20 = die ? throws.indexOf(die) : 0
  const blow = throws.slice(die?.kind === 'confirm' ? Math.max(0, throws.findLastIndex((t, i) => i < at20 && t.kind === 'attack')) : at20)
  const all = blow.flatMap((t) => [...(t.harm?.dice ?? []), ...(t.dice ?? [])].map((d, i): Thrown => ({ ...d, key: `${t.id} ${i}`, seconds: lay.has(t.id) ? 0 : t.seconds * (1 - 0.05 * (i % 4)) })))
  const pool = all.length <= MOST && all.every((d) => solid(d.sides)) ? all : []
  // None of them may leave the picture at the side.
  const reach = Math.max(rowOf(pool.length, size).wide, 170) / 2 + 6
  // At the side of a wide window they do not go under the slips either.
  const aside = atSide ? Math.min(0, size * 0.6 - rowOf(pool.length, size).wide / 2) : Math.max(reach, Math.min(w - reach, x)) - x
  const wasted = blow.some((t) => t.harm?.wasted && t.lies)
  const amount = blow.find((t) => t.dice && t.kind === 'roll')
  const word = wasted ? 'Damage: not needed' : blow.some((t) => t.harm || t.kind === 'damage') ? 'Damage' : amount?.what ?? ''
  // Little room: only the newest. The log has them all.
  const read = throws.slice(narrow ? (throws.at(-1)!.together ? -2 : -1) : h < LOW ? -2 : 0)
  // Three slips are higher than the die. They may not leave the table.
  const half = (read.length * SLIP.height) / 2
  const middle = Math.max(half + 50, Math.min(h - 200 - half, y)) - y
  const at = narrow
    ? { left: Math.max(SLIP.width / 2 + 6, Math.min(w - SLIP.width / 2 - 6, x)) - x, top: TOP - y, transform: 'translateX(-50%)' }
    : { [left > 0 ? 'left' : 'right']: die ? size * 0.6 : -SLIP.width / 2, top: middle, transform: 'translateY(-50%)' }
  // One blow at the side of a wide window: its damage lies left of the d20, so that all of it stays flat enough for the corner. Not over the order of turns.
  const poolHalf = Math.max(rowOf(pool.length, size).wide, 150) / 2
  const beside20 = atSide && studio.tray.lanes.length === 1 && x - size * 0.6 - 2 * poolHalf > w / 2 + 16 * unitSize()
  // The card of whom one aims at, and a question before a blow, come to the same side. Dice that still lie there move out of their way.
  const foot = y + Math.max(middle + half, percent || (pool.length > 0 && !beside20) ? size * 1.45 : size * 0.6 + 24)
  const [moved, move] = useState(0)
  useLayoutEffect(() => {
    if (!atSide) return
    const panel = document.querySelector('.g-reacting > *, .g-aim')?.getBoundingClientRect()
    move(panel && toUi(panel.top) < foot ? Math.min(0, toUi(panel.left) - w) : 0)
  })
  const under = die ? size * (percent ? 1.45 : 0.66) : middle + half + 8
  const below = !die || percent !== undefined || y + under + size * 0.7 < h - 190
  return (
    <div className="pointer-events-none absolute z-20" data-aside={atSide || undefined} data-die={throws.at(-1)!.lies ? 'lies' : 'falls'} style={{ left: x, top: y, translate: moved ? `${moved}px 0` : undefined }}>
      {die && <div className="absolute -translate-x-1/2 -translate-y-1/2"><Die {...(die.plain ? {} : { faces: die.faces })} value={die.natural} size={size} fall={fallOf(die)} label={`${names[die.who]?.name ?? ''}: ${die.what}, ${die.title}`} /></div>}
      {percent && <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ top: size * 1.02, left: narrow ? 0 : -left * size * 0.2 }}><Percent value={percent.natural} goal={percent.goal!} size={size * 0.72} fall={fallOf(percent)} label={`${names[percent.who]?.name ?? ''}: ${percent.what}, ${percent.title}`} /></div>}
      {pool.length > 0 && <div className="absolute -translate-x-1/2" style={beside20 && !moved ? { top: 0, left: -size * 0.6 - poolHalf, transform: 'translateY(-50%)' } : below ? { top: under, left: aside } : { bottom: size * 0.62, left: aside }}><Pool dice={pool} size={size} from={from} word={word} wasted={wasted} /></div>}
      {die && pool.length > 0 && <b className="die-word absolute" style={{ top: size * 0.4, left: 0, transform: 'translateX(-50%)' }}>{die.kind === 'confirm' ? 'Critical?' : die.kind === 'attack' ? 'To hit' : die.what}</b>}
      {/* None over the log where there is little room: it stands there anyway. */}
      {!(narrow && studio.side !== null) && <div className="slips" style={{ ...at, width: SLIP.width }}>{read.map((t, i) => <Slip key={t.id} of={t} after={read[i - 1]} helps={t.kind === 'check' && t.target !== null && names[t.target]?.side === names[t.who]?.side} nameOf={(id) => names[id]?.name ?? ''} />)}</div>}
    </div>
  )
}
/** One roll in full, in as few lines as it takes: what it is for and what came of it, then everything that is added, and what it comes to. The result stays blank until the die lies. */
export function Slip({ of: it, after, nameOf, helps = false }: { of: Falling; /** The one above it. Who and with what is not said twice. */ after?: Falling | undefined; /** A check on a friend. */ helps?: boolean; nameOf: (id: string) => string }) {
  const told = it.goal === null
  const tone = told ? 'plain' : it.word.startsWith('Critical') ? 'great' : it.good ? 'good' : 'bad'
  const same = after !== undefined && after.who === it.who && after.by === it.by && after.target === it.target
  return (
    <section className="slip" data-kind={it.kind} data-lies={it.lies || undefined}>
      {!same && <p className="slip-who">{it.by ?? nameOf(it.who)}{it.target !== null && (it.by !== undefined || it.target !== it.who) && ` ${helps ? 'for' : 'against'} ${nameOf(it.target)}`}</p>}
      <header data-tone={tone}><b>{it.what}</b>{!(same && after.title === it.title) && <span>{it.title}</span>}{it.lies && <strong>{it.word}</strong>}</header>
      {it.note && <p className="slip-who">{it.note}</p>}
      <p className="slip-sum">
        {(!told || it.plain) && <span className="slip-die">{it.lies ? it.natural : '?'}</span>}
        {it.parts.map((p, i) => <span key={i} className="slip-part"><b>{told && !it.plain && i === 0 ? p.value : signed(p.value)}</b> {p.label}</span>)}
        {!told && it.parts.length === 0 && !it.percent && <span className="slip-part">nothing added</span>}
        {!it.lies ? !told && <span className="slip-part">{it.against} {it.goal} to reach</span>
          : it.percent ? <span className="slip-part">{it.against} {it.goal} needed</span>
          : !(told && it.parts.length < 2) && <span className="slip-part">= <b className="slip-total">{it.total}</b>{!told && ` against ${it.against} ${it.goal}`}</span>}
      </p>
    </section>
  )
}
