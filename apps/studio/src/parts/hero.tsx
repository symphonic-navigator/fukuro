/** @jsxImportSource @fukuro/game */
// A hero in numbers. Whatever the light is on opens into its parts on the right. Levels and the portrait studio are pages behind this one, and belong to the program.
import { definePart, type Figure, type PartProps } from '@fukuro/game'
import type { CSSProperties } from '@fukuro/game/react'
import { Face, Glyph, Heading, Leaning, Lines, Page, Progress, Row, Scale, toneOf, useHand, Who, type GlyphName, Told } from '@fukuro/game/ui'

function HeroPage({ data, orders, choose }: PartProps<'hero'>) {
  const { hero, main, scores, skills, about, progress, computer } = data
  const mouse = useHand() === 'mouse'
  const cell = (it: Figure) => (
    <button key={it.id} type="button" className="g-cell" data-deed="" data-about={it.id} data-ui-start={it === main[0] ? '' : undefined} data-on={it.id === about.id || undefined} data-dim={it.dim || undefined} onPointerEnter={(e) => { if (e.pointerType !== 'touch' && mouse) choose(it.id) }} onClick={() => choose(it.id)}>
      <span>{it.name}</span><b>{it.value}</b>{it.note && <small>{it.note}</small>}
    </button>
  )
  const cells = (list: readonly Figure[], wide: number) => <div className="g-cells" style={{ '--in-row': wide } as CSSProperties}>{list.map(cell)}</div>
  return (
    <Page name="hero">
      <section className="g-portrait">
        <Face id={hero.id} framed whole />
        <p className="kin">{hero.kin}{hero.classes && <><br /><b>{hero.classes}</b></>}</p>
        <div>
          <Row data-ui-key="y" data-ui-words="Portrait" onClick={() => orders.openPortrait()}><Glyph name="camera" size={22} /><span>Portrait studio</span></Row>
          <Row title="Who decides what this hero does in a fight" onClick={() => orders.leaveToComputer(!computer)}><Glyph name="person" size={22} /><span>{computer ? 'The computer plays' : 'I play'}</span></Row>
          <Row title="Attacks of opportunity, counterspells and whatever else happens in the turn of others" onClick={() => orders.openReactions()}><Glyph name="guard" size={22} /><span className="words"><b>Reactions</b><small>Always, ask or never</small></span></Row>
        </div>
      </section>
      <section className="g-numbers">
        <Who />
        <button type="button" className="btn g-portrait-way" data-ui-skip onClick={() => orders.openPortrait()}>Portrait studio</button>
        <Heading sub={hero.dead ? 'Dead' : data.acting ? 'Acting right now' : undefined}>{hero.name}</Heading>
        {hero.classes && <button type="button" className="g-level-way" data-ui-key="x" data-ui-words="Levels" data-deed="Levels" title="Experience and levels" onClick={() => orders.openLevels()}>{progress && <Progress of={progress} />}</button>}
        {data.effects.length > 0 && <div className="g-conditions">{data.effects.map((it, i) => <span key={i} title={it.text ?? undefined} data-ends={it.rounds != null && it.rounds <= 3 ? '' : undefined}><Glyph name={it.glyph as GlyphName} color={it.color} size={20} /><span>{it.name}{it.left && <small>{[...(it.gives ?? []), it.left].join(', ')}</small>}</span></span>)}</div>}
        {cells(main, 4)}
        <Lines at="hero.facts" about={hero.id} />
        <h3>Scores</h3>{cells(scores, 6)}
        {data.leanings.map((it) => <div key={it.id} className="g-lean"><Leaning of={it} /></div>)}
        {data.regards.length > 0 && <div className="g-regards">{data.regards.map((it) => <div key={it.id} className="g-regard"><p><span>{it.name}</span><em data-tone={toneOf(it.good)}>{[it.step, it.value].filter((v) => v !== null).join(', ')}</em></p><Scale of={it} /></div>)}</div>}
        <h3>Skills</h3>{cells(skills, 5)}
        {data.abilities.length > 0 && <><h3>What {hero.name} can do</h3><ul className="g-text-list">{data.abilities.map((it) => <li key={it.id}><b>{it.name}.</b> <Told>{it.text}</Told></li>)}</ul></>}
      </section>
      <aside className="g-about" aria-live="polite">
        <h3>{about.name}</h3>
        <b className="g-great">{about.value}</b>
        {about.text && <p><Told>{about.text}</Told></p>}
        {about.parts.length > 0 && <dl>{about.parts.map((it, i) => <div key={i} data-unused={it.counts ? undefined : ''} title={it.counts ? undefined : 'Something better of its kind is there already'}><dt>{it.name}{it.kind !== null && ` (${it.kind})`}</dt><dd>{it.value}</dd></div>)}</dl>}
      </aside>
    </Page>
  )
}
export default definePart({ id: 'hero', doc: 'A hero in numbers, and what each of them is made of.', show: HeroPage })
