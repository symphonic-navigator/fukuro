// What several screens of the game are made of: the face of somebody, and the line at the bottom that says what the buttons do.
import { FORMATIONS } from '@fukuro/crpg'
import { Hints, Portrait, type Control, type Hint } from '@fukuro/ui'
import type { ReactNode } from 'react'
import { hasSets } from '../game/sets.ts'
import type { Studio } from '../studio.ts'
import { pictureOf, type Person } from '../ui/people.tsx'

/** The face of somebody in the game, as large as its place. */
export const FaceOf = ({ studio, person, whole = false }: { studio: Studio; person: Person; whole?: boolean }) => <span className="g-face" data-down={!person.up || undefined}><Portrait face={person.face} picture={pictureOf(studio, person, whole)} name="" back={person.back} /></span>

/** How the others walk behind whoever goes first, who is the big dot. */
export function Shape({ formation, on }: { formation: string; on?: boolean }) {
  const slots = (FORMATIONS[formation] ?? FORMATIONS['wedge']!).slots.slice(0, 5)
  const deep = Math.max(...slots.map(([back]) => back)) / 2
  return <svg className="g-shape" data-on={on || undefined} viewBox="-3.4 -3.4 6.8 6.8" aria-hidden><circle cy={-deep} r="0.75" />{slots.map(([back, side], i) => <circle key={i} cx={side} cy={back - deep} r="0.45" />)}</svg>
}

const WORLD_KEYS: { key: string; words: string; does(studio: Studio): void; /** Without it: always. */ when?(studio: Studio): boolean }[] = [
  { key: 'M', words: 'Map', does: ({ tale }) => tale?.showMap(true) }, { key: 'J', words: 'Journal', does: ({ tale }) => tale?.showJournal(true) }, { key: 'H', words: 'Hero', does: ({ desk }) => desk?.open('hero') }, { key: 'Alt', words: 'Look around', does: (studio) => studio.set({ showUses: !studio.settings.showUses }) },
  { key: 'R', words: 'Menu', does: ({ desk }) => desk?.setWheel({ kind: 'menu', picked: null }) }, { key: 'O', words: 'Orders', does: ({ desk }) => desk?.setWheel({ kind: 'orders', picked: null }) }, { key: 'X', words: 'Skills', does: (studio) => studio.enterBar() }, { key: 'C', words: 'Again', does: ({ desk }) => desk?.again() }, { key: 'V', words: 'Sneak', does: ({ tale }) => tale?.sneak() },
  { key: 'Space', words: 'Get ready', does: ({ desk }) => desk?.preparing.open(), when: ({ desk }) => desk?.preparing.isThere === true },
]
const FIGHT_KEYS: typeof WORLD_KEYS = [
  { key: 'X', words: 'Skills', does: (studio) => studio.enterBar() }, { key: 'C', words: 'Again', does: ({ desk }) => desk?.again() }, { key: 'Z', words: 'Weapon sets', does: ({ desk }) => desk?.setWheel({ kind: 'sets', picked: null }), when: hasSets }, { key: 'R', words: 'Menu', does: ({ desk }) => desk?.setWheel({ kind: 'menu', picked: null }) },
  { key: 'Y', words: 'Look closely', does: (studio) => void studio.lookClosely() }, { key: 'P', words: 'Score', does: ({ session }) => session?.score.toggle() }, { key: 'L', words: 'Combat log', does: (studio) => studio.showSide(studio.side === 'log' ? null : 'log') },
  { key: 'Space', words: 'End turn', does: ({ commander }) => { if (commander?.actor) commander.order({ type: 'end-turn', actor: commander.actor }) } },
]
/** While a turn is written down. */
const SCORE_KEYS: typeof WORLD_KEYS = [
  { key: 'X', words: 'Skills', does: (studio) => studio.enterBar() }, { key: 'Tab', words: 'Next hero', does: ({ desk }) => desk?.next(1) }, { key: 'Y', words: 'Sheet', does: (studio) => studio.readSheet() },
  { key: 'P', words: 'Put it away', does: ({ session }) => session?.score.close() }, { key: 'Space', words: 'Play', does: ({ session }) => void session?.score.play(), when: ({ session }) => session?.score.ready === true },
]
/** With the mouse nobody presses what a stick has marked: these hints would only be in the way. */
const forMouse = (hints: Hint[]): Hint[] => hints.filter((h) => !['a', 'left-stick', 'right-stick', 'dpad'].includes(h.controls[0]!))
/** The bottom of every screen: what the buttons do, of whatever the player holds. */
export function Foot({ studio, children, plain = false, silent = plain }: { studio: Studio; children?: ReactNode; /** Without the shade below it, inside a frame. */ plain?: boolean; /** Does not say what the light is on: that stands somewhere else already. */ silent?: boolean }) {
  const { pad, press } = studio
  const open = pad.hud || document.querySelector('[data-ui-window]') !== null || (Boolean(studio.session?.snapshot.question?.offers) && !studio.desk?.page)
  // While somebody walks around or fights, the keyboard has keys of its own.
  const keys = pad.active || open || studio.desk?.wheel ? null : studio.tale && !studio.tale.fighting ? WORLD_KEYS : studio.session?.score.open ? SCORE_KEYS : FIGHT_KEYS
  return (
    <div className="g-foot" data-plain={plain || undefined}>
      {children}
      {keys && !studio.tale?.talk && !studio.tale?.asking
        ? <div className="ui-caps" data-ui-skip>{keys.filter((it) => it.when?.(studio) ?? true).map(({ key, words, does }) => <button key={key} type="button" data-key={key} tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => does(studio)}><kbd className="ui-key">{key}</kbd><span>{(key === 'R' || key === 'O') && <i>Hold: </i>}{words}</span></button>)}{studio.menu && <button type="button" tabIndex={-1} onClick={() => studio.menu!.toggle()}><kbd className="ui-key">Esc</kbd><span>Pause</span></button>}</div>
        : <Hints hints={pad.active ? pad.hints : forMouse(pad.hints)} type={pad.type} holding={pad.holding} words={pad.active && pad.hud && !silent ? pad.words : null} onPress={press ? (control: Control, hold) => press(control, hold) : undefined} />}
    </div>
  )
}
