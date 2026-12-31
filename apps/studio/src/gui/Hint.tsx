// What a click would do. About a creature in a fight it is a card in the corner, with the painted die; about everything else a few words beside the pointer.
import { Bar, Frame, Glyph, toUi, uiHeight, uiWidth } from '@fukuro/ui'
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { Hint } from '../game/commander.ts'
import type { Studio } from '../studio.ts'
import { CoatedDie, SureChance } from '../ui/Dice.tsx'
import { signed } from '../ui/parts.tsx'
import { healthColor, personOf, plightFor } from '../ui/people.tsx'

const TEAM = { flanking: ['flank', 'g-good'], team: ['together', 'g-good'], lost: ['flank', 'g-soft'], threat: ['flank', 'g-bad'] } as const
/** What friends make possible, each line with its sign. */
export const TeamLines = ({ team }: { team: NonNullable<Hint['team']> }) => <>{team.map(({ kind, text }) => <p key={text} className={`g-team ${TEAM[kind][1]}`}><Glyph name={TEAM[kind][0]} size="1.25em" /><span>{text}</span></p>)}</>
/** Who may strike because of it. */
export const Openings = ({ studio, who }: { studio: Studio; who: readonly string[] | undefined }) => { const words = who && studio.commander?.openingWords(who); return words ? <p className="g-team g-bad"><Glyph name="eye-blade" size="1.25em" /><span>{words}</span></p> : null }
/** Follows the mouse; on touch screens it stands above the finger. */
export function PointerHint({ studio, hint }: { studio: Studio; hint: Hint | null }) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef({ x: 0, y: 0 })
  // The listeners below are older than the words.
  const now = useRef(hint)
  now.current = hint
  const place = () => {
    const [it, hint] = [ref.current, now.current]
    // Measuring makes the browser lay out the whole page, so not for something nobody sees.
    if (!it || !hint) return
    const [w, h, x, y] = [it.offsetWidth, it.offsetHeight, toUi(last.current.x), toUi(last.current.y)]
    // Whoever it is about stays in sight: the card goes to the other side of the pointer.
    const about = hint.team ? studio.commander?.focusOfTeam() : null
    const seen = about && studio.stage?.toScreen(about)
    const left = seen && toUi(seen.x) > x && x - w - 20 > 4 ? x - w - 20 : x + 20
    it.style.transform = `translate(${Math.max(4, Math.min(uiWidth() - w - 8, left))}px, ${Math.max(4, y + h + 30 > uiHeight() ? y - h - 14 : y + 20)}px)`
  }
  useEffect(() => {
    const move = (event: PointerEvent) => {
      last.current = { x: event.clientX, y: event.clientY }
      place()
    }
    addEventListener('pointermove', move)
    addEventListener('pointerdown', move)
    return () => { removeEventListener('pointermove', move); removeEventListener('pointerdown', move) }
  }, [])
  // The place a controller points at moves with the camera too.
  const { active } = studio.pad
  useEffect(() => {
    if (!active) return
    let frame = requestAnimationFrame(function track() {
      if (studio.pad.at) (last.current = studio.pad.at, place())
      frame = requestAnimationFrame(track)
    })
    return () => cancelAnimationFrame(frame)
  }, [active, studio])
  // Other words have another size.
  useLayoutEffect(place)
  return (
    <div ref={ref} className="g-hint" style={{ visibility: hint ? undefined : 'hidden' }}>
      {hint && <>
        <p>{hint.title}{hint.chance !== undefined && <span className="g-good">{hint.chance}%</span>}</p>
        {hint.problem && <p className="g-bad">{hint.problem}</p>}
        <Openings studio={studio} who={hint.openings} />
        {hint.lines.map((line, i) => <p key={i} className="g-soft">{line}</p>)}
        {hint.team && <TeamLines team={hint.team} />}
        {hint.warning && <p className="g-bad">{hint.warning}</p>}
      </>}
    </div>
  )
}
/** Whom one aims at, and how good the chances are. */
export function AimCard({ studio, hint, id }: { studio: Studio; hint: Hint; id: string }) {
  const { shown } = studio.session!.snapshot
  if (!shown.creatures[id]) return null
  const p = personOf(shown, id)
  const share = p.hp / Math.max(1, p.max)
  const plight = plightFor(studio, shown, id)
  return (
    <Frame kind="small" className="g-aim" role="status" data-would={hint.would}>
      <header><b>{hint.title}</b>{hint.title !== p.name && !hint.title.includes(p.name) && <span>{p.name}</span>}{p.effects.length > 0 && <span>{p.effects.map((e) => e.name).join(', ')}</span>}</header>
      <Bar value={share} color={share > 0.5 ? undefined : healthColor(share)} />
      {plight && <p className="g-plight" title={plight.text}><Glyph name={plight.glyph} color={plight.color} size="1.3em" /><span>{plight.words}</span></p>}
      {p.dying && p.hero && <p className="g-soft">{p.dying}</p>}
      {hint.problem && <p className="g-bad">{hint.problem.charAt(0).toUpperCase() + hint.problem.slice(1)}</p>}
      {hint.chance !== undefined && (hint.coats ? <CoatedDie coats={hint.coats} chance={hint.chance} /> : <SureChance chance={hint.chance} />)}
      <Openings studio={studio} who={hint.openings} />
      {hint.team && <TeamLines team={hint.team} />}
      {hint.lines.map((line, i) => <p key={i} className="g-soft">{line}</p>)}
      {hint.warning && <p className="g-bad">{hint.warning}</p>}
      {hint.sums.length > 0 && <div className="sums">{hint.sums.map((s) => <p key={s.title}><b>{s.title}:</b> {s.parts.filter((it) => it.counts).map((it) => `${it.label} ${signed(it.value)}`).join(', ')}</p>)}</div>}
    </Frame>
  )
}
