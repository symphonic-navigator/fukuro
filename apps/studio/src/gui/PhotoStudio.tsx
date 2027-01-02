// The portrait studio: expression, camera, lamp and background for the photo of a figure. Wherever somebody has a portrait, this is where its photo is made.
import { EXPRESSIONS } from '@fukuro/body'
import { AROUND, BEHIND, isPainted, LIGHT, TILT, TURN, wishesOf, ZOOM, type Back, type DefaultPortrait, type Likeness, type Portrait as Painting } from '@fukuro/portraits'
import type { Wish } from '@fukuro/render'
import { Choice, Glyph, Portrait, Row, Slide, type Picture } from '@fukuro/ui'
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { SceneCreature } from '@fukuro/crpg'
import { HIGHEST, roomFor, shotOf, sitterOf } from '../faces.ts'
import { bakePhoto } from '../intake.ts'
import { snapshots, type Sitter, type Studio } from '../studio.ts'
import { PortraitWindow } from '../ui/PortraitWindow.tsx'
import { after } from './after.ts'
import { Colors } from './Colors.tsx'

/** Nothing: the usual background of this side. */
export const BACKS = ['', '#2a1040', '#5a1018', '#10101a', '#17343a', '#1f3f6a', '#6a4a1c', '#2c4a2a', '#8a8f98', '#d8c9a8'] as const
const FADES = ['', '#000000', '#2a1040', '#5a1018', '#c8501e', '#17343a', '#1f3f6a', '#d9a441', '#e9e2d2'] as const
const LAMPS = [LIGHT, '#ffc27a', '#ff6a2a', '#ff3a4a', '#d05aff', '#6a7aff', '#6ad0ff', '#7affa0'] as const
const WAYS = [{ id: 'down', name: 'From top to bottom' }, { id: 'up', name: 'From bottom to top' }, { id: 'out', name: 'From the middle' }] as const
const degrees = (n: number, less: string, more: string, none: string) => (n === 0 ? none : `${Math.abs(n)}° ${n < 0 ? less : more}`)
const one = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!
const between = ({ step }: { step: number }, from: number, to: number) => Math.round((from + Math.random() * (to - from)) / step) * step

/** The photo with these wishes, as soon as it is there. Until then the one before. `failed` hears why there is none: files are missing, or this device could not draw it. */
export function usePhoto(wish: Wish | null, failed?: (why: 'files' | 'chip') => void): string | null {
  const [photo, setPhoto] = useState<string | null>(null)
  const latest = useRef('')
  const key = JSON.stringify(wish)
  latest.current = key
  useEffect(() => {
    if (!wish) return
    let open = true
    void snapshots().live(wish, () => latest.current === key).then((made) => { if (!open) return; if (made) setPhoto(made); else if (latest.current === key) failed?.(snapshots().trouble) })
    return () => { open = latest.current !== '' }
  }, [key])
  useEffect(() => () => { latest.current = '' }, [])
  return photo
}

export interface PhotoStudioProps {
  studio: Studio; sitter: Sitter; name: string; kin: string; back?: string | undefined
  value: Likeness | null; onChange: (value: Likeness | null) => void
  /** Who they are in the scene, for a card. */
  character?: SceneCreature | undefined
  /** Another place for the photo than beside the rows. */
  place?: HTMLElement | null | undefined
  /** Stands above the rows. */
  children?: ReactNode
}
export function PhotoStudio({ studio, sitter, name, kin, back, value, onChange, character, place, children }: PhotoStudioProps) {
  const [painting, setPainting] = useState(false)
  const painted = isPainted(value) ? value : null
  const wishes: DefaultPortrait = isPainted(value) ? {} : value ?? {}
  const latest = useRef(wishes)
  latest.current = wishes
  const { face } = sitter
  const who = sitterOf(sitter.look, wishes.expression, face.grown, studio.hasFace(sitter.look))
  const photo = usePhoto(who && !painted ? { look: who, face: shotOf(wishes, roomFor(who, face.grown)) } : null)
  const set = (part: DefaultPortrait) => onChange(wishesOf((latest.current = { ...latest.current, ...part })))
  const { expression = 'calm', turn = TURN.usual, tilt = TILT.usual, zoom = ZOOM.usual, light = {} } = wishes
  const shine = (part: NonNullable<DefaultPortrait['light']>) => set({ light: { ...latest.current.light, ...part } })
  const { color = '', to = '', way = 'down' } = wishes.back ?? {}
  const behind = (part: { [K in keyof Back]?: Back[K] | undefined }) => {
    const { color: main, to: end, way: how } = { ...wishes.back, ...part }
    if (!main) return onChange(wishesOf({ ...latest.current, back: undefined }))
    set({ back: { color: main, ...(end ? { to: end, ...(how ? { way: how } : {}) } : {}) } })
  }
  const picture: Picture | undefined = painted || !who ? studio.pictureFrom(painted, sitter, true) : photo ? { src: photo, clear: true, back: wishes.back } : studio.pictureFrom(value, sitter, true)
  const expressions = EXPRESSIONS.map((it) => it.id as string)
  const drag = useRef<{ x: number; y: number; turn: number; tilt: number } | null>(null)
  const move = (event: PointerEvent) => {
    const from = drag.current
    if (!from || !event.buttons) return
    const near = ({ least, most, step }: { least: number; most: number; step: number }, n: number) => Math.min(most, Math.max(least, Math.round(n / step) * step))
    set({ turn: near(TURN, from.turn + (event.clientX - from.x) * 0.5), tilt: near(TILT, from.tilt + (event.clientY - from.y) * 0.25) })
  }
  const surprise = () => set({
    expression: one(expressions), turn: between(TURN, -50, 50), tilt: between(TILT, -14, 14), zoom: between(ZOOM, 0.95, 1.4),
    light: { around: between(AROUND, -120, 120), behind: between(BEHIND, 25, 110), color: Math.random() < 0.5 ? LIGHT : one(LAMPS) }, back: { color: one(BACKS.slice(1)), to: one(FADES.slice(1)), way: one(['down', 'out'] as const) },
  })
  const view = (
    <div className="g-photo-view" data-still={painted || !who ? '' : undefined} title={painted || !who ? undefined : 'Drag to turn the head and to move the camera up and down. The wheel comes closer.'}
      onPointerDown={(event) => { if (painted || !who) return; event.currentTarget.setPointerCapture(event.pointerId); drag.current = { x: event.clientX, y: event.clientY, turn, tilt } }}
      onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
      onWheel={(event) => { if (!painted && who) set({ zoom: Math.min(ZOOM.most, Math.max(ZOOM.least, Math.round((zoom - Math.sign(event.deltaY) * ZOOM.step) * 100) / 100)) }) }}>
      <Portrait face={face} picture={picture} name={`Portrait of ${name}`} {...(back ? { back } : {})} />
    </div>
  )
  return (
    <div className="g-photo" data-elsewhere={place === undefined ? undefined : ''}>
      {place === undefined ? view : place && createPortal(view, place)}
      <div className="g-photo-rows">
        {children && <header>{children}</header>}
        {!painted && who && (
          <>
            <Choice data-first="" name="Expression" value={EXPRESSIONS.find((it) => it.id === expression)?.name ?? EXPRESSIONS[0]!.name} turn={(by) => set({ expression: after(expressions, expression, by) })} />
            <section className="g-slides"><h3>Camera</h3>
              <Slide name="Head" value={turn} least={TURN.least} most={TURN.most} step={TURN.step} usual={TURN.usual} shown={degrees(turn, 'left', 'right', 'front')} onChange={(n) => set({ turn: n })} />
              <Slide name="Seen from" value={tilt} least={TILT.least} most={TILT.most} step={TILT.step} usual={TILT.usual} shown={degrees(tilt, 'below', 'above', 'level')} onChange={(n) => set({ tilt: n })} />
              <Slide name="Closer" value={zoom} least={ZOOM.least} most={ZOOM.most} step={ZOOM.step} usual={ZOOM.usual} shown={`${Math.round(zoom * 100)} %`} onChange={(n) => set({ zoom: Math.round(n * 100) / 100 })} />
            </section>
            <section className="g-slides"><h3>Light</h3>
              <Slide name="Around" value={light.around ?? AROUND.usual} least={AROUND.least} most={AROUND.most} step={AROUND.step} usual={AROUND.usual} shown={whereabouts(light.around ?? AROUND.usual)} onChange={(around) => shine({ around })} />
              <Slide name="To the back" value={light.behind ?? BEHIND.usual} least={BEHIND.least} most={BEHIND.most} step={BEHIND.step} usual={BEHIND.usual} shown={depth(light.behind ?? BEHIND.usual)} onChange={(n) => shine({ behind: n })} />
              <Colors name="Color" colors={LAMPS} value={light.color ?? LIGHT} onPick={(it) => shine({ color: it })} />
            </section>
            <section className="g-slides"><h3>Background</h3>
              <Colors name="Color" colors={BACKS} value={color} nothing="As usual" onPick={(it) => behind({ color: it })} />
              {color && <Colors name="Fades to" colors={FADES} value={to} nothing="One color" onPick={(it) => behind({ to: it })} />}
              {color && to && <Choice name="How" value={WAYS.find((it) => it.id === way)!.name} turn={(by) => behind({ way: after(WAYS.map((it) => it.id), way, by) })} />}
            </section>
            <button type="button" hidden data-ui-key="x" data-ui-words="As at first" disabled={value === null} onClick={() => onChange(null)} />
            <button type="button" hidden data-ui-key="y" data-ui-words="Surprise me" onClick={surprise} />
          </>
        )}
        {painted && who && <Row data-first="" data-deed="Take a photo" onClick={() => onChange(null)}><Glyph name="camera" size="1.6em" /><span className="words"><b>Take a photo instead</b><small>The picture stays in your album</small></span></Row>}
        <Row data-first={who ? undefined : ''} data-deed="Open" onClick={() => setPainting(true)}><Glyph name="eye" size="1.6em" /><span className="words"><b>{painted ? 'Another picture' : 'Use a picture'}</b><small>Painted, or one of your own</small></span></Row>
      </div>
      {painting && <PortraitWindow studio={studio} name={name} kin={kin} face={face} {...(back ? { back } : {})} portrait={painted} character={character} standing={painted ? undefined : picture}
        {...(who && !painted ? { photo: async () => { const src = await snapshots().live({ look: who, face: shotOf(wishes, roomFor(who, face.grown), HIGHEST) }, () => true); return src && bakePhoto(src, wishes.back, back) } } : {})}
        onDone={(portrait) => { onChange(portrait); setPainting(false) }} onClose={() => setPainting(false)} />}
    </div>
  )
}
/** Where on the clock the lamp stands, in words. */
function whereabouts(around: number): string {
  const names = ['above', 'above right', 'right', 'below right', 'below', 'below left', 'left', 'above left']
  return names[Math.round((around + 360) / 45) % 8]!
}
const depth = (behind: number): string => (behind < 20 ? 'in front' : behind < 70 ? 'half front' : behind < 110 ? 'beside' : behind < 150 ? 'half back' : 'behind')
