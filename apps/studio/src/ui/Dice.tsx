// The painted die: in the hint before a roll, and on the table when it falls.
import type { Coat } from '@fukuro/crpg'
import { goodFaces } from '@fukuro/rules'
import { Die, FaceBand, toUi, uiHeight, uiWidth, unitSize } from '@fukuro/ui'
import { useEffect, useRef, useState } from 'react'
import type { Falling } from '../game/tray.ts'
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

/** Where the die comes to lie: beside whom it is about, but never under the panels. */
function placeFor(studio: Studio, die: Falling, lane: number): { x: number; y: number; from: { x: number; y: number }; size: number } {
  const [w, h] = [uiWidth(), uiHeight()]
  const size = Math.round(Math.max(92, Math.min(150, Math.min(w, h) * 0.17)))
  const seen = studio.stage?.screen(die.target ?? die.who)
  const about = seen ? { x: toUi(seen.x), y: toUi(seen.y) } : { x: w / 2, y: h * 0.4 }
  // Several at once lie on both sides, then in rows.
  const left = (about.x > w * 0.6 ? -1 : 1) * (lane % 2 ? -1 : 1)
  const x = Math.max(size, Math.min(w - size, about.x + left * size * 1.25))
  const y = Math.max(size * 1.3 + 40, Math.min(h - 270 - size * 0.6, about.y + (Math.floor(lane / 2) * 1.35 - 0.35) * size))
  // My dice come from my hand at the lower edge, those of the others from beyond the table.
  const mine = studio.session?.snapshot.shown.creatures[die.who]?.side === 'heroes'
  return { x, y, size, from: { x: (w / 2 - x) * 0.7 - left * 120, y: mine ? h - y + size : -y - size } }
}
export function DiceTray({ studio }: { studio: Studio }) {
  return studio.tray.dice.map((die, lane) => <OneDie key={die.id} studio={studio} die={die} lane={lane} />)
}
function OneDie({ studio, die, lane }: { studio: Studio; die: Falling; lane: number }) {
  // The camera may move on; the die stays where it fell.
  const { x, y, size, from } = useRef(placeFor(studio, die, lane)).current
  const names = studio.session!.snapshot.shown.creatures
  const great = die.natural === 20 && die.good
  const total = die.natural + die.bonus
  return (
    <div className="pointer-events-none absolute z-20" data-die={die.lies ? 'lies' : 'falls'} style={{ left: x, top: y }}>
      <div className="absolute -translate-x-1/2 -translate-y-1/2"><Die faces={die.faces} value={die.natural} size={size} fall={{ from, seconds: die.seconds }} label={`${names[die.who]?.name ?? ''}: ${die.title}`} /></div>
      <div className={`die-words ${die.lies ? 'die-words-on' : ''}`} style={{ top: size * 0.62 }}>
        <b className={`title ${great || die.word === 'Critical hit' || die.word === 'Critical?' ? 'text-[#ffbe46]' : die.good ? 'text-jade' : 'text-[#ff9d8c]'}`}>{die.lies ? die.word : ' '}</b>
        <span>{die.lies ? `${die.natural} ${signed(die.bonus)} = ${total} against ${die.against} ${die.goal}` : `${names[die.who]?.name ?? ''}: ${die.title}`}</span>
      </div>
    </div>
  )
}
