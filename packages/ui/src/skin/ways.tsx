/** @jsxImportSource react */
// The answers to a question, each with the button that gives it. Which button that is: ways.ts.
import type { ReactNode } from 'react'
import type { Control } from '../deeds.ts'
import type { GlyphName } from '../glyphs.ts'
import { wayKeys } from '../ways.ts'
import { Cap, Plank } from './frame.tsx'

export interface Way {
  words: ReactNode
  run: () => void
  /** Changes nothing and leads back. */
  back?: boolean | undefined
  /** Smaller, for what matters less. The way back is always so, unless it stands first. */
  quiet?: boolean | undefined
  glyph?: GlyphName | undefined
  /** Why it cannot be done now. */
  problem?: string | null | undefined
  title?: string | undefined
  /** What the line at the bottom says, if the words are too long for it or not plain text. */
  brief?: string | undefined
  /** Another button than the usual one. Only if the game has it on that button everywhere. */
  button?: Control | undefined
}
/** The button of an answer. While the light is on it, that is A, because A presses whatever the light is on. Both stand at the same place, so nothing moves. */
export const WayCap = ({ of }: { of: Control | null }) => <span className="ui-way-cap" data-own={of ?? undefined} aria-hidden>{of && <Cap name={of} />}{of !== 'a' && <Cap name="a" />}</span>
/** What an answer needs so that its button presses it. The first one has the light, and A is for that. */
export const wayProps = (key: Control | null, first: boolean, words?: string) => ({ 'data-first': first ? '' : undefined, 'data-ui-key': key === null || key === 'a' ? undefined : key, 'data-ui-words': words })
/**
 * All answers to a question in one row, the main one first. Buttons of the controller, keys and their signs come by themselves, and mean the same in every window.
 * `still`: there is no light in this window, and the pilot has the buttons already. Then only the signs are shown.
 */
export function Ways({ ways, still = false, className = '' }: { ways: readonly Way[]; still?: boolean; className?: string }) {
  const keys = wayKeys(ways.map(({ back, button }) => ({ back, key: button })))
  return (
    <div className={`to ui-ways ${className}`} data-still={still || undefined}>
      {ways.map(({ words, run, back, quiet, glyph, problem, title, brief }, i) => {
        const key = keys[i]!
        const rest = { ...(still ? {} : wayProps(key, i === 0, brief)), 'data-way': key ?? 'none', disabled: Boolean(problem), title: problem ?? title, onClick: run }
        const sign = <WayCap of={key} />
        return quiet || (back && i > 0) ? <button type="button" className="btn" key={i} {...rest}>{sign}{words}</button> : <Plank key={i} glyph={glyph} cap={sign} {...rest}>{words}</Plank>
      })}
    </div>
  )
}
