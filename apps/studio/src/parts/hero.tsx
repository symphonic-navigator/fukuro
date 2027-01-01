/** @jsxImportSource @fukuro/game */
// A hero in numbers. Whatever the light is on opens into its parts on the right. Levels and the portrait studio are pages behind this one, and belong to the program.
import { definePart, type Figure, type PartProps } from '@fukuro/game'
import { useState, type CSSProperties } from '@fukuro/game/react'
import { Glyph, Heading, Leaning, Lines, NameIt, Page, Progress, Row, Scale, toneOf, useHand, Who, type GlyphName, Told } from '@fukuro/game/ui'

function HeroPage({ data, orders, choose, open }: PartProps<'hero'>) {
  const { hero, main, scores, skills, about, progress, computer } = data
  const [naming, setNaming] = useState(false)
  const mouse = useHand() === 'mouse'
  const cell = (it: Figure) => (
    <button key={it.id} type="button" className="g-cell" data-deed="" data-about={it.id} data-ui-start={it === main[0] ? '' : undefined} data-on={it.id === about.id || undefined} data-dim={it.dim || undefined} onPointerEnter={(e) => { if (e.pointerType !== 'touch' && mouse) choose(it.id) }} onClick={() => choose(it.id)}>
      <span>{it.name}</span><b>{it.value}</b>{it.note && <small>{it.note}</small>}
    </button>
  )
  const cells = (list: readonly Figure[], wide: number) => <div className="g-cells" style={{ '--in-row': wide } as CSSProperties}>{list.map(cell)}</div>
  return (
    <Page name="hero">
      <section className="g-numbers">
        <Who />
        <Heading sub={hero.dead ? 'Dead' : data.acting ? 'Acting right now' : undefined}>Overview</Heading>
        {hero.classes && (progress || !data.naming) && <button type="button" className="g-level-way" data-ui-key="x" data-ui-words="Levels" data-deed="Levels" title="Experience and levels" onClick={() => orders.openLevels()}>{progress && <Progress of={progress} />}</button>}
        {data.effects.length > 0 && <div className="g-conditions">{data.effects.map((it, i) => <span key={i} title={it.text ?? undefined} data-ends={it.rounds != null && it.rounds <= 3 ? '' : undefined}><Glyph name={it.glyph as GlyphName} color={it.color} size={20} /><span>{it.name}{it.left && <small>{[...(it.gives ?? []), it.left].join(', ')}</small>}</span></span>)}</div>}
        {cells(main, 4)}
        <div className="g-doors">
          {/* The same button as for the levels of a hero. The name has it only when there is nothing to choose. */}
          {data.choosing && <Row data-ui-key="x" data-ui-words="Learn" title={`${hero.name}: ${data.choosing}`} onClick={() => orders.openLevels()}><Glyph name="grow" size={22} /><span className="words"><b>Still to choose</b><small>What {hero.name} learns</small></span></Row>}
          {!data.choosing && data.goesUpWith && <Row data-ui-key="x" data-ui-words="Levels" title={`${data.goesUpWith.name} takes the level`} onClick={() => orders.openLevels()}><Glyph name="grow" size={22} /><span className="words"><b>New level</b><small>{data.goesUpWith.name} takes it, and {hero.name} goes along</small></span></Row>}
          <Row title="Who decides what this hero does in a fight" onClick={() => orders.leaveToComputer(!computer)}><Glyph name="person" size={22} /><span className="words"><b>{computer ? 'The computer plays' : 'I play'}</b><small>Who decides in a fight</small></span></Row>
          <Row title="Attacks of opportunity, counterspells and whatever else happens in the turn of others" onClick={() => orders.openReactions()}><Glyph name="guard" size={22} /><span className="words"><b>Reactions</b><small>Always, ask or never</small></span></Row>
          {data.abilities.length > 0 && <Row title="Feats, and what class, species and background bring" onClick={() => open('feats')}><Glyph name="rise" size={22} /><span className="words"><b>Feats</b><small>What {hero.name} has learned</small></span></Row>}
          {hero.goesWith && <Row title={`${hero.name} belongs to ${hero.goesWith.name}, and goes wherever they go`} onClick={() => orders.show(hero.goesWith!.id)}><Glyph name="person" size={22} /><span className="words"><b>Goes with {hero.goesWith.name}</b><small>{!data.grows ? `Wherever ${hero.goesWith.name} goes` : `Goes up levels too${data.grows.next === null ? '' : `. Next choice at level ${data.grows.next}`}`}</small></span></Row>}
          {data.companions.map((it) => <Row key={it.id} title={`${it.name} belongs to ${hero.name}`} onClick={() => orders.show(it.id)}><Glyph name="paw" size={22} /><span className="words"><b>{it.name}</b><small>{it.what}</small></span></Row>)}
          {data.naming && <Row {...(data.choosing || data.goesUpWith ? {} : { 'data-ui-key': 'x', 'data-ui-words': 'Name' })} onClick={() => setNaming(true)}><Glyph name="book" size={22} /><span className="words"><b>Give a name</b><small>What {hero.name} is called</small></span></Row>}
          <Row data-ui-key="y" data-ui-words="Portrait" onClick={() => orders.openPortrait()}><Glyph name="camera" size={22} /><span className="words"><b>Portrait studio</b><small>Another picture</small></span></Row>
        </div>
        <Lines at="hero.facts" about={hero.id} />
        <h3>Scores</h3>{cells(scores, 6)}
        {data.leanings.map((it) => <div key={it.id} className="g-lean"><Leaning of={it} /></div>)}
        {data.regards.length > 0 && <div className="g-regards">{data.regards.map((it) => <div key={it.id} className="g-regard"><p><span>{it.name}</span><em data-tone={toneOf(it.good)}>{[it.step, it.value].filter((v) => v !== null).join(', ')}</em></p><Scale of={it} /></div>)}</div>}
        <h3>Skills</h3>{cells(skills, 5)}
      </section>
      <aside className="g-about" aria-live="polite">
        <h3>{about.name}</h3>
        <b className="g-great">{about.value}</b>
        {about.text && <p><Told>{about.text}</Told></p>}
        {about.parts.length > 0 && <dl>{about.parts.map((it, i) => <div key={i} data-unused={it.counts ? undefined : ''} title={it.counts ? undefined : 'Something better of its kind is there already'}><dt>{it.name}{it.kind !== null && ` (${it.kind})`}</dt><dd>{it.value}</dd></div>)}</dl>}
      </aside>
      {data.naming && naming && <NameIt title="What is the name?" value={hero.name} most={data.naming.longest} onDone={(name) => { setNaming(false); if (name !== null) orders.name(name) }} />}
    </Page>
  )
}
export default definePart({ id: 'hero', doc: 'A hero in numbers, and what each of them is made of.', show: HeroPage })
