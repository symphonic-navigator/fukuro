// A hero in numbers. Whatever the light is on opens into its parts on the right. Going up a level is a page of its own behind this one.
import { Frame, Glyph, Heading, Portrait, Row } from '@fukuro/ui'
import { useMemo, useState } from 'react'
import { kinOf } from '../game/kin.ts'
import { numbersOf, signed, type Figure } from '../game/numbers.ts'
import { content } from '../studio.ts'
import { Lean } from '../ui/parts.tsx'
import { personOf } from '../ui/people.tsx'
import { PortraitWindow } from '../ui/PortraitWindow.tsx'
import type { PageProps } from './Book.tsx'
import { LevelPage, Progress } from './LevelPage.tsx'
import { leanIn } from './look.ts'
import { Foot } from './parts.tsx'
import { Who } from './Who.tsx'

const POLICIES = [[null, 'Ask me'], ['yes', 'Always'], ['no', 'Never']] as const
export function HeroPage({ studio, id }: PageProps) {
  const desk = studio.desk!
  const session = studio.session!
  const { shown } = session.snapshot
  const [painting, setPainting] = useState(false)
  const n = useMemo(() => numbersOf(shown, id), [shown, id])
  if (desk.page === 'level') return <LevelPage studio={studio} id={id} />
  const creature = shown.creatures[id]!
  const person = personOf(shown, id)
  const classes = creature.progressions.filter((p) => p.id.startsWith('class.')).map((p) => `${content.progression(p.id).name} ${p.level}`).join(', ')
  const kin = creature.ancestry ? content.ancestry(creature.ancestry).name : creature.definition ? content.creature(creature.definition).type : ''
  const picture = studio.pictureOf(id, person.hp / Math.max(1, person.max), true)
  const policy = creature.policies['opportunity'] ?? null
  const about = [...n.main, ...n.scores, ...n.skills].find((f) => f.key === desk.chosen) ?? n.main[0]!
  const cell = (f: Figure, i: number, list: Figure[]) => (
    <button key={f.key} type="button" className="g-cell" data-deed="" data-about={f.key} data-ui-start={list === n.main && i === 0 ? '' : undefined} data-on={f.key === about.key || undefined} data-dim={f.dim || undefined} onPointerEnter={(e) => { if (e.pointerType !== 'touch' && !studio.pad.active) desk.choose(f.key) }} onClick={() => desk.choose(f.key)}>
      <span>{f.name}</span><b>{f.value}</b>{f.note && <small>{f.note}</small>}
    </button>
  )
  const cells = (list: Figure[], wide: number) => <div className="g-cells" style={{ '--in-row': wide } as React.CSSProperties}>{list.map(cell)}</div>
  return (
    <div className="g-page" data-page="hero">
      <section className="g-portrait">
        <Frame kind="small" lean={leanIn(studio, id)}><span className="g-face" data-down={!person.up || undefined}><Portrait face={person.face} picture={picture} name="" back={person.back} /></span></Frame>
        <p className="kin">{kin}{classes && <><br /><b>{classes}</b></>}</p>
        <div>
          <Row onClick={() => setPainting(true)}><Glyph name="eye" size={22} /><span>{picture ? 'Another portrait' : 'Give a portrait'}</span></Row>
          <Row title="Who decides what this hero does in a fight" onClick={() => session.setController(id, creature.controller === 'ai' ? 'player' : 'ai')}><Glyph name="person" size={22} /><span>{creature.controller === 'ai' ? 'The computer plays' : 'I play'}</span></Row>
          <Row title="What happens when an enemy runs past this hero" onClick={() => session.setPolicy(id, 'opportunity', POLICIES[(POLICIES.findIndex(([p]) => p === policy) + 1) % 3]![0])}><Glyph name="sword" size={22} /><span className="words"><b>{POLICIES.find(([p]) => p === policy)?.[1] ?? 'Ask me'}</b><small>Attacks of opportunity</small></span></Row>
        </div>
        {painting && <PortraitWindow
          studio={studio} name={person.name} kin={kinOf(shown, id, content)} face={person.face} back={person.back} portrait={session.portraits[id] ?? null} character={session.scene.creatures.find((c) => session.ids[c.key] === id)}
          onDone={(portrait) => { studio.setPortrait(id, portrait); setPainting(false) }} onClose={() => setPainting(false)}
        />}
      </section>
      <section className="g-numbers">
        <Who studio={studio} />
        <Heading sub={n.dead ? 'Dead' : n.acting ? 'Acting right now' : undefined}>{person.name}</Heading>
        {classes && <button type="button" className="g-level-way" data-ui-key="x" data-ui-words="Levels" data-deed="Levels" title="Experience and levels" onClick={() => desk.open('level')}><Progress state={shown} id={id} /></button>}
        {person.effects.length > 0 && <div className="g-conditions">{person.effects.map((e, i) => <span key={i} title={n.effects.find((f) => f.name === e.name)?.text}><Glyph name={e.glyph} color={e.color} size={20} />{e.name}</span>)}</div>}
        {cells(n.main, 4)}
        <h3>Scores</h3>{cells(n.scores, 6)}
        {n.leanings.map((it) => <div key={it.leaning.id} className="g-lean"><Lean {...it} /></div>)}
        <h3>Skills</h3>{cells(n.skills, 5)}
        {n.traits.length > 0 && <><h3>What {person.name} can do</h3><ul className="g-text-list">{n.traits.map((f) => <li key={f.id}><b>{f.name}.</b> {f.text}</li>)}</ul></>}
      </section>
      <aside className="g-about" aria-live="polite">
        <h3>{about.name}</h3>
        <b className="g-great">{about.value}</b>
        {about.text && <p>{about.text}</p>}
        {about.parts.length > 0 && <dl>{about.parts.filter((it) => it.value !== 0).map((part, i) => <div key={i} data-unused={part.counts ? undefined : ''} title={part.counts ? undefined : 'Something better of its kind is there already'}><dt>{part.label}{part.type !== 'untyped' && ` (${part.type})`}</dt><dd>{signed(part.value)}</dd></div>)}</dl>}
      </aside>
      <Foot studio={studio} plain />
    </div>
  )
}
