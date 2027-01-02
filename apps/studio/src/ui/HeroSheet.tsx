// A hero's build. The rules are checked and said, but nothing is forbidden: this is a sandbox.
import type { SceneCreature } from '@fukuro/crpg'
import { ABILITIES, alignmentAt, ALIGNMENTS, assembleProgression, beginsAt, birthright, checkBuild, heroClasses, choiceOptions, insteadOf, look, sayTrait, readyHero, readyHeroes, spellbooks, spellLevelIn, splitChoice, toggleTrait, usefulSlots, writingLimit, type HeroSpec } from '@fukuro/rules'
import { useMemo, useState } from 'react'
import { optionsAfter } from '../game/level.ts'
import { content, type Studio } from '../studio.ts'
import { Field, Pick, Section, signed } from './parts.tsx'

const byName = <T extends { name: string }>(list: T[]): T[] => [...list].sort((a, b) => (a.name < b.name ? -1 : 1))
function FeaturePick({ value, options, onPick, label }: { value: string; options: string[]; onPick: (value: string) => void; label: string }) {
  const [id, choice] = value ? splitChoice(value) : ['', null]
  const after = id ? optionsAfter(content, id) : null
  return (
    <span className="grid min-w-0 gap-1">
      <Pick label={label} value={id} empty="Not chosen" onPick={(v) => onPick(v === '' ? '' : optionsAfter(content, v) ? `${v}:${optionsAfter(content, v)![0]!.value}` : v)} options={byName(options.map((o) => content.feature(o))).map((f) => ({ value: f.id, label: f.name, title: f.text ?? '' }))} />
      {after && <Pick label={`${label}: for what`} value={choice ?? ''} onPick={(v) => onPick(`${id}:${v}`)} options={after} />}
    </span>
  )
}

export function HeroSheet({ studio, entry, id }: { studio: Studio; entry: SceneCreature; id: string }) {
  const { editor } = studio
  const spec = entry.hero!
  const { state } = editor.prepared
  const change = (edit: (h: HeroSpec) => void) => editor.editCreature(entry.key, (c) => edit(c.hero!))
  const facts = useMemo(() => look(state, content, (w) => ({
    problems: checkBuild(w, id),
    choices: w.creature(id).progressions.map((p) => Object.entries(assembleProgression(w, id, p).choices).map(([key, choice]) => ({ key, count: choice.at.filter((n) => n <= p.level).length, options: choiceOptions(w, id, key, choice) }))),
    books: spellbooks(w, id).map((book) => ({
      book, name: content.has(book.id) ? content.progression(book.id).name : book.id,
      written: book.casting.written ? writingLimit(w, id, book) : 0, slots: usefulSlots(book),
      spells: byName(content.ofKind('action').filter((a) => a.spell && spellLevelIn(w, book, a.id) !== null)).map((a) => ({ id: a.id, name: a.name, text: a.text ?? '', level: spellLevelIn(w, book, a.id)! })),
    })),
  })), [state, id])
  const [ready, setReady] = useState('')
  const level = spec.classes.reduce((sum, c) => sum + c.level, 0)
  const feats = content.ofKind('feature').filter((f) => f.kind === 'feat').map((f) => f.id)
  const people = content.ancestry(spec.ancestry)
  const free = birthright(content, spec.ancestry, spec.traits).freeScores
  const favorite = Object.keys(spec.favored ?? {})[0] ?? ''

  return (
    <>
      {facts.problems.length > 0 && <ul className="grid gap-1 rounded border border-blood p-2 text-[15px]" aria-label="Against the rules">{facts.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
      <Section title="Build" open={false}>
        <Field label="Ready-made"><Pick label="Ready-made build" value={ready} empty="Take one over" onPick={(kind) => { setReady(''); if (kind) change((h) => { Object.assign(h, { feats: [], skills: {}, spells: {}, ...readyHero(content, kind, Math.max(1, Math.min(5, level)), h.name) }); if (!readyHero(content, kind, 1).freeScore) delete h.freeScore }) }} options={[...readyHeroes(content)].map(([kind, h]) => ({ value: kind, label: kind.replaceAll('-', ' '), title: h.text }))} /></Field>
        <Field label="Ancestry"><Pick label="Ancestry" value={spec.ancestry} onPick={(v) => change((h) => { h.ancestry = v; delete h.traits })} options={byName(content.ofKind('ancestry')).map((a) => ({ value: a.id, label: a.name }))} /></Field>
        {people.alternates.map((it) => <label key={it.feature} className="flex items-center gap-2" title={`${content.feature(it.feature).text ?? ''} Instead of ${insteadOf(content, it).join(', ')}.`}><input type="checkbox" className="size-5 accent-jade" checked={spec.traits?.some((t) => splitChoice(t)[0] === it.feature) ?? false} onChange={() => change((h) => { const traits = toggleTrait(content, h.ancestry, h.traits ?? [], it.feature); if (traits.length > 0) h.traits = traits; else delete h.traits })} />{content.feature(it.feature).name}</label>)}
        {birthright(content, spec.ancestry, spec.traits).features.map(splitChoice).map(([feature, what]) => { const { name, asks } = content.feature(feature); return asks && <Field key={feature} label={name}><Pick label={name} value={what ?? ''} onPick={(v) => change((h) => { h.traits = sayTrait(content, h.ancestry, h.traits ?? [], feature, v) })} options={Object.entries(asks).map(([value, it]) => ({ value, label: it.name }))} /></Field> })}
        {people.favoredClasses > 0 && <Field label="Favored class"><Pick label="Favored class" value={favorite} empty="None" onPick={(v) => change((h) => { if (v) h.favored = { [v]: { hp: h.classes.find((c) => c.id === v)?.level ?? 0 } }; else delete h.favored })} options={spec.classes.filter((c) => c.id.startsWith('class.')).map((c) => ({ value: c.id, label: content.progression(c.id).name, title: 'Each level in it brings a hit point more' }))} /></Field>}
        <Field label="Alignment"><Pick label="Alignment" value={spec.alignment ?? 'N'} onPick={(v) => change((h) => { h.alignment = v as 'N'; for (const l of content.leanings) if (l.alignment.length > 0) delete h.leanings?.[l.id] })} options={ALIGNMENTS.map((a) => ({ value: a, label: a }))} /></Field>
        {content.leanings.map((l) => (
          <Field key={l.id} label={l.name}>
            <span className="flex items-center gap-2"><input className="min-w-0 flex-1 accent-jade" type="range" aria-label={`${l.name}, from ${l.low.name} to ${l.high.name}`} min={l.min} max={l.max} step={(l.max - l.min) / 40} value={spec.leanings?.[l.id] ?? beginsAt(l, spec.alignment ?? 'N')} onChange={(e) => { const n = Number(e.target.value); change((h) => { h.leanings = { ...h.leanings, [l.id]: n }; h.alignment = alignmentAt(l, n, h.alignment ?? 'N') }) }} /><b className="w-10 text-right">{signed(spec.leanings?.[l.id] ?? beginsAt(l, spec.alignment ?? 'N'))}</b></span>
          </Field>
        ))}
        {spec.classes.map((c, index) => {
          const archetypes = content.ofKind('archetype').filter((a) => a.of === c.id)
          return (
            <div key={index} className="grid gap-1.5 rounded bg-ground/50 p-2">
              <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_auto] gap-1.5">
                <Pick label="Class" value={c.id} onPick={(v) => change((h) => { h.classes[index] = { id: v, level: c.level } })} options={byName([...heroClasses(content), ...content.ofKind('path')]).map((p) => ({ value: p.id, label: p.name }))} />
                <input className="field" type="number" aria-label="Level" min={1} max={20} value={c.level} onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n <= 20) change((h) => { h.classes[index]!.level = n }) }} />
                <button className="btn px-2" disabled={spec.classes.length < 2} aria-label="Remove this class" onClick={() => change((h) => { h.classes.splice(index, 1) })}>Remove</button>
              </div>
              {archetypes.map((a) => <label key={a.id} className="flex items-center gap-2" title={a.text}><input type="checkbox" className="size-5 accent-jade" checked={c.archetypes?.includes(a.id) ?? false} onChange={(e) => change((h) => { const it = h.classes[index]!; it.archetypes = e.target.checked ? [...(it.archetypes ?? []), a.id] : (it.archetypes ?? []).filter((x) => x !== a.id) })} />{a.name}</label>)}
              {facts.choices[index]?.flatMap(({ key, count, options }) => Array.from({ length: Math.max(count, c.choices?.[key]?.length ?? 0) }, (_, n) => (
                <Field key={`${key}${n}`} label={key.replaceAll('-', ' ')}>
                  <FeaturePick label={key} value={c.choices?.[key]?.[n] ?? ''} options={options} onPick={(v) => change((h) => {
                    const it = h.classes[index]!
                    const picks = [...(it.choices?.[key] ?? [])]
                    if (v) picks[Math.min(n, picks.length)] = v
                    else picks.splice(n, 1)
                    it.choices = { ...it.choices, [key]: picks }
                  })} />
                </Field>
              )))}
            </div>
          )
        })}
        <button className="btn" onClick={() => change((h) => { h.classes.push({ id: heroClasses(content).find((c) => !h.classes.some((x) => x.id === c.id))?.id ?? h.classes[0]!.id, level: 1 }) })}>Add another class</button>
      </Section>
      <Section title="Abilities and feats" open={false}>
        <div className="grid grid-cols-3 gap-1.5">
          {ABILITIES.map((a) => <label key={a} className="grid grid-cols-[2.4rem_minmax(0,1fr)] items-center"><span className="text-dim">{a.toUpperCase()}</span><input className="field" type="number" min={1} max={40} value={spec.scores[a]} onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n <= 40) change((h) => { h.scores[a] = n }) }} /></label>)}
        </div>
        <p className="text-[15px] text-dim">Before the changes of the ancestry.</p>
        {free > 0 && <Field label="+2 goes to"><Pick label="Free bonus" value={spec.freeScore ?? 'str'} onPick={(v) => change((h) => { h.freeScore = v as 'str' })} options={ABILITIES.map((a) => ({ value: a, label: a.toUpperCase() }))} /></Field>}
        {free > 1 && <Field label="And another +2 to"><Pick label="Second free bonus" value={spec.otherScore ?? ''} empty="The first one that is free" onPick={(v) => change((h) => { if (v) h.otherScore = v as 'str'; else delete h.otherScore })} options={ABILITIES.filter((a) => a !== (spec.freeScore ?? 'str')).map((a) => ({ value: a, label: a.toUpperCase() }))} /></Field>}
        {(spec.feats ?? []).map((feat, i) => <FeaturePick key={i} label={`Feat ${i + 1}`} value={feat} options={feats} onPick={(v) => change((h) => { if (v) h.feats![i] = v; else h.feats!.splice(i, 1) })} />)}
        <Pick label="Add a feat" value="" empty="Add a feat" onPick={(v) => { if (v) change((h) => { h.feats = [...(h.feats ?? []), optionsAfter(content, v) ? `${v}:${optionsAfter(content, v)![0]!.value}` : v] }) }} options={byName(feats.map((f) => content.feature(f))).map((f) => ({ value: f.id, label: f.name, title: f.text ?? '' }))} />
      </Section>
      {facts.books.map(({ book, name, spells, written, slots }) => {
        const own = spec.spells?.[book.id] ?? {}
        const save = (edit: (s: NonNullable<typeof own>) => void) => change((h) => { h.spells ??= {}; h.spells[book.id] ??= {}; edit(h.spells[book.id]!) })
        const pick = (label: string, value: string, options: typeof spells, onPick: (v: string) => void, key: string) => <Pick key={key} label={label} value={value} empty="Nothing" onPick={onPick} options={options.map((s) => ({ value: s.id, label: s.name, title: s.text }))} />
        return (
          <Section key={book.id} title={`Spells: ${name}`} open={false}>
            {written > 0 && <div className="grid gap-1"><h4 className="font-bold">In the book: {own.known?.length ?? 0} of {written}</h4>
              {Array.from({ length: Math.max(own.known?.length ?? 0, written) }, (_, i) => pick(`Written spell ${i + 1}`, own.known?.[i] ?? '', spells.filter((s) => s.level > 0 && (book.slots[s.level] ?? 0) > 0), (v) => save((s) => { const rest = [...(s.known ?? [])]; if (v) rest[Math.min(i, rest.length)] = v; else rest.splice(i, 1); s.known = [...new Set(rest)] }), `written${i}`))}</div>}
            {slots.map((count, slot) => {
              if (slot === 0) return null
              if (book.knows) {
                const known = (own.known ?? []).filter((s) => spells.find((x) => x.id === s)?.level === slot)
                return <div key={slot} className="grid gap-1"><h4 className="font-bold">Level {slot}: {known.length} of {book.knows[slot] ?? 0} known</h4>
                  {Array.from({ length: Math.max(known.length, book.knows[slot] ?? 0) }, (_, i) => pick(`Known spell ${i + 1} of level ${slot}`, known[i] ?? '', spells.filter((s) => s.level === slot), (v) => save((s) => { const rest = (s.known ?? []).filter((x) => x !== known[i]); s.known = v ? [...rest, v] : rest }), `${slot}${i}`))}</div>
              }
              const prepared = (own.prepared ?? []).filter((p) => p.level === slot)
              return <div key={slot} className="grid gap-1"><h4 className="font-bold">Level {slot}: {prepared.length} of {count} prepared</h4>
                {Array.from({ length: Math.max(prepared.length, count) }, (_, i) => pick(`Prepared spell ${i + 1} of level ${slot}`, prepared[i]?.spell ?? '', spells.filter((s) => s.level > 0 && s.level <= slot), (v) => save((s) => {
                  const mine = (s.prepared ?? []).filter((p) => p.level === slot).map((p) => ({ ...p }))
                  if (v) mine[Math.min(i, mine.length)] = { spell: v, level: slot }
                  else mine.splice(i, 1)
                  s.prepared = [...(s.prepared ?? []).filter((p) => p.level !== slot), ...mine].sort((a, b) => a.level - b.level)
                }), `${slot}${i}`))}</div>
            })}
          </Section>
        )
      })}
    </>
  )
}
