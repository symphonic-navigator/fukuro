/** @jsxImportSource react */
import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import { hears, picking, picks } from './focus.ts'
import { Glyph, sized } from './Glyph.tsx'
import type { GlyphName } from './glyphs.ts'
import { ItemIcon } from './ItemIcon.tsx'
import { Told } from './terms.tsx'
import type { AuraName, ItemArtName } from './item-art.ts'

export type Quality = 'plain' | 'fine' | 'magic' | 'great' | 'broken'
/** How somebody presses. 'twice' is the second click of a double click, 'button' a controller or a key. */
export type Press = 'click' | 'twice' | 'finger' | 'button'
/** More clicks in a row are single ones again: by then something else may lie there. */
export const pressOf = ({ detail, pointerType }: { detail: number; pointerType?: string }): Press => (pointerType === 'touch' ? 'finger' : detail === 0 ? 'button' : detail === 2 ? 'twice' : 'click')
export interface ItemSlotProps {
  /** Nothing for an empty place. */
  art?: ItemArtName | undefined
  aura?: AuraName | null | undefined
  /** The sign of the spell that lies in it, for scrolls and wands. */
  sign?: GlyphName | null | undefined
  quality?: Quality | undefined
  name: string
  count?: number | undefined
  /** Such as "+1". */
  mark?: string | undefined
  /** What belongs here, for an empty place. */
  hint?: GlyphName | undefined
  label?: string | undefined
  /** Where it is. Things that are dragged land on this name. */
  place?: string | undefined
  chosen?: boolean
  /** What the pages show when a controller points here, and what a press does, in words. */
  about?: string | undefined
  deed?: string | undefined
  /** What is being carried could land here. */
  wanting?: boolean
  /** Only the shadow of a thing, such as a two-handed weapon in the second hand. */
  shade?: boolean
  /** Of another kind than the one that is looked for: the light passes by. */
  skip?: boolean | undefined
  problem?: string | null | undefined
  start?: boolean
  size?: number
  /** Can go together with others, and does right now or not. */
  marked?: boolean | undefined
  onMark?: ((on?: boolean) => void) | undefined
  /** Asks how many of it. */
  onMany?: (() => void) | undefined
  /** What holding the button does instead, in words. */
  manyWords?: string | undefined
  /** The player has not looked at it yet: its edge glows. */
  isNew?: boolean | undefined
  /** A quest item, with its mark. */
  quest?: boolean | undefined
  /** Whether it suits the hero, with its sign. */
  fit?: ItemFit | null | undefined
  /** Small signs on top of the picture: `ItemSigns`. */
  children?: ReactNode
  onPress?: (press: Press) => void
  onTake?: (event: PointerEvent) => void
  onLook?: (on: boolean) => void
}
/** A place for an item, with its picture. The frame says how good it is. */
export function ItemSlot({ art, aura, sign, quality = 'plain', name, count, mark, hint, label, place, about, deed, chosen, wanting, shade, skip, problem, start, size, marked, onMark, onMany, manyWords, isNew, quest, fit, children, onPress, onTake, onLook }: ItemSlotProps) {
  const Tag = onPress ? 'button' : 'span'
  return (
    <Tag
      {...(Tag === 'button' ? { type: 'button' as const } : {})} className="ui-item-slot" data-quality={art ? quality : undefined} data-empty={art ? undefined : ''} data-chosen={chosen || undefined} data-wanting={wanting || undefined} data-shade={shade || undefined} data-new={isNew || undefined} data-ui-skip={skip ? '' : undefined} data-out={skip || undefined} data-off={problem ? '' : undefined} data-item-place={place} data-about={about} data-deed={deed} data-ui-start={start ? '' : undefined}
      style={size ? ({ '--ui-item': sized(size) } as CSSProperties) : undefined} aria-label={[label, name, count && count > 1 ? `${count} of them` : '', isNew && 'new', quest && 'quest item', fitWords(fit), problem].filter(Boolean).join(', ')} aria-pressed={Tag === 'button' ? Boolean(chosen) : undefined}
      data-ui-mark={onMark ? String(marked ?? false) : undefined} data-ui-many={onMany ? '' : undefined} data-ui-many-words={onMany && manyWords} {...(onMark ? picking : {})} ref={(onMark || onMany ? hears({ 'ui-mark': onMark, 'ui-many': onMany }) : undefined) as never}
      data-holds={onMark || onTake ? '' : undefined} onClick={(e) => { if (!onMark || !picks(e as never)) onPress?.(pressOf(e.nativeEvent as globalThis.PointerEvent)) }} onPointerDown={(e) => { if (onMark) picking.onPointerDown(e as never); onTake?.(e) }} onPointerEnter={(e) => { if (e.pointerType !== 'touch') onLook?.(true) }} onPointerLeave={(e) => { if (e.pointerType !== 'touch') onLook?.(false) }} onDragStart={(e) => e.preventDefault()}
    >
      {art ? <ItemIcon art={art} aura={aura} sign={sign} worn={quality === 'broken'} size="88%" /> : hint && <Glyph name={hint} size="52%" />}
      {mark && <span className="ui-item-mark">{mark}</span>}
      {count !== undefined && count > 1 && <span className="ui-item-count">{count}</span>}
      {(quest || fit) && <ItemSigns quest={quest} fit={fit} />}
      {children}
    </Tag>
  )
}
/** What the player has to see of a thing without reading: it goes along, it is better than what is worn, it is for sale, a quest needs it. */
export const ItemSigns = ({ marked, better, sale, quest, fit }: { /** Whether it suits the hero: gold corners and a triangle, or greyed and crossed out. */ fit?: ItemFit | null | undefined; quest?: boolean | undefined; marked?: boolean | undefined; better?: boolean | undefined; sale?: boolean | undefined }) => <>{marked && <i className="ui-item-tick"><Glyph name="done" size="70%" /></i>}{better && <i className="ui-item-better" title="Better than what they wear">▲</i>}{sale && <i className="ui-item-sale">sell</i>}{quest && <i className="ui-item-quest" title="Quest item">!</i>}{fit && (fit.level === 'good' || fit.level === 'unfit') && <FitSign of={fit} />}{fit?.level === 'good' && <i className="ui-item-corners" />}</>
/** good: better than what they have. idle: no gain. unfit: harms them or does not work. has: theirs already. `mixed`: better, but at a price. */
export interface ItemFit { level: 'good' | 'idle' | 'unfit' | 'has'; mixed: boolean }
/** The same in words, for whoever hears the page. */
export const fitWords = (fit: ItemFit | null | undefined): string => (fit?.level === 'good' ? (fit.mixed ? 'better, at a price' : 'better') : fit?.level === 'unfit' ? 'unsuited' : '')
/** One of the signs, by its shape as well as by its color. */
export const FitSign = ({ of: { level, mixed } }: { of: ItemFit }) => (
  <i className="ui-item-fit" data-level={level}><svg viewBox="0 0 20 20" aria-hidden>
    {level === 'unfit' ? <><circle cx="10" cy="10" r="7.2" /><path d="M5 15 15 5" /></> : level === 'idle' ? <path d="M4 10h12" /> : level === 'has' ? <path d="M4 11l4 4 8-9" />
      : mixed ? <><path className="fill" d="M10 1.500 17 9.500H3Z" /><path className="fill price" d="M10 18 15.500 12.500H4.500Z" /></> : <path className="fill" d="M10 3 18 15.500H2Z" />}
  </svg></i>
)
export interface Change { name: string; was: string; now: string; better: boolean }
/** What would be different: the old number, the new one, and whether that is good. */
export const Changes = ({ title, changes, none }: { title: string; changes: Change[]; none: string }) => (
  <div className="ui-changes"><h4>{title}</h4>{changes.length === 0 ? <p>{none}</p> : <dl>{changes.map((c) => <div key={c.name} data-better={c.better}><dt>{c.name}</dt><dd><s>{c.was}</s> <b>{c.now}</b></dd></div>)}</dl>}</div>
)
/** Everything about one item. */
export function ItemFacts({ art, aura, sign, quality = 'plain', name, line, text, facts = [], magic = [], children }: { art: ItemArtName; aura?: AuraName | null; sign?: GlyphName | null; quality?: Quality; name: string; line: string; text?: string | undefined; facts?: [string, ReactNode][]; magic?: { name: string; text: string }[]; children?: ReactNode }) {
  return (
    <div className="ui-facts ui-item-facts" data-quality={quality}>
      <div className="ui-facts-head"><span className="ui-item-large"><ItemIcon art={art} aura={aura} sign={sign} worn={quality === 'broken'} /></span><div><h3>{name}</h3><p>{line}</p></div></div>
      {text && <p><Told>{text}</Told></p>}
      {magic.length > 0 && <ul>{magic.map((m) => <li key={m.name}><b>{m.name}.</b> <Told>{m.text}</Told></li>)}</ul>}
      {facts.length > 0 && <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      {children}
    </div>
  )
}
