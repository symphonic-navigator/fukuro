// The fight on the screen: the order of turns, whoever is selected with their belt of skills, the card of whom one aims at, questions, log and numbers.
import { onTheWay, sideName, steeredBy, type LogLine } from '@fukuro/crpg'
import { currentActor, look, reactionSetting, reactionsOf, type ReactionMode } from '@fukuro/rules'
import { Bar, Die, Frame, Glyph, Heading, Plank, uiHeight, uiWidth, unitSize, type Mark } from '@fukuro/ui'
import { useEffect, useRef, useState } from 'react'
import { openChapter } from '../game/book.ts'
import { MODES } from '../game/reacting.ts'
import type { Studio } from '../studio.ts'
import { DiceTray } from '../ui/Dice.tsx'
import { Aims, FightMarks } from '../ui/Directed.tsx'
import { describeItem } from '../ui/items.ts'
import { Numbers } from '../ui/Numbers.tsx'
import { Parts, Pick } from '../ui/parts.tsx'
import { healthColor, personOf, plightFor } from '../ui/people.tsx'
import { ScorePaper } from '../ui/ScorePaper.tsx'
import { content } from '../studio.ts'
import { LookClosely } from './LookClosely.tsx'
import { Belts } from './Belts.tsx'
import { Book } from './Book.tsx'
import { AimCard, PointerHint } from './Hint.tsx'
import { leanIn } from './look.ts'
import { FaceOf, Foot, HeroCard } from './parts.tsx'
import { Reacting } from './Reacting.tsx'
import { Wheels } from './Wheels.tsx'
import { NewsList, TaleEnding } from './World.tsx'

const ACTIONS = [['standard', 'Standard'], ['move', 'Move'], ['swift', 'Swift']] as const

export function Fight({ studio }: { studio: Studio }) {
  const commander = studio.commander!
  const { session } = commander
  const { shown, question, log, busy, notice } = session.snapshot
  const { side, inspected } = studio
  const desk = studio.desk!
  const encounter = shown.encounter!
  const over = encounter.winner !== null && !busy
  const writing = session.score.open
  const open = openChapter(studio) !== null
  // A question about reactions waits while its settings are open.
  const reacting = Boolean(question?.offers) && !open
  useEffect(() => {
    const cover = () => {
      const u = unitSize()
      const top = studio.leave ? 0 : 60
      const tight = document.documentElement.dataset['room']?.includes('tight')
      // The window with the question stands on the right, and on a phone at the bottom.
      if (reacting) return studio.cover(0, tight ? 0 : 33 * u, top + 6 * u, tight ? uiHeight() * 0.68 : 4 * u)
      studio.cover(0, uiWidth() < 900 || !side ? 0 : 24 * u, writing ? 124 + 42 * session.score.voices.length : top + (uiHeight() <= 500 ? 4 : 6) * u, writing ? 120 : (uiHeight() <= 500 ? 6 : 11) * u)
    }
    cover()
    // The paper takes room at the top; whoever acts comes out from under it.
    if (writing && commander.actor) studio.stage?.focus(commander.actor)
    addEventListener('resize', cover)
    return () => removeEventListener('resize', cover)
  }, [studio, side, writing, reacting, session.score.voices.length])
  const hint = commander.hint(studio.stepping)
  const at = commander.hit?.actor ?? null
  const card = hint !== null && at !== null && !over && !open && !desk.bestiary.looking
  const { complaint } = desk
  useEffect(() => {
    if (!complaint) return
    const timer = setTimeout(() => { desk.complaint = null; studio.say(studio.notice?.text ?? null, studio.notice?.bad) }, 3500)
    return () => clearTimeout(timer)
  }, [complaint, desk, studio])
  return (
    <div className="g-fight contents" data-reacting={reacting || undefined}>
      {writing && !session.score.playing && <div className="score-dream" aria-hidden />}
      {writing ? <ScorePaper studio={studio} /> : <Order studio={studio} />}
      {!over && <Aims studio={studio} />}
      {studio.tale && !over && <FightMarks studio={studio} tale={studio.tale} />}
      {side !== null && (
        <aside className="g-side panel" data-ui-beside>
          <div className="g-tabs" role="tablist">
            <button type="button" role="tab" data-on={side === 'log' || undefined} aria-selected={side === 'log'} onClick={() => studio.showSide('log')}>Combat log</button>
            <button type="button" role="tab" data-on={side === 'numbers' || undefined} aria-selected={side === 'numbers'} onClick={() => studio.showSide('numbers')}>Creature</button>
            <button type="button" className="narrow" aria-label="Close" onClick={() => studio.showSide(null)}>×</button>
          </div>
          {side === 'log' ? <Log lines={log} /> : <Someone studio={studio} id={(inspected && shown.creatures[inspected] ? inspected : null) ?? currentActor(encounter)} />}
        </aside>
      )}
      {card && side === null && <AimCard studio={studio} hint={hint} id={at} />}
      {!over && !open && <><Foot studio={studio} />{!reacting && <Deck studio={studio} />}</>}
      {!over && <Book studio={studio} />}
      {!over && !open && <LookClosely studio={studio} />}
      <PointerHint studio={studio} hint={(card && side === null) || open || desk.bestiary.looking ? null : hint} />
      {studio.tale && <NewsList tale={studio.tale} />}
      <DiceTray studio={studio} />
      <Wheels studio={studio} />
      {reacting && <Reacting key={question!.id} studio={studio} question={question!} />}
      <div className="g-messages">
        {(complaint ?? notice) && <button type="button" role="status" tabIndex={-1} data-ui-skip className="g-said" data-bad onClick={() => { desk.complaint = null; session.dismiss() }}>{complaint ?? notice}</button>}
        {question && !question.offers && (
          <Frame kind="small" role="alertdialog" aria-label="Question" className="g-ask">
            <div className="die">{typeof question.about['natural'] === 'number' && <Die value={question.about['natural']} size={Math.round(5 * unitSize())} />}<p className="words"><b>{question.prompt}</b>{typeof question.about['chance'] === 'number' && <><br />{question.about['chance']}% to hit</>}</p></div>
            <div className="to">
              {question.options.map((o) => <Plank key={o.id} onClick={() => void session.reply(o.id)}>{o.label}</Plank>)}
              {question.options.some((o) => o.id === 'yes') && <><button type="button" className="btn" title="Do not ask again" onClick={() => void session.reply('yes', true)}>Always</button><button type="button" className="btn" title="Do not ask again" onClick={() => void session.reply('no', true)}>Never</button></>}
            </div>
          </Frame>
        )}
        {over && (studio.tale ? <TaleEnding tale={studio.tale} /> : <Ending studio={studio} />)}
      </div>
    </div>
  )
}

/** Whoever comes next stands at the top. Those who can act in any order they like are joined. */
function Order({ studio }: { studio: Studio }) {
  const commander = studio.commander!
  const { shown } = commander.session.snapshot
  const encounter = shown.encounter!
  const current = currentActor(encounter)
  const { group } = commander
  const entries = encounter.order.filter((e) => shown.creatures[e.creature])
  // Whoever goes on now moves to the front of the order; on the screen everybody of the group keeps their place.
  const joined = entries.filter((e) => group.includes(e.creature)).sort((a, b) => b.initiative - a.initiative || a.creature.localeCompare(b.creature))
  const blocks: string[][] = []
  for (const { creature: id } of entries) {
    if (!group.includes(id)) blocks.push([id])
    else if (id === entries.find((e) => group.includes(e.creature))!.creature) blocks.push(joined.map((e) => e.creature))
  }
  return (
    <ol className="g-order" aria-label="Order of turns">
      <li className="round">{encounter.surprise ? 'Surprise' : `Round ${encounter.round}`}</li>
      {blocks.map((ids) => (
        <li key={ids.join()} data-many={ids.length > 1 || undefined} title={ids.length > 1 ? 'They act together: switch between them whenever you like' : undefined}>
          {ids.map((id) => {
            const p = personOf(shown, id)
            const target = commander.aimsAt(id)
            const share = p.hp / Math.max(1, p.max)
            const plight = plightFor(studio, shown, id)
            return (
              <button key={id} type="button" data-plight={plight ? '' : undefined} data-theirs={!p.hero || undefined} aria-current={id === current} data-target={target || undefined} data-out={!p.up || undefined} title={`${p.name}, ${p.dead ? 'dead' : `${p.hp} of ${p.max} hit points`}${plight ? `. ${plight.words}` : ''}`} aria-label={plight ? `${p.name}. ${plight.words}` : p.name}
                onPointerEnter={(e) => { if (e.pointerType !== 'touch') commander.pointAt(id) }} onPointerLeave={() => commander.point(null)} onContextMenu={(e) => { e.preventDefault(); studio.lookClosely(id) }}
                onClick={() => { if (target) commander.clickOn(id); else { studio.inspect(id); studio.stage?.focus(id) } }}
              ><FaceOf studio={studio} person={p} />{plight && <span className="g-order-plight"><Glyph name={plight.glyph} color={plight.color} size="100%" /></span>}<Bar value={share} color={share > 0.5 ? p.color : healthColor(share)} /></button>
            )
          })}
        </li>
      ))}
    </ol>
  )
}

/** The bottom of the fight: the others, whoever is selected and what is left of their turn, their skills, and the end of the turn. */
function Deck({ studio }: { studio: Studio }) {
  const commander = studio.commander!
  const desk = studio.desk!
  const { session, options, actor, armed, group } = commander
  const { state, shown, busy } = session.snapshot
  const { score } = session
  const { selected } = desk
  if (!selected || !state.creatures[selected]) return null
  const person = personOf(shown, selected)
  const mine = actor === selected
  const plight = plightFor(studio, shown, selected)
  const aim = commander.aiming()
  const current = shown.encounter ? currentActor(shown.encounter) : null
  const leftOf = (id: string): { cost: Mark; spent: boolean }[] | undefined => {
    const turn = state.encounter?.turns[id]
    if (!group.includes(id)) return undefined
    const begun = id === actor || state.encounter!.waiting.includes(id)
    return ACTIONS.map(([cost]) => ({ cost, spent: begun && turn !== undefined && turn[cost] < 1 }))
  }
  const card = (id: string) => {
    const target = commander.aimsAt(id)
    return <HeroCard key={id} studio={studio} id={id} on={false} acting={busy && id === current} ready={group.includes(id) && id !== actor} aimed={target} left={leftOf(id)} note={target ? 'Aim at them' : group.includes(id) && id !== actor ? 'Can act now' : undefined} onPress={() => { if (target) commander.clickOn(id); else desk.select(id) }} onOpen={() => { if (!target) desk.open('hero') }} />
  }
  const target = commander.aimsAt(selected)
  const far = studio.tale && session.runs && !mine && current && desk.party.includes(current) && onTheWay(state, current, content)
  return (
    <div className="g-deck">
      {!score.open && desk.party.length > 1 && <div className="g-mates" role="group" aria-label="Party">{desk.party.filter((id) => id !== selected).map(card)}</div>}
      <button type="button" className="g-acting" tabIndex={-1} data-person={selected} data-aimed={target || undefined} title={target ? `Aim at ${person.name}` : 'Numbers, gear and skills'} onClick={() => { if (target) commander.clickOn(selected); else studio.stage?.focus(selected) }} onDoubleClick={() => { if (!target) desk.open('hero') }}><Frame kind="small" as="span" lean={leanIn(studio, selected)}><FaceOf studio={studio} person={person} /></Frame></button>
      <Belts studio={studio} id={selected} mine={mine}><div className="g-acting-line">
        <p><b className="g-name">{person.name}</b><span className="g-hp">{person.dead ? 'dead' : person.hp}{!person.dead && <small> / {person.max}</small>}</span></p>
        {mine && options
          ? <p className="g-actions">{ACTIONS.map(([cost, name]) => <span key={cost} data-spent={options.turn[cost] < 1 || undefined} title={`${name} action${options.turn[cost] >= 1 ? '' : ', used'}`}><i />{name}</span>)}</p>
          : <p className="g-soft">{score.playing ? 'The score plays' : current === selected ? 'Acting' : `${current ? shown.creatures[current]?.name : 'Nobody'} acts`}</p>}
        {plight && <p className="g-plight" role="status" title={plight.text}><Glyph name={plight.glyph} color={plight.color} size="1.3em" /><span>{plight.words}{steeredBy(shown, content, selected) === 'ai' && ' The computer plays them.'}</span></p>}
        {(aim || armed) && <p className="g-arming"><b>{aim ? aim.option.name : armed!.kind === 'delay' ? 'Act after whom?' : commander.kitOf(selected).find((a) => commander.isArmed(a))?.name ?? 'Aim'}{aim?.option.kind === 'creatures' && aim.option.count > 1 ? `: ${commander.chosen.length} of ${aim.option.count}` : ''}</b>
          {(aim?.option.kind === 'self' || commander.chosen.length > 0) && <button type="button" className="btn btn-main" onClick={() => commander.confirm()}>Do it</button>}<button type="button" className="btn" onClick={() => desk.unaim(true)}>Never mind</button></p>}
      </div></Belts>
      <div className="g-ends">
        {mine && options?.work && options.work.of > 1 && <button type="button" className="btn" title="What you have done so far is lost" onClick={() => commander.order({ type: 'let-go', actor: selected })}>Break it off</button>}
        {mine && options?.standUp === null && <button type="button" className="btn" title="Move action, provokes" onClick={() => commander.order({ type: 'stand-up', actor: selected })}>Stand up</button>}
        {far && <button type="button" className="btn" title="Heroes who are far away run to the fight by themselves. Stop that, and lead them yourself." onClick={() => session.setRuns(false)}>Lead them myself</button>}
        {studio.tale && !session.runs && <button type="button" className="btn" title="Heroes who are far away run to the fight by themselves" onClick={() => session.setRuns(true)}>Let them run</button>}
        {shown.encounter?.surprise && <b className="g-good" title="Whoever knew of the fight has one standard or move action before the others notice">Surprise: one action each</b>}
        {score.open && !score.playing ? <Plank disabled={!score.ready} onClick={() => void score.play()}>Play</Plank> : actor ? <Plank data-ui-skip onClick={() => commander.order({ type: 'end-turn', actor })}>End turn</Plank> : busy && <Plank onClick={() => session.skip()}>Skip</Plank>}
      </div>
    </div>
  )
}

const TONES: Record<LogLine['tone'], string> = { turn: 'g-log-turn', good: 'g-good', bad: 'g-bad', plain: '', quiet: 'g-soft' }
function Log({ lines }: { lines: LogLine[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  useEffect(() => { if (stick.current && ref.current) ref.current.scrollTop = ref.current.scrollHeight }, [lines])
  return (
    <div ref={ref} role="log" className="g-log" onScroll={(e) => { const it = e.currentTarget; stick.current = it.scrollHeight - it.scrollTop - it.clientHeight < 40 }}>
      {lines.slice(-250).map((line) => (line.details.length === 0
        ? <p key={line.seq} className={TONES[line.tone]}>{line.text}</p>
        : <details key={line.seq}><summary className={TONES[line.tone]}>{line.text}</summary><div>{line.details.map((d, i) => <div key={i}><b>{d.title}</b>{d.note && <p className="g-soft">{d.note}</p>}<Parts parts={d.parts} /></div>)}</div></details>))}
    </div>
  )
}
/** The numbers of anybody in the fight. */
function Someone({ studio, id }: { studio: Studio; id: string | null }) {
  const session = studio.session!
  const { shown } = session.snapshot
  if (!id || !shown.creatures[id]) return null
  const creature = shown.creatures[id]
  const items = Object.values(shown.items).filter((i) => i.where.at === 'worn' && i.where.creature === id)
  const plight = plightFor(studio, shown, id)
  return (
    <div className="g-log g-someone">
      <h3>{creature.name}</h3>
      {/* In a finished game the party knows what it has found out, and nothing else. */}
      {studio.leave && studio.desk!.bestiary.isFoe(id) ? <Plank onClick={() => studio.lookClosely(id)}>Look closely</Plank> : <>
      <p className="g-soft">{content.slots.flatMap(({ id: slot }) => items.filter((i) => i.where.at === 'worn' && `slot.${i.where.slot}` === slot)).map((i) => describeItem({ item: i.base, ...(i.name ? { name: i.name } : {}), enhancement: i.enhancement, masterwork: i.masterwork, properties: i.properties })).join(', ')}</p>
      {plight && <p className="g-plight" title={plight.text}><Glyph name={plight.glyph} color={plight.color} size="1.3em" /><span>{plight.words}</span></p>}
      <Numbers state={shown} id={id} />
      <div className="flex gap-1" role="group" aria-label="Played by">{(['player', 'ai'] as const).map((c) => <button key={c} type="button" className="btn flex-1" aria-pressed={creature.controller === c} disabled={Boolean(plight?.kind)} title={plight?.kind ? 'Not as long as something has got hold of them' : undefined} onClick={() => session.setController(id, c)}>{c === 'ai' ? 'Computer plays' : 'I play'}</button>)}</div>
      <h4>Reactions</h4>
      {look(shown, content, (w) => reactionsOf(w, id)).map((r) => <label key={r.id} className="grid gap-1" title={r.text}><span>{r.name}</span><Pick label={r.name} value={reactionSetting(shown, content, id, r.id).mode} onPick={(mode) => session.setReaction(id, r.id, { mode: mode as ReactionMode })} options={MODES.map((it) => ({ value: it.id, label: it.name }))} /></label>)}
      </>}
    </div>
  )
}
function Ending({ studio }: { studio: Studio }) {
  const { scene, snapshot: { shown } } = studio.session!
  const { winner, round } = shown.encounter!
  return (
    <Frame kind="big" data-pad="ending" className="g-ask">
      <Heading sub={`After ${round} ${round === 1 ? 'round' : 'rounds'}.`}>{winner === 'heroes' ? 'The heroes win' : winner === 'nobody' || winner === null ? 'Nobody is left standing' : winner === 'monsters' ? 'The monsters win' : `${sideName(winner)} win`.replace(/^the/, 'The')}</Heading>
      <div className="to">
        <Plank data-first onClick={() => studio.play(undefined, scene)}>Again, new dice</Plank>
        <Plank onClick={() => studio.play(studio.seed, scene)}>Again, same dice</Plank>
        {winner === 'heroes' && <><Plank onClick={() => studio.playOn(true)}>Rest, then the next fight</Plank><Plank onClick={() => studio.playOn(false)}>Next fight, no rest</Plank></>}
        {studio.leave ? <Plank onClick={studio.leave}>Back to the title</Plank> : <Plank onClick={() => studio.edit()}>Back to editing</Plank>}
      </div>
    </Frame>
  )
}
