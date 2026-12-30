/** @jsxImportSource @fukuro/game */
// Everything a hero can do, above the action bar. A press takes something in the hand, the next one lays it into the bar. Marked together they go as a group.
import { definePart, type Skill } from '@fukuro/game'
import { useLayoutEffect, useRef } from '@fukuro/game/react'
import { Facts, Glyph, hears, Page, picking, picks, Row, Tags, useHand, Who, type GlyphName } from '@fukuro/game/ui'

export default definePart({
  id: 'skills',
  doc: 'Everything the hero can do, to be laid into the bar.',
  show({ data, orders, selected, chosen, choose }) {
    const { chapters, tags, words, about, group, first, carrying, onBar, changed, dead } = data
    const mouse = useHand() === 'mouse'
    const marked = chapters.flatMap((c) => c.skills).filter((it) => it.marked).length
    // Coming back from the bar one is where one was.
    const list = useRef<HTMLElement>(null)
    useLayoutEffect(() => { list.current?.querySelector('[data-ui-start]')?.scrollIntoView({ block: 'nearest' }) }, [selected, tags.filter((it) => it.on).length])
    const row = (it: Skill) => (
      <Row key={it.key} className="g-skill" data-ability={it.key} data-fixed={it.fixed || undefined} data-later={it.because ? '' : undefined} data-group={it.members ? '' : undefined} data-deed={it.fixed ? '' : it.members ? 'Take the group' : marked > 1 ? `Take the ${marked} marked` : 'Take it'} {...(it.members || it.fixed ? {} : { 'data-ui-mark': it.marked, 'data-ui-mark-words': it.marked ? 'Unmark' : 'Mark for a group' })} data-ui-start={it.key === first ? '' : undefined} data-marked={it.marked || undefined} on={it.key === chosen && !onBar}
        ref={hears({ 'ui-mark': (on?: boolean) => orders.mark(it.key, on) })} {...picking}
        data-holds="" onPointerDown={(e) => { picking.onPointerDown(e); orders.drag(it.key, e) }} onPointerEnter={(e) => { if (e.pointerType !== 'touch' && !carrying && mouse) choose(it.key) }}
        onClick={(e) => { if (!picks(e)) orders.take(it.key) }}>
        <Glyph name={it.glyph as GlyphName} color={it.color} size={30} /><span className="words"><b>{it.name}</b>{it.members && <small>{it.members.join(', ')}</small>}</span><small>{it.members ? it.members.length : it.left === null ? it.cost.replace(' action', '') : `${it.left} left`}</small>
        {it.marked ? <i className="g-tick"><Glyph name="done" /></i> : <i className="g-in-bar" data-in={it.inBar || undefined} title={it.inBar ? 'In the bar' : undefined} />}
      </Row>
    )
    return (
      <Page name="skills" bare data-asleep={(onBar && !mouse) || undefined}>
        <header className="g-skills-head">
          <Who />
          <Tags of={tags} first="[data-ability]" onTag={orders.tag} onClear={orders.clearTags} />
          <span className="g-skills-acts">
            {changed && <button type="button" className="btn" title="The groups as in the beginning, with everything learned since. Undo brings yours back" onClick={() => orders.reset()}>Usual groups</button>}
            <button type="button" className="btn" onClick={() => orders.done()}>Done</button>
          </span>
        </header>
        <section className="g-skills" ref={list} data-ui-group="skills">
          {chapters.length === 0 && <p className="g-none">{dead ? 'Beyond doing anything.' : tags.some((it) => it.on) ? 'Nothing has all of these tags.' : 'Nothing here.'}</p>}
          {chapters.map(({ title, skills }) => <section key={title}><h3>{title}</h3><div>{skills.map(row)}</div></section>)}
        </section>
        <aside className="g-about" data-ui-scroll>{group ? <><h3>{group.name}</h3><p className="g-soft">This group fills itself. What you learn later comes into it by itself.</p><ul className="g-members">{group.members.map((name) => <li key={name}>{name}</li>)}</ul></> : about ? <><Facts of={about} />{words.length > 0 && <p className="g-words">{words.map((it) => <span key={it}>{it}</span>)}</p>}</> : <p className="g-soft">Take a group or a skill, then choose its place in the bar. Mark several to make a group of your own.</p>}</aside>
      </Page>
    )
  },
})
