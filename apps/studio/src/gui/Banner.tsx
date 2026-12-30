// A fight begins, goes on, ends: large words across the picture, and the color around its edge.
import { useEffect, useRef, type CSSProperties } from 'react'
import type { Studio } from '../studio.ts'
import { Piece } from './Pieces.tsx'

export function CombatBanner({ studio }: { studio: Studio }) {
  const { combat } = studio.backstage
  const { banner } = combat
  // Never over dice that still lie there, nor over a scene that plays like a film.
  const waits = Boolean(studio.tale?.showing) || studio.tray.lanes.length > 0
  useEffect(() => {
    if (!banner || banner.stays || waits) return
    const timer = setTimeout(() => { combat.clear(banner.id); studio.refreshPicture() }, banner.seconds * 1000)
    return () => clearTimeout(timer)
  }, [banner, waits, combat, studio])
  return waits ? null : <Piece studio={studio} name="banner" />
}
/** It lies on the picture and below everything else. */
export function Edge({ studio }: { studio: Studio }) {
  const { edge } = studio.backstage.combat
  // It fades in the color it had.
  const last = useRef(edge)
  if (edge) last.current = edge
  return <div className="g-edge" aria-hidden data-on={(edge !== null && !studio.tale?.showing) || undefined} style={{ '--edge': last.current?.color ?? 'transparent', '--strong': last.current?.strength ?? 0 } as CSSProperties} />
}
