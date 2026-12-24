// A new magic item: a base, a bonus, properties and a name.
import type { ItemSpec, Slot } from '@fukuro/rules'
import { useState } from 'react'
import { content } from '../studio.ts'
import { CREATURE_TYPES, describeItem, fitsInto, ODD_PROPERTIES, PROPERTIES } from './items.ts'
import { Dialog, Field, Pick } from './parts.tsx'

export function Designer({ start, slot, owner, onDone, onClose }: { start: ItemSpec; slot: Slot | null; owner: string | null; onDone: (item: ItemSpec, wear: boolean) => void; onClose: () => void }) {
  const [spec, setSpec] = useState<ItemSpec>(() => { const { slot: _, ...rest } = structuredClone(start); return rest })
  const base = content.item(spec.item)
  const bases = content.ofKind('item').filter((i) => (slot ? fitsInto(i.id, slot) : i.slot !== 'none')).sort((a, b) => (a.name < b.name ? -1 : 1))
  const has = (id: string) => (spec.properties ?? []).find((p) => p.split(':')[0] === id)
  const set = (id: string, value: string | null) => setSpec({ ...spec, properties: [...(spec.properties ?? []).filter((p) => p.split(':')[0] !== id), ...(value ? [value] : [])] })
  const bonus = base.weapon || base.armor
  const clean = (): ItemSpec => ({
    item: spec.item, ...(spec.name?.trim() ? { name: spec.name.trim() } : {}), ...(bonus && spec.enhancement ? { enhancement: spec.enhancement } : {}),
    ...(bonus && spec.masterwork ? { masterwork: true } : {}), ...(spec.properties?.length ? { properties: spec.properties } : {}),
  })
  const row = (list: typeof PROPERTIES) => list.map((f) => {
    const needs = f.tags.includes('needs-creature-type')
    const now = has(f.id)
    return (
      <div key={f.id} className="flex flex-wrap items-center gap-2">
        <button className="btn" aria-pressed={Boolean(now)} title={f.text} onClick={() => set(f.id, now ? null : needs ? `${f.id}:undead` : f.id)}>{f.name}</button>
        {needs && now && <span className="w-36"><Pick label="Against" value={now.split(':')[1] ?? ''} onPick={(v) => set(f.id, `${f.id}:${v}`)} options={CREATURE_TYPES.map((t) => ({ value: t, label: t }))} /></span>}
        <span className="min-w-0 flex-1 basis-40 text-[15px] text-dim">{f.text}</span>
      </div>
    )
  })
  return (
    <Dialog title="Design an item" onClose={onClose}>
      <div className="grid gap-3">
        <p className="title text-2xl text-jade">{describeItem(clean())}</p>
        <Field label="Base"><Pick label="Base item" value={spec.item} onPick={(item) => setSpec({ ...spec, item })} options={bases.map((i) => ({ value: i.id, label: i.name }))} /></Field>
        <Field label="Name"><input id="item-name" className="field" placeholder="Emberling" value={spec.name ?? ''} onChange={(e) => setSpec({ ...spec, name: e.target.value })} /></Field>
        {bonus && (
          <Field label="Bonus">
            <span className="flex gap-1">{[0, 1, 2, 3, 4, 5].map((n) => <button key={n} className="btn min-w-0 flex-1 px-0" aria-pressed={(spec.enhancement ?? 0) === n} onClick={() => setSpec({ ...spec, enhancement: n })}>{n === 0 ? 'none' : `+${n}`}</button>)}</span>
          </Field>
        )}
        {bonus && !spec.enhancement && <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={spec.masterwork ?? false} onChange={(e) => setSpec({ ...spec, masterwork: e.target.checked })} />Masterwork</label>}
        {base.weapon && <div className="grid gap-1.5"><h3 className="font-bold">Properties</h3>{row(PROPERTIES)}</div>}
        <details><summary className="font-bold">Strange combinations</summary><p className="py-1 text-dim">Nobody stops you from forging a sword that also works as a belt.</p><div className="grid gap-1.5">{row(ODD_PROPERTIES)}</div></details>
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          <button className="btn" onClick={() => onDone(clean(), false)}>Keep for later</button>
          {owner && <button className="btn btn-main" onClick={() => onDone(clean(), true)}>Give to {owner}</button>}
        </div>
      </div>
    </Dialog>
  )
}
