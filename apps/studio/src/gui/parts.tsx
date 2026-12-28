// What several screens of the game are made of: the faces of the party, and the line at the bottom that says what the buttons do.
import { FORMATIONS } from '@fukuro/crpg'
import { Bar, CostMark, Frame, Glyph, Hints, Portrait, type Control, type Hint, type Mark } from '@fukuro/ui'
import type { ReactNode } from 'react'
import type { Studio } from '../studio.ts'
import { healthColor, personOf, pictureOf, plightFor, type Person } from '../ui/people.tsx'
import { leanIn } from './look.ts'

/** The face of somebody in the game, as large as its place. */
export const FaceOf = ({ studio, person, whole = false }: { studio: Studio; person: Person; whole?: boolean }) => <span className="g-face" data-down={!person.up || undefined}><Portrait face={person.face} picture={pictureOf(studio, person, whole)} name="" back={person.back} /></span>

export interface HeroCardProps {
  studio: Studio; id: string; on?: boolean | undefined; large?: boolean | undefined; acting?: boolean | undefined; ready?: boolean | undefined; aimed?: boolean | undefined; note?: string | undefined
  /** What is left of the turn. */
  left?: { cost: Mark; spent: boolean }[] | undefined
  /** Waits somewhere, and does not walk along. */
  waits?: boolean | undefined
  onPress(): void; onOpen?: (() => void) | undefined
}
/** Picture, name and health of one of the party. */
export function HeroCard({ studio, id, on, large, acting, ready, aimed, note, left, waits, onPress, onOpen }: HeroCardProps) {
  const person = personOf(studio.session!.snapshot.shown, id)
  const share = person.hp / Math.max(1, person.max)
  const plight = plightFor(studio, studio.session!.snapshot.shown, id)
  return (
    <button type="button" className="g-hero" data-person={id} data-on={on || undefined} data-large={large || undefined} data-acting={acting || undefined} data-ready={ready || undefined} data-aimed={aimed || undefined} data-waits={waits || undefined} data-plight={plight?.kind ?? (plight ? 'confused' : undefined)} onClick={onPress} onDoubleClick={onOpen} title={plight ? plight.words : note}
      aria-pressed={on ?? false} aria-label={`${person.name}, ${person.dead ? 'dead' : `${person.hp} of ${person.max} hit points`}${acting ? ', acting' : ready ? ', can act now' : ''}${plight ? `. ${plight.words}` : ''}`}>
      <Frame kind="small" as="span" lean={leanIn(studio, id)}><FaceOf studio={studio} person={person} />
        {person.effects.length > 0 && <span className="g-hero-effects">{person.effects.slice(0, 4).map((e, i) => <Glyph key={i} name={e.glyph} color={e.color} title={e.name} size={17} />)}</span>}
        {person.level && <span className="g-hero-level"><Glyph name="grow" title={person.level} size={18} /></span>}
        {left && <span className="g-hero-left">{left.map((it, i) => <CostMark key={i} cost={it.cost} spent={it.spent} />)}</span>}
      </Frame>
      <span className="g-hero-name">{person.name}</span>
      <Bar value={share} color={share > 0.5 ? undefined : healthColor(share)} />
      {plight && <span className="g-hero-plight"><b>{plight.name}</b><small>{plight.left}</small></span>}
    </button>
  )
}

/** How the others walk behind whoever goes first, who is the big dot. */
export function Shape({ formation, on }: { formation: string; on?: boolean }) {
  const slots = (FORMATIONS[formation] ?? FORMATIONS['wedge']!).slots.slice(0, 5)
  const deep = Math.max(...slots.map(([back]) => back)) / 2
  return <svg className="g-shape" data-on={on || undefined} viewBox="-3.4 -3.4 6.8 6.8" aria-hidden><circle cy={-deep} r="0.75" />{slots.map(([back, side], i) => <circle key={i} cx={side} cy={back - deep} r="0.45" />)}</svg>
}

const WORLD_KEYS: { key: string; words: string; does(studio: Studio): void; /** Without it: always. */ when?(studio: Studio): boolean }[] = [
  { key: 'M', words: 'Map', does: ({ tale }) => tale?.showMap(true) }, { key: 'J', words: 'Journal', does: ({ tale }) => tale?.showJournal(true) }, { key: 'H', words: 'Hero', does: ({ desk }) => desk?.open('hero') },
  { key: 'R', words: 'Menu', does: ({ desk }) => desk?.setWheel({ kind: 'menu', picked: null }) }, { key: 'O', words: 'Orders', does: ({ desk }) => desk?.setWheel({ kind: 'orders', picked: null }) }, { key: 'X', words: 'Skills', does: (studio) => studio.enterBar() }, { key: 'C', words: 'Again', does: ({ desk }) => desk?.again() }, { key: 'V', words: 'Sneak', does: ({ tale }) => tale?.sneak() },
  { key: 'Space', words: 'Get ready', does: ({ desk }) => desk?.preparing.open(), when: ({ desk }) => desk?.preparing.isThere === true },
]
const FIGHT_KEYS: typeof WORLD_KEYS = [
  { key: 'X', words: 'Skills', does: (studio) => studio.enterBar() }, { key: 'C', words: 'Again', does: ({ desk }) => desk?.again() }, { key: 'R', words: 'Menu', does: ({ desk }) => desk?.setWheel({ kind: 'menu', picked: null }) },
  { key: 'Y', words: 'Look closely', does: (studio) => void studio.lookClosely() }, { key: 'P', words: 'Score', does: ({ session }) => session?.score.toggle() }, { key: 'L', words: 'Combat log', does: (studio) => studio.showSide(studio.side === 'log' ? null : 'log') },
  { key: 'Space', words: 'End turn', does: ({ commander }) => { if (commander?.actor) commander.order({ type: 'end-turn', actor: commander.actor }) } },
]
/** With the mouse nobody presses what a stick has marked: these hints would only be in the way. */
const forMouse = (hints: Hint[]): Hint[] => hints.filter((h) => !['a', 'left-stick', 'right-stick', 'dpad'].includes(h.controls[0]!))
/** The bottom of every screen: what the buttons do, of whatever the player holds. */
export function Foot({ studio, children, plain = false, silent = plain }: { studio: Studio; children?: ReactNode; /** Without the shade below it, inside a frame. */ plain?: boolean; /** Does not say what the light is on: that stands somewhere else already. */ silent?: boolean }) {
  const { pad, press } = studio
  const open = pad.hud || document.querySelector('[data-ui-window]') !== null || (Boolean(studio.session?.snapshot.question?.offers) && !studio.desk?.page)
  // While somebody walks around or fights, the keyboard has keys of its own.
  const keys = pad.active || open || studio.desk?.wheel ? null : studio.tale && !studio.tale.fighting ? WORLD_KEYS : FIGHT_KEYS
  return (
    <div className="g-foot" data-plain={plain || undefined}>
      {children}
      {keys && !studio.tale?.talk && !studio.tale?.asking
        ? <div className="ui-caps" data-ui-skip>{keys.filter((it) => it.when?.(studio) ?? true).map(({ key, words, does }) => <button key={key} type="button" data-key={key} tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => does(studio)}><kbd className="ui-key">{key}</kbd><span>{(key === 'R' || key === 'O') && <i>Hold: </i>}{words}</span></button>)}{studio.menu && <button type="button" tabIndex={-1} onClick={() => studio.menu!.toggle()}><kbd className="ui-key">Esc</kbd><span>Pause</span></button>}</div>
        : <Hints hints={pad.active ? pad.hints : forMouse(pad.hints)} type={pad.type} holding={pad.holding} words={pad.active && pad.hud && !silent ? pad.words : null} onPress={press ? (control: Control, hold) => press(control, hold) : undefined} />}
    </div>
  )
}
