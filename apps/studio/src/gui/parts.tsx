// What several screens of the game are made of: the face of somebody, and the line at the bottom that says what the buttons do.
import { Hints, Portrait, type Control, type Hint, Key, useRoom } from '@fukuro/ui'
import type { ReactNode } from 'react'
import { FOOT } from '../game/key-table.ts'
import type { Studio } from '../studio.ts'
import { pictureOf, type Person } from '../ui/people.tsx'
import { PalmMenu } from './PalmMenu.tsx'

/** The face of somebody in the game, as large as its place. */
export const FaceOf = ({ studio, person, whole = false }: { studio: Studio; person: Person; whole?: boolean }) => <span className="g-face" data-down={!person.up || undefined}><Portrait face={person.face} picture={pictureOf(studio, person, whole)} name="" back={person.back} /></span>

/** How the others walk behind whoever goes first, who is the big dot. */
export function Shape({ of, on }: { of: readonly (readonly [number, number])[]; on?: boolean }) {
  const slots = of.slice(0, 5)
  const deep = Math.max(0, ...slots.map(([back]) => back)) / 2
  return <svg className="g-shape" data-on={on || undefined} viewBox="-3.4 -3.4 6.8 6.8" aria-hidden><circle cy={-deep} r="0.75" />{slots.map(([back, side], i) => <circle key={i} cx={side} cy={back - deep} r="0.45" />)}</svg>
}

/** With the mouse nobody presses what a stick has marked: these hints would only be in the way. */
const forMouse = (hints: Hint[]): Hint[] => hints.filter((h) => !['a', 'left-stick', 'right-stick', 'dpad', 'left', 'up', 'right'].includes(h.controls[0]!))
/** The bottom of every screen: what the buttons do, of whatever the player holds. */
export function Foot({ studio, children, plain = false, silent = plain }: { studio: Studio; children?: ReactNode; /** Without the shade below it, inside a frame. */ plain?: boolean; /** Does not say what the light is on: that stands somewhere else already. */ silent?: boolean }) {
  const { pad, press } = studio
  const palm = useRoom('palm')
  const open = pad.hud || document.querySelector('[data-ui-window]') !== null || (Boolean(studio.session?.snapshot.question?.offers) && !studio.desk?.page)
  // While somebody walks around or fights, the keyboard has keys of its own.
  const keys = pad.active || open || studio.desk?.wheel ? null : studio.overture.now ? FOOT.opening : studio.tale?.meeting ? (studio.tale.meeting.do === 'sight' ? FOOT.sight : FOOT.strike) : studio.tale && !studio.tale.fighting ? FOOT.road : studio.session?.score.open ? FOOT.score : FOOT.fight
  const words = keys !== null && !studio.tale?.talk && !studio.tale?.asking
  // Before a fight the line offers two or three things, and there is no bar: it stays.
  if (palm && words && !children && (keys === FOOT.road || keys === FOOT.fight || keys === FOOT.score)) return <PalmMenu studio={studio} keys={keys} road={keys === FOOT.road} />
  return (
    <div className="g-foot" data-plain={plain || undefined}>
      {children}
      {words && (keys === FOOT.road || keys === FOOT.fight) && <p className="g-turn-it" role="note">Turn your phone sideways for more room</p>}
      {words
        ? <div className="ui-caps" data-ui-skip>{keys.filter((it) => it.when?.(studio) ?? true).map(({ key, words, does, held, urgent }) => <button key={key} type="button" data-key={key} data-urgent={urgent?.(studio) || undefined} tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => does(studio)}><Key>{key}</Key><span>{held && <i>Hold: </i>}{words}</span></button>)}{studio.menu && <button type="button" tabIndex={-1} onClick={() => studio.menu!.toggle()}><Key>Esc</Key><span>Pause</span></button>}</div>
        : <Hints hints={pad.active ? pad.hints : forMouse(pad.hints)} type={pad.type} holding={pad.holding} words={pad.active && pad.hud && !silent ? pad.words : null} onPress={press ? (control: Control, hold) => press(control, hold) : undefined} />}
    </div>
  )
}
