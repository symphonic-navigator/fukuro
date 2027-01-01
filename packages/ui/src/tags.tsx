/** @jsxImportSource react */
// Tags that narrow a list down: several mean all of them. The same bar stands above feats, spells and everything a hero can do.
import { useRef } from 'react'
import { hears, lightUp } from './focus.ts'
import { Cap } from './skin/frame.tsx'
import type { Control } from './deeds.ts'
import type { PadType } from './Keycap.tsx'

export interface Pill { tag: string; on: boolean; /** So many would be left with it. */ left: number }
/** Each row can have a name in front, such as where a skill comes from. */
export function TagBar({ rows, type, control = 'y', onTag, onClear }: { rows: readonly { name?: string; pills: readonly Pill[] }[]; type: PadType; /** The button that leads here, as in `TagKey`. */ control?: Control; onTag: (tag: string) => void; onClear: () => void }) {
  const some = rows.some((row) => row.pills.some((it) => it.on))
  return (
    <div className="ui-tags" data-ui-group="tags">
      {rows.map(({ name, pills }, i) => (
        <div key={name ?? i} className="ui-pills" role="group" aria-label={name ?? 'Tags'}>
          {i === 0 && <Cap name={control} type={type} />}{name && <b>{name}</b>}
          {pills.map(({ tag, on, left }) => <button key={tag} type="button" className="ui-pill" data-tag={tag} data-on={on || undefined} data-deed={on ? 'Take the tag off' : left > 0 ? 'Only these' : ''} aria-pressed={on} aria-disabled={(!on && left === 0) || undefined} onClick={() => { if (on || left > 0) onTag(tag) }}>{tag}{!on && <small>{left}</small>}</button>)}
          {i === rows.length - 1 && some && <button type="button" className="ui-pills-off" data-ui-skip tabIndex={-1} onClick={onClear}>Clear all</button>}
        </div>
      ))}
    </div>
  )
}
/** A button, Y unless said otherwise, leads to the tags and back to where one was. Held, it takes all of them off. `area` and `first` are selectors: what holds both tags and list, and where the light goes if the place it came from is gone. */
export function TagKey({ area, first, lit, control = 'y', onClear }: { control?: Control; area: string; first: string; /** The light of a controller or of the keys is in use. */ lit: boolean; onClear: () => void }) {
  const from = useRef<HTMLElement | null>(null)
  const cross = (it: HTMLElement) => {
    const all = it.closest(area) ?? document
    const now = document.querySelector<HTMLElement>('[data-pad-on]')
    if (now?.dataset['tag'] !== undefined) return lightUp(from.current?.isConnected ? from.current : all.querySelector<HTMLElement>(first), lit)
    from.current = now
    lightUp(all.querySelector<HTMLElement>('[data-tag][data-on]') ?? all.querySelector<HTMLElement>('[data-tag]'), lit)
  }
  return <button type="button" hidden data-ui-key={control} data-ui-words="Tags" data-ui-hold="Clear the tags" ref={hears({ 'ui-hold': onClear })} onClick={(event) => cross(event.currentTarget)} />
}
