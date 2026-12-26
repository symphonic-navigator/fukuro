// The numbers of a creature, each of which opens into its parts, and what is going on with it.
import { currentActor, leanOf, look, mainWeapon, profile, skillRanks, type CountedPart, type GameState } from '@fukuro/rules'
import { useMemo } from 'react'
import { content } from '../studio.ts'
import { Lean, signed, Sum } from './parts.tsx'

export function Numbers({ state, id }: { state: GameState; id: string }) {
  const n = useMemo(() => look(state, content, (w) => {
    const creature = w.creature(id)
    const weapon = profile(w, id, mainWeapon(w, id))
    const query = { tags: weapon.tags, weapon: weapon.ref, ability: weapon.ability, strength: weapon.strength }
    const effects = Object.values(state.instances).filter((i) => i.bearer.kind === 'creature' && i.bearer.id === id && i.source !== 'build').map((i) => content.feature(i.feature))
    return {
      hp: w.hp(id), max: w.stat(id, 'hp'), temporary: creature.temporary, ac: w.stat(id, 'ac'), touch: w.stat(id, 'ac', { tags: ['touch'] }), flat: w.stat(id, 'ac', { tags: ['flat-footed'] }),
      saves: ([['Fortitude', 'fort'], ['Reflex', 'ref'], ['Will', 'will']] as const).map(([name, key]) => ({ name, sum: w.stat(id, `save.${key}`) })),
      attack: w.stat(id, 'attack', query), damage: w.stat(id, 'damage.weapon', query), weapon, speed: w.stat(id, 'speed'), initiative: w.stat(id, 'initiative'),
      scores: (['str', 'dex', 'con', 'int', 'wis', 'cha'] as const).map((s) => ({ name: s.toUpperCase(), sum: w.creature(id).scores[s] === null ? null : w.stat(id, `score.${s}`) })),
      skills: content.ofKind('skill').map((s) => ({ name: s.name, sum: w.stat(id, s.id), problem: s.untrained === false && skillRanks(w, id, s.id) === 0 })).sort((a, b) => (a.name < b.name ? -1 : 1)),
      effects, traits: w.actives(id).filter((a) => a.owner === id && a.instance.source === 'build' && a.feature.text).map((a) => a.feature),
    }
  }), [state, id])
  const dead = state.creatures[id]!.dead
  const turn = state.encounter && currentActor(state.encounter) === id
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {dead && <Chip text="dead" />}{turn && <Chip text="acting" good />}
        {n.effects.map((f, i) => <Chip key={i} text={f.name} title={f.text} />)}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Sum name="Hit points" total={`${n.hp}${n.temporary ? ` +${n.temporary}` : ''} / ${n.max.total}`} parts={n.max.parts} />
        <Sum name="Armor class" total={n.ac.total} plain parts={n.ac.parts} />
        <Sum name="Touch" total={n.touch.total} plain parts={n.touch.parts} />
        <Sum name="Flat-footed" total={n.flat.total} plain parts={n.flat.parts} />
        <Sum name="Attack" total={n.attack.total} parts={n.attack.parts} />
        <Sum name="Damage" total={`${n.weapon.dice}${n.damage.total ? signed(n.damage.total) : ''}`} parts={n.damage.parts} />
        {n.saves.map(({ name, sum }) => <Sum key={name} name={name} total={sum.total} parts={sum.parts} />)}
        <Sum name="Initiative" total={n.initiative.total} parts={n.initiative.parts} />
        <Sum name="Speed" total={`${n.speed.total} ft`} parts={n.speed.parts} />
      </div>
      <div className="grid grid-cols-3 gap-1.5">{n.scores.map(({ name, sum }) => <Sum key={name} name={name} total={sum ? sum.total : '–'} plain parts={sum?.parts ?? ([] as CountedPart[])} />)}</div>
      {content.leanings.filter((l) => l.shown).map((l) => <Lean key={l.id} leaning={l} lean={leanOf(state.creatures[id]!, l)} alignment={l.alignment.length > 0 ? state.creatures[id]!.alignment : null} />)}
      <details><summary className="py-1 text-dim">Skills ({n.skills.length})</summary>
        <div className="grid gap-1.5">{n.skills.map(({ name, sum, problem }) => problem ? <div key={name} className="flex justify-between gap-2 px-2 text-dim"><span>{name}</span><span>needs training</span></div> : <Sum key={name} name={name} total={sum.total} parts={sum.parts} />)}</div>
      </details>
      <details><summary className="py-1 text-dim">What it can do ({n.traits.length})</summary>
        <ul className="grid gap-1.5 text-[15px]">{[...new Map(n.traits.map((f) => [f.id, f])).values()].map((f) => <li key={f.id}><b>{f.name}.</b> {f.text}</li>)}</ul>
      </details>
    </div>
  )
}
const Chip = ({ text, title, good = false }: { text: string; title?: string | undefined; good?: boolean }) => <span title={title} className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${good ? 'bg-jade text-[#0d211d]' : 'bg-raised'}`}>{text}</span>
