import type { Wish } from '@fukuro/render'
import { useEffect, useRef, useState } from 'react'
import { Snapshots } from '../snapshots.ts'
import { catalog } from '../studio.ts'

let snapshots: Snapshots | null = null
/** A small picture. It is only taken once somebody could see it, so a list of a thousand costs no more than its first page. */
export function Snapshot({ wish, className = '' }: { wish: (() => Wish | null) | undefined; className?: string }) {
  const place = useRef<HTMLSpanElement>(null)
  const [picture, setPicture] = useState<string | null>(null)
  useEffect(() => {
    if (!wish || picture) return
    let [here, seen] = [true, false]
    const watch = new IntersectionObserver(([entry]) => {
      const now = entry!.isIntersecting
      if (now === seen) return
      seen = now
      const what = now ? wish() : null
      if (what) void (snapshots ??= new Snapshots(catalog)).of(what, () => here && seen).then((made) => { if (here && made) setPicture(made) })
    }, { rootMargin: '80px' })
    watch.observe(place.current!)
    return () => { here = false; watch.disconnect() }
    // The wish is a new function each time, for the same thing.
  }, [picture])
  return <span ref={place} className={`block flex-none overflow-hidden rounded bg-ground/70 ${className}`}>{picture && <img src={picture} alt="" draggable={false} className="size-full object-contain" />}</span>
}
